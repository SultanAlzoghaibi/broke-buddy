import { BrokeBuddyFace } from './face.js';

const panel = document.getElementById('panel');
const headline = document.getElementById('headline');
const statBalance = document.getElementById('stat-balance');
const statPrice = document.getElementById('stat-price');
const statRemaining = document.getElementById('stat-remaining');
const generating = document.getElementById('generating');
const genLabel = document.getElementById('gen-label');
const messageWrap = document.getElementById('message-wrap');
const messageEl = document.getElementById('message');
const cursor = document.getElementById('cursor');
const negotiation = document.getElementById('negotiation');
const convThread = document.getElementById('conv-thread');
const convInput = document.getElementById('conv-input');
const convHint = document.getElementById('conv-hint');
const btnSend = document.getElementById('btn-send');
const actions = document.getElementById('actions');
const btnCancel = document.getElementById('btn-cancel');
const btnProceed = document.getElementById('btn-proceed');
const approvedBanner = document.getElementById('approved-banner');
const approvedBannerText = document.getElementById('approved-banner-text');
const frozenBadge = document.getElementById('frozen-badge');
const finalMessage = document.getElementById('final-message');
const finalMessageText = document.getElementById('final-message-text');
const finalCursor = document.getElementById('final-cursor');

let face;
let typewriterTimer = null;
let finalTypewriterTimer = null;
let purchaseContext = null;
let convMessages = [];
let isApproved = false;
let isNegotiating = false;

function initFace() {
  face = new BrokeBuddyFace(document.getElementById('face-canvas'));
}

function formatMoney(n) {
  return `$${n.toFixed(2)}`;
}

function setStats({ balance, price }) {
  const remaining = balance - price;
  statBalance.textContent = formatMoney(balance);
  statPrice.textContent = formatMoney(price);
  statRemaining.textContent = formatMoney(remaining);
  statRemaining.classList.remove('danger', 'warn');
  if (remaining < 0) statRemaining.classList.add('danger');
  else if (remaining < 20) statRemaining.classList.add('warn');
}

function showGenerating(label) {
  generating.hidden = false;
  genLabel.textContent = label || 'AI is judging your choices...';
}

function hideGenerating() {
  generating.hidden = true;
}

function typewriter(text, { onComplete, charsPerTick = 2, tickMs = 28 } = {}) {
  if (typewriterTimer) clearInterval(typewriterTimer);
  messageEl.textContent = '';
  messageWrap.hidden = false;
  cursor.style.display = 'inline-block';
  face?.setTalking(true);

  let i = 0;
  typewriterTimer = setInterval(() => {
    if (i >= text.length) {
      clearInterval(typewriterTimer);
      typewriterTimer = null;
      face?.setTalking(false);
      cursor.style.display = 'none';
      onComplete?.();
      return;
    }
    messageEl.textContent += text.slice(i, i + charsPerTick);
    i += charsPerTick;
  }, tickMs);
}

function typewriterFinal(text, onComplete) {
  if (finalTypewriterTimer) clearInterval(finalTypewriterTimer);
  finalMessageText.textContent = '';
  finalMessage.hidden = false;
  finalCursor.style.display = 'inline-block';
  face?.setTalking(true);

  let i = 0;
  finalTypewriterTimer = setInterval(() => {
    if (i >= text.length) {
      clearInterval(finalTypewriterTimer);
      finalTypewriterTimer = null;
      face?.setTalking(false);
      finalCursor.style.display = 'none';
      onComplete?.();
      return;
    }
    finalMessageText.textContent += text.slice(i, i + 2);
    i += 2;
  }, 32);
}

function closeOverlay(action) {
  window.parent.postMessage({ source: 'broke-buddy-overlay', type: 'CLOSE', action }, '*');
}

function appendConvMsg(role, text, { verdict } = {}) {
  const el = document.createElement('div');
  el.className = `conv-msg ${role}`.trim();

  const body = document.createElement('div');
  body.textContent = text;
  el.appendChild(body);

  if (role === 'ai' && verdict !== undefined) {
    const badge = document.createElement('div');
    badge.className = `conv-verdict ${verdict ? 'true' : 'false'}`;
    badge.textContent = verdict ? '↑ VERDICT: TRUE' : '↓ VERDICT: FALSE';
    el.appendChild(badge);
  }

  convThread.appendChild(el);
  convThread.scrollTop = convThread.scrollHeight;
}

function requestNegotiation(userText) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomUUID();
    const handler = (event) => {
      if (event.data?.source !== 'broke-buddy-parent') return;
      if (event.data.type === 'NEGOTIATE_RESPONSE' && event.data.id === id) {
        window.removeEventListener('message', handler);
        if (event.data.error) reject(new Error(event.data.error));
        else resolve(event.data.payload);
      }
    };
    window.addEventListener('message', handler);
    window.parent.postMessage({
      source: 'broke-buddy-overlay',
      type: 'NEGOTIATE_REQUEST',
      id,
      payload: {
        userText,
        messages: convMessages,
        context: purchaseContext,
      },
    }, '*');
  });
}

function grantApproval(finalText) {
  isApproved = true;
  panel.classList.add('approved-mode');
  frozenBadge.textContent = 'UNLOCKED';
  frozenBadge.classList.add('unlocked');
  face?.setMood('happy');

  document.getElementById('conv-compose').hidden = true;
  convHint.hidden = true;
  btnCancel.hidden = true;

  headline.textContent = 'Yes 😊';

  const closing = finalText.includes('😊') ? finalText : `${finalText} 😊`;

  typewriterFinal(closing, () => {
    approvedBanner.hidden = false;
    approvedBannerText.textContent = 'Purchase unlocked — tap Complete purchase';
    actions.hidden = false;
    btnProceed.hidden = false;
  });
}

async function handleUserPlead() {
  const text = convInput.value.trim();
  if (!text || isNegotiating || isApproved) return;

  isNegotiating = true;
  convInput.value = '';
  convInput.disabled = true;
  btnSend.disabled = true;

  convMessages.push({ role: 'user', content: text });
  appendConvMsg('user', text);

  showGenerating('Broke Buddy is voting TRUE or FALSE...');

  try {
    const result = await requestNegotiation(text);
    hideGenerating();

    if (result.approved) {
      appendConvMsg('ai', result.text.replace(/\s*😊\s*$/, ''), { verdict: true });
      grantApproval(result.text);
      return;
    }

    convMessages.push({ role: 'assistant', content: result.text });
    appendConvMsg('ai', result.text, { verdict: false });

    face?.setTalking(true);
    setTimeout(() => face?.setTalking(false), 1000);
  } catch (err) {
    hideGenerating();
    appendConvMsg('ai', 'Server offline. Start the server and try again.', { verdict: false });
  } finally {
    isNegotiating = false;
    if (!isApproved) {
      convInput.disabled = false;
      btnSend.disabled = false;
      convInput.focus();
    }
  }
}

function beginRoastUI({ balance, price, itemName, url, overBudget }) {
  purchaseContext = { balance, price, itemName, url, overBudget: !!overBudget };
  panel.classList.remove('broke-mode', 'approved-mode');
  frozenBadge.textContent = 'PURCHASE FROZEN';
  frozenBadge.classList.remove('unlocked');
  approvedBanner.hidden = true;
  finalMessage.hidden = true;
  negotiation.hidden = true;
  actions.hidden = true;
  headline.textContent = overBudget ? 'Are you sure? (you cannot afford this)' : 'Are you sure?';
  setStats({ balance, price });
  face?.setMood(overBudget ? 'angry' : 'neutral');
  showGenerating('AI is roasting your wallet...');
}

function playRoastText({ balance, price, itemName, text, overBudget }) {
  hideGenerating();
  setStats({ balance, price });
  const remaining = balance - price;
  let intro = overBudget
    ? `You only have ${formatMoney(balance)} but this costs ${formatMoney(price)} — you're ${formatMoney(price - balance)} SHORT. `
    : `You have ${formatMoney(balance)}. This costs ${formatMoney(price)} — only ${formatMoney(remaining)} left after. `;
  const itemBit = itemName ? `"${itemName}"? ` : '';
  const full = intro + itemBit + (text || 'Convince me why you need this.');

  typewriter(full, {
    onComplete: () => startNegotiation(),
  });
}

function startNegotiation() {
  negotiation.hidden = false;
  finalMessage.hidden = true;
  actions.hidden = false;
  btnProceed.hidden = true;
  btnCancel.hidden = false;
  document.getElementById('conv-compose').hidden = false;
  convHint.hidden = false;
  convThread.innerHTML = '';
  convMessages = [];
  isApproved = false;
  isNegotiating = false;
  convInput.disabled = false;
  btnSend.disabled = false;

  const { itemName, price, overBudget } = purchaseContext;
  const opener = overBudget
    ? `Purchase FROZEN. You can't afford "${itemName || 'this'}" at ${formatMoney(price)} — but plead your case anyway. I vote TRUE or FALSE each round.`
    : `Purchase FROZEN. You're buying "${itemName || 'this'}" for ${formatMoney(price)}. Convince me why you NEED this. I vote TRUE or FALSE each round.`;
  convMessages.push({ role: 'assistant', content: opener });
  appendConvMsg('ai', opener);
  convInput.focus();
}

function showBroke({ balance, price, text }) {
  purchaseContext = { balance, price };
  panel.classList.add('broke-mode');
  headline.textContent = 'POV YOUR BROKE 🫵😂';
  setStats({ balance, price });
  face?.setMood('angry');
  negotiation.hidden = true;
  actions.hidden = true;

  showGenerating('Calculating your bad decisions...');

  setTimeout(() => {
    hideGenerating();
    const full = text || `You have ${formatMoney(balance)} and tried ${formatMoney(price)}. Absolutely not.`;
    typewriter(full, {
      charsPerTick: 3,
      tickMs: 24,
      onComplete: () => {
        window.parent.postMessage({ source: 'broke-buddy-overlay', type: 'BROKE_DONE' }, '*');
      },
    });
  }, 700);
}

btnCancel.addEventListener('click', () => closeOverlay('cancel'));
btnProceed.addEventListener('click', () => closeOverlay('approved'));
btnSend.addEventListener('click', handleUserPlead);
convInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    handleUserPlead();
  }
});

window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || data.target !== 'broke-buddy-overlay') return;

  if (data.type === 'BEGIN_ROAST') beginRoastUI(data.payload);
  else if (data.type === 'SHOW_ROAST_TEXT') playRoastText(data.payload);
  else if (data.type === 'SHOW_BROKE') showBroke(data.payload);
  else if (data.type === 'HIDE') {
    document.getElementById('backdrop').style.display = 'none';
    document.getElementById('panel').style.display = 'none';
  } else if (data.type === 'SHOW') {
    document.getElementById('backdrop').style.display = '';
    document.getElementById('panel').style.display = '';
  }
});

initFace();
window.parent.postMessage({ source: 'broke-buddy-overlay', type: 'READY' }, '*');
