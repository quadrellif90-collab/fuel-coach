'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const recipes = require('../recipes.js');
const data = require('../data.js');
const P = require('../product.js');

test('libreria contenuti: ricette performance da alimenti verificati, macro calcolati', () => {
  const foods = data.DEFAULT_FOODS;
  assert.ok(foods.length >= 200, 'catalogo alimenti: ' + foods.length);
  const complete = foods.filter(f => !P.quality(f).missing.length);
  console.log('alimenti completi ' + complete.length + '/' + foods.length);
  assert.ok(complete.length / foods.length >= 0.9);
  const list = recipes.defaultRecipes();
  assert.ok(list.length >= 60, 'ricette: ' + list.length);
  const ids = new Set(foods.map(f => f.id));
  const contexts = ['pre allenamento', 'post allenamento', 'recupero', 'pre gara', 'carico', 'leggero'];
  contexts.forEach(tag => {
    const rows = list.filter(r => (r.tags || []).includes(tag));
    assert.ok(rows.length >= 5, tag + ': ' + rows.length);
  });
  list.forEach(r => {
    assert.ok(r.ingredients.length >= 2, r.name);
    r.ingredients.forEach(i => assert.ok(ids.has(i.foodId), r.name + ' ingrediente sconosciuto ' + i.foodId));
    const macros = recipes.computeMacros(r, foods);
    assert.ok(macros.kcal > 0 && macros.p >= 0 && macros.c >= 0, r.name + ' macro');
  });
  /* Seed idempotente: le nuove ricette entrano negli impianti esistenti
     una volta sola, quelle rimosse non tornano. */
  const state = { recipes: [], removedRecipeSeeds: ['r_perf_pre_1'] };
  assert.equal(recipes.ensureSeed(state, foods), true);
  assert.equal(state.recipes.length, list.length - 1);
  assert.equal(recipes.ensureSeed(state, foods), false);
});
