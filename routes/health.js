'use strict';

/* Rotte della salute: parametri biometrici, esami, visite, infortuni e
   allegati. Il file espone `handle(ctx)`; il server gli passa archivio,
   sessione e utilità già pronte. Nessuna regola di accesso vive qui: si
   appoggia ai permessi di access.js e il ruolo è già verificato dal server. */

const crypto = require('crypto');
const healthBook = require('../health.js');
const cycleBook = require('../cycle.js');
const bloodBook = require('../blood.js');
const attachments = require('../attachments.js');
const deletion = require('../attachment-deletes');

const CAPS = {
  metrics: 3000,
  bodyMeasures: 2000,
  cycleEntries: 730,
  bloodPanels: 200,
  visits: 200,
  injuries: 100,
  attachments: 200
};

function ensureArrays(athlete) {
  ['metrics', 'bodyMeasures', 'bloodPanels', 'visits', 'injuries', 'attachments', 'biometrics'].forEach(function (key) {
    if (!Array.isArray(athlete[key])) athlete[key] = [];
  });
  /* Le misure stanno in `metrics`: `biometrics` è il nome usato da una prima
     versione della scheda, e resta come alias per non perdere dati. */
  if (!athlete.metrics.length && athlete.biometrics.length) {
    athlete.metrics = athlete.biometrics.slice();
    athlete.biometrics = [];
  }
}

function trim(list, cap) {
  if (!Array.isArray(list)) return [];
  return list.length > cap ? list.slice(-cap) : list;
}

function id(prefix) {
  return prefix + '_' + crypto.randomBytes(6).toString('hex');
}

function target(ctx, wanted) {
  if (ctx.role === 'atleta') return ctx.athlete(ctx.selfId);
  const athlete = ctx.athlete(String(wanted || ''));
  return athlete || null;
}

function onlySelfOrStaff(ctx) {
  return ctx.role === 'atleta' || ctx.isStaff;
}

function publicAttachments(athlete) {
  return (athlete.attachments || []).map(function (meta) {
    return attachments.publicMeta(meta);
  }).filter(Boolean);
}

/* Una foto dei progressi è un allegato protetto con kind `progress-photo`,
   data e nota. Nel riepilogo escono solo i campi sicuri, senza riferimenti
   interni allo storage. */
function publicProgressPhotos(athlete) {
  return healthBook.sortedProgressPhotos((athlete.attachments || []).map(function (meta) {
    if (!meta || meta.kind !== 'progress-photo' || !meta.id) return null;
    var pub = attachments.publicMeta(meta);
    if (!pub) return null;
    return {
      id: pub.id,
      name: pub.name,
      mime: pub.mime,
      bytes: pub.bytes,
      kind: 'progress-photo',
      createdAt: pub.createdAt,
      date: healthBook.isDate(meta.date) ? String(meta.date) : '',
      note: String(meta.note || '').slice(0, 240),
      at: Number(meta.createdAt) || 0
    };
  }).filter(Boolean));
}

function photoFormat(mime) {
  return ['image/jpeg', 'image/png', 'image/heic'].indexOf(String(mime || '').toLowerCase()) >= 0;
}

function safePhotoName(name, mime) {
  const ext = attachments.extFor(String(mime || '').toLowerCase(), name) || 'jpg';
  const base = String(name || 'foto').replace(/\.[A-Za-z0-9]{2,5}$/, '').replace(/[^A-Za-z0-9 _-]+/g, '_').trim().slice(0, 90) || 'foto';
  return base + '.' + ext;
}

function sourceStatus(athlete, provider) {
  const slot = athlete && athlete.integrations && athlete.integrations[provider];
  if (!slot) return null;
  return {
    connected: !!slot.connected,
    lastSync: Number(slot.lastSync || slot.lastSyncedAt) || 0,
    error: String(slot.error || ''),
    needsReauth: !!slot.needsReauth
  };
}

function summaryFor(athlete, today) {
  const metrics = healthBook.sorted(athlete.metrics);
  const visits = athlete.visits || [];
  const injuries = athlete.injuries || [];
  const panels = (athlete.bloodPanels || []).slice().sort(function (a, b) {
    return String(a.date).localeCompare(String(b.date));
  });
  const lastPanel = panels.length ? panels[panels.length - 1] : null;
  const evaluated = lastPanel ? bloodBook.evaluate(lastPanel, athlete.sex, athlete.age) : null;
  return {
    athleteId: athlete.id,
    metrics: metrics,
    bodyMeasures: healthBook.sortedBodyMeasures(athlete.bodyMeasures),
    cycleDiary: cycleBook.sortedEntries(athlete.cycleLog),
    cycleSummary: cycleBook.analysis(athlete.cycleLog, today),
    visits: visits,
    injuries: injuries,
    panels: panels,
    attachments: publicAttachments(athlete),
    progressPhotos: publicProgressPhotos(athlete),
    sources: {
      whoop: sourceStatus(athlete, 'whoop'),
      openhealthsync: sourceStatus(athlete, 'openhealthsync'),
      garmin: sourceStatus(athlete, 'garmin')
    },
    menstrualCycle: athlete.menstrualCycle && typeof athlete.menstrualCycle === 'object' ? athlete.menstrualCycle : null,
    summary: healthBook.summary(metrics, injuries, visits, today),
    latestPanel: lastPanel ? { id: lastPanel.id, date: lastPanel.date, lab: lastPanel.lab, rows: evaluated.rows, alerts: evaluated.alerts } : null,
    ranges: healthBook.METRICS.map(function (m) {
      return { key: m.key, label: m.label, unit: m.unit, low: m.low, high: m.high };
    })
  };
}

async function handle(ctx) {
  const path = ctx.pathname;

  /* Consenso ai dati sanitari: senza, l'atleta non scrive nulla di salute
     (peso, sonno, BIA, esami, visite, infortuni, referti). La lettura resta
     possibile, così può vedere cosa c'è prima di decidere. */
  const WRITES = [
    '/api/health/metrics', '/api/health/body-measures', '/api/health/cycle', '/api/health/blood',
    '/api/health/visits', '/api/health/injuries', '/api/health/import',
    '/api/health/attachment', '/api/health/progress-photo'
  ];
  if (ctx.role === 'atleta' && ctx.healthConsent === false && ctx.req.method !== 'GET' && WRITES.indexOf(path) >= 0) {
    return ctx.json(ctx.res, 409, {
      error: 'serve il consenso ai dati di salute prima di registrarli',
      code: 'health-consent'
    });
  }
  /* SEC-05: l'atleta proprietario scrive i propri dati di salute (con il
     consenso qui sopra) anche con la separazione dei compiti accesa: la
     separazione divide coach e nutrizionista, non chiude fuori l'atleta.
     Per lo staff resta la regola: con la separazione accesa il coach non
     modifica i dati di salute. */
  if (ctx.role !== 'atleta' && ctx.req.method !== 'GET' && WRITES.indexOf(path) >= 0 && ctx.canWriteNutrition === false) {
    return ctx.json(ctx.res, 403, {
      error: 'i dati di salute li modifica il nutrizionista',
      code: 'nutrition-role-required'
    });
  }
  /* SEC-05: consenso dell'atleta destinatario per nuove registrazioni/modifiche,
     chiunque scriva. Cancellazioni restano possibili dopo revoca. */
  if (ctx.req.method === 'POST' && WRITES.indexOf(path) >= 0) {
    const consentBody = (await ctx.body(ctx.req)) || {};
    const consentAthleteId = ctx.role === 'atleta' ? ctx.selfId : String(consentBody.athleteId || ctx.params.get('athleteId') || '');
    const granted = ctx.healthConsentFor ? ctx.healthConsentFor(consentAthleteId) : ctx.healthConsent;
    if (consentAthleteId && granted === false) return ctx.json(ctx.res, 409, { error: 'serve il consenso ai dati di salute prima di registrarli', code: 'health-consent' });
  }
  /* Proprietà esplicita: chiedere i dati di un altro atleta è 403, non una
     scrittura silenziosa sui propri. Il corpo si legge una volta sola e il
     server lo conserva sulla richiesta, quindi i rami sotto lo rileggono. */
  if (ctx.role === 'atleta' && (path.indexOf('/api/health/') === 0 || path.indexOf('/api/attachments/') === 0)) {
    let wanted = String(ctx.params.get('athleteId') || '');
    if (ctx.req.method !== 'GET' && WRITES.indexOf(path) >= 0) {
      const body = (await ctx.body(ctx.req)) || {};
      if (body.athleteId) wanted = String(body.athleteId);
    }
    if (wanted && wanted !== String(ctx.selfId || '')) {
      return ctx.json(ctx.res, 403, { error: 'puoi accedere solo ai tuoi dati di salute', code: 'health-own-athlete' });
    }
  }

  if (path === '/api/health/summary' && ctx.req.method === 'GET') {
    if (!onlySelfOrStaff(ctx)) return ctx.json(ctx.res, 403, { error: 'accesso non consentito' });
    const athlete = target(ctx, ctx.params.get('athleteId'));
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi vedere solo i tuoi dati' });
    ensureArrays(athlete);
    ctx.audit('health.read', athlete.id, { panels: (athlete.bloodPanels || []).length });
    return ctx.json(ctx.res, 200, summaryFor(athlete, ctx.today));
  }

  /* ---- parametri biometrici ---- */
  if (path === '/api/health/metrics' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi inserire solo i tuoi dati' });
    const cleaned = healthBook.cleanMetric(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    ensureArrays(athlete);
    const metric = Object.assign({ id: id('hm'), at: Date.now(), by: ctx.role === 'atleta' ? 'atleta' : 'coach' }, cleaned.metric);
    athlete.metrics = trim(athlete.metrics.concat([metric]), CAPS.metrics);
    /* Il peso più recente resta il peso dell'atleta: è il dato che serve al
       fabbisogno, senza doverlo copiare a mano. */
    if (metric.weight) {
      const latestWeight = healthBook.latest(athlete.metrics, 'weight');
      if (latestWeight) athlete.weight = latestWeight.y;
    }
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.metric', athlete.id, { key: Object.keys(metric).filter(function (k) { return healthBook.BY_KEY[k]; }).join(',') });
    return ctx.json(ctx.res, 200, { ok: true, metric: metric, summary: healthBook.summary(athlete.metrics, athlete.injuries, athlete.visits, ctx.today) });
  }

  if (path === '/api/health/metrics' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi eliminare solo i tuoi dati' });
    ensureArrays(athlete);
    const before = athlete.metrics.length;
    athlete.metrics = athlete.metrics.filter(function (m) { return m.id !== String(body.id || ''); });
    if (athlete.metrics.length === before) return ctx.json(ctx.res, 404, { error: 'misurazione non trovata' });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.metric-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* ---- circonferenze corporee personalizzate ---- */
  if (path === '/api/health/body-measures' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi inserire solo le tue misure' });
    const cleaned = healthBook.cleanBodyMeasure(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    ensureArrays(athlete);
    if (athlete.bodyMeasures.length >= CAPS.bodyMeasures) return ctx.json(ctx.res, 400, { error: 'limite misure corporee raggiunto' });
    const measure = Object.assign({ id: id('bm'), at: Date.now(), by: ctx.role === 'atleta' ? 'atleta' : 'coach' }, cleaned.measure);
    athlete.bodyMeasures = trim(athlete.bodyMeasures.concat([measure]), CAPS.bodyMeasures);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.body-measure', athlete.id, { site: measure.site, unit: measure.unit });
    return ctx.json(ctx.res, 200, {
      ok: true,
      measure: measure,
      bodyMeasures: healthBook.sortedBodyMeasures(athlete.bodyMeasures)
    });
  }

  if (path === '/api/health/body-measures' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi eliminare solo le tue misure' });
    ensureArrays(athlete);
    const before = athlete.bodyMeasures.length;
    athlete.bodyMeasures = athlete.bodyMeasures.filter(function (m) { return m.id !== String(body.id || ''); });
    if (athlete.bodyMeasures.length === before) return ctx.json(ctx.res, 404, { error: 'misura corporea non trovata' });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.body-measure-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* ---- diario del ciclo ---- */
  if (path === '/api/health/cycle' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi registrare solo il tuo diario del ciclo' });
    const cleaned = cycleBook.cleanEntry(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (!Array.isArray(athlete.cycleLog)) athlete.cycleLog = [];
    const existing = athlete.cycleLog.find(function (row) {
      return row && String(row.date) === String(cleaned.entry.date);
    });
    let entry = null;
    if (existing) {
      existing.period = cleaned.entry.period;
      existing.symptoms = cleaned.entry.symptoms;
      existing.temperature = cleaned.entry.temperature;
      existing.updatedAt = Date.now();
      entry = existing;
    } else {
      if (athlete.cycleLog.length >= CAPS.cycleEntries) return ctx.json(ctx.res, 400, { error: 'limite diario del ciclo raggiunto' });
      entry = Object.assign({ id: id('cy'), at: Date.now() }, cleaned.entry);
      athlete.cycleLog.push(entry);
    }
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.cycle', athlete.id, {
      entryId: entry.id, hasPeriod: entry.period, symptoms: entry.symptoms.length, hasTemperature: entry.temperature !== null
    });
    return ctx.json(ctx.res, 200, {
      ok: true,
      entry: entry,
      cycleDiary: cycleBook.sortedEntries(athlete.cycleLog),
      cycleSummary: cycleBook.analysis(athlete.cycleLog, ctx.today)
    });
  }

  if (path === '/api/health/cycle' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi eliminare solo il tuo diario del ciclo' });
    const previous = Array.isArray(athlete.cycleLog) ? athlete.cycleLog.slice() : [];
    const removeId = String(body.id || '');
    const remaining = previous.filter(function (row) { return row && String(row.id) !== removeId; });
    if (remaining.length === previous.length) return ctx.json(ctx.res, 404, { error: 'voce del diario del ciclo non trovata' });
    if (remaining.length) athlete.cycleLog = remaining;
    else delete athlete.cycleLog;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      athlete.cycleLog = previous;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    }
    ctx.audit('health.cycle-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, {
      ok: true,
      cycleDiary: cycleBook.sortedEntries(athlete.cycleLog),
      cycleSummary: cycleBook.analysis(athlete.cycleLog, ctx.today)
    });
  }

  /* ---- esami del sangue ---- */
  if (path === '/api/health/blood' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi inserire solo i tuoi esami' });
    const cleaned = bloodBook.cleanPanel(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    ensureArrays(athlete);
    const panel = Object.assign({ id: id('bl'), at: Date.now() }, cleaned.panel);
    athlete.bloodPanels = trim(athlete.bloodPanels.concat([panel]), CAPS.bloodPanels);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    const evaluated = bloodBook.evaluate(panel, athlete.sex, athlete.age);
    ctx.audit('health.blood', athlete.id, { values: panel.values.length });
    return ctx.json(ctx.res, 200, { ok: true, panel: panel, rows: evaluated.rows, alerts: evaluated.alerts });
  }

  if (path === '/api/health/blood' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    ensureArrays(athlete);
    const previous = { rows: athlete.bloodPanels, attachments: athlete.attachments, queue: (ctx.state.attachmentDeletes || []).slice() };
    const row = athlete.bloodPanels.find(item => item.id === String(body.id || ''));
    const removed = athlete.attachments.filter(meta => row && meta.id === row.attachmentId);
    athlete.bloodPanels = athlete.bloodPanels.filter(item => item.id !== String(body.id || ''));
    athlete.attachments = athlete.attachments.filter(meta => !removed.includes(meta));
    ctx.state.updatedAt = Date.now();
    deletion.enqueue(ctx.state, removed);
    if (!(await ctx.save())) { athlete.bloodPanels = previous.rows; athlete.attachments = previous.attachments; ctx.state.attachmentDeletes = previous.queue; return ctx.json(ctx.res, 503, { error: 'cancellazione non salvata' }); }
    await deletion.drain(ctx.state, ctx.save);
    ctx.audit('health.blood-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* ---- visite mediche ---- */
  if (path === '/api/health/visits' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi inserire solo le tue visite' });
    const cleaned = healthBook.cleanVisit(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    ensureArrays(athlete);
    const visit = Object.assign({ id: id('vs'), at: Date.now() }, cleaned.visit);
    athlete.visits = trim(athlete.visits.concat([visit]), CAPS.visits);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.visit', athlete.id, { type: visit.type });
    return ctx.json(ctx.res, 200, { ok: true, visit: visit, upcomings: healthBook.upcomingVisits(athlete.visits, ctx.today).slice(0, 10) });
  }

  if (path === '/api/health/visits' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    ensureArrays(athlete);
    const previous = { rows: athlete.visits, attachments: athlete.attachments, queue: (ctx.state.attachmentDeletes || []).slice() };
    const row = athlete.visits.find(item => item.id === String(body.id || ''));
    const removed = athlete.attachments.filter(meta => row && meta.id === row.attachmentId);
    athlete.visits = athlete.visits.filter(item => item.id !== String(body.id || ''));
    athlete.attachments = athlete.attachments.filter(meta => !removed.includes(meta));
    ctx.state.updatedAt = Date.now();
    deletion.enqueue(ctx.state, removed);
    if (!(await ctx.save())) { athlete.visits = previous.rows; athlete.attachments = previous.attachments; ctx.state.attachmentDeletes = previous.queue; return ctx.json(ctx.res, 503, { error: 'cancellazione non salvata' }); }
    await deletion.drain(ctx.state, ctx.save);
    ctx.audit('health.visit-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* ---- infortuni ---- */
  if (path === '/api/health/injuries' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi segnalare solo i tuoi infortuni' });
    const cleaned = healthBook.cleanInjury(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    ensureArrays(athlete);
    const injury = Object.assign({ id: id('inj'), at: Date.now() }, cleaned.injury);
    athlete.injuries = trim(athlete.injuries.concat([injury]), CAPS.injuries);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.injury', athlete.id, { region: injury.region, status: injury.status });
    /* Il coach sa subito di un infortunio: è il dato che cambia il piano. */
    ctx.notify('coach', 'Infortunio segnalato da ' + (athlete.name || 'atleta') + ': ' + injury.region + ' (' + injury.status + ')', { kind: 'injury', athleteId: athlete.id });
    ctx.fire('infortunio', athlete);
    return ctx.json(ctx.res, 200, { ok: true, injury: injury });
  }

  if (path === '/api/health/injuries' && (ctx.req.method === 'PATCH' || ctx.req.method === 'PUT')) {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'non consentito' });
    ensureArrays(athlete);
    const injury = athlete.injuries.find(function (i) { return i.id === String(body.id || ''); });
    if (!injury) return ctx.json(ctx.res, 404, { error: 'infortunio non trovato' });
    const merged = Object.assign({}, injury, body);
    const cleaned = healthBook.cleanInjury(merged, injury.startDate);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    Object.assign(injury, cleaned.injury, { updatedAt: Date.now() });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.injury-update', athlete.id, { status: injury.status });
    return ctx.json(ctx.res, 200, { ok: true, injury: injury });
  }

  if (path === '/api/health/injuries' && ctx.req.method === 'DELETE') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    ensureArrays(athlete);
    athlete.injuries = athlete.injuries.filter(function (i) { return i.id !== String(body.id || ''); });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.injury-delete', athlete.id, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* ---- import da Apple Health / Health Connect ---- */
  if (path === '/api/health/import' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi importare solo i tuoi dati' });
    ensureArrays(athlete);
    const source = String(body.source || 'import').slice(0, 30);
    const merged = healthBook.importRows(athlete.metrics, body.rows, source);
    athlete.metrics = trim(merged.metrics, CAPS.metrics);
    if (!merged.report.imported) {
      return ctx.json(ctx.res, 200, { ok: true, report: merged.report, note: 'nessun valore nuovo: le date erano già presenti' });
    }
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('health.import', athlete.id, { source: source, imported: merged.report.imported });
    return ctx.json(ctx.res, 200, { ok: true, report: merged.report });
  }

  /* ---- allegati ---- */
  if (path === '/api/health/attachment' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi allegare solo ai tuoi documenti' });
    ensureArrays(athlete);
    const panel = body.panelId ? athlete.bloodPanels.find(p => p.id === body.panelId) : null;
    const visit = body.visitId ? athlete.visits.find(v => v.id === body.visitId) : null;
    if ((body.panelId && !panel) || (body.visitId && !visit) || (panel && visit)) return ctx.json(ctx.res, 400, { error: 'documento di destinazione non valido' });
    if (athlete.attachments.length >= CAPS.attachments) return ctx.json(ctx.res, 400, { error: 'limite allegati raggiunto' });
    const parent = panel || visit;
    const oldId = parent && parent.attachmentId;
    const previous = athlete.attachments.slice();
    const oldQueue = (ctx.state.attachmentDeletes || []).slice();
    const stored = await attachments.put({ athleteId: athlete.id, name: body.name, mime: body.mime, data: body.data, kind: body.kind || 'referto' }, { env: process.env });
    if (!stored.ok) return ctx.json(ctx.res, 400, { error: stored.error });
    const removed = previous.filter(meta => meta.id === oldId);
    athlete.attachments = previous.filter(meta => meta.id !== oldId).concat([stored.meta]);
    if (parent) parent.attachmentId = stored.meta.id;
    ctx.state.updatedAt = Date.now();
    deletion.enqueue(ctx.state, removed);
    if (!(await ctx.save())) {
      athlete.attachments = previous;
      if (parent) { if (oldId) parent.attachmentId = oldId; else delete parent.attachmentId; }
      ctx.state.attachmentDeletes = oldQueue;
      deletion.enqueue(ctx.state, [stored.meta]);
      await ctx.save();
      await deletion.drain(ctx.state, ctx.save);
      return ctx.json(ctx.res, 503, { error: 'allegato non salvato: riprova' });
    }
    await deletion.drain(ctx.state, ctx.save);
    ctx.audit('health.attachment', athlete.id, { kind: stored.meta.kind, bytes: stored.meta.bytes });
    return ctx.json(ctx.res, 200, { ok: true, attachment: attachments.publicMeta(stored.meta) });
  }

  /* ---- foto dei progressi ---- */
  if (path === '/api/health/progress-photo' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const athlete = target(ctx, body.athleteId);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi caricare solo le tue foto' });
    const cleaned = healthBook.cleanProgressPhoto(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (!photoFormat(body.mime)) {
      return ctx.json(ctx.res, 400, { error: 'formato foto non ammesso: servono JPG, PNG o HEIC' });
    }
    ensureArrays(athlete);
    if (athlete.attachments.length >= CAPS.attachments) return ctx.json(ctx.res, 400, { error: 'limite allegati raggiunto' });
    const previous = athlete.attachments.slice();
    const oldQueue = (ctx.state.attachmentDeletes || []).slice();
    const stored = await attachments.put({
      athleteId: athlete.id, name: safePhotoName(body.name, body.mime), mime: body.mime, data: body.data, kind: 'progress-photo'
    }, { env: process.env });
    if (!stored.ok) return ctx.json(ctx.res, 400, { error: stored.error });
    stored.meta.date = cleaned.photo.date;
    stored.meta.note = cleaned.photo.note;
    athlete.attachments = previous.concat([stored.meta]);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      athlete.attachments = previous;
      ctx.state.attachmentDeletes = oldQueue;
      deletion.enqueue(ctx.state, [stored.meta]);
      await ctx.save();
      await deletion.drain(ctx.state, ctx.save);
      return ctx.json(ctx.res, 503, { error: 'foto non salvata: riprova' });
    }
    ctx.audit('health.progress-photo', athlete.id, { bytes: stored.meta.bytes });
    const saved = publicProgressPhotos(athlete).find(function (photo) { return photo.id === stored.meta.id; });
    return ctx.json(ctx.res, 200, { ok: true, photo: saved || null });
  }

  const attachMatch = /^\/api\/attachments\/([A-Za-z0-9_-]{4,60})(\/raw)?$/.exec(path);
  if (attachMatch) {
    const wanted = attachMatch[1];
    const raw = !!attachMatch[2];
    let athlete = null;
    let meta = null;
    if (ctx.role === 'atleta') {
      athlete = ctx.athlete(ctx.selfId);
    } else {
      athlete = ctx.athlete(String(ctx.params.get('athleteId') || '')) ||
        ctx.state.athletes.find(function (a) {
          return Array.isArray(a.attachments) && a.attachments.some(function (m) { return m && m.id === wanted; });
        });
    }
    if (athlete && Array.isArray(athlete.attachments)) {
      meta = athlete.attachments.find(function (m) { return m && m.id === wanted; });
    }
    if (!meta) return ctx.json(ctx.res, 404, { error: 'allegato non trovato' });
    ctx.audit('health.attachment-read', athlete.id, { kind: meta.kind });
    if (raw) {
      const local = attachments.readLocal(meta, { env: process.env });
      if (!local.ok) return ctx.json(ctx.res, 404, { error: local.error });
      /* I video si leggono a pezzi (Range): senza, il telefono non li manda
         avanti e non li fa scorrere. Il file resta privato e senza cache. */
      const rangeHeader = String((ctx.req && ctx.req.headers && ctx.req.headers.range) || '');
      let start = 0;
      let end = local.buffer.length - 1;
      let status = 200;
      const ranged = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
      if (ranged && local.buffer.length > 0) {
        if (ranged[1] === '' && ranged[2] !== '') {
          const tail = Number(ranged[2]);
          start = Math.max(0, local.buffer.length - tail);
          end = local.buffer.length - 1;
          status = 206;
        } else if (ranged[1] !== '') {
          start = Number(ranged[1]);
          end = ranged[2] !== '' ? Math.min(local.buffer.length - 1, Number(ranged[2])) : local.buffer.length - 1;
          if (start <= end && start < local.buffer.length) status = 206;
          else { start = 0; end = local.buffer.length - 1; status = 200; }
        }
      }
      const headers = {
        'Content-Type': local.mime,
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
        'Content-Disposition': 'inline; filename="' + String(local.name).replace(/["\\]/g, '') + '"',
        'Cache-Control': 'private, no-store'
      };
      if (status === 206) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + local.buffer.length;
      ctx.res.writeHead(status, headers);
      ctx.res.end(local.buffer.subarray(start, end + 1));
      return true;
    }
    const signed = await attachments.signedUrl(meta, 60, { env: process.env });
    if (!signed.ok) return ctx.json(ctx.res, 502, { error: signed.error });
    return ctx.json(ctx.res, 200, { url: signed.url, expiresIn: signed.expiresIn || 60, attachment: attachments.publicMeta(meta) });
  }

  /* ---- esportazione per l'atleta (portabilità) ---- */
  if (path === '/api/health/export' && ctx.req.method === 'GET') {
    const athlete = target(ctx, ctx.params.get('athleteId'));
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role === 'atleta' && athlete.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi esportare solo i tuoi dati' });
    ensureArrays(athlete);
    ctx.audit('health.export', athlete.id, {});
    return ctx.json(ctx.res, 200, {
      exportedAt: new Date().toISOString(),
      athlete: { id: athlete.id, name: athlete.name, sex: athlete.sex || '', age: athlete.age || null },
      metrics: athlete.metrics,
      bodyMeasures: healthBook.sortedBodyMeasures(athlete.bodyMeasures),
      cycleDiary: cycleBook.sortedEntries(athlete.cycleLog),
      cycleSummary: cycleBook.analysis(athlete.cycleLog, ctx.today),
      bloodPanels: athlete.bloodPanels,
      visits: athlete.visits,
      injuries: athlete.injuries,
      attachments: publicAttachments(athlete),
      progressPhotos: publicProgressPhotos(athlete)
    });
  }

  return false;
}

module.exports = { handle, CAPS, ensureArrays };
