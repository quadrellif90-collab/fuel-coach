'use strict';

/* Migliori sforzi per durata e distanza: record per sport dalle tracce
   importate, con l’attività che li ha prodotti. Funzioni pure, in sola
   lettura: compaiono solo quando la traccia copre la durata o la distanza e
   il dato è confrontabile nello stesso sport. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const book = require('../best-efforts.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

function trace(seconds, step, build) {
  const t = [];
  const samples = { t };
  let power = false;
  let distance = false;
  for (let s = 0; s <= seconds; s += step) {
    t.push(s);
    const point = build(s);
    if (point.power != null) {
      if (!power) { samples.power = []; power = true; }
      samples.power.push(point.power);
    }
    if (point.distance != null) {
      if (!distance) { samples.distance = []; distance = true; }
      samples.distance.push(point.distance);
    }
  }
  return samples;
}

function cyclingActivities() {
  const intervalli = {
    id: 'c1', name: 'Intervalli', date: '2026-12-10', sport: 'ciclismo', duration: 10,
    samples: trace(600, 5, (t) => ({ power: (t >= 200 && t <= 260) ? 500 : 250 }))
  };
  const fondo = {
    id: 'c2', name: 'Fondo', date: '2026-11-01', sport: 'ciclismo', duration: 10, distance: 6,
    samples: trace(600, 5, (t) => ({ power: 400, distance: t * 0.01 }))
  };
  return [intervalli, fondo];
}

function runningActivities() {
  const lento = {
    id: 'r1', name: 'Lungo lento', date: '2026-12-01', sport: 'corsa', duration: 30, distance: 7.2,
    samples: trace(1800, 10, (t) => ({ distance: t * 0.004 }))
  };
  const progressivo = {
    id: 'r2', name: 'Progressivo', date: '2026-12-05', sport: 'corsa', duration: 10, distance: 3,
    samples: trace(600, 10, (t) => ({ distance: t * 0.005 }))
  };
  return [lento, progressivo];
}

function rowOf(rows, key) {
  return rows.find((row) => row.key === key);
}

test('durata: miglior potenza per ciclismo, con data e attività che la producono', function () {
  const activities = cyclingActivities();
  const before = JSON.stringify(activities);
  const result = book.compute(activities);
  assert.equal(JSON.stringify(activities), before, 'il calcolo non modifica le attività');
  assert.equal(result.readOnly, true);
  const ciclismo = result.sports.find((sport) => sport.sport === 'ciclismo');
  assert.ok(ciclismo, 'manca il gruppo del ciclismo');
  assert.equal(ciclismo.durationMetric, 'power');
  assert.match(ciclismo.durationLabel, /Potenza media/);
  const five = rowOf(ciclismo.durationRows, '5s');
  assert.equal(five.display, '500 W');
  assert.equal(five.activityId, 'c1');
  assert.equal(five.activityName, 'Intervalli');
  assert.equal(five.activityDate, '2026-12-10');
  assert.equal(rowOf(ciclismo.durationRows, '15s').display, '500 W');
  assert.equal(rowOf(ciclismo.durationRows, '1m').display, '500 W');
  assert.equal(rowOf(ciclismo.durationRows, '1m').activityId, 'c1');
  const fiveMinutes = rowOf(ciclismo.durationRows, '5m');
  assert.equal(fiveMinutes.display, '400 W', 'sui 5 minuti vince il fondo costante');
  assert.equal(fiveMinutes.activityId, 'c2');
  assert.equal(fiveMinutes.activityName, 'Fondo');
  assert.equal(rowOf(ciclismo.durationRows, '10m').display, '400 W');
  assert.equal(rowOf(ciclismo.durationRows, '20m'), undefined, 'nessuna attività copre 20 minuti');
  assert.equal(rowOf(ciclismo.durationRows, '60m'), undefined, 'nessuna attività copre 60 minuti');
});

test('distanza: tempo più rapido per corsa e ciclismo, con potenza media quando c’è', function () {
  const result = book.compute(cyclingActivities().concat(runningActivities()));
  const corsa = result.sports.find((sport) => sport.sport === 'corsa');
  assert.ok(corsa, 'manca il gruppo della corsa');
  assert.equal(corsa.durationMetric, 'distance', 'per la corsa il miglior sforzo a tempo è la distanza percorsa');
  assert.equal(rowOf(corsa.durationRows, '5m').display, '1.5 km');
  assert.equal(rowOf(corsa.durationRows, '5m').activityId, 'r2');
  assert.equal(rowOf(corsa.durationRows, '5m').activityName, 'Progressivo');
  assert.equal(rowOf(corsa.durationRows, '20m').display, '4.8 km');
  assert.equal(rowOf(corsa.durationRows, '20m').activityId, 'r1');
  assert.equal(rowOf(corsa.durationRows, '30m').display, '7.2 km');
  assert.equal(rowOf(corsa.durationRows, '60m'), undefined);
  assert.equal(rowOf(corsa.distanceRows, '400m').display, '1:20');
  assert.equal(rowOf(corsa.distanceRows, '400m').activityId, 'r2');
  assert.equal(rowOf(corsa.distanceRows, '1km').display, '3:20');
  assert.equal(rowOf(corsa.distanceRows, '1km').activityId, 'r2');
  assert.equal(rowOf(corsa.distanceRows, '5km').display, '20:50');
  assert.equal(rowOf(corsa.distanceRows, '5km').activityId, 'r1');
  assert.equal(rowOf(corsa.distanceRows, '10km'), undefined, 'la traccia più lunga arriva a 7,2 km');
  assert.equal(rowOf(corsa.distanceRows, '42km'), undefined);

  const ciclismo = result.sports.find((sport) => sport.sport === 'ciclismo');
  assert.equal(rowOf(ciclismo.distanceRows, '400m').display, '40 s');
  assert.equal(rowOf(ciclismo.distanceRows, '1km').display, '1:40');
  assert.equal(rowOf(ciclismo.distanceRows, '5km').display, '8:20');
  assert.equal(rowOf(ciclismo.distanceRows, '5km').avgPower, 400, 'la potenza media accompagna il record di distanza');
  assert.equal(rowOf(ciclismo.distanceRows, '10km'), undefined);
  assert.equal(result.count, result.sports.reduce((sum, sport) => sum + sport.durationRows.length + sport.distanceRows.length, 0));
});

test('dati confrontabili: niente record da attività senza traccia, tracce corte o pause', function () {
  assert.equal(book.compute([]).count, 0);
  assert.match(book.compute([]).missing[0].text, /Nessuna attività importata/);
  const senzaTraccia = book.compute([{ id: 'x1', name: 'Solo riepilogo', date: '2026-12-01', sport: 'corsa', duration: 40, distance: 8 }]);
  assert.equal(senzaTraccia.count, 0);
  assert.match(senzaTraccia.missing[0].text, /non hanno una traccia/);
  const corta = book.compute([{
    id: 'x2', name: 'Corta', date: '2026-12-01', sport: 'corsa',
    samples: trace(3, 1, (t) => ({ distance: t * 0.001 }))
  }]);
  assert.equal(corta.count, 0);
  assert.match(corta.missing[0].text, /troppo corte/);
  const pausa = book.compute([{
    id: 'x3', name: 'In due pezzi', date: '2026-12-01', sport: 'corsa',
    samples: { t: [0, 25, 50, 600, 625, 650], distance: [0, 0.1, 0.2, 10, 10.1, 10.2] }
  }]);
  const pausaCorsa = pausa.sports.find((sport) => sport.sport === 'corsa');
  assert.ok(pausaCorsa, 'i due tratti da 200 m bastano per uno sforzo a tempo breve');
  assert.equal(rowOf(pausaCorsa.distanceRows, '400m'), undefined,
    'una pausa di 550 secondi spezza la traccia: nessun tratto copre 400 m');
  assert.equal(rowOf(pausaCorsa.durationRows, '1m'), undefined, 'nessun tratto copre 60 secondi');
  const senzaId = book.compute([{ name: 'Senza id', date: '2026-12-01', sport: 'corsa', samples: trace(60, 5, (t) => ({ distance: t * 0.01 })) }]);
  assert.equal(senzaId.count, 0, 'un’attività senza identificativo non può portare all’originale');
});

test('lo stesso sport non mescola watt e chilometri; a parità vince l’attività più recente', function () {
  const result = book.compute([
    { id: 'old', name: 'Vecchia', date: '2026-10-01', sport: 'corsa', samples: trace(100, 10, (t) => ({ distance: t * 0.005 })) },
    { id: 'new', name: 'Nuova', date: '2026-12-01', sport: 'corsa', samples: trace(100, 10, (t) => ({ distance: t * 0.005 })) }
  ]);
  const corsa = result.sports.find((sport) => sport.sport === 'corsa');
  assert.equal(rowOf(corsa.durationRows, '1m').activityId, 'new');
  assert.equal(rowOf(corsa.distanceRows, '1km'), undefined, 'solo 500 m di traccia');
  assert.equal(rowOf(corsa.distanceRows, '400m').activityId, 'new');
  assert.equal(rowOf(corsa.durationRows, '1m').metric, 'distance');
});

test('lettura a schermo: sport, valori, data, attività e comando verso l’attività originale', function () {
  const result = book.compute(cyclingActivities().concat(runningActivities()));
  const html = book.bestEffortsHtml(result, {
    athleteId: 'ath_1',
    dateLabel: (iso) => 'giorno ' + iso
  });
  assert.match(html, /Migliori sforzi a tempo/);
  assert.match(html, /Migliori sforzi sulla distanza/);
  assert.match(html, /Ciclismo/);
  assert.match(html, /Corsa/);
  assert.match(html, /<b>5 s · 500 W<\/b>/);
  assert.match(html, /Intervalli/);
  assert.match(html, /giorno 2026-12-10/);
  assert.match(html, /data-x-best-open="c1" data-x-best-athlete="ath_1"/);
  assert.match(html, /aria-label="Apri l’attività Intervalli del giorno 2026-12-10"/);
  assert.match(html, /Apri attività/);
  assert.doesNotMatch(html, /<table\b/i, 'niente tabelle');
  assert.doesNotMatch(html, /\sstyle="/, 'niente stili scritti a mano');
  assert.equal(book.bestEffortsHtml(null), '');
  const empty = book.bestEffortsHtml(book.compute([]), { athleteId: 'ath_1' });
  assert.match(empty, /class="empty-box"/);
  assert.match(empty, /Nessuna attività importata/);
});

test('il testo esce sicuro dai dati delle attività', function () {
  const result = book.compute([{
    id: 'a"1', name: '<Attività>', date: '2026-12-01', sport: 'corsa',
    samples: trace(100, 10, (t) => ({ distance: t * 0.005 }))
  }]);
  const html = book.bestEffortsHtml(result, { athleteId: 'at<1>' });
  assert.match(html, /&lt;Attività&gt;/);
  assert.match(html, /data-x-best-open="a&quot;1"/);
  assert.match(html, /data-x-best-athlete="at&lt;1&gt;"/);
  assert.doesNotMatch(html, /<Attività>/);
});

test('interfaccia: i migliori sforzi sono nelle schede Allenamenti di atleta e coach e portano all’analisi', function () {
  const extras = read('extras.js');
  assert.match(extras, /function bestEffortsCard\(a\)/);
  assert.match(extras, /book\.compute\(a && a\.activities\)/);
  assert.match(extras, /book\.bestEffortsHtml\(result, \{ athleteId: a && a\.id, dateLabel: X\.dateLabel \}\)/);
  const tabAllenamenti = extras.slice(extras.indexOf('  function tabAllenamenti(a) {'), extras.indexOf('  /* Le attività sincronizzate in righe'));
  assert.match(tabAllenamenti, /bestEffortsCard\(a\)/, 'la scheda Allenamenti dell’atleta mostra i migliori sforzi');
  const coachActivities = extras.slice(extras.indexOf('  function coachActivities(a) {'), extras.indexOf('  /* Commento del coach su un singolo pasto'));
  assert.match(coachActivities, /bestEffortsCard\(a\)/, 'la scheda Allenamenti del coach mostra i migliori sforzi');
  assert.match(extras, /var bestOpen = t\.closest\('\[data-x-best-open\]'\);/);
  assert.match(extras, /view\.analysisActivity = bestActivityId;/);
  assert.match(extras, /X\.byId\('activityAnalysisTitle'\)/, 'il comando porta all’analisi dell’attività originale');
  assert.match(read('index.html'), /best-efforts\.js\?v=/);
  assert.match(read('sw.js'), /'\/best-efforts\.js'/);
  assert.match(read('server.js'), /'\/best-efforts\.js': \['best-efforts\.js'/);
  assert.match(read('Dockerfile'), /activity-analysis\.js best-efforts\.js/);
});
