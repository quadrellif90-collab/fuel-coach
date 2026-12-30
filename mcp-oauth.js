'use strict';

/* OAuth 2.1 per il server MCP: registrazione dinamica dei client, codice di
   autorizzazione con PKCE S256, consenso dell'atleta, scadenza e revoca.
   Logica pura: convalida client, redirect, scope e codici; conserva solo
   impronte SHA-256 di segreti, codici e token. Nessun token in chiaro passa
   dal registro o dai messaggi di errore. */

const crypto = require('node:crypto');
const assistant = require('./assistant.js');

const AUTH_REQUEST_TTL_MS = 10 * 60 * 1000;
const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const MAX_CLIENTS = 200;
const MAX_REDIRECT_URIS = 5;
const MAX_PENDING_REQUESTS = 100;
const MAX_AUTH_CODES = 300;
const MAX_REDIRECT_URI_LENGTH = 500;
const MAX_STATE_LENGTH = 500;
const CLIENT_AUTH_METHODS = ['none', 'client_secret_post', 'client_secret_basic'];
const DEFAULT_SCOPES = assistant.SCOPES.filter(function (row) { return row.action === 'read'; }).map(function (row) { return row.key; });

function list(value) { return Array.isArray(value) ? value : []; }
function nowOf(now) { return Number(now) > 0 ? Number(now) : Date.now(); }
function trimText(value) { return String(value == null ? '' : value).trim(); }

function param(query, key) {
  if (!query) return '';
  if (typeof query.get === 'function') {
    const value = query.get(key);
    return value == null ? '' : String(value);
  }
  if (typeof query === 'object' && Object.prototype.hasOwnProperty.call(query, key)) {
    const value = query[key];
    return value == null ? '' : String(value);
  }
  return '';
}

function listOf(raw) {
  if (Array.isArray(raw)) return raw;
  if (raw == null || raw === '') return [];
  if (typeof raw === 'string') return raw.split(/[\s,]+/).filter(Boolean);
  return [String(raw)];
}

function ensureLists(state) {
  if (!Array.isArray(state.mcpClients)) state.mcpClients = [];
  if (!Array.isArray(state.mcpAuthRequests)) state.mcpAuthRequests = [];
  if (!Array.isArray(state.mcpAuthCodes)) state.mcpAuthCodes = [];
  return state;
}

/* Redirect ammessi: https in chiaro, oppure http solo su loopback (RFC 8252).
   Niente frammento, niente credenziali nell'indirizzo. */
function validRedirectUri(value) {
  const text = String(value == null ? '' : value);
  if (!text || text.length > MAX_REDIRECT_URI_LENGTH) return false;
  let url;
  try { url = new URL(text); } catch (e) { return false; }
  if (url.hash) return false;
  if (url.username || url.password) return false;
  if (url.protocol === 'https:') return !!url.hostname;
  if (url.protocol === 'http:') {
    const host = url.hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  }
  return false;
}

function base64url(buffer) {
  return Buffer.from(buffer).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function validVerifier(value) {
  return /^[A-Za-z0-9._~-]{43,128}$/.test(String(value == null ? '' : value));
}

function challengeFor(verifier) {
  return base64url(crypto.createHash('sha256').update(String(verifier || ''), 'utf8').digest());
}

function verifyPkce(verifier, challenge) {
  if (!validVerifier(verifier)) return false;
  const expected = Buffer.from(challengeFor(verifier), 'utf8');
  const received = Buffer.from(String(challenge == null ? '' : challenge), 'utf8');
  if (expected.length !== received.length) return false;
  return crypto.timingSafeEqual(expected, received);
}

function cleanKnownScopes(raw) {
  const tokens = listOf(raw).map(function (value) { return String(value || '').trim(); }).filter(Boolean);
  const unknown = tokens.filter(function (token) { return assistant.SCOPE_KEYS.indexOf(token) < 0; });
  if (unknown.length) return { error: 'invalid_scope', unknown: unknown };
  return { scopes: assistant.cleanScopes(tokens) };
}

/* Registrazione dinamica (RFC 7591): pubblico o confidenziale, sempre con
   PKCE obbligatorio al momento dell'autorizzazione. */
function cleanRegistration(input) {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  if (!Array.isArray(raw.redirect_uris) || raw.redirect_uris.length < 1 || raw.redirect_uris.length > MAX_REDIRECT_URIS) {
    return { error: 'invalid_redirect_uri', description: 'servono da 1 a ' + MAX_REDIRECT_URIS + ' redirect_uris' };
  }
  const redirects = [];
  for (let i = 0; i < raw.redirect_uris.length; i += 1) {
    const uri = raw.redirect_uris[i];
    if (typeof uri !== 'string' || !validRedirectUri(uri)) {
      return { error: 'invalid_redirect_uri', description: 'redirect_uri non valida: usa https, oppure http su localhost, senza frammento' };
    }
    if (redirects.indexOf(uri) < 0) redirects.push(uri);
  }
  const name = assistant.cleanClientPart(raw.client_name, 60) || 'Assistente esterno';
  const method = raw.token_endpoint_auth_method == null || raw.token_endpoint_auth_method === ''
    ? 'none' : String(raw.token_endpoint_auth_method);
  if (CLIENT_AUTH_METHODS.indexOf(method) < 0) {
    return { error: 'invalid_client_metadata', description: 'token_endpoint_auth_method supportato: none, client_secret_post o client_secret_basic' };
  }
  const grants = raw.grant_types == null ? ['authorization_code'] : raw.grant_types;
  if (!Array.isArray(grants) || !grants.length || grants.some(function (value) { return value !== 'authorization_code'; })) {
    return { error: 'invalid_client_metadata', description: 'grant_types supportato: authorization_code' };
  }
  const responses = raw.response_types == null ? ['code'] : raw.response_types;
  if (!Array.isArray(responses) || responses.length !== 1 || responses[0] !== 'code') {
    return { error: 'invalid_client_metadata', description: 'response_types supportato: code' };
  }
  let scopes = [];
  if (raw.scope != null && trimText(raw.scope) !== '') {
    const cleaned = cleanKnownScopes(raw.scope);
    if (cleaned.error) {
      return { error: 'invalid_client_metadata', description: 'scope sconosciuto: ' + cleaned.unknown.join(', ') };
    }
    scopes = cleaned.scopes;
  }
  return {
    ok: true,
    registration: {
      name: name,
      redirectUris: redirects,
      tokenEndpointAuthMethod: method,
      scopes: scopes
    }
  };
}

function publicClient(row) {
  if (!row) return null;
  return {
    client_id: String(row.id || ''),
    client_id_issued_at: Math.floor((Number(row.createdAt) || 0) / 1000),
    client_name: String(row.name || ''),
    redirect_uris: list(row.redirectUris).slice(),
    grant_types: ['authorization_code'],
    response_types: ['code'],
    token_endpoint_auth_method: String(row.tokenEndpointAuthMethod || 'none'),
    scope: list(row.scopes).join(' ')
  };
}

function registerClient(state, input, now) {
  const cleaned = cleanRegistration(input);
  if (cleaned.error) return cleaned;
  ensureLists(state);
  const at = nowOf(now);
  const id = 'mcp_' + crypto.randomBytes(12).toString('hex');
  const needsSecret = cleaned.registration.tokenEndpointAuthMethod !== 'none';
  const secret = needsSecret ? 'mcp_s_' + crypto.randomBytes(24).toString('hex') : '';
  const row = {
    id: id,
    name: cleaned.registration.name,
    redirectUris: cleaned.registration.redirectUris.slice(),
    tokenEndpointAuthMethod: cleaned.registration.tokenEndpointAuthMethod,
    secretHash: secret ? assistant.hashToken(secret) : '',
    scopes: cleaned.registration.scopes.slice(),
    createdAt: at
  };
  state.mcpClients.push(row);
  if (state.mcpClients.length > MAX_CLIENTS) state.mcpClients = state.mcpClients.slice(-MAX_CLIENTS);
  const out = { ok: true, client: publicClient(row) };
  if (secret) out.clientSecret = secret;
  return out;
}

function clientById(state, id) {
  const wanted = String(id || '');
  if (!wanted) return null;
  return list(state && state.mcpClients).find(function (row) { return row && row.id === wanted; }) || null;
}

function verifyClientSecret(client, presented) {
  if (!client) return false;
  if (String(client.tokenEndpointAuthMethod || 'none') === 'none') return true;
  const expected = String(client.secretHash || '');
  if (!expected) return false;
  const received = assistant.hashToken(String(presented == null ? '' : presented));
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(received, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function pruneRequests(state, now) {
  const at = nowOf(now);
  state.mcpAuthRequests = list(state.mcpAuthRequests).filter(function (row) {
    return row && row.id && Number(row.expiresAt) > at;
  });
  if (state.mcpAuthRequests.length > MAX_PENDING_REQUESTS) {
    state.mcpAuthRequests = state.mcpAuthRequests.slice(-MAX_PENDING_REQUESTS);
  }
}

function pruneCodes(state, now) {
  const at = nowOf(now);
  state.mcpAuthCodes = list(state.mcpAuthCodes).filter(function (row) {
    return row && row.codeHash && Number(row.expiresAt) > at;
  });
  if (state.mcpAuthCodes.length > MAX_AUTH_CODES) {
    state.mcpAuthCodes = state.mcpAuthCodes.slice(-MAX_AUTH_CODES);
  }
}

function prune(state, now) {
  ensureLists(state);
  pruneRequests(state, now);
  pruneCodes(state, now);
  if (state.mcpClients.length > MAX_CLIENTS) state.mcpClients = state.mcpClients.slice(-MAX_CLIENTS);
  return state;
}

/* Convalida i parametri di /oauth/authorize. Un errore fatale (client o
   redirect non riconosciuto) si mostra nella pagina; gli altri tornano al
   client con error e state, come vuole OAuth. */
function cleanAuthorizeParams(state, query, options) {
  const opts = options || {};
  const client = clientById(state, param(query, 'client_id'));
  if (!client) {
    return { error: 'invalid_client', description: 'client_id sconosciuto: registra il client con /oauth/register', fatal: true };
  }
  let redirectUri = trimText(param(query, 'redirect_uri'));
  if (!redirectUri) {
    if (list(client.redirectUris).length === 1) redirectUri = client.redirectUris[0];
    else return { error: 'invalid_request', description: 'redirect_uri mancante', fatal: true };
  }
  if (list(client.redirectUris).indexOf(redirectUri) < 0) {
    return { error: 'invalid_request', description: 'redirect_uri non registrata per questo client', fatal: true };
  }
  const stateValue = param(query, 'state').slice(0, MAX_STATE_LENGTH);
  function fail(error, description) {
    return { error: error, errorDescription: description, redirectUri: redirectUri, state: stateValue, fatal: false };
  }
  if (param(query, 'response_type') !== 'code') return fail('unsupported_response_type', 'response_type supportato: code');
  const challenge = trimText(param(query, 'code_challenge'));
  if (trimText(param(query, 'code_challenge_method')) !== 'S256') {
    return fail('invalid_request', 'PKCE richiesto con code_challenge_method=S256');
  }
  if (!/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return fail('invalid_request', 'code_challenge non valido');
  const rawScope = trimText(param(query, 'scope'));
  let scopes = DEFAULT_SCOPES.slice();
  if (rawScope) {
    const cleaned = cleanKnownScopes(rawScope);
    if (cleaned.error) return fail('invalid_scope', 'scope sconosciuto: ' + cleaned.unknown.join(', '));
    if (!cleaned.scopes.length) return fail('invalid_scope', 'scope vuoto');
    scopes = cleaned.scopes;
  }
  if (list(client.scopes).length) {
    const outside = scopes.filter(function (scope) { return client.scopes.indexOf(scope) < 0; });
    if (outside.length) return fail('invalid_scope', 'scope non ammessi per questo client: ' + outside.join(', '));
  }
  const resource = trimText(param(query, 'resource'));
  if (resource && opts.expectedResource && resource !== opts.expectedResource) {
    return fail('invalid_target', 'resource deve essere ' + opts.expectedResource);
  }
  return {
    ok: true,
    request: {
      clientId: client.id,
      clientName: String(client.name || 'Assistente esterno'),
      redirectUri: redirectUri,
      scopes: scopes,
      state: stateValue,
      codeChallenge: challenge,
      codeChallengeMethod: 'S256',
      resource: resource
    }
  };
}

function publicAuthRequest(row) {
  if (!row) return null;
  return {
    id: String(row.id || ''),
    clientId: String(row.clientId || ''),
    clientName: String(row.clientName || ''),
    redirectUri: String(row.redirectUri || ''),
    scopes: list(row.scopes).slice(),
    expiresAt: Number(row.expiresAt) || 0
  };
}

function createAuthorizationRequest(state, athleteId, request, now) {
  const owner = String(athleteId || '');
  if (!owner) return { error: 'invalid_request', description: 'atleta non indicato' };
  if (!request || !request.clientId || !request.redirectUri || !request.codeChallenge) {
    return { error: 'invalid_request', description: 'richiesta di autorizzazione incompleta' };
  }
  ensureLists(state);
  const at = nowOf(now);
  pruneRequests(state, at);
  const row = {
    id: 'mreq_' + crypto.randomBytes(12).toString('hex'),
    athleteId: owner,
    clientId: String(request.clientId),
    clientName: String(request.clientName || 'Assistente esterno'),
    redirectUri: String(request.redirectUri),
    scopes: list(request.scopes).slice(),
    state: String(request.state || '').slice(0, MAX_STATE_LENGTH),
    codeChallenge: String(request.codeChallenge),
    codeChallengeMethod: 'S256',
    resource: String(request.resource || ''),
    createdAt: at,
    expiresAt: at + AUTH_REQUEST_TTL_MS
  };
  state.mcpAuthRequests.push(row);
  if (state.mcpAuthRequests.length > MAX_PENDING_REQUESTS) {
    state.mcpAuthRequests = state.mcpAuthRequests.slice(-MAX_PENDING_REQUESTS);
  }
  return { ok: true, request: publicAuthRequest(row) };
}

function findAuthorizationRequest(state, requestId) {
  const wanted = String(requestId || '');
  return list(state && state.mcpAuthRequests).find(function (row) { return row && row.id === wanted; }) || null;
}

function approveAuthorizationRequest(state, requestId, athleteId, input, now) {
  ensureLists(state);
  const at = nowOf(now);
  const rows = state.mcpAuthRequests;
  const index = rows.findIndex(function (row) { return row && row.id === String(requestId || ''); });
  if (index < 0) return { error: 'invalid_request', description: 'richiesta di autorizzazione non trovata o già usata', fatal: true };
  const request = rows[index];
  if (String(request.athleteId || '') !== String(athleteId || '')) {
    return { error: 'access_denied', description: 'la richiesta di autorizzazione appartiene a un altro atleta', fatal: true };
  }
  if (Number(request.expiresAt) <= at) {
    rows.splice(index, 1);
    return { error: 'invalid_request', description: 'richiesta di autorizzazione scaduta: torna all’assistente e riprova', fatal: true };
  }
  const source = input && typeof input === 'object' ? input : {};
  const consent = source.consent === true || source.consent === '1' || source.consent === 'true' || source.consent === 'on';
  if (!consent) return { error: 'consent_required', description: 'serve il consenso esplicito dell’atleta', keepRequest: true };
  const selectedRaw = source.scopes !== undefined ? source.scopes : source.scope;
  const cleaned = cleanKnownScopes(selectedRaw);
  if (cleaned.error) return { error: 'invalid_scope', description: 'scope sconosciuto: ' + cleaned.unknown.join(', '), keepRequest: true };
  const allowed = cleaned.scopes.filter(function (scope) { return list(request.scopes).indexOf(scope) >= 0; });
  if (!allowed.length) return { error: 'invalid_scope', description: 'scegli almeno uno degli scope richiesti dall’assistente', keepRequest: true };
  const expiresInDays = assistant.cleanExpiryDays(source.expiresInDays);
  if (!expiresInDays) return { error: 'invalid_request', description: 'la scadenza deve essere di 30, 90 o 365 giorni', keepRequest: true };
  const client = clientById(state, request.clientId);
  if (!client) {
    rows.splice(index, 1);
    return { error: 'invalid_client', description: 'il client non è più registrato', fatal: true };
  }
  const code = 'mco_' + crypto.randomBytes(24).toString('hex');
  rows.splice(index, 1);
  const codeRow = {
    codeHash: assistant.hashToken(code),
    clientId: request.clientId,
    athleteId: request.athleteId,
    redirectUri: request.redirectUri,
    scopes: assistant.cleanScopes(allowed),
    expiresInDays: expiresInDays,
    dailyLimit: assistant.DEFAULT_DAILY_LIMIT,
    pendingLimit: assistant.DEFAULT_PENDING_LIMIT,
    codeChallenge: request.codeChallenge,
    codeChallengeMethod: 'S256',
    resource: String(request.resource || ''),
    createdAt: at,
    expiresAt: at + AUTH_CODE_TTL_MS,
    usedAt: 0
  };
  state.mcpAuthCodes.push(codeRow);
  pruneCodes(state, at);
  return {
    ok: true,
    code: code,
    redirectUri: String(request.redirectUri || ''),
    state: String(request.state || ''),
    clientId: String(request.clientId || ''),
    athleteId: String(request.athleteId || ''),
    scopes: codeRow.scopes.slice(),
    expiresInDays: expiresInDays,
    expiresAt: codeRow.expiresAt
  };
}

function denyAuthorizationRequest(state, requestId, athleteId, now) {
  ensureLists(state);
  const at = nowOf(now);
  const rows = state.mcpAuthRequests;
  const index = rows.findIndex(function (row) { return row && row.id === String(requestId || ''); });
  if (index < 0) return { error: 'invalid_request', description: 'richiesta di autorizzazione non trovata o già usata', fatal: true };
  const request = rows[index];
  if (String(request.athleteId || '') !== String(athleteId || '')) {
    return { error: 'access_denied', description: 'la richiesta di autorizzazione appartiene a un altro atleta', fatal: true };
  }
  rows.splice(index, 1);
  if (Number(request.expiresAt) <= at) {
    return { error: 'invalid_request', description: 'richiesta di autorizzazione scaduta: torna all’assistente e riprova', fatal: true };
  }
  return { ok: true, redirectUri: String(request.redirectUri || ''), state: String(request.state || ''), clientId: String(request.clientId || '') };
}

/* Scambio del codice: PKCE obbligatorio, codice monouso e legato a client,
   redirect e atleta. Crea l'accesso con gli stessi scope, scadenza e tetti
   degli accessi manuali; il token pieno torna solo nella risposta. */
function redeemAuthorizationCode(state, input, now) {
  ensureLists(state);
  const at = nowOf(now);
  const source = input && typeof input === 'object' ? input : {};
  const code = String(source.code || '');
  if (!code) return { error: 'invalid_request', description: 'code obbligatorio' };
  const hash = assistant.hashToken(code);
  const index = state.mcpAuthCodes.findIndex(function (row) { return row && row.codeHash === hash; });
  if (index < 0) return { error: 'invalid_grant', description: 'codice non valido o già usato' };
  const codeRow = state.mcpAuthCodes[index];
  if (Number(codeRow.usedAt) > 0) return { error: 'invalid_grant', description: 'codice già usato' };
  if (Number(codeRow.expiresAt) <= at) return { error: 'invalid_grant', description: 'codice scaduto' };
  if (String(source.clientId || '') !== String(codeRow.clientId || '')) {
    return { error: 'invalid_grant', description: 'client non corrispondente' };
  }
  if (String(source.redirectUri || '') !== String(codeRow.redirectUri || '')) {
    return { error: 'invalid_grant', description: 'redirect_uri non corrispondente' };
  }
  if (!verifyPkce(String(source.codeVerifier || ''), codeRow.codeChallenge)) {
    return { error: 'invalid_grant', description: 'code_verifier PKCE non valido' };
  }
  const client = clientById(state, codeRow.clientId);
  if (!client) return { error: 'invalid_client', description: 'client sconosciuto' };
  const athlete = list(state && state.athletes).find(function (row) { return row && row.id === codeRow.athleteId; });
  if (!athlete) return { error: 'invalid_grant', description: 'atleta non trovato' };
  const made = assistant.createAccess(state, athlete.id, {
    label: client.name || 'Assistente OAuth',
    scopes: codeRow.scopes,
    expiresInDays: codeRow.expiresInDays,
    dailyLimit: codeRow.dailyLimit,
    pendingLimit: codeRow.pendingLimit,
    oauthClientId: client.id,
    oauth: true,
    clientName: client.name
  }, at);
  if (made.error) return { error: 'server_error', description: made.error };
  state.mcpAuthCodes = state.mcpAuthCodes.filter(function (row) { return row !== codeRow; });
  return {
    ok: true,
    token: made.token,
    access: made.access,
    accessId: made.access.id,
    athleteId: athlete.id,
    expiresIn: Math.max(1, Math.round((Number(made.access.expiresAt) - at) / 1000)),
    scope: made.access.scopes.join(' ')
  };
}

function protectedResourceMetadata(origin) {
  const base = String(origin || '').replace(/\/+$/, '');
  return {
    resource: base ? base + '/api/mcp' : '/api/mcp',
    authorization_servers: base ? [base] : [],
    scopes_supported: assistant.SCOPE_KEYS.slice(),
    bearer_methods_supported: ['header'],
    resource_name: 'Fuel Coach MCP'
  };
}

function authorizationServerMetadata(origin) {
  const base = String(origin || '').replace(/\/+$/, '');
  function endpoint(path) { return base ? base + path : path; }
  return {
    issuer: base,
    authorization_endpoint: endpoint('/oauth/authorize'),
    token_endpoint: endpoint('/oauth/token'),
    registration_endpoint: endpoint('/oauth/register'),
    revocation_endpoint: endpoint('/oauth/revoke'),
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code'],
    token_endpoint_auth_methods_supported: CLIENT_AUTH_METHODS.slice(),
    revocation_endpoint_auth_methods_supported: CLIENT_AUTH_METHODS.slice(),
    code_challenge_methods_supported: ['S256'],
    scopes_supported: assistant.SCOPE_KEYS.slice()
  };
}

module.exports = {
  AUTH_REQUEST_TTL_MS,
  AUTH_CODE_TTL_MS,
  MAX_CLIENTS,
  MAX_REDIRECT_URIS,
  MAX_PENDING_REQUESTS,
  MAX_AUTH_CODES,
  CLIENT_AUTH_METHODS,
  DEFAULT_SCOPES,
  param,
  listOf,
  ensureLists,
  validRedirectUri,
  challengeFor,
  validVerifier,
  verifyPkce,
  cleanRegistration,
  publicClient,
  registerClient,
  clientById,
  verifyClientSecret,
  pruneRequests,
  pruneCodes,
  prune,
  cleanAuthorizeParams,
  publicAuthRequest,
  createAuthorizationRequest,
  findAuthorizationRequest,
  approveAuthorizationRequest,
  denyAuthorizationRequest,
  redeemAuthorizationCode,
  protectedResourceMetadata,
  authorizationServerMetadata
};
