'use strict';
/* Apri il messaggio dalla notifica: nell'elenco delle notifiche dal coach
   dell'atleta il tocco su un avviso di messaggio apre la scheda «Messaggi» sul
   thread con il coach e lo segna letto; un avviso già letto si apre allo stesso
   modo senza riscrivere niente, gli avvisi degli assistenti restano come sono e
   il thread dei messaggi non cambia. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const assistantsSource = fs.readFileSync(path.join(root, 'extras-assistants.js'), 'utf8');
const channelsSource = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function fixture() {
  const athlete = {
    id: 'a1', name: 'Rita',
    notes: [{ id: 'm1', date: '2026-12-20', at: 1000, text: 'Messaggio nel thread', author: 'coach' }]
  };
  const state = {
    athletes: [athlete],
    schemes: [],
    foods: [],
    notifications: [
      { id: 'n_msg_1', to: 'a1', kind: 'message', text: 'Avviso di messaggio nuovo', read: false, created: 1000 },
      { id: 'n_msg_2', to: 'a1', kind: 'message', text: 'Avviso di messaggio già letto', read: true, created: 1100 },
      { id: 'n_ass_1', to: 'a1', kind: 'assistant-expiry', text: 'Accesso in scadenza', read: false, created: 1200 },
      { id: 'n_chk_1', to: 'a1', kind: 'checkin-missing', text: 'Manca il check-in', read: false, created: 1300 }
    ]
  };
  return { athlete: athlete, state: state };
}

function makeAssistants(state, athlete) {
  const listeners = { click: [], change: [] };
  const calls = { api: [], tabs: [], renders: 0, modals: 0, scroll: 0, focus: 0 };
  const timers = [];
  const card = {
    attrs: {},
    setAttribute: function (name, value) { this.attrs[name] = value; },
    scrollIntoView: function () { calls.scroll += 1; },
    focus: function () { calls.focus += 1; }
  };
  const FC = {
    util: {
      api: function (method, url, payload) {
        calls.api.push({ method: method, url: url, payload: payload });
        if (method === 'GET' && url === '/api/assistant/access') {
          return Promise.resolve({ accesses: [], requests: [], scopes: [], endpoint: '/api/mcp', consentText: '' });
        }
        return Promise.resolve({});
      },
      openModal: function () { calls.modals += 1; },
      closeModal: function () {},
      toast: function () {},
      field: function () { return ''; },
      confirmDialog: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getState: function () { return state; },
    LOADS: {},
    DAYS_FULL: []
  };
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    toast: function () {},
    render: function () { calls.renders += 1; },
    state: function () { return state; },
    athleteById: function (id) { return id === athlete.id ? athlete : null; },
    when: function (at) { return 'quando ' + at; },
    r0: function (n) { return String(n); },
    byId: function () { return null; }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function (selector) {
      if (selector === '[data-msg-card]') return card;
      return null;
    },
    querySelectorAll: function () { return []; },
    getElementById: function () { return null; },
    activeElement: null
  };
  const window = {
    FC: FC,
    FCX: X,
    FCAthlete: { setThemeTab: function (tab) { calls.tabs.push(tab); } }
  };
  vm.runInNewContext(assistantsSource, {
    window: window,
    document: document,
    location: { origin: 'https://fuel-coach.example' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: function (fn) { timers.push(fn); return timers.length; },
    clearTimeout: function () {}
  });
  async function tap(id) {
    let prevented = 0;
    const target = {
      closest: function (sel) {
        if (sel === '[data-notif-open]') {
          return { getAttribute: function (name) { return name === 'data-notif-open' ? id : null; } };
        }
        return null;
      }
    };
    listeners.click.forEach(function (fn) {
      fn({ target: target, preventDefault: function () { prevented += 1; } });
    });
    for (let i = 0; i < 4; i += 1) {
      while (timers.length) timers.shift()();
      await new Promise(resolve => setImmediate(resolve));
    }
    return prevented;
  }
  return { calls: calls, tap: tap, card: card };
}

function makeChannels(state, athlete) {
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
        return Promise.resolve({ messages: [], counterparts: [] });
      },
      esc: function (value) { return String(value == null ? '' : value); },
      render: function () {},
      save: function () {}
    },
    model: {
      athleteById: function (id) { return id === athlete.id ? athlete : null; },
      foodById: function () { return null; },
      schemeById: function () { return null; }
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getState: function () { return state; },
    getNotifUnreadOnly: function () { return false; }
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
    addEventListener: function () {},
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
  return window;
}

function messageRow(html, id) {
  const marker = 'data-notif-open="' + id + '"';
  const at = html.indexOf(marker);
  assert.ok(at >= 0, 'l’avviso ' + id + ' non si può toccare');
  const start = html.lastIndexOf('<div class="list-row"', at);
  const next = html.indexOf('<div class="list-row"', at);
  return html.slice(start, next < 0 ? html.length : next);
}

test('il tocco su un avviso di messaggio apre la scheda «Messaggi» e lo segna letto', async function () {
  const { athlete, state } = fixture();
  const ui = makeAssistants(state, athlete);
  const threadBefore = JSON.stringify(athlete.notes);
  const prevented = await ui.tap('n_msg_1');
  assert.equal(prevented, 1, 'il tocco è gestito');
  const note = state.notifications.find(n => n.id === 'n_msg_1');
  assert.equal(note.read, true, 'l’avviso si segna letto');
  assert.equal(ui.calls.api.some(c => c.method === 'POST' && c.url === '/api/notifications' && c.payload && c.payload.id === 'n_msg_1'), true,
    'la lettura arriva al server');
  assert.equal(ui.calls.tabs[ui.calls.tabs.length - 1], 'messaggi', 'si apre la scheda «Messaggi»');
  assert.equal(ui.calls.renders >= 1, true, 'la scheda si ridisegna');
  assert.equal(ui.calls.scroll >= 1, true, 'il thread con il coach viene raggiunto');
  assert.equal(ui.calls.focus >= 1, true, 'il thread con il coach prende il fuoco');
  assert.equal(ui.card.attrs.tabindex, '-1', 'il thread si può raggiungere da tastiera');
  assert.equal(JSON.stringify(athlete.notes), threadBefore, 'il thread dei messaggi non cambia');
  assert.equal(ui.calls.modals, 0, 'il riquadro degli assistenti non si apre');
});

test('un avviso già letto si apre allo stesso modo senza riscrivere niente', async function () {
  const { athlete, state } = fixture();
  const ui = makeAssistants(state, athlete);
  const threadBefore = JSON.stringify(athlete.notes);
  await ui.tap('n_msg_2');
  assert.equal(state.notifications.find(n => n.id === 'n_msg_2').read, true);
  assert.equal(ui.calls.api.some(c => c.method === 'POST' && c.url === '/api/notifications'), false,
    'un avviso già letto non manda un’altra lettura');
  assert.equal(ui.calls.tabs[ui.calls.tabs.length - 1], 'messaggi', 'si apre la stessa scheda');
  assert.equal(ui.calls.renders >= 1, true);
  assert.equal(JSON.stringify(athlete.notes), threadBefore, 'il thread dei messaggi non cambia');
});

test('gli avvisi degli assistenti e del check-in restano come sono', async function () {
  const { athlete, state } = fixture();
  const ui = makeAssistants(state, athlete);
  await ui.tap('n_ass_1');
  assert.equal(state.notifications.find(n => n.id === 'n_ass_1').read, true, 'l’avviso dell’assistente si segna letto');
  assert.equal(ui.calls.tabs[ui.calls.tabs.length - 1], 'diario', 'l’avviso dell’assistente apre il Diario');
  assert.equal(ui.calls.modals >= 1, true, 'il riquadro degli assistenti si apre come prima');
  assert.equal(ui.calls.scroll, 0, 'non porta al thread dei messaggi');
  await ui.tap('n_chk_1');
  assert.equal(ui.calls.tabs[ui.calls.tabs.length - 1], 'salute', 'il check-in mancante apre la scheda Salute');
});

test('nell’elenco l’avviso di messaggio si tocca e gli altri restano come sono', function () {
  const { athlete, state } = fixture();
  const html = makeChannels(state, athlete).FCMessages.athletePane(athlete);
  assert.match(html, /data-msg-card="1"/, 'manca l’ancora del thread con il coach');
  assert.match(html, /data-notif-open="n_msg_1"/, 'l’avviso di messaggio non si può toccare');
  assert.match(html, /data-notif-open="n_msg_2"/, 'anche l’avviso già letto si tocca');
  assert.match(html, /data-notif-open="n_ass_1"/, 'l’avviso dell’assistente si tocca come prima');
  assert.match(html, /data-notif-open="n_chk_1"/, 'l’avviso del check-in si tocca come prima');
  const unreadRow = messageRow(html, 'n_msg_1');
  assert.match(unreadRow, /data-notif-read="n_msg_1"/, 'l’avviso non letto si può segnare letto');
  const readRow = messageRow(html, 'n_msg_2');
  assert.doesNotMatch(readRow, /data-notif-read=/, 'l’avviso già letto non ha «Letto»');
  const long = state.notifications.find(n => n.id === 'n_msg_1');
  long.text = 'x'.repeat(200);
  const again = makeChannels(state, athlete).FCMessages.athletePane(athlete);
  assert.match(again, /x{120}…/, 'il testo dell’avviso resta accorciato come prima');
});

test('HTTP: la lettura dell’avviso non tocca il thread dei messaggi', { timeout: 180000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-notif-open-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    TELEGRAM_BOT_USERNAME: '',
    TELEGRAM_WEBHOOK_SECRET: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_VERIFY_TOKEN: '',
    WHATSAPP_APP_SECRET: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        if (await waitReady(base)) return;
      } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch (_) { parsed = text; }
    return { status: response.status, body: parsed };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  await start();
  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  const archive = await request('GET', '/api/state', admin.token);
  const athleteA = archive.body.athletes[0];
  const passA = crypto.randomBytes(18).toString('hex');
  const setPass = await request('POST', '/api/code', admin.token, { id: athleteA.id, code: passA });
  assert.equal(setPass.status, 200, 'password atleta: ' + JSON.stringify(setPass.body));
  const sessionA = await login(archive.body.auth[athleteA.id].user, passA);

  const made = await request('POST', '/api/groups', coach.token, { name: 'Solo A', ids: [athleteA.id] });
  assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body));
  const sent = await request('POST', '/api/notify-group', coach.token, {
    groupId: made.body.group.id, text: 'Avviso di messaggio', channels: []
  });
  assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body));
  const note = sent.body.notifications[0];
  const threadSent = await request('POST', '/api/messages', coach.token, {
    athleteId: athleteA.id, text: 'Messaggio nel thread'
  });
  assert.equal(threadSent.status, 200, 'messaggio nel thread: ' + JSON.stringify(threadSent.body));

  const threadBefore = (await request('GET', '/api/messages?athleteId=' + athleteA.id, sessionA.token)).body.messages.map(row => row.text);
  assert.equal(threadBefore.includes('Messaggio nel thread'), true);
  const before = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
  assert.equal(before.find(n => n.id === note.id).read, false, 'l’avviso nasce non letto');

  const read = await request('POST', '/api/notifications', sessionA.token, { id: note.id });
  assert.equal(read.status, 200, 'l’avviso si segna letto');

  const after = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
  assert.equal(after.find(n => n.id === note.id).read, true, 'l’avviso risulta letto');
  assert.equal(after.length, before.length, 'nessuna notifica viene cancellata');
  const threadAfter = (await request('GET', '/api/messages?athleteId=' + athleteA.id, sessionA.token)).body.messages.map(row => row.text);
  assert.deepEqual(threadAfter, threadBefore, 'il thread dei messaggi non cambia');

  const again = await request('POST', '/api/notifications', sessionA.token, { id: note.id });
  assert.equal(again.status, 200, 'un avviso già letto si riapre senza riscrivere niente');
  const threadAgain = (await request('GET', '/api/messages?athleteId=' + athleteA.id, sessionA.token)).body.messages.map(row => row.text);
  assert.deepEqual(threadAgain, threadBefore, 'il thread resta com’era');
});

test('le schermate collegano il tocco dell’avviso di messaggio', function () {
  assert.match(channelsSource, /var openable = fullText \|\| n\.kind === 'message';/, 'manca il tocco sull’avviso di messaggio');
  assert.match(channelsSource, /data-msg-card="1"/, 'manca l’ancora del thread con il coach');
  assert.match(appSource, /data-notif-open="' \+ esc\(n\.id\) \+ '"/, 'manca il tocco nella scheda Notifiche dal coach');
  assert.match(appSource, /n\.kind === 'message'\s*\n\s*\? '<button type="button" data-notif-open=/, 'la scheda rende toccabile solo l’avviso di messaggio');
  assert.match(assistantsSource, /var message = !!\(note && note\.kind === 'message'\)/, 'manca il riconoscimento dell’avviso di messaggio');
  assert.match(assistantsSource, /setThemeTab\(checkin \? 'salute' : \(message \? 'messaggi' : 'diario'\)\)/, 'il tocco non apre la scheda «Messaggi»');
  assert.match(assistantsSource, /if \(note && !note\.read\) \{/, 'un avviso già letto non deve riscrivere niente');
  assert.match(assistantsSource, /document\.querySelector\('\[data-msg-card\]'\)/, 'il tocco non porta al thread con il coach');
});
