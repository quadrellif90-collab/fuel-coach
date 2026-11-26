'use strict';

const test = require('node:test');
const assert = require('node:assert');
const radar = require('../radar.js');

test('i preset coprono endurance, composizione, salute e nutrizione', function () {
  const keys = radar.PRESETS.map(function (p) { return p.key; });
  ['endurance', 'body', 'health', 'nutrition'].forEach(function (key) {
    assert.ok(keys.indexOf(key) >= 0, 'manca il preset ' + key);
    assert.ok(radar.axesOf(key).length >= 4, 'il preset ' + key + ' ha troppi pochi assi');
  });
});

test('score normalizza sul riferimento e limita fra 0 e 100', function () {
  const axis = { min: 35, max: 80 };
  assert.strictEqual(radar.score(axis, 35), 0);
  assert.strictEqual(radar.score(axis, 80), 100);
  assert.strictEqual(radar.score(axis, 57.5), 50);
  assert.strictEqual(radar.score(axis, 120), 100);
  assert.strictEqual(radar.score(axis, 10), 0);
  assert.strictEqual(radar.score(axis, null), null);
  assert.strictEqual(radar.score({ min: 5, max: 5 }, 5), null);
});

test('gli assi invertiti premiano il valore più basso', function () {
  const rhr = { min: 40, max: 90, invert: true };
  assert.strictEqual(radar.score(rhr, 40), 100);
  assert.strictEqual(radar.score(rhr, 90), 0);
  assert.strictEqual(radar.score(rhr, 65), 50);
});

test('seriesFor riporta valori grezzi, punteggi e media', function () {
  const series = radar.seriesFor('Giulia', 'endurance', {
    vo2max: 65, threshold: 4.5, efficiency: 60, recovery: 45, load: 400, consistency: 6
  });
  assert.strictEqual(series.name, 'Giulia');
  assert.strictEqual(series.points.length, 6);
  assert.strictEqual(series.filled, 6);
  assert.strictEqual(series.points[0].value, 65);
  assert.ok(series.points[0].score > 60);
  assert.ok(series.average > 0 && series.average <= 100);
});

test('seriesFor regge i dati mancanti senza mentire', function () {
  const series = radar.seriesFor('Parziale', 'health', { rhr: 50 });
  assert.strictEqual(series.filled, 1);
  const missing = series.points.filter(function (p) { return p.score === null; });
  assert.ok(missing.length >= 4);
  assert.strictEqual(missing[0].score, null);
});

test('un preset sconosciuto ricade su endurance', function () {
  const series = radar.seriesFor('X', 'inesistente', { vo2max: 60 });
  assert.strictEqual(series.points.length, radar.AXES.endurance.length);
});

test('compare calcola la differenza asse per asse', function () {
  const before = radar.seriesFor('Prima', 'body', { weight: 70, fatPct: 20 });
  const after = radar.seriesFor('Dopo', 'body', { weight: 68, fatPct: 16 }, { dashed: true });
  const delta = radar.compare(before, after);
  const fat = delta.find(function (d) { return d.key === 'fatPct'; });
  assert.ok(fat.delta > 0, 'meno massa grassa deve dare un punteggio più alto');
  const lean = delta.find(function (d) { return d.key === 'leanMass'; });
  assert.strictEqual(lean.delta, null, 'senza dati la differenza non si inventa');
});

test('il radar produce un SVG con assi, griglia e una area per serie', function () {
  const one = radar.seriesFor('Giulia', 'endurance', { vo2max: 65, threshold: 4.2, efficiency: 55, recovery: 50, load: 350, consistency: 5 });
  const svg = radar.radarChart({ series: [one], label: 'Profilo di Giulia' });
  assert.ok(svg.indexOf('<svg') >= 0);
  assert.ok((svg.match(/radar-grid/g) || []).length === 4, 'quattro anelli di griglia');
  assert.ok((svg.match(/radar-axis/g) || []).length === 6, 'un asse per ogni punto');
  assert.ok(svg.indexOf('radar-area') >= 0);
  assert.ok(svg.indexOf('Profilo di Giulia') >= 0);
  assert.ok(svg.indexOf('VO2max') >= 0);
});

test('due serie producono due aree e la colonna delle differenze', function () {
  const a = radar.seriesFor('Ante', 'body', { weight: 72, fatPct: 18, leanMass: 59 });
  const b = radar.seriesFor('Post', 'body', { weight: 70, fatPct: 14, leanMass: 60 }, { color: 'var(--gold)', dashed: true });
  const svg = radar.radarChart({ series: [a, b] });
  assert.ok((svg.match(/radar-area/g) || []).length === 2);
  assert.ok(svg.indexOf('Differenza') >= 0);
  assert.ok(svg.indexOf('stroke-dasharray="5 4"') >= 0, 'la seconda serie è tratteggiata');
});

test('senza dati il radar mostra un messaggio invece di un disegno vuoto', function () {
  assert.ok(/chart-empty/.test(radar.radarChart({ series: [] })));
  assert.ok(/chart-empty/.test(radar.radarChart({ series: [radar.seriesFor('Vuoto', 'health', {})] })));
});

test('la lettura automatica indica forza e debolezza', function () {
  const strong = radar.seriesFor('Forte', 'endurance', { vo2max: 78, threshold: 5.8, efficiency: 70, recovery: 42, load: 650, consistency: 7 });
  const text = radar.reading(strong).join(' ');
  assert.ok(/Punto di forza/.test(text));

  const weak = radar.seriesFor('Debole', 'endurance', { vo2max: 36, threshold: 2.6, efficiency: 41, recovery: 89, load: 110, consistency: 0 });
  assert.ok(/Da lavorare/.test(radar.reading(weak).join(' ')));

  assert.ok(/parziale/.test(radar.reading(radar.seriesFor('Parziale', 'health', { rhr: 50 })).join(' ')));
});
