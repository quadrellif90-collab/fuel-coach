'use strict';

/* La soglia di copertura gira dentro la build.
   La misura esisteva solo in `.github/workflows/ci.yml`, che non parte da solo
   (la fatturazione dell'account rifiutava i job): un calo di copertura non
   fermava mai niente. Qui la suite si esegue **una volta sola** con la copertura
   di Node, e sotto la soglia il deploy non parte.
   La soglia non si abbassa per far passare un calo: si alza quando la copertura
   reale sale. */

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_THRESHOLD = 30;

/* Riga del riepilogo: `# all files | 42.5 | ...`. La forma cambia fra le
   versioni di Node, quindi la riga si cerca per nome e si legge il campo dopo la
   prima barra — non una posizione fissa dentro il testo. */
function parse(output) {
  const text = String(output || '');
  const line = text.split('\n').filter(function (row) {
    return /^#\s*all files\s*\|/.test(row);
  }).pop();
  if (!line) return null;
  const fields = line.split('|');
  if (fields.length < 2) return null;
  const percent = Number(fields[1].trim());
  if (!Number.isFinite(percent)) return null;
  const failed = /^#\s*fail\s+(\d+)/m.exec(text);
  return {
    percent: percent,
    failures: failed ? Number(failed[1]) : 0,
    /* Quante righe della suite e quante righe di codice sono state lette: senza
       questo, «30%» non dice di cosa. */
    summary: line.trim()
  };
}

function lineCount(output, name) {
  const found = new RegExp('^#\\s*' + name + '\\s+(\\d+)', 'm').exec(String(output || ''));
  return found ? Number(found[1]) : 0;
}

function run(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const threshold = Number(opts.threshold) || DEFAULT_THRESHOLD;
  const files = fs.readdirSync(path.join(root, 'test'))
    .filter(function (name) { return /\.test\.js$/.test(name); })
    .sort()
    .map(function (name) { return 'test/' + name; });
  const result = spawnSync(process.execPath, ['--test', '--experimental-test-coverage'].concat(files), {
    cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
  });
  const output = (result.stdout || '') + (result.stderr || '');
  const parsed = parse(output);
  const report = {
    ok: false,
    threshold: threshold,
    percent: parsed ? parsed.percent : null,
    failures: parsed ? parsed.failures : lineCount(output, 'fail'),
    tests: lineCount(output, 'tests'),
    passed: lineCount(output, 'pass'),
    reason: ''
  };
  if ((result.status || 0) !== 0 || report.failures > 0) {
    report.reason = 'prove cadute: ' + report.failures + ' su ' + report.tests;
    return { report: report, output: output };
  }
  if (!parsed) {
    report.reason = 'riepilogo di copertura non trovato';
    return { report: report, output: output };
  }
  if (parsed.percent < threshold) {
    report.reason = 'copertura righe ' + parsed.percent + '% sotto la soglia ' + threshold + '%';
    return { report: report, output: output };
  }
  report.ok = true;
  return { report: report, output: output };
}

if (require.main === module) {
  const threshold = Number(process.argv[2]) || DEFAULT_THRESHOLD;
  const result = run({ threshold: threshold });
  if (!result.report.ok) {
    /* La coda dell'uscita dice quale prova è caduta: senza, il log della build
       riporta solo «exit code 1». Si stampano le righe delle prove fallite e il
       loro errore, non le ultime righe qualsiasi. */
    const lines = result.output.split('\n');
    const failures = lines.filter(function (row) {
      return /not ok\s+\d+/.test(row) || /^\s+(error|expected|actual|code):/.test(row) || /^\s+at .*test\//.test(row);
    });
    process.stderr.write((failures.length ? failures : lines.slice(-40)).slice(0, 120).join('\n') + '\n');
    process.stderr.write('error: ' + result.report.reason + '\n');
    process.exit(1);
  }
  process.stdout.write('Copertura righe ' + result.report.percent + '% (soglia ' + result.report.threshold +
    '%), prove ' + result.report.passed + '/' + result.report.tests + '.\n');
}

module.exports = { parse: parse, run: run, DEFAULT_THRESHOLD: DEFAULT_THRESHOLD };
