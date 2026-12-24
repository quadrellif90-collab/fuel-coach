'use strict';

/* Un foglio di stile solo: lo stile in linea di index.html e workspaces.css
   diventano app.css, con i token in cima (colori, spazi, raggi, ombre,
   caratteri), una scala di spazi e una di caratteri e i blocchi in ordine:
   struttura, componenti, schede. index.html non porta più blocchi <style> né
   attributi style di struttura: un controllo statico impedisce che rientrino. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html');
const css = read('app.css');
const server = read('server.js');
const sw = read('sw.js');
const docker = read('Dockerfile');

test('index.html non porta più blocchi <style> né attributi style di struttura', function () {
  assert.doesNotMatch(html, /<style\b/i, 'index.html contiene ancora un blocco <style>');
  assert.doesNotMatch(html, /<\/style>/i, 'index.html contiene ancora </style>');
  assert.doesNotMatch(html, /\sstyle\s*=\s*["']/i, 'index.html contiene ancora un attributo style');
  assert.match(html, /<link rel="stylesheet" href="app\.css\?v=[0-9.]+">/, 'manca il foglio unico app.css in index.html');
  assert.doesNotMatch(html, /workspaces\.css/, 'index.html cita ancora workspaces.css');
});

test('app.css esiste, è l’unico foglio e ha i token in cima', function () {
  assert.ok(fs.existsSync(path.join(root, 'app.css')), 'manca app.css');
  assert.equal(fs.existsSync(path.join(root, 'workspaces.css')), false, 'workspaces.css esiste ancora');
  assert.match(css.slice(0, 120), /foglio di stile unico/, 'app.css non si presenta come foglio unico');
  const tokenStart = css.indexOf('/* ===== Token ===== */');
  const firstRule = css.indexOf(':root{');
  assert.ok(tokenStart >= 0 && firstRule > tokenStart && firstRule < 600, 'i token non stanno in cima');
  assert.equal(css.indexOf(':root{', firstRule + 1), -1, 'ci sono più blocchi di token');
  const tokens = css.slice(firstRule, css.indexOf('\n}', firstRule));
  ['--bg:', '--panel:', '--accent:', '--gold:', '--ink:', '--muted:'].forEach(function (key) {
    assert.ok(tokens.includes(key), 'manca il token di colore ' + key);
  });
  ['--s1:4px', '--s2:8px', '--s4:16px', '--s6:32px'].forEach(function (key) {
    assert.ok(tokens.includes(key), 'manca la scala di spazi ' + key);
  });
  ['--fs-xs:', '--fs-sm:', '--fs-label:', '--fs-body:', '--fs-md:', '--fs-lg:', '--fs-xl:'].forEach(function (key) {
    assert.ok(tokens.includes(key), 'manca la scala di caratteri ' + key);
  });
  ['--r:', '--shadow:', '--shadow-lg:', '--sans:', '--serif:', '--mono:'].forEach(function (key) {
    assert.ok(tokens.includes(key), 'manca il token ' + key);
  });
});

test('i blocchi stanno in ordine: struttura, componenti, schede', function () {
  const struttura = css.indexOf('/* ===== Struttura ===== */');
  const componenti = css.indexOf('/* ===== Componenti ===== */');
  const schede = css.indexOf('/* ===== Schede ===== */');
  assert.ok(struttura >= 0, 'manca il blocco Struttura');
  assert.ok(componenti > struttura, 'il blocco Componenti non viene dopo Struttura');
  assert.ok(schede > componenti, 'il blocco Schede non viene dopo Componenti');
  assert.match(css, /\.app\{display:grid;grid-template-columns:262px/, 'manca la struttura della pagina');
  assert.match(css, /\.btn\.sm\{min-height:44px/, 'mancano i comandi secondari nel blocco Componenti');
  assert.match(css, /\.review-meals \.review-meal-icon/, 'mancano le schede nel blocco Schede');
  assert.match(css, /\.race-timeline \.race-phase-active::before \{ background: var\(--accent\); border-color: var\(--accent\); \}/, 'mancano le viste condivise nel blocco Schede');
});

test('il server, il service worker e l’immagine usano il foglio unico', function () {
  assert.match(server, /'\/app\.css': \['app\.css', 'text\/css; charset=utf-8'\]/, 'il server non serve /app.css');
  assert.doesNotMatch(server, /workspaces\.css/, 'il server cita ancora workspaces.css');
  assert.match(server, /\['index\.html', 'app\.css'\]/, 'l’anteprima per ruolo non incorpora app.css');
  assert.match(sw, /'\/app\.css'/, 'il service worker non precarica app.css');
  assert.doesNotMatch(sw, /workspaces\.css/, 'il service worker cita ancora workspaces.css');
  assert.match(docker, /COPY index\.html app\.css app\.js/, 'Dockerfile non copia app.css');
  assert.doesNotMatch(docker, /workspaces\.css/, 'Dockerfile cita ancora workspaces.css');
});
