'use strict';

/* HTTP: la specifica OpenAPI è servita, le scritture esterne (POST /api/ingest
   e strumenti MCP di scrittura) non duplicano un ritentativo con la stessa
   chiave di idempotenza, un contenuto diverso dà conflitto e il registro
   riporta chiave ed esito. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const root = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP: OpenAPI servita e scritture esterne idempotenti con registro di chiave ed esito', { timeout: 90000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-idempotency-'));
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
    if (opts.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      headers['X-Requested-With'] = 'fuel-coach';
    }
    const response = await fetch(base + url, {
      method: method,
      headers: headers,
      body: opts.json !== undefined ? JSON.stringify(opts.json) : undefined
    });
    const text = await response.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch (_) { body = null; }
    return { status: response.status, headers: response.headers, text: text, body: body };
  }
  const post = (url, body, token, headers) => call('POST', url, { json: body || {}, token: token, headers: headers });
  const get = (url, token) => call('GET', url, { token: token });

  const openapi = await get('/openapi.json');
  assert.equal(openapi.status, 200);
  assert.match(String(openapi.headers.get('content-type') || ''), /application\/json/);
  assert.equal(openapi.body.openapi, '3.1.0');
  assert.equal(openapi.body.info.version, pkg.version);
  assert.ok(openapi.body.paths['/api/mcp'] && openapi.body.paths['/api/ingest']);
  assert.ok(openapi.body['x-limits'].idempotency.maxKeyLength > 0);

  const coach = (await post('/api/login', { user: 'coach', pass: coachPass })).body.token;
  const admin = (await post('/api/login', { user: 'admin', pass: adminPass })).body.token;
  assert.ok(coach && admin);
  const stateBody = (await get('/api/state', coach)).body;
  const withAuth = (stateBody.athletes || []).filter(function (a) { return stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user; });
  assert.ok(withAuth.length >= 1, 'serve un atleta di esempio con accesso');
  const athlete = withAuth[0];
  const invite = (await post('/api/invites', { athleteId: athlete.id }, coach)).body;
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
  assert.ok(inviteToken, 'invito senza token');
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await post('/api/invite/' + encodeURIComponent(inviteToken[1]), { password: athletePass })).status, 200);
  const athleteLogin = await post('/api/login', { user: stateBody.auth[athlete.id].user, pass: athletePass });
  assert.ok(athleteLogin.body.token, 'login atleta non riuscito');
  const athleteToken = athleteLogin.body.token;

  const madeIngest = await post('/api/ingest-token', {}, athleteToken);
  assert.equal(madeIngest.status, 200);
  const ingestToken = madeIngest.body.token;
  assert.match(ingestToken, /^fc_/);
  const before = (await get('/api/state', coach)).body.athletes.find(function (row) { return row.id === athlete.id; }) || {};
  const diaryBefore = (before.foodLog || []).length;
  const hydrationBefore = (before.hydration || []).length;

  const ingestPayload = {
    entries: [{ date: '2026-12-02', meal: 'Colazione', foodName: 'Avena idempotente', kcal: 300 }],
    water: [{ date: '2026-12-02', amount: 333 }]
  };
  const ingestHeaders = { 'Idempotency-Key': 'ing-http-1' };
  const firstIngest = await post('/api/ingest', ingestPayload, ingestToken, ingestHeaders);
  assert.equal(firstIngest.status, 200, firstIngest.text.slice(0, 200));
  assert.equal(firstIngest.body.entries, 1);
  assert.equal(firstIngest.body.water, 1);
  const replayIngest = await post('/api/ingest', ingestPayload, ingestToken, ingestHeaders);
  assert.equal(replayIngest.status, 200);
  assert.deepEqual(replayIngest.body, firstIngest.body, 'il ritentativo restituisce lo stesso esito');
  const afterFirst = (await get('/api/state', coach)).body.athletes.find(function (row) { return row.id === athlete.id; }) || {};
  assert.equal((afterFirst.foodLog || []).length, diaryBefore + 1, 'la voce entra una volta sola');
  assert.equal((afterFirst.hydration || []).length, hydrationBefore + 1, 'l’acqua entra una volta sola');
  assert.equal((afterFirst.foodLog || []).filter(function (row) { return row.foodName === 'Avena idempotente'; }).length, 1);

  const conflictIngest = await post('/api/ingest', {
    entries: [{ date: '2026-12-02', meal: 'Pranzo', foodName: 'Altra voce', kcal: 500 }]
  }, ingestToken, ingestHeaders);
  assert.equal(conflictIngest.status, 409);
  assert.equal(conflictIngest.body.code, 'idempotency-conflict');
  const invalidIngest = await post('/api/ingest', ingestPayload, ingestToken, { 'Idempotency-Key': 'x'.repeat(81) });
  assert.equal(invalidIngest.status, 400);
  assert.equal(invalidIngest.body.code, 'idempotency-key-invalid');
  const afterConflict = (await get('/api/state', coach)).body.athletes.find(function (row) { return row.id === athlete.id; }) || {};
  assert.equal((afterConflict.foodLog || []).length, diaryBefore + 1, 'conflitto e chiave non valida non scrivono');

  const bodyKeyPayload = {
    entries: [{ date: '2026-12-02', meal: 'Cena', foodName: 'Avena chiave nel corpo', kcal: 410 }],
    idempotencyKey: 'ing-body-1'
  };
  assert.equal((await post('/api/ingest', bodyKeyPayload, ingestToken)).status, 200);
  assert.equal((await post('/api/ingest', bodyKeyPayload, ingestToken)).status, 200);
  const afterBodyKey = (await get('/api/state', coach)).body.athletes.find(function (row) { return row.id === athlete.id; }) || {};
  assert.equal((afterBodyKey.foodLog || []).filter(function (row) { return row.foodName === 'Avena chiave nel corpo'; }).length, 1,
    'anche la chiave nel corpo non duplica');

  const madeAccess = await post('/api/assistant/access', {
    label: 'Assistente HTTP', consent: true, scopes: ['diary:write', 'diary:read'], expiresInDays: 30
  }, athleteToken);
  assert.equal(madeAccess.status, 200, madeAccess.text.slice(0, 200));
  const accessToken = madeAccess.body.token;
  assert.match(accessToken, /^fc_as_/);

  async function mcp(payload, headers) {
    return call('POST', '/api/mcp', { token: accessToken, json: payload, headers: headers || {} });
  }
  async function mcpTool(name, args, headers) {
    const res = await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} } }, headers);
    assert.equal(res.status, 200, res.text.slice(0, 300));
    assert.ok(res.body && res.body.result, res.text.slice(0, 300));
    return { isError: res.body.result.isError === true, payload: JSON.parse(res.body.result.content[0].text) };
  }
  const mcpAsk = { date: '2026-12-02', meal: 'Colazione', foodName: 'Avena MCP idempotente', kcal: 310, idempotencyKey: 'mcp-http-1' };
  const firstMcp = await mcpTool('request_diary_entry', mcpAsk);
  assert.equal(firstMcp.isError, false);
  const requestId = firstMcp.payload.request.id;
  const replayMcp = await mcpTool('request_diary_entry', mcpAsk);
  assert.equal(replayMcp.isError, false);
  assert.equal(replayMcp.payload.request.id, requestId, 'la stessa chiave restituisce la stessa richiesta');
  const listedOne = await mcpTool('list_requests', {});
  assert.equal(listedOne.payload.requests.length, 1, 'una sola richiesta creata per l’accesso');
  assert.equal(listedOne.payload.requests[0].id, requestId);
  const conflictMcp = await mcpTool('request_diary_entry', Object.assign({}, mcpAsk, { foodName: 'Avena MCP diversa', kcal: 420 }));
  assert.equal(conflictMcp.isError, true);
  assert.equal(conflictMcp.payload.code, 'idempotency-conflict');
  assert.equal((await mcpTool('list_requests', {})).payload.requests.length, 1, 'il conflitto non crea richieste');
  const invalidMcp = await mcpTool('request_diary_entry', Object.assign({}, mcpAsk, { idempotencyKey: 'x'.repeat(81) }));
  assert.equal(invalidMcp.isError, true);
  assert.equal(invalidMcp.payload.code, 'idempotency-key-invalid');

  const headerAsk = { date: '2026-12-02', meal: 'Pranzo', foodName: 'Avena MCP header', kcal: 320 };
  const headerKey = { 'Idempotency-Key': 'mcp-http-header-1' };
  const firstHeaderMcp = await mcpTool('request_diary_entry', headerAsk, headerKey);
  assert.equal(firstHeaderMcp.isError, false);
  const replayHeaderMcp = await mcpTool('request_diary_entry', headerAsk, headerKey);
  assert.equal(replayHeaderMcp.payload.request.id, firstHeaderMcp.payload.request.id, 'la chiave nell’header non duplica');
  assert.equal((await mcpTool('list_requests', {})).payload.requests.length, 2);

  const audit = await get('/api/admin/audit?limit=200', admin);
  assert.equal(audit.status, 200);
  const entries = audit.body.entries || [];
  const ingestRows = entries.filter(function (entry) {
    return entry.action === 'ingest' && entry.meta && entry.meta.idempotency === 'ing-http-1';
  });
  assert.ok(ingestRows.some(function (entry) { return entry.ok === true && entry.meta.outcome === 'ok' && entry.meta.entries === 1; }),
    'il registro annota la chiave e l’esito della scrittura');
  assert.ok(ingestRows.some(function (entry) { return entry.ok === true && entry.meta.outcome === 'replayed'; }),
    'il registro annota il ritentativo');
  assert.ok(ingestRows.some(function (entry) { return entry.ok === false && entry.meta.outcome === 'conflict'; }),
    'il registro annota il conflitto');
  const mcpRows = entries.filter(function (entry) {
    return entry.action === 'assistant.request' && entry.meta && entry.meta.idempotency === 'mcp-http-1';
  });
  assert.ok(mcpRows.some(function (entry) { return entry.ok === true && entry.meta.outcome === 'ok' && entry.meta.request === requestId && entry.meta.kind === 'diary'; }),
    'il registro MCP annota la chiave e l’esito');
  assert.ok(mcpRows.some(function (entry) { return entry.ok === true && entry.meta.outcome === 'replayed'; }));
  assert.ok(mcpRows.some(function (entry) { return entry.ok === false && entry.meta.outcome === 'conflict'; }));
  assert.ok(entries.some(function (entry) {
    return entry.action === 'assistant.request' && entry.meta && entry.meta.idempotency === 'mcp-http-header-1' && entry.meta.outcome === 'replayed';
  }), 'anche la chiave dell’header finisce nel registro');

  const finalState = (await get('/api/state', coach)).body;
  assert.equal(Object.prototype.hasOwnProperty.call(finalState, 'idempotency'), false, 'i record di idempotenza non escono nello stato del browser');
});
