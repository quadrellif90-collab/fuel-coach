'use strict';
/* Allergeni: l'app dice cosa risulta dichiarato e cosa non lo dichiara. Non è
   una diagnosi e non sostituisce l'etichetta: quello che non si sa si elenca a
   parte, invece di rassicurare. */

const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../nutrition.js');
const A = require('../ai.js');

const scheme = {
  id: 's1',
  name: 'Intenso',
  load: 'intenso',
  meals: [
    { name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }, { foodId: 'f2', grams: 80 }] },
    { name: 'Cena', items: [{ foodId: 'f3', grams: 50 }] }
  ]
};
const foods = [
  { id: 'f1', name: 'Pasta', allergens: 'glutine', kcal: 350, p: 12, c: 70, fat: 2 },
  { id: 'f2', name: 'Yogurt greco', allergens: 'lattosio', kcal: 60, p: 10, c: 4, fat: 0.5 },
  { id: 'f3', name: 'Riso', kcal: 350, p: 7, c: 78, fat: 1 }
];

test('il conflitto dice quale alimento contiene l’allergene e in quale pasto', function () {
  const found = N.allergenConflicts(scheme, foods, ['Glutine']);
  assert.deepEqual(found.allergens, ['glutine'], 'il nome si normalizza');
  assert.deepEqual(found.rows.map(function (row) { return row.name + ' ' + row.meal; }), ['Pasta Pranzo']);
});

test('un alimento che non dichiara allergeni non è una garanzia: si elenca a parte', function () {
  const found = N.allergenConflicts(scheme, foods, ['glutine']);
  assert.deepEqual(found.unknown, ['Riso'], 'su questo l’app non può dire niente');
});

test('senza allergeni dichiarati non si segnala niente, e i doppioni si tolgono', function () {
  assert.deepEqual(N.allergenConflicts(scheme, foods, []).rows, []);
  assert.deepEqual(N.normalizeAllergens([' Glutine ', 'glutine', '', 'lattosio']), ['glutine', 'lattosio']);
  assert.deepEqual(N.normalizeAllergens('glutine'), [], 'un valore non è un elenco');
});

test('l’assistente non propone un alimento con un allergene dell’atleta', function () {
  const state = {
    foods: foods.slice(),
    schemes: [],
    athletes: [{ id: 'a1', name: 'Anna', allergens: ['glutine'] }]
  };
  const context = A.buildContext(state, state.athletes[0], 'nutrition');
  assert.deepEqual(context.allergens, ['glutine']);
  const messages = A.buildMessages({ domain: 'nutrition', brief: 'pranzo', context: context });
  assert.match(messages[1].content, /Allergeni dichiarati dall'atleta: glutine/);
  const answer = JSON.stringify({
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }, { foodId: 'f2', grams: 100 }] }]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.deepEqual(parsed.value.meals[0].items.map(function (item) { return item.foodId; }), ['f2'], 'la pasta resta fuori');
  assert.deepEqual(parsed.allergens, ['Pasta (glutine)'], 'lo scarto è dichiarato, non silenzioso');
});

test('un alimento nuovo senza allergene dichiarato non viene bloccato', function () {
  const state = { foods: foods.slice(), schemes: [], athletes: [{ id: 'a1', name: 'Anna', allergens: ['sesamo'] }] };
  const context = A.buildContext(state, state.athletes[0], 'nutrition');
  const answer = JSON.stringify({
    newFoods: [{ key: 'quinoa', name: 'Quinoa', kcal: 366, p: 14, c: 64, fat: 6 }],
    meals: [{ name: 'Pranzo', items: [{ foodId: 'new:quinoa', grams: 100 }] }]
  });
  const parsed = A.parseProposal(answer, { domain: 'nutrition', context: context });
  assert.ok(parsed.value, parsed.error || '');
  assert.deepEqual(parsed.allergens, []);
});
