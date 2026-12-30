'use strict';

/* OAuth 2.1 per il server MCP: registrazione dinamica del client, consenso
   dell'atleta con PKCE S256, scelta degli stessi scope degli accessi manuali,
   scadenza e revoca. I token pieni non finiscono nel registro né nello stato
   leggibile dal browser; l'accesso OAuth usa gli stessi tetti e lo stesso
   registro degli accessi manuali. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const A = require('../assistant.js');
const O = require('../mcp-oauth.js');
const routes = require('../routes/assistant.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

function verifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function freshState() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', week: [], dayLoad: [], foodLog: [], hydration: [] },
      { id: 'a2', name: 'Bruno', week: [], dayLoad: [], foodLog: [], hydration: [] }
    ],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: [],
    schemes: [], foods: [], recipes: []
  };
}

function registerPublic(state, name) {
  return O.registerClient(state, {
    client_name: name || 'Claude Test',
    redirect_uris: ['https://client.example/cb'],
    token_endpoint_auth_method: 'none'
  }, 1000);
}

function oauthBox(state, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, text: '', headers: {}, saved: 0 };
  const headers = {};
  const res = {
    setHeader: function (name, value) { headers[String(name)] = String(value); capture.headers[String(name)] = String(value); },
    writeHead: function (code, list) {
      capture.code = code;
      if (list && typeof list === 'object') {
        Object.keys(list).forEach(function (name) { headers[name] = list[name]; capture.headers[name] = String(list[name]); });
      }
    },
    end: function (body) {
      capture.text = body == null ? '' : String(body);
      if (!capture.body && capture.text && /json/.test(String(headers['Content-Type'] || ''))) {
        try { capture.body = JSON.parse(capture.text); } catch (e) { /* non JSON */ }
      }
    }
  };
  const params = opts.params instanceof URLSearchParams ? opts.params : new URLSearchParams(opts.params || '');
  const ctx = {
    pathname: opts.pathname,
    req: { method: opts.method || 'GET', headers: opts.reqHeaders || {} },
    res: res,
    state: state,
    ready: opts.ready !== false,
    sess: opts.sess || null,
    origin: opts.origin || 'https://fuel.test',
    version: '5.191.0',
    ip: '127.0.0.1',
    params: params,
    body: async function () { return opts.body || {}; },
    json: function (target, code, body) {
      capture.code = code;
      capture.body = body;
      capture.text = JSON.stringify(body);
      return true;
    },
    save: async function () {
      capture.saved += 1;
      return opts.saveResult === undefined ? true : opts.saveResult;
    },
    auditEntry: function (entry) {
      if (!Array.isArray(state.audit)) state.audit = [];
      const item = Object.assign({ id: 'au_' + state.audit.length }, entry);
      state.audit.push(item);
      return item;
    }
  };
  return { ctx: ctx, capture: capture };
}

test('OAuth: PKCE S256, redirect sicuri e registrazione dinamica del client', function () {
  const v = verifier();
  assert.ok(O.validVerifier(v));
  assert.equal(O.verifyPkce(v, O.challengeFor(v)), true);
  assert.equal(O.verifyPkce(v, O.challengeFor(v + 'x')), false);
  assert.equal(O.verifyPkce('corto', O.challengeFor('corto')), false);
  assert.equal(O.challengeFor(v), crypto.createHash('sha256').update(v, 'utf8').digest('base64url'));

  assert.equal(O.validRedirectUri('https://client.example/callback'), true);
  assert.equal(O.validRedirectUri('http://localhost:4321/callback'), true);
  assert.equal(O.validRedirectUri('http://127.0.0.1:4321/callback'), true);
  assert.equal(O.validRedirectUri('http://client.example/callback'), false, 'http fuori da loopback rifiutato');
  assert.equal(O.validRedirectUri('https://client.example/callback#frag'), false);
  assert.equal(O.validRedirectUri('javascript:alert(1)'), false);
  assert.equal(O.validRedirectUri('https://user:pass@client.example/callback'), false);

  const state = freshState();
  const made = registerPublic(state);
  assert.equal(made.ok, true);
  assert.match(made.client.client_id, /^mcp_/);
  assert.equal(made.client.client_name, 'Claude Test');
  assert.deepEqual(made.client.redirect_uris, ['https://client.example/cb']);
  assert.equal(made.client.token_endpoint_auth_method, 'none');
  assert.equal(made.clientSecret, undefined);
  assert.equal(state.mcpClients.length, 1);
  assert.equal(state.mcpClients[0].secretHash, '');

  const conf = O.registerClient(state, {
    client_name: 'Partner seguro',
    redirect_uris: ['https://partner.example/oauth'],
    token_endpoint_auth_method: 'client_secret_post'
  }, 2000);
  assert.equal(conf.ok, true);
  assert.match(conf.clientSecret, /^mcp_s_/);
  const confRow = state.mcpClients.find(function (row) { return row.id === conf.client.client_id; });
  assert.notEqual(confRow.secretHash, conf.clientSecret);
  assert.equal(confRow.secretHash, A.hashToken(conf.clientSecret));
  assert.equal(JSON.stringify(conf.client).includes(conf.clientSecret), false);
  assert.equal(O.verifyClientSecret(confRow, conf.clientSecret), true);
  assert.equal(O.verifyClientSecret(confRow, 'sbagliato'), false);

  assert.equal(O.cleanRegistration({ redirect_uris: [] }).error, 'invalid_redirect_uri');
  assert.equal(O.cleanRegistration({ redirect_uris: ['http://client.example/cb'] }).error, 'invalid_redirect_uri');
  assert.equal(O.cleanRegistration({ redirect_uris: ['https://a.example/cb', 'https://b.example/cb', 'https://c.example/cb', 'https://d.example/cb', 'https://e.example/cb', 'https://f.example/cb'] }).error, 'invalid_redirect_uri');
  assert.equal(O.cleanRegistration({ redirect_uris: ['https://client.example/cb'], grant_types: ['refresh_token'] }).error, 'invalid_client_metadata');
  assert.equal(O.cleanRegistration({ redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'strano' }).error, 'invalid_client_metadata');
  assert.equal(O.cleanRegistration({ redirect_uris: ['https://client.example/cb'], scope: 'plan:read inventato' }).error, 'invalid_client_metadata');
});

test('OAuth: parametri di autorizzazione, consenso, codice monouso e token con gli stessi limiti', function () {
  const state = freshState();
  const client = registerPublic(state).client;
  const v = verifier();
  const challenge = O.challengeFor(v);
  const params = {
    client_id: client.client_id,
    redirect_uri: 'https://client.example/cb',
    response_type: 'code',
    scope: 'diary:read plan:read',
    state: 'st-1',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: 'https://fuel.test/api/mcp'
  };
  const clean = O.cleanAuthorizeParams(state, params, { expectedResource: 'https://fuel.test/api/mcp' });
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.request.scopes, ['plan:read', 'diary:read']);
  assert.equal(clean.request.state, 'st-1');
  assert.equal(clean.request.clientName, 'Claude Test');

  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { client_id: 'mcp_assente' }), {}).fatal, true);
  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { redirect_uri: 'https://evil.example/cb' }), {}).fatal, true);
  const badResponse = O.cleanAuthorizeParams(state, Object.assign({}, params, { response_type: 'token' }), {});
  assert.equal(badResponse.error, 'unsupported_response_type');
  assert.equal(badResponse.fatal, false);
  assert.equal(badResponse.state, 'st-1');
  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { code_challenge: '' }), {}).error, 'invalid_request');
  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { code_challenge_method: 'plain' }), {}).error, 'invalid_request');
  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { scope: 'plan:read altro' }), {}).error, 'invalid_scope');
  assert.equal(O.cleanAuthorizeParams(state, Object.assign({}, params, { resource: 'https://fuel.test/altra' }), { expectedResource: 'https://fuel.test/api/mcp' }).error, 'invalid_target');
  const defaulted = O.cleanAuthorizeParams(state, Object.assign({}, params, { scope: '' }), {});
  assert.equal(defaulted.ok, true);
  assert.equal(defaulted.request.scopes.length, O.DEFAULT_SCOPES.length, 'senza scope si chiedono le letture, non le scritture');

  const made = O.createAuthorizationRequest(state, 'a1', clean.request, 1000);
  assert.equal(made.ok, true);
  assert.equal(state.mcpAuthRequests.length, 1);
  const requestId = made.request.id;
  const wrongAthlete = O.approveAuthorizationRequest(state, requestId, 'a2', { consent: '1', scopes: ['plan:read'], expiresInDays: 90 }, 2000);
  assert.equal(wrongAthlete.fatal, true, 'un altro atleta non può approvare la richiesta');
  assert.equal(O.findAuthorizationRequest(state, requestId) !== null, true);
  const noConsent = O.approveAuthorizationRequest(state, requestId, 'a1', { scopes: ['plan:read'], expiresInDays: 90 }, 2000);
  assert.equal(noConsent.error, 'consent_required');
  assert.equal(noConsent.keepRequest, true);
  assert.equal(state.mcpAuthCodes.length, 0, 'senza consenso non nasce nessun codice');
  const noScopes = O.approveAuthorizationRequest(state, requestId, 'a1', { consent: '1', scopes: [], expiresInDays: 90 }, 2000);
  assert.equal(noScopes.error, 'invalid_scope');
  const badExpiry = O.approveAuthorizationRequest(state, requestId, 'a1', { consent: '1', scopes: ['plan:read'], expiresInDays: 10 }, 2000);
  assert.equal(badExpiry.error, 'invalid_request');

  const approved = O.approveAuthorizationRequest(state, requestId, 'a1', { consent: '1', scopes: ['diary:read'], expiresInDays: 90 }, 2000);
  assert.equal(approved.ok, true);
  assert.match(approved.code, /^mco_/);
  assert.equal(approved.state, 'st-1');
  assert.equal(state.mcpAuthRequests.length, 0, 'la richiesta di autorizzazione si consuma');
  assert.equal(state.mcpAuthCodes.length, 1);
  const codeRow = state.mcpAuthCodes[0];
  assert.equal(codeRow.codeHash, A.hashToken(approved.code));
  assert.equal(JSON.stringify(codeRow).includes(approved.code), false, 'nell’archivio sta solo l’impronta del codice');
  assert.deepEqual(codeRow.scopes, ['diary:read']);
  assert.equal(codeRow.expiresInDays, 90);
  assert.equal(codeRow.dailyLimit, 500);
  assert.equal(codeRow.pendingLimit, 20);

  const wrongClient = O.redeemAuthorizationCode(state, { code: approved.code, clientId: 'mcp_altro', redirectUri: 'https://client.example/cb', codeVerifier: v }, 3000);
  assert.equal(wrongClient.error, 'invalid_grant');
  const wrongRedirect = O.redeemAuthorizationCode(state, { code: approved.code, clientId: client.client_id, redirectUri: 'https://client.example/altro', codeVerifier: v }, 3000);
  assert.equal(wrongRedirect.error, 'invalid_grant');
  const wrongVerifier = O.redeemAuthorizationCode(state, { code: approved.code, clientId: client.client_id, redirectUri: 'https://client.example/cb', codeVerifier: verifier() }, 3000);
  assert.equal(wrongVerifier.error, 'invalid_grant');
  assert.equal(state.mcpAuthCodes.length, 1, 'un tentativo sbagliato non consuma il codice');

  const redeemed = O.redeemAuthorizationCode(state, { code: approved.code, clientId: client.client_id, redirectUri: 'https://client.example/cb', codeVerifier: v }, 3000);
  assert.equal(redeemed.ok, true);
  assert.match(redeemed.token, /^fc_as_/);
  assert.equal(redeemed.scope, 'diary:read');
  assert.equal(redeemed.expiresIn, 90 * 24 * 60 * 60);
  assert.equal(state.mcpAuthCodes.length, 0, 'il codice si consuma una volta sola');
  const replay = O.redeemAuthorizationCode(state, { code: approved.code, clientId: client.client_id, redirectUri: 'https://client.example/cb', codeVerifier: v }, 4000);
  assert.equal(replay.error, 'invalid_grant');
  assert.equal(state.assistantAccesses.length, 1);
  const access = state.assistantAccesses[0];
  assert.equal(access.tokenHash, A.hashToken(redeemed.token));
  assert.equal(JSON.stringify(access).includes(redeemed.token), false, 'nell’archivio resta solo l’impronta del token');
  assert.deepEqual(access.scopes, ['diary:read']);
  assert.equal(access.expiresInDays, 90);
  assert.equal(access.oauth, true);
  assert.equal(access.oauthClientId, client.client_id);
  assert.equal(access.clientName, 'Claude Test');
  assert.equal(access.dailyLimit, 500);
  assert.equal(access.pendingLimit, 20);
  assert.equal(A.scopeAllows(A.findAccess(state, redeemed.token, 4000), 'diary:read'), true);
  assert.equal(A.scopeAllows(A.findAccess(state, redeemed.token, 4000), 'plan:read'), false);

  const expiredState = freshState();
  const expiredClient = registerPublic(expiredState).client;
  O.createAuthorizationRequest(expiredState, 'a1', Object.assign({}, clean.request, { clientId: expiredClient.client_id }), 1000);
  const expiredId = expiredState.mcpAuthRequests[0].id;
  const expiredCode = O.approveAuthorizationRequest(expiredState, expiredId, 'a1', { consent: '1', scopes: ['plan:read'], expiresInDays: 30 }, 2000);
  assert.equal(expiredCode.ok, true);
  const expired = O.redeemAuthorizationCode(expiredState, { code: expiredCode.code, clientId: expiredClient.client_id, redirectUri: 'https://client.example/cb', codeVerifier: v }, 2000 + O.AUTH_CODE_TTL_MS + 1);
  assert.equal(expired.error, 'invalid_grant', 'un codice scaduto non vale');
  const expiredRequest = O.createAuthorizationRequest(expiredState, 'a1', Object.assign({}, clean.request, { clientId: expiredClient.client_id }), 5000);
  const late = O.approveAuthorizationRequest(expiredState, expiredRequest.request.id, 'a1', { consent: '1', scopes: ['plan:read'], expiresInDays: 30 }, 5000 + O.AUTH_REQUEST_TTL_MS + 1);
  assert.equal(late.fatal, true, 'una richiesta di autorizzazione scaduta non si approva');

  const deniedState = freshState();
  const deniedClient = registerPublic(deniedState).client;
  const deniedRequest = O.createAuthorizationRequest(deniedState, 'a1', Object.assign({}, clean.request, { clientId: deniedClient.client_id }), 1000);
  const denied = O.denyAuthorizationRequest(deniedState, deniedRequest.request.id, 'a1', 2000);
  assert.equal(denied.ok, true);
  assert.equal(deniedState.mcpAuthRequests.length, 0);
  assert.equal(deniedState.mcpAuthCodes.length, 0);
});

test('OAuth: metadati della risorsa protetta e del server di autorizzazione', function () {
  const prm = O.protectedResourceMetadata('https://fuel.test');
  assert.equal(prm.resource, 'https://fuel.test/api/mcp');
  assert.deepEqual(prm.authorization_servers, ['https://fuel.test']);
  assert.deepEqual(prm.scopes_supported, A.SCOPE_KEYS);
  assert.deepEqual(prm.bearer_methods_supported, ['header']);
  const asm = O.authorizationServerMetadata('https://fuel.test');
  assert.equal(asm.issuer, 'https://fuel.test');
  assert.equal(asm.authorization_endpoint, 'https://fuel.test/oauth/authorize');
  assert.equal(asm.token_endpoint, 'https://fuel.test/oauth/token');
  assert.equal(asm.registration_endpoint, 'https://fuel.test/oauth/register');
  assert.equal(asm.revocation_endpoint, 'https://fuel.test/oauth/revoke');
  assert.deepEqual(asm.response_types_supported, ['code']);
  assert.deepEqual(asm.grant_types_supported, ['authorization_code']);
  assert.deepEqual(asm.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(asm.scopes_supported, A.SCOPE_KEYS);
});

test('OAuth: pagine di accesso/consenso, consenso dell’atleta, scambio e revoca senza token nel registro', async function () {
  const state = freshState();
  const origin = 'https://fuel.test';
  const regBox = oauthBox(state, {
    pathname: '/oauth/register', method: 'POST', origin: origin,
    body: { client_name: 'Claude Test', redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' }
  });
  await routes.oauthHandle(regBox.ctx);
  assert.equal(regBox.capture.code, 201);
  const client = regBox.capture.body;
  assert.match(client.client_id, /^mcp_/);
  assert.equal(JSON.stringify(state.audit).includes(client.client_id), true);

  const v = verifier();
  const challenge = O.challengeFor(v);
  const query = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: 'https://client.example/cb',
    response_type: 'code',
    scope: 'plan:read diary:read',
    state: 'xyz',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: origin + '/api/mcp'
  });

  const noSess = oauthBox(state, { pathname: '/oauth/authorize', params: query, origin: origin });
  await routes.oauthHandle(noSess.ctx);
  assert.equal(noSess.capture.code, 200);
  assert.match(noSess.capture.text, /Accedi per autorizzare/);
  assert.match(noSess.capture.text, /oauthLoginForm/);
  assert.match(noSess.capture.text, /\/oauth-login\.js\?v=5\.191\.0/);
  assert.equal(state.mcpAuthRequests.length, 0, 'senza accesso non si crea una richiesta in attesa');

  const staff = oauthBox(state, { pathname: '/oauth/authorize', params: query, origin: origin, sess: { role: 'coach' } });
  await routes.oauthHandle(staff.ctx);
  assert.equal(staff.capture.code, 200);
  assert.match(staff.capture.text, /Accedi come atleta/);
  assert.match(staff.capture.text, /oauthSwitch/);

  const page = oauthBox(state, { pathname: '/oauth/authorize', params: query, origin: origin, sess: { role: 'atleta', athleteId: 'a1' } });
  await routes.oauthHandle(page.ctx);
  assert.equal(page.capture.code, 200);
  assert.match(page.capture.text, /Autorizza «Claude Test»/);
  assert.match(page.capture.text, /name="scope" value="plan:read" checked/);
  assert.match(page.capture.text, /name="scope" value="diary:read" checked/);
  assert.match(page.capture.text, /name="consent" value="1" required/);
  assert.doesNotMatch(page.capture.text, /<script/, 'il consenso non ha script nella pagina');
  assert.equal(state.mcpAuthRequests.length, 1);
  const requestId = (page.capture.text.match(/name="request_id" value="([^"]+)"/) || [])[1];
  assert.ok(requestId);
  assert.equal(JSON.stringify(state).includes(verifier()), false);

  const otherConsent = oauthBox(state, {
    pathname: '/oauth/authorize/consent', method: 'POST', origin: origin,
    sess: { role: 'atleta', athleteId: 'a2' },
    body: { request_id: requestId, decision: 'allow', consent: '1', scope: 'diary:read', expiresInDays: '90' }
  });
  await routes.oauthHandle(otherConsent.ctx);
  assert.equal(otherConsent.capture.code, 403);
  assert.equal(state.mcpAuthRequests.length, 1);

  const missingConsent = oauthBox(state, {
    pathname: '/oauth/authorize/consent', method: 'POST', origin: origin,
    sess: { role: 'atleta', athleteId: 'a1' },
    body: { request_id: requestId, decision: 'allow', scope: 'diary:read', expiresInDays: '90' }
  });
  await routes.oauthHandle(missingConsent.ctx);
  assert.equal(missingConsent.capture.code, 400);
  assert.match(missingConsent.capture.text, /serve il consenso esplicito/);
  assert.equal(state.mcpAuthRequests.length, 1);
  assert.equal(state.mcpAuthCodes.length, 0);

  const consent = oauthBox(state, {
    pathname: '/oauth/authorize/consent', method: 'POST', origin: origin,
    reqHeaders: { origin: origin },
    sess: { role: 'atleta', athleteId: 'a1' },
    body: { request_id: requestId, decision: 'allow', consent: '1', scope: ['diary:read'], expiresInDays: '90' }
  });
  await routes.oauthHandle(consent.ctx);
  assert.equal(consent.capture.code, 302);
  const location = new URL(consent.capture.headers.Location);
  assert.equal(location.origin + location.pathname, 'https://client.example/cb');
  assert.equal(location.searchParams.get('state'), 'xyz');
  const code = location.searchParams.get('code');
  assert.match(code, /^mco_/);
  assert.equal(state.mcpAuthRequests.length, 0);
  assert.equal(state.mcpAuthCodes.length, 1);
  assert.equal(JSON.stringify(state.audit).includes(code), false, 'il codice non entra nel registro');
  assert.ok(state.audit.some(function (row) { return row.action === 'assistant.oauth-authorize' && row.meta.client === client.client_id; }));

  const wrongVerifier = oauthBox(state, {
    pathname: '/oauth/token', method: 'POST', origin: origin,
    body: { grant_type: 'authorization_code', code: code, client_id: client.client_id, redirect_uri: 'https://client.example/cb', code_verifier: verifier() }
  });
  await routes.oauthHandle(wrongVerifier.ctx);
  assert.equal(wrongVerifier.capture.code, 400);
  assert.equal(wrongVerifier.capture.body.error, 'invalid_grant');
  assert.equal(state.mcpAuthCodes.length, 1);

  const beforeFailedSave = JSON.stringify({ codes: state.mcpAuthCodes, accesses: state.assistantAccesses, audit: state.audit });
  const failedSave = oauthBox(state, {
    pathname: '/oauth/token', method: 'POST', origin: origin, saveResult: false,
    body: { grant_type: 'authorization_code', code: code, client_id: client.client_id, redirect_uri: 'https://client.example/cb', code_verifier: v }
  });
  await routes.oauthHandle(failedSave.ctx);
  assert.equal(failedSave.capture.code, 503);
  assert.equal(failedSave.capture.body.error, 'temporarily_unavailable');
  assert.equal(JSON.stringify({ codes: state.mcpAuthCodes, accesses: state.assistantAccesses, audit: state.audit }), beforeFailedSave, 'il salvataggio fallito rimette codice e registro come prima');

  const tokenBox = oauthBox(state, {
    pathname: '/oauth/token', method: 'POST', origin: origin,
    body: { grant_type: 'authorization_code', code: code, client_id: client.client_id, redirect_uri: 'https://client.example/cb', code_verifier: v }
  });
  await routes.oauthHandle(tokenBox.ctx);
  assert.equal(tokenBox.capture.code, 200);
  assert.match(tokenBox.capture.body.access_token, /^fc_as_/);
  assert.equal(tokenBox.capture.body.token_type, 'Bearer');
  assert.equal(tokenBox.capture.body.scope, 'diary:read');
  assert.equal(tokenBox.capture.body.refresh_token, undefined, 'nessun refresh token: si riautorizza alla scadenza');
  assert.equal(tokenBox.capture.headers['Cache-Control'], undefined, 'Cache-Control lo mette sendJson');
  const token = tokenBox.capture.body.access_token;
  assert.equal(state.assistantAccesses.length, 1);
  const row = state.assistantAccesses[0];
  assert.equal(row.oauth, true);
  assert.equal(row.oauthClientId, client.client_id);
  assert.deepEqual(row.scopes, ['diary:read']);
  assert.equal(row.expiresInDays, 90);
  assert.equal(row.dailyLimit, 500);
  assert.equal(row.pendingLimit, 20);
  assert.equal(row.tokenHash, A.hashToken(token));
  assert.equal(JSON.stringify(state.audit).includes(token), false, 'il token non entra nel registro');
  assert.equal(JSON.stringify(state.audit).includes(code), false);
  assert.equal(JSON.stringify(state.audit).includes(v), false);
  const tokenAudit = state.audit.find(function (entry) { return entry.action === 'assistant.oauth-token'; });
  assert.ok(tokenAudit);
  assert.equal(tokenAudit.meta.access, row.id);
  assert.equal(tokenAudit.meta.client, client.client_id);

  const mcp = {
    pathname: '/api/mcp',
    req: { method: 'POST', headers: { authorization: 'Bearer ' + token } },
    res: {
      setHeader: function () {},
      writeHead: function () {},
      end: function () {}
    },
    ready: true,
    state: state,
    today: '2026-12-15',
    origin: origin,
    version: '5.191.0',
    body: async function () { return { jsonrpc: '2.0', id: 1, method: 'ping' }; },
    json: function (res, code) { return code; },
    save: async function () { return true; }
  };
  assert.equal(await routes.publicHandle(mcp), true);
  assert.equal(A.recordCall(row, 'get_diary', 'ok', Date.now()).tool, 'get_diary');

  const revoke = oauthBox(state, {
    pathname: '/oauth/revoke', method: 'POST', origin: origin,
    body: { token: token, client_id: client.client_id }
  });
  await routes.oauthHandle(revoke.ctx);
  assert.equal(revoke.capture.code, 200);
  assert.deepEqual(revoke.capture.body, {});
  assert.equal(A.findAccess(state, token), null, 'dopo la revoca il token non vale più');
  assert.ok(row.revokedAt > 0);
  assert.equal(JSON.stringify(state.audit).includes(token), false, 'neppure la revoca scrive il token nel registro');
  assert.ok(state.audit.some(function (entry) { return entry.action === 'assistant.oauth-revoke' && entry.meta.access === row.id; }));

  const denyPage = oauthBox(state, { pathname: '/oauth/authorize', params: query, origin: origin, sess: { role: 'atleta', athleteId: 'a1' } });
  await routes.oauthHandle(denyPage.ctx);
  const denyId = (denyPage.capture.text.match(/name="request_id" value="([^"]+)"/) || [])[1];
  const deny = oauthBox(state, {
    pathname: '/oauth/authorize/consent', method: 'POST', origin: origin,
    reqHeaders: { origin: origin },
    sess: { role: 'atleta', athleteId: 'a1' },
    body: { request_id: denyId, decision: 'deny' }
  });
  await routes.oauthHandle(deny.ctx);
  assert.equal(deny.capture.code, 302);
  const denyLocation = new URL(deny.capture.headers.Location);
  assert.equal(denyLocation.searchParams.get('error'), 'access_denied');
  assert.equal(denyLocation.searchParams.get('state'), 'xyz');
  assert.equal(state.mcpAuthRequests.length, 0);
  assert.equal(state.mcpAuthCodes.length, 0);
  assert.ok(state.audit.some(function (entry) { return entry.action === 'assistant.oauth-deny'; }));

  const meta = oauthBox(state, { pathname: '/.well-known/oauth-protected-resource', method: 'GET', origin: origin });
  await routes.oauthHandle(meta.ctx);
  assert.equal(meta.capture.code, 200);
  assert.equal(meta.capture.body.resource, origin + '/api/mcp');
  assert.equal(meta.capture.headers['Access-Control-Allow-Origin'], '*');
  const asm = oauthBox(state, { pathname: '/.well-known/oauth-authorization-server', method: 'GET', origin: origin });
  await routes.oauthHandle(asm.ctx);
  assert.equal(asm.capture.code, 200);
  assert.equal(asm.capture.body.token_endpoint, origin + '/oauth/token');
  const preflight = oauthBox(state, { pathname: '/oauth/token', method: 'OPTIONS', origin: origin });
  await routes.oauthHandle(preflight.ctx);
  assert.equal(preflight.capture.code, 204);

  const badClient = oauthBox(state, {
    pathname: '/oauth/authorize', origin: origin,
    params: new URLSearchParams({ client_id: 'mcp_sconosciuto', redirect_uri: 'https://client.example/cb', response_type: 'code' }),
    sess: { role: 'atleta', athleteId: 'a1' }
  });
  await routes.oauthHandle(badClient.ctx);
  assert.equal(badClient.capture.code, 400);
  assert.match(badClient.capture.text, /Autorizzazione non valida/);
  const badResponse = oauthBox(state, {
    pathname: '/oauth/authorize', origin: origin,
    params: new URLSearchParams({
      client_id: client.client_id, redirect_uri: 'https://client.example/cb',
      response_type: 'token', state: 's2', code_challenge: challenge, code_challenge_method: 'S256'
    }),
    sess: { role: 'atleta', athleteId: 'a1' }
  });
  await routes.oauthHandle(badResponse.ctx);
  assert.equal(badResponse.capture.code, 302);
  assert.equal(new URL(badResponse.capture.headers.Location).searchParams.get('error'), 'unsupported_response_type');
});

test('HTTP: OAuth 2.1 completo per l’MCP, consenso dell’atleta, tetti e revoca senza token nei log', { timeout: 90000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-mcp-oauth-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: dir,
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: coachPass,
      ADMIN_PASSWORD: adminPass,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(up, 'il server non è partito');

  async function call(method, url, options) {
    const opts = options || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.token) headers.Authorization = 'Bearer ' + opts.token;
    if (opts.cookie) headers.Cookie = opts.cookie;
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['X-Requested-With'] = 'fuel-coach';
    }
    const response = await fetch(base + url, {
      method: method,
      headers: headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : (opts.form !== undefined ? opts.form : undefined),
      redirect: opts.redirect || 'follow'
    });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
    return { status: response.status, headers: response.headers, text: text, body: body };
  }
  const post = (url, body, token) => call('POST', url, { json: body || {}, token: token });
  const get = (url, token) => call('GET', url, { token: token });
  const formPost = (url, params, options) => call('POST', url, Object.assign({
    form: params.toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  }, options || {}));

  const coachLogin = await post('/api/login', { user: 'coach', pass: coachPass });
  const coach = coachLogin.body.token;
  const adminLogin = await post('/api/login', { user: 'admin', pass: adminPass });
  const admin = adminLogin.body.token;
  assert.ok(coach && admin);
  const stateBody = (await get('/api/state', coach)).body;
  const withAuth = (stateBody.athletes || []).filter((a) => stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user);
  assert.ok(withAuth.length >= 2, 'servono due atleti di esempio');
  const athlete = withAuth[0];
  const other = withAuth[1];

  async function athleteLogin(entry) {
    const invite = (await post('/api/invites', { athleteId: entry.id }, coach)).body;
    const tokenInvite = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
    assert.ok(tokenInvite, 'invito senza token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/invite/' + encodeURIComponent(tokenInvite[1]), { password: pass }, '')).status, 200);
    const logged = await post('/api/login', { user: stateBody.auth[entry.id].user, pass: pass });
    assert.ok(logged.body.token, 'login atleta non riuscito');
    const setCookie = logged.headers.get('set-cookie') || '';
    const cookie = String(setCookie).split(';')[0];
    assert.match(cookie, /^fc_sid=/);
    return { token: logged.body.token, cookie: cookie };
  }
  const mine = await athleteLogin(athlete);
  const theirs = await athleteLogin(other);

  const prm = await get('/.well-known/oauth-protected-resource');
  assert.equal(prm.status, 200);
  assert.equal(prm.body.resource, base + '/api/mcp');
  assert.deepEqual(prm.body.authorization_servers, [base]);
  assert.deepEqual(prm.body.scopes_supported, A.SCOPE_KEYS);
  assert.equal((await get('/.well-known/oauth-protected-resource/api/mcp')).status, 200);
  const asm = await get('/.well-known/oauth-authorization-server');
  assert.equal(asm.status, 200);
  assert.equal(asm.body.token_endpoint, base + '/oauth/token');
  assert.equal(asm.body.authorization_endpoint, base + '/oauth/authorize');
  assert.equal(asm.body.registration_endpoint, base + '/oauth/register');
  assert.equal(asm.body.revocation_endpoint, base + '/oauth/revoke');
  assert.deepEqual(asm.body.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(asm.body.grant_types_supported, ['authorization_code']);

  const unauthMcp = await call('POST', '/api/mcp', {
    headers: { 'Content-Type': 'application/json' },
    json: { jsonrpc: '2.0', id: 1, method: 'ping' }
  });
  assert.equal(unauthMcp.status, 401);
  assert.match(String(unauthMcp.headers.get('www-authenticate') || ''), /resource_metadata="http:\/\/127\.0\.0\.1:\d+\/\.well-known\/oauth-protected-resource"/);

  const registered = await call('POST', '/oauth/register', {
    json: { client_name: 'Claude Test', redirect_uris: ['https://client.example/cb'], token_endpoint_auth_method: 'none' }
  });
  assert.equal(registered.status, 201, JSON.stringify(registered.body));
  const client = registered.body;
  assert.match(client.client_id, /^mcp_/);
  assert.equal(client.client_name, 'Claude Test');
  assert.equal(client.token_endpoint_auth_method, 'none');

  const v = verifier();
  const challenge = O.challengeFor(v);
  const authorizeParams = new URLSearchParams({
    client_id: client.client_id,
    redirect_uri: 'https://client.example/cb',
    response_type: 'code',
    scope: 'plan:read diary:read',
    state: 'st-oauth',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    resource: base + '/api/mcp'
  });
  const loginPage = await call('GET', '/oauth/authorize?' + authorizeParams.toString(), { redirect: 'manual' });
  assert.equal(loginPage.status, 200);
  assert.match(loginPage.text, /oauthLoginForm/);
  assert.match(loginPage.text, /Accedi per autorizzare/);

  const consentPage = await call('GET', '/oauth/authorize?' + authorizeParams.toString(), { cookie: mine.cookie, redirect: 'manual' });
  assert.equal(consentPage.status, 200);
  assert.match(consentPage.text, /Autorizza «Claude Test»/);
  assert.match(consentPage.text, /name="scope" value="plan:read" checked/);
  assert.match(consentPage.text, /name="scope" value="diary:read" checked/);
  assert.match(consentPage.text, /name="expiresInDays"/);
  const requestId = (consentPage.text.match(/name="request_id" value="([^"]+)"/) || [])[1];
  assert.ok(requestId);

  const scopeForm = new URLSearchParams();
  scopeForm.append('request_id', requestId);
  scopeForm.append('scope', 'diary:read');
  scopeForm.append('scope', 'plan:read');
  scopeForm.append('expiresInDays', '90');
  scopeForm.append('consent', '1');
  scopeForm.append('decision', 'allow');
  const otherConsent = await formPost('/oauth/authorize/consent', scopeForm, { cookie: theirs.cookie, headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, redirect: 'manual' });
  assert.equal(otherConsent.status, 403, 'un altro atleta non approva questa richiesta');

  const consent = await formPost('/oauth/authorize/consent', scopeForm, { cookie: mine.cookie, headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base }, redirect: 'manual' });
  assert.equal(consent.status, 302, consent.text.slice(0, 200));
  const location = new URL(consent.headers.get('location'));
  assert.equal(location.origin + location.pathname, 'https://client.example/cb');
  assert.equal(location.searchParams.get('state'), 'st-oauth');
  const code = location.searchParams.get('code');
  assert.match(code, /^mco_/);

  const badTokenParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code,
    redirect_uri: 'https://client.example/cb',
    client_id: client.client_id,
    code_verifier: verifier()
  });
  const badToken = await formPost('/oauth/token', badTokenParams);
  assert.equal(badToken.status, 400);
  assert.equal(badToken.body.error, 'invalid_grant');

  const tokenParams = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code,
    redirect_uri: 'https://client.example/cb',
    client_id: client.client_id,
    code_verifier: v
  });
  const tokenRes = await formPost('/oauth/token', tokenParams);
  assert.equal(tokenRes.status, 200, JSON.stringify(tokenRes.body));
  assert.equal(tokenRes.headers.get('cache-control'), 'no-store');
  assert.equal(tokenRes.headers.get('pragma'), 'no-cache');
  const accessToken = tokenRes.body.access_token;
  assert.match(accessToken, /^fc_as_/);
  assert.equal(tokenRes.body.token_type, 'Bearer');
  assert.equal(tokenRes.body.scope, 'plan:read diary:read');
  assert.ok(tokenRes.body.expires_in > 89 * 24 * 3600 && tokenRes.body.expires_in <= 90 * 24 * 3600);
  assert.equal(tokenRes.body.refresh_token, undefined);

  const replay = await formPost('/oauth/token', tokenParams);
  assert.equal(replay.status, 400);
  assert.equal(replay.body.error, 'invalid_grant');

  const mcp = async (payload, bearer) => call('POST', '/api/mcp', {
    headers: Object.assign({ 'Content-Type': 'application/json' }, bearer ? { Authorization: 'Bearer ' + bearer } : {}),
    json: payload || {}
  });
  const init = await mcp({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Claude Test', version: '1' } } }, accessToken);
  assert.equal(init.status, 200);
  const listed = await mcp({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, accessToken);
  assert.equal(listed.status, 200);
  const names = listed.body.result.tools.map(function (tool) { return tool.name; });
  assert.ok(names.includes('get_plan') && names.includes('get_diary') && names.includes('list_requests'));
  assert.equal(names.includes('get_calendar'), false);
  const planCall = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_plan', arguments: {} } }, accessToken);
  assert.equal(planCall.status, 200);
  assert.equal(planCall.body.result.isError, undefined);

  const accessList = await get('/api/assistant/access', mine.token);
  assert.equal(accessList.status, 200);
  const oauthRow = accessList.body.accesses.find(function (row) { return row.clientName === 'Claude Test'; });
  assert.ok(oauthRow, 'l’accesso OAuth compare tra gli accessi dell’atleta');
  assert.deepEqual(oauthRow.scopes, ['plan:read', 'diary:read']);
  assert.equal(oauthRow.expiresInDays, 90);
  assert.equal(oauthRow.dailyLimit, 500);
  assert.equal(oauthRow.pendingLimit, 20);
  assert.equal(oauthRow.rateLimit, A.MCP_PER_MINUTE);
  assert.equal(oauthRow.tokenHash, undefined);
  assert.equal(oauthRow.calls.some(function (call) { return call.tool === 'get_plan' && call.outcome === 'ok'; }), true);
  assert.equal(JSON.stringify(accessList.body).includes(accessToken), false);

  let capped = 0;
  for (let i = 0; i < A.MCP_PER_MINUTE + 2; i += 1) {
    const ping = await mcp({ jsonrpc: '2.0', id: 100 + i, method: 'ping' }, accessToken);
    if (ping.status === 429) {
      capped += 1;
      assert.ok(Number(ping.headers.get('retry-after')) >= 1);
      break;
    }
    assert.equal(ping.status, 200);
  }
  assert.equal(capped, 1, 'lo stesso tetto al minuto vale anche per il token OAuth');

  const audit = await get('/api/admin/audit?limit=200', admin);
  assert.equal(audit.status, 200);
  const entries = audit.body.entries || [];
  assert.ok(entries.some(function (entry) { return entry.action === 'assistant.oauth-authorize' && entry.meta && entry.meta.client === client.client_id; }));
  assert.ok(entries.some(function (entry) { return entry.action === 'assistant.oauth-token' && entry.meta && entry.meta.access === oauthRow.id; }));
  const auditText = JSON.stringify(entries);
  assert.equal(auditText.includes(accessToken), false, 'il token non compare nel registro');
  assert.equal(auditText.includes(code), false, 'il codice non compare nel registro');
  assert.equal(auditText.includes(v), false, 'il code_verifier non compare nel registro');
  assert.equal(auditText.includes(challenge), false);

  const stateAfter = (await get('/api/state', coach)).body;
  const savedAccess = (stateAfter.athletes || []).find(function (row) { return row.id === athlete.id; });
  assert.ok(savedAccess);
  assert.equal(JSON.stringify(stateAfter).includes(accessToken), false, 'lo stato leggibile non contiene il token OAuth');
  assert.equal(JSON.stringify(stateAfter).includes(code), false, 'lo stato leggibile non contiene il codice');

  const revoked = await formPost('/oauth/revoke', new URLSearchParams({ token: accessToken, client_id: client.client_id }));
  assert.equal(revoked.status, 200);
  assert.deepEqual(revoked.body, {});
  const afterRevoke = await mcp({ jsonrpc: '2.0', id: 500, method: 'ping' }, accessToken);
  assert.equal(afterRevoke.status, 401);
  assert.match(String(afterRevoke.headers.get('www-authenticate') || ''), /resource_metadata=/);
  const afterList = await get('/api/assistant/access', mine.token);
  assert.equal(afterList.body.accesses.some(function (row) { return row.id === oauthRow.id; }), false, 'l’accesso revocato esce dagli attivi');
  const auditAfterRevoke = await get('/api/admin/audit?limit=200', admin);
  const revokeEntry = (auditAfterRevoke.body.entries || []).find(function (entry) { return entry.action === 'assistant.oauth-revoke' && entry.meta && entry.meta.access === oauthRow.id; });
  assert.ok(revokeEntry);
  assert.equal(JSON.stringify(auditAfterRevoke.body.entries).includes(accessToken), false);

  const denyParams = new URLSearchParams(authorizeParams);
  denyParams.set('state', 'st-deny');
  const denyPage = await call('GET', '/oauth/authorize?' + denyParams.toString(), { cookie: mine.cookie, redirect: 'manual' });
  assert.equal(denyPage.status, 200);
  const denyId = (denyPage.text.match(/name="request_id" value="([^"]+)"/) || [])[1];
  assert.ok(denyId);
  const deny = await formPost('/oauth/authorize/consent', new URLSearchParams({ request_id: denyId, decision: 'deny' }), {
    cookie: mine.cookie,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: base },
    redirect: 'manual'
  });
  assert.equal(deny.status, 302);
  const denyLocation = new URL(deny.headers.get('location'));
  assert.equal(denyLocation.searchParams.get('error'), 'access_denied');
  assert.equal(denyLocation.searchParams.get('state'), 'st-deny');
  const listAfterDeny = await get('/api/assistant/access', mine.token);
  assert.equal(listAfterDeny.body.accesses.length, 0, 'il diniego non crea un accesso');

  const invalidClient = await call('GET', '/oauth/authorize?client_id=mcp_sconosciuto&redirect_uri=https%3A%2F%2Fclient.example%2Fcb&response_type=code', { cookie: mine.cookie, redirect: 'manual' });
  assert.equal(invalidClient.status, 400);
  assert.match(invalidClient.text, /Autorizzazione non valida/);
  const badResponse = new URLSearchParams(authorizeParams);
  badResponse.set('response_type', 'token');
  badResponse.set('state', 'st-bad');
  const badAuthorize = await call('GET', '/oauth/authorize?' + badResponse.toString(), { cookie: mine.cookie, redirect: 'manual' });
  assert.equal(badAuthorize.status, 302);
  const badLocation = new URL(badAuthorize.headers.get('location'));
  assert.equal(badLocation.searchParams.get('error'), 'unsupported_response_type');
  assert.equal(badLocation.searchParams.get('state'), 'st-bad');
  const missingPkce = new URLSearchParams(authorizeParams);
  missingPkce.delete('code_challenge');
  missingPkce.set('state', 'st-pkce');
  const pkceAuthorize = await call('GET', '/oauth/authorize?' + missingPkce.toString(), { cookie: mine.cookie, redirect: 'manual' });
  assert.equal(pkceAuthorize.status, 302);
  assert.equal(new URL(pkceAuthorize.headers.get('location')).searchParams.get('error'), 'invalid_request');
});

test('statico: modulo OAuth, pagina di accesso, server e documenti collegati', function () {
  const server = read('server.js');
  assert.match(server, /assistantRoutes\.oauthHandle\(routeContext\(/);
  assert.match(server, /pathname\.indexOf\('\/oauth\/'\) === 0 \|\| pathname\.indexOf\('\/\.well-known\/oauth-'\) === 0/);
  assert.match(server, /'\/oauth-login\.js': \['oauth-login\.js'/);
  assert.match(server, /'mcpClients', 'mcpAuthRequests', 'mcpAuthCodes'/);
  assert.match(server, /application\/x-www-form-urlencoded/);
  const route = read('routes/assistant.js');
  assert.match(route, /mcpOAuth\.cleanAuthorizeParams/);
  assert.match(route, /mcpOAuth\.approveAuthorizationRequest/);
  assert.match(route, /mcpOAuth\.redeemAuthorizationCode/);
  assert.match(route, /\/\.well-known\/oauth-protected-resource/);
  assert.match(route, /\/\.well-known\/oauth-authorization-server/);
  assert.match(route, /WWW-Authenticate/);
  assert.match(read('mcp-oauth.js'), /function verifyPkce/);
  assert.match(read('mcp-oauth.js'), /AUTH_CODE_TTL_MS/);
  assert.match(read('mcp-oauth.js'), /verifyPkce/);
  assert.match(read('oauth-login.js'), /\/api\/login/);
  const docker = read('Dockerfile');
  assert.match(docker, /mcp-oauth\.js/);
  assert.match(docker, /oauth-login\.js/);
  assert.match(read('package.json'), /mcp-oauth\.js/);
  assert.match(read('package.json'), /oauth-login\.js/);
  assert.match(read('README.md'), /OAuth 2\.1/i);
  assert.match(read('Docs\/API\.md'), /OAuth 2\.1/);
  assert.match(read('PRIVACY\.md'), /OAuth 2\.1|OAuth dell’MCP|OAuth/);
  assert.match(read('Docs\/GUIDA-COACH\.md'), /OAuth/i);
});
