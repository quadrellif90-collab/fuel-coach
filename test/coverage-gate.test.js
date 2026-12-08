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

test('la build esegue la soglia di copertura prima di pubblicare', function () {
  const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
  assert.match(dockerfile, /node scripts\/coverage\.js (\d+)/, 'la build non misura la copertura');
  const declared = Number(/node scripts\/coverage\.js (\d+)/.exec(dockerfile)[1]);
  /* La soglia dichiarata dalla build e quella del workflow sono la stessa cosa:
     due numeri diversi sarebbero due verità. */
  const ci = fs.readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');
  const workflow = /SOGLIA_COPERTURA=(\d+)/.exec(ci);
  assert.ok(workflow, 'il workflow non dichiara la soglia');
  assert.equal(declared, Number(workflow[1]), 'la soglia della build e quella della CI devono coincidere');
});
