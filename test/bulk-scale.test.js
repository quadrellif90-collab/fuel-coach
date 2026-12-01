'use strict';
/* Modifica in blocco: la stessa percentuale su tutta la settimana, con le
   grammature a passi di 5 g. Le voci senza quantità non si toccano. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching.js');

function plan() {
  return {
    week: [
      { id: 's1', meals: [{ id: 'm1', items: [{ id: 'i1', grams: 100 }, { id: 'i2', grams: 0 }] }] },
      { id: 's2', meals: [{ id: 'm2', items: [{ id: 'i3', grams: 55 }] }] },
      null
    ],
    overrides: { 's1|m1|i1': { foodId: 'f1', grams: 200 } }
  };
}

test('la percentuale si applica alla settimana e agli override', function () {
  const out = C.bulkScale(plan(), { percent: 10 });
  assert.ok(out.plan, out.error || '');
  assert.equal(out.plan.week[0].meals[0].items[0].grams, 110);
  assert.equal(out.plan.week[1].meals[0].items[0].grams, 60, '55 g arrotondati a 60');
  assert.equal(out.plan.overrides['s1|m1|i1'].grams, 220, 'l’override segue la stessa percentuale');
  assert.equal(out.skipped, 1, 'la voce senza quantità resta com’è');
  assert.equal(out.changed, 3);
});

test('il piano di partenza non viene modificato', function () {
  const source = plan();
  C.bulkScale(source, { percent: -10 });
  assert.equal(source.week[0].meals[0].items[0].grams, 100, 'si lavora su una copia');
  assert.equal(source.overrides['s1|m1|i1'].grams, 200);
});

test('una percentuale assurda o nulla non si applica', function () {
  assert.ok(C.bulkScale(plan(), { percent: 0 }).error);
  assert.ok(C.bulkScale(plan(), { percent: 60 }).error, 'oltre il 40% è troppo in un colpo');
  assert.ok(C.bulkScale(plan(), { percent: -45 }).error);
  assert.ok(C.bulkScale(plan(), {}).error);
});

test('senza quantità da modificare lo dice invece di fingere', function () {
  const empty = { week: [{ id: 's1', meals: [{ id: 'm1', items: [] }] }], overrides: {} };
  assert.ok(C.bulkScale(empty, { percent: 5 }).error);
});
