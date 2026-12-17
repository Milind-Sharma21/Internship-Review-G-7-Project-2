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
