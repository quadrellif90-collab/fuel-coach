/* Esperimenti del percorso: restano dentro Piano, Allenamenti e Salute. */
(function () {
  'use strict';
  var FC = window.FC, X = window.FCX, C = window.FCCoachingBook;
  if (!FC || !X || !C) return;
  var esc = X.esc, api = FC.util.api;
  var list = function (v) { return Array.isArray(v) ? v : []; };
  var noteWeekOffset = Object.create(null);
  function shiftIso(date, days) {
    var parts = String(date || '').split('-').map(Number);
    var d = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + (Number(days) || 0)));
    return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2);
  }
  function button(action, label, a, extra) { return '<button class="btn sm" data-coaching="' + action + '" data-coaching-athlete="' + esc(a.id) + '"' + (extra || '') + '>' + esc(label) + '</button>'; }
  function card(title, body) { return '<section class="card"><div class="card-head"><h2>' + title + '</h2></div>' + body + '</section>'; }
  function field(label, id, type, value, more) { return '<label class="field"><span>' + label + '</span><input class="input" id="' + id + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '"' + (more || '') + '></label>'; }
  function textarea(label, id, value) { return '<label class="field"><span>' + label + '</span><textarea class="input" id="' + id + '" rows="3" maxlength="1000">' + esc(value || '') + '</textarea></label>'; }
  function value(id) { return (document.getElementById(id) || {}).value || ''; }
  function date(at) { return new Date(at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); }
  function open(title, body, action, a) { FC.util.openModal('<h2>' + title + '</h2>' + body + '<div class="row wrap" style="gap:8px;margin-top:14px">' + (action ? button(action, 'Salva', a) : '') + '<button class="btn ghost" data-close>Chiudi</button></div><p id="coachingError" role="alert" class="err"></p>'); }
  function save(method, path, payload, el) {
    if (el.disabled) return;
    el.disabled = true;
    api(method, '/api/coaching/' + path, payload).then(function (result) {
      FC.acceptCoaching(result);
      FC.util.closeModal();
      X.render(); X.toast('Salvato');
    }).catch(function (error) {
      var host = document.getElementById('coachingError');
      if (host) host.textContent = error.message || 'Non salvato'; else X.toast(error.message || 'Non salvato', true);
      el.disabled = false;
    });
  }
  function confidenceCard(a) {
    return card('Quanto sono completi i dati', '<p class="hint">Le soglie indicano solo quante registrazioni recenti sono disponibili, non se stai bene o se il piano è adatto.</p>' +
      C.confidence(a, X.today()).map(function (row) { return '<div class="list-row"><div><b>' + esc(row.label) + '</b><div class="hint">' + esc(row.detail) + '</div></div><span class="chip">' + (row.enough ? 'Dati disponibili' : (row.count ? 'Dati limitati' : 'Nessun dato recente')) + '</span></div>'; }).join(''));
  }
  /* Una richiesta presa in carico resta aperta: la presa in carico dice chi se
     ne sta occupando, non che sia stata gestita. Così non sparisce dai conteggi
     di chi deve ancora rispondere, e la riga si legge da `takenBy`. */
  function requestState(r) {
    if (r.status === 'resolved' || r.status === 'closed') return 'Gestita';
    if (r.takenBy) return 'Presa in carico da ' + r.takenBy;
    if (r.status === 'taken') return 'Presa in carico';
    return 'In attesa del coach';
  }
  function requestAnswered(r) { return r.status === 'resolved' || r.status === 'closed'; }
  function requestList(a, staff) {
    var rows = list(a.planRequests).slice().sort(function (x, y) { return (x.status === 'open' ? 0 : 1) - (y.status === 'open' ? 0 : 1) || y.createdAt - x.createdAt; });
    return rows.length ? rows.map(function (r) { return '<details style="margin:10px 0"><summary>' + esc(r.date) + ' · ' + esc(C.REASONS[r.reason] || 'Altro') + ' · ' + esc(requestState(r)) + '</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(r.note || 'Nessuna nota aggiuntiva.') + '</p>' + (r.reply ? '<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>Risposta del coach:</b> ' + esc(r.reply) + '</p>' : '') + (staff && !requestAnswered(r) ? button('request-take', r.takenBy ? 'Già presa da ' + r.takenBy : 'Prendi in carico', a, ' data-request="' + esc(r.id) + '"' + (r.takenBy ? ' disabled' : '')) + ' ' + button('request-reply', 'Rispondi', a, ' data-request="' + esc(r.id) + '"') : '') + '</details>'; }).join('') : '<p class="hint">Nessuna richiesta di adattamento.</p>';
  }
  function requestCard(a, staff) { return card(staff ? 'Richieste sul piano' : 'Oggi il piano non è praticabile?', '<p class="hint">Segnala una difficoltà concreta. Il piano resta quello del coach finché non viene modificato.</p>' + (!staff ? button('request-new', 'Chiedi un adattamento', a) : '') + requestList(a, staff)); }
  function fuelList(a, staff) {
    return list(a.fuelTrials).length ? list(a.fuelTrials).slice(-20).reverse().map(function (r) { return '<details style="margin:10px 0"><summary>' + esc(r.date) + ' · ' + esc(r.sport) + ' · ' + esc(r.carbsPerHour) + ' g/h · fastidio ' + (r.symptoms == null ? 'non valutato' : esc(r.symptoms) + '/10') + '</summary><p>' + esc(r.duration) + ' min · liquidi ' + (r.fluidPerHour == null ? 'non registrati' : esc(r.fluidPerHour) + ' ml/h') + '</p><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(r.products || '') + '\n' + esc(r.note || '') + '</p>' + (!staff ? button('fuel-delete', 'Elimina prova', a, ' data-fuel="' + esc(r.id) + '"') : '') + '</details>'; }).join('') : '<p class="hint">Nessuna prova registrata. Puoi annotare anche un allenamento senza fastidi.</p>';
  }

  /* Piano fueling seduta/gara: carboidrati, liquidi e sodio all'ora dalla
     durata, limitati dalla tolleranza provata e dal test del sudore. */
  var fuelingResult = '';
  function fuelingPlanCard(a) {
    if (!a || !window.FCFuelingPlan) return '';
    return card('Piano fueling seduta o gara',
      '<p class="hint">Quanto prendere durante, ogni 20 minuti, con i tuoi prodotti. Il piano non supera mai i carboidrati che hai già tollerato nelle prove.</p>' +
      '<div class="grid g2">' +
      field('Durata (minuti)', 'fuelingMinutes', 'number', '180', ' min="20" max="900"') +
      '<label class="field"><span>Tipo</span><select class="input" id="fuelingLoad">' +
      '<option value="leggero">Leggero</option><option value="moderato">Moderato</option>' +
      '<option value="intenso">Intenso</option><option value="gara" selected>Gara</option></select></label>' +
      field('Prodotto (facoltativo)', 'fuelingProduct', 'text', '', ' maxlength="60" placeholder="es. Gel"') +
      field('Carboidrati per unità (g)', 'fuelingProductCarbs', 'number', '', ' min="1" max="200"') +
      '</div>' + button('fueling-calc', 'Calcola il piano', a) +
      '<div id="fuelingResult" aria-live="polite">' + fuelingResult + '</div>');
  }
  function fuelingCalc(a) {
    var sweat = list(a.sweatTests).slice(-1)[0] || {};
    var result = window.FCFuelingPlan.plan({
      minutes: value('fuelingMinutes'), load: value('fuelingLoad'), weight: a.weight,
      trials: a.fuelTrials, sweatRateMlPerHour: sweat.sweatRateMlPerHour,
      products: value('fuelingProduct') ? [{ name: value('fuelingProduct'), carbs: value('fuelingProductCarbs') }] : []
    });
    if (result.error) { fuelingResult = '<p class="err">' + esc(result.error) + '</p>'; }
    else {
      fuelingResult = '<div class="list-row"><div class="grow"><b>' + result.carbsPerHour + ' g/h di carboidrati</b> · totale ' + result.totalCarbs + ' g' +
        '<div class="hint" style="margin:0">Liquidi: ' + (result.fluidPerHourMl ? result.fluidPerHourMl + ' ml/h (dal tuo test del sudore)' : result.fluidRangeMl[0] + '–' + result.fluidRangeMl[1] + ' ml/h') +
        (result.sodiumPerHourMg ? ' · Sodio: circa ' + result.sodiumPerHourMg + ' mg/h' : '') + '</div>' +
        (result.steps.length ? '<div class="hint" style="margin:0">Ogni 20 minuti: ' + result.steps[0].carbs + ' g (minuti ' + result.steps.map(function (x) { return x.minute; }).join(', ') + ')</div>' : '') +
        result.units.map(function (u) { return '<div class="hint" style="margin:0">Porta ' + u.count + ' × ' + esc(u.name) + ' (' + u.carbsEach + ' g l’uno = ' + u.totalCarbs + ' g)</div>'; }).join('') +
        (result.pre ? '<div class="hint" style="margin:0">' + esc(result.pre.text) + '</div>' : '') +
        (result.post ? '<div class="hint" style="margin:0">' + esc(result.post.text) + '</div>' : '') +
        result.notes.map(function (n) { return '<div class="hint" style="margin:0">' + esc(n) + '</div>'; }).join('') +
        '</div></div>';
    }
    var host = document.getElementById('fuelingResult');
    if (host) host.innerHTML = fuelingResult;
  }
  function fuelCard(a, staff) { return card('Tolleranza durante gli allenamenti', '<p class="hint">Annota ciò che hai effettivamente provato: prodotti, carboidrati, liquidi e fastidio gastrointestinale. Condividi le osservazioni con il coach prima di cambiare strategia in gara.</p>' + (!staff ? button('fuel-new', 'Registra una prova', a) : '') + fuelList(a, staff)); }
  /* Test del sudore: peso prima e dopo, liquidi e durata. Da qui il tasso in
     ml/h e quanto bere all'ora. Il sodio non si stima senza un test con
     cerotto: la scheda lo dice invece di inventare una concentrazione. */
  function sweatCard(a) {
    if (!a) return '';
    var rows = list(a.sweatTests).slice(-3).reverse();
    return card('Test del sudore', '<p class="hint">Peso prima e dopo, liquidi bevuti e durata: da qui il tasso in ml/h e quanto bere. Il sodio non si stima: serve un test con il cerotto.</p>' +
      button('sweat-new', 'Registra un test', a) +
      (rows.length ? rows.map(function (t) {
        return '<div class="list-row"><div class="grow"><b>' + esc(t.date || '') + '</b>' +
          '<div class="hint" style="margin:0">' + esc(t.sweatRateMlPerHour) + ' ml/h · bere ' + esc(t.refillPerHourMl) + ' ml/h · ' + esc(t.dehydrationPercent) + '%</div></div></div>';
      }).join('') : '<p class="hint">Nessun test registrato.</p>'));
  }

  function reviewList(a, staff) {
    var rows = list(a.sessionReviews).slice(-10).reverse();
    if (!rows.length) {
      return '<p class="hint">Nessuna seduta registrata: ' +
        (staff ? 'l’atleta non ha ancora compilato «come è andata».' : 'registra come è andata la prossima seduta, anche senza misuratore.') + '</p>';
    }
    return rows.map(function (r) {
      return '<div class="list-row"><div class="grow"><b>' + esc(r.date) + '</b>' +
        '<div class="hint" style="margin:0">' + (r.rpe == null ? 'sforzo non indicato' : 'sforzo ' + esc(r.rpe) + '/10') +
          (r.feeling ? ' · ' + esc(r.feeling) : '') + '</div>' +
        (r.note ? '<div class="hint" style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">' + esc(r.note) + '</div>' : '') +
        '</div></div>';
    }).join('');
  }
  /* «Come è andata»: sforzo percepito e sensazioni. È il carico interno di chi
     non ha misuratori, e il valore 0 non è «nessuno sforzo»: non esiste. */
  function reviewCard(a, staff) {
    return card('Come è andata', '<p class="hint">Lo sforzo percepito va da 1 a 10. Serve a leggere il carico di chi non ha misuratori, e resta distinto dal dato mancante.</p>' +
      (!staff ? button('review-new', 'Registra come è andata', a) : '') + reviewList(a, staff));
  }
  function snapshot(plan) {
    var multipliers = { riposo: .85, leggero: .95, moderato: 1.08, intenso: 1.22, molto: 1.35, gara: 1.45 };
    var foods = {};
    list(plan.foods).forEach(function (f) { foods[f.id] = f; });
    return '<p class="hint">Fabbisogno base archiviato: ' + esc(plan.base) + ' kcal.</p>' + (plan.restrictions ? '<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>Alimenti da evitare:</b> ' + esc(plan.restrictions) + '</p>' : '') + (plan.supplements ? '<p style="white-space:pre-wrap;overflow-wrap:anywhere"><b>Integratori e timing:</b> ' + esc(plan.supplements) + '</p>' : '') + list(plan.week).map(function (s, index) {
      if (!s) return '<p><b>' + FC.DAYS_FULL[index] + ':</b> nessuno schema.</p>';
      var fixed = 0, scaled = 0;
      list(s.meals).forEach(function (m) { list(m.items).forEach(function (i) { var f = foods[i.foodId]; if (f) { if (f.scale) scaled += f.kcal * i.grams / 100; else fixed += f.kcal * i.grams / 100; } }); });
      var target = Math.round(plan.base * (multipliers[s.load] || 1.08) * (1 + (Number(s.adj) || 0) / 100));
      var factor = scaled > 0 ? Math.max(.6, Math.min(1.6, (target - fixed) / scaled)) : 1;
      return '<details style="margin:8px 0"><summary>' + FC.DAYS_FULL[index] + ' · ' + esc(s.name) + ' · ' + target + ' kcal</summary>' + (s.rule ? '<p>' + esc(s.rule) + '</p>' : '') + list(s.meals).map(function (m) { return '<p><b>' + esc(m.name) + '</b><br>' + list(m.items).map(function (i) {
        var override = (plan.overrides || {})[s.id + '|' + m.id + '|' + i.id];
        var f = foods[override ? override.foodId : i.foodId];
        var g = override ? Number(override.grams) : Number(i.grams) * (f && f.scale ? factor : 1);
        if (!override && f && f.scale) g = g >= 20 ? Math.round(g / 5) * 5 : Math.max(1, Math.round(g));
        return esc(f ? f.name : 'Alimento non disponibile') + ' · ' + esc(g) + ' g';
      }).join('<br>') + '</p>'; }).join('') + '</details>';
    }).join('');
  }
  function versionsCard(a, staff) {
    var history = list(a.planHistory), last = history[history.length - 1];
    var changed = !last || C.canonical(last.plan) !== C.canonical(C.planSnapshot(FC.getState(), a));
    return card('Versioni e motivo del piano', '<p class="hint">' + (changed ? (last ? 'Il piano corrente contiene modifiche non ancora registrate in una nuova versione.' : 'Il coach non ha ancora registrato una versione del piano.') : 'Il piano corrente corrisponde alla versione ' + last.version + '.') + ' Sono conservate le ultime 20 versioni.</p>' + (staff ? button('plan-new', 'Registra versione del piano', a) : '') + history.slice().reverse().map(function (p) { return '<details style="margin:12px 0"><summary>Versione ' + esc(p.version) + ' · ' + esc(date(p.createdAt)) + '</summary><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(p.reason) + '</p>' + snapshot(p.plan) + '</details>'; }).join(''));
  }
  function preview(a) {
    // La previsione è di sola lettura e non crea sessioni né inviti.
    api('GET', '/api/coaching?athleteId=' + encodeURIComponent(a.id)).then(function (data) {
      open('Prima di invitare ' + esc(a.name), '<p class="hint">Anteprima di sola lettura basata sul piano salvato. Non accede con l’account dell’atleta e non invia inviti.</p><ul>' + data.readiness.map(function (r) { return '<li>' + (r.ok ? '✓ ' : 'Da completare: ') + esc(r.label) + '</li>'; }).join('') + '</ul><h3>Il benvenuto che vedrà l’atleta</h3><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(data.coachingIntro || 'Nessuna istruzione di benvenuto.') + '</p><h3>La sua settimana</h3>' + snapshot(data.currentPlan), '', a);
    }).catch(function (e) { X.toast(e.message, true); });
  }
  function welcome(a) { return a.coachingIntro ? card('Le indicazioni del tuo coach', '<p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(a.coachingIntro) + '</p>') : ''; }
  /* Primo accesso: tre passi con la prova nei dati, nessun blocco. Quando è
     tutto completo la scheda sparisce: non serve ripetere quello che c'è. */
  function onboardingCard(a) {
    if (!a) return '';
    var state = C.onboardingSteps(a);
    if (state.ready) return '';
    return card('Primo accesso', '<p class="hint">Tre cose perché il piano sia comprensibile. Gli avvisi arrivano nell’app (su Telegram se collegato); l’email è facoltativa. Non bloccano niente: puoi proseguire lo stesso, e la scheda sparisce quando sono complete.</p>' +
      state.steps.map(function (step) {
        return '<div class="list-row"><div class="grow"><b>' + esc(step.label) + '</b></div>' +
          '<span class="chip">' + (step.done ? 'fatto' : 'da fare') + '</span></div>';
      }).join('') +
      '<p class="hint">' + esc(state.done) + ' di ' + esc(state.total) + ' completati.</p>');
  }
  function staffPanel(a) {
    var product = window.FCProductView ? FCProductView.weekly(a, true) : '';
    var races = window.FCProductView ? FCProductView.races(a, true) : '';
    return product + weekNoteCard(a) + races + requestCard(a, true) + versionsCard(a, true) + reviewCard(a, true) + '<details class="card"><summary>Primo accesso e prove dell’atleta</summary><p class="hint">Completa il benvenuto, poi verifica la settimana prima di creare l’invito.</p>' + button('intro-edit', 'Istruzioni di benvenuto', a) + ' ' + button('preview', 'Verifica primo accesso', a) + fuelCard(a, true) + confidenceCard(a) + '</details>';
  }
  /* Nota settimanale del coach: si scrive o si modifica dalla scheda
     dell'atleta scegliendo la settimana; l'atleta la legge in sola lettura
     nella schermata Settimana. Non tocca piano, diario o check-in. */
  function weekNoteCard(a) {
    var base = C.weekStart(X.today());
    var offset = Number(noteWeekOffset[a.id]) || 0;
    var monday = shiftIso(base, offset * 7);
    var sunday = shiftIso(monday, 6);
    var row = list(a.weeklyCoachNotes).filter(function (n) { return n && n.week === monday; })[0] || null;
    var text = row && row.text ? String(row.text) : '';
    var label = 'Settimana ' + (X.dateLabel(monday) || monday) + ' – ' + (X.dateLabel(sunday) || sunday);
    var state = offset === 0 ? 'questa settimana' : (offset < 0 ? 'settimana passata' : 'settimana futura');
    var canWrite = ['coach', 'nutricoach', 'admin'].indexOf(FC.getRole ? FC.getRole() : '') >= 0;
    var nav = '<div class="week-nav" role="group" aria-label="Scegli la settimana della nota">' +
      '<button type="button" class="btn sm ghost week-arrow" data-coaching="week-note-prev" data-coaching-athlete="' + esc(a.id) + '" aria-label="Settimana precedente">‹</button>' +
      '<button type="button" class="btn sm ghost week-arrow" data-coaching="week-note-next" data-coaching-athlete="' + esc(a.id) + '" aria-label="Settimana successiva">›</button>' +
    '</div>';
    var body = '<div class="row wrap between"><div><b>' + esc(label) + '</b>' +
      '<div class="hint">' + esc(state) + ' · ' + (text ? 'nota presente' : 'nessuna nota') + '</div></div>' + nav + '</div>';
    if (!canWrite) {
      body += text ? '<p class="week-coach-note-text">' + esc(text) + '</p>' : '<p class="hint">Nessuna nota del coach per questa settimana.</p>';
      return card('Nota settimanale del coach', body);
    }
    body += '<p class="hint">La nota compare nella schermata Settimana dell’atleta per la settimana scelta, in sola lettura. Non modifica piano, diario o check-in.</p>' +
      '<label class="field"><span>Nota per l’atleta (massimo 500 caratteri)</span>' +
        '<textarea class="input" id="coachingWeekNote" rows="3" maxlength="500">' + esc(text) + '</textarea></label>' +
      button('week-note-save', text ? 'Aggiorna la nota' : 'Salva la nota', a, ' data-week-note-week="' + esc(monday) + '"') +
      '<p class="hint">Lascia il campo vuoto e salva per togliere la nota.</p>' +
      '<p id="coachingError" role="alert" class="err"></p>';
    return card('Nota settimanale del coach', body);
  }
  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-coaching]');
    if (!el) return;
    event.preventDefault();
    var a = FC.model.athleteById(el.getAttribute('data-coaching-athlete'));
    if (!a) return;
    var action = el.getAttribute('data-coaching');
    if (action === 'preview') { preview(a); return; }
    if (action === 'week-note-prev' || action === 'week-note-next') {
      noteWeekOffset[a.id] = (Number(noteWeekOffset[a.id]) || 0) + (action === 'week-note-prev' ? -1 : 1);
      X.render();
      return;
    }
    if (action === 'request-new') open('Chiedi un adattamento al coach', field('Giorno del piano', 'coachingDate', 'date', X.today()) + '<label class="field"><span>Qual è la difficoltà?</span><select class="input" id="coachingReason">' + Object.keys(C.REASONS).map(function (key) { return '<option value="' + key + '">' + C.REASONS[key] + '</option>'; }).join('') + '</select></label>' + textarea('Spiega cosa ti aiuterebbe', 'coachingNote') + '<p class="hint">La richiesta non cambia automaticamente il piano.</p>', 'request-save', a);
    else if (action === 'request-save') save('POST', 'requests', { athleteId: a.id, date: value('coachingDate'), reason: value('coachingReason'), note: value('coachingNote') }, el);
    else if (action === 'request-reply') {
      var request = list(a.planRequests).find(function (r) { return r.id === el.getAttribute('data-request'); });
      if (!request) return;
      open('Rispondi alla richiesta del ' + esc(request.date), '<p>' + esc(C.REASONS[request.reason]) + '</p><p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(request.note) + '</p>' + textarea('Risposta per l’atleta', 'coachingReply') + '<p class="hint">Gestire la richiesta non modifica il piano: gli eventuali adattamenti si salvano nella settimana.</p><input type="hidden" id="coachingRequestId" value="' + esc(request.id) + '">', 'reply-save', a);
    } else if (action === 'request-take') {
      /* Presa in carico: il primo che prende la richiesta la tiene, il secondo
         legge chi ce l'ha invece di sovrascriverlo. Non cambia lo stato della
         richiesta, che aspetta ancora la risposta. */
      if (el.disabled) return;
      el.disabled = true;
      api('POST', '/api/coaching/queue/take', { athleteId: a.id, id: el.getAttribute('data-request') }).then(function (result) {
        FC.acceptCoaching(result);
        X.render();
        X.toast('Richiesta presa in carico');
      }).catch(function (error) {
        el.disabled = false;
        X.toast((error && (error.message || error.error)) || 'Non presa in carico', true);
      });
    } else if (action === 'reply-save') save('PATCH', 'requests', { athleteId: a.id, id: value('coachingRequestId'), reply: value('coachingReply') }, el);
    else if (action === 'fueling-calc') fuelingCalc(a);
    else if (action === 'fuel-new') open('Registra una prova di alimentazione', '<div class="grid g2">' + field('Data', 'coachingFuelDate', 'date', X.today(), ' max="' + X.today() + '"') + '<label class="field"><span>Sport</span><select class="input" id="coachingSport"><option value="ciclismo">Ciclismo</option><option value="corsa">Corsa</option><option value="altro">Altro</option></select></label>' + field('Durata (min)', 'coachingDuration', 'number', '', ' min="1" max="1440"') + field('Carboidrati effettivi (g/h)', 'coachingCarbs', 'number', '', ' min="0" max="200" step="0.1"') + field('Liquidi (ml/h, facoltativi)', 'coachingFluid', 'number', '', ' min="0" max="2000"') + field('Fastidio gastrointestinale (0 nessuno, 10 massimo; facoltativo)', 'coachingSymptoms', 'number', '', ' min="0" max="10"') + '</div>' + field('Prodotti e alimenti usati', 'coachingProducts', 'text', '', ' maxlength="200"') + textarea('Osservazioni per il coach', 'coachingFuelNote'), 'fuel-save', a);
    else if (action === 'fuel-save') save('POST', 'fuel', { athleteId: a.id, date: value('coachingFuelDate'), sport: value('coachingSport'), duration: value('coachingDuration'), carbsPerHour: value('coachingCarbs'), fluidPerHour: value('coachingFluid'), symptoms: value('coachingSymptoms'), products: value('coachingProducts'), note: value('coachingFuelNote') }, el);
    else if (action === 'fuel-delete') FC.util.confirmDialog('Elimina la prova', 'La registrazione verrà rimossa dal tuo diario di tolleranza.', 'Elimina', function () { save('DELETE', 'fuel', { athleteId: a.id, id: el.getAttribute('data-fuel') }, el); });
    else if (action === 'intro-edit') open('Istruzioni di benvenuto', textarea('Cosa deve sapere l’atleta al primo accesso?', 'coachingIntro', a.coachingIntro), 'intro-save', a);
    else if (action === 'intro-save') save('POST', 'intro', { athleteId: a.id, text: value('coachingIntro') }, el);
    else if (action === 'review-new') open('Come è andata la seduta', '<div class="grid g2">' +
      field('Data', 'coachingReviewDate', 'date', X.today(), ' max="' + X.today() + '"') +
      '<label class="field"><span>Sforzo percepito (1–10)</span><select class="input" id="coachingReviewRpe"><option value="">— non indicato —</option>' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) { return '<option value="' + n + '">' + n + '</option>'; }).join('') +
      '</select></label>' +
      '<label class="field"><span>Sensazioni</span><select class="input" id="coachingReviewFeeling"><option value="">—</option>' +
        list(C.FEELINGS).map(function (name, index) { return '<option value="' + index + '">' + esc(name) + '</option>'; }).join('') +
      '</select></label></div>' + textarea('Nota per il coach', 'coachingReviewNote') +
      '<p class="hint">Basta lo sforzo oppure una nota. Il futuro non si registra: si annota una seduta già svolta.</p>', 'review-save', a);
    else if (action === 'sweat-new') open('Test del sudore', '<div class="grid g2">' +
      field('Peso prima (kg)', 'sweatBefore', 'number', '', ' step="0.1" min="20" max="250"') +
      field('Peso dopo (kg)', 'sweatAfter', 'number', '', ' step="0.1" min="20" max="250"') +
      field('Liquidi bevuti (ml)', 'sweatFluid', 'number', '500', ' min="0" max="20000"') +
      field('Durata (min)', 'sweatDuration', 'number', '60', ' min="20" max="720"') +
    '</div>' +
    '<p class="hint">Il sodio non si calcola da qui: senza un test del sudore con il cerotto la concentrazione non si conosce, e una stima inventata in gara fa più danni di un dato mancante.</p>', 'sweat-save', a);
    else if (action === 'sweat-save') save('POST', 'sweat', { weightBeforeKg: value('sweatBefore'), weightAfterKg: value('sweatAfter'), fluidMl: value('sweatFluid'), durationMin: value('sweatDuration') }, el);
    else if (action === 'review-save') save('POST', 'review', { athleteId: a.id, date: value('coachingReviewDate'), rpe: value('coachingReviewRpe'), feeling: value('coachingReviewFeeling'), note: value('coachingReviewNote') }, el);
    else if (action === 'plan-new') open('Registra la versione del piano', textarea('Cosa cambia e perché?', 'coachingPlanReason') + '<p class="hint">Prima salva le modifiche del piano. La versione fotografa la settimana salvata sul server e resta consultabile dall’atleta.</p>', 'plan-save', a);
    else if (action === 'plan-save') save('POST', 'plan-versions', { athleteId: a.id, reason: value('coachingPlanReason'), plan: C.planSnapshot(FC.getState(), a) }, el);
    else if (action === 'week-note-save') save('POST', 'week-note', { athleteId: a.id, week: el.getAttribute('data-week-note-week'), text: value('coachingWeekNote') }, el);
  });
  window.FCCoaching = { confidenceCard: confidenceCard, requestCard: requestCard, fuelCard: fuelCard, fuelingPlanCard: fuelingPlanCard, reviewCard: reviewCard, sweatCard: sweatCard, versionsCard: versionsCard, staffPanel: staffPanel, weekNoteCard: weekNoteCard, welcome: welcome, onboardingCard: onboardingCard,
    inviteCheck: function (a) { var checks = C.readiness(FC.getState(), a); var missing = checks.filter(function (r) { return !r.ok; }); return '<div class="notice">' + (missing.length ? 'Prima dell’invito: ' + missing.map(function (r) { return esc(r.label); }).join(' · ') : 'I controlli del primo accesso sono completi.') + '<div style="margin-top:8px">' + button('preview', 'Verifica primo accesso', a) + '</div></div>'; }
  };
})();
