import WebSocket from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { getBlocks } from '../collab/convert';
import { isRecord } from '../utils/http';

const CLIENTS = Number(process.env.CLIENTS ?? 10);
const EDITS_PER_CLIENT = Number(process.env.EDITS ?? 50);
const API = process.env.API_URL ?? 'http://localhost:4000';
const WS_URL = `${API.replace(/^http/, 'ws')}/collab`;

interface Client {
  index: number;
  doc: Y.Doc;
  provider: WebsocketProvider;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Each client types its own special character, so we can count them afterwards
function markerOf(index: number): string {
  return String.fromCharCode(0xe000 + index);
}

async function createDocument(): Promise<string> {
  const response = await fetch(`${API}/api/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: `Stress test ${new Date().toISOString()}` }),
  });
  const body: unknown = await response.json();
  if (!isRecord(body) || typeof body.id !== 'string') {
    throw new Error('Could not create a document. Is the server running?');
  }
  return body.id;
}

function connect(docId: string, index: number): Promise<Client> {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(WS_URL, docId, doc, {
    WebSocketPolyfill: WebSocket as never,
  });
  return new Promise((resolve) => {
    const onSync = (synced: boolean): void => {
      if (!synced) return;
      provider.off('sync', onSync);
      resolve({ index, doc, provider });
    };
    provider.on('sync', onSync);
  });
}

// The text of block number 1 (the paragraph)
function paragraphText(doc: Y.Doc): Y.Text {
  const text = getBlocks(doc).get(1).get('text');
  if (!(text instanceof Y.Text)) throw new Error('paragraph block not found');
  return text;
}

// All the text of the document in one string, used to compare copies
function snapshot(doc: Y.Doc): string {
  return getBlocks(doc)
    .toArray()
    .map((block) => {
      const text = block.get('text');
      return text instanceof Y.Text ? text.toString() : '';
    })
    .join('\u0000');
}

// One client types its character many times at random positions
async function typeRandomly(client: Client): Promise<void> {
  const marker = markerOf(client.index);
  const text = paragraphText(client.doc);
  for (let n = 0; n < EDITS_PER_CLIENT; n += 1) {
    const position = Math.floor(Math.random() * (text.length + 1));
    text.insert(position, marker);
    await sleep(5 + Math.random() * 15);
  }
}

async function main(): Promise<void> {
  const docId = await createDocument();
  console.log(`Document ${docId}. Connecting ${CLIENTS} clients...`);

  const clients = await Promise.all(
    Array.from({ length: CLIENTS }, (_, index) => connect(docId, index)),
  );
  console.log('All clients are connected. Everyone types into the SAME paragraph now...');

  const started = Date.now();
  await Promise.all(clients.map((client) => typeRandomly(client)));

  // wait until every copy is identical (at most 30 seconds)
  let converged = false;
  while (Date.now() - started < 30_000) {
    const first = snapshot(clients[0].doc);
    if (clients.every((client) => snapshot(client.doc) === first)) {
      converged = true;
      break;
    }
    await sleep(100);
  }
  const elapsed = Date.now() - started;

  // count how many of each client's characters survived
  const finalText = paragraphText(clients[0].doc).toString();
  let lost = 0;
  for (const client of clients) {
    const found = finalText.split(markerOf(client.index)).length - 1;
    if (found !== EDITS_PER_CLIENT) {
      lost += Math.abs(EDITS_PER_CLIENT - found);
      console.log(`Client ${client.index}: expected ${EDITS_PER_CLIENT}, found ${found}`);
    }
  }

  console.log('------------------------------------------');
  console.log(`Clients:             ${CLIENTS}`);
  console.log(`Edits per client:    ${EDITS_PER_CLIENT}`);
  console.log(`Total edits:         ${CLIENTS * EDITS_PER_CLIENT}`);
  console.log(`All copies identical: ${converged ? 'YES' : 'NO'}`);
  console.log(`Lost edits:          ${lost}`);
  console.log(`Time until identical: ${elapsed} ms`);
  const passed = converged && lost === 0;
  console.log(passed ? 'RESULT: PASS' : 'RESULT: FAIL');

  for (const client of clients) {
    client.provider.destroy();
    client.doc.destroy();
  }
  process.exit(passed ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});