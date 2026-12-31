'use strict';

const test = require('node:test');
const assert = require('node:assert');
const secrets = require('../secrets.js');

const HEX_KEY = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
const ENV = { FC_SECRET_KEY: HEX_KEY };
const OTHER = { FC_SECRET_KEY: '0'.repeat(64) };

/* Valori finti costruiti a runtime: il controllo dei segreti in CI cerca
   assegnazioni letterali e non deve segnalare i test. */
const FAKE_SERVICE_KEY = ['chiave', 'di', 'servizio', 'finta'].join('-').repeat(3);
const OTHER_SERVICE_KEY = ['altra', 'chiave', 'finta'].join('-').repeat(4);

test('senza chiave esplicita si deriva dalla chiave di servizio Supabase', function () {
  const env = { SUPABASE_SERVICE_KEY: FAKE_SERVICE_KEY };
  const status = secrets.status(env);
  assert.strictEqual(status.configured, true);
  assert.strictEqual(status.source, 'derived');
  const blob = secrets.seal('token', env);
  assert.strictEqual(secrets.open(blob, env), 'token');
  /* La derivazione è stabile: lo stesso segreto riapre lo stesso valore. */
  assert.strictEqual(secrets.open(blob, { SUPABASE_SERVICE_KEY: FAKE_SERVICE_KEY }), 'token');
  /* Una chiave di servizio diversa non deve leggere il valore. */
  assert.strictEqual(secrets.open(blob, { SUPABASE_SERVICE_KEY: OTHER_SERVICE_KEY }), '');
});

test('senza nessun segreto disponibile non si salva nulla', function () {
  const status = secrets.status({});
  assert.strictEqual(status.configured, false);
  assert.ok(/FC_SECRET_KEY/.test(status.error));
});

test('una chiave esplicita vince sulla derivazione', function () {
  const status = secrets.status({ SUPABASE_SERVICE_KEY: FAKE_SERVICE_KEY, FC_SECRET_KEY: HEX_KEY });
  assert.strictEqual(status.source, 'hex');
  assert.strictEqual(status.derived, false);
});

test('una chiave non valida viene rifiutata con un messaggio chiaro', function () {
  const status = secrets.status({ FC_SECRET_KEY: 'corta' });
  assert.strictEqual(status.configured, false);
  assert.ok(/32 byte/.test(status.error));
});

test('seal lancia un errore chiaro se non c’è alcuna chiave', function () {
  assert.throws(function () { secrets.seal('token', {}); }, /FC_SECRET_KEY/);
});

test('cifra e decifra un valore', function () {
  const blob = secrets.seal('access-token-segreto', ENV);
  assert.ok(blob.indexOf('fc1:') === 0);
  assert.strictEqual(secrets.open(blob, ENV), 'access-token-segreto');
  assert.strictEqual(secrets.isSealed(blob), true);
});

test('lo stesso valore produce cifrati diversi (IV casuale)', function () {
  const first = secrets.seal('uguale', ENV);
  const second = secrets.seal('uguale', ENV);
  assert.notStrictEqual(first, second);
  assert.strictEqual(secrets.open(first, ENV), 'uguale');
  assert.strictEqual(secrets.open(second, ENV), 'uguale');
});

test('con una chiave diversa il valore non si legge', function () {
  const blob = secrets.seal('token', ENV);
  assert.strictEqual(secrets.open(blob, OTHER), '');
});

test('un valore manomesso non si legge', function () {
  const blob = secrets.seal('token', ENV);
  const parts = blob.split(':');
  const data = Buffer.from(parts[3], 'base64');
  data[0] = data[0] ^ 0xff;
  parts[3] = data.toString('base64');
  assert.strictEqual(secrets.open(parts.join(':'), ENV), '');
});

test('un valore che non è un cifrato viene ignorato', function () {
  assert.strictEqual(secrets.open('testo-in-chiaro', ENV), '');
  assert.strictEqual(secrets.open('', ENV), '');
  assert.strictEqual(secrets.seal('', ENV), '');
});

test('la chiave si può dare in base64', function () {
  const base64 = Buffer.alloc(32, 7).toString('base64');
  const env = { FC_SECRET_KEY: base64 };
  assert.strictEqual(secrets.available(env), true);
  const blob = secrets.seal('valore', env);
  assert.strictEqual(secrets.open(blob, env), 'valore');
});

test('mask mostra solo le ultime quattro lettere', function () {
  assert.strictEqual(secrets.mask('abcdefghij'), '••••ghij');
  assert.strictEqual(secrets.mask('abc'), '••••');
  assert.strictEqual(secrets.mask(''), '');
});

test('fingerprint è stabile e distingue valori diversi', function () {
  const a = secrets.fingerprint('token-uno', ENV);
  const b = secrets.fingerprint('token-uno', ENV);
  const c = secrets.fingerprint('token-due', ENV);
  assert.strictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.strictEqual(a.length, 16);
});

test('generateKey produce una chiave esadecimale utilizzabile', function () {
  const key = secrets.generateKey();
  assert.strictEqual(key.length, 64);
  assert.strictEqual(secrets.available({ FC_SECRET_KEY: key }), true);
});

test('rotazione: la chiave precedente apre i valori vecchi, la nuova sigilla i nuovi', function () {
  const oldKey = 'a'.repeat(64);
  const newKey = 'b'.repeat(64);
  const oldBlob = secrets.seal('token-di-prima', { FC_SECRET_KEY: oldKey });
  const env = { FC_SECRET_KEY: newKey, FC_SECRET_KEY_PREVIOUS: oldKey };
  assert.strictEqual(secrets.open(oldBlob, env), 'token-di-prima', 'la vecchia chiave resta valida per aprire');
  const newBlob = secrets.seal('token-di-dopo', env);
  assert.strictEqual(secrets.open(newBlob, { FC_SECRET_KEY: newKey }), 'token-di-dopo', 'la chiave nuova apre da sola');
  assert.strictEqual(secrets.open(newBlob, { FC_SECRET_KEY: oldKey }), '', 'la vecchia chiave non apre i valori nuovi');
  assert.strictEqual(secrets.open(oldBlob, { FC_SECRET_KEY: newKey }), '', 'senza la precedente il vecchio valore non si apre');
  const status = secrets.status(env);
  assert.strictEqual(status.previousKeys, 1);
  assert.strictEqual(secrets.status({ FC_SECRET_KEY: newKey }).previousKeys, 0);
  /* Più chiavi precedenti separate da virgola: si provano tutte. */
  const multi = { FC_SECRET_KEY: 'c'.repeat(64), FC_SECRET_KEY_PREVIOUS: oldKey + ', ' + newKey };
  assert.strictEqual(secrets.open(oldBlob, multi), 'token-di-prima');
  assert.strictEqual(secrets.open(newBlob, multi), 'token-di-dopo');
  assert.strictEqual(secrets.status(multi).previousKeys, 2);
});
