'use strict';
/* Riepilogo settimanale del coach: chi non ha dato niente, chi solo il
   check-in, chi aspetta una risposta. Sono nomi e conteggi, non una pagella. */

const test = require('node:test');
const assert = require('node:assert/strict');
const comms = require('../comms.js');

function archive() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-01' }], log: [], planRequests: [] },
      { id: 'a2', name: 'Bruno', foodLog: [], log: [{ date: '2026-11-30' }], planRequests: [] },
      { id: 'a3', name: 'Carla', foodLog: [], log: [], planRequests: [{ status: 'open' }] }
    ]
  };
}

test('il riepilogo divide chi non ha dato niente, chi solo il check-in e chi aspetta', function () {
  const digest = comms.weeklyDigest(archive(), { today: '2026-12-02' });
  assert.equal(digest.from, '2026-11-26');
  assert.equal(digest.to, '2026-12-02');
  assert.equal(digest.total, 3);
  assert.deepEqual(digest.missing, ['Carla']);
  assert.deepEqual(digest.quiet, ['Bruno']);
  assert.deepEqual(digest.openRequests, ['Carla']);
  assert.match(digest.text, /Nessun dato negli ultimi sette giorni: Carla/);
  assert.match(digest.text, /Solo check-in, nessun pasto: Bruno/);
});

test('un dato vecchio non conta: la finestra è di sette giorni', function () {
  const state = archive();
  state.athletes[1].log = [{ date: '2026-11-01' }];
  const digest = comms.weeklyDigest(state, { today: '2026-12-02' });
  assert.deepEqual(digest.quiet, [], 'il check-in vecchio non vale');
  assert.deepEqual(digest.missing, ['Bruno', 'Carla']);
});

test('un archivio vuoto produce un riepilogo che lo dice, non un errore', function () {
  const digest = comms.weeklyDigest({}, { today: '2026-12-02' });
  assert.equal(digest.total, 0);
  assert.deepEqual(digest.missing, []);
  assert.match(digest.text, /nessuno/);
});
