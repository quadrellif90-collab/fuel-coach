'use strict';

/* Lo stile «Vetro»: una superficie traslucida sola, ricavata dalla tavolozza
   sola (`theme.js`) e stesa in `app.css`; la sfocatura sta solo sulle
   superfici grandi, i comandi portano il velo senza sfocatura, e senza
   trasparenza ridotta, con contrasto alto, senza sfocatura o in stampa il
   vetro torna pieno. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');
const libraryAt = css.indexOf('/* ===== Libreria dei comandi ===== */');
const vetroAt = css.indexOf('/* ===== Vetro ===== */');
const vetro = css.slice(vetroAt, libraryAt);
const library = css.slice(libraryAt);
const surface = vetro.slice(0, vetro.indexOf('@media print'));

test('il vetro viene dalla tavolozza sola, con contrasti leggibili', function () {
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  ['glass', 'glass-strong', 'glass-panel', 'glass-line', 'glass-hi'].forEach(function (key) {
    assert.match(tokens[key], /^rgba\(/, key + ' non è un velo rgba');
  });
  assert.match(css, /--glass:rgba\(255,255,254,\.84\)/, 'manca il velo predefinito del foglio');
  assert.match(css, /--glass-strong:rgba\(255,255,254,\.95\)/, 'manca il velo pieno del foglio');
  assert.match(css, /--glass-panel:rgba\(13,24,38,\.94\)/, 'manca il velo del pannello');
  assert.match(css, /--glass-line:rgba\(19,37,58,\.16\)/, 'manca il filo del vetro');
  assert.match(css, /--glass-hi:rgba\(255,255,255,\.65\)/, 'manca il filo di luce');
  assert.match(css, /--glass-blur:blur\(18px\) saturate\(1\.5\)/, 'manca la sfocatura del vetro');
  assert.match(css, /--r:20px; --r-sm:12px;/, 'i raggi del vetro non sono morbidi');
});

test('il blocco Vetro sta dopo le schede e prima della libreria', function () {
  const schede = css.indexOf('/* ===== Schede ===== */');
  assert.ok(schede >= 0, 'manca il blocco Schede');
  assert.ok(vetroAt > schede, 'il blocco Vetro non viene dopo le schede');
  assert.ok(libraryAt > vetroAt, 'la libreria dei comandi non viene dopo il Vetro');
  assert.doesNotMatch(surface, /#[0-9a-f]{3,6}/i, 'il Vetro scrive colori fissi invece dei token');
  assert.match(vetro, /\.card,\.tile,\.ath-card,\.day-plan[^{]*\{[^}]*background:var\(--glass\)/, 'le schede non hanno il vetro');
  assert.match(vetro, /\.side\{[^}]*background:var\(--glass-panel\)/, 'la barra laterale non ha il vetro');
  assert.ok(vetro.includes('.modal{\n  background:rgba(7,10,16,.42);\n  -webkit-backdrop-filter:blur(10px);\n  backdrop-filter:blur(10px);'), 'la finestra non sfoca lo sfondo');
  assert.match(vetro, /\.popover\{[^}]*background:var\(--glass-strong\)/, 'il popover non ha il vetro');
  assert.match(vetro, /\.toast\{[^}]*background:var\(--glass-panel\)/, 'gli avvisi non hanno il vetro');
  assert.match(vetro, /\.bottomnav\{[^}]*background:var\(--glass-strong\)/, 'la barra inferiore non ha il vetro');
});

test('la sfocatura sta solo sulle superfici grandi, non sui comandi', function () {
  ['.btn{', '.btn.sm{', '.btn.primary{', '.btn.ghost{', '.btn.danger{', '.input{', '.tab-mini{', '.chan-pill{', '.pick-item{'].forEach(function (selector) {
    const line = library.split('\n').find(function (row) { return row.indexOf(selector) === 0; }) || '';
    assert.ok(line.length > 0, 'manca ' + selector + ' nella libreria');
    assert.doesNotMatch(line, /backdrop-filter/, selector + ' sfoca: troppo lavoro sul telefono');
  });
  assert.ok(vetro.includes('@media (prefers-reduced-transparency:reduce){'), 'manca il ripiego per chi riduce la trasparenza');
  assert.ok(vetro.includes('@media (prefers-contrast:more){'), 'manca il ripiego per il contrasto alto');
  assert.ok(vetro.includes('@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){'), 'manca il ripiego senza sfocatura');
  assert.ok(vetro.includes('@media (prefers-reduced-motion:reduce){'), 'manca il rispetto per chi riduce il movimento');
  assert.ok(vetro.includes('@media print{'), 'manca la stampa senza vetro');
  assert.match(vetro, /@media print\{[^}]*body\{background:#fff\}/, 'in stampa il fondo non torna bianco');
});

test('i campi e la card di accesso non escono dal bordo a 320 px', function () {
  assert.ok(css.includes('*,*::before,*::after{box-sizing:border-box}'), 'manca box-sizing:border-box sul foglio');
  assert.match(css, /\.input\{[^}]*width:100%;[^}]*padding:10px 13px/, 'i campi sommano il padding alla larghezza');
  assert.match(css, /\.login-wrap\{[^}]*width:100%;[^}]*padding:/, 'la card di accesso somma il padding alla larghezza');
});
test('i componenti della libreria portano il vetro', function () {
  assert.match(library, /\.btn\{[^}]*background:var\(--glass\)/, 'i pulsanti non hanno il velo');
  assert.match(library, /\.btn\.danger\{[^}]*background:var\(--glass\)/, 'il pulsante di pericolo non ha il velo');
  assert.match(library, /\.input\{[^}]*background:var\(--glass-strong\)/, 'i campi non hanno il velo pieno');
  assert.match(library, /\.tab-mini\{[^}]*background:var\(--glass\)/, 'le schede mini non hanno il velo');
  assert.match(library, /\.chan-pill\{[^}]*background:var\(--glass\)/, 'le pillole dei canali non hanno il velo');
  assert.match(library, /\.pick-item\{[^}]*background:transparent/, 'le voci a elenco non sono dentro il vetro');
  assert.match(library, /\.card,\.tile,\.ath-card,\.day-plan\{[^}]*background:var\(--glass\)/, 'le card della libreria non hanno il vetro');
  assert.match(library, /\.modal-box\{[^}]*background:var\(--glass-strong\)/, 'le finestre non hanno il vetro');
  assert.match(library, /\.notice\{[^}]*background:var\(--glass\)/, 'gli avvisi non hanno il velo');
  assert.match(library, /\.empty-box,\.empty,\.loading\{[^}]*background:var\(--glass\)/, 'gli stati vuoti non hanno il velo');
});
