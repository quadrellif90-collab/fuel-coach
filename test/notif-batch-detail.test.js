'use strict';
/* Mostra chi ha letto l'invio: nel riquadro «Notifiche recenti» del coach il
   tocco su un invio a un gruppo apre l'elenco degli atleti del gruppo con
   «letto» o «non letto» per ciascuno; il numero in alto resta «N di M letti»
   e si aggiorna quando gli atleti leggono, e l'apertura non cambia il gruppo
   né le notifiche. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function makeUi(state, options) {
  const opts = options || {};
  const opened = [];
  const modal = {
    classList: {
      contains: function (name) { return name === 'on' ? opts.open !== false : false; }
    }
  };
  const body = { innerHTML: '' };
  const document = {
    getElementById: function (id) {
      if (id === 'modal') return modal;
      if (id === 'notifBatchBody') return body;
      return null;
    }
  };
  const context = {
    S: state,
    esc: function (value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    openModal: function (html, label) { opened.push({ html: html, label: label }); },
    document: document,
    Date: Date,
    JSON: JSON,
    console: console
  };
  const start = source.indexOf('  var NOTIF_BATCH = ');
  const end = source.indexOf('  function renderGruppi(');
  assert.ok(start > 0 && end > start, 'mancano le funzioni dell’elenco di un invio');
  vm.runInNewContext(source.slice(start, end), context);
  return { context: context, opened: opened, modal: modal, body: body };
}

function fixture() {
  return {
    athletes: [
      { id: 'a1', name: 'Rita' },
      { id: 'a2', name: 'Bruno' },
      { id: 'a3', name: 'Carla' },
      { id: 'a4', name: 'Dario' }
    ],
    groups: [
      { id: 'g1', name: 'Coppia', ids: ['a1', 'a2', 'a3'] },
      { id: 'g2', name: 'Terzo', ids: ['a4'] }
    ],
    notifications: [
      { id: 'n1', to: 'a1', kind: 'message', text: 'Avviso alla coppia', created: 1000, read: true, meta: { group: 'g1', from: 'coach' } },
      { id: 'n2', to: 'a2', kind: 'message', text: 'Avviso alla coppia', created: 1000, read: false, meta: { group: 'g1', from: 'coach' } },
      { id: 'n3', to: 'a3', kind: 'message', text: 'Avviso alla coppia', created: 1000, read: false, meta: { group: 'g1', from: 'coach' } },
      { id: 'n4', to: 'a4', kind: 'message', text: 'Avviso al terzo', created: 2000, read: false, meta: { group: 'g2', from: 'coach' } }
    ]
  };
}

function rowFor(html, name) {
  const rows = html.split('<div class="list-row">').slice(1);
  return rows.find(function (row) { return row.indexOf('<b>' + name + '</b>') >= 0; }) || '';
}

function batchOf(ui, state, group) {
  return ui.context.notifBatches(state.notifications).find(function (b) { return b.item.meta.group === group; });
}

test('l’elenco dell’invio mostra ogni atleta del gruppo con letto o non letto', function () {
  const state = fixture();
  const ui = makeUi(state);
  const batch = batchOf(ui, state, 'g1');
  const html = ui.context.notifBatchBody(batch);
  assert.match(html, /1 di 3 letti/, 'il numero in alto dice uno di tre letti');
  assert.match(html, /data-notif-batch-count="1"/, 'manca il numero in alto');
  const rows = html.split('<div class="list-row">').slice(1);
  assert.equal(rows.length, 3, 'un atleta del gruppo per riga');
  assert.match(rowFor(html, 'Rita'), /<span class="chip ok">letto<\/span>/, 'Rita ha letto');
  assert.match(rowFor(html, 'Bruno'), /<span class="chip">non letto<\/span>/, 'Bruno non ha letto');
  assert.match(rowFor(html, 'Carla'), /<span class="chip">non letto<\/span>/, 'Carla non ha letto');
  assert.equal(html.includes('Dario'), false, 'le notifiche di altri invii non entrano');
  assert.equal(html.includes('non più presente'), false, 'nessun atleta mancante in questo invio');
});

test('un destinatario senza atleta resta indicato come non più presente', function () {
  const state = fixture();
  state.notifications.push({ id: 'n9', to: 'a9', kind: 'message', text: 'Avviso alla coppia', created: 1000, read: false, meta: { group: 'g1', from: 'coach' } });
  const ui = makeUi(state);
  const html = ui.context.notifBatchBody(batchOf(ui, state, 'g1'));
  assert.match(html, /1 di 4 letti/, 'il numero conta anche il destinatario mancante');
  assert.match(rowFor(html, 'Atleta non più presente'), /<span class="chip">non letto<\/span>/);
});

test('il numero in alto si aggiorna quando gli atleti leggono', function () {
  const state = fixture();
  const ui = makeUi(state);
  state.notifications.find(n => n.id === 'n2').read = true;
  let batch = batchOf(ui, state, 'g1');
  let html = ui.context.notifBatchBody(batch);
  assert.match(html, /2 di 3 letti/, 'due di tre letti');
  assert.match(rowFor(html, 'Bruno'), /<span class="chip ok">letto<\/span>/, 'Bruno ora ha letto');
  state.notifications.find(n => n.id === 'n3').read = true;
  batch = batchOf(ui, state, 'g1');
  html = ui.context.notifBatchBody(batch);
  assert.match(html, /3 di 3 letti/, 'tutti hanno letto');
  assert.equal(html.includes('non letto'), false, 'nessun «non letto» quando hanno letto tutti');
  const single = batchOf(ui, state, 'g2');
  assert.match(ui.context.notifBatchBody(single), /0 di 1 letto/, 'un solo destinatario non lettore');
  state.notifications.find(n => n.id === 'n4').read = true;
  assert.match(ui.context.notifBatchBody(batchOf(ui, state, 'g2')), /1 di 1 letto/, 'un solo destinatario lettore');
});

test('l’apertura dell’elenco non cambia il gruppo né le notifiche', function () {
  const state = fixture();
  const before = JSON.stringify(state);
  const ui = makeUi(state);
  const batch = batchOf(ui, state, 'g1');
  ui.context.openNotifBatch(batch.key);
  assert.equal(ui.opened.length, 1, 'l’elenco si apre');
  const html = ui.opened[0].html;
  assert.equal(ui.opened[0].label, 'Chi ha letto l’invio');
  assert.match(html, /Chi ha letto l’invio/, 'manca il titolo');
  assert.match(html, /1 di 3 letti/, 'il numero in alto resta quello dell’invio');
  assert.match(html, /Rita/, 'manca Rita');
  assert.match(rowFor(html, 'Bruno'), /<span class="chip">non letto<\/span>/, 'manca Bruno non letto');
  assert.match(html, /Coppia/, 'manca il nome del gruppo');
  assert.equal(html.includes('Dario'), false, 'le notifiche di altri invii non entrano');
  assert.equal(JSON.stringify(state), before, 'l’apertura non cambia il gruppo né le notifiche');
  ui.context.openNotifBatch('chiave-sconosciuta');
  assert.equal(ui.opened.length, 1, 'una chiave sconosciuta non apre niente');
  assert.equal(JSON.stringify(state), before, 'nemmeno un’apertura mancata cambia qualcosa');
});

test('l’elenco aperto si aggiorna quando gli atleti leggono', function () {
  const state = fixture();
  const ui = makeUi(state);
  const batch = batchOf(ui, state, 'g1');
  ui.context.openNotifBatch(batch.key);
  assert.ok(ui.context.NOTIF_BATCH, 'l’invio aperto si ricorda');
  state.notifications.find(n => n.id === 'n2').read = true;
  ui.context.syncNotifBatch();
  assert.match(ui.body.innerHTML, /2 di 3 letti/, 'il numero in alto si aggiorna');
  assert.match(rowFor(ui.body.innerHTML, 'Bruno'), /<span class="chip ok">letto<\/span>/, 'Bruno passa a letto');
  assert.match(rowFor(ui.body.innerHTML, 'Carla'), /<span class="chip">non letto<\/span>/, 'Carla resta non letta');
  ui.modal.classList.contains = function () { return false; };
  ui.body.innerHTML = 'chiuso';
  ui.context.syncNotifBatch();
  assert.equal(ui.body.innerHTML, 'chiuso', 'a riquadro chiuso non si tocca niente');
  assert.equal(ui.context.NOTIF_BATCH, '', 'a riquadro chiuso l’invio aperto si dimentica');
});

test('il riquadro collega il tocco sull’invio all’elenco', function () {
  assert.match(source, /function notifBatchBody\(batch\) \{/, 'manca l’elenco degli atleti dell’invio');
  assert.match(source, /function openNotifBatch\(key\) \{/, 'manca l’apertura dell’elenco');
  assert.match(source, /function syncNotifBatch\(\) \{/, 'manca l’aggiornamento dell’elenco aperto');
  assert.match(source, /groupSend\s*\n\s*\? '<button type="button" data-notif-batch="' \+ esc\(batch\.key\)/,
    'solo l’invio a un gruppo si tocca');
  assert.match(source, /var notifBatchRow = t\.closest\('\[data-notif-batch\]'\);/, 'manca il tocco nel riquadro');
  assert.match(source, /openNotifBatch\(notifBatchRow\.getAttribute\('data-notif-batch'\)\)/, 'il tocco non apre l’elenco');
  assert.match(source, /renderDashboard\(\); \}\s*\n\s*syncNotifBatch\(\);/, 'il disegno non aggiorna l’elenco aperto');
  assert.match(source, /'<span class="chip' \+ \(n\.read \? ' ok' : ''\) \+ '">' \+ \(n\.read \? 'letto' : 'non letto'\) \+ '<\/span>/,
    'ogni atleta dice letto o non letto');
  const openBlock = /function openNotifBatch\(key\) \{[\s\S]*?\n  \}/.exec(source);
  assert.ok(openBlock, 'manca il blocco dell’apertura');
  assert.doesNotMatch(openBlock[0], /save\(/, 'l’apertura non deve salvare lo stato');
  assert.doesNotMatch(openBlock[0], /api\(/, 'l’apertura non deve chiamare il server');
});
