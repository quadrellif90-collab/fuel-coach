/* Fuel Coach — esami del sangue: catalogo degli analiti, intervalli di
   riferimento per sesso ed età, segnalazione dei valori fuori range e lettura
   di un referto incollato come testo. Logica pura, senza rete. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCBlood = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Gli intervalli sono indicativi per un adulto sportivo e servono a
     evidenziare un valore, non a formulare una diagnosi: il referto del
     laboratorio resta l'unico riferimento. `age` restringe l'intervallo per
     gli atleti giovani o anziani quando cambia davvero. */
  var ANALYTES = [
    { key: 'hemoglobin', label: 'Emoglobina', aliases: ['emoglobina', 'hb', 'hgb'], unit: 'g/dL', male: [13.5, 17.5], female: [12, 15.5] },
    { key: 'hematocrit', label: 'Ematocrito', aliases: ['ematocrito', 'hct'], unit: '%', male: [40, 52], female: [36, 48] },
    { key: 'ferritin', label: 'Ferritina', aliases: ['ferritina'], unit: 'ng/mL', male: [30, 300], female: [15, 150] },
    { key: 'iron', label: 'Sideremia', aliases: ['sideremia', 'ferro'], unit: 'µg/dL', male: [65, 175], female: [50, 170] },
    { key: 'transferrin', label: 'Transferrina', aliases: ['transferrina'], unit: 'mg/dL', male: [200, 360], female: [200, 380] },
    { key: 'vitaminD', label: 'Vitamina D (25-OH)', aliases: ['vitamina d', '25-oh', '25 oh', 'calcidiolo'], unit: 'ng/mL', male: [30, 60], female: [30, 60] },
    { key: 'vitaminB12', label: 'Vitamina B12', aliases: ['vitamina b12', 'b12', 'cobalamina'], unit: 'pg/mL', male: [200, 900], female: [200, 900] },
    { key: 'folate', label: 'Folati', aliases: ['folati', 'acido folico'], unit: 'ng/mL', male: [3, 17], female: [3, 17] },
    { key: 'tsh', label: 'TSH', aliases: ['tsh'], unit: 'µUI/mL', male: [0.4, 4], female: [0.4, 4] },
    { key: 'ft4', label: 'FT4', aliases: ['ft4', 't4 libero'], unit: 'pg/mL', male: [0.8, 1.8], female: [0.8, 1.8] },
    { key: 'creatinine', label: 'Creatinina', aliases: ['creatinina'], unit: 'mg/dL', male: [0.7, 1.3], female: [0.6, 1.1] },
    { key: 'cpk', label: 'CPK', aliases: ['cpk', 'ck', 'creatinfosfochinasi'], unit: 'U/L', male: [30, 300], female: [25, 200] },
    { key: 'sodium', label: 'Sodio', aliases: ['sodio', 'na'], unit: 'mmol/L', male: [135, 145], female: [135, 145] },
    { key: 'potassium', label: 'Potassio', aliases: ['potassio', 'k'], unit: 'mmol/L', male: [3.5, 5.1], female: [3.5, 5.1] },
    { key: 'magnesium', label: 'Magnesio', aliases: ['magnesio', 'mg'], unit: 'mg/dL', male: [1.7, 2.4], female: [1.7, 2.4] },
    { key: 'calcium', label: 'Calcio', aliases: ['calcio', 'ca'], unit: 'mg/dL', male: [8.6, 10.2], female: [8.6, 10.2] },
    { key: 'glucose', label: 'Glicemia', aliases: ['glicemia', 'glucosio'], unit: 'mg/dL', male: [70, 100], female: [70, 100] },
    { key: 'cholesterol', label: 'Colesterolo totale', aliases: ['colesterolo totale', 'colesterolo'], unit: 'mg/dL', male: [120, 200], female: [120, 200] },
    { key: 'hdl', label: 'Colesterolo HDL', aliases: ['hdl'], unit: 'mg/dL', male: [40, 90], female: [50, 100] },
    { key: 'ldl', label: 'Colesterolo LDL', aliases: ['ldl'], unit: 'mg/dL', male: [50, 115], female: [50, 115] },
    { key: 'triglycerides', label: 'Trigliceridi', aliases: ['trigliceridi'], unit: 'mg/dL', male: [50, 150], female: [50, 150] },
    { key: 'crp', label: 'Proteina C reattiva', aliases: ['proteina c reattiva', 'pcr', 'crp'], unit: 'mg/L', male: [0, 5], female: [0, 5] },
    { key: 'testosterone', label: 'Testosterone', aliases: ['testosterone'], unit: 'ng/dL', male: [300, 1000], female: [15, 70] },
    { key: 'cortisol', label: 'Cortisolo', aliases: ['cortisolo'], unit: 'µg/dL', male: [6, 23], female: [6, 23] },
    { key: 'albumin', label: 'Albumina', aliases: ['albumina'], unit: 'g/dL', male: [3.5, 5.2], female: [3.5, 5.2] }
  ];

  var BY_KEY = {};
  var BY_LABEL = {};
  ANALYTES.forEach(function (item) {
    BY_KEY[item.key] = item;
    BY_LABEL[normalizeLabel(item.label)] = item;
    (item.aliases || []).forEach(function (alias) { BY_LABEL[normalizeLabel(alias)] = item; });
  });

  function normalizeLabel(value) {
    return String(value || '')
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var prepared = String(value).replace(/\s/g, '').replace(',', '.');
    var n = Number(prepared);
    return isFinite(n) ? n : null;
  }

  function sexOf(value) {
    var text = String(value || '').toLowerCase();
    if (text === 'm' || text === 'male' || text === 'uomo' || text === 'maschio') return 'male';
    if (text === 'f' || text === 'female' || text === 'donna' || text === 'femmina') return 'female';
    return 'male';
  }

  /* Intervallo di riferimento: per sesso, con una nota per gli anziani dove
     cambia (emoglobina e creatinina sono le più sensibili). */
  function referenceFor(key, sex, age) {
    var analyte = BY_KEY[key];
    if (!analyte) return null;
    var range = (analyte[sexOf(sex)] || analyte.male || [null, null]).slice();
    var years = Number(age) || 0;
    var note = '';
    if (years >= 65) {
      if (key === 'hemoglobin') { range = [range[0] - 0.5, range[1]]; note = 'intervallo allargato dopo i 65 anni'; }
      if (key === 'creatinine') { range = [range[0], range[1] + 0.2]; note = 'intervallo allargato dopo i 65 anni'; }
    }
    if (years && years < 18 && key === 'testosterone') note = 'valori tipici dell’adulto: sotto i 18 anni vale il referto del laboratorio';
    return { low: range[0], high: range[1], unit: analyte.unit, note: note };
  }

  /* 'ok' · 'low' · 'high' · 'critical' (molto distante dall'intervallo).
     La distanza è relativa al limite, non all'ampiezza: un intervallo molto
     largo (ferritina) non deve rendere invisibile un valore dimezzato. */
  function flag(key, value, sex, age) {
    var ref = referenceFor(key, sex, age);
    var n = num(value);
    if (!ref || n === null) return 'ok';
    var low = Number(ref.low);
    var high = Number(ref.high);
    if (n < low) {
      if (low > 0 && n < low * 0.6) return 'critical';
      return 'low';
    }
    if (n > high) {
      if (high > 0 && n > high * 1.5) return 'critical';
      return 'high';
    }
    return 'ok';
  }

  function describeFlag(value) {
    if (value === 'critical') return 'molto fuori intervallo';
    if (value === 'high') return 'sopra l’intervallo';
    if (value === 'low') return 'sotto l’intervallo';
    return 'nella norma';
  }

  /* ---------------- validazione ---------------- */
  function cleanPanel(input, defaultDate) {
    var raw = input && typeof input === 'object' ? input : {};
    var date = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || '')) ? String(raw.date) : (defaultDate || '');
    if (!date) return { error: 'data del prelievo non valida' };
    var values = [];
    var list = Array.isArray(raw.values) ? raw.values.slice(0, 60) : [];
    list.forEach(function (row) {
      if (!row) return;
      var analyte = BY_KEY[String(row.key || '')] || BY_LABEL[normalizeLabel(row.label)];
      if (!analyte) return;
      var value = num(row.value);
      if (value === null) return;
      values.push({ key: analyte.key, label: analyte.label, unit: String(row.unit || analyte.unit).slice(0, 20), value: value });
    });
    if (!values.length) return { error: 'indica almeno un valore riconosciuto' };
    return {
      panel: {
        date: date,
        lab: String(raw.lab || '').slice(0, 120),
        note: String(raw.note || '').slice(0, 600),
        values: values,
        attachmentId: String(raw.attachmentId || '').slice(0, 40)
      }
    };
  }

  /* Legge un referto incollato: una riga per analita, con il valore subito
     dopo il nome ("Emoglobina 14,2 g/dL" oppure "Emoglobina;14,2"). Le righe
     che non si riconoscono vengono restituite a parte, mai perse in silenzio. */
  function parseReport(text) {
    var lines = String(text || '').split(/[\r\n]+/).slice(0, 200);
    var values = [];
    var unknown = [];
    var seen = {};
    lines.forEach(function (line) {
      var trimmed = String(line || '').trim();
      if (trimmed.length < 3) return;
      var parts = trimmed.split(/[;|\t]+/).map(function (p) { return p.trim(); }).filter(function (p) { return p; });
      var label = parts.length > 1 ? parts[0] : '';
      var rest = parts.length > 1 ? parts.slice(1).join(' ') : trimmed;
      if (!label) {
        /* "Emoglobina 14,2 g/dL": il nome sono le parole, il valore il primo numero. */
        var match = /^([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9 .()'/-]*?)\s+([<>]?\s*-?\d+[.,]?\d*)\s*([A-Za-zµ%/]+)?\s*$/.exec(trimmed);
        if (!match) { unknown.push(trimmed); return; }
        label = match[1];
        rest = match[2] + ' ' + (match[3] || '');
      }
      var analyte = BY_LABEL[normalizeLabel(label)];
      if (!analyte) { unknown.push(trimmed); return; }
      var valueMatch = /-?\d+[.,]?\d*/.exec(String(rest).replace(/[<>]/g, ' '));
      if (!valueMatch) { unknown.push(trimmed); return; }
      if (seen[analyte.key]) return;
      seen[analyte.key] = true;
      var unitMatch = /([A-Za-zµ%/]+)\s*$/.exec(String(rest));
      values.push({
        key: analyte.key,
        label: analyte.label,
        unit: unitMatch ? unitMatch[1] : analyte.unit,
        value: num(valueMatch[0])
      });
    });
    return { values: values, unknown: unknown.slice(0, 40) };
  }

  /* Righe pronte per la tabella: valore, intervallo e segnalazione. */
  function evaluate(panel, sex, age) {
    var rows = (panel && Array.isArray(panel.values) ? panel.values : []).map(function (row) {
      var analyte = BY_KEY[row.key];
      var ref = referenceFor(row.key, sex, age);
      return {
        key: row.key,
        label: analyte ? analyte.label : (row.label || row.key),
        unit: row.unit || (analyte ? analyte.unit : ''),
        value: row.value,
        low: ref ? ref.low : null,
        high: ref ? ref.high : null,
        note: ref ? ref.note : '',
        flag: flag(row.key, row.value, sex, age)
      };
    });
    var outOfRange = rows.filter(function (r) { return r.flag !== 'ok'; });
    return { rows: rows, outOfRange: outOfRange, alerts: outOfRange.filter(function (r) { return r.flag === 'critical'; }) };
  }

  function catalog() {
    return ANALYTES.map(function (a) {
      return { key: a.key, label: a.label, unit: a.unit, male: a.male, female: a.female };
    });
  }

  return {
    ANALYTES: ANALYTES,
    BY_KEY: BY_KEY,
    normalizeLabel: normalizeLabel,
    sexOf: sexOf,
    referenceFor: referenceFor,
    flag: flag,
    describeFlag: describeFlag,
    cleanPanel: cleanPanel,
    parseReport: parseReport,
    evaluate: evaluate,
    catalog: catalog
  };
});
