'use strict';
/* L'archivio viene riletto ogni due minuti: senza risposta condizionale ogni
   scheda scarica l'intero documento anche se non è cambiato. La prova è HTTP,
   con un server vero e un archivio temporaneo. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('HTTP: /api/state risponde 304 quando l’archivio non è cambiato', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-etag-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1'); await once(socket, 'listening');
  const port = socket.address().port; await new Promise((resolve) => socket.close(resolve));
  const pass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port), DATA_DIR: dir,
    COACH_PASSWORD: pass, ADMIN_PASSWORD: pass,
    SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;
  t.after(async () => {
    if (child && child.exitCode == null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) break; } catch (_) { /* startup */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const login = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
    body: JSON.stringify({ user: 'coach', pass })
  });
  const token = (await login.json()).token;
  assert.ok(token, 'login coach non riuscito');
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', Authorization: 'Bearer ' + token };

  const first = await fetch(base + '/api/state', { headers });
  assert.equal(first.status, 200);
  const etag = first.headers.get('etag');
  assert.match(etag || '', /^"[0-9a-f]{64}"$/, 'l’etag è un hash del corpo');
  const body = await first.json();
  assert.ok(body.athletes.length > 0, 'l’archivio contiene atleti');

  const unchanged = await fetch(base + '/api/state', { headers: { ...headers, 'If-None-Match': etag } });
  assert.equal(unchanged.status, 304, 'una copia identica non deve rimandare l’archivio');
  assert.equal(await unchanged.text(), '', 'il 304 non ha corpo');
  assert.equal(unchanged.headers.get('etag'), etag);

  /* Una PUT che cambia l'archivio deve invalidare l'etag: altrimenti il client
     resterebbe con una copia vecchia e nessun avviso. */
  const athlete = body.athletes[0];
  athlete.weight = 71.5;
  const saved = await fetch(base + '/api/state', { method: 'PUT', headers, body: JSON.stringify(body) });
  assert.equal(saved.status, 200);
  const changed = await fetch(base + '/api/state', { headers });
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get('etag'), etag, 'una modifica deve cambiare l’etag');

  /* Due ruoli diversi non possono condividere lo stesso etag: il corpo
     dell'atleta è sottoinsieme e non deve coincidere con quello del coach. */
  const local = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
  const entry = local.auth[athlete.id];
  const code = crypto.randomBytes(18).toString('hex');
  await fetch(base + '/api/code', { method: 'POST', headers, body: JSON.stringify({ id: athlete.id, code }) });
  const athleteLogin = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
    body: JSON.stringify({ user: entry.user, pass: code })
  });
  const athleteToken = (await athleteLogin.json()).token;
  const asAthlete = await fetch(base + '/api/state', {
    headers: { ...headers, Authorization: 'Bearer ' + athleteToken }
  });
  assert.equal(asAthlete.status, 200);
  assert.notEqual(asAthlete.headers.get('etag'), changed.headers.get('etag'), 'coach e atleta hanno corpi diversi');
  const replay = await fetch(base + '/api/state', {
    headers: { ...headers, Authorization: 'Bearer ' + athleteToken, 'If-None-Match': changed.headers.get('etag') }
  });
  assert.equal(replay.status, 200, 'l’etag del coach non vale per l’atleta');
});
