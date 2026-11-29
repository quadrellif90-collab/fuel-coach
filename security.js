'use strict';
const crypto = require('node:crypto');
const access = require('./access');
const vault = require('./secrets');
function migrateCredential(entry) {
  if (!entry) return entry;
  if (!entry.password || !entry.password.salt || !entry.password.hash) entry.password = access.makePassword(entry.code || access.generatePassword(16));
  delete entry.code;
  return entry;
}
function publicAuth(auth) {
  return Object.fromEntries(Object.entries(auth || {}).map(([id, entry]) => [id, { user: entry.user, passwordSet: !!entry.password || entry.passwordSet === true }]));
}
function hash(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function equal(a, b) { return crypto.timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b))); }
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(bytes) {
  let bits = 0, buffer = 0, result = '';
  for (const b of bytes) { buffer = (buffer << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; result += alphabet[(buffer >>> bits) & 31]; } }
  if (bits) result += alphabet[(buffer << (5 - bits)) & 31];
  return result;
}
function decode32(text) {
  let bits = 0, buffer = 0; const result = [];
  for (const c of String(text).toUpperCase().replace(/=|\s/g, '')) {
    const index = alphabet.indexOf(c); if (index < 0) throw new Error('segreto non valido');
    buffer = (buffer << 5) | index; bits += 5;
    if (bits >= 8) { bits -= 8; result.push((buffer >>> bits) & 255); }
  }
  return Buffer.from(result);
}
function totp(secret, counter) {
  const buffer = Buffer.alloc(8); buffer.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', decode32(secret)).update(buffer).digest();
  const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
function checkTotp(secret, code, lastCounter = -1, now = Date.now()) {
  if (!/^\d{6}$/.test(String(code))) return null;
  const counter = Math.floor(now / 30000);
  for (const c of [counter - 1, counter, counter + 1]) if (c >= 0 && c > lastCounter && equal(totp(secret, c), code)) return c;
  return null;
}
function verifyMfa(record, code, env, now) {
  if (!record) return { ok: true };
  const normalized = String(code || '').replace(/[\s-]/g, '');
  if (!normalized) return { ok: false };
  const recovery = (record.recovery || []).find(h => equal(h, hash(normalized)));
  if (recovery) return { ok: true, next: { ...record, recovery: record.recovery.filter(h => h !== recovery) } };
  const secret = vault.open(record.sealedSecret, env);
  if (!secret) return { ok: false };
  const counter = checkTotp(secret, normalized, record.lastCounter, now);
  return counter === null ? { ok: false } : { ok: true, next: { ...record, lastCounter: counter } };
}
function enroll(secret, counter, env) {
  const recoveryCodes = Array.from({ length: 8 }, () => crypto.randomBytes(12).toString('hex'));
  return { record: { sealedSecret: vault.seal(secret, env), lastCounter: counter, recovery: recoveryCodes.map(hash), enabledAt: Date.now() }, recoveryCodes };
}
module.exports = { migrateCredential, publicAuth, hash, equal, base32, totp, checkTotp, verifyMfa, enroll };
