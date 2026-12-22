'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const C = require('../carb-codes.js');
const root = path.join(__dirname, '..');

test('codici 72h: cena prima di gara carico, riposo basso, EA onesta', () => {
  const codes = C.codes72(['moderato', 'gara', 'riposo']);
  assert.equal(codes.days[0].meals[2].code, 'carico', 'cena vigilia gara');
  assert.equal(codes.days[1].meals[0].code, 'carico');
  assert.equal(codes.days[1].meals[2].code, 'alto');
  const rest = C.codes72(['riposo', 'leggero', 'moderato']);
  assert.equal(rest.days[0].meals[0].code, 'basso');
  assert.equal(rest.days[0].meals[2].code, 'basso');
  const hard = C.codes72(['intenso', 'riposo', 'riposo']);
  assert.equal(hard.days[0].meals[0].code, 'alto');
  const ea = C.energyAvailability({ intakeKcal: 2800, exerciseKcal: 900, leanMassKg: 60 });
  assert.equal(ea.value, 31.7); assert.equal(ea.band, 'ridotta');
  const eaWeight = C.energyAvailability({ intakeKcal: 2800, exerciseKcal: 900, weightKg: 73 });
  assert.equal(eaWeight.band, null);
  assert.match(eaWeight.basis, /massa magra non registrata/);
  assert.equal(C.energyAvailability({ intakeKcal: 0 }).available, false);
  const ui = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(ui, /Codici carboidrati prossime 72 ore/);
  assert.match(fs.readFileSync(path.join(root, 'index.html'), 'utf8'), /carb-codes\.js/);
});
