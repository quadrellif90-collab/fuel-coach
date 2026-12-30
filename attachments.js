'use strict';

/* Allegati (referti, esami, visite).
   I byte non entrano mai nell'archivio JSON: con Supabase finiscono in un
   bucket privato e si leggono con un link firmato a scadenza; senza Supabase
   restano su disco in DATA_DIR/attachments. Nell'archivio restano solo i
   metadati, che bastano a elencarli, revocarli e verificarne l'integrità. */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BUCKET = 'fuel-attachments';
const MAX_BYTES = 6 * 1024 * 1024;
const SIGNED_SECONDS = 60;

const ALLOWED = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/heic': 'heic',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm'
};

function config(env) {
  const source = env || process.env || {};
  const url = String(source.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(source.SUPABASE_SERVICE_KEY || '').trim();
  const dataDir = String(source.DATA_DIR || path.join(__dirname, 'data'));
  return {
    url: url,
    key: key,
    dataDir: dataDir,
    bucket: BUCKET,
    useRemote: /^https:\/\//.test(url) && !!key
  };
}

function extFor(mime, name) {
  const known = ALLOWED[String(mime || '').toLowerCase()];
  if (known) return known;
  const fromName = path.extname(String(name || '')).replace('.', '').toLowerCase();
  return /^[a-z0-9]{2,5}$/.test(fromName) ? fromName : '';
}

function cleanName(name) {
  const raw = String(name || 'allegato').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim();
  return (raw || 'allegato').slice(0, 120);
}

function decodeBase64(data) {
  const text = String(data || '');
  const clean = text.indexOf(',') >= 0 && text.indexOf('base64') >= 0 ? text.slice(text.indexOf(',') + 1) : text;
  let buffer;
  try { buffer = Buffer.from(clean, 'base64'); } catch (e) { return { error: 'contenuto non leggibile' }; }
  if (!buffer || !buffer.length) return { error: 'file vuoto' };
  if (buffer.length > MAX_BYTES) {
    return { error: 'file troppo grande: il limite è ' + Math.round(MAX_BYTES / (1024 * 1024)) + ' MB' };
  }
  return { buffer: buffer };
}

function objectPath(athleteId, id, ext) {
  const owner = String(athleteId || 'comune').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'comune';
  return owner + '/' + id + '.' + (ext || 'bin');
}

function authHeaders(cfg) {
  return { Authorization: 'Bearer ' + cfg.key, apikey: cfg.key };
}

/* Il bucket viene creato la prima volta che serve: privato, senza policy
   pubbliche, raggiungibile solo con la chiave di servizio del server. */
async function ensureBucket(cfg, fetchImpl) {
  const call = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!call || !cfg.useRemote) return { ok: false, skipped: true };
  try {
    const response = await call(cfg.url + '/storage/v1/bucket', {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders(cfg)),
      body: JSON.stringify({ id: cfg.bucket, name: cfg.bucket, public: false, file_size_limit: MAX_BYTES })
    });
    if (response.ok) return { ok: true, created: true };
    const text = await response.text().catch(function () { return ''; });
    /* Bucket già esistente: è la condizione normale dopo il primo avvio. */
    if (/already exists|Duplicate/i.test(text) || response.status === 409) return { ok: true, created: false };
    return { ok: false, error: 'bucket non disponibile (HTTP ' + response.status + ')' };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'Supabase Storage non raggiungibile' };
  }
}

/* Salva un allegato. Restituisce i metadati da mettere nell'archivio. */
async function put(input, options) {
  const opts = options || {};
  const cfg = opts.config || config(opts.env);
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  const file = input || {};
  const mime = String(file.mime || '').toLowerCase();
  const ext = extFor(mime, file.name);
  /* Si accettano solo i formati che servono davvero (referti, foto dei
     progressi, foto e video delle attività): un allegato non deve diventare un
     modo per conservare file arbitrari. */
  const admitted = ['pdf', 'jpg', 'jpeg', 'png', 'heic', 'mp4', 'mov', 'webm'];
  if (!ext || admitted.indexOf(ext) < 0) return { ok: false, error: 'formato non ammesso: servono PDF, JPG, PNG, HEIC, MP4, MOV o WEBM' };
  const decoded = decodeBase64(file.data);
  if (decoded.error) return { ok: false, error: decoded.error };

  const id = 'a_' + crypto.randomBytes(8).toString('hex');
  const meta = {
    id: id,
    name: cleanName(file.name),
    mime: ALLOWED[mime] ? mime : 'application/octet-stream',
    bytes: decoded.buffer.length,
    sha256: crypto.createHash('sha256').update(decoded.buffer).digest('hex'),
    kind: String(file.kind || 'referto').slice(0, 30),
    ext: ext,
    store: cfg.useRemote ? 'supabase' : 'file',
    ref: '',
    createdAt: Date.now()
  };

  if (cfg.useRemote) {
    if (!fetchImpl) return { ok: false, error: 'storage non raggiungibile da questo ambiente' };
    const bucket = await ensureBucket(cfg, fetchImpl);
    if (!bucket.ok) return { ok: false, error: bucket.error };
    const objectName = objectPath(file.athleteId, id, ext);
    try {
      const response = await fetchImpl(cfg.url + '/storage/v1/object/' + encodeURIComponent(cfg.bucket) + '/' + objectName, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': meta.mime, 'cache-control': '3600' }, authHeaders(cfg)),
        body: decoded.buffer
      });
      if (!response.ok) {
        const text = await response.text().catch(function () { return ''; });
        return { ok: false, error: 'caricamento non riuscito (HTTP ' + response.status + ') ' + String(text).slice(0, 160) };
      }
      meta.ref = objectName;
      return { ok: true, meta: meta };
    } catch (e) {
      return { ok: false, error: (e && e.message) || 'caricamento non riuscito' };
    }
  }

  /* Modalità file: la cartella è creata al bisogno, i permessi sono stretti. */
  try {
    const dir = path.join(cfg.dataDir, 'attachments', String(file.athleteId || 'comune').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || 'comune');
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const target = path.join(dir, id + '.' + ext);
    fs.writeFileSync(target, decoded.buffer, { mode: 0o600 });
    meta.ref = path.relative(path.join(cfg.dataDir, 'attachments'), target);
    return { ok: true, meta: meta };
  } catch (e) {
    return { ok: false, error: 'salvataggio su disco non riuscito: ' + (e.message || '') };
  }
}

/* Link temporaneo per leggere l'allegato. In modalità file si passa dalla
   rotta autenticata del server, che verifica il ruolo. */
async function signedUrl(meta, seconds, options) {
  const opts = options || {};
  const cfg = opts.config || config(opts.env);
  if (!meta || !meta.id) return { ok: false, error: 'allegato non trovato' };
  if (meta.store !== 'supabase') return { ok: true, url: '/api/attachments/' + encodeURIComponent(meta.id) + '/raw', local: true };
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'storage non raggiungibile' };
  const expiresIn = Math.max(30, Math.min(3600, Number(seconds) || SIGNED_SECONDS));
  try {
    const response = await fetchImpl(cfg.url + '/storage/v1/object/sign/' + encodeURIComponent(cfg.bucket) + '/' + meta.ref, {
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders(cfg)),
      body: JSON.stringify({ expiresIn: expiresIn })
    });
    const text = await response.text().catch(function () { return ''; });
    if (!response.ok) return { ok: false, error: 'link non disponibile (HTTP ' + response.status + ')' };
    let data = {};
    try { data = JSON.parse(text || '{}'); } catch (e) { data = {}; }
    if (!data.signedURL) return { ok: false, error: 'link non disponibile' };
    return { ok: true, url: cfg.url + '/storage/v1' + data.signedURL, expiresIn: expiresIn };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'link non disponibile' };
  }
}

function localPath(meta, cfg) {
  if (!meta || !meta.ref) return '';
  return path.join(cfg.dataDir, 'attachments', meta.ref);
}

function readLocal(meta, options) {
  const cfg = (options && options.config) || config(options && options.env);
  const file = localPath(meta, cfg);
  if (!file || !fs.existsSync(file)) return { ok: false, error: 'allegato non trovato su disco' };
  return { ok: true, buffer: fs.readFileSync(file), mime: meta.mime || 'application/octet-stream', name: meta.name || 'allegato' };
}

async function remove(meta, options) {
  const opts = options || {};
  const cfg = opts.config || config(opts.env);
  if (!meta) return { ok: true, skipped: true };
  if (meta.store !== 'supabase') {
    try {
      const file = localPath(meta, cfg);
      if (file && fs.existsSync(file)) fs.unlinkSync(file);
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'storage non raggiungibile' };
  try {
    const response = await fetchImpl(cfg.url + '/storage/v1/object/' + encodeURIComponent(cfg.bucket) + '/' + meta.ref, {
      method: 'DELETE',
      headers: authHeaders(cfg)
    });
    return { ok: response.ok || response.status === 404 };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/* Quello che il browser può vedere: niente riferimenti interni allo storage. */
function publicMeta(meta) {
  if (!meta) return null;
  return {
    id: meta.id,
    name: meta.name,
    mime: meta.mime,
    bytes: meta.bytes,
    kind: meta.kind,
    createdAt: meta.createdAt
  };
}

module.exports = {
  BUCKET,
  MAX_BYTES,
  SIGNED_SECONDS,
  ALLOWED,
  config,
  extFor,
  cleanName,
  decodeBase64,
  objectPath,
  ensureBucket,
  put,
  signedUrl,
  readLocal,
  remove,
  publicMeta
};
