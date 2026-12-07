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

   Banner behaviour (v2.7):
   - Sits below the booking dialog (z-index 290 vs 300), so the
     dialog always has priority.
   - Hides while the booking dialog is open and returns when it
     closes, if the visitor has not chosen yet.
   - "x" (Remind me later) hides it for this browser tab only.
     It comes back on the next visit.
   - On phones it is a slim bottom bar, not a floating card.
   ============================================================ */
(function () {
  'use strict';

  var GA_ID = ''; // e.g. 'G-ABC123XYZ9'

  var KEY = 'fch_consent_v1';
  var LATER_KEY = 'fch_consent_later';
  var banner = null;
  var booking = null;

  // ── Stored choice ─────────────────────────────────────────
  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; }
  }
  function write(analytics) {
    try { localStorage.setItem(KEY, JSON.stringify({ analytics: !!analytics, at: new Date().toISOString() })); }
    catch (e) { /* storage blocked: choice lasts for this page view only */ }
  }

  // "Remind me later" lasts for this browser tab only.
  function laterChosen() {
    try { return sessionStorage.getItem(LATER_KEY) === '1'; } catch (e) { return false; }
  }
  function markLater() {
    try { sessionStorage.setItem(LATER_KEY, '1'); } catch (e) { /* storage blocked: shows again on next page */ }
  }

  function bookingOpen() {
    return !!(booking && booking.classList.contains('open'));
  }

  // Automatic display rules. The footer "Cookie settings" link ignores these.
  function canAutoShow() {
    return !read() && !laterChosen() && !bookingOpen();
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
    var rules = [
      ".fchc{position:fixed;left:1.25rem;bottom:1.25rem;z-index:290;width:min(295px,calc(100vw - 2rem));background:#FFFFFF;border:1.5px solid rgba(14,77,52,.22);border-radius:14px;padding:.85rem 2.1rem .85rem 1rem;box-shadow:0 12px 36px rgba(37,40,36,.2);color:#252824;font-family:'Outfit',system-ui,sans-serif;transform:translateY(16px);opacity:0;transition:transform .35s cubic-bezier(.22,1,.36,1),opacity .3s}",
      ".fchc.show{transform:none;opacity:1}",
      ".fchc-header{display:flex;align-items:center;gap:.4rem;margin-bottom:.25rem}",
      ".fchc-title{font-family:'Cormorant Garamond',Georgia,serif;font-size:1.05rem;font-weight:700;color:#0E4D34;margin:0;line-height:1.2}",
      ".fchc-text{font-size:.78rem;line-height:1.45;color:#252824;margin:0 0 .75rem}",
      ".fchc-text a{color:#0E4D34;text-decoration:underline;text-underline-offset:2px;font-weight:600}",
      ".fchc-text a:hover{color:#AF4D2B}",
      ".fchc-actions{display:flex;flex-direction:column;gap:.38rem}",
      ".fchc-btn{width:100%;padding:.48em .85em;border-radius:50px;font:600 .76rem 'Outfit',system-ui,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;transition: background-color .2s ease, color .2s ease, border-color .2s ease, box-shadow .2s ease, transform .2s ease, opacity .2s ease;border:1.5px solid transparent}",
      ".fchc-accept{background:#AF4D2B;color:#FFFFFF;box-shadow:0 2px 8px rgba(198,90,53,.25)}",
      ".fchc-accept:hover{background:#AF4D2B;transform:translateY(-1px)}",
      ".fchc-reject{background:transparent;color:#252824;border-color:rgba(37,40,36,.3)}",
      ".fchc-reject:hover{background:rgba(14,77,52,.06);border-color:#0E4D34;color:#0E4D34;transform:translateY(-1px)}",
      ".fchc-btn:focus-visible{outline:2px solid #AF4D2B;outline-offset:2px}",
      ".fchc-x{position:absolute;top:.45rem;right:.45rem;width:28px;height:28px;border-radius:50%;border:0;background:transparent;color:#252824;cursor:pointer;display:grid;place-items:center;opacity:.6;transition:opacity .2s,background .2s}",
      ".fchc-x:hover{opacity:1;background:rgba(14,77,52,.08)}",
      ".fchc-x:focus-visible{outline:2px solid #AF4D2B;outline-offset:1px}",
      "@media(max-width:480px){",
      ".fchc{left:0;right:0;bottom:0;width:auto;border-radius:16px 16px 0 0;border-width:1px 0 0;padding:.7rem 2.5rem calc(.7rem + env(safe-area-inset-bottom,0px)) 1rem;display:flex;flex-wrap:wrap;align-items:center;gap:.45rem .6rem;box-shadow:0 -10px 30px rgba(37,40,36,.18)}",
      ".fchc-header{display:none}",
      ".fchc-text{flex:1 1 170px;margin:0;font-size:.74rem;line-height:1.4}",
      ".fchc-actions{flex-direction:row;flex:0 0 auto;gap:.35rem}",
      ".fchc-btn{width:auto;padding:.5em .85em;white-space:nowrap}",
      ".fchc-x{top:.5rem;right:.5rem}",
      "}"
    ];
    var css = document.createElement('style');
    css.id = 'fchConsentCss';
    css.textContent = rules.join('\n');
    document.head.appendChild(css);
  }

  function hide() {
    if (!banner) return;
    banner.classList.remove('show');
    var b = banner; banner = null;
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 450);
  }

  function removeNow() {
    if (!banner) return;
    if (banner.parentNode) banner.parentNode.removeChild(banner);
    banner = null;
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

  function later() {
    markLater();
    hide();
  }

  // Shows the banner. The footer "Cookie settings" link calls this directly.
  function show() {
    if (banner) return;
    injectStyles();
    banner = document.createElement('div');
    banner.className = 'fchc';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-live', 'polite');
    banner.setAttribute('aria-label', 'Cookie preferences');
    banner.innerHTML =
      '<button type="button" class="fchc-x" id="fchcLater" aria-label="Remind me later">' +
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' +
      '</button>' +
      '<div class="fchc-header">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C8A96B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 10 10 4 4 0 0 1-5 5 4 4 0 0 1-5-5c0-2-2-4-4-4a4 4 0 0 1-4-4 10 10 0 0 1 8-2z"/></svg>' +
      '<p class="fchc-title">Cookie Preferences</p>' +
      '</div>' +
      '<p class="fchc-text">Essential cookies keep this site working and secure. With your OK we also use analytics. ' +
      '<a href="#" id="fchcPolicy">Cookie Policy</a>.</p>' +
      '<div class="fchc-actions">' +
      '<button type="button" class="fchc-btn fchc-accept" id="fchcAccept">Accept cookies</button>' +
      '<button type="button" class="fchc-btn fchc-reject" id="fchcReject">Reject non-essential</button>' +
      '</div>';
    document.body.appendChild(banner);
    document.getElementById('fchcAccept').addEventListener('click', function () { choose(true); });
    document.getElementById('fchcReject').addEventListener('click', function () { choose(false); });
    document.getElementById('fchcLater').addEventListener('click', later);
    document.getElementById('fchcPolicy').addEventListener('click', function (e) {
      e.preventDefault();
      if (window.FCH && window.FCH.openPolicy) window.FCH.openPolicy('cookies');
    });
    var raf = window.requestAnimationFrame || function (fn) { setTimeout(fn, 16); };
    raf(function () { raf(function () { banner && banner.classList.add('show'); }); });
  }

  function autoShow() {
    if (canAutoShow()) show();
  }

  // Keep the banner out of the booking dialog's way.
  function watchBooking() {
    booking = document.getElementById('fchbOverlay');
    if (!booking || !window.MutationObserver) return;
    new MutationObserver(function () {
      if (bookingOpen()) {
        removeNow(); // no fade, so it never shows over the form
      } else if (canAutoShow()) {
        setTimeout(autoShow, 350); // after the dialog's close fade
      }
    }).observe(booking, { attributes: true, attributeFilter: ['class'] });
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
    watchBooking();
    if (!saved) setTimeout(autoShow, 900); // let the hero animation land first
    initTracking();
  }

  window.FCHConsent = { open: show, get: read };
  window.FCHTrack = track;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
