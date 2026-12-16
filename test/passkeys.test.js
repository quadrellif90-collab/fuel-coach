'use strict';

/* Passkey: registrazione, accesso e rimozione passando per la rotta vera, con
   una credenziale vera. Il finto contesto fa quello che fa il server: legge il
   corpo, salva, registra nel registro e crea la sessione. */

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const passkeys = require('../routes/passkeys.js');
const W = require('../webauthn.js');

const RP_ID = 'fuel.example';
const ORIGIN = 'https://fuel.example';

function head(major, length) {
  const prefix = major << 5;
  if (length < 24) return Buffer.from([prefix | length]);
  if (length < 256) return Buffer.from([prefix | 24, length]);
  if (length < 65536) { const out = Buffer.alloc(3); out[0] = prefix | 25; out.writeUInt16BE(length, 1); return out; }
  const out = Buffer.alloc(5); out[0] = prefix | 26; out.writeUInt32BE(length, 1); return out;
}

function cborEncode(value) {
  if (Buffer.isBuffer(value)) return Buffer.concat([head(2, value.length), value]);
  if (typeof value === 'string') { const bytes = Buffer.from(value, 'utf8'); return Buffer.concat([head(3, bytes.length), bytes]); }
  if (typeof value === 'number') return value >= 0 ? head(0, value) : head(1, -1 - value);
  if (Array.isArray(value)) return Buffer.concat([head(4, value.length)].concat(value.map(cborEncode)));
  if (value && typeof value === 'object') {
    const keys = Object.keys(value);
    return Buffer.concat([head(5, keys.length)].concat(keys.map(function (key) {
      const encoded = /^-?\d+$/.test(key) ? Number(key) : key;
      return Buffer.concat([cborEncode(encoded), cborEncode(value[key])]);
    })));
  }
  throw new Error('cbor: tipo non supportato');
}

function u32(value) { const out = Buffer.alloc(4); out.writeUInt32BE(value); return out; }

function makeCredential() {
  const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = pair.publicKey.export({ format: 'jwk' });
  const cose = { '1': 2, '3': -7, '-1': 1, '-2': Buffer.from(jwk.x, 'base64url'), '-3': Buffer.from(jwk.y, 'base64url') };
  const credentialId = crypto.randomBytes(16);
  const idLength = Buffer.alloc(2);
  idLength.writeUInt16BE(credentialId.length);
  return { pair: pair, credentialId: credentialId, cose: cose, idLength: idLength };
}

function attestationFor(made, challenge, signCount) {
  const authData = Buffer.concat([
    crypto.createHash('sha256').update(RP_ID).digest(),
    Buffer.from([0x45]),
    u32(signCount || 0),
    Buffer.alloc(16),
    made.idLength,
    made.credentialId,
    cborEncode(made.cose)
  ]);
  return {
    attestationObject: cborEncode({ fmt: 'none', attStmt: {}, authData: authData }),
    clientDataJSON: Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: challenge, origin: ORIGIN }))
  };
}

function assertionFor(made, challenge, signCount) {
  const authData = Buffer.concat([
    crypto.createHash('sha256').update(RP_ID).digest(),
    Buffer.from([0x01]),
    u32(signCount)
  ]);
  const clientDataJSON = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: challenge, origin: ORIGIN }));
  const signature = crypto.sign('sha256', Buffer.concat([authData, W.sha256(clientDataJSON)]), {
    key: made.pair.privateKey,
    dsaEncoding: 'der'
  });
  return { authenticatorData: authData, clientDataJSON: clientDataJSON, signature: signature };
}

function harness(overrides) {
  const capture = { code: 0, body: null, audits: [], sessions: [], failures: 0, saved: 0 };
  const state = { passkeys: [] };
  const staff = { id: 'st_1', user: 'francesco', name: 'Francesco', role: 'coach', disabled: false };
  const ctx = Object.assign({
    req: { method: 'GET', headers: { host: 'fuel.example' } },
    res: { setHeader: function () {} },
    sess: { hash: 'hash-a', role: 'coach', staffId: 'st_1' },
    pathname: '/api/passkeys',
    params: new Map(),
    state: state,
    role: 'coach',
    selfId: '',
    isStaff: true,
    ready: true,
    identity: 'staff:st_1',
    origin: ORIGIN,
    settings: {},
    staff: staff,
    body: async function () { return {}; },
    save: async function () { capture.saved += 1; return true; },
    audit: function (action, target, extra) { capture.audits.push({ action: action, target: target, extra: extra }); },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; },
    checkOwnPassword: function (password) { return password === 'giusta'; },
    findStaff: function (user) { return user === 'francesco' ? staff : null; },
    findStaffById: function (id) { return id === 'st_1' ? staff : null; },
    startSession: function (req, res, found) { capture.sessions.push(found); return true; },
    loginGuard: {
      blocked: function () { return 0; },
      fail: function () { capture.failures += 1; },
      clear: function () {}
    }
  }, overrides || {});
  return { ctx: ctx, capture: capture, state: state, staff: staff };
}

async function enrol(box, made, label) {
  const options = harness.call(null, {});
  /* Stesso contesto della registrazione, corpo diverso per ogni chiamata. */
  box.ctx.pathname = '/api/passkeys/options';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return { password: 'giusta' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 200, JSON.stringify(box.capture.body));
  const challenge = box.capture.body.challenge;
  const built = attestationFor(made, challenge, 0);

  box.ctx.pathname = '/api/passkeys/register';
  box.ctx.body = async function () {
    return { attestationObject: built.attestationObject, clientDataJSON: built.clientDataJSON, label: label || 'iPhone' };
  };
  await passkeys.handle(box.ctx);
  return challenge;
}

test('registrazione: la credenziale si salva solo con una firma valida', async function () {
  const box = harness();
  const made = makeCredential();
  await enrol(box, made, 'iPhone di Francesco');
  assert.equal(box.capture.code, 200, JSON.stringify(box.capture.body));
  assert.equal(box.state.passkeys.length, 1);
  assert.equal(box.state.passkeys[0].target, 'staff:st_1');
  assert.equal(box.state.passkeys[0].label, 'iPhone di Francesco');
  assert.equal(box.state.passkeys[0].staffId, 'st_1');
  assert.equal(W.bufferToB64url(made.credentialId), box.state.passkeys[0].credentialId);
  assert.ok(box.capture.audits.some(function (row) { return row.action === 'passkey.add'; }));
});

test('registrazione: serve la password e serve una sfida aperta', async function () {
  const box = harness();
  const made = makeCredential();
  box.ctx.pathname = '/api/passkeys/options';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return { password: 'sbagliata' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 403);

  box.ctx.pathname = '/api/passkeys/register';
  box.ctx.body = async function () { return { attestationObject: 'x', clientDataJSON: 'y' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 409);
  assert.equal(box.state.passkeys.length, 0);

  const other = harness({ sess: { hash: 'hash-b', role: 'coach', staffId: 'st_1' } });
  const built = attestationFor(made, W.randomChallenge(), 0);
  other.ctx.pathname = '/api/passkeys/register';
  other.ctx.req.method = 'POST';
  other.ctx.body = async function () { return { attestationObject: built.attestationObject, clientDataJSON: built.clientDataJSON }; };
  await passkeys.handle(other.ctx);
  assert.equal(other.capture.code, 409, 'una sfida mai emessa non vale');
});

test('accesso: la passkey apre la sessione e il contatore avanza', async function () {
  const box = harness();
  const made = makeCredential();
  await enrol(box, made);

  box.ctx.sess = null;
  box.ctx.role = '';
  box.ctx.isStaff = false;
  box.ctx.pathname = '/api/passkeys/login/options';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return { user: 'francesco' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 200);
  assert.equal(box.capture.body.allowCredentials.length, 1);
  const challenge = box.capture.body.challenge;

  const proof = assertionFor(made, challenge, 1);
  box.ctx.pathname = '/api/passkeys/login';
  box.ctx.body = async function () {
    return {
      challenge: challenge,
      credentialId: W.bufferToB64url(made.credentialId),
      authenticatorData: proof.authenticatorData,
      clientDataJSON: proof.clientDataJSON,
      signature: proof.signature
    };
  };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.sessions.length, 1);
  assert.equal(box.capture.sessions[0].role, 'coach');
  assert.equal(box.capture.sessions[0].staffId, 'st_1');
  assert.equal(box.state.passkeys[0].signCount, 1);
  assert.ok(box.state.passkeys[0].lastUsed > 0);
});

test('accesso: una sfida scaduta o una firma sbagliata non aprono', async function () {
  const box = harness();
  const made = makeCredential();
  await enrol(box, made);

  box.ctx.sess = null;
  box.ctx.role = '';
  box.ctx.isStaff = false;
  box.ctx.pathname = '/api/passkeys/login/options';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return {}; };
  await passkeys.handle(box.ctx);
  const challenge = box.capture.body.challenge;

  box.ctx.pathname = '/api/passkeys/login';
  box.ctx.body = async function () { return { challenge: 'mai-emessa', credentialId: 'x' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 409);

  const proof = assertionFor(made, challenge, 3);
  const broken = Buffer.from(proof.signature);
  broken[broken.length - 1] = broken[broken.length - 1] ^ 0xff;
  box.ctx.body = async function () {
    return {
      challenge: challenge,
      credentialId: W.bufferToB64url(made.credentialId),
      authenticatorData: proof.authenticatorData,
      clientDataJSON: proof.clientDataJSON,
      signature: broken
    };
  };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 401);
  assert.equal(box.capture.sessions.length, 0);
  assert.equal(box.capture.failures, 1);
});

test('accesso: una credenziale sconosciuta non dice se l’account esiste', async function () {
  const box = harness();
  box.ctx.sess = null;
  box.ctx.role = '';
  box.ctx.isStaff = false;
  box.ctx.pathname = '/api/passkeys/login/options';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return { user: 'sconosciuto' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 200);
  assert.deepEqual(box.capture.body.allowCredentials, []);
});

test('rimozione: serve la password, e toglie solo la propria', async function () {
  const box = harness();
  await enrol(box, makeCredential());
  const id = box.state.passkeys[0].id;

  box.ctx.pathname = '/api/passkeys/remove';
  box.ctx.req.method = 'POST';
  box.ctx.body = async function () { return { id: id, password: 'sbagliata' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 403);
  assert.equal(box.state.passkeys.length, 1);

  const alien = harness();
  await enrol(alien, makeCredential());
  const foreignId = alien.state.passkeys[0].id;
  box.ctx.body = async function () { return { id: foreignId, password: 'giusta' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 404, 'una passkey di un altro account non si tocca');

  box.ctx.body = async function () { return { id: id, password: 'giusta' }; };
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 200);
  assert.equal(box.state.passkeys.length, 0);
  assert.ok(box.capture.audits.some(function (row) { return row.action === 'passkey.remove'; }));
});

test('l’elenco mostra solo le proprie e non il materiale della credenziale', async function () {
  const box = harness();
  await enrol(box, makeCredential());
  box.ctx.pathname = '/api/passkeys';
  box.ctx.req.method = 'GET';
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 200);
  assert.equal(box.capture.body.credentials.length, 1);
  const row = box.capture.body.credentials[0];
  assert.deepEqual(Object.keys(row).sort(), ['created', 'id', 'label', 'lastUsed']);
  assert.equal(box.capture.body.rpId, RP_ID);
});

test('un atleta non gestisce passkey', async function () {
  const box = harness({ sess: { hash: 'hash-c', role: 'atleta', athleteId: 'a_1' }, role: 'atleta', isStaff: false });
  box.ctx.pathname = '/api/passkeys';
  await passkeys.handle(box.ctx);
  assert.equal(box.capture.code, 403);
});

test('una rotta che non esiste non viene presa in carico', async function () {
  const box = harness();
  box.ctx.pathname = '/api/passkeys/inesistente';
  const handled = await passkeys.handle(box.ctx);
  assert.equal(handled, true);
  assert.equal(box.capture.code, 405);

  const other = harness();
  other.ctx.pathname = '/api/altro';
  assert.equal(await passkeys.handle(other.ctx), false);
});

test('SEC-01: demozione, disattivazione, rimozione e credenziale scollegata non emettono il vecchio ruolo', async function () {
  const box = harness();
  const made = makeCredential();
  await enrol(box, made);
  assert.equal(box.state.passkeys[0].role, 'coach', 'alla registrazione era coach');

  async function attemptLogin(signCount) {
    box.ctx.sess = null;
    box.ctx.role = '';
    box.ctx.isStaff = false;
    box.ctx.pathname = '/api/passkeys/login/options';
    box.ctx.req.method = 'POST';
    box.ctx.body = async function () { return { user: 'francesco' }; };
    await passkeys.handle(box.ctx);
    const challenge = box.capture.body.challenge;
    const proof = assertionFor(made, challenge, signCount);
    box.ctx.pathname = '/api/passkeys/login';
    box.ctx.body = async function () {
      return {
        challenge: challenge,
        credentialId: W.bufferToB64url(made.credentialId),
        authenticatorData: proof.authenticatorData,
        clientDataJSON: proof.clientDataJSON,
        signature: proof.signature
      };
    };
    await passkeys.handle(box.ctx);
  }

  /* Demosso a nutrizionista dopo la registrazione: la sessione porta il
     ruolo corrente, non quello salvato nella credenziale. */
  box.staff.role = 'nutrizionista';
  await attemptLogin(1);
  assert.equal(box.capture.sessions.length, 1);
  assert.equal(box.capture.sessions[0].role, 'nutrizionista', 'mai il vecchio ruolo coach');
  assert.equal(box.capture.sessions[0].staffId, 'st_1');

  /* Disattivato: la stessa passkey non apre più. */
  box.staff.disabled = true;
  await attemptLogin(2);
  assert.equal(box.capture.code, 403);
  assert.equal(box.capture.sessions.length, 1, 'nessuna nuova sessione');

  /* Rimosso dall'elenco staff: idem, anche chiamando il login diretto. */
  box.staff.disabled = false;
  box.ctx.findStaffById = function () { return null; };
  await attemptLogin(3);
  assert.equal(box.capture.code, 403);
  assert.equal(box.capture.sessions.length, 1);

  /* Credenziale senza account personale e ruolo non storico: scollegata da
     ogni account verificabile, si rifiuta. */
  box.ctx.findStaffById = function (id) { return id === 'st_1' ? box.staff : null; };
  box.state.passkeys[0].staffId = '';
  box.state.passkeys[0].target = 'nutrizionista';
  box.state.passkeys[0].role = 'nutrizionista';
  await attemptLogin(4);
  assert.equal(box.capture.code, 403);
  assert.equal(box.capture.sessions.length, 1);
});
