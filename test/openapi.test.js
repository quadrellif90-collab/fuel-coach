'use strict';

/* La specifica OpenAPI 3.1 resta vera: è un JSON valido, descrive le rotte
   pubbliche e MCP che esistono nel codice, porta esempi e i limiti del codice,
   e il documento è servito dal server e copiato nell’immagine Docker. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const spec = JSON.parse(read('openapi.json'));
const pkg = JSON.parse(read('package.json'));

function refsIn(value) {
  const found = [];
  if (Array.isArray(value)) value.forEach(function (row) { refsIn(row).forEach(function (ref) { found.push(ref); }); });
  else if (value && typeof value === 'object') {
    Object.keys(value).forEach(function (key) {
      if (key === '$ref' && typeof value[key] === 'string') found.push(value[key]);
      else refsIn(value[key]).forEach(function (ref) { found.push(ref); });
    });
  }
  return found;
}

function resolve(doc, ref) {
  return String(ref).replace(/^#\//, '').split('/').reduce(function (node, part) {
    return node && Object.prototype.hasOwnProperty.call(node, part) ? node[part] : undefined;
  }, doc);
}

function hasExamples(value) {
  if (Array.isArray(value)) return value.some(hasExamples);
  if (!value || typeof value !== 'object') return false;
  if (value.examples && typeof value.examples === 'object' && Object.keys(value.examples).length) return true;
  if (value.example !== undefined) return true;
  return Object.keys(value).some(function (key) { return hasExamples(value[key]); });
}

test('openapi.json è una specifica OpenAPI 3.1 valida e coerente con la versione', function () {
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.info.version, pkg.version, 'la versione della specifica è quella del pacchetto');
  assert.equal(spec.info.title, 'Fuel Coach API');
  assert.ok(Array.isArray(spec.servers) && spec.servers.length >= 1);
  assert.ok(spec.paths && typeof spec.paths === 'object');
  assert.ok(spec.components && spec.components.schemas);
  const refs = refsIn(spec);
  assert.ok(refs.length > 10);
  refs.forEach(function (ref) {
    assert.equal(ref.indexOf('#/'), 0, 'riferimento interno: ' + ref);
    assert.ok(resolve(spec, ref) !== undefined, 'riferimento non risolto: ' + ref);
  });
  Object.keys(spec.paths).forEach(function (pathname) {
    const item = spec.paths[pathname];
    const methods = Object.keys(item);
    assert.ok(methods.length > 0, pathname + ': nessun metodo');
    methods.forEach(function (method) {
      const op = item[method];
      assert.ok(op.responses && Object.keys(op.responses).length > 0, pathname + ' ' + method + ': nessuna risposta');
      Object.keys(op.responses).forEach(function (code) {
        assert.ok(op.responses[code].description, pathname + ' ' + method + ' ' + code + ': manca la descrizione');
      });
    });
  });
});

test('la specifica descrive le rotte pubbliche, l’ingest, l’MCP e gli endpoint OAuth', function () {
  const required = [
    '/api/license', '/api/ping', '/api/terms', '/api/theme',
    '/healthz', '/readyz', '/opsz', '/openapi.json', '/.well-known/security.txt',
    '/api/ingest', '/api/mcp',
    '/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/api/mcp',
    '/.well-known/oauth-authorization-server', '/.well-known/oauth-authorization-server/api/mcp',
    '/oauth/register', '/oauth/authorize', '/oauth/authorize/consent', '/oauth/token', '/oauth/revoke'
  ];
  required.forEach(function (pathname) {
    assert.ok(spec.paths[pathname], 'manca il percorso ' + pathname);
  });
  const code = [read('server.js'), read('routes/public.js'), read('routes/assistant.js')].join('\n');
  Object.keys(spec.paths).forEach(function (pathname) {
    assert.ok(code.includes("'" + pathname + "'") || code.includes('"' + pathname + '"'),
      pathname + ' non esiste nel codice');
  });
  const mcpTools = require('../routes/assistant.js').TOOLS;
  const documented = spec['x-mcp-tools'];
  assert.ok(Array.isArray(documented), 'manca l’elenco degli strumenti MCP');
  assert.deepEqual(
    documented.map(function (row) { return { name: row.name, scope: row.scope }; }),
    mcpTools.map(function (row) { return { name: row.name, scope: row.scope }; }),
    'gli strumenti MCP documentati sono quelli del codice'
  );
  mcpTools.forEach(function (tool) {
    if (!/:write$/.test(String(tool.scope || ''))) return;
    assert.ok(tool.inputSchema.properties.idempotencyKey, tool.name + ': manca idempotencyKey nello schema');
    const row = documented.find(function (item) { return item.name === tool.name; });
    assert.equal(row.write, true);
    assert.equal(row.idempotency, true, tool.name + ': la scrittura è idempotente');
  });
});

test('la specifica porta esempi e idempotenza per le scritture esterne', function () {
  assert.ok(hasExamples(spec.paths['/api/ingest'].post), 'esempi per POST /api/ingest');
  assert.ok(hasExamples(spec.paths['/api/mcp'].post), 'esempi per POST /api/mcp');
  assert.ok(hasExamples(spec.paths['/oauth/token'].post), 'esempi per POST /oauth/token');
  assert.ok(hasExamples(spec.paths['/api/license'].get), 'esempi per una rotta pubblica');
  const ingestParams = JSON.stringify(spec.paths['/api/ingest'].post.parameters || []);
  const mcpParams = JSON.stringify(spec.paths['/api/mcp'].post.parameters || []);
  assert.match(ingestParams, /IdempotencyKey/);
  assert.match(mcpParams, /IdempotencyKey/);
  assert.ok(spec.components.parameters.IdempotencyKey, 'parametro Idempotency-Key definito');
  assert.match(spec.info.description, /idempotenza/i);
  assert.match(spec.info.description, /limiti/i);
  assert.ok(spec['x-limits'].idempotency, 'limiti di idempotenza nella specifica');
  assert.match(JSON.stringify(spec.paths['/api/ingest']), /idempotency-conflict/);
  assert.match(JSON.stringify(spec.paths['/api/mcp']), /idempotency-conflict/);
  assert.match(JSON.stringify(spec.paths['/api/mcp']), /idempotencyKey/);
  assert.match(JSON.stringify(spec.paths['/api/ingest']), /400/);
  assert.match(JSON.stringify(spec.paths['/api/mcp']), /429/);
});

test('i limiti della specifica sono quelli del codice', function () {
  const ingest = require('../ingest.js');
  const assistant = require('../assistant.js');
  const idem = require('../idempotency.js');
  const oauth = require('../mcp-oauth.js');
  const limits = spec['x-limits'];
  assert.equal(limits.ingest.entriesPerRequest, ingest.CAPS.entries);
  assert.equal(limits.ingest.waterPerRequest, ingest.CAPS.water);
  assert.equal(limits.ingest.activitiesPerRequest, ingest.CAPS.activities);
  assert.equal(limits.ingest.storedDiaryEntries, ingest.MAX_ENTRIES);
  assert.equal(limits.ingest.storedWaterRows, ingest.MAX_WATER);
  assert.equal(limits.idempotency.maxKeyLength, idem.MAX_KEY_LENGTH);
  assert.equal(limits.idempotency.ttlHours, idem.TTL_MS / 3600000);
  assert.equal(limits.idempotency.maxRecords, idem.MAX_RECORDS);
  assert.equal(limits.mcp.callsPerMinute, assistant.MCP_PER_MINUTE);
  assert.deepEqual(limits.mcp.dailyLimitOptions, assistant.DAILY_LIMITS);
  assert.equal(limits.mcp.defaultDailyLimit, assistant.DEFAULT_DAILY_LIMIT);
  assert.deepEqual(limits.mcp.pendingLimitOptions, assistant.PENDING_LIMITS);
  assert.equal(limits.mcp.defaultPendingLimit, assistant.DEFAULT_PENDING_LIMIT);
  assert.equal(limits.mcp.requestExpiryDays, assistant.REQUEST_EXPIRY_DAYS);
  assert.equal(limits.mcp.callLogEntries, assistant.CALL_LOG_MAX);
  assert.equal(limits.mcp.maxActiveAccesses, assistant.MAX_ACCESSES);
  assert.equal(limits.mcp.maxAccessLabelLength, assistant.MAX_LABEL);
  assert.equal(limits.oauth.authorizationRequestTtlSeconds, oauth.AUTH_REQUEST_TTL_MS / 1000);
  assert.equal(limits.oauth.authorizationCodeTtlSeconds, oauth.AUTH_CODE_TTL_MS / 1000);
  assert.equal(limits.oauth.maxRedirectUris, oauth.MAX_REDIRECT_URIS);
  assert.equal(limits.oauth.maxClients, oauth.MAX_CLIENTS);
  assert.equal(limits.oauth.maxPendingRequests, oauth.MAX_PENDING_REQUESTS);
  assert.equal(limits.oauth.maxAuthCodes, oauth.MAX_AUTH_CODES);
  assert.deepEqual(limits.oauth.accessExpiryDays, assistant.EXPIRY_DAYS);
  assert.equal(limits.oauth.refreshTokens, false);
});

test('la specifica è servita dal server, copiata nell’immagine e documentata', function () {
  const server = read('server.js');
  assert.match(server, /'\/openapi\.json': \['openapi\.json', 'application\/json; charset=utf-8'\]/);
  assert.match(read('Dockerfile'), /openapi\.json/);
  assert.match(read('package.json'), /idempotency\.js/);
  assert.match(read('Dockerfile'), /idempotency\.js/);
  assert.match(read('Docs/API.md'), /openapi\.json/);
  assert.match(read('Docs/API.md'), /Idempotency-Key/);
  assert.match(read('Docs/API.md'), /idempotencyKey/);
  assert.match(read('README.md'), /openapi\.json/);
});
