'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const F = require('../fueling-plan.js');
const root = path.join(__dirname, '..');

test('piano fueling: durata, tolleranza provata, sudore, prodotti, scaletta', () => {
  assert.equal(F.plan({ minutes: 45, load: 'leggero' }).carbsPerHour, 0);
  assert.equal(F.plan({ minutes: 45, load: 'intenso' }).carbsPerHour, 30);
  assert.equal(F.plan({ minutes: 120, load: 'moderato' }).carbsPerHour, 60);
  const race = F.plan({ minutes: 180, load: 'gara', weight: 73,
    trials: [{ carbsPerHour: 70, symptoms: 2, duration: 120 }, { carbsPerHour: 110, symptoms: 8, duration: 120 }],
    sweatRateMlPerHour: 1100, products: [{ name: 'Gel', carbs: 25 }] });
  assert.equal(race.carbsPerHour, 70, 'mai sopra il tollerato');
  assert.equal(race.totalCarbs, 210);
  assert.equal(race.fluidPerHourMl, 900);
  assert.equal(race.sodiumPerHourMg, 800);
  assert.equal(race.steps.length, 8);
  assert.equal(race.units[0].count, 9);
  assert.match(race.pre.text, /73–146 g/);
  const noData = F.plan({ minutes: 180, load: 'gara' });
  assert.equal(noData.carbsPerHour, 90);
  assert.deepEqual(noData.fluidRangeMl, [500, 750]);
  assert.ok(noData.notes.some(n => /Nessuna prova/.test(n)));
  assert.ok(F.plan({ minutes: 10 }).error);
  const ui = fs.readFileSync(path.join(root, 'extras-coaching.js'), 'utf8');
  assert.match(ui, /Piano fueling seduta o gara/);
  assert.match(ui, /fueling-calc/);
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /fueling-plan\.js/);
});
