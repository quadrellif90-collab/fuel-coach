'use strict';

/* Scadenza e rotazione degli accessi per assistenti, attraverso le rotte:
   un token scaduto risponde 401 e chiude le richieste in attesa; ruotare
   crea un token nuovo con gli stessi scope e revoca il vecchio. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function fakeCtx(state, pathname, method, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      req: { method: method, headers: opts.headers || {} },
      res: {},
      state: state,
      role: opts.role || '',
      selfId: opts.selfId || '',
      ready: true,
      ip: '',
      body: async function () { return opts.body || {}; },
      save: async function () { capture.saved += 1; return true; },
      json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; },
      auditEntry: function (entry) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length }, entry);
        state.audit.push(item);
        return item;
      }
    }
  };
}

test('un token scaduto risponde 401 e chiude le richieste in attesa', async function () {
  const t0 = Date.now() - 31 * 86400000;
  const state = { athletes: [{ id: 'a1', name: 'Anna' }], assistantAccesses: [], assistantRequests: [], audit: [] };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read', 'diary:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Colazione', foodName: 'Avena', kcal: 300
  }, t0 + 2000).request;
  const box = fakeCtx(state, '/api/mcp', 'POST', {
    headers: { authorization: 'Bearer ' + made.token },
    body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }
  });
  assert.equal(await routes.publicHandle(box.ctx), true);
  assert.equal(box.capture.code, 401, 'il token scaduto risponde 401');
  assert.equal(box.capture.saved, 1, 'la scadenza si salva');
  const row = A.findRequest(state, 'a1', request.id);
  assert.equal(row.status, A.STATUS.withdrawn, 'la richiesta in attesa si chiude alla scadenza');
  assert.equal(row.decidedBy, 'scadenza');
  assert.equal(A.activeAccessesFor(state, 'a1').length, 0);
});

test('scadenza e rotazione passano dalle rotte dell’atleta', async function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }], assistantAccesses: [], assistantRequests: [],
    audit: [], recipes: [], foods: [], schemes: [], nutritionReviews: []
  };
  const t0 = Date.now();
  const createBox = fakeCtx(state, '/api/assistant/access', 'POST', {
    role: 'atleta', selfId: 'a1',
    body: { label: 'Claude', scopes: ['diary:read'], consent: true, expiresInDays: 90 }
  });
  assert.equal(await routes.handle(createBox.ctx), true);
  assert.equal(createBox.capture.code, 200);
  assert.equal(createBox.capture.body.access.expiresInDays, 90);
  assert.ok(createBox.capture.body.access.expiresAt >= t0 + 90 * 86400000 - 1000);
  const created = createBox.capture.body;

  const rotatedBox = fakeCtx(state, '/api/assistant/access/rotate', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: created.access.id }
  });
  assert.equal(await routes.handle(rotatedBox.ctx), true);
  assert.equal(rotatedBox.capture.code, 200);
  assert.match(rotatedBox.capture.body.token, /^fc_as_/);
  assert.notEqual(rotatedBox.capture.body.token, created.token);
  assert.deepEqual(rotatedBox.capture.body.access.scopes, ['diary:read']);
  assert.equal(rotatedBox.capture.body.access.expiresInDays, 90);
  assert.equal(rotatedBox.capture.body.revoked.id, created.access.id);
  assert.equal(A.findAccess(state, created.token), null, 'il vecchio token non vale più');
  assert.ok(A.findAccess(state, rotatedBox.capture.body.token), 'il nuovo token vale');
});

test('l’avviso per una richiesta porta nome e riepilogo, non si ripete e un accesso revocato non ne manda', function () {
  const t0 = Date.now();
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', week: [], dayLoad: [] }],
    assistantAccesses: [], assistantRequests: [], notifications: [], schemes: []
  };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write', 'plan:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const diary = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Colazione', foodName: 'Avena', kcal: 300
  }, t0 + 2000).request;
  const ctx = {
    state: state,
    notify: function (to, text, meta) {
      const item = {
        id: 'n_' + (state.notifications.length + 1), kind: (meta && meta.kind) || 'message',
        to: to, text: text, meta: meta || {}, created: t0, read: false
      };
      state.notifications.push(item);
      return item;
    }
  };
  const first = routes.notifyAssistantRequest(ctx, state.athletes[0], access, diary);
  assert.ok(first && first.kind === 'assistant', 'l’avviso nasce in app');
  assert.equal(first.to, 'a1');
  assert.match(first.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(first.text, /Avena/, 'l’avviso porta il riepilogo della modifica');
  assert.equal(first.meta.requestId, diary.id);
  const again = routes.notifyAssistantRequest(ctx, state.athletes[0], access, diary);
  assert.equal(again.id, first.id, 'lo stesso avviso non si ripete per la stessa richiesta');
  assert.equal(state.notifications.length, 1);

  const plan = A.createRequest(state, access, 'plan', { index: 0, load: 'intenso' }, t0 + 3000).request;
  const planNotice = routes.notifyAssistantRequest(ctx, state.athletes[0], access, plan);
  assert.match(planNotice.text, /Claude/);
  assert.match(planNotice.text, /lunedì/);
  assert.match(planNotice.text, /→/, 'l’avviso del piano dice il carico prima e dopo');
  assert.equal(state.notifications.length, 2);

  const other = A.createRequest(state, access, 'diary', { date: '2026-12-02', meal: 'Cena', foodName: 'Pasta', kcal: 600 }, t0 + 4000).request;
  A.revokeAccess(state, 'a1', access.id, t0 + 5000);
  assert.equal(routes.notifyAssistantRequest(ctx, state.athletes[0], access, other), null, 'un accesso revocato non manda nuovi avvisi');
  assert.equal(state.notifications.length, 2);
});

test('sette giorni prima l’avviso di scadenza nasce una volta e solo per accessi attivi', function () {
  const DAY = 86400000;
  const now = Date.now();
  const t0 = now - 24 * DAY;
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }],
    assistantAccesses: [], assistantRequests: [], notifications: [], schemes: []
  };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  const revokedMade = A.createAccess(state, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  const revokedAccess = A.findAccess(state, revokedMade.token, now - 1000);
  A.revokeAccess(state, 'a1', revokedAccess.id, now - 1000);
  const rotatedMade = A.createAccess(state, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  const rotatedAccess = A.findAccess(state, rotatedMade.token, now - 2000);
  const rotated = A.rotateAccess(state, 'a1', rotatedAccess.id, now - 2000);
  const ctx = {
    state: state,
    notify: function (to, text, meta) {
      const item = {
        id: 'n_' + (state.notifications.length + 1), kind: (meta && meta.kind) || 'message',
        to: to, text: text, meta: meta || {}, created: now, read: false
      };
      state.notifications.push(item);
      return item;
    }
  };
  const first = routes.runExpiryReminders(ctx, now);
  assert.equal(first.sent, 1, 'solo l’accesso attivo in scadenza manda l’avviso');
  assert.equal(state.notifications.length, 1);
  const notice = state.notifications[0];
  assert.equal(notice.kind, 'assistant-expiry');
  assert.equal(notice.to, 'a1');
  assert.equal(notice.meta.accessId, made.access.id);
  assert.equal(notice.meta.expiresAt, made.access.expiresAt);
  assert.match(notice.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(notice.text, new RegExp(new Date(made.access.expiresAt).toISOString().slice(0, 10)), 'l’avviso porta la data di scadenza');
  assert.equal(state.notifications.some((row) => row.meta && row.meta.accessId === revokedMade.access.id), false, 'un accesso revocato non manda l’avviso');
  assert.equal(state.notifications.some((row) => row.meta && (row.meta.accessId === rotatedMade.access.id || row.meta.accessId === rotated.access.id)), false, 'un accesso ruotato non manda l’avviso');
  const second = routes.runExpiryReminders(ctx, now + 1000);
  assert.equal(second.sent, 0, 'l’avviso non si ripete per lo stesso accesso');
  assert.equal(state.notifications.length, 1);
});

test('una richiesta in attesa scade dopo sette giorni: sparisce dal riquadro e la conferma risponde 409', async function () {
  const DAY = 86400000;
  const now = Date.now();
  const t0 = now - 8 * DAY;
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write', 'plan:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const expiredAsk = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Colazione', foodName: 'Avena scaduta', kcal: 300
  }, t0 + 2000).request;
  const confirmedAsk = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Pranzo', foodName: 'Pasta confermata', kcal: 500
  }, t0 + 3000).request;
  const rejectedAsk = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Cena', foodName: 'Bar rifiutata', kcal: 200
  }, t0 + 4000).request;
  const confirmedRow = A.findRequest(state, 'a1', confirmedAsk.id);
  confirmedRow.status = A.STATUS.confirmed;
  confirmedRow.decidedAt = t0 + 5000;
  confirmedRow.decidedBy = 'atleta';
  const rejectedRow = A.findRequest(state, 'a1', rejectedAsk.id);
  rejectedRow.status = A.STATUS.rejected;
  rejectedRow.decidedAt = t0 + 6000;
  rejectedRow.decidedBy = 'atleta';

  const listBox = fakeCtx(state, '/api/assistant/access', 'GET', { role: 'atleta', selfId: 'a1' });
  assert.equal(await routes.handle(listBox.ctx), true);
  assert.equal(listBox.capture.code, 200);
  assert.ok(listBox.capture.saved >= 1, 'la scadenza delle richieste si salva');
  assert.equal((listBox.capture.body.requests || []).some((row) => row.id === expiredAsk.id), false, 'la richiesta scaduta sparisce dal riquadro');
  assert.equal(listBox.capture.body.accesses[0].pendingCount, 0, 'la richiesta scaduta non conta più in attesa');
  assert.deepEqual(listBox.capture.body.accesses[0].outcomes, { confirmed: 1, rejected: 1, withdrawn: 1, pending: 0 }, 'gli esiti contano confermate, rifiutate, ritirate e in attesa');
  assert.equal(listBox.capture.body.accesses[0].pendingLimit, 20, 'il numero di richieste in attesa resta quello del tetto');
  assert.equal(listBox.capture.body.accesses[0].outcomes.pending, listBox.capture.body.accesses[0].pendingCount, 'le richieste in attesa negli esiti sono quelle del tetto');
  assert.equal(A.findRequest(state, 'a1', expiredAsk.id).status, A.STATUS.withdrawn, 'la richiesta scaduta passa a ritirata');
  assert.equal(A.findRequest(state, 'a1', confirmedAsk.id).status, A.STATUS.confirmed, 'la richiesta confermata resta');
  assert.equal(A.findRequest(state, 'a1', rejectedAsk.id).status, A.STATUS.rejected, 'la richiesta rifiutata resta');

  const confirmBox = fakeCtx(state, '/api/assistant/request/confirm', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: expiredAsk.id }
  });
  assert.equal(await routes.handle(confirmBox.ctx), true);
  assert.equal(confirmBox.capture.code, 409, 'la conferma di una richiesta scaduta risponde 409');
  assert.equal(confirmBox.capture.body.status, A.STATUS.withdrawn);
});
