/* Reservations and manual bookings for the staff dashboard (Stage 4).
   Every action goes through FCHStaff.call, which runs the staff-bookings Edge Function.
   Text from guests is written with textContent only, never as HTML. */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  var STATUS_LABEL = {
    pending: 'Pending', confirmed: 'Confirmed', checked_in: 'Checked in',
    checked_out: 'Checked out', cancelled: 'Cancelled', rejected: 'Rejected'
  };
  var SOURCE_LABEL = {
    website: 'Website', whatsapp: 'WhatsApp', phone: 'Phone', walk_in: 'Walk-in',
    airbnb: 'Airbnb', booking_com: 'Booking.com'
  };
  // Actions for each status. needsNote asks for an optional reason.
  var ACTIONS = {
    pending: [
      { to: 'confirmed', label: 'Confirm', primary: true },
      { to: 'rejected', label: 'Reject', needsNote: true },
      { to: 'cancelled', label: 'Cancel', needsNote: true }
    ],
    confirmed: [
      { to: 'checked_in', label: 'Check in', primary: true },
      { to: 'cancelled', label: 'Cancel', needsNote: true }
    ],
    checked_in: [
      { to: 'checked_out', label: 'Check out', primary: true }
    ]
  };

  var catalogue = null;
  var booted = false;
  var reqSeq = 0;

  function todayIso() {
    var d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  }
  function fmtDate(iso) {
    if (!iso) return '-';
    var d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function nights(ci, co) {
    return Math.round((Date.parse(co + 'T00:00:00') - Date.parse(ci + 'T00:00:00')) / 86400000);
  }
  function ksh(n) {
    return 'Ksh ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  // Kenyan mobile number as a WhatsApp link target (254XXXXXXXXX).
  function waDigits(phone) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.charAt(0) === '0') d = '254' + d.slice(1);
    if (d.length === 9 && /^[17]/.test(d)) d = '254' + d;
    return d;
  }
  function holdText(iso) {
    var ms = Date.parse(iso) - Date.now();
    if (!isFinite(ms)) return '';
    if (ms <= 0) return 'Hold expired';
    var h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return 'Hold ends in ' + h + 'h ' + m + 'm';
  }
  function toast(msg, bad) {
    var t = $('resToast');
    if (!t) return;
    t.textContent = msg;
    t.style.color = bad ? '#FF9C84' : '';
  }

  // ── Reservation list ───────────────────────────────────
  function loadList() {
    var seq = ++reqSeq;
    var status = $('resFilter').value;
    $('resCount').textContent = 'Loading reservations…';
    return window.FCHStaff.call('list', { status: status || undefined }).then(function (data) {
      if (seq !== reqSeq) return;
      render(data.reservations || []);
    }).catch(function (err) {
      if (seq !== reqSeq) return;
      if (err.status === 401 || err.status === 403) return; // the gate takes over
      $('resCount').textContent = 'Could not load reservations.';
      toast('Could not load reservations. Try Refresh.', true);
    });
  }

  function render(list) {
    var box = $('resList');
    box.textContent = '';
    $('resCount').textContent = plural(list.length, 'reservation', 'reservations') +
      (list.length === 300 ? ' (showing the first 300)' : '');
    if (!list.length) {
      box.appendChild(el('p', 'res-empty', 'No reservations match this filter.'));
      return;
    }
    list.forEach(function (r) { box.appendChild(card(r)); });
  }

  function card(r) {
    var g = r.guests || {};
    var room = (r.accommodation_types && r.accommodation_types.name) || '-';
    var unit = (r.reservation_units || []).map(function (ru) {
      return ru.units && ru.units.unit_code;
    }).filter(Boolean).join(', ');
    var n = nights(r.check_in, r.check_out);

    var c = el('article', 'res-card');
    c.dataset.status = r.status;

    var head = el('div', 'res-head');
    head.appendChild(el('span', 'res-ref', r.reference));
    var holdLapsed = r.status === 'pending' && !!r.hold_expires_at && Date.parse(r.hold_expires_at) <= Date.now();
    var pill = el('span', 'res-pill', holdLapsed ? 'Expired' : (STATUS_LABEL[r.status] || r.status));
    pill.dataset.s = holdLapsed ? 'expired' : r.status;
    head.appendChild(pill);
    c.appendChild(head);

    var body = el('div', 'res-body');
    body.appendChild(el('p', 'res-line', (g.full_name || 'Guest') + ' · ' + room + (unit ? ' · ' + unit : '')));
    body.appendChild(el('p', 'res-line', fmtDate(r.check_in) + ' → ' + fmtDate(r.check_out) +
      ' · ' + plural(n, 'night', 'nights') + ' · ' +
      plural(r.adults, 'adult', 'adults') + (r.children ? ', ' + plural(r.children, 'child', 'children') : '')));
    var contact = el('p', 'res-line res-contact');
    if (g.phone) {
      var tel = el('a', null, g.phone);
      tel.href = 'tel:+' + waDigits(g.phone);
      contact.appendChild(tel);
      var wa = el('a', null, 'WhatsApp');
      wa.href = 'https://wa.me/' + waDigits(g.phone);
      wa.target = '_blank';
      wa.rel = 'noopener';
      contact.appendChild(document.createTextNode('  '));
      contact.appendChild(wa);
    }
    if (g.email) contact.appendChild(document.createTextNode('  ·  ' + g.email));
    body.appendChild(contact);
    body.appendChild(el('p', 'res-line res-meta',
      (SOURCE_LABEL[r.booking_source] || r.booking_source) + ' · ' + ksh(r.estimated_total_kes) +
      (r.status === 'pending' && r.hold_expires_at ? ' · ' + holdText(r.hold_expires_at) : '')));
    if (r.special_requests) body.appendChild(el('p', 'res-line res-note', 'Guest request: ' + r.special_requests));
    if (r.internal_notes) body.appendChild(el('p', 'res-line res-note', 'Notes: ' + r.internal_notes));
    c.appendChild(body);

    var acts = holdLapsed ? [] : (ACTIONS[r.status] || []);
    if (acts.length) {
      var row = el('div', 'res-actions');
      acts.forEach(function (a) {
        var b = el('button', 'staff-btn ' + (a.primary ? 'staff-btn-primary' : 'staff-btn-ghost'), a.label);
        b.type = 'button';
        b.addEventListener('click', function () { transition(r, a, b); });
        row.appendChild(b);
      });
      c.appendChild(row);
    }
    return c;
  }

  function transition(r, action, btn) {
    var note = '';
    if (action.needsNote) {
      var answer = window.prompt(action.label + ' ' + r.reference + '. Reason (optional):', '');
      if (answer === null) return; // cancelled the prompt
      note = answer.trim();
    }
    btn.disabled = true;
    window.FCHStaff.call('transition', { reservation_id: r.id, to: action.to, note: note })
      .then(function (res) {
        toast(res.reference + ' is now ' + (STATUS_LABEL[res.status] || res.status).toLowerCase() + '.');
        return loadList();
      })
      .catch(function (err) {
        if (err.status === 401 || err.status === 403) return;
        if (err.status === 409) {
          toast('That change is no longer allowed. The list has been refreshed.', true);
          return loadList();
        }
        toast('Could not update ' + r.reference + '. Try again.', true);
        btn.disabled = false;
      });
  }

  // ── Manual booking form ────────────────────────────────
  function populateBookForm() {
    var types = (catalogue && catalogue.accommodation_types) || [];
    var sources = (catalogue && catalogue.booking_sources) || [];
    var typeSel = $('bkType');
    var srcSel = $('bkSource');
    typeSel.textContent = '';
    srcSel.textContent = '';
    types.forEach(function (t) {
      var o = el('option', null, t.name + ' (up to ' + t.max_adults + ' adults)');
      o.value = t.slug;
      typeSel.appendChild(o);
    });
    sources.forEach(function (s) {
      var o = el('option', null, SOURCE_LABEL[s.code] || s.label || s.code);
      o.value = s.code;
      srcSel.appendChild(o);
    });
    fillUnits();
    $('bkCi').min = todayIso();
    if (!$('bkCi').value) $('bkCi').value = todayIso();
    if (!$('bkCo').value) $('bkCo').value = todayIso();
  }

  function fillUnits() {
    var types = (catalogue && catalogue.accommodation_types) || [];
    var slug = $('bkType').value;
    var t = types.filter(function (x) { return x.slug === slug; })[0];
    var unitSel = $('bkUnit');
    unitSel.textContent = '';
    unitSel.appendChild(new Option('Any free unit', ''));
    ((t && t.units) || []).filter(function (u) { return u.status === 'active'; }).forEach(function (u) {
      unitSel.appendChild(new Option(u.display_name + ' (' + u.unit_code + ')', u.unit_code));
    });
  }

  function setBookError(msg) {
    var e = $('bkError');
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  function submitBooking(e) {
    e.preventDefault();
    setBookError('');
    var res = $('bkResult');
    res.hidden = true;

    var ci = $('bkCi').value, co = $('bkCo').value;
    var name = $('bkName').value.trim().replace(/\s+/g, ' ');
    var phone = $('bkPhone').value.trim();
    if (!ci || !co || nights(ci, co) < 1) return setBookError('Check-out must be at least one night after check-in.');
    if (ci < todayIso()) return setBookError('Check-in cannot be in the past.');
    if (name.split(' ')[0].length < 2) return setBookError('Enter the guest\u2019s name.');
    if (waDigits(phone).length < 12) return setBookError('Enter a valid phone number.');
    var email = $('bkEmail').value.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setBookError('Check the email address.');

    var parts = name.split(' ');
    var btn = $('bkSubmit');
    btn.disabled = true;
    btn.textContent = 'Saving\u2026';
    window.FCHStaff.call('create', {
      room_type: $('bkType').value,
      unit_code: $('bkUnit').value || undefined,
      check_in: ci,
      check_out: co,
      adults: Number($('bkAdults').value) || 1,
      children: Number($('bkChildren').value) || 0,
      first_name: parts[0],
      last_name: parts.slice(1).join(' '),
      phone: phone,
      email: email || undefined,
      source: $('bkSource').value,
      notes: $('bkNotes').value.trim() || undefined
    }).then(function (r) {
      res.textContent = 'Saved ' + r.reference + ' in ' + r.unit_code + ' for ' +
        plural(r.nights, 'night', 'nights') + ' · ' + ksh(r.total_kes) + '. Status: confirmed.';
      res.hidden = false;
      $('bookForm').reset();
      populateBookForm();
      return loadList();
    }).catch(function (err) {
      if (err.status === 401 || err.status === 403) return;
      if (err.status === 409) setBookError('No free unit of that type for those dates. Try other dates or another unit.');
      else if (err.status === 400) setBookError(err.body && err.body.detail ? err.body.detail : 'Check the booking details.');
      else setBookError('Could not save the booking. Try again.');
    }).then(function () {
      btn.disabled = false;
      btn.textContent = 'Save booking';
    });
  }

  // ── Lifecycle ──────────────────────────────────────────
  function bind() {
    if (booted) return;
    booted = true;
    $('resFilter').addEventListener('change', loadList);
    $('resRefresh').addEventListener('click', loadList);
    $('bkType').addEventListener('change', fillUnits);
    $('bkCi').addEventListener('change', function () {
      var min = $('bkCi').value;
      if (!$('bkCo').value || $('bkCo').value <= min) {
        var d = new Date(min + 'T00:00:00');
        d.setDate(d.getDate() + 1);
        $('bkCo').value = d.toISOString().slice(0, 10);
      }
      $('bkCo').min = min;
    });
    $('bookForm').addEventListener('submit', submitBooking);
    document.querySelectorAll('.staff-tab').forEach(function (tab) {
      if (tab.dataset.tab === 'reservations' || tab.dataset.tab === 'book') {
        tab.addEventListener('click', function () { if (tab.dataset.tab === 'reservations') loadList(); });
      }
    });
  }

  window.FCHReservations = {
    init: function (cat) {
      bind();
      catalogue = cat || catalogue;
      if (catalogue) populateBookForm();
      loadList();
    },
    lock: function () {
      $('resList') && ($('resList').textContent = '');
      $('resCount') && ($('resCount').textContent = '');
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
