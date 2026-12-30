#!/usr/bin/env node
'use strict';

/* Backup indipendente cifrato: crea, verifica, ruota e ripristina un artefatto
   con archivio, file degli allegati e configurazione di ripristino.
   Uso:
     pack --bundle <file> --out <file> --key-id <id> --passphrase-env <NOME>
          (oppure --state <file> [--data-dir <cartella>])
     verify --in <file> [--keys-file <file> | --passphrase-env <NOME> --key-id <id>]
     restore --in <file> --target <cartella QA> [--forbidden <cartella produzione>] [--allow-existing]
     rotate --in <file> --out <file> --keys-file <file> --new-key-id <id> --new-passphrase-env <NOME>
   Le chiavi non compaiono negli argomenti: arrivano da variabili d'ambiente o da
   un file di portachiavi JSON ({"chiave":"passphrase"}), tenuto fuori dal repo. */

const fs = require('node:fs');
const path = require('node:path');
const backupKit = require('../backup-kit.js');
const pkg = require('../package.json');

const BOOLEAN_FLAGS = new Set(['allow-existing', 'help']);
const DEFAULT_KEY_ID = 'v1';

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.indexOf('--') !== 0) { out._.push(arg); continue; }
    const name = arg.slice(2);
    if (BOOLEAN_FLAGS.has(name)) { out[name] = true; continue; }
    const next = argv[i + 1];
    if (next !== undefined && next.indexOf('--') !== 0) { out[name] = next; i += 1; }
    else out[name] = true;
  }
  return out;
}
function fail(code, error) {
  process.stderr.write(JSON.stringify({ ok: false, code: code || 'error', error: error || 'operazione non riuscita' }) + '\n');
  process.exitCode = 1;
}
function print(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}
function envValue(env, name) {
  const key = String(name || '').trim();
  if (!key) return '';
  return String(env[key] == null ? '' : env[key]);
}
function readKeysFile(file) {
  if (!file) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    const map = parsed && typeof parsed === 'object' && parsed.keys && typeof parsed.keys === 'object' ? parsed.keys : parsed;
    if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
    const out = {};
    Object.keys(map).forEach(function (key) {
      if (typeof map[key] === 'string' && map[key].length >= 8) out[key] = map[key];
    });
    return out;
  } catch (e) {
    return null;
  }
}
/* Opzioni per aprire un artefatto con il portachiavi o con la passphrase
   dell'ambiente: solo le chiavi presenti aprono, le altre restano fuori. */
function keyOptions(args, env) {
  const keysFile = args['keys-file'] || env.BACKUP_KEYS_FILE || '';
  const keys = readKeysFile(keysFile);
  if (keys) {
    if (!Object.keys(keys).length) return { error: 'portachiavi vuoto o non valido', code: 'key-missing' };
    return { keys: keys, keyId: args['key-id'] || '' };
  }
  const envName = args['passphrase-env'] || 'SUPABASE_BACKUP_PASSPHRASE';
  let passphrase = envValue(env, envName);
  if (!passphrase && envName === 'SUPABASE_BACKUP_PASSPHRASE') passphrase = envValue(env, 'BACKUP_PASSPHRASE');
  if (!passphrase) {
    return {
      error: 'manca la passphrase: imposta ' + envName + ' oppure usa --keys-file',
      code: 'key-missing'
    };
  }
  const keyId = args['key-id'] || env.BACKUP_KEY_ID || '';
  return { passphrase: passphrase, keyId: keyId };
}
function readTextFile(file, label) {
  try {
    return { ok: true, text: fs.readFileSync(file, 'utf8') };
  } catch (e) {
    return { ok: false, code: 'backup-missing', error: label + ' non trovato: ' + path.basename(String(file || '')) };
  }
}
function validBundle(value) {
  return value && typeof value === 'object' && value.state && Array.isArray(value.state.athletes) &&
    Array.isArray(value.state.foods) && Array.isArray(value.state.schemes) && Array.isArray(value.files);
}

async function commandPack(args, env) {
  const outFile = String(args.out || '').trim();
  if (!outFile) return fail('arg-missing', 'serve --out <file>');
  let state = null;
  let files = null;
  if (args.bundle) {
    const read = readTextFile(args.bundle, 'bundle');
    if (!read.ok) return fail(read.code, read.error);
    let bundle;
    try { bundle = JSON.parse(read.text); } catch (e) { return fail('bundle-invalid', 'bundle non è un JSON valido'); }
    if (!validBundle(bundle)) return fail('bundle-invalid', 'bundle senza archivio o elenco file');
    state = bundle.state;
    files = bundle.files.map(function (row) {
      return { ref: row && row.ref, mime: row && row.mime, data: Buffer.from(String((row && row.data) || ''), 'base64') };
    });
  } else if (args.state) {
    const read = readTextFile(args.state, 'archivio');
    if (!read.ok) return fail(read.code, read.error);
    try { state = JSON.parse(read.text); } catch (e) { return fail('database-invalid', 'archivio non è un JSON valido'); }
    const collected = await backupKit.collectBackupFiles({ state: state }, {
      env: env,
      dataDir: args['data-dir'] || env.DATA_DIR || '',
      fetchImpl: typeof fetch === 'function' ? fetch : null
    });
    if (!collected.ok) return fail(collected.code, collected.error);
    files = collected.files;
  } else {
    return fail('arg-missing', 'serve --bundle <file> oppure --state <file>');
  }
  const keys = keyOptions(args, env);
  if (keys.error) return fail(keys.code, keys.error);
  const keyId = args['key-id'] || env.BACKUP_KEY_ID || DEFAULT_KEY_ID;
  const passphrase = keys.passphrase || (keys.keys ? keys.keys[keyId] : '');
  if (!passphrase) return fail('key-unknown', 'chiave non autorizzata per la creazione: ' + keyId);
  const created = backupKit.createArtifact({
    state: state,
    files: files,
    appVersion: args['app-version'] || pkg.version,
    createdAt: args['created-at'] || undefined
  }, { keyId: keyId, passphrase: passphrase });
  if (!created.ok) return fail(created.code, created.error);
  const verify = backupKit.verifyArtifact(created.buffer, { passphrase: passphrase, keyId: keyId });
  if (!verify.ok) return fail(verify.code, verify.error);
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, created.buffer, { mode: 0o600 });
  print({ ok: true, out: outFile, summary: created.summary, checks: verify.checks });
}

function commandVerify(args, env) {
  const inFile = String(args.in || '').trim();
  if (!inFile) return fail('arg-missing', 'serve --in <file>');
  const read = readTextFile(inFile, 'artefatto');
  if (!read.ok) return fail(read.code, read.error);
  const keys = keyOptions(args, env);
  if (keys.error) return fail(keys.code, keys.error);
  const verified = backupKit.verifyArtifact(read.text, keys);
  if (!verified.ok) return fail(verified.code, verified.error);
  print({ ok: true, checks: verified.checks, summary: verified.summary });
}

async function commandRestore(args, env) {
  const inFile = String(args.in || '').trim();
  const targetDir = String(args.target || '').trim();
  if (!inFile || !targetDir) return fail('arg-missing', 'servono --in <file> e --target <cartella>');
  const read = readTextFile(inFile, 'artefatto');
  if (!read.ok) return fail(read.code, read.error);
  const keys = keyOptions(args, env);
  if (keys.error) return fail(keys.code, keys.error);
  const options = Object.assign({}, keys, {
    targetDir: targetDir,
    forbiddenDir: args.forbidden || '',
    allowExisting: args['allow-existing'] === true,
    storageMode: args['storage-mode'] || 'file'
  });
  const restored = await backupKit.restoreArtifact(read.text, options);
  if (!restored.ok) return fail(restored.code, restored.error);
  print({
    ok: true,
    targetDir: restored.targetDir,
    filesWritten: restored.filesWritten,
    filesBytes: restored.filesBytes,
    preRestore: restored.preRestore,
    report: restored.report
  });
}

function commandRotate(args, env) {
  const inFile = String(args.in || '').trim();
  const outFile = String(args.out || '').trim();
  if (!inFile || !outFile) return fail('arg-missing', 'servono --in <file> e --out <file>');
  const read = readTextFile(inFile, 'artefatto');
  if (!read.ok) return fail(read.code, read.error);
  const keys = keyOptions(args, env);
  if (keys.error) return fail(keys.code, keys.error);
  const newKeyId = String(args['new-key-id'] || '').trim();
  if (!newKeyId) return fail('arg-missing', 'serve --new-key-id');
  const newEnv = args['new-passphrase-env'] || '';
  const newPassphrase = envValue(env, newEnv);
  if (!newPassphrase) return fail('key-missing', 'manca la nuova passphrase: imposta ' + (newEnv || '--new-passphrase-env') + ' oppure usa il portachiavi per la nuova chiave');
  const rotated = backupKit.rotateArtifact(read.text, Object.assign({}, keys, {
    newKeyId: newKeyId,
    newPassphrase: newPassphrase
  }));
  if (!rotated.ok) return fail(rotated.code, rotated.error);
  const verify = backupKit.verifyArtifact(rotated.buffer, { passphrase: newPassphrase, keyId: newKeyId });
  if (!verify.ok) return fail(verify.code, verify.error);
  fs.writeFileSync(outFile, rotated.buffer, { mode: 0o600 });
  print({ ok: true, out: outFile, summary: rotated.summary, checks: verify.checks });
}

function usage() {
  process.stdout.write([
    'Uso: node scripts/independent-backup.js <comando> [opzioni]',
    '  pack    --bundle <file> --out <file> --key-id <id> --passphrase-env <NOME>',
    '          oppure --state <file> [--data-dir <cartella>] --out <file> ...',
    '  verify  --in <file> [--keys-file <file> | --key-id <id> --passphrase-env <NOME>]',
    '  restore --in <file> --target <cartella QA> [--forbidden <cartella produzione>] [--allow-existing]',
    '  rotate  --in <file> --out <file> --keys-file <file> --new-key-id <id> --new-passphrase-env <NOME>',
    ''
  ].join('\n'));
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || '';
  if (args.help || !command) { usage(); return; }
  const env = process.env;
  if (command === 'pack') return commandPack(args, env);
  if (command === 'verify') return commandVerify(args, env);
  if (command === 'restore') return commandRestore(args, env);
  if (command === 'rotate') return commandRotate(args, env);
  fail('arg-invalid', 'comando sconosciuto: ' + command);
}

main().catch(function (error) {
  fail('error', (error && error.message) || 'operazione non riuscita');
});
