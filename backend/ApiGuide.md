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
