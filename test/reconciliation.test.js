'use strict';
/* La riconciliazione non può invecchiare in silenzio: ogni passo della roadmap
   operativa e ogni attività del backlog devono restare classificati nel
   documento di riconciliazione, con una sola roadmap operativa e senza il
   duplicato M15-05. Controllo statico, senza rete né date. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const roadmap = require('../roadmap.js');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const reconciliation = read('Docs/RICONCILIAZIONE-ROADMAP.md');
const roadmapDoc = read('ROADMAP.md');
const backlog = read('Docs/BACKLOG-COMPLETAMENTO.md');
const archive = read('Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md');
const piano = read('Docs/PIANO-COMPLETAMENTO.md');

test('la roadmap operativa è una sola: 102 passi e nessun duplicato M15-05', function () {
  const parsed = roadmap.parse(roadmapDoc);
  assert.equal(parsed.milestones.length, 16);
  assert.equal(parsed.milestones.reduce((sum, m) => sum + m.steps.length, 0), 102);
  const ids = parsed.milestones.reduce((list, m) => list.concat(m.steps.map((s) => s.id)), []);
  assert.ok(!ids.includes('M15-05'), 'M15-05 è stato ritirato in favore di M5-01');
  assert.ok(!roadmap.RULES.some((rule) => rule.id === 'M15-05'), 'regola M15-05 ancora in roadmap.js');
  assert.match(roadmapDoc, /unica roadmap operativa/);
  assert.match(roadmapDoc, /RICONCILIAZIONE-ROADMAP\.md/);
  assert.match(roadmapDoc, /BACKLOG-COMPLETAMENTO\.md/);
});

test('ogni passo della roadmap e ogni attività del backlog sono classificati', function () {
  const parsed = roadmap.parse(roadmapDoc);
  const ids = parsed.milestones.reduce((list, m) => list.concat(m.steps.map((s) => s.id)), []);
  for (const id of ids) {
    assert.ok(reconciliation.includes('| ' + id + ' |'), 'passo non classificato: ' + id);
  }
  for (let n = 1; n <= 42; n += 1) {
    const id = String(n).padStart(2, '0');
    assert.ok(reconciliation.includes('| ' + id + ' |'), 'attività non classificata: ' + id);
  }
  for (const label of ['completato e verificato', 'implementato ma non verificato', 'aperto', 'obsoleto', 'bloccato da decisione']) {
    assert.ok(reconciliation.includes(label), 'esito mancante: ' + label);
  }
  assert.match(reconciliation, /M15-05 → M5-01/);
  assert.match(reconciliation, /Priorità/);
  assert.match(reconciliation, /Responsabile/);
  assert.match(reconciliation, /Accettazione/);
  assert.match(reconciliation, /Dipendenze/);
  assert.match(reconciliation, /non è stato dichiarato completato/);
});

test('piano archiviato, backlog riconciliato e archivio conservano la storia', function () {
  assert.match(piano, /Documento archiviato — base 5\.69\.1/);
  assert.match(piano, /Classificazione delle sezioni/);
  assert.match(backlog, /RICONCILIAZIONE-ROADMAP\.md/);
  assert.match(backlog, /ARCHIVIO-BACKLOG-COMPLETAMENTO\.md/);
  assert.match(backlog, /Registro delle attività aperte/);
  assert.match(archive, /01 · Stabilizzare Decisione settimanale su WebKit/);
  assert.match(archive, /42 · Chiudere parità, rilascio e handoff/);
  assert.match(read('README.md'), /102 passi/);
  assert.match(read('README.md'), /RICONCILIAZIONE-ROADMAP\.md/);
  assert.match(read('Docs/AGENT-HANDOFF.md'), /5\.204\.0/);
  assert.match(read('audit/STATE.md'), /5\.204\.0/);
  assert.match(read('Docs/MASTER-ROADMAP.md'), /5\.204\.0/);
  assert.match(read('WORKLOG.md'), /5\.204\.0/);
  assert.match(read('CHANGELOG.md'), /## 5\.204\.0/);
});
