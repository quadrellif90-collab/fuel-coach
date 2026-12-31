'use strict';

/* Validazione delle formule e preparazione del pilota: le fixture sono solo
   sintetiche, i casi dichiarano l'esito atteso o l'astensione e i documenti
   di protocollo devono restare coerenti. Nessun dato reale, nessuna rete. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };
const fixture = JSON.parse(read('Docs/pilota/fixture-sintetiche-formule.json'));

const MODULES = {
  'operational-day': 'operational-day.js',
  'auto': 'auto.js',
  'fueling-plan': 'fueling-plan.js',
  'sweat': 'sweat.js',
  'physio': 'physio.js',
  'health': 'health.js',
  'adaptation': 'adaptation.js',
  'expenditure': 'expenditure.js',
  'carb-codes': 'carb-codes.js',
  'product': 'product.js',
  'ai': 'ai.js',
  'activity-load': 'activity-load.js',
  'gpx': 'gpx.js',
  'workout': 'workout.js',
  'coaching': 'coaching.js'
};

function valueAt(value, pathName) {
  if (pathName === '.') return value;
  return String(pathName).split('.').reduce(function (current, key) {
    return current === null || current === undefined ? undefined : current[key];
  }, value);
}

function deepEqual(actual, expected) {
  try {
    assert.deepStrictEqual(actual, expected);
    return true;
  } catch (error) {
    return false;
  }
}

function checkExpectation(actual, expect, label) {
  if (expect.equals) {
    Object.keys(expect.equals).forEach(function (key) {
      assert.deepStrictEqual(valueAt(actual, key), expect.equals[key], label + ': ' + key);
    });
  }
  if (expect.contains) {
    Object.keys(expect.contains).forEach(function (key) {
      const text = String(valueAt(actual, key));
      assert.ok(text.indexOf(expect.contains[key]) >= 0, label + ': ' + key + ' non contiene «' + expect.contains[key] + '» (trovato: ' + text + ')');
    });
  }
  if (expect.truthy) {
    expect.truthy.forEach(function (key) {
      assert.ok(valueAt(actual, key), label + ': ' + key + ' deve essere vero');
    });
  }
  if (expect.falsy) {
    expect.falsy.forEach(function (key) {
      assert.ok(!valueAt(actual, key), label + ': ' + key + ' deve essere falso');
    });
  }
  if (expect.length) {
    Object.keys(expect.length).forEach(function (key) {
      const value = valueAt(actual, key);
      assert.ok(value && typeof value.length === 'number', label + ': ' + key + ' senza lunghezza');
      assert.equal(value.length, expect.length[key], label + ': lunghezza ' + key);
    });
  }
  if (expect.min) {
    Object.keys(expect.min).forEach(function (key) {
      assert.ok(Number(valueAt(actual, key)) >= expect.min[key], label + ': ' + key + ' sotto il minimo');
    });
  }
  if (expect.max) {
    Object.keys(expect.max).forEach(function (key) {
      assert.ok(Number(valueAt(actual, key)) <= expect.max[key], label + ': ' + key + ' sopra il massimo');
    });
  }
  if (expect.some) {
    Object.keys(expect.some).forEach(function (pathName) {
      const list = valueAt(actual, pathName);
      assert.ok(Array.isArray(list), label + ': ' + pathName + ' non è un elenco');
      expect.some[pathName].forEach(function (condition) {
        const found = list.some(function (row) {
          return row && deepEqual(row[condition.field], condition.equals);
        });
        assert.ok(found, label + ': nessun elemento in ' + pathName + ' con ' + condition.field + ' = ' + String(condition.equals));
      });
    });
  }
}

test('fixture sintetiche: schema, categorie richieste e nessun dato reale', function () {
  assert.equal(fixture.synthetic, true);
  assert.match(fixture.disclaimer, /sintetic/i);
  assert.match(fixture.disclaimer, /nessun.*dato.*reale/i);
  assert.ok(Array.isArray(fixture.cases) && fixture.cases.length >= 12);

  const categories = new Set(fixture.cases.map(function (item) { return item.category; }));
  [
    'dati-completi',
    'dati-incompleti',
    'unita-sbagliate',
    'valori-estremi-impossibili',
    'allenamento-breve',
    'allenamento-lungo',
    'allenamento-intenso',
    'gara-endurance-multiora',
    'allergeni-preferenze',
    'casi-astensione'
  ].forEach(function (category) {
    assert.ok(categories.has(category), 'categoria mancante: ' + category);
  });

  fixture.cases.forEach(function (item) {
    assert.equal(item.synthetic, true, item.id + ': deve essere sintetica');
    assert.match(item.id, /^SYN-/, item.id + ': identificativo sintetico');
    assert.ok(String(item.description || '').length > 20, item.id + ': descrizione carente');
    assert.ok(String(item.humanReview || '').length > 10, item.id + ': revisione umana non dichiarata');
    assert.ok(Array.isArray(item.probes) && item.probes.length, item.id + ': nessuna prova');
    item.probes.forEach(function (probe, index) {
      assert.equal(typeof probe.target, 'string', item.id + ' §' + index + ': target mancante');
      assert.ok(Array.isArray(probe.args), item.id + ' §' + index + ': args deve essere array');
      assert.ok(probe.expect && typeof probe.expect === 'object', item.id + ' §' + index + ': expect mancante');
    });
  });
});

test('fixture sintetiche: ogni prova esegue il modulo puro e rispetta l\'esito o l\'astensione', function () {
  const loaded = {};
  function loadModule(key) {
    if (!loaded[key]) {
      assert.ok(MODULES[key], 'modulo sconosciuto: ' + key);
      loaded[key] = require(path.join(root, MODULES[key]));
    }
    return loaded[key];
  }
  fixture.cases.forEach(function (item) {
    item.probes.forEach(function (probe, index) {
      const label = item.id + ' §' + index + ' ' + probe.target;
      const parts = String(probe.target).split('.');
      assert.equal(parts.length, 2, label + ': firma del target non valida');
      const mod = loadModule(parts[0]);
      assert.equal(typeof mod[parts[1]], 'function', label + ': funzione assente');
      const actual = mod[parts[1]].apply(null, probe.args);
      checkExpectation(actual, probe.expect, label);
    });
  });
});

test('ancoraggi nel codice delle contraddizioni dichiarate', function () {
  assert.ok(Array.isArray(fixture.sourceChecks) && fixture.sourceChecks.length >= 1);
  fixture.sourceChecks.forEach(function (check) {
    const source = read(check.file);
    check.contains.forEach(function (needle) {
      assert.ok(source.indexOf(needle) >= 0, check.file + ': ancoraggio mancante «' + needle + '»');
    });
  });
});

test('registro delle formule: ambiti, campi obbligatori, contraddizioni e blocchi', function () {
  const doc = read('Docs/FORMULE-E-SOGLIE.md');
  [
    'Fabbisogno energetico',
    'Macronutrienti e carboidrati',
    'Timing dei pasti',
    'Idratazione, sudore e sodio',
    'Fueling',
    'Carichi, FTP, soglie',
    'Suggerimenti AI'
  ].forEach(function (heading) {
    assert.ok(doc.indexOf(heading) >= 0, 'ambito mancante: ' + heading);
  });
  ['Fonte o razionale', 'Unità e input', 'Ipotesi, limiti e range', 'Input mancanti o anomali', 'Intervento umano e stato'].forEach(function (column) {
    assert.ok(doc.indexOf(column) >= 0, 'colonna mancante: ' + column);
  });
  for (let n = 1; n <= 12; n += 1) {
    assert.ok(doc.indexOf('D-' + String(n).padStart(2, '0')) >= 0, 'contraddizione/limite mancante: D-' + n);
  }
  assert.match(doc, /Nessuna fonte scientifica.*inventata/i);
  assert.match(doc, /validazione\s+scientifica\s+e\s+professionale\s+non\s+ancora\s+eseguita/i);
  assert.match(doc, /bloccat/i);
  assert.match(doc, /fixture-sintetiche-formule\.json/);
  assert.match(doc, /non eseguit|non ancora eseguit/i);
});

test('protocollo del pilota: composizione, consensi, onboarding, metriche e rapporto', function () {
  const pilot = read('Docs/PILOT.md');
  assert.match(pilot, /cinque atleti/i);
  assert.match(pilot, /coach osservatore/i);
  assert.match(pilot, /quattro settimane|4 settimane/i);
  assert.match(pilot, /4\/5/);
  assert.match(pilot, /30 secondi|sotto 30 s/i);
  assert.match(pilot, /tempo.*coach|coach.*tempo/i);
  assert.match(pilot, /consenso/i);
  assert.match(pilot, /incident/i);
  assert.match(pilot, /pseudonim/i);
  assert.match(pilot, /cancellazione/i);
  assert.match(pilot, /rapporto finale/i);
  assert.match(pilot, /non ancora eseguiti|nessun.*reclutato/i);

  const protocol = read('Docs/pilota/PIL-01-02-reclutamento-baseline.md');
  assert.match(protocol, /Criteri di inclusione \/ esclusione/);
  assert.match(protocol, /Consenso informato alla revisione/i);
  assert.match(protocol, /Onboarding/i);
  assert.match(protocol, /Baseline/i);
  assert.match(protocol, /Feedback/i);
  assert.match(protocol, /Gestione degli incidenti/i);
  assert.match(protocol, /Separazione tra dati d'uso e dati di salute/i);
  assert.match(protocol, /Pseudonimizzazione e cancellazione/i);
  assert.match(protocol, /Modello di rapporto finale/i);
  assert.match(protocol, /fixture sintetiche/i);
  assert.match(protocol, /nessun partecipante reclutato|nessun contatto effettuato|non ancora eseguit/i);

  const register = read('Docs/pilota/template-registro-pilota.md');
  assert.match(register, /Dati d'uso/i);
  assert.match(register, /Dati di salute/i);
  assert.match(register, /Feedback/i);
  assert.match(register, /Pseudonimizzazione/i);
  assert.match(register, /Rapporto finale/i);
});
