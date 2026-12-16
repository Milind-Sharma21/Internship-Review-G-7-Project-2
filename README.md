# SyncDoc - Collaborative Document Engine

SyncDoc is a collaborative document editor with AST-based conflict resolution.
Multiple users can edit the same document at the same time without losing work.

## Tech stack
- Backend: Node.js, Express, Mongoose, MongoDB, Yjs (CRDT), ws
- Frontend: React, TypeScript

## How to run (so far)
1. Install Node.js, Git and MongoDB
2. `npm install`
3. Create `server/.env` from `server/.env.example`
4. `npm run dev:server`
5. Open http://localhost:4000