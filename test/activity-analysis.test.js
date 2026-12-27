'use strict';

/* Analisi dell’attività importata: giri e intervalli ripetuti, tempo in zone,
   salite e decoupling aerobico. Logica pura e in sola lettura: non modifica
   l’attività e, se i dati non bastano, dice cosa manca senza inventare valori. */

const test = require('node:test');
const assert = require('node:assert/strict');
const analysisBook = require('../activity-analysis.js');
const physio = require('../physio.js');

function samplesFrom(points) {
  return analysisBook.compressSamples(points);
}

function trace(minutes, stepSeconds, build) {
  const points = [];
  const total = minutes * 60;
  for (let t = 0; t <= total; t += stepSeconds) points.push(build(t));
  return { t: points.map((p) => p.t), hr: points.map((p) => p.hr), power: points.map((p) => p.power), altitude: points.map((p) => p.altitude), distance: points.map((p) => p.distance) };
}

test('giri e intervalli ripetuti: i giri del file bastano, il confronto non modifica l’attività', function () {
  const zones = physio.trainingZones({ ftp: 250, lthr: 180 });
  const activity = {
    id: 'act_1', name: 'Intervalli', date: '2026-12-20', sport: 'ciclismo', duration: 75,
    laps: [
      { minutes: 15, distanceKm: 7.5, avgHr: 125, avgPower: 150 },
      { minutes: 8, distanceKm: 4.0, avgHr: 168, avgPower: 250 },
      { minutes: 4, distanceKm: 1.8, avgHr: 138, avgPower: 140 },
      { minutes: 8, distanceKm: 4.0, avgHr: 170, avgPower: 252 },
      { minutes: 4, distanceKm: 1.8, avgHr: 140, avgPower: 142 },
      { minutes: 8, distanceKm: 4.0, avgHr: 171, avgPower: 249 },
      { minutes: 10, distanceKm: 5.0, avgHr: 120, avgPower: 135 }
    ]
  };
  const before = JSON.stringify(activity);
  const result = analysisBook.analyze(activity, { zones: zones });
  assert.equal(JSON.stringify(activity), before, 'l’analisi non modifica l’attività');
  assert.equal(result.readOnly, true);
  assert.equal(result.laps.source, 'file');
  assert.equal(result.laps.count, 7);
  assert.equal(result.intervals.reps, 3, 'tre ripetizioni da otto minuti');
  assert.equal(result.intervals.workMinutes, 8);
  assert.equal(result.intervals.metric, 'power');
  assert.equal(result.intervals.unit, 'W');
  assert.equal(result.intervals.source, 'laps');
  assert.equal(result.intervals.avgWork, 250);
  assert.equal(result.intervals.recoverySeconds, 240, 'il recupero è largo quattro minuti');
  assert.equal(result.intervals.avgRecovery, 141);
  assert.equal(result.zones, null, 'senza traccia il tempo in zone non si inventa');
  assert.equal(result.climbs, null);
  assert.equal(result.decoupling, null);
  const keys = result.missing.map((row) => row.key);
  assert.deepEqual(keys, ['zones', 'climbs', 'decoupling']);
  assert.match(result.missing.find((row) => row.key === 'zones').text, /manca la traccia campione/);
  assert.match(result.missing.find((row) => row.key === 'climbs').text, /manca la quota altimetrica/);
  assert.match(result.missing.find((row) => row.key === 'decoupling').text, /manca la traccia campione/);
});

test('intervalli dai giri: senza test nessun valore inventato, senza ripetizioni si dice', function () {
  const laps = [
    { minutes: 10, avgPower: 150, avgHr: 125 },
    { minutes: 8, avgPower: 250, avgHr: 168 },
    { minutes: 4, avgPower: 140, avgHr: 140 },
    { minutes: 8, avgPower: 252, avgHr: 170 }
  ];
  const noZones = analysisBook.analyze({ id: 'x', laps: laps }, {});
  assert.equal(noZones.intervals, null);
  assert.match(noZones.missing.find((row) => row.key === 'intervals').text, /manca un test con FTP o FC di soglia/);

  const zones = physio.trainingZones({ ftp: 250 });
  const steady = analysisBook.analyze({
    id: 'y',
    laps: [
      { minutes: 10, avgPower: 150 },
      { minutes: 10, avgPower: 160 },
      { minutes: 10, avgPower: 155 }
    ]
  }, { zones: zones });
  assert.equal(steady.intervals.reps, 0, 'nessun giro sopra soglia: nessun intervallo');
  assert.equal(steady.intervals.source, 'laps');
  assert.match(analysisBook.analysisHtml(steady), /Nessun intervallo ripetuto riconosciuto dai giri\./);
});

test('dalla traccia: tempo in zone, salite e decoupling aerobico', function () {
  const zones = physio.trainingZones({ ftp: 250, lthr: 180 });
  const samples = trace(40, 60, function (t) {
    const altitude = t <= 600 ? 300 + t / 5 : 420;
    return {
      t: t,
      hr: t < 1200 ? 140 : 160,
      power: 200,
      altitude: altitude,
      distance: t / 2400 * 10
    };
  });
  const activity = { id: 'act_2', name: 'Salita e ritmo', date: '2026-12-21', sport: 'ciclismo', duration: 40, samples: samples };
  const before = JSON.stringify(activity);
  const result = analysisBook.analyze(activity, { zones: zones });
  assert.equal(JSON.stringify(activity), before, 'sola lettura');
  assert.equal(result.laps.source, 'distance', 'i giri si ricavano dalla distanza della traccia');
  assert.equal(result.laps.count, 10);
  assert.equal(result.zones.basis, 'power');
  assert.equal(result.zones.totalMinutes, 40);
  const tempo = result.zones.rows.find((row) => row.zone === 3);
  assert.equal(tempo.name, 'Tempo');
  assert.equal(tempo.minutes, 40);
  assert.equal(tempo.pct, 100);
  assert.equal(result.intervals.reps, 0, 'potenza costante: nessun intervallo ripetuto');
  assert.equal(result.intervals.source, 'samples');
  assert.equal(result.climbs.count, 1);
  assert.equal(result.climbs.totalAscentM, 120);
  assert.equal(result.climbs.rows[0].minutes, 10);
  assert.equal(result.climbs.rows[0].distanceKm, 2.5);
  assert.equal(result.climbs.rows[0].avgGradePct, 4.8);
  assert.equal(result.decoupling.pct, 12.5, 'efficienza 200/140 contro 200/160');
  assert.equal(result.decoupling.basis, 'power');
  assert.equal(result.decoupling.firstMinutes, 20);
  assert.equal(result.decoupling.secondMinutes, 20);
  assert.deepEqual(result.missing, []);

  const html = analysisBook.analysisHtml(result);
  assert.match(html, /<span>Zone<\/span><b>40 min<\/b><em>potenza<\/em>/);
  assert.match(html, /<span>Salite<\/span><b>1 salita<\/b><em>\+120 m<\/em>/);
  assert.match(html, /<span>Decoupling<\/span><b>12\.5%<\/b><em>potenza\/FC<\/em>/);
  assert.match(html, /Z3 Tempo<\/b><span>188–225 W · 40 min · 100%/);
  assert.match(html, /Salita 1<\/b><span>\+120 m · 10 min · 2\.5 km · 4\.8%<\/span>/);
  assert.match(html, /12\.5%<\/b> · potenza\/FC fra prima e seconda metà/);
  assert.match(html, /Giri ricavati dalla distanza della traccia/);
  assert.match(html, /Giro 1<\/b>/);
  assert.doesNotMatch(html, /<button|<input|<select|<form|data-act|data-x-/, 'l’analisi è in sola lettura');
});

test('intervalli ripetuti dalla traccia con potenza e soglia FTP', function () {
  const zones = physio.trainingZones({ ftp: 250 });
  const samples = trace(38, 60, function (t) {
    const inWork = t >= 600 && (
      (t >= 600 && t <= 840) ||
      (t >= 1020 && t <= 1260) ||
      (t >= 1440 && t <= 1680) ||
      (t >= 1860 && t <= 2100)
    );
    return { t: t, hr: inWork ? 168 : 132, power: inWork ? 260 : 150, altitude: null, distance: null };
  });
  const result = analysisBook.analyze({ id: 'act_3', samples: samples }, { zones: zones });
  assert.equal(result.intervals.reps, 4);
  assert.equal(result.intervals.workMinutes, 4);
  assert.equal(result.intervals.recoverySeconds, 180);
  assert.equal(result.intervals.avgWork, 260);
  assert.equal(result.intervals.avgRecovery, 150);
  assert.equal(result.intervals.metric, 'power');
  assert.equal(result.intervals.source, 'samples');
  const html = analysisBook.analysisHtml(result);
  assert.match(html, /4 × 4 min<\/b> · potenza media 260 W · recupero 3 min · potenza recupero 150 W \(dalla traccia\)/);
});

test('dati insufficienti: si dice cosa manca e nessun valore viene inventato', function () {
  const zones = physio.trainingZones({ ftp: 250, lthr: 180 });
  const summaryOnly = { id: 'act_4', name: 'Solo riepilogo', date: '2026-12-22', duration: 60, distance: 30, elevation: 450, avgHr: 140 };
  const result = analysisBook.analyze(summaryOnly, { zones: zones });
  assert.equal(result.readOnly, true);
  assert.equal(result.laps, null);
  assert.equal(result.intervals, null);
  assert.equal(result.zones, null);
  assert.equal(result.climbs, null);
  assert.equal(result.decoupling, null);
  const byKey = {};
  result.missing.forEach((row) => { byKey[row.key] = row.text; });
  assert.match(byKey.laps, /mancano i giri del file/);
  assert.match(byKey.zones, /manca la traccia campione/);
  assert.match(byKey.intervals, /mancano i giri e la traccia campione/);
  assert.match(byKey.climbs, /dislivello totale dalla fonte: 450 m/);
  assert.match(byKey.decoupling, /manca la traccia campione/);
  const html = analysisBook.analysisHtml(result);
  assert.match(html, /Nessuna attività|<span>Decoupling<\/span><b>—<\/b><em>mancano dati<\/em>/);
  assert.match(html, /mancano i giri del file/);
  assert.match(html, /<span>Decoupling<\/span><b>—<\/b><em>mancano dati<\/em>/);
  assert.doesNotMatch(html, /<button|<input|<select|<form/);

  const noZones = analysisBook.analyze({ id: 'n', samples: samplesFrom([
    { t: 0, hr: 140, power: 200 },
    { t: 60, hr: 142, power: 205 }
  ]) }, {});
  assert.equal(noZones.zones, null);
  assert.match(noZones.missing.find((row) => row.key === 'zones').text, /manca un test con FTP o FC di soglia/);
  assert.match(noZones.missing.find((row) => row.key === 'intervals').text, /manca un test con FTP o FC di soglia/);

  const shortTrace = analysisBook.analyze({
    id: 'short',
    samples: samplesFrom([
      { t: 0, hr: 140, power: 200 },
      { t: 150, hr: 142, power: 205 },
      { t: 300, hr: 144, power: 210 }
    ])
  }, { zones: zones });
  assert.equal(shortTrace.decoupling, null);
  assert.match(shortTrace.missing.find((row) => row.key === 'decoupling').text, /la traccia dura 5 minuti: servono almeno 20 minuti/);

  const noHrPoints = [];
  for (let t = 0; t <= 1500; t += 60) noHrPoints.push({ t: t, power: 200, altitude: 300 + t / 100 });
  const noHr = analysisBook.analyze({
    id: 'no-hr',
    samples: samplesFrom(noHrPoints)
  }, { zones: zones });
  assert.equal(noHr.decoupling, null);
  assert.match(noHr.missing.find((row) => row.key === 'decoupling').text, /manca la frequenza cardiaca/);
  assert.equal(noHr.zones.basis, 'power');

  const empty = analysisBook.analyze(null, { zones: zones });
  assert.equal(empty.activity, null);
  assert.equal(empty.missing[0].key, 'activity');
  assert.match(analysisBook.analysisHtml(empty), /Nessuna attività da analizzare\./);
  assert.equal(analysisBook.analysisHtml(null), '');
});

test('la traccia senza potenza usa la velocità per il decoupling e la FC per le zone', function () {
  const zones = physio.trainingZones({ lthr: 180 });
  const samples = trace(40, 60, function (t) {
    return { t: t, hr: t < 1200 ? 140 : 160, power: null, altitude: null, distance: t / 2400 * 10 };
  });
  const result = analysisBook.analyze({ id: 'run', samples: samples }, { zones: zones });
  assert.equal(result.zones.basis, 'heart');
  assert.equal(result.zones.rows.length, 4);
  assert.equal(result.decoupling.basis, 'speed', 'senza potenza si usa la velocità');
  assert.ok(result.decoupling.pct > 0, 'la velocità invariata su FC più alta dà decoupling positivo');
  const zoneNames = result.zones.rows.map((row) => row.name).join(',');
  assert.match(zoneNames, /Aerobico|Tempo/);
});

test('il testo dell’analisi esce sicuro dai dati e resta senza comandi', function () {
  const zones = {
    power: [
      { zone: 1, name: '<Recupero>', fromW: 0, toW: 100 }
    ]
  };
  const samples = samplesFrom([
    { t: 0, power: 80, hr: 120 },
    { t: 60, power: 80, hr: 120 }
  ]);
  const result = analysisBook.analyze({ id: 'z', samples: samples }, { zones: zones });
  const html = analysisBook.analysisHtml(result);
  assert.match(html, /Z1 &lt;Recupero&gt;/);
  assert.doesNotMatch(html, /<button|<input|<select|<form|data-act|data-x-/);
});

test('compressSamples riduce a 300 punti, tiene i canali presenti e scarta serie corte', function () {
  const points = [];
  for (let i = 0; i < 1200; i += 1) points.push({ t: i, hr: 120 + Math.round(i / 100), power: 200, altitude: 300 + i / 1000, distance: i / 1000 });
  const compressed = analysisBook.compressSamples(points);
  assert.equal(compressed.t.length, analysisBook.MAX_SAMPLES);
  assert.ok(compressed.t[0] >= 0 && compressed.t[0] <= 5, 'il primo punto resta all’inizio della traccia');
  assert.ok(compressed.t[compressed.t.length - 1] <= 1199);
  assert.ok(compressed.t[compressed.t.length - 1] >= 1190, 'l’ultimo punto resta alla fine della traccia');
  assert.equal(compressed.hr.length, compressed.t.length);
  assert.equal(compressed.speed, undefined, 'un canale assente non compare');
  assert.equal(analysisBook.compressSamples([{ t: 0, hr: 130 }]), null);
  assert.equal(analysisBook.compressSamples([{ t: 0, hr: 130 }, { t: 0, hr: 131 }]), null);
  assert.equal(analysisBook.compressSamples(null), null);
});

test('interfaccia: l’analisi si legge nella scheda Allenamenti di atleta e coach', function () {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.join(__dirname, '..');
  const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
  const extras = read('extras.js');
  assert.match(extras, /function activityAnalysisCard\(a\)/);
  assert.match(extras, /book\.analysisHtml\(analyzeActivity\(a, selected\)\)/);
  assert.match(extras, /activityAnalysisCard\(a\)/);
  assert.match(extras, /data-x-analysis-activity="1"/);
  assert.match(extras, /Sola lettura: se i dati non bastano si dice cosa manca, senza inventare valori/);
  const tabAllenamenti = extras.slice(extras.indexOf('  function tabAllenamenti(a) {'), extras.indexOf('  /* Le attività sincronizzate in righe'));
  assert.match(tabAllenamenti, /activityAnalysisCard\(a\)/, 'la scheda Allenamenti dell’atleta mostra l’analisi');
  const coachActivities = extras.slice(extras.indexOf('  function coachActivities(a) {'), extras.indexOf('  /* Commento del coach su un singolo pasto'));
  assert.match(coachActivities, /activityAnalysisCard\(a\)/, 'la scheda Allenamenti del coach mostra l’analisi');
  assert.match(extras, /physio\.trainingZones\(\{/, 'le zone vengono dai test dell’atleta');
  assert.match(read('index.html'), /activity-analysis\.js\?v=/);
  assert.match(read('sw.js'), /'\/activity-analysis\.js'/);
  assert.match(read('server.js'), /'\/activity-analysis\.js': \['activity-analysis\.js'/);
});
