'use strict';

/* Avviso quando un accesso per assistenti somma tre chiamate MCP in errore nello
   stesso giorno: l'atleta riceve un avviso in app (e Web Push se attivo) con il
   nome dell'accesso e lo strumento dell'ultimo errore. Lo stesso accesso non lo
   ripete nello stesso giorno; una chiamata respinta per il tetto non è un errore
   e non conta, e il tocco apre il riquadro «Accessi per assistenti». */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function freshState() {
  return {
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [], hydration: [], week: ['s1', '', '', '', '', '', ''] }],
    schemes: [{ id: 's1', name: 'Giorno', load: 'moderato', meals: [] }],
    foods: [], nutritionPresets: null,
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
}

async function atTime(at, fn) {
  const real = Date.now;
  Date.now = function () { return at; };
  try { return await fn(); } finally { Date.now = real; }
}

function mcpBox(state, token, payload) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  return {
    capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {} },
      res: {
        setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
        writeHead: function (code) { capture.code = code; },
        end: function () { /* risposta vuota */ }
      },
      ready: true,
      state: state,
      today: '2026-12-15',
      version: '5.101.0',
      body: async function () { return payload; },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length }, entry);
        state.audit.push(item);
        return item;
      },
      notify: function (to, text, meta) {
        if (!Array.isArray(state.notifications)) state.notifications = [];
        const item = {
          id: 'n_' + (state.notifications.length + 1),
          kind: (meta && meta.kind) || 'message',
          to: to, text: text, meta: meta || {}, created: Date.now(), read: false
        };
        state.notifications.push(item);
        return item;
      }
    }
  };
}

async function callToolAt(state, token, toolName, args, at) {
  return await atTime(at, async function () {
    const box = mcpBox(state, token, {
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: toolName, arguments: args || {} }
    });
    assert.equal(await routes.publicHandle(box.ctx), true);
    return box.capture;
  });
}

function errorNotices(state) {
  return (state.notifications || []).filter(function (row) { return row.kind === 'assistant-errors'; });
}

test('tre chiamate in errore nello stesso giorno fanno nascere l’avviso una volta sola', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['plan:read'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  assert.equal(A.ERROR_NOTICE_CALLS, 3);

  const day = Date.UTC(2026, 11, 15, 9, 0, 0); /* 10:00 a Roma */
  await callToolAt(state, made.token, 'inventato', {}, day);
  await callToolAt(state, made.token, 'inventato', {}, day + 60000);
  assert.equal(errorNotices(state).length, 0, 'con due errori non nasce l’avviso');
  await callToolAt(state, made.token, 'get_diary', {}, day + 120000);
  const notices = errorNotices(state);
  assert.equal(notices.length, 1, 'al terzo errore nasce l’avviso');
  const notice = notices[0];
  assert.equal(notice.to, 'a1');
  assert.equal(notice.meta.accessId, made.access.id);
  assert.equal(notice.meta.date, '2026-12-15');
  assert.equal(notice.meta.tool, 'get_diary', 'porta lo strumento dell’ultimo errore');
  assert.equal(notice.meta.count, 3);
  assert.match(notice.text, /Claude/, 'porta il nome dell’accesso');
  assert.match(notice.text, /get_diary/, 'porta lo strumento dell’ultimo errore');

  await callToolAt(state, made.token, 'inventato', {}, day + 180000);
  assert.equal(errorNotices(state).length, 1, 'lo stesso accesso non lo ripete nello stesso giorno');

  const nextDay = Date.UTC(2026, 11, 16, 8, 0, 0); /* 09:00 a Roma del giorno dopo */
  await callToolAt(state, made.token, 'inventato', {}, nextDay);
  await callToolAt(state, made.token, 'inventato', {}, nextDay + 60000);
  await callToolAt(state, made.token, 'inventato', {}, nextDay + 120000);
  assert.equal(errorNotices(state).length, 2, 'il giorno dopo l’avviso può tornare');
  assert.equal(errorNotices(state)[1].meta.date, '2026-12-16');
});

test('una chiamata respinta per il tetto non è un errore e non conta', async function () {
  const state = freshState();
  const start = Date.UTC(2026, 11, 15, 9, 0, 0);
  const made = await atTime(start, async function () {
    return A.createAccess(state, 'a1', {
      label: 'Scrive', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 10
    });
  });
  assert.equal(made.ok, true);
  for (let i = 0; i < 10; i += 1) {
    await callToolAt(state, made.token, 'request_diary_entry', {
      date: '2026-12-15', meal: 'Colazione', foodName: 'Voce ' + i, kcal: 100
    }, start + i * 1000);
  }
  const capped = await callToolAt(state, made.token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Colazione', foodName: 'Oltre', kcal: 100
  }, start + 20000);
  assert.equal(capped.code, 429, 'oltre il tetto la richiesta si respinge');
  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.equal(row.calls[row.calls.length - 1].outcome, 'cap');

  await callToolAt(state, made.token, 'inventato', {}, start + 30000);
  await callToolAt(state, made.token, 'inventato', {}, start + 31000);
  assert.equal(errorNotices(state).length, 0, 'la chiamata respinta per il tetto non conta come errore');
  await callToolAt(state, made.token, 'inventato', {}, start + 32000);
  const notices = errorNotices(state);
  assert.equal(notices.length, 1, 'al terzo errore vero nasce l’avviso');
  assert.equal(notices[0].meta.count, 3, 'il tetto non si somma agli errori');
  assert.equal(notices[0].meta.tool, 'inventato');
});

test('il tocco sull’avviso apre il riquadro degli accessi, in app e dal Web Push', function () {
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const assistants = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.match(channels, /n\.kind === 'assistant-errors'/, 'l’avviso in app non si può toccare');
  assert.match(assistants, /note\.kind === 'assistant-errors'/, 'il tocco in app non apre il riquadro degli accessi');
  assert.match(app, /'assistant-errors': 'diario'/, 'il tocco dal Web Push non apre la scheda giusta');
  assert.match(app, /kind === 'assistant-errors'/, 'il tocco dal Web Push non apre il riquadro degli accessi');
});
