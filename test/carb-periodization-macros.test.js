'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const N = require('../nutrition.js');

test('periodizzazione: mai grassi negativi, mai default silenziosi (D-04/D-05)', () => {
  const capped = N.carbPeriodizationMacros({ weight: 90, base: 2500, carbPeriodization: { method: 'moderate' } }, 'gara');
  assert.equal(capped.available, true);
  assert.ok(capped.fat >= 45, 'pavimento grassi 0,5 g/kg');
  assert.equal(capped.capped, true);
  assert.match(capped.note, /720 g non stanno/);
  assert.ok(capped.carbs * 4 + capped.protein * 4 + capped.fat * 9 <= 2500 + 9);
  const normal = N.carbPeriodizationMacros({ weight: 73, base: 3000 }, 'moderato');
  assert.equal(normal.carbs, 365); assert.equal(normal.capped, false); assert.ok(normal.fat > 0);
  assert.deepEqual(N.carbPeriodizationMacros({ base: 2500 }, 'gara'), { available: false, reason: 'peso mancante' });
  assert.deepEqual(N.carbPeriodizationMacros({ weight: 73 }, 'gara'), { available: false, reason: 'fabbisogno base mancante' });
  assert.ok(N.carbPeriodizationMacros({ weight: 73, base: 3000 }, 'boh').error);
  for (const load of N.LOADS) for (const weight of [50, 73, 90, 120]) for (const base of [1800, 2500, 4000]) {
    const m = N.carbPeriodizationMacros({ weight, base, carbPeriodization: { method: 'aggressive' } }, load);
    assert.ok(m.fat >= 0 && m.carbs >= 0, load + ' ' + weight + ' ' + base);
  }
});
