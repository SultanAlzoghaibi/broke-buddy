window.BrokeBuddySites = window.BrokeBuddySites || {};

window.BrokeBuddySites.amazon = {
  id: 'amazon',

  isCheckoutUrl(url) {
    return (
      /\/gp\/buy/i.test(url) ||
      /\/checkout/i.test(url) ||
      /\/cart/i.test(url) ||
      /\/gp\/cart/i.test(url)
    );
  },

  isSpcCheckout(url) {
    return /\/checkout\/p\//i.test(url) && /\/spc/i.test(url);
  },

  isSignInPage(doc) {
    if (/sign.?in/i.test(doc.title || '')) return true;
    if (doc.querySelector('#ap_email, #ap_password, form[name="signIn"], #authportal-main-section')) return true;
    return false;
  },

  matchesUrl(url) {
    return /amazon\.(com|ca|co\.uk|de|fr|it|es|com\.au|co\.jp|in|com\.mx|com\.br)/i.test(url);
  },

  matchesPage(doc, url) {
    if (!this.matchesUrl(url) || !this.isCheckoutUrl(url)) return false;
    if (this.isSignInPage(doc)) return false;
    if (this.isSpcCheckout(url)) return true;
    return (
      doc.querySelector(
        '#submitOrderButtonId, #placeOrder, #placeYourOrder, input[name="placeYourOrder1"], ' +
        '#bottomSubmitOrderButtonId, [data-testid="SPC_placeOrder"], #orderSummary, ' +
        '#subtotals-marketplace-table'
      ) != null ||
      /\/gp\/buy/i.test(url)
    );
  },

  collectPrices(doc) {
    const parse = window.BrokeBuddySites.generic.parsePrice;
    const prices = [];

    for (const el of doc.querySelectorAll('.a-offscreen, .a-price-whole, .a-color-price, [data-testid*="total"]')) {
      const t = el.textContent?.trim();
      const p = parse(t);
      if (p != null) prices.push(p);
    }

    // Combined whole + fraction: 29 . 99
    for (const whole of doc.querySelectorAll('.a-price-whole')) {
      const frac = whole.parentElement?.querySelector('.a-price-fraction');
      if (frac) {
        const combined = parse(`${whole.textContent}.${frac.textContent}`);
        if (combined != null) prices.push(combined);
      }
    }

    for (const el of doc.querySelectorAll('span, div, td')) {
      const t = el.textContent?.trim() || '';
      if (t.length > 60) continue;
      if (/total|subtotal|amount due|order total|grand total/i.test(t)) {
        const p = parse(t) ?? parse(el.parentElement?.textContent);
        if (p != null) prices.push(p);
      }
    }

    return prices.filter((p) => p > 0 && p < 50000);
  },

  getPrice(doc) {
    const url = location.href;
    if (!this.isCheckoutUrl(url) || this.isSignInPage(doc)) return null;

    const parse = window.BrokeBuddySites.generic.parsePrice;
    const prices = this.collectPrices(doc);
    if (prices.length === 0) return null;

    // On checkout prefer the largest total-like amount (order total >= item price)
    return Math.max(...prices);
  },

  getFallbackPrice(doc) {
    const prices = this.collectPrices(doc);
    if (prices.length > 0) return Math.max(...prices);
    return null;
  },

  getItemName(doc) {
    const selectors = [
      '[data-testid="product-title"]',
      '.lineitem-title-text',
      '.a-truncate-full',
      '#productTitle',
      '.sc-product-title',
      '.sc-product-title a',
      'h1',
    ];
    for (const sel of selectors) {
      const el = doc.querySelector(sel);
      const t = el?.textContent?.trim();
      if (t && t.length > 3 && t.length < 200) return t.slice(0, 120);
    }
    return doc.title?.split(':')[0]?.trim()?.slice(0, 120) || 'your item';
  },

  isPayButton(el) {
    const id = el.id || '';
    const name = el.name || '';
    const text = (el.textContent || el.value || el.getAttribute('aria-label') || '').trim();
    const testId = el.getAttribute('data-testid') || '';

    if (/submitOrder|placeYourOrder|place-order|placeOrder|SPC_placeOrder/i.test(id + name + testId)) return true;
    if (/place your order|place order|complete your order|buy now|place your/i.test(text)) return true;
    if (/proceedToRetailCheckout/i.test(name)) return true;

    const placeOrderParent = el.closest(
      '#placeOrder, #submitOrderButtonId, [data-testid="SPC_placeOrder"], .place-order-button, .a-button-primary'
    );
    if (placeOrderParent && /place|buy now|order/i.test(placeOrderParent.textContent || '')) return true;

    return false;
  },
};
