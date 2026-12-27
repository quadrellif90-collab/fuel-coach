/* Fuel Coach — salute dell'atleta: parametri biometrici, infortuni e visite.
   Logica pura e condivisa fra server e browser (come physio.js): il server
   valida e salva, l'interfaccia disegna con le stesse regole. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCHealth = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Ogni parametro ha limiti di plausibilità (oltre i quali il valore è
     quasi certamente un errore di battitura) e un intervallo di riferimento
     fisiologico usato per colorare il grafico e segnalare i valori anomali. */
  var METRICS = [
    { key: 'weight', label: 'Peso', unit: 'kg', min: 25, max: 250, digits: 1, low: null, high: null },
    { key: 'rhr', label: 'FC a riposo', unit: 'bpm', min: 25, max: 150, digits: 0, low: 35, high: 80 },
    { key: 'hrv', label: 'HRV', unit: 'ms', min: 0, max: 300, digits: 0, low: null, high: null },
    { key: 'spo2', label: 'Saturazione', unit: '%', min: 70, max: 100, digits: 0, low: 95, high: 100 },
    { key: 'temp', label: 'Temperatura basale', unit: '°C', min: 34, max: 42, digits: 1, low: 35.5, high: 37.5 },
    { key: 'bpSys', label: 'Pressione sistolica', unit: 'mmHg', min: 60, max: 260, digits: 0, low: 90, high: 140 },
    { key: 'bpDia', label: 'Pressione diastolica', unit: 'mmHg', min: 30, max: 160, digits: 0, low: 55, high: 90 },
    { key: 'sleep', label: 'Sonno', unit: 'h', min: 0, max: 24, digits: 1, low: null, high: null },
    { key: 'recovery', label: 'Recupero', unit: '%', min: 0, max: 100, digits: 0, low: null, high: null },
    { key: 'strain', label: 'Strain', unit: '', min: 0, max: 30, digits: 1, low: null, high: null },
    { key: 'bodyFat', label: 'Grasso corporeo', unit: '%', min: 2, max: 70, digits: 1, low: null, high: null },
    { key: 'leanMass', label: 'Massa magra', unit: 'kg', min: 10, max: 150, digits: 1, low: null, high: null },
    { key: 'glucose', label: 'Glicemia', unit: 'mg/dL', min: 20, max: 600, digits: 0, low: null, high: null },
    { key: 'bodyBattery', label: 'Body Battery', unit: '', min: 0, max: 100, digits: 0, low: null, high: null },
    { key: 'stress', label: 'Stress', unit: '', min: 0, max: 100, digits: 0, low: null, high: null },
    { key: 'hydration', label: 'Idratazione', unit: 'L', min: 0, max: 15, digits: 2, low: null, high: null }
  ];

  var BY_KEY = {};
  METRICS.forEach(function (m) { BY_KEY[m.key] = m; });

  var INJURY_STATUS = ['attivo', 'in recupero', 'risolto'];

  var REGIONS = [
    'Caviglia', 'Ginocchio', 'Anca', 'Bacino', 'Lombare', 'Dorsale', 'Spalla',
    'Gomito', 'Polso', 'Mano', 'Piede', 'Coscia', 'Polpaccio', 'Addome', 'Altro'
  ];

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  function round(value, digits) {
    var factor = Math.pow(10, digits || 0);
    return Math.round(Number(value) * factor) / factor;
  }

  function isDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  }

  /* Giorni dall'epoca: è l'asse x di tutti i grafici (physio.lineChart).
     Si parte da mezzanotte UTC, così il numero è intero e la conversione
     inversa restituisce esattamente la stessa data. */
  function dayNumber(date) {
    if (!isDate(date)) return null;
    var ms = Date.parse(String(date) + 'T00:00:00Z');
    return isFinite(ms) ? Math.round(ms / 86400000) : null;
  }

  function dateFromDay(day) {
    var d = new Date(Number(day) * 86400000);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }

  /* ---------------- valori anomali ---------------- */
  /* 'critical' è riservato ai valori che vanno segnalati subito; 'low' e
     'high' sono fuori dall'intervallo ma non urgenti. */
  function flag(key, value) {
    var metric = BY_KEY[key];
    var n = num(value);
    if (!metric || n === null) return 'ok';
    if (key === 'spo2') {
      if (n < 90) return 'critical';
      if (n < 95) return 'low';
      return 'ok';
    }
    if (key === 'temp') {
      if (n >= 38.5 || n < 35) return 'critical';
      if (n > 37.5 || n < 35.5) return 'high';
      return 'ok';
    }
    if (key === 'bpSys') {
      if (n >= 180 || n < 80) return 'critical';
      if (n > 140) return 'high';
      if (n < 90) return 'low';
      return 'ok';
    }
    if (key === 'bpDia') {
      if (n >= 110 || n < 40) return 'critical';
      if (n > 90) return 'high';
      if (n < 55) return 'low';
      return 'ok';
    }
    if (key === 'rhr') {
      if (n > 110) return 'critical';
      if (n > 80) return 'high';
      if (n > 0 && n < 35) return 'low';
      return 'ok';
    }
    if (metric.low !== null && n < metric.low) return 'low';
    if (metric.high !== null && n > metric.high) return 'high';
    return 'ok';
  }

  /* ---------------- inserimento di un parametro ---------------- */
  function cleanMetric(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var date = isDate(raw.date) ? String(raw.date) : (isDate(defaultDate) ? defaultDate : '');
    if (!date) return { error: 'data non valida' };
    var out = { date: date, note: String(raw.note || '').slice(0, 240), source: String(raw.source || 'manuale').slice(0, 30) };
    var filled = 0;
    METRICS.forEach(function (m) {
      var value = num(raw[m.key]);
      if (value === null) return;
      if (value < m.min || value > m.max) return;
      out[m.key] = round(value, m.digits);
      filled += 1;
    });
    if (!filled) return { error: 'indica almeno un valore (peso, FC a riposo, pressione, HRV, saturazione, temperatura, sonno, recupero o strain)' };
    return { metric: out };
  }

  /* ---------------- serie per i grafici ---------------- */
  function sorted(metrics) {
    return (Array.isArray(metrics) ? metrics : [])
      .filter(function (m) { return m && isDate(m.date); })
      .slice()
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  }

  function series(metrics, key) {
    var out = [];
    sorted(metrics).forEach(function (m) {
      var value = num(m[key]);
      if (value === null) return;
      out.push({ x: dayNumber(m.date), y: value, date: m.date });
    });
    return out;
  }

  function latest(metrics, key) {
    var rows = series(metrics, key);
    return rows.length ? rows[rows.length - 1] : null;
  }

  /* Media mobile: attenua il rumore giorno per giorno senza perdere la
     direzione dell'andamento. */
  function movingAverage(points, window) {
    var size = Math.max(2, Math.min(14, Number(window) || 5));
    var out = [];
    for (var i = 0; i < points.length; i += 1) {
      var from = Math.max(0, i - size + 1);
      var slice = points.slice(from, i + 1);
      var sum = slice.reduce(function (s, p) { return s + Number(p.y || 0); }, 0);
      out.push({ x: points[i].x, y: round(sum / slice.length, 1), date: points[i].date });
    }
    return out;
  }

  /* ---------------- infortuni ---------------- */
  function cleanInjury(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var startDate = isDate(raw.startDate) ? String(raw.startDate) : (isDate(defaultDate) ? defaultDate : '');
    if (!startDate) return { error: 'data di insorgenza non valida' };
    var status = String(raw.status || 'attivo').toLowerCase();
    if (INJURY_STATUS.indexOf(status) < 0) status = 'attivo';
    var returnDate = isDate(raw.returnDate) ? String(raw.returnDate) : '';
    if (status === 'risolto' && !returnDate) returnDate = startDate;
    return {
      injury: {
        startDate: startDate,
        region: String(raw.region || 'Altro').slice(0, 40),
        diagnosis: String(raw.diagnosis || '').slice(0, 240),
        treatment: String(raw.treatment || '').slice(0, 1200),
        status: status,
        returnDate: returnDate,
        schemeIds: Array.isArray(raw.schemeIds) ? raw.schemeIds.slice(0, 12).map(function (id) { return String(id).slice(0, 40); }) : [],
        notes: String(raw.notes || '').slice(0, 600)
      }
    };
  }

  function activeInjuries(injuries) {
    return (Array.isArray(injuries) ? injuries : []).filter(function (i) {
      return i && i.status !== 'risolto';
    });
  }

  function injuryDays(injury, today) {
    if (!injury || !isDate(injury.startDate)) return null;
    var end = isDate(injury.returnDate) ? injury.returnDate : (isDate(today) ? today : '');
    var a = dayNumber(injury.startDate);
    var b = dayNumber(end);
    if (a === null || b === null) return null;
    return Math.max(0, b - a);
  }

  /* ---------------- visite e scadenze ---------------- */
  function cleanVisit(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var date = isDate(raw.date) ? String(raw.date) : (isDate(defaultDate) ? defaultDate : '');
    if (!date) return { error: 'data della visita non valida' };
    return {
      visit: {
        date: date,
        type: String(raw.type || 'Visita medica').slice(0, 80),
        doctor: String(raw.doctor || '').slice(0, 120),
        place: String(raw.place || '').slice(0, 120),
        outcome: String(raw.outcome || '').slice(0, 2000),
        nextDue: isDate(raw.nextDue) ? String(raw.nextDue) : '',
        reminderDays: Math.max(0, Math.min(180, Number(raw.reminderDays) || 30)),
        attachmentId: String(raw.attachmentId || '').slice(0, 40)
      }
    };
  }

  function daysUntil(date, today) {
    var a = dayNumber(date);
    var b = dayNumber(today);
    if (a === null || b === null) return null;
    return a - b;
  }

  /* Visite con un controllo successivo, ordinate per urgenza. */
  function upcomingVisits(visits, today) {
    var list = (Array.isArray(visits) ? visits : [])
      .filter(function (v) { return v && isDate(v.nextDue); })
      .map(function (v) {
        return { visit: v, days: daysUntil(v.nextDue, today) };
      })
      .filter(function (row) { return row.days !== null; })
      .sort(function (a, b) { return a.days - b.days; });
    return list;
  }

  function expiringVisits(visits, today, withinDays) {
    var limit = Number(withinDays) || 30;
    return upcomingVisits(visits, today).filter(function (row) { return row.days <= limit; });
  }

  /* ---------------- import da Apple Health / Health Connect ---------------- */
  /* Accetta righe già normalizzate ({date, weight|rhr|hrv|spo2|temp}) e le
     fonde nelle misure esistenti senza duplicare la stessa data. */
  var IMPORT_KEYS = ['weight', 'rhr', 'hrv', 'spo2', 'temp', 'sleep', 'recovery', 'strain', 'bodyFat', 'leanMass', 'glucose', 'bodyBattery', 'stress', 'hydration'];

  function importRows(metrics, rows, source, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var syncedAt = Number(opts.syncedAt) || 0;
    var existing = sorted(metrics).slice();
    var byDate = {};
    existing.forEach(function (m) { byDate[m.date] = m; });
    var report = { imported: 0, merged: 0, skipped: 0, days: 0 };
    var label = String(source || 'import').slice(0, 30);
    (Array.isArray(rows) ? rows : []).slice(0, 4000).forEach(function (row) {
      if (!row || !isDate(row.date)) { report.skipped += 1; return; }
      var target = byDate[row.date];
      var touched = false;
      IMPORT_KEYS.forEach(function (key) {
        var value = num(row[key]);
        var metric = BY_KEY[key];
        if (value === null || !metric) return;
        if (value < metric.min || value > metric.max) return;
        if (!target) {
          target = { id: '', date: row.date, note: '', source: label };
          byDate[row.date] = target;
          existing.push(target);
          report.days += 1;
        }
        if (target[key] === undefined || target[key] === null) {
          target[key] = round(value, metric.digits);
          touched = true;
        }
      });
      if (!target) { report.skipped += 1; return; }
      if (touched) {
        target.source = target.source && target.source !== 'manuale' ? target.source : label;
        if (syncedAt) target.syncedAt = syncedAt;
        report.imported += 1;
      } else {
        report.merged += 1;
      }
    });
    return { metrics: existing, report: report };
  }

  /* Check-in del periodo in CSV: una riga per check-in, con data, peso,
     sonno, energia e FC a riposo. Si prendono solo i check-in dell'atleta nel
     periodo scelto (AAAA-MM-GG, estremi compresi), ordinati per data;
     l'archivio non si tocca e senza check-in il file porta la sola
     intestazione (count zero). Le attività importate non sono check-in. */
  var CHECKIN_CSV_HEADERS = ['data', 'peso', 'sonno', 'energia', 'fc_a_riposo'];

  function csvCell(value) {
    var text = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
    var guarded = /^[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + guarded.replace(/"/g, '""') + '"';
  }

  function realDate(value) {
    return isDate(value) && dateFromDay(dayNumber(String(value))) === String(value);
  }

  function csvNumber(value, digits) {
    var n = num(value);
    if (n === null) return '';
    return String(round(n, digits || 0));
  }

  function exportCsv(log, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var from = String(opts.from || '');
    var to = String(opts.to || '');
    if (!realDate(from) || !realDate(to)) return { error: 'scegli il periodo da esportare (dal e al, AAAA-MM-GG)' };
    if (to < from) return { error: 'il periodo non è valido: la data finale viene prima di quella iniziale' };
    var list = (Array.isArray(log) ? log : []).filter(function (entry) {
      if (!entry) return false;
      var author = String(entry.author || '');
      if (author === 'upload' || author === 'activity') return false;
      var date = String(entry.date || '').slice(0, 10);
      return realDate(date) && date >= from && date <= to;
    }).slice().sort(function (a, b) {
      return String(a.date || '').slice(0, 10).localeCompare(String(b.date || '').slice(0, 10));
    });
    var lines = [CHECKIN_CSV_HEADERS.join(',')];
    list.forEach(function (entry) {
      lines.push([
        csvCell(String(entry.date || '').slice(0, 10)),
        csvNumber(entry.weight, 1),
        csvNumber(entry.sleepHours, 1),
        csvNumber(entry.energy, 0),
        csvNumber(entry.restingHr, 0)
      ].join(','));
    });
    return { csv: lines.join('\n') + '\n', count: list.length, from: from, to: to };
  }

  /* Unisce la serie clinica e quella dei check-in. Sulla stessa data vince la
     misurazione clinica: il giorno non si duplica e il punto inserito dal coach
     non sparisce quando i check-in sono più numerosi. */
  /* Ogni punto porta `source` ('clinico' o 'check-in') così il grafico può
     disegnare i due tipi di punto in modo diverso. */
  function mergeSeries(clinical, checkins) {
    var byDay = {};
    (clinical || []).forEach(function (point) {
      var x = Number(point && point.x);
      var y = num(point && point.y);
      if (!isFinite(x) || y === null) return;
      byDay[x] = { x: x, y: y, date: point.date || dateFromDay(x), source: 'clinico' };
    });
    (checkins || []).forEach(function (point) {
      var x = Number(point && point.x);
      var y = num(point && point.y);
      if (!isFinite(x) || y === null || byDay[x]) return;
      byDay[x] = { x: x, y: y, date: point.date || dateFromDay(x), source: 'check-in' };
    });
    return Object.keys(byDay).map(function (key) { return byDay[key]; }).sort(function (a, b) { return a.x - b.x; });
  }

  /* ---------------- riepilogo per la scheda ---------------- */
  function summary(metrics, injuries, visits, today) {
    var latestValues = {};
    METRICS.forEach(function (m) {
      var point = latest(metrics, m.key);
      latestValues[m.key] = point ? { value: point.y, date: point.date, flag: flag(m.key, point.y) } : null;
    });
    return {
      metrics: METRICS,
      latest: latestValues,
      alerts: METRICS.map(function (m) {
        var row = latestValues[m.key];
        return row && row.flag !== 'ok' ? { key: m.key, label: m.label, value: row.value, flag: row.flag, date: row.date } : null;
      }).filter(Boolean),
      injuries: activeInjuries(injuries).length,
      visitsDue: expiringVisits(visits, today, 30).length
    };
  }

  return {
    METRICS: METRICS,
    BY_KEY: BY_KEY,
    INJURY_STATUS: INJURY_STATUS,
    REGIONS: REGIONS,
    IMPORT_KEYS: IMPORT_KEYS,
    isDate: isDate,
    dayNumber: dayNumber,
    dateFromDay: dateFromDay,
    flag: flag,
    cleanMetric: cleanMetric,
    sorted: sorted,
    series: series,
    mergeSeries: mergeSeries,
    latest: latest,
    movingAverage: movingAverage,
    cleanInjury: cleanInjury,
    activeInjuries: activeInjuries,
    injuryDays: injuryDays,
    cleanVisit: cleanVisit,
    daysUntil: daysUntil,
    upcomingVisits: upcomingVisits,
    expiringVisits: expiringVisits,
    importRows: importRows,
    CHECKIN_CSV_HEADERS: CHECKIN_CSV_HEADERS,
    exportCsv: exportCsv,
    summary: summary
  };
});
