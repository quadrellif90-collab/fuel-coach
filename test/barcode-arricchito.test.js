'use strict';

/* Barcode Open Food Facts arricchito: tracce, additivi, ingredienti,
   Nutri-Score, NOVA e Green-Score quando la fonte li dichiara, con fonte e
   link al prodotto. I valori mancanti restano vuoti e non si inventano; il
   salvataggio nel diario avviene solo dopo la conferma. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const integrations = require('../integrations.js');

const root = path.join(__dirname, '..');
const extras = fs.readFileSync(path.join(root, 'extras.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

test('barcode Open Food Facts: tracce, additivi, ingredienti e punteggi senza inventare i mancanti', async function (t) {
  const code = '3017620422003';
  let product = {
    code,
    product_name_it: 'Crema QA',
    allergens: 'latte',
    traces_tags: ['en:nuts', 'en:soybeans'],
    additives_tags: ['en:e322', 'en:e471'],
    ingredients_text_it: 'Zucchero, nocciole, latte',
    nutriscore_grade: 'e',
    nova_group: 4,
    ecoscore_grade: 'f',
    nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 }
  };
  t.mock.method(globalThis, 'fetch', async function (url) {
    assert.ok(String(url).includes('/' + code + '.json'));
    return new Response(JSON.stringify({ status: 1, product }), { status: 200 });
  });
  const found = await integrations.searchOpenFoodFactsByBarcode(code);
  assert.equal(found.traces, 'frutta a guscio, soia');
  assert.equal(found.additives, 'E322, E471');
  assert.equal(found.ingredients, 'Zucchero, nocciole, latte');
  assert.equal(found.nutriScore, 'E');
  assert.equal(found.nova, 4);
  assert.equal(found.greenScore, 'F');
  assert.equal(found.sourceUrl, 'https://world.openfoodfacts.org/product/' + code);
  assert.equal(found.barcode, code);

  product = { code, product_name_it: 'Solo nome', nutriments: { 'energy-kcal_100g': 100 } };
  const sparse = await integrations.searchOpenFoodFactsByBarcode(code);
  assert.equal(sparse.traces, '');
  assert.equal(sparse.additives, '');
  assert.equal(sparse.ingredients, '');
  assert.equal(sparse.nutriScore, '');
  assert.equal(sparse.nova, null);
  assert.equal(sparse.greenScore, '');
});

test('la ricerca Open Food Facts porta gli stessi campi nella libreria', async function (t) {
  const code = '8012345678912';
  t.mock.method(globalThis, 'fetch', async function (url) {
    assert.match(String(url), /search\.openfoodfacts\.org\/search/);
    assert.match(String(url), /traces_tags/);
    return new Response(JSON.stringify({
      products: [{
        code,
        product_name_it: 'Prodotto ricerca',
        traces_tags: ['en:milk'],
        additives_tags: ['en:e330'],
        ingredients_text: 'Latte, zucchero',
        nutriscore_grade: 'b',
        nova_group: 2,
        environmental_score_grade: 'c',
        nutriments: { 'energy-kcal_100g': 200, proteins_100g: 3, carbohydrates_100g: 20, fat_100g: 10 }
      }]
    }), { status: 200 });
  });
  const found = await integrations.searchFoods('prodotto ricerca', { skipCache: true, sources: ['off'] });
  assert.equal(found.foods.length, 1);
  const food = found.foods[0];
  assert.equal(food.traces, 'latte');
  assert.equal(food.additives, 'E330');
  assert.equal(food.ingredients, 'Latte, zucchero');
  assert.equal(food.nutriScore, 'B');
  assert.equal(food.nova, 2);
  assert.equal(food.greenScore, 'C');
  assert.equal(food.sourceUrl, 'https://world.openfoodfacts.org/product/' + code);
});

function loadExtrasFacts() {
  const start = extras.indexOf('  function barcodeSourceUrl(food) {');
  const end = extras.indexOf('  function lookupDiaryBarcode(form) {', start);
  assert.ok(start > 0 && end > start, 'mancano le funzioni del risultato barcode');
  const context = { esc, FC: { util: { safeHref: function (value) { return String(value); } } } };
  vm.runInNewContext(extras.slice(start, end), context);
  assert.equal(typeof context.barcodeProductFacts, 'function', 'manca il riquadro dei dati del barcode');
  return context;
}

test('il risultato del barcode nel diario mostra i dati presenti, la fonte e il link', function () {
  const context = loadExtrasFacts();
  const full = context.barcodeProductFacts({
    traces: 'frutta a guscio', additives: 'E322', ingredients: 'Zucchero, nocciole',
    nutriScore: 'E', nova: 4, greenScore: 'F',
    source: 'Open Food Facts', sourceUrl: 'https://world.openfoodfacts.org/product/3017620422003'
  });
  assert.match(full, /<b>Tracce:<\/b> frutta a guscio/);
  assert.match(full, /<b>Additivi:<\/b> E322/);
  assert.match(full, /<b>Ingredienti:<\/b> Zucchero, nocciole/);
  assert.match(full, /<b>Nutri-Score:<\/b> E/);
  assert.match(full, /<b>NOVA:<\/b> 4/);
  assert.match(full, /<b>Green-Score:<\/b> F/);
  assert.match(full, /Fonte: <a href="https:\/\/world\.openfoodfacts\.org\/product\/3017620422003"[^>]*>Open Food Facts · scheda del prodotto<\/a>/);

  const sparse = context.barcodeProductFacts({ name: 'Solo nome', source: 'Open Food Facts' });
  assert.equal(sparse.includes('Tracce:'), false, 'le tracce mancanti restano vuote');
  assert.equal(sparse.includes('Additivi:'), false, 'gli additivi mancanti restano vuoti');
  assert.equal(sparse.includes('Ingredienti:'), false, 'gli ingredienti mancanti restano vuoti');
  assert.equal(sparse.includes('Nutri-Score:'), false, 'il Nutri-Score mancante resta vuoto');
  assert.equal(sparse.includes('NOVA:'), false, 'NOVA mancante resta vuoto');
  assert.equal(sparse.includes('Green-Score:'), false, 'il Green-Score mancante resta vuoto');
  assert.match(sparse, /Fonte: Open Food Facts/);
});

test('nel diario il salvataggio avviene solo dopo la conferma e la libreria mostra gli stessi dati', function () {
  const lookupStart = extras.indexOf('  function lookupDiaryBarcode(form) {');
  const lookupEnd = extras.indexOf('  X.addFoodToDiary = function', lookupStart);
  const lookup = extras.slice(lookupStart, lookupEnd);
  assert.match(lookup, /barcodeProductFacts\(food\)/, 'il diario non mostra i dati arricchiti');
  const clickAt = lookup.indexOf("add.addEventListener('click'");
  const addAt = lookup.indexOf('X.addFoodToDiary(');
  assert.ok(clickAt > 0 && addAt > clickAt, 'il salvataggio nel diario deve stare nel gestore del comando');
  assert.equal((lookup.match(/X\.addFoodToDiary\(/g) || []).length, 1, 'il barcode non salva da solo nel diario');

  const factsStart = app.indexOf('  function foodFactsHtml(food) {');
  const factsEnd = app.indexOf('  function renderAlimenti() {', factsStart);
  assert.ok(factsStart > 0 && factsEnd > factsStart, 'manca il riquadro dei dati nella libreria');
  const context = { esc };
  vm.runInNewContext(app.slice(factsStart, factsEnd), context);
  const full = context.foodFactsHtml({
    traces: 'latte', additives: 'E330', ingredients: 'Latte, zucchero',
    nutriScore: 'B', nova: 2, greenScore: 'C'
  });
  assert.match(full, /<b>Tracce:<\/b> latte/);
  assert.match(full, /<b>Additivi:<\/b> E330/);
  assert.match(full, /<b>Ingredienti:<\/b> Latte, zucchero/);
  assert.match(full, /<b>Nutri-Score:<\/b> B/);
  assert.match(full, /<b>NOVA:<\/b> 2/);
  assert.match(full, /<b>Green-Score:<\/b> C/);
  assert.equal(context.foodFactsHtml({}), '');

  const library = app.slice(app.indexOf('  function renderAlimenti() {'), app.indexOf('  function nutritionValue('));
  assert.match(library, /foodFactsHtml\(food\)/, 'la ricerca della libreria non mostra i dati arricchiti');
  const detail = app.slice(app.indexOf('  function showFoodDetails(id) {'), app.indexOf('  function categoryFromExternal('));
  assert.match(detail, /foodFactsHtml\(food\)/, 'la scheda alimento della libreria non mostra i dati arricchiti');
  assert.match(detail, /safeHref\(srcUrl\)/, 'la scheda alimento non linka il prodotto');
  const importer = app.slice(app.indexOf('  function importFoodFromRemote(index) {'), app.indexOf('  /* ===================== stampa'));
  assert.match(importer, /traces: data\.traces \|\| ''/, 'l’importazione non conserva le tracce');
  assert.match(importer, /nutriScore: data\.nutriScore \|\| ''/, 'l’importazione non conserva il Nutri-Score');
  assert.match(importer, /greenScore: data\.greenScore \|\| ''/, 'l’importazione non conserva il Green-Score');
  const scan = app.slice(app.indexOf("      case 'scanBarcode': {"), app.indexOf("      case 'logFood': {", app.indexOf("      case 'scanBarcode': {")));
  assert.match(scan, /url: p\.sourceUrl/, 'il barcode legato alla libreria non conserva il link al prodotto');
  assert.match(scan, /label: 'Open Food Facts'/, 'il barcode legato alla libreria non dichiara la fonte');
});
