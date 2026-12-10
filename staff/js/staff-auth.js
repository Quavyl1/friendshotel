/* Staff sign-in for the dashboard (Supabase Auth, password sign-in).
   Only the publishable key is used here. The service-role key never reaches the browser.
   The session is kept in sessionStorage, so it ends when the browser tab closes.
   Data is protected by the staff-bookings Edge Function, which checks the token and the staff role.
   Hiding the page is not the security. The function is. */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://vdhovlohmdjywqfsculx.supabase.co';
  var PUBLIC_KEY = 'sb_publishable_9XC2AmM-dhZzXn85c2Ae0A_NUWHOGt_';
  var STORE = 'fch_staff_session';
  var listeners = [];
  var catalogue = null;

  function $(id) { return document.getElementById(id); }
  function read() { try { return JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) { return null; } }
  function write(s) { if (s) sessionStorage.setItem(STORE, JSON.stringify(s)); else sessionStorage.removeItem(STORE); }
  function nowSec() { return Math.floor(Date.now() / 1000); }
  function emit() { listeners.forEach(function (fn) { fn(); }); }

  function tokenRequest(grant, body) {
    return fetch(SUPABASE_URL + '/auth/v1/token?grant_type=' + grant, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': PUBLIC_KEY },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; });
    });
  }

  function toSession(j) {
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || nowSec() + (j.expires_in || 3600)
    };
  }

  // Returns a valid access token, refreshing it when it is close to expiry.
  function accessToken() {
    var s = read();
    if (!s || !s.access_token) return Promise.resolve(null);
    if (s.expires_at - 60 > nowSec()) return Promise.resolve(s.access_token);
    return tokenRequest('refresh_token', { refresh_token: s.refresh_token }).then(function (res) {
      if (!res.ok) { write(null); return null; }
      var n = toSession(res.j);
      write(n);
      return n.access_token;
    });
  }

  function signIn(email, password) {
    return tokenRequest('password', { email: email, password: password }).then(function (res) {
      if (!res.ok) {
        var e = new Error('bad_credentials');
        e.code = res.j && res.j.error_code;
        throw e;
      }
      write(toSession(res.j));
    });
  }

  function signOut() {
    write(null);
    catalogue = null;
    emit();
  }

  // Calls a staff Edge Function with the signed-in token.
  // 401 ends the session. 403 ends it only for staff-bookings, which the gate uses to spot non-staff accounts.
  function callFunction(fn, action, body) {
    return accessToken().then(function (tok) {
      if (!tok) {
        var none = new Error('signed_out');
        none.status = 401;
        throw none;
      }
      return fetch(SUPABASE_URL + '/functions/v1/' + fn, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': PUBLIC_KEY, 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify(Object.assign({ action: action }, body || {}))
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401 || (r.status === 403 && fn === 'staff-bookings')) { write(null); emit(); }
          if (!r.ok) {
            var err = new Error((j && j.error) || 'request_failed');
            err.status = r.status;
            err.body = j;
            throw err;
          }
          return j;
        });
      });
    });
  }

  function call(action, body) { return callFunction('staff-bookings', action, body); }

  // ── Gate ────────────────────────────────────────────────
  function lock(message) {
    document.body.classList.add('is-locked');
    if ($('signOutBtn')) $('signOutBtn').hidden = true;
    if ($('gatePassword')) $('gatePassword').value = '';
    if ($('gateError')) {
      $('gateError').textContent = message || '';
      $('gateError').hidden = !message;
    }
    if (window.FCHReservations && window.FCHReservations.lock) window.FCHReservations.lock();
  }

  function unlock() {
    document.body.classList.remove('is-locked');
    if ($('gateError')) $('gateError').hidden = true;
    if ($('signOutBtn')) $('signOutBtn').hidden = false;
    if (window.FCHReservations && window.FCHReservations.init) window.FCHReservations.init(catalogue);
  }

  // Confirms the session belongs to a staff member, then unlocks the page.
  function verify() {
    return call('catalogue').then(function (data) {
      catalogue = data;
      unlock();
    }).catch(function (err) {
      if (err.status === 403) {
        write(null);
        lock('This account is not set up for staff access. Ask the manager to add it.');
      } else if (err.status === 401) {
        lock('');
      } else {
        lock('We could not reach the booking system. Refresh and try again.');
      }
    });
  }

  function boot() {
    var form = $('gateForm');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = $('gateEmail').value.trim();
        var pw = $('gatePassword').value;
        var btn = $('gateSubmit');
        if (!email || !pw) {
          lock('Enter your email and password.');
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Signing in\u2026';
        signIn(email, pw).then(verify, function (err) {
          lock(err.message === 'bad_credentials'
            ? 'That email or password is not right.'
            : 'We could not sign you in. Check your connection and try again.');
        }).then(function () {
          btn.disabled = false;
          btn.textContent = 'Sign in';
        });
      });
    }
    if ($('signOutBtn')) $('signOutBtn').addEventListener('click', signOut);
    listeners.push(function () { lock('Your session ended. Please sign in again.'); });

    if (read()) verify(); else lock('');
  }

  window.FCHStaff = { call: call, callFunction: callFunction, signOut: signOut, catalogue: function () { return catalogue; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
