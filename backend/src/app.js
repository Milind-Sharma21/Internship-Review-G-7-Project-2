const express = require('express');
const cors = require('cors');
const { getDBStatus } = require('./config/db');
const documentRoutes = require('./routes/documentRoutes');

const app = express();

// Enable CORS for frontend communication
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
    credentials: true,
  })
);

// Parse incoming JSON request bodies
app.use(express.json());

/**
 * Health check endpoint to verify the backend server is running.
 */
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'SyncDoc Backend',
    database: getDBStatus(),
    timestamp: new Date().toISOString(),
  });
});

// Document REST API routes
app.use('/api/documents', documentRoutes);

// Handle unknown routes (404)
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.originalUrl,
  });
});

// Basic centralized error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

module.exports = app;
