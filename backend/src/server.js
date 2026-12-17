require('dotenv').config();
const http = require('http');
const app = require('./app');
const { connectDB } = require('./config/db');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Start HTTP server immediately and connect to MongoDB in the background
server.listen(PORT, () => {
  console.log(`SyncDoc backend server running on http://localhost:${PORT}`);
});

connectDB();

module.exports = server;
