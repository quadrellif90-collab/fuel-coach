/* Fuel Coach — sfide di gruppo su abitudini misurabili.
   Logica pura condivisa server/browser: valida la sfida, dichiara la regola di
   ogni abitudine e calcola la classifica dai dati già nell'archivio. Nella
   classifica escono solo nome e punteggio: nessun peso, sonno, frequenza o altro
   valore di salute. Per il check-in serve il consenso ai dati di salute. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FCChallenges = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var METRICS = [
    {
      key: 'idratazione',
      label: 'Idratazione',
      unit: 'giorni',
      rule: 'Un punto per ogni giorno in cui l’acqua registrata raggiunge l’obiettivo di idratazione dell’atleta (33 ml per kg, fra 2 e 4,5 litri; 2,5 litri senza peso dichiarato). Conta solo il periodo della sfida, fino a oggi.'
    },
    {
      key: 'proteine',
      label: 'Proteine',
      unit: 'giorni',
      rule: 'Un punto per ogni giorno in cui le proteine registrate nel diario raggiungono l’obiettivo giornaliero dell’atleta (macro personalizzato se impostato, altrimenti la quota del fabbisogno base secondo l’obiettivo). Conta solo il periodo della sfida, fino a oggi.'
    },
    {
      key: 'check-in',
      label: 'Check-in',
      unit: 'check-in',
      rule: 'Un punto per ogni giorno con un check-in registrato dall’atleta nel periodo della sfida, fino a oggi. Serve il consenso ai dati di salute: senza consenso il check-in non entra in classifica.'
    },
    {
      key: 'costanza',
      label: 'Costanza',
      unit: 'giorni',
      rule: 'Un punto per ogni giorno del periodo (fino a oggi) in cui l’atleta registra almeno un pasto nel diario.'
    }
  ];
  var METRIC_KEYS = METRICS.map(function (row) { return row.key; });
  var MAX_DAYS = 90;
  var MAX_TITLE = 80;
  var MAX_CHALLENGES = 200;
  var GOALS = {
    performance: { p: 0.20 },
    gara: { p: 0.18 },
    mantenimento: { p: 0.22 },
    dimagrimento: { p: 0.30 }
  };
  var PRIVACY_NOTE = 'In classifica compaiono solo nome e punteggio: nessun peso, sonno, frequenza cardiaca o altro valore di salute.';

  function isDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
  }
  function num(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
  function metricOf(key) {
    var wanted = String(key || '').toLowerCase();
    for (var i = 0; i < METRICS.length; i += 1) {
      if (METRICS[i].key === wanted) return METRICS[i];
    }
    return null;
  }
  function dayNumber(date) {
    return isDate(date) ? Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000) : NaN;
  }
  function daysBetween(startDate, endDate) {
    var from = dayNumber(startDate);
    var to = dayNumber(endDate);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return 0;
    return to - from + 1;
  }
  function eachDay(startDate, endDate, visit) {
    var from = dayNumber(startDate);
    var to = dayNumber(endDate);
    if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return;
    for (var day = from; day <= to; day += 1) {
      visit(new Date(day * 86400000).toISOString().slice(0, 10));
    }
  }
  function rangeEnd(challenge, today) {
    if (!isDate(today)) return challenge.endDate;
    return challenge.endDate < today ? challenge.endDate : today;
  }
  /* Stessa formula di operational-day.js: 33 ml/kg arrotondati a 50 ml, fra
     2 e 4,5 litri; senza peso si parte da 2,5 litri. */
  function hydrationGoal(athlete) {
    var weight = num(athlete && athlete.weight);
    var baseMl = weight > 0 ? Math.round(weight * 33 / 50) * 50 : 2500;
    return Math.max(2000, Math.min(4500, baseMl));
  }
  function proteinTarget(athlete) {
    if (athlete && athlete.macroMode === 'manuale' && athlete.macroP != null && Number.isFinite(Number(athlete.macroP))) {
      return Math.max(0, Math.round(Number(athlete.macroP)));
    }
    var kcal = num(athlete && athlete.base);
    var goal = GOALS[athlete && athlete.goal] || GOALS.performance;
    return Math.round(kcal * goal.p / 4);
  }
  function totalsByDate(rows, amountOf) {
    var out = {};
    (Array.isArray(rows) ? rows : []).forEach(function (row) {
      if (!row || !isDate(row.date)) return;
      out[row.date] = (out[row.date] || 0) + amountOf(row);
    });
    return out;
  }
  function score(athlete, metricKey, startDate, endDate, options) {
    if (!athlete || !isDate(startDate) || !isDate(endDate) || endDate < startDate) return 0;
    var opts = options && typeof options === 'object' ? options : {};
    var last = rangeEnd({ startDate: startDate, endDate: endDate }, opts.today);
    if (last < startDate) return 0;
    var metric = String(metricKey || '').toLowerCase();
    if (metric === 'idratazione') {
      var goal = hydrationGoal(athlete);
      var water = totalsByDate(athlete.hydration, function (row) { return num(row.amount); });
      var waterDays = 0;
      eachDay(startDate, last, function (date) { if ((water[date] || 0) >= goal) waterDays += 1; });
      return waterDays;
    }
    if (metric === 'proteine') {
      var target = proteinTarget(athlete);
      if (!(target > 0)) return 0;
      var protein = totalsByDate(athlete.foodLog, function (row) { return num(row.p); });
      var proteinDays = 0;
      eachDay(startDate, last, function (date) { if ((protein[date] || 0) >= target) proteinDays += 1; });
      return proteinDays;
    }
    if (metric === 'costanza') {
      var logged = totalsByDate(athlete.foodLog, function () { return 1; });
      var steadyDays = 0;
      eachDay(startDate, last, function (date) { if (logged[date] > 0) steadyDays += 1; });
      return steadyDays;
    }
    if (metric === 'check-in') {
      if (opts.healthConsent !== true) return 0;
      var days = {};
      (Array.isArray(athlete.log) ? athlete.log : []).forEach(function (row) {
        if (!row || row.author !== 'atleta' || !isDate(row.date)) return;
        days[row.date] = true;
      });
      var checkinDays = 0;
      eachDay(startDate, last, function (date) { if (days[date]) checkinDays += 1; });
      return checkinDays;
    }
    return 0;
  }
  function cleanChallenge(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var groupId = String(raw.groupId || '').trim().slice(0, 60);
    if (!groupId) return { error: 'gruppo della sfida mancante' };
    var title = String(raw.title || '').replace(/\s+/g, ' ').trim();
    if (title.length < 2) return { error: 'titolo della sfida non valido (minimo 2 caratteri)' };
    if (title.length > MAX_TITLE) return { error: 'titolo della sfida troppo lungo (massimo ' + MAX_TITLE + ' caratteri)' };
    var metric = String(raw.metric || '').trim().toLowerCase();
    if (!metricOf(metric)) return { error: 'abitudine non valida: scegli idratazione, proteine, check-in o costanza' };
    var startDate = String(raw.startDate || '').trim();
    var endDate = String(raw.endDate || '').trim();
    if (!isDate(startDate) || !isDate(endDate)) return { error: 'date della sfida non valide (AAAA-MM-GG)' };
    if (endDate < startDate) return { error: 'la data di fine non può precedere quella di inizio' };
    var days = daysBetween(startDate, endDate);
    if (days > MAX_DAYS) return { error: 'la sfida dura al massimo ' + MAX_DAYS + ' giorni' };
    return { challenge: { groupId: groupId, title: title, metric: metric, startDate: startDate, endDate: endDate } };
  }
  function cleanStored(input) {
    var cleaned = cleanChallenge(input);
    if (cleaned.error) return null;
    var raw = input && typeof input === 'object' ? input : {};
    var id = String(raw.id || '').trim().slice(0, 60);
    if (!id) return null;
    return Object.assign({
      id: id,
      createdBy: String(raw.createdBy || '').slice(0, 40),
      createdAt: Number(raw.createdAt) > 0 ? Number(raw.createdAt) : Date.now()
    }, cleaned.challenge);
  }
  function status(challenge, today) {
    if (!challenge || !isDate(challenge.startDate) || !isDate(challenge.endDate)) return 'ended';
    if (isDate(today)) {
      if (today < challenge.startDate) return 'upcoming';
      if (today > challenge.endDate) return 'ended';
    }
    return 'active';
  }
  function statusLabel(value) {
    if (value === 'upcoming') return 'in arrivo';
    if (value === 'ended') return 'conclusa';
    return 'in corso';
  }
  function visibleToAthlete(challenge, groups, athleteId) {
    if (!challenge || !athleteId) return false;
    return (Array.isArray(groups) ? groups : []).some(function (group) {
      return group && group.id === challenge.groupId &&
        Array.isArray(group.ids) && group.ids.indexOf(athleteId) >= 0;
    });
  }
  function leaderboard(challenge, group, athletes, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var today = isDate(opts.today) ? String(opts.today) : '';
    var byId = {};
    (Array.isArray(athletes) ? athletes : []).forEach(function (athlete) {
      if (athlete && athlete.id) byId[athlete.id] = athlete;
    });
    var ids = group && Array.isArray(group.ids) ? group.ids : [];
    var metric = metricOf(challenge && challenge.metric);
    var rows = [];
    ids.forEach(function (id) {
      var athlete = byId[id];
      if (!athlete) return;
      var points = score(athlete, challenge.metric, challenge.startDate, challenge.endDate, {
        today: today,
        healthConsent: opts.consentFor ? opts.consentFor(athlete.id) === true : false
      });
      rows.push({
        athleteId: String(athlete.id),
        name: String(athlete.name || athlete.id).slice(0, 80),
        score: points,
        unit: metric ? metric.unit : ''
      });
    });
    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var byName = a.name.localeCompare(b.name, 'it');
      if (byName !== 0) return byName;
      return a.athleteId.localeCompare(b.athleteId);
    });
    var lastScore = null;
    var lastRank = 0;
    rows.forEach(function (row, index) {
      if (index === 0 || row.score !== lastScore) {
        lastRank = index + 1;
        lastScore = row.score;
      }
      row.rank = lastRank;
    });
    return rows;
  }
  function enrich(challenge, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var groups = Array.isArray(opts.groups) ? opts.groups : [];
    var group = groups.find(function (row) { return row && row.id === challenge.groupId; }) || null;
    var metric = metricOf(challenge.metric) || { key: challenge.metric, label: challenge.metric, unit: '', rule: '' };
    var today = isDate(opts.today) ? String(opts.today) : '';
    var state = status(challenge, today);
    return {
      id: challenge.id,
      groupId: challenge.groupId,
      groupName: group ? String(group.name || '') : '',
      title: challenge.title,
      metric: metric.key,
      metricLabel: metric.label,
      unit: metric.unit,
      rule: metric.rule,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      days: daysBetween(challenge.startDate, challenge.endDate),
      status: state,
      statusLabel: statusLabel(state),
      leaderboard: leaderboard(challenge, group, opts.athletes || [], {
        today: today,
        consentFor: opts.consentFor
      })
    };
  }
  function metricsForClient() {
    return METRICS.map(function (row) {
      return { key: row.key, label: row.label, unit: row.unit, rule: row.rule };
    });
  }

  return {
    METRICS: METRICS,
    METRIC_KEYS: METRIC_KEYS,
    MAX_DAYS: MAX_DAYS,
    MAX_CHALLENGES: MAX_CHALLENGES,
    PRIVACY_NOTE: PRIVACY_NOTE,
    isDate: isDate,
    metricOf: metricOf,
    daysBetween: daysBetween,
    hydrationGoal: hydrationGoal,
    proteinTarget: proteinTarget,
    score: score,
    cleanChallenge: cleanChallenge,
    cleanStored: cleanStored,
    status: status,
    statusLabel: statusLabel,
    visibleToAthlete: visibleToAthlete,
    leaderboard: leaderboard,
    enrich: enrich,
    metricsForClient: metricsForClient
  };
});
