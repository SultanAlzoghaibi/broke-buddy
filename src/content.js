const YOUTUBE_BROKE_URL = 'https://www.youtube.com/watch?v=uyAQyEgKCxI';
const BROKE_REDIRECT_MS = 1800;
const OVERLAY_URL = chrome.runtime.getURL('src/overlay/overlay.html');

let guardAttached = false;
let processing = false;
let cachedBalance = 100;
let overlayFrame = null;
let overlayReadyPromise = null;
let purchaseApproved = false;
let approvedPurchaseKey = null;
const promptedCheckoutKeys = new Set();
let checkoutWatchTimer = null;
let pageShield = null;

chrome.runtime.sendMessage({ type: 'GET_BALANCE' }).then(({ balance }) => {
  if (typeof balance === 'number') cachedBalance = balance;
});

function purchaseKey(price, itemName) {
  return `${location.hostname}:${price}:${itemName}`;
}

function injectPageShield(message) {
  if (!pageShield) {
    pageShield = document.createElement('div');
    pageShield.id = 'broke-buddy-page-shield';
    pageShield.innerHTML = `
      <div id="broke-buddy-shield-inner">
        <div id="broke-buddy-shield-badge">BROKE BUDDY</div>
        <p id="broke-buddy-shield-msg">${message || 'Purchase frozen — loading...'}</p>
        <div id="broke-buddy-shield-spinner"></div>
      </div>
    `;
    const host = document.documentElement || document.body;
    host.appendChild(pageShield);
  } else {
    const msg = pageShield.querySelector('#broke-buddy-shield-msg');
    if (msg && message) msg.textContent = message;
    pageShield.style.display = 'flex';
  }
}

function removePageShield() {
  if (pageShield) pageShield.style.display = 'none';
}

function showFrame() {
  removePageShield();
  if (overlayFrame) overlayFrame.style.display = 'block';
  postToOverlay({ type: 'SHOW' });
}

function hideFrame() {
  if (overlayFrame) overlayFrame.style.display = 'none';
  removePageShield();
  postToOverlay({ type: 'HIDE' });
}

function postToOverlay(message) {
  overlayFrame?.contentWindow?.postMessage({ target: 'broke-buddy-overlay', ...message }, '*');
}

function resolvePrice(site) {
  let price = BrokeBuddySiteRegistry.getPrice(site, document);
  if (price == null && site?.getFallbackPrice) {
    price = site.getFallbackPrice(document);
  }
  if (price == null && site?.isSpcCheckout?.(location.href)) {
    price = 50.0;
  }
  return price;
}

function ensureOverlay() {
  if (overlayReadyPromise) return overlayReadyPromise;

  injectPageShield('Purchase frozen — Broke Buddy is loading...');

  overlayReadyPromise = new Promise((resolve) => {
    overlayFrame = document.createElement('iframe');
    overlayFrame.id = 'broke-buddy-overlay-frame';
    overlayFrame.src = OVERLAY_URL;
    overlayFrame.setAttribute('allowtransparency', 'true');
    overlayFrame.style.cssText = [
      'position:fixed',
      'top:0',
      'left:0',
      'width:100vw',
      'height:100vh',
      'border:none',
      'z-index:2147483647',
      'background:transparent',
      'pointer-events:none',
    ].join(';');

    let resolved = false;
    const done = () => {
      if (resolved) return;
      resolved = true;
      resolve();
    };

    const onReady = (event) => {
      if (event.data?.source === 'broke-buddy-overlay' && event.data.type === 'READY') {
        window.removeEventListener('message', onReady);
        done();
      }
    };
    window.addEventListener('message', onReady);

    overlayFrame.onload = () => setTimeout(done, 800);
    setTimeout(done, 3000);

    document.documentElement.appendChild(overlayFrame);
  });

  return overlayReadyPromise;
}

function relayNegotiate(event) {
  const { id, payload } = event.data;
  chrome.runtime
    .sendMessage({ type: 'NEGOTIATE', payload })
    .then((result) => {
      window.postMessage(
        { source: 'broke-buddy-parent', type: 'NEGOTIATE_RESPONSE', id, payload: result },
        '*'
      );
    })
    .catch((err) => {
      window.postMessage(
        { source: 'broke-buddy-parent', type: 'NEGOTIATE_RESPONSE', id, error: err.message },
        '*'
      );
    });
}

window.addEventListener('message', (event) => {
  if (event.data?.source === 'broke-buddy-overlay' && event.data.type === 'NEGOTIATE_REQUEST') {
    relayNegotiate(event);
  }
});

function waitForOverlayClose() {
  return new Promise((resolve) => {
    const onMessage = (event) => {
      if (event.data?.source !== 'broke-buddy-overlay') return;

      if (event.data.type === 'CLOSE') {
        window.removeEventListener('message', onMessage);
        hideFrame();
        resolve(event.data.action);
      }

      if (event.data.type === 'BROKE_DONE') {
        window.removeEventListener('message', onMessage);
        chrome.storage.session.set({ brokeBuddyPov: true }, () => {
          setTimeout(() => {
            window.location.href = YOUTUBE_BROKE_URL;
          }, BROKE_REDIRECT_MS);
        });
      }
    };
    window.addEventListener('message', onMessage);
  });
}

async function purchaseDetected({ url, site, trigger, event }) {
  if (processing) return;
  processing = true;

  try {
    const price = resolvePrice(site);
    const itemName = BrokeBuddySiteRegistry.getItemName(site, document);

    if (price == null) return;

    const key = purchaseKey(price, itemName);

    if (purchaseApproved && approvedPurchaseKey === key) {
      return;
    }

    if (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    injectPageShield('Purchase FROZEN — convince Broke Buddy to continue');

    const { balance } = await chrome.runtime.sendMessage({ type: 'GET_BALANCE' });

    await ensureOverlay();
    showFrame();

    const overBudget = price > balance;

    postToOverlay({
      type: 'BEGIN_ROAST',
      payload: { balance, price, itemName, url, overBudget },
    });

    const response = await chrome.runtime.sendMessage({
      type: 'ROAST',
      payload: { balance, price, itemName, url, overBudget },
    });

    postToOverlay({
      type: 'SHOW_ROAST_TEXT',
      payload: {
        balance,
        price,
        itemName,
        text: response?.text || 'Convince me why you need this.',
        overBudget,
      },
    });

    const action = await waitForOverlayClose();

    if (action === 'approved') {
      purchaseApproved = true;
      approvedPurchaseKey = key;
    }
  } catch (err) {
    console.error('[Broke Buddy]', err);
    hideFrame();
  } finally {
    processing = false;
  }
}

function blockAllClicksWhileFrozen(e) {
  if (!processing && !pageShield?.offsetParent) return;
  if (pageShield?.style.display === 'none') return;
  const frame = document.getElementById('broke-buddy-overlay-frame');
  if (frame && frame.style.display !== 'none') return;
  if (processing) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}

function attachPayButtonGuards() {
  if (guardAttached) return;

  const selector = 'button, input[type="submit"], a, [role="button"], span.a-button-text, .a-button-input';

  document.addEventListener('click', blockAllClicksWhileFrozen, true);

  document.addEventListener(
    'click',
    (event) => {
      const site = BrokeBuddySiteRegistry.detect(location.href, document);
      if (!site) return;

      const target = event.target.closest(selector);
      if (!target) return;

      const isPay = BrokeBuddySiteRegistry.isPayButton(site, target);
      const onSpc = site.isSpcCheckout?.(location.href);
      if (!isPay && !onSpc) return;

      const price = resolvePrice(site);
      if (price == null && !onSpc) return;

      const itemName = BrokeBuddySiteRegistry.getItemName(site, document);
      const key = purchaseKey(price || 50, itemName);

      if (purchaseApproved && approvedPurchaseKey === key) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      purchaseDetected({
        url: location.href,
        site,
        trigger: 'click',
        event,
      });
    },
    true
  );

  guardAttached = true;
}

function tryAutoPromptOnCheckout() {
  if (processing) return;

  const site = BrokeBuddySiteRegistry.detect(location.href, document);
  if (!site) return;

  const onCheckout =
    site.isSpcCheckout?.(location.href) ||
    (site.isCheckoutUrl && site.isCheckoutUrl(location.href));
  if (!onCheckout) return;

  const price = resolvePrice(site);
  if (price == null && !site.isSpcCheckout?.(location.href)) return;

  const itemName = BrokeBuddySiteRegistry.getItemName(site, document);
  const key = purchaseKey(price || 50, itemName);

  if (purchaseApproved && approvedPurchaseKey === key) return;

  const promptKey = `${location.pathname}:${key}`;
  if (promptedCheckoutKeys.has(promptKey)) return;

  promptedCheckoutKeys.add(promptKey);
  purchaseDetected({ url: location.href, site, trigger: 'page-load' });
}

function startCheckoutWatcher() {
  tryAutoPromptOnCheckout();

  if (checkoutWatchTimer) clearInterval(checkoutWatchTimer);
  let attempts = 0;
  checkoutWatchTimer = setInterval(() => {
    tryAutoPromptOnCheckout();
    if (++attempts >= 60) clearInterval(checkoutWatchTimer);
  }, 1000);
}

function init() {
  attachPayButtonGuards();
  startCheckoutWatcher();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// Amazon SPA-style re-renders
const observer = new MutationObserver(() => {
  if (/amazon\.(com|ca)/i.test(location.href) && /\/checkout/i.test(location.href)) {
    tryAutoPromptOnCheckout();
  }
});
observer.observe(document.documentElement, { childList: true, subtree: true });
