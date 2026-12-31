'use strict';

/* Cifratura delle credenziali dei servizi esterni (token OAuth, chiavi API
   inserite dagli atleti).
   La chiave sta fuori dal database, in FC_SECRET_KEY: chi legge un backup non
   può leggere i segreti. Se la chiave manca, i segreti non si salvano affatto
   — meglio un errore chiaro che una credenziale in chiaro. */

const crypto = require('crypto');

const PREFIX = 'fc1';
const KEY_BYTES = 32;

function parseKey(raw) {
  const text = String(raw || '').trim();
  if (!text) return { key: null, error: '' };
  if (/^[0-9a-f]{64}$/i.test(text)) {
    return { key: Buffer.from(text, 'hex'), source: 'hex' };
  }
  const buffer = Buffer.from(text, 'base64');
  if (buffer.length === KEY_BYTES) return { key: buffer, source: 'base64' };
  return { key: null, error: 'FC_SECRET_KEY non valida: servono 32 byte (64 caratteri esadecimali oppure base64)' };
}

function keyFromEnv(env) {
  const source = env || process.env || {};
  const raw = String(source.FC_SECRET_KEY || '').trim();
  if (raw) {
    const parsed = parseKey(raw);
    if (parsed.key) return parsed;
    return { key: null, error: parsed.error };
  }
  /* Ripiego: la chiave si deriva dalla chiave di servizio Supabase, che il
     server già possiede e che non esce mai dall'ambiente. Così la cifratura è
     attiva dal primo avvio senza un passo manuale; impostare FC_SECRET_KEY
     esplicita resta la scelta migliore (ruotabile senza toccare Supabase). */
  const seed = String(source.SUPABASE_SERVICE_KEY || '').trim();
  if (seed.length >= 24) {
    const derived = crypto.hkdfSync('sha256', Buffer.from(seed, 'utf8'),
      Buffer.from('fuel-coach', 'utf8'), Buffer.from('fc-secrets-v1', 'utf8'), KEY_BYTES);
    return { key: Buffer.from(derived), source: 'derived' };
  }
  return { key: null, error: 'FC_SECRET_KEY non impostata e nessuna chiave di servizio da cui derivarla' };
}

/* Chiavi con cui APRIRE: prima la corrente (quella con cui si sigilla), poi
   eventuali chiavi precedenti in `FC_SECRET_KEY_PREVIOUS` (separate da virgola)
   per completare una rotazione senza perdere i campi già sigillati. */
function keysFromEnv(env) {
  const primary = keyFromEnv(env);
  const out = [];
  if (primary.key) out.push(primary.key);
  const source = env || process.env || {};
  String(source.FC_SECRET_KEY_PREVIOUS || '').split(',').forEach(function (raw) {
    const text = raw.trim();
    if (!text) return;
    const parsed = parseKey(text);
    if (parsed.key) out.push(parsed.key);
  });
  return { keys: out, primary: primary };
}

function available(env) {
  return !!keyFromEnv(env).key;
}

/* Chiave nuova, da incollare nell'ambiente del servizio. */
function generateKey() {
  return crypto.randomBytes(KEY_BYTES).toString('hex');
}

/* Un valore cifrato è autosufficiente: prefisso, IV, tag e dati, separati da
   due punti. Così la rotazione è possibile convivendo con i vecchi. */
function seal(value, env) {
  const text = value === null || value === undefined ? '' : String(value);
  if (!text) return '';
  const { key, error } = keyFromEnv(env);
  if (!key) throw new Error(error);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [PREFIX, iv.toString('base64'), tag.toString('base64'), encrypted.toString('base64')].join(':');
}

/* Restituisce '' se il valore non è leggibile (chiave cambiata o dato
   manomesso): il chiamante lo tratta come credenziale assente. */
function open(blob, env) {
  const text = String(blob || '');
  if (!text) return '';
  const parts = text.split(':');
  if (parts.length !== 4 || parts[0] !== PREFIX) return '';
  const keys = keysFromEnv(env).keys;
  if (!keys.length) return '';
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const data = Buffer.from(parts[3], 'base64');
  for (let i = 0; i < keys.length; i += 1) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', keys[i], iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    } catch (e) { /* provo la chiave successiva */ }
  }
  return '';
}

function isSealed(value) {
  const parts = String(value || '').split(':');
  return parts.length === 4 && parts[0] === PREFIX;
}

/* Quello che si può mostrare: le ultime quattro lettere, mai il resto. */
function mask(value) {
  const text = String(value || '');
  if (!text) return '';
  if (text.length <= 6) return '••••';
  return '••••' + text.slice(-4);
}

/* Impronta stabile per riconoscere la stessa credenziale senza conservarla. */
function fingerprint(value, env) {
  const text = String(value || '');
  if (!text) return '';
  const { key } = keyFromEnv(env);
  const hmac = crypto.createHmac('sha256', key || 'fuel-coach-fingerprint');
  return hmac.update(text).digest('hex').slice(0, 16);
}

/* Stato per il pannello Amministrazione. */
function status(env) {
  const parsed = keyFromEnv(env);
  const previous = keysFromEnv(env).keys.length - (parsed.key ? 1 : 0);
  return {
    configured: !!parsed.key,
    source: parsed.source || '',
    derived: parsed.source === 'derived',
    error: parsed.error || '',
    previousKeys: Math.max(0, previous),
    algorithm: 'AES-256-GCM'
  };
}

module.exports = {
  PREFIX,
  KEY_BYTES,
  keyFromEnv,
  keysFromEnv,
  available,
  generateKey,
  seal,
  open,
  isSealed,
  mask,
  fingerprint,
  status
};
