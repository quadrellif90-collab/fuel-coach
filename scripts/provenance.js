'use strict';
/* Impronta dei sorgenti: per ogni file del Programma il suo SHA-256, in ordine
   di percorso. Serve a due cose concrete:
   - dimostrare la paternità: due copie identiche hanno le stesse impronte, una
     copia modificata se ne distingue;
   - accorgersi di una modifica fatta fuori dal repository.
   Nessun segreto: gli hash dei file pubblici non rivelano il loro contenuto.
   Uso:  node scripts/provenance.js           scrive PROVENANCE.txt
         node scripts/provenance.js --check   confronta e dice se è diverso */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const OUT = path.join(root, 'PROVENANCE.txt');
const EXTENSIONS = ['.js', '.html', '.css', '.json', '.md', '.sql', '.yml', '.yaml', '.txt', '.svg', '.ico', '.png'];
const SKIP_DIRS = ['node_modules', '.git', 'artifacts', 'test-results', 'playwright-report', 'data', 'coverage'];
const SKIP_FILES = ['PROVENANCE.txt'];

function walk(dir, prefix, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort(function (a, b) {
    return a.name.localeCompare(b.name);
  });
  entries.forEach(function (entry) {
    const full = path.join(dir, entry.name);
    const rel = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (SKIP_DIRS.indexOf(entry.name) >= 0) return;
      walk(full, rel, out);
      return;
    }
    if (SKIP_FILES.indexOf(rel) >= 0) return;
    if (EXTENSIONS.indexOf(path.extname(entry.name).toLowerCase()) < 0) return;
    out.push({ rel: rel, full: full });
  });
}

function manifest() {
  const files = [];
  walk(root, '', files);
  const lines = files.map(function (file) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(file.full)).digest('hex');
    return hash + '  ' + file.rel;
  });
  const totals = crypto.createHash('sha256').update(lines.join('\n')).digest('hex');
  return {
    count: lines.length,
    totals: totals,
    lines: lines,
    text: [
      '# Impronta dei sorgenti — Fuel Coach',
      '# Copyright (c) 2026 Francesco Quadrelli. Tutti i diritti riservati.',
      '# SHA-256 di ogni file, in ordine di percorso. Rigenerata a ogni pubblicazione.',
      '# Impronta complessiva: ' + totals,
      '# File: ' + lines.length,
      '',
      lines.join('\n'),
      ''
    ].join('\n')
  };
}

const data = manifest();

if (process.argv.indexOf('--check') >= 0) {
  const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (current !== data.text) {
    console.error('PROVENANCE.txt non corrisponde ai sorgenti: ' + data.count + ' file, impronta ' + data.totals);
    process.exit(1);
  }
  console.log('PROVENANCE.txt corrisponde: ' + data.count + ' file, impronta ' + data.totals);
  process.exit(0);
}

fs.writeFileSync(OUT, data.text);
console.log('PROVENANCE.txt scritto: ' + data.count + ' file, impronta ' + data.totals);
