'use strict';

/* Client MCP collegato all'accesso: quando si presenta con initialize, nome e
   versione si salvano sull'accesso (accorciati, senza contenuti delle
   chiamate); il riquadro li mostra, e la rotazione lascia il nuovo accesso
   senza client dichiarato. Attraverso le rotte, con l'orologio fissato. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function mcpBox(state, token, payload) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  const res = {
    setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
    writeHead: function (code) { capture.code = code; },
    end: function () { /* risposta vuota */ }
  };
  return {
    capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {} },
      res: res,
      ready: true,
      state: state,
      body: async function () { return payload; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; }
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

async function atTime(at, fn) {
  const real = Date.now;
  Date.now = function () { return at; };
  try { return await fn(); } finally { Date.now = real; }
}

async function initAt(state, token, at, clientInfo) {
  return await atTime(at, async function () {
    const params = { protocolVersion: '2025-06-18', capabilities: {} };
    if (clientInfo !== undefined) params.clientInfo = clientInfo;
    const box = mcpBox(state, token, { jsonrpc: '2.0', id: 1, method: 'initialize', params: params });
    assert.equal(await routes.publicHandle(box.ctx), true);
    return box;
  });
}

async function panelAt(state, athleteId, at) {
  return await atTime(at, async function () {
    const box = uiBox(state, athleteId);
    assert.equal(await routes.handle(box.ctx), true);
    return box;
  });
}

test('initialize salva nome e versione del client MCP sull’accesso, anche se l’ultimo uso è recente', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const start = Date.UTC(2026, 11, 15, 8, 0, 0);
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30 }, start);
  assert.equal(made.ok, true);
  const first = await initAt(state, made.token, start, {
    name: 'Claude Desktop', version: '1.2.3', arguments: { marker: 'non-si-conserva' }
  });
  assert.equal(first.capture.code, 200);
  assert.ok(first.capture.saved >= 1, 'initialize salva nome e versione nell’archivio');
  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.equal(row.clientName, 'Claude Desktop');
  assert.equal(row.clientVersion, '1.2.3');
  assert.equal(JSON.stringify(row).includes('non-si-conserva'), false, 'i contenuti delle chiamate non si salvano');
  assert.equal(A.publicAccess(row).clientName, 'Claude Desktop');

  const same = await initAt(state, made.token, start + 1000, { name: 'Claude Desktop', version: '1.2.3' });
  assert.equal(same.capture.code, 200);
  assert.equal(same.capture.saved, 0, 'lo stesso client non riscrive l’archivio');
  const changed = await initAt(state, made.token, start + 2000, { name: 'Altro Client\ncon riga', version: 'V'.repeat(80) });
  assert.equal(changed.capture.code, 200);
  assert.ok(changed.capture.saved >= 1, 'un client diverso si salva anche se l’ultimo uso è recente');
  assert.equal(row.clientName, 'Altro Client con riga');
  assert.equal(row.clientVersion.length, 40);

  const odd = await initAt(state, made.token, start + 2500, 'testo');
  assert.equal(odd.capture.code, 200, 'un clientInfo non valido non ferma initialize');
  assert.equal(row.clientName, 'Altro Client con riga', 'un clientInfo non valido non cancella il client dichiarato');

  const panel = await panelAt(state, 'a1', start + 3000);
  const shown = (panel.capture.body.accesses || []).find((item) => item.id === made.access.id);
  assert.equal(shown.clientName, 'Altro Client con riga', 'il riquadro mostra il client dichiarato');
  assert.equal(shown.clientVersion, row.clientVersion);
});

test('un accesso senza initialize resta senza client dichiarato e la rotazione lo azzera', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const start = Date.UTC(2026, 11, 15, 8, 0, 0);
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30 }, start);
  const quiet = A.createAccess(state, 'a1', { label: 'Mai presentato', scopes: ['diary:read'], expiresInDays: 30 }, start);
  assert.equal(made.ok, true);
  assert.equal(quiet.ok, true);

  const panel = await panelAt(state, 'a1', start + 1000);
  const shown = (panel.capture.body.accesses || []).find((item) => item.id === quiet.access.id);
  assert.equal(shown.clientName, '', 'un accesso senza initialize non dichiara il client');
  assert.equal(shown.clientVersion, '');

  await initAt(state, made.token, start + 2000, { name: 'Claude', version: '4' });
  const rotated = A.rotateAccess(state, 'a1', made.access.id, start + 3000);
  assert.equal(rotated.ok, true);
  assert.equal(rotated.access.clientName, '', 'il nuovo accesso nasce senza client dichiarato');
  assert.equal(rotated.access.clientVersion, '');
  assert.equal(rotated.revoked.clientName, 'Claude', 'il client vecchio resta con l’accesso revocato');

  const after = await panelAt(state, 'a1', start + 4000);
  const newRow = (after.capture.body.accesses || []).find((item) => item.id === rotated.access.id);
  assert.equal(newRow.clientName, '', 'il riquadro mostra il nuovo accesso senza client');
  assert.equal(newRow.clientVersion, '');
  assert.equal((after.capture.body.accesses || []).some((item) => item.id === made.access.id), false, 'il vecchio accesso esce dall’elenco');
});
