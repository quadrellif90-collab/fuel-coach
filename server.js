'use strict';

/* Fuel Coach — server: file statici, accesso coach/atleta, stato condiviso.
   Nessuna dipendenza esterna: gira con il solo Node. */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const seed = require('./data.js');
const { CURRENT_SCHEMA_VERSION, migrateState } = require('./migrations.js');
const integrations = require('./integrations.js');

/* Versione della build in esecuzione: visibile in /api/health e nella scheda
   Archivio, così su Render si capisce subito cosa è stato pubblicato. */
let APP_VERSION = '2.1.0';
try { APP_VERSION = require('./package.json').version || APP_VERSION; } catch (e) { /* immagine senza package.json */ }

const UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024;
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

const PORT = Number(process.env.PORT) || 8080;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');
const COACH_USER = (process.env.COACH_USER || 'coach').trim();
const PASSWORD_FROM_ENV = !!(process.env.COACH_PASSWORD || '').trim();
const COACH_PASSWORD = PASSWORD_FROM_ENV ? process.env.COACH_PASSWORD : 'coach2026';
/* Password con cui si entra la prima volta, prima di sceglierne una propria. */
const DEFAULT_COACH_PASSWORD = 'cosch2026';
const STARTER_PASSWORDS = ['cosch2026', 'coach2026'];
/* USDA rimosso: la ricerca alimentare usa Open Food Facts (Italia). */

const sessions = new Map(); /* sid -> { role, athleteId } */
let state = null;

/* ---------------- protezione degli accessi ---------------- */
/* I tentativi falliti si contano per indirizzo IP: oltre la soglia il login
   risponde 429 per qualche minuto. Dietro un proxy (Render) l'indirizzo reale
   arriva in X-Forwarded-For, altrimenti si usa la connessione. */
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 8;
const loginFailures = new Map();

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (forwarded) return forwarded;
  return (req.socket && req.socket.remoteAddress) || 'sconosciuto';
}

function loginBlockedFor(req) {
  const ip = clientIp(req);
  const entry = loginFailures.get(ip);
  if (!entry) return 0;
  if (Date.now() > entry.until) { loginFailures.delete(ip); return 0; }
  return entry.count >= LOGIN_MAX_FAILURES ? Math.ceil((entry.until - Date.now()) / 1000) : 0;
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
    coachPass: starterCoachPass(),
    foods: seed.DEFAULT_FOODS.map((f) => Object.assign({}, f, {
      source: { type: 'offline-fallback', label: 'Dataset offline Fuel Coach (riferimento CREA/BDA-aligned) — verificare prima dell’uso', verified: false }
    })),
    schemes: seed.buildDefaultSchemes(),
    athletes,
    savedStudies: [],
    groups: [],
    notifications: [],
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
   entro pochi decine di MB anche sul piano gratuito. Se la tabella non esiste
   si riprova ogni ora: la si può creare senza riavviare il server. */
let historyReady = null; /* null = da verificare, false = tabella non trovata */
let historyRetryAt = 0;
let lastSnapshotAt = 0;
const SNAPSHOT_INTERVAL_MS = 60 * 60 * 1000;
const HISTORY_RETRY_MS = 60 * 60 * 1000;
const SNAPSHOT_RETENTION_DAYS = 14;

async function sbSnapshot() {
  if (!USE_SUPABASE || remoteOffline || !state) return;
  var now = Date.now();
  /* Un 404 non è definitivo: la tabella può essere creata mentre il server gira. */
  if (historyReady === false) {
    if (now < historyRetryAt) return;
  } else if (now - lastSnapshotAt < SNAPSHOT_INTERVAL_MS) {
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
      historyRetryAt = now + HISTORY_RETRY_MS;
      return;
    }
    historyReady = r.ok;
    if (!r.ok) return;
    const cutoff = new Date(now - SNAPSHOT_RETENTION_DAYS * 24 * 3600 * 1000).toISOString();
    await sbFetch(SB_URL + '/rest/v1/fuel_state_history?created_at=lt.' + encodeURIComponent(cutoff), {
      method: 'DELETE',
      headers: sbHeaders({ Prefer: 'return=minimal' })
    });
  } catch (e) {
    /* il backup non deve mai far fallire il salvataggio */
  }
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

/* ---------------- password del coach ---------------- */
function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 64).toString('hex');
}

/* Password iniziale salvata nell'archivio: si cambia dalle impostazioni. */
function starterCoachPass() {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPass(DEFAULT_COACH_PASSWORD, salt), setBy: 'default' };
}

/* Archivi vecchi possono non avere una password: la si crea, così l'accesso
   non resta mai bloccato da un campo mancante. */
function ensureCoachPass() {
  if (state && state.coachPass && state.coachPass.salt && state.coachPass.hash) return false;
  state.coachPass = starterCoachPass();
  return true;
}

/* Vale la password salvata nell'archivio. Finché è ancora quella iniziale si
   accettano "cosch2026" (anche scritto coach2026) e COACH_PASSWORD, così il
   primo accesso non dipende dal ricordare quale fosse configurata.
   Appena il coach ne sceglie una propria, vale solo quella. */
function checkCoachPass(pass) {
  const typed = String(pass == null ? '' : pass).trim();
  const cp = state && state.coachPass;

  if (cp && cp.salt && cp.hash) {
    if (cp.setBy === 'default') {
      if (STARTER_PASSWORDS.indexOf(typed.toLowerCase()) !== -1) return true;
      if (PASSWORD_FROM_ENV && typed === COACH_PASSWORD.trim()) return true;
    }
    const a = Buffer.from(hashPass(pass, cp.salt), 'hex');
    const b = Buffer.from(cp.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  if (PASSWORD_FROM_ENV && typed === COACH_PASSWORD.trim()) return true;
  return STARTER_PASSWORDS.indexOf(typed.toLowerCase()) !== -1;
}

/* ---------------- HTTP ---------------- */
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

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
  if (!session.ts || Date.now() - session.ts > SESSION_TTL_MS) {
    sessions.delete(sid);
    return null;
  }
  return session;
}

function sessionInfo(s) {
  if (!s) return { role: null };
  if (s.role === 'coach') return { role: 'coach', name: 'Coach' };
  const a = state.athletes.find((x) => x.id === s.athleteId);
  return { role: 'atleta', athleteId: s.athleteId, name: a ? a.name : '' };
}

function athleteState(athleteId) {
  const a = state.athletes.find((x) => x.id === athleteId);
  if (!a) return null;
  const myNotifs = (state.notifications || []).filter(function (n) { return n.to === athleteId; }).slice(-30);
  return { v: state.v, foods: state.foods, schemes: state.schemes, athletes: [a], notifications: myNotifs };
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
    const blocked = storageBlocker();
    if (blocked) return sendJson(res, 503, { error: blocked });
    const body = await bodyJson(req);
    if (!body) return sendJson(res, 400, { error: 'richiesta non valida' });

    const user = String(body.user || '').trim();
    const pass = String(body.pass || '');
    let found = null;

    /* tollero spazi accidentali all'inizio o alla fine della password */
    if (user.toLowerCase() === COACH_USER.toLowerCase() && checkCoachPass(pass)) {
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
      return sendJson(res, 401, { error: 'Credenziali non valide' });
    }
    clearLoginFailures(req);

    /* scarto le sessioni vecchie */
    const cutoff = Date.now() - SESSION_TTL_MS;
    sessions.forEach((v, k) => { if (!v.ts || v.ts < cutoff) sessions.delete(k); });

    const sid = crypto.randomBytes(24).toString('hex');
    const session = Object.assign({ ts: Date.now() }, found);
    sessions.set(sid, session);
    res.setHeader('Set-Cookie', 'fc_sid=' + sid + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000');
    return sendJson(res, 200, Object.assign({ token: sid }, sessionInfo(session)));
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
      passwordFromEnv: PASSWORD_FROM_ENV,
      defaultPassword: !PASSWORD_FROM_ENV,
      needsSetup: !(state && state.coachPass),
      starterPassword: !!(state && state.coachPass && state.coachPass.setBy === 'default'),
      /* La password iniziale non viene più restituita da qui: chiunque
         raggiunga questa rotta la leggerebbe. Resta documentata nel README. */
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

  /* Cambia la password del coach: serve essere collegati come coach, oppure
     indicare la password attuale. La scelta fatta qui sostituisce quella
     iniziale e da quel momento vale solo questa. */
  if (pathname === '/api/coach-password' && req.method === 'POST') {
    await checkRemoteNow();
    const blocked = storageBlocker();
    if (blocked) return sendJson(res, 503, { error: blocked });
    const body = await bodyJson(req);
    const fresh = String((body && body.newPass) || '');
    if (fresh.length < 6) return sendJson(res, 400, { error: 'la password deve avere almeno 6 caratteri' });
    /* Serve essere collegati come coach, oppure dare la password attuale. */
    const asCoach = !!(sess && sess.role === 'coach');
    if (state && state.coachPass && !asCoach && !checkCoachPass(String((body && body.oldPass) || ''))) {
      return sendJson(res, 403, { error: 'password attuale non valida' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    state.coachPass = { salt, hash: hashPass(fresh, salt), setBy: 'user' };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true });
  }

  if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });

  if (pathname === '/api/food-search' && req.method === 'GET') {
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il nutrizionista può cercare nel database alimentare' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il nutrizionista può cercare nella letteratura' });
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
    return sendJson(res, 200, {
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
    });
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    if (sess.role === 'coach') {
      return sendJson(res, 200, {
        v: state.v, schemaVersion: state.schemaVersion || 1,
        foods: state.foods, schemes: state.schemes, athletes: state.athletes,
        savedStudies: state.savedStudies || [], auth: state.auth, updatedAt: state.updatedAt || 0,
        groups: state.groups || [], notifications: state.notifications || []
      });
    }
    const st = athleteState(sess.athleteId);
    if (!st) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, st);
  }

  if (pathname === '/api/state' && req.method === 'PUT') {
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach può modificare i piani' });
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
      if (!a.weight && p.weight) a.weight = p.weight;
    });

    state.foods = incoming.foods;
    state.schemes = incoming.schemes;
    state.athletes = incoming.athletes;
    if (Array.isArray(incoming.savedStudies)) state.savedStudies = incoming.savedStudies;
    if (Array.isArray(incoming.groups)) state.groups = incoming.groups;
    /* notifications è di sola competenza del server: un salvataggio del coach
       non deve cancellare i messaggi appena creati da /api/notify-group né
       riportare a "non letto" quelli già letti dagli atleti. */
    state.schemaVersion = CURRENT_SCHEMA_VERSION;
    state.updatedAt = Date.now();
    state.auth = rebuildAuth(state.auth || {}, state.athletes);
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    return sendJson(res, 200, { ok: true, auth: state.auth, athletes: state.athletes });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
    const previousState = state;
    state = seedState(state.auth || {});
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state = previousState;
      return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
    ensureGroups();
    return sendJson(res, 200, { groups: state.groups || [], notifications: state.notifications || [] });
  }

  if (pathname === '/api/groups' && req.method === 'POST') {
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
    return sendJson(res, 200, {
      configured: !!process.env.RESEND_API_KEY,
      emailFrom: process.env.EMAIL_FROM || ''
    });
  }

  if (pathname === '/api/send-email' && req.method === 'POST') {
    if (sess.role !== 'coach') return sendJson(res, 403, { error: 'solo il coach' });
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

  /* Strava: URL di autorizzazione */
  if (pathname === '/api/strava/auth-url' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var clientId = process.env.STRAVA_CLIENT_ID || '';
    if (!clientId) return sendJson(res, 503, { error: 'Strava non configurato: imposta STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET' });
    var redirectUri = (process.env.STRAVA_REDIRECT_URI || '') + '/api/strava/callback';
    var scope = 'activity:read_all';
    var authUrl = 'https://www.strava.com/oauth/authorize?client_id=' + encodeURIComponent(clientId) +
      '&redirect_uri=' + encodeURIComponent(redirectUri) + '&response_type=code&approval_prompt=auto&scope=' + scope;
    return sendJson(res, 200, { url: authUrl });
  }

  /* Strava: callback OAuth */
  if (pathname === '/api/strava/callback' && req.method === 'GET') {
    var scode = searchParams && searchParams.get('code');
    if (!scode) return sendJson(res, 400, { error: 'codice autorizzazione mancante' });
    try {
      var tokenData = await integrations.stravaExchangeToken(scode);
      var a = state.athletes.find(function (x) { return x.id === sess.athleteId; });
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
      /* Il browser arriva qui da strava.com: si torna all'app invece di
         mostrare il JSON grezzo. */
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

  /* Strava: attività recenti */
  if (pathname === '/api/strava/activities' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var sa2 = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!sa2 || !sa2.integrations || !sa2.integrations.strava) return sendJson(res, 400, { error: 'Strava non connesso' });
    var sInt = sa2.integrations.strava;
    try {
      /* Refresh token if expired */
      if (sInt.expiresAt && sInt.expiresAt < Date.now() / 1000 + 60) {
        if (!sInt.refreshToken) return sendJson(res, 401, { error: 'token scaduto, riconnetti Strava' });
        var refreshed = await integrations.stravaRefreshToken(sInt.refreshToken);
        sInt.accessToken = refreshed.accessToken;
        sInt.expiresAt = refreshed.expiresAt;
        await persist();
      }
      var acts = await integrations.stravaFetchActivities(sInt.accessToken, 20);
      return sendJson(res, 200, { activities: acts });
    } catch (e) {
      return sendJson(res, 502, { error: 'Strava: ' + e.message });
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

  /* Intervals.icu: attività */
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
      acts.forEach(function (act) { uploadA.log.push({ id: 'act_' + crypto.randomBytes(4).toString('hex'), date: act.date || today(), activity: act, author: 'upload' }); });
      uploadA.integrations = uploadA.integrations || {};
      uploadA.integrations.uploads = (uploadA.integrations.uploads || []).concat(acts);
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      return sendJson(res, 200, { ok: true, activities: acts, count: acts.length });
    } catch (e) {
      return sendJson(res, 502, { error: 'upload fallito: ' + e.message });
    }
  }

  return sendJson(res, 404, { error: 'non trovato' });
}

/* ---------------- file statici ---------------- */
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/data.js': ['data.js', 'application/javascript; charset=utf-8']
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

  if (pathname.indexOf('/api/') === 0) {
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
      const seeded = ensureCoachPass();
      if ((loaded.migrated || seeded) && !(await persist())) throw new Error('migrazione archivio locale non salvata');
    } else {
      state = seedState({});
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
        const seeded = ensureCoachPass();
        if ((remote.migrated || seeded) && !(await persist())) throw new Error('migrazione archivio non salvata');
        console.log('Archivio: Supabase, ' + remote.state.athletes.length + ' atleti caricati.');
      } else {
        state = seedState({});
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
      const seeded = ensureCoachPass();
      if ((remote.migrated || seeded) && !(await persist())) throw new Error('migrazione archivio non salvata');
    } else {
      state = seedState({});
      remoteOffline = false;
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
