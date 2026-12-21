require('dotenv').config();
const http = require('http');
const app = require('./app');
const { connectDB } = require('./config/db');
const { setupSocketIO } = require('./sockets/syncHandler');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);
const io = setupSocketIO(server);

// Start HTTP + Socket.io server immediately and connect to MongoDB in the background
server.listen(PORT, () => {
  console.log(`SyncDoc backend server running on http://localhost:${PORT}`);
});

connectDB();

module.exports = { server, io };
