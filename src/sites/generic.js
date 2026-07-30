const GENERIC_PAY_PATTERNS = [
  /^place\s+order$/i,
  /^pay\s+now$/i,
  /^complete\s+(purchase|order|payment)$/i,
  /^confirm\s+(and\s+)?pay$/i,
  /^submit\s+order$/i,
  /^proceed\s+to\s+checkout$/i,
];

const GENERIC_CHECKOUT_URL_PATTERNS = [
  /\/checkout/i,
  /\/payment/i,
  /\/billing/i,
  /\/order\/review/i,
  /\/cart/i,
  /\/basket/i,
];

const PRICE_SELECTORS = [
  '[itemprop="price"]',
  '[data-testid*="total"]',
  '[class*="order-total"]',
  '[class*="OrderTotal"]',
  '[id*="order-total"]',
  '.order-total',
  '.grand-total',
];

function parsePrice(text) {
  if (!text) return null;
  const cleaned = text.replace(/,/g, '');
  // USD, CAD, CDN$
  const match = cleaned.match(/(?:CA\$|CDN\$|US\$|\$)\s*(\d+(?:\.\d{1,2})?)/i)
    || cleaned.match(/(\d+(?:\.\d{1,2})?)\s*(?:CAD|USD)/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  return Number.isFinite(value) && value > 0 && value < 100000 ? value : null;
}

window.BrokeBuddySites = window.BrokeBuddySites || {};

window.BrokeBuddySites.generic = {
  parsePrice,
  id: 'generic',

  matchesUrl(url) {
    return GENERIC_CHECKOUT_URL_PATTERNS.some((p) => p.test(url));
  },

  matchesPage(doc, url) {
    if (!this.matchesUrl(url)) return false;
    return this.hasPayButton(doc);
  },

  hasPayButton(doc) {
    const buttons = doc.querySelectorAll('button, input[type="submit"], a[role="button"], [role="button"]');
    for (const el of buttons) {
      const text = (el.textContent || el.value || '').trim();
      if (GENERIC_PAY_PATTERNS.some((p) => p.test(text))) return true;
    }
    return false;
  },

  getPrice(doc) {
    for (const selector of PRICE_SELECTORS) {
      for (const el of doc.querySelectorAll(selector)) {
        const price = parsePrice(el.textContent || el.getAttribute('content') || el.getAttribute('data-price'));
        if (price != null) return price;
      }
    }

    const totalLabels = doc.querySelectorAll('td, th, span, div, p, label');
    for (const el of totalLabels) {
      const text = el.textContent?.trim() || '';
      if (text.length > 60) continue;
      if (/^order total|^grand total|^amount due|^total due/i.test(text)) {
        const sibling = el.nextElementSibling;
        const price = parsePrice(text) ?? (sibling ? parsePrice(sibling.textContent) : null);
        if (price != null) return price;
      }
    }

    return null;
  },

  getItemName(doc) {
    const og = doc.querySelector('meta[property="og:title"]')?.content;
    if (og) return og.slice(0, 120);

    const h1 = doc.querySelector('h1')?.textContent?.trim();
    if (h1 && h1.length < 120) return h1;

    return doc.title?.split('|')[0]?.split('-')[0]?.trim()?.slice(0, 120) || 'something';
  },

  isPayButton(el) {
    const text = (el.textContent || el.value || el.getAttribute('aria-label') || '').trim();
    return GENERIC_PAY_PATTERNS.some((p) => p.test(text));
  },
};
