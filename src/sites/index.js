window.BrokeBuddySites = window.BrokeBuddySites || {};

window.BrokeBuddySiteRegistry = {
  detectors: [
    window.BrokeBuddySites.amazon,
    window.BrokeBuddySites.stripe,
    window.BrokeBuddySites.generic,
  ],

  detect(url, doc) {
    for (const detector of this.detectors) {
      // Only activate on real checkout pages — never matchesUrl alone
      if (detector.matchesPage?.(doc, url)) {
        return detector;
      }
    }
    return null;
  },

  getPrice(site, doc) {
    return site?.getPrice?.(doc) ?? null;
  },

  getItemName(site, doc) {
    return site?.getItemName?.(doc) ?? 'something';
  },

  isPayButton(site, el) {
    if (site?.isPayButton?.(el)) return true;
    return false;
  },
};
