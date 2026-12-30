'use strict';

/* Fuel Coach — backup indipendenti cifrati con ripristino verificato.
   Un artefatto unico contiene tre sezioni separate e cifrate ognuna con la
   propria chiave derivata: l'archivio (database), i file degli allegati
   (Storage o disco) e la configurazione di ripristino. La cifratura AES-256-GCM
   con chiave derivata da passphrase (scrypt) e HKDF è indipendente dal progetto
   Supabase primario e da FC_SECRET_KEY: senza la chiave autorizzata l'artefatto
   non si apre e ogni manomissione si rileva dal tag e dalle impronte SHA-256.
   Le funzioni sono pure salvo `collectBackupFiles` e `restoreArtifact`, che
   leggono o scrivono solo i percorsi indicati. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { CURRENT_SCHEMA_VERSION, migrateState } = require('./migrations.js');

const FORMAT = 'fuel-backup';
const VERSION = 1;
const RETENTION_DAYS = 30;
const MAX_AGE_HOURS = 36;
const RPO_HOURS = 24;
const RTO_MINUTES = 60;
const SECTIONS = ['database', 'files', 'config'];
const KDF = { name: 'scrypt', N: 16384, r: 8, p: 1, keyLen: 32 };

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function nowIso(value) {
  if (value == null || value === '') return new Date().toISOString();
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
}
function toMs(value) {
  if (value == null || value === '') return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const ms = Date.parse(String(value));
  return Number.isFinite(ms) ? ms : 0;
}
function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}
function safeRef(ref) {
  const text = String(ref == null ? '' : ref).replace(/\\/g, '/');
  if (!text || text.length > 240 || text.indexOf('\0') >= 0) return '';
  if (text.charAt(0) === '/') return '';
  const parts = text.split('/');
  if (parts.some(function (part) { return !part || part === '.' || part === '..'; })) return '';
  return /^[A-Za-z0-9._/-]+$/.test(text) ? text : '';
}
function fileInside(baseDir, target) {
  const base = path.resolve(baseDir);
  const full = path.resolve(target);
  return full === base || full.indexOf(base + path.sep) === 0;
}
function normalizeFiles(input) {
  const list = Array.isArray(input) ? input : [];
  const out = [];
  const seen = {};
  for (let i = 0; i < list.length; i += 1) {
    const row = list[i];
    if (!isObject(row)) return { error: 'file del backup non valido' };
    const ref = safeRef(row.ref);
    if (!ref) return { error: 'percorso del file non valido: ' + String(row.ref == null ? '' : row.ref).slice(0, 80) };
    if (seen[ref]) return { error: 'file ripetuto nel backup: ' + ref };
    seen[ref] = true;
    let data = null;
    if (Buffer.isBuffer(row.data)) data = row.data;
    else if (row.data instanceof Uint8Array) data = Buffer.from(row.data);
    else if (typeof row.data === 'string') data = Buffer.from(row.data, 'base64');
    if (!data) return { error: 'contenuto mancante per il file ' + ref };
    out.push({
      ref: ref,
      mime: String(row.mime || 'application/octet-stream').slice(0, 100),
      sha256: sha256(data),
      bytes: data.length,
      data: data
    });
  }
  out.sort(function (a, b) { return a.ref.localeCompare(b.ref); });
  return { files: out };
}
function keyIdClean(value) {
  const text = String(value == null ? '' : value).trim();
  return /^[A-Za-z0-9._-]{1,64}$/.test(text) ? text : '';
}
function kdfParams(raw) {
  const source = isObject(raw) ? raw : {};
  const N = Number(source.N);
  const r = Number(source.r);
  const p = Number(source.p);
  const keyLen = Number(source.keyLen);
  if (source.name !== 'scrypt' || N !== KDF.N || r !== KDF.r || p !== KDF.p || keyLen !== KDF.keyLen) return null;
  const salt = Buffer.from(String(source.salt || ''), 'base64');
  if (salt.length < 16) return null;
  return { name: 'scrypt', N: N, r: r, p: p, keyLen: keyLen, salt: salt };
}
function deriveMasterKey(passphrase, kdf) {
  return crypto.scryptSync(String(passphrase), kdf.salt, kdf.keyLen, {
    N: kdf.N, r: kdf.r, p: kdf.p, maxmem: 128 * 1024 * 1024
  });
}
function componentKey(master, kdf, name) {
  return Buffer.from(crypto.hkdfSync('sha256', master, kdf.salt, Buffer.from(FORMAT + ':' + VERSION + ':' + name, 'utf8'), 32));
}
function aadFor(header, name) {
  return Buffer.from([
    FORMAT, String(VERSION), String(header.keyId), String(header.createdAt),
    String(header.kdf.salt), String(header.cipher || 'aes-256-gcm'), String(name)
  ].join('|'), 'utf8');
}
function sealComponent(master, header, name, plainBuffer) {
  const key = componentKey(master, header.kdf, name);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(aadFor(header, name));
  const data = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: data.toString('base64') };
}
function openComponent(master, header, name, component) {
  const key = componentKey(master, header.kdf, name);
  const iv = Buffer.from(String(component.iv || ''), 'base64');
  const tag = Buffer.from(String(component.tag || ''), 'base64');
  const data = Buffer.from(String(component.data || ''), 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(aadFor(header, name));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}
function stateCounts(state) {
  const athletes = Array.isArray(state && state.athletes) ? state.athletes.length : 0;
  const foods = Array.isArray(state && state.foods) ? state.foods.length : 0;
  const schemes = Array.isArray(state && state.schemes) ? state.schemes.length : 0;
  return { athletes: athletes, foods: foods, schemes: schemes };
}
function buildRestoreConfig(input) {
  const state = input.state;
  const files = input.files;
  const counts = stateCounts(state);
  return {
    format: FORMAT,
    version: VERSION,
    createdAt: input.createdAt,
    keyId: input.keyId,
    appVersion: String(input.appVersion || ''),
    schemaVersion: Number(state && state.schemaVersion) || 1,
    sections: SECTIONS.slice(),
    counts: Object.assign({}, counts, { files: files.length, filesBytes: files.reduce(function (sum, file) { return sum + file.bytes; }, 0) }),
    database: { sha256: input.databaseSha256, bytes: input.databaseBytes },
    files: {
      count: files.length,
      bytes: files.reduce(function (sum, file) { return sum + file.bytes; }, 0),
      manifest: files.map(function (file) {
        return { ref: file.ref, mime: file.mime, sha256: file.sha256, bytes: file.bytes };
      })
    },
    restore: {
      procedure: 'node scripts/independent-backup.js restore --in <artefatto> --target <cartella QA nuova> --keys-file <chiavi>',
      isolation: 'Cartella QA dedicata, diversa dalla produzione; il ripristino rifiuta la cartella della produzione (--forbidden) e una cartella già occupata senza --allow-existing.',
      storageMode: 'file',
      requiredEnvironment: [
        'FC_SECRET_KEY: la stessa dell’archivio per aprire i campi sigillati',
        'ADMIN_PASSWORD oppure COACH_PASSWORD: solo per l’istanza QA'
      ],
      qaHints: [
        'SUPABASE_URL e SUPABASE_SERVICE_KEY vuoti in QA: gli allegati si leggono da DATA_DIR/attachments',
        'FC_DISABLE_JOBS=1 in QA: nessun invio di notifiche o lavoro periodico verso l’esterno',
        'PORT diverso dalla produzione e DATA_DIR nella cartella QA'
      ],
      rollback: 'Se la cartella contiene già un archivio si salva pre-restore/pre-restore-<data>.fuelbackup prima di sostituirlo; si ripristina con --allow-existing.'
    }
  };
}

/* Crea l'artefatto cifrato. Restituisce `{ ok, buffer, summary }` oppure un
   errore con codice. `input`: `{ state, files, appVersion, source, createdAt }`. */
function createArtifact(input, options) {
  const raw = isObject(input) ? input : {};
  const opts = isObject(options) ? options : {};
  const state = raw.state;
  if (!isObject(state) || !Array.isArray(state.athletes) || !Array.isArray(state.foods) || !Array.isArray(state.schemes)) {
    return { ok: false, code: 'database-invalid', error: 'archivio non valido: servono atleti, alimenti e schemi' };
  }
  const keyId = keyIdClean(opts.keyId);
  if (!keyId) return { ok: false, code: 'key-missing', error: 'keyId mancante o non valido' };
  const passphrase = String(opts.passphrase == null ? '' : opts.passphrase);
  if (passphrase.length < 8) return { ok: false, code: 'key-missing', error: 'la passphrase del backup deve avere almeno 8 caratteri' };
  const createdAt = nowIso(raw.createdAt != null ? raw.createdAt : opts.createdAt);
  if (!createdAt) return { ok: false, code: 'date-invalid', error: 'data di creazione non valida' };
  const normalized = normalizeFiles(raw.files);
  if (normalized.error) return { ok: false, code: 'files-invalid', error: normalized.error };
  const files = normalized.files;
  const databaseBuffer = Buffer.from(JSON.stringify(state), 'utf8');
  const filesBuffer = Buffer.from(JSON.stringify(files.map(function (file) {
    return { ref: file.ref, mime: file.mime, sha256: file.sha256, bytes: file.bytes, data: file.data.toString('base64') };
  })), 'utf8');
  const config = buildRestoreConfig({
    state: state,
    files: files,
    createdAt: createdAt,
    keyId: keyId,
    appVersion: raw.appVersion || opts.appVersion || '',
    databaseSha256: sha256(databaseBuffer),
    databaseBytes: databaseBuffer.length
  });
  if (isObject(raw.config)) {
    Object.keys(raw.config).forEach(function (key) {
      if (config.restore && key === 'restore' && isObject(raw.config.restore)) {
        config.restore = Object.assign({}, config.restore, raw.config.restore);
      } else if (key !== 'database' && key !== 'files' && key !== 'counts' && key !== 'format' && key !== 'version') {
        config[key] = raw.config[key];
      }
    });
  }
  if (isObject(raw.source)) config.source = raw.source;
  const configBuffer = Buffer.from(JSON.stringify(config), 'utf8');
  const salt = crypto.randomBytes(16);
  const sealHeader = { format: FORMAT, version: VERSION, keyId: keyId, createdAt: createdAt, kdf: Object.assign({ salt: salt }, KDF), cipher: 'aes-256-gcm' };
  const master = deriveMasterKey(passphrase, { N: KDF.N, r: KDF.r, p: KDF.p, keyLen: KDF.keyLen, salt: salt });
  const envelope = {
    format: FORMAT,
    version: VERSION,
    keyId: keyId,
    createdAt: createdAt,
    kdf: Object.assign({ salt: salt.toString('base64') }, KDF),
    cipher: 'aes-256-gcm',
    components: {
      database: sealComponent(master, sealHeader, 'database', databaseBuffer),
      files: sealComponent(master, sealHeader, 'files', filesBuffer),
      config: sealComponent(master, sealHeader, 'config', configBuffer)
    }
  };
  const buffer = Buffer.from(JSON.stringify(envelope), 'utf8');
  return {
    ok: true,
    buffer: buffer,
    summary: {
      format: FORMAT,
      version: VERSION,
      keyId: keyId,
      createdAt: createdAt,
      schemaVersion: config.schemaVersion,
      counts: config.counts,
      bytes: buffer.length,
      artifactSha256: sha256(buffer)
    }
  };
}

function resolveSecret(envelope, options) {
  const opts = isObject(options) ? options : {};
  const wanted = keyIdClean(envelope && envelope.keyId);
  if (!wanted) return { code: 'format-invalid', error: 'keyId mancante nell’artefatto' };
  if (isObject(opts.keys)) {
    if (opts.keys[wanted] !== undefined && String(opts.keys[wanted]).length >= 8) return { secret: String(opts.keys[wanted]) };
    return { code: 'key-unknown', error: 'chiave non autorizzata per questo backup: ' + wanted };
  }
  if (opts.passphrase != null && String(opts.passphrase).length >= 8) {
    if (opts.keyId && keyIdClean(opts.keyId) !== wanted) {
      return { code: 'key-unknown', error: 'chiave non corrispondente all’artefatto: ' + wanted };
    }
    return { secret: String(opts.passphrase) };
  }
  return { code: 'key-missing', error: 'serve la passphrase o il portachiavi del backup' };
}

function parseEnvelope(input) {
  try {
    const value = typeof input === 'string' ? JSON.parse(input) : (Buffer.isBuffer(input) ? JSON.parse(input.toString('utf8')) : input);
    return isObject(value) ? value : null;
  } catch (e) {
    return null;
  }
}

/* Apre e verifica l'artefatto: formato, cifratura, impronte, archivio, file e
   coerenza fra gli allegati dell'archivio e i file inclusi. */
function openArtifact(input, options) {
  const checks = [];
  function resultFailure(code, error, extra) {
    return Object.assign({ ok: false, code: code, error: error, checks: checks }, extra || {});
  }
  const envelope = parseEnvelope(input);
  if (!envelope || envelope.format !== FORMAT || Number(envelope.version) !== VERSION) {
    checks.push({ id: 'format', ok: false, detail: 'formato o versione non riconosciuti' });
    return resultFailure('format-invalid', 'artefatto non leggibile o formato non riconosciuto');
  }
  const keyId = keyIdClean(envelope.keyId);
  const createdAt = nowIso(envelope.createdAt);
  const kdf = kdfParams(envelope.kdf);
  if (!keyId || !createdAt || !kdf || envelope.cipher !== 'aes-256-gcm' || !isObject(envelope.components)) {
    checks.push({ id: 'format', ok: false, detail: 'intestazione incompleta' });
    return resultFailure('format-invalid', 'intestazione dell’artefatto incompleta');
  }
  checks.push({ id: 'format', ok: true, detail: FORMAT + ' v' + VERSION });
  const header = { format: FORMAT, version: VERSION, keyId: keyId, createdAt: createdAt, kdf: kdf, cipher: envelope.cipher };
  const secret = resolveSecret(envelope, options);
  if (secret.error) {
    checks.push({ id: 'encryption', ok: false, detail: secret.error });
    return resultFailure(secret.code, secret.error);
  }
  let master;
  try {
    master = deriveMasterKey(secret.secret, kdf);
  } catch (e) {
    checks.push({ id: 'encryption', ok: false, detail: 'derivazione della chiave non riuscita' });
    return resultFailure('key-or-integrity', 'derivazione della chiave non riuscita');
  }
  const plain = {};
  for (let i = 0; i < SECTIONS.length; i += 1) {
    const name = SECTIONS[i];
    const component = envelope.components[name];
    if (!isObject(component)) {
      checks.push({ id: 'encryption', ok: false, detail: 'sezione mancante: ' + name });
      return resultFailure('corrupt', 'sezione mancante nell’artefatto: ' + name);
    }
    try {
      plain[name] = openComponent(master, header, name, component);
    } catch (e) {
      checks.push({ id: 'encryption', ok: false, detail: 'chiave sbagliata o artefatto manomesso (' + name + ')' });
      return resultFailure('key-or-integrity', 'chiave sbagliata o artefatto manomesso');
    }
  }
  checks.push({ id: 'encryption', ok: true, detail: 'AES-256-GCM, tre sezioni cifrate' });

  let database;
  try { database = JSON.parse(plain.database.toString('utf8')); } catch (e) { database = null; }
  const shaped = isObject(database) && Array.isArray(database.athletes) && Array.isArray(database.foods) && Array.isArray(database.schemes);
  if (!shaped) {
    checks.push({ id: 'database', ok: false, detail: 'archivio senza atleti, alimenti o schemi' });
    return resultFailure('database-invalid', 'archivio non valido nell’artefatto');
  }
  let migrationError = '';
  try { migrateState(JSON.parse(JSON.stringify(database))); } catch (e) { migrationError = String((e && e.message) || e); }
  if (migrationError) {
    checks.push({ id: 'database', ok: false, detail: migrationError });
    return resultFailure('database-invalid', 'archivio non ripristinabile: ' + migrationError);
  }
  const counts = stateCounts(database);
  checks.push({ id: 'database', ok: true, detail: counts.athletes + ' atleti, ' + counts.foods + ' alimenti, ' + counts.schemes + ' schemi' });

  let filesSection;
  try { filesSection = JSON.parse(plain.files.toString('utf8')); } catch (e) { filesSection = null; }
  if (!Array.isArray(filesSection)) {
    checks.push({ id: 'files', ok: false, detail: 'elenco file non leggibile' });
    return resultFailure('files-invalid', 'sezione dei file non valida');
  }
  const files = [];
  const fileProblems = [];
  const seen = {};
  filesSection.forEach(function (row) {
    if (!isObject(row)) { fileProblems.push('voce file non valida'); return; }
    const ref = safeRef(row.ref);
    if (!ref) { fileProblems.push('percorso file non valido'); return; }
    if (seen[ref]) { fileProblems.push('file ripetuto: ' + ref); return; }
    seen[ref] = true;
    const data = Buffer.from(String(row.data || ''), 'base64');
    const actualSha = sha256(data);
    if (String(row.sha256 || '') !== actualSha) fileProblems.push('impronta del file diversa: ' + ref);
    if (Number(row.bytes) !== data.length) fileProblems.push('dimensione del file diversa: ' + ref);
    files.push({ ref: ref, mime: String(row.mime || 'application/octet-stream'), sha256: actualSha, bytes: data.length, data: data });
  });
  if (fileProblems.length) {
    checks.push({ id: 'files', ok: false, detail: fileProblems.slice(0, 3).join('; ') });
    return resultFailure('files-invalid', 'file dell’artefatto non integri: ' + fileProblems[0]);
  }
  files.sort(function (a, b) { return a.ref.localeCompare(b.ref); });
  checks.push({ id: 'files', ok: true, detail: files.length + ' file, ' + files.reduce(function (sum, file) { return sum + file.bytes; }, 0) + ' byte' });

  let config;
  try { config = JSON.parse(plain.config.toString('utf8')); } catch (e) { config = null; }
  const configProblems = [];
  if (!isObject(config) || config.format !== FORMAT || Number(config.version) !== VERSION) configProblems.push('configurazione non riconosciuta');
  else {
    if (config.createdAt !== createdAt || config.keyId !== keyId) configProblems.push('configurazione non legata all’intestazione');
    if (!isObject(config.restore)) configProblems.push('configurazione di ripristino mancante');
    if (!isObject(config.database) || config.database.sha256 !== sha256(plain.database) || Number(config.database.bytes) !== plain.database.length) {
      configProblems.push('impronta dell’archivio diversa dalla configurazione');
    }
    if (!isObject(config.files) || !Array.isArray(config.files.manifest)) configProblems.push('manifest dei file mancante');
    else {
      if (config.files.manifest.length !== files.length) configProblems.push('numero di file diverso dal manifest');
      const manifestRefs = {};
      config.files.manifest.forEach(function (row) {
        if (!isObject(row)) { configProblems.push('voce manifest non valida'); return; }
        const ref = safeRef(row.ref);
        if (!ref || manifestRefs[ref]) { configProblems.push('manifest con percorso non valido o ripetuto'); return; }
        manifestRefs[ref] = row;
        const found = files.filter(function (file) { return file.ref === ref; })[0];
        if (!found || found.sha256 !== String(row.sha256 || '') || found.bytes !== Number(row.bytes)) {
          configProblems.push('manifest non coerente con il file: ' + ref);
        }
      });
      files.forEach(function (file) { if (!manifestRefs[file.ref]) configProblems.push('file assente dal manifest: ' + file.ref); });
    }
  }
  if (configProblems.length) {
    checks.push({ id: 'config', ok: false, detail: configProblems.slice(0, 3).join('; ') });
    return resultFailure('config-invalid', 'configurazione di ripristino non valida: ' + configProblems[0]);
  }
  checks.push({ id: 'config', ok: true, detail: 'configurazione di ripristino presente e legata all’artefatto' });

  /* Coerenza archivio ↔ file: ogni allegato con un riferimento deve avere il
     suo file con la stessa impronta e dimensione; nessun file estraneo. */
  const fileByRef = {};
  files.forEach(function (file) { fileByRef[file.ref] = file; });
  const consistencyProblems = [];
  const referenced = {};
  (Array.isArray(database.athletes) ? database.athletes : []).forEach(function (athlete) {
    const attachments = athlete && Array.isArray(athlete.attachments) ? athlete.attachments : [];
    attachments.forEach(function (meta) {
      if (!isObject(meta) || !meta.ref) return;
      const ref = safeRef(meta.ref);
      if (!ref) { consistencyProblems.push('riferimento allegato non sicuro'); return; }
      referenced[ref] = true;
      const file = fileByRef[ref];
      if (!file) { consistencyProblems.push('file dell’allegato mancante nell’artefatto'); return; }
      if (meta.sha256 && String(meta.sha256) !== file.sha256) consistencyProblems.push('impronta dell’allegato diversa dal file');
      if (meta.bytes != null && Number(meta.bytes) !== file.bytes) consistencyProblems.push('dimensione dell’allegato diversa dal file');
    });
  });
  files.forEach(function (file) { if (!referenced[file.ref]) consistencyProblems.push('file senza allegato nell’archivio: ' + file.ref); });
  if (consistencyProblems.length) {
    checks.push({ id: 'consistency', ok: false, detail: consistencyProblems.slice(0, 3).join('; ') });
    return resultFailure('consistency-mismatch', 'archivio e file non coerenti: ' + consistencyProblems[0]);
  }
  checks.push({ id: 'consistency', ok: true, detail: files.length + ' allegati coerenti con i file' });

  return {
    ok: true,
    header: { format: FORMAT, version: VERSION, keyId: keyId, createdAt: createdAt },
    database: database,
    files: files,
    config: config,
    checks: checks,
    secret: secret.secret,
    summary: {
      format: FORMAT,
      version: VERSION,
      keyId: keyId,
      createdAt: createdAt,
      appVersion: String(config.appVersion || ''),
      schemaVersion: Number(config.schemaVersion) || Number(database.schemaVersion) || 1,
      counts: { athletes: counts.athletes, foods: counts.foods, schemes: counts.schemes, files: files.length },
      filesBytes: files.reduce(function (sum, file) { return sum + file.bytes; }, 0)
    }
  };
}

function verifyArtifact(input, options) {
  const opened = openArtifact(input, options);
  if (!opened.ok) return { ok: false, code: opened.code, error: opened.error, checks: opened.checks || [] };
  return { ok: true, checks: opened.checks, summary: opened.summary };
}

/* Rotazione: ri-cifra lo stesso contenuto con una nuova chiave, conservando
   data e contenuto, così i vecchi artefatti restano leggibili con la vecchia. */
function rotateArtifact(input, options) {
  const opts = isObject(options) ? options : {};
  const opened = openArtifact(input, { keys: opts.keys, passphrase: opts.passphrase, keyId: opts.keyId });
  if (!opened.ok) return { ok: false, code: opened.code, error: opened.error };
  const newKeyId = keyIdClean(opts.newKeyId);
  const newPassphrase = String(opts.newPassphrase == null ? '' : opts.newPassphrase);
  if (!newKeyId) return { ok: false, code: 'key-missing', error: 'serve la nuova chiave (keyId)' };
  if (newPassphrase.length < 8) return { ok: false, code: 'key-missing', error: 'la nuova passphrase deve avere almeno 8 caratteri' };
  if (newKeyId === opened.header.keyId) return { ok: false, code: 'key-same', error: 'la nuova chiave deve avere un identificativo diverso' };
  const created = createArtifact({
    state: opened.database,
    files: opened.files,
    appVersion: opened.config.appVersion,
    source: opened.config.source,
    createdAt: opened.header.createdAt
  }, { keyId: newKeyId, passphrase: newPassphrase });
  if (!created.ok) return created;
  return { ok: true, buffer: created.buffer, summary: Object.assign({}, created.summary, { rotatedFrom: opened.header.keyId }) };
}

/* Raccolta dei file degli allegati: da disco (DATA_DIR/attachments) oppure dallo
   Storage Supabase quando l'allegato è registrato lì (nessuna credenziale
   richiesta se i file sono già in locale). */
async function collectBackupFiles(input, options) {
  const opts = isObject(options) ? options : {};
  const state = isObject(input) && input.state ? input.state : input;
  const env = opts.env || process.env || {};
  const dataDir = path.resolve(String(opts.dataDir || env.DATA_DIR || path.join(__dirname, 'data')));
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  const sbUrl = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const sbKey = String(env.SUPABASE_SERVICE_KEY || '').trim();
  const remoteReady = /^https:\/\//.test(sbUrl) && !!sbKey && !!fetchImpl;
  const metas = [];
  (Array.isArray(state && state.athletes) ? state.athletes : []).forEach(function (athlete) {
    const attachments = athlete && Array.isArray(athlete.attachments) ? athlete.attachments : [];
    attachments.forEach(function (meta) { if (isObject(meta) && meta.ref) metas.push(meta); });
  });
  const seen = {};
  const files = [];
  const missing = [];
  for (let i = 0; i < metas.length; i += 1) {
    const meta = metas[i];
    const ref = safeRef(meta.ref);
    if (!ref) { missing.push('riferimento non valido'); continue; }
    if (seen[ref]) continue;
    const base = path.join(dataDir, 'attachments');
    const localFile = path.join(base, ref);
    const localAllowed = fileInside(base, localFile) && fs.existsSync(localFile) && fs.statSync(localFile).isFile();
    let buffer = null;
    const preferRemote = String(meta.store || '') === 'supabase' && remoteReady;
    if (!preferRemote && localAllowed) buffer = fs.readFileSync(localFile);
    if (!buffer && remoteReady) {
      try {
        const url = sbUrl + '/storage/v1/object/fuel-attachments/' + ref.split('/').map(encodeURIComponent).join('/');
        const response = await fetchImpl(url, { headers: { Authorization: 'Bearer ' + sbKey, apikey: sbKey } });
        if (response && response.ok) {
          const raw = await response.arrayBuffer();
          buffer = Buffer.from(raw);
        }
      } catch (e) { /* si ripiega in locale */ }
    }
    if (!buffer && localAllowed) buffer = fs.readFileSync(localFile);
    if (!buffer) { missing.push(ref); continue; }
    seen[ref] = true;
    files.push({ ref: ref, mime: String(meta.mime || 'application/octet-stream'), data: buffer });
  }
  if (missing.length) {
    return { ok: false, code: 'files-missing', error: missing.length + ' file allegati non trovati per il backup', missing: missing };
  }
  return { ok: true, files: files };
}

/* Stato dei backup indipendenti: mancante, corrotto, scaduto o fermo oltre
   l'RPO proposto. `entries`: `{ name, createdAt, verificationOk, error }`. */
function assessBackups(entries, options) {
  const opts = isObject(options) ? options : {};
  const now = Number(opts.now) || Date.now();
  const maxAgeHours = Number(opts.maxAgeHours) > 0 ? Number(opts.maxAgeHours) : MAX_AGE_HOURS;
  const retentionDays = Number(opts.retentionDays) > 0 ? Number(opts.retentionDays) : RETENTION_DAYS;
  const list = (Array.isArray(entries) ? entries : []).map(function (entry) {
    return {
      name: String((entry && entry.name) || ''),
      createdAt: toMs(entry && entry.createdAt),
      verificationOk: !entry || entry.verificationOk !== false,
      error: String((entry && entry.error) || '')
    };
  }).filter(function (entry) { return !!entry.name; });
  const problems = [];
  if (!list.length) {
    problems.push({ code: 'missing', detail: 'nessun backup indipendente trovato' });
    return { ok: false, problems: problems, latest: null, retained: [] };
  }
  const cutoff = now - retentionDays * 86400000;
  const retained = list.filter(function (entry) { return entry.createdAt > 0 && entry.createdAt >= cutoff; });
  if (!retained.length) {
    problems.push({ code: 'expired', detail: 'tutti i backup sono più vecchi della conservazione di ' + retentionDays + ' giorni' });
  }
  retained.forEach(function (entry) {
    if (!entry.verificationOk) problems.push({ code: 'corrupt', name: entry.name, detail: 'verifica fallita' + (entry.error ? ': ' + entry.error : '') });
  });
  const valid = retained.filter(function (entry) { return entry.verificationOk && entry.createdAt > 0; })
    .sort(function (a, b) { return b.createdAt - a.createdAt; });
  const latest = valid.length ? valid[0] : null;
  if (retained.length && !latest && !problems.some(function (p) { return p.code === 'corrupt'; })) {
    problems.push({ code: 'corrupt', detail: 'nessun backup valido fra quelli conservati' });
  }
  if (latest) {
    const ageHours = (now - latest.createdAt) / 3600000;
    if (ageHours > maxAgeHours) {
      problems.push({ code: 'stale', name: latest.name, detail: 'ultimo backup valido di ' + Math.round(ageHours) + ' ore fa (soglia ' + maxAgeHours + ' ore)' });
    }
  }
  return { ok: problems.length === 0, problems: problems, latest: latest, retained: retained };
}

function currentTargetState(targetDir) {
  const statePath = path.join(targetDir, 'state.json');
  if (!fs.existsSync(statePath)) return { exists: false, state: null };
  try {
    return { exists: true, state: JSON.parse(fs.readFileSync(statePath, 'utf8')) };
  } catch (e) {
    return { exists: true, state: null, error: 'stato attuale non leggibile' };
  }
}
function collectLocalFiles(state, targetDir) {
  const base = path.join(targetDir, 'attachments');
  const files = [];
  const missing = [];
  const seen = {};
  (Array.isArray(state && state.athletes) ? state.athletes : []).forEach(function (athlete) {
    const attachments = athlete && Array.isArray(athlete.attachments) ? athlete.attachments : [];
    attachments.forEach(function (meta) {
      if (!isObject(meta) || !meta.ref) return;
      const ref = safeRef(meta.ref);
      if (!ref) { missing.push('riferimento non valido'); return; }
      if (seen[ref]) return;
      const file = path.join(base, ref);
      if (!fileInside(base, file) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { missing.push(ref); return; }
      seen[ref] = true;
      files.push({ ref: ref, mime: String(meta.mime || 'application/octet-stream'), data: fs.readFileSync(file) });
    });
  });
  return { files: files, missing: missing };
}

/* Ripristino in una cartella isolata: scrive state.json, attachments/ e
   restore-report.json soltanto dentro `targetDir`. Se la cartella contiene già
   un archivio e `allowExisting` è vero, prima salva un artefatto pre-ripristino
   cifrato per il rollback. Rifiuta la cartella della produzione (`forbiddenDir`)
   e una cartella già occupata senza `allowExisting`. */
async function restoreArtifact(input, options) {
  const opts = isObject(options) ? options : {};
  const targetRaw = String(opts.targetDir || '').trim();
  if (!targetRaw) return { ok: false, code: 'target-missing', error: 'serve la cartella di destinazione (--target)' };
  const targetDir = path.resolve(targetRaw);
  if (opts.forbiddenDir) {
    const forbidden = path.resolve(String(opts.forbiddenDir));
    if (fileInside(forbidden, targetDir) || fileInside(targetDir, forbidden)) {
      return { ok: false, code: 'target-not-isolated', error: 'la cartella di destinazione coincide o contiene la produzione: serve una cartella QA separata' };
    }
  }
  const opened = openArtifact(input, opts);
  if (!opened.ok) return { ok: false, code: opened.code, error: opened.error, checks: opened.checks };
  if (fs.existsSync(targetDir) && !fs.statSync(targetDir).isDirectory()) {
    return { ok: false, code: 'target-invalid', error: 'la destinazione non è una cartella' };
  }
  const existing = currentTargetState(targetDir);
  if (existing.exists && !opts.allowExisting) {
    return { ok: false, code: 'target-not-empty', error: 'la cartella contiene già un archivio: usa una cartella nuova oppure --allow-existing per sostituirlo' };
  }
  if (existing.error) return { ok: false, code: 'target-invalid', error: existing.error };
  fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  let preRestore = '';
  if (existing.exists) {
    const local = collectLocalFiles(existing.state, targetDir);
    if (local.missing.length) {
      return { ok: false, code: 'pre-restore-incomplete', error: 'archivio attuale incompleto: mancano ' + local.missing.length + ' file, nessuna modifica fatta' };
    }
    const saved = createArtifact({
      state: existing.state,
      files: local.files,
      appVersion: opened.config.appVersion,
      source: opened.config.source,
      createdAt: Date.now()
    }, { keyId: opened.header.keyId, passphrase: opened.secret });
    if (!saved.ok) return { ok: false, code: saved.code, error: 'copia pre-ripristino non riuscita: ' + saved.error };
    const dir = path.join(targetDir, 'pre-restore');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const name = 'pre-restore-' + stamp + '.fuelbackup';
    fs.writeFileSync(path.join(dir, name), saved.buffer, { mode: 0o600 });
    preRestore = 'pre-restore/' + name;
  }
  const nextState = JSON.parse(JSON.stringify(opened.database));
  const fileByRef = {};
  opened.files.forEach(function (file) { fileByRef[file.ref] = file; });
  (Array.isArray(nextState.athletes) ? nextState.athletes : []).forEach(function (athlete) {
    const attachments = athlete && Array.isArray(athlete.attachments) ? athlete.attachments : [];
    attachments.forEach(function (meta) {
      if (!isObject(meta) || !meta.ref) return;
      const ref = safeRef(meta.ref);
      if (ref && fileByRef[ref] && opts.storageMode !== 'keep') meta.store = 'file';
    });
  });
  const nextAttachments = path.join(targetDir, 'attachments.next-' + crypto.randomBytes(4).toString('hex'));
  fs.mkdirSync(nextAttachments, { recursive: true, mode: 0o700 });
  let filesBytes = 0;
  try {
    opened.files.forEach(function (file) {
      const target = path.join(nextAttachments, file.ref);
      if (!fileInside(nextAttachments, target)) throw new Error('percorso file fuori dalla cartella di ripristino');
      fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
      fs.writeFileSync(target, file.data, { mode: 0o600 });
      filesBytes += file.bytes;
    });
    const stateTmp = path.join(targetDir, 'state.json.next-' + crypto.randomBytes(4).toString('hex'));
    fs.writeFileSync(stateTmp, JSON.stringify(nextState), { mode: 0o600 });
    const attachmentsDir = path.join(targetDir, 'attachments');
    if (fs.existsSync(attachmentsDir)) fs.rmSync(attachmentsDir, { recursive: true, force: true });
    fs.renameSync(nextAttachments, attachmentsDir);
    fs.renameSync(stateTmp, path.join(targetDir, 'state.json'));
  } catch (e) {
    try { fs.rmSync(nextAttachments, { recursive: true, force: true }); } catch (cleanupError) { /* nulla */ }
    return { ok: false, code: 'restore-failed', error: 'ripristino non riuscito: ' + ((e && e.message) || e) };
  }
  const report = {
    ok: true,
    at: new Date().toISOString(),
    backup: {
      createdAt: opened.header.createdAt,
      keyId: opened.header.keyId,
      appVersion: String(opened.config.appVersion || ''),
      schemaVersion: Number(opened.config.schemaVersion) || 1,
      counts: opened.summary.counts,
      filesBytes: filesBytes
    },
    checks: opened.checks,
    preRestore: preRestore || null
  };
  fs.writeFileSync(path.join(targetDir, 'restore-report.json'), JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  return {
    ok: true,
    targetDir: targetDir,
    statePath: path.join(targetDir, 'state.json'),
    attachmentsDir: path.join(targetDir, 'attachments'),
    filesWritten: opened.files.length,
    filesBytes: filesBytes,
    preRestore: preRestore ? path.join(targetDir, preRestore) : '',
    report: report
  };
}

module.exports = {
  FORMAT: FORMAT,
  VERSION: VERSION,
  RETENTION_DAYS: RETENTION_DAYS,
  MAX_AGE_HOURS: MAX_AGE_HOURS,
  RPO_HOURS: RPO_HOURS,
  RTO_MINUTES: RTO_MINUTES,
  SECTIONS: SECTIONS,
  createArtifact: createArtifact,
  openArtifact: openArtifact,
  verifyArtifact: verifyArtifact,
  rotateArtifact: rotateArtifact,
  collectBackupFiles: collectBackupFiles,
  assessBackups: assessBackups,
  restoreArtifact: restoreArtifact,
  CURRENT_SCHEMA_VERSION: CURRENT_SCHEMA_VERSION
};
