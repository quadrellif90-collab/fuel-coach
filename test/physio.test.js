/* Unit test per fisiologia e grafici: lattato, tendenze, zone, volume.
   Run: node --test test/physio.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const physio = require('../physio.js');

test('trend: calcola pendenza e qualità della regressione', function () {
  const points = [
    { x: 0, y: 70 }, { x: 7, y: 69.5 }, { x: 14, y: 69 }, { x: 21, y: 68.5 }
  ];
  const result = physio.trend(points);
  assert.ok(result);
  assert.ok(Math.abs(result.slope + 0.0714) < 0.001, 'pendenza attesa ≈ −0,07 kg/giorno');
  assert.ok(result.r2 > 0.99, 'i punti sono su una retta');
  assert.ok(Math.abs(result.at(28) - 68) < 0.05, 'proiezione a 28 giorni');
});

test('trend: con meno di due punti non c’è tendenza', function () {
  assert.strictEqual(physio.trend([]), null);
  assert.strictEqual(physio.trend([{ x: 1, y: 2 }]), null);
  assert.strictEqual(physio.trend([{ x: 1, y: 2 }, { x: 1, y: 3 }]), null, 'x identiche non hanno pendenza');
});

test('series: una voce per giorno, in ordine, senza valori mancanti', function () {
  const records = [
    { date: '2026-03-02', weight: 70 },
    { date: '2026-03-01', weight: 71 },
    { date: '2026-03-02', weight: 69.8 },
    { date: '2026-03-03', weight: '' },
    { date: 'non una data', weight: 68 }
  ];
  const result = physio.series(records, 'date', 'weight');
  assert.strictEqual(result.length, 2);
  assert.strictEqual(result[0].y, 71);
  assert.strictEqual(result[1].y, 69.8, 'vince l’ultimo valore del giorno');
});

test('valueAt: interpola fra due misure note', function () {
  const points = [
    { x: physio.dayNumber('2026-03-01'), y: 70 },
    { x: physio.dayNumber('2026-03-11'), y: 68 }
  ];
  const mid = physio.valueAt(points, '2026-03-06');
  assert.ok(Math.abs(mid - 69) < 0.001);
  assert.strictEqual(physio.valueAt(points, '2026-01-01'), 70, 'prima del primo punto si usa il primo');
  assert.strictEqual(physio.valueAt(points, '2026-12-01'), 68, 'dopo l’ultimo si usa l’ultimo');
});

test('lactateAnalysis: calcola baseline, LT1, LT2 e Dmax', function () {
  const steps = [
    { load_fixed_speed: 100, hr: 120, lactate: 1.0 },
    { load_fixed_speed: 150, hr: 135, lactate: 1.2 },
    { load_fixed_speed: 200, hr: 150, lactate: 1.9 },
    { load_fixed_speed: 250, hr: 163, lactate: 3.0 },
    { load_fixed_speed: 300, hr: 174, lactate: 5.0 },
    { load_fixed_speed: 350, hr: 182, lactate: 8.0 }
  ];
  const result = physio.lactateAnalysis(steps);
  assert.strictEqual(result.steps.length, 6);
  assert.ok(Math.abs(result.baseline - 1.1) < 0.001, 'baseline media dei primi due passi');
  assert.ok(result.lt1, 'manca LT1');
  /* baseline + 0,5 = 1,6 mmol/L → fra 150 W (1,2) e 200 W (1,9) */
  assert.ok(result.lt1.load > 150 && result.lt1.load < 200, 'LT1 a ' + result.lt1.load);
  assert.ok(result.lt2, 'manca LT2');
  /* 4,0 mmol/L → fra 250 W (3,0) e 300 W (5,0) */
  assert.ok(Math.abs(result.lt2.load - 275) < 0.2, 'LT2 a ' + result.lt2.load);
  assert.ok(result.lt2.hr > 163 && result.lt2.hr < 174);
  assert.ok(result.dmax && result.dmax.load > 0, 'manca Dmax');
});

test('lactateAnalysis: ordina i passi anche se arrivano al contrario', function () {
  const steps = [
    { load_fixed_speed: 350, lactate: 8 },
    { load_fixed_speed: 200, lactate: 1.9 },
    { load_fixed_speed: 100, lactate: 1.0 }
  ];
  const result = physio.lactateAnalysis(steps);
  assert.strictEqual(result.steps[0].load, 100);
  assert.strictEqual(result.steps[result.steps.length - 1].load, 350);
  assert.ok(result.lt2 && result.lt2.load > 200);
});

test('lactateAnalysis: dati vuoti o incompleti non producono soglie', function () {
  const empty = physio.lactateAnalysis([]);
  assert.deepStrictEqual(empty.steps, []);
  assert.strictEqual(empty.lt1, null);
  const partial = physio.lactateAnalysis([{ load_fixed_speed: 200, lactate: 2 }]);
  assert.strictEqual(partial.lt2, null, 'con un solo passo non si può interpolare');
});

test('lactateAnalysis: lattati fuori scala non rompono il calcolo', function () {
  const result = physio.lactateAnalysis([
    { load_fixed_speed: 100, lactate: 1 },
    { load_fixed_speed: 0, lactate: 2 },
    { load_fixed_speed: 200, lactate: 'x' }
  ]);
  assert.strictEqual(result.steps.length, 1, 'i passi senza lattato numerico o senza carico si scartano');
});

test('zones: costruisce le tre zone dai valori di soglia', function () {
  const analysis = physio.lactateAnalysis([
    { load_fixed_speed: 100, lactate: 1.0 },
    { load_fixed_speed: 200, lactate: 2.0 },
    { load_fixed_speed: 300, lactate: 5.0 }
  ]);
  const zones = physio.zones(analysis);
  assert.strictEqual(zones.length, 3);
  assert.strictEqual(zones[0].zone, 1);
  assert.ok(zones[0].upTo > 0);
  assert.strictEqual(zones[2].upTo, null, 'la terza zona è aperta');
});

test('weeklyVolume: raggruppa per settimana e per sport', function () {
  const activities = [
    { date: '2026-03-02', duration: 60, distance: 30, sport: 'ciclismo' },
    { date: '2026-03-04', duration: 45, distance: 10, sport: 'corsa' },
    { date: '2026-03-09', duration: 90, distance: 40, sport: 'ciclismo' }
  ];
  const weeks = physio.weeklyVolume(activities, 8);
  assert.strictEqual(weeks.length, 2);
  assert.strictEqual(weeks[0].week, '2026-03-02');
  assert.strictEqual(weeks[0].totalMinutes, 105);
  assert.strictEqual(weeks[0].ciclismo, 60);
  assert.strictEqual(weeks[0].corsa, 45);
  assert.strictEqual(weeks[1].totalMinutes, 90);
});

test('weekStart: la settimana comincia di lunedì', function () {
  assert.strictEqual(physio.weekStart('2026-03-02'), '2026-03-02'); /* lunedì */
  assert.strictEqual(physio.weekStart('2026-03-08'), '2026-03-02'); /* domenica */
  assert.strictEqual(physio.weekStart('2026-03-05'), '2026-03-02');
  assert.strictEqual(physio.weekStart('x'), null);
});

test('fitnessFatigue: il carico alza fitness e fatica, la forma ne è la differenza', function () {
  const today = new Date().toISOString().slice(0, 10);
  const activities = [{ date: today, duration: 120, sport: 'ciclismo' }];
  const series = physio.fitnessFatigue([], activities, 60);
  assert.strictEqual(series.length, 60);
  const last = series[series.length - 1];
  assert.ok(last.ctl > 0 && last.atl > 0);
  assert.ok(Math.abs(last.form - (last.ctl - last.atl)) < 0.11);
  assert.ok(last.atl > last.ctl, 'un carico isolato pesa più sulla fatica che sulla fitness');
});

test('fitnessFatigue: usa i valori di fitness del provider quando ci sono', function () {
  const today = new Date().toISOString().slice(0, 10);
  const series = physio.fitnessFatigue([{ date: today, ctl: 80, atl: 60 }], [], 7);
  const last = series[series.length - 1];
  assert.strictEqual(last.ctl, 80);
  assert.strictEqual(last.atl, 60);
  assert.strictEqual(last.form, 20);
});

test('metriche derivate: BMI, FFMI, W/kg e passo', function () {
  assert.strictEqual(physio.bmi(70, 178), 22.1);
  assert.strictEqual(physio.ffmi(60, 178), 18.9);
  assert.strictEqual(physio.wattsPerKg(280, 70), 4);
  assert.strictEqual(physio.pacePerKm(10, 40), '4:00');
  assert.strictEqual(physio.pacePerKm(0, 40), null);
  assert.strictEqual(physio.bmi('', 178), null);
});

test('grafici: restituiscono SVG validi e un avviso quando i dati mancano', function () {
  const empty = physio.lineChart({ series: [] });
  assert.match(empty, /chart-empty/);

  const chart = physio.lineChart({
    series: [{ name: 'Peso', color: '#B42A24', points: [{ x: 20000, y: 70 }, { x: 20010, y: 69 }], trend: true, project: 30 }]
  });
  assert.match(chart, /^<svg/);
  assert.match(chart, /chart-line/);
  assert.match(chart, /chart-trend/);
  assert.ok(chart.indexOf('proiezione') >= 0);

  const bars = physio.barChart({ rows: [{ week: '2026-03-02', ciclismo: 60, corsa: 30, altro: 0 }] });
  assert.match(bars, /<rect/);
  assert.match(physio.barChart({ rows: [] }), /chart-empty/);

  const curve = physio.lactateChart(physio.lactateAnalysis([
    { load_fixed_speed: 100, lactate: 1 }, { load_fixed_speed: 200, lactate: 2 }, { load_fixed_speed: 300, lactate: 5 }
  ]));
  assert.match(curve, /<svg/);
  assert.ok(curve.indexOf('LT1') >= 0);
});

test('grafici: i valori non numerici non finiscono nell’SVG', function () {
  const chart = physio.lineChart({ series: [{ name: 'x', points: [{ x: 1, y: 2 }, { x: 2, y: 3 }] }], label: '<script>' });
  assert.ok(chart.indexOf('<script>') < 0, 'le etichette vanno neutralizzate');
});
