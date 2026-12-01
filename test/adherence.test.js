'use strict';
/* Aderenza col punto di rottura: non una percentuale, ma dove si è rotto —
   il giorno, le calorie che mancano e i pasti rimasti vuoti. */

const test = require('node:test');
const assert = require('node:assert/strict');
const AUTO = require('../auto.js');

const TODAY = '2026-12-02'; /* mercoledì */

function state() {
  return {
    foods: [{ id: 'f1', name: 'Pasta', kcal: 350, p: 12, c: 70, fat: 2 }],
    schemes: [{
      id: 's1',
      name: 'Giorno normale',
      load: 'moderato',
      meals: [
        { name: 'Pranzo', items: [{ foodId: 'f1', grams: 200 }] },
        { name: 'Cena', items: [{ foodId: 'f1', grams: 100 }] }
      ]
    }],
    nutritionPresets: {},
    athletes: [{
      id: 'a1',
      name: 'Anna',
      week: [null, null, 's1', null, null, null, null],
      dayLoad: [],
      foodLog: [{ date: TODAY, meal: 'Pranzo', kcal: 500, p: 20, c: 60, fat: 10 }]
    }]
  };
}

test('il punto di rottura dice giorno, calorie mancanti e pasti vuoti', function () {
  const s = state();
  const found = AUTO.adherenceBreak(s.athletes[0], s, { today: TODAY });
  assert.equal(found.state, 'calcolata');
  assert.equal(found.plannedDays, 1, 'solo il mercoledì ha uno schema');
  assert.equal(found.days[0].date, TODAY);
  assert.equal(found.days[0].targetKcal, 1050, '200 g più 100 g di pasta');
  assert.equal(found.days[0].loggedKcal, 500);
  assert.equal(found.days[0].missingKcal, 550);
  assert.deepEqual(found.days[0].emptyMeals, ['Cena'], 'il pasto saltato è la cena');
  assert.equal(found.missingKcal, 550);
  assert.equal(found.worst[0].date, TODAY);
});

test('un giorno senza schema non entra nel conto invece di risultare perfetto', function () {
  const s = state();
  s.athletes[0].week = [null, null, null, null, null, null, null];
  const found = AUTO.adherenceBreak(s.athletes[0], s, { today: TODAY });
  assert.equal(found.plannedDays, 0);
  assert.equal(found.state, 'dato mancante');
  assert.deepEqual(found.days, []);
  assert.equal(found.missingKcal, 0);
});

test('una data o un atleta che non ci sono non producono un punto di rottura', function () {
  const s = state();
  assert.ok(AUTO.adherenceBreak(s.athletes[0], s, { today: 'ieri' }).error);
  assert.ok(AUTO.adherenceBreak({ id: '' }, s, { today: TODAY }).error);
});

test('la finestra si può allargare e resta dentro i quattordici giorni', function () {
  const s = state();
  const wide = AUTO.adherenceBreak(s.athletes[0], s, { today: TODAY, days: 30 });
  assert.equal(wide.days.length <= 14, true);
});
