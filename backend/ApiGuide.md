# SyncDoc Backend – API Guide

Base URL: `http://localhost:5000`

This guide documents all REST APIs and WebSocket events implemented in the SyncDoc backend. It is updated after every development day.

---

## Day 1: Server Setup & Health Check

### 1. Health Check

- **Endpoint:** `/health`
- **Method:** `GET`
- **Purpose:** Verify that the SyncDoc backend server is running and reachable.
- **Required Parameters / Request Body:** None

#### Example Request

```bash
curl http://localhost:5000/health
```

#### Example Response (`200 OK`)

```json
{
  "status": "ok",
  "service": "SyncDoc Backend",
  "timestamp": "2026-12-16T14:12:30.000Z"
}
```

#### How to Test

1. Navigate to `backend/` and install dependencies:
   ```bash
   npm install
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open `http://localhost:5000/health` in your browser or run `curl http://localhost:5000/health`.
4. Confirm you receive a `200 OK` JSON response with `"status": "ok"`.

---

## Day 2: MongoDB Connection & AST Architecture

### Updated Health Check (`GET /health`)

- **Endpoint:** `/health`
- **Method:** `GET`
- **Purpose:** Verify the backend server is running and check MongoDB connection status (`connected` or `disconnected`).
- **Required Parameters / Request Body:** None

#### Example Response (`200 OK`)

```json
{
  "status": "ok",
  "service": "SyncDoc Backend",
  "database": "connected",
  "timestamp": "2026-12-17T14:52:00.000Z"
}
```

### AST Structure & Markdown-to-JSON Specification

- Documented in [`docs/AST_ARCHITECTURE.md`](./docs/AST_ARCHITECTURE.md).
- Defines the root `document` node and block types (`heading`, `paragraph`, `list`, `list_item`, `code`, `blockquote`) along with Markdown-to-JSON mapping examples.

#### How to Test

1. (Optional) Set `MONGODB_URI` in `backend/.env` if using a custom or Atlas database.
2. Start the server from `backend/`:
   ```bash
   npm start
   ```
3. Request `GET http://localhost:5000/health` and verify `"database"` reports `"connected"` (when MongoDB is running) or `"disconnected"` (when offline).

---

## Day 3: Nested AST Database Schema & Recursive Pre-Save Validation

### Document & ASTNode Model (`src/models/Document.js`)

- **Purpose:** Stores SyncDoc documents in MongoDB with a nested Abstract Syntax Tree (`content`), optional `yjsState` binary buffer, `version`, and timestamps (`createdAt`, `updatedAt`).
- **Allowed Node Types:** `document`, `heading`, `paragraph`, `list`, `list_item`, `code`, `blockquote`.
- **Node Relationships:** Each `ASTNode` stores `id`, `type`, `content`, `attributes`, `parentId`, and recursive `children`.
- **Recursive `pre('save')` Validation:**
  - Ensures every node has a unique, non-empty `id` across the entire document.
  - Enforces root node type `document` (and prevents nested `document` nodes).
  - Enforces `list_item` nodes only appear directly inside `list` nodes.
  - Validates `heading` `attributes.level` (`1` to `6`) and `list` `attributes.ordered` (`boolean`).
  - Automatically syncs each node's `parentId` to match its parent in the tree.

#### How to Test

Run the AST schema validation unit tests from `backend/`:

```bash
npm test
```

This runs `tests/astSchema.test.js` using Node's built-in test runner and verifies valid nested ASTs as well as duplicate IDs, invalid heading levels, invalid list nesting, and invalid node types.

---

## Day 4: Document Creation & Retrieval APIs

### 1. Create Document

- **Endpoint:** `/api/documents`
- **Method:** `POST`
- **Purpose:** Create a new SyncDoc document with a title and optional initial AST `content`.
- **Request Body (JSON):**
  - `title` (string, optional — defaults to `"Untitled Document"`)
  - `content` (object, optional — root `ASTNode` with `type: "document"`)

#### Example Request

```bash
curl -X POST http://localhost:5000/api/documents \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Design Spec",
    "content": {
      "id": "root",
      "type": "document",
      "children": [
        { "id": "blk-1", "type": "heading", "attributes": { "level": 1 }, "content": "Overview" }
      ]
    }
  }'
```

#### Example Response (`201 Created`)

```json
{
  "message": "Document created",
  "document": {
    "_id": "67642a1b2c3d4e5f6a7b8c9d",
    "title": "Design Spec",
    "version": 1,
    "content": {
      "id": "root",
      "type": "document",
      "content": "",
      "attributes": {},
      "parentId": null,
      "children": [
        {
          "id": "blk-1",
          "type": "heading",
          "content": "Overview",
          "attributes": { "level": 1 },
          "parentId": "root",
          "children": []
        }
      ]
    },
    "createdAt": "2026-12-19T15:20:00.000Z",
    "updatedAt": "2026-12-19T15:20:00.000Z"
  }
}
```

---

### 2. List All Documents

- **Endpoint:** `/api/documents`
- **Method:** `GET`
- **Purpose:** Retrieve metadata for all documents sorted by `updatedAt` descending.
- **Required Parameters / Request Body:** None

#### Example Request

```bash
curl http://localhost:5000/api/documents
```

#### Example Response (`200 OK`)

```json
{
  "count": 1,
  "documents": [
    {
      "_id": "67642a1b2c3d4e5f6a7b8c9d",
      "title": "Design Spec",
      "version": 1,
      "createdAt": "2026-12-19T15:20:00.000Z",
      "updatedAt": "2026-12-19T15:20:00.000Z"
    }
  ]
}
```

---

### 3. Get Document by ID

- **Endpoint:** `/api/documents/:id`
- **Method:** `GET`
- **Purpose:** Retrieve a single document and its full AST structure by MongoDB ObjectId.
- **URL Parameter:** `id` (valid MongoDB ObjectId)

#### Example Request

```bash
curl http://localhost:5000/api/documents/67642a1b2c3d4e5f6a7b8c9d
```

#### Example Response (`200 OK`)

```json
{
  "document": {
    "_id": "67642a1b2c3d4e5f6a7b8c9d",
    "title": "Design Spec",
    "version": 1,
    "content": { "id": "root", "type": "document", "children": [] }
  }
}
```

#### Error Responses

- `400 Bad Request`: `{ "error": "Invalid document ID" }` or AST validation failure.
- `404 Not Found`: `{ "error": "Document not found" }`

#### How to Test

1. Run automated API & schema tests from `backend/`:
   ```bash
   npm test
   ```
2. With MongoDB connected and `npm start` running, test with `curl` or Postman using the example requests above.

---

## Day 5: Document & AST Block Update / Delete APIs

### 1. Update Document

- **Endpoint:** `/api/documents/:id`
- **Method:** `PUT`
- **Purpose:** Update a document's `title` and/or full AST `content` and increment `version`.
- **URL Parameter:** `id` (valid MongoDB ObjectId)
- **Request Body (JSON):** At least one of `title` (non-empty string) or `content` (valid root AST object).

#### Example Request

```bash
curl -X PUT http://localhost:5000/api/documents/67642a1b2c3d4e5f6a7b8c9d \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Updated Design Spec",
    "content": {
      "id": "root",
      "type": "document",
      "children": [
        { "id": "blk-1", "type": "paragraph", "content": "Updated content." }
      ]
    }
  }'
```

#### Example Response (`200 OK`)

```json
{
  "message": "Document updated",
  "document": {
    "_id": "67642a1b2c3d4e5f6a7b8c9d",
    "title": "Updated Design Spec",
    "version": 2,
    "content": {
      "id": "root",
      "type": "document",
      "children": [
        { "id": "blk-1", "type": "paragraph", "content": "Updated content.", "parentId": "root", "children": [] }
      ]
    }
  }
}
```

---

### 2. Update Specific AST Block

- **Endpoint:** `/api/documents/:id/blocks/:blockId`
- **Method:** `PATCH`
- **Purpose:** Update a single AST block (`type`, `content`, `attributes`, or `children`) inside a document without replacing the whole document.
- **URL Parameters:**
  - `id` (valid MongoDB ObjectId)
  - `blockId` (AST node `id`, e.g., `"blk-1"`)
- **Request Body (JSON):** Any combination of `type`, `content`, `attributes`, `children`.

#### Example Request

```bash
curl -X PATCH http://localhost:5000/api/documents/67642a1b2c3d4e5f6a7b8c9d/blocks/blk-1 \
  -H "Content-Type: application/json" \
  -d '{ "content": "Edited paragraph text" }'
```

#### Example Response (`200 OK`)

```json
{
  "message": "Block updated",
  "block": {
    "id": "blk-1",
    "type": "paragraph",
    "content": "Edited paragraph text",
    "attributes": {},
    "parentId": "root",
    "children": []
  },
  "document": {
    "_id": "67642a1b2c3d4e5f6a7b8c9d",
    "version": 3
  }
}
```

---

### 3. Delete Document

- **Endpoint:** `/api/documents/:id`
- **Method:** `DELETE`
- **Purpose:** Delete a document by its MongoDB ObjectId.
- **URL Parameter:** `id` (valid MongoDB ObjectId)

#### Example Request

```bash
curl -X DELETE http://localhost:5000/api/documents/67642a1b2c3d4e5f6a7b8c9d
```

#### Example Response (`200 OK`)

```json
{
  "message": "Document deleted",
  "id": "67642a1b2c3d4e5f6a7b8c9d"
}
```

#### How to Test

Run the full automated test suite from `backend/`:

```bash
npm test
```

---

## Day 6: Socket.io Integration & Document Room Lifecycle

WebSocket Server URL: `ws://localhost:5000` (via Socket.io)

### Client-to-Server Events

| Event | Payload | Purpose |
| :--- | :--- | :--- |
| `join-document` | `{ "documentId": "doc-101", "user": { "id": "u1", "name": "Alice" } }` | Join the Socket.io room `doc:<documentId>` for real-time collaboration. |
| `leave-document` | `{ "documentId": "doc-101" }` | Leave the document room and notify other collaborators. |

### Server-to-Client Events

| Event | Payload | Purpose |
| :--- | :--- | :--- |
| `joined-document` | `{ "documentId": "doc-101", "room": "doc:doc-101", "socketId": "...", "user": { "id": "u1", "name": "Alice" } }` | Confirms to the connecting client that it joined the document room. |
| `user-joined` | `{ "documentId": "doc-101", "socketId": "...", "user": { "id": "u1", "name": "Alice" } }` | Broadcast to other clients in the room when a new user joins. |
| `user-left` | `{ "documentId": "doc-101", "socketId": "...", "user": { "id": "u1", "name": "Alice" } }` | Broadcast to other clients when a user leaves or disconnects. |
| `socket-error` | `{ "message": "Valid documentId is required to join" }` | Sent when a client sends an invalid room payload. |

#### Example Client Usage (JavaScript)

```javascript
import { io } from "socket.io-client";

const socket = io("http://localhost:5000");

socket.emit("join-document", {
  documentId: "67642a1b2c3d4e5f6a7b8c9d",
  user: { id: "u1", name: "Alice" }
});

socket.on("joined-document", (data) => console.log("Joined:", data));
socket.on("user-joined", (data) => console.log("User joined:", data));
socket.on("user-left", (data) => console.log("User left:", data));
```

#### How to Test

Run the automated test suite (which spins up a live HTTP + Socket.io server and connects `socket.io-client` instances) from `backend/`:

```bash
npm test
```

---

## Day 7: Yjs CRDT Synchronization Engine

### WebSocket Events for Collaborative Sync

| Direction | Event | Payload | Purpose |
| :--- | :--- | :--- | :--- |
| Server -> Client | `yjs-sync-state` | `{ "documentId": "...", "update": "<Buffer>" }` | Automatically sent on `join-document` with the full encoded `Y.Doc` state. |
| Client -> Server | `sync-step-1` | `{ "documentId": "...", "stateVector": "<Buffer>" }` | Client sends its Yjs state vector to request only missing updates. |
| Server -> Client | `sync-step-2` | `{ "documentId": "...", "update": "<Buffer>" }` | Server responds with the encoded diff update relative to `stateVector`. |
| Client <-> Server | `yjs-update` | `{ "documentId": "...", "update": "<Buffer>", "senderId"?: "..." }` | Client sends incremental CRDT update; server applies it to the room `Y.Doc` and broadcasts to peers. |

#### Example Client Usage (`yjs` + `socket.io-client`)

```javascript
import * as Y from "yjs";
import { io } from "socket.io-client";

const ydoc = new Y.Doc();
const socket = io("http://localhost:5000");

socket.emit("join-document", { documentId: "doc-101", user: { name: "Alice" } });

socket.on("yjs-sync-state", ({ update }) => {
  Y.applyUpdate(ydoc, new Uint8Array(update), "remote");
});

socket.on("yjs-update", ({ update }) => {
  Y.applyUpdate(ydoc, new Uint8Array(update), "remote");
});

ydoc.on("update", (update, origin) => {
  if (origin !== "remote") {
    socket.emit("yjs-update", { documentId: "doc-101", update });
  }
});
```

#### How to Test

Run the test suite from `backend/`:

```bash
npm test
```

`tests/yjsSync.test.js` verifies concurrent edits from multiple clients converge identically without overwriting, late-joiner synchronization, and invalid payload handling.

---

## Day 8: Yjs State Persistence & AST Snapshot Sync

### How Persistence Works

- When a client emits `join-document` with a valid MongoDB `documentId`, the server hydrates the room's `Y.Doc` from `Document.yjsState` in MongoDB before sending `yjs-sync-state`.
- When `yjs-update` events arrive, the server schedules a debounced save (`500ms`) that stores:
  1. `yjsState` (encoded binary `Y.Doc` buffer)
  2. `content.children` (AST snapshot synced from `ydoc.getArray('blocks')`)
  3. Incremented `version`
- When the last client leaves or disconnects from a room, any pending save is flushed immediately.

### WebSocket Events

| Direction | Event | Payload | Purpose |
| :--- | :--- | :--- | :--- |
| Client -> Server | `save-document` | `{ "documentId": "67642a1b2c3d4e5f6a7b8c9d" }` | Immediately flush and persist the current `Y.Doc` state to MongoDB. |
| Server -> Client | `document-saved` | `{ "documentId": "67642a1b2c3d4e5f6a7b8c9d", "saved": true }` | Confirms whether the document state was saved to MongoDB. |

#### How to Test

Run the test suite from `backend/`:

```bash
npm test
```

`tests/yjsPersistence.test.js` verifies saving `yjsState` + AST block snapshots, clearing in-memory `Y.Doc` state (simulating a restart), and restoring all blocks via `loadYDocFromDB()`.

---

## Day 9: User Presence & Localized Block-Level Locking

### Presence & Block-Lock WebSocket Events

| Direction | Event | Payload | Purpose |
| :--- | :--- | :--- | :--- |
| Server -> Client | `presence-state` | `{ "documentId": "...", "activeUsers": [...], "locks": { "blk-1": { ... } } }` | Sent on `join-document` with current active users and active block locks. |
| Server -> Client | `active-users` | `{ "documentId": "...", "activeUsers": [...] }` | Broadcast to room when users join, leave, or disconnect. |
| Client <-> Server | `user-typing` | `{ "documentId": "...", "blockId": "blk-2", "isTyping": true }` | Broadcasts which block a user is currently editing. |
| Client -> Server | `lock-block` | `{ "documentId": "...", "blockId": "blk-1" }` | Request a localized lock on a single AST block. |
| Server -> Client | `block-locked` | `{ "documentId": "...", "blockId": "blk-1", "socketId": "...", "user": { ... } }` | Broadcast to room when a block lock is granted. |
| Server -> Client | `block-lock-rejected` | `{ "documentId": "...", "blockId": "blk-1", "lockedBy": { ... } }` | Sent to requester if another user already holds the lock on that block. |
| Client -> Server | `unlock-block` | `{ "documentId": "...", "blockId": "blk-1" }` | Release a block lock (only the lock owner may unlock). |
| Server -> Client | `block-unlocked` | `{ "documentId": "...", "blockId": "blk-1", "socketId": "...", "reason": "manual" \| "disconnect" }` | Broadcast when a lock is released manually or auto-released on disconnect. |

#### How to Test

Run the test suite from `backend/`:

```bash
npm test
```

`tests/presenceAndLocks.test.js` verifies active user tracking, typing indicators, block lock ownership, rejection of conflicting locks, and automatic lock release on disconnect.

---

## Day 10: 10-Concurrent-Client Simulation & Mid-Project Review Readiness

### 10-Client Concurrency Test (`tests/concurrentClients.test.js`)

- **Purpose:** Demonstrates conflict-free CRDT convergence across **10 simultaneous Socket.io + Yjs clients** editing the same document without overwrites.
- **What It Verifies:**
  1. All 10 clients connect and join the same document room (`activeUsers.length === 10`).
  2. All 10 clients concurrently insert a distinct AST block (`heading`, `paragraph`, `code`, `blockquote`) and emit `yjs-update` simultaneously.
  3. All 10 clients and the server's `Y.Doc` converge to the exact same 10 blocks with zero lost edits.

#### How to Run the 10-Client Demo

From `backend/`:

```bash
npm run test:concurrency
```

Or run the entire backend test suite:

```bash
npm test
```

### Mid-Project Review Checklist (Weeks 1–2 Complete)

- AST structure & layout diagrams: [`docs/AST_ARCHITECTURE.md`](./docs/AST_ARCHITECTURE.md)
- Markdown-to-JSON mapping specification: [`docs/AST_ARCHITECTURE.md`](./docs/AST_ARCHITECTURE.md)
- Nested MongoDB AST schema & recursive pre-save validation: `src/models/Document.js`
- Document & Block REST APIs: `POST/GET/PUT/PATCH/DELETE /api/documents`
- Working Socket.io + Yjs CRDT synchronization & MongoDB persistence: `src/sockets/syncHandler.js`, `src/sockets/yjsManager.js`
- User presence & localized block-level locking: `src/sockets/presenceHandler.js`
- 10-concurrent-client convergence test: `tests/concurrentClients.test.js`
