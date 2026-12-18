import dotenv from 'dotenv';

dotenv.config();

function read(name: string, fallback: string): string {
  const value = process.env[name];
  return value !== undefined && value !== '' ? value : fallback;
}

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing ${name}. Add it to server/.env`);
  }
  return value;
}

export const config = {
  port: Number(read('PORT', '4000')),
  mongoUri: required('MONGODB_URI'),
  clientOrigin: read('CLIENT_ORIGIN', 'http://localhost:5173'),
} as const;