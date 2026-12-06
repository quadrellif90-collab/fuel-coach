'use strict';
/* Il dispendio adattivo: dai pasti e dal peso, settimana per settimana. */
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../expenditure.js');

function days(from, count, kcal) {
  const start = Date.parse(from + 'T00:00:00Z');
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    rows.push({ date: new Date(start + i * 86400000).toISOString().slice(0, 10), kcal: kcal });
  }
  return rows;
}

test('chi perde peso spende più di quanto mangia', function () {
  const food = days('2026-11-20', 14, 2500);
  const log = [
    { date: '2026-11-20', weight: 80 },
    { date: '2026-12-03', weight: 79.4 }
  ];
  const out = E.estimate(food, log, { from: '2026-11-20', to: '2026-12-03' });
  assert.equal(out.ok, true);
  assert.equal(out.intake, 2500);
  /* 0,6 kg persi in 13 giorni = 355 kcal al giorno in più del mangiato. */
  assert.equal(out.perDay, 2860);
  assert.equal(out.changeKg, -0.6);
  assert.equal(out.confidence, 'media');
});

test('chi prende peso spende meno di quanto mangia', function () {
  const food = days('2026-11-20', 14, 2600);
  const log = [
    { date: '2026-11-20', weight: 70 },
    { date: '2026-12-03', weight: 70.7 }
  ];
  const out = E.estimate(food, log, { from: '2026-11-20', to: '2026-12-03' });
  assert.equal(out.ok, true);
  /* 0,7 kg presi in 13 giorni = 415 kcal al giorno in meno. */
  assert.equal(out.perDay, 2190);
  assert.equal(out.confidence, 'media');
});

test('ventun giorni con pasti danno una stima buona', function () {
  const food = days('2026-11-13', 21, 2400);
  const log = [
    { date: '2026-11-13', weight: 75 },
    { date: '2026-12-03', weight: 75 }
  ];
  const out = E.estimate(food, log, { from: '2026-11-13', to: '2026-12-03' });
  assert.equal(out.ok, true);
  assert.equal(out.perDay, 2400);
  assert.equal(out.confidence, 'buona');
});

test('un giorno senza pasti non conta come zero calorie', function () {
  const food = days('2026-11-20', 14, 2500).filter(function (row) { return row.date !== '2026-11-25'; });
  const log = [
    { date: '2026-11-20', weight: 80 },
    { date: '2026-12-03', weight: 80 }
  ];
  const out = E.estimate(food, log, { from: '2026-11-20', to: '2026-12-03' });
  assert.equal(out.ok, true);
  /* Tredici giorni con dato, non quattordici: la media resta 2.500. */
  assert.equal(out.intake, 2500);
  assert.equal(out.days, 13);
});

test('senza abbastanza giorni o senza due pesi la stima non si inventa', function () {
  const few = E.estimate(days('2026-11-20', 4, 2000), [
    { date: '2026-11-20', weight: 80 }, { date: '2026-12-03', weight: 80 }
  ], { from: '2026-11-20', to: '2026-12-03' });
  assert.match(few.error, /almeno 7 giorni/);

  const noWeights = E.estimate(days('2026-11-20', 14, 2500), [], { from: '2026-11-20', to: '2026-12-03' });
  assert.match(noWeights.error, /due pesi/);

  const shortGap = E.estimate(days('2026-11-20', 14, 2500), [
    { date: '2026-11-20', weight: 80 }, { date: '2026-11-22', weight: 79.9 }
  ], { from: '2026-11-20', to: '2026-12-03' });
  assert.match(shortGap.error, /due pesi/);
});

test('un cambiamento di peso impossibile non produce una stima', function () {
  const out = E.estimate(days('2026-11-20', 14, 2500), [
    { date: '2026-11-20', weight: 80 }, { date: '2026-12-03', weight: 75 }
  ], { from: '2026-11-20', to: '2026-12-03' });
  assert.match(out.error, /troppo per una stima/);
});
