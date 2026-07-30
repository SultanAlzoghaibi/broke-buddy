const serverDot = document.getElementById('serverDot');
const serverStatus = document.getElementById('serverStatus');

chrome.runtime.sendMessage({ type: 'SERVER_HEALTH' }, (status) => {
  if (status?.ok && status?.hasApiKey) {
    serverDot.className = 'status-dot ok';
    serverStatus.textContent = 'running, API key set';
  } else if (status?.ok) {
    serverDot.className = 'status-dot bad';
    serverStatus.textContent = 'running, but OPENAI_API_KEY missing in .env';
  } else {
    serverDot.className = 'status-dot bad';
    serverStatus.textContent = 'not running — start with npm start in server/';
  }
});
