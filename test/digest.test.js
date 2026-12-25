'use strict';
/* Riepilogo settimanale del coach: la settimana appena conclusa con atleti
   senza check-in da sette giorni, aderenza media al piano, richieste del piano
   ancora aperte e visite in scadenza; senza niente da segnalare dice che la
   settimana è in ordine. Parte il lunedì, una volta al giorno, con la notifica
   in app (e Web Push) e il tocco apre il banco di lavoro del coach. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const comms = require('../comms.js');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function archive() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-01' }], log: [], planRequests: [] },
      { id: 'a2', name: 'Bruno', foodLog: [], log: [{ date: '2026-11-30' }], planRequests: [] },
      { id: 'a3', name: 'Carla', foodLog: [], log: [], planRequests: [{ status: 'open' }] }
    ]
  };
}

test('il riepilogo guarda la settimana appena conclusa e divide chi non ha dato niente, chi solo il check-in e chi aspetta', function () {
  const digest = comms.weeklyDigest(archive(), { today: '2026-12-02' });
  assert.equal(digest.from, '2026-11-25');
  assert.equal(digest.to, '2026-12-01');
  assert.equal(digest.total, 3);
  assert.deepEqual(digest.missing, ['Carla']);
  assert.deepEqual(digest.quiet, ['Bruno']);
  assert.deepEqual(digest.openRequests, ['Carla']);
  assert.deepEqual(digest.noCheckins, ['Anna', 'Carla'], 'senza check-in da sette giorni');
  assert.match(digest.text, /Nessun dato negli ultimi sette giorni: Carla/);
  assert.match(digest.text, /Solo check-in, nessun pasto: Bruno/);
  assert.match(digest.text, /Atleti senza check-in da sette giorni: Anna, Carla/);
});

test('un dato vecchio non conta: la finestra è di sette giorni', function () {
  const state = archive();
  state.athletes[1].log = [{ date: '2026-11-01' }];
  const digest = comms.weeklyDigest(state, { today: '2026-12-02' });
  assert.deepEqual(digest.quiet, [], 'il check-in vecchio non vale');
  assert.deepEqual(digest.missing, ['Bruno', 'Carla']);
  assert.deepEqual(digest.noCheckins, ['Anna', 'Bruno', 'Carla'], 'il check-in vecchio non conta come fatto');
});

test('aderenza media, richieste aperte e visite in scadenza entrano nel riepilogo', function () {
  const state = {
    athletes: [
      { id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-02' }],
        log: [{ date: '2026-11-30', adherence: 'high' }, { date: '2026-12-02', adherence: 'medium' }],
        planRequests: [],
        visits: [
          { type: 'Controllo', nextDue: '2026-12-10' },
          { type: 'Passata', nextDue: '2026-11-01' },
          { type: 'Lontana', nextDue: '2027-02-01' }
        ] },
      { id: 'a2', name: 'Bruno', foodLog: [{ date: '2026-12-01' }],
        log: [{ date: '2026-11-29', adherence: 'low' }],
        planRequests: [{ status: 'open' }],
        visits: [{ type: 'Visita', nextDue: '2026-12-07' }] }
    ]
  };
  const digest = comms.weeklyDigest(state, { today: '2026-12-07' });
  assert.equal(digest.from, '2026-11-30');
  assert.equal(digest.to, '2026-12-06');
  assert.equal(digest.adherence.count, 2, 'solo i check-in della settimana con aderenza');
  assert.equal(digest.adherence.high, 1);
  assert.equal(digest.adherence.medium, 1);
  assert.equal(digest.adherence.low, 0);
  assert.equal(digest.adherenceAverage, 83, 'alta 3, media 2 su due check-in: 83%');
  assert.deepEqual(digest.noCheckins, ['Bruno'], 'Bruno ha un check-in solo prima della settimana');
  assert.deepEqual(digest.openRequests, ['Bruno']);
  assert.equal(digest.visitsDue.length, 2, 'passata e lontana restano fuori');
  assert.equal(digest.visitsDue[0].athlete, 'Bruno');
  assert.equal(digest.visitsDue[0].days, 0);
  assert.equal(digest.visitsDue[1].athlete, 'Anna');
  assert.equal(digest.visitsDue[1].days, 3);
  assert.equal(digest.ok, false);
  assert.match(digest.text, /Aderenza media al piano: 83% \(alta 1, media 1, bassa 0\)/);
  assert.match(digest.text, /Richieste del piano ancora aperte: Bruno/);
  assert.match(digest.text, /Visite in scadenza nei prossimi 30 giorni: Bruno · Visita · 2026-12-07 \(oggi\); Anna · Controllo · 2026-12-10 \(tra 3 giorni\)/);
  assert.doesNotMatch(digest.text, /La settimana è in ordine/);
});

test('senza dati da segnalare il riepilogo dice che la settimana è in ordine', function () {
  const state = {
    athletes: [
      { id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-02' }],
        log: [{ date: '2026-12-02', adherence: 'high' }], planRequests: [], visits: [] }
    ]
  };
  const digest = comms.weeklyDigest(state, { today: '2026-12-07' });
  assert.equal(digest.ok, true);
  assert.deepEqual(digest.noCheckins, []);
  assert.deepEqual(digest.openRequests, []);
  assert.deepEqual(digest.visitsDue, []);
  assert.equal(digest.adherenceAverage, 100);
  assert.match(digest.text, /La settimana è in ordine: nessun atleta senza check-in, nessuna richiesta aperta, nessuna visita in scadenza\./);
});

test('un archivio vuoto produce un riepilogo che lo dice, non un errore', function () {
  const digest = comms.weeklyDigest({}, { today: '2026-12-02' });
  assert.equal(digest.total, 0);
  assert.deepEqual(digest.missing, []);
  assert.equal(digest.adherenceAverage, null);
  assert.equal(digest.ok, true);
  assert.match(digest.text, /nessuno/);
  assert.match(digest.text, /La settimana è in ordine/);
});

test('il riepilogo settimanale parte una volta a settimana, lascia la notifica in app e il Web Push, e il tocco apre il banco di lavoro', function () {
  const start = server.indexOf('const WEEKLY_DIGEST_WEEKDAY');
  const end = server.indexOf('/* ---------------- allarme sugli errori JavaScript', start);
  const block = server.slice(start, end > start ? end : start + 4000);
  assert.ok(block.length > 200, 'blocco del riepilogo settimanale non trovato');
  assert.match(block, /WEEKLY_DIGEST_WEEKDAY = 1/, 'deve girare un giorno solo (lunedì)');
  assert.match(block, /function runCoachWeekly\(now\)/, 'manca la funzione del riepilogo');
  assert.match(block, /profile\.weeklyDigest\.lastDate === date/, 'una volta al giorno, non a ogni minuto');
  assert.match(block, /commsBook\.weeklyDigest\(state, \{ today: date \}\)/, 'il testo è quello già calcolato dai dati');
  assert.match(block, /pushNotificationTo\('digest-weekly', 'coach', text, \{/, 'la notifica in app va al coach');
  assert.match(block, /channels\.deliver\(coachContact\(\)/, 'i canali esterni arrivano solo se accesi');
  assert.match(server, /const weekly = runCoachWeekly\(now\);/, 'il lavoro periodico deve chiamarlo');
  assert.match(server, /digest: digest, weekly: weekly/, 'il giro deve dire l’esito');
  /* La notifica in app manda anche il Web Push, se il coach lo ha attivato. */
  const pushFn = server.slice(server.indexOf('function pushNotificationTo('), server.indexOf('/* Avviso al coach quando l’ultimo atleta'));
  assert.match(pushFn, /void sendPushForNotification\(item\);/, 'la notifica in app deve mandare il Web Push');
  /* Il tocco sul Web Push (?push=digest-weekly) apre il banco di lavoro. */
  const pushTarget = app.slice(app.indexOf('  function applyPushTarget()'), app.indexOf('  /* La rete manca o il servizio non risponde'));
  assert.match(pushTarget, /kind === 'digest-weekly'[\s\S]*?UI\.view = 'atleti'/, 'il tocco non apre il banco di lavoro del coach');
});
