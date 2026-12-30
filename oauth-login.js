/* Fuel Coach — accesso alla pagina OAuth dell'MCP: il modulo di accesso usa
   /api/login (cookie di sessione), poi ricarica la pagina di autorizzazione;
   il comando staff esce e torna al modulo atleta. Nessun token viene scritto
   nella pagina né nei log. */
(function () {
  'use strict';

  function byId(id) { return document.getElementById(id); }

  function showError(text) {
    var el = byId('oauthError');
    if (el) el.textContent = String(text || 'Accesso non riuscito');
  }

  function login(event) {
    event.preventDefault();
    var userField = byId('oauthUser');
    var passField = byId('oauthPass');
    var otpField = byId('oauthOtp');
    var button = byId('oauthSubmit');
    var user = userField ? String(userField.value || '').trim() : '';
    var pass = passField ? String(passField.value || '') : '';
    var otp = otpField ? String(otpField.value || '').trim() : '';
    if (!user || !pass) { showError('Inserisci nome utente e password'); return; }
    showError('');
    if (button) { button.disabled = true; button.textContent = 'Accesso in corso…'; }
    fetch('/api/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      body: JSON.stringify({ user: user, pass: pass, otp: otp })
    }).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (data) {
        if (!response.ok) {
          var error = new Error((data && data.error) || 'Accesso non riuscito');
          if (data && data.mfaRequired) error.mfaRequired = true;
          throw error;
        }
        return data || {};
      });
    }).then(function (data) {
      try { if (data.token) sessionStorage.setItem('fuelcoach.token', data.token); } catch (e) { /* nulla */ }
      window.location.reload();
    }).catch(function (error) {
      if (error && error.mfaRequired) {
        var mfa = byId('oauthMfa');
        if (mfa) mfa.open = true;
        var otp = byId('oauthOtp');
        if (otp) otp.focus();
      }
      showError((error && error.message) || 'Accesso non riuscito');
      if (button) { button.disabled = false; button.textContent = 'Accedi'; }
    });
  }

  function switchAccount() {
    var button = byId('oauthSwitch');
    if (button) { button.disabled = true; button.textContent = 'Esco…'; }
    showError('');
    fetch('/api/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'fuel-coach' }
    }).then(function () {
      window.location.reload();
    }).catch(function () {
      if (button) { button.disabled = false; button.textContent = 'Esci e accedi come atleta'; }
      showError('Non riesco a uscire: riprova');
    });
  }

  function attach() {
    var form = byId('oauthLoginForm');
    if (form) form.addEventListener('submit', login);
    var sw = byId('oauthSwitch');
    if (sw) sw.addEventListener('click', switchAccount);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', attach);
  else attach();
})();
