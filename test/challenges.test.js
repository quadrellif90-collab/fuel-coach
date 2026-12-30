'use strict';

/* Sfide di gruppo su abitudini misurabili: la regola dichiarata, il punteggio
   calcolato dai dati dell'archivio, la classifica di soli nomi e punteggi e
   l'isolamento fra gruppi. Prova pura e server vero con archivio temporaneo. */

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
const challenges = require('../challenges.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function shiftDate(date, delta) {
  const at = new Date(String(date) + 'T00:00:00Z');
  at.setUTCDate(at.getUTCDate() + delta);
  return at.toISOString().slice(0, 10);
}

test('le abitudini misurabili dichiarano etichetta, unità e regola', function () {
  assert.deepEqual(challenges.METRIC_KEYS, ['idratazione', 'proteine', 'check-in', 'costanza']);
  challenges.METRICS.forEach(function (row) {
    assert.ok(row.label.length > 2);
    assert.ok(row.unit.length > 2);
    assert.ok(row.rule.length > 40, row.key + ': regola troppo corta');
  });
  assert.match(challenges.metricOf('check-in').rule, /consenso ai dati di salute/);
  assert.match(challenges.metricOf('idratazione').rule, /obiettivo di idratazione/);
  assert.match(challenges.PRIVACY_NOTE, /nome e punteggio/);
  assert.equal(challenges.metricOf('sonno'), null);
  assert.equal(challenges.metricsForClient().length, 4);
});

test('la sfida accetta solo titolo, gruppo, abitudine e periodo validi', function () {
  const good = challenges.cleanChallenge({
    groupId: 'g1', title: '  Sette giorni di idratazione  ',
    metric: 'idratazione', startDate: '2026-12-01', endDate: '2026-12-07'
  });
  assert.equal(good.error, undefined);
  assert.equal(good.challenge.title, 'Sette giorni di idratazione');
  assert.equal(good.challenge.groupId, 'g1');
  assert.equal(good.challenge.metric, 'idratazione');
  assert.equal(good.challenge.startDate, '2026-12-01');
  assert.equal(good.challenge.endDate, '2026-12-07');

  assert.match(challenges.cleanChallenge({ groupId: '', title: 'Sfida', metric: 'idratazione', startDate: '2026-12-01', endDate: '2026-12-02' }).error, /gruppo/);
  assert.match(challenges.cleanChallenge({ groupId: 'g1', title: 'x', metric: 'idratazione', startDate: '2026-12-01', endDate: '2026-12-02' }).error, /titolo/);
  assert.match(challenges.cleanChallenge({ groupId: 'g1', title: 'Sfida', metric: 'sonno', startDate: '2026-12-01', endDate: '2026-12-02' }).error, /abitudine/);
  assert.match(challenges.cleanChallenge({ groupId: 'g1', title: 'Sfida', metric: 'idratazione', startDate: 'ieri', endDate: '2026-12-02' }).error, /date/);
  assert.match(challenges.cleanChallenge({ groupId: 'g1', title: 'Sfida', metric: 'idratazione', startDate: '2026-12-05', endDate: '2026-12-02' }).error, /precedere/);
  assert.match(challenges.cleanChallenge({ groupId: 'g1', title: 'Sfida', metric: 'idratazione', startDate: '2026-01-01', endDate: '2026-06-01' }).error, /90 giorni/);

  const stored = challenges.cleanStored({
    id: 'ch_1', groupId: 'g1', title: 'Sfida', metric: 'costanza',
    startDate: '2026-12-01', endDate: '2026-12-07', createdBy: 'coach', createdAt: 1000,
    leaderboard: [{ name: 'Altra persona', score: 99 }], rule: 'derivata'
  });
  assert.deepEqual(Object.keys(stored).sort(), ['createdAt', 'createdBy', 'endDate', 'groupId', 'id', 'metric', 'startDate', 'title'].sort());
  assert.equal(stored.id, 'ch_1');
  assert.equal(stored.leaderboard, undefined);
  assert.equal(challenges.cleanStored({ groupId: 'g1', title: 'Sfida', metric: 'costanza', startDate: '2026-12-01', endDate: '2026-12-07' }), null, 'senza id non si rilegge');
});

test('ogni abitudine calcola il punteggio nel periodo fino a oggi', function () {
  assert.equal(challenges.hydrationGoal({ weight: 70 }), 2300);
  assert.equal(challenges.hydrationGoal({}), 2500);
  assert.equal(challenges.proteinTarget({ base: 2000, goal: 'performance' }), 100);
  assert.equal(challenges.proteinTarget({ base: 2000, goal: 'dimagrimento' }), 150);
  assert.equal(challenges.proteinTarget({ base: 2000, macroMode: 'manuale', macroP: 140 }), 140);

  const start = '2026-12-01';
  const end = '2026-12-05';
  const today = '2026-12-03';
  const hydrationAthlete = {
    weight: 70,
    hydration: [
      { date: '2026-11-30', amount: 5000 },
      { date: '2026-12-01', amount: 2300 },
      { date: '2026-12-02', amount: 1000 },
      { date: '2026-12-03', amount: 2400 },
      { date: '2026-12-04', amount: 5000 }
    ]
  };
  assert.equal(challenges.score(hydrationAthlete, 'idratazione', start, end, { today: today }), 2, 'domani non conta e il giorno prima non conta');

  const proteinAthlete = {
    base: 2000, goal: 'performance',
    foodLog: [
      { date: '2026-12-01', p: 100 },
      { date: '2026-12-02', p: 50 },
      { date: '2026-12-02', p: 50 },
      { date: '2026-12-03', p: 120 },
      { date: '2026-12-04', p: 200 }
    ]
  };
  assert.equal(challenges.score(proteinAthlete, 'proteine', start, end, { today: today }), 3);

  assert.equal(challenges.score(proteinAthlete, 'costanza', start, end, { today: today }), 3, 'un giorno con più voci conta una volta');
  assert.equal(challenges.score({ foodLog: [{ date: '2026-12-01' }, { date: '2026-12-04' }] }, 'costanza', start, end, { today: today }), 1);

  const checkinAthlete = {
    weight: 71, log: [
      { date: '2026-12-01', author: 'atleta', weight: 71, sleepHours: 7.5, energy: 4, hrv: 65, restingHr: 48 },
      { date: '2026-12-01', author: 'atleta', weight: 71 },
      { date: '2026-12-02', author: 'coach', weight: 70 },
      { date: '2026-12-03', author: 'atleta', weight: 70 },
      { date: '2026-12-04', author: 'atleta', weight: 70 }
    ]
  };
  assert.equal(challenges.score(checkinAthlete, 'check-in', start, end, { today: today, healthConsent: true }), 2);
  assert.equal(challenges.score(checkinAthlete, 'check-in', start, end, { today: today, healthConsent: false }), 0, 'senza consenso il check-in non entra');
  assert.equal(challenges.score(hydrationAthlete, 'idratazione', '2026-12-10', '2026-12-12', { today: today }), 0, 'una sfida futura vale zero');
});

test('la classifica ordina solo i membri del gruppo e non espone dati di salute', function () {
  const group = { id: 'g1', name: 'Coppia', ids: ['a1', 'a2'] };
  const athletes = [
    {
      id: 'a1', name: 'Anna', weight: 70,
      hydration: [{ date: '2026-12-01', amount: 2500 }, { date: '2026-12-02', amount: 2500 }],
      log: [{ date: '2026-12-01', author: 'atleta', weight: 70, sleepHours: 8, energy: 5, restingHr: 45, hrv: 80, soreness: 1 }]
    },
    { id: 'a2', name: 'Bruno', weight: 72, hydration: [{ date: '2026-12-01', amount: 2500 }] },
    { id: 'a3', name: 'Carla', weight: 65, hydration: [{ date: '2026-12-01', amount: 3000 }, { date: '2026-12-02', amount: 3000 }] }
  ];
  const challenge = {
    id: 'ch_1', groupId: 'g1', title: 'Acqua', metric: 'idratazione',
    startDate: '2026-12-01', endDate: '2026-12-03'
  };
  const rows = challenges.leaderboard(challenge, group, athletes, { today: '2026-12-03' });
  assert.deepEqual(rows.map(function (row) { return row.athleteId; }), ['a1', 'a2'], 'Carla non è nel gruppo');
  assert.deepEqual(rows.map(function (row) { return row.rank; }), [1, 2]);
  assert.equal(rows[0].score, 2);
  assert.equal(rows[1].score, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['athleteId', 'name', 'rank', 'score', 'unit']);
  assert.equal(JSON.stringify(rows).includes('sleepHours'), false);
  assert.equal(JSON.stringify(rows).includes('weight'), false);

  const tied = athletes.map(function (a) { return Object.assign({}, a, { hydration: [{ date: '2026-12-01', amount: 3000 }] }); });
  const tieRows = challenges.leaderboard(challenge, group, tied, { today: '2026-12-03' });
  assert.deepEqual(tieRows.map(function (row) { return row.rank; }), [1, 1], 'a parità di punteggio stesso posto');

  const enriched = challenges.enrich(challenge, {
    groups: [group], athletes: athletes, today: '2026-12-03',
    consentFor: function () { return false; }
  });
  assert.equal(enriched.groupName, 'Coppia');
  assert.equal(enriched.metricLabel, 'Idratazione');
  assert.match(enriched.rule, /obiettivo di idratazione/);
  assert.equal(enriched.unit, 'giorni');
  assert.equal(enriched.days, 3);
  assert.equal(enriched.status, 'active');
  assert.equal(enriched.statusLabel, 'in corso');
  assert.equal(challenges.status(challenge, '2026-11-30'), 'upcoming');
  assert.equal(challenges.status(challenge, '2026-12-10'), 'ended');
  assert.equal(challenges.statusLabel('upcoming'), 'in arrivo');

  const checkinChallenge = Object.assign({}, challenge, { metric: 'check-in' });
  const withoutConsent = challenges.enrich(checkinChallenge, {
    groups: [group], athletes: athletes, today: '2026-12-03', consentFor: function () { return false; }
  });
  assert.deepEqual(withoutConsent.leaderboard.map(function (row) { return row.score; }), [0, 0], 'senza consenso nessun punto');
  const withConsent = challenges.enrich(checkinChallenge, {
    groups: [group], athletes: athletes, today: '2026-12-03', consentFor: function (id) { return id === 'a1'; }
  });
  assert.deepEqual(withConsent.leaderboard.map(function (row) { return row.score; }), [1, 0]);
  const text = JSON.stringify(withConsent);
  ['weight', 'sleepHours', 'energy', 'restingHr', 'hrv', 'soreness'].forEach(function (key) {
    assert.equal(text.includes('"' + key + '"'), false, 'la classifica non porta ' + key);
  });

  assert.equal(challenges.visibleToAthlete(challenge, [group], 'a1'), true);
  assert.equal(challenges.visibleToAthlete(challenge, [group], 'a3'), false);
  assert.equal(challenges.visibleToAthlete(challenge, [], 'a1'), false);
});

test('UI e collegamenti della sfida di gruppo sono presenti', function () {
  const app = read('app.js');
  const extras = read('extras.js');
  const html = read('index.html');
  const sw = read('sw.js');
  const server = read('server.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  assert.match(app, /function groupChallengesHtml/);
  assert.match(app, /data-group-challenge="/);
  assert.match(app, /function challengeModal/);
  assert.match(app, /data-ch-metric="1"/);
  assert.match(app, /data-group-challenge-save="/);
  assert.match(app, /data-group-challenge-del="/);
  assert.match(app, /api\('POST', '\/api\/challenges'/);
  assert.match(app, /api\('DELETE', '\/api\/challenges'/);
  assert.match(extras, /function challengesCard\(a\)/);
  assert.match(extras, /challengesCard\(a\) \+/);
  assert.match(extras, /ch\.leaderboard/);
  assert.match(extras, /ch\.rule/);
  assert.match(extras, /PRIVACY_NOTE/);
  assert.ok(html.indexOf('challenges.js?v=') > 0 && html.indexOf('challenges.js?v=') < html.indexOf('app.js?v='), 'challenges.js si carica prima di app.js');
  assert.match(sw, /'\/challenges\.js'/);
  assert.match(server, /'\/challenges\.js': \['challenges\.js'/);
  assert.match(docker, /workout\.js challenges\.js/);
  assert.ok(pkg.scripts.check.includes('challenges.js'));
});

test('HTTP: il coach crea le sfide, l’atleta vede solo le proprie e la classifica resta senza dati di salute', { timeout: 180000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-challenges-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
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
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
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
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }
  function challengeOf(answer, id) {
    return (answer.body.challenges || []).find(function (row) { return row.id === id; }) || null;
  }
  function scoreOf(answer, id, athleteId) {
    const challenge = challengeOf(answer, id);
    const row = (challenge && challenge.leaderboard || []).find(function (item) { return item.athleteId === athleteId; });
    return row ? row.score : null;
  }

  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  const athleteC = state.athletes[2];
  assert.ok(athleteA && athleteB && athleteC, 'servono tre atleti di esempio');
  const password = crypto.randomBytes(18).toString('hex');
  for (const athlete of [athleteA, athleteB, athleteC]) {
    assert.equal((await request('POST', '/api/code', admin, { id: athlete.id, code: password })).status, 200);
  }
  const tokenA = await login(state.auth[athleteA.id].user, password);
  const tokenB = await login(state.auth[athleteB.id].user, password);
  const tokenC = await login(state.auth[athleteC.id].user, password);

  const meta = await request('GET', '/api/challenges', coach);
  assert.equal(meta.status, 200, JSON.stringify(meta.body));
  assert.equal(meta.body.metrics.length, 4, 'il client riceve le abitudini e le regole');
  assert.match(meta.body.privacyNote, /nome e punteggio/);
  const today = meta.body.today;
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);

  const madeGroup = await request('POST', '/api/groups', coach, { name: 'Coppia sfide QA', ids: [athleteA.id, athleteB.id] });
  assert.equal(madeGroup.status, 200, JSON.stringify(madeGroup.body));
  const groupId = madeGroup.body.group.id;

  const start = shiftDate(today, -2);
  const end = shiftDate(today, 2);

  /* Validazione e ruoli. */
  assert.equal((await request('POST', '/api/challenges', coach, { groupId: 'g_manca', title: 'Acqua', metric: 'idratazione', startDate: start, endDate: end })).status, 404);
  assert.equal((await request('POST', '/api/challenges', coach, { groupId: groupId, title: 'Acqua', metric: 'sonno', startDate: start, endDate: end })).status, 400);
  assert.equal((await request('POST', '/api/challenges', coach, { groupId: groupId, title: 'Acqua', metric: 'idratazione', startDate: end, endDate: start })).status, 400);
  assert.equal((await request('POST', '/api/challenges', coach, { groupId: groupId, title: 'Acqua', metric: 'idratazione', startDate: '2026-01-01', endDate: '2026-06-01' })).status, 400);
  assert.equal((await request('POST', '/api/challenges', tokenA, { groupId: groupId, title: 'Acqua', metric: 'idratazione', startDate: start, endDate: end })).status, 403);
  assert.equal((await request('GET', '/api/challenges', '')).status, 401);

  const madeHydration = await request('POST', '/api/challenges', coach, {
    groupId: groupId, title: 'Idratazione della settimana', metric: 'idratazione', startDate: start, endDate: end
  });
  assert.equal(madeHydration.status, 200, JSON.stringify(madeHydration.body));
  const hydrationId = madeHydration.body.challenge.id;
  assert.match(madeHydration.body.challenge.rule, /obiettivo di idratazione/);
  assert.equal(madeHydration.body.challenge.groupName, 'Coppia sfide QA');
  assert.deepEqual(madeHydration.body.challenge.leaderboard.map(function (row) { return row.athleteId; }), [athleteA.id, athleteB.id]);

  /* L'atleta vede solo le sfide dei propri gruppi. */
  const seenA = await request('GET', '/api/challenges', tokenA);
  assert.equal(seenA.status, 200);
  assert.ok(challengeOf(seenA, hydrationId), 'Anna vede la sfida del suo gruppo');
  const seenC = await request('GET', '/api/challenges', tokenC);
  assert.equal(seenC.status, 200);
  assert.equal(challengeOf(seenC, hydrationId), null, 'Carla non è nel gruppo e non vede la sfida');
  const stateC = await request('GET', '/api/state', tokenC);
  assert.deepEqual(stateC.body.challenges, [], 'nello stato dell’atleta fuori gruppo non ci sono sfide');

  /* Idratazione: due giorni sopra obiettivo per Anna, uno sotto per Bruno. */
  await request('POST', '/api/hydration', tokenA, { amount: 3000, date: shiftDate(today, -2) });
  await request('POST', '/api/hydration', tokenA, { amount: 3000, date: shiftDate(today, -1) });
  await request('POST', '/api/hydration', tokenB, { amount: 1000, date: shiftDate(today, -2) });
  const hydrationView = await request('GET', '/api/challenges', coach);
  assert.equal(scoreOf(hydrationView, hydrationId, athleteA.id), 2);
  assert.equal(scoreOf(hydrationView, hydrationId, athleteB.id), 0);
  const hydrationRows = challengeOf(hydrationView, hydrationId).leaderboard;
  assert.deepEqual(hydrationRows.map(function (row) { return row.rank; }), [1, 2]);
  hydrationRows.forEach(function (row) {
    assert.deepEqual(Object.keys(row).sort(), ['athleteId', 'name', 'rank', 'score', 'unit']);
  });

  /* Costanza e proteine dal diario: solo Anna registra pasti. */
  const madeSteady = await request('POST', '/api/challenges', admin, {
    groupId: groupId, title: 'Costanza a tavola', metric: 'costanza', startDate: today, endDate: end
  });
  assert.equal(madeSteady.status, 200, 'anche l’amministratore crea sfide');
  const steadyId = madeSteady.body.challenge.id;
  const madeProtein = await request('POST', '/api/challenges', coach, {
    groupId: groupId, title: 'Proteine ogni giorno', metric: 'proteine', startDate: today, endDate: end
  });
  assert.equal(madeProtein.status, 200, JSON.stringify(madeProtein.body));
  const proteinId = madeProtein.body.challenge.id;
  assert.equal((await request('POST', '/api/food-log', tokenA, {
    meal: 'Colazione', grams: 100, date: today,
    external: { name: 'Pasto proteico QA', kcal: 500, p: 400, c: 10, fat: 5 }
  })).status, 200);
  const diaryView = await request('GET', '/api/challenges', coach);
  assert.equal(scoreOf(diaryView, steadyId, athleteA.id), 1);
  assert.equal(scoreOf(diaryView, steadyId, athleteB.id), 0);
  assert.equal(scoreOf(diaryView, proteinId, athleteA.id), 1);
  assert.equal(scoreOf(diaryView, proteinId, athleteB.id), 0);

  /* Check-in: serve il consenso ai dati di salute; senza consenso non entra
     in classifica e nessun valore di salute compare nella sfida. */
  const madeCheckin = await request('POST', '/api/challenges', coach, {
    groupId: groupId, title: 'Check-in ogni giorno', metric: 'check-in', startDate: today, endDate: end
  });
  assert.equal(madeCheckin.status, 200, JSON.stringify(madeCheckin.body));
  const checkinId = madeCheckin.body.challenge.id;
  assert.match(madeCheckin.body.challenge.rule, /consenso ai dati di salute/);
  assert.equal((await request('POST', '/api/me/health-consent', tokenA, { accept: true })).status, 200);
  assert.equal((await request('POST', '/api/me/health-consent', tokenB, { accept: true })).status, 200);
  assert.equal((await request('POST', '/api/checkin', tokenA, {
    weight: 69, sleepHours: 8, energy: 5, restingHr: 45, hrv: 82, soreness: 1
  })).status, 200);
  assert.equal((await request('POST', '/api/checkin', tokenB, {
    weight: 72, sleepHours: 6, energy: 2, restingHr: 65, hrv: 40, soreness: 4
  })).status, 200);
  const checkinBeforeRevoke = await request('GET', '/api/challenges', coach);
  assert.equal(scoreOf(checkinBeforeRevoke, checkinId, athleteA.id), 1);
  assert.equal(scoreOf(checkinBeforeRevoke, checkinId, athleteB.id), 1);
  assert.equal((await request('POST', '/api/me/health-consent', tokenB, { accept: false })).status, 200);
  const checkinAfterRevoke = await request('GET', '/api/challenges', coach);
  assert.equal(scoreOf(checkinAfterRevoke, checkinId, athleteA.id), 1);
  assert.equal(scoreOf(checkinAfterRevoke, checkinId, athleteB.id), 0, 'senza consenso il check-in di Bruno non entra');
  const checkinText = JSON.stringify(challengeOf(checkinAfterRevoke, checkinId));
  ['weight', 'sleepHours', 'energy', 'restingHr', 'hrv', 'soreness'].forEach(function (key) {
    assert.equal(checkinText.includes('"' + key + '"'), false, 'la sfida non espone ' + key);
  });
  const stateA = await request('GET', '/api/state', tokenA);
  assert.ok((stateA.body.challenges || []).some(function (row) { return row.id === hydrationId; }), 'lo stato dell’atleta porta le sfide del gruppo');
  const staffState = await request('GET', '/api/state', coach);
  assert.ok((staffState.body.challenges || []).some(function (row) { return row.id === checkinId; }), 'lo staff vede tutte le sfide');

  /* L'atleta non crea né cancella; il coach sì. */
  assert.equal((await request('DELETE', '/api/challenges', tokenA, { id: checkinId })).status, 403);
  assert.equal((await request('DELETE', '/api/challenges', coach, { id: 'ch_manca' })).status, 404);
  const removed = await request('DELETE', '/api/challenges', coach, { id: proteinId });
  assert.equal(removed.status, 200, JSON.stringify(removed.body));
  assert.equal(challengeOf(removed, proteinId), null);
  assert.equal((await request('GET', '/api/challenges', coach)).body.challenges.some(function (row) { return row.id === proteinId; }), false);

  /* Un gruppo eliminato porta via le sue sfide. */
  const tempGroup = await request('POST', '/api/groups', coach, { name: 'Gruppo da eliminare', ids: [athleteC.id] });
  assert.equal(tempGroup.status, 200);
  const tempChallenge = await request('POST', '/api/challenges', coach, {
    groupId: tempGroup.body.group.id, title: 'Sfida temporanea', metric: 'costanza', startDate: today, endDate: end
  });
  assert.equal(tempChallenge.status, 200, JSON.stringify(tempChallenge.body));
  const tempId = tempChallenge.body.challenge.id;
  const gone = await request('DELETE', '/api/groups', coach, { id: tempGroup.body.group.id });
  assert.equal(gone.status, 200, JSON.stringify(gone.body));
  assert.ok(gone.body.challengesRemoved >= 1);
  assert.equal((await request('GET', '/api/challenges', coach)).body.challenges.some(function (row) { return row.id === tempId; }), false, 'la sfida del gruppo eliminato sparisce');
});
