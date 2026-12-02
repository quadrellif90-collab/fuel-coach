'use strict';
/* Test del sudore: dal peso prima e dopo si ricava il tasso in ml/h. Il sodio
   non si inventa: senza cerotto non si conosce. */

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sweat.js');

test('70 kg prima, 69,2 dopo, 500 ml bevuti, 60 minuti: 1.300 ml/h', function () {
  const found = S.calc({ weightBeforeKg: 70, weightAfterKg: 69.2, fluidMl: 500, durationMin: 60 });
  assert.ok(found.ok, found.error || '');
  assert.equal(found.sweatLossMl, 1300, '800 g di peso più 500 ml bevuti');
  assert.equal(found.sweatRateMlPerHour, 1300);
  assert.equal(found.dehydrationPercent, 1.1);
  assert.equal(found.refillPerHourMl, 1050, 'l’80% del tasso, a passi di 50');
  assert.match(found.note, /sodio/i, 'il documento dice che il sodio non è calcolato');
});

test('l’urina raccolta si sottrae, se indicata', function () {
  const withUrine = S.calc({ weightBeforeKg: 70, weightAfterKg: 69.4, fluidMl: 400, durationMin: 60, urineMl: 200 });
  assert.equal(withUrine.sweatLossMl, 800, '600 g di peso più 400 ml meno 200 di urina');
});

test('sudorazione alta e bassa si leggono nella guida', function () {
  const high = S.calc({ weightBeforeKg: 70, weightAfterKg: 68.5, fluidMl: 300, durationMin: 60 });
  assert.equal(high.sweatRateMlPerHour, 1800);
  assert.match(high.guidance, /alta/);
  const low = S.calc({ weightBeforeKg: 70, weightAfterKg: 69.9, fluidMl: 100, durationMin: 60 });
  assert.equal(low.sweatRateMlPerHour, 200);
  assert.match(low.guidance, /bassa/);
});

test('i dati che non hanno senso si rifiutano, invece di dare un numero', function () {
  assert.ok(S.calc({}).error);
  assert.ok(S.calc({ weightBeforeKg: 70, weightAfterKg: 69, fluidMl: 500, durationMin: 10 }).error, 'durata troppo corta');
  assert.ok(S.calc({ weightBeforeKg: 70, weightAfterKg: 70.5, fluidMl: 500, durationMin: 60 }).error, 'peso aumentato con pochi liquidi');
  assert.ok(S.calc({ weightBeforeKg: 0, weightAfterKg: 69, fluidMl: 500, durationMin: 60 }).error);
  assert.ok(S.calc({ weightBeforeKg: 70, weightAfterKg: 69, fluidMl: 500, durationMin: 60, urineMl: 9000 }).error);
});
