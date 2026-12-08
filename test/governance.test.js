'use strict';

const test = require('node:test');
const assert = require('node:assert');

const engagement = require('../engagement.js');
const drill = require('../restore-drill.js');
const privacy = require('../privacy.js');
const staff = require('../staff.js');
const access = require('../access.js');
const { CURRENT_SCHEMA_VERSION } = require('../migrations.js');

function baseState() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    athletes: [{
      id: 'a_1',
      name: 'Anna Bianchi',
      log: [
        { id: 'l1', date: '2026-11-28', weight: 69.9 },
        { id: 'l2', date: '2026-11-30', weight: 69.2 }
      ],
      foodLog: [{ id: 'f1', date: '2026-11-30', grams: 80 }],
      activities: [{ id: 'at1', date: '2026-11-29' }],
      notes: [{ id: 'n1', date: '2026-11-29', text: 'ciao' }],
      metrics: [{ id: 'm1', key: 'weight', y: 70 }],
      attachments: [{ id: 'att1', file: 'referto.pdf' }],
      consents: []
    }],
    foods: [{ id: 'fd1', name: 'Pane' }],
    schemes: [{ id: 's1', name: 'Base' }],
    auth: { a_1: { user: 'anna', password: access.makePassword('PasswordLunga123') } },
    ops: { lastBackupAt: Date.now() },
    consents: [],
    deletions: [],
    staff: []
  };
}

test('promemoria: check-in solo nell’ora scelta e se manca oggi', function () {
  const athlete = baseState().athletes[0];
  const config = engagement.normalizeConfig({ enabled: true, checkinHour: 20 });
  const notYet = engagement.plan({ athlete, today: '2026-12-01', hour: 19, weekday: 3, config, sent: {} });
  assert.strictEqual(notYet, null);
  const due = engagement.plan({ athlete, today: '2026-12-01', hour: 20, weekday: 3, config, sent: {} });
  assert.ok(due && due.kind === 'checkin');
  const sent = { 'checkin:2026-12-01': true };
  assert.strictEqual(engagement.plan({ athlete, today: '2026-12-01', hour: 20, weekday: 3, config, sent }), null);
  /* Già fatto il check-in di oggi: nessun promemoria. */
  const done = Object.assign({}, athlete, { log: athlete.log.concat([{ id: 'l3', date: '2026-12-01' }]) });
  assert.strictEqual(engagement.plan({ athlete: done, today: '2026-12-01', hour: 20, weekday: 3, config, sent: {} }), null);
});

test('promemoria: nessun sollecito a chi è fermo da più di tre settimane', function () {
  const athlete = Object.assign({}, baseState().athletes[0], {
    log: [{ id: 'old', date: '2026-10-01', weight: 70 }],
    foodLog: [],
    activities: []
  });
  const config = engagement.normalizeConfig({ enabled: true, checkinHour: 20 });
  assert.strictEqual(engagement.plan({ athlete, today: '2026-11-30', hour: 20, weekday: 3, config, sent: {} }), null);
});

test('promemoria: peso il lunedì solo se manca da una settimana', function () {
  const athlete = baseState().athletes[0];
  const config = engagement.normalizeConfig({ enabled: true, checkinHour: 20, weeklyWeight: true });
  const monday = engagement.plan({ athlete, today: '2026-11-30', hour: 9, weekday: 1, config, sent: {} });
  assert.strictEqual(monday, null, 'peso registrato oggi: nessun promemoria');
  const stale = Object.assign({}, athlete, {
    log: [{ id: 'w', date: '2026-11-16', weight: 70.5 }],
    foodLog: [{ id: 'f', date: '2026-11-29' }]
  });
  const nudge = engagement.plan({ athlete: stale, today: '2026-11-30', hour: 9, weekday: 1, config, sent: {} });
  assert.ok(nudge && nudge.kind === 'weight');
});

test('prova di ripristino: una copia valida è ripristinabile', function () {
  const live = baseState();
  const result = drill.inspect({ snapshot: JSON.parse(JSON.stringify(live)), live: live });
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.counts.athletes, 1);
  assert.strictEqual(result.counts.foods, 1);
  const failed = result.checks.filter(function (c) { return !c.ok; });
  assert.deepStrictEqual(failed.map(function (c) { return c.id; }), []);
});

test('prova di ripristino: una copia rotta non passa', function () {
  const broken = { athletes: [], foods: [] };
  const result = drill.inspect({ snapshot: broken, live: baseState() });
  assert.strictEqual(result.ok, false);
  assert.ok(result.checks.some(function (c) { return c.id === 'format' && c.blocking && !c.ok; }));
  const invalid = drill.inspect({ snapshot: { athletes: 'x', foods: [], schemes: [] } });
  assert.strictEqual(invalid.ok, false);
});

test('prova di ripristino: segnala le sessioni rimaste nella copia', function () {
  const snapshot = baseState();
  snapshot.sessions = [{ hash: 'abc', role: 'admin' }];
  const result = drill.inspect({ snapshot: snapshot, live: baseState() });
  const sessions = result.checks.find(function (c) { return c.id === 'sessions'; });
  assert.ok(sessions && !sessions.ok);
  /* La voce dice la condizione e il dettaglio cosa si è trovato: una voce che
     affermava «nessuna sessione» con sotto «la copia contiene sessioni» si leggeva
     come una contraddizione. */
  assert.match(sessions.label, /non porta sessioni attive/);
  assert.match(sessions.detail, /1 sessione/);
});

test('prova di ripristino: le voci si leggono dal codice, non dalla copia salvata', function () {
  /* Una prova salvata porta le misure, non le parole: il pannello rilegge
     l'etichetta dal codice, così una prova vecchia non mostra una frase corretta
     che però continua a leggersi sbagliata. */
  assert.equal(drill.labelOf('sessions'), 'La copia non porta sessioni attive');
  assert.equal(drill.labelOf('freshness'), 'La copia è aggiornata come l’archivio in uso');
  assert.equal(drill.labelOf('sconosciuto'), '');
  const server = require('node:fs').readFileSync('server.js', 'utf8');
  const route = server.slice(server.indexOf("'/api/admin/restore-drill'"));
  assert.match(route.slice(0, 1200), /labelOf\(c && c\.id\)/, 'il pannello non rilegge le etichette dal codice');
});

test('esportazione: nessuna credenziale e dati completi', function () {
  const state = baseState();
  const athlete = Object.assign({}, state.athletes[0], { password: { salt: 's', hash: 'h' } });
  state.athletes = [athlete];
  const out = privacy.athleteExport(state, athlete, { now: 1000 });
  assert.strictEqual(out.format, 'fuel-coach-export');
  assert.strictEqual(out.athlete, 'a_1');
  assert.strictEqual(out.profile.password, undefined);
  assert.strictEqual(out.profile.log.length, 2);
  assert.strictEqual(out.messages.length, 1);
});

test('cancellazione: rimuove atleta, credenziali e riferimenti, con ricevuta', function () {
  const state = baseState();
  state.groups = [{ id: 'g1', ids: ['a_1', 'a_2'] }];
  state.invites = [{ athleteId: 'a_1' }, { athleteId: 'a_2' }];
  state.calendar = { events: [{ id: 'e1', athleteIds: ['a_1'] }] };
  state.notifications = [{ id: 'n1', to: 'a_1' }, { id: 'n2', to: 'coach' }];
  const removed = privacy.removeAthlete(state, 'a_1', { by: 'atleta', at: 5000 });
  assert.ok(removed && removed.receipt);
  assert.strictEqual(removed.receipt.counts.checkins, 2);
  assert.strictEqual(state.athletes.length, 0);
  assert.strictEqual(state.auth.a_1, undefined);
  assert.deepStrictEqual(state.groups[0].ids, ['a_2']);
  assert.strictEqual(state.invites.length, 1);
  assert.deepStrictEqual(state.calendar.events[0].athleteIds, []);
  assert.strictEqual(state.notifications.length, 1);
  assert.strictEqual(state.deletions.length, 1);
  assert.strictEqual(removed.receipt.name, 'Anna Bianchi');
});

test('consenso sanitario: registrato, revocato e leggibile', function () {
  const state = baseState();
  const athlete = state.athletes[0];
  privacy.recordConsent(state, { athlete: athlete, granted: true, at: 10, ip: '1.2.3.4' });
  assert.strictEqual(privacy.activeConsent(state, athlete).granted, true);
  privacy.recordConsent(state, { athlete: athlete, granted: false, at: 20 });
  const latest = privacy.activeConsent(state, athlete);
  assert.strictEqual(latest.granted, false);
  assert.strictEqual(latest.rows, 2);
  assert.strictEqual(athlete.consents.length, 2);
});

test('staff: creazione, password generata e accesso verificato', function () {
  const state = baseState();
  const made = staff.create(state, { name: 'Giulia Rossi', user: 'Giulia.Rossi', role: 'coach' }, { reserved: ['coach', 'admin'] });
  assert.ok(!made.error, made.error);
  assert.strictEqual(made.staff.user, 'giulia.rossi');
  assert.ok(made.password && made.password.length >= 12);
  const row = staff.find(state, 'GIULIA.ROSSI');
  assert.strictEqual(staff.verify(row, made.password), true);
  assert.strictEqual(staff.verify(row, 'sbagliata'), false);
  assert.strictEqual(made.staff.password, undefined, 'la password non esce mai in chiaro');
});

test('staff: nomi riservati, duplicati e disattivazione', function () {
  const state = baseState();
  const reserved = staff.create(state, { name: 'X', user: 'coach' }, { reserved: ['coach'] });
  assert.ok(reserved.error);
  const bad = staff.create(state, { name: '', user: 'ok.user' });
  assert.ok(bad.error);
  const first = staff.create(state, { name: 'Uno', user: 'uno.uno' });
  assert.ok(first.staff);
  const duplicate = staff.create(state, { name: 'Due', user: 'uno.uno' });
  assert.ok(duplicate.error);
  const changed = staff.update(state, { id: first.staff.id, disabled: true });
  assert.strictEqual(changed.staff.disabled, true);
  const row = staff.byId(state, first.staff.id);
  assert.strictEqual(staff.verify(row, 'qualunque'), false, 'un account disattivato non entra');
  const reset = staff.update(state, { id: first.staff.id, resetPassword: true });
  assert.ok(reset.password && reset.password.length >= 12);
  staff.update(state, { id: first.staff.id, disabled: false });
  assert.strictEqual(staff.verify(row, reset.password), true);
});

test('staff: ricerca e verifica funzionano anche passando la sola lista', function () {
  const rows = [{ id: 'st_1', user: 'mario.rossi', name: 'Mario', role: 'coach', password: access.makePassword('PasswordLunga123'), disabled: false }];
  assert.strictEqual(staff.find(rows, 'MARIO.ROSSI').id, 'st_1');
  assert.strictEqual(staff.verify(staff.find(rows, 'mario.rossi'), 'PasswordLunga123'), true);
});
