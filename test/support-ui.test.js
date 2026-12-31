'use strict';

/* Interfaccia del centro assistenza: schermata raggiungibile dal Profilo
   dell'atleta e dal menu dello staff, ricerca e FAQ richiudibili, contatti,
   modulo con categoria e consenso ai soli dati tecnici, richieste con stato,
   stati vuoti dichiarati, colonna sola e comandi da 44 px. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };
const version = JSON.parse(read('package.json')).version;

test('la schermata Assistenza è collegata a index, server, cache, Docker e profilo dello staff', function () {
  const html = read('index.html');
  const server = read('server.js');
  const sw = read('sw.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  assert.ok(html.includes('<section class="view" id="view-assistenza"></section>'));
  assert.ok(html.includes('<script defer src="extras-support.js?v=' + version + '"></script>'));
  assert.match(server, /'\/extras-support\.js': \['extras-support\.js'/);
  assert.ok(sw.includes("'/extras-support.js'"));
  assert.match(docker, /support\.js extras-support\.js/);
  assert.ok(pkg.scripts.check.includes('support.js'));
  assert.ok(pkg.scripts.check.includes('routes/support.js'));
  assert.ok(pkg.scripts.check.includes('extras-support.js'));

  const app = read('app.js');
  assert.match(app, /\{ id: 'assistenza', label: 'Assistenza' \}/);
  assert.match(app, /function renderAssistenza\(\)/);
  assert.match(app, /window\.FCSupport\.staffScreen\(\)/);
  assert.match(app, /UI\.view === 'assistenza'/);

  const extras = read('extras.js');
  assert.match(extras, /data-x-tab="assistenza">Apri il centro assistenza</);
  assert.match(extras, /\{ id: 'assistenza', label: 'Assistenza'/);
  assert.match(extras, /window\.FCSupport\.athleteScreen/);
});

test('il modulo dell’assistenza ha ricerca, FAQ richiudibili, contatti, modulo e stati vuoti', function () {
  const support = read('extras-support.js');
  assert.doesNotMatch(support, /style="/, 'la schermata scrive stili in linea');
  assert.match(support, /data-support-search/);
  assert.match(support, /<details class="support-faq"/);
  assert.match(support, /<summary>/);
  assert.match(support, /data-support-missing="faq"/);
  assert.match(support, /non ha ancora FAQ per il tuo ruolo/);
  assert.match(support, /data-support-missing="contacts"/);
  assert.match(support, /Nessun contatto di assistenza configurato/);
  assert.match(support, /data-support-request-form/);
  assert.match(support, /id="supportCategory"/);
  assert.match(support, /id="supportDescription"/);
  assert.match(support, /id="supportTechnical"/);
  assert.match(support, /Nessun dato di salute/);
  assert.match(support, /data-support-contacts-form/);
  assert.match(support, /id="supportContactEmail"/);
  assert.match(support, /data-sup-action="status"/);
  assert.match(support, /data-sup-action="retry"/);
  assert.match(support, /Caricamento del centro assistenza/);
  assert.match(support, /Richiesta inviata allo staff/);
  assert.match(support, /Aperta/);
  assert.match(support, /Chiusa/);
  assert.match(support, /\/api\/support\/requests/);
  assert.match(support, /\/api\/support\/contacts/);
  assert.ok(support.includes("api('GET', '/api/support')"));
});

test('lo stile del centro assistenza usa i token, una colonna da 320 px e comandi da 44 px', function () {
  const css = read('app.css');
  const at = css.indexOf('/* ===== Centro assistenza ===== */');
  assert.ok(at > 0, 'manca il blocco del centro assistenza');
  const block = css.slice(at);
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}/i, 'il centro assistenza scrive colori fissi');
  assert.doesNotMatch(block, /linear-gradient\(/, 'il centro assistenza usa un gradiente');
  assert.match(block, /\.support-screen\{[^}]*grid-template-columns:minmax\(0,1fr\)/);
  assert.match(block, /\.support-screen \.support-card\{[^}]*min-width:0/);
  assert.match(block, /\.support-faq summary\{[^}]*min-height:44px/);
  assert.match(block, /\.support-screen \.input[^}]*min-height:44px/);
  assert.match(block, /\.support-contact-row\{[^}]*min-height:44px/);
  assert.match(block, /\.support-check\{[^}]*min-height:44px/);
  assert.match(block, /overflow-wrap:anywhere/);
  assert.match(block, /@media \(max-width:420px\)/);
});
