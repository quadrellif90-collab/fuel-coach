/* Sicurezza personale: configurazione locale dell'autenticatore, senza QR esterni. */
(function () {
  'use strict';
  var FC = window.FC, X = window.FCX;
  if (!FC || !X) return;
  var api = FC.util.api, esc = X.esc;
  function modal(html) { FC.util.openModal('<h2>Sicurezza accesso</h2>' + html + '<p id="mfaError" class="err" role="alert"></p><button class="btn" data-close>Chiudi</button>'); }
  function error(e) { var el = document.getElementById('mfaError'); if (el) el.textContent = e.message || 'Operazione non riuscita'; }
  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-mfa]'); if (!target) return;
    var action = target.getAttribute('data-mfa');
    if (action === 'open') api('GET', '/api/security/mfa').then(function (r) {
      modal('<p>Verifica in due passaggi: ' + (r.enabled ? 'attiva. Codici di recupero rimasti: ' + r.recoveryRemaining : 'non attiva') + '.</p>' +
        (r.available ? '<label class="field">Password attuale<input class="input" id="mfaPassword" type="password" autocomplete="current-password"></label>' +
        (r.enabled ? '<label class="field">Codice autenticatore o recupero<input class="input" id="mfaCode" autocomplete="one-time-code"></label><button class="btn" data-mfa="disable">Disattiva</button>' : '<button class="btn primary" data-mfa="setup">Configura autenticatore</button>') : '<p>La cifratura dei segreti deve essere configurata sul server.</p>'));
    }).catch(function (e) { modal('<p>' + esc(e.message) + '</p>'); });
    if (action === 'setup') api('POST', '/api/security/mfa/setup', { password: document.getElementById('mfaPassword').value }).then(function (r) {
      modal('<p>Aggiungi manualmente questo segreto alla tua app autenticatore. Scade fra cinque minuti.</p><code style="overflow-wrap:anywhere">' + esc(r.secret) + '</code><label class="field">Codice a sei cifre<input class="input" id="mfaCode" autocomplete="one-time-code" inputmode="numeric"></label><button class="btn primary" data-mfa="enable">Attiva</button>');
    }).catch(error);
    if (action === 'enable') api('POST', '/api/security/mfa/enable', { code: document.getElementById('mfaCode').value }).then(function (r) {
      modal('<p>Verifica attiva. Conserva questi codici in un posto sicuro: ciascuno funziona una sola volta e non verranno mostrati di nuovo.</p><pre>' + r.recoveryCodes.map(esc).join('\n') + '</pre>');
    }).catch(error);
    if (action === 'disable') api('POST', '/api/security/mfa/disable', { password: document.getElementById('mfaPassword').value, code: document.getElementById('mfaCode').value }).then(function () { modal('<p>Verifica disattivata.</p>'); }).catch(error);
  });
})();
