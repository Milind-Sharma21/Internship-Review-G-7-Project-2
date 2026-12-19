import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { config } from './config';
import { isDbConnected } from './db';
import { documentsRouter } from './routes/documents';

export function createApp(): express.Express {
  const app = express();

  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req: Request, res: Response) => {
    res.send('SyncDoc server is running');
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      database: isDbConnected() ? 'connected' : 'disconnected',
      time: new Date().toISOString(),
    });
  });

  app.use('/api/documents', documentsRouter);

  // Catches errors from any route and sends a clean JSON reply
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: err.message });
  });

  return app;
}