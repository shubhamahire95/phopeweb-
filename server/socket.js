const crypto = require('crypto');

const transactions = [];

function buildTransaction(payload) {
  const amount = Number(payload.amount || 0);
  const merchant = payload.merchant || 'Unknown Merchant';
  const upiId = payload.upiId || 'unknown@upi';
  const bank = payload.bank || 'Demo Bank';
  const message = payload.message || '';
  const timestamp = new Date().toISOString();

  return {
    id: `TXN${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    merchant,
    upiId,
    bank,
    amount,
    message,
    timestamp,
  };
}

function registerSocketHandlers(io) {
  io.on('connection', (socket) => {
    socket.emit('payment:init', { transactions });

    socket.on('payment:success', (payload = {}) => {
      const transaction = buildTransaction(payload);
      transactions.unshift(transaction);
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
