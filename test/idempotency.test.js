'use strict';

/* Idempotenza per le scritture esterne: la chiave ripetuta con lo stesso
   contenuto non duplica la scrittura e restituisce l’esito già registrato,
   la stessa chiave con contenuto diverso è un conflitto, i record scadono e
   il registro delle operazioni riporta chiave ed esito. */

const test = require('node:test');
const assert = require('node:assert/strict');
const idem = require('../idempotency.js');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

test('idempotenza: chiave valida, impronta stabile e scadenza dei record', function () {
  const ok = idem.readKey('  richiesta-1  ');
  assert.equal(ok.key, 'richiesta-1');
  assert.equal(ok.present, true);
  assert.equal(ok.error, '');
  assert.equal(idem.readKey(undefined).present, false);
  assert.equal(idem.readKey('').present, false);
  assert.match(idem.readKey('x'.repeat(idem.MAX_KEY_LENGTH + 1)).error, /non valida/);
  assert.match(idem.readKey('con\nriga').error, /non valida/);
  assert.match(idem.readKey({}).error, /non valida/);

  assert.equal(idem.fingerprint({ b: 2, a: 1 }), idem.fingerprint({ a: 1, b: 2 }));
  assert.notEqual(idem.fingerprint({ a: 1 }), idem.fingerprint({ a: 2 }));

  const state = {};
  const row = idem.remember(state, {
    scope: 'ingest', ownerId: 'a1', athleteId: 'a1', key: 'k-1', fingerprint: 'f-1',
    outcome: 'ok', response: { ok: true, entries: 1 }, now: 1000
  });
  assert.equal(row.athleteId, 'a1');
  assert.deepEqual(row.response, { ok: true, entries: 1 });
  assert.equal(idem.lookup(state, {
    scope: 'ingest', ownerId: 'a1', key: 'k-1', fingerprint: 'f-1', now: 1000 + idem.TTL_MS - 1
  }).status, 'matched');
  assert.equal(idem.lookup(state, {
    scope: 'ingest', ownerId: 'a1', key: 'k-1', fingerprint: 'altro', now: 1000
  }).status, 'conflict');
  assert.equal(idem.lookup(state, {
    scope: 'ingest', ownerId: 'a2', key: 'k-1', fingerprint: 'f-1', now: 1000
  }).status, 'missing', 'un altro atleta non vede la chiave');
  const old = idem.lookup(state, {
    scope: 'ingest', ownerId: 'a1', key: 'k-1', fingerprint: 'f-1', now: 1000 + idem.TTL_MS
  });
  assert.equal(old.status, 'missing');
  assert.equal(state.idempotency.length, 0, 'un record scaduto si pota');

  idem.remember(state, {
    scope: 'ingest', ownerId: 'a1', athleteId: 'a1', key: 'k-2', fingerprint: 'f-2',
    response: { ok: true }, now: 2000
  });
  assert.equal(state.idempotency.length, 1);
  assert.equal(idem.forget(state, state.idempotency[0]), true);
  assert.equal(state.idempotency.length, 0);
  for (let i = 0; i < idem.MAX_RECORDS + 5; i += 1) {
    idem.remember(state, {
      scope: 'ingest', ownerId: 'a1', athleteId: 'a1', key: 'cap-' + i, fingerprint: 'f',
      response: { ok: true }, now: 3000 + i
    });
  }
  assert.equal(state.idempotency.length, idem.MAX_RECORDS, 'i record sono limitati nel numero');
});

function freshState() {
  return {
    athletes: [{ id: 'a1', name: 'Anna', week: [], dayLoad: [], foodLog: [], hydration: [] }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: [],
    schemes: [], foods: [], recipes: []
  };
}

function mcpBox(state, token, payload, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  const headers = Object.assign({ authorization: 'Bearer ' + token }, opts.headers || {});
  const res = {
    setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
    writeHead: function (code, list) {
      capture.code = code;
      Object.keys(list || {}).forEach(function (name) { capture.headers[String(name)] = String(list[name]); });
    },
    end: function () {}
  };
  return {
    capture: capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: headers },
      res: res,
      ready: true,
      state: state,
      today: '2026-12-15',
      version: '5.192.0',
      ip: '127.0.0.1',
      body: async function () { return payload; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () {
        capture.saved += 1;
        return opts.saveResult === undefined ? true : opts.saveResult;
      },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'au_' + state.audit.length }, entry);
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

async function callTool(state, token, name, args, options) {
  const box = mcpBox(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  }, options);
  assert.equal(await routes.publicHandle(box.ctx), true);
  assert.equal(box.capture.code, 200);
  return box.capture;
}

function payloadOf(capture) {
  assert.ok(capture.body && capture.body.result, 'risposta senza result');
  return JSON.parse(capture.body.result.content[0].text);
}

test('MCP: la stessa chiave su una scrittura non duplica la richiesta e il registro dice esito e chiave', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write', 'diary:read'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const token = made.token;
  const accessId = made.access.id;
  const args = {
    date: '2026-12-15', meal: 'Colazione', foodName: 'Avena', kcal: 300,
    idempotencyKey: 'mcp-1'
  };
  const first = payloadOf(await callTool(state, token, 'request_diary_entry', args));
  assert.equal(first.ok, true);
  assert.equal(first.request.status, 'in-attesa');
  assert.equal(state.assistantRequests.length, 1);
  assert.equal(state.notifications.length, 1);
  assert.equal(state.idempotency.length, 1);
  assert.equal(state.idempotency[0].scope, 'mcp');
  assert.equal(state.idempotency[0].ownerId, accessId);
  assert.equal(state.idempotency[0].athleteId, 'a1');
  assert.equal(state.idempotency[0].key, 'mcp-1');

  const replay = payloadOf(await callTool(state, token, 'request_diary_entry', args));
  assert.equal(replay.request.id, first.request.id, 'il ritentativo restituisce la stessa richiesta');
  assert.equal(state.assistantRequests.length, 1, 'una sola richiesta creata');
  assert.equal(state.notifications.length, 1, 'un solo avviso creato');
  const audits = state.audit.filter(function (entry) { return entry.action === 'assistant.request'; });
  assert.equal(audits.length, 2);
  assert.equal(audits[0].meta.idempotency, 'mcp-1');
  assert.equal(audits[0].meta.outcome, 'ok');
  assert.equal(audits[0].meta.request, first.request.id);
  assert.equal(audits[1].meta.idempotency, 'mcp-1');
  assert.equal(audits[1].meta.outcome, 'replayed');
  assert.equal(audits[1].ok, true);

  const conflict = await callTool(state, token, 'request_diary_entry', Object.assign({}, args, { foodName: 'Pasta', kcal: 500 }));
  const conflictError = payloadOf(conflict);
  assert.equal(conflictError.code, 'idempotency-conflict');
  assert.match(conflictError.error, /idempotenza/);
  assert.equal(state.assistantRequests.length, 1, 'il conflitto non crea richieste');
  const conflictAudit = state.audit[state.audit.length - 1];
  assert.equal(conflictAudit.action, 'assistant.request');
  assert.equal(conflictAudit.ok, false);
  assert.equal(conflictAudit.meta.idempotency, 'mcp-1');
  assert.equal(conflictAudit.meta.outcome, 'conflict');

  const header = { 'idempotency-key': 'mcp-header-1' };
  const headerAsk = { date: '2026-12-15', meal: 'Pranzo', foodName: 'Riso', kcal: 400 };
  const headerFirst = payloadOf(await callTool(state, token, 'request_diary_entry', headerAsk, { headers: header }));
  const headerReplay = payloadOf(await callTool(state, token, 'request_diary_entry', headerAsk, { headers: header }));
  assert.equal(headerReplay.request.id, headerFirst.request.id, 'la chiave nell’header funziona allo stesso modo');
  assert.equal(state.assistantRequests.length, 2);

  const mismatch = await callTool(state, token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Cena', foodName: 'Bar', kcal: 200, idempotencyKey: 'altro'
  }, { headers: header });
  assert.equal(payloadOf(mismatch).code, 'idempotency-key-invalid');
  assert.match(payloadOf(mismatch).error, /diversa/);
  const invalid = await callTool(state, token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Cena', foodName: 'Bar', kcal: 200, idempotencyKey: 'x'.repeat(81)
  });
  assert.equal(payloadOf(invalid).code, 'idempotency-key-invalid');
  assert.equal(state.assistantRequests.length, 2, 'chiave non valida o diversa non crea richieste');

  const other = A.createAccess(state, 'a1', { label: 'Altro', scopes: ['diary:write'], expiresInDays: 30 });
  const otherAsk = payloadOf(await callTool(state, other.token, 'request_diary_entry', args));
  assert.notEqual(otherAsk.request.id, first.request.id, 'la stessa chiave di un altro accesso non collide');
  assert.equal(state.assistantRequests.length, 3);

  const row = state.idempotency.find(function (item) {
    return item.scope === 'mcp' && item.ownerId === accessId && item.key === 'mcp-1';
  });
  row.at = Date.now() - idem.TTL_MS - 1;
  const afterExpiry = payloadOf(await callTool(state, token, 'request_diary_entry', args));
  assert.notEqual(afterExpiry.request.id, first.request.id, 'scaduta la chiave si può riusare');
  assert.equal(state.assistantRequests.length, 4);
});

test('MCP: un salvataggio fallito non lascia né richiesta né chiave di idempotenza', async function () {
  const state = freshState();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 });
  const capture = await callTool(state, made.token, 'request_diary_entry', {
    date: '2026-12-15', meal: 'Colazione', foodName: 'Avena', kcal: 300, idempotencyKey: 'mcp-fail'
  }, { saveResult: false });
  const error = payloadOf(capture);
  assert.match(error.error, /salvataggio non riuscito/);
  assert.equal(state.assistantRequests.length, 0, 'la richiesta non resta');
  assert.equal((state.idempotency || []).length, 0, 'la chiave non resta');
  assert.equal((state.notifications || []).length, 0, 'l’avviso non resta');
});
