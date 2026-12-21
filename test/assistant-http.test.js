'use strict';

/* HTTP: API/MCP per assistenti e partner.
   La prova che conta:
   - un accesso ha solo gli scope scelti e si revoca;
   - un assistente esterno legge solo i dati dell'atleta dell'accesso;
   - una scrittura chiesta non entra senza la conferma dell'atleta;
   - confermata, entra nel diario, nelle ricette o nel piano e il registro
     dice chi l'ha chiesta;
   - un altro atleta e un altro accesso non vedono né toccano niente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP: accessi per assistenti con scope, conferma e revoca', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-assistant-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' },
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
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(up, 'il server non è partito');

  const post = (url, body, token) => fetch(base + url, {
    method: 'POST',
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: JSON.stringify(body || {})
  });
  const get = (url, token) => fetch(base + url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  const json = async (response) => {
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
  const mcp = async (token, payload) => {
    const response = await fetch(base + '/api/mcp', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      body: JSON.stringify(payload || {})
    });
    return { status: response.status, body: await json(response), retryAfter: response.headers.get('retry-after') || '' };
  };
  const callTool = async (token, name, args) => mcp(token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  });
  const toolList = async (token) => mcp(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
  const toolPayload = (result) => JSON.parse(toolResult(result, 'payload').content[0].text);
  const toolResult = (response, label) => {
    assert.equal(response.status, 200, (label || 'MCP') + ': HTTP ' + response.status + ' — ' + JSON.stringify(response.body || null));
    assert.ok(response.body && response.body.result, (label || 'MCP') + ': risposta senza result — ' + JSON.stringify(response.body || null));
    return response.body.result;
  };
  const login = async (user, pass) => (await json(await post('/api/login', { user: user, pass: pass }))).token;

  const coach = await login('coach', coachPass);
  assert.ok(coach, 'login coach non riuscito');
  const admin = await login('admin', adminPass);
  assert.ok(admin, 'login admin non riuscito');
  assert.equal((await post('/api/admin/settings', { rateLimitMax: 2000 }, admin)).status, 200, 'alza il tetto delle API per la prova');
  const stateBody = await json(await get('/api/state', coach));
  const athlete = stateBody.athletes[0];
  const athlete2 = stateBody.athletes[1];
  assert.ok(athlete && athlete.id && athlete2 && athlete2.id, 'servono due atleti di esempio');
  const user1 = stateBody.auth[athlete.id].user;
  const user2 = stateBody.auth[athlete2.id].user;

  async function athleteLogin(target, user) {
    const invite = await json(await post('/api/invites', { athleteId: target.id }, coach));
    const token = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
    assert.ok(token, 'l’invito non porta il token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/invite/' + encodeURIComponent(token[1]), { password: pass })).status, 200);
    const session = await login(user, pass);
    assert.ok(session, 'login atleta non riuscito');
    return session;
  }
  const athleteSession = await athleteLogin(athlete, user1);
  const athlete2Session = await athleteLogin(athlete2, user2);

  /* Senza sessione: 401. Lo staff non crea accessi per l'atleta: 403. */
  assert.equal((await get('/api/assistant/access')).status, 401, 'senza sessione non si leggono gli accessi');
  assert.equal((await get('/api/assistant/access', coach)).status, 403, 'il coach non crea accessi per l’atleta');

  /* Senza consenso esplicito non nasce un accesso; la scadenza è 30, 90 o 365 giorni. */
  const noConsent = await post('/api/assistant/access', { label: 'Claude', scopes: ['diary:read'] }, athleteSession);
  assert.equal(noConsent.status, 400, 'serve il consenso esplicito');
  const badExpiry = await post('/api/assistant/access', { label: 'Corta', scopes: ['diary:read'], consent: true, expiresInDays: 10 }, athleteSession);
  assert.equal(badExpiry.status, 400, 'una scadenza diversa da 30, 90 o 365 giorni si rifiuta');
  const madeRead = await post('/api/assistant/access', { label: 'Solo diario', scopes: ['diary:read'], consent: true, expiresInDays: 30 }, athleteSession);
  assert.equal(madeRead.status, 200);
  const readAccess = await json(madeRead);
  assert.match(readAccess.token, /^fc_as_/, 'il token ha il formato atteso');
  assert.deepEqual(readAccess.access.scopes, ['diary:read']);
  assert.equal(readAccess.access.expiresInDays, 30);
  assert.ok(readAccess.access.expiresAt > Date.now(), 'l’accesso ha una scadenza futura');
  assert.equal((await post('/api/assistant/access/rotate', { id: readAccess.access.id }, coach)).status, 403, 'solo l’atleta ruota i propri accessi');
  const list1 = await json(await get('/api/assistant/access', athleteSession));
  assert.equal(list1.accesses.length, 1);
  assert.equal(JSON.stringify(list1).includes(readAccess.token), false, 'il token in chiaro non torna con l’elenco');
  assert.equal(list1.accesses[0].tokenHash, undefined);

  /* MCP: senza token o con uno inventato 401. */
  assert.equal((await mcp('', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })).status, 401);
  assert.equal((await mcp('fc_as_' + 'a'.repeat(36), { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })).status, 401);
  const init = await mcp(readAccess.token, {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'prova', version: '1' } }
  });
  assert.equal(init.status, 200);
  assert.equal(init.body.result.protocolVersion, '2025-06-18');
  const initList = await json(await get('/api/assistant/access', athleteSession));
  const initRow = (initList.accesses || []).find((row) => row.id === readAccess.access.id);
  assert.equal(initRow.clientName, 'prova', 'initialize salva il nome del client MCP sull’accesso');
  assert.equal(initRow.clientVersion, '1', 'initialize salva la versione del client MCP sull’accesso');
  const readTools = await toolList(readAccess.token);
  assert.deepEqual(readTools.body.result.tools.map((tool) => tool.name), ['get_diary', 'list_requests'], 'solo gli strumenti dello scope');
  const outOfScope = await callTool(readAccess.token, 'get_plan', {});
  assert.equal(outOfScope.body.error.code, -32003, 'fuori scope risponde con l’errore di scope');
  const readDiary = await callTool(readAccess.token, 'get_diary', {});
  assert.equal(toolResult(readDiary, 'get_diary').isError, undefined);
  const diaryPayload = toolPayload(readDiary);
  assert.equal(diaryPayload.athleteId, athlete.id);
  assert.ok(Array.isArray(diaryPayload.entries));
  const writeOutOfScope = await callTool(readAccess.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 });
  assert.equal(writeOutOfScope.body.error.code, -32003, 'senza scope di scrittura non si chiede');

  /* Un accesso completo: tutte le letture e le richieste di scrittura. */
  const madeFull = await post('/api/assistant/access', {
    label: 'Claude', consent: true, expiresInDays: 90,
    scopes: ['plan:read', 'diary:read', 'recipes:read', 'plan:write', 'diary:write', 'recipes:write']
  }, athleteSession);
  assert.equal(madeFull.status, 200);
  const full = await json(madeFull);
  assert.equal(full.access.expiresInDays, 90);
  assert.equal(full.access.clientName, '', 'un accesso nuovo non ha un client dichiarato');
  assert.equal(full.access.clientVersion, '');
  const fullToken = full.token;
  const fullTools = await toolList(fullToken);
  assert.deepEqual(fullTools.body.result.tools.map((tool) => tool.name).sort(), [
    'get_diary', 'get_plan', 'list_recipes', 'list_requests',
    'request_diary_entry', 'request_plan_change', 'request_recipe'
  ].sort());

  /* Una scrittura chiesta non scrive niente finché l'atleta non conferma. */
  const before = await json(await get('/api/state', athleteSession));
  const athleteBefore = before.athletes.find((row) => row.id === athlete.id) || {};
  const avenaBefore = (athleteBefore.foodLog || []).filter((entry) => entry.foodName === 'Avena prova').length;
  const askedDiary = await callTool(fullToken, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Colazione', foodName: 'Avena prova', grams: 80, kcal: 300, p: 10, c: 50, fat: 5
  });
  const diaryTool = toolResult(askedDiary, 'request_diary_entry');
  assert.equal(diaryTool.isError, undefined, 'la richiesta valida nasce — ' + JSON.stringify(diaryTool.content));
  const diaryRequest = toolPayload(askedDiary);
  assert.equal(diaryRequest.request.status, 'in-attesa');
  const diaryList = await json(await get('/api/assistant/access', athleteSession));
  const diaryPreviewRow = (diaryList.requests || []).find((row) => row.id === diaryRequest.request.id);
  assert.ok(diaryPreviewRow && diaryPreviewRow.preview, 'la richiesta in attesa porta l’anteprima');
  assert.deepEqual(diaryPreviewRow.preview, {
    kind: 'diary', date: '2026-12-02', meal: 'Colazione', foodName: 'Avena prova',
    grams: 80, kcal: 300, p: 10, c: 50, fat: 5
  }, 'l’anteprima del diario porta data, pasto, alimento e macro');
  const diaryNotices = await json(await get('/api/notifications', athleteSession));
  const diaryNotice = (diaryNotices.notifications || []).find((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === diaryRequest.request.id);
  assert.ok(diaryNotice, 'la richiesta crea un avviso in app');
  assert.equal(diaryNotice.to, athlete.id);
  assert.match(diaryNotice.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(diaryNotice.text, /Avena prova/, 'l’avviso porta il riepilogo della voce');
  assert.match(diaryNotice.text, /300 kcal/);
  assert.equal((diaryNotices.notifications || []).filter((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === diaryRequest.request.id).length, 1, 'un solo avviso per la stessa richiesta');
  const afterAsk = await json(await get('/api/state', athleteSession));
  const avenaAfterAsk = ((afterAsk.athletes.find((row) => row.id === athlete.id) || {}).foodLog || [])
    .filter((entry) => entry.foodName === 'Avena prova').length;
  assert.equal(avenaAfterAsk, avenaBefore, 'senza conferma la voce non entra nel diario');
  const listed = toolPayload(await callTool(fullToken, 'list_requests', {}));
  assert.ok(listed.requests.some((row) => row.id === diaryRequest.request.id), 'l’accesso vede la propria richiesta');
  const otherList = toolPayload(await callTool(readAccess.token, 'list_requests', {}));
  assert.equal(otherList.requests.some((row) => row.id === diaryRequest.request.id), false, 'un altro accesso non vede la richiesta');

  /* La conferma dell'atleta applica la voce e la scrive nel registro. */
  const confirmed = await post('/api/assistant/request/confirm', { id: diaryRequest.request.id }, athleteSession);
  assert.equal(confirmed.status, 200);
  const confirmedBody = await json(confirmed);
  assert.equal(confirmedBody.request.status, 'confermata');
  assert.equal(confirmedBody.applied.kind, 'diary');
  const appliedEntry = confirmedBody.applied.entry;
  assert.deepEqual({
    kind: 'diary', date: appliedEntry.date, meal: appliedEntry.meal, foodName: appliedEntry.foodName,
    grams: appliedEntry.grams, kcal: appliedEntry.kcal, p: appliedEntry.p, c: appliedEntry.c, fat: appliedEntry.fat
  }, diaryPreviewRow.preview, 'la conferma applica esattamente l’anteprima del diario');
  const afterDiaryConfirm = await json(await get('/api/assistant/access', athleteSession));
  assert.equal((afterDiaryConfirm.requests || []).some((row) => row.id === diaryRequest.request.id), false, 'la richiesta già decisa sparisce dall’elenco');
  assert.ok((confirmedBody.foodLog || []).some((entry) => entry.foodName === 'Avena prova'), 'la voce è nel diario dell’atleta');
  const afterConfirm = await json(await get('/api/state', athleteSession));
  const avenaAfterConfirm = ((afterConfirm.athletes.find((row) => row.id === athlete.id) || {}).foodLog || [])
    .filter((entry) => entry.foodName === 'Avena prova').length;
  assert.equal(avenaAfterConfirm, avenaBefore + 1, 'la voce entra una volta sola');
  assert.equal((await post('/api/assistant/request/confirm', { id: diaryRequest.request.id }, athleteSession)).status, 409, 'una richiesta già decisa non si applica due volte');
  const audit = await json(await get('/api/admin/audit?limit=200', admin));
  const writeRow = (audit.entries || []).find((entry) => entry.action === 'assistant.write' && entry.user === 'Claude' && entry.target === athlete.id);
  assert.ok(writeRow, 'la scrittura confermata compare nel registro con chi l’ha chiesta');
  assert.equal(writeRow.role, 'assistente');

  /* Ricetta: chiesta, non entra senza conferma, entra private dell'atleta alla conferma. */
  const recipesBefore = await json(await get('/api/recipes', athleteSession));
  assert.equal((recipesBefore.recipes || []).some((r) => r.name === 'Frullato prova'), false);
  const askedRecipe = await callTool(fullToken, 'request_recipe', {
    name: 'Frullato prova', meal: 'Colazione',
    ingredients: [{ name: 'Banana', grams: 100, kcal: 89, p: 1, c: 23, fat: 0 }]
  });
  const recipeTool = toolResult(askedRecipe, 'request_recipe');
  assert.equal(recipeTool.isError, undefined, 'la ricetta chiesta è valida — ' + JSON.stringify(recipeTool.content));
  const recipeRequest = toolPayload(askedRecipe).request;
  assert.equal((await json(await get('/api/recipes', athleteSession))).recipes.some((r) => r.name === 'Frullato prova'), false, 'senza conferma la ricetta non entra');
  const recipeList = await json(await get('/api/assistant/access', athleteSession));
  const recipePreviewRow = (recipeList.requests || []).find((row) => row.id === recipeRequest.id);
  assert.ok(recipePreviewRow && recipePreviewRow.preview, 'la ricetta in attesa porta l’anteprima');
  assert.equal(recipePreviewRow.preview.kind, 'recipe');
  assert.equal(recipePreviewRow.preview.name, 'Frullato prova');
  assert.deepEqual(recipePreviewRow.preview.ingredients.map((ing) => ({ name: ing.name, grams: ing.grams })), [{ name: 'Banana', grams: 100 }], 'l’anteprima della ricetta porta nome e ingredienti');
  const recipeNotices = await json(await get('/api/notifications', athleteSession));
  const recipeNotice = (recipeNotices.notifications || []).find((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === recipeRequest.id);
  assert.ok(recipeNotice, 'la ricetta chiesta crea un avviso in app');
  assert.match(recipeNotice.text, /Claude/);
  assert.match(recipeNotice.text, /Frullato prova/);
  assert.match(recipeNotice.text, /Banana/);
  const confirmRecipe = await post('/api/assistant/request/confirm', { id: recipeRequest.id }, athleteSession);
  assert.equal(confirmRecipe.status, 200);
  const recipeAfter = await json(await get('/api/recipes', athleteSession));
  const myRecipe = (recipeAfter.recipes || []).find((r) => r.name === 'Frullato prova');
  assert.ok(myRecipe, 'la ricetta è tra quelle visibili all’atleta');
  assert.equal(myRecipe.ownerId, athlete.id);
  assert.equal(myRecipe.visibility, 'private');
  assert.deepEqual(myRecipe.ingredients.map((ing) => ({ name: ing.name, grams: ing.grams })), recipePreviewRow.preview.ingredients.map((ing) => ({ name: ing.name, grams: ing.grams })), 'la conferma applica esattamente l’anteprima della ricetta');
  const afterRecipeConfirm = await json(await get('/api/assistant/access', athleteSession));
  assert.equal((afterRecipeConfirm.requests || []).some((row) => row.id === recipeRequest.id), false, 'la ricetta decisa sparisce dall’elenco');

  /* Piano: si legge, si chiede un cambio e si applica solo dopo la conferma. */
  const planBefore = await json(await get('/api/athlete/plan', athleteSession));
  const currentLoad = planBefore.week[0].load;
  const nextLoad = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'].find((load) => load !== currentLoad);
  const askedPlan = await callTool(fullToken, 'request_plan_change', { day: 0, load: nextLoad });
  const planTool = toolResult(askedPlan, 'request_plan_change');
  assert.equal(planTool.isError, undefined, 'il cambio di piano chiesto è valido — ' + JSON.stringify(planTool.content));
  const planRequest = toolPayload(askedPlan).request;
  const planStill = await json(await get('/api/athlete/plan', athleteSession));
  assert.equal(planStill.week[0].load, currentLoad, 'senza conferma il piano non cambia');
  const planList = await json(await get('/api/assistant/access', athleteSession));
  const planPreviewRow = (planList.requests || []).find((row) => row.id === planRequest.id);
  assert.ok(planPreviewRow && planPreviewRow.preview, 'il cambio di piano in attesa porta l’anteprima');
  assert.equal(planPreviewRow.preview.kind, 'plan');
  assert.equal(planPreviewRow.preview.index, 0);
  assert.equal(planPreviewRow.preview.day, 'lunedì');
  assert.equal(planPreviewRow.preview.from, currentLoad, 'l’anteprima dice il carico di prima');
  assert.equal(planPreviewRow.preview.to, nextLoad, 'l’anteprima dice il carico di dopo');
  const planNotices = await json(await get('/api/notifications', athleteSession));
  const planNotice = (planNotices.notifications || []).find((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === planRequest.id);
  assert.ok(planNotice, 'il cambio di piano chiesto crea un avviso in app');
  assert.match(planNotice.text, /Claude/);
  assert.match(planNotice.text, /lunedì/);
  assert.match(planNotice.text, /→/);
  const confirmPlan = await post('/api/assistant/request/confirm', { id: planRequest.id }, athleteSession);
  assert.equal(confirmPlan.status, 200);
  const planAfter = await json(await get('/api/athlete/plan', athleteSession));
  assert.equal(planAfter.week[0].load, planPreviewRow.preview.to, 'alla conferma il carico del piano è quello dell’anteprima');
  const afterPlanConfirm = await json(await get('/api/assistant/access', athleteSession));
  assert.equal((afterPlanConfirm.requests || []).some((row) => row.id === planRequest.id), false, 'il cambio deciso sparisce dall’elenco');

  /* Rifiuto: la voce non entra. */
  const askedReject = await callTool(fullToken, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Pranzo', foodName: 'Voce rifiutata', kcal: 400
  });
  const rejectRequest = toolPayload(askedReject).request;
  const rejectList = await json(await get('/api/assistant/access', athleteSession));
  const rejectPreviewRow = (rejectList.requests || []).find((row) => row.id === rejectRequest.id);
  assert.ok(rejectPreviewRow && rejectPreviewRow.preview && rejectPreviewRow.preview.foodName === 'Voce rifiutata', 'la richiesta da rifiutare porta l’anteprima');
  const rejected = await post('/api/assistant/request/reject', { id: rejectRequest.id }, athleteSession);
  assert.equal(rejected.status, 200);
  assert.equal((await json(rejected)).request.status, 'rifiutata');
  const afterRejectList = await json(await get('/api/assistant/access', athleteSession));
  assert.equal((afterRejectList.requests || []).some((row) => row.id === rejectRequest.id), false, 'la richiesta rifiutata sparisce dall’elenco');
  const afterReject = await json(await get('/api/state', athleteSession));
  assert.equal(((afterReject.athletes.find((row) => row.id === athlete.id) || {}).foodLog || []).some((entry) => entry.foodName === 'Voce rifiutata'), false, 'la voce rifiutata non entra nel diario');

  /* Isolamento: l'assistente dell'atleta 1 non vede il diario né le ricette private dell'atleta 2. */
  const token2 = await json(await post('/api/ingest-token', {}, athlete2Session));
  assert.equal((await post('/api/ingest', { entries: [{ date: '2026-12-03', meal: 'Pranzo', foodName: 'Segreto di Bruno', kcal: 500 }] }, token2.token)).status, 200);
  const diaryOtherDate = toolPayload(await callTool(fullToken, 'get_diary', { date: '2026-12-03' }));
  assert.equal(diaryOtherDate.entries.some((entry) => entry.foodName === 'Segreto di Bruno'), false, 'l’assistente non vede il diario di un altro atleta');
  const privateOther = await post('/api/recipes', { name: 'Ricetta privata di Bruno', meal: 'Pranzo', ingredients: [{ name: 'Banana', grams: 100, kcal: 89, p: 1, c: 23, fat: 0 }] }, athlete2Session);
  assert.equal(privateOther.status, 200);
  const listedRecipes = toolPayload(await callTool(fullToken, 'list_recipes', {}));
  assert.equal(listedRecipes.recipes.some((recipe) => recipe.name === 'Ricetta privata di Bruno'), false, 'l’assistente non vede le ricette private di un altro atleta');

  /* Revoca: il token smette di valere, le richieste in attesa si chiudono, niente entra. */
  const madeRevoke = await post('/api/assistant/access', { label: 'Da revocare', consent: true, scopes: ['diary:read', 'diary:write'] }, athleteSession);
  assert.equal(madeRevoke.status, 200);
  const revokeAccess = await json(madeRevoke);
  const pendingRevoke = toolPayload(await callTool(revokeAccess.token, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Cena', foodName: 'Voce revocata', kcal: 450
  })).request;
  const revoked = await post('/api/assistant/access/revoke', { id: revokeAccess.access.id }, athleteSession);
  assert.equal(revoked.status, 200);
  assert.equal((await json(revoked)).withdrawn, 1);
  assert.equal((await callTool(revokeAccess.token, 'list_requests', {})).status, 401, 'il token revocato non vale più');
  const beforeRevokedNotices = (await json(await get('/api/notifications', athleteSession))).notifications.filter((row) => row.kind === 'assistant').length;
  assert.equal((await callTool(revokeAccess.token, 'request_diary_entry', { foodName: 'Nuova revocata', kcal: 100 })).status, 401);
  const afterRevokedNotices = (await json(await get('/api/notifications', athleteSession))).notifications.filter((row) => row.kind === 'assistant').length;
  assert.equal(afterRevokedNotices, beforeRevokedNotices, 'un accesso revocato non manda nuovi avvisi');
  const confirmRevoked = await post('/api/assistant/request/confirm', { id: pendingRevoke.id }, athleteSession);
  assert.equal(confirmRevoked.status, 409, 'la richiesta di un accesso revocato non si applica');
  const afterRevoke = await json(await get('/api/state', athleteSession));
  assert.equal(((afterRevoke.athletes.find((row) => row.id === athlete.id) || {}).foodLog || []).some((entry) => entry.foodName === 'Voce revocata'), false, 'la voce dell’accesso revocato non entra');

  /* Rotazione: token nuovo con gli stessi scope, il vecchio non vale più e le sue richieste si chiudono. */
  const madeRotate = await post('/api/assistant/access', { label: 'Da ruotare', consent: true, scopes: ['diary:read', 'diary:write'], expiresInDays: 90 }, athleteSession);
  assert.equal(madeRotate.status, 200);
  const rotateAccess = await json(madeRotate);
  const pendingRotate = toolPayload(await callTool(rotateAccess.token, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Cena', foodName: 'Voce ruotata', kcal: 450
  })).request;
  const rotateInit = await mcp(rotateAccess.token, {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Client da ruotare', version: '2.0' } }
  });
  assert.equal(rotateInit.status, 200, 'initialize prima della rotazione');
  const rotatedResponse = await post('/api/assistant/access/rotate', { id: rotateAccess.access.id }, athleteSession);
  assert.equal(rotatedResponse.status, 200);
  const rotated = await json(rotatedResponse);
  assert.match(rotated.token, /^fc_as_/);
  assert.notEqual(rotated.token, rotateAccess.token, 'la rotazione dà un token nuovo');
  assert.deepEqual(rotated.access.scopes, ['diary:read', 'diary:write'], 'stessi scope');
  assert.equal(rotated.access.expiresInDays, 90, 'stessa durata');
  assert.ok(rotated.access.expiresAt > rotateAccess.access.expiresAt, 'la scadenza si rinnova');
  assert.equal(rotated.access.clientName, '', 'il nuovo accesso nasce senza client dichiarato');
  assert.equal(rotated.access.clientVersion, '');
  assert.equal(rotated.revoked.id, rotateAccess.access.id);
  assert.equal(rotated.revoked.clientName, 'Client da ruotare', 'il client vecchio resta con l’accesso revocato');
  assert.equal(rotated.withdrawn, 1, 'le richieste del vecchio accesso si chiudono');
  assert.equal((await callTool(rotateAccess.token, 'list_requests', {})).status, 401, 'il vecchio token non vale più');
  const newList = toolPayload(await callTool(rotated.token, 'list_requests', {}));
  assert.ok(Array.isArray(newList.requests), 'il nuovo token vale');
  const afterRotate = await json(await get('/api/assistant/access', athleteSession));
  assert.equal((afterRotate.accesses || []).some((row) => row.id === rotateAccess.access.id), false, 'il vecchio accesso esce dall’elenco');
  assert.ok((afterRotate.accesses || []).some((row) => row.id === rotated.access.id), 'il nuovo accesso è nell’elenco');
  assert.equal(JSON.stringify(afterRotate).includes(rotated.token), false, 'il nuovo token non torna con l’elenco');
  const confirmRotated = await post('/api/assistant/request/confirm', { id: pendingRotate.id }, athleteSession);
  assert.equal(confirmRotated.status, 409, 'la richiesta del vecchio accesso non si applica');

  /* Sospensione: il token sospeso risponde 401 con l’avviso, le richieste in
     attesa restano da confermare e Riattiva lo fa tornare valido. */
  const madePause = await post('/api/assistant/access', { label: 'Da sospendere', consent: true, scopes: ['diary:read', 'diary:write'], expiresInDays: 30, dailyLimit: 100 }, athleteSession);
  assert.equal(madePause.status, 200);
  const pauseAccess = await json(madePause);
  const pauseRequest = toolPayload(await callTool(pauseAccess.token, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Spuntino', foodName: 'Voce in pausa', kcal: 150
  })).request;
  assert.equal((await mcp(pauseAccess.token, { jsonrpc: '2.0', id: 1, method: 'ping' })).status, 200, 'prima della pausa il token vale');
  const beforePauseRow = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === pauseAccess.access.id);
  const pausedRes = await post('/api/assistant/access/pause', { id: pauseAccess.access.id }, athleteSession);
  assert.equal(pausedRes.status, 200, 'la sospensione riesce');
  const pausedBody = await json(pausedRes);
  assert.equal(pausedBody.changed, true);
  assert.ok(pausedBody.access.pausedAt > 0, 'l’accesso sospeso porta la data della pausa');
  assert.equal(pausedBody.access.scopes.length, 2, 'la sospensione tiene gli scope');
  assert.equal(pausedBody.access.expiresAt, pauseAccess.access.expiresAt, 'la sospensione tiene la scadenza');
  assert.equal(pausedBody.access.dailyLimit, 100, 'la sospensione tiene il tetto');
  assert.ok((pausedBody.accesses || []).some((row) => row.id === pauseAccess.access.id && row.pausedAt > 0), 'l’accesso sospeso resta nell’elenco');
  assert.ok((pausedBody.requests || []).some((row) => row.id === pauseRequest.id), 'la richiesta in attesa resta da confermare');
  const pausedList = await json(await get('/api/assistant/access', athleteSession));
  assert.ok((pausedList.requests || []).some((row) => row.id === pauseRequest.id && row.preview), 'il riquadro mostra ancora la richiesta in attesa');
  const pausedPing = await mcp(pauseAccess.token, { jsonrpc: '2.0', id: 2, method: 'ping' });
  assert.equal(pausedPing.status, 401, 'il token sospeso risponde 401');
  assert.match(pausedPing.body.error, /sospeso/, 'il 401 dice che l’accesso è sospeso');
  const afterPausedPing = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === pauseAccess.access.id);
  assert.equal(afterPausedPing.lastUsedAt, beforePauseRow.lastUsedAt, 'il token sospeso non tocca l’ultimo uso');
  const confirmSuspended = await post('/api/assistant/request/confirm', { id: pauseRequest.id }, athleteSession);
  assert.equal(confirmSuspended.status, 200, 'la richiesta in attesa si conferma anche con l’accesso sospeso');
  assert.equal((await json(confirmSuspended)).applied.kind, 'diary');
  assert.equal((await post('/api/assistant/access/pause', { id: pauseAccess.access.id }, athlete2Session)).status, 404, 'un altro atleta non sospende l’accesso');
  const resumedRes = await post('/api/assistant/access/resume', { id: pauseAccess.access.id }, athleteSession);
  assert.equal(resumedRes.status, 200, 'la riattivazione riesce');
  const resumedBody = await json(resumedRes);
  assert.equal(resumedBody.changed, true);
  assert.equal(resumedBody.access.pausedAt, 0, 'la riattivazione toglie la pausa');
  assert.deepEqual(resumedBody.access.scopes, ['diary:read', 'diary:write'], 'stessi scope dopo la riattivazione');
  assert.equal(resumedBody.access.expiresAt, pauseAccess.access.expiresAt, 'stessa scadenza dopo la riattivazione');
  assert.equal(resumedBody.access.dailyLimit, 100, 'stesso tetto dopo la riattivazione');
  assert.equal((await mcp(pauseAccess.token, { jsonrpc: '2.0', id: 3, method: 'ping' })).status, 200, 'riattivato il token vale di nuovo');
  const pauseAudit = await json(await get('/api/admin/audit?limit=200', admin));
  assert.ok((pauseAudit.entries || []).some((entry) => entry.action === 'assistant.access-pause' && entry.user === athlete.id && entry.meta && entry.meta.access === pauseAccess.access.id), 'la sospensione entra nel registro');
  assert.ok((pauseAudit.entries || []).some((entry) => entry.action === 'assistant.access-resume' && entry.user === athlete.id && entry.meta && entry.meta.access === pauseAccess.access.id), 'la riattivazione entra nel registro');

  /* Revoca e rotazione funzionano anche su un accesso sospeso. */
  const madeRevokePaused = await post('/api/assistant/access', { label: 'Sospeso da revocare', consent: true, scopes: ['diary:read'], expiresInDays: 30 }, athleteSession);
  const revokePaused = await json(madeRevokePaused);
  assert.equal((await post('/api/assistant/access/pause', { id: revokePaused.access.id }, athleteSession)).status, 200);
  const revokedPaused = await post('/api/assistant/access/revoke', { id: revokePaused.access.id }, athleteSession);
  assert.equal(revokedPaused.status, 200, 'si revoca un accesso sospeso');
  assert.equal((await mcp(revokePaused.token, { jsonrpc: '2.0', id: 4, method: 'ping' })).status, 401, 'revocato, il token non vale più');

  const madeRotatePaused = await post('/api/assistant/access', { label: 'Sospeso da ruotare', consent: true, scopes: ['diary:read'], expiresInDays: 30 }, athleteSession);
  const rotatePaused = await json(madeRotatePaused);
  assert.equal((await post('/api/assistant/access/pause', { id: rotatePaused.access.id }, athleteSession)).status, 200);
  const rotatedPaused = await post('/api/assistant/access/rotate', { id: rotatePaused.access.id }, athleteSession);
  assert.equal(rotatedPaused.status, 200, 'si ruota un accesso sospeso');
  const rotatedPausedBody = await json(rotatedPaused);
  assert.equal(rotatedPausedBody.access.pausedAt, 0, 'il nuovo accesso nasce non sospeso');
  assert.ok(rotatedPausedBody.revoked.pausedAt > 0, 'il vecchio accesso resta sospeso');
  assert.equal((await mcp(rotatedPausedBody.token, { jsonrpc: '2.0', id: 5, method: 'ping' })).status, 200, 'il nuovo token vale');
  assert.equal((await mcp(rotatePaused.token, { jsonrpc: '2.0', id: 6, method: 'ping' })).status, 401, 'il vecchio token sospeso non vale più');

  /* Tetti per accesso: chiamate MCP al minuto e richieste di scrittura in attesa. */
  const madeRate = await post('/api/assistant/access', { label: 'Tetto chiamate', consent: true, scopes: ['diary:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeRate.status, 200);
  const rateAccess = await json(madeRate);
  assert.equal(rateAccess.access.rateLimit, 30, 'ogni accesso mostra il tetto di chiamate al minuto');
  assert.equal(rateAccess.access.rateRemaining, 30, 'all’inizio restano tutte le chiamate');
  assert.equal(rateAccess.access.dailyLimit, 500, 'ogni accesso mostra il tetto giornaliero');
  assert.equal(rateAccess.access.dailyRemaining, 500, 'all’inizio restano tutte le chiamate del giorno');
  assert.equal(rateAccess.access.pendingLimit, 20, 'ogni accesso mostra il tetto di richieste in attesa');
  assert.equal(rateAccess.access.pendingRemaining, 20);
  const limitsList = await json(await get('/api/assistant/access', athleteSession));
  assert.equal(limitsList.limits.callsPerMinute, 30);
  assert.equal(limitsList.limits.callsPerDay, 500);
  assert.equal(limitsList.limits.pendingPerAccess, 20);

  /* Il tetto giornaliero si sceglie fra 100, 500 e 2000; un valore diverso si rifiuta. */
  const madeDaily = await post('/api/assistant/access', { label: 'Tetto scelto', consent: true, scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 100 }, athleteSession);
  assert.equal(madeDaily.status, 200);
  const dailyAccess = await json(madeDaily);
  assert.equal(dailyAccess.access.dailyLimit, 100, 'si sceglie il tetto giornaliero fra 100, 500 e 2000');
  assert.equal(dailyAccess.access.dailyUsed, 0);
  assert.equal(dailyAccess.access.dailyRemaining, 100);
  const badDaily = await post('/api/assistant/access', { label: 'Tetto strano', consent: true, scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 10 }, athleteSession);
  assert.equal(badDaily.status, 400, 'un tetto giornaliero diverso da 100, 500 o 2000 si rifiuta');
  const dailyList = await json(await get('/api/assistant/access', athleteSession));
  const dailyRow = (dailyList.accesses || []).find((row) => row.id === dailyAccess.access.id);
  assert.equal(dailyRow.dailyLimit, 100, 'il riquadro mostra il tetto giornaliero scelto');
  assert.equal(dailyRow.dailyRemaining, 100, 'il riquadro mostra quanto resta del tetto scelto');

  /* Il tetto delle richieste in attesa si sceglie fra 10, 20 e 50; un valore diverso si rifiuta. */
  const madePendingCap = await post('/api/assistant/access', { label: 'Tetto attesa scelto', consent: true, scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 10 }, athleteSession);
  assert.equal(madePendingCap.status, 200);
  const pendingCapAccess = await json(madePendingCap);
  assert.equal(pendingCapAccess.access.pendingLimit, 10, 'si sceglie il tetto delle richieste in attesa fra 10, 20 e 50');
  assert.equal(pendingCapAccess.access.pendingRemaining, 10);
  const badPending = await post('/api/assistant/access', { label: 'Attesa strana', consent: true, scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 30 }, athleteSession);
  assert.equal(badPending.status, 400, 'un tetto delle richieste in attesa diverso da 10, 20 o 50 si rifiuta');
  const pendingCapList = await json(await get('/api/assistant/access', athleteSession));
  const pendingCapRow = (pendingCapList.accesses || []).find((row) => row.id === pendingCapAccess.access.id);
  assert.equal(pendingCapRow.pendingLimit, 10, 'il riquadro mostra il tetto delle richieste in attesa scelto');
  assert.equal(pendingCapRow.pendingRemaining, 10, 'il riquadro mostra quanto resta del tetto scelto');
  for (let i = 0; i < 30; i += 1) {
    const ping = await mcp(rateAccess.token, { jsonrpc: '2.0', id: i + 1, method: 'ping' });
    assert.equal(ping.status, 200, 'ping ' + (i + 1) + ' entro il tetto');
  }
  const beforeOverRate = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === rateAccess.access.id);
  assert.equal(beforeOverRate.rateUsed, 30);
  assert.equal(beforeOverRate.rateRemaining, 0);
  assert.equal(beforeOverRate.dailyUsed, 30);
  assert.equal(beforeOverRate.dailyRemaining, 470);
  const overRate = await mcp(rateAccess.token, { jsonrpc: '2.0', id: 99, method: 'ping' });
  assert.equal(overRate.status, 429, 'oltre il tetto delle chiamate risponde 429');
  assert.ok(Number(overRate.retryAfter) >= 1, 'il 429 porta Retry-After');
  assert.equal(overRate.body.error.code, -32029);
  const afterOverRate = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === rateAccess.access.id);
  assert.equal(afterOverRate.rateUsed, 30, 'la chiamata respinta non consuma il tetto');
  assert.equal(afterOverRate.rateRemaining, 0);
  assert.equal(afterOverRate.dailyUsed, 30, 'la chiamata respinta non consuma il tetto giornaliero');
  assert.equal(afterOverRate.dailyRemaining, 470);
  assert.equal(afterOverRate.lastUsedAt, beforeOverRate.lastUsedAt, 'la chiamata respinta non tocca l’archivio');

  const madePending = await post('/api/assistant/access', { label: 'Tetto attesa', consent: true, scopes: ['diary:write'], expiresInDays: 30 }, athleteSession);
  assert.equal(madePending.status, 200);
  const pendingAccess = await json(madePending);
  for (let i = 0; i < pendingAccess.access.pendingLimit; i += 1) {
    const asked = await callTool(pendingAccess.token, 'request_diary_entry', {
      date: '2026-12-02', meal: 'Spuntino', foodName: 'Tetto ' + i, kcal: 100
    });
    assert.equal(toolResult(asked, 'request_diary_entry ' + i).isError, undefined, 'richiesta ' + (i + 1) + ' entro il tetto');
  }
  const beforeOverPending = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === pendingAccess.access.id);
  assert.equal(beforeOverPending.pendingCount, 20);
  assert.equal(beforeOverPending.pendingRemaining, 0);
  assert.equal(beforeOverPending.rateUsed, 20);
  assert.equal(beforeOverPending.rateRemaining, 10);
  assert.equal(beforeOverPending.dailyUsed, 20);
  assert.equal(beforeOverPending.dailyRemaining, 480);
  const overPending = await callTool(pendingAccess.token, 'request_diary_entry', {
    date: '2026-12-02', meal: 'Spuntino', foodName: 'Oltre il tetto', kcal: 100
  });
  assert.equal(overPending.status, 429, 'oltre il tetto delle richieste in attesa risponde 429');
  assert.ok(Number(overPending.retryAfter) >= 1, 'il 429 delle richieste porta Retry-After');
  assert.equal(overPending.body.error.code, -32029);
  const afterOverPending = (await json(await get('/api/assistant/access', athleteSession))).accesses.find((row) => row.id === pendingAccess.access.id);
  assert.equal(afterOverPending.pendingCount, 20, 'la richiesta respinta non consuma il tetto delle richieste in attesa');
  assert.equal(afterOverPending.pendingRemaining, 0);
  assert.equal(afterOverPending.rateUsed, 20, 'la richiesta respinta non consuma il tetto delle chiamate');
  assert.equal(afterOverPending.rateRemaining, 10);
  assert.equal(afterOverPending.dailyUsed, 20, 'la richiesta respinta non consuma il tetto giornaliero');
  assert.equal(afterOverPending.dailyRemaining, 480);
  assert.equal(afterOverPending.lastUsedAt, beforeOverPending.lastUsedAt, 'la richiesta respinta non tocca l’archivio');
  const pendingAfterReject = (await json(await get('/api/assistant/access', athleteSession))).requests.filter((row) => row.accessId === pendingAccess.access.id);
  assert.equal(pendingAfterReject.length, 20, 'la richiesta respinta non entra nell’elenco');
  assert.equal(pendingAfterReject.some((row) => row.payload && row.payload.foodName === 'Oltre il tetto'), false);

  /* Piano gara: l’assistente legge solo il piano approvato del proprio atleta
     e ne chiede un cambio; senza conferma il piano gara non cambia. */
  const raceDate = '2099-05-10';
  const raceCreate = await post('/api/product/race', {
    athleteId: athlete.id, title: 'Gara prova', date: raceDate, start: '08:00',
    rows: [
      { minute: 20, product: 'Gel prova', carbs: 25, fluid: 250, place: 'tasca' },
      { minute: 50, product: 'Barra prova', carbs: 30, fluid: 300, place: 'telaietto' }
    ],
    before: 'Colazione abituale tre ore prima', note: 'Prova in allenamento',
    status: 'approved'
  }, coach);
  assert.equal(raceCreate.status, 200, 'piano gara approvato: ' + JSON.stringify(raceCreate.body).slice(0, 200));
  const raceCreateBody = await json(raceCreate);
  const racePlan = (raceCreateBody.raceStrategies || []).find((row) => row && row.title === 'Gara prova' && row.date === raceDate);
  assert.ok(racePlan && racePlan.status === 'approved' && racePlan.id, 'il piano gara approvato non è stato salvato');
  const otherRaceCreate = await post('/api/product/race', {
    athleteId: athlete2.id, title: 'Gara di Bruno', date: '2099-06-01', start: '09:00',
    rows: [{ minute: 15, product: 'Gel di Bruno', carbs: 20, fluid: 200 }],
    status: 'approved'
  }, coach);
  assert.equal(otherRaceCreate.status, 200, 'piano gara dell’altro atleta: ' + JSON.stringify(otherRaceCreate.body).slice(0, 200));
  const otherRaceBody = await json(otherRaceCreate);
  const otherRacePlan = (otherRaceBody.raceStrategies || []).find((row) => row && row.title === 'Gara di Bruno');
  assert.ok(otherRacePlan && otherRacePlan.id, 'il piano gara dell’altro atleta non è stato salvato');

  const raceCatalog = await json(await get('/api/assistant/access', athleteSession));
  assert.ok((raceCatalog.scopes || []).some((row) => row.key === 'race:read'), 'lo scope race:read manca dal catalogo');
  assert.ok((raceCatalog.scopes || []).some((row) => row.key === 'race:write'), 'lo scope race:write manca dal catalogo');

  const madeRaceRead = await post('/api/assistant/access', { label: 'Gara lettura', consent: true, scopes: ['race:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeRaceRead.status, 200);
  const raceRead = await json(madeRaceRead);
  assert.deepEqual(raceRead.access.scopes, ['race:read']);
  const raceReadTools = await toolList(raceRead.token);
  assert.deepEqual(raceReadTools.body.result.tools.map((tool) => tool.name), ['get_race_plan', 'list_requests'], 'solo gli strumenti dello scope race:read');
  const readRace = await callTool(raceRead.token, 'get_race_plan', {});
  const readRaceResult = toolResult(readRace, 'get_race_plan');
  assert.equal(readRaceResult.isError, undefined, 'la lettura del piano gara è valida — ' + JSON.stringify(readRaceResult.content));
  const readRacePayload = toolPayload(readRace);
  assert.equal(readRacePayload.athleteId, athlete.id);
  assert.equal(readRacePayload.plan.id, racePlan.id);
  assert.equal(readRacePayload.plan.title, 'Gara prova');
  assert.equal(readRacePayload.plan.date, raceDate);
  assert.equal(readRacePayload.plan.start, '08:00');
  assert.equal(readRacePayload.plan.status, 'approved');
  assert.deepEqual(readRacePayload.plan.rows.map((row) => ({ minute: row.minute, product: row.product, carbs: row.carbs, fluid: row.fluid, place: row.place })), [
    { minute: 20, product: 'Gel prova', carbs: 25, fluid: 250, place: 'tasca' },
    { minute: 50, product: 'Barra prova', carbs: 30, fluid: 300, place: 'telaietto' }
  ], 'la lettura porta i rifornimenti approvati');
  const readByDate = toolPayload(await callTool(raceRead.token, 'get_race_plan', { date: raceDate }));
  assert.equal(readByDate.plan.id, racePlan.id, 'la data sceglie il piano gara approvato');
  const otherAthleteRace = await callTool(raceRead.token, 'get_race_plan', { id: otherRacePlan.id });
  const otherAthleteTool = toolResult(otherAthleteRace, 'get_race_plan altro atleta');
  assert.equal(otherAthleteTool.isError, true, 'un altro atleta resta fuori');
  assert.ok(JSON.parse(otherAthleteTool.content[0].text).error, 'la lettura del piano di un altro atleta dice che non c’è');
  const raceReadOutOfScope = await callTool(raceRead.token, 'request_race_change', { note: 'Non mia' });
  assert.equal(raceReadOutOfScope.body.error.code, -32003, 'senza race:write non si chiede');
  const readOnlyPlan = toolPayload(await callTool(raceRead.token, 'get_race_plan', {}));
  assert.equal(readOnlyPlan.plan.title, 'Gara prova', 'senza race:write il piano gara resta');

  const madeRaceWrite = await post('/api/assistant/access', { label: 'Gara scrittura', consent: true, scopes: ['race:read', 'race:write'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeRaceWrite.status, 200);
  const raceWrite = await json(madeRaceWrite);
  const raceWriteTools = await toolList(raceWrite.token);
  assert.deepEqual(raceWriteTools.body.result.tools.map((tool) => tool.name), ['get_race_plan', 'request_race_change', 'list_requests'], 'con race:write ci sono lettura e richiesta');
  const raceBefore = await json(await get('/api/product', athleteSession));
  const raceBeforeRow = (raceBefore.raceStrategies || []).find((row) => row.id === racePlan.id);
  const nextRows = [
    { minute: 15, product: 'Gel prova', carbs: 25, fluid: 250, place: 'tasca' },
    { minute: 45, product: 'Barra prova', carbs: 30, fluid: 300, place: 'telaietto' },
    { minute: 75, product: 'Gel finale', carbs: 25, fluid: 250, place: 'tasca' }
  ];
  const askedRace = await callTool(raceWrite.token, 'request_race_change', {
    id: racePlan.id, start: '08:30', rows: nextRows, before: 'Colazione due ore prima', nutritionNote: 'Prova in gara'
  });
  const askedRaceResult = toolResult(askedRace, 'request_race_change');
  assert.equal(askedRaceResult.isError, undefined, 'la richiesta di cambio gara è valida — ' + JSON.stringify(askedRaceResult.content));
  const raceRequest = toolPayload(askedRace).request;
  assert.equal(raceRequest.kind, 'race');
  assert.equal(raceRequest.status, 'in-attesa');
  const raceStill = await json(await get('/api/product', athleteSession));
  assert.deepEqual((raceStill.raceStrategies || []).find((row) => row.id === racePlan.id), raceBeforeRow, 'senza conferma il piano gara non cambia');

  const raceList = await json(await get('/api/assistant/access', athleteSession));
  const racePreviewRow = (raceList.requests || []).find((row) => row.id === raceRequest.id);
  assert.ok(racePreviewRow && racePreviewRow.preview, 'la richiesta di piano gara porta l’anteprima');
  assert.equal(racePreviewRow.preview.kind, 'race');
  assert.equal(racePreviewRow.preview.raceId, racePlan.id);
  assert.equal(racePreviewRow.preview.title, 'Gara prova');
  assert.equal(racePreviewRow.preview.date, raceDate);
  assert.equal(racePreviewRow.preview.start, '08:30');
  assert.equal(racePreviewRow.preview.rows.length, 3);
  const raceChanges = racePreviewRow.preview.changes || [];
  assert.ok(raceChanges.some((c) => c.field === 'start' && c.from === '08:00' && c.to === '08:30'), 'l’anteprima dice la partenza prima → dopo');
  assert.ok(raceChanges.some((c) => c.field === 'rows'), 'l’anteprima dice i rifornimenti cambiati');
  assert.ok(raceChanges.some((c) => c.field === 'before' && c.from === 'Colazione abituale tre ore prima' && c.to === 'Colazione due ore prima'), 'l’anteprima dice il prima della partenza');
  assert.ok(raceChanges.some((c) => c.field === 'nutritionNote' && c.to === 'Prova in gara'), 'l’anteprima dice la nota nutrizionale');
  const raceNotices = await json(await get('/api/notifications', athleteSession));
  const raceNotice = (raceNotices.notifications || []).find((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === raceRequest.id);
  assert.ok(raceNotice, 'la richiesta di piano gara crea un avviso in app');
  assert.equal(raceNotice.to, athlete.id);
  assert.match(raceNotice.text, /Gara scrittura/);
  assert.match(raceNotice.text, /piano gara/);
  assert.match(raceNotice.text, /Gara prova/);
  assert.match(raceNotice.text, /Partenza: 08:00 → 08:30/);

  const confirmRace = await post('/api/assistant/request/confirm', { id: raceRequest.id }, athleteSession);
  assert.equal(confirmRace.status, 200, 'conferma piano gara: ' + JSON.stringify(confirmRace.body).slice(0, 200));
  const confirmedRace = await json(confirmRace);
  assert.equal(confirmedRace.request.status, 'confermata');
  assert.equal(confirmedRace.applied.kind, 'race');
  assert.equal(confirmedRace.applied.version, racePlan.version + 1);
  const raceAfterConfirm = (confirmedRace.raceStrategies || []).find((row) => row.id === racePlan.id);
  assert.ok(raceAfterConfirm, 'la conferma riporta i piani gara aggiornati');
  assert.equal(raceAfterConfirm.title, 'Gara prova', 'il titolo non cambiato resta');
  assert.equal(raceAfterConfirm.date, raceDate);
  assert.equal(raceAfterConfirm.start, '08:30', 'la conferma applica la partenza dell’anteprima');
  assert.equal(raceAfterConfirm.before, 'Colazione due ore prima');
  assert.equal(raceAfterConfirm.nutritionNote, 'Prova in gara');
  assert.equal(raceAfterConfirm.note, 'Prova in allenamento', 'la nota concordata non toccata resta');
  assert.deepEqual(raceAfterConfirm.rows.map((row) => ({ minute: row.minute, product: row.product, carbs: row.carbs, fluid: row.fluid, place: row.place })), racePreviewRow.preview.rows, 'la conferma applica esattamente i rifornimenti dell’anteprima');
  assert.equal(raceAfterConfirm.status, 'approved', 'il piano resta approvato');
  assert.equal(raceAfterConfirm.version, racePlan.version + 1, 'la versione sale di uno');
  assert.equal(raceAfterConfirm.approvedBy, racePlan.approvedBy, 'l’approvazione resta del coach');
  assert.equal(raceAfterConfirm.author, 'assistente');
  assert.equal((raceAfterConfirm.history || []).length, 1, 'lo storico conserva la versione precedente');
  assert.equal(raceAfterConfirm.history[0].version, racePlan.version);
  assert.equal(raceAfterConfirm.history[0].start, '08:00', 'lo storico conserva il piano di prima');
  const raceAfterServer = await json(await get('/api/product', athleteSession));
  assert.equal((raceAfterServer.raceStrategies || []).find((row) => row.id === racePlan.id).start, '08:30', 'il piano gara è salvato nel profilo');
  const raceOtherAfter = await json(await get('/api/product?athleteId=' + encodeURIComponent(athlete2.id), coach));
  const raceOtherRow = (raceOtherAfter.raceStrategies || []).find((row) => row.id === otherRacePlan.id);
  assert.equal(raceOtherRow.title, 'Gara di Bruno', 'il piano dell’altro atleta non cambia');
  assert.equal(raceOtherRow.version, otherRacePlan.version);
  assert.equal(raceOtherRow.start, '09:00');
  const raceAudit = await json(await get('/api/admin/audit?limit=200', admin));
  const raceWriteRow = (raceAudit.entries || []).find((entry) => entry.action === 'assistant.write' && entry.user === 'Gara scrittura' && entry.target === athlete.id && entry.meta && entry.meta.kind === 'race');
  assert.ok(raceWriteRow, 'la scrittura del piano gara compare nel registro con chi l’ha chiesta');
  assert.equal(raceWriteRow.role, 'assistente');
  assert.equal((await post('/api/assistant/request/confirm', { id: raceRequest.id }, athleteSession)).status, 409, 'una richiesta già decisa non si applica due volte');

  /* Rifiuto: il piano gara resta com’era. */
  const rejectRaceAsk = await callTool(raceWrite.token, 'request_race_change', { id: racePlan.id, note: 'Nota rifiutata' });
  const rejectRaceRequest = toolPayload(rejectRaceAsk).request;
  const beforeRejectRace = await json(await get('/api/product', athleteSession));
  const beforeRejectRow = (beforeRejectRace.raceStrategies || []).find((row) => row.id === racePlan.id);
  const rejectedRace = await post('/api/assistant/request/reject', { id: rejectRaceRequest.id }, athleteSession);
  assert.equal(rejectedRace.status, 200);
  assert.equal((await json(rejectedRace)).request.status, 'rifiutata');
  const afterRejectRace = await json(await get('/api/product', athleteSession));
  assert.deepEqual((afterRejectRace.raceStrategies || []).find((row) => row.id === racePlan.id), beforeRejectRow, 'il rifiuto non tocca il piano gara');
  assert.equal((await json(await get('/api/assistant/access', athleteSession))).requests.some((row) => row.id === rejectRaceRequest.id), false, 'la richiesta rifiutata sparisce dall’elenco');

  /* Un altro atleta non vede né conferma la richiesta di questo atleta. */
  const crossAsk = await callTool(raceWrite.token, 'request_race_change', { id: racePlan.id, note: 'Da confermare da Bruno' });
  const crossRequest = toolPayload(crossAsk).request;
  assert.equal((await post('/api/assistant/request/confirm', { id: crossRequest.id }, athlete2Session)).status, 404, 'un altro atleta non conferma la richiesta');
  const afterCross = await json(await get('/api/product', athleteSession));
  assert.deepEqual((afterCross.raceStrategies || []).find((row) => row.id === racePlan.id), beforeRejectRow, 'il piano gara resta com’era');
  assert.ok((await json(await get('/api/assistant/access', athleteSession))).requests.some((row) => row.id === crossRequest.id), 'la richiesta resta in attesa');
  assert.equal((await json(await get('/api/assistant/access', athlete2Session))).requests.some((row) => row.id === crossRequest.id), false, 'l’altro atleta non vede la richiesta');

  /* Calendario: l’assistente legge solo gli eventi dell’atleta (e quelli per
     tutti) nell’intervallo, con titolo, tipo, data, ora, durata e stato fatto,
     senza note, luogo, carico né eventi di altri atleti. */
  /* Il giorno si calcola sul calendario italiano, ancorato a mezzogiorno UTC:
     né l’ora né l’ora legale spostano la data di un giorno. */
  const romeDate = (value) => new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(value));
  const dayToday = romeDate(Date.now());
  const romeDay = (offset) => romeDate(Date.parse(dayToday + 'T12:00:00Z') + Number(offset || 0) * 86400000);
  const dayTomorrow = romeDay(1);
  const dayLater = romeDay(20);
  const makeEvent = async (body) => {
    const res = await post('/api/calendar/events', body, coach);
    assert.equal(res.status, 200, 'evento in calendario: ' + JSON.stringify(res.body || {}).slice(0, 200));
    return (await json(res)).event;
  };
  const myToday = await makeEvent({ title: 'Seduta di oggi', type: 'allenamento', athleteId: athlete.id, date: dayToday, time: '09:00', minutes: 60, load: 'moderato' });
  const myDone = await makeEvent({ title: 'Seduta fatta', type: 'allenamento', athleteId: athlete.id, date: dayTomorrow, time: '09:00', endTime: '10:15', minutes: 0, notes: 'Nota riservata di salute', place: 'Studio medico', load: 'intenso' });
  const myOut = await makeEvent({ title: 'Seduta fuori intervallo', type: 'allenamento', athleteId: athlete.id, date: dayLater, time: '08:00', minutes: 45 });
  const otherEvent = await makeEvent({ title: 'Seduta di Bruno', type: 'allenamento', athleteId: athlete2.id, date: dayTomorrow, time: '10:00', minutes: 50 });
  const allEvent = await makeEvent({ title: 'Evento per tutti', type: 'altro', date: dayTomorrow, time: '11:00' });
  assert.equal((await post('/api/calendar/events/done', { id: myToday.id, date: dayToday, done: true }, athleteSession)).status, 200, 'seduta segnata come fatta');
  const madeCalendar = await post('/api/assistant/access', { label: 'Calendario', consent: true, scopes: ['calendar:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeCalendar.status, 200);
  const calendarAccess = await json(madeCalendar);
  assert.deepEqual(calendarAccess.access.scopes, ['calendar:read']);
  const calendarTools = await toolList(calendarAccess.token);
  assert.deepEqual(calendarTools.body.result.tools.map((tool) => tool.name), ['get_calendar', 'list_requests'], 'solo gli strumenti dello scope calendar:read');
  const calendarCall = await callTool(calendarAccess.token, 'get_calendar', {});
  const calendarResult = toolResult(calendarCall, 'get_calendar');
  assert.equal(calendarResult.isError, undefined, 'la lettura del calendario è valida — ' + JSON.stringify(calendarResult.content));
  const calendarPayload = toolPayload(calendarCall);
  assert.equal(calendarPayload.athleteId, athlete.id);
  assert.equal(calendarPayload.from, dayToday);
  assert.equal(calendarPayload.to, romeDay(7), 'senza intervallo si legge da oggi ai prossimi sette giorni');
  assert.ok((calendarPayload.events || []).some((row) => row.id === myToday.id && row.done === true), 'la seduta di oggi è segnata come fatta');
  assert.ok((calendarPayload.events || []).some((row) => row.id === myDone.id && row.minutes === 75), 'la durata si legge anche dagli orari');
  assert.ok((calendarPayload.events || []).some((row) => row.id === allEvent.id), 'l’evento per tutti è visibile');
  assert.equal((calendarPayload.events || []).some((row) => row.id === otherEvent.id), false, 'la seduta di un altro atleta resta fuori');
  assert.equal((calendarPayload.events || []).some((row) => row.id === myOut.id), false, 'un evento fuori intervallo resta fuori');
  const shownEvent = (calendarPayload.events || []).find((row) => row.id === myDone.id);
  assert.deepEqual(Object.keys(shownEvent).sort(), ['date', 'done', 'id', 'minutes', 'time', 'title', 'type'], 'la lettura porta solo i campi del calendario');
  assert.equal(JSON.stringify(calendarPayload).includes('Nota riservata'), false, 'le note del calendario non escono');
  assert.equal(JSON.stringify(calendarPayload).includes('Studio medico'), false, 'il luogo non esce');
  assert.equal(JSON.stringify(calendarPayload).includes('intenso'), false, 'il carico non esce');
  const calendarRange = toolPayload(await callTool(calendarAccess.token, 'get_calendar', { from: dayLater, to: dayLater }));
  assert.ok((calendarRange.events || []).some((row) => row.id === myOut.id), 'l’intervallo scelto legge l’evento fuori dai prossimi sette giorni');
  assert.equal((calendarRange.events || []).some((row) => row.id === myToday.id), false, 'l’intervallo scelto esclude gli altri giorni');
  const badCalendar = await callTool(calendarAccess.token, 'get_calendar', { from: '2026-02-30' });
  assert.equal(toolResult(badCalendar, 'get_calendar data non valida').isError, true, 'una data non valida non si legge');
  const calendarWrite = await callTool(calendarAccess.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 });
  assert.equal(calendarWrite.body.error.code, -32003, 'con il solo calendar:read non si chiede nel diario');
  const madeCalendar2 = await post('/api/assistant/access', { label: 'Calendario di Bruno', consent: true, scopes: ['calendar:read'], expiresInDays: 30 }, athlete2Session);
  assert.equal(madeCalendar2.status, 200);
  const calendar2 = await json(madeCalendar2);
  const brunoCalendar = toolPayload(await callTool(calendar2.token, 'get_calendar', {}));
  assert.ok((brunoCalendar.events || []).some((row) => row.id === otherEvent.id), 'l’altro atleta vede la propria seduta');
  assert.equal((brunoCalendar.events || []).some((row) => row.id === myToday.id), false, 'l’altro atleta non vede la seduta di questo atleta');
  assert.ok((brunoCalendar.events || []).some((row) => row.id === allEvent.id), 'l’evento per tutti è visibile anche all’altro atleta');

  /* Check-in: lo scope checkin:read legge solo i check-in dell’atleta
     nell’intervallo (ultimi quattordici giorni se manca), con data, peso,
     sonno, energia, FC a riposo, HRV e dolori, senza note né check-in di
     altri atleti, e non scrive. */
  assert.equal((await post('/api/me/health-consent', { accept: true }, athleteSession)).status, 200, 'consenso salute per il check-in');
  assert.equal((await post('/api/me/health-consent', { accept: true }, athlete2Session)).status, 200, 'consenso salute di Bruno');
  assert.equal((await post('/api/checkin', {
    weight: 70.3, energy: 4, sleepHours: 7.5, restingHr: 48, hrv: 74, soreness: 2, note: 'Nota riservata del check-in'
  }, athleteSession)).status, 200, 'check-in dell’atleta');
  assert.equal((await post('/api/checkin', { weight: 81.7, energy: 3 }, athlete2Session)).status, 200, 'check-in di Bruno');
  const checkinCatalog = await json(await get('/api/assistant/access', athleteSession));
  assert.ok((checkinCatalog.scopes || []).some((row) => row.key === 'checkin:read'), 'lo scope checkin:read manca dal catalogo');
  const madeCheckin = await post('/api/assistant/access', { label: 'Check-in', consent: true, scopes: ['checkin:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeCheckin.status, 200);
  const checkinAccess = await json(madeCheckin);
  assert.deepEqual(checkinAccess.access.scopes, ['checkin:read']);
  const checkinTools = await toolList(checkinAccess.token);
  assert.deepEqual(checkinTools.body.result.tools.map((tool) => tool.name), ['get_checkins', 'list_requests'], 'solo gli strumenti dello scope checkin:read');
  const checkinsCall = await callTool(checkinAccess.token, 'get_checkins', {});
  const checkinsResult = toolResult(checkinsCall, 'get_checkins');
  assert.equal(checkinsResult.isError, undefined, 'la lettura dei check-in è valida — ' + JSON.stringify(checkinsResult.content));
  const checkinsPayload = toolPayload(checkinsCall);
  assert.equal(checkinsPayload.athleteId, athlete.id);
  assert.equal(checkinsPayload.from, romeDay(-13), 'senza intervallo si leggono gli ultimi quattordici giorni');
  assert.equal(checkinsPayload.to, dayToday);
  const myCheckin = (checkinsPayload.checkins || []).find((row) => row.date === dayToday && row.weight === 70.3);
  assert.ok(myCheckin, 'il proprio check-in di oggi è nella lettura');
  assert.deepEqual(Object.keys(myCheckin).sort(), ['date', 'energy', 'hrv', 'restingHr', 'sleepHours', 'soreness', 'weight'], 'la lettura porta solo i campi del check-in');
  assert.equal(myCheckin.sleepHours, 7.5);
  assert.equal(myCheckin.energy, 4);
  assert.equal(myCheckin.restingHr, 48);
  assert.equal(myCheckin.hrv, 74);
  assert.equal(myCheckin.soreness, 2);
  assert.equal((checkinsPayload.checkins || []).some((row) => row.weight === 81.7), false, 'il check-in di un altro atleta resta fuori');
  assert.equal(JSON.stringify(checkinsPayload).includes('Nota riservata del check-in'), false, 'le note dei check-in non escono');
  const madeCheckin2 = await post('/api/assistant/access', { label: 'Check-in di Bruno', consent: true, scopes: ['checkin:read'], expiresInDays: 30 }, athlete2Session);
  assert.equal(madeCheckin2.status, 200);
  const checkin2 = await json(madeCheckin2);
  const brunoCheckins = toolPayload(await callTool(checkin2.token, 'get_checkins', {}));
  assert.ok((brunoCheckins.checkins || []).some((row) => row.weight === 81.7), 'l’altro atleta vede il proprio check-in');
  assert.equal((brunoCheckins.checkins || []).some((row) => row.weight === 70.3), false, 'l’altro atleta non vede il check-in di questo atleta');
  const checkinWrite = await callTool(checkinAccess.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 });
  assert.equal(checkinWrite.body.error.code, -32003, 'con il solo checkin:read non si chiede nel diario');

  /* Esiti delle richieste per accesso: solo conteggi (confermate, rifiutate,
     ritirate e in attesa) letti dall’archivio per quell’accesso, senza il
     contenuto delle richieste; il numero in attesa resta quello del tetto. */
  const madeOutcomes = await post('/api/assistant/access', { label: 'Esiti richieste', consent: true, scopes: ['diary:write'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeOutcomes.status, 200);
  const outcomesAccess = await json(madeOutcomes);
  assert.deepEqual(outcomesAccess.access.outcomes, { confirmed: 0, rejected: 0, withdrawn: 0, pending: 0 }, 'un accesso nuovo parte da zero esiti');
  const askOutcome = async (name) => {
    const res = await callTool(outcomesAccess.token, 'request_diary_entry', { date: dayToday, meal: 'Spuntino', foodName: name, kcal: 120 });
    const result = toolResult(res, 'request_diary_entry ' + name);
    assert.equal(result.isError, undefined, 'la richiesta valida nasce — ' + JSON.stringify(result.content));
    return toolPayload(res).request;
  };
  const okAsk = await askOutcome('Esito confermato');
  const noAsk = await askOutcome('Esito rifiutato');
  await askOutcome('Esito in attesa');
  assert.equal((await post('/api/assistant/request/confirm', { id: okAsk.id }, athleteSession)).status, 200);
  assert.equal((await post('/api/assistant/request/reject', { id: noAsk.id }, athleteSession)).status, 200);
  const outcomeList = await json(await get('/api/assistant/access', athleteSession));
  const outcomeRow = (outcomeList.accesses || []).find((row) => row.id === outcomesAccess.access.id);
  assert.ok(outcomeRow, 'l’accesso con gli esiti è nell’elenco');
  assert.deepEqual(outcomeRow.outcomes, { confirmed: 1, rejected: 1, withdrawn: 0, pending: 1 }, 'gli esiti contano confermate, rifiutate, ritirate e in attesa');
  assert.equal(outcomeRow.pendingCount, 1, 'il numero di richieste in attesa resta quello del tetto');
  assert.equal(outcomeRow.pendingLimit, 20);
  assert.equal(outcomeRow.pendingRemaining, 19);
  assert.deepEqual(Object.keys(outcomeRow.outcomes).sort(), ['confirmed', 'pending', 'rejected', 'withdrawn'], 'sono solo conteggi');
  assert.ok(Object.values(outcomeRow.outcomes).every((value) => typeof value === 'number'), 'gli esiti sono numeri, non il contenuto delle richieste');
  assert.equal(JSON.stringify(outcomeRow.outcomes).includes('Esito'), false, 'il contenuto delle richieste non esce con gli esiti');
  const otherOutcomeRow = (outcomeList.accesses || []).find((row) => row.id === checkinAccess.access.id);
  assert.ok(otherOutcomeRow, 'l’altro accesso è nell’elenco');
  assert.deepEqual(otherOutcomeRow.outcomes, { confirmed: 0, rejected: 0, withdrawn: 0, pending: 0 }, 'un altro accesso ha i propri conteggi');

  /* Attività: lo scope activities:read legge le ultime attività dell’atleta
     nell’intervallo (ultimi trenta giorni se manca), con data, tipo, durata in
     minuti, carico e fonte, senza GPX, allegati né nome né attività di altri
     atleti, e non scrive. */
  const csvMine = 'date,type,name,duration,distance\n' + dayToday + ',Ride,Attivita di prova,75,30';
  const csvOther = 'date,type,name,duration,distance\n' + dayToday + ',Run,Attivita di Bruno,120,20';
  assert.equal((await post('/api/upload-activity', { name: 'attivita.csv', content: csvMine }, athleteSession)).status, 200, 'attività dell’atleta caricata');
  assert.equal((await post('/api/upload-activity', { name: 'attivita-bruno.csv', content: csvOther }, athlete2Session)).status, 200, 'attività di Bruno caricata');
  const activitiesCatalog = await json(await get('/api/assistant/access', athleteSession));
  assert.ok((activitiesCatalog.scopes || []).some((row) => row.key === 'activities:read'), 'lo scope activities:read manca dal catalogo');
  const madeActivities = await post('/api/assistant/access', { label: 'Attività', consent: true, scopes: ['activities:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeActivities.status, 200);
  const activitiesAccess = await json(madeActivities);
  assert.deepEqual(activitiesAccess.access.scopes, ['activities:read']);
  const activitiesTools = await toolList(activitiesAccess.token);
  assert.deepEqual(activitiesTools.body.result.tools.map((tool) => tool.name), ['get_activities', 'list_requests'], 'solo gli strumenti dello scope activities:read');
  const activitiesCall = await callTool(activitiesAccess.token, 'get_activities', {});
  const activitiesResult = toolResult(activitiesCall, 'get_activities');
  assert.equal(activitiesResult.isError, undefined, 'la lettura delle attività è valida — ' + JSON.stringify(activitiesResult.content));
  const activitiesPayload = toolPayload(activitiesCall);
  assert.equal(activitiesPayload.athleteId, athlete.id);
  assert.equal(activitiesPayload.from, romeDay(-29), 'senza intervallo si leggono gli ultimi trenta giorni');
  assert.equal(activitiesPayload.to, dayToday);
  const myActivity = (activitiesPayload.activities || []).find((row) => row.date === dayToday && row.duration === 75 && row.source === 'CSV');
  assert.ok(myActivity, 'la propria attività di oggi è nella lettura');
  assert.deepEqual(Object.keys(myActivity).sort(), ['date', 'duration', 'load', 'source', 'type'], 'la lettura porta solo i campi dell’attività');
  assert.equal(myActivity.type, 'Ride');
  assert.equal(myActivity.load, null, 'senza carico resta null');
  assert.equal((activitiesPayload.activities || []).some((row) => row.duration === 120), false, 'l’attività di un altro atleta resta fuori');
  assert.equal(JSON.stringify(activitiesPayload).includes('Attivita di prova'), false, 'il nome dell’attività non esce');
  const madeActivities2 = await post('/api/assistant/access', { label: 'Attività di Bruno', consent: true, scopes: ['activities:read'], expiresInDays: 30 }, athlete2Session);
  assert.equal(madeActivities2.status, 200);
  const activities2 = await json(madeActivities2);
  const brunoActivities = toolPayload(await callTool(activities2.token, 'get_activities', {}));
  assert.ok((brunoActivities.activities || []).some((row) => row.duration === 120), 'l’altro atleta vede la propria attività');
  assert.equal((brunoActivities.activities || []).some((row) => row.duration === 75), false, 'l’altro atleta non vede l’attività di questo atleta');
  const activitiesWrite = await callTool(activitiesAccess.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 });
  assert.equal(activitiesWrite.body.error.code, -32003, 'con il solo activities:read non si chiede nel diario');

  /* Calendario in scrittura: lo scope calendar:write e request_calendar_event
     chiedono una seduta o un impegno per l’atleta; l’anteprima mostra data,
     ora, tipo e durata, senza conferma il calendario non cambia, un altro
     atleta resta fuori e la conferma scrive nel registro chi l’ha chiesta. */
  const madeCalWrite = await post('/api/assistant/access', { label: 'Calendario scrittura', consent: true, scopes: ['calendar:write'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeCalWrite.status, 200);
  const calWrite = await json(madeCalWrite);
  assert.deepEqual(calWrite.access.scopes, ['calendar:write']);
  const calWriteTools = await toolList(calWrite.token);
  assert.deepEqual(calWriteTools.body.result.tools.map((tool) => tool.name), ['request_calendar_event', 'request_calendar_done', 'list_requests'], 'solo gli strumenti dello scope calendar:write');
  const calTitle = 'Seduta chiesta dall’assistente';
  const askedCal = await callTool(calWrite.token, 'request_calendar_event', {
    title: calTitle, type: 'allenamento', date: dayTomorrow, time: '09:45', minutes: 75
  });
  const calTool = toolResult(askedCal, 'request_calendar_event');
  assert.equal(calTool.isError, undefined, 'la richiesta di evento è valida — ' + JSON.stringify(calTool.content));
  const calRequest = toolPayload(askedCal).request;
  assert.equal(calRequest.kind, 'calendar');
  assert.equal(calRequest.status, 'in-attesa');
  assert.match(calRequest.summary, /Seduta chiesta dall’assistente/);
  const calList = await json(await get('/api/assistant/access', athleteSession));
  const calPreviewRow = (calList.requests || []).find((row) => row.id === calRequest.id);
  assert.ok(calPreviewRow && calPreviewRow.preview, 'la richiesta di evento porta l’anteprima');
  assert.deepEqual(calPreviewRow.preview, {
    kind: 'calendar', title: calTitle, type: 'allenamento', date: dayTomorrow, time: '09:45', minutes: 75
  }, 'l’anteprima mostra data, ora, tipo e durata');
  const calNotices = await json(await get('/api/notifications', athleteSession));
  const calNotice = (calNotices.notifications || []).find((row) => row.kind === 'assistant' && row.meta && row.meta.requestId === calRequest.id);
  assert.ok(calNotice, 'la richiesta di evento crea un avviso in app');
  assert.match(calNotice.text, /Calendario scrittura/, 'l’avviso porta il nome dell’accesso');
  assert.match(calNotice.text, /Seduta chiesta dall’assistente/);
  assert.match(calNotice.text, /09:45/);
  assert.match(calNotice.text, /75 min/);
  const calStill = await json(await get('/api/calendar?from=' + dayTomorrow + '&to=' + dayTomorrow, athleteSession));
  assert.equal((calStill.occurrences || []).some((row) => row.title === calTitle), false, 'senza conferma il calendario non cambia');
  const confirmCal = await post('/api/assistant/request/confirm', { id: calRequest.id }, athleteSession);
  assert.equal(confirmCal.status, 200);
  const confirmCalBody = await json(confirmCal);
  assert.equal(confirmCalBody.applied.kind, 'calendar');
  const newCalendarEvent = confirmCalBody.applied.event;
  assert.match(newCalendarEvent.id, /^ev_/);
  assert.equal(newCalendarEvent.title, calTitle);
  assert.equal(newCalendarEvent.type, 'allenamento');
  assert.equal(newCalendarEvent.startDate, dayTomorrow);
  assert.equal(newCalendarEvent.time, '09:45');
  assert.equal(newCalendarEvent.minutes, 75);
  assert.deepEqual(newCalendarEvent.athleteIds, [athlete.id], 'l’evento è solo dell’atleta dell’accesso');
  assert.equal(newCalendarEvent.createdBy, 'assistente');
  assert.ok((confirmCalBody.events || []).some((row) => row.id === newCalendarEvent.id));
  const calAfter = await json(await get('/api/calendar?from=' + dayTomorrow + '&to=' + dayTomorrow, athleteSession));
  const shownCalendarEvent = (calAfter.occurrences || []).find((row) => row.id === newCalendarEvent.id && row.occurrenceDate === dayTomorrow);
  assert.ok(shownCalendarEvent, 'la conferma aggiunge l’evento al calendario dell’atleta');
  assert.equal(shownCalendarEvent.title, calTitle);
  assert.equal(shownCalendarEvent.time, '09:45');
  assert.equal(shownCalendarEvent.minutes, 75);
  assert.equal(shownCalendarEvent.type, 'allenamento');
  const otherCalendarAfter = await json(await get('/api/calendar?from=' + dayTomorrow + '&to=' + dayTomorrow, athlete2Session));
  assert.equal((otherCalendarAfter.occurrences || []).some((row) => row.title === calTitle), false, 'l’evento non è di un altro atleta');
  const calAudit = await json(await get('/api/admin/audit?limit=200', admin));
  const calWriteRow = (calAudit.entries || []).find((entry) => entry.action === 'assistant.write' && entry.user === 'Calendario scrittura' && entry.target === athlete.id && entry.meta && entry.meta.kind === 'calendar');
  assert.ok(calWriteRow, 'la conferma scrive nel registro chi l’ha chiesta');
  assert.equal(calWriteRow.role, 'assistente');
  assert.equal((await post('/api/assistant/request/confirm', { id: calRequest.id }, athleteSession)).status, 409, 'una richiesta già decisa non si applica due volte');
  const madeCalReadOnly = await post('/api/assistant/access', { label: 'Solo lettura calendario', consent: true, scopes: ['calendar:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeCalReadOnly.status, 200);
  const calReadOnly = await json(madeCalReadOnly);
  const calReadOutOfScope = await callTool(calReadOnly.token, 'request_calendar_event', { title: 'Non mia', date: dayTomorrow });
  assert.equal(calReadOutOfScope.body.error.code, -32003, 'con il solo calendar:read non si chiede nel calendario');

  /* Test dell’atleta: lo scope tests:read e get_tests leggono
     bioimpedenziometria e test di endurance nell’intervallo (ultimi
     centottanta giorni se manca), con data, tipo e valori principali, senza
     referti, allegati, note né test di altri atleti, e non scrivono. */
  const madeBia = await post('/api/athlete-tests', {
    athleteId: athlete.id, kind: 'bia', date: dayToday, weight: 70.4, fatPct: 14.5, note: 'Nota riservata del test'
  }, coach);
  assert.equal(madeBia.status, 200, 'test BIA registrato: ' + JSON.stringify(madeBia.body || {}).slice(0, 200));
  const madeEndurance = await post('/api/athlete-tests', {
    athleteId: athlete.id, kind: 'endurance', date: dayToday, sport: 'ciclismo', protocol: 'ftp',
    ftp: 300, thresholdHr: 170, note: 'Nota endurance'
  }, coach);
  assert.equal(madeEndurance.status, 200, 'test endurance registrato: ' + JSON.stringify(madeEndurance.body || {}).slice(0, 200));
  const madeBia2 = await post('/api/athlete-tests', {
    athleteId: athlete2.id, kind: 'bia', date: dayToday, weight: 81.4, fatPct: 20
  }, coach);
  assert.equal(madeBia2.status, 200, 'test BIA di Bruno registrato: ' + JSON.stringify(madeBia2.body || {}).slice(0, 200));
  const testsCatalog = await json(await get('/api/assistant/access', athleteSession));
  assert.ok((testsCatalog.scopes || []).some((row) => row.key === 'tests:read'), 'lo scope tests:read manca dal catalogo');
  const madeTestsAccess = await post('/api/assistant/access', { label: 'Test', consent: true, scopes: ['tests:read'], expiresInDays: 30 }, athleteSession);
  assert.equal(madeTestsAccess.status, 200);
  const testsAccess = await json(madeTestsAccess);
  assert.deepEqual(testsAccess.access.scopes, ['tests:read']);
  const testsTools = await toolList(testsAccess.token);
  assert.deepEqual(testsTools.body.result.tools.map((tool) => tool.name), ['get_tests', 'list_requests'], 'solo gli strumenti dello scope tests:read');
  const testsCall = await callTool(testsAccess.token, 'get_tests', {});
  const testsResult = toolResult(testsCall, 'get_tests');
  assert.equal(testsResult.isError, undefined, 'la lettura dei test è valida — ' + JSON.stringify(testsResult.content));
  const testsPayload = toolPayload(testsCall);
  assert.equal(testsPayload.athleteId, athlete.id);
  assert.equal(testsPayload.from, romeDay(-179), 'senza intervallo si leggono gli ultimi centottanta giorni');
  assert.equal(testsPayload.to, dayToday);
  const myBia = (testsPayload.tests || []).find((row) => row.date === dayToday && row.kind === 'bia');
  assert.ok(myBia, 'la bioimpedenziometria di oggi è nella lettura');
  assert.equal(myBia.weight, 70.4);
  assert.equal(myBia.fatPct, 14.5);
  assert.equal(myBia.leanMass, 60.2, 'la massa magra si legge dal test');
  assert.deepEqual(Object.keys(myBia).sort(), ['basalMetabolicRate', 'bmi', 'bodyWater', 'date', 'ecwTbw', 'fatMass', 'fatPct', 'kind', 'leanMass', 'muscleMass', 'phaseAngle', 'weight'], 'la bioimpedenziometria porta solo i valori principali');
  const myEndurance = (testsPayload.tests || []).find((row) => row.date === dayToday && row.kind === 'endurance');
  assert.ok(myEndurance, 'il test di endurance di oggi è nella lettura');
  assert.equal(myEndurance.ftp, 300);
  assert.equal(myEndurance.thresholdHr, 170);
  assert.equal(myEndurance.protocol, 'ftp');
  assert.equal(myEndurance.sport, 'ciclismo');
  assert.equal(JSON.stringify(testsPayload).includes('Nota riservata del test'), false, 'le note dei test non escono');
  assert.equal(JSON.stringify(testsPayload).includes('Nota endurance'), false, 'le note endurance non escono');
  assert.equal((testsPayload.tests || []).some((row) => row.weight === 81.4), false, 'il test di un altro atleta resta fuori');
  const madeTests2 = await post('/api/assistant/access', { label: 'Test di Bruno', consent: true, scopes: ['tests:read'], expiresInDays: 30 }, athlete2Session);
  assert.equal(madeTests2.status, 200);
  const tests2 = await json(madeTests2);
  const brunoTests = toolPayload(await callTool(tests2.token, 'get_tests', {}));
  assert.ok((brunoTests.tests || []).some((row) => row.weight === 81.4), 'l’altro atleta vede il proprio test');
  assert.equal((brunoTests.tests || []).some((row) => row.weight === 70.4), false, 'l’altro atleta non vede i test di questo atleta');
  const testsWrite = await callTool(testsAccess.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 });
  assert.equal(testsWrite.body.error.code, -32003, 'con il solo tests:read non si chiede nel diario');
});
