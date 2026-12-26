'use strict';

/* Il riepilogo del Sistema in testo: nel pannello Sistema il pulsante
   «Scarica riepilogo» compone un file di testo con versione, data, righe dello
   stato (etichetta, esito, valore, soglia), quote e contatto di sicurezza,
   senza dati personali né segreti. Si compone solo al clic, non chiama il
   server e non cambia l'archivio; se lo stato non è ancora stato letto, lo
   dice. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const source = read('extras-admin.js');

const NOW = Date.parse('2026-12-26T10:20:30Z');

function fixture() {
  return {
    system: {
      version: '5.159.0',
      checkedAt: NOW,
      athletes: [{ name: 'Mario Rossi', note: 'privato' }],
      secret: 'topsecret',
      rows: [
        { key: 'versione', label: 'Versione in esecuzione', state: 'ok', value: '5.159.0', hint: 'Quella pubblicata adesso.' },
        { key: 'memoria', label: 'Memoria dell’istanza', state: 'attenzione', value: 'RSS 300 MB · heap 20 MB', hint: 'Oltre la soglia dichiarata di 256 MB' },
        { key: 'contatto', label: 'Contatto di sicurezza', state: 'ok', value: 'mailto:sicurezza@esempio.it', hint: 'È il recapito pubblicato in /.well-known/security.txt.' }
      ],
      securityContact: { configured: true, contact: 'mailto:sicurezza@esempio.it', stored: 'mailto:sicurezza@esempio.it', source: 'archive' }
    },
    quotas: {
      rows: [{ key: 'athletes', label: 'Atleti', used: 4, max: 50, percent: 8, state: 'ok' }],
      alarmed: 0,
      full: 0
    }
  };
}

test('il riepilogo in testo porta versione, data, righe con etichetta esito valore soglia, quote e contatto', function () {
  const ui = createUi();
  const found = fixture();
  const text = ui.FCAdmin.summaryText(found.system, found.quotas, NOW);
  assert.match(text, /^Fuel Coach — Riepilogo del Sistema\n/);
  assert.match(text, /^Versione: 5\.159\.0$/m);
  assert.match(text, /^Data: 2026-12-26T10:20:30\.000Z$/m);
  assert.match(text, /^Stato del sistema$/m);
  assert.match(text, /Etichetta: Versione in esecuzione · Esito: ok · Valore: 5\.159\.0 · Soglia: Quella pubblicata adesso\./);
  assert.match(text, /Etichetta: Memoria dell’istanza · Esito: attenzione · Valore: RSS 300 MB · heap 20 MB · Soglia: Oltre la soglia dichiarata di 256 MB/);
  assert.match(text, /^Quote$/m);
  assert.match(text, /Atleti: 4 di 50 \(8%\) · Esito: ok/);
  assert.match(text, /^Contatto di sicurezza$/m);
  assert.match(text, /Stato: configurato/);
  assert.match(text, /Origine: archivio/);
  assert.match(text, /Recapito: mailto:sicurezza@esempio\.it/);
  assert.doesNotMatch(text, /Mario Rossi|privato|topsecret/, 'niente dati personali né segreti');
});

test('il riepilogo dice quando stato, quote e contatto non ci sono', function () {
  const ui = createUi();
  const text = ui.FCAdmin.summaryText({ securityContact: { configured: false, source: 'none' } }, null, NOW);
  assert.match(text, /Stato del sistema non letto/);
  assert.match(text, /Quote non lette/);
  assert.match(text, /Stato: non configurato/);
  assert.match(text, /Origine: nessuno/);
  assert.match(text, /Recapito: —/);
});

test('nel pannello Sistema c’è il pulsante «Scarica riepilogo», che dice se lo stato non è ancora letto', function () {
  assert.match(source, /function summaryCard\(/);
  assert.match(source, /data-admin-system="summary-download"[^>]*>Scarica riepilogo</);
  assert.match(source, /Stato del sistema non ancora letto: riprova appena la lettura è pronta\./);
  assert.match(source, /Stato del sistema non ancora letto: riprova tra poco/);
  assert.match(source, /link\.download = 'fuel-coach-riepilogo-sistema\.txt'/);
  assert.match(source, /type: 'text\/plain;charset=utf-8'/);
  assert.match(source, /summaryCard\(\) \+ contactCard\(\)/);
  const branch = source.slice(source.indexOf("if (action === 'summary-download')"), source.indexOf("if (action === 'quota-preview')"));
  assert.ok(branch.length > 100 && branch.indexOf('api(') < 0, 'il riepilogo non chiama il server');
  assert.match(branch, /if \(!data\.system\)/);
});

function createUi() {
  const listeners = {};
  const toasts = [];
  const downloads = [];
  const blobs = [];
  let apiCalls = 0;
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    render: function () {},
    toast: function (message, bad) { toasts.push({ message: String(message), bad: !!bad }); }
  };
  const FC = {
    util: {
      api: function () {
        apiCalls += 1;
        return Promise.resolve({});
      },
      confirmDialog: function () {}
    }
  };
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function () { return null; },
    createElement: function () {
      return {
        href: '', download: '', click: function () { downloads.push(this); }, remove: function () {}
      };
    },
    body: { appendChild: function () {} }
  };
  function MockBlob(parts, options) {
    this.parts = parts;
    this.type = options && options.type;
    blobs.push(this);
  }
  const URL = {
    createObjectURL: function () { return 'blob:riepilogo'; },
    revokeObjectURL: function () {}
  };
  const window = { FC: FC, FCX: X };
  const context = {
    window: window,
    document: document,
    Blob: MockBlob,
    URL: URL,
    setTimeout: function (fn) { return 1; },
    clearTimeout: function () {},
    console: console,
    Promise: Promise,
    Date: Date,
    JSON: JSON
  };
  vm.runInNewContext(source, context);
  function clickSummary() {
    const el = {
      disabled: false,
      getAttribute: function (name) { return name === 'data-admin-system' ? 'summary-download' : null; }
    };
    const event = {
      target: { closest: function (sel) { return sel === '[data-admin-system]' ? el : null; } },
      preventDefault: function () {}
    };
    (listeners.click || []).forEach(function (fn) { fn(event); });
  }
  return {
    FCAdmin: window.FCAdmin,
    clickSummary: clickSummary,
    toasts: toasts,
    downloads: downloads,
    blobs: blobs,
    apiCalls: function () { return apiCalls; }
  };
}

test('«Scarica riepilogo» prima della lettura lo dice, poi scarica il testo senza chiamare il server e senza toccare l’archivio', async function () {
  const ui = createUi();
  ui.clickSummary();
  assert.equal(ui.toasts.length, 1);
  assert.match(ui.toasts[0].message, /Stato del sistema non ancora letto/);
  assert.equal(ui.downloads.length, 0, 'senza stato non scarica niente');

  const found = fixture();
  const before = JSON.stringify(found);
  let paths = [];
  const FC = {
    util: {
      api: function (method, path) {
        paths.push(path);
        if (path === '/api/admin/system') return Promise.resolve(found.system);
        if (path === '/api/admin/quotas') return Promise.resolve(found.quotas);
        return Promise.resolve({ findings: [], total: 0, fixable: 0 });
      },
      confirmDialog: function () {}
    }
  };
  const callsBefore = paths.length;
  /* Una lettura sola del pannello, come quando si apre la scheda Sistema. */
  const ui2 = createUiWithApi(FC);
  await ui2.FCAdmin.load();
  assert.deepEqual(paths.slice(callsBefore), ['/api/admin/system', '/api/admin/quotas', '/api/admin/repairs']);
  assert.match(ui2.FCAdmin.pane(), /Scarica riepilogo/);
  const afterLoad = paths.length;

  ui2.clickSummary();
  assert.equal(paths.length, afterLoad, 'il clic non chiama il server');
  assert.equal(ui2.downloads.length, 1);
  assert.equal(ui2.downloads[0].download, 'fuel-coach-riepilogo-sistema.txt');
  assert.equal(ui2.blobs.length, 1);
  assert.equal(ui2.blobs[0].type, 'text/plain;charset=utf-8');
  const text = ui2.blobs[0].parts.join('');
  assert.match(text, /Versione: 5\.159\.0/);
  assert.match(text, /Etichetta: Memoria dell’istanza · Esito: attenzione/);
  assert.match(text, /Atleti: 4 di 50 \(8%\)/);
  assert.match(text, /Recapito: mailto:sicurezza@esempio\.it/);
  assert.doesNotMatch(text, /Mario Rossi|privato|topsecret/);
  assert.equal(JSON.stringify(found), before, 'l’archivio non cambia');
  assert.match(ui2.toasts[ui2.toasts.length - 1].message, /Riepilogo del Sistema scaricato/);
});

function createUiWithApi(FC) {
  const listeners = {};
  const toasts = [];
  const downloads = [];
  const blobs = [];
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    render: function () {},
    toast: function (message, bad) { toasts.push({ message: String(message), bad: !!bad }); }
  };
  const document = {
    addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    getElementById: function () { return null; },
    createElement: function () {
      return { href: '', download: '', click: function () { downloads.push(this); }, remove: function () {} };
    },
    body: { appendChild: function () {} }
  };
  function MockBlob(parts, options) {
    this.parts = parts;
    this.type = options && options.type;
    blobs.push(this);
  }
  const window = { FC: FC, FCX: X };
  vm.runInNewContext(source, {
    window: window,
    document: document,
    Blob: MockBlob,
    URL: { createObjectURL: function () { return 'blob:riepilogo'; }, revokeObjectURL: function () {} },
    setTimeout: function () { return 1; },
    clearTimeout: function () {},
    console: console,
    Promise: Promise,
    Date: Date,
    JSON: JSON
  });
  function clickSummary() {
    const el = {
      disabled: false,
      getAttribute: function (name) { return name === 'data-admin-system' ? 'summary-download' : null; }
    };
    const event = {
      target: { closest: function (sel) { return sel === '[data-admin-system]' ? el : null; } },
      preventDefault: function () {}
    };
    (listeners.click || []).forEach(function (fn) { fn(event); });
  }
  return { FCAdmin: window.FCAdmin, clickSummary: clickSummary, toasts: toasts, downloads: downloads, blobs: blobs };
}
