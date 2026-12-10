/* Unit test per le migrazioni dello stato.
   Run: node --test test/migrations.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const migrations = require('../migrations.js');
const seed = require('../data.js');

function makeState_v1() {
  return {
    v: 1,
    schemaVersion: 1,
    foods: seed.DEFAULT_FOODS.slice(0, 5).map(function (f) { return Object.assign({}, f); }),
    schemes: seed.buildDefaultSchemes(),
    athletes: seed.buildDefaultAthletes(),
    savedStudies: []
  };
}

function makeState_v2() {
  var s = makeState_v1();
  s.schemaVersion = 2;
  s.foods.forEach(function (f) {
    if (!f.source) f.source = { type: 'legacy', label: 'Dato storico', verified: false };
  });
  return s;
}

test('migrateState: v1 → v8 aggiunge gruppi, notifiche, ricette e piani gara', function () {
  var state = makeState_v1();
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.ok(Array.isArray(result.groups), 'groups should be array');
  assert.ok(Array.isArray(result.notifications), 'notifications should be array');
  assert.ok(Array.isArray(result.recipes), 'recipes should be array');
  assert.ok(Array.isArray(result.racePlans), 'racePlans should be array');
  /* Il catalogo non nasce dalla migrazione (lo completa il server all'avvio). */
  assert.strictEqual(result.recipes.length, 0);
});

test('migrateState: v2 → v8 aggiunge gruppi e notifiche', function () {
  var state = makeState_v2();
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.ok(Array.isArray(result.groups));
  assert.ok(Array.isArray(result.notifications));
  assert.ok(Array.isArray(result.recipes));
  assert.ok(Array.isArray(result.racePlans));
});

test('migrateState: v3 → v8 conserva gruppi e notifiche', function () {
  var state = makeState_v2();
  state.schemaVersion = 3;
  state.groups = [{ id: 'g1', name: 'Test', ids: [] }];
  state.notifications = [{ id: 'n1', text: 'ciao' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.strictEqual(result.groups.length, 1);
  assert.strictEqual(result.notifications.length, 1);
});

test('migrateState: v4 → v8 conserva ricette e piani gara esistenti', function () {
  var state = makeState_v2();
  state.schemaVersion = 4;
  state.recipes = [{ id: 'r1', name: 'Pasta' }];
  state.racePlans = [{ id: 'rp1', name: 'Gara' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.strictEqual(result.recipes.length, 1);
  assert.strictEqual(result.racePlans.length, 1);
});

test('migrateState: v4 → v8 aggiunge traguardi, serie e periodizzazione', function () {
  var state = makeState_v2();
  state.schemaVersion = 4;
  state.athletes[0].foodLog = [{ id: 'fl1' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.ok(Array.isArray(result.athletes[0].achievements));
  assert.ok(result.athletes[0].streak);
  assert.ok(result.athletes[0].carbPeriodization);
  assert.strictEqual(result.athletes[0].weightGoal, null);
});

test('migrateState: v6 → v8 unisce gli upload legacy nelle attività condivise', function () {
  var state = makeState_v2();
  state.schemaVersion = 6;
  var a = state.athletes[0];
  a.activities = [{ id: 'strava_1', name: 'Giro', date: '2026-03-01' }];
  a.integrations = {
    strava: { connected: true, accessToken: 't', refreshToken: 'r' },
    garmin: { connected: true, token: 'g-token' },
    wahoo: { connected: true, token: 'w-token' },
    trainingpeaks: { connected: true, token: 'tp-token' },
    uploads: [
      { id: 'fit_aaa', name: 'Attività FIT', date: '2026-03-02' },
      { id: 'strava_1', name: 'Giro', date: '2026-03-01' } /* duplicato */
    ]
  };
  var result = migrations.migrateState(state);
  var migrated = result.athletes[0];
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  var ids = migrated.activities.map(function (x) { return x.id; });
  assert.ok(ids.indexOf('strava_1') >= 0);
  assert.ok(ids.indexOf('fit_aaa') >= 0);
  assert.strictEqual(migrated.activities.length, 2, 'le attività duplicate devono restare una sola volta');
  assert.ok(!migrated.integrations.uploads, 'gli upload legacy vanno rimossi da integrations');
  assert.ok(migrated.integrations.strava, 'il collegamento Strava va conservato');
  assert.ok(!migrated.integrations.garmin, 'il token Garmin senza connettore va rimosso');
  assert.ok(!migrated.integrations.wahoo, 'il token Wahoo senza connettore va rimosso');
  assert.ok(!migrated.integrations.trainingpeaks, 'il token TrainingPeaks senza connettore va rimosso');
});

test('migrateState: v6 → v8 imposta lo sport con il valore predefinito', function () {
  var state = makeState_v2();
  state.schemaVersion = 6;
  state.athletes[0].primarySport = 'nuoto'; /* valore non valido */
  var result = migrations.migrateState(state);
  assert.strictEqual(result.athletes[0].primarySport, 'entrambi');

  state.athletes[1].primarySport = 'corsa';
  var kept = migrations.migrateState(state);
  assert.strictEqual(kept.athletes[1].primarySport, 'corsa', 'un valore valido va conservato');
});

test('migrateState: v7 → v8 aggiunge valutazioni, benessere, ricette assegnate e contatti', function () {
  var state = makeState_v2();
  state.schemaVersion = 7;
  var result = migrations.migrateState(state);
  var a = result.athletes[0];
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.ok(Array.isArray(a.tests), 'manca l’elenco delle valutazioni');
  assert.ok(Array.isArray(a.wellness), 'manca il benessere dalle integrazioni');
  assert.ok(Array.isArray(a.assignedRecipes), 'mancano le ricette assegnate');
  assert.ok(a.contact && typeof a.contact === 'object', 'manca il contatto per i canali');
  assert.ok(result.coachProfile && typeof result.coachProfile === 'object', 'manca il profilo del coach');
});

test('migrateState: le valutazioni già presenti sopravvivono alla migrazione', function () {
  var state = makeState_v2();
  state.schemaVersion = 7;
  state.athletes[0].tests = [{ id: 't1', kind: 'bia', date: '2026-03-01', fatPct: 12 }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.athletes[0].tests.length, 1);
  assert.strictEqual(result.athletes[0].tests[0].fatPct, 12);
});

test('migrateState: migrare una seconda volta uno stato già v8 è idempotente', function () {
  var state = makeState_v2();
  state.schemaVersion = 6;
  state.athletes[0].activities = [{ id: 'csv_1', name: 'Corsa', review: { decision: 'keep', at: 1 } }];
  var once = migrations.migrateState(state);
  var twice = migrations.migrateState(JSON.parse(JSON.stringify(once)));
  assert.strictEqual(twice.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  assert.strictEqual(twice.athletes[0].activities.length, 1);
  assert.strictEqual(twice.athletes[0].activities[0].review.decision, 'keep');
  assert.strictEqual(twice.athletes[0].tests.length, once.athletes[0].tests.length);
});

test('migrateState: il tema salvato dall’amministratore sopravvive', function () {
  var state = makeState_v2();
  state.schemaVersion = 7;
  state.settings = { theme: { cream: '#FFF7E8', red: '#AA1122', charcoal: '#101112' } };
  var result = migrations.migrateState(state);
  assert.strictEqual(result.settings.theme.cream, '#FFF7E8');
  assert.strictEqual(result.settings.theme.red, '#AA1122');
});

test('migrateState: rifiuta versione futura e dice al server cosa fare', function () {
  var state = makeState_v2();
  state.schemaVersion = 99;
  var error = null;
  try { migrations.migrateState(state); } catch (e) { error = e; }
  assert.ok(error, 'la migrazione deve rifiutare un archivio più nuovo');
  assert.match(error.message, /più nuova del server/);
  assert.strictEqual(error.code, 'archive-too-new');
  assert.strictEqual(error.archiveVersion, 99);
  assert.strictEqual(error.serverVersion, migrations.CURRENT_SCHEMA_VERSION);
});

test('migrateState: rifiuta stato senza foods/schemes/athletes', function () {
  assert.throws(function () { migrations.migrateState({}); }, /formato archivio non valido/);
  assert.throws(function () { migrations.migrateState(null); }, /formato archivio non valido/);
});

test('migrateState: aggiunge source ai cibi legacy', function () {
  var state = makeState_v1();
  var result = migrations.migrateState(state);
  result.foods.forEach(function (food) {
    assert.ok(food.source, 'food ' + food.id + ' should have source after migration');
    assert.strictEqual(food.source.type, 'legacy');
  });
});

test('migrateState: v17 → v18 aggiunge la proprietà dell’atleta senza inventarla', function () {
  const s = makeState_v2();
  s.schemaVersion = 17;
  s.athletes[0].coachId = undefined;
  s.athletes[1].coachId = 'st_qa_coach';
  const result = migrations.migrateState(s);
  assert.strictEqual(result.schemaVersion, 18);
  assert.strictEqual(result.athletes[0].coachId, '', 'la migrazione non inventa un proprietario');
  assert.strictEqual(result.athletes[1].coachId, 'st_qa_coach', 'un proprietario che c’era resta');
});

test('CURRENT_SCHEMA_VERSION è 18', function () {
  assert.strictEqual(migrations.CURRENT_SCHEMA_VERSION, 18);
});

test('migrateState: v8 → v12 aggiunge salute, calendario, comunicazioni e connessioni', function () {
  var state = makeState_v2();
  state.schemaVersion = 8;
  var result = migrations.migrateState(state);
  var a = result.athletes[0];
  assert.strictEqual(result.schemaVersion, migrations.CURRENT_SCHEMA_VERSION);
  ['metrics', 'bloodPanels', 'visits', 'injuries', 'attachments', 'consents'].forEach(function (key) {
    assert.ok(Array.isArray(a[key]), 'manca l’elenco ' + key);
  });
  assert.ok(result.calendar && Array.isArray(result.calendar.events), 'manca il calendario');
  assert.ok(result.comms && Array.isArray(result.comms.items), 'mancano le comunicazioni');
  assert.ok(result.comms && Array.isArray(result.comms.queue), 'manca la coda di consegna');
  assert.ok(a.notify && Array.isArray(a.notify.channels), 'mancano le preferenze di notifica');
  assert.ok(result.providers && typeof result.providers === 'object', 'mancano le credenziali dei provider');
  assert.ok(a.nutrition && typeof a.nutrition === 'object', 'mancano le chiavi nutrizionali');
});

test('migrateState: salute e calendario già presenti non vengono azzerati', function () {
  var state = makeState_v2();
  state.schemaVersion = 11;
  state.athletes[0].metrics = [{ id: 'hm_1', date: '2026-03-01', weight: 70 }];
  state.calendar = { events: [{ id: 'ev_1', title: 'Gara', startDate: '2026-04-01', athleteIds: [] }] };
  var result = migrations.migrateState(state);
  assert.strictEqual(result.athletes[0].metrics.length, 1);
  assert.strictEqual(result.calendar.events.length, 1);
});

test('v12 → v13 conserva i dati e inizializza il percorso in modo idempotente', () => {
  const s = makeState_v1();
  s.schemaVersion = 12;
  s.athletes[0].foodLog = [{ id: 'existing', date: '2026-11-29' }];
  const result = migrations.migrateState(s);
  assert.equal(result.schemaVersion, 18);
  assert.deepEqual(result.athletes[0].fuelTrials, []);
  assert.deepEqual(result.athletes[0].planRequests, []);
  assert.deepEqual(result.athletes[0].planHistory, []);
  assert.equal(result.athletes[0].planRevision, 0);
  assert.equal(result.athletes[0].foodLog[0].id, 'existing');
  const before = JSON.stringify(result);
  assert.equal(JSON.stringify(migrations.migrateState(result)), before);
});
