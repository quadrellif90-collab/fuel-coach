/* Fuel Coach — calendario del coach (giorno, settimana, mese) e prossimi
   impegni per l'atleta. Gli eventi arrivano con lo stato dell'archivio, quindi
   la vista si disegna senza chiamate aggiuntive. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var C = window.FCCalendar;
  if (!FC || !X || !C) return;

  var esc = X.esc;
  var api = FC.util.api;
  var view = { mode: 'mese', modeChosen: false, anchor: X.today(), athleteId: '', type: '', editing: '' };
  /* Ultimo blocco letto: resta a schermo finché non si cambiano i parametri.
     È un'anteprima, non un'applicazione: il blocco si guarda prima. */
  var blockRows = null;

  function events() {
    var s = X.state();
    return s && s.calendar && Array.isArray(s.calendar.events) ? s.calendar.events : [];
  }

  function athletes() {
    var s = X.state();
    return s && Array.isArray(s.athletes) ? s.athletes : [];
  }

  function nameOf(id) {
    var found = athletes().find(function (a) { return a.id === id; });
    return found ? found.name.split(' ')[0] : '';
  }

  function range() {
    if (view.mode === 'giorno') return { from: view.anchor, to: view.anchor };
    if (view.mode === 'settimana') {
      var start = C.startOfWeek(view.anchor);
      return { from: start, to: C.addDays(start, 6) };
    }
    var weeks = C.monthMatrix(view.anchor);
    return { from: weeks[0][0], to: weeks[5][6] };
  }

  function filters() {
    return { athleteId: view.athleteId, type: view.type };
  }

  /* Il piano di allenamento dell'atleta scelto entra nel calendario: senza
     questo le schede settimanali restavano fuori e il calendario raccontava
     solo gli eventi. `FCTimelineBook` conosce i limiti della settimana
     corrente, quindi non si inventa un piano per ogni lunedì dell'anno. */
  function plans() {
    var s = X.state();
    return s && Array.isArray(s.schemes) ? s.schemes : [];
  }

  function planOf(date) {
    var T = window.FCTimelineBook;
    if (!T || !view.athleteId) return null;
    var a = athletes().filter(function (x) { return x.id === view.athleteId; })[0];
    if (!a) return null;
    return T.planFor(a, plans(), date, { today: X.today() });
  }

  function planChip(date) {
    var plan = planOf(date);
    if (!plan || !plan.title) return '';
    return '<span class="cal-chip" style="border-left-color:var(--accent)"><b>' + esc(plan.title) + '</b>' +
      '<small>allenamento</small></span>';
  }

  function visible(occ) {
    if (!view.athleteId) return true;
    return !occ.athleteIds.length || occ.athleteIds.indexOf(view.athleteId) >= 0;
  }

  function toolbar(periodTitle) {
    var modes = [['giorno', 'Giorno'], ['settimana', 'Settimana'], ['mese', 'Mese']];
    var athleteOptions = '<option value="">Tutti gli atleti</option>' + athletes().map(function (a) {
      return '<option value="' + esc(a.id) + '"' + (view.athleteId === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>';
    }).join('');
    var typeOptions = '<option value="">Tutti i tipi</option>' + C.TYPES.map(function (t) {
      return '<option value="' + t.key + '"' + (view.type === t.key ? ' selected' : '') + '>' + esc(t.label) + '</option>';
    }).join('');
    var integrated = FC.workspace() === 'calendar';
    var chooseMode = '<label class="field"><span>Vista calendario</span><select class="input" data-cal-view>' +
      modes.map(function (mode) {
        return '<option value="' + mode[0] + '"' + (view.mode === mode[0] ? ' selected' : '') + '>' + mode[1] + '</option>';
      }).join('') + '</select></label>';
    var steps = '<div class="calendar-steps">' +
      '<button class="btn sm" aria-label="Periodo precedente" data-cal-shift="-1">‹</button>' +
      '<button class="btn sm" data-cal-today="1">Oggi</button>' +
      '<button class="btn sm" aria-label="Periodo successivo" data-cal-shift="1">›</button></div>';
    var filtersHtml = '<select class="input" data-cal-filter="athlete" aria-label="Atleta">' + athleteOptions + '</select>' +
      '<select class="input" data-cal-filter="type" aria-label="Tipo di evento">' + typeOptions + '</select>';
    var addEvent = '<button class="btn primary" data-cal-new="1">Nuovo evento</button>';
    if (integrated) {
      var selected = (X.state().nutritionReviews || []).find(function (entry) {
        return entry.athleteId === view.athleteId && entry.date === view.anchor && entry.status !== 'approved';
      });
      var action = selected ? '<button class="btn primary" data-review-jump="' +
        esc(selected.athleteId + '|' + selected.date) + '">Rivedi piano</button>' : addEvent;
      return '<div class="calendar-heading"><div><h1>Calendario</h1><p class="calendar-period">' + esc(periodTitle) +
        '</p></div><div class="calendar-heading-actions">' + steps + chooseMode + action + '</div></div>' +
        '<div class="calendar-filters">' + filtersHtml + (selected ? addEvent : '') + '</div>';
    }
    return '<div class="card calendar-toolbar"><div class="card-head">' +
        (integrated ? chooseMode : '<div class="tabs" style="margin:0">' + modes.map(function (m) {
          return '<button data-cal-mode="' + m[0] + '" class="' + (view.mode === m[0] ? 'on' : '') + '">' + m[1] + '</button>';
        }).join('') + '</div>') +
        '<div class="row wrap" style="gap:6px">' +
          '<button class="btn sm ghost" aria-label="Periodo precedente" data-cal-shift="-1">‹</button>' +
          '<button class="btn sm ghost" data-cal-today="1">Oggi</button>' +
          '<button class="btn sm ghost" aria-label="Periodo successivo" data-cal-shift="1">›</button>' +
        '</div>' +
      '</div>' +
      '<div class="row wrap" style="gap:8px">' +
        '<select class="input" style="max-width:220px" data-cal-filter="athlete" aria-label="Atleta">' + athleteOptions + '</select>' +
        '<select class="input" style="max-width:200px" data-cal-filter="type" aria-label="Tipo di evento">' + typeOptions + '</select>' +
        '<button class="btn primary" data-cal-new="1" style="margin-left:auto">Nuovo evento</button>' +
      '</div>' +
      '<p class="hint" style="margin:8px 0 0">Periodo in vista: ' + esc(range().from) + ' → ' + esc(range().to) + '</p>' +
    '</div>';
  }

  /* Cosa manca a una seduta, o cosa è cambiato: è la stessa lettura della
     finestra evento, così in calendario si vede senza aprirla. */
  function flagsOf(occ) {
    if (!window.FCWorkout || !occ) return '';
    return window.FCWorkout.flagsText(window.FCWorkout.sessionFlags(occ, X.today()));
  }

  /* Durata della seduta in formato umano: 75 → «1 h 15′», 45 → «45′».
     Serve alla griglia della settimana (UIX-02: durata confrontata). */
  function durText(m) {
    var v = Math.round(Number(m) || 0);
    if (!(v > 0)) return '';
    var h = Math.floor(v / 60), r = v % 60;
    if (h && r) return h + ' h ' + r + '′';
    if (h) return h + ' h';
    return r + '′';
  }

  /* Una seduta che si ripete si può saltare in una data sola: la ricorrenza
     resta sulle altre date e la seduta d'origine non cambia. Togliendo
     «saltata» la seduta torna da fare come prima. */
  function repeats(occ) {
    return !!(occ && occ.recurrence && occ.recurrence.freq && occ.recurrence.freq !== 'nessuna');
  }

  function skipButton(occ) {
    if (!occ) return '';
    if (occ.skipped) {
      return '<button class="btn sm ghost" data-cal-skip="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) +
        '" data-cal-skip-on="0">Togli saltata</button>';
    }
    if (!repeats(occ)) return '';
    return '<button class="btn sm ghost" data-cal-skip="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) +
      '" data-cal-skip-on="1">Salta</button>';
  }

  function chip(occ) {
    var color = C.typeColor(occ.type);
    var names = (occ.athleteIds || []).slice(0, 2).map(nameOf).filter(Boolean).join(', ');
    var flags = flagsOf(occ);
    return '<button class="cal-chip" data-cal-open="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) + '" draggable="true" ' +
      'style="border-left-color:' + color + '">' +
      '<b>' + (occ.time && !occ.allDay ? esc(occ.time) + ' · ' : '') + esc(occ.title) + '</b>' +
      (occ.skipped ? '<small>saltata</small>' : '') +
      (occ.minutes > 0 ? '<small class="cal-dur">' + esc(durText(occ.minutes)) + '</small>' : '') +
      (names ? '<small>' + esc(names) + (occ.athleteIds.length > 2 ? ' +' + (occ.athleteIds.length - 2) : '') + '</small>' : '') +
      (flags ? '<small>' + esc(flags) + '</small>' : '') +
    '</button>';
  }

  /* Fabbisogno del giorno scelto: viene dal modello di app.js, così il
     calendario e la scheda atleta mostrano gli stessi numeri. */
  function planKcal(date) {
    var plan = planOf(date);
    if (!plan || !plan.title) return 0;
    try {
      var a = athletes().filter(function (x) { return x.id === view.athleteId; })[0];
      var scheme = plans().filter(function (s) { return s && s.id === plan.schemeId; })[0];
      if (!a || !scheme) return 0;
      var day = FC.model.computeDay(a, scheme);
      return day && day.target ? Math.round(day.target) : 0;
    } catch (e) { return 0; }
  }

  /* Riepilogo del mese, come su un calendario vero: eventi, gare e, se è
     scelto un atleta, i giorni di allenamento con il fabbisogno. */
  function monthTotals(weeks, byDate) {
    var month = Number(view.anchor.slice(5, 7));
    var out = { events: 0, races: 0, trainingDays: 0, kcal: 0 };
    weeks.forEach(function (week) {
      week.forEach(function (date) {
        if (Number(date.slice(5, 7)) !== month) return;
        var list = byDate[date] || [];
        out.events += list.length;
        out.races += list.filter(function (occ) { return occ.type === 'gara'; }).length;
        var kcal = planKcal(date);
        if (kcal) { out.trainingDays += 1; out.kcal += kcal; }
      });
    });
    return out;
  }

  function cell(date, byDate) {
    var inMonth = Number(date.slice(5, 7)) === Number(view.anchor.slice(5, 7));
    var isToday = date === X.today();
    var list = byDate[date] || [];
    return '<div class="cal-day' + (inMonth ? '' : ' off') + (isToday ? ' today' : '') + '" data-cal-drop="' + esc(date) + '">' +
      '<span class="cal-num">' + Number(date.slice(8, 10)) + '</span>' +
      planChip(date) +
      list.slice(0, 4).map(chip).join('') +
      (list.length > 4 ? '<small class="hint">+' + (list.length - 4) + '</small>' : '') +
    '</div>';
  }

  function monthView() {
    var weeks = C.monthMatrix(view.anchor);
    var from = weeks[0][0];
    var to = weeks[5][6];
    var occurrences = C.occurrencesIn(events(), from, to, filters()).filter(visible);
    var byDate = {};
    occurrences.forEach(function (occ) {
      (byDate[occ.occurrenceDate] = byDate[occ.occurrenceDate] || []).push(occ);
    });
    var totals = monthTotals(weeks, byDate);
    return '<div class="card"><div class="card-head"><h2>' + esc(C.monthName(view.anchor)) + '</h2>' +
        '<span class="hint" style="margin:0">' + totals.events + (totals.events === 1 ? ' evento' : ' eventi') +
          ' · ' + totals.races + (totals.races === 1 ? ' gara' : ' gare') +
          (totals.trainingDays
            ? ' · ' + totals.trainingDays + ' giorni di allenamento · ' + totals.kcal + ' kcal'
            : (view.athleteId ? ' · nessun piano in questa settimana' : ' · scegli un atleta per il piano')) +
        '</span></div>' +
      (view.athleteId
        ? '<p class="hint" style="margin:0 0 8px">Le schede compaiono nella settimana corrente: la programmazione dell’atleta copre sette giorni, non tutto il mese.</p>'
        : '') +
      '<div class="cal-grid cal-head"><span>sett.</span>' +
        C.WEEKDAYS.map(function (d) { return '<span>' + d + '</span>'; }).join('') + '</div>' +
      weeks.map(function (week) {
        return '<div class="cal-grid cal-week"><span class="cal-weeknum">' + esc(String(C.isoWeek(week[0]))) + '</span>' +
          week.map(function (date) { return cell(date, byDate); }).join('') + '</div>';
      }).join('') +
      '<div class="row wrap" style="gap:10px;margin-top:10px;font-size:11px;color:var(--muted)">' +
        C.TYPES.map(function (t) {
          return '<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;background:' +
            t.color + '"></i>' + esc(t.label) + '</span>';
        }).join('') +
        '<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:4px;background:var(--accent)"></i>piano dell’atleta</span>' +
      '</div>' +
    '</div>';
  }

  function listView() {
    var bounds = range();
    var occurrences = C.occurrencesIn(events(), bounds.from, bounds.to, filters()).filter(visible);
    /* Un giorno con il solo allenamento in programma deve comparire lo stesso. */
    var planDates = [];
    if (view.athleteId) {
      var startDay = C.dayNumber(bounds.from);
      var endDay = C.dayNumber(bounds.to);
      for (var d = startDay; d !== null && d <= endDay; d += 1) {
        var date = C.dateFromDay(d);
        var plan = planOf(date);
        if (plan && plan.title) planDates.push(date);
      }
    }
    if (!occurrences.length && !planDates.length) return '<div class="card"><div class="empty">Nessun evento nel periodo scelto.</div></div>';
    var grouped = {};
    planDates.forEach(function (date) { grouped[date] = grouped[date] || []; });
    occurrences.forEach(function (occ) {
      (grouped[occ.occurrenceDate] = grouped[occ.occurrenceDate] || []).push(occ);
    });
    return Object.keys(grouped).sort().map(function (date) {
      var plan = planOf(date);
      return '<div class="card"><div class="card-head"><h2>' + esc(X.dateLabel ? X.dateLabel(date) : date) + '</h2>' +
          '<span class="chip">' + grouped[date].length + '</span></div>' +
        (plan && plan.title
          ? '<div class="list-row"><div><b>Allenamento: ' + esc(plan.title) + '</b>' +
            '<div class="hint" style="margin:0">dal piano dell’atleta</div></div></div>'
          : '') +
        grouped[date].map(function (occ) {
          var flags = flagsOf(occ);
          return '<div class="list-row"><div><b>' + esc(occ.time || '') + ' ' + esc(occ.title) + '</b>' +
            '<div class="hint" style="margin:0">' + esc(C.typeLabel(occ.type)) +
            (occ.athleteIds.length ? ' · ' + esc(occ.athleteIds.map(nameOf).filter(Boolean).join(', ')) : ' · tutti') +
            (occ.place ? ' · ' + esc(occ.place) : '') +
            (occ.skipped ? ' · saltata' : '') +
            (flags ? ' · ' + esc(flags) : '') + '</div></div>' +
            '<div class="row" style="gap:6px">' +
              /* La seduta pronta per Zwift e per il rullo, senza passare dalla
                 finestra evento. */
              (occ.type === 'allenamento' && occ.minutes && occ.load
                ? '<a class="btn sm ghost" href="/api/calendar/workout.zwo?id=' + encodeURIComponent(occ.id) + '" download>ZWO</a>'
                : '') +
              skipButton(occ) +
              '<button class="btn sm ghost" data-cal-open="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) + '">Apri</button>' +
              '<button class="btn sm ghost" data-cal-move="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) + '">Sposta</button>' +
            '</div></div>';
        }).join('') +
      '</div>';
    }).join('');
  }

  /* Libreria delle sedute e blocchi di periodizzazione, dal calendario.
     La libreria sono le sedute già in calendario, senza doppioni: una seduta si
     ricopia su un altro atleta con una data nuova (e diventa una seduta a sé).
     Il blocco si legge settimana per settimana: non si applica da qui, perché
     un blocco sbagliato è più caro di un click in più. */
  function libraryOf() {
    var seen = {};
    return events().filter(function (event) {
      if (!event || !event.title) return false;
      var key = String(event.title) + '|' + (Number(event.minutes) || 0);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    }).slice(-40).map(function (event) {
      return {
        id: String(event.id),
        title: String(event.title),
        type: String(event.type || 'allenamento'),
        sport: String(event.sport || ''),
        minutes: Number(event.minutes) || 0,
        load: String(event.load || ''),
        note: String(event.note || '')
      };
    });
  }

  function blockPreview() {
    if (!blockRows) return '';
    if (blockRows.error) return '<p class="hint">' + esc(blockRows.error) + '</p>';
    return blockRows.rows.map(function (row) {
      return '<div class="list-row"><div class="grow"><b>Settimana ' + esc(row.week) + '</b>' +
        '<div class="hint" style="margin:0">dal ' + esc(row.startDate) + '</div></div>' +
        '<span class="chip">' + esc(row.role) + '</span></div>';
    }).join('');
  }

  function toolsCard() {
    var rows = libraryOf().map(function (session) {
      return '<div class="list-row"><div class="grow"><b>' + esc(session.title) + '</b>' +
        '<div class="hint" style="margin:0">' + esc(C.typeLabel(session.type)) +
        (session.sport ? ' · ' + esc(session.sport) : '') +
        (session.minutes ? ' · ' + esc(session.minutes) + ' min' : '') +
        (session.load ? ' · ' + esc(session.load) : '') + '</div></div>' +
        '<button class="btn sm" data-cal-copy="' + esc(session.id) + '">Metti in calendario</button></div>';
    }).join('') || '<p class="hint">Nessuna seduta in calendario da riusare: crea un evento e tornerà qui come seduta salvata.</p>';
    return '<div class="card"><div class="card-head"><h2>Libreria e blocchi</h2></div>' +
      '<p class="hint" style="margin:0 0 8px">«Metti in calendario» copia una seduta già fatta sull’atleta scelto e nella data in alto: la copia è una seduta nuova, modificarla non cambia l’originale.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Inizio blocco (lunedì)</span><input class="input" type="date" id="calBlockStart" value="' + esc(view.anchor) + '"></label>' +
        '<label class="field"><span>Settimane del blocco</span><input class="input" type="number" id="calBlockWeeks" value="4" min="1" max="52"></label>' +
      '</div>' +
      '<button class="btn sm" data-cal-block="1">Leggi il blocco</button>' +
      (blockRows ? '<div style="margin-top:10px">' + blockPreview() + '</div>' : '') +
      '<div class="section-title" style="margin:14px 0 6px">Sedute in calendario</div>' + rows +
      '</div>';
  }

  function integratedWeek() {
    var bounds = range();
    var dates = Array.from({ length: 7 }, function (_, index) { return C.addDays(bounds.from, index); });
    var calendar = C.occurrencesIn(events(), bounds.from, bounds.to, filters()).filter(visible);
    var person = athletes().find(function (a) { return a.id === view.athleteId; });
    var revisions = (X.state().nutritionReviews || []).filter(function (row) { return row.athleteId === view.athleteId; });
    var selected = dates.includes(view.anchor) ? view.anchor : dates[0];
    function schemeOn(date) {
      var revision = revisions.find(function (row) { return row.date === date; });
      var plan = planOf(date);
      var schemes = plans();
      var approved = revision && revision.approvedAt && schemes.find(function (sc) { return sc.id === revision.schemeId; });
      return approved || (plan && schemes.find(function (sc) { return sc.id === plan.schemeId; }));
    }
    var header = dates.map(function (date, index) {
      return '<th scope="col"' + (date === X.today() ? ' aria-current="date"' : '') + '>' +
        '<button type="button" class="btn sm" data-cal-inspect="' + esc(date) + '" aria-pressed="' + (date === selected) + '">' +
        esc(FC.DAYS[index] + ' ' + Number(date.slice(-2))) + '</button></th>';
    }).join('');
    var training = dates.map(function (date) {
      var items = calendar.filter(function (row) { return row.occurrenceDate === date; });
      var plan = planOf(date);
      return '<td>' + (items.length ? items.map(chip).join('') :
        plan && plan.title ? '<b>' + esc(plan.title) + '</b>' : '—') + '</td>';
    }).join('');
    /* Carico settimanale della riga Allenamenti: la somma delle durate delle
       sedute in calendario; senza eventi non si inventa un totale. */
    var trainingMin = calendar.reduce(function (sum, row) {
      return sum + (row.occurrenceDate && dates.indexOf(row.occurrenceDate) >= 0 ? (Number(row.minutes) || 0) : 0);
    }, 0);
    var nutrition = dates.map(function (date) {
      if (!person) return '<td>—</td>';
      var revision = revisions.find(function (row) { return row.date === date; });
      var scheme = schemeOn(date);
      var before = revision && revision.before && plans().find(function (entry) { return entry.id === revision.before.schemeId; });
      var target = scheme && FC.model.dayTarget(person, scheme);
      var delta = before && scheme ? Math.round(target - FC.model.dayTarget(person, before)) : 0;
      /* Barre dei macronutrienti nella griglia (UIX-02): ogni barra è il totale
         del giorno rispetto ai valori del fabbisogno, come nel giorno di Oggi. */
      var day = scheme ? FC.model.computeDay(person, scheme) : null;
      var goals = day && FC.model.macroTargets ? FC.model.macroTargets(person, day.target) : null;
      var bars = day && goals ? '<span class="cal-macros" aria-hidden="true">' +
        [['c', day.tot.c, goals.c], ['p', day.tot.p, goals.p], ['f', day.tot.fat, goals.f]].map(function (row) {
          var pct = row[2] > 0 ? Math.max(0, Math.min(100, Math.round(row[1] / row[2] * 100))) : 0;
          return '<i class="cal-macro cal-macro-' + row[0] + '" style="--pct:' + pct + '"></i>';
        }).join('') + '</span>' : '';
      return '<td' + (revision ? ' class="calendar-day-changed"' : '') + '>' +
        (scheme ? '<b class="calendar-energy">' + X.r0(target) + ' kcal</b><small>' + esc(scheme.name) + '</small>' : '—') +
        bars +
        (delta ? '<small class="calendar-delta">' + (delta > 0 ? '+' : '') + X.r0(delta) + ' kcal</small>' : '') +
        (revision ? '<small class="badge">' + (revision.status === 'approved' ? 'Piano approvato' : 'Carico da rivedere') + '</small>' : '') + '</td>';
    }).join('');
    var selectedEvents = calendar.filter(function (row) { return row.occurrenceDate === selected; });
    var selectedPlan = planOf(selected);
    var selectedScheme = person && schemeOn(selected);
    var numbers = selectedScheme && FC.model.computeDay(person, selectedScheme);
    var detail = '<aside class="card integrated-day"><header><h2>' + esc(X.dateLabel(selected)) + '</h2>' +
      (person ? '<p>' + esc(person.name) + '</p>' : '') + '</header><section><h3>In programma</h3>' +
      (selectedEvents.length ? selectedEvents.map(chip).join('') :
        '<p>' + (selectedPlan && selectedPlan.title ? esc(selectedPlan.title) : 'Nessun allenamento in calendario') + '</p>') +
      '</section>' + (numbers ? '<section><h3>Piano alimentare</h3><b>' + X.r0(numbers.target) + ' kcal</b><p>' +
        X.r0(numbers.tot.c) + ' g carboidrati · ' + X.r0(numbers.tot.p) + ' g proteine · ' + X.r0(numbers.tot.fat) + ' g grassi</p></section>' : '') +
      (person && bounds.from === C.startOfWeek(X.today()) ? '<div><button class="btn primary" data-athlete="' + esc(person.id) + '" data-plan-day="' +
        dates.indexOf(selected) + '">Apri il giorno</button></div>' : '') + '</aside>';
    return '<div class="integrated-layout"><section class="card integrated-week"><h2>Allenamenti e nutrizione</h2>' +
      (person ? '' : '<p>Scegli un atleta per affiancare il suo piano alimentare agli eventi.</p>') +
      '<div class="integrated-week-scroll" tabindex="0" role="region" aria-label="Settimana integrata">' +
      '<table><thead><tr><th scope="col">Settimana</th>' + header + '</tr></thead><tbody>' +
      '<tr><th scope="row">Allenamenti' + (trainingMin > 0 ? ' <span class="cal-dur">' + esc(durText(trainingMin)) + '</span>' : '') + '</th>' + training + '</tr><tr><th scope="row">Piano alimentare</th>' +
      nutrition + '</tr></tbody></table></div></section>' + detail + '</div>';
  }

  function render(host) {
    if (!host) return;
    var integrated = FC.workspace() === 'calendar';
    if (!view.modeChosen) view.mode = integrated ? 'settimana' : 'mese';
    var bounds = range();
    var month = new Intl.DateTimeFormat('it-IT', {month:'long', timeZone:'UTC'});
    var date = new Date(view.anchor + 'T12:00:00Z');
    var first = new Date(bounds.from + 'T12:00:00Z');
    var last = new Date(bounds.to + 'T12:00:00Z');
    var periodTitle = view.mode === 'settimana' ?
      first.getUTCDate() + (first.getUTCMonth() === last.getUTCMonth() ? '' : ' ' + month.format(first)) +
      '–' + last.getUTCDate() + ' ' + month.format(last) :
      view.mode === 'giorno' ? X.dateLabel(view.anchor) : month.format(date) + ' ' + date.getUTCFullYear();
    host.innerHTML =
      (integrated ? '' : '<div class="page-head"><div><h1>Calendario</h1>' +
        '<div class="sub">Allenamenti, gare, visite, scadenze e riabilitazione: gli eventi assegnati agli atleti compaiono anche nella loro area, con il promemoria un’ora prima.</div>' +
      '</div></div>') +
      toolbar(periodTitle) +
      (view.mode === 'mese' ? monthView() : integrated && view.mode === 'settimana' ? integratedWeek() : listView()) + toolsCard();
  }

  /* ---------------- finestra evento ---------------- */
  function eventForm(occ) {
    var selected = occ ? occ.athleteIds || [] : (view.athleteId ? [view.athleteId] : []);
    var loads = window.FCWorkout ? window.FCWorkout.LOADS : ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
    var flags = window.FCWorkout && occ ? window.FCWorkout.sessionFlags(occ, X.today()) : [];
    /* Il calendario dell'atleta su Intervals.icu: se ha collegato la chiave
       personale, la seduta può partire da qui e arrivare al suo Garmin. */
    var linkAthlete = occ && occ.athleteIds.length ? X.athleteById(occ.athleteIds[0]) : null;
    var intervalsReady = !!(linkAthlete && linkAthlete.integrations && linkAthlete.integrations.intervals && linkAthlete.integrations.intervals.connected);
    var days = C.WEEKDAYS.map(function (label, index) {
      return '<label class="chan-pill"><input type="checkbox" id="calDay' + index + '"' +
        (occ && occ.recurrence && (occ.recurrence.days || []).indexOf(index) >= 0 ? ' checked' : '') + '> ' + label + '</label>';
    }).join('');
    return '<div class="row between"><div><span class="chip">' + (occ ? 'Modifica' : 'Nuovo') + ' evento</span>' +
        '<h2 style="margin-top:8px">' + esc(occ ? occ.title : 'Evento in calendario') + '</h2></div>' +
        '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      /* Cosa manca alla seduta: si legge qui, prima di salvarla. */
      (flags.length ? '<p class="hint" style="margin:8px 0 0">' + flags.map(function (flag) {
        return '<span class="badge ' + (flag.level === 'bad' ? 'bad' : flag.level === 'warn' ? 'warn' : '') + '" style="margin-right:6px">' + esc(flag.label) + '</span>';
      }).join('') + '</p>' : '') +
      /* Una seduta passata si chiude qui: senza questo pulsante la segnalazione
         «da rivedere» resterebbe per sempre. */
      (occ && flags.some(function (flag) { return flag.code === 'to-review'; })
        ? '<button class="btn sm ghost" data-cal-reviewed="' + esc(occ.id) + '" style="margin-top:8px">Segna come rivista</button>'
        : '') +
      /* Dove è già arrivata: in Intervals.icu, e da lì all'orologio se l'atleta
         ha collegato il suo Garmin. */
      (occ && occ.intervals && occ.intervals.pushedAt
        ? '<p class="hint" style="margin:8px 0 0">In Intervals.icu dal ' + esc(X.when(occ.intervals.pushedAt)) + '.</p>'
        : '') +
      '<div class="grid g2" style="margin-top:12px">' +
        '<label class="field"><span>Titolo</span><input class="input" id="calTitle" value="' + esc(occ ? occ.title : '') + '" placeholder="es. Lungo in bici"></label>' +
        '<label class="field"><span>Tipo</span><select class="input" id="calType">' + C.TYPES.map(function (t) {
          return '<option value="' + t.key + '"' + (occ && occ.type === t.key ? ' selected' : '') + '>' + esc(t.label) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field"><span>Data</span><input class="input" id="calStart" type="date" value="' + esc(occ ? occ.startDate : (view.anchor || X.today())) + '"></label>' +
        '<label class="field"><span>Ora</span><input class="input" id="calTime" type="time" value="' + esc(occ ? (occ.time || '08:00') : '08:00') + '"></label>' +
        /* Durata e carico: i due dati che servono al file ZWO e alla dieta che
           segue il carico. */
        '<label class="field"><span>Durata (minuti)</span><input class="input num" id="calMinutes" type="number" min="0" max="600" step="5" value="' + esc(occ && occ.minutes ? occ.minutes : '') + '"></label>' +
        '<label class="field"><span>Carico</span><select class="input" id="calLoad">' +
          '<option value="">— nessuno —</option>' +
          loads.map(function (load) { return '<option value="' + esc(load) + '"' + (occ && occ.load === load ? ' selected' : '') + '>' + esc(load) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field"><span>Luogo</span><input class="input" id="calPlace" value="' + esc(occ ? occ.place || '' : '') + '"></label>' +
        '<label class="field"><span>Ricorrenza</span><select class="input" id="calFreq">' + C.FREQUENCIES.map(function (f) {
          return '<option value="' + f + '"' + (occ && occ.recurrence && occ.recurrence.freq === f ? ' selected' : '') + '>' + f + '</option>';
        }).join('') + '</select></label>' +
      '</div>' +
      '<div class="section-title">Atleti</div>' +
      '<div class="chan-pills">' + athletes().map(function (a) {
        return '<label class="chan-pill"><input type="checkbox" class="calAthlete" value="' + esc(a.id) + '"' +
          (selected.indexOf(a.id) >= 0 ? ' checked' : '') + '> ' + esc(a.name) + '</label>';
      }).join('') + '</div>' +
      '<div class="section-title">Giorni della ricorrenza settimanale</div>' +
      '<div class="chan-pills">' + days + '</div>' +
      '<label class="field" style="margin-top:10px"><span>Note</span><textarea class="input" id="calNotes" rows="3">' + esc(occ ? occ.notes || '' : '') + '</textarea></label>' +
      '<div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:12px">' +
        /* Il file da caricare sui servizi dell'atleta: Zwift e i rulli leggono ZWO. */
        (occ && occ.type === 'allenamento' && occ.minutes && occ.load
          ? '<a class="btn" href="/api/calendar/workout.zwo?id=' + encodeURIComponent(occ.id) + '" download>Scarica .zwo</a>'
          : '') +
        /* Il calendario dell'atleta su Intervals.icu: da lì la seduta arriva
           all'orologio, se lui ha collegato il Garmin. */
        (occ && occ.type === 'allenamento' && occ.minutes && occ.load && intervalsReady
          ? '<button class="btn ghost" data-cal-intervals="' + esc(occ.id) + '">' +
            (occ.intervals && occ.intervals.pushedAt ? 'Aggiorna Intervals.icu' : 'Invia a Intervals.icu') + '</button>'
          : '') +
        (occ ? '<button class="btn ghost danger" data-cal-delete="' + esc(occ.id) + '">Elimina</button>' : '') +
        '<button class="btn primary" data-cal-save="' + (occ ? esc(occ.id) : '') + '">' + (occ ? 'Salva' : 'Crea evento') + '</button>' +
      '</div>';
  }

  function openEvent(id) {
    var occ = events().find(function (e) { return e.id === id; });
    FC.util.openModal(eventForm(occ || null));
  }

  function saveEvent(id) {
    var athleteIds = [];
    document.querySelectorAll('.calAthlete').forEach(function (input) {
      if (input.checked) athleteIds.push(input.value);
    });
    var days = [];
    C.WEEKDAYS.forEach(function (label, index) {
      var box = X.byId('calDay' + index);
      if (box && box.checked) days.push(index);
    });
    var payload = {
      title: (X.byId('calTitle') || {}).value || 'Evento',
      type: (X.byId('calType') || {}).value || 'allenamento',
      startDate: (X.byId('calStart') || {}).value || X.today(),
      time: (X.byId('calTime') || {}).value || '08:00',
      place: (X.byId('calPlace') || {}).value || '',
      notes: (X.byId('calNotes') || {}).value || '',
      minutes: Number((X.byId('calMinutes') || {}).value || 0),
      load: (X.byId('calLoad') || {}).value || '',
      athleteIds: athleteIds,
      recurrence: {
        freq: (X.byId('calFreq') || {}).value || 'nessuna',
        days: days
      }
    };
    if (id) payload.id = id;
    api(id ? 'PUT' : 'POST', '/api/calendar/events', payload).then(function (r) {
      var s = X.state();
      if (s && s.calendar) {
        s.calendar.events = s.calendar.events || [];
        if (id) {
          s.calendar.events = s.calendar.events.map(function (e) { return e.id === id ? r.event : e; });
        } else {
          s.calendar.events.push(r.event);
        }
      }
      if (r.conflicts && r.conflicts.length) {
        X.toast('Evento salvato · ' + r.conflicts.length + ' sovrapposizioni con altri impegni');
      } else {
        X.toast(id ? 'Evento aggiornato' : 'Evento creato');
      }
      FC.util.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  function moveEvent(element) {
    var id = element.getAttribute('data-cal-move') || element.getAttribute('data-cal-open');
    var date = element.getAttribute('data-cal-date');
    FC.util.openModal(
      '<div class="row between"><h2>Sposta evento</h2><button class="btn ghost" data-close>×</button></div>' +
      '<label class="field" style="margin-top:12px"><span>Nuova data</span><input class="input" id="calMoveDate" type="date" value="' + esc(date || X.today()) + '"></label>' +
      '<label class="field"><span>Ora</span><input class="input" id="calMoveTime" type="time" value=""></label>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn primary" data-cal-move-save="' + esc(id) + '">Sposta</button></div>'
    );
  }

  function applyMove(id) {
    api('POST', '/api/calendar/events/move', {
      id: id,
      startDate: (X.byId('calMoveDate') || {}).value || X.today(),
      time: (X.byId('calMoveTime') || {}).value || ''
    }).then(function (r) {
      var s = X.state();
      if (s && s.calendar) {
        s.calendar.events = (s.calendar.events || []).map(function (e) { return e.id === id ? r.event : e; });
      }
      X.toast('Evento spostato');
      FC.util.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Non spostato', true); });
  }

  function shift(direction) {
    var step = direction > 0 ? 1 : -1;
    if (view.mode === 'giorno') view.anchor = C.addDays(view.anchor, step);
    else if (view.mode === 'settimana') view.anchor = C.addDays(view.anchor, step * 7);
    else {
      /* Il primo del mese si compone come testo: con `new Date(...)` e
         `toISOString()` il fuso del browser riportava al giorno prima, così le
         frecce saltavano un mese (e "avanti" restava fermo). */
      var year = Number(view.anchor.slice(0, 4));
      var month = Number(view.anchor.slice(5, 7)) - 1 + step;
      var y = year + Math.floor(month / 12);
      var m = ((month % 12) + 12) % 12 + 1;
      view.anchor = String(y) + '-' + ('0' + m).slice(-2) + '-01';
    }
    FC.util.render();
  }

  /* ---------------- eventi del calendario ---------------- */
  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;

    var mode = t.closest('[data-cal-mode]');
    if (mode) { view.modeChosen = true; view.mode = mode.getAttribute('data-cal-mode'); FC.util.render(); return; }
    var inspect = t.closest('[data-cal-inspect]');
    if (inspect) {
      view.anchor = inspect.getAttribute('data-cal-inspect');
      FC.util.render();
      var selected = document.querySelector('[data-cal-inspect][aria-pressed="true"]');
      if (selected) selected.focus();
      return;
    }
    var today = t.closest('[data-cal-today]');
    if (today) { view.anchor = X.today(); FC.util.render(); return; }
    var shiftBtn = t.closest('[data-cal-shift]');
    if (shiftBtn) { shift(Number(shiftBtn.getAttribute('data-cal-shift')) || 1); return; }
    var open = t.closest('[data-cal-open]');
    if (open) { openEvent(open.getAttribute('data-cal-open')); return; }
    var move = t.closest('[data-cal-move]');
    if (move) { moveEvent(move); return; }
    var moveSave = t.closest('[data-cal-move-save]');
    if (moveSave) { applyMove(moveSave.getAttribute('data-cal-move-save')); return; }
    var create = t.closest('[data-cal-new]');
    if (create) { openEvent(''); return; }
    /* Anteprima del blocco: si legge, non si applica. */
    var block = t.closest('[data-cal-block]');
    if (block) {
      var startEl = document.getElementById('calBlockStart');
      var weeksEl = document.getElementById('calBlockWeeks');
      blockRows = C.periodizationBlocks(startEl ? startEl.value : view.anchor, {
        weeks: weeksEl ? weeksEl.value : 4,
        loadWeeks: 3
      });
      FC.util.render();
      return;
    }
    /* Copia di una seduta su un altro atleta: la copia è una seduta a sé. */
    var copyBtn = t.closest('[data-cal-copy]');
    if (copyBtn) {
      if (!view.athleteId) { X.toast('Scegli prima l’atleta nel filtro', true); return; }
      var copied = C.sessionLibrary(libraryOf(), 'copia', {
        id: copyBtn.getAttribute('data-cal-copy'),
        eventId: 'ev_' + Date.now().toString(36),
        startDate: view.anchor,
        athleteIds: [view.athleteId]
      });
      if (copied.error) { X.toast(copied.error, true); return; }
      api('POST', '/api/calendar/events', copied.event).then(function (result) {
        var s = X.state();
        if (s && s.calendar && result && result.event) s.calendar.events = (s.calendar.events || []).concat(result.event);
        X.toast('Seduta copiata al ' + view.anchor);
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non copiata', true); });
      return;
    }
    var save = t.closest('[data-cal-save]');
    if (save) { saveEvent(save.getAttribute('data-cal-save') || ''); return; }
    var del = t.closest('[data-cal-delete]');
    if (del) {
      var id = del.getAttribute('data-cal-delete');
      api('DELETE', '/api/calendar/events', { id: id }).then(function () {
        var s = X.state();
        if (s && s.calendar) s.calendar.events = (s.calendar.events || []).filter(function (e) { return e.id !== id; });
        X.toast('Evento eliminato');
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }
    /* Saltare una seduta in una data sola: la ricorrenza resta sulle altre
       date e la seduta d'origine non cambia. Togliendo «saltata» la seduta
       torna da fare come prima. */
    var skipBtn = t.closest('[data-cal-skip]');
    if (skipBtn) {
      var skipId = skipBtn.getAttribute('data-cal-skip');
      var skipDate = skipBtn.getAttribute('data-cal-date');
      var skipOn = skipBtn.getAttribute('data-cal-skip-on') !== '0';
      api('POST', '/api/calendar/events/skip', { id: skipId, date: skipDate, skipped: skipOn }).then(function (result) {
        var s = X.state();
        var found = s && s.calendar
          ? (s.calendar.events || []).find(function (e) { return e.id === skipId; })
          : null;
        if (found && result && result.event) Object.assign(found, result.event);
        X.toast(skipOn ? 'Seduta saltata' : 'Seduta di nuovo da fare');
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non riuscita', true); });
      return;
    }
    /* L'atleta segna la propria seduta come fatta: il sollecito dopo la fine
       non parte più. La data individua l'occorrenza, non tutta la ricorrenza. */
    var doneBtn = t.closest('[data-cal-done]');
    if (doneBtn) {
      var doneId = doneBtn.getAttribute('data-cal-done');
      var doneDate = doneBtn.getAttribute('data-cal-date');
      api('POST', '/api/calendar/events/done', { id: doneId, date: doneDate, done: true }).then(function (result) {
        var s = X.state();
        var found = s && s.calendar
          ? (s.calendar.events || []).find(function (e) { return e.id === doneId; })
          : null;
        if (found && result && result.event) Object.assign(found, result.event);
        X.toast('Seduta segnata come fatta');
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non segnata', true); });
      return;
    }
    /* La seduta passata è stata guardata: si segna, e la segnalazione si spegne. */
    var reviewed = t.closest('[data-cal-reviewed]');    if (reviewed) {
      var reviewedId = reviewed.getAttribute('data-cal-reviewed');
      api('PATCH', '/api/calendar/events', { id: reviewedId, reviewedAt: Date.now() }).then(function (result) {
        var s = X.state();
        var found = s && s.calendar
          ? (s.calendar.events || []).find(function (e) { return e.id === reviewedId; })
          : null;
        if (found) Object.assign(found, (result && result.event) || { reviewedAt: Date.now() });
        X.toast('Seduta rivista');
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non segnata', true); });
      return;
    }
    /* La seduta sul calendario Intervals.icu dell'atleta: da lì arriva
       all'orologio, se lui ha collegato il Garmin. */
    var push = t.closest('[data-cal-intervals]');
    if (push) {
      var pushId = push.getAttribute('data-cal-intervals');
      push.disabled = true;
      push.textContent = 'Invio…';
      api('POST', '/api/calendar/intervals', { id: pushId }).then(function (result) {
        var s = X.state();
        var found = s && s.calendar
          ? (s.calendar.events || []).find(function (e) { return e.id === pushId; })
          : null;
        if (found && result && result.intervals) found.intervals = result.intervals;
        X.toast('Seduta inviata a Intervals.icu');
        FC.util.render();
      }).catch(function (error) {
        push.disabled = false;
        push.textContent = 'Invia a Intervals.icu';
        X.toast((error && error.message) || 'Intervals.icu non raggiungibile', true);
      });
      return;
    }
  });

  document.addEventListener('change', function (event) {
    var t = event.target;
    if (t && t.matches('[data-cal-view]')) {
      view.mode = t.value;
      view.modeChosen = true;
      FC.util.render();
      var control = document.querySelector('[data-cal-view]');
      if (control) control.focus();
      return;
    }
    if (!t || !t.getAttribute) return;
    var filter = t.getAttribute('data-cal-filter');
    if (filter === 'athlete') { view.athleteId = t.value; FC.util.render(); }
    if (filter === 'type') { view.type = t.value; FC.util.render(); }
  });

  /* Trascinamento con il mouse: sul telefono resta il pulsante “Sposta”. */
  document.addEventListener('dragstart', function (event) {
    var chipEl = event.target && event.target.closest ? event.target.closest('[data-cal-open]') : null;
    if (!chipEl) return;
    try {
      event.dataTransfer.setData('text/plain', chipEl.getAttribute('data-cal-open'));
      event.dataTransfer.effectAllowed = 'move';
    } catch (e) { /* trascinamento non disponibile */ }
  });

  document.addEventListener('dragover', function (event) {
    var cell = event.target && event.target.closest ? event.target.closest('[data-cal-drop]') : null;
    if (!cell) return;
    event.preventDefault();
  });

  document.addEventListener('drop', function (event) {
    var cell = event.target && event.target.closest ? event.target.closest('[data-cal-drop]') : null;
    if (!cell) return;
    event.preventDefault();
    var id = '';
    try { id = event.dataTransfer.getData('text/plain'); } catch (e) { id = ''; }
    if (!id) return;
    api('POST', '/api/calendar/events/move', { id: id, startDate: cell.getAttribute('data-cal-drop') })
      .then(function (r) {
        var s = X.state();
        if (s && s.calendar) s.calendar.events = (s.calendar.events || []).map(function (e) { return e.id === id ? r.event : e; });
        X.toast('Evento spostato al ' + cell.getAttribute('data-cal-drop'));
        FC.util.render();
      })
      .catch(function (error) { X.toast((error && error.message) || 'Non spostato', true); });
  });

  /* Prossimi impegni per l'atleta: la stessa vista, in sola lettura. */
  function athleteUpcoming(athlete) {
    if (!athlete) return '';
    var from = X.today();
    var to = C.addDays(from, 14);
    var occurrences = C.occurrencesIn(events(), from, to).filter(function (occ) {
      return !occ.athleteIds.length || occ.athleteIds.indexOf(athlete.id) >= 0;
    }).slice(0, 6);
    if (!occurrences.length) return '';
    return '<div class="card"><div class="card-head"><h2>Prossimi impegni</h2>' +
        '<span class="hint" style="margin:0">prossimi 14 giorni</span></div>' +
      occurrences.map(function (occ) {
        var flags = flagsOf(occ);
        var followUp = C.needsFollowUp && C.needsFollowUp(occ);
        return '<div class="list-row"><div><b>' + esc(X.dateLabel ? X.dateLabel(occ.occurrenceDate) : occ.occurrenceDate) +
          (occ.time ? ' · ' + esc(occ.time) : '') + '</b>' +
          '<div class="hint" style="margin:0">' + esc(occ.title) + ' · ' + esc(C.typeLabel(occ.type)) +
          (occ.skipped ? ' · saltata' : '') +
          (flags ? ' · ' + esc(flags) : '') + '</div></div>' +
          '<div class="row" style="gap:6px">' +
            (occ.type === 'allenamento' && occ.minutes && occ.load
              ? '<a class="btn sm ghost" href="/api/calendar/workout.zwo?id=' + encodeURIComponent(occ.id) + '" download>ZWO</a>'
              : '') +
            (occ.type === 'gara' ? '<span class="chan-pill on">gara</span>' : '<span class="chip">' + esc(C.typeLabel(occ.type)) + '</span>') +
            /* Una seduta saltata resta visibile come «saltata»: «Fatta» non la
               segna e si può togliere «saltata» per farla tornare da fare. */
            (occ.skipped
              ? '<span class="chip">Saltata</span>'
              : (followUp && occ.done
                ? '<span class="chip ok">Fatta</span>'
                : (followUp ? '<button class="btn sm ghost" data-cal-done="' + esc(occ.id) + '" data-cal-date="' + esc(occ.occurrenceDate) + '">Segna come fatta</button>' : ''))) +
            skipButton(occ) +
          '</div>' +
        '</div>';
      }).join('') +
    '</div>';
  }

  window.FCCalendarView = {
    render: render,
    athleteUpcoming: athleteUpcoming
  };
})();
