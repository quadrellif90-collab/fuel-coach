'use strict';
/* Gli errori del client si contano per firma: senza il conteggio, dieci
   segnalazioni dello stesso guasto sono dieci righe da leggere nel registro. */
const test = require('node:test');
const assert = require('node:assert/strict');
const errors = require('../client-errors.js');

test('la firma toglie numeri e identificativi, così due atleti contano insieme', function () {
  const a = errors.signature('TypeError: x is undefined at line 412', '/app.js?token=abc');
  const b = errors.signature('TypeError: x is undefined at line 87', '/app.js?token=def');
  assert.equal(a, b, 'stesso guasto, stessa firma');
  assert.equal(a, 'TypeError: x is undefined at line # @ /app.js');
});

test('un errore ripetuto aumenta il conteggio invece di aggiungere righe', function () {
  let list = [];
  list = errors.count(list, { message: 'Boom', url: '/app.js' }, { now: 1000 });
  list = errors.count(list, { message: 'Boom', url: '/app.js' }, { now: 2000 });
  list = errors.count(list, { message: 'Boom', url: '/app.js' }, { now: 3000 });
  assert.equal(list.length, 1);
  assert.equal(list[0].count, 3);
  assert.equal(list[0].firstAt, 1000);
  assert.equal(list[0].lastAt, 3000);
});

test('errori diversi restano firme diverse', function () {
  let list = [];
  list = errors.count(list, { message: 'Boom', url: '/app.js' });
  list = errors.count(list, { message: 'Altro', url: '/app.js' });
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((r) => r.count), [1, 1]);
});

test('l’elenco non cresce senza limite e tiene i più recenti', function () {
  /* Le firme tolgono le cifre: per avere sessanta firme diverse servono
     lettere, non numeri. */
  const words = (i) => String(i).replace(/\d/g, (d) => 'abcdefghij'[Number(d)]);
  let list = [];
  for (let i = 0; i < 60; i += 1) {
    list = errors.count(list, { message: 'Errore ' + words(i), url: '/app.js' }, { now: 1000 + i });
  }
  assert.equal(list.length, errors.KEEP);
  assert.ok(list.length <= errors.CAP);
  /* Il più recente resta in cima e il più vecchio esce. */
  assert.equal(list[0].lastAt, 1059);
  assert.equal(list[list.length - 1].lastAt, 1020);
});

test('il riepilogo dà totale, numero di firme e prime per frequenza', function () {
  let list = [];
  for (let i = 0; i < 4; i += 1) list = errors.count(list, { message: 'Frequente', url: '/a.js' });
  list = errors.count(list, { message: 'Raro', url: '/b.js' });
  const summary = errors.summary(list);
  assert.equal(summary.total, 5);
  assert.equal(summary.signatures, 2);
  assert.equal(summary.top[0].signature, 'Frequente @ /a.js');
  assert.equal(summary.top[0].count, 4);
  assert.equal(summary.top.length, 2);
});

test('un elenco vuoto o rotto non fa esplodere il riepilogo', function () {
  assert.deepEqual(errors.summary(null), { total: 0, signatures: 0, top: [] });
  assert.deepEqual(errors.summary([null, {}]), { total: 0, signatures: 0, top: [] });
});
