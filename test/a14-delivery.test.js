'use strict';
/* A14 — consegna: un'installazione da zero seguendo solo Docs/CONSEGNA.md
   (archivio a file locale come equivalente dell'archivio vuoto, nessun
   servizio esterno reale), più i controlli del pacchetto e dell'impronta. */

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
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('A14: CONSEGNA cita solo rotte che esistono nel server', () => {
  const doc = read('Docs/CONSEGNA.md');
  const server = read('server.js');
  const paths = [...doc.matchAll(/`(POST|GET) (\/api\/[^`?\s]+)/g)].map((m) => m[2]);
  assert.ok(paths.length >= 1, 'nessuna rotta citata');
  for (const pathname of paths) {
    assert.ok(server.includes("'" + pathname + "'"), pathname + ' non esiste in server.js');
  }
  assert.doesNotMatch(doc, /\/api\/admin\/reset/, 'la rotta demo non è sotto /api/admin/');
});

test('A14: installazione da zero — admin, staff dal pannello, invito, reset demo', { timeout: 60000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-a14-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  const adminPass = crypto.randomBytes(9).toString('hex');
  // Niente COACH_PASSWORD: la consegna dice che gli account staff li crea
  // l'amministratore dal pannello Staff.
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', ADMIN_PASSWORD: adminPass,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  for (let i = 0; i < 300; i += 1) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(400) })).ok) break; } catch (_) { /* attesa */ }
    if (child.exitCode !== null) throw new Error('server terminato durante l\'avvio');
    await new Promise((r) => setTimeout(r, 100));
  }
  async function req(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  }

  const adminLogin = await req('POST', '/api/login', '', { user: 'admin', pass: adminPass });
  assert.equal(adminLogin.status, 200, 'primo accesso amministratore');
  assert.equal(adminLogin.body.role, 'admin');
  const admin = adminLogin.body.token;

  const created = await req('POST', '/api/admin/staff', admin, { name: 'QA Coach', user: 'qa.coach.a14', role: 'coach' });
  assert.equal(created.status, 200, 'creazione staff dal pannello');
  assert.equal(created.body.staff.user, 'qa.coach.a14');
  assert.equal(typeof created.body.password, 'string', 'la password iniziale si mostra una volta sola');
  assert.ok(created.body.password.length >= 12);

  const coachLogin = await req('POST', '/api/login', '', { user: 'qa.coach.a14', pass: created.body.password });
  assert.equal(coachLogin.status, 200, 'il coach creato entra');
  assert.equal(coachLogin.body.role, 'coach');
  const coach = coachLogin.body.token;

  const invite = await req('POST', '/api/invites', coach, { name: 'QA Atleta A14', channels: [] });
  assert.equal(invite.status, 200, 'invito senza canali esterni');
  assert.ok(invite.body.url, 'il link di invito esiste');
  assert.equal(invite.body.athleteName, 'QA Atleta A14');

  const beforeReset = await req('GET', '/api/state', coach);
  assert.equal(beforeReset.status, 200);
  const demoAthletes = beforeReset.body.athletes.length;
  assert.ok(demoAthletes >= 20, 'dati dimostrativi presenti: ' + demoAthletes);

  const reset = await req('POST', '/api/reset', admin, { confirm: 'RESET' });
  assert.equal(reset.status, 200, 'ripristino dei dati dimostrativi con la rotta vera');
  const afterReset = await req('GET', '/api/state', coach);
  assert.equal(afterReset.status, 200);
  assert.equal(afterReset.body.athletes.length, 20, 'il reset rimette i 20 atleti dimostrativi');
  assert.ok(!afterReset.body.athletes.some((a) => a.name === 'QA Atleta A14'), 'l’atleta di prova non resta dopo il reset');
});

test('A14: il pacchetto è completo e l’impronta si rigenera', () => {
  const P = require('../scripts/package.js');
  const result = P.check();
  assert.equal(result.ok, true, result.checks.filter((c) => !c.ok).map((c) => c.detail).join('; '));
  assert.match(P.manifest(result), /completo/);
  const prov = read('scripts/provenance.js');
  assert.match(prov, /writeFileSync\(OUT/, 'provenance.js scrive PROVENANCE.txt');
  assert.match(prov, /const OUT = path\.join\(root, 'PROVENANCE\.txt'\)/, 'il percorso dell’impronta è la radice del repository');
  assert.match(prov, /createHash\('sha256'\)/, 'l’impronta è uno SHA-256 per file');
});
