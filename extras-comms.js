/* Fuel Coach — pannello Comunicazioni del coach: messaggi, promemoria e recap
   programmati, con coda di consegna e registro degli errori. L'atleta trova
   qui le proprie preferenze per evento e le fasce di silenzio. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var M = window.FCComms;
  if (!FC || !X || !M) return;

  var esc = X.esc;
  var api = FC.util.api;
  var cache = { data: null, at: 0, loading: false };
  var draft = { kind: 'messaggio', schedule: 'una-tantum', channels: ['app'] };

  function load(rerender) {
    if (cache.loading || cache.error) return;
    cache.loading = true;
    api('GET', '/api/comms').then(function (data) {
      cache.error = '';
      cache.data = data;
      cache.at = Date.now();
      cache.loading = false;
      if (rerender) rerender();
    }).catch(function (error) {
      cache.loading = false;
      cache.error = (error && error.message) || 'comunicazioni non disponibili';
      if (rerender) rerender();
    });
  }

  function athleteOptions() {
    var s = X.state();
    var list = s && Array.isArray(s.athletes) ? s.athletes : [];
    return list.map(function (a) {
      return '<label class="chan-pill"><input type="checkbox" class="cmRecipient" value="' + esc(a.id) + '"> ' + esc(a.name) + '</label>';
    }).join('');
  }

  function composer(data) {
    var kinds = M.KINDS.map(function (k) {
      return '<button class="tab-mini' + (draft.kind === k.key ? ' on' : '') + '" data-cm-kind="' + k.key + '">' + esc(k.label) + '</button>';
    }).join('');
    var schedules = M.SCHEDULES.map(function (s) {
      return '<option value="' + s.key + '"' + (draft.schedule === s.key ? ' selected' : '') + '>' + esc(s.label) + '</option>';
    }).join('');
    var channels = M.CHANNELS.filter(function (c) { return c !== 'slack'; }).map(function (c) {
      return '<label class="chan-pill"><input type="checkbox" class="cmChannel" value="' + c + '"' +
        (draft.channels.indexOf(c) >= 0 || c === 'app' ? ' checked' : '') + (c === 'app' ? ' disabled' : '') + '> ' + esc(M.channelLabel(c)) + '</label>';
    }).join('');
    var placeholders = M.PLACEHOLDERS.map(function (p) {
      return '<button class="btn sm ghost" data-cm-token="' + p.key + '">{{' + p.key + '}}</button>';
    }).join('');
    var templates = (data.templates || []).map(function (t) {
      return '<option value="' + esc(t.id) + '">' + esc(t.name) + '</option>';
    }).join('');
    return '<div class="card"><div class="card-head"><h2>Nuova comunicazione</h2>' +
        '<div class="row" style="gap:4px">' + kinds + '</div></div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Oggetto (email)</span><input class="input" id="cmSubject" placeholder="Fuel Coach · promemoria"></label>' +
        '<label class="field"><span>Modello salvato</span><select class="input" id="cmTemplate"><option value="">— nessuno —</option>' + templates + '</select></label>' +
      '</div>' +
      '<label class="field" style="margin-top:8px"><span>Testo</span><textarea class="input" id="cmText" rows="5" placeholder="Ciao {{nome}}, domani {{allenamento}}. Ricorda di bere."></textarea></label>' +
      '<div class="row wrap" style="gap:6px;margin:6px 0 12px">' + placeholders + '</div>' +

      '<div class="section-title">Destinatari</div>' +
      '<label class="field"><span>Modalità</span><select class="input" id="cmMode">' +
        '<option value="tutti">Tutti i miei atleti</option>' +
        '<option value="gruppo">Un gruppo</option>' +
        '<option value="atleta">Atleti scelti</option>' +
      '</select></label>' +
      '<div id="cmGroupRow" style="display:none"><label class="field"><span>Gruppo</span><select class="input" id="cmGroup">' +
        (data.groups || []).map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.name) + ' (' + (g.ids || []).length + ')</option>'; }).join('') +
      '</select></label></div>' +
      '<div id="cmRecipientRow" class="chan-pills" style="display:none">' + athleteOptions() + '</div>' +

      '<div class="section-title">Programmazione</div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Quando</span><select class="input" id="cmSchedule">' + schedules + '</select></label>' +
        '<label class="field" id="cmOnceFields"><span>Data e ora</span><input class="input" id="cmAt" type="datetime-local"></label>' +
        '<label class="field" id="cmFreqFields" style="display:none"><span>Ricorrenza</span><select class="input" id="cmFreq">' +
          '<option value="giornaliero">Ogni giorno</option><option value="settimanale">Ogni settimana</option><option value="mensile">Ogni mese</option>' +
        '</select></label>' +
        '<label class="field" id="cmTimeFields" style="display:none"><span>Ora</span><input class="input" id="cmTime" type="time" value="09:00"></label>' +
        '<label class="field" id="cmTriggerFields" style="display:none"><span>Evento</span><select class="input" id="cmTrigger">' +
          M.TRIGGERS.map(function (t) { return '<option value="' + t.key + '">' + esc(t.label) + '</option>'; }).join('') +
        '</select></label>' +
      '</div>' +

      '<div class="section-title">Canali</div>' +
      '<div class="chan-pills">' + channels + '</div>' +
      '<p class="hint">L’app riceve sempre. Se un canale non è collegato dall’atleta, la comunicazione resta in app e lo vedi nel registro.</p>' +

      '<div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:14px">' +
        '<button class="btn" data-cm-save-template="1">Salva come modello</button>' +
        '<button class="btn primary" data-cm-send="1">Programma</button>' +
      '</div>' +
      '<div id="cmResult" class="hint"></div>' +
    '</div>';
  }

  function itemsTable(data) {
    var items = (data.items || []).slice().reverse();
    if (!items.length) return '<div class="card"><div class="card-head"><h2>Programmate</h2></div><div class="empty">Nessuna comunicazione programmata.</div></div>';
    return '<div class="card"><div class="card-head"><h2>Programmate</h2><span class="chip">' + items.length + '</span></div>' +
      items.slice(0, 20).map(function (item) {
        var when = item.schedule.kind === 'evento'
          ? 'a evento: ' + M.triggerLabel(item.schedule.trigger)
          : (item.schedule.kind === 'una-tantum'
            ? (item.schedule.date + ' ' + item.schedule.time)
            : (item.schedule.freq + ' alle ' + item.schedule.time));
        var chips = (data.queue || []).filter(function (q) { return q.itemId === item.id; });
        var sent = chips.filter(function (q) { return q.status === 'sent'; }).length;
        var failed = chips.filter(function (q) { return q.status === 'failed'; }).length;
        return '<div class="list-row"><div><b>' + esc(M.KINDS.filter(function (k) { return k.key === item.kind; }).map(function (k) { return k.label; })[0] || item.kind) +
          ' · ' + esc(when) + '</b>' +
          '<div class="hint" style="margin:0">' + esc(item.text.slice(0, 90)) + (item.text.length > 90 ? '…' : '') + '</div>' +
          '<div class="hint" style="margin:0">inviati ' + sent + (failed ? ' · falliti ' + failed : '') +
            (item.nextRunAt ? ' · prossimo ' + new Date(item.nextRunAt).toLocaleString('it-IT') : '') + '</div>' +
          '</div><div class="row" style="gap:6px">' +
            '<button class="btn sm ghost" data-cm-run="' + esc(item.id) + '">Esegui ora</button>' +
            '<button class="btn sm ghost" data-cm-pause="' + esc(item.id) + '" data-paused="' + (item.paused ? '1' : '0') + '">' + (item.paused ? 'Riprendi' : 'Sospendi') + '</button>' +
            '<button class="btn sm ghost danger" data-cm-delete="' + esc(item.id) + '">Elimina</button>' +
          '</div></div>';
      }).join('') +
    '</div>';
  }

  function athleteName(id) {
    var s = X.state();
    var found = s && (s.athletes || []).find(function (a) { return a.id === id; });
    return found ? String(found.name || id).split(' ')[0] : String(id || '');
  }

  function queueTable(data) {
    var rows = (data.queue || []).filter(function (q) { return q && q.kind !== 'recap' && q.kind !== 'recap-log' && q.status; }).slice(0, 40);
    if (!rows.length) return '';
    return '<div class="card"><div class="card-head"><h2>Consegne</h2>' +
        '<span class="hint" style="margin:0">ultime ' + rows.length + '</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Atleta</th><th>Stato</th><th>Canali</th><th>Dettaglio</th></tr></thead><tbody>' +
      rows.map(function (row) {
        var retry = row.status === 'failed'
          ? '<button class="btn sm ghost" data-cm-retry-queue="' + esc(row.id) + '">Riprova</button>'
          : '';
        return '<tr><td>' + esc(athleteName(row.athleteId)) + '</td>' +
          '<td><span class="chan-pill ' + (row.status === 'sent' ? 'on' : (row.status === 'failed' ? 'flag-high' : '')) + '">' + esc(M.statusLabel(row.status)) + '</span></td>' +
          '<td>' + esc((row.channels || []).map(M.channelLabel).join(', ')) + '</td>' +
          '<td>' + esc(row.error ? row.error.slice(0, 90) : (row.sentAt ? new Date(row.sentAt).toLocaleString('it-IT') : '—')) + ' ' + retry + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* Gli errori di invio per canale, con il quando e l'atleta: lo staff trova
     in un luogo chi non ha ricevuto, su quale canale e perché. */
  function errorsCard(data) {
    var rows = (data.log || []).slice(0, 40);
    if (!rows.length) return '';
    return '<div class="card"><div class="card-head"><h2>Errori di invio</h2>' +
        '<span class="chip flag-high">' + rows.length + '</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Quando</th><th>Atleta</th><th>Canale</th><th>Errore</th></tr></thead><tbody>' +
      rows.map(function (row) {
        return '<tr><td>' + esc(row.at ? new Date(row.at).toLocaleString('it-IT') : '—') + '</td>' +
          '<td>' + esc(athleteName(row.athleteId)) + '</td>' +
          '<td>' + esc(M.channelLabel(row.channel)) + '</td>' +
          '<td>' + esc(String(row.error || '').slice(0, 120)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  function templatesCard(data) {
    var list = (data.templates || []);
    if (!list.length) return '';
    return '<div class="card"><div class="card-head"><h2>Modelli salvati</h2><span class="chip">' + list.length + '</span></div>' +
      list.map(function (t) {
        return '<div class="list-row"><div><b>' + esc(t.name) + '</b>' +
          '<div class="hint" style="margin:0">' + esc(t.text.slice(0, 100)) + '</div></div>' +
          '<div class="row" style="gap:6px">' +
            '<button class="btn sm ghost danger" data-cm-template-del="' + esc(t.id) + '">Elimina</button>' +
          '</div></div>';
      }).join('') +
    '</div>';
  }

  function render(host) {
    if (!host) return;
    if (!cache.data) load(function () { render(host); });
    if (!cache.data) {
      host.innerHTML = '<div class="page-head"><h1>Comunicazioni</h1></div>' +
        '<div class="card"><div class="empty">' + esc(cache.error || 'Caricamento…') + (cache.error ? '<button class="btn" data-cm-retry>Riprova</button>' : '') + '</div></div>';
      return;
    }
    host.innerHTML =
      '<div class="page-head"><div><h1>Comunicazioni</h1>' +
        '<div class="sub">Messaggi, promemoria e recap programmati per uno o più atleti: passano da una coda con tentativi ripetuti e ogni consegna resta registrata.</div>' +
      '</div></div>' +
      composer(cache.data) +
      itemsTable(cache.data) +
      queueTable(cache.data) +
      errorsCard(cache.data) +
      templatesCard(cache.data);
  }

  /* ---------------- preferenze dell'atleta ---------------- */
  function prefsCard(athlete) {
    if (!athlete) return '';
    var notify = athlete.notify || { channels: ['app'], events: {}, quiet: { from: '', to: '' } };
    var events = Array.isArray(M.NOTIFY_EVENTS)
      ? M.NOTIFY_EVENTS
      : [{ key: 'calendar', label: 'Avvisi di allenamenti e gare' }, { key: 'recap', label: 'Recap periodico' }]
        .concat(M.TRIGGERS.map(function (t) { return { key: t.key, label: t.label }; }));
    return '<section class="card profile-card prefs-card"><div class="card-head"><div><h2>Preferenze di contatto</h2>' +
        '<div class="hint">canali e fasce di silenzio</div></div></div>' +
      '<div class="chan-pills">' + M.CHANNELS.filter(function (c) { return c !== 'slack'; }).map(function (c) {
        var on = (notify.channels || []).indexOf(c) >= 0;
        return '<label class="chan-pill' + (on ? ' on' : '') + '"><input type="checkbox" class="notifyChannel" value="' + c + '"' +
          (on || c === 'app' ? ' checked' : '') + (c === 'app' ? ' disabled' : '') + '> ' + esc(M.channelLabel(c)) + '</label>';
      }).join('') + '</div>' +
      '<div class="prefs-grid">' +
        '<label class="field"><span>Non disturbare dalle</span><input class="input" id="notifyQuietFrom" type="time" value="' + esc((notify.quiet && notify.quiet.from) || '') + '"></label>' +
        '<label class="field"><span>Alle</span><input class="input" id="notifyQuietTo" type="time" value="' + esc((notify.quiet && notify.quiet.to) || '') + '"></label>' +
      '</div>' +
      events.map(function (e) {
        var list = (notify.events && notify.events[e.key]) || [];
        return '<div class="prefs-event"><span>' + esc(e.label) + '</span>' +
          '<div class="chan-pills">' + M.CHANNELS.filter(function (c) { return c !== 'slack'; }).map(function (c) {
            var on = list.indexOf(c) >= 0;
            return '<label class="chan-pill' + (on ? ' on' : '') + '"><input type="checkbox" class="notifyEvent" data-event="' + e.key + '" value="' + c + '"' + (on ? ' checked' : '') + '> ' + esc(M.channelLabel(c)) + '</label>';
          }).join('') + '</div></div>';
      }).join('') +
      '<div class="profile-actions"><button class="btn primary" data-notify-save="1" data-athlete="' + esc(athlete.id) + '">Salva preferenze</button></div>' +
    '</section>';
  }

  function collectPrefs() {
    var channels = [];
    document.querySelectorAll('.notifyChannel').forEach(function (input) {
      if (input.checked) channels.push(input.value);
    });
    var events = {};
    document.querySelectorAll('.notifyEvent').forEach(function (input) {
      if (!input.checked) return;
      var key = input.getAttribute('data-event');
      events[key] = events[key] || [];
      if (events[key].indexOf(input.value) < 0) events[key].push(input.value);
    });
    return {
      channels: channels,
      events: events,
      quiet: {
        from: (X.byId('notifyQuietFrom') || {}).value || '',
        to: (X.byId('notifyQuietTo') || {}).value || ''
      }
    };
  }

  function savePrefs(element) {
    api('POST', '/api/notify-prefs', { notify: collectPrefs() }).then(function (r) {
      var a = FC.model.athleteById(element.getAttribute('data-athlete'));
      if (a) a.notify = r.notify;
      X.toast('Preferenze salvate');
      X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvate', true); });
  }

  /* ---------------- azioni ---------------- */
  function collectItem() {
    var mode = (X.byId('cmMode') || {}).value || 'tutti';
    var ids = [];
    document.querySelectorAll('.cmRecipient').forEach(function (input) { if (input.checked) ids.push(input.value); });
    var channels = [];
    document.querySelectorAll('.cmChannel').forEach(function (input) { if (input.checked) channels.push(input.value); });
    var scheduleKind = (X.byId('cmSchedule') || {}).value || 'una-tantum';
    var at = (X.byId('cmAt') || {}).value || '';
    var schedule = { kind: scheduleKind };
    if (scheduleKind === 'una-tantum') {
      schedule.date = at ? at.slice(0, 10) : X.today();
      schedule.time = at && at.length > 10 ? at.slice(11, 16) : ((X.byId('cmTime') || {}).value || '09:00');
    } else if (scheduleKind === 'ricorrente') {
      schedule.freq = (X.byId('cmFreq') || {}).value || 'giornaliero';
      schedule.time = (X.byId('cmTime') || {}).value || '09:00';
    } else {
      schedule.trigger = (X.byId('cmTrigger') || {}).value || 'diario';
    }
    return {
      kind: draft.kind,
      subject: (X.byId('cmSubject') || {}).value || '',
      text: (X.byId('cmText') || {}).value || '',
      channels: channels,
      targets: { mode: mode, ids: ids, groupId: (X.byId('cmGroup') || {}).value || '' },
      schedule: schedule
    };
  }

  function send() {
    var payload = collectItem();
    var host = X.byId('cmResult');
    api('POST', '/api/comms/items', payload).then(function (r) {
      if (host) {
        host.innerHTML = 'Programmata per <b>' + (r.recipients || []).length + '</b> atleti' +
          (r.item && r.item.nextRunAt ? ' · prossimo invio ' + new Date(r.item.nextRunAt).toLocaleString('it-IT') : ' · parte a evento');
      }
      cache.at = 0;
      load(function () { FC.util.render(); });
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Non programmata';
      X.toast((error && error.message) || 'Non programmata', true);
    });
  }

  function saveTemplate() {
    api('POST', '/api/comms/templates', {
      name: (X.byId('cmSubject') || {}).value || ('Modello ' + new Date().toLocaleDateString('it-IT')),
      kind: draft.kind,
      text: (X.byId('cmText') || {}).value || ''
    }).then(function () {
      X.toast('Modello salvato');
      cache.at = 0;
      load(function () { FC.util.render(); });
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;

    if (t.closest('[data-cm-retry]')) { cache.error = ''; load(function () { FC.util.render(); }); return; }
    var kind = t.closest('[data-cm-kind]');
    if (kind) { draft.kind = kind.getAttribute('data-cm-kind'); FC.util.render(); return; }

    var token = t.closest('[data-cm-token]');
    if (token) {
      var field = X.byId('cmText');
      if (field) {
        var text = '{{' + token.getAttribute('data-cm-token') + '}}';
        var start = field.selectionStart || field.value.length;
        field.value = field.value.slice(0, start) + text + field.value.slice(start);
        field.focus();
      }
      return;
    }

    var sendBtn = t.closest('[data-cm-send]');
    if (sendBtn) { send(); return; }
    var templateBtn = t.closest('[data-cm-save-template]');
    if (templateBtn) { saveTemplate(); return; }
    var templateDel = t.closest('[data-cm-template-del]');
    if (templateDel) {
      api('DELETE', '/api/comms/templates', { id: templateDel.getAttribute('data-cm-template-del') })
        .then(function () { cache.at = 0; load(function () { FC.util.render(); }); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }
    var run = t.closest('[data-cm-run]');
    if (run) {
      api('POST', '/api/comms/run', { id: run.getAttribute('data-cm-run') }).then(function (r) {
        X.toast('Esecuzione: ' + (r.report.sent || 0) + ' inviate, ' + (r.report.failed || 0) + ' fallite');
        cache.at = 0;
        load(function () { FC.util.render(); });
      }).catch(function (error) { X.toast((error && error.message) || 'Esecuzione non riuscita', true); });
      return;
    }
    var retryQueue = t.closest('[data-cm-retry-queue]');
    if (retryQueue) {
      api('POST', '/api/comms/queue/retry', { id: retryQueue.getAttribute('data-cm-retry-queue') }).then(function (r) {
        X.toast(r && r.entry && r.entry.status === 'sent' ? 'Inviata' : 'Rimessa in coda: si riprova tra poco');
        cache.at = 0;
        load(function () { FC.util.render(); });
      }).catch(function (error) { X.toast((error && error.message) || 'Riprova non riuscita', true); });
      return;
    }
    var pause = t.closest('[data-cm-pause]');
    if (pause) {
      var paused = pause.getAttribute('data-paused') === '1';
      api('PUT', '/api/comms/items', { id: pause.getAttribute('data-cm-pause'), paused: !paused })
        .then(function () { cache.at = 0; load(function () { FC.util.render(); }); })
        .catch(function (error) { X.toast((error && error.message) || 'Non aggiornata', true); });
      return;
    }
    var del = t.closest('[data-cm-delete]');
    if (del) {
      api('DELETE', '/api/comms/items', { id: del.getAttribute('data-cm-delete') })
        .then(function () { cache.at = 0; load(function () { FC.util.render(); }); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
      return;
    }
    var notifySave = t.closest('[data-notify-save]');
    if (notifySave) { savePrefs(notifySave); return; }
  });

  document.addEventListener('change', function (event) {
    var t = event.target;
    if (!t || !t.id) return;
    if (t.id === 'cmMode') {
      var groupRow = X.byId('cmGroupRow');
      var recipientRow = X.byId('cmRecipientRow');
      if (groupRow) groupRow.style.display = t.value === 'gruppo' ? '' : 'none';
      if (recipientRow) recipientRow.style.display = t.value === 'atleta' ? '' : 'none';
      return;
    }
    if (t.id === 'cmSchedule') {
      draft.schedule = t.value;
      var onceFields = X.byId('cmOnceFields');
      var freqFields = X.byId('cmFreqFields');
      var timeFields = X.byId('cmTimeFields');
      var triggerFields = X.byId('cmTriggerFields');
      if (onceFields) onceFields.style.display = t.value === 'una-tantum' ? '' : 'none';
      if (freqFields) freqFields.style.display = t.value === 'ricorrente' ? '' : 'none';
      if (timeFields) timeFields.style.display = t.value === 'una-tantum' ? 'none' : 'none';
      if (triggerFields) triggerFields.style.display = t.value === 'evento' ? '' : 'none';
      return;
    }
    if (t.id === 'cmTemplate') {
      var found = ((cache.data && cache.data.templates) || []).find(function (x) { return x.id === t.value; });
      if (found) {
        var text = X.byId('cmText');
        var subject = X.byId('cmSubject');
        if (text) text.value = found.text;
        if (subject) subject.value = found.subject || found.name;
      }
    }
  });

  window.FCCommsView = {
    render: render,
    prefsCard: prefsCard,
    refresh: function () { cache.at = 0; }
  };
})();
