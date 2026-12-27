'use strict';

/* L'artefatto di backup cifrato: si riapre solo con la passphrase autorizzata,
   segnala manomissioni e file mancanti, e dichiara quando è scaduto. Dati
   sintetici, nessuna informazione reale. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const artifact = require('../scripts/backup-artifact.js');

function sample() {
  return {
    schemaVersion: 18,
    athletes: [{ id: 'a1', name: 'Atleta Sintetico', weight: 68.4 }],
    foods: [{ id: 'f1', name: 'Alimento Sintetico' }],
    schemes: [{ id: 's1', name: 'Schema Sintetico' }]
  };
}

test('cifra e riapre lo snapshot con la stessa passphrase, senza dati in chiaro', function () {
  const at = Date.parse('2026-12-27T02:17:00Z');
  const made = artifact.encrypt(sample(), 'passphrase-di-prova-lunga', { at: at });
  assert.equal(made.ok, true);
  assert.equal(made.meta.format, artifact.FORMAT);
  assert.equal(made.meta.createdAt, '2026-12-27T02:17:00.000Z');
  assert.equal(made.meta.schemaVersion, 18);
  assert.deepEqual(made.meta.counts, { athletes: 1, foods: 1, schemes: 1 });
  assert.equal(made.text.indexOf('Atleta Sintetico'), -1, 'il contenuto non è in chiaro nell’artefatto');
  assert.equal(made.text.indexOf('68.4'), -1, 'nemmeno un valore personale è in chiaro');

  const opened = artifact.decrypt(made.text, 'passphrase-di-prova-lunga');
  assert.equal(opened.ok, true);
  assert.deepEqual(opened.snapshot, sample());
  assert.equal(opened.meta.digest, made.meta.digest);
  assert.ok(opened.meta.digest.length === 64);
});

test('una chiave sbagliata non apre l’artefatto e non stampa dati', function () {
  const made = artifact.encrypt(sample(), 'passphrase-autorizzata');
  const wrong = artifact.decrypt(made.text, 'passphrase-sbagliata');
  assert.equal(wrong.ok, false);
  assert.match(wrong.error, /decifratura non riuscita/);
  assert.equal(artifact.decrypt(made.text, '').ok, false);
  assert.equal(artifact.encrypt(sample(), '').ok, false);
  assert.equal(artifact.encrypt(null, 'passphrase-autorizzata').ok, false);
});

test('file mancante, corrotto o manomesso non passa la verifica', function () {
  assert.equal(artifact.decrypt('', 'passphrase-autorizzata').error, 'artefatto mancante');
  assert.match(artifact.decrypt('non-json', 'passphrase-autorizzata').error, /JSON non valido/);
  assert.equal(artifact.decrypt('{"meta":{}}', 'passphrase-autorizzata').error, 'artefatto incompleto');

  const made = artifact.encrypt(sample(), 'passphrase-autorizzata');
  const envelope = JSON.parse(made.text);
  const bytes = Buffer.from(envelope.ciphertext, 'base64');
  bytes[0] = bytes[0] ^ 0xff;
  const tampered = JSON.parse(made.text);
  tampered.ciphertext = bytes.toString('base64');
  const corrupted = artifact.decrypt(JSON.stringify(tampered), 'passphrase-autorizzata');
  assert.equal(corrupted.ok, false);
  assert.match(corrupted.error, /decifratura non riuscita/);

  const metaTampered = JSON.parse(made.text);
  metaTampered.meta.counts.athletes = 999;
  const changed = artifact.decrypt(JSON.stringify(metaTampered), 'passphrase-autorizzata');
  assert.equal(changed.ok, false, 'il manifest è autenticato con AES-GCM');
});

test('un artefatto oltre la conservazione dichiarata risulta scaduto', function () {
  const at = Date.parse('2026-12-01T00:00:00Z');
  const made = artifact.encrypt(sample(), 'passphrase-di-prova-lunga', { at: at });
  assert.equal(artifact.isExpired(made.meta, Date.parse('2026-12-20T00:00:00Z'), 30), false);
  assert.equal(artifact.isExpired(made.meta, Date.parse('2027-01-05T00:00:00Z'), 30), true);
  assert.equal(artifact.isExpired(made.meta, Date.parse('2027-01-05T00:00:00Z')), true);
  assert.equal(artifact.isExpired({}, Date.now()), true);
});

test('il formato dichiara il manifest canonico e l’impronta del contenuto', function () {
  const made = artifact.encrypt(sample(), 'passphrase-di-prova-lunga', { at: 1700000000000 });
  const canonical = artifact.canonicalMeta(made.meta);
  assert.match(canonical, /"format":"fuel-coach-backup-v1"/);
  assert.match(canonical, /"athletes":1/);
  assert.match(artifact.sha256(Buffer.from('prova')), /^[a-f0-9]{64}$/);
  assert.equal(artifact.sha256(Buffer.from('prova')), artifact.sha256(Buffer.from('prova')));
});

test('la riga di comando del workflow cifra, decifra e rifiuta la chiave sbagliata', function () {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-backup-artifact-'));
  try {
    const input = path.join(dir, 'state.json');
    const encrypted = path.join(dir, 'backup.json.enc');
    const restored = path.join(dir, 'restored.json');
    fs.writeFileSync(input, JSON.stringify(sample()));
    const script = path.join(__dirname, '..', 'scripts', 'backup-artifact.js');
    function run(args, passphrase) {
      return spawnSync(process.execPath, [script].concat(args), {
        encoding: 'utf8',
        env: Object.assign({}, process.env, { SUPABASE_BACKUP_PASSPHRASE: passphrase || '' })
      });
    }
    const made = run(['encrypt', input, encrypted], 'passphrase-cli-sintetica');
    assert.equal(made.status, 0, made.stderr);
    assert.match(made.stdout, /Artefatto cifrato: schema 18/);
    assert.match(made.stdout, /atleti 1/);
    const opened = run(['decrypt', encrypted, restored], 'passphrase-cli-sintetica');
    assert.equal(opened.status, 0, opened.stderr);
    assert.deepEqual(JSON.parse(fs.readFileSync(restored, 'utf8')), sample());
    const wrong = run(['decrypt', encrypted, restored], 'passphrase-sbagliata');
    assert.notEqual(wrong.status, 0);
    assert.match(wrong.stderr, /decifratura non riuscita/);
    const noKey = run(['encrypt', input, encrypted], '');
    assert.notEqual(noKey.status, 0);
    assert.match(noKey.stderr, /SUPABASE_BACKUP_PASSPHRASE mancante/);
    const badCommand = run(['inventato', input, encrypted], 'passphrase-cli-sintetica');
    assert.notEqual(badCommand.status, 0);
    assert.match(badCommand.stderr, /comando sconosciuto/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
