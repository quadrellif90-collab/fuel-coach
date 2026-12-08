'use strict';
/* Il pacchetto per la vendita si controlla prima di consegnarlo: il controllo
   legge l'immagine, la versione, lo schema, le guide e cerca chiavi in chiaro. */
const test = require('node:test');
const assert = require('node:assert');
const P = require('../scripts/package.js');

test('il pacchetto è completo e coerente, e lo dice', function () {
  const result = P.check();
  const failed = result.checks.filter(function (row) { return !row.ok; });
  assert.deepEqual(failed.map(function (row) { return row.id + ': ' + row.detail; }), [], 'controlli caduti');
  assert.ok(result.ok);
  assert.ok(result.files >= 40, 'l’immagine copre i file del programma: ' + result.files);
  assert.ok(result.docs >= 8, 'le guide del cliente ci sono: ' + result.docs);
  assert.ok(result.tests >= 40, 'le prove del pacchetto ci sono: ' + result.tests);
  const text = P.manifest(result);
  assert.match(text, /Pacchetto Fuel Coach/);
  assert.match(text, /Docs\/CONSEGNA\.md/, 'il pacchetto rimanda al passo per il cliente');
});

test('un file che l’immagine copia e non esiste rende incompleto il pacchetto', function () {
  const result = P.check({ files: ['server.js', 'file_che_non_esiste.js'] });
  assert.equal(result.ok, false);
  const row = result.checks.filter(function (item) { return item.id === 'file'; })[0];
  assert.match(row.detail, /file_che_non_esiste/);
});

test('una chiave in chiaro si riconosce, un valore vuoto no', function () {
  /* Il valore finto si compone qui: scritto intero, la scansione dei segreti
     (nella build e nella CI) lo troverebbe in questo file — è un esempio, non
     una chiave, ma ha esattamente la forma di una. */
  assert.equal(P.secretFound('COACH_PASSWORD=' + 'una-password-lunga-1234'), true);
  assert.equal(P.secretFound('-'.repeat(5) + 'BEGIN ' + 'RSA ' + 'PRIVATE ' + 'KEY' + '-'.repeat(5)), true);
  assert.equal(P.secretFound('COACH_PASSWORD='), false, 'un valore vuoto in .env.example non è un segreto');
  assert.equal(P.secretFound('la chiave FC_SECRET_KEY non è impostata'), false);
  assert.equal(P.secretFound('`AI_API_KEY`, `AI_MODEL` e `AI_BASE_URL`'), false);
});
