/* ============================================================
   FRIENDS COUNTRYSIDE: RESERVATION DIALOG (v3.1)
   One screen, one submit. Two booking types:
     - Hotel rooms (default)
     - Airbnb booking (shown only after the guest taps the
       "Airbnb booking" switch): Studio to Five-Bedroom Villa,
       plus Siaya Town or Ng’iya Countryside.
   Quick date chips, a single name field, a phone field prefilled
   with +254, and requests tucked away until someone asks.

   Public API (unchanged, used across pages):
     FCHBooking.open(roomOrUnitName?)   FCHBooking.close()
   Passing an Airbnb unit (e.g. 'Two-Bedroom' or '2-Bedroom Airbnb')
   opens the dialog locked to Airbnb units only.

   Spam protection lives in js/guard.js. Its honeypot is added to
   #fchbForm and its time trap reads the open time from the overlay.
   ============================================================ */
(function () {
  'use strict';

  // ── CONFIG ────────────────────────────────────────────────
  // Make webhook is disabled: bookings are stored in Supabase, which is the
  // source of truth. Set a URL here only if a Make copy is wanted again.
  var WEBHOOK_URL = null;
  var HOTEL_WHATSAPP = '254708036877';
  var PHONE_PREFIX = '+254 ';
  var MAX_ADULTS = { hotel: 8, airbnb: 12 }; // villa sleeps 10+
  var MAX_CHILDREN = 6;
  // Live catalogue and booking (Supabase Edge Functions, public, no JWT).
  // The publishable key is safe in the browser. The service-role key must never appear here.
  var FUNCTIONS_URL = 'https://vdhovlohmdjywqfsculx.supabase.co/functions/v1';
  var PUBLIC_KEY = 'sb_publishable_9XC2AmM-dhZzXn85c2Ae0A_NUWHOGt_';
  var ROOM_SLUG = {
    'Standard Room': 'standard-room',
    'Deluxe Room': 'deluxe-room',
    'Executive Suite': 'executive-suite',
    'Family Room': 'family-room',
    'Studio Apartment': 'studio-apartment',
    'One-Bedroom': 'one-bedroom-flat',
    'Two-Bedroom': 'two-bedroom-flat',
    'Three-Bedroom': 'three-bedroom-flat',
    'Five-Bedroom Villa': 'five-bedroom-villa'
  };

  // ── ELEMENTS ──────────────────────────────────────────────
  var $ = function (id) { return document.getElementById(id); };
  var overlay  = $('fchbOverlay');
  var modal    = overlay.querySelector('.rsv-modal');
  var form     = $('fchbForm');
  var submitBtn = $('fchbSubmit');
  var submitLabel = $('fchbSubmitLabel');
  var tabHotel = $('rsvTabHotel');
  var tabAirbnb = $('rsvTabAirbnb');
  var hotelGrid = $('fchbRooms');
  var unitGrid = $('fchbUnits');
  var locWrap  = $('fchbLocWrap');
  var locBtns  = document.querySelectorAll('[data-location]');
  var sec1Title = $('rsvSec1');
  var roomBtns = document.querySelectorAll('#fchbRooms [data-room], #fchbUnits [data-room]');
  var chipBtns = document.querySelectorAll('[data-quick]');
  var ciEl     = $('fchb-ci');
  var coEl     = $('fchb-co');
  var nightsEl = $('rsvNights');
  var nameEl   = $('fchb-name');
  var phoneEl  = $('fchb-phone');
  var emailEl  = $('fchb-email');
  var reqEl    = $('fchb-requests');
  var reqAdd   = $('fchbAddReq');
  var reqWrap  = $('fchb-requests-wrap');
  var sumEl    = $('fchbSummary');

  var state = { mode: 'hotel', room: null, location: null, adults: 2, children: 0 };
  var attempted = false;
  var locked = false; // true when opened from an Airbnb button: Airbnb units only

  // Accepts canonical unit names and the labels used on the rooms page
  // ('2-Bedroom Airbnb', '1-Bedroom', 'Studio', ...).
  var UNIT_ALIASES = {
    'studio': 'Studio Apartment',
    'studio apartment': 'Studio Apartment',
    '1-bedroom': 'One-Bedroom',
    'one-bedroom': 'One-Bedroom',
    '2-bedroom': 'Two-Bedroom',
    'two-bedroom': 'Two-Bedroom',
    '3-bedroom': 'Three-Bedroom',
    'three-bedroom': 'Three-Bedroom',
    '5-bedroom villa': 'Five-Bedroom Villa',
    'five-bedroom villa': 'Five-Bedroom Villa'
  };
  var HOTEL_ROOMS = ['Standard Room', 'Deluxe Room', 'Executive Suite', 'Family Room'];
  function resolveUnit(name) {
    if (!name) return null;
    var key = String(name).replace(/\s+airbnb$/i, '').trim().toLowerCase();
    return UNIT_ALIASES[key] || null;
  }
  function resolveHotel(name) { return HOTEL_ROOMS.indexOf(name) !== -1 ? name : null; }

  // ── DATE HELPERS ──────────────────────────────────────────
  // Local-time helpers. toISOString() works in UTC and would show
  // yesterday's date in Nairobi before 03:00.
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function toIso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromIso(s) {
    if (!s) return null;
    var p = s.split('-');
    var d = new Date(+p[0], +p[1] - 1, +p[2]);
    return isNaN(d.getTime()) ? null : d;
  }
  function todayLocal() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function nightsBetween(ci, co) {
    var a = fromIso(ci), b = fromIso(co);
    if (!a || !b) return 0;
    return Math.round((b - a) / 86400000);
  }
  function fmtDate(iso) {
    var d = fromIso(iso);
    return d ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ── ANALYTICS (GA4 via consent.js on pages that load it) ──
  function track(name, params) {
    try {
      if (window.FCHTrack) window.FCHTrack(name, params);
    } catch (e) { /* analytics must never block a booking */ }
  }

  // ── BOOKING TYPE (hotel / Airbnb) ─────────────────────────
  // Only changes what is shown. Clears the selection when the type changes.
  function applyMode(mode) {
    var air = mode === 'airbnb';
    state.mode = mode;
    tabHotel.setAttribute('aria-pressed', String(!air));
    tabAirbnb.setAttribute('aria-pressed', String(air));
    hotelGrid.hidden = air;
    unitGrid.hidden = !air;
    locWrap.hidden = !air;
    sec1Title.textContent = air ? 'Choose a unit' : 'Choose a room';
    var max = MAX_ADULTS[mode];
    if (state.adults > max) {
      state.adults = max;
      $('fchb-adults-val').textContent = String(max);
    }
  }

  function clearLocation() {
    locBtns.forEach(function (b) {
      b.classList.remove('on');
      b.setAttribute('aria-pressed', 'false');
    });
  }

  function setMode(mode) {
    if (mode === state.mode) return;
    state.room = null;
    state.location = null;
    roomBtns.forEach(function (b) { b.setAttribute('aria-checked', 'false'); });
    clearLocation();
    setErr('room', false);
    setErr('location', false);
    applyMode(mode);
    updateSummary();
    scheduleAvail();
  }

  tabHotel.addEventListener('click', function () { setMode('hotel'); });
  tabAirbnb.addEventListener('click', function () { setMode('airbnb'); });

  // ── OPEN / CLOSE ──────────────────────────────────────────
  function open(preselect) {
    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    modal.scrollTop = 0;
    var t = todayLocal();
    ciEl.min = toIso(t);
    coEl.min = toIso(addDays(t, 1));
    var unit = resolveUnit(preselect);
    var hotel = resolveHotel(preselect);
    if (unit) {
      locked = true;
      setMode('airbnb');
      selectRoom(unit);
    } else if (hotel) {
      locked = false;
      setMode('hotel');
      selectRoom(hotel);
    } else if (locked) {
      // Plain "Reserve" after an Airbnb-only booking: go back to the full dialog.
      locked = false;
      setMode('hotel');
    }
    modal.classList.toggle('rsv-airbnb-only', locked);
    $('rsvTitle').textContent = locked ? 'Book an Airbnb' : 'Reserve your stay';
    track('booking_form_start', { room: preselect || 'none', stayType: state.mode });
    updateSummary();
    updateNights();
    setTimeout(function () {
      var scope = state.mode === 'airbnb' ? '#fchbUnits' : '#fchbRooms';
      var target = state.room
        ? document.querySelector(scope + ' [aria-checked="true"]')
        : document.querySelector(scope + ' [data-room]');
      if (target) target.focus({ preventScroll: true });
    }, 150);
  }

  function close() {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  $('fchbClose').addEventListener('click', close);
  overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay.classList.contains('open')) close();
  });

  // ── ERRORS ────────────────────────────────────────────────
  function setErr(key, on) {
    var el = $('err-' + key);
    if (el) el.classList.toggle('show', !!on);
  }
  function markInvalid(input, on) {
    if (!input) return;
    input.classList.toggle('err', !!on);
    input.setAttribute('aria-invalid', on ? 'true' : 'false');
  }

  function isValidEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }
  function isValidPhone(v) { return /^[\d+\s()-]{7,}$/.test(v) && (v.match(/\d/g) || []).length >= 9; }
  function hasName(v) { return /[A-Za-z\u00C0-\u024F]{2,}/.test(v); }

  // Checks every field. Errors are only displayed after the first
  // submit attempt, and re-checked live after that. Returns the first
  // invalid element so focus can move to it.
  function validate() {
    var first = null;
    function flag(ok, key, el) {
      setErr(key, !ok);
      markInvalid(el, !ok);
      if (!ok && !first) first = el;
      return ok;
    }

    var roomOk = !!state.room;
    setErr('room', !roomOk);
    if (!roomOk && !first) {
      first = (state.mode === 'airbnb' ? unitGrid : hotelGrid).querySelector('[data-room]');
    }

    if (state.mode === 'airbnb') {
      var locOk = !!state.location;
      setErr('location', !locOk);
      if (!locOk && !first) first = locBtns[0];
    }

    var ciV = ciEl.value, coV = coEl.value;
    var nights = nightsBetween(ciV, coV);
    var ciDate = fromIso(ciV);
    var ciOk = !!ciDate && ciDate >= todayLocal();
    var coOk = !!coV && nights >= 1;
    flag(ciOk, 'ci', ciEl);
    flag(coOk, 'co', coEl);
    if (!(ciOk && coOk) && !first) first = !ciOk ? ciEl : coEl;

    flag(hasName(nameEl.value.trim()), 'name', nameEl);
    flag(isValidPhone(phoneEl.value.trim()), 'phone', phoneEl);

    var em = emailEl.value.trim();
    flag(isValidEmail(em), 'email', emailEl);

    return { ok: !first, firstEl: first };
  }

  function refresh() { if (attempted) validate(); }

  // ── SUMMARY ───────────────────────────────────────────────
  function updateNights() {
    var n = nightsBetween(ciEl.value, coEl.value);
    nightsEl.textContent = n > 0 ? plural(n, 'night', 'nights') : '';
    scheduleAvail();
  }

  function updateSummary() {
    var n = nightsBetween(ciEl.value, coEl.value);
    var parts = [state.room || (state.mode === 'airbnb' ? 'Choose a unit' : 'Choose a room')];
    if (state.mode === 'airbnb' && state.location) parts.push(state.location);
    parts.push(n > 0 ? plural(n, 'night', 'nights') : 'Pick dates');
    var row = availState.results && state.room && availState.results[ROOM_SLUG[state.room]];
    if (row && row.bookable && n > 0) parts.push(fmtKsh(row.total_kes) + ' total');
    parts.push(plural(state.adults, 'adult', 'adults') +
      (state.children > 0 ? ', ' + plural(state.children, 'child', 'children') : ''));
    sumEl.textContent = parts.join(' \u00B7 ');
  }

  // ── ROOM / UNIT SELECTION ─────────────────────────────────
  function selectRoom(name) {
    state.room = name;
    roomBtns.forEach(function (b) {
      b.setAttribute('aria-checked', b.dataset.room === name ? 'true' : 'false');
    });
    setErr('room', false);
    updateSummary();
  }
  roomBtns.forEach(function (b) {
    var r = rateEl(b);
    if (r) b.dataset.base = r.textContent;
    b.addEventListener('click', function () { selectRoom(b.dataset.room); });
  });

  // ── AIRBNB LOCATION ───────────────────────────────────────
  locBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      state.location = b.dataset.location;
      locBtns.forEach(function (o) {
        var on = o === b;
        o.classList.toggle('on', on);
        o.setAttribute('aria-pressed', String(on));
      });
      setErr('location', false);
      updateSummary();
    });
  });

  // ── DATES ─────────────────────────────────────────────────
  function clearChips() { chipBtns.forEach(function (c) { c.classList.remove('on'); }); }

  function setDates(ciV, coV) {
    ciEl.value = ciV;
    coEl.value = coV;
    coEl.min = toIso(addDays(fromIso(ciV), 1));
    markInvalid(ciEl, false);
    markInvalid(coEl, false);
    updateNights();
    updateSummary();
  }

  chipBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var t = todayLocal();
      var start, end;
      if (btn.dataset.quick === 'tonight') {
        start = t; end = addDays(t, 1);
      } else if (btn.dataset.quick === 'tomorrow') {
        start = addDays(t, 1); end = addDays(t, 2);
      } else { // weekend: next Friday to Sunday
        start = addDays(t, (5 - t.getDay() + 7) % 7);
        end = addDays(start, 2);
      }
      setDates(toIso(start), toIso(end));
      chipBtns.forEach(function (c) { c.classList.toggle('on', c === btn); });
      refresh();
    });
  });

  ciEl.addEventListener('change', function () {
    clearChips();
    var ciV = ciEl.value;
    if (ciV) {
      var minCo = toIso(addDays(fromIso(ciV), 1));
      coEl.min = minCo;
      // Friction cut: when check-in changes, move check-out to the next day.
      if (!coEl.value || coEl.value < minCo) coEl.value = minCo;
    }
    updateNights();
    updateSummary();
    refresh();
  });
  coEl.addEventListener('change', function () {
    clearChips();
    updateNights();
    updateSummary();
    refresh();
  });

  // ── GUEST STEPPERS ────────────────────────────────────────
  document.querySelectorAll('[data-adj]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.dataset.adj;
      var dir = Number(btn.dataset.dir);
      var min = key === 'adults' ? 1 : 0;
      var max = key === 'adults' ? MAX_ADULTS[state.mode] : MAX_CHILDREN;
      state[key] = Math.max(min, Math.min(max, state[key] + dir));
      $('fchb-' + key + '-val').textContent = state[key];
      updateSummary();
      scheduleAvail();
    });
  });

  // ── OPTIONAL REQUEST ──────────────────────────────────────
  reqAdd.addEventListener('click', function () {
    var isOpen = reqAdd.getAttribute('aria-expanded') === 'true';
    reqAdd.setAttribute('aria-expanded', String(!isOpen));
    reqWrap.hidden = isOpen;
    reqAdd.textContent = isOpen ? '+ Add a special request' : '\u2212 Hide special request';
    if (!isOpen) reqEl.focus();
  });

  // ── LIVE ERROR CLEARING ───────────────────────────────────
  [nameEl, phoneEl, emailEl].forEach(function (el) {
    el.addEventListener('input', refresh);
  });

  // ── LIVE AVAILABILITY ─────────────────────────────────────
  // Room buttons show the live nightly price, or are disabled when the
  // type is not free for the chosen dates and guests. The server re-checks
  // on submit, so a stale button can never create a double booking.
  var availState = { results: null, suggestions: [], fallback: false };
  var availTimer = null;
  var availSeq = 0;

  var errBox = document.createElement('div');
  errBox.className = 'rsv-form-error';
  errBox.setAttribute('role', 'alert');
  errBox.hidden = true;
  submitBtn.parentNode.insertBefore(errBox, submitBtn);

  var altBox = document.createElement('div');
  altBox.className = 'rsv-alt';
  altBox.hidden = true;
  unitGrid.parentNode.insertBefore(altBox, unitGrid.nextSibling);

  function fmtKsh(n) {
    return 'Ksh ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function apiHeaders() {
    return { 'Content-Type': 'application/json', 'apikey': PUBLIC_KEY };
  }
  function rateEl(b) { return b.querySelector('.rsv-room-rate'); }

  function clearError() {
    errBox.hidden = true;
    errBox.textContent = '';
  }
  // Shows a message. With details, also offers a WhatsApp fallback.
  function showError(msg, details) {
    errBox.textContent = msg;
    if (details) {
      var a = document.createElement('a');
      a.href = waLink(details, null);
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = 'Send on WhatsApp';
      errBox.appendChild(a);
    }
    errBox.hidden = false;
  }

  function collect() {
    var fullName = nameEl.value.trim().replace(/\s+/g, ' ');
    var parts = fullName.split(' ');
    return {
      isAir: state.mode === 'airbnb',
      fullName: fullName,
      firstName: parts[0] || '',
      lastName: parts.slice(1).join(' '),
      phone: phoneEl.value.trim(),
      email: emailEl.value.trim(),
      ci: ciEl.value,
      co: coEl.value,
      room: state.room,
      location: state.location,
      adults: state.adults,
      children: state.children,
      reqs: reqEl.value.trim()
    };
  }

  function waLink(d, ref) {
    var rule = new Array(22).join('\u2501') + '\n';
    var guestLine = plural(d.adults, 'adult', 'adults') +
      (d.children > 0 ? ', ' + plural(d.children, 'child', 'children') : '');
    var text = '\uD83C\uDFE8 *NEW RESERVATION REQUEST*\n' + rule +
      (ref ? '\uD83D\uDCCC *Reference:* ' + ref + '\n' : '') +
      '\uD83D\uDC64 *Guest Name:* ' + (d.fullName || '-') + '\n' +
      '\uD83D\uDCDE *Phone:* ' + (d.phone || '-') + '\n' +
      '\u2709\uFE0F *Email:* ' + (d.email || '-') + '\n' +
      '\uD83C\uDFF7\uFE0F *Type:* ' + (d.isAir ? 'Airbnb / apartment' : 'Hotel room') + '\n' +
      (d.isAir ? '\uD83D\uDCCD *Location:* ' + (d.location || '-') + '\n' : '') +
      '\uD83D\uDECF\uFE0F *' + (d.isAir ? 'Unit' : 'Room / Stay') + ':* ' + (d.room || '-') + '\n' +
      (d.ci ? '\uD83D\uDCC5 *Check-in:* ' + fmtDate(d.ci) + '\n' : '') +
      (d.co ? '\uD83D\uDCC5 *Check-out:* ' + fmtDate(d.co) + '\n' : '') +
      '\uD83D\uDC65 *Guests:* ' + guestLine + '\n' +
      '\uD83D\uDCDD *Special Requests:* ' + (d.reqs || 'None') + '\n' +
      rule +
      'Please confirm availability and booking details. Thank you!';
    return 'https://wa.me/' + HOTEL_WHATSAPP + '?text=' + encodeURIComponent(text);
  }

  var ERROR_TEXT = {
    past_date: 'That check-in date has passed. Please choose new dates.',
    invalid_dates: 'Please check your check-in and check-out dates.',
    invalid_guests: 'Please check the number of guests.',
    name_required: 'Please enter your full name.',
    phone_required: 'Please check your phone number.',
    invalid_email: 'Please check your email address.',
    email_required: 'Please enter your email address.',
    room_required: 'Please choose a room or unit.',
    invalid_request: 'We could not accept that request. Please check the details and try again.'
  };

  function scheduleAvail() {
    clearTimeout(availTimer);
    availTimer = setTimeout(loadAvailability, 250);
  }

  function restoreRooms() {
    roomBtns.forEach(function (b) {
      var r = rateEl(b);
      if (r && b.dataset.base) r.textContent = b.dataset.base;
      b.disabled = false;
      b.classList.remove('is-unavailable');
      b.removeAttribute('aria-disabled');
    });
  }

  function renderAlternatives() {
    altBox.textContent = '';
    var list = availState.suggestions;
    if (!list.length) { altBox.hidden = true; return; }
    var title = document.createElement('p');
    title.className = 'rsv-alt-title';
    title.textContent = 'Free on nearby dates:';
    altBox.appendChild(title);
    list.forEach(function (s) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rsv-alt-chip';
      btn.textContent = fmtDate(s.check_in) + ' \u2192 ' + fmtDate(s.check_out);
      btn.addEventListener('click', function () {
        clearChips();
        setDates(s.check_in, s.check_out);
      });
      altBox.appendChild(btn);
    });
    altBox.hidden = false;
  }

  function clearAvailability() {
    availSeq++;
    availState = { results: null, suggestions: [], fallback: false };
    restoreRooms();
    renderAlternatives();
  }

  function applyAvailability(res) {
    var byslug = {};
    (res.results || []).forEach(function (r) { byslug[r.slug] = r; });
    availState = {
      results: byslug,
      suggestions: res.suggestions || [],
      fallback: !!res.whatsapp_fallback
    };
    var cleared = false;
    roomBtns.forEach(function (b) {
      var row = byslug[ROOM_SLUG[b.dataset.room]];
      var r = rateEl(b);
      if (row && row.bookable) {
        b.disabled = false;
        b.classList.remove('is-unavailable');
        b.removeAttribute('aria-disabled');
        if (r) r.textContent = fmtKsh(row.avg_nightly_kes) + ' / night';
      } else {
        b.disabled = true;
        b.classList.add('is-unavailable');
        b.setAttribute('aria-disabled', 'true');
        b.setAttribute('aria-checked', 'false');
        if (r) r.textContent = (row && !row.fits_guests) ? 'Too small for these guests' : 'Not available for these dates';
        if (state.room === b.dataset.room) { state.room = null; cleared = true; }
      }
    });
    updateSummary();
    renderAlternatives();

    var anyBookable = (res.results || []).some(function (r) { return r.bookable; });
    if (!anyBookable) {
      if (availState.suggestions.length) {
        showError('Nothing is free for these dates. Try one of the nearby dates below.');
      } else {
        showError('Nothing is free for these dates or guest numbers. Enquire on WhatsApp and we will help.', collect());
      }
    } else if (cleared) {
      showError('That room is no longer free for these dates. Please choose another.');
    } else {
      clearError();
    }
  }

  function loadAvailability() {
    var ci = ciEl.value, co = coEl.value;
    if (!ci || !co || nightsBetween(ci, co) < 1) { clearAvailability(); return; }
    var seq = ++availSeq;
    fetch(FUNCTIONS_URL + '/availability', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        check_in: ci, check_out: co,
        adults: state.adults, children: state.children,
        stay_type: state.mode
      })
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (seq !== availSeq) return;
        if (!res.ok) throw new Error((res.j && res.j.error) || 'availability_failed');
        applyAvailability(res.j);
      })
      .catch(function (err) {
        if (seq !== availSeq) return;
        console.warn('Live availability check failed:', err);
        availState = { results: null, suggestions: [], fallback: false };
        restoreRooms();
        renderAlternatives();
        showError('We could not check live availability just now. You can still send a request, and we will confirm the dates.');
      });
  }

  // ── SUBMIT ────────────────────────────────────────────────
  // Creates a PENDING reservation on the server (24-hour hold). Staff confirm it.
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    attempted = true;
    var result = validate();
    if (!result.ok) {
      if (result.firstEl && result.firstEl.focus) result.firstEl.focus();
      return;
    }
    clearError();

    var d = collect();
    var slug = ROOM_SLUG[d.room];
    var known = availState.results && availState.results[slug];
    if (known && !known.bookable) {
      showError('That option is not free for these dates. Please choose another.');
      loadAvailability();
      return;
    }

    // Spam protection (js/guard.js). A flagged submission is not sent to the database.
    var flagged = window.FCHGuard && (
      FCHGuard.isBot(form, { minMs: 5000, since: FCHGuard.modalOpenedAt() }) ||
      FCHGuard.cooldown('fch_booking_last', 20000)
    );
    if (flagged) {
      showError('We already have a request from this device a moment ago. Please wait a few seconds, or send it on WhatsApp.', d);
      return;
    }

    submitBtn.disabled = true;
    submitLabel.textContent = 'Sending\u2026';

    var payload = {
      room_type: slug,
      check_in: d.ci,
      check_out: d.co,
      adults: d.adults,
      children: d.children,
      first_name: d.firstName,
      last_name: d.lastName,
      email: d.email,
      phone: d.phone,
      special_requests: d.reqs,
      stay_type: d.isAir ? 'airbnb' : 'hotel',
      property_location: d.isAir ? d.location : ''
    };

    function reset() {
      submitBtn.disabled = false;
      submitLabel.textContent = 'Send request';
    }

    fetch(FUNCTIONS_URL + '/booking-request', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, j: j }; }); })
      .then(function (res) {
        if (!res.ok) {
          reset();
          if (res.status === 409) {
            showError('Sorry, that option was just booked for these dates. Please choose another.');
            loadAvailability();
          } else {
            showError((ERROR_TEXT[res.j && res.j.error]) || 'We could not send your request just now. Please try again, or send it on WhatsApp.', d);
          }
          return;
        }
        onBooked(res.j, d, payload);
      })
      .catch(function (err) {
        console.warn('Booking request failed:', err);
        reset();
        showError('We could not reach our booking system. Please try again, or send your request on WhatsApp.', d);
      });
  });

  function onBooked(j, d, payload) {
    var ref = j.reference;

    // Optional Make copy (fire-and-forget). Off while WEBHOOK_URL is null.
    if (WEBHOOK_URL) fetch(WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reference: ref,
        firstName: d.firstName,
        lastName: d.lastName,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone,
        stayType: payload.stay_type,
        propertyLocation: d.isAir ? d.location : '',
        roomType: d.room,
        checkIn: d.ci,
        checkOut: d.co,
        adults: d.adults,
        children: d.children,
        specialRequests: d.reqs || 'None',
        totalKes: j.total_kes,
        holdExpiresAt: j.hold_expires_at,
        status: 'pending',
        submittedAt: new Date().toISOString(),
        source: 'website-booking-form'
      })
    }).catch(function (err) {
      console.warn('Booking webhook failed (the booking is saved):', err);
    });

    var waUrl = waLink(d, ref);
    $('fchbWaBtn').href = waUrl;
    $('fchbRef').innerHTML = 'Booking reference <strong></strong>';
    $('fchbRef').querySelector('strong').textContent = ref;
    $('fchbRef').appendChild(document.createTextNode(' \u00B7 held for 24 hours while we confirm'));

    track('booking_enquiry_submit', { room: d.room, reference: ref, stayType: payload.stay_type });

    // Opens the WhatsApp message straight away. Popup blockers may stop it,
    // and the success screen's WhatsApp button covers that case.
    try { window.open(waUrl, '_blank'); } catch (popupErr) {
      console.warn('Popup blocked by browser, guest can click WhatsApp button:', popupErr);
    }

    setTimeout(function () {
      modal.classList.add('is-done');
      modal.scrollTop = 0;
      submitBtn.disabled = false;
      submitLabel.textContent = 'Send request';
    }, 450);
  }

  $('fchbDone').addEventListener('click', function () {
    close();
    setTimeout(resetForm, 400);
  });

  function resetForm() {
    form.reset();
    phoneEl.value = PHONE_PREFIX;
    state = { mode: 'hotel', room: null, location: null, adults: 2, children: 0 };
    attempted = false;
    applyMode('hotel');
    roomBtns.forEach(function (b) { b.setAttribute('aria-checked', 'false'); });
    clearLocation();
    clearChips();
    $('fchb-adults-val').textContent = '2';
    $('fchb-children-val').textContent = '0';
    reqAdd.setAttribute('aria-expanded', 'false');
    reqAdd.textContent = '+ Add a special request';
    reqWrap.hidden = true;
    document.querySelectorAll('.rsv-err').forEach(function (e) { e.classList.remove('show'); });
    document.querySelectorAll('.rsv-field input, .rsv-field textarea').forEach(function (i) {
      i.classList.remove('err');
      i.removeAttribute('aria-invalid');
    });
    ciEl.min = toIso(todayLocal());
    coEl.min = toIso(addDays(todayLocal(), 1));
    modal.classList.remove('is-done');
    clearError();
    updateNights();
    updateSummary();
  }

  // Start with the phone prefix in place and the summary filled in.
  phoneEl.value = PHONE_PREFIX;
  updateSummary();

  // ── EXPOSE GLOBAL ─────────────────────────────────────────
  window.FCHBooking = { open: open, close: close };
})();
