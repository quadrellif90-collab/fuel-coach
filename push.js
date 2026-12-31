/* Fuel Coach — Web Push per gli avvisi ad app chiusa (NOT-02).
   Niente dipendenze esterne: le chiavi VAPID si generano una volta per
   installazione e vivono nell'archivio, il messaggio si cifra con aes128gcm
   (RFC 8291) e si firma con ES256 (RFC 8292). Nessuna funzione lancia verso
   l'API: ogni invio riporta esito e motivo. */
'use strict';

const crypto = require('node:crypto');

const TTL_SECONDS = 24 * 60 * 60;
const TIMEOUT_MS = 12000;
/* RFC 8291 §4: un solo record, rs maggiore della somma di testo, delimitatore
   e tag; un servizio push non è tenuto a più di 4096 ottetti di corpo. */
const RECORD_SIZE = 4096;
const MAX_PLAIN = 3993;
const DEFAULT_SUBJECT = 'mailto:admin@fuel-coach.app';
/* I servizi push dei browser: il server manda la richiesta solo a questi. */
const HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  'notify.windows.com'
];
const SUFFIXES = ['.notify.windows.com'];

function toB64(buffer) {
  return Buffer.from(buffer).toString('base64url');
}

function fromB64(text) {
  const value = String(text || '').trim();
  if (!value || !/^[A-Za-z0-9_-]+$/.test(value) || value.length % 4 === 1) return null;
  try { return Buffer.from(value, 'base64url'); } catch (e) { return null; }
}

function bytes(value) {
  if (Buffer.isBuffer(value)) return value;
  return fromB64(value);
}

/* Chiavi VAPID: una coppia P-256 per installazione. La pubblica si mostra al
   browser (forma non compressa, 65 ottetti), la privata resta sul server. */
function generateVapid() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const priv = ecdh.getPrivateKey();
  const fixed = Buffer.alloc(32);
  priv.copy(fixed, 32 - priv.length);
  return {
    publicKey: toB64(ecdh.getPublicKey(null, 'uncompressed')),
    privateKey: toB64(fixed),
    created: Date.now()
  };
}

/* La chiave di firma in forma JWK: la stessa coppia, letta da Node. */
function privateKeyOf(keys) {
  if (!keys || typeof keys !== 'object') return null;
  const pub = fromB64(keys.publicKey);
  const priv = fromB64(keys.privateKey);
  if (!pub || pub.length !== 65 || pub[0] !== 4) return null;
  if (!priv || priv.length !== 32) return null;
  try {
    return crypto.createPrivateKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: toB64(pub.subarray(1, 33)),
        y: toB64(pub.subarray(33, 65)),
        d: toB64(priv)
      },
      format: 'jwk'
    });
  } catch (e) { return null; }
}

function validVapid(keys) {
  if (!privateKeyOf(keys)) return false;
  try {
    /* La pubblica deve essere quella della privata: una coppia scambiata
       farebbe rifiutare la firma a ogni servizio push. */
    const probe = crypto.createECDH('prime256v1');
    probe.setPrivateKey(fromB64(keys.privateKey));
    return toB64(probe.getPublicKey(null, 'uncompressed')) === String(keys.publicKey);
  } catch (e) { return false; }
}

function ensureVapid(keys) {
  return validVapid(keys) ? keys : generateVapid();
}

/* Indirizzo del servizio push: https, nessuna credenziale, nessuna porta, e
   solo host dei browser conosciuti. Un indirizzo qualunque sarebbe una
   richiesta del server verso un posto scelto da chi si sottoscrive (SSRF). */
function allowedEndpoint(raw) {
  let url;
  try { url = new URL(String(raw || '')); } catch (e) { return ''; }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
  const host = url.hostname.toLowerCase();
  const known = HOSTS.indexOf(host) >= 0 || SUFFIXES.some(function (suffix) {
    return host.length > suffix.length && host.slice(-suffix.length) === suffix;
  });
  if (!known) return '';
  if (url.pathname.length < 2 || url.href.length > 512) return '';
  return url.href;
}

/* Sottoscrizione del browser: indirizzo e due chiavi. p256dh è il punto
   pubblico della coppia del browser (65 ottetti, non compresso); auth è il
   segreto di autenticazione (16 ottetti). */
function normalizeSubscription(raw) {
  const input = raw && typeof raw === 'object' ? raw : null;
  if (!input) return { error: 'sottoscrizione mancante' };
  const endpoint = allowedEndpoint(input.endpoint);
  if (!endpoint) return { error: 'indirizzo push non ammesso: serve un servizio push noto su https' };
  const keys = input.keys && typeof input.keys === 'object' ? input.keys : input;
  const p256dh = fromB64(keys.p256dh);
  const auth = fromB64(keys.auth);
  if (!p256dh || p256dh.length !== 65 || p256dh[0] !== 4) {
    return { error: 'chiave p256dh non valida: serve il punto non compresso di 65 byte' };
  }
  if (!auth || auth.length !== 16) return { error: 'chiave auth non valida: servono 16 byte' };
  try {
    /* Un punto fuori dalla P-256 il browser non lo saprebbe usare. */
    const probe = crypto.createECDH('prime256v1');
    probe.generateKeys();
    probe.computeSecret(p256dh);
  } catch (e) {
    return { error: 'chiave p256dh non valida: non è un punto della P-256' };
  }
  return { subscription: { endpoint: endpoint, p256dh: toB64(p256dh), auth: toB64(auth) } };
}

/* Cifra il messaggio con aes128gcm (RFC 8291 §3.4). Restituisce il corpo
   completo di intestazione (salt, rs, idlen, chiave del mittente) e record. */
function encrypt(payload, keys, options) {
  const opts = options || {};
  const uaPublic = bytes(keys && keys.p256dh);
  const authSecret = bytes(keys && keys.auth);
  if (!uaPublic || uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('chiave p256dh non valida');
  if (!authSecret || authSecret.length !== 16) throw new Error('chiave auth non valida');
  const text = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload == null ? '' : payload), 'utf8');
  if (!text.length) throw new Error('messaggio vuoto');
  if (text.length > MAX_PLAIN) throw new Error('messaggio troppo grande per il push');
  const salt = opts.salt ? bytes(opts.salt) : crypto.randomBytes(16);
  if (!salt || salt.length !== 16) throw new Error('salt non valido');

  /* Chiave effimera del mittente: nuova per ogni messaggio, si scarta dopo. */
  const sender = crypto.createECDH('prime256v1');
  const ephemeral = opts.ephemeral && opts.ephemeral.privateKey ? bytes(opts.ephemeral.privateKey) : null;
  if (ephemeral) sender.setPrivateKey(ephemeral);
  else sender.generateKeys();
  const asPublic = sender.getPublicKey(null, 'uncompressed');
  const shared = sender.computeSecret(uaPublic);

  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info', 'ascii'), Buffer.from([0]), uaPublic, asPublic
  ]);
  const ikm = crypto.hkdfSync('sha256', shared, authSecret, keyInfo, 32);
  const cekInfo = Buffer.concat([Buffer.from('Content-Encoding: aes128gcm', 'ascii'), Buffer.from([0])]);
  const nonceInfo = Buffer.concat([Buffer.from('Content-Encoding: nonce', 'ascii'), Buffer.from([0])]);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, cekInfo, 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, nonceInfo, 12));

  const header = Buffer.alloc(86);
  salt.copy(header, 0);
  header.writeUInt32BE(RECORD_SIZE, 16);
  header.writeUInt8(65, 20);
  asPublic.copy(header, 21);

  /* Un solo record, con il delimitatore di fine (0x02); nessun dato aggiuntivo
     all'AEAD (RFC 8188). */
  const plain = Buffer.concat([text, Buffer.from([2])]);
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const record = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
  return Buffer.concat([header, record]);
}

function subjectOf(options) {
  const wanted = String((options && options.subject) || '').trim();
  if (/^(mailto:|https:)/i.test(wanted)) return wanted;
  return DEFAULT_SUBJECT;
}

/* La firma di ES256 si manda come r||s (64 ottetti), non in DER: se Node la
   dà ancora in DER si converte. */
function joseSignature(value) {
  const sig = Buffer.from(value || []);
  if (sig.length === 64) return sig;
  if (sig.length < 8 || sig[0] !== 0x30) throw new Error('firma non valida');
  let offset = 2;
  if (sig[1] & 0x80) offset += sig[1] & 0x7f;
  if (sig[offset] !== 0x02) throw new Error('firma non valida');
  const rLen = sig[offset + 1];
  const r = sig.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (sig[offset] !== 0x02) throw new Error('firma non valida');
  const sLen = sig[offset + 1];
  const s = sig.subarray(offset + 2, offset + 2 + sLen);
  const out = Buffer.alloc(64);
  r.subarray(Math.max(0, r.length - 32)).copy(out, 32 - Math.min(32, r.length));
  s.subarray(Math.max(0, s.length - 32)).copy(out, 64 - Math.min(32, s.length));
  return out;
}

/* JWT di VAPID (RFC 8292): vale dodici ore, legato all'origine del servizio
   push; il destinatario (sub) è un contatto vero o l'indirizzo del sito. */
function vapidJwt(endpoint, vapidKeys, options) {
  const key = privateKeyOf(vapidKeys);
  if (!key) throw new Error('chiave VAPID non valida');
  let audience;
  try { audience = new URL(String(endpoint || '')).origin; } catch (e) { throw new Error('indirizzo push non valido'); }
  const opts = options || {};
  const now = Number(opts.now) || Date.now();
  const claims = {
    aud: audience,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: subjectOf(opts)
  };
  const head = toB64(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' }), 'utf8'));
  const body = toB64(Buffer.from(JSON.stringify(claims), 'utf8'));
  const input = head + '.' + body;
  const signer = crypto.createSign('SHA256');
  signer.update(input);
  let signature;
  try { signature = signer.sign({ key: key, dsaEncoding: 'ieee-p1363' }); }
  catch (e) { signature = signer.sign(key); }
  return input + '.' + toB64(joseSignature(signature));
}

function vapidHeader(endpoint, vapidKeys, options) {
  return 'vapid t=' + vapidJwt(endpoint, vapidKeys, options) + ', k=' + String(vapidKeys.publicKey || '');
}

/* Invia un messaggio a una sottoscrizione. Non lancia: restituisce
   { ok, status, gone, error }; `gone` dice che il servizio non conosce più
   quella sottoscrizione (404/410) e la riga va tolta. */
async function send(subscription, payload, options) {
  const opts = options || {};
  try {
    const endpoint = allowedEndpoint(subscription && subscription.endpoint);
    if (!endpoint) return { ok: false, status: 0, gone: false, error: 'indirizzo push non ammesso' };
    const body = encrypt(payload, subscription, {});
    const token = vapidHeader(endpoint, opts.vapid, opts);
    const ttl = Math.max(0, Math.min(2419200, Number(opts.ttl) || TTL_SECONDS));
    const sendFetch = typeof opts.fetcher === 'function' ? opts.fetcher : fetch;
    const controller = new AbortController();
    const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
    let response;
    try {
      response = await sendFetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: token,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(body.length),
          TTL: String(ttl)
        },
        body: body,
        redirect: 'error',
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
    const status = Number(response && response.status) || 0;
    if (response && response.ok) return { ok: true, status: status, gone: false, error: '' };
    return {
      ok: false,
      status: status,
      gone: status === 404 || status === 410,
      error: 'Push HTTP ' + status
    };
  } catch (e) {
    const aborted = e && e.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      gone: false,
      error: aborted ? 'servizio push non risponde' : ((e && e.message) || 'servizio push non raggiungibile')
    };
  }
}

/* La sottoscrizione riceve questa notifica? Lo stato dice chi vale ancora:
   una riga staff disattivata, un atleta eliminato o un coach senza
   credenziale non ricevono più avvisi, nemmeno quelli diretti al proprio
   identificativo. Le notifiche del coach (`to: 'coach'`) arrivano anche a
   chi fa il coach con una riga staff attiva. */
function canDeliver(state, row, to) {
  const target = String((row && row.target) || '');
  const wanted = String(to || '');
  if (!target || !wanted) return false;
  const staffRows = Array.isArray(state && state.staff) ? state.staff : [];
  const athletes = Array.isArray(state && state.athletes) ? state.athletes : [];
  function staffRowOf(id) {
    return staffRows.find(function (item) { return item && String(item.id || '') === id; }) || null;
  }
  function accountExists(id) {
    if (id === 'admin') return true;
    if (athletes.some(function (a) { return a && a.id === id; })) return true;
    if (id === 'coach') {
      const legacy = state && state.coachPass;
      if (legacy && legacy.salt && legacy.hash) return true;
    }
    const staff = staffRowOf(id);
    return !!(staff && staff.disabled !== true);
  }
  if (target === wanted) return accountExists(target);
  if (wanted !== 'coach') return false;
  const staff = staffRowOf(target);
  return !!(staff && staff.disabled !== true &&
    ['coach', 'nutricoach', 'admin'].indexOf(String(staff.role || '')) >= 0);
}

/* Invia lo stesso messaggio a tutte le sottoscrizioni di una persona: le
   sottoscrizioni che il servizio non conosce più tornano in `gone`. */
async function sendAll(subscriptions, payload, options) {
  const rows = Array.isArray(subscriptions) ? subscriptions : [];
  const opts = options && typeof options === 'object' ? options : {};
  const onResult = typeof opts.onResult === 'function' ? opts.onResult : null;
  const gone = [];
  let sent = 0;
  let failed = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const result = await send(rows[i], payload, opts);
    if (onResult) {
      try { onResult(rows[i], result); } catch (e) { /* il registro non blocca l'invio */ }
    }
    if (result.ok) sent += 1;
    else if (result.gone) gone.push(String(rows[i].id || ''));
    else failed += 1;
  }
  return { sent: sent, failed: failed, gone: gone };
}

module.exports = {
  TTL_SECONDS: TTL_SECONDS,
  MAX_PLAIN: MAX_PLAIN,
  HOSTS: HOSTS.slice(),
  generateVapid: generateVapid,
  validVapid: validVapid,
  ensureVapid: ensureVapid,
  allowedEndpoint: allowedEndpoint,
  normalizeSubscription: normalizeSubscription,
  encrypt: encrypt,
  vapidJwt: vapidJwt,
  vapidHeader: vapidHeader,
  subjectOf: subjectOf,
  canDeliver: canDeliver,
  send: send,
  sendAll: sendAll
};
