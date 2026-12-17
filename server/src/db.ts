import mongoose from 'mongoose';
import { config } from './config';

export async function connectDb(): Promise<void> {
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log('MongoDB connected');
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}