'use strict';

/* Meteo e vento di un’attività con traccia GPS: funzione pura per coordinate,
   data e ora (Open-Meteo, fonte pubblica), lettura della risposta oraria,
   import di posizione e inizio da TCX/FIT/Strava, e rotta HTTP con il server
   vero e la fonte finta. Se mancano traccia o data si dice; la richiesta porta
   solo coordinate arrotondate, data e ora (nessun dato di salute). */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const weather = require('../activity-weather.js');
const integrations = require('../integrations.js');
const oauth = require('../oauth.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

function activityWithGps(overrides) {
  return Object.assign({
    id: 'act1',
    date: '2026-12-10',
    startedAt: '2026-12-10T08:12:30.000Z',
    gps: { lat: 45.123456, lon: 11.654321 }
  }, overrides || {});
}

test('target: coordinate arrotondate a due decimali, ora UTC; traccia o data mancanti dette', function () {
  const target = weather.target(activityWithGps());
  assert.equal(target.ok, true);
  assert.equal(target.lat, 45.12);
  assert.equal(target.lon, 11.65);
  assert.equal(target.date, '2026-12-10');
  assert.equal(target.hour, '2026-12-10T08');
  assert.equal(target.hourLabel, '08:00');
  assert.equal(target.startedAt, '2026-12-10T08:12:30.000Z');
  assert.equal(target.key, '45.12|11.65|2026-12-10T08');

  const noGps = weather.target({ id: 'a', date: '2026-12-10', startedAt: '2026-12-10T08:00:00Z' });
  assert.equal(noGps.ok, false);
  assert.equal(noGps.code, 'no-gps');
  assert.match(noGps.message, /traccia GPS/);
  assert.equal(weather.target({ id: 'a', startedAt: '2026-12-10T08:00:00Z', gps: { lat: 200, lon: 10 } }).code, 'no-gps');
  assert.equal(weather.target({ id: 'a', startedAt: '2026-12-10T08:00:00Z', gps: { lat: 45, lon: 'x' } }).code, 'no-gps');

  const noDate = weather.target({ id: 'a', gps: { lat: 45, lon: 11 } });
  assert.equal(noDate.ok, false);
  assert.equal(noDate.code, 'no-date');
  assert.match(noDate.message, /data dell’attività/);

  const noTime = weather.target({ id: 'a', date: '2026-12-10', gps: { lat: 45, lon: 11 } });
  assert.equal(noTime.ok, false);
  assert.equal(noTime.code, 'no-time');
  assert.match(noTime.message, /ora di inizio/);
});

test('buildUrl: previsione o archivio, solo coordinate arrotondate e data/ora, nessun dato di salute', function () {
  const target = weather.target(activityWithGps());
  const recent = weather.buildUrl(target, { today: '2026-12-28' });
  assert.ok(recent.startsWith('https://api.open-meteo.com/v1/forecast?'), recent);
  const query = new URL(recent).searchParams;
  assert.equal(query.get('latitude'), '45.12');
  assert.equal(query.get('longitude'), '11.65');
  assert.equal(query.get('start_date'), '2026-12-10');
  assert.equal(query.get('end_date'), '2026-12-10');
  assert.equal(query.get('hourly'), 'temperature_2m,weather_code,wind_speed_10m,wind_direction_10m');
  assert.equal(query.get('timezone'), 'UTC');
  assert.equal(query.get('wind_speed_unit'), 'kmh');
  assert.equal(query.get('temperature_unit'), 'celsius');
  assert.deepEqual(Array.from(query.keys()).sort(),
    ['end_date', 'hourly', 'latitude', 'longitude', 'start_date', 'temperature_unit', 'timezone', 'wind_speed_unit'],
    'nessun altro parametro: niente identificativi, nomi o dati di salute');
  assert.doesNotMatch(recent, /act1|atleta|Anna|heart|hr=|bpm/i);

  const old = weather.buildUrl(weather.target(activityWithGps({ startedAt: '2026-01-15T07:00:00Z' })), { today: '2026-12-28' });
  assert.ok(old.startsWith('https://archive-api.open-meteo.com/v1/archive?'), old);
  assert.equal(new URL(old).searchParams.get('start_date'), '2026-01-15');
  assert.equal(weather.buildUrl({ ok: false }, { today: '2026-12-28' }), '');
});

test('parse: legge l’ora esatta dell’attività e non inventa i valori mancanti', function () {
  const target = weather.target(activityWithGps());
  const data = {
    hourly: {
      time: ['2026-12-10T07:00', '2026-12-10T08:00', '2026-12-10T09:00'],
      temperature_2m: [5, 7.4, 9],
      weather_code: [1, 2, 3],
      wind_speed_10m: [10, 18.3, 20],
      wind_direction_10m: [180, 225, 270]
    }
  };
  const parsed = weather.parse(data, target);
  assert.ok(parsed.value, parsed.error || '');
  assert.equal(parsed.value.hour, '2026-12-10T08:00');
  assert.equal(parsed.value.temperatureC, 7.4);
  assert.equal(parsed.value.weatherCode, 2);
  assert.equal(parsed.value.weather, 'parzialmente nuvoloso');
  assert.equal(parsed.value.windKmh, 18.3);
  assert.equal(parsed.value.windDirectionDeg, 225);
  assert.equal(parsed.value.windDirection, 'SO');

  const partial = weather.parse({
    hourly: { time: ['2026-12-10T08:00'], temperature_2m: [7.4], weather_code: [null], wind_speed_10m: [null], wind_direction_10m: [null] }
  }, target);
  assert.equal(partial.value.temperatureC, 7.4);
  assert.equal(partial.value.weather, null);
  assert.equal(partial.value.windKmh, null);
  assert.equal(partial.value.windDirection, null);
  assert.equal(partial.value.windDirectionDeg, null);

  assert.ok(weather.parse({ hourly: { time: ['2026-12-10T09:00'], temperature_2m: [1] } }, target).error);
  assert.ok(weather.parse({}, target).error);
  assert.ok(weather.parse(null, target).error);
  assert.equal(weather.codeLabel(0), 'sereno');
  assert.equal(weather.codeLabel(1234), 'codice WMO 1234');
  assert.equal(weather.codeLabel(null), null);
  assert.equal(weather.directionLabel(0), 'N');
  assert.equal(weather.directionLabel(90), 'E');
  assert.equal(weather.directionLabel(180), 'S');
  assert.equal(weather.directionLabel(270), 'O');
  assert.equal(weather.directionLabel(360), 'N');
  assert.equal(weather.directionLabel(null), null);
});

test('TCX, FIT e Strava conservano posizione GPS e ora di inizio quando ci sono', async function () {
  const start = Date.parse('2026-12-10T08:00:00Z');
  const startIso = new Date(start).toISOString();
  const tcx = '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Running"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2000</DistanceMeters>' +
    '<Track>' +
    '<Trackpoint><Time>' + startIso + '</Time><Position><LatitudeDegrees>45.123456</LatitudeDegrees><LongitudeDegrees>11.654321</LongitudeDegrees></Position><DistanceMeters>0</DistanceMeters></Trackpoint>' +
    '<Trackpoint><Time>' + new Date(start + 300000).toISOString() + '</Time><DistanceMeters>1000</DistanceMeters></Trackpoint>' +
    '<Trackpoint><Time>' + new Date(start + 600000).toISOString() + '</Time><DistanceMeters>2000</DistanceMeters></Trackpoint>' +
    '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
  const tcxActs = integrations.parseTcx(tcx);
  assert.equal(tcxActs.length, 1);
  assert.equal(tcxActs[0].gps.lat, 45.123456);
  assert.equal(tcxActs[0].gps.lon, 11.654321);
  assert.equal(tcxActs[0].startedAt, startIso);

  const noPos = integrations.parseTcx(tcx.replace(/<Position>[\s\S]*?<\/Position>/, ''));
  assert.equal(noPos[0].gps, undefined, 'senza posizione nessun punto inventato');
  assert.equal(noPos[0].startedAt, startIso);

  /* FIT: sessione con start_time e record con posizione (semicerchi con segno). */
  function fitDefinition(local, global, fields) {
    const head = Buffer.alloc(6);
    head[0] = 0x40 | (local & 0x0f);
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
  const FIT_EPOCH = 631065600;
  const fitSeconds = Math.floor(start / 1000) - FIT_EPOCH;
  const semicircles = function (degrees) { return Math.round(degrees * 2147483648 / 180); };
  const parts = [];
  parts.push(fitDefinition(0, 18, [
    { num: 9, size: 4, type: 0x86 },
    { num: 8, size: 4, type: 0x86 },
    { num: 2, size: 4, type: 0x86 },
    { num: 16, size: 1, type: 0x02 }
  ]));
  parts.push(fitData(0, 13, function (buf, offset) {
    buf.writeUInt32LE(500000, offset);
    buf.writeUInt32LE(180000, offset + 4);
    buf.writeUInt32LE(fitSeconds, offset + 8);
    buf.writeUInt8(150, offset + 12);
  }));
  parts.push(fitDefinition(1, 20, [
    { num: 253, size: 4, type: 0x86 },
    { num: 0, size: 4, type: 0x85 },
    { num: 1, size: 4, type: 0x85 },
    { num: 5, size: 4, type: 0x86 },
    { num: 3, size: 1, type: 0x02 }
  ]));
  [0, 60].forEach(function (seconds, index) {
    parts.push(fitData(1, 17, function (buf, offset) {
      buf.writeUInt32LE(fitSeconds + seconds, offset);
      buf.writeInt32LE(semicircles(index === 0 ? 45.5 : 45.51), offset + 4);
      buf.writeInt32LE(semicircles(index === 0 ? -11.25 : -11.24), offset + 8);
      buf.writeUInt32LE((index + 1) * 50000, offset + 12);
      buf.writeUInt8(140 + index * 5, offset + 16);
    }));
  });
  const body = Buffer.concat(parts);
  const header = Buffer.alloc(14);
  header.writeUInt8(14, 0);
  header.writeUInt8(0x10, 1);
  header.writeUInt16LE(2100, 2);
  header.writeUInt32LE(body.length, 4);
  header.write('.FIT', 8, 'ascii');
  header.writeUInt16LE(0, 12);
  const fitActs = integrations.parseFitSummary(Buffer.concat([header, body]));
  assert.equal(fitActs.length, 1);
  assert.ok(fitActs[0].gps, 'posizione FIT letta');
  assert.ok(Math.abs(fitActs[0].gps.lat - 45.5) < 0.0001, 'latitudine: ' + fitActs[0].gps.lat);
  assert.ok(Math.abs(fitActs[0].gps.lon - (-11.25)) < 0.0001, 'longitudine negativa: ' + fitActs[0].gps.lon);
  assert.equal(fitActs[0].startedAt, startIso);

  const strava = oauth.normalizeActivity('strava', {
    id: 777, name: 'Giro', type: 'Ride', start_date: '2026-12-10T08:00:00Z',
    moving_time: 3600, distance: 30000, start_latlng: [45.123, 11.654]
  });
  assert.deepEqual(strava.gps, { lat: 45.123, lon: 11.654 });
  assert.equal(strava.startedAt, '2026-12-10T08:00:00.000Z');

  const garmin = oauth.normalizeActivity('garmin', {
    id: 888, activityName: 'Corsa', startTimeGmt: '2026-12-10 08:00:00', duration: 1800,
    distance: 6000, startLatitude: 45.2, startLongitude: 11.3, activityType: { typeKey: 'running' }
  });
  assert.deepEqual(garmin.gps, { lat: 45.2, lon: 11.3 });
  assert.equal(garmin.startedAt, '2026-12-10T08:00:00.000Z');

  const noGps = oauth.normalizeActivity('strava', { id: 1, start_date: '2026-12-10T08:00:00Z', type: 'Ride' });
  assert.equal(noGps.gps, undefined);
  assert.equal(noGps.startedAt, '2026-12-10T08:00:00.000Z');
});

test('interfaccia: il riquadro meteo sta nel dettaglio attività e dice cosa manca senza inventare', function () {
  const extras = read('extras.js');
  assert.match(extras, /function activityWeatherBox\(a, activity\)/);
  assert.match(extras, /activityWeatherBox\(a, selected\)/);
  assert.match(extras, /activityWeatherBox\(athlete, activity\)/);
  assert.match(extras, /window\.FCActivityWeather/);
  assert.match(extras, /'\/api\/activities\/weather\?athleteId='/);
  assert.match(extras, /data-x-weather-retry="1"/);
  assert.match(extras, /Meteo e vento sull’attività/);
  assert.match(extras, /Coordinate arrotondate a due decimali: nessun dato di salute/);
  assert.match(extras, /Nessun valore inventato/);
  const server = read('server.js');
  assert.match(server, /pathname === '\/api\/activities\/weather' && req\.method === 'GET'/);
  assert.match(server, /activityWeatherBook\.target\(weatherActivity\)/);
  assert.match(server, /activityWeatherBook\.buildUrl\(weatherTarget/);
  assert.match(server, /activityWeatherBook\.parse\(weatherData, weatherTarget\)/);
  assert.match(read('index.html'), /activity-weather\.js\?v=/);
  assert.match(read('sw.js'), /'\/activity-weather\.js'/);
  assert.match(server, /'\/activity-weather\.js': \['activity-weather\.js'/);
  assert.match(read('Dockerfile'), /activity-fixes\.js activity-weather\.js/);
});

const WEATHER_SHIM = `
'use strict';
const fs = require('node:fs');
const realFetch = globalThis.fetch;
function isWeatherHost(url) {
  return url.indexOf('https://api.open-meteo.com/v1/forecast') === 0 ||
    url.indexOf('https://archive-api.open-meteo.com/v1/archive') === 0;
}
globalThis.fetch = async function weatherFetch(target, options) {
  const url = String((target && target.url) || target);
  if (!isWeatherHost(url)) return realFetch(target, options);
  const count = Number(fs.existsSync(process.env.FC_QA_WEATHER_COUNT) ? fs.readFileSync(process.env.FC_QA_WEATHER_COUNT, 'utf8') : 0) || 0;
  fs.writeFileSync(process.env.FC_QA_WEATHER_COUNT, String(count + 1));
  fs.writeFileSync(process.env.FC_QA_WEATHER_URL, url);
  const status = fs.existsSync(process.env.FC_QA_WEATHER_STATUS)
    ? Number(fs.readFileSync(process.env.FC_QA_WEATHER_STATUS, 'utf8')) || 200 : 200;
  if (status !== 200) return new Response('errore', { status: status });
  const date = new URL(url).searchParams.get('start_date') || '2026-12-10';
  const time = [];
  const temperature = [];
  const code = [];
  const wind = [];
  const direction = [];
  for (let h = 0; h < 24; h += 1) {
    time.push(date + 'T' + (h < 10 ? '0' + h : String(h)) + ':00');
    temperature.push(h === 8 ? 7.4 : 5);
    code.push(h === 8 ? 2 : 1);
    wind.push(h === 8 ? 18.3 : 9);
    direction.push(h === 8 ? 225 : 180);
  }
  return new Response(JSON.stringify({
    hourly: { time: time, temperature_2m: temperature, weather_code: code, wind_speed_10m: wind, wind_direction_10m: direction }
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
};
`;

function tcxWithStart(startMs, withPosition) {
  const startIso = new Date(startMs).toISOString();
  const position = withPosition
    ? '<Position><LatitudeDegrees>45.123456</LatitudeDegrees><LongitudeDegrees>11.654321</LongitudeDegrees></Position>'
    : '';
  const track = '<Trackpoint><Time>' + startIso + '</Time>' + position +
    '<DistanceMeters>0</DistanceMeters><HeartRateBpm><Value>150</Value></HeartRateBpm></Trackpoint>' +
    '<Trackpoint><Time>' + new Date(startMs + 300000).toISOString() + '</Time><DistanceMeters>1000</DistanceMeters></Trackpoint>' +
    '<Trackpoint><Time>' + new Date(startMs + 600000).toISOString() + '</Time><DistanceMeters>2000</DistanceMeters></Trackpoint>';
  return '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Running"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2000</DistanceMeters>' +
    '<Track>' + track + '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
}

test('HTTP: meteo dell’attività con GPS, cache, staff, errori e attività senza traccia o data', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-weather-'));
  const shim = path.join(dir, 'weather-shim.js');
  const countFile = path.join(dir, 'weather-count.txt');
  const urlFile = path.join(dir, 'weather-url.txt');
  const statusFile = path.join(dir, 'weather-status.txt');
  fs.writeFileSync(shim, WEATHER_SHIM);
  const port = portPick();
  const pass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    TZ: 'Europe/Rome',
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    FC_QA_WEATHER_COUNT: countFile,
    FC_QA_WEATHER_URL: urlFile,
    FC_QA_WEATHER_STATUS: statusFile,
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async function () {
    try {
      await stop();
      fs.rmSync(dir, { recursive: true, force: true });
    } catch (error) {
      throw error;
    }
  });
  child = spawn(process.execPath, ['--require', shim, 'server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (attempt === 299) assert.fail('server non pronto');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const result = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(result.status, 200, 'login ' + user + ': ' + JSON.stringify(result.body).slice(0, 200));
    return result.body.token;
  }
  async function inviteAthlete(coach, name, user) {
    const invited = await request('POST', '/api/invites', coach, { name: name, user: user });
    assert.equal(invited.status, 200);
    const token = /invito=([A-Za-z0-9_-]+)/.exec(invited.body.url || '');
    assert.ok(token);
    const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await request('POST', '/api/invite/' + token[1], '', { password: athletePass })).status, 200);
    return { athleteId: invited.body.athleteId, token: await login(user, athletePass) };
  }

  const coach = await login('coach', pass);
  const suffix = crypto.randomBytes(3).toString('hex');
  const first = await inviteAthlete(coach, 'Atleta Meteo', 'meteo.' + suffix);
  const athlete = first.token;
  const athleteId = first.athleteId;
  const second = await inviteAthlete(coach, 'Altro Atleta', 'meteo2.' + suffix);

  /* Tre attività caricate: una con GPS e ora recenti, una senza posizione e una
     senza data/ora valide (trackpoint senza istante e Id non data). */
  const startMs = Date.now() - 2 * 86400000;
  const startDate = new Date(startMs).toISOString().slice(0, 10);
  const recent = new Date(startMs);
  recent.setUTCHours(8, 0, 0, 0);
  const withGps = await request('POST', '/api/upload-activity', athlete, { name: 'gps.tcx', content: tcxWithStart(recent.getTime(), true) });
  assert.equal(withGps.status, 200, JSON.stringify(withGps.body).slice(0, 200));
  const gpsActivity = (withGps.body.activities || []).find(function (act) { return act.gps; });
  assert.ok(gpsActivity, 'attività con posizione GPS');
  assert.equal(gpsActivity.startedAt, recent.toISOString());

  const noPos = await request('POST', '/api/upload-activity', athlete, { name: 'senza-gps.tcx', content: tcxWithStart(recent.getTime() + 3600000, false) });
  assert.equal(noPos.status, 200);
  const noGpsActivity = (noPos.body.activities || []).find(function (act) { return !act.gps; });
  assert.ok(noGpsActivity, 'attività senza GPS');

  const noDateTcx = '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Running"><Id>senza-data</Id>' +
    '<Lap><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2000</DistanceMeters><Track>' +
    '<Trackpoint><Position><LatitudeDegrees>45.5</LatitudeDegrees><LongitudeDegrees>11.2</LongitudeDegrees></Position><DistanceMeters>0</DistanceMeters></Trackpoint>' +
    '<Trackpoint><DistanceMeters>1000</DistanceMeters></Trackpoint>' +
    '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
  const noDate = await request('POST', '/api/upload-activity', athlete, { name: 'senza-data.tcx', content: noDateTcx });
  assert.equal(noDate.status, 200, JSON.stringify(noDate.body).slice(0, 200));
  const noDateActivity = (noDate.body.activities || []).find(function (act) { return act.gps && !act.startedAt; });
  assert.ok(noDateActivity, 'attività con GPS ma senza data');

  assert.equal((await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(gpsActivity.id))).status, 401,
    'senza sessione non si legge');
  assert.equal(fs.existsSync(countFile), false, 'senza sessione la fonte meteo non viene chiamata');

  const weatherCall = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(gpsActivity.id), athlete);
  assert.equal(weatherCall.status, 200, JSON.stringify(weatherCall.body).slice(0, 300));
  assert.equal(weatherCall.body.ok, true);
  assert.equal(weatherCall.body.available, true);
  assert.equal(weatherCall.body.source, 'Open-Meteo');
  assert.equal(weatherCall.body.weather.weather, 'parzialmente nuvoloso');
  assert.equal(weatherCall.body.weather.temperatureC, 7.4);
  assert.equal(weatherCall.body.weather.windKmh, 18.3);
  assert.equal(weatherCall.body.weather.windDirection, 'SO');
  assert.equal(weatherCall.body.weather.windDirectionDeg, 225);
  assert.equal(weatherCall.body.startedAt, recent.toISOString());
  const sentUrl = fs.readFileSync(urlFile, 'utf8');
  const sentParams = new URL(sentUrl).searchParams;
  assert.ok(sentUrl.indexOf('/v1/forecast?') > 0, 'data recente: previsione');
  assert.equal(sentParams.get('latitude'), '45.12');
  assert.equal(sentParams.get('longitude'), '11.65');
  assert.equal(sentParams.get('start_date'), startDate);
  assert.equal(sentParams.get('hourly'), 'temperature_2m,weather_code,wind_speed_10m,wind_direction_10m');
  assert.doesNotMatch(sentUrl, new RegExp(athleteId), 'nessun identificativo dell’atleta nella richiesta');
  assert.doesNotMatch(sentUrl, /heart|bpm|hr=/i, 'nessun dato di salute nella richiesta');

  /* La seconda chiamata usa la copia in memoria: la fonte non si richiama. */
  const again = await request('GET', '/api/activities/weather?actor=1&activityId=' + encodeURIComponent(gpsActivity.id), athlete);
  assert.equal(again.status, 200);
  assert.equal(again.body.weather.temperatureC, 7.4);
  assert.equal(fs.readFileSync(countFile, 'utf8'), '1', 'il meteo resta in cache');

  /* Senza traccia o senza data si dice cosa manca e la fonte non si chiama. */
  const missingGps = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(noGpsActivity.id), athlete);
  assert.equal(missingGps.status, 200);
  assert.equal(missingGps.body.available, false);
  assert.equal(missingGps.body.code, 'no-gps');
  assert.match(missingGps.body.message, /traccia GPS/);
  const missingDate = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(noDateActivity.id), athlete);
  assert.equal(missingDate.status, 200);
  assert.equal(missingDate.body.available, false);
  assert.equal(missingDate.body.code, 'no-date');
  assert.match(missingDate.body.message, /data dell’attività/);
  assert.equal(fs.readFileSync(countFile, 'utf8'), '1', 'le attività senza dati non chiamano la fonte');

  /* Proprietà: l’atleta non legge il meteo delle attività di un altro. */
  const otherWeather = await request('GET', '/api/activities/weather?athleteId=' + encodeURIComponent(athleteId) + '&activityId=' + encodeURIComponent(gpsActivity.id), second.token);
  assert.equal(otherWeather.status, 403);
  assert.equal(otherWeather.body.code, 'activity-own-athlete');
  const ownNotFound = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(gpsActivity.id), second.token);
  assert.equal(ownNotFound.status, 404);

  /* Lo staff legge lo stesso meteo (cached). */
  const coachWeather = await request('GET', '/api/activities/weather?athleteId=' + encodeURIComponent(athleteId) + '&activityId=' + encodeURIComponent(gpsActivity.id), coach);
  assert.equal(coachWeather.status, 200);
  assert.equal(coachWeather.body.available, true);
  assert.equal(coachWeather.body.weather.temperatureC, 7.4);

  /* Se la fonte non risponde, il codice lo dice e non resta in cache come valido. */
  fs.writeFileSync(statusFile, '500');
  const failed = await request('GET', '/api/activities/weather?athleteId=' + encodeURIComponent(athleteId) + '&activityId=' + encodeURIComponent(noGpsActivity.id), coach);
  assert.equal(failed.status, 200, 'senza GPS si risponde prima della fonte');
  /* Attività con GPS a un’altra ora per non usare la cache dell’attività precedente. */
  const otherHour = new Date(recent.getTime());
  otherHour.setUTCHours(9, 0, 0, 0);
  const uploadAgain = await request('POST', '/api/upload-activity', athlete, { name: 'gps2.tcx', content: tcxWithStart(otherHour.getTime(), true) });
  assert.equal(uploadAgain.status, 200);
  const otherActivity = (uploadAgain.body.activities || []).find(function (act) { return act.gps && act.startedAt === otherHour.toISOString(); });
  assert.ok(otherActivity);
  const providerError = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(otherActivity.id), athlete);
  assert.equal(providerError.status, 502);
  assert.equal(providerError.body.code, 'weather-provider');
  fs.writeFileSync(statusFile, '200');
  const recovered = await request('GET', '/api/activities/weather?activityId=' + encodeURIComponent(otherActivity.id), athlete);
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.available, true);
});
