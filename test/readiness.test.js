'use strict';

/* Prontezza sulla baseline personale: HRV, FC a riposo, sonno e check-in
   confrontati con gli ultimi 30 giorni dell'atleta. I dati mancanti restano
   dichiarati, nessun valore viene inventato e nulla viene scritto. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const health = require('../health.js');

function dayList(from, to) {
  const out = [];
  let at = Date.parse(from + 'T00:00:00Z');
  const end = Date.parse(to + 'T00:00:00Z');
  while (at <= end) {
    out.push(new Date(at).toISOString().slice(0, 10));
    at += 86400000;
  }
  return out;
}

function component(result, key) {
  return result.components.find(function (c) { return c.key === key; });
}

test('readiness confronta HRV, FC a riposo, sonno e check-in con gli ultimi 30 giorni', function () {
  const today = '2026-12-23';
  const baseline = dayList('2026-11-23', '2026-12-22').map(function (date) {
    return { date: date, hrv: 60, rhr: 50, sleep: 7 };
  });
  const metrics = baseline.concat([{ date: today, hrv: 72, rhr: 46, sleep: 8 }]);
  const checkins = [{ date: today, author: 'atleta', energy: 4, soreness: 2 }];
  const result = health.readiness(metrics, checkins, { today: today });

  assert.equal(result.ok, true);
  assert.equal(result.windowDays, 30);
  assert.equal(result.score, 88);
  assert.equal(result.band, 'sopra la tua media');
  assert.equal(result.bandKey, 'above');
  assert.equal(result.missing.length, 0);

  const hrv = component(result, 'hrv');
  assert.equal(hrv.status, 'ok');
  assert.equal(hrv.value, 72);
  assert.equal(hrv.date, today);
  assert.equal(hrv.baseline, 60);
  assert.equal(hrv.baselineDays, 30);
  assert.equal(hrv.deltaPct, 20);
  assert.equal(hrv.score, 100);

  const rhr = component(result, 'rhr');
  assert.equal(rhr.baseline, 50);
  assert.equal(rhr.deltaPct, -8, 'la FC a riposo più bassa è un valore negativo rispetto alla media');
  assert.equal(rhr.score, 77, 'una FC a riposo più bassa della media alza la prontezza');

  const sleep = component(result, 'sleep');
  assert.equal(sleep.value, 8);
  assert.equal(sleep.baseline, 7);
  assert.equal(sleep.score, 98);

  const checkin = component(result, 'checkin');
  assert.equal(checkin.status, 'ok');
  assert.equal(checkin.energy, 4);
  assert.equal(checkin.soreness, 2);
  assert.equal(checkin.score, 75);
  assert.equal(checkin.date, today);
});

test('senza dati readiness dichiara cosa manca e non inventa un indice', function () {
  const empty = health.readiness([], [], { today: '2026-12-23' });
  assert.equal(empty.ok, false);
  assert.equal(empty.score, null);
  assert.equal(empty.band, 'dati insufficienti');
  assert.equal(empty.bandKey, '');
  assert.equal(empty.components.length, 4);
  assert.equal(empty.missing.length, 4);
  empty.components.forEach(function (c) {
    assert.equal(c.status, 'missing');
    assert.equal(c.score, null);
    assert.ok(c.reason, 'ogni componente mancante dice il motivo');
  });
  assert.equal(component(empty, 'hrv').reason, 'nessun dato negli ultimi 2 giorni');
  assert.equal(component(empty, 'checkin').reason, 'nessun check-in negli ultimi 2 giorni');

  /* Un valore vecchio non diventa il valore di oggi. */
  const old = health.readiness([{ date: '2026-12-10', hrv: 70, rhr: 48, sleep: 8 }], [], { today: '2026-12-23' });
  assert.equal(old.ok, false);
  assert.equal(component(old, 'hrv').reason, 'nessun dato negli ultimi 2 giorni');
  assert.equal(component(old, 'hrv').value, null);
});

test('la media della baseline vuole almeno tre giorni negli ultimi 30', function () {
  const today = '2026-12-23';
  const few = health.readiness([
    { date: '2026-12-22', hrv: 60 },
    { date: today, hrv: 70 }
  ], [], { today: today });
  const hrv = component(few, 'hrv');
  assert.equal(hrv.status, 'missing');
  assert.equal(hrv.value, 70, 'il valore di oggi resta dichiarato');
  assert.equal(hrv.baselineDays, 1);
  assert.equal(hrv.score, null);
  assert.match(hrv.reason, /almeno 3 giorni negli ultimi 30/);
  assert.equal(few.ok, false);

  /* Una misura più vecchia di 30 giorni non entra nella media. */
  const far = health.readiness([
    { date: '2026-11-01', hrv: 80 },
    { date: '2026-12-22', hrv: 60 },
    { date: today, hrv: 70 }
  ], [], { today: today });
  assert.equal(component(far, 'hrv').baselineDays, 1);
  assert.equal(component(far, 'hrv').baseline, 60);
});

test('i check-in danno HRV, FC a riposo, sonno ed energia quando le misure mancano', function () {
  const today = '2026-12-23';
  const days = dayList('2026-12-18', '2026-12-22');
  const checkins = days.map(function (date) {
    return { date: date, author: 'atleta', hrv: 60, restingHr: 50, sleepHours: 7 };
  });
  checkins.push({ date: today, author: 'atleta', hrv: 66, restingHr: 49, sleepHours: 7.5, energy: 3, soreness: 4 });
  const result = health.readiness([], checkins, { today: today });
  assert.equal(result.ok, true);
  assert.equal(component(result, 'hrv').value, 66);
  assert.equal(component(result, 'hrv').baselineDays, 5);
  assert.equal(component(result, 'rhr').value, 49);
  assert.equal(component(result, 'sleep').value, 7.5);
  assert.equal(component(result, 'checkin').score, 38, 'energia 3/5 e dolori 4/5 danno 38');
  assert.equal(result.missing.length, 0);

  /* Senza energia né dolori il check-in di oggi non è un componente di prontezza. */
  const weightOnly = health.readiness([], [
    { date: today, author: 'atleta', weight: 69 }
  ], { today: today });
  assert.equal(component(weightOnly, 'checkin').status, 'missing');
  assert.equal(weightOnly.ok, false);
});

test('readiness non modifica i dati di partenza', function () {
  const today = '2026-12-23';
  const metrics = dayList('2026-12-18', '2026-12-22').map(function (date) {
    return { date: date, hrv: 60, rhr: 50, sleep: 7 };
  }).concat([{ date: today, hrv: 64, rhr: 49, sleep: 7.5 }]);
  const checkins = [{ date: today, energy: 4, soreness: 2 }];
  const beforeMetrics = JSON.stringify(metrics);
  const beforeCheckins = JSON.stringify(checkins);
  health.readiness(metrics, checkins, { today: today });
  assert.equal(JSON.stringify(metrics), beforeMetrics);
  assert.equal(JSON.stringify(checkins), beforeCheckins);
});

test('la scheda Salute e Oggi mostrano la prontezza con i componenti e i dati mancanti', function () {
  assert.equal(health.READINESS_WINDOW, 30);
  assert.equal(health.READINESS_MIN_BASELINE, 3);

  const clinic = read('extras-clinic.js');
  assert.match(clinic, /function readinessCard\(a, metrics\)/);
  assert.match(clinic, /H\.readiness\(metrics \|\| \[\], \(a && a\.log\) \|\| \[\], \{ today: X\.today\(\) \}\)/);
  const panorama = clinic.slice(clinic.indexOf('function parametriSection('), clinic.indexOf('/* ---------------- esami'));
  assert.match(panorama, /readinessCard\(a, metrics\)/, 'la Panoramica della scheda Salute mostra la prontezza');
  assert.ok(panorama.indexOf('readinessCard(a, metrics)') < panorama.indexOf('healthHistoryCard(a, data)'),
    'la prontezza sta accanto agli altri dati della Panoramica');
  assert.match(clinic, /<h2>Prontezza<\/h2>/);
  assert.match(clinic, /dati insufficienti/);
  assert.match(clinic, /non è una diagnosi e non modifica piano né diario/);
  assert.match(clinic, /media ' \+ component\.baselineDays \+ ' giorni/);
  assert.match(clinic, /component\.reason/);

  const extras = read('extras.js');
  assert.match(extras, /function readinessTile\(a\)/);
  assert.match(extras, /H\.readiness\(\(a && a\.metrics\) \|\| \[\], \(a && a\.log\) \|\| \[\], \{ today: X\.today\(\) \}\)/);
  assert.match(extras, /var tiles = readinessTile\(a\) \+ messageTile \+ \(freshness \|\| ''\);/);
  assert.match(extras, /label: 'Prontezza'/);
  assert.match(extras, /Dati insufficienti per un indice/);
  assert.match(extras, /result\.missing/);

  /* La logica sta in health.js, condivisa fra server e browser. */
  const clinicPane = clinic.slice(clinic.indexOf('function pane(a, forStaff)'), clinic.indexOf('/* ---------------- import'));
  assert.match(clinicPane, /parametriSection\(a, data, forStaff\)/, 'lo stesso pannello serve atleta e staff');
});
