/* Fuel Coach — governo dell'app: account staff, prova di ripristino, dati
   personali dell'atleta e promemoria di adesione. Si appoggia a window.FC. */
(function () {
  'use strict';
  var FC = window.FC;
  if (!FC) return;
  var esc = FC.util.esc;
  var api = FC.util.api;
  var role = FC.getRole;
  var me = FC.getMe;
  var state = FC.getState;

  var DATA = (window.FCDrillData = { staff: null, drill: null, created: null, error: '', busy: false });
  var host = function (id) { return document.getElementById(id); };

  function when(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); }
    catch (e) { return String(ts); }
  }

  function badge(ok, text) {
    return '<span class="badge ' + (ok ? 'ok' : 'bad') + '">' + esc(text) + '</span>';
  }

  /* ---------------- account staff ---------------- */
  function staffHostHtml() {
    var d = DATA.staff;
    if (!d) return '<div class="empty">Caricamento…</div>';
    var rows = (d.staff || []).map(function (s) {
      return '<tr><td><b>' + esc(s.name) + '</b><div class="hint">' + esc(s.user) + '</div></td>' +
        '<td>' + (s.role === 'admin' ? badge(true, 'amministratore') : '<span class="badge">coach</span>') + '</td>' +
        '<td>' + (s.disabled ? badge(false, 'disattivato') : badge(true, 'attivo')) + '</td>' +
        '<td>' + esc(when(s.lastLoginAt)) + '</td>' +
        '<td style="white-space:nowrap">' +
          '<button class="btn sm ghost" data-gov="staff-toggle" data-id="' + esc(s.id) + '" data-disabled="' + (s.disabled ? '1' : '0') + '">' + (s.disabled ? 'Riattiva' : 'Disattiva') + '</button> ' +
          '<button class="btn sm ghost" data-gov="staff-reset" data-id="' + esc(s.id) + '">Nuova password</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="5" class="empty">Nessun account personale: c’è solo l’accesso principale del coach.</td></tr>';
    var created = DATA.created
      ? '<div class="notice" style="border-color:var(--ok,#2f7d4f)"><b>Password di ' + esc(DATA.created.user) + '</b>' +
        '<p class="hint" style="margin:6px 0">Mostrala una volta sola: non è più recuperabile.</p>' +
        '<code>' + esc(DATA.created.password) + '</code></div>'
      : '';
    return created +
      '<div class="hint" style="margin-bottom:8px">' + esc(d.staff.length) + ' di ' + esc(d.max) +
      ' account personali. L’accesso principale del coach (' + esc(d.legacy.coach) + ') resta valido.</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Persona</th><th>Ruolo</th><th>Stato</th><th>Ultimo accesso</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function staffPane() {
    return '<div class="card"><div class="card-head"><h2>Accessi personali</h2>' +
        '<button class="btn sm ghost" data-gov="staff-reload">Aggiorna</button></div>' +
      '<p class="hint" style="margin:0 0 10px">Ogni persona entra con il proprio nome utente: nel registro si legge chi ha scritto o modificato. Disattivare un accesso chiude subito le sue sessioni.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Nome e cognome</span><input class="input" id="govStaffName" maxlength="80" placeholder="es. Giulia Rossi"></label>' +
        '<label class="field"><span>Nome utente</span><input class="input" id="govStaffUser" maxlength="40" placeholder="es. giulia.rossi" autocapitalize="none"></label>' +
        '<label class="field"><span>Ruolo</span><select class="input" id="govStaffRole"><option value="coach">Coach</option><option value="admin">Amministratore</option></select></label>' +
      '</div>' +
      '<button class="btn primary" data-gov="staff-create">Crea accesso</button>' +
      '<p class="err" id="govStaffErr"></p>' +
      '<div id="govStaffHost" style="margin-top:12px">' + staffHostHtml() + '</div>' +
    '</div>';
  }

  function loadStaff() {
    return api('GET', '/api/admin/staff').then(function (d) {
      DATA.staff = d;
      var node = host('govStaffHost');
      if (node) node.innerHTML = staffHostHtml();
      return d;
    }).catch(function (e) {
      DATA.staff = { staff: [], max: 10, legacy: { coach: 'coach' } };
      var node = host('govStaffHost');
      if (node) node.innerHTML = '<div class="notice">' + esc((e && (e.message || e.error)) || 'Elenco non disponibile') + '</div>';
    });
  }

  /* ---------------- prova di ripristino ---------------- */
  function drillHostHtml() {
    var d = DATA.drill;
    if (!d) return '<div class="hint">Caricamento…</div>';
    var drill = d.drill;
    if (!drill) {
      return '<p class="hint" style="margin:0 0 10px">Nessuna prova registrata: la prima parte da sola entro una settimana, oppure avviala adesso.</p>' +
        '<button class="btn sm primary" data-gov="drill-run">Esegui la prova adesso</button>';
    }
    var checks = (drill.checks || []).map(function (c) {
      return '<li style="margin:4px 0">' + (c.ok ? '✔' : '✕') + ' <b>' + esc(c.label) + '</b>' +
        (c.detail ? ' <span class="hint">— ' + esc(c.detail) + '</span>' : '') + '</li>';
    }).join('');
    var counts = drill.counts || {};
    return '<div class="row between wrap" style="gap:8px;margin-bottom:8px">' +
        '<div>' + badge(drill.ok, drill.ok ? 'copia ripristinabile' : 'da controllare') +
        ' <span class="hint">' + esc(when(drill.at)) + ' · ' + esc(drill.source || '') + '</span></div>' +
        '<button class="btn sm ghost" data-gov="drill-run">Ripeti la prova</button></div>' +
      '<p class="hint" style="margin:0 0 8px">' + esc(counts.athletes || 0) + ' atleti, ' + esc(counts.foods || 0) + ' alimenti, ' +
      esc(counts.activities || 0) + ' attività, ultima registrazione ' + esc(drill.latestDay || '—') + '. Tempo di apertura ' + esc(drill.ms || 0) + ' ms.</p>' +
      '<ul style="margin:0;padding-left:16px">' + checks + '</ul>' +
      (d.failedAt ? '<p class="hint" style="margin-top:8px">Ultimo tentativo automatico non riuscito: ' + esc(d.failedAt.message) + ' (' + esc(when(d.failedAt.at)) + ')</p>' : '');
  }

  function drillCard() {
    if (role() !== 'admin') return '';
    return '<div class="card" style="margin-top:12px"><div class="card-head"><h2>Prova di ripristino</h2></div>' +
      '<p class="hint" style="margin:0 0 10px">Apre l’ultima copia e verifica che si carichi davvero: un backup mai provato è una promessa, non una garanzia.</p>' +
      '<div id="govDrillHost">' + drillHostHtml() + '</div></div>';
  }

  function loadDrill() {
    if (role() !== 'admin') return Promise.resolve(null);
    return api('GET', '/api/admin/restore-drill').then(function (d) {
      DATA.drill = d;
      var node = host('govDrillHost');
      if (node) node.innerHTML = drillHostHtml();
      return d;
    }).catch(function (e) {
      var node = host('govDrillHost');
      if (node) node.innerHTML = '<div class="notice">' + esc((e && (e.message || e.error)) || 'Stato non disponibile') + '</div>';
    });
  }

  /* ---------------- promemoria nelle impostazioni ---------------- */
  function remindersFields(settings) {
    var r = (settings && settings.reminders) || { enabled: true, checkinHour: 20, weeklyWeight: true };
    return '<div class="card" style="margin-top:12px"><div class="card-head"><h2>Promemoria di adesione</h2></div>' +
      '<label class="field row" style="gap:8px;align-items:center"><input type="checkbox" id="setReminderEnabled"' + (r.enabled ? ' checked' : '') + '><span style="margin:0">Invia i promemoria (app, email, Telegram)</span></label>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Ora del check-in</span><input class="input" id="setReminderHour" type="number" min="6" max="23" value="' + esc(r.checkinHour) + '"></label>' +
        '<label class="field row" style="gap:8px;align-items:center"><input type="checkbox" id="setReminderWeight"' + (r.weeklyWeight ? ' checked' : '') + '><span style="margin:0">Peso il lunedì mattina</span></label>' +
      '</div>' +
      '<p class="hint" style="margin:0">Nessun promemoria a chi non registra da più di tre settimane: lì serve un messaggio del coach.</p></div>';
  }

  /* ---------------- dati personali dell'atleta ---------------- */
  function consentOf(a) {
    var rows = Array.isArray(a && a.consents) ? a.consents : [];
    var last = rows[rows.length - 1];
    if (!last) return { granted: null, at: null, version: '' };
    return { granted: !!last.granted, at: last.at, version: last.version || '' };
  }

  function athleteData(a) {
    if (!a || role() !== 'atleta') return '';
    var consent = consentOf(a);
    var label = consent.granted === null ? 'non ancora registrato'
      : consent.granted ? 'concesso il ' + when(consent.at) : 'revocato il ' + when(consent.at);
    return '<div class="card"><div class="card-head"><h2>I tuoi dati</h2></div>' +
      '<dl class="kv"><dt>Consenso dati sanitari</dt><dd>' + esc(label) + '</dd></dl>' +
      '<p class="hint" style="margin:8px 0">Peso, misurazioni e note di salute sono dati particolari: restano tuoi. Puoi scaricarli o chiedere che vengano eliminati.</p>' +
      '<div class="row wrap" style="gap:8px;margin-bottom:10px">' +
        '<a class="btn" href="/api/me/export" download>Scarica i miei dati</a>' +
        (consent.granted === false
          ? '<button class="btn" data-gov="consent-grant">Ripristina il consenso</button>'
          : '<button class="btn ghost" data-gov="consent-revoke">Revoca il consenso</button>') +
      '</div>' +
      '<details><summary class="hint">Eliminare i miei dati</summary>' +
        '<p class="hint" style="margin:8px 0">L’operazione rimuove check-in, diario, attività, misurazioni e messaggi. Non si può annullare.</p>' +
        '<div class="grid g2">' +
          '<label class="field"><span>La tua password</span><input class="input" id="govDeletePass" type="password" autocomplete="current-password"></label>' +
          '<label class="field"><span>Scrivi ELIMINA</span><input class="input" id="govDeleteConfirm" placeholder="ELIMINA" autocapitalize="characters"></label>' +
        '</div>' +
        '<button class="btn danger" data-gov="delete-self">Elimina i miei dati</button>' +
      '</details></div>';
  }

  /* ---------------- azioni ---------------- */
  function notice(message, bad) {
    if (FC.util.toast) FC.util.toast(message, !!bad);
  }

  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-gov]');
    if (!el) return;
    var action = el.getAttribute('data-gov');
    event.preventDefault();

    if (action === 'staff-reload') { loadStaff(); return; }

    if (action === 'staff-create') {
      var err = host('govStaffErr');
      if (err) err.textContent = '';
      api('POST', '/api/admin/staff', {
        name: (host('govStaffName') || {}).value || '',
        user: (host('govStaffUser') || {}).value || '',
        role: (host('govStaffRole') || {}).value || 'coach'
      }).then(function (res) {
        DATA.staff = { staff: res.staffList || [], max: (DATA.staff && DATA.staff.max) || 10, legacy: (DATA.staff && DATA.staff.legacy) || { coach: 'coach' } };
        DATA.created = res.password ? { user: res.staff.user, password: res.password } : null;
        var box = host('govStaffHost');
        if (box) box.innerHTML = staffHostHtml();
        if (err) err.textContent = '';
        notice('Accesso creato');
      }).catch(function (e) {
        var message = (e && (e.message || e.error)) || 'Non riuscito';
        if (err) err.textContent = message;
        notice(message, true);
      });
      return;
    }

    if (action === 'staff-toggle' || action === 'staff-reset') {
      var payload = { id: el.getAttribute('data-id') };
      if (action === 'staff-toggle') payload.disabled = el.getAttribute('data-disabled') !== '1';
      else payload.resetPassword = true;
      api('POST', '/api/admin/staff/update', payload).then(function (res) {
        DATA.staff = { staff: res.staffList || [], max: (DATA.staff && DATA.staff.max) || 10, legacy: (DATA.staff && DATA.staff.legacy) || { coach: 'coach' } };
        DATA.created = res.password ? { user: res.staff.user, password: res.password } : null;
        var box = host('govStaffHost');
        if (box) box.innerHTML = staffHostHtml();
        notice('Aggiornato');
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'drill-run') {
      el.disabled = true;
      api('POST', '/api/admin/restore-drill', {}).then(function (res) {
        DATA.drill = { drill: res.drill, available: true, maxAgeHours: 40 };
        var node = host('govDrillHost');
        if (node) node.innerHTML = drillHostHtml();
        notice(res.ok ? 'Copia ripristinabile' : 'Prova completata: ci sono controlli da guardare', !res.ok);
      }).catch(function (e) {
        notice((e && (e.message || e.error)) || 'Prova non riuscita', true);
      }).then(function () { el.disabled = false; });
      return;
    }

    if (action === 'consent-grant' || action === 'consent-revoke') {
      api('POST', '/api/me/consent', { granted: action === 'consent-grant' }).then(function () {
        notice(action === 'consent-grant' ? 'Consenso registrato' : 'Consenso revocato');
        if (FC.util.render) FC.util.render();
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'delete-self') {
      var pass = (host('govDeletePass') || {}).value || '';
      var word = ((host('govDeleteConfirm') || {}).value || '').trim().toUpperCase();
      if (word !== 'ELIMINA') { notice('Scrivi ELIMINA per confermare', true); return; }
      if (!pass) { notice('Serve la tua password', true); return; }
      el.disabled = true;
      api('POST', '/api/me/delete', { confirm: 'ELIMINA', password: pass }).then(function () {
        notice('Dati eliminati');
        setTimeout(function () { window.location.href = '/'; }, 800);
      }).catch(function (e) {
        el.disabled = false;
        notice((e && (e.message || e.error)) || 'Non riuscito', true);
      });
    }
  });

  window.FCGovernance = {
    staffPane: staffPane,
    loadStaff: loadStaff,
    drillCard: drillCard,
    loadDrill: loadDrill,
    remindersFields: remindersFields,
    athleteData: athleteData,
    data: DATA
  };
})();
