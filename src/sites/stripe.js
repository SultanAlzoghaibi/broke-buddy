window.BrokeBuddySites = window.BrokeBuddySites || {};

window.BrokeBuddySites.stripe = {
  id: 'stripe',
  matchesUrl(url) {
    return /checkout\.stripe\.com|buy\.stripe\.com/i.test(url);
  },
  matchesPage(_doc, url) {
    return this.matchesUrl(url);
  },
  getPrice(doc) {
    const selectors = [
      '[data-testid="total-amount"]',
      '.OrderSummary-totalAmount',
      '.SubmitButton-amount',
      '[class*="Total"]',
      '[class*="Amount"]',
    ];

    for (const selector of selectors) {
      for (const el of doc.querySelectorAll(selector)) {
        const text = el.textContent?.trim() || '';
        const cleaned = text.replace(/,/g, '');
        const m = cleaned.match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
        if (m) {
          const val = parseFloat(m[1]);
          if (val > 0) return val;
        }
      }
    }

    return window.BrokeBuddySites.generic.getPrice(doc);
  },
  getItemName(doc) {
    const product = doc.querySelector('.ProductSummary-name, [class*="ProductSummary"] h2, h1');
    if (product?.textContent?.trim()) return product.textContent.trim().slice(0, 120);
    return window.BrokeBuddySites.generic.getItemName(doc);
  },
  isPayButton(el) {
    const testId = el.getAttribute('data-testid') || '';
    if (/submit|pay|confirm/i.test(testId)) return true;
    return window.BrokeBuddySites.generic.isPayButton(el);
  },
};
