'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const attachments = require('../attachments.js');

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'fc-attach-'));
}

test('senza Supabase si usa la cartella locale', function () {
  const cfg = attachments.config({ DATA_DIR: tempDir() });
  assert.strictEqual(cfg.useRemote, false);
  assert.strictEqual(cfg.bucket, 'fuel-attachments');
});

test('con URL e chiave si usa Supabase Storage', function () {
  const cfg = attachments.config({ SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_SERVICE_KEY: 'k' });
  assert.strictEqual(cfg.useRemote, true);
});

test('decodeBase64 rifiuta contenuti vuoti e file oltre il limite', function () {
  assert.ok(attachments.decodeBase64('').error);
  const huge = Buffer.alloc(attachments.MAX_BYTES + 1).toString('base64');
  const result = attachments.decodeBase64(huge);
  assert.ok(result.error);
  assert.ok(/6 MB/.test(result.error));
});

test('decodeBase64 accetta anche il formato data URL', function () {
  const dataUrl = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4 test').toString('base64');
  const decoded = attachments.decodeBase64(dataUrl);
  assert.strictEqual(decoded.buffer.toString(), '%PDF-1.4 test');
});

test('un formato non ammesso viene rifiutato', async function () {
  const config = attachments.config({ DATA_DIR: tempDir() });
  const result = await attachments.put({
    athleteId: 'a1',
    name: 'nota.txt',
    mime: 'text/plain',
    data: Buffer.from('ciao').toString('base64')
  }, { config: config });
  assert.strictEqual(result.ok, false);
  assert.ok(/formato non ammesso/.test(result.error));
});

test('salvataggio, lettura e cancellazione in modalità file', async function () {
  const dir = tempDir();
  const config = attachments.config({ DATA_DIR: dir });
  const stored = await attachments.put({
    athleteId: 'a1',
    name: 'referto 2026.pdf',
    mime: 'application/pdf',
    data: Buffer.from('%PDF-1.4 contenuto').toString('base64'),
    kind: 'esame'
  }, { config: config });

  assert.strictEqual(stored.ok, true);
  assert.strictEqual(stored.meta.store, 'file');
  assert.strictEqual(stored.meta.ext, 'pdf');
  assert.strictEqual(stored.meta.bytes, 18);
  assert.ok(stored.meta.sha256.length === 64);
  assert.ok(fs.existsSync(path.join(dir, 'attachments', stored.meta.ref)));

  const read = attachments.readLocal(stored.meta, { config: config });
  assert.strictEqual(read.ok, true);
  assert.strictEqual(read.buffer.toString(), '%PDF-1.4 contenuto');
  assert.strictEqual(read.mime, 'application/pdf');

  const removed = await attachments.remove(stored.meta, { config: config });
  assert.strictEqual(removed.ok, true);
  assert.strictEqual(attachments.readLocal(stored.meta, { config: config }).ok, false);
});

test('in modalità file il link passa dalla rotta autenticata', async function () {
  const config = attachments.config({ DATA_DIR: tempDir() });
  const signed = await attachments.signedUrl({ id: 'a_1', store: 'file' }, 60, { config: config });
  assert.strictEqual(signed.ok, true);
  assert.strictEqual(signed.url, '/api/attachments/a_1/raw');
  assert.strictEqual(signed.local, true);
});

test('i metadati pubblici non espongono il percorso di archiviazione', async function () {
  const config = attachments.config({ DATA_DIR: tempDir() });
  const stored = await attachments.put({
    athleteId: 'a1', name: 'foto.png', mime: 'image/png',
    data: Buffer.from('89504e47', 'hex').toString('base64')
  }, { config: config });
  const pub = attachments.publicMeta(stored.meta);
  assert.deepStrictEqual(Object.keys(pub).sort(), ['bytes', 'createdAt', 'id', 'kind', 'mime', 'name']);
  assert.strictEqual(pub.ref, undefined);
  assert.strictEqual(pub.store, undefined);
});
