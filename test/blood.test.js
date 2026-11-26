'use strict';

const test = require('node:test');
const assert = require('node:assert');
const blood = require('../blood.js');

test('gli intervalli cambiano con il sesso', function () {
  const male = blood.referenceFor('hemoglobin', 'male', 30);
  const female = blood.referenceFor('hemoglobin', 'female', 30);
  assert.strictEqual(male.high, 17.5);
  assert.strictEqual(female.high, 15.5);
  assert.ok(female.low < male.low);
});

test('dopo i 65 anni l’intervallo di emoglobina e creatinina si allarga', function () {
  const adult = blood.referenceFor('hemoglobin', 'male', 40);
  const older = blood.referenceFor('hemoglobin', 'male', 70);
  assert.ok(older.low < adult.low);
  assert.ok(/65/.test(older.note));

  const creatinine = blood.referenceFor('creatinine', 'male', 70);
  assert.ok(/allargato/.test(creatinine.note));
});

test('flag distingue fuori intervallo e molto fuori intervallo', function () {
  assert.strictEqual(blood.flag('hemoglobin', 15, 'male', 30), 'ok');
  assert.strictEqual(blood.flag('hemoglobin', 12.5, 'male', 30), 'low');
  assert.strictEqual(blood.flag('hemoglobin', 8, 'male', 30), 'critical');
  assert.strictEqual(blood.flag('ferritin', 400, 'male', 30), 'high');
  assert.strictEqual(blood.flag('ferritin', 10, 'female', 30), 'low');
  assert.strictEqual(blood.describeFlag('critical'), 'molto fuori intervallo');
  assert.strictEqual(blood.describeFlag('ok'), 'nella norma');
});

test('parseReport legge un referto incollato in due formati', function () {
  const parsed = blood.parseReport([
    'Emoglobina 14,2 g/dL',
    'Ferritina;45;ng/mL',
    'Vitamina D 28 ng/mL',
    'Colesterolo cattivo 999',
    'Riga senza senso'
  ].join('\n'));
  const byKey = {};
  parsed.values.forEach(function (v) { byKey[v.key] = v; });
  assert.strictEqual(byKey.hemoglobin.value, 14.2);
  assert.strictEqual(byKey.hemoglobin.unit, 'g/dL');
  assert.strictEqual(byKey.ferritin.value, 45);
  assert.strictEqual(byKey.vitaminD.value, 28);
  assert.ok(parsed.unknown.length >= 2, 'le righe non riconosciute vanno segnalate, non perse');
});

test('parseReport non duplica lo stesso esame', function () {
  const parsed = blood.parseReport('Emoglobina 14,2 g/dL\nEmoglobina 13,9 g/dL');
  assert.strictEqual(parsed.values.length, 1);
  assert.strictEqual(parsed.values[0].value, 14.2);
});

test('cleanPanel accetta solo esami riconosciuti e richiede un valore', function () {
  const empty = blood.cleanPanel({ date: '2026-05-10', values: [] });
  assert.ok(empty.error);

  const cleaned = blood.cleanPanel({
    date: '2026-05-10',
    lab: 'Laboratorio X',
    values: [
      { key: 'hemoglobin', value: '14,2' },
      { label: 'Ferritina', value: '45' },
      { key: 'sconosciuto', value: '3' }
    ]
  });
  assert.strictEqual(cleaned.panel.values.length, 2);
  assert.strictEqual(cleaned.panel.values[0].value, 14.2);
  assert.strictEqual(cleaned.panel.lab, 'Laboratorio X');
});

test('evaluate prepara le righe con intervallo e segnalazione', function () {
  const panel = {
    values: [
      { key: 'hemoglobin', value: 13, unit: 'g/dL' },
      { key: 'ferritin', value: 10, unit: 'ng/mL' }
    ]
  };
  const evaluated = blood.evaluate(panel, 'male', 30);
  assert.strictEqual(evaluated.rows.length, 2);
  assert.strictEqual(evaluated.rows[0].flag, 'low');
  assert.strictEqual(evaluated.rows[0].low, 13.5);
  assert.ok(evaluated.outOfRange.length === 2);
  assert.ok(evaluated.alerts.some(function (row) { return row.key === 'ferritin'; }));
});

test('il catalogo espone tutti gli analiti con unità e intervalli', function () {
  const catalog = blood.catalog();
  assert.ok(catalog.length >= 20);
  const hemoglobin = catalog.find(function (a) { return a.key === 'hemoglobin'; });
  assert.strictEqual(hemoglobin.unit, 'g/dL');
  assert.strictEqual(hemoglobin.male.length, 2);
  assert.strictEqual(blood.normalizeLabel('  Vitamina   D '), 'vitamina d');
});
