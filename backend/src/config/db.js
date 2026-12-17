const mongoose = require('mongoose');

/**
 * Connects to MongoDB using Mongoose.
 * Uses process.env.MONGODB_URI or falls back to local MongoDB.
 *
 * @param {string} [uri] - Optional MongoDB connection string override.
 * @returns {Promise<boolean>} True if connected, false if connection failed.
 */
async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/syncdoc';

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`MongoDB connected: ${mongoose.connection.host}`);
    return true;
  } catch (error) {
    console.error('MongoDB connection failed:', error.message);
    return false;
  }
}

/**
 * Returns the current Mongoose connection status string.
 *
 * @returns {'connected' | 'disconnected'}
 */
function getDBStatus() {
  return mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
}

module.exports = { connectDB, getDBStatus };
