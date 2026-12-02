'use strict';
/* Stato del sistema: i numeri diventano righe con una soglia dichiarata.
   Un servizio facoltativo spento non è un guasto. */

const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../status.js');

const NOW = Date.parse('2026-12-02T12:00:00Z');

function healthy(extra) {
  return Object.assign({
    version: '4.39.0',
    uptimeMinutes: 120,
    lastWorkAt: NOW - 30 * 60000,
    lastBackupAt: NOW - 6 * 3600000,
    storage: { ready: true, configured: true, label: 'Supabase' },
    email: { configured: true, provider: 'resend' },
    quotas: { alarmed: 0, full: 0 },
    clientErrors: 0
  }, extra || {});
}

test('tutto a posto: nessuna segnalazione e stato ok', function () {
  const found = S.build(healthy(), { now: NOW });
  assert.equal(found.state, 'ok');
  assert.equal(found.issues, 0);
  assert.equal(found.rows.length, 8);
  assert.equal(found.rows.filter(function (r) { return r.key === 'archivio'; })[0].state, 'ok');
});

test('l’archivio senza Supabase è «attenzione», non «guasto»', function () {
  const found = S.build(healthy({ storage: { ready: true, configured: false } }), { now: NOW });
  const storage = found.rows.filter(function (r) { return r.key === 'archivio'; })[0];
  assert.equal(storage.state, 'attenzione');
  assert.match(storage.hint, /si perde al riavvio/);
  assert.equal(found.state, 'attenzione');
});

test('il lavoro periodico fermo e la copia vecchia si vedono', function () {
  const found = S.build(healthy({ lastWorkAt: NOW - 5 * 3600000, lastBackupAt: NOW - 72 * 3600000 }), { now: NOW });
  const work = found.rows.filter(function (r) { return r.key === 'lavoro'; })[0];
  const backup = found.rows.filter(function (r) { return r.key === 'backup'; })[0];
  assert.equal(work.state, 'attenzione');
  assert.match(work.value, /5 h fa/);
  assert.equal(backup.state, 'attenzione');
  assert.equal(found.issues >= 2, true);
});

test('una quota al tetto è un guasto, una vicina è attenzione', function () {
  const full = S.build(healthy({ quotas: { alarmed: 1, full: 1 } }), { now: NOW });
  assert.equal(full.rows.filter(function (r) { return r.key === 'quote'; })[0].state, 'guasto');
  assert.equal(full.state, 'guasto');
  const near = S.build(healthy({ quotas: { alarmed: 1, full: 0 } }), { now: NOW });
  assert.equal(near.state, 'attenzione');
});

test('email spenta e archivio mai usato non colorano di rosso, ma si leggono', function () {
  const found = S.build({ version: 'x', email: { configured: false }, storage: { ready: true, configured: true }, quotas: {}, lastWorkAt: 0, lastBackupAt: 0 }, { now: NOW });
  const email = found.rows.filter(function (r) { return r.key === 'email'; })[0];
  assert.equal(email.state, 'spento');
  assert.equal(email.value, 'non configurata');
  assert.equal(found.rows.filter(function (r) { return r.key === 'lavoro'; })[0].value, 'mai eseguito');
  assert.equal(found.state, 'attenzione', 'il lavoro mai eseguito resta da guardare');
  assert.equal(S.build(null, { now: NOW }).rows.length, 8);
});

test('l’età in ore arrotonda e non inventa date', function () {
  assert.equal(S.ageHours(NOW - 90 * 60000, NOW), 2);
  assert.equal(S.ageHours(0, NOW), null);
  assert.equal(S.ageHours(NOW + 3600000, NOW), 0, 'una data nel futuro non diventa negativa');
});
