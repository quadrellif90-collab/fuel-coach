'use strict';

/* Segmenti personali e record sui percorsi: dal tratto di una traccia GPS si
   crea un segmento dell'atleta; i tempi sullo stesso percorso danno miglior
   tempo, storico e heatmap delle uscite. Visibili all'atleta e al suo staff,
   senza classifiche pubbliche. Prove pure, server vero con archivio temporaneo
   e collegamenti statici. */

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
const segments = require('../segments.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function lineActivity(id, date, name, options) {
  const opts = options || {};
  const count = opts.count || 6;
  const stepSec = opts.stepSec || 60;
  const startLat = opts.startLat == null ? 45 : opts.startLat;
  const startLon = opts.startLon == null ? 11 : opts.startLon;
  const reverse = opts.reverse === true;
  const withDistance = opts.distance !== false;
  const samples = { t: [], lat: [], lon: [] };
  if (withDistance) samples.distance = [];
  for (let i = 0; i < count; i += 1) {
    const source = reverse ? count - 1 - i : i;
    samples.t.push(i * stepSec);
    samples.lat.push(Number((startLat + source * 0.002).toFixed(6)));
    samples.lon.push(Number((startLon + source * 0.0005).toFixed(6)));
    if (withDistance) samples.distance.push(Number((source * 0.25).toFixed(2)));
  }
  return { id: id, date: date, name: name, sport: 'ciclismo', samples: samples };
}

function buildSegment() {
  const source = lineActivity('act-src', '2026-12-20', 'Giro di partenza');
  const cleaned = segments.cleanSegment({ name: 'Salita di prova', activity: source, from: 0.25, to: 0.75 });
  assert.equal(cleaned.error, undefined, cleaned.error || '');
  return { segment: Object.assign({ id: 'seg_1', createdAt: 1000 }, cleaned.segment), source: source };
}

test('il segmento nasce da un tratto della traccia GPS e viene validato', function () {
  const source = lineActivity('act-src', '2026-12-20', 'Giro di partenza');
  const range = segments.rangeFor(source);
  assert.deepEqual(range, { unit: 'km', max: 1.25 });
  assert.equal(segments.eligibleActivities([source, { id: 'no-gps', samples: { t: [0, 10], lat: [null, null], lon: [null, null] } }]).length, 1);

  assert.match(segments.cleanSegment({ name: 'x', activity: { id: 'a' } }).error, /traccia GPS/);
  assert.match(segments.cleanSegment({ name: '', activity: source, from: 0, to: 0.5 }).error, /nome/);
  assert.match(segments.cleanSegment({ name: 'x', activity: source, from: 0.5 }).error, /dove inizia/);
  assert.match(segments.cleanSegment({ name: 'x', activity: source, from: -1, to: 0.5 }).error, /prima dell’inizio/);
  assert.match(segments.cleanSegment({ name: 'x', activity: source, from: 0.6, to: 0.5 }).error, /dopo quello di partenza/);
  assert.match(segments.cleanSegment({ name: 'x', activity: source, from: 0.25, to: 5 }).error, /esce dalla traccia/);

  const cleaned = segments.cleanSegment({ name: '  Salita   di prova  ', activity: source, from: 0.25, to: 0.75 });
  assert.equal(cleaned.error, undefined);
  assert.equal(cleaned.segment.name, 'Salita di prova');
  assert.equal(cleaned.segment.activityId, 'act-src');
  assert.equal(cleaned.segment.activityDate, '2026-12-20');
  assert.equal(cleaned.segment.distanceM, 500);
  assert.equal(cleaned.segment.toleranceM, segments.TOLERANCE_M);
  assert.ok(cleaned.segment.points.length >= 2 && cleaned.segment.points.length <= segments.MAX_ROUTE_POINTS);
  assert.ok(Math.abs(cleaned.segment.points[0].lat - 45.002) < 0.00001, 'il segmento parte dal punto giusto della traccia');
  assert.ok(Math.abs(cleaned.segment.points[cleaned.segment.points.length - 1].lat - 45.006) < 0.00001, 'e finisce al punto giusto');

  /* Senza distanza nella traccia si sceglie in minuti e la lunghezza si misura sul percorso. */
  const timeOnly = lineActivity('act-time', '2026-12-20', 'Solo tempi', { distance: false, stepSec: 60 });
  assert.deepEqual(segments.rangeFor(timeOnly), { unit: 'min', max: 5 });
  const fromTime = segments.cleanSegment({ name: 'Tratto a tempo', activity: timeOnly, from: 1, to: 3 });
  assert.equal(fromTime.error, undefined);
  assert.ok(fromTime.segment.distanceM > 100, 'distanza misurata lungo il percorso');
  assert.ok(fromTime.segment.points.length >= 2);
});

test('i tempi sullo stesso percorso danno miglior tempo, storico e nessun doppione', function () {
  const built = buildSegment();
  const fast = lineActivity('act-fast', '2026-12-22', 'Giro veloce', { stepSec: 30 });
  const slow = lineActivity('act-slow', '2026-12-21', 'Giro lento', { stepSec: 60 });
  const reverse = lineActivity('act-rev', '2026-12-23', 'Giro al contrario', { stepSec: 30, reverse: true });
  const far = lineActivity('act-far', '2026-12-24', 'Altro posto', { startLat: 46, startLon: 12, stepSec: 30 });
  const report = segments.compute({ segments: [built.segment], activities: [built.source, slow, fast, reverse, far] });
  assert.equal(report.readOnly, true);
  assert.equal(report.count, 1);
  const row = report.segments[0];
  assert.equal(row.id, 'seg_1');
  assert.equal(row.name, 'Salita di prova');
  assert.equal(row.distanceM, 500);
  assert.equal(row.count, 3, 'le uscite sullo stesso percorso: sorgente, veloce e lenta');
  assert.equal(row.best.activityId, 'act-fast');
  assert.ok(Math.abs(row.best.seconds - 60) < 0.5, 'miglior tempo ' + row.best.seconds);
  assert.ok(Math.abs(row.best.speedKmh - 30) < 0.5, 'velocità del miglior tempo ' + row.best.speedKmh);
  assert.deepEqual(row.history.map(function (item) { return item.activityId; }), ['act-fast', 'act-slow', 'act-src']);
  const slowRow = row.history.find(function (item) { return item.activityId === 'act-slow'; });
  assert.ok(slowRow && Math.abs(slowRow.seconds - 120) < 0.5, 'storico del giro lento ' + (slowRow && slowRow.seconds));
  assert.equal(row.history.some(function (item) { return item.activityId === 'act-rev'; }), false, 'il percorso al contrario non entra');
  assert.equal(row.history.some(function (item) { return item.activityId === 'act-far'; }), false, 'un giro altrove non entra');

  /* La tolleranza accetta una traccia spostata di poco, non una lontana. */
  const shifted = lineActivity('act-shift', '2026-12-25', 'Poco spostata', { stepSec: 30, startLon: 11 + 0.00025 });
  assert.ok(segments.matchTrack(built.segment, shifted), '20 metri di scarto restano dentro la tolleranza');
  const sideways = lineActivity('act-side', '2026-12-25', 'Troppo lontana', { stepSec: 30, startLon: 11.001 });
  assert.equal(segments.matchTrack(built.segment, sideways), null);

  /* Senza traccia GPS il report lo dice e non inventa tempi. */
  const empty = segments.compute({ segments: [built.segment], activities: [{ id: 'solo-riepilogo', date: '2026-12-20' }] });
  assert.equal(empty.segments[0].best, null);
  assert.equal(empty.segments[0].count, 0);
  assert.match(empty.missing[0].text, /traccia GPS/);
});

test('la heatmap delle uscite conta le attività distinte per cella', function () {
  const built = buildSegment();
  const first = lineActivity('act-1', '2026-12-21', 'Uscita 1', { stepSec: 60 });
  const second = lineActivity('act-2', '2026-12-22', 'Uscita 2', { stepSec: 45 });
  const far = lineActivity('act-far', '2026-12-23', 'Lontana', { startLat: 46, startLon: 12, stepSec: 45 });
  const model = segments.heatmapModel(built.segment, [first, second, far]);
  assert.equal(model.available, true);
  assert.equal(model.cols, segments.HEAT_COLS);
  assert.equal(model.rows, segments.HEAT_ROWS);
  assert.equal(model.cells.length, segments.HEAT_COLS * segments.HEAT_ROWS);
  assert.equal(model.outings, 2, 'solo le uscite nel riquadro del segmento');
  assert.ok(model.max >= 1);
  const busy = model.cells.filter(function (cell) { return cell.count > 0; });
  assert.ok(busy.length >= 2, 'il passaggio accende più di una cella');
  busy.forEach(function (cell) {
    assert.ok(cell.count <= 2);
    assert.ok(cell.level >= 1 && cell.level <= 4);
  });

  const html = segments.heatmapHtml(built.segment, [first, second], { label: 'Heatmap di prova' });
  assert.match(html, /class="segments-heat"/);
  assert.match(html, /segments-heat-cell/);
  assert.match(html, /segments-heat-4/);
  assert.match(html, /aria-label="Heatmap di prova"/);
  assert.match(html, /Uscite nel riquadro: 2/);
  assert.doesNotMatch(html, /<script|<style|style="/);

  const none = segments.heatmapModel(built.segment, []);
  assert.equal(none.available, true);
  assert.equal(none.max, 0);
  assert.equal(none.outings, 0);
  assert.match(segments.heatmapHtml(built.segment, []), /Nessuna uscita registrata/);
  assert.equal(segments.heatmapModel({ id: 'x', points: [] }, [first]).available, false);
});

test('il riquadro dei segmenti mostra percorso, miglior tempo, storico e comandi', function () {
  const built = buildSegment();
  const fast = lineActivity('act-fast', '2026-12-22', 'Giro veloce', { stepSec: 30 });
  const slow = lineActivity('act-slow', '2026-12-21', 'Giro lento', { stepSec: 60 });
  const report = segments.compute({ segments: [built.segment], activities: [fast, slow] });
  assert.equal(segments.formatDuration(60), '1:00');
  assert.equal(segments.formatDuration(3661), '1:01:01');
  assert.equal(segments.formatDistance(500), '500 m');
  assert.equal(segments.formatDistance(2500), '2.5 km');

  const html = segments.segmentsHtml(report, {
    athleteId: 'ath_1',
    dateLabel: function (iso) { return 'il ' + iso; },
    activities: [fast, slow],
    canDelete: true
  });
  assert.match(html, /Salita di prova/);
  assert.match(html, /Miglior tempo 1:00/);
  assert.match(html, /30 km\/h/);
  assert.match(html, /Storico dei passaggi/);
  assert.match(html, /2:00/);
  assert.match(html, /miglior tempo/);
  assert.match(html, /segments-route-line/);
  assert.match(html, /segments-heat-svg/);
  assert.match(html, /data-x-segment-del="seg_1" data-x-segment-athlete="ath_1"/);
  assert.doesNotMatch(html, /<script|<style|style="/);

  const staffView = segments.segmentsHtml(report, { athleteId: 'ath_1', activities: [fast, slow], canDelete: false });
  assert.doesNotMatch(staffView, /data-x-segment-del/);
  assert.match(staffView, /Salita di prova/);

  const empty = segments.segmentsHtml(segments.compute({ segments: [], activities: [] }), { athleteId: 'ath_1', canDelete: true });
  assert.match(empty, /Nessun segmento personale/);
  assert.match(segments.segmentsHtml(segments.compute({ segments: [], activities: [] }), { canDelete: false }), /non ha ancora creato segmenti/);

  const nasty = segments.compute({
    segments: [Object.assign({}, built.segment, { name: '<b>Percorso</b>' })],
    activities: [fast]
  });
  const escaped = segments.segmentsHtml(nasty, { athleteId: 'a"1', canDelete: true, activities: [fast] });
  assert.match(escaped, /&lt;b&gt;Percorso&lt;\/b&gt;/);
  assert.match(escaped, /data-x-segment-athlete="a&quot;1"/);
  assert.equal(segments.segmentsHtml(null), '');
});

function tcxTrack(startIso, count, stepSeconds, options) {
  const opts = options || {};
  const start = Date.parse(startIso);
  let track = '';
  for (let i = 0; i < count; i += 1) {
    const time = new Date(start + i * stepSeconds * 1000).toISOString();
    const distance = i * 250;
    const position = opts.noGps
      ? ''
      : '<Position><LatitudeDegrees>' + (45 + i * 0.002).toFixed(6) + '</LatitudeDegrees>' +
        '<LongitudeDegrees>' + (11 + i * 0.0005).toFixed(6) + '</LongitudeDegrees></Position>';
    track += '<Trackpoint><Time>' + time + '</Time>' + position +
      '<DistanceMeters>' + distance + '</DistanceMeters><AltitudeMeters>300</AltitudeMeters></Trackpoint>';
  }
  const total = (count - 1) * stepSeconds;
  const meters = (count - 1) * 250;
  return '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Biking"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>' + total + '</TotalTimeSeconds>' +
    '<DistanceMeters>' + meters + '</DistanceMeters><Track>' + track + '</Track></Lap>' +
    '</Activity></Activities></TrainingCenterDatabase>';
}

test('HTTP: l’atleta crea e confronta segmenti personali, lo staff li vede e gli altri no', { timeout: 180000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-segments-'));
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
  async function upload(token, xml, name) {
    const answer = await request('POST', '/api/upload-activity', token, { name: name || 'giro.tcx', content: xml });
    assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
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

  /* Due uscite sulla stessa traccia: una lenta e una veloce. */
  const slowXml = tcxTrack('2026-12-20T08:00:00Z', 6, 60);
  const fastXml = tcxTrack('2026-12-21T08:00:00Z', 6, 30);
  const slowUpload = await upload(tokenA, slowXml);
  const slowActivity = (slowUpload.activities || []).find(function (row) {
    return row && String(row.id) === 'tcx_2026-12-20T08:00:00Z';
  });
  assert.ok(slowActivity, 'attività lenta importata');
  const fastUpload = await upload(tokenA, fastXml);
  const fastActivity = (fastUpload.activities || []).find(function (row) {
    return row && String(row.id) === 'tcx_2026-12-21T08:00:00Z';
  });
  assert.ok(fastActivity, 'attività veloce importata');
  const noGpsUpload = await upload(tokenA, tcxTrack('2026-12-22T08:00:00Z', 4, 60, { noGps: true }));
  const noGpsActivity = (noGpsUpload.activities || []).find(function (row) {
    return row && String(row.id) === 'tcx_2026-12-22T08:00:00Z';
  });
  assert.ok(noGpsActivity && (!noGpsActivity.samples || !Array.isArray(noGpsActivity.samples.lat)));

  const planBefore = await request('GET', '/api/athlete/plan', tokenA);
  assert.equal(planBefore.status, 200);
  const foodBefore = await request('GET', '/api/food-log', tokenA);
  assert.equal(foodBefore.status, 200);

  /* Creazione: solo l'atleta, sulla propria attività e su un tratto valido. */
  const payload = { athleteId: athleteA.id, activityId: slowActivity.id, name: 'Percorso di prova', from: 0.25, to: 0.75 };
  assert.equal((await request('POST', '/api/segments', '', payload)).status, 401);
  assert.equal((await request('POST', '/api/segments', coach, { activityId: slowActivity.id, name: 'x', from: 0.25, to: 0.75 })).status, 403, 'lo staff non crea segmenti');
  assert.equal((await request('POST', '/api/segments', tokenB, payload)).status, 403, 'un altro atleta non scrive sul profilo di Anna');
  assert.equal((await request('POST', '/api/segments', tokenB, { activityId: slowActivity.id, name: 'x', from: 0.25, to: 0.75 })).status, 404, 'l’attività non è di Bruno');
  assert.equal((await request('POST', '/api/segments', tokenA, { activityId: slowActivity.id, name: '', from: 0.25, to: 0.75 })).status, 400, 'nome obbligatorio');
  assert.equal((await request('POST', '/api/segments', tokenA, { activityId: slowActivity.id, name: 'x', from: 0.75, to: 0.25 })).status, 400);
  assert.equal((await request('POST', '/api/segments', tokenA, { activityId: slowActivity.id, name: 'x', from: 0.25, to: 9 })).status, 400);
  assert.equal((await request('POST', '/api/segments', tokenA, { activityId: noGpsActivity.id, name: 'x', from: 0.1, to: 0.3 })).status, 400, 'senza traccia GPS non nasce un segmento');
  assert.equal((await request('POST', '/api/segments', tokenA, { activityId: 'act_manca', name: 'x', from: 0, to: 0.5 })).status, 404);

  const created = await request('POST', '/api/segments', tokenA, payload);
  assert.equal(created.status, 200, JSON.stringify(created.body).slice(0, 200));
  assert.match(created.body.segment.id, /^seg_/);
  assert.equal(created.body.segment.name, 'Percorso di prova');
  assert.ok(created.body.segment.distanceM >= 450 && created.body.segment.distanceM <= 550, 'distanza dal tratto scelto: ' + created.body.segment.distanceM);
  const segmentId = created.body.segment.id;
  const row = (created.body.report.segments || []).find(function (item) { return item.id === segmentId; });
  assert.ok(row, 'il report riporta il segmento creato');
  assert.equal(row.count, 2, 'due passaggi sullo stesso percorso');
  assert.equal(row.best.activityId, fastActivity.id);
  assert.ok(Math.abs(row.best.seconds - 60) < 1, 'miglior tempo ' + row.best.seconds);
  assert.equal(row.history.length, 2);
  const slowRow = row.history.find(function (item) { return item.activityId === slowActivity.id; });
  assert.ok(slowRow && Math.abs(slowRow.seconds - 120) < 1, 'storico del passaggio lento');

  /* Heatmap calcolata dalle attività dell'atleta. */
  const heat = segments.heatmapModel(row, [slowActivity, fastActivity]);
  assert.equal(heat.available, true);
  assert.equal(heat.outings, 2);

  /* Su disco il nome e il percorso del segmento restano sigillati. */
  const disk = (function () { try { return fs.readFileSync(path.join(directory, 'state.json'), 'utf8'); } catch (_) { return ''; } })();
  assert.ok(disk.length > 0, 'archivio scritto su disco');
  assert.equal(disk.includes('Percorso di prova'), false, 'il nome del segmento resta cifrato nell’archivio');

  /* Lettura: l'atleta vede i propri, lo staff li vede, un altro atleta no. */
  const own = await request('GET', '/api/segments', tokenA);
  assert.equal(own.status, 200);
  assert.equal(own.body.segments.length, 1);
  assert.equal(own.body.segments[0].id, segmentId);
  assert.equal((await request('GET', '/api/segments', tokenA, null)).body.segments.length, 1);
  assert.equal((await request('GET', '/api/segments?athleteId=' + encodeURIComponent(athleteA.id), tokenA)).status, 200);
  assert.equal((await request('GET', '/api/segments?athleteId=' + encodeURIComponent(athleteB.id), tokenA)).status, 403, 'un altro atleta resta fuori');
  const staffRead = await request('GET', '/api/segments?athleteId=' + encodeURIComponent(athleteA.id), coach);
  assert.equal(staffRead.status, 200);
  assert.equal(staffRead.body.segments[0].name, 'Percorso di prova');
  assert.equal((await request('GET', '/api/segments', coach)).status, 400, 'lo staff indica l’atleta');
  assert.equal((await request('GET', '/api/segments', tokenB)).body.segments.length, 0, 'Bruno non vede i segmenti di Anna');
  assert.equal((await request('GET', '/api/segments?athleteId=' + encodeURIComponent(athleteA.id), tokenB)).status, 403);

  /* Stato: i segmenti stanno nell'atleta e sono visibili allo staff, mai a un altro atleta. */
  const coachState = (await request('GET', '/api/state', coach)).body;
  const stateA = coachState.athletes.find(function (item) { return item.id === athleteA.id; });
  const stateB = coachState.athletes.find(function (item) { return item.id === athleteB.id; });
  assert.ok(Array.isArray(stateA.segments) && stateA.segments.some(function (item) { return item.id === segmentId; }), 'segmenti visibili allo staff');
  assert.equal((stateB.segments || []).some(function (item) { return item.id === segmentId; }), false);
  const ownState = (await request('GET', '/api/state', tokenB)).body;
  assert.equal(((ownState.athletes[0] || {}).segments || []).some(function (item) { return item.id === segmentId; }), false, 'l’altro atleta non vede i segmenti di Anna');

  /* Lo staff non salva segmenti né li elimina; l'atleta elimina solo i propri. */
  assert.equal((await request('DELETE', '/api/segments', coach, { athleteId: athleteA.id, id: segmentId })).status, 403);
  assert.equal((await request('DELETE', '/api/segments', tokenB, { athleteId: athleteA.id, id: segmentId })).status, 403);
  assert.equal((await request('DELETE', '/api/segments', tokenB, { id: segmentId })).status, 404, 'Bruno non elimina il segmento di Anna');
  assert.equal((await request('DELETE', '/api/segments', tokenA, { id: 'seg_inventato' })).status, 404);

  /* Il piano alimentare e il diario non cambiano. */
  const planAfter = await request('GET', '/api/athlete/plan', tokenA);
  assert.equal(planAfter.status, 200);
  assert.equal(JSON.stringify(planAfter.body), JSON.stringify(planBefore.body), 'il piano alimentare non cambia');
  const foodAfter = await request('GET', '/api/food-log', tokenA);
  assert.deepEqual(foodAfter.body.logs, foodBefore.body.logs, 'il diario alimentare non cambia');

  const removed = await request('DELETE', '/api/segments', tokenA, { athleteId: athleteA.id, id: segmentId });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.removed, segmentId);
  assert.equal(removed.body.report.segments.length, 0);
  const afterDelete = await request('GET', '/api/segments', tokenA);
  assert.equal(afterDelete.body.segments.length, 0);
  const coachAfter = (await request('GET', '/api/state', coach)).body;
  const stateAAfter = coachAfter.athletes.find(function (item) { return item.id === athleteA.id; });
  assert.equal((stateAAfter.segments || []).some(function (item) { return item.id === segmentId; }), false, 'il segmento eliminato sparisce anche allo staff');
});

test('statico: modulo, rotta, riquadro, stili e documenti', function () {
  const server = read('server.js');
  const html = read('index.html');
  const sw = read('sw.js');
  const docker = read('Dockerfile');
  const pkg = JSON.parse(read('package.json'));
  const extras = read('extras.js');
  const css = read('app.css');
  const models = read('segments.js');

  assert.ok(html.indexOf('segments.js?v=') > 0 && html.indexOf('segments.js?v=') < html.indexOf('app.js?v='), 'segments.js si carica prima di app.js');
  assert.match(sw, /'\/segments\.js'/);
  assert.match(docker, /activity-media\.js segments\.js/);
  assert.ok(pkg.scripts.check.includes('segments.js'));
  assert.match(server, /require\('\.\/segments\.js'\)/);
  assert.match(server, /'\/segments\.js': \['segments\.js'/);
  assert.match(server, /pathname === '\/api\/segments' && req\.method === 'GET'/);
  assert.match(server, /pathname === '\/api\/segments' && req\.method === 'POST'/);
  assert.match(server, /pathname === '\/api\/segments' && req\.method === 'DELETE'/);
  assert.match(server, /segment\.create/);
  assert.match(server, /segment\.delete/);
  assert.match(read('fieldcrypto.js'), /segments: \['name', 'points'\]/);
  assert.match(models, /function cleanSegment\(/);
  assert.match(models, /function matchTrack\(/);
  assert.match(models, /function compute\(/);
  assert.match(models, /function heatmapModel\(/);
  assert.match(models, /function heatmapHtml\(/);
  assert.match(models, /function segmentsHtml\(/);

  assert.match(extras, /function segmentsCard\(a\)/);
  assert.match(extras, /bestEffortsCard\(a\) \+\s*segmentsCard\(a\)/);
  const tabAllenamenti = extras.slice(extras.indexOf('  function tabAllenamenti(a) {'), extras.indexOf('  /* Segmenti personali e record sui percorsi'));
  assert.match(tabAllenamenti, /segmentsCard\(a\)/, 'la scheda Allenamenti dell’atleta mostra i segmenti');
  const coachActivities = extras.slice(extras.indexOf('  function coachActivities(a) {'), extras.indexOf('  /* Commento del coach su un singolo pasto'));
  assert.match(coachActivities, /segmentsCard\(a\)/, 'la scheda Allenamenti del coach mostra i segmenti');
  assert.match(extras, /function saveSegment\(/);
  assert.match(extras, /function deleteSegment\(/);
  assert.match(extras, /function segmentsActivityChanged\(/);
  assert.match(extras, /api\('POST', '\/api\/segments'/);
  assert.match(extras, /api\('DELETE', '\/api\/segments'/);
  assert.match(extras, /data-x-segment-save="1"/);
  assert.match(extras, /data-x-segment-activity="1"/);
  assert.match(extras, /data-x-segment-activity'\)\) \{ segmentsActivityChanged\(t\); return; \}/);

  assert.match(css, /\.segments-create\{/);
  assert.match(css, /\.segments-route-line\{/);
  assert.match(css, /\.segments-heat-cell\{/);
  assert.match(css, /\.segments-heat-4\{/);
  assert.match(css, /\.segments-attempt-best b\{/);

  assert.match(read('README.md'), /segmenti.*percors|percors.*segmenti/i);
  assert.match(read('PRIVACY.md'), /segmenti.*percors|percors.*segmenti/i);
  assert.match(read('Docs/API.md'), /\/api\/segments/);
  assert.match(read('Docs/GUIDA-COACH.md'), /segmenti.*percors|percors.*segmenti/i);
  assert.match(read('Docs/ADMIN.md'), /\/api\/segments|segmenti personali/i);
  assert.match(read('audit/MATRIX.md'), /\/api\/segments/);
  const version = pkg.version;
  const escVersion = version.replace(/\./g, '\\.');
  assert.match(read('CHANGELOG.md'), new RegExp('## ' + escVersion));
  assert.match(read('Docs/AGENT-HANDOFF.md'), new RegExp(escVersion));
  assert.match(read('audit/STATE.md'), new RegExp(escVersion));
  assert.match(read('Docs/MASTER-ROADMAP.md'), new RegExp(escVersion));
  assert.match(read('WORKLOG.md'), new RegExp(escVersion));
});
