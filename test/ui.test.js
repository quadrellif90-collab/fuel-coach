/* Regression guards per il restyling 4.8.0.
   Sono controlli sul testo dei sorgenti: economici, e impediscono che una
   modifica futura tolga i requisiti di accessibilità e di feedback.
   Run: node --test test/ui.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html');
const app = read('app.js');

test('le aree di tocco principali sono almeno 44px', function () {
  const rules = {
    '.btn.sm': /\.btn\.sm\{min-height:44px/,
    '.tab-mini': /\.tab-mini\{[^}]*min-height:44px/,
    '.chan-pill': /\.chan-pill\{[^}]*min-height:44px/,
    '.iconbtn': /\.iconbtn\{[^}]*width:44px;height:44px/,
    '.pick-item': /\.pick-item\{[^}]*min-height:44px/,
    '.nav button': /\.nav button\{[^}]*min-height:44px/,
    '.input': /\.input\{[^}]*min-height:44px/
  };
  Object.keys(rules).forEach((name) => {
    assert.match(html, rules[name], name + ' è sotto la soglia di 44px');
  });
});

test('la griglia compatta degli alimenti è un’eccezione documentata', function () {
  assert.match(html, /\/\* shortcut: la griglia degli alimenti resta compatta/, 'l’eccezione va spiegata');
  assert.match(html, /\.food-row \.input\{min-height:34px\}/, 'senza ripiego i campi crescono su 221 righe');
});

test('il fuoco non usa un verde estraneo alla tavolozza', function () {
  assert.doesNotMatch(html, /html\[data-theme="dark"\] \.input:focus\{box-shadow:0 0 0 3px rgba\(93,219,159/,
    'il colore del focus deve seguire i tre colori configurabili');
  assert.match(html, /\.input:focus\{outline:none;border-color:var\(--accent\);background:var\(--card\);box-shadow:0 0 0 3px var\(--accent-soft\)\}/);
});

test('il movimento ha un’unica curva e rispetta reduced-motion', function () {
  assert.match(html, /--ease:cubic-bezier\(\.2,\.7,\.2,1\)/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)\{/);
  assert.match(html, /scroll-behavior:auto!important/);
});

test('il salvataggio comunica lo stato con il puntino che pulsa', function () {
  assert.match(app, /el\.className = 'sync' \+ \(v === 'errore' \? ' err' : ''\) \+ \(v === 'busy' \? ' busy' : ''\)/);
  assert.match(html, /\.sync\.busy::before\{animation:syncPulse/);
});

test('toast e finestre sono annunciati e raggiungibili da tastiera', function () {
  assert.match(html, /id="toasts" role="status" aria-live="polite"/);
  assert.match(html, /id="modalBox" role="dialog" aria-modal="true"/);
  assert.match(app, /el\.setAttribute\('role', bad \? 'alert' : 'status'\)/);
  assert.match(app, /e\.key === 'Escape' && modal && modal\.classList\.contains\('on'\) && !TERMS_GATE/);
});

test('l’apertura di una finestra sposta il fuoco e la chiusura lo restituisce', function () {
  assert.match(app, /var MODAL_RETURN = null;/);
  assert.match(app, /MODAL_RETURN = document\.activeElement;/);
  assert.match(app, /querySelector\('button:not\(\[disabled\]\),input:not\(\[type="checkbox"\]\),select,textarea,a\[href\]'\)/);
  assert.match(app, /if \(MODAL_RETURN && MODAL_RETURN\.focus\) MODAL_RETURN\.focus\(\);/);
});

test('il consenso resta non chiudibile', function () {
  assert.match(app, /if \(TERMS_GATE\) return;\s*closeModal\(\);/);
});

test('l’accesso chiede i campi obbligatori e mostra cosa è stato digitato', function () {
  assert.match(html, /id="loginUser"[^>]*autofocus required/);
  assert.match(html, /id="loginPass"[^>]*enterkeyhint="go" required/);
  assert.match(html, /id="loginShow"/);
});
