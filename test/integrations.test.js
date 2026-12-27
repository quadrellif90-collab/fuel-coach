/* Unit tests per i parser delle attività (TCX, CSV, FIT).
   Run: node --test test/integrations.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const integrations = require('../integrations.js');

test('barcode: conserva i valori mancanti e distingue non trovato da fonte indisponibile', async function (t) {
  const code = '8012345678912';
  const response = {status:200, body:{
    status:1, product:{code, product_name_it:'Alimento QA', allergens:'latte', nutriments:{
      'energy-kcal_100g':230, proteins_100g:0, carbohydrates_100g:12
    }}
  }};
  t.mock.method(globalThis, 'fetch', async function (url) {
    assert.ok(url.endsWith('/' + code + '.json'));
    return new Response(JSON.stringify(response.body), {status:response.status});
  });
  const product = await integrations.searchOpenFoodFactsByBarcode(code);
  assert.strictEqual(product.p, 0);
  assert.strictEqual(product.fat, null);
  assert.strictEqual(product.allergens, 'latte');
  response.status = 404;
  assert.strictEqual(await integrations.searchOpenFoodFactsByBarcode(code), null);
  response.status = 503;
  await assert.rejects(integrations.searchOpenFoodFactsByBarcode(code), {status:503});
});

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

test('stravaRefreshToken preserves a provider-rotated refresh token', async function () {
  var originalFetch = global.fetch;
  var originalId = process.env.STRAVA_CLIENT_ID;
  var originalSecret = process.env.STRAVA_CLIENT_SECRET;
  process.env.STRAVA_CLIENT_ID = 'test-client';
  process.env.STRAVA_CLIENT_SECRET = 'test-secret';
  global.fetch = async function () {
    return {
      ok: true,
      json: async function () {
        return { access_token: 'new-access', refresh_token: 'new-refresh', expires_at: 123456 };
      }
    };
  };
  try {
    var refreshed = await integrations.stravaRefreshToken('old-refresh');
    assert.strictEqual(refreshed.accessToken, 'new-access');
    assert.strictEqual(refreshed.refreshToken, 'new-refresh');
    assert.strictEqual(refreshed.expiresAt, 123456);
  } finally {
    global.fetch = originalFetch;
    if (originalId === undefined) delete process.env.STRAVA_CLIENT_ID;
    else process.env.STRAVA_CLIENT_ID = originalId;
    if (originalSecret === undefined) delete process.env.STRAVA_CLIENT_SECRET;
    else process.env.STRAVA_CLIENT_SECRET = originalSecret;
  }
});

/* Costruisce un file FIT minimale ma valido secondo il formato reale:
   header a 14 byte, un messaggio di definizione e un messaggio dati per la
   sessione (global 18), con distanza, tempo, calorie e frequenza media. */
function makeFitSession(options) {
  var body = [];
  body.push(0x40, 0x00, 0x00, 0x12, 0x00, 0x04); /* definizione, local 0, global 18, 4 campi */
  body.push(0x09, 0x04, 0x86); /* total_distance, uint32 */
  body.push(0x08, 0x04, 0x86); /* total_timer_time, uint32 */
  body.push(0x0b, 0x02, 0x84); /* total_calories, uint16 */
  body.push(0x10, 0x01, 0x02); /* avg_heart_rate, uint8 */

  var data = Buffer.alloc(12);
  data.writeUInt8(0x00, 0); /* messaggio dati, local 0 */
  data.writeUInt32LE(Math.round(options.distanceM * 100), 1);
  data.writeUInt32LE(Math.round(options.seconds * 1000), 5);
  data.writeUInt16LE(options.calories, 9);
  data.writeUInt8(options.avgHr, 11);
  Array.prototype.push.apply(body, data);

  var header = Buffer.alloc(14);
  header.writeUInt8(14, 0);
  header.writeUInt8(0x10, 1);
  header.writeUInt16LE(2100, 2);
  header.writeUInt32LE(body.length, 4);
  header.write('.FIT', 8, 'ascii');
  header.writeUInt16LE(0, 12);
  return Buffer.concat([header, Buffer.from(body)]);
}

test('parseFitSummary: legge la sessione da un file FIT valido', function () {
  var file = makeFitSession({ distanceM: 40000, seconds: 3600, calories: 850, avgHr: 145 });
  var acts = integrations.parseFitSummary(file);
  assert.strictEqual(acts.length, 1);
  assert.strictEqual(acts[0].source, 'FIT');
  assert.strictEqual(acts[0].distance, 40);
  assert.strictEqual(acts[0].duration, 60);
  assert.strictEqual(acts[0].calories, 850);
  assert.strictEqual(acts[0].avgHr, 145);
});

test('parseFitSummary: file FIT troncato non produce attività fantasma', function () {
  var file = makeFitSession({ distanceM: 40000, seconds: 3600, calories: 850, avgHr: 145 });
  var acts = integrations.parseFitSummary(file.subarray(0, 18));
  assert.ok(Array.isArray(acts));
  assert.strictEqual(acts.length, 0);
});


test('normalizeSport: classifica corsa, ciclismo e altro', function () {
  assert.strictEqual(integrations.normalizeSport('Run'), 'corsa');
  assert.strictEqual(integrations.normalizeSport('Trail Running'), 'corsa');
  assert.strictEqual(integrations.normalizeSport('Ride'), 'ciclismo');
  assert.strictEqual(integrations.normalizeSport('VirtualRide'), 'ciclismo');
  assert.strictEqual(integrations.normalizeSport('ciclismo su strada'), 'ciclismo');
  assert.strictEqual(integrations.normalizeSport('Swim'), 'altro');
  assert.strictEqual(integrations.normalizeSport(''), 'altro');
  assert.strictEqual(integrations.normalizeSport(null), 'altro');
});

test('mergeActivities: unisce per id senza duplicati e conserva la review', function () {
  var existing = [
    { id: 'strava_1', name: 'Giro del mattino', date: '2026-03-02', type: 'Ride', review: { decision: 'keep', at: 1 } },
    { id: 'strava_2', name: 'Corsa', date: '2026-03-01', type: 'Run' }
  ];
  var incoming = [
    /* stesso id, dati più ricchi: il campo review locale va conservato */
    { id: 'strava_1', name: 'Giro del mattino', date: '2026-03-02', type: 'Ride', distance: 42 },
    /* nuova attività */
    { id: 'strava_3', name: 'Gravel', date: '2026-03-03', type: 'Ride' }
  ];
  var merged = integrations.mergeActivities(existing, incoming);
  assert.strictEqual(merged.length, 3, 'nessun duplicato e nessuna attività persa');
  assert.strictEqual(merged[0].id, 'strava_3', 'ordinate per data decrescente');
  var first = merged.filter(function (a) { return a.id === 'strava_1'; })[0];
  assert.strictEqual(first.distance, 42, 'i dati nuovi completano quelli noti');
  assert.strictEqual(first.review.decision, 'keep', 'la decisione del coach va conservata');
  assert.strictEqual(first.sport, 'ciclismo', 'lo sport va derivato dal tipo');
});

test('mergeActivities: input non validi non producono errori', function () {
  assert.deepStrictEqual(integrations.mergeActivities(null, null), []);
  assert.deepStrictEqual(integrations.mergeActivities([{ id: 'a1' }], [null, {}]), [{ id: 'a1' }]);
});

/* ---- giri e traccia per l’analisi dell’attività ---- */
const activityAnalysis = require('../activity-analysis.js');
const physio = require('../physio.js');

function tcxTrackpoint(startMs, seconds, hr, watts, alt, dist) {
  return '<Trackpoint><Time>' + new Date(startMs + seconds * 1000).toISOString() + '</Time>' +
    '<DistanceMeters>' + dist + '</DistanceMeters><AltitudeMeters>' + alt + '</AltitudeMeters>' +
    '<HeartRateBpm><Value>' + hr + '</Value></HeartRateBpm>' +
    '<Extensions><TPX><Watts>' + watts + '</Watts></TPX></Extensions></Trackpoint>';
}

test('parseTcx: conserva giri e traccia e l’analisi ne legge zone, salite e tempo', function () {
  const start = Date.parse('2026-03-15T08:00:00Z');
  const startIso = new Date(start).toISOString();
  const secondIso = new Date(start + 600000).toISOString();
  function track(first, offset) {
    let out = '';
    for (let i = 0; i < 5; i += 1) {
      out += tcxTrackpoint(start, offset + i * 120, first ? 150 : 160, first ? 220 : 200,
        first ? 300 + i * 10 : 340 + i * 5, first ? i * 500 : 2500 + i * 500);
    }
    return out;
  }
  const tcx = '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Biking"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2500</DistanceMeters>' +
      '<Calories>300</Calories><AverageHeartRateBpm><Value>150</Value></AverageHeartRateBpm>' +
      '<MaximumHeartRateBpm><Value>170</Value></MaximumHeartRateBpm><Track>' + track(true, 0) + '</Track></Lap>' +
    '<Lap StartTime="' + secondIso + '"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2500</DistanceMeters>' +
      '<Calories>300</Calories><AverageHeartRateBpm><Value>160</Value></AverageHeartRateBpm><Track>' + track(false, 660) + '</Track></Lap>' +
    '</Activity></Activities></TrainingCenterDatabase>';
  const acts = integrations.parseTcx(tcx);
  assert.equal(acts.length, 1);
  assert.equal(acts[0].duration, 20, 'la durata somma i giri');
  assert.equal(acts[0].distance, 5, 'la distanza somma i giri');
  assert.equal(acts[0].laps.length, 2);
  assert.equal(acts[0].laps[0].minutes, 10);
  assert.equal(acts[0].laps[0].distanceKm, 2.5);
  assert.equal(acts[0].laps[0].avgHr, 150);
  assert.equal(acts[0].laps[0].avgPower, 220);
  assert.equal(acts[0].laps[0].ascentM, 40);
  assert.equal(acts[0].laps[1].avgPower, 200);
  assert.ok(acts[0].samples, 'i trackpoint diventano la traccia compatta');
  assert.equal(acts[0].samples.t.length, 10);
  assert.equal(acts[0].samples.t[0], 0);
  assert.equal(acts[0].samples.hr[0], 150);
  assert.equal(acts[0].samples.power[0], 220);
  assert.equal(acts[0].samples.altitude[0], 300);
  assert.equal(acts[0].samples.distance[0], 0);
  const analysis = activityAnalysis.analyze(acts[0], { zones: physio.trainingZones({ ftp: 250 }) });
  assert.equal(analysis.laps.source, 'file');
  assert.equal(analysis.laps.count, 2);
  assert.equal(analysis.intervals.reps, 0, 'i giri stanno sotto la soglia della FTP');
  assert.equal(analysis.zones.basis, 'power');
  assert.ok(analysis.climbs && analysis.climbs.count === 1, 'la salita si riconosce dalla quota');
  assert.equal(analysis.climbs.totalAscentM, 60);
});

function fitDefinition(local, global, fields) {
  const head = Buffer.alloc(6);
  head[0] = 0x40 | (local & 0x0f);
  head[1] = 0;
  head[2] = 0;
  head.writeUInt16LE(global, 3);
  head[5] = fields.length;
  const defs = Buffer.alloc(fields.length * 3);
  fields.forEach(function (field, index) {
    defs[index * 3] = field.num;
    defs[index * 3 + 1] = field.size;
    defs[index * 3 + 2] = field.type;
  });
  return Buffer.concat([head, defs]);
}

function fitData(local, size, write) {
  const buf = Buffer.alloc(1 + size);
  buf[0] = local & 0x0f;
  write(buf, 1);
  return buf;
}

function makeFitWithLaps() {
  const parts = [];
  parts.push(fitDefinition(0, 18, [
    { num: 9, size: 4, type: 0x86 },
    { num: 8, size: 4, type: 0x86 },
    { num: 16, size: 1, type: 0x02 }
  ]));
  parts.push(fitData(0, 9, function (buf, offset) {
    buf.writeUInt32LE(500000, offset); /* 5000 m in centimetri */
    buf.writeUInt32LE(180000, offset + 4); /* 180 secondi in millisecondi */
    buf.writeUInt8(150, offset + 8);
  }));
  parts.push(fitDefinition(1, 20, [
    { num: 253, size: 4, type: 0x86 },
    { num: 3, size: 1, type: 0x02 },
    { num: 7, size: 1, type: 0x02 },
    { num: 5, size: 4, type: 0x86 },
    { num: 2, size: 2, type: 0x84 }
  ]));
  const base = 1000000;
  [
    { sec: 0, hr: 140, power: 200, dist: 0, alt: 300 },
    { sec: 60, hr: 150, power: 220, dist: 500, alt: 320 },
    { sec: 120, hr: 160, power: 240, dist: 1000, alt: 340 }
  ].forEach(function (point) {
    parts.push(fitData(1, 12, function (buf, offset) {
      buf.writeUInt32LE(base + point.sec, offset);
      buf.writeUInt8(point.hr, offset + 4);
      buf.writeUInt8(point.power, offset + 5);
      buf.writeUInt32LE(point.dist * 100, offset + 6);
      buf.writeUInt16LE((point.alt + 500) * 5, offset + 10);
    }));
  });
  parts.push(fitDefinition(2, 19, [
    { num: 8, size: 4, type: 0x86 },
    { num: 9, size: 4, type: 0x86 },
    { num: 14, size: 1, type: 0x02 },
    { num: 18, size: 1, type: 0x02 },
    { num: 20, size: 2, type: 0x84 }
  ]));
  parts.push(fitData(2, 12, function (buf, offset) {
    buf.writeUInt32LE(120000, offset); /* 120 secondi */
    buf.writeUInt32LE(100000, offset + 4); /* 1000 m */
    buf.writeUInt8(150, offset + 8);
    buf.writeUInt8(220, offset + 9);
    buf.writeUInt16LE(40, offset + 10);
  }));
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(14);
  header.writeUInt8(14, 0);
  header.writeUInt8(0x10, 1);
  header.writeUInt16LE(2100, 2);
  header.writeUInt32LE(body.length, 4);
  header.write('.FIT', 8, 'ascii');
  header.writeUInt16LE(0, 12);
  return Buffer.concat([header, body]);
}

test('parseFitSummary: legge giri e record e ne fa una traccia compatta', function () {
  const acts = integrations.parseFitSummary(makeFitWithLaps());
  assert.equal(acts.length, 1);
  assert.equal(acts[0].laps.length, 1);
  assert.equal(acts[0].laps[0].minutes, 2);
  assert.equal(acts[0].laps[0].distanceKm, 1);
  assert.equal(acts[0].laps[0].avgHr, 150);
  assert.equal(acts[0].laps[0].avgPower, 220);
  assert.equal(acts[0].laps[0].ascentM, 40);
  assert.ok(acts[0].samples);
  assert.deepEqual(Array.from(acts[0].samples.t), [0, 60, 120]);
  assert.deepEqual(Array.from(acts[0].samples.hr), [140, 150, 160]);
  assert.deepEqual(Array.from(acts[0].samples.power), [200, 220, 240]);
  assert.deepEqual(Array.from(acts[0].samples.altitude), [300, 320, 340]);
  assert.equal(acts[0].samples.distance[0], 0);
  assert.equal(acts[0].samples.distance[1], 0.5);
  assert.equal(acts[0].samples.distance[2], 1);
});

test('intervalsPushEvent manda la seduta con uid e file, come evento sul calendario', async function () {
  const originalFetch = global.fetch;
  let seen = null;
  global.fetch = async function (url, options) {
    seen = { url: String(url), options: options };
    return { ok: true, json: async function () { return { id: 789 }; } };
  };
  try {
    const pushed = await integrations.intervalsPushEvent('fake_key', 'i123', {
      uid: 'fuel-coach-ev_1',
      body: { category: 'WORKOUT', start_date_local: '2026-12-03T00:00:00', file_contents: '<workout_file></workout_file>' }
    });
    assert.equal(pushed.id, 789);
    assert.equal(pushed.uid, 'fuel-coach-ev_1');
    assert.match(seen.url, /\/athlete\/i123\/events\?upsertOnUid=true$/, 'lo stesso uid aggiorna, non duplica');
    assert.equal(seen.options.method, 'POST');
    assert.equal(seen.options.headers.Authorization, 'Basic ' + Buffer.from('API_KEY:fake_key').toString('base64'));
    assert.match(seen.options.body, /<workout_file>/, 'il file ZWO viaggia nel corpo');
  } finally {
    global.fetch = originalFetch;
  }
});

test('intervalsPushEvent riporta l’errore del servizio senza fingere un invio', async function () {
  const originalFetch = global.fetch;
  global.fetch = async function () {
    return { ok: false, status: 422, json: async function () { return { message: 'bad workout' }; } };
  };
  try {
    await assert.rejects(
      () => integrations.intervalsPushEvent('fake_key', '0', { uid: 'u', body: {} }),
      /422.*bad workout/
    );
    await assert.rejects(
      () => integrations.intervalsPushEvent('', '0', { uid: 'u', body: {} }),
      /API key/
    );
  } finally {
    global.fetch = originalFetch;
  }
});
