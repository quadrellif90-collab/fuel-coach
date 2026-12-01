'use strict';
/* Libreria di sedute: una seduta si salva una volta e si ricopia su un altro
   atleta con un identificativo nuovo. La copia è una seduta a sé. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calendar.js');

const seduta = { title: 'Rulli Z2', type: 'allenamento', sport: 'ciclismo', minutes: 90, load: 'moderato', note: 'cadenza bassa' };

test('una seduta si salva in libreria una volta sola', function () {
  const first = C.sessionLibrary([], 'salva', { id: 'sess_1', event: seduta });
  assert.ok(first.session, first.error || '');
  assert.equal(first.library.length, 1);
  assert.equal(first.session.title, 'Rulli Z2');
  assert.equal(first.session.minutes, 90);
  const again = C.sessionLibrary(first.library, 'salva', { id: 'sess_1', event: Object.assign({}, seduta, { minutes: 60 }) });
  assert.equal(again.library.length, 1, 'lo stesso identificativo sostituisce, non duplica');
  assert.equal(again.session.minutes, 60);
});

test('copiare crea una seduta nuova per un altro atleta, senza toccare l’originale', function () {
  const saved = C.sessionLibrary([], 'salva', { id: 'sess_1', event: seduta });
  const copy = C.sessionLibrary(saved.library, 'copia', { id: 'sess_1', eventId: 'ev_9', startDate: '2026-12-03', athleteIds: ['a2'] });
  assert.ok(copy.event, copy.error || '');
  assert.equal(copy.event.id, 'ev_9', 'la copia ha il suo identificativo');
  assert.equal(copy.event.startDate, '2026-12-03');
  assert.deepEqual(copy.event.athleteIds, ['a2']);
  assert.equal(copy.event.fromLibrary, 'sess_1', 'si sa da dove arriva');
  assert.equal(saved.library[0].minutes, 90, 'la libreria non cambia');
});

test('copiare senza data, senza atleta o senza evento non si fa', function () {
  const saved = C.sessionLibrary([], 'salva', { id: 'sess_1', event: seduta });
  assert.ok(C.sessionLibrary(saved.library, 'copia', { id: 'sess_1', eventId: 'ev_1', athleteIds: ['a2'] }).error);
  assert.ok(C.sessionLibrary(saved.library, 'copia', { id: 'sess_1', eventId: 'ev_1', startDate: '2026-12-03' }).error);
  assert.ok(C.sessionLibrary(saved.library, 'copia', { id: 'sess_1', startDate: '2026-12-03', athleteIds: ['a2'] }).error);
  assert.ok(C.sessionLibrary(saved.library, 'copia', { id: 'sess_sparita', eventId: 'ev_1', startDate: '2026-12-03', athleteIds: ['a2'] }).error);
});

test('salvare senza titolo o senza identificativo non si fa, e si elimina per identificativo', function () {
  assert.ok(C.sessionLibrary([], 'salva', { id: 'sess_1', event: { title: '' } }).error);
  assert.ok(C.sessionLibrary([], 'salva', { event: seduta }).error);
  const saved = C.sessionLibrary([], 'salva', { id: 'sess_1', event: seduta });
  const removed = C.sessionLibrary(saved.library, 'elimina', { id: 'sess_1' });
  assert.equal(removed.library.length, 0);
  assert.ok(C.sessionLibrary(saved.library, 'elimina', { id: 'sess_sparita' }).error);
  assert.ok(C.sessionLibrary([], 'inventata', {}).error);
});
