'use strict';
/* Coda unica con presa in carico: richieste e messaggi non letti in un elenco
   solo, e una richiesta presa da uno non si prende da un altro. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching.js');

function athlete() {
  return {
    id: 'a1',
    name: 'Anna',
    planRequests: [
      { id: 'r1', date: '2026-12-01', reason: 'lavoro', status: 'open', createdAt: 10 },
      { id: 'r2', date: '2026-12-03', reason: 'viaggio', status: 'taken', takenBy: 'st_c', takenAt: 20, createdAt: 12 },
      { id: 'r3', date: '2026-11-20', reason: 'altro', status: 'resolved', createdAt: 5 }
    ],
    notes: [
      { id: 'n1', author: 'atleta', date: '2026-12-02', at: 15, text: 'ciao' },
      { id: 'n2', author: 'atleta', date: '2026-12-02', at: 16, text: 'letto', readAt: 30 },
      { id: 'n3', author: 'coach', at: 40, text: 'mio' }
    ]
  };
}

test('la coda unisce richieste aperte e messaggi non letti, in ordine di arrivo', function () {
  const queue = C.inboxQueue(athlete());
  assert.deepEqual(queue.rows.map(function (row) { return row.id; }), ['r1', 'r2', 'n1']);
  assert.equal(queue.total, 3, 'le richieste chiuse restano fuori');
  assert.equal(queue.open, 2, 'richiesta aperta e messaggio non letto');
  assert.equal(queue.taken, 1);
  assert.equal(queue.rows[1].status, 'presa in carico');
  assert.equal(queue.rows[1].takenBy, 'st_c');
});

test('le richieste chiuse si possono chiedere, e un limite taglia l’elenco non il totale', function () {
  const wide = C.inboxQueue(athlete(), { includeClosed: true });
  assert.equal(wide.total, 4, 'anche la richiesta gestita compare');
  const cut = C.inboxQueue(athlete(), { limit: 2 });
  assert.equal(cut.rows.length, 2);
  assert.equal(cut.total, 3);
});

test('prendere in carico una richiesta aperta la segna con chi l’ha presa', function () {
  const taken = C.takeRequest(athlete(), 'r1', { by: 'st_c', at: 99 });
  assert.ok(taken.requests, taken.error || '');
  const row = taken.requests.filter(function (r) { return r.id === 'r1'; })[0];
  /* Presa in carico non vuol dire gestita: la richiesta resta aperta e aspetta
     ancora una risposta, e chi l'ha presa si legge da `takenBy`. */
  assert.equal(row.status, 'open');
  assert.equal(row.takenBy, 'st_c');
  assert.equal(row.takenAt, 99);
  assert.equal(row.reason, 'lavoro', 'il resto della richiesta resta');
});

test('una richiesta già presa o già gestita non si prende di nuovo', function () {
  assert.ok(C.takeRequest(athlete(), 'r2', { by: 'st_x' }).error, 'già in carico');
  assert.ok(C.takeRequest(athlete(), 'r3', { by: 'st_x' }).error, 'già gestita');
  assert.ok(C.takeRequest(athlete(), 'r_sparita', { by: 'st_x' }).error);
  assert.equal(C.takeRequest(athlete(), 'r1', { by: 'st_c' }).requests[1].takenBy, 'st_c', 'le altre restano come sono');
});

test('una richiesta presa in carico resta nei conteggi di chi deve rispondere', function () {
  const before = athlete();
  const taken = C.takeRequest(before, 'r1', { by: 'st_c', at: 99 });
  const after = { id: before.id, name: before.name, planRequests: taken.requests, notes: before.notes };
  assert.equal(after.planRequests[0].status, 'open', 'aspetta ancora una risposta');
  assert.ok(C.takeRequest(after, 'r1', { by: 'st_d' }).error, 'già in carico a st_c');
  const queue = C.inboxQueue(after);
  const row = queue.rows.filter(function (r) { return r.id === 'r1'; })[0];
  assert.equal(row.status, 'presa in carico');
  assert.equal(row.takenBy, 'st_c');
  assert.equal(queue.total, 3, 'resta nella coda: il lavoro non è finito');
  const P = require('../product.js');
  assert.equal(P.summary(after, '2026-12-05').openRequests, 1, 'la richiesta non sparisce dalle richieste aperte');
});
