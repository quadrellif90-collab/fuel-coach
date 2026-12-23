'use strict';

/* Una libreria di comandi sola: pulsanti, campi, schede, pillole, card,
   tabelle, finestre, avvisi e stati vuoti hanno una forma sola in tutto il
   sito. Le varianti nate modulo per modulo (tab-mini, pick-item, chan-pill,
   btn sm ghost con stili propri) non hanno più stili propri: stessa forma,
   stessi 44 px, stesso fuoco visibile e nessuno scorrimento a 320 px. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const library = css.slice(css.indexOf('/* ===== Libreria dei comandi ===== */'));

test('la libreria dei comandi sta in fondo al foglio e viene dopo le schede', function () {
  const schede = css.indexOf('/* ===== Schede ===== */');
  const lib = css.indexOf('/* ===== Libreria dei comandi ===== */');
  assert.ok(lib > schede && schede >= 0, 'la libreria non viene dopo le schede');
  assert.ok(library.length > 1000, 'la libreria è vuota');
});

test('pulsanti, campi, schede, pillole, card, tabelle, finestre e avvisi hanno una forma sola', function () {
  const forms = [
    ['.btn{', 'pulsanti'],
    ['.btn.primary{', 'pulsante principale'],
    ['.btn.ghost{', 'pulsante fantasma'],
    ['.btn.sm{min-height:44px', 'pulsante piccolo'],
    ['.input{', 'campi'],
    ['.input:focus{outline:none;border-color:var(--accent);background:var(--card);box-shadow:0 0 0 3px var(--accent-soft)}', 'fuoco dei campi'],
    ['.tabs button{min-height:44px', 'schede'],
    ['.pick-item{', 'voci a elenco'],
    ['.tab-mini{', 'schede mini'],
    ['.chan-pill{', 'pillole dei canali'],
    ['.card,.tile,.ath-card,.day-plan{', 'card'],
    ['.table{', 'tabelle'],
    ['.modal-box{', 'finestre'],
    ['.notice{', 'avvisi']
  ];
  forms.forEach(function (row) {
    assert.ok(library.includes(row[0]), 'manca la forma unica per ' + row[1]);
  });
  ['.btn.sm{min-height:44px', '.tab-mini{', '.chan-pill{', '.pick-item{'].forEach(function (selector) {
    const line = library.split('\n').find(function (row) { return row.indexOf(selector) === 0; }) || '';
    assert.match(line, /min-height:44px/, 'bersaglio tattile sotto 44 px per ' + selector);
  });
});

test('le varianti nate modulo per modulo non hanno più stili propri', function () {
  /* Una sola definizione piena per variante: quella della libreria. Le righe
     raggruppate dei vecchi livelli restano solo come selettori di insieme. */
  ['.tab-mini{', '.pick-item{', '.chan-pill{'].forEach(function (selector) {
    const outside = css.slice(0, css.indexOf('/* ===== Libreria dei comandi ===== */'))
      .split('\n').filter(function (line) { return line.indexOf(selector) === 0; });
    assert.deepEqual(outside, [], selector + ' ha ancora uno stile proprio fuori dalla libreria');
    const inside = library.split('\n').filter(function (line) { return line.indexOf(selector) === 0; });
    assert.equal(inside.length, 1, selector + ' manca nella libreria');
  });
  assert.match(library, /\.btn\.sm\{min-height:44px[^}]*border-radius:var\(--r-sm\)/, 'il pulsante piccolo ha ancora il raggio del modulo');
});

test('fuoco visibile e nessuno scorrimento orizzontale a 320 px', function () {
  assert.match(library, /\.btn:focus-visible,\.input:focus-visible,\.tabs button:focus-visible,\.tab-mini:focus-visible,\.chan-pill:focus-visible,\.pick-item:focus-visible,\.iconbtn:focus-visible\{outline:2px solid var\(--accent\);outline-offset:2px\}/, 'manca il fuoco visibile su ogni comando');
  assert.match(css, /\.list-row\{display:flex;flex-wrap:wrap/, 'le righe di elenco non vanno a capo');
  assert.match(css, /\.list-row \.btn\{max-width:100%;white-space:normal/, 'i pulsanti nelle righe escono dal bordo');
  assert.match(css, /\.table-wrap\{overflow-x:auto;-webkit-overflow-scrolling:touch\}/, 'le tabelle non scorrono dentro il proprio riquadro');
  assert.match(css, /@media \(max-width:380px\)\{/, 'manca la regola sotto i 380 px per la barra inferiore');
  assert.doesNotMatch(index, /style=/, 'index.html riporta attributi style di struttura');
});

test('stati vuoti, di caricamento e di errore con lo stesso aspetto e le stesse parole', function () {
  assert.match(library, /\.empty-box,\.empty,\.loading\{[^}]*border:1px dashed var\(--line-strong\)[^}]*text-align:center\}/, 'vuoto, caricamento ed errore non hanno lo stesso riquadro');
  assert.match(library, /\.err\{color:var\(--danger\);font-size:var\(--fs-label\)/, 'manca la forma unica dell’errore');
  assert.match(library, /\.empty-box \.btn,\.empty \.btn,\.loading \.btn\{margin-top:var\(--s3\)\}/, 'manca il comando di riprova nello stato vuoto');
  assert.match(library, /\.chip,\.badge\{[^}]*border-radius:6px/, 'etichette e pillole hanno forme diverse');
});
