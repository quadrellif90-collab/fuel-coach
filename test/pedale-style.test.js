'use strict';

/* Il tema e il layout di Pedale Bellariese: fondo carta freddo, nero della
   scritta, blu cyano dell'accento, turchese e verde del club; caratteri
   Manrope e Barlow Condensed serviti da casa; barra laterale nera con la voce
   attiva turchese, schede e comandi a pillola, superfici in vetro chiaro.
   Le prove tengono il legame con la palette del progetto Pedale Bellariese. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const css = read('app.css');
const manifest = JSON.parse(read('manifest.json'));
const html = read('index.html');

test('la tavolozza è quella di Pedale Bellariese, non quella vecchia', function () {
  assert.deepEqual(theme.DEFAULT_PALETTE, { cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' });
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  assert.equal(tokens['bg'], '#EEF3F5');
  assert.equal(tokens['panel'], '#001319');
  assert.equal(tokens['accent'], '#0066B3');
  assert.equal(tokens['cyan'], '#1DBECF');
  assert.equal(tokens['verde'], '#00FABC');
  assert.deepEqual(theme.warnings(theme.DEFAULT_PALETTE), [], 'la tavolozza di Pedale non deve dare avvisi di contrasto');
  assert.equal(theme.normalizePalette({ cream: '#F2E8D5', red: '#4C6427', charcoal: '#13253A' }).cream, '#EEF3F5',
    'la tavolozza vecchia salvata si rilegge come quella di Pedale');
  assert.doesNotMatch(css, /#FDFBF7|#F2E8D5|#4C6427|#13253A|#855200/i, 'app.css scrive ancora i colori della tavolozza vecchia');
  assert.doesNotMatch(html, /#FDFBF7/i, 'index.html cita ancora il fondo panna');
  assert.equal(manifest.background_color, '#EEF3F5');
  assert.equal(manifest.theme_color, '#EEF3F5');
});

test('i font del club sono serviti da casa, senza CDN', function () {
  ['fonts/manrope-latin-wght-normal.woff2', 'fonts/barlow-condensed-latin-600-normal.woff2',
    'fonts/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-latin-800-normal.woff2'].forEach(function (file) {
    assert.ok(fs.existsSync(path.join(root, file)), 'manca ' + file);
  });
  assert.match(css, /@font-face\{font-family:"Manrope Variable"/);
  assert.match(css, /@font-face\{font-family:"Barlow Condensed"/);
  assert.match(css, /url\("\/fonts\/barlow-condensed-latin-800-normal\.woff2"\)/);
  assert.match(css, /--display:"Barlow Condensed"/);
  assert.match(css, /--sans:"Manrope Variable",Manrope/);
  const server = read('server.js');
  assert.match(server, /'\/fonts\/manrope-latin-wght-normal\.woff2': \['fonts\/manrope-latin-wght-normal\.woff2', 'font\/woff2'\]/);
  assert.match(read('Dockerfile'), /COPY fonts \.\/fonts/);
  assert.match(read('sw.js'), /'\/fonts\/barlow-condensed-latin-700-normal\.woff2'/);
  assert.doesNotMatch(html, /fonts\.googleapis|cdn\.jsdelivr/, 'index.html carica font da una CDN');
});

test('il layout segue quello di Pedale: barra nera, intestazioni condensate, schede e comandi a pillola', function () {
  const at = css.indexOf('/* ===== Tema Pedale Bellariese ===== */');
  assert.ok(at > css.indexOf('/* ===== Libreria dei comandi ===== */'), 'manca il blocco del tema Pedale in fondo al foglio');
  const block = css.slice(at);
  assert.match(css, /\.app\{grid-template-columns:var\(--shell\) minmax\(0,1fr\)\}/);
  assert.match(css, /--shell:252px/, 'la barra laterale non ha la larghezza di Pedale');
  assert.match(block, /\.side\{[\s\S]*?background-color:var\(--panel\)/, 'la barra laterale non è nera');
  assert.match(block, /\.side \.nav button\.on\{[\s\S]*?background:var\(--cyan\)/, 'la voce attiva non è turchese');
  assert.match(block, /body h1,body h2,body \.brand[\s\S]*?font-family:var\(--display\)/, 'i titoli non usano Barlow Condensed');
  assert.match(block, /text-transform:uppercase/, 'i titoli non sono maiuscoli come a Pedale');
  assert.match(block, /body \.card[\s\S]*?background-color:var\(--glass\)[\s\S]*?linear-gradient\(160deg,var\(--glass-strong\),var\(--glass\)\)/, 'le schede non sono in vetro chiaro');
  assert.match(block, /body \.btn\{[\s\S]*?border-radius:999px/, 'i pulsanti non sono a pillola');
  assert.match(block, /body \.btn\.primary\{[\s\S]*?background-color:var\(--ink\)/, 'il pulsante principale non è nero');
  assert.match(block, /body \.btn\.primary:hover\{[\s\S]*?background-color:var\(--cyan\)/, 'il pulsante principale non diventa turchese');
  assert.match(block, /body \.tabs button\{[\s\S]*?border-radius:999px/, 'le schede non sono a pillola');
  assert.match(block, /body \.tabs button\.on[\s\S]*?background:var\(--ink\)/, 'la scheda attiva non è nera');
  assert.match(block, /body \.athlete-nav\{[\s\S]*?flex-direction:row[\s\S]*?overflow-x:auto/, 'la navigazione atleta non è una barra di pillole');
  assert.match(block, /body \.topbar\{[\s\S]*?background-color:var\(--panel\)/, 'la testata atleta non è scura');
  assert.match(block, /body \.today-strip\{[\s\S]*?background-color:var\(--panel\)/, 'la striscia di oggi non è scura');
  assert.match(block, /body \.workspace-metric b\{[\s\S]*?font-family:var\(--display\)/, 'i numeri di riepilogo non sono condensati');
  assert.match(block, /body \.input,body select,body textarea\{[\s\S]*?border-radius:12px/, 'i campi non hanno gli angoli morbidi');
  assert.match(block, /body \.input:focus[\s\S]*?border-color:var\(--navy\)/, 'il fuoco dei campi non è blu cyano');
  /* Sul telefono la barra laterale è nascosta: il tema deve riportare la
     griglia a una colonna sola, altrimenti lo staff resta dentro i 252 px
     della barra e il banco di lavoro non si adatta allo schermo. */
  const mobile = block.slice(block.indexOf('@media (max-width:920px)'));
  assert.match(mobile, /body \.app,\.app\{grid-template-columns:minmax\(0,1fr\)\}/, 'sul telefono la griglia dello staff non torna a una colonna sola');
  assert.match(mobile, /body \.main,body\[data-role="atleta"\] \.main\{max-width:none\}/, 'sul telefono il contenuto resta con una larghezza massima da scrivania');
});

test('nessuna regola del tema Pedale nomina classi che non esistono nel sito', function () {
  const audit = require('../scripts/audit-unused.js');
  const result = audit.check({ root: root });
  assert.deepEqual(result.problems, [], result.problems.map(function (row) { return row.kind + ' ' + row.name; }).join(' · '));
});
