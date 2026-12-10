/* ============================================================
   FRIENDS COUNTRYSIDE HOTEL. SHARED JS
   ============================================================ */
(function () {
  'use strict';

  /* ── SVG ICONS ─────────────────────────────────────────── */
  const IC = {
    close:  `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
    cal:    `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
    plus:   `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
    check48:`<svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`,
    wa:     `<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>`,
    chevUp: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>`,
  };

  /* ── POLICY CONTENT ────────────────────────────────────── */
  const POLICIES = {
    privacy: {
      title: 'Privacy Policy',
      html: `<h3>1. Who We Are</h3><p>Friends Countryside Hotel, 700m from Ng’iya Market, Wagwer Secondary School, Siaya County, Kenya. This policy explains how we handle personal data collected via this website and our WhatsApp channel.</p><h3>2. What We Collect</h3><p>When you submit a booking request or lead magnet form, we collect: your name, phone number, email address, stay dates, room preference, and any special requests you voluntarily provide.</p><h3>3. How We Use Your Data</h3><ul><li>To confirm and manage your room reservation</li><li>To send rates, packages, or guides you requested</li><li>To respond to your enquiries via WhatsApp or email</li><li>To improve our services and communications</li></ul><h3>4. Who We Share It With</h3><p>We do not sell, rent, or share your data with third parties for marketing. Data is shared only with service providers (WhatsApp, email) solely to fulfil your request.</p><h3>5. Data Retention</h3><p>Booking data is retained for up to 3 years for accounting and legal purposes. Email list data is retained until you unsubscribe.</p><h3>6. Your Rights</h3><p>You have the right to access, correct, or delete your personal data at any time. Email friendscountryside2025@gmail.com to exercise these rights.</p><h3>7. Cookies and Analytics</h3><p>Essential cookies keep the site working. Only if you click Accept analytics in the cookie banner do we measure visits with Google Analytics, using IP anonymisation. We do not use advertising cookies. You can change your choice any time with Cookie settings in the footer.</p><p><em>Last updated: October 2026</em></p>`
    },
    terms: {
      title: 'Terms & Conditions',
      html: `<h3>1. Bookings</h3><p>A booking is confirmed only when you receive written or WhatsApp confirmation from Friends Countryside Hotel. Availability is not guaranteed until confirmation is received.</p><h3>2. Rates</h3><p>Room rates are quoted in Kenya Shillings (KES) and are inclusive of applicable taxes unless stated otherwise. Rates are subject to change until a booking is confirmed.</p><h3>3. Payment</h3><p>Payment for direct bookings is made at the hotel on or before check-in. We accept cash (KES) and card payments. No deposit is required to hold a room for direct bookings.</p><h3>4. Cancellation</h3><p>Cancellations made 2 or more days (48+ hours) before the check-in date are free of charge. Cancellations made within 48 hours of check-in are charged at 100% of the total booking cost. No-shows are charged in full.</p><h3>5. Check-In & Check-Out</h3><p>Check-in is from 2:00 PM. Check-out is by 12:00 PM. A valid ID must be presented at check-in. Early check-in and late check-out are subject to availability and may incur an additional charge.</p><h3>6. Guest Conduct</h3><p>Guests are expected to conduct themselves respectfully towards other guests, staff, and the property. Friends Countryside Hotel reserves the right to refuse service for disruptive behaviour without refund.</p><h3>7. Pets</h3><p>Pets are not permitted on the property.</p><h3>8. Children</h3><p>Children under 13 years of age stay free when sharing a room with a paying adult. Older children are charged at the standard room rate.</p><h3>9. Liability</h3><p>Friends Countryside Hotel is not liable for loss, theft, or damage to guests' personal belongings. Guests are advised to keep valuables secure.</p><h3>10. Governing Law</h3><p>These terms are governed by the laws of Kenya. Any disputes shall be subject to the jurisdiction of Kenyan courts.</p><p><em>Last updated: October 2026</em></p>`
    },
    cancel: {
      title: 'Cancellation Policy',
      html: `<h3>Direct Bookings (Website / WhatsApp / Phone)</h3><p><strong style="color:#F6F1E7">Free cancellation:</strong> Cancel 48 or more hours before your check-in date. No charge whatsoever.</p><p><strong style="color:#F6F1E7">Late cancellation:</strong> Within 48 hours of check-in. 100% of the total booking cost is charged.</p><p><strong style="color:#F6F1E7">No-show:</strong> If you do not arrive and have not cancelled, the full booking amount is charged.</p><h3>Group Bookings (4+ Rooms)</h3><p>Group cancellation terms are agreed individually at the time of booking. Please contact us directly for group rates and terms.</p><h3>How to Cancel</h3><p>WhatsApp us at <a href="https://wa.me/254708036877">+254 708 036 877</a> / <a href="https://wa.me/254722644946">+254 722 644 946</a> or email friendscountryside2025@gmail.com with your booking name and dates. We confirm all cancellations in writing.</p><h3>Modifications</h3><p>Date changes are subject to availability and the rate at the time of modification. Contact us as early as possible and we will always try our best to accommodate changes.</p><p><em>Last updated: October 2026</em></p>`
    },
    cookies: {
      title: 'Cookie Policy',
      html: `<h3>What Are Cookies?</h3><p>Cookies are small text files stored on your device when you visit a website. They help websites function correctly and remember your preferences within a session.</p><h3>What Cookies We Use</h3><p><strong style="color:#F6F1E7">Essential:</strong> small technical items that keep the site working, such as remembering what you typed in a form during one visit. These are always on.</p><p><strong style="color:#F6F1E7">Analytics (optional):</strong> only if you click Accept analytics, we use Google Analytics cookies (named _ga and _ga_..) to count visits and see which pages are useful. IP addresses are anonymised. If you choose Essential only, these are never loaded.</p><p>We do <strong>not</strong> use advertising cookies or cookies that follow you across other websites.</p><h3>Third-Party Services</h3><p>We embed a Google Maps iframe in the location section and load fonts from Google Fonts. Google may set its own cookies when you interact with the map. Please refer to <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google's Privacy Policy</a> for details on their cookie practices.</p><h3>Your Choices</h3><p>You can change your choice at any time with <strong style="color:#F6F1E7">Cookie settings</strong> in the footer of any page. Choosing Essential only also removes Google Analytics cookies that were set earlier. You can also block cookies in your browser settings.</p><h3>Contact</h3><p>Questions about our cookie use? Email friendscountryside2025@gmail.com.</p><p><em>Last updated: October 2026</em></p>`
    }
  };

  /* ── INIT ICONS ────────────────────────────────────────── */
  function injectIcons() {
    document.querySelectorAll('[data-ic]').forEach(el => {
      const name = el.dataset.ic;
      if (IC[name]) el.innerHTML = IC[name];
    });
  }

  /* ── PROGRESS BAR ──────────────────────────────────────── */
  function initProgress() {
    const bar = document.getElementById('prog');
    if (!bar) return;
    window.addEventListener('scroll', () => {
      const pct = window.scrollY / (document.documentElement.scrollHeight - window.innerHeight);
      bar.style.transform = `scaleX(${Math.min(pct, 1)})`;
    }, { passive: true });
  }

  /* ── COMPACT NAV ────────────────────────────────────────── */
  function initNav() {
    const cnav   = document.getElementById('cnav');
    const burger = document.getElementById('burger');
    const navOv  = document.getElementById('navOv');
    const bookBar= document.getElementById('bookBar');
    const btt    = document.getElementById('btt');
    const heroScroll = document.getElementById('heroScroll');

    if (!cnav || !burger || !navOv) return;

    // Active nav link
    // Live URLs are clean (/events), local files end in .html (events.html).
    // Compare bare page names so both forms highlight the right link.
    const norm = s => (s || '').replace(/^\.?\//, '').replace(/[?#].*$/, '').replace(/\.html$/, '');
    const here = norm(location.pathname.replace(/\/+$/, '').split('/').pop()) || 'index';
    document.querySelectorAll('.cnav-links a, .nav-ov a[data-nav]').forEach(a => {
      const target = norm(a.getAttribute('href')) || 'index';
      if (target === here) {
        a.classList.add('active');
        a.setAttribute('aria-current', 'page');
      }
    });

    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      cnav.classList.toggle('vis', y > 80);
      if (bookBar) bookBar.classList.toggle('vis', y > 500);
      if (btt) { btt.classList.toggle('show', y > 600); }
      if (heroScroll) heroScroll.classList.toggle('gone', y > 100);
    }, { passive: true });

    // Hamburger
    burger.addEventListener('click', () => toggleNav());
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closeNav(); closeModal(); closePolicy(); }
    });

    // Set close icons
    document.querySelectorAll('[data-close-nav]').forEach(el => {
      el.addEventListener('click', closeNav);
    });

    if (btt) btt.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  function toggleNav() {
    const burger = document.getElementById('burger');
    const navOv  = document.getElementById('navOv');
    if (!burger || !navOv) return;
    const open = navOv.classList.toggle('open');
    burger.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  function closeNav() {
    const burger = document.getElementById('burger');
    const navOv  = document.getElementById('navOv');
    if (!burger || !navOv) return;
    navOv.classList.remove('open');
    burger.classList.remove('open');
    burger.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
  }

  /* ── BOOKING MODAL ─────────────────────────────────────── */
  function initModal() {
    const ov = document.getElementById('modalOv');
    if (!ov) return;
    ov.addEventListener('click', e => { if (e.target === ov) closeModal(); });

    const ci = document.getElementById('ci');
    const co = document.getElementById('co');
    if (ci && co) {
      const today = new Date().toISOString().split('T')[0];
      ci.min = today;
      co.min = today;
      ci.addEventListener('change', () => { co.min = ci.value; });
    }

    const form = document.getElementById('bookForm');
    if (form) form.addEventListener('submit', submitBooking);
  }

  function openModal(room) {
    const ov = document.getElementById('modalOv');
    if (!ov) return;
    ov.classList.add('open');
    ov.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (room) {
      const rt = document.getElementById('rt');
      if (rt) rt.value = room;
    }
    setTimeout(() => {
      const fn = document.getElementById('fn');
      if (fn) fn.focus();
    }, 100);
  }

  function closeModal() {
    const ov = document.getElementById('modalOv');
    if (!ov) return;
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function submitBooking(e) {
    e.preventDefault();
    const get = id => (document.getElementById(id) || {}).value || '';
    const fn    = get('fn'), ln = get('ln'), ph = get('ph');
    const ci    = get('ci'), co = get('co');
    const rt    = get('rt') || 'Not specified';
    const notes = get('notes') || 'None';
    const msg = encodeURIComponent(
      `Hello Friends Countryside Hotel!\n\nBooking Request:\nName: ${fn} ${ln}\nPhone: ${ph}\nRoom: ${rt}\nCheck-in: ${ci}\nCheck-out: ${co}\nRequests: ${notes}`
    );
    window.open(`https://wa.me/254708036877?text=${msg}`, '_blank');
    const formWrap = document.getElementById('formWrap');
    const success  = document.getElementById('fSuccess');
    if (formWrap) formWrap.style.display = 'none';
    if (success)  success.classList.add('show');
    setTimeout(() => {
      e.target.reset();
      if (formWrap) formWrap.style.display = 'block';
      if (success)  success.classList.remove('show');
      closeModal();
    }, 7000);
  }

  /* ── POLICY MODAL ──────────────────────────────────────── */
  function initPolicy() {
    const ov = document.getElementById('policyOv');
    if (!ov) return;
    ov.addEventListener('click', e => { if (e.target === ov) closePolicy(); });
  }

  function openPolicy(key) {
    const p = POLICIES[key];
    if (!p) return;
    const titleEl = document.getElementById('policyTitle');
    const bodyEl  = document.getElementById('policyBody');
    const ov      = document.getElementById('policyOv');
    if (!titleEl || !bodyEl || !ov) return;
    titleEl.textContent  = p.title;
    bodyEl.innerHTML     = p.html;
    ov.classList.add('open');
    ov.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closePolicy() {
    const ov = document.getElementById('policyOv');
    if (!ov) return;
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  /* ── SCROLL REVEAL ─────────────────────────────────────── */
  function initReveal() {
    const els = document.querySelectorAll('.rv, .rv-l, .rv-r, .rv-s');
    if (!els.length) return;
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    els.forEach(el => io.observe(el));
  }

  /* ── FAQ ACCORDION ─────────────────────────────────────── */
  function initFAQ() {
    document.querySelectorAll('.faq-q').forEach(btn => {
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        document.querySelectorAll('.faq-q[aria-expanded="true"]').forEach(b => {
          if (b !== btn) b.setAttribute('aria-expanded', 'false');
        });
        btn.setAttribute('aria-expanded', !open);
      });
    });
  }

  /* ── LEAD FORMS ────────────────────────────────────────── */
  // Supabase Edge Function. Every newsletter/offer/deals signup gets saved
  // here regardless of which form on the site it came from, so the
  // hotel has one real mailing list instead of emails only ever
  // existing inside a WhatsApp message thread.
  const NEWSLETTER_ENDPOINT = 'https://vdhovlohmdjywqfsculx.supabase.co/functions/v1/newsletter-subscribe';

  function initLeadForms() {
    document.querySelectorAll('[data-lead]').forEach(form => {
      form.addEventListener('submit', e => {
        e.preventDefault();
        const type  = form.dataset.lead;
        const email = (form.querySelector('input[type="email"]') || {}).value || '';
        const name  = (form.querySelector('input[type="text"]')  || {}).value || '';
        const msgs = {
          earlybird: `Hello! I'd like early-bird rates at Friends Countryside Hotel. Email: ${email}`,
          deals:     `Hello! Please add me to the weekend deals list. Email: ${email}`,
          newsletter:`Hello! Please subscribe me to the Friends Countryside newsletter. Name: ${name}, Email: ${email}`,
          guide:     `Hello! Please send me the free Siaya Guide. Name: ${name}, Email: ${email}`,
          events:    `Hello! Event quotation enquiry: Name: ${name}, Phone: ${(form.querySelector('#ephone')||{}).value||''}, Type: ${(form.querySelector('#etype')||{}).value||''}, Group: ${(form.querySelector('#esize')||{}).value||''}, Date: ${(form.querySelector('#edate')||{}).value||''}, Details: ${(form.querySelector('#emsg')||{}).value||''}`,
        };
        const toasts = {
          earlybird: '✓ Thank you! Early rates coming your way.',
          deals:     '✓ You\'re on the list! Watch for weekend deals.',
          newsletter:'✓ Subscribed. Talk soon.',
          guide:     '🗺️ Guide request sent. Check your WhatsApp!',
          events:    '✓ Event enquiry sent. We will reply within 2 hours!',
        };

        if (type === 'events') {
          trackEvent('event_enquiry_submit', {
            event_type: (form.querySelector('#etype') || {}).value || '',
            group_size: (form.querySelector('#esize') || {}).value || ''
          });
        }

        // Save to the real mailing list. Fire-and-forget, never
        // blocks the WhatsApp handoff even if this call is slow
        // or fails on a poor connection.
        // Spam protection (js/guard.js): bots get nothing, quick repeats skip the save.
        if (window.FCHGuard && FCHGuard.isBot(form)) return;
        const repeat = window.FCHGuard && FCHGuard.cooldown('fch_lead_last', 8000);
        if (window.FCHTrack) FCHTrack('sign_up', { method: type });

        if (email && !repeat) {
          fetch(NEWSLETTER_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email, name, source: type,
              page: location.pathname.split('/').pop() || 'index.html',
              submittedAt: new Date().toISOString(),
            }),
          }).catch(err => console.warn('Newsletter signup save failed (WhatsApp still proceeds):', err));
        }

        window.open(`https://wa.me/254708036877?text=${encodeURIComponent(msgs[type] || email)}`, '_blank');
        form.reset();
        showToast(toasts[type] || '✓ Sent!');
      });
    });
  }

  /* ── TOAST ─────────────────────────────────────────────── */
  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3500);
  }

  /* ── WA FLOAT ──────────────────────────────────────────── */
  function initWA() {
    const wa = document.getElementById('waFloat');
    if (!wa) return;
    wa.addEventListener('click', () => wa.classList.remove('pulse'));
  }

  /* ── SCROLL TO SECTION ─────────────────────────────────── */
  function scrollTo(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
    closeNav();
  }

  /* ── GA4 EVENT TRACKING (BLUEPRINT SECTION 8.5) ────────── */
  function trackEvent(eventName, params) {
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params || {});
    }
    if (window.dataLayer && Array.isArray(window.dataLayer)) {
      window.dataLayer.push({ event: eventName, ...params });
    }
  }

  function initAnalytics() {
    // Track WhatsApp clicks
    document.querySelectorAll('a[href*="wa.me"]').forEach(link => {
      link.addEventListener('click', () => {
        trackEvent('click_whatsapp', {
          link_url: link.href,
          page_location: window.location.pathname
        });
      });
    });

    // Track phone call clicks
    document.querySelectorAll('a[href^="tel:"]').forEach(link => {
      link.addEventListener('click', () => {
        trackEvent('click_phone', {
          phone_number: link.href.replace('tel:', ''),
          page_location: window.location.pathname
        });
      });
    });

    // Track room views & menu views
    document.querySelectorAll('a[href*="rooms.html"]').forEach(link => {
      link.addEventListener('click', () => trackEvent('view_room', { target: link.getAttribute('href') }));
    });
    document.querySelectorAll('a[href*="dining.html"]').forEach(link => {
      link.addEventListener('click', () => trackEvent('view_menu', { target: link.getAttribute('href') }));
    });
  }

  /* ── EXPOSE GLOBALS ────────────────────────────────────── */
  window.FCH = {
    openModal, closeModal,
    openPolicy, closePolicy,
    showToast, scrollTo,
    closeNav, IC, trackEvent,
  };

  /* ── BOOT ──────────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', () => {
    injectIcons();
    initProgress();
    initNav();
    initModal();
    initPolicy();
    initReveal();
    initFAQ();
    initLeadForms();
    initWA();
    initAnalytics();
  });
})();
