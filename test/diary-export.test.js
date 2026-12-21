'use strict';

/* Esporta il diario del mese in CSV: nel diario il pulsante «Esporta CSV»
   scarica le voci del mese scelto con data, pasto, alimento, grammi, calorie,
   proteine, carboidrati e grassi, una riga per voce. Il file si compone solo
   dalle voci dell'atleta e non cambia l'archivio; senza voci nel mese dice
   che non c'è niente da esportare. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const diary = require('../diary.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const HEADER = 'data,pasto,alimento,grammi,calorie,proteine,carboidrati,grassi';

test('il CSV del mese ha le colonne giuste, una riga per voce e prende solo quel mese', function () {
  assert.deepEqual(diary.CSV_HEADERS, ['data', 'pasto', 'alimento', 'grammi', 'calorie', 'proteine', 'carboidrati', 'grassi']);
  const entries = [
    { id: 'e1', date: '2026-11-30', meal: 'Cena', foodName: 'Riso', grams: 100, kcal: 330, p: 7, c: 76, fat: 0.6 },
    { id: 'e2', date: '2026-12-02', meal: 'Pranzo', foodName: 'Pasta', grams: 120, kcal: 420, p: 14, c: 84, fat: 2.4 },
    { id: 'e3', date: '2026-12-01', meal: 'Colazione', foodName: 'Avena', grams: 80, kcal: 300, p: 10, c: 50, fat: 5 },
    { id: 'e4', date: '2026-12-03', meal: 'Spuntino mattina', foodName: 'Banana', grams: 120, kcal: 105, p: 1.2, c: 25, fat: 0.3 },
    { id: 'e5', date: '2027-01-01', meal: 'Colazione', foodName: 'Fuori mese', grams: 50, kcal: 100, p: 1, c: 1, fat: 1 }
  ];
  const before = JSON.stringify(entries);
  const out = diary.exportCsv(entries, { month: '2026-12' });
  assert.equal(out.month, '2026-12');
  assert.equal(out.count, 3, 'solo le voci del mese scelto');
  assert.equal(JSON.stringify(entries), before, 'l’esportazione non cambia le voci');
  const lines = out.csv.trim().split('\n');
  assert.equal(lines.length, 4, 'intestazione e una riga per voce');
  assert.equal(lines[0], HEADER);
  assert.equal(lines[1], '"2026-12-01","Colazione","Avena",80,300,10,50,5');
  assert.equal(lines[2], '"2026-12-02","Pranzo","Pasta",120,420,14,84,2.4');
  assert.equal(lines[3], '"2026-12-03","Spuntino mattina","Banana",120,105,1.2,25,0.3');
  assert.equal(out.csv.includes('2026-11-30'), false, 'le voci di un altro mese restano fuori');
  assert.equal(out.csv.includes('Fuori mese'), false);
  assert.equal(out.csv.indexOf('2026-12-02') < out.csv.indexOf('2026-12-03'), true, 'le righe seguono la data');
  assert.equal(out.csv.endsWith('\n'), true, 'il file finisce con a capo');
});

test('virgolette, virgole, formule e righe nel nome non rompono il CSV', function () {
  const out = diary.exportCsv([
    { date: '2026-12-04', meal: 'Colazione', foodName: 'Avena, "speciale"\ncruda', grams: 60, kcal: 220, p: 8, c: 38, fat: 4 },
    { date: '2026-12-05', meal: 'Pranzo', foodName: '=HYPERLINK("x")', grams: null, kcal: 0, p: 0, c: 0, fat: 0 }
  ], { month: '2026-12' });
  const lines = out.csv.trim().split('\n');
  assert.equal(lines.length, 3, 'una riga per voce anche con virgole e a capo nel nome');
  assert.equal(lines[1], '"2026-12-04","Colazione","Avena, ""speciale"" cruda",60,220,8,38,4');
  assert.equal(lines[2], '"2026-12-05","Pranzo","\'=HYPERLINK(""x"")",,0,0,0,0', 'senza grammi la cella resta vuota e la formula non parte');
});

test('senza voci nel mese il file porta la sola intestazione e un mese sbagliato si rifiuta', function () {
  const empty = diary.exportCsv([{ date: '2026-11-01', meal: 'Cena', foodName: 'X', kcal: 1 }], { month: '2026-12' });
  assert.equal(empty.count, 0, 'senza voci nel mese non c’è niente da esportare');
  assert.equal(empty.csv, HEADER + '\n', 'resta la sola intestazione');
  assert.ok(diary.exportCsv([], { month: '2026-13' }).error, 'un mese inesistente si rifiuta');
  assert.ok(diary.exportCsv([], { month: 'dicembre' }).error, 'un mese senza cifre si rifiuta');
  assert.ok(diary.exportCsv([], {}).error, 'senza mese si rifiuta');
  assert.equal(diary.exportCsv(null, { month: '2026-12' }).count, 0, 'senza diario non si inventa niente');
  const noDate = diary.exportCsv([{ meal: 'Cena', foodName: 'Senza data', kcal: 10 }], { month: '2026-12' });
  assert.equal(noDate.count, 0, 'una voce senza data non entra nel mese');
});

test('HTTP: l’atleta esporta solo le proprie voci del mese e l’archivio non cambia', { timeout: 90000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-diary-export-'));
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

  async function addEntry(session, date, meal, name, grams, kcal, p, c, fat) {
    const response = await post('/api/food-log', {
      date: date, meal: meal, grams: grams,
      external: { name: name, kcal: kcal, p: p, c: c, fat: fat }
    }, session);
    assert.equal(response.status, 200, 'voce nel diario: ' + JSON.stringify(await response.clone().json()).slice(0, 200));
    return (await response.json()).entry;
  }

  /* Le voci si aggiungono in ordine sparso: il file le ordina per data. */
  await addEntry(mine, '2026-12-03', 'Pranzo', 'Pasta, "integrale"', 120, 350, 12, 70, 2);
  await addEntry(mine, '2026-12-02', 'Colazione', 'Avena di prova', 80, 300, 10, 50, 5);
  await addEntry(mine, '2026-11-30', 'Cena', 'Riso di novembre', 100, 330, 7, 76, 1);
  await addEntry(theirs, '2026-12-02', 'Colazione', 'Avena di Bruno', 80, 300, 10, 50, 5);

  assert.equal((await get('/api/diary-export?month=2026-12')).status, 401, 'senza sessione non si esporta');
  assert.equal((await get('/api/diary-export?month=2026-12', coach)).status, 403, 'la rotta è dell’atleta');

  const beforeState = await (await get('/api/state', coach)).json();
  const beforeAthletes = JSON.stringify(beforeState.athletes || []);
  const mineBefore = (beforeState.athletes.find((a) => a.id === athlete.id) || {}).foodLog || [];
  assert.equal(mineBefore.length, 3, 'le tre voci dell’atleta sono nel diario');
  assert.deepEqual(mineBefore.map((entry) => entry.foodName).sort(), ['Avena di prova', 'Pasta, "integrale"', 'Riso di novembre']);

  const exported = await get('/api/diary-export?month=2026-12', mine);
  assert.equal(exported.status, 200, 'l’esportazione risponde 200');
  assert.match(exported.headers.get('content-type') || '', /^text\/csv/, 'il file è testo CSV');
  assert.match(exported.headers.get('content-disposition') || '', /attachment; filename="fuel-coach-diario-2026-12\.csv"/,
    'il file si scarica con il nome del mese');
  const csv = await exported.text();
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 3, 'intestazione e una riga per voce del mese');
  assert.equal(lines[0], HEADER, 'le colonne sono data, pasto, alimento, grammi, calorie, proteine, carboidrati e grassi');
  assert.equal(lines[1], '"2026-12-02","Colazione","Avena di prova",80,240,8,40,4', 'la prima voce del mese, in ordine di data');
  assert.equal(lines[2], '"2026-12-03","Pranzo","Pasta, ""integrale""",120,420,14.4,84,2.4', 'la seconda voce del mese');
  assert.equal(csv.includes('Riso di novembre'), false, 'le voci di un altro mese restano fuori');
  assert.equal(csv.includes('Avena di Bruno'), false, 'le voci di un altro atleta restano fuori');

  const afterState = await (await get('/api/state', coach)).json();
  assert.equal(JSON.stringify(afterState.athletes || []), beforeAthletes,
    'l’esportazione non cambia il diario né l’archivio');

  const empty = await get('/api/diary-export?month=2026-10', mine);
  assert.equal(empty.status, 404, 'senza voci nel mese risponde 404');
  const emptyBody = await empty.json();
  assert.match(emptyBody.error, /nessuna voce nel mese scelto/, 'dice che non ci sono voci');
  assert.match(emptyBody.error, /niente da esportare/, 'dice che non c’è niente da esportare');

  const badMonth = await get('/api/diary-export?month=2026-13', mine);
  assert.equal(badMonth.status, 400, 'un mese non valido si rifiuta');
  assert.match((await badMonth.json()).error, /mese/);
  const noMonth = await get('/api/diary-export', mine);
  assert.equal(noMonth.status, 400, 'senza mese si rifiuta');
  assert.match((await noMonth.json()).error, /mese/);
});

test('nel diario il pulsante «Esporta CSV» sceglie il mese e scarica il file senza toccare l’archivio', function () {
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  assert.match(extras, /data-x-diary-export="1">Esporta CSV</, 'manca il pulsante «Esporta CSV»');
  assert.match(extras, /<h2>Esporta il diario<\/h2>/, 'manca il riquadro per esportare il diario');
  assert.match(extras, /id="xExportMonth" type="month" value="' \+ esc\(day\.slice\(0, 7\)\)/,
    'il mese da esportare parte da quello corrente');
  assert.match(extras, /var exportBtn = t\.closest\('\[data-x-diary-export\]'\);/);
  assert.match(extras, /if \(exportBtn\) \{ exportDiary\(\); return; \}/);
  const start = extras.indexOf('function exportDiary()');
  assert.ok(start > 0, 'manca la funzione che esporta il diario');
  const end = extras.indexOf('\n  }', start);
  const body = extras.slice(start, end);
  assert.match(body, /X\.byId\('xExportMonth'\)/, 'non legge il mese scelto');
  assert.match(body, /\/\^\\d\{4\}-\(0\[1-9\]\|1\[0-2\]\)\$\/\.test\(month\)/, 'non controlla il mese');
  assert.match(body, /fetch\('\/api\/diary-export\?month=' \+ encodeURIComponent\(month\)/, 'non chiama l’esportazione del mese');
  assert.match(body, /credentials: 'same-origin'/, 'la richiesta non porta la sessione');
  assert.match(body, /Authorization = 'Bearer ' \+ token/, 'la richiesta non porta il token dell’atleta');
  assert.match(body, /body && body\.error/, 'non legge il messaggio del server');
  assert.match(body, /link\.download = 'fuel-coach-diario-' \+ month \+ '\.csv'/, 'il file non prende il nome del mese');
  assert.match(body, /new Blob\(\[csv\], \{ type: 'text\/csv;charset=utf-8' \}\)/, 'il file scaricato non è CSV');
  assert.match(body, /link\.click\(\)/, 'il file non si scarica');
  assert.doesNotMatch(body, /method:\s*'(POST|PUT|PATCH|DELETE)'/, 'l’esportazione non scrive nell’archivio');
  assert.match(body, /\.catch\(function \(error\) \{ X\.toast\(/, 'un errore dell’esportazione si dice');
});
