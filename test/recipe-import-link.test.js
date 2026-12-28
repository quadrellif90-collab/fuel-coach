'use strict';

/* Importazione di una ricetta da link: il server legge la pagina (schema.org
   ld+json o microdata), restituisce una bozza con ingredienti, procedimento e
   immagine e segnala i possibili allergeni senza dichiarare la ricetta sicura.
   Nulla entra nell'archivio finché l'utente non conferma e salva. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const RI = require('../recipe-import.js');

const root = path.join(__dirname, '..');
const BASE = 'https://ricette.example.it';

/* ---------------- funzione pura: estrazione ---------------- */

function jsonLdPage(data) {
  return '<!doctype html><html><head><script type="application/ld+json">' +
    JSON.stringify(data) + '</script></head><body><h1>Ricetta</h1></body></html>';
}

const RECIPE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: 'Una pagina' },
    {
      '@type': ['Recipe', 'Thing'],
      name: 'Pasta al pomodoro',
      recipeYield: '4 porzioni',
      image: { '@type': 'ImageObject', url: '/img/pasta.jpg' },
      recipeIngredient: [
        '200 g di pasta',
        '400 g di passata di pomodoro',
        '30 g di parmigiano',
        '2 cucchiai di olio extravergine di oliva',
        '1 pizzico di sale'
      ],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Cuoci la pasta in acqua salata.' },
        { '@type': 'HowToStep', text: 'Scalda la passata con l’olio e condisci.' }
      ]
    }
  ]
};

const MICRODATA_PAGE = '<!doctype html><html><body><article itemscope itemtype="https://schema.org/Recipe">' +
  '<h1 itemprop="name">Frittata di zucchine</h1>' +
  '<span itemprop="recipeYield">2 porzioni</span>' +
  '<img itemprop="image" src="/img/frittata.jpg" alt="Frittata">' +
  '<ul>' +
    '<li itemprop="recipeIngredient">4 uova</li>' +
    '<li itemprop="recipeIngredient">200 g di zucchine</li>' +
    '<li itemprop="recipeIngredient">30 g di parmigiano</li>' +
  '</ul>' +
  '<div itemprop="recipeInstructions"><ol>' +
    '<li itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep"><span itemprop="text">Taglia le zucchine e cuocile in padella.</span></li>' +
    '<li itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep"><span itemprop="text">Sbatti le uova con il parmigiano e unisci le zucchine.</span></li>' +
  '</ol></div>' +
  '<div itemprop="author" itemscope itemtype="https://schema.org/Person"><span itemprop="name">Cuoco</span></div>' +
  '</article></body></html>';

test('ld+json: estrae nome, porzioni, ingredienti, procedimento e immagine', function () {
  const extracted = RI.extractRecipe(jsonLdPage(RECIPE_JSON_LD), BASE + '/pasta');
  assert.ok(extracted, 'la ricetta ld+json si legge');
  assert.equal(extracted.name, 'Pasta al pomodoro');
  assert.equal(extracted.servings, 4);
  assert.equal(extracted.image, BASE + '/img/pasta.jpg');
  assert.equal(extracted.ingredients.length, 5);
  assert.match(extracted.instructions, /Cuoci la pasta in acqua salata\./);
  assert.match(extracted.instructions, /Scalda la passata con l’olio e condisci\./);
  assert.equal(extracted.instructions.split('\n').length, 2, 'i passi restano separati');
});

test('microdata: estrae la ricetta, ignora il nome dell’autore e risolve l’immagine', function () {
  const extracted = RI.extractRecipe(MICRODATA_PAGE, BASE + '/frittata');
  assert.ok(extracted, 'la ricetta microdata si legge');
  assert.equal(extracted.name, 'Frittata di zucchine');
  assert.equal(extracted.servings, 2);
  assert.equal(extracted.image, BASE + '/img/frittata.jpg');
  assert.deepEqual(extracted.ingredients, ['4 uova', '200 g di zucchine', '30 g di parmigiano']);
  assert.match(extracted.instructions, /Taglia le zucchine/);
  assert.match(extracted.instructions, /Sbatti le uova/);
  assert.doesNotMatch(extracted.instructions, /Cuoco/);
});

test('microdata: legge anche meta, content e passi in testo semplice', function () {
  const html = '<div itemscope itemtype="http://schema.org/Recipe">' +
    '<meta itemprop="name" content="Zuppa di ceci">' +
    '<meta itemprop="recipeYield" content="Per 3 persone">' +
    '<meta itemprop="image" content="https://cdn.example.it/zuppa.webp">' +
    '<p itemprop="recipeIngredient">250 g di ceci</p>' +
    '<p itemprop="recipeInstructions">Cuoci i ceci.</p>' +
    '<p itemprop="recipeInstructions">Frulla metà della zuppa.</p>' +
    '</div>';
  const extracted = RI.extractRecipe(html, BASE + '/zuppa');
  assert.equal(extracted.name, 'Zuppa di ceci');
  assert.equal(extracted.servings, 3);
  assert.equal(extracted.image, 'https://cdn.example.it/zuppa.webp');
  assert.deepEqual(extracted.ingredients, ['250 g di ceci']);
  assert.equal(extracted.instructions, 'Cuoci i ceci.\nFrulla metà della zuppa.');
});

test('senza dati strutturati non si inventa una ricetta', function () {
  assert.equal(RI.extractRecipe('<html><body>Niente qui</body></html>', BASE), null);
  assert.equal(RI.extractRecipe('', BASE), null);
  assert.equal(RI.extractRecipe('<script type="application/ld+json">{rotto</script>', BASE), null);
  assert.equal(RI.extractRecipe(jsonLdPage({ '@type': 'WebPage', name: 'Solo pagina' }), BASE), null);
});

test('i campi mancanti restano vuoti e le porzioni si leggono solo se dichiarate', function () {
  const extracted = RI.extractRecipe(jsonLdPage({ '@type': 'Recipe', name: 'Solo il nome' }), BASE + '/x');
  assert.equal(extracted.name, 'Solo il nome');
  assert.equal(extracted.servings, null);
  assert.deepEqual(extracted.ingredients, []);
  assert.equal(extracted.instructions, '');
  assert.equal(extracted.image, '');
  assert.equal(RI.parseServings('4 porzioni'), 4);
  assert.equal(RI.parseServings('Per 2 persone'), 2);
  assert.equal(RI.parseServings('4-6'), 4);
  assert.equal(RI.parseServings('quante ne vuoi'), null);
  assert.equal(RI.parseServings(25), 20);
  assert.equal(RI.parseServings(''), null);
});

/* ---------------- funzione pura: ingredienti, bozza, allergeni ---------------- */

test('le righe di ingrediente diventano nome e grammi con unità note o stime dichiarate', function () {
  assert.deepEqual(RI.parseIngredient('200 g di farina'), { name: 'farina', grams: 200 });
  assert.deepEqual(RI.parseIngredient('1 kg di patate'), { name: 'patate', grams: 1000 });
  assert.deepEqual(RI.parseIngredient('2 cucchiai di olio'), { name: 'olio', grams: 30 });
  assert.deepEqual(RI.parseIngredient('1 cucchiaino di sale'), { name: 'sale', grams: 5 });
  assert.deepEqual(RI.parseIngredient('2 uova'), { name: 'uova', grams: 200 });
  assert.deepEqual(RI.parseIngredient('sale q.b.'), { name: 'sale q.b.', grams: 1 });
  assert.deepEqual(RI.parseIngredient('farina 200'), { name: 'farina', grams: 200 });
  assert.deepEqual(RI.parseIngredient('farina 00 250 g'), { name: 'farina 00', grams: 250 });
  assert.equal(RI.parseIngredient(''), null);
});

test('la bozza dichiara gli allergeni probabili e non promette mai sicurezza', function () {
  const extracted = RI.extractRecipe(jsonLdPage(RECIPE_JSON_LD), BASE + '/pasta');
  const draft = RI.buildDraft(extracted, { sourceUrl: BASE + '/pasta' });
  assert.equal(draft.name, 'Pasta al pomodoro');
  assert.equal(draft.servings, 4);
  assert.deepEqual(draft.ingredients[0], { name: 'pasta', grams: 200 });
  assert.equal(draft.image, BASE + '/img/pasta.jpg');
  assert.deepEqual(draft.source, { type: 'link', label: 'ricette.example.it', url: BASE + '/pasta' });
  const allergens = draft.allergens.map(function (row) { return row.allergen; });
  assert.ok(allergens.indexOf('glutine') >= 0, 'la pasta segnala il glutine');
  assert.ok(allergens.indexOf('lattosio') >= 0, 'il parmigiano segnala il lattosio');
  const glutine = draft.allergens.find(function (row) { return row.allergen === 'glutine'; });
  assert.ok(glutine.ingredients.some(function (line) { return /pasta/.test(line); }));
  assert.match(draft.allergenNotice, /non è una dichiarazione di sicurezza/);
  assert.match(draft.allergenNotice, /verifica etichette/);
  assert.doesNotMatch(draft.allergenNotice, /sicura al 100|senza allergeni/i);
});

test('senza allergeni riconosciuti lo dice e non dichiara la ricetta sicura', function () {
  const allergens = RI.detectAllergens(['200 g di zucchine', '1 mela']);
  assert.deepEqual(allergens, []);
  const notice = RI.allergenNotice(allergens);
  assert.match(notice, /Nessun allergene riconosciuto/);
  assert.match(notice, /non dichiara la ricetta sicura/);
  const flagged = RI.detectAllergens(['4 uova', '200 g di salmone', '30 g di mandorle', 'salsa di soia']);
  const names = flagged.map(function (row) { return row.allergen; });
  assert.ok(names.indexOf('uova') >= 0);
  assert.ok(names.indexOf('pesce') >= 0);
  assert.ok(names.indexOf('frutta a guscio') >= 0);
  assert.ok(names.indexOf('soia') >= 0);
  assert.equal(RI.detectAllergens(['1 nuovo formato di pasta']).some(function (row) {
    return row.allergen === 'uova';
  }), false, '«nuovo» non è un uovo');
});

/* ---------------- indirizzi: solo siti pubblici in https ---------------- */

test('l’indirizzo deve essere https di un sito pubblico, non una rete privata', function () {
  assert.equal(RI.normalizeUrl('https://ricette.example.it/pasta').url.href, 'https://ricette.example.it/pasta');
  assert.equal(RI.normalizeUrl('ricette.example.it/pasta').url.href, 'https://ricette.example.it/pasta');
  assert.match(RI.normalizeUrl('http://ricette.example.it/pasta').error, /https/);
  assert.match(RI.normalizeUrl('ftp://ricette.example.it/pasta').error, /https/);
  assert.ok(RI.normalizeUrl('https://localhost/pasta').error);
  assert.ok(RI.normalizeUrl('https://127.0.0.1/pasta').error);
  assert.ok(RI.normalizeUrl('https://[::1]/pasta').error);
  assert.ok(RI.normalizeUrl('https://192.168.1.5/pasta').error);
  assert.ok(RI.normalizeUrl('https://utente:segreto@ricette.example.it/pasta').error);
  assert.ok(RI.normalizeUrl('https://stampante.local/pasta').error);
  assert.ok(RI.normalizeUrl('').error);
  assert.ok(RI.normalizeUrl('javascript:alert(1)').error);
  assert.equal(RI.isPrivateAddress('10.0.0.5'), true);
  assert.equal(RI.isPrivateAddress('172.16.3.4'), true);
  assert.equal(RI.isPrivateAddress('192.168.1.1'), true);
  assert.equal(RI.isPrivateAddress('127.0.0.1'), true);
  assert.equal(RI.isPrivateAddress('169.254.1.1'), true);
  assert.equal(RI.isPrivateAddress('::1'), true);
  assert.equal(RI.isPrivateAddress('fc00::1'), true);
  assert.equal(RI.isPrivateAddress('93.184.216.34'), false);
  assert.equal(RI.isPrivateAddress('2001:4860:4860::8888'), false);
});

function fakeResponse(body, options) {
  const opts = options || {};
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = new Headers(opts.headers || {});
  return new Response(text, { status: opts.status || 200, headers: headers });
}

test('il lettore segue solo host pubblici, con redirect manuali e tetto di peso', async function () {
  const calls = [];
  const fetcher = async function (url, options) {
    calls.push({ url: url, redirect: options.redirect });
    if (url === BASE + '/redirect') return new Response('', { status: 302, headers: { Location: BASE + '/pasta' } });
    if (url === BASE + '/pasta') return fakeResponse(jsonLdPage(RECIPE_JSON_LD), { headers: { 'Content-Type': 'text/html' } });
    if (url === BASE + '/img/pasta.jpg') return new Response(Buffer.from('89504e47', 'hex'), { status: 200, headers: { 'Content-Type': 'image/jpeg' } });
    if (url === BASE + '/vuota') return fakeResponse('<html></html>', { headers: { 'Content-Type': 'text/html' } });
    if (url === BASE + '/errore') return fakeResponse('ko', { status: 500, headers: { 'Content-Type': 'text/html' } });
    return fakeResponse('', { status: 404, headers: { 'Content-Type': 'text/html' } });
  };
  const resolver = async function () { return [{ address: '93.184.216.34', family: 4 }]; };
  const draft = await RI.fetchRecipePage('https://ricette.example.it/redirect', { fetcher: fetcher, resolver: resolver });
  assert.equal(draft.name, 'Pasta al pomodoro');
  assert.equal(draft.ingredients[0].name, 'pasta');
  assert.equal(draft.source.url, BASE + '/pasta');
  assert.ok(calls.every(function (call) { return call.redirect === 'manual'; }), 'i redirect si leggono a mano');
  assert.ok(draft.imagePreview && draft.imagePreview.indexOf('data:image/jpeg;base64,') === 0, 'anteprima immagine come data URL');

  await assert.rejects(RI.fetchRecipePage('https://ricette.example.it/vuota', { fetcher: fetcher, resolver: resolver }), function (error) {
    return error.code === 'recipe-not-found' && error.status === 422;
  });
  await assert.rejects(RI.fetchRecipePage('https://ricette.example.it/errore', { fetcher: fetcher, resolver: resolver }), function (error) {
    return error.code === 'recipe-fetch' && error.status === 502;
  });
  await assert.rejects(RI.fetchRecipePage('https://ricette.example.it/pasta', { fetcher: fetcher, resolver: resolver, maxBytes: 20 }), function (error) {
    return error.code === 'recipe-too-large' && error.status === 413;
  });

  const privateCalls = [];
  const privateResolver = async function () { return [{ address: '10.1.2.3', family: 4 }]; };
  await assert.rejects(RI.fetchRecipePage('https://ricette.example.it/pasta', {
    fetcher: async function (url) { privateCalls.push(url); return fakeResponse(''); },
    resolver: privateResolver
  }), function (error) { return error.code === 'recipe-url' && error.status === 400; });
  assert.equal(privateCalls.length, 0, 'un host privato non viene nemmeno chiamato');

  const redirectCalls = [];
  await assert.rejects(RI.fetchRecipePage('https://ricette.example.it/pasta', {
    fetcher: async function (url) {
      redirectCalls.push(url);
      if (url === BASE + '/pasta') return new Response('', { status: 302, headers: { Location: 'https://127.0.0.1/segreta' } });
      return fakeResponse('');
    },
    resolver: resolver
  }), function (error) { return error.code === 'recipe-url'; });
  assert.equal(redirectCalls.length, 1, 'il redirect verso un IP non viene seguito');
});

/* ---------------- interfaccia: controllo prima di salvare ---------------- */

const extrasSource = fs.readFileSync(path.join(root, 'extras-recipes.js'), 'utf8');
const serverSource = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

const UI_DRAFT = {
  name: 'Pasta al pomodoro',
  servings: 4,
  ingredients: [{ name: 'pasta', grams: 200 }, { name: 'parmigiano', grams: 30 }],
  instructions: 'Cuoci la pasta.\nCondisci.',
  image: 'https://ricette.example.it/img/pasta.jpg',
  imagePreview: 'data:image/png;base64,iVBORw0KGgo=',
  source: { type: 'link', label: 'ricette.example.it', url: 'https://ricette.example.it/pasta' },
  allergens: [{ allergen: 'glutine', ingredients: ['200 g di pasta'] }, { allergen: 'lattosio', ingredients: ['30 g di parmigiano'] }],
  allergenNotice: 'Segnalazione automatica dai nomi degli ingredienti: non è una dichiarazione di sicurezza — verifica etichette, contaminazioni e fonte.'
};

function linkUi(role) {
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
        if (url === '/api/recipes/import-link') return Promise.resolve({ ok: true, draft: UI_DRAFT });
        if (url === '/api/recipes') {
          const created = Object.assign({ id: 'r_new', visibility: role === 'atleta' ? 'private' : 'shared' }, payload);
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
    getMe: function () { return { athleteId: athlete.id, permissions: [] }; },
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
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; }
  };
  const window = {
    FC: FC, FCX: X, FCRecipes: require('../recipes.js'),
    FCAthlete: { current: function () { return athlete; } }
  };
  vm.runInNewContext(extrasSource, {
    window: window, document: document, location: { origin: 'https://fuel-coach.example' },
    navigator: { userAgent: '' }, Promise: Promise, Date: Date, console: console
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
  return { state: state, modal: modal, elements: elements, apiCalls: apiCalls, toasts: toasts, click: click, window: window };
}

test('la scheda Ricette offre «Importa da link» e il controllo prima di salvare', async function () {
  const ui = linkUi('atleta');
  assert.match(ui.window.FCRecipesView.athletePane(ui.state.athletes[0]), /data-act="x-recipe-link"/);
  ui.click('x-recipe-link');
  assert.match(ui.modal.html, /Importa una ricetta da link/);
  assert.match(ui.modal.html, /id="xImpUrl"/);
  assert.match(ui.modal.html, /data-act="x-imp-fetch"/);

  ui.elements.xImpUrl = { value: 'https://ricette.example.it/pasta' };
  ui.click('x-imp-fetch');
  assert.equal(ui.apiCalls[0].url, '/api/recipes/import-link');
  assert.equal(ui.apiCalls[0].method, 'POST');
  assert.equal(ui.apiCalls[0].payload.url, 'https://ricette.example.it/pasta');
  await new Promise(function (resolve) { setTimeout(resolve, 0); });

  assert.equal(ui.state.recipes.length, 0, 'la bozza non entra nell’archivio da sola');
  assert.equal(ui.apiCalls.filter(function (call) { return call.url === '/api/recipes'; }).length, 0, 'senza conferma non si salva');
  assert.match(ui.modal.html, /Controlla la ricetta/);
  assert.match(ui.modal.html, /id="xImpName"[^>]*value="Pasta al pomodoro"/);
  assert.match(ui.modal.html, /id="xImpServings"[^>]*value="4"/);
  assert.match(ui.modal.html, /id="xImpIngredients"[^>]*>pasta 200\nparmigiano 30</);
  assert.match(ui.modal.html, /Cuoci la pasta\./);
  assert.match(ui.modal.html, /src="data:image\/png;base64,iVBORw0KGgo="/);
  assert.match(ui.modal.html, /Possibili allergeni:/);
  assert.match(ui.modal.html, /glutine \(200 g di pasta\)/);
  assert.match(ui.modal.html, /lattosio/);
  assert.match(ui.modal.html, /non è una dichiarazione di sicurezza/);
  assert.match(ui.modal.html, /data-act="x-imp-save"/);

  ui.elements.xImpName = { value: 'Pasta al pomodoro' };
  ui.elements.xImpMeal = { value: 'Pranzo' };
  ui.elements.xImpServings = { value: '4' };
  ui.elements.xImpImage = { value: 'https://ricette.example.it/img/pasta.jpg' };
  ui.elements.xImpIngredients = { value: 'pasta 200\nparmigiano 30' };
  ui.elements.xImpInstructions = { value: 'Cuoci la pasta.\nCondisci.' };
  ui.click('x-imp-save');
  const saved = ui.apiCalls.filter(function (call) { return call.url === '/api/recipes'; })[0];
  assert.ok(saved, 'il salvataggio parte dopo la conferma');
  assert.equal(saved.method, 'POST');
  assert.equal(saved.payload.name, 'Pasta al pomodoro');
  assert.equal(saved.payload.servings, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.payload.ingredients)), [
    { foodId: '', name: 'pasta', grams: 200 },
    { foodId: '', name: 'parmigiano', grams: 30 }
  ]);
  assert.equal(saved.payload.image, 'https://ricette.example.it/img/pasta.jpg');
  assert.deepEqual(JSON.parse(JSON.stringify(saved.payload.source)), { type: 'link', label: 'ricette.example.it', url: 'https://ricette.example.it/pasta' });
  await new Promise(function (resolve) { setTimeout(resolve, 0); });
  assert.equal(ui.state.recipes.length, 1);
  assert.equal(ui.modal.closed, 1);
  assert.equal(ui.window.FCRecipesView.athletePane(ui.state.athletes[0]).includes('Crea una ricetta'), true);
});

test('la pagina di importazione è collegata a modulo, rotta, stile e versione', function () {
  assert.match(extrasSource, /data-act="x-recipe-link"/);
  assert.match(extrasSource, /api\('POST', '\/api\/recipes\/import-link', \{ url: url \}\)/);
  assert.match(extrasSource, /Possibili allergeni/);
  assert.match(extrasSource, /non dichiara la ricetta sicura/);
  assert.match(extrasSource, /recipe-photo/);
  assert.match(serverSource, /pathname === '\/api\/recipes\/import-link' && req\.method === 'POST'/);
  assert.match(serverSource, /recipeImportBook\.fetchRecipePage\(body\.url\)/);
  assert.match(serverSource, /img-src 'self' data: https:/);
  assert.match(serverSource, /image: \(function \(\)/);
  assert.match(fs.readFileSync(path.join(root, 'package.json'), 'utf8'), /recipe-import\.js/);
  assert.match(fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8'), /recipe-import\.js/);
  assert.match(fs.readFileSync(path.join(root, 'audit', 'MATRIX.md'), 'utf8'), /import-link/);
  assert.match(fs.readFileSync(path.join(root, 'app.css'), 'utf8'), /\.recipe-photo\{/);
});

/* ---------------- HTTP: rotta vera con pagina finta ---------------- */

const SHIM = `
'use strict';
const fs = require('node:fs');
const dns = require('node:dns');
dns.promises.lookup = async function () { return [{ address: '93.184.216.34', family: 4 }]; };
const realFetch = globalThis.fetch;
const recipe = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebPage', name: 'Pagina' },
    {
      '@type': 'Recipe',
      name: 'Pasta al pomodoro',
      recipeYield: '4 porzioni',
      image: 'https://ricette.example.it/immagine.png',
      recipeIngredient: ['200 g di pasta', '400 g di passata di pomodoro', '30 g di parmigiano'],
      recipeInstructions: [
        { '@type': 'HowToStep', text: 'Cuoci la pasta in acqua salata.' },
        { '@type': 'HowToStep', text: 'Condisci con passata e parmigiano.' }
      ]
    }
  ]
};
const jsonLdHtml = '<!doctype html><html><head><script type="application/ld+json">' + JSON.stringify(recipe) + '</script></head><body><h1>Pasta</h1></body></html>';
const microdataHtml = '<!doctype html><html><body><article itemscope itemtype="https://schema.org/Recipe">' +
  '<h1 itemprop="name">Frittata di zucchine</h1>' +
  '<span itemprop="recipeYield">2 porzioni</span>' +
  '<img itemprop="image" src="/immagine.png" alt="Frittata">' +
  '<ul><li itemprop="recipeIngredient">4 uova</li><li itemprop="recipeIngredient">200 g di zucchine</li><li itemprop="recipeIngredient">30 g di parmigiano</li></ul>' +
  '<div itemprop="recipeInstructions"><p>Taglia le zucchine e cuocile.</p><p>Sbatti le uova con il parmigiano.</p></div>' +
  '<div itemprop="author" itemscope itemtype="https://schema.org/Person"><span itemprop="name">Cuoco</span></div>' +
  '</article></body></html>';
globalThis.fetch = async function recipeFetch(target, options) {
  const url = String((target && target.url) || target);
  if (url.indexOf('https://ricette.example.it/') !== 0) return realFetch(target, options);
  const count = Number(fs.existsSync(process.env.FC_QA_RECIPE_COUNT) ? fs.readFileSync(process.env.FC_QA_RECIPE_COUNT, 'utf8') : 0) || 0;
  fs.writeFileSync(process.env.FC_QA_RECIPE_COUNT, String(count + 1));
  fs.appendFileSync(process.env.FC_QA_RECIPE_URL, url + '\\n');
  if (options && options.redirect !== 'manual') throw new Error('redirect non manuale');
  if (url === 'https://ricette.example.it/pasta') return new Response(jsonLdHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  if (url === 'https://ricette.example.it/frittata') return new Response(microdataHtml, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  if (url === 'https://ricette.example.it/immagine.png') return new Response(Buffer.from('89504e470d0a1a0a', 'hex'), { status: 200, headers: { 'Content-Type': 'image/png' } });
  if (url === 'https://ricette.example.it/redirect') return new Response('', { status: 302, headers: { Location: 'https://ricette.example.it/pasta' } });
  if (url === 'https://ricette.example.it/privato') return new Response('', { status: 302, headers: { Location: 'https://127.0.0.1/segreta' } });
  if (url === 'https://ricette.example.it/senza') return new Response('<html><body>Solo testo</body></html>', { status: 200, headers: { 'Content-Type': 'text/html' } });
  if (url === 'https://ricette.example.it/errore') return new Response('ko', { status: 500, headers: { 'Content-Type': 'text/html' } });
  return new Response('non trovata', { status: 404, headers: { 'Content-Type': 'text/html' } });
};
`;

test('HTTP: import-link restituisce la bozza, non salva da sola e rispetta ruoli e errori', { timeout: 90000 }, async function (t) {
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, 'artifacts', 'recipe-link-'));
  const shim = path.join(dir, 'recipe-shim.js');
  const countFile = path.join(dir, 'recipe-count.txt');
  const urlFile = path.join(dir, 'recipe-url.txt');
  fs.writeFileSync(shim, SHIM);
  const port = portPick();
  const pass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    TZ: 'Europe/Rome',
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    FC_QA_RECIPE_COUNT: countFile,
    FC_QA_RECIPE_URL: urlFile,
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
    try { await stop(); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
  child = spawn(process.execPath, ['--require', shim, 'server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (attempt === 299) assert.fail('server non pronto');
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
  async function login(user, password) {
    const result = await request('POST', '/api/login', '', { user: user, pass: password });
    assert.equal(result.status, 200, 'login ' + user + ': ' + JSON.stringify(result.body).slice(0, 200));
    return result.body.token;
  }
  function fetches() {
    return fs.existsSync(countFile) ? Number(fs.readFileSync(countFile, 'utf8')) || 0 : 0;
  }

  const admin = await login('admin', pass);
  const coach = await login('coach', pass);
  const suffix = crypto.randomBytes(3).toString('hex');
  const invite = await request('POST', '/api/invites', coach, { name: 'Atleta Link', user: 'link.' + suffix });
  assert.equal(invite.status, 200, JSON.stringify(invite.body).slice(0, 200));
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.body.url || '');
  assert.ok(inviteToken);
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await request('POST', '/api/invite/' + inviteToken[1], '', { password: athletePass })).status, 200);
  const athlete = await login('link.' + suffix, athletePass);

  const before = await request('GET', '/api/recipes', admin);
  assert.equal(before.status, 200);
  const beforeCount = before.body.recipes.length;

  /* Senza sessione 401 e nessuna uscita di rete. */
  const anonymous = await request('POST', '/api/recipes/import-link', '', { url: 'https://ricette.example.it/pasta' });
  assert.equal(anonymous.status, 401);
  assert.equal(fetches(), 0, 'senza sessione la fonte non si chiama');

  /* Il coach legge il catalogo ma non lo scrive: 403 senza uscita di rete. */
  const coachCall = await request('POST', '/api/recipes/import-link', coach, { url: 'https://ricette.example.it/pasta' });
  assert.equal(coachCall.status, 403);
  assert.equal(coachCall.body.code, 'recipes-role-required');
  assert.equal(fetches(), 0);

  /* Indirizzi non validi: 400 senza uscita di rete. */
  for (const bad of ['', 'http://ricette.example.it/pasta', 'https://localhost/pasta', 'https://127.0.0.1/pasta', 'https://10.0.0.5/pasta']) {
    const answer = await request('POST', '/api/recipes/import-link', admin, { url: bad });
    assert.equal(answer.status, 400, 'atteso 400 per «' + bad + '»: ' + JSON.stringify(answer.body));
    assert.equal(answer.body.code, 'recipe-url');
  }
  assert.equal(fetches(), 0, 'un indirizzo rifiutato non chiama la fonte');

  /* Amministratore: ld+json, immagine e allergeni; l'archivio non cambia. */
  const imported = await request('POST', '/api/recipes/import-link', admin, { url: 'https://ricette.example.it/pasta' });
  assert.equal(imported.status, 200, JSON.stringify(imported.body).slice(0, 300));
  assert.equal(imported.body.ok, true);
  const draft = imported.body.draft;
  assert.equal(draft.name, 'Pasta al pomodoro');
  assert.equal(draft.servings, 4);
  assert.deepEqual(draft.ingredients[0], { name: 'pasta', grams: 200 });
  assert.equal(draft.ingredients.length, 3);
  assert.match(draft.instructions, /Cuoci la pasta in acqua salata\./);
  assert.match(draft.instructions, /Condisci con passata e parmigiano\./);
  assert.equal(draft.image, 'https://ricette.example.it/immagine.png');
  assert.match(draft.imagePreview, /^data:image\/png;base64,/);
  assert.deepEqual(draft.source, { type: 'link', label: 'ricette.example.it', url: 'https://ricette.example.it/pasta' });
  assert.ok(draft.allergens.some(function (row) { return row.allergen === 'glutine'; }));
  assert.ok(draft.allergens.some(function (row) { return row.allergen === 'lattosio'; }));
  assert.match(draft.allergenNotice, /non è una dichiarazione di sicurezza/);
  assert.match(fs.readFileSync(urlFile, 'utf8'), /ricette\.example\.it\/pasta/);

  const afterImport = await request('GET', '/api/recipes', admin);
  assert.equal(afterImport.body.recipes.length, beforeCount, 'la bozza non entra nell’archivio');

  /* Atleta: microdata, poi conferma e salva la sua ricetta privata. */
  const micro = await request('POST', '/api/recipes/import-link', athlete, { url: 'https://ricette.example.it/frittata' });
  assert.equal(micro.status, 200, JSON.stringify(micro.body).slice(0, 300));
  const frittata = micro.body.draft;
  assert.equal(frittata.name, 'Frittata di zucchine');
  assert.equal(frittata.servings, 2);
  assert.equal(frittata.image, 'https://ricette.example.it/immagine.png');
  assert.deepEqual(frittata.ingredients.map(function (ing) { return ing.name; }), ['uova', 'zucchine', 'parmigiano']);
  assert.match(frittata.instructions, /Taglia le zucchine/);
  assert.match(frittata.instructions, /Sbatti le uova/);
  assert.match(frittata.instructions, /Taglia le zucchine e cuocile\.\nSbatti le uova con il parmigiano\./);
  const frittataAllergens = frittata.allergens.map(function (row) { return row.allergen; });
  assert.ok(frittataAllergens.indexOf('uova') >= 0);
  assert.ok(frittataAllergens.indexOf('lattosio') >= 0);
  assert.match(frittata.allergenNotice, /non è una dichiarazione di sicurezza/);
  assert.equal((await request('GET', '/api/recipes', admin)).body.recipes.length, beforeCount, 'nemmeno la microdata si salva da sola');

  const saved = await request('POST', '/api/recipes', athlete, {
    name: frittata.name,
    meal: 'Pranzo',
    ingredients: frittata.ingredients,
    instructions: frittata.instructions,
    servings: frittata.servings,
    image: frittata.image,
    source: frittata.source,
    tags: ['importata']
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body).slice(0, 300));
  assert.equal(saved.body.recipe.visibility, 'private');
  assert.equal(saved.body.recipe.image, frittata.image);
  assert.equal(saved.body.recipe.source.type, 'link');
  assert.equal(saved.body.recipe.source.url, 'https://ricette.example.it/frittata');
  assert.equal((await request('GET', '/api/recipes', admin)).body.recipes.length, beforeCount + 1, 'la ricetta entra solo dopo la conferma');

  /* Redirect sicuro seguito, redirect verso rete privata rifiutato. */
  const redirected = await request('POST', '/api/recipes/import-link', admin, { url: 'https://ricette.example.it/redirect' });
  assert.equal(redirected.status, 200);
  assert.equal(redirected.body.draft.name, 'Pasta al pomodoro');
  const privateRedirect = await request('POST', '/api/recipes/import-link', admin, { url: 'https://ricette.example.it/privato' });
  assert.equal(privateRedirect.status, 400);
  assert.equal(privateRedirect.body.code, 'recipe-url');

  /* Pagina senza ricetta strutturata ed errore della fonte. */
  const noRecipe = await request('POST', '/api/recipes/import-link', admin, { url: 'https://ricette.example.it/senza' });
  assert.equal(noRecipe.status, 422);
  assert.equal(noRecipe.body.code, 'recipe-not-found');
  const failing = await request('POST', '/api/recipes/import-link', admin, { url: 'https://ricette.example.it/errore' });
  assert.equal(failing.status, 502);
  assert.equal(failing.body.code, 'recipe-fetch');

  /* La CSP ammette le immagini https delle ricette salvate, senza toccare gli script. */
  const page = await fetch(base + '/');
  const csp = page.headers.get('content-security-policy') || '';
  assert.match(csp, /img-src 'self' data: https:/);
  assert.match(csp, /script-src 'self';/);
  await page.text();
});
