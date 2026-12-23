const Y = require('yjs');

/**
 * In-memory store mapping documentId -> Y.Doc instance.
 * Each active document room shares one authoritative CRDT Y.Doc on the server.
 */
const docsById = new Map();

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
 * Remove a Y.Doc from memory (useful for cleanup or testing).
 *
 * @param {string} documentId
 */
function clearYDoc(documentId) {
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
  clearYDoc,
  toUint8Array,
};
