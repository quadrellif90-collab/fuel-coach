'use strict';

/* Lettura della seduta all’assistente con tre domande: la logica pura (contesto
   compatto, messaggi, risposta normalizzata), la rotta con la chiave personale
   di chi guarda (atleta sulle proprie attività, staff sulle attività
   dell’atleta), il server vero con fornitore finto e il fatto che la lettura
   non cambi piano, carichi o archivio. Le risposte compilano il check-in solo
   dopo la conferma, dalla rotta del check-in. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const A = require('../ai.js');
const aiRoutes = require('../routes/ai.js');
const secrets = require('../secrets.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

function sampleActivity() {
  return {
    id: 'act1',
    name: 'Corsa di soglia',
    sport: 'corsa',
    date: '2026-12-10',
    duration: 42,
    distance: 10.2,
    elevation: 120,
    avgHr: 151,
    maxHr: 176,
    calories: 720,
    laps: [{ minutes: 10, distanceKm: 2.4, avgHr: 150, avgPower: null }],
    samples: {
      t: [0, 30, 60, 90],
      hr: [140, 150, 160, 152],
      distance: [0, 0.12, 0.25, 0.38],
      speed: [],
      power: []
    }
  };
}

test('buildSessionContext prende i numeri della seduta e non inventa i mancanti', function () {
  const ctx = A.buildSessionContext(sampleActivity());
  assert.equal(ctx.sport, 'corsa');
  assert.equal(ctx.date, '2026-12-10');
  assert.equal(ctx.durationMinutes, 42);
  assert.equal(ctx.distanceKm, 10.2);
  assert.equal(ctx.elevationM, 120);
  assert.equal(ctx.avgHr, 151);
  assert.equal(ctx.maxHr, 176);
  assert.equal(ctx.avgPower, null, 'senza potenza resta vuota');
  assert.equal(ctx.laps.length, 1);
  assert.equal(ctx.laps[0].minutes, 10);
  assert.equal(ctx.laps[0].avgPower, null);
  assert.equal(ctx.trace.points, 4);
  assert.equal(ctx.trace.avgHr, 151, 'media della traccia arrotondata');
  assert.equal(ctx.trace.maxHr, 160);
  assert.equal(ctx.trace.avgPower, null);

  const empty = A.buildSessionContext({ id: 'act2' });
  assert.equal(empty.durationMinutes, null);
  assert.equal(empty.distanceKm, null);
  assert.equal(empty.avgHr, null);
  assert.deepEqual(empty.laps, []);
  assert.equal(empty.trace, null);
});

test('buildSessionMessages chiede lettura breve e tre domande legate al check-in, senza cambiare piano o carichi', function () {
  const context = A.buildSessionContext(sampleActivity());
  const messages = A.buildSessionMessages({ context: context });
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /JSON/);
  assert.match(messages[0].content, /tre domande/);
  assert.match(messages[0].content, /non cambia il piano/);
  assert.match(messages[0].content, /energy, sleepHours, adherence, soreness, restingHr, hrv, note/);
  assert.equal(messages[1].role, 'user');
  assert.match(messages[1].content, /sport corsa · data 2026-12-10/);
  assert.match(messages[1].content, /durata 42 min/);
  assert.match(messages[1].content, /distanza 10\.2 km/);
  assert.match(messages[1].content, /FC media 151 bpm/);
  assert.match(messages[1].content, /Giri \(1\): 1\) 10 min 2\.4 km FC 150/);
  assert.match(messages[1].content, /Traccia: 4 punti/);
  assert.doesNotMatch(messages[1].content, /potenza media 0 W/, 'un valore mancante non si inventa');
});

test('parseSessionReading accetta lettura e tre domande, scarta il resto e rifiuta le risposte incomplete', function () {
  const valid = JSON.stringify({
    reading: 'Corsa di 42 minuti in soglia: FC media 151 bpm e 10,2 km. Seduta sostenuta.',
    questions: [
      { field: 'energy', question: 'Com’era la tua energia dopo questa corsa?' },
      { field: 'sleepHours', question: 'Quante ore hai dormito stanotte?' },
      { field: 'inventato', question: 'Hai sentito dolori muscolari?' },
      { field: 'note', question: 'Quarta domanda scartata' }
    ]
  });
  const parsed = A.parseSessionReading('```json\n' + valid + '\n```');
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.questions.length, 3, 'si tengono solo le prime tre domande');
  assert.equal(parsed.value.questions[0].field, 'energy');
  assert.equal(parsed.value.questions[1].field, 'sleepHours');
  assert.equal(parsed.value.questions[2].field, 'note', 'un campo sconosciuto ripiega sulla nota');
  assert.match(parsed.value.reading, /FC media 151 bpm/);

  assert.ok(A.parseSessionReading('non è json').error);
  assert.ok(A.parseSessionReading(JSON.stringify({ reading: '', questions: [{ question: 'a' }, { question: 'b' }, { question: 'c' }] })).error);
  assert.ok(A.parseSessionReading(JSON.stringify({ reading: 'Lettura valida della seduta', questions: [{ field: 'energy', question: 'Uno?' }, { field: 'note', question: 'Due?' }] })).error,
    'servono tre domande');
  assert.ok(A.parseSessionReading(JSON.stringify({ reading: 'Lettura valida della seduta', questions: [{ field: 'energy', question: '' }, { field: 'note', question: '' }, { field: 'note', question: '' }] })).error);

  const long = A.parseSessionReading(JSON.stringify({
    reading: 'x'.repeat(2000),
    questions: [
      { field: 'energy', question: 'y'.repeat(400) },
      { field: 'sleepHours', question: 'Due?' },
      { field: 'note', question: 'Tre?' }
    ]
  }));
  assert.ok(long.value, long.error || '');
  assert.equal(long.value.reading.length, A.SESSION_MAX_READING);
  assert.equal(long.value.questions[0].question.length, A.SESSION_MAX_QUESTION);
});

function routeBox(options) {
  const opts = options || {};
  const role = opts.role || 'atleta';
  const state = {
    aiProfiles: {},
    athletes: [
      { id: 'a1', name: 'Anna', goal: 'gara', weight: 60, week: ['s1'], dayLoad: ['moderato'], log: [], activities: [sampleActivity()] },
      { id: 'a2', name: 'Altro', activities: [] }
    ],
    schemes: [{ id: 's1', name: 'Base', load: 'moderato', meals: [] }],
    calendar: { events: [{ id: 'ev1', title: 'Seduta', date: '2026-12-11' }] }
  };
  if (opts.withKey) {
    state.aiProfiles[opts.identity || (role === 'atleta' ? 'a1' : 'staff_1')] = {
      keySealed: secrets.seal('sk-test-key-1234567890'),
      masked: '7890',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      updatedAt: 1
    };
  }
  const capture = { audits: [], saves: 0 };
  const ctx = {
    pathname: '/api/ai/session-reading',
    req: { method: 'POST' },
    params: new URLSearchParams(),
    role: role,
    isStaff: role !== 'atleta',
    selfId: 'a1',
    identity: opts.identity || (role === 'atleta' ? 'a1' : 'staff_1'),
    state: state,
    ready: true,
    settings: {},
    today: '2026-12-27',
    body: async function () { return opts.body || { athleteId: 'a1', activityId: 'act1' }; },
    save: async function () { capture.saves += 1; return true; },
    audit: function (action, target, extra) { capture.audits.push({ action: action, target: target, extra: extra }); },
    athlete: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  };
  ctx.res = {};
  return { ctx: ctx, capture: capture, state: state };
}

async function withFetch(reply, run) {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {}, body: String((init && init.body) || '') });
    const content = typeof reply === 'function' ? reply(calls[calls.length - 1]) : reply;
    return new Response(JSON.stringify({ choices: [{ message: { content: content } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try { return await run(calls); } finally { global.fetch = original; }
}

test('la lettura usa la chiave personale di chi guarda e non tocca piano, carichi o archivio', async function () {
  const savedKey = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);
    const answer = JSON.stringify({
      reading: 'Corsa di 42 minuti in soglia, 10,2 km con FC media 151 bpm.',
      questions: [
        { field: 'energy', question: 'Com’era la tua energia dopo la corsa?' },
        { field: 'sleepHours', question: 'Quante ore hai dormito?' },
        { field: 'note', question: 'Come hai gestito le salite?' }
      ]
    });

    const off = routeBox({ body: { athleteId: 'a1', activityId: 'act1' } });
    await aiRoutes.handle(off.ctx);
    assert.equal(off.capture.code, 400);
    assert.equal(off.capture.body.code, 'ai-not-configured');
    assert.match(off.capture.body.error, /Profilo/);

    const other = routeBox({ withKey: true, body: { athleteId: 'a2', activityId: 'act1' } });
    await aiRoutes.handle(other.ctx);
    assert.equal(other.capture.code, 403);
    assert.equal(other.capture.body.code, 'ai-own-athlete');

    const missing = routeBox({ withKey: true, body: { athleteId: 'a1', activityId: 'non_esiste' } });
    await aiRoutes.handle(missing.ctx);
    assert.equal(missing.capture.code, 404);

    const ok = routeBox({ withKey: true });
    const snapshot = JSON.stringify({
      activities: ok.state.athletes[0].activities,
      week: ok.state.athletes[0].week,
      dayLoad: ok.state.athletes[0].dayLoad,
      log: ok.state.athletes[0].log,
      calendar: ok.state.calendar,
      schemes: ok.state.schemes
    });
    await withFetch(answer, async function (calls) {
      await aiRoutes.handle(ok.ctx);
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /\/chat\/completions$/);
      assert.match(calls[0].body, /durata 42 min/);
      assert.match(calls[0].body, /FC media 151 bpm/);
      assert.match(calls[0].body, /tre domande/);
      assert.doesNotMatch(calls[0].body, /sk-test-key-1234567890/, 'la chiave non entra nel corpo inviato');
      assert.match(String(calls[0].init.headers.Authorization || ''), /^Bearer sk-test-key/);
    });
    assert.equal(ok.capture.code, 200, JSON.stringify(ok.capture.body));
    assert.equal(ok.capture.body.ok, true);
    assert.match(ok.capture.body.reading, /42 minuti/);
    assert.equal(ok.capture.body.questions.length, 3);
    assert.equal(ok.capture.body.questions[0].field, 'energy');
    assert.equal(ok.capture.body.source.promptVersion, A.SESSION_PROMPT_VERSION);
    assert.equal(ok.capture.saves, 0, 'la lettura non salva niente');
    assert.equal(JSON.stringify({
      activities: ok.state.athletes[0].activities,
      week: ok.state.athletes[0].week,
      dayLoad: ok.state.athletes[0].dayLoad,
      log: ok.state.athletes[0].log,
      calendar: ok.state.calendar,
      schemes: ok.state.schemes
    }), snapshot, 'piano, carichi, calendario e traccia restano uguali');
    const audit = ok.capture.audits.find(function (row) { return row.action === 'ai.session-reading'; });
    assert.ok(audit, 'la lettura si registra');
    assert.equal(audit.extra.questions, 3);
    assert.doesNotMatch(JSON.stringify(audit), /42 minuti|gage|salite|sk-test/, 'il registro non conserva la lettura né la chiave');

    /* Lo staff che guarda usa la propria chiave, non quella dell’atleta. */
    const coach = routeBox({ role: 'coach', identity: 'staff_coach', withKey: true, body: { athleteId: 'a1', activityId: 'act1' } });
    await withFetch(answer, async function (calls) {
      await aiRoutes.handle(coach.ctx);
      assert.match(String(calls[0].init.headers.Authorization || ''), /^Bearer sk-test-key/);
    });
    assert.equal(coach.capture.code, 200, JSON.stringify(coach.capture.body));
    assert.equal(coach.capture.body.questions.length, 3);

    const nutri = routeBox({ role: 'nutrizionista', identity: 'staff_nutri', withKey: true, body: { athleteId: 'a1', activityId: 'act1' } });
    await withFetch(answer, async function () { await aiRoutes.handle(nutri.ctx); });
    assert.equal(nutri.capture.code, 200);

    const invalid = routeBox({ withKey: true });
    await withFetch(JSON.stringify({ reading: '', questions: [] }), async function () { await aiRoutes.handle(invalid.ctx); });
    assert.equal(invalid.capture.code, 422);
    assert.equal(invalid.capture.body.code, 'ai-invalid-session');
  } finally {
    if (savedKey === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = savedKey;
  }
});

test('la lettura nell’interfaccia sta nel dettaglio attività e le risposte entrano nel check-in solo dopo la conferma', function () {
  const extras = read('extras.js');
  assert.match(extras, /function activitySessionBox\(a, activity\)/);
  assert.match(extras, /data-x-session-read="1"/);
  assert.match(extras, /data-x-session-answer="/);
  assert.match(extras, /data-x-session-checkin="1"/);
  assert.match(extras, /'\/api\/ai\/session-reading'/);
  assert.match(extras, /activitySessionBox\(a, selected\)/, 'il riquadro è nel dettaglio attività');
  assert.match(extras, /activitySessionBox\(athlete, activity\)/, 'anche cambiando attività');
  assert.match(extras, /FC\.util\.confirmDialog\('Portare le risposte nel check-in'/);
  assert.match(extras, /view\.checkinPrefill = \{ athleteId/, 'solo la conferma compila il check-in');
  assert.match(extras, /niente viene salvato senza la tua conferma/);
  assert.match(extras, /non cambia piano né carichi/);
  assert.match(extras, /function prefSelected\(key, value\)/);
  assert.match(extras, /Risposte della lettura della seduta riportate qui/);

  const routes = read('routes/ai.js');
  assert.match(routes, /path === '\/api\/ai\/session-reading' && method === 'POST'/);
  assert.match(routes, /A\.buildSessionContext\(activity\)/);
  assert.match(routes, /A\.parseSessionReading\(answer\.content\)/);
  assert.match(routes, /sessionRateHit\(ctx\.identity\)/);
  assert.match(routes, /role === 'atleta' && body\.athleteId && String\(body\.athleteId\) !== String\(ctx\.selfId \|\| ''\)/);
});

const PROVIDER_SHIM = `
'use strict';
const fs = require('node:fs');
const realFetch = globalThis.fetch;
const HOST = 'https://llm.test/v1/chat/completions';
globalThis.fetch = async function providerFetch(target, options) {
  const url = String((target && target.url) || target);
  if (url !== HOST) return realFetch(target, options);
  const count = Number(fs.existsSync(process.env.FC_QA_LLM_COUNT) ? fs.readFileSync(process.env.FC_QA_LLM_COUNT, 'utf8') : 0) || 0;
  fs.writeFileSync(process.env.FC_QA_LLM_COUNT, String(count + 1));
  fs.writeFileSync(process.env.FC_QA_LLM_BODY, String((options && options.body) || ''));
  fs.writeFileSync(process.env.FC_QA_LLM_AUTH, String((options && options.headers && options.headers.Authorization) || ''));
  const content = fs.existsSync(process.env.FC_QA_LLM_REPLY) ? fs.readFileSync(process.env.FC_QA_LLM_REPLY, 'utf8') : '{}';
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

function tcxSession() {
  const start = Date.parse('2026-12-10T08:00:00Z');
  const startIso = new Date(start).toISOString();
  let track = '';
  for (let s = 0; s <= 100; s += 5) {
    const when = new Date(start + s * 1000).toISOString();
    const hr = 140 + Math.min(30, Math.floor(s / 4));
    track += '<Trackpoint><Time>' + when + '</Time><DistanceMeters>' + (s * 5) +
      '</DistanceMeters><HeartRateBpm><Value>' + hr + '</Value></HeartRateBpm></Trackpoint>';
  }
  return '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Running"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>100</TotalTimeSeconds><DistanceMeters>500</DistanceMeters>' +
    '<Track>' + track + '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
}

test('HTTP: l’atleta e il coach leggono la seduta con la propria chiave, la lettura non cambia piano né check-in', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-session-'));
  const shim = path.join(dir, 'llm-shim.js');
  const replyFile = path.join(dir, 'llm-reply.txt');
  const countFile = path.join(dir, 'llm-count.txt');
  const bodyFile = path.join(dir, 'llm-body.txt');
  const authFile = path.join(dir, 'llm-auth.txt');
  fs.writeFileSync(shim, PROVIDER_SHIM);
  fs.writeFileSync(replyFile, JSON.stringify({
    reading: 'Seduta breve di 2 minuti a corsa, FC media 150 bpm: ritmo sostenuto ma corto.',
    questions: [
      { field: 'energy', question: 'Com’era la tua energia dopo la seduta?' },
      { field: 'sleepHours', question: 'Quante ore hai dormito?' },
      { field: 'note', question: 'Come hai gestito lo sforzo?' }
    ]
  }));

  const port = portPick();
  const pass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    TZ: 'Europe/Rome',
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    FC_AI_ALLOWED_HOSTS: 'llm.test',
    FC_QA_LLM_REPLY: replyFile,
    FC_QA_LLM_COUNT: countFile,
    FC_QA_LLM_BODY: bodyFile,
    FC_QA_LLM_AUTH: authFile,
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
    try {
      await stop();
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      throw error;
    }
  });
  child = spawn(process.execPath, ['--require', shim, 'server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (attempt === 299) assert.fail('server non pronto');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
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
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, 'login ' + user + ': ' + JSON.stringify(result.body).slice(0, 200));
    return result.body.token;
  }

  const coach = await login('coach', pass);
  const suffix = crypto.randomBytes(3).toString('hex');
  const user = 'seduta.' + suffix;
  const invited = await request('POST', '/api/invites', coach, { name: 'Atleta Seduta', user: user });
  assert.equal(invited.status, 200);
  const athleteId = invited.body.athleteId;
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invited.body.url || '');
  assert.ok(inviteToken);
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await request('POST', '/api/invite/' + inviteToken[1], '', { password: athletePass })).status, 200);
  const athlete = await login(user, athletePass);

  const upload = await request('POST', '/api/upload-activity', athlete, { name: 'seduta.tcx', content: tcxSession() });
  assert.equal(upload.status, 200, JSON.stringify(upload.body).slice(0, 200));
  const activity = (upload.body.activities || []).find(function (act) { return String(act.id).indexOf('tcx_') === 0; });
  assert.ok(activity, 'attività caricata');
  const activityId = activity.id;
  assert.equal((await request('POST', '/api/ai/session-reading', '', { activityId: activityId })).status, 401,
    'senza sessione non si legge');

  /* Senza la chiave personale non si parte e il fornitore non viene chiamato. */
  const off = await request('POST', '/api/ai/session-reading', athlete, { activityId: activityId });
  assert.equal(off.status, 400, JSON.stringify(off.body));
  assert.equal(off.body.code, 'ai-not-configured');
  assert.equal(fs.existsSync(countFile), false);

  const athleteKey = 'sk-sessione-atleta-' + crypto.randomBytes(8).toString('hex');
  assert.equal((await request('POST', '/api/ai/key', athlete, {
    apiKey: athleteKey, baseUrl: 'https://llm.test/v1', model: 'gpt-4o-mini'
  })).status, 200);

  const stateBefore = (await request('GET', '/api/state', coach)).body;
  const athleteBefore = stateBefore.athletes.find(function (a) { return a.id === athleteId; });
  const activitiesBefore = JSON.stringify(athleteBefore.activities);
  const logBefore = (athleteBefore.log || []).length;
  const calendarBefore = JSON.stringify(stateBefore.calendar || {});
  const proposalsBefore = (stateBefore.aiProposals || []).length;

  const reading = await request('POST', '/api/ai/session-reading', athlete, { activityId: activityId });
  assert.equal(reading.status, 200, JSON.stringify(reading.body).slice(0, 300));
  assert.equal(reading.body.ok, true);
  assert.match(reading.body.reading, /corsa/i);
  assert.equal(reading.body.questions.length, 3);
  assert.equal(reading.body.questions[0].field, 'energy');
  assert.equal(reading.body.source.promptVersion, A.SESSION_PROMPT_VERSION);
  const sent = fs.readFileSync(bodyFile, 'utf8');
  assert.match(sent, /durata/);
  assert.match(sent, /FC media/);
  assert.match(sent, /tre domande/);
  assert.doesNotMatch(sent, new RegExp(athleteKey), 'la chiave resta nell’intestazione');
  assert.match(fs.readFileSync(authFile, 'utf8'), new RegExp('^Bearer ' + athleteKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));

  /* La lettura non ha toccato niente: né attività, né piano/calendario, né check-in, né proposte. */
  const stateAfter = (await request('GET', '/api/state', coach)).body;
  const athleteAfter = stateAfter.athletes.find(function (a) { return a.id === athleteId; });
  assert.equal(JSON.stringify(athleteAfter.activities), activitiesBefore, 'la traccia resta identica');
  assert.equal((athleteAfter.log || []).length, logBefore, 'nessun check-in nasce dalla lettura');
  assert.equal(JSON.stringify(stateAfter.calendar || {}), calendarBefore, 'il calendario non cambia');
  assert.equal((stateAfter.aiProposals || []).length, proposalsBefore, 'nessuna proposta nuova');
  assert.deepEqual(athleteAfter.week, athleteBefore.week, 'la dieta del giorno non cambia');
  assert.deepEqual(athleteAfter.dayLoad, athleteBefore.dayLoad, 'i carichi non cambiano');

  /* L’atleta non legge le attività di un altro con l’id dichiarato. */
  const ownCheck = await request('POST', '/api/ai/session-reading', athlete, { athleteId: 'altro_atleta', activityId: activityId });
  assert.equal(ownCheck.status, 403);
  assert.equal(ownCheck.body.code, 'ai-own-athlete');

  /* Il coach legge la stessa seduta con la propria chiave, non con quella dell’atleta. */
  const coachKey = 'sk-sessione-coach-' + crypto.randomBytes(8).toString('hex');
  assert.equal((await request('POST', '/api/ai/key', coach, {
    apiKey: coachKey, baseUrl: 'https://llm.test/v1', model: 'gpt-4o-mini'
  })).status, 200);
  const coachRead = await request('POST', '/api/ai/session-reading', coach, { athleteId: athleteId, activityId: activityId });
  assert.equal(coachRead.status, 200, JSON.stringify(coachRead.body).slice(0, 300));
  assert.equal(coachRead.body.questions.length, 3);
  assert.match(fs.readFileSync(authFile, 'utf8'), new RegExp('^Bearer ' + coachKey.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'),
    'il coach usa la propria chiave personale');

  /* Solo dopo la conferma le risposte alimentano il check-in, dalla sua rotta. */
  assert.equal((await request('POST', '/api/me/health-consent', athlete, { accept: true })).status, 200);
  const checkin = await request('POST', '/api/checkin', athlete, {
    energy: 4,
    sleepHours: 7.5,
    note: 'Energia buona dopo la seduta; dormito bene.'
  });
  assert.equal(checkin.status, 200, JSON.stringify(checkin.body).slice(0, 200));
  assert.equal((checkin.body.log || []).length, logBefore + 1, 'la conferma aggiunge il check-in');
  const lastLog = checkin.body.log[checkin.body.log.length - 1];
  assert.equal(lastLog.energy, 4);
  assert.equal(lastLog.sleepHours, 7.5);
  assert.match(lastLog.note, /Energia buona/);
});
