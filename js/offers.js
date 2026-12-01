/* ============================================================
   FRIENDS COUNTRYSIDE HOTEL — OFFERS ENGINE
   ============================================================
   Renders offer cards on the public site. The CTA on every card
   is driven by the offer's category, not hardcoded — this is the
   core requirement from the brief: "the CTA should depend on the
   offer, not be Learn More for everything."

   Data source: attempts to fetch live offers from the Make
   webhook (OFFERS_READ_URL). Falls back to DEMO_OFFERS below so
   the site never shows an empty section while the backend read
   endpoint is being finished (see setup notes at bottom of file).
   ============================================================ */
(function () {
  'use strict';

  var HOTEL_PHONE = '254733606872';

  // ── CATEGORY CONFIG ──────────────────────────────────────
  // Single source of truth for label, badge color class, and
  // default CTA per category. Staff can still override the CTA
  // label per individual offer (see dashboard) — this is only
  // the sensible default so nobody has to think about it.
  var CATEGORIES = {
    'chef-special': {
      label: 'Chef Special',
      defaultCTA: 'order-whatsapp'
    },
    'sunday-family': {
      label: 'Sunday Family',
      defaultCTA: 'reserve-table'
    },
    'seasonal': {
      label: 'Seasonal Offer',
      defaultCTA: 'book-now'
    },
    'event': {
      label: 'Event',
      defaultCTA: 'reserve-table'
    },
    'room-package': {
      label: 'Room Package',
      defaultCTA: 'check-availability'
    },
    'happy-hour': {
      label: 'Happy Hour',
      defaultCTA: 'call-reserve'
    },
    'corporate': {
      label: 'Corporate Rate',
      defaultCTA: 'enquire-now'
    }
  };

  // ── CTA CONFIG ────────────────────────────────────────────
  // Each CTA type knows its own label, icon, style, and what
  // action it triggers. This is what makes the button meaning
  // depend on the offer instead of every card saying "Learn More".
  var CTA_TYPES = {
    'order-whatsapp': {
      buttons: [
        { label: 'Order Now', style: 'cta-lime', action: 'whatsapp-order' },
        { label: 'WhatsApp Us', style: 'cta-wa', action: 'whatsapp-order' }
      ]
    },
    'reserve-table': {
      buttons: [
        { label: 'Reserve a Table', style: 'cta-lime', action: 'book-table' }
      ]
    },
    'book-now': {
      buttons: [
        { label: 'Book Now', style: 'cta-lime', action: 'book-table' }
      ]
    },
    'reserve-your-table': {
      buttons: [
        { label: 'Reserve Your Table', style: 'cta-lime', action: 'book-table' }
      ]
    },
    'check-availability': {
      buttons: [
        { label: 'Check Availability', style: 'cta-lime', action: 'book-room' }
      ]
    },
    'call-reserve': {
      buttons: [
        { label: 'Call to Reserve', style: 'cta-dark', action: 'call' }
      ]
    },
    'enquire-now': {
      buttons: [
        { label: 'Enquire Now', style: 'cta-lime', action: 'whatsapp-enquire' }
      ]
    },
    'whatsapp': {
      buttons: [
        { label: 'WhatsApp Us', style: 'cta-wa', action: 'whatsapp-enquire' }
      ]
    },
    'call': {
      buttons: [
        { label: 'Call Us', style: 'cta-dark', action: 'call' }
      ]
    }
  };

  function icon(name) {
    var icons = {
      cal: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
      wa: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>',
      phone: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.07 12a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3 1.18h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.09 8.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>'
    };
    var map = { cal: 'cal', wa: 'wa', phone: 'phone' };
    return icons[map[name]] || '';
  }

  function iconForAction(action) {
    if (action === 'whatsapp-order' || action === 'whatsapp-enquire') return icon('wa');
    if (action === 'call') return icon('phone');
    return icon('cal');
  }

  // ── ACTIONS ───────────────────────────────────────────────
  function runAction(action, offer) {
    var msg, waUrl;
    switch (action) {
      case 'whatsapp-order':
        msg = 'Hello Friends Countryside! I\'d like to order: ' + offer.title;
        window.open('https://wa.me/' + HOTEL_PHONE + '?text=' + encodeURIComponent(msg), '_blank');
        break;
      case 'whatsapp-enquire':
        msg = 'Hello Friends Countryside! I\'d like to know more about: ' + offer.title;
        window.open('https://wa.me/' + HOTEL_PHONE + '?text=' + encodeURIComponent(msg), '_blank');
        break;
      case 'call':
        window.location.href = 'tel:+' + HOTEL_PHONE;
        break;
      case 'book-table':
      case 'book-room':
        if (window.FCHBooking) {
          window.FCHBooking.open(offer.title);
        } else {
          msg = 'Hello! I\'d like to book: ' + offer.title;
          window.open('https://wa.me/' + HOTEL_PHONE + '?text=' + encodeURIComponent(msg), '_blank');
        }
        break;
      default:
        msg = 'Hello! I\'m interested in: ' + offer.title;
        window.open('https://wa.me/' + HOTEL_PHONE + '?text=' + encodeURIComponent(msg), '_blank');
    }
  }
  window.FCHOffers_runAction = runAction;

  // ── CARD RENDERING ────────────────────────────────────────
  function daysUntil(dateStr) {
    if (!dateStr) return null;
    var end = new Date(dateStr + 'T23:59:59');
    var now = new Date();
    return Math.ceil((end - now) / 86400000);
  }

  function fmtPrice(price) {
    if (!price) return '';
    var num = String(price).replace(/[^\d.]/g, '');
    if (!num) return price;
    return 'KSh ' + Number(num).toLocaleString('en-KE');
  }

  function renderCard(offer, index) {
    var cat = CATEGORIES[offer.category] || CATEGORIES['seasonal'];
    var ctaKey = offer.ctaType || cat.defaultCTA;
    var ctaConfig = CTA_TYPES[ctaKey] || CTA_TYPES['whatsapp'];

    var days = daysUntil(offer.endDate);
    var expiryHtml = '';
    if (days !== null) {
      if (days < 0) return ''; // expired, don't render
      var soonClass = days <= 3 ? ' ending-soon' : '';
      var expiryText = days === 0 ? 'Ends today' : days === 1 ? 'Ends tomorrow' : 'Ends in ' + days + 'd';
      expiryHtml = '<span class="offer-expiry' + soonClass + '">' + expiryText + '</span>';
    }

    var priceHtml = offer.price
      ? '<div><span class="offer-price">' + fmtPrice(offer.price) + '</span><span class="offer-price-note">Per person</span></div>'
      : '<div></div>';

    var buttonsHtml = ctaConfig.buttons.map(function (btn) {
      return '<button type="button" class="offer-cta ' + btn.style + '" data-offer-idx="' + index + '" data-action="' + btn.action + '">' +
        iconForAction(btn.action) + '<span>' + btn.label + '</span></button>';
    }).join('');

    var img = offer.imageUrl || 'images/garden.webp';

    return (
      '<article class="offer-card rv">' +
        '<div class="offer-img-wrap">' +
          '<img src="' + img + '" alt="' + escapeHtml(offer.title) + '" loading="lazy" width="600" height="375">' +
          '<span class="offer-badge ' + offer.category + '">' + cat.label + '</span>' +
          expiryHtml +
        '</div>' +
        '<div class="offer-body">' +
          '<h3 class="offer-title">' + escapeHtml(offer.title) + '</h3>' +
          '<p class="offer-desc">' + escapeHtml(offer.description || '') + '</p>' +
          '<div class="offer-foot">' +
            priceHtml +
            '<div class="offer-cta-row">' + buttonsHtml + '</div>' +
          '</div>' +
        '</div>' +
      '</article>'
    );
  }

  function escapeHtml(str) {
    var div = document.createElement('div');
    div.textContent = str || '';
    return div.innerHTML;
  }

  // ── RENDER INTO CONTAINER ─────────────────────────────────
  var currentOffers = [];

  function render(offers, containerId) {
    currentOffers = offers;
    var container = document.getElementById(containerId);
    if (!container) return;

    if (!offers || !offers.length) {
      container.innerHTML = '<p class="offers-empty">No current offers — check back soon, or ' +
        '<a href="https://wa.me/' + HOTEL_PHONE + '" target="_blank" rel="noopener" style="color:var(--accent)">ask us on WhatsApp</a>.</p>';
      return;
    }

    var html = offers.map(renderCard).filter(Boolean).join('');
    container.innerHTML = html || '<p class="offers-empty">No current offers — check back soon.</p>';

    // Wire up CTA clicks
    container.querySelectorAll('[data-offer-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = Number(btn.dataset.offerIdx);
        runAction(btn.dataset.action, currentOffers[idx]);
      });
    });

    // Re-trigger scroll reveal for newly injected cards
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
      container.querySelectorAll('.rv').forEach(function (el) { io.observe(el); });
    }
  }

  // ── DEMO / FALLBACK DATA ──────────────────────────────────
  // Shown until the live read-endpoint is wired (see README at
  // bottom). Replace or remove once OFFERS_READ_URL is live —
  // the fetch attempt below will silently prefer real data.
  var DEMO_OFFERS = [
    {
      title: 'Chef\'s Special — Grilled Tilapia',
      category: 'chef-special',
      description: 'Fresh Lake Victoria tilapia, grilled to order with ugali and sukuma wiki. Today\'s signature dish from our kitchen.',
      price: '850',
      endDate: '',
      imageUrl: 'images/living.webp',
      ctaType: 'order-whatsapp'
    },
    {
      title: 'Sunday Family Lunch Buffet',
      category: 'sunday-family',
      description: 'Unlimited buffet spread every Sunday — nyama choma, pilau, fresh salads, and dessert. Kids under 8 eat free.',
      price: '1500',
      endDate: '',
      imageUrl: 'images/living2.webp',
      ctaType: 'reserve-table'
    },
    {
      title: 'Weekend Garden Getaway',
      category: 'room-package',
      description: 'Two nights in a Deluxe Room with breakfast included. Free late checkout on Sundays.',
      price: '',
      endDate: '',
      imageUrl: 'images/garden.webp',
      ctaType: 'check-availability'
    }
  ];

  // ── FETCH LIVE OFFERS ─────────────────────────────────────
  // OFFERS_READ_URL should point to a Make webhook (or any JSON
  // endpoint) that returns an array of offer objects matching
  // the shape used above. Until that scenario is built, this
  // fetch will fail silently and the demo offers display instead
  // — the section never appears broken or empty to a visitor.
  var OFFERS_READ_URL = null; // e.g. 'https://hook.eu1.make.com/xxxxx'

  function init(containerId) {
    if (OFFERS_READ_URL) {
      fetch(OFFERS_READ_URL)
        .then(function (r) { return r.json(); })
        .then(function (data) {
          var offers = Array.isArray(data) ? data : (data.offers || []);
          render(offers.length ? offers : DEMO_OFFERS, containerId);
        })
        .catch(function () {
          render(DEMO_OFFERS, containerId);
        });
    } else {
      render(DEMO_OFFERS, containerId);
    }
  }

  window.FCHOffers = { init: init, render: render, CATEGORIES: CATEGORIES, CTA_TYPES: CTA_TYPES };

})();

/* ============================================================
   SETUP NOTE FOR THE REMAINING BACKEND STEP
   ============================================================
   Two webhooks already exist and are live:

     Write (staff dashboard → database):
       https://hook.eu1.make.com/osf3p8w4847vgukwwx3ekqju0sdgek2x

     Data store (shared with bookings, offers use recordType:"offer"):
       Data store ID 189939, team 1208136

   To make the public site show LIVE offers instead of the demo
   set above, build one more Make scenario:

     1. Trigger: Webhook → new webhook, "Get Active Offers"
     2. Module: Data Store → Search Records
          data store: Friends Countryside — Bookings (189939)
          filter: recordType = "offer" AND status = "published"
     3. Module: Webhook Response → return the records as JSON
     4. Copy that new webhook's URL into OFFERS_READ_URL above

   Until then, the offers section always shows the 3 demo cards,
   so the site never looks broken — but new offers published from
   the staff dashboard won't appear publicly until this is wired.
   ============================================================ */
