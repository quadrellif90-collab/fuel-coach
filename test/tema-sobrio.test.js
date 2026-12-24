'use strict';

/* La grafica sola e sobria: un solo linguaggio visivo in tutte le viste.
   I colori vengono dalla tavolozza sola (panna, verde, blu notte e i derivati
   di theme.js); niente colori fissi né gradienti su marchio, comandi e barre,
   una sola famiglia per titoli e testi, numeri in mono tabulare. La barra
   laterale, i carichi e lo stato dell'archivio seguono gli stessi token, così
   cambiando i tre colori del pannello «Colori del sito» cambia tutto. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const css = read('app.css');
const app = read('app.js');
const product = read('extras-product.js');

const rootBlock = css.slice(css.indexOf(':root{'), css.indexOf('\n}', css.indexOf(':root{')));
const beyondTokens = css.replace(rootBlock, '');

test('i token derivati restano sobri, leggibili e seguono la tavolozza', function () {
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  assert.equal(tokens['bg'], '#EEF3F5', 'lo sfondo non è il fondo carta di Pedale');
  assert.equal(tokens['panel'], '#001319', 'il pannello non è il nero della scritta');
  assert.equal(tokens['accent'], '#0066B3', 'l’accento non è il blu cyano di Pedale');
  assert.equal(tokens['gold'], '#92400E', 'gli avvisi non sono dell’ambra di Pedale');
  assert.equal(tokens['cyan'], '#1DBECF', 'manca il turchese del club');
  assert.equal(tokens['verde'], '#00FABC', 'manca il verde del club');
  assert.deepEqual(theme.warnings(theme.DEFAULT_PALETTE), [], 'la tavolozza di casa produce avvisi di contrasto');
  [['accent-dark', 'accent-soft'], ['notice-ink', 'notice-bg'], ['accent-dark', 'alt-bg'], ['muted', 'bg'], ['ink', 'bg']].forEach(function (pair) {
    const ratio = theme.contrast(tokens[pair[0]], tokens[pair[1]]);
    assert.ok(ratio >= 4.5, pair[0] + ' su ' + pair[1] + ' = ' + ratio.toFixed(2) + ':1');
  });
  /* Le ombre seguono l'inchiostro della tavolozza, non un blu fisso. */
  assert.match(tokens['shadow'], /^0 1px 2px rgba\(0,19,25,/);
  assert.match(tokens['shadow-lg'], /^0 24px 48px -24px rgba\(0,19,25,/);
  const changed = theme.tokens({ cream: '#F4ECDD', red: '#305899', charcoal: '#2A2C2E' });
  assert.notEqual(changed['shadow'], tokens['shadow'], 'le ombre non seguono la tavolozza');
  ['glass', 'glass-strong', 'glass-panel', 'glass-line', 'glass-hi'].forEach(function (key) {
    assert.match(tokens[key], /^rgba\(/, key + ' non è un velo rgba');
  });
});

test('il foglio non scrive più i colori delle tavolozze vecchie', function () {
  ['#ffcf69', '#f2b45a', 'rgba(180,42,36', 'rgba(23,107,69', 'rgba(18,26,22', 'rgba(12,20,16', '#6c7570', 'ui-serif', 'Georgia, serif', 'Georgia,serif'].forEach(function (dead) {
    assert.ok(!beyondTokens.includes(dead), 'resta il colore fisso ' + dead);
  });
  assert.match(css, /linear-gradient\(160deg,var\(--glass-strong\),var\(--glass\)\)/, 'mancano le superfici in vetro del tema Pedale');
  assert.match(css, /\.bar>i\{[^}]*background:var\(--accent\)/, 'la barra di avanzamento non è dell’accento');
  assert.match(css, /\.bar\.over>i\{background:var\(--gold\)\}/, 'la barra oltre l’obiettivo non è dell’oro');
  /* La barra laterale segue il pannello della tavolozza. */
  ['--studio-rail:var(--panel)', '--studio-rail-ink:var(--panel-ink)', '--studio-rail-muted:var(--panel-muted)',
    '--studio-rail-line:var(--panel-line)', '--studio-rail-hover:var(--panel-2)', '--studio-rail-active:var(--panel-2)',
    '--studio-rail-accent:var(--panel-accent)'].forEach(function (token) {
    assert.ok(css.includes(token), 'manca ' + token + ' nella radice');
  });
});

test('i carichi e lo stato dell’archivio usano i token della tavolozza, non colori propri', function () {
  const loadsBlock = app.slice(app.indexOf('var LOADS = {'), app.indexOf('var LOAD_KEYS'));
  assert.ok(loadsBlock.length > 100, 'manca la tabella dei carichi');
  assert.doesNotMatch(loadsBlock, /#[0-9a-f]{3,6}/i, 'i carichi scrivono ancora colori fissi');
  ['var(--muted)', 'var(--navy)', 'var(--ok)', 'var(--gold)', 'var(--danger)', 'var(--accent)'].forEach(function (token) {
    assert.ok(loadsBlock.includes(token), 'manca il token ' + token + ' nei carichi');
  });
  const storage = app.slice(app.indexOf('function storageChip()'), app.indexOf('/* ===================== modello ===================== */'));
  assert.ok(storage.length > 100, 'manca lo stato dell’archivio');
  assert.doesNotMatch(storage, /#[0-9a-f]{3,6}/i, 'lo stato dell’archivio scrive ancora colori fissi');
  assert.match(storage, /var\(--ok\)/);
  assert.match(storage, /var\(--gold\)/);
  assert.match(storage, /var\(--danger\)/);
  assert.doesNotMatch(app, /#cfd4cd|#d5d9d3/, 'i puntini dei carichi hanno ancora il grigio fisso');
});

test('il piano gara offline porta la tavolozza sola, non il vecchio verde e oro', function () {
  const start = product.indexOf('function raceOfflinePage(r)');
  const end = product.indexOf('function bindRacePage', start);
  const page = product.slice(start, end);
  ['#EEF3F5', '#001319', '#1DBECF', '#0066B3'].forEach(function (colour) {
    assert.ok(page.includes(colour), 'manca ' + colour + ' nel piano gara offline');
  });
  ['#f7eedb', '#102f27', '#ffdf88', '#245a46', '#aeaa93', '#a85808'].forEach(function (old) {
    assert.ok(!page.includes(old), 'resta il vecchio colore ' + old);
  });
});

test('la grafica sola vale in tutte le viste: una famiglia, raggi e fuoco coerenti', function () {
  const at = css.indexOf('/* ===== Grafica sola ===== */');
  const lib = css.indexOf('/* ===== Libreria dei comandi ===== */');
  assert.ok(at > css.indexOf('/* ===== Scheda Oggi ===== */') && at < lib, 'il blocco Grafica sola sta dopo Oggi e prima della libreria');
  const block = css.slice(at, lib);
  assert.match(block, /h1,h2,h3,h4,\.brand/, 'manca la famiglia unica dei titoli');
  assert.match(block, /font-family:var\(--sans\)/, 'i titoli non usano la famiglia del sito');
  assert.match(block, /\.cal-day,\.timeline-day,\.day-btn/, 'mancano i riquadri condivisi');
  assert.match(block, /summary:focus-visible\{outline:2px solid var\(--accent\);outline-offset:2px\}/, 'manca il fuoco sui riquadri che si aprono');
  assert.match(block, /\.race-timeline \.race-phase-active\{border-color:var\(--accent\)\}/, 'il punto attivo della gara non è dell’accento');
});
