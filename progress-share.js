/* Fuel Coach — condivisione in sola lettura dei progressi.
   Logica pura condivisa server/browser: l'atleta sceglie le categorie e la
   durata, il link porta un token a scadenza (in archivio resta solo l'impronta)
   e chi lo apre riceve soltanto le categorie scelte, senza poter modificare
   nulla. Il peso esce solo con il consenso ai dati di salute. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FCProgressShare = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var CATEGORIES = [
    {
      key: 'peso',
      label: 'Peso',
      note: 'Ultime misure di peso dai check-in, con data e variazione. Serve il consenso ai dati di salute.'
    },
    {
      key: 'diario',
      label: 'Diario alimentare',
      note: 'Pasti registrati negli ultimi 14 giorni, con grammi e valori nutrizionali.'
    },
    {
      key: 'costanza',
      label: 'Costanza',
      note: 'Giorni con pasti, idratazione e check-in negli ultimi 30 giorni, in soli conteggi.'
    }
  ];
  var CATEGORY_KEYS = ['peso', 'diario', 'costanza'];
  var DURATIONS = [
    { days: 1, label: '24 ore' },
    { days: 7, label: '7 giorni' },
    { days: 30, label: '30 giorni' }
  ];
  var DURATION_DAYS = [1, 7, 30];
  var MAX_SHARES = 20;
  var KEEP_DAYS = 30;
  var DIARY_DAYS = 14;
  var DIARY_MAX_ENTRIES = 80;
  var WEIGHT_MAX_POINTS = 60;
  var COSTANZA_DAYS = 30;
  var SHORT_DAYS = 7;
  var PAGE_PATH = '/progress.html';
  var PUBLIC_NOTE = 'Condivisione in sola lettura: chi apre il link vede solo le categorie scelte e non può modificare nulla.';

  function isDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  }
  function num(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function round1(value) {
    return Math.round(Number(value) * 10) / 10;
  }
  function shiftDate(date, delta) {
    if (!isDate(date)) return '';
    var at = new Date(String(date) + 'T00:00:00Z');
    at.setUTCDate(at.getUTCDate() + delta);
    return at.toISOString().slice(0, 10);
  }
  function nodeCrypto() {
    try {
      if (typeof require === 'function') return require('crypto');
    } catch (e) { /* browser */ }
    return null;
  }
  function generateToken() {
    var c = nodeCrypto();
    if (!c) return '';
    return 'ps_' + c.randomBytes(24).toString('base64url');
  }
  function hashToken(token) {
    var c = nodeCrypto();
    if (!c) return '';
    return c.createHash('sha256').update('fuel-progress-share:' + String(token || '')).digest('hex');
  }
  function categoryOf(key) {
    var wanted = String(key || '').trim().toLowerCase();
    for (var i = 0; i < CATEGORIES.length; i += 1) {
      if (CATEGORIES[i].key === wanted) return CATEGORIES[i];
    }
    return null;
  }
  function categoryLabel(key) {
    var row = categoryOf(key);
    return row ? row.label : String(key || '');
  }
  function cleanInput(input) {
    var raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
    var requested = Array.isArray(raw.categories) ? raw.categories : [];
    var categories = [];
    requested.forEach(function (key) {
      var wanted = String(key || '').trim().toLowerCase();
      if (CATEGORY_KEYS.indexOf(wanted) >= 0 && categories.indexOf(wanted) < 0) categories.push(wanted);
    });
    if (!categories.length) return { error: 'scegli almeno una categoria da condividere (peso, diario o costanza)' };
    var days = Number(raw.days);
    if (DURATION_DAYS.indexOf(days) < 0) return { error: 'durata non valida: scegli 24 ore, 7 giorni o 30 giorni' };
    return { share: { categories: categories, days: days } };
  }
  function cleanStored(input) {
    var raw = input && typeof input === 'object' && !Array.isArray(input) ? input : null;
    if (!raw) return null;
    var id = String(raw.id || '').trim().slice(0, 60);
    var athleteId = String(raw.athleteId || '').trim().slice(0, 60);
    var tokenHash = String(raw.tokenHash || '').trim().toLowerCase();
    var cleaned = cleanInput({ categories: raw.categories, days: raw.days });
    if (!id || !athleteId || !/^[a-f0-9]{64}$/.test(tokenHash) || cleaned.error) return null;
    var createdAt = Number(raw.createdAt) > 0 ? Number(raw.createdAt) : Date.now();
    var expiresAt = Number(raw.expiresAt) > 0 ? Number(raw.expiresAt) : createdAt + cleaned.share.days * 86400000;
    var revokedAt = Number(raw.revokedAt) > 0 ? Number(raw.revokedAt) : 0;
    return {
      id: id,
      athleteId: athleteId,
      tokenHash: tokenHash,
      categories: cleaned.share.categories,
      days: cleaned.share.days,
      createdAt: createdAt,
      expiresAt: expiresAt,
      revokedAt: revokedAt
    };
  }
  function statusOf(share, now) {
    if (!share) return 'revoked';
    var at = Number(now) || Date.now();
    if (Number(share.revokedAt) > 0) return 'revoked';
    if (!(Number(share.expiresAt) > at)) return 'expired';
    return 'active';
  }
  function statusLabel(value) {
    if (value === 'expired') return 'scaduto';
    if (value === 'revoked') return 'revocato';
    return 'attivo';
  }
  function publicView(share, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var now = Number(opts.now) || Date.now();
    var state = statusOf(share, now);
    return {
      id: share.id,
      categories: (share.categories || []).slice(),
      categoryLabels: (share.categories || []).map(categoryLabel),
      days: share.days,
      createdAt: share.createdAt,
      expiresAt: share.expiresAt,
      revokedAt: share.revokedAt || 0,
      status: state,
      statusLabel: statusLabel(state)
    };
  }
  /* Tiene le condivisioni attive e, per un mese, quelle scadute o revocate:
     dopo non servono più e non devono gonfiare l'archivio. */
  function prune(list, now) {
    if (!Array.isArray(list)) return [];
    var at = Number(now) || Date.now();
    var cutoff = at - KEEP_DAYS * 86400000;
    return list.map(cleanStored).filter(Boolean).filter(function (row) {
      if (statusOf(row, at) === 'active') return true;
      var end = Number(row.revokedAt) > 0 ? Number(row.revokedAt) : Number(row.expiresAt);
      return end >= cutoff;
    });
  }
  function findActive(list, tokenHash, now) {
    if (!Array.isArray(list) || !tokenHash) return null;
    for (var i = 0; i < list.length; i += 1) {
      var row = list[i];
      if (row && row.tokenHash === tokenHash && statusOf(row, now) === 'active') return row;
    }
    return null;
  }
  function buildUrl(origin, token) {
    return String(origin || '') + PAGE_PATH + '?t=' + encodeURIComponent(String(token || ''));
  }
  function isWeight(value) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 30 && n <= 150;
  }
  function weightSection(athlete, options) {
    if (!options.healthConsent) {
      return {
        available: false,
        unit: 'kg',
        points: [],
        latest: null,
        change: null,
        note: 'Serve il consenso ai dati di salute dell’atleta per mostrare il peso.'
      };
    }
    var byDate = {};
    (Array.isArray(athlete.log) ? athlete.log : []).forEach(function (row) {
      if (!row || !isDate(row.date) || !isWeight(row.weight)) return;
      byDate[row.date] = round1(row.weight);
    });
    var points = Object.keys(byDate).sort().map(function (date) {
      return { date: date, weight: byDate[date] };
    });
    if (points.length > WEIGHT_MAX_POINTS) points = points.slice(-WEIGHT_MAX_POINTS);
    if (!points.length) {
      return { available: true, unit: 'kg', points: [], latest: null, change: null, note: 'Nessuna misura di peso registrata.' };
    }
    var latest = points[points.length - 1];
    var first = points[0];
    return {
      available: true,
      unit: 'kg',
      points: points,
      latest: { date: latest.date, weight: latest.weight },
      change: points.length > 1 ? round1(latest.weight - first.weight) : null
    };
  }
  function diarySection(athlete, options) {
    var today = isDate(options.today) ? options.today : '';
    var from = today ? shiftDate(today, -(DIARY_DAYS - 1)) : '';
    var rows = (Array.isArray(athlete.foodLog) ? athlete.foodLog : []).filter(function (row) {
      if (!row || !isDate(row.date)) return false;
      if (today && (row.date > today || row.date < from)) return false;
      return true;
    });
    rows.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return (Number(b.loggedAt) || 0) - (Number(a.loggedAt) || 0);
    });
    var entries = rows.slice(0, DIARY_MAX_ENTRIES).map(function (row) {
      return {
        date: row.date,
        meal: String(row.meal || '').slice(0, 40),
        name: String(row.foodName || row.name || 'Alimento').slice(0, 120),
        grams: round1(num(row.grams)),
        kcal: Math.round(num(row.kcal)),
        p: round1(num(row.p)),
        c: round1(num(row.c)),
        fat: round1(num(row.fat))
      };
    });
    var days = {};
    entries.forEach(function (row) { days[row.date] = true; });
    return {
      windowDays: DIARY_DAYS,
      from: from,
      to: today,
      daysWithMeals: Object.keys(days).length,
      count: entries.length,
      entries: entries
    };
  }
  function costanzaSection(athlete, options) {
    var today = isDate(options.today) ? options.today : '';
    function countIn(list, days) {
      if (!today) return 0;
      var from = shiftDate(today, -(days - 1));
      var seen = {};
      (Array.isArray(list) ? list : []).forEach(function (row) {
        if (!row || !isDate(row.date)) return;
        if (row.date < from || row.date > today) return;
        seen[row.date] = true;
      });
      return Object.keys(seen).length;
    }
    var water = (Array.isArray(athlete.hydration) ? athlete.hydration : []).filter(function (row) {
      return row && Number(row.amount) > 0;
    });
    var checkins = (Array.isArray(athlete.log) ? athlete.log : []).filter(function (row) {
      return row && row.author === 'atleta' && isDate(row.date);
    });
    var withCheckin = options.healthConsent === true;
    return {
      periodDays: COSTANZA_DAYS,
      checkinConsent: withCheckin,
      last30: {
        diaryDays: countIn(athlete.foodLog, COSTANZA_DAYS),
        hydrationDays: countIn(water, COSTANZA_DAYS),
        checkinDays: withCheckin ? countIn(checkins, COSTANZA_DAYS) : null
      },
      last7: {
        diaryDays: countIn(athlete.foodLog, SHORT_DAYS),
        hydrationDays: countIn(water, SHORT_DAYS),
        checkinDays: withCheckin ? countIn(checkins, SHORT_DAYS) : null
      }
    };
  }
  /* Solo le sezioni scelte escono: niente altri atleti, note, sonno, frequenza
     o dati non selezionati. Il peso richiede il consenso ai dati di salute. */
  function payloadFor(athlete, share, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var data = athlete && typeof athlete === 'object' ? athlete : {};
    var categories = (Array.isArray(share && share.categories) ? share.categories : []).filter(function (key) {
      return CATEGORY_KEYS.indexOf(key) >= 0;
    });
    var sections = {};
    categories.forEach(function (key) {
      if (key === 'peso') sections.peso = weightSection(data, opts);
      else if (key === 'diario') sections.diario = diarySection(data, opts);
      else if (key === 'costanza') sections.costanza = costanzaSection(data, opts);
    });
    return {
      name: String(data.name || 'Atleta').slice(0, 80),
      categories: categories,
      categoryLabels: categories.map(categoryLabel),
      expiresAt: Number(share && share.expiresAt) || 0,
      today: isDate(opts.today) ? opts.today : '',
      sections: sections,
      note: PUBLIC_NOTE
    };
  }

  return {
    CATEGORIES: CATEGORIES,
    CATEGORY_KEYS: CATEGORY_KEYS,
    DURATIONS: DURATIONS,
    DURATION_DAYS: DURATION_DAYS,
    MAX_SHARES: MAX_SHARES,
    KEEP_DAYS: KEEP_DAYS,
    DIARY_DAYS: DIARY_DAYS,
    DIARY_MAX_ENTRIES: DIARY_MAX_ENTRIES,
    WEIGHT_MAX_POINTS: WEIGHT_MAX_POINTS,
    COSTANZA_DAYS: COSTANZA_DAYS,
    SHORT_DAYS: SHORT_DAYS,
    PAGE_PATH: PAGE_PATH,
    PUBLIC_NOTE: PUBLIC_NOTE,
    isDate: isDate,
    categoryOf: categoryOf,
    categoryLabel: categoryLabel,
    generateToken: generateToken,
    hashToken: hashToken,
    cleanInput: cleanInput,
    cleanStored: cleanStored,
    statusOf: statusOf,
    statusLabel: statusLabel,
    publicView: publicView,
    prune: prune,
    findActive: findActive,
    buildUrl: buildUrl,
    payloadFor: payloadFor
  };
});
