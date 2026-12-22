'use strict';
/* Conteggio dei non lettori sull'ultimo invio di un gruppo: sulla scheda del
   gruppo l'ultimo invio dice «2 da leggere» o «tutto letto» e il tocco apre
   l'elenco «Chi ha letto l'invio». Gli invii degli altri gruppi e le
   notifiche senza gruppo non contano. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

function loadHelpers() {
  const start = source.indexOf('  function notifBatches(');
  const end = source.indexOf('  function renderGruppi(');
  assert.ok(start > 0 && end > start, 'mancano le funzioni delle notifiche recenti');
  const context = {};
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(typeof context.notifLastGroupBatch, 'function', 'manca l’ultimo invio del gruppo');
  assert.equal(typeof context.notifUnreadText, 'function', 'manca il conteggio dei non lettori');
  return context;
}

function groupSend(created, group, text, reads) {
  return reads.map(function (read, index) {
    return {
      id: 'n_' + created + '_' + group + '_' + index, to: 'a' + (index + 1),
      kind: 'message', text: text, created: created, read: read,
      meta: { group: group, from: 'coach' }
    };
  });
}

test('l’ultimo invio del gruppo dice quanti non hanno ancora letto', function () {
  const helpers = loadHelpers();
  const list = groupSend(1000, 'g1', 'Avviso vecchio', [true, true, true])
    .concat(groupSend(3000, 'g1', 'Avviso ultimo', [true, false, false]))
    .concat(groupSend(4000, 'g2', 'Avviso altro gruppo', [false]));
  const last = helpers.notifLastGroupBatch(list, 'g1');
  assert.equal(last.item.text, 'Avviso ultimo', 'conta l’invio più recente del gruppo');
  assert.equal(last.count, 3, 'tre destinatari');
  assert.equal(last.read, 1, 'uno ha letto');
  assert.equal(helpers.notifUnreadText(last), '2 da leggere');
  assert.equal(list.length, 7, 'il conteggio non cancella niente');
});

test('quando hanno letto tutti dice «tutto letto», anche con un solo destinatario', function () {
  const helpers = loadHelpers();
  const all = groupSend(1000, 'g1', 'Avviso letto da tutti', [true, true]);
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(all, 'g1')), 'tutto letto');
  const singleUnread = groupSend(2000, 'g1', 'Avviso singolo', [false]);
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(singleUnread, 'g1')), '1 da leggere');
  const singleRead = groupSend(3000, 'g1', 'Avviso singolo letto', [true]);
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(singleRead, 'g1')), 'tutto letto');
});

test('il conteggio si aggiorna quando gli atleti leggono e non tocca gli altri invii', function () {
  const helpers = loadHelpers();
  const first = groupSend(1000, 'g1', 'Avviso primo', [false, false]);
  const lastSend = groupSend(2000, 'g1', 'Avviso ultimo', [false, false, false]);
  const list = first.concat(lastSend);
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(list, 'g1')), '3 da leggere');
  lastSend[0].read = true;
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(list, 'g1')), '2 da leggere',
    'una lettura in più, un non lettore in meno');
  first[0].read = true;
  first[1].read = true;
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(list, 'g1')), '2 da leggere',
    'le letture di un altro invio non cambiano il conteggio');
  lastSend[1].read = true;
  lastSend[2].read = true;
  assert.equal(helpers.notifUnreadText(helpers.notifLastGroupBatch(list, 'g1')), 'tutto letto');
});

test('senza invii per il gruppo non c’è un ultimo invio', function () {
  const helpers = loadHelpers();
  const list = groupSend(1000, 'g2', 'Avviso altro gruppo', [false])
    .concat([{ id: 'd1', to: 'coach', kind: 'email', text: 'Email diretta', created: 2000, read: false, meta: {} }])
    .concat([{ id: 'd2', to: 'coach', kind: 'message', text: 'Senza meta', created: 3000, read: false }]);
  assert.equal(helpers.notifLastGroupBatch(list, 'g1'), null,
    'altri gruppi e notifiche senza gruppo non fanno un ultimo invio');
  assert.equal(helpers.notifLastGroupBatch([], 'g1'), null, 'senza notifiche nessun ultimo invio');
  assert.equal(helpers.notifLastGroupBatch(null, 'g1'), null, 'senza elenco nessun ultimo invio');
});

test('a pari ora conta l’ultimo invio nell’elenco', function () {
  const helpers = loadHelpers();
  const list = groupSend(1000, 'g1', 'Avviso prima', [true])
    .concat(groupSend(1000, 'g1', 'Avviso dopo', [false, false]));
  const last = helpers.notifLastGroupBatch(list, 'g1');
  assert.equal(last.item.text, 'Avviso dopo');
  assert.equal(helpers.notifUnreadText(last), '2 da leggere');
});

test('sulla scheda del gruppo l’ultimo invio si tocca e apre «Chi ha letto l’invio»', function () {
  assert.match(source, /data-group-last-send=/, 'manca la riga dell’ultimo invio sulla scheda del gruppo');
  assert.match(source, /<b>Ultimo invio:<\/b>/, 'la riga dice che è l’ultimo invio');
  assert.match(source, /notifUnreadText\(lastBatch\)/, 'la riga mostra il conteggio dei non lettori');
  assert.match(source, /var lastBatch = notifLastGroupBatch\(notifs, g\.id\);/,
    'ogni gruppo guarda il proprio ultimo invio');
  assert.match(source, /data-notif-batch="' \+ esc\(lastBatch\.key\) \+ '" data-group-last-send=/,
    'il tocco sulla riga usa la chiave dell’invio');
  assert.match(source, /openNotifBatch\(notifBatchRow\.getAttribute\('data-notif-batch'\)\)/,
    'il tocco apre l’elenco «Chi ha letto l’invio»');
});
