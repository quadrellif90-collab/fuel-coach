'use strict';

/* Correzione dei picchi di FC e GPS: rotta HTTP con il server vero e archivio
   temporaneo. L’atleta può escludere e annullare solo sulle proprie attività;
   il coach (activities:review) su quelle dell’atleta; il nutrizionista no.
   La correzione resta nell’archivio e l’annullamento ripristina i valori. */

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

const root = path.join(__dirname, '..');

function tcxWithSpikes() {
  const start = Date.parse('2026-12-10T08:00:00Z');
  const startIso = new Date(start).toISOString();
  let track = '';
  for (let s = 0; s <= 100; s += 5) {
    const when = new Date(start + s * 1000).toISOString();
    const hr = s === 20 ? 248 : 140;
    const dist = s === 50 ? 5250 : s * 5;
    track += '<Trackpoint><Time>' + when + '</Time><DistanceMeters>' + dist +
      '</DistanceMeters><HeartRateBpm><Value>' + hr + '</Value></HeartRateBpm></Trackpoint>';
  }
  return '<?xml version="1.0"?><TrainingCenterDatabase><Activities>' +
    '<Activity Sport="Running"><Id>' + startIso + '</Id>' +
    '<Lap StartTime="' + startIso + '"><TotalTimeSeconds>100</TotalTimeSeconds><DistanceMeters>500</DistanceMeters>' +
    '<Track>' + track + '</Track></Lap></Activity></Activities></TrainingCenterDatabase>';
}

test('HTTP picchi FC e GPS: l’atleta corregge e annulla, il coach sì, il nutrizionista no', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-fixes-'));
  const adminPass = crypto.randomBytes(18).toString('hex');
  const coachPass = crypto.randomBytes(18).toString('hex');
  const port = portPick();
  let child;
  t.after(async function () {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* attesa */ }
    if (i === 299) assert.fail('server non pronto');
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user, pass) {
    const r = await request('POST', '/api/login', '', { user: user, pass: pass });
    assert.equal(r.status, 200, 'login ' + user + ': ' + JSON.stringify(r.body).slice(0, 200));
    return r.body.token;
  }
  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  const suffix = crypto.randomBytes(3).toString('hex');
  const staff = await request('POST', '/api/admin/staff', admin, {
    name: 'Nutri QA', user: 'nutri.' + suffix, role: 'nutrizionista'
  });
  assert.equal(staff.status, 200);
  const nutri = await login(staff.body.staff.user, staff.body.password);

  const user = 'picchi.' + suffix;
  const invited = await request('POST', '/api/invites', coach, { name: 'Atleta Picchi', user: user });
  assert.equal(invited.status, 200);
  const athleteId = invited.body.athleteId;
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invited.body.url || '');
  assert.ok(inviteToken);
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await request('POST', '/api/invite/' + inviteToken[1], '', { password: athletePass })).status, 200);
  const athlete = await login(user, athletePass);

  /* L’attività con i picchi arriva da un file TCX caricato dall’atleta. */
  const upload = await request('POST', '/api/upload-activity', athlete, {
    name: 'picchi.tcx', content: tcxWithSpikes()
  });
  assert.equal(upload.status, 200, JSON.stringify(upload.body).slice(0, 200));
  assert.equal(upload.body.count, 1);
  const uploaded = upload.body.activities.find(function (act) { return String(act.id).indexOf('tcx_') === 0; });
  assert.ok(uploaded, 'attività TCX importata');
  const runId = uploaded.id;
  const original = JSON.parse(JSON.stringify(uploaded));
  assert.ok(original.samples && original.samples.hr && original.samples.distance);
  const coachState = await request('GET', '/api/state', coach);
  const otherAthlete = coachState.body.athletes.find(function (a) { return a.id !== athleteId; });
  assert.ok(otherAthlete);

  /* Senza sessione 401; il nutrizionista 403 (guardia prima del corpo). */
  assert.equal((await request('POST', '/api/activities/fix', '', {})).status, 401);
  assert.equal((await request('POST', '/api/activities/fix', nutri, {})).status, 403);
  assert.match((await request('POST', '/api/activities/fix', nutri, {})).body.error, /atleta o il coach/);

  /* L’atleta non tocca l’attività di un altro e i dati sbagliati si rifiutano. */
  assert.equal((await request('POST', '/api/activities/fix', athlete, {
    athleteId: otherAthlete.id, activityId: runId, action: 'exclude'
  })).status, 403);
  assert.equal((await request('POST', '/api/activities/fix', athlete, {
    activityId: runId, action: 'boh'
  })).status, 400);
  assert.equal((await request('POST', '/api/activities/fix', athlete, {
    activityId: 'non_esiste', action: 'exclude'
  })).status, 404);
  assert.equal((await request('POST', '/api/activities/fix', athlete, {
    activityId: runId, action: 'undo'
  })).status, 409);

  /* L’atleta esclude i picchi: prima/dopo e valori originali nella risposta. */
  const excluded = await request('POST', '/api/activities/fix', athlete, {
    activityId: runId, action: 'exclude'
  });
  assert.equal(excluded.status, 200, JSON.stringify(excluded.body).slice(0, 200));
  assert.equal(excluded.body.ok, true);
  assert.equal(excluded.body.activity.id, runId);
  const fixed = excluded.body.activity;
  assert.equal(fixed.sampleFix.fixes.length, 2);
  const hrFix = fixed.sampleFix.fixes.find(function (row) { return row.channel === 'hr'; });
  const gpsFix = fixed.sampleFix.fixes.find(function (row) { return row.channel === 'distance'; });
  assert.equal(hrFix.before, 248);
  assert.equal(hrFix.after, null);
  assert.equal(gpsFix.before, 5.25);
  assert.ok(gpsFix.after < 0.5, 'il salto GPS viene riallineato: ' + gpsFix.after);
  assert.equal(fixed.samples.hr[4], null);
  assert.ok(fixed.samples.distance[10] < 0.5);
  assert.equal(fixed.sampleFix.appliedBy, 'atleta');
  assert.equal((await request('POST', '/api/activities/fix', athlete, {
    activityId: runId, action: 'exclude'
  })).status, 409, 'già corretta: si annulla prima');

  const stored = await request('GET', '/api/state', coach);
  const storedAthlete = stored.body.athletes.find(function (a) { return a.id === athleteId; });
  const storedActivity = storedAthlete.activities.find(function (act) { return act.id === runId; });
  assert.deepEqual(storedActivity.samples, fixed.samples, 'la correzione resta nell’archivio');
  assert.equal(storedActivity.sampleFix.fixes.length, 2);

  /* Annulla dell’atleta: i valori originali tornano identici alla traccia di partenza. */
  const undone = await request('POST', '/api/activities/fix', athlete, {
    activityId: runId, action: 'undo'
  });
  assert.equal(undone.status, 200, JSON.stringify(undone.body).slice(0, 200));
  assert.equal(undone.body.activity.sampleFix, undefined);
  assert.deepEqual(undone.body.activity.samples, original.samples);
  assert.deepEqual(undone.body.activity, original);

  /* Il coach (activities:review) esclude e annulla sullo stesso atleta. */
  const coachExcluded = await request('POST', '/api/activities/fix', coach, {
    athleteId: athleteId, activityId: runId, action: 'exclude'
  });
  assert.equal(coachExcluded.status, 200, JSON.stringify(coachExcluded.body).slice(0, 200));
  assert.equal(coachExcluded.body.activity.sampleFix.appliedBy, 'coach');
  const coachUndone = await request('POST', '/api/activities/fix', coach, {
    athleteId: athleteId, activityId: runId, action: 'undo'
  });
  assert.equal(coachUndone.status, 200);
  assert.deepEqual(coachUndone.body.activity.samples, original.samples);

  /* Anche l’amministratore (activities:review) può correggere. */
  assert.equal((await request('POST', '/api/activities/fix', admin, {
    athleteId: athleteId, activityId: runId, action: 'exclude'
  })).status, 200);
  assert.equal((await request('POST', '/api/activities/fix', admin, {
    athleteId: athleteId, activityId: runId, action: 'undo'
  })).status, 200);
});
