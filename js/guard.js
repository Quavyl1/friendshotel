/* ============================================================
   FRIENDS COUNTRYSIDE HOTEL: SPAM PROTECTION
   ------------------------------------------------------------
   Three cheap layers that stop most bots without making real
   guests solve puzzles:

   1. Honeypot  A hidden field people never see or fill. Bots that
                auto-fill every input give themselves away.
   2. Time trap The booking form takes a human well over 5 seconds
                (three steps, a dozen fields). A script that opens
                and submits it instantly is not a guest.
   3. Cooldown  Blocks double-clicks and rapid repeat submissions
                from the same browser.

   Important design rule: when a submission is flagged, we skip the
   database webhook only. The guest still sees the normal success
   screen and keeps the WhatsApp button, so a wrongly flagged human
   can still reach the hotel. Bots never use that button.

   For stronger protection later (Cloudflare Turnstile or hCaptcha),
   a site key is needed. See the launch notes.
   ============================================================ */
(function () {
  'use strict';

  var modalOpenedAt = Date.now();

  function addHoneypot(form) {
    if (!form || form.querySelector('[data-hp]')) return;
    var wrap = document.createElement('div');
    wrap.setAttribute('data-hp', '');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.style.cssText = 'position:absolute;left:-10000px;top:auto;width:1px;height:1px;overflow:hidden';
    wrap.innerHTML = '<label>Leave this field empty' +
      '<input type="text" name="contact_website" tabindex="-1" autocomplete="off"></label>';
    form.appendChild(wrap);
  }

  // Returns false for a normal submission, or a short reason string for a bot.
  function isBot(form, opts) {
    opts = opts || {};
    var trap = form && form.querySelector('[data-hp] input');
    if (trap && trap.value) return 'honeypot';
    if (opts.minMs && Date.now() - (opts.since || modalOpenedAt) < opts.minMs) return 'too-fast';
    return false;
  }

  // True if this browser already submitted within `ms`. Otherwise stamps the time.
  function cooldown(key, ms) {
    try {
      var last = Number(localStorage.getItem(key)) || 0;
      var now = Date.now();
      if (now - last < ms) return true;
      localStorage.setItem(key, String(now));
    } catch (e) { /* storage blocked: allow the submission */ }
    return false;
  }

  function init() {
    document.querySelectorAll('form[data-lead], form#fchbForm').forEach(addHoneypot);

    // Reset the time trap each time the booking modal opens.
    var overlay = document.getElementById('fchbOverlay');
    if (overlay && window.MutationObserver) {
      new MutationObserver(function () {
        if (overlay.classList.contains('open')) modalOpenedAt = Date.now();
      }).observe(overlay, { attributes: true, attributeFilter: ['class'] });
    }
  }

  window.FCHGuard = {
    isBot: isBot,
    cooldown: cooldown,
    modalOpenedAt: function () { return modalOpenedAt; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
