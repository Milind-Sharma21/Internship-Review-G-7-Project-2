import http from 'node:http';
import { createApp } from './app';
import { attachCollab } from './collab/yjsServer';
import { config } from './config';
import { connectDb } from './db';

async function main(): Promise<void> {
  await connectDb();

  const server = http.createServer(createApp());
  attachCollab(server);

  server.listen(config.port, () => {
    console.log(`SyncDoc server on http://localhost:${config.port}`);
  });
}

main().catch((error: unknown) => {
  console.error('Failed to start:', error);
  process.exit(1);
});