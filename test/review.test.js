'use strict';
/* Come è andata la seduta: sforzo percepito e sensazioni. Serve a chi non ha
   misuratori, e il valore 0 non è "nessuno sforzo": è un valore che non esiste. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching.js');

test('lo sforzo percepito va da 1 a 10, intero; il vuoto resta un dato mancante', function () {
  assert.equal(C.perceivedEffort(7), 7);
  assert.equal(C.perceivedEffort('9'), 9);
  assert.equal(C.perceivedEffort(''), null, 'il vuoto non è zero');
  assert.equal(C.perceivedEffort(null), null);
  assert.ok(Number.isNaN(C.perceivedEffort(0)), 'zero non è uno sforzo');
  assert.ok(Number.isNaN(C.perceivedEffort(11)));
  assert.ok(Number.isNaN(C.perceivedEffort(6.5)), 'mezzo punto non esiste');
  assert.ok(Number.isNaN(C.perceivedEffort('tanto')));
});

test('una seduta già avvenuta si registra con sforzo e sensazione', function () {
  const ok = C.cleanReview({ date: '2026-12-01', rpe: 8, feeling: 1, note: 'gambe buone' }, '2026-12-02');
  assert.ok(ok.value, ok.error || '');
  assert.equal(ok.value.rpe, 8);
  assert.equal(ok.value.feeling, 'bene');
  assert.equal(ok.value.note, 'gambe buone');
});

test('il futuro non è una seduta svolta', function () {
  const future = C.cleanReview({ date: '2026-12-05', rpe: 5 }, '2026-12-02');
  assert.ok(future.error);
  assert.ok(C.cleanReview({ date: 'ieri', rpe: 5 }, '2026-12-02').error, 'la data va scritta per intero');
});

test('senza sforzo e senza nota non c’è niente da registrare', function () {
  assert.ok(C.cleanReview({ date: '2026-12-01' }, '2026-12-02').error);
  assert.ok(C.cleanReview({ date: '2026-12-01', note: 'solo la nota' }, '2026-12-02').value, 'la nota basta');
});
