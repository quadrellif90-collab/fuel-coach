'use strict';

/* Picchi impossibili di FC e GPS nella traccia di un’attività: vengono
   segnalati con il punto sospetto, esclusi dai calcoli con prima/dopo e si
   possono annullare ripristinando i valori originali. Logica pura, in sola
   lettura rispetto all’input; la prova HTTP con il server vero sta in
   test/activity-fixes-http.test.js. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const fixes = require('../activity-fixes.js');
const bestEfforts = require('../best-efforts.js');
const integrations = require('../integrations.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

/* Corsa di 100 secondi a 5 m/s (18 km/h): 0,5 km, abbastanza per i 400 m. */
function runningActivity() {
  const t = [];
  const distance = [];
  const speed = [];
  for (let s = 0; s <= 100; s += 5) {
    t.push(s);
    distance.push(Math.round(s * 0.005 * 1000) / 1000);
    speed.push(18);
  }
  return {
    id: 'r1', name: 'Corsa di prova', date: '2026-12-10', sport: 'corsa', duration: 2, distance: 0.5,
    samples: { t, distance, speed }
  };
}

test('FC: oltre il massimo plausibile e picco isolato sono segnalati, esclusi e ripristinati', function () {
  const t = [];
  const hr = [];
  for (let s = 0; s <= 100; s += 5) { t.push(s); hr.push(140); }
  hr[4] = 248;
  hr[12] = 200;
  const activity = { id: 'c1', name: 'Ciclismo', date: '2026-12-10', sport: 'ciclismo', samples: { t, hr } };
  const suspects = fixes.detect(activity);
  assert.equal(suspects.length, 2);
  assert.equal(suspects[0].kind, 'hr');
  assert.equal(suspects[0].channel, 'hr');
  assert.equal(suspects[0].index, 4);
  assert.equal(suspects[0].value, 248);
  assert.equal(suspects[0].reason, 'hr-ceiling');
  assert.equal(suspects[1].index, 12);
  assert.equal(suspects[1].value, 200);
  assert.equal(suspects[1].reason, 'hr-spike');

  const before = JSON.stringify(activity);
  const applied = fixes.excludeSpikes(activity, { at: 1234, by: 'atleta' });
  assert.equal(JSON.stringify(activity), before, 'l’attività originale non viene modificata');
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.activity.samples.hr[4], null);
  assert.equal(applied.activity.samples.hr[12], null);
  assert.equal(applied.activity.samples.hr[3], 140);
  assert.equal(applied.activity.sampleFix.appliedAt, 1234);
  assert.equal(applied.activity.sampleFix.appliedBy, 'atleta');
  assert.equal(applied.fixes.length, 2);
  assert.equal(applied.fixes[0].before, 248);
  assert.equal(applied.fixes[0].after, null);
  assert.equal(applied.fixes[1].before, 200);
  assert.equal(applied.fixes[1].after, null);
  assert.equal(applied.changes, 2);

  const again = fixes.excludeSpikes(applied.activity);
  assert.match(again.error, /già corretta/);
  assert.equal(again.code, 'already-fixed');

  const undone = fixes.undoFix(applied.activity);
  assert.ok(undone.activity, undone.error);
  assert.deepEqual(undone.activity, activity, 'i valori originali tornano identici');
  assert.equal(fixes.undoFix(activity).code, 'no-fix');
});

test('GPS: un punto fuori traccia viene riallineato da solo e non falsa i migliori sforzi', function () {
  const activity = runningActivity();
  const raw = runningActivity();
  raw.samples.distance[10] = 5.25;
  const suspects = fixes.detect(raw);
  assert.equal(suspects.length, 1);
  assert.equal(suspects[0].kind, 'gps');
  assert.equal(suspects[0].channel, 'distance');
  assert.equal(suspects[0].index, 10);
  assert.equal(suspects[0].reason, 'gps-speed');
  assert.ok(suspects[0].speedKmh > 3000);

  const wrong = bestEfforts.compute([raw]);
  const wrongRow = wrong.sports.find((sport) => sport.sport === 'corsa').distanceRows.find((row) => row.key === '400m');
  assert.ok(wrongRow.seconds < 60, 'il salto GPS falsa il tempo sui 400 m: ' + wrongRow.seconds);

  const applied = fixes.excludeSpikes(raw, { at: 10, by: 'coach' });
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.activity.samples.distance[10], 0.25);
  assert.deepEqual(applied.activity.samples.distance, activity.samples.distance);
  assert.equal(applied.fixes[0].before, 5.25);
  assert.equal(applied.fixes[0].after, 0.25);
  assert.equal(applied.changes, 1);

  const right = bestEfforts.compute([applied.activity]);
  const rightRow = right.sports.find((sport) => sport.sport === 'corsa').distanceRows.find((row) => row.key === '400m');
  assert.equal(rightRow.seconds, 80, 'dopo la correzione i 400 m tornano a 1:20');
  assert.equal(rightRow.display, '1:20');

  const undone = fixes.undoFix(applied.activity);
  assert.deepEqual(undone.activity, raw);
});

test('GPS: un salto che resta nei punti successivi si toglie da tutto il tratto, e si annulla', function () {
  const raw = runningActivity();
  for (let i = 8; i < raw.samples.distance.length; i += 1) raw.samples.distance[i] += 3;
  const suspects = fixes.detect(raw);
  assert.equal(suspects.length, 1, 'un solo punto sospetto, non tutta la coda');
  assert.equal(suspects[0].index, 8);
  const applied = fixes.excludeSpikes(raw);
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.activity.samples.distance[8], 0.2);
  assert.equal(applied.activity.samples.distance[applied.activity.samples.distance.length - 1], 0.5);
  assert.equal(applied.fixes[0].before, 3.2);
  assert.equal(applied.fixes[0].after, 0.2);
  assert.ok(applied.changes > 1, 'i punti successivi vengono riallineati e registrati per l’annulla');
  const undone = fixes.undoFix(applied.activity);
  assert.deepEqual(undone.activity, raw);
});

test('GPS: una distanza tornata indietro si segnala una volta e si ripara', function () {
  const t = [];
  const distance = [];
  for (let s = 0; s <= 40; s += 10) { t.push(s); distance.push(s * 0.01); }
  distance[2] = 0.05;
  const raw = { id: 'd1', sport: 'corsa', samples: { t, distance } };
  const suspects = fixes.detect(raw);
  assert.equal(suspects.length, 1);
  assert.equal(suspects[0].index, 2);
  assert.equal(suspects[0].reason, 'gps-drop');
  const applied = fixes.excludeSpikes(raw);
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.activity.samples.distance[2], 0.2);
  assert.deepEqual(fixes.undoFix(applied.activity).activity, raw);
});

test('GPS: la velocità fuori scala si esclude dal punto e si ripristina', function () {
  const raw = runningActivity();
  raw.samples.speed[6] = 300;
  const suspects = fixes.detect(raw);
  assert.equal(suspects.length, 1);
  assert.equal(suspects[0].channel, 'speed');
  assert.equal(suspects[0].index, 6);
  assert.equal(suspects[0].value, 300);
  const applied = fixes.excludeSpikes(raw);
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.activity.samples.speed[6], null);
  assert.equal(applied.activity.samples.distance[6], raw.samples.distance[6], 'la distanza resta com’era');
  assert.equal(applied.fixes[0].after, null);
  assert.deepEqual(fixes.undoFix(applied.activity).activity, raw);
});

test('FC e GPS insieme: si escludono entrambi, con prima e dopo, e si annullano insieme', function () {
  const raw = runningActivity();
  raw.samples.distance[10] = 5.25;
  raw.samples.hr = raw.samples.t.map(() => 140);
  raw.samples.hr[4] = 248;
  const suspects = fixes.detect(raw);
  assert.equal(suspects.length, 2);
  assert.deepEqual(suspects.map((row) => row.channel), ['hr', 'distance']);
  const applied = fixes.excludeSpikes(raw);
  assert.ok(applied.activity, applied.error);
  assert.equal(applied.fixes.length, 2);
  assert.equal(applied.changes, 2);
  assert.equal(applied.activity.samples.hr[4], null);
  assert.equal(applied.activity.samples.distance[10], 0.25);
  assert.deepEqual(fixes.undoFix(applied.activity).activity, raw);
});

test('una traccia normale non produce picchi; tracce mancanti o dati sbagliati non inventano nulla', function () {
  assert.deepEqual(fixes.detect(runningActivity()), []);
  assert.deepEqual(fixes.detect(null), []);
  assert.deepEqual(fixes.detect({ samples: { t: [0] } }), []);
  assert.equal(fixes.excludeSpikes(null).code, 'invalid-activity');
  assert.equal(fixes.excludeSpikes({ samples: { t: [0, 5], distance: [0, 0.025] } }).code, 'no-spikes');
  assert.equal(fixes.undoFix(null).code, 'invalid-activity');
  const applied = fixes.excludeSpikes({
    id: 'x', sport: 'corsa',
    samples: { t: [0, 10, 20, 30], distance: [0, 0.1, 0.3, 0.8] }
  });
  assert.ok(applied.activity.sampleFix, 'un salto anomalo viene escluso anche se la traccia è breve');
});

test('una nuova sincronizzazione conserva la correzione e la traccia corretta', function () {
  const raw = runningActivity();
  raw.samples.distance[10] = 5.25;
  const fixed = fixes.excludeSpikes(raw).activity;
  const incoming = runningActivity();
  incoming.name = 'Corsa rinominata';
  const merged = integrations.mergeActivities([fixed], [incoming]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, 'Corsa rinominata');
  assert.deepEqual(merged[0].samples, fixed.samples, 'la traccia corretta non torna indietro');
  assert.deepEqual(merged[0].sampleFix, fixed.sampleFix);
});

test('interfaccia e rotta: i picchi sono segnalati nell’analisi e corretti dalla rotta dedicata', function () {
  const extras = read('extras.js');
  const app = read('app.js');
  const server = read('server.js');
  assert.match(extras, /function activityFixesBox\(a, activity\)/);
  assert.match(extras, /function canFixActivityData\(\)/);
  assert.match(extras, /data-x-activity-fix="exclude"/);
  assert.match(extras, /data-x-activity-fix="undo"/);
  assert.match(extras, /activityFixesBox\(a, selected\)/);
  assert.match(extras, /api\('POST', '\/api\/activities\/fix', \{ athleteId: fixAthlete\.id, activityId: fixActivityId, action: fixAction \}\)/);
  assert.match(extras, /Prima ' \+ esc\(fixValueText\(row\.channel, row\.before\)\) \+ ' · dopo '/);
  assert.match(extras, /Escludi dai calcoli/);
  assert.match(extras, /Annulla correzione/);
  assert.match(app, /FC\.acceptActivity = function \(result\)/);
  assert.match(server, /pathname === '\/api\/activities\/fix' && req\.method === 'POST'/);
  assert.match(server, /activityFixesBook\.excludeSpikes\(/);
  assert.match(server, /activityFixesBook\.undoFix\(/);
  assert.match(read('index.html'), /activity-fixes\.js\?v=/);
  assert.match(read('sw.js'), /'\/activity-fixes\.js'/);
  assert.match(server, /'\/activity-fixes\.js': \['activity-fixes\.js'/);
  assert.match(read('Dockerfile'), /best-efforts\.js activity-fixes\.js/);
});
