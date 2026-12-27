'use strict';

/* Open Health Sync: configurazione, firma Standard Webhooks, normalizzazione
   di sonno/HRV/FC/peso/composizione/glicemia/allenamenti, consenso per
   sorgente, import senza sovrascrivere i manuali, webhook e retry senza
   duplicati. La rete è finta, come nelle prove WHOOP. */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('node:fs');
const path = require('node:path');
const secrets = require('../secrets.js');
const oauth = require('../oauth.js');
const health = require('../health.js');
const ohs = require('../openhealthsync.js');
const connections = require('../routes/connections.js');

process.env.FC_SECRET_KEY = crypto.randomBytes(32).toString('hex');

const WEBHOOK_SECRET = 'whsec_' + Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');

function sealed(value) {
  return secrets.seal(value, process.env);
}

function consentGranted(athleteId) {
  return {
    id: 'cs_ohs',
    subject: athleteId || 'a1',
    kind: 'health-data',
    version: '2026-11',
    granted: true,
    at: Date.now()
  };
}

function jsonResponse(payload, status) {
  return {
    ok: (status || 200) >= 200 && (status || 200) < 300,
    status: status || 200,
    text: async function () { return JSON.stringify(payload); }
  };
}

async function withFetch(handler, body) {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {} });
    return handler(String(url), init || {}, calls.length);
  };
  try {
    await body(calls);
  } finally {
    global.fetch = original;
  }
}

function syncContext() {
  const rows = { audits: [], saves: 0, provider: '' };
  return {
    rows: rows,
    state: { providers: {} },
    save: async function () { rows.saves += 1; return true; },
    saveActivities: async function (athlete, provider, activities) {
      rows.provider = provider;
      if (!Array.isArray(athlete.activities)) athlete.activities = [];
      const known = new Set(athlete.activities.map(function (a) { return String(a.id); }));
      let added = 0;
      activities.forEach(function (activity) {
        if (!known.has(String(activity.id))) {
          athlete.activities.push(activity);
          known.add(String(activity.id));
          added += 1;
        }
      });
      return { added: added, total: athlete.activities.length };
    },
    audit: function (action, target, extra) { rows.audits.push({ action: action, target: target, extra: extra }); }
  };
}

function connectedAthlete(extra) {
  const athlete = {
    id: 'a1',
    name: 'Prova',
    metrics: [{ id: 'hm_1', date: '2026-12-20', weight: 70, rhr: 45, source: 'manuale', note: 'mio' }],
    activities: [],
    consents: [consentGranted('a1')],
    integrations: {
      openhealthsync: {
        connected: true,
        baseUrl: 'https://ohs.example',
        sealedKey: sealed('ohs_sk_testkey12345'),
        userId: 'u1',
        externalRef: 'a1',
        accountName: 'a1',
        timezone: 'Europe/Rome',
        lastSync: 0,
        error: ''
      }
    }
  };
  if (extra && typeof extra === 'object') {
    Object.keys(extra).forEach(function (key) {
      if (key === 'integrations') Object.assign(athlete.integrations.openhealthsync, extra.integrations);
      else athlete[key] = extra[key];
    });
  }
  return athlete;
}

function routeContext(overrides) {
  const opts = overrides || {};
  const res = { status: 0, body: null };
  const athlete = opts.athlete;
  const ctx = Object.assign({
    req: { method: 'POST', headers: {} },
    res: res,
    params: new URLSearchParams(),
    state: { providers: {} },
    role: 'atleta',
    selfId: 'a1',
    sess: {},
    ready: true,
    today: '2026-12-27',
    body: async function () { return opts.body || {}; },
    json: function (response, status, payload) { res.status = status; res.body = payload; return true; },
    save: async function () { return true; },
    audit: function () {},
    athlete: function (id) { return id === 'a1' ? athlete : null; },
    origin: 'https://app.example'
  }, opts.ctx || {});
  return { ctx: ctx, res: res };
}

/* Le risposte finte dell'istanza OHS usate da più prove. */
function ohsFixture(options) {
  const opts = options || {};
  const user = { id: 'u1', external_ref: 'a1', timezone: 'Europe/Rome' };
  const daily = [
    {
      date: '2026-12-20', resting_hr: 50, hrv_avg_ms: 61.6, recovery_score: 67.4, strain_score: 12.34,
      sources: { resting_hr: 'whoop', hrv_avg_ms: 'whoop', recovery_score: 'whoop', strain_score: 'whoop' },
      provider: 'whoop'
    }
  ];
  const dailyPage2 = [{ date: '2026-12-19', resting_hr: 49, hrv_avg_ms: 70.2, provider: 'whoop', sources: { resting_hr: 'whoop', hrv_avg_ms: 'whoop' } }];
  const sleep = [{
    id: 1, provider: 'whoop', source: 'whoop', metadata: { timezone: 'Europe/Rome' },
    bedtime_start: '2026-12-19T23:00:00Z', bedtime_end: '2026-12-20T06:30:00Z',
    total_sleep_seconds: 25200, hrv_avg_ms: 65.4, resting_hr: 49.6, spo2_avg: 97.4
  }];
  const workouts = [{
    id: 55, external_id: 'w1', provider: 'garmin', source: 'garmin', activity_type: 'running',
    start_date: '2026-12-20T12:00:00Z', end_date: '2026-12-20T13:00:00Z', duration_s: 3600,
    distance_m: 10000, avg_heart_rate: 150.4, max_heart_rate: 178.2, elevation_gain_m: 120.6
  }];
  const samples = {
    body_mass: [
      { value: 69.8, unit: 'kg', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' },
      { value: 69.4, unit: 'kg', start_date: '2026-12-20T18:00:00Z', provider: 'garmin' }
    ],
    body_fat_percentage: [{ value: 18.2, unit: 'percent', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
    lean_body_mass: [{ value: 55.1, unit: 'kg', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
    blood_glucose: [{ value: 95, unit: 'mg/dL', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
    resting_heart_rate: [{ value: 48, unit: 'bpm', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
    hrv_rmssd: [{ value: 70, unit: 'ms', start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }]
  };
  return function handler(url, init) {
    const parsed = new URL(url);
    const pathname = parsed.pathname;
    if (opts.broken) throw new Error('ECONNREFUSED');
    if (pathname === '/v1/users/u1') return jsonResponse(user);
    if (pathname === '/v1/users/u1/consents') return jsonResponse(opts.consents || { data: [], categories: [] });
    if (pathname.endsWith('/daily')) {
      if (!parsed.searchParams.get('cursor')) return jsonResponse({ data: daily, next_cursor: 'pagina-2' });
      return jsonResponse({ data: dailyPage2, next_cursor: null });
    }
    if (pathname.endsWith('/sleep')) return jsonResponse({ data: sleep, next_cursor: null });
    if (pathname.endsWith('/workouts')) return jsonResponse({ data: workouts, next_cursor: null });
    if (pathname.endsWith('/samples')) {
      const type = parsed.searchParams.get('type');
      return jsonResponse({ data: samples[type] || [], next_cursor: null });
    }
    if (pathname === '/v1/users') return jsonResponse({ data: [user], next_cursor: null });
    if (pathname === '/v1/webhooks' && init.method === 'POST') {
      return jsonResponse({ id: 'wh_1', secret: WEBHOOK_SECRET, url: 'https://app.example/api/connections/openhealthsync/hook?athlete=a1' }, 201);
    }
    throw new Error('indirizzo OHS inatteso: ' + url);
  };
}

test('Open Health Sync: configurazione, indirizzi e segreti validati', function () {
  assert.equal(oauth.PROVIDERS.openhealthsync.kind, 'training');
  assert.equal(oauth.PROVIDERS.openhealthsync.flow, 'key');
  assert.ok(oauth.TRAINING.indexOf('openhealthsync') >= 0);

  const config = ohs.cleanConfig({
    baseUrl: 'https://ohs.example/istanza/',
    apiKey: 'ohs_sk_abcdefgh1234',
    user: ' a1 ',
    webhookSecret: WEBHOOK_SECRET
  });
  assert.equal(config.ok, true, config.error || '');
  assert.equal(config.baseUrl, 'https://ohs.example/istanza');
  assert.equal(config.apiKey, 'ohs_sk_abcdefgh1234');
  assert.equal(config.userRef, 'a1');
  assert.equal(config.webhookSecret, WEBHOOK_SECRET);

  assert.match(ohs.cleanConfig({}).error, /indirizzo/i);
  assert.match(ohs.cleanConfig({ baseUrl: 'ftp://ohs.example', apiKey: 'ohs_sk_abcdefgh' }).error, /https/i);
  assert.match(ohs.cleanConfig({ baseUrl: 'https://user:pass@ohs.example', apiKey: 'ohs_sk_abcdefgh' }).error, /nome utente/i);
  assert.match(ohs.cleanConfig({ baseUrl: 'https://ohs.example?x=1', apiKey: 'ohs_sk_abcdefgh' }).error, /parametri/i);
  assert.match(ohs.cleanConfig({ baseUrl: 'https://ohs.example', apiKey: 'ohs_ut_abcdefghijk' }).error, /ohs_sk_/);
  assert.match(ohs.cleanConfig({ baseUrl: 'https://ohs.example', apiKey: 'corta' }).error, /ohs_sk_/);
  assert.match(ohs.normalizeWebhookSecret('segreto').error, /whsec_/);
  assert.match(ohs.normalizeWebhookSecret('whsec_@@@').error, /base64/);
  assert.match(ohs.normalizeWebhookSecret('whsec_' + Buffer.from('abc').toString('base64')).error, /corto/);
  assert.equal(ohs.normalizeWebhookSecret(WEBHOOK_SECRET).ok, true);

  assert.equal(ohs.apiUrl('https://ohs.example', '/v1/users', { external_ref: 'a b', limit: 1, cursor: '' }),
    'https://ohs.example/v1/users?external_ref=a%20b&limit=1');
  assert.equal(ohs.authHeaders('ohs_sk_x').Authorization, 'Bearer ohs_sk_x');
  assert.equal(ohs.webhookUrl('https://app.example/', 'a1'), 'https://app.example/api/connections/openhealthsync/hook?athlete=a1');
});

test('Open Health Sync: la firma Standard Webhooks accetta rotazione, rifiuta firma e tempo sbagliati', function () {
  const id = 'evt_1';
  const ts = 1767000000;
  const body = JSON.stringify({ type: 'data.written', data: { user_id: 'u1' } });
  const good = ohs.signWebhook(WEBHOOK_SECRET, id, ts, body);
  assert.match(good, /^v1,/);
  const verify = ohs.verifyWebhook(WEBHOOK_SECRET, {
    'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': good
  }, body, ts + 10);
  assert.equal(verify.ok, true, verify.error || '');
  assert.equal(verify.id, id);

  const rotated = ohs.signWebhook('whsec_' + Buffer.from('fedcba9876543210fedcba9876543210').toString('base64'), id, ts, body);
  assert.equal(ohs.verifyWebhook(WEBHOOK_SECRET, {
    'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': rotated + ' ' + good
  }, body, ts).ok, true, 'una firma valida basta durante la rotazione');
  assert.equal(ohs.verifyWebhook(WEBHOOK_SECRET, {
    'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': good
  }, body + ' ', ts).ok, false, 'il corpo cambiato rompe la firma');
  assert.equal(ohs.verifyWebhook(WEBHOOK_SECRET, {
    'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': good
  }, body, ts + 301).ok, false, 'oltre cinque minuti si rifiuta');
  assert.match(ohs.verifyWebhook(WEBHOOK_SECRET, {}, body, ts).error, /mancante/);
  assert.match(ohs.verifyWebhook(WEBHOOK_SECRET, { 'webhook-id': id, 'webhook-timestamp': 'x', 'webhook-signature': good }, body, ts).error, /timestamp/);
  assert.equal(ohs.verifyWebhook('non-valido', {}, body, ts).ok, false);

  assert.equal(ohs.webhookSyncDue('data.written'), true);
  assert.equal(ohs.webhookSyncDue('consent.revoked'), true);
  assert.equal(ohs.webhookSyncDue('connection.restored'), true);
  assert.equal(ohs.webhookSyncDue('webhook.test'), false);
});

test('Open Health Sync: normalizza sonno, HRV, FC, peso, composizione, glicemia e allenamenti', function () {
  const normalized = ohs.normalizeData({
    user: { id: 'u1', timezone: 'Europe/Rome' },
    daily: [],
    sleep: [],
    workouts: [],
    samples: {}
  });
  assert.equal(normalized.rows.length, 0, 'senza dati non inventa righe');

  const data = {
    user: { id: 'u1', timezone: 'Europe/Rome' },
    daily: [
      { date: '2026-12-20', resting_hr: 50, hrv_avg_ms: 61.6, recovery_score: 67.4, strain_score: 12.34 },
      { date: '2026-12-21', recovery_score: 80 },
      { date: 'non-data', resting_hr: 50 }
    ],
    sleep: [
      {
        provider: 'whoop', metadata: { timezone: 'Europe/Rome' },
        bedtime_start: '2026-12-19T23:00:00Z', bedtime_end: '2026-12-20T06:30:00Z',
        total_sleep_seconds: 25200, hrv_avg_ms: 65.4, resting_hr: 49.6, spo2_avg: 97.4
      },
      {
        provider: 'whoop', metadata: { timezone: 'Europe/Rome' },
        bedtime_start: '2026-12-20T14:00:00Z', bedtime_end: '2026-12-20T14:40:00Z', total_sleep_seconds: 2400
      },
      {
        provider: 'garmin', metadata: { timezone: 'Europe/Rome' },
        bedtime_start: '2026-12-20T23:00:00Z', bedtime_end: '2026-12-21T06:00:00Z',
        deep_sleep_seconds: 3600, rem_sleep_seconds: 3600, light_sleep_seconds: 14400
      },
      {
        provider: 'garmin', metadata: { timezone: 'Europe/Rome' },
        bedtime_start: '2026-12-21T23:00:00Z', bedtime_end: '2026-12-22T06:00:00Z', awake_seconds: 3600
      },
      { provider: 'garmin', bedtime_start: 'x', bedtime_end: 'y' }
    ],
    samples: {
      body_mass: [
        { value: 69.8, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' },
        { value: 69.4, start_date: '2026-12-20T18:00:00Z', provider: 'garmin' },
        { value: 68.9, start_date: '2026-12-20T23:30:00Z', provider: 'garmin' }
      ],
      body_fat_percentage: [{ value: 18.2, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
      lean_body_mass: [{ value: 55.1, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
      blood_glucose: [{ value: 95, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
      resting_heart_rate: [{ value: 48, start_date: '2026-12-20T23:30:00Z', provider: 'garmin' }],
      hrv_rmssd: [{ value: 70, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }],
      ignored: [{ value: 1, start_date: '2026-12-20T08:00:00Z' }]
    },
    workouts: [
      {
        id: 55, external_id: 'w1', provider: 'garmin', activity_type: 'running',
        start_date: '2026-12-20T12:00:00Z', end_date: '2026-12-20T13:00:00Z', duration_s: 3600,
        distance_m: 10000, avg_heart_rate: 150.4, max_heart_rate: 178.2, elevation_gain_m: 120.6
      },
      {
        id: 56, provider: 'garmin', activity_type: 'strength_training',
        start_date: '2026-12-21T09:00:00Z', end_date: '2026-12-21T09:45:00Z',
        external_id: 'x'.repeat(80)
      },
      { id: 57, start_date: 'non-data', activity_type: 'running' },
      { external_id: 'senza-provider', start_date: '2026-12-21T09:00:00Z', activity_type: 'cycling', duration_s: 1800 }
    ]
  };
  const out = ohs.normalizeData(data);
  const byDate = {};
  out.rows.forEach(function (row) { byDate[row.date] = row; });
  assert.equal(byDate['2026-12-20'].rhr, 50, 'la giornata di OHS non viene sovrascritta dal sonno');
  assert.equal(byDate['2026-12-20'].hrv, 62);
  assert.equal(byDate['2026-12-20'].recovery, 67);
  assert.equal(byDate['2026-12-20'].strain, 12.3);
  assert.equal(byDate['2026-12-20'].sleep, 7, 'si prende la notte, non il pisolino');
  assert.equal(byDate['2026-12-20'].spo2, 97);
  assert.equal(byDate['2026-12-20'].weight, 69.4, 'dello stesso giorno vale il peso più recente');
  assert.equal(byDate['2026-12-20'].bodyFat, 18.2);
  assert.equal(byDate['2026-12-20'].leanMass, 55.1);
  assert.equal(byDate['2026-12-20'].glucose, 95);
  assert.equal(byDate['2026-12-21'].recovery, 80);
  assert.equal(byDate['2026-12-21'].sleep, 6, 'senza totale si sommano le fasi');
  assert.equal(byDate['2026-12-22'].sleep, 6, 'senza fasi si toglie il tempo sveglio');
  assert.equal(byDate['2026-12-21'].weight, 68.9, 'un campione dopo mezzanotte UTC cade nel giorno locale giusto');
  assert.equal(byDate['2026-12-21'].rhr, 48, 'il campione FC a riposo è accettato quando manca il riepilogo');

  assert.equal(out.workouts.length, 3);
  const run = out.workouts.filter(function (w) { return w.id === 'ohs_w1'; })[0];
  assert.equal(run.source, 'openhealthsync');
  assert.equal(run.date, '2026-12-20');
  assert.equal(run.name, 'Running');
  assert.equal(run.sport, 'corsa');
  assert.equal(run.duration, 60);
  assert.equal(run.distance, 10);
  assert.equal(run.avgHr, 150);
  assert.equal(run.maxHr, 178);
  assert.equal(run.elevation, 121);
  assert.match(run.notes, /Open Health Sync · garmin/);
  const longId = out.workouts.filter(function (w) { return w.sport === 'palestra'; })[0];
  assert.match(longId.id, /^ohs_[0-9a-f]{20}$/, 'un id esterno lunghissimo si accorcia con l’hash');
  assert.equal(longId.duration, 45, 'senza durata si usa inizio e fine');
  const cycling = out.workouts.filter(function (w) { return w.sport === 'ciclismo'; })[0];
  assert.ok(cycling, 'senza provider non si perde l’allenamento');
});

test('Open Health Sync: rispetta il consenso per sorgente e categoria di OHS', function () {
  const consents = {
    data: [{
      provider: 'oura',
      categories: [
        { category: 'sleep', granted: true },
        { category: 'heart', granted: false },
        { category: 'activity', granted: false },
        { category: 'body', granted: false },
        { category: 'glucose', granted: false }
      ]
    }]
  };
  const out = ohs.normalizeData({
    user: { id: 'u1', timezone: 'Europe/Rome' },
    consents: consents,
    daily: [
      {
        date: '2026-12-20', resting_hr: 50, hrv_avg_ms: 60, strain_score: 10,
        sources: { resting_hr: 'oura', hrv_avg_ms: 'garmin', strain_score: 'oura' }, provider: 'oura'
      }
    ],
    sleep: [{
      provider: 'oura', metadata: { timezone: 'Europe/Rome' },
      bedtime_start: '2026-12-19T23:00:00Z', bedtime_end: '2026-12-20T06:30:00Z',
      total_sleep_seconds: 25200, hrv_avg_ms: 65, resting_hr: 49
    }],
    samples: {
      body_mass: [{ value: 70, start_date: '2026-12-20T08:00:00Z', provider: 'oura' }],
      blood_glucose: [{ value: 95, start_date: '2026-12-20T08:00:00Z', provider: 'oura' }],
      hrv_rmssd: [{ value: 68, start_date: '2026-12-20T08:00:00Z', provider: 'garmin' }]
    },
    workouts: [
      { id: 1, provider: 'oura', activity_type: 'running', start_date: '2026-12-20T12:00:00Z', duration_s: 3600 },
      { id: 2, provider: 'garmin', activity_type: 'cycling', start_date: '2026-12-20T12:00:00Z', duration_s: 1800 }
    ]
  });
  const day = out.rows.filter(function (row) { return row.date === '2026-12-20'; })[0];
  assert.equal(day.rhr, undefined, 'la FC di oura non è concessa');
  assert.equal(day.strain, undefined, 'lo strain di oura non è concesso');
  assert.equal(day.sleep, 7, 'il sonno di oura è concesso');
  assert.equal(day.weight, undefined, 'il peso di oura non è concesso');
  assert.equal(day.glucose, undefined, 'la glicemia di oura non è concessa');
  assert.equal(day.hrv, 60, 'l’HRV di garmin (senza consenso registrato) passa');
  assert.equal(out.workouts.length, 1);
  assert.equal(out.workouts[0].id, 'ohs_2', 'solo l’allenamento di garmin è concesso');
});

test('Open Health Sync: le misure importate non sovrascrivono i manuali e portano fonte e data', function () {
  const existing = [{ id: 'hm_1', date: '2026-12-20', weight: 70, rhr: 50, source: 'manuale', note: 'mio' }];
  const merged = health.importRows(existing, [
    { date: '2026-12-20', rhr: 48, hrv: 62, sleep: 7, bodyFat: 18.2, leanMass: 55.1, glucose: 95, strain: 12.3 },
    { date: '2026-12-21', glucose: 88 }
  ], 'Open Health Sync', { syncedAt: 1767000000000 });
  const day20 = merged.metrics.filter(function (m) { return m.date === '2026-12-20'; })[0];
  assert.equal(day20.weight, 70, 'il peso manuale resta');
  assert.equal(day20.rhr, 50, 'la FC a riposo manuale resta');
  assert.equal(day20.hrv, 62);
  assert.equal(day20.bodyFat, 18.2);
  assert.equal(day20.leanMass, 55.1);
  assert.equal(day20.glucose, 95);
  assert.equal(day20.sleep, 7);
  assert.equal(day20.source, 'Open Health Sync');
  assert.equal(day20.syncedAt, 1767000000000);
  assert.equal(day20.date, '2026-12-20');
  const day21 = merged.metrics.filter(function (m) { return m.date === '2026-12-21'; })[0];
  assert.equal(day21.glucose, 88);
  assert.equal(day21.source, 'Open Health Sync');
  assert.ok(health.METRICS.some(function (m) { return m.key === 'bodyFat'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'leanMass'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'glucose'; }));
});

test('Open Health Sync: la sincronizzazione importa misure e allenamenti, pagina e non duplica', async function () {
  const ctx = syncContext();
  const athlete = connectedAthlete();
  const handler = ohsFixture();
  await withFetch(handler, async function (calls) {
    const first = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(first.ok, true, first.error || '');
    assert.equal(first.metrics, 2);
    assert.equal(first.days, 1);
    assert.equal(first.added, 1);
    assert.ok(calls.some(function (call) { return call.url.indexOf('/v1/users/u1/daily') > 0 && call.url.indexOf('cursor=pagina-2') > 0; }),
      'la seconda pagina del riepilogo viene letta');
    assert.ok(calls.every(function (call) { return call.init.headers.Authorization === 'Bearer ohs_sk_testkey12345'; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/samples?type=blood_glucose') > 0; }));
    const slot = athlete.integrations.openhealthsync;
    assert.ok(slot.lastSync > 0);
    assert.equal(slot.error, '');
    assert.equal(slot.needsReauth, false);
    const day20 = athlete.metrics.filter(function (m) { return m.date === '2026-12-20'; })[0];
    assert.equal(day20.weight, 70, 'il valore manuale resta');
    assert.equal(day20.rhr, 45, 'la FC manuale resta');
    assert.equal(day20.hrv, 62);
    assert.equal(day20.recovery, 67);
    assert.equal(day20.strain, 12.3);
    assert.equal(day20.sleep, 7);
    assert.equal(day20.spo2, 97);
    assert.equal(day20.bodyFat, 18.2);
    assert.equal(day20.leanMass, 55.1);
    assert.equal(day20.glucose, 95);
    assert.equal(day20.source, 'Open Health Sync');
    assert.equal(day20.syncedAt, slot.lastSync);
    assert.match(day20.id, /^hm_/);
    const day19 = athlete.metrics.filter(function (m) { return m.date === '2026-12-19'; })[0];
    assert.equal(day19.rhr, 49);
    assert.equal(day19.hrv, 70);
    assert.equal(day19.source, 'Open Health Sync');
    assert.equal(athlete.activities.length, 1);
    assert.equal(ctx.rows.provider, 'oauth-openhealthsync');
    assert.equal(athlete.activities[0].id, 'ohs_w1');
    assert.equal(athlete.activities[0].source, 'openhealthsync');
    assert.equal(athlete.activities[0].sport, 'corsa');
    assert.ok(ctx.rows.audits.some(function (row) {
      return row.action === 'connections.sync' && row.extra && row.extra.provider === 'openhealthsync' && row.extra.metrics === 2;
    }));

    const metricsBefore = athlete.metrics.length;
    const second = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(second.ok, true, second.error || '');
    assert.equal(second.metrics, 0, 'la stessa giornata non viene importata due volte');
    assert.equal(second.added, 0, 'lo stesso allenamento non viene aggiunto due volte');
    assert.equal(athlete.metrics.length, metricsBefore);
    assert.equal(athlete.activities.length, 1);
  });
});

test('Open Health Sync: senza risposta dice il motivo e riprova senza duplicati', async function () {
  const ctx = syncContext();
  const athlete = connectedAthlete();
  const fixture = ohsFixture();
  let broken = true;
  const handler = function (url, init, n) {
    if (broken) throw new Error('ECONNREFUSED');
    return fixture(url, init, n);
  };
  await withFetch(handler, async function () {
    const failed = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(failed.ok, false);
    assert.match(athlete.integrations.openhealthsync.error, /non raggiungibile/i);
    assert.equal(athlete.integrations.openhealthsync.lastSync, 0);
    assert.equal(athlete.metrics.length, 1, 'nessuna misura parziale');
    assert.equal(athlete.activities.length, 0);

    broken = false;
    const retried = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(retried.ok, true, retried.error || '');
    assert.ok(athlete.integrations.openhealthsync.lastSync > 0);
    assert.equal(athlete.integrations.openhealthsync.error, '');
    const metricCount = athlete.metrics.length;
    const again = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(again.ok, true, again.error || '');
    assert.equal(athlete.metrics.length, metricCount, 'il nuovo tentativo non duplica');
    assert.equal(athlete.activities.length, 1, 'il nuovo tentativo non duplica gli allenamenti');
  });
});

test('Open Health Sync: un HTTP 503 del servizio lascia l’ultima sincronizzazione e lo dice', async function () {
  const ctx = syncContext();
  const athlete = connectedAthlete({ integrations: { lastSync: 1766000000000 } });
  await withFetch(function (url) {
    const pathname = new URL(url).pathname;
    if (pathname === '/v1/users/u1') return jsonResponse({ id: 'u1', external_ref: 'a1' });
    return jsonResponse({ detail: 'down' }, 503);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(result.ok, false);
    assert.match(result.error, /HTTP 503/);
    assert.equal(athlete.integrations.openhealthsync.lastSync, 1766000000000);
    assert.match(athlete.integrations.openhealthsync.error, /non risponde/i);
  });
});

test('Open Health Sync: senza consenso ai dati di salute non si scarica nulla', async function () {
  const ctx = syncContext();
  const athlete = connectedAthlete({ consents: [] });
  await withFetch(function () { assert.fail('senza consenso non si chiama OHS'); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'openhealthsync');
    assert.equal(result.ok, false);
    assert.equal(result.code, 'health-consent');
    assert.match(athlete.integrations.openhealthsync.error, /consenso/i);
    assert.equal(athlete.integrations.openhealthsync.lastSync, 0);
  });
});

test('Open Health Sync: il collegamento richiede il consenso, verifica l’utente e salva i segreti cifrati', async function () {
  const withoutConsent = { id: 'a1', integrations: {}, consents: [] };
  const first = routeContext({
    athlete: withoutConsent,
    body: { provider: 'openhealthsync', consent: true, baseUrl: 'https://ohs.example', apiKey: 'ohs_sk_abcdefgh1234' },
    ctx: { pathname: '/api/connections/authorize' }
  });
  await connections.handle(first.ctx);
  assert.equal(first.res.status, 409);
  assert.equal(first.res.body.code, 'health-consent');

  const withConsent = { id: 'a1', integrations: {}, consents: [consentGranted('a1')] };
  const badUrl = routeContext({
    athlete: withConsent,
    body: { provider: 'openhealthsync', consent: true, baseUrl: 'ftp://ohs.example', apiKey: 'ohs_sk_abcdefgh1234' },
    ctx: { pathname: '/api/connections/authorize' }
  });
  await connections.handle(badUrl.ctx);
  assert.equal(badUrl.res.status, 400);

  const fixture = ohsFixture();
  await withFetch(fixture, async function (calls) {
    const connected = routeContext({
      athlete: withConsent,
      body: {
        provider: 'openhealthsync', consent: true, baseUrl: 'https://ohs.example/', apiKey: 'ohs_sk_abcdefgh1234',
        webhookSecret: WEBHOOK_SECRET
      },
      ctx: { pathname: '/api/connections/authorize' }
    });
    await connections.handle(connected.ctx);
    assert.equal(connected.res.status, 200, JSON.stringify(connected.res.body));
    assert.equal(connected.res.body.connected, true);
    assert.equal(connected.res.body.account, 'a1');
    assert.match(connected.res.body.webhookUrl, /\/api\/connections\/openhealthsync\/hook\?athlete=a1$/);
    assert.ok(calls.some(function (call) { return call.url.indexOf('/v1/users?external_ref=a1') > 0; }));
  });
  const slot = withConsent.integrations.openhealthsync;
  assert.equal(slot.connected, true);
  assert.equal(slot.baseUrl, 'https://ohs.example');
  assert.equal(slot.userId, 'u1');
  assert.equal(slot.externalRef, 'a1');
  assert.equal(slot.timezone, 'Europe/Rome');
  assert.equal(slot.webhookEnabled, true);
  assert.equal(secrets.open(slot.sealedKey, process.env), 'ohs_sk_abcdefgh1234');
  assert.equal(secrets.open(slot.sealedWebhookSecret, process.env), WEBHOOK_SECRET);
  assert.equal(JSON.stringify(connectedWithSecret(withConsent)).indexOf('ohs_sk_abcdefgh1234'), -1, 'la chiave non esce dal server');
});

function connectedWithSecret(athlete) {
  const slot = athlete.integrations.openhealthsync;
  return { connected: slot.connected, sealedKey: slot.sealedKey, sealedWebhookSecret: slot.sealedWebhookSecret };
}

test('Open Health Sync: il webhook firmato avvia la sincronizzazione una volta sola e rifiuta firme false', async function () {
  const athlete = connectedAthlete({ integrations: { sealedWebhookSecret: sealed(WEBHOOK_SECRET) } });
  const ctx = syncContext();
  const fixture = ohsFixture();
  const event = { id: 'evt_1', type: 'data.written', data: { user_id: 'u1', external_ref: 'a1', provider: 'garmin' } };
  const raw = JSON.stringify(event);
  const ts = Math.floor(Date.now() / 1000);
  const signature = ohs.signWebhook(WEBHOOK_SECRET, 'wh_evt_1', ts, raw);
  await withFetch(fixture, async function (calls) {
    const { ctx: hookCtx, res } = routeContext({
      athlete: athlete,
      ctx: {
        pathname: '/api/connections/openhealthsync/hook',
        params: new URLSearchParams('athlete=a1'),
        req: {
          method: 'POST',
          headers: { 'webhook-id': 'wh_evt_1', 'webhook-timestamp': String(ts), 'webhook-signature': signature },
          fcRawBody: Buffer.from(raw)
        },
        body: async function () { return event; },
        save: async function () { ctx.rows.saves += 1; return true; },
        saveActivities: ctx.saveActivities,
        audit: ctx.audit
      }
    });
    assert.equal(await connections.publicHandle(hookCtx), true);
    assert.equal(res.status, 200, JSON.stringify(res.body));
    for (let i = 0; i < 100 && !(athlete.integrations.openhealthsync.lastSync > 0); i += 1) {
      await new Promise(function (resolve) { setTimeout(resolve, 5); });
    }
    assert.ok(athlete.integrations.openhealthsync.lastSync > 0, 'il webhook avvia la sincronizzazione');
    const syncCalls = calls.length;
    const duplicate = routeContext({
      athlete: athlete,
      ctx: {
        pathname: '/api/connections/openhealthsync/hook',
        params: new URLSearchParams('athlete=a1'),
        req: {
          method: 'POST',
          headers: { 'webhook-id': 'wh_evt_1', 'webhook-timestamp': String(ts), 'webhook-signature': signature },
          fcRawBody: Buffer.from(raw)
        },
        body: async function () { return event; }
      }
    });
    assert.equal(await connections.publicHandle(duplicate.ctx), true);
    assert.equal(duplicate.res.status, 200);
    assert.equal(duplicate.res.body.duplicate, true);
    await new Promise(function (resolve) { setTimeout(resolve, 15); });
    assert.equal(calls.length, syncCalls, 'l’evento ripetuto non risincronizza');

    const bad = routeContext({
      athlete: athlete,
      ctx: {
        pathname: '/api/connections/openhealthsync/hook',
        params: new URLSearchParams('athlete=a1'),
        req: {
          method: 'POST',
          headers: { 'webhook-id': 'wh_evt_2', 'webhook-timestamp': String(ts), 'webhook-signature': 'v1,AAAA' },
          fcRawBody: Buffer.from(raw)
        },
        body: async function () { return event; }
      }
    });
    assert.equal(await connections.publicHandle(bad.ctx), true);
    assert.equal(bad.res.status, 401);

    const otherUser = { id: 'evt_other', type: 'data.written', data: { user_id: 'altro' } };
    const rawOther = JSON.stringify(otherUser);
    const sigOther = ohs.signWebhook(WEBHOOK_SECRET, 'wh_other', ts, rawOther);
    const ignored = routeContext({
      athlete: athlete,
      ctx: {
        pathname: '/api/connections/openhealthsync/hook',
        params: new URLSearchParams('athlete=a1'),
        req: {
          method: 'POST',
          headers: { 'webhook-id': 'wh_other', 'webhook-timestamp': String(ts), 'webhook-signature': sigOther },
          fcRawBody: Buffer.from(rawOther)
        },
        body: async function () { return otherUser; }
      }
    });
    assert.equal(await connections.publicHandle(ignored.ctx), true);
    assert.equal(ignored.res.status, 200);
    assert.equal(ignored.res.body.ignored, true);
  });
});

test('Open Health Sync: il segreto del webhook si salva a mano o si registra su OHS', async function () {
  const athlete = connectedAthlete();
  const bySecret = routeContext({
    athlete: athlete,
    body: { mode: 'secret', secret: WEBHOOK_SECRET },
    ctx: { pathname: '/api/connections/openhealthsync/webhook' }
  });
  await connections.handle(bySecret.ctx);
  assert.equal(bySecret.res.status, 200, JSON.stringify(bySecret.res.body));
  assert.equal(athlete.integrations.openhealthsync.webhookEnabled, true);
  assert.equal(secrets.open(athlete.integrations.openhealthsync.sealedWebhookSecret, process.env), WEBHOOK_SECRET);

  const fixture = ohsFixture();
  await withFetch(fixture, async function (calls) {
    const registered = routeContext({
      athlete: athlete,
      body: { mode: 'register' },
      ctx: { pathname: '/api/connections/openhealthsync/webhook' }
    });
    await connections.handle(registered.ctx);
    assert.equal(registered.res.status, 200, JSON.stringify(registered.res.body));
    assert.equal(registered.res.body.registered, true);
    assert.equal(athlete.integrations.openhealthsync.webhookId, 'wh_1');
    assert.ok(calls.some(function (call) {
      return call.url === 'https://ohs.example/v1/webhooks' && call.init.method === 'POST' &&
        String(call.init.body).indexOf('data.written') > 0;
    }));
  });
});

test('Open Health Sync: pannello atleta con collegamento, webhook e stato nella scheda Salute', function () {
  const root = path.join(__dirname, '..');
  const connectionsUi = fs.readFileSync(path.join(root, 'extras-connections.js'), 'utf8');
  assert.match(connectionsUi, /function openHealthSyncBlock\(athlete, provider\)/);
  assert.match(connectionsUi, /data-ohs-connect="1"/);
  assert.match(connectionsUi, /data-ohs-webhook-save="1"/);
  assert.match(connectionsUi, /data-ohs-webhook-register="1"/);
  assert.match(connectionsUi, /data-conn-sync="openhealthsync"/);
  assert.match(connectionsUi, /data-conn-revoke="openhealthsync"/);
  assert.match(connectionsUi, /\/api\/connections\/openhealthsync\/webhook/);
  const clinic = fs.readFileSync(path.join(root, 'extras-clinic.js'), 'utf8');
  assert.match(clinic, /Open Health Sync · /);
  assert.match(clinic, /data\.sources && data\.sources\.openhealthsync/);
  assert.match(clinic, /clinicBodyFat/);
  assert.match(clinic, /clinicLeanMass/);
  assert.match(clinic, /clinicGlucose/);
});
