'use strict';

/* Esporta in CSV lo storico dei pesi: nella scheda Salute il pulsante
   «Esporta pesi CSV» scarica i check-in del periodo scelto (data, peso,
   sonno, energia e frequenza a riposo), una riga per check-in. Il file si
   compone solo dai check-in dell’atleta e non cambia l’archivio; senza
   check-in nel periodo dice che non c’è niente da esportare. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const health = require('../health.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const HEADER = 'data,peso,sonno,energia,fc_a_riposo';

test('il CSV dei pesi ha le colonne giuste, una riga per check-in e prende solo il periodo', function () {
  assert.deepEqual(health.CHECKIN_CSV_HEADERS, ['data', 'peso', 'sonno', 'energia', 'fc_a_riposo']);
  const log = [
    { id: 'l1', date: '2026-11-30', weight: 71.4, sleepHours: 7.5, energy: 4, restingHr: 48, author: 'atleta' },
    { id: 'l2', date: '2026-12-02', weight: 70.8, sleepHours: 8, energy: 5, restingHr: 46, author: 'atleta', note: 'nota privata' },
    { id: 'l3', date: '2026-12-01', weight: 70.1, author: 'atleta' },
    { id: 'l4', date: '2026-12-03', weight: 70.5, sleepHours: 6.5, energy: 2, restingHr: 52, author: 'atleta' },
    { id: 'l5', date: '2027-01-01', weight: 69, sleepHours: 8, energy: 4, restingHr: 47, author: 'atleta' },
    { id: 'l6', date: '2026-12-02', author: 'upload', activity: { id: 'act1' } }
  ];
  const before = JSON.stringify(log);
  const out = health.exportCsv(log, { from: '2026-12-01', to: '2026-12-03' });
  assert.equal(out.from, '2026-12-01');
  assert.equal(out.to, '2026-12-03');
  assert.equal(out.count, 3, 'solo i check-in del periodo scelto; l’attività importata resta fuori');
  assert.equal(JSON.stringify(log), before, 'l’esportazione non cambia i check-in');
  const lines = out.csv.trim().split('\n');
  assert.equal(lines.length, 4, 'intestazione e una riga per check-in');
  assert.equal(lines[0], HEADER);
  assert.equal(lines[1], '"2026-12-01",70.1,,,', 'senza sonno, energia e FC le celle restano vuote');
  assert.equal(lines[2], '"2026-12-02",70.8,8,5,46', 'la riga del primo check-in del periodo');
  assert.equal(lines[3], '"2026-12-03",70.5,6.5,2,52', 'la riga dell’ultimo check-in del periodo');
  assert.equal(out.csv.includes('2026-11-30'), false, 'i check-in di un altro periodo restano fuori');
  assert.equal(out.csv.includes('2027-01-01'), false);
  assert.equal(out.csv.includes('nota privata'), false, 'le note non entrano nel file');
  assert.equal(out.csv.includes('act1'), false, 'l’attività importata non entra nel file');
  assert.equal(out.csv.endsWith('\n'), true, 'il file finisce con a capo');

  const withNote = health.exportCsv([{ id: 'ln', date: '2026-12-04', note: 'solo nota', author: 'atleta' }], { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(withNote.count, 1, 'anche un check-in senza misure resta una riga');
  assert.equal(withNote.csv.trim().split('\n')[1], '"2026-12-04",,,,', 'senza peso, sonno, energia e FC le celle restano vuote');
});

test('senza check-in nel periodo resta la sola intestazione e un periodo sbagliato si rifiuta', function () {
  const empty = health.exportCsv([{ id: 'x', date: '2026-11-01', weight: 70, author: 'atleta' }], { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(empty.count, 0, 'senza check-in nel periodo non c’è niente da esportare');
  assert.equal(empty.csv, HEADER + '\n', 'resta la sola intestazione');
  assert.ok(health.exportCsv([], { from: '2026-12-31', to: '2026-12-01' }).error, 'un periodo rovesciato si rifiuta');
  assert.ok(health.exportCsv([], { from: '2026-02-30', to: '2026-12-01' }).error, 'una data inesistente si rifiuta');
  assert.ok(health.exportCsv([], { from: '2026-12', to: '2026-12-01' }).error, 'una data senza giorno si rifiuta');
  assert.ok(health.exportCsv([], { to: '2026-12-01' }).error, 'senza data iniziale si rifiuta');
  assert.ok(health.exportCsv([], { from: '2026-12-01' }).error, 'senza data finale si rifiuta');
  assert.ok(health.exportCsv([], {}).error, 'senza periodo si rifiuta');
  assert.equal(health.exportCsv(null, { from: '2026-12-01', to: '2026-12-31' }).count, 0, 'senza check-in non si inventa niente');
  const noDate = health.exportCsv([{ weight: 70, author: 'atleta' }], { from: '2026-12-01', to: '2026-12-31' });
  assert.equal(noDate.count, 0, 'un check-in senza data non entra nel periodo');
  const impossible = health.exportCsv([{ date: '2026-02-30', weight: 70 }], { from: '2026-02-01', to: '2026-02-28' });
  assert.equal(impossible.count, 0, 'una data impossibile non entra nel periodo');
});

test('HTTP: l’atleta esporta solo i propri check-in del periodo e l’archivio non cambia', { timeout: 90000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-weights-export-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: directory,
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: coachPass,
      ADMIN_PASSWORD: adminPass,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (attempt === 299) throw new Error('server non pronto');
  }

  const post = (url, body, token) => fetch(base + url, {
    method: 'POST',
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: JSON.stringify(body || {})
  });
  const get = (url, token) => fetch(base + url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });

  const coach = (await (await post('/api/login', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const withAuth = (stateBody.athletes || []).filter((a) => stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user);
  assert.ok(withAuth.length >= 2, 'servono due atleti di esempio con accesso');
  const athlete = withAuth[0];
  const other = withAuth[1];

  async function loginAthlete(a) {
    const user = stateBody.auth[a.id].user;
    const invite = await (await post('/api/invites', { athleteId: a.id }, coach)).json();
    const token = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
    assert.ok(token, 'l’invito non porta il token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/invite/' + encodeURIComponent(token[1]), { password: pass })).status, 200);
    const session = (await (await post('/api/login', { user: user, pass: pass })).json()).token;
    assert.ok(session, 'login atleta non riuscito');
    return session;
  }
  const mine = await loginAthlete(athlete);
  const theirs = await loginAthlete(other);

  assert.equal((await post('/api/me/health-consent', { accept: true }, mine)).status, 200, 'consenso salute dell’atleta');
  assert.equal((await post('/api/me/health-consent', { accept: true }, theirs)).status, 200, 'consenso salute dell’altro atleta');

  async function addCheckin(session, body) {
    const response = await post('/api/checkin', body, session);
    assert.equal(response.status, 200, 'check-in: ' + JSON.stringify(await response.clone().json()).slice(0, 200));
    return response.json();
  }

  const made = await addCheckin(mine, { weight: 70.4, sleepHours: 7.5, energy: 4, restingHr: 48 });
  const day = String((made.log || []).slice(-1)[0] && (made.log || []).slice(-1)[0].date || '');
  assert.match(day, /^\d{4}-\d{2}-\d{2}$/, 'il check-in prende la data di oggi');
  await addCheckin(theirs, { weight: 81.7, sleepHours: 8, energy: 5, restingHr: 52 });

  assert.equal((await get('/api/weights-export?from=' + day + '&to=' + day)).status, 401, 'senza sessione non si esporta');
  assert.equal((await get('/api/weights-export?from=' + day + '&to=' + day, coach)).status, 403, 'la rotta è dell’atleta');

  const beforeState = await (await get('/api/state', coach)).json();
  const beforeAthletes = JSON.stringify(beforeState.athletes || []);

  const exported = await get('/api/weights-export?from=' + day + '&to=' + day, mine);
  assert.equal(exported.status, 200, 'l’esportazione risponde 200');
  assert.match(exported.headers.get('content-type') || '', /^text\/csv/, 'il file è testo CSV');
  assert.match(exported.headers.get('content-disposition') || '',
    new RegExp('attachment; filename="fuel-coach-pesi-' + day + '_' + day + '\\.csv"'), 'il file si scarica con il periodo');
  const csv = await exported.text();
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 2, 'intestazione e una riga per check-in del periodo');
  assert.equal(lines[0], HEADER, 'le colonne sono data, peso, sonno, energia e FC a riposo');
  assert.equal(lines[1], '"' + day + '",70.4,7.5,4,48', 'il check-in del giorno, con i suoi valori');
  assert.equal(csv.includes('81.7'), false, 'il check-in di un altro atleta resta fuori');

  const afterState = await (await get('/api/state', coach)).json();
  assert.equal(JSON.stringify(afterState.athletes || []), beforeAthletes, 'l’esportazione non cambia i check-in né l’archivio');

  const empty = await get('/api/weights-export?from=2000-01-01&to=2000-01-31', mine);
  assert.equal(empty.status, 404, 'senza check-in nel periodo risponde 404');
  const emptyBody = await empty.json();
  assert.match(emptyBody.error, /nessun check-in nel periodo scelto/, 'dice che non ci sono check-in');
  assert.match(emptyBody.error, /niente da esportare/, 'dice che non c’è niente da esportare');

  const badFrom = await get('/api/weights-export?from=2026-02-30&to=' + day, mine);
  assert.equal(badFrom.status, 400, 'una data iniziale inesistente si rifiuta');
  assert.match((await badFrom.json()).error, /periodo/);
  const badRange = await get('/api/weights-export?from=' + day + '&to=2000-01-01', mine);
  assert.equal(badRange.status, 400, 'un periodo rovesciato si rifiuta');
  const noPeriod = await get('/api/weights-export', mine);
  assert.equal(noPeriod.status, 400, 'senza periodo si rifiuta');
  assert.match((await noPeriod.json()).error, /periodo/);
});

test('nella scheda Salute il pulsante «Esporta pesi CSV» sceglie il periodo e scarica il file senza toccare l’archivio', function () {
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  assert.match(extras, /safeSection\('Esporta pesi', function \(\) \{ return weightsExportCard\(\); \}\)/,
    'la scheda Salute non porta il riquadro dei pesi');
  assert.match(extras, /data-x-weights-export="1">Esporta pesi CSV</, 'manca il pulsante «Esporta pesi CSV»');
  assert.match(extras, /<h2>Esporta pesi<\/h2>/, 'manca il riquadro per esportare i pesi');
  assert.match(extras, /var start = day\.slice\(0, 7\) \+ '-01';/, 'il periodo parte dall’inizio del mese');
  assert.match(extras, /id="xWeightsFrom" type="date" value="' \+ esc\(start\)/, 'manca la data iniziale del periodo');
  assert.match(extras, /id="xWeightsTo" type="date" value="' \+ esc\(day\)/, 'manca la data finale del periodo');
  assert.match(extras, /var weightsExportBtn = t\.closest\('\[data-x-weights-export\]'\);/);
  assert.match(extras, /if \(weightsExportBtn\) \{ exportWeights\(\); return; \}/);
  const start = extras.indexOf('function exportWeights()');
  assert.ok(start > 0, 'manca la funzione che esporta i pesi');
  const end = extras.indexOf('\n  }', start);
  const body = extras.slice(start, end);
  assert.match(body, /X\.byId\('xWeightsFrom'\)/, 'non legge la data iniziale');
  assert.match(body, /X\.byId\('xWeightsTo'\)/, 'non legge la data finale');
  assert.match(body, /\/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(from\)/, 'non controlla le date');
  assert.match(body, /if \(to < from\)/, 'non controlla l’ordine del periodo');
  assert.match(body, /fetch\('\/api\/weights-export\?from=' \+ encodeURIComponent\(from\) \+ '&to=' \+ encodeURIComponent\(to\)/,
    'non chiama l’esportazione del periodo');
  assert.match(body, /credentials: 'same-origin'/, 'la richiesta non porta la sessione');
  assert.match(body, /Authorization = 'Bearer ' \+ token/, 'la richiesta non porta il token dell’atleta');
  assert.match(body, /body && body\.error/, 'non legge il messaggio del server');
  assert.match(body, /link\.download = 'fuel-coach-pesi-' \+ from \+ '_' \+ to \+ '\.csv'/, 'il file non prende il nome del periodo');
  assert.match(body, /new Blob\(\[csv\], \{ type: 'text\/csv;charset=utf-8' \}\)/, 'il file scaricato non è CSV');
  assert.match(body, /link\.click\(\)/, 'il file non si scarica');
  assert.doesNotMatch(body, /method:\s*'(POST|PUT|PATCH|DELETE)'/, 'l’esportazione non scrive nell’archivio');
  assert.match(body, /\.catch\(function \(error\) \{ X\.toast\(/, 'un errore dell’esportazione si dice');
});
