'use strict';
/* Le voci da servizi esterni si normalizzano in un modulo puro: le voci non
   valide si scartano e si contano, invece di far fallire tutto l'invio. */

const test = require('node:test');
const assert = require('node:assert/strict');
const I = require('../ingest.js');

const TODAY = '2026-12-02';

test('le voci valide passano, quelle senza calorie si scartano e si contano', function () {
  const cleaned = I.clean({
    entries: [
      { kcal: 520, meal: 'Pranzo', foodName: 'Pasta', grams: 120, p: 18.24, date: '2026-12-01' },
      { kcal: -5, meal: 'Cena' },
      { meal: 'Colazione' }
    ]
  }, { today: TODAY });
  assert.equal(cleaned.entries.length, 1);
  assert.deepEqual(cleaned.entries[0], {
    date: '2026-12-01', meal: 'Pranzo', foodName: 'Pasta', grams: 120,
    kcal: 520, p: 18.2, c: 0, fat: 0, source: 'ingest'
  });
  assert.equal(cleaned.skipped.entries, 2);
});

test('una data che non esiste diventa oggi, non una data inventata', function () {
  const cleaned = I.clean({ entries: [{ kcal: 100, date: 'ieri' }, { kcal: 100 }] }, { today: TODAY });
  assert.deepEqual(cleaned.entries.map(function (row) { return row.date; }), [TODAY, TODAY]);
  assert.equal(I.clean({ entries: [{ kcal: 100 }] }, { today: 'non-una-data' }).entries[0].date, '');
});

test('l’acqua accetta solo quantità positive e la grammatura distingue zero dal vuoto', function () {
  const cleaned = I.clean({
    water: [{ amount: 500 }, { amount: 0 }, { amount: -100 }],
    entries: [{ kcal: 10, grams: 0 }, { kcal: 10 }]
  }, { today: TODAY });
  assert.equal(cleaned.water.length, 1);
  assert.equal(cleaned.water[0].amount, 500);
  assert.equal(cleaned.skipped.water, 2);
  assert.equal(cleaned.entries[0].grams, 0, 'zero grammi è un valore, non un dato mancante');
  assert.equal(cleaned.entries[1].grams, null);
});

test('le attività hanno bisogno dell’identificativo e lo sport si normalizza', function () {
  const cleaned = I.clean({
    activities: [
      { id: 'x1', type: 'Ride', duration: 90 },
      { type: 'Ride' }
    ]
  }, { today: TODAY });
  assert.equal(cleaned.activities.length, 1);
  assert.equal(cleaned.activities[0].id, 'x1');
  assert.equal(cleaned.activities[0].source, 'ingest');
  assert.ok(cleaned.activities[0].sport, 'lo sport si normalizza dal tipo');
  assert.equal(cleaned.activities[0].duration, 90, 'gli altri campi arrivano come sono');
  assert.equal(cleaned.skipped.activities, 1);
});

test('i limiti per invio si fermano a 200, 60 e 50', function () {
  const many = function (n, make) { return Array.from({ length: n }, make); };
  const cleaned = I.clean({
    entries: many(250, function (_, i) { return { kcal: 10, foodName: 'Voce ' + i }; }),
    water: many(80, function (_, i) { return { amount: 100 + i }; }),
    activities: many(70, function (_, i) { return { id: 'a' + i }; })
  }, { today: TODAY });
  assert.equal(cleaned.entries.length, I.CAPS.entries);
  assert.equal(cleaned.water.length, I.CAPS.water);
  assert.equal(cleaned.activities.length, I.CAPS.activities);
  assert.equal(cleaned.skipped.entries, 50, 'le voci oltre il limite sono scartate, non ignorate in silenzio');
});

test('un corpo vuoto o rotto non è un errore: non aggiunge niente', function () {
  const empty = I.clean(null, { today: TODAY });
  assert.deepEqual(empty.entries, []);
  assert.deepEqual(empty.water, []);
  assert.deepEqual(empty.activities, []);
  assert.deepEqual(I.clean({ entries: 'niente' }).entries, []);
});
