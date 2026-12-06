'use strict';
/* Il controllo di una copia: cosa porterebbe, senza ripristinarla. */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../restore-check.js');

function snapshot(extra) {
  return Object.assign({
    schemaVersion: 1,
    athletes: [{ id: 'a1', name: 'Anna' }],
    foods: [{ id: 'f1', name: 'Pasta', kcal: 350 }],
    schemes: [{ id: 's1', name: 'Giorno normale' }],
    auth: { a1: { user: 'anna', pass: { salt: 's', hash: 'h' } } }
  }, extra || {});
}

test('una copia valida dice cosa porterebbe e lo schema di arrivo', function () {
  const out = R.check(snapshot());
  assert.equal(out.ok, true);
  assert.equal(out.athletes, 1);
  assert.equal(out.foods, 1);
  assert.equal(out.schemes, 1);
  assert.equal(out.credentials, 1);
  assert.equal(out.fromVersion, 1);
  assert.equal(out.schemaVersion, require('../migrations.js').CURRENT_SCHEMA_VERSION);
});

test('una copia più nuova del codice non si tocca: dice di aggiornare il servizio', function () {
  const out = R.check(snapshot({ schemaVersion: 99 }));
  assert.match(out.error, /più nuova del server/);
  assert.equal(out.code, 'archive-too-new');
});

test('una copia rotta lo dice invece di dare un ripristino vuoto', function () {
  assert.match(R.check(null).error, /non è un oggetto/);
  assert.match(R.check({ schemaVersion: 1 }).error, /formato archivio/);
});

test('una password in chiaro nella copia si segnala e non si usa', function () {
  const out = R.check(snapshot({ auth: { a1: { user: 'anna', pass: 'chiara' } } }));
  assert.equal(out.ok, true);
  assert.equal(out.notes.length > 0, true, 'la password in chiaro va segnalata');
  assert.match(out.notes.join(' '), /password in chiaro/);
  assert.equal(out.credentials, 1);
});
