'use strict';

/* WHOOP: OAuth, recupero e sonno nelle misure salute, allenamenti, consenso
   ai dati di salute e scollegamento. La rete è finta, come nelle prove di
   sincronizzazione. */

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

function consentGranted(athleteId) {
  return {
    id: 'cs_whoop',
    subject: athleteId || 'a1',
    kind: 'health-data',
    version: '2026-11',
    granted: true,
    at: Date.now()
  };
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

test('WHOOP: OAuth, scope, token, rinnovo e revoca', function () {
  const info = oauth.PROVIDERS.whoop;
  assert.equal(info.kind, 'training');
  assert.equal(info.flow, 'oauth2');
  assert.equal(info.authorizeUrl, 'https://api.prod.whoop.com/oauth/oauth2/auth');
  assert.equal(info.tokenUrl, 'https://api.prod.whoop.com/oauth/oauth2/token');
  assert.equal(info.revokeUrl, 'https://api.prod.whoop.com/developer/v2/user/access');
  assert.deepEqual(info.envKeys, ['WHOOP_CLIENT_ID', 'WHOOP_CLIENT_SECRET']);
  ['read:recovery', 'read:cycles', 'read:sleep', 'read:workout', 'read:profile', 'offline'].forEach(function (scope) {
    assert.ok(info.scope.indexOf(scope) >= 0, 'manca lo scope ' + scope);
  });

  const auth = oauth.authorizeUrl('whoop', {
    clientId: 'id-whoop',
    redirectUri: 'https://app.example/api/connections/callback?provider=whoop',
    state: '12345678'
  });
  assert.equal(auth.ok, true);
  const url = new URL(auth.url);
  assert.equal(url.searchParams.get('client_id'), 'id-whoop');
  assert.equal(url.searchParams.get('scope'), info.scope);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('state'), '12345678');

  const token = oauth.tokenRequest('whoop', {
    code: 'codice-1', clientId: 'id-whoop', clientSecret: 'segreto',
    redirectUri: 'https://app.example/api/connections/callback?provider=whoop'
  });
  assert.equal(token.ok, true);
  assert.ok(token.body.indexOf('grant_type=authorization_code') >= 0);
  assert.ok(token.body.indexOf('code=codice-1') >= 0);

  const refresh = oauth.refreshRequest('whoop', { refreshToken: 'r-1', clientId: 'id-whoop', clientSecret: 'segreto' });
  assert.equal(refresh.ok, true);
  assert.ok(refresh.body.indexOf('grant_type=refresh_token') >= 0);
  assert.ok(refresh.body.indexOf('scope=offline') >= 0, 'il rinnovo WHOOP chiede lo scope offline');

  const revoke = oauth.revokeRequest('whoop', { accessToken: 'token-whoop' });
  assert.equal(revoke.ok, true);
  assert.equal(revoke.method, 'DELETE');
  assert.equal(revoke.url, info.revokeUrl);
  assert.equal(revoke.headers.Authorization, 'Bearer token-whoop');
  assert.equal(oauth.revokeRequest('whoop', {}).ok, false);

  const normalized = oauth.normalizeToken('whoop', {
    access_token: 'a', refresh_token: 'r', expires_in: 3600, scope: 'offline read:recovery'
  });
  assert.equal(normalized.ok, true);
  assert.ok(normalized.expiresAt > 0);
  assert.equal(normalized.refreshToken, 'r');
  assert.equal(normalized.scope, 'offline read:recovery');
});

test('WHOOP: le richieste dati chiedono il periodo e la pagina successiva', function () {
  const profile = oauth.whoopProfileRequest('tok');
  assert.equal(profile.ok, true);
  assert.ok(profile.url.endsWith('/user/profile/basic'));
  assert.equal(profile.headers.Authorization, 'Bearer tok');
  assert.equal(oauth.whoopProfileRequest('').ok, false);

  const recovery = oauth.whoopCollectionRequest('recovery', 'tok', {
    start: '2026-12-01T00:00:00.000Z',
    end: '2026-12-26T00:00:00.000Z',
    limit: 50,
    nextToken: 'pagina-2'
  });
  assert.equal(recovery.ok, true);
  const url = new URL(recovery.url);
  assert.ok(url.pathname.endsWith('/recovery'));
  assert.equal(url.searchParams.get('start'), '2026-12-01T00:00:00.000Z');
  assert.equal(url.searchParams.get('end'), '2026-12-26T00:00:00.000Z');
  assert.equal(url.searchParams.get('limit'), '25');
  assert.equal(url.searchParams.get('nextToken'), 'pagina-2');

  assert.ok(oauth.whoopCollectionRequest('sleep', 'tok', {}).url.indexOf('/activity/sleep') > 0);
  assert.ok(oauth.whoopCollectionRequest('cycle', 'tok', {}).url.indexOf('/cycle') > 0);
  assert.ok(oauth.whoopCollectionRequest('workout', 'tok', {}).url.indexOf('/activity/workout') > 0);
  assert.equal(oauth.whoopCollectionRequest('inventato', 'tok', {}).ok, false);
  assert.equal(oauth.whoopCollectionRequest('recovery', '', {}).ok, false);
});

test('WHOOP: recupero, sonno, strain e allenamenti diventano misure e attività', function () {
  const normalized = oauth.normalizeWhoopData({
    recovery: [
      {
        created_at: '2026-12-20T07:00:00.000Z',
        score_state: 'SCORED',
        score: { recovery_score: 67.6, resting_heart_rate: 52.4, hrv_rmssd_milli: 61.2 }
      },
      { created_at: '2026-12-21T07:00:00.000Z', score_state: 'PENDING_SCORE', score: {} }
    ],
    sleep: [
      {
        nap: false,
        start: '2026-12-19T23:00:00.000Z',
        end: '2026-12-20T06:30:00.000Z',
        timezone_offset: '-05:00',
        score_state: 'SCORED',
        score: {
          stage_summary: {
            total_light_sleep_time_milli: 4 * 3600000,
            total_slow_wave_sleep_time_milli: 1.5 * 3600000,
            total_rem_sleep_time_milli: 1.5 * 3600000
          }
        }
      },
      {
        nap: true,
        start: '2026-12-20T14:00:00.000Z',
        end: '2026-12-20T14:30:00.000Z',
        score_state: 'SCORED',
        score: { stage_summary: { total_light_sleep_time_milli: 1800000, total_slow_wave_sleep_time_milli: 0, total_rem_sleep_time_milli: 0 } }
      },
      {
        nap: false,
        start: '2026-12-20T23:00:00.000Z',
        end: '2026-12-21T06:00:00.000Z',
        score_state: 'SCORED',
        score: { stage_summary: { total_in_bed_time_milli: 8 * 3600000, total_awake_time_milli: 1 * 3600000 } }
      }
    ],
    cycle: [
      { start: '2026-12-20T07:00:00.000Z', timezone_offset: '-05:00', score_state: 'SCORED', score: { strain: 12.34 } }
    ],
    workout: [
      {
        id: 'w1',
        start: '2026-12-20T12:00:00.000Z',
        end: '2026-12-20T13:00:00.000Z',
        timezone_offset: '-05:00',
        sport_name: 'running',
        score_state: 'SCORED',
        score: {
          strain: 8.24, average_heart_rate: 150.4, max_heart_rate: 178.2,
          distance_meter: 10000, altitude_gain_meter: 120.6
        }
      },
      { id: 'w2', start: '2026-12-20T15:00:00.000Z', end: '2026-12-20T15:30:00.000Z', sport_name: 'cycling', score_state: 'PENDING_SCORE', score: {} }
    ]
  });

  const byDate = {};
  normalized.rows.forEach(function (row) { byDate[row.date] = row; });
  assert.equal(normalized.rows.length, 2, 'due giornate con dati leggibili');
  assert.equal(byDate['2026-12-20'].recovery, 67.6);
  assert.equal(byDate['2026-12-20'].rhr, 52.4);
  assert.equal(byDate['2026-12-20'].hrv, 61.2);
  assert.equal(byDate['2026-12-20'].sleep, 7, 'il riposo notturno esclude il pisolino');
  assert.equal(byDate['2026-12-20'].strain, 12.34);
  assert.equal(byDate['2026-12-21'].sleep, 7, 'senza fasi si usa il tempo a letto meno quello sveglio');

  assert.equal(normalized.workouts.length, 1, 'gli allenamenti senza punteggio restano fuori');
  const workout = normalized.workouts[0];
  assert.equal(workout.id, 'whoop_w1');
  assert.equal(workout.source, 'whoop');
  assert.equal(workout.date, '2026-12-20');
  assert.equal(workout.sport, 'corsa');
  assert.equal(workout.duration, 60);
  assert.equal(workout.distance, 10);
  assert.equal(workout.avgHr, 150);
  assert.equal(workout.maxHr, 178);
  assert.equal(workout.elevation, 121);
  assert.match(workout.notes, /Strain 8,2/);
});

test('WHOOP: le misure importate non sovrascrivono i valori manuali', function () {
  const existing = [{ id: 'hm_1', date: '2026-12-20', weight: 70, rhr: 50, source: 'manuale', note: 'mio' }];
  const merged = health.importRows(existing, [
    { date: '2026-12-20', recovery: 67.6, hrv: 61.2, rhr: 52.4, sleep: 7, strain: 12.34 },
    { date: '2026-12-21', sleep: 7 }
  ], 'WHOOP', { syncedAt: 1700000000000 });
  const day20 = merged.metrics.filter(function (m) { return m.date === '2026-12-20'; })[0];
  assert.equal(day20.weight, 70, 'il peso manuale resta');
  assert.equal(day20.rhr, 50, 'la FC a riposo manuale resta');
  assert.equal(day20.hrv, 61);
  assert.equal(day20.recovery, 68);
  assert.equal(day20.sleep, 7);
  assert.equal(day20.strain, 12.3);
  assert.equal(day20.source, 'WHOOP');
  assert.equal(day20.syncedAt, 1700000000000);
  const day21 = merged.metrics.filter(function (m) { return m.date === '2026-12-21'; })[0];
  assert.equal(day21.sleep, 7);
  assert.equal(day21.source, 'WHOOP');
  assert.ok(health.METRICS.some(function (m) { return m.key === 'sleep'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'recovery'; }));
  assert.ok(health.METRICS.some(function (m) { return m.key === 'strain'; }));
});

test('WHOOP: senza consenso ai dati di salute non si scarica nulla', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    metrics: [],
    activities: [],
    consents: [],
    integrations: {
      whoop: { connected: true, sealedAccess: sealed('token-whoop'), expiresAt: 0, lastSync: 0, error: '' }
    }
  };
  await withFetch(function () { assert.fail('senza consenso non si chiama WHOOP'); }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'whoop');
    assert.equal(result.ok, false);
    assert.equal(result.code, 'health-consent');
  });
  assert.match(athlete.integrations.whoop.error, /consenso/i);
  assert.equal(athlete.integrations.whoop.lastSync, 0);
  assert.equal(athlete.metrics.length, 0);
});

test('WHOOP: la sincronizzazione importa misure e allenamenti e pagina i dati', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    name: 'Prova',
    activities: [],
    metrics: [{ id: 'hm_1', date: '2026-12-20', weight: 70, rhr: 50, source: 'manuale' }],
    consents: [consentGranted('a1')],
    integrations: {
      whoop: { connected: true, sealedAccess: sealed('whoop-token'), expiresAt: 0, lastSync: 0, error: '' }
    }
  };
  await withFetch(function (url, init) {
    assert.equal(init.headers.Authorization, 'Bearer whoop-token');
    if (url.indexOf('/user/profile/basic') > 0) {
      return jsonResponse({ user_id: 77, first_name: 'Anna', last_name: 'Rossi' });
    }
    if (url.indexOf('/recovery') > 0) {
      const parsed = new URL(url);
      if (!parsed.searchParams.get('nextToken')) {
        return jsonResponse({
          records: [{
            created_at: '2026-12-20T07:00:00.000Z',
            score_state: 'SCORED',
            score: { recovery_score: 67.6, resting_heart_rate: 52.4, hrv_rmssd_milli: 61.2 }
          }],
          next_token: 'pagina-2'
        });
      }
      assert.equal(parsed.searchParams.get('nextToken'), 'pagina-2');
      return jsonResponse({
        records: [{
          created_at: '2026-12-19T07:00:00.000Z',
          score_state: 'SCORED',
          score: { recovery_score: 80, resting_heart_rate: 49, hrv_rmssd_milli: 70 }
        }]
      });
    }
    if (url.indexOf('/activity/sleep') > 0) {
      return jsonResponse({
        records: [{
          nap: false,
          start: '2026-12-19T23:00:00.000Z',
          end: '2026-12-20T06:30:00.000Z',
          score_state: 'SCORED',
          score: {
            stage_summary: {
              total_light_sleep_time_milli: 4 * 3600000,
              total_slow_wave_sleep_time_milli: 1.5 * 3600000,
              total_rem_sleep_time_milli: 1.5 * 3600000
            }
          }
        }]
      });
    }
    if (url.indexOf('/cycle') > 0) {
      return jsonResponse({
        records: [{ start: '2026-12-20T07:00:00.000Z', score_state: 'SCORED', score: { strain: 12.34 } }]
      });
    }
    if (url.indexOf('/activity/workout') > 0) {
      return jsonResponse({
        records: [{
          id: 'w1',
          start: '2026-12-20T12:00:00.000Z',
          end: '2026-12-20T13:00:00.000Z',
          timezone_offset: '-05:00',
          sport_name: 'running',
          score_state: 'SCORED',
          score: {
            strain: 8.24, average_heart_rate: 150.4, max_heart_rate: 178.2,
            distance_meter: 10000, altitude_gain_meter: 120.6
          }
        }]
      });
    }
    assert.fail('indirizzo WHOOP inatteso: ' + url);
  }, async function (calls) {
    const result = await connections.syncProvider(ctx, athlete, 'whoop');
    assert.equal(result.ok, true, result.error);
    assert.equal(result.added, 1);
    assert.equal(result.metrics, 2);
    assert.equal(result.days, 1);
    assert.equal(calls.length, 6, 'profilo, recupero in due pagine, sonno, ciclo e allenamenti');
  });

  const slot = athlete.integrations.whoop;
  assert.ok(slot.lastSync > 0);
  assert.equal(slot.error, '');
  assert.equal(slot.needsReauth, false);
  assert.equal(slot.accountName, 'Anna Rossi');
  assert.equal(slot.userId, '77');

  const day20 = athlete.metrics.filter(function (m) { return m.date === '2026-12-20'; })[0];
  assert.equal(day20.weight, 70);
  assert.equal(day20.rhr, 50, 'il valore manuale non viene sovrascritto');
  assert.equal(day20.recovery, 68);
  assert.equal(day20.hrv, 61);
  assert.equal(day20.sleep, 7);
  assert.equal(day20.strain, 12.3);
  assert.equal(day20.source, 'WHOOP');
  assert.equal(day20.syncedAt, slot.lastSync);
  const day19 = athlete.metrics.filter(function (m) { return m.date === '2026-12-19'; })[0];
  assert.equal(day19.recovery, 80);
  assert.equal(day19.rhr, 49);
  assert.equal(day19.hrv, 70);
  assert.equal(day19.source, 'WHOOP');
  assert.match(day19.id, /^hm_/);
  assert.equal(ctx.rows.activities.length, 1);
  assert.equal(ctx.rows.provider, 'oauth-whoop');
  assert.equal(ctx.rows.activities[0].id, 'whoop_w1');
  assert.equal(ctx.rows.activities[0].source, 'whoop');
  assert.equal(ctx.rows.activities[0].sport, 'corsa');
  assert.ok(ctx.rows.audits.some(function (row) {
    return row.action === 'connections.sync' && row.extra && row.extra.provider === 'whoop' && row.extra.metrics === 2;
  }));
});

test('WHOOP: un 401 chiede di rifare il collegamento e non aggiorna l’ultima sincronizzazione', async function () {
  const ctx = context();
  const athlete = {
    id: 'a1',
    metrics: [],
    activities: [],
    consents: [consentGranted('a1')],
    integrations: {
      whoop: { connected: true, sealedAccess: sealed('whoop-token'), expiresAt: 0, lastSync: 0, error: '' }
    }
  };
  await withFetch(function (url) {
    if (url.indexOf('/user/profile/basic') > 0) return jsonResponse({ first_name: 'Anna' });
    return jsonResponse({ message: 'unauthorized' }, 401);
  }, async function () {
    const result = await connections.syncProvider(ctx, athlete, 'whoop');
    assert.equal(result.ok, false);
    assert.equal(result.needsReauth, true);
    assert.match(result.error, /401/);
  });
  assert.equal(athlete.integrations.whoop.needsReauth, true);
  assert.match(athlete.integrations.whoop.error, /401/);
  assert.equal(athlete.integrations.whoop.lastSync, 0);
  assert.equal(ctx.rows.activities.length, 0);
});

test('WHOOP: collegare richiede il consenso ai dati di salute e apre l’autorizzazione giusta', async function () {
  const withoutConsent = { id: 'a1', integrations: {}, consents: [] };
  const first = routeContext({
    athlete: withoutConsent,
    body: { provider: 'whoop', consent: true },
    ctx: { pathname: '/api/connections/authorize' }
  });
  await connections.handle(first.ctx);
  assert.equal(first.res.status, 409);
  assert.equal(first.res.body.code, 'health-consent');
  assert.match(first.res.body.error, /consenso ai dati di salute/i);

  const previousId = process.env.WHOOP_CLIENT_ID;
  const previousSecret = process.env.WHOOP_CLIENT_SECRET;
  process.env.WHOOP_CLIENT_ID = 'whoop-id';
  process.env.WHOOP_CLIENT_SECRET = 'whoop-secret';
  try {
    const withConsent = { id: 'a1', integrations: {}, consents: [consentGranted('a1')] };
    const second = routeContext({
      athlete: withConsent,
      body: { provider: 'whoop', consent: true },
      ctx: { pathname: '/api/connections/authorize' }
    });
    await connections.handle(second.ctx);
    assert.equal(second.res.status, 200, JSON.stringify(second.res.body));
    const url = new URL(second.res.body.url);
    assert.equal(url.origin + url.pathname, 'https://api.prod.whoop.com/oauth/oauth2/auth');
    assert.equal(url.searchParams.get('client_id'), 'whoop-id');
    assert.ok(url.searchParams.get('scope').indexOf('read:recovery') >= 0);
    assert.equal(url.searchParams.get('state').length, 8, 'WHOOP vuole uno state di otto caratteri');
    assert.equal(url.searchParams.get('redirect_uri'), 'https://app.example/api/connections/callback?provider=whoop');
  } finally {
    if (previousId === undefined) delete process.env.WHOOP_CLIENT_ID;
    else process.env.WHOOP_CLIENT_ID = previousId;
    if (previousSecret === undefined) delete process.env.WHOOP_CLIENT_SECRET;
    else process.env.WHOOP_CLIENT_SECRET = previousSecret;
  }
});

test('WHOOP: lo scollegamento revoca il token, chiude il collegamento e lascia traccia', async function () {
  const athlete = {
    id: 'a1',
    integrations: {
      whoop: { connected: true, sealedAccess: sealed('whoop-token'), error: '', lastSync: 123 }
    },
    consents: [consentGranted('a1')]
  };
  const status = connections.statusOf({ state: { providers: {} } }, athlete, 'whoop');
  assert.equal(status.healthConsentRequired, true);
  assert.equal(status.healthConsent, true);
  let called = null;
  await withFetch(function (url, init) {
    called = { url: String(url), method: init.method, auth: init.headers && init.headers.Authorization };
    return { ok: true, status: 200, text: async function () { return ''; } };
  }, async function () {
    const { ctx, res } = routeContext({
      athlete: athlete,
      body: { provider: 'whoop' },
      ctx: { pathname: '/api/connections/revoke' }
    });
    await connections.handle(ctx);
    assert.equal(res.status, 200);
  });
  assert.equal(called.method, 'DELETE');
  assert.equal(called.url, 'https://api.prod.whoop.com/developer/v2/user/access');
  assert.equal(called.auth, 'Bearer whoop-token');
  assert.equal(athlete.integrations.whoop, undefined);
  assert.ok(athlete.consents.some(function (c) { return c.provider === 'whoop' && c.revoked === true; }));
});

test('WHOOP: pannello con consenso, ultima sincronizzazione, errori e scollegamento', function () {
  const root = path.join(__dirname, '..');
  const connectionsUi = fs.readFileSync(path.join(root, 'extras-connections.js'), 'utf8');
  assert.match(connectionsUi, /function whoopBlock\(athlete, provider\)/);
  assert.match(connectionsUi, /data-conn-authorize="whoop"/);
  assert.match(connectionsUi, /data-conn-health-grant="1"/);
  assert.match(connectionsUi, /data-conn-revoke="whoop"/);
  assert.match(connectionsUi, /data-conn-sync="whoop"/);
  assert.match(connectionsUi, /ultima sincronizzazione/);
  assert.match(connectionsUi, /connection-error/);
  assert.match(connectionsUi, /healthConsentText/);
  assert.match(connectionsUi, /\/api\/me\/health-consent/);
  assert.match(connectionsUi, /Riautorizza/);
  const clinic = fs.readFileSync(path.join(root, 'extras-clinic.js'), 'utf8');
  assert.match(clinic, /function sourceMeta\(metric\)/);
  assert.match(clinic, /sincronizzato il/);
  assert.match(clinic, /clinicSleep/);
  assert.match(clinic, /clinicRecovery/);
  assert.match(clinic, /clinicStrain/);
});
