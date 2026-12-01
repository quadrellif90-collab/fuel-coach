'use strict';
/* Una cancellazione non deve poter essere annullata da un ripristino: la pietra
   tombale è l'unica cosa che lo impedisce, quindi si prova da sola. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const privacy = require('../privacy.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function archive() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', log: [{ date: '2026-11-01', weight: 60 }], notes: [], foodLog: [] },
      { id: 'a2', name: 'Bruno', log: [], notes: [], foodLog: [] }
    ],
    auth: { a1: { user: 'anna', password: {} }, a2: { user: 'bruno', password: {} } },
    calendar: { events: [{ id: 'e1', title: 'Lungo', athleteIds: ['a1', 'a2'] }, { id: 'e2', title: 'Gara', athleteIds: ['a2'] }] },
    notifications: [{ id: 'n1', to: 'a1' }, { id: 'n2', to: 'a2' }],
    groups: [{ id: 'g1', ids: ['a1', 'a2'] }],
    consents: [{ id: 'c1', subject: 'a1', kind: 'health-data' }]
  };
}

test('la pietra tombale si registra una volta e non contiene dati sanitari', function () {
  const state = archive();
  const row = privacy.recordTombstone(state, 'a1', { at: 1000, by: 'atleta' });
  assert.deepEqual(row, { athleteId: 'a1', at: 1000, by: 'atleta' });
  assert.deepEqual(privacy.tombstoneIds(state), ['a1']);
  assert.doesNotMatch(JSON.stringify(state.tombstones), /peso|weight|kcal|diagnosi/i);
});

test('un ripristino non fa tornare l’atleta cancellato', function () {
  const state = archive();
  privacy.recordTombstone(state, 'a1');
  const result = privacy.applyTombstones(state, { by: 'ripristino' });
  assert.equal(result.removed, 1);
  assert.deepEqual(state.athletes.map((a) => a.id), ['a2']);
  /* Riferimenti spariti e ricevuta presente: la cancellazione resta scritta. */
  assert.equal(state.auth.a1, undefined);
  assert.deepEqual(state.notifications.map((n) => n.to), ['a2']);
  assert.deepEqual(state.groups[0].ids, ['a2']);
  assert.deepEqual(state.calendar.events.map((e) => ({ id: e.id, ids: e.athleteIds })), [{ id: 'e1', ids: ['a2'] }, { id: 'e2', ids: ['a2'] }]);
  assert.ok(state.deletions.length >= 1, 'la ricevuta deve restare');
});

test('senza pietre tombali il ripristino non tocca nulla', function () {
  const state = archive();
  const result = privacy.applyTombstones(state, {});
  assert.equal(result.removed, 0);
  assert.equal(state.athletes.length, 2);
});

test('una pietra tombale per un atleta che nella copia non c’è non fa danni', function () {
  const state = archive();
  privacy.recordTombstone(state, 'sconosciuto');
  const result = privacy.applyTombstones(state, {});
  assert.equal(result.removed, 0);
  assert.equal(state.athletes.length, 2);
});

test('la cancellazione registra la pietra tombale e il ripristino la rispetta', function () {
  const erasure = read('routes/connections.js');
  assert.match(erasure, /recordTombstone\(state, target\.id/, 'la cancellazione deve lasciare la pietra tombale');
  const server = read('server.js');
  const restore = server.slice(server.indexOf("pathname === '/api/admin/restore'"), server.indexOf("pathname === '/api/admin/export'"));
  assert.match(restore, /applyTombstones\(restored/, 'il ripristino deve rispettare le pietre tombali');
  assert.match(restore, /tombstoned:/, 'la risposta deve dire quanti atleti sono rimasti cancellati');
});


test('il consenso ai dati di salute ha una sola rotta e un solo posto nel client', function () {
  /* Due rotte per lo stesso consenso scrivono lo stesso storico e possono
     contraddirsi: la seconda non deve tornare. */
  const server = read('server.js');
  assert.doesNotMatch(server, /pathname === '\/api\/me\/consent'/, 'la rotta doppia del consenso è tornata');
  assert.match(server, /pathname === '\/api\/me\/health-consent' && req\.method === 'POST'/);
  /* Il vecchio nome del campo resta accettato per compatibilità. */
  assert.match(server, /body\.accept === 'boolean' \? body\.accept : body\.granted/,
    'il client vecchio manda `granted`: va accettato');
  const governance = read('extras-governance.js');
  assert.match(governance, /api\('POST', '\/api\/me\/health-consent', \{ accept:/,
    'il client deve usare l’unica rotta');
  assert.doesNotMatch(governance, /\/api\/me\/consent/, 'nessun client deve chiamare la rotta rimossa');
});
