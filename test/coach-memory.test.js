'use strict';

/* Memoria del coach per atleta: lo staff autorizzato annota preferenze,
   vincoli, alimenti da evitare, infortuni e decisioni passate; è modificabile
   e cancellabile, l'atleta non la modifica e serve solo alle proposte AI,
   senza cambiare piano, diario o check-in. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const C = require('../coaching.js');
const A = require('../ai.js');
const coachingRoutes = require('../routes/coaching.js');

function memoryAthlete() {
  return {
    id: 'a1', name: 'Anna', weight: 60, goal: 'gara', week: [null, null, null, null, null, null, null],
    foodLog: [{ id: 'fl1', date: '2026-12-20', meal: 'Pranzo', kcal: 500 }],
    log: [{ id: 'c1', date: '2026-12-20', weight: 60 }],
    notes: [], planRequests: [], fuelTrials: []
  };
}

test('cleanCoachMemory ripulisce i cinque campi e rifiuta i testi troppo lunghi', function () {
  const ok = C.cleanCoachMemory({
    preferences: '  preferisce la colazione salata  ',
    constraints: 'lavoro a turni',
    avoidFoods: 'latticini',
    injuries: 'tendinopatia rotulea',
    decisions: 'carico ridotto in scarico'
  });
  assert.equal(ok.error, undefined);
  assert.equal(ok.value.preferences, 'preferisce la colazione salata');
  assert.equal(ok.value.constraints, 'lavoro a turni');
  assert.equal(ok.value.avoidFoods, 'latticini');
  assert.equal(ok.value.injuries, 'tendinopatia rotulea');
  assert.equal(ok.value.decisions, 'carico ridotto in scarico');

  const empty = C.cleanCoachMemory({});
  assert.equal(empty.error, undefined);
  assert.deepEqual(empty.value, { preferences: '', constraints: '', avoidFoods: '', injuries: '', decisions: '' });

  const tooLong = C.cleanCoachMemory({ injuries: 'x'.repeat(C.MEMORY_MAX + 1) });
  assert.ok(tooLong.error);
  assert.match(tooLong.error, /1000/);

  const defaults = C.memoryOf({ id: 'a1' });
  assert.equal(defaults.preferences, '');
  assert.equal(defaults.updatedAt, 0);
  assert.deepEqual(C.memoryLines({ id: 'a1' }), []);
});

test('la memoria entra nel contesto e nei messaggi delle proposte AI, senza toccare piano e diario', function () {
  const state = { foods: [], schemes: [], athletes: [memoryAthlete()] };
  const athlete = Object.assign(memoryAthlete(), {
    coachMemory: {
      preferences: 'colazione salata',
      constraints: 'lavoro a turni',
      avoidFoods: 'latticini',
      injuries: 'ginocchio in recupero',
      decisions: 'niente carichi intensi il lunedì',
      updatedAt: 10,
      updatedBy: 'st_x'
    }
  });
  const before = JSON.stringify({ week: athlete.week, foodLog: athlete.foodLog, log: athlete.log });

  ['nutrition', 'training'].forEach(function (domain) {
    const context = A.buildContext(state, athlete, domain);
    assert.equal(context.coachMemory.length, 5);
    assert.deepEqual(context.coachMemory.map(function (row) { return row.key; }),
      ['preferences', 'constraints', 'avoidFoods', 'injuries', 'decisions']);
    const messages = A.buildMessages({ domain: domain, brief: 'proposta di prova', context: context });
    assert.match(messages[1].content, /Memoria del coach per questo atleta/);
    assert.match(messages[1].content, /Preferenze: colazione salata/);
    assert.match(messages[1].content, /Alimenti da evitare: latticini/);
    assert.match(messages[1].content, /Decisioni passate: niente carichi intensi il lunedì/);
  });

  const plain = A.buildContext(state, memoryAthlete(), 'nutrition');
  assert.deepEqual(plain.coachMemory, []);
  const plainMessages = A.buildMessages({ domain: 'nutrition', brief: 'x', context: plain });
  assert.doesNotMatch(plainMessages[1].content, /Memoria del coach/);
  assert.equal(JSON.stringify({ week: athlete.week, foodLog: athlete.foodLog, log: athlete.log }), before,
    'la memoria non cambia piano, diario o check-in');
});

function routeBox(role, athlete, method, body) {
  const state = { athletes: [athlete], foods: [], schemes: [], notifications: [], updatedAt: 1 };
  const capture = { audits: [], saves: 0 };
  const ctx = {
    pathname: '/api/coaching/coach-memory',
    req: { method: method || 'POST' },
    params: new URLSearchParams(),
    role: role,
    isStaff: role !== 'atleta',
    selfId: role === 'atleta' ? athlete.id : '',
    identity: role === 'atleta' ? athlete.id : 'st_prova',
    state: state,
    ready: true,
    today: '2026-12-27',
    canWriteNutrition: true,
    canWriteTraining: true,
    body: async function () { return body || {}; },
    save: async function () { capture.saves += 1; return capture.saveOk !== false; },
    audit: function (action, target, extra) { capture.audits.push({ action: action, target: target, extra: extra }); },
    notify: function () {},
    athlete: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  };
  ctx.res = {};
  return { ctx: ctx, capture: capture, state: state };
}

test('la memoria si salva, si modifica e si cancella solo dallo staff', async function () {
  const athlete = memoryAthlete();
  const body = {
    athleteId: 'a1',
    preferences: 'colazione salata',
    constraints: 'lavoro a turni',
    avoidFoods: 'latticini',
    injuries: 'ginocchio in recupero',
    decisions: 'carichi ridotti in scarico'
  };

  const atleta = routeBox('atleta', memoryAthlete(), 'POST', body);
  await coachingRoutes.handle(atleta.ctx);
  assert.equal(atleta.capture.code, 403);
  assert.equal(atleta.capture.body.code, 'coach-memory-staff-only');
  assert.equal(atleta.state.athletes[0].coachMemory, undefined, 'l’atleta non scrive la memoria');

  const coach = routeBox('coach', athlete, 'POST', body);
  await coachingRoutes.handle(coach.ctx);
  assert.equal(coach.capture.code, 200, JSON.stringify(coach.capture.body));
  assert.equal(coach.capture.body.ok, true);
  assert.equal(athlete.coachMemory.preferences, 'colazione salata');
  assert.equal(athlete.coachMemory.avoidFoods, 'latticini');
  assert.equal(athlete.coachMemory.injuries, 'ginocchio in recupero');
  assert.equal(athlete.coachMemory.decisions, 'carichi ridotti in scarico');
  assert.equal(athlete.coachMemory.updatedBy, 'st_prova');
  assert.ok(athlete.coachMemory.updatedAt > 0);
  assert.equal(coach.capture.body.coachMemory.preferences, 'colazione salata', 'la risposta porta la memoria salvata');
  assert.ok(coach.capture.audits.some(function (row) { return row.action === 'coaching.coach-memory'; }));
  assert.deepEqual(athlete.week, [null, null, null, null, null, null, null], 'il piano non cambia');
  assert.equal(athlete.foodLog.length, 1, 'il diario non cambia');
  assert.equal(athlete.log.length, 1, 'il check-in non cambia');

  const nutrizionista = routeBox('nutrizionista', athlete, 'POST', Object.assign({}, body, {
    athleteId: 'a1', avoidFoods: 'latticini e uova'
  }));
  await coachingRoutes.handle(nutrizionista.ctx);
  assert.equal(nutrizionista.capture.code, 200, JSON.stringify(nutrizionista.capture.body));
  assert.equal(athlete.coachMemory.avoidFoods, 'latticini e uova', 'la memoria si modifica');

  const admin = routeBox('admin', athlete, 'POST', { athleteId: 'a1', preferences: 'cena presto' });
  await coachingRoutes.handle(admin.ctx);
  assert.equal(admin.capture.code, 200, JSON.stringify(admin.capture.body));
  assert.equal(athlete.coachMemory.preferences, 'cena presto');

  const clear = routeBox('coach', athlete, 'DELETE', { athleteId: 'a1' });
  await coachingRoutes.handle(clear.ctx);
  assert.equal(clear.capture.code, 200, JSON.stringify(clear.capture.body));
  assert.equal(athlete.coachMemory.preferences, '');
  assert.equal(athlete.coachMemory.avoidFoods, '');
  assert.equal(athlete.coachMemory.injuries, '');
  assert.ok(clear.capture.audits.some(function (row) { return row.action === 'coaching.coach-memory.delete'; }));
  assert.equal(clear.capture.body.coachMemory.preferences, '');

  const athleteClear = routeBox('atleta', athlete, 'DELETE', { athleteId: 'a1' });
  await coachingRoutes.handle(athleteClear.ctx);
  assert.equal(athleteClear.capture.code, 403, 'l’atleta non cancella la memoria');
});

test('un testo troppo lungo e un salvataggio fallito non lasciano modifiche a metà', async function () {
  const athlete = memoryAthlete();
  athlete.coachMemory = { preferences: 'prima', constraints: '', avoidFoods: '', injuries: '', decisions: '', updatedAt: 5, updatedBy: 'st_x' };
  const tooLong = routeBox('coach', athlete, 'POST', { athleteId: 'a1', preferences: 'x'.repeat(C.MEMORY_MAX + 1) });
  await coachingRoutes.handle(tooLong.ctx);
  assert.equal(tooLong.capture.code, 400);
  assert.equal(athlete.coachMemory.preferences, 'prima');

  const failing = routeBox('coach', athlete, 'POST', { athleteId: 'a1', preferences: 'nuova' });
  failing.capture.saveOk = false;
  await coachingRoutes.handle(failing.ctx);
  assert.equal(failing.capture.code, 503);
  assert.equal(athlete.coachMemory.preferences, 'prima', 'il salvataggio fallito riporta indietro la memoria');
});

test('scheda atleta: la memoria si modifica e si cancella dalla UI, e l’atleta non la vede', function () {
  const app = read('app.js');
  assert.match(app, /if \(window\.FCAi && UI\.tab === 'piano'\) body \+= window\.FCAi\.memoryCard\(a\);/);
  assert.match(app, /'coachingIntro', 'weeklyCoachNotes', 'coachMemory'\]/);
  assert.match(app, /'planRevision', 'coachingIntro', 'weeklyCoachNotes', 'coachMemory'\]/);

  const server = read('server.js');
  assert.match(server, /a\.coachMemory = JSON\.parse\(JSON\.stringify\(p\.coachMemory\)\)/);
  assert.match(server, /delete a\.coachMemory/);

  const routes = read('routes/coaching.js');
  assert.match(routes, /\/api\/coaching\/coach-memory/);
  assert.match(routes, /coach-memory-staff-only/);
  assert.match(routes, /coachMemory: C\.memoryOf\(a\)/);

  const ai = read('ai.js');
  assert.match(ai, /coachMemory: coachingBook\.memoryLines\(athlete\)/);
  assert.match(ai, /Memoria del coach per questo atleta/);

  const TODAY = '2026-12-23';
  const athlete = {
    id: 'a1', name: 'Rita', base: 2900, weight: 70,
    week: [null, null, null, null, null, null, null],
    foodLog: [], hydration: [], log: [], activities: [], notes: [],
    coachMemory: { preferences: 'colazione salata', avoidFoods: 'latticini', updatedAt: 1766000000000, updatedBy: 'st_x' }
  };
  const state = { athletes: [athlete], foods: [], schemes: [], notifications: [] };
  const listeners = {};
  const calls = [];
  const accepted = [];
  const toasts = [];
  const renders = [];
  const fieldValues = { preferences: 'colazione salata', constraints: 'lavoro a turni', avoidFoods: 'latticini', injuries: '', decisions: '' };
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function () { return null; },
    querySelector: function (selector) {
      const match = /\[data-memory-field="([^"]+)"\]/.exec(String(selector || ''));
      if (!match) return null;
      return { value: fieldValues[match[1]] || '' };
    },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {} }; },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
      api: function (method, apiPath, payload) {
        calls.push({ method: method, path: apiPath, payload: payload });
        if (method === 'DELETE') {
          return Promise.resolve({ ok: true, athleteId: payload.athleteId, coachMemory: { preferences: '', constraints: '', avoidFoods: '', injuries: '', decisions: '', updatedAt: 2, updatedBy: 'st_x' } });
        }
        return Promise.resolve({ ok: true, athleteId: payload.athleteId, coachMemory: Object.assign({}, payload, { updatedAt: 3, updatedBy: 'st_x' }) });
      },
      toast: function (message, bad) { toasts.push({ message: String(message), bad: !!bad }); },
      render: function () { renders.push(1); },
      confirmDialog: function (title, text, ok, go) { go(); }
    },
    getState: function () { return state; },
    getRole: function () { return 'coach'; },
    getMe: function () { return { staffId: 'st_x' }; },
    acceptCoaching: function (result) {
      accepted.push(result);
      if (result && result.coachMemory) state.athletes[0].coachMemory = result.coachMemory;
    }
  };
  const X = { esc: FC.util.esc, toast: FC.util.toast, render: FC.util.render, today: function () { return TODAY; }, api: FC.util.api };
  const window = {
    FC: FC,
    FCX: X,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  const context = {
    window: window,
    document: document,
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    setInterval: setInterval,
    clearInterval: clearInterval
  };
  vm.runInNewContext(read('extras-ai.js'), context);

  const html = window.FCAi.memoryCard(athlete);
  assert.match(html, /Memoria del coach per atleta/);
  assert.match(html, /data-memory-field="preferences"/);
  assert.match(html, /data-memory-field="constraints"/);
  assert.match(html, /data-memory-field="avoidFoods"/);
  assert.match(html, /data-memory-field="injuries"/);
  assert.match(html, /data-memory-field="decisions"/);
  assert.match(html, />colazione salata<\/textarea>/);
  assert.match(html, />latticini<\/textarea>/);
  assert.match(html, /data-ai="memory-save"/);
  assert.match(html, /data-ai="memory-clear"/);
  assert.match(html, /maxlength="1000"/);
  assert.match(html, /non cambia piano, diario o check-in/);

  function click(action) {
    const attrs = { 'data-ai': action, 'data-id': 'a1' };
    const button = { disabled: false, getAttribute: function (name) { return attrs[name] || null; } };
    const target = { closest: function (sel) { return sel === '[data-ai]' ? button : null; } };
    (listeners.click || []).forEach(function (fn) { fn({ target: target, preventDefault: function () {} }); });
    return button;
  }

  click('memory-save');
  return new Promise(function (resolve) { setImmediate(resolve); }).then(function () {
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].path, '/api/coaching/coach-memory');
    assert.equal(calls[0].payload.athleteId, 'a1');
    assert.equal(calls[0].payload.preferences, 'colazione salata');
    assert.equal(calls[0].payload.constraints, 'lavoro a turni');
    assert.equal(accepted.length, 1);
    assert.equal(renders.length, 1);
    assert.equal(toasts[toasts.length - 1].message, 'Memoria salvata');

    click('memory-clear');
    return new Promise(function (resolve2) { setImmediate(resolve2); });
  }).then(function () {
    assert.equal(calls.length, 2);
    assert.equal(calls[1].method, 'DELETE');
    assert.equal(calls[1].path, '/api/coaching/coach-memory');
    assert.equal(calls[1].payload.athleteId, 'a1');
    assert.equal(state.athletes[0].coachMemory.preferences, '', 'la memoria si cancella');
    assert.equal(toasts[toasts.length - 1].message, 'Memoria cancellata');
  });
});

test('l’atleta non ha il riquadro della memoria del coach', function () {
  const ui = read('extras-ai.js');
  assert.match(ui, /function memoryCard\(a\) \{\n    if \(!a \|\| role\(\) === 'atleta'\) return '';/);
  assert.match(ui, /memoryCard: memoryCard/);
});
