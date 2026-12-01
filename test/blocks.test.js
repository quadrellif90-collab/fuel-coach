'use strict';
/* Blocchi di periodizzazione: si legge il blocco prima di applicarlo, con il
   ruolo di ogni settimana. Un lunedì che non esiste non produce niente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../calendar.js');

test('un blocco 3:1 ha lo scarico ogni terza settimana', function () {
  /* Il 30 novembre 2026 è un lunedì. */
  const block = C.periodizationBlocks('2026-11-30', { weeks: 6, loadWeeks: 3 });
  assert.equal(block.error, undefined);
  assert.deepEqual(block.rows.map(function (row) { return row.role; }), ['carico', 'carico', 'scarico', 'carico', 'carico', 'scarico']);
  assert.equal(block.rows[0].startDate, '2026-11-30');
  assert.equal(block.rows[1].startDate, '2026-12-07', 'una settimana dopo');
});

test('la settimana di gara chiude il blocco invece di uno scarico', function () {
  const block = C.periodizationBlocks('2026-11-30', { weeks: 4, loadWeeks: 3, raceWeek: true });
  assert.equal(block.rows[3].role, 'gara');
});

test('un blocco assurdo non esiste, e la data va scritta per intero', function () {
  assert.ok(C.periodizationBlocks('lunedì', { weeks: 4 }).error);
  assert.ok(C.periodizationBlocks('2026-11-30', { weeks: 0 }).error);
  assert.ok(C.periodizationBlocks('2026-11-30', { weeks: 60 }).error);
  assert.ok(C.periodizationBlocks('2026-11-30', { weeks: 4, loadWeeks: 5 }).error, 'più carico che settimane');
});
