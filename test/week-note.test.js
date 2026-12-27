'use strict';

/* Nota settimanale del coach: il coach la scrive o la modifica dalla scheda
   dell'atleta scegliendo la settimana (massimo 500 caratteri); l'atleta la
   legge in sola lettura nella schermata Settimana della settimana scelta.
   Non tocca piano, diario o check-in e resta visibile solo al suo atleta e
   allo staff. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const coachingBook = require('../coaching');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('nota settimanale: il coach la scrive dalla scheda atleta e il server la conserva', function () {
  const coaching = read('extras-coaching.js');
  const app = read('app.js');
  const server = read('server.js');
  const routes = read('routes/coaching.js');
  const extras = read('extras.js');

  assert.match(coaching, /function weekNoteCard\(a\)/);
  assert.match(coaching, /data-coaching="week-note-prev"/);
  assert.match(coaching, /data-coaching="week-note-next"/);
  assert.match(coaching, /id="coachingWeekNote"/);
  assert.match(coaching, /maxlength="500"/);
  assert.match(coaching, /button\('week-note-save'/);
  assert.match(coaching, /save\('POST', 'week-note'/);
  assert.match(coaching, /product \+ weekNoteCard\(a\) \+ races/);
  assert.match(coaching, /C\.weekStart\(X\.today\(\)\)/);

  assert.match(app, /if \(!Array\.isArray\(a\.weeklyCoachNotes\)\) a\.weeklyCoachNotes = \[\];/);
  assert.match(app, /'coachingIntro', 'weeklyCoachNotes', 'coachMemory'\]/);
  assert.match(app, /'planRevision', 'coachingIntro', 'weeklyCoachNotes', 'coachMemory'\]/);

  assert.match(server, /'weeklyReviews', 'weeklyCoachNotes'/);
  assert.match(server, /'weeklyReviews','weeklyCoachNotes'/);

  assert.match(routes, /\/api\/coaching\/week-note/);
  assert.match(routes, /access\.canWeeklyDecision\(ctx\.role\)/);
  assert.match(routes, /weeklyCoachNotes: list\(a\.weeklyCoachNotes\)/);

  assert.match(extras, /a\.weeklyCoachNotes/);
  assert.match(extras, /Nota settimanale del coach/);
});

function createCoachUi(role) {
  const TODAY = '2026-12-23'; /* mercoledì: lunedì 21, domenica 27 */
  const athlete = {
    id: 'a1', name: 'Rita', base: 2900, weight: 70,
    week: [null, null, null, null, null, null, null],
    log: [], foodLog: [], hydration: [], activities: [], notes: [],
    planRequests: [], planHistory: [], fuelTrials: [], sweatTests: [], sessionReviews: [],
    weeklyCoachNotes: [
      { week: '2026-12-21', text: 'Nota attuale' },
      { week: '2026-12-14', text: 'Nota vecchia' }
    ]
  };
  const state = { athletes: [athlete], foods: [], schemes: [], notifications: [] };
  const listeners = {};
  const calls = [];
  const renders = [];
  const accepted = [];
  const toasts = [];
  const inputValues = {};
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function (id) {
      if (id === 'coachingWeekNote') return { value: inputValues.coachingWeekNote || '' };
      return null;
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {}, click: function () {}, remove: function () {} }; },
    body: { appendChild: function () {} },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value); },
      api: function (method, path, payload) {
        calls.push({ method: method, path: path, payload: payload });
        var note = { week: payload.week, text: payload.text };
        return Promise.resolve({ ok: true, athleteId: payload.athleteId, weeklyCoachNotes: payload.text ? [note] : [] });
      },
      toast: function (message) { toasts.push(String(message)); },
      closeModal: function () {},
      openModal: function () {},
      confirmDialog: function () {}
    },
    model: {
      athleteById: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; }
    },
    getState: function () { return state; },
    getRole: function () { return role; },
    acceptCoaching: function (result) {
      accepted.push(result);
      if (result && result.weeklyCoachNotes) state.athletes[0].weeklyCoachNotes = result.weeklyCoachNotes;
    }
  };
  const X = {
    esc: FC.util.esc,
    api: FC.util.api,
    today: function () { return TODAY; },
    dateLabel: function (value) { return String(value || ''); },
    render: function () { renders.push(1); },
    toast: function (message) { toasts.push(String(message)); }
  };
  const window = {
    FC: FC,
    FCX: X,
    FCCoachingBook: coachingBook,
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
  vm.runInNewContext(read('extras-coaching.js'), context);
  function click(action, extra) {
    const attrs = Object.assign({ 'data-coaching': action, 'data-coaching-athlete': 'a1' }, extra || {});
    const button = {
      disabled: false,
      getAttribute: function (name) { return attrs[name] || null; }
    };
    const target = {
      closest: function (sel) { return sel === '[data-coaching]' ? button : null; }
    };
    (listeners.click || []).forEach(function (fn) { fn({ target: target, preventDefault: function () {} }); });
    return button;
  }
  return {
    window: window,
    athlete: athlete,
    calls: calls,
    renders: renders,
    accepted: accepted,
    toasts: toasts,
    inputValues: inputValues,
    click: click
  };
}

test('nota settimanale: la scheda del coach sceglie la settimana e mostra solo la nota di quella', function () {
  const ui = createCoachUi('coach');
  const html = ui.window.FCCoaching.weekNoteCard(ui.athlete);

  assert.match(html, /Nota settimanale del coach/);
  assert.match(html, /id="coachingWeekNote"/);
  assert.match(html, /maxlength="500"/);
  assert.match(html, />Nota attuale<\/textarea>/);
  assert.doesNotMatch(html, /Nota vecchia/);
  assert.match(html, /data-week-note-week="2026-12-21"/);
  assert.match(html, /data-coaching="week-note-save"/);

  ui.click('week-note-prev');
  const previous = ui.window.FCCoaching.weekNoteCard(ui.athlete);
  assert.match(previous, />Nota vecchia<\/textarea>/);
  assert.doesNotMatch(previous, /Nota attuale/);
  assert.match(previous, /data-week-note-week="2026-12-14"/);
  assert.equal(ui.renders.length, 1, 'il cambio settimana ridisegna la scheda');

  ui.click('week-note-next');
  const current = ui.window.FCCoaching.weekNoteCard(ui.athlete);
  assert.match(current, />Nota attuale<\/textarea>/);
  assert.equal(ui.renders.length, 2);
});

test('nota settimanale: salva la settimana scelta con il testo e aggiorna la scheda', async function () {
  const ui = createCoachUi('coach');
  ui.inputValues.coachingWeekNote = 'Nuova nota';
  const button = ui.click('week-note-save', { 'data-week-note-week': '2026-12-21' });
  await new Promise(function (resolve) { setImmediate(resolve); });

  assert.equal(ui.calls.length, 1);
  assert.equal(ui.calls[0].method, 'POST');
  assert.equal(ui.calls[0].path, '/api/coaching/week-note');
  assert.equal(ui.calls[0].payload.athleteId, 'a1');
  assert.equal(ui.calls[0].payload.week, '2026-12-21');
  assert.equal(ui.calls[0].payload.text, 'Nuova nota');
  assert.equal(ui.accepted.length, 1);
  assert.equal(ui.renders.length, 1);
  assert.equal(ui.athlete.weeklyCoachNotes[0].text, 'Nuova nota');
  assert.equal(ui.toasts[ui.toasts.length - 1], 'Salvato');
  assert.equal(button.disabled, true);

  ui.inputValues.coachingWeekNote = '';
  ui.click('week-note-save', { 'data-week-note-week': '2026-12-21' });
  await new Promise(function (resolve) { setImmediate(resolve); });
  assert.equal(ui.calls.length, 2);
  assert.equal(ui.calls[1].payload.athleteId, 'a1');
  assert.equal(ui.calls[1].payload.week, '2026-12-21');
  assert.equal(ui.calls[1].payload.text, '');
  assert.equal(ui.athlete.weeklyCoachNotes.length, 0, 'nota vuota = tolta');
});

test('nota settimanale: lo staff non coach la legge in sola lettura, senza campo né salvataggio', function () {
  const ui = createCoachUi('nutrizionista');
  const html = ui.window.FCCoaching.weekNoteCard(ui.athlete);
  assert.match(html, /Nota attuale/);
  assert.match(html, /week-coach-note-text/);
  assert.match(html, /data-coaching="week-note-prev"/);
  assert.doesNotMatch(html, /id="coachingWeekNote"|week-note-save/);
});
