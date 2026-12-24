'use strict';

/* L'avvio sul telefono: la pagina non deve scaricare gli script uno dopo
   l'altro (senza `defer` il browser li esegue in fila, aspettando ogni file) e
   il manifesto dell'app installata deve portare la tavolozza sola, non i colori
   del tema sparito. Il server, infine, tiene i file dell'interfaccia in memoria
   invece di rileggerli dal disco a ogni richiesta. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const version = require('../package.json').version;

test('index.html: tutti gli script del corpo sono differiti, il tema resta subito', function () {
  const html = read('index.html');
  const tags = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(tags.length >= 40, 'script trovati: ' + tags.length);
  const deferred = tags.filter((tag) => /\sdefer\b/.test(tag));
  const eager = tags.filter((tag) => !/\sdefer\b/.test(tag));
  assert.equal(eager.length, 1, 'solo theme.js si carica subito: ' + eager.join(' '));
  assert.match(eager[0], /src="theme\.js\?v=/);
  assert.ok(html.indexOf(eager[0]) < html.indexOf('</head>'), 'theme.js sta nella testata');
  assert.equal(deferred.length, tags.length - 1, 'gli script del corpo devono avere defer');
  for (const name of ['app.js', 'extras.js', 'data.js', 'extras-governance.js']) {
    const tag = deferred.find((row) => row.indexOf('src="' + name) >= 0);
    assert.ok(tag, name + ' non è differito');
  }
  for (const tag of tags) {
    const src = (tag.match(/src="([^"]+)"/) || [])[1] || '';
    assert.ok(src.endsWith('?v=' + version), 'script senza la versione del rilascio: ' + tag);
  }
});

test('il manifesto e le icone dell’app installata usano la tavolozza sola', function () {
  const manifest = JSON.parse(read('manifest.json'));
  const html = read('index.html');
  const meta = (html.match(/<meta name="theme-color" content="(#[0-9A-Fa-f]{6})">/) || [])[1];
  assert.equal(manifest.background_color, '#EEF3F5', 'lo sfondo dell’avvio non è il fondo carta di Pedale');
  assert.equal(manifest.theme_color, meta, 'theme_color del manifesto e della pagina devono coincidere');
  const icons = JSON.stringify(manifest.icons || []);
  assert.ok(icons.indexOf('%23001319') >= 0, 'le icone non portano il nero di Pedale');
  assert.ok(icons.indexOf('%2300FABC') >= 0, 'le icone non portano il verde di Pedale');
  assert.doesNotMatch(icons, /4C6427|F2E8D5|00675F|E8F0F6/, 'le icone portano ancora i colori vecchi');
});

test('l’anteprima per ruolo mette il nonce anche sugli script differiti', function () {
  /* La finestra «Anteprima per ruolo» rifà la pagina con una CSP a nonce: se la
     regola che aggiunge il nonce cerca solo `<script src=` (senza attributi in
     mezzo), con `defer` nessuno script dell’anteprima parte e il corpo resta
     `data-role="none"`. La prova usa la stessa forma di regola del server. */
  const server = read('server.js');
  assert.match(server, /\.replace\(\/<script\(\[\^>\]\*\)\\ssrc=\/g, '<script\$1 nonce="/,
    'l’anteprima per ruolo non aggiunge il nonce con una regola che regge gli attributi');
  const html = read('index.html');
  const out = html.replace(/<script([^>]*)\ssrc=/g, '<script$1 nonce="N" src=');
  const tags = [...out.matchAll(/<script\b[^>]*\ssrc="[^"]+"[^>]*>/g)].map((m) => m[0]);
  assert.ok(tags.length >= 40, 'script trovati nell’anteprima: ' + tags.length);
  for (const tag of tags) assert.ok(tag.includes('nonce="N"'), 'script senza nonce nell’anteprima: ' + tag);
});

test('il server tiene i file dell’interfaccia in memoria invece di rileggerli', function () {
  const server = read('server.js');
  assert.match(server, /const STATIC_CACHE = new Map\(\);/, 'manca la copia in memoria dei file statici');
  assert.match(server, /function readStaticFile\(file, done\)/, 'manca la lettura con la copia in memoria');
  assert.match(server, /STATIC_CACHE\.get\(file\)/, 'la copia non viene mai consultata');
  assert.match(server, /STATIC_CACHE\.set\(file, buf\)/, 'la copia non viene mai riempita');
  const serve = server.slice(server.indexOf('function serveStatic('));
  assert.match(serve, /readStaticFile\(entry\[0\], \(err, buf\) => \{/, 'serveStatic non usa la copia in memoria');
  assert.doesNotMatch(serve, /fs\.readFile\(path\.join\(__dirname, entry\[0\]\)/, 'serveStatic rilegge ancora il disco a ogni richiesta');
});
