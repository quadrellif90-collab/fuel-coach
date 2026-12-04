'use strict';

/* Copia giornaliera dello stato fuori dal database.
   Le copie orarie vivono in `fuel_state_history`, cioè nella stessa tabella da
   cui si ripristinano: se il database si guasta spariscono con lui. Qui si tiene
   una copia compressa nello Storage del progetto (un servizio diverso, con la
   sua quota), una al giorno, per trenta giorni. Non è una copia presso un altro
   fornitore: protegge da una tabella corrotta o da un errore di scrittura, non
   dalla perdita dell'intero progetto. La copia la scrive il servizio da solo,
   così non dipende da un job esterno che può essere fermo senza che nessuno lo
   sappia. */

const zlib = require('zlib');

const BUCKET = 'fuel-backups';
const KEEP_DAYS = 30;
const LIST_LIMIT = 100;
const TIMEOUT_MS = 15000;

function config(env) {
  const source = env || process.env || {};
  const url = String(source.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = String(source.SUPABASE_SERVICE_KEY || '').trim();
  return {
    url: url,
    key: key,
    bucket: BUCKET,
    keepDays: KEEP_DAYS,
    useRemote: /^https:\/\//.test(url) && !!key
  };
}

function authHeaders(cfg) {
  return { Authorization: 'Bearer ' + cfg.key, apikey: cfg.key };
}

/* Il giorno in UTC: due copie lo stesso giorno sono la stessa copia, e si
   sovrascrive. Così il numero di oggetti non cresce con i riavvii. */
function dayOf(at) {
  return new Date(Number(at) || Date.now()).toISOString().slice(0, 10);
}

function objectName(at) {
  return 'fuel-' + dayOf(at) + '.json.gz';
}

function pack(value) {
  return zlib.gzipSync(Buffer.from(JSON.stringify(value), 'utf8'), { level: 9 });
}

function unpack(buffer) {
  return JSON.parse(zlib.gunzipSync(buffer).toString('utf8'));
}

/* Un timeout, altrimenti un caricamento appeso blocca il lavoro periodico. */
function withTimeout(options) {
  const opts = options || {};
  if (!opts.signal && typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
    try { opts.signal = AbortSignal.timeout(TIMEOUT_MS); } catch (e) { /* senza timeout */ }
  }
  return opts;
}

function caller(fetchImpl) {
  return fetchImpl || (typeof fetch === 'function' ? fetch : null);
}

/* Bucket privato, creato al primo uso: nessuna policy, si legge solo con la
   chiave di servizio del server. */
async function ensureBucket(cfg, fetchImpl) {
  const call = caller(fetchImpl);
  if (!call || !cfg || !cfg.useRemote) return { ok: false, error: 'Storage non configurato' };
  try {
    const response = await call(cfg.url + '/storage/v1/bucket', withTimeout({
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders(cfg)),
      body: JSON.stringify({ id: cfg.bucket, name: cfg.bucket, public: false })
    }));
    if (response.ok) return { ok: true, created: true };
    const text = await response.text().catch(function () { return ''; });
    if (/already exists|Duplicate/i.test(text) || response.status === 409) return { ok: true, created: false };
    return { ok: false, error: 'bucket non disponibile (HTTP ' + response.status + ')' };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'Storage non raggiungibile' };
  }
}

/* Salva la copia del giorno. `value` viene compresso qui: chi chiama passa lo
   stato, non si occupa del formato. */
async function put(cfg, fetchImpl, options) {
  const opts = options || {};
  const call = caller(fetchImpl);
  if (!cfg || !cfg.useRemote) return { ok: false, error: 'Storage non configurato' };
  if (!call) return { ok: false, error: 'Storage non raggiungibile da questo ambiente' };
  let buffer = opts.buffer || null;
  if (!buffer && opts.value) buffer = pack(opts.value);
  if (!buffer || !buffer.length) return { ok: false, error: 'niente da salvare' };
  const name = objectName(opts.at);
  const bucket = await ensureBucket(cfg, call);
  if (!bucket.ok) return { ok: false, error: bucket.error };
  try {
    const response = await call(cfg.url + '/storage/v1/object/' + encodeURIComponent(cfg.bucket) + '/' + name, withTimeout({
      method: 'POST',
      headers: Object.assign({
        'Content-Type': 'application/gzip',
        'x-upsert': 'true',
        'cache-control': '0'
      }, authHeaders(cfg)),
      body: buffer
    }));
    if (!response.ok) {
      const text = await response.text().catch(function () { return ''; });
      return { ok: false, error: 'caricamento non riuscito (HTTP ' + response.status + ') ' + String(text).slice(0, 160) };
    }
    return { ok: true, name: name, bytes: buffer.length };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'caricamento non riuscito' };
  }
}

async function list(cfg, fetchImpl) {
  const call = caller(fetchImpl);
  if (!cfg || !cfg.useRemote) return { ok: false, error: 'Storage non configurato' };
  if (!call) return { ok: false, error: 'Storage non raggiungibile da questo ambiente' };
  try {
    const response = await call(cfg.url + '/storage/v1/object/list/' + encodeURIComponent(cfg.bucket), withTimeout({
      method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders(cfg)),
      body: JSON.stringify({ limit: LIST_LIMIT, offset: 0, prefix: '', sortBy: { column: 'name', order: 'asc' } })
    }));
    if (!response.ok) return { ok: false, error: 'elenco non disponibile (HTTP ' + response.status + ')' };
    const rows = await response.json();
    const objects = (Array.isArray(rows) ? rows : []).map(function (row) {
      return {
        name: String((row && row.name) || ''),
        bytes: Number(row && row.metadata && row.metadata.size) || 0,
        updatedAt: String((row && row.updated_at) || '')
      };
    });
    return { ok: true, objects: objects };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'elenco non disponibile' };
  }
}

/* Le copie da eliminare: si guarda la data nel nome, non l'orologio del
   fornitore, perché è quella che dice quale giorno rappresentano. Gli oggetti
   che non sono copie (nomi diversi) non si toccano mai. */
function expired(objects, now, keepDays) {
  const days = Math.max(1, Number(keepDays) || KEEP_DAYS);
  const cutoff = new Date((Number(now) || Date.now()) - days * 86400000).toISOString().slice(0, 10);
  return (Array.isArray(objects) ? objects : [])
    .map(function (item) { return String((item && item.name) || item || ''); })
    .filter(function (name) {
      return /^fuel-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name) && name.slice(5, 15) < cutoff;
    });
}

async function prune(cfg, fetchImpl, now) {
  const call = caller(fetchImpl);
  const found = await list(cfg, fetchImpl);
  if (!found.ok) return found;
  const names = expired(found.objects, now, cfg.keepDays);
  if (!names.length) return { ok: true, removed: 0 };
  try {
    const response = await call(cfg.url + '/storage/v1/object/' + encodeURIComponent(cfg.bucket), withTimeout({
      method: 'DELETE',
      headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders(cfg)),
      body: JSON.stringify({ prefixes: names })
    }));
    return { ok: response.ok, removed: response.ok ? names.length : 0 };
  } catch (e) {
    return { ok: false, error: (e && e.message) || 'eliminazione non riuscita' };
  }
}

module.exports = {
  BUCKET,
  KEEP_DAYS,
  config,
  authHeaders,
  dayOf,
  objectName,
  pack,
  unpack,
  ensureBucket,
  put,
  list,
  expired,
  prune
};
