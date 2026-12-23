'use strict';

/* La tavolozza sola: al posto della scelta chiaro/scuro e dei sei temi delle
   schede resta una tavolozza sola che tiene il meglio di ognuno — il fondo
   panna del tema chiaro, il pannello blu notte del tema scuro, l'accento del
   tema atleta e l'oro del banco di lavoro. Si tolgono data-theme, il comando
   «Temi», la scelta chiaro/scuro/automatico e il tema di ogni scheda; i tre
   colori si cambiano ancora dal pannello «Colori del sito» e il contrasto di
   testo, etichette e avvisi resta sopra 4,5:1. */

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
const css = read('workspaces.css');
const health = read('extras-health.js');

test('i tre colori di base sono panna, verde del tema atleta e blu notte', function () {
  assert.deepEqual(theme.DEFAULT_PALETTE, { cream: '#F2E8D5', red: '#4C6427', charcoal: '#13253A' },
    'la tavolozza sola non tiene il panna, il verde dell’atleta e il blu notte');
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  assert.equal(tokens['bg'], theme.mix('#F2E8D5', '#FFFFFF', 0.82), 'lo sfondo non è il panna del tema chiaro');
  assert.equal(tokens['panel'], theme.mix('#13253A', '#000000', 0.34), 'il pannello non è il blu notte del tema scuro');
  assert.equal(tokens['accent'], '#4C6427', 'l’accento non è quello del tema atleta');
  assert.equal(tokens['gold'], '#855200', 'l’oro non è quello del banco di lavoro');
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
    const name = ['theme.js', 'app.js', 'extras.js', 'index.html', 'workspaces.css', 'extras-health.js'][index];
    assert.doesNotMatch(source, /data-theme(?![\w-])/, name + ': resta data-theme');
    assert.doesNotMatch(source, /fc_theme|fc_workspace/, name + ': resta la preferenza dei temi');
  });
  assert.doesNotMatch(themeSource, /WORKSPACES|workspacePicker|workspaceOptions|workspaceInfo|setWorkspace|setMode\b|preference\(/, 'theme.js: resta il tema di ogni scheda o la scelta chiaro/scuro');
  assert.doesNotMatch(appSource, /chooseTheme|openThemeScreen|adminInterfaceGuide|themePreference|setThemeMode|workspacePicker|workspaceInfo|workspaceOptions/, 'app.js: resta il comando «Temi» o il tema di ogni scheda');
  assert.doesNotMatch(appSource, /«Temi»|>Temi<|'Temi'/, 'app.js: resta il comando «Temi»');
  assert.doesNotMatch(extrasSource, /chooseTheme|workspacePicker|fc-workspace-change/, 'extras.js: resta il comando «Temi» o il tema della scheda');
  assert.doesNotMatch(html, /themeBtnSide|chooseTheme|>Temi</, 'index.html: resta il comando «Temi»');
  assert.doesNotMatch(html, /html\[data-theme/, 'index.html: restano le regole del tema scuro');
  assert.doesNotMatch(css, /data-theme/, 'workspaces.css: resta data-theme');
  assert.doesNotMatch(css, /--accent:\s*#/, 'workspaces.css: resta una palette per scheda');
  assert.match(html, /<meta name="theme-color" content="#FDFBF7">/, 'manca la sola barra del browser con il fondo panna');
  assert.doesNotMatch(html, /prefers-color-scheme/, 'index.html: resta la scelta chiaro/scuro');
  assert.doesNotMatch(html, /html\[data-theme="dark"\]\{/, 'index.html: resta il blocco del tema scuro');
});

test('theme.js non espone più modalità né temi, ma la tavolozza sola sì', function () {
  assert.equal(theme.workspace(), 'classic');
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
  assert.match(themeSource, /var DEFAULT_PALETTE = \{ cream: '#F2E8D5', red: '#4C6427', charcoal: '#13253A' \};/);
});
