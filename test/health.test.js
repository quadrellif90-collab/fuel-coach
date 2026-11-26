'use strict';

const test = require('node:test');
const assert = require('node:assert');
const health = require('../health.js');

test('cleanMetric accetta solo valori plausibili e richiede almeno un dato', function () {
  const empty = health.cleanMetric({ date: '2026-05-10' });
  assert.ok(empty.error);

  const tooHeavy = health.cleanMetric({ date: '2026-05-10', weight: 900 });
  assert.ok(tooHeavy.error, 'un peso impossibile non deve essere accettato');

  const ok = health.cleanMetric({ date: '2026-05-10', weight: 68.44, rhr: 47.6, bpSys: 118, bpDia: 76 });
  assert.strictEqual(ok.metric.date, '2026-05-10');
  assert.strictEqual(ok.metric.weight, 68.4);
  assert.strictEqual(ok.metric.rhr, 48);
  assert.strictEqual(ok.metric.bpSys, 118);
  assert.strictEqual(ok.metric.note, '');
});

test('flag segnala i valori fuori intervallo e quelli da controllare subito', function () {
  assert.strictEqual(health.flag('spo2', 98), 'ok');
  assert.strictEqual(health.flag('spo2', 93), 'low');
  assert.strictEqual(health.flag('spo2', 88), 'critical');
  assert.strictEqual(health.flag('temp', 36.6), 'ok');
  assert.strictEqual(health.flag('temp', 37.9), 'high');
  assert.strictEqual(health.flag('temp', 39), 'critical');
  assert.strictEqual(health.flag('bpSys', 190), 'critical');
  assert.strictEqual(health.flag('bpSys', 150), 'high');
  assert.strictEqual(health.flag('bpDia', 95), 'high');
  assert.strictEqual(health.flag('rhr', 120), 'critical');
  assert.strictEqual(health.flag('rhr', 85), 'high');
  assert.strictEqual(health.flag('weight', 70), 'ok');
});

test('series ordina le misurazioni e ignora i valori assenti', function () {
  const metrics = [
    { date: '2026-05-11', weight: 68.2 },
    { date: '2026-05-09', weight: 68.8 },
    { date: '2026-05-10' },
    { date: 'non-una-data', weight: 70 }
  ];
  const points = health.series(metrics, 'weight');
  assert.strictEqual(points.length, 2);
  assert.strictEqual(points[0].y, 68.8);
  assert.strictEqual(points[1].y, 68.2);
  assert.ok(points[1].x > points[0].x);
  assert.strictEqual(health.latest(metrics, 'weight').y, 68.2);
});

test('movingAverage attenua i picchi senza cambiare il numero di punti', function () {
  const points = [{ x: 1, y: 10 }, { x: 2, y: 20 }, { x: 3, y: 30 }];
  const average = health.movingAverage(points, 2);
  assert.strictEqual(average.length, 3);
  assert.strictEqual(average[0].y, 10);
  assert.strictEqual(average[1].y, 15);
  assert.strictEqual(average[2].y, 25);
});

test('dayNumber e dateFromDay sono inversi', function () {
  const day = health.dayNumber('2026-05-10');
  assert.strictEqual(health.dateFromDay(day), '2026-05-10');
  assert.strictEqual(health.dayNumber('11/05/2026'), null);
});

test('cleanInjury valida le date e lo stato', function () {
  const bad = health.cleanInjury({ startDate: 'ieri' });
  assert.ok(bad.error);

  const ok = health.cleanInjury({ startDate: '2026-03-01', region: 'Ginocchio', diagnosis: 'Tendinopatia', status: 'in recupero' });
  assert.strictEqual(ok.injury.status, 'in recupero');
  assert.strictEqual(ok.injury.returnDate, '');

  const resolved = health.cleanInjury({ startDate: '2026-03-01', status: 'risolto' });
  assert.strictEqual(resolved.injury.returnDate, '2026-03-01', 'un infortunio risolto ha una data di ritorno');
});

test('activeInjuries e injuryDays raccontano la stessa storia', function () {
  const injuries = [
    { id: 'i1', startDate: '2026-03-01', status: 'attivo' },
    { id: 'i2', startDate: '2026-01-01', status: 'risolto', returnDate: '2026-02-10' }
  ];
  assert.strictEqual(health.activeInjuries(injuries).length, 1);
  assert.strictEqual(health.injuryDays(injuries[1], '2026-03-01'), 40);
});

test('cleanVisit conserva il controllo successivo e upcomingVisits lo ordina', function () {
  const cleaned = health.cleanVisit({ date: '2026-01-10', type: 'Medico-sportiva', nextDue: '2026-07-10' }, '2026-01-01');
  assert.strictEqual(cleaned.visit.nextDue, '2026-07-10');
  assert.strictEqual(cleaned.visit.reminderDays, 30);

  const visits = [
    { id: 'v1', date: '2026-01-10', nextDue: '2026-06-01' },
    { id: 'v2', date: '2026-02-10', nextDue: '2026-03-01' },
    { id: 'v3', date: '2026-03-10' }
  ];
  const upcoming = health.upcomingVisits(visits, '2026-02-01');
  assert.strictEqual(upcoming.length, 2);
  assert.strictEqual(upcoming[0].visit.id, 'v2');
  assert.strictEqual(health.expiringVisits(visits, '2026-02-01', 30).length, 1);
});

test('importRows fonde i dati importati senza duplicare la giornata', function () {
  const existing = [{ id: 'hm_1', date: '2026-05-10', weight: 68 }];
  const merged = health.importRows(existing, [
    { date: '2026-05-10', rhr: 47 },
    { date: '2026-05-11', weight: 67.8, hrv: 75 },
    { date: 'data-sbagliata', weight: 70 },
    { date: '2026-05-12', weight: 900 }
  ], 'apple-health');

  const byDate = {};
  merged.metrics.forEach(function (m) { byDate[m.date] = m; });
  assert.strictEqual(merged.metrics.length, 2);
  assert.strictEqual(byDate['2026-05-10'].weight, 68, 'il peso già presente non viene sovrascritto');
  assert.strictEqual(byDate['2026-05-10'].rhr, 47);
  assert.strictEqual(byDate['2026-05-11'].weight, 67.8);
  assert.strictEqual(merged.report.imported, 2);
  assert.ok(merged.report.skipped >= 1);
});

test('summary raccoglie gli avvisi e le scadenze vicine', function () {
  const metrics = [{ date: '2026-05-10', spo2: 92, weight: 68 }];
  const visits = [{ id: 'v1', date: '2026-01-01', nextDue: '2026-05-20' }];
  const summary = health.summary(metrics, [{ id: 'i1', status: 'attivo' }], visits, '2026-05-10');
  assert.strictEqual(summary.injuries, 1);
  assert.strictEqual(summary.visitsDue, 1);
  assert.ok(summary.alerts.some(function (a) { return a.key === 'spo2'; }));
  assert.strictEqual(summary.latest.weight.flag, 'ok');
});
