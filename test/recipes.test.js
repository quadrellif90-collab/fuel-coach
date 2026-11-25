/* Unit test per il catalogo ricette, il calcolo dei macro e il generatore.
   Run: node --test test/recipes.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const recipes = require('../recipes.js');
const seed = require('../data.js');

const FOODS = seed.DEFAULT_FOODS;

test('catalogo: ogni ricetta usa alimenti esistenti e ha almeno due ingredienti', function () {
  const ids = new Set(FOODS.map(function (f) { return f.id; }));
  const list = recipes.defaultRecipes();
  assert.ok(list.length >= 20, 'il catalogo deve essere utile da subito (' + list.length + ' ricette)');
  list.forEach(function (recipe) {
    assert.ok(recipe.id && recipe.name, 'ricetta senza nome o id');
    assert.ok(recipes.MEALS.indexOf(recipe.meal) >= 0, 'pasto non riconosciuto: ' + recipe.meal);
    assert.ok(recipe.ingredients.length >= 2, recipe.name + ' ha troppi pochi ingredienti');
    assert.ok(recipe.instructions.length > 20, recipe.name + ' non ha un procedimento');
    recipe.ingredients.forEach(function (ing) {
      assert.ok(ids.has(ing.foodId), recipe.name + ' usa un alimento inesistente: ' + ing.foodId);
      assert.ok(ing.grams > 0, recipe.name + ' ha grammature non valide');
    });
  });
});

test('catalogo: gli identificativi delle ricette sono unici', function () {
  const ids = recipes.defaultRecipes().map(function (r) { return r.id; });
  assert.strictEqual(ids.length, new Set(ids).size);
});

test('computeMacros: somma gli ingredienti e calcola la porzione', function () {
  const recipe = {
    servings: 2,
    ingredients: [
      { foodId: 'f_pasta', grams: 100 },
      { foodId: 'f_pollo', grams: 200 }
    ]
  };
  const macros = recipes.computeMacros(recipe, FOODS);
  /* pasta 353 kcal/100 g + pollo 165 kcal/100 g × 2 */
  assert.strictEqual(macros.kcal, 683);
  assert.strictEqual(macros.perServing.kcal, 342);
  assert.ok(macros.p > 50, 'le proteine devono contare entrambi gli ingredienti');
});

test('computeMacros: ingredienti esterni portano i propri valori', function () {
  const recipe = {
    servings: 1,
    ingredients: [{ foodId: '', name: 'Barretta esterna', grams: 50, per: 100, kcal: 400, p: 10, c: 60, fat: 12 }]
  };
  const macros = recipes.computeMacros(recipe, FOODS);
  assert.strictEqual(macros.kcal, 200);
  assert.strictEqual(macros.p, 5);
});

test('computeMacros: alimento rimosso dalla libreria non rompe il conto', function () {
  const macros = recipes.computeMacros({ ingredients: [{ foodId: 'non_esiste', grams: 100 }] }, FOODS);
  assert.strictEqual(macros.kcal, 0);
});

test('scale: moltiplica le grammature e le arrotonda', function () {
  const recipe = { ingredients: [{ foodId: 'f_pasta', grams: 100 }, { foodId: 'f_olio', grams: 10 }] };
  const scaled = recipes.scale(recipe, 1.5);
  assert.strictEqual(scaled.ingredients[0].grams, 150);
  assert.strictEqual(scaled.ingredients[1].grams, 15);
  assert.strictEqual(recipe.ingredients[0].grams, 100, 'la ricetta originale non deve cambiare');
});

test('factorFor: porta la porzione verso l’obiettivo di calorie', function () {
  const recipe = { servings: 1, ingredients: [{ foodId: 'f_pasta', grams: 100 }] };
  const factor = recipes.factorFor(recipe, FOODS, 706, 'kcal');
  assert.ok(factor > 1.9 && factor < 2.1, 'atteso circa 2, ottenuto ' + factor);
});

test('factorFor: valori non plausibili restano nei limiti', function () {
  const recipe = { servings: 1, ingredients: [{ foodId: 'f_pasta', grams: 100 }] };
  assert.ok(recipes.factorFor(recipe, FOODS, 100000, 'kcal') <= 6);
  assert.ok(recipes.factorFor(recipe, FOODS, 1, 'kcal') >= 0.2);
});

test('generateFromMeal: compone nome, ingredienti e procedimento', function () {
  const built = recipes.generateFromMeal('Pranzo', [
    { foodId: 'f_pasta', grams: 120 },
    { foodId: 'f_pollo', grams: 180 },
    { foodId: 'f_zucchine', grams: 200 },
    { foodId: 'f_olio', grams: 15 }
  ], FOODS);
  assert.ok(built, 'la ricetta deve essere generata');
  assert.strictEqual(built.meal, 'Pranzo');
  assert.strictEqual(built.ingredients.length, 4);
  assert.match(built.name, /pasta/i);
  assert.match(built.instructions, /g di/i);
  const macros = recipes.computeMacros(built, FOODS);
  assert.ok(macros.kcal > 600);
});

test('generateFromMeal: senza alimenti validi restituisce null', function () {
  assert.strictEqual(recipes.generateFromMeal('Pranzo', [], FOODS), null);
  assert.strictEqual(recipes.generateFromMeal('Pranzo', [{ foodId: 'non_esiste', grams: 0 }], FOODS), null);
});

test('parseMeasure: converte le misure del catalogo esterno in grammi', function () {
  assert.strictEqual(recipes.parseMeasure('200 g'), 200);
  assert.strictEqual(recipes.parseMeasure('1 kg'), 1000);
  assert.strictEqual(recipes.parseMeasure('2 tablespoons'), 30);
  assert.strictEqual(recipes.parseMeasure('1/2 cup'), null, 'le tazze non sono convertibili con certezza');
  assert.strictEqual(recipes.parseMeasure('to taste'), null);
  assert.strictEqual(recipes.parseMeasure(''), null);
});

test('normalizeExternal: riconosce gli ingredienti noti e conserva gli altri', function () {
  const meal = {
    idMeal: '52777',
    strMeal: 'Pasta al pomodoro',
    strArea: 'Italian',
    strCategory: 'Vegetarian',
    strInstructions: 'Cuoci la pasta.\r\nAggiungi il pomodoro.',
    strIngredient1: 'spaghetti',
    strMeasure1: '200 g',
    strIngredient2: 'tomato',
    strMeasure2: '250 g',
    strIngredient3: 'mystery spice',
    strMeasure3: '5 g',
    strIngredient4: '',
    strMeasure4: ''
  };
  const recipe = recipes.normalizeExternal(meal, FOODS);
  assert.ok(recipe);
  assert.strictEqual(recipe.name, 'Pasta al pomodoro');
  assert.strictEqual(recipe.ingredients.length, 3);
  assert.strictEqual(recipe.ingredients[0].foodId, 'f_pasta', 'gli spaghetti vanno collegati alla pasta');
  assert.strictEqual(recipe.ingredients[1].foodId, 'f_pomodori');
  assert.strictEqual(recipe.ingredients[2].foodId, '', 'un ingrediente sconosciuto resta libero');
  assert.ok(recipe.instructions.indexOf('\r') < 0, 'le righe devono essere normalizzate');
  assert.strictEqual(recipe.servings, 2);
});

test('normalizeExternal: senza ingredienti convertibili non crea la ricetta', function () {
  const meal = { idMeal: '1', strMeal: 'X', strIngredient1: 'salt', strMeasure1: 'to taste' };
  assert.strictEqual(recipes.normalizeExternal(meal, FOODS), null);
});

test('ensureSeed: aggiunge le ricette mancanti una sola volta', function () {
  const state = { recipes: [] };
  assert.strictEqual(recipes.ensureSeed(state, FOODS), true);
  const total = state.recipes.length;
  assert.ok(total >= 20);
  assert.strictEqual(recipes.ensureSeed(state, FOODS), false, 'la seconda volta non deve cambiare nulla');
  assert.strictEqual(state.recipes.length, total);
});

test('ensureSeed: rispetta le ricette del catalogo eliminate dal coach', function () {
  const state = { recipes: [], removedRecipeSeeds: ['r_porridge'] };
  recipes.ensureSeed(state, FOODS);
  assert.ok(!state.recipes.some(function (r) { return r.id === 'r_porridge'; }));
});

test('ensureSeed: non tocca le ricette già modificate', function () {
  const first = recipes.defaultRecipes()[0];
  const custom = Object.assign({}, first, { name: 'Nome personalizzato', updated: Date.now() });
  const state = { recipes: [custom] };
  recipes.ensureSeed(state, FOODS);
  const kept = state.recipes.filter(function (r) { return r.id === first.id; })[0];
  assert.strictEqual(kept.name, 'Nome personalizzato');
  assert.strictEqual(state.recipes.filter(function (r) { return r.id === first.id; }).length, 1);
});
