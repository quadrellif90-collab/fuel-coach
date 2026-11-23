/* Unit tests per Fuel Coach — dataset alimentare e schemi.
   Run: node --test test/data.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const seed = require('../data.js');

test('DEFAULT_FOODS ha almeno 200 alimenti', function () {
  assert.ok(seed.DEFAULT_FOODS.length >= 200, 'Expected >= 200 foods, got ' + seed.DEFAULT_FOODS.length);
});

test('Ogni alimento ha i campi nutrizionali obbligatori', function () {
  seed.DEFAULT_FOODS.forEach(function (food) {
    assert.ok(food.id, 'food ' + food.name + ' missing id');
    assert.ok(food.name, 'food missing name');
    assert.ok(food.cat, 'food ' + food.id + ' missing cat');
    assert.ok(typeof food.kcal === 'number' && food.kcal >= 0, 'food ' + food.id + ' invalid kcal');
    assert.ok(typeof food.p === 'number' && food.p >= 0, 'food ' + food.id + ' invalid p');
    assert.ok(typeof food.c === 'number' && food.c >= 0, 'food ' + food.id + ' invalid c');
    assert.ok(typeof food.fat === 'number' && food.fat >= 0, 'food ' + food.id + ' invalid fat');
  });
});

test('Ogni alimento appartiene a una categoria valida', function () {
  var validCats = ['Carboidrati', 'Proteine', 'Latticini', 'Grassi', 'Verdura', 'Frutta', 'Energetici', 'Altro'];
  seed.DEFAULT_FOODS.forEach(function (food) {
    assert.ok(validCats.indexOf(food.cat) >= 0, 'food ' + food.id + ' has invalid cat: ' + food.cat);
  });
});

test('Nessun ID alimento duplicato', function () {
  var ids = seed.DEFAULT_FOODS.map(function (f) { return f.id; });
  var unique = ids.filter(function (id, i) { return ids.indexOf(id) === i; });
  assert.strictEqual(ids.length, unique.length, 'Duplicate food IDs found');
});

test('Schemi: ogni riferimento alimentare esiste nel dataset', function () {
  var foodIds = new Set(seed.DEFAULT_FOODS.map(function (f) { return f.id; }));
  var schemes = seed.buildDefaultSchemes();
  schemes.forEach(function (s) {
    assert.ok(s.id, 'scheme missing id');
    assert.ok(s.name, 'scheme ' + s.id + ' missing name');
    assert.ok(Array.isArray(s.meals) && s.meals.length > 0, 'scheme ' + s.id + ' has no meals');
    s.meals.forEach(function (m) {
      assert.ok(m.id, 'meal in scheme ' + s.id + ' missing id');
      assert.ok(m.name, 'meal in scheme ' + s.id + ' missing name');
      m.items.forEach(function (it) {
        assert.ok(foodIds.has(it.foodId), 'scheme ' + s.id + ' references missing food: ' + it.foodId);
        (it.alts || []).forEach(function (alt) {
          assert.ok(foodIds.has(alt.foodId), 'scheme ' + s.id + ' alt references missing food: ' + alt.foodId);
        });
      });
    });
  });
});

test('Schemi: 7 schemi predefiniti', function () {
  var schemes = seed.buildDefaultSchemes();
  assert.strictEqual(schemes.length, 7, 'Expected 7 default schemes');
});

test('Atleti: 20 atleti demo con struttura corretta', function () {
  var athletes = seed.buildDefaultAthletes();
  assert.strictEqual(athletes.length, 20, 'Expected 20 default athletes');
  athletes.forEach(function (a) {
    assert.ok(a.id, 'athlete missing id');
    assert.ok(a.name, 'athlete missing name');
    assert.ok(typeof a.base === 'number' && a.base > 0, 'athlete ' + a.id + ' invalid base');
    assert.ok(Array.isArray(a.week), 'athlete ' + a.id + ' invalid week (not array)');
    assert.ok(a.week.length <= 7, 'athlete ' + a.id + ' week too long');
    assert.ok(Array.isArray(a.notes), 'athlete ' + a.id + ' invalid notes');
  });
});

test('f_soia è Latte di soia (backward compatibility)', function () {
  var soia = seed.DEFAULT_FOODS.find(function (f) { return f.id === 'f_soia'; });
  assert.ok(soia, 'f_soia not found');
  assert.strictEqual(soia.cat, 'Latticini', 'f_soia should be in Latticini category');
  assert.ok(soia.kcal < 100, 'f_soia (milk) should have low calories');
});