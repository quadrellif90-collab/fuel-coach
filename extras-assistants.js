/* Fuel Coach — accessi per assistenti esterni.
   L'atleta crea un token con scope limitati, lo revoca e conferma o rifiuta
   le modifiche chieste al diario, alle ricette, al piano, al piano gara e al
   calendario: senza conferma l'assistente non scrive niente. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  if (!FC || !X) return;

  var esc = X.esc;
  var api = FC.util.api;
  var cache = { athleteId: '', data: null, at: 0, loading: false, error: '' };
  /* Il filtro delle ultime chiamate MCP per esito, per accesso: vive solo in
     memoria, si azzera ricaricando l'app e non tocca l'archivio. */
  var callFilters = {};

  function isAthlete() { return !!(FC.getRole && FC.getRole() === 'atleta'); }

  function load(athleteId, rerender) {
    if (!isAthlete() || !athleteId || cache.loading) return;
    if (cache.athleteId === athleteId && (cache.data || cache.error) && Date.now() - cache.at < 30000) return;
    if (cache.athleteId !== athleteId) cache.data = null;
    cache.athleteId = athleteId;
    cache.error = '';
    cache.loading = true;
    api('GET', '/api/assistant/access').then(function (data) {
      cache.data = data;
      cache.at = Date.now();
      cache.loading = false;
      if (rerender) rerender();
    }).catch(function (error) {
      cache.loading = false;
      cache.error = (error && error.message) || 'accessi non disponibili';
      cache.at = Date.now();
      if (rerender) rerender();
    });
  }

  function num1(value) {
    var n = Number(value);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
  }

  function loadLabel(key) {
    return FC.LOADS && FC.LOADS[key] ? FC.LOADS[key].label : String(key || '');
  }

  function dayLabel(index) {
    return FC.DAYS_FULL && FC.DAYS_FULL[Number(index)] ? FC.DAYS_FULL[Number(index)] : 'Giorno ' + (Number(index) + 1);
  }

  /* Il carico di oggi per quel giorno: la stessa regola della conferma
     (carico esplicito, altrimenti quello dello schema, altrimenti riposo). */
  function currentLoadOf(a, index) {
    var valid = FC.LOADS || {};
    var explicit = a && Array.isArray(a.dayLoad) ? a.dayLoad[index] : '';
    if (explicit && valid[explicit]) return explicit;
    var week = a && Array.isArray(a.week) ? a.week : [];
    var schemes = (X.state() || {}).schemes || [];
    var scheme = schemes.filter(function (s) { return s && s.id === week[index]; })[0];
    if (scheme && valid[scheme.load]) return scheme.load;
    return 'riposo';
  }

  function previewOfRequest(a, request) {
    var preview = request && request.preview && typeof request.preview === 'object' ? request.preview : null;
    if (preview) return preview;
    var p = (request && request.payload) || {};
    if (request.kind === 'diary') {
      return {
        kind: 'diary', date: p.date, meal: p.meal, foodName: p.foodName,
        grams: p.grams, kcal: p.kcal, p: p.p, c: p.c, fat: p.fat
      };
    }
    if (request.kind === 'recipe') {
      return { kind: 'recipe', name: p.name, meal: p.meal, ingredients: p.ingredients || [] };
    }
    if (request.kind === 'plan') {
      return {
        kind: 'plan', index: Number(p.index), day: dayLabel(p.index),
        from: currentLoadOf(a, Number(p.index)), to: p.load
      };
    }
    if (request.kind === 'race') {
      var plan = p.plan && typeof p.plan === 'object' ? p.plan : {};
      return {
        kind: 'race', raceId: p.raceId, title: plan.title, date: plan.date, start: plan.start,
        rows: Array.isArray(plan.rows) ? plan.rows : [], version: Number(p.version) || 0, changes: []
      };
    }
    if (request.kind === 'calendar') {
      return {
        kind: 'calendar', title: p.title, type: p.type, date: p.date,
        time: p.time, minutes: Number(p.minutes) || 0
      };
    }
    if (request.kind === 'calendar-done') {
      return {
        kind: 'calendar-done', eventId: p.eventId, title: p.title,
        date: p.date, time: p.time
      };
    }
    return null;
  }

  function calendarTypeLabel(key) {
    var C = window.FCCalendar;
    if (C && typeof C.typeLabel === 'function') return C.typeLabel(String(key || ''));
    return String(key || 'Evento');
  }

  function raceRowsList(rows) {
    var items = Array.isArray(rows) ? rows : [];
    if (!items.length) return '';
    return '<ul style="margin:6px 0 0;padding-left:18px">' + items.map(function (row) {
      var r = row && typeof row === 'object' ? row : {};
      return '<li>+' + num1(r.minute) + ' min · ' + esc(String(r.product || 'Rifornimento')) +
        ' · ' + num1(r.carbs) + ' g carboidrati · ' + num1(r.fluid) + ' ml' +
        (r.place ? ' · ' + esc(String(r.place)) : '') + '</li>';
    }).join('') + '</ul>';
  }

  function ingredientList(ingredients) {
    var rows = Array.isArray(ingredients) ? ingredients : [];
    if (!rows.length) return '<div class="hint">Nessun ingrediente.</div>';
    return '<ul style="margin:6px 0 0;padding-left:18px">' + rows.map(function (ing) {
      var row = ing && typeof ing === 'object' ? ing : {};
      return '<li>' + esc(String(row.name || 'Ingrediente')) + ' — ' + num1(row.grams) + ' g' +
        (Number(row.kcal) ? ' · ' + X.r0(Number(row.kcal)) + ' kcal' : '') + '</li>';
    }).join('') + '</ul>';
  }

  function requestPreview(a, request) {
    var preview = previewOfRequest(a, request) || {};
    var kind = preview.kind || request.kind;
    var head = '<div class="hint">Chiesta da ' + esc(request.requester || 'un assistente') + ' · ' + esc(X.when(request.createdAt)) + '</div>';
    if (kind === 'diary') {
      var foodName = String(preview.foodName || 'Voce');
      var grams = preview.grams == null || preview.grams === '' ? '' : ' · ' + num1(preview.grams) + ' g';
      return '<div><b>Voce nel diario</b>' + head +
        '<div style="margin-top:6px"><b>' + esc(foodName) + '</b> · ' + X.r0(Number(preview.kcal) || 0) + ' kcal' + grams + '</div>' +
        '<div class="hint" style="margin:0">Data ' + esc(String(preview.date || '')) + ' · Pasto ' + esc(String(preview.meal || '')) + '</div>' +
        '<div class="chan-pills" style="margin-top:6px">' +
          '<span class="chan-pill">P ' + num1(preview.p) + ' g</span>' +
          '<span class="chan-pill">C ' + num1(preview.c) + ' g</span>' +
          '<span class="chan-pill">G ' + num1(preview.fat) + ' g</span>' +
        '</div>' +
        '<div class="hint" style="margin:6px 0 0">Quello che entrerà nel diario alla conferma.</div></div>';
    }
    if (kind === 'recipe') {
      var ingredients = Array.isArray(preview.ingredients) ? preview.ingredients : [];
      return '<div><b>Ricetta «' + esc(String(preview.name || 'Senza nome')) + '»</b>' + head +
        '<div class="hint" style="margin:0">' + esc(String(preview.meal || 'Pasto')) + ' · ' + ingredients.length + ' ingredienti</div>' +
        ingredientList(ingredients) +
        '<div class="hint" style="margin:6px 0 0">Quello che nascerà come ricetta personale alla conferma.</div></div>';
    }
    if (kind === 'plan') {
      var day = String(preview.day || dayLabel(preview.index));
      var from = String(preview.from || 'riposo');
      var to = String(preview.to || 'riposo');
      return '<div><b>Piano · ' + esc(day) + '</b>' + head +
        '<div class="chip" style="margin-top:6px">' + esc(loadLabel(from)) + ' → ' + esc(loadLabel(to)) + '</div>' +
        '<div class="hint" style="margin:6px 0 0">Il carico di ' + esc(day) + ' cambierà solo alla conferma.</div></div>';
    }
    if (kind === 'race') {
      var raceChanges = Array.isArray(preview.changes) ? preview.changes : [];
      var raceRows = Array.isArray(preview.rows) ? preview.rows : [];
      var rowsChanged = raceChanges.some(function (c) { return c && c.field === 'rows'; });
      var changeList = raceChanges.map(function (c) {
        return '<li>' + esc(String(c.label || c.field || '')) + ': ' + esc(String(c.from || '—')) +
          ' → ' + esc(String(c.to || '—')) + '</li>';
      }).join('');
      return '<div><b>Piano gara · «' + esc(String(preview.title || 'Senza titolo')) + '»</b>' + head +
        '<div class="hint" style="margin:0">Data ' + esc(String(preview.date || '')) +
        (preview.start ? ' · partenza ' + esc(String(preview.start)) : '') +
        ' · ' + raceRows.length + ' rifornimenti</div>' +
        (changeList ? '<ul style="margin:6px 0 0;padding-left:18px">' + changeList + '</ul>' : '') +
        (rowsChanged ? raceRowsList(raceRows) : '') +
        '<div class="hint" style="margin:6px 0 0">Il piano gara cambierà solo alla conferma.</div></div>';
    }
    if (kind === 'calendar') {
      var calTitle = String(preview.title || 'Evento');
      var calType = calendarTypeLabel(preview.type);
      var calDate = String(preview.date || '');
      var calTime = String(preview.time || '');
      var calMinutes = Number(preview.minutes) || 0;
      return '<div><b>Evento in calendario · «' + esc(calTitle) + '»</b>' + head +
        '<div class="hint" style="margin:0">Data ' + esc(calDate) +
        (calTime ? ' · ora ' + esc(calTime) : '') +
        ' · ' + esc(calType) + ' · durata ' + esc(num1(calMinutes)) + ' min</div>' +
        '<div class="hint" style="margin:6px 0 0">Il calendario cambierà solo alla conferma.</div></div>';
    }
    if (kind === 'calendar-done') {
      var doneTitle = String(preview.title || 'Evento');
      var doneDate = String(preview.date || '');
      var doneTime = String(preview.time || '');
      return '<div><b>Seduta da segnare come fatta · «' + esc(doneTitle) + '»</b>' + head +
        '<div class="hint" style="margin:0">Data ' + esc(doneDate) +
        (doneTime ? ' · ora ' + esc(doneTime) : '') + '</div>' +
        '<div class="hint" style="margin:6px 0 0">Senza conferma la seduta resta da fare; alla conferma si segna solo quella data.</div></div>';
    }
    return '<div><b>Modifica in attesa</b>' + head + '</div>';
  }

  function card(a) {
    if (!isAthlete()) return '';
    load(a && a.id, function () { X.render(); });
    var data = cache.data || {};
    var pending = data.requests || [];
    var accesses = data.accesses || [];
    var error = cache.error ? '<p class="hint" style="color:var(--gold)">' + esc(cache.error) + '</p>' : '';
    var rows = pending.length ? pending.map(function (r) {
      return '<div class="list-row" data-assistant-request="' + esc(r.id) + '">' + requestPreview(a, r) +
        '<div class="row wrap" style="gap:6px;align-items:center">' +
          '<input type="checkbox" data-assistant-pick="' + esc(r.id) + '" aria-label="Scegli questa richiesta">' +
          '<button class="btn sm" data-assistant-confirm="' + esc(r.id) + '">Conferma</button>' +
          '<button class="btn sm ghost" data-assistant-reject="' + esc(r.id) + '">Rifiuta</button>' +
        '</div></div>';
    }).join('') : '<div class="empty">Nessuna modifica in attesa di conferma.</div>';
    /* Le richieste segnate si decidono una dopo l’altra con le rotte di sempre:
       ognuna entra con la sua anteprima e la sua voce nel registro; una già
       decisa o scaduta non ferma le altre e si dice il perché. */
    var batch = pending.length ? '<div class="row wrap" style="gap:6px;margin-top:8px">' +
      '<button class="btn sm" data-assistant-confirm-selected="1">Conferma scelte</button>' +
      '<button class="btn sm ghost" data-assistant-reject-selected="1">Rifiuta scelte</button>' +
    '</div>' : '';
    return '<div class="card" data-assistant-card="1"><div class="card-head"><h2>Assistenti esterni</h2>' +
      '<span class="chip' + (pending.length ? ' warn' : '') + '">' + (pending.length ? pending.length + ' da confermare' : (accesses.length ? accesses.length + ' accessi attivi' : 'nessun accesso')) + '</span></div>' +
      '<p class="hint">Un assistente collegato legge solo i dati che scegli e può chiedere di scrivere nel diario, nelle ricette, nel piano o nel piano gara: la modifica entra solo dopo la tua conferma.</p>' +
      error + rows + batch +
      '<div class="row wrap" style="gap:8px;margin-top:8px"><button class="btn primary" data-assistant-manage="1">Accessi per assistenti</button></div></div>';
  }

  function accessRow(a) {
    var catalog = (cache.data && cache.data.scopes) || [];
    var scopes = (a.scopes || []).map(function (key) {
      var row = catalog.filter(function (s) { return s.key === key; })[0];
      return row ? row.label : key;
    }).join(' · ');
    var expiry = a.expiredAt ? 'scaduto il ' + X.when(a.expiredAt)
      : (a.expiresAt ? 'scade il ' + X.when(a.expiresAt) : 'senza scadenza');
    var paused = !!Number(a.pausedAt);
    var client = [String(a.clientName || '').trim(), String(a.clientVersion || '').trim()].filter(Boolean).join(' ');
    var clientText = client ? 'Client: ' + client : 'Client: non dichiarato';
    var rateLimit = Number(a.rateLimit) || 30;
    var rateUsed = Number(a.rateUsed) || 0;
    var rateRemaining = a.rateRemaining == null ? Math.max(0, rateLimit - rateUsed) : Number(a.rateRemaining);
    var limits = (cache.data && cache.data.limits) || {};
    var dailyLimit = Number(a.dailyLimit) || Number(limits.callsPerDay) || 500;
    var dailyUsed = Number(a.dailyUsed) || 0;
    var dailyRemaining = a.dailyRemaining == null ? Math.max(0, dailyLimit - dailyUsed) : Number(a.dailyRemaining);
    var pendingLimit = Number(a.pendingLimit) || 20;
    var pendingCount = Number(a.pendingCount) || 0;
    var pendingRemaining = a.pendingRemaining == null ? Math.max(0, pendingLimit - pendingCount) : Number(a.pendingRemaining);
    var outcomes = a.outcomes || {};
    var confirmed = Number(outcomes.confirmed) || 0;
    var rejected = Number(outcomes.rejected) || 0;
    var withdrawn = Number(outcomes.withdrawn) || 0;
    var outcomePending = outcomes.pending == null ? pendingCount : Number(outcomes.pending) || 0;
    /* Le ultime chiamate MCP dell'accesso: ora, strumento ed esito, senza gli
       argomenti né i dati letti. Oltre venti restano le più recenti; il filtro
       per esito lavora su quelle e ne mostra al massimo venti. */
    var filter = callFilters[a.id] || 'tutte';
    var callsBlock = '<label class="field" style="margin:4px 0 0"><span>Filtra per esito</span>' +
      '<select class="input" data-assistant-call-filter="' + esc(a.id) + '">' +
        '<option value="tutte"' + (filter === 'tutte' ? ' selected' : '') + '>Tutte</option>' +
        '<option value="ok"' + (filter === 'ok' ? ' selected' : '') + '>Riuscite</option>' +
        '<option value="cap"' + (filter === 'cap' ? ' selected' : '') + '>Rifiutate per il tetto</option>' +
        '<option value="error"' + (filter === 'error' ? ' selected' : '') + '>In errore</option>' +
      '</select></label>' +
      '<div data-assistant-calls="' + esc(a.id) + '">' + callsHtml(a) + '</div>';
    return '<div class="list-row"><div><b>' + esc(a.label) + '</b>' +
      '<div class="hint" style="margin:0">' + esc(scopes || 'nessuno scope') + '</div>' +
      '<div class="hint" style="margin:0">' + esc(clientText) + '</div>' +
      '<div class="hint" style="margin:0">creato ' + esc(X.when(a.createdAt)) +
      (a.lastUsedAt ? ' · ultimo uso ' + esc(X.when(a.lastUsedAt)) : ' · mai usato') + '</div>' +
      '<div class="hint" style="margin:0">' + esc(expiry) + '</div>' +
      '<div class="hint" style="margin:0">Tetto chiamate MCP: ' + esc(rateUsed) + '/' + esc(rateLimit) +
      ' al minuto · restano ' + esc(rateRemaining) + '</div>' +
      '<div class="hint" style="margin:0">Tetto chiamate MCP al giorno: ' + esc(dailyUsed) + '/' + esc(dailyLimit) +
      ' · restano ' + esc(dailyRemaining) + '</div>' +
      '<div class="hint" style="margin:0">Tetto richieste in attesa: ' + esc(pendingCount) + '/' + esc(pendingLimit) +
      ' · restano ' + esc(pendingRemaining) + '</div>' +
      '<div class="hint" style="margin:0">Esiti delle richieste: ' + esc(confirmed) + ' confermate · ' +
      esc(rejected) + ' rifiutate · ' + esc(withdrawn) + ' ritirate · ' + esc(outcomePending) + ' in attesa</div>' +
      callsBlock + '</div>' +
      '<div class="row wrap" style="gap:6px">' +
        '<button class="btn sm" data-assistant-rotate="' + esc(a.id) + '">Ruota</button>' +
        (paused
          ? '<button class="btn sm" data-assistant-resume="' + esc(a.id) + '">Riattiva</button>'
          : '<button class="btn sm ghost" data-assistant-pause="' + esc(a.id) + '">Sospendi</button>') +
        '<button class="btn sm ghost danger" data-assistant-revoke="' + esc(a.id) + '">Revoca</button>' +
      '</div></div>';
  }

  /* Le ultime chiamate MCP di un accesso, filtrate per esito: il filtro
     lavora sulle ultime venti e ne mostra al massimo venti. Senza chiamate
     per l'esito scelto lo dice. */
  function callsHtml(a) {
    var calls = (Array.isArray(a.calls) ? a.calls : []).slice(-20).reverse();
    var filter = callFilters[a.id] || 'tutte';
    var shownCalls = filter === 'tutte' ? calls : calls.filter(function (call) {
      return (call && call.outcome === 'cap' ? 'cap' : (call && call.outcome === 'error' ? 'error' : 'ok')) === filter;
    });
    return '<div class="hint" style="margin:4px 0 0">Ultime chiamate MCP' +
      (shownCalls.length ? ' (' + shownCalls.length + ')' : '') + '</div>' +
      (shownCalls.length ? shownCalls.map(function (call) {
        var outcome = call.outcome === 'cap' ? 'rifiutata per il tetto'
          : (call.outcome === 'error' ? 'in errore' : 'riuscita');
        return '<div class="hint" style="margin:0">' + esc(X.when(call.at)) + ' · ' +
          esc(String(call.tool || 'strumento')) + ' · ' + esc(outcome) + '</div>';
      }).join('') : '<div class="hint" style="margin:0">' +
        (filter === 'tutte' && !calls.length ? 'Nessuna chiamata.' : 'Nessuna chiamata con questo esito.') + '</div>');
  }

  function tokenNotice(token, endpoint) {
    return '<div class="notice"><b>Copia ora il token</b><br><code style="word-break:break-all">' + esc(token) + '</code>' +
      '<br>Endpoint: <code>' + esc(location.origin + (endpoint || '/api/mcp')) + '</code>' +
      '<br>Header: <code>Authorization: Bearer &lt;token&gt;</code></div>';
  }

  function manageModal() {
    var data = cache.data;
    if (!data) {
      load((FC.getMe() || {}).athleteId || '', manageModal);
      return;
    }
    var accesses = data.accesses || [];
    var scopes = data.scopes || [];
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Assistenti</span><h2 style="margin-top:8px">Accessi per assistenti</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Ogni accesso ha solo gli scope che scegli, scade dopo la durata indicata e si può sospendere, ruotare o revocare quando vuoi. Il token completo si vede una sola volta: nell’archivio resta solo l’impronta.</p>' +
      '<div class="hint" style="margin-bottom:8px">Endpoint MCP: <code>POST ' + esc(location.origin + (data.endpoint || '/api/mcp')) + '</code> · header <code>Authorization: Bearer &lt;token&gt;</code></div>' +
      (accesses.length ? accesses.map(accessRow).join('') : '<div class="empty">Nessun accesso attivo.</div>') +
      '<div class="card" style="margin-top:12px"><div class="card-head"><h2>Nuovo accesso</h2></div>' +
        '<label class="field"><span>Nome dell’assistente o del partner</span><input class="input" id="assistantLabel" maxlength="60" placeholder="Per esempio: Claude, Partner X…" autocomplete="off"></label>' +
        '<label class="field"><span>Scadenza</span><select class="input" id="assistantExpiry">' +
          '<option value="30" selected>30 giorni</option><option value="90">90 giorni</option><option value="365">365 giorni</option>' +
        '</select></label>' +
        '<label class="field"><span>Tetto giornaliero MCP</span><select class="input" id="assistantDaily">' +
          '<option value="100">100 chiamate</option><option value="500" selected>500 chiamate</option><option value="2000">2000 chiamate</option>' +
        '</select></label>' +
        '<label class="field"><span>Tetto richieste in attesa</span><select class="input" id="assistantPending">' +
          '<option value="10">10 richieste</option><option value="20" selected>20 richieste</option><option value="50">50 richieste</option>' +
        '</select></label>' +
        '<div class="hint" style="margin:6px 0 2px">Cosa può fare</div>' +
        scopes.map(function (s) {
          return '<label class="row" style="gap:8px;align-items:center;margin:4px 0"><input type="checkbox" data-assistant-scope="' + esc(s.key) + '"><span>' + esc(s.label) + '</span></label>';
        }).join('') +
        '<label class="row" style="gap:8px;align-items:flex-start;margin:10px 0 4px"><input type="checkbox" id="assistantConsent"><span class="hint" style="margin:0">' + esc(data.consentText || '') + '</span></label>' +
        '<button class="btn primary" data-assistant-generate="1" style="margin-top:8px">Genera token</button>' +
        '<div id="assistantResult" class="hint" style="margin-top:10px"></div>' +
      '</div>',
      'Accessi per assistenti'
    );
  }

  function openManagePanel() {
    if (cache.loading) { setTimeout(openManagePanel, 60); return; }
    var id = (FC.getMe() || {}).athleteId || '';
    if (!id) return;
    cache.at = 0;
    cache.data = null;
    load(id, function () { manageModal(); });
  }

  function openAssistantCard() {
    var card = document.querySelector('[data-assistant-card]');
    if (!card) {
      openAssistantCard.tries = (openAssistantCard.tries || 0) + 1;
      if (openAssistantCard.tries <= 10) setTimeout(openAssistantCard, 60);
      return;
    }
    openAssistantCard.tries = 0;
    if (card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    try {
      card.setAttribute('tabindex', '-1');
      card.focus({ preventScroll: true });
    } catch (e) { /* niente */ }
  }

  function refresh() {
    cache.at = 0;
    var id = cache.athleteId || (FC.getMe() || {}).athleteId || '';
    cache.data = null;
    load(id, function () { X.render(); });
  }

  function generate() {
    var labelField = X.byId('assistantLabel');
    var consent = X.byId('assistantConsent');
    var label = labelField ? String(labelField.value || '').trim() : '';
    var scopes = [];
    var boxes = document.querySelectorAll('[data-assistant-scope]');
    Array.prototype.forEach.call(boxes, function (box) {
      if (box.checked) scopes.push(box.getAttribute('data-assistant-scope'));
    });
    if (!label) { X.toast('Dai un nome all’accesso', true); return; }
    if (!scopes.length) { X.toast('Scegli almeno uno scope', true); return; }
    if (!consent || !consent.checked) { X.toast('Serve il consenso esplicito', true); return; }
    var expiryField = X.byId('assistantExpiry');
    var expiresInDays = Number(expiryField ? expiryField.value : 30) || 30;
    var dailyField = X.byId('assistantDaily');
    var dailyLimit = Number(dailyField ? dailyField.value : 500) || 500;
    var pendingField = X.byId('assistantPending');
    var pendingLimit = Number(pendingField ? pendingField.value : 20) || 20;
    api('POST', '/api/assistant/access', { label: label, scopes: scopes, consent: true, expiresInDays: expiresInDays, dailyLimit: dailyLimit, pendingLimit: pendingLimit }).then(function (r) {
      var host = X.byId('assistantResult');
      if (host) host.innerHTML = tokenNotice(r.token, r.endpoint);
      cache.at = 0;
      cache.data = null;
      load(cache.athleteId, function () { X.render(); });
      X.toast('Accesso creato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non creato', true); });
  }

  function revoke(id) {
    api('POST', '/api/assistant/access/revoke', { id: id }).then(function (r) {
      X.toast('Accesso revocato');
      cache.at = 0;
      if (cache.data && r) {
        cache.data.accesses = r.accesses || [];
        cache.data.requests = r.requests || [];
      }
      if (X.byId('assistantLabel')) manageModal(); else X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Revoca non riuscita', true); });
  }

  function rotate(id) {
    api('POST', '/api/assistant/access/rotate', { id: id }).then(function (r) {
      if (cache.data && r) {
        cache.data.accesses = r.accesses || [];
        cache.data.requests = r.requests || [];
      }
      cache.at = 0;
      if (X.byId('assistantLabel')) {
        manageModal();
        var host = X.byId('assistantResult');
        if (host) host.innerHTML = tokenNotice(r.token, r.endpoint);
      }
      X.toast('Accesso ruotato');
      X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Rotazione non riuscita', true); });
  }

  function pause(id) {
    api('POST', '/api/assistant/access/pause', { id: id }).then(function (r) {
      if (cache.data && r) {
        cache.data.accesses = r.accesses || [];
        cache.data.requests = r.requests || [];
      }
      cache.at = 0;
      if (X.byId('assistantLabel')) manageModal(); else X.render();
      X.toast('Accesso sospeso');
    }).catch(function (error) { X.toast((error && error.message) || 'Sospensione non riuscita', true); });
  }

  function resume(id) {
    api('POST', '/api/assistant/access/resume', { id: id }).then(function (r) {
      if (cache.data && r) {
        cache.data.accesses = r.accesses || [];
        cache.data.requests = r.requests || [];
      }
      cache.at = 0;
      if (X.byId('assistantLabel')) manageModal(); else X.render();
      X.toast('Accesso riattivato');
    }).catch(function (error) { X.toast((error && error.message) || 'Riattivazione non riuscita', true); });
  }

  function applyResult(r) {
    var s = X.state();
    if (s && r && Array.isArray(r.recipes)) s.recipes = r.recipes;
    if (!r || !r.athleteId) return;
    var a = X.athleteById ? X.athleteById(r.athleteId) : null;
    if (!a) return;
    if (Array.isArray(r.foodLog)) a.foodLog = r.foodLog;
    if (Array.isArray(r.hydration)) a.hydration = r.hydration;
    if (Array.isArray(r.dayLoad)) a.dayLoad = r.dayLoad;
    if (Array.isArray(r.week)) a.week = r.week;
    if (Array.isArray(r.raceStrategies)) a.raceStrategies = r.raceStrategies;
    if (Array.isArray(r.events) && s.calendar) s.calendar.events = r.events;
  }

  function decide(id, action) {
    var url = action === 'confirm' ? '/api/assistant/request/confirm' : '/api/assistant/request/reject';
    api('POST', url, { id: id }).then(function (r) {
      if (action === 'confirm') { applyResult(r); X.toast('Modifica confermata'); }
      else X.toast('Richiesta rifiutata');
      if (cache.data && r && r.request) {
        cache.data.requests = (cache.data.requests || []).filter(function (row) { return row.id !== r.request.id; });
      }
      cache.at = 0;
      X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Non riuscito', true); });
  }

  /* Le richieste segnate si decidono una dopo l’altra: ognuna passa dalla
     rotta di sempre, con la sua anteprima e la sua voce nel registro. Una
     già decisa o scaduta non ferma le altre e il tocco dice il perché. */
  function toastSelected(action, done, failed) {
    var ok = action === 'confirm'
      ? (done === 1 ? 'Modifica confermata' : done + ' modifiche confermate')
      : (done === 1 ? 'Richiesta rifiutata' : done + ' richieste rifiutate');
    if (!failed.length) { X.toast(ok); return; }
    var bad = action === 'confirm'
      ? (failed.length === 1 ? '1 non confermata' : failed.length + ' non confermate')
      : (failed.length === 1 ? '1 non rifiutata' : failed.length + ' non rifiutate');
    X.toast((done ? ok + ' · ' : '') + bad + ': ' + failed[0], true);
  }

  function decideSelected(action) {
    var boxes = document.querySelectorAll('[data-assistant-pick]');
    var ids = [];
    Array.prototype.forEach.call(boxes, function (box) {
      if (box && box.checked) ids.push(box.getAttribute('data-assistant-pick'));
    });
    if (!ids.length) { X.toast('Segna almeno una richiesta', true); return; }
    var url = action === 'confirm' ? '/api/assistant/request/confirm' : '/api/assistant/request/reject';
    var done = 0;
    var failed = [];
    var chain = Promise.resolve();
    ids.forEach(function (id) {
      chain = chain.then(function () {
        return api('POST', url, { id: id }).then(function (r) {
          done += 1;
          if (action === 'confirm') applyResult(r);
          if (cache.data && r && r.request) {
            cache.data.requests = (cache.data.requests || []).filter(function (row) { return row.id !== r.request.id; });
          }
        }).catch(function (error) {
          failed.push((error && error.message) || 'non riuscito');
        });
      });
    });
    return chain.then(function () {
      cache.at = 0;
      X.render();
      toastSelected(action, done, failed);
    });
  }

  /* Il filtro per esito si sceglie da una tendina: un «change», non un click.
     Si ridisegna solo l'elenco di quell'accesso, così la tendina resta al suo
     posto e il resto del riquadro non si tocca. Vive in memoria: si azzera
     ricaricando l'app e non manda niente all'archivio. */
  document.addEventListener('change', function (event) {
    var el = event.target;
    if (!el || !el.getAttribute) return;
    var id = el.getAttribute('data-assistant-call-filter');
    if (!id) return;
    var value = String(el.value || 'tutte');
    if (value !== 'ok' && value !== 'cap' && value !== 'error') value = 'tutte';
    if (value === 'tutte') delete callFilters[id];
    else callFilters[id] = value;
    var data = cache.data || {};
    var access = (data.accesses || []).filter(function (row) { return row && row.id === id; })[0] || null;
    var host = document.querySelector('[data-assistant-calls="' + id + '"]');
    if (access && host) host.innerHTML = callsHtml(access);
  });

  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;

    var manageBtn = t.closest('[data-assistant-manage]');
    if (manageBtn) {
      if (cache.data) manageModal();
      else load((FC.getMe() || {}).athleteId || '', manageModal);
      return;
    }

    var generateBtn = t.closest('[data-assistant-generate]');
    if (generateBtn) { generate(); return; }

    var revokeBtn = t.closest('[data-assistant-revoke]');
    if (revokeBtn) { revoke(revokeBtn.getAttribute('data-assistant-revoke')); return; }

    var rotateBtn = t.closest('[data-assistant-rotate]');
    if (rotateBtn) { rotate(rotateBtn.getAttribute('data-assistant-rotate')); return; }

    var pauseBtn = t.closest('[data-assistant-pause]');
    if (pauseBtn) { pause(pauseBtn.getAttribute('data-assistant-pause')); return; }

    var resumeBtn = t.closest('[data-assistant-resume]');
    if (resumeBtn) { resume(resumeBtn.getAttribute('data-assistant-resume')); return; }

    var confirmSelectedBtn = t.closest('[data-assistant-confirm-selected]');
    if (confirmSelectedBtn) { decideSelected('confirm'); return; }

    var rejectSelectedBtn = t.closest('[data-assistant-reject-selected]');
    if (rejectSelectedBtn) { decideSelected('reject'); return; }

    var confirmBtn = t.closest('[data-assistant-confirm]');
    if (confirmBtn) { decide(confirmBtn.getAttribute('data-assistant-confirm'), 'confirm'); return; }

    var rejectBtn = t.closest('[data-assistant-reject]');
    if (rejectBtn) { decide(rejectBtn.getAttribute('data-assistant-reject'), 'reject'); return; }

    var notifOpen = t.closest('[data-notif-open]');
    if (notifOpen) {
      event.preventDefault();
      var nid = notifOpen.getAttribute('data-notif-open');
      var st = X.state();
      var note = st && Array.isArray(st.notifications) ? st.notifications.find(function (row) { return row && row.id === nid; }) : null;
      if (note && !note.read) {
        note.read = true;
        api('POST', '/api/notifications', { id: nid }).catch(function () { /* la lettura non blocca l’apertura */ });
      }
      var checkin = !!(note && note.kind === 'checkin-missing');
      /* Un avviso di messaggio apre la scheda «Messaggi» sul thread con il
         coach; già letto si apre allo stesso modo, senza riscrivere niente. */
      var message = !!(note && note.kind === 'message');
      /* Il promemoria di idratazione apre la scheda «Diario», sul riquadro
         dell'idratazione. */
      var hydration = !!(note && note.kind === 'hydration');
      if (window.FCAthlete && window.FCAthlete.setThemeTab) window.FCAthlete.setThemeTab(checkin ? 'salute' : (message ? 'messaggi' : 'diario'));
      X.render();
      setTimeout(function () {
        if (checkin) {
          var card = document.getElementById('xCheckinCard');
          if (card) {
            try {
              card.setAttribute('tabindex', '-1');
              if (card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (card.focus) card.focus({ preventScroll: true });
            } catch (e) { /* l’apertura resta */ }
          }
          return;
        }
        if (message) {
          var threadCard = document.querySelector('[data-msg-card]');
          if (threadCard) {
            try {
              threadCard.setAttribute('tabindex', '-1');
              if (threadCard.scrollIntoView) threadCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (threadCard.focus) threadCard.focus({ preventScroll: true });
            } catch (e) { /* l’apertura resta */ }
          }
          return;
        }
        if (hydration) {
          var hydroCard = document.getElementById('xHydrationCard');
          if (hydroCard) {
            try {
              hydroCard.setAttribute('tabindex', '-1');
              if (hydroCard.scrollIntoView) hydroCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
              if (hydroCard.focus) hydroCard.focus({ preventScroll: true });
            } catch (e) { /* l’apertura resta */ }
          }
          return;
        }
        if (note && (note.kind === 'assistant-expiry' || note.kind === 'assistant-daily' || note.kind === 'assistant-paused' || note.kind === 'assistant-errors' || note.kind === 'assistant-idle')) openManagePanel();
        else openAssistantCard();
      }, 0);
      return;
    }
  });

  window.FCAssistants = {
    card: card,
    manageModal: manageModal,
    openPanel: openManagePanel,
    focusCard: openAssistantCard,
    refresh: refresh
  };
})();
