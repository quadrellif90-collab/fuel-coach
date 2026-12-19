/* Fuel Coach — strumenti condivisi per il percorso atleta/coach. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCCoachingBook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var REASONS = { lavoro: 'Lavoro e orari', viaggio: 'Viaggio', alimenti: 'Alimenti non disponibili', allenamento: 'Allenamento cambiato', altro: 'Altro' };
  function text(v, max) { return String(v == null ? '' : v).trim().slice(0, max); }
  function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !isNaN(Date.parse(v)) && new Date(v + 'T12:00:00Z').toISOString().slice(0, 10) === v; }
  function number(v, low, high, optional) {
    if (v === '' || v == null) return optional ? null : NaN;
    if (typeof v !== 'number' && typeof v !== 'string') return NaN;
    var n = Number(v);
    return isFinite(n) && n >= low && n <= high ? n : NaN;
  }
  function cleanFuel(body, today) {
    body = body || {};
    var date = text(body.date || today, 10);
    var duration = number(body.duration, 1, 1440);
    var carbs = number(body.carbsPerHour, 0, 200);
    var fluid = number(body.fluidPerHour, 0, 2000, true);
    var symptoms = number(body.symptoms, 0, 10, true);
    if (!isDate(date) || date > today) return { error: 'scegli la data di un allenamento già svolto' };
    if (!['ciclismo', 'corsa', 'altro'].includes(body.sport)) return { error: 'scegli lo sport' };
    if ([duration, carbs, fluid, symptoms].some(function (v) { return Number.isNaN(v); })) return { error: 'verifica durata, carboidrati, liquidi e fastidio (0–10)' };
    return { value: { date: date, sport: body.sport, duration: duration, carbsPerHour: carbs, fluidPerHour: fluid, symptoms: symptoms, products: text(body.products, 200), note: text(body.note, 1000) } };
  }
  function cleanRequest(body, today) {
    body = body || {};
    var date = text(body.date || today, 10);
    var reason = text(body.reason, 30);
    var note = text(body.note, 1000);
    if (!isDate(date) || Math.abs(Date.parse(date) - Date.parse(today)) > 31 * 86400000) return { error: 'scegli una data entro 31 giorni da oggi' };
    if (!Object.prototype.hasOwnProperty.call(REASONS, reason)) return { error: 'scegli il motivo' };
    if (reason === 'altro' && !note) return { error: 'descrivi la difficoltà' };
    return { value: { date: date, reason: reason, note: note } };
  }
  function planSnapshot(state, a) {
    var used = {};
    Object.keys(a.overrides || {}).forEach(function (k) { var item = a.overrides[k]; if (item) used[item.foodId] = true; });
    var week = Array.from({ length: 7 }, function (_, index) {
      var id = (a.week || [])[index];
      var scheme = (state.schemes || []).find(function (s) { return s.id === id; });
      if (!scheme) return null;
      return { id: scheme.id, name: scheme.name, load: scheme.load, adj: Number(scheme.adj) || 0, rule: scheme.rule || '', meals: (scheme.meals || []).map(function (m) {
        return { id: m.id, name: m.name, items: (m.items || []).map(function (item) { used[item.foodId] = true; return { id: item.id, foodId: item.foodId, grams: item.grams, alts: (item.alts || []).map(function (alt) { used[alt.foodId] = true; return { foodId: alt.foodId, grams: alt.grams }; }) }; }) };
      }) };
    });
    var foods = (state.foods || []).filter(function (f) { return used[f.id]; }).map(function (f) {
      return { id: f.id, name: f.name, kcal: f.kcal, p: f.p, c: f.c, fat: f.fat, scale: f.scale !== false };
    }).sort(function (x, y) { return String(x.id).localeCompare(String(y.id)); });
    return { formatVersion: 1, restrictions: text(a.restrictions, 4000), supplements: text(a.supplements, 4000), carbPeriodization: JSON.parse(JSON.stringify(a.carbPeriodization || { enabled: false, method: 'moderate' })), weightGoal: a.weightGoal ? JSON.parse(JSON.stringify(a.weightGoal)) : null, base: Number(a.base) || 0, goal: ['performance', 'gara', 'dimagrimento'].includes(a.goal) ? a.goal : 'performance', macroMode: a.macroMode === 'manuale' ? 'manuale' : 'auto', macroP: a.macroP == null ? null : a.macroP, macroC: a.macroC == null ? null : a.macroC, macroF: a.macroF == null ? null : a.macroF, overrides: JSON.parse(JSON.stringify(a.overrides || {})), week: week, foods: foods };
  }
  function canonical(v) {
    if (v == null) return 'null';
    if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
    if (typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canonical(v[k]); }).join(',') + '}';
    return JSON.stringify(v);
  }
  function readiness(state, a) {
    var plan = planSnapshot(state, a);
    var days = plan.week.filter(Boolean);
    var foods = new Set(plan.foods.map(function (f) { return f.id; }));
    var validMeals = days.length > 0 && days.every(function (s) { return s.meals.length && s.meals.every(function (m) { return m.items.length && m.items.every(function (i) { return foods.has(i.foodId) && Number(i.grams) > 0; }); }); });
    return [
      { label: 'Nome atleta', ok: !!text(a.name, 100) },
      { label: 'Peso e fabbisogno impostati', ok: Number(a.weight) > 0 && Number(a.base) > 0 },
      { label: 'Almeno un giorno di piano assegnato', ok: days.length > 0 },
      { label: 'Pasti con alimenti e quantità disponibili', ok: !!validMeals },
      { label: 'Istruzioni di benvenuto del coach', ok: !!text(a.coachingIntro, 1000) }
    ];
  }
  function confidence(a, today) {
    var end = Date.parse(today + 'T12:00:00Z');
    function recent(list, days) { return (list || []).filter(function (r) { var t = Date.parse(String(r.date || '').slice(0, 10) + 'T12:00:00Z'); return isFinite(t) && t <= end && end - t < days * 86400000; }); }
    var diary = new Set(recent(a.foodLog, 7).map(function (r) { return r.date; })).size;
    var activities = recent(a.activities, 28).length;
    var metrics = recent(a.metrics, 30).length;
    var trials = recent(a.fuelTrials, 60).filter(function (r) { return r.symptoms != null && Number(r.duration) >= 45; }).length;
    return [
      { label: 'Diario', count: diary, detail: diary + ' giorni registrati negli ultimi 7', enough: diary >= 4 },
      { label: 'Allenamenti', count: activities, detail: activities + ' attività negli ultimi 28 giorni', enough: activities >= 3 },
      { label: 'Misurazioni', count: metrics, detail: metrics + ' registrazioni negli ultimi 30 giorni', enough: metrics >= 2 },
      { label: 'Tolleranza', count: trials, detail: trials + ' prove di almeno 45 minuti con fastidio valutato negli ultimi 60 giorni', enough: trials >= 3 }
    ];
  }
  /* Sforzo percepito della seduta: 1–10 intero. Zero non è "nessuno sforzo"
     ma un valore che non esiste, e il dato mancante resta distinto. */
  function perceivedEffort(value) {
    if (value === '' || value == null) return null;
    var n = Number(value);
    if (!isFinite(n) || Math.round(n) !== n || n < 1 || n > 10) return NaN;
    return n;
  }

  var FEELINGS = ['ottimo', 'bene', 'così così', 'stanco'];

  /* Come è andata la seduta: data già svolta, sforzo percepito o nota.
     Vive accanto ai file caricati: chi non ha misuratori ha il suo carico. */
  function cleanReview(body, today) {
    body = body || {};
    var date = text(body.date || today, 10);
    var effort = perceivedEffort(body.rpe);
    var note = text(body.note, 1000);
    var feeling = FEELINGS[Number(body.feeling)] || '';
    if (!isDate(date)) return { error: 'scegli una data valida' };
    if (date > today) return { error: 'la seduta è già avvenuta: scegli una data passata' };
    if (Number.isNaN(effort)) return { error: 'lo sforzo percepito va da 1 a 10 (0 non è un valore valido)' };
    if (effort === null && !note) return { error: 'scrivi almeno lo sforzo percepito o una nota' };
    return { value: { date: date, rpe: effort, feeling: feeling, note: note } };
  }

  /* Primo accesso dell'atleta: tre passi, ognuno con la sua prova nei dati.
     Non blocca nessuno: dice cosa manca perché l'atleta capisca il suo piano,
     e chi vuole proseguire lo stesso può farlo. Gli avvisi arrivano nell'app
     (su Telegram se collegato): un'email non verificata non è un canale pronto. */
  function onboardingSteps(athlete) {
    var a = athlete && typeof athlete === 'object' ? athlete : {};
    var channels = a.contact && typeof a.contact === 'object' ? a.contact : {};
    var hasChannel = ['telegram', 'whatsapp', 'phone'].some(function (key) {
      return String(channels[key] || '').trim().length > 0;
    }) || String(channels.telegramChatId || '').trim().length > 0
      || !!(a.notify && Array.isArray(a.notify.channels) && a.notify.channels.length);
    var steps = [
      { key: 'dati', label: 'Peso e fabbisogno impostati', done: Number(a.weight) > 0 && Number(a.base) > 0 },
      { key: 'obiettivo', label: 'Obiettivo dichiarato', done: String(a.goal || '').trim().length > 0 },
      { key: 'canali', label: 'Avvisi nell’app (su Telegram se collegato)', done: hasChannel }
    ];
    var done = steps.filter(function (step) { return step.done; }).length;
    return { steps: steps, done: done, total: steps.length, ready: done === steps.length };
  }

  /* Modifica in blocco: la stessa percentuale su tutta la settimana, con le
     grammature arrotondate a 5 g e i limiti dichiarati. Le voci senza quantità
     valida si contano a parte, non si toccano; gli override seguono la stessa
     percentuale, o smetterebbero di corrispondere al piano. */
  function bulkScale(plan, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var pct = Number(opts.percent);
    if (!isFinite(pct) || pct === 0) return { error: 'scegli una percentuale diversa da zero' };
    if (pct < -40 || pct > 40) return { error: 'la modifica in blocco va da −40% a +40%' };
    var factor = 1 + pct / 100;
    var out = JSON.parse(JSON.stringify(plan && typeof plan === 'object' ? plan : {}));
    var changed = 0;
    var skipped = 0;
    var scale = function (grams) {
      var value = Number(grams);
      if (!isFinite(value) || value <= 0) { skipped += 1; return null; }
      var next = Math.round(value * factor / 5) * 5;
      if (next < 5 || next > 2000) { skipped += 1; return null; }
      changed += 1;
      return next;
    };
    (out.week || []).forEach(function (day) {
      if (!day) return;
      (day.meals || []).forEach(function (meal) {
        (meal.items || []).forEach(function (item) {
          if (!item) return;
          var next = scale(item.grams);
          if (next !== null) item.grams = next;
        });
      });
    });
    var overrides = out.overrides && typeof out.overrides === 'object' ? out.overrides : {};
    Object.keys(overrides).forEach(function (key) {
      var row = overrides[key];
      if (!row) return;
      if (row.grams == null) { skipped += 1; return; }
      var next = scale(row.grams);
      if (next !== null) row.grams = next;
    });
    if (!changed) return { error: 'nessuna quantità da modificare nella settimana' };
    return { plan: out, changed: changed, skipped: skipped, percent: pct };
  }

  /* Coda unica con presa in carico: richieste di adattamento aperte e messaggi
     non letti dell'atleta in un elenco solo, in ordine di arrivo, con chi ci sta
     lavorando. Un elemento preso in carico non si prende due volte: lo dice la
     riga, e chi lo ha preso si legge. Le richieste chiuse restano fuori, salvo
     quando si chiedono anche quelle. */
  function inboxQueue(athlete, options) {
    var a = athlete && typeof athlete === 'object' ? athlete : {};
    var opts = options && typeof options === 'object' ? options : {};
    var limit = Number(opts.limit) > 0 ? Math.min(100, Number(opts.limit)) : 40;
    var rows = [];
    (Array.isArray(a.planRequests) ? a.planRequests : []).forEach(function (request) {
      if (!request || !request.id) return;
      /* «Presa in carico» non è uno stato nuovo della richiesta: la richiesta
         resta aperta finché non arriva una risposta, così non sparisce dai
         conteggi di chi deve ancora lavorarci. Chi l'ha presa si legge da
         `takenBy`; le righe scritte dalle versioni 4.35–4.44 hanno anche
         `status: 'taken'` e restano leggibili. */
      var taken = request.status === 'taken' || !!request.takenBy;
      var closed = request.status === 'resolved' || request.status === 'closed';
      if (closed && opts.includeClosed !== true) return;
      rows.push({
        source: 'richiesta',
        id: String(request.id),
        label: 'Richiesta di adattamento' + (request.date ? ' · ' + String(request.date) : ''),
        at: Number(request.createdAt) || 0,
        status: taken ? 'presa in carico' : (closed ? 'chiusa' : 'aperta'),
        takenBy: String(request.takenBy || ''),
        takenAt: Number(request.takenAt) || 0
      });
    });
    (Array.isArray(a.notes) ? a.notes : []).forEach(function (note) {
      if (!note || !note.id || note._deleted) return;
      if (note.author !== 'atleta' || note.readAt) return;
      rows.push({
        source: 'messaggio',
        id: String(note.id),
        label: 'Messaggio dell’atleta' + (note.date ? ' · ' + String(note.date) : ''),
        at: Number(note.at) || 0,
        status: 'aperta',
        takenBy: '',
        takenAt: 0
      });
    });
    rows.sort(function (x, y) { return x.at - y.at || String(x.id).localeCompare(String(y.id)); });
    return {
      rows: rows.slice(0, limit),
      total: rows.length,
      open: rows.filter(function (row) { return row.status === 'aperta'; }).length,
      taken: rows.filter(function (row) { return row.status === 'presa in carico'; }).length
    };
  }

  /* Presa in carico: il primo che prende una richiesta la tiene; il secondo lo
     legge invece di sovrascrivere il primo. Restituisce solo le richieste da
     salvare, così la rotta salva e il test prova la regola. */
  function takeRequest(athlete, id, options) {
    var a = athlete && typeof athlete === 'object' ? athlete : {};
    var opts = options && typeof options === 'object' ? options : {};
    var wanted = String(id || '');
    var by = String(opts.by || '');
    var requests = Array.isArray(a.planRequests) ? a.planRequests : [];
    var found = requests.filter(function (row) { return row && row.id === wanted; })[0];
    if (!found) return { error: 'richiesta non trovata' };
    if (found.status === 'resolved' || found.status === 'closed') return { error: 'la richiesta è già stata gestita' };
    if (found.status === 'taken' || found.takenBy) {
      return {
        error: 'la richiesta è già in carico' + (found.takenBy ? ' a ' + found.takenBy : ''),
        takenBy: String(found.takenBy || '')
      };
    }
    var at = Number(opts.at) || 0;
    return {
      requests: requests.map(function (row) {
        if (!row || row.id !== wanted) return row;
        /* Lo stato non cambia: la richiesta aspetta ancora una risposta. */
        return Object.assign({}, row, { takenBy: by, takenAt: at });
      }),
      request: { id: wanted, takenBy: by, takenAt: at }
    };
  }

  return { REASONS: REASONS, FEELINGS: FEELINGS, isDate: isDate, cleanFuel: cleanFuel, cleanRequest: cleanRequest, perceivedEffort: perceivedEffort, cleanReview: cleanReview, onboardingSteps: onboardingSteps, inboxQueue: inboxQueue, takeRequest: takeRequest, bulkScale: bulkScale, planSnapshot: planSnapshot, canonical: canonical, readiness: readiness, confidence: confidence };
});
