const state = {
  merchant: null,
  upiId: null,
  amount: null,
  message: null,
  bank: null,
};

const storageKeys = {
  merchant: 'upi_demo_merchant',
  upiId: 'upi_demo_upiId',
  amount: 'upi_demo_amount',
  message: 'upi_demo_message',
  bank: 'upi_demo_bank',
  lastTxn: 'upi_demo_last_txn',
};

const socket = typeof io !== 'undefined' ? io() : null;

function saveState(key, value) {
  localStorage.setItem(storageKeys[key], value || '');
}

function loadState() {
  Object.keys(state).forEach((key) => {
    state[key] = localStorage.getItem(storageKeys[key]) || '';
  });
}

function showToast(message, amount) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = `
    <div>
      <div class="subtitle">Live payment</div>
      <strong>Rs ${amount} received</strong>
      <div class="subtitle">${message}</div>
    </div>
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function playTing() {
  const audio = new Audio('assets/phonepe-ting-ding.mp3');
  audio.volume = 0.7;
  audio.play().catch(() => {});
}

function formatAmount(value) {
  const num = Number(value || 0);
  return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getBankName(upiId) {
  const handle = (upiId || '').split('@')[1]?.toLowerCase() || '';
  const bankMap = {
    okhdfcbank: 'HDFC Bank',
    okicici: 'ICICI Bank',
    oksbi: 'State Bank of India',
    okaxis: 'Axis Bank',
    okkotak: 'Kotak Mahindra Bank',
    okindus: 'IndusInd Bank',
    okyesbank: 'Yes Bank',
    ybl: 'Yes Bank',
    paytm: 'Paytm Payments Bank',
    ibl: 'IDBI Bank',
    upi: 'UPI',
  };
  if (!handle) return 'Demo Bank';
  if (bankMap[handle]) return bankMap[handle];
  return handle.toUpperCase();
}

function formatMerchantName(rawName, upiId) {
  const cleaned = (rawName || '').trim();
  if (cleaned) return cleaned;
  const fallback = (upiId || '').split('@')[0] || 'Demo Merchant';
  return fallback
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function parseUpiString(text) {
  if (!text) return null;
  if (text.startsWith('upi://')) {
    const params = new URL(text).searchParams;
    const upiId = params.get('pa') || 'merchant@upi';
    const merchant = formatMerchantName(params.get('pn'), upiId);
    return {
      upiId,
      merchant,
      bank: getBankName(upiId),
    };
  }
  if (text.includes('@')) {
    const upiId = text.trim();
    return { upiId, merchant: formatMerchantName('', upiId), bank: getBankName(upiId) };
  }
  return null;
}

function initSocketNotifications() {
  if (!socket) return;
  const page = document.body.dataset.page;
  socket.on('payment:created', (txn) => {
    if (page === 'dashboard') {
      showToast(`${txn.merchant} • ${txn.id}`, txn.amount);
      playTing();
    }
  });
}

function initHome() {
  const historyEl = document.querySelector('[data-history]');
  if (!historyEl) return;

  fetch('/api/transactions')
    .then((res) => res.json())
    .then((data) => {
      const items = data.transactions || [];
      historyEl.innerHTML =
        items
          .slice(0, 5)
          .map(
            (txn) => `
          <div class="list-item">
            <div>
              <div>${txn.merchant}</div>
              <div class="subtitle">${new Date(txn.timestamp).toLocaleString()}</div>
            </div>
            <div class="badge">Rs ${formatAmount(txn.amount)}</div>
          </div>
        `,
          )
          .join('') || '<div class="subtitle">No payments yet</div>';
    })
    .catch(() => {
      historyEl.innerHTML = '<div class="subtitle">Unable to load history</div>';
    });
}

function initScanner() {
  const qrContainer = document.getElementById('qr-reader');
  const statusEl = document.querySelector('[data-scan-status]');
  const permissionBtn = document.querySelector('[data-permission-btn]');
  if (!qrContainer || typeof Html5Qrcode === 'undefined') return;

  const qr = new Html5Qrcode('qr-reader');
  let cameraActive = false;
  const cameraConfig = { facingMode: 'environment' };
  const cameraOptions = { fps: 10, qrbox: 250 };
  const onScanSuccess = (decodedText) => {
    const data = parseUpiString(decodedText);
    if (!data) {
      if (statusEl) statusEl.textContent = 'This QR does not contain UPI details.';
      return;
    }
    saveState('upiId', data.upiId);
    saveState('merchant', data.merchant);
    saveState('bank', data.bank);
    qr.stop().then(() => {
      cameraActive = false;
      window.location.href = 'pay.html';
    });
  };

  Html5Qrcode.getCameras()
    .then((devices) => {
      if (!devices || !devices.length) {
        qrContainer.innerHTML = '<div class="subtitle">Camera not available</div>';
        return;
      }
      qr.start(cameraConfig, cameraOptions, onScanSuccess).then(() => {
        cameraActive = true;
        if (permissionBtn) permissionBtn.classList.add('hidden');
        if (statusEl) statusEl.textContent = '';
      });
    })
    .catch(() => {
      if (statusEl) statusEl.textContent = 'Camera permission denied.';
      if (permissionBtn) permissionBtn.classList.remove('hidden');
    });

  const demoBtn = document.querySelector('[data-demo-qr]');
  if (demoBtn) {
    demoBtn.addEventListener('click', () => {
      saveState('upiId', 'demo@upi');
      saveState('merchant', 'Cafe Mohini');
      saveState('bank', 'Demo Bank');
      window.location.href = 'pay.html';
    });
  }

  const fileInput = document.querySelector('.qr-file');
  const uploadBtn = document.querySelector('[data-upload-qr]');
  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const supportedTypes = ['image/png', 'image/jpeg', 'image/webp'];
      if (statusEl) statusEl.textContent = `Reading QR from image (${file.name})...`;
      if (!supportedTypes.includes(file.type)) {
        if (statusEl) statusEl.textContent = 'Unsupported image format. Please use PNG or JPG.';
        fileInput.value = '';
        return;
      }
      const runScanFile = () =>
        qr
          .scanFile(file, true)
          .then((decodedText) => {
            const data = parseUpiString(decodedText);
            if (!data) {
              if (statusEl) {
                statusEl.textContent = 'QR read, but no UPI details found.';
              }
              return;
            }
            saveState('upiId', data.upiId);
            saveState('merchant', data.merchant);
            saveState('bank', data.bank);
            window.location.href = 'pay.html';
          })
          .catch(async () => {
            // Fallback: try jsQR on the image data
            try {
              const decodedText = await decodeQrWithJsQr(file);
              if (!decodedText) {
                if (statusEl) {
                  statusEl.textContent = 'Unable to read QR from image. Try a clearer PNG/JPG.';
                }
                return;
              }
              const data = parseUpiString(decodedText);
              if (!data) {
                if (statusEl) {
                  statusEl.textContent = 'QR read, but no UPI details found.';
                }
                return;
              }
              saveState('upiId', data.upiId);
              saveState('merchant', data.merchant);
              saveState('bank', data.bank);
              window.location.href = 'pay.html';
            } catch {
              if (statusEl) {
                statusEl.textContent = 'Unable to read QR from image. Try a clearer PNG/JPG.';
              }
            }
          })
          .finally(() => {
            fileInput.value = '';
            if (!cameraActive) {
              qr.start(cameraConfig, cameraOptions, onScanSuccess).then(() => {
                cameraActive = true;
              }).catch(() => {});
            }
          });

      if (cameraActive) {
        qr.stop().then(() => {
          cameraActive = false;
          runScanFile();
        }).catch(runScanFile);
      } else {
        runScanFile();
      }
    });
  }

  const torchBtn = document.querySelector('[data-torch]');
  if (torchBtn) {
    torchBtn.addEventListener('click', () => {
      document.body.classList.toggle('torch-on');
    });
  }

  if (permissionBtn) {
    permissionBtn.addEventListener('click', () => {
      if (statusEl) statusEl.textContent = 'Requesting camera permission...';
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'environment' } })
        .then((stream) => {
          stream.getTracks().forEach((track) => track.stop());
          return qr.start(cameraConfig, cameraOptions, onScanSuccess);
        })
        .then(() => {
          cameraActive = true;
          permissionBtn.classList.add('hidden');
          if (statusEl) statusEl.textContent = '';
        })
        .catch(() => {
          if (statusEl) statusEl.textContent = 'Please allow camera access in browser settings.';
        });
    });
  }
}

function decodeQrWithJsQr(file) {
  return new Promise((resolve) => {
    if (typeof jsQR === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(imageData.data, imageData.width, imageData.height);
        resolve(result ? result.data : null);
      };
      img.onerror = () => resolve(null);
      img.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function initPay() {
  loadState();
  const merchantEl = document.querySelector('[data-merchant]');
  const upiEl = document.querySelector('[data-upi]');
  const bankEl = document.querySelector('[data-bank]');
  const avatarEl = document.querySelector('[data-avatar]');
  if (merchantEl) merchantEl.textContent = state.merchant || 'Demo Merchant';
  if (upiEl) upiEl.textContent = state.upiId || 'merchant@upi';
  if (bankEl) bankEl.textContent = state.bank || 'Demo Bank';
  if (avatarEl) {
    const initials = (state.merchant || 'DM')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('');
    avatarEl.textContent = initials || 'DM';
  }

  const amountInput = document.querySelector('input[name="amount"]');
  const messageInput = document.querySelector('textarea[name="message"]');

  if (amountInput) amountInput.value = state.amount || '';
  if (messageInput) messageInput.value = state.message || '';

  const form = document.querySelector('form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveState('amount', amountInput.value);
      saveState('message', messageInput.value);
      window.location.href = 'bank.html';
    });
  }
}

function initBank() {
  loadState();
  const amountEl = document.querySelector('[data-amount]');
  const payBtn = document.querySelector('[data-pay-btn]');
  const bankItems = document.querySelectorAll('.bank-item');
  const formatted = `Rs ${formatAmount(state.amount || 0)}`;

  if (amountEl) amountEl.textContent = formatted;
  if (payBtn) payBtn.textContent = `Pay ${formatted}`;

  const setSelected = (button) => {
    bankItems.forEach((item) => item.classList.remove('selected'));
    if (button) {
      button.classList.add('selected');
      saveState('bank', button.dataset.bank);
    }
  };

  if (bankItems.length) setSelected(bankItems[0]);

  bankItems.forEach((button) => {
    button.addEventListener('click', () => {
      setSelected(button);
    });
  });

  if (payBtn) {
    payBtn.addEventListener('click', () => {
      const selected = document.querySelector('.bank-item.selected');
      if (selected) saveState('bank', selected.dataset.bank);
      window.location.href = 'pin.html';
    });
  }
}

function initPin() {
  loadState();
  const dots = document.querySelectorAll('.pin-dot');
  const keypadButtons = document.querySelectorAll('[data-key]');
  const resetButton = document.querySelector('[data-reset]');
  let pin = '';

  const updateDots = () => {
    dots.forEach((dot, index) => {
      dot.classList.toggle('filled', index < pin.length);
    });
  };

  const finishPin = () => {
    saveState('lastTxn', Date.now().toString());
    setTimeout(() => {
      window.location.href = 'success.html';
    }, 600);
  };

  keypadButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (pin.length >= 6) return;
      pin += button.dataset.key;
      updateDots();
      if (pin.length === 6) finishPin();
    });
  });

  if (resetButton) {
    resetButton.addEventListener('click', () => {
      pin = '';
      updateDots();
    });
  }
}

function initSuccess() {
  loadState();
  const merchantEl = document.querySelector('[data-merchant]');
  const amountEl = document.querySelector('[data-amount]');
  const txnEl = document.querySelector('[data-txn]');
  const bankEl = document.querySelector('[data-bank]');
  const timeEl = document.querySelector('[data-time]');
  const alertEl = document.querySelector('[data-alert]');

  const txnId = `UPI${Math.floor(Math.random() * 900000 + 100000)}`;
  if (merchantEl) merchantEl.textContent = state.merchant || 'Demo Merchant';
  if (amountEl) amountEl.textContent = `Rs ${formatAmount(state.amount || 0)}`;
  if (txnEl) txnEl.textContent = txnId;
  if (bankEl) bankEl.textContent = state.bank || 'Demo Bank';
  if (timeEl) {
    timeEl.textContent = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }
  if (alertEl) alertEl.textContent = `Payment received: Rs ${formatAmount(state.amount || 0)}`;

  if (socket) {
    socket.emit('payment:success', {
      merchant: state.merchant,
      upiId: state.upiId,
      amount: state.amount || 0,
      message: state.message,
      bank: state.bank,
    });
  }
}

function initDashboard() {
  const totalPaymentsEl = document.querySelector('[data-total-payments]');
  const totalAmountEl = document.querySelector('[data-total-amount]');
  const tableBody = document.querySelector('[data-transactions]');
  const chartCanvas = document.getElementById('amountChart');
  let chart;

  const updateUI = (transactions) => {
    if (totalPaymentsEl) totalPaymentsEl.textContent = transactions.length;
    const totalAmount = transactions.reduce((sum, txn) => sum + Number(txn.amount || 0), 0);
    if (totalAmountEl) totalAmountEl.textContent = `Rs ${formatAmount(totalAmount)}`;

    if (tableBody) {
      tableBody.innerHTML =
        transactions
          .slice(0, 8)
          .map(
            (txn) => `
          <div class="list-item">
            <div>
              <div>${txn.merchant}</div>
              <div class="subtitle">${txn.bank} • ${new Date(txn.timestamp).toLocaleTimeString()}</div>
            </div>
            <div class="badge">Rs ${formatAmount(txn.amount)}</div>
          </div>
        `,
          )
          .join('') || '<div class="subtitle">No payments yet</div>';
    }

    if (chartCanvas && window.Chart) {
      const amounts = transactions.slice(0, 6).reverse().map((txn) => txn.amount);
      const labels = transactions.slice(0, 6).reverse().map((txn, index) => `Txn ${index + 1}`);
      if (!chart) {
        chart = new Chart(chartCanvas, {
          type: 'line',
          data: {
            labels,
            datasets: [
              {
                label: 'Payment Amounts',
                data: amounts,
                borderColor: '#1f5eff',
                backgroundColor: 'rgba(31, 94, 255, 0.2)',
                tension: 0.35,
                fill: true,
              },
            ],
          },
          options: {
            plugins: { legend: { display: false } },
            scales: {
              y: {
                ticks: { color: '#99a7be' },
                grid: { color: 'rgba(255,255,255,0.06)' },
              },
              x: {
                ticks: { color: '#99a7be' },
                grid: { color: 'rgba(255,255,255,0.04)' },
              },
            },
          },
        });
      } else {
        chart.data.labels = labels;
        chart.data.datasets[0].data = amounts;
        chart.update();
      }
    }
  };

  fetch('/api/transactions')
    .then((res) => res.json())
    .then((data) => updateUI(data.transactions || []))
    .catch(() => updateUI([]));

  if (socket) {
    socket.on('payment:created', (txn) => {
      fetch('/api/transactions')
        .then((res) => res.json())
        .then((data) => updateUI(data.transactions || []))
        .catch(() => updateUI([txn]));
    });
  }
}

initSocketNotifications();

const page = document.body.dataset.page;
if (page === 'home') initHome();
if (page === 'scan') initScanner();
if (page === 'pay') initPay();
if (page === 'bank') initBank();
if (page === 'pin') initPin();
if (page === 'success') initSuccess();
if (page === 'dashboard') initDashboard();
