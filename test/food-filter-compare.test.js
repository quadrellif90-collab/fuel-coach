'use strict';

/* Ricerca alimenti senza allergeni e confronto prodotti: filtri per allergeni
   o tracce e per valori per 100 g, confronto affiancato di calorie, macro,
   allergeni e punteggi. La ricerca e il confronto non modificano l'archivio. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../product.js');

const root = path.join(__dirname, '..');
const extras = fs.readFileSync(path.join(root, 'extras.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

const foods = [
  { id: 'f1', name: 'Pasta', allergens: 'glutine', kcal: 350, p: 12, c: 70, fat: 2, source: 'Libreria' },
  { id: 'f2', name: 'Yogurt', allergens: 'latte', kcal: 60, p: 10, c: 4, fat: 0.5, source: 'Open Food Facts', nutriScore: 'A', nova: 2 },
  { id: 'f3', name: 'Riso', kcal: 350, p: 7, c: 78, fat: 1 },
  { id: 'f4', name: 'Barretta', traces: 'frutta a guscio', kcal: 400, p: 15, c: 50, fat: 15, nutriScore: 'D', nova: 4, greenScore: 'E' },
  { id: 'f5', name: 'Ignoto', kcal: null }
];

test('il filtro esclude allergeni e tracce senza modificare i risultati', function () {
  const before = JSON.stringify(foods);
  const names = function (list) { return list.map(function (f) { return f.name; }).join('|'); };
  assert.equal(names(P.filterFoodResults(foods, { exclude: ['glutine'] })), 'Yogurt|Riso|Barretta|Ignoto');
  assert.equal(names(P.filterFoodResults(foods, { exclude: ['lattosio'] })), 'Pasta|Riso|Barretta|Ignoto',
    'latte e lattosio si incontrano');
  assert.equal(names(P.filterFoodResults(foods, { exclude: ['frutta a guscio'] })), 'Pasta|Yogurt|Riso|Ignoto',
    'anche le tracce si escludono');
  assert.equal(names(P.filterFoodResults(foods, { exclude: ['glutine', 'frutta a guscio'] })), 'Yogurt|Riso|Ignoto');
  assert.equal(names(P.filterFoodResults(foods, {})), 'Pasta|Yogurt|Riso|Barretta|Ignoto');
  assert.equal(names(P.filterFoodResults(foods, { exclude: ['glutine'] })).indexOf('Riso') >= 0, true,
    'chi non dichiara allergeni resta visibile');
  assert.equal(JSON.stringify(foods), before, 'il filtro non modifica gli alimenti');
});

test('il filtro applica i limiti per 100 g e scarta chi non dichiara il valore filtrato', function () {
  const names = function (list) { return list.map(function (f) { return f.name; }).join('|'); };
  assert.equal(names(P.filterFoodResults(foods, { min: { kcal: 200 } })), 'Pasta|Riso|Barretta');
  assert.equal(names(P.filterFoodResults(foods, { max: { kcal: 350 } })), 'Pasta|Yogurt|Riso');
  assert.equal(names(P.filterFoodResults(foods, { min: { kcal: 100, p: 10 } })), 'Pasta|Barretta');
  assert.equal(names(P.filterFoodResults(foods, { min: { p: 11 }, max: { fat: 5 } })), 'Pasta');
  assert.equal(names(P.filterFoodResults(foods, { min: { kcal: '300' }, max: { kcal: '380' } })), 'Pasta|Riso');
  assert.equal(names(P.filterFoodResults(foods, { max: { fat: 10 } })), 'Pasta|Yogurt|Riso',
    'senza un valore dichiarato non si garantisce il limite');
  assert.equal(P.filterFoodResults(foods, { min: { kcal: '' }, max: { p: '' } }).length, 5,
    'i campi vuoti non filtrano');
});

test('il confronto riporta calorie, macro, allergeni e punteggi senza inventare i mancanti', function () {
  const rows = P.foodComparisonRows([foods[1], foods[3], foods[4]]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].name, 'Yogurt');
  assert.equal(rows[0].kcal, 60);
  assert.equal(rows[0].p, 10);
  assert.equal(rows[0].allergens, 'latte');
  assert.equal(rows[0].nutriScore, 'A');
  assert.equal(rows[0].nova, 2);
  assert.equal(rows[0].greenScore, '');
  assert.equal(rows[1].traces, 'frutta a guscio');
  assert.equal(rows[1].greenScore, 'E');
  assert.equal(rows[2].kcal, null, 'kcal mancanti restano vuote');
  assert.equal(rows[2].allergens, '');
  assert.equal(rows[2].nutriScore, '');
  assert.equal(rows[2].nova, null);
});

test('la tabella di confronto è affiancata, accessibile e onesta sui valori mancanti', function () {
  const html = P.foodComparisonHtml([foods[0], foods[3], foods[4]], function (value) {
    return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  });
  assert.match(html, /<table class="table food-compare-table">/);
  assert.match(html, /<th scope="col">Voce<\/th><th scope="col">Pasta<\/th><th scope="col">Barretta<\/th><th scope="col">Ignoto<\/th>/);
  foreachRow(html, ['Calorie (kcal/100 g)', 'Proteine (g/100 g)', 'Carboidrati (g/100 g)', 'Grassi (g/100 g)', 'Allergeni', 'Tracce', 'Nutri-Score', 'NOVA', 'Green-Score']);
  assert.match(html, /<th scope="row">Allergeni<\/th><td>glutine<\/td><td>non dichiarati<\/td><td>non dichiarati<\/td>/);
  assert.match(html, /<th scope="row">Tracce<\/th><td>non dichiarate<\/td><td>frutta a guscio<\/td><td>non dichiarate<\/td>/);
  assert.match(html, /<th scope="row">Nutri-Score<\/th><td>—<\/td><td>D<\/td><td>—<\/td>/);
  assert.match(html, /<th scope="row">NOVA<\/th><td>—<\/td><td>4<\/td><td>—<\/td>/);
  assert.match(html, /<th scope="row">Calorie \(kcal\/100 g\)<\/th><td>350<\/td><td>400<\/td><td>—<\/td>/);
  assert.match(P.foodComparisonHtml([foods[0]], function (v) { return String(v); }), /Scegli almeno due alimenti/);
});

function foreachRow(html, labels) {
  labels.forEach(function (label) {
    assert.match(html, new RegExp('<th scope="row">' + label.replace(/[()]/g, '\\$&') + '</th>'),
      'manca la riga ' + label + ' nel confronto');
  });
}

test('diario: filtri e confronto stanno nella ricerca e non toccano l’archivio', function () {
  assert.match(extras, /data-x-food-exclude=/, 'manca la scelta degli allergeni o tracce da escludere');
  assert.match(extras, /data-x-food-min=/, 'manca il valore minimo per 100 g');
  assert.match(extras, /data-x-food-max=/, 'manca il valore massimo per 100 g');
  assert.match(extras, /data-x-food-filter-reset>Azzera filtri</, 'manca il comando per azzerare i filtri');
  assert.match(extras, /data-x-food-pick=/, 'manca la scelta dei risultati da confrontare');
  assert.match(extras, /data-x-food-compare-open>Confronta selezionati</, 'manca il comando di confronto');
  assert.match(extras, /foodFilterHtml\(\)/, 'la scheda del diario non mostra i filtri');
  assert.match(extras, /P\.filterFoodResults\(all, filters\)/, 'la ricerca del diario non applica i filtri');
  assert.match(extras, /Nessun risultato con questi filtri/, 'senza risultati filtrati non lo dice');
  assert.match(extras, /foods\.length >= 2/, 'il confronto compare solo da due risultati');
  assert.match(extras, /P\.foodComparisonHtml\(foods, esc\)/, 'il diario non apre il confronto affiancato');
  const filterBody = extras.slice(extras.indexOf('  function syncFoodFilterControl(t) {'), extras.indexOf('  function resetFoodFilters() {'));
  assert.doesNotMatch(filterBody, /\bapi\(|\bsave\(/, 'cambiare filtro non chiama il server e non salva');
  const compareBody = extras.slice(extras.indexOf('  function openFoodCompare() {'), extras.indexOf('  function renderFoodResults() {'));
  assert.match(compareBody, /FC\.util\.openModal\(/, 'il confronto si apre in una finestra');
  assert.match(compareBody, /non modificano l’archivio|l’archivio non cambia/, 'il confronto dice di essere in sola lettura');
  assert.doesNotMatch(compareBody, /\bapi\(|\bsave\(/, 'il confronto non modifica l’archivio');
  const resultsBody = extras.slice(extras.indexOf('  function renderFoodResults() {'), extras.indexOf('  function searchFoods() {'));
  assert.doesNotMatch(resultsBody, /\bapi\(|\bsave\(/, 'filtrare i risultati non modifica l’archivio');
  const tabDiario = extras.slice(extras.indexOf('  function tabDiario(a) {'), extras.indexOf('  /* ---- scheda: allenamenti ---- */'));
  assert.doesNotMatch(tabDiario, /\sstyle="/, 'i filtri non scrivono stili a mano nel diario');
});

test('libreria: filtri e confronto valgono per ricerca e libreria senza cambiare i dati', function () {
  assert.match(app, /data-food-exclude=/, 'manca la scelta degli allergeni o tracce nella libreria');
  assert.match(app, /data-food-min=/, 'manca il valore minimo per 100 g nella libreria');
  assert.match(app, /data-food-max=/, 'manca il valore massimo per 100 g nella libreria');
  assert.match(app, /data-food-filter-reset>Azzera filtri</, 'manca Azzera filtri nella libreria');
  assert.match(app, /data-food-pick=/, 'manca la scelta dei prodotti da confrontare');
  assert.match(app, /data-food-compare-open>Confronta selezionati</, 'manca il confronto nella libreria');
  const library = app.slice(app.indexOf('  function renderAlimenti() {'), app.indexOf('  function nutritionValue('));
  assert.match(library, /foodFilterHtml\(\)/, 'la libreria non mostra i filtri');
  assert.match(library, /P\.filterFoodResults\(remoteAll, filters\)/, 'la ricerca esterna della libreria non filtra');
  assert.match(library, /P\.filterFoodResults\(list, filters\)/, 'la libreria locale non filtra');
  assert.match(library, /remoteRows\.length >= 2/, 'il confronto compare solo da due risultati');
  const filterBody = app.slice(app.indexOf('  function syncFoodFilterControl(t) {'), app.indexOf('  function openFoodCompare() {'));
  assert.doesNotMatch(filterBody, /\bapi\(|\bsave\(/, 'cambiare filtro nella libreria non salva');
  const compareBody = app.slice(app.indexOf('  function openFoodCompare() {'), app.indexOf('  /* ===================== vista: alimenti'));
  assert.match(compareBody, /P\.foodComparisonHtml\(picked, esc\)/, 'la libreria non apre il confronto affiancato');
  assert.match(compareBody, /openModal\(/, 'il confronto si apre in una finestra');
  assert.match(compareBody, /l’archivio non cambia/, 'il confronto dice di essere in sola lettura');
  assert.doesNotMatch(compareBody, /\bapi\(|\bsave\(/, 'il confronto non modifica l’archivio');
  const reset = /if \(foodFilterReset\) \{[\s\S]*?\n    \}/.exec(app);
  assert.ok(reset, 'manca il comando Azzera filtri della libreria');
  assert.doesNotMatch(reset[0], /\bapi\(|\bsave\(/, 'azzerare i filtri non modifica l’archivio');
});
