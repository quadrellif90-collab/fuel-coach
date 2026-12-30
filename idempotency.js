'use strict';

/* Idempotenza per le scritture esterne (POST /api/ingest e strumenti di
   scrittura MCP): una chiave ripetuta con lo stesso contenuto restituisce
   l'esito già registrato senza scrivere una seconda volta; la stessa chiave
   con un contenuto diverso è un conflitto. I record valgono 24 ore, sono
   limitati nel numero e non contengono segreti. Logica pura: chi legge e
   scrive nell'archivio è il server, qui si normalizza e si ricorda. */

const crypto = require('node:crypto');

const MAX_KEY_LENGTH = 80;
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_RECORDS = 1000;

function nowOf(now) { return Number(now) > 0 ? Number(now) : Date.now(); }

function ensure(state) {
  if (!state || typeof state !== 'object') return [];
  if (!Array.isArray(state.idempotency)) state.idempotency = [];
  return state.idempotency;
}

/* Legge la chiave dall'header o dal corpo: vuota vuol dire assente; una
   chiave con caratteri di controllo o troppo lunga si rifiuta. */
function readKey(raw) {
  if (raw === undefined || raw === null) return { key: '', present: false, error: '' };
  if (typeof raw !== 'string' && typeof raw !== 'number') {
    return {
      key: '',
      present: true,
      error: 'chiave di idempotenza non valida: usa da 1 a ' + MAX_KEY_LENGTH + ' caratteri senza caratteri di controllo'
    };
  }
  const text = String(raw).trim();
  if (!text) return { key: '', present: false, error: '' };
  if (text.length > MAX_KEY_LENGTH || /[\x00-\x1F\x7F]/.test(text)) {
    return {
      key: '',
      present: true,
      error: 'chiave di idempotenza non valida: usa da 1 a ' + MAX_KEY_LENGTH + ' caratteri senza caratteri di controllo'
    };
  }
  return { key: text, present: true, error: '' };
}

/* JSON canonico: due richieste uguali con le chiavi in ordine diverso hanno
   la stessa impronta. */
function canonical(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(canonical);
  const out = {};
  Object.keys(value).sort().forEach(function (key) {
    out[key] = canonical(value[key]);
  });
  return out;
}

function fingerprint(value) {
  return crypto.createHash('sha256')
    .update(JSON.stringify(canonical(value === undefined ? null : value)), 'utf8')
    .digest('hex');
}

function prune(state, now) {
  const rows = ensure(state);
  const at = nowOf(now);
  const kept = rows.filter(function (row) {
    return row && row.scope && row.ownerId && row.key && Number(row.at) + TTL_MS > at;
  });
  state.idempotency = kept.length > MAX_RECORDS ? kept.slice(-MAX_RECORDS) : kept;
  return state.idempotency;
}

function lookup(state, options) {
  const opts = options || {};
  const key = String(opts.key || '');
  if (!key) return { status: 'missing', record: null };
  const rows = prune(state, opts.now);
  const row = rows.find(function (item) {
    return item && item.scope === String(opts.scope || '') &&
      item.ownerId === String(opts.ownerId || '') && item.key === key;
  }) || null;
  if (!row) return { status: 'missing', record: null };
  if (opts.fingerprint && String(row.fingerprint || '') !== String(opts.fingerprint)) {
    return { status: 'conflict', record: row };
  }
  return { status: 'matched', record: row };
}

function remember(state, options) {
  const opts = options || {};
  const rows = prune(state, opts.now);
  const row = {
    scope: String(opts.scope || ''),
    ownerId: String(opts.ownerId || ''),
    athleteId: String(opts.athleteId || opts.ownerId || ''),
    key: String(opts.key || ''),
    fingerprint: String(opts.fingerprint || ''),
    outcome: String(opts.outcome || 'ok'),
    at: nowOf(opts.now),
    response: opts.response == null ? null : JSON.parse(JSON.stringify(opts.response))
  };
  state.idempotency = rows.filter(function (item) {
    return !(item && item.scope === row.scope && item.ownerId === row.ownerId && item.key === row.key);
  });
  state.idempotency.push(row);
  if (state.idempotency.length > MAX_RECORDS) state.idempotency = state.idempotency.slice(-MAX_RECORDS);
  return row;
}

function forget(state, target) {
  const rows = ensure(state);
  if (!target || typeof target !== 'object') return false;
  const before = rows.length;
  state.idempotency = rows.filter(function (item) {
    if (item === target) return false;
    if (!item || !target.scope || !target.ownerId || !target.key) return true;
    return !(item.scope === target.scope && item.ownerId === target.ownerId &&
      item.key === target.key && Number(item.at) === Number(target.at));
  });
  return state.idempotency.length !== before;
}

module.exports = {
  MAX_KEY_LENGTH,
  TTL_MS,
  MAX_RECORDS,
  ensure,
  readKey,
  canonical,
  fingerprint,
  prune,
  lookup,
  remember,
  forget
};
