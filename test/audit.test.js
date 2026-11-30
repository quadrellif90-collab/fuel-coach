/* Regression guards del controllo 4.17.2.
   Ogni test qui blocca un difetto che era visibile all'utente, non uno stile
   di codice: se un giorno uno di questi test fallisce, qualcuno ha rimesso in
   piede il difetto, non "migliorato" il progetto.
   Run: node --test test/audit.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const report = require('../report.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

/* ---------- PDF del report mensile ---------- */

test('il PDF del report non trasforma apostrofi e trattini in punti interrogativi', function () {
  const doc = {
    title: 'Report di Anna Bianchi',
    subtitle: 'novembre 2026',
    meta: [],
    sections: [{ heading: 'Note', rows: [['Nota', 'l’atleta non ha registrato l’introito — riprovare']] }],
    footer: 'generato'
  };
  const pdf = report.buildPdf(doc).toString('latin1');
  assert.ok(pdf.indexOf('l’atleta'.replace('’', "'")) >= 0, 'l’apostrofo curvo deve diventare un apostrofo semplice');
  assert.ok(pdf.indexOf('?atleta') < 0, 'un apostrofo non deve diventare "?"');
  assert.ok(pdf.indexOf('—') < 0 && pdf.indexOf('?') < 0, 'nessun carattere perso nel PDF');
});

test('escapeText conserva l’ASCII e sostituisce solo i caratteri fuori da WinAnsi', function () {
  assert.strictEqual(report.escapeText('Peso 69,5 kg'), 'Peso 69,5 kg');
  assert.strictEqual(report.escapeText('caffè'), 'caffè');
  assert.strictEqual(report.escapeText('a\u2019b'), "a'b");
  assert.strictEqual(report.escapeText('a\u201cb\u201d'), 'a"b"');
  assert.strictEqual(report.escapeText('a\u4e2db'), 'a?b');
  assert.strictEqual(report.escapeText('(x)'), '\\(x\\)');
});

/* ---------- file statici ---------- */

test('robots.txt è servito come testo e non come pagina HTML', function () {
  const server = read('server.js');
  assert.match(server, /'\/robots\.txt': \['robots\.txt', 'text\/plain; charset=utf-8'\]/,
    'robots.txt deve stare nella mappa STATIC: senza, il ripiego restituisce index.html');
  const robots = read('robots.txt');
  assert.match(robots, /^Disallow: \/$/m, 'l’applicazione è privata: nessuna pagina indicizzabile');
});

/* ---------- versione ---------- */

test('versione, cache del service worker e script di index.html sono allineati', function () {
  const version = JSON.parse(read('package.json')).version;
  assert.match(read('sw.js'), new RegExp("CACHE_NAME = 'fuel-coach-v" + version.replace(/\./g, '\\.') + "'"));
  assert.match(read('server.js'), new RegExp("let APP_VERSION = '" + version.replace(/\./g, '\\.') + "'"));
  const html = read('index.html');
  const stale = [...html.matchAll(/\?v=([0-9][^"]*)"/g)].map((m) => m[1]).filter((v) => v !== version);
  assert.deepStrictEqual(stale, [], 'script con versione vecchia: ' + stale.join(', '));
});

/* ---------- integrazioni coerenti con il codice ---------- */

test('Garmin è offerto con la chiave personale, non con un token inesistente', function () {
  const app = read('app.js');
  /* Le rotte /api/garmin|wahoo|trainingpeaks/connect rispondono 501: una
     schermata che chiede un token e poi lo salva finge un collegamento. */
  assert.doesNotMatch(app, /prompt\('Inserisci il token Garmin/,
    'Garmin si collega con la chiave personale in Profilo → Connessioni');
  assert.doesNotMatch(app, /prompt\('Inserisci il token Wahoo/);
  assert.doesNotMatch(app, /prompt\('Inserisci il token TrainingPeaks/);
  assert.doesNotMatch(app, /api\('POST', '\/api\/garmin\/connect'/,
    'la rotta risponde 501: non va chiamata come se funzionasse');
  assert.match(app, /Profilo → Connessioni/, 'la schermata deve dire dove si collega davvero');
});

test('la sincronizzazione periodica include Garmin', function () {
  const server = read('server.js');
  const start = server.indexOf('async function runActivitySync');
  const block = server.slice(start, start + 1600);
  assert.doesNotMatch(block, /provider === 'garmin'\) return/,
    'Garmin con la chiave personale si sincronizza come gli altri servizi');
  assert.match(block, /info\.kind !== 'training'/, 'resta il filtro per tipo di servizio');
});

test('Garmin non è descritto come «solo tramite Intervals.icu»', function () {
  const extras = read('extras.js');
  const connections = read('extras-connections.js');
  /* Garmin ha un collegamento diretto (chiave personale): ogni testo che lo
     rimanda a Intervals.icu contraddice il codice e confonde l'atleta. */
  assert.doesNotMatch(extras, /Garmin Connect, Wahoo, Polar, Suunto e Zwift si collegano una volta sola in Intervals/);
  assert.match(extras, /Garmin Connect ha qui il suo collegamento diretto/);
  assert.doesNotMatch(connections, /attività di Garmin, Polar, COROS, Wahoo e Zwift senza/,
    'Intervals.icu non è più presentato come la via per Garmin');
  assert.doesNotMatch(connections, /, per Garmin e COROS, l’approvazione/,
    'Garmin non richiede più l’approvazione del programma partner');
  assert.match(connections, /function garminBlock/, 'resta il riquadro con la chiave personale');
});

/* ---------- codice morto ---------- */

test('la lista della spesa non lascia una vista vuota né codice irraggiungibile', function () {
  const html = read('index.html');
  const app = read('app.js');
  assert.doesNotMatch(html, /id="view-spesa"/, 'la sezione resta nel DOM senza chi la disegna');
  /* Il comando e la vista non hanno più un pulsante che li richiami: restano
     solo come codice morto finché qualcuno non li rimuove. */
  ['renderSpesa', 'shoppingHtml', 'shoppingTotals', 'printShopping', 'printSpesa'].forEach(function (name) {
    assert.doesNotMatch(app, new RegExp('function ' + name + '\\b|case \'' + name + '\''),
      name + ' è rimasto nel codice senza essere richiamato da nessuna schermata');
  });
  assert.doesNotMatch(app, /UI\.spesaScope = t\.value/, 'il campo di una vista rimossa non deve restare attivo');
});

/* ---------- documentazione ---------- */

test('README dichiara la versione e lo schema in esecuzione', function () {
  const version = JSON.parse(read('package.json')).version;
  const schema = require('../migrations.js').CURRENT_SCHEMA_VERSION;
  const readme = read('README.md');
  assert.match(readme, new RegExp('Versione corrente: \\*\\*' + version.replace(/\./g, '\\.') + '\\*\\*'));
  assert.match(readme, new RegExp('schema v' + schema + '\\b'), 'lo schema del README deve essere quello vero');
  assert.doesNotMatch(readme, /schema v1→v15/, 'il README era indietro di due schemi');
});
