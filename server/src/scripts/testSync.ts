import assert from 'node:assert/strict';
import WebSocket from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { getBlocks } from '../collab/convert';
import { isRecord } from '../utils/http';

const API = 'http://localhost:4000';
const WS_URL = 'ws://localhost:4000/collab';

interface Client {
  name: string;
  doc: Y.Doc;
  provider: WebsocketProvider;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Creates a new document through the REST API and returns its id
async function createDocument(): Promise<string> {
  const response = await fetch(`${API}/api/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Sync test' }),
  });
  const body: unknown = await response.json();
  if (!isRecord(body) || typeof body.id !== 'string') {
    throw new Error('Could not create a document. Is the server running?');
  }
  return body.id;
}

// Connects one fake user and waits until the first sync finishes
function connect(docId: string, name: string): Promise<Client> {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(WS_URL, docId, doc, {
    WebSocketPolyfill: WebSocket as never,
  });
  provider.awareness.setLocalState({ user: { name } });

  return new Promise((resolve) => {
    const onSync = (synced: boolean): void => {
      if (!synced) return;
      provider.off('sync', onSync);
      resolve({ name, doc, provider });
    };
    provider.on('sync', onSync);
  });
}

// The text of the second block (the paragraph) of a client's copy
function paragraph(client: Client): Y.Text {
  const text = getBlocks(client.doc).get(1).get('text');
  if (!(text instanceof Y.Text)) throw new Error('paragraph block not found');
  return text;
}

async function main(): Promise<void> {
  const docId = await createDocument();
  console.log('Created document', docId);

  const sneha = await connect(docId, 'Sneha');
  const asha = await connect(docId, 'Asha');
  console.log('Both users connected and synced');

  // Test 1: both start with the same content
  assert.equal(paragraph(sneha).toString(), paragraph(asha).toString());
  console.log('Test 1 passed: both users see the same starting text');

  // Test 2: both type at the same moment
  const sneha_text = paragraph(sneha);
  const asha_text = paragraph(asha);
  sneha_text.insert(sneha_text.length, ' [from Sneha]');
  asha_text.insert(0, '[from Asha] ');
  await sleep(1000);

  const snehaSees = paragraph(sneha).toString();
  const ashaSees = paragraph(asha).toString();
  console.log('Sneha sees:', snehaSees);
  console.log('Asha sees: ', ashaSees);
  assert.equal(snehaSees, ashaSees);
  assert.ok(snehaSees.includes('[from Sneha]'));
  assert.ok(snehaSees.includes('[from Asha]'));
  console.log('Test 2 passed: both edits arrived, nothing lost');

  // Test 3: presence (each user can see the other)
  assert.equal(sneha.provider.awareness.getStates().size, 2);
  console.log('Test 3 passed: both users can see each other online');

  // Test 4: the edit was saved to MongoDB (the server saves after 1.5 seconds)
  await sleep(3000);
  const response = await fetch(`${API}/api/documents/${docId}`);
  const saved: unknown = await response.json();
  assert.ok(isRecord(saved));
  const savedText = JSON.stringify(saved.blocks);
  assert.ok(savedText.includes('[from Sneha]'));
  assert.ok(savedText.includes('[from Asha]'));
  console.log('Test 4 passed: edits are saved in the MongoDB database');

  sneha.provider.destroy();
  asha.provider.destroy();
  sneha.doc.destroy();
  asha.doc.destroy();
  console.log('\nAll sync tests passed');
  process.exit(0);
}

main().catch((error: unknown) => {
  console.error('Test failed:', error);
  process.exit(1);
});