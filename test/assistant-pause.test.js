'use strict';

/* Sospensione di un accesso per assistenti attraverso le rotte: il token
   sospeso risponde 401 con l'avviso, non tocca l'archivio, le richieste in
   attesa restano da confermare; Riattiva lo fa tornare valido; revoca e
   rotazione funzionano anche su un accesso sospeso. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function routeBox(state, pathname, method, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      req: { method: method, headers: {} },
      res: {},
      role: opts.role || '',
      selfId: opts.selfId || '',
      ready: true,
      ip: '',
      state: state,
      body: async function () { return opts.body || {}; },
      save: async function () { capture.saved += 1; return true; },
      json: function (target, code, payload) { capture.code = code; capture.body = payload; return true; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length }, entry);
        state.audit.push(item);
        return item;
      }
    }
  };
}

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

test('sospendere ferma il token con l’avviso giusto senza toccare l’archivio, riattivare lo fa tornare valido', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 });
  assert.equal(made.ok, true);
  const access = A.findAccess(state, made.token);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Avena', kcal: 300, meal: 'Colazione' }).request;

  const pauseBox = routeBox(state, '/api/assistant/access/pause', 'POST', { role: 'atleta', selfId: 'a1', body: { id: made.access.id } });
  assert.equal(await routes.handle(pauseBox.ctx), true);
  assert.equal(pauseBox.capture.code, 200, 'la sospensione riesce');
  assert.equal(pauseBox.capture.body.access.pausedAt > 0, true);
  assert.equal(pauseBox.capture.saved, 1, 'la sospensione si salva');
  assert.equal(access.pausedAt > 0, true);
  assert.ok((pauseBox.capture.body.accesses || []).some((row) => row.id === made.access.id && row.pausedAt > 0), 'l’accesso resta nel riquadro');
  assert.ok((pauseBox.capture.body.requests || []).some((row) => row.id === request.id), 'la richiesta resta da confermare');
  const auditPause = state.audit.find((item) => item.action === 'assistant.access-pause' && item.meta && item.meta.access === made.access.id);
  assert.ok(auditPause, 'la sospensione entra nel registro');
  assert.equal(auditPause.role, 'atleta');
  assert.equal(auditPause.user, 'a1');
  assert.equal(auditPause.target, 'a1');

  const updatedBefore = state.updatedAt;
  const lastUsedBefore = access.lastUsedAt;
  const pausedBox = mcpBox(state, made.token, { jsonrpc: '2.0', id: 1, method: 'ping' });
  assert.equal(await routes.publicHandle(pausedBox.ctx), true);
  assert.equal(pausedBox.capture.code, 401, 'il token sospeso risponde 401');
  assert.match(pausedBox.capture.body.error, /sospeso/, 'il 401 dice che l’accesso è sospeso');
  assert.equal(pausedBox.capture.saved, 0, 'il token sospeso non salva');
  assert.equal(state.updatedAt, updatedBefore, 'il token sospeso non tocca l’archivio');
  assert.equal(access.lastUsedAt, lastUsedBefore, 'il token sospeso non aggiorna l’ultimo uso');
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.pending, 'la richiesta resta in attesa');

  const listBox = routeBox(state, '/api/assistant/access', 'GET', { role: 'atleta', selfId: 'a1' });
  assert.equal(await routes.handle(listBox.ctx), true);
  assert.equal(listBox.capture.code, 200);
  assert.ok((listBox.capture.body.requests || []).some((row) => row.id === request.id && row.preview), 'il riquadro mostra la richiesta in attesa');
  const shown = (listBox.capture.body.accesses || []).find((row) => row.id === made.access.id);
  assert.equal(shown.pausedAt > 0, true, 'il riquadro mostra l’accesso sospeso');

  const againBox = routeBox(state, '/api/assistant/access/pause', 'POST', { role: 'atleta', selfId: 'a1', body: { id: made.access.id } });
  assert.equal(await routes.handle(againBox.ctx), true);
  assert.equal(againBox.capture.code, 200);
  assert.equal(againBox.capture.body.changed, false, 'sospendere due volte non cambia la riga');
  assert.equal(againBox.capture.saved, 0);

  const otherBox = routeBox(state, '/api/assistant/access/resume', 'POST', { role: 'atleta', selfId: 'a2', body: { id: made.access.id } });
  assert.equal(await routes.handle(otherBox.ctx), true);
  assert.equal(otherBox.capture.code, 404, 'un altro atleta non riattiva l’accesso');

  const resumeBox = routeBox(state, '/api/assistant/access/resume', 'POST', { role: 'atleta', selfId: 'a1', body: { id: made.access.id } });
  assert.equal(await routes.handle(resumeBox.ctx), true);
  assert.equal(resumeBox.capture.code, 200, 'la riattivazione riesce');
  assert.equal(resumeBox.capture.body.access.pausedAt, 0);
  assert.equal(resumeBox.capture.body.access.expiresAt, made.access.expiresAt, 'stessa scadenza');
  assert.equal(resumeBox.capture.body.access.dailyLimit, made.access.dailyLimit, 'stesso tetto');
  assert.equal(resumeBox.capture.saved, 1, 'la riattivazione si salva');
  const auditResume = state.audit.find((item) => item.action === 'assistant.access-resume' && item.meta && item.meta.access === made.access.id);
  assert.ok(auditResume, 'la riattivazione entra nel registro');
  const resumedBox = mcpBox(state, made.token, { jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.equal(await routes.publicHandle(resumedBox.ctx), true);
  assert.equal(resumedBox.capture.code, 200, 'riattivato il token vale di nuovo');
});

test('attraverso le rotte, revoca e rotazione funzionano anche su un accesso sospeso', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const first = A.createAccess(state, 'a1', { label: 'Da revocare', scopes: ['diary:write'], expiresInDays: 30 });
  assert.equal(first.ok, true, 'accesso da revocare creato');
  const firstAccess = A.findAccess(state, first.token);
  assert.ok(firstAccess, 'token da revocare trovato');
  const pendingMade = A.createRequest(state, firstAccess, 'diary', { foodName: 'Pasta', kcal: 500 });
  assert.equal(pendingMade.ok, true, 'richiesta da chiudere creata');
  const pending = pendingMade.request;
  const pauseFirst = routeBox(state, '/api/assistant/access/pause', 'POST', { role: 'atleta', selfId: 'a1', body: { id: first.access.id } });
  assert.equal(await routes.handle(pauseFirst.ctx), true);
  assert.equal(pauseFirst.capture.code, 200);
  const revokeBox = routeBox(state, '/api/assistant/access/revoke', 'POST', { role: 'atleta', selfId: 'a1', body: { id: first.access.id } });
  assert.equal(await routes.handle(revokeBox.ctx), true);
  assert.equal(revokeBox.capture.code, 200, 'si revoca un accesso sospeso');
  assert.equal(revokeBox.capture.body.withdrawn, 1, 'la revoca chiude la richiesta in attesa');
  assert.equal(A.findRequest(state, 'a1', pending.id).status, A.STATUS.withdrawn);
  const revokedPing = mcpBox(state, first.token, { jsonrpc: '2.0', id: 1, method: 'ping' });
  assert.equal(await routes.publicHandle(revokedPing.ctx), true);
  assert.equal(revokedPing.capture.code, 401, 'revocato, il token non vale più');

  const second = A.createAccess(state, 'a1', { label: 'Da ruotare', scopes: ['diary:read', 'diary:write'], expiresInDays: 90, dailyLimit: 2000 });
  assert.equal(second.ok, true, 'accesso da ruotare creato');
  const secondAccess = A.findAccess(state, second.token);
  assert.ok(secondAccess, 'token da ruotare trovato');
  const waitingMade = A.createRequest(state, secondAccess, 'diary', { foodName: 'Bar', kcal: 200 });
  assert.equal(waitingMade.ok, true, 'richiesta da chiudere con la rotazione creata');
  const waiting = waitingMade.request;
  const pauseSecond = routeBox(state, '/api/assistant/access/pause', 'POST', { role: 'atleta', selfId: 'a1', body: { id: second.access.id } });
  assert.equal(await routes.handle(pauseSecond.ctx), true);
  assert.equal(pauseSecond.capture.code, 200);
  const rotateBox = routeBox(state, '/api/assistant/access/rotate', 'POST', { role: 'atleta', selfId: 'a1', body: { id: second.access.id } });
  assert.equal(await routes.handle(rotateBox.ctx), true);
  assert.equal(rotateBox.capture.code, 200, 'si ruota un accesso sospeso');
  assert.equal(rotateBox.capture.body.access.pausedAt, 0, 'il nuovo accesso nasce non sospeso');
  assert.ok(rotateBox.capture.body.revoked.pausedAt > 0, 'il vecchio accesso resta sospeso');
  assert.equal(rotateBox.capture.body.access.expiresInDays, 90);
  assert.equal(rotateBox.capture.body.access.dailyLimit, 2000);
  assert.equal(A.findRequest(state, 'a1', waiting.id).status, A.STATUS.withdrawn);
  const newPing = mcpBox(state, rotateBox.capture.body.token, { jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.equal(await routes.publicHandle(newPing.ctx), true);
  assert.equal(newPing.capture.code, 200, 'il nuovo token vale');
});
