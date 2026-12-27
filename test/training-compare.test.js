'use strict';

/* Confronto fra pianificato e svolto: nel calendario dello staff e nel
   riepilogo settimanale si mettono a confronto le sedute di allenamento e il
   carico stimato pianificati con quelli segnati come fatti, saltati e ancora
   da segnare, evidenziando gli scostamenti senza cambiare il piano. L'atleta
   vede lo stesso confronto in sola lettura nella scheda Settimana. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../calendar.js');
const comms = require('../comms.js');

const root = path.join(__dirname, '..');

function event(extra) {
  return Object.assign({
    id: 'ev_x', title: 'Seduta', type: 'allenamento',
    startDate: '2026-12-21', endDate: '2026-12-21', time: '09:00',
    minutes: 60, load: 'moderato', athleteIds: ['a1'],
    doneDates: [], skippedDates: [],
    recurrence: { freq: 'nessuna', days: [], dayOfMonth: 21, until: '' }
  }, extra || {});
}

function weekEvents() {
  return [
    event({ id: 'ev_done', startDate: '2026-12-21', endDate: '2026-12-21', minutes: 90, load: 'moderato', doneDates: ['2026-12-21'] }),
    event({ id: 'ev_skip', startDate: '2026-12-22', endDate: '2026-12-22', minutes: 60, load: 'intenso', skippedDates: ['2026-12-22'] }),
    event({ id: 'ev_miss', title: 'Soglia', startDate: '2026-12-23', endDate: '2026-12-23', minutes: 120, load: 'leggero' }),
    event({ id: 'ev_next', title: 'Lungo', startDate: '2026-12-26', endDate: '2026-12-26', minutes: 180, load: 'molto' }),
    event({ id: 'ev_race', type: 'gara', startDate: '2026-12-22', endDate: '2026-12-22', minutes: 180, load: 'gara' }),
    event({ id: 'ev_other', athleteIds: ['a2'], startDate: '2026-12-22', endDate: '2026-12-22', minutes: 100, load: 'moderato' })
  ];
}

test('confronto pianificato e svolto: sedute e carico per gruppo, scostamento rispetto alle attese', function () {
  const events = weekEvents();
  const before = JSON.stringify(events);
  const cmp = calendar.trainingComparison(events, '2026-12-21', '2026-12-27', { athleteId: 'a1', today: '2026-12-24' });
  assert.equal(JSON.stringify(events), before, 'il confronto non modifica gli eventi');
  assert.deepEqual(cmp.planned, { sessions: 4, load: 396, minutes: 450 });
  assert.deepEqual(cmp.due, { sessions: 3, load: 207, minutes: 270 });
  assert.deepEqual(cmp.done, { sessions: 1, load: 72, minutes: 90 });
  assert.deepEqual(cmp.skipped, { sessions: 1, load: 57, minutes: 60 });
  assert.deepEqual(cmp.missed, { sessions: 1, load: 78, minutes: 120 });
  assert.deepEqual(cmp.upcoming, { sessions: 1, load: 189, minutes: 180 });
  assert.deepEqual(cmp.deviation, { sessions: -2, load: -135, pct: 33 });
  assert.equal(cmp.missedSessions[0].date, '2026-12-23');
  assert.equal(cmp.missedSessions[0].title, 'Soglia');
  assert.equal(cmp.skippedSessions[0].date, '2026-12-22');
  assert.equal(cmp.missedSessions.length, 1, 'le sedute di altri atleti e le gare restano fuori');

  const all = calendar.trainingComparison(events, '2026-12-21', '2026-12-27', { today: '2026-12-24' });
  assert.equal(all.planned.sessions, 5, 'senza atleta entrano anche le sedute degli altri');
  assert.equal(all.planned.load, 396 + 80);

  const empty = calendar.trainingComparison([], '2026-12-21', '2026-12-27', { today: '2026-12-24' });
  assert.equal(empty.planned.sessions, 0);
  assert.equal(empty.done.sessions, 0);
  assert.equal(empty.deviation.pct, null);
  const future = calendar.trainingComparison([event({ startDate: '2026-12-26', endDate: '2026-12-26' })], '2026-12-21', '2026-12-27', { athleteId: 'a1', today: '2026-12-22' });
  assert.equal(future.due.sessions, 0, 'nessuna seduta attesa finora');
  assert.equal(future.upcoming.sessions, 1);
  assert.equal(calendar.trainingComparison(weekEvents(), '2026-12-27', '2026-12-21', {}), null);
});

test('il confronto si legge: numeri, scostamento in evidenza, sedute da segnare e nessun comando', function () {
  const cmp = calendar.trainingComparison(weekEvents(), '2026-12-21', '2026-12-27', { athleteId: 'a1', today: '2026-12-24' });
  const html = calendar.comparisonHtml(cmp);
  assert.match(html, /<span>Pianificate<\/span><b>4 sedute<\/b><em>carico 396<\/em>/);
  assert.match(html, /<span>Svolte<\/span><b>1 seduta<\/b><em>carico 72<\/em>/);
  assert.match(html, /<span>Saltate<\/span><b>1 seduta<\/b><em>carico 57<\/em>/);
  assert.match(html, /<span>Da segnare<\/span><b>1 seduta<\/b><em>carico 78<\/em>/);
  assert.match(html, /class="notice notice-bad">Scostamento: 1 su 3 sedute svolte finora \(33%\), carico 72 su 207 \(-135\) · saltate 1 · da segnare 1\./);
  assert.match(html, /Da segnare: 2026-12-23 Soglia/);
  assert.match(html, /Saltate: 2026-12-22 Seduta/);
  assert.match(html, /In programma dopo oggi: 1 seduta, carico 189\./);
  assert.doesNotMatch(html, /<button|<input|<select|<form|data-act/, 'solo lettura');

  const aligned = calendar.trainingComparison([
    event({ id: 'ok', doneDates: ['2026-12-21'] })
  ], '2026-12-21', '2026-12-27', { athleteId: 'a1', today: '2026-12-24' });
  const okHtml = calendar.comparisonHtml(aligned);
  assert.match(okHtml, /class="notice notice-ok">In linea: 1 su 1 sedute svolte, carico 48 su 48\./);
  assert.doesNotMatch(okHtml, /Scostamento/);

  const none = calendar.comparisonHtml(calendar.trainingComparison([], '2026-12-21', '2026-12-27', { today: '2026-12-24' }));
  assert.match(none, /Nessuna seduta di allenamento in programma nel periodo\./);
  assert.doesNotMatch(none, /Scostamento/);
  const later = calendar.comparisonHtml(calendar.trainingComparison([
    event({ startDate: '2026-12-26', endDate: '2026-12-26' })
  ], '2026-12-21', '2026-12-27', { athleteId: 'a1', today: '2026-12-22' }));
  assert.match(later, /Nessuna seduta attesa finora: 1 seduta in programma, carico 48\./);
});

test('il riepilogo settimanale confronta pianificato e svolto della settimana passata', function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-01' }], log: [{ date: '2026-12-01', adherence: 'high' }], planRequests: [] }],
    calendar: {
      events: [
        event({ id: 'd', startDate: '2026-11-26', endDate: '2026-11-26', minutes: 90, load: 'moderato', doneDates: ['2026-11-26'] }),
        event({ id: 's', startDate: '2026-11-28', endDate: '2026-11-28', minutes: 60, load: 'intenso', skippedDates: ['2026-11-28'] }),
        event({ id: 'm', startDate: '2026-11-30', endDate: '2026-11-30', minutes: 120, load: 'leggero' }),
        event({ id: 'next', startDate: '2026-12-03', endDate: '2026-12-03', minutes: 180, load: 'molto' })
      ]
    }
  };
  const digest = comms.weeklyDigest(state, { today: '2026-12-02' });
  assert.equal(digest.from, '2026-11-25');
  assert.equal(digest.to, '2026-12-01');
  assert.ok(digest.training, 'il confronto è nel riepilogo');
  assert.equal(digest.training.planned.sessions, 3, 'la seduta fuori settimana resta fuori');
  assert.equal(digest.training.done.sessions, 1);
  assert.equal(digest.training.skipped.sessions, 1);
  assert.equal(digest.training.missed.sessions, 1);
  assert.match(digest.text, /Pianificato e svolto: 3 sedute pianificate \(carico 207\) · 1 svolte \(carico 72\) · 1 saltate \(carico 57\) · 1 da segnare/);
  assert.match(digest.text, /Scostamento: 1 su 3 sedute svolte \(33%\), carico 72 su 207 \(-135\) · saltate 1 · da segnare 1\./);
  assert.equal(digest.ok, true, 'lo scostamento si evidenzia senza cambiare l’esito della settimana');

  const aligned = comms.weeklyDigest({
    athletes: [{ id: 'a1', name: 'Anna', foodLog: [{ date: '2026-12-01' }], log: [{ date: '2026-12-01', adherence: 'high' }], planRequests: [] }],
    calendar: { events: [event({ id: 'ok', startDate: '2026-11-26', endDate: '2026-11-26', doneDates: ['2026-11-26'] })] }
  }, { today: '2026-12-02' });
  assert.match(aligned.text, /Scostamento: in linea, 1 su 1 sedute svolte, carico 48 su 48\./);

  const none = comms.weeklyDigest({ athletes: [], calendar: { events: [] } }, { today: '2026-12-02' });
  assert.doesNotMatch(none.text, /Pianificato e svolto/);
  assert.equal(none.training.planned.sessions, 0);
});

test('interfaccia: confronto nel calendario dello staff e nella scheda Settimana dell’atleta', function () {
  const cal = fs.readFileSync(path.join(root, 'extras-calendar.js'), 'utf8');
  assert.match(cal, /function balanceCard\(\)/, 'manca il riquadro del confronto nel calendario');
  assert.match(cal, /function compareRange\(\)/, 'manca il periodo del confronto');
  assert.match(cal, /C\.trainingComparison\(events\(\), bounds\.from, bounds\.to, \{ athleteId: view\.athleteId, today: X\.today\(\) \}\)/);
  assert.match(cal, /C\.comparisonHtml\(cmp\)/);
  assert.match(cal, /Pianificato e svolto/);
  assert.match(cal, /Il confronto non cambia il piano/);
  assert.match(cal, /listView\(\)\) \+ balanceCard\(\) \+ specialCard\(\)/, 'il calendario non mostra il confronto');
  const extras = fs.readFileSync(path.join(root, 'extras.js'), 'utf8');
  assert.match(extras, /calendarBook\.trainingComparison\(calendarEvents, monday, sunday, \{ athleteId: a\.id, today: today \}\)/);
  assert.match(extras, /calendarBook\.comparisonHtml\(comparison\)/);
  assert.match(extras, /week-plan-compare/);
  assert.match(extras, /Pianificato e svolto/);
  const tabAt = extras.indexOf('  function tabSettimana(a) {');
  const tabTo = extras.indexOf('  /* ---- viste del coach');
  const tabSettimana = extras.slice(tabAt, tabTo);
  assert.match(tabSettimana, /calendarBook\.trainingComparison/);
  assert.doesNotMatch(tabSettimana, /\bstate\(\)/, 'la scheda legge solo l’atleta collegato');
  const planAt = tabSettimana.indexOf('var planCard');
  const planTo = tabSettimana.indexOf('return summary + planCard');
  assert.ok(planAt > 0 && planTo > planAt, 'manca il riquadro del confronto nella scheda Settimana');
  const planCard = tabSettimana.slice(planAt, planTo);
  assert.doesNotMatch(planCard, /data-act=|<button|<input|<select|<form/, 'il confronto dell’atleta è in sola lettura');
});
