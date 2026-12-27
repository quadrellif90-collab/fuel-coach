/* Fuel Coach — calendario: eventi degli atleti, ricorrenze semplici,
   promemoria e riepilogo giornaliero del coach. Logica pura e condivisa fra
   server e browser. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCCalendar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TYPES = [
    { key: 'allenamento', label: 'Allenamento', color: 'var(--accent)' },
    { key: 'gara', label: 'Gara', color: 'var(--gold)' },
    { key: 'visita', label: 'Visita medica', color: 'var(--ok)' },
    { key: 'scadenza', label: 'Scadenza', color: 'var(--danger)' },
    { key: 'riabilitazione', label: 'Riabilitazione', color: 'var(--hi)' },
    { key: 'altro', label: 'Altro', color: 'var(--muted)' }
  ];

  var BY_TYPE = {};
  TYPES.forEach(function (t) { BY_TYPE[t.key] = t; });

  /* Priorità di una gara: A è l'obiettivo della stagione, B una gara di
     allenamento, C una partecipazione di contorno. Senza scelta vale B. */
  var RACE_PRIORITIES = [
    { key: 'A', label: 'Obiettivo' },
    { key: 'B', label: 'Allenamento' },
    { key: 'C', label: 'Partecipazione' }
  ];
  var RACE_PRIORITY_BY_KEY = {};
  RACE_PRIORITIES.forEach(function (p) { RACE_PRIORITY_BY_KEY[p.key] = p; });

  function racePriority(value) {
    var key = String(value == null ? '' : value).trim().toUpperCase();
    return RACE_PRIORITY_BY_KEY[key] ? key : 'B';
  }

  function racePriorityLabel(value) {
    return RACE_PRIORITY_BY_KEY[racePriority(value)].label;
  }

  function racePriorityText(value) {
    var key = racePriority(value);
    return 'Priorità ' + key + ' · ' + RACE_PRIORITY_BY_KEY[key].label.toLowerCase();
  }

  var FREQUENCIES = ['nessuna', 'giornaliera', 'settimanale', 'mensile'];
  var WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

  var OCCURRENCE_CAP = 1200;
  var REMINDER_BEFORE_MIN = 60;
  /* Le fasi di una seduta lunga o di una gara: un promemoria un'ora prima,
     l'avvio all'ora prevista e un sollecito dopo la fine, solo se la seduta
     non è ancora segnata come fatta. Ogni fase vale nella sua finestra. */
  var REMINDER_WINDOW_MIN = 45;
  var LONG_SESSION_MIN = 120;
  var ESCALATION_AFTER_MIN = 30;
  var RACE_DEFAULT_MIN = 180;

  function isDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')); }
  function isTime(value) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')); }

  /* Giorni dall'epoca a mezzanotte UTC: il numero è intero e la conversione
     inversa restituisce la stessa data, senza scarti di fuso. */
  function dayNumber(date) {
    if (!isDate(date)) return null;
    var ms = Date.parse(String(date) + 'T00:00:00Z');
    return isFinite(ms) ? Math.round(ms / 86400000) : null;
  }

  function dateFromDay(day) {
    var d = new Date(Number(day) * 86400000);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }

  function addDays(date, days) {
    var day = dayNumber(date);
    if (day === null) return '';
    return dateFromDay(day + Number(days || 0));
  }

  /* 0 = lunedì … 6 = domenica, come il resto dell'app. */
  function weekday(date) {
    var day = dayNumber(date);
    if (day === null) return null;
    return ((day + 3) % 7 + 7) % 7;
  }

  function startOfWeek(date) {
    var wd = weekday(date);
    if (wd === null) return '';
    return addDays(date, -wd);
  }

  /* Numero di settimana ISO 8601 (quello che si vede sui calendari veri).
     Si conta dal giovedì: la settimana 1 è quella che contiene il primo
     giovedì dell'anno. */
  function isoWeek(date) {
    var day = dayNumber(date);
    if (day === null) return null;
    var jan1 = dayNumber(String(date).slice(0, 4) + '-01-01');
    if (jan1 === null) return null;
    var isoWeekday = weekday(date) + 1;
    var dayOfYear = day - jan1 + 1;
    var week = Math.floor((dayOfYear - isoWeekday + 10) / 7);
    if (week < 1) return 1;
    if (week > 53) return 53;
    return week;
  }

  var MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno',
    'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

  function monthName(date) {
    if (!isDate(date)) return '';
    return MONTHS[Number(date.slice(5, 7)) - 1] + ' ' + date.slice(0, 4);
  }

  function monthMatrix(date) {
    if (!isDate(date)) return [];
    var first = String(date).slice(0, 8) + '01';
    var start = startOfWeek(first);
    var weeks = [];
    var cursor = start;
    for (var w = 0; w < 6; w += 1) {
      var row = [];
      for (var d = 0; d < 7; d += 1) {
        row.push(cursor);
        cursor = addDays(cursor, 1);
      }
      weeks.push(row);
    }
    return weeks;
  }

  function minutesOf(time) {
    var match = /^(\d{2}):(\d{2})$/.exec(String(time || ''));
    if (!match) return null;
    return Number(match[1]) * 60 + Number(match[2]);
  }

  /* Istante locale (millisecondi) di una data + ora. */
  function stamp(date, time) {
    if (!isDate(date)) return 0;
    var t = isTime(time) ? String(time) : '08:00';
    var d = new Date(String(date) + 'T' + t + ':00');
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  /* ---------------- validazione ---------------- */
  function cleanEvent(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var startDate = isDate(raw.startDate) ? String(raw.startDate) : (isDate(raw.date) ? String(raw.date) : (isDate(defaultDate) ? defaultDate : ''));
    if (!startDate) return { error: 'data di inizio non valida' };
    var type = String(raw.type || 'allenamento').toLowerCase();
    if (!BY_TYPE[type]) type = 'altro';
    var athleteIds = Array.isArray(raw.athleteIds)
      ? raw.athleteIds.map(function (id) { return String(id).slice(0, 40); }).filter(Boolean).slice(0, 200)
      : (raw.athleteId ? [String(raw.athleteId).slice(0, 40)] : []);
    var recurrence = raw.recurrence && typeof raw.recurrence === 'object' ? raw.recurrence : {};
    var freq = String(recurrence.freq || 'nessuna').toLowerCase();
    if (FREQUENCIES.indexOf(freq) < 0) freq = 'nessuna';
    var days = Array.isArray(recurrence.days)
      ? recurrence.days.map(function (d) { return Number(d); }).filter(function (d) { return d >= 0 && d <= 6; }).slice(0, 7)
      : [];
    if (freq === 'settimanale' && !days.length) days = [weekday(startDate)];
    var dayOfMonth = Math.max(1, Math.min(31, Number(recurrence.dayOfMonth) || Number(startDate.slice(8, 10)) || 1));
    /* Le date delle occorrenze già segnate come fatte: una ricorrenza resta
       aperta sulle altre date. Si conservano solo date vere, senza doppioni. */
    var doneDates = [];
    if (Array.isArray(raw.doneDates)) {
      raw.doneDates.forEach(function (value) {
        var day = String(value || '');
        if (isDate(day) && doneDates.indexOf(day) < 0) doneDates.push(day);
      });
    }
    /* Le date delle occorrenze saltate: la ricorrenza resta come prima e
       salta solo la data segnata. Una data saltata non resta tra le fatte. */
    var skippedDates = [];
    if (Array.isArray(raw.skippedDates)) {
      raw.skippedDates.forEach(function (value) {
        var day = String(value || '');
        if (isDate(day) && skippedDates.indexOf(day) < 0) skippedDates.push(day);
      });
    }
    doneDates = doneDates.filter(function (day) { return skippedDates.indexOf(day) < 0; });
    /* Le occorrenze spostate altrove: la seduta resta una sola, ma in quella
       data non c'è più e compare nella data nuova. */
    var movedDates = [];
    if (Array.isArray(raw.movedDates)) {
      raw.movedDates.forEach(function (value) {
        if (!value || typeof value !== 'object') return;
        var from = String(value.from || '');
        var to = String(value.to || '');
        if (!isDate(from) || !isDate(to) || from === to) return;
        if (movedDates.some(function (move) { return move.from === from; })) return;
        movedDates.push({ from: from, to: to });
      });
    }
    return {
      event: {
        title: String(raw.title || 'Evento').slice(0, 120),
        type: type,
        /* La priorità vale per le gare: A obiettivo, B allenamento,
           C partecipazione. Per gli altri eventi resta vuota. */
        priority: type === 'gara' ? racePriority(raw.priority) : '',
        startDate: startDate,
        endDate: isDate(raw.endDate) && String(raw.endDate) >= startDate ? String(raw.endDate) : startDate,
        time: isTime(raw.time) ? String(raw.time) : '08:00',
        endTime: isTime(raw.endTime) ? String(raw.endTime) : '',
        allDay: !!raw.allDay,
        athleteIds: athleteIds,
        notes: String(raw.notes || '').slice(0, 1000),
        place: String(raw.place || '').slice(0, 120),
        /* La seduta dice anche quanto dura e con quale carico: sono i due dati
           che servono al file ZWO e alla segnalazione «manca qualcosa». */
        minutes: Math.max(0, Math.min(600, Math.round(Number(raw.minutes) || 0))),
        load: String(raw.load || '').slice(0, 20),
        /* Quando il coach ha rivisto una seduta già passata: la segnalazione
           «da rivedere» si spegne e non torna. */
        reviewedAt: Number(raw.reviewedAt) > 0 ? Number(raw.reviewedAt) : 0,
        reminder: raw.reminder === false ? false : true,
        doneDates: doneDates.slice(-400),
        skippedDates: skippedDates.slice(-400),
        movedDates: movedDates.slice(-400),
        recurrence: {
          freq: freq,
          days: days,
          dayOfMonth: dayOfMonth,
          until: isDate(recurrence.until) ? String(recurrence.until) : ''
        }
      }
    };
  }

  /* ---------------- ricorrenze ---------------- */
  function occursOn(event, date) {
    if (!event || !isDate(date) || !isDate(event.startDate)) return false;
    if (date < event.startDate) return false;
    var until = event.recurrence && isDate(event.recurrence.until) ? event.recurrence.until : '';
    if (until && date > until) return false;
    var freq = (event.recurrence && event.recurrence.freq) || 'nessuna';
    if (freq === 'nessuna') return date >= event.startDate && date <= (event.endDate || event.startDate);
    if (freq === 'giornaliera') return true;
    if (freq === 'settimanale') {
      var days = (event.recurrence && event.recurrence.days) || [];
      return days.indexOf(weekday(date)) >= 0;
    }
    if (freq === 'mensile') {
      var wanted = Number((event.recurrence && event.recurrence.dayOfMonth) || Number(event.startDate.slice(8, 10)));
      return Number(date.slice(8, 10)) === wanted;
    }
    return false;
  }

  /* Le occorrenze spostate altrove: `from` è la data che si svuota, `to` la
     data in cui la seduta compare. */
  function movesOf(event) {
    var from = {};
    var to = {};
    var list = event && Array.isArray(event.movedDates) ? event.movedDates : [];
    list.forEach(function (move) {
      if (!move || !isDate(move.from) || !isDate(move.to) || move.from === move.to) return;
      from[move.from] = move.to;
      to[move.to] = move.from;
    });
    return { from: from, to: to };
  }

  /* C'è un'occorrenza in questa data? Conta anche una seduta spostata qui. */
  function hasOccurrence(event, date) {
    if (!event || !isDate(date)) return false;
    var moves = movesOf(event);
    if (moves.to[date]) return true;
    if (moves.from[date]) return false;
    return occursOn(event, date);
  }

  /* Occorrenze in una finestra [from, to]: ogni voce porta la data effettiva,
     così il calendario disegna anche le ricorrenze. Una seduta spostata in
     un'altra data compare lì e non nella data d'origine. */
  function occurrencesIn(events, from, to, filters) {
    var opts = filters || {};
    var list = Array.isArray(events) ? events : [];
    var start = dayNumber(from);
    var end = dayNumber(to);
    if (start === null || end === null || end < start) return [];
    if (end - start > 400) end = start + 400;
    var moves = list.map(function (event) { return movesOf(event); });
    var out = [];
    for (var day = start; day <= end && out.length < OCCURRENCE_CAP; day += 1) {
      var date = dateFromDay(day);
      for (var i = 0; i < list.length; i += 1) {
        var event = list[i];
        if (!event || event.cancelled) continue;
        if (opts.type && event.type !== opts.type) continue;
        if (opts.athleteId && Array.isArray(event.athleteIds) && event.athleteIds.length &&
            event.athleteIds.indexOf(String(opts.athleteId)) < 0) continue;
        if (opts.groupIds && Array.isArray(event.groupIds) && event.groupIds.length && opts.groupIds.length) {
          var shared = event.groupIds.some(function (g) { return opts.groupIds.indexOf(g) >= 0; });
          if (!shared) continue;
        }
        var move = moves[i];
        var movedFrom = move.to[date] || '';
        if (!movedFrom) {
          if (move.from[date]) continue;
          if (!occursOn(event, date)) continue;
        }
        /* Una seduta saltata resta visibile, ma non si segna come fatta. */
        var skipped = Array.isArray(event.skippedDates) && event.skippedDates.indexOf(date) >= 0;
        out.push({
          id: event.id,
          occurrenceDate: date,
          movedFrom: movedFrom,
          title: event.title,
          type: event.type,
          priority: event.type === 'gara' ? racePriority(event.priority) : '',
          time: event.time,
          endTime: event.endTime,
          allDay: event.allDay,
          /* Durata e carico dell'evento viaggiano con l'occorrenza: la griglia
             della settimana e il riepilogo di Scrivania le leggono qui, senza
             ripescare l'evento d'origine. */
          minutes: Number(event.minutes) || 0,
          load: String(event.load || ''),
          athleteIds: event.athleteIds || [],
          place: event.place || '',
          notes: event.notes || '',
          reminder: event.reminder !== false,
          done: !skipped && Array.isArray(event.doneDates) && event.doneDates.indexOf(date) >= 0,
          skipped: skipped,
          recurrence: event.recurrence || { freq: 'nessuna' },
          startDate: event.startDate,
          endDate: event.endDate
        });
      }
    }
    out.sort(function (a, b) {
      if (a.occurrenceDate !== b.occurrenceDate) return a.occurrenceDate < b.occurrenceDate ? -1 : 1;
      return String(a.time || '').localeCompare(String(b.time || ''));
    });
    return out;
  }

  /* Durata in minuti: prima il dato dichiarato, poi l'orario di fine. */
  function durationOf(event) {
    if (!event) return 0;
    var minutes = Number(event.minutes) || 0;
    if (minutes > 0) return Math.min(1440, minutes);
    if (isTime(event.time) && isTime(event.endTime)) {
      var start = minutesOf(event.time);
      var end = minutesOf(event.endTime);
      if (start !== null && end !== null && end > start) return end - start;
    }
    return 0;
  }

  function isLongSession(event) {
    return !!event && event.type === 'allenamento' && durationOf(event) >= LONG_SESSION_MIN;
  }

  function needsFollowUp(event) {
    return !!event && (event.type === 'gara' || isLongSession(event));
  }

  /* Piano gara approvato per l'occorrenza: stessa data, e a pari data si
     preferisce lo stesso titolo e la stessa ora. Senza un piano approvato non
     si inventa niente. */
  function approvedRacePlan(racePlans, occ) {
    var list = Array.isArray(racePlans) ? racePlans : [];
    var date = String(occ && (occ.occurrenceDate || occ.startDate) || '').slice(0, 10);
    if (!isDate(date)) return null;
    var candidates = list.filter(function (plan) {
      return plan && plan.status === 'approved' && String(plan.date || '').slice(0, 10) === date;
    });
    if (!candidates.length) return null;
    var title = String(occ && occ.title || '').trim().toLowerCase();
    var sameTitle = candidates.filter(function (plan) {
      return String(plan.title || '').trim().toLowerCase() === title;
    });
    var pool = sameTitle.length ? sameTitle : candidates;
    if (pool.length === 1) return pool[0];
    var start = String(occ && occ.time || '');
    var sameStart = pool.filter(function (plan) { return String(plan.start || '') === start; });
    if (sameStart.length === 1) return sameStart[0];
    if (!sameTitle.length) return null;
    return pool.slice().sort(function (a, b) {
      return (Number(b.approvedAt) || 0) - (Number(a.approvedAt) || 0) ||
        (Number(b.version) || 0) - (Number(a.version) || 0);
    })[0];
  }

  function racePlanReference(plan) {
    if (!plan || plan.status !== 'approved') return '';
    var title = String(plan.title || '').trim().slice(0, 120);
    if (!title) return '';
    var version = Math.round(Number(plan.version) || 0);
    return 'Piano gara approvato: «' + title + '»' + (version > 0 ? ' v' + version : '');
  }

  /* Fasi dovute di un'occorrenza. Senza `now` restituisce tutte le fasi
     previste; con `now` solo quelle dentro la loro finestra. Il sollecito
     dopo la fine non esiste se la seduta è già segnata come fatta. */
  function reminderStages(occ, now) {
    if (!occ || occ.reminder === false || occ.allDay || occ.skipped) return [];
    var start = stamp(occ.occurrenceDate, occ.time);
    if (!start) return [];
    var stages = [{ stage: 'before', at: start - REMINDER_BEFORE_MIN * 60000 }];
    if (needsFollowUp(occ)) {
      stages.push({ stage: 'start', at: start });
      if (!occ.done) {
        var duration = durationOf(occ);
        if (!(duration > 0) && occ.type === 'gara') duration = RACE_DEFAULT_MIN;
        if (!(duration > 0)) duration = LONG_SESSION_MIN;
        stages.push({ stage: 'escalation', at: start + duration * 60000 + ESCALATION_AFTER_MIN * 60000 });
      }
    }
    var explicit = typeof now === 'number' && isFinite(now);
    return stages.filter(function (stage) {
      if (!explicit) return true;
      return now >= stage.at && now <= stage.at + REMINDER_WINDOW_MIN * 60000;
    });
  }

  function reminderKey(occ, stage, athleteId) {
    var key = String(occ && occ.id || '') + '@' + String(occ && occ.occurrenceDate || '') +
      '@' + String(stage || 'before');
    return athleteId ? key + '@' + String(athleteId) : key;
  }

  function legacyReminderKey(occ) {
    return String(occ && occ.id || '') + '@' + String(occ && occ.occurrenceDate || '');
  }

  /* Sovrapposizioni per lo stesso atleta nello stesso giorno e fascia. */
  function conflicts(candidate, events, ignoreId) {
    if (!candidate || !isDate(candidate.startDate)) return [];
    var list = Array.isArray(events) ? events : [];
    var start = minutesOf(candidate.time);
    if (start === null) return [];
    var end = minutesOf(candidate.endTime);
    if (end === null || end <= start) end = start + 60;
    var mine = candidate.athleteIds || [];
    return list.filter(function (event) {
      if (!event || event.id === ignoreId) return false;
      if (event.startDate !== candidate.startDate) return false;
      var theirs = event.athleteIds || [];
      if (mine.length && theirs.length) {
        var shared = mine.some(function (id) { return theirs.indexOf(id) >= 0; });
        if (!shared) return false;
      }
      var s = minutesOf(event.time);
      if (s === null) return false;
      var e = minutesOf(event.endTime);
      if (e === null || e <= s) e = s + 60;
      return s < end && start < e;
    });
  }

  /* Promemoria: un'ora prima di allenamenti e gare, 30 giorni prima di una
     scadenza. Restituisce le voci da inviare nella finestra richiesta. */
  function remindersBetween(events, fromDate, toDate) {
    var out = [];
    var occurrences = occurrencesIn(events, fromDate, toDate);
    occurrences.forEach(function (occ) {
      var event = events.find(function (e) { return e.id === occ.id; }) || occ;
      if (event.reminder === false || occ.allDay || occ.skipped) return;
      var lead = occ.type === 'scadenza' ? 0 : REMINDER_BEFORE_MIN;
      var at = stamp(occ.occurrenceDate, occ.time) - lead * 60000;
      if (!at) return;
      out.push({
        eventId: occ.id,
        athleteIds: occ.athleteIds || [],
        at: at,
        date: occ.occurrenceDate,
        type: occ.type,
        title: occ.title,
        text: reminderText(occ)
      });
    });
    return out.sort(function (a, b) { return a.at - b.at; });
  }

  function reminderText(occ, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var stage = String(opts.stage || 'before');
    var label = BY_TYPE[occ.type] ? BY_TYPE[occ.type].label.toLowerCase() : 'evento';
    var title = occ.title || label;
    var when = occ.time ? ' alle ' + occ.time : '';
    var planRef = racePlanReference(opts.racePlan);
    var tail = planRef ? ' ' + planRef + '.' : '';
    if (stage === 'start') {
      if (occ.type === 'gara') return 'Gara in partenza: ' + title + when + '.' + tail;
      return 'Seduta in partenza: ' + title + when + '.' + tail;
    }
    if (stage === 'escalation') {
      if (occ.type === 'gara') return 'La gara non è ancora segnata come fatta: ' + title + '. Segnala «Fatta» nell’app.' + tail;
      return 'La seduta non è ancora segnata come fatta: ' + title + '. Segnala «Fatta» nell’app.' + tail;
    }
    return 'Promemoria: ' + title + ' oggi' + when + '.' + tail;
  }

  function coachDigest(events, date, updates) {
    var day = occurrencesIn(events, date, date);
    var lines = [];
    lines.push('Impegni di oggi (' + date + '): ' + (day.length ? day.length : 'nessuno'));
    var racesA = 0;
    var racesOther = 0;
    day.forEach(function (occ) {
      var kind = BY_TYPE[occ.type] ? BY_TYPE[occ.type].label : occ.type;
      var line = '· ';
      if (occ.type === 'gara') {
        var priority = racePriority(occ.priority);
        if (priority === 'A') { racesA += 1; line += '★ '; } else { racesOther += 1; }
        line += (occ.time || '') + ' ' + occ.title + ' · ' + kind + ' · ' + racePriorityText(priority);
      } else {
        line += (occ.time || '') + ' ' + occ.title + ' · ' + kind;
      }
      line += (occ.athleteIds.length ? ' (' + occ.athleteIds.length + ' atleti)' : '');
      lines.push(line);
    });
    /* Le gare A si vedono anche a colpo d'occhio, separate da quelle di
       contorno: nessun'altra decisione viene presa qui. */
    if (racesA || racesOther) {
      lines.push('Gare di oggi: ' + racesA + (racesA === 1 ? ' gara priorità A (obiettivo)' : ' gare priorità A (obiettivo)') +
        (racesOther ? ' · ' + racesOther + (racesOther === 1 ? ' gara di contorno (B o C)' : ' gare di contorno (B o C)') : ''));
    }
    var news = Array.isArray(updates) ? updates.slice(0, 10) : [];
    if (news.length) {
      lines.push('Novità degli atleti:');
      news.forEach(function (row) { lines.push('· ' + row); });
    }
    return lines.join('\n');
  }

  function typeLabel(key) {
    return BY_TYPE[key] ? BY_TYPE[key].label : 'Evento';
  }

  function typeColor(key) {
    return BY_TYPE[key] ? BY_TYPE[key].color : 'var(--muted)';
  }

  /* ---------------- giornate speciali ---------------- */
  /* Un periodo segnato dallo staff (malattia, infortunio, ferie, viaggio,
     riposo o nota): le sedute coperte si spostano dopo il periodo o si
     sospendono come «saltate», secondo la scelta, e l'operazione si può
     annullare. Pasti e piano non cambiano. */
  var SPECIAL_TYPES = [
    { key: 'malattia', label: 'Malattia' },
    { key: 'infortunio', label: 'Infortunio' },
    { key: 'ferie', label: 'Ferie' },
    { key: 'viaggio', label: 'Viaggio' },
    { key: 'riposo', label: 'Riposo' },
    { key: 'nota', label: 'Nota' }
  ];
  var SPECIAL_BY_TYPE = {};
  SPECIAL_TYPES.forEach(function (t) { SPECIAL_BY_TYPE[t.key] = t; });
  var SPECIAL_ACTIONS = [
    { key: 'sposta', label: 'Sposta le sedute dopo il periodo' },
    { key: 'sospendi', label: 'Sospendi le sedute coperte' }
  ];
  var SPECIAL_CHANGE_CAP = 400;

  function specialTypeLabel(key) {
    return SPECIAL_BY_TYPE[key] ? SPECIAL_BY_TYPE[key].label : 'Giornata speciale';
  }

  function cleanSpecialDay(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var type = String(raw.type || '').toLowerCase();
    if (!SPECIAL_BY_TYPE[type]) {
      return { error: 'tipo di giornata speciale non valido: malattia, infortunio, ferie, viaggio, riposo o nota' };
    }
    var from = isDate(raw.from) ? String(raw.from) : (isDate(raw.startDate) ? String(raw.startDate) : '');
    if (!from) return { error: 'data di inizio non valida' };
    var to = isDate(raw.to) ? String(raw.to) : (isDate(raw.endDate) ? String(raw.endDate) : from);
    if (to < from) return { error: 'la data di fine è prima di quella di inizio' };
    var action = String(raw.action || 'sposta').toLowerCase();
    if (action !== 'sposta' && action !== 'sospendi') return { error: 'azione non valida: sposta o sospendi' };
    var athleteIds = Array.isArray(raw.athleteIds)
      ? raw.athleteIds.map(function (id) { return String(id).slice(0, 40); }).filter(Boolean).slice(0, 200)
      : (raw.athleteId ? [String(raw.athleteId).slice(0, 40)] : []);
    return {
      specialDay: {
        type: type,
        label: specialTypeLabel(type),
        from: from,
        to: to,
        action: action,
        note: String(raw.note || raw.notes || '').slice(0, 500),
        athleteIds: athleteIds
      }
    };
  }

  /* La giornata vale per gli atleti indicati, o per tutti se non ne ha. Senza
     filtro (vista dello staff) restano tutte visibili. */
  function specialDayCovers(row, athleteId) {
    if (!row) return false;
    var ids = Array.isArray(row.athleteIds) ? row.athleteIds : [];
    if (!ids.length) return true;
    if (!athleteId) return true;
    return ids.indexOf(String(athleteId)) >= 0;
  }

  function specialDaysFor(specialDays, athleteId) {
    return (Array.isArray(specialDays) ? specialDays : []).filter(function (row) {
      return row && !row.undone && specialDayCovers(row, athleteId);
    });
  }

  function specialDaysOn(specialDays, date, athleteId) {
    if (!isDate(date)) return [];
    return specialDaysFor(specialDays, athleteId).filter(function (row) {
      return row.from <= date && date <= row.to;
    });
  }

  /* Le sedute di allenamento coperte dalla giornata speciale: quelle del
     periodo ancora da fare (non fatte e non già sospese), per gli atleti
     della giornata. */
  function specialDaySessions(events, specialDay) {
    var list = Array.isArray(events) ? events : [];
    var ids = Array.isArray(specialDay && specialDay.athleteIds) ? specialDay.athleteIds : [];
    var out = [];
    list.forEach(function (event) {
      if (!event || event.cancelled || !event.id) return;
      if (event.type !== 'allenamento') return;
      var mine = Array.isArray(event.athleteIds) ? event.athleteIds : [];
      if (ids.length && mine.length && !mine.some(function (id) { return ids.indexOf(id) >= 0; })) return;
      occurrencesIn([event], specialDay.from, specialDay.to).forEach(function (occ) {
        if (occ.done || occ.skipped) return;
        out.push({ event: event, occurrence: occ });
      });
    });
    return out;
  }

  function copyMoves(list) {
    return (Array.isArray(list) ? list : []).map(function (move) {
      return { from: String(move && move.from || ''), to: String(move && move.to || '') };
    });
  }

  function sameList(a, b) {
    var left = Array.isArray(a) ? a : [];
    var right = Array.isArray(b) ? b : [];
    if (left.length !== right.length) return false;
    for (var i = 0; i < left.length; i += 1) {
      if (JSON.stringify(left[i]) !== JSON.stringify(right[i])) return false;
    }
    return true;
  }

  /* Applica la giornata alle sedute coperte: ognuna si sposta della durata del
     periodo (la prima data dopo il periodo, le altre a seguire) oppure si
     sospende come saltata. Registra prima e dopo di ogni seduta toccata, per
     poter annullare. */
  function applySpecialDay(events, specialDay) {
    var list = Array.isArray(events) ? events : [];
    var length = specialDay && isDate(specialDay.from) && isDate(specialDay.to)
      ? dayNumber(specialDay.to) - dayNumber(specialDay.from) + 1
      : 0;
    var covered = length > 0 ? specialDaySessions(list, specialDay) : [];
    var byEvent = {};
    covered.forEach(function (row) {
      var id = row.event.id;
      if (!byEvent[id]) byEvent[id] = [];
      byEvent[id].push(row.occurrence);
    });
    var changes = [];
    var moved = 0;
    var suspended = 0;
    var next = list.map(function (event) {
      var occurrences = event && event.id ? byEvent[event.id] : null;
      if (!occurrences) return event;
      var before = {
        movedDates: Array.isArray(event.movedDates) ? copyMoves(event.movedDates) : null,
        skippedDates: Array.isArray(event.skippedDates) ? event.skippedDates.slice() : null
      };
      var movedDates = before.movedDates ? before.movedDates.slice() : [];
      var skippedDates = before.skippedDates ? before.skippedDates.slice() : [];
      occurrences.forEach(function (occ) {
        if (specialDay.action === 'sospendi') {
          if (skippedDates.indexOf(occ.occurrenceDate) < 0) {
            skippedDates.push(occ.occurrenceDate);
            suspended += 1;
          }
          return;
        }
        var target = addDays(occ.occurrenceDate, length);
        if (!target) return;
        /* Una seduta già spostata qui si sposta ancora: il suo spostamento si
           allunga invece di crearne un secondo. */
        if (occ.movedFrom) {
          var composed = false;
          movedDates.forEach(function (move) {
            if (!composed && move.from === occ.movedFrom && move.to === occ.occurrenceDate) {
              move.to = target;
              composed = true;
              moved += 1;
            }
          });
          if (composed) return;
        }
        if (movedDates.some(function (move) { return move.from === occ.occurrenceDate; })) return;
        movedDates.push({ from: occ.occurrenceDate, to: target });
        moved += 1;
      });
      movedDates.sort(function (a, b) { return a.from < b.from ? -1 : (a.from > b.from ? 1 : 0); });
      skippedDates.sort();
      movedDates = movedDates.slice(-SPECIAL_CHANGE_CAP);
      skippedDates = skippedDates.slice(-SPECIAL_CHANGE_CAP);
      changes.push({
        eventId: event.id,
        before: before,
        after: { movedDates: copyMoves(movedDates), skippedDates: skippedDates.slice() }
      });
      return Object.assign({}, event, { movedDates: movedDates, skippedDates: skippedDates });
    });
    return { events: next, changes: changes, moved: moved, suspended: suspended, sessions: covered.length };
  }

  /* Annulla la giornata: rimette le sedute com'erano. Se nel frattempo il
     calendario è cambiato (spostamenti o salti successivi sulle stesse
     sedute) si ferma e lo dice, senza toccare niente. */
  function undoSpecialDay(events, specialDay) {
    var list = Array.isArray(events) ? events : [];
    var changes = Array.isArray(specialDay && specialDay.changes) ? specialDay.changes : [];
    var byId = {};
    list.forEach(function (event) { if (event && event.id) byId[event.id] = event; });
    for (var i = 0; i < changes.length; i += 1) {
      var change = changes[i] || {};
      var current = byId[change.eventId];
      if (!current) continue;
      var after = change.after || {};
      if (!sameList(current.movedDates, after.movedDates) || !sameList(current.skippedDates, after.skippedDates)) {
        return {
          error: 'il calendario è cambiato dopo la giornata speciale: annulla prima le modifiche successive',
          code: 'calendar-special-changed'
        };
      }
    }
    var next = list.map(function (event) {
      if (!event || !event.id) return event;
      var change = changes.filter(function (row) { return row && row.eventId === event.id; })[0];
      if (!change) return event;
      var updated = Object.assign({}, event);
      var before = change.before || {};
      if (Array.isArray(before.movedDates)) updated.movedDates = copyMoves(before.movedDates);
      else delete updated.movedDates;
      if (Array.isArray(before.skippedDates)) updated.skippedDates = before.skippedDates.slice();
      else delete updated.skippedDates;
      return updated;
    });
    return { events: next, restored: changes.length };
  }

  /* Blocchi di periodizzazione: si dichiara il lunedì di partenza, quante
     settimane di carico e quante in tutto; il risultato è l'elenco delle
     settimane con il loro ruolo, così un blocco si legge prima di applicarlo.
     Un lunedì che non esiste o un blocco assurdo non producono niente. */
  function periodizationBlocks(startDate, options) {
    var opts = options && typeof options === 'object' ? options : {};
    if (!isDate(startDate)) return { error: 'scegli il lunedì di partenza' };
    var weeks = opts.weeks === undefined ? 4 : Math.round(Number(opts.weeks));
    if (!(weeks >= 1) || weeks > 52) return { error: 'un blocco va da 1 a 52 settimane' };
    var load = opts.loadWeeks === undefined ? 3 : Math.round(Number(opts.loadWeeks));
    if (!(load >= 1) || load > weeks) return { error: 'le settimane di carico vanno da 1 al numero di settimane' };
    var raceWeek = opts.raceWeek === true;
    var rows = [];
    for (var index = 0; index < weeks; index += 1) {
      var role = (index + 1) % load === 0 ? 'scarico' : 'carico';
      if (raceWeek && index === weeks - 1) role = 'gara';
      var at = new Date(String(startDate) + 'T12:00:00Z');
      at.setUTCDate(at.getUTCDate() + index * 7);
      rows.push({ week: index + 1, startDate: at.toISOString().slice(0, 10), role: role });
    }
    return { weeks: weeks, loadWeeks: load, rows: rows };
  }

  /* Libreria di sedute: una seduta che si ripete si salva una volta e si
     ricopia su un altro atleta con un identificativo nuovo. La copia è una
     seduta a sé: chi la modifica dopo non cambia l'originale in libreria.
     Salvare richiede un identificativo; copiare richiede data e almeno un
     atleta, altrimenti non si sa dove metterla. */
  function sessionLibrary(library, action, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var rows = Array.isArray(library) ? library.slice() : [];
    var kind = String(action || '');
    if (kind === 'salva') {
      var event = opts.event && typeof opts.event === 'object' ? opts.event : {};
      var title = String(event.title || '').trim().slice(0, 120);
      var id = String(opts.id || '');
      if (!id) return { error: 'manca l’identificativo della seduta' };
      if (!title) return { error: 'la seduta ha bisogno di un titolo' };
      if (rows.length >= 100 && !rows.some(function (row) { return row && row.id === id; })) return { error: 'la libreria è piena: eliminane qualcuna' };
      var session = {
        id: id,
        title: title,
        type: BY_TYPE[String(event.type || '')] ? String(event.type) : 'allenamento',
        sport: String(event.sport || '').slice(0, 40),
        minutes: Math.max(0, Math.min(1440, Math.round(Number(event.minutes) || 0))),
        load: String(event.load || '').slice(0, 20),
        note: String(event.note || '').slice(0, 500)
      };
      return {
        library: rows.filter(function (row) { return row && row.id !== id; }).concat(session).slice(-100),
        session: session
      };
    }
    if (kind === 'elimina') {
      var wanted = String(opts.id || '');
      if (!rows.some(function (row) { return row && row.id === wanted; })) return { error: 'seduta non trovata in libreria' };
      return { library: rows.filter(function (row) { return row && row.id !== wanted; }), removed: wanted };
    }
    if (kind === 'copia') {
      var found = rows.filter(function (row) { return row && row.id === String(opts.id || ''); })[0];
      if (!found) return { error: 'seduta non trovata in libreria' };
      if (!isDate(opts.startDate)) return { error: 'scegli la data della seduta' };
      var athletes = Array.isArray(opts.athleteIds) ? opts.athleteIds.map(String).filter(Boolean).slice(0, 40) : [];
      if (!athletes.length) return { error: 'scegli almeno un atleta' };
      if (!opts.eventId) return { error: 'manca l’identificativo dell’evento' };
      return {
        event: {
          id: String(opts.eventId),
          title: found.title,
          type: found.type,
          sport: found.sport,
          startDate: String(opts.startDate),
          allDay: true,
          athleteIds: athletes,
          minutes: found.minutes,
          load: found.load,
          note: found.note,
          fromLibrary: found.id
        }
      };
    }
    return { error: 'operazione non riconosciuta: salva, copia o elimina' };
  }

  return {
    TYPES: TYPES,
    RACE_PRIORITIES: RACE_PRIORITIES,
    racePriority: racePriority,
    racePriorityLabel: racePriorityLabel,
    racePriorityText: racePriorityText,
    SPECIAL_TYPES: SPECIAL_TYPES,
    SPECIAL_ACTIONS: SPECIAL_ACTIONS,
    sessionLibrary: sessionLibrary,
    periodizationBlocks: periodizationBlocks,
    BY_TYPE: BY_TYPE,
    FREQUENCIES: FREQUENCIES,
    WEEKDAYS: WEEKDAYS,
    OCCURRENCE_CAP: OCCURRENCE_CAP,
    REMINDER_BEFORE_MIN: REMINDER_BEFORE_MIN,
    REMINDER_WINDOW_MIN: REMINDER_WINDOW_MIN,
    LONG_SESSION_MIN: LONG_SESSION_MIN,
    ESCALATION_AFTER_MIN: ESCALATION_AFTER_MIN,
    RACE_DEFAULT_MIN: RACE_DEFAULT_MIN,
    isDate: isDate,
    isTime: isTime,
    dayNumber: dayNumber,
    dateFromDay: dateFromDay,
    addDays: addDays,
    weekday: weekday,
    startOfWeek: startOfWeek,
    isoWeek: isoWeek,
    monthName: monthName,
    MONTHS: MONTHS,
    monthMatrix: monthMatrix,
    minutesOf: minutesOf,
    stamp: stamp,
    cleanEvent: cleanEvent,
    occursOn: occursOn,
    hasOccurrence: hasOccurrence,
    occurrencesIn: occurrencesIn,
    specialTypeLabel: specialTypeLabel,
    cleanSpecialDay: cleanSpecialDay,
    specialDayCovers: specialDayCovers,
    specialDaysFor: specialDaysFor,
    specialDaysOn: specialDaysOn,
    specialDaySessions: specialDaySessions,
    applySpecialDay: applySpecialDay,
    undoSpecialDay: undoSpecialDay,
    durationOf: durationOf,
    isLongSession: isLongSession,
    needsFollowUp: needsFollowUp,
    approvedRacePlan: approvedRacePlan,
    racePlanReference: racePlanReference,
    reminderStages: reminderStages,
    reminderKey: reminderKey,
    legacyReminderKey: legacyReminderKey,
    conflicts: conflicts,
    remindersBetween: remindersBetween,
    reminderText: reminderText,
    coachDigest: coachDigest,
    typeLabel: typeLabel,
    typeColor: typeColor
  };
});
