import express from 'express';
import type { Request, Response } from 'express';

const app = express();
const port = 4000;

app.get('/', (_req: Request, res: Response) => {
  res.send('SyncDoc server is running');
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});