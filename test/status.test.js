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
    email: { configured: true, provider: 'resend', verified: true },
    quotas: { alarmed: 0, full: 0 },
    crypto: { configured: true, sealed: 12 },
    memory: { rssMb: 48.2, heapUsedMb: 14.6, thresholdMb: 256, over: false, warning: '' },
    clientErrors: 0
  }, extra || {});
}

test('provider su richiesta: allineamento e dominio verificati senza esporre la chiave', async () => {
  const sha='a'.repeat(40);
  const pending={env:{RENDER:'true',RENDER_GIT_COMMIT:sha,RENDER_GIT_REPO_SLUG:'quadrellif90-collab/fuel-coach'},
    version:'5.67.0',storage:{configured:true,ready:true},
    mail:{name:'resend',key:'fixture-api-key',from:'Fuel Coach <test@example.test>'}};
  const local=await S.providers(pending, () => assert.fail('Nessuna chiamata implicita'));
  assert.equal(local.find(r=>r.key==='github').value,'Confronto da eseguire');
  const fetcher=async url => {
    if(url.startsWith('https://api.github.com/')) return {ok:true,json:async()=>({object:{sha}})};
    assert.equal(url,'https://api.resend.com/domains');
    return {ok:true,json:async()=>({data:[{name:'example.test',status:'verified'}]})};
  };
  const result=await S.providers({...pending,verify:true},fetcher);
  assert.deepEqual(result.map(r=>r.state),['ok','ok','ok','ok','spento']);
  assert.equal(JSON.stringify(result).includes(pending.mail.key),false);
  const denied=await S.providers({...pending,verify:true},async()=>({ok:false,status:403}));
  assert.equal(denied.find(r=>r.key==='resend').value,'Elenco domini non accessibile');
});

test('tutto a posto: nessuna segnalazione e stato ok', function () {
  const found = S.build(healthy(), { now: NOW });
  assert.equal(found.state, 'ok');
  assert.equal(found.issues, 0);
  assert.equal(found.rows.length, 11);
  assert.equal(found.rows.filter(function (r) { return r.key === 'archivio'; })[0].state, 'ok');
  const memoryRow = found.rows.filter(function (r) { return r.key === 'memoria'; })[0];
  assert.equal(memoryRow.state, 'ok');
  assert.match(memoryRow.value, /RSS 48\.2 MB · heap 14\.6 MB/);
  assert.match(memoryRow.hint, /256 MB/);
  const cryptoRow = found.rows.filter(function (r) { return r.key === 'cifratura'; })[0];
  assert.equal(cryptoRow.state, 'ok');
  assert.match(cryptoRow.value, /12 campi/);
});

test('un solo minuto di attività si legge «1 minuto», non «1 minuti»', function () {
  const found = S.build(healthy({ uptimeMinutes: 1 }), { now: NOW });
  const uptime = found.rows.filter(function (r) { return r.key === 'uptime'; })[0];
  assert.equal(uptime.value, '1 minuto');
  const many = S.build(healthy({ uptimeMinutes: 2 }), { now: NOW });
  assert.equal(many.rows.filter(function (r) { return r.key === 'uptime'; })[0].value, '2 minuti');
});

test('senza chiave la cifratura dei dati sanitari è «attenzione», non «ok»', function () {
  const off = S.build(healthy({ crypto: { configured: false, sealed: 0 } }), { now: NOW });
  const cryptoRow = off.rows.filter(function (r) { return r.key === 'cifratura'; })[0];
  assert.equal(cryptoRow.state, 'attenzione');
  assert.match(cryptoRow.hint, /FC_SECRET_KEY/);
  assert.equal(off.state, 'attenzione');
  const unknown = S.build(healthy({ crypto: undefined }), { now: NOW });
  assert.equal(unknown.rows.filter(function (r) { return r.key === 'cifratura'; })[0].state, 'spento');
  assert.equal(unknown.state, 'ok', 'un dato non dichiarato non colora di rosso');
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
  assert.equal(S.build(null, { now: NOW }).rows.length, 11);
});

test('la memoria oltre la soglia dichiarata diventa «attenzione» e porta l’avviso', function () {
  const over = S.build(healthy({ memory: { rssMb: 310.5, heapUsedMb: 120.2, thresholdMb: 256, over: true, warning: 'Memoria dell’istanza oltre la soglia dichiarata di 256 MB (RSS 310.5 MB, heap 120.2 MB)' } }), { now: NOW });
  const row = over.rows.filter(function (r) { return r.key === 'memoria'; })[0];
  assert.equal(row.state, 'attenzione');
  assert.match(row.value, /RSS 310\.5 MB · heap 120\.2 MB/);
  assert.match(row.hint, /oltre la soglia dichiarata di 256 MB/);
  assert.equal(over.state, 'attenzione');
  const empty = S.build(healthy({ memory: undefined }), { now: NOW });
  assert.equal(empty.rows.filter(function (r) { return r.key === 'memoria'; })[0].state, 'spento');
  assert.equal(empty.state, 'ok', 'un dato non dichiarato non colora di rosso');
});

test('un’email configurata ma non verificata resta facoltativa e non promette consegna', function () {
  const found = S.build(healthy({ email: { configured: true, provider: 'resend', verified: false } }), { now: NOW });
  const email = found.rows.filter(function (r) { return r.key === 'email'; })[0];
  assert.equal(email.state, 'spento', 'non è un canale pronto, ma non colora di rosso');
  assert.equal(email.value, 'da verificare');
  assert.match(email.hint, /dominio non è verificato/);
  assert.match(email.hint, /app/);
  assert.equal(found.state, 'ok', 'l’email facoltativa non è un guasto');
});

test('l’età in ore arrotonda e non inventa date', function () {
  assert.equal(S.ageHours(NOW - 90 * 60000, NOW), 2);
  assert.equal(S.ageHours(0, NOW), null);
  assert.equal(S.ageHours(NOW + 3600000, NOW), 0, 'una data nel futuro non diventa negativa');
});
