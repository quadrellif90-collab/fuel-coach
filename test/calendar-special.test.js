'use strict';

/* Giornate speciali del calendario: lo staff segna un periodo (malattia,
   infortunio, ferie, viaggio, riposo o nota) e le sedute coperte si spostano
   dopo il periodo o si sospendono come saltate, secondo la scelta.
   L'operazione si può annullare; l'atleta vede le giornate in sola lettura e
   pasti e piano non cambiano. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const calendar = require('../calendar.js');
const planning = require('../routes/planning.js');
const ai = require('../ai.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');

function mondayEvent(extra) {
  return Object.assign({
    id: 'ev_lun', title: 'Lungo del lunedì', type: 'allenamento',
    startDate: '2026-05-11', endDate: '2026-05-11', time: '09:00', minutes: 150,
    load: 'moderato', athleteIds: ['a1'], doneDates: [], skippedDates: [],
    recurrence: { freq: 'settimanale', days: [calendar.weekday('2026-05-11')], dayOfMonth: 11, until: '' }
  }, extra || {});
}

function freshState() {
  return {
    athletes: [
      { id: 'a1', name: 'Anna', week: [null, null, null, null, null, null, null], overrides: {}, injuries: [], raceStrategies: [], coachMemory: {} },
      { id: 'a2', name: 'Bruno', week: [null, null, null, null, null, null, null], overrides: {} }
    ],
    schemes: [{ id: 's1', load: 'moderato', meals: [] }],
    foods: [],
    calendar: {
      events: [
        mondayEvent(),
        mondayEvent({ id: 'ev_bruno', title: 'Seduta di Bruno', athleteIds: ['a2'] }),
        {
          id: 'ev_gara', title: 'Gara', type: 'gara', startDate: '2026-05-12', endDate: '2026-05-12',
          time: '08:00', minutes: 180, athleteIds: ['a1'], doneDates: [], skippedDates: [],
          recurrence: { freq: 'nessuna', days: [], dayOfMonth: 12, until: '' }
        }
      ]
    },
    specialDays: [],
    audit: [], notifications: []
  };
}

function routeBox(state, pathname, method, options) {
  const opts = options || {};
  const capture = { code: 0, body: null, saved: 0 };
  return {
    capture,
    ctx: {
      pathname: pathname,
      params: { get: function (name) { return (opts.query && opts.query[name]) || ''; } },
      req: { method: method, headers: {} },
      res: {},
      state: state,
      role: opts.role || '',
      isStaff: !!opts.isStaff,
      canWriteTraining: opts.canWriteTraining,
      selfId: opts.selfId || '',
      ready: opts.ready !== false,
      ip: '',
      today: opts.today || '2026-05-08',
      body: async function () { return opts.body || {}; },
      save: async function () {
        capture.saved += 1;
        return opts.save !== false;
      },
      json: function (res, code, body) { capture.code = code; capture.body = body; return true; },
      audit: function (action, target, extra) {
        if (!Array.isArray(state.audit)) state.audit = [];
        const item = Object.assign({ id: 'a_' + state.audit.length, action: action, target: target }, extra || {});
        state.audit.push(item);
        return item;
      }
    }
  };
}

async function callRoute(state, pathname, method, options) {
  const box = routeBox(state, pathname, method, options);
  assert.equal(await planning.handle(box.ctx), true, pathname + ' non gestita');
  return box.capture;
}

test('la giornata speciale si valida: tipo, date, azione e atleti', function () {
  const cleaned = calendar.cleanSpecialDay({
    type: 'malattia', from: '2026-05-11', to: '2026-05-13', action: 'sospendi',
    note: ' influenza ', athleteIds: ['a1', '', 'a2']
  });
  assert.equal(cleaned.error, undefined);
  assert.equal(cleaned.specialDay.type, 'malattia');
  assert.equal(cleaned.specialDay.label, 'Malattia');
  assert.equal(cleaned.specialDay.from, '2026-05-11');
  assert.equal(cleaned.specialDay.to, '2026-05-13');
  assert.equal(cleaned.specialDay.action, 'sospendi');
  assert.equal(cleaned.specialDay.note, ' influenza ');
  assert.deepEqual(cleaned.specialDay.athleteIds, ['a1', 'a2']);
  const single = calendar.cleanSpecialDay({ type: 'ferie', from: '2026-05-11' });
  assert.equal(single.specialDay.to, '2026-05-11', 'senza fine la giornata è di un giorno solo');
  assert.equal(single.specialDay.action, 'sposta', 'senza scelta le sedute coperte si spostano');
  assert.match(calendar.cleanSpecialDay({ type: 'boh', from: '2026-05-11' }).error, /tipo/);
  assert.match(calendar.cleanSpecialDay({ type: 'ferie' }).error, /data/);
  assert.match(calendar.cleanSpecialDay({ type: 'ferie', from: '2026-05-13', to: '2026-05-11' }).error, /fine/);
  assert.match(calendar.cleanSpecialDay({ type: 'ferie', from: '2026-05-11', action: 'magia' }).error, /azione/);
  assert.deepEqual(calendar.SPECIAL_TYPES.map((row) => row.key), ['malattia', 'infortunio', 'ferie', 'viaggio', 'riposo', 'nota']);
});

test('spostare le sedute: le coperte vanno dopo il periodo e la ricorrenza continua', function () {
  const state = freshState();
  const cleaned = calendar.cleanSpecialDay({
    type: 'malattia', from: '2026-05-11', to: '2026-05-13', athleteIds: ['a1'], action: 'sposta'
  });
  const result = calendar.applySpecialDay(state.calendar.events, cleaned.specialDay);
  assert.equal(result.moved, 1, 'solo la seduta di Anna dentro il periodo');
  assert.equal(result.suspended, 0);
  assert.equal(result.sessions, 1);
  const mine = result.events.find((row) => row.id === 'ev_lun');
  assert.deepEqual(mine.movedDates, [{ from: '2026-05-11', to: '2026-05-14' }],
    'la seduta del 11 si sposta di tre giorni, al 14');
  assert.equal(state.calendar.events[0].movedDates, undefined, 'gli eventi di partenza non si modificano');
  assert.equal(result.events.find((row) => row.id === 'ev_gara').movedDates, undefined, 'la gara non è una seduta');
  assert.equal(result.events.find((row) => row.id === 'ev_bruno').movedDates, undefined, 'la seduta di un altro atleta resta');

  const occurrences = calendar.occurrencesIn(result.events, '2026-05-11', '2026-05-25')
    .filter((occ) => occ.id === 'ev_lun');
  assert.deepEqual(occurrences.map((occ) => occ.occurrenceDate), ['2026-05-14', '2026-05-18', '2026-05-25'],
    'l’occorrenza compare il 14 e la ricorrenza continua sulle altre date');
  assert.equal(occurrences[0].movedFrom, '2026-05-11');
  assert.equal(calendar.hasOccurrence(mine, '2026-05-11'), false, 'nella data d’origine non c’è più');
  assert.equal(calendar.hasOccurrence(mine, '2026-05-14'), true, 'nella data nuova sì');
  const reminders = calendar.remindersBetween(result.events, '2026-05-10', '2026-05-14')
    .filter((row) => row.eventId === 'ev_lun');
  assert.deepEqual(reminders.map((row) => row.date), ['2026-05-14'], 'il promemoria segue la data nuova');
});

test('sospendere le sedute: diventano saltate, senza promemoria né solleciti', function () {
  const state = freshState();
  const cleaned = calendar.cleanSpecialDay({
    type: 'infortunio', from: '2026-05-11', to: '2026-05-18', athleteIds: ['a1'], action: 'sospendi'
  });
  const result = calendar.applySpecialDay(state.calendar.events, cleaned.specialDay);
  assert.equal(result.suspended, 2, 'i due lunedì del periodo');
  assert.equal(result.moved, 0);
  const mine = result.events.find((row) => row.id === 'ev_lun');
  assert.deepEqual(mine.skippedDates, ['2026-05-11', '2026-05-18']);
  const occurrences = calendar.occurrencesIn(result.events, '2026-05-11', '2026-05-25')
    .filter((occ) => occ.id === 'ev_lun');
  assert.deepEqual(occurrences.map((occ) => occ.skipped), [true, true, false],
    'le sedute sospese restano visibili come saltate e la terza è da fare');
  assert.equal(occurrences[0].done, false);
  assert.deepEqual(calendar.reminderStages(occurrences[0]), [], 'una seduta sospesa non manda promemoria né solleciti');
  const reminders = calendar.remindersBetween(result.events, '2026-05-10', '2026-05-18')
    .filter((row) => row.eventId === 'ev_lun');
  assert.deepEqual(reminders.map((row) => row.date), [], 'le due sedute sospese non mandano promemoria');
  const later = calendar.remindersBetween(result.events, '2026-05-24', '2026-05-25')
    .filter((row) => row.eventId === 'ev_lun');
  assert.deepEqual(later.map((row) => row.date), ['2026-05-25'], 'la seduta della settimana dopo sì');
});

test('le sedute già fatte, già sospese e gli altri tipi non si toccano; senza atleti la giornata vale per tutti', function () {
  const state = freshState();
  state.calendar.events.push(mondayEvent({ id: 'ev_fatta', title: 'Fatta', doneDates: ['2026-05-11'] }));
  state.calendar.events.push(mondayEvent({ id: 'ev_saltata', title: 'Saltata', skippedDates: ['2026-05-11'] }));
  state.calendar.events.push(mondayEvent({ id: 'ev_fuori', title: 'Fuori periodo', startDate: '2026-06-01', endDate: '2026-06-01', skippedDates: [] }));
  state.calendar.events[0].recurrence = { freq: 'nessuna', days: [], dayOfMonth: 11, until: '' };
  state.calendar.events[1].recurrence = { freq: 'nessuna', days: [], dayOfMonth: 11, until: '' };
  const cleaned = calendar.cleanSpecialDay({ type: 'nota', from: '2026-05-11', to: '2026-05-11', action: 'sospendi' });
  assert.deepEqual(cleaned.specialDay.athleteIds, []);
  const result = calendar.applySpecialDay(state.calendar.events, cleaned.specialDay);
  const byId = {};
  result.events.forEach((row) => { byId[row.id] = row; });
  assert.deepEqual(byId.ev_lun.skippedDates, ['2026-05-11'], 'Anna è coperta');
  assert.deepEqual(byId.ev_bruno.skippedDates, ['2026-05-11'], 'senza atleti la giornata vale per tutti');
  assert.equal(byId.ev_fatta.skippedDates.length, 0, 'una seduta già fatta non si sospende');
  assert.deepEqual(byId.ev_saltata.skippedDates, ['2026-05-11'], 'una già saltata resta com’era e non conta');
  assert.equal(byId.ev_gara.skippedDates.length, 0, 'la gara non è una seduta');
  assert.equal(byId.ev_fuori.skippedDates.length, 0, 'fuori dal periodo non si tocca');
  assert.equal(result.suspended, 2, 'solo le due sedute ancora da fare nel periodo');
});

test('una seduta già spostata dentro un altro periodo si sposta ancora, senza doppioni', function () {
  const state = freshState();
  const first = calendar.cleanSpecialDay({
    type: 'viaggio', from: '2026-05-11', to: '2026-05-13', athleteIds: ['a1'], action: 'sposta'
  });
  const one = calendar.applySpecialDay(state.calendar.events, first.specialDay);
  const second = calendar.cleanSpecialDay({
    type: 'ferie', from: '2026-05-14', to: '2026-05-14', athleteIds: ['a1'], action: 'sposta'
  });
  const two = calendar.applySpecialDay(one.events, second.specialDay);
  assert.equal(two.moved, 1);
  const mine = two.events.find((row) => row.id === 'ev_lun');
  assert.deepEqual(mine.movedDates, [{ from: '2026-05-11', to: '2026-05-15' }],
    'lo spostamento si allunga al giorno dopo il secondo periodo');
  const dates = calendar.occurrencesIn(two.events, '2026-05-11', '2026-05-25')
    .filter((occ) => occ.id === 'ev_lun').map((occ) => occ.occurrenceDate);
  assert.deepEqual(dates, ['2026-05-15', '2026-05-18', '2026-05-25']);
});

test('annullare rimette le sedute com’erano e si ferma se il calendario è cambiato dopo', function () {
  const state = freshState();
  const before = JSON.stringify(state.calendar.events);
  const cleaned = calendar.cleanSpecialDay({
    type: 'ferie', from: '2026-05-11', to: '2026-05-13', athleteIds: ['a1'], action: 'sposta'
  });
  const applied = calendar.applySpecialDay(state.calendar.events, cleaned.specialDay);
  const undone = calendar.undoSpecialDay(applied.events, { changes: applied.changes });
  assert.equal(undone.error, undefined);
  assert.equal(undone.restored, 1);
  assert.equal(JSON.stringify(undone.events), before, 'le sedute tornano esattamente com’erano');

  const changed = applied.events.map((row) => {
    if (row.id !== 'ev_lun') return row;
    return Object.assign({}, row, { skippedDates: ['2026-05-20'] });
  });
  const refused = calendar.undoSpecialDay(changed, { changes: applied.changes });
  assert.equal(refused.code, 'calendar-special-changed');
  assert.match(refused.error, /cambiato/);

  const deleted = calendar.undoSpecialDay(applied.events.filter((row) => row.id !== 'ev_lun'), { changes: applied.changes });
  assert.equal(deleted.error, undefined, 'una seduta eliminata nel frattempo non blocca l’annullamento');

  const suspended = calendar.applySpecialDay(state.calendar.events, calendar.cleanSpecialDay({
    type: 'riposo', from: '2026-05-11', to: '2026-05-11', athleteIds: ['a1'], action: 'sospendi'
  }).specialDay);
  const back = calendar.undoSpecialDay(suspended.events, { changes: suspended.changes });
  assert.equal(JSON.stringify(back.events), before, 'anche la sospensione si annulla del tutto');
});

test('rotta: solo lo staff segna e annulla, con i ruoli del calendario', async function () {
  const state = freshState();
  const athlete = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'atleta', selfId: 'a1', body: { type: 'ferie', from: '2026-05-11' }
  });
  assert.equal(athlete.code, 403, 'l’atleta legge soltanto');
  const nutri = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'nutrizionista', isStaff: true, canWriteTraining: false, body: { type: 'ferie', from: '2026-05-11' }
  });
  assert.equal(nutri.code, 403, 'chi non scrive gli allenamenti non sposta le sedute');
  assert.equal(nutri.body.code, 'training-role-required');
  assert.equal((state.specialDays || []).length, 0, 'un rifiuto non segna niente');

  const badType = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, body: { type: 'boh', from: '2026-05-11' }
  });
  assert.equal(badType.code, 400);
  const reversed = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, body: { type: 'ferie', from: '2026-05-13', to: '2026-05-11' }
  });
  assert.equal(reversed.code, 400);
  assert.equal(state.specialDays.length, 0);
  assert.equal(state.calendar.events[0].movedDates, undefined);

  const refusedUndo = await callRoute(state, '/api/calendar/special-days/undo', 'POST', {
    role: 'atleta', selfId: 'a1', body: { id: 'sd_x' }
  });
  assert.equal(refusedUndo.code, 403);
});

test('rotta: segnare sposta le sedute, annullare le rimette, il piano e i pasti non cambiano', async function () {
  const state = freshState();
  const athletesBefore = JSON.stringify(state.athletes);
  const schemesBefore = JSON.stringify(state.schemes);
  const created = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true,
    body: { type: 'malattia', from: '2026-05-11', to: '2026-05-13', action: 'sposta', athleteIds: ['a1'], note: 'influenza' }
  });
  assert.equal(created.code, 200);
  assert.equal(created.body.ok, true);
  assert.equal(created.body.moved, 1);
  assert.equal(created.body.suspended, 0);
  const row = state.specialDays[0];
  assert.ok(row && row.id, 'la giornata è salvata con un identificativo');
  assert.equal(row.type, 'malattia');
  assert.equal(row.label, 'Malattia');
  assert.equal(row.from, '2026-05-11');
  assert.equal(row.to, '2026-05-13');
  assert.equal(row.note, 'influenza');
  assert.equal(row.createdBy, 'coach');
  assert.equal(row.changes.length, 1);
  assert.equal(row.changes[0].eventId, 'ev_lun');
  assert.deepEqual(state.calendar.events.find((e) => e.id === 'ev_lun').movedDates,
    [{ from: '2026-05-11', to: '2026-05-14' }]);
  assert.equal(created.body.events.length, 1, 'la risposta porta gli eventi toccati');
  assert.equal(created.body.events[0].id, 'ev_lun');
  const audit = state.audit.find((entry) => entry.action === 'calendar.special-day');
  assert.ok(audit, 'la giornata è nel registro');
  assert.equal(audit.target, row.id);
  assert.equal(audit.moved, 1);
  assert.equal(JSON.stringify(state.athletes), athletesBefore, 'pasti e piano dell’atleta non cambiano');
  assert.equal(JSON.stringify(state.schemes), schemesBefore, 'gli schemi non cambiano');

  const undone = await callRoute(state, '/api/calendar/special-days/undo', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, body: { id: row.id }
  });
  assert.equal(undone.code, 200);
  assert.equal(undone.body.restored, 1);
  assert.equal(state.specialDays.length, 0, 'annullare toglie la giornata');
  assert.equal(state.calendar.events.find((e) => e.id === 'ev_lun').movedDates, undefined,
    'le sedute tornano com’erano');
  assert.ok(state.audit.some((entry) => entry.action === 'calendar.special-day.undo'));
  assert.equal(JSON.stringify(state.athletes), athletesBefore);
  assert.equal(JSON.stringify(state.schemes), schemesBefore);

  const missing = await callRoute(state, '/api/calendar/special-days/undo', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, body: { id: row.id }
  });
  assert.equal(missing.code, 404, 'una giornata già annullata non c’è più');
});

test('rotta: se il salvataggio non riesce non cambia niente; se il calendario cambia dopo, l’annullamento si ferma', async function () {
  const state = freshState();
  const failed = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, save: false,
    body: { type: 'ferie', from: '2026-05-11', to: '2026-05-11', action: 'sospendi', athleteIds: ['a1'] }
  });
  assert.equal(failed.code, 503);
  assert.equal(state.specialDays.length, 0);
  assert.equal(state.calendar.events[0].skippedDates.length, 0, 'nessuna modifica a metà');

  const created = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true,
    body: { type: 'ferie', from: '2026-05-11', to: '2026-05-11', action: 'sospendi', athleteIds: ['a1'] }
  });
  assert.equal(created.code, 200);
  assert.equal(created.body.suspended, 1);
  const id = state.specialDays[0].id;
  /* Dopo la giornata, la stessa seduta viene saltata a mano in un'altra data. */
  const skipped = await callRoute(state, '/api/calendar/events/skip', 'POST', {
    role: 'coach', isStaff: true,
    body: { id: 'ev_lun', date: '2026-05-18', skipped: true }
  });
  assert.equal(skipped.code, 200);
  const refused = await callRoute(state, '/api/calendar/special-days/undo', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, body: { id: id }
  });
  assert.equal(refused.code, 409);
  assert.equal(refused.body.code, 'calendar-special-changed');
  assert.equal(state.specialDays.length, 1, 'la giornata resta');
  assert.deepEqual(state.calendar.events[0].skippedDates, ['2026-05-11', '2026-05-18'], 'il calendario non cambia');

  const undoFailed = await callRoute(state, '/api/calendar/special-days/undo', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, save: false, body: { id: id }
  });
  assert.equal(undoFailed.code, 409, 'prima si toglie la modifica successiva');
});

test('la giornata segnata entra nei conflitti delle proposte AI', async function () {
  const state = freshState();
  const created = await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true, today: '2026-12-02',
    body: { type: 'malattia', from: '2026-12-04', to: '2026-12-04', action: 'sospendi', athleteIds: ['a1'] }
  });
  assert.equal(created.code, 200);
  const proposal = {
    kind: 'training', title: 'Settimana', note: '',
    sessions: [{ day: 4, title: 'Lungo', sport: 'ciclismo', minutes: 120, load: 'moderato', note: '' }]
  };
  const conflicts = ai.proposalConflicts(proposal, state, state.athletes[0], { today: '2026-12-02' })
    .filter((row) => row.type === 'illness-injury');
  assert.ok(conflicts.some((row) => /2026-12-04/.test(row.detail) && /malattia/i.test(row.detail)),
    'la proposta che mette una seduta nella giornata di malattia lo dice');
});

test('GET /api/calendar porta le giornate del periodo e l’atleta vede solo le proprie', async function () {
  const state = freshState();
  await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true,
    body: { type: 'ferie', from: '2026-05-11', to: '2026-05-12', action: 'sospendi', athleteIds: ['a1'] }
  });
  await callRoute(state, '/api/calendar/special-days', 'POST', {
    role: 'coach', isStaff: true, canWriteTraining: true,
    body: { type: 'riposo', from: '2026-06-01', to: '2026-06-01', action: 'sospendi', athleteIds: [] }
  });
  const mine = await callRoute(state, '/api/calendar', 'GET', {
    role: 'atleta', selfId: 'a1', query: { from: '2026-05-01', to: '2026-05-31' }
  });
  assert.equal(mine.code, 200);
  assert.deepEqual(mine.body.specialDays.map((row) => row.type), ['ferie'], 'solo la giornata che lo riguarda e nel periodo');
  const bruno = await callRoute(state, '/api/calendar', 'GET', {
    role: 'atleta', selfId: 'a2', query: { from: '2026-05-01', to: '2026-06-30' }
  });
  assert.deepEqual(bruno.body.specialDays.map((row) => row.type), ['riposo'], 'la ferie di Anna non è di Bruno; il riposo è per tutti');
  const staff = await callRoute(state, '/api/calendar', 'GET', {
    role: 'coach', isStaff: true, query: { from: '2026-05-01', to: '2026-06-30' }
  });
  assert.equal(staff.body.specialDays.length, 2);
  assert.ok(Array.isArray(staff.body.specialTypes));
});

test('interfaccia: giornate speciali nel calendario dello staff, in sola lettura per l’atleta', function () {
  const ui = fs.readFileSync(path.join(root, 'extras-calendar.js'), 'utf8');
  assert.match(ui, /function specialCard\(\)/, 'manca il riquadro delle giornate speciali');
  assert.match(ui, /id="calSpecialType"/);
  assert.match(ui, /id="calSpecialFrom"/);
  assert.match(ui, /id="calSpecialTo"/);
  assert.match(ui, /id="calSpecialAction"/);
  assert.match(ui, /id="calSpecialNote"/);
  assert.match(ui, /class="calSpecialAthlete"/);
  assert.match(ui, /data-cal-special-save="1"/);
  assert.match(ui, />Segna giornata speciale</);
  assert.match(ui, /data-cal-special-undo="/);
  assert.match(ui, />Annulla</);
  assert.match(ui, /'\/api\/calendar\/special-days'/);
  assert.match(ui, /'\/api\/calendar\/special-days\/undo'/);
  assert.match(ui, /Giornate speciali/);
  assert.match(ui, /Pasti e piano non cambiano/, 'il riquadro dice che pasti e piano non cambiano');
  assert.match(ui, /specialsOnDate\(date\)/, 'le giornate si vedono nelle celle del mese');
  const athleteCard = ui.slice(ui.indexOf('function athleteSpecialDays(athlete) {'), ui.indexOf('function athleteUpcoming(athlete) {'));
  assert.match(athleteCard, /sola lettura/, 'l’atleta legge le giornate in sola lettura');
  assert.doesNotMatch(athleteCard, /data-cal-|btn/, 'l’atleta non ha comandi sulle giornate');
  assert.match(ui, /var specials = athleteSpecialDays\(athlete\)/);
  assert.match(ui, /if \(!occurrences\.length\) return specials;/);
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /specialDays: \(state\.specialDays \|\| \[\]\)\.filter/, 'lo stato dell’atleta porta le giornate in sola lettura');
  assert.match(server, /calendar: \{ events: \(state\.calendar && Array\.isArray\(state\.calendar\.events\)\) \? state\.calendar\.events : \[\] \}/,
    'lo stato dello staff porta il calendario della scheda Calendario');
});

test('HTTP: il calendario dello staff riceve eventi e giornate, l’atleta le vede in sola lettura, annullare ripristina', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-special-'));
  const password = crypto.randomBytes(18).toString('hex');
  const secret = crypto.randomBytes(32).toString('hex');
  let child;
  let base = '';
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill();
      await done;
    }
    child = null;
  }
  t.after(async function () {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const port = portPick();
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
      FC_SECRET_KEY: secret, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* attesa */ }
    if (child.exitCode !== null) assert.fail('server terminato durante l’avvio');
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
    let payload = {};
    try { payload = await response.json(); } catch (_) { payload = {}; }
    return { status: response.status, body: payload };
  }

  const coachLogin = await request('POST', '/api/login', '', { user: 'coach', pass: password });
  assert.equal(coachLogin.status, 200, 'login coach: ' + JSON.stringify(coachLogin.body).slice(0, 200));
  const coach = coachLogin.body.token;
  const coachState = (await request('GET', '/api/state', coach)).body;
  const athlete = coachState.athletes[0];
  assert.ok(athlete && athlete.id, 'nessun atleta di esempio');
  assert.ok(coachState.calendar && Array.isArray(coachState.calendar.events), 'lo stato dello staff porta il calendario');
  assert.ok(Array.isArray(coachState.specialDays), 'lo stato dello staff porta le giornate speciali');
  const athleteUser = coachState.auth && coachState.auth[athlete.id] && coachState.auth[athlete.id].user;
  const invite = await request('POST', '/api/invites', coach, { athleteId: athlete.id });
  assert.equal(invite.status, 200);
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.body.url || '');
  assert.ok(inviteToken, 'l’invito non porta il token');
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  const accepted = await request('POST', '/api/invite/' + encodeURIComponent(inviteToken[1]), '', { password: athletePass });
  assert.equal(accepted.status, 200);
  const athleteLogin = await request('POST', '/api/login', '', { user: athleteUser, pass: athletePass });
  assert.equal(athleteLogin.status, 200);
  const athleteToken = athleteLogin.body.token;

  const event = await request('POST', '/api/calendar/events', coach, {
    title: 'Lungo in bici', type: 'allenamento', startDate: '2026-12-07', endDate: '2026-12-07',
    time: '09:00', minutes: 150, load: 'moderato', athleteIds: [athlete.id],
    recurrence: { freq: 'nessuna' }
  });
  assert.equal(event.status, 200, 'evento: ' + JSON.stringify(event.body).slice(0, 200));
  const eventId = event.body.event.id;
  const special = await request('POST', '/api/calendar/special-days', coach, {
    type: 'ferie', from: '2026-12-07', to: '2026-12-08', action: 'sposta',
    athleteIds: [athlete.id], note: 'trasferta'
  });
  assert.equal(special.status, 200, 'giornata speciale: ' + JSON.stringify(special.body).slice(0, 200));
  assert.equal(special.body.moved, 1);
  const specialId = special.body.specialDay.id;

  const afterCoach = (await request('GET', '/api/state', coach)).body;
  const movedEvent = afterCoach.calendar.events.find((row) => row.id === eventId);
  assert.deepEqual(movedEvent.movedDates, [{ from: '2026-12-07', to: '2026-12-09' }],
    'la seduta si è spostata dopo il periodo');
  assert.equal(afterCoach.specialDays.length, 1, 'la giornata è nello stato dello staff');
  assert.equal(afterCoach.specialDays[0].label, 'Ferie');

  const calWindow = await request('GET', '/api/calendar?from=2026-12-07&to=2026-12-10', coach);
  assert.equal(calWindow.status, 200);
  const movedOcc = calWindow.body.occurrences.find((occ) => occ.id === eventId);
  assert.equal(movedOcc.occurrenceDate, '2026-12-09', 'l’occorrenza compare dopo il periodo');
  assert.equal(movedOcc.movedFrom, '2026-12-07');
  assert.equal(calWindow.body.specialDays.length, 1);

  const ownState = (await request('GET', '/api/state', athleteToken)).body;
  assert.equal(ownState.specialDays.length, 1, 'l’atleta vede la giornata speciale');
  assert.equal(ownState.specialDays[0].from, '2026-12-07');
  assert.equal(ownState.specialDays[0].label, 'Ferie');
  assert.equal(ownState.specialDays[0].note, 'trasferta');
  assert.equal(ownState.specialDays[0].changes, undefined, 'l’atleta non riceve i dati per annullare');
  assert.equal(ownState.specialDays[0].athleteIds, undefined);
  const athleteWrite = await request('POST', '/api/calendar/special-days', athleteToken, { type: 'ferie', from: '2026-12-07' });
  assert.equal(athleteWrite.status, 403, 'l’atleta non segna giornate');

  const undone = await request('POST', '/api/calendar/special-days/undo', coach, { id: specialId });
  assert.equal(undone.status, 200);
  const restored = (await request('GET', '/api/state', coach)).body;
  assert.equal(restored.specialDays.length, 0, 'annullare toglie la giornata');
  const backEvent = restored.calendar.events.find((row) => row.id === eventId);
  assert.deepEqual(backEvent.movedDates || [], [], 'la seduta torna nella data d’origine');
  const backWindow = await request('GET', '/api/calendar?from=2026-12-07&to=2026-12-07', coach);
  assert.ok(backWindow.body.occurrences.some((occ) => occ.id === eventId && occ.occurrenceDate === '2026-12-07'));
  const athleteAfter = (await request('GET', '/api/state', athleteToken)).body;
  assert.equal(athleteAfter.specialDays.length, 0, 'anche l’atleta non vede più la giornata');
});
