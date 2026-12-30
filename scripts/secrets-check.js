'use strict';

/* Scansione dei segreti prima che il progetto parta.
   Lo stesso controllo vive in `.github/workflows/ci.yml`, ma quel workflow non
   parte da solo (la fatturazione dell'account rifiutava i job): il percorso che
   pubblica davvero è lo stage `prova` del Dockerfile, e lì questa scansione
   mancava. Un `sk-…` o una chiave privata committata per sbaglio arrivava in
   produzione senza che niente la fermasse.
   Logica pura sulla lettura dei file: nessuna rete, nessuna scrittura. */

const fs = require('node:fs');
const path = require('node:path');

/* Cartelle che non sono sorgente: archivio locale, dipendenze, risultati. */
const SKIP_DIRS = new Set([
  '.git', 'node_modules', 'data', 'artifacts', 'coverage', 'test-results',
  'playwright-report', '.next', 'dist', 'build'
]);

/* File che si saltano: `.env` vero (locale, non versionato), e questo stesso
   file, che per definizione contiene le forme che cerca. `.env.example` si
   scansiona: contiene solo nomi, quindi non trova niente — se trovasse qualcosa
   sarebbe un valore lasciato lì per sbaglio. */
const SKIP_FILES = new Set(['.env', 'secrets-check.js']);

const TEXT = /\.(?:js|cjs|mjs|json|ya?ml|md|txt|sql|toml|sh|html|css|xml|plist|swift|example)$/i;

/* I nomi che non devono mai avere un valore letterale nel repository. */
const NAMES = [
  'SUPABASE_SERVICE_KEY', 'STRAVA_CLIENT_SECRET', 'RESEND_API_KEY', 'SENDGRID_API_KEY',
  'MAILGUN_API_KEY', 'BREVO_API_KEY', 'FC_SECRET_KEY', 'CRON_SECRET', 'COACH_PASSWORD',
  'ADMIN_PASSWORD', 'BACKUP_TOKEN', 'TELEGRAM_BOT_TOKEN', 'WHATSAPP_TOKEN', 'WHATSAPP_APP_SECRET',
  'GARMIN_CONSUMER_SECRET', 'POLAR_CLIENT_SECRET', 'COROS_CLIENT_SECRET',
  'SUUNTO_CLIENT_SECRET', 'SUUNTO_SUBSCRIPTION_KEY',
  'FATSECRET_CONSUMER_SECRET', 'EDAMAM_APP_KEY', 'NUTRITIONIX_APP_KEY'
];

const PATTERNS = [
  { id: 'chiave-nuda', re: /sk-[A-Za-z0-9]{20,}/ },
  /* Un JWT vero ha due punti fra tre segmenti base64url. Il solo marcatore
     `eyJhbGciOi` non basta: compare anche nei file che *descrivono* la forma
     (questo e il workflow della CI), e segnalarli sarebbe un falso allarme. */
  { id: 'token-jwt', re: /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\./ },
  { id: 'chiave-privata', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    id: 'assegnazione',
    /* Una costante che **legge** `process.env.X` non è un segreto: qui si cerca
       un valore fra virgolette lungo almeno dodici caratteri. */
    re: new RegExp('(?:' + NAMES.join('|') + ')\\s*[:=]\\s*[\'"][A-Za-z0-9_./+=:-]{12,}[\'"]')
  }
];

function walk(root, dir, out) {
  let entries;
  try { entries = fs.readdirSync(path.join(root, dir), { withFileTypes: true }); } catch (e) { return out; }
  entries.forEach(function (entry) {
    const rel = dir ? dir + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(root, rel, out);
      return;
    }
    if (SKIP_FILES.has(entry.name)) return;
    if (!TEXT.test(entry.name)) return;
    out.push(rel);
  });
  return out;
}

/* Un segreto trovato si descrive con file, riga e forma — **mai** con il valore:
   stamparlo nel log della build lo pubblicherebbe. */
function scan(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const files = opts.files || walk(root, '', []);
  const findings = [];
  files.forEach(function (rel) {
    let text;
    try { text = fs.readFileSync(path.join(root, rel), 'utf8'); } catch (e) { return; }
    text.split('\n').forEach(function (line, index) {
      for (let i = 0; i < PATTERNS.length; i += 1) {
        if (!PATTERNS[i].re.test(line)) continue;
        findings.push({ file: rel, line: index + 1, id: PATTERNS[i].id });
        break;
      }
    });
  });
  return { ok: findings.length === 0, scanned: files.length, findings: findings };
}

if (require.main === module) {
  const result = scan();
  if (!result.ok) {
    result.findings.slice(0, 20).forEach(function (row) {
      /* `error:` in testa: il log della build filtra le righe che lo contengono,
         e senza questa parola il guasto restava muto. */
      process.stderr.write('error: ' + row.file + ':' + row.line + ' — possibile segreto (' + row.id + ')\n');
    });
    process.stderr.write('error: segreto trovato: rimuoverlo, ruotare la chiave e ripulire la storia.\n');
    process.exit(1);
  }
  process.stdout.write('Nessun segreto in ' + result.scanned + ' file.\n');
}

module.exports = { scan: scan, PATTERNS: PATTERNS, NAMES: NAMES };
