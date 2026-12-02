'use strict';

/* Cifratura dei dati sanitari a riposo: la copia che va nell'archivio non deve
   contenere il referto, e la lettura deve restituirlo identico. */

const test = require('node:test');
const assert = require('node:assert');
const fieldcrypto = require('../fieldcrypto.js');
const secrets = require('../secrets.js');

const KEY = 'a'.repeat(64);
const ENV_A = { FC_SECRET_KEY: KEY };
const ENV_B = { FC_SECRET_KEY: 'b'.repeat(64) };

function sample() {
  return {
    schemaVersion: 12,
    athletes: [
      {
        id: 'a_1',
        name: 'Mattia',
        weight: 71,
        metrics: [{ id: 'hm1', date: '2026-03-01', weight: 71 }],
        bloodPanels: [
          {
            id: 'bl1',
            date: '2026-03-02',
            lab: 'Laboratorio Rossi',
            note: 'prelievo a digiuno',
            values: [{ key: 'ferritin', label: 'Ferritina', unit: 'ng/mL', value: 41 }]
          }
        ],
        visits: [{ id: 'v1', date: '2026-02-01', type: 'Visita', doctor: 'Dott. Bianchi', place: 'Milano', outcome: 'idoneo' }],
        injuries: [{ id: 'i1', date: '2026-01-10', region: 'ginocchio', note: 'dolore in salita' }],
        attachments: [{ id: 'at1', name: 'referto-cardiologico.pdf', bytes: 1024 }]
      }
    ]
  };
}

test('la copia per l’archivio non contiene i campi clinici in chiaro', function () {
  const state = sample();
  const sealed = fieldcrypto.sealState(state, ENV_A);
  const athlete = sealed.state.athletes[0];
  assert.equal(athlete.bloodPanels[0].values, undefined);
  assert.equal(athlete.bloodPanels[0].note, undefined);
  assert.equal(athlete.bloodPanels[0].lab, undefined);
  assert.equal(athlete.visits[0].doctor, undefined);
  assert.equal(athlete.visits[0].outcome, undefined);
  assert.equal(athlete.injuries[0].note, undefined);
  assert.equal(athlete.attachments[0].name, undefined);
  assert.ok(secrets.isSealed(athlete.bloodPanels[0].sealed_values));
  assert.ok(secrets.isSealed(athlete.attachments[0].sealed_name));
  /* Quello che il programma legge di continuo resta leggibile. */
  assert.equal(athlete.weight, 71);
  assert.deepEqual(athlete.metrics, state.athletes[0].metrics);
  assert.ok(sealed.stats.sealed >= 7);
});

test('lo stato in memoria non viene modificato dal salvataggio', function () {
  const state = sample();
  const before = JSON.stringify(state);
  fieldcrypto.sealState(state, ENV_A);
  assert.equal(JSON.stringify(state), before);
});

test('la lettura restituisce gli stessi dati, tipi compresi', function () {
  const state = sample();
  const sealed = fieldcrypto.sealState(state, ENV_A);
  const read = fieldcrypto.openState(JSON.parse(JSON.stringify(sealed.state)), ENV_A);
  assert.equal(read.stats.failed, 0);
  assert.deepEqual(read.state.athletes[0].bloodPanels, state.athletes[0].bloodPanels);
  assert.deepEqual(read.state.athletes[0].visits, state.athletes[0].visits);
  assert.deepEqual(read.state.athletes[0].injuries, state.athletes[0].injuries);
  assert.deepEqual(read.state.athletes[0].attachments, state.athletes[0].attachments);
  assert.equal(read.state.athletes[0].name, 'Mattia');
});

test('con un’altra chiave il campo sparisce e viene contato, non inventato', function () {
  const sealed = fieldcrypto.sealState(sample(), ENV_A);
  const read = fieldcrypto.openState(JSON.parse(JSON.stringify(sealed.state)), ENV_B);
  assert.equal(read.stats.opened, 0);
  assert.ok(read.stats.failed >= 7);
  assert.equal(read.state.athletes[0].bloodPanels[0].values, undefined);
  assert.equal(read.state.athletes[0].attachments[0].name, undefined);
  assert.equal(read.state.athletes[0].bloodPanels[0].date, '2026-03-02');
});

test('senza chiave non si sigilla niente e lo stato resta com’era', function () {
  const state = sample();
  const sealed = fieldcrypto.sealState(state, {});
  assert.equal(sealed.state.athletes[0].bloodPanels[0].values, state.athletes[0].bloodPanels[0].values);
  assert.equal(sealed.stats.sealed, 0);
  assert.equal(fieldcrypto.keyAvailable({}), false);
  assert.equal(fieldcrypto.keyAvailable(ENV_A), true);
});

test('sigillare due volte non cifra il cifrato', function () {
  const once = fieldcrypto.sealState(sample(), ENV_A);
  const twice = fieldcrypto.sealState(once.state, ENV_A);
  assert.equal(twice.state.athletes[0].bloodPanels[0].sealed_values, once.state.athletes[0].bloodPanels[0].sealed_values);
  const read = fieldcrypto.openState(JSON.parse(JSON.stringify(twice.state)), ENV_A);
  assert.deepEqual(read.state.athletes[0].bloodPanels, sample().athletes[0].bloodPanels);
});

test('i campi vuoti non diventano testo cifrato', function () {
  const state = sample();
  state.athletes[0].visits[0].place = '';
  const sealed = fieldcrypto.sealState(state, ENV_A);
  assert.equal(sealed.state.athletes[0].visits[0].place, '');
  assert.equal(sealed.state.athletes[0].visits[0].sealed_place, undefined);
});

test('count dice quanti campi sono protetti nell’archivio', function () {
  const sealed = fieldcrypto.sealState(sample(), ENV_A);
  const counted = fieldcrypto.count(sealed.state);
  assert.ok(counted.sealed >= 7);
  assert.equal(counted.plain, 0);
  const open = fieldcrypto.count(sample());
  assert.equal(open.sealed, 0);
  assert.ok(open.plain >= 7);
});
