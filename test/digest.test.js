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

test('il riepilogo settimanale parte una volta a settimana, lascia la notifica nell’app e arriva ai canali accesi', function () {
  const fs = require('node:fs');
  const source = fs.readFileSync(__dirname + '/../server.js', 'utf8');
  const start = source.indexOf('const WEEKLY_DIGEST_WEEKDAY');
  const end = source.indexOf('/* ---------------- sincronizzazione periodica', start);
  const block = source.slice(start, end > start ? end : start + 3000);
  assert.ok(block.length > 200, 'blocco del riepilogo settimanale non trovato');
  assert.match(block, /WEEKLY_DIGEST_WEEKDAY = 1/, 'deve girare un giorno solo (lunedì)');
  assert.match(block, /function runCoachWeekly\(now\)/, 'manca la funzione del riepilogo');
  assert.match(block, /profile\.weeklyDigest\.lastDate === date/, 'una volta al giorno, non a ogni minuto');
  assert.match(block, /commsBook\.weeklyDigest\(state, \{ today: date \}\)\.text/, 'il testo è quello già calcolato dai dati (stringa, non oggetto)');
  assert.match(block, /pushNotificationTo\('digest-weekly'/, 'la notifica nell’app resta, senza canali');
  assert.match(block, /channels\.deliver\(coachContact\(\)/, 'i canali esterni arrivano solo se accesi');
  assert.match(source, /const weekly = runCoachWeekly\(now\);/, 'il lavoro periodico deve chiamarlo');
  assert.match(source, /digest: digest, weekly: weekly/, 'il giro deve dire l’esito');
});

