// server.js
require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

// ======== CONFIG ========
const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-secret'; // change in real apps
const PORT = process.env.PORT || 3000;

// In-memory users (for demo only - resets when server restarts)
const users = []; // { username, passwordHash }

// ======== MIDDLEWARE ========
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // serves frontend files

// ======== AUTH ROUTES ========

// Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password)
    return res.status(400).json({ message: 'Username and password required' });

  const existing = users.find(u => u.username === username);
  if (existing)
    return res.status(400).json({ message: 'Username already taken' });

  const passwordHash = await bcrypt.hash(password, 10);
  users.push({ username, passwordHash });

  return res.json({ message: 'User registered successfully' });
});

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;

  const user = users.find(u => u.username === username);
  if (!user)
    return res.status(400).json({ message: 'Invalid username or password' });

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok)
    return res.status(400).json({ message: 'Invalid username or password' });

  const token = jwt.sign({ username }, JWT_SECRET, { expiresIn: '1h' });

  return res.json({ token });
});

// ======== SOCKET.IO AUTH MIDDLEWARE ========

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('No token provided'));

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = { username: payload.username };
    next();
  } catch (err) {
    next(new Error('Invalid token'));
  }
});

// ======== SOCKET.IO EVENTS ========

io.on('connection', (socket) => {
  console.log('User connected:', socket.user.username);

  // Notify others a user joined
  socket.broadcast.emit('system', `${socket.user.username} joined the chat`);

  // Listen for chat messages (ciphertext)
  socket.on('chat:message', (payload) => {
    // payload: { ciphertext }
    const { ciphertext } = payload;

    // Broadcast to everyone including sender
    io.emit('chat:message', {
      from: socket.user.username,
      ciphertext,
      timestamp: new Date().toISOString()
    });
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.user.username);
    socket.broadcast.emit('system', `${socket.user.username} left the chat`);
  });
});

// ======== START SERVER ========
server.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
