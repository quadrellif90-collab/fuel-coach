'use strict';
/* I conti del giorno: si calcolano da soli, per ogni atleta, e dicono cosa manca
   invece di riempire i vuoti con numeri plausibili. Logica pura. */

const test = require('node:test');
const assert = require('node:assert/strict');
const AUTO = require('../auto.js');

const TODAY = '2026-12-02'; /* mercoledì */

function archive() {
  return {
    foods: [{ id: 'f1', name: 'Pasta', kcal: 350, p: 12, c: 70, fat: 2 }],
    schemes: [{
      id: 's1',
      name: 'Giorno intenso',
      load: 'intenso',
      meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 200 }, { foodId: 'f_sparito', grams: 50 }] }]
    }],
    nutritionPresets: { intenso: 's1' },
    athletes: [{
      id: 'a1',
      name: 'Anna',
      weight: 60,
      nutritionMode: 'auto',
      week: [null, null, null, null, null, null, null],
      dayLoad: ['riposo', 'riposo', 'intenso', 'riposo', 'riposo', 'riposo', 'riposo'],
      foodLog: [{ date: TODAY, meal: 'Pranzo', kcal: 700, p: 24, c: 140, fat: 4 }],
      hydration: [{ date: TODAY, amount: 500 }],
      log: [{ date: '2026-11-20', weight: 61 }, { date: '2026-12-01', weight: 60 }],
      activities: [{ date: '2026-12-01', minutes: 90 }, { date: '2026-11-10', minutes: 999 }]
    }]
  };
}

test('i valori dello schema si sommano sulle grammature vere', function () {
  const totals = AUTO.schemeMacros(archive().schemes[0], archive().foods);
  assert.equal(totals.kcal, 700, '200 g di pasta da 350 kcal');
  assert.equal(totals.p, 24);
  assert.equal(totals.c, 140);
  assert.equal(totals.fat, 4);
  assert.deepEqual(totals.unknown, ['f_sparito'], 'un alimento sparito non entra nella somma');
});

test('la scheda del giorno prende carico, schema, fabbisogno e registrato', function () {
  const state = archive();
  const brief = AUTO.brief(state, state.athletes[0], { today: TODAY });
  assert.equal(brief.date, TODAY);
  assert.equal(brief.load, 'intenso', 'il carico è quello del giorno');
  assert.equal(brief.schemeId, 's1', 'in automatico lo schema segue il carico');
  assert.equal(brief.schemeName, 'Giorno intenso');
  assert.equal(brief.targets.kcal, 700);
  assert.equal(brief.targets.p, 24);
  assert.equal(brief.logged.entries, 1);
  assert.equal(brief.logged.kcal, 700, 'il registrato viene dal diario, non dallo schema');
  assert.equal(brief.hydration.ml, 500);
  assert.equal(brief.hydration.targetMl, 2000, 'formula unica: 60 kg × 33 ml, pavimento 2 litri (D-01)');
  assert.equal(brief.weight.last, 60);
  assert.equal(brief.weight.delta, -1, 'la differenza è con la misura di almeno sette giorni prima');
  assert.equal(brief.trainingMinutes7, 90, 'gli allenamenti vecchi non contano');
  assert.deepEqual(brief.missing, []);
  assert.deepEqual(brief.completeness, { done: 4, total: 4 });
});

test('quello che manca è scritto, non stimato', function () {
  const state = archive();
  const empty = { id: 'a2', name: 'Bruno', weight: 70, week: [null, null, null, null, null, null, null], dayLoad: [], foodLog: [], hydration: [], log: [], activities: [] };
  const brief = AUTO.brief(state, empty, { today: TODAY });
  assert.equal(brief.targets.kcal, 0, 'senza schema non si inventano calorie');
  assert.ok(brief.missing.indexOf('nessuno schema per oggi') >= 0);
  assert.ok(brief.missing.indexOf('nessun pasto registrato oggi') >= 0);
  assert.ok(brief.missing.indexOf('nessuna acqua registrata oggi') >= 0);
  assert.ok(brief.missing.indexOf('nessun peso negli ultimi sette giorni') >= 0);
  assert.deepEqual(brief.completeness, { done: 0, total: 4 });
});

test('una data o un atleta che non ci sono non producono una scheda finta', function () {
  const state = archive();
  assert.ok(AUTO.brief(state, state.athletes[0], { today: 'ieri' }).error);
  assert.ok(AUTO.brief(state, { id: '' }, { today: TODAY }).error);
});

test('la fotografia di tutti gli atleti dice quanti hanno qualcosa da fare', function () {
  const state = archive();
  state.athletes.push({ id: 'a2', name: 'Bruno', weight: 70, week: [null, null, null, null, null, null, null], dayLoad: [], foodLog: [], hydration: [], log: [], activities: [] });
  const shot = AUTO.snapshot(state, TODAY);
  assert.equal(shot.total, 2);
  assert.equal(shot.rows.length, 2);
  assert.equal(shot.attention, 1, 'solo Bruno ha dati mancanti');
  assert.equal(shot.date, TODAY);
});

test('i minuti si leggono da qualunque nome scriva il servizio collegato', function () {
  const athlete = {
    activities: [
      { date: TODAY, minutes: 30 },
      { date: TODAY, durationMin: 20 },
      { date: TODAY, duration: 600 }
    ]
  };
  assert.equal(AUTO.trainingMinutes(athlete, TODAY), 60, '600 secondi sono 10 minuti');
});

test('lunedì è 0 e domenica è 6, come nel piano alimentare', function () {
  assert.equal(AUTO.weekdayIndex('2026-12-02'), 2, 'mercoledì');
  assert.equal(AUTO.weekdayIndex('2026-12-06'), 6, 'domenica');
  assert.equal(AUTO.weekdayIndex('2026-12-07'), 0, 'lunedì');
  assert.equal(AUTO.weekdayIndex('2/12/2026'), null);
  assert.equal(AUTO.addDays('2026-12-02', -7), '2026-11-25');
});


test('l’HRV si confronta con la sua baseline, senza diventare una diagnosi', function () {
  const log = [
    { date: '2026-11-30', hrv: 60 },
    { date: '2026-12-01', hrv: 60 },
    { date: '2026-12-02', hrv: 60 }
  ];
  const flat = AUTO.hrvBaseline(log, TODAY);
  assert.equal(flat.state, 'normale');
  assert.equal(flat.mean7, 60);
  assert.equal(flat.delta, 0);
  log[2] = { date: '2026-12-02', hrv: 45 };
  const drop = AUTO.hrvBaseline(log, TODAY);
  assert.equal(drop.state, 'da guardare');
  assert.equal(drop.last, 45);
  assert.ok(drop.delta < 0, 'il calo si vede nel numero');
});

test('senza HRV il dato è mancante, non un valore zero', function () {
  assert.equal(AUTO.hrvBaseline([], TODAY).state, 'dato mancante');
  assert.equal(AUTO.hrvBaseline([{ date: TODAY, hrv: 0 }], TODAY).state, 'dato mancante');
  assert.equal(AUTO.hrvBaseline([{ date: '2026-11-30', hrv: 58 }], TODAY).state, 'pochi dati', 'una sola misura non è una baseline');
});
