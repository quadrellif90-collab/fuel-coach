'use strict';
/* La soglia di copertura della build. Qui si prova la lettura del riepilogo di
   Node e il fatto che la soglia sia collegata al `Dockerfile`: senza la seconda
   prova, un giorno la riga potrebbe sparire dalla build e nessuno se ne accorge. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../scripts/coverage.js');

const root = path.join(__dirname, '..');

test('il riepilogo di Node si legge: percentuale e prove cadute', function () {
  const output = [
    '# tests 700',
    '# pass 700',
    '# fail 0',
    '# start of coverage report',
    '# all files | 41.2 | 55.6 | 38.4 |',
    '# end of coverage report'
  ].join('\n');
  const parsed = C.parse(output);
  assert.equal(parsed.percent, 41.2);
  assert.equal(parsed.failures, 0);
});

test('senza riepilogo non si inventa una percentuale', function () {
  assert.equal(C.parse('# tests 3\n# fail 0\n'), null);
  assert.equal(C.parse(''), null);
});

/* Da Node 24 il reporter usa `ℹ` al posto di `#` (F-053): con il solo `#` la
   soglia non veniva confrontata con niente e la build si fermava per un errore
   diverso, senza dire la percentuale. */
test('il riepilogo si legge anche nel formato nuovo di Node (ℹ)', function () {
  const output = [
    'ℹ tests 846',
    'ℹ pass 846',
    'ℹ fail 0',
    'ℹ start of coverage report',
    'ℹ all files | 85.47 | 69.61 | 89.27 |',
    'ℹ end of coverage report'
  ].join('\n');
  const parsed = C.parse(output);
  assert.equal(parsed.percent, 85.47);
  assert.equal(parsed.failures, 0);
});

test('la soglia di copertura ha una definizione sola, letta dalla build e dalla CI', function () {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /node scripts\/coverage\.js(?: |$)/m, 'la build non misura la copertura');
  /* Il numero non si passa da fuori: se stesse anche nella riga di comando
     sarebbe un secondo posto da tenere allineato. */
  assert.doesNotMatch(dockerfile, /node scripts\/coverage\.js \d+/, 'la build ripete la soglia');
  const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  assert.match(ci, /node scripts\/coverage\.js/, 'la CI non usa lo stesso script della build');
  assert.doesNotMatch(ci, /SOGLIA_COPERTURA=\d+/, 'la CI dichiara una soglia propria');
  /* La soglia esiste, ed è un numero vero: senza, lo script non avrebbe niente
     da confrontare e il controllo sarebbe decorativo. */
  const script = fs.readFileSync(path.join(root, 'scripts/coverage.js'), 'utf8');
  const declared = /DEFAULT_THRESHOLD = (\d+)/.exec(script);
  assert.ok(declared, 'lo script non dichiara una soglia');
  assert.ok(Number(declared[1]) > 0, 'la soglia deve essere sopra zero');
});



test('la riprova isolata riconosce i sottotest AI dal location e dal passo', function () {
  assert.equal(C.shouldRerunAI(
    ['approvare è l’unico punto in cui si scrive'],
    "location: '/app/test/ai-roles.test.js:159:13'",
    ''
  ), true);
  assert.equal(C.shouldRerunAI([], '', 'FUEL AI TEST STEP: approvare è l’unico punto in cui si scrive'), true);
  assert.equal(C.shouldRerunAI(['un’altra prova'], 'test/other.test.js:12:3', ''), false);
});
