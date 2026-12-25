## Live collaboration
Each open document is a room on the server (`ws://localhost:4000/collab/<documentId>`).
Edits are merged with Yjs (CRDT). The server saves the live state in `yjsstates`
and the validated block tree in `documents`.
Presence (who is online) and block locks ("X is editing") use Yjs awareness.

## Markdown to JSON
`POST /api/documents/import-markdown` with `{ "title": "...", "markdown": "..." }`
converts Markdown into the block tree.

## Tests
- `npm run test:ast -w server` - tree validation
- `npm run test:convert -w server` - AST and Yjs conversion
- `npm run test:markdown -w server` - Markdown parser
- `npm run test:sync -w server` - live sync (server must be running)
- `npm run load-test -w server` - 10 clients editing at once (server must be running)
- `npm run test -w client` - cursor logic