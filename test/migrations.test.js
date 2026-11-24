/* Unit tests per le migrazioni dello stato.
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

test('migrateState: v1 → v7 aggiunge groups, notifications, recipes, racePlans', function () {
  var state = makeState_v1();
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, 7);
  assert.ok(Array.isArray(result.groups), 'groups should be array');
  assert.ok(Array.isArray(result.notifications), 'notifications should be array');
  assert.ok(Array.isArray(result.recipes), 'recipes should be array');
  assert.ok(Array.isArray(result.racePlans), 'racePlans should be array');
  assert.strictEqual(result.groups.length, 0);
  assert.strictEqual(result.notifications.length, 0);
  assert.strictEqual(result.recipes.length, 0);
  assert.strictEqual(result.racePlans.length, 0);
});

test('migrateState: v2 → v7 aggiunge groups, notifications, recipes, racePlans', function () {
  var state = makeState_v2();
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, 7);
  assert.ok(Array.isArray(result.groups));
  assert.ok(Array.isArray(result.notifications));
  assert.ok(Array.isArray(result.recipes));
  assert.ok(Array.isArray(result.racePlans));
});

test('migrateState: v3 → v7 aggiunge recipes e racePlans', function () {
  var state = makeState_v2();
  state.schemaVersion = 3;
  state.groups = [{ id: 'g1', name: 'Test', ids: [] }];
  state.notifications = [{ id: 'n1', text: 'ciao' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, 7);
  assert.strictEqual(result.groups.length, 1);
  assert.strictEqual(result.notifications.length, 1);
  assert.ok(Array.isArray(result.recipes));
  assert.ok(Array.isArray(result.racePlans));
});

test('migrateState: v5 → v7 conserva i campi esistenti', function () {
  var state = makeState_v2();
  state.schemaVersion = 4;
  state.groups = [{ id: 'g1', name: 'Test', ids: [] }];
  state.notifications = [{ id: 'n1', text: 'ciao' }];
  state.recipes = [{ id: 'r1', name: 'Pasta' }];
  state.racePlans = [{ id: 'rp1', name: 'Gara' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, 7);
  assert.strictEqual(result.groups.length, 1);
  assert.strictEqual(result.notifications.length, 1);
  assert.strictEqual(result.recipes.length, 1);
  assert.strictEqual(result.racePlans.length, 1);
});

test('migrateState: v5 → v7 aggiunge achievements, streak, carbPeriodization, weightGoal', function () {
  var state = makeState_v2();
  state.schemaVersion = 4;
  state.athletes[0].foodLog = [{ id: 'fl1' }];
  var result = migrations.migrateState(state);
  assert.strictEqual(result.schemaVersion, 7);
  assert.ok(Array.isArray(result.athletes[0].achievements));
  assert.ok(result.athletes[0].streak);
  assert.ok(result.athletes[0].carbPeriodization);
  assert.strictEqual(result.athletes[0].weightGoal, null);
});

test('migrateState: v6 → v7 unisce gli upload legacy nelle attività condivise', function () {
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
  assert.strictEqual(result.schemaVersion, 7);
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

test('migrateState: v6 → v7 imposta primarySport con il valore predefinito', function () {
  var state = makeState_v2();
  state.schemaVersion = 6;
  state.athletes[0].primarySport = 'nuoto'; /* valore non valido */
  var result = migrations.migrateState(state);
  assert.strictEqual(result.athletes[0].primarySport, 'entrambi');

  state.athletes[1].primarySport = 'corsa';
  var kept = migrations.migrateState(state);
  assert.strictEqual(kept.athletes[1].primarySport, 'corsa', 'un valore valido va conservato');
});

test('migrateState: migrare una seconda volta uno stato già v7 è idempotente', function () {
  var state = makeState_v2();
  state.schemaVersion = 6;
  state.athletes[0].activities = [{ id: 'csv_1', name: 'Corsa', review: { decision: 'keep', at: 1 } }];
  var once = migrations.migrateState(state);
  var twice = migrations.migrateState(JSON.parse(JSON.stringify(once)));
  assert.strictEqual(twice.schemaVersion, 7);
  assert.strictEqual(twice.athletes[0].activities.length, 1);
  assert.strictEqual(twice.athletes[0].activities[0].review.decision, 'keep');
});

test('migrateState: rifiuta versione futura', function () {
  var state = makeState_v2();
  state.schemaVersion = 99;
  assert.throws(function () { migrations.migrateState(state); }, /più nuova del server/);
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

test('CURRENT_SCHEMA_VERSION è 7', function () {
  assert.strictEqual(migrations.CURRENT_SCHEMA_VERSION, 7);
});