'use strict';

/* Tetto giornaliero delle chiamate MCP per accesso, attraverso le rotte e con
   l'orologio fissato: oltre il tetto risponde 429 con Retry-After fino alla
   mezzanotte italiana, senza toccare l'archivio e senza consumare il tetto;
   alla mezzanotte il tetto si rinnova. */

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
      save: async function () { capture.saved += 1; return true; },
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

async function pingAt(state, token, at, id) {
  return await atTime(at, async function () {
    const box = mcpBox(state, token, { jsonrpc: '2.0', id: id || 1, method: 'ping' });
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

test('ogni accesso ha un tetto giornaliero di chiamate MCP e oltre il tetto risponde 429 fino alla mezzanotte', async function () {
  assert.equal(A.MCP_PER_DAY, 500);
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const start = Date.UTC(2026, 11, 15, 7, 0, 0); /* 08:00 a Roma */
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 90 }, start);
  assert.equal(made.ok, true);
  const other = A.createAccess(state, 'a2', { label: 'Altro', scopes: ['diary:read'], expiresInDays: 90 }, start);
  assert.equal(other.ok, true);

  /* Cinquecento chiamate distribuite in più minuti: il tetto al minuto resta
     sotto i trenta e il tetto giornaliero arriva a cinquecento. */
  for (let i = 0; i < A.MCP_PER_DAY; i += 1) {
    const box = await pingAt(state, made.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200, 'chiamata ' + (i + 1) + ' entro il tetto giornaliero');
  }
  const accessRow = A.findAccess(state, made.token, start + 998000);
  const updatedBefore = state.updatedAt;
  const lastUsedBefore = accessRow.lastUsedAt;
  const overAt = Date.UTC(2026, 11, 15, 22, 0, 0); /* 23:00 a Roma */
  const over = await pingAt(state, made.token, overAt, 501);
  assert.equal(over.capture.code, 429, 'oltre il tetto giornaliero risponde 429');
  assert.equal(over.capture.headers['Retry-After'], '3600', 'Retry-After arriva fino alla mezzanotte italiana');
  assert.equal(over.capture.body.error.code, -32029);
  assert.match(over.capture.body.error.message, /giornaliero/);
  assert.equal(over.capture.saved, 0, 'la chiamata respinta non salva');
  assert.equal(state.updatedAt, updatedBefore, 'la chiamata respinta non tocca l’archivio');
  assert.equal(accessRow.lastUsedAt, lastUsedBefore, 'la chiamata respinta non aggiorna l’ultimo uso');

  const again = await pingAt(state, made.token, overAt + 120000, 502);
  assert.equal(again.capture.code, 429, 'la chiamata respinta non consuma il tetto');
  assert.equal(again.capture.headers['Retry-After'], '3480');
  assert.equal(again.capture.saved, 0);

  const panel = await panelAt(state, 'a1', overAt + 300000);
  assert.equal(panel.capture.code, 200);
  assert.equal(panel.capture.body.limits.callsPerDay, 500, 'il riquadro conosce il tetto giornaliero');
  const shown = (panel.capture.body.accesses || []).find((row) => row.id === made.access.id);
  assert.equal(shown.dailyLimit, 500);
  assert.equal(shown.dailyUsed, 500, 'il riquadro mostra le chiamate usate oggi');
  assert.equal(shown.dailyRemaining, 0, 'il riquadro mostra quanto resta del tetto giornaliero');
  assert.equal(shown.rateUsed, 0, 'la chiamata respinta non consuma il tetto al minuto');
  assert.equal(shown.rateRemaining, 30);

  /* Ogni accesso ha il proprio tetto giornaliero. */
  const otherCall = await pingAt(state, other.token, overAt, 1);
  assert.equal(otherCall.capture.code, 200, 'un altro accesso ha il proprio tetto giornaliero');
  const otherPanel = await panelAt(state, 'a2', overAt + 1000);
  const otherShown = (otherPanel.capture.body.accesses || []).find((row) => row.id === other.access.id);
  assert.equal(otherShown.dailyUsed, 1);
  assert.equal(otherShown.dailyRemaining, 499);

  /* Alla mezzanotte italiana il tetto giornaliero si rinnova. */
  const nextDay = Date.UTC(2026, 11, 16, 7, 0, 0); /* 08:00 a Roma del giorno dopo */
  const renewed = await pingAt(state, made.token, nextDay, 503);
  assert.equal(renewed.capture.code, 200, 'alla mezzanotte il tetto giornaliero si rinnova');
  const renewedPanel = await panelAt(state, 'a1', nextDay + 1000);
  const renewedShown = (renewedPanel.capture.body.accesses || []).find((row) => row.id === made.access.id);
  assert.equal(renewedShown.dailyUsed, 1);
  assert.equal(renewedShown.dailyRemaining, 499);
});

test('il tetto giornaliero scelto vale per l’accesso e un accesso di prima mantiene 500', async function () {
  assert.deepEqual(A.DAILY_LIMITS, [100, 500, 2000]);
  assert.equal(A.DEFAULT_DAILY_LIMIT, 500);
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const start = Date.UTC(2026, 11, 15, 7, 0, 0); /* 08:00 a Roma */
  const chosen = A.createAccess(state, 'a1', { label: 'Tetto cento', scopes: ['diary:read'], expiresInDays: 90, dailyLimit: 100 }, start);
  assert.equal(chosen.ok, true);
  assert.equal(chosen.access.dailyLimit, 100);

  for (let i = 0; i < 100; i += 1) {
    const box = await pingAt(state, chosen.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200, 'chiamata ' + (i + 1) + ' entro il tetto scelto di 100');
  }
  const overAt = Date.UTC(2026, 11, 15, 22, 0, 0); /* 23:00 a Roma */
  const over = await pingAt(state, chosen.token, overAt, 101);
  assert.equal(over.capture.code, 429, 'al centounesimo l’accesso con tetto 100 risponde 429');
  assert.equal(over.capture.headers['Retry-After'], '3600', 'Retry-After arriva fino alla mezzanotte');
  assert.equal(over.capture.saved, 0);
  const panel = await panelAt(state, 'a1', overAt + 1000);
  const shown = (panel.capture.body.accesses || []).find((row) => row.id === chosen.access.id);
  assert.equal(shown.dailyLimit, 100, 'il riquadro mostra il tetto scelto');
  assert.equal(shown.dailyUsed, 100);
  assert.equal(shown.dailyRemaining, 0);

  /* Un accesso creato prima, senza il campo del tetto, mantiene 500. */
  const legacy = A.createAccess(state, 'a2', { label: 'Di prima', scopes: ['diary:read'], expiresInDays: 90 }, start);
  const legacyRow = state.assistantAccesses.find((row) => row.id === legacy.access.id);
  delete legacyRow.dailyLimit;
  assert.equal(A.publicAccess(legacyRow).dailyLimit, 500, 'un accesso di prima mostra 500');
  for (let i = 0; i < 100; i += 1) {
    const box = await pingAt(state, legacy.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200, 'chiamata ' + (i + 1) + ' entro il tetto di 500 dell’accesso di prima');
  }
  const legacyPanel = await panelAt(state, 'a2', start + 200000);
  const legacyShown = (legacyPanel.capture.body.accesses || []).find((row) => row.id === legacy.access.id);
  assert.equal(legacyShown.dailyLimit, 500, 'l’accesso di prima mantiene 500');
  assert.equal(legacyShown.dailyUsed, 100);
  assert.equal(legacyShown.dailyRemaining, 400);
});

test('al 90% del tetto giornaliero nasce un avviso una volta al giorno con nome e chiamate rimaste', async function () {
  assert.equal(A.DAILY_NOTICE_SHARE, 90);
  assert.equal(A.dailyNoticeAt(100), 90);
  assert.equal(A.dailyNoticeAt(500), 450);
  assert.equal(A.dailyNoticeAt(2000), 1800);
  const state = {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const start = Date.UTC(2026, 11, 15, 8, 0, 0); /* 08:00 a Roma */
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 100 }, start);
  assert.equal(made.ok, true);
  for (let i = 0; i < 89; i += 1) {
    const box = await pingAt(state, made.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200, 'chiamata ' + (i + 1));
  }
  assert.equal((state.notifications || []).filter((row) => row.kind === 'assistant-daily').length, 0, 'prima del 90% non nasce l’avviso');
  const ninetieth = await pingAt(state, made.token, start + 89 * 2000, 90);
  assert.equal(ninetieth.capture.code, 200);
  const notices = (state.notifications || []).filter((row) => row.kind === 'assistant-daily');
  assert.equal(notices.length, 1, 'al 90% nasce un avviso');
  const notice = notices[0];
  assert.equal(notice.to, 'a1');
  assert.equal(notice.meta.accessId, made.access.id);
  assert.equal(notice.meta.date, '2026-12-15');
  assert.equal(notice.meta.dailyLimit, 100);
  assert.equal(notice.meta.dailyUsed, 90);
  assert.equal(notice.meta.dailyRemaining, 10);
  assert.match(notice.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(notice.text, /ne restano 10/, 'l’avviso porta quante chiamate restano');
  assert.match(notice.text, /90 su 100/, 'l’avviso porta le chiamate usate e il tetto');
  assert.ok(ninetieth.capture.saved >= 1, 'l’avviso si salva anche se l’ultimo uso è recente');
  for (let i = 90; i < 100; i += 1) {
    const box = await pingAt(state, made.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200);
  }
  assert.equal((state.notifications || []).filter((row) => row.kind === 'assistant-daily').length, 1, 'lo stesso accesso non lo ripete nello stesso giorno');
  const over = await pingAt(state, made.token, Date.UTC(2026, 11, 15, 22, 0, 0), 101); /* 23:00 a Roma */
  assert.equal(over.capture.code, 429, 'oltre il tetto risponde 429');
  assert.equal((state.notifications || []).filter((row) => row.kind === 'assistant-daily' && row.meta && row.meta.accessId === made.access.id).length, 1, 'oltre il tetto non nasce un altro avviso');

  /* Il giorno dopo il tetto si rinnova e, al 90%, nasce un avviso nuovo. */
  const next = Date.UTC(2026, 11, 16, 8, 0, 0);
  for (let i = 0; i < 90; i += 1) {
    const box = await pingAt(state, made.token, next + i * 2000, i + 1);
    assert.equal(box.capture.code, 200, 'chiamata del giorno dopo ' + (i + 1));
  }
  const nextNotices = (state.notifications || []).filter((row) => row.kind === 'assistant-daily' && row.meta && row.meta.accessId === made.access.id);
  assert.equal(nextNotices.length, 2, 'il giorno dopo l’avviso nasce di nuovo');
  assert.equal(nextNotices[1].meta.date, '2026-12-16');
  assert.equal(nextNotices[1].meta.dailyRemaining, 10);

  /* Un altro accesso ha il proprio avviso. */
  const other = A.createAccess(state, 'a2', { label: 'Altro', scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 100 }, start);
  assert.equal(other.ok, true);
  for (let i = 0; i < 90; i += 1) {
    const box = await pingAt(state, other.token, start + i * 2000, i + 1);
    assert.equal(box.capture.code, 200);
  }
  const otherNotice = (state.notifications || []).find((row) => row.kind === 'assistant-daily' && row.meta && row.meta.accessId === other.access.id);
  assert.ok(otherNotice, 'ogni accesso ha il proprio avviso');
  assert.match(otherNotice.text, /Altro/);
});
