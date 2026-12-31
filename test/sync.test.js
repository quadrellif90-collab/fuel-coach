'use strict';

/* Sincronizzazione delle attività dai servizi collegati (routes/connections.js).
   La rete è finta: si controlla la richiesta costruita, la gestione degli
   errori e cosa finisce nell'archivio. */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const secrets = require('../secrets.js');
const connections = require('../routes/connections.js');

process.env.FC_SECRET_KEY = crypto.randomBytes(32).toString('hex');

function sealed(value) {
  return secrets.seal(value, process.env);
}

function context(saved) {
  const rows = saved || { activities: [], audits: [], saves: 0 };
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

/* Sostituisce fetch per la durata di un test e restituisce le chiamate fatte. */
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

function stravaAthlete(overrides) {
  return Object.assign({
    id: 'a1',
    name: 'Prova',
    activities: [],
    integrations: {
      strava: {
        connected: true,
        sealedAccess: sealed('token-strava'),
        sealedRefresh: '',
        expiresAt: 0,
        lastSync: 0,
        error: ''
      }
    }
  }, overrides || {});
}

function garminConsent() {
  return [{ id: 'cs_garmin', subject: 'a1', kind: 'health-data', version: '2026-11', granted: true, at: Date.now() }];
}

const STRAVA_RUN = {
  id: 42,
  name: 'Corsa del mattino',
  sport_type: 'Run',
  start_date_local: '2026-05-01T07:00:00Z',
  moving_time: 3600,
  distance: 10000,
  average_heartrate: 152
};

test('Strava: le attività arrivano normalizzate e la sincronizzazione è registrata', async function () {
  const ctx = context();
  const athlete = stravaAthlete();
  await withFetch(function (url, init) {
    assert.ok(url.indexOf('/athlete/activities?after=') >= 0, 'indirizzo delle attività: ' + url);
    assert.strictEqual(init.headers.Authorization, 'Bearer token-strava');
    assert.ok(init.signal, 'la richiesta deve avere un tempo massimo');
    return jsonResponse([STRAVA_RUN]);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'strava');
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.added, 1);
    assert.strictEqual(result.received, 1);
  });
  assert.strictEqual(ctx.rows.activities.length, 1);
  assert.strictEqual(ctx.rows.activities[0].id, 'strava_42');
  assert.strictEqual(ctx.rows.activities[0].sport, 'corsa');
  assert.strictEqual(ctx.rows.provider, 'oauth-strava');
  const slot = athlete.integrations.strava;
  assert.ok(slot.lastSync > 0);
  assert.strictEqual(slot.error, '');
  assert.strictEqual(slot.needsReauth, false);
  assert.strictEqual(ctx.rows.audits[0].action, 'connections.sync');
  assert.strictEqual(ctx.rows.audits[0].extra.added, 1);
});

test('Strava: un 401 chiede di rifare il collegamento', async function () {
  const ctx = context();
  const athlete = stravaAthlete();
  await withFetch(function () {
    return jsonResponse({ errors: [{ resource: 'Athlete', field: 'access_token', code: 'invalid' }] }, 401);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'strava');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.needsReauth, true);
    assert.ok(/401/.test(result.error));
  });
  assert.strictEqual(athlete.integrations.strava.needsReauth, true);
  assert.strictEqual(ctx.rows.activities.length, 0);
});

test('un 429 non è un problema di autorizzazione', async function () {
  const ctx = context();
  const athlete = stravaAthlete();
  await withFetch(function () { return jsonResponse({}, 429); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'strava');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.needsReauth, false);
    assert.strictEqual(result.rateLimited, true);
  });
  assert.strictEqual(athlete.integrations.strava.needsReauth, false);
});

test('un servizio non collegato non fa richieste', async function () {
  const ctx = context();
  const athlete = { id: 'a1', integrations: {} };
  let calls = 0;
  await withFetch(function () { calls += 1; return jsonResponse([]); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'strava');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.error, 'servizio non collegato');
  });
  assert.strictEqual(calls, 0);
});

test('un servizio sconosciuto è rifiutato senza rete', async function () {
  const ctx = context();
  let calls = 0;
  await withFetch(function () { calls += 1; return jsonResponse([]); }, async function () {
    const result = await connections.syncProvider(ctx, { id: 'a1', integrations: {} }, 'mysports');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.error, 'servizio sconosciuto');
  });
  assert.strictEqual(calls, 0);
});

test('Garmin: senza la chiave personale non si scarica nulla', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: { garmin: { connected: true, error: '' } },
    consents: garminConsent()
  };
  let calls = 0;
  await withFetch(function () { calls += 1; return jsonResponse([]); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.strictEqual(result.ok, false);
    assert.ok(/chiave personale/i.test(result.error), result.error);
    assert.strictEqual(result.needsReauth, true);
  });
  assert.strictEqual(calls, 0, 'senza chiave non si chiama Garmin');
});

test('Garmin: la chiave diventa un token e le attività arrivano normalizzate', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: {
      garmin: { connected: true, sealedApiKey: sealed('chiave-garmin'), error: '' }
    },
    consents: garminConsent()
  };
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = Buffer.from(JSON.stringify({ exp: exp })).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const jwt = 'aaa.' + payload + '.ccc';
  await withFetch(function (url, init) {
    if (url.indexOf('/personalapitoken-service/personal-api/personal-api-key/token') > 0) {
      assert.strictEqual(init.headers.Authorization, 'ApiKey chiave-garmin');
      return { ok: true, status: 200, text: async function () { return jwt; } };
    }
    if (url.indexOf('/activitylist-service/activities/search/activities') > 0) {
      assert.strictEqual(init.headers.Authorization, 'Bearer ' + jwt);
      return jsonResponse([{
        activityId: 991,
        activityName: 'Giro in bici',
        startTimeLocal: '2026-11-20 07:30:00',
        activityType: { typeKey: 'cycling' },
        distance: 42000,
        duration: 5400,
        averageHR: 138,
        maxHR: 171
      }]);
    }
    if (url.indexOf('/wellness-service/wellness/bodyBattery/reports/daily') > 0) return jsonResponse([]);
    if (url.indexOf('/usersummary-service/stats/stress/daily/') > 0) return jsonResponse([]);
    if (url.indexOf('/usersummary-service/stats/hydration/daily/') > 0) return jsonResponse([]);
    if (url.indexOf('/wellness-service/wellness/daily/spo2/') > 0) return jsonResponse({}, 204);
    if (url.indexOf('/periodichealth-service/menstrualcycle/calendar/') > 0) return jsonResponse([]);
    if (url.indexOf('/periodichealth-service/menstrualcycle/dayview/') > 0) return jsonResponse({}, 404);
    assert.fail('indirizzo Garmin inatteso: ' + url);
  }, async function (calls) {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.strictEqual(result.ok, true, result.error);
    assert.strictEqual(result.added, 1);
    assert.ok(calls.length >= 8, 'scambio, attività e dati di recupero');
    assert.ok(calls.some(function (call) { return call.url.indexOf('/bodyBattery/reports/daily') > 0; }), 'Body Battery');
    assert.ok(calls.some(function (call) { return call.url.indexOf('/stats/stress/daily/') > 0; }), 'stress');
    assert.ok(calls.some(function (call) { return call.url.indexOf('/stats/hydration/daily/') > 0; }), 'idratazione');
    assert.ok(calls.some(function (call) { return call.url.indexOf('/daily/spo2/') > 0; }), 'SpO2');
  });
  const slot = athlete.integrations.garmin;
  assert.strictEqual(secrets.open(slot.sealedToken, process.env), jwt, 'il token resta cifrato');
  assert.strictEqual(slot.tokenExpiresAt, exp);
  assert.strictEqual(ctx.rows.activities[0].id, 'garmin_991');
  assert.strictEqual(ctx.rows.activities[0].sport, 'ciclismo');
  assert.strictEqual(ctx.rows.activities[0].duration, 90);
  assert.strictEqual(ctx.rows.activities[0].date, '2026-11-20');
});

test('Garmin: una chiave rifiutata chiede di ricollegare', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: { garmin: { connected: true, sealedApiKey: sealed('chiave-sbagliata'), error: '' } },
    consents: garminConsent()
  };
  await withFetch(function () {
    return jsonResponse({ message: 'unauthorized' }, 401);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'garmin');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.needsReauth, true);
    assert.ok(/401/.test(result.error));
  });
});

test('il token scaduto viene rinnovato prima di scaricare', async function () {
  const previousId = process.env.STRAVA_CLIENT_ID;
  const previousSecret = process.env.STRAVA_CLIENT_SECRET;
  process.env.STRAVA_CLIENT_ID = 'id-test';
  process.env.STRAVA_CLIENT_SECRET = 'sec-test';
  const ctx = context();
  const athlete = stravaAthlete();
  athlete.integrations.strava.expiresAt = 1;
  athlete.integrations.strava.sealedRefresh = sealed('refresh-vecchio');
  try {
    await withFetch(function (url, init, count) {
      if (count === 1) {
        assert.ok(url.indexOf('strava.com/oauth/token') >= 0, 'prima chiamata al token: ' + url);
        assert.ok(String(init.body).indexOf('grant_type=refresh_token') >= 0);
        return jsonResponse({ access_token: 'token-nuovo', refresh_token: 'refresh-nuovo', expires_in: 21600 });
      }
      assert.strictEqual(init.headers.Authorization, 'Bearer token-nuovo');
      return jsonResponse([STRAVA_RUN]);
    }, async function (calls) {
      const result = await connections.syncProvider(ctx, athlete, 'strava');
      assert.strictEqual(result.ok, true);
      assert.strictEqual(calls.length, 2);
    });
  } finally {
    if (previousId === undefined) delete process.env.STRAVA_CLIENT_ID;
    else process.env.STRAVA_CLIENT_ID = previousId;
    if (previousSecret === undefined) delete process.env.STRAVA_CLIENT_SECRET;
    else process.env.STRAVA_CLIENT_SECRET = previousSecret;
  }
  const slot = athlete.integrations.strava;
  assert.strictEqual(secrets.open(slot.sealedAccess, process.env), 'token-nuovo');
  assert.strictEqual(secrets.open(slot.sealedRefresh, process.env), 'refresh-nuovo');
  assert.ok(slot.expiresAt > 0);
  assert.strictEqual(ctx.rows.activities.length, 1);
});

test('Polar: senza identificativo la richiesta non parte e non serve riautorizzare', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: { polar: { connected: true, sealedAccess: sealed('t'), expiresAt: 0, error: '' } }
  };
  let calls = 0;
  await withFetch(function () { calls += 1; return jsonResponse({}); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'polar');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.needsReauth, false);
    assert.ok(/identificativo/i.test(result.error));
  });
  assert.strictEqual(calls, 0);
  assert.strictEqual(athlete.integrations.polar.needsReauth, false);
  assert.ok(/identificativo/i.test(athlete.integrations.polar.error));
});

test('Polar: le esercitazioni arrivano da POST /users/<id>/exercise-transactions', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: {
      polar: { connected: true, sealedAccess: sealed('t'), expiresAt: 0, userId: 'u-9', error: '' }
    }
  };
  await withFetch(function (url, init) {
    assert.ok(url.indexOf('/users/u-9/exercise-transactions') >= 0, 'indirizzo Polar: ' + url);
    assert.strictEqual(init.method, 'POST');
    return jsonResponse({
      exercises: [{ id: 'e1', startTime: '2026-05-02T08:00:00', sport: 'RUNNING', duration: 'PT45M', distance: 8000 }]
    });
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'polar');
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.added, 1);
  });
  assert.strictEqual(ctx.rows.activities[0].id, 'polar_e1');
  assert.strictEqual(ctx.rows.activities[0].duration, 45);
  assert.strictEqual(ctx.rows.activities[0].sport, 'corsa');
});

test('COROS: le attività stanno in data e il periodo è in chiaro', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    integrations: { coros: { connected: true, sealedAccess: sealed('t'), expiresAt: 0, error: '' } }
  };
  await withFetch(function (url) {
    assert.ok(url.indexOf('startDate=') >= 0, 'periodo COROS: ' + url);
    assert.ok(/startDate=\d{4}-\d{2}-\d{2}/.test(url), 'data in chiaro: ' + url);
    return jsonResponse({
      data: [{ id: 'c1', startTime: '2026-05-03T06:30:00', name: 'Bici', sportType: 'Ride', duration: 5400, distance: 45000 }]
    });
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'coros');
    assert.strictEqual(result.ok, true);
    assert.strictEqual(result.added, 1);
  });
  assert.strictEqual(ctx.rows.activities[0].id, 'coros_c1');
  assert.strictEqual(ctx.rows.activities[0].sport, 'ciclismo');
  assert.strictEqual(ctx.rows.activities[0].duration, 90);
});

test('un servizio irraggiungibile non lancia e lascia il motivo nel pannello', async function () {
  const ctx = context();
  const athlete = stravaAthlete();
  await withFetch(function () {
    throw new Error('rete assente');
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'strava');
    assert.strictEqual(result.ok, false);
    assert.strictEqual(result.error, 'rete assente');
  });
  assert.strictEqual(athlete.integrations.strava.error, 'rete assente');
  assert.strictEqual(ctx.rows.activities.length, 0);
});
