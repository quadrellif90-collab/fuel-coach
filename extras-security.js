/* Sicurezza personale: verifica a due fattori e passkey, configurate qui senza
   QR esterni né servizi terzi. */
(function () {
  'use strict';
  var FC = window.FC, X = window.FCX;
  if (!FC || !X) return;
  var api = FC.util.api, esc = X.esc;

  function modal(html) {
    FC.util.openModal('<h2>Sicurezza accesso</h2>' + html +
      '<p id="mfaError" class="err" role="alert"></p><button class="btn" data-close>Chiudi</button>');
  }
  function error(e) {
    var el = document.getElementById('mfaError');
    if (el) el.textContent = (e && (e.message || e.status)) || 'Operazione non riuscita';
  }

  /* base64url ⇄ ArrayBuffer: il browser parla di byte, il server di testo. */
  function toBuffer(value) {
    var text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    var padded = text + '='.repeat((4 - (text.length % 4)) % 4);
    var binary = atob(padded);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  }
  function toB64u(buffer) {
    var bytes = new Uint8Array(buffer);
    var binary = '';
    for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function supported() {
    return !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create);
  }

  function passkeySection(rows, available) {
    if (!available) {
      return '<h3 style="margin-top:18px">Passkey</h3>' +
        '<p class="hint">Questo browser non supporta le passkey: resta la password e la verifica a due fattori.</p>';
    }
    var list = rows.length
      ? '<ul style="padding-left:18px;margin:6px 0">' + rows.map(function (row) {
        return '<li>' + esc(row.label || 'Dispositivo') +
          (row.created ? ' · aggiunta il ' + esc(new Date(row.created).toLocaleDateString('it-IT')) : '') +
          ' <button class="btn sm ghost" data-passkey="remove" data-id="' + esc(row.id) + '">Togli</button></li>';
      }).join('') + '</ul>'
      : '<p>Nessuna passkey registrata: la password è l’unica via d’accesso.</p>';
    return '<h3 style="margin-top:18px">Passkey</h3>' + list +
      '<p class="hint">Con una passkey entri dal pulsante «Entra con l’impronta o Face ID», senza digitare la password. La password resta valida: se perdi il dispositivo, la via di recupero è quella.</p>' +
      '<label class="field">Password attuale<input class="input" id="pkPassword" type="password" autocomplete="current-password"></label>' +
      '<label class="field">Nome del dispositivo<input class="input" id="pkLabel" value="iPhone" maxlength="60"></label>' +
      '<button class="btn primary" data-passkey="add">Aggiungi una passkey</button>';
  }

  function mfaSection(r) {
    return '<p>Verifica in due passaggi: ' + (r.enabled
      ? 'attiva. Codici di recupero rimasti: ' + r.recoveryRemaining
      : 'non attiva') + '.</p>' +
      (r.available
        ? '<label class="field">Password attuale<input class="input" id="mfaPassword" type="password" autocomplete="current-password"></label>' +
          (r.enabled
            ? '<label class="field">Codice autenticatore o recupero<input class="input" id="mfaCode" autocomplete="one-time-code"></label><button class="btn" data-mfa="disable">Disattiva</button>'
            : '<button class="btn primary" data-mfa="setup">Configura autenticatore</button>')
        : '<p>La cifratura dei segreti deve essere configurata sul server.</p>');
  }

  /* `notice` è la conferma di quello che si è appena fatto (attivata,
     disattivata): sta sopra le due sezioni, che si ridisegnano con lo stato
     vero letto dal server. */
  function load(notice) {
    return Promise.all([
      api('GET', '/api/security/mfa'),
      api('GET', '/api/passkeys').catch(function () { return { credentials: [] }; })
    ]).then(function (results) {
      modal((notice || '') + mfaSection(results[0]) + passkeySection((results[1] && results[1].credentials) || [], supported()));
    });
  }

  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-mfa]');
    if (target) {
      var action = target.getAttribute('data-mfa');
      if (action === 'open') load().catch(function (e2) { modal('<p>' + esc(e2.message) + '</p>'); });
      if (action === 'setup') api('POST', '/api/security/mfa/setup', { password: document.getElementById('mfaPassword').value }).then(function (r) {
        modal('<p>Aggiungi manualmente questo segreto alla tua app autenticatore. Scade fra cinque minuti.</p><code style="overflow-wrap:anywhere">' + esc(r.secret) + '</code><label class="field">Codice a sei cifre<input class="input" id="mfaCode" autocomplete="one-time-code" inputmode="numeric"></label><button class="btn primary" data-mfa="enable">Attiva</button>');
      }).catch(error);
      if (action === 'enable') api('POST', '/api/security/mfa/enable', { code: document.getElementById('mfaCode').value }).then(function (r) {
        modal('<p>Verifica attiva. Conserva questi codici in un posto sicuro: ciascuno funziona una sola volta e non verranno mostrati di nuovo.</p><pre>' + r.recoveryCodes.map(esc).join('\n') + '</pre>');
      }).catch(error);
      if (action === 'disable') api('POST', '/api/security/mfa/disable', { password: document.getElementById('mfaPassword').value, code: document.getElementById('mfaCode').value }).then(function () { return load('<p>Verifica disattivata.</p>'); }).catch(error);
      return;
    }

    var pk = e.target.closest('[data-passkey]');
    if (!pk) return;
    var what = pk.getAttribute('data-passkey');
    var password = function () {
      var field = document.getElementById('pkPassword');
      return field ? field.value : '';
    };
    if (what === 'add') {
      if (!supported()) { error({ message: 'Questo browser non supporta le passkey' }); return; }
      api('POST', '/api/passkeys/options', { password: password() }).then(function (o) {
        return navigator.credentials.create({
          publicKey: {
            challenge: toBuffer(o.challenge),
            rp: o.rp,
            user: { id: toBuffer(o.user.id), name: o.user.name, displayName: o.user.displayName },
            pubKeyCredParams: o.pubKeyCredParams || [{ type: 'public-key', alg: -7 }],
            timeout: o.timeout || 60000,
            attestation: o.attestation || 'none',
            authenticatorSelection: o.authenticatorSelection,
            excludeCredentials: (o.excludeCredentials || []).map(function (row) {
              return { type: row.type || 'public-key', id: toBuffer(row.id) };
            })
          }
        }).then(function (credential) {
          var labelField = document.getElementById('pkLabel');
          return api('POST', '/api/passkeys/register', {
            attestationObject: toB64u(credential.response.attestationObject),
            clientDataJSON: toB64u(credential.response.clientDataJSON),
            label: (labelField && labelField.value) || 'Dispositivo'
          });
        });
      }).then(function () { return load(); })
        .catch(function (e2) {
          error(e2 && e2.name === 'NotAllowedError'
            ? { message: 'Registrazione annullata o non completata: la passkey non è stata salvata.' }
            : e2);
        });
    }
    if (what === 'remove') {
      api('POST', '/api/passkeys/remove', { id: pk.getAttribute('data-id'), password: password() })
        .then(function () { return load(); })
        .catch(error);
    }
  });
})();
