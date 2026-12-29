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

  /* ---------------- circonferenze corporee ---------------- */
  /* Le misure corporee personalizzate sono circonferenze (vita, fianchi,
     torace, braccio, coscia, polpaccio o una voce libera) con data, valore e
     unità. Si conservano valori e unità scelti; per trend e differenza si
     converte tutto in centimetri, senza interpretazioni cliniche. */
  var BODY_SITES = [
    { key: 'waist', label: 'Vita' },
    { key: 'hips', label: 'Fianchi' },
    { key: 'chest', label: 'Torace' },
    { key: 'arm', label: 'Braccio' },
    { key: 'thigh', label: 'Coscia' },
    { key: 'calf', label: 'Polpaccio' }
  ];
  var BODY_UNITS = ['cm', 'in'];
  var BODY_MIN_CM = 5;
  var BODY_MAX_CM = 300;

  /* Riconosce un sito noto per chiave o etichetta: `waist` o «Vita». */
  function bodySite(input) {
    var raw = String(input == null ? '' : input).trim().toLowerCase();
    if (!raw) return null;
    for (var i = 0; i < BODY_SITES.length; i += 1) {
      var site = BODY_SITES[i];
      if (site.key === raw || site.label.toLowerCase() === raw) return site;
    }
    return null;
  }

  function cleanBodySite(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var rawSite = raw.site == null ? '' : String(raw.site).trim();
    var rawLabel = raw.label == null ? '' : String(raw.label).trim();
    var known = bodySite(rawSite) || bodySite(rawLabel);
    if (known) return { site: known.key, label: known.label };
    var label = rawLabel || (rawSite.toLowerCase() === 'custom' || rawSite.toLowerCase() === 'altro' ? '' : rawSite);
    if (!label) return { error: 'scegli una circonferenza o indicane il nome' };
    if (label.length > 60) return { error: 'nome della circonferenza troppo lungo' };
    var slug = label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (!slug) return { error: 'nome della circonferenza non valido' };
    return { site: 'c:' + slug.slice(0, 40), label: label.slice(0, 60) };
  }

  function bodyValueCm(value, unit) {
    var raw = value === null || value === undefined ? '' : String(value).replace(',', '.');
    var n = num(raw);
    if (n === null) return null;
    var normalized = String(unit || 'cm').trim().toLowerCase();
    if (BODY_UNITS.indexOf(normalized) < 0) return null;
    return round(normalized === 'in' ? n * 2.54 : n, 1);
  }

  function cleanBodyMeasure(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var rawDate = raw.date === null || raw.date === undefined ? '' : String(raw.date);
    if (rawDate && !isDate(rawDate)) return { error: 'data non valida' };
    var date = rawDate || (isDate(defaultDate) ? String(defaultDate) : '');
    if (!date) return { error: 'data non valida' };
    var site = cleanBodySite(raw);
    if (site.error) return { error: site.error };
    var unit = String(raw.unit === null || raw.unit === undefined || raw.unit === '' ? 'cm' : raw.unit).trim().toLowerCase();
    if (BODY_UNITS.indexOf(unit) < 0) return { error: 'unità non ammessa: usa cm o in' };
    var value = num(String(raw.value === null || raw.value === undefined ? '' : raw.value).replace(',', '.'));
    if (value === null || value <= 0) return { error: 'indica un valore valido per la circonferenza' };
    var cm = bodyValueCm(value, unit);
    if (cm === null || cm < BODY_MIN_CM || cm > BODY_MAX_CM) {
      return { error: 'valore fuori misura: la circonferenza deve stare fra 5 e 300 cm' };
    }
    return {
      measure: {
        date: date,
        site: site.site,
        label: site.label,
        value: round(value, 1),
        unit: unit,
        cm: cm
      }
    };
  }

  /* Ordinamento per data crescente: a parità di data vince l'inserimento più
     recente, così il trend resta cronologico. */
  function sortedBodyMeasures(measures) {
    return (Array.isArray(measures) ? measures : [])
      .filter(function (m) { return m && isDate(m.date) && m.site && num(m.value) !== null; })
      .slice()
      .sort(function (a, b) {
        return String(a.date).localeCompare(String(b.date)) || (Number(a.at) || 0) - (Number(b.at) || 0);
      });
  }

  /* Trend di una circonferenza: punti in cm, ultimo valore, differenza
     rispetto alla misura precedente e variazione dalla prima. Senza almeno due
     misure le differenze restano null, senza inventare valori. */
  function bodyTrend(measures, site) {
    var key = String(site || '');
    var rows = sortedBodyMeasures(measures).filter(function (m) { return m.site === key; });
    var points = [];
    rows.forEach(function (m) {
      var cm = m.cm !== undefined && m.cm !== null ? num(m.cm) : bodyValueCm(m.value, m.unit);
      if (cm === null) cm = bodyValueCm(m.value, m.unit);
      if (cm === null) return;
      points.push({
        date: String(m.date),
        value: Number(m.value),
        unit: String(m.unit || 'cm'),
        cm: round(cm, 1)
      });
    });
    var known = bodySite(key);
    var label = rows.length && rows[0].label ? rows[0].label : (known ? known.label : key);
    if (!points.length) {
      return { site: key, label: label, points: [], latest: null, previous: null, first: null, difference: null, change: null };
    }
    var latest = points[points.length - 1];
    var first = points[0];
    var previous = points.length >= 2 ? points[points.length - 2] : null;
    return {
      site: key,
      label: label,
      points: points,
      latest: latest,
      previous: previous,
      first: first,
      difference: previous ? round(latest.cm - previous.cm, 1) : null,
      change: points.length >= 2 ? round(latest.cm - first.cm, 1) : null
    };
  }

  /* ---------------- foto dei progressi ---------------- */
  /* Una foto dei progressi è un dato di salute: data, nota e il riferimento
     all'allegato già protetto. Solo le date valide entrano; la nota è un
     testo breve, tagliato ai 240 caratteri come le micro-note di salute. */
  function cleanProgressPhoto(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var rawDate = raw.date === null || raw.date === undefined ? '' : String(raw.date);
    if (rawDate && !isDate(rawDate)) return { error: 'data non valida' };
    var date = rawDate || (isDate(defaultDate) ? String(defaultDate) : '');
    if (!date) return { error: 'data non valida' };
    return {
      photo: {
        date: date,
        note: String(raw.note || '').trim().slice(0, 240)
      }
    };
  }

  /* Timeline: dalla data più recente; a parità di data la più nuova. */
  function sortedProgressPhotos(photos) {
    return (Array.isArray(photos) ? photos : [])
      .filter(function (p) { return p && isDate(p.date); })
      .slice()
      .sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date)) || (Number(b.at) || 0) - (Number(a.at) || 0);
      });
  }

  /* Confronto fra due foto: si vedono sempre, anche senza una differenza
     calcolabile; i giorni fra le due date sono un fatto, non un'interpretazione. */
  function compareProgressPhotos(first, second) {
    if (!first || !second) return { ok: false, error: 'servono due foto da confrontare' };
    var days = null;
    if (isDate(first.date) && isDate(second.date)) {
      days = Math.abs(dayNumber(second.date) - dayNumber(first.date));
    }
    return {
      ok: true,
      first: first,
      second: second,
      days: days
    };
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

  /* ---------------- prontezza sulla baseline personale ---------------- */
  /* Confronta i valori di oggi (o di ieri) di HRV, FC a riposo, sonno e
     check-in con la media degli ultimi 30 giorni dell'atleta. Non è una
     diagnosi: ogni componente dice valore, media, giorni della media e, se
     un dato manca, il motivo. Nessun valore viene inventato e nulla viene
     scritto nell'archivio. */
  var READINESS_WINDOW = 30;
  var READINESS_MIN_BASELINE = 3;
  var READINESS_RECENT_DAYS = 1;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function readinessSeries(metrics, checkins, key) {
    var byDate = {};
    (Array.isArray(metrics) ? metrics : []).forEach(function (m) {
      if (!m || !isDate(m.date)) return;
      var value = num(m[key]);
      if (value === null) return;
      byDate[m.date] = value;
    });
    (Array.isArray(checkins) ? checkins : []).forEach(function (c) {
      if (!c || !isDate(c.date)) return;
      var raw = c[key];
      if ((raw === undefined || raw === null || raw === '') && key === 'rhr') raw = c.restingHr;
      if ((raw === undefined || raw === null || raw === '') && key === 'sleep') raw = c.sleepHours;
      var value = num(raw);
      if (value === null) return;
      if (byDate[c.date] === undefined) byDate[c.date] = value;
    });
    return Object.keys(byDate).sort().map(function (date) {
      return { date: date, value: byDate[date] };
    });
  }

  function readinessLatest(series, today) {
    var todayDay = dayNumber(today);
    if (todayDay === null) return null;
    for (var i = series.length - 1; i >= 0; i -= 1) {
      var day = dayNumber(series[i].date);
      if (day === null || day > todayDay) continue;
      if (todayDay - day > READINESS_RECENT_DAYS) return null;
      return series[i];
    }
    return null;
  }

  function readinessBaseline(series, currentDate) {
    var currentDay = dayNumber(currentDate);
    if (currentDay === null) return { value: null, days: 0 };
    var sum = 0;
    var days = 0;
    series.forEach(function (row) {
      var day = dayNumber(row.date);
      if (day === null || day >= currentDay) return;
      if (currentDay - day > READINESS_WINDOW) return;
      sum += row.value;
      days += 1;
    });
    return { value: days ? round(sum / days, 1) : null, days: days };
  }

  function readinessScore(current, baseline, higherIsBetter) {
    if (!baseline) return null;
    var pct = (current - baseline) / baseline * 100;
    if (!higherIsBetter) pct = -pct;
    return Math.round(clamp(50 + pct * (50 / 15), 0, 100));
  }

  function readinessComponent(config, series, today) {
    var row = {
      key: config.key,
      label: config.label,
      unit: config.unit,
      status: 'missing',
      value: null,
      date: '',
      baseline: null,
      baselineDays: 0,
      deltaPct: null,
      score: null,
      reason: ''
    };
    var latest = readinessLatest(series, today);
    if (!latest) {
      row.reason = 'nessun dato negli ultimi 2 giorni';
      return row;
    }
    var baseline = readinessBaseline(series, latest.date);
    row.value = round(latest.value, config.digits || 0);
    row.date = latest.date;
    row.baseline = baseline.value;
    row.baselineDays = baseline.days;
    if (baseline.days < READINESS_MIN_BASELINE || !baseline.value) {
      row.reason = 'servono almeno ' + READINESS_MIN_BASELINE + ' giorni negli ultimi ' + READINESS_WINDOW + ' (trovati ' + baseline.days + ')';
      return row;
    }
    row.deltaPct = Math.round((latest.value - baseline.value) / baseline.value * 100);
    row.score = readinessScore(latest.value, baseline.value, config.higherIsBetter);
    row.status = 'ok';
    return row;
  }

  function readinessCheckinComponent(checkins, today) {
    var row = {
      key: 'checkin',
      label: 'Check-in',
      unit: '',
      status: 'missing',
      date: '',
      energy: null,
      soreness: null,
      score: null,
      reason: ''
    };
    var todayDay = dayNumber(today);
    if (todayDay === null) { row.reason = 'data non valida'; return row; }
    var rows = (Array.isArray(checkins) ? checkins : []).filter(function (c) {
      return c && isDate(c.date);
    }).slice().sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) || (Number(a.at) || 0) - (Number(b.at) || 0);
    });
    var picked = null;
    for (var i = rows.length - 1; i >= 0; i -= 1) {
      var day = dayNumber(rows[i].date);
      if (day === null || day > todayDay) continue;
      if (todayDay - day > READINESS_RECENT_DAYS) break;
      var energy = num(rows[i].energy);
      var soreness = num(rows[i].soreness);
      if ((energy !== null && energy >= 1 && energy <= 5) || (soreness !== null && soreness >= 1 && soreness <= 5)) {
        picked = { date: rows[i].date, energy: energy, soreness: soreness };
        break;
      }
    }
    if (!picked) {
      row.reason = 'nessun check-in negli ultimi 2 giorni';
      return row;
    }
    var scores = [];
    row.date = picked.date;
    if (picked.energy !== null && picked.energy >= 1 && picked.energy <= 5) {
      row.energy = picked.energy;
      scores.push((picked.energy - 1) * 25);
    }
    if (picked.soreness !== null && picked.soreness >= 1 && picked.soreness <= 5) {
      row.soreness = picked.soreness;
      scores.push((5 - picked.soreness) * 25);
    }
    row.score = Math.round(scores.reduce(function (s, v) { return s + v; }, 0) / scores.length);
    row.status = 'ok';
    return row;
  }

  function readinessBand(score) {
    if (score === null || score === undefined) return { key: '', label: 'dati insufficienti' };
    if (score >= 65) return { key: 'above', label: 'sopra la tua media' };
    if (score >= 45) return { key: 'steady', label: 'in linea con la tua media' };
    return { key: 'below', label: 'sotto la tua media' };
  }

  function readiness(metrics, checkins, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var today = isDate(opts.today) ? String(opts.today) : '';
    var components = [
      readinessComponent({ key: 'hrv', label: 'HRV', unit: 'ms', digits: 0, higherIsBetter: true }, readinessSeries(metrics, checkins, 'hrv'), today),
      readinessComponent({ key: 'rhr', label: 'FC a riposo', unit: 'bpm', digits: 0, higherIsBetter: false }, readinessSeries(metrics, checkins, 'rhr'), today),
      readinessComponent({ key: 'sleep', label: 'Sonno', unit: 'h', digits: 1, higherIsBetter: true }, readinessSeries(metrics, checkins, 'sleep'), today),
      readinessCheckinComponent(checkins, today)
    ];
    var scored = components.filter(function (c) { return c.status === 'ok'; });
    var score = scored.length
      ? Math.round(scored.reduce(function (sum, c) { return sum + c.score; }, 0) / scored.length)
      : null;
    var band = readinessBand(score);
    return {
      ok: score !== null,
      score: score,
      band: band.label,
      bandKey: band.key,
      today: today,
      windowDays: READINESS_WINDOW,
      minBaselineDays: READINESS_MIN_BASELINE,
      components: components,
      missing: components.filter(function (c) { return c.status !== 'ok'; }).map(function (c) {
        return { key: c.key, label: c.label, reason: c.reason };
      })
    };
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
    BODY_SITES: BODY_SITES,
    BODY_UNITS: BODY_UNITS,
    cleanBodyMeasure: cleanBodyMeasure,
    bodyValueCm: bodyValueCm,
    sortedBodyMeasures: sortedBodyMeasures,
    bodyTrend: bodyTrend,
    cleanProgressPhoto: cleanProgressPhoto,
    sortedProgressPhotos: sortedProgressPhotos,
    compareProgressPhotos: compareProgressPhotos,
    cleanInjury: cleanInjury,
    activeInjuries: activeInjuries,
    injuryDays: injuryDays,
    cleanVisit: cleanVisit,
    daysUntil: daysUntil,
    upcomingVisits: upcomingVisits,
    expiringVisits: expiringVisits,
    importRows: importRows,
    readiness: readiness,
    READINESS_WINDOW: READINESS_WINDOW,
    READINESS_MIN_BASELINE: READINESS_MIN_BASELINE,
    CHECKIN_CSV_HEADERS: CHECKIN_CSV_HEADERS,
    exportCsv: exportCsv,
    summary: summary
  };
});
