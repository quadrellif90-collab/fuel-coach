'use strict';
/* M16-01: verità unica kcal. Stesso atleta/giorno → stesso obiettivo su
   dayKcal, operationalDay e plannedMeals; clamp dichiarato, etichette. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const od = require('../operational-day.js');

const athlete = { base: 5070, week: ['s1', '', '', '', '', '', ''], dayLoad: [], overrides: {}, foodLog: [] };
const scheme = { id: 's1', name: 'Leggero', load: 'leggero', adj: 0, meals: [
  { id: 'm1', name: 'Pranzo', items: [{ id: 'i1', foodId: 'f1', grams: 100 }] }
] };
const foods = [{ id: 'f1', kcal: 2505, p: 10, c: 10, fat: 10, scale: true }];

test('dayKcal: obiettivo base×mult×(1+adj), etichette esplicite', () => {
  const k = od.dayKcal(athlete, scheme, { scalKcal: 2505, fixKcal: 0 });
  assert.equal(k.target, 4817); // 5070 × 0,95, il caso reale del test umano
  assert.equal(k.labels.target, 'obiettivo 4817 kcal');
  assert.match(k.labels.both, /pasti pianificati \d+ kcal · obiettivo 4817 kcal/);
  assert.equal(od.dayKcal(athlete, { load: 'molto', adj: 0 }).target, 6845); // stesso base, altro carico
  assert.equal(od.dayKcal({ base: 2000 }, { load: 'moderato', adj: 10 }).target, 2376);
});

test('clamp 0,6–1,6 dichiarato, mai silenzioso', () => {
  const k = od.dayKcal(athlete, scheme, { scalKcal: 2505, fixKcal: 0 });
  assert.equal(k.factor, 1.6);
  assert.equal(k.clamped, true);
  assert.ok(k.planned < k.target);
  const ok = od.dayKcal({ base: 2000 }, { load: 'moderato', adj: 0 }, { scalKcal: 2160, fixKcal: 0 });
  assert.equal(ok.clamped, false);
  assert.equal(ok.planned, ok.target);
});

test('stesso atleta/giorno: stesso obiettivo ovunque', () => {
  const direct = od.dayKcal(athlete, scheme).target;
  const day = od.operationalDay({ athlete, schemes: [scheme], foods, date: '2027-01-04' }); // lunedì
  assert.equal(day.available, true);
  assert.equal(day.targetKcal, direct);
  assert.equal(day.kcal.target, direct);
  assert.equal(day.schemeTargetKcal, direct);
  const plan = od.plannedMeals(athlete, scheme, foods);
  assert.equal(plan.target, direct);
  assert.equal(plan.clamped, true);
});

test('app.js delega a dayKcal e le superfici etichettano obiettivo/pianificato', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  assert.match(app, /FCOperationalDay\.dayKcal/);
  assert.match(app, /function dayTarget\(a, sc\) \{ return dayKcal\(a, sc\)\.target; \}/);
  assert.match(app, /'obiettivo ' \+ r0\(dayTarget\(a, sc\)\)/);
  assert.match(app, /pasti pianificati · obiettivo/);
  assert.match(extras, /'obiettivo ' \+ X\.r0\(FC\.model\.dayTarget\(a, s\)\)/);
});
