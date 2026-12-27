'use strict';

/* Pasto da foto, etichetta o voce: l'assistente propone voci con alimento,
   grammi, macro e confidenza, l'atleta le corregge e conferma prima di
   salvare. Nessun pasto entra senza conferma, la voce salvata porta
   `estimated` («stimata, non automatica») e la chiave AI resta personale. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const A = require('../ai.js');
const aiRoutes = require('../routes/ai.js');
const secrets = require('../secrets.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const IMAGE = 'data:image/jpeg;base64,AAAA';

test('buildMealMessages chiede voci con confidenza e allega la foto quando c’è', function () {
  const context = A.buildMealContext({ id: 'a1', name: 'Anna', goal: 'gara', weight: 60, allergens: ['glutine'] });
  assert.deepEqual(context.meals, ['Colazione', 'Spuntino mattina', 'Pranzo', 'Spuntino pomeriggio', 'Cena', 'Spuntino sera']);
  assert.deepEqual(context.allergens, ['glutine']);

  const textOnly = A.buildMealMessages({ text: 'due fette di pane e un’arancia', context: context });
  assert.equal(textOnly.length, 2);
  assert.match(textOnly[0].content, /conferma/);
  assert.match(textOnly[0].content, /JSON/);
  assert.match(textOnly[0].content, /confidence/);
  assert.match(textOnly[1].content, /due fette di pane/);
  assert.match(textOnly[1].content, /glutine/);
  assert.equal(typeof textOnly[1].content, 'string', 'senza foto il messaggio è testo semplice');

  const withPhoto = A.buildMealMessages({ text: 'menu del ristorante', image: IMAGE, context: context });
  assert.ok(Array.isArray(withPhoto[1].content));
  assert.equal(withPhoto[1].content[0].type, 'text');
  assert.match(withPhoto[1].content[0].text, /menu del ristorante/);
  assert.equal(withPhoto[1].content[1].type, 'image_url');
  assert.equal(withPhoto[1].content[1].image_url.url, IMAGE);
});

test('parseMealEstimate normalizza alimento, grammi, macro e confidenza senza inventare valori', function () {
  const parsed = A.parseMealEstimate(JSON.stringify({
    items: [
      { name: 'Pasta al pomodoro', grams: 180.4, kcal: 290, p: 10.2, c: 52, fat: 5.5, confidence: 0.7 },
      { name: 'Pane', grams: 60, p: 5, c: 30, fat: 1, confidence: 1.4 },
      { name: 'Acqua', grams: 300, confidence: 0.9 },
      { name: 'Pasta al pomodoro', grams: 100, kcal: 200, p: 7, c: 40, fat: 3, confidence: 0.5 },
      { name: 'x', grams: 50, kcal: 100 }
    ],
    note: 'porzione stimata a occhio'
  }));
  assert.ok(parsed.value, parsed.error || 'stima non valida');
  assert.equal(parsed.value.items.length, 2, 'duplicati, voci senza nome o senza valori si scartano');
  assert.equal(parsed.value.items[0].name, 'Pasta al pomodoro');
  assert.equal(parsed.value.items[0].grams, 180);
  assert.equal(parsed.value.items[0].kcal, 290);
  assert.equal(parsed.value.items[0].p, 10.2);
  assert.equal(parsed.value.items[0].confidence, 0.7);
  assert.equal(parsed.value.items[0].per100.kcal, 161.1);
  const pane = parsed.value.items[1];
  assert.equal(pane.confidence, 1, 'la confidenza si ferma a 1');
  assert.equal(pane.kcal, 149, 'senza calorie si calcolano dai macro (4/4/9)');
  assert.equal(parsed.value.note, 'porzione stimata a occhio');
  assert.deepEqual(parsed.unknown, ['Acqua'], 'la voce senza valori si conta, non si inventa');
});

test('parseMealEstimate accetta la risposta dentro un blocco di codice e rifiuta il resto', function () {
  const wrapped = 'Ecco la stima:\n```json\n{"items":[{"name":"Banana","grams":120,"kcal":107,"p":1.3,"c":27,"fat":0.4,"confidence":0.8}],"note":""}\n```';
  const parsed = A.parseMealEstimate(wrapped);
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.items[0].name, 'Banana');
  assert.equal(parsed.value.items[0].confidence, 0.8);
  assert.ok(A.parseMealEstimate('non è json').error);
  assert.ok(A.parseMealEstimate(JSON.stringify({ items: [] })).error);
  assert.ok(A.parseMealEstimate(JSON.stringify({ items: [{ name: 'Solo nome', grams: 0, kcal: 100 }] })).error);
});

function routeBox(options) {
  const opts = options || {};
  const role = opts.role || 'atleta';
  const state = {
    aiProfiles: {},
    athletes: [{ id: 'a1', name: 'Anna', goal: 'gara', weight: 60, foodLog: [] }],
    foods: [], schemes: []
  };
  if (opts.withKey) {
    state.aiProfiles.a1 = {
      keySealed: secrets.seal('sk-test-key-1234567890'),
      masked: '7890',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      updatedAt: 1
    };
  }
  const capture = { audits: [] };
  const ctx = {
    pathname: '/api/ai/meal',
    req: { method: 'POST' },
    params: new URLSearchParams(),
    role: role,
    isStaff: role !== 'atleta',
    selfId: 'a1',
    identity: 'a1',
    state: state,
    ready: true,
    settings: {},
    today: '2026-12-27',
    body: async function () { return opts.body || {}; },
    save: async function () { return true; },
    audit: function (action, target, extra) { capture.audits.push({ action: action, target: target, extra: extra }); },
    athlete: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  };
  ctx.res = {};
  return { ctx: ctx, capture: capture, state: state };
}

async function withFetch(reply, run) {
  const original = global.fetch;
  const calls = [];
  global.fetch = async function (url, init) {
    calls.push({ url: String(url), init: init || {}, body: String((init && init.body) || '') });
    const content = typeof reply === 'function' ? reply(calls[calls.length - 1]) : reply;
    return new Response(JSON.stringify({ choices: [{ message: { content: content } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };
  try { return await run(calls); } finally { global.fetch = original; }
}

test('la stima del pasto usa la chiave personale e non salva nessun pasto', async function () {
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);

    const staff = routeBox({ role: 'coach', withKey: true, body: { text: 'pasta' } });
    await aiRoutes.handle(staff.ctx);
    assert.equal(staff.capture.code, 403);
    assert.equal(staff.capture.body.code, 'ai-diary-only');

    const off = routeBox({ body: { text: 'pasta' } });
    await aiRoutes.handle(off.ctx);
    assert.equal(off.capture.code, 400);
    assert.equal(off.capture.body.code, 'ai-not-configured');
    assert.match(off.capture.body.error, /Profilo/);

    const empty = routeBox({ withKey: true, body: {} });
    await aiRoutes.handle(empty.ctx);
    assert.equal(empty.capture.code, 400);
    assert.equal(empty.capture.body.code, 'ai-meal-empty');

    const badImage = routeBox({ withKey: true, body: { text: 'pasta', image: 'data:text/html;base64,AAAA' } });
    await aiRoutes.handle(badImage.ctx);
    assert.equal(badImage.capture.code, 400);
    assert.equal(badImage.capture.body.code, 'ai-meal-image');

    const huge = routeBox({ withKey: true, body: { image: 'data:image/jpeg;base64,' + 'A'.repeat(A.MEAL_MAX_IMAGE_CHARS + 10) } });
    await aiRoutes.handle(huge.ctx);
    assert.equal(huge.capture.code, 400);
    assert.equal(huge.capture.body.code, 'ai-meal-image');

    const answer = JSON.stringify({
      items: [
        { name: 'Pasta al pomodoro', grams: 180, kcal: 290, p: 10, c: 52, fat: 5, confidence: 0.7 },
        { name: 'Insalata', grams: 80, kcal: 20, p: 1, c: 3, fat: 0.2, confidence: 0.4 }
      ],
      note: 'porzione stimata a occhio'
    });
    const ok = routeBox({ withKey: true, body: { text: 'piatto di pasta e insalata', image: IMAGE } });
    await withFetch(answer, async function (calls) {
      await aiRoutes.handle(ok.ctx);
      assert.equal(ok.capture.code, 200, JSON.stringify(ok.capture.body));
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /\/chat\/completions$/);
      assert.match(calls[0].body, /image_url/);
      assert.match(calls[0].body, /data:image\/jpeg;base64,AAAA/);
      assert.match(calls[0].body, /piatto di pasta e insalata/);
      assert.doesNotMatch(calls[0].body, /sk-test-key-1234567890/, 'la chiave non entra nel corpo inviato');
      assert.match(String(calls[0].init.headers.Authorization || ''), /^Bearer sk-test-key/);
    });
    assert.equal(ok.capture.body.ok, true);
    assert.equal(ok.capture.body.items.length, 2);
    assert.equal(ok.capture.body.items[0].confidence, 0.7);
    assert.equal(ok.capture.body.note, 'porzione stimata a occhio');
    assert.equal(ok.capture.body.saved, undefined, 'nessun salvataggio da questa rotta');
    assert.equal(ok.state.athletes[0].foodLog.length, 0, 'nessun pasto entra senza conferma');
    const audit = ok.capture.audits.find(function (row) { return row.action === 'ai.meal'; });
    assert.ok(audit, 'la stima si registra');
    assert.equal(audit.extra.items, 2);
    assert.equal(audit.extra.photo, true);
    assert.doesNotMatch(JSON.stringify(audit), /pasta|AAAA/, 'il registro non conserva testo né foto');

    const invalid = routeBox({ withKey: true, body: { text: 'pasta' } });
    await withFetch('non è json', async function () { await aiRoutes.handle(invalid.ctx); });
    assert.equal(invalid.capture.code, 422);
    assert.equal(invalid.capture.body.code, 'ai-invalid-meal');
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

test('il diario salva la voce stimata solo dopo la conferma e la marca «stimata, non automatica»', function () {
  const server = read('server.js');
  assert.match(server, /const estimated = !!\(flBody && flBody\.estimated === true\) && !food;/);
  assert.match(server, /entry\.estimated = true;/);
  assert.match(server, /entry\.confidence = Math\.round\(confidence \* 100\) \/ 100/);

  const extras = read('extras.js');
  const row = extras.slice(extras.indexOf('  function diaryEntryRow(l) {'), extras.indexOf('  function tabDiario(a) {'));
  assert.match(row, /l\.estimated \? ' · stimata, non automatica' : ''/);
  assert.match(extras, /window\.FCAi\.mealCard\(a\)/);

  const ui = read('extras-ai.js');
  assert.match(ui, /function mealCard\(a\)/);
  assert.match(ui, /Pasto da foto, etichetta o voce/);
  assert.match(ui, /data-ai="meal-estimate"/);
  assert.match(ui, /data-ai="meal-confirm"/);
  assert.match(ui, /data-ai="meal-cancel"/);
  assert.match(ui, /data-ai="meal-dictate"/);
  assert.match(ui, /SpeechRecognition/);
  assert.match(ui, /id="aiMealPhoto"/);
  assert.match(ui, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(ui, /confidenza/);
  assert.match(ui, /Nessun pasto entra senza conferma|nessun pasto entra senza conferma/);
  assert.match(ui, /estimated: true/);
  assert.match(ui, /source: 'stima AI'/);
  assert.match(ui, /row\.kcal \/ grams \* 100/, 'la porzione si converte nella base per 100 g del diario');
  assert.match(ui, /'\/api\/ai\/meal'/);
  assert.match(ui, /'\/api\/food-log'/);
  assert.match(ui, /mealCard: mealCard/);

  const css = read('app.css');
  assert.match(css, /\.ai-meal-row\{/);
  assert.match(css, /\.ai-meal-photo\{/);

  const ai = read('ai.js');
  assert.match(ai, /MEAL_PROMPT_VERSION = 'meal-1'/);
  assert.match(ai, /function buildMealMessages\(input\)/);
  assert.match(ai, /function parseMealEstimate\(value\)/);
  assert.match(ai, /image_url/);
});

const PROVIDER_SHIM = `
'use strict';
const fs = require('node:fs');
const realFetch = globalThis.fetch;
const HOST = 'https://llm.test/v1/chat/completions';
globalThis.fetch = async function providerFetch(target, options) {
  const url = String((target && target.url) || target);
  if (url !== HOST) return realFetch(target, options);
  const count = Number(fs.existsSync(process.env.FC_QA_LLM_COUNT) ? fs.readFileSync(process.env.FC_QA_LLM_COUNT, 'utf8') : 0) || 0;
  fs.writeFileSync(process.env.FC_QA_LLM_COUNT, String(count + 1));
  fs.writeFileSync(process.env.FC_QA_LLM_BODY, String((options && options.body) || ''));
  const content = fs.existsSync(process.env.FC_QA_LLM_REPLY) ? fs.readFileSync(process.env.FC_QA_LLM_REPLY, 'utf8') : '{}';
  return new Response(JSON.stringify({ choices: [{ message: { content } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

test('HTTP: pasto da foto e da voce, revisione, conferma e voce stimata nel diario', { timeout: 120000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-meal-'));
  const shim = path.join(directory, 'llm-shim.js');
  const replyFile = path.join(directory, 'llm-reply.txt');
  const countFile = path.join(directory, 'llm-count.txt');
  const bodyFile = path.join(directory, 'llm-body.txt');
  fs.writeFileSync(shim, PROVIDER_SHIM);
  fs.writeFileSync(replyFile, JSON.stringify({
    items: [
      { name: 'Pasta al pomodoro', grams: 180, kcal: 290, p: 10, c: 52, fat: 5, confidence: 0.7 },
      { name: 'Insalata', grams: 80, kcal: 20, p: 1, c: 3, fat: 0.2, confidence: 0.4 }
    ],
    note: 'porzione stimata a occhio'
  }));

  const port = portPick();
  const pass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    FC_AI_ALLOWED_HOSTS: 'llm.test',
    FC_QA_LLM_REPLY: replyFile,
    FC_QA_LLM_COUNT: countFile,
    FC_QA_LLM_BODY: bodyFile,
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async function () {
    try {
      await stop();
      fs.rmSync(directory, { recursive: true, force: true });
    } catch (error) {
      throw error;
    }
  });
  child = spawn(process.execPath, ['--require', shim, 'server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }
  async function login(user) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.token;
  }

  const coach = await login('coach');
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];
  const food = state.foods.find(function (row) { return row && row.name; });
  await request('POST', '/api/code', coach, { id: athlete.id, code: pass });
  const athleteToken = await login(state.auth[athlete.id].user);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());

  /* Senza la chiave personale la stima non parte e il fornitore non si chiama. */
  const off = await request('POST', '/api/ai/meal', athleteToken, { text: 'una mela' });
  assert.equal(off.status, 400);
  assert.equal(off.body.code, 'ai-not-configured');
  assert.equal(fs.existsSync(countFile), false);

  /* La chiave è dell'atleta, nel proprio profilo. */
  const saved = await request('POST', '/api/ai/key', athleteToken, {
    apiKey: 'sk-prova-1234567890', baseUrl: 'https://llm.test/v1', model: 'gpt-4o-mini'
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.status.configured, true);

  /* Lo staff non chiede la stima dal diario dell'atleta. */
  const staff = await request('POST', '/api/ai/meal', coach, { text: 'una mela' });
  assert.equal(staff.status, 403);
  assert.equal(staff.body.code, 'ai-diary-only');

  const before = ((await request('GET', '/api/state', athleteToken)).body.athletes[0].foodLog || []).length;

  /* Foto e descrizione: l'assistente propone le voci con confidenza. */
  const estimate = await request('POST', '/api/ai/meal', athleteToken, {
    text: 'piatto di pasta e insalata',
    image: 'data:image/jpeg;base64,AAAA'
  });
  assert.equal(estimate.status, 200, JSON.stringify(estimate.body));
  assert.equal(estimate.body.items.length, 2);
  assert.equal(estimate.body.items[0].name, 'Pasta al pomodoro');
  assert.equal(estimate.body.items[0].grams, 180);
  assert.equal(estimate.body.items[0].kcal, 290);
  assert.equal(estimate.body.items[0].confidence, 0.7);
  assert.equal(estimate.body.note, 'porzione stimata a occhio');
  const sent = fs.readFileSync(bodyFile, 'utf8');
  assert.match(sent, /image_url/);
  assert.match(sent, /data:image\/jpeg;base64,AAAA/);
  assert.match(sent, /piatto di pasta e insalata/);
  assert.doesNotMatch(sent, /sk-prova-1234567890/, 'la chiave resta nell’intestazione, non nel corpo');

  /* Prima della conferma nessun pasto nuovo è nel diario. */
  let mine = (await request('GET', '/api/state', athleteToken)).body;
  assert.equal((mine.athletes[0].foodLog || []).length, before, 'nessun pasto entra senza conferma');

  /* L'atleta corregge i grammi e conferma: la voce salvata porta estimated.
     Il diario riceve i valori per 100 g (come per i database esterni). */
  const corrected = Object.assign({}, estimate.body.items[0], { grams: 200, kcal: 320 });
  const first = await request('POST', '/api/food-log', athleteToken, {
    foodId: '',
    grams: corrected.grams,
    meal: 'Pranzo',
    date: today,
    estimated: true,
    confidence: corrected.confidence,
    external: { name: corrected.name, kcal: 160, p: 5, c: 26, fat: 2.5, source: 'stima AI' }
  });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.entry.estimated, true);
  assert.equal(first.body.entry.source, 'stima AI');
  assert.equal(first.body.entry.confidence, 0.7);
  assert.equal(first.body.entry.grams, 200);
  assert.equal(first.body.entry.kcal, 320);
  assert.equal(first.body.entry.p, 10);
  assert.equal(first.body.entry.c, 52);
  assert.equal(first.body.entry.fat, 5);
  assert.equal(first.body.entry.foodName, 'Pasta al pomodoro');
  assert.equal(first.body.entry.date, today);

  /* Una voce normale non diventa «stimata» per sbaglio. */
  const plain = await request('POST', '/api/food-log', athleteToken, {
    foodId: food.id, grams: 100, meal: 'Cena', date: today
  });
  assert.equal(plain.status, 200, JSON.stringify(plain.body));
  assert.equal(plain.body.entry.estimated, undefined);

  /* La modifica della dose conserva il segno di stima. */
  const patch = await request('PATCH', '/api/food-log', athleteToken, { id: first.body.entry.id, grams: 100 });
  assert.equal(patch.status, 200, JSON.stringify(patch.body));
  assert.equal(patch.body.entry.estimated, true);
  assert.equal(patch.body.entry.grams, 100);
  assert.equal(patch.body.entry.kcal, 160);

  mine = (await request('GET', '/api/state', athleteToken)).body;
  assert.equal((mine.athletes[0].foodLog || []).length, before + 2, 'le due voci confermate sono nel diario');
  const rows = (mine.athletes[0].foodLog || []).filter(function (entry) { return entry.estimated === true; });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].foodName, 'Pasta al pomodoro');
});
