'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const nutrition = require('../nutrition.js'), seed = require('../data.js');
const root = path.join(__dirname, '..');

test('lista spesa gruppo: somma membri, giorno singolo e allergeni dichiarati', () => {
  const athletes = seed.buildDefaultAthletes().slice(0, 2);
  athletes[0].allergens = ['glutine'];
  const schemes = seed.buildDefaultSchemes(), foods = seed.DEFAULT_FOODS;
  const week = nutrition.groupShoppingList(athletes, schemes, foods, {});
  const one = nutrition.shoppingList(athletes[0], schemes, foods, {});
  assert.equal(week.members, 2);
  assert.ok(week.items.length > 0);
  const riceWeek = week.items.find(i => i.foodId === 'f_riso');
  const riceOne = one.items.find(i => i.foodId === 'f_riso');
  if (riceOne) assert.ok(riceWeek.grams >= riceOne.grams);
  assert.deepEqual(week.allergens.glutine, [athletes[0].name]);
  const day = nutrition.groupShoppingList(athletes, schemes, foods, { index: 2 });
  assert.equal(day.index, 2);
  assert.ok(day.items.reduce((s, i) => s + i.grams, 0) <= week.items.reduce((s, i) => s + i.grams, 0));
  assert.match(nutrition.shoppingText(day), /—/);
  const empty = nutrition.groupShoppingList([], schemes, foods, {});
  assert.equal(empty.members, 0);
  assert.equal(empty.items.length, 0);
});

test('UI e rotta lista spesa gruppo collegate', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(app, /data-group-shopping=/);
  assert.match(app, /function groupShoppingModal/);
  assert.match(app, /Allergeni dichiarati/);
  assert.match(server, /\/api\/groups\/shopping/);
  assert.match(server, /groupShoppingList/);
});
