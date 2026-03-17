const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const dataFile = path.join(__dirname, 'transactions.json');
let transactions = [];

function loadTransactions() {
  try {
    if (!fs.existsSync(dataFile)) {
      saveTransactions();
      return;
    }
    const raw = fs.readFileSync(dataFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) transactions = parsed;
  } catch {
    transactions = [];
  }
}

function saveTransactions() {
  try {
    fs.writeFileSync(dataFile, JSON.stringify(transactions.slice(0, 200), null, 2));
  } catch {
    // Ignore persistence errors in demo
  }
}

loadTransactions();

function buildTransaction(payload) {
  const amount = Number(payload.amount || 0);
  const merchant = payload.merchant || 'Unknown Merchant';
  const upiId = payload.upiId || 'unknown@upi';
  const bank = payload.bank || 'Demo Bank';
  const message = payload.message || '';
  const type = payload.type || 'paid';
  const timestamp = new Date().toISOString();

  return {
    id: `TXN${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    merchant,
    upiId,
    bank,
    amount,
    message,
    type,
    timestamp,
  };
}

function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    socket.emit('payment:init', { transactions });

    socket.on('payment:success', (payload = {}) => {
      const transaction = buildTransaction(payload);
      transactions.unshift(transaction);
      saveTransactions();
      io.emit('payment:created', transaction);
    });
  });
}

function getTransactions() {
  return transactions;
}

function getSummary() {
  const totalPayments = transactions.length;
  const totalAmount = transactions.reduce((sum, txn) => sum + Number(txn.amount || 0), 0);
  return { totalPayments, totalAmount };
}

module.exports = {
  registerSocketHandlers,
  getTransactions,
  getSummary,
};
