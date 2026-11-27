'use strict';

/* Unione di un salvataggio per differenza: è la parte che permette a due
   persone di lavorare sullo stesso archivio senza sovrascriversi tutto. */

const test = require('node:test');
const assert = require('node:assert');
const patch = require('../statepatch.js');

function currentState() {
  return {
    athletes: [
      { id: 'a1', name: 'Mattia', weight: 69, week: ['s1', null, null, null, null, null, null] },
      { id: 'a2', name: 'Marco', weight: 72 }
    ],
    schemes: [{ id: 's1', name: 'Riposo — 1h rulli Z2' }],
    foods: [{ id: 'f1', name: 'Pasta', kcal: 353 }],
    savedStudies: [],
    groups: [],
    recipes: [],
    racePlans: []
  };
}

test('solo la voce cambiata viene applicata, il resto non si tocca', function () {
  const state = currentState();
  const edited = Object.assign({}, state.athletes[0], { weight: 68 });
  const merged = patch.merge(state, {
    athletes: { upsert: [{ item: edited, base: state.athletes[0] }], remove: [] }
  });
  assert.strictEqual(merged.applied, 1);
  assert.deepStrictEqual(merged.conflicts, []);
  assert.strictEqual(merged.collections.athletes[0].weight, 68);
  assert.strictEqual(merged.collections.athletes[1].name, 'Marco', 'l’altro atleta resta com’era');
  assert.strictEqual(state.athletes[0].weight, 69, 'lo stato in ingresso non viene modificato');
});

test('una voce nuova si aggiunge e una rimossa sparisce', function () {
  const state = currentState();
  const merged = patch.merge(state, {
    athletes: {
      upsert: [{ item: { id: 'a3', name: 'Luca' } }],
      remove: ['a2']
    }
  });
  const ids = merged.collections.athletes.map(function (a) { return a.id; });
  assert.deepStrictEqual(ids, ['a1', 'a3']);
  assert.strictEqual(merged.applied, 1);
});

test('se un altro ha cambiato la stessa voce, vince il server e lo si dice', function () {
  const state = currentState();
  /* Il client aveva letto 69; nel frattempo un altro ha salvato 71. */
  state.athletes[0] = Object.assign({}, state.athletes[0], { weight: 71 });
  const mine = { id: 'a1', name: 'Mattia', weight: 68, week: ['s1', null, null, null, null, null, null] };
  const base = { id: 'a1', name: 'Mattia', weight: 69, week: ['s1', null, null, null, null, null, null] };
  const merged = patch.merge(state, {
    athletes: { upsert: [{ item: mine, base: base }], remove: [] }
  });
  assert.strictEqual(merged.applied, 0);
  assert.strictEqual(merged.conflicts.length, 1);
  assert.deepStrictEqual(merged.conflicts[0], { collection: 'athletes', id: 'a1', name: 'Mattia' });
  assert.strictEqual(merged.collections.athletes[0].weight, 71, 'resta la versione del server');
});

test('le collezioni non indicate restano quelle del server', function () {
  const state = currentState();
  const merged = patch.merge(state, { groups: { upsert: [{ item: { id: 'g1', name: 'Gruppo' } }], remove: [] } });
  assert.strictEqual(merged.collections.athletes.length, 2);
  assert.strictEqual(merged.collections.schemes.length, 1);
  assert.strictEqual(merged.collections.groups.length, 1);
  assert.strictEqual(merged.collections.foods[0].name, 'Pasta');
});

test('il server completa le voci con le proprie regole di conservazione', function () {
  const state = currentState();
  const seen = [];
  const merged = patch.merge(state, {
    athletes: { upsert: [{ item: { id: 'a1', name: 'Mattia' }, base: state.athletes[0] }], remove: [] }
  }, {
    prepare: function (item, collection, previous) {
      seen.push([collection, previous ? previous.id : '']);
      item.weight = previous ? previous.weight : 0;
    }
  });
  assert.deepStrictEqual(seen, [['athletes', 'a1']]);
  assert.strictEqual(merged.collections.athletes[0].weight, 69, 'la regola del server ha completato la voce');
});

test('un salvataggio vuoto non cambia niente e un formato rotto non lancia', function () {
  const state = currentState();
  const empty = patch.merge(state, {});
  assert.strictEqual(empty.applied, 0);
  assert.deepStrictEqual(empty.conflicts, []);
  assert.deepStrictEqual(empty.collections.athletes, state.athletes);

  const broken = patch.merge(state, { athletes: 'niente', schemes: { upsert: 'niente', remove: 5 } });
  assert.deepStrictEqual(broken.collections.athletes, state.athletes);
  assert.deepStrictEqual(broken.collections.schemes, state.schemes);

  const nothing = patch.merge(null, null);
  assert.deepStrictEqual(nothing.collections, {});
  assert.strictEqual(nothing.applied, 0);
});

test('i valori predefiniti del client non contano come modifica di un altro', function () {
  /* Il client aggiunge campi predefiniti a ogni lettura (`normalize()`): non
     sono modifiche di un'altra persona, e non devono bloccare il salvataggio. */
  const state = currentState();
  const base = { id: 'a1', name: 'Mattia', weight: 69, week: ['s1', null, null, null, null, null, null], overrides: {}, streak: { current: 0 } };
  const mine = Object.assign({}, base, { weight: 68 });
  const merged = patch.merge(state, {
    athletes: { upsert: [{ item: mine, base: base }], remove: [] }
  });
  assert.strictEqual(merged.applied, 1, 'la modifica deve essere accettata');
  assert.deepStrictEqual(merged.conflicts, []);
  assert.strictEqual(merged.collections.athletes[0].weight, 68);
});

test('differs guarda solo i campi comuni', function () {
  assert.strictEqual(patch.differs({ a: 1 }, { a: 1, b: 2 }), false, 'un campo in più non è una modifica');
  assert.strictEqual(patch.differs({ a: 1, b: 2 }, { a: 1 }), false);
  assert.strictEqual(patch.differs({ a: 1 }, { a: 2 }), true);
  assert.strictEqual(patch.differs({ a: { b: 1 } }, { a: { b: 1, c: 2 } }), false);
  assert.strictEqual(patch.differs({ a: { b: 1 } }, { a: { b: 2 } }), true);
  assert.strictEqual(patch.differs([1, 2], [1, 2]), false);
  assert.strictEqual(patch.differs([1, 2], [1, 3]), true);
  assert.strictEqual(patch.differs([1, 2], [1]), true);
  assert.strictEqual(patch.differs('a', 'b'), true);
});

test('il JSON canonico non dipende dall’ordine delle chiavi', function () {
  assert.strictEqual(patch.canonical({ a: 1, b: 2 }), patch.canonical({ b: 2, a: 1 }));
  assert.notStrictEqual(patch.canonical({ a: 1 }), patch.canonical({ a: 2 }));
  assert.strictEqual(patch.canonical([1, 2]), '[1,2]');
  assert.strictEqual(patch.canonical(null), 'null');
  assert.strictEqual(patch.canonical('x'), '"x"');
});
