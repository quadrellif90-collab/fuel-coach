'use strict';

/* Avviso di check-in mancante: chi non ne fa uno da sette giorni riceve un
   avviso in app (e Web Push se lo ha attivato) che lo invita a compilarlo. Lo
   stesso atleta non lo riceve più di una volta ogni sette giorni e dopo un
   check-in l'attesa riparte da capo; senza il consenso ai dati di salute non
   arriva niente, e il tocco apre il check-in. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const engagement = require('../engagement.js');

function athleteWith(log) {
  return { id: 'a1', name: 'Anna', log: log, foodLog: [], activities: [] };
}

test('chi non ne fa uno da sette giorni riceve l’invito, non prima e non senza consenso', function () {
  assert.equal(engagement.CHECKIN_GAP_DAYS, 7);
  const athlete = athleteWith([
    { id: 'l1', date: '2026-12-01', author: 'atleta', weight: 70 },
    { id: 'l2', date: '2026-12-05', author: 'upload', activity: { id: 'act1' } }
  ]);
  assert.equal(engagement.lastCheckinDay(athlete), '2026-12-01', 'un’attività importata non è un check-in');
  assert.strictEqual(engagement.checkinGap({ athlete: athlete, today: '2026-12-07', consent: true, sent: {} }), null, 'dopo sei giorni non arriva');
  const due = engagement.checkinGap({ athlete: athlete, today: '2026-12-08', consent: true, sent: {} });
  assert.ok(due, 'dopo sette giorni l’invito arriva');
  assert.equal(due.kind, 'checkin-missing');
  assert.equal(due.key, 'gap:2026-12-08');
  assert.equal(due.lastCheckin, '2026-12-01');
  assert.equal(due.days, 7);
  assert.match(due.text, /7 giorni/);
  assert.match(due.text, /check-in/);
  assert.strictEqual(engagement.checkinGap({ athlete: athlete, today: '2026-12-08', consent: false, sent: {} }), null, 'senza consenso ai dati di salute non arriva niente');
  const noCheckin = athleteWith([{ id: 'l1', date: '2026-12-01', author: 'upload', activity: { id: 'act1' } }]);
  assert.equal(engagement.lastCheckinDay(noCheckin), '');
  assert.strictEqual(engagement.checkinGap({ athlete: noCheckin, today: '2026-12-08', consent: true, sent: {} }), null, 'senza un check-in non c’è attesa da misurare');
});

test('lo stesso atleta non lo riceve più di una volta ogni sette giorni, e dopo un check-in riparte', function () {
  const athlete = athleteWith([{ id: 'l1', date: '2026-12-01', author: 'atleta', weight: 70 }]);
  const sent = { 'gap:2026-12-08': true };
  assert.strictEqual(engagement.checkinGap({ athlete: athlete, today: '2026-12-14', consent: true, sent: sent }), null, 'prima di sette giorni dall’invito non si ripete');
  const again = engagement.checkinGap({ athlete: athlete, today: '2026-12-15', consent: true, sent: sent });
  assert.ok(again, 'dopo sette giorni dall’invito può arrivare di nuovo');
  assert.equal(again.key, 'gap:2026-12-15');

  const checked = athleteWith([
    { id: 'l1', date: '2026-12-01', author: 'atleta', weight: 70 },
    { id: 'l2', date: '2026-12-12', author: 'atleta', weight: 69.5 }
  ]);
  assert.strictEqual(engagement.checkinGap({ athlete: checked, today: '2026-12-15', consent: true, sent: sent }), null, 'dopo un check-in l’attesa riparte da capo');
  const restarted = engagement.checkinGap({ athlete: checked, today: '2026-12-19', consent: true, sent: sent });
  assert.ok(restarted, 'sette giorni dopo il check-in l’invito arriva');
  assert.equal(restarted.key, 'gap:2026-12-19');
  assert.equal(restarted.lastCheckin, '2026-12-12');
});

test('il tocco sull’avviso apre il check-in, in app e dal Web Push', function () {
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const assistants = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(channels, /n\.kind === 'checkin-missing'/, 'l’avviso in app non si può toccare');
  assert.match(extras, /id="xCheckinCard"/, 'manca l’ancora del check-in');
  assert.match(assistants, /setThemeTab\(checkin \? 'salute' : \(message \? 'messaggi' : 'diario'\)\)/, 'il tocco in app non apre la scheda del check-in');
  assert.match(assistants, /getElementById\('xCheckinCard'\)/, 'il tocco in app non porta al check-in');
  assert.match(app, /'checkin-missing': 'salute'/, 'il tocco sul Web Push non apre la scheda del check-in');
  assert.match(app, /getElementById\('xCheckinCard'\)/, 'il tocco sul Web Push non porta al check-in');
  assert.match(server, /engagementBook\.checkinGap\(/, 'il lavoro periodico non cerca chi non fa un check-in da sette giorni');
  assert.match(server, /runCheckinGapReminders\(now\)/, 'il giro non chiama l’avviso di check-in mancante');
  assert.match(server, /consent: healthConsentOf\(athlete\)\.granted/, 'l’avviso non guarda il consenso ai dati di salute');
  assert.match(server, /pushNotificationTo\(nudge\.kind, athlete\.id, nudge\.text/, 'l’avviso non arriva nell’app e sul Web Push');
  assert.match(server, /athlete\.reminderSent\[nudge\.key\] = true/, 'l’avviso inviato non si ricorda');
});
