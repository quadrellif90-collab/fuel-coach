/* Fuel Coach — diario dell'atleta: una riga per ogni cosa che riguarda
   l'atleta in un giorno (piano di allenamento, pasti, check-in, attività
   sincronizzate, valutazioni e impegni del calendario), con ricerca per data o
   per testo e testo pronto da copiare.
   Logica pura: le date vengono da calendar.js, il resto è ordinamento e filtro.
   Chi disegna (extras-timeline.js) aggiunge i numeri che conosce solo il
   client (kcal del piano), così qui non si duplica il modello. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./calendar.js'));
  else root.FCTimelineBook = factory(root.FCCalendar);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  if (!C) throw new Error('FCTimelineBook richiede calendar.js');

  var KINDS = [
    { key: 'piano', label: 'Piano', icon: '🗓' },
    { key: 'pasto', label: 'Diario alimentare', icon: '🍽' },
    { key: 'checkin', label: 'Check-in', icon: '✅' },
    { key: 'attivita', label: 'Attività', icon: '🏃' },
    { key: 'valutazione', label: 'Valutazione', icon: '📈' },
    { key: 'evento', label: 'Impegno', icon: '📌' }
  ];
  var BY_KIND = {};
  KINDS.forEach(function (k) { BY_KIND[k.key] = k; });

  var MAX_ROWS = 2000;
  var MAX_RANGE_DAYS = 400;

  function text(value) { return String(value == null ? '' : value); }
  function trim(value) { return text(value).trim(); }

  /* Le sette date della settimana che contiene `date` (lunedì → domenica). */
  function weekOf(date) {
    var start = C.startOfWeek(date);
    if (!start) return [];
    var out = [];
    for (var i = 0; i < 7; i += 1) out.push(C.addDays(start, i));
    return out;
  }

  /* Il piano del giorno vale solo per la settimana corrente: `athlete.week` ha
     sette voci e non è una programmazione a lungo termine. Senza questo
     controllo, la stessa scheda verrebbe mostrata su ogni lunedì dell'anno. */
  function planFor(athlete, schemes, date, options) {
    var opts = options || {};
    if (!athlete || !Array.isArray(athlete.week) || !C.isDate(date)) return null;
    var start = C.startOfWeek(opts.today || C.dateFromDay(C.dayNumber(date)));
    if (!start) return null;
    if (date < start || date > C.addDays(start, 6)) return null;
    var wd = C.weekday(date);
    if (wd === null) return null;
    var schemeId = athlete.week[wd];
    if (!schemeId) return null;
    var scheme = (schemes || []).filter(function (s) { return s && s.id === schemeId; })[0];
    return {
      schemeId: schemeId,
      title: scheme ? text(scheme.name) : '',
      weekday: wd
    };
  }

  function dateLabel(date) {
    var wd = C.weekday(date);
    var name = wd === null ? '' : C.WEEKDAYS[wd];
    return name ? name + ' ' + date.slice(8, 10) + '/' + date.slice(5, 7) : date;
  }

  function fullLabel(date) {
    var wd = C.weekday(date);
    var name = wd === null ? '' : C.WEEKDAYS[wd];
    return (name ? name + ' ' : '') + date.slice(8, 10) + '/' + date.slice(5, 7) + '/' + date.slice(0, 4);
  }

  /* Una riga per ogni voce. `kcal` arriva dal client quando lo conosce. */
  function row(kind, date, title, detail, extra) {
    var meta = extra && typeof extra === 'object' ? extra : {};
    return {
      kind: kind,
      kindLabel: BY_KIND[kind] ? BY_KIND[kind].label : kind,
      date: date,
      title: trim(title),
      detail: trim(detail),
      time: trim(meta.time),
      kcal: Number(meta.kcal) || 0,
      id: trim(meta.id),
      link: trim(meta.link)
    };
  }

  function mealsOfDay(entries) {
    var list = Array.isArray(entries) ? entries : [];
    var kcal = 0;
    var names = [];
    list.forEach(function (e) {
      kcal += Number(e && e.kcal) || 0;
      var name = trim(e && (e.foodName || e.name));
      if (name && names.indexOf(name) < 0) names.push(name);
    });
    return { count: list.length, kcal: Math.round(kcal), names: names };
  }

  /* Righe di un atleta fra due date. `events` sono le occorrenze già calcolate
     per l'atleta (calendar.occurrencesIn); `schemes` serve per il nome del
     piano; `planKcal(athlete, date)` è il fabbisogno del giorno, se noto. */
  function rows(input) {
    var opts = input || {};
    var athlete = opts.athlete;
    var from = C.isDate(opts.from) ? opts.from : '';
    var to = C.isDate(opts.to) ? opts.to : '';
    if (!athlete || !from || !to) return [];
    var startDay = C.dayNumber(from);
    var endDay = C.dayNumber(to);
    if (startDay === null || endDay === null || endDay < startDay) return [];
    if (endDay - startDay > MAX_RANGE_DAYS) endDay = startDay + MAX_RANGE_DAYS;

    var out = [];
    var schemes = Array.isArray(opts.schemes) ? opts.schemes : [];
    var events = Array.isArray(opts.events) ? opts.events : [];
    var planKcal = typeof opts.planKcal === 'function' ? opts.planKcal : null;

    for (var day = startDay; day <= endDay && out.length < MAX_ROWS; day += 1) {
      var date = C.dateFromDay(day);

      var plan = planFor(athlete, schemes, date, { today: opts.today });
      if (plan) {
        /* Il dettaglio del piano porta i nomi dei cibi del giorno: senza,
           cercare «pane» non trovava il piano che lo contiene. */
        var planText = typeof opts.planDetail === 'function' ? trim(opts.planDetail(athlete, date)) : '';
        out.push(row('piano', date, plan.title || 'Piano del giorno', planText || 'Allenamento previsto', {
          kcal: planKcal ? planKcal(athlete, date) : 0
        }));
      }

      var foodLog = (Array.isArray(athlete.foodLog) ? athlete.foodLog : []).filter(function (e) {
        return e && e.date === date;
      });
      var meals = mealsOfDay(foodLog);
      if (meals.count) {
        out.push(row('pasto', date, meals.kcal + ' kcal registrate',
          meals.count + (meals.count === 1 ? ' voce' : ' voci') + (meals.names.length ? ': ' + meals.names.slice(0, 4).join(', ') : ''),
          { kcal: meals.kcal }));
      }

      var log = (Array.isArray(athlete.log) ? athlete.log : []).filter(function (e) {
        return e && e.date === date;
      })[0];
      if (log) {
        var parts = [];
        if (log.weight != null) parts.push(log.weight + ' kg');
        if (log.energy != null) parts.push('energia ' + log.energy + '/5');
        if (log.sleepHours != null) parts.push('sonno ' + log.sleepHours + ' h');
        if (log.adherence != null) parts.push('aderenza ' + log.adherence + '%');
        out.push(row('checkin', date, 'Check-in', parts.join(' · ') || trim(log.note), { id: log.id }));
      }

      (Array.isArray(athlete.activities) ? athlete.activities : []).forEach(function (act) {
        if (!act || act.date !== date) return;
        var detail = [];
        if (act.sport) detail.push(act.sport);
        if (act.duration) detail.push(act.duration + ' min');
        if (act.distance) detail.push(act.distance + ' km');
        out.push(row('attivita', date, act.name || 'Attività', detail.join(' · '), {
          id: act.id, link: act.url
        }));
      });

      (Array.isArray(athlete.tests) ? athlete.tests : []).forEach(function (test) {
        if (!test || test.date !== date) return;
        var detail = [];
        if (test.kind) detail.push(test.kind === 'bia' ? 'Bioimpedenziometria' : 'Test di endurance');
        if (test.fatPct != null) detail.push(test.fatPct + '% massa grassa');
        if (test.result != null) detail.push(String(test.result));
        out.push(row('valutazione', date, test.kind === 'bia' ? 'Bioimpedenziometria' : 'Valutazione', detail.join(' · '), { id: test.id }));
      });

      events.forEach(function (occ) {
        if (!occ || occ.occurrenceDate !== date) return;
        var detail = [];
        if (occ.time && !occ.allDay) detail.push(occ.time);
        if (occ.place) detail.push(occ.place);
        out.push(row('evento', date, occ.title || 'Impegno',
          (C.typeLabel(occ.type) + (detail.length ? ' · ' + detail.join(' · ') : '')), {
            time: occ.time, id: occ.id
          }));
      });
    }

    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var order = KINDS.map(function (k) { return k.key; });
      return order.indexOf(a.kind) - order.indexOf(b.kind);
    });
    return out.slice(0, MAX_ROWS);
  }

  /* Ricerca: una data ("2026-11-27", "27/11") oppure testo libero in titolo,
     dettaglio, tipo e data. */
  function search(list, query) {
    var q = trim(query).toLowerCase();
    if (!q) return Array.isArray(list) ? list.slice() : [];
    var needle = q.replace(/^(\d{1,2})\/(\d{1,2})$/, function (all, d, m) {
      return ('0' + d).slice(-2) + '/' + ('0' + m).slice(-2);
    });
    return (Array.isArray(list) ? list : []).filter(function (item) {
      if (!item) return false;
      var haystack = [item.title, item.detail, item.kindLabel, item.date, dateLabel(item.date)]
        .join(' ').toLowerCase();
      return haystack.indexOf(needle) >= 0;
    });
  }

  function groupByDate(list) {
    var groups = [];
    var index = {};
    (Array.isArray(list) ? list : []).forEach(function (item) {
      if (!item || !item.date) return;
      if (!index[item.date]) {
        index[item.date] = { date: item.date, label: fullLabel(item.date), rows: [] };
        groups.push(index[item.date]);
      }
      index[item.date].rows.push(item);
    });
    return groups;
  }

  /* Testo da copiare: un blocco per giorno, così il coach può incollarlo in un
     messaggio senza rifare il giro delle schermate. */
  function toText(list, options) {
    var opts = options || {};
    var groups = groupByDate(list);
    if (!groups.length) return 'Nessuna voce nel periodo scelto.';
    var lines = [];
    if (opts.title) {
      lines.push(opts.title);
      lines.push('Periodo: ' + opts.from + ' → ' + opts.to);
      lines.push('');
    }
    groups.forEach(function (group) {
      lines.push(group.label);
      group.rows.forEach(function (item) {
        var kcal = item.kcal ? ' · ' + item.kcal + ' kcal' : '';
        lines.push('· ' + item.kindLabel + ': ' + item.title + (item.detail ? ' — ' + item.detail : '') + kcal);
      });
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  return {
    KINDS: KINDS,
    BY_KIND: BY_KIND,
    MAX_ROWS: MAX_ROWS,
    MAX_RANGE_DAYS: MAX_RANGE_DAYS,
    weekOf: weekOf,
    planFor: planFor,
    dateLabel: dateLabel,
    fullLabel: fullLabel,
    rows: rows,
    search: search,
    groupByDate: groupByDate,
    toText: toText
  };
});
