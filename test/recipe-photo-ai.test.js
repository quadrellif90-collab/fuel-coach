'use strict';

/* Ricetta da una foto con l'assistente AI: dalla foto di una ricetta o di un
   piatto l'assistente propone nome, ingredienti con grammature, procedimento e
   una stima nutrizionale. È una bozza da controllare: nessuna ricetta entra nel
   ricettario senza revisione e i valori stimati restano marcati da verificare.
   La foto usa la chiave personale, non si conserva sul server e il registro
   tiene solo conteggi. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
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
const PROPOSAL = {
  name: 'Frittata di zucchine',
  servings: 2,
  ingredients: [
    { name: 'Uova', grams: 120, kcal: 168, p: 14, c: 1, fat: 12, confidence: 0.8 },
    { name: 'Zucchine', grams: 200, kcal: 34, p: 2.4, c: 6, fat: 0.6, confidence: 0.7 },
    { name: 'Parmigiano', grams: 30, kcal: 120, p: 10.5, c: 0, fat: 8.5, confidence: 0.7 }
  ],
  instructions: [
    'Taglia le zucchine e cuocile.',
    'Sbatti le uova con il parmigiano e unisci le zucchine.',
    'Cuoci la frittata in padella.'
  ],
  note: 'grammature stimate a occhio'
};

/* ---------------- funzione pura: messaggi e normalizzazione ---------------- */

test('buildRecipeMessages chiede una bozza JSON con ingredienti, procedimento e stime da verificare', function () {
  const messages = A.buildRecipeMessages({ image: IMAGE });
  assert.equal(messages.length, 2);
  assert.equal(messages[0].role, 'system');
  assert.match(messages[0].content, /JSON/);
  assert.match(messages[0].content, /conferma/);
  assert.match(messages[0].content, /verificare/i);
  assert.match(messages[0].content, /grams/);
  assert.match(messages[0].content, /instructions/);
  assert.match(messages[0].content, /confidence/);
  assert.ok(Array.isArray(messages[1].content));
  assert.equal(messages[1].content[0].type, 'text');
  assert.match(messages[1].content[0].text, /"name"/);
  assert.match(messages[1].content[0].text, /"servings"/);
  assert.match(messages[1].content[0].text, /"ingredients"/);
  assert.match(messages[1].content[0].text, /"instructions"/);
  assert.equal(messages[1].content[1].type, 'image_url');
  assert.equal(messages[1].content[1].image_url.url, IMAGE);
});

test('parseRecipeProposal normalizza nome, ingredienti, grammi, procedimento e stime senza inventare valori', function () {
  const parsed = A.parseRecipeProposal(JSON.stringify({
    name: 'Pasta al pomodoro',
    servings: 2,
    ingredients: [
      { name: 'Pasta', grams: 180, kcal: 290, p: 10, c: 52, fat: 5, confidence: 0.7 },
      { name: 'Passata', grams: 200, p: 3, c: 8, fat: 0.5, confidence: 0.6 },
      { name: 'Acqua', grams: 100, confidence: 0.9 },
      { name: 'Pasta', grams: 100, kcal: 100, p: 3, c: 20, fat: 1 },
      { name: 'x', grams: 50, kcal: 100 }
    ],
    instructions: [{ text: 'Cuoci la pasta.' }, 'Condisci con la passata.'],
    note: 'porzione stimata a occhio'
  }));
  assert.ok(parsed.value, parsed.error || 'bozza non valida');
  const value = parsed.value;
  assert.equal(value.name, 'Pasta al pomodoro');
  assert.equal(value.servings, 2);
  assert.equal(value.ingredients.length, 3, 'duplicati e voci senza nome non entrano');
  assert.equal(value.ingredients[0].grams, 180);
  assert.equal(value.ingredients[0].kcal, 290);
  assert.equal(value.ingredients[0].per100.kcal, 161.1);
  assert.equal(value.ingredients[0].confidence, 0.7);
  assert.equal(value.ingredients[1].kcal, 49, 'senza kcal si calcolano dai macro (4/4/9)');
  assert.equal(value.ingredients[2].name, 'Acqua');
  assert.equal(value.ingredients[2].kcal, null, 'i valori mancanti restano vuoti');
  assert.equal(value.ingredients[2].per100, null);
  assert.deepEqual(parsed.unknown, ['Acqua'], 'la voce senza macro si conta, non si inventa');
  assert.equal(value.instructions, 'Cuoci la pasta.\nCondisci con la passata.');
  assert.equal(value.steps.length, 2);
  assert.equal(value.note, 'porzione stimata a occhio');
  assert.equal(value.estimated, true);
  assert.equal(value.nutrition.kcal, 339);
  assert.equal(value.nutrition.p, 13);
  assert.equal(value.nutrition.c, 60);
  assert.equal(value.nutrition.fat, 5.5);
  assert.equal(value.nutrition.perServing.kcal, 170);
  assert.equal(value.nutrition.perServing.p, 6.5);
  assert.equal(value.nutrition.estimated, true);
  assert.equal(value.nutrition.incomplete, true, 'la voce senza macro rende la stima incompleta');
});

test('parseRecipeProposal accetta la risposta in un blocco di codice e rifiuta il resto', function () {
  const wrapped = 'Ecco la bozza:\n```json\n' + JSON.stringify({
    name: 'Porridge', servings: '4 porzioni',
    ingredients: [{ name: 'Avena', grams: 200, kcal: 760, p: 26, c: 132, fat: 14, confidence: 0.8 }],
    instructions: 'Cuoci l’avena con l’acqua.'
  }) + '\n```';
  const parsed = A.parseRecipeProposal(wrapped);
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.name, 'Porridge');
  assert.equal(parsed.value.servings, 4, 'le porzioni si leggono anche da «4 porzioni»');
  assert.equal(parsed.value.instructions, 'Cuoci l’avena con l’acqua.');
  assert.equal(parsed.value.nutrition.perServing.kcal, 190);
  assert.equal(parsed.value.nutrition.incomplete, false);

  const missingServings = A.parseRecipeProposal(JSON.stringify({
    name: 'Solo ingredienti',
    ingredients: [{ name: 'Mela', grams: 150, kcal: 80, p: 0.4, c: 21, fat: 0.3 }],
    instructions: ['Taglia la mela.']
  }));
  assert.ok(missingServings.value);
  assert.equal(missingServings.value.servings, null, 'senza porzioni non si inventano');
  assert.equal(missingServings.value.nutrition.perServing.kcal, 80, 'senza porzioni il totale è per una porzione');

  assert.ok(A.parseRecipeProposal('non è json').error);
  assert.ok(A.parseRecipeProposal(JSON.stringify({ ingredients: [{ name: 'Mela', grams: 100, kcal: 50 }], instructions: ['x'] })).error);
  assert.ok(A.parseRecipeProposal(JSON.stringify({ name: 'Senza ingredienti', instructions: ['Cuoci.'] })).error);
  assert.ok(A.parseRecipeProposal(JSON.stringify({ name: 'Senza procedimento', ingredients: [{ name: 'Mela', grams: 100, kcal: 50 }] })).error);
  assert.ok(A.parseRecipeProposal(JSON.stringify({ name: 'Grammi zero', ingredients: [{ name: 'Mela', grams: 0, kcal: 50 }], instructions: ['Cuoci.'] })).error);
});

/* ---------------- rotta: ruoli, chiave personale, nessun salvataggio ---------------- */

function routeBox(options) {
  const opts = options || {};
  const role = opts.role || 'atleta';
  const identity = opts.identity || (role === 'atleta' ? 'a1' : 'staff:' + role);
  const state = {
    aiProfiles: {},
    athletes: [{ id: 'a1', name: 'Anna', goal: 'gara', weight: 60 }],
    recipes: [],
    foods: [], schemes: []
  };
  if (opts.withKey) {
    state.aiProfiles[identity] = {
      keySealed: secrets.seal('sk-test-key-1234567890'),
      masked: '7890',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com/v1',
      updatedAt: 1
    };
  }
  const capture = { audits: [] };
  const ctx = {
    pathname: '/api/ai/recipe',
    req: { method: 'POST' },
    params: new URLSearchParams(),
    role: role,
    isStaff: role !== 'atleta',
    selfId: opts.selfId || 'a1',
    identity: identity,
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

test('la ricetta da foto usa la chiave personale, ammette atleta e nutrizione e non salva nessuna ricetta', async function () {
  const saved = process.env.FC_SECRET_KEY;
  try {
    process.env.FC_SECRET_KEY = '00'.repeat(32);

    const coach = routeBox({ role: 'coach', withKey: true, body: { image: IMAGE } });
    await aiRoutes.handle(coach.ctx);
    assert.equal(coach.capture.code, 403);
    assert.equal(coach.capture.body.code, 'ai-recipe-role');

    const off = routeBox({ body: { image: IMAGE } });
    await aiRoutes.handle(off.ctx);
    assert.equal(off.capture.code, 400);
    assert.equal(off.capture.body.code, 'ai-not-configured');
    assert.match(off.capture.body.error, /Profilo/);

    const empty = routeBox({ withKey: true, body: {} });
    await aiRoutes.handle(empty.ctx);
    assert.equal(empty.capture.code, 400);
    assert.equal(empty.capture.body.code, 'ai-recipe-empty');

    const badImage = routeBox({ withKey: true, body: { image: 'data:text/html;base64,AAAA' } });
    await aiRoutes.handle(badImage.ctx);
    assert.equal(badImage.capture.code, 400);
    assert.equal(badImage.capture.body.code, 'ai-recipe-image');

    const huge = routeBox({ withKey: true, body: { image: 'data:image/jpeg;base64,' + 'A'.repeat(A.MEAL_MAX_IMAGE_CHARS + 10) } });
    await aiRoutes.handle(huge.ctx);
    assert.equal(huge.capture.code, 400);
    assert.equal(huge.capture.body.code, 'ai-recipe-image');

    const ok = routeBox({ withKey: true, body: { image: IMAGE } });
    await withFetch(JSON.stringify(PROPOSAL), async function (calls) {
      await aiRoutes.handle(ok.ctx);
      assert.equal(ok.capture.code, 200, JSON.stringify(ok.capture.body));
      assert.equal(calls.length, 1);
      assert.match(calls[0].url, /\/chat\/completions$/);
      assert.match(calls[0].body, /image_url/);
      assert.match(calls[0].body, /data:image\/jpeg;base64,AAAA/);
      assert.doesNotMatch(calls[0].body, /sk-test-key-1234567890/, 'la chiave non entra nel corpo inviato');
      assert.match(String(calls[0].init.headers.Authorization || ''), /^Bearer sk-test-key/);
    });
    assert.equal(ok.capture.body.ok, true);
    assert.equal(ok.capture.body.name, 'Frittata di zucchine');
    assert.equal(ok.capture.body.servings, 2);
    assert.equal(ok.capture.body.ingredients.length, 3);
    assert.equal(ok.capture.body.ingredients[0].kcal, 168);
    assert.equal(ok.capture.body.ingredients[0].per100.kcal, 140);
    assert.equal(ok.capture.body.instructions, PROPOSAL.instructions.join('\n'));
    assert.equal(ok.capture.body.nutrition.kcal, 322);
    assert.equal(ok.capture.body.nutrition.perServing.kcal, 161);
    assert.equal(ok.capture.body.nutrition.estimated, true);
    assert.equal(ok.capture.body.estimated, true);
    assert.equal(ok.capture.body.note, 'grammature stimate a occhio');
    assert.equal(ok.capture.body.saved, undefined, 'nessun salvataggio da questa rotta');
    assert.equal(ok.state.recipes.length, 0, 'nessuna ricetta entra senza revisione');
    const audit = ok.capture.audits.find(function (row) { return row.action === 'ai.recipe'; });
    assert.ok(audit, 'la proposta si registra');
    assert.equal(audit.extra.ingredients, 3);
    assert.equal(audit.extra.photo, true);
    assert.doesNotMatch(JSON.stringify(audit), /Frittata|Uova|AAAA/, 'il registro non conserva testo né foto');

    const invalid = routeBox({ withKey: true, body: { image: IMAGE } });
    await withFetch('non è json', async function () { await aiRoutes.handle(invalid.ctx); });
    assert.equal(invalid.capture.code, 422);
    assert.equal(invalid.capture.body.code, 'ai-invalid-recipe');

    const nutri = routeBox({ role: 'nutrizionista', identity: 'nutri:1', withKey: true, body: { image: IMAGE } });
    await withFetch(JSON.stringify(PROPOSAL), async function () {
      await aiRoutes.handle(nutri.ctx);
      assert.equal(nutri.capture.code, 200, JSON.stringify(nutri.capture.body));
      assert.equal(nutri.state.recipes.length, 0);
    });
  } finally {
    if (saved === undefined) delete process.env.FC_SECRET_KEY;
    else process.env.FC_SECRET_KEY = saved;
  }
});

/* ---------------- interfaccia: foto, revisione, salvataggio stimato ---------------- */

const extrasSource = read('extras-recipes.js');

function round1(value) { return Math.round((Number(value) || 0) * 10) / 10; }

const UI_PROPOSAL = Object.assign({}, PROPOSAL, {
  ok: true,
  estimated: true,
  ingredients: PROPOSAL.ingredients.map(function (row) {
    return Object.assign({}, row, {
      per100: {
        kcal: round1(row.kcal / row.grams * 100),
        p: round1(row.p / row.grams * 100),
        c: round1(row.c / row.grams * 100),
        fat: round1(row.fat / row.grams * 100)
      }
    });
  })
});

function makePhotoUi(role) {
  const athlete = { id: 'a1', name: 'Rita', assignedRecipes: [] };
  const state = { athletes: [athlete], foods: [], recipes: [] };
  const listeners = { click: [], input: [], change: [] };
  const apiCalls = [];
  const toasts = [];
  const modal = { html: '', closed: 0 };
  const elements = {};
  const FC = {
    util: {
      api: function (method, url, payload) {
        apiCalls.push({ method: method, url: url, payload: payload });
        if (url === '/api/ai/recipe') return Promise.resolve(UI_PROPOSAL);
        if (url === '/api/recipes') {
          const created = Object.assign({
            id: 'r_new',
            visibility: role === 'atleta' ? 'private' : 'shared',
            ownerId: role === 'atleta' ? athlete.id : ''
          }, payload);
          state.recipes = state.recipes.concat([created]);
          return Promise.resolve({ ok: true, recipe: created, recipes: state.recipes });
        }
        return Promise.resolve({});
      },
      openModal: function (html) { modal.html = html; },
      closeModal: function () { modal.closed += 1; },
      num1: function (value) { return String(value); },
      confirmDialog: function () {}
    },
    getRole: function () { return role || 'atleta'; },
    getMe: function () {
      return { athleteId: athlete.id, permissions: role === 'atleta' ? [] : ['recipes:write'] };
    },
    getState: function () { return state; }
  };
  const X = {
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    state: function () { return state; },
    foodById: function () { return null; },
    byId: function (id) { return elements[id] || null; },
    athleteById: function (id) { return id === athlete.id ? athlete : null; },
    render: function () {},
    toast: function (message, isError) { toasts.push({ message: message, error: !!isError }); },
    today: function () { return '2026-12-27'; },
    dateLabel: function (date) { return String(date); }
  };
  const FakeFileReader = function () {
    this.readAsDataURL = function (file) {
      if (typeof this.onload === 'function') this.onload({ target: { result: file.dataUrl || IMAGE } });
    };
  };
  const FakeImage = function () {
    this.width = 800;
    this.height = 600;
    const self = this;
    Object.defineProperty(this, 'src', {
      set: function (value) {
        self._src = value;
        if (typeof self.onload === 'function') self.onload();
      }
    });
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function (tag) {
      if (tag !== 'canvas') return {};
      return {
        width: 0, height: 0,
        getContext: function () { return { drawImage: function () {} }; },
        toDataURL: function () { return IMAGE; }
      };
    }
  };
  const window = {
    FC: FC, FCX: X, FCRecipes: require('../recipes.js'),
    FCAthlete: { current: function () { return athlete; } }
  };
  vm.runInNewContext(extrasSource, {
    window: window, document: document, location: { origin: 'https://fuel-coach.example' },
    navigator: { userAgent: '' }, Promise: Promise, Date: Date, console: console,
    FileReader: FakeFileReader, Image: FakeImage
  });
  function click(act, attrs) {
    const values = attrs || {};
    for (const fn of listeners.click) {
      fn({
        preventDefault: function () {}, stopPropagation: function () {},
        target: {
          closest: function () {
            return {
              getAttribute: function (name) {
                if (name === 'data-act') return act;
                return values[name] == null ? null : values[name];
              }
            };
          }
        }
      });
    }
  }
  function change(target) {
    for (const fn of listeners.change) fn({ target: target });
  }
  function input(target) {
    for (const fn of listeners.input) fn({ target: target });
  }
  return { state: state, modal: modal, elements: elements, apiCalls: apiCalls, toasts: toasts, click: click, change: change, input: input, window: window };
}

test('la scheda Ricette offre «Da foto con l’AI», mostra la bozza da controllare e salva solo dopo conferma', async function () {
  const ui = makePhotoUi('atleta');
  assert.match(ui.window.FCRecipesView.athletePane(ui.state.athletes[0]), /data-act="x-recipe-photo"/);
  ui.click('x-recipe-photo');
  assert.match(ui.modal.html, /Ricetta da una foto/);
  assert.match(ui.modal.html, /id="xRecPhoto"/);
  assert.match(ui.modal.html, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(ui.modal.html, /data-act="x-recipe-photo-run"[^>]*disabled/, 'senza foto non si chiede la proposta');

  ui.change({
    id: 'xRecPhoto',
    hasAttribute: function () { return false; },
    value: '',
    files: [{ type: 'image/jpeg', size: 1200, name: 'frittata.jpg', dataUrl: IMAGE }]
  });
  assert.match(ui.modal.html, /Foto pronta: frittata\.jpg/);
  assert.match(ui.modal.html, /src="data:image\/jpeg;base64,AAAA"/);

  ui.elements.xPhotoRecTotal = { textContent: '' };
  ui.click('x-recipe-photo-run');
  assert.equal(ui.apiCalls.length, 1);
  assert.equal(ui.apiCalls[0].method, 'POST');
  assert.equal(ui.apiCalls[0].url, '/api/ai/recipe');
  assert.equal(ui.apiCalls[0].payload.image, IMAGE);
  await new Promise(function (resolve) { setTimeout(resolve, 0); });

  assert.equal(ui.state.recipes.length, 0, 'la bozza non entra nel ricettario da sola');
  assert.equal(ui.apiCalls.filter(function (call) { return call.url === '/api/recipes'; }).length, 0, 'senza conferma non si salva');
  assert.match(ui.modal.html, /Controlla la ricetta/);
  assert.match(ui.modal.html, /id="xPhotoRecName" value="Frittata di zucchine"/);
  assert.match(ui.modal.html, /id="xPhotoRecServings"[^>]*value="2"/);
  assert.match(ui.modal.html, /id="xPhotoName0"[^>]*value="Uova"/);
  assert.match(ui.modal.html, /id="xPhotoGrams0"[^>]*value="120"/);
  assert.match(ui.modal.html, /id="xPhotoKcal0"[^>]*value="168"/);
  assert.match(ui.modal.html, /confidenza 80%/);
  assert.match(ui.modal.html, /stimati da verificare/);
  assert.match(ui.modal.html, /Valori stimati da verificare\./);
  assert.match(ui.modal.html, /data-act="x-recipe-photo-save"/);
  assert.match(ui.modal.html, /Taglia le zucchine e cuocile\./);

  /* Correggere i grammi riscala i macro dalla base per 100 g della proposta. */
  ui.elements.xPhotoName0 = { value: 'Uova' };
  ui.elements.xPhotoGrams0 = { value: '120' };
  ui.elements.xPhotoKcal0 = { value: '168' };
  ui.elements.xPhotoP0 = { value: '14' };
  ui.elements.xPhotoC0 = { value: '1' };
  ui.elements.xPhotoFat0 = { value: '12' };
  ui.elements.xPhotoName1 = { value: 'Zucchine' };
  ui.elements.xPhotoGrams1 = { value: '200' };
  ui.elements.xPhotoKcal1 = { value: '34' };
  ui.elements.xPhotoP1 = { value: '2.4' };
  ui.elements.xPhotoC1 = { value: '6' };
  ui.elements.xPhotoFat1 = { value: '0.6' };
  ui.elements.xPhotoName2 = { value: 'Parmigiano' };
  ui.elements.xPhotoGrams2 = { value: '30' };
  ui.elements.xPhotoKcal2 = { value: '120' };
  ui.elements.xPhotoP2 = { value: '10.5' };
  ui.elements.xPhotoC2 = { value: '0' };
  ui.elements.xPhotoFat2 = { value: '8.5' };
  ui.elements.xPhotoRecServings = { value: '2' };
  ui.elements.xPhotoRecName = { value: 'Frittata di zucchine' };
  ui.elements.xPhotoRecMeal = { value: 'Pranzo' };
  ui.elements.xPhotoRecInstructions = { value: PROPOSAL.instructions.join('\n') };

  ui.elements.xPhotoGrams0 = { value: '240' };
  ui.input({ id: 'xPhotoGrams0', value: '240' });
  assert.equal(ui.elements.xPhotoKcal0.value, '336');
  assert.equal(ui.elements.xPhotoP0.value, '28.1');
  assert.equal(ui.elements.xPhotoC0.value, '1.9');
  assert.equal(ui.elements.xPhotoFat0.value, '24');
  ui.elements.xPhotoGrams0 = { value: '120' };
  ui.elements.xPhotoKcal0 = { value: '168' };
  ui.elements.xPhotoP0 = { value: '14' };
  ui.elements.xPhotoC0 = { value: '1' };
  ui.elements.xPhotoFat0 = { value: '12' };
  ui.input({ id: 'xPhotoRecServings', value: '2' });
  assert.match(ui.elements.xPhotoRecTotal.textContent, /322 kcal/);
  assert.match(ui.elements.xPhotoRecTotal.textContent, /per porzione 161 kcal/);
  assert.match(ui.elements.xPhotoRecTotal.textContent, /da verificare/);

  ui.click('x-recipe-photo-save');
  const saved = ui.apiCalls.filter(function (call) { return call.url === '/api/recipes'; })[0];
  assert.ok(saved, 'il salvataggio parte dopo la conferma');
  assert.equal(saved.method, 'POST');
  assert.equal(saved.payload.name, 'Frittata di zucchine');
  assert.equal(saved.payload.servings, 2);
  assert.equal(saved.payload.estimated, true);
  assert.equal(saved.payload.source.type, 'ai-foto');
  assert.ok(saved.payload.tags.indexOf('stimata') >= 0);
  assert.ok(saved.payload.tags.indexOf('da verificare') >= 0);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.payload.ingredients[0])), {
    foodId: '', name: 'Uova', grams: 120, per: 100, kcal: 140, p: 11.7, c: 0.8, fat: 10
  });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  assert.equal(ui.state.recipes.length, 1);
  assert.equal(ui.modal.closed, 1);
  assert.ok(ui.toasts.some(function (row) { return /stimati da verificare/.test(row.message); }));
  const pane = ui.window.FCRecipesView.athletePane(ui.state.athletes[0]);
  assert.match(pane, /Valori nutrizionali stimati dall’assistente AI: da verificare\./);
});

test('la pagina della ricetta da foto è collegata a modulo, rotta, stile e versione', function () {
  assert.match(extrasSource, /data-act="x-recipe-photo"/);
  assert.match(extrasSource, /Da foto con l’AI/);
  assert.match(extrasSource, /id="xRecPhoto"/);
  assert.match(extrasSource, /api\('POST', '\/api\/ai\/recipe', \{ image: s\.photo \}\)/);
  assert.match(extrasSource, /accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(extrasSource, /stimati da verificare/);
  assert.match(extrasSource, /estimated: true/);
  assert.match(extrasSource, /type: 'ai-foto'/);
  assert.match(extrasSource, /function photoRecipeModal\(/);
  assert.match(extrasSource, /function photoRecipeReviewModal\(/);
  assert.match(extrasSource, /function photoRecipeSave\(/);
  assert.match(extrasSource, /data-act="x-recipe-photo-save"/);
  assert.match(extrasSource, /Valori nutrizionali stimati dall’assistente AI: da verificare\./);

  const server = read('server.js');
  assert.match(server, /estimated: input\.estimated === true/);
  assert.match(server, /estimated: recipe\.estimated === true/);
  const ai = read('ai.js');
  assert.match(ai, /RECIPE_PROMPT_VERSION = 'recipe-1'/);
  assert.match(ai, /function buildRecipeMessages\(input\)/);
  assert.match(ai, /function parseRecipeProposal\(value\)/);
  const routes = read('routes/ai.js');
  assert.match(routes, /path === '\/api\/ai\/recipe' && method === 'POST'/);
  assert.match(routes, /ai-invalid-recipe/);
  assert.match(read('audit/MATRIX.md'), /\/api\/ai\/recipe/);
});

/* ---------------- HTTP: fornitore finto, revisione e salvataggio marcato ---------------- */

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

test('HTTP: ricetta da foto, bozza non salvata, conferma con valori stimati da verificare', { timeout: 120000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-recipe-photo-'));
  const shim = path.join(directory, 'llm-shim.js');
  const replyFile = path.join(directory, 'llm-reply.txt');
  const countFile = path.join(directory, 'llm-count.txt');
  const bodyFile = path.join(directory, 'llm-body.txt');
  fs.writeFileSync(shim, PROVIDER_SHIM);
  fs.writeFileSync(replyFile, JSON.stringify(PROPOSAL));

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
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    return result.body.token;
  }

  const coach = await login('coach');
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];
  await request('POST', '/api/code', coach, { id: athlete.id, code: pass });
  const athleteToken = await login(state.auth[athlete.id].user);

  /* Il coach non scrive il ricettario: la proposta da foto resta a chi ha la nutrizione e all'atleta. */
  const staff = await request('POST', '/api/ai/recipe', coach, { image: IMAGE });
  assert.equal(staff.status, 403);
  assert.equal(staff.body.code, 'ai-recipe-role');
  assert.equal(fs.existsSync(countFile), false, 'senza permesso il fornitore non si chiama');

  /* Senza la chiave personale la proposta non parte e il fornitore non si chiama. */
  const off = await request('POST', '/api/ai/recipe', athleteToken, { image: IMAGE });
  assert.equal(off.status, 400);
  assert.equal(off.body.code, 'ai-not-configured');
  assert.equal(fs.existsSync(countFile), false);

  const savedKey = await request('POST', '/api/ai/key', athleteToken, {
    apiKey: 'sk-prova-1234567890', baseUrl: 'https://llm.test/v1', model: 'gpt-4o-mini'
  });
  assert.equal(savedKey.status, 200, JSON.stringify(savedKey.body));
  assert.equal(savedKey.body.status.configured, true);

  const before = ((await request('GET', '/api/recipes', athleteToken)).body.recipes || []).length;

  const proposal = await request('POST', '/api/ai/recipe', athleteToken, { image: IMAGE });
  assert.equal(proposal.status, 200, JSON.stringify(proposal.body));
  assert.equal(proposal.body.name, 'Frittata di zucchine');
  assert.equal(proposal.body.servings, 2);
  assert.equal(proposal.body.ingredients.length, 3);
  assert.equal(proposal.body.ingredients[0].name, 'Uova');
  assert.equal(proposal.body.ingredients[0].grams, 120);
  assert.equal(proposal.body.ingredients[0].kcal, 168);
  assert.equal(proposal.body.ingredients[0].per100.kcal, 140);
  assert.equal(proposal.body.estimated, true);
  assert.equal(proposal.body.nutrition.kcal, 322);
  assert.equal(proposal.body.nutrition.perServing.kcal, 161);
  assert.equal(proposal.body.nutrition.estimated, true);
  assert.equal(proposal.body.nutrition.incomplete, false);
  assert.equal(proposal.body.instructions, PROPOSAL.instructions.join('\n'));
  assert.equal(proposal.body.note, 'grammature stimate a occhio');
  assert.equal(proposal.body.saved, undefined, 'la rotta non salva');
  const sent = fs.readFileSync(bodyFile, 'utf8');
  assert.match(sent, /image_url/);
  assert.match(sent, /data:image\/jpeg;base64,AAAA/);
  assert.doesNotMatch(sent, /sk-prova-1234567890/, 'la chiave resta nell’intestazione, non nel corpo');

  assert.equal(((await request('GET', '/api/recipes', athleteToken)).body.recipes || []).length, before,
    'senza conferma nessuna ricetta entra nel ricettario');

  /* La scheda Ricette converte le porzioni nella base per 100 g del ricettario
     e salva solo dopo la revisione, con il segno dei valori stimati. */
  const ingredients = proposal.body.ingredients.map(function (row) {
    return {
      foodId: '',
      name: row.name,
      grams: row.grams,
      per: 100,
      kcal: Math.round(row.kcal / row.grams * 1000) / 10,
      p: Math.round(row.p / row.grams * 1000) / 10,
      c: Math.round(row.c / row.grams * 1000) / 10,
      fat: Math.round(row.fat / row.grams * 1000) / 10
    };
  });
  const stored = await request('POST', '/api/recipes', athleteToken, {
    name: proposal.body.name,
    meal: 'Pranzo',
    ingredients: ingredients,
    instructions: proposal.body.instructions,
    servings: proposal.body.servings,
    tags: ['stimata', 'da verificare'],
    estimated: true,
    source: { type: 'ai-foto', label: 'Stimata da foto con l’assistente AI' }
  });
  assert.equal(stored.status, 200, JSON.stringify(stored.body));
  assert.equal(stored.body.recipe.estimated, true);
  assert.equal(stored.body.recipe.visibility, 'private');
  assert.equal(stored.body.recipe.source.type, 'ai-foto');
  assert.equal(stored.body.recipe.ingredients[0].per, 100);
  assert.equal(stored.body.recipe.ingredients[0].kcal, 140);
  assert.equal(stored.body.recipe.macros.kcal, 322);
  assert.equal(stored.body.recipe.macros.perServing.kcal, 161);
  assert.equal(((await request('GET', '/api/recipes', athleteToken)).body.recipes || []).length, before + 1);

  /* Anche modificando la ricetta il segno «stimata, da verificare» resta. */
  const edited = await request('PUT', '/api/recipes', athleteToken, {
    id: stored.body.recipe.id, name: 'Frittata corretta'
  });
  assert.equal(edited.status, 200, JSON.stringify(edited.body));
  assert.equal(edited.body.recipe.estimated, true);
  assert.equal(edited.body.recipe.name, 'Frittata corretta');
});
