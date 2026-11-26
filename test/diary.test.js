'use strict';

const test = require('node:test');
const assert = require('node:assert');
const diary = require('../diary.js');

const FOODS = [
  { id: 'f_pasta', name: 'Pasta di semola', cat: 'Carboidrati', kcal: 353, p: 11, c: 71, fat: 1.5, fiber: 3 },
  { id: 'f_riso', name: 'Riso bianco', cat: 'Carboidrati', kcal: 332, p: 7, c: 79, fat: 0.6, fiber: 1.2 },
  { id: 'f_banana', name: 'Banana', cat: 'Frutta', kcal: 89, p: 1.1, c: 22.8, fat: 0.3, fiber: 2.6 }
];

test('normalizeMeal accetta i nomi canonici senza badare alle maiuscole', function () {
  assert.strictEqual(diary.normalizeMeal('colazione'), 'Colazione');
  assert.strictEqual(diary.normalizeMeal('PRANZO'), 'Pranzo');
  assert.strictEqual(diary.normalizeMeal('Spuntino sera'), 'Spuntino sera');
});

test('normalizeMeal mappa i nomi storici e restituisce il fallback', function () {
  assert.strictEqual(diary.normalizeMeal('Merenda'), 'Spuntino pomeriggio');
  assert.strictEqual(diary.normalizeMeal('Spuntino'), 'Spuntino mattina');
  assert.strictEqual(diary.normalizeMeal('Durante'), 'Spuntino pomeriggio');
  assert.strictEqual(diary.normalizeMeal('Post attività'), 'Spuntino pomeriggio');
  assert.strictEqual(diary.normalizeMeal('sconosciuto'), '');
  assert.strictEqual(diary.normalizeMeal('', 'Cena'), 'Cena');
});

test('i pasti canonici sono sei', function () {
  assert.strictEqual(diary.MEALS.length, 6);
  diary.MEALS.forEach(function (meal) { assert.ok(diary.isCanonicalMeal(meal)); });
});

test('recompute ricalcola kcal e macro dalla grammatura', function () {
  const entry = { grams: 80, foodId: 'f_pasta', kcal: 0, p: 0, c: 0, fat: 0 };
  const out = diary.recompute(entry, FOODS[0]);
  assert.strictEqual(out.grams, 80);
  assert.strictEqual(out.kcal, 282);           // 353 * 0,8
  assert.strictEqual(out.p, 8.8);              // 11 * 0,8
  assert.strictEqual(out.c, 56.8);             // 71 * 0,8
  assert.strictEqual(out.fat, 1.2);            // 1,5 * 0,8
  assert.strictEqual(out.fiber, 2.4);          // 3 * 0,8
});

test('recompute usa i valori della voce quando l’alimento non è in libreria', function () {
  const entry = { grams: 100, kcal: 89, p: 1.1, c: 22.8, fat: 0.3 };
  const out = diary.recompute(entry, null, 200);
  assert.strictEqual(out.grams, 200);
  assert.strictEqual(out.kcal, 178);
  assert.strictEqual(out.c, 45.6);
});

test('recompute rifiuta grammature non valide', function () {
  assert.strictEqual(diary.recompute({ grams: 0 }, FOODS[0]), null);
  assert.strictEqual(diary.recompute({ grams: -5 }, FOODS[0]), null);
  assert.strictEqual(diary.recompute(null, FOODS[0]), null);
});

test('groupByMeal ordina i pasti e calcola i subtotali', function () {
  const logs = [
    { id: '1', meal: 'Cena', grams: 100, kcal: 300, p: 20, c: 10, fat: 15 },
    { id: '2', meal: 'Merenda', grams: 100, kcal: 100, p: 2, c: 18, fat: 1 },
    { id: '3', meal: 'Colazione', grams: 100, kcal: 200, p: 5, c: 30, fat: 4 },
    { id: '4', meal: 'Spuntino pomeriggio', grams: 50, kcal: 50, p: 1, c: 9, fat: 0.5 }
  ];
  const grouped = diary.groupByMeal(logs);
  assert.strictEqual(grouped.count, 4);
  assert.deepStrictEqual(grouped.groups.map(function (g) { return g.meal; }), diary.MEALS);
  const afternoon = grouped.groups[3];
  assert.strictEqual(afternoon.entries.length, 2);
  assert.strictEqual(afternoon.totals.kcal, 150);
  assert.strictEqual(afternoon.totals.p, 3);
  assert.strictEqual(grouped.totals.kcal, 650);
  assert.strictEqual(grouped.groups[0].totals.kcal, 200);
});

test('mapToLocal trova l’alimento con il nome più simile', function () {
  const match = diary.mapToLocal({ foodName: 'Pasta di semola cotta' }, FOODS);
  assert.ok(match.food);
  assert.strictEqual(match.food.id, 'f_pasta');
  assert.strictEqual(match.ambiguous, false);
});

test('mapToLocal segnala come ambiguo ciò che non assomiglia a nulla', function () {
  const match = diary.mapToLocal({ foodName: 'Cheeseburger doppio bacon' }, FOODS);
  assert.strictEqual(match.food, null);
  assert.strictEqual(match.ambiguous, true);
});

test('migrateUsdaEntries mappa le voci riconoscibili e marca le altre', function () {
  const state = {
    athletes: [{
      foodLog: [
        { id: 'a', foodName: 'Pasta di semola', grams: 100, kcal: 353, p: 11, c: 71, fat: 1.5, source: 'USDA FoodData Central' },
        { id: 'b', foodName: 'Cheeseburger doppio bacon', grams: 100, kcal: 500, p: 25, c: 30, fat: 30, source: 'USDA FoodData Central' }
      ]
    }]
  };
  const report = diary.migrateUsdaEntries(state, FOODS);
  assert.strictEqual(report.processed, 2);
  assert.strictEqual(report.mapped, 1);
  assert.strictEqual(report.review, 1);
  const [mapped, review] = state.athletes[0].foodLog;
  assert.strictEqual(mapped.foodId, 'f_pasta');
  assert.strictEqual(mapped.source, 'migrato da USDA');
  assert.ok(mapped.previous);
  assert.strictEqual(review.review, true);
  assert.strictEqual(review.foodName, 'Cheeseburger doppio bacon');
});

test('migrateUsdaEntries è reversibile', function () {
  const state = {
    athletes: [{
      foodLog: [{ id: 'a', foodName: 'Pasta di semola', grams: 100, kcal: 353, p: 11, c: 71, fat: 1.5, source: 'USDA FoodData Central' }]
    }]
  };
  diary.migrateUsdaEntries(state, FOODS);
  const migrated = state.athletes[0].foodLog[0];
  assert.strictEqual(migrated.foodId, 'f_pasta');
  const restored = diary.migrateUsdaEntries(state, FOODS, { reverse: true });
  assert.strictEqual(restored.restored, 1);
  const entry = state.athletes[0].foodLog[0];
  assert.strictEqual(entry.source, 'USDA FoodData Central');
  assert.strictEqual(entry.foodId, undefined);
});
