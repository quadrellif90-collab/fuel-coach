'use strict';
/* Baratto alimentare: la stessa energia, un altro alimento. La grammatura si
   calcola dalle calorie per 100 g, non si sceglie a occhio. */

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../nutrition.js');

const foods = [
  { id: 'f1', name: 'Pasta', category: 'Cereali', kcal: 350 },
  { id: 'f2', name: 'Riso', category: 'Cereali', kcal: 130 },
  { id: 'f3', name: 'Pane', category: 'Cereali', kcal: 270 },
  { id: 'f4', name: 'Petto di pollo', category: 'Carne', kcal: 165 },
  { id: 'f5', name: 'Senza valori', category: 'Cereali' }
];

test('l’alternativa tiene le calorie della porzione, arrotondata a 5 g', function () {
  const found = N.equivalents(foods[0], foods, { grams: 100 });
  assert.equal(found.error, undefined);
  assert.equal(found.from.kcal, 350, 'la porzione di partenza vale 350 kcal');
  const rice = found.items.filter(function (row) { return row.id === 'f2'; })[0];
  assert.equal(rice.grams, 270, '350 kcal di riso sono 270 g');
  assert.equal(rice.kcal, 351, 'le calorie dell’alternativa restano vicine');
  assert.ok(!found.items.some(function (row) { return row.id === 'f1'; }), 'l’alimento di partenza non è un’alternativa di sé');
  assert.ok(!found.items.some(function (row) { return row.id === 'f5'; }), 'senza calorie non si propone');
});

test('la stessa categoria vale per impostazione, e si può allargare', function () {
  const strict = N.equivalents(foods[0], foods, { grams: 100 });
  assert.ok(!strict.items.some(function (row) { return row.id === 'f4'; }), 'la carne non è nel baratto dei cereali');
  const wide = N.equivalents(foods[0], foods, { grams: 100, sameCategory: false });
  assert.ok(wide.items.some(function (row) { return row.id === 'f4'; }), 'allargando compare');
});

test('un alimento di partenza senza calorie non produce alternative', function () {
  const found = N.equivalents({ id: 'x', name: 'Mistero', kcal: 0 }, foods);
  assert.ok(found.error);
  assert.deepEqual(found.items, []);
  assert.deepEqual(N.equivalents(null, foods).items, []);
});

test('il limite taglia l’elenco, non la correttezza della grammatura', function () {
  const many = [];
  for (let i = 0; i < 20; i += 1) many.push({ id: 'x' + i, name: 'Cereale ' + i, category: 'Cereali', kcal: 100 + i });
  const found = N.equivalents(foods[0], many, { grams: 100, limit: 3 });
  assert.equal(found.items.length, 3);
  found.items.forEach(function (row) {
    assert.ok(row.grams >= 5 && row.grams <= 2000);
    assert.equal(row.grams % 5, 0, 'sempre a passi di 5 g');
  });
});
