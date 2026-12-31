/* Fuel Coach — canali esterni di messaggistica (email, Telegram, WhatsApp).
   Le chiavi vivono solo nelle variabili d'ambiente del server: il browser vede
   soltanto quali canali sono attivi. Nessuna funzione lancia eccezioni verso
   l'API: ogni invio riporta esito e motivo. */
'use strict';

const mailer = require('./mailer.js');

const TIMEOUT_MS = 12000;
const WHATSAPP_GRAPH = 'https://graph.facebook.com/v21.0';
const TELEGRAM_API = 'https://api.telegram.org';

/* L'email si può configurare anche dal pannello dell'amministratore: le chiavi
   salvate nell'archivio (cifrate) arrivano qui come variabili d'ambiente
   equivalenti, senza che mai escano verso il browser. */
let envSource = null;
function useEnvSource(fn) { envSource = typeof fn === 'function' ? fn : null; }
/* Ogni esito di consegna (riuscito o no) può essere registrato dal server: il
   registro conserva solo canale, esito, motivo e destinatario mascherato. */
let deliverySink = null;
function useDeliverySink(fn) { deliverySink = typeof fn === 'function' ? fn : null; }
function source() { return (envSource && envSource()) || process.env; }
function env(name) { return String(source()[name] || '').trim(); }

/* ---------------- contatti ---------------- */

const DEFAULT_CONTACT = Object.freeze({
  email: '',
  whatsapp: '',
  telegramChatId: '',
  telegramName: '',
  pref: { email: false, telegram: false, whatsapp: false, app: true },
  linkCode: '',
  linkCodeExpiresAt: 0
});

function isEmail(value) {
  const text = String(value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(text) ? text.slice(0, 120) : '';
}

/* Numero in formato internazionale senza "+": 39 + 10 cifre per l'Italia,
   8-15 cifre negli altri casi. Restituisce '' se non è utilizzabile. */
function normalizePhone(value) {
  let text = String(value || '').replace(/[\s().-]/g, '');
  if (!text) return '';
  if (text.indexOf('00') === 0) text = text.slice(2);
  if (text.charAt(0) === '+') text = text.slice(1);
  /* Numeri italiani scritti senza prefisso: 0 + numero fisso, oppure
     cellulare di 10 cifre che comincia per 3. */
  if (/^0\d{6,11}$/.test(text)) text = '39' + text.slice(1);
  if (/^3\d{9}$/.test(text)) text = '39' + text;
  if (!/^[1-9]\d{7,14}$/.test(text)) return '';
  return text;
}

function normalizePref(raw, fallback) {
  const base = fallback || DEFAULT_CONTACT.pref;
  const out = {};
  ['email', 'telegram', 'whatsapp', 'app'].forEach(function (key) {
    out[key] = raw && typeof raw[key] === 'boolean' ? raw[key] : !!base[key];
  });
  return out;
}

/* Copia valida di un contatto: conserva codice di collegamento e preferenze
   già presenti, ignora qualsiasi campo sconosciuto. */
function normalizeContact(raw, prev) {
  const incoming = raw && typeof raw === 'object' ? raw : {};
  const previous = prev && typeof prev === 'object' ? prev : {};
  const email = incoming.email !== undefined ? isEmail(incoming.email) : String(previous.email || '');
  const whatsapp = incoming.whatsapp !== undefined ? normalizePhone(incoming.whatsapp) : String(previous.whatsapp || '');
  const telegramChatId = incoming.telegramChatId !== undefined
    ? String(incoming.telegramChatId || '').replace(/[^0-9-]/g, '').slice(0, 24)
    : String(previous.telegramChatId || '');
  const telegramName = incoming.telegramName !== undefined
    ? String(incoming.telegramName || '').trim().slice(0, 80)
    : String(previous.telegramName || '').slice(0, 80);
  return {
    email: email,
    whatsapp: whatsapp,
    telegramChatId: telegramChatId,
    telegramName: telegramName,
    pref: normalizePref(incoming.pref, previous.pref),
    linkCode: String(previous.linkCode || ''),
    linkCodeExpiresAt: Number(previous.linkCodeExpiresAt) || 0
  };
}

/* ---------------- stato dei canali ---------------- */

function config() {
  const email = mailer.config(source());
  return {
    /* La verifica del dominio si fa dal pannello (`/api/email-config/test` o
       «Controlla i canali»): un'email non verificata non è un canale pronto,
       e resta facoltativa. */
    email: {
      key: email.ready ? email.key : '',
      from: email.from,
      provider: email.name,
      label: email.label,
      ready: email.ready,
      missing: email.missing,
      verified: String(source().EMAIL_VERIFIED || '') === '1'
    },
    telegram: { token: env('TELEGRAM_BOT_TOKEN'), username: env('TELEGRAM_BOT_USERNAME').replace(/^@/, '') },
    whatsapp: { token: env('WHATSAPP_TOKEN'), phoneId: env('WHATSAPP_PHONE_NUMBER_ID'), verify: env('WHATSAPP_VERIFY_TOKEN') }
  };
}

function status() {
  const c = config();
  return {
    email: {
      configured: c.email.ready,
      /* «pronto» vuol dire configurata **e** verificata: un'email non
         verificata si legge come facoltativa, non promette consegna. */
      verified: c.email.ready && c.email.verified,
      ready: c.email.ready && c.email.verified,
      from: c.email.from,
      provider: c.email.provider,
      providerLabel: c.email.label,
      missing: c.email.missing
    },
    telegram: { configured: !!c.telegram.token, username: c.telegram.username },
    whatsapp: { configured: !!(c.whatsapp.token && c.whatsapp.phoneId) },
    /* Il piano gratuito di Resend consegna solo all'indirizzo del titolare
       dell'account finché il dominio non è verificato. */
    notes: {
      email: 'Con Resend il piano gratuito consegna solo all’indirizzo del titolare finché il dominio non è verificato.',
      whatsapp: 'WhatsApp Cloud API invia messaggi liberi solo entro 24 ore dall’ultimo messaggio dell’utente; fuori da quella finestra serve un template approvato.',
      telegram: 'Telegram richiede solo un bot creato con BotFather: nessun costo.'
    },
    providers: mailer.providers()
  };
}

/* Diagnostica: dice cosa manca davvero, interrogando i fornitori. Serve al
   pannello Canali per non far indovinare all'amministratore. */
async function diagnose() {
  const c = config();
  const out = { checkedAt: Date.now(), email: null, telegram: null, whatsapp: null };

  out.email = await mailer.verify({ config: mailer.config(source()) });

  if (!c.telegram.token) {
    out.telegram = { configured: false, ok: false, error: 'manca TELEGRAM_BOT_TOKEN' };
  } else {
    try {
      const me = await telegramMe();
      const info = await telegramWebhookInfo();
      out.telegram = {
        configured: true,
        ok: true,
        bot: String(me.username || ''),
        name: String(me.first_name || ''),
        webhook: info.url,
        pending: info.pending,
        lastError: info.lastError,
        lastErrorAt: info.lastErrorAt
      };
    } catch (e) {
      out.telegram = { configured: true, ok: false, error: (e && e.message) || 'bot non raggiungibile' };
    }
  }

  if (!(c.whatsapp.token && c.whatsapp.phoneId)) {
    out.whatsapp = {
      configured: false,
      ok: false,
      error: 'mancano WHATSAPP_TOKEN e WHATSAPP_PHONE_NUMBER_ID',
      fallback: 'Il collegamento diretto wa.me funziona comunque: il messaggio si apre in WhatsApp con il testo già pronto.'
    };
  } else {
    try {
      const response = await post(WHATSAPP_GRAPH + '/' + encodeURIComponent(c.whatsapp.phoneId) +
        '?fields=display_phone_number,verified_name,quality_rating', {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + c.whatsapp.token }
      });
      const text = await response.text().catch(function () { return ''; });
      if (!response.ok) throw new Error('WhatsApp HTTP ' + response.status + ' ' + text.slice(0, 120));
      let data = {};
      try { data = JSON.parse(text || '{}'); } catch (e) { data = {}; }
      out.whatsapp = {
        configured: true,
        ok: true,
        number: String(data.display_phone_number || ''),
        name: String(data.verified_name || ''),
        quality: String(data.quality_rating || '')
      };
    } catch (e) {
      out.whatsapp = { configured: true, ok: false, error: (e && e.message) || 'numero non raggiungibile' };
    }
  }

  return out;
}

async function post(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, TIMEOUT_MS);
  try {
    return await fetch(url, Object.assign({}, options, { signal: controller.signal }));
  } finally {
    clearTimeout(timer);
  }
}

async function responseDetail(response) {
  try {
    if (typeof response.text === 'function') {
      const text = await response.text();
      return text.slice(0, 200);
    }
  } catch (e) { /* corpo non leggibile */ }
  return '';
}

/* ---------------- invio ---------------- */

async function sendEmail(to, text, subject) {
  const sent = await mailer.send({ to: to, text: text, subject: subject || 'Fuel Coach' }, { config: mailer.config(source()) });
  if (!sent.ok) return { ok: false, error: sent.error };
  return { ok: true, provider: sent.provider };
}

async function sendTelegram(chatId, text) {
  const c = config().telegram;
  if (!c.token) return { ok: false, error: 'Telegram non configurato (TELEGRAM_BOT_TOKEN)' };
  const response = await post(TELEGRAM_API + '/bot' + c.token + '/sendMessage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true })
  });
  if (!response.ok) return { ok: false, error: 'Telegram HTTP ' + response.status };
  return { ok: true };
}

async function sendWhatsApp(to, text) {
  const c = config().whatsapp;
  if (!c.token || !c.phoneId) return { ok: false, error: 'WhatsApp non configurato (WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID)' };
  const response = await post(WHATSAPP_GRAPH + '/' + encodeURIComponent(c.phoneId) + '/messages', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: to, type: 'text', text: { body: text.slice(0, 4000) } })
  });
  if (!response.ok) return { ok: false, error: 'WhatsApp HTTP ' + response.status + ' ' + (await responseDetail(response)) };
  return { ok: true };
}

/* Collegamento "clicca e scrivi": funziona sempre, anche senza Cloud API,
   e apre WhatsApp con il testo già pronto. */
function whatsappLink(phone, text) {
  const number = normalizePhone(phone);
  if (!number) return '';
  return 'https://wa.me/' + number + (text ? '?text=' + encodeURIComponent(String(text).slice(0, 900)) : '');
}

/* Invia il testo sui canali richiesti e disponibili per il contatto.
   Non lancia: restituisce { channel: { ok, error } }. */
async function deliver(contact, text, options) {
  const opts = options || {};
  const body = String(text || '').trim();
  const results = {};
  if (!body) return results;
  const wanted = Array.isArray(opts.channels) ? opts.channels : null;
  const target = normalizeContact(contact, contact);
  const pref = target.pref || DEFAULT_CONTACT.pref;
  const conf = config();

  function wantedChannel(name) {
    return (wanted ? wanted.indexOf(name) >= 0 : !!pref[name]);
  }

  if (wantedChannel('email')) {
    if (!conf.email.key) results.email = { ok: false, error: 'canale non configurato sul server' };
    /* Un'email non verificata non promette consegna: non si tenta l'invio, e
       l'app resta la via che arriva sempre. */
    else if (!conf.email.verified) results.email = { ok: false, error: 'email non verificata: il dominio non è verificato' };
    else if (!target.email) results.email = { ok: false, error: 'indirizzo email assente' };
    else {
      try { results.email = await sendEmail(target.email, body, opts.subject); }
      catch (e) { results.email = { ok: false, error: e.message }; }
    }
  }
  if (wantedChannel('telegram')) {
    if (!conf.telegram.token) results.telegram = { ok: false, error: 'canale non configurato sul server' };
    else if (!target.telegramChatId) results.telegram = { ok: false, error: 'Telegram non collegato' };
    else {
      try { results.telegram = await sendTelegram(target.telegramChatId, body); }
      catch (e) { results.telegram = { ok: false, error: e.message }; }
    }
  }
  if (wantedChannel('whatsapp')) {
    if (!conf.whatsapp.token || !conf.whatsapp.phoneId) results.whatsapp = { ok: false, error: 'canale non configurato sul server' };
    else if (!target.whatsapp) results.whatsapp = { ok: false, error: 'numero WhatsApp assente' };
    else {
      try { results.whatsapp = await sendWhatsApp(target.whatsapp, body); }
      catch (e) { results.whatsapp = { ok: false, error: e.message }; }
    }
  }
  if (deliverySink) {
    Object.keys(results).forEach(function (channel) {
      const result = results[channel] || {};
      try {
        deliverySink({
          channel: channel,
          ok: !!result.ok,
          error: result.ok ? '' : String(result.error || ''),
          target: target
        });
      } catch (e) { /* il registro non deve bloccare l'invio */ }
    });
  }
  return results;
}

/* Invia a più destinatari con concorrenza limitata: resend/telegram non devono
   rallentare una notifica a un gruppo numeroso. `options.channelsFor(item)` può
   dire, destinatario per destinatario, su quali canali provare: un canale spento
   dalla persona non si tenta nemmeno. */
async function deliverMany(targets, text, options) {
  const list = Array.isArray(targets) ? targets : [];
  const opts = options || {};
  const out = [];
  const size = 4;
  for (let i = 0; i < list.length; i += size) {
    const chunk = list.slice(i, i + size);
    const done = await Promise.all(chunk.map(function (item) {
      if (!item || !item.contact) return Promise.resolve({ id: item && item.id, results: {} });
      const forItem = typeof opts.channelsFor === 'function'
        ? Object.assign({}, opts, { channels: opts.channelsFor(item) || [] })
        : opts;
      if (Array.isArray(forItem.channels) && !forItem.channels.length) {
        return Promise.resolve({ id: item.id, results: {} });
      }
      return deliver(item.contact, text, forItem).then(function (results) {
        return { id: item.id, results: results };
      }).catch(function (e) {
        return { id: item.id, results: { errore: { ok: false, error: e.message } } };
      });
    }));
    out.push.apply(out, done);
  }
  return out;
}

/* ---------------- Telegram: collegamento dell'account ---------------- */

/* Legge gli aggiornamenti del bot e cerca un messaggio "/start CODICE". */
async function telegramUpdates(limit) {
  const c = config().telegram;
  if (!c.token) throw new Error('Telegram non configurato: imposta TELEGRAM_BOT_TOKEN');
  const url = TELEGRAM_API + '/bot' + c.token + '/getUpdates?timeout=0&allowed_updates=' +
    encodeURIComponent(JSON.stringify(['message'])) + '&limit=' + (Number(limit) || 50);
  const response = await post(url, { method: 'GET' });
  if (!response.ok) throw new Error('Telegram HTTP ' + response.status);
  const data = await response.json();
  return Array.isArray(data && data.result) ? data.result : [];
}

async function telegramMe() {
  const c = config().telegram;
  if (!c.token) throw new Error('Telegram non configurato: imposta TELEGRAM_BOT_TOKEN');
  const response = await post(TELEGRAM_API + '/bot' + c.token + '/getMe', { method: 'GET' });
  if (!response.ok) throw new Error('Telegram HTTP ' + response.status);
  const data = await response.json();
  return (data && data.result) || {};
}

/* Registra il webhook: con un servizio che dorme quando è inattivo il polling
   non riceve nulla, mentre Telegram consegna ogni messaggio al nostro indirizzo. */
async function setTelegramWebhook(url, secret) {
  const c = config().telegram;
  if (!c.token) throw new Error('Telegram non configurato: imposta TELEGRAM_BOT_TOKEN');
  const body = { url: url, allowed_updates: ['message'] };
  if (secret) body.secret_token = secret;
  const response = await post(TELEGRAM_API + '/bot' + c.token + '/setWebhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(function () { return {}; });
  if (!response.ok || !data.ok) throw new Error('Telegram setWebhook: ' + (data.description || ('HTTP ' + response.status)));
  return true;
}

/* Legge lo stato del webhook: se è registrato Telegram consegna i messaggi
   anche quando il servizio dorme, senza dipendere dal polling. */
async function telegramWebhookInfo() {
  const c = config().telegram;
  if (!c.token) throw new Error('Telegram non configurato: imposta TELEGRAM_BOT_TOKEN');
  const response = await post(TELEGRAM_API + '/bot' + c.token + '/getWebhookInfo', { method: 'GET' });
  if (!response.ok) throw new Error('Telegram HTTP ' + response.status);
  const data = await response.json().catch(function () { return {}; });
  const info = (data && data.result) || {};
  return {
    url: String(info.url || ''),
    pending: Number(info.pending_update_count) || 0,
    lastError: String(info.last_error_message || ''),
    lastErrorAt: Number(info.last_error_date) ? Number(info.last_error_date) * 1000 : 0
  };
}

/* Estrae codice di collegamento e testo da un aggiornamento Telegram. */
function parseTelegramUpdate(update) {
  const message = update && update.message;
  if (!message || !message.chat) return null;
  const text = String(message.text || '').trim();
  const chatId = String(message.chat.id || '');
  const from = message.from || {};
  const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || from.username || '';
  const match = text.match(/^\/start(?:@\w+)?\s+([A-Za-z0-9]{4,16})/);
  return {
    updateId: Math.max(0, Number(update.update_id) || 0),
    chatId: chatId,
    text: text,
    code: match ? match[1].toUpperCase() : '',
    name: name.slice(0, 80),
    isPrivate: message.chat.type === 'private'
  };
}

module.exports = {
  useEnvSource,
  useDeliverySink,
  DEFAULT_CONTACT,
  isEmail,
  normalizePhone,
  normalizeContact,
  config,
  status,
  diagnose,
  deliver,
  deliverMany,
  whatsappLink,
  telegramUpdates,
  telegramMe,
  setTelegramWebhook,
  telegramWebhookInfo,
  parseTelegramUpdate
};
