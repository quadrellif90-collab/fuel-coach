'use strict';

/* L'inventario delle rotte si controlla da solo.
   `audit/MATRIX.md` dice, per ogni famiglia di rotte, cosa deve succedere a
   ciascuna delle otto persone; `scripts/audit-routes.js` ricava le famiglie dal
   codice e confronta. Qui si prova il confronto con testi finti — una regola che
   non si sa far fallire non è una regola — e si controlla che la matrice del
   repository copra davvero tutta la superficie: una rotta nuova che nessuno ha
   messo in matrice è una verifica che non verrà mai fatta. */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const audit = require('../scripts/audit-routes.js');

const root = path.join(__dirname, '..');

/* Una matrice minima: una riga per famiglia, tutte le attese scritte. */
function matrix(rows) {
  const head = [
    '| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|'
  ];
  return head.concat(rows.map(function (row) {
    return '| ' + row.join(' | ') + ' |';
  })).join('\n');
}

const FILLED = ['401', '200', '200', '200', '200', '200', '403', '403', 'esito', '—'];

function row(family, cells) {
  return [family, 'GET'].concat(cells || FILLED);
}

function problems(patch) {
  const base = {
    sources: { 'server.js': "if (pathname === '/api/state' && req.method === 'GET') {" },
    matrix: matrix([row('/api/state')])
  };
  Object.keys(patch || {}).forEach(function (key) { base[key] = patch[key](base[key]); });
  return audit.checkTexts(base).problems;
}

test('la matrice del repository copre tutte le famiglie di rotte del codice', function () {
  const result = audit.check({ root: root });
  assert.deepEqual(result.problems, [], 'matrice incoerente');
  assert.ok(result.families >= 60, 'famiglie di rotte lette: ' + result.families);
  assert.equal(result.families, result.inMatrix, 'ogni famiglia del codice ha una riga');
});

test('la famiglia di una rotta si ricava dai segmenti, non dalla memoria', function () {
  assert.equal(audit.familyOf('/api/ai/proposal/approve'), '/api/ai/*');
  assert.equal(audit.familyOf('/api/state'), '/api/state');
  assert.equal(audit.familyOf('/api/invite/'), '/api/invite/*');
  assert.equal(audit.familyOf('/api/calendar/'), '/api/calendar/*');
  assert.equal(audit.familyOf('/api/'), null);
  assert.equal(audit.familyOf('/api'), null);
  assert.equal(audit.familyOf('/healthz'), null);
});

test('solo un confronto è una rotta: una stringa in un messaggio non lo è', function () {
  const found = audit.familiesIn([
    "const hint = '/api/not-a-route';",
    "if (pathname === '/api/session') {}",
    "if (pathname.indexOf('/api/calendar/') === 0) {}",
    "if (path.indexOf('/api/channels') !== 0) {}"
  ].join('\n'));
  assert.deepEqual(Object.keys(found).sort(), ['/api/calendar/*', '/api/channels', '/api/session']);
});

test('una famiglia nuova nel codice senza riga in matrice si rifiuta', function () {
  const found = problems({
    sources: function () {
      return { 'server.js': "if (pathname === '/api/state') {}\nif (pathname === '/api/new-thing') {}" };
    }
  });
  assert.ok(found.some(function (line) { return line.indexOf('/api/new-thing') >= 0; }), found.join(' · '));
});

test('una riga di matrice che il codice non ha più si rifiuta', function () {
  const found = problems({
    matrix: function () { return matrix([row('/api/state'), row('/api/sparito')]); }
  });
  assert.ok(found.some(function (line) { return line.indexOf('/api/sparito') >= 0; }), found.join(' · '));
});

test('un esito inventato e una colonna mancante si rifiutano', function () {
  const esito = problems({
    matrix: function () { return matrix([row('/api/state', ['401', 'ok', '200', '200', '200', '200', '403', '403', 'esito', '—'])]); }
  });
  assert.ok(esito.some(function (line) { return line.indexOf('non è un esito') >= 0; }), esito.join(' · '));

  const colonne = problems({
    matrix: function () { return matrix([['/api/state', 'GET', '401', '200', 'esito', '—']]); }
  });
  assert.ok(colonne.some(function (line) { return line.indexOf('colonne') >= 0; }), colonne.join(' · '));
});

test('le attese ancora da scrivere si contano, non si nascondono', function () {
  const result = audit.checkTexts({
    sources: { 'server.js': "if (pathname === '/api/state') {}\nif (pathname === '/api/other') {}" },
    matrix: matrix([row('/api/state'),
      row('/api/other', ['?', '?', '?', '?', '?', '?', '?', '?', 'da scrivere', '—'])])
  });
  assert.equal(result.ok, true);
  assert.equal(result.pending, 1);
  assert.match(audit.report(result), /da scrivere 1/);
});

test('senza il file di matrice il controllo si ferma', function () {
  const missing = audit.checkTexts({ sources: { 'server.js': "pathname === '/api/state'" }, matrix: null });
  assert.ok(missing.problems.some(function (line) { return line.indexOf('manca ') >= 0; }), missing.problems.join(' · '));
});
