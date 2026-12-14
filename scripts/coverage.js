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
const os = require('node:os');
const path = require('node:path');

const DEFAULT_THRESHOLD = 30;

/* Il passo che è caduto, scritto dalla prova in un file temporaneo. Il log della
   build di Render riporta il riepilogo di questo script ma **non** l'uscita TAP
   della suite: senza questo canale, «1 su 796» non dice quale passo, e un giro
   intero va via per leggere un'asserzione. Il nome del passo entra nella riga di
   riepilogo, che è quella che si vede. */
const STEP_FILE = path.join(os.tmpdir(), 'fuel-test-step.txt');

function readStep() {
  try { return String(fs.readFileSync(STEP_FILE, 'utf8') || '').trim().slice(0, 300); }
  catch (e) { return ''; }
}

/* Riga del riepilogo: `# all files | 42.5 | ...` su Node 20/22,
   `ℹ all files | 42.5 | ...` da Node 24 (il marcatore TAP `#` è diventato
   `ℹ`, e la suite di riepilogo `# tests`/`# pass`/`# fail` è diventata
   `ℹ tests`/`ℹ pass`/`ℹ fail`). Con il solo `#` la soglia non misurava più
   niente sui Node nuovi e la build passava per un errore diverso: ora il
   marcatore è indifferente e la percentuale si legge sempre dal campo dopo la
   prima barra, non da una posizione fissa. */
const SUMMARY_MARK = '(?:#|ℹ)';
const SUMMARY_LINE = new RegExp('^' + SUMMARY_MARK + '\\s*all files\\s*\\|');

function parse(output) {
  const text = String(output || '');
  const line = text.split('\n').filter(function (row) {
    return SUMMARY_LINE.test(row);
  }).pop();
  if (!line) return null;
  const fields = line.split('|');
  if (fields.length < 2) return null;
  const percent = Number(fields[1].trim());
  if (!Number.isFinite(percent)) return null;
  const failed = new RegExp('^' + SUMMARY_MARK + '\\s*fail\\s+(\\d+)', 'm').exec(text);
  return {
    percent: percent,
    failures: failed ? Number(failed[1]) : 0,
    /* Quante righe della suite e quante righe di codice sono state lette: senza
       questo, «30%» non dice di cosa. */
    summary: line.trim()
  };
}

/* Stesso marcatore indifferente per i conteggi (`tests`, `pass`, `fail`):
   su Node 24+ il prefisso è `ℹ`, su Node 20/22 è `#`. */
function lineCount(output, name) {
  const found = new RegExp('^' + SUMMARY_MARK + '\\s*' + name + '\\s+(\\d+)', 'm').exec(String(output || ''));
  return found ? Number(found[1]) : 0;
}

function shouldRerunAI(names, output, step) {
  const text = [String(output || ''), String(step || '')].join(' ');
  if (String(step || '').trim() || /ai-roles\.test\.js/i.test(text)) return true;
  return (Array.isArray(names) ? names : []).some(function (name) {
    return /^(?:ambiti: ognuno vede e propone il suo|la chiave non esce e non è di nessun altro|un ambito sbagliato è fermato prima del fornitore|la proposta nasce senza toccare il piano|la proposta si vede solo nell’ambito che l’ha chiesta|approvare è l’unico punto in cui si scrive|rifiutare chiude senza applicare|un testo ostile non diventa un’azione|senza chiave l’assistente è spento)$/.test(name);
  });
}

function run(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const threshold = Number(opts.threshold) || DEFAULT_THRESHOLD;
  const files = fs.readdirSync(path.join(root, 'test'))
    .filter(function (name) { return /\.test\.js$/.test(name); })
    .sort()
    .map(function (name) { return 'test/' + name; });
  /* Il passo della prova precedente non deve restare appiccicato a una caduta
     nuova: si toglie prima di eseguire la suite. */
  try { fs.unlinkSync(STEP_FILE); } catch (e) { /* nessun passo precedente */ }
  // Ogni file può avviare server di integrazione. Limita la concorrenza per
  // evitare timeout all'avvio nei builder con CPU condivisa.
  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=4', '--experimental-test-coverage'].concat(files), {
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
    /* Il nome delle prove cadute e la prima riga del loro errore: senza, il log
       della build riporta «1 su 745» e non si sa quale passo ha ceduto. */
    const lines = output.split('\n');
    const names = [];
    let detail = '';
    for (let i = 0; i < lines.length; i += 1) {
      const found = /^\s*not ok\s+\d+\s+-\s+(.+)$/.exec(lines[i]);
      if (!found) continue;
      const name = found[1].trim();
      if (names.indexOf(name) < 0) names.push(name.slice(0, 160));
      if (!detail) {
        const body = [];
        for (let j = i + 1; j < Math.min(lines.length, i + 30); j += 1) {
          const errorLine = /^\s{2,}error:\s*(.*)$/.exec(lines[j]);
          if (errorLine) {
            /* Node scrive il messaggio o su questa riga o, quando è lungo, in un
               blocco YAML introdotto da `|-`: senza leggere il blocco, il
               riepilogo della build diceva soltanto «|-» e non quale asserzione
               fosse caduta (F-045). */
            const value = errorLine[1].trim();
            if (value && !/^\|[-+]?$/.test(value)) { body.push(value); break; }
            continue;
          }
          const message = /^\s{4,}(\S.*)$/.exec(lines[j]);
          if (!message) continue;
          if (/^\w+_ms:/.test(message[1]) || /^(type|code|name|location|failureType|stack):/.test(message[1])) continue;
          if (/^(-{3}|\.\.\.|\.\.\.|---)$/.test(message[1])) { if (body.length) break; continue; }
          if (/^at\s/.test(message[1])) break;
          body.push(message[1].trim());
          if (body.length >= 3) break;
        }
        if (body.length) detail = body.join(' · ').slice(0, 300);
      }
    }
    const workerStep = /FUEL AI TEST STEP: ([^\r\n]+)/.exec(output);
    const step = readStep() || (workerStep ? workerStep[1].trim().slice(0, 300) : '');
    let isolated = '';
    /* Se il worker ha già registrato il primo passo, la riprova duplicata non
       aggiunge informazione: si riserva al caso senza diagnosi nel run completo. */
    if (!step && shouldRerunAI(names, output, step)) {
      const rerun = spawnSync(process.execPath, ['--test', '--test-reporter=spec', 'test/ai-roles.test.js'], {
        cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 64 * 1024 * 1024
      });
      const rerunOutput = (rerun.stdout || '') + (rerun.stderr || '');
      const details = rerunOutput.split('\n').filter(function (row) {
        return /(?:✖|error:|AssertionError|FUEL AI TEST STEP|timed out|ERR_TEST_FAILURE)/i.test(row);
      }).slice(0, 6).join(' · ').slice(0, 700);
      isolated = rerun.error ? ' — riprova isolata: ' + rerun.error.message :
        (rerun.status === 0 ? ' — riprova isolata: passata' :
          ' — riprova isolata: ' + (details || 'fallita senza dettaglio'));
    }
    report.reason = 'prove cadute: ' + report.failures + ' su ' + report.tests +
      (names.length ? ' — ' + names.slice(0, 4).join(' · ') : '') +
      (detail ? ' — ' + detail : '') +
      (step ? ' — passo: ' + step : '') + isolated;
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
       riporta solo «exit code 1». Le ultime righe contengono il riepilogo con i
       nomi delle prove fallite. */
    const lines = String(result.output || '').split('\n');
    process.stderr.write(lines.slice(-200).join('\n') + '\n');
    process.stderr.write('error: ' + result.report.reason + '\n');
    process.exit(1);
  }
  process.stdout.write('Copertura righe ' + result.report.percent + '% (soglia ' + result.report.threshold +
    '%), prove ' + result.report.passed + '/' + result.report.tests + '.\n');
}

module.exports = { parse: parse, run: run, shouldRerunAI: shouldRerunAI, DEFAULT_THRESHOLD: DEFAULT_THRESHOLD };
