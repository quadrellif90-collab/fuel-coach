'use strict';

/* Backup indipendenti cifrati con ripristino verificato.
   Prove su cifratura e integrità dell'artefatto, chiavi autorizzate e rotazione,
   backup mancante/corrotto/scaduto, coerenza database ↔ file, ripristino in una
   cartella QA isolata, avvio dell'istanza ripristinata, rollback e riga di
   comando. Solo dati sintetici: nessun dato sanitario reale. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const backup = require('../backup-kit.js');
const attachmentsBook = require('../attachments.js');
const migrations = require('../migrations.js');
const data = require('../data.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function sha(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function syntheticFixture() {
  const pdf = Buffer.from('%PDF-1.4 contenuto sintetico di prova\n', 'utf8');
  const photo = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7]);
  const state = {
    v: 1,
    schemaVersion: migrations.CURRENT_SCHEMA_VERSION,
    athletes: [{
      id: 'a_sintetico',
      name: 'Atleta Sintetico',
      attachments: [
        { id: 'att_syn1', kind: 'referto', name: 'referto_prova.pdf', mime: 'application/pdf', bytes: pdf.length, sha256: sha(pdf), ext: 'pdf', store: 'supabase', ref: 'a_sintetico/att_syn1.pdf', createdAt: 1000 },
        { id: 'att_syn2', kind: 'progress-photo', name: 'foto_prova.png', mime: 'image/png', bytes: photo.length, sha256: sha(photo), ext: 'png', store: 'file', ref: 'a_sintetico/att_syn2.png', createdAt: 1001 }
      ]
    }],
    foods: [{ id: 'f_syn', name: 'Alimento Sintetico', cat: 'Prova', kcal: 100, p: 1, c: 1, fat: 1 }],
    schemes: [{ id: 's_syn', name: 'Schema Sintetico' }]
  };
  const files = [
    { ref: 'a_sintetico/att_syn1.pdf', mime: 'application/pdf', data: pdf },
    { ref: 'a_sintetico/att_syn2.png', mime: 'image/png', data: photo }
  ];
  return { state: state, files: files, pdf: pdf, photo: photo };
}

function seedFixture() {
  const state = migrations.migrateState({
    v: 1,
    athletes: data.buildDefaultAthletes(),
    foods: data.DEFAULT_FOODS,
    schemes: data.buildDefaultSchemes()
  });
  const bytes = Buffer.from('%PDF-1.4 allegato sintetico per il ripristino\n', 'utf8');
  const ref = 'a_prova/allegato_sintetico.pdf';
  state.athletes[0].attachments = [{
    id: 'att_ripristino', kind: 'referto', name: 'allegato_sintetico.pdf',
    mime: 'application/pdf', bytes: bytes.length, sha256: sha(bytes), ext: 'pdf',
    store: 'supabase', ref: ref, createdAt: 1700000000000
  }];
  return { state: state, files: [{ ref: ref, mime: 'application/pdf', data: bytes }], bytes: bytes, ref: ref };
}

test('artefatto cifrato: contenuto non leggibile senza chiave, integrità e formato verificati', function () {
  const fixture = syntheticFixture();
  const created = backup.createArtifact({
    state: fixture.state, files: fixture.files, appVersion: '5.199.0', createdAt: '2026-12-30T10:00:00.000Z'
  }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(created.ok, true, created.error || '');
  assert.ok(created.buffer.length > 100);
  const text = created.buffer.toString('utf8');
  assert.equal(text.includes('Atleta Sintetico'), false, 'il nome dell’atleta non esce in chiaro');
  assert.equal(text.includes('contenuto sintetico di prova'), false, 'il contenuto dei file non esce in chiaro');
  assert.equal(text.includes('passphrase-di-prova-uno'), false, 'la passphrase non è nell’artefatto');
  assert.equal(text.includes('"format":"fuel-backup"'), true, 'l’intestazione dichiara il formato');
  assert.equal(created.summary.counts.files, 2);
  assert.equal(created.summary.keyId, 'v1');

  const verified = backup.verifyArtifact(created.buffer, { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(verified.ok, true, verified.error || '');
  const ids = verified.checks.map(function (row) { return row.id + ':' + row.ok; });
  assert.ok(ids.indexOf('format:true') >= 0);
  assert.ok(ids.indexOf('encryption:true') >= 0);
  assert.ok(ids.indexOf('files:true') >= 0);
  assert.ok(ids.indexOf('consistency:true') >= 0);
  assert.equal(verified.summary.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);

  const opened = backup.openArtifact(created.buffer, { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(opened.ok, true);
  assert.deepEqual(opened.database, fixture.state, 'archivio identico a quello salvato');
  assert.equal(opened.files.length, 2);
  assert.deepEqual(opened.files.find(function (file) { return file.ref === 'a_sintetico/att_syn1.pdf'; }).data, fixture.pdf);
  assert.deepEqual(opened.config.sections, ['database', 'files', 'config'], 'tre sezioni separate');
  assert.ok(opened.config.restore && Array.isArray(opened.config.restore.requiredEnvironment));
  assert.equal(JSON.stringify(opened.config).includes('passphrase-di-prova-uno'), false, 'nessun segreto nella configurazione');

  /* Manomissione del contenuto o dell'intestazione: la decifratura non regge. */
  const tamperedBody = JSON.parse(text);
  const dataText = tamperedBody.components.database.data;
  tamperedBody.components.database.data = (dataText.charAt(0) === 'A' ? 'B' : 'A') + dataText.slice(1);
  const badBody = backup.verifyArtifact(JSON.stringify(tamperedBody), { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(badBody.ok, false);
  assert.equal(badBody.code, 'key-or-integrity');

  const tamperedHeader = JSON.parse(text);
  tamperedHeader.createdAt = '2020-01-01T00:00:00.000Z';
  const badHeader = backup.verifyArtifact(JSON.stringify(tamperedHeader), { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(badHeader.ok, false, 'cambiare la data nell’intestazione invalida i dati autenticati');
  assert.equal(badHeader.code, 'key-or-integrity');

  const truncated = backup.verifyArtifact(created.buffer.subarray(0, 40), { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(truncated.ok, false);
  assert.equal(truncated.code, 'format-invalid');
  assert.equal(backup.verifyArtifact('non json', { passphrase: 'passphrase-di-prova-uno' }).code, 'format-invalid');
});

test('solo le chiavi autorizzate aprono l’artefatto; la rotazione cambia chiave senza cambiare il contenuto', function () {
  const fixture = syntheticFixture();
  const created = backup.createArtifact({ state: fixture.state, files: fixture.files }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(created.ok, true);

  assert.equal(backup.verifyArtifact(created.buffer, {}).code, 'key-missing');
  assert.equal(backup.verifyArtifact(created.buffer, { passphrase: 'passphrase-sbagliata' }).code, 'key-or-integrity');
  assert.equal(backup.verifyArtifact(created.buffer, { keys: { v2: 'passphrase-di-prova-due' } }).code, 'key-unknown');
  assert.equal(backup.verifyArtifact(created.buffer, { passphrase: 'passphrase-di-prova-uno', keyId: 'v2' }).code, 'key-unknown');
  assert.equal(backup.verifyArtifact(created.buffer, { keys: { v1: 'passphrase-di-prova-uno' } }).ok, true);

  const rotated = backup.rotateArtifact(created.buffer, {
    keys: { v1: 'passphrase-di-prova-uno' },
    newKeyId: 'v2',
    newPassphrase: 'passphrase-di-prova-due'
  });
  assert.equal(rotated.ok, true, rotated.error || '');
  assert.equal(rotated.summary.keyId, 'v2');
  assert.equal(rotated.summary.rotatedFrom, 'v1');
  assert.equal(rotated.summary.createdAt, created.summary.createdAt, 'la data del backup resta quella');
  assert.equal(backup.verifyArtifact(created.buffer, { keys: { v1: 'passphrase-di-prova-uno' } }).ok, true, 'il vecchio artefatto resta leggibile con la vecchia chiave');
  assert.equal(backup.verifyArtifact(rotated.buffer, { keys: { v1: 'passphrase-di-prova-uno' } }).code, 'key-unknown', 'la vecchia chiave non apre il nuovo');
  assert.equal(backup.verifyArtifact(rotated.buffer, { keys: { v2: 'passphrase-sbagliata' } }).code, 'key-or-integrity');
  const openedNew = backup.openArtifact(rotated.buffer, { keys: { v2: 'passphrase-di-prova-due' } });
  assert.equal(openedNew.ok, true);
  assert.deepEqual(openedNew.database, fixture.state, 'contenuto invariato dopo la rotazione');
  assert.deepEqual(openedNew.files.find(function (file) { return file.ref === 'a_sintetico/att_syn2.png'; }).data, fixture.photo);

  const same = backup.rotateArtifact(created.buffer, {
    keys: { v1: 'passphrase-di-prova-uno' }, newKeyId: 'v1', newPassphrase: 'passphrase-di-prova-due'
  });
  assert.equal(same.code, 'key-same');
});

test('backup mancante, corrotto, scaduto o fermo oltre l’RPO proposto', function () {
  const now = Date.parse('2026-12-30T12:00:00.000Z');
  assert.equal(backup.RPO_HOURS, 24);
  assert.equal(backup.MAX_AGE_HOURS, 36);
  assert.equal(backup.RETENTION_DAYS, 30);
  assert.equal(backup.RTO_MINUTES, 60);

  const missing = backup.assessBackups([], { now: now });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.problems.map(function (row) { return row.code; }), ['missing']);

  const corrupt = backup.assessBackups([
    { name: 'fuel-2026-12-30', createdAt: now - 2 * 3600000, verificationOk: false, error: 'impronta diversa' }
  ], { now: now });
  assert.equal(corrupt.ok, false);
  assert.ok(corrupt.problems.some(function (row) { return row.code === 'corrupt'; }));
  assert.equal(corrupt.latest, null);

  const expired = backup.assessBackups([
    { name: 'fuel-2026-10-01', createdAt: now - 40 * 86400000, verificationOk: true }
  ], { now: now });
  assert.equal(expired.ok, false);
  assert.ok(expired.problems.some(function (row) { return row.code === 'expired'; }));

  const stale = backup.assessBackups([
    { name: 'fuel-2026-12-28', createdAt: now - 48 * 3600000, verificationOk: true }
  ], { now: now });
  assert.equal(stale.ok, false);
  assert.ok(stale.problems.some(function (row) { return row.code === 'stale'; }));

  const fresh = backup.assessBackups([
    { name: 'fuel-2026-12-30', createdAt: now - 2 * 3600000, verificationOk: true }
  ], { now: now });
  assert.equal(fresh.ok, true);
  assert.equal(fresh.latest.name, 'fuel-2026-12-30');
  assert.deepEqual(fresh.problems, []);
});

test('coerenza database ↔ file: allegati mancanti, impronte diverse e file estranei si rilevano', function () {
  const fixture = syntheticFixture();
  const valid = backup.createArtifact({ state: fixture.state, files: fixture.files }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(backup.verifyArtifact(valid.buffer, { passphrase: 'passphrase-di-prova-uno' }).ok, true);

  const missing = backup.createArtifact({ state: fixture.state, files: [fixture.files[0]] }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  const missingCheck = backup.verifyArtifact(missing.buffer, { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(missingCheck.ok, false);
  assert.equal(missingCheck.code, 'consistency-mismatch');

  const changedBytes = Buffer.concat([fixture.pdf, Buffer.from('altro')]);
  const wrong = backup.createArtifact({
    state: fixture.state,
    files: [{ ref: 'a_sintetico/att_syn1.pdf', mime: 'application/pdf', data: changedBytes }, fixture.files[1]]
  }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  const wrongCheck = backup.verifyArtifact(wrong.buffer, { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(wrongCheck.ok, false);
  assert.equal(wrongCheck.code, 'consistency-mismatch');

  const orphan = backup.createArtifact({
    state: fixture.state,
    files: fixture.files.concat([{ ref: 'a_sintetico/estraneo.pdf', mime: 'application/pdf', data: Buffer.from('nessuno lo cita') }])
  }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(backup.verifyArtifact(orphan.buffer, { passphrase: 'passphrase-di-prova-uno' }).code, 'consistency-mismatch');

  const unsafeState = JSON.parse(JSON.stringify(fixture.state));
  unsafeState.athletes[0].attachments[0].ref = '../fuori.pdf';
  const unsafe = backup.createArtifact({ state: unsafeState, files: fixture.files }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(backup.verifyArtifact(unsafe.buffer, { passphrase: 'passphrase-di-prova-uno' }).code, 'consistency-mismatch');

  const badState = backup.createArtifact({ state: { athletes: [] }, files: [] }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  assert.equal(badState.ok, false);
  assert.equal(badState.code, 'database-invalid');

  const futureState = JSON.parse(JSON.stringify(fixture.state));
  futureState.schemaVersion = 99;
  const future = backup.createArtifact({ state: futureState, files: fixture.files }, { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' });
  const futureCheck = backup.verifyArtifact(future.buffer, { passphrase: 'passphrase-di-prova-uno' });
  assert.equal(futureCheck.ok, false);
  assert.equal(futureCheck.code, 'database-invalid');
});

test('i file degli allegati si raccolgono da disco o dallo Storage; un file mancante ferma il backup', async function () {
  const fixture = syntheticFixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-backup-files-'));
  try {
    const attDir = path.join(dir, 'attachments', 'a_sintetico');
    fs.mkdirSync(attDir, { recursive: true });
    fs.writeFileSync(path.join(attDir, 'att_syn1.pdf'), fixture.pdf);
    fs.writeFileSync(path.join(attDir, 'att_syn2.png'), fixture.photo);
    const local = await backup.collectBackupFiles({ state: fixture.state }, { env: { DATA_DIR: dir }, dataDir: dir, fetchImpl: null });
    assert.equal(local.ok, true, local.error || '');
    assert.equal(local.files.length, 2);
    assert.deepEqual(local.files.find(function (file) { return file.ref === 'a_sintetico/att_syn1.pdf'; }).data, fixture.pdf);

    fs.unlinkSync(path.join(attDir, 'att_syn1.pdf'));
    const missing = await backup.collectBackupFiles({ state: fixture.state }, { env: { DATA_DIR: dir }, dataDir: dir, fetchImpl: null });
    assert.equal(missing.ok, false);
    assert.equal(missing.code, 'files-missing');
    assert.equal(missing.missing.length, 1);

    /* Modalità Storage: il file di un allegato Supabase si legge dalla sua rotta. */
    const calls = [];
    const fakeFetch = async function (url) {
      calls.push(url);
      if (!/\/storage\/v1\/object\/fuel-attachments\/a_sintetico\/att_syn1\.pdf$/.test(url)) {
        return { ok: false, status: 404, arrayBuffer: async function () { return new ArrayBuffer(0); } };
      }
      return {
        ok: true, status: 200,
        arrayBuffer: async function () { return fixture.pdf.buffer.slice(fixture.pdf.byteOffset, fixture.pdf.byteOffset + fixture.pdf.byteLength); }
      };
    };
    const remoteState = { athletes: [{ id: 'a_sintetico', attachments: [fixture.state.athletes[0].attachments[0]] }] };
    const remote = await backup.collectBackupFiles({ state: remoteState }, {
      env: { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_KEY: 'k', DATA_DIR: path.join(dir, 'vuoto') },
      dataDir: path.join(dir, 'vuoto'),
      fetchImpl: fakeFetch
    });
    assert.equal(remote.ok, true, remote.error || '');
    assert.deepEqual(remote.files[0].data, fixture.pdf);
    assert.ok(calls.some(function (url) { return url === 'https://sb.test/storage/v1/object/fuel-attachments/a_sintetico/att_syn1.pdf'; }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('ripristino completo in QA isolata, guardia sulla produzione, avvio del server e rollback', { timeout: 90000 }, async function (t) {
  const fixture = seedFixture();
  const key = { keyId: 'v1', passphrase: 'passphrase-di-prova-uno' };
  const v1 = backup.createArtifact({
    state: fixture.state, files: fixture.files, appVersion: '5.199.0', createdAt: '2026-12-29T08:00:00.000Z'
  }, key);
  assert.equal(v1.ok, true, v1.error || '');

  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-backup-restore-'));
  const productionDir = path.join(base, 'produzione');
  const qaDir = path.join(base, 'qa');
  const occupiedDir = path.join(base, 'occupata');
  fs.mkdirSync(productionDir, { recursive: true });
  fs.mkdirSync(occupiedDir, { recursive: true });
  fs.writeFileSync(path.join(productionDir, 'state.json'), JSON.stringify({ marker: 'produzione da non toccare' }));
  fs.writeFileSync(path.join(occupiedDir, 'state.json'), JSON.stringify(fixture.state));
  let child = null;
  let childDone = null;
  function stopChild() {
    if (!child) return Promise.resolve();
    if (child.exitCode != null || child.signalCode != null) return childDone || Promise.resolve();
    childDone = once(child, 'exit');
    child.kill('SIGTERM');
    return childDone;
  }
  t.after(async function () {
    await stopChild();
    fs.rmSync(base, { recursive: true, force: true });
  });

  /* La cartella della produzione non si tocca, nemmeno per errore. */
  const onProduction = await backup.restoreArtifact(v1.buffer, Object.assign({}, key, {
    targetDir: productionDir, forbiddenDir: productionDir
  }));
  assert.equal(onProduction.ok, false);
  assert.equal(onProduction.code, 'target-not-isolated');
  assert.equal(JSON.parse(fs.readFileSync(path.join(productionDir, 'state.json'), 'utf8')).marker, 'produzione da non toccare');

  const insideProduction = path.join(productionDir, 'qa');
  const nested = await backup.restoreArtifact(v1.buffer, Object.assign({}, key, {
    targetDir: insideProduction, forbiddenDir: productionDir
  }));
  assert.equal(nested.ok, false);
  assert.equal(nested.code, 'target-not-isolated');

  const notEmpty = await backup.restoreArtifact(v1.buffer, Object.assign({}, key, {
    targetDir: occupiedDir, forbiddenDir: productionDir
  }));
  assert.equal(notEmpty.ok, false);
  assert.equal(notEmpty.code, 'target-not-empty');

  /* Ripristino su cartella QA nuova: archivio e file coerenti. */
  const restored = await backup.restoreArtifact(v1.buffer, Object.assign({}, key, {
    targetDir: qaDir, forbiddenDir: productionDir
  }));
  assert.equal(restored.ok, true, restored.error || '');
  assert.equal(restored.filesWritten, 1);
  assert.equal(restored.preRestore, '');
  const qaState = JSON.parse(fs.readFileSync(path.join(qaDir, 'state.json'), 'utf8'));
  assert.equal(qaState.athletes.length, fixture.state.athletes.length);
  assert.equal(qaState.foods.length, fixture.state.foods.length);
  assert.equal(qaState.athletes[0].attachments[0].store, 'file', 'in QA l’allegato si legge da disco');
  assert.equal(qaState.athletes[0].attachments[0].ref, fixture.ref);
  const fileInQa = path.join(qaDir, 'attachments', fixture.ref);
  assert.ok(fs.existsSync(fileInQa), 'file dell’allegato ripristinato');
  assert.deepEqual(fs.readFileSync(fileInQa), fixture.bytes, 'byte identici');
  assert.equal(sha(fs.readFileSync(fileInQa)), qaState.athletes[0].attachments[0].sha256, 'impronta coerente con il database');
  const readBack = attachmentsBook.readLocal(qaState.athletes[0].attachments[0], { env: { DATA_DIR: qaDir } });
  assert.equal(readBack.ok, true);
  assert.deepEqual(readBack.buffer, fixture.bytes);
  const report = JSON.parse(fs.readFileSync(path.join(qaDir, 'restore-report.json'), 'utf8'));
  assert.equal(report.ok, true);
  assert.equal(report.backup.counts.files, 1);
  assert.equal(report.preRestore, null);

  /* L'istanza QA ripristinata parte isolata, senza Supabase e senza job esterni. */
  const port = portPick();
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      TZ: 'Europe/Rome',
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      FC_LOCAL_ONLY: '1',
      DATA_DIR: qaDir,
      COACH_PASSWORD: crypto.randomBytes(18).toString('hex'),
      ADMIN_PASSWORD: crypto.randomBytes(18).toString('hex'),
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: '',
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
      TELEGRAM_BOT_TOKEN: ''
    },
    stdio: 'ignore'
  });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady('http://127.0.0.1:' + port)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server QA terminato durante l’avvio');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  const ready = await fetch('http://127.0.0.1:' + port + '/readyz');
  assert.equal(ready.status, 200, 'l’istanza QA ripristinata risponde pronta');
  await stopChild();

  /* Backup successivo (v2): cambia un nome e il contenuto dell'allegato. */
  const v2State = JSON.parse(JSON.stringify(fixture.state));
  v2State.athletes[0].name = 'Nome Dopo Il Ripristino';
  const v2Bytes = Buffer.from('%PDF-1.4 contenuto cambiato dopo il primo backup\n', 'utf8');
  v2State.athletes[0].attachments[0].bytes = v2Bytes.length;
  v2State.athletes[0].attachments[0].sha256 = sha(v2Bytes);
  const v2 = backup.createArtifact({
    state: v2State,
    files: [{ ref: fixture.ref, mime: 'application/pdf', data: v2Bytes }],
    appVersion: '5.199.0',
    createdAt: '2026-12-30T08:00:00.000Z'
  }, key);
  assert.equal(v2.ok, true);
  const upgraded = await backup.restoreArtifact(v2.buffer, Object.assign({}, key, {
    targetDir: qaDir, forbiddenDir: productionDir, allowExisting: true
  }));
  assert.equal(upgraded.ok, true, upgraded.error || '');
  assert.ok(upgraded.preRestore && fs.existsSync(upgraded.preRestore), 'copia pre-ripristino salvata');
  const afterV2 = JSON.parse(fs.readFileSync(path.join(qaDir, 'state.json'), 'utf8'));
  assert.equal(afterV2.athletes[0].name, 'Nome Dopo Il Ripristino');
  assert.deepEqual(fs.readFileSync(path.join(qaDir, 'attachments', fixture.ref)), v2Bytes);

  /* Rollback: si ripristina la copia pre-ripristino e tornano archivio e file di prima. */
  const rollback = await backup.restoreArtifact(fs.readFileSync(upgraded.preRestore, 'utf8'), Object.assign({}, key, {
    targetDir: qaDir, forbiddenDir: productionDir, allowExisting: true
  }));
  assert.equal(rollback.ok, true, rollback.error || '');
  const afterRollback = JSON.parse(fs.readFileSync(path.join(qaDir, 'state.json'), 'utf8'));
  assert.equal(afterRollback.athletes[0].name, fixture.state.athletes[0].name, 'archivio tornato a prima');
  assert.deepEqual(fs.readFileSync(path.join(qaDir, 'attachments', fixture.ref)), fixture.bytes, 'allegato tornato a prima');
  assert.deepEqual(fs.readFileSync(path.join(productionDir, 'state.json'), 'utf8').toString(), JSON.stringify({ marker: 'produzione da non toccare' }), 'la produzione non è cambiata');
});

test('riga di comando: pack, verify, restore e rotate con portachiavi cifrato', function () {
  const fixture = syntheticFixture();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-backup-cli-'));
  try {
    const bundlePath = path.join(dir, 'bundle.json');
    fs.writeFileSync(bundlePath, JSON.stringify({
      state: fixture.state,
      files: fixture.files.map(function (file) { return { ref: file.ref, mime: file.mime, data: file.data.toString('base64') }; })
    }));
    const keysPath = path.join(dir, 'keys.json');
    fs.writeFileSync(keysPath, JSON.stringify({ v1: 'passphrase-di-prova-uno', v2: 'passphrase-di-prova-due' }), { mode: 0o600 });
    const artifact = path.join(dir, 'backup.fuelbackup');
    const rotated = path.join(dir, 'backup-v2.fuelbackup');
    const qaDir = path.join(dir, 'qa');
    const run = function (args, env) {
      const result = spawnSync(process.execPath, [path.join(root, 'scripts', 'independent-backup.js')].concat(args), {
        cwd: root, env: Object.assign({ PATH: process.env.PATH }, env || {}), encoding: 'utf8'
      });
      return { code: result.status, out: result.stdout, err: result.stderr };
    };

    const packed = run(['pack', '--bundle', bundlePath, '--out', artifact, '--key-id', 'v1', '--keys-file', keysPath]);
    assert.equal(packed.code, 0, packed.err);
    assert.equal(JSON.parse(packed.out).ok, true);
    assert.ok(fs.existsSync(artifact));

    const verified = run(['verify', '--in', artifact, '--key-id', 'v1', '--keys-file', keysPath]);
    assert.equal(verified.code, 0, verified.err);
    assert.equal(JSON.parse(verified.out).ok, true);

    const keysOnlyV2 = path.join(dir, 'keys-v2.json');
    fs.writeFileSync(keysOnlyV2, JSON.stringify({ v2: 'passphrase-di-prova-due' }), { mode: 0o600 });
    const wrong = run(['verify', '--in', artifact, '--keys-file', keysOnlyV2]);
    assert.notEqual(wrong.code, 0, 'con una chiave non autorizzata la verifica fallisce');
    assert.equal(JSON.parse(wrong.err).code, 'key-unknown');

    const missing = run(['verify', '--in', path.join(dir, 'non-esiste.fuelbackup'), '--keys-file', keysPath]);
    assert.notEqual(missing.code, 0);
    assert.equal(JSON.parse(missing.err).code, 'backup-missing');

    const restored = run(['restore', '--in', artifact, '--target', qaDir, '--keys-file', keysPath]);
    assert.equal(restored.code, 0, restored.err);
    assert.ok(fs.existsSync(path.join(qaDir, 'state.json')));
    assert.deepEqual(fs.readFileSync(path.join(qaDir, 'attachments', 'a_sintetico/att_syn1.pdf')), fixture.pdf);

    const rotatedRun = run(['rotate', '--in', artifact, '--out', rotated, '--keys-file', keysPath,
      '--new-key-id', 'v2', '--new-passphrase-env', 'NEW_KEY_PASS'], { NEW_KEY_PASS: 'passphrase-di-prova-due' });
    assert.equal(rotatedRun.code, 0, rotatedRun.err);
    assert.equal(JSON.parse(rotatedRun.out).summary.keyId, 'v2');
    const newVerify = run(['verify', '--in', rotated, '--key-id', 'v2', '--keys-file', keysPath]);
    assert.equal(newVerify.code, 0, newVerify.err);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('HTTP: il bundle per il backup indipendente chiede il token tecnico e restituisce archivio e file', { timeout: 90000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-backup-http-'));
  const port = portPick();
  const token = crypto.randomBytes(18).toString('hex');
  const env = {
    PATH: process.env.PATH,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: dir,
    BACKUP_TOKEN: token,
    COACH_PASSWORD: crypto.randomBytes(18).toString('hex'),
    ADMIN_PASSWORD: crypto.randomBytes(18).toString('hex'),
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  let child;
  t.after(async function () {
    if (child && child.exitCode == null && child.signalCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady('http://127.0.0.1:' + port)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  const url = 'http://127.0.0.1:' + port + '/api/ops/backup-bundle';
  const noToken = await fetch(url);
  assert.equal(noToken.status, 403);
  const wrongToken = await fetch(url, { headers: { 'x-backup-token': 'sbagliato' } });
  assert.equal(wrongToken.status, 403);
  const response = await fetch(url, { headers: { 'x-backup-token': token } });
  assert.equal(response.status, 200);
  const bundle = await response.json();
  assert.equal(bundle.ok, true);
  assert.ok(Array.isArray(bundle.state.athletes) && bundle.state.athletes.length > 0);
  assert.ok(Array.isArray(bundle.files));
  assert.equal(typeof bundle.state.schemaVersion, 'number');
  assert.equal(JSON.stringify(bundle).includes(token), false, 'il token tecnico non entra nel bundle');
});

test('statico: modulo, rotta, script, workflow, documento e versione', function () {
  const server = read('server.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  const workflow = read('.github/workflows/backup.yml');
  const doc = read('Docs/BACKUP-INDIPENDENTE.md');
  const kit = read('backup-kit.js');

  assert.match(server, /require\('\.\/backup-kit\.js'\)/);
  assert.match(server, /pathname === '\/api\/ops\/backup-bundle'/);
  assert.match(server, /ops\.backup-bundle/);
  assert.match(server, /collectBackupFiles/);
  assert.match(docker, /segments\.js backup-kit\.js/);
  assert.ok(pkg.scripts.check.includes('backup-kit.js'));
  assert.ok(pkg.scripts.check.includes('scripts/independent-backup.js'));
  assert.match(kit, /function createArtifact\(/);
  assert.match(kit, /function openArtifact\(/);
  assert.match(kit, /function verifyArtifact\(/);
  assert.match(kit, /function rotateArtifact\(/);
  assert.match(kit, /function collectBackupFiles\(/);
  assert.match(kit, /function assessBackups\(/);
  assert.match(kit, /function restoreArtifact\(/);
  assert.match(read('scripts/independent-backup.js'), /commandPack\(/);
  assert.match(read('scripts/independent-backup.js'), /commandRestore\(/);

  assert.match(workflow, /\/api\/ops\/backup-bundle/);
  assert.match(workflow, /scripts\/independent-backup\.js pack/);
  assert.match(workflow, /scripts\/independent-backup\.js verify/);
  assert.match(workflow, /scripts\/independent-backup\.js restore/);
  assert.match(workflow, /retention-days: 30/);
  assert.match(workflow, /SUPABASE_BACKUP_PASSPHRASE/);

  assert.match(doc, /destinazione/i);
  assert.match(doc, /retention|conservazione/i);
  assert.match(doc, /frequenza/i);
  assert.match(doc, /integrità/i);
  assert.match(doc, /rotazione/i);
  assert.match(doc, /RPO/i);
  assert.match(doc, /RTO/i);
  assert.match(doc, /separazione/i);
  assert.match(doc, /QA isolata/i);
  assert.match(doc, /rollback/i);
  assert.match(doc, /nessun dato sanitario reale/i);
  assert.match(doc, /rischi residui/i);
  assert.match(doc, /nessun account|senza creare account/i);
  assert.match(doc, /\/api\/ops\/backup-bundle/);

  assert.match(read('README.md'), /backup indipendent|backup cifrat.*indipend|indipend.*cifrat/i);
  assert.match(read('PRIVACY.md'), /backup indipendent|backup cifrat.*indipend|indipend.*cifrat/i);
  assert.match(read('Docs/ADMIN.md'), /BACKUP-INDIPENDENTE|backup indipendent/i);
  assert.match(read('Docs/RUNBOOK.md'), /BACKUP-INDIPENDENTE|backup indipendent/i);
  assert.match(read('Docs/API.md'), /\/api\/ops\/backup-bundle/);
  assert.match(read('audit/MATRIX.md'), /\/api\/ops\/backup-bundle/);
  const version = pkg.version;
  const escVersion = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + escVersion));
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(escVersion));
  assert.match(read('audit/STATE.md'), new RegExp(escVersion));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(escVersion));
  assert.match(read('WORKLOG.md'), new RegExp(escVersion));
});
