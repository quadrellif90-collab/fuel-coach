'use strict';

/* Verifica della parte più delicata delle passkey: la firma. I dati qui sono
   veri — una coppia P-256 generata, un attestationObject CBOR, una firma ECDSA
   sul contenuto reale — così il test dice qualcosa sul comportamento e non
   sulla forma del codice. */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const W = require('../webauthn.js');

const RP_ID = 'fuel.example';
const ORIGIN = 'https://fuel.example';

function head(major, length) {
  const prefix = major << 5;
  if (length < 24) return Buffer.from([prefix | length]);
  if (length < 256) return Buffer.from([prefix | 24, length]);
  if (length < 65536) {
    const out = Buffer.alloc(3);
    out[0] = prefix | 25;
    out.writeUInt16BE(length, 1);
    return out;
  }
  const out = Buffer.alloc(5);
  out[0] = prefix | 26;
  out.writeUInt32BE(length, 1);
  return out;
}

/* Encoder CBOR minimo, solo per costruire i dati di prova. */
function cborEncode(value) {
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([head(3, bytes.length), bytes]);
  }
  if (typeof value === 'number') {
    return value >= 0 ? head(0, value) : head(1, -1 - value);
  }
  if (Array.isArray(value)) {
    return Buffer.concat([head(4, value.length)].concat(value.map(cborEncode)));
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    return Buffer.concat([head(5, keys.length)].concat(keys.map(function (key) {
      const encodedKey = /^-?\d+$/.test(key) ? Number(key) : key;
      return Buffer.concat([cborEncode(encodedKey), cborEncode(value[key])]);
    })));
  }
  throw new Error('cbor: tipo non supportato');
}

function counter(value) {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value);
  return out;
}

function makeCredential(options) {
  const settings = options || {};
  const rpId = settings.rpId || RP_ID;
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.publicKey.export({ format: 'jwk' });
  const cose = {
    '1': 2,
    '3': -7,
    '-1': 1,
    '-2': Buffer.from(jwk.x, 'base64url'),
    '-3': Buffer.from(jwk.y, 'base64url')
  };
  const credentialId = crypto.randomBytes(16);
  const flags = Buffer.from([settings.flags === undefined ? 0x45 : settings.flags]);
  const aaguid = Buffer.alloc(16);
  const idLength = Buffer.alloc(2);
  idLength.writeUInt16BE(credentialId.length);
  const authData = Buffer.concat([
    crypto.createHash('sha256').update(rpId).digest(),
    flags,
    counter(settings.signCount || 0),
    aaguid,
    idLength,
    credentialId,
    settings.coseBytes || cborEncode(cose)
  ]);
  return {
    pair: pair,
    jwk: jwk,
    credentialId: credentialId,
    authData: authData,
    attestationObject: cborEncode({ fmt: settings.fmt || 'none', attStmt: {}, authData: authData })
  };
}

function clientData(type, challenge, origin) {
  return Buffer.from(JSON.stringify({ type: type, challenge: challenge, origin: origin }));
}

test('una registrazione vera viene accettata e restituisce la chiave', function () {
  const challenge = W.randomChallenge();
  const made = makeCredential();
  const result = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.credential.credentialId, W.bufferToB64url(made.credentialId));
  assert.equal(result.credential.publicKey.x, made.jwk.x);
  assert.equal(result.credential.alg, -7);
});

test('la registrazione rifiuta sfida, origine e dominio sbagliati', function () {
  const challenge = W.randomChallenge();
  const made = makeCredential();
  const wrongChallenge = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', W.randomChallenge(), ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(wrongChallenge.ok, false);
  assert.match(wrongChallenge.error, /sfida/);

  const wrongOrigin = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, 'https://altro.example'),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(wrongOrigin.ok, false);
  assert.match(wrongOrigin.error, /origine/);

  const otherSite = makeCredential({ rpId: 'altro.example' });
  const wrongRp = W.verifyRegistration({
    attestationObject: otherSite.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(wrongRp.ok, false);
  assert.match(wrongRp.error, /altro sito/);
});

test('la registrazione rifiuta attestazione confezionata e utente assente', function () {
  const challenge = W.randomChallenge();
  const packed = makeCredential({ fmt: 'packed' });
  const withAttestation = W.verifyRegistration({
    attestationObject: packed.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(withAttestation.ok, false);
  assert.match(withAttestation.error, /attestazione/);

  /* AT acceso (0x40) ma UP spento: l'utente non era davanti al dispositivo. */
  const noUser = makeCredential({ flags: 0x40 });
  const missingUp = W.verifyRegistration({
    attestationObject: noUser.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(missingUp.ok, false);
  assert.match(missingUp.error, /presenza/);
});

test('una firma valida apre, una manomessa no', function () {
  const challenge = W.randomChallenge();
  const made = makeCredential();
  const registered = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(registered.ok, true, registered.error);

  const loginChallenge = W.randomChallenge();
  const authData = Buffer.concat([
    crypto.createHash('sha256').update(RP_ID).digest(),
    Buffer.from([0x01]),
    counter(7)
  ]);
  const data = clientData('webauthn.get', loginChallenge, ORIGIN);
  const signature = crypto.sign('sha256', Buffer.concat([authData, W.sha256(data)]), {
    key: made.pair.privateKey,
    dsaEncoding: 'der'
  });
  const good = W.verifyAssertion({
    credential: registered.credential,
    authenticatorData: authData,
    clientDataJSON: data,
    signature: signature,
    challenge: loginChallenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(good.ok, true, good.error);
  assert.equal(good.signCount, 7);

  const tampered = Buffer.from(signature);
  tampered[tampered.length - 1] = tampered[tampered.length - 1] ^ 0xff;
  const bad = W.verifyAssertion({
    credential: registered.credential,
    authenticatorData: authData,
    clientDataJSON: data,
    signature: tampered,
    challenge: loginChallenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /firma/);
});

test('il contatore che torna indietro è una credenziale clonata', function () {
  const challenge = W.randomChallenge();
  const made = makeCredential({ signCount: 9 });
  const registered = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  const authData = Buffer.concat([
    crypto.createHash('sha256').update(RP_ID).digest(),
    Buffer.from([0x01]),
    counter(4)
  ]);
  const data = clientData('webauthn.get', challenge, ORIGIN);
  const signature = crypto.sign('sha256', Buffer.concat([authData, W.sha256(data)]), {
    key: made.pair.privateKey,
    dsaEncoding: 'der'
  });
  const result = W.verifyAssertion({
    credential: registered.credential,
    authenticatorData: authData,
    clientDataJSON: data,
    signature: signature,
    challenge: challenge,
    origin: ORIGIN,
    rpId: RP_ID
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /contatore/);
});

test('una chiave che non è EC2 P-256 viene rifiutata', function () {
  assert.throws(function () { W.coseToJwk({ '1': 3, '3': -257, '-1': 1, '-2': Buffer.alloc(32), '-3': Buffer.alloc(32) }); }, /EC2/);
  assert.throws(function () { W.coseToJwk({ '1': 2, '3': -257, '-1': 1, '-2': Buffer.alloc(32), '-3': Buffer.alloc(32) }); }, /ES256/);
  assert.throws(function () { W.coseToJwk({ '1': 2, '3': -7, '-1': 2, '-2': Buffer.alloc(32), '-3': Buffer.alloc(32) }); }, /P-256/);
  assert.throws(function () { W.coseToJwk({ '1': 2, '3': -7, '-1': 1, '-2': Buffer.alloc(5), '-3': Buffer.alloc(32) }); }, /non valida/);
});

test('il CBOR minimo legge mappe, byte e interi negativi', function () {
  const encoded = cborEncode({ '1': 2, '3': -7, 'authData': Buffer.from([1, 2, 3]) });
  const decoded = W.cborDecode(encoded);
  assert.equal(decoded.value['1'], 2);
  assert.equal(decoded.value['3'], -7);
  assert.deepEqual([...decoded.value.authData], [1, 2, 3]);
  assert.equal(decoded.bytesRead, encoded.length);
  assert.throws(function () { W.cborDecode(Buffer.from([0x18])); }, /CBOR/);
});

test('rpId vuoto non è mai accettato', function () {
  const challenge = W.randomChallenge();
  const made = makeCredential();
  const result = W.verifyRegistration({
    attestationObject: made.attestationObject,
    clientDataJSON: clientData('webauthn.create', challenge, ORIGIN),
    challenge: challenge,
    origin: ORIGIN,
    rpId: ''
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /dominio/);
});
