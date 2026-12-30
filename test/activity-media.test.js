'use strict';

/* Foto e video allegati a un'attività: allegati protetti con la posizione GPS
   letta dal file (EXIF nelle foto JPEG, metadati ISO 6709 nei video), mostrati
   sulla mappa della traccia; visibili all'atleta e al suo staff e fuori dal
   piano alimentare. Prove pure, server vero con archivio temporaneo e
   collegamenti statici. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const media = require('../activity-media.js');
const integrations = require('../integrations.js');
const activityAnalysis = require('../activity-analysis.js');
const fieldcrypto = require('../fieldcrypto.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function rational(num, den) {
  const buf = Buffer.alloc(8);
  buf.writeUInt32LE(num >>> 0, 0);
  buf.writeUInt32LE(den >>> 0, 4);
  return buf;
}

function dmsParts(value) {
  const abs = Math.abs(Number(value));
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return [rational(deg, 1), rational(min, 1), rational(Math.round(sec * 10000), 10000)];
}

/* JPEG minimo con APP1 Exif e GPS: serve a provare il lettore senza foto vere. */
function exifJpeg(lat, lon, latRef, lonRef) {
  const ifd0Start = 8;
  const gpsStart = ifd0Start + 2 + 12 + 4;
  const gpsSize = 2 + 4 * 12 + 4;
  const dataStart = gpsStart + gpsSize;
  const latOff = dataStart;
  const lonOff = dataStart + 24;
  const tiff = Buffer.alloc(dataStart + 48);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(ifd0Start, 4);
  tiff.writeUInt16LE(1, ifd0Start);
  let entryAt = ifd0Start + 2;
  tiff.writeUInt16LE(0x8825, entryAt);
  tiff.writeUInt16LE(4, entryAt + 2);
  tiff.writeUInt32LE(1, entryAt + 4);
  tiff.writeUInt32LE(gpsStart, entryAt + 8);
  tiff.writeUInt32LE(0, ifd0Start + 2 + 12);
  let gpsAt = gpsStart;
  tiff.writeUInt16LE(4, gpsAt);
  gpsAt += 2;
  function entry(tag, type, count, writeValue) {
    tiff.writeUInt16LE(tag, gpsAt);
    tiff.writeUInt16LE(type, gpsAt + 2);
    tiff.writeUInt32LE(count, gpsAt + 4);
    writeValue(gpsAt + 8);
    gpsAt += 12;
  }
  entry(1, 2, 2, function (off) { tiff.write(String(latRef || 'N').charAt(0), off, 1, 'ascii'); tiff.writeUInt8(0, off + 1); });
  entry(2, 5, 3, function (off) { tiff.writeUInt32LE(latOff, off); });
  entry(3, 2, 2, function (off) { tiff.write(String(lonRef || 'E').charAt(0), off, 1, 'ascii'); tiff.writeUInt8(0, off + 1); });
  entry(4, 5, 3, function (off) { tiff.writeUInt32LE(lonOff, off); });
  tiff.writeUInt32LE(0, gpsAt);
  dmsParts(lat).forEach(function (buf, index) { buf.copy(tiff, latOff + index * 8); });
  dmsParts(lon).forEach(function (buf, index) { buf.copy(tiff, lonOff + index * 8); });
  const app1 = Buffer.alloc(2 + 6 + tiff.length);
  app1.writeUInt16BE(app1.length, 0);
  app1.write('Exif', 2, 'ascii');
  app1[6] = 0;
  app1[7] = 0;
  tiff.copy(app1, 8);
  return Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE1]), app1, Buffer.from([0xFF, 0xD9])]);
}

function tcxWithPositions() {
  const start = Date.parse('2026-12-20T08:00:00Z');
  let track = '';
  for (let i = 0; i < 3; i += 1) {
    const time = new Date(start + i * 300000).toISOString();
    const lat = (45 + i * 0.005).toFixed(6);
    const lon = (11 + i * 0.005).toFixed(6);
    track += '<Trackpoint><Time>' + time + '</Time>' +
      '<Position><LatitudeDegrees>' + lat + '</LatitudeDegrees><LongitudeDegrees>' + lon + '</LongitudeDegrees></Position>' +
      '<DistanceMeters>' + (i * 500) + '</DistanceMeters><AltitudeMeters>' + (300 + i * 10) + '</AltitudeMeters></Trackpoint>';
  }
  return '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Biking"><Id>2026-12-20T08:00:00Z</Id>' +
    '<Lap StartTime="2026-12-20T08:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters>' +
    '<Track>' + track + '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
}

test('formati foto e video, nomi e posizione validati', function () {
  assert.deepEqual(Object.keys(media.MEDIA_TYPES).sort(), ['image/heic', 'image/jpeg', 'image/png', 'video/mp4', 'video/quicktime', 'video/webm'].sort());
  assert.equal(media.typeOf('video/mp4').kind, 'video');
  assert.equal(media.typeOf('image/jpeg').kind, 'photo');
  assert.equal(media.mimeForFile('clip.MOV', ''), 'video/quicktime');
  assert.equal(media.mimeForFile('foto.jpg', 'application/octet-stream'), 'image/jpeg');
  assert.equal(media.mimeForFile('nota.txt', 'text/plain'), '');
  assert.equal(media.MAX_MEDIA_BYTES, 6 * 1024 * 1024);

  assert.match(media.cleanUpload({ name: 'giro.jpg', mime: 'image/jpeg' }).error, /attività/);
  assert.match(media.cleanUpload({ activityId: 'act1', name: 'nota.txt', mime: 'text/plain' }).error, /formato non ammesso/);
  assert.match(media.cleanUpload({ activityId: 'act1', name: 'giro.jpg', mime: 'image/jpeg', lat: 45 }).error, /latitudine e longitudine/);
  assert.match(media.cleanUpload({ activityId: 'act1', name: 'giro.jpg', mime: 'image/jpeg', lat: 95, lon: 11 }).error, /posizione non valida/);
  assert.match(media.cleanUpload({ activityId: 'act1', name: 'giro.jpg', mime: 'image/jpeg', lat: 45, lon: 200 }).error, /posizione non valida/);

  const photo = media.cleanUpload({ activityId: 'act1', name: 'Giro del Monte?.JPG', mime: 'image/jpeg', lat: '45.0123456', lon: '11.0456789' });
  assert.equal(photo.error, undefined);
  assert.equal(photo.media.name, 'Giro del Monte_.jpg');
  assert.equal(photo.media.mime, 'image/jpeg');
  assert.equal(photo.media.mediaKind, 'photo');
  assert.equal(photo.media.lat, 45.012346);
  assert.equal(photo.media.lon, 11.045679);

  const video = media.cleanUpload({ activityId: 'act2', name: 'clip.mov', mime: 'video/quicktime' });
  assert.equal(video.media.name, 'clip.mov');
  assert.equal(video.media.mediaKind, 'video');
  assert.equal(video.media.lat, null);
  assert.equal(video.media.lon, null);
});

test('la posizione si legge dall’EXIF delle foto JPEG e dai metadati dei video', function () {
  const jpeg = exifJpeg(45 + 4 / 60 + 30 / 3600, 11 + 7 / 60 + 15 / 3600, 'N', 'E');
  const gps = media.parseExifGps(jpeg);
  assert.ok(gps, 'coordinate EXIF lette');
  assert.ok(Math.abs(gps.lat - 45.075) < 0.00002, 'latitudine EXIF: ' + gps.lat);
  assert.ok(Math.abs(gps.lon - 11.120833) < 0.00002, 'longitudine EXIF: ' + gps.lon);
  const south = media.parseExifGps(exifJpeg(33.5, 70.25, 'S', 'W'));
  assert.ok(south && south.lat < 0 && south.lon < 0, 'S e W diventano negativi');
  assert.equal(media.parseExifGps(Buffer.from([0xFF, 0xD8, 0xFF, 0xD9])), null, 'JPEG senza EXIF');
  assert.equal(media.parseExifGps(Buffer.from('non una foto')), null);
  assert.equal(media.parseExifGps(null), null);

  const mov = Buffer.concat([
    Buffer.from('....moov....©xyz', 'latin1'),
    Buffer.from('+45.0711+007.6820/', 'latin1'),
    Buffer.from('....', 'latin1')
  ]);
  const videoGps = media.parseVideoGps(mov);
  assert.deepEqual(videoGps, { lat: 45.0711, lon: 7.682 });
  assert.equal(media.parseVideoGps(Buffer.from('video senza posizione')), null);
  assert.equal(media.parseVideoGps(Buffer.from('xyz +99.1+200.2/', 'latin1')), null, 'coordinate fuori scala scartate');

  assert.deepEqual(media.gpsFromBytes('image/jpeg', jpeg), gps);
  assert.deepEqual(media.gpsFromBytes('video/quicktime', mov), videoGps);
  assert.equal(media.gpsFromBytes('application/pdf', jpeg), null);
});

test('la mappa proietta traccia e punti dei file senza servizi esterni', function () {
  const activity = {
    id: 'act1',
    gps: { lat: 45.0, lon: 11.0 },
    samples: { t: [0, 60, 120], lat: [45.0, 45.005, 45.01], lon: [11.0, 11.005, 11.01] }
  };
  const list = [
    { id: 'm1', name: 'Prima <foto>', mediaKind: 'photo', lat: 45.004, lon: 11.006 },
    { id: 'm2', name: 'Senza punto', mediaKind: 'video', lat: null, lon: null },
    { id: 'm3', name: 'Video in cima', mediaKind: 'video', lat: 45.01, lon: 11.01 }
  ];
  const model = media.mapModel(activity, list);
  assert.equal(model.available, true);
  assert.equal(model.hasTrack, true);
  assert.equal(model.track.length, 3);
  assert.equal(model.markers.length, 2, 'solo i file con posizione entrano sulla mappa');
  assert.deepEqual(model.markers.map(function (row) { return row.number; }), [1, 3], 'il numero segue l’elenco dei file');
  model.track.concat(model.markers).forEach(function (point) {
    assert.ok(point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100, 'punto dentro la mappa');
  });
  const html = media.activityMapHtml(activity, list, { label: 'Mappa di prova' });
  assert.match(html, /class="activity-map"/);
  assert.match(html, /<polyline class="activity-map-track"/);
  assert.match(html, /data-x-media-open="m1"/);
  assert.match(html, /data-x-media-open="m3"/);
  assert.doesNotMatch(html, /data-x-media-open="m2"/);
  assert.match(html, /aria-label="Mappa di prova"/);
  assert.doesNotMatch(html, /<script|<style|style="/, 'la mappa non scrive stili né script');

  const soloMedia = media.mapModel({ id: 'act2' }, [{ id: 'm9', mediaKind: 'photo', lat: 45.5, lon: 11.2 }]);
  assert.equal(soloMedia.available, true);
  assert.equal(soloMedia.hasTrack, false);
  const soloHtml = media.activityMapHtml({ id: 'act2' }, [{ id: 'm9', mediaKind: 'photo', lat: 45.5, lon: 11.2 }]);
  assert.match(soloHtml, /Traccia GPS dell’attività non disponibile/);
  assert.match(soloHtml, /data-x-media-open="m9"/);

  const startOnly = media.mapModel({ id: 'act3', gps: { lat: 45, lon: 11 } }, []);
  assert.equal(startOnly.available, true);
  assert.equal(startOnly.hasTrack, false);
  assert.equal(startOnly.track.length, 1);

  assert.equal(media.mapModel({ id: 'act4' }, [{ id: 'm2', name: 'Senza punto', lat: null, lon: null }]).available, false, 'senza GPS né punti la mappa non esiste');
  assert.equal(media.activityMapHtml({ id: 'act4' }, [{ id: 'm2', name: 'Senza punto' }]), '');
});

test('i metadati pubblici escludono lo storage e filtrano per attività', function () {
  const athlete = {
    id: 'a1',
    attachments: [
      { id: 'a_1', kind: 'activity-media', activityId: 'act1', name: 'prima.jpg', mime: 'image/jpeg', bytes: 10, lat: 45.1, lon: 11.1, createdAt: 20, store: 'file', ref: 'a1/a_1.jpg', sha256: 'x' },
      { id: 'a_2', kind: 'progress-photo', name: 'progressi.jpg', mime: 'image/jpeg', bytes: 10, date: '2026-12-01', createdAt: 5 },
      { id: 'a_3', kind: 'activity-media', activityId: 'act1', name: 'dopo.mp4', mime: 'video/mp4', bytes: 20, createdAt: 10 },
      { id: 'a_4', kind: 'activity-media', activityId: 'altra', name: 'altra.jpg', mime: 'image/jpeg', bytes: 30, lat: 45, lon: 11, createdAt: 30 }
    ]
  };
  const list = media.listFor(athlete, 'act1');
  assert.deepEqual(list.map(function (row) { return row.id; }), ['a_3', 'a_1'], 'solo l’attività scelta, dalla più vecchia');
  const pub = list[1];
  assert.deepEqual(Object.keys(pub).sort(), ['activityId', 'bytes', 'createdAt', 'id', 'kind', 'lat', 'lon', 'mediaKind', 'mime', 'name'].sort());
  assert.equal(pub.lat, 45.1);
  assert.equal(pub.lon, 11.1);
  assert.equal(pub.mediaKind, 'photo');
  assert.equal(pub.ref, undefined);
  assert.equal(pub.store, undefined);
  assert.equal(pub.sha256, undefined);
  assert.equal(list[0].mediaKind, 'video');
  assert.equal(list[0].lat, null);
  assert.equal(media.pointLabel(45.123456, 11.654321), '45.1235, 11.6543');
  assert.equal(media.publicMeta({ id: 'x', kind: 'referto', name: 'referto.pdf' }), null);
});

test('la traccia TCX porta le coordinate e il nome e la posizione si sigillano a riposo', function () {
  const acts = integrations.parseTcx(tcxWithPositions());
  assert.equal(acts.length, 1);
  assert.ok(acts[0].samples && Array.isArray(acts[0].samples.lat) && Array.isArray(acts[0].samples.lon), 'la traccia porta latitudine e longitudine');
  assert.equal(acts[0].samples.lat.length, 3);
  assert.ok(Math.abs(acts[0].samples.lat[0] - 45) < 0.001);
  assert.ok(Math.abs(acts[0].samples.lon[2] - 11.01) < 0.001);
  assert.equal(acts[0].gps.lat, 45);

  const compressed = activityAnalysis.compressSamples([
    { t: 0, lat: 45.000001, lon: 11.000001 },
    { t: 60, lat: 45.000002, lon: 11.000002 }
  ]);
  assert.deepEqual(compressed.lat, [45.000001, 45.000002]);
  assert.equal(compressed.hr, undefined, 'un canale assente non compare');

  const state = {
    athletes: [{
      id: 'a1', name: 'Anna',
      attachments: [{ id: 'a_1', kind: 'activity-media', activityId: 'act1', name: 'giro.jpg', mime: 'image/jpeg', bytes: 10, lat: 46.654321, lon: 9.876543 }]
    }]
  };
  const env = { FC_SECRET_KEY: 'a'.repeat(64) };
  const sealed = fieldcrypto.sealState(state, env);
  const row = sealed.state.athletes[0].attachments[0];
  assert.equal(row.name, undefined);
  assert.equal(row.lat, undefined);
  assert.equal(row.lon, undefined);
  assert.ok(row.sealed_name && row.sealed_lat && row.sealed_lon, 'nome e coordinate sigillati');
  const opened = fieldcrypto.openState(JSON.parse(JSON.stringify(sealed.state)), env);
  assert.deepEqual(opened.state.athletes[0].attachments[0], state.athletes[0].attachments[0]);
});

test('HTTP: l’atleta allega foto e video protetti, lo staff li apre e il piano non cambia', { timeout: 180000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-activity-media-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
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
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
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
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }

  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  assert.ok(athleteA && athleteB, 'servono due atleti di esempio');
  const password = crypto.randomBytes(18).toString('hex');
  for (const athlete of [athleteA, athleteB]) {
    assert.equal((await request('POST', '/api/code', admin, { id: athlete.id, code: password })).status, 200);
  }
  const tokenA = await login(state.auth[athleteA.id].user, password);
  const tokenB = await login(state.auth[athleteB.id].user, password);

  /* L'attività arriva da un TCX con i punti GPS: la traccia ha le coordinate. */
  const uploaded = await request('POST', '/api/upload-activity', tokenA, { name: 'giro.tcx', content: tcxWithPositions() });
  assert.equal(uploaded.status, 200, JSON.stringify(uploaded.body).slice(0, 200));
  const activity = (uploaded.body.activities || []).find(function (row) { return row && row.samples && Array.isArray(row.samples.lat); });
  assert.ok(activity, 'attività con traccia e coordinate');
  const activityId = activity.id;
  assert.ok(activity.samples.lat.length >= 2);

  const planBefore = await request('GET', '/api/athlete/plan', tokenA);
  assert.equal(planBefore.status, 200);
  const foodBefore = await request('GET', '/api/food-log', tokenA);
  assert.equal(foodBefore.status, 200);

  const photoBytes = Buffer.from([0xFF, 0xD8, 0xFF, 0xD9, 10, 20, 30, 40, 50, 60]);
  const photo = await request('POST', '/api/activities/media', tokenA, {
    athleteId: athleteA.id, activityId: activityId, name: 'giro.jpg', mime: 'image/jpeg',
    data: photoBytes.toString('base64'), lat: 46.654321, lon: 9.876543
  });
  assert.equal(photo.status, 200, JSON.stringify(photo.body).slice(0, 200));
  assert.match(photo.body.media.id, /^a_/);
  assert.equal(photo.body.media.kind, 'activity-media');
  assert.equal(photo.body.media.mediaKind, 'photo');
  assert.equal(photo.body.media.activityId, activityId);
  assert.equal(photo.body.media.lat, 46.654321);
  assert.equal(photo.body.media.lon, 9.876543);
  assert.equal(photo.body.media.ref, undefined, 'nessun riferimento interno allo storage');
  assert.equal(photo.body.media.store, undefined);
  assert.equal(photo.body.media.sha256, undefined);
  assert.equal(photo.body.mediaList.length, 1);
  const photoId = photo.body.media.id;

  const videoBytes = Buffer.from('video-di-prova-qa', 'utf8');
  const video = await request('POST', '/api/activities/media', tokenA, {
    activityId: activityId, name: 'clip.mp4', mime: 'video/mp4', data: videoBytes.toString('base64')
  });
  assert.equal(video.status, 200, JSON.stringify(video.body).slice(0, 200));
  assert.equal(video.body.media.mediaKind, 'video');
  assert.equal(video.body.media.lat, null);
  assert.equal(video.body.media.lon, null);
  assert.equal(video.body.mediaList.length, 2);
  const videoId = video.body.media.id;

  /* Validazioni, ruoli e proprietà. */
  assert.equal((await request('POST', '/api/activities/media', '', { activityId: activityId, name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64') })).status, 401);
  assert.equal((await request('POST', '/api/activities/media', coach, { activityId: activityId, name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64') })).status, 403, 'lo staff non allega file');
  assert.equal((await request('POST', '/api/activities/media', tokenA, { activityId: activityId, name: 'x.txt', mime: 'text/plain', data: Buffer.from('x').toString('base64') })).status, 400);
  assert.equal((await request('POST', '/api/activities/media', tokenA, { activityId: activityId, name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64'), lat: 120, lon: 11 })).status, 400);
  assert.equal((await request('POST', '/api/activities/media', tokenA, { activityId: 'act_manca', name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64') })).status, 404);
  assert.equal((await request('POST', '/api/activities/media', tokenB, { athleteId: athleteA.id, activityId: activityId, name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64') })).status, 403, 'un altro atleta non scrive nelle attività di Anna');
  assert.equal((await request('POST', '/api/activities/media', tokenB, { activityId: activityId, name: 'x.jpg', mime: 'image/jpeg', data: photoBytes.toString('base64') })).status, 404, 'l’attività non è di Bruno');

  /* Stato: i metadati sono dell'atleta e visibili allo staff, mai a un altro atleta. */
  const coachState = (await request('GET', '/api/state', coach)).body;
  const rowA = coachState.athletes.find(function (row) { return row.id === athleteA.id; });
  const rowB = coachState.athletes.find(function (row) { return row.id === athleteB.id; });
  assert.ok(rowA.attachments.some(function (meta) { return meta.id === photoId && meta.kind === 'activity-media' && meta.activityId === activityId && meta.lat === 46.654321; }));
  assert.ok(rowA.attachments.some(function (meta) { return meta.id === videoId && meta.kind === 'activity-media' && meta.mime === 'video/mp4'; }));
  assert.equal((rowB.attachments || []).some(function (meta) { return meta.id === photoId || meta.id === videoId; }), false, 'l’altro atleta non vede gli allegati di Anna');
  const stateB = await request('GET', '/api/state', tokenB);
  assert.equal(((stateB.body.athletes[0] || {}).attachments || []).some(function (meta) { return meta.id === photoId; }), false);

  /* Allegati protetti: link firmato per atleta proprietario e staff, non per altri. */
  const linkA = await request('GET', '/api/attachments/' + photoId, tokenA);
  assert.equal(linkA.status, 200);
  assert.equal(linkA.body.url, '/api/attachments/' + photoId + '/raw');
  assert.equal(linkA.body.attachment.kind, 'activity-media');
  assert.equal(linkA.body.attachment.name, 'giro.jpg');
  assert.equal((await request('GET', '/api/attachments/' + photoId, tokenB)).status, 404, 'un altro atleta non apre l’allegato');
  assert.equal((await request('GET', '/api/attachments/' + photoId, coach)).status, 200, 'lo staff apre l’allegato protetto');
  assert.equal((await request('GET', '/api/attachments/' + photoId, '')).status, 401);
  assert.equal((await request('GET', '/api/attachments/a_inventato', tokenA)).status, 404);

  const rawResponse = await fetch(base + '/api/attachments/' + photoId + '/raw', { headers: { Authorization: 'Bearer ' + tokenA } });
  assert.equal(rawResponse.status, 200);
  const rawBytes = Buffer.from(await rawResponse.arrayBuffer());
  assert.deepEqual(rawBytes, photoBytes, 'il file scaricato è identico');
  assert.equal(rawResponse.headers.get('accept-ranges'), 'bytes');
  const rangeResponse = await fetch(base + '/api/attachments/' + photoId + '/raw', {
    headers: { Authorization: 'Bearer ' + tokenA, Range: 'bytes=0-2' }
  });
  assert.equal(rangeResponse.status, 206, 'il video si legge a pezzi');
  assert.equal(rangeResponse.headers.get('content-range'), 'bytes 0-2/' + photoBytes.length);
  assert.deepEqual(Buffer.from(await rangeResponse.arrayBuffer()), photoBytes.subarray(0, 3));
  const videoRaw = await fetch(base + '/api/attachments/' + videoId + '/raw', { headers: { Authorization: 'Bearer ' + tokenA } });
  assert.equal(videoRaw.status, 200);
  assert.equal(videoRaw.headers.get('content-type'), 'video/mp4');
  assert.deepEqual(Buffer.from(await videoRaw.arrayBuffer()), videoBytes);
  const foreignRaw = await fetch(base + '/api/attachments/' + photoId + '/raw', { headers: { Authorization: 'Bearer ' + tokenB } });
  assert.equal(foreignRaw.status, 404);

  /* Su disco i byte stanno nell'allegato e nell'archivio nome e coordinate sono cifrati. */
  assert.ok(fs.existsSync(path.join(directory, 'attachments', athleteA.id, photoId + '.jpg')), 'file salvato come allegato protetto');
  const disk = (function () { try { return fs.readFileSync(path.join(directory, 'state.json'), 'utf8'); } catch (_) { return ''; } })();
  assert.ok(disk.length > 0, 'archivio scritto su disco');
  assert.equal(disk.includes('giro.jpg'), false, 'il nome del file resta cifrato nell’archivio');
  assert.equal(disk.includes('clip.mp4'), false);
  assert.equal(disk.includes('46.654321'), false, 'la posizione resta cifrata nell’archivio');
  assert.equal(disk.includes('9.876543'), false);

  /* Il piano alimentare e il diario non cambiano. */
  const planAfter = await request('GET', '/api/athlete/plan', tokenA);
  assert.equal(planAfter.status, 200);
  assert.equal(JSON.stringify(planAfter.body), JSON.stringify(planBefore.body), 'il piano alimentare non cambia');
  const foodAfter = await request('GET', '/api/food-log', tokenA);
  assert.deepEqual(foodAfter.body.logs, foodBefore.body.logs, 'il diario alimentare non cambia');
});

test('statico: modulo, rotta, allegati, mappa, collegamenti e documenti', function () {
  const server = read('server.js');
  const html = read('index.html');
  const sw = read('sw.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  const extras = read('extras.js');
  const css = read('app.css');
  const attachments = read('attachments.js');
  const cryptoBook = read('fieldcrypto.js');
  const models = read('activity-media.js');

  assert.ok(html.indexOf('activity-media.js?v=') > 0 && html.indexOf('activity-media.js?v=') < html.indexOf('app.js?v='), 'activity-media.js si carica prima di app.js');
  assert.match(sw, /'\/activity-media\.js'/);
  assert.match(docker, /activity-weather\.js activity-media\.js/);
  assert.ok(pkg.scripts.check.includes('activity-media.js'));
  assert.match(server, /require\('\.\/activity-media\.js'\)/);
  assert.match(server, /'\/activity-media\.js': \['activity-media\.js'/);
  assert.match(server, /pathname === '\/api\/activities\/media' && req\.method === 'POST'/);
  assert.match(server, /activity\.media/);
  assert.match(server, /readBody[\s\S]*10 \* 1024 \* 1024/);
  assert.match(read('server.js'), /media-src 'self' https:/);
  assert.match(attachments, /'video\/mp4': 'mp4'/);
  assert.match(attachments, /'video\/quicktime': 'mov'/);
  assert.match(attachments, /'video\/webm': 'webm'/);
  assert.match(cryptoBook, /attachments: \['name', 'date', 'note', 'lat', 'lon'\]/);
  assert.match(models, /function parseExifGps\(/);
  assert.match(models, /function parseVideoGps\(/);
  assert.match(models, /function mapModel\(/);
  assert.match(models, /function activityMapHtml\(/);
  assert.match(read('activity-analysis.js'), /'lat', 'lon'/);
  assert.match(read('integrations.js'), /lat: pointGps \? pointGps\.lat : null/);

  assert.match(extras, /function activityMediaCard\(a, activity\)/);
  assert.match(extras, /activityMediaCard\(a, selected\) \+/);
  assert.match(extras, /activityMediaCard\(athlete, activity\) \+/);
  assert.match(extras, /function readActivityMediaFile\(/);
  assert.match(extras, /function saveActivityMedia\(/);
  assert.match(extras, /function openActivityMedia\(/);
  assert.match(extras, /data-x-media-file="1"/);
  assert.match(extras, /data-x-media-save="1"/);
  assert.match(extras, /data-x-media-open="'/);
  assert.match(extras, /api\('POST', '\/api\/activities\/media'/);
  assert.match(extras, /Allegato protetto: lo vedono l’atleta e il suo staff/);
  assert.match(extras, /Non entra nel piano alimentare/);
  assert.match(css, /\.activity-map\{/);
  assert.match(css, /\.activity-map-track\{/);
  assert.match(css, /\.activity-media-row\{/);

  assert.match(read('README.md'), /foto e video.*attivit|attivit.*foto e video/i);
  assert.match(read('PRIVACY.md'), /foto e video.*attivit|attivit.*foto e video/i);
  assert.match(read('Docs/API.md'), /\/api\/activities\/media/);
  assert.match(read('Docs/GUIDA-COACH.md'), /foto e video|foto o video/i);
  assert.match(read('Docs/ADMIN.md'), /\/api\/activities\/media|foto e video delle attività/i);
  assert.match(read('audit/MATRIX.md'), /\/api\/activities\/media/);
  const version = pkg.version;
  const escVersion = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + escVersion));
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(escVersion));
  assert.match(read('audit/STATE.md'), new RegExp(escVersion));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(escVersion));
  assert.match(read('WORKLOG.md'), new RegExp(escVersion));
});
