'use strict';
/* La dimensione che conta è quella del corpo che viaggia al browser, non del
   file su disco. La Panoramica la mostra con una soglia dichiarata, così la
   crescita si vede prima che il salvataggio diventi lento. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

test('HTTP: la panoramica dichiara la dimensione dell’archivio e le soglie', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-size-'));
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
    body: JSON.stringify({ user: 'admin', pass })
  });
  const token = (await login.json()).token;
  assert.ok(token, 'login admin non riuscito');

  const overview = await fetch(base + '/api/admin/overview', {
    headers: { Authorization: 'Bearer ' + token }
  });
  assert.equal(overview.status, 200);
  const body = await overview.json();
  assert.ok(body.archiveSizeWarn, 'manca archiveSizeWarn nella panoramica');
  assert.ok(Number.isFinite(body.archiveSizeWarn.bytes) && body.archiveSizeWarn.bytes > 0,
    'la dimensione è del corpo vero, non zero');
  assert.ok(body.archiveSizeWarn.warnMb > 0 && body.archiveSizeWarn.stopMb > body.archiveSizeWarn.warnMb,
    'le soglie sono dichiarate e ordinate');
  /* La dimensione dichiarata deve corrispondere a quella che /api/state manda
     davvero al coach: è quella che viaggia a ogni polling. */
  const coachLogin = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
    body: JSON.stringify({ user: 'coach', pass })
  });
  const coachToken = (await coachLogin.json()).token;
  const stateResponse = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coachToken } });
  const stateBytes = Number(stateResponse.headers.get('content-length'));
  assert.ok(stateBytes > 0);
  assert.ok(Math.abs(stateBytes - body.archiveSizeWarn.bytes) / stateBytes < 0.05,
    'la dimensione dichiarata è quella che viaggia al coach (±5%)');

  /* Il coach non può leggere la panoramica: la dimensione resta dell'amministratore. */
  const coachOverview = await fetch(base + '/api/admin/overview', {
    headers: { Authorization: 'Bearer ' + coachToken }
  });
  assert.equal(coachOverview.status, 403, 'la panoramica è riservata all’amministratore');
});
