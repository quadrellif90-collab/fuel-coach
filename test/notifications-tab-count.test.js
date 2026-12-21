'use strict';
/* Conteggio delle notifiche dal coach ancora da leggere nella barra delle
   schede dell'atleta: il numero sta accanto alla scheda delle notifiche
   (Messaggi), si aggiorna quando ne arriva una o quando viene segnata letta,
   conta solo quelle dell'atleta e senza non lette sparisce. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'extras.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function makeUi(state, athlete) {
  const contentEl = { innerHTML: '' };
  const host = {
    innerHTML: '',
    lookups: 0,
    querySelector: function (sel) {
      if (sel !== '.athlete-content') return null;
      this.lookups += 1;
      return this.lookups % 2 === 0 ? contentEl : null;
    }
  };
  const FC = {
    util: {
      esc: function (value) { return String(value == null ? '' : value); },
      api: function () { return Promise.resolve({}); },
      toast: function () {},
      num: function (value) { return Number(value) || 0; },
      r0: function (value) { return String(Math.round(Number(value) || 0)); },
      today: function () { return '2026-12-21'; },
      save: function () {},
      render: function () {},
      uid: function (prefix) { return String(prefix || '') + '1'; }
    },
    model: {
      athleteById: function (id) {
        return (state.athletes || []).find(function (a) { return a.id === id; }) || null;
      },
      foodById: function () { return null; },
      schemeById: function () { return null; }
    },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getDay: function () { return 0; },
    workspace: function () { return 'classic'; },
    DAYS_FULL: [],
    LOADS: {}
  };
  const document = {
    addEventListener: function () {},
    getElementById: function (id) { return id === 'view-mio' ? host : null; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {} }; },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const window = {
    FC: FC,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} }
  };
  vm.runInNewContext(source, {
    window: window,
    document: document,
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    setInterval: setInterval,
    clearInterval: clearInterval
  });
  window.FCMessages = { athletePane: function () { return '<div class="card">Avvisi</div>'; } };
  window.FCAthlete.setThemeTab('messaggi');
  return { host: host, content: contentEl, window: window };
}

function navHtml(ui) {
  const match = /<nav class="athlete-nav[\s\S]*?<\/nav>/.exec(ui.host.innerHTML);
  assert.ok(match, 'manca la barra delle schede');
  return match[0];
}

function buttonOf(nav, id) {
  const pattern = new RegExp('<button[^>]*data-x-tab="' + id + '"[^>]*>[\\s\\S]*?<\\/button>');
  const match = pattern.exec(nav);
  assert.ok(match, 'manca la scheda ' + id);
  return match[0];
}

function fixture() {
  const athlete = { id: 'a1', name: 'Rita', notes: [], week: [], foodLog: [], hydration: [], log: [], activities: [] };
  const other = { id: 'a2', name: 'Bruno', notes: [], week: [], foodLog: [], hydration: [], log: [], activities: [] };
  const state = {
    athletes: [athlete, other],
    schemes: [],
    foods: [],
    notifications: [
      { id: 'n1', to: 'a1', kind: 'message', text: 'Nuova uno', read: false, created: 1000 },
      { id: 'n2', to: 'a1', kind: 'message', text: 'Letta due', read: true, created: 1100 },
      { id: 'n3', to: 'a1', kind: 'message', text: 'Nuova tre', read: false, created: 1200 },
      { id: 'n4', to: 'a2', kind: 'message', text: 'Di un altro', read: false, created: 1300 }
    ]
  };
  return { athlete: athlete, other: other, state: state };
}

test('il numero sta accanto alla scheda delle notifiche e conta solo le non lette dell’atleta', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  ui.window.FCAthlete.render({}, state);
  const nav = navHtml(ui);
  const messaggi = buttonOf(nav, 'messaggi');
  assert.match(messaggi, /<span class="count"/, 'manca il numero accanto alla scheda');
  assert.match(messaggi, />2<\/span>/, 'il numero dice due non lette');
  assert.match(messaggi, /title="2 notifiche da leggere"/, 'il numero si spiega');
  for (const id of ['oggi', 'piano', 'diario', 'salute', 'allenamenti', 'ricette', 'profilo']) {
    const button = buttonOf(nav, id);
    assert.doesNotMatch(button, /class="count"/, 'il numero non sta su ' + id);
  }
  assert.equal((nav.match(/class="count"/g) || []).length, 1, 'un solo numero nella barra');
});

test('si aggiorna quando una viene segnata letta e sparisce senza non lette', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  ui.window.FCAthlete.render({}, state);
  assert.match(buttonOf(navHtml(ui), 'messaggi'), />2<\/span>/);
  state.notifications[0].read = true;
  ui.window.FCAthlete.render({}, state);
  const one = buttonOf(navHtml(ui), 'messaggi');
  assert.match(one, />1<\/span>/, 'resta una sola non letta');
  assert.match(one, /title="1 notifica da leggere"/, 'al singolare il numero si spiega');
  state.notifications[2].read = true;
  ui.window.FCAthlete.render({}, state);
  const nav = navHtml(ui);
  const none = buttonOf(nav, 'messaggi');
  assert.doesNotMatch(none, /class="count"/, 'senza non lette il numero sparisce');
  assert.doesNotMatch(nav, /class="count"/, 'nessun numero nella barra');
});

test('torna quando ne arriva una e non conta quelle degli altri', function () {
  const { athlete, state } = fixture();
  state.notifications.forEach(function (n) { if (n.to === 'a1') n.read = true; });
  const ui = makeUi(state, athlete);
  ui.window.FCAthlete.render({}, state);
  assert.doesNotMatch(buttonOf(navHtml(ui), 'messaggi'), /class="count"/);
  state.notifications.push({ id: 'n5', to: 'a1', kind: 'message', text: 'Nuova cinque', read: false, created: 1400 });
  ui.window.FCAthlete.render({}, state);
  assert.match(buttonOf(navHtml(ui), 'messaggi'), />1<\/span>/, 'arriva una nuova non letta e il numero torna');
  state.notifications.push({ id: 'n6', to: 'a2', kind: 'message', text: 'Nuova di un altro', read: false, created: 1500 });
  ui.window.FCAthlete.render({}, state);
  assert.match(buttonOf(navHtml(ui), 'messaggi'), />1<\/span>/, 'le notifiche degli altri non si contano');
});

test('il numero si calcola a ogni disegno dalle notifiche dell’atleta', function () {
  assert.match(source, /function unreadNotifFor\(a\) \{/, 'manca il conteggio delle non lette');
  assert.match(source, /return rows\.filter\(function \(n\) \{ return n && n\.to === a\.id && !n\.read; \}\)\.length;/,
    'conta solo le non lette dell’atleta');
  assert.match(source, /t\.id === 'messaggi' && unreadNotifs/, 'il numero sta sulla sola scheda Messaggi');
  assert.match(source, /'<span class="count" title="' \+ unreadNotifs/, 'manca il numero accanto alla scheda');
  assert.match(html, /\.athlete-nav button\{position:relative;/, 'il numero si ancora alla scheda');
  assert.match(html, /\.athlete-nav button \.count\{/, 'manca lo stile del numero nella barra');
});
