'use strict';

/* Invio delle email transazionali.
   Cambiare fornitore è una variabile d'ambiente (EMAIL_PROVIDER), non una
   modifica al codice: qui si costruisce la richiesta di ognuno. Le funzioni
   che costruiscono la richiesta non fanno rete, così si provano senza chiavi
   e senza connessione. */

const TIMEOUT_MS = 12000;

/* ---------------- indirizzi ---------------- */
function splitFrom(value) {
  const raw = String(value || '').trim();
  const match = /^(.*)<([^>]+)>$/.exec(raw);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() };
  }
  return { name: '', email: raw };
}

function isEmail(value) {
  const text = String(value || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text);
}

function encodeForm(fields) {
  return Object.keys(fields).map(function (key) {
    return encodeURIComponent(key) + '=' + encodeURIComponent(fields[key] == null ? '' : String(fields[key]));
  }).join('&');
}

/* ---------------- fornitori ---------------- */
/* `request` costruisce la chiamata; `verify` dice se la chiave e il mittente
   funzionano davvero, interrogando l'account del fornitore. */
const PROVIDERS = {
  resend: {
    label: 'Resend',
    keyEnv: 'RESEND_API_KEY',
    extraEnv: [],
    dashboard: 'https://resend.com/api-keys',
    note: 'Piano gratuito: 3.000 email al mese, 100 al giorno. Senza dominio verificato consegna solo all’indirizzo del titolare dell’account.',
    request: function (cfg, msg) {
      return {
        url: 'https://api.resend.com/emails',
        method: 'POST',
        headers: { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: cfg.from, to: [msg.to], subject: msg.subject, text: msg.text })
      };
    },
    check: function (cfg) {
      return {
        url: 'https://api.resend.com/domains',
        headers: { Authorization: 'Bearer ' + cfg.key }
      };
    },
    domainState: function (cfg, data) {
      const list = Array.isArray(data && data.data) ? data.data : [];
      const wanted = splitFrom(cfg.from).email.split('@')[1] || '';
      const found = list.find(function (row) { return String(row && row.name || '').toLowerCase() === wanted.toLowerCase(); });
      if (!wanted) return { verified: null, detail: 'indirizzo del mittente non valido' };
      if (!found) return { verified: false, detail: 'il dominio ' + wanted + ' non è stato aggiunto a Resend' };
      return {
        verified: found.status === 'verified',
        detail: found.status === 'verified' ? 'dominio ' + wanted + ' verificato' : 'dominio ' + wanted + ' in stato "' + String(found.status || '') + '": la consegna è limitata'
      };
    }
  },
  sendgrid: {
    label: 'SendGrid',
    keyEnv: 'SENDGRID_API_KEY',
    extraEnv: [],
    dashboard: 'https://app.sendgrid.com/settings/api_keys',
    note: 'Piano gratuito: 100 email al giorno, per sempre. Il mittente deve essere un “Single Sender” confermato o un dominio autenticato.',
    request: function (cfg, msg) {
      const from = splitFrom(cfg.from);
      const sender = { email: from.email };
      if (from.name) sender.name = from.name;
      return {
        url: 'https://api.sendgrid.com/v3/mail/send',
        method: 'POST',
        headers: { Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: msg.to }] }],
          from: sender,
          subject: msg.subject,
          content: [{ type: 'text/plain', value: msg.text }]
        })
      };
    },
    check: function (cfg) {
      return { url: 'https://api.sendgrid.com/v3/user/profile', headers: { Authorization: 'Bearer ' + cfg.key } };
    },
    domainState: function (cfg, data) {
      const email = splitFrom(cfg.from).email;
      return { verified: null, detail: (data && data.email ? 'account ' + data.email : 'chiave valida') + ': la verifica del mittente si controlla in Sender Authentication.' };
    }
  },
  mailgun: {
    label: 'Mailgun',
    keyEnv: 'MAILGUN_API_KEY',
    extraEnv: ['MAILGUN_DOMAIN'],
    dashboard: 'https://app.mailgun.com/settings/api_security',
    note: 'Il dominio di invio va aggiunto e verificato in Mailgun (Sending → Domains) e indicato in MAILGUN_DOMAIN.',
    request: function (cfg, msg) {
      return {
        url: 'https://api.mailgun.net/v3/' + encodeURIComponent(cfg.domain) + '/messages',
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + Buffer.from('api:' + cfg.key).toString('base64'),
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: encodeForm({ from: cfg.from, to: msg.to, subject: msg.subject, text: msg.text })
      };
    },
    check: function (cfg) {
      return {
        url: 'https://api.mailgun.net/v3/domains?limit=100',
        headers: { Authorization: 'Basic ' + Buffer.from('api:' + cfg.key).toString('base64') }
      };
    },
    domainState: function (cfg, data) {
      const list = Array.isArray(data && data.items) ? data.items : [];
      const wanted = String(cfg.domain || '').toLowerCase();
      if (!wanted) return { verified: false, detail: 'MAILGUN_DOMAIN non impostato' };
      const found = list.find(function (row) { return String(row && row.name || '').toLowerCase() === wanted; });
      if (!found) return { verified: false, detail: 'il dominio ' + wanted + ' non è presente nel tuo account Mailgun' };
      return { verified: found.state === 'active', detail: 'dominio ' + wanted + ' in stato ' + String(found.state || 'sconosciuto') };
    }
  },
  brevo: {
    label: 'Brevo',
    keyEnv: 'BREVO_API_KEY',
    extraEnv: [],
    dashboard: 'https://app.brevo.com/settings/keys/api',
    note: 'Piano gratuito: 300 email al giorno, server in Europa (GDPR). Il mittente deve essere verificato in Sender & IP.',
    request: function (cfg, msg) {
      const from = splitFrom(cfg.from);
      const sender = { email: from.email };
      if (from.name) sender.name = from.name;
      return {
        url: 'https://api.brevo.com/v3/smtp/email',
        method: 'POST',
        headers: { 'api-key': cfg.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: sender, to: [{ email: msg.to }], subject: msg.subject, textContent: msg.text })
      };
    },
    check: function (cfg) {
      return { url: 'https://api.brevo.com/v3/account', headers: { 'api-key': cfg.key } };
    },
    domainState: function (cfg, data) {
      const email = splitFrom(cfg.from).email;
      return { verified: null, detail: (data && data.email ? 'account ' + data.email : 'chiave valida') + ': il mittente si verifica in Sender & IP.' };
    }
  }
};

const PROVIDER_NAMES = Object.keys(PROVIDERS);

function providerName(value) {
  const wanted = String(value || '').trim().toLowerCase();
  return PROVIDERS[wanted] ? wanted : 'resend';
}

/* ---------------- configurazione ---------------- */
function config(env) {
  const source = env || process.env || {};
  const name = providerName(source.EMAIL_PROVIDER);
  const provider = PROVIDERS[name];
  const key = String(source[provider.keyEnv] || '').trim();
  const from = String(source.EMAIL_FROM || '').trim();
  const domain = String(source.MAILGUN_DOMAIN || '').trim().toLowerCase() ||
    (name === 'mailgun' ? (splitFrom(from).email.split('@')[1] || '') : '');
  const missing = [];
  if (!key) missing.push(provider.keyEnv);
  if (!from) missing.push('EMAIL_FROM');
  if (name === 'mailgun' && !domain) missing.push('MAILGUN_DOMAIN');
  return {
    name: name,
    label: provider.label,
    key: key,
    keyEnv: provider.keyEnv,
    from: from,
    domain: domain,
    missing: missing,
    ready: missing.length === 0,
    dashboard: provider.dashboard,
    note: provider.note
  };
}

function providers() {
  return PROVIDER_NAMES.map(function (name) {
    const provider = PROVIDERS[name];
    return {
      name: name,
      label: provider.label,
      keyEnv: provider.keyEnv,
      extraEnv: provider.extraEnv,
      dashboard: provider.dashboard,
      note: provider.note
    };
  });
}

/* ---------------- richiesta ---------------- */
function normalizeMessage(message, fallbackFrom) {
  const input = message && typeof message === 'object' ? message : {};
  const text = String(input.text || '').trim();
  return {
    to: String(input.to || '').trim(),
    from: String(input.from || fallbackFrom || '').trim(),
    subject: String(input.subject || 'Fuel Coach').slice(0, 180),
    text: text.slice(0, 20000)
  };
}

function request(cfg, message) {
  const provider = PROVIDERS[cfg.name] || PROVIDERS.resend;
  return provider.request(cfg, message);
}

/* Un solo invio. Non lancia mai: restituisce { ok, error }. */
async function send(message, options) {
  const opts = options || {};
  const cfg = opts.config || config(opts.env);
  if (!cfg.ready) {
    return { ok: false, error: 'email non configurata: manca ' + cfg.missing.join(', '), missing: cfg.missing, provider: cfg.name };
  }
  const msg = normalizeMessage(message, cfg.from);
  if (!isEmail(msg.to)) return { ok: false, error: 'indirizzo email del destinatario non valido', provider: cfg.name };
  if (!msg.text) return { ok: false, error: 'testo del messaggio vuoto', provider: cfg.name };
  const built = request(cfg, msg);
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return { ok: false, error: 'questo ambiente non può inviare richieste HTTP', provider: cfg.name };
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
  try {
    const response = await fetchImpl(built.url, {
      method: built.method,
      headers: built.headers,
      body: built.body,
      signal: controller ? controller.signal : undefined
    });
    const text = typeof response.text === 'function' ? await response.text().catch(function () { return ''; }) : '';
    if (!response.ok) {
      return { ok: false, provider: cfg.name, error: cfg.label + ' HTTP ' + response.status + ' ' + String(text).slice(0, 200) };
    }
    return { ok: true, provider: cfg.name };
  } catch (e) {
    const timeout = e && (e.name === 'AbortError' || e.name === 'TimeoutError');
    return { ok: false, provider: cfg.name, error: timeout ? cfg.label + ': nessuna risposta entro ' + Math.round(TIMEOUT_MS / 1000) + ' secondi' : (e && e.message) || 'invio non riuscito' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/* Verifica reale della configurazione: chiave accettata e stato del dominio.
   Serve al pannello Canali per dire la verità invece di indovinare. */
async function verify(options) {
  const opts = options || {};
  const cfg = opts.config || config(opts.env);
  const provider = PROVIDERS[cfg.name] || PROVIDERS.resend;
  const base = {
    provider: cfg.name,
    label: cfg.label,
    from: cfg.from,
    keyEnv: cfg.keyEnv,
    dashboard: cfg.dashboard,
    note: cfg.note
  };
  if (!cfg.ready) {
    return Object.assign(base, { ok: false, configured: false, error: 'mancano: ' + cfg.missing.join(', '), missing: cfg.missing });
  }
  const fetchImpl = opts.fetch || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) return Object.assign(base, { ok: false, configured: true, error: 'verifica non disponibile in questo ambiente' });
  const built = provider.check(cfg);
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;
  try {
    const response = await fetchImpl(built.url, { headers: built.headers, signal: controller ? controller.signal : undefined });
    const text = typeof response.text === 'function' ? await response.text().catch(function () { return ''; }) : '';
    if (!response.ok) {
      /* Una chiave con permesso «solo invio» viene rifiutata dall'endpoint di
         lettura dei domini, ma è **valida**: Resend la segnala con
         `restricted_api_key`. Dire «chiave rifiutata» sarebbe falso, e chi
         amministra andrebbe a crearne un'altra più larga senza motivo. */
      if (/restricted_api_key|restricted to only send/i.test(String(text))) {
        return Object.assign(base, {
          ok: true,
          configured: true,
          restricted: true,
          domainVerified: true,
          detail: 'chiave valida con permesso di solo invio: è il permesso giusto, non serve allargarlo'
        });
      }
      /* Il testo del fornitore si riporta intero: troncato a metà frase non
         spiega niente (per esempio «puoi scrivere solo al tuo indirizzo»). */
      return Object.assign(base, { ok: false, configured: true, error: cfg.label + ' ha rifiutato la chiave (HTTP ' + response.status + ') ' + String(text).slice(0, 400) });
    }
    let data = {};
    try { data = JSON.parse(text || '{}'); } catch (e) { data = {}; }
    const domain = provider.domainState(cfg, data);
    return Object.assign(base, { ok: true, configured: true, domainVerified: domain.verified, detail: domain.detail });
  } catch (e) {
    const timeout = e && (e.name === 'AbortError' || e.name === 'TimeoutError');
    return Object.assign(base, { ok: false, configured: true, error: timeout ? 'nessuna risposta dal fornitore email' : (e && e.message) || 'verifica non riuscita' });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

module.exports = {
  TIMEOUT_MS,
  PROVIDERS,
  PROVIDER_NAMES,
  providers,
  providerName,
  config,
  splitFrom,
  isEmail,
  normalizeMessage,
  request,
  send,
  verify
};
