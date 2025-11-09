// main.js

// ======== GLOBALS ========
let token = null;
let socket = null;

// Simple shared key for encryption (demo only)
const ENCRYPTION_KEY = 'demo-shared-secret-key';

// ======== DOM ELEMENTS ========
const authDiv = document.getElementById('auth');
const chatDiv = document.getElementById('chat');

const regForm = document.getElementById('registerForm');
const regUsername = document.getElementById('regUsername');
const regPassword = document.getElementById('regPassword');
const regMsg = document.getElementById('regMsg');

const loginForm = document.getElementById('loginForm');
const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');
const loginMsg = document.getElementById('loginMsg');

const messagesDiv = document.getElementById('messages');
const messageForm = document.getElementById('messageForm');
const messageInput = document.getElementById('messageInput');

// ======== ENCRYPTION HELPERS (AES) ========
function encryptMessage(plainText) {
  const ciphertext = CryptoJS.AES.encrypt(plainText, ENCRYPTION_KEY).toString();
  return ciphertext;
}

function decryptMessage(ciphertext) {
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, ENCRYPTION_KEY);
    const plainText = bytes.toString(CryptoJS.enc.Utf8);
    return plainText || '[Decryption failed]';
  } catch (e) {
    return '[Decryption error]';
  }
}

// ======== UI HELPERS ========
function addSystemMessage(text) {
  const el = document.createElement('div');
  el.className = 'msg system';
  el.textContent = text;
  messagesDiv.appendChild(el);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

function addChatMessage(username, text, timestamp) {
  const el = document.createElement('div');
  el.className = 'msg';
  const timeStr = new Date(timestamp).toLocaleTimeString();
  el.innerHTML = `<span class="user">[${timeStr}] ${username}:</span> ${text}`;
  messagesDiv.appendChild(el);
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// ======== REGISTER ========
regForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  regMsg.textContent = '';

  const body = {
    username: regUsername.value.trim(),
    password: regPassword.value.trim()
  };

  try {
    const res = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      regMsg.textContent = data.message || 'Registration failed';
      return;
    }
    regMsg.textContent = 'Registered successfully. You can login now.';
    regForm.reset();
  } catch (err) {
    regMsg.textContent = 'Error: ' + err.message;
  }
});

// ======== LOGIN ========
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginMsg.textContent = '';

  const body = {
    username: loginUsername.value.trim(),
    password: loginPassword.value.trim()
  };

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      loginMsg.textContent = data.message || 'Login failed';
      return;
    }

    token = data.token;
    loginMsg.textContent = 'Login successful! Connecting to chat...';

    // Show chat UI
    authDiv.style.display = 'none';
    chatDiv.style.display = 'flex';

    connectSocket();
  } catch (err) {
    loginMsg.textContent = 'Error: ' + err.message;
  }
});

// ======== SOCKET CONNECTION ========
function connectSocket() {
  socket = io('/', {
    auth: { token }
  });

  socket.on('connect', () => {
    addSystemMessage('Connected to chat server.');
  });

  socket.on('disconnect', () => {
    addSystemMessage('Disconnected from chat server.');
  });

  // System messages (join/leave)
  socket.on('system', (msg) => {
    addSystemMessage(msg);
  });

  // Chat messages (ciphertext from server)
  socket.on('chat:message', (payload) => {
    const { from, ciphertext, timestamp } = payload;
    const decrypted = decryptMessage(ciphertext);
    addChatMessage(from, decrypted, timestamp);
  });
}

// ======== SEND MESSAGE ========
messageForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!socket) return;

  const text = messageInput.value.trim();
  if (!text) return;

  const ciphertext = encryptMessage(text);

  // Send only ciphertext to server
  socket.emit('chat:message', { ciphertext });

  messageInput.value = '';
});
