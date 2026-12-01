'use strict';
/* La roadmap è coerente e il suo stato è riproducibile. Nessun test qui
   controlla che i passi siano "fatti": controlla che il meccanismo sia vero. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const roadmap = require('../roadmap.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const markdown = read('ROADMAP.md');
const io = roadmap.ioFrom(root);

test('ogni milestone ha passi e ogni passo ha una regola', function () {
  assert.deepStrictEqual(roadmap.validate(markdown), [], roadmap.validate(markdown).join('; '));
  const parsed = roadmap.parse(markdown);
  assert.equal(parsed.milestones.length, 7);
  assert.equal(parsed.milestones.reduce((sum, m) => sum + m.steps.length, 0), 36);
  assert.deepStrictEqual(parsed.orphans, []);
});

test('il testo della roadmap usato nel confronto è la versione allineata', function () {
  const aligned = roadmap.apply(markdown, io);
  assert.equal(aligned.markdown, markdown, 'passi da allineare: ' + aligned.changed.join(', '));
});

test('le caselle aperte dichiarano la prova che manca, quelle chiuse la dichiarano come prova', function () {
  const paragraph = {};
  markdown.split(/\n\s*\n/).forEach(function (block) {
    const found = block.match(/^- \[[ xX]\] \*\*([A-Z0-9]+-\d+)\*\*/m);
    if (found) paragraph[found[1]] = block;
  });
  parsedSteps().forEach(function (step) {
    const rule = roadmap.ruleOf(step.id);
    if (rule.manual) {
      assert.match(step.line, /manuale/, step.id + ': un passo manuale va segnalato');
      return;
    }
    assert.ok(rule.evidence.length, step.id + ': regola senza prove');
    assert.match(paragraph[step.id] || '', /\*Prova(?: che manca)?\*/, step.id + ': manca la prova scritta');
  });
});

function parsedSteps() {
  const parsed = roadmap.parse(markdown);
  const steps = [];
  parsed.milestones.forEach(function (m) {
    m.steps.forEach(function (s) { steps.push({ id: s.id, line: parsed.lines[s.lineIndex] }); });
  });
  return steps;
}

test('una regola si chiude solo con la prova vera, non con la prosa', function () {
  const fake = {
    exists: (name) => name === 'modulo.js',
    read: (name) => name === 'modulo.js' ? 'una riga\nseconda riga' : ''
  };
  assert.deepStrictEqual(roadmap.checkEvidence({ file: 'modulo.js' }, fake), { done: true, note: '' });
  assert.equal(roadmap.checkEvidence({ file: 'assente.js' }, fake).done, false);
  assert.equal(roadmap.checkEvidence({ file: 'modulo.js', has: 'seconda riga' }, fake).done, true);
  assert.equal(roadmap.checkEvidence({ file: 'modulo.js', has: 'seconda riga', min: 2 }, fake).done, false);
  assert.equal(roadmap.checkEvidence({ file: 'modulo.js', lacks: 'seconda riga' }, fake).done, false);
  assert.equal(roadmap.checkEvidence({ file: 'modulo.js', lacks: 'non c’è' }, fake).done, true);
});

test('il conteggio è letterale: i caratteri speciali non diventano espressioni regolari', function () {
  assert.equal(roadmap.count('a.b a.b a.b', 'a.b'), 3);
  assert.equal(roadmap.count('x?y x?y', 'x?y'), 2);
  assert.equal(roadmap.count('aaa', 'aa'), 1, 'le occorrenze sovrapposte contano una sola volta');
});

test('i passi manuali restano come scritti e non vengono spuntati dal calcolo', function () {
  const sample = [
    '# Roadmap',
    '## M1 — Prova',
    '- [ ] **M1-01** chiuso automaticamente',
    '- [ ] **M1-03** manuale, da chiudere a mano',
    ''
  ].join('\n');
  const state = roadmap.compute(sample, roadmap.ioFrom(root));
  /* M1-01: server.js contiene wakeScheduledWork due volte (definizione e
     /api/ping), la regola ne chiede tre: resta aperto. M1-03 è manuale: la
     casella resta vuota. */
  assert.equal(state.milestones[0].steps[0].manual, false);
  assert.equal(state.milestones[0].steps[1].manual, true);
  const aligned = roadmap.apply(sample, roadmap.ioFrom(root));
  assert.match(aligned.markdown, /- \[ \] \*\*M1-03\*\*/);
  assert.match(aligned.markdown, /<!-- stato: 0\/2 chiusi -->/);
  assert.match(aligned.markdown, /<!-- riepilogo: 0\/2 chiusi · 0% -->/);
});

test('il riepilogo e lo stato corrispondono al calcolo corrente', function () {
  const result = roadmap.compute(markdown, io);
  assert.match(markdown, new RegExp('<!-- riepilogo: ' + result.totals.done + '/' + result.totals.total));
  result.milestones.forEach(function (m) {
    assert.match(markdown, new RegExp('<!-- stato: ' + m.done + '/' + m.total));
  });
  assert.match(roadmap.summaryTable(result), /Milestone \| Chiusi/);
  assert.match(roadmap.summaryTable(result), /Totale/);
});

test('un passo non si chiude se la regola non c’è', function () {
  const state = roadmap.statusOf(null, io);
  assert.equal(state.done, false);
  assert.match(state.missing[0], /nessuna regola/);
});

test('workflow, CI e script chiamano davvero il calcolo', function () {
  const ci = read('.github/workflows/ci.yml');
  const workflow = read('.github/workflows/roadmap.yml');
  const script = read('scripts/roadmap.js');
  assert.match(ci, /Roadmap coerente/);
  assert.match(ci, /scripts\/roadmap\.js --check/);
  assert.match(workflow, /branches: \[main\]/);
  assert.match(workflow, /contents: write/);
  assert.match(workflow, /git commit -m/);
  assert.match(script, /roadmap\.apply/);
  assert.match(script, /--check/);
});
