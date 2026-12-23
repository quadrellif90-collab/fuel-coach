'use strict';

/* Giro UI/UX e design: bersagli tattili da 44 px, numeri annunciati ai
   lettori di schermo, contrasto dei token derivati e degli avvisi sulla
   tavolozza sola, righe che a 320 px vanno a capo e stati vuoti che
   dicono cosa manca. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const theme = require('../theme.js');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8') + fs.readFileSync(path.join(root, 'app.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('i comandi secondari hanno bersagli tattili da almeno 44 px', function () {
  assert.match(index, /\.btn\.sm\{min-height:44px/, 'pulsanti piccoli');
  assert.match(index, /\.tabs button\{[^}]*min-height:44px/, 'schede');
  assert.match(index, /\.chan-pill\{[^}]*min-height:44px/, 'pillole dei canali');
  assert.match(index, /\.tab-mini\{[^}]*min-height:44px/, 'schede mini');
  assert.match(index, /\.nav button\{[^}]*min-height:44px/, 'voci di navigazione');
  assert.match(index, /\.iconbtn\{\s*position:relative;width:44px;height:44px/, 'pulsanti icona');
});

test('i numeri che cambiano si annunciano ai lettori di schermo', function () {
  assert.match(index, /id="navUnreadLive" aria-live="polite"/,
    'regione viva per il conteggio non lette');
  assert.match(app, /messaggi da leggere in Posta/, 'il conteggio si annuncia a parole');
  assert.match(app, /aria-label="' \+ esc\(n\.label \+ countLabel\) \+ '"/,
    'il pulsante di navigazione dice cosa conta il numero');
  assert.match(app, /id="notifBatchBody" aria-live="polite"/,
    '«N di M letti» si annuncia quando cambia');
  assert.match(app, /if \(host\.innerHTML !== nextBody\) host\.innerHTML = nextBody;/,
    'senza cambiamenti non si rilegge l’elenco');
  assert.match(index, /id="toasts" role="status" aria-live="polite"/,
    'gli esiti (ritiri, richieste) passano dai toast annunciati');
});

test('contrasto dei token derivati e degli avvisi sopra 4,5:1 sulla tavolozza sola', function () {
  const pairs = [
    ['ink', 'bg'], ['muted', 'bg'], ['gold', 'gold-soft'],
    ['danger', 'danger-soft'], ['ok', 'ok-soft'],
    ['accent-ink', 'accent'], ['panel-muted', 'panel'], ['panel-accent', 'panel']
  ];
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  pairs.forEach(function (pair) {
    const ratio = theme.contrast(tokens[pair[0]], tokens[pair[1]]);
    assert.ok(ratio >= 4.5,
      pair[0] + ' su ' + pair[1] + ' è ' + ratio.toFixed(2) + ':1');
  });
  assert.deepEqual(theme.warnings(theme.DEFAULT_PALETTE), [],
    'la tavolozza di casa non produce avvisi di contrasto');
  const source = fs.readFileSync(path.join(root, 'theme.js'), 'utf8');
  assert.match(source, /\['gold', 'gold-soft', 'gli avvisi oro sul loro sfondo'\]/,
    'gli avvisi del pannello colori controllano anche i token derivati');
  assert.match(source, /\['danger', 'danger-soft', 'gli avvisi rossi sul loro sfondo'\]/,
    'controllo anche per il rosso di avviso');
  assert.match(source, /\['panel-accent', 'panel',/, 'controllo anche per l’accento sul pannello');
});

test('a 320 px le righe vanno a capo e non allargano la pagina', function () {
  assert.match(index, /\.list-row\{display:flex;flex-wrap:wrap/,
    'le righe di elenco vanno a capo');
  assert.match(index, /\.list-row>\.grow\{min-width:0;overflow-wrap:anywhere\}/,
    'i testi lunghi senza spazi si spezzano');
  assert.match(index, /\.card-head>div\{min-width:0;overflow-wrap:anywhere\}/,
    'i titoli lunghi delle schede non allargano');
  assert.match(index, /\.list-row \.btn\{max-width:100%;white-space:normal/,
    'i pulsanti nelle righe restano dentro la pagina');
  assert.match(app, /data-notif-withdraw/, 'la riga con «Ritira non lette» resta presente');
});

test('gli elenchi nuovi dicono cosa manca invece del vuoto muto', function () {
  assert.match(app, /Nessun avviso per ora: quando tutti gli atleti di un gruppo avranno letto un invio, lo troverai qui\./,
    'stato vuoto degli avvisi letture');
  assert.match(app, /Nessuna programmazione per questo gruppo\./,
    'stato vuoto delle programmazioni');
  assert.match(app, /Nessuna notifica inviata di recente\./,
    'stato vuoto delle notifiche recenti');
  assert.match(app, /Nessun gruppo creato\. Crea il primo gruppo/,
    'stato vuoto dei gruppi con cosa fare');
});
