'use strict';

/* Confronto delle versioni del piano gara approvato: ogni versione si confronta
   con quella prima; i campi cambiati si vedono prima → dopo e i rifornimenti
   aggiunti, tolti o cambiati sono segnati uno per uno con la versione in cui
   sono entrati. Una versione uguale si dice senza novità; il confronto legge
   solo il piano dell'atleta e non modifica niente. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../product.js');

test('ogni versione si confronta con quella prima: campi e rifornimenti con la loro versione', function () {
  const plan = {
    id: 'race_1', version: 2, status: 'approved',
    title: 'Gran Fondo', date: '2026-12-15', start: '08:00',
    before: 'Colazione', recovery: 'Bevanda', note: 'Nota nuova', nutritionNote: 'Nota nutrizionale',
    rows: [
      { minute: 30, product: 'Gel', carbs: 30, fluid: 300 },
      { minute: 45, product: 'Acqua', carbs: 0, fluid: 500 },
      { minute: 60, product: 'Barra', carbs: 40, fluid: 200 }
    ],
    history: [{
      id: 'race_1', version: 1, status: 'approved',
      title: 'Gran Fondo', date: '2026-12-15', start: '08:00',
      before: 'Colazione', recovery: 'Bevanda', note: 'Nota vecchia',
      rows: [
        { minute: 30, product: 'Gel', carbs: 25, fluid: 300 },
        { minute: 60, product: 'Barra', carbs: 40, fluid: 200 }
      ]
    }]
  };
  const beforeJson = JSON.stringify(plan);
  const diffs = P.raceVersionDiffs(plan);
  assert.equal(JSON.stringify(plan), beforeJson, 'il confronto non modifica il piano');
  assert.equal(diffs.length, 1);
  const d = diffs[0];
  assert.equal(d.version, 2);
  assert.equal(d.previousVersion, 1);
  assert.equal(d.same, false);
  assert.deepEqual(d.changes.map((c) => c.field), ['note', 'nutritionNote']);
  assert.deepEqual(d.changes[0], { field: 'note', label: 'Indicazioni', from: 'Nota vecchia', to: 'Nota nuova' });
  assert.deepEqual(d.changes[1], { field: 'nutritionNote', label: 'Nota nutrizionale', from: '—', to: 'Nota nutrizionale' });
  assert.equal(d.supplies.length, 2, 'un rifornimento cambiato e uno aggiunto');
  const changed = d.supplies.find((s) => s.action === 'changed');
  assert.ok(changed, 'manca il rifornimento cambiato');
  assert.equal(changed.version, 2, 'il rifornimento cambiato porta la versione in cui è entrato');
  assert.equal(changed.minute, 30);
  assert.equal(changed.before.carbs, 25);
  assert.equal(changed.after.carbs, 30);
  const added = d.supplies.find((s) => s.action === 'added');
  assert.ok(added, 'manca il rifornimento aggiunto');
  assert.equal(added.version, 2, 'il rifornimento aggiunto porta la versione in cui è entrato');
  assert.equal(added.minute, 45);
  assert.equal(added.after.product, 'Acqua');
  assert.equal(d.supplies.some((s) => s.action === 'removed'), false, 'nessun rifornimento tolto');
});

test('i rifornimenti tolti portano la versione, e una versione uguale si dice senza novità', function () {
  const v1 = {
    version: 1, title: 'Gara', date: '2026-12-15', start: '08:00',
    before: 'Colazione', recovery: 'Bevanda', note: '',
    rows: [
      { minute: 30, product: 'Gel', carbs: 25, fluid: 300 },
      { minute: 60, product: 'Barra', carbs: 40, fluid: 200 }
    ]
  };
  const v2 = Object.assign({}, v1, { version: 2, rows: [{ minute: 30, product: 'Gel', carbs: 25, fluid: 300 }] });
  const v3 = Object.assign({}, v2, { version: 3 });
  const plan = Object.assign({}, v3, { status: 'approved', history: [v2, v1] });
  const diffs = P.raceVersionDiffs(plan);
  assert.equal(diffs.length, 2, 'due confronti: la versione 3 con la 2 e la 2 con la 1');
  assert.equal(diffs[0].version, 3, 'la versione più recente viene prima');
  assert.equal(diffs[0].previousVersion, 2);
  assert.equal(diffs[0].same, true, 'una versione uguale si dice senza novità');
  assert.deepEqual(diffs[0].changes, []);
  assert.deepEqual(diffs[0].supplies, []);
  assert.equal(diffs[1].version, 2);
  assert.equal(diffs[1].same, false);
  assert.equal(diffs[1].supplies.length, 1);
  assert.equal(diffs[1].supplies[0].action, 'removed');
  assert.equal(diffs[1].supplies[0].version, 2, 'il rifornimento tolto porta la versione in cui è uscito');
  assert.equal(diffs[1].supplies[0].before.minute, 60);
  assert.equal(diffs[1].supplies[0].after, null);
  assert.equal(P.raceRowText(diffs[1].supplies[0].before), '+60 min · Barra · 40 g carboidrati · 200 ml · con sé');
});

test('una sola versione non ha confronti e i campi vuoti si mostrano come —', function () {
  assert.deepEqual(P.raceVersionDiffs({ version: 1, status: 'approved', rows: [] }), []);
  assert.deepEqual(P.raceVersionDiffs(null), []);
  const plan = {
    version: 2, status: 'approved', title: 'Gara', date: '2026-12-15', start: '08:00',
    rows: [{ minute: 20, product: 'Gel', carbs: 25, fluid: 300 }],
    history: [{ version: 1, title: 'Gara vecchia', date: '2026-12-15', start: '09:00', before: 'Vecchia colazione', rows: [] }]
  };
  const d = P.raceVersionDiffs(plan)[0];
  assert.equal(d.changes.length, 3);
  assert.deepEqual(d.changes.map((c) => c.field), ['title', 'start', 'before']);
  assert.equal(d.changes[0].from, 'Gara vecchia');
  assert.equal(d.changes[0].to, 'Gara');
  assert.equal(d.changes[2].from, 'Vecchia colazione');
  assert.equal(d.changes[2].to, '—');
  assert.equal(d.supplies.length, 1);
  assert.equal(d.supplies[0].action, 'added');
});

test('il piano gara approvato mostra il confronto fra le versioni, non la bozza', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-product.js'), 'utf8');
  const product = fs.readFileSync(path.join(__dirname, '..', 'product.js'), 'utf8');
  assert.match(ui, /P\.raceVersionDiffs\(r\)/, 'manca il confronto fra le versioni');
  assert.match(ui, /r\.status!=='approved'/, 'il confronto non guarda il piano approvato');
  assert.match(ui, /Versioni del piano · confronto con quella prima/, 'manca il riquadro delle versioni');
  assert.match(ui, /Senza novità: stessi campi e stessi rifornimenti/, 'una versione uguale non si dice senza novità');
  assert.match(ui, /'Aggiunto':.*'Tolto':'Cambiato'/, 'i rifornimenti aggiunti, tolti o cambiati non si segnano');
  assert.match(ui, /esc\(verb\+' in v'\+String\(s\.version\)\)/, 'i rifornimenti non portano la versione in cui sono entrati');
  assert.match(ui, /esc\(String\(c\.from\)\)\+' → '\+esc\(String\(c\.to\)\)/, 'i campi cambiati non si vedono prima → dopo');
  assert.match(ui, /raceVersionList\(r\)/, 'il piano gara non mostra il confronto');
  assert.match(product, /function raceVersionDiffs\(plan\)/, 'manca il confronto fra le versioni nel prodotto');
});
