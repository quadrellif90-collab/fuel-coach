'use strict';

/* Il controllo di ciò che nessuno usa si prova da solo: una regola che non si
   sa far fallire non è una regola. I casi qui sotto sono testi finti, senza
   disco né server; l'ultimo test controlla il repository vero, perché la build
   si ferma solo se il controllo sa dire di sì quando è tutto in ordine. */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const audit = require('../scripts/audit-unused.js');

const root = path.join(__dirname, '..');

function base(patch) {
  const files = {
    'index.html': '<link rel="stylesheet" href="app.css"><div class="btn"></div><script src="app.js"></script><script src="theme.js"></script>',
    'app.css': ':root{\n  --used: 1;\n  --dead: 2;\n}\n.btn{color:var(--used)}\n',
    'app.js': 'function used() { return 1; }\nused();\n',
    'theme.js': "var t = {};\nt['theme-dead'] = 'x';\n",
    'test/app.test.js': ''
  };
  Object.keys(patch || {}).forEach(function (key) { files[key] = patch[key](files[key]); });
  return files;
}

function kinds(patch) {
  return audit.analyze(base(patch)).problems.map(function (row) { return row.kind + ' ' + row.name; });
}

test('un modulo che nessun file carica o richiede si segnala', function () {
  assert.ok(kinds({ 'orphan.js': function () { return '1;'; } }).indexOf('module orphan.js') >= 0);
  assert.ok(kinds().indexOf('module app.js') < 0, 'un modulo caricato da index.html non si segnala');
});

test('una classe o un id del foglio che nessuna vista nomina si segnalano', function () {
  assert.ok(kinds({ 'app.css': function (css) { return css + '.mai-vista{color:red}\n#mai-id{color:red}\n'; } })
    .indexOf('css-class .mai-vista') >= 0);
  assert.ok(kinds({ 'app.css': function (css) { return css + '.mai-vista{color:red}\n#mai-id{color:red}\n'; } })
    .indexOf('css-id #mai-id') >= 0);
  assert.ok(kinds({ 'index.html': function (html) { return html + '<div class="mai-vista" id="mai-id"></div>'; } })
    .indexOf('css-class .mai-vista') < 0);
});

test('un token dichiarato e mai richiamato con var() si segnala, anche se viene dal tema', function () {
  const found = kinds();
  assert.ok(found.indexOf('token --dead') >= 0, 'token del foglio non usato');
  assert.ok(found.indexOf('token theme-dead') >= 0, 'token del tema non usato');
  assert.ok(found.indexOf('token --used') < 0, 'un token usato non si segnala');
});

test('una funzione che nessuno chiama si segnala; una chiamata dalle prove conta', function () {
  const unused = kinds({ 'app.js': function (app) { return app + 'function maiChiamata() {}\n'; } });
  assert.ok(unused.indexOf('function maiChiamata') >= 0);
  const inTest = kinds({
    'app.js': function (app) { return app + 'function soloProva() {}\n'; },
    'test/app.test.js': function () { return 'soloProva();\n'; }
  });
  assert.ok(inTest.indexOf('function soloProva') < 0, 'le prove restano come uso');
});

test('i residui del tema sparito e del suo ramo si segnalano', function () {
  const found = kinds({
    'app.js': function (app) {
      return app + 'document.documentElement.setAttribute("data-theme", "dark");\nFC.workspace();\n';
    }
  });
  assert.ok(found.some(function (row) { return row.indexOf('theme data-theme') === 0; }));
  assert.ok(found.some(function (row) { return row.indexOf('theme FC.workspace') === 0; }));
});

test('il repository non ha voci senza uso: la build può fermarsi su questo controllo', function () {
  const result = audit.check({ root: root });
  assert.deepEqual(result.problems, [], result.problems.slice(0, 10).map(function (row) { return row.kind + ' ' + row.name; }).join(' · '));
  assert.ok(result.selectors > 100, 'selettori CSS letti: ' + result.selectors);
  assert.ok(result.tokens > 5, 'token letti: ' + result.tokens);
});
