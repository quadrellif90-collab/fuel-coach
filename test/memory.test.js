'use strict';

/* La memoria dell'istanza: numero in MB in /opsz e nel pannello Sistema, con
   una soglia dichiarata e l'avviso quando la supera. La prova con 200 atleti
   legge /api/state molte volte e controlla che fra inizio e fine la memoria non
   cresca oltre il 5%: una crescita oltre quella soglia è un difetto del server,
   non del telefono. */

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
const readiness = require('../readiness.js');
const S = require('../status.js');

const root = path.join(__dirname, '..');

test('memoryInfo: RSS e heap in MB, soglia dichiarata e avviso quando la supera', function () {
  const mb = 1048576;
  const under = readiness.memoryInfo({ rss: 80 * mb, heapUsed: 24 * mb });
  assert.equal(under.rssMb, 80);
  assert.equal(under.heapUsedMb, 24);
  assert.equal(under.thresholdMb, readiness.MEMORY_THRESHOLD_MB);
  assert.ok(under.thresholdMb > 0, 'la soglia deve essere dichiarata');
  assert.equal(under.over, false);
  assert.equal(under.warning, '');

  const overRss = readiness.memoryInfo({ rss: (under.thresholdMb + 40) * mb, heapUsed: 30 * mb });
  assert.equal(overRss.over, true);
  assert.match(overRss.warning, /oltre la soglia dichiarata/);
  assert.match(overRss.warning, new RegExp(String(under.thresholdMb) + ' MB'));

  const overHeap = readiness.memoryInfo({ rss: 120 * mb, heapUsed: (under.thresholdMb + 10) * mb });
  assert.equal(overHeap.over, true, 'anche l’heap usato oltre soglia fa scattare l’avviso');

  const row = S.build({ version: 'x', quotas: {}, memory: overRss }, { now: Date.now() })
    .rows.filter(function (item) { return item.key === 'memoria'; })[0];
  assert.equal(row.state, 'attenzione');
  assert.match(row.value, /RSS/);
  assert.match(row.value, /heap/);
  assert.match(row.hint, /oltre la soglia dichiarata/);
});

test('200 atleti e molti giri di /api/state: la memoria non cresce oltre il 5%', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-memory-'));
  const port = portPick();
  const password = crypto.randomBytes(18).toString('hex');
  let child;
  t.after(async function () {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  /* Il server di prova parte senza JIT e con --expose-gc: il codice compilato
     al volo e i rifiuti delle risposte non sono memoria trattenuta dal
     servizio, e la misura deve dire proprio se il server cresce. */
  child = spawn(process.execPath, ['--jitless', '--expose-gc', '--require', path.join(__dirname, 'gc-hook.js'), 'server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  });
  async function collect() {
    const done = once(child, 'message');
    child.send({ type: 'gc' });
    const [reply] = await done;
    assert.equal(reply && reply.collected, true, 'la raccolta dei rifiuti deve essere disponibile');
  }
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) { ready = true; break; } } catch (_) { /* attesa */ }
    if (child.exitCode !== null) break;
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  assert.ok(ready, 'server non pronto');

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, headers: response.headers, body: parsed };
  }
  async function login(user) {
    const r = await request('POST', '/api/login', '', { user: user, pass: password });
    assert.equal(r.status, 200, 'login ' + user);
    return r.body.token;
  }
  const coach = await login('coach');
  const admin = await login('admin');
  /* Molti giri di lettura in pochi secondi: il tetto API si alza per la prova
     (resta dentro i limiti ammessi dal pannello). */
  const limits = await request('POST', '/api/admin/settings', admin, { rateLimitMax: 2000 });
  assert.equal(limits.status, 200, 'tetto API alzato per la prova');

  /* 200 atleti: clona il primo atleta del seed con id e nome propri. */
  const seed = await request('GET', '/api/state', coach);
  assert.equal(seed.status, 200);
  const many = JSON.parse(JSON.stringify(seed.body));
  const template = many.athletes[0];
  many.athletes = [];
  for (let i = 0; i < 200; i += 1) {
    const copy = JSON.parse(JSON.stringify(template));
    copy.id = 'a_mem_' + i;
    copy.name = 'Memoria ' + i;
    many.athletes.push(copy);
  }
  const put = await request('PUT', '/api/state', coach, many);
  assert.equal(put.status, 200, 'PUT con 200 atleti');
  assert.equal(put.body.athletes.length, 200, 'l’archivio ha i 200 atleti');

  /* Giri di riscaldamento: il primo giro alloca heap e buffer, e i primi giri
     fanno compilare al motore i percorsi caldi. Sono costi una volta sola, non
     crescita del servizio: la misura parte quando il ritmo è quello vero. */
  const WARM_ROUNDS = 60;
  for (let i = 0; i < WARM_ROUNDS; i += 1) {
    const warm = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coach } });
    assert.equal(warm.status, 200);
    await warm.text();
  }

  const system = await request('GET', '/api/admin/system', admin);
  assert.equal(system.status, 200);
  const memoryRow = system.body.rows.filter(function (row) { return row.key === 'memoria'; })[0];
  assert.ok(memoryRow, 'il pannello Sistema deve avere la riga della memoria');
  assert.match(memoryRow.value, /RSS \d+(?:\.\d+)? MB · heap \d+(?:\.\d+)? MB/);
  assert.match(memoryRow.hint, /256 MB/);
  assert.equal(system.body.memory.thresholdMb, readiness.MEMORY_THRESHOLD_MB);

  await collect();
  const before = (await request('GET', '/opsz', '')).body.memory;
  assert.ok(before && Number.isFinite(before.rssMb) && Number.isFinite(before.heapUsedMb), '/opsz mostra la memoria');
  assert.ok(before.rssMb >= before.heapUsedMb, 'RSS e heap sono misure distinte');
  assert.equal(before.thresholdMb, readiness.MEMORY_THRESHOLD_MB);
  assert.equal(before.over, false);
  assert.equal(before.warning, '');

  const READ_ROUNDS = 100;
  let lastBody = '';
  for (let i = 0; i < READ_ROUNDS; i += 1) {
    const response = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coach } });
    assert.equal(response.status, 200);
    lastBody = await response.text();
    /* La raccolta periodica misura la memoria viva: i rifiuti delle risposte
       appena inviate non sono una crescita del servizio. */
    if ((i + 1) % 5 === 0) await collect();
  }
  assert.equal(JSON.parse(lastBody).athletes.length, 200, 'ogni lettura restituisce i 200 atleti');
  await collect();
  const after = (await request('GET', '/opsz', '')).body.memory;
  assert.ok(after && Number.isFinite(after.heapUsedMb), '/opsz risponde ancora con la memoria');
  const growth = function (start, end) { return start > 0 ? (end - start) / start : 0; };
  assert.ok(growth(before.heapUsedMb, after.heapUsedMb) <= 0.05,
    'heap usato cresciuto oltre il 5%: ' + before.heapUsedMb + ' -> ' + after.heapUsedMb + ' MB');
  assert.ok(growth(before.rssMb, after.rssMb) <= 0.05,
    'RSS cresciuto oltre il 5%: ' + before.rssMb + ' -> ' + after.rssMb + ' MB');
});
