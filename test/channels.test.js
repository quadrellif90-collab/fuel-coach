/* Unit test per i canali esterni e il tema (senza rete: nessuna funzione qui
   chiama davvero Telegram o WhatsApp).
   Run: node --test test/channels.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const channels = require('../channels.js');
const theme = require('../theme.js');

test('normalizePhone: accetta i formati italiani e internazionali', function () {
  assert.strictEqual(channels.normalizePhone('+39 333 123 4567'), '393331234567');
  assert.strictEqual(channels.normalizePhone('3331234567'), '393331234567', 'il prefisso italiano si aggiunge');
  assert.strictEqual(channels.normalizePhone('0039 333 1234567'), '393331234567');
  assert.strictEqual(channels.normalizePhone('+33 6 12 34 56 78'), '33612345678');
  assert.strictEqual(channels.normalizePhone('123'), '');
  assert.strictEqual(channels.normalizePhone(''), '');
});

test('isEmail: valida in modo prudente', function () {
  assert.strictEqual(channels.isEmail('a@b.it'), 'a@b.it');
  assert.strictEqual(channels.isEmail(' Nome.Cognome@dominio.co.uk '), 'Nome.Cognome@dominio.co.uk');
  assert.strictEqual(channels.isEmail('senza-at'), '');
  assert.strictEqual(channels.isEmail('a@b'), '');
});

test('normalizeContact: conserva le preferenze e scarta i campi sconosciuti', function () {
  const previous = {
    email: 'vecchio@dominio.it',
    whatsapp: '393331234567',
    telegramChatId: '12345',
    pref: { email: true, telegram: true, whatsapp: false, app: true },
    linkCode: 'ABC123',
    linkCodeExpiresAt: 123
  };
  const same = channels.normalizeContact({ email: 'vecchio@dominio.it' }, previous);
  assert.strictEqual(same.telegramChatId, '12345', 'la chat collegata non si perde');
  assert.strictEqual(same.pref.telegram, true);
  assert.strictEqual(same.linkCode, 'ABC123');
  assert.strictEqual(same.inventato, undefined);

  const changed = channels.normalizeContact({ email: '', pref: { email: false } }, previous);
  assert.strictEqual(changed.email, '');
  assert.strictEqual(changed.pref.email, false);
  assert.strictEqual(changed.pref.telegram, true, 'le preferenze non indicate restano');
});

test('normalizeContact: conserva il nome Telegram e lo azzera quando si scollega', function () {
  const linked = channels.normalizeContact(
    { telegramChatId: '777', telegramName: 'Giulia' },
    { telegramChatId: '', telegramName: 'vecchio' }
  );
  assert.strictEqual(linked.telegramName, 'Giulia');
  const kept = channels.normalizeContact({ email: 'x@y.it' }, linked);
  assert.strictEqual(kept.telegramName, 'Giulia', 'senza nome nel corpo resta quello collegato');
  const unlinked = channels.normalizeContact({ telegramChatId: '', telegramName: '' }, linked);
  assert.strictEqual(unlinked.telegramName, '');
});

test('status: senza chiavi nessun canale è configurato', function () {
  const saved = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN,
    WHATSAPP_PHONE_NUMBER_ID: process.env.WHATSAPP_PHONE_NUMBER_ID
  };
  delete process.env.RESEND_API_KEY;
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.WHATSAPP_TOKEN;
  delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  try {
    const status = channels.status();
    assert.strictEqual(status.email.configured, false);
    assert.strictEqual(status.telegram.configured, false);
    assert.strictEqual(status.whatsapp.configured, false);
    assert.ok(status.notes.email.indexOf('Resend') >= 0);
  } finally {
    Object.keys(saved).forEach(function (key) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    });
  }
});

test('status: un’email configurata ma non verificata non è un canale pronto', function () {
  channels.useEnvSource(function () {
    return { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'prova', EMAIL_FROM: 'ciao@esempio.it' };
  });
  try {
    const pending = channels.status().email;
    assert.strictEqual(pending.configured, true, 'la chiave c’è');
    assert.strictEqual(pending.verified, false, 'senza verifica del dominio non è verificata');
    assert.strictEqual(pending.ready, false, 'un’email non verificata non è un canale pronto');
    channels.useEnvSource(function () {
      return { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'prova', EMAIL_FROM: 'ciao@esempio.it', EMAIL_VERIFIED: '1' };
    });
    const ready = channels.status().email;
    assert.strictEqual(ready.verified, true);
    assert.strictEqual(ready.ready, true, 'verificata è pronta');
  } finally {
    channels.useEnvSource(null);
  }
});

test('deliver: un’email non verificata non tenta l’invio e non promette consegna', async function () {
  channels.useEnvSource(function () {
    return { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'prova', EMAIL_FROM: 'ciao@esempio.it' };
  });
  try {
    const results = await channels.deliver(
      { email: 'atleta@esempio.it', pref: { email: true, app: true } },
      'ciao',
      { channels: ['email'] }
    );
    assert.strictEqual(results.email.ok, false);
    assert.match(results.email.error, /non verificata/);
  } finally {
    channels.useEnvSource(null);
  }
});

test('deliver: segnala i canali non configurati senza tentare invii', async function () {
  const saved = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const results = await channels.deliver(
      { email: 'a@b.it', whatsapp: '', telegramChatId: '', pref: { email: true, telegram: false, whatsapp: false, app: true } },
      'ciao',
      { channels: ['email'] }
    );
    assert.strictEqual(results.email.ok, false);
    assert.match(results.email.error, /non configurato/);
  } finally {
    if (saved !== undefined) process.env.RESEND_API_KEY = saved;
  }
});

test('deliver: senza testo non invia nulla', async function () {
  const results = await channels.deliver({ email: 'a@b.it' }, '   ', { channels: ['email'] });
  assert.deepStrictEqual(results, {});
});

test('deliverMany: restituisce un esito per ogni destinatario', async function () {
  const rows = await channels.deliverMany([
    { id: 'a1', contact: { email: '', pref: {} } },
    { id: 'a2', contact: null }
  ], 'ciao', { channels: [] });
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[1].id, 'a2');
});

test('whatsappLink: costruisce il collegamento clicca-e-scrivi', function () {
  const link = channels.whatsappLink('+39 333 123 4567', 'Ciao, come va?');
  assert.ok(link.indexOf('https://wa.me/393331234567') === 0);
  assert.ok(link.indexOf('Ciao%2C%20come%20va%3F') > 0);
  assert.strictEqual(channels.whatsappLink('', 'x'), '');
});

test('parseTelegramUpdate: legge codice, chat e tipo', function () {
  const parsed = channels.parseTelegramUpdate({
    message: { chat: { id: 555, type: 'private' }, from: { first_name: 'Mario', last_name: 'Rossi' }, text: '/start ab12cd34' }
  });
  assert.strictEqual(parsed.chatId, '555');
  assert.strictEqual(parsed.code, 'AB12CD34');
  assert.strictEqual(parsed.name, 'Mario Rossi');
  assert.strictEqual(parsed.isPrivate, true);
  assert.strictEqual(channels.parseTelegramUpdate({}), null);
  assert.strictEqual(channels.parseTelegramUpdate({ message: { chat: { id: 1 }, text: 'ciao' } }).code, '');
});

/* ---------------- tema ---------------- */

test('normalizePalette: accetta solo colori esadecimali validi', function () {
  const palette = theme.normalizePalette({ cream: '#ffffff', red: 'rosso', charcoal: '#12345' });
  assert.strictEqual(palette.cream, '#FFFFFF');
  assert.strictEqual(palette.red, theme.DEFAULT_PALETTE.red);
  assert.strictEqual(palette.charcoal, theme.DEFAULT_PALETTE.charcoal);
});

test('tokens: il tema chiaro resta leggibile con i colori predefiniti', function () {
  const light = theme.tokens(theme.DEFAULT_PALETTE, 'light');
  assert.ok(theme.contrast(light['ink'], light['bg']) >= 7, 'testo su sfondo');
  assert.ok(theme.contrast(light['accent-ink'], light['accent']) >= 4.5, 'testo sul pulsante principale');
  assert.ok(theme.contrast(light['muted'], light['bg']) >= 4.5, 'testo secondario');
});

test('tokens: anche il tema scuro mantiene i contrasti', function () {
  const dark = theme.tokens(theme.DEFAULT_PALETTE, 'dark');
  assert.ok(theme.contrast(dark['ink'], dark['bg']) >= 7);
  assert.ok(theme.contrast(dark['accent-ink'], dark['accent']) >= 4.5);
  assert.ok(theme.contrast(dark['muted'], dark['bg']) >= 4.5);
});

test('tokens: un rosso troppo chiaro viene scurito fino al contrasto minimo', function () {
  const light = theme.tokens({ cream: '#FFFFFF', red: '#FFE0E0', charcoal: '#222222' }, 'light');
  assert.ok(theme.contrast(light['accent'], light['bg']) >= 4.5, 'il pulsante deve restare leggibile');
});

test('tokens: un grigio troppo chiaro viene scurito come testo', function () {
  const light = theme.tokens({ cream: '#F4ECDD', red: '#B42A24', charcoal: '#B0B0B0' }, 'light');
  assert.ok(theme.contrast(light['ink'], light['bg']) >= 7);
});

test('tokens: espone anche i nomi storici usati dal foglio di stile', function () {
  const light = theme.tokens(theme.DEFAULT_PALETTE, 'light');
  assert.ok(light['lime'] && light['lime-soft'], 'gli alias devono esserci');
  assert.ok(light['panel'] && light['panel-ink']);
});

test('warnings: segnala una combinazione illeggibile', function () {
  const list = theme.warnings({ cream: '#FFFFF0', red: '#FFFDF0', charcoal: '#FFFDEB' });
  assert.ok(list.length >= 1);
  assert.deepStrictEqual(theme.warnings(theme.DEFAULT_PALETTE), []);
});

test('mix: interpola due colori', function () {
  assert.strictEqual(theme.mix('#000000', '#FFFFFF', 0.5), '#808080');
  assert.strictEqual(theme.mix('#000000', '#FFFFFF', 0), '#000000');
  assert.strictEqual(theme.mix('#000000', '#FFFFFF', 1), '#FFFFFF');
});
