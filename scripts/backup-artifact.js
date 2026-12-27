'use strict';

/* Artefatto di backup cifrato e verificabile.
   Il server esporta lo snapshot con `GET /api/ops/backup`; il workflow GitHub
   lo cifra con AES-256-GCM (chiave derivata con scrypt dalla passphrase) e
   conserva solo l'artefatto cifrato e la sua impronta. Il manifest esterno
   (formato, data, schema, conteggi, sha256 del contenuto) è autenticato come
   AAD: modificarlo invalida la decifratura insieme al ciphertext.
   Nessun dato personale esce dal manifest: solo conteggi. */

const crypto = require('node:crypto');
const fs = require('node:fs');

const FORMAT = 'fuel-coach-backup-v1';
const MAX_AGE_DAYS = 30;
const KDF = { name: 'scrypt', N: 16384, r: 8, p: 1, keyLen: 32 };

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function canonicalMeta(meta) {
  const data = meta && typeof meta === 'object' ? meta : {};
  const counts = data.counts && typeof data.counts === 'object' ? data.counts : {};
  return JSON.stringify({
    format: String(data.format || ''),
    createdAt: String(data.createdAt || ''),
    schemaVersion: Number(data.schemaVersion) || 0,
    counts: {
      athletes: Number(counts.athletes) || 0,
      foods: Number(counts.foods) || 0,
      schemes: Number(counts.schemes) || 0
    },
    digest: String(data.digest || '')
  });
}

function snapshotMeta(snapshot, options) {
  const opts = options || {};
  const data = snapshot && typeof snapshot === 'object' ? snapshot : {};
  return {
    format: FORMAT,
    createdAt: new Date(Number(opts.at) || Date.now()).toISOString(),
    schemaVersion: Number(data.schemaVersion) || 0,
    counts: {
      athletes: Array.isArray(data.athletes) ? data.athletes.length : 0,
      foods: Array.isArray(data.foods) ? data.foods.length : 0,
      schemes: Array.isArray(data.schemes) ? data.schemes.length : 0
    },
    digest: sha256(Buffer.from(JSON.stringify(snapshot), 'utf8'))
  };
}

function deriveKey(passphrase, salt) {
  return crypto.scryptSync(String(passphrase), salt, KDF.keyLen, {
    N: KDF.N, r: KDF.r, p: KDF.p, maxmem: 64 * 1024 * 1024
  });
}

function encrypt(snapshot, passphrase, options) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return { ok: false, error: 'snapshot mancante' };
  if (!passphrase) return { ok: false, error: 'passphrase mancante' };
  const plain = Buffer.from(JSON.stringify(snapshot), 'utf8');
  const meta = snapshotMeta(snapshot, options);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(canonicalMeta(meta), 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const envelope = {
    meta: meta,
    kdf: { name: KDF.name, N: KDF.N, r: KDF.r, p: KDF.p, salt: salt.toString('base64') },
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64')
  };
  const text = JSON.stringify(envelope, null, 2) + '\n';
  return { ok: true, text: text, meta: meta, bytes: Buffer.byteLength(text) };
}

function decrypt(text, passphrase) {
  if (!text) return { ok: false, error: 'artefatto mancante' };
  if (!passphrase) return { ok: false, error: 'passphrase mancante' };
  let envelope;
  try { envelope = JSON.parse(String(text)); } catch (e) { return { ok: false, error: 'artefatto non leggibile (JSON non valido)' }; }
  if (!envelope || typeof envelope !== 'object' || !envelope.meta || !envelope.ciphertext || !envelope.tag || !envelope.iv || !envelope.kdf) {
    return { ok: false, error: 'artefatto incompleto' };
  }
  const meta = envelope.meta;
  if (meta.format !== FORMAT) return { ok: false, error: 'formato artefatto non riconosciuto' };
  try {
    const salt = Buffer.from(String(envelope.kdf.salt || ''), 'base64');
    const iv = Buffer.from(String(envelope.iv || ''), 'base64');
    const tag = Buffer.from(String(envelope.tag || ''), 'base64');
    const ciphertext = Buffer.from(String(envelope.ciphertext || ''), 'base64');
    if (salt.length < 8 || iv.length !== 12 || tag.length !== 16 || !ciphertext.length) {
      return { ok: false, error: 'artefatto incompleto' };
    }
    const key = deriveKey(passphrase, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(canonicalMeta(meta), 'utf8'));
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    if (sha256(plain) !== meta.digest) return { ok: false, error: 'impronta dell’artefatto non corrispondente' };
    const snapshot = JSON.parse(plain.toString('utf8'));
    if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return { ok: false, error: 'snapshot non valido' };
    return { ok: true, snapshot: snapshot, meta: meta };
  } catch (e) {
    return { ok: false, error: 'decifratura non riuscita: chiave errata o artefatto corrotto' };
  }
}

function isExpired(meta, now, maxAgeDays) {
  const at = Date.parse(String(meta && meta.createdAt || ''));
  if (!Number.isFinite(at)) return true;
  const days = Number(maxAgeDays) > 0 ? Number(maxAgeDays) : MAX_AGE_DAYS;
  return ((Number(now) || Date.now()) - at) > days * 86400000;
}

function fail(message) {
  console.error(message);
  return 1;
}

function cli(argv) {
  const args = Array.isArray(argv) ? argv : [];
  const command = String(args[0] || '');
  const input = String(args[1] || '');
  const output = String(args[2] || '');
  const passphrase = String(process.env.SUPABASE_BACKUP_PASSPHRASE || process.env.BACKUP_PASSPHRASE || '');
  if (!command || !input || !output) return fail('Uso: node scripts/backup-artifact.js <encrypt|decrypt> <input> <output>');
  if (!passphrase) return fail('SUPABASE_BACKUP_PASSPHRASE mancante');
  try {
    if (command === 'encrypt') {
      const snapshot = JSON.parse(fs.readFileSync(input, 'utf8'));
      if (!snapshot || !snapshot.schemaVersion || !Array.isArray(snapshot.athletes) || !snapshot.athletes.length) {
        return fail('snapshot incompleto');
      }
      const made = encrypt(snapshot, passphrase, { at: Date.now() });
      if (!made.ok) return fail(made.error);
      fs.writeFileSync(output, made.text, { mode: 0o600 });
      console.log('Artefatto cifrato: schema ' + made.meta.schemaVersion + ' · atleti ' + made.meta.counts.athletes + ' · sha256 ' + made.meta.digest);
      return 0;
    }
    if (command === 'decrypt') {
      const opened = decrypt(fs.readFileSync(input, 'utf8'), passphrase);
      if (!opened.ok) return fail(opened.error);
      if (!opened.snapshot || !Array.isArray(opened.snapshot.athletes)) return fail('snapshot non valido');
      fs.writeFileSync(output, JSON.stringify(opened.snapshot), { mode: 0o600 });
      console.log('Artefatto verificato e decifrato: schema ' + opened.meta.schemaVersion + ' · atleti ' + opened.meta.counts.athletes);
      return 0;
    }
    return fail('comando sconosciuto: ' + command);
  } catch (e) {
    return fail((e && e.message) || 'operazione non riuscita');
  }
}

if (require.main === module) process.exitCode = cli(process.argv.slice(2));

module.exports = {
  FORMAT,
  MAX_AGE_DAYS,
  sha256,
  canonicalMeta,
  snapshotMeta,
  encrypt,
  decrypt,
  isExpired
};
