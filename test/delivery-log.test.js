'use strict';

/* Registro delle consegne: solo canale, esito, motivo e destinatario breve;
   nessun testo del messaggio né dati di salute. Filtri e limiti sono puri. */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const log = require('../delivery-log.js');
const push = require('../push.js');

test('canali e esiti del registro sono i quattro richiesti', function () {
  assert.deepEqual(log.CHANNEL_KEYS, ['email', 'telegram', 'whatsapp', 'web_push']);
  assert.deepEqual(log.CHANNELS.map(function (row) { return row.label; }), ['Email', 'Telegram', 'WhatsApp', 'Web Push']);
  assert.equal(log.outcomeLabel(true), 'Riuscita');
  assert.equal(log.outcomeLabel(false), 'Non riuscita');
  assert.equal(log.channelLabel('whatsapp'), 'WhatsApp');
  assert.equal(log.channelKey('push'), '');
  assert.equal(log.channelLabel('altro'), 'altro');
});

test('il destinatario è in forma breve e non espone indirizzi o numeri completi', function () {
  assert.equal(log.recipientLabel('email', { email: 'mario.rossi@esempio.test' }), 'm***@e***.test');
  assert.equal(log.recipientLabel('email', {}), '—');
  assert.equal(log.recipientLabel('whatsapp', { whatsapp: '393331234567' }), '…4567');
  assert.equal(log.recipientLabel('whatsapp', { whatsapp: '12' }), '12');
  assert.equal(log.recipientLabel('telegram', { telegramChatId: '424242' }), 'chat …4242');
  assert.equal(log.recipientLabel('telegram', { telegramChatId: '77' }), 'chat 77');
  assert.equal(log.recipientLabel('web_push', { target: 'a_01' }), 'a_01');
  assert.equal(log.recipientLabel('web_push', { target: 'st_molto_lungo_123456' }), 'st_m…56');
  assert.equal(log.recipientLabel('email', { email: 'mario.rossi@esempio.test' }).includes('mario.rossi'), false);
});

test('una voce nasce solo con canale ed esito validi, senza testo né campi di salute', function () {
  const entry = log.normalizeEntry({
    channel: 'email', ok: false, error: '  Errore\ncon righe  ', recipient: 'm***@e***.test',
    text: 'Testo che non deve restare', weight: 71
  });
  assert.equal(entry.channel, 'email');
  assert.equal(entry.ok, false);
  assert.equal(entry.error, 'Errore con righe');
  assert.equal(entry.recipient, 'm***@e***.test');
  assert.deepEqual(Object.keys(entry).sort(), ['at', 'channel', 'error', 'id', 'ok', 'recipient']);
  assert.equal(Object.prototype.hasOwnProperty.call(entry, 'text'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(entry, 'weight'), false);
  assert.equal(log.normalizeEntry({ channel: 'email', ok: true, error: 'vecchio' }).error, '');
  assert.equal(log.normalizeEntry({ channel: 'email', ok: true }).recipient, '—');
  assert.equal(log.normalizeEntry({ channel: 'altro', ok: true }), null);
  assert.equal(log.normalizeEntry({ channel: 'email', ok: 'sì' }), null);
  assert.equal(log.normalizeEntry(null), null);
  assert.equal(log.cleanError('x'.repeat(300)).length, 200);
});

test('append tiene le ultime 300 consegne e normalizza in modo idempotente', function () {
  const state = {};
  for (let i = 0; i < 305; i += 1) {
    const saved = log.append(state, { channel: 'web_push', ok: i % 2 === 0, error: i % 2 ? 'Push HTTP 410' : '', recipient: 'a_0' + (i % 3), at: 1000 + i });
    assert.ok(saved && saved.id);
  }
  assert.equal(state.deliveryLog.length, log.MAX_STORED);
  assert.equal(state.deliveryLog[0].at, 1005);
  assert.equal(state.deliveryLog[state.deliveryLog.length - 1].at, 1304);
  const normalized = log.normalizeLog(JSON.parse(JSON.stringify(state.deliveryLog)));
  assert.deepEqual(normalized, state.deliveryLog, 'normalizzare due volte non cambia il registro');
  assert.equal(log.append(null, { channel: 'email', ok: true }), null);
  assert.equal(log.append(state, { channel: 'boh', ok: true }), null);
});

test('filtro per canale ed esito e lettura in sola lettura, più recenti in cima', function () {
  const rows = [
    { id: '1', at: 10, channel: 'email', ok: false, error: 'email non verificata', recipient: 'm***@e***.test' },
    { id: '2', at: 30, channel: 'telegram', ok: true, error: '', recipient: 'chat …4242' },
    { id: '3', at: 20, channel: 'web_push', ok: true, error: '', recipient: 'a_01' }
  ];
  const before = JSON.stringify(rows);
  const all = log.listForClient(rows, {});
  assert.equal(all.ok, true);
  assert.deepEqual(all.entries.map(function (row) { return row.id; }), ['2', '3', '1']);
  assert.equal(all.total, 3);
  assert.equal(all.matched, 3);
  assert.equal(all.empty, false);
  assert.equal(all.entries[0].channelLabel, 'Telegram');
  assert.equal(all.entries[0].outcome, 'ok');
  assert.equal(all.entries[0].outcomeLabel, 'Riuscita');
  assert.equal(Object.prototype.hasOwnProperty.call(all.entries[0], 'text'), false);
  const onlyEmail = log.listForClient(rows, { channel: 'email' });
  assert.deepEqual(onlyEmail.entries.map(function (row) { return row.id; }), ['1']);
  assert.equal(onlyEmail.entries[0].error, 'email non verificata');
  const onlyFailed = log.listForClient(rows, { outcome: 'failed' });
  assert.deepEqual(onlyFailed.entries.map(function (row) { return row.id; }), ['1']);
  const onlyOk = log.listForClient(rows, { outcome: 'ok' });
  assert.deepEqual(onlyOk.entries.map(function (row) { return row.id; }), ['2', '3']);
  const none = log.listForClient(rows, { channel: 'whatsapp', outcome: 'ok' });
  assert.deepEqual(none.entries, []);
  assert.equal(none.empty, true);
  assert.equal(none.total, 3);
  assert.equal(none.matched, 0);
  const empty = log.listForClient([], {});
  assert.equal(empty.empty, true);
  assert.equal(empty.total, 0);
  assert.match(log.listForClient(rows, { channel: 'slack' }).error, /canale/);
  assert.match(log.listForClient(rows, { outcome: 'boh' }).error, /esito/);
  assert.equal(JSON.stringify(rows), before, 'la lettura non modifica le voci');
  const many = [];
  for (let i = 0; i < 150; i += 1) many.push({ id: 'x' + i, at: i, channel: 'email', ok: true, recipient: 'm***@e***.test' });
  const limited = log.listForClient(many, {});
  assert.equal(limited.entries.length, log.MAX_VISIBLE);
  assert.equal(limited.shown, log.MAX_VISIBLE);
  assert.equal(limited.matched, 150);
});

test('push.sendAll segnala ogni esito al registro senza cambiare il conteggio', async function () {
  const vapid = push.generateVapid();
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const keys = {
    p256dh: ecdh.getPublicKey(null, 'uncompressed').toString('base64url'),
    auth: crypto.randomBytes(16).toString('base64url')
  };
  const rows = [
    { id: 'pw_ok', target: 'a_01', endpoint: 'https://fcm.googleapis.com/fcm/send/ok', p256dh: keys.p256dh, auth: keys.auth },
    { id: 'pw_gone', target: 'a_02', endpoint: 'https://fcm.googleapis.com/fcm/send/gone', p256dh: keys.p256dh, auth: keys.auth }
  ];
  const seen = [];
  const outcome = await push.sendAll(rows, '{"title":"Fuel Coach"}', {
    vapid: vapid,
    subject: 'https://fuel-coach.test',
    fetcher: async function (url) {
      return new Response('', { status: url.indexOf('/gone') >= 0 ? 410 : 201 });
    },
    onResult: function (row, result) {
      seen.push({ id: row.id, ok: result.ok, error: result.error || '' });
    }
  });
  assert.deepEqual(outcome, { sent: 1, failed: 0, gone: ['pw_gone'] });
  assert.equal(seen.length, 2);
  assert.equal(seen[0].id, 'pw_ok');
  assert.equal(seen[0].ok, true);
  assert.equal(seen[1].id, 'pw_gone');
  assert.equal(seen[1].ok, false);
  assert.match(seen[1].error, /410/);
});
