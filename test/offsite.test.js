'use strict';
/* La copia giornaliera fuori dal database: nome, compressione e pulizia sono
   logica pura, il caricamento si prova con un finto fetch (nessuna rete). */
const test = require('node:test');
const assert = require('node:assert/strict');
const offsite = require('../offsite.js');

test('config: si usa solo con indirizzo https e chiave di servizio', function () {
  assert.equal(offsite.config({}).useRemote, false);
  assert.equal(offsite.config({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: '' }).useRemote, false);
  const cfg = offsite.config({ SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_SERVICE_KEY: 'k' });
  assert.equal(cfg.useRemote, true);
  assert.equal(cfg.url, 'https://x.supabase.co', 'lo slash finale non entra nel percorso');
  assert.equal(cfg.bucket, offsite.BUCKET);
});

test('una copia al giorno: due salvataggi lo stesso giorno sono la stessa copia', function () {
  const at = Date.parse('2026-12-04T09:30:00Z');
  assert.equal(offsite.objectName(at), 'fuel-2026-12-04.json.gz');
  assert.equal(offsite.objectName(at + 6 * 3600000), offsite.objectName(at));
  assert.notEqual(offsite.objectName(at + 24 * 3600000), offsite.objectName(at));
});

test('scadute: solo le copie più vecchie della conservazione, mai altri oggetti', function () {
  const now = Date.parse('2026-12-30T00:00:00Z');
  const objects = [
    { name: 'fuel-2026-12-29.json.gz' },
    { name: 'fuel-2026-11-01.json.gz' },
    { name: 'altro.pdf' }
  ];
  assert.deepEqual(offsite.expired(objects, now, 30), ['fuel-2026-11-01.json.gz']);
  assert.deepEqual(offsite.expired(objects, now, 365), []);
  assert.deepEqual(offsite.expired([], now, 30), []);
});

test('carica la copia nello Storage e la riapre', async function () {
  const calls = [];
  const fake = async function (url, options) {
    calls.push({ url: url, options: options });
    if (/\/storage\/v1\/bucket$/.test(url)) return { ok: true, status: 201, text: async function () { return ''; } };
    return { ok: true, status: 200, text: async function () { return '{"Key":"fuel-2026-12-04.json.gz"}'; } };
  };
  const cfg = offsite.config({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_KEY: 'k' });
  const value = { athletes: [{ id: 'a1', name: 'Prova' }] };
  const saved = await offsite.put(cfg, fake, { at: Date.parse('2026-12-04T09:30:00Z'), value: value });
  assert.equal(saved.ok, true);
  assert.equal(saved.name, 'fuel-2026-12-04.json.gz');
  assert.ok(saved.bytes > 0);
  const upload = calls[calls.length - 1];
  assert.match(upload.url, /\/storage\/v1\/object\/fuel-backups\/fuel-2026-12-04\.json\.gz$/);
  assert.equal(upload.options.headers['x-upsert'], 'true', 'la copia del giorno si sovrascrive');
  assert.equal(upload.options.headers.apikey, 'k');
  assert.deepEqual(offsite.unpack(upload.options.body), value, 'la copia si riapre: è JSON compresso');
});

test('senza Storage configurato non si finge un caricamento', async function () {
  const saved = await offsite.put(offsite.config({}), null, { value: { a: 1 } });
  assert.equal(saved.ok, false);
  const listed = await offsite.list(offsite.config({}), null);
  assert.equal(listed.ok, false);
});
