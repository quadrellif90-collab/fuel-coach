'use strict';
/* A13 — prestazioni e scala: misure dichiarate su server temporaneo.
   Soglie scritte: avviso archivio a 8 MB, stop a 20 MB (già in Panoramica);
   ETag/304 dimezza il polling; i tetti di diario/notifiche sono nel codice. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

let dir;
let child;
let base;
const password = crypto.randomBytes(18).toString('hex');

async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill();
    await once(child, 'exit');
  }
}

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-a13-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 300; i += 1) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(400) })).ok) return; } catch (_) { /* attesa */ }
    if (child.exitCode !== null) throw new Error('server terminato');
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server non pronto');
});

test.after(async () => {
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function req(method, url, token, body) {
  const response = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
      ...(token ? { Authorization: 'Bearer ' + token } : {})
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, headers: response.headers, body: await response.json().catch(() => ({})) };
}

async function login(user) {
  const r = await req('POST', '/api/login', '', { user, pass: password });
  assert.equal(r.status, 200, 'login ' + user);
  return r.body.token;
}

test('A13: a 200 atleti /api/state resta sotto la soglia di avviso e il 304 non rimanda il corpo', async () => {
  const coach = await login('coach');
  const admin = await login('admin');

  const seed = await req('GET', '/api/state', coach);
  assert.equal(seed.status, 200);
  const seedBytes = JSON.stringify(seed.body).length;

  // 200 atleti: clona il primo atleta del seed con id e nome propri.
  const many = JSON.parse(JSON.stringify(seed.body));
  const tpl = many.athletes[0];
  many.athletes = [];
  for (let i = 0; i < 200; i += 1) {
    const copy = JSON.parse(JSON.stringify(tpl));
    copy.id = 'a_bulk_' + i;
    copy.name = 'Bulk ' + i;
    many.athletes.push(copy);
  }
  const put = await req('PUT', '/api/state', coach, many);
  assert.equal(put.status, 200, 'PUT con 200 atleti');

  const started = Date.now();
  const big = await req('GET', '/api/state', coach);
  const elapsed = Date.now() - started;
  assert.equal(big.status, 200);
  assert.equal(big.body.athletes.length, 200);
  const bigBytes = JSON.stringify(big.body).length;
  assert.ok(bigBytes > seedBytes, '200 atleti pesano più del seed: ' + seedBytes + ' -> ' + bigBytes);
  assert.ok(bigBytes < 8 * 1024 * 1024, '200 atleti sotto la soglia di avviso 8 MB: ' + bigBytes);
  assert.ok(elapsed < 5000, 'lettura entro 5 s: ' + elapsed + ' ms');

  const overview = await req('GET', '/api/admin/overview', admin);
  assert.equal(overview.status, 200);
  assert.equal(overview.body.archiveSizeWarn.warnMb, 8, 'soglia di avviso scritta: 8 MB');
  assert.equal(overview.body.archiveSizeWarn.stopMb, 20, 'soglia di stop scritta: 20 MB');
  assert.ok(Math.abs(overview.body.archiveSizeWarn.bytes - bigBytes) / bigBytes < 0.05,
    'la dimensione dichiarata coincide con il corpo /api/state');

  const etag = big.headers.get('etag');
  assert.ok(etag, 'etag presente');
  const cached = await fetch(base + '/api/state', {
    headers: { Authorization: 'Bearer ' + coach, 'If-None-Match': etag }
  });
  assert.equal(cached.status, 304, 'polling invariato: 304 senza corpo');
  assert.equal(await cached.text(), '');
});

test('A13: i tetti di crescita sono nel codice (diario, acqua, notifiche, audit, coda)', () => {
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const ingest = fs.readFileSync(path.join(root, 'ingest.js'), 'utf8');
  assert.match(ingest, /MAX_ENTRIES = 2000/, 'diario ingest: tetto 2000');
  assert.match(ingest, /MAX_WATER = 800/, 'acqua ingest: tetto 800');
  assert.match(server, /foodLog\.length > 1500/, 'diario da app: tetto 1500');
  assert.match(server, /hydration\.length > 600/, 'acqua da app: tetto 600');
  assert.match(server, /notifications\.length > 500/, 'notifiche: tetto 500');
  assert.match(server, /comms\.queue\.length > 2000/, 'coda comunicazioni: tetto 2000');
  const access = fs.readFileSync(path.join(root, 'access.js'), 'utf8');
  assert.match(access, /AUDIT_CAP = 500/, 'registro: tetto 500');
});

test('A13: il salvataggio per differenza manda una voce, non l’intero archivio', () => {
  const patch = fs.readFileSync(path.join(root, 'statepatch.js'), 'utf8');
  const data = fs.readFileSync(path.join(root, 'data.js'), 'utf8');
  assert.match(patch, /upsert/, 'il client manda upsert/remove');
  assert.doesNotMatch(data, /fetch\(/, 'data.js non deve riscaricare l’archivio a ogni salvataggio');
});
