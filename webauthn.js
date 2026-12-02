'use strict';

/* Verifica WebAuthn (passkey) senza dipendenze esterne: CBOR minimo per
   l'attestation, dati di autenticazione, chiave COSE convertita in JWK e firma
   ECDSA P-256 verificata con `node:crypto`.

   Cosa accetta e cosa rifiuta, per scelta e non per caso:
   - solo attestazione `none` (la richiediamo noi: nessun dato del produttore);
   - solo chiavi EC2 su P-256 con ES256, che è quello che usano le passkey;
   - origine e `rpId` devono essere quelli del servizio, altrimenti la
     credenziale di un altro sito potrebbe essere presentata qui;
   - il contatore di firma non deve mai tornare indietro (credenziale clonata);
   - il flag UP (utente presente) è obbligatorio, UV è preferito ma non imposto.

   La logica è pura: nessuna rete, nessun archivio. I test costruiscono una
   credenziale vera con `crypto.generateKeyPairSync` e la verificano qui. */

const crypto = require('node:crypto');

const RP_NAME = 'Fuel Coach';
const AT_FLAG = 0x40;
const UV_FLAG = 0x04;
const UP_FLAG = 0x01;

/* ---------------- base64url ---------------- */

/**
 * Converte byte in testo base64url, il formato che il browser usa per gli
 * identificativi delle credenziali.
 * @param {Buffer|Uint8Array} buffer byte da convertire
 * @returns {string} testo base64url senza riempimento
 */
function bufferToB64url(buffer) {
  return Buffer.from(buffer).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Converte testo base64url in byte, tollerando il riempimento mancante.
 * @param {string} value testo base64url
 * @returns {Buffer} i byte decodificati
 */
function b64urlToBuffer(value) {
  const text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = text + '='.repeat((4 - (text.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

/**
 * Accetta sia byte sia testo base64url e restituisce sempre byte.
 * @param {Buffer|string|{type: string, data: number[]}} value il dato grezzo
 * @returns {Buffer} i byte
 */
function asBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value && typeof value === 'object' && value.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data);
  return b64urlToBuffer(value);
}

/**
 * Impronta SHA-256, usata per `rpIdHash` e per la firma del `clientDataJSON`.
 * @param {Buffer|string} data contenuto da improntare
 * @returns {Buffer} 32 byte
 */
function sha256(data) {
  return crypto.createHash('sha256').update(data).digest();
}

/**
 * Sfida nuova: 32 byte casuali. Il server la genera e la ricorda; il browser
 * la firma e non può inventarla.
 * @returns {string} base64url
 */
function randomChallenge() {
  return bufferToB64url(crypto.randomBytes(32));
}

/**
 * Confronto a tempo costante fra due testi.
 * @param {string} a primo testo
 * @param {string} b secondo testo
 * @returns {boolean} vero se identici
 */
function sameText(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/* ---------------- CBOR minimo ---------------- */

/**
 * Legge il CBOR minimo che serve a WebAuthn: interi, byte string, testo,
 * elenchi e mappe. I tag non compaiono con attestazione `none`, e un tipo
 * sconosciuto è un rifiuto, non un'ipotesi.
 * @param {Buffer|Uint8Array} input dati CBOR
 * @returns {{value: *, bytesRead: number}} valore decodificato e byte consumati
 * @throws {Error} se i dati sono troncati o di un tipo non supportato
 */
function cborDecode(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input);
  let offset = 0;

  function need(bytes) {
    if (offset + bytes > buffer.length) throw new Error('CBOR: dati troncati');
  }

  function lengthOf(info) {
    if (info < 24) return info;
    if (info === 24) { need(1); const value = buffer.readUInt8(offset); offset += 1; return value; }
    if (info === 25) { need(2); const value = buffer.readUInt16BE(offset); offset += 2; return value; }
    if (info === 26) { need(4); const value = buffer.readUInt32BE(offset); offset += 4; return value; }
    if (info === 27) { need(8); const value = Number(buffer.readBigUInt64BE(offset)); offset += 8; return value; }
    throw new Error('CBOR: lunghezza non valida');
  }

  function readItem() {
    if (offset >= buffer.length) throw new Error('CBOR: dati troncati');
    const first = buffer.readUInt8(offset);
    offset += 1;
    const major = first >> 5;
    const info = first & 0x1f;
    if (major === 0) return lengthOf(info);
    if (major === 1) return -1 - lengthOf(info);
    if (major === 2 || major === 3) {
      const length = lengthOf(info);
      const slice = buffer.slice(offset, offset + length);
      if (slice.length !== length) throw new Error('CBOR: dati troncati');
      offset += length;
      return major === 2 ? slice : slice.toString('utf8');
    }
    if (major === 4) {
      const length = lengthOf(info);
      const out = [];
      for (let i = 0; i < length; i += 1) out.push(readItem());
      return out;
    }
    if (major === 5) {
      const length = lengthOf(info);
      const out = {};
      for (let i = 0; i < length; i += 1) {
        const key = readItem();
        out[String(key)] = readItem();
      }
      return out;
    }
    if (major === 7) {
      if (info === 20) return false;
      if (info === 21) return true;
      if (info === 22) return null;
      if (info === 23) return undefined;
      throw new Error('CBOR: valore non supportato');
    }
    throw new Error('CBOR: tipo non supportato');
  }

  const value = readItem();
  return { value: value, bytesRead: offset };
}

/* ---------------- dati di autenticazione ---------------- */

/**
 * Legge i dati di autenticazione (WebAuthn §6.1): rpIdHash(32) · flags(1) ·
 * signCount(4) e, se il flag AT è acceso, aaguid(16) · idLen(2) · credenziale ·
 * chiave COSE.
 * @param {Buffer|Uint8Array|string} input i byte, o il loro base64url
 * @returns {{rpIdHash: Buffer, flags: number, up: boolean, uv: boolean, at: boolean, signCount: number, credentialId: Buffer|null, cose: object|null}} dati letti
 * @throws {Error} se i dati sono troppo corti o la chiave manca
 */
function parseAuthData(input) {
  const buffer = asBuffer(input);
  if (buffer.length < 37) throw new Error('dati di autenticazione troppo corti');
  const flags = buffer.readUInt8(32);
  const out = {
    rpIdHash: buffer.slice(0, 32),
    flags: flags,
    up: !!(flags & UP_FLAG),
    uv: !!(flags & UV_FLAG),
    at: !!(flags & AT_FLAG),
    signCount: buffer.readUInt32BE(33),
    credentialId: null,
    cose: null
  };
  if (!out.at) return out;
  let offset = 37;
  if (buffer.length < offset + 18) throw new Error('chiave pubblica assente');
  offset += 16;
  const idLength = buffer.readUInt16BE(offset);
  offset += 2;
  if (idLength < 1 || idLength > 255) throw new Error('identificativo credenziale non valido');
  if (buffer.length < offset + idLength) throw new Error('identificativo credenziale troncato');
  out.credentialId = buffer.slice(offset, offset + idLength);
  offset += idLength;
  const decoded = cborDecode(buffer.slice(offset));
  out.cose = decoded.value;
  return out;
}

/**
 * Converte una chiave COSE (EC2) nel JWK che Node importa senza conversioni a
 * mano. Solo P-256 con ES256: è quello che usano le passkey.
 * @param {object} cose mappa CBOR della chiave
 * @returns {{kty: string, crv: string, x: string, y: string}} chiave in JWK
 * @throws {Error} se il tipo, l'algoritmo o la curva non sono quelli attesi
 */
function coseToJwk(cose) {
  const map = cose || {};
  if (Number(map['1']) !== 2) throw new Error('tipo di chiave non supportato: serve EC2');
  if (Number(map['3']) !== -7) throw new Error('algoritmo non supportato: serve ES256');
  if (Number(map['-1']) !== 1) throw new Error('curva non supportata: serve P-256');
  const x = map['-2'];
  const y = map['-3'];
  if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) {
    throw new Error('chiave pubblica non valida');
  }
  return { kty: 'EC', crv: 'P-256', x: bufferToB64url(x), y: bufferToB64url(y) };
}

/* ---------------- controlli comuni ---------------- */

/**
 * Verifica che la credenziale appartenga a questo servizio: l'impronta del
 * dominio nei dati deve essere quella del `rpId` atteso.
 * @param {Buffer} rpIdHash impronta presente nei dati di autenticazione
 * @param {string} rpId dominio del servizio (per esempio `fuel.example`)
 * @returns {{ok: boolean, error?: string}} esito
 */
function checkRpId(rpIdHash, rpId) {
  const wanted = String(rpId || '').trim().toLowerCase();
  if (!wanted) return { ok: false, error: 'dominio del servizio non riconosciuto' };
  const expected = sha256(Buffer.from(wanted, 'utf8'));
  if (!Buffer.isBuffer(rpIdHash) || rpIdHash.length !== 32 || !crypto.timingSafeEqual(rpIdHash, expected)) {
    return { ok: false, error: 'credenziale di un altro sito' };
  }
  return { ok: true };
}

/**
 * Controlla il `clientDataJSON`: tipo di operazione, sfida emessa da noi e
 * origine che ha chiesto la firma. Senza questi tre, una credenziale di un
 * altro sito potrebbe essere presentata qui.
 * @param {Buffer|string} clientDataJSON dati del browser, in byte o base64url
 * @param {string} expectedType `webauthn.create` oppure `webauthn.get`
 * @param {string} challenge la sfida emessa dal server
 * @param {string} origin indirizzo pubblico atteso
 * @returns {{ok: boolean, error?: string, data?: object, raw?: Buffer}} esito e dati letti
 */
function checkClientData(clientDataJSON, expectedType, challenge, origin) {
  let raw;
  try { raw = asBuffer(clientDataJSON); } catch (e) { return { ok: false, error: 'dati del browser illeggibili' }; }
  let data;
  try { data = JSON.parse(raw.toString('utf8')); } catch (e) { return { ok: false, error: 'dati del browser illeggibili' }; }
  if (!data || typeof data !== 'object') return { ok: false, error: 'dati del browser illeggibili' };
  if (String(data.type || '') !== expectedType) return { ok: false, error: 'tipo di operazione non valido' };
  const presented = String(data.challenge || '');
  const wanted = String(challenge || '');
  const same = sameText(presented, wanted) ||
    (presented && wanted && sameText(bufferToB64url(b64urlToBuffer(presented)), bufferToB64url(b64urlToBuffer(wanted))));
  if (!same) return { ok: false, error: 'sfida non corrispondente' };
  const expectedOrigin = String(origin || '').replace(/\/+$/, '');
  if (expectedOrigin) {
    const got = String(data.origin || '').replace(/\/+$/, '');
    if (got !== expectedOrigin) return { ok: false, error: 'origine non corrispondente' };
  }
  return { ok: true, data: data, raw: raw };
}

/* ---------------- registrazione ---------------- */

/**
 * Verifica una registrazione: attestazione `none`, utente presente, dominio
 * giusto, chiave EC2 P-256. La credenziale si salva solo con `ok: true`.
 * @param {{attestationObject: (Buffer|string), clientDataJSON: (Buffer|string), challenge: string, origin: string, rpId: string}} input dati del browser e attese del server
 * @returns {{ok: boolean, error?: string, credential?: {credentialId: string, publicKey: object, alg: number, signCount: number, userVerified: boolean}}} esito
 */
function verifyRegistration(input) {
  const options = input || {};
  const challenge = String(options.challenge || '');
  if (!challenge) return { ok: false, error: 'sfida mancante' };
  const client = checkClientData(options.clientDataJSON, 'webauthn.create', challenge, options.origin);
  if (!client.ok) return client;

  let attestation;
  try { attestation = cborDecode(asBuffer(options.attestationObject)).value; } catch (e) {
    return { ok: false, error: 'attestation illeggibile' };
  }
  if (!attestation || typeof attestation !== 'object') return { ok: false, error: 'attestation illeggibile' };
  const fmt = String(attestation.fmt || '');
  if (fmt !== 'none' && fmt !== '') {
    return { ok: false, error: 'attestazione non richiesta (' + fmt + '): ripeti senza attestazione' };
  }
  const authData = attestation.authData;
  if (!Buffer.isBuffer(authData)) return { ok: false, error: 'dati di autenticazione mancanti' };

  let parsed;
  try { parsed = parseAuthData(authData); } catch (e) { return { ok: false, error: e.message }; }
  if (!parsed.up) return { ok: false, error: 'presenza dell’utente non verificata' };
  if (!parsed.credentialId) return { ok: false, error: 'identificativo credenziale assente' };
  const domain = checkRpId(parsed.rpIdHash, options.rpId);
  if (!domain.ok) return domain;

  let jwk;
  try { jwk = coseToJwk(parsed.cose); } catch (e) { return { ok: false, error: e.message }; }
  return {
    ok: true,
    credential: {
      credentialId: bufferToB64url(parsed.credentialId),
      publicKey: jwk,
      alg: -7,
      signCount: parsed.signCount,
      userVerified: parsed.uv
    }
  };
}

/* ---------------- accesso ---------------- */

/**
 * Verifica un accesso: la firma copre `authenticatorData · SHA256(clientDataJSON)`
 * e il contatore non deve tornare indietro (credenziale clonata).
 * @param {{credential: {publicKey: object, signCount: number}, authenticatorData: (Buffer|string), clientDataJSON: (Buffer|string), signature: (Buffer|string), challenge: string, origin: string, rpId: string}} input dati del browser e credenziale salvata
 * @returns {{ok: boolean, error?: string, signCount?: number, userVerified?: boolean}} esito
 */
function verifyAssertion(input) {
  const options = input || {};
  const credential = options.credential || {};
  if (!credential.publicKey) return { ok: false, error: 'credenziale sconosciuta' };
  const challenge = String(options.challenge || '');
  if (!challenge) return { ok: false, error: 'sfida mancante' };
  const client = checkClientData(options.clientDataJSON, 'webauthn.get', challenge, options.origin);
  if (!client.ok) return client;

  let authData;
  let parsed;
  try {
    authData = asBuffer(options.authenticatorData);
    parsed = parseAuthData(authData);
  } catch (e) { return { ok: false, error: e.message }; }
  if (!parsed.up) return { ok: false, error: 'presenza dell’utente non verificata' };
  const domain = checkRpId(parsed.rpIdHash, options.rpId);
  if (!domain.ok) return domain;

  const stored = Number(credential.signCount) || 0;
  if (stored > 0 && parsed.signCount > 0 && parsed.signCount <= stored) {
    return { ok: false, error: 'contatore di firma non crescente: credenziale forse clonata' };
  }

  let key;
  try { key = crypto.createPublicKey({ key: credential.publicKey, format: 'jwk' }); } catch (e) {
    return { ok: false, error: 'chiave pubblica illeggibile' };
  }
  const signed = Buffer.concat([authData, sha256(client.raw)]);
  let good = false;
  try {
    good = crypto.verify('sha256', signed, { key: key, dsaEncoding: 'der' }, asBuffer(options.signature));
  } catch (e) { good = false; }
  if (!good) return { ok: false, error: 'firma non valida' };
  return { ok: true, signCount: parsed.signCount, userVerified: parsed.uv };
}

module.exports = {
  RP_NAME,
  bufferToB64url,
  b64urlToBuffer,
  randomChallenge,
  sha256,
  cborDecode,
  parseAuthData,
  coseToJwk,
  checkRpId,
  checkClientData,
  verifyRegistration,
  verifyAssertion
};
