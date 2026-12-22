'use strict';
/* Filtro per gruppo in «Notifiche recenti» del coach: il selettore Tutti/gruppo
   mostra al massimo gli ultimi venti invii del gruppo scelto, dal più
   recente. Il filtro vive solo a schermo, si azzera ricaricando l'app e non
   cancella niente. */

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
  assert.equal(typeof context.notifRecentBatches, 'function', 'manca il filtro per gruppo');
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

test('Tutti mostra ogni invio, dal più recente, comprese le notifiche senza gruppo', function () {
  const helpers = loadHelpers();
  const list = groupSend(1000, 'g1', 'Avviso uno', [true, false])
    .concat(groupSend(2000, 'g2', 'Avviso due', [false]))
    .concat([{ id: 'd1', to: 'coach', kind: 'email', text: 'Email diretta', created: 3000, read: true, meta: {} }]);
  const batches = helpers.notifRecentBatches(list, '');
  assert.equal(batches.map(b => b.item.text).join('|'), 'Email diretta|Avviso due|Avviso uno');
  assert.equal(list.length, 4, 'il filtro non cancella niente');
});

test('un gruppo mostra solo i suoi invii, con destinatari e letti intatti', function () {
  const helpers = loadHelpers();
  const list = groupSend(1000, 'g1', 'Avviso uno', [true, false, false])
    .concat(groupSend(2000, 'g2', 'Avviso due', [true]))
    .concat(groupSend(3000, 'g1', 'Avviso tre', [false, true]))
    .concat([{ id: 'd1', to: 'coach', kind: 'message', text: 'Senza gruppo', created: 4000, read: false }]);
  const batches = helpers.notifRecentBatches(list, 'g1');
  assert.equal(batches.map(b => b.item.text).join('|'), 'Avviso tre|Avviso uno',
    'solo gli invii del gruppo scelto, dal più recente');
  assert.equal(batches[1].count, 3, 'i destinatari restano quelli dell’invio');
  assert.equal(batches[1].read, 1, 'i letti restano quelli dell’invio');
  assert.equal(list.length, 7, 'il filtro non cancella niente');
  assert.equal(list.filter(n => n.read).length, 3, 'le letture non cambiano');
  assert.equal(helpers.notifRecentBatches(list, 'g2').length, 1, 'l’altro gruppo ha il suo invio');
  assert.equal(helpers.notifRecentBatches(list, 'gruppo-mai-visto').length, 0,
    'senza invii per il gruppo scelto non si mostra niente');
  assert.equal(helpers.notifRecentBatches([], 'g1').length, 0, 'senza notifiche nessun invio');
  assert.equal(helpers.notifRecentBatches(null, '').length, 0, 'senza elenco nessun invio');
});

test('al massimo venti invii, contati dopo il filtro per gruppo', function () {
  const helpers = loadHelpers();
  let list = [];
  for (let i = 1; i <= 25; i += 1) {
    list = list.concat(groupSend(i * 1000, 'g1', 'Invio g1 ' + i, [false]));
  }
  for (let i = 1; i <= 25; i += 1) {
    list = list.concat(groupSend(100000 + i * 1000, 'g2', 'Invio g2 ' + i, [false]));
  }
  const all = helpers.notifRecentBatches(list, '');
  assert.equal(all.length, 20, 'Tutti si ferma a venti invii');
  assert.equal(all[0].item.text, 'Invio g2 25', 'Tutti parte dal più recente');
  const first = helpers.notifRecentBatches(list, 'g1');
  assert.equal(first.length, 20, 'il gruppo si ferma a venti invii');
  assert.equal(first[0].item.text, 'Invio g1 25',
    'gli invii più vecchi del gruppo si vedono anche se fuori dagli ultimi venti in tutto');
  assert.equal(first[19].item.text, 'Invio g1 6', 'restano gli ultimi venti del gruppo');
  assert.equal(list.length, 50, 'il filtro non cancella niente');
});

test('il selettore Tutti/gruppo sta nel riquadro e il filtro vive solo a schermo', function () {
  assert.match(source, /notifGroupFilter: ''/, 'manca lo stato in memoria del filtro');
  assert.match(source, /data-notif-group-filter="1"/, 'manca il selettore del gruppo');
  assert.match(source, />Tutti i gruppi<\/option>/, 'manca la scelta Tutti');
  assert.match(source, /aria-label="Filtra le notifiche recenti per gruppo"/,
    'il selettore si annuncia ai lettori di schermo');
  assert.match(source, /Nessuna notifica inviata di recente a questo gruppo\./,
    'senza invii per il gruppo scelto lo dice');
  assert.match(source, /groups\.some\(function \(g\) \{ return g\.id === UI\.notifGroupFilter; \}\)/,
    'se il gruppo scelto non c’è più si torna a Tutti');
  const block = /if \(t\.hasAttribute && t\.hasAttribute\('data-notif-group-filter'\)\) \{[\s\S]*?\n    \}/.exec(source);
  assert.ok(block, 'manca il gestore del selettore');
  assert.match(block[0], /UI\.notifGroupFilter = String\(t\.value \|\| ''\)/,
    'il selettore aggiorna lo stato in memoria');
  assert.match(block[0], /render\(\)/, 'il selettore ridisegna l’elenco');
  assert.match(block[0], /notifGroupSelect\.focus\(\)/, 'il fuoco resta sul selettore');
  assert.doesNotMatch(block[0], /save\(/, 'il filtro non salva nello stato');
  assert.doesNotMatch(block[0], /api\(/, 'il filtro non chiama il server');
  assert.doesNotMatch(source, /localStorage[^\n]*notifGroupFilter|notifGroupFilter[^\n]*localStorage/,
    'il filtro non si conserva nel browser');
});
