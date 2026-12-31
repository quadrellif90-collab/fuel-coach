'use strict';

/* Garmin Connect Personal: Body Battery, stress, SpO2, idratazione e ciclo
   mestruale importati con fonte e data, dati mancanti vuoti, revoca della
   chiave. La rete è finta, come nelle prove di sincronizzazione. */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('node:fs');
const path = require('node:path');
const secrets = require('../secrets.js');
const oauth = require('../oauth.js');
const health = require('../health.js');
const connections = require('../routes/connections.js');

process.env.FC_SECRET_KEY = crypto.randomBytes(32).toString('hex');

function sealed(value) {
  return secrets.seal(value, process.env);
}

function context() {
  const rows = { activities: [], audits: [], saves: 0 };
  return {
    rows: rows,
    state: { providers: {} },
    save: async function () { rows.saves += 1; return true; },
    saveActivities: async function (athlete, provider, activities) {
      rows.activities = rows.activities.concat(activities);
      rows.provider = provider;
      return { added: activities.length, total: rows.activities.length };
    },
    audit: function (action, target, extra) { rows.audits.push({ action: action, target: target, extra: extra }); }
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

function jsonResponse(payload, status) {
  return {
    ok: (status || 200) >= 200 && (status || 200) < 300,
    status: status || 200,
    text: async function () { return JSON.stringify(payload); }
  };
}

function routeContext(overrides) {
  const opts = overrides || {};
  const res = { status: 0, body: null };
  const athlete = opts.athlete;
  const ctx = Object.assign({
    req: { method: 'POST' },
    res: res,
    params: new URLSearchParams(),
    state: { providers: {} },
    role: 'atleta',
    selfId: 'a1',
    sess: {},
    ready: true,
    today: '2026-12-26',
    body: async function () { return opts.body || {}; },
    json: function (response, status, payload) { res.status = status; res.body = payload; return true; },
    save: async function () { return true; },
    audit: function () {},
    athlete: function (id) { return id === 'a1' ? athlete : null; },
    origin: 'https://app.example'
  }, opts.ctx || {});
  return { ctx: ctx, res: res };
}

function garminAthlete(today) {
  return {
    id: 'a1',
    name: 'Prova',
    activities: [],
    consents: [{ id: 'cs_garmin', subject: 'a1', kind: 'health-data', version: '2026-11', granted: true, at: Date.now() }],
    metrics: [{ id: 'hm_1', date: today, weight: 70, rhr: 50, source: 'manuale', note: 'mio' }],
    integrations: {
      garmin: {
        connected: true,
        sealedApiKey: sealed('chiave-garmin'),
        sealedToken: sealed('token-garmin'),
        tokenExpiresAt: Math.floor(Date.now() / 1000) + 3600,
        lastSync: Date.parse(today + 'T00:00:00Z'),
        error: ''
      }
    }
  };
}

function garminRoutes(today, overrides) {
  const opts = overrides || {};
  return function (url) {
    if (url.indexOf('/activitylist-service/activities/search/activities') > 0) {
      return jsonResponse(opts.activities || []);
    }
    if (url.indexOf('/wellness-service/wellness/bodyBattery/reports/daily') > 0) {
      return jsonResponse([
        { date: today, bodyBatteryValuesArray: [[0, 30], [1, 76]] }
      ]);
    }
    if (url.indexOf('/usersummary-service/stats/stress/daily/') > 0) {
      return jsonResponse([{ calendarDate: today, avgStressLevel: 31.8 }]);
    }
    if (url.indexOf('/usersummary-service/stats/hydration/daily/') > 0) {
      return jsonResponse([{ calendarDate: today, valueInML: 2250 }]);
    }
    if (url.indexOf('/wellness-service/wellness/daily/spo2/') > 0) {
      if (url.indexOf('/' + today) > 0) return jsonResponse({ averageSpO2: 97.6, lowestSpO2: 93 });
      return jsonResponse({}, 204);
    }
    if (url.indexOf('/periodichealth-service/menstrualcycle/calendar/') > 0) {
      return jsonResponse([{ startDate: today, periodLength: 5, cycleLength: 29 }]);
    }
    if (url.indexOf('/periodichealth-service/menstrualcycle/dayview/') > 0) {
      return jsonResponse({ cycleDay: 3, phase: 'menstrual', cycleStartDate: today, cycleLength: 29, periodLength: 5 });
    }
    assert.fail('indirizzo Garmin inatteso: ' + url);
  };
}

test('Garmin: le richieste dei dati di recupero costruiscono gli indirizzi giusti', function () {
  assert.ok(oauth.garminHealthRequest('bodyBattery', '', { startDate: '2026-12-01', endDate: '2026-12-20' }).error);
  assert.ok(oauth.garminHealthRequest('sconosciuto', 'tok', { startDate: '2026-12-01', endDate: '2026-12-20' }).error);
  assert.ok(oauth.garminHealthRequest('stress', 'tok', { startDate: 'ieri', endDate: '2026-12-20' }).error);

  const battery = oauth.garminHealthRequest('bodyBattery', 'tok', { startDate: '2026-12-01', endDate: '2026-12-20' });
  assert.equal(battery.ok, true);
  assert.equal(battery.headers.Authorization, 'Bearer tok');
  assert.ok(battery.url.indexOf('/wellness-service/wellness/bodyBattery/reports/daily?startDate=2026-12-01&endDate=2026-12-20') > 0, battery.url);

  const stress = oauth.garminHealthRequest('stress', 'tok', { startDate: '2026-12-01', endDate: '2026-12-20' });
  assert.ok(stress.url.indexOf('/usersummary-service/stats/stress/daily/2026-12-01/2026-12-20') > 0, stress.url);
  const hydration = oauth.garminHealthRequest('hydration', 'tok', { startDate: '2026-12-01', endDate: '2026-12-20' });
  assert.ok(hydration.url.indexOf('/usersummary-service/stats/hydration/daily/2026-12-01/2026-12-20') > 0, hydration.url);

  const spo2 = oauth.garminHealthRequest('spo2', 'tok', { date: '2026-12-20' });
  assert.ok(spo2.url.indexOf('/wellness-service/wellness/daily/spo2/2026-12-20') > 0, spo2.url);
  const calendar = oauth.garminHealthRequest('menstrualCycle', 'tok', { startDate: '2026-10-01', endDate: '2026-12-20' });
  assert.ok(calendar.url.indexOf('/periodichealth-service/menstrualcycle/calendar/2026-10-01/2026-12-20') > 0, calendar.url);
  const day = oauth.garminHealthRequest('menstrualDay', 'tok', { date: '2026-12-20' });
  assert.ok(day.url.indexOf('/periodichealth-service/menstrualcycle/dayview/2026-12-20?todayDate=2026-12-20') > 0, day.url);
});

test('Garmin: normalizza Body Battery, stress, idratazione, SpO2 e ciclo mestruale', function () {
  const normalized = oauth.normalizeGarminHealth({
    bodyBattery: [{ date: '2026-12-20', bodyBatteryValuesArray: [[0, 35], [1, 72], [2, 48]], charged: 60, drained: 40 }],
    stress: [{ calendarDate: '2026-12-20', avgStressLevel: 34.6 }, { calendarDate: '2026-12-21', value: 28 }],
    hydration: [{ calendarDate: '2026-12-20', valueInML: 2150 }, { calendarDate: '2026-12-21', value: 1500 }],
    spo2: [
      { date: '2026-12-20', payload: { averageSpO2: 97.4, lowestSpO2: 93 } },
      { date: '2026-12-21', payload: { latestSpO2: 98 } },
      { date: '2026-12-22', payload: {} }
    ],
    menstrualCycle: [{ startDate: '2026-11-28', periodLength: 5, cycleLength: 28 }],
    menstrualDay: { cycleDay: 23, phase: 'luteal', cycleStartDate: '2026-11-28', cycleLength: 28, periodLength: 5 }
  });
  const byDate = {};
  normalized.rows.forEach(function (row) { byDate[row.date] = row; });
  assert.equal(byDate['2026-12-20'].bodyBattery, 72);
  assert.equal(byDate['2026-12-20'].stress, 35);
  assert.equal(byDate['2026-12-20'].hydration, 2.15);
  assert.equal(byDate['2026-12-20'].spo2, 97);
  assert.equal(byDate['2026-12-21'].bodyBattery, undefined, 'senza Body Battery il campo resta vuoto');
  assert.equal(byDate['2026-12-21'].stress, 28);
  assert.equal(byDate['2026-12-21'].hydration, 1.5);
  assert.equal(byDate['2026-12-21'].spo2, 98);
  assert.equal(byDate['2026-12-22'], undefined, 'un giorno senza valori non diventa una riga');
  assert.equal(normalized.cycle.lastPeriodStart, '2026-11-28');
  assert.equal(normalized.cycle.periodLength, 5);
  assert.equal(normalized.cycle.cycleLength, 28);
  assert.equal(normalized.cycle.cycleDay, 23);
  assert.equal(normalized.cycle.phase, 'luteal');
  assert.equal(normalized.cycle.cycles.length, 1);

  const empty = oauth.normalizeGarminHealth({});
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.cycle, null);
  assert.ok(health.METRICS.some(function (m) { return m.key === 'bodyBattery'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'stress'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'hydration'; }));
});

test('Garmin: la sincronizzazione importa recupero, idratazione, SpO2 e ciclo senza sovrascrivere i manuali', async function () {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = context();
  const athlete = garminAthlete(today);
  await withFetch(garminRoutes(today), async function (calls) {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.equal(result.ok, true, result.error);
    assert.equal(result.metrics, 1);
    assert.equal(result.days, 0, 'la giornata esisteva già: i valori si fondono in quella');
    assert.ok(calls.some(function (call) { return call.url.indexOf('/bodyBattery/reports/daily') > 0; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/stats/stress/daily/') > 0; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/stats/hydration/daily/') > 0; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/daily/spo2/' + today) > 0; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/menstrualcycle/calendar/') > 0; }));
    assert.ok(calls.some(function (call) { return call.url.indexOf('/menstrualcycle/dayview/') > 0; }));
  });
  const slot = athlete.integrations.garmin;
  assert.ok(slot.lastSync > 0);
  assert.equal(slot.error, '');
  assert.equal(slot.needsReauth, false);
  const row = athlete.metrics.filter(function (m) { return m.date === today; })[0];
  assert.equal(row.weight, 70, 'il peso manuale resta');
  assert.equal(row.rhr, 50, 'la FC a riposo manuale resta');
  assert.equal(row.bodyBattery, 76);
  assert.equal(row.stress, 32);
  assert.equal(row.hydration, 2.25);
  assert.equal(row.spo2, 98);
  assert.equal(row.source, 'Garmin');
  assert.equal(row.syncedAt, slot.lastSync);
  assert.match(row.id, /^hm_/);
  const cycle = athlete.menstrualCycle;
  assert.equal(cycle.source, 'Garmin');
  assert.equal(cycle.syncedAt, slot.lastSync);
  assert.equal(cycle.lastPeriodStart, today);
  assert.equal(cycle.periodLength, 5);
  assert.equal(cycle.cycleLength, 29);
  assert.equal(cycle.cycleDay, 3);
  assert.equal(cycle.phase, 'menstrual');
  assert.ok(ctx.rows.audits.some(function (a) {
    return a.action === 'connections.sync' && a.extra && a.extra.provider === 'garmin' && a.extra.metrics === 1;
  }));
});

test('Garmin: senza consenso ai dati di salute non importa né si collega', async function () {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = context();
  const athlete = garminAthlete(today);
  athlete.consents = [];
  let calls = 0;
  await withFetch(function () { calls += 1; return jsonResponse({}); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.equal(result.ok, false);
    assert.equal(result.code, 'health-consent', result.error);
    assert.match(result.error, /Garmin Connect/);
  });
  assert.equal(calls, 0, 'senza consenso non si chiama Garmin');
  assert.equal(athlete.metrics.length, 1, 'nessuna misura sanitaria importata');

  const authorize = routeContext({
    athlete: athlete,
    body: { provider: 'garmin', consent: true, apiKey: 'chiave-garmin' },
    ctx: { pathname: '/api/connections/authorize' }
  });
  await connections.handle(authorize.ctx);
  assert.equal(authorize.res.status, 409, JSON.stringify(authorize.res.body));
  assert.equal(authorize.res.body.code, 'health-consent');

  const consent = routeContext({
    athlete: athlete,
    ctx: { pathname: '/api/connections/consent', req: { method: 'GET' }, params: new URLSearchParams('provider=garmin') }
  });
  await connections.handle(consent.ctx);
  assert.equal(consent.res.status, 200);
  assert.equal(consent.res.body.healthConsent, true, 'Garmin dichiara il consenso salute richiesto');
  assert.match(consent.res.body.healthConsentText, /Garmin/);
});

test('Garmin: i dati mancanti restano vuoti e il ciclo assente non ferma la sincronizzazione', async function () {
  const today = new Date().toISOString().slice(0, 10);
  const ctx = context();
  const athlete = garminAthlete(today);
  athlete.metrics = [];
  await withFetch(function (url) {
    if (url.indexOf('/activitylist-service/') > 0) return jsonResponse([]);
    if (url.indexOf('/bodyBattery/reports/daily') > 0) return jsonResponse({}, 204);
    if (url.indexOf('/stats/stress/daily/') > 0) return jsonResponse({}, 404);
    if (url.indexOf('/stats/hydration/daily/') > 0) return jsonResponse({});
    if (url.indexOf('/daily/spo2/') > 0) return jsonResponse({}, 204);
    if (url.indexOf('/menstrualcycle/calendar/') > 0) return jsonResponse({ message: 'non disponibile' }, 500);
    if (url.indexOf('/menstrualcycle/dayview/') > 0) throw new Error('endpoint ciclo assente');
    assert.fail('indirizzo Garmin inatteso: ' + url);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.equal(result.ok, true, result.error);
    assert.equal(result.metrics, 0);
    assert.equal(result.days, 0);
  });
  const slot = athlete.integrations.garmin;
  assert.equal(slot.error, '');
  assert.ok(slot.lastSync > 0);
  assert.equal(athlete.metrics.length, 0, 'nessuna misura inventata');
  assert.equal(athlete.menstrualCycle, undefined);
});

test('Garmin: la chiave si revoca dal collegamento e la revoca è registrata', async function () {
  const athlete = {
    id: 'a1',
    integrations: { garmin: { connected: true, sealedApiKey: sealed('k'), sealedToken: sealed('t') } }
  };
  const handled = routeContext({
    athlete: athlete,
    body: { provider: 'garmin' },
    ctx: { pathname: '/api/connections/revoke' }
  });
  await connections.handle(handled.ctx);
  assert.equal(handled.res.status, 200, JSON.stringify(handled.res.body));
  assert.equal(handled.res.body.ok, true);
  assert.equal(athlete.integrations.garmin, undefined);
  assert.ok(athlete.consents.some(function (c) { return c.provider === 'garmin' && c.revoked === true; }));
});

test('Garmin: scheda Salute e riquadro mostrano recupero, ciclo, fonte e revoca', function () {
  const root = path.join(__dirname, '..');
  const connectionsUi = fs.readFileSync(path.join(root, 'extras-connections.js'), 'utf8');
  assert.match(connectionsUi, /function garminBlock/);
  assert.match(connectionsUi, /Body Battery/);
  assert.match(connectionsUi, /ciclo mestruale/);
  assert.match(connectionsUi, /data-conn-revoke="garmin"/);
  const clinic = fs.readFileSync(path.join(root, 'extras-clinic.js'), 'utf8');
  assert.match(clinic, /data\.sources && data\.sources\.garmin/);
  assert.match(clinic, /Garmin Connect · /);
  assert.match(clinic, /Ciclo mestruale · /);
  assert.match(clinic, /cycle\.syncedAt/);
  assert.match(clinic, /cycle\.source/);
  assert.match(clinic, /clinicBodyBattery/);
  assert.match(clinic, /clinicStress/);
  assert.match(clinic, /clinicHydration/);
  const healthRoute = fs.readFileSync(path.join(root, 'routes/health.js'), 'utf8');
  assert.match(healthRoute, /garmin: sourceStatus\(athlete, 'garmin'\)/);
  assert.match(healthRoute, /menstrualCycle:/);
});
