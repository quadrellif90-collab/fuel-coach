'use strict';
/* Pacchetto per la vendita: prima di consegnare Fuel Coach a un cliente questo
   controllo dice se il pacchetto è completo e coerente, e scrive l'elenco di ciò
   che il cliente riceve (PACCHETTO.txt). Legge e confronta, non modifica niente
   del programma.
   - completo: ogni file che l'immagine copia esiste davvero;
   - coerente: versione allineata fra `package.json`, `index.html`, `sw.js`,
     `server.js` e `README`, e schema dell'archivio uguale a quello del codice;
   - senza segreti: nessuna chiave, token o password scritta nei file che escono;
   - con le guide: i documenti operativi che il cliente legge ci sono.
   Uso:  node scripts/package.js           controlla e scrive PACCHETTO.txt
         node scripts/package.js --check   controlla soltanto (esce 1 se manca) */

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const OUT = path.join(root, 'PACCHETTO.txt');

function read(rel, dir) {
  try { return fs.readFileSync(path.join(dir || root, rel), 'utf8'); } catch (e) { return ''; }
}
function exists(rel, dir) { return fs.existsSync(path.join(dir || root, rel)); }

/* I file che l'immagine copia sono il pacchetto: si leggono dal Dockerfile
   invece di ripeterli qui in un secondo elenco che può restare indietro. */
function shippedFiles() {
  const text = read('Dockerfile');
  const out = [];
  text.split('\n').forEach(function (line) {
    const command = line.trim();
    /* Una copia da un altro stage (`--from=`) non è un file del pacchetto. */
    if (!/^COPY\s/.test(command) || /\s--from=/.test(command)) return;
    const parts = command.split(/\s+/).slice(1);
    const target = parts.pop() || '';
    if (!target) return;
    if (/^\.\/[\w.-]+$/.test(target)) {
      const dir = target.replace(/^\.\//, '');
      if (out.indexOf(dir) < 0) out.push(dir);
    }
    parts.forEach(function (name) { if (name && out.indexOf(name) < 0) out.push(name); });
  });
  return out;
}

function docs() {
  const list = ['README.md', 'CHANGELOG.md', 'ROADMAP.md', 'WORKLOG.md', 'SECURITY.md', 'PRIVACY.md', 'LICENSE'];
  try {
    fs.readdirSync(path.join(root, 'Docs')).filter(function (name) { return /\.md$/.test(name); })
      .forEach(function (name) { list.push('Docs/' + name); });
  } catch (e) { /* cartella assente: la trova il controllo delle guide */ }
  return list;
}

const SECRET_NAMES = ['FC_SECRET_KEY', 'BACKUP_TOKEN', 'CRON_SECRET', 'ADMIN_PASSWORD', 'COACH_PASSWORD',
  'SUPABASE_SERVICE_KEY', 'AI_API_KEY', 'RESEND_API_KEY', 'TELEGRAM_BOT_TOKEN', 'WHATSAPP_TOKEN',
  'WHATSAPP_APP_SECRET'];

/* Un nome seguito da un valore vero: 16 caratteri o più senza spazi. `.env.example`
   con i valori vuoti passa; `test/` e la storia (WORKLOG, CHANGELOG) non si
   scansionano, perché contengono esempi di prova e valori vecchi. */
function secretFound(text) {
  const names = SECRET_NAMES.join('|');
  const pattern = new RegExp('(?:' + names + ')\\s*=\\s*[\'"]?[A-Za-z0-9+/_=-]{16,}');
  if (pattern.test(text)) return true;
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)) return true;
  return /\bre_[A-Za-z0-9]{20,}/.test(text);
}

function version() {
  let data = {};
  try { data = JSON.parse(read('package.json')) || {}; } catch (e) { data = {}; }
  return String(data.version || '');
}

function check(options) {
  const opts = options || {};
  const dir = opts.root || root;
  const wanted = Array.isArray(opts.files) ? opts.files : shippedFiles();
  const checks = [];
  const add = function (id, ok, detail) { checks.push({ id: id, ok: !!ok, detail: String(detail || '') }); };

  const missing = wanted.filter(function (name) { return !exists(name, dir); });
  add('file', missing.length === 0, missing.length ? 'mancano: ' + missing.join(', ') : wanted.length + ' file nell’immagine');

  /* `version()` è la funzione che legge `package.json`: la copia locale non può
     chiamarsi allo stesso modo, o si legge prima di esistere (era il difetto per
     cui il controllo si rompeva appena mancava un file). */
  const appVersion = version();
  const html = read('index.html', dir);
  const sw = read('sw.js', dir);
  const server = read('server.js', dir);
  const readme = read('README.md', dir);
  const versions = {
    package: appVersion,
    index: (/\?v=([0-9][^"']*)/.exec(html) || [null, ''])[1],
    sw: (/CACHE_NAME = 'fuel-coach-v([0-9][^']*)'/.exec(sw) || [null, ''])[1],
    server: (/APP_VERSION = '([0-9][^']*)'/.exec(server) || [null, ''])[1],
    readme: (/Versione corrente: \*\*([0-9][^*]+)\*\*/.exec(readme) || [null, ''])[1]
  };
  const stale = Object.keys(versions).filter(function (key) { return versions[key] !== appVersion; });
  add('versione', appVersion && stale.length === 0,
    stale.length ? stale.map(function (key) { return key + ' ' + versions[key]; }).join(', ') + ' ≠ ' + appVersion : appVersion);

  let schema = 0;
  try { schema = Number(require('../migrations.js').CURRENT_SCHEMA_VERSION) || 0; } catch (e) { schema = 0; }
  const readmeSchema = Number((/schema v(\d+)/.exec(readme) || [null, 0])[1]) || 0;
  add('schema', schema > 0 && readmeSchema === schema, 'README v' + readmeSchema + ' / codice v' + schema);
  add('archivio', /fuel_state/.test(read('supabase/schema.sql')), 'supabase/schema.sql');

  const missingDocs = docs().filter(function (name) { return !exists(name, dir); });
  add('guide', missingDocs.length === 0, missingDocs.length ? 'mancano: ' + missingDocs.join(', ') : docs().length + ' documenti');

  /* Solo ciò che esce: i file dell'immagine e le guide. La storia no. */
  const scan = wanted.filter(function (name) { return /\.(?:js|json|ya?ml|txt|md|sql|toml)$/.test(name); })
    .concat(docs());
  const leaks = [];
  scan.forEach(function (name) {
    if (leaks.length) return;
    if (secretFound(read(name, dir))) leaks.push(name);
  });
  add('segreti', leaks.length === 0, leaks.length ? 'chiave in chiaro in ' + leaks.join(', ') : scan.length + ' file senza chiavi');

  let tests = [];
  try {
    tests = fs.readdirSync(path.join(dir, 'test')).filter(function (name) { return /\.test\.js$/.test(name); });
  } catch (e) { tests = []; }
  add('test', tests.length >= 40 && exists('test/security-http.test.js', dir), tests.length + ' file di prova');

  return {
    ok: checks.every(function (row) { return row.ok; }),
    version: appVersion,
    schema: schema,
    files: wanted.length,
    docs: docs().length,
    tests: tests.length,
    checks: checks
  };
}

function manifest(result) {
  return [
    '# Pacchetto Fuel Coach — ciò che il cliente riceve',
    '# Versione ' + result.version + ' · schema archivio v' + result.schema,
    '# File nell’immagine: ' + result.files + ' · documenti: ' + result.docs + ' · prove: ' + result.tests,
    '# Controlli: ' + result.checks.filter(function (row) { return row.ok; }).length + '/' + result.checks.length +
      (result.ok ? ' — completo' : ' — INCOMPLETO, non consegnare'),
    '',
    result.checks.map(function (row) { return (row.ok ? '[ok]  ' : '[NO]  ') + row.id + ': ' + row.detail; }).join('\n'),
    '',
    '# Passo per il cliente: Docs/CONSEGNA.md',
    ''
  ].join('\n');
}

if (require.main === module) {
  const result = check();
  const text = manifest(result);
  if (process.argv.indexOf('--check') >= 0) {
    process.stdout.write(text);
    process.exit(result.ok ? 0 : 1);
  }
  fs.writeFileSync(OUT, text);
  process.stdout.write(text);
  process.exit(result.ok ? 0 : 1);
}

module.exports = { check: check, manifest: manifest, shippedFiles: shippedFiles, docs: docs, secretFound: secretFound };
