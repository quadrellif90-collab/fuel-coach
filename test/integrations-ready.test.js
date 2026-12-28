'use strict';

/* Integrazioni pronte dal backend: Open Health Sync con un'unica istanza
   condivisa configurata dall'amministratore (o dalle variabili d'ambiente),
   così l'atleta preme solo «Collega»; catalogo delle integrazioni disponibili
   per lo staff, con stato sul server e collegamento alle istruzioni. */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const test = require('node:test');
const assert = require('node:assert/strict');
const secrets = require('../secrets.js');
const ohs = require('../openhealthsync.js');
const connections = require('../routes/connections.js');

process.env.FC_SECRET_KEY = crypto.randomBytes(32).toString('hex');
process.env.OPENHEALTHSYNC_BASE_URL = '';
process.env.OPENHEALTHSYNC_API_KEY = '';

const SHARED_KEY = 'ohs_sk_shared12345';

function healthConsent(athleteId) {
  return {
    id: 'cs_1',
    subject: athleteId,
    kind: 'health-data',
    version: '2026-11',
    granted: true,
    at: Date.now()
  };
}

function routeContext(overrides) {
  const opts = overrides || {};
  const res = { status: 0, body: null };
  const athlete = opts.athlete;
  const ctx = Object.assign({
    req: { method: 'POST', headers: {} },
    res: res,
    params: new URLSearchParams(),
    state: { providers: {} },
    role: 'atleta',
    selfId: athlete ? athlete.id : 'a1',
    sess: {},
    ready: true,
    body: async function () { return opts.body || {}; },
    json: function (response, status, payload) { res.status = status; res.body = payload; return true; },
    save: async function () { return true; },
    audit: function () {},
    athlete: function (id) { return athlete && athlete.id === id ? athlete : null; },
    origin: 'https://app.example'
  }, opts.ctx || {});
  return { ctx: ctx, res: res };
}

async function withFetch(handler, body) {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {} });
    return handler(String(url), init || {}, calls.length);
  };
  try {
    await body(calls);
  } finally {
    global.fetch = original;
  }
}

function jsonResponse(payload, status) {
  return {
    ok: (status || 200) >= 200 && (status || 200) < 300,
    status: status || 200,
    text: async function () { return JSON.stringify(payload); }
  };
}

test('Open Health Sync condiviso: la configurazione del servizio si valida e non si inventa', function () {
  assert.equal(ohs.sharedConfig({}).ok, false);
  const missingKey = ohs.sharedConfig({ OPENHEALTHSYNC_BASE_URL: 'https://ohs.example' });
  assert.equal(missingKey.ok, false);
  assert.deepEqual(missingKey.missing, ['OPENHEALTHSYNC_API_KEY']);
  assert.equal(ohs.sharedConfig({ OPENHEALTHSYNC_BASE_URL: 'https://ohs.example', OPENHEALTHSYNC_API_KEY: 'corta' }).ok, false);
  assert.equal(ohs.sharedConfig({ OPENHEALTHSYNC_BASE_URL: 'ftp://ohs.example', OPENHEALTHSYNC_API_KEY: SHARED_KEY }).ok, false);
  const ok = ohs.sharedConfig({ OPENHEALTHSYNC_BASE_URL: 'https://ohs.example/', OPENHEALTHSYNC_API_KEY: SHARED_KEY });
  assert.equal(ok.ok, true);
  assert.equal(ok.baseUrl, 'https://ohs.example');
  assert.equal(ok.apiKey, SHARED_KEY);
  assert.deepEqual(ohs.SHARED_ENV, { baseUrl: 'OPENHEALTHSYNC_BASE_URL', apiKey: 'OPENHEALTHSYNC_API_KEY' });
});

test('istanza condivisa: l’amministratore la salva una volta e l’atleta collega senza indirizzo né chiave', async function () {
  const state = { providers: {} };
  const admin = routeContext({
    body: { provider: 'openhealthsync', baseUrl: 'https://ohs.example/', apiKey: SHARED_KEY },
    ctx: { pathname: '/api/admin/providers', role: 'admin', state: state }
  });
  await connections.handle(admin.ctx);
  assert.equal(admin.res.status, 200, JSON.stringify(admin.res.body));

  const athlete = { id: 'a1', integrations: {}, consents: [healthConsent('a1')] };
  let linkedStatus = 0;
  let linkedBody = {};
  let authHeader = '';
  let calledShared = false;
  await withFetch(function (url, init) {
    if (url.indexOf('/v1/users?external_ref=a1') > 0) {
      calledShared = true;
      authHeader = String((init.headers || {}).Authorization || '');
      return jsonResponse({ data: [{ id: 'u1', external_ref: 'a1', timezone: 'Europe/Rome' }], next_cursor: null });
    }
    throw new Error('indirizzo OHS inatteso: ' + url);
  }, async function () {
    const linked = routeContext({
      athlete: athlete,
      body: { provider: 'openhealthsync', consent: true },
      ctx: { pathname: '/api/connections/authorize', state: state, role: 'atleta', selfId: 'a1' }
    });
    await connections.handle(linked.ctx);
    linkedStatus = linked.res.status;
    linkedBody = linked.res.body || {};
  });
  assert.equal(linkedStatus, 200, JSON.stringify(linkedBody));

  const slot = athlete.integrations.openhealthsync || {};
  const view = routeContext({
    athlete: athlete,
    ctx: { pathname: '/api/connections', state: state, role: 'atleta', selfId: 'a1', req: { method: 'GET', headers: {} } }
  });
  await connections.handle(view.ctx);
  const ohsStatus = ((view.res.body || {}).providers || []).filter(function (p) { return p.key === 'openhealthsync'; })[0] || {};
  const flags = {
    adminOk: admin.res.body && admin.res.body.ok,
    adminShared: admin.res.body && admin.res.body.shared,
    adminBase: admin.res.body && admin.res.body.baseUrl,
    storedSealed: !!(state.providers.openhealthsync && state.providers.openhealthsync.sealed),
    keyHidden: JSON.stringify(state.providers).indexOf(SHARED_KEY) === -1,
    calledShared: calledShared,
    authShared: authHeader === 'Bearer ' + SHARED_KEY,
    linkedConnected: linkedBody.connected,
    linkedAccount: linkedBody.account,
    slotConnected: slot.connected,
    slotShared: slot.shared,
    slotBase: slot.baseUrl,
    slotUser: slot.userId,
    slotKey: secrets.open(slot.sealedKey || '', process.env) === SHARED_KEY,
    viewStatus: view.res.status,
    statusShared: ohsStatus.shared,
    statusBase: ohsStatus.sharedBaseUrl,
    statusConnected: ohsStatus.connected
  };
  const expected = {
    adminOk: true, adminShared: true, adminBase: 'https://ohs.example',
    storedSealed: true, keyHidden: true,
    calledShared: true, authShared: true,
    linkedConnected: true, linkedAccount: 'a1',
    slotConnected: true, slotShared: true, slotBase: 'https://ohs.example', slotUser: 'u1', slotKey: true,
    viewStatus: 200, statusShared: true, statusBase: 'https://ohs.example', statusConnected: true
  };
  assert.deepEqual(flags, expected);
});

test('senza istanza condivisa l’atleta può ancora indicare la propria, e il catalogo dice cosa è pronto', async function () {
  const state = { providers: {} };
  const athlete = { id: 'a1', integrations: {}, consents: [healthConsent('a1')] };
  await withFetch(function (url) {
    if (url.indexOf('/v1/users?external_ref=a1') > 0) {
      return jsonResponse({ data: [{ id: 'u1', external_ref: 'a1', timezone: 'Europe/Rome' }], next_cursor: null });
    }
    throw new Error('indirizzo OHS inatteso: ' + url);
  }, async function () {
    const own = routeContext({
      athlete: athlete,
      body: { provider: 'openhealthsync', consent: true, baseUrl: 'https://mio.example', apiKey: 'ohs_sk_abcdefgh1234' },
      ctx: { pathname: '/api/connections/authorize', state: state, role: 'atleta', selfId: 'a1' }
    });
    await connections.handle(own.ctx);
    assert.equal(own.res.status, 200, JSON.stringify(own.res.body));
    assert.equal(athlete.integrations.openhealthsync.shared, false);
    assert.equal(athlete.integrations.openhealthsync.baseUrl, 'https://mio.example');
  });

  const none = routeContext({
    athlete: { id: 'a2', integrations: {}, consents: [healthConsent('a2')] },
    body: { provider: 'openhealthsync', consent: true },
    ctx: { pathname: '/api/connections/authorize', state: state, role: 'atleta', selfId: 'a2' }
  });
  await connections.handle(none.ctx);
  assert.equal(none.res.status, 400);
  assert.match(none.res.body.error, /istanza condivisa|indirizzo/i);

  const catalog = routeContext({
    ctx: { pathname: '/api/connections/catalog', state: state, role: 'coach', req: { method: 'GET', headers: {} } }
  });
  await connections.handle(catalog.ctx);
  assert.equal(catalog.res.status, 200);
  const keys = catalog.res.body.providers.map(function (p) { return p.key; });
  ['strava', 'garmin', 'whoop', 'intervals', 'openhealthsync'].forEach(function (key) {
    assert.ok(keys.indexOf(key) >= 0, 'manca ' + key + ' nel catalogo');
  });
  const ohsRow = catalog.res.body.providers.filter(function (p) { return p.key === 'openhealthsync'; })[0];
  assert.equal(ohsRow.ready, false);
  assert.equal(ohsRow.shared, false);
  const strava = catalog.res.body.providers.filter(function (p) { return p.key === 'strava'; })[0];
  assert.equal(strava.ready, false, 'senza credenziali dell’app Strava non è pronta');
  const garmin = catalog.res.body.providers.filter(function (p) { return p.key === 'garmin'; })[0];
  assert.equal(garmin.requiresKey, true, 'Garmin chiede la chiave personale dell’atleta');
  assert.equal(JSON.stringify(catalog.res.body).indexOf('ohs_sk_'), -1, 'nessuna chiave nel catalogo');

  const forbidden = routeContext({
    athlete: athlete,
    ctx: { pathname: '/api/connections/catalog', state: state, role: 'atleta', selfId: 'a1', req: { method: 'GET', headers: {} } }
  });
  await connections.handle(forbidden.ctx);
  assert.equal(forbidden.res.status, 403);
});

test('interfaccia: catalogo disponibile, istanza condivisa e collegamento con un tocco', function () {
  const root = path.join(__dirname, '..');
  const ui = fs.readFileSync(path.join(root, 'extras-connections.js'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'routes/connections.js'), 'utf8');
  assert.match(ui, /\/api\/connections\/catalog/);
  assert.match(ui, /function catalogCard\(/);
  assert.match(ui, /function loadCatalog\(/);
  assert.match(ui, /Integrazioni disponibili/);
  assert.match(ui, /istanza condivisa pronta/);
  assert.match(ui, /data-conn-admin-ohs="1"/);
  assert.match(ui, /Open Health Sync condiviso/);
  assert.match(ui, /OPENHEALTHSYNC_BASE_URL/);
  assert.match(ui, /Istanza condivisa configurata dal servizio/);
  assert.match(ui, /var shared = !!\(p && p\.shared\)/);
  assert.match(ui, /if \(urlField && !baseUrl\)/);
  assert.match(ui, /if \(baseUrl\) payload\.baseUrl = baseUrl/);
  assert.match(server, /function openHealthSyncShared\(/);
  assert.match(server, /path === '\/api\/connections\/catalog'/);
  assert.match(server, /slot\.shared = useShared/);
  assert.match(server, /provider === 'openhealthsync'/);
});
