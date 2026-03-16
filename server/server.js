const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { registerSocketHandlers, getTransactions, getSummary } = require('./socket');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

registerSocketHandlers(io);

app.get('/api/transactions', (req, res) => {
  res.json({ transactions: getTransactions() });
});

app.get('/api/summary', (req, res) => {
  res.json(getSummary());
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`UPI demo server running on http://localhost:${PORT}`);
});
