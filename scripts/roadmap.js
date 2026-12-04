'use strict';
/* Riallinea ROADMAP.md al codice.

   node scripts/roadmap.js            riscrive le caselle e stampa il riepilogo
   node scripts/roadmap.js --check    controlla la definizione (esce 1 se rotta)
   node scripts/roadmap.js --summary  stampa solo la tabella (per il workflow)
   node scripts/roadmap.js --json     stato completo in JSON

   Nessuna rete, nessuna data: due esecuzioni sullo stesso repository producono
   lo stesso file. Le righe che il calcolo non deve toccare (la prosa e i passi
   manuali) restano come sono. */

const fs = require('node:fs');
const path = require('node:path');
const roadmap = require('../roadmap.js');

const root = path.join(__dirname, '..');
const file = path.join(root, 'ROADMAP.md');
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const summaryOnly = args.includes('--summary');
const asJson = args.includes('--json');

let markdown = '';
try {
  markdown = fs.readFileSync(file, 'utf8');
} catch (error) {
  console.error('ROADMAP.md non leggibile: ' + (error && error.message));
  process.exit(1);
}

const problems = roadmap.validate(markdown);
if (problems.length) {
  console.error('Roadmap non coerente:');
  problems.forEach(function (problem) { console.error('  - ' + problem); });
  process.exit(1);
}

const io = roadmap.ioFrom(root);
const result = roadmap.compute(markdown, io);
const aligned = roadmap.apply(markdown, io);

if (asJson) {
  process.stdout.write(JSON.stringify({ totals: result.totals, milestones: result.milestones }, null, 2) + '\n');
  process.exit(0);
}

if (summaryOnly) {
  process.stdout.write(roadmap.summaryTable(result) + '\n');
  process.exit(0);
}

if (checkOnly) {
  process.stdout.write(roadmap.summaryTable(result) + '\n');
  if (aligned.markdown !== markdown) {
    console.log('\nCaselle da allineare (' + aligned.changed.length + '): ' + aligned.changed.join(', '));
    console.log('Il workflow «Roadmap» le allinea quando lo avvii a mano (Actions → Run workflow); in locale: node scripts/roadmap.js');
  } else {
    console.log('\nRoadmap allineata al codice.');
  }
  process.exit(0);
}

if (aligned.markdown !== markdown) {
  fs.writeFileSync(file, aligned.markdown);
  console.log('Roadmap aggiornata: ' +
    (aligned.changed.length ? aligned.changed.join(', ') : 'solo riepilogo'));
} else {
  console.log('Roadmap già allineata.');
}
process.stdout.write(roadmap.summaryTable(result) + '\n');
