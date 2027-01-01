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
  assert.equal(parsed.milestones.length, 16);
  assert.equal(parsed.milestones.reduce((sum, m) => sum + m.steps.length, 0), 102);
  assert.deepStrictEqual(parsed.orphans, []);
});

test('il calcolo accende una casella quando la prova compare e la spegne quando scompare', function () {
  /* Non confrontiamo il file con sé stesso: il workflow Roadmap lo allinea nel
     commit successivo, che gira con [skip ci]. Qui si prova il comportamento.
     Una regola vera con un io finto dimostra che il passo dipende dal codice. */
  const sample = [
    '# Roadmap',
    '## M1 — Prova',
    '<!-- stato: 0/1 chiusi -->',
    '- [ ] **M1-02** passo di prova',
    '  - *Prova che manca*: marcatore assente.',
    ''
  ].join('\n');
  const absent = { exists: () => false, read: () => '' };
  const present = { exists: (f) => f === 'modulo.js', read: () => 'marcatore' };
  const rule = { id: 'M1-02', evidence: [{ file: 'modulo.js', has: 'marcatore' }] };
  const original = roadmap.ruleOf('M1-02');
  roadmap.RULES[roadmap.RULES.indexOf(original)] = rule;
  try {
    assert.equal(roadmap.compute(sample, absent).milestones[0].steps[0].done, false);
    const aligned = roadmap.apply(sample, present);
    assert.match(aligned.markdown, /- \[x\] \*\*M1-02\*\*/);
    assert.match(aligned.markdown, /<!-- stato: 1\/1 chiusi -->/);
    assert.match(aligned.markdown, /<!-- riepilogo: 1\/1 chiusi · 100% -->/);
  } finally {
    roadmap.RULES[roadmap.RULES.indexOf(rule)] = original;
  }
});

test('le caselle aperte dichiarano la prova che manca, quelle chiuse la dichiarano come prova', function () {
  const parsed = roadmap.parse(markdown);
  const allSteps = parsed.milestones.reduce((list, m) => list.concat(m.steps), []);
  parsedSteps().forEach(function (step) {
    const rule = roadmap.ruleOf(step.id);
    if (rule.manual) {
      assert.match(step.line, /manuale/, step.id + ': un passo manuale va segnalato');
      return;
    }
    assert.ok(rule.evidence.length, step.id + ': regola senza prove');
    /* Il blocco del passo va dalla sua riga al passo o all'intestazione
       successiva: i passi sono consecutivi, non separati da righe vuote. */
    const at = allSteps.findIndex(function (s) { return s.id === step.id; });
    let end = parsed.lines.length;
    for (let i = step.lineIndex + 1; i < parsed.lines.length; i += 1) {
      if (roadmap.STEP.test(parsed.lines[i]) || roadmap.HEADING.test(parsed.lines[i])) { end = i; break; }
    }
    const block = parsed.lines.slice(step.lineIndex, end).join('\n');
    assert.match(block, /\*Prova(?: che manca)?\*/, step.id + ': manca la prova scritta');
    assert.ok(at >= 0, step.id + ': passo non indicizzato');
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
  /* Non si usa un passo vero «aperto»: con il lavoro fatto, gli aperti sono
     tutti manuali. Si sostituisce la regola di un passo esistente con una che
     non può essere soddisfatta, così la prova resta vera qualunque cosa il
     repository contenga. */
  const sample = [
    '# Roadmap',
    '## M1 — Prova',
    '- [ ] **M3-05** passo con una prova che non esiste',
    '- [ ] **M1-03** manuale, da chiudere a mano',
    ''
  ].join('\n');
  const original = roadmap.ruleOf('M3-05');
  roadmap.RULES[roadmap.RULES.indexOf(original)] = { id: 'M3-05', evidence: [{ file: 'non-esiste.js' }] };
  try {
    const state = roadmap.compute(sample, roadmap.ioFrom(root));
    assert.equal(state.milestones[0].steps[0].manual, false);
    assert.equal(state.milestones[0].steps[0].done, false, 'la prova manca: resta aperto');
    assert.equal(state.milestones[0].steps[1].manual, true);
    const aligned = roadmap.apply(sample, roadmap.ioFrom(root));
    assert.match(aligned.markdown, /- \[ \] \*\*M1-03\*\*/);
    assert.match(aligned.markdown, /<!-- stato: 0\/2 chiusi -->/);
    assert.match(aligned.markdown, /<!-- riepilogo: 0\/2 chiusi · 0% -->/);
  } finally {
    roadmap.RULES[roadmap.RULES.indexOf(roadmap.ruleOf('M3-05'))] = original;
  }
});

test('riepilogo e stato hanno il formato che il workflow sa riscrivere', function () {
  /* I numeri possono essere une dietro al codice: è il workflow Roadmap ad
     allinearli nel commit successivo. Qui si controlla il formato, non la
     fotografia, così la CI non diventa rossa su un file che il bot sta per
     correggere da sé. */
  assert.match(markdown, /<!-- riepilogo: \d+\/\d+ chiusi · \d+% -->/);
  assert.equal((markdown.match(/<!-- riepilogo:/g) || []).length, 1);
  const parsed = roadmap.parse(markdown);
  const statusLines = markdown.match(/<!-- stato: \d+\/\d+ chiusi -->/g) || [];
  assert.equal(statusLines.length, parsed.milestones.length, 'una riga di stato per milestone');
  assert.equal((markdown.match(/<!-- stato:/g) || []).length, parsed.milestones.length);
  assert.match(roadmap.summaryTable(roadmap.compute(markdown, io)), /Milestone \| Chiusi/);
  assert.match(roadmap.summaryTable(roadmap.compute(markdown, io)), /Totale/);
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
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /contents: write/);
  assert.match(workflow, /git commit -m/);
  /* Il workflow non deve partire da solo: le Actions sono spente per la
     fatturazione e ogni corsa rifiutata mandava un'email. */
  assert.doesNotMatch(workflow, /^ {2}push:/m, 'il workflow Roadmap non deve partire da un push');
  assert.match(script, /roadmap\.apply/);
  assert.match(script, /--check/);
});
