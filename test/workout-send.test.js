'use strict';

/* Invio delle sedute strutturate a Garmin, COROS e Suunto dal calendario:
   i formati della seduta, quando il collegamento del provider lo consente,
   l'esito con provider e ultima sincronizzazione sulla seduta e la seduta
   originale che non cambia. La rete è finta: qui si guardano richieste,
   risposte e ciò che resta nell'archivio. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const workout = require('../workout.js');
const calendar = require('../calendar.js');
const integrations = require('../integrations.js');
const oauth = require('../oauth.js');
const secrets = require('../secrets.js');

const session = (extra) => Object.assign({
  id: 'ev_1', type: 'allenamento', title: 'Lungo in bici',
  startDate: '2026-12-03', minutes: 60, load: 'moderato', athleteIds: ['a1']
}, extra || {});

test('la seduta strutturata prende la forma di Garmin, COROS e Suunto senza cambiare i dati', function () {
  const before = JSON.stringify(session());
  const garmin = workout.providerWorkout('garmin', session());
  assert.equal(garmin.error, undefined);
  assert.equal(garmin.body.workoutName, 'Lungo in bici');
  assert.equal(garmin.body.sportType.sportTypeKey, 'cycling');
  assert.equal(garmin.date, '2026-12-03');
  const garminSteps = garmin.body.workoutSegments[0].workoutSteps;
  assert.equal(garminSteps.length, 3);
  assert.equal(garminSteps.reduce(function (sum, step) { return sum + step.endConditionValue; }, 0), 3600);
  assert.equal(garminSteps[1].targetValueOne, 3, 'il carico moderato sta in zona 3');

  const coros = workout.providerWorkout('coros', session());
  assert.equal(coros.error, undefined);
  assert.match(coros.id, /^\d+$/);
  assert.equal(coros.body.Id, coros.id, 'l’identificativo numerico stabile accompagna la seduta');
  assert.equal(coros.body.Title, 'Lungo in bici');
  assert.equal(coros.body.Structure.length, 3);
  assert.equal(coros.body.Structure.reduce(function (sum, step) { return sum + step.Length.Value; }, 0), 3600);
  assert.equal(coros.body.Structure[1].IntensityTarget.Value, 75);
  assert.equal(workout.providerWorkout('coros', session()).id, coros.id, 'la stessa seduta ripubblicata ha lo stesso id');

  const suunto = workout.providerWorkout('suunto', session());
  assert.equal(suunto.error, undefined);
  assert.equal(suunto.externalId, 'fuel-coach-ev_1');
  assert.equal(suunto.body.type, 'sequence');
  assert.equal(suunto.body.steps.length, 3);
  assert.equal(suunto.body.steps[0].transitions[0].stepId, 'active');
  assert.equal(suunto.body.localDate, '2026-12-03');

  assert.equal(JSON.stringify(session()), before, 'costruire la seduta non tocca l’originale');
  assert.ok(workout.providerWorkout('garmin', session({ type: 'gara' })).error);
  assert.ok(workout.providerWorkout('coros', session({ minutes: 0 })).error);
  assert.ok(workout.providerWorkout('suunto', null).error);
  assert.ok(workout.providerWorkout('polare', session()).error, 'un servizio sconosciuto non ha formato');
});

test('l’invio diretto è pronto solo se il collegamento del provider lo consente', function () {
  assert.equal(workout.deliveryAvailability('garmin', null).ready, false);
  assert.equal(workout.deliveryAvailability('garmin', { connected: false }).reason, 'non collegato');
  assert.equal(workout.deliveryAvailability('garmin', { connected: true }).ready, true);
  assert.equal(workout.deliveryAvailability('garmin', { connected: true, needsReauth: true }).ready, false);
  assert.match(workout.deliveryAvailability('garmin', { connected: true, needsReauth: true }).reason, /riautorizzare/);
  assert.equal(workout.deliveryAvailability('suunto', { connected: true, workoutWrite: false }).ready, false);
  assert.equal(workout.deliveryAvailability('suunto', { connected: true, workoutWrite: 'readonly' }).ready, false);
  assert.equal(workout.deliveryAvailability('coros', { connected: true }).ready, false, 'COROS vuole l’openId');
  assert.match(workout.deliveryAvailability('coros', { connected: true }).reason, /openId/);
  assert.equal(workout.deliveryAvailability('coros', { connected: true, userId: 'open-1' }).ready, true);
  assert.equal(workout.deliveryAvailability('sconosciuto', { connected: true }).ready, false);
  assert.deepEqual(workout.DELIVERY_PROVIDERS.map(function (row) { return row.key; }), ['garmin', 'coros', 'suunto']);
});

test('la seduta conserva solo gli invii noti con il loro esito', function () {
  const cleaned = calendar.cleanEvent({
    type: 'allenamento', startDate: '2026-12-03', title: 'Seduta', athleteIds: ['a1'],
    workoutSends: {
      garmin: { ok: true, outcome: 'sent', error: '', at: 1000, lastSync: 1000, externalId: 77, provider: 'altro', extra: 'x' },
      coros: { ok: 'si', outcome: 'boh', error: 'x'.repeat(400), at: -3, lastSync: 'no' },
      suunto: null,
      altro: { ok: true }
    }
  }, '2026-12-03').event;
  assert.deepEqual(Object.keys(cleaned.workoutSends).sort(), ['coros', 'garmin']);
  assert.equal(cleaned.workoutSends.garmin.provider, 'garmin');
  assert.equal(cleaned.workoutSends.garmin.ok, true);
  assert.equal(cleaned.workoutSends.garmin.outcome, 'sent');
  assert.equal(cleaned.workoutSends.garmin.at, 1000);
  assert.equal(cleaned.workoutSends.garmin.lastSync, 1000);
  assert.equal(cleaned.workoutSends.garmin.externalId, '77');
  assert.equal(cleaned.workoutSends.coros.ok, false);
  assert.equal(cleaned.workoutSends.coros.outcome, 'failed');
  assert.equal(cleaned.workoutSends.coros.error.length, 300);
  assert.equal(cleaned.workoutSends.coros.at, 0);
  assert.equal(cleaned.workoutSends.coros.lastSync, 0);
  assert.equal(cleaned.minutes, 0);
});

test('COROS manda la seduta come modulo con token, openId e piano', async function () {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {} });
    return { ok: true, status: 200, text: async function () { return JSON.stringify({ result: '0000', message: 'ok' }); } };
  };
  try {
    const prepared = workout.providerWorkout('coros', session());
    const sent = await integrations.corosPushWorkout('token-coros', 'open-9', prepared);
    assert.equal(sent.id, prepared.id);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://open.coros.com/coros/tp/workout/push');
    assert.equal(calls[0].init.method, 'POST');
    assert.match(calls[0].init.headers['Content-Type'], /application\/x-www-form-urlencoded/);
    const form = new URLSearchParams(calls[0].init.body);
    assert.equal(form.get('token'), 'token-coros');
    assert.equal(form.get('openId'), 'open-9');
    assert.equal(JSON.parse(form.get('data')).Title, 'Lungo in bici');

    global.fetch = async function () {
      return { ok: true, status: 200, text: async function () { return JSON.stringify({ result: '1001', message: 'rifiutata' }); } };
    };
    await assert.rejects(() => integrations.corosPushWorkout('t', 'o', prepared), /COROS 1001.*rifiutata/);
    await assert.rejects(() => integrations.corosPushWorkout('', 'o', prepared), /token COROS/);
    await assert.rejects(() => integrations.corosPushWorkout('t', '', prepared), /openId COROS/);
  } finally {
    global.fetch = original;
  }
});

test('Garmin crea la seduta e la mette nel calendario dell’atleta', async function () {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {} });
    if (String(url).indexOf('/workout-service/schedule/') >= 0) {
      return { ok: true, status: 200, text: async function () { return '{}'; } };
    }
    return { ok: true, status: 201, text: async function () { return JSON.stringify({ workoutId: 777 }); } };
  };
  try {
    const prepared = workout.providerWorkout('garmin', session());
    const sent = await integrations.garminPushWorkout('token-garmin', prepared, 'https://personal.connectapi.garmin.com');
    assert.equal(sent.id, 777);
    assert.equal(sent.date, '2026-12-03');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://personal.connectapi.garmin.com/workout-service/workout');
    assert.equal(calls[0].init.method, 'POST');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer token-garmin');
    assert.equal(JSON.parse(calls[0].init.body).workoutName, 'Lungo in bici');
    assert.equal(calls[1].url, 'https://personal.connectapi.garmin.com/workout-service/schedule/777');
    assert.deepEqual(JSON.parse(calls[1].init.body), { workoutId: 777, date: '2026-12-03' });

    global.fetch = async function () {
      return { ok: false, status: 403, text: async function () { return JSON.stringify({ message: 'in sola lettura' }); } };
    };
    await assert.rejects(() => integrations.garminPushWorkout('token-garmin', prepared), /Garmin Connect HTTP 403.*in sola lettura/);
    global.fetch = async function () {
      return { ok: true, status: 200, text: async function () { return '{}'; } };
    };
    await assert.rejects(() => integrations.garminPushWorkout('token-garmin', prepared), /non ha restituito la seduta/);
    await assert.rejects(() => integrations.garminPushWorkout('', prepared), /token Garmin/);
  } finally {
    global.fetch = original;
  }
});

test('Suunto carica la guida SuuntoPlus come ZIP con guida e icona', async function () {
  const original = global.fetch;
  let seen = null;
  global.fetch = async function (url, init) {
    seen = { url: String(url), init: init || {} };
    return { ok: true, status: 201, text: async function () { return JSON.stringify({ id: 'guida-server' }); } };
  };
  try {
    const prepared = workout.providerWorkout('suunto', session());
    const sent = await integrations.suuntoPushGuide('token-suunto', 'chiave-sub', prepared);
    assert.equal(sent.id, 'fuel-coach-ev_1');
    assert.equal(sent.uploaded, true);
    assert.equal(seen.url, 'https://cloudapi.suunto.com/v2/guides/files');
    assert.equal(seen.init.method, 'POST');
    assert.equal(seen.init.headers.Authorization, 'Bearer token-suunto');
    assert.equal(seen.init.headers['Ocp-Apim-Subscription-Key'], 'chiave-sub');
    assert.match(seen.init.headers['Content-Type'], /application\/zip/);
    assert.ok(Buffer.isBuffer(seen.init.body), 'la guida viaggia come ZIP');
    assert.ok(seen.init.body.indexOf(Buffer.from('guide.json')) >= 0);
    assert.ok(seen.init.body.indexOf(Buffer.from('icon.png')) >= 0);
    assert.ok(seen.init.body.slice(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])), 'firma ZIP');
    const icon = seen.init.body.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    assert.ok(icon > 0, 'l’icona è un PNG');

    await assert.rejects(() => integrations.suuntoPushGuide('t', '', prepared), /sottoscrizione/);
    await assert.rejects(() => integrations.suuntoPushGuide('', 's', prepared), /token Suunto/);
    global.fetch = async function () {
      return { ok: false, status: 401, text: async function () { return JSON.stringify({ message: 'token scaduto' }); } };
    };
    await assert.rejects(() => integrations.suuntoPushGuide('t', 's', prepared), /Suunto HTTP 401.*token scaduto/);
  } finally {
    global.fetch = original;
  }
});

test('Suunto si collega con la chiave di sottoscrizione e COROS conserva l’openId', function () {
  const credentials = oauth.credentials('suunto', {
    SUUNTO_CLIENT_ID: 'id', SUUNTO_CLIENT_SECRET: 'seg', SUUNTO_SUBSCRIPTION_KEY: 'sub'
  });
  assert.equal(credentials.ok, true);
  assert.equal(credentials.subscriptionKey, 'sub');
  assert.equal(oauth.credentials('suunto', { SUUNTO_CLIENT_ID: 'id', SUUNTO_CLIENT_SECRET: 'seg' }).ok, false);
  assert.equal(oauth.normalizeToken('coros', { access_token: 't', openId: 'open-7' }).raw.userId, 'open-7');
  const request = oauth.activityRequest('suunto', { accessToken: 't', subscriptionKey: 'sub', sinceDate: '2026-12-01' });
  assert.equal(request.ok, true);
  assert.match(request.url, /cloudapi\.suunto\.com\/v3\/workouts\?from=2026-12-01/);
  assert.equal(request.headers['Ocp-Apim-Subscription-Key'], 'sub');
  assert.ok(oauth.activityRequest('suunto', { accessToken: 't' }).error);
  const activity = oauth.normalizeActivity('suunto', {
    id: 5, name: 'Giro', sport: 'cycling', startTime: '2026-12-03T08:00:00Z',
    duration: 3600, distance: 30000, avgHr: 140
  });
  assert.equal(activity.id, 'suunto_5');
  assert.equal(activity.source, 'suunto');
  assert.equal(activity.date, '2026-12-03');
  assert.equal(activity.duration, 60);
  assert.equal(activity.distance, 30);
  assert.equal(oauth.normalizeActivity('suunto', {}), null);
});

const SHIM = `
'use strict';
const fs = require('node:fs');
const realFetch = globalThis.fetch;
function reply(payload, status) {
  return new Response(JSON.stringify(payload), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
}
function failure() {
  return fs.existsSync(process.env.FC_QA_FAIL) ? fs.readFileSync(process.env.FC_QA_FAIL, 'utf8').trim() : '';
}
function log(row) {
  fs.appendFileSync(process.env.FC_QA_LOG, JSON.stringify(row) + '\\n');
}
globalThis.fetch = async function (target, options) {
  const url = String((target && target.url) || target);
  const init = options || {};
  const method = init.method || 'GET';
  if (url.indexOf('open.coros.com/coros/tp/workout/push') >= 0) {
    log({ provider: 'coros', url: url, method: method, headers: init.headers || {}, body: String(init.body || '') });
    if (failure() === 'coros') return reply({ result: '1001', message: 'seduta rifiutata' }, 200);
    return reply({ result: '0000', message: 'ok' }, 200);
  }
  if (url.indexOf('personal.connectapi.garmin.com/workout-service/schedule/') >= 0) {
    log({ provider: 'garmin-schedule', url: url, method: method, headers: init.headers || {}, body: String(init.body || '') });
    if (failure() === 'garmin') return reply({ message: 'calendario non disponibile' }, 500);
    return reply({}, 200);
  }
  if (url.indexOf('personal.connectapi.garmin.com/workout-service/workout') >= 0) {
    log({ provider: 'garmin', url: url, method: method, headers: init.headers || {}, body: String(init.body || '') });
    if (failure() === 'garmin') return reply({ message: 'chiave in sola lettura' }, 403);
    return reply({ workoutId: 777 }, 201);
  }
  if (url.indexOf('cloudapi.suunto.com/v2/guides/files') >= 0) {
    log({ provider: 'suunto', url: url, method: method, headers: init.headers || {}, bodyLength: init.body && init.body.length ? init.body.length : 0 });
    if (Buffer.isBuffer(init.body)) fs.writeFileSync(process.env.FC_QA_ZIP, init.body);
    if (failure() === 'suunto') return reply({ message: 'guida rifiutata' }, 500);
    return reply({ id: 'guida-server' }, 201);
  }
  return realFetch(target, options);
};
`;

test('HTTP: la seduta parte verso Garmin, COROS e Suunto e l’esito resta sulla seduta', { timeout: 120000 }, async function (t) {
  const root = path.join(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-workout-send-'));
  const shim = path.join(directory, 'push-shim.js');
  const logFile = path.join(directory, 'push-log.jsonl');
  const failFile = path.join(directory, 'push-fail.txt');
  const zipFile = path.join(directory, 'suunto-guide.zip');
  fs.writeFileSync(shim, SHIM);

  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const secretKey = crypto.randomBytes(32).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    DATA_DIR: directory,
    FC_DISABLE_JOBS: '1',
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: secretKey,
    SUUNTO_SUBSCRIPTION_KEY: 'sub-test',
    FC_QA_LOG: logFile,
    FC_QA_FAIL: failFile,
    FC_QA_ZIP: zipFile,
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async function () {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  async function start() {
    child = spawn(process.execPath, ['--require', shim, 'server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    throw new Error('server non pronto');
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }
  function logs() {
    if (!fs.existsSync(logFile)) return [];
    return fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map(function (line) { return JSON.parse(line); });
  }
  function fieldsOf(event) {
    return {
      title: event.title, type: event.type, startDate: event.startDate, minutes: event.minutes,
      load: event.load, athleteIds: event.athleteIds, notes: event.notes
    };
  }

  await start();
  await stop();
  const stateFile = path.join(directory, 'state.json');
  const local = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const target = local.athletes.find(function (row) { return row && row.id === 'a_01'; });
  assert.ok(target, 'l’atleta di prova c’è');
  target.integrations = {
    garmin: {
      connected: true,
      sealedApiKey: secrets.seal('chiave-garmin', { FC_SECRET_KEY: secretKey }),
      sealedToken: secrets.seal('token-garmin', { FC_SECRET_KEY: secretKey }),
      tokenExpiresAt: Math.floor(Date.now() / 1000) + 3600,
      lastSync: 0
    },
    coros: {
      connected: true,
      sealedAccess: secrets.seal('token-coros', { FC_SECRET_KEY: secretKey }),
      userId: 'open-9',
      expiresAt: 0
    },
    suunto: {
      connected: true,
      sealedAccess: secrets.seal('token-suunto', { FC_SECRET_KEY: secretKey }),
      expiresAt: 0
    }
  };
  fs.writeFileSync(stateFile, JSON.stringify(local));
  await start();

  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  const adminState = (await request('GET', '/api/state', admin)).body;
  assert.ok(adminState.auth && adminState.auth.a_01, 'l’accesso dell’atleta a_01 c’è');
  const reset = await request('POST', '/api/admin/athlete-password', admin, { id: 'a_01' });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));
  const athlete = await login(adminState.auth.a_01.user, reset.body.temporaryPassword);

  const planned = await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: 'a_01', date: '2026-12-03', title: 'Lungo in bici',
    minutes: 60, load: 'moderato', notes: 'Resta com’è'
  });
  assert.equal(planned.status, 200, JSON.stringify(planned.body));
  const event = planned.body.event;
  const originalFields = fieldsOf(event);

  assert.equal((await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'boh' })).body.code, 'workout-provider-unknown');
  assert.equal((await request('POST', '/api/calendar/workout/send', coach, { id: 'ev_manca', provider: 'garmin' })).status, 404);
  const race = await request('POST', '/api/calendar/events', coach, {
    type: 'gara', athleteId: 'a_01', date: '2026-12-06', title: 'Gara', minutes: 90, load: 'gara'
  });
  assert.equal(race.status, 200);
  const raceSend = await request('POST', '/api/calendar/workout/send', coach, { id: race.body.event.id, provider: 'garmin' });
  assert.equal(raceSend.status, 400);
  assert.equal(raceSend.body.code, 'workout-not-usable');

  const otherEvent = await request('POST', '/api/calendar/events', coach, {
    type: 'allenamento', athleteId: 'a_02', date: '2026-12-04', title: 'Seduta senza collegamenti',
    minutes: 45, load: 'leggero'
  });
  assert.equal(otherEvent.status, 200);
  const notConnected = await request('POST', '/api/calendar/workout/send', coach, { id: otherEvent.body.event.id, provider: 'garmin' });
  assert.equal(notConnected.status, 400);
  assert.equal(notConnected.body.code, 'garmin-not-connected');
  assert.equal((await request('POST', '/api/calendar/workout/send', athlete, { id: otherEvent.body.event.id, provider: 'garmin' })).status, 403, 'la seduta di un altro atleta non si manda');

  const garminSent = await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'garmin' });
  assert.equal(garminSent.status, 200, JSON.stringify(garminSent.body));
  assert.equal(garminSent.body.ok, true);
  assert.equal(garminSent.body.provider, 'garmin');
  assert.equal(garminSent.body.outcome, 'sent');
  assert.ok(garminSent.body.lastSync > 0);
  assert.equal(garminSent.body.send.externalId, '777');
  assert.deepEqual(fieldsOf(garminSent.body.event), originalFields, 'la seduta originale non cambia');
  const garminCalls = logs().filter(function (row) { return row.provider.indexOf('garmin') === 0; });
  assert.equal(garminCalls.length, 2);
  assert.equal(JSON.parse(garminCalls[0].body).workoutName, 'Lungo in bici');
  assert.deepEqual(JSON.parse(garminCalls[1].body), { workoutId: 777, date: '2026-12-03' });

  const corosSent = await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'coros' });
  assert.equal(corosSent.status, 200, JSON.stringify(corosSent.body));
  assert.equal(corosSent.body.ok, true);
  assert.equal(corosSent.body.provider, 'coros');
  assert.ok(corosSent.body.lastSync > 0);
  assert.deepEqual(fieldsOf(corosSent.body.event), originalFields);
  const corosCall = logs().filter(function (row) { return row.provider === 'coros'; }).pop();
  const corosForm = new URLSearchParams(corosCall.body);
  assert.equal(corosForm.get('token'), 'token-coros');
  assert.equal(corosForm.get('openId'), 'open-9');
  assert.equal(JSON.parse(corosForm.get('data')).Id, corosSent.body.send.externalId);

  const suuntoSent = await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'suunto' });
  assert.equal(suuntoSent.status, 200, JSON.stringify(suuntoSent.body));
  assert.equal(suuntoSent.body.ok, true);
  assert.equal(suuntoSent.body.provider, 'suunto');
  assert.equal(suuntoSent.body.send.externalId, 'fuel-coach-' + event.id);
  assert.ok(suuntoSent.body.lastSync > 0);
  assert.deepEqual(fieldsOf(suuntoSent.body.event), originalFields);
  const suuntoCall = logs().filter(function (row) { return row.provider === 'suunto'; }).pop();
  assert.equal(suuntoCall.headers.Authorization, 'Bearer token-suunto');
  assert.equal(suuntoCall.headers['Ocp-Apim-Subscription-Key'], 'sub-test');
  assert.ok(suuntoCall.bodyLength > 100);
  assert.ok(fs.existsSync(zipFile), 'lo ZIP della guida è arrivato al servizio');
  const zip = fs.readFileSync(zipFile);
  assert.ok(zip.indexOf(Buffer.from('guide.json')) >= 0);
  assert.ok(zip.indexOf(Buffer.from('icon.png')) >= 0);

  const stored = (await request('GET', '/api/state', coach)).body;
  const persisted = (stored.calendar && stored.calendar.events || []).find(function (row) { return row.id === event.id; });
  assert.ok(persisted && persisted.workoutSends, 'gli invii restano nell’archivio');
  assert.equal(persisted.workoutSends.garmin.outcome, 'sent');
  assert.equal(persisted.workoutSends.coros.outcome, 'sent');
  assert.equal(persisted.workoutSends.suunto.outcome, 'sent');
  assert.deepEqual(fieldsOf(persisted), originalFields, 'anche dopo il salvataggio la seduta originale non cambia');

  /* Un errore del servizio resta scritto sulla seduta: l’ultima sincronizzazione
     riuscita non si perde e la seduta non cambia. */
  const corosFirst = persisted.workoutSends.coros;
  await new Promise(function (resolve) { setTimeout(resolve, 5); });
  fs.writeFileSync(failFile, 'coros');
  const corosFailed = await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'coros' });
  assert.equal(corosFailed.status, 200, JSON.stringify(corosFailed.body));
  assert.equal(corosFailed.body.ok, false);
  assert.equal(corosFailed.body.outcome, 'failed');
  assert.match(corosFailed.body.error, /COROS 1001/);
  assert.equal(corosFailed.body.lastSync, corosFirst.lastSync, 'l’ultima sincronizzazione riuscita resta');
  assert.ok(corosFailed.body.at > corosFirst.at, 'l’ultimo tentativo ha la sua data');
  assert.deepEqual(fieldsOf(corosFailed.body.event), originalFields);
  const failedStored = (await request('GET', '/api/state', coach)).body.calendar.events.find(function (row) { return row.id === event.id; });
  assert.equal(failedStored.workoutSends.coros.ok, false);
  assert.equal(failedStored.workoutSends.coros.lastSync, corosFirst.lastSync);
  assert.equal(failedStored.workoutSends.garmin.outcome, 'sent', 'gli altri invii restano come erano');

  fs.writeFileSync(failFile, 'garmin');
  const garminFailed = await request('POST', '/api/calendar/workout/send', coach, { id: event.id, provider: 'garmin' });
  assert.equal(garminFailed.status, 200);
  assert.equal(garminFailed.body.ok, false);
  assert.match(garminFailed.body.error, /Garmin Connect HTTP 403/);
  assert.equal(garminFailed.body.lastSync, garminSent.body.lastSync);
  assert.ok(garminFailed.body.event.workoutSends.garmin.error.length > 0);
  assert.deepEqual(fieldsOf(garminFailed.body.event), originalFields);
});
