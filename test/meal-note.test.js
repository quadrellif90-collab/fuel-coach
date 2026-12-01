'use strict';
/* Commento del coach su un singolo pasto: resta attaccato a quella voce, non
   al giorno intero, e non modifica l'elenco originale. */

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../diary.js');

function entries() {
  return [
    { id: 'f1', date: '2026-12-01', meal: 'Pranzo', grams: 100, kcal: 350 },
    { id: 'f2', date: '2026-12-01', meal: 'Cena', grams: 80, kcal: 200 }
  ];
}

test('il commento si attacca solo al pasto scelto', function () {
  const out = D.attachCoachNote(entries(), { id: 'f1', note: '  buona scelta  ', by: 'st_c', at: 5 });
  assert.equal(out.entries[0].coachNote.text, 'buona scelta');
  assert.equal(out.entries[0].coachNote.by, 'st_c');
  assert.equal(out.entries[1].coachNote, undefined, 'la cena resta senza commento');
});

test('l’elenco originale non viene modificato', function () {
  const original = entries();
  D.attachCoachNote(original, { id: 'f1', note: 'nota', by: 'st_c', at: 5 });
  assert.equal(original[0].coachNote, undefined);
});

test('una nota vuota toglie il commento e lascia il pasto', function () {
  const withNote = D.attachCoachNote(entries(), { id: 'f1', note: 'nota', by: 'st_c', at: 5 }).entries;
  const cleared = D.attachCoachNote(withNote, { id: 'f1', note: '   ', by: 'st_c', at: 6 });
  assert.equal(cleared.entries.length, 2, 'il pasto resta');
  assert.equal(cleared.entries[0].coachNote, undefined);
});

test('un pasto che non c’è non si commenta', function () {
  assert.ok(D.attachCoachNote(entries(), { id: 'f_sparito', note: 'nota' }).error);
  assert.ok(D.attachCoachNote(null, { id: 'f1', note: 'nota' }).error);
});
