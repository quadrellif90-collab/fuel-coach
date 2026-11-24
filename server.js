'use strict';

/* Fuel Coach — server: file statici, accesso coach/atleta, stato condiviso.
   Nessuna dipendenza esterna: gira con il solo Node. */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const net = require('net');
const seed = require('./data.js');
const access = require('./access.js');
const { CURRENT_SCHEMA_VERSION, migrateState } = require('./migrations.js');
const integrations = require('./integrations.js');

/* Versione della build in esecuzione: visibile in /api/health e nella scheda
   Archivio, così su Render si capisce subito cosa è stato pubblicato. */
let APP_VERSION = '3.4.2';
try { APP_VERSION = require('./package.json').version || APP_VERSION; } catch (e) { /* immagine senza package.json */ }

const LOADS_LABELS = { riposo: 'Riposo', leggero: 'Leggero', moderato: 'Moderato', intenso: 'Intenso', molto: 'Molto', gara: 'Gara' };

const PORT = Number(process.env.PORT) || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const COACH_USER = (process.env.COACH_USER || 'coach').trim();
const COACH_PASSWORD = (process.env.COACH_PASSWORD || '').trim();
const PASSWORD_FROM_ENV = !!COACH_PASSWORD;
/* Amministratore del sito: utente fisso, password da variabile d'ambiente o
   generata al primo avvio e scritta una sola volta nel log del server. */
const ADMIN_USER = (process.env.ADMIN_USER || 'admin').trim();
const ADMIN_PASSWORD_ENV = (process.env.ADMIN_PASSWORD || '').trim();
const STARTED_AT = Date.now();
/* USDA rimosso: la ricerca alimentare usa Open Food Facts (Italia). */

const sessions = new Map(); /* sid -> { role, athleteId, created, seen, ip, agent } */
const stravaOAuthStates = new Map(); /* nonce -> { athleteId, sessionId, expiresAt } */
let state = null;

/* Impostazioni operative: stanno nell'archivio, così l'amministratore le
   cambia dall'app senza toccare le variabili di Render. */
function settings() {
  return access.normalizeSettings(state && state.settings);
}
function sessionTtlMs() { return settings().sessionTtlDays * 24 * 3600 * 1000; }

/* Registro delle operazioni: solo azioni e bersagli, mai password o contenuti. */
function audit(entry) {
  access.appendAudit(state, entry);
}
function auditFrom(req, sess, action, target, extra) {
  var who = '';
  if (sess) {
    if (sess.role === 'atleta') who = String(sess.athleteId || '');
    else who = sess.role === 'admin' ? 'admin' : 'coach';
  }
  return {
    role: sess && sess.role,
    user: who,
    action: action,
    target: target || '',
    ip: req ? clientIp(req) : '',
    meta: extra || {}
  };
}

/* ---------------- protezione degli accessi ---------------- */
/* I tentativi falliti si contano per indirizzo IP. Su Render si usa solo
   CF-Connecting-IP, inserito dal proxy; X-Forwarded-For è controllabile dal
   client e non viene mai considerato attendibile. */
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const loginFailures = new Map();

function clientIp(req) {
  const proxyIp = process.env.RENDER === 'true'
    ? String(req.headers['cf-connecting-ip'] || '').trim()
    : '';
  if (net.isIP(proxyIp)) return proxyIp;
  return (req.socket && req.socket.remoteAddress) || 'sconosciuto';
}

function loginBlockedFor(req) {
  const ip = clientIp(req);
  const entry = loginFailures.get(ip);
  if (!entry) return 0;
  if (Date.now() > entry.until) { loginFailures.delete(ip); return 0; }
  return entry.count >= settings().loginMaxFailures ? Math.ceil((entry.until - Date.now()) / 1000) : 0;
}

function noteLoginFailure(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const entry = loginFailures.get(ip);
  if (!entry || now > entry.until) {
    loginFailures.set(ip, { count: 1, until: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
    entry.until = now + LOGIN_WINDOW_MS;
  }
  if (loginFailures.size > 500) {
    loginFailures.forEach((value, key) => { if (now > value.until) loginFailures.delete(key); });
  }
}

function clearLoginFailures(req) { loginFailures.delete(clientIp(req)); }

/* ---------------- utilità ---------------- */
/* Data locale del server (TZ=Europe/Rome): toISOString sarebbe UTC e un
   check-in inviato dopo mezzanotte finirebbe nel giorno precedente. */
function today() {
  try {
    var local = new Date().toLocaleDateString('sv-SE');
    if (/^\d{4}-\d{2}-\d{2}$/.test(local)) return local;
  } catch (e) { /* ambiente senza Intl completo */ }
  return new Date().toISOString().slice(0, 10);
}
function randomCode() { return crypto.randomBytes(4).toString('hex'); }

function slug(name) {
  const s = String(name || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 24);
  return s || 'atleta';
}

/* Un accesso per atleta: nome utente stabile, password rigenerabile. */
function rebuildAuth(prev, athletes) {
  const out = {};
  const used = new Set();

  athletes.forEach((a) => {
    const p = prev[a.id];
    if (p && p.user) {
      out[a.id] = { user: p.user, code: p.code || randomCode() };
      used.add(p.user.toLowerCase());
    }
  });

  athletes.forEach((a) => {
    if (out[a.id]) return;
    const base = slug(a.name);
    let user = base;
    let n = 2;
    while (used.has(user.toLowerCase())) { user = base + n; n += 1; }
    used.add(user.toLowerCase());
    out[a.id] = { user, code: randomCode() };
  });

  return out;
}

/* Unione di due liste per id: restano le voci del client e si aggiungono
   quelle presenti solo sul server (messaggi e check-in scritti dagli atleti). */
function mergeList(client, server) {
  const out = Array.isArray(client) ? client.slice() : [];
  const seen = {};
  out.forEach((x) => { if (x && x.id) seen[x.id] = true; });
  (Array.isArray(server) ? server : []).forEach((x) => {
    if (x && x.id && !seen[x.id]) { out.push(x); seen[x.id] = true; }
  });
  return out;
}

function seedState(prevAuth) {
  const athletes = seed.buildDefaultAthletes();
  return {
    v: 1,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    coachPass: null,
    adminPass: null,
    settings: access.normalizeSettings(null),
    audit: [],
    foods: seed.DEFAULT_FOODS.map((f) => Object.assign({}, f, {
      source: { type: 'offline-fallback', label: 'Dataset offline Fuel Coach (riferimento CREA/BDA-aligned) — verificare prima dell’uso', verified: false }
    })),
    schemes: seed.buildDefaultSchemes(),
    athletes,
    savedStudies: [],
    groups: [],
    notifications: [],
    recipes: [],
    racePlans: [],
    auth: rebuildAuth(prevAuth || {}, athletes)
  };
}

function loadState() {
  let raw;
  try { raw = fs.readFileSync(STATE_FILE, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  const parsed = JSON.parse(raw);
  const previousVersion = Number(parsed && parsed.schemaVersion || 1);
  const migrated = migrateState(parsed);
  migrated.auth = rebuildAuth(migrated.auth || {}, migrated.athletes);
  return { state: migrated, migrated: previousVersion < CURRENT_SCHEMA_VERSION };
}

/* Se SUPABASE_URL e SUPABASE_SERVICE_KEY sono impostate, lo stato vive nella
   tabella fuel_state (piano Free di Supabase); altrimenti resta in un file locale.

   SUPABASE_URL deve essere un indirizzo completo (https://xxxx.supabase.co):
   fetch non accetta un percorso relativo. Se viene incollato solo il
   riferimento del progetto lo completo qui, così l'errore non arriva all'utente
   come "Failed to parse URL". */
function normalizeSupabaseUrl(raw) {
  const v = String(raw || '').trim().replace(/\/+$/, '');
  if (!v) return '';
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return v;
  if (/^[a-z0-9-]+\.supabase\.co$/i.test(v)) return 'https://' + v;
  if (/^[a-z0-9-]{6,}$/i.test(v)) return 'https://' + v + '.supabase.co';
  return v;
}

const SB_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL);
const SB_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();

/* Un indirizzo non utilizzabile non deve rompere l'app: si segnala e si
   continua sull'archivio locale, senza toccare i dati remoti. */
const SB_CONFIG_ERROR = (function () {
  if (!SB_URL) return '';
  let u;
  try { u = new URL(SB_URL); } catch (e) { u = null; }
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname) {
    return 'SUPABASE_URL non è un indirizzo valido (' + SB_URL.slice(0, 60) + '): va copiato il Project URL completo, del tipo https://xxxx.supabase.co (Project Settings → Data API).';
  }
  if (!SB_KEY) {
    return 'SUPABASE_SERVICE_KEY non è configurata: senza la chiave service_role lo stato resta nell’archivio locale.';
  }
  return '';
})();

const USE_SUPABASE = !!(SB_URL && SB_KEY && !SB_CONFIG_ERROR);
const SB_HOST = USE_SUPABASE ? SB_URL.replace(/^https?:\/\//i, '') : '';
let remoteOffline = false;
let storageReady = false;
let storageError = '';
let lastRemoteError = '';
let schemaMissing = false; /* Supabase risponde ma la tabella fuel_state non esiste */

/* Motivo per cui non si può entrare né creare la password, o '' se l'archivio è pronto.
   Con Supabase non raggiungibile non si lavora mai su dati dimostrativi. */
function storageBlocker() {
  if (storageError) return 'archivio non inizializzato: ' + storageError;
  if (!storageReady) return 'archivio in avvio, riprova tra qualche secondo';
  if (remoteOffline) return 'archivio Supabase non pronto: ' + (lastRemoteError || 'riprova tra poco');
  return '';
}

function sbHeaders(extra) {
  return Object.assign({
    apikey: SB_KEY,
    Authorization: 'Bearer ' + SB_KEY,
    'Content-Type': 'application/json'
  }, extra || {});
}

/* Messaggi leggibili: la causa più frequente non è un guasto di Supabase
   ma un indirizzo o una chiave sbagliati. */
function sbHttpHint(status) {
  if (status === 401 || status === 403) return ' (SUPABASE_SERVICE_KEY non valida o non è la chiave service_role)';
  if (status === 404) return ' (tabella fuel_state assente: eseguire supabase/schema.sql nel SQL Editor)';
  if (status === 429) return ' (troppe richieste: piano gratuito in limitazione)';
  return '';
}

async function sbFetch(url, options) {
  const opts = Object.assign({}, options || {});
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, 12000);
  opts.signal = controller.signal;
  try {
    return await fetch(url, opts);
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (e && e.name === 'AbortError') {
      throw new Error('Supabase non ha risposto in 12 secondi (' + SB_HOST + ')');
    }
    if (/parse URL/i.test(msg)) {
      throw new Error('indirizzo Supabase non valido: ' + SB_URL);
    }
    if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(msg)) {
      throw new Error('host ' + SB_HOST + ' non trovato: controllare SUPABASE_URL');
    }
    throw new Error('Supabase non raggiungibile (' + SB_HOST + '): ' + msg);
  } finally {
    clearTimeout(timer);
  }
}

async function sbLoad() {
  schemaMissing = false;
  const r = await sbFetch(SB_URL + '/rest/v1/fuel_state?id=eq.1&select=data', { headers: sbHeaders() });
  if (!r.ok) {
    schemaMissing = r.status === 404;
    throw new Error('lettura HTTP ' + r.status + sbHttpHint(r.status));
  }
  const rows = await r.json();
  return rows.length ? rows[0].data : null;
}

/* Le scritture vanno una alla volta, sempre con lo stato più recente. */
let sbChain = Promise.resolve(true);
function sbSave() {
  sbChain = sbChain.then(async () => {
    try {
      const r = await sbFetch(SB_URL + '/rest/v1/fuel_state', {
        method: 'POST',
        headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
        body: JSON.stringify([{ id: 1, data: state }])
      });
      if (!r.ok) {
        lastRemoteError = 'salvataggio HTTP ' + r.status + sbHttpHint(r.status);
        console.error('Supabase salvataggio: HTTP ' + r.status);
        return false;
      }
      lastRemoteError = '';
      sbSnapshot().catch(function () { /* non blocca il salvataggio */ });
      return true;
    } catch (e) {
      lastRemoteError = e.message;
      console.error('Supabase salvataggio: ' + e.message);
      return false;
    }
  });
  return sbChain;
}

/* Copia di sicurezza dello stato su Supabase: al massimo una ogni ora, senza
   bloccare il salvataggio principale. Una copia all'ora per 14 giorni resta
   entro poche decine di MB anche sul piano gratuito. Se la tabella non esiste
   si riprova ogni ora: la si può creare senza riavviare il server. */
let historyReady = null; /* null = da verificare, false = tabella non trovata */
let historyRetryAt = 0;
let lastSnapshotAt = 0;

const SNAPSHOT_RETRY_MS = 60 * 60 * 1000;

function snapshotIntervalMs() {
  return settings().snapshotIntervalMinutes * 60 * 1000;
}
function snapshotRetentionDays() {
  return settings().snapshotRetentionDays;
}

async function sbSnapshot() {
  if (!USE_SUPABASE || remoteOffline || !state) return;
  var now = Date.now();
  /* Un 404 non è definitivo: la tabella può essere creata mentre il server gira. */
  if (historyReady === false) {
    if (now < historyRetryAt) return;
  } else if (now - lastSnapshotAt < snapshotIntervalMs()) {
    return;
  }
  lastSnapshotAt = now;
  try {
    const r = await sbFetch(SB_URL + '/rest/v1/fuel_state_history', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify([{ snapshot: state, schema_version: state.schemaVersion || 1 }])
    });
    if (r.status === 404) {
      historyReady = false;
      historyRetryAt = now + SNAPSHOT_RETRY_MS;
      return;
    }
    historyReady = r.ok;
    if (!r.ok) return;
    const cutoff = new Date(now - snapshotRetentionDays() * 24 * 3600 * 1000).toISOString();
    await sbFetch(SB_URL + '/rest/v1/fuel_state_history?created_at=lt.' + encodeURIComponent(cutoff), {
      method: 'DELETE',
      headers: sbHeaders({ Prefer: 'return=minimal' })
    });
  } catch (e) {
    /* il backup non deve mai far fallire il salvataggio */
  }
}

/* Storico disponibile all'amministratore: elenco, lettura di una copia e
   creazione di una copia su richiesta. */
async function sbHistoryList(limit) {
  if (!USE_SUPABASE) throw new Error('lo storico è disponibile solo con Supabase');
  const take = Math.min(100, Math.max(1, Number(limit) || 30));
  const r = await sbFetch(SB_URL + '/rest/v1/fuel_state_history?select=id,created_at,schema_version&order=created_at.desc&limit=' + take, { headers: sbHeaders() });
  if (r.status === 404) { historyReady = false; throw new Error('tabella fuel_state_history assente: eseguire supabase/schema.sql'); }
  if (!r.ok) throw new Error('lettura storico HTTP ' + r.status + sbHttpHint(r.status));
  historyReady = true;
  return r.json();
}

async function sbHistoryGet(id) {
  if (!USE_SUPABASE) throw new Error('lo storico è disponibile solo con Supabase');
  const wanted = String(id || '').replace(/[^0-9]/g, '');
  if (!wanted) throw new Error('identificativo copia non valido');
  const r = await sbFetch(SB_URL + '/rest/v1/fuel_state_history?select=id,created_at,schema_version,snapshot&id=eq.' + wanted, { headers: sbHeaders() });
  if (r.status === 404) { historyReady = false; throw new Error('tabella fuel_state_history assente'); }
  if (!r.ok) throw new Error('lettura copia HTTP ' + r.status + sbHttpHint(r.status));
  const rows = await r.json();
  if (!rows.length) throw new Error('copia non trovata');
  return rows[0];
}

async function sbHistoryInsert(snapshot, label) {
  if (!USE_SUPABASE) throw new Error('lo storico è disponibile solo con Supabase');
  const r = await sbFetch(SB_URL + '/rest/v1/fuel_state_history', {
    method: 'POST',
    headers: sbHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify([{ snapshot: snapshot, schema_version: snapshot.schemaVersion || 1 }])
  });
  if (!r.ok) throw new Error('scrittura copia HTTP ' + r.status + sbHttpHint(r.status));
  historyReady = true;
  return { ok: true, label: label || '' };
}

/* Restituisce true se il salvataggio è andato a buon fine. */
function persist() {
  if (USE_SUPABASE) return remoteOffline ? Promise.resolve(false) : sbSave();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempFile = STATE_FILE + '.tmp';
    try {
      fs.writeFileSync(tempFile, JSON.stringify(state), { mode: 0o600 });
      fs.renameSync(tempFile, STATE_FILE);
    } catch (e) {
      try { fs.unlinkSync(tempFile); } catch (cleanupError) { /* nessun file temporaneo */ }
      throw e;
    }
    return Promise.resolve(true);
  } catch (e) {
    console.error('Salvataggio non riuscito:', e.message);
    return Promise.resolve(false);
  }
}

/* ---------------- password del coach e dell'amministratore ---------------- */
function hashPass(pass, salt) {
  return access.hashPassword(pass, salt);
}

function makePass(pass) {
  return access.makePassword(pass);
}

function verifyPass(pass, stored) {
  return access.verifyPassword(pass, stored);
}

/* Password iniziale del coach. Se COACH_PASSWORD è impostata nell'ambiente vale
   quella e viene imposta a ogni avvio (utile per recuperare un accesso perso);
   altrimenti si usa la password iniziale indicata dal titolare, da cambiare
   subito dopo il primo accesso. */
const INITIAL_COACH_PASSWORD = COACH_PASSWORD || 'coach2026';
const PASSWORD_RESET_MARKER = 1;

function initialCoachPass() {
  const made = makePass(INITIAL_COACH_PASSWORD);
  return {
    salt: made.salt,
    hash: made.hash,
    setBy: PASSWORD_FROM_ENV ? 'env' : 'initial',
    createdAt: Date.now()
  };
}

/* La variabile d'ambiente vince sempre; senza, la credenziale viene creata solo
   per archivi nuovi o ancora privi di hash. */
function ensureCoachPass() {
  if (!state) return false;
  if (PASSWORD_FROM_ENV) {
    if (!state.coachPass || !state.coachPass.salt || !state.coachPass.hash ||
        !verifyPass(COACH_PASSWORD, state.coachPass)) {
      state.coachPass = initialCoachPass();
      console.log('[Fuel Coach] Password coach allineata a COACH_PASSWORD per l’utente "' + COACH_USER + '".');
      return true;
    }
    if (state.coachPass.setBy !== 'env') { state.coachPass.setBy = 'env'; return true; }
    return false;
  }
  if (state.coachPass && state.coachPass.salt && state.coachPass.hash && state.coachPass.setBy !== 'default') return false;
  state.coachPass = initialCoachPass();
  return true;
}

/* Ripristino una tantum di tutte le credenziali, registrato nell'archivio:
   coach alla password iniziale, atleti a nuovi codici casuali (visibili al
   coach in Amministrazione) e amministratore rigenerato con la relativa
   finestra di configurazione. Le sessioni aperte vengono chiuse. */
function resetAllPasswordsOnce() {
  if (!state) return false;
  if (state.passwordsReset === PASSWORD_RESET_MARKER) return false;

  state.coachPass = initialCoachPass();

  const auth = state.auth || {};
  Object.keys(auth).forEach(function (id) {
    if (auth[id]) auth[id].code = randomCode();
  });

  if (!ADMIN_PASSWORD_ENV) {
    const generated = access.generatePassword(16);
    const made = makePass(generated);
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'generated', createdAt: Date.now() };
    console.log('[Fuel Coach] Password amministratore reimpostata: ' + generated +
      ' — utente "' + ADMIN_USER + '". Leggila qui e cambiala subito.');
  }

  sessions.clear();
  state.passwordsReset = PASSWORD_RESET_MARKER;
  return true;
}

/* Amministratore: la variabile d'ambiente vince sempre; senza, si genera una
   password casuale al primo avvio e la si scrive una sola volta nel log.
   Non viene mai restituita da nessuna API. */
function ensureAdminPass() {
  if (!state) return false;
  if (ADMIN_PASSWORD_ENV) {
    if (!state.adminPass || !verifyPass(ADMIN_PASSWORD_ENV, state.adminPass)) {
      const made = makePass(ADMIN_PASSWORD_ENV);
      state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'env' };
      return true;
    }
    if (state.adminPass.setBy !== 'env') { state.adminPass.setBy = 'env'; return true; }
    return false;
  }
  if (state.adminPass && state.adminPass.salt && state.adminPass.hash) return false;
  const generated = access.generatePassword(16);
  const made = makePass(generated);
  state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'generated', createdAt: Date.now() };
  console.log('[Fuel Coach] Password amministratore generata: ' + generated +
    ' — utente "' + ADMIN_USER + '". Cambiala dal pannello Amministrazione al primo accesso.');
  return true;
}

function checkAdminPass(pass) {
  const ap = state && state.adminPass;
  if (!ap) return false;
  return verifyPass(pass, ap);
}

function adminPasswordManagedByEnv() {
  return !!ADMIN_PASSWORD_ENV;
}

/* Configurazione iniziale dell'amministratore senza leggere i log.
   Vale solo se la password è stata generata dal server, non è stata ancora
   sostituita e sono passate meno di 72 ore: richiede la password del coach. */
const ADMIN_CLAIM_WINDOW_MS = 72 * 3600 * 1000;

function adminClaimAvailable() {
  if (ADMIN_PASSWORD_ENV) return false;
  const ap = state && state.adminPass;
  if (!ap || ap.setBy !== 'generated') return false;
  const createdAt = Number(ap.createdAt || 0);
  if (!createdAt) return false;
  return Date.now() - createdAt < ADMIN_CLAIM_WINDOW_MS;
}

/* Vale solo la credenziale verificata contro l'hash salvato nell'archivio. */
function checkCoachPass(pass) {
  const cp = state && state.coachPass;
  if (!cp || !cp.salt || !cp.hash) return false;
  return verifyPass(pass, cp);
}

/* ---------------- CSRF protection ---------------- */
/* Verifica che le richieste che modificano lo stato provengano dallo stesso
   origin. Le richieste GET/HEAD/OPTIONS sono esenti.

   Dietro un proxy (Render, Cloud Run, l'anteprima) l'header Host può essere
   quello interno al servizio mentre l'Origin resta l'indirizzo pubblico: per
   questo si accettano anche X-Forwarded-Host, l'header X-Requested-With che
   invia il nostro client e Sec-Fetch-Site: same-origin, che il browser
   aggiunge da sé. Un modulo o una fetch di un altro sito non può impostare
   header personalizzati senza un preflight CORS, che il server non concede. */
function checkCsrf(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  if (req.headers['x-requested-with']) return true;

  const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (site === 'same-origin') return true;

  const origin = req.headers.origin || req.headers.referer || '';
  if (!origin) return true; /* richieste same-origin senza Origin header (es. curl) */
  try {
    const url = new URL(origin);
    const originHost = url.host.toLowerCase();
    const originName = url.hostname.toLowerCase();
    const hosts = String(req.headers['x-forwarded-host'] || '') + ',' + String(req.headers.host || '');
    const match = hosts.split(',').map(function (h) {
      return h.trim().toLowerCase();
    }).filter(Boolean).some(function (host) {
      return host === originHost || host === originName || host.indexOf(originName + ':') === 0;
    });
    if (!match) {
      console.warn('CSRF: origine ' + originHost + ' non corrisponde a ' + hosts + ' (' + (req.url || '') + ')');
    }
    return match;
  } catch (e) {
    return false;
  }
}

/* ---------------- rate limiting generico ---------------- */
/* Si applica solo alle API: i file statici di una pagina sono cinque richieste
   che non devono consumare la quota dell'utente. */
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const rateLimitMap = new Map();

function rateLimited(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  if (entry.count > settings().rateLimitMax) return true;
  return false;
}

/* pulizia periodica */
setInterval(function () {
  const now = Date.now();
  rateLimitMap.forEach(function (v, k) {
    if (now > v.resetAt) rateLimitMap.delete(k);
  });
}, 5 * 60 * 1000);
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

/* Il caricamento delle attività (FIT/TCX/CSV) è limitato a 10 MB. */
const UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 4 * 1024 * 1024) { reject(new Error('richiesta troppo grande')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function bodyJson(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  try { return JSON.parse(raw); } catch (e) { return null; }
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

function sessionOf(req) {
  /* Il token viaggia in un header: i cookie vengono bloccati da alcuni browser
     in-app, l'header no. Il cookie resta come ripiego. */
  const auth = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(auth);
  const sid = m ? m[1].trim() : parseCookies(req).fc_sid;
  if (!sid) return null;
  const session = sessions.get(sid);
  if (!session) return null;
  /* la scadenza si controlla a ogni richiesta, non solo al login */
  if (!session.ts || Date.now() - session.ts > sessionTtlMs()) {
    sessions.delete(sid);
    return null;
  }
  session.seen = Date.now();
  return session;
}

function sessionInfo(s) {
  const permissions = s ? access.permissionsFor(s.role) : [];
  if (!s) return { role: null, permissions: permissions };
  if (s.role === 'admin') return { role: 'admin', name: 'Amministratore', permissions: permissions };
  if (s.role === 'coach') return { role: 'coach', name: 'Coach', permissions: permissions };
  const a = state.athletes.find((x) => x.id === s.athleteId);
  return { role: 'atleta', athleteId: s.athleteId, name: a ? a.name : '', permissions: permissions };
}

/* ---------------- sessioni viste dall'amministratore ---------------- */
function countSessionsFor(predicate) {
  let n = 0;
  sessions.forEach(function (s) { if (predicate(s)) n += 1; });
  return n;
}

/* Etichetta non reversibile per l'elenco sessioni: mai una parte del token. */
function sessionLabel(sid) {
  return crypto.createHash('sha256').update(String(sid)).digest('hex').slice(0, 8);
}

function sessionPublic(sid, s) {
  if (s.role === 'atleta') {
    const athlete = state.athletes.find(function (x) { return x.id === s.athleteId; });
    return {
      id: sessionLabel(sid),
      role: s.role,
      athleteId: s.athleteId,
      name: athlete ? athlete.name : '(atleta rimosso)',
      created: s.created || s.ts || 0,
      seen: s.seen || s.ts || 0,
      ip: s.ip || '',
      agent: s.agent || ''
    };
  }
  return {
    id: sessionLabel(sid),
    role: s.role,
    name: s.role === 'admin' ? 'Amministratore' : 'Coach',
    created: s.created || s.ts || 0,
    seen: s.seen || s.ts || 0,
    ip: s.ip || '',
    agent: s.agent || ''
  };
}

function pruneExpiredSessions() {
  const cutoff = Date.now() - sessionTtlMs();
  let removed = 0;
  sessions.forEach(function (value, key) {
    if (!value.ts || value.ts < cutoff) { sessions.delete(key); removed += 1; }
  });
  return removed;
}

function lastLoginFromAudit(role, target) {
  if (!Array.isArray(state.audit)) return 0;
  for (let i = state.audit.length - 1; i >= 0; i -= 1) {
    const entry = state.audit[i];
    if (entry.action === 'login' && entry.ok && entry.role === role && entry.target === target) return entry.at;
  }
  return 0;
}

/* Rimuove i segreti (token OAuth, API key) dallo stato prima di inviarlo al client.
   Il server li usa internamente, il browser non deve mai vederli. */
function sanitizeStateForClient(stateObj) {
  if (!stateObj) return stateObj;
  const out = JSON.parse(JSON.stringify(stateObj));
  if (Array.isArray(out.athletes)) {
    out.athletes.forEach(function (a) {
      if (a.integrations) {
        if (a.integrations.strava) {
          delete a.integrations.strava.accessToken;
          delete a.integrations.strava.refreshToken;
        }
        if (a.integrations.intervals) {
          delete a.integrations.intervals.apiKey;
        }
        if (a.integrations.garmin) {
          delete a.integrations.garmin.token;
        }
        if (a.integrations.wahoo) {
          delete a.integrations.wahoo.token;
        }
        if (a.integrations.trainingpeaks) {
          delete a.integrations.trainingpeaks.token;
        }
      }
    });
  }
  return out;
}
function athleteState(athleteId) {
  const a = state.athletes.find((x) => x.id === athleteId);
  if (!a) return null;
  const myNotifs = (state.notifications || []).filter(function (n) { return n.to === athleteId; }).slice(-30);
  return { v: state.v, foods: state.foods, schemes: state.schemes, athletes: [a], notifications: myNotifs, recipes: state.recipes || [] };
}

function integrationError(message, status) {
  var error = new Error(message);
  error.status = status || 502;
  return error;
}

async function fetchStravaActivitiesFor(athlete) {
  var integration = athlete && athlete.integrations && athlete.integrations.strava;
  if (!integration || !integration.connected) throw integrationError('Strava non connesso', 400);
  if (integration.expiresAt && integration.expiresAt < Date.now() / 1000 + 60) {
    if (!integration.refreshToken) throw integrationError('token scaduto, riconnetti Strava', 401);
    var refreshed = await integrations.stravaRefreshToken(integration.refreshToken);
    integration.accessToken = refreshed.accessToken;
    integration.refreshToken = refreshed.refreshToken || integration.refreshToken;
    integration.expiresAt = refreshed.expiresAt;
    if (!(await persist())) throw integrationError('nuove credenziali Strava non salvate: riprova prima di usare le attività', 503);
  }
  if (!integration.accessToken) throw integrationError('token Strava mancante, riconnetti l’account', 401);
  return integrations.stravaFetchActivities(integration.accessToken, 20);
}

async function saveSyncedActivities(athlete, provider, incoming) {
  athlete.activities = Array.isArray(athlete.activities) ? athlete.activities : [];
  var known = new Set(athlete.activities.map(function (activity) { return activity && activity.id != null ? String(activity.id) : ''; }));
  var seen = new Set();
  var added = 0;
  (Array.isArray(incoming) ? incoming : []).forEach(function (activity) {
    if (!activity || activity.id == null) return;
    var id = String(activity.id);
    if (!known.has(id) && !seen.has(id)) added += 1;
    seen.add(id);
  });
  athlete.activities = integrations.mergeActivities(athlete.activities, incoming);
  athlete.integrations = athlete.integrations || {};
  if (provider === 'strava' || provider === 'intervals') {
    athlete.integrations[provider] = athlete.integrations[provider] || {};
    athlete.integrations[provider].lastSyncedAt = Date.now();
  }
  state.updatedAt = Date.now();
  if (!(await persist())) throw integrationError('attività ricevute ma salvataggio non riuscito', 503);
  return { activities: athlete.activities, added: added, total: athlete.activities.length };
}

/* ---------------- API ---------------- */
async function api(req, res, pathname, searchParams) {
  const sess = sessionOf(req);

  if (pathname === '/api/session' && req.method === 'GET') {
    return sendJson(res, 200, sessionInfo(sess));
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    const retryAfter = loginBlockedFor(req);
    if (retryAfter) {
      res.setHeader('Retry-After', String(retryAfter));
      return sendJson(res, 429, {
        error: 'troppi tentativi di accesso non riusciti: riprova tra ' + Math.ceil(retryAfter / 60) + ' minuti'
      });
    }
    await checkRemoteNow();
    const body = await bodyJson(req);
    if (!body) return sendJson(res, 400, { error: 'richiesta non valida' });

    const user = String(body.user || '').trim();
    const pass = String(body.pass || '');
    let found = null;

    /* Amministratore del sito: utente dedicato, password mai esposta. */
    if (user.toLowerCase() === ADMIN_USER.toLowerCase() && checkAdminPass(pass)) {
      found = { role: 'admin' };
    } else if (user.toLowerCase() === COACH_USER.toLowerCase() && checkCoachPass(pass)) {
      /* tollero spazi accidentali all'inizio o alla fine della password */
      found = { role: 'coach' };
    } else {
      const ids = Object.keys(state.auth || {});
      for (let i = 0; i < ids.length; i += 1) {
        const e = state.auth[ids[i]];
        if (e.user.toLowerCase() === user.toLowerCase() && e.code === pass) {
          found = { role: 'atleta', athleteId: ids[i] };
          break;
        }
      }
    }

    if (!found) {
      noteLoginFailure(req);
      audit(auditFrom(req, null, 'login', user, { ok: false, meta: { motivo: 'credenziali non valide' } }));
      return sendJson(res, 401, { error: 'Credenziali non valide' });
    }
    clearLoginFailures(req);
    const blocked = storageBlocker();
    if (blocked) {
      /* L'amministratore entra lo stesso: serve a vedere e correggere la causa. */
      if (found.role !== 'admin') return sendJson(res, 503, { error: blocked });
    }

    /* scarto le sessioni scadute */
    const cutoff = Date.now() - sessionTtlMs();
    sessions.forEach((v, k) => { if (!v.ts || v.ts < cutoff) sessions.delete(k); });

    const sid = crypto.randomBytes(24).toString('hex');
    const now = Date.now();
    const session = Object.assign({
      ts: now,
      created: now,
      seen: now,
      ip: clientIp(req),
      agent: String(req.headers['user-agent'] || '').slice(0, 120)
    }, found);
    sessions.set(sid, session);
    const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
    const cookieSecure = isProduction ? '; Secure' : '';
    const maxAge = Math.round(sessionTtlMs() / 1000);
    res.setHeader('Set-Cookie', 'fc_sid=' + sid + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + cookieSecure);
    audit(auditFrom(req, session, 'login', found.role === 'atleta' ? found.athleteId : found.role, { ok: true }));
    return sendJson(res, 200, Object.assign({ token: sid }, sessionInfo(session)));
  }

  if (pathname === '/api/admin-claim' && req.method === 'POST') {
    const retryAfter = loginBlockedFor(req);
    if (retryAfter) {
      res.setHeader('Retry-After', String(retryAfter));
      return sendJson(res, 429, {
        error: 'troppi tentativi non riusciti: riprova tra ' + Math.ceil(retryAfter / 60) + ' minuti'
      });
    }
    if (ADMIN_PASSWORD_ENV) {
      return sendJson(res, 409, { error: 'la password dell\'amministratore è gestita dalla variabile ADMIN_PASSWORD' });
    }
    if (!adminClaimAvailable()) {
      return sendJson(res, 409, { error: 'la configurazione iniziale non è più disponibile: imposta ADMIN_PASSWORD su Render' });
    }
    const body = (await bodyJson(req)) || {};
    if (!checkCoachPass(String(body.coachPass || ''))) {
      noteLoginFailure(req);
      return sendJson(res, 403, { error: 'password del coach non valida' });
    }
    clearLoginFailures(req);
    const fresh = String(body.newPass || '');
    if (fresh.length < 10) return sendJson(res, 400, { error: 'la password dell\'amministratore deve avere almeno 10 caratteri' });
    const made = makePass(fresh);
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'user', createdAt: Date.now() };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit({ role: 'sistema', user: 'coach', action: 'admin-claim', target: 'admin', ok: true, ip: clientIp(req), meta: {} });
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/logout') {
    const sid = parseCookies(req).fc_sid;
    if (sid) sessions.delete(sid);
    const auth = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/i.exec(auth);
    if (m) sessions.delete(m[1].trim());
    res.setHeader('Set-Cookie', 'fc_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    return sendJson(res, 200, { ok: true });
  }

  /* Informazioni per capire quale password vale, senza rivelarla.
     Rivaluta l'archivio remoto: l'utente torna qui dopo aver creato la tabella. */
  if (pathname === '/api/login-info' && req.method === 'GET') {
    await checkRemoteNow();
    return sendJson(res, 200, {
      coachUser: COACH_USER,
      adminUser: ADMIN_USER,
      adminConfigured: !!(state && state.adminPass),
      adminPasswordGenerated: !!(state && state.adminPass && state.adminPass.setBy === 'generated'),
      adminPasswordFromEnv: !!(state && state.adminPass && state.adminPass.setBy === 'env'),
      adminClaimAvailable: adminClaimAvailable(),
      coachPasswordFromEnv: !!(state && state.coachPass && state.coachPass.setBy === 'env'),
      coachPasswordGenerated: !!(state && state.coachPass && state.coachPass.setBy === 'generated'),
      coachPasswordIsInitial: !!(state && state.coachPass && state.coachPass.setBy === 'initial'),
      /* La password iniziale è nota per definizione: si mostra solo finché non
         viene sostituita dall'utente. Le altre non escono mai dal server. */
      initialPassword: (state && state.coachPass && state.coachPass.setBy === 'initial') ? INITIAL_COACH_PASSWORD : '',
      needsSetup: !(state && state.coachPass && state.coachPass.salt && state.coachPass.hash),
      /* Le password non vengono mai restituite: soltanto la modalità di
         inizializzazione, senza hash o credenziali, è visibile al client. */
      version: APP_VERSION,
      ready: storageReady,
      canWrite: !storageBlocker(),
      storage: USE_SUPABASE ? (remoteOffline ? 'offline' : 'supabase') : 'file',
      schemaMissing: schemaMissing,
      supabaseHost: SB_HOST,
      supabaseConfigError: SB_CONFIG_ERROR,
      supabaseError: lastRemoteError || '',
      storageError: storageError || ''
    });
  }

  /* Cambia la password del coach: serve essere collegati come coach o
     amministratore, oppure indicare la password attuale. La scelta fatta qui
     sostituisce quella iniziale e da quel momento vale solo questa. */
  if (pathname === '/api/coach-password' && req.method === 'POST') {
    await checkRemoteNow();
    const blocked = storageBlocker();
    if (blocked) return sendJson(res, 503, { error: blocked });
    const body = await bodyJson(req);
    const fresh = String((body && body.newPass) || '');
    if (fresh.length < 6) return sendJson(res, 400, { error: 'la password deve avere almeno 6 caratteri' });
    /* Serve essere collegati come coach o admin, oppure dare la password attuale. */
    const asStaff = !!(sess && access.isStaff(sess.role));
    if (state && state.coachPass && !asStaff && !checkCoachPass(String((body && body.oldPass) || ''))) {
      return sendJson(res, 403, { error: 'password attuale non valida' });
    }
    const made = makePass(fresh);
    state.coachPass = { salt: made.salt, hash: made.hash, setBy: 'user' };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'coach-password', 'coach'));
    return sendJson(res, 200, { ok: true });
  }

  if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });

  /* Manutenzione: solo l'amministratore può lavorare. */
  if (settings().maintenance && sess.role !== 'admin') {
    return sendJson(res, 503, { error: 'manutenzione in corso: il gestionale è temporaneamente chiuso. Riprova più tardi.' });
  }

  if (pathname === '/api/food-search' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il nutrizionista può cercare nel database alimentare' });
    const query = String(searchParams && searchParams.get('q') || '').trim().slice(0, 120);
    if (query.length < 2) return sendJson(res, 400, { error: 'inserisci almeno due caratteri' });
    try {
      const foods = await integrations.searchOpenFoodFacts(query);
      return sendJson(res, 200, { foods: foods, source: 'Open Food Facts (Italia)' });
    } catch (e) {
      return sendJson(res, 502, { error: e.message });
    }
  }

  if (pathname === '/api/research-search' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il nutrizionista può cercare nella letteratura' });
    const query = String(searchParams && searchParams.get('q') || '').trim().slice(0, 180);
    if (query.length < 3) return sendJson(res, 400, { error: 'inserisci almeno tre caratteri' });
    try {
      const studies = await integrations.searchPubMed(query);
      return sendJson(res, 200, { studies: studies, source: 'PubMed / NCBI' });
    } catch (e) {
      return sendJson(res, 502, { error: 'ricerca PubMed non disponibile: ' + e.message });
    }
  }

  if (pathname === '/api/health') {
    const base = {
      version: APP_VERSION,
      storage: USE_SUPABASE ? (remoteOffline ? 'offline' : 'supabase') : 'file',
      configured: USE_SUPABASE,
      history: USE_SUPABASE && historyReady !== false,
      foodDataConfigured: true,
      schemaVersion: state.schemaVersion || 1,
      ready: storageReady,
      canWrite: !storageBlocker(),
      schemaMissing: schemaMissing,
      athletes: state ? state.athletes.length : 0,
      updatedAt: state ? (state.updatedAt || 0) : 0,
      error: lastRemoteError || ''
    };
    if (sess.role !== 'admin') return sendJson(res, 200, base);
    /* Dettagli operativi: solo per l'amministratore del sito. */
    return sendJson(res, 200, Object.assign(base, {
      admin: {
        user: ADMIN_USER,
        passwordFromEnv: adminPasswordManagedByEnv(),
        uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
        sessions: sessions.size,
        auditEntries: Array.isArray(state.audit) ? state.audit.length : 0,
        settings: settings(),
        node: process.version,
        memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        storageError: storageError || '',
        supabaseHost: SB_HOST,
        supabaseConfigError: SB_CONFIG_ERROR,
        authEntries: Object.keys(state.auth || {}).length,
        recipes: (state.recipes || []).length,
        groups: (state.groups || []).length,
        notifications: (state.notifications || []).length
      }
    }));
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    if (access.isStaff(sess.role)) {
      const sanitized = sanitizeStateForClient({
        v: state.v, schemaVersion: state.schemaVersion || 1,
        foods: state.foods, schemes: state.schemes, athletes: state.athletes,
        savedStudies: state.savedStudies || [], auth: state.auth, updatedAt: state.updatedAt || 0,
        groups: state.groups || [], notifications: state.notifications || [],
        recipes: state.recipes || [], racePlans: state.racePlans || []
      });
      return sendJson(res, 200, sanitized);
    }
    const st = athleteState(sess.athleteId);
    if (!st) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, sanitizeStateForClient(st));
  }

  if (pathname === '/api/state' && req.method === 'PUT') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach può modificare i piani' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    if (!body || !Array.isArray(body.foods) || !Array.isArray(body.schemes) || !Array.isArray(body.athletes) ||
        (body.savedStudies !== undefined && !Array.isArray(body.savedStudies))) {
      return sendJson(res, 400, { error: 'formato non valido' });
    }

    let incoming;
    try { incoming = migrateState(body); }
    catch (e) {
      const future = Number(body.schemaVersion || 1) > CURRENT_SCHEMA_VERSION;
      return sendJson(res, future ? 409 : 400, { error: e.message });
    }

    /* le note e i check-in scritti dagli atleti non devono andare persi
       quando il coach salva la sua copia dello stato */
    const prevById = {};
    state.athletes.forEach((a) => { prevById[a.id] = a; });
    incoming.athletes.forEach((a) => {
      const p = prevById[a.id];
      if (!p) return;
      a.notes = mergeList(a.notes, p.notes);
      a.log = mergeList(a.log, p.log);
      /* Le attività sincronizzate e le decisioni del coach sono scritte dagli
         endpoint dedicati: un client con stato vecchio non deve cancellarle. */
      a.activities = Array.isArray(p.activities) ? p.activities : (a.activities || []);
      if (!a.weight && p.weight) a.weight = p.weight;
      /* Dati scritti dagli endpoint dell'atleta: il browser del coach non li
         aggiorna mai, quindi la copia del server è quella che conta. */
      a.foodLog = Array.isArray(p.foodLog) ? p.foodLog : (a.foodLog || []);
      a.hydration = Array.isArray(p.hydration) ? p.hydration : (a.hydration || []);
      a.achievements = Array.isArray(p.achievements) ? p.achievements : (a.achievements || []);
      if (p.streak) a.streak = p.streak;
      if (p.weightGoal) a.weightGoal = p.weightGoal;
      if (p.carbPeriodization) a.carbPeriodization = p.carbPeriodization;
      /* I token OAuth non viaggiano verso il browser (sanitizeStateForClient):
         senza questo il primo salvataggio del coach cancellerebbe i
         collegamenti Strava/Intervals/Garmin/Wahoo/TrainingPeaks. */
      if (p.integrations && a.integrations) {
        Object.keys(p.integrations).forEach(function (provider) {
          var prevInt = p.integrations[provider];
          var nextInt = a.integrations[provider];
          if (!prevInt || !nextInt) return;
          Object.keys(prevInt).forEach(function (field) {
            if (nextInt[field] === undefined) nextInt[field] = prevInt[field];
          });
        });
      }
    });

    state.foods = incoming.foods;
    state.schemes = incoming.schemes;
    state.athletes = incoming.athletes;
    if (Array.isArray(incoming.savedStudies)) state.savedStudies = incoming.savedStudies;
    if (Array.isArray(incoming.groups)) state.groups = incoming.groups;
    if (Array.isArray(incoming.recipes)) state.recipes = incoming.recipes;
    if (Array.isArray(incoming.racePlans)) state.racePlans = incoming.racePlans;
    /* notifications è di sola competenza del server: un salvataggio del coach
       non deve cancellare i messaggi appena creati da /api/notify-group né
       riportare a "non letto" quelli già letti dagli atleti. */
    state.schemaVersion = CURRENT_SCHEMA_VERSION;
    state.updatedAt = Date.now();
    state.auth = rebuildAuth(state.auth || {}, state.athletes);
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    /* La risposta non deve rimandare al browser i token che la lettura filtra. */
    return sendJson(res, 200, {
      ok: true,
      auth: state.auth,
      athletes: sanitizeStateForClient({ athletes: state.athletes }).athletes
    });
  }

  if (pathname === '/api/checkin' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const a = state.athletes.find((x) => x.id === sess.athleteId);
    if (!a) return sendJson(res, 404, { error: 'atleta non trovato' });

    const weight = Number(body && body.weight);
    const energyValue = Number(body && body.energy);
    const sleepRaw = body && body.sleepHours;
    const sleepValue = sleepRaw == null || sleepRaw === '' ? NaN : Number(sleepRaw);
    const adherenceValue = String((body && body.adherence) || '');
    const note = String((body && body.note) || '').trim().slice(0, 500);
    const hasWeight = Number.isFinite(weight) && weight >= 30 && weight <= 150;
    const energy = Number.isInteger(energyValue) && energyValue >= 1 && energyValue <= 5 ? energyValue : null;
    const sleepHours = isFinite(sleepValue) && sleepValue >= 0 && sleepValue <= 24 ? Math.round(sleepValue * 2) / 2 : null;
    const adherence = ['low', 'medium', 'high'].includes(adherenceValue) ? adherenceValue : '';
    if (!hasWeight && energy == null && sleepHours == null && !adherence && !note) {
      return sendJson(res, 400, { error: 'inserisci almeno un dato nel check-in' });
    }

    a.log = a.log || [];
    a.log.push({
      id: crypto.randomBytes(4).toString('hex'),
      date: today(),
      weight: hasWeight ? Math.round(weight * 10) / 10 : null,
      energy: energy,
      sleepHours: sleepHours,
      adherence: adherence,
      note: note,
      author: 'atleta'
    });
    if (hasWeight) a.weight = Math.round(weight * 10) / 10;

    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    return sendJson(res, 200, { ok: true, log: a.log, weight: a.weight });
  }

  if (pathname === '/api/note' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const text = String((body && body.text) || '').trim().slice(0, 2000);
    if (!text) return sendJson(res, 400, { error: 'testo vuoto' });
    const a = state.athletes.find((x) => x.id === sess.athleteId);
    if (!a) return sendJson(res, 404, { error: 'atleta non trovato' });
    a.notes = a.notes || [];
    a.notes.push({ id: crypto.randomBytes(4).toString('hex'), date: today(), text, author: 'atleta', vis: true });
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    return sendJson(res, 200, { ok: true, notes: a.notes });
  }

  if (pathname === '/api/code' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    const body = await bodyJson(req);
    const entry = state.auth[body && body.id];
    if (!entry) return sendJson(res, 404, { error: 'accesso non trovato' });

    /* Username personalizzato: deve essere unico tra gli atleti. */
    if (body && body.user != null) {
      const wanted = String(body.user).trim();
      if (wanted.length < 2) return sendJson(res, 400, { error: 'nome utente troppo corto' });
      const clash = Object.keys(state.auth).some((id) => id !== body.id &&
        state.auth[id] && String(state.auth[id].user).toLowerCase() === wanted.toLowerCase());
      if (clash) return sendJson(res, 409, { error: 'nome utente già in uso' });
      entry.user = wanted;
    }

    /* Password personalizzata oppure rigenerata. */
    const previousCode = entry.code;
    if (body && body.code != null && String(body.code).trim() !== '') {
      const wantedCode = String(body.code).trim();
      if (wantedCode.length < 4) return sendJson(res, 400, { error: 'password troppo corta (minimo 4 caratteri)' });
      entry.code = wantedCode;
    } else if (body && body.regenerate) {
      entry.code = randomCode();
    }

    if (!(await persist())) {
      entry.code = previousCode;
      return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
    return sendJson(res, 200, { code: entry.code, user: entry.user });
  }

  /* Self-service password dell'atleta: serve la password attuale e la nuova.
     Il coach vede e modifica sempre (/api/code). */
  if (pathname === '/api/athlete-password' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!settings().allowAthleteSelfPassword) {
      return sendJson(res, 403, { error: 'il cambio password personale è disattivato: chiedi al coach' });
    }
    const body = await bodyJson(req);
    const oldPass = String((body && body.oldPass) || '');
    const newPass = String((body && body.newPass) || '');
    const entry = state.auth && state.auth[sess.athleteId];
    if (!entry || entry.code !== oldPass) return sendJson(res, 403, { error: 'password attuale non valida' });
    if (newPass.length < 4) return sendJson(res, 400, { error: 'la password deve avere almeno 4 caratteri' });
    entry.code = newPass;
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, code: entry.code });
  }

  if (pathname === '/api/reset' && req.method === 'POST') {
    /* Il ripristino dei dati dimostrativi cancella tutto: solo l'amministratore. */
    if (!access.can(sess.role, 'data:reset')) return sendJson(res, 403, { error: 'operazione riservata all\'amministratore' });
    const body = await bodyJson(req);
    if (String((body && body.confirm) || '') !== 'RESET') {
      return sendJson(res, 400, { error: 'conferma mancante: inviare confirm: "RESET"' });
    }
    const previousState = state;
    state = seedState(state.auth || {});
    /* La password dell'amministratore, quella del coach, le impostazioni e il
       registro non sono dati dimostrativi: sopravvivono al ripristino. */
    state.adminPass = previousState.adminPass || state.adminPass;
    state.coachPass = previousState.coachPass || state.coachPass;
    state.passwordsReset = previousState.passwordsReset;
    state.settings = previousState.settings || state.settings;
    state.audit = previousState.audit || [];
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state = previousState;
      return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
    audit(auditFrom(req, sess, 'reset-demo', 'state'));
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== Gruppi atleti (coach) ==================== */
  function ensureGroups() {
    if (!Array.isArray(state.groups)) state.groups = [];
    if (!Array.isArray(state.notifications)) state.notifications = [];
  }
  function sendNotification(kind, targetIds, text, meta) {
    var now = Date.now();
    var items = (Array.isArray(targetIds) ? targetIds : []).map(function (id) {
      return { id: 'n_' + crypto.randomBytes(4).toString('hex'), kind: kind, to: id,
        text: text, meta: meta || {}, created: now, read: false };
    });
    state.notifications = (state.notifications || []).concat(items);
    if (state.notifications.length > 500) state.notifications = state.notifications.slice(-500);
    /* restituite al chiamante: il client aggiunge esattamente queste alla sua
       lista, senza inventarne una e senza cancellare le altre al salvataggio */
    return items;
  }

  if (pathname === '/api/groups' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    ensureGroups();
    return sendJson(res, 200, { groups: state.groups || [], notifications: state.notifications || [] });
  }

  if (pathname === '/api/groups' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var gBody = await bodyJson(req);
    var gName = String((gBody && gBody.name) || '').trim();
    if (!gName || gName.length < 2) return sendJson(res, 400, { error: 'nome gruppo non valido' });
    var gIds = Array.isArray(gBody && gBody.ids) ? gBody.ids : [];
    ensureGroups();
    var group = { id: 'g_' + crypto.randomBytes(4).toString('hex'), name: gName, ids: gIds, created: Date.now() };
    state.groups.push(group);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, group: group, groups: state.groups });
  }

  if (pathname === '/api/groups' && req.method === 'PUT') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var uBody = await bodyJson(req);
    var uGid = uBody && uBody.id;
    var uEntry = (state.groups || []).find(function (g) { return g.id === uGid; });
    if (!uEntry) return sendJson(res, 404, { error: 'gruppo non trovato' });
    if (uBody.name != null) uEntry.name = String(uBody.name).trim();
    if (Array.isArray(uBody.ids)) uEntry.ids = uBody.ids;
    uEntry.updated = Date.now();
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, group: uEntry, groups: state.groups });
  }

  if (pathname === '/api/groups' && req.method === 'DELETE') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var dBody = await bodyJson(req);
    var dGid = dBody && dBody.id;
    state.groups = (state.groups || []).filter(function (g) { return g.id !== dGid; });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, groups: state.groups });
  }

  /* Notifica rapida a un gruppo (coach) */
  if (pathname === '/api/notify-group' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var nBody = await bodyJson(req);
    var nGid = nBody && nBody.groupId;
    var nText = String((nBody && nBody.text) || '').trim().slice(0, 2000);
    var nKind = nBody && nBody.kind ? String(nBody.kind) : 'message';
    if (!nText) return sendJson(res, 400, { error: 'messaggio vuoto' });
    var nEntry = (state.groups || []).find(function (g) { return g.id === nGid; });
    if (!nEntry) return sendJson(res, 404, { error: 'gruppo non trovato' });
    var created = sendNotification(nKind, nEntry.ids || [], nText, { group: nEntry.id, from: 'coach' });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, sent: created.length, notifications: created });
  }

  /* Notifiche per l'atleta loggato */
  if (pathname === '/api/notifications' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var myNotifs = (state.notifications || []).filter(function (n) { return n.to === sess.athleteId; });
    return sendJson(res, 200, { notifications: myNotifs.slice(-50) });
  }

  /* Segna notifica come letta (atleta) */
  if (pathname === '/api/notifications' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var rBody = await bodyJson(req);
    var rNid = rBody && rBody.id;
    var rNotif = (state.notifications || []).find(function (n) { return n.id === rNid && n.to === sess.athleteId; });
    if (!rNotif) return sendJson(res, 404, { error: 'notifica non trovata' });
    rNotif.read = true;
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== Email (coach) — Resend ==================== */
  if (pathname === '/api/email-config' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    return sendJson(res, 200, {
      configured: !!process.env.RESEND_API_KEY,
      emailFrom: process.env.EMAIL_FROM || ''
    });
  }

  if (pathname === '/api/send-email' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var eBody = await bodyJson(req);
    var eTo = String((eBody && eBody.to) || '').trim();
    var eSubject = String((eBody && eBody.subject) || 'Fuel Coach');
    var eText = String((eBody && eBody.text) || '').trim();
    if (!eTo || !eText) return sendJson(res, 400, { error: 'destinatario e messaggio obbligatori' });
    try {
      var resendKey = process.env.RESEND_API_KEY || '';
      var emailFrom = process.env.EMAIL_FROM || 'noreply@fuelcoach.local';
      if (!resendKey) {
        return sendJson(res, 503, { error: 'Email non configurata: imposta RESEND_API_KEY e EMAIL_FROM nelle variabili del server (gratuito su resend.com)' });
      }
      var r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: emailFrom, to: eTo, subject: eSubject, text: eText })
      });
      if (!r.ok) {
        var errText = await r.text().catch(function () { return ''; });
        return sendJson(res, 502, { error: 'email non inviata (HTTP ' + r.status + '): ' + errText.slice(0, 200) });
      }
      ensureGroups();
      sendNotification('email', [sess.athleteId || 'coach'], 'Email inviata: ' + eSubject, { to: eTo });
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'email inviata ma salvataggio stato non riuscito' });
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 502, { error: 'email non inviata: ' + e.message });
    }
  }

  /* ==================== Integrazioni salute ==================== */

  /* Strava: URL di autorizzazione con nonce OAuth monouso legato alla sessione. */
  if (pathname === '/api/strava/auth-url' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var clientId = process.env.STRAVA_CLIENT_ID || '';
    if (!clientId) return sendJson(res, 503, { error: 'Strava non configurato: imposta STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET' });
    var sessionId = parseCookies(req).fc_sid;
    if (!sessionId || sessions.get(sessionId) !== sess) {
      return sendJson(res, 401, { error: 'collega Strava da una sessione browser attiva' });
    }
    var now = Date.now();
    stravaOAuthStates.forEach(function (pending, nonce) {
      if (pending.expiresAt <= now || !sessions.has(pending.sessionId)) stravaOAuthStates.delete(nonce);
    });
    if (stravaOAuthStates.size >= 500) {
      var oldestNonce = stravaOAuthStates.keys().next().value;
      if (oldestNonce) stravaOAuthStates.delete(oldestNonce);
    }
    var oauthState = crypto.randomBytes(32).toString('hex');
    stravaOAuthStates.set(oauthState, {
      athleteId: sess.athleteId,
      sessionId: sessionId,
      expiresAt: now + 10 * 60 * 1000
    });
    var redirectUri = (process.env.STRAVA_REDIRECT_URI || '') + '/api/strava/callback';
    var scope = 'activity:read_all';
    var authUrl = 'https://www.strava.com/oauth/authorize?client_id=' + encodeURIComponent(clientId) +
      '&redirect_uri=' + encodeURIComponent(redirectUri) + '&response_type=code&approval_prompt=auto&scope=' + scope +
      '&state=' + encodeURIComponent(oauthState);
    return sendJson(res, 200, { url: authUrl });
  }

  /* Strava: callback OAuth. Stato monouso + cookie impediscono il login CSRF
     e legano il token restituito allo stesso atleta che ha avviato il flusso. */
  if (pathname === '/api/strava/callback' && req.method === 'GET') {
    var oauthStateValue = String(searchParams && searchParams.get('state') || '');
    var pendingOAuth = stravaOAuthStates.get(oauthStateValue);
    if (oauthStateValue) stravaOAuthStates.delete(oauthStateValue);
    var callbackSessionId = parseCookies(req).fc_sid;
    if (!pendingOAuth || pendingOAuth.expiresAt <= Date.now() || !sess || sess.role !== 'atleta' ||
        sess.athleteId !== pendingOAuth.athleteId || callbackSessionId !== pendingOAuth.sessionId) {
      return sendJson(res, 403, { error: 'richiesta OAuth Strava non valida o scaduta: avvia di nuovo il collegamento' });
    }
    if (searchParams && searchParams.get('error')) {
      return sendJson(res, 400, { error: 'autorizzazione Strava annullata' });
    }
    var scode = searchParams && searchParams.get('code');
    if (!scode) return sendJson(res, 400, { error: 'codice autorizzazione mancante' });
    try {
      var tokenData = await integrations.stravaExchangeToken(scode);
      var a = state.athletes.find(function (x) { return x.id === pendingOAuth.athleteId; });
      if (!a) return sendJson(res, 404, { error: 'atleta non trovato' });
      a.integrations = a.integrations || {};
      a.integrations.strava = {
        accessToken: tokenData.accessToken,
        refreshToken: tokenData.refreshToken,
        expiresAt: tokenData.expiresAt,
        athleteId: tokenData.athleteId,
        athleteName: tokenData.athleteName,
        connected: true,
        connectedAt: Date.now()
      };
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      res.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' });
      return res.end();
    } catch (e) {
      return sendJson(res, 502, { error: 'Strava: ' + e.message });
    }
  }

  /* Strava: disconnetti */
  if (pathname === '/api/strava/disconnect' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var sa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!sa) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (sa.integrations) delete sa.integrations.strava;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* Strava: attività recenti, senza importarle nello storico condiviso. */
  if (pathname === '/api/strava/activities' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var sa2 = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!sa2) return sendJson(res, 404, { error: 'atleta non trovato' });
    try {
      var acts = await fetchStravaActivitiesFor(sa2);
      return sendJson(res, 200, { activities: acts });
    } catch (e) {
      return sendJson(res, e.status || 502, { error: 'Strava: ' + e.message });
    }
  }

  /* Strava: sincronizzazione esplicita e idempotente nello stato condiviso. */
  if (pathname === '/api/strava/sync' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var syncStravaAthlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!syncStravaAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    try {
      var stravaActivities = await fetchStravaActivitiesFor(syncStravaAthlete);
      var stravaSyncResult = await saveSyncedActivities(syncStravaAthlete, 'strava', stravaActivities);
      return sendJson(res, 200, Object.assign({ ok: true, syncedAt: syncStravaAthlete.integrations.strava.lastSyncedAt }, stravaSyncResult));
    } catch (e) {
      return sendJson(res, e.status || 502, { error: 'Strava: ' + e.message });
    }
  }

  /* Intervals.icu: connetti */
  if (pathname === '/api/intervals/connect' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var ib = await bodyJson(req);
    var apiKey = String((ib && ib.apiKey) || '').trim();
    var iAthleteId = String((ib && ib.athleteId) || '').trim();
    if (!apiKey) return sendJson(res, 400, { error: 'API key obbligatoria' });
    var ia = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ia) return sendJson(res, 404, { error: 'atleta non trovato' });
    ia.integrations = ia.integrations || {};
    ia.integrations.intervals = { apiKey: apiKey, athleteId: iAthleteId, connected: true, connectedAt: Date.now() };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* Intervals.icu: attività recenti */
  if (pathname === '/api/intervals/activities' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var ia2 = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ia2 || !ia2.integrations || !ia2.integrations.intervals) return sendJson(res, 400, { error: 'Intervals.icu non connesso' });
    try {
      var iacts = await integrations.intervalsFetchActivities(ia2.integrations.intervals.apiKey, ia2.integrations.intervals.athleteId);
      return sendJson(res, 200, { activities: iacts });
    } catch (e) {
      return sendJson(res, 502, { error: 'Intervals.icu: ' + e.message });
    }
  }

  /* Intervals.icu: sincronizzazione esplicita e idempotente nello stato condiviso. */
  if (pathname === '/api/intervals/sync' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var syncIntervalsAthlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!syncIntervalsAthlete || !syncIntervalsAthlete.integrations || !syncIntervalsAthlete.integrations.intervals) {
      return sendJson(res, 400, { error: 'Intervals.icu non connesso' });
    }
    try {
      var intervalsActivities = await integrations.intervalsFetchActivities(
        syncIntervalsAthlete.integrations.intervals.apiKey, syncIntervalsAthlete.integrations.intervals.athleteId
      );
      var intervalsSyncResult = await saveSyncedActivities(syncIntervalsAthlete, 'intervals', intervalsActivities);
      return sendJson(res, 200, Object.assign({ ok: true, syncedAt: syncIntervalsAthlete.integrations.intervals.lastSyncedAt }, intervalsSyncResult));
    } catch (e) {
      return sendJson(res, e.status || 502, { error: 'Intervals.icu: ' + e.message });
    }
  }

  /* Intervals.icu: disconnetti */
  if (pathname === '/api/intervals/disconnect' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var ia3 = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ia3) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (ia3.integrations) delete ia3.integrations.intervals;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* Upload file attività (FIT/TCX/CSV) */
  if (pathname === '/api/upload-activity' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var uploadA = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!uploadA) return sendJson(res, 404, { error: 'atleta non trovato' });
    try {
      var chunks = [];
      var uploadSize = 0;
      for await (var chunk of req) {
        uploadSize += chunk.length;
        if (uploadSize > UPLOAD_LIMIT_BYTES) {
          req.destroy();
          return sendJson(res, 413, { error: 'file troppo grande: il limite è 10 MB' });
        }
        chunks.push(chunk);
      }
      var rawBody = Buffer.concat(chunks);
      /* Support both raw binary (FIT) and JSON body (base64 for TCX/CSV) */
      var contentType = req.headers['content-type'] || '';
      var acts = [];
      if (contentType.includes('application/octet-stream') || contentType.includes('ant.fit')) {
        acts = integrations.parseFitSummary(rawBody);
      } else {
        var uploadJson = JSON.parse(rawBody.toString('utf8'));
        var fileContent = String(uploadJson.content || '');
        var fileName = String(uploadJson.name || 'upload');
        if (fileName.toLowerCase().endsWith('.fit')) {
          var fitBuf = Buffer.from(fileContent, 'base64');
          acts = integrations.parseFitSummary(fitBuf);
        } else if (fileName.toLowerCase().endsWith('.tcx') || fileName.toLowerCase().endsWith('.xml')) {
          acts = integrations.parseTcx(fileContent);
        } else if (fileName.toLowerCase().endsWith('.csv')) {
          acts = integrations.parseCsv(fileContent);
        } else {
          return sendJson(res, 400, { error: 'formato non supportato (usa .fit, .tcx, .xml o .csv)' });
        }
      }
      if (!acts.length) return sendJson(res, 400, { error: 'nessuna attività trovata nel file' });
      uploadA.log = uploadA.log || [];
      acts.forEach(function (act) {
        var alreadyLogged = uploadA.log.some(function (entry) { return entry.activity && entry.activity.id === act.id; });
        if (!alreadyLogged) uploadA.log.push({ id: 'act_' + String(act.id || crypto.randomBytes(4).toString('hex')), date: act.date || today(), activity: act, author: 'upload' });
      });
      var uploadResult = await saveSyncedActivities(uploadA, 'upload', acts);
      return sendJson(res, 200, Object.assign({ ok: true, count: acts.length }, uploadResult));
    } catch (e) {
      return sendJson(res, 502, { error: 'upload fallito: ' + e.message });
    }
  }

  /* Il coach registra la decisione sul piano relativo a un'attività; non
     modifica automaticamente alimenti o grammature. */
  if (pathname === '/api/activities/review' && req.method === 'POST') {
    if (!access.can(sess.role, 'activities:review')) return sendJson(res, 403, { error: 'solo il coach può registrare la decisione sul piano' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var reviewBody = await bodyJson(req);
    var reviewAthleteId = String((reviewBody && reviewBody.athleteId) || '').trim().slice(0, 100);
    var reviewActivityId = String((reviewBody && reviewBody.activityId) || '').trim().slice(0, 200);
    var reviewDecision = String((reviewBody && reviewBody.decision) || '');
    if (!reviewAthleteId || !reviewActivityId || ['keep', 'adapt'].indexOf(reviewDecision) < 0) {
      return sendJson(res, 400, { error: 'atleta, attività e decisione valida sono obbligatori' });
    }
    var reviewAthlete = state.athletes.find(function (x) { return x.id === reviewAthleteId; });
    if (!reviewAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    var reviewedActivity = (reviewAthlete.activities || []).find(function (x) { return x.id === reviewActivityId; });
    if (!reviewedActivity) return sendJson(res, 404, { error: 'attività non trovata' });
    var previousReview = reviewedActivity.review;
    reviewedActivity.review = { decision: reviewDecision, at: Date.now(), by: sess.role };
    state.updatedAt = Date.now();
    audit(auditFrom(req, sess, 'activity.review', reviewAthleteId, { decision: reviewDecision }));
    if (!(await persist())) {
      if (previousReview) reviewedActivity.review = previousReview;
      else delete reviewedActivity.review;
      return sendJson(res, 503, { error: 'decisione non salvata, riprova' });
    }
    return sendJson(res, 200, { ok: true, activity: reviewedActivity });
  }

  /* ==================== Food logging (atleta) ==================== */
  if (pathname === '/api/food-log' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var fa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!fa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var dateFilter = searchParams && searchParams.get('date');
    var logs = (fa.foodLog || []).filter(function (l) {
      return !dateFilter || l.date === dateFilter;
    });
    return sendJson(res, 200, { logs: logs.slice(-100) });
  }

  if (pathname === '/api/food-log' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var fla = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!fla) return sendJson(res, 404, { error: 'atleta non trovato' });
    var flBody = await bodyJson(req);
    var foodId = String((flBody && flBody.foodId) || '').trim();
    var grams = Number(flBody && flBody.grams);
    var meal = String((flBody && flBody.meal) || '').trim();
    var date = String((flBody && flBody.date) || today()).trim();
    if (!foodId) return sendJson(res, 400, { error: 'alimento obbligatorio' });
    if (!Number.isFinite(grams) || grams <= 0) return sendJson(res, 400, { error: 'grammatura non valida' });
    var food = state.foods.find(function (f) { return f.id === foodId; });
    if (!food) return sendJson(res, 404, { error: 'alimento non trovato' });
    var entry = {
      id: 'fl_' + crypto.randomBytes(4).toString('hex'),
      foodId: foodId,
      foodName: food.name,
      grams: Math.round(grams * 10) / 10,
      meal: meal || 'Pasto',
      date: date,
      time: new Date().toISOString().slice(11, 16),
      kcal: Math.round((food.kcal || 0) * grams / 100),
      p: Math.round((food.p || 0) * grams / 100 * 10) / 10,
      c: Math.round((food.c || 0) * grams / 100 * 10) / 10,
      fat: Math.round((food.fat || 0) * grams / 100 * 10) / 10,
      loggedAt: Date.now()
    };
    fla.foodLog = fla.foodLog || [];
    fla.foodLog.push(entry);
    if (fla.foodLog.length > 500) fla.foodLog = fla.foodLog.slice(-500);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, entry: entry });
  }

  if (pathname === '/api/food-log' && req.method === 'DELETE') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var flda = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!flda) return sendJson(res, 404, { error: 'atleta non trovato' });
    var fldBody = await bodyJson(req);
    var fldId = fldBody && fldBody.id;
    flda.foodLog = (flda.foodLog || []).filter(function (l) { return l.id !== fldId; });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== Ricette (coach) ==================== */
  if (pathname === '/api/recipes' && req.method === 'GET') {
    ensureGroups();
    return sendJson(res, 200, { recipes: state.recipes || [] });
  }

  if (pathname === '/api/recipes' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var rb = await bodyJson(req);
    var rName = String((rb && rb.name) || '').trim();
    if (!rName || rName.length < 2) return sendJson(res, 400, { error: 'nome ricetta non valido' });
    var rIngredients = Array.isArray(rb && rb.ingredients) ? rb.ingredients : [];
    var rRecipe = {
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      name: rName,
      description: String((rb && rb.description) || '').trim(),
      ingredients: rIngredients.map(function (ing) {
        return { foodId: ing.foodId, grams: Number(ing.grams) || 100 };
      }),
      instructions: String((rb && rb.instructions) || '').trim(),
      servings: Number(rb && rb.servings) || 1,
      tags: Array.isArray(rb && rb.tags) ? rb.tags : [],
      created: Date.now()
    };
    // Calcola macros totali
    var totalKcal = 0, totalP = 0, totalC = 0, totalFat = 0;
    rRecipe.ingredients.forEach(function (ing) {
      var f = state.foods.find(function (x) { return x.id === ing.foodId; });
      if (f) {
        totalKcal += (f.kcal || 0) * ing.grams / 100;
        totalP += (f.p || 0) * ing.grams / 100;
        totalC += (f.c || 0) * ing.grams / 100;
        totalFat += (f.fat || 0) * ing.grams / 100;
      }
    });
    rRecipe.macros = {
      kcal: Math.round(totalKcal),
      p: Math.round(totalP * 10) / 10,
      c: Math.round(totalC * 10) / 10,
      fat: Math.round(totalFat * 10) / 10
    };
    state.recipes = state.recipes || [];
    state.recipes.push(rRecipe);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipe: rRecipe, recipes: state.recipes });
  }

  if (pathname === '/api/recipes' && req.method === 'PUT') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var rub = await bodyJson(req);
    var ruId = rub && rub.id;
    var ruEntry = (state.recipes || []).find(function (r) { return r.id === ruId; });
    if (!ruEntry) return sendJson(res, 404, { error: 'ricetta non trovata' });
    if (rub.name != null) ruEntry.name = String(rub.name).trim();
    if (rub.description != null) ruEntry.description = String(rub.description).trim();
    if (Array.isArray(rub.ingredients)) ruEntry.ingredients = rub.ingredients.map(function (ing) {
      return { foodId: ing.foodId, grams: Number(ing.grams) || 100 };
    });
    if (rub.instructions != null) ruEntry.instructions = String(rub.instructions).trim();
    if (rub.servings != null) ruEntry.servings = Number(rub.servings) || 1;
    if (Array.isArray(rub.tags)) ruEntry.tags = rub.tags;
    // Ricalcola macros
    var rKcal = 0, rP = 0, rC = 0, rFat = 0;
    ruEntry.ingredients.forEach(function (ing) {
      var f = state.foods.find(function (x) { return x.id === ing.foodId; });
      if (f) {
        rKcal += (f.kcal || 0) * ing.grams / 100;
        rP += (f.p || 0) * ing.grams / 100;
        rC += (f.c || 0) * ing.grams / 100;
        rFat += (f.fat || 0) * ing.grams / 100;
      }
    });
    ruEntry.macros = { kcal: Math.round(rKcal), p: Math.round(rP * 10) / 10, c: Math.round(rC * 10) / 10, fat: Math.round(rFat * 10) / 10 };
    ruEntry.updated = Date.now();
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipe: ruEntry, recipes: state.recipes });
  }

  if (pathname === '/api/recipes' && req.method === 'DELETE') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var rdb = await bodyJson(req);
    var rdId = rdb && rdb.id;
    state.recipes = (state.recipes || []).filter(function (r) { return r.id !== rdId; });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipes: state.recipes });
  }

  /* ==================== Race fueling calculator (coach/atleta) ==================== */
  if (pathname === '/api/race-fuel' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    var rfBody = await bodyJson(req);
    var duration = Number(rfBody && rfBody.duration) || 0; // minuti
    var intensity = String((rfBody && rfBody.intensity) || 'moderato');
    var weight = Number(rfBody && rfBody.weight) || 70;
    var temp = Number(rfBody && rfBody.temp) || 20;
    var gutTolerance = String((rfBody && rfBody.gutTolerance) || 'medium');
    
    // Carboidrati per ora in base all'intensità
    var carbPerHour = 60;
    if (intensity === 'leggero') carbPerHour = 40;
    else if (intensity === 'moderato') carbPerHour = 60;
    else if (intensity === 'intenso') carbPerHour = 80;
    else if (intensity === 'gara') carbPerHour = 90;
    
    // Aggiustamento per tolleranza gastrointestinale
    if (gutTolerance === 'low') carbPerHour = Math.round(carbPerHour * 0.7);
    else if (gutTolerance === 'high') carbPerHour = Math.round(carbPerHour * 1.15);
    
    // Aggiustamento per temperatura
    var fluidPerHour = 500; // ml
    if (temp > 25) fluidPerHour = 750;
    if (temp > 30) fluidPerHour = 1000;
    
    // Sodio per ora (mg)
    var sodiumPerHour = 400;
    if (temp > 25) sodiumPerHour = 600;
    if (temp > 30) sodiumPerHour = 800;
    
    // Totale
    var totalCarbs = Math.round(carbPerHour * (duration / 60));
    var totalFluid = Math.round(fluidPerHour * (duration / 60));
    var totalSodium = Math.round(sodiumPerHour * (duration / 60));
    var totalKcal = totalCarbs * 4;
    
    // Carb-load (3 giorni prima)
    var carbLoadPerDay = Math.round(weight * 8); // g/kg per giorno
    
    // Piano per ora
    var hourlyPlan = [];
    for (var h = 0; h < Math.ceil(duration / 60); h++) {
      var remaining = duration - (h * 60);
      var hourDur = Math.min(60, remaining);
      hourlyPlan.push({
        hour: h + 1,
        duration: hourDur,
        carbs: Math.round(carbPerHour * (hourDur / 60)),
        fluid: Math.round(fluidPerHour * (hourDur / 60)),
        sodium: Math.round(sodiumPerHour * (hourDur / 60))
      });
    }
    
    return sendJson(res, 200, {
      duration: duration,
      intensity: intensity,
      weight: weight,
      temp: temp,
      gutTolerance: gutTolerance,
      carbPerHour: carbPerHour,
      fluidPerHour: fluidPerHour,
      sodiumPerHour: sodiumPerHour,
      totalCarbs: totalCarbs,
      totalFluid: totalFluid,
      totalSodium: totalSodium,
      totalKcal: totalKcal,
      carbLoadPerDay: carbLoadPerDay,
      hourlyPlan: hourlyPlan,
      tips: [
        'Inizia a bere 500ml di fluidi 2-3 ore prima della gara',
        'Consuma l\'ultimo solido 2-3 ore prima del via',
        'Usa gel ogni 20-30 minuti durante la gara',
        'Non superare mai 90g di carboidrati/ora (limite assorbimento intestinale)',
        'Testa il piano in allenamento prima della gara'
      ]
    });
  }

  /* ==================== Analytics (coach) ==================== */
  if (pathname === '/api/analytics' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    var athletes = state.athletes || [];
    var analytics = athletes.map(function (a) {
      var logs = a.log || [];
      var checkins = logs.filter(function (l) { return l.author === 'atleta'; });
      var lastCheckin = checkins.length ? checkins[checkins.length - 1] : null;
      var avgEnergy = checkins.length ? Math.round(checkins.reduce(function (s, l) { return s + (l.energy || 0); }, 0) / checkins.length * 10) / 10 : null;
      var avgSleep = checkins.length ? Math.round(checkins.reduce(function (s, l) { return s + (l.sleepHours || 0); }, 0) / checkins.length * 10) / 10 : null;
      var weights = checkins.filter(function (l) { return l.weight; }).map(function (l) { return l.weight; });
      var weightTrend = weights.length >= 2 ? Math.round((weights[weights.length - 1] - weights[0]) * 10) / 10 : null;
      var foodLogs = a.foodLog || [];
      var todayFood = foodLogs.filter(function (l) { return l.date === today(); });
      var todayKcal = todayFood.reduce(function (s, l) { return s + (l.kcal || 0); }, 0);
      var adherenceCounts = { low: 0, medium: 0, high: 0 };
      checkins.forEach(function (l) { if (l.adherence) adherenceCounts[l.adherence]++; });
      return {
        id: a.id,
        name: a.name,
        checkinCount: checkins.length,
        lastCheckin: lastCheckin ? lastCheckin.date : null,
        avgEnergy: avgEnergy,
        avgSleep: avgSleep,
        weightTrend: weightTrend,
        currentWeight: a.weight || null,
        todayKcal: todayKcal,
        adherenceCounts: adherenceCounts,
        groupIds: (state.groups || []).filter(function (g) { return (g.ids || []).indexOf(a.id) >= 0; }).map(function (g) { return g.id; })
      };
    });
    return sendJson(res, 200, { analytics: analytics, updatedAt: Date.now() });
  }

  /* ==================== Hydration tracking (atleta) ==================== */
  if (pathname === '/api/hydration' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var ha = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ha) return sendJson(res, 404, { error: 'atleta non trovato' });
    var hb = await bodyJson(req);
    var hAmount = Number(hb && hb.amount);
    var hDate = String((hb && hb.date) || today()).trim();
    if (!Number.isFinite(hAmount) || hAmount <= 0) return sendJson(res, 400, { error: 'quantità non valida (ml)' });
    ha.hydration = ha.hydration || [];
    ha.hydration.push({ id: 'h_' + crypto.randomBytes(4).toString('hex'), amount: Math.round(hAmount), date: hDate, time: new Date().toISOString().slice(11, 16), loggedAt: Date.now() });
    if (ha.hydration.length > 200) ha.hydration = ha.hydration.slice(-200);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/hydration' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var hg = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!hg) return sendJson(res, 404, { error: 'atleta non trovato' });
    var hDateFilter = searchParams && searchParams.get('date');
    var hLogs = (hg.hydration || []).filter(function (l) { return !hDateFilter || l.date === hDateFilter; });
    var hTotal = hLogs.reduce(function (s, l) { return s + (l.amount || 0); }, 0);
    return sendJson(res, 200, { logs: hLogs, total: hTotal });
  }

  /* ==================== Weight management (atleta) ==================== */
  if (pathname === '/api/weight-goal' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var wa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!wa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var wb = await bodyJson(req);
    var target = Number(wb && wb.target);
    var deadline = String((wb && wb.deadline) || '').trim();
    if (!Number.isFinite(target) || target < 30 || target > 150) return sendJson(res, 400, { error: 'peso target non valido (30-150 kg)' });
    wa.weightGoal = { target: target, deadline: deadline, setAt: Date.now() };
    // Calcola deficit calorico giornaliero per raggiungere il target
    var currentWeight = wa.weight || target;
    var diff = currentWeight - target;
    var weeks = deadline ? Math.max(1, Math.ceil((new Date(deadline) - Date.now()) / (7 * 24 * 3600 * 1000))) : 8;
    var weeklyRate = diff / weeks;
    var dailyDeficit = Math.round(weeklyRate * 7700 / 7); // 7700 kcal per kg
    wa.weightGoal.dailyDeficit = dailyDeficit;
    wa.weightGoal.weeklyRate = Math.round(weeklyRate * 100) / 100;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, weightGoal: wa.weightGoal });
  }

  if (pathname === '/api/weight-goal' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var wg = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!wg) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, { weightGoal: wg.weightGoal || null, currentWeight: wg.weight || null });
  }

  /* ==================== Carb periodization (atleta) ==================== */
  if (pathname === '/api/carb-periodization' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var cpa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!cpa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var cpb = await bodyJson(req);
    var enabled = !!(cpb && cpb.enabled);
    var method = String((cpb && cpb.method) || 'moderate');
    cpa.carbPeriodization = { enabled: enabled, method: method, updatedAt: Date.now() };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, carbPeriodization: cpa.carbPeriodization });
  }

  if (pathname === '/api/carb-periodization' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var cpg = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!cpg) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, { carbPeriodization: cpg.carbPeriodization || { enabled: false, method: 'moderate' } });
  }

  /* Niente token fittizi: questi provider non hanno un connettore attività
     attivo in questa build; l'importazione avviene tramite FIT/TCX/CSV. */
  if ((pathname === '/api/garmin/connect' || pathname === '/api/wahoo/connect' || pathname === '/api/trainingpeaks/connect') && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    return sendJson(res, 501, { error: 'sincronizzazione diretta non disponibile; esporta un file FIT, TCX o CSV e importalo qui' });
  }

  if (pathname === '/api/integrations/disconnect' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var db = await bodyJson(req);
    var provider = String((db && db.provider) || '').trim();
    if (!provider) return sendJson(res, 400, { error: 'provider obbligatorio' });
    var da = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!da) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (da.integrations) delete da.integrations[provider];
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== Barcode lookup (coach/atleta) ==================== */
  if (pathname === '/api/barcode' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    var barcode = searchParams && searchParams.get('code');
    if (!barcode || barcode.length < 3) return sendJson(res, 400, { error: 'codice a barre non valido' });
    try {
      var product = await integrations.searchOpenFoodFactsByBarcode(barcode);
      if (!product) return sendJson(res, 404, { error: 'prodotto non trovato su Open Food Facts' });
      return sendJson(res, 200, { product: product });
    } catch (e) {
      return sendJson(res, 502, { error: 'ricerca barcode fallita: ' + e.message });
    }
  }

  /* ==================== Carb periodization algorithm ==================== */
  if (pathname === '/api/carb-periodization/calculate' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var cpa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!cpa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var cpBody = await bodyJson(req);
    var load = String((cpBody && cpBody.load) || 'moderato');
    var baseKcal = Number(cpa.base) || 2500;
    var method = (cpa.carbPeriodization && cpa.carbPeriodization.method) || 'moderate';

    // Carboidrati per kg in base al carico
    var carbPerKg = { riposo: 3, leggero: 4, moderato: 5, intenso: 6, molto: 7, gara: 8 }[load] || 5;
    var weight = cpa.weight || 70;

    // Aggiustamento per metodo
    if (method === 'conservative') carbPerKg = Math.round(carbPerKg * 0.85);
    else if (method === 'aggressive') carbPerKg = Math.round(carbPerKg * 1.15);

    var totalCarbs = Math.round(carbPerKg * weight);
    var carbKcal = totalCarbs * 4;
    var remainingKcal = baseKcal - carbKcal;
    var proteinKcal = Math.round(baseKcal * 0.20);
    var fatKcal = remainingKcal - proteinKcal;
    var protein = Math.round(proteinKcal / 4);
    var fat = Math.round(fatKcal / 9);

    // Distribuzione per pasto (percentuali)
    var mealDist = { colazione: 0.25, spuntino: 0.10, pranzo: 0.30, merenda: 0.10, cena: 0.25 };
    var meals = Object.keys(mealDist).map(function (meal) {
      return {
        meal: meal,
        carbs: Math.round(totalCarbs * mealDist[meal]),
        protein: Math.round(protein * mealDist[meal]),
        fat: Math.round(fat * mealDist[meal]),
        kcal: Math.round(baseKcal * mealDist[meal])
      };
    });

    return sendJson(res, 200, {
      load: load,
      method: method,
      weight: weight,
      totalCarbs: totalCarbs,
      totalProtein: protein,
      totalFat: fat,
      totalKcal: baseKcal,
      carbPerKg: carbPerKg,
      meals: meals
    });
  }

  /* ==================== Dynamic nutrition plan ==================== */
  if (pathname === '/api/dynamic-plan' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var dpa = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!dpa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var todayIdx = (new Date().getDay() + 6) % 7;
    var dayNames = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
    var schemeId = dpa.week ? dpa.week[todayIdx] : null;
    var scheme = schemeId ? state.schemes.find(function (s) { return s.id === schemeId; }) : null;
    var load = scheme ? (scheme.load || 'moderato') : 'riposo';
    var cpEnabled = dpa.carbPeriodization && dpa.carbPeriodization.enabled;
    var plan = {
      date: today(),
      dayOfWeek: dayNames[todayIdx],
      scheme: scheme ? scheme.name : 'Giorno libero',
      load: load,
      loadLabel: LOADS_LABELS[load] || load,
      carbPeriodization: cpEnabled
    };
    if (cpEnabled) {
      // Calcola macros dinamici
      var baseKcal = dpa.base || 2500;
      var weight = dpa.weight || 70;
      var carbPerKg = { riposo: 3, leggero: 4, moderato: 5, intenso: 6, molto: 7, gara: 8 }[load] || 5;
      var method = (dpa.carbPeriodization && dpa.carbPeriodization.method) || 'moderate';
      if (method === 'conservative') carbPerKg = Math.round(carbPerKg * 0.85);
      else if (method === 'aggressive') carbPerKg = Math.round(carbPerKg * 1.15);
      plan.dynamicMacros = {
        carbs: Math.round(carbPerKg * weight),
        protein: Math.round(baseKcal * 0.20 / 4),
        fat: Math.round((baseKcal - carbPerKg * weight * 4 - baseKcal * 0.20) / 9),
        kcal: baseKcal
      };
    }
    return sendJson(res, 200, { plan: plan });
  }

  /* ==================== amministrazione del sito ==================== */
  /* Tutte le rotte qui sotto sono riservate all'amministratore: il coach
     gestisce atleti e piani, ma non l'archivio, le sessioni o le impostazioni. */
  if (pathname.indexOf('/api/admin/') === 0 && !access.isAdmin(sess.role)) {
    return sendJson(res, 403, { error: 'riservato all\'amministratore del sito' });
  }

  if (pathname === '/api/admin/overview' && req.method === 'GET') {
    const list = [];
    sessions.forEach(function (s, sid) { list.push(sessionPublic(sid, s)); });
    return sendJson(res, 200, {
      version: APP_VERSION,
      schemaVersion: state.schemaVersion || 1,
      storage: USE_SUPABASE ? (remoteOffline ? 'offline' : 'supabase') : 'file',
      ready: storageReady,
      canWrite: !storageBlocker(),
      storageError: storageError || '',
      lastRemoteError: lastRemoteError || '',
      schemaMissing: schemaMissing,
      supabaseHost: SB_HOST,
      supabaseConfigError: SB_CONFIG_ERROR,
      historyReady: USE_SUPABASE && historyReady !== false,
      lastSnapshotAt: lastSnapshotAt,
      uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      adminUser: ADMIN_USER,
      coachUser: COACH_USER,
      adminPasswordFromEnv: adminPasswordManagedByEnv(),
      coachPasswordFromEnv: !!(state && state.coachPass && state.coachPass.setBy === 'env'),
      counts: {
        athletes: state.athletes.length,
        auths: Object.keys(state.auth || {}).length,
        foods: state.foods.length,
        schemes: state.schemes.length,
        recipes: (state.recipes || []).length,
        groups: (state.groups || []).length,
        notifications: (state.notifications || []).length,
        studies: (state.savedStudies || []).length,
        sessions: sessions.size,
        audit: Array.isArray(state.audit) ? state.audit.length : 0,
        foodLogEntries: state.athletes.reduce(function (sum, a) { return sum + (a.foodLog || []).length; }, 0),
        checkins: state.athletes.reduce(function (sum, a) {
          return sum + (a.log || []).filter(function (l) { return l.author === 'atleta'; }).length;
        }, 0)
      },
      settings: settings(),
      updatedAt: state.updatedAt || 0,
      sessionsSample: list.slice(0, 5)
    });
  }

  if (pathname === '/api/admin/sessions' && req.method === 'GET') {
    const list = [];
    sessions.forEach(function (s, sid) { list.push(sessionPublic(sid, s)); });
    list.sort(function (a, b) { return (b.seen || 0) - (a.seen || 0); });
    return sendJson(res, 200, { sessions: list, total: list.length });
  }

  if (pathname === '/api/admin/sessions/revoke' && req.method === 'POST') {
    const body = (await bodyJson(req)) || {};
    const scope = String(body.scope || 'others');
    let removed = 0;
    const currentSid = (function () {
      const auth = req.headers.authorization || '';
      const m = /^Bearer\s+(.+)$/i.exec(auth);
      return m ? m[1].trim() : parseCookies(req).fc_sid;
    })();
    sessions.forEach(function (s, sid) {
      if (scope === 'all') { sessions.delete(sid); removed += 1; return; }
      if (scope === 'role' && s.role === body.role && sid !== currentSid) { sessions.delete(sid); removed += 1; return; }
      if (scope === 'athlete' && s.athleteId === body.athleteId) { sessions.delete(sid); removed += 1; return; }
      if (scope === 'others' && sid !== currentSid) { sessions.delete(sid); removed += 1; }
    });
    audit(auditFrom(req, sess, 'sessions-revoke', scope, { removed: removed }));
    return sendJson(res, 200, { ok: true, removed: removed, remaining: sessions.size });
  }

  if (pathname === '/api/admin/audit' && req.method === 'GET') {
    const limit = Math.min(200, Math.max(1, Number(searchParams && searchParams.get('limit')) || 100));
    const all = Array.isArray(state.audit) ? state.audit.slice().reverse() : [];
    return sendJson(res, 200, { entries: all.slice(0, limit), total: all.length, cap: access.AUDIT_CAP });
  }

  if (pathname === '/api/admin/settings' && req.method === 'GET') {
    return sendJson(res, 200, {
      settings: settings(),
      defaults: access.DEFAULT_SETTINGS,
      bounds: access.SETTINGS_BOUNDS
    });
  }

  if (pathname === '/api/admin/settings' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const patch = body && body.settings ? body.settings : body;
    const applied = access.applySettingsPatch(state.settings, patch);
    if (applied.errors.length) return sendJson(res, 400, { error: applied.errors.join('; ') });
    state.settings = applied.settings;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'settings', 'state', { changed: Object.keys(patch || {}) }));
    return sendJson(res, 200, { ok: true, settings: state.settings });
  }

  if (pathname === '/api/admin/users' && req.method === 'GET') {
    const rows = [{
      role: 'admin',
      name: 'Amministratore del sito',
      user: ADMIN_USER,
      id: 'admin',
      passwordManagedByEnv: adminPasswordManagedByEnv(),
      passwordSetBy: state.adminPass ? state.adminPass.setBy : 'assente',
      lastLogin: lastLoginFromAudit('admin', 'admin'),
      sessions: countSessionsFor(function (s) { return s.role === 'admin'; })
    }, {
      role: 'coach',
      name: 'Coach / nutrizionista',
      user: COACH_USER,
      id: 'coach',
      passwordManagedByEnv: PASSWORD_FROM_ENV,
      passwordSetBy: state.coachPass ? state.coachPass.setBy : 'assente',
      lastLogin: lastLoginFromAudit('coach', 'coach'),
      sessions: countSessionsFor(function (s) { return s.role === 'coach'; })
    }];
    state.athletes.forEach(function (a) {
      const credentials = (state.auth || {})[a.id] || {};
      rows.push({
        role: 'atleta',
        id: a.id,
        name: a.name,
        user: credentials.user || '',
        code: credentials.code || '',
        weight: a.weight || null,
        base: a.base || null,
        lastLogin: lastLoginFromAudit('atleta', a.id),
        sessions: countSessionsFor(function (s) { return s.role === 'atleta' && s.athleteId === a.id; })
      });
    });
    return sendJson(res, 200, { users: rows });
  }

  if (pathname === '/api/admin/coach-password' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const fresh = String((body && body.newPass) || '');
    if (fresh.length < 6) return sendJson(res, 400, { error: 'la password deve avere almeno 6 caratteri' });
    const made = makePass(fresh);
    state.coachPass = { salt: made.salt, hash: made.hash, setBy: 'admin' };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'coach-password-reset', 'coach'));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/admin-password' && req.method === 'POST') {
    if (adminPasswordManagedByEnv()) {
      return sendJson(res, 409, { error: 'la password dell\'amministratore è gestita dalla variabile ADMIN_PASSWORD su Render: modificala lì' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const oldPass = String((body && body.oldPass) || '');
    const fresh = String((body && body.newPass) || '');
    if (!checkAdminPass(oldPass)) return sendJson(res, 403, { error: 'password attuale non valida' });
    if (fresh.length < 10) return sendJson(res, 400, { error: 'la password dell\'amministratore deve avere almeno 10 caratteri' });
    const made = makePass(fresh);
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'user', createdAt: Date.now() };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'admin-password', 'admin'));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/athlete-password' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const entry = state.auth && state.auth[body.id];
    if (!entry) return sendJson(res, 404, { error: 'accesso atleta non trovato' });
    const wanted = body.code != null ? String(body.code).trim() : '';
    if (wanted && wanted.length < 4) return sendJson(res, 400, { error: 'la password deve avere almeno 4 caratteri' });
    entry.code = wanted || randomCode();
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'athlete-password', body.id));
    return sendJson(res, 200, { ok: true, user: entry.user, code: entry.code });
  }

  if (pathname === '/api/admin/backups' && req.method === 'GET') {
    if (!USE_SUPABASE) {
      return sendJson(res, 200, {
        available: false,
        reason: 'Lo storico delle copie è disponibile solo con Supabase configurato.',
        backups: []
      });
    }
    try {
      const rows = await sbHistoryList(50);
      return sendJson(res, 200, { available: true, backups: rows, settings: { intervalMinutes: settings().snapshotIntervalMinutes, retentionDays: settings().snapshotRetentionDays } });
    } catch (e) {
      return sendJson(res, 200, { available: false, reason: e.message, backups: [] });
    }
  }

  if (pathname === '/api/admin/backups/create' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    try {
      const snapshot = JSON.parse(JSON.stringify(state));
      await sbHistoryInsert(snapshot, 'manuale');
      lastSnapshotAt = Date.now();
      audit(auditFrom(req, sess, 'backup-create', 'state'));
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 502, { error: e.message });
    }
  }

  if (pathname === '/api/admin/backups/get' && req.method === 'GET') {
    const id = searchParams && searchParams.get('id');
    try {
      const row = await sbHistoryGet(id);
      return sendJson(res, 200, { backup: row });
    } catch (e) {
      return sendJson(res, 404, { error: e.message });
    }
  }

  if (pathname === '/api/admin/restore' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    if (String((body && body.confirm) || '') !== 'RIPRISTINA') {
      return sendJson(res, 400, { error: 'conferma mancante: inviare confirm: "RIPRISTINA"' });
    }
    let snapshot = body && body.snapshot;
    if (!snapshot && body && body.id) {
      try {
        const row = await sbHistoryGet(body.id);
        snapshot = row && row.snapshot;
      } catch (e) {
        return sendJson(res, 404, { error: e.message });
      }
    }
    if (!snapshot || typeof snapshot !== 'object' || !Array.isArray(snapshot.athletes)) {
      return sendJson(res, 400, { error: 'copia non valida: manca l\'elenco atleti' });
    }
    let restored;
    try {
      restored = migrateState(JSON.parse(JSON.stringify(snapshot)));
    } catch (e) {
      return sendJson(res, 400, { error: 'copia non ripristinabile: ' + e.message });
    }
    /* Copia di sicurezza dello stato attuale prima di sostituirlo. */
    try { await sbHistoryInsert(JSON.parse(JSON.stringify(state)), 'pre-ripristino'); } catch (e) { /* non blocca */ }
    restored.adminPass = state.adminPass;
    restored.settings = state.settings;
    restored.audit = Array.isArray(state.audit) ? state.audit : [];
    restored.auth = rebuildAuth(restored.auth || {}, restored.athletes);
    restored.updatedAt = Date.now();
    state = restored;
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'restore', String(body.id || 'snapshot-inviato')));
    return sendJson(res, 200, { ok: true, athletes: state.athletes.length, schemaVersion: state.schemaVersion });
  }

  if (pathname === '/api/admin/export' && req.method === 'GET') {
    const includeCredentials = String(searchParams && searchParams.get('credentials')) === '1';
    const copy = JSON.parse(JSON.stringify(state));
    if (!includeCredentials) {
      delete copy.auth;
      delete copy.coachPass;
      delete copy.adminPass;
    }
    copy.audit = Array.isArray(copy.audit) ? copy.audit.slice(-100) : [];
    copy.exportedAt = Date.now();
    copy.exportedBy = 'admin';
    copy.appVersion = APP_VERSION;
    const body = JSON.stringify(copy, null, 1);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-' + today() + '.json"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body)
    });
    return res.end(body);
  }

  if (pathname === '/api/admin/integrity' && req.method === 'GET') {
    const issues = [];
    const add = function (level, code, message, ref) {
      issues.push({ level: level, code: code, message: message, ref: ref || '' });
    };
    const athleteIds = {};
    state.athletes.forEach(function (a) {
      if (!a.id) add('error', 'athlete-senza-id', 'Atleta senza identificativo', a.name || '');
      if (athleteIds[a.id]) add('error', 'atleta-duplicato', 'Identificativo atleta duplicato', a.id);
      athleteIds[a.id] = true;
      if (!(state.auth || {})[a.id]) add('error', 'atleta-senza-accesso', 'Atleta senza credenziali: non può entrare', a.name || a.id);
      (a.week || []).forEach(function (schemeId, index) {
        if (schemeId && !state.schemes.some(function (s) { return s.id === schemeId; })) {
          add('error', 'giorno-schema-mancante', 'Il giorno ' + (index + 1) + ' punta a uno schema inesistente', (a.name || a.id) + ' → ' + schemeId);
        }
      });
      Object.keys(a.overrides || {}).forEach(function (key) {
        const parts = key.split('|');
        const scheme = state.schemes.find(function (s) { return s.id === parts[0]; });
        if (!scheme) { add('warn', 'override-schema-mancante', 'Personalizzazione su uno schema inesistente', key); return; }
        const meal = (scheme.meals || []).find(function (m) { return m.id === parts[1]; });
        if (!meal) { add('warn', 'override-pasto-mancante', 'Personalizzazione su un pasto inesistente', key); return; }
        if (parts[2] && !(meal.items || []).some(function (i) { return i.id === parts[2]; })) {
          add('warn', 'override-voce-mancante', 'Personalizzazione su una voce inesistente', key);
        }
      });
      (a.foodLog || []).forEach(function (entry) {
        if (entry.foodId && !state.foods.some(function (f) { return f.id === entry.foodId; })) {
          add('info', 'diario-alimento-mancante', 'Voce del diario con alimento rimosso dalla libreria', (a.name || a.id) + ' → ' + (entry.foodName || entry.foodId));
        }
      });
    });
    const seenUsers = {};
    Object.keys(state.auth || {}).forEach(function (id) {
      const entry = state.auth[id] || {};
      const key = String(entry.user || '').toLowerCase();
      if (!key) add('error', 'accesso-senza-utente', 'Credenziale senza nome utente', id);
      if (seenUsers[key]) add('error', 'utente-duplicato', 'Nome utente duplicato tra atleti', entry.user);
      seenUsers[key] = true;
      if (!athleteIds[id]) add('warn', 'accesso-orfano', 'Credenziale di un atleta che non esiste più', entry.user || id);
    });
    (state.groups || []).forEach(function (g) {
      (g.ids || []).forEach(function (id) {
        if (!athleteIds[id]) add('warn', 'gruppo-atleta-mancante', 'Gruppo con un atleta che non esiste più', (g.name || g.id) + ' → ' + id);
      });
    });
    (state.notifications || []).forEach(function (n) {
      if (n.to && !athleteIds[n.to]) add('info', 'notifica-orfana', 'Notifica destinata a un atleta rimosso', n.id);
    });
    (state.recipes || []).forEach(function (r) {
      (r.ingredients || []).forEach(function (ing) {
        if (!state.foods.some(function (f) { return f.id === ing.foodId; })) {
          add('warn', 'ricetta-alimento-mancante', 'Ricetta con un ingrediente non più in libreria', (r.name || r.id) + ' → ' + ing.foodId);
        }
      });
    });
    const summary = { error: 0, warn: 0, info: 0 };
    issues.forEach(function (i) { summary[i.level] += 1; });
    return sendJson(res, 200, {
      checked: {
        athletes: state.athletes.length,
        schemes: state.schemes.length,
        foods: state.foods.length,
        recipes: (state.recipes || []).length,
        groups: (state.groups || []).length,
        notifications: (state.notifications || []).length,
        auth: Object.keys(state.auth || {}).length
      },
      summary: summary,
      issues: issues.slice(0, 200),
      totalIssues: issues.length
    });
  }

  if (pathname === '/api/admin/cleanup' && req.method === 'POST') {
    const removedSessions = pruneExpiredSessions();
    const before = (state.notifications || []).length;
    if (Array.isArray(state.notifications) && state.notifications.length > 500) {
      state.notifications = state.notifications.slice(-500);
    }
    const removedNotifications = before - (state.notifications || []).length;
    state.updatedAt = Date.now();
    if (storageReady && !(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'cleanup', 'sessions', { removedSessions: removedSessions, removedNotifications: removedNotifications }));
    return sendJson(res, 200, { ok: true, removedSessions: removedSessions, removedNotifications: removedNotifications });
  }

  return sendJson(res, 404, { error: 'non trovato' });
}

/* ---------------- file statici ---------------- */
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/data.js': ['data.js', 'application/javascript; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/json; charset=utf-8'],
  '/sw.js': ['sw.js', 'application/javascript; charset=utf-8']
};

function serveStatic(req, res, pathname) {
  if (pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  const entry = STATIC[pathname] || STATIC['/'];
  fs.readFile(path.join(__dirname, entry[0]), (err, buf) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('File non disponibile');
    }
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Cache-Control': 'no-store',
      'Content-Length': buf.length
    });
    res.end(buf);
  });
}

/* ---------------- header di sicurezza ---------------- */
/* Applicazione privata: niente indicizzazione, nessun uso dentro un iframe,
   nessuno script o stile da origini esterne. Gli stili e lo script inline di
   index.html sono ammessi con 'unsafe-inline'. */
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self' 'unsafe-inline'; connect-src 'self'; form-action 'self'; " +
    "base-uri 'none'; frame-ancestors 'none'"
};

function applySecurityHeaders(res) {
  Object.keys(SECURITY_HEADERS).forEach(function (name) {
    res.setHeader(name, SECURITY_HEADERS[name]);
  });
}

/* ---------------- avvio ---------------- */
const server = http.createServer((req, res) => {
  applySecurityHeaders(res);
  let parsedUrl;
  try { parsedUrl = new URL(req.url, 'http://localhost'); }
  catch (e) { parsedUrl = new URL('/', 'http://localhost'); }
  const pathname = parsedUrl.pathname;
  const isApi = pathname.indexOf('/api/') === 0;

  /* rate limiting: solo le API, per non contare i file statici */
  if (isApi && rateLimited(req)) {
    res.setHeader('Retry-After', '60');
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'troppe richieste: riprova tra poco' }));
  }
  /* CSRF protection */
  if (isApi && !checkCsrf(req)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'richiesta non autorizzata (CSRF)' }));
  }

  if (isApi) {
    api(req, res, pathname, parsedUrl.searchParams).catch((e) => {
      console.error('API:', e && e.message);
      if (!res.headersSent) sendJson(res, 500, { error: 'errore interno' });
    });
    return;
  }
  serveStatic(req, res, pathname);
});

/* ---------------- avvio ---------------- */
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function serverReadyMsg() {
  console.log('Fuel Coach in ascolto sulla porta ' + PORT + ' — utente coach: ' + COACH_USER +
    ' — archivio: ' + (USE_SUPABASE ? (remoteOffline ? 'Supabase non disponibile' : 'Supabase') : 'file locale'));
}

async function loadRemote() {
  const remote = await sbLoad();
  if (!remote) return null;
  const previousVersion = Number(remote.schemaVersion || 1);
  const migrated = migrateState(remote);
  migrated.auth = rebuildAuth(migrated.auth || {}, migrated.athletes);
  return { state: migrated, migrated: previousVersion < CURRENT_SCHEMA_VERSION };
}

async function initStorage() {
  if (!USE_SUPABASE) {
    const loaded = loadState();
    if (loaded) {
      state = loaded.state;
      const reset = resetAllPasswordsOnce();
      const seeded = ensureCoachPass();
      const adminSeeded = ensureAdminPass();
      if ((loaded.migrated || reset || seeded || adminSeeded) && !(await persist())) throw new Error('migrazione archivio locale non salvata');
    } else {
      state = seedState({});
      resetAllPasswordsOnce();
      ensureCoachPass();
      ensureAdminPass();
      if (!(await persist())) throw new Error('creazione archivio locale non riuscita');
    }
    console.log('Archivio: file locale ' + STATE_FILE);
    return;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const remote = await loadRemote();
      if (remote) {
        state = remote.state;
        const reset = resetAllPasswordsOnce();
        const seeded = ensureCoachPass();
        const adminSeeded = ensureAdminPass();
        if ((remote.migrated || reset || seeded || adminSeeded) && !(await persist())) throw new Error('migrazione archivio non salvata');
        console.log('Archivio: Supabase, ' + remote.state.athletes.length + ' atleti caricati.');
      } else {
        state = seedState({});
        resetAllPasswordsOnce();
        ensureCoachPass();
        ensureAdminPass();
        const ok = await persist();
        if (!ok) throw new Error('primo salvataggio Supabase non riuscito');
        console.log('Archivio: Supabase, primi dati di esempio creati.');
      }
      lastRemoteError = '';
      return;
    } catch (e) {
      lastRemoteError = e.message;
      console.error('Supabase: ' + e.message + ' (tentativo ' + attempt + ' di 3)');
      /* tabella mancante o chiave rifiutata: serve un intervento, non un nuovo tentativo */
      if (schemaMissing || attempt >= 3) break;
      await sleep(5000);
    }
  }

  /* Modalità offline: non sovrascrivo lo stato remoto con esempi e non accetto
     scritture. L'accesso resta sospeso finché la causa non è risolta. */
  remoteOffline = true;
  state = seedState({});
  /* Anche con l'archivio remoto irraggiungibile l'amministratore deve poter
     entrare e vedere la causa dal pannello. */
  ensureAdminPass();
  console.error('Archivio: Supabase non utilizzabile (' + lastRemoteError + '). Riprovo in background ogni 30 secondi.');
  scheduleRemoteRecovery();
}

/* Un solo controllo alla volta: la pagina di accesso lo richiede quando
   l'utente torna dopo aver creato la tabella. */
let remoteCheckRunning = false;
let remoteLastCheck = 0;

async function remoteRecovery() {
  if (!USE_SUPABASE || !remoteOffline || remoteCheckRunning) return;
  remoteCheckRunning = true;
  remoteLastCheck = Date.now();
  try {
    const remote = await loadRemote();
    if (remote) {
      state = remote.state;
      remoteOffline = false;
      const reset = resetAllPasswordsOnce();
      const seeded = ensureCoachPass();
      const adminSeeded = ensureAdminPass();
      if ((remote.migrated || reset || seeded || adminSeeded) && !(await persist())) throw new Error('migrazione archivio non salvata');
    } else {
      state = seedState({});
      remoteOffline = false;
      resetAllPasswordsOnce();
      ensureCoachPass();
      ensureAdminPass();
      if (!(await persist())) throw new Error('primo salvataggio Supabase non riuscito');
    }
    storageReady = true;
    storageError = '';
    lastRemoteError = '';
    console.log('Archivio: Supabase di nuovo disponibile (' + state.athletes.length + ' atleti).');
  } catch (e) {
    remoteOffline = true;
    lastRemoteError = e.message;
    console.error('Supabase: ' + e.message);
  } finally {
    remoteCheckRunning = false;
  }
}

/* Rivaluta subito lo stato remoto, al massimo una volta ogni pochi secondi. */
async function checkRemoteNow() {
  if (!USE_SUPABASE || !remoteOffline || remoteCheckRunning) return;
  if (Date.now() - remoteLastCheck < 4000) return;
  await remoteRecovery();
}

function scheduleRemoteRecovery() {
  const t = setTimeout(async () => {
    await remoteRecovery();
    if (remoteOffline) scheduleRemoteRecovery();
  }, 30000);
  if (t.unref) t.unref();
}

/* I dati di esempio esistono da subito, così una richiesta non trova mai
   l'archivio vuoto: finché storageReady è falso le scritture sono bloccate. */
if (!state) state = seedState({});

server.listen(PORT, '0.0.0.0', serverReadyMsg);
initStorage()
  .then(function () { storageReady = true; })
  .catch(function (e) {
    storageError = e.message;
    console.error('Archivio non inizializzato: ' + e.message + '. Avvio in sola lettura per proteggere i dati.');
  });
