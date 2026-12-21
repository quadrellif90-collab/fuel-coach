'use strict';
/* Filtro «Solo da leggere» nell'elenco delle notifiche dal coach dell'atleta:
   mostra soltanto le non lette e dice quante sono; spegnendolo tornano tutte.
   Il filtro non cancella niente, non tocca le notifiche degli altri e si
   azzera ricaricando l'app, e senza non lette lo dice. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const channelsSource = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function makeUi(state, athlete) {
  const listeners = { click: [], change: [], visibilitychange: [] };
  const flags = { unreadOnly: false };
  const apiCalls = [];
  const FC = {
    util: {
      api: function (method, url) {
        apiCalls.push({ method: method, url: url });
        if (url.indexOf('/api/channels') === 0) {
          return Promise.resolve({
            status: { email: {}, telegram: { configured: false }, whatsapp: { configured: false } }
          });
        }
        if (url.indexOf('/api/messages') === 0) {
          return Promise.resolve({ messages: [], counterparts: [] });
        }
        return Promise.resolve({});
      },
      esc: function (value) { return String(value == null ? '' : value); },
      render: function () {},
      save: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getNotifUnreadOnly: function () { return flags.unreadOnly; },
    setNotifUnreadOnly: function (on) { flags.unreadOnly = !!on; },
    render: function () {}
  };
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    toast: function () {},
    render: function () {},
    state: function () { return state; },
    athleteById: function (id) { return id === athlete.id ? athlete : null; },
    today: function () { return '2026-12-21'; },
    when: function (at) { return 'quando ' + at; },
    r0: function (n) { return String(n); }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  };
  const window = { FC: FC, FCX: X };
  vm.runInNewContext(channelsSource, {
    window: window,
    document: document,
    location: { origin: 'https://fuel-coach.example' },
    navigator: { userAgent: '' },
    Promise: Promise,
    Date: Date,
    console: console
  });
  return { flags: flags, window: window, apiCalls: apiCalls, listeners: listeners };
}

function fixture() {
  const athlete = { id: 'a1', name: 'Rita', notes: [] };
  const other = { id: 'a2', name: 'Bruno', notes: [] };
  const state = {
    athletes: [athlete, other],
    notifications: [
      { id: 'n1', to: 'a1', kind: 'message', text: 'Avviso nuovo uno', read: false, created: 1000 },
      { id: 'n2', to: 'a1', kind: 'message', text: 'Avviso letto due', read: true, created: 1100 },
      { id: 'n3', to: 'a1', kind: 'message', text: 'Avviso nuovo tre', read: false, created: 1200 },
      { id: 'n4', to: 'a2', kind: 'message', text: 'Avviso di un altro atleta', read: false, created: 1300 }
    ]
  };
  return { athlete: athlete, other: other, state: state };
}

test('spento mostra tutte le notifiche dell’atleta e dice quante non lette ci sono', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  const html = ui.window.FCMessages.athletePane(athlete);
  assert.match(html, /Solo da leggere/, 'manca l’interruttore nell’elenco');
  assert.match(html, /data-notif-unread="1">/, 'l’interruttore nasce spento');
  assert.match(html, /Avviso nuovo uno/);
  assert.match(html, /Avviso letto due/, 'spento mostra anche le già lette');
  assert.match(html, /Avviso nuovo tre/);
  assert.doesNotMatch(html, /Avviso di un altro atleta/, 'le notifiche degli altri non entrano');
  assert.match(html, /2 da leggere/, 'dice quante non lette ci sono');
  assert.equal(state.notifications.length, 4, 'il filtro non cancella niente');
});

test('acceso mostra soltanto le non lette e dice quante sono', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  ui.flags.unreadOnly = true;
  const html = ui.window.FCMessages.athletePane(athlete);
  assert.match(html, /data-notif-unread="1" checked/, 'l’interruttore si vede acceso');
  assert.match(html, /Avviso nuovo uno/);
  assert.match(html, /Avviso nuovo tre/);
  assert.doesNotMatch(html, /Avviso letto due/, 'le già lette non compaiono');
  assert.doesNotMatch(html, /Avviso di un altro atleta/, 'le notifiche degli altri non entrano');
  assert.match(html, /2 notifiche da leggere/, 'dice quante non lette sono');
  assert.equal(state.notifications.length, 4, 'il filtro non cancella niente');
  assert.equal(state.notifications.find(n => n.id === 'n2').read, true, 'le già lette restano lette');
  assert.equal(state.notifications.find(n => n.id === 'n4').read, false, 'le notifiche degli altri restano come sono');
  assert.equal(ui.apiCalls.every(call => call.method === 'GET'), true, 'il filtro non manda scritture al server');
});

test('acceso, una notifica segnata letta sparisce e il conteggio cala', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  ui.flags.unreadOnly = true;
  state.notifications.find(n => n.id === 'n1').read = true;
  const html = ui.window.FCMessages.athletePane(athlete);
  assert.doesNotMatch(html, /Avviso nuovo uno/);
  assert.match(html, /Avviso nuovo tre/);
  assert.doesNotMatch(html, /Avviso letto due/);
  assert.match(html, /1 notifica da leggere/, 'al singolare dice una sola non letta');
});

test('acceso senza notifiche non lette lo dice', function () {
  const { athlete, state } = fixture();
  state.notifications.forEach(function (n) { if (n.to === 'a1') n.read = true; });
  const ui = makeUi(state, athlete);
  ui.flags.unreadOnly = true;
  const html = ui.window.FCMessages.athletePane(athlete);
  assert.match(html, /data-notif-unread="1" checked/, 'l’interruttore resta per spegnerlo');
  assert.match(html, /Solo da leggere/);
  assert.match(html, /Nessuna notifica da leggere/);
  assert.doesNotMatch(html, /Avviso letto due/, 'nessuna riga letta con il filtro acceso');
  assert.equal(state.notifications.length, 4, 'il filtro non cancella niente');
});

test('spegnendolo tornano tutte', function () {
  const { athlete, state } = fixture();
  const ui = makeUi(state, athlete);
  ui.flags.unreadOnly = true;
  let html = ui.window.FCMessages.athletePane(athlete);
  assert.doesNotMatch(html, /Avviso letto due/);
  ui.flags.unreadOnly = false;
  html = ui.window.FCMessages.athletePane(athlete);
  assert.match(html, /Avviso letto due/, 'spento tornano anche le già lette');
  assert.match(html, /Avviso nuovo uno/);
  assert.match(html, /Avviso nuovo tre/);
  assert.equal(state.notifications.length, 4, 'niente viene cancellato');
});

test('il filtro vive solo a schermo e si azzera ricaricando l’app', function () {
  assert.match(appSource, /notifUnreadOnly: false/, 'manca lo stato in memoria del filtro');
  const block = /if \(t\.hasAttribute && t\.hasAttribute\('data-notif-unread'\)\) \{[\s\S]*?\n    \}/.exec(appSource);
  assert.ok(block, 'manca il gestore dell’interruttore');
  assert.match(block[0], /UI\.notifUnreadOnly = !!t\.checked/, 'l’interruttore aggiorna lo stato in memoria');
  assert.match(block[0], /render\(\)/, 'l’interruttore ridisegna l’elenco');
  assert.doesNotMatch(block[0], /save\(/, 'il filtro non salva nello stato');
  assert.doesNotMatch(block[0], /api\(/, 'il filtro non chiama il server');
  assert.doesNotMatch(channelsSource, /localStorage|sessionStorage/, 'il filtro non si conserva nel browser');
  assert.match(appSource, /FC\.getNotifUnreadOnly = function \(\) \{ return !!UI\.notifUnreadOnly; \}/,
    'le viste aggiuntive leggono lo stesso filtro');
  assert.match(appSource, /var visible = onlyUnread \? notifs\.filter\(function \(n\) \{ return !n\.read; \}\) : notifs;/,
    'la scheda filtra solo le notifiche dell’atleta');
  assert.match(appSource, /data-notif-unread="1"/, 'manca l’interruttore nella scheda Notifiche dal coach');
  assert.match(appSource, /Solo da leggere/, 'manca l’etichetta nella scheda Notifiche dal coach');
  assert.match(appSource, /Nessuna notifica da leggere/, 'senza non lette la scheda lo dice');
  assert.match(channelsSource, /data-notif-unread="1"/, 'manca l’interruttore nell’elenco Avvisi');
  assert.match(channelsSource, /Solo da leggere/, 'manca l’etichetta nell’elenco Avvisi');
  assert.match(channelsSource, /Nessuna notifica da leggere/, 'senza non lette l’elenco lo dice');
});
