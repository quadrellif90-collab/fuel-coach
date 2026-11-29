'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../security');
const A = require('../access');
const D = require('../attachment-deletes');
test('migrazione credenziali conserva accesso senza codice o hash pubblici', () => {
 const row = S.migrateCredential({ user: 'atleta', code: 'legacy-pass' });
 assert.ok(A.verifyPassword('legacy-pass', row.password)); assert.equal(row.code, undefined);
 assert.deepEqual(S.publicAuth({ a: row }), { a: { user: 'atleta', passwordSet: true } });
 const before = JSON.stringify(row); S.migrateCredential(row); assert.equal(JSON.stringify(row), before);
});
test('TOTP, replay e recupero monouso', () => {
 const secret = S.base32(Buffer.from('12345678901234567890'));
 assert.equal(S.totp(secret, 1), '287082');
 assert.equal(S.checkTotp(secret, '287082', -1, 59000), 1);
 assert.equal(S.checkTotp(secret, '287082', 1, 59000), null);
 const env = { FC_SECRET_KEY: 'ab'.repeat(32) };
 const made = S.enroll(secret, 1, env);
 assert.ok(!JSON.stringify(made.record).includes(secret));
 const verified = S.verifyMfa(made.record, made.recoveryCodes[0], env);
 assert.equal(verified.ok, true); assert.equal(verified.next.recovery.length, 7);
 assert.equal(S.verifyMfa(verified.next, made.recoveryCodes[0], env).ok, false);
 assert.equal(S.verifyMfa(made.record, '000000', env, 59000).ok, false);
});
test('cancellazioni file: fallimenti conservati, retry idempotente, save fallito non perde lavoro', async () => {
 const state = {}; D.enqueue(state, [{ id: 'a' }, { id: 'b' }, { id: 'a' }]);
 assert.equal(state.attachmentDeletes.length, 2);
 assert.equal(await D.drain(state, async () => true, async m => ({ ok: m.id === 'a' })), 1);
 assert.equal(await D.drain(state, async () => false, async () => ({ ok: true })), 1);
 assert.equal(await D.drain(state, async () => true, async () => ({ ok: true })), 0);
});
test('readiness: errore archivio rende il probe negativo, senza richieste duplicate', async () => {
 let calls=0;const probe=require('../readiness').createProbe(async()=>{calls++;throw Error('storage offline');});
 assert.deepEqual(await Promise.all([probe(),probe(),probe()]),[false,false,false]);assert.equal(calls,1);
 assert.equal(await probe(),false);assert.equal(calls,1);
 const recover=require('../readiness').createProbe(async()=>true);assert.equal(await recover(),true);
});
