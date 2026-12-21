'use strict';

/* Registro delle chiamate MCP dell'accesso: ogni accesso mostra le ultime venti
   chiamate con ora, nome dello strumento ed esito (riuscita, rifiutata per il
   tetto o in errore), lette dall'archivio di quell'accesso e senza gli argomenti
   né i dati letti. Oltre venti si tengono le più recenti; una chiamata respinta
   per il tetto non nasconde le altre e la revoca chiude anche il registro. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function freshState() {
  return {
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [], hydration: [] }],
    schemes: [], nutritionPresets: null,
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
      version: '5.99.0',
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
      },
      fire: function () { return null; }
    }
  };
}

function uiBox(state, athleteId) {
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: '/api/assistant/access',
      req: { method: 'GET', headers: {} },
      res: {},
      role: 'atleta',
      selfId: athleteId,
      ready: true,
      ip: '',
      state: state,
      body: async function () { return {}; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length }, entry);
        state.audit.push(item);
        return item;
      }
    }
  };
}

async function callAt(state, token, toolName, args, at) {
  return await atTime(at, async function () {
    const box = mcpBox(state, token, {
      jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: toolName, arguments: args || {} }
    });
    assert.equal(await routes.publicHandle(box.ctx), true);
    return box;
  });
}

test('il registro tiene solo ora, strumento ed esito e oltre venti tiene le più recenti', function () {
  assert.equal(A.CALL_LOG_MAX, 20);
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['plan:read'], expiresInDays: 30 }, 1000);
  const access = A.findAccess(state, made.token, 1000);
  assert.deepEqual(A.publicAccess(access).calls, [], 'un accesso nuovo nasce senza chiamate');
  const t0 = 5000;
  A.recordCall(access, 'get_plan', 'ok', t0);
  A.recordCall(access, 'request_diary_entry', 'cap', t0 + 1000);
  A.recordCall(access, 'get_diary', 'error', t0 + 2000);
  const calls = A.publicAccess(access).calls;
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[0], { at: t0, tool: 'get_plan', outcome: 'ok' });
  assert.deepEqual(calls[1], { at: t0 + 1000, tool: 'request_diary_entry', outcome: 'cap' });
  assert.deepEqual(calls[2], { at: t0 + 2000, tool: 'get_diary', outcome: 'error' });
  assert.deepEqual(Object.keys(calls[0]).sort(), ['at', 'outcome', 'tool'], 'senza argomenti né dati letti');

  for (let i = 0; i < 25; i += 1) A.recordCall(access, 'strumento ' + i, 'ok', t0 + 3000 + i);
  const kept = A.publicAccess(access).calls;
  assert.equal(kept.length, 20, 'oltre venti si tengono le più recenti');
  assert.equal(kept[0].tool, 'strumento 5', 'la più vecchia delle venti resta');
  assert.equal(kept[19].tool, 'strumento 24');
  assert.equal(state.assistantAccesses.find((row) => row.id === access.id).calls.length, 20, 'anche l’archivio tiene venti');
});

test('la revoca chiude anche il registro e la rotazione lascia il nuovo senza chiamate', function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['plan:read'], expiresInDays: 30 }, 1000);
  const access = A.findAccess(state, made.token, 1000);
  A.recordCall(access, 'get_plan', 'ok', 2000);
  A.recordCall(access, 'get_plan', 'error', 3000);
  assert.equal(A.publicAccess(access).calls.length, 2);
  const paused = A.pauseAccess(state, 'a1', made.access.id, 4000);
  assert.equal(paused.ok, true);
  assert.equal(A.publicAccess(state.assistantAccesses.find((row) => row.id === made.access.id)).calls.length, 2, 'la sospensione non chiude il registro');
  const resumed = A.resumeAccess(state, 'a1', made.access.id, 5000);
  assert.equal(resumed.ok, true);
  const rotated = A.rotateAccess(state, 'a1', made.access.id, 6000);
  assert.equal(rotated.ok, true);
  assert.deepEqual(rotated.access.calls, [], 'il nuovo accesso nasce senza chiamate');
  assert.deepEqual(rotated.revoked.calls, [], 'la rotazione chiude anche il registro del vecchio');
  const second = A.createAccess(state, 'a1', { label: 'Altro', scopes: ['plan:read'], expiresInDays: 30 }, 7000);
  const other = A.findAccess(state, second.token, 7000);
  A.recordCall(other, 'get_plan', 'ok', 8000);
  const revoked = A.revokeAccess(state, 'a1', second.access.id, 9000);
  assert.equal(revoked.ok, true);
  assert.deepEqual(revoked.access.calls, [], 'la revoca chiude il registro');
  assert.deepEqual(A.publicAccess(other).calls, [], 'anche nell’archivio');
});

test('le chiamate allo strumento si segnano nell’accesso con esito e senza i dati letti', async function () {
  const state = freshState();
  const start = Date.UTC(2026, 11, 15, 8, 0, 0);
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['plan:read', 'diary:read', 'diary:write'], expiresInDays: 30 }, start);
  assert.equal(made.ok, true);

  const ok = await callAt(state, made.token, 'get_diary', { date: '2026-12-15', note: 'contenuto riservato' }, start + 1000);
  assert.equal(ok.capture.code, 200);
  assert.equal(ok.capture.saved >= 1, true, 'la chiamata si salva nell’archivio');

  const unknown = await callAt(state, made.token, 'inventato', {}, start + 2000);
  assert.equal(unknown.capture.code, 200);
  assert.equal(unknown.capture.body.error.code, -32602, 'uno strumento sconosciuto è un errore');
  assert.equal(unknown.capture.saved >= 1, true, 'l’errore si salva nell’archivio');

  const noScope = await callAt(state, made.token, 'request_recipe', { name: 'Barretta' }, start + 3000);
  assert.equal(noScope.capture.code, 200);
  assert.equal(noScope.capture.body.error.code, -32003, 'senza scope la chiamata è un errore');

  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.deepEqual(
    row.calls.map((call) => [call.tool, call.outcome]),
    [['get_diary', 'ok'], ['inventato', 'error'], ['request_recipe', 'error']],
    'ogni chiamata si segna con il suo esito'
  );
  assert.equal(JSON.stringify(row.calls).includes('contenuto riservato'), false, 'gli argomenti e i dati letti non si conservano');
  assert.equal(JSON.stringify(row.calls).includes('Barretta'), false, 'gli argomenti non si conservano');

  const panel = await atTime(start + 4000, async function () {
    const box = uiBox(state, 'a1');
    assert.equal(await routes.handle(box.ctx), true);
    return box;
  });
  assert.equal(panel.capture.code, 200);
  const shown = (panel.capture.body.accesses || []).find((item) => item.id === made.access.id);
  assert.deepEqual(
    shown.calls.map((call) => [call.tool, call.outcome]),
    [['get_diary', 'ok'], ['inventato', 'error'], ['request_recipe', 'error']],
    'il riquadro mostra le chiamate del proprio accesso'
  );
});

test('una chiamata respinta per il tetto si segna senza nascondere le altre e senza consumare il tetto', async function () {
  const state = freshState();
  const start = Date.UTC(2026, 11, 15, 8, 0, 0);
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 10 }, start);
  for (let i = 0; i < 10; i += 1) {
    const box = await callAt(state, made.token, 'request_diary_entry', {
      date: '2026-12-15', meal: 'Colazione', foodName: 'Voce ' + i, kcal: 100
    }, start + 1000 + i * 10);
    assert.equal(box.capture.code, 200, 'richiesta ' + (i + 1) + ' entro il tetto');
  }
  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.equal(row.calls.length, 10);
  assert.equal(row.calls.every((call) => call.outcome === 'ok'), true);

  const over = await callAt(state, made.token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Spuntino', foodName: 'Oltre il tetto', kcal: 100
  }, start + 2000);
  assert.equal(over.capture.code, 429, 'oltre il tetto delle richieste in attesa risponde 429');
  assert.equal(over.capture.body.error.code, -32029);
  assert.equal(row.calls.length, 11, 'la chiamata rifiutata entra nel registro');
  assert.equal(row.calls[10].tool, 'request_diary_entry');
  assert.equal(row.calls[10].outcome, 'cap', 'esito rifiutata per il tetto');
  assert.equal(row.calls.filter((call) => call.outcome === 'ok').length, 10, 'la chiamata respinta non nasconde le altre');
  assert.equal(A.pendingCountForAccess(state, made.access.id), 10, 'la chiamata respinta non consuma il tetto');
});

test('oltre venti chiamate restano le più recenti, anche con una respinta per il tetto', async function () {
  const state = freshState();
  const start = Date.UTC(2026, 11, 15, 8, 0, 0);
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['plan:read'], expiresInDays: 30 }, start);
  for (let i = 0; i < 30; i += 1) {
    const box = await callAt(state, made.token, 'get_plan', {}, start + i * 1000);
    assert.equal(box.capture.code, 200, 'chiamata ' + (i + 1) + ' entro il tetto al minuto');
  }
  const over = await callAt(state, made.token, 'get_plan', {}, start + 30000);
  assert.equal(over.capture.code, 429, 'oltre il tetto al minuto risponde 429');
  assert.equal(over.capture.body.error.code, -32029);
  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.equal(row.calls.length, 20, 'oltre venti si tengono le più recenti');
  assert.equal(row.calls[19].outcome, 'cap', 'la chiamata respinta per il tetto resta nel registro');
  assert.equal(row.calls.filter((call) => call.outcome === 'ok').length, 19, 'la chiamata respinta non nasconde le altre');
  assert.equal(row.calls.every((call) => call.tool === 'get_plan'), true);
  const panel = await atTime(start + 31000, async function () {
    const box = uiBox(state, 'a1');
    assert.equal(await routes.handle(box.ctx), true);
    return box;
  });
  const shown = (panel.capture.body.accesses || []).find((item) => item.id === made.access.id);
  assert.equal(shown.rateUsed, 30, 'la chiamata respinta non consuma il tetto al minuto');
  assert.equal(shown.rateRemaining, 0);
  assert.equal(shown.calls.length, 20);
});

test('il riquadro degli accessi mostra le ultime chiamate con ora, strumento ed esito', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const logic = fs.readFileSync(path.join(__dirname, '..', 'assistant.js'), 'utf8');
  assert.match(ui, /Ultime chiamate MCP/, 'manca l’elenco delle chiamate');
  assert.match(ui, /Array\.isArray\(a\.calls\)/, 'il riquadro non legge le chiamate dall’accesso');
  assert.match(ui, /slice\(-20\)\.reverse\(\)/, 'il riquadro non tiene le ultime venti');
  assert.match(ui, /rifiutata per il tetto/, 'manca l’esito rifiutata per il tetto');
  assert.match(ui, /'in errore'/, 'manca l’esito in errore');
  assert.match(ui, /'riuscita'/, 'manca l’esito riuscita');
  assert.match(ui, /esc\(X\.when\(call\.at\)\)/, 'manca l’ora della chiamata');
  assert.match(ui, /esc\(String\(call\.tool \|\| 'strumento'\)\)/, 'manca il nome dello strumento');
  assert.match(logic, /calls: publicCalls\(row\)/, 'l’accesso pubblico non porta le chiamate');
  assert.match(logic, /row\.calls = \[\];/, 'la revoca non chiude anche il registro');
});
