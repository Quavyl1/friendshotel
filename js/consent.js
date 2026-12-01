/* ============================================================
   FRIENDS COUNTRYSIDE HOTEL: COOKIE CONSENT + ANALYTICS
   ------------------------------------------------------------
   ONE SETTING TO CHANGE: paste your Google Analytics 4
   Measurement ID below (it looks like G-XXXXXXXXXX).

   Until an ID is set, no analytics code is loaded at all, even
   if a visitor clicks Accept. After an ID is set, analytics
   only loads for visitors who accept. Visitors who choose
   "Essential only" are never tracked, and can change their
   mind any time from "Cookie settings" in the footer.
   ============================================================ */
(function () {
  'use strict';

  var GA_ID = ''; // e.g. 'G-ABC123XYZ9'

  var KEY = 'fch_consent_v1';
  var banner = null;

  // ── Stored choice ─────────────────────────────────────────
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  }
  function write(analytics) {
    try { localStorage.setItem(KEY, JSON.stringify({ analytics: !!analytics, at: new Date().toISOString() })); }
    catch (e) { /* storage blocked: choice lasts for this page view only */ }
  }

  // ── Analytics (loads only after consent) ──────────────────
  function loadAnalytics() {
    if (!GA_ID || window.__fchGaLoaded) return;
    window.__fchGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { anonymize_ip: true });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(s);
  }

  function revokeAnalytics() {
    if (GA_ID) window['ga-disable-' + GA_ID] = true;
    // Remove Google Analytics cookies set earlier on this domain.
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (name === '_ga' || name.indexOf('_ga_') === 0 || name === '_gid') {
        document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
      }
    });
  }

  // Safe to call anywhere. Does nothing unless analytics is loaded.
  function track(name, params) {
    if (typeof window.gtag === 'function' && window.__fchGaLoaded) window.gtag('event', name, params || {});
  }

  // ── Banner UI ─────────────────────────────────────────────
  function injectStyles() {
    if (document.getElementById('fchConsentCss')) return;
    var css = document.createElement('style');
    css.id = 'fchConsentCss';
    css.textContent =
      '.fchc{position:fixed;left:1rem;bottom:1rem;z-index:250;width:min(440px,calc(100vw - 2rem));' +
      'background:#0f2414;border:1px solid rgba(127,185,142,.25);border-radius:16px;padding:1.15rem 1.2rem 1.1rem;' +
      'box-shadow:0 20px 60px rgba(0,0,0,.55);color:#F7F4EE;font-family:"Outfit",system-ui,sans-serif;' +
      'transform:translateY(24px);opacity:0;transition:transform .45s cubic-bezier(.22,1,.36,1),opacity .35s}' +
      '.fchc.show{transform:none;opacity:1}' +
      '.fchc-title{font-family:"Cormorant Garamond",Georgia,serif;font-size:1.3rem;font-weight:700;margin:0 0 .3rem;line-height:1.15}' +
      '.fchc-text{font-size:.84rem;line-height:1.6;color:rgba(247,244,238,.8);margin:0 0 .9rem}' +
      '.fchc-text a{color:#7FB98E;text-decoration:underline;text-underline-offset:2px}' +
      '.fchc-row{display:flex;gap:.55rem;flex-wrap:wrap}' +
      '.fchc-btn{flex:1;min-width:130px;padding:.7em 1em;border-radius:10px;font:600 .84rem "Outfit",system-ui,sans-serif;cursor:pointer;' +
      'transition:transform .18s cubic-bezier(.34,1.56,.64,1),background .2s,border-color .2s}' +
      '.fchc-btn:hover{transform:translateY(-1px)}' +
      '.fchc-accept{background:#7FB98E;color:#041009;border:1.5px solid #7FB98E}' +
      '.fchc-accept:hover{background:#A8D3B3;border-color:#A8D3B3}' +
      '.fchc-reject{background:transparent;color:#F7F4EE;border:1.5px solid rgba(247,244,238,.35)}' +
      '.fchc-reject:hover{background:rgba(247,244,238,.08)}' +
      '.fchc-btn:focus-visible{outline:2px solid #7FB98E;outline-offset:3px}' +
      '@media(max-width:520px){.fchc{left:.6rem;right:.6rem;bottom:.6rem;width:auto}}';
    document.head.appendChild(css);
  }

  function hide() {
    if (!banner) return;
    banner.classList.remove('show');
    var b = banner; banner = null;
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 450);
  }

  function choose(analytics) {
    write(analytics);
    if (analytics) loadAnalytics(); else revokeAnalytics();
    hide();
    var t = document.getElementById('toast');
    if (t) {
      t.textContent = analytics ? 'Thanks. Analytics enabled.' : 'Saved. Essential cookies only.';
      t.classList.add('show');
      setTimeout(function () { t.classList.remove('show'); }, 2600);
    }
  }

  function show() {
    if (banner) return;
    injectStyles();
    banner = document.createElement('div');
    banner.className = 'fchc';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-label', 'Cookie preferences');
    banner.innerHTML =
      '<p class="fchc-title">Your cookie choice</p>' +
      '<p class="fchc-text">Essential cookies keep this site working. With your OK we also use analytics to see which pages ' +
      'help guests, so we can improve the site. We never use advertising cookies. ' +
      '<a href="#" id="fchcPolicy">Read the cookie policy</a>.</p>' +
      '<div class="fchc-row">' +
      '<button type="button" class="fchc-btn fchc-reject" id="fchcReject">Essential only</button>' +
      '<button type="button" class="fchc-btn fchc-accept" id="fchcAccept">Accept analytics</button>' +
      '</div>';
    document.body.appendChild(banner);
    document.getElementById('fchcAccept').addEventListener('click', function () { choose(true); });
    document.getElementById('fchcReject').addEventListener('click', function () { choose(false); });
    document.getElementById('fchcPolicy').addEventListener('click', function (e) {
      e.preventDefault();
      if (window.FCH && window.FCH.openPolicy) window.FCH.openPolicy('cookies');
    });
    var raf = window.requestAnimationFrame || function (fn) { setTimeout(fn, 16); };
    raf(function () { raf(function () { banner && banner.classList.add('show'); }); });
  }

  // ── Event tracking (delegated, no per-button wiring) ──────
  function initTracking() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      var page = location.pathname.split('/').pop() || 'index.html';
      if (href.indexOf('wa.me') !== -1) track('whatsapp_click', { page: page });
      else if (href.indexOf('tel:') === 0) track('phone_click', { page: page });
      else if (href.indexOf('mailto:') === 0) track('email_click', { page: page });
    }, true);

    // A completed booking request is the success screen becoming visible.
    var success = document.getElementById('fchbSuccess');
    if (success && window.MutationObserver) {
      new MutationObserver(function () {
        if (success.classList.contains('show')) track('generate_lead', { method: 'booking_form' });
      }).observe(success, { attributes: true, attributeFilter: ['class'] });
    }
  }

  // ── Boot ──────────────────────────────────────────────────
  function init() {
    var saved = read();
    if (saved && saved.analytics) loadAnalytics();
    if (!saved) setTimeout(show, 900); // let the hero animation land first
    initTracking();
  }

  window.FCHConsent = { open: show, get: read };
  window.FCHTrack = track;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
