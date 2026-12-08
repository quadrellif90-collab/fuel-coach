'use strict';
/* La scansione dei segreti gira nella build: se trova una chiave, il deploy non
   parte. Qui si prova che riconosca le forme vere, che non si spaventi per una
   costante che legge `process.env`, e che il repository sia pulito. I valori
   finti si compongono a runtime: scritti interi, questa prova sarebbe il primo
   segreto trovato dalla scansione stessa. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../scripts/secrets-check.js');

function withFiles(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-secrets-'));
  Object.keys(files).forEach(function (name) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), files[name]);
  });
  try { return S.scan({ root: dir }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('una chiave in chiaro viene trovata, con file e riga', function () {
  const found = withFiles({ 'config.js': 'const key = "' + 'sk-' + 'A'.repeat(24) + '";\n' });
  assert.equal(found.ok, false);
  assert.equal(found.findings[0].file, 'config.js');
  assert.equal(found.findings[0].line, 1);
  assert.equal(found.findings[0].id, 'chiave-nuda');
});

test('un token JWT e una chiave privata si riconoscono', function () {
  /* Il JWT finto si compone a runtime: nel sorgente i tre pezzi non stanno
     uniti, quindi questa prova non diventa essa stessa un segreto trovato. */
  const jwt = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTY3ODkwIn0', 'firma-finta'].join('.');
  assert.equal(withFiles({ 'a.json': '"' + jwt + '"\n' }).ok, false);
  assert.equal(withFiles({ 'b.txt': '-----BEGIN ' + 'RSA ' + 'PRIVATE ' + 'KEY-----\n' }).ok, false);
  /* Il solo marcatore non è un token: i file che descrivono la forma non si
     segnalano da soli. */
  assert.equal(withFiles({ 'c.yml': 'grep -E ' + "'eyJhbGciOi'" + '\n' }).ok, true);
});

test('un valore letterale su un nome sensibile si trova, la lettura da env no', function () {
  const planted = withFiles({ 'app.js': 'const COACH_PASSWORD = "' + 'x'.repeat(16) + '";\n' });
  assert.equal(planted.ok, false);
  assert.equal(planted.findings[0].id, 'assegnazione');
  /* Il codice vero legge dall'ambiente: non è un segreto e non va segnalato. */
  const reading = withFiles({ 'app.js': 'const COACH_PASSWORD = process.env.COACH_PASSWORD;\n' });
  assert.equal(reading.ok, true, 'leggere una variabile d’ambiente non è una fuga');
  const empty = withFiles({ '.env.example': 'COACH_PASSWORD=\n' });
  assert.equal(empty.ok, true, 'un valore vuoto non è un segreto');
});

test('i file che non sono sorgente non si scansionano', function () {
  const found = withFiles({
    'node_modules/x/index.js': 'sk-' + 'B'.repeat(24) + '\n',
    'data/state.json': '{"key":"' + 'sk-' + 'C'.repeat(24) + '"}'
  });
  assert.equal(found.ok, true, 'dipendenze e archivio locale non sono il repository');
});

test('il repository non contiene segreti', function () {
  const result = S.scan();
  assert.deepEqual(result.findings.map(function (row) { return row.file + ':' + row.line + ' (' + row.id + ')'; }), []);
  assert.ok(result.scanned > 40, 'file scansionati: ' + result.scanned);
});
