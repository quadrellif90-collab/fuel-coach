'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const AUTO = require('../auto.js');
const aiRoutes = require('../routes/ai.js');

const TODAY = '2026-12-02';

function archive() {
  return {
    foods: [{ id: 'f1', name: 'Pasta', kcal: 350, p: 12, c: 70, fat: 2 }],
    schemes: [{
      id: 's1',
      name: 'Giorno normale',
      load: 'moderato',
      meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 300 }] }]
    }],
    nutritionPresets: {},
    athletes: [{
      id: 'a1',
      name: 'Anna',
      nutritionMode: 'manuale',
      week: [null, null, 's1', null, null, null, null],
      dayLoad: [],
      foodLog: [{ date: TODAY, meal: 'Pranzo', kcal: 500, p: 20, c: 60, fat: 10 }]
    }]
  };
}

async function adherence(state, options) {
  const athleteId = options.athleteId || 'a1';
  let result;
  await aiRoutes.handle({
    pathname: '/api/auto/adherence',
    req: { method: 'GET' },
    res: {},
    params: new URLSearchParams({ athleteId: athleteId, ...(options.days ? { days: String(options.days) } : {}) }),
    role: options.role || 'coach',
    isStaff: options.isStaff !== false,
    state: state,
    today: options.today || TODAY,
    athlete: id => state.athletes.find(row => row.id === id) || null,
    json: (res, status, body) => { result = { status: status, body: body }; return result; }
  });
  return result;
}

test('il confronto confronta periodi adiacenti della stessa durata', async function () {
  const state = archive();
  const athlete = state.athletes[0];
  const target = AUTO.adherenceBreak(athlete, state, { today: TODAY, days: 7 }).days[0].targetKcal;
  athlete.foodLog.push({ date: AUTO.addDays(TODAY, -7), meal: 'Pranzo', kcal: target });

  const result = await adherence(state, { days: 7 });

  assert.equal(result.status, 200);
  assert.equal(result.body.previous.plannedDays, 1);
  assert.equal(result.body.previous.averageMissingKcal, 0);
  assert.equal(result.body.averageMissingKcal, 550);
  assert.equal(result.body.deltaKcal, 550);
});

test('il confronto è nullo se il periodo precedente non ha giorni con schema', async function () {
  const result = await adherence(archive(), { days: 1 });

  assert.equal(result.status, 200);
  assert.equal(result.body.plannedDays, 1);
  assert.equal(result.body.previous, null);
  assert.equal(result.body.deltaKcal, null);
});

test('il confronto è nullo se il periodo attuale non ha giorni con schema', async function () {
  const state = archive();
  state.athletes[0].week = [null, null, null, null, null, null, null];

  const result = await adherence(state, { days: 7 });

  assert.equal(result.status, 200);
  assert.equal(result.body.state, 'dato mancante');
  assert.equal(result.body.plannedDays, 0);
  assert.equal(result.body.previous, null);
  assert.equal(result.body.deltaKcal, null);
});

test('il confronto resta nullo se manca lo schema attuale anche con dati precedenti', async function () {
  const original = AUTO.adherenceBreak;
  let calls = 0;
  AUTO.adherenceBreak = function () {
    calls += 1;
    return calls === 1
      ? { state: 'dato mancante', plannedDays: 0, averageMissingKcal: 0, days: [] }
      : { state: 'calcolata', plannedDays: 1, averageMissingKcal: 20, days: [] };
  };
  try {
    const result = await adherence(archive(), { days: 7 });
    assert.equal(result.body.previous, null);
    assert.equal(result.body.deltaKcal, null);
  } finally {
    AUTO.adherenceBreak = original;
  }
});

test('il confronto resta riservato allo staff', async function () {
  const result = await adherence(archive(), { isStaff: false, role: 'atleta' });

  assert.equal(result.status, 403);
});

test('la scheda nutrizione mostra il confronto solo quando è disponibile', async function () {
  const source = fs.readFileSync(path.join(__dirname, '..', 'extras-nutrition.js'), 'utf8');
  let data = {
    state: 'calcolata',
    days: [],
    plannedDays: 5,
    averageMissingKcal: 30,
    previous: { plannedDays: 5, averageMissingKcal: 20 },
    deltaKcal: 10
  };
  let calls = 0;
  const window = { FC: {
    util: {
      esc: value => String(value == null ? '' : value),
      api: () => { calls += 1; return Promise.resolve(data); },
      render: function () {},
      toast: function () {}
    },
    getRole: () => 'coach',
    getState: () => ({ foods: [] }),
    getMe: () => ({})
  } };
  const document = { addEventListener: function () {}, querySelectorAll: () => [] };
  vm.runInNewContext(source, { window: window, document: document, navigator: {}, Promise: Promise, Date: Date });

  window.FCNutrition.toolsCard({ id: 'a1' });
  await new Promise(resolve => setImmediate(resolve));
  const html = window.FCNutrition.toolsCard({ id: 'a1' });

  assert.equal(calls, 1);
  assert.match(html, /Periodo precedente/);
  assert.match(html, /10 kcal mancanti in più al giorno/);

  data = { state: 'calcolata', days: [], plannedDays: 5, averageMissingKcal: 30, previous: null, deltaKcal: null };
  window.FCNutrition.reset();
  window.FCNutrition.toolsCard({ id: 'a1' });
  await new Promise(resolve => setImmediate(resolve));
  const withoutComparison = window.FCNutrition.toolsCard({ id: 'a1' });
  assert.doesNotMatch(withoutComparison, /Periodo precedente/);
});
