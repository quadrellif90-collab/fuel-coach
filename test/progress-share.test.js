'use strict';

/* Condivisione in sola lettura dei progressi: l'atleta sceglie categorie e
   scadenza, riceve link o codice una volta sola (in archivio resta l'impronta
   del token) e revoca subito. Chi apre il link vede solo le categorie scelte e
   non può modificare nulla; il peso esce solo con il consenso ai dati di
   salute. Prove pure, rotta pubblica, server vero e collegamenti statici. */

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
const shares = require('../progress-share.js');
const publicRoutes = require('../routes/public.js');
const privacy = require('../privacy.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function shiftDate(date, delta) {
  const at = new Date(String(date) + 'T00:00:00Z');
  at.setUTCDate(at.getUTCDate() + delta);
  return at.toISOString().slice(0, 10);
}

test('le categorie condivisibili e le durate sono dichiarate', function () {
  assert.deepEqual(shares.CATEGORY_KEYS, ['peso', 'diario', 'costanza']);
  shares.CATEGORIES.forEach(function (row) {
    assert.ok(row.label.length > 2);
    assert.ok(row.note.length > 20, row.key + ': nota troppo corta');
  });
  assert.match(shares.categoryOf('peso').note, /consenso ai dati di salute/);
  assert.equal(shares.categoryOf('sonno'), null);
  assert.deepEqual(shares.DURATION_DAYS, [1, 7, 30]);
  assert.equal(shares.MAX_SHARES >= 1, true);
  assert.match(shares.PUBLIC_NOTE, /sola lettura/i);
  assert.match(shares.PUBLIC_NOTE, /non può modificare nulla/);
});

test('la condivisione accetta categorie note e una durata ammessa', function () {
  const good = shares.cleanInput({ categories: ['diario', 'diario', 'peso'], days: 7 });
  assert.equal(good.error, undefined);
  assert.deepEqual(good.share.categories, ['diario', 'peso']);
  assert.equal(good.share.days, 7);
  assert.match(shares.cleanInput({ categories: [], days: 7 }).error, /categoria/);
  assert.match(shares.cleanInput({ categories: ['sonno'], days: 7 }).error, /categoria/);
  assert.match(shares.cleanInput({ categories: ['diario'], days: 2 }).error, /durata/);
  assert.match(shares.cleanInput(null).error, /categoria/);

  const token = shares.generateToken();
  assert.match(token, /^ps_[A-Za-z0-9_-]{20,}$/);
  assert.notEqual(token, shares.generateToken());
  const hash = shares.hashToken(token);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash, shares.hashToken(token));
  assert.notEqual(hash, shares.hashToken(token + 'x'));
  assert.ok(shares.buildUrl('https://esempio.test', token).indexOf('/progress.html?t=') > 0);
});

test('l’archivio conserva solo l’impronta del token e la scadenza vale', function () {
  const now = 1700000000000;
  const token = 'ps_abcdefghijklmnopqrstuvwxyz';
  const stored = shares.cleanStored({
    id: 'pgs_1', athleteId: 'a1', tokenHash: shares.hashToken(token),
    categories: ['diario'], days: 7, createdAt: now, expiresAt: now + 7 * 86400000, revokedAt: 0,
    url: 'https://esempio.test/progress.html?t=' + token
  });
  assert.equal(stored.url, undefined, 'l’indirizzo con il token non resta in archivio');
  assert.deepEqual(Object.keys(stored).sort(), ['athleteId', 'categories', 'createdAt', 'days', 'expiresAt', 'id', 'revokedAt', 'tokenHash'].sort());
  assert.equal(shares.cleanStored({ id: 'x', athleteId: 'a1', tokenHash: 'corto', categories: ['diario'], days: 7 }), null);
  assert.equal(shares.cleanStored({ id: 'x', athleteId: 'a1', tokenHash: shares.hashToken(token), categories: [], days: 7 }), null);

  assert.equal(shares.statusOf(stored, now + 10), 'active');
  assert.equal(shares.statusOf(stored, now + 8 * 86400000), 'expired');
  assert.equal(shares.statusLabel('expired'), 'scaduto');
  assert.equal(shares.statusOf(Object.assign({}, stored, { revokedAt: now + 5 }), now + 10), 'revoked');
  assert.equal(shares.publicView(stored, { now: now }).status, 'active');
  assert.equal(shares.publicView(stored, { now: now }).tokenHash, undefined);

  assert.equal(shares.findActive([stored], stored.tokenHash, now), stored);
  assert.equal(shares.findActive([stored], stored.tokenHash, now + 8 * 86400000), null);

  const old = Object.assign({}, stored, { id: 'pgs_old', revokedAt: now - 40 * 86400000, expiresAt: now - 50 * 86400000 });
  const active = Object.assign({}, stored, { id: 'pgs_attiva' });
  assert.deepEqual(shares.prune([old, active], now).map(function (row) { return row.id; }), ['pgs_attiva']);
});

test('le sezioni escono solo se scelte e il peso richiede il consenso', function () {
  const today = '2026-12-20';
  const athlete = {
    id: 'a1', name: 'Anna', weight: 69.5,
    log: [
      { date: shiftDate(today, -10), author: 'atleta', weight: 71, sleepHours: 7, restingHr: 44, hrv: 90, energy: 5, soreness: 1 },
      { date: shiftDate(today, -5), author: 'coach', weight: 70 },
      { date: shiftDate(today, -5), author: 'atleta', weight: 70.5, sleepHours: 8 },
      { date: today, author: 'atleta', weight: 69.5, sleepHours: 9 }
    ],
    foodLog: [
      { date: shiftDate(today, -20), meal: 'Pranzo', foodName: 'Vecchio pasto', grams: 100, kcal: 200, p: 10, c: 20, fat: 5 },
      { date: shiftDate(today, -1), meal: 'Cena', foodName: 'Pasta QA', grams: 120, kcal: 480, p: 18, c: 80, fat: 6 },
      { date: today, meal: 'Colazione', foodName: 'Pane QA', grams: 80, kcal: 200, p: 8, c: 36, fat: 2 }
    ],
    hydration: [
      { date: shiftDate(today, -1), amount: 2500 },
      { date: today, amount: 1000 },
      { date: shiftDate(today, -45), amount: 3000 }
    ]
  };
  const store = { categories: ['peso', 'diario', 'costanza'], days: 7, expiresAt: 999 };
  const full = shares.payloadFor(athlete, store, { today: today, healthConsent: true });
  assert.deepEqual(Object.keys(full.sections).sort(), ['costanza', 'diario', 'peso']);
  assert.equal(full.sections.peso.available, true);
  assert.equal(full.sections.peso.latest.weight, 69.5);
  assert.equal(full.sections.peso.latest.date, today);
  assert.equal(full.sections.peso.change, -1.5, 'variazione dalla prima misura');
  assert.deepEqual(full.sections.peso.points.map(function (p) { return p.date; }), [shiftDate(today, -10), shiftDate(today, -5), today]);
  assert.equal(full.sections.peso.points[1].weight, 70.5, 'lo stesso giorno tiene l’ultimo valore');
  const fullText = JSON.stringify(full);
  ['sleepHours', 'restingHr', 'hrv', 'energy', 'soreness'].forEach(function (key) {
    assert.equal(fullText.includes('"' + key + '"'), false, 'nessun dato di salute non scelto: ' + key);
  });

  assert.equal(full.sections.diario.entries.length, 2, 'fuori dalla finestra di 14 giorni non entra');
  assert.equal(full.sections.diario.entries[0].name, 'Pane QA');
  assert.deepEqual(Object.keys(full.sections.diario.entries[0]).sort(), ['c', 'date', 'fat', 'grams', 'kcal', 'meal', 'name', 'p'].sort());
  assert.equal(full.sections.costanza.last30.diaryDays, 3, 'negli ultimi 30 giorni anche il pasto vecchio conta');
  assert.equal(full.sections.costanza.last30.hydrationDays, 2);
  assert.equal(full.sections.costanza.last30.checkinDays, 3);
  assert.equal(full.sections.costanza.last7.diaryDays, 2);
  assert.equal(full.sections.costanza.last7.hydrationDays, 2, 'un giorno su due sopra zero');
  assert.equal(full.sections.costanza.last7.checkinDays, 2);

  const onlyDiary = shares.payloadFor(athlete, { categories: ['diario'], days: 1, expiresAt: 999 }, { today: today, healthConsent: true });
  assert.deepEqual(Object.keys(onlyDiary.sections), ['diario']);
  assert.deepEqual(onlyDiary.categories, ['diario']);
  assert.equal(JSON.stringify(onlyDiary).includes('69.5'), false, 'una condivisione del solo diario non espone il peso');

  const noConsent = shares.payloadFor(athlete, { categories: ['peso', 'costanza'], days: 1, expiresAt: 999 }, { today: today, healthConsent: false });
  assert.equal(noConsent.sections.peso.available, false);
  assert.deepEqual(noConsent.sections.peso.points, []);
  assert.equal(JSON.stringify(noConsent).includes('69.5'), false, 'senza consenso il peso non esce');
  assert.equal(JSON.stringify(noConsent).includes('70.5'), false);
  assert.equal(noConsent.sections.costanza.last30.checkinDays, null, 'senza consenso i check-in non si contano');
  assert.match(noConsent.sections.peso.note, /consenso ai dati di salute/);
});

test('la cancellazione dell’atleta toglie anche le sue condivisioni', function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    progressShares: [
      { id: 'pgs_1', athleteId: 'a1', tokenHash: shares.hashToken('ps_one'), categories: ['diario'], days: 7, createdAt: 1, expiresAt: 2, revokedAt: 0 },
      { id: 'pgs_2', athleteId: 'a2', tokenHash: shares.hashToken('ps_two'), categories: ['diario'], days: 7, createdAt: 1, expiresAt: 2, revokedAt: 0 }
    ]
  };
  const removal = privacy.removeAthlete(state, 'a1');
  assert.equal(removal.receipt.counts.progressShares, 1);
  assert.deepEqual(state.progressShares.map(function (row) { return row.id; }), ['pgs_2']);
});

test('la rotta pubblica legge solo il token valido, senza scrittura e con la scadenza', async function () {
  const now = Date.now();
  const validToken = 'ps_validotoken1234567890';
  const expiredToken = 'ps_scadutotoken12345678';
  const revokedToken = 'ps_revocatotoken1234567';
  const state = {
    athletes: [{
      id: 'a1', name: 'Anna', log: [{ date: '2026-12-20', author: 'atleta', weight: 69.5 }],
      foodLog: [{ date: '2026-12-20', meal: 'Pranzo', foodName: 'Pasta QA', grams: 100, kcal: 400, p: 15, c: 70, fat: 5 }]
    }],
    progressShares: [
      { id: 'pgs_ok', athleteId: 'a1', tokenHash: shares.hashToken(validToken), categories: ['diario'], days: 7, createdAt: now, expiresAt: now + 3600000, revokedAt: 0 },
      { id: 'pgs_exp', athleteId: 'a1', tokenHash: shares.hashToken(expiredToken), categories: ['diario'], days: 1, createdAt: now - 10 * 86400000, expiresAt: now - 1000, revokedAt: 0 },
      { id: 'pgs_rev', athleteId: 'a1', tokenHash: shares.hashToken(revokedToken), categories: ['diario'], days: 7, createdAt: now, expiresAt: now + 3600000, revokedAt: now - 1000 }
    ]
  };
  function call(pathname, method, extra) {
    const capture = { code: 0, body: null };
    const ctx = Object.assign({
      req: { method: method || 'GET', headers: {} },
      res: {},
      pathname: pathname,
      state: state,
      ready: true,
      today: '2026-12-20',
      healthConsentFor: function () { return true; },
      json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
    }, extra || {});
    return { ctx: ctx, capture: capture };
  }
  const good = call('/api/progress-share/' + validToken);
  assert.equal(await publicRoutes.handle(good.ctx), true);
  assert.equal(good.capture.code, 200);
  assert.equal(good.capture.body.name, 'Anna');
  assert.deepEqual(Object.keys(good.capture.body.sections), ['diario']);
  assert.equal(good.capture.body.sections.diario.entries[0].name, 'Pasta QA');
  assert.equal(JSON.stringify(good.capture.body).includes('69.5'), false, 'il peso non esce se non è tra le categorie');
  assert.equal(good.capture.body.tokenHash, undefined);

  for (const bad of [expiredToken, revokedToken, 'ps_inventato', '']) {
    const box = call('/api/progress-share/' + bad);
    assert.equal(await publicRoutes.handle(box.ctx), true);
    assert.equal(box.capture.code, 404, 'token non valido: ' + bad);
    assert.match(box.capture.body.error, /scaduta o revocata/);
  }

  const write = call('/api/progress-share/' + validToken, 'POST');
  assert.equal(await publicRoutes.handle(write.ctx), true);
  assert.equal(write.capture.code, 405, 'la condivisione è in sola lettura');
  const notReady = call('/api/progress-share/' + validToken, 'GET', { ready: false });
  assert.equal(await publicRoutes.handle(notReady.ctx), true);
  assert.equal(notReady.capture.code, 503);
});

test('HTTP: l’atleta crea e revoca le condivisioni, il link mostra solo le categorie scelte e nulla si modifica', { timeout: 180000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-progress-share-'));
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

  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  assert.ok(athleteA && athleteB, 'servono due atleti di esempio');
  const password = crypto.randomBytes(18).toString('hex');
  for (const athlete of [athleteA, athleteB]) {
    assert.equal((await request('POST', '/api/code', admin, { id: athlete.id, code: password })).status, 200);
  }
  const tokenA = await login(state.auth[athleteA.id].user, password);
  const tokenB = await login(state.auth[athleteB.id].user, password);

  /* Solo l'atleta crea, elenca e revoca; lo staff legge 403. */
  assert.equal((await request('GET', '/api/progress-shares', '')).status, 401);
  assert.equal((await request('GET', '/api/progress-shares', coach)).status, 403);
  assert.equal((await request('POST', '/api/progress-shares', coach, { categories: ['diario'], days: 7 })).status, 403);
  const firstList = await request('GET', '/api/progress-shares', tokenA);
  assert.equal(firstList.status, 200, JSON.stringify(firstList.body));
  assert.deepEqual(firstList.body.shares, []);
  assert.equal(firstList.body.categories.length, 3);
  assert.equal(firstList.body.durations.length, 3);

  assert.equal((await request('POST', '/api/progress-shares', tokenA, { categories: [], days: 7 })).status, 400);
  assert.equal((await request('POST', '/api/progress-shares', tokenA, { categories: ['sonno'], days: 7 })).status, 400);
  assert.equal((await request('POST', '/api/progress-shares', tokenA, { categories: ['diario'], days: 3 })).status, 400);

  /* Dati dell'atleta: diario e idratazione oggi, poi check-in con consenso. */
  const meta = await request('GET', '/api/progress-shares', tokenA);
  const today = meta.body.today;
  assert.match(today, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await request('POST', '/api/food-log', tokenA, {
    meal: 'Colazione', grams: 100, date: today,
    external: { name: 'Pasto condiviso QA', kcal: 420, p: 22, c: 55, fat: 12 }
  })).status, 200);
  assert.equal((await request('POST', '/api/hydration', tokenA, { amount: 3000, date: today })).status, 200);
  assert.equal((await request('POST', '/api/me/health-consent', tokenA, { accept: true })).status, 200);
  assert.equal((await request('POST', '/api/checkin', tokenA, {
    weight: 69.5, sleepHours: 8, energy: 5, restingHr: 44, hrv: 88, soreness: 1
  })).status, 200);

  const diaryShare = await request('POST', '/api/progress-shares', tokenA, { categories: ['diario'], days: 7 });
  assert.equal(diaryShare.status, 200, JSON.stringify(diaryShare.body));
  assert.match(diaryShare.body.token, /^ps_/);
  assert.equal(diaryShare.body.code, diaryShare.body.token);
  assert.ok(diaryShare.body.url.indexOf('/progress.html?t=') > 0, 'il link porta al codice: ' + diaryShare.body.url);
  assert.equal(diaryShare.body.share.status, 'active');
  assert.equal(diaryShare.body.share.tokenHash, undefined, 'l’impronta del token non esce');
  assert.equal(diaryShare.body.share.token, undefined);
  assert.equal(diaryShare.body.shares.length, 1);
  const diaryId = diaryShare.body.share.id;
  const diaryToken = diaryShare.body.token;

  /* Chi apre il link del solo diario non vede peso né altre sezioni. */
  const publicDiary = await request('GET', '/api/progress-share/' + encodeURIComponent(diaryToken), '');
  assert.equal(publicDiary.status, 200, JSON.stringify(publicDiary.body));
  assert.equal(publicDiary.body.ok, true);
  assert.equal(publicDiary.body.name, athleteA.name);
  assert.deepEqual(Object.keys(publicDiary.body.sections), ['diario']);
  assert.ok(publicDiary.body.sections.diario.entries.some(function (entry) { return entry.name === 'Pasto condiviso QA'; }));
  const diaryText = JSON.stringify(publicDiary.body);
  ['"peso"', '"costanza"', '69.5', 'sleepHours', 'restingHr', '"hrv"', 'soreness', 'tokenHash'].forEach(function (needle) {
    assert.equal(diaryText.includes(needle), false, 'il link del diario non espone ' + needle);
  });

  /* Una scrittura sul link non cambia niente: la rotta è di sola lettura. */
  const beforeWrite = JSON.stringify(publicDiary.body);
  assert.equal((await request('POST', '/api/progress-share/' + encodeURIComponent(diaryToken), '', { categories: ['peso'] })).status, 405);
  const againDiary = await request('GET', '/api/progress-share/' + encodeURIComponent(diaryToken), '');
  assert.equal(JSON.stringify(againDiary.body), beforeWrite, 'nulla è cambiato dopo la scrittura rifiutata');

  /* Link con tutte le categorie: peso col consenso, costanza in conteggi. */
  const fullShare = await request('POST', '/api/progress-shares', tokenA, { categories: ['peso', 'diario', 'costanza'], days: 1 });
  assert.equal(fullShare.status, 200, JSON.stringify(fullShare.body));
  const fullToken = fullShare.body.token;
  const fullId = fullShare.body.share.id;
  const publicFull = await request('GET', '/api/progress-share/' + encodeURIComponent(fullToken), '');
  assert.equal(publicFull.status, 200);
  assert.deepEqual(Object.keys(publicFull.body.sections).sort(), ['costanza', 'diario', 'peso']);
  assert.equal(publicFull.body.sections.peso.available, true);
  assert.equal(publicFull.body.sections.peso.latest.weight, 69.5);
  assert.ok(publicFull.body.sections.costanza.last30.diaryDays >= 1);
  assert.ok(publicFull.body.sections.costanza.last30.hydrationDays >= 1);
  assert.ok(publicFull.body.sections.costanza.last30.checkinDays >= 1);
  const fullText = JSON.stringify(publicFull.body);
  ['sleepHours', 'restingHr', '"hrv"', 'soreness', 'restingHr'].forEach(function (key) {
    assert.equal(fullText.includes(key), false, 'nessun valore di salute non scelto: ' + key);
  });

  /* Token inventato e atleta di un altro: 404; solo il proprietario revoca. */
  assert.equal((await request('GET', '/api/progress-share/ps_inventato', '')).status, 404);
  assert.equal((await request('DELETE', '/api/progress-shares', coach, { id: diaryId })).status, 403);
  assert.equal((await request('DELETE', '/api/progress-shares', tokenB, { id: diaryId })).status, 404, 'l’altra atleta non revoca la condivisione di Anna');
  assert.equal((await request('GET', '/api/progress-share/' + encodeURIComponent(diaryToken), '')).status, 200);

  /* Revoca immediata: il link smette subito di valere. */
  const revoked = await request('DELETE', '/api/progress-shares', tokenA, { id: diaryId });
  assert.equal(revoked.status, 200, JSON.stringify(revoked.body));
  assert.equal(revoked.body.share.status, 'revoked');
  assert.equal(revoked.body.share.statusLabel, 'revocato');
  assert.equal((await request('GET', '/api/progress-share/' + encodeURIComponent(diaryToken), '')).status, 404, 'il link revocato non vale più');
  const afterRevoke = await request('GET', '/api/progress-shares', tokenA);
  assert.equal(afterRevoke.body.shares.find(function (row) { return row.id === diaryId; }).status, 'revoked');

  /* Lo stato dell'atleta porta solo le proprie condivisioni, senza impronta. */
  const stateA = await request('GET', '/api/state', tokenA);
  assert.ok(Array.isArray(stateA.body.progressShares));
  assert.equal(stateA.body.progressShares.some(function (row) { return row.id === fullId; }), true);
  assert.equal(JSON.stringify(stateA.body.progressShares).includes('tokenHash'), false);
  const stateB = await request('GET', '/api/state', tokenB);
  assert.deepEqual(stateB.body.progressShares, [], 'un altro atleta non vede le condivisioni di Anna');

  /* Revoca del consenso: il peso sparisce dal link, il resto resta. */
  assert.equal((await request('POST', '/api/me/health-consent', tokenA, { accept: false })).status, 200);
  const afterConsent = await request('GET', '/api/progress-share/' + encodeURIComponent(fullToken), '');
  assert.equal(afterConsent.status, 200);
  assert.equal(afterConsent.body.sections.peso.available, false);
  assert.equal(JSON.stringify(afterConsent.body).includes('69.5'), false, 'senza consenso il peso non esce');
  assert.ok(afterConsent.body.sections.costanza.last30.diaryDays >= 1, 'il diario resta visibile');

  /* Il diario dell'atleta non è cambiato da tutte queste letture. */
  const foodLog = await request('GET', '/api/food-log', tokenA);
  assert.equal(foodLog.status, 200);
  assert.equal((foodLog.body.logs || []).filter(function (row) { return row.foodName === 'Pasto condiviso QA'; }).length, 1);
});

test('statico: pagina pubblica, modulo, rotte, stili e documenti collegati', function () {
  const server = read('server.js');
  const html = read('index.html');
  const sw = read('sw.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  const extras = read('extras.js');
  const app = read('app.js');
  const page = read('progress.html');
  const pageScript = read('progress-share-page.js');
  const publicRoutesFile = read('routes/public.js');

  assert.ok(html.indexOf('progress-share.js?v=') > 0 && html.indexOf('progress-share.js?v=') < html.indexOf('app.js?v='), 'progress-share.js si carica prima di app.js');
  assert.match(page, /<script defer src="progress-share\.js\?v=/);
  assert.match(page, /<script defer src="progress-share-page\.js\?v=/);
  assert.match(page, /id="shareRoot"/);
  assert.doesNotMatch(page, /<style\b/i, 'la pagina pubblica non ha stili in linea');
  assert.doesNotMatch(page, /\son(?:click|submit|load)=/i, 'la pagina pubblica non usa gestori in linea');
  assert.match(pageScript, /\/api\/progress-share\//);
  assert.match(pageScript, /sola lettura/i);

  assert.match(server, /require\('\.\/progress-share\.js'\)/);
  assert.match(server, /function progressSharesFor\(athleteId\)/);
  assert.match(server, /function pruneProgressShares\(\)/);
  assert.match(server, /function ensureProgressShares\(\)/);
  assert.match(server, /progressShares: progressSharesFor\(a\.id\)/);
  assert.match(server, /pathname === '\/api\/progress-shares' && req\.method === 'GET'/);
  assert.match(server, /pathname === '\/api\/progress-shares' && req\.method === 'POST'/);
  assert.match(server, /pathname === '\/api\/progress-shares' && req\.method === 'DELETE'/);
  assert.match(server, /'\/progress\.html': \['progress\.html', 'text\/html; charset=utf-8'\]/);
  assert.match(server, /'\/progress-share\.js': \['progress-share\.js'/);
  assert.match(server, /'\/progress-share-page\.js': \['progress-share-page\.js'/);
  assert.match(server, /'\/api\/progress-share\/'/);
  assert.match(server, /progressShares: \[\]/);
  assert.match(server, /'progress-share\.create'/);
  assert.match(server, /progress-share\.revoke/);
  assert.match(publicRoutesFile, /path\.indexOf\('\/api\/progress-share\/'\) === 0/);
  assert.match(publicRoutesFile, /method !== 'GET'/);
  assert.match(read('migrations.js'), /state\.progressShares = \[\]/);
  assert.match(read('privacy.js'), /progressShares: \(Array\.isArray\(state\.progressShares\)/);
  assert.match(read('privacy.js'), /state\.progressShares = state\.progressShares\.filter/);

  assert.match(sw, /'\/progress-share\.js'/);
  assert.match(sw, /'\/progress-share-page\.js'/);
  assert.match(sw, /'\/progress\.html'/);
  assert.match(docker, /progress-share\.js progress-share-page\.js progress\.html/);
  assert.ok(pkg.scripts.check.includes('progress-share.js'));
  assert.ok(pkg.scripts.check.includes('progress-share-page.js'));

  assert.match(extras, /function progressShareCard\(a\)/);
  assert.match(extras, /progressShareCard\(a\) \+/);
  assert.match(extras, /data-x-progress-share="create"/);
  assert.match(extras, /data-x-progress-share="revoke"/);
  assert.match(extras, /data-x-progress-share="copy"/);
  assert.match(extras, /data-x-share-cat="/);
  assert.match(extras, /function createProgressShare\(/);
  assert.match(extras, /function revokeProgressShare\(/);
  assert.match(extras, /api\('POST', '\/api\/progress-shares'/);
  assert.match(extras, /api\('DELETE', '\/api\/progress-shares'/);
  assert.match(app, /if \(!Array\.isArray\(S\.progressShares\)\) S\.progressShares = \[\];/);
  assert.match(app, /if \(Array\.isArray\(st\.progressShares\)\) S\.progressShares = st\.progressShares;/);

  assert.match(read('README.md'), /condivisione in sola lettura|progressi condivisi/i);
  assert.match(read('PRIVACY.md'), /condivisione in sola lettura|progressi condivisi/i);
  assert.match(read('Docs/API.md'), /\/api\/progress-shares/);
  assert.match(read('Docs/GUIDA-COACH.md'), /Progressi condivisi|progressi condivisi/i);
  assert.match(read('Docs/ADMIN.md'), /condivisione in sola lettura|progressi condivisi/i);
  assert.match(read('audit/MATRIX.md'), /\/api\/progress-shares/);
  assert.match(read('audit/MATRIX.md'), /\/api\/progress-share\/\*/);
  const version = pkg.version;
  const escVersion = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + escVersion));
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(escVersion));
  assert.match(read('audit/STATE.md'), new RegExp(escVersion));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(escVersion));
  assert.match(read('WORKLOG.md'), new RegExp(escVersion));
});
