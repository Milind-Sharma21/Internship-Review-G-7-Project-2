import dotenv from 'dotenv';

dotenv.config();

function read(name: string, fallback: string): string {
  const value = process.env[name];
  return value !== undefined && value !== '' ? value : fallback;
}

export const config = {
  port: Number(read('PORT', '4000')),
  mongoUri: read('MONGODB_URI', 'mongodb://127.0.0.1:27017/syncdoc'),
  clientOrigin: read('CLIENT_ORIGIN', 'http://localhost:5173'),
} as const;