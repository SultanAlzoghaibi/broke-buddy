const BALANCE_STUB = 100.0;
const SERVER_URL = 'http://localhost:3847';

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'GET_BALANCE') {
    sendResponse({ balance: BALANCE_STUB });
    return false;
  }

  if (msg.type === 'ROAST') {
    handleRoast(msg.payload)
      .then((text) => sendResponse({ text }))
      .catch((err) => sendResponse({ text: fallbackRoast(msg.payload, err) }));
    return true;
  }

  if (msg.type === 'NEGOTIATE') {
    handleNegotiate(msg.payload)
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ approved: false, text: err.message }));
    return true;
  }

  if (msg.type === 'SERVER_HEALTH') {
    checkServerHealth()
      .then((status) => sendResponse(status))
      .catch(() => sendResponse({ ok: false, hasApiKey: false }));
    return true;
  }

  return false;
});

function fallbackRoast({ balance, price, itemName }, err) {
  const remaining = (balance - price).toFixed(2);
  const item = itemName || 'this thing';
  if (err?.message?.includes('server') || err?.message?.includes('fetch')) {
    return `You have $${balance.toFixed(2)} and you're trying to buy "${item}" for $${price.toFixed(2)}? That's not smart!! (Start the server: cd server && npm install && npm start — and set OPENAI_API_KEY in server/.env)`;
  }
  return `You have $${balance.toFixed(2)} left and you're spending $${price.toFixed(2)} on "${item}"? Bold. You'll have $${remaining} left — that's not smart!!`;
}

async function checkServerHealth() {
  const res = await fetch(`${SERVER_URL}/health`);
  if (!res.ok) throw new Error('Server unhealthy');
  return res.json();
}

async function handleRoast({ balance, price, itemName, url }) {
  const res = await fetch(`${SERVER_URL}/roast`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ balance, price, itemName, url }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Server error ${res.status}: ${errBody}`);
  }

  const data = await res.json();
  return data.text?.trim() || fallbackRoast({ balance, price, itemName });
}

async function handleNegotiate({ userText, messages, context }) {
  const res = await fetch(`${SERVER_URL}/negotiate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userText, messages, context }),
  });

  if (!res.ok) {
    const errBody = await res.text();
    throw new Error(`Server error ${res.status}: ${errBody}`);
  }

  return res.json();
}
