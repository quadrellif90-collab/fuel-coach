'use strict';

/* Verifica in ambiente di test della consegna di email e notifiche senza
   inviare comunicazioni reali: il trasporto HTTP è sostituito da un finto
   trasporto locale o iniettato, quindi nessuna richiesta esce dalla macchina.
   Non usa chiavi, destinatari o servizi reali. */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const mailer = require('../mailer.js');
const channels = require('../channels.js');
const push = require('../push.js');

function receiverKeys() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey(null, 'uncompressed').toString('base64url'),
    auth: crypto.randomBytes(16).toString('base64url')
  };
}

test('mailer.send: consegna simulata con fetch iniettato, nessuna rete reale', async function () {
  const seen = [];
  const result = await mailer.send(
    { to: 'atleta@example.test', subject: 'Prova in ambiente di test', text: 'Messaggio sintetico' },
    {
      env: { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'prova', EMAIL_FROM: 'Fuel Coach <posta@example.test>' },
      fetch: async function (url, options) {
        seen.push({ url: url, options: options });
        return { ok: true, status: 200, text: async function () { return '{"id":"test-only"}'; } };
      }
    }
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.provider, 'resend');
  assert.equal(seen.length, 1, 'una sola chiamata al trasporto simulato');
  assert.equal(seen[0].url, 'https://api.resend.com/emails');
  assert.equal(seen[0].options.method, 'POST');
  assert.equal(JSON.parse(seen[0].options.body).to[0], 'atleta@example.test');
});

test('channels.deliver: email, Telegram e WhatsApp simulati, nessun invio reale', async function () {
  const original = global.fetch;
  const seen = [];
  const env = {
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 'prova',
    EMAIL_FROM: 'Fuel Coach <posta@example.test>',
    EMAIL_VERIFIED: '1',
    TELEGRAM_BOT_TOKEN: 'bot-prova',
    WHATSAPP_TOKEN: 'wa-prova',
    WHATSAPP_PHONE_NUMBER_ID: '12345'
  };
  channels.useEnvSource(function () { return env; });
  global.fetch = async function (url, options) {
    seen.push({ url: String(url), options: options || {} });
    return {
      ok: true,
      status: 200,
      text: async function () { return '{"ok":true}'; },
      json: async function () { return { ok: true }; }
    };
  };
  try {
    const results = await channels.deliver(
      {
        email: 'atleta@example.test',
        telegramChatId: '424242',
        whatsapp: '393331234567',
        pref: { email: true, telegram: true, whatsapp: true, app: true }
      },
      'Avviso sintetico di prova: nessun destinatario reale.',
      { channels: ['email', 'telegram', 'whatsapp'], subject: 'Prova ambiente test' }
    );
    assert.deepEqual(Object.keys(results).sort(), ['email', 'telegram', 'whatsapp']);
    assert.equal(results.email.ok, true, JSON.stringify(results.email));
    assert.equal(results.telegram.ok, true, JSON.stringify(results.telegram));
    assert.equal(results.whatsapp.ok, true, JSON.stringify(results.whatsapp));
    assert.equal(seen.length, 3, 'tre chiamate simulate, nessuna chiamata reale');
    assert.ok(seen.some(function (call) { return call.url === 'https://api.resend.com/emails'; }));
    const telegram = seen.find(function (call) { return call.url.indexOf('https://api.telegram.org/bot') === 0; });
    assert.ok(telegram, 'chiamata Telegram simulata');
    assert.equal(JSON.parse(telegram.options.body).chat_id, '424242');
    const whatsapp = seen.find(function (call) { return call.url.indexOf('https://graph.facebook.com/v21.0/12345/messages') === 0; });
    assert.ok(whatsapp, 'chiamata WhatsApp simulata');
    assert.equal(JSON.parse(whatsapp.options.body).to, '393331234567');
  } finally {
    global.fetch = original;
    channels.useEnvSource(null);
  }
});

test('channels.deliver: email configurata ma non verificata non chiama il trasporto', async function () {
  const original = global.fetch;
  let calls = 0;
  channels.useEnvSource(function () {
    return {
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 'prova',
      EMAIL_FROM: 'Fuel Coach <posta@example.test>'
    };
  });
  global.fetch = async function () { calls += 1; return { ok: true, status: 200, text: async function () { return ''; } }; };
  try {
    const results = await channels.deliver(
      { email: 'atleta@example.test', pref: { email: true, app: true } },
      'Messaggio sintetico',
      { channels: ['email'] }
    );
    assert.equal(results.email.ok, false);
    assert.match(results.email.error, /non verificata/);
    assert.equal(calls, 0, 'nessuna richiesta simulata senza dominio verificato');
  } finally {
    global.fetch = original;
    channels.useEnvSource(null);
  }
});

test('push.send: consegna simulata con fetcher iniettato, nessun servizio push reale', async function () {
  const vapid = push.generateVapid();
  const keys = receiverKeys();
  let calls = 0;
  const result = await push.send(
    {
      id: 'pw_sintetica',
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-only',
      p256dh: keys.p256dh,
      auth: keys.auth
    },
    JSON.stringify({ title: 'Fuel Coach', body: 'Avviso sintetico' }),
    {
      vapid: vapid,
      subject: 'https://fuel-coach.test',
      fetcher: async function (url, options) {
        calls += 1;
        assert.equal(url, 'https://fcm.googleapis.com/fcm/send/test-only');
        assert.equal(options.method, 'POST');
        assert.equal(options.headers['Content-Encoding'], 'aes128gcm');
        return new Response('', { status: 201 });
      }
    }
  );
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.status, 201);
  assert.equal(calls, 1, 'una sola chiamata al servizio push simulato');
});

test('documento decisionale: opzioni, dimensioni, sintesi senza duplicati e decisioni richieste', function () {
  const root = path.join(__dirname, '..');
  const doc = fs.readFileSync(path.join(root, 'Docs/MODELLO-DISTRIBUZIONE.md'), 'utf8');
  ['M2-04', 'M3-06', 'M4-04', 'M5-01', 'M5-02', 'M5-04', 'M5-05', 'M15-04', 'M15-05'].forEach(function (id) {
    assert.ok(doc.indexOf('`' + id + '`') >= 0, 'passo collegato mancante: ' + id);
  });
  assert.match(doc, /M15-05.*duplicato|duplicato.*M15-05/i, 'M15-05 va trattato come duplicato di M5-01');
  [
    'A. Installazione dedicata',
    'B. Servizio SaaS multi-tenant',
    'C. Licenza d\'uso',
    'Isolamento dati',
    'Autenticazione/autorizzazioni',
    'Schema/database',
    'Backup/ripristino',
    'Aggiornamenti e supporto',
    'Costi infrastrutturali',
    'Pagamenti/fatturazione',
    'SLA e responsabilità operative'
  ].forEach(function (part) {
    assert.ok(doc.indexOf(part) >= 0, 'parte mancante: ' + part);
  });
  for (let n = 1; n <= 12; n += 1) {
    assert.ok(doc.indexOf('D-DIST-' + String(n).padStart(2, '0')) >= 0, 'decisione mancante: D-DIST-' + n);
  }
  assert.match(doc, /Nessuna decisione è ancora\s+registrata/i);
  assert.match(doc, /Non viene\s+riscritto il database|Nessuna riscrittura dello schema/i);
  assert.match(doc, /non è stata inviata alcuna email/i);
  assert.match(doc, /test\/distribution-delivery\.test\.js/);
  assert.match(doc, /https:\/\/supabase\.com\/pricing/);
  assert.match(doc, /https:\/\/resend\.com\/pricing/);
});
