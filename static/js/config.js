/* ==========================================================================
   UMA Flowers & Decoration — business details & shared helpers
   Change a phone number or the address here and the whole site follows.
   ========================================================================== */
(function () {
  'use strict';

  var root = document.documentElement.getAttribute('data-root') || './';

  var UMA = {
    name: 'UMA Flowers & Decoration',
    whatsapp: '919884545006',           // business WhatsApp (no +)
    phone: '+919884545006',
    phoneLabel: '+91 98845 45006',
    phoneAlt: '+919962367080',
    phoneAltLabel: '+91 99623 67080',
    address: '10, 27th St, NCBS Colony, Nanganallur, Chennai, Tamil Nadu 600061',
    mapsQuery: 'UMA Flowers, 10, 27th St, NCBS Colony, Nanganallur, Chennai 600061',
    root: root,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    finePointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches
  };

  /** wa.me link with a prefilled message */
  UMA.wa = function (text) {
    return 'https://wa.me/' + UMA.whatsapp + (text ? '?text=' + encodeURIComponent(text) : '');
  };

  /** Root-relative asset path -> URL that works from any page depth */
  UMA.asset = function (path) {
    if (!path) return '';
    if (/^(https?:)?\/\//.test(path)) return path;
    return root + path.split('/').map(encodeURIComponent).join('/');
  };

  /** Absolute URL of an asset (for sharing a photo link in WhatsApp) */
  UMA.absolute = function (path) {
    try {
      var u = new URL(UMA.asset(path), window.location.href);
      return /^https?:$/.test(u.protocol) ? u.href : '';
    } catch (e) { return ''; }
  };

  var NOUNS = { bouquet: 'bouquet', decoration: 'decoration', malai: 'malai' };

  /** WhatsApp enquiry text for one gallery item — uses the item's real name */
  UMA.itemMessage = function (item) {
    if (item.inspiration) {
      return 'Hello ' + UMA.name + ', I saw this inspiration photo on your website: ' +
        item.title + '. Could you create something similar? Please share the price and availability.';
    }
    var noun = NOUNS[item.category] || 'design';
    var msg = 'Hello ' + UMA.name + ', I am interested in this ' + noun + ': ' + item.title +
      (item.ref ? ' (Ref ' + item.ref + ')' : '') + '. Please share the price and availability.';
    var link = UMA.absolute(item.path);
    return link ? msg + '\n\nPhoto: ' + link : msg;
  };

  UMA.icons = {
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35zM12 2a10 10 0 0 0-8.6 15.1L2 22l5.05-1.33A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .79.8-2.92-.2-.3A8.2 8.2 0 1 1 12 20.2z"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };

  window.UMA = UMA;
  document.documentElement.classList.add('js');
})();
