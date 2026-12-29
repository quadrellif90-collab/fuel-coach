'use strict';

/* Attrezzatura e manutenzione: bici, scarpe e parti che si consumano con
   distanza o ore, registro degli interventi, scadenze e associazione alle
   attività. La logica è pura e condivisa; le rotte sono dell'atleta, lo staff
   legge; la scheda Allenamenti mostra avvisi, uso e interventi. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const equipment = require('../equipment.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('attrezzatura: tipi, unità, intervallo, scadenza e note', function () {
  assert.deepEqual(equipment.KINDS.map(function (k) { return k.key; }), ['bike', 'shoes', 'part']);
  assert.deepEqual(equipment.UNITS.map(function (u) { return u.key; }), ['km', 'h']);
  assert.equal(equipment.kindLabel('bike'), 'Bici');
  assert.equal(equipment.kindLabel('shoes'), 'Scarpe');
  assert.equal(equipment.kindLabel('altro'), '');
  assert.equal(equipment.unitLabel('h'), 'ore');
  assert.equal(equipment.unitLabel('mi'), '');

  const bike = equipment.cleanEquipment({
    name: '  Bici da strada  ', kind: 'bike', unit: 'km', interval: '120,4',
    dueDate: '2027-03-31', notes: '  taglia M  '
  });
  assert.equal(bike.error, undefined);
  assert.deepEqual(bike.equipment, {
    name: 'Bici da strada', kind: 'bike', parentId: '', unit: 'km',
    interval: 120.4, dueDate: '2027-03-31', notes: 'taglia M'
  });
  const defaultUnit = equipment.cleanEquipment({ name: 'Scarpe', kind: 'shoes' });
  assert.equal(defaultUnit.equipment.unit, 'km');
  assert.equal(defaultUnit.equipment.interval, null);
  assert.equal(defaultUnit.equipment.dueDate, '');
  const part = equipment.cleanEquipment({ name: 'Catena', kind: 'part', parentId: ' eq1 ', unit: 'km', interval: 50 });
  assert.equal(part.equipment.parentId, 'eq1');
  const bikeParent = equipment.cleanEquipment({ name: 'Bici', kind: 'bike', parentId: 'eq9' });
  assert.equal(bikeParent.equipment.parentId, '', 'una bici non è parte di un’altra voce');
  const longNotes = equipment.cleanEquipment({ name: 'Bici', kind: 'bike', notes: 'x'.repeat(400) });
  assert.equal(longNotes.equipment.notes.length, 300);

  assert.ok(equipment.cleanEquipment({ name: '', kind: 'bike' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'x'.repeat(81), kind: 'bike' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'auto' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', unit: 'mi' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', interval: 0 }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', interval: 100001 }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', interval: 'abc' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', dueDate: '2026-02-30' }).error);
  assert.ok(equipment.cleanEquipment({ name: 'Bici', kind: 'bike', dueDate: 'domani' }).error);
});

test('interventi: data, nota e prossima scadenza', function () {
  const todayService = equipment.cleanService({ note: '  Cambio catena  ' }, '2026-12-20');
  assert.equal(todayService.error, undefined);
  assert.deepEqual(todayService.service, { date: '2026-12-20', note: 'Cambio catena', nextDue: '' });
  const explicit = equipment.cleanService({ date: '2026-12-18', note: 'Pulizia', nextDue: '2027-01-10' });
  assert.deepEqual(explicit.service, { date: '2026-12-18', note: 'Pulizia', nextDue: '2027-01-10' });
  assert.equal(equipment.cleanService({ date: '2026-12-18', note: 'x'.repeat(400) }).service.note.length, 300);
  assert.ok(equipment.cleanService({ note: '   ' }, '2026-12-20').error);
  assert.ok(equipment.cleanService({ date: '2026-12-32', note: 'Pulizia' }).error);
  assert.ok(equipment.cleanService({ note: 'Pulizia', nextDue: '2027-13-01' }).error);
  assert.ok(equipment.cleanService({ note: 'Pulizia' }).error, 'senza data e senza giorno di riferimento non si inventa una data');
});

test('uso, scadenze e avvisi: distanza, ore, parti che ereditano dal genitore, interventi', function () {
  const items = [
    { id: 'b1', name: 'Bici', kind: 'bike', unit: 'km', interval: 100, dueDate: '', notes: '', services: [] },
    { id: 's1', name: 'Scarpe', kind: 'shoes', unit: 'h', interval: 10, dueDate: '', services: [] },
    { id: 'p1', name: 'Catena', kind: 'part', parentId: 'b1', unit: 'km', interval: 50, dueDate: '', services: [] },
    { id: 'p2', name: 'Suola', kind: 'part', parentId: 's1', unit: 'h', interval: 5, dueDate: '', services: [] },
    { id: 'x1', name: 'Libera', kind: 'part', parentId: '', unit: 'km', interval: null, dueDate: '', services: [] }
  ];
  const activities = [
    { id: 'a1', date: '2026-12-01', distance: 60, duration: 120 },
    { id: 'a2', date: '2026-12-02', distance: 45, duration: 60 },
    { id: 'a3', date: '2026-12-03', distance: 8, duration: 480 },
    { id: 'a4', date: '2026-12-04', distance: 999, duration: 999 },
    { id: 'a5', date: '2026-12-05', distance: 20, duration: 30 }
  ];
  const assignments = { a1: 'b1', a2: 'b1', a3: 's1', a4: 'ghost', a5: 'x1' };
  const before = JSON.stringify({ items: items, activities: activities, assignments: assignments });
  const sum = equipment.summary(items, activities, assignments, '2026-12-20');
  assert.equal(sum.total, 5);
  assert.equal(sum.due, 3, 'bici, catena e suola sono da controllare');
  assert.equal(sum.soon, 0);
  assert.equal(sum.ok, 2);
  const rows = {};
  sum.rows.forEach(function (row) { rows[row.id] = row; });
  assert.equal(rows.b1.used, 105, 'distanza delle attività associate');
  assert.equal(rows.b1.remaining, 0);
  assert.equal(rows.b1.level, 'due');
  assert.ok(rows.b1.reasons.indexOf('interval') >= 0);
  assert.equal(rows.p1.used, 105, 'la parte conta le attività della bici a cui appartiene');
  assert.equal(rows.p1.level, 'due');
  assert.equal(rows.s1.used, 8, '480 minuti sono 8 ore');
  assert.equal(rows.s1.remaining, 2);
  assert.equal(rows.s1.level, 'ok');
  assert.equal(rows.p2.used, 8, 'la parte conta le attività delle scarpe a cui appartiene');
  assert.equal(rows.p2.level, 'due');
  assert.equal(rows.x1.used, 20);
  assert.equal(rows.x1.interval, null);
  assert.equal(rows.x1.remaining, null);
  assert.equal(rows.x1.level, 'ok');
  assert.equal(rows.b1.serviceCount, 0);
  assert.equal(rows.b1.lastService, null);
  assert.deepEqual(equipment.dueItems(items, activities, assignments, '2026-12-20').map(function (row) { return row.id; }), ['b1', 'p1', 'p2']);
  assert.equal(JSON.stringify({ items: items, activities: activities, assignments: assignments }), before, 'calcolare uso e stato non modifica gli ingressi');

  const almost = equipment.statusOf(
    { id: 'b2', kind: 'bike', unit: 'km', interval: 100, services: [] },
    [{ id: 'a9', date: '2026-12-02', distance: 90 }],
    { a9: 'b2' },
    '2026-12-20'
  );
  assert.equal(almost.used, 90);
  assert.equal(almost.remaining, 10);
  assert.equal(almost.soon, true);
  assert.equal(almost.level, 'soon');
  assert.ok(almost.reasons.indexOf('interval') >= 0);

  const soonDate = equipment.statusOf({ id: 'd1', kind: 'bike', dueDate: '2026-12-27', services: [] }, [], {}, '2026-12-20');
  assert.equal(soonDate.daysToDue, 7);
  assert.equal(soonDate.soon, true);
  assert.deepEqual(Array.from(soonDate.reasons), ['date']);
  const dueDate = equipment.statusOf({ id: 'd2', kind: 'bike', dueDate: '2026-12-20', services: [] }, [], {}, '2026-12-20');
  assert.equal(dueDate.daysToDue, 0);
  assert.equal(dueDate.due, true);
  const lateDate = equipment.statusOf({ id: 'd3', kind: 'bike', dueDate: '2026-12-19', services: [] }, [], {}, '2026-12-20');
  assert.equal(lateDate.daysToDue, -1);
  assert.equal(lateDate.due, true);
  const farDate = equipment.statusOf({ id: 'd4', kind: 'bike', dueDate: '2026-12-28', services: [] }, [], {}, '2026-12-20');
  assert.equal(farDate.level, 'ok');

  const serviced = {
    id: 'b3', name: 'Bici servita', kind: 'bike', unit: 'km', interval: 100, dueDate: '',
    services: [
      { id: 'sv2', date: '2026-12-10', note: 'Cambio catena', nextDue: '', at: 3 },
      { id: 'sv1', date: '2026-12-02', note: 'Tagliando', nextDue: '2027-01-01', at: 2 }
    ]
  };
  const servicedActivities = [
    { id: 's1', date: '2026-12-02', distance: 45 },
    { id: 's2', date: '2026-12-10', distance: 60 },
    { id: 's3', date: '2026-12-11', distance: 30 }
  ];
  const servicedAssignments = { s1: 'b3', s2: 'b3', s3: 'b3' };
  const servicedBefore = JSON.stringify(serviced);
  const after = equipment.statusOf(serviced, servicedActivities, servicedAssignments, '2026-12-20');
  assert.equal(after.used, 30, 'dopo l’intervento si conta solo l’attività successiva alla data dell’intervento più recente');
  assert.equal(after.serviceCount, 2);
  assert.equal(after.lastService.date, '2026-12-10');
  assert.equal(after.lastService.note, 'Cambio catena');
  assert.equal(JSON.stringify(serviced), servicedBefore, 'lo stato legge gli interventi senza modificarli');
});

test('HTTP: attrezzatura, intervento, scadenza, associazione all’attività e cancellazione', { timeout: 120000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-equipment-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: directory,
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: coachPass,
      ADMIN_PASSWORD: adminPass,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(up, 'il server non è partito');

  const call = (method, url, token, body) => fetch(base + url, {
    method,
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const post = (url, token, body) => call('POST', url, token, body);
  const get = (url, token) => call('GET', url, token);

  const coach = (await (await post('/api/login', '', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const withAuth = (stateBody.athletes || []).filter((a) => stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user);
  assert.ok(withAuth.length >= 2, 'servono due atleti di esempio con accesso');
  const athlete = withAuth[0];
  const other = withAuth[1];

  async function loginAthlete(entry) {
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/code', coach, { id: entry.id, code: pass })).status, 200);
    const session = (await (await post('/api/login', '', { user: stateBody.auth[entry.id].user, pass })).json()).token;
    assert.ok(session, 'login atleta non riuscito');
    return session;
  }
  const mine = await loginAthlete(athlete);
  const theirs = await loginAthlete(other);

  assert.equal((await get('/api/equipment', '')).status, 401, 'senza sessione non si legge l’attrezzatura');
  const initial = await get('/api/equipment', mine);
  assert.equal(initial.status, 200);
  const initialBody = await initial.json();
  assert.equal(initialBody.athleteId, athlete.id);
  assert.deepEqual(initialBody.equipment, []);
  assert.equal(initialBody.summary.total, 0);
  const today = initialBody.today;
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(today), 'la risposta porta il giorno di riferimento');
  assert.equal((await get('/api/equipment?athleteId=' + athlete.id, theirs)).status, 403, 'un altro atleta non vede questa attrezzatura');
  assert.equal((await get('/api/equipment', coach)).status, 404, 'lo staff deve dire di quale atleta');
  const staffRead = await get('/api/equipment?athleteId=' + athlete.id, coach);
  assert.equal(staffRead.status, 200, 'lo staff legge l’attrezzatura dell’atleta');
  assert.equal((await staffRead.json()).athleteId, athlete.id);

  assert.equal((await post('/api/equipment', coach, { athleteId: athlete.id, name: 'Bici', kind: 'bike' })).status, 403, 'la scrive solo l’atleta');
  assert.equal((await post('/api/equipment', mine, { athleteId: athlete.id, name: '', kind: 'bike' })).status, 400);
  assert.equal((await post('/api/equipment', mine, { athleteId: athlete.id, name: 'Bici', kind: 'auto' })).status, 400);
  assert.equal((await post('/api/equipment', mine, { athleteId: athlete.id, name: 'Bici', kind: 'bike', interval: 0 })).status, 400);
  assert.equal((await post('/api/equipment', theirs, { athleteId: athlete.id, name: 'Bici', kind: 'bike' })).status, 403, 'un altro atleta non scrive qui');

  const bikeRes = await post('/api/equipment', mine, {
    athleteId: athlete.id, name: 'Bici da strada', kind: 'bike', unit: 'km',
    interval: 100, dueDate: '2099-01-01', notes: 'taglia M'
  });
  assert.equal(bikeRes.status, 200, 'l’attrezzatura non è un dato di salute: non serve il consenso');
  const bikeBody = await bikeRes.json();
  const bikeId = bikeBody.item.id;
  assert.ok(bikeId);
  assert.equal(bikeBody.item.interval, 100);
  assert.equal(bikeBody.item.dueDate, '2099-01-01');

  const shoesRes = await post('/api/equipment', mine, { name: 'Scarpe corsa', kind: 'shoes', unit: 'h', interval: 10 });
  assert.equal(shoesRes.status, 200);
  const shoesId = (await shoesRes.json()).item.id;
  const partRes = await post('/api/equipment', mine, {
    name: 'Catena', kind: 'part', parentId: bikeId, unit: 'km', interval: 50
  });
  assert.equal(partRes.status, 200);
  const partBody = await partRes.json();
  const partId = partBody.item.id;
  assert.equal(partBody.item.parentId, bikeId);
  assert.equal((await post('/api/equipment', mine, { name: 'Parte orfana', kind: 'part', parentId: 'eq_nope' })).status, 400);
  assert.equal((await post('/api/equipment', mine, { name: 'Parte di parte', kind: 'part', parentId: partId })).status, 400);

  const csv = 'date,type,name,duration,distance\n' + today + ',Ride,Giro test,60,50\n';
  const uploaded = await post('/api/upload-activity', mine, { name: 'giro.csv', content: csv });
  assert.equal(uploaded.status, 200);
  const freshState = await (await get('/api/state', coach)).json();
  const athleteRow = (freshState.athletes || []).find((row) => row.id === athlete.id);
  const activity = ((athleteRow && athleteRow.activities) || []).find((row) => Number(row.distance) === 50 && String(row.date) === today);
  assert.ok(activity && activity.id != null, 'l’attività caricata ha un identificativo');
  const activityId = String(activity.id);

  assert.equal((await post('/api/equipment/assign', mine, { athleteId: athlete.id })).status, 400);
  assert.equal((await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: 'act_nope', equipmentId: bikeId })).status, 404);
  assert.equal((await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: activityId, equipmentId: 'eq_nope' })).status, 404);
  const assigned = await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: activityId, equipmentId: bikeId });
  assert.equal(assigned.status, 200);
  const assignedBody = await assigned.json();
  assert.equal(assignedBody.assignments[activityId], bikeId);
  const bikeRow = assignedBody.summary.rows.find((row) => row.id === bikeId);
  const partRow = assignedBody.summary.rows.find((row) => row.id === partId);
  assert.equal(bikeRow.used, 50);
  assert.equal(bikeRow.level, 'ok');
  assert.equal(partRow.used, 50, 'la parte eredita l’attività associata alla bici');
  assert.equal(partRow.level, 'due');
  assert.equal((await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: activityId, equipmentId: '' })).status, 200);
  const afterUnassign = await (await get('/api/equipment', mine)).json();
  assert.equal(afterUnassign.assignments[activityId], undefined);

  await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: activityId, equipmentId: bikeId });
  assert.equal((await post('/api/equipment/service', mine, { athleteId: athlete.id, equipmentId: 'eq_nope', note: 'x' })).status, 404);
  assert.equal((await post('/api/equipment/service', mine, { athleteId: athlete.id, equipmentId: bikeId, date: today })).status, 400);
  assert.equal((await post('/api/equipment/service', mine, { athleteId: athlete.id, equipmentId: bikeId, date: '2026-13-01', note: 'x' })).status, 400);
  const serviced = await post('/api/equipment/service', mine, {
    athleteId: athlete.id, equipmentId: bikeId, date: today, note: 'Cambio catena', nextDue: '2099-06-01'
  });
  assert.equal(serviced.status, 200);
  const servicedBody = await serviced.json();
  assert.equal(servicedBody.item.dueDate, '2099-06-01', 'la prossima scadenza aggiorna quella dell’attrezzatura');
  assert.equal(servicedBody.item.services.length, 1);
  assert.equal(servicedBody.item.services[0].note, 'Cambio catena');
  const resetBike = servicedBody.summary.rows.find((row) => row.id === bikeId);
  const resetPart = servicedBody.summary.rows.find((row) => row.id === partId);
  assert.equal(resetBike.used, 0, 'l’attività dello stesso giorno dell’intervento non conta più');
  assert.equal(resetBike.lastService.date, today);
  assert.equal(resetPart.used, 50, 'l’intervento sulla bici non azzera l’uso della parte');
  assert.equal(resetPart.level, 'due');
  const partService = await post('/api/equipment/service', mine, {
    athleteId: athlete.id, equipmentId: partId, date: today, note: 'Catena sostituita'
  });
  assert.equal(partService.status, 200);
  const partReset = (await partService.json()).summary.rows.find((row) => row.id === partId);
  assert.equal(partReset.used, 0, 'l’intervento sulla parte fa ripartire il suo conteggio');
  assert.equal(partReset.level, 'ok');

  const staffAfter = await (await get('/api/equipment?athleteId=' + athlete.id, coach)).json();
  assert.equal(staffAfter.equipment.length, 3);
  assert.equal(staffAfter.summary.total, 3);
  assert.equal(staffAfter.summary.rows.find((row) => row.id === bikeId).lastService.date, today);

  const edited = await call('PUT', '/api/equipment', mine, { athleteId: athlete.id, id: partId, name: 'Catena nuova' });
  assert.equal(edited.status, 200);
  assert.equal((await edited.json()).item.name, 'Catena nuova');
  assert.equal((await call('PUT', '/api/equipment', mine, { athleteId: athlete.id, id: partId, parentId: partId })).status, 400);
  assert.equal((await call('PUT', '/api/equipment', mine, { athleteId: athlete.id, id: partId, parentId: 'eq_nope' })).status, 400);
  const bikeAsPart = await call('PUT', '/api/equipment', mine, { athleteId: athlete.id, id: bikeId, kind: 'part' });
  assert.equal(bikeAsPart.status, 200);
  const bikeAsPartBody = await bikeAsPart.json();
  assert.equal(bikeAsPartBody.equipment.find((row) => row.id === partId).parentId, '', 'cambiando tipo la parte figlia resta libera');
  assert.equal((await call('PUT', '/api/equipment', mine, { athleteId: athlete.id, id: bikeId, kind: 'bike' })).status, 200);

  await post('/api/equipment/assign', mine, { athleteId: athlete.id, activityId: activityId, equipmentId: bikeId });
  const deleted = await call('DELETE', '/api/equipment', mine, { athleteId: athlete.id, id: bikeId });
  assert.equal(deleted.status, 200);
  const deletedBody = await deleted.json();
  assert.deepEqual(deletedBody.equipment.map((row) => row.id).sort(), [partId, shoesId].sort());
  assert.equal(deletedBody.equipment.find((row) => row.id === partId).parentId, '', 'togliendo il genitore la parte resta libera');
  assert.equal(deletedBody.assignments[activityId], undefined, 'togliendo l’attrezzatura si toglie l’associazione');
  assert.equal((await call('DELETE', '/api/equipment', mine, { athleteId: athlete.id, id: bikeId })).status, 404);
  assert.equal((await call('DELETE', '/api/equipment', mine, { athleteId: athlete.id, id: partId })).status, 200);

  const persisted = await (await get('/api/state', coach)).json();
  const saved = (persisted.athletes || []).find((row) => row.id === athlete.id);
  assert.equal(saved.equipment.length, 1);
  assert.equal(saved.equipment[0].id, shoesId);
});

/* ---------------- interfaccia: scheda Allenamenti in vm ---------------- */

function makeEquipmentUi() {
  const TODAY = '2026-12-20';
  const contentEl = { innerHTML: '' };
  const host = {
    innerHTML: '',
    calls: 0,
    querySelector: function (selector) {
      if (selector !== '.athlete-content') return null;
      this.calls += 1;
      return this.calls % 2 === 0 ? contentEl : null;
    }
  };
  const athlete = {
    id: 'a1',
    name: 'Rita',
    activities: [
      { id: 'act1', date: '2026-12-18', name: 'Uscita lunga', sport: 'ciclismo', duration: 120, distance: 105 }
    ],
    equipment: [
      { id: 'eq1', at: 1, name: 'Bici da strada', kind: 'bike', parentId: '', unit: 'km', interval: 100, dueDate: '', notes: 'taglia M', services: [] },
      {
        id: 'eq2', at: 2, name: 'Catena', kind: 'part', parentId: 'eq1', unit: 'km', interval: 50, dueDate: '2026-12-19', notes: '',
        services: [{ id: 'sv0', at: 5, date: '2026-11-01', note: 'Ingrassata', nextDue: '' }]
      },
      { id: 'eq3', at: 3, name: 'Scarpe corsa', kind: 'shoes', parentId: '', unit: 'h', interval: 10, dueDate: '', notes: '', services: [] }
    ],
    equipmentAssignments: { act1: 'eq1' },
    foodLog: [], hydration: [], log: [], notes: [], wellness: [], integrations: {}
  };
  const state = { athletes: [athlete], foods: [], notifications: [], nutritionReviews: [] };
  const listeners = { click: [], input: [], change: [] };
  const apiCalls = [];
  const toasts = [];
  const renderCalls = [];
  const modal = { html: '', opened: 0, closed: 0 };
  const elements = {};
  ['xEquipName', 'xEquipKind', 'xEquipParent', 'xEquipUnit', 'xEquipInterval', 'xEquipDueDate', 'xEquipNotes',
    'xEquipServiceDate', 'xEquipServiceNote', 'xEquipServiceNext'].forEach(function (id) {
    elements[id] = { value: '' };
  });
  function equipmentReply(method, url, body) {
    if (url === '/api/equipment' && method === 'POST') {
      const item = Object.assign({ id: 'eq4', at: 4, services: [] }, body);
      delete item.athleteId;
      return Promise.resolve({ ok: true, equipment: athlete.equipment.concat([item]), assignments: athlete.equipmentAssignments || {} });
    }
    if (url === '/api/equipment' && method === 'PUT') {
      const equipment = athlete.equipment.map(function (row) {
        return row.id === body.id ? Object.assign({}, row, body) : row;
      });
      return Promise.resolve({ ok: true, equipment: equipment, assignments: athlete.equipmentAssignments || {} });
    }
    if (url === '/api/equipment' && method === 'DELETE') {
      return Promise.resolve({
        ok: true,
        equipment: athlete.equipment.filter(function (row) { return row.id !== body.id; }),
        assignments: athlete.equipmentAssignments || {}
      });
    }
    if (url === '/api/equipment/service') {
      return Promise.resolve({ ok: true, equipment: athlete.equipment, assignments: athlete.equipmentAssignments || {} });
    }
    if (url === '/api/equipment/assign') {
      const assignments = Object.assign({}, athlete.equipmentAssignments || {});
      if (body.equipmentId) assignments[body.activityId] = body.equipmentId;
      else delete assignments[body.activityId];
      return Promise.resolve({ ok: true, equipment: athlete.equipment, assignments: assignments });
    }
    return Promise.resolve({});
  }
  const FC = {
    util: {
      esc: function (value) {
        return String(value == null ? '' : value)
          .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      },
      api: function (method, url, body) {
        apiCalls.push({ method: method, url: url, body: body });
        return equipmentReply(method, url, body);
      },
      toast: function (message, isError) { toasts.push({ message: message, error: !!isError }); },
      num: function (value) { return Number(value) || 0; },
      num1: function (value) { return String(Math.round((Number(value) || 0) * 10) / 10); },
      r0: function (value) { return String(Math.round(Number(value) || 0)); },
      today: function () { return TODAY; },
      save: function () {},
      render: function () { renderCalls.push('fc'); },
      uid: function (prefix) { return String(prefix || '') + '1'; },
      openModal: function (html) { modal.html = String(html || ''); modal.opened += 1; },
      closeModal: function () { modal.closed += 1; }
    },
    model: {
      athleteById: function (id) { return state.athletes.find(function (a) { return a.id === id; }) || null; },
      foodById: function () { return null; },
      schemeById: function () { return null; }
    },
    render: {
      integrations: function () { return '<div class="integration-row"></div>'; }
    },
    getState: function () { return state; },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id }; },
    getDay: function () { return 2; },
    DAYS: ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'],
    DAYS_FULL: ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'],
    LOADS: {}
  };
  const physio = {
    weeklyVolume: function () { return []; },
    barChart: function () { return ''; },
    fitnessFatigue: function () { return []; },
    lineChart: function () { return ''; }
  };
  const X = {
    byId: function (id) { return elements[id] || null; },
    esc: FC.util.esc,
    r0: FC.util.r0,
    today: FC.util.today,
    toast: FC.util.toast,
    render: FC.util.render,
    dateLabel: function (value) { return String(value || ''); }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    getElementById: function (id) {
      if (id === 'view-mio') return host;
      return elements[id] || null;
    },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return { innerHTML: '', content: {} }; },
    documentElement: { style: {} },
    activeElement: null,
    visibilityState: 'visible'
  };
  const window = {
    FC: FC,
    FCX: X,
    FCPhysio: physio,
    FCEquipment: equipment,
    addEventListener: function () {},
    document: document,
    localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
    print: function () {}
  };
  const context = {
    window: window,
    FCPhysio: physio,
    document: document,
    localStorage: window.localStorage,
    navigator: { vibrate: function () {}, userAgent: '' },
    location: { origin: 'https://fuel-coach.example', search: '' },
    Promise: Promise,
    Date: Date,
    JSON: JSON,
    console: console,
    setTimeout: function (fn) { return 1; },
    clearTimeout: function () {},
    setInterval: function () { return 1; },
    clearInterval: function () {}
  };
  vm.runInNewContext(read('extras.js'), context);
  function render() {
    window.FCAthlete.setThemeTab('allenamenti');
    window.FCAthlete.render({}, state);
    return contentEl.innerHTML;
  }
  function click(attrs) {
    const target = {
      getAttribute: function (name) { return attrs[name] == null ? null : attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(attrs, name); },
      closest: function (selector) {
        const match = /^\[([^\]]+)\]$/.exec(selector);
        return match && Object.prototype.hasOwnProperty.call(attrs, match[1]) ? target : null;
      }
    };
    for (const fn of listeners.click) fn({ target: target });
  }
  function change(attrs, extra) {
    const target = Object.assign({
      attrs: attrs || {},
      getAttribute: function (name) { return this.attrs[name] == null ? null : this.attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); },
      value: ''
    }, extra || {});
    for (const fn of listeners.change) fn({ target: target });
  }
  return {
    athlete: athlete,
    state: state,
    elements: elements,
    apiCalls: apiCalls,
    toasts: toasts,
    renderCalls: renderCalls,
    modal: modal,
    render: render,
    click: click,
    change: change
  };
}

test('dalla scheda Allenamenti: avviso, modulo, intervento, modifica, eliminazione e associazione', async function () {
  const ui = makeEquipmentUi();
  const before = JSON.stringify(ui.state);
  const html = ui.render();
  assert.equal(JSON.stringify(ui.state), before, 'disegnare l’attrezzatura non cambia l’archivio');
  assert.match(html, /<h2>Attrezzatura e manutenzione<\/h2>/);
  assert.match(html, /equipment-alert/);
  assert.match(html, /voci di attrezzatura da controllare/);
  assert.match(html, /data-x-equip-add="1" data-athlete="a1">Aggiungi attrezzatura/);
  assert.match(html, /id="xEquipName"/);
  assert.match(html, /id="xEquipKind"/);
  assert.match(html, /id="xEquipParent"/);
  assert.match(html, /id="xEquipUnit"/);
  assert.match(html, /id="xEquipInterval"/);
  assert.match(html, /id="xEquipDueDate"/);
  assert.match(html, /id="xEquipNotes"/);
  assert.match(html, /<option value="bike"[^>]*>Bici<\/option>/);
  assert.match(html, /<option value="shoes"[^>]*>Scarpe<\/option>/);
  assert.match(html, /<option value="part"[^>]*>Parte<\/option>/);
  assert.match(html, /Uso dall’ultimo intervento: 105 km/);
  assert.match(html, /parte di Bici da strada/);
  assert.match(html, /Registro interventi \(1\)/);
  assert.match(html, /Ingrassata/);
  assert.match(html, /class="chip bad">Da controllare/);
  assert.match(html, /data-x-equip-service="eq1" data-athlete="a1">Registra intervento/);
  assert.match(html, /data-x-equip-edit="eq1" data-athlete="a1">Modifica/);
  assert.match(html, /data-x-equip-del="eq2" data-athlete="a1">Elimina/);
  assert.match(html, /data-x-equip-assign="act1" data-athlete="a1"/);
  assert.match(html, /<option value="eq1" selected>Bici da strada<\/option>/);
  assert.match(html, /aria-label="Attrezzatura per Uscita lunga"/);

  ui.elements.xEquipName.value = 'Scarpe trail';
  ui.elements.xEquipKind.value = 'shoes';
  ui.elements.xEquipParent.value = '';
  ui.elements.xEquipUnit.value = 'h';
  ui.elements.xEquipInterval.value = '80';
  ui.elements.xEquipDueDate.value = '2027-01-15';
  ui.elements.xEquipNotes.value = 'misura 42';
  ui.click({ 'data-x-equip-add': '1', 'data-athlete': 'a1' });
  await Promise.resolve();
  await Promise.resolve();
  const addedCall = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/equipment'; })[0];
  assert.ok(addedCall, 'l’attrezzatura nuova parte verso la rotta dedicata');
  assert.equal(addedCall.body.athleteId, 'a1');
  assert.equal(addedCall.body.name, 'Scarpe trail');
  assert.equal(addedCall.body.kind, 'shoes');
  assert.equal(Number(addedCall.body.interval), 80);
  assert.equal(addedCall.body.unit, 'h');
  assert.equal(addedCall.body.dueDate, '2027-01-15');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Attrezzatura aggiunta'; }));
  assert.equal(ui.athlete.equipment.length, 4);

  ui.click({ 'data-x-equip-edit': 'eq1', 'data-athlete': 'a1' });
  const editHtml = ui.render();
  assert.match(editHtml, /value="Bici da strada"/);
  assert.match(editHtml, />Salva modifiche<\/button>/);
  assert.match(editHtml, /data-x-equip-cancel="1">Annulla modifica/);
  ui.elements.xEquipName.value = 'Bici gravel';
  ui.elements.xEquipKind.value = 'bike';
  ui.elements.xEquipParent.value = '';
  ui.elements.xEquipUnit.value = 'km';
  ui.elements.xEquipInterval.value = '100';
  ui.elements.xEquipDueDate.value = '';
  ui.elements.xEquipNotes.value = 'taglia M';
  ui.click({ 'data-x-equip-add': '1', 'data-athlete': 'a1' });
  await Promise.resolve();
  await Promise.resolve();
  const editCall = ui.apiCalls.filter(function (c) { return c.method === 'PUT' && c.url === '/api/equipment'; })[0];
  assert.ok(editCall, 'la modifica passa dalla rotta dedicata');
  assert.equal(editCall.body.id, 'eq1');
  assert.equal(editCall.body.name, 'Bici gravel');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Attrezzatura aggiornata'; }));

  ui.click({ 'data-x-equip-service': 'eq1', 'data-athlete': 'a1' });
  assert.equal(ui.modal.opened, 1, 'il registro intervento apre la finestra');
  assert.match(ui.modal.html, /Registra intervento/);
  assert.match(ui.modal.html, /id="xEquipServiceNote"/);
  assert.match(ui.modal.html, /data-x-equip-service-save="eq1"/);
  ui.elements.xEquipServiceDate.value = '2026-12-20';
  ui.elements.xEquipServiceNote.value = 'Cambio catena';
  ui.elements.xEquipServiceNext.value = '2027-02-01';
  ui.click({ 'data-x-equip-service-save': 'eq1', 'data-athlete': 'a1' });
  await Promise.resolve();
  await Promise.resolve();
  const serviceCall = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/equipment/service'; })[0];
  assert.ok(serviceCall, 'l’intervento parte verso la rotta dedicata');
  assert.equal(serviceCall.body.equipmentId, 'eq1');
  assert.equal(serviceCall.body.date, '2026-12-20');
  assert.equal(serviceCall.body.note, 'Cambio catena');
  assert.equal(serviceCall.body.nextDue, '2027-02-01');
  assert.equal(ui.modal.closed, 1);
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Intervento registrato'; }));

  ui.change({ 'data-x-equip-assign': 'act1', 'data-athlete': 'a1' }, { value: 'eq3' });
  await Promise.resolve();
  await Promise.resolve();
  const assignCall = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/equipment/assign'; })[0];
  assert.ok(assignCall, 'l’associazione parte verso la rotta dedicata');
  assert.equal(assignCall.body.activityId, 'act1');
  assert.equal(assignCall.body.equipmentId, 'eq3');
  assert.equal(ui.athlete.equipmentAssignments.act1, 'eq3');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Attrezzatura associata all’attività'; }));

  ui.click({ 'data-x-equip-del': 'eq3', 'data-athlete': 'a1' });
  await Promise.resolve();
  await Promise.resolve();
  const deleteCall = ui.apiCalls.filter(function (c) { return c.method === 'DELETE' && c.url === '/api/equipment'; })[0];
  assert.ok(deleteCall, 'l’eliminazione passa dalla rotta dedicata');
  assert.equal(deleteCall.body.id, 'eq3');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Attrezzatura eliminata'; }));

  ui.athlete.equipment = [];
  ui.athlete.equipmentAssignments = {};
  const empty = ui.render();
  assert.match(empty, /Nessuna attrezzatura registrata/);
  assert.doesNotMatch(empty, /equipment-alert/);
});

test('statico: rotte, modulo, stili, collegamenti e documenti', function () {
  const route = read('routes/equipment.js');
  assert.match(route, /'\/api\/equipment'/);
  assert.match(route, /'\/api\/equipment\/service'/);
  assert.match(route, /'\/api\/equipment\/assign'/);
  assert.match(route, /CAPS\.equipment/);
  assert.match(route, /CAPS\.services/);
  assert.match(route, /equipmentBook\.cleanEquipment/);
  assert.match(route, /equipmentBook\.cleanService/);
  assert.match(route, /equipmentBook\.summary/);
  assert.match(route, /equipment-athlete-only/);
  assert.match(route, /equipment-own-athlete/);

  const extras = read('extras.js');
  assert.match(extras, /function equipmentCard\(/);
  assert.match(extras, /function equipmentAlert\(/);
  assert.match(extras, /function equipmentRow\(/);
  assert.match(extras, /function openEquipmentService\(/);
  ['data-x-equip-add', 'data-x-equip-service', 'data-x-equip-service-save', 'data-x-equip-edit',
    'data-x-equip-del', 'data-x-equip-cancel', 'data-x-equip-assign'].forEach(function (attr) {
    assert.ok(extras.includes(attr), 'manca ' + attr);
  });
  assert.doesNotMatch(extras.slice(extras.indexOf('  function equipmentRow('), extras.indexOf('  /* ---- scheda: settimana ---- */')), /\sstyle="/);

  const css = read('app.css');
  assert.match(css, /\.equipment-row\{[^}]*flex-wrap:wrap/);
  assert.match(css, /\.equipment-form\{/);
  assert.match(css, /\.equipment-alert\{/);
  assert.match(css, /\.equip-assign\{/);
  assert.match(css, /\.activity-equip\{/);

  const server = read('server.js');
  assert.match(server, /equipmentRoutes\.handle\(moduleCtx\)/);
  assert.match(server, /'\/equipment\.js': \['equipment\.js', 'application\/javascript; charset=utf-8'\]/);
  assert.match(server, /p\.equipment/);
  assert.match(server, /delete a\.equipment;/);
  assert.match(read('index.html'), /<script defer src="equipment\.js\?v=/);
  assert.match(read('sw.js'), /'\/equipment\.js'/);
  assert.match(read('Dockerfile'), /equipment\.js/);
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.check.includes('equipment.js'));
  assert.ok(pkg.scripts.check.includes('routes/equipment.js'));

  const matrix = read('audit/MATRIX.md');
  assert.match(matrix, /\| \/api\/equipment \|/);
  assert.match(matrix, /\| \/api\/equipment\/\* \|/);
  assert.match(read('README.md'), /equipment\.js/);
  assert.match(read('README.md'), /\/api\/equipment/);
  assert.match(read('PRIVACY.md'), /attrezzatura/i);
  assert.match(read('Docs/GUIDA-COACH.md'), /Attrezzatura/);
  assert.match(read('CHANGELOG.md'), /## 5\.189\.0/);
});
