'use strict';
/* Esporta l'elenco atleti in CSV: lo chiedono il coach e l'amministrazione
   dall'elenco Atleti. Una riga per atleta con utente, nome, gruppo, peso,
   ultimo check-in e aderenza degli ultimi sette giorni; niente note né dati di
   salute, nessuna modifica all'archivio, e senza atleti si dice che non c'è
   niente da esportare. */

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
const access = require('../access.js');

const root = path.join(__dirname, '..');

function fixture() {
  return {
    groups: [
      { name: 'Gruppo A', ids: ['a1', 'a2'] },
      { name: 'Gruppo B', ids: ['a1'] }
    ],
    auth: {
      a1: { user: 'anna.rossi' },
      a2: { user: 'bruno.neri' },
      a3: { user: 'carla.bianchi' }
    },
    athletes: [
      { id: 'a1', name: 'Anna, "Rossi"', weight: 68.4, visits: [{ type: 'Controllo', nextDue: '2026-12-20' }],
        log: [
          { date: '2026-12-03', author: 'coach', weight: 67.9, note: 'nota privata' },
          { date: '2026-12-02', author: 'atleta', adherence: 'high', restingHr: 55 },
          { date: '2026-12-01', author: 'atleta', adherence: 'medium' },
          { date: '2026-11-20', author: 'atleta', adherence: 'low' },
          { date: '2026-12-02', author: 'upload', adherence: 'high' }
        ] },
      { id: 'a2', name: 'Bruno Neri', weight: null, log: [] },
      { id: 'a3', name: '=Carla', weight: 60, log: [{ date: '2026-11-01', adherence: 'low' }] }
    ]
  };
}

test('CSV elenco atleti: una riga per atleta con i sei campi, niente note né dati di salute', function () {
  const state = fixture();
  const before = JSON.stringify(state);
  const out = access.athletesCsv(state, { today: '2026-12-03' });
  assert.equal(out.count, 3);
  assert.equal(JSON.stringify(state), before, 'l’esportazione non cambia l’archivio');
  const lines = out.csv.trimEnd().split('\n');
  assert.equal(lines.length, 4, 'intestazione e una riga per atleta');
  assert.equal(lines[0], 'utente,nome,gruppo,peso,ultimo_checkin,aderenza_7gg');
  assert.equal(lines[1], '"anna.rossi","Anna, ""Rossi""","Gruppo A; Gruppo B","68.4","2026-12-02","83%"');
  assert.equal(lines[2], '"bruno.neri","Bruno Neri","Gruppo A","","",""');
  assert.equal(lines[3], '"carla.bianchi","\'=Carla","","60","2026-11-01",""', 'formula protetta e niente aderenza vecchia');
  assert.ok(!out.csv.includes('nota privata'), 'le note non escono');
  assert.ok(!out.csv.includes('restingHr') && !out.csv.includes('55'), 'i dati di salute non escono');
  assert.ok(!out.csv.includes('Controllo'), 'le visite non escono');
  assert.ok(!out.csv.includes('upload') && !out.csv.includes('2026-12-03'), 'il check-in del coach e le attività non sono check-in dell’atleta');
  assert.deepEqual(access.athletesCsv({ athletes: [] }, { today: '2026-12-03' }), { count: 0, csv: '' });
});

test('l’elenco atleti in CSV si trova nell’elenco Atleti del coach e dell’amministrazione', function () {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /data-act="exportAthletes">Esporta CSV</, 'manca il pulsante Esporta CSV');
  assert.match(app, /ROLE === 'coach' \|\| ROLE === 'admin'/, 'il pulsante deve essere del coach e dell’amministrazione');
  assert.match(app, /function exportAthletesCsv\(/, 'manca l’azione del pulsante');
  assert.match(app, /'\/api\/athletes-export'/, 'il pulsante non usa la rotta di esportazione');
  assert.match(app, /Non c’è niente da esportare: nessun atleta/, 'senza atleti non lo dice');
  assert.match(app, /link\.download = 'fuel-coach-atleti\.csv'/, 'manca il nome del file');
});

test('HTTP: il CSV esce solo per coach e amministrazione, è completo e non tocca l’archivio', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-roster-'));
  const password = crypto.randomBytes(18).toString('hex');
  const port = portPick();
  let child;
  t.after(async function () {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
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
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* attesa */ }
    if (i === 299) assert.fail('server non pronto');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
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
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const r = await request('POST', '/api/login', '', { user: user, pass: pass || password });
    assert.equal(r.status, 200, 'login ' + user);
    return r.body.token;
  }
  const admin = await login('admin');
  const coach = await login('coach');
  const state = await request('GET', '/api/state', coach);
  assert.equal(state.status, 200);
  const athlete = state.body.athletes[0];
  const code = await request('POST', '/api/code', coach, { id: athlete.id, code: password });
  assert.equal(code.status, 200);
  const athleteToken = await login(state.body.auth[athlete.id].user);
  const before = JSON.stringify(state.body.athletes);

  const unauth = await request('GET', '/api/athletes-export', '');
  assert.equal(unauth.status, 401);
  const byAthlete = await request('GET', '/api/athletes-export', athleteToken);
  assert.equal(byAthlete.status, 403);

  for (const token of [admin, coach]) {
    const response = await fetch(base + '/api/athletes-export', { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /^text\/csv\b/);
    assert.match(response.headers.get('content-disposition'), /attachment; filename="fuel-coach-atleti\.csv"/);
    const csv = await response.text();
    const lines = csv.trimEnd().split('\n');
    assert.equal(lines[0], 'utente,nome,gruppo,peso,ultimo_checkin,aderenza_7gg');
    assert.equal(lines.length - 1, state.body.athletes.length, 'una riga per atleta visibile');
    assert.ok(csv.includes('"' + state.body.auth[athlete.id].user + '"'), 'c’è il nome utente');
    assert.ok(csv.includes('"' + athlete.name + '"'), 'c’è il nome');
  }
  const after = await request('GET', '/api/state', coach);
  assert.equal(JSON.stringify(after.body.athletes), before, 'l’esportazione non cambia l’archivio');
});
