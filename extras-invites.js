/* Fuel Coach — inviti per gli atleti.
   Il coach genera un link monouso; l'atleta sceglie la password e il suo codice
   resta visibile al coach in Utenti, come prima. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  if (!FC || !X) return;

  var esc = X.esc;
  var api = FC.util.api;

  /* ---------------- lato coach ---------------- */

  function athleteOf(id) {
    return X.athleteById(id);
  }

  function open(athleteId) {
    var a = athleteOf(athleteId);
    if (!a) return;
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Atleta</span><h2 style="margin-top:8px">Invito per ' + esc(a.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Crea un link monouso, valido 72 ore: l’atleta sceglie la propria password. La password è personale e non sarà leggibile: in <b>Utenti</b> puoi soltanto reimpostarla.</p>' +
      (window.FCCoaching ? window.FCCoaching.inviteCheck(a) : '') +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="xInviteEmail"> Invia per email</label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="xInviteTelegram"> Invia su Telegram</label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="xInviteWhatsapp"> Invia su WhatsApp</label>' +
      '<div class="row wrap" style="gap:8px;margin-top:10px">' +
        '<button class="btn primary" data-act="x-invite-create" data-id="' + esc(a.id) + '">Genera il link</button>' +
      '</div>' +
      '<div id="xInviteResult" style="margin-top:10px"></div>' +
      '<div class="section-title">Inviti di questo atleta</div>' +
      '<div id="xInvites"><p class="hint">Caricamento…</p></div>'
    );
    loadList(a.id);
  }

  function wantedChannels() {
    var out = [];
    if ((X.byId('xInviteEmail') || {}).checked) out.push('email');
    if ((X.byId('xInviteTelegram') || {}).checked) out.push('telegram');
    if ((X.byId('xInviteWhatsapp') || {}).checked) out.push('whatsapp');
    return out;
  }

  function createInvite(athleteId) {
    var host = X.byId('xInviteResult');
    if (host) host.innerHTML = '<p class="hint">Genero il link…</p>';
    api('POST', '/api/invites', { athleteId: athleteId, channels: wantedChannels() }).then(function (r) {
      if (!host) return;
      var delivery = r.delivery || {};
      var sent = Object.keys(delivery).filter(function (c) { return delivery[c] && delivery[c].ok; });
      var failed = Object.keys(delivery).filter(function (c) { return delivery[c] && !delivery[c].ok; });
      host.innerHTML =
        '<div class="notice"><b>Link pronto</b><br>' +
        '<code style="word-break:break-all">' + esc(r.url) + '</code><br>' +
        '<span class="hint">Scade il ' + esc(X.when(r.expiresAt)) + '.</span></div>' +
        '<div class="row wrap" style="gap:8px;margin-top:8px">' +
          '<button class="btn" id="xInviteCopy" type="button">Copia il link</button>' +
          '<a class="btn ghost" href="' + esc(r.url) + '" target="_blank" rel="noopener noreferrer">Aprilo</a>' +
        '</div>' +
        (sent.length ? '<p class="hint">Inviato su ' + esc(sent.join(', ')) + '.</p>' : '') +
        (failed.length ? '<p class="hint" style="color:var(--gold)">Non inviato su ' + esc(failed.join(', ')) + ': nessun recapito o canale non configurato.</p>' : '');
      var copy = X.byId('xInviteCopy');
      if (copy) copy.addEventListener('click', function () { copyText(r.url); });
      loadList(athleteId);
    }).catch(function (error) {
      if (host) host.innerHTML = '<p class="hint" style="color:var(--danger)">' + esc((error && error.message) || 'Invito non creato') + '</p>';
    });
  }

  function loadList(athleteId) {
    api('GET', '/api/invites?athleteId=' + encodeURIComponent(athleteId)).then(function (r) {
      var host = X.byId('xInvites');
      if (!host) return;
      var list = (r && r.invites) || [];
      if (!list.length) { host.innerHTML = '<p class="hint">Nessun invito: il link non è ancora stato creato.</p>'; return; }
      host.innerHTML = list.slice(0, 12).map(function (invite) {
        var label = invite.status === 'valid'
          ? 'attivo · scade ' + X.when(invite.expiresAt)
          : invite.status === 'used' ? 'usato il ' + X.when(invite.usedAt)
            : invite.status === 'expired' ? 'scaduto' : 'revocato';
        var badge = invite.status === 'valid' ? 'ok' : (invite.status === 'used' ? 'warn' : 'bad');
        return '<div class="list-row"><div class="grow"><b><span class="badge ' + badge + '">' + esc(label) + '</span></b>' +
          '<div class="hint" style="margin:0">Creato ' + esc(X.when(invite.createdAt)) + (invite.attempts ? ' · ' + invite.attempts + ' tentativi' : '') + '</div></div>' +
          (invite.status === 'valid' ? '<button class="btn ghost sm" data-act="x-invite-revoke" data-id="' + esc(invite.id) + '" data-athlete="' + esc(athleteId) + '">Revoca</button>' : '') +
          '</div>';
      }).join('');
    }).catch(function () {
      var host = X.byId('xInvites');
      if (host) host.innerHTML = '<p class="hint">Inviti non disponibili.</p>';
    });
  }

  function revoke(inviteId, athleteId) {
    api('POST', '/api/invites/revoke', { id: inviteId }).then(function () {
      X.toast('Invito revocato');
      loadList(athleteId);
    }).catch(function (error) {
      X.toast((error && error.message) || 'Non revocato', true);
    });
  }

  function copyText(text) {
    var done = function () { X.toast('Link copiato'); };
    var fail = function () { X.toast('Copia manuale: seleziona il link', true); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
        return;
      }
    } catch (e) { /* continua con il ripiego */ }
    fallback();

    function fallback() {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); done(); } catch (e) { fail(); }
      document.body.removeChild(area);
    }
  }

  /* ---------------- lato pubblico: link di invito ---------------- */

  function inviteToken() {
    try {
      return String(new URLSearchParams(location.search).get('invito') || '').trim();
    } catch (e) { return ''; }
  }

  /* Token del link aperto: appena possibile sparisce dalla barra degli
     indirizzi, così non resta nella cronologia del browser. */
  var currentToken = '';

  function showPublic() {
    var token = inviteToken();
    if (!token) return;
    var panel = X.byId('invitePanel');
    if (!panel) return;
    /* Se l'utente ha già una sessione l'app mostra il gestionale: non
       sostituiamo nulla. */
    var loginView = document.getElementById('view-login');
    if (!loginView) return;

    currentToken = token;
    try { history.replaceState(null, '', '/'); } catch (e) { /* nulla */ }

    var lead = loginView.querySelector('.lead');
    [X.byId('loginForm'), X.byId('setupForm'), lead].forEach(function (el) {
      if (el) el.style.display = 'none';
    });
    panel.style.display = '';
    panel.innerHTML = '<p class="hint">Verifico l’invito…</p>';

    api('GET', '/api/invite/' + encodeURIComponent(token)).then(function (data) {
      renderForm(token, data || {});
    }).catch(function (error) {
      panel.innerHTML = '<div class="card"><h2>Invito non valido</h2>' +
        '<p class="hint">' + esc((error && error.message) || 'Il link è scaduto, già usato o revocato.') + '</p>' +
        '<a class="btn block" href="/">Vai al login</a></div>';
    });
  }

  function renderForm(token, data) {
    var panel = X.byId('invitePanel');
    if (!panel) return;
    var name = data.athleteName || 'atleta';
    var user = data.user || '';
    panel.innerHTML =
      '<div class="card"><h2>Crea la tua password</h2>' +
      '<p class="hint">Ciao <b>' + esc(name) + '</b>. Scegli la password con cui entrerai in Fuel Coach.' +
      (user ? ' Il tuo nome utente è <b>' + esc(user) + '</b>.' : '') +
      ' L’invito scade il ' + esc(X.when(data.expiresAt)) + '.</p>' +
      '<label class="field"><span>Password (almeno 8 caratteri)</span>' +
      '<input class="input" id="invitePass1" type="password" autocomplete="new-password"></label>' +
      '<label class="field"><span>Ripeti la password</span>' +
      '<input class="input" id="invitePass2" type="password" autocomplete="new-password"></label>' +
      '<button class="btn primary block" id="inviteSave" type="button">Salva e sono pronto</button>' +
      '<p class="err" id="inviteErr"></p></div>';
    var btn = X.byId('inviteSave');
    if (btn) btn.addEventListener('click', function () { submitPublic(token); });
  }

  function submitPublic(token) {
    token = token || currentToken;
    if (!token) return;
    var err = X.byId('inviteErr');
    var first = (X.byId('invitePass1') || {}).value || '';
    var second = (X.byId('invitePass2') || {}).value || '';
    if (err) err.textContent = '';
    if (first.length < 8) {
      if (err) err.textContent = 'La password deve avere almeno 8 caratteri.';
      return;
    }
    if (first !== second) {
      if (err) err.textContent = 'Le due password non coincidono.';
      return;
    }
    var btn = X.byId('inviteSave');
    if (btn) { btn.disabled = true; btn.textContent = 'Salvo…'; }
    api('POST', '/api/invite/' + encodeURIComponent(token), { password: first }).then(function (r) {
      var panel = X.byId('invitePanel');
      if (!panel) return;
      panel.innerHTML =
        '<div class="card"><h2>Fatto</h2>' +
        '<p class="hint">Entra con il nome utente <b>' + esc((r && r.user) || '') + '</b> e la password che hai scelto.</p>' +
        '<a class="btn primary block" href="/">Vai al login</a></div>';
    }).catch(function (error) {
      if (btn) { btn.disabled = false; btn.textContent = 'Salva e sono pronto'; }
      if (err) err.textContent = (error && error.message) || 'Non riuscito: riprova.';
    });
  }

  /* ---------------- lato pubblico: reimpostazione dell'amministratore ---------------- */

  /* Il link dal messaggio di posta porta il token nel frammento (#reset-admin=…):
     il frammento non arriva al server nei log e si toglie appena letto. */
  function resetToken() {
    try {
      var h = String(location.hash || '');
      var m = h.match(/^#reset-admin=([A-Za-z0-9_-]{20,200})$/);
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function showAdminReset(token) {
    var panel = X.byId('invitePanel');
    var loginView = document.getElementById('view-login');
    if (!panel || !loginView) return;
    try { history.replaceState(null, '', '/'); } catch (e) { /* nulla */ }
    var lead = loginView.querySelector('.lead');
    [X.byId('loginForm'), X.byId('setupForm'), lead].forEach(function (el) {
      if (el) el.style.display = 'none';
    });
    panel.style.display = '';
    panel.innerHTML =
      '<div class="card"><h2>Nuova password dell’amministratore</h2>' +
      '<p class="hint">Scegli la nuova password. Il link funziona una sola volta e scade dopo 30 minuti.</p>' +
      '<label class="field"><span>Password (almeno 10 caratteri)</span>' +
      '<input class="input" id="resetPass1" type="password" autocomplete="new-password"></label>' +
      '<label class="field"><span>Ripeti la password</span>' +
      '<input class="input" id="resetPass2" type="password" autocomplete="new-password"></label>' +
      '<button class="btn primary block" id="resetSave" type="button">Salva la nuova password</button>' +
      '<p class="err" id="resetErr"></p></div>';
    var btn = X.byId('resetSave');
    if (btn) btn.addEventListener('click', function () { submitAdminReset(token); });
  }

  function submitAdminReset(token) {
    var err = X.byId('resetErr');
    var first = (X.byId('resetPass1') || {}).value || '';
    var second = (X.byId('resetPass2') || {}).value || '';
    if (err) err.textContent = '';
    if (first.length < 10) { if (err) err.textContent = 'La password deve avere almeno 10 caratteri.'; return; }
    if (first !== second) { if (err) err.textContent = 'Le due password non coincidono.'; return; }
    var btn = X.byId('resetSave');
    if (btn) { btn.disabled = true; btn.textContent = 'Salvo…'; }
    api('POST', '/api/admin-reset', { token: token, password: first }).then(function (r) {
      var panel = X.byId('invitePanel');
      if (!panel) return;
      panel.innerHTML =
        '<div class="card"><h2>Fatto</h2>' +
        '<p class="hint">Entra come <b>' + esc((r && r.user) || 'admin') + '</b> con la nuova password.</p>' +
        '<a class="btn primary block" href="/">Vai al login</a></div>';
    }).catch(function (error) {
      if (btn) { btn.disabled = false; btn.textContent = 'Salva la nuova password'; }
      if (err) err.textContent = (error && error.message) || 'Non riuscito: riprova.';
    });
  }

  /* ---------------- eventi ---------------- */

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-act]');
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (String(name).indexOf('x-') !== 0) return;
    var handled = true;
    if (name === 'x-invite') open(el.getAttribute('data-id'));
    else if (name === 'x-invite-create') createInvite(el.getAttribute('data-id'));
    else if (name === 'x-invite-revoke') revoke(el.getAttribute('data-id'), el.getAttribute('data-athlete'));
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  /* Il pannello di invito vale solo sulla pagina di accesso. */
  function boot() {
    if (inviteToken()) showPublic();
    var reset = resetToken();
    if (reset) showAdminReset(reset);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.FCInvites = { open: open, showPublic: showPublic, boot: boot };
})();
