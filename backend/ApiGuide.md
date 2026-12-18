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
