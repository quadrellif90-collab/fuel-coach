'use strict';
/* Zone prescrittive dai test: il FTP e la soglia cardiaca diventano watt e
   battiti per zona. Senza un test non si inventano numeri. */

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../physio.js');

test('dal FTP escono sei zone con i watt veri', function () {
  const zones = P.trainingZones({ ftp: 300 });
  assert.equal(zones.state, 'calcolate');
  assert.equal(zones.power.length, 6);
  assert.equal(zones.power[0].fromW, 0, 'la prima zona parte da zero');
  assert.equal(zones.power[0].toW, 165, '55% di 300');
  assert.equal(zones.power[1].toW, 225, '75% di 300');
  assert.equal(zones.power[3].name, 'Soglia');
  assert.equal(zones.power[3].toW, 315, '105% di 300');
  /* Le zone sono in ordine: il limite di una è l'inizio della successiva. */
  for (let i = 1; i < zones.power.length; i += 1) {
    assert.equal(zones.power[i].fromW, zones.power[i - 1].toW);
  }
});

test('dalla soglia cardiaca escono le zone in battiti', function () {
  const zones = P.trainingZones({ lthr: 180 });
  assert.equal(zones.heart.length, 4);
  assert.equal(zones.heart[0].toBpm, 122, '68% di 180');
  assert.equal(zones.heart[3].toBpm, 189, '105% di 180');
});

test('senza test le zone non si inventano', function () {
  const empty = P.trainingZones({});
  assert.equal(empty.state, 'dato mancante');
  assert.deepEqual(empty.power, []);
  assert.deepEqual(empty.heart, []);
  assert.equal(P.trainingZones(null).ftp, null);
  assert.equal(P.trainingZones({ ftp: 'tanto' }).power.length, 0);
});
