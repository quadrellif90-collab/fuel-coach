'use strict';
/* La coda del coach: una riga per atleta con il motivo più urgente davanti.
   Gli stessi motivi di `attention`, raggruppati: nessuna valutazione nuova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../product.js');

function athlete(extra) {
  return Object.assign({
    id: 'a1', name: 'Anna', log: [], foodLog: [], planRequests: [], notes: [], activities: [], weeklyReviews: [], visits: []
  }, extra || {});
}

test('la coda mette una riga per atleta, ordinata per urgenza', function () {
  const queue = P.attentionQueue([
    athlete({ id: 'a1', name: 'Anna', planRequests: [{ status: 'open' }], log: [{ date: '2026-12-01' }], foodLog: [{ date: '2026-12-01' }] }),
    athlete({ id: 'a2', name: 'Bruno' }),
    athlete({ id: 'a3', name: 'Carla', log: [{ date: '2026-12-01' }], foodLog: [{ date: '2026-12-01' }] })
  ], '2026-12-02');
  assert.deepEqual(queue.rows.map(function (row) { return row.name; }), ['Anna', 'Bruno', 'Carla']);
  assert.equal(queue.rows[0].priority, 1, 'la richiesta aperta viene prima');
  assert.ok(queue.rows[0].reasons.some(function (label) { return /richieste di adattamento/.test(label); }));
  const bruno = queue.rows.filter(function (row) { return row.name === 'Bruno'; })[0];
  assert.ok(bruno.reasons.some(function (label) { return /check-in/.test(label); }), 'a Bruno manca il check-in');
  assert.equal(queue.total, 3);
});

test('i motivi dello stesso atleta stanno nella stessa riga, con i tab da aprire', function () {
  const queue = P.attentionQueue([
    athlete({ id: 'a1', name: 'Anna', planRequests: [{ status: 'open' }], notes: [{ author: 'atleta' }] })
  ], '2026-12-02');
  assert.equal(queue.rows.length, 1);
  assert.equal(queue.rows[0].count >= 2, true, 'due motivi almeno');
  assert.ok(queue.rows[0].tabs.length >= 1);
});

test('il limite taglia l’elenco ma non il totale, e un archivio vuoto non è un errore', function () {
  const many = [];
  for (let i = 0; i < 10; i += 1) many.push(athlete({ id: 'a' + i, name: 'Atleta ' + i }));
  const cut = P.attentionQueue(many, '2026-12-02', { limit: 3 });
  assert.equal(cut.rows.length, 3);
  assert.equal(cut.total, 10);
  assert.equal(cut.athletes, 10);
  const empty = P.attentionQueue([], '2026-12-02');
  assert.deepEqual(empty.rows, []);
  assert.equal(empty.total, 0);
});
