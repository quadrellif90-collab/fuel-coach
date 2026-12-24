'use strict';

/* La tavolozza Pedale Bellariese: fondo carta freddo, blu cyano dell'accento e
   nero della scritta, con turchese e verde del club come accenti di marca. Si
   tolgono data-theme, il comando «Temi», la scelta chiaro/scuro/automatico e il
   tema di ogni scheda; i tre colori si cambiano ancora dal pannello «Colori del
   sito» e il contrasto di testo, etichette e avvisi resta sopra 4,5:1. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const themeSource = read('theme.js');
const appSource = read('app.js');
const extrasSource = read('extras.js');
const html = read('index.html');
const css = read('app.css');
const health = read('extras-health.js');

test('i tre colori di base sono la tavolozza Pedale Bellariese', function () {
  assert.deepEqual(theme.DEFAULT_PALETTE, { cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' },
    'la tavolozza non tiene il fondo carta, il blu cyano e il nero di Pedale');
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  assert.equal(tokens['bg'], '#EEF3F5', 'lo sfondo non è il fondo carta di Pedale');
  assert.equal(tokens['panel'], '#001319', 'il pannello non è il nero della scritta');
  assert.equal(tokens['accent'], '#0066B3', 'l’accento non è il blu cyano di Pedale');
  assert.equal(tokens['gold'], '#92400E', 'gli avvisi non usano l’ambra di Pedale');
  assert.equal(tokens['cyan'], '#1DBECF', 'manca il turchese di Pedale');
  assert.equal(tokens['verde'], '#00FABC', 'manca il verde di Pedale');
});

test('testo, etichette e avvisi restano sopra 4,5:1 sulla tavolozza sola', function () {
  const pairs = [
    ['ink', 'bg'], ['muted', 'bg'], ['gold', 'gold-soft'],
    ['danger', 'danger-soft'], ['ok', 'ok-soft'],
    ['accent-ink', 'accent'], ['panel-muted', 'panel'], ['panel-accent', 'panel']
  ];
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  pairs.forEach(function (pair) {
    const ratio = theme.contrast(tokens[pair[0]], tokens[pair[1]]);
    assert.ok(ratio >= 4.5, pair[0] + ' su ' + pair[1] + ' è ' + ratio.toFixed(2) + ':1');
  });
  assert.deepEqual(theme.warnings(theme.DEFAULT_PALETTE), [], 'la tavolozza di casa non produce avvisi di contrasto');
});

test('i tre colori si cambiano ancora dal pannello «Colori del sito»', function () {
  assert.match(health, /window\.FCThemeAdmin/);
  assert.match(health, /<h2>Colori del sito<\/h2>/);
  assert.match(health, /data-palette-key="' \+ row\[0\]/);
  assert.match(health, /data-palette-hex="' \+ row\[0\]/);
  assert.match(health, /POST', '\/api\/admin\/settings', \{ settings: \{ theme: theme \} \}/);
  assert.match(health, /window\.FCTheme\.setPalette\(theme\)/);
  const changed = theme.tokens({ cream: '#F4ECDD', red: '#305899', charcoal: '#2A2C2E' });
  assert.notEqual(changed['accent'], theme.tokens(theme.DEFAULT_PALETTE)['accent'], 'un colore nuovo non cambia l’accento');
  assert.notEqual(changed['bg'], theme.tokens(theme.DEFAULT_PALETTE)['bg'], 'un colore nuovo non cambia lo sfondo');
});

test('si tolgono data-theme, il comando «Temi», la scelta chiaro/scuro/automatico e il tema di ogni scheda', function () {
  [themeSource, appSource, extrasSource, html, css, health].forEach(function (source, index) {
    const name = ['theme.js', 'app.js', 'extras.js', 'index.html', 'app.css', 'extras-health.js'][index];
    assert.doesNotMatch(source, /data-theme(?![\w-])/, name + ': resta data-theme');
    assert.doesNotMatch(source, /fc_theme|fc_workspace/, name + ': resta la preferenza dei temi');
  });
  assert.doesNotMatch(themeSource, /WORKSPACES|workspacePicker|workspaceOptions|workspaceInfo|setWorkspace|setMode\b|preference\(/, 'theme.js: resta il tema di ogni scheda o la scelta chiaro/scuro');
  assert.doesNotMatch(appSource, /chooseTheme|openThemeScreen|adminInterfaceGuide|themePreference|setThemeMode|workspacePicker|workspaceInfo|workspaceOptions/, 'app.js: resta il comando «Temi» o il tema di ogni scheda');
  assert.doesNotMatch(appSource, /«Temi»|>Temi<|'Temi'/, 'app.js: resta il comando «Temi»');
  assert.doesNotMatch(extrasSource, /chooseTheme|workspacePicker|fc-workspace-change/, 'extras.js: resta il comando «Temi» o il tema della scheda');
  assert.doesNotMatch(html, /themeBtnSide|chooseTheme|>Temi</, 'index.html: resta il comando «Temi»');
  assert.doesNotMatch(html, /html\[data-theme/, 'index.html: restano le regole del tema scuro');
  assert.doesNotMatch(css, /data-theme/, 'app.css: resta data-theme');
  assert.doesNotMatch(css, /data-workspace/, 'app.css: resta il tema di ogni scheda');
  assert.match(html, /<meta name="theme-color" content="#EEF3F5">/, 'manca la barra del browser sul fondo carta di Pedale');
  assert.doesNotMatch(html, /prefers-color-scheme/, 'index.html: resta la scelta chiaro/scuro');
  assert.doesNotMatch(html, /html\[data-theme="dark"\]\{/, 'index.html: resta il blocco del tema scuro');
});

test('theme.js non espone più modalità né temi, ma la tavolozza sola sì', function () {
  assert.equal(typeof theme.workspace, 'undefined');
  assert.equal(typeof theme.refresh, 'function');
  assert.equal(typeof theme.setPalette, 'function');
  assert.equal(typeof theme.tokens, 'function');
  assert.equal(typeof theme.warnings, 'function');
  assert.equal(typeof theme.setMode, 'undefined');
  assert.equal(typeof theme.preference, 'undefined');
  assert.equal(typeof theme.setWorkspace, 'undefined');
  assert.equal(typeof theme.workspacePicker, 'undefined');
  assert.equal(typeof theme.workspaceOptions, 'undefined');
  assert.equal(typeof theme.workspaceInfo, 'undefined');
  assert.equal(typeof theme.refreshMode, 'undefined');
  assert.match(themeSource, /root\.FCTheme\.boot\(\);/);
  assert.match(themeSource, /var DEFAULT_PALETTE = \{ cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' \};/);
});
