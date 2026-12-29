/* Fuel Coach — diario del ciclo: mestruazioni, sintomi e temperatura basale.
   Logica pura condivisa fra server e browser: nessuna diagnosi, nessuna
   modifica al piano. La fase e la previsione sono stime dichiarate, calcolate
   solo dalle registrazioni dell'atleta (con valori predefiniti dichiarati
   quando lo storico non basta). Nessuna funzione modifica gli ingressi. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCCycle = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SYMPTOMS = [
    { key: 'crampi', label: 'Crampi' },
    { key: 'mal-di-testa', label: 'Mal di testa' },
    { key: 'gonfiore', label: 'Gonfiore' },
    { key: 'stanchezza', label: 'Stanchezza' },
    { key: 'umore', label: 'Sbalzi d’umore' },
    { key: 'mal-di-schiena', label: 'Mal di schiena' },
    { key: 'nausea', label: 'Nausea' },
    { key: 'seno', label: 'Seno sensibile' },
    { key: 'appetito', label: 'Appetito' },
    { key: 'insonnia', label: 'Insonnia' }
  ];

  var DEFAULT_CYCLE_LENGTH = 28;
  var DEFAULT_PERIOD_LENGTH = 5;
  var MIN_CYCLE_LENGTH = 15;
  var MAX_CYCLE_LENGTH = 60;
  var MIN_TEMPERATURE = 34;
  var MAX_TEMPERATURE = 42;
  var DISCLAIMER = 'Previsione indicativa calcolata dalle registrazioni: non è una diagnosi né un metodo contraccettivo. La fase non modifica il piano.';

  function isDate(value) {
    var text = String(value == null ? '' : value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    var ms = Date.parse(text + 'T00:00:00Z');
    if (!isFinite(ms)) return false;
    return new Date(ms).toISOString().slice(0, 10) === text;
  }

  function dayNumber(date) {
    if (!isDate(date)) return null;
    var ms = Date.parse(String(date) + 'T00:00:00Z');
    return isFinite(ms) ? Math.round(ms / 86400000) : null;
  }

  function addDays(date, days) {
    var n = dayNumber(date);
    if (n === null) return '';
    var d = new Date((n + Number(days || 0)) * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function round(value, digits) {
    var factor = Math.pow(10, digits || 0);
    return Math.round(Number(value) * factor) / factor;
  }

  function symptomList(raw) {
    var input = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(',') : []);
    var picked = [];
    input.forEach(function (item) {
      var text = String(item == null ? '' : item).trim().toLowerCase();
      if (!text) return;
      for (var i = 0; i < SYMPTOMS.length; i += 1) {
        if (SYMPTOMS[i].key === text || SYMPTOMS[i].label.toLowerCase() === text) {
          if (picked.indexOf(SYMPTOMS[i].key) < 0) picked.push(SYMPTOMS[i].key);
          return;
        }
      }
    });
    return SYMPTOMS.map(function (s) { return s.key; }).filter(function (key) { return picked.indexOf(key) >= 0; });
  }

  function symptomLabel(key) {
    var wanted = String(key == null ? '' : key);
    for (var i = 0; i < SYMPTOMS.length; i += 1) {
      if (SYMPTOMS[i].key === wanted) return SYMPTOMS[i].label;
    }
    return '';
  }

  /* Valida una voce del diario: data, mestruazioni sì/no, sintomi noti e
     temperatura basale facoltativa (34–42 °C). Almeno un dato deve esserci. */
  function cleanEntry(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var rawDate = raw.date === null || raw.date === undefined ? '' : String(raw.date).trim();
    if (rawDate && !isDate(rawDate)) return { error: 'data non valida' };
    var date = rawDate || (isDate(defaultDate) ? String(defaultDate) : '');
    if (!date) return { error: 'data non valida' };
    var period = raw.period === true || raw.period === 'true' || raw.period === 1 || raw.period === '1' || raw.period === 'on';
    var symptoms = symptomList(raw.symptoms);
    var temperature = null;
    var rawTemp = raw.temperature;
    if (rawTemp !== null && rawTemp !== undefined && String(rawTemp).trim() !== '') {
      var value = Number(String(rawTemp).trim().replace(',', '.'));
      if (!isFinite(value) || value < MIN_TEMPERATURE || value > MAX_TEMPERATURE) {
        return { error: 'temperatura basale non valida: usa tra 34 e 42 °C' };
      }
      temperature = round(value, 2);
    }
    if (!period && !symptoms.length && temperature === null) {
      return { error: 'indica almeno un dato: mestruazioni, sintomi o temperatura basale' };
    }
    return {
      entry: {
        date: date,
        period: period,
        symptoms: symptoms,
        temperature: temperature
      }
    };
  }

  function sortedEntries(entries) {
    return (Array.isArray(entries) ? entries : [])
      .filter(function (row) { return row && isDate(row.date); })
      .slice()
      .sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date)) || (Number(a.at) || 0) - (Number(b.at) || 0);
      });
  }

  /* Blocchi di giorni di mestruazioni consecutivi: servono a stimare la durata
     del periodo e a riconoscere gli inizi del ciclo. Non modifica le voci. */
  function periodBlocks(rows) {
    var seen = {};
    var dates = [];
    rows.forEach(function (row) {
      if (!row || row.period !== true || !isDate(row.date)) return;
      var date = String(row.date);
      if (seen[date]) return;
      seen[date] = true;
      dates.push(date);
    });
    dates.sort();
    var blocks = [];
    dates.forEach(function (date) {
      var day = dayNumber(date);
      var last = blocks[blocks.length - 1];
      if (last && day === dayNumber(last.end) + 1) {
        last.end = date;
        last.length = day - dayNumber(last.start) + 1;
      } else {
        blocks.push({ start: date, end: date, length: 1 });
      }
    });
    return blocks;
  }

  /* Fase e previsione: usa solo le voci fino a oggi. La lunghezza del ciclo è
     la media degli intervalli plausibili tra inizi registrati (15–60 giorni),
     altrimenti 28 giorni dichiarati come stima; la durata del periodo è la
     media dei blocchi di almeno due giorni, altrimenti 5 giorni dichiarati. */
  function analysis(entries, today) {
    var todayDate = isDate(today) ? String(today) : '';
    var empty = {
      today: todayDate,
      entries: 0,
      hasData: false,
      hasPeriod: false,
      lastPeriodStart: '',
      cycleDay: null,
      cycleLength: null,
      cycleLengthEstimated: true,
      periodLength: null,
      periodLengthEstimated: true,
      phase: null,
      phaseLabel: '',
      prediction: null,
      disclaimer: DISCLAIMER
    };
    if (!todayDate) return empty;
    var rows = sortedEntries(entries).filter(function (row) { return String(row.date) <= todayDate; });
    var blocks = periodBlocks(rows);
    empty.entries = rows.length;
    empty.hasData = rows.length > 0;
    if (!blocks.length) return empty;

    var starts = blocks.map(function (block) { return block.start; });
    var intervals = [];
    for (var i = 1; i < starts.length; i += 1) {
      var gap = dayNumber(starts[i]) - dayNumber(starts[i - 1]);
      if (gap >= MIN_CYCLE_LENGTH && gap <= MAX_CYCLE_LENGTH) intervals.push(gap);
    }
    var cycleLength = DEFAULT_CYCLE_LENGTH;
    var cycleLengthEstimated = true;
    if (intervals.length) {
      cycleLength = Math.round(intervals.reduce(function (sum, n) { return sum + n; }, 0) / intervals.length);
      cycleLength = Math.max(MIN_CYCLE_LENGTH, Math.min(MAX_CYCLE_LENGTH, cycleLength));
      cycleLengthEstimated = false;
    }
    var observedPeriods = blocks.filter(function (block) { return block.length >= 2; }).map(function (block) { return block.length; });
    var periodLength = DEFAULT_PERIOD_LENGTH;
    var periodLengthEstimated = true;
    if (observedPeriods.length) {
      periodLength = Math.round(observedPeriods.reduce(function (sum, n) { return sum + n; }, 0) / observedPeriods.length);
      periodLength = Math.max(1, Math.min(10, periodLength));
      periodLengthEstimated = false;
    }

    var lastStart = starts[starts.length - 1];
    var cycleDay = dayNumber(todayDate) - dayNumber(lastStart) + 1;
    var ovulationDay = Math.max(periodLength + 1, cycleLength - 14);
    if (ovulationDay > cycleLength) ovulationDay = cycleLength;
    var phaseKey = 'follicular';
    var phaseLabel = 'Fase follicolare';
    if (cycleDay <= periodLength) {
      phaseKey = 'menstrual';
      phaseLabel = 'Mestruazioni';
    } else if (cycleDay === ovulationDay) {
      phaseKey = 'ovulation';
      phaseLabel = 'Ovulazione';
    } else if (cycleDay > ovulationDay) {
      phaseKey = 'luteal';
      phaseLabel = 'Fase luteale';
    }

    var nextStart = addDays(lastStart, cycleLength);
    while (dayNumber(nextStart) < dayNumber(todayDate)) nextStart = addDays(nextStart, cycleLength);
    var fertileFrom = addDays(nextStart, ovulationDay - 6);
    if (dayNumber(fertileFrom) < dayNumber(nextStart)) fertileFrom = nextStart;
    var fertileTo = addDays(nextStart, ovulationDay);

    empty.hasPeriod = true;
    empty.lastPeriodStart = lastStart;
    empty.cycleDay = cycleDay;
    empty.cycleLength = cycleLength;
    empty.cycleLengthEstimated = cycleLengthEstimated;
    empty.periodLength = periodLength;
    empty.periodLengthEstimated = periodLengthEstimated;
    empty.phase = phaseKey;
    empty.phaseLabel = phaseLabel;
    empty.prediction = {
      nextPeriod: nextStart,
      daysToNextPeriod: dayNumber(nextStart) - dayNumber(todayDate),
      fertileFrom: fertileFrom,
      fertileTo: fertileTo
    };
    return empty;
  }

  return {
    SYMPTOMS: SYMPTOMS,
    DISCLAIMER: DISCLAIMER,
    DEFAULT_CYCLE_LENGTH: DEFAULT_CYCLE_LENGTH,
    DEFAULT_PERIOD_LENGTH: DEFAULT_PERIOD_LENGTH,
    symptomLabel: symptomLabel,
    cleanEntry: cleanEntry,
    sortedEntries: sortedEntries,
    analysis: analysis
  };
});
