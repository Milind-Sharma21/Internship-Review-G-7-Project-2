const Y = require('yjs');
const mongoose = require('mongoose');
const { Document } = require('../models/Document');
const { getDBStatus } = require('../config/db');

/**
 * In-memory store mapping documentId -> Y.Doc instance.
 * Each active document room shares one authoritative CRDT Y.Doc on the server.
 */
const docsById = new Map();

/**
 * Debounce timers for pending MongoDB saves per documentId.
 */
const persistTimers = new Map();

/**
 * Safely convert an incoming update/stateVector (Buffer, Uint8Array, ArrayBuffer, or number[])
 * into a Uint8Array that Yjs expects.
 *
 * @param {Uint8Array|Buffer|ArrayBuffer|number[]} data
 * @returns {Uint8Array}
 */
function toUint8Array(data) {
  if (data instanceof Uint8Array) {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return new Uint8Array(data);
  }
  if (data instanceof ArrayBuffer) {
    return new Uint8Array(data);
  }
  if (Array.isArray(data)) {
    return new Uint8Array(data);
  }
  throw new Error('Invalid binary update payload');
}

/**
 * Get an existing Y.Doc for a documentId or create a new one.
 *
 * @param {string} documentId
 * @returns {Y.Doc}
 */
function getOrCreateYDoc(documentId) {
  if (!docsById.has(documentId)) {
    const ydoc = new Y.Doc();
    docsById.set(documentId, ydoc);
  }
  return docsById.get(documentId);
}

/**
 * Apply a Yjs binary update to the document's Y.Doc.
 *
 * @param {string} documentId
 * @param {Uint8Array|Buffer|ArrayBuffer|number[]} update
 * @param {string} [origin='remote']
 * @returns {Uint8Array} Normalized Uint8Array update
 */
function applyYjsUpdate(documentId, update, origin = 'remote') {
  const ydoc = getOrCreateYDoc(documentId);
  const uint8Update = toUint8Array(update);
  Y.applyUpdate(ydoc, uint8Update, origin);
  return uint8Update;
}

/**
 * Encode the full current Y.Doc state as a Buffer.
 *
 * @param {string} documentId
 * @returns {Buffer}
 */
function getEncodedState(documentId) {
  const ydoc = getOrCreateYDoc(documentId);
  return Buffer.from(Y.encodeStateAsUpdate(ydoc));
}

/**
 * Encode only the missing updates relative to a client's state vector.
 *
 * @param {string} documentId
 * @param {Uint8Array|Buffer|ArrayBuffer|number[]} stateVector
 * @returns {Buffer}
 */
function getStateDiff(documentId, stateVector) {
  const ydoc = getOrCreateYDoc(documentId);
  const vector = toUint8Array(stateVector);
  return Buffer.from(Y.encodeStateAsUpdate(ydoc, vector));
}

/**
 * Check whether MongoDB persistence can run for a given documentId.
 */
function canPersist(documentId, force = false) {
  if (!mongoose.isValidObjectId(documentId)) {
    return false;
  }
  return force || getDBStatus() === 'connected';
}

/**
 * Load persisted Yjs binary state from MongoDB into the in-memory Y.Doc.
 *
 * @param {string} documentId
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<Y.Doc>}
 */
async function loadYDocFromDB(documentId, options = {}) {
  const ydoc = getOrCreateYDoc(documentId);

  if (!canPersist(documentId, options.force)) {
    return ydoc;
  }

  try {
    const doc = await Document.findById(documentId);
    if (doc && doc.yjsState && doc.yjsState.length > 0) {
      Y.applyUpdate(ydoc, new Uint8Array(doc.yjsState), 'db-load');
    }
  } catch (error) {
    console.error(`Failed to load Yjs state for ${documentId}:`, error.message);
  }

  return ydoc;
}

/**
 * Persist the current Y.Doc binary state and AST block snapshot to MongoDB.
 *
 * @param {string} documentId
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<boolean>} True if saved, false if skipped or failed
 */
async function saveYDocToDB(documentId, options = {}) {
  if (!canPersist(documentId, options.force)) {
    return false;
  }

  try {
    const doc = await Document.findById(documentId);
    if (!doc) return false;

    const ydoc = getOrCreateYDoc(documentId);
    doc.yjsState = Buffer.from(Y.encodeStateAsUpdate(ydoc));

    // Sync Yjs 'blocks' array into MongoDB AST snapshot if blocks exist
    const yBlocks = ydoc.getArray('blocks').toArray();
    if (yBlocks.length > 0) {
      doc.content = {
        id: doc.content?.id || 'root',
        type: 'document',
        content: '',
        attributes: doc.content?.attributes || {},
        parentId: null,
        children: yBlocks,
      };
      doc.markModified('content');
    }

    doc.version = (doc.version || 1) + 1;
    await doc.save();
    return true;
  } catch (error) {
    console.error(`Failed to persist Yjs state for ${documentId}:`, error.message);
    return false;
  }
}

/**
 * Schedule a debounced MongoDB save so rapid edits don't flood the database.
 *
 * @param {string} documentId
 * @param {number} [delayMs=500]
 */
function schedulePersist(documentId, delayMs = 500) {
  if (persistTimers.has(documentId)) {
    clearTimeout(persistTimers.get(documentId));
  }

  const timer = setTimeout(() => {
    persistTimers.delete(documentId);
    saveYDocToDB(documentId);
  }, delayMs);

  persistTimers.set(documentId, timer);
}

/**
 * Immediately flush any pending debounced save for a document.
 *
 * @param {string} documentId
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<boolean>}
 */
async function flushPersist(documentId, options = {}) {
  if (persistTimers.has(documentId)) {
    clearTimeout(persistTimers.get(documentId));
    persistTimers.delete(documentId);
  }
  return saveYDocToDB(documentId, options);
}

/**
 * Remove a Y.Doc and any pending save timer from memory.
 *
 * @param {string} documentId
 */
function clearYDoc(documentId) {
  if (persistTimers.has(documentId)) {
    clearTimeout(persistTimers.get(documentId));
    persistTimers.delete(documentId);
  }
  const ydoc = docsById.get(documentId);
  if (ydoc) {
    ydoc.destroy();
    docsById.delete(documentId);
  }
}

module.exports = {
  getOrCreateYDoc,
  applyYjsUpdate,
  getEncodedState,
  getStateDiff,
  loadYDocFromDB,
  saveYDocToDB,
  schedulePersist,
  flushPersist,
  clearYDoc,
  toUint8Array,
};
