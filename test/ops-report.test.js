'use strict';

/* Rapporto operativo mensile: solo aggregati del mese scelto, dati d'uso
   separati dagli aggregati di salute, nessun valore individuale né
   destinatario, stato vuoto esplicito e generazione in sola lettura. */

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
const reportBook = require('../ops-report.js');

const root = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };

function at(month, day, hour) {
  return Date.parse(month + '-' + String(day).padStart(2, '0') + 'T' + String(hour || 12).padStart(2, '0') + ':00:00Z');
}

test('il comando del rapporto è in Amministrazione e il modulo è collegato', function () {
  const app = read('app.js');
  const server = read('server.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  assert.match(app, /id="adminReportMonth"/);
  assert.match(app, /data-act="adminOpsReport"/);
  assert.match(app, /data-act="adminOpsReportPdf"/);
  assert.match(app, /downloadOpsReport\('pdf'\)/);
  assert.match(app, /function downloadOpsReport\(/);
  assert.match(app, /\/api\/admin\/ops-report\?month=/);
  assert.match(server, /'\/api\/admin\/ops-report'/);
  assert.match(server, /opsReportBook\.build/);
  assert.match(server, /opsReportBook\.pdf/);
  assert.match(docker, /ops-report\.js/);
  assert.ok(pkg.scripts.check.includes('ops-report.js'));
});

test('rapporto del mese: conteggi aggregati, separazione dei dati e nessun valore individuale', function () {
  const month = '2026-12';
  const now = Date.parse('2027-01-02T10:00:00Z');
  const state = {
    athletes: [
      {
        id: 'a1', name: 'Mario Rossi', weight: 93.7,
        log: [
          { date: '2026-12-01', author: 'atleta', adherence: 'high', weight: 93.7, sleepHours: 7.25 },
          { date: '2026-12-02', author: 'atleta', adherence: 'medium', weight: 93.7, sleepHours: 7.25 },
          { date: '2026-12-03', author: 'upload', weight: 55.5 },
          { date: '2026-11-30', author: 'atleta', adherence: 'low' }
        ],
        foodLog: [
          { date: '2026-12-01', foodName: 'Pasta', kcal: 600 },
          { date: '2026-12-02', foodName: 'Riso', kcal: 500 },
          { date: '2026-11-15', foodName: 'Vecchio' }
        ],
        activities: [{ date: '2026-12-05', name: 'Corsa' }]
      },
      {
        id: 'a2', name: 'Anna Bianchi',
        log: [{ date: '2026-12-10', author: 'atleta', adherence: 'low' }],
        foodLog: [], activities: []
      },
      {
        id: 'a3', name: 'Luca Neri',
        log: [], foodLog: [{ date: '2026-12-12', foodName: 'Mela' }], activities: []
      },
      {
        id: 'a4', name: 'Solo Vecchio',
        log: [{ date: '2026-11-01', author: 'atleta', adherence: 'high' }],
        foodLog: [{ date: '2026-11-02' }], activities: []
      }
    ],
    aiProposals: [
      { status: 'approvata', decidedAt: at(month, 5) },
      { status: 'approvata', decidedAt: at(month, 6) },
      { status: 'rifiutata', decidedAt: at(month, 7) },
      { status: 'proposta', createdAt: at(month, 8) },
      { status: 'approvata', decidedAt: at('2026-11', 20) }
    ],
    deliveryLog: [
      { at: at(month, 1), channel: 'email', ok: true, error: '', recipient: 'm***@e***.test' },
      { at: at(month, 2), channel: 'web_push', ok: false, error: 'Push HTTP 410', recipient: 'a_01' },
      { at: at(month, 3), channel: 'telegram', ok: true, error: '', recipient: 'chat …4242' },
      { at: at('2026-11', 25), channel: 'email', ok: false, error: 'vecchia', recipient: 'v***@e***.test' }
    ],
    support: {
      contacts: {},
      requests: [
        { id: 's1', createdAt: at(month, 4), status: 'open' },
        { id: 's2', createdAt: at(month, 5), status: 'closed' },
        { id: 's3', createdAt: at('2026-11', 4), status: 'open' }
      ]
    },
    audit: [
      { at: at(month, 1), action: 'login', ok: true },
      { at: at(month, 2), action: 'email', ok: false },
      { at: at(month, 3), action: 'client-error', ok: true },
      { at: at(month, 4), action: 'restore-drill', ok: false },
      { at: at('2026-11', 1), action: 'login', ok: false }
    ],
    ops: {
      lastBackupAt: now - 5 * 3600000,
      restoreDrill: {
        at: now - 2 * 3600000, ok: true,
        checks: [{ ok: true }, { ok: false }, { ok: true }]
      }
    }
  };
  const before = JSON.stringify(state);
  const report = reportBook.build(state, { month: month, now: now, version: '5.209.0' });
  assert.equal(report.error, undefined);
  assert.equal(report.month, month);
  assert.equal(report.monthLabel, 'dicembre 2026');
  assert.equal(report.hasUsageData, true);
  assert.equal(report.counts.activeAthletes, 3);
  assert.equal(report.counts.meals, 3);
  assert.equal(report.counts.checkins, 3);
  assert.equal(report.counts.adherenceAverage, 67);
  assert.equal(report.counts.proposalsAccepted, 2);
  assert.equal(report.counts.proposalsRejected, 1);
  assert.equal(report.counts.deliveriesOk, 2);
  assert.equal(report.counts.deliveriesFailed, 1);
  assert.equal(report.counts.deliveriesTotal, 3);
  assert.equal(report.counts.supportAccesses, 2);
  assert.equal(report.counts.auditEntries, 4);
  assert.equal(report.counts.failedOperations, 2);
  assert.equal(report.counts.clientErrors, 1);
  assert.equal(report.counts.incidents, 3);
  assert.equal(report.backup.recent, true);
  assert.equal(report.restore.present, true);
  assert.equal(report.restore.ok, true);
  assert.equal(report.restore.checksPassed, 2);
  assert.equal(report.restore.checksTotal, 3);
  assert.deepEqual(report.missing, []);
  assert.equal(JSON.stringify(state), before, 'la generazione non modifica l’archivio');

  const text = reportBook.text(report);
  assert.match(text, /^Fuel Coach — Rapporto operativo mensile\n/);
  assert.match(text, /Mese: dicembre 2026 \(2026-12\)/);
  assert.match(text, /Dati d'uso/);
  assert.match(text, /Aggregati di salute \(nessun valore individuale\)/);
  assert.match(text, /Consegne notifiche per esito/);
  assert.match(text, /Stato di backup e ripristino/);
  assert.match(text, /Incidenti e supporto/);
  assert.match(text, /Atleti attivi: 3/);
  assert.match(text, /Pasti registrati: 3/);
  assert.match(text, /Check-in registrati: 3/);
  assert.match(text, /Aderenza media al piano: 67%/);
  assert.match(text, /Proposte accettate: 2/);
  assert.match(text, /Proposte rifiutate: 1/);
  assert.match(text, /Consegne notifiche riuscite: 2/);
  assert.match(text, /Consegne notifiche non riuscite: 1/);
  assert.match(text, /Ultima copia di sicurezza: .*UTC/);
  assert.match(text, /Prova di ripristino: riuscita .*controlli superati 2\/3/);
  assert.match(text, /Incidenti registrati: 3/);
  assert.match(text, /Accessi di supporto: 2/);
  assert.match(text, /nessun valore individuale di peso, sonno o referti/i);
  /* Nessun dato individuale, nome o destinatario nel rapporto. */
  ['Mario', 'Anna', 'Luca', 'Pasta', 'Riso', '93.7', '7.25', 'm***@e***.test', 'chat …4242', 'Push HTTP 410']
    .forEach(function (needle) {
      assert.equal(text.includes(needle), false, 'il rapporto espone ' + needle);
    });

  const pdf = reportBook.pdf(report);
  assert.ok(Buffer.isBuffer(pdf), 'il PDF è un Buffer');
  const pdfText = pdf.toString('latin1');
  assert.match(pdfText, /^%PDF-1\.4\n/);
  assert.match(pdfText, /Rapporto operativo mensile/);
  assert.match(pdfText, /Mese: dicembre 2026/);
  assert.match(pdfText, /2026-12/);
  assert.match(pdfText, /Dati d'uso/);
  assert.match(pdfText, /Aggregati di salute/);
  assert.match(pdfText, /Consegne notifiche per esito/);
  assert.match(pdfText, /Stato di backup e ripristino/);
  assert.match(pdfText, /Incidenti e supporto/);
  assert.match(pdfText, /Atleti attivi: 3/);
  assert.match(pdfText, /Pasti registrati: 3/);
  assert.match(pdfText, /Check-in registrati: 3/);
  assert.match(pdfText, /Aderenza media al piano: 67%/);
  assert.match(pdfText, /Proposte accettate: 2/);
  assert.match(pdfText, /Proposte rifiutate: 1/);
  assert.match(pdfText, /Consegne notifiche riuscite: 2/);
  assert.match(pdfText, /Consegne notifiche non riuscite: 1/);
  assert.match(pdfText, /Incidenti registrati: 3/);
  assert.match(pdfText, /Accessi di supporto: 2/);
  assert.match(pdfText, /Cosa manca nel mese/);
  assert.match(pdfText, /Sola lettura/);
  ['Mario', 'Anna', 'Luca', 'Pasta', 'Riso', '93.7', '7.25', 'm***@e***.test', 'Push HTTP 410']
    .forEach(function (needle) {
      assert.equal(pdfText.includes(needle), false, 'il PDF espone ' + needle);
    });
  assert.equal(JSON.stringify(state), before, 'anche il PDF non modifica l’archivio');
});

test('mese senza dati: dice cosa manca e non inventa numeri', function () {
  const now = Date.parse('2027-01-02T10:00:00Z');
  const state = {
    athletes: [{
      id: 'a1', name: 'Atleta Vecchio',
      log: [{ date: '2026-11-01', author: 'atleta', adherence: 'high' }],
      foodLog: [{ date: '2026-11-02', foodName: 'Pasta' }],
      activities: [{ date: '2026-11-03' }]
    }],
    aiProposals: [], deliveryLog: [], support: { requests: [] }, audit: [], ops: {}
  };
  const report = reportBook.build(state, { month: '2026-12', now: now });
  assert.equal(report.hasUsageData, false);
  assert.equal(report.counts.activeAthletes, 0);
  assert.equal(report.counts.meals, 0);
  assert.equal(report.counts.checkins, 0);
  assert.equal(report.counts.adherenceAverage, null);
  assert.equal(report.counts.proposalsAccepted, 0);
  assert.equal(report.counts.proposalsRejected, 0);
  assert.equal(report.counts.deliveriesTotal, 0);
  assert.equal(report.counts.supportAccesses, 0);
  assert.equal(report.counts.auditEntries, 0);
  assert.equal(report.counts.incidents, 0);
  for (const phrase of [
    'Nessun atleta attivo nel mese',
    'Nessun pasto registrato nel mese',
    'Nessun check-in registrato nel mese',
    'Nessun check-in con aderenza nel mese',
    'Nessuna proposta accettata o rifiutata nel mese',
    'Nessuna consegna notifiche registrata nel mese',
    'Nessuna copia di sicurezza registrata',
    'Nessuna prova di ripristino registrata',
    'Nessun dato sugli incidenti',
    'Nessuna richiesta di assistenza'
  ]) {
    assert.ok(report.missing.some(function (row) { return row.indexOf(phrase) >= 0; }), 'manca la nota: ' + phrase);
  }
  const text = reportBook.text(report);
  assert.match(text, /Nessun dato d'uso nel mese scelto/);
  assert.match(text, /Cosa manca nel mese/);
  assert.match(text, /Nessun atleta attivo nel mese/);
  assert.match(text, /Nessun pasto registrato nel mese/);
  assert.match(text, /Nessun check-in registrato nel mese/);
  assert.match(text, /Aderenza media al piano: nessun dato nel mese/);
  assert.match(text, /Nessuna proposta accettata o rifiutata nel mese/);
  assert.match(text, /Nessuna consegna notifiche registrata nel mese/);
  assert.match(text, /Nessuna copia di sicurezza registrata/);
  assert.match(text, /Nessuna prova di ripristino registrata/);
  assert.match(text, /Nessun dato sugli incidenti/);
  assert.match(text, /Nessuna richiesta di assistenza/);
  assert.doesNotMatch(text, /\d+%/, 'nessuna percentuale inventata senza check-in');
  assert.doesNotMatch(text, /NaN|undefined|\bnull\b/);
  assert.equal(text.includes('Atleta Vecchio'), false);

  const pdf = reportBook.pdf(report);
  assert.ok(Buffer.isBuffer(pdf));
  const pdfText = pdf.toString('latin1');
  assert.match(pdfText, /^%PDF-1\.4\n/);
  assert.match(pdfText, /Nessun dato d'uso nel mese scelto/);
  assert.match(pdfText, /Cosa manca nel mese/);
  assert.match(pdfText, /Nessun atleta attivo nel mese/);
  assert.match(pdfText, /Nessun pasto registrato nel mese/);
  assert.match(pdfText, /Nessun check-in registrato nel mese/);
  assert.match(pdfText, /Aderenza media al piano: nessun dato nel mese/);
  assert.match(pdfText, /Nessuna proposta accettata o rifiutata nel mese/);
  assert.match(pdfText, /Nessuna consegna notifiche registrata nel mese/);
  assert.match(pdfText, /Nessuna copia di sicurezza registrata/);
  assert.match(pdfText, /Nessuna prova di ripristino registrata/);
  assert.match(pdfText, /Nessun dato sugli incidenti/);
  assert.match(pdfText, /Nessuna richiesta di assistenza/);
  assert.doesNotMatch(pdfText, /\d+%/, 'nessuna percentuale inventata nel PDF');
  assert.doesNotMatch(pdfText, /NaN|undefined|\bnull\b/);
  assert.equal(pdfText.includes('Atleta Vecchio'), false);
});

test('prova di ripristino fallita e mese non valido sono dichiarati', function () {
  const now = Date.parse('2027-01-02T10:00:00Z');
  const report = reportBook.build({
    ops: {
      restoreDrill: { at: now - 1000, ok: false, checks: [{ ok: false }] },
      restoreDrillError: { at: now, message: 'copia\nnon leggibile' }
    }
  }, { month: '2026-12', now: now });
  assert.ok(report.missing.some(function (row) { return /Prova di ripristino non riuscita/.test(row); }));
  assert.ok(report.missing.some(function (row) { return /Errore nell’ultima prova di ripristino/.test(row); }));
  assert.equal(report.restore.ok, false);
  assert.equal(report.restore.error.message, 'copia non leggibile');
  const text = reportBook.text(report);
  assert.match(text, /Prova di ripristino: non riuscita/);
  assert.match(text, /Ultimo errore della prova di ripristino: .*copia non leggibile/);

  assert.equal(reportBook.monthBounds('2026-13'), null);
  assert.equal(reportBook.monthBounds('2026-00'), null);
  assert.equal(reportBook.monthBounds('abc'), null);
  assert.equal(reportBook.monthBounds('1999-12'), null);
  assert.equal(reportBook.monthLabel('2026-12'), 'dicembre 2026');
  assert.match(reportBook.build({}, { month: '2026-13' }).error, /mese non valido/);
  assert.match(reportBook.text({ error: 'mese non valido' }), /non disponibile: mese non valido/);
  const badPdf = reportBook.pdf({ error: 'mese non valido' }).toString('latin1');
  assert.match(badPdf, /^%PDF-1\.4\n/);
  assert.match(badPdf, /non disponibile: mese non valido/);
});

test('HTTP: il rapporto è dell’amministratore, scaricabile, in sola lettura e senza dati nel mese', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-ops-report-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const env = {
    PATH: process.env.PATH,
    DATA_DIR: dir,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: ''
  };
  let child = null;
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    const base = 'http://127.0.0.1:' + port;
    let up = false;
    for (let i = 0; i < 300; i += 1) {
      try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
      if (child.exitCode !== null) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    assert.ok(up, 'il server non è partito');
    return base;
  }
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    child = null;
  }
  t.after(async function () {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  let base = await start();
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: Object.assign(
        { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
        token ? { Authorization: 'Bearer ' + token } : {}
      ),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed, text: text, headers: response.headers };
  }
  async function download(url, token) {
    const response = await fetch(base + url, {
      headers: Object.assign(
        { 'X-Requested-With': 'fuel-coach' },
        token ? { Authorization: 'Bearer ' + token } : {}
      )
    });
    const buffer = Buffer.from(await response.arrayBuffer());
    return { status: response.status, headers: response.headers, buffer: buffer, latin1: buffer.toString('latin1') };
  }
  async function login(user, pass) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, 'login ' + user + ': ' + result.text.slice(0, 160));
    return result.body.token;
  }

  let admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);

  assert.equal((await request('GET', '/api/admin/ops-report?month=2001-01')).status, 401);
  assert.equal((await request('GET', '/api/admin/ops-report?month=2001-01', coach)).status, 403);
  assert.equal((await download('/api/admin/ops-report?month=2001-01&format=pdf')).status, 401);
  assert.equal((await download('/api/admin/ops-report?month=2001-01&format=pdf', coach)).status, 403);
  assert.equal((await request('GET', '/api/admin/ops-report?month=2026-13', admin)).status, 400);
  assert.equal((await request('GET', '/api/admin/ops-report?month=abc', admin)).status, 400);
  assert.equal((await request('GET', '/api/admin/ops-report?month=2001-01&format=xml', admin)).status, 400);
  const empty = await request('GET', '/api/admin/ops-report?month=2001-01', admin);
  assert.equal(empty.status, 200);
  assert.match(empty.headers.get('content-type'), /^text\/plain/);
  assert.match(empty.headers.get('content-disposition') || '', /fuel-coach-rapporto-operativo-2001-01\.txt/);
  assert.match(empty.text, /^Fuel Coach — Rapporto operativo mensile\n/);
  assert.match(empty.text, /Mese: gennaio 2001 \(2001-01\)/);
  assert.match(empty.text, /Cosa manca nel mese/);
  assert.match(empty.text, /Nessun atleta attivo nel mese/);
  assert.match(empty.text, /Nessun pasto registrato nel mese/);
  assert.match(empty.text, /Nessuna consegna notifiche registrata nel mese/);
  assert.match(empty.text, /Nessun dato sugli incidenti/);
  assert.doesNotMatch(empty.text, /\d+%/, 'nessuna percentuale inventata');
  const defaultMonth = await request('GET', '/api/admin/ops-report', admin);
  assert.equal(defaultMonth.status, 200);
  assert.match(defaultMonth.headers.get('content-disposition') || '', /fuel-coach-rapporto-operativo-\d{4}-\d{2}\.txt/);

  const emptyPdf = await download('/api/admin/ops-report?month=2001-01&format=pdf', admin);
  assert.equal(emptyPdf.status, 200);
  assert.match(emptyPdf.headers.get('content-type'), /^application\/pdf/);
  assert.match(emptyPdf.headers.get('content-disposition') || '', /fuel-coach-rapporto-operativo-2001-01\.pdf/);
  assert.equal(emptyPdf.headers.get('cache-control'), 'no-store');
  assert.equal(emptyPdf.buffer.subarray(0, 8).toString('latin1'), '%PDF-1.4');
  assert.match(emptyPdf.latin1, /Rapporto operativo mensile/);
  assert.match(emptyPdf.latin1, /Mese: gennaio 2001/);
  assert.match(emptyPdf.latin1, /Cosa manca nel mese/);
  assert.match(emptyPdf.latin1, /Nessun atleta attivo nel mese/);
  assert.match(emptyPdf.latin1, /Nessun pasto registrato nel mese/);
  assert.match(emptyPdf.latin1, /Nessuna consegna notifiche registrata nel mese/);
  assert.match(emptyPdf.latin1, /Nessun dato sugli incidenti/);
  assert.doesNotMatch(emptyPdf.latin1, /\d+%/, 'nessuna percentuale inventata nel PDF');

  /* La generazione non cambia l'archivio e non scrive voci nel registro. */
  const archivePath = path.join(dir, 'state.json');
  await new Promise(function (resolve) { setTimeout(resolve, 300); });
  const beforeFile = fs.readFileSync(archivePath, 'utf8');
  const auditBefore = await request('GET', '/api/admin/audit?limit=1', admin);
  const beforeAuditTotal = auditBefore.body.total;
  assert.equal((await request('GET', '/api/admin/ops-report?month=2001-01', admin)).status, 200);
  assert.equal((await request('GET', '/api/admin/ops-report?month=2026-12', admin)).status, 200);
  assert.equal((await download('/api/admin/ops-report?month=2001-01&format=pdf', admin)).status, 200);
  await new Promise(function (resolve) { setTimeout(resolve, 200); });
  assert.equal(fs.readFileSync(archivePath, 'utf8'), beforeFile, 'il file dell’archivio non cambia');
  const auditAfter = await request('GET', '/api/admin/audit?limit=1', admin);
  assert.equal(auditAfter.body.total, beforeAuditTotal, 'il registro non cresce');
  assert.equal(auditAfter.body.entries[0].at, auditBefore.body.entries[0].at);

  /* Archivio con dati sintetici in un mese passato recente (entro la
     conservazione del registro operazioni): il rapporto li conta. */
  await stop();
  const stored = JSON.parse(fs.readFileSync(archivePath, 'utf8'));
  const past = new Date(Date.now());
  past.setUTCDate(1);
  past.setUTCMonth(past.getUTCMonth() - 2);
  const injectedMonth = past.toISOString().slice(0, 7);
  const athlete = stored.athletes[0];
  const day = injectedMonth + '-10';
  athlete.log = (athlete.log || []).concat({
    date: day, author: 'atleta', adherence: 'high', weight: 88.8, sleepHours: 6.75
  });
  athlete.foodLog = (athlete.foodLog || []).concat({
    id: 'f_report_test', date: day, meal: 'Pranzo', foodName: 'Piatto di prova', grams: 250, kcal: 500
  });
  athlete.activities = (athlete.activities || []).concat({
    id: 'act_report_test', date: injectedMonth + '-11', name: 'Corsa di prova', duration: 30
  });
  stored.aiProposals = (stored.aiProposals || []).concat(
    { id: 'ai_report_ok', status: 'approvata', decidedAt: at(injectedMonth, 12) },
    { id: 'ai_report_no', status: 'rifiutata', decidedAt: at(injectedMonth, 13) }
  );
  stored.deliveryLog = (stored.deliveryLog || []).concat(
    { id: 'dl_report_ok', at: at(injectedMonth, 14), channel: 'email', ok: true, error: '', recipient: 'm***@e***.test' },
    { id: 'dl_report_no', at: at(injectedMonth, 15), channel: 'web_push', ok: false, error: 'Push HTTP 410', recipient: 'a_01' }
  );
  stored.support = stored.support && typeof stored.support === 'object' ? stored.support : { contacts: {}, requests: [] };
  stored.support.requests = (stored.support.requests || []).concat({
    id: 'sup_report_test', category: 'accesso', description: 'Richiesta di prova',
    status: 'open', requesterRole: 'atleta', createdAt: at(injectedMonth, 16), updatedAt: at(injectedMonth, 16)
  });
  stored.audit = (stored.audit || []).concat(
    { id: 'au_report_1', at: at(injectedMonth, 17), role: 'admin', user: 'admin', action: 'login', target: 'admin', ok: true, meta: {} },
    { id: 'au_report_2', at: at(injectedMonth, 18), role: 'sistema', user: 'x', action: 'email', target: 'state', ok: false, meta: {} },
    { id: 'au_report_3', at: at(injectedMonth, 19), role: 'atleta', user: athlete.id, action: 'client-error', target: '/', ok: true, meta: {} }
  );
  stored.ops = Object.assign({}, stored.ops || {}, {
    lastBackupAt: at(injectedMonth, 20),
    restoreDrill: { at: at(injectedMonth, 21), ok: true, checks: [{ id: 'format', ok: true }, { id: 'age', ok: true }] },
    restoreDrillError: null
  });
  fs.writeFileSync(archivePath, JSON.stringify(stored));
  base = await start();
  admin = await login('admin', adminPass);
  const filled = await request('GET', '/api/admin/ops-report?month=' + injectedMonth, admin);
  assert.equal(filled.status, 200);
  assert.match(filled.text, /Atleti attivi: 1/);
  assert.match(filled.text, /Pasti registrati: 1/);
  assert.match(filled.text, /Check-in registrati: 1/);
  assert.match(filled.text, /Aderenza media al piano: 100%/);
  assert.match(filled.text, /Proposte accettate: 1/);
  assert.match(filled.text, /Proposte rifiutate: 1/);
  assert.match(filled.text, /Consegne notifiche riuscite: 1/);
  assert.match(filled.text, /Consegne notifiche non riuscite: 1/);
  assert.match(filled.text, /Incidenti registrati: 2/);
  assert.match(filled.text, /Accessi di supporto: 1/);
  assert.match(filled.text, /Ultima copia di sicurezza: .*UTC/);
  assert.match(filled.text, /Prova di ripristino: riuscita .*controlli superati 2\/2/);
  assert.equal(filled.text.includes('Piatto di prova'), false, 'nessun nome di alimento nel rapporto');
  assert.equal(filled.text.includes('88.8'), false, 'nessun valore individuale di peso');
  assert.equal(filled.text.includes('6.75'), false, 'nessun valore individuale di sonno');
  assert.equal(filled.text.includes('m***@e***.test'), false, 'nessun destinatario');

  const filledPdf = await download('/api/admin/ops-report?month=' + injectedMonth + '&format=pdf', admin);
  assert.equal(filledPdf.status, 200);
  assert.match(filledPdf.headers.get('content-type'), /^application\/pdf/);
  assert.match(filledPdf.headers.get('content-disposition') || '', /fuel-coach-rapporto-operativo-\d{4}-\d{2}\.pdf/);
  assert.equal(filledPdf.headers.get('cache-control'), 'no-store');
  assert.equal(filledPdf.latin1.startsWith('%PDF-1.4'), true);
  assert.match(filledPdf.latin1, /Atleti attivi: 1/);
  assert.match(filledPdf.latin1, /Pasti registrati: 1/);
  assert.match(filledPdf.latin1, /Check-in registrati: 1/);
  assert.match(filledPdf.latin1, /Aderenza media al piano: 100%/);
  assert.match(filledPdf.latin1, /Proposte accettate: 1/);
  assert.match(filledPdf.latin1, /Proposte rifiutate: 1/);
  assert.match(filledPdf.latin1, /Consegne notifiche riuscite: 1/);
  assert.match(filledPdf.latin1, /Consegne notifiche non riuscite: 1/);
  assert.match(filledPdf.latin1, /Incidenti registrati: 2/);
  assert.match(filledPdf.latin1, /Accessi di supporto: 1/);
  assert.match(filledPdf.latin1, /Ultima copia di sicurezza/);
  assert.match(filledPdf.latin1, /Prova di ripristino: riuscita/);
  assert.match(filledPdf.latin1, /controlli superati 2\/2/);
  assert.equal(filledPdf.latin1.includes('Piatto di prova'), false, 'nessun nome di alimento nel PDF');
  assert.equal(filledPdf.latin1.includes('88.8'), false, 'nessun valore individuale di peso nel PDF');
  assert.equal(filledPdf.latin1.includes('6.75'), false, 'nessun valore individuale di sonno nel PDF');
  assert.equal(filledPdf.latin1.includes('m***@e***.test'), false, 'nessun destinatario nel PDF');
});
