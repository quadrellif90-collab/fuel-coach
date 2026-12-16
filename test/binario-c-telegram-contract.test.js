/* Binario C — contratto Telegram offline (NOT-01): parsing update, quiet
   hours, preferenze e consegna non configurata. Nessuna rete, nessun token.
   Run: node --test test/binario-c-telegram-contract.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const channels = require('../channels.js');
const comms = require('../comms.js');

channels.useEnvSource(function () { return {}; });

test('parseTelegramUpdate: /start@bot con codice minuscolo viene normalizzato', function () {
  const parsed = channels.parseTelegramUpdate({
    update_id: 9001,
    message: {
      chat: { id: 424242, type: 'private' },
      from: { first_name: 'Atleta', last_name: 'QA' },
      text: '/start ab12cd34'
    }
  });
  assert.strictEqual(parsed.code, 'AB12CD34');
  assert.strictEqual(parsed.chatId, '424242');
  assert.strictEqual(parsed.isPrivate, true);
  assert.strictEqual(parsed.name, 'Atleta QA');
});

test('parseTelegramUpdate: chat di gruppo marcata non privata (gap NOT-01)', function () {
  const parsed = channels.parseTelegramUpdate({
    update_id: 9002,
    message: { chat: { id: -100123, type: 'group' }, from: {}, text: '/start AB12CD34' }
  });
  assert.strictEqual(parsed.isPrivate, false,
    'il webhook deve rifiutare i gruppi: oggi li marca soltanto');
});

test('parseTelegramUpdate: messaggio normale senza codice', function () {
  const parsed = channels.parseTelegramUpdate({
    update_id: 9003,
    message: { chat: { id: 7, type: 'private' }, from: { username: 'qa' }, text: 'ciao coach' }
  });
  assert.strictEqual(parsed.code, '');
  assert.strictEqual(parsed.text, 'ciao coach');
  assert.strictEqual(channels.parseTelegramUpdate(null), null);
  assert.strictEqual(channels.parseTelegramUpdate({ edited_message: {} }), null);
});

test('quiet hours: dentro fascia a cavallo di mezzanotte, invio spostato', function () {
  const quiet = { from: '22:00', to: '07:00' };
  const night = new Date(2026, 11, 15, 23, 30).getTime();
  const morning = new Date(2026, 11, 16, 8, 0).getTime();
  assert.strictEqual(comms.inQuietHours(quiet, night), true);
  assert.strictEqual(comms.inQuietHours(quiet, morning), false);
  const after = new Date(comms.afterQuietHours(quiet, night));
  assert.strictEqual(after.getHours(), 7);
  assert.strictEqual(after.getDate(), 16);
});

test('resolveChannels: preferenza Telegram spenta esclusa, app sempre presente', function () {
  const resolved = comms.resolveChannels(
    { email: true, telegram: false, whatsapp: false, slack: false },
    ['app', 'email', 'telegram'],
    { app: true, email: true, telegram: true, whatsapp: false, slack: false }
  );
  assert.ok(resolved.indexOf('app') >= 0);
  assert.ok(resolved.indexOf('email') >= 0);
  assert.strictEqual(resolved.indexOf('telegram'), -1);
});

test('deliver: Telegram non configurato segnalato senza tentare rete', async function () {
  const results = await channels.deliver(
    { telegramChatId: '424242', pref: { telegram: true } },
    'Prova QA sintetica',
    { channels: ['telegram'] }
  );
  assert.strictEqual(results.telegram.ok, false);
  assert.match(results.telegram.error, /non configurato/);
});

test('backoff coda: scala 1/5/15/60/240 e tetto tentativi', function () {
  assert.deepStrictEqual(comms.BACKOFF_MINUTES, [1, 5, 15, 60, 240]);
  assert.strictEqual(comms.backoffMinutes(1), 1);
  assert.strictEqual(comms.backoffMinutes(99), 240);
  assert.strictEqual(comms.MAX_ATTEMPTS, 5);
});
