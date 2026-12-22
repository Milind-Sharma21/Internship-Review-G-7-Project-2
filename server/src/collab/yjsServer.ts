import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import type { RawData } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { DocumentModel } from '../models/Document';
import type { DocumentAttrs } from '../models/Document';
import { YjsStateModel } from '../models/YjsState';
import { seedYDoc, yDocToAst } from './convert';

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const PERSIST_DELAY_MS = 1500; // save 1.5 seconds after the last edit
const IDLE_CLOSE_MS = 10_000; // free a room 10 seconds after everyone leaves
const PING_INTERVAL_MS = 30_000; // check that connections are still alive

interface AwarenessChange {
  added: number[];
  updated: number[];
  removed: number[];
}

// Sends bytes to one connection
function send(ws: WebSocket, message: Uint8Array): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(message, (error) => {
    if (error) ws.close();
  });
}

// Converts what the ws library gives us into plain bytes
function toBytes(data: RawData): Uint8Array {
  if (Array.isArray(data)) return new Uint8Array(Buffer.concat(data));
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
}

// A Room is one open document with everyone who is editing it
class Room {
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  readonly conns = new Map<WebSocket, Set<number>>();
  private persistTimer: NodeJS.Timeout | null = null;
  private persistChain: Promise<void> = Promise.resolve();

  // When the document changes: tell everyone, and schedule a save
  private readonly onDocUpdate = (update: Uint8Array): void => {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    const message = encoding.toUint8Array(encoder);
    for (const conn of this.conns.keys()) send(conn, message);
    this.schedulePersist();
  };

  // When someone's presence changes (joined, left, focused a block): tell everyone
  private readonly onAwarenessUpdate = (change: AwarenessChange, origin: unknown): void => {
    if (origin instanceof WebSocket) {
      const owned = this.conns.get(origin);
      if (owned) {
        change.added.forEach((id) => owned.add(id));
        change.removed.forEach((id) => owned.delete(id));
      }
    }
    const changed = change.added.concat(change.updated, change.removed);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed),
    );
    const message = encoding.toUint8Array(encoder);
    for (const conn of this.conns.keys()) send(conn, message);
  };

  constructor(readonly docId: string) {
    this.awareness.setLocalState(null); // the server itself is not a user
    this.doc.on('update', this.onDocUpdate);
    this.awareness.on('update', this.onAwarenessUpdate);
  }

  addConnection(ws: WebSocket): void {
    this.conns.set(ws, new Set());

    // ask the new user what they already have
    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, this.doc);
    send(ws, encoding.toUint8Array(syncEncoder));

    // tell the new user who is already here
    const states = this.awareness.getStates();
    if (states.size > 0) {
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, MESSAGE_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, Array.from(states.keys())),
      );
      send(ws, encoding.toUint8Array(awarenessEncoder));
    }
  }

  removeConnection(ws: WebSocket): void {
    const owned = this.conns.get(ws);
    this.conns.delete(ws);
    if (owned && owned.size > 0) {
      awarenessProtocol.removeAwarenessStates(this.awareness, Array.from(owned), null);
    }
  }

  handleMessage(ws: WebSocket, data: Uint8Array): void {
    try {
      const decoder = decoding.createDecoder(data);
      const messageType = decoding.readVarUint(decoder);

      if (messageType === MESSAGE_SYNC) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        syncProtocol.readSyncMessage(decoder, encoder, this.doc, ws);
        if (encoding.length(encoder) > 1) send(ws, encoding.toUint8Array(encoder));
      } else if (messageType === MESSAGE_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(
          this.awareness,
          decoding.readVarUint8Array(decoder),
          ws,
        );
      }
    } catch (error: unknown) {
      console.error('Bad collaboration message', error);
    }
  }

  private schedulePersist(): void {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      void this.persist();
    }, PERSIST_DELAY_MS);
  }

  // Saves one at a time, so two saves never collide
  persist(): Promise<void> {
    this.persistChain = this.persistChain.then(() => this.doPersist());
    return this.persistChain;
  }

  private async doPersist(): Promise<void> {
    try {
      // 1. save the live Yjs state
      const state = Buffer.from(Y.encodeStateAsUpdate(this.doc));
      await YjsStateModel.updateOne({ docId: this.docId }, { $set: { state } }, { upsert: true });

      // 2. save the block tree (the validation hook runs here)
      const document = await DocumentModel.findById(this.docId);
      if (!document) return;
      document.blocks = yDocToAst(this.doc);
      await document.save();
    } catch (error: unknown) {
      console.error(`Saving failed for document ${this.docId}`, error);
    }
  }

  async close(): Promise<void> {
    if (this.persistTimer) clearTimeout(this.persistTimer);
    await this.persist();
    this.awareness.destroy();
    this.doc.destroy();
  }
}

const rooms = new Map<string, Promise<Room>>();
const idleTimers = new Map<string, NodeJS.Timeout>();

// Builds a room: loads the saved state, or fills it from the block tree
async function loadRoom(docId: string): Promise<Room> {
  const document = await DocumentModel.findById(docId);
  if (!document) throw new Error('document not found');

  const room = new Room(docId);
  const saved = await YjsStateModel.findOne({ docId });
  if (saved) {
    Y.applyUpdate(room.doc, new Uint8Array(saved.state));
  } else {
    const attrs = document.toObject() as DocumentAttrs;
    seedYDoc(room.doc, attrs.blocks);
    await room.persist();
  }
  return room;
}

function getRoom(docId: string): Promise<Room> {
  let promise = rooms.get(docId);
  if (!promise) {
    promise = loadRoom(docId);
    rooms.set(docId, promise);
    promise.catch(() => rooms.delete(docId));
  }
  return promise;
}

function scheduleClose(room: Room): void {
  const timer = setTimeout(() => {
    idleTimers.delete(room.docId);
    if (room.conns.size > 0) return;
    rooms.delete(room.docId);
    void room.close();
  }, IDLE_CLOSE_MS);
  idleTimers.set(room.docId, timer);
}

function cancelClose(docId: string): void {
  const timer = idleTimers.get(docId);
  if (timer) clearTimeout(timer);
  idleTimers.delete(docId);
}

// Called for every new WebSocket connection
function onConnection(ws: WebSocket, docId: string): void {
  const pending: Uint8Array[] = [];
  let room: Room | null = null;
  let alive = true;

  const pinger = setInterval(() => {
    if (!alive) {
      ws.terminate();
      return;
    }
    alive = false;
    ws.ping();
  }, PING_INTERVAL_MS);

  ws.on('pong', () => {
    alive = true;
  });

  ws.on('message', (data: RawData) => {
    const bytes = toBytes(data);
    if (room) room.handleMessage(ws, bytes);
    else pending.push(bytes); // arrived before the room finished loading
  });

  ws.on('close', () => {
    clearInterval(pinger);
    if (room) {
      room.removeConnection(ws);
      if (room.conns.size === 0) scheduleClose(room);
    }
  });

  ws.on('error', () => ws.close());

  getRoom(docId)
    .then((loaded) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      room = loaded;
      cancelClose(docId);
      loaded.addConnection(ws);
      for (const bytes of pending) loaded.handleMessage(ws, bytes);
      pending.length = 0;
    })
    .catch((error: unknown) => {
      console.error(`Cannot open room ${docId}`, error);
      ws.close(4404, 'document not found');
    });
}

// Plugs the WebSocket server into the normal web server.
// Addresses look like ws://localhost:4000/collab/<documentId>
export function attachCollab(server: http.Server): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url ?? '/', 'http://localhost').pathname;
    const match = /^\/collab\/([a-f0-9]{24})$/.exec(pathname);
    if (!match) {
      socket.destroy();
      return;
    }
    const docId = match[1];
    wss.handleUpgrade(request, socket, head, (ws) => onConnection(ws, docId));
  });
}