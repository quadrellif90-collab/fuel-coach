/* Unit tests per i parser delle attività (TCX, CSV, FIT).
   Run: node --test test/integrations.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const integrations = require('../integrations.js');

const SAMPLE_TCX = `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2">
  <Activities>
    <Activity Sport="Biking">
      <Id>2026-03-15T08:30:00Z</Id>
      <Lap StartTime="2026-03-15T08:30:00Z">
        <TotalTimeSeconds>3600</TotalTimeSeconds>
        <DistanceMeters>40000</DistanceMeters>
        <Calories>850</Calories>
        <AverageHeartRateBpm><Value>145</Value></AverageHeartRateBpm>
        <MaximumHeartRateBpm><Value>178</Value></MaximumHeartRateBpm>
      </Lap>
    </Activity>
  </Activities>
</TrainingCenterDatabase>`;

const SAMPLE_CSV = `Activity,Date,Time,Distance,Calories,Avg HR,Max HR,Type
Morning Ride,2026-03-15,01:00:00,40.0,850,145,178,Ride
Evening Run,2026-03-16,00:30:00,5.0,350,155,180,Run`;

test('parseTcx: estrae attività da TCX valido', function () {
  var acts = integrations.parseTcx(SAMPLE_TCX);
  assert.strictEqual(acts.length, 1);
  assert.strictEqual(acts[0].source, 'TCX');
  assert.strictEqual(acts[0].type, 'Ride');
  assert.strictEqual(acts[0].duration, 60); // 3600s / 60
  assert.strictEqual(acts[0].distance, 40); // 40000m / 1000
  assert.strictEqual(acts[0].calories, 850);
  assert.strictEqual(acts[0].avgHr, 145);
  assert.strictEqual(acts[0].maxHr, 178);
  assert.ok(acts[0].date, 'should have date');
});

test('parseTcx: restituisce array vuoto per input non valido', function () {
  assert.deepStrictEqual(integrations.parseTcx(''), []);
  assert.deepStrictEqual(integrations.parseTcx('not xml at all'), []);
});

test('parseTcx: gestisce multipli Activity block', function () {
  var tcx2 = SAMPLE_TCX.replace('</Activities>', '<Activity Sport="Running"><Id>2026-03-16T10:00:00Z</Id><Lap><TotalTimeSeconds>1800</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>300</Calories></Lap></Activity></Activities>');
  var acts = integrations.parseTcx(tcx2);
  assert.strictEqual(acts.length, 2);
  assert.strictEqual(acts[1].type, 'Run');
  assert.strictEqual(acts[1].duration, 30);
});

test('parseCsv: estrae attività da CSV valido', function () {
  var acts = integrations.parseCsv(SAMPLE_CSV);
  assert.strictEqual(acts.length, 2);
  assert.strictEqual(acts[0].source, 'CSV');
  assert.strictEqual(acts[0].name, 'Morning Ride');
  assert.strictEqual(acts[0].distance, 40);
  assert.strictEqual(acts[0].calories, 850);
  assert.strictEqual(acts[0].avgHr, 145);
  assert.strictEqual(acts[1].name, 'Evening Run');
  assert.strictEqual(acts[1].type, 'Run');
});

test('parseCsv: restituisce array vuoto per input non valido', function () {
  assert.deepStrictEqual(integrations.parseCsv(''), []);
  assert.deepStrictEqual(integrations.parseCsv('header only'), []);
});

test('parseCsv: gestisce durate in formato HH:MM:SS', function () {
  var csv = 'Activity,Date,Time,Distance,Calories\nTest,2026-01-01,01:30:00,20,500';
  var acts = integrations.parseCsv(csv);
  assert.strictEqual(acts.length, 1);
  assert.strictEqual(acts[0].duration, 90); // 1h30m = 90 min
});

test('parseFitSummary: restituisce array vuoto per buffer non valido', function () {
  assert.deepStrictEqual(integrations.parseFitSummary(Buffer.from('not a fit file')), []);
  assert.deepStrictEqual(integrations.parseFitSummary(Buffer.alloc(0)), []);
});

test('parseFitSummary: non crasha su buffer casuale', function () {
  var buf = Buffer.alloc(100);
  for (var i = 0; i < 100; i++) buf[i] = Math.floor(Math.random() * 256);
  var acts = integrations.parseFitSummary(buf);
  assert.ok(Array.isArray(acts));
});

test('stravaFetchActivities: formatta correttamente le attività', function () {
  /* This test uses a mock fetch to avoid real API calls */
  var originalFetch = global.fetch;
  global.fetch = async function () {
    return {
      ok: true,
      json: async function () {
        return [
          { id: 123, name: 'Morning Ride', type: 'Ride', start_date: '2026-03-15T08:00:00Z',
            moving_time: 3600, distance: 40000, total_elevation_gain: 500,
            average_heartrate: 145, max_heartrate: 178, calories: 850, average_speed: 11.1, kudos_count: 5 }
        ];
      }
    };
  };
  return integrations.stravaFetchActivities('fake_token').then(function (acts) {
    global.fetch = originalFetch;
    assert.strictEqual(acts.length, 1);
    assert.strictEqual(acts[0].source, 'Strava');
    assert.strictEqual(acts[0].name, 'Morning Ride');
    assert.strictEqual(acts[0].duration, 60);
    assert.strictEqual(acts[0].distance, 40);
    assert.strictEqual(acts[0].calories, 850);
  }).catch(function (e) {
    global.fetch = originalFetch;
    throw e;
  });
});

test('intervalsFetchActivities: formatta correttamente le attività', function () {
  var originalFetch = global.fetch;
  global.fetch = async function () {
    return {
      ok: true,
      json: async function () {
        return [
          { id: 456, name: 'Interval Session', type: 'Ride', start_date: '2026-03-15',
            duration: 3600, distance: 40000, elevation: 500,
            avg_hr: 150, max_hr: 180, calories: 900, avg_speed: 11.1, load: 120 }
        ];
      }
    };
  };
  return integrations.intervalsFetchActivities('fake_key', '0').then(function (acts) {
    global.fetch = originalFetch;
    assert.strictEqual(acts.length, 1);
    assert.strictEqual(acts[0].source, 'Intervals.icu');
    assert.strictEqual(acts[0].name, 'Interval Session');
    assert.strictEqual(acts[0].load, 120);
  }).catch(function (e) {
    global.fetch = originalFetch;
    throw e;
  });
});