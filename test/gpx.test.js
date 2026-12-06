'use strict';
/* La traccia GPX: durata, distanza e dislivello per il piano gara. */
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('../gpx.js');

function point(lat, lon, time, ele) {
  return '<trkpt lat="' + lat + '" lon="' + lon + '">' +
    (ele != null ? '<ele>' + ele + '</ele>' : '') +
    (time ? '<time>' + time + '</time>' : '') +
    '</trkpt>';
}

function file(list) {
  return '<?xml version="1.0"?><gpx version="1.1"><trk><trkseg>' + list.join('') + '</trkseg></trk></gpx>';
}

test('una traccia con i tempi dà durata, distanza e dislivello', function () {
  const track = file([
    point(45.0, 9.0, '2026-12-05T08:00:00Z', 200),
    point(45.01, 9.0, '2026-12-05T08:10:00Z', 260),
    point(45.02, 9.0, '2026-12-05T08:20:00Z', 300),
    point(45.03, 9.0, '2026-12-05T08:30:00Z', 280)
  ]);
  const out = G.summary(track);
  assert.equal(out.ok, true);
  assert.equal(out.points, 4);
  assert.equal(out.durationMin, 30);
  /* Tre tratti da ~1,11 km: 3,34 km in mezz'ora ≈ 6,7 km/h → leggero. */
  assert.equal(out.distanceKm, 3.34);
  assert.equal(out.ascentM, 100);
  assert.equal(out.intensity, 'leggero');
});

test('una traccia veloce è intensa o gara', function () {
  const fast = file([
    point(45, 9, '2026-12-05T08:00:00Z', 0),
    point(45.2, 9, '2026-12-05T08:30:00Z', 0)
  ]);
  const out = G.summary(fast);
  assert.equal(out.ok, true);
  /* 0,2° di latitudine ≈ 22,2 km in mezz'ora ≈ 44 km/h. */
  assert.equal(out.distanceKm, 22.24);
  assert.equal(out.intensity, 'gara');
});

test('senza tempi la durata non si inventa', function () {
  const out = G.summary(file([point(45, 9, '', 100), point(45.01, 9, '', 120)]));
  assert.match(out.error, /non ha i tempi/);
});

test('un file che non è GPX lo dice invece di dare un piano vuoto', function () {
  assert.match(G.parse('').error, /vuoto/);
  assert.match(G.parse('<html></html>').error, /non è un file GPX/);
  assert.match(G.parse(file([])).error, /nessun punto|non ha punti/);
});

test('un punto senza quota non interrompe il dislivello', function () {
  const out = G.summary(file([
    point(45, 9, '2026-12-05T08:00:00Z', 200),
    point(45.01, 9, '2026-12-05T08:10:00Z', null),
    point(45.02, 9, '2026-12-05T08:20:00Z', 320)
  ]));
  assert.equal(out.ok, true);
  /* Il tratto senza quota non conta né in più né in meno. */
  assert.equal(out.ascentM, 120);
});

test('la rotta del GPX chiede l’accesso, limita il file e non conserva la traccia', function () {
  const fs = require('node:fs');
  const source = fs.readFileSync(__dirname + '/../server.js', 'utf8');
  const start = source.indexOf("pathname === '/api/race-fuel/gpx'");
  const end = source.indexOf("pathname === '/api/race-fuel'", start + 10);
  const block = source.slice(start, end > start ? end : start + 2000);
  assert.ok(block.length > 100, 'rotta del GPX non trovata');
  assert.match(block, /if \(!sess\) return sendJson\(res, 401/, 'la traccia è di chi ha una sessione');
  assert.match(block, /4 \* 1024 \* 1024/, 'un file enorme va rifiutato');
  assert.match(block, /gpxBook\.summary\(text\)/, 'il calcolo è quello provato');
  assert.doesNotMatch(block, /state\.gpx|state\.tracks/, 'la traccia non si conserva');
});
