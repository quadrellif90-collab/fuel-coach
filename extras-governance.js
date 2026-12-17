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

  /* Applicare un modello assegna la dieta dei sette giorni: il comando resta
     spento a chi non la decide (il server lo rifiuterebbe comunque). */
  function canWriteDiet() { return !!(FC.can && FC.can('plans:write')); }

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
    /* Righe che vanno a capo invece di una tabella larga: sul telefono i
       pulsanti devono restare visibili senza scorrere in orizzontale. */
    var rows = (d.staff || []).map(function (s) {
      return '<div style="display:flex;gap:10px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;padding:10px 0;border-top:1px solid var(--line)">' +
        '<div style="min-width:0;flex:1 1 200px">' +
          '<b>' + esc(s.name) + '</b> ' +
          (s.role === 'admin' ? badge(true, 'amministratore')
            : s.role === 'nutrizionista' ? '<span class="badge">nutrizionista</span>'
            : s.role === 'nutricoach' ? '<span class="badge">nutricoach</span>'
            : '<span class="badge">coach</span>') + ' ' +
          (s.disabled ? badge(false, 'disattivato') : badge(true, 'attivo')) +
          '<div class="hint">' + esc(s.user) + ' · ultimo accesso ' + esc(when(s.lastLoginAt)) + '</div>' +
        '</div>' +
        '<div class="row wrap" style="gap:6px;justify-content:flex-start;flex:1 1 100%">' +
          /* Il ruolo si cambia da qui: l'amministratore può trasformare un
             coach in nutrizionista (e viceversa) senza ricreare l'account. */
          '<select class="input" style="min-width:110px" data-gov="staff-role" data-id="' + esc(s.id) + '" aria-label="Ruolo di ' + esc(s.name) + '">' +
            [['coach', 'Coach'], ['nutrizionista', 'Nutrizionista'], ['nutricoach', 'Nutricoach'], ['admin', 'Amministratore']].map(function (pair) {
              return '<option value="' + pair[0] + '"' + (s.role === pair[0] ? ' selected' : '') + '>' + pair[1] + '</option>';
            }).join('') +
          '</select>' +
          '<button class="btn sm ghost" data-gov="staff-toggle" data-id="' + esc(s.id) + '" data-disabled="' + (s.disabled ? '1' : '0') + '">' + (s.disabled ? 'Riattiva' : 'Disattiva') + '</button>' +
          '<button class="btn sm ghost" data-gov="staff-reset" data-id="' + esc(s.id) + '">Nuova password</button>' +
          '<button class="btn sm ghost danger" data-gov="staff-remove" data-id="' + esc(s.id) + '" data-name="' + esc(s.name) + '">Elimina</button>' +
        '</div></div>';
    }).join('') || '<p class="empty" style="padding:10px 0;border-top:1px solid var(--line)">' +
      (d.legacy && d.legacy.coachActive
        ? 'Nessun account personale: c’è solo l’accesso storico del coach.'
        : 'Nessun account personale: crea il primo accesso qui sopra.') + '</p>';
    var created = DATA.created
      ? '<div class="notice" style="background:var(--ok-soft);border-color:var(--ok)"><b style="color:var(--ok)">Password di ' + esc(DATA.created.user) + '</b>' +
        '<p class="hint" style="margin:6px 0">Mostrala una volta sola: non è più recuperabile.</p>' +
        '<code style="color:var(--ok);font-weight:700;font-size:14px">' + esc(DATA.created.password) + '</code></div>'
      : '';
    /* L'accesso storico si nomina solo finché esiste: dopo averlo eliminato,
       dire «resta valido» sarebbe falso. */
    var legacyNote = d.legacy && d.legacy.coachActive
      ? ' L’accesso storico del coach (' + esc(d.legacy.coach) + ') resta valido.'
      : ' Sono gli unici accessi dello staff: se ne serve un altro, crealo qui.';
    return created +
      '<div class="hint" style="margin-bottom:8px">' + esc(d.staff.length) + ' di ' + esc(d.max) +
      ' account personali.' + legacyNote + '</div>' +
      '<div>' + rows + '</div>';
  }

  function staffPane() {
    return '<div class="card"><div class="card-head"><h2>Accessi personali</h2>' +
        '<button class="btn sm ghost" data-gov="staff-reload">Aggiorna</button></div>' +
      '<p class="hint" style="margin:0 0 10px">Ogni persona entra con il proprio nome utente: nel registro si legge chi ha scritto o modificato. Disattivare un accesso chiude subito le sue sessioni.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Nome e cognome</span><input class="input" id="govStaffName" maxlength="80" placeholder="es. Giulia Rossi"></label>' +
        '<label class="field"><span>Nome utente</span><input class="input" id="govStaffUser" maxlength="40" placeholder="es. giulia.rossi" autocapitalize="none"></label>' +
        '<label class="field"><span>Ruolo</span><select class="input" id="govStaffRole"><option value="coach">Coach</option><option value="nutrizionista">Nutrizionista</option><option value="nutricoach">Nutricoach</option><option value="admin">Amministratore</option></select></label>' +
      '</div>' +
      '<button class="btn primary" data-gov="staff-create">Crea accesso</button>' +
      '<p class="err" id="govStaffErr"></p>' +
      '<div id="govStaffHost" style="margin-top:12px">' + staffHostHtml() + '</div>' +
    '</div>' + aiConnectionsCard();
  }

  /* L'amministratore vede **se** ognuno ha collegato il proprio assistente:
     niente chiavi, niente modello, niente indirizzo. Quello è della persona. */
  var aiCache = { rows: null, failedAt: 0, error: '' };

  function aiRowsHtml() {
    var rows = Array.isArray(aiCache.rows) ? aiCache.rows : [];
    if (!rows.length) return '<div class="hint">Nessuna persona.</div>';
    return rows.map(function (row) {
      return '<div class="list-row"><div class="grow"><b>' + esc(row.name) + '</b>' +
        '<div class="hint" style="margin:0">' + esc(row.role) +
          (row.connected && row.provider ? ' · ' + esc(row.provider) : '') + '</div></div>' +
        (row.connected
          ? '<span class="badge ok">collegato' + (row.since ? ' · ' + esc(when(row.since)) : '') + '</span>'
          : '<span class="badge">non collegato</span>') +
        '</div>';
    }).join('');
  }

  function aiConnectionsCard() {
    if (!aiCache.rows && (!aiCache.failedAt || Date.now() - aiCache.failedAt >= 30000)) {
      api('GET', '/api/admin/ai-connections').then(function (res) {
        aiCache.rows = (res && res.rows) || aiCache.rows || null;
        aiCache.failedAt = 0;
        aiCache.error = '';
        var node = host('govAiHost');
        if (node) node.innerHTML = aiRowsHtml();
      }).catch(function (e) {
        aiCache.failedAt = Date.now();
        aiCache.error = (e && (e.message || e.error)) || 'Lettura non riuscita';
        var node = host('govAiHost');
        if (node) node.innerHTML = '<div class="hint">' + esc(aiCache.error) + '</div>';
      });
    }
    return '<div class="card"><div class="card-head"><h2>Assistente AI delle persone</h2></div>' +
      '<p class="hint" style="margin:0 0 10px">Qui si vede soltanto <b>se</b> una persona ha collegato il proprio assistente, e da quando. La chiave — anche mascherata — e il modello non si vedono: sono della persona.</p>' +
      '<div id="govAiHost">' + (aiCache.rows ? aiRowsHtml() : '<div class="hint">Caricamento…</div>') + '</div></div>';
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
      /* Un controllo non bloccante che non passa è un **avviso** (⚠), non un
         errore: la copia si ripristina lo stesso. Con la ✕ su tutto, una copia
         «ripristinabile» sembrava rotta. */
      var mark = c.ok ? '✔' : (c.blocking ? '✕' : '⚠');
      return '<li style="margin:4px 0">' + mark + ' <b>' + esc(c.label) + '</b>' +
        (c.detail ? ' <span class="hint">— ' + esc(c.detail) + '</span>' : '') + '</li>';
    }).join('');
    var counts = drill.counts || {};
    var ageHours = drill.at ? Math.round((Date.now() - Number(drill.at)) / 3600000) : null;
    return '<div class="row between wrap" style="gap:8px;margin-bottom:8px">' +
        '<div>' + badge(drill.ok, drill.ok ? 'copia ripristinabile' : 'da controllare') +
        ' <span class="hint">' + esc(when(drill.at)) + ' · ' + esc(drill.source || '') + '</span></div>' +
        '<button class="btn sm ghost" data-gov="drill-run">Ripeti la prova</button></div>' +
      (ageHours != null && ageHours > 24
        ? '<p class="hint" style="margin:0 0 8px">La prova è di ' + esc(ageHours) + ' ore fa: ripetila per sapere se la copia di adesso si apre.</p>'
        : '') +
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

  /* ---------------- report e adattamento ---------------- */
  function reportHref(athleteId) {
    var month = (FC.util.today ? FC.util.today() : new Date().toISOString().slice(0, 10)).slice(0, 7);
    return '/api/athlete/report?athleteId=' + encodeURIComponent(athleteId) + '&month=' + month;
  }

  /* Le note sull'andamento: ognuna porta le evidenze PubMed collegate
     (HEALTH-04), così la decisione si ritrova accanto al motivo che l'ha
     mossa. L'atleta vede le note ma non la libreria delle evidenze. */
  function annotationRows(list, athleteId) {
    var rows = Array.isArray(list) ? list.slice(-8).reverse() : [];
    if (!rows.length) return '<p class="hint" style="margin:6px 0 0">Nessuna nota: il coach può spiegare qui cosa ha mosso la linea (taglio, gara, influenza).</p>';
    return '<ul style="margin:6px 0 0;padding-left:16px">' + rows.map(function (row) {
      var linked = '';
      if (athleteId && FC.evidence && FC.evidence.block && window.FCEvidence) {
        linked = FC.evidence.block(
          'notes',
          window.FCEvidence.targetKey('notes', athleteId, row.id),
          'Evidenze collegate a questa nota sull’andamento.',
          { details: true }
        );
      }
      return '<li style="margin:4px 0"><b>' + esc(row.date) + '</b> — ' + esc(row.text) + linked + '</li>';
    }).join('') + '</ul>';
  }

  function adaptHostHtml(data) {
    if (!data) return '<div class="hint">Calcolo…</div>';
    if (!data.available) {
      return '<div class="notice">' + esc(data.reason || 'Dati insufficienti per una stima.') + '</div>';
    }
    var sign = data.delta > 0 ? '+' : '';
    return '<div class="row between wrap" style="gap:8px">' +
        '<div><b>' + esc(data.proposedBase) + ' kcal</b> <span class="hint">stimati (ora ' + esc(data.trend.last ? data.trend.last.y : '') + ' kg, introito ' + esc(data.intake.meanKcal) + ' kcal su ' + esc(data.intake.days) + ' giorni)</span></div>' +
        '<span class="badge ' + (data.delta ? 'warn' : 'ok') + '">' + esc(sign + data.delta) + ' kcal</span></div>' +
      '<p class="hint" style="margin:6px 0">Peso: ' + esc(data.trend.slopePerWeek) + ' kg/settimana su ' + esc(data.trend.points) + ' pesate · confidenza ' + esc(data.confidence) + '.' + (data.capped ? ' Variazione limitata a 300 kcal: applicane una parte e ricontrolla tra due settimane.' : '') + '</p>' +
      '<button class="btn sm primary" data-gov="adapt-apply" data-ath="' + esc(data.athleteId || '') + '" data-base="' + esc(data.proposedBase) + '">Applica al fabbisogno</button>';
  }

  function loadAdaptation(athleteId) {
    api('GET', '/api/plan/adaptation?athleteId=' + encodeURIComponent(athleteId)).then(function (data) {
      data.athleteId = athleteId;
      var node = host('govAdaptHost');
      if (node) node.innerHTML = adaptHostHtml(data);
    }).catch(function (e) {
      var node = host('govAdaptHost');
      if (node) node.innerHTML = '<div class="hint">' + esc((e && (e.message || e.error)) || 'Stima non disponibile') + '</div>';
    });
  }

  /* Note sull'andamento: restano nella scheda Profilo, accanto ai dati
     dell'atleta. */
  function annotationsCard(a) {
    if (!a || (role() !== 'coach' && role() !== 'admin')) return '';
    return '<div class="card"><div class="card-head"><h2>Note sull’andamento</h2></div>' +
        annotationRows(a.annotations, a.id) +
        '<div class="grid g2" style="margin-top:8px">' +
          '<label class="field"><span>Data</span><input class="input" id="govAnnDate" type="date" value="' + esc(FC.util.today() || '') + '"></label>' +
          '<label class="field"><span>Nota visibile all’atleta</span><input class="input" id="govAnnText" maxlength="300" placeholder="es. inizio taglio, settimana di gara…"></label>' +
        '</div>' +
        '<button class="btn sm" data-gov="annot-save" data-ath="' + esc(a.id) + '">Aggiungi nota</button></div>';
  }

  /* Stima del fabbisogno e modelli di settimana: stanno nella scheda Piano,
     dove si lavora davvero sulla dieta, non nel profilo. Il fabbisogno lo vede
     chi nutre; i modelli li vede tutto lo staff, e applicarli è di chi nutre. */
  function planCards(a) {
    if (!a) return '';
    var who = role();
    if (who !== 'coach' && who !== 'nutrizionista' && who !== 'nutricoach' && who !== 'admin') return '';
    setTimeout(function () { loadAdaptation(a.id); loadTemplates(a.id); }, 0);
    var nutrition = canWriteDiet();
    return (nutrition ? '<div class="card"><div class="card-head"><h2>Fabbisogno dai dati reali</h2></div>' +
        '<div id="govAdaptHost"><div class="hint">Calcolo…</div></div>' +
        '<p class="hint" style="margin:8px 0 0">Stima indicativa: peso e diario dipendono da come vengono registrati. Decidi tu se e quanto applicare.</p></div>' : '') +
      '<div class="card"><div class="card-head"><h2>Modelli di settimana</h2></div>' +
        '<p class="hint" style="margin:0 0 8px">Salva la settimana di questo atleta e riapplicala a un altro senza ricostruirla.</p>' +
        '<div class="row wrap" style="gap:8px">' +
          '<input class="input grow" id="govTplName" maxlength="80" placeholder="Nome del modello (es. settimana di carico)">' +
          '<button class="btn sm" data-gov="tpl-save" data-ath="' + esc(a.id) + '">Salva la settimana</button></div>' +
        '<div id="govTplHost" style="margin-top:10px"><div class="hint">Caricamento…</div></div></div>';
  }

  function templatesHtml(rows, athleteId) {
    if (!rows || !rows.length) return '<p class="hint" style="margin:0">Nessun modello salvato.</p>';
    var writable = canWriteDiet();
    return rows.map(function (row) {
      return '<div class="list-row" data-ath="' + esc(athleteId) + '"><div class="grow"><b>' + esc(row.name) + '</b>' +
        '<div class="hint">' + esc(row.days) + ' giorni · ' + esc(when(row.createdAt)) + '</div></div>' +
        (writable
          ? '<button class="btn sm" data-gov="tpl-apply" data-id="' + esc(row.id) + '" data-ath="' + esc(athleteId) + '">Applica</button> '
          : '<span class="hint" style="margin:0">La dieta la assegna il nutrizionista</span> ') +
        '<button class="btn sm ghost danger" data-gov="tpl-delete" data-id="' + esc(row.id) + '">Elimina</button></div>';
    }).join('');
  }

  function loadTemplates(athleteId) {
    return api('GET', '/api/plan-templates').then(function (data) {
      var node = host('govTplHost');
      if (node) node.innerHTML = templatesHtml(data.templates, athleteId);
      return data.templates;
    }).catch(function (e) {
      var node = host('govTplHost');
      if (node) node.innerHTML = '<div class="hint">' + esc((e && (e.message || e.error)) || 'Modelli non disponibili') + '</div>';
      return [];
    });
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
        '<a class="btn" href="' + esc(reportHref(a.id)) + '">Report del mese (PDF)</a>' +
      '</div>' +
      '<div class="row wrap" style="gap:8px;margin-bottom:10px">' +
        /* Il consenso si concede dal riquadro «Consenso ai dati di salute»
           (una sola azione per cosa). Qui resta solo la revoca, e solo quando
           c'è qualcosa da revocare. */
        (consent.granted === true ? '<button class="btn ghost" data-gov="consent-revoke">Revoca il consenso</button>' : '<span class="hint" style="margin:0">Il consenso si concede o si revoca dal riquadro «Consenso ai dati di salute».</span>') +
      '</div>' +
      '<details style="margin-bottom:8px"><summary class="hint">Cosa vede il coach</summary>' +
        '<ul style="margin:8px 0;padding-left:16px" class="hint">' +
          '<li>piano alimentare, diario dei pasti e attività sincronizzate;</li>' +
          '<li>check-in (peso, sonno, energia, FC a riposo) e misurazioni cliniche;</li>' +
          '<li>messaggi e note che scrivi tu; note private che scrive lui restano sue.</li>' +
        '</ul></details>' +
      '<h3 style="margin:16px 0 0;font-size:15px">Note sull’andamento</h3>' +
      annotationRows(a.annotations) +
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

  /* Il ruolo si cambia da una tendina: un «change», non un click. */
  document.addEventListener('change', function (event) {
    var el = event.target;
    if (!el || !el.getAttribute || el.getAttribute('data-gov') !== 'staff-role') return;
    api('POST', '/api/admin/staff/update', { id: el.getAttribute('data-id'), role: el.value }).then(function (res) {
      DATA.staff = { staff: res.staffList || [], max: (DATA.staff && DATA.staff.max) || 10, legacy: (DATA.staff && DATA.staff.legacy) || { coach: 'coach' } };
      var box = host('govStaffHost');
      if (box) box.innerHTML = staffHostHtml();
      notice('Ruolo aggiornato: le sessioni di quella persona sono state chiuse');
    }).catch(function (e) {
      /* La tendina mostra già il ruolo nuovo: se il server rifiuta, si ridisegna
         la riga con il ruolo vero, o resterebbe scritto qualcosa che non è. */
      var box = host('govStaffHost');
      if (box) box.innerHTML = staffHostHtml();
      notice((e && (e.message || e.error)) || 'Ruolo non cambiato', true);
    });
  });

  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-gov]');
    if (!el) return;
    /* La tendina del ruolo non è un pulsante: il preventDefault del click
       impedirebbe di aprirla, e il cambio arriva dal «change» qui sopra. */
    if (el.tagName === 'SELECT') return;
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

    /* Eliminare un account staff: serve una conferma scritta, perché le sessioni
       di quella persona si chiudono subito e l'account non torna. */
    if (action === 'staff-remove') {
      var id = el.getAttribute('data-id');
      var name = el.getAttribute('data-name') || 'questa persona';
      (FC.util.confirmDialog ? FC.util.confirmDialog('Eliminare l’accesso di ' + name + '?', 'Le sue sessioni si chiudono subito e l’account non si recupera. Il registro delle sue operazioni resta.', 'Elimina', function () {
        api('POST', '/api/admin/staff/remove', { id: id }).then(function (res) {
          /* Si rilegge l'elenco dal server: la scheda ridisegnata con i dati
             vecchi continuava a dire «L'accesso storico del coach resta
             valido» dopo l'eliminazione. */
          DATA.staff = { staff: res.staffList || [], max: (DATA.staff && DATA.staff.max) || 10, legacy: (res.legacy || (DATA.staff && DATA.staff.legacy) || { coach: 'coach' }) };
          return api('GET', '/api/admin/staff').then(function (fresh) {
            if (fresh && Array.isArray(fresh.staff)) DATA.staff = fresh;
          }).catch(function () { return null; });
        }).then(function () {
          var box = host('govStaffHost');
          if (box) box.innerHTML = staffHostHtml();
          notice('Accesso eliminato');
        }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non eliminato', true); });
      }) : null);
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
        var msg = (e && (e.message || e.error)) || 'Prova non riuscita';
        var node = host('govDrillHost');
        /* Il motivo resta scritto nella card: un avviso che sparisce lascia
           solo un pulsante che sembra non fare nulla. */
        if (node) node.innerHTML = '<div class="notice">' + esc(msg) + '</div>' +
          '<button class="btn sm ghost" style="margin-top:8px" data-gov="drill-run">Riprova</button>';
        notice(msg, true);
      }).then(function () { el.disabled = false; });
      return;
    }

    if (action === 'adapt-apply') {
      var athleteId = el.getAttribute('data-ath');
      var base = Number(el.getAttribute('data-base'));
      if (!athleteId || !Number.isFinite(base)) return;
      el.disabled = true;
      api('POST', '/api/athlete/base', { athleteId: athleteId, base: base }).then(function () {
        notice('Fabbisogno aggiornato a ' + base + ' kcal');
        if (FC.util.render) FC.util.render();
      }).catch(function (e) {
        el.disabled = false;
        notice((e && (e.message || e.error)) || 'Non riuscito', true);
      });
      return;
    }

    if (action === 'tpl-save') {
      var owner = el.getAttribute('data-ath');
      api('POST', '/api/plan-templates', { athleteId: owner, name: (host('govTplName') || {}).value || '' }).then(function (res) {
        var node = host('govTplHost');
        if (node) node.innerHTML = templatesHtml(res.templates, owner);
        notice('Modello salvato');
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'tpl-apply') {
      api('POST', '/api/plan-templates/apply', { id: el.getAttribute('data-id'), athleteId: el.getAttribute('data-ath') }).then(function () {
        notice('Modello applicato alla settimana');
        if (FC.util.render) FC.util.render();
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'tpl-delete') {
      api('POST', '/api/plan-templates/delete', { id: el.getAttribute('data-id') }).then(function (res) {
        var row = el.closest('.list-row');
        var owner = row && row.getAttribute('data-ath');
        var node = host('govTplHost');
        if (node) node.innerHTML = templatesHtml(res.templates, owner || '');
        notice('Modello eliminato');
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'annot-save') {
      var athlete = el.getAttribute('data-ath');
      api('POST', '/api/annotations', {
        athleteId: athlete,
        date: (host('govAnnDate') || {}).value || '',
        text: (host('govAnnText') || {}).value || ''
      }).then(function () {
        notice('Nota salvata');
        if (FC.util.render) FC.util.render();
      }).catch(function (e) { notice((e && (e.message || e.error)) || 'Non riuscito', true); });
      return;
    }

    if (action === 'consent-grant' || action === 'consent-revoke') {
      /* Una sola rotta del consenso: quella che il server protegge con il
         consenso esplicito (art. 9). */
      api('POST', '/api/me/health-consent', { accept: action === 'consent-grant' }).then(function () {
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

  /* Errori lato client: tre per sessione, senza dati personali. */
  var reported = 0;
  function reportError(message, url) {
    if (reported >= 3 || !message) return;
    reported += 1;
    try {
      api('POST', '/api/client-error', { message: String(message).slice(0, 300), url: String(url || location.pathname).slice(0, 200) }).catch(function () {});
    } catch (e) { /* niente */ }
  }
  window.addEventListener('error', function (event) {
    reportError((event && (event.message || (event.error && event.error.message))) || 'errore', event && event.filename);
  });
  window.addEventListener('unhandledrejection', function (event) {
    var reason = event && event.reason;
    reportError((reason && reason.message) || String(reason || 'promessa rifiutata'), location.pathname);
  });

  window.FCGovernance = {
    staffPane: staffPane,
    aiConnectionsCard: aiConnectionsCard,
    planCards: planCards,
    annotationsCard: annotationsCard,
    loadAdaptation: loadAdaptation,
    loadTemplates: loadTemplates,
    reportHref: reportHref,
    loadStaff: loadStaff,
    drillCard: drillCard,
    loadDrill: loadDrill,
    remindersFields: remindersFields,
    athleteData: athleteData,
    data: DATA
  };
})();
