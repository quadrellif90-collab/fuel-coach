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
const statePatchBook = require('./statepatch.js');
const integrations = require('./integrations.js');
const recipeBook = require('./recipes.js');
const recipeImportBook = require('./recipe-import.js');
const channels = require('./channels.js');
const deliveryLogBook = require('./delivery-log.js');
const opsReportBook = require('./ops-report.js');
const deliveryChecklistBook = require('./delivery-checklist.js');
const inviteBook = require('./invites.js');
const adminResetBook = require('./admin-reset.js');
const gpxBook = require('./gpx.js');
const restoreCheckBook = require('./restore-check.js');
const diary = require('./diary.js');
const mailer = require('./mailer.js');
const healthBook = require('./health.js');
const evidenceBook = require('./evidence.js');
const shareBook = require('./share.js');
const bloodBook = require('./blood.js');
const attachmentsBook = require('./attachments.js');
const offsiteBook = require('./offsite.js');
const calendarBook = require('./calendar.js');
const activityFixesBook = require('./activity-fixes.js');
const activityWeatherBook = require('./activity-weather.js');
const activityMediaBook = require('./activity-media.js');
const segmentsBook = require('./segments.js');
const backupKit = require('./backup-kit.js');
const workoutBook = require('./workout.js');
const challengesBook = require('./challenges.js');
const progressShareBook = require('./progress-share.js');
const commsBook = require('./comms.js');
const staffBook = require('./staff.js');
const privacyBook = require('./privacy.js');
const supportBook = require('./support.js');
const drillBook = require('./restore-drill.js');
const engagementBook = require('./engagement.js');
const adaptationBook = require('./adaptation.js');
const reportBook = require('./report.js');
const ingestBook = require('./ingest.js');
const idempotencyBook = require('./idempotency.js');
const repairBook = require('./repair.js');
const statusBook = require('./status.js');
const secretsBook = require('./secrets.js');
const oauthBook = require('./oauth.js');
const healthRoutes = require('./routes/health.js');
const equipmentRoutes = require('./routes/equipment.js');
const coachingRoutes = require('./routes/coaching.js');
const productRoutes = require('./routes/product.js');
const aiRoutes = require('./routes/ai.js');
const outbound = require('./outbound.js');
const securityTxt = require('./securitytxt.js');
const planningRoutes = require('./routes/planning.js');
const connectionRoutes = require('./routes/connections.js');
const assistantRoutes = require('./routes/assistant.js');
const icsBook = require('./ics.js');
const clientErrorsBook = require('./client-errors.js');
const nutritionBook = require('./nutrition.js');
const activityLoadBook = require('./activity-load.js');
const operationalDayBook = require('./operational-day.js');
/* Passkey, rotte pubbliche e cifratura dei dati sanitari a riposo. */
const passkeyRoutes = require('./routes/passkeys.js');
const publicRoutes = require('./routes/public.js');
const supportRoutes = require('./routes/support.js');
const fieldcrypto = require('./fieldcrypto.js');
const pushBook = require('./push.js');

/* Versione della build in esecuzione: visibile in /api/health e nella scheda
   Archivio, così su Render si capisce subito cosa è stato pubblicato. */
let APP_VERSION = '5.211.0';
try { APP_VERSION = require('./package.json').version || APP_VERSION; } catch (e) { /* immagine senza package.json */ }
let PACKAGE_VERSION = '';
try { PACKAGE_VERSION = require('./package.json').version || APP_VERSION; } catch (e) { PACKAGE_VERSION = APP_VERSION; }

/* Istante di avvio e interruttore dei lavori periodici. Le sonde li usano:
   subito dopo un risveglio il lavoro periodico parte da solo, e un processo
   appena nato non deve risultare "in ritardo" prima del primo giro. */
const BOOTED_AT = Date.now();
const JOBS_DISABLED = process.env.NODE_ENV === 'test' && process.env.FC_DISABLE_JOBS === '1';

const LOADS_LABELS = { riposo: 'Riposo', leggero: 'Leggero', moderato: 'Moderato', intenso: 'Intenso', molto: 'Molto', gara: 'Gara' };

/* `PORT=0` è una richiesta vera: «scegli tu una porta libera». Con
   `Number('0') || 8080` lo zero spariva e il servizio prendeva la 8080, che le
   prove in parallelo si contendevano: tre prove HTTP restavano senza servizio
   con «server non avviato» e `EADDRINUSE`. */
const PORT_ENV = String(process.env.PORT == null ? '' : process.env.PORT).trim();
const PORT = PORT_ENV && Number.isFinite(Number(PORT_ENV)) ? Number(PORT_ENV) : 8080;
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
/* Segreto condiviso con Telegram per il webhook del bot: se manca, il webhook
   accetta solo la firma standard di Telegram tramite questo token casuale.
   F-040: senza variabile si genera un segreto casuale per processo, mai un
   valore deterministico noto a chi conosce il codice. */
const TELEGRAM_WEBHOOK_SECRET = (process.env.TELEGRAM_WEBHOOK_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');

/* I dati di esempio partono dallo stesso dataset della libreria alimentare. */
const SEED_FOODS = seed.DEFAULT_FOODS.map((f) => Object.assign({}, f, {
  source: { type: 'offline-fallback', label: 'Dataset offline Fuel Coach (riferimento CREA/BDA-aligned) — verificare prima dell’uso', verified: false }
}));

const security = require('./security');
const attachmentDeletes = require('./attachment-deletes');
const mfaPending = new Map();
const emailSendLog = new Map();
const mfaHandler = require('./mfa').handler(mfaPending);
const sessions = new Map(); /* impronta del token -> { role, athleteId, created, ts, seen, ip, agent } */
const stravaOAuthStates = new Map(); /* nonce -> { athleteId, sessionId, expiresAt } */
const activityWeatherCache = new Map();
let state = null;

/* Impostazioni operative: stanno nell'archivio, così l'amministratore le
   cambia dall'app senza toccare le variabili di Render. */
function settings() {
  return access.normalizeSettings(state && state.settings);
}
function sessionTtlMs() { return settings().sessionTtlDays * 24 * 3600 * 1000; }

/* ---------------- sessioni che sopravvivono ai riavvii ---------------- */
/* Il token di sessione non finisce mai nell'archivio: si conserva solo la sua
   impronta SHA-256. Così un riavvio del servizio (deploy o risveglio di Render)
   non chiude più tutti gli accessi, e chi legge l'archivio non può usarla. */
const SESSION_STORE_MAX = 2000;

function sessionHash(sid) {
  return crypto.createHash('sha256').update('fuel-session:' + String(sid || '')).digest('hex');
}

function syncSessionsToState() {
  if (!state) return;
  const rows = [];
  sessions.forEach(function (s) {
    rows.push({
      hash: s.hash || '',
      role: s.role || 'atleta',
      athleteId: s.athleteId || '',
      created: s.created || s.ts || 0,
      ts: s.ts || 0,
      ip: s.ip || '',
      agent: s.agent || '',
      staffId: s.staffId || '',
      userName: s.userName || 'Coaching'
    });
  });
  state.sessions = rows.slice(0, SESSION_STORE_MAX);
}

function loadSessionsFromState() {
  sessions.clear();
  const rows = state && Array.isArray(state.sessions) ? state.sessions : [];
  const cutoff = Date.now() - sessionTtlMs();
  rows.forEach(function (row) {
    if (!row || !row.hash || !row.ts || row.ts < cutoff) return;
    if (sessions.size >= SESSION_STORE_MAX) return;
    sessions.set(row.hash, {
      hash: row.hash,
      role: row.role,
      athleteId: row.athleteId || null,
      created: row.created || row.ts,
      ts: row.ts,
      seen: row.ts,
      ip: row.ip || '',
      agent: row.agent || '',
      staffId: row.staffId || '',
      userName: row.userName || ''
    });
  });
}

function revokeAccountSessions(role, athleteId, exceptHash) {
  const matches = row => row.role === role && (role !== 'atleta' || row.athleteId === athleteId) && row.hash !== exceptHash;
  const before = [...sessions.entries()];
  sessions.forEach((row, key) => { if (matches({ ...row, hash: key })) sessions.delete(key); });
  if (state && Array.isArray(state.sessions)) state.sessions = state.sessions.filter(row => !matches(row));
  return before;
}
/* Account staff: si revoca una persona senza toccare le altre. */
function revokeStaffSessions(staffId, exceptHash) {
  const wanted = String(staffId || '');
  const matches = row => String(row.staffId || '') === wanted && row.hash !== exceptHash;
  const before = [...sessions.entries()];
  sessions.forEach((row, key) => { if (matches({ ...row, hash: key })) sessions.delete(key); });
  if (state && Array.isArray(state.sessions)) state.sessions = state.sessions.filter(row => !matches(row));
  return before;
}

function restoreSessionMap(entries) { sessions.clear(); entries.forEach(([key, row]) => sessions.set(key, row)); syncSessionsToState(); }
function setCredential(entry, password) { entry.password = makePass(password); delete entry.code; delete entry.noPassword; }

/* Chiude una sessione per token: toglie anche la copia nell'archivio. */
function dropSession(sid) {
  if (!sid) return false;
  const had = sessions.delete(sessionHash(sid));
  if (had) {
    syncSessionsToState();
    /* Prima che l'archivio sia pronto non si scrive: si sovrascriverebbe
       lo stato remoto con i dati di esempio. */
    if (storageReady) void persist();
  }
  return had;
}

/* Registro delle operazioni: solo azioni e bersagli, mai password o contenuti.
   SEC-12: gli eventi critici vengono persistiti subito (coalescing 100 ms),
   così login falliti/export/inviti non restano solo in memoria. */
let auditPersistTimer = null;
function audit(entry) {
  const item = access.appendAudit(state, entry);
  const action = String((entry && entry.action) || '');
  if (item && typeof storageReady !== 'undefined' && storageReady &&
      /(login|export|backup|restore|invite|email|connections|staff-|admin\.|passkey|mfa|password|erasure|delete|audit)/i.test(action) &&
      !auditPersistTimer) {
    auditPersistTimer = setTimeout(function () {
      auditPersistTimer = null;
      if (storageReady) void persist();
    }, 100);
    if (auditPersistTimer.unref) auditPersistTimer.unref();
  }
  return item;
}
function auditFrom(req, sess, action, target, extra) {
  var who = '';
  if (sess) {
    if (sess.role === 'atleta') who = String(sess.athleteId || '');
    else who = sess.staffId ? 'staff:' + (sess.userName || sess.staffId) : (sess.role === 'admin' ? 'admin' : 'coach');
  }
  const details = extra && typeof extra === 'object' ? extra : {};
  const meta = details.meta && typeof details.meta === 'object'
    ? Object.assign({}, details, details.meta) : Object.assign({}, details);
  delete meta.meta;
  const ok = meta.ok;
  delete meta.ok;
  return {
    role: sess ? sess.role : 'sistema',
    user: who || String(meta.user || ''),
    action: action,
    target: target || '',
    ip: req ? clientIp(req) : '',
    ok: ok !== false,
    meta: meta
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

/* Indirizzo pubblico del servizio, ricavato dal proxy (Render, Cloud Run):
   serve a registrare il webhook di Telegram senza chiederlo all'utente. */
function publicOriginOf(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() ||
    ((req.socket && req.socket.encrypted) ? 'https' : 'http');
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? proto + '://' + host : '';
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
/* Il fuso del prodotto è Roma; il container (Render) parte in UTC. Le date si
   calcolano con Intl sul fuso italiano, così non dipendono da TZ né da tzdata:
   un check-in inviato dopo mezzanotte resta nel giorno giusto. */
const PRODUCT_TIMEZONE = 'Europe/Rome';

function romeParts(date) {
  var at = (date instanceof Date) ? date : new Date(date || Date.now());
  try {
    /* sv-SE produce "AAAA-MM-GG HH:MM", ordine già corretto. */
    var formatted = new Intl.DateTimeFormat('sv-SE', {
      timeZone: PRODUCT_TIMEZONE,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).format(at);
    var match = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})$/.exec(formatted);
    if (match) return { date: match[1], hour: Number(match[2]), minute: Number(match[3]) };
  } catch (e) { /* Intl senza dati: si ripiega su UTC */ }
  var iso = at.toISOString();
  return { date: iso.slice(0, 10), hour: Number(iso.slice(11, 13)), minute: Number(iso.slice(14, 16)) };
}

function today() {
  return romeParts().date;
}

/* Giorno della settimana con lunedì = 0, calcolato sulla data italiana. */
function weekDayIndex(date) {
  var day = new Date(romeParts(date).date + 'T00:00:00Z').getUTCDay();
  return (day + 6) % 7;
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

/* Gli atleti il cui accesso è stato ricreato leggendo l'archivio: la ricevuta
   vive quanto il processo, e la legge il controllo di integrità. */
let accessRebuilt = [];

/* Un accesso per atleta: nome utente stabile, password rigenerabile.

   `opts.recover` dice come trattare un atleta che nell'archivio non ha più
   nessun accesso: senza firma se ne inventa una password (i dati dimostrativi
   nascono così), con `recover` l'accesso si ricrea **senza password** — una
   password inventata non la conosce nessuno — e l'identificativo finisce in
   `opts.missing`, che è la ricevuta letta dal controllo di integrità (F-013). */
function rebuildAuth(prev, athletes, opts) {
  const out = {};
  const used = new Set();
  const recover = !!(opts && opts.recover);
  const missing = opts && Array.isArray(opts.missing) ? opts.missing : null;

  athletes.forEach((a) => {
    const p = prev[a.id];
    if (p && p.user) {
      /* Un accesso creato da un invito non ha ancora una password: senza
         `noPassword` la migrazione ne inventerebbe una che nessuno conosce, e
         l'invito smetterebbe di chiedere il nome. */
      out[a.id] = p.noPassword && !p.password
        ? { user: p.user, password: null, noPassword: true }
        : security.migrateCredential({ ...p });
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
    if (recover) {
      out[a.id] = { user: user, password: null, noPassword: true };
      if (missing) missing.push(a.id);
      return;
    }
    out[a.id] = security.migrateCredential({ user, code: randomCode() });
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

/* Chiude gli inviti ancora aperti di un atleta: serve quando la password viene
   cambiata dal coach, così un link vecchio non può sovrascriverla. */
function revokeInvitesFor(athleteId, now) {
  if (!state || !Array.isArray(state.invites)) return 0;
  const at = Number(now) || Date.now();
  let n = 0;
  state.invites.forEach(function (invite) {
    if (invite && invite.athleteId === athleteId && !invite.usedAt && !invite.revokedAt) {
      invite.revokedAt = at;
      n += 1;
    }
  });
  return n;
}

/* SEC-01: revoca delle passkey. Demozione/cambio ruolo, disattivazione,
   rimozione e cambio password chiudono anche le passkey, non solo le
   sessioni: altrimenti la credenziale del dispositivo riapre l'accesso con
   il vecchio ruolo o dopo un reset pensato per escludere qualcuno.
   Restituisce quante ne ha tolte; chi chiama tiene la lista precedente per
   ripristinarla se il salvataggio non riesce. */
function revokePasskeysFor(targets) {
  if (!state || !Array.isArray(state.passkeys)) return 0;
  const wanted = new Set([].concat(targets || []));
  const before = state.passkeys.length;
  state.passkeys = state.passkeys.filter(function (row) { return row && !wanted.has(row.target); });
  return before - state.passkeys.length;
}

/* Le passkey di una persona dello staff: quelle legate al suo account e, se è
   il coach storico, anche quelle dell'accesso `coach` senza staffId. */
function passkeyTargetsForStaff(staffId) {
  const targets = ['staff:' + String(staffId || '')];
  const row = staffBook.byId(state && state.staff, staffId);
  const coach = coachAccount();
  if (row && coach && row.id === coach.id) targets.push('coach');
  return targets;
}

/* SEC-02: chi può invitare un atleta **esistente** (il link può anche
   reimpostargli la password, quindi vale quanto impostarla: stessa regola di
   /api/code). Amministratore sempre; coach/nutricoach proprietario, oppure
   atleta senza proprietario; mai un altro coach, mai il nutrizionista.
   Creare un atleta nuovo con invito resta aperto a tutto lo staff. */
function canInviteExistingAthlete(sess, athlete) {
  if (!sess || !athlete) return false;
  if (sess.role === 'admin') return true;
  if (!access.can(sess.role, 'athletes:write')) return false;
  const ownerId = String(athlete.coachId || '');
  return !ownerId || ownerId === String(sess.staffId || '');
}

function inviteCreatorIs(sess, invite) {
  if (!sess || !invite) return false;
  const creator = String(invite.createdByStaffId || '');
  return !!creator && creator === String(sess.staffId || sess.role || '');
}

/* Il nome utente è di una persona sola: gli atleti non prendono quello di un
   altro atleta, né quello dello staff. */
function userTakenIn(user) {
  const wanted = String(user || '').toLowerCase();
  if (!wanted) return true;
  if ([COACH_USER, ADMIN_USER].some(function (u) { return u.toLowerCase() === wanted; })) return true;
  if (Object.keys(state.auth || {}).some(function (id) {
    const row = state.auth[id];
    return row && String(row.user || '').toLowerCase() === wanted;
  })) return true;
  return (Array.isArray(state.staff) ? state.staff : []).some(function (row) {
    return row && String(row.user || '').toLowerCase() === wanted;
  });
}

/* Un nome utente libero, ricavato dal nome: «giulia.rossi», e se è preso
   «giulia.rossi2» e così via. */
function uniqueUserFor(name) {
  const base = slug(name);
  let user = base;
  let n = 2;
  while (userTakenIn(user)) { user = base + n; n += 1; }
  return user;
}

/* Un atleta nuovo, con tutte le collezioni che la migrazione aggiunge agli
   altri: si passa dalla migrazione invece di ripetere l'elenco dei campi, così
   un atleta creato oggi è uguale a uno creato ieri. */
function newAthleteFor(name) {
  const record = {
    id: 'a_' + crypto.randomBytes(5).toString('hex'),
    name: String(name || '').slice(0, 80),
    primarySport: 'entrambi',
    base: 3400,
    weight: '',
    week: [null, null, null, null, null, null, null],
    overrides: {},
    notes: []
  };
  state.athletes = Array.isArray(state.athletes) ? state.athletes : [];
  state.athletes.push(record);
  state = migrateState(state);
  return state.athletes.find(function (a) { return a.id === record.id; }) || record;
}

function seedState(prevAuth) {
  /* Un archivio nuovo nasce pulito: nessun accesso da ricreare. */
  accessRebuilt = [];
  const athletes = seed.buildDefaultAthletes();
  const foods = SEED_FOODS.map((f) => Object.assign({}, f));
  /* Lo stato nuovo nasce come v8 e attraversa le migrazioni: così ogni
     collezione aggiunta dopo (salute, calendario, comunicazioni, connessioni)
     esiste da subito anche per chi parte da zero. */
  const base = {
    v: 1,
    schemaVersion: 8,
    coachPass: null,
    adminPass: null,
    coachProfile: { contact: channels.normalizeContact({}, channels.DEFAULT_CONTACT) },
    settings: access.normalizeSettings(null),
    audit: [],
    foods: foods,
    schemes: seed.buildDefaultSchemes(),
    athletes,
    savedStudies: [],
    groups: [],
    challenges: [],
    progressShares: [],
    notifications: [],
    scheduledNotifs: [],
    recipes: recipeBook.defaultRecipes().map(function (recipe) {
      return Object.assign({}, recipe, { macros: recipeBook.computeMacros(recipe, foods) });
    }),
    racePlans: [],
    /* Alimenti eliminati dall'amministratore: il catalogo non li rimette. */
    removedFoodIds: [],
    /* Inviti per gli atleti: nell'archivio resta solo l'impronta del token. */
    invites: [],
    /* Sessioni attive (solo impronte dei token): sopravvivono ai riavvii. */
    sessions: [],
    auth: rebuildAuth(prevAuth || {}, athletes)
  };
  return migrateState(base);
}

function loadState() {
  let raw;
  try { raw = fs.readFileSync(STATE_FILE, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  /* I campi sanitari nell'archivio sono sigillati: si aprono qui, una volta,
     e il resto del programma lavora sempre su dati in chiaro. */
  const parsed = fieldcrypto.openState(JSON.parse(raw), process.env).state;
  const previousVersion = Number(parsed && parsed.schemaVersion || 1);
  const migrated = migrateState(parsed);
  /* Un accesso che l'archivio non ha più non si reinventa in silenzio: si
     ricrea senza password e si scrive nella ricevuta, così l'amministratore lo
     legge invece di scoprirlo dal telefono dell'atleta (F-013). */
  const rebuilt = [];
  migrated.auth = rebuildAuth(migrated.auth || {}, migrated.athletes, { recover: true, missing: rebuilt });
  accessRebuilt = rebuilt;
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
/* Riferimento del progetto Supabase: serve solo a portare l'utente dritto al
   SQL Editor quando manca la tabella. È l'host del progetto, non un segreto. */
const SB_PROJECT_REF = (function () {
  try {
    const m = /^([a-z0-9-]+)\.supabase\.co$/i.exec(new URL(SB_URL).hostname);
    return m ? m[1] : '';
  } catch (e) { return ''; }
})();
const SB_SQL_EDITOR_URL = SB_PROJECT_REF
  ? 'https://supabase.com/dashboard/project/' + SB_PROJECT_REF + '/sql/new'
  : '';
let remoteOffline = false;
let storageReady = false;
let storageError = '';
let archiveTooNew = null; /* { archive, server } quando l'archivio è più recente del codice */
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
      /* `updated_at` è la data che si legge nel dashboard Supabase: senza,
         resta quella della creazione e sembra che i salvataggi si siano
         fermati. Se una vecchia installazione non ha la colonna, si riscrive
         senza, come si fa per le etichette dello storico. */
      const write = async function (withTimestamp) {
        const row = { id: 1, data: fieldcrypto.sealState(state, process.env).state };
        if (withTimestamp) row.updated_at = new Date().toISOString();
        return sbFetch(SB_URL + '/rest/v1/fuel_state', {
          method: 'POST',
          headers: sbHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify([row])
        });
      };
      let r = await write(true);
      if (!r.ok && r.status === 400) r = await write(false);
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
   si riprova ogni ora: la si può creare senza riavviare il server.
   Due limiti tengono l'archivio lontano dal tetto del piano: la conservazione
   in giorni e un tetto al numero di copie. I giorni da soli non bastano, perché
   lo stato cresce e con lui ogni copia. */
let historyReady = null; /* null = da verificare, false = tabella non trovata */
let historyRetryAt = 0;
let lastSnapshotAt = 0;

const SNAPSHOT_RETRY_MS = 60 * 60 * 1000;
/* Tetto di sicurezza: oltre questo numero di copie le più vecchie escono, anche
   se la conservazione in giorni le terrebbe. A 0,12 MB per copia sono ~24 MB. */
const SNAPSHOT_MAX_COPIES = 200;
/* Quando l'archivio è pieno si scende a questo numero e si riprova: meglio
   poche copie recenti che nessuno spazio per salvare i dati. */
const SNAPSHOT_KEEP_ON_FULL = 20;

function snapshotIntervalMs() {
  return settings().snapshotIntervalMinutes * 60 * 1000;
}
function snapshotRetentionDays() {
  return settings().snapshotRetentionDays;
}

/* Elimina le copie oltre le `keep` più recenti (o oltre il tetto) e dice quante
   ne ha tolte. Non lancia: una copia non deve mai far fallire nient'altro. */
async function sbHistoryTrim(keep) {
  if (!USE_SUPABASE) return 0;
  const limit = Math.max(1, Math.min(SNAPSHOT_MAX_COPIES, Number(keep) || SNAPSHOT_MAX_COPIES));
  try {
    const read = await sbFetch(SB_URL + '/rest/v1/fuel_state_history?select=id&order=created_at.desc&offset=' + limit, { headers: sbHeaders() });
    if (!read.ok) return 0;
    const rows = await read.json();
    if (!Array.isArray(rows) || !rows.length) return 0;
    const ids = rows.map(function (row) { return String(Number(row && row.id) || 0); })
      .filter(function (id) { return id !== '0'; })
      /* Gli identificativi viaggiano nell'indirizzo: si tiene corto, tanto il
         giro successivo toglie il resto. */
      .slice(0, 400);
    if (!ids.length) return 0;
    const removed = await sbFetch(SB_URL + '/rest/v1/fuel_state_history?id=in.(' + ids.join(',') + ')', {
      method: 'DELETE',
      headers: sbHeaders({ Prefer: 'return=minimal' })
    });
    return removed.ok ? ids.length : 0;
  } catch (e) {
    return 0;
  }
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
  const write = function () {
    return sbFetch(SB_URL + '/rest/v1/fuel_state_history', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify([{ snapshot: internalSnapshotCopy(state), schema_version: state.schemaVersion || 1 }])
    });
  };
  try {
    let r = await write();
    if (r.status === 404) {
      historyReady = false;
      historyRetryAt = now + SNAPSHOT_RETRY_MS;
      return;
    }
    /* Archivio pieno (carico troppo grande o spazio esaurito): si libera subito
       lo spazio scritto dalle copie e si riprova una volta. Il salvataggio dei
       dati non deve mai dipendere dallo spazio delle copie. */
    if (!r.ok && (r.status === 413 || r.status === 507)) {
      const freed = await sbHistoryTrim(SNAPSHOT_KEEP_ON_FULL);
      if (freed) r = await write();
    }
    historyReady = r.ok;
    if (!r.ok) return;
    const cutoff = new Date(now - snapshotRetentionDays() * 24 * 3600 * 1000).toISOString();
    await sbFetch(SB_URL + '/rest/v1/fuel_state_history?created_at=lt.' + encodeURIComponent(cutoff), {
      method: 'DELETE',
      headers: sbHeaders({ Prefer: 'return=minimal' })
    });
    /* Il tetto al numero di copie si applica a ogni giro: se l'amministratore
       alza la conservazione, lo spazio non cresce senza limite. */
    await sbHistoryTrim();
  } catch (e) {
    /* il backup non deve mai far fallire il salvataggio */
  }
}

/* Storico disponibile all'amministratore: elenco, lettura di una copia e
   creazione di una copia su richiesta. L'etichetta (manuale, pre-ripristino)
   vive in una colonna che le archivi più vecchi non hanno: la si chiede solo
   se è risultata presente, con un ripiego senza etichetta altrimenti. */
let historyLabel = null; /* null = da verificare, true = c'è, false = manca */
let historyLabelRetryAt = 0; /* dopo un 400 si riprova con l'etichetta tra un po' */
const HISTORY_LABEL_RETRY_MS = 15 * 60 * 1000;
/* Vero se conviene chiedere l'etichetta: quando la colonna è risultata
   assente si ripiega, ma non per sempre — se la colonna arriva (per esempio
   con l'ALTER di supabase/schema.sql) il server se ne accorge da solo. */
function wantsHistoryLabel() {
  return historyLabel !== false || Date.now() >= historyLabelRetryAt;
}
async function sbHistoryList(limit) {
  if (!USE_SUPABASE) throw new Error('lo storico è disponibile solo con Supabase');
  const take = Math.min(100, Math.max(1, Number(limit) || 30));
  const read = async (withLabel) => {
    const select = 'id,created_at,schema_version' + (withLabel ? ',label' : '');
    return sbFetch(SB_URL + '/rest/v1/fuel_state_history?select=' + select + '&order=created_at.desc&limit=' + take, { headers: sbHeaders() });
  };
  const withLabel = wantsHistoryLabel();
  let r = await read(withLabel);
  /* Un 400 qui quasi sempre significa "colonna label inesistente": si ripiega
     senza etichetta invece di lasciare il pannello copie senza elenco. */
  if (r.status === 400) {
    if (withLabel) r = await read(false);
    historyLabel = false;
    historyLabelRetryAt = Date.now() + HISTORY_LABEL_RETRY_MS;
  } else if (r.ok && withLabel) {
    historyLabel = true;
  }
  if (r.status === 404) { historyReady = false; throw new Error('tabella fuel_state_history assente: eseguire supabase/schema.sql'); }
  if (!r.ok) throw new Error('lettura storico HTTP ' + r.status + sbHttpHint(r.status));
  historyReady = true;
  return r.json();
}

/* Data dell'ultima copia già presente nell'archivio: senza leggerla, il
   pannello mostra "ultima —" a ogni riavvio anche quando le copie ci sono. */
async function loadLastSnapshot() {
  if (!USE_SUPABASE) return;
  try {
    const rows = await sbHistoryList(1);
    const at = rows && rows[0] ? Date.parse(rows[0].created_at) : 0;
    if (at) lastSnapshotAt = at;
  } catch (e) {
    /* la tabella può mancare: il pannello lo segnala già */
  }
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
  const write = async (withLabel) => {
    const row = { snapshot: snapshot, schema_version: snapshot.schemaVersion || 1 };
    if (withLabel && label) row.label = label;
    return sbFetch(SB_URL + '/rest/v1/fuel_state_history', {
      method: 'POST',
      headers: sbHeaders({ Prefer: 'return=minimal' }),
      body: JSON.stringify([row])
    });
  };
  const withLabel = wantsHistoryLabel();
  let r = await write(withLabel);
  if (!r.ok) {
    /* La copia non deve mai perdersi: se il 400 veniva dall'etichetta, si
       registra senza e si riprova con l'etichetta più avanti. */
    if (withLabel) r = await write(false);
    historyLabel = false;
    historyLabelRetryAt = Date.now() + HISTORY_LABEL_RETRY_MS;
  } else if (withLabel) {
    historyLabel = true;
  }
  if (!r.ok) throw new Error('scrittura copia HTTP ' + r.status + sbHttpHint(r.status));
  historyReady = true;
  return { ok: true, label: label || '' };
}

/* Copia giornaliera fuori dal database, nello Storage del progetto: compressa,
   una al giorno, trenta giorni. La scrive il servizio quando il lavoro
   periodico gira, quindi non dipende da un job esterno che può fermarsi senza
   che nessuno lo sappia. Registra anche la ricevuta che legge `/opsz`, così la
   sonda misura un lavoro che esiste davvero. */
const OFFSITE_MAX_AGE_MS = 20 * 3600 * 1000;

async function sbOffsiteBackup() {
  if (!USE_SUPABASE || remoteOffline || !state) return { skipped: true };
  const last = Number((state.ops && state.ops.lastBackupAt) || 0);
  const named = String((state.ops && state.ops.lastBackupName) || '');
  /* La ricevuta vale solo se nomina la copia che sta nello Storage: quelle
     scritte prima della 4.44.55 arrivavano dal job di GitHub e non dimostrano
     che la copia esista. Senza un nome, la copia si scrive subito. */
  if (last && named && Date.now() - last < OFFSITE_MAX_AGE_MS) return { skipped: true };
  const cfg = offsiteBook.config(process.env);
  if (!cfg.useRemote) return { skipped: true };
  const snapshot = internalSnapshotCopy(state);
  const saved = await offsiteBook.put(cfg, fetch, { at: Date.now(), buffer: offsiteBook.pack(snapshot) });
  if (!saved.ok) return { ok: false, error: saved.error };
  await offsiteBook.prune(cfg, fetch, Date.now());
  const previous = { ...(state.ops || {}) };
  state.ops = { ...previous, lastBackupAt: Date.now(), lastBackupName: saved.name, lastBackupBytes: saved.bytes };
  if (!(await persist())) state.ops = previous;
  return { ok: true, name: saved.name, bytes: saved.bytes };
}

/* Legge una copia giornaliera dallo Storage: serve a chi ripristina e alla prova
   di ripristino, senza passare dalla tabella dello storico. */
async function sbOffsiteOpen(name) {
  const wanted = String(name || '').replace(/[^A-Za-z0-9._-]/g, '');
  if (!/^fuel-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(wanted)) throw new Error('nome della copia non valido');
  const cfg = offsiteBook.config(process.env);
  if (!cfg.useRemote) throw new Error('copia fuori dal database non disponibile');
  const r = await sbFetch(cfg.url + '/storage/v1/object/' + encodeURIComponent(cfg.bucket) + '/' + wanted, { headers: { Authorization: 'Bearer ' + cfg.key, apikey: cfg.key } });
  if (!r.ok) throw new Error('lettura copia HTTP ' + r.status);
  const buffer = Buffer.from(await r.arrayBuffer());
  return offsiteBook.unpack(buffer);
}

/* Restituisce true se il salvataggio è andato a buon fine. */
function persist() {
  if (state) sweepLegacyIntegrationSecrets(state);
  if (USE_SUPABASE) return remoteOffline ? Promise.resolve(false) : sbSave();
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempFile = STATE_FILE + '.tmp';
    try {
      fs.writeFileSync(tempFile, JSON.stringify(fieldcrypto.sealState(state, process.env).state), { mode: 0o600 });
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
function makePass(pass) {
  return access.makePassword(pass);
}

function verifyPass(pass, stored) {
  return access.verifyPassword(pass, stored);
}

/* La password iniziale non è pubblica né condivisa fra installazioni: vale per
   l'account creato dall'ambiente e per il ripristino una tantum. */
const INITIAL_COACH_PASSWORD = COACH_PASSWORD || crypto.randomBytes(24).toString('base64url');
const PASSWORD_RESET_MARKER = 1;

/* Le password scelte nell'app prevalgono; l'ambiente aggiorna soltanto
   credenziali ancora gestite dall'ambiente o iniziali.

   `COACH_PASSWORD` crea l'account solo su un'installazione **non ancora
   configurata**: un collaudo nuovo resta raggiungibile. Su un'installazione che
   qualcuno ha già configurato (l'amministratore ha scelto la sua password), il
   server non inventa più account dello staff: lì gli accessi li crea
   l'amministratore, e l'ambiente non li risuscita.
   In più, un account eliminato dal pannello resta eliminato: il nome finisce in
   `removedStaffUsers` e l'ambiente non lo ricrea più (prima l'eliminazione
   veniva annullata al primo riavvio, e chi aveva eliminato il coach condiviso
   lo ritrovava). */
function coachSeededAllowed() {
  if (!state) return false;
  const apa = state.adminPass;
  if (apa && apa.setBy && apa.setBy !== 'env' && apa.setBy !== 'generated') return false;
  const gone = Array.isArray(state.removedStaffUsers) ? state.removedStaffUsers : [];
  return gone.indexOf(String(COACH_USER).toLowerCase()) < 0;
}

function ensureCoachPass() {
  if (!state) return false;
  if (state.coachPass) {
    /* Credenziale di un archivio non ancora convertito: la migrazione la porta
       nella riga dello staff al primo avvio, qui non si tocca. */
    if (!coachAccount()) return false;
    state.coachPass = null;
  }
  if (!PASSWORD_FROM_ENV) return false;
  if (!coachSeededAllowed()) return false;
  const row = coachAccount();
  if (!row) {
    const made = makePass(COACH_PASSWORD);
    if (!Array.isArray(state.staff)) state.staff = [];
    state.staff.push({
      id: 'st_coach_env',
      user: COACH_USER,
      name: 'Coach',
      role: 'coach',
      password: { salt: made.salt, hash: made.hash },
      passwordSetBy: 'env',
      disabled: false,
      createdAt: Date.now(),
      lastLoginAt: null,
      createdBy: 'ambiente'
    });
    console.log('[Fuel Coach] Account coach creato da COACH_PASSWORD per l’utente "' + COACH_USER + '".');
    return true;
  }
  if (row.disabled) return false;
  if (verifyPass(COACH_PASSWORD, row.password)) {
    if (row.passwordSetBy !== 'env') { row.passwordSetBy = 'env'; return true; }
    return false;
  }
  /* Una password scelta nell'app o assegnata dall'amministratore non si
     sovrascrive: l'ambiente allinea soltanto le credenziali che gestisce lui. */
  if (['user', 'admin'].includes(row.passwordSetBy)) return false;
  revokeAccountSessions('coach');
  revokeStaffSessions(row.id);
  revokePasskeysFor(['coach', 'staff:' + row.id]);
  const made = makePass(COACH_PASSWORD);
  row.password = { salt: made.salt, hash: made.hash };
  row.passwordSetBy = 'env';
  row.updatedAt = Date.now();
  console.log('[Fuel Coach] Password dell’account "' + row.user + '" allineata a COACH_PASSWORD.');
  return true;
}

/* Ripristino una tantum di tutte le credenziali, registrato nell'archivio:
   coach alla password iniziale, atleti a nuovi codici casuali (visibili al
   coach in Amministrazione) e amministratore rigenerato con la relativa
   finestra di configurazione. Le sessioni aperte vengono chiuse. */
function resetAllPasswordsOnce() {
  if (!state) return false;
  if (state.passwordsReset === PASSWORD_RESET_MARKER) return false;

  /* Il coach è un account: si reimposta la sua password dove vive. */
  const coachRow = coachAccount();
  if (coachRow) {
    if (!PASSWORD_FROM_ENV) {
      console.log('[Fuel Coach] Password coach reimpostata: ' + INITIAL_COACH_PASSWORD +
        ' — utente "' + COACH_USER + '". Leggila qui e cambiala subito.');
    }
    const madeCoach = makePass(INITIAL_COACH_PASSWORD);
    coachRow.password = { salt: madeCoach.salt, hash: madeCoach.hash };
    coachRow.passwordSetBy = PASSWORD_FROM_ENV ? 'env' : 'generated';
    coachRow.updatedAt = Date.now();
  }

  const auth = state.auth || {};
  Object.keys(auth).forEach(function (id) {
    if (auth[id]) { auth[id].password = makePass(randomCode()); delete auth[id].code; }
  });

  if (!ADMIN_PASSWORD_ENV) {
    const generated = access.generatePassword(16);
    const made = makePass(generated);
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'generated', createdAt: Date.now() };
    console.log('[Fuel Coach] Password amministratore reimpostata: ' + generated +
      ' — utente "' + ADMIN_USER + '". Leggila qui e cambiala subito.');
  }

  sessions.clear();
  if (state) state.sessions = [];
  if (state) state.passkeys = [];
  state.passwordsReset = PASSWORD_RESET_MARKER;
  return true;
}

/* Amministratore: una scelta nell’app prevale sull’ambiente; senza, si genera una
   password casuale al primo avvio e la si scrive una sola volta nel log.
   Non viene mai restituita da nessuna API. */
function ensureAdminPass() {
  if (!state) return false;
  if (state.adminPass && state.adminPass.salt && state.adminPass.hash &&
      ['user', 'admin'].includes(state.adminPass.setBy)) return false;
  if (ADMIN_PASSWORD_ENV) {
    if (!state.adminPass || !verifyPass(ADMIN_PASSWORD_ENV, state.adminPass)) {
      const made = makePass(ADMIN_PASSWORD_ENV);
      revokeAccountSessions('admin');
      revokePasskeysFor(['admin']);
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
  return false; // Le credenziali iniziali da ambiente sono modificabili dall’app.
}

/* Configurazione iniziale dell'amministratore senza leggere i log.
   Vale solo se la password è stata generata dal server, non è stata ancora
   sostituita e sono passate meno di 72 ore: richiede la password del coach. */
const ADMIN_CLAIM_WINDOW_MS = 72 * 3600 * 1000;

function adminClaimAvailable() {
  if (ADMIN_PASSWORD_ENV) return false;
  const ap = state && state.adminPass;
  if (!ap || ap.setBy !== 'generated') return false;
  /* Senza un accesso coach non c'è con cosa dimostrare l'identità: su
     un'installazione nuova (nessun coach pre-creato) la via è ADMIN_PASSWORD. */
  if (!hasCoachCredential()) return false;
  const createdAt = Number(ap.createdAt || 0);
  if (!createdAt) return false;
  return Date.now() - createdAt < ADMIN_CLAIM_WINDOW_MS;
}

/* Il coach è una persona, non una credenziale condivisa: dal 4.44.32 la sua
   password vive in una riga dello staff (utente `coach` per l'accesso storico,
   oppure il nome utente scelto dall'amministratore). Un archivio non ancora
   convertito ha `coachPass`: si legge ancora, e la migrazione lo porta nella
   riga al primo avvio. */
function coachAccount() {
  return staffBook.find(state && state.staff, COACH_USER);
}

/* Come è stata impostata l'ultima volta: serve a dire all'interfaccia se vale
   ancora l'ambiente, il primo avvio o una scelta fatta nell'app. */
function coachCredentialSetBy() {
  const row = coachAccount();
  if (row) return String(row.passwordSetBy || 'user');
  const cp = state && state.coachPass;
  return cp ? String(cp.setBy || '') : '';
}

function hasCoachCredential() {
  return !!(coachAccount() || (state && state.coachPass && state.coachPass.salt && state.coachPass.hash));
}

/* Vale solo la credenziale verificata contro l'hash salvato nell'archivio. */
function checkCoachPass(pass) {
  const row = coachAccount();
  if (row) return !row.disabled && staffBook.verify(row, pass);
  const cp = state && state.coachPass;
  if (!cp || !cp.salt || !cp.hash) return false;
  return verifyPass(pass, cp);
}

/* Scrive la password del coach dove vive oggi: la riga dello staff se c'è,
   altrimenti la crea (l'accesso dello storico si imposta una volta sola).
   Restituisce come annullare se il salvataggio non riesce. */
function setCoachPassword(password, setBy) {
  const made = makePass(password);
  let row = coachAccount();
  if (!row) {
    if (!Array.isArray(state.staff)) state.staff = [];
    row = {
      id: 'st_coach_' + crypto.randomBytes(4).toString('hex'),
      user: COACH_USER,
      name: 'Coach',
      role: 'coach',
      password: { salt: made.salt, hash: made.hash },
      passwordSetBy: String(setBy || 'user'),
      disabled: false,
      createdAt: Date.now(),
      lastLoginAt: null,
      createdBy: 'coach-password'
    };
    state.staff.push(row);
    const id = row.id;
    return { row: row, undo: function () { state.staff = state.staff.filter(function (item) { return item && item.id !== id; }); } };
  }
  const previous = { password: row.password, passwordSetBy: row.passwordSetBy, updatedAt: row.updatedAt };
  row.password = { salt: made.salt, hash: made.hash };
  row.passwordSetBy = String(setBy || 'user');
  row.updatedAt = Date.now();
  return { row: row, undo: function () { row.password = previous.password; row.passwordSetBy = previous.passwordSetBy; row.updatedAt = previous.updatedAt; } };
}

/* ---------------- thread dei messaggi ---------------- */
/* Il thread di un atleta è di coach, nutrizionisti e atleta: l'amministratore
   lo legge e non vi partecipa (i messaggi non sono per lui). Ogni messaggio dice
   chi lo ha scritto, così una conversazione a tre non si confonde. */
const THREAD_ROLES = ['coach', 'nutrizionista', 'nutricoach'];

function staffAuthorOf(sess) {
  const row = sess && sess.staffId ? staffBook.byId(state.staff, sess.staffId) : null;
  if (row) return { id: row.id, name: String(row.name || row.user || 'Staff'), role: String(row.role || '') };
  if (sess && sess.role === 'coach') return { id: 'coach', name: 'Coach', role: 'coach' };
  return { id: '', name: '', role: String(sess && sess.role || '') };
}

/* Le persone a cui l'atleta può scrivere: coach e nutrizionisti attivi. Quando
   nessun account ha il ruolo coach si ripiega sull'accesso storico `coach`, ma
   solo se quella credenziale esiste davvero: un'installazione senza coach non
   deve mostrare all'atleta un destinatario che non c'è (era il caso dopo averlo
   eliminato dal pannello Staff). */
function threadCounterparts() {
  const rows = staffBook.list(state && state.staff)
    .filter(function (row) { return row && !row.disabled && THREAD_ROLES.indexOf(row.role) >= 0; })
    .map(function (row) { return { id: row.id, name: String(row.name || row.user || 'Staff'), role: row.role }; });
  const legacy = !!(state && state.coachPass && state.coachPass.salt && state.coachPass.hash);
  if (legacy && !rows.some(function (row) { return row.role === 'coach'; })) rows.unshift({ id: '', name: 'Coach', role: 'coach' });
  return rows;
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

/* L'archivio viene riletto dal browser ogni due minuti: senza una risposta
   condizionale, ogni scheda scarica e rielabora l'intero documento anche quando
   non è cambiato. L'hash è del corpo già sanitizzato, quindi due ruoli diversi
   hanno etag diversi e non possono scambiarsi dati privati. */
function sendStateJson(req, res, obj) {
  const body = JSON.stringify(obj);
  const etag = '"' + require('node:crypto').createHash('sha256').update(body).digest('hex') + '"';
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, { 'ETag': etag, 'Cache-Control': 'no-store' });
    return res.end();
  }
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'ETag': etag,
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

/* Il caricamento delle attività (FIT/TCX/CSV) è limitato a 10 MB. */
const UPLOAD_LIMIT_BYTES = 10 * 1024 * 1024;
const BODY_LIMIT_BYTES = 4 * 1024 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    let settled = false;
    /* Foto e video di un'attività viaggiano in base64 dentro il corpo JSON:
       per quella rotta il limite sale a 10 MB, il resto resta a 4 MB. */
    const isMediaUpload = !!(req.url && req.url.indexOf('/api/activities/media') === 0);
    const limit = isMediaUpload ? 10 * 1024 * 1024 : BODY_LIMIT_BYTES;
    req.on('data', (c) => {
      if (settled) return;
      size += c.length;
      if (size > limit) {
        settled = true;
        const error = new Error('richiesta troppo grande: il limite è ' + Math.round(limit / (1024 * 1024)) + ' MB');
        error.code = 'BODY_TOO_LARGE';
        error.status = 413;
        reject(error);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      req.fcRawBody = Buffer.concat(chunks);
      resolve(req.fcRawBody.toString('utf8'));
    });
    req.on('error', (e) => {
      if (settled) return;
      settled = true;
      reject(e);
    });
  });
}

/* Il corpo si legge una volta sola: una rotta modulare lo legge per decidere
   (la separazione dei compiti, per esempio) e poi lo rilegge per scrivere.
   Rileggerlo da un flusso già consumato non risponde mai: si conserva il
   primo risultato sulla richiesta. */
async function bodyJson(req) {
  if (req.fcBody !== undefined) return req.fcBody;
  const raw = req.fcRawBody !== undefined ? req.fcRawBody.toString('utf8') : await readBody(req);
  let parsed = {};
  if (raw) {
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (parsed === null && String(req.headers && req.headers['content-type'] || '').toLowerCase().indexOf('application/x-www-form-urlencoded') >= 0) {
      parsed = {};
      new URLSearchParams(raw).forEach(function (value, key) {
        if (Object.prototype.hasOwnProperty.call(parsed, key)) {
          if (Array.isArray(parsed[key])) parsed[key].push(value);
          else parsed[key] = [parsed[key], value];
        } else {
          parsed[key] = value;
        }
      });
    }
  }
  req.fcBody = parsed;
  return parsed;
}

function validWhatsAppSignature(raw, header, secret) {
  const match = /^sha256=([a-f0-9]{64})$/i.exec(String(header || ''));
  if (!Buffer.isBuffer(raw) || !secret || !match) return false;
  const received = Buffer.from(match[1], 'hex');
  const expected = crypto.createHmac('sha256', secret).update(raw).digest();
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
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
  const session = sessions.get(sessionHash(sid));
  if (!session) return null;
  /* la scadenza si controlla a ogni richiesta, non solo al login */
  if (!session.ts || Date.now() - session.ts > sessionTtlMs()) {
    sessions.delete(sessionHash(sid));
    return null;
  }
  /* SEC-01: la sessione non sopravvive a demozione/disattivazione/rimozione:
     ruolo e esistenza si riverificano a ogni richiesta. */
  if (session.staffId) {
    const row = staffBook.byId(state && state.staff, session.staffId);
    if (!row || row.disabled || row.role !== session.role) { sessions.delete(sessionHash(sid)); syncSessionsToState(); return null; }
  } else if (session.role === 'coach') {
    const row = coachAccount();
    if (row && (row.disabled || row.role !== 'coach')) { sessions.delete(sessionHash(sid)); syncSessionsToState(); return null; }
  }
  session.seen = Date.now();
  return session;
}

function sessionInfo(s) {
  /* I permessi **effettivi**: con la separazione dei compiti accesa il coach non
     scrive la nutrizione e i dati di salute, e il client lo sa dallo stesso
     elenco che il server usa per decidere (una sola fonte di verità). */
  const permissions = s ? access.effectivePermissions(s.role, settings().separationOfDuties) : [];
  if (!s) return { role: null, permissions: permissions };
  const staffRow = s.staffId ? staffBook.byId(state.staff, s.staffId) : null;
  /* Ogni ruolo dello staff ha il suo nome e i suoi permessi. Il nutrizionista è
     un ruolo a sé: senza questo ramo la sua sessione cadeva nel ramo atleta. */
  if (s.role === 'admin') return { role: 'admin', name: staffRow ? staffRow.name : 'Amministratore', staffId: s.staffId || null, user: s.userName || '', permissions: permissions, termsAccepted: termsAcceptedFor('admin', '') };
  if (s.role === 'coach') return { role: 'coach', name: staffRow ? staffRow.name : 'Coach', staffId: s.staffId || null, user: s.userName || '', permissions: permissions, termsAccepted: termsAcceptedFor('coach', '') };
  if (s.role === 'nutrizionista') return { role: 'nutrizionista', name: staffRow ? staffRow.name : 'Nutrizionista', staffId: s.staffId || null, user: s.userName || '', permissions: permissions, termsAccepted: termsAcceptedFor('nutrizionista', '') };
  if (s.role === 'nutricoach') return { role: 'nutricoach', name: staffRow ? staffRow.name : 'Nutricoach', staffId: s.staffId || null, user: s.userName || '', permissions: permissions, termsAccepted: termsAcceptedFor('nutricoach', '') };
  const a = state.athletes.find((x) => x.id === s.athleteId);
  return {
    role: 'atleta',
    athleteId: s.athleteId,
    name: a ? a.name : '',
    permissions: permissions,
    /* Le condizioni si accettano al primo accesso: senza questo il client non
       sa se deve mostrare la schermata di consenso. */
    termsAccepted: termsAcceptedFor('atleta', s.athleteId),
    /* Il consenso ai dati sanitari è separato: il client lo mostra e il server
       rifiuta di registrarli senza. */
    healthConsent: healthConsentOf(a).granted
  };
}

/* ---------------- condizioni d'uso e privacy ---------------- */
/* Ogni utente le accetta una volta, e a ogni nuova versione: l'accettazione
   (versione, data, indirizzo) resta nell'archivio, così si può dimostrare chi
   ha accettato cosa e quando. Alzare TERMS_VERSION fa ricomparire la schermata
   a tutti. */
const TERMS_VERSION = '2026-11';

function termsAcceptedFor(role, athleteId) {
  if (!role || !state || !state.terms || typeof state.terms !== 'object') return false;
  const box = role === 'atleta'
    ? (state.terms.athletes || {})[String(athleteId || '')]
    : state.terms[role];
  return !!(box && box.version === TERMS_VERSION);
}

function recordTermsAcceptance(role, athleteId, req) {
  state.terms = state.terms && typeof state.terms === 'object' ? state.terms : {};
  const item = { version: TERMS_VERSION, at: Date.now(), ip: clientIp(req) };
  if (role === 'atleta') {
    state.terms.athletes = state.terms.athletes && typeof state.terms.athletes === 'object' ? state.terms.athletes : {};
    state.terms.athletes[String(athleteId || '')] = item;
  } else {
    state.terms[role] = item;
  }
  return item;
}

/* ---------------- consenso ai dati sanitari (art. 9) ---------------- */
/* Le condizioni generali non bastano: i dati di salute richiedono un consenso
   esplicito e separato, revocabile. Lo storico vive in `privacy.js`
   (`state.consents` e `athlete.consents`): qui si legge l'ultima riga e si
   aggiunge — una sola fonte di verità, non due. Senza consenso il server
   rifiuta di registrare peso, sonno, BIA, esami, visite, infortuni e referti,
   così un "consenso generico" non diventa un consenso sui dati sanitari. */
const HEALTH_CONSENT_VERSION = privacyBook.HEALTH_CONSENT_VERSION;

function healthConsentOf(athlete) {
  /* `active` è l'ultima riga: se è una revoca, la data della revoca è quella. */
  const active = privacyBook.activeConsent(state, athlete);
  const granted = active.granted === true && active.version === HEALTH_CONSENT_VERSION;
  return {
    granted: granted,
    at: granted ? Number(active.at) || 0 : 0,
    version: String(active.version || ''),
    revokedAt: granted ? 0 : Number(active.at) || 0,
    rows: Number(active.rows) || 0
  };
}

function recordHealthConsent(athlete, granted, req) {
  if (!athlete) return null;
  privacyBook.recordConsent(state, {
    athlete: athlete,
    granted: !!granted,
    ip: clientIp(req),
    version: HEALTH_CONSENT_VERSION,
    at: Date.now()
  });
  return healthConsentOf(athlete);
}

/* ---------------- sfide di gruppo ---------------- */
/* La classifica si calcola al momento dai dati già nell'archivio: porta solo
   nome e punteggio, mai valori di salute. Per il check-in serve il consenso
   ai dati di salute nella versione corrente. */
function challengeConsentFor(athleteId) {
  const athlete = (state.athletes || []).find(function (a) { return a && a.id === athleteId; });
  return athlete ? healthConsentOf(athlete).granted : false;
}

function pruneChallenges() {
  if (!state || !Array.isArray(state.challenges)) return 0;
  const groups = Array.isArray(state.groups) ? state.groups : [];
  const alive = state.challenges.filter(function (challenge) {
    return challenge && groups.some(function (group) { return group && group.id === challenge.groupId; });
  });
  const removed = state.challenges.length - alive.length;
  if (removed) state.challenges = alive;
  return removed;
}

function challengesView(sess) {
  const raw = Array.isArray(state.challenges) ? state.challenges : [];
  const groups = Array.isArray(state.groups) ? state.groups : [];
  const athletes = Array.isArray(state.athletes) ? state.athletes : [];
  const isAthlete = !!(sess && sess.role === 'atleta');
  const athleteId = isAthlete ? String(sess.athleteId || '') : '';
  return raw.filter(function (challenge) {
    if (!challenge || typeof challenge !== 'object') return false;
    if (!groups.some(function (group) { return group && group.id === challenge.groupId; })) return false;
    if (isAthlete) return challengesBook.visibleToAthlete(challenge, groups, athleteId);
    return true;
  }).map(function (challenge) {
    return challengesBook.enrich(challenge, {
      groups: groups,
      athletes: athletes,
      today: today(),
      consentFor: challengeConsentFor
    });
  });
}

/* ---------------- condivisione dei progressi in sola lettura ---------------- */
/* L'atleta crea un link (o codice) a scadenza con le categorie scelte; in
   archivio resta solo l'impronta del token. La lettura pubblica riceve solo
   quelle categorie, senza modo di modificare nulla; la revoca vale subito. */
function ensureProgressShares() {
  if (!Array.isArray(state.progressShares)) state.progressShares = [];
}

function progressSharesFor(athleteId) {
  const now = Date.now();
  return (Array.isArray(state.progressShares) ? state.progressShares : [])
    .filter(function (row) { return row && row.athleteId === athleteId; })
    .map(function (row) { return progressShareBook.publicView(row, { now: now }); })
    .sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
}

function pruneProgressShares() {
  if (!state || !Array.isArray(state.progressShares)) return 0;
  const before = state.progressShares.length;
  state.progressShares = progressShareBook.prune(state.progressShares, Date.now());
  return before - state.progressShares.length;
}

/* Foglio della settimana, in HTML stampabile: sette giorni con lo schema
   assegnato e gli impegni del calendario. Nessun dato di salute (peso, sonno,
   esami): è un foglio da portare in palestra, non una cartella clinica. */
function foglioSettimana(athlete) {
  const start = calendarBook.startOfWeek(today());
  const events = (state.calendar && Array.isArray(state.calendar.events)) ? state.calendar.events : [];
  let occurrences = [];
  try {
    occurrences = calendarBook.occurrencesIn(events, start, calendarBook.addDays(start, 6), { athleteId: athlete.id });
  } catch (e) { occurrences = []; }
  const schemes = {};
  (state.schemes || []).forEach(function (s) { if (s && s.id) schemes[s.id] = s; });
  const rows = [];
  for (let i = 0; i < 7; i += 1) {
    const date = calendarBook.addDays(start, i);
    const schemeId = Array.isArray(athlete.week) ? athlete.week[i] : '';
    const scheme = schemeId && schemes[schemeId] ? schemes[schemeId] : null;
    const load = scheme ? (LOAD_LABELS[scheme.load] || scheme.load || '') : '';
    const kcal = scheme ? Math.round(Number(scheme.kcal || scheme.base || 0) * (1 + (Number(scheme.adj) || 0) / 100)) : 0;
    const dayEvents = occurrences.filter(function (o) { return o.occurrenceDate === date; });
    rows.push({ date: date, scheme: scheme, load: load, kcal: kcal, events: dayEvents });
  }
  const esc = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  const week = calendarBook.isoWeek(start);
  return '<!doctype html><html lang="it"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Settimana ' + esc(week) + ' — ' + esc(athlete.name) + '</title>' +
    '<style>' +
    'body{font:14px/1.5 -apple-system,system-ui,sans-serif;margin:24px;color:#20211f;background:#fff}' +
    'h1{font-size:20px;margin:0 0 4px}p.sub{margin:0 0 18px;color:#666}' +
    'table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:8px 6px;border-bottom:1px solid #ddd}' +
    'th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#666}' +
    'td.date{white-space:nowrap;font-weight:600}b.kcal{font-variant-numeric:tabular-nums}' +
    '.ev{display:block;font-size:12px;color:#444}.note{font-size:11px;color:#666;margin-top:18px}' +
    '@media print{body{margin:0}h1{font-size:18px}}' +
    '</style></head><body>' +
    '<h1>Settimana ' + esc(week) + ' · ' + esc(athlete.name) + '</h1>' +
    '<p class="sub">' + esc(start) + ' → ' + esc(calendarBook.addDays(start, 6)) +
    (athlete.base ? ' · fabbisogno base ' + esc(athlete.base) + ' kcal' : '') + '</p>' +
    '<table><thead><tr><th>Giorno</th><th>Piano</th><th>Carico</th><th>kcal</th><th>Impegni</th></tr></thead><tbody>' +
    rows.map(function (row, i) {
      return '<tr><td class="date">' + esc(CALENDAR_DAY_NAMES[i]) + ' ' + esc(row.date.slice(8, 10)) + '/' + esc(row.date.slice(5, 7)) + '</td>' +
        '<td>' + esc(row.scheme ? row.scheme.name : '—') + '</td>' +
        '<td>' + esc(row.load || '—') + '</td>' +
        '<td><b class="kcal">' + (row.kcal || '—') + '</b></td>' +
        '<td>' + (row.events.length
          ? row.events.map(function (o) { return '<span class="ev">' + esc(o.time || '') + ' ' + esc(o.title) + '</span>'; }).join('')
          : '—') + '</td></tr>';
    }).join('') +
    '</tbody></table>' +
    '<p class="note">Foglio generato da Fuel Coach il ' + esc(today()) + '. Non contiene dati di salute: peso, sonno ed esami restano nell’app.</p>' +
    '</body></html>';
}

const CALENDAR_DAY_NAMES = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

/* Obbligo di secondo fattore per lo staff: se l'installazione lo richiede e la
   persona non lo ha attivato, ogni rotta è chiusa tranne quelle che servono ad
   attivarlo (e la sessione, il logout e le informazioni di accesso). Così nessuno
   resta fuori: la via d'uscita è la configurazione, non un blocco. */
function mfaEnforcedBlocked(sess, pathname) {
  if (!sess || !access.isStaff(sess.role)) return false;
  if (!settings().mfaRequiredForStaff) return false;
  const key = sess.staffId ? 'staff:' + sess.staffId : String(sess.role || '');
  /* `state.mfa[key]` esiste solo quando la verifica è attiva: è la stessa
     condizione che `/api/security/mfa` riporta come `enabled`. */
  const row = state && state.mfa && state.mfa[key];
  if (row) return false;
  const allowed = ['/api/session', '/api/logout', '/api/login-info', '/api/terms', '/api/terms/accept'];
  if (allowed.indexOf(pathname) >= 0) return false;
  if (pathname.indexOf('/api/security/mfa') === 0) return false;
  return true;
}

/* SEC-03: gate manutenzione/MFA **prima** di ogni scrittura protetta, non a
   metà dispatcher: prima diverse scritture con sessione (password, passkey,
   allenamento, nutrizione, consenso, token ICS) stavano sopra il controllo e
   lo saltavano. Eccezioni documentate, e solo queste:
   - autenticazione e uscita (login, logout, login passkey), condizioni
     d'uso e configurazione MFA: sono la via per entrare e mettersi in regola;
   - webhook/ingest/cron/ops/recuperi con segreto proprio: li autentica il
     loro segreto, non la sessione, e devono poter lavorare in manutenzione.
   L'accettazione invito e i callback OAuth non hanno (sempre) una sessione:
   li controlla esplicitamente chi li gestisce con la stessa funzione. */
const GATE_EXEMPT_EXACT = [
  '/api/login', '/api/logout', '/api/terms/accept', '/api/admin-claim',
  '/api/ingest', '/api/admin-reset', '/api/cron/tick',
  '/api/mcp',
  '/api/strava/webhook', '/api/channels/telegram/webhook',
  '/api/channels/whatsapp/webhook'
];
const GATE_EXEMPT_PREFIXES = [
  '/api/security/mfa', '/api/passkeys/login', '/api/ops/', '/api/invite/', '/api/progress-share/'
];

function protectedWriteBlock(sess, pathname) {
  if (settings().maintenance && (!sess || sess.role !== 'admin')) {
    return { code: 503, error: 'manutenzione in corso: il gestionale è temporaneamente chiuso. Riprova più tardi.' };
  }
  if (sess && mfaEnforcedBlocked(sess, pathname)) {
    return {
      code: 403,
      error: 'questa installazione richiede la verifica a due fattori: attivala da Sicurezza accesso',
      codeName: 'mfa-setup-required'
    };
  }
  return null;
}

function gateExempt(pathname) {
  if (GATE_EXEMPT_EXACT.indexOf(pathname) >= 0) return true;
  return GATE_EXEMPT_PREFIXES.some(function (prefix) { return pathname.indexOf(prefix) === 0; });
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
  if (removed) syncSessionsToState();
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
   Il server li usa internamente, il browser non deve mai vederli.
   La copia è fatta solo dove serve: gli atleti e i loro pezzi toccati si copiano
   uno per uno, il resto (alimenti, schemi, diario) viaggia per riferimento e
   viene letto una volta sola da JSON.stringify. Prima ogni lettura clonava e
   riparsava l'intero archivio, e con 200 atleti la memoria dell'istanza
   cresceva a ogni giro di /api/state. */
function sanitizeStateForClient(stateObj) {
  if (!stateObj) return stateObj;
  const out = Object.assign({}, stateObj);
  /* Le sessioni restano sul server: il browser non deve nemmeno sapere quali
     impronte di token sono attive. */
  ['sessions', 'mfa', 'passkeys', 'ops', 'attachmentDeletes', 'assistantAccesses', 'assistantRequests',
    'mcpClients', 'mcpAuthRequests', 'mcpAuthCodes', 'idempotency', 'deliveryLog',
    'aiProfiles', 'invites', 'providers', 'pushKeys', 'pushSubscriptions', 'adminProfile'].forEach(function (key) {
    delete out[key];
  });
  /* Le accettazioni di condizioni e privacy restano sul server: si dimostrano
     dal registro, non servono al browser. */
  delete out.terms;
  if (Array.isArray(out.athletes)) {
    out.athletes = out.athletes.map(function (a) {
      if (!a || typeof a !== 'object') return a;
      const clean = Object.assign({}, a);
      delete clean.diaryOps;
      /* Il consenso ai dati di salute viaggia come riepilogo (concesso, data,
         versione): lo storico con gli indirizzi IP resta nell'archivio. */
      if (Array.isArray(clean.consents)) {
        clean.consents = clean.consents.map(function (row) {
          if (!row || typeof row !== 'object') return row;
          const copy = Object.assign({}, row);
          delete copy.ip;
          return copy;
        });
      }
      const active = privacyBook.activeConsent(null, clean);
      clean.healthConsent = {
        granted: active.granted === true && active.version === HEALTH_CONSENT_VERSION,
        at: Number(active.at) || 0,
        version: String(active.version || ''),
        revokedAt: active.granted === true ? 0 : (Number(active.at) || 0)
      };
      /* Il codice di collegamento Telegram e l'impronta del token per i servizi
         esterni non servono al browser: si vedono solo quando si generano. */
      if (clean.contact && typeof clean.contact === 'object') {
        clean.contact = Object.assign({}, clean.contact);
        delete clean.contact.linkCode;
        delete clean.contact.linkCodeExpiresAt;
      }
      if (clean.integrations && typeof clean.integrations === 'object') {
        const integrations = {};
        Object.keys(clean.integrations).forEach(function (provider) {
          const slot = clean.integrations[provider];
          if (!slot || typeof slot !== 'object') { integrations[provider] = slot; return; }
          const copy = Object.assign({}, slot);
          Object.keys(copy).forEach(function (field) {
            if (/^sealed/i.test(field) || /token|secret|hash|key|password/i.test(field)) delete copy[field];
          });
          integrations[provider] = copy;
        });
        clean.integrations = integrations;
      }
      /* Le credenziali dei servizi nutrizionali restano sul server: al browser
         arriva solo la maschera della chiave. */
      if (clean.nutrition && typeof clean.nutrition === 'object') {
        const nutrition = {};
        Object.keys(clean.nutrition).forEach(function (provider) {
          const slot = clean.nutrition[provider];
          if (!slot || typeof slot !== 'object') { nutrition[provider] = slot; return; }
          const copy = Object.assign({}, slot);
          delete copy.sealed;
          nutrition[provider] = copy;
        });
        clean.nutrition = nutrition;
      }
      /* Il segreto OAuth 1.0a dei token di richiesta non serve al browser. */
      delete clean.oauth1;
      return clean;
    });
  }
  if (out.coachProfile && out.coachProfile.contact) {
    out.coachProfile = Object.assign({}, out.coachProfile);
    out.coachProfile.contact = Object.assign({}, out.coachProfile.contact);
    delete out.coachProfile.contact.linkCode;
    delete out.coachProfile.contact.linkCodeExpiresAt;
  }
  if (out.auth) out.auth = security.publicAuth(out.auth);
  return out;
}
/* SEC-10/11: copia admin minimizzata. Sessioni, inviti, MFA, passkey,
   provider/AI e segreti integrazioni non escono mai; le credenziali di
   accesso escono solo nella variante esplicita con riautenticazione. */
function stripExportSecrets(value, includeCredentials) {
  if (Array.isArray(value)) return value.map(function (row) { return stripExportSecrets(row, includeCredentials); });
  if (!value || typeof value !== 'object') return value;
  const out = {};
  Object.keys(value).forEach(function (key) {
    if (/^sealed/i.test(key) || /token|secret|linkCode|oauthVerifier|webhookUrl/i.test(key)) return;
    if (!includeCredentials && /hash/i.test(key)) return;
    if (!includeCredentials && /^(password|coachPass|adminPass)$/i.test(key)) return;
    if (/^(apiKey|appKey|keySealed)$/i.test(key)) return;
    out[key] = stripExportSecrets(value[key], includeCredentials);
  });
  return out;
}
function minimizedAdminCopy(includeCredentials, sourceState) {
  const raw = JSON.parse(JSON.stringify(sourceState || state));
  ['sessions', 'invites', 'mfa', 'passkeys', 'providers', 'aiProfiles', 'ops', 'attachmentDeletes',
    'adminProfile', 'emailSettings', 'adminReset', 'emailSendLog', 'mcpClients', 'mcpAuthRequests', 'mcpAuthCodes'].forEach(function (key) {
    delete raw[key];
  });
  if (!includeCredentials) {
    delete raw.auth;
    delete raw.coachPass;
    delete raw.adminPass;
    if (Array.isArray(raw.staff)) raw.staff = raw.staff.map(function (row) {
      const clean = Object.assign({}, row);
      delete clean.password;
      return clean;
    });
  }
  if (Array.isArray(raw.athletes)) raw.athletes.forEach(function (athlete) {
    if (!athlete || typeof athlete !== 'object') return;
    delete athlete.oauth1;
  });
  const copy = stripExportSecrets(raw, includeCredentials);
  copy.audit = Array.isArray(copy.audit) ? copy.audit.slice(-500) : [];
  copy.exportedAt = Date.now();
  copy.exportedBy = 'admin';
  copy.appVersion = APP_VERSION;
  copy.credentialsIncluded = !!includeCredentials;
  delete copy.exportIntegrity;
  const digest = crypto.createHash('sha256').update(JSON.stringify(copy)).digest('hex');
  copy.exportIntegrity = { algorithm: 'sha256', digest: digest };
  return copy;
}
/* Copia interna per storico/offsite/ops: stessi bucket di sicurezza rimossi
   dell'export minimizzato, ma credenziali di accesso conservate per il
   ripristino operativo. Mai sessioni/inviti/MFA/passkey/provider/AI/email. */
function internalSnapshotCopy(sourceState) {
  const copy = minimizedAdminCopy(true, sourceState || state);
  delete copy.exportedAt;
  delete copy.exportedBy;
  delete copy.credentialsIncluded;
  delete copy.exportIntegrity;
  return fieldcrypto.sealState(copy, process.env).state;
}
function canOperateAthleteConnection(sess, athlete) {
  if (!sess || !athlete) return false;
  if (sess.role === 'atleta') return athlete.id === sess.athleteId;
  if (sess.role === 'admin') return true;
  if (sess.role !== 'coach' && sess.role !== 'nutricoach') return false;
  const owner = String(athlete.coachId || '');
  const me = String(sess.staffId || '');
  return !owner || (!!me && owner === me);
}
function sweepLegacyIntegrationSecrets(targetState) {
  let changed = false;
  (targetState && targetState.athletes || []).forEach(function (athlete) {
    const integrations = athlete && athlete.integrations;
    if (!integrations || typeof integrations !== 'object') return;
    Object.keys(integrations).forEach(function (provider) {
      const slot = integrations[provider];
      if (!slot || typeof slot !== 'object') return;
      ['apiKey', 'accessToken', 'refreshToken'].forEach(function (field) {
        const legacy = String(slot[field] || '');
        if (!legacy) return;
        const sealedField = field === 'apiKey' ? 'sealedApiKey' : (field === 'accessToken' ? 'sealedAccess' : 'sealedRefresh');
        if (!slot[sealedField] && secretsBook.available()) {
          slot[sealedField] = secretsBook.seal(legacy, process.env);
          if (field === 'apiKey') slot.keyHint = secretsBook.mask(legacy);
        }
        delete slot[field];
        changed = true;
      });
    });
  });
  return changed;
}
function adminReauthenticated(req, sess) {
  const presented = String(req.headers['x-reauth-password'] || '');
  if (!presented || !sess || sess.role !== 'admin') return false;
  if (sess.staffId) {
    const row = staffBook.byId(state.staff, sess.staffId);
    return !!row && !row.disabled && row.role === 'admin' && access.verifyPassword(presented, row.password);
  }
  return checkAdminPass(presented);
}
function intervalsApiKey(slot) {
  if (!slot || typeof slot !== 'object') return '';
  if (slot.apiKey) sweepLegacyIntegrationSecrets({ athletes: [{ integrations: { intervals: slot } }] });
  return secretsBook.open(slot.sealedApiKey || '', process.env) || '';
}
function athleteState(athleteId) {
  const a = state.athletes.find((x) => x.id === athleteId);
  if (!a) return null;
  const myNotifs = (state.notifications || []).filter(function (n) { return n.to === athleteId; }).slice(-30);
  /* Le ricette visibili all'atleta: il catalogo, quelle assegnate dal coach e le
     sue personali. */
  const shared = (state.recipes || []).filter(function (r) { return r && r.visibility !== 'private'; });
  /* L'atleta vede solo i propri eventi: quelli senza destinatari sono per tutti. */
  const myEvents = (state.calendar && Array.isArray(state.calendar.events) ? state.calendar.events : [])
    .filter(function (event) {
      if (!event) return false;
      if (!Array.isArray(event.athleteIds) || !event.athleteIds.length) return true;
      return event.athleteIds.indexOf(a.id) >= 0;
    });
  return {
    v: state.v,
    foods: state.foods,
    schemes: state.schemes,
    athletes: [a],
    notifications: myNotifs,
    nutritionReviews: (state.nutritionReviews || []).filter(row => row.athleteId === a.id && row.approvedAt)
      .map(row => ({ athleteId: row.athleteId, date: row.date, schemeId: row.schemeId, note: row.note, updatedAt: row.approvedAt, status: 'approved' })),
    recipes: shared,
    challenges: challengesView({ role: 'atleta', athleteId: a.id }),
    progressShares: progressSharesFor(a.id),
    calendar: { events: myEvents },
    /* Le giornate speciali del calendario: in sola lettura, le proprie e
       quelle segnate per tutti; il resto (prima/dopo per annullare) resta
       allo staff. */
    specialDays: (state.specialDays || []).filter(function (row) {
      if (!row || row.undone || !calendarBook.isDate(row.from)) return false;
      var ids = Array.isArray(row.athleteIds) ? row.athleteIds : [];
      return !ids.length || ids.indexOf(a.id) >= 0;
    }).map(function (row) {
      return {
        id: row.id,
        type: row.type,
        label: row.label || calendarBook.specialTypeLabel(row.type),
        from: row.from,
        to: row.to || row.from,
        note: row.note || ''
      };
    }),
    /* Le bozze da condivisione dell'atleta: le sue, da verificare o confermate. */
    shareDrafts: shareBook.visibleDrafts(state.shareDrafts || [], { role: 'atleta', athleteId: a.id, staffId: '' }),
    settings: { theme: access.normalizeTheme(settings().theme) },
    coachName: 'Coach'
  };
}

/* ---------------- contatti e canali di messaggistica ---------------- */
/* Il contatto del coach sta in state.coachProfile, quello di ogni atleta nel
   suo record: la stessa forma per entrambi, così un solo invio serve i due lati. */
function coachProfile() {
  if (!state.coachProfile || typeof state.coachProfile !== 'object') state.coachProfile = {};
  if (!state.coachProfile.contact) state.coachProfile.contact = channels.normalizeContact({}, channels.DEFAULT_CONTACT);
  return state.coachProfile;
}

/* SEC-07: l'amministratore ha un contatto suo, separato da quello del coach:
   configurare i propri canali non deve modificare quelli del coach. */
function adminProfile() {
  if (!state.adminProfile || typeof state.adminProfile !== 'object') state.adminProfile = {};
  if (!state.adminProfile.contact) state.adminProfile.contact = channels.normalizeContact({}, channels.DEFAULT_CONTACT);
  return state.adminProfile;
}

function contactOwner(role, athleteId) {
  if (role === 'atleta') {
    const athlete = state.athletes.find(function (x) { return x.id === athleteId; });
    if (!athlete) return null;
    if (!athlete.contact || typeof athlete.contact !== 'object') athlete.contact = channels.normalizeContact({}, channels.DEFAULT_CONTACT);
    return { role: 'atleta', id: athlete.id, contact: athlete.contact, athlete: athlete };
  }
  if (role === 'admin') {
    const profile = adminProfile();
    return { role: 'admin', id: 'admin', contact: profile.contact };
  }
  if (role === 'coach') {
    const profile = coachProfile();
    return { role: 'coach', id: 'coach', contact: profile.contact };
  }
  return null;
}

/* Il destinatario dei messaggi scritti dal coach o dagli atleti. */
function coachContact() {
  return coachProfile().contact;
}

function findContactByLinkCode(code) {
  const wanted = String(code || '').toUpperCase();
  if (!wanted) return null;
  const now = Date.now();
  const roster = [{ role: 'coach', id: 'coach', contact: coachProfile().contact, athlete: null },
    { role: 'admin', id: 'admin', contact: adminProfile().contact, athlete: null }];
  state.athletes.forEach(function (a) {
    if (a.contact) roster.push({ role: 'atleta', id: a.id, contact: a.contact, athlete: a });
  });
  for (let i = 0; i < roster.length; i += 1) {
    const entry = roster[i];
    if (entry.contact && entry.contact.linkCode === wanted && Number(entry.contact.linkCodeExpiresAt || 0) > now) return entry;
  }
  return null;
}

function findAthleteByTelegramChat(chatId) {
  const wanted = String(chatId || '');
  return state.athletes.find(function (a) {
    return a.contact && String(a.contact.telegramChatId || '') === wanted;
  }) || null;
}

/* Un aggiornamento Telegram si applica una volta sola: il servizio ritenta lo
   stesso `update_id` se la risposta tarda, e senza memoria il messaggio
   entrerebbe due volte nel thread. Si tengono gli ultimi 500. */
function telegramUpdateSeen(updateId) {
  const id = Number(updateId) || 0;
  if (!id) return false;
  return (Array.isArray(state.telegramSeen) ? state.telegramSeen : []).indexOf(id) >= 0;
}

function rememberTelegramUpdate(updateId) {
  const id = Number(updateId) || 0;
  if (!id) return;
  const seen = Array.isArray(state.telegramSeen) ? state.telegramSeen.slice() : [];
  if (seen.indexOf(id) < 0) seen.push(id);
  state.telegramSeen = seen.slice(-500);
}

function forgetTelegramUpdate(updateId) {
  const id = Number(updateId) || 0;
  if (!id) return;
  state.telegramSeen = (Array.isArray(state.telegramSeen) ? state.telegramSeen : []).filter(function (item) { return item !== id; });
}

/* In un gruppo il codice lo vedono tutti i membri e la chat non è di una sola
   persona: il collegamento si fa solo in chat privata. Si risponde dove è
   arrivato il messaggio, senza collegare niente. */
async function refuseGroupStart(chatId) {
  try {
    await channels.deliver({ telegramChatId: chatId, pref: { telegram: true } },
      'Per collegare l’account scrivi al bot in chat privata, non in un gruppo.', { channels: ['telegram'] });
  } catch (e) { /* nulla */ }
}

/* Testo breve verso il coach quando succede qualcosa che lo riguarda. Proprio
   come per l'atleta, valgono le preferenze: l'app è sempre attiva, i canali
   esterni solo se il coach li ha attivati. */
function notifyCoachOfAthlete(athlete, kind, detail) {
  const contact = coachContact();
  const wanted = [];
  if (contact && contact.pref) {
    ['email', 'telegram', 'whatsapp'].forEach(function (channel) {
      if (contact.pref[channel]) wanted.push(channel);
    });
  }
  if (!wanted.length) return Promise.resolve({});
  const text = (kind === 'check-in' ? 'Check-in di ' : 'Messaggio da ') + (athlete.name || 'atleta') + ': ' + String(detail || '').slice(0, 400);
  return channels.deliver(contact, text, { channels: wanted, subject: 'Fuel Coach · ' + (athlete.name || 'atleta') }).catch(function () { return {}; });
}

/* Registro delle consegne: solo canale, esito, motivo e destinatario breve.
   Il salvataggio è rimandato di poco per non scrivere l'archivio a ogni invio
   di un gruppo numeroso; il registro in memoria è subito leggibile. */
let deliveryLogTimer = null;
function recordDelivery(channel, ok, error, recipient) {
  if (!state) return null;
  try {
    const entry = deliveryLogBook.append(state, {
      channel: channel,
      ok: !!ok,
      error: error,
      recipient: recipient
    });
    if (entry) {
      state.updatedAt = Date.now();
      if (typeof storageReady !== 'undefined' && storageReady && !deliveryLogTimer) {
        deliveryLogTimer = setTimeout(function () {
          deliveryLogTimer = null;
          if (storageReady) void persist();
        }, 250);
        if (deliveryLogTimer.unref) deliveryLogTimer.unref();
      }
    }
    return entry;
  } catch (e) { return null; }
}
channels.useDeliverySink(function (attempt) {
  recordDelivery(attempt.channel, attempt.ok, attempt.error,
    deliveryLogBook.recipientLabel(attempt.channel, attempt.target));
});

/* Consegna il messaggio ai canali esterni scelti dal destinatario; quelli
   spenti dall'amministratore vengono riportati come non disponibili. */
async function deliverToContact(contact, text, requested, subject) {
  const conf = channels.config();
  const available = [];
  const skipped = {};
  const list = Array.isArray(requested) && requested.length
    ? requested
    : ['email', 'telegram', 'whatsapp'].filter(function (channel) { return contact && contact.pref && contact.pref[channel]; });
  list.forEach(function (channel) {
    if (channel === 'email' && !conf.email.key) { skipped.email = 'email non configurata sul server'; return; }
    if (channel === 'telegram' && !conf.telegram.token) { skipped.telegram = 'Telegram non configurato sul server'; return; }
    if (channel === 'whatsapp' && !(conf.whatsapp.token && conf.whatsapp.phoneId)) { skipped.whatsapp = 'WhatsApp non configurato sul server'; return; }
    available.push(channel);
  });
  const results = available.length ? await channels.deliver(contact, text, { channels: available, subject: subject }) : {};
  Object.keys(skipped).forEach(function (channel) {
    results[channel] = { ok: false, error: skipped[channel], disabled: true };
    recordDelivery(channel, false, skipped[channel], deliveryLogBook.recipientLabel(channel, contact));
  });
  return results;
}

/* ---------------- ricette: validazione condivisa ---------------- */
/* Accetta ingredienti della libreria (foodId) e ingredienti arrivati da un
   catalogo esterno (nome e grammature, da collegare alla libreria). */
function cleanRecipeInput(raw, foods) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const name = String(input.name || '').trim().slice(0, 120);
  if (name.length < 2) return { error: 'nome ricetta non valido' };
  const ingredients = [];
  const list = Array.isArray(input.ingredients) ? input.ingredients.slice(0, 40) : [];
  for (let i = 0; i < list.length; i += 1) {
    const ing = list[i] || {};
    const grams = Number(ing.grams);
    if (!Number.isFinite(grams) || grams <= 0) continue;
    const foodId = String(ing.foodId || '');
    const food = foodId ? foods.find(function (f) { return f.id === foodId; }) : null;
    if (food) {
      ingredients.push({ foodId: food.id, name: food.name, grams: Math.round(Math.min(3000, grams)) });
      continue;
    }
    const label = String(ing.name || '').trim().slice(0, 120);
    if (!label) continue;
    ingredients.push({
      foodId: '',
      name: label,
      grams: Math.round(Math.min(3000, grams)),
      per: 100,
      kcal: Number(ing.kcal) || 0,
      p: Number(ing.p) || 0,
      c: Number(ing.c) || 0,
      fat: Number(ing.fat) || 0
    });
  }
  if (!ingredients.length) return { error: 'serve almeno un ingrediente con grammature valide' };
  const meal = recipeBook.MEALS.indexOf(String(input.meal || '')) >= 0 ? String(input.meal) : 'Pranzo';
  return {
    recipe: {
      name: name,
      description: String(input.description || '').slice(0, 400),
      meal: meal,
      ingredients: ingredients,
      instructions: String(input.instructions || '').slice(0, 4000),
      servings: Math.max(1, Math.min(20, Number(input.servings) || 1)),
      prepMinutes: Math.max(0, Math.min(600, Number(input.prepMinutes) || 0)),
      tags: Array.isArray(input.tags) ? input.tags.slice(0, 8).map(function (t) { return String(t).slice(0, 30); }) : [],
      /* Valori stimati dall'assistente AI da una foto: restano marcati da
         verificare anche dopo il salvataggio e la modifica. */
      estimated: input.estimated === true,
      image: (function () {
        const raw = String(input.image || '').trim().slice(0, 500);
        return /^https:\/\/[^\s]+$/i.test(raw) ? raw : '';
      })(),
      source: input.source && typeof input.source === 'object' ? {
        type: String(input.source.type || 'manuale').slice(0, 30),
        label: String(input.source.label || '').slice(0, 80),
        id: String(input.source.id || '').slice(0, 60),
        url: String(input.source.url || '').slice(0, 500)
      } : { type: 'manuale', label: 'Creata a mano' }
    }
  };
}

/* ---------------- valutazioni: validazione condivisa ---------------- */
function numberIn(value, min, max) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return Math.round(n * 10) / 10;
}

/* BIA e test di endurance: si accettano solo i campi previsti, con i limiti
   fisiologici plausibili per evitare numeri assurdi nei grafici. */
function buildAssessment(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const kind = String(input.kind || '');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || '')) ? String(input.date) : today();
  if (kind === 'bia') {
    const test = {
      kind: 'bia',
      date: date,
      note: String(input.note || '').slice(0, 300),
      weight: numberIn(input.weight, 30, 200),
      fatPct: numberIn(input.fatPct, 2, 60),
      leanMass: numberIn(input.leanMass, 20, 120),
      fatMass: numberIn(input.fatMass, 1, 80),
      muscleMass: numberIn(input.muscleMass, 10, 90),
      bodyWater: numberIn(input.bodyWater, 20, 75),
      ecwTbw: numberIn(input.ecwTbw, 0.2, 0.6),
      basalMetabolicRate: numberIn(input.basalMetabolicRate, 800, 4000),
      phaseAngle: numberIn(input.phaseAngle, 2, 12),
      bmi: numberIn(input.bmi, 15, 50)
    };
    if (test.weight == null && test.fatPct == null && test.leanMass == null) {
      return { error: 'inserisci almeno peso, massa grassa o massa magra' };
    }
    /* La massa magra si ricava dal peso quando la bilancia non la dà. */
    if (!test.leanMass && test.weight && test.fatPct) {
      test.leanMass = Math.round(test.weight * (1 - test.fatPct / 100) * 10) / 10;
    }
    return { test: test };
  }
  if (kind === 'endurance') {
    const sport = ['ciclismo', 'corsa', 'altro'].indexOf(String(input.sport || '')) >= 0 ? String(input.sport) : 'ciclismo';
    const protocol = ['lattato', 'vo2max', 'soglia', 'ftp', 'altro'].indexOf(String(input.protocol || '')) >= 0
      ? String(input.protocol)
      : 'lattato';
    const steps = (Array.isArray(input.steps) ? input.steps : []).slice(0, 30).map(function (step) {
      const load = Number(step && (step.load_fixed_speed || step.load));
      if (!Number.isFinite(load) || load < 0) return null;
      return {
        load_fixed_speed: Math.round(load * 10) / 10,
        unit: step && step.unit === 'km/h' ? 'km/h' : (sport === 'ciclismo' ? 'W' : 'km/h'),
        hr: numberIn(step && step.hr, 30, 230),
        lactate: numberIn(step && step.lactate, 0.1, 30)
      };
    }).filter(function (s) { return s && s.lactate != null; });
    const test = {
      kind: 'endurance',
      date: date,
      sport: sport,
      protocol: protocol,
      note: String(input.note || '').slice(0, 300),
      vo2max: numberIn(input.vo2max, 15, 95),
      vo2maxRel: numberIn(input.vo2maxRel, 20, 95),
      maxHr: numberIn(input.maxHr, 100, 230),
      restingHr: numberIn(input.restingHr, 25, 120),
      thresholdHr: numberIn(input.thresholdHr, 80, 220),
      thresholdPower: numberIn(input.thresholdPower, 40, 800),
      ftp: numberIn(input.ftp, 40, 800),
      map: numberIn(input.map, 60, 900),
      cp: numberIn(input.cp, 40, 800),
      wPrime: numberIn(input.wPrime, 1000, 60000),
      thresholdPace: String(input.thresholdPace || '').slice(0, 12),
      vam: numberIn(input.vam, 300, 3000),
      economy: numberIn(input.economy, 5, 40),
      steps: steps
    };
    const hasValue = ['vo2max', 'vo2maxRel', 'thresholdPower', 'ftp', 'map', 'cp', 'thresholdHr', 'maxHr', 'vam']
      .some(function (key) { return test[key] != null; }) || steps.length >= 2;
    if (!hasValue) return { error: 'inserisci almeno un risultato: VO2max, soglia, FTP oppure due passi del test del lattato' };
    return { test: test };
  }
  return { error: 'tipo di valutazione non riconosciuto (bia o endurance)' };
}

function integrationError(message, status) {
  var error = new Error(message);
  error.status = status || 502;
  return error;
}

/* I token Strava si salvano cifrati come quelli delle connessioni nuove. I
   collegamenti creati prima restano leggibili in chiaro finché non si
   rinnovano (o finché non si ricollega l'account): appena si riscrivono
   passano anche loro alla cifratura. */
function storeStravaTokens(integration, accessToken, refreshToken) {
  if (!secretsBook.available()) {
    throw integrationError('FC_SECRET_KEY non impostata: i token non si salvano in chiaro', 503);
  }
  integration.sealedAccess = secretsBook.seal(accessToken, process.env);
  integration.sealedRefresh = refreshToken ? secretsBook.seal(refreshToken, process.env) : '';
  delete integration.accessToken;
  delete integration.refreshToken;
}

async function fetchStravaActivitiesFor(athlete) {
  var integration = athlete && athlete.integrations && athlete.integrations.strava;
  if (!integration || !integration.connected) throw integrationError('Strava non connesso', 400);
  var accessToken = secretsBook.open(integration.sealedAccess || '', process.env);
  var refreshToken = secretsBook.open(integration.sealedRefresh || '', process.env);
  if ((!accessToken && integration.accessToken) || (!refreshToken && integration.refreshToken)) {
    /* Migrazione una tantum dei token legacy: se non si possono sigillare,
       non si usano più in chiaro. */
    storeStravaTokens(integration, accessToken || integration.accessToken || '',
      refreshToken || integration.refreshToken || '');
    accessToken = secretsBook.open(integration.sealedAccess || '', process.env);
    refreshToken = secretsBook.open(integration.sealedRefresh || '', process.env);
    if (!(await persist())) throw integrationError('migrazione credenziali Strava non salvata', 503);
  }
  if (integration.expiresAt && integration.expiresAt < Date.now() / 1000 + 60) {
    if (!refreshToken) throw integrationError('token scaduto, riconnetti Strava', 401);
    var refreshed = await integrations.stravaRefreshToken(refreshToken);
    integration.expiresAt = refreshed.expiresAt;
    storeStravaTokens(integration, refreshed.accessToken, refreshed.refreshToken || refreshToken);
    if (!(await persist())) throw integrationError('nuove credenziali Strava non salvate: riprova prima di usare le attività', 503);
    accessToken = refreshed.accessToken;
  }
  if (!accessToken) throw integrationError('token Strava mancante, riconnetti l’account', 401);
  return integrations.stravaFetchActivities(accessToken, 20);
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
  /* Seduta sincronizzata di oggi più dura del piano: il carico sale da solo,
     la dieta segue (automatico) o la proposta pasti rimanenti colma la
     divergenza (manuale). Mai abbassare: il pomeriggio può ancora arrivare.
     L'atleta può spegnerlo con autoLoad=false. */
  var autoLoad = null;
  var beforeAuto = null;
  if (athlete.autoLoad !== false) {
    var classified = activityLoadBook.classifyDay(athlete.activities, today());
    var todayIndex = weekDayIndex(today());
    var currentLoad = nutritionBook.dayLoads(athlete, state.schemes)[todayIndex];
    var decision = activityLoadBook.autoLoadDecision(currentLoad, classified);
    if (decision.apply) {
      var presets = nutritionBook.normalizePresets(state.nutritionPresets, state.schemes);
      var result = nutritionBook.changeLoad(athlete, state.schemes, presets, { index: todayIndex, load: decision.to });
      if (!result.error && result.changed) {
        beforeAuto = {
          dayLoad: Array.isArray(athlete.dayLoad) ? athlete.dayLoad.slice() : null,
          week: Array.isArray(athlete.week) ? athlete.week.slice() : null,
          sessionChanges: Array.isArray(athlete.sessionChanges) ? athlete.sessionChanges.slice() : null,
          notifications: (state.notifications || []).slice()
        };
        athlete.dayLoad = result.loads;
        athlete.week = result.week;
        athlete.sessionChanges = (beforeAuto.sessionChanges || []).concat({
          date: today(), from: decision.from, to: decision.to, at: Date.now(), by: 'sincronizzazione:' + provider
        }).slice(-60);
        pushNotificationTo('message', athlete.id,
          'Seduta di oggi sincronizzata (' + classified.minutes + ' min): carico da «' + decision.from + '» a «' + decision.to + '». Controlla i pasti rimanenti.',
          { group: '', from: 'sistema', channels: [] }, true);
        autoLoad = { from: decision.from, to: decision.to, minutes: classified.minutes, provider: provider };
      }
    }
  }
  athlete.integrations = athlete.integrations || {};
  if (provider === 'strava' || provider === 'intervals') {
    athlete.integrations[provider] = athlete.integrations[provider] || {};
    athlete.integrations[provider].lastSyncedAt = Date.now();
  }
  state.updatedAt = Date.now();
  if (!(await persist())) {
    if (beforeAuto) {
      athlete.dayLoad = beforeAuto.dayLoad;
      athlete.week = beforeAuto.week;
      athlete.sessionChanges = beforeAuto.sessionChanges;
      state.notifications = beforeAuto.notifications;
    }
    throw integrationError('attività ricevute ma salvataggio non riuscito', 503);
  }
  return { activities: athlete.activities, added: added, total: athlete.activities.length, autoLoad: autoLoad };
}

/* Attività cancellata su Strava: si toglie dal diario locale con la sua
   revisione. Se non c'è (già cancellata o mai arrivata) non si tocca niente:
   lo stesso evento ripetuto da Strava non aggiunge né toglie altro. */
async function removeStravaActivity(athlete, objectId) {
  const id = String(objectId || '');
  if (!athlete || !id) return false;
  const before = Array.isArray(athlete.activities) ? athlete.activities : [];
  const rows = before.filter(function (item) {
    if (!item || item.source !== 'strava') return true;
    const value = String(item.id || '');
    return value !== 'strava_' + id && value !== id;
  });
  if (rows.length === before.length) return false;
  athlete.activities = rows;
  state.updatedAt = Date.now();
  if (!(await persist())) {
    athlete.activities = before;
    throw integrationError('attività cancellata ma salvataggio non riuscito', 503);
  }
  audit({ role: 'sistema', user: 'strava-webhook', action: 'strava.webhook.delete', target: athlete.id, ok: true, meta: { activityId: id } });
  return true;
}

/* L'atleta ha tolto l'accesso a Fuel Coach da Strava: l'integrazione si
   chiude e i token si buttano (un token revocato non serve più). Il
   collegamento nuovo lo rifà l'atleta con OAuth. */
async function removeStravaAccess(ownerId, objectId) {
  const wanted = [String(ownerId || ''), String(objectId || '')].filter(Boolean);
  if (!wanted.length) return 0;
  const changed = [];
  state.athletes.forEach(function (athlete) {
    const strava = athlete && athlete.integrations && athlete.integrations.strava;
    if (!strava || wanted.indexOf(String(strava.athleteId || '')) < 0) return;
    if (!strava.connected && !strava.sealedAccess && !strava.sealedRefresh) return;
    changed.push({ athlete: athlete, previous: Object.assign({}, strava) });
    strava.connected = false;
    strava.revokedAt = Date.now();
    delete strava.sealedAccess;
    delete strava.sealedRefresh;
    delete strava.expiresAt;
    delete strava.accessToken;
    delete strava.refreshToken;
  });
  if (!changed.length) return 0;
  state.updatedAt = Date.now();
  if (!(await persist())) {
    changed.forEach(function (row) {
      const slot = row.athlete.integrations.strava;
      Object.keys(slot).forEach(function (key) { delete slot[key]; });
      Object.assign(slot, row.previous);
    });
    throw integrationError('accesso tolto ma salvataggio non riuscito', 503);
  }
  changed.forEach(function (row) {
    audit({ role: 'sistema', user: 'strava-webhook', action: 'strava.webhook.disconnect', target: row.athlete.id, ok: true, meta: {} });
  });
  return changed.length;
}

/* ---------------- notifiche, comunicazioni e calendario ---------------- */
/* Le rotte nuove vivono in routes/: qui si costruisce il contesto che serve
   loro e si tengono le due cose che devono restare nel processo principale:
   l'invio sui canali e il salvataggio dell'archivio. */

function pushNotificationTo(kind, targetId, text, meta, deferPush) {
  if (!state) return null;
  if (!Array.isArray(state.notifications)) state.notifications = [];
  const item = {
    id: 'n_' + crypto.randomBytes(4).toString('hex'),
    kind: kind || 'message',
    to: String(targetId || ''),
    text: String(text || '').slice(0, 600),
    meta: meta && typeof meta === 'object' ? meta : {},
    created: Date.now(),
    read: false
  };
  state.notifications.push(item);
  if (state.notifications.length > 500) state.notifications = state.notifications.slice(-500);
  /* La stessa notizia va anche sul telefono, se quella persona ha una
     sottoscrizione Web Push: non si aspetta l'invio per rispondere. Chi deve
     prima salvare l'archivio la rimanda e la fa partire dopo. */
  if (!deferPush) void sendPushForNotification(item);
  return item;
}

/* Avviso al coach quando l'ultimo atleta legge un invio a un gruppo: una
   volta per invio (stesso gruppo, stessa ora, stesso testo), mai per gli
   invii ritirati; i programmati non partiti non hanno notifiche e non
   possono completarsi. Restituisce gli avvisi creati, con la copia Web Push
   rimandata a salvataggio riuscito. */
function groupAllReadNotices(changed) {
  if (!state || !Array.isArray(changed)) return [];
  const created = [];
  const seen = new Set();
  changed.forEach(function (item) {
    if (!item || !item.meta || !item.meta.group) return;
    if (item.kind !== 'message' && item.kind !== 'email') return;
    const key = String(item.created || '') + '|' + String(item.meta.group) + '|' + String(item.text || '');
    if (seen.has(key)) return;
    seen.add(key);
    const batch = (state.notifications || []).filter(function (n) {
      return !!(n && n.meta && String(n.meta.group || '') === String(item.meta.group) &&
        String(n.created || '') === String(item.created || '') &&
        String(n.text || '') === String(item.text || ''));
    });
    if (!batch.length || !batch.every(function (n) { return n.read; })) return;
    if (batch.some(function (n) { return n.meta && n.meta.withdrawn; })) return;
    const already = (state.notifications || []).some(function (n) {
      return !!(n && n.kind === 'group-read' && n.to === 'coach' && n.meta &&
        String(n.meta.group || '') === String(item.meta.group) &&
        String(n.meta.batchCreated || '') === String(item.created || '') &&
        String(n.meta.batchText || '') === String(item.text || ''));
    });
    if (already) return;
    const group = (state.groups || []).find(function (g) { return g.id === item.meta.group; });
    const snippet = String(item.text || '').slice(0, 120);
    const text = 'Tutti hanno letto «' + snippet + (String(item.text || '').length > 120 ? '…' : '') + '»' +
      (group ? ' · ' + group.name : '');
    const notice = pushNotificationTo('group-read', 'coach', text, {
      group: item.meta.group, batchCreated: item.created, batchText: item.text
    }, true);
    if (notice) created.push(notice);
  });
  return created;
}

/* Crea una notifica in app per ogni destinatario e la restituisce al
   chiamante: il client aggiunge esattamente queste alla sua lista, senza
   inventarne una e senza cancellare le altre al salvataggio. */
function sendNotification(kind, targetIds, text, meta) {
  if (!state) return [];
  const now = Date.now();
  const items = (Array.isArray(targetIds) ? targetIds : []).map(function (id) {
    return { id: 'n_' + crypto.randomBytes(4).toString('hex'), kind: kind, to: id,
      text: text, meta: meta || {}, created: now, read: false };
  });
  state.notifications = (state.notifications || []).concat(items);
  if (state.notifications.length > 500) state.notifications = state.notifications.slice(-500);
  return items;
}

/* I canali esterni che un atleta accetta davvero: la richiesta del coach vale
   solo dove la persona non li ha spenti in «Canali e notifiche» (`contact.pref`),
   come per le comunicazioni programmate. L'app c'è sempre e si crea a parte. */
function groupExternalChannels(athlete, requested) {
  return commsBook.groupChannels(contactOfAthlete(athlete), requested, channelsAvailable());
}

/* Le sole copie esterne di un messaggio di gruppo: le notifiche in app le crea
   chi chiama, così può salvare l'archivio prima che parta un'email o un
   messaggio Telegram. Restituisce l'esito per canale. */
async function deliverGroupChannels(entry, text, requested, kind) {
  const delivered = {};
  /* Un elenco esplicito vale com'è, anche vuoto (solo app); senza elenco
     vale l'email degli invii email. */
  const channelsWanted = Array.isArray(requested)
    ? requested.filter(function (c) {
        return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0;
      })
    : (kind === 'email' ? ['email'] : []);
  if (!channelsWanted.length || !state) return delivered;
  const targets = ((entry && entry.ids) || []).map(function (id) {
    const athlete = (state.athletes || []).find(function (x) { return x.id === id; });
    return athlete ? { id: id, contact: athlete.contact, athlete: athlete } : null;
  }).filter(Boolean);
  const results = await channels.deliverMany(targets, text, {
    channels: channelsWanted,
    subject: 'Fuel Coach · ' + ((entry && entry.name) || ''),
    channelsFor: function (target) { return groupExternalChannels(target.athlete, channelsWanted); }
  });
  results.forEach(function (row) {
    Object.keys(row.results || {}).forEach(function (channel) {
      const slot = delivered[channel] || (delivered[channel] = { ok: 0, failed: 0 });
      if (row.results[channel] && row.results[channel].ok) slot.ok += 1;
      else slot.failed += 1;
    });
  });
  return delivered;
}

/* I canali esterni scelti dal coach per un invio al gruppo, ripuliti: senza
   scelta esplicita vale solo l'email degli invii email. Restano registrati
   nelle notifiche, così il reinvio usa testo e canali già scelti. */
function groupChannelsChosen(requested, kind) {
  const wanted = (Array.isArray(requested) ? requested : []).filter(function (c) {
    return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0;
  });
  return wanted.length ? wanted : (kind === 'email' ? ['email'] : []);
}

/* Consegna un messaggio a un gruppo: crea la notifica in app per ogni atleta
   e, se il coach ha scelto dei canali, ne manda una copia a chi li ha attivati.
   Restituisce le notifiche create e l'esito per canale. */
async function deliverGroupMessage(entry, text, kind, channelsWanted) {
  const chosen = groupChannelsChosen(channelsWanted, kind);
  const created = sendNotification(kind, (entry && entry.ids) || [], text,
    { group: entry.id, from: 'coach', channels: chosen });
  const delivered = await deliverGroupChannels(entry, text, chosen, kind);
  return { created: created, delivered: delivered };
}

/* Una programmazione senza il suo gruppo non esiste: si toglie appena i gruppi
   cambiano, così non resta nell'archivio un messaggio che non si può né
   annullare né vedere. Restituisce quante ne ha tolte. */
function pruneScheduledNotifs() {
  if (!state) return 0;
  const groups = Array.isArray(state.groups) ? state.groups : [];
  if (!Array.isArray(state.scheduledNotifs)) state.scheduledNotifs = [];
  const alive = state.scheduledNotifs.filter(function (item) {
    return item && groups.some(function (g) { return g && g.id === item.groupId; });
  });
  const removed = state.scheduledNotifs.length - alive.length;
  if (removed) state.scheduledNotifs = alive;
  return removed;
}

/* Messaggi di gruppo programmati: quando arriva l'ora il messaggio parte da
   solo e solo allora nascono le notifiche. Restituisce quanti ne sono partiti.
   Prima si salvano le notifiche e la programmazione tolta, poi partono le copie
   esterne: un salvataggio fallito non può duplicare un messaggio già uscito. */
async function runScheduledGroupMessages(now) {
  if (!state || !storageReady) return 0;
  if (!Array.isArray(state.scheduledNotifs)) state.scheduledNotifs = [];
  const due = state.scheduledNotifs.filter(function (item) {
    return item && Number(item.at) > 0 && Number(item.at) <= now;
  });
  if (!due.length) return 0;
  const beforeList = state.scheduledNotifs.slice();
  const beforeNotifs = (state.notifications || []).slice();
  const beforeUpdated = state.updatedAt;
  const pending = [];
  due.forEach(function (item) {
    state.scheduledNotifs = state.scheduledNotifs.filter(function (x) { return x !== item; });
    const entry = (state.groups || []).find(function (g) { return g.id === item.groupId; });
    if (!entry) return;
    const created = sendNotification(item.kind, entry.ids || [], item.text,
      { group: entry.id, from: 'coach', channels: groupChannelsChosen(item.channels, item.kind) });
    pending.push({ item: item, entry: entry, created: created });
  });
  if (!pending.length) {
    /* Solo programmazioni di gruppi spariti: si tolgono e basta. */
    state.updatedAt = Date.now();
    await persist();
    return 0;
  }
  state.updatedAt = Date.now();
  if (!(await persist())) {
    state.scheduledNotifs = beforeList;
    state.notifications = beforeNotifs;
    state.updatedAt = beforeUpdated;
    return 0;
  }
  for (const row of pending) {
    try {
      row.delivered = await deliverGroupChannels(row.entry, row.item.text,
        groupChannelsChosen(row.item.channels, row.item.kind), row.item.kind);
    } catch (e) {
      console.error('Messaggio di gruppo programmato, copie esterne: ' + ((e && e.message) || e));
    }
  }
  return pending.length;
}


/* Promemoria automatico ai non lettori di un invio a un gruppo: dopo la
   soglia (4 ore, FC_GROUP_REMINDER_MINUTES per le prove) chi non ha letto
   riceve un solo sollecito, mai di notte (22–7 Europe/Rome), mai per invii
   ritirati o più vecchi di sette giorni. Si salva prima delle copie
   esterne e della Web Push: un salvataggio fallito non sollecita nessuno. */
async function runGroupUnreadReminders(now) {
  if (!state || !storageReady) return 0;
  const minutes = Number(process.env.FC_GROUP_REMINDER_MINUTES);
  const thresholdMs = (Number.isFinite(minutes) && minutes >= 0 ? minutes : 240) * 60000;
  const hour = romeParts(new Date(now)).hour;
  if ((hour >= 22 || hour < 7) && process.env.FC_GROUP_REMINDER_FORCE !== '1') return 0;
  const batches = new Map();
  (state.notifications || []).forEach(function (n) {
    if (!n || !n.meta || !n.meta.group) return;
    if (n.kind !== 'message' && n.kind !== 'email') return;
    const created = Number(n.created) || 0;
    if (!created || created > now - thresholdMs || created < now - 7 * 86400000) return;
    const key = created + '|' + n.meta.group + '|' + String(n.text || '');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(n);
  });
  const due = [];
  batches.forEach(function (batch) {
    if (batch.some(function (n) { return n.meta.withdrawn || n.meta.remindedAt; })) return;
    const unread = batch.filter(function (n) { return !n.read; });
    if (unread.length) due.push({ batch: batch, unread: unread });
  });
  if (!due.length) return 0;
  const beforeNotifs = (state.notifications || []).slice();
  const beforeMeta = due.flatMap(function (row) {
    return row.batch.map(function (n) { return { n: n, meta: n.meta }; });
  });
  const beforeUpdated = state.updatedAt;
  const created = [];
  due.forEach(function (row) {
    const first = row.batch[0];
    const group = (state.groups || []).find(function (g) { return g.id === first.meta.group; });
    const snippet = String(first.text || '').slice(0, 120);
    const text = 'Promemoria: messaggio del coach da leggere' + (group ? ' · ' + group.name : '') +
      ' — «' + snippet + (String(first.text || '').length > 120 ? '…' : '') + '»';
    row.batch.forEach(function (n) { n.meta = Object.assign({}, n.meta, { remindedAt: now }); });
    row.unread.forEach(function (n) {
      const item = pushNotificationTo('group-reminder', n.to, text, {
        group: first.meta.group, batchCreated: first.created, batchText: first.text
      }, true);
      if (item) created.push({ item: item, original: first });
    });
  });
  state.updatedAt = Date.now();
  if (!(await persist())) {
    state.notifications = beforeNotifs;
    beforeMeta.forEach(function (row) { row.n.meta = row.meta; });
    state.updatedAt = beforeUpdated;
    return 0;
  }
  for (const row of created) {
    void sendPushForNotification(row.item);
    try {
      await deliverGroupChannels(
        { id: row.original.meta.group, ids: [row.item.to], name: '' },
        row.item.text,
        Array.isArray(row.original.meta.channels) ? row.original.meta.channels : [],
        row.original.kind
      );
    } catch (e) {
      console.error('Promemoria non lettori, copie esterne: ' + ((e && e.message) || e));
    }
  }
  return created.length;
}

function contactOfAthlete(athlete) {
  if (!athlete) return null;
  if (!athlete.contact || typeof athlete.contact !== 'object') {
    athlete.contact = channels.normalizeContact({}, channels.DEFAULT_CONTACT);
  }
  return athlete.contact;
}

function athleteNotifyPrefs(athlete) {
  const fallback = { channels: ['app'], events: {}, quiet: { from: '', to: '' } };
  if (!athlete || !athlete.notify || typeof athlete.notify !== 'object') return fallback;
  const channelsList = Array.isArray(athlete.notify.channels) ? athlete.notify.channels.filter(function (c) {
    return commsBook.CHANNELS.indexOf(c) >= 0;
  }) : ['app'];
  if (channelsList.indexOf('app') < 0) channelsList.unshift('app');
  return {
    channels: channelsList,
    events: athlete.notify.events && typeof athlete.notify.events === 'object' ? athlete.notify.events : {},
    quiet: athlete.notify.quiet && typeof athlete.notify.quiet === 'object' ? athlete.notify.quiet : { from: '', to: '' }
  };
}

/* Le chiavi email salvate dal pannello prevalgono sull'ambiente: il resto del
   server (canali, diagnosi, invio) legge da qui, non da process.env. */
function emailEnv() {
  const env = Object.assign({}, process.env);
  const saved = (state && state.emailSettings) || null;
  if (!saved) return env;
  if (saved.provider) env.EMAIL_PROVIDER = saved.provider;
  if (saved.from) env.EMAIL_FROM = saved.from;
  if (saved.keySealed) {
    const key = secretsBook.open(saved.keySealed);
    const provider = mailer.providers().find(function (p) { return p.name === mailer.providerName(saved.provider); });
    if (key && provider) env[provider.keyEnv] = key;
  }
  /* La verifica del dominio vale finché le chiavi non cambiano: un'email non
     verificata non è un canale pronto e non promette consegna. */
  env.EMAIL_VERIFIED = saved.verified === true ? '1' : '';
  return env;
}
channels.useEnvSource(emailEnv);

/* La verifica fatta dal pannello resta nell'archivio: il canale email è pronto
   solo se il dominio è verificato. Cambiando fornitore, mittente o chiave quella
   di prima non vale più. */
function emailVerification(check) {
  const ok = !!(check && check.ok);
  return {
    verified: ok && check.domainVerified !== false,
    verifiedAt: Date.now(),
    domainVerified: check && check.domainVerified === true ? true : (check && check.domainVerified === false ? false : null),
    verifyDetail: String((check && (check.detail || check.error)) || '').slice(0, 300)
  };
}

function storeEmailVerification(check, cfg) {
  const stamp = emailVerification(check);
  state.emailSettings = Object.assign({}, state.emailSettings || {
    provider: cfg && cfg.name ? cfg.name : 'resend',
    from: cfg && cfg.from ? cfg.from : '',
    keySealed: '',
    updatedAt: 0,
    updatedBy: ''
  }, stamp);
  return stamp;
}

/* I canali esterni di una persona dello staff (coach, amministratore): si
   accendono dal proprio contatto (`Canali e notifiche`) o dalle preferenze di
   notifica; senza, restano spenti. L'app c'è sempre, e l'email non verificata
   non è un canale pronto. */
function staffExternalReach(profile) {
  const contact = profile && profile.contact && typeof profile.contact === 'object' ? profile.contact : {};
  const pref = contact.pref && typeof contact.pref === 'object' ? contact.pref : {};
  const notify = profile && profile.notify && Array.isArray(profile.notify.channels) ? profile.notify.channels : [];
  const chosen = ['email', 'telegram', 'whatsapp'].filter(function (channel) {
    return pref[channel] === true || notify.indexOf(channel) >= 0;
  });
  return ['app'].concat(chosen);
}

function channelsAvailable() {
  const status = channels.status();
  return {
    app: true,
    /* Un'email non verificata non compare come canale pronto. */
    email: !!status.email.ready,
    telegram: !!status.telegram.configured,
    whatsapp: !!status.whatsapp.configured,
    slack: true
  };
}

/* Canali per la checklist di consegna: legge solo configurazione e contatti,
   senza normalizzare né creare profili (nessuna modifica all'archivio). */
function deliveryChecklistChannels() {
  const status = channels.status();
  const configured = [];
  if (status.email.configured) configured.push('Email');
  if (status.telegram.configured) configured.push('Telegram');
  if (status.whatsapp.configured) configured.push('WhatsApp');
  const contacts = [];
  if (state && state.coachProfile && state.coachProfile.contact) contacts.push(state.coachProfile.contact);
  if (state && state.adminProfile && state.adminProfile.contact) contacts.push(state.adminProfile.contact);
  (Array.isArray(state && state.athletes) ? state.athletes : []).forEach(function (athlete) {
    if (athlete && athlete.contact) contacts.push(athlete.contact);
  });
  let email = false;
  let telegram = false;
  let whatsapp = false;
  contacts.forEach(function (contact) {
    if (!contact || typeof contact !== 'object') return;
    const pref = contact.pref && typeof contact.pref === 'object' ? contact.pref : {};
    if (pref.email === true && String(contact.email || '').trim()) email = true;
    if (pref.telegram === true && String(contact.telegramChatId || '').trim()) telegram = true;
    if (pref.whatsapp === true && String(contact.whatsapp || '').trim()) whatsapp = true;
  });
  const chosen = [];
  if (email) chosen.push('Email');
  if (telegram) chosen.push('Telegram');
  if (whatsapp) chosen.push('WhatsApp');
  if (state && Array.isArray(state.pushSubscriptions) && state.pushSubscriptions.length) chosen.push('Web Push');
  return { configured: configured, chosen: chosen };
}

/* ---------------- Web Push: chiavi, sottoscrizioni, invio ---------------- */
/* Le chiavi VAPID sono una per installazione e stanno nell'archivio: una
   reinstallazione non invalida le sottoscrizioni già prese dai browser. */
function ensurePushKeys() {
  if (!state) return false;
  if (pushBook.validVapid(state.pushKeys)) return false;
  state.pushKeys = pushBook.generateVapid();
  return true;
}

function pushVapid() {
  if (!state) return null;
  if (!pushBook.validVapid(state.pushKeys)) state.pushKeys = pushBook.generateVapid();
  return state.pushKeys;
}

function pushSubscriptions() {
  if (!state) return [];
  if (!Array.isArray(state.pushSubscriptions)) state.pushSubscriptions = [];
  return state.pushSubscriptions;
}

/* Chi riceve gli avvisi con questa sessione: la riga dello staff (coach,
   nutrizionista, nutricoach, amministratore dello staff), l'atleta, oppure
   l'account storico coach/amministratore senza riga staff. È lo stesso
   identificativo che usano le notifiche in-app (`pushNotificationTo`). */
const pushTestLast = new Map();
function pushTargetOf(sess) {
  if (!sess) return '';
  if (sess.staffId) return String(sess.staffId);
  if (sess.role === 'atleta') return String(sess.athleteId || '');
  if (sess.role === 'coach') return 'coach';
  if (sess.role === 'admin') return 'admin';
  return '';
}

/* La sottoscrizione riceve questa notifica? Lo dice `push.canDeliver`: una
   riga staff disattivata o un atleta eliminato non riceve più avvisi. */
function pushMatches(row, to) {
  return pushBook.canDeliver(state, row, to);
}

/* Contatto per il claim `sub` del JWT: quello dichiarato in VAPID_SUBJECT,
   altrimenti l'indirizzo pubblico del sito se noto. */
function pushSubject() {
  return String(process.env.VAPID_SUBJECT || '').trim() || publicBaseUrl() || '';
}

/* La notifica in-app è entrata: chi ha una sottoscrizione del browser la
   riceve anche ad app chiusa. Non blocca il chiamante; le sottoscrizioni che
   il servizio push non conosce più (404/410) si tolgono e si salva. */
async function sendPushForNotification(item) {
  if (!state || !item || !item.to) return;
  const target = String(item.to);
  const rows = pushSubscriptions().filter(function (row) { return row && pushMatches(row, target); });
  if (!rows.length) return;
  const vapid = pushVapid();
  if (!vapid) return;
  const kind = String(item.kind || 'message');
  const payload = JSON.stringify({
    title: 'Fuel Coach',
    body: String(item.text || '').slice(0, 400),
    kind: kind,
    tag: String(item.id || 'fuel-coach'),
    url: '/?push=' + encodeURIComponent(kind)
  });
  const outcome = await pushBook.sendAll(rows, payload, {
    vapid: vapid,
    subject: pushSubject(),
    onResult: function (row, result) {
      recordDelivery('web_push', !!(result && result.ok), result && result.error || '',
        deliveryLogBook.recipientLabel('web_push', row));
    }
  });
  if (outcome.gone.length) {
    state.pushSubscriptions = (state.pushSubscriptions || []).filter(function (row) {
      return row && outcome.gone.indexOf(String(row.id || '')) < 0;
    });
    state.updatedAt = Date.now();
    await persist();
  }
}

function todayVariables(athlete, extra) {
  const schemeId = athlete && Array.isArray(athlete.week) && athlete.week.length
    ? athlete.week[weekDayIndex()]
    : '';
  const scheme = schemeId ? (state.schemes || []).find(function (s) { return s.id === schemeId; }) : null;
  const lastCheckin = (athlete && Array.isArray(athlete.log) ? athlete.log : []).slice(-1)[0] || {};
  const full = String((athlete && athlete.name) || '').trim().split(/\s+/);
  const todayText = new Date().toLocaleDateString('it-IT');
  return Object.assign({
    nome: full[0] || 'atleta',
    cognome: full.slice(1).join(' '),
    data: todayText,
    allenamento: scheme ? scheme.name : '',
    aderenza: lastCheckin.adherence || '',
    kcal: athlete && athlete.base ? String(athlete.base) : '',
    peso: athlete && athlete.weight ? String(athlete.weight).replace('.', ',') : '',
    coach: 'Coach'
  }, extra || {});
}

function digestData(athlete, period) {
  const date = today();
  const logs = (athlete.foodLog || []).filter(function (l) { return l && l.date === date; });
  const kcal = logs.reduce(function (sum, l) { return sum + (Number(l.kcal) || 0); }, 0);
  const protein = logs.reduce(function (sum, l) { return sum + (Number(l.p) || 0); }, 0);
  const water = (athlete.hydration || []).filter(function (h) { return h && h.date === date; })
    .reduce(function (sum, h) { return sum + (Number(h.amount) || 0); }, 0);
  const activities = (athlete.activities || []).filter(function (a) { return a && String(a.date || '').slice(0, 10) === date; });
  const metrics = healthBook.sorted(athlete.metrics || []);
  const weight = healthBook.latest(metrics, 'weight');
  const rhr = healthBook.latest(metrics, 'rhr');
  const hrv = healthBook.latest(metrics, 'hrv');
  return {
    name: athlete.name,
    date: date,
    period: period,
    kcal: kcal,
    target: athlete.base || 0,
    protein: protein,
    hydration: water,
    activities: activities.length,
    training: activities.length ? activities.map(function (a) { return a.name || a.sport || 'attività'; }).join(', ') : '',
    weight: weight ? weight.y : athlete.weight,
    rhr: rhr ? rhr.y : null,
    hrv: hrv ? hrv.y : null,
    coach: 'Coach'
  };
}

/* Mette in coda una comunicazione per un atleta, con il testo già compilato. */
function enqueueCommunication(item, athlete, options) {
  const opts = options || {};
  if (!state.comms || !Array.isArray(state.comms.queue)) return null;
  const vars = todayVariables(athlete);
  let text = commsBook.render(item.text, vars).text;
  if (item.kind === 'recap') {
    text = commsBook.digestText(opts.period || item.schedule.recapPeriod || 'giornaliero', digestData(athlete, opts.period));
  }
  const prefs = athleteNotifyPrefs(athlete);
  const wanted = prefs.events[item.kind] && prefs.events[item.kind].length ? prefs.events[item.kind] : item.channels;
  const resolved = commsBook.resolveChannels(
    { email: !(athlete.contact && athlete.contact.pref && athlete.contact.pref.email === false), telegram: true, whatsapp: true, slack: true },
    (Array.isArray(wanted) && wanted.length ? wanted : prefs.channels),
    channelsAvailable()
  );
  const entry = {
    id: 'q_' + crypto.randomBytes(5).toString('hex'),
    itemId: item.id || '',
    athleteId: athlete.id,
    text: text,
    subject: item.subject || 'Fuel Coach',
    channels: resolved,
    status: 'queued',
    attempts: 0,
    nextAttemptAt: Date.now() + Math.max(0, Number(opts.delayMinutes) || 0) * 60000,
    quiet: opts.quiet || prefs.quiet || null,
    created: Date.now(),
    error: ''
  };
  state.comms.queue.push(entry);
  if (state.comms.queue.length > 2000) state.comms.queue = state.comms.queue.slice(-2000);
  return entry;
}

/* Conseguena una voce della coda sui canali disponibili. L'app registra
   sempre: nessun messaggio sparisce se un canale è spento. */
async function deliverQueueEntry(entry) {
  const athlete = state.athletes.find(function (a) { return a.id === entry.athleteId; });
  if (!athlete) {
    entry.status = 'failed';
    entry.error = 'atleta non più presente';
    return entry;
  }
  entry.attempts = Number(entry.attempts || 0) + 1;
  const contact = contactOfAthlete(athlete);
  const external = (entry.channels || []).filter(function (c) { return c !== 'app' && c !== 'slack'; });
  const results = external.length ? await channels.deliver(contact, entry.text, { channels: external, subject: entry.subject }) : {};
  const slackSlot = athlete.integrations && athlete.integrations.slack;
  if ((entry.channels || []).indexOf('slack') >= 0 && slackSlot && slackSlot.sealedWebhook) {
    const hook = secretsBook.open(slackSlot.sealedWebhook, process.env);
    if (hook) {
      try {
        const response = await outbound.safeFetch(hook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: entry.text })
        }, outbound.SLACK_HOSTS);
        results.slack = { ok: response.ok, error: response.ok ? '' : 'Slack HTTP ' + response.status };
      } catch (e) {
        results.slack = { ok: false, error: (e && e.message) || 'Slack non raggiungibile' };
      }
    }
  }

  const queueId = String(entry.id || '');
  const queuedAt = Number(entry.created) || 0;
  const alreadyNotified = (state.notifications || []).some(function (notification) {
    if (!notification || String(notification.to || '') !== String(athlete.id)) return false;
    const meta = notification.meta && typeof notification.meta === 'object' ? notification.meta : {};
    if (meta.queueId) return !!queueId && String(meta.queueId) === queueId;
    const notificationAt = Number(notification.created) || 0;
    /* Legacy rows lack a queue ID; the original creation instant distinguishes
       a retry from a later recurrence with the same text and item. */
    return !!entry.itemId && String(meta.itemId || '') === String(entry.itemId) &&
      String(notification.text || '') === String(entry.text || '') && queuedAt > 0 && notificationAt > 0 &&
      Math.abs(notificationAt - queuedAt) <= 30000;
  });
  if (!alreadyNotified) {
    const meta = { from: 'coach', itemId: entry.itemId };
    if (queueId) meta.queueId = queueId;
    pushNotificationTo('message', athlete.id, entry.text, meta);
  }

  /* Se non c'è nessun canale esterno, la consegna è l'avviso in app: la voce è
     conclusa e non deve restare in coda a ritentare. */
  if (!Object.keys(results).length) {
    entry.status = 'sent';
    entry.sentAt = Date.now();
    entry.error = '';
    return entry;
  }

  const successful = Object.keys(results).filter(function (c) { return results[c] && results[c].ok; });
  const failures = Object.keys(results).filter(function (c) { return results[c] && !results[c].ok; });
  failures.forEach(function (channel) {
    state.comms.log.push({
      id: 'lg_' + crypto.randomBytes(4).toString('hex'),
      itemId: entry.itemId,
      athleteId: entry.athleteId,
      channel: channel,
      ok: false,
      error: String(results[channel].error || '').slice(0, 200),
      at: Date.now()
    });
  });
  if (state.comms.log.length > 2000) state.comms.log = state.comms.log.slice(-2000);

  if (successful.length) {
    entry.status = 'sent';
    entry.sentAt = Date.now();
    entry.error = '';
  } else if (entry.attempts >= commsBook.MAX_ATTEMPTS) {
    entry.status = 'failed';
    entry.error = failures.map(function (channel) { return channel + ': ' + (results[channel].error || ''); }).join('; ').slice(0, 300) || 'nessun canale disponibile';
  } else {
    entry.status = 'queued';
    entry.nextAttemptAt = commsBook.retryAt(entry.attempts, Date.now());
    entry.error = failures.map(function (channel) { return channel + ': ' + (results[channel].error || ''); }).join('; ').slice(0, 300);
  }
  return entry;
}

async function processCommsQueue() {
  if (!state || !state.comms) return { sent: 0, failed: 0 };
  const now = Date.now();
  const report = { sent: 0, failed: 0 };
  const pendingRows = (state.comms.queue || []).filter(function (entry) {
    return entry && entry.status === 'queued' && Number(entry.nextAttemptAt || 0) <= now;
  }).slice(0, 40);
  for (let i = 0; i < pendingRows.length; i += 1) {
    const entry = pendingRows[i];
    const quiet = entry.quiet && commsBook.inQuietHours(entry.quiet, now);
    if (quiet) {
      entry.nextAttemptAt = commsBook.afterQuietHours(entry.quiet, now);
      continue;
    }
    await deliverQueueEntry(entry);
    if (entry.status === 'sent') report.sent += 1;
    if (entry.status === 'failed') report.failed += 1;
  }
  return report;
}

/* Esegue le comunicazioni scadute: una per atleta destinatario. */
async function runComms(options) {
  const opts = options || {};
  if (!state || !state.comms) return { items: 0, queued: 0, sent: 0, failed: 0 };
  const report = { items: 0, queued: 0, sent: 0, failed: 0 };
  const now = Date.now();
  const due = commsBook.dueItems((state.comms.items || []).filter(function (item) {
    return !opts.only || item.id === opts.only;
  }), now);
  due.forEach(function (item) {
    if (item.schedule.kind === 'evento') return;
    const recipients = planningRoutes.recipientsOf(state, item);
    report.items += 1;
    recipients.forEach(function (athlete) {
      if (enqueueCommunication(item, athlete, { period: item.schedule.recapPeriod, quiet: item.quiet })) report.queued += 1;
    });
    item.lastRunAt = now;
    item.status = item.schedule.kind === 'una-tantum' ? 'sent' : 'scheduled';
    item.nextRunAt = item.schedule.kind === 'ricorrente' ? commsBook.nextRun(item, now) : 0;
  });
  const processed = await processCommsQueue();
  report.sent = processed.sent;
  report.failed = processed.failed;
  if (report.items || report.sent || report.failed) {
    state.updatedAt = Date.now();
    if (storageReady) await persist();
  }
  return report;
}

/* Comunicazione a evento: parte quando l'atleta fa qualcosa. */
function fireTrigger(trigger, athlete) {
  if (!state || !state.comms || !athlete) return 0;
  let fired = 0;
  (state.comms.items || []).forEach(function (item) {
    if (!item || item.paused || item.schedule.kind !== 'evento' || item.schedule.trigger !== trigger) return;
    const targets = item.targets || {};
    if (Array.isArray(targets.ids) && targets.ids.length && targets.ids.indexOf(athlete.id) < 0) return;
    if (targets.mode === 'gruppo') {
      const group = (state.groups || []).find(function (g) { return g.id === targets.groupId; });
      if (!group || (group.ids || []).indexOf(athlete.id) < 0) return;
    }
    if (enqueueCommunication(item, athlete, { delayMinutes: item.schedule.delayMinutes, quiet: item.quiet })) fired += 1;
  });
  if (fired) {
    state.updatedAt = Date.now();
    if (storageReady) void processCommsQueue();
  }
  return fired;
}

/* Promemoria del calendario: uno prima, uno all'avvio per sedute lunghe e
   gare, e un sollecito dopo la fine solo se la seduta non è segnata come
   fatta. Lo stesso avviso non parte due volte per la stessa persona, fase e
   occorrenza; se un canale esterno non riesce, l'avviso in app resta. */
function runCalendarReminders(now) {
  if (!state || !state.calendar || !Array.isArray(state.calendar.events)) return 0;
  const at = Number(now) || Date.now();
  const date = today();
  const from = calendarBook.addDays(date, -1);
  const tomorrow = calendarBook.addDays(date, 1);
  if (!Array.isArray(state.calendar.sent)) state.calendar.sent = [];
  const sent = state.calendar.sent;
  const athletes = Array.isArray(state.athletes) ? state.athletes : [];
  let count = 0;
  const occurrences = calendarBook.occurrencesIn(state.calendar.events, from, tomorrow);
  occurrences.forEach(function (occ) {
    if (!occ.time || occ.reminder === false) return;
    const stages = calendarBook.reminderStages(occ, at);
    if (!stages.length) return;
    const athleteIds = Array.isArray(occ.athleteIds) ? occ.athleteIds : [];
    if (!athleteIds.length) return;
    const legacyKey = calendarBook.legacyReminderKey(occ);
    stages.forEach(function (stage) {
      athleteIds.forEach(function (athleteId) {
        const athlete = athletes.find(function (a) { return a.id === athleteId; });
        if (!athlete) return;
        const key = calendarBook.reminderKey(occ, stage.stage, athlete.id);
        if (sent.indexOf(key) >= 0) return;
        if (stage.stage === 'before' && sent.indexOf(legacyKey) >= 0) return;
        const prefs = athleteNotifyPrefs(athlete);
        const wanted = Array.isArray(prefs.events.calendar) && prefs.events.calendar.length
          ? prefs.events.calendar : prefs.channels;
        const resolved = commsBook.resolveChannels(
          { email: !(athlete.contact && athlete.contact.pref && athlete.contact.pref.email === false), telegram: true, whatsapp: true, slack: true },
          wanted,
          channelsAvailable()
        );
        const external = resolved.filter(function (c) { return c !== 'app' && c !== 'slack'; });
        const racePlan = occ.type === 'gara'
          ? calendarBook.approvedRacePlan(athlete.raceStrategies, occ) : null;
        const text = calendarBook.reminderText(occ, { stage: stage.stage, racePlan: racePlan });
        const meta = { eventId: occ.id, occurrenceDate: occ.occurrenceDate, stage: stage.stage };
        if (racePlan) {
          meta.racePlanId = String(racePlan.id || '');
          meta.racePlanVersion = Number(racePlan.version) || 0;
        }
        /* L'avviso in app nasce sempre, prima dei canali esterni: se uno di
           quelli fallisce, la copia resta come piano B. */
        pushNotificationTo('calendar', athlete.id, text, meta);
        if (external.length && !commsBook.inQuietHours(prefs.quiet, at)) {
          const subject = stage.stage === 'start' ? 'Fuel Coach · inizio seduta'
            : stage.stage === 'escalation' ? 'Fuel Coach · seduta da segnare'
            : 'Fuel Coach · promemoria';
          void channels.deliver(contactOfAthlete(athlete), text, { channels: external, subject: subject }).catch(function () {});
        }
        sent.push(key);
        count += 1;
      });
    });
  });
  if (sent.length > 3000) state.calendar.sent = sent.slice(-3000);
  return count;
}

/* Promemoria di adesione: check-in serale e peso settimanale. Un solo
   promemoria al giorno per atleta, mai a chi è fermo da settimane (quello è
   lavoro del coach, non di un timer). */
function runEngagementReminders(now) {
  if (!state || !Array.isArray(state.athletes)) return 0;
  const at = Number(now) || Date.now();
  const parts = romeParts(at);
  const date = today();
  const config = engagementBook.normalizeConfig(settings().reminders);
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay();
  let count = 0;
  state.athletes.forEach(function (athlete) {
    if (!athlete) return;
    athlete.reminderSent = athlete.reminderSent && typeof athlete.reminderSent === 'object' ? athlete.reminderSent : {};
    const nudge = engagementBook.plan({
      athlete: athlete,
      today: date,
      hour: parts.hour,
      weekday: weekday,
      config: config,
      sent: athlete.reminderSent
    });
    if (!nudge) return;
    athlete.reminderSent[nudge.key] = true;
    pushNotificationTo('reminder', athlete.id, nudge.text, { kind: nudge.kind, key: nudge.key });
    const prefs = athleteNotifyPrefs(athlete);
    const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true, slack: true }, prefs.channels, channelsAvailable());
    const external = resolved.filter(function (channel) { return channel !== 'app' && channel !== 'slack'; });
    if (external.length && !commsBook.inQuietHours(prefs.quiet, at)) {
      void channels.deliver(contactOfAthlete(athlete), nudge.text, { channels: external, subject: 'Fuel Coach · ' + nudge.title }).catch(function () {});
    }
    const keys = Object.keys(athlete.reminderSent);
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (key) { delete athlete.reminderSent[key]; });
    count += 1;
  });
  return count;
}

/* Check-in mancante: chi non ne fa uno da sette giorni riceve un avviso in app
   (e Web Push se lo ha attivato) che lo invita a compilarlo. Lo stesso atleta
   non lo riceve più di una volta ogni sette giorni, dopo un check-in l'attesa
   riparte da capo e senza il consenso ai dati di salute non arriva niente. */
function runCheckinGapReminders(now) {
  if (!state || !Array.isArray(state.athletes)) return 0;
  const date = romeParts(Number(now) || Date.now()).date;
  let count = 0;
  state.athletes.forEach(function (athlete) {
    if (!athlete) return;
    athlete.reminderSent = athlete.reminderSent && typeof athlete.reminderSent === 'object' ? athlete.reminderSent : {};
    const nudge = engagementBook.checkinGap({
      athlete: athlete,
      today: date,
      consent: healthConsentOf(athlete).granted,
      sent: athlete.reminderSent
    });
    if (!nudge) return;
    athlete.reminderSent[nudge.key] = true;
    pushNotificationTo(nudge.kind, athlete.id, nudge.text, {
      kind: nudge.kind,
      lastCheckin: nudge.lastCheckin,
      days: nudge.days
    });
    const keys = Object.keys(athlete.reminderSent);
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (key) { delete athlete.reminderSent[key]; });
    count += 1;
  });
  return count;
}

/* Obiettivo calorico del giorno per l'idratazione: vale lo schema approvato
   della revisione nutrizionale di oggi, se c'è, altrimenti quello della
   settimana; senza schema l'obiettivo base resta 0. */
function hydrationDayTarget(athlete, date) {
  const schemes = Array.isArray(state.schemes) ? state.schemes : [];
  const reviews = Array.isArray(state.nutritionReviews) ? state.nutritionReviews : [];
  const approved = reviews.find(function (row) {
    return row && row.athleteId === athlete.id && row.date === date && row.status === 'approved';
  });
  let scheme = approved ? (schemes.find(function (s) { return s && s.id === approved.schemeId; }) || null) : null;
  if (!scheme) {
    const index = weekDayIndex(date);
    const week = Array.isArray(athlete.week) ? athlete.week : [];
    const id = index >= 0 ? week[index] : '';
    scheme = id ? (schemes.find(function (s) { return s && s.id === id; }) || null) : null;
  }
  if (!scheme) return 0;
  const mult = operationalDayBook.LOAD_MULT[scheme.load] || operationalDayBook.LOAD_MULT.moderato;
  return Math.round((Number(athlete.base) || 0) * mult * (1 + (Number(scheme.adj) || 0) / 100));
}

/* Promemoria di idratazione la sera: all'ora scelta nel Profilo, se l'atleta
   è ancora sotto l'obiettivo di idratazione del giorno, riceve un avviso in
   app (e Web Push se lo ha attivato). Una volta al giorno; non arriva se
   l'obiettivo è già raggiunto né a chi ha spento gli avvisi. */
function runHydrationReminders(now) {
  if (!state || !Array.isArray(state.athletes)) return 0;
  const at = Number(now) || Date.now();
  const parts = romeParts(at);
  const date = parts.date;
  let count = 0;
  state.athletes.forEach(function (athlete) {
    if (!athlete) return;
    const config = engagementBook.hydrationConfig(athlete);
    if (!config.enabled) return;
    athlete.reminderSent = athlete.reminderSent && typeof athlete.reminderSent === 'object' ? athlete.reminderSent : {};
    const target = hydrationDayTarget(athlete, date);
    const goalMl = operationalDayBook.hydrationGoal({
      weight: athlete.weight,
      base: athlete.base,
      targetKcal: target
    });
    const gotMl = (Array.isArray(athlete.hydration) ? athlete.hydration : []).filter(function (row) {
      return row && String(row.date || '').slice(0, 10) === date;
    }).reduce(function (sum, row) { return sum + (Number(row.amount) || 0); }, 0);
    const nudge = engagementBook.hydrationReminder({
      athlete: athlete,
      today: date,
      hour: parts.hour,
      minute: parts.minute,
      goalMl: goalMl,
      gotMl: gotMl,
      sent: athlete.reminderSent
    });
    if (!nudge) return;
    athlete.reminderSent[nudge.key] = true;
    pushNotificationTo(nudge.kind, athlete.id, nudge.text, {
      kind: nudge.kind,
      date: date,
      goalMl: nudge.goalMl,
      gotMl: nudge.gotMl
    });
    const keys = Object.keys(athlete.reminderSent);
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (key) { delete athlete.reminderSent[key]; });
    count += 1;
  });
  return count;
}

/* Prova di ripristino: apre l'ultima copia dello storico e la valida, senza
   sostituire l'archivio in uso. Il risultato resta nel pannello Backup. */
async function runRestoreDrill(source) {
  if (!USE_SUPABASE || !state) return null;
  const rows = await sbHistoryList(1);
  const latest = rows && rows[0];
  if (!latest || !latest.id) return null;
  const row = await sbHistoryGet(latest.id);
  const snapshot = row && row.snapshot;
  if (!snapshot) return null;
  const drill = drillBook.inspect({ snapshot: snapshot, live: state, env: process.env });
  drill.source = String(source || 'manuale');
  drill.backupId = String(latest.id);
  state.ops = Object.assign({}, state.ops || {}, { restoreDrill: drill, restoreDrillAt: drill.at });
  return drill;
}

/* Scadenze: visite di controllo e certificati entro 30 giorni. */
function runExpiryReminders(now) {
  if (!state) return 0;
  const date = today();
  const profile = coachProfile();
  let count = 0;
  state.athletes.forEach(function (athlete) {
    const upcoming = healthBook.expiringVisits(athlete.visits || [], date, 30);
    if (!upcoming.length) return;
    athlete.reminderSent = athlete.reminderSent && typeof athlete.reminderSent === 'object' ? athlete.reminderSent : {};
    upcoming.forEach(function (row) {
      const key = 'visit:' + row.visit.id + ':' + row.visit.nextDue + ':' + date;
      if (athlete.reminderSent[key]) return;
      if (row.days < 0) return;
      athlete.reminderSent[key] = true;
      const text = 'Scadenza vicina per ' + (athlete.name || 'atleta') + ': ' + row.visit.type +
        ' prevista il ' + row.visit.nextDue + (row.days === 0 ? ' (oggi)' : ' (tra ' + row.days + ' giorni)');
      pushNotificationTo('expiry', 'coach', text, { athleteId: athlete.id });
      /* Le scadenze riguardano il coach: si usano i suoi canali, non quelli
         dell'atleta. */
      const coach = contactOwner('coach');
      const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true }, staffExternalReach(profile), channelsAvailable());
      const external = resolved.filter(function (c) { return c !== 'app'; });
      if (external.length && coach) {
        void channels.deliver(coach.contact, text, { channels: external, subject: 'Fuel Coach · scadenze' }).catch(function () {});
      }
      count += 1;
    });
    /* Le chiavi vecchie non servono: si tengono solo le ultime 60. */
    const keys = Object.keys(athlete.reminderSent);
    if (keys.length > 60) {
      keys.slice(0, keys.length - 60).forEach(function (key) { delete athlete.reminderSent[key]; });
    }
  });
  void now;
  return count;
}

/* Riepilogo giornaliero al coach: impegni di oggi e novità degli atleti. */
function runCoachDigest(now) {
  if (!state) return 0;
  const at = new Date(Number(now) || Date.now());
  const profile = coachProfile();
  const notify = profile.notify && typeof profile.notify === 'object' ? profile.notify : {};
  const wanted = commsBook.isTime(notify.digestTime) ? notify.digestTime : '07:30';
  const hour = Number(wanted.slice(0, 2));
  if (romeParts(at).hour !== hour) return 0;
  const date = today();
  profile.digest = profile.digest && typeof profile.digest === 'object' ? profile.digest : {};
  if (profile.digest.lastDate === date) return 0;
  profile.digest.lastDate = date;
  const news = (state.notifications || []).filter(function (n) {
    return n && n.to === 'coach' && !n.read && Date.now() - Number(n.created || 0) < 24 * 3600 * 1000;
  }).slice(0, 8).map(function (n) { return n.text; });
  const text = calendarBook.coachDigest(state.calendar ? state.calendar.events : [], date, news);
  pushNotificationTo('digest', 'coach', text, { date: date });
  const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true }, staffExternalReach(profile), channelsAvailable());
  const external = resolved.filter(function (c) { return c !== 'app'; });
  if (external.length) {
    void channels.deliver(coachContact(), text, { channels: external, subject: 'Fuel Coach · impegni di oggi' }).catch(function () {});
  }
  state.updatedAt = Date.now();
  return 1;
}

/* ---------------- riepilogo settimanale al coach ---------------- */
/* Una volta a settimana (lunedì all'ora scelta) il servizio manda al coach il
   riepilogo della settimana appena conclusa: atleti senza check-in da sette
   giorni, aderenza media al piano, richieste del piano ancora aperte e visite
   in scadenza. La notifica nell'app c'è sempre (e il Web Push se il coach lo
   ha attivato); i canali esterni solo se il coach li ha accesi. Senza la posta
   configurata resta l'app, e nessuno resta senza: `profile.weeklyDigest.lastDate`
   impedisce il doppio invio nello stesso giorno. */
const WEEKLY_DIGEST_WEEKDAY = 1; /* 1 = lunedì, 0 = domenica */

function runCoachWeekly(now) {
  if (!state) return 0;
  const at = new Date(Number(now) || Date.now());
  const parts = romeParts(at);
  if (!parts || !parts.date) return 0;
  const weekday = new Date(parts.date + 'T00:00:00Z').getUTCDay();
  if (weekday !== WEEKLY_DIGEST_WEEKDAY) return 0;
  const profile = coachProfile();
  const notify = profile.notify && typeof profile.notify === 'object' ? profile.notify : {};
  const wanted = commsBook.isTime(notify.weeklyTime) ? notify.weeklyTime : '07:00';
  if (parts.hour !== Number(wanted.slice(0, 2))) return 0;
  const date = parts.date;
  profile.weeklyDigest = profile.weeklyDigest && typeof profile.weeklyDigest === 'object' ? profile.weeklyDigest : {};
  if (profile.weeklyDigest.lastDate === date) return 0;
  profile.weeklyDigest.lastDate = date;
  const digest = commsBook.weeklyDigest(state, { today: date });
  const text = digest.text;
  pushNotificationTo('digest-weekly', 'coach', text, { date: date, from: digest.from, to: digest.to, ok: digest.ok });
  const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true }, staffExternalReach(profile), channelsAvailable());
  const external = resolved.filter(function (c) { return c !== 'app'; });
  if (external.length) {
    void channels.deliver(coachContact(), text, { channels: external, subject: 'Fuel Coach · riepilogo settimanale' }).catch(function () {});
  }
  state.updatedAt = Date.now();
  return 1;
}

/* ---------------- allarme sugli errori JavaScript degli utenti ---------------- */
/* Gli errori sono contati per firma e nessuno lo sapeva: qui, quando una firma
   cresce di venti in sei ore, il coach riceve l'avviso nell'app e sui canali che
   ha acceso. Il confronto è sul totale, quindi un errore nuovo o uno che cresce
   contano allo stesso modo; il pannello dice la firma e il conteggio. */
const CLIENT_ALERT_WINDOW_MS = 6 * 3600 * 1000;
const CLIENT_ALERT_STEP = 20;

function runClientErrorAlert(now) {
  if (!state) return 0;
  const at = Number(now) || Date.now();
  const summary = clientErrorsBook.summary(state.clientErrors);
  const profile = coachProfile();
  profile.clientAlert = profile.clientAlert && typeof profile.clientAlert === 'object' ? profile.clientAlert : {};
  const lastAt = Number(profile.clientAlert.at) || 0;
  const lastTotal = Number(profile.clientAlert.total) || 0;
  /* Ogni sei ore al massimo: senza il controllo l'avviso partirebbe a ogni
     minuto del lavoro periodico. */
  if (lastAt && at - lastAt < CLIENT_ALERT_WINDOW_MS) return 0;
  if (summary.total - lastTotal < CLIENT_ALERT_STEP) {
    profile.clientAlert.at = at;
    profile.clientAlert.total = summary.total;
    return 0;
  }
  const top = (summary.top || [])[0];
  const text = 'Errori JavaScript degli utenti: ' + (summary.total - lastTotal) + ' nuovi in sei ore' +
    (top ? ' · più frequente: ' + top.signature + ' (' + top.count + ')' : '');
  pushNotificationTo('client-errors', 'coach', text, { total: summary.total });
  const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true }, staffExternalReach(profile), channelsAvailable());
  const external = resolved.filter(function (c) { return c !== 'app'; });
  if (external.length) {
    void channels.deliver(coachContact(), text, { channels: external, subject: 'Fuel Coach · errori degli utenti' }).catch(function () {});
  }
  profile.clientAlert.at = at;
  profile.clientAlert.total = summary.total;
  state.updatedAt = Date.now();
  return 1;
}

/* ---------------- sincronizzazione periodica delle attività ---------------- */
/* I servizi collegati si scaricano da soli ogni mezz'ora: l'atleta non deve
   premere nulla. Le prove si contano in memoria e non nell'archivio, così un
   servizio che continua a fallire (chiave personale scaduta, Polar senza
   identificativo, rete assente) non viene ritentato a ogni giro. */
const ACTIVITY_SYNC_INTERVAL_MS = 30 * 60 * 1000;
const ACTIVITY_SYNC_MAX_PER_TICK = 6;
const activitySyncAttempts = new Map();

function activitySyncKey(athleteId, provider) {
  return String(athleteId || '') + ':' + String(provider || '');
}

function activitySyncDue(key, now) {
  const last = Number(activitySyncAttempts.get(key)) || 0;
  return now - last >= ACTIVITY_SYNC_INTERVAL_MS;
}

async function runActivitySync(now) {
  if (!state) return { synced: 0, skipped: 0, failed: 0 };
  const at = Number(now) || Date.now();
  const due = [];
  (state.athletes || []).forEach(function (athlete) {
    if (!athlete || !athlete.integrations || typeof athlete.integrations !== 'object') return;
    Object.keys(athlete.integrations).forEach(function (provider) {
      const info = oauthBook.PROVIDERS[provider];
      const slot = athlete.integrations[provider];
      if (!info || info.kind !== 'training' || !slot || !slot.connected) return;
      if (slot.needsReauth) return;
      const key = activitySyncKey(athlete.id, provider);
      if (!activitySyncDue(key, at)) return;
      /* Si annota il tentativo subito: una sincronizzazione che va male non
         deve pesare sul giro successivo. */
      activitySyncAttempts.set(key, at);
      due.push({ athlete: athlete, provider: provider });
    });
  });
  if (!due.length) return { synced: 0, skipped: 0, failed: 0 };

  /* Il contesto minimo che `syncProvider` si aspetta: niente richiesta HTTP,
     nessuna sessione, ma lo stesso salvataggio e lo stesso registro. */
  const ctx = {
    state: state,
    save: persist,
    saveActivities: function (athlete, provider, activities) {
      return saveSyncedActivities(athlete, provider, activities);
    },
    audit: function (action, target, extra) {
      audit({ role: 'system', user: 'system', action: action, target: target || '', ip: '', meta: extra || {} });
    }
  };

  const batch = due.slice(0, ACTIVITY_SYNC_MAX_PER_TICK);
  let synced = 0;
  for (let i = 0; i < batch.length; i += 1) {
    const result = await connectionRoutes.syncProvider(ctx, batch[i].athlete, batch[i].provider);
    if (result && result.ok) synced += 1;
  }
  /* La mappa cresce con atleti e servizi: le voci vecchie non servono. */
  if (activitySyncAttempts.size > 500) {
    activitySyncAttempts.forEach(function (when, key) {
      if (at - when > 24 * 3600 * 1000) activitySyncAttempts.delete(key);
    });
  }
  return { synced: synced, skipped: due.length - batch.length, failed: batch.length - synced };
}

/* Ultimo giro di lavoro periodico, dal timer o da una sveglia esterna.
   `lastWorkAt` segna il tentativo (serve a non ripeterlo a raffica),
   `lastWorkOkAt` solo il giro concluso senza errori: la sonda `/opsz` guarda
   quello, così un lavoro che fallisce sempre non resta verde. */
let lastWorkAt = 0;
let lastWorkOkAt = 0;
/* La sveglia esterna (Render, /readyz) non ripete il giro del timer: il timer
   gira ogni sessanta secondi, e con cinquantacinque la sveglia partiva cinque
   secondi prima di ogni giro, facendo il lavoro due volte al minuto. Ora parte
   solo se il timer non ha fatto il giro da almeno sessantacinque secondi. */
const WAKE_MIN_INTERVAL_MS = 65 * 1000;
/* Un giro alla volta: timer, sveglia e /api/cron/tick possono chiederlo nello
   stesso istante. Senza, promemoria e riepiloghi partivano due volte e
   l'archivio si salvava due volte. */
let workRun = null;

/* Contatori delle sonde pubbliche, tenuti in memoria (nessuna scrittura
   sull'archivio, nessun dato personale). Rispondono a una domanda che i pannelli
   non sanno rispondere: «il pinger esterno sta davvero chiamando il servizio?».
   Insieme a `uptimeMinutes` distinguono una sveglia che funziona da un processo
   appena nato: se l'uptime torna a zero senza un deploy, il servizio è stato
   sospeso e risvegliato; se `readyz` cresce di circa 12 l'ora, qualcuno lo
   chiama ogni cinque minuti. */
const PROBE_HITS = { healthz: 0, readyz: 0, opsz: 0, ping: 0, lastAt: 0, lastPath: '' };

function noteProbe(name, path) {
  if (PROBE_HITS[name] === undefined) return;
  PROBE_HITS[name] += 1;
  PROBE_HITS.lastAt = Date.now();
  PROBE_HITS.lastPath = String(path || '');
}

function probesSnapshot() {
  return {
    healthz: PROBE_HITS.healthz,
    readyz: PROBE_HITS.readyz,
    opsz: PROBE_HITS.opsz,
    ping: PROBE_HITS.ping,
    lastPath: PROBE_HITS.lastPath,
    lastMinutes: PROBE_HITS.lastAt ? Math.round((Date.now() - PROBE_HITS.lastAt) / 60000) : null
  };
}

/* La sveglia esterna (ping, monitor, cron-job.org) approfitta per fare anche il
   lavoro periodico: senza, su un piano che sospende il processo i promemoria
   arriverebbero solo se il timer fosse sveglio. Non blocca la risposta e non
   ripete il giro più di una volta al minuto. */
function wakeScheduledWork() {
  const now = Date.now();
  if (now - lastWorkAt < WAKE_MIN_INTERVAL_MS) return false;
  lastWorkAt = now;
  void runScheduledWork({ withSync: false }).catch(function (e) {
    console.error('Lavoro periodico (sveglia): ' + ((e && e.message) || e));
  });
  return true;
}

async function runScheduledWork(options) {
  if (!state) return { skipped: true };
  if (workRun) return workRun;
  workRun = scheduledWorkOnce(options);
  try { return await workRun; } finally { workRun = null; }
}

async function scheduledWorkOnce(options) {
  const opts = options || {};
  const now = Date.now();
  lastWorkAt = now;
  await attachmentDeletes.drain(state, persist);
  const comms = await runComms({});
  /* Un gruppo eliminato porta via le sue programmazioni prima che il giro
     guardi cosa è scaduto. */
  const prunedSched = pruneScheduledNotifs();
  const scheduledMsgs = await runScheduledGroupMessages(now);
  const groupReminders = await runGroupUnreadReminders(now);
  const reminders = runCalendarReminders(now);
  const expiries = runExpiryReminders(now);
  const assistantExpiry = assistantRoutes.runExpiryReminders({
    state: state,
    notify: function (to, text, meta) {
      return pushNotificationTo((meta && meta.kind) || 'message', to, text, meta);
    }
  }, now);
  const assistantPaused = assistantRoutes.runPausedReminders({
    state: state,
    notify: function (to, text, meta) {
      return pushNotificationTo((meta && meta.kind) || 'message', to, text, meta);
    }
  }, now);
  const assistantIdle = assistantRoutes.runIdleReminders({
    state: state,
    notify: function (to, text, meta) {
      return pushNotificationTo((meta && meta.kind) || 'message', to, text, meta);
    }
  }, now);
  const digest = runCoachDigest(now);
  const weekly = runCoachWeekly(now);
  const clientAlert = runClientErrorAlert(now);
  const nudges = runEngagementReminders(now);
  const checkinNudges = runCheckinGapReminders(now);
  const hydrationNudges = runHydrationReminders(now);
  let drill = null;
  const drillAge = now - Number((state.ops && state.ops.restoreDrillAt) || 0);
  if (storageReady && USE_SUPABASE && drillAge > 6 * 86400000) {
    try {
      drill = await runRestoreDrill('automatico');
    } catch (e) {
      const message = String((e && e.message) || e).slice(0, 200);
      state.ops = Object.assign({}, state.ops || {}, { restoreDrillAt: now, restoreDrillError: { at: now, message: message } });
    }
  }
  /* Copia giornaliera fuori dal database (una al giorno, trenta giorni): prima
     dell'allarme, così una copia appena scritta azzera l'età invece di far
     scattare un avviso per un lavoro che è appena stato fatto. */
  try {
    await sbOffsiteBackup();
  } catch (e) {
    console.error('Copia giornaliera: ' + ((e && e.message) || e));
  }
  /* Allarme backup: le soglie erano calcolate e nessuno le vedeva. Ora, se la
     copia fuori sede invecchia, il coach riceve un avviso. */
  let backupAlert = 0;
  if (USE_SUPABASE && storageReady && state.ops && Number(state.ops.lastBackupAt)) {
    const age = now - Number(state.ops.lastBackupAt);
    if (age > 36 * 3600000 && now - Number(state.ops.backupAlertAt || 0) > 6 * 3600000) {
      state.ops.backupAlertAt = now;
      backupAlert = 1;
      const message = 'La copia di sicurezza fuori sede ha ' + Math.round(age / 3600000) + ' ore: controlla il pannello Backup.';
      pushNotificationTo('backup', 'coach', message, { ageHours: Math.round(age / 3600000) });
      const profile = coachProfile();
      const resolved = commsBook.resolveChannels({ email: true, telegram: true, whatsapp: true }, staffExternalReach(profile), channelsAvailable());
      const external = resolved.filter(function (c) { return c !== 'app'; });
      if (external.length) void channels.deliver(coachContact(), message, { channels: external, subject: 'Fuel Coach · backup da controllare' }).catch(function () {});
    }
  }
  if (reminders || expiries || digest || nudges || checkinNudges || hydrationNudges || drill || backupAlert || scheduledMsgs || prunedSched || assistantExpiry.sent || assistantExpiry.swept || assistantPaused.sent || assistantPaused.swept || assistantIdle.sent || assistantIdle.swept) {
    state.updatedAt = Date.now();
    if (storageReady) await persist();
  }
  const work = Object.assign({}, comms, { reminders: reminders, expiries: expiries, digest: digest, weekly: weekly, clientAlert: clientAlert, nudges: nudges, checkinNudges: checkinNudges, hydrationNudges: hydrationNudges, drill: drill && drill.ok, scheduledMsgs: scheduledMsgs, groupReminders: groupReminders, prunedSched: prunedSched, assistantExpiry: assistantExpiry.sent, assistantPaused: assistantPaused.sent, assistantIdle: assistantIdle.sent });
  /* Le attività si scaricano solo dal timer: la sveglia esterna deve
     rispondere in fretta, senza restare appesa a un fornitore lento. */
  if (opts.withSync) work.syncs = await runActivitySync(now);
  lastWorkOkAt = Date.now();
  return work;
}

/* Apre una sessione e risponde con il token: una strada sola per chi entra con
   la password e per chi entra con la passkey. `found` è la descrizione di chi
   è entrato ({ role, staffId?, userName?, athleteId? }). */
function startSession(req, res, found) {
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
  session.hash = sessionHash(sid);
  sessions.set(session.hash, session);
  /* La sessione sopravvive al riavvio: nell'archivio va solo l'impronta. */
  syncSessionsToState();
  if (storageReady) void persist();
  const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  const cookieSecure = isProduction ? '; Secure' : '';
  const maxAge = Math.round(sessionTtlMs() / 1000);
  res.setHeader('Set-Cookie', 'fc_sid=' + sid + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + cookieSecure);
  audit(auditFrom(req, session, 'login', found.role === 'atleta' ? found.athleteId : (found.staffId || found.role), { ok: true }));
  sendJson(res, 200, Object.assign({ token: sid }, sessionInfo(session)));
  return true;
}

function routeContext(req, res, sess, pathname, searchParams) {
  const role = sess ? sess.role : '';
  return {
    req: req,
    res: res,
    sess: sess,
    pathname: pathname,
    params: searchParams,
    state: state,
    role: role,
    selfId: sess && sess.athleteId ? sess.athleteId : '',
    isStaff: !!(sess && access.isStaff(role)),
    ready: storageReady,
    /* Chi può **scrivere** cosa, con la separazione dei compiti accesa: le
       letture restano a tutti, le modifiche solo a chi compete. Le rotte in
       routes/ leggono questi due valori invece di ripetere la regola. */
    canWriteTraining: access.canWriteTraining(role, settings().separationOfDuties),
    canWriteNutrition: access.canWriteNutrition(role, settings().separationOfDuties),
    /* Consenso ai dati sanitari: le rotte della salute lo leggono per rifiutare
       le scritture dell'atleta finché non c'è. Per lo staff non si applica: il
       coach registra per conto dell'atleta e ne risponde lui. */
    healthConsent: !sess || role !== 'atleta'
      ? true
      : healthConsentOf(state.athletes.find(function (x) { return x.id === sess.athleteId; })).granted,
    /* SEC-05: il consenso è dell'atleta destinatario, anche quando scrive lo staff. */
    healthConsentFor: function (athleteId) {
      return healthConsentOf((state.athletes || []).find(function (x) { return x.id === String(athleteId || ''); })).granted;
    },
    /* Chi ha attivato la verifica a due fattori: una persona per volta. */
    mfaKey: sess ? (sess.staffId ? 'staff:' + sess.staffId : role) : '',
    identity: sess ? (role === 'atleta' ? sess.athleteId : (sess.staffId || role)) : '',
    staff: sess && sess.staffId ? staffBook.byId(state.staff, sess.staffId) : null,
    checkOwnPassword: function (password) {
      if (sess && sess.staffId) {
        const row = staffBook.byId(state.staff, sess.staffId);
        return !!row && access.verifyPassword(String(password || ''), row.password);
      }
      return role === 'admin' ? checkAdminPass(password) : checkCoachPass(password);
    },
    revokeOwnSessions: function (exceptHash) {
      if (sess && sess.staffId) return revokeStaffSessions(sess.staffId, exceptHash);
      return revokeAccountSessions(role, null, exceptHash);
    },
    restoreSessions: restoreSessionMap,
    snapshotSessions: function () { return [...sessions.entries()]; },
    today: today(),
    origin: publicOriginOf(req),
    /* Quello che le rotte in routes/ non possono ricavare da sole: versione,
       impostazioni, sveglia del lavoro periodico e le due funzioni
       dell'accesso (throttling e apertura della sessione). */
    settings: settings(),
    version: APP_VERSION,
    termsVersion: TERMS_VERSION,
    noteProbe: noteProbe,
    wakeWork: wakeScheduledWork,
    findStaff: function (user) { return staffBook.find(state.staff, user); },
    findStaffById: function (id) { return staffBook.byId(state.staff, id); },
    coachAccount: function () { return coachAccount(); },
    hasAdminCredential: function () { return !!(state && state.adminPass && state.adminPass.salt && state.adminPass.hash); },
    loginGuard: {
      blocked: function () { return loginBlockedFor(req); },
      fail: function () { return noteLoginFailure(req); },
      clear: function () { return clearLoginFailures(req); }
    },
    /* SEC-03: passkey non salta TOTP già attivo; da sola non soddisfa obbligo MFA. */
    mfaLogin: async function (found, otp) {
      const key = found.staffId ? 'staff:' + found.staffId : found.role;
      const record = state.mfa && state.mfa[key];
      if (!record || found.role === 'atleta') return { ok: true };
      const verified = security.verifyMfa(record, otp, process.env);
      if (!verified.ok) return { ok: false, mfaRequired: true };
      if (!storageReady) return { ok: false, unavailable: true };
      state.mfa[key] = verified.next;
      if (!(await persist())) { state.mfa[key] = record; return { ok: false, unavailable: true }; }
      return { ok: true };
    },
    startSession: startSession,
    /* `json` risponde e dice alla rotta che ha finito: così il dispatcher
       riconosce la richiesta gestita senza controllare di nuovo il percorso. */
    ip: clientIp(req),
    json: function (target, code, payload) { sendJson(target, code, payload); return true; },
    body: bodyJson,
    save: persist,
    audit: function (action, target, extra) { audit(auditFrom(req, sess, action, target, extra)); },
    /* Una riga di registro con ruolo e persona scelti da chi la scrive: la usa
       la scrittura di un assistente esterno, dove chi l'ha chiesta è il nome
       dell'accesso e non l'atleta che ha confermato. */
    auditEntry: function (entry) { return audit(entry); },
    cleanRecipeInput: cleanRecipeInput,
    notify: function (to, text, meta) { return pushNotificationTo((meta && meta.kind) || 'message', to, text, meta); },
    athlete: function (id) {
      return (state.athletes || []).find(function (a) { return a.id === String(id || ''); }) || null;
    },
    fire: function (trigger, athlete) { return fireTrigger(trigger, athlete); },
    runComms: function (options) { return runComms(options); },
    /* Una voce della coda si consegna adesso: la usa la ripresa manuale di un
       invio fallito, senza aspettare il giro del lavoro periodico. */
    deliverQueue: function (entry) { return deliverQueueEntry(entry); },
    saveActivities: function (athlete, provider, activities) {
      return saveSyncedActivities(athlete, provider, activities);
    },
    revokeSessions: function (athleteId) {
      const removed = [];
      sessions.forEach(function (row, hash) {
        if (row.role === 'atleta' && row.athleteId === athleteId) removed.push(hash);
      });
      removed.forEach(function (hash) { sessions.delete(hash); });
      syncSessionsToState();
      return removed.length;
    }
  };
}

/* ---------------- salvataggio per differenza ---------------- */
/* Un salvataggio del coach non riscrive tutto l'archivio ma solo le voci
   cambiate: con due persone che lavorano insieme non si sovrascrive il resto, e
   il costo del salvataggio non cresce con tutta la storia dell'archivio. */

/* JSON canonico e unione delle voci: in statepatch.js (logica pura, testata). */

/* Le collezioni che il client può cambiare; il resto (sessioni, inviti,
   notifiche, credenziali) è di sola competenza del server. */
const PATCH_COLLECTIONS = ['athletes', 'schemes', 'foods', 'savedStudies', 'groups', 'recipes', 'racePlans'];

/* Le stesse regole del salvataggio intero: ciò che nasce dagli endpoint
   dedicati (note, check-in, salute, token) resta quello del server. */
function preserveAthlete(a, p, sess) {
  ['userFeedback', 'foodFavorites', 'raceStrategies', 'weeklyReviews', 'weeklyCoachNotes', 'diaryOps', 'fuelTrials', 'planRequests', 'planHistory'].forEach(function (key) { a[key] = Array.isArray(p[key]) ? p[key] : []; });
  a.coachingIntro = p.coachingIntro || '';
  /* La memoria del coach nasce dalla rotta dedicata dello staff: un
     salvataggio stato la conserva com'è e non la inventa. */
  if (p.coachMemory && typeof p.coachMemory === 'object') a.coachMemory = JSON.parse(JSON.stringify(p.coachMemory));
  else delete a.coachMemory;
  a.planRevision = Number(p.planRevision) || 0;
  a.notes = mergeList(a.notes, p.notes);
  a.log = mergeList(a.log, p.log);
  a.activities = Array.isArray(p.activities) ? p.activities : (a.activities || []);
  if (!a.weight && p.weight) a.weight = p.weight;
  a.foodLog = Array.isArray(p.foodLog) ? p.foodLog : (a.foodLog || []);
  a.hydration = Array.isArray(p.hydration) ? p.hydration : (a.hydration || []);
  a.achievements = Array.isArray(p.achievements) ? p.achievements : (a.achievements || []);
  if (p.streak) a.streak = p.streak;
  if (p.weightGoal) a.weightGoal = p.weightGoal;
  if (p.carbPeriodization) a.carbPeriodization = p.carbPeriodization;
  if (Array.isArray(p.tests)) a.tests = p.tests;
  if (Array.isArray(p.wellness)) a.wellness = p.wellness;
  if (Array.isArray(p.assignedRecipes)) a.assignedRecipes = p.assignedRecipes;
  if (Array.isArray(p.recipes)) a.recipes = p.recipes;
  ['metrics', 'bloodPanels', 'visits', 'injuries', 'attachments'].forEach(function (key) {
    a[key] = Array.isArray(p[key]) ? p[key] : [];
  });
  /* Le circonferenze stanno sul server solo quando ci sono: il salvataggio
     stato non le inventa e non allunga la risposta con un elenco vuoto. */
  if (Array.isArray(p.bodyMeasures) && p.bodyMeasures.length) a.bodyMeasures = p.bodyMeasures;
  else delete a.bodyMeasures;
  /* Il diario del ciclo nasce dalla rotta dedicata: il salvataggio stato lo
     conserva com'era e non aggiunge elenchi vuoti alla risposta. */
  if (Array.isArray(p.cycleLog) && p.cycleLog.length) a.cycleLog = p.cycleLog;
  else delete a.cycleLog;
  /* Attrezzatura e associazioni alle attività nascono dalle rotte dedicate:
     il salvataggio stato le conserva com'erano e non aggiunge campi vuoti. */
  if (Array.isArray(p.equipment) && p.equipment.length) a.equipment = p.equipment;
  else delete a.equipment;
  if (p.equipmentAssignments && typeof p.equipmentAssignments === 'object' &&
      !Array.isArray(p.equipmentAssignments) && Object.keys(p.equipmentAssignments).length) {
    a.equipmentAssignments = JSON.parse(JSON.stringify(p.equipmentAssignments));
  } else delete a.equipmentAssignments;
  /* I segmenti personali nascono dalla rotta dedicata dell'atleta: un
     salvataggio stato li conserva com'erano e non aggiunge elenchi vuoti. */
  if (Array.isArray(p.segments) && p.segments.length) a.segments = p.segments;
  else delete a.segments;
  /* SEC-04: campi classificati preservati se il ruolo non può scriverli;
     omissione/null non cancella dieta, carico, macro o salute. */
  const separation = settings().separationOfDuties;
  if (separation && sess && !access.canWriteNutrition(sess.role, separation)) {
    ['week','restrictions','supplements','overrides','assignedRecipes','recipes'].forEach(function(k){ a[k]=Array.isArray(p[k])?p[k]:(k==='overrides'?(p[k]||{}):[]); });
    ['base','nutritionMode','allergens','macroMode','macroP','macroC','macroF'].forEach(function(k){ if(p[k]===undefined) delete a[k]; else a[k]=p[k]; });
  }
  if (separation && sess && !access.canWriteTraining(sess.role, separation)) {
    a.dayLoad = Array.isArray(p.dayLoad) ? p.dayLoad : [];
    ['weightGoal','carbPeriodization'].forEach(function(k){ if(p[k]===undefined) delete a[k]; else a[k]=p[k]; });
  }
  if (p.notify && typeof p.notify === 'object') a.notify = p.notify;
  /* Il promemoria di idratazione nasce dalla rotta dedicata dell'atleta: un
     salvataggio stato lo conserva com'è e non lo inventa. */
  if (p.hydrationReminder && typeof p.hydrationReminder === 'object') a.hydrationReminder = engagementBook.normalizeHydration(p.hydrationReminder);
  else delete a.hydrationReminder;
  /* SEC-08/09: proprietà, contatti, consensi e collegamenti nascono solo da
     endpoint dedicati. Un salvataggio stato (patch o documento intero) non li
     crea, non li cancella e non li sostituisce. */
  a.coachId = sess && sess.role === 'admin' && a.coachId !== undefined ? String(a.coachId || '') : String(p.coachId || '');
  a.contact = p.contact && typeof p.contact === 'object' ? JSON.parse(JSON.stringify(p.contact)) : channels.normalizeContact({}, channels.DEFAULT_CONTACT);
  a.consents = Array.isArray(p.consents) ? JSON.parse(JSON.stringify(p.consents)) : [];
  a.integrations = p.integrations && typeof p.integrations === 'object' ? JSON.parse(JSON.stringify(p.integrations)) : {};
  a.nutrition = p.nutrition && typeof p.nutrition === 'object' ? JSON.parse(JSON.stringify(p.nutrition)) : {};
  if (p.oauth1 && typeof p.oauth1 === 'object') a.oauth1 = JSON.parse(JSON.stringify(p.oauth1));
  else delete a.oauth1;
}
function sanitizeNewAthlete(a, sess) {
  if (!a || typeof a !== 'object') return a;
  const coachRow = sess && sess.role === 'coach' && !sess.staffId ? coachAccount() : null;
  a.coachId = sess && (sess.role === 'coach' || sess.role === 'nutricoach') ? String(sess.staffId || (coachRow && coachRow.id) || '') : '';
  a.contact = channels.normalizeContact({}, channels.DEFAULT_CONTACT);
  a.consents = [];
  a.integrations = {};
  a.nutrition = {};
  delete a.oauth1;
  /* SEC-04/05/06: un atleta nuovo via stato non nasce con gara approvata,
     decisione, salute, test o storico server-owned già scritti. */
  ['raceStrategies','weeklyReviews','weeklyCoachNotes','metrics','bloodPanels','visits','injuries','attachments','tests','wellness','userFeedback','foodFavorites','diaryOps','fuelTrials','planRequests','planHistory','notes','log','activities','foodLog','hydration','achievements'].forEach(function(k){ a[k]=[]; });
  delete a.bodyMeasures;
  delete a.cycleLog;
  delete a.equipment;
  delete a.equipmentAssignments;
  delete a.segments;
  delete a.coachingIntro; delete a.planRevision; delete a.streak; delete a.notify; delete a.hydrationReminder; delete a.coachMemory;
  const separation = settings().separationOfDuties;
  if (separation && sess && !access.canWriteNutrition(sess.role, separation)) {
    ['week','restrictions','supplements','assignedRecipes','recipes'].forEach(function(k){ a[k]=[]; });
    a.overrides={}; ['base','nutritionMode','allergens','macroMode','macroP','macroC','macroF'].forEach(function(k){ delete a[k]; });
  }
  if (separation && sess && !access.canWriteTraining(sess.role, separation)) {
    a.dayLoad=[]; delete a.weightGoal; delete a.carbPeriodization;
  }
  return a;
}

function cleanupRemovedAthletes(previous) {
  for (const athlete of previous || []) if (!state.athletes.some(a => a.id === athlete.id)) {
    attachmentDeletes.enqueue(state, athlete.attachments || []);
    revokeAccountSessions('atleta', athlete.id);
    /* Le bozze da condivisione di un atleta eliminato non hanno più padrone. */
    state.shareDrafts = (Array.isArray(state.shareDrafts) ? state.shareDrafts : [])
      .filter(function (row) { return !row || row.athleteId !== athlete.id; });
    /* Anche le condivisioni in sola lettura dei progressi spariscono con lui. */
    state.progressShares = (Array.isArray(state.progressShares) ? state.progressShares : [])
      .filter(function (row) { return !row || row.athleteId !== athlete.id; });
    /* Le richieste di assistenza dell’atleta spariscono con lui. */
    supportBook.removeForAthlete(state, athlete.id);
    /* Gli accessi per assistenti, le loro richieste e i codici OAuth seguono l'atleta. */
    state.assistantAccesses = (Array.isArray(state.assistantAccesses) ? state.assistantAccesses : [])
      .filter(function (row) { return !row || row.athleteId !== athlete.id; });
    state.assistantRequests = (Array.isArray(state.assistantRequests) ? state.assistantRequests : [])
      .filter(function (row) { return !row || row.athleteId !== athlete.id; });
    ['mcpAuthRequests', 'mcpAuthCodes'].forEach(function (key) {
      if (Array.isArray(state[key])) state[key] = state[key].filter(function (row) { return !row || row.athleteId !== athlete.id; });
    });
    if (Array.isArray(state.idempotency)) {
      state.idempotency = state.idempotency.filter(function (row) { return !row || row.athleteId !== athlete.id; });
    }
  }
}

/* Quali atleti un invio toglie: il formato a voci cambiate lo dice con `remove`,
   il formato intero consegna l'elenco completo, e chi non compare è eliminato. */
function removesAthletes(body) {
  const cols = body && body.collections;
  if (cols && typeof cols === 'object') {
    return Array.isArray(cols.athletes && cols.athletes.remove) && cols.athletes.remove.length > 0;
  }
  if (!Array.isArray(body && body.athletes)) return false;
  const incoming = new Set(body.athletes.map(function (a) { return a && a.id; }));
  return (state.athletes || []).some(function (a) { return a && !incoming.has(a.id); });
}

function stateWriteGuard(sess, athleteItems, racePlans) {
  const separation = settings().separationOfDuties;
  if (separation && !access.canWriteNutrition(sess.role, separation)) {
    const healthFields = ['metrics', 'bodyMeasures', 'cycleLog', 'bloodPanels', 'visits', 'injuries', 'attachments'];
    const changedHealth = (athleteItems || []).some(function (item) {
      if (!item) return false;
      const previous = (state.athletes || []).find(function (a) { return a && String(a.id) === String(item.id); });
      if (!previous) return false;
      return healthFields.some(function (field) {
        return Array.isArray(item[field]) &&
          statePatchBook.canonical(item[field]) !== statePatchBook.canonical(Array.isArray(previous[field]) ? previous[field] : []);
      });
    });
    if (changedHealth) {
      return { code: 403, error: 'i dati di salute li modifica il nutrizionista', codeName: 'nutrition-role-required' };
    }
  }
  if (!access.canApproveRace(sess.role)) {
    const approves = (racePlans || []).some(function (plan) {
      if (!plan || plan.status !== 'approved') return false;
      const previous = (state.racePlans || []).find(function (row) { return row && String(row.id) === String(plan.id); });
      return !previous || previous.status !== 'approved' ||
        String(plan.approvedBy || '') !== String(previous.approvedBy || '') ||
        Number(plan.approvedAt || 0) !== Number(previous.approvedAt || 0);
    });
    if (approves) {
      return { code: 403, error: 'il piano gara lo approva il coach', codeName: 'race-approval-coach-required' };
    }
  }
  return null;
}

async function applyStatePatch(res, sess, req, body) {
  /* Separazione dei compiti, quando è accesa. Due metà, con la stessa regola:
     - la **dieta** (schemi, alimenti, ricette e la settimana alimentare di ogni
       giorno, `week`) la decide il nutrizionista;
     - l'**allenamento** (il carico di ogni giorno, `dayLoad`, obiettivo peso,
       periodizzazione) lo decide il coach.
     Il nutricoach decide entrambe. Spenta, ognuno fa il suo come prima: c'è una
     sola persona che copre entrambi i ruoli nel pilota. */
  if (settings().separationOfDuties) {
    const touched = Object.keys(body && body.collections && typeof body.collections === 'object' ? body.collections : {});
    const nutritionCollections = ['schemes', 'foods', 'recipes'];
    const wantsNutrition = touched.some(function (name) { return nutritionCollections.indexOf(name) >= 0; });
    if (wantsNutrition && !access.isNutritionist(sess.role)) {
      return sendJson(res, 403, {
        error: 'la nutrizione la modifica il nutrizionista: questo coach non può',
        code: 'nutrition-role-required'
      });
    }
    /* La dieta di un giorno (`week`) è nutrizione; il carico di quel giorno
       (`dayLoad`) è allenamento. Il confronto è con la copia che il client ha
       letto (`base`), non con l'archivio: chi salva la dieta non viene fermato
       perché nel frattempo un'altra persona ha cambiato il carico. */
    const athleteUpserts = body && body.collections && body.collections.athletes &&
      Array.isArray(body.collections.athletes.upsert) ? body.collections.athletes.upsert : [];
    const findPrevious = function (item) {
      return (state.athletes || []).find(function (a) { return a && String(a.id) === String(item.id); }) || null;
    };
    /* La voce com'era quando il client l'ha letta: `base` se c'è, altrimenti
       l'archivio. `null` per una voce nuova (nessun divieto). */
    const referenceOf = function (row, item) {
      if (row && row.base && typeof row.base === 'object') return row.base;
      return findPrevious(item);
    };
    const changedList = function (item, reference, field) {
      if (!Array.isArray(item[field])) return Array.isArray(reference[field]) && reference[field].length > 0;
      return statePatchBook.canonical(item[field]) !==
        statePatchBook.canonical(Array.isArray(reference[field]) ? reference[field] : []);
    };
    const changedScalar = function (item, reference, field) {
      return statePatchBook.canonical(item[field] === undefined ? null : item[field]) !==
        statePatchBook.canonical(reference[field] === undefined ? null : reference[field]);
    };
    const touchedBy = function (check) {
      return athleteUpserts.some(function (row) {
        const item = row && row.item && typeof row.item === 'object' ? row.item : null;
        const reference = item ? referenceOf(row, item) : null;
        return !!reference && check(item, reference);
      });
    };
    const changedDiet = touchedBy(function (item, reference) {
      return ['week','restrictions','supplements'].some(function(f){ return changedList(item, reference, f); }) ||
        ['base', 'nutritionMode', 'allergens','macroMode','macroP','macroC','macroF','overrides'].some(function (field) { return changedScalar(item, reference, field); });
    });
    const changedLoad = touchedBy(function (item, reference) {
      return changedList(item, reference, 'dayLoad') || ['weightGoal','carbPeriodization'].some(function(f){ return changedScalar(item, reference, f); });
    });
    if (changedDiet && !access.isNutritionist(sess.role)) {
      return sendJson(res, 403, {
        error: 'la dieta la decide il nutrizionista: questa persona non può cambiarla',
        code: 'nutrition-role-required'
      });
    }
    if (changedLoad && !access.isCoachRole(sess.role)) {
      return sendJson(res, 403, {
        error: 'il carico di allenamento lo decide il coach: questa persona non può cambiarlo',
        code: 'training-role-required'
      });
    }
  }
  /* La proprietà dell'atleta non si cambia da fuori: un coach non si prende (e
     non molla) l'atleta di un altro cambiando `coachId` nell'archivio.
     L'amministratore assegna; un atleta nuovo non ha un proprietario. */
  if (sess.role !== 'admin') {
    const ownedUpserts = body && body.collections && body.collections.athletes &&
      Array.isArray(body.collections.athletes.upsert) ? body.collections.athletes.upsert : [];
    const ownStaffId = String(sess.staffId || '');
    const steals = ownedUpserts.some(function (row) {
      const item = row && row.item && typeof row.item === 'object' ? row.item : null;
      if (!item || item.coachId === undefined) return false;
      const reference = row.base && typeof row.base === 'object' ? row.base
        : (state.athletes || []).find(function (a) { return a && String(a.id) === String(item.id); }) || null;
      if (!reference) return false;
      const before = String(reference.coachId || '');
      const after = String(item.coachId || '');
      return after !== before && before !== ownStaffId;
    });
    if (steals) {
      return sendJson(res, 403, { error: 'questo atleta è di un altro coach', code: 'athletes-own-coach' });
    }
  }
  /* Eliminare un atleta non è nutrizione e non dipende dalla separazione dei
     compiti: il nutrizionista ha gli atleti in sola lettura, quindi non li toglie
     mai. Il divieto vale per entrambi i formati che il client può mandare. */
  if (!access.can(sess.role, 'athletes:write') && removesAthletes(body)) {
    return sendJson(res, 403, {
      error: 'eliminare un atleta spetta al coach o all’amministratore',
      code: 'athletes-role-required'
    });
  }
  const patchAthletes = body && body.collections && body.collections.athletes &&
    Array.isArray(body.collections.athletes.upsert)
    ? body.collections.athletes.upsert.map(function (row) { return row && row.item; }).filter(Boolean) : [];
  const patchRacePlans = body && body.collections && body.collections.racePlans &&
    Array.isArray(body.collections.racePlans.upsert)
    ? body.collections.racePlans.upsert.map(function (row) { return row && row.item; }).filter(Boolean) : [];
  const patchGuard = stateWriteGuard(sess, patchAthletes, patchRacePlans);
  if (patchGuard) return sendJson(res, patchGuard.code, { error: patchGuard.error, code: patchGuard.codeName });
  /* L'unione è in statepatch.js: logica pura, provata dai test. Qui si
     applicano le regole di conservazione del server e si salva. */
  const beforeWrite = JSON.parse(JSON.stringify(state));
  const beforeSessions = [...sessions.entries()];
  const merged = statePatchBook.merge(state, body.collections, {
    collections: PATCH_COLLECTIONS,
    prepare: function (item, name, previous) {
      /* Un'evidenza PubMed si ripulisce prima di entrare nell'archivio: PMID,
         testi limitati e collegamenti ai soli contesti noti. */
      if (name === 'savedStudies') {
        const clean = evidenceBook.cleanStudy(item);
        if (clean) {
          Object.keys(item).forEach(function (key) { delete item[key]; });
          Object.assign(item, clean);
        }
        return;
      }
      if (name !== 'athletes') return;
      if (previous) preserveAthlete(item, previous, sess);
      else sanitizeNewAthlete(item, sess);
    }
  });
  PATCH_COLLECTIONS.forEach(function (name) {
    if (Array.isArray(merged.collections[name])) state[name] = merged.collections[name];
  });
  /* Un gruppo tolto porta via le sue programmazioni: nessun messaggio
     invisibile che non si può annullare. */
  pruneScheduledNotifs();

  if (Array.isArray(body.removedFoodIds)) {
    state.removedFoodIds = Array.from(new Set(
      (Array.isArray(state.removedFoodIds) ? state.removedFoodIds : []).concat(body.removedFoodIds)
    )).slice(0, 5000);
    ensureFoodCatalog();
  }
  pruneChallenges();
  pruneProgressShares();
  /* Gli inviti di atleti eliminati non servono più. */
  state.invites = (state.invites || []).filter(function (invite) {
    return invite && state.athletes.some(function (a) { return a.id === invite.athleteId; });
  });
  state.schemaVersion = CURRENT_SCHEMA_VERSION;
  state.updatedAt = Date.now();
  /* Un client che ha perso un accesso non ne fa nascere una password che
     nessuno conosce: l'accesso si ricrea senza, e chi lo legge lo vede. */
  state.auth = rebuildAuth(state.auth || {}, state.athletes, { recover: true });
  cleanupRemovedAthletes(beforeWrite.athletes);
  if (!(await persist())) { state = beforeWrite; restoreSessionMap(beforeSessions); return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' }); }
  await attachmentDeletes.drain(state, persist);
  sendJson(res, 200, {
    ok: true,
    updatedAt: state.updatedAt,
    applied: merged.applied,
    conflicts: merged.conflicts,
    auth: security.publicAuth(state.auth),
    foods: state.foods,
    athletes: sanitizeStateForClient({ athletes: state.athletes }).athletes,
    /* Le citazioni come sono rimaste sul server: dopo un conflitto il client
       adotta queste, invece di tenere un collegamento che non è stato salvato. */
    savedStudies: state.savedStudies || []
  });
  return true;
}

/* ---------------- API ---------------- */
async function api(req, res, pathname, searchParams) {
  const sess = sessionOf(req);

  /* SEC-03: manutenzione e MFA obbligatoria prima di ogni scrittura con
     sessione, ovunque stia nel dispatcher (eccezioni in GATE_EXEMPT_EXACT/PREFIXES).
     Le letture restano al controllo più sotto, come prima. */
  const readGateExempt = ['/api/session','/api/login-info','/api/terms','/api/logout'].indexOf(pathname) >= 0 || pathname.indexOf('/api/security/mfa') === 0;
  if (sess && pathname.indexOf('/api/') === 0 && !readGateExempt && !gateExempt(pathname)) {
    const blockedWrite = protectedWriteBlock(sess, pathname);
    if (blockedWrite) {
      return sendJson(res, blockedWrite.code, {
        error: blockedWrite.error,
        ...(blockedWrite.codeName ? { code: blockedWrite.codeName } : {})
      });
    }
  }

  if (pathname === '/api/session' && req.method === 'GET') {
    return sendJson(res, 200, sessionInfo(sess));
  }

  /* ==================== webhook Strava ==================== */
  /* Strava chiama senza sessione: la richiesta si autentica con il token di
     verifica e la risposta parte entro due secondi, perché Strava chiude la
     connessione se aspetta. Gli eventi che non toccano il diario si ignorano. */
  if (pathname === '/api/strava/webhook' && req.method === 'GET') {
    const verify = integrations.stravaWebhookVerify(
      (searchParams && searchParams.toString()) || '',
      process.env.STRAVA_WEBHOOK_VERIFY_TOKEN
    );
    if (!verify.ok) return sendJson(res, 403, { error: verify.error });
    return sendJson(res, 200, { 'hub.challenge': verify.challenge });
  }

  if (pathname === '/api/strava/webhook' && req.method === 'POST') {
    const body = (await bodyJson(req)) || {};
    const event = integrations.stravaEventOf(body);
    if (!event.handle) return sendJson(res, 200, { ok: true, ignored: event.reason });
    /* Archivio non pronto: meglio dirlo a Strava (che riproverà) che fingere di
       aver messo in coda un evento che nessuno leggerà. */
    if (!storageReady) return sendJson(res, 503, { error: 'archivio in caricamento, riprova tra poco' });
    /* La risposta parte adesso e il lavoro avviene dopo: Strava non aspetta il
       fornitore, e un errore si scrive solo nel registro. L'accesso tolto
       dall'atleta si guarda anche se l'integrazione risulta già chiusa. */
    if (event.action === 'disconnect') {
      setImmediate(function () {
        removeStravaAccess(event.ownerId, event.objectId).catch(function () { /* la sincronizzazione periodica riproverà il 401 */ });
      });
      return sendJson(res, 202, { ok: true, queued: true });
    }
    const target = state.athletes.find(function (a) {
      const strava = a && a.integrations && a.integrations.strava;
      return strava && strava.connected && String(strava.athleteId || '') === event.ownerId;
    }) || null;
    if (!target) return sendJson(res, 200, { ok: true, ignored: 'nessun atleta collegato' });
    setImmediate(function () {
      if (event.action === 'delete') {
        removeStravaActivity(target, event.objectId).catch(function () { /* già tolta o da ritentare */ });
        return;
      }
      fetchStravaActivitiesFor(target)
        .then(function (activities) { return saveSyncedActivities(target, 'strava', activities); })
        .then(function (result) {
          state.updatedAt = Date.now();
          return persist().then(function () {
            if (result && result.added) {
              audit({ role: 'sistema', user: 'strava-webhook', action: 'strava.webhook', target: target.id, ok: true, meta: { added: result.added } });
            }
          });
        })
        .catch(function () { /* la sincronizzazione periodica riproverà */ });
    });
    return sendJson(res, 202, { ok: true, queued: true });
  }

  /* Le condizioni si accettano con un consenso esplicito: la schermata compare
     al primo accesso di ogni utente (e a ogni nuova versione). */
  if (pathname === '/api/terms/accept' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    if (body.accept !== true) return sendJson(res, 400, { error: 'serve un consenso esplicito' });
    const role = sess.role === 'atleta' ? 'atleta' : sess.role;
    const item = recordTermsAcceptance(role, sess.athleteId, req);
    /* Accettare le condizioni include il consenso al trattamento dei dati
       sanitari: resta registrato con versione e data, e si può revocare. */
    if (role === 'atleta') {
      const athlete = (state.athletes || []).find(function (a) { return a.id === sess.athleteId; });
      if (athlete) privacyBook.recordConsent(state, { athlete: athlete, subject: sess.athleteId, granted: true, ip: clientIp(req), at: Date.now() });
    }
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    audit(auditFrom(req, sess, 'terms.accept', role === 'atleta' ? sess.athleteId : role, { version: TERMS_VERSION }));
    return sendJson(res, 200, { ok: true, version: item.version, at: item.at });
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
    /* Spazi in coda capitano con il copia-incolla e con il suggerimento del
       telefono: si riprova con la versione senza spazi, senza rinunciare al
       confronto esatto. */
    const bare = pass.trim();
    const passOk = function (check) {
      return check(pass) || (bare !== pass && check(bare));
    };
    let found = null;

    /* Amministratore del sito: utente dedicato, password mai esposta. */
    if (user.toLowerCase() === ADMIN_USER.toLowerCase() && passOk(checkAdminPass)) {
      found = { role: 'admin' };
    } else if (user.toLowerCase() === COACH_USER.toLowerCase() && passOk(checkCoachPass)) {
      const coachRow = coachAccount();
      /* SEC-01: l'accesso storico è la riga staff: ruolo corrente e staffId,
         come la passkey; demozione/disattivazione valgono anche qui. */
      found = coachRow ? { role: coachRow.role, staffId: coachRow.id, userName: coachRow.user } : { role: 'coach' };
      if (coachRow) staffBook.markLogin(coachRow, Date.now());
    } else {
      /* Account staff personali: il registro dice chi ha fatto cosa e
         togliere l'accesso a una persona non cambia le password degli altri. */
      const staff = staffBook.find(state.staff, user);
      if (staff && !staff.disabled && passOk(function (candidate) { return staffBook.verify(staff, candidate); })) {
        found = { role: staff.role, staffId: staff.id, userName: staff.user };
        staffBook.markLogin(staff, Date.now());
      } else {
        const ids = Object.keys(state.auth || {});
        for (let i = 0; i < ids.length; i += 1) {
          const e = state.auth[ids[i]];
          if (e.user.toLowerCase() === user.toLowerCase() && verifyPass(pass, e.password)) {
            found = { role: 'atleta', athleteId: ids[i] };
            break;
          }
        }
      }
    }

    if (!found) {
      noteLoginFailure(req);
      audit(auditFrom(req, null, 'login', user, { ok: false, meta: { motivo: 'credenziali non valide' } }));
      return sendJson(res, 401, { error: 'Credenziali non valide' });
    }
    const mfaKey = found.staffId ? 'staff:' + found.staffId : found.role;
    const mfaRecord = state.mfa && state.mfa[mfaKey];
    let verifiedMfa = null;
    if (mfaRecord && found.role !== 'atleta') {
      verifiedMfa = security.verifyMfa(mfaRecord, body.otp, process.env);
      if (!verifiedMfa.ok) {
        if (body.otp) noteLoginFailure(req);
        return sendJson(res, 401, { error: 'Inserisci un codice dell’autenticatore o di recupero valido', mfaRequired: true });
      }
      if (!storageReady) return sendJson(res, 503, { error: 'archivio non pronto: verifica a due fattori temporaneamente non disponibile' });
      state.mfa[mfaKey] = verifiedMfa.next;
      if (!(await persist())) { state.mfa[mfaKey] = mfaRecord; return sendJson(res, 503, { error: 'verifica non salvata: riprova' }); }
    }
    clearLoginFailures(req);
    const blocked = storageBlocker();
    if (blocked) {
      /* L'amministratore entra lo stesso: serve a vedere e correggere la causa. */
      if (found.role !== 'admin') return sendJson(res, 503, { error: blocked });
    }

    /* Sessione, cookie e registro stanno in una funzione sola: la usano sia la
       password sia la passkey, così le due strade non divergono. */
    return startSession(req, res, found);
  }

  /* Rotte pubbliche (licenza, ping, condizioni d'uso, colori): stanno in
     routes/public.js, così si legge in un file cosa risponde senza sessione.
     Nessuna di queste tocca l'archivio: il contesto qui non ha sessione. */
  if (await publicRoutes.handle(routeContext(req, res, null, pathname, searchParams))) return true;

  /* Server MCP per assistenti e partner: si autentica con il token
     dell'accesso (`Authorization: Bearer`), non con la sessione, come
     `/api/ingest`. Resta fuori dalla manutenzione e dal controllo CSRF:
     l'autorizzazione la porta l'header, non il cookie. */
  if (await assistantRoutes.publicHandle(routeContext(req, res, null, pathname, searchParams))) return true;

  /* ==================== webhook di ingresso ==================== */
  /* Telegram: collega un account con /start CODICE e accetta i messaggi degli
     atleti già collegati. Con un servizio che dorme quando è inattivo il
     polling non riceve nulla, il webhook sì. */
  if (pathname === '/api/channels/telegram/webhook' && req.method === 'POST') {
    if (String(req.headers['x-telegram-bot-api-secret-token'] || '') !== TELEGRAM_WEBHOOK_SECRET) {
      return sendJson(res, 403, { ok: false });
    }
    const update = await bodyJson(req);
    const parsed = channels.parseTelegramUpdate(update);
    if (!parsed) return sendJson(res, 200, { ok: true });
    /* Lo stesso aggiornamento ritentato da Telegram non si applica due volte:
       un messaggio o un collegamento ripetuto resterebbe nel thread. */
    if (telegramUpdateSeen(parsed.updateId)) return sendJson(res, 200, { ok: true, duplicate: true });

    if (parsed.code) {
      /* In un gruppo il codice lo vedono tutti i membri: l'account si collega
         solo da una chat privata. */
      if (!parsed.isPrivate) {
        await refuseGroupStart(parsed.chatId);
        rememberTelegramUpdate(parsed.updateId);
        return sendJson(res, 200, { ok: true });
      }
      const owner = findContactByLinkCode(parsed.code);
      if (!owner) {
        try { await channels.deliver({ telegramChatId: parsed.chatId, pref: { telegram: true } }, 'Codice non valido o scaduto: generane uno nuovo dall’app.', { channels: ['telegram'] }); }
        catch (e) { /* nulla */ }
        rememberTelegramUpdate(parsed.updateId);
        return sendJson(res, 200, { ok: true });
      }
      /* La conferma arriva solo dopo il salvataggio: se l'archivio non
         scrive, dire «collegato» sarebbe una promessa vuota. */
      const previous = {
        telegramChatId: owner.contact.telegramChatId || '',
        telegramName: owner.contact.telegramName || '',
        pref: Object.assign({}, owner.contact.pref),
        linkCode: owner.contact.linkCode || '',
        linkCodeExpiresAt: Number(owner.contact.linkCodeExpiresAt) || 0
      };
      owner.contact.telegramChatId = parsed.chatId;
      owner.contact.pref = Object.assign({}, owner.contact.pref, { telegram: true });
      owner.contact.linkCode = '';
      owner.contact.linkCodeExpiresAt = 0;
      /* Il nome segue la chat appena collegata: un collegamento rifatto con un
         altro account non deve mostrare il nome di quello di prima. */
      owner.contact.telegramName = parsed.name || '';
      rememberTelegramUpdate(parsed.updateId);
      state.updatedAt = Date.now();
      if (!(await persist())) {
        owner.contact.telegramChatId = previous.telegramChatId;
        owner.contact.telegramName = previous.telegramName;
        owner.contact.pref = previous.pref;
        owner.contact.linkCode = previous.linkCode;
        owner.contact.linkCodeExpiresAt = previous.linkCodeExpiresAt;
        forgetTelegramUpdate(parsed.updateId);
        try { await channels.deliver({ telegramChatId: parsed.chatId, pref: { telegram: true } }, 'Collegamento non salvato: riprova tra poco.', { channels: ['telegram'] }); }
        catch (e) { /* nulla */ }
        return sendJson(res, 503, { ok: false, error: 'salvataggio non riuscito' });
      }
      audit({ role: owner.role, user: owner.id, action: 'channels.telegram-link', target: owner.id, ok: true, ip: clientIp(req), meta: {} });
      try { await channels.deliver(owner.contact, 'Telegram collegato a Fuel Coach: da ora ricevi qui avvisi e messaggi del tuo coach.', { channels: ['telegram'] }); }
      catch (e) { /* nulla */ }
      return sendJson(res, 200, { ok: true });
    }

    /* Messaggio normale da un atleta collegato: entra nel thread con il coach.
       Solo da chat privata: il testo in un gruppo lo leggerebbero tutti i
       membri, e il gruppo non è di una sola persona. */
    if (parsed.chatId && parsed.text && parsed.isPrivate) {
      const sender = findAthleteByTelegramChat(parsed.chatId);
      if (sender) {
        sender.notes = Array.isArray(sender.notes) ? sender.notes : [];
        sender.notes.push({
          id: 'n_' + crypto.randomBytes(4).toString('hex'),
          date: today(),
          at: Date.now(),
          text: parsed.text.slice(0, 2000),
          author: 'atleta',
          via: 'telegram',
          vis: true
        });
        rememberTelegramUpdate(parsed.updateId);
        state.updatedAt = Date.now();
        await persist();
        void notifyCoachOfAthlete(sender, 'messaggio', parsed.text.slice(0, 200));
      }
    }
    return sendJson(res, 200, { ok: true });
  }

  /* WhatsApp Cloud API: verifica dell'indirizzo e messaggi in ingresso. */
  if (pathname === '/api/channels/whatsapp/webhook' && req.method === 'GET') {
    const conf = channels.config().whatsapp;
    const mode = String(searchParams.get('hub.mode') || '');
    const token = String(searchParams.get('hub.verify_token') || '');
    if (conf.verify && mode === 'subscribe' && token === conf.verify) {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(String(searchParams.get('hub.challenge') || ''));
    }
    return sendJson(res, 403, { ok: false });
  }

  if (pathname === '/api/channels/whatsapp/webhook' && req.method === 'POST') {
    const conf = channels.config().whatsapp;
    const appSecret = String(process.env.WHATSAPP_APP_SECRET || '');
    if (!conf.verify || !appSecret) return sendJson(res, 503, { ok: false });
    if (req.fcRawBody === undefined) await readBody(req);
    if (!validWhatsAppSignature(req.fcRawBody, req.headers['x-hub-signature-256'], appSecret)) {
      return sendJson(res, 403, { ok: false });
    }
    const payload = await bodyJson(req);
    const entries = (payload && Array.isArray(payload.entry)) ? payload.entry : [];
    entries.forEach(function (entry) {
      (entry.changes || []).forEach(function (change) {
        const messages = (change.value && change.value.messages) || [];
        messages.forEach(function (message) {
          if (!message || message.type !== 'text') return;
          const from = channels.normalizePhone(message.from);
          const text = String((message.text && message.text.body) || '').trim();
          if (!from || !text) return;
          const sender = state.athletes.find(function (a) {
            return a.contact && a.contact.whatsapp === from;
          });
          if (!sender) return;
          sender.notes = Array.isArray(sender.notes) ? sender.notes : [];
          sender.notes.push({
            id: 'n_' + crypto.randomBytes(4).toString('hex'),
            date: today(),
            at: Date.now(),
            text: text.slice(0, 2000),
            author: 'atleta',
            via: 'whatsapp',
            vis: true
          });
          state.updatedAt = Date.now();
          void notifyCoachOfAthlete(sender, 'messaggio', text.slice(0, 200));
        });
      });
    });
    if (entries.length) await persist();
    return sendJson(res, 200, { ok: true });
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
    const previousAdminPass = state.adminPass;
    const previousPasskeys = state.passkeys;
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'user', createdAt: Date.now() };
    revokePasskeysFor(['admin']);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.adminPass = previousAdminPass;
      state.passkeys = previousPasskeys;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit({ role: 'sistema', user: 'coach', action: 'admin-claim', target: 'admin', ok: true, ip: clientIp(req), meta: {} });
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/logout') {
    const sid = parseCookies(req).fc_sid;
    if (sid) dropSession(sid);
    const auth = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/i.exec(auth);
    if (m) dropSession(m[1].trim());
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
      coachPasswordFromEnv: coachCredentialSetBy() === 'env',
      coachPasswordGenerated: coachCredentialSetBy() === 'generated',
      coachPasswordIsInitial: coachCredentialSetBy() === 'initial',
      /* «Manca chi può allenare»: né l'accesso storico `coach` né un account
         personale con ruolo coach, con qualunque nome utente — `coach.demo` vale
         quanto `coach`. Eliminato l'accesso storico, l'installazione non è «da
         configurare» se un coach c'è. */
      needsSetup: !(hasCoachCredential() || staffBook.list(state && state.staff).some(function (row) {
        return row && !row.disabled && row.role === 'coach';
      })),
      /* Le password non vengono mai restituite: soltanto la modalità di
         inizializzazione, senza hash o credenziali, è visibile al client. */
      version: APP_VERSION,
      /* Diagnosi a colpo d'occhio: se l'archivio è più nuovo del codice che lo
         serve, qui si leggono i due numeri e cosa fare. */
      schemaVersion: state ? (Number(state.schemaVersion) || 0) : 0,
      serverSchemaVersion: CURRENT_SCHEMA_VERSION,
      archiveTooNew: archiveTooNew,
      theme: access.normalizeTheme(settings().theme),
      /* Anche i canali si leggono a colpo d'occhio: l'invio email è
         facoltativo, quindi qui si vede se è configurato e quali variabili
         mancano — senza mai mostrare la chiave. */
      email: (function () {
        try {
          const mail = mailer.config(emailEnv());
          return { provider: String(mail.name || ''), configured: !!mail.ready, missing: mail.missing || [] };
        } catch (e) { return { provider: 'resend', configured: false, missing: [] }; }
      })(),
      ready: storageReady,
      canWrite: !storageBlocker(),
      storage: USE_SUPABASE ? (remoteOffline ? 'offline' : 'supabase') : 'file',
      schemaMissing: schemaMissing,
      supabaseHost: SB_HOST,
      supabaseConfigError: SB_CONFIG_ERROR,
      supabaseSqlEditorUrl: SB_SQL_EDITOR_URL,
      supabaseError: lastRemoteError || '',
      storageError: storageError || ''
    });
  }

  /* ==================== Diario da servizi esterni ==================== */
  /* Endpoint pensato per le automazioni (Health Auto Export, script, IFTTT):
     l'atleta genera un token personale e lo usa come Bearer. Non usa la sessione
     del browser, così un'app sul telefono può inviare senza login. */
  if (pathname === '/api/ingest' && req.method === 'POST') {
    const header = String(req.headers.authorization || '');
    const match = /^Bearer\s+(.+)$/i.exec(header);
    const presented = match ? match[1].trim() : '';
    if (!presented) return sendJson(res, 401, { error: 'serve il token personale nell’header Authorization' });
    const digest = crypto.createHash('sha256').update(presented).digest('hex');
    const athlete = state.athletes.find(function (a) {
      return a.integrations && a.integrations.ingest && a.integrations.ingest.tokenHash === digest;
    });
    if (!athlete) return sendJson(res, 401, { error: 'token non valido: generane uno nuovo dall’app' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const headerKey = idempotencyBook.readKey(req.headers['idempotency-key']);
    const bodyRawKey = body && typeof body === 'object'
      ? (body.idempotencyKey !== undefined ? body.idempotencyKey : body.idempotency_key)
      : undefined;
    const bodyKey = idempotencyBook.readKey(bodyRawKey);
    if (headerKey.error) return sendJson(res, 400, { error: headerKey.error, code: 'idempotency-key-invalid' });
    if (bodyKey.error) return sendJson(res, 400, { error: bodyKey.error, code: 'idempotency-key-invalid' });
    if (headerKey.key && bodyKey.key && headerKey.key !== bodyKey.key) {
      return sendJson(res, 400, { error: 'chiave di idempotenza diversa tra header e corpo', code: 'idempotency-key-mismatch' });
    }
    const idemKey = headerKey.key || bodyKey.key;
    const cleanBody = Object.assign({}, body);
    delete cleanBody.idempotencyKey;
    delete cleanBody.idempotency_key;

    /* La normalizzazione delle voci esterne sta in ingest.js (puro, provato da
       test/ingest.test.js): qui si scrive nell'archivio e si salva. Le voci non
       valide si scartano e si contano, invece di far fallire l'invio. */
    const cleanedIntake = ingestBook.clean(cleanBody, { today: today() });
    const requestFingerprint = idempotencyBook.fingerprint({
      entries: cleanedIntake.entries,
      water: cleanedIntake.water,
      activities: cleanedIntake.activities
    });
    if (idemKey) {
      const seen = idempotencyBook.lookup(state, {
        scope: 'ingest', ownerId: athlete.id, key: idemKey, fingerprint: requestFingerprint, now: Date.now()
      });
      if (seen.status === 'conflict') {
        audit({
          role: 'atleta', user: athlete.id, action: 'ingest', target: athlete.id, ok: false, ip: clientIp(req),
          meta: { idempotency: idemKey, outcome: 'conflict' }
        });
        state.updatedAt = Date.now();
        try { await persist(); } catch (e) { /* la risposta resta il conflitto */ }
        return sendJson(res, 409, { error: 'chiave di idempotenza già usata con un contenuto diverso', code: 'idempotency-conflict' });
      }
      if (seen.status === 'matched') {
        const replay = seen.record.response && typeof seen.record.response === 'object'
          ? seen.record.response
          : { ok: true, entries: 0, water: 0, activities: 0 };
        audit({
          role: 'atleta', user: athlete.id, action: 'ingest', target: athlete.id, ok: true, ip: clientIp(req),
          meta: {
            entries: Number(replay.entries) || 0,
            water: Number(replay.water) || 0,
            activities: Number(replay.activities) || 0,
            idempotency: idemKey,
            outcome: 'replayed'
          }
        });
        state.updatedAt = Date.now();
        try { await persist(); } catch (e) { /* la risposta resta l’esito già registrato */ }
        return sendJson(res, 200, replay);
      }
    }
    athlete.foodLog = Array.isArray(athlete.foodLog) ? athlete.foodLog : [];
    cleanedIntake.entries.forEach(function (entry) {
      athlete.foodLog.push(Object.assign({
        id: 'ext_' + crypto.randomBytes(5).toString('hex'),
        loggedAt: Date.now()
      }, entry));
    });
    const added = cleanedIntake.entries.length;
    if (athlete.foodLog.length > ingestBook.MAX_ENTRIES) {
      athlete.foodLog = athlete.foodLog.slice(-ingestBook.MAX_ENTRIES);
    }

    athlete.hydration = Array.isArray(athlete.hydration) ? athlete.hydration : [];
    cleanedIntake.water.forEach(function (row) {
      athlete.hydration.push(Object.assign({
        id: 'h_' + crypto.randomBytes(4).toString('hex'),
        loggedAt: Date.now()
      }, row));
    });
    const waterAdded = cleanedIntake.water.length;
    if (athlete.hydration.length > ingestBook.MAX_WATER) {
      athlete.hydration = athlete.hydration.slice(-ingestBook.MAX_WATER);
    }

    let activityCount = 0;
    if (cleanedIntake.activities.length) {
      const merged = await saveSyncedActivities(athlete, 'ingest', cleanedIntake.activities);
      activityCount = merged.added;
    }

    const responseBody = { ok: true, entries: added, water: waterAdded, activities: activityCount };
    const beforeIdempotency = Array.isArray(state.idempotency) ? state.idempotency.slice() : null;
    if (idemKey) {
      idempotencyBook.remember(state, {
        scope: 'ingest', ownerId: athlete.id, athleteId: athlete.id, key: idemKey, fingerprint: requestFingerprint,
        outcome: 'ok', response: responseBody, now: Date.now()
      });
    }
    athlete.integrations.ingest.lastUsedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await persist())) {
      if (beforeIdempotency) state.idempotency = beforeIdempotency;
      else delete state.idempotency;
      return sendJson(res, 503, { error: 'dati ricevuti ma salvataggio non riuscito' });
    }
    audit({
      role: 'atleta', user: athlete.id, action: 'ingest', target: athlete.id, ok: true, ip: clientIp(req),
      meta: Object.assign({ entries: added, water: waterAdded, activities: activityCount, outcome: 'ok' }, idemKey ? { idempotency: idemKey } : {})
    });
    return sendJson(res, 200, responseBody);
  }

  /* Password dell'accesso coach «storico»: ognuno cambia la **propria**
     conoscendo quella attuale; l'amministratore può impostarla senza. Dal
     4.44.32 la password vive nella riga dello staff con l'utente `coach`, non in
     una credenziale a parte: chi la cambia qui cambia quel conto. */
  if (pathname === '/api/coach-password' && req.method === 'POST') {
    /* La password è quella dell'accesso `coach`: la cambia il coach stesso, o
       l'amministratore senza conoscerla. Il nutrizionista e il nutricoach non la
       toccano, nemmeno conoscendola: chi entra per la dieta non deve poter
       chiudere fuori chi allena. */
    if (sess && sess.role !== 'admin' && sess.role !== 'coach') {
      return sendJson(res, 403, {
        error: 'la password del coach la cambia il coach o l’amministratore',
        code: 'coach-password-role-required'
      });
    }
    /* Senza sessione si imposta la password soltanto su un'installazione ancora
       da configurare. Con l'amministratore già attivo, un account coach eliminato
       dal pannello non deve potersi ricreare da fuori: la password la assegna
       l'amministratore dal pannello Staff. */
    const configured = !!(hasCoachCredential() || (state && state.adminPass));
    if (!sess && configured) return sendJson(res, 401, { error: 'Accesso richiesto' });
    await checkRemoteNow();
    const blocked = storageBlocker();
    if (blocked) return sendJson(res, 503, { error: blocked });
    const body = await bodyJson(req);
    const fresh = String((body && body.newPass) || '');
    if (fresh.length < 6) return sendJson(res, 400, { error: 'la password deve avere almeno 6 caratteri' });
    /* L'amministratore assegna senza la vecchia; chi cambia la propria la deve
       conoscere: è la differenza fra «impostata dal titolare» e «rubata». */
    const asAdmin = !!(sess && sess.role === 'admin');
    if (hasCoachCredential() && !asAdmin && !checkCoachPass(String((body && body.oldPass) || ''))) {
      return sendJson(res, 403, { error: 'password attuale non valida' });
    }
    const previousSessions = revokeAccountSessions('coach');
    const previousPasskeys = state.passkeys;
    const written = setCoachPassword(fresh, 'user');
    revokeStaffSessions(written.row.id);
    revokePasskeysFor(['coach', 'staff:' + written.row.id]);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      written.undo();
      state.passkeys = previousPasskeys;
      restoreSessionMap(previousSessions);
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'coach-password', 'coach'));
    return sendJson(res, 200, { ok: true });
  }

  /* Ogni persona dello staff con un account personale cambia la **propria**
     password conoscendo quella attuale; l'amministratore le assegna dal pannello
     Staff (senza conoscerla). Il cambio chiude le sessioni di quella persona:
     si rientra con la password nuova. */
  if (pathname === '/api/me/password' && req.method === 'POST') {
    if (!sess || !access.isStaff(sess.role)) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!sess.staffId) return sendJson(res, 409, { error: 'questo accesso non ha un account personale: la password la imposta l’amministratore' });
    if (!storageReady || storageBlocker()) return sendJson(res, 503, { error: 'archivio non pronto' });
    const body = await bodyJson(req);
    const row = staffBook.byId(state.staff, sess.staffId);
    if (!row) return sendJson(res, 404, { error: 'account non trovato' });
    if (!row || !staffBook.verify(row, String((body && body.oldPass) || ''))) {
      return sendJson(res, 403, { error: 'password attuale non valida' });
    }
    const fresh = String((body && body.newPass) || '');
    if (fresh.length < 10) return sendJson(res, 400, { error: 'la nuova password deve avere almeno 10 caratteri' });
    const previous = row.password;
    const previousPasskeys = state.passkeys;
    row.password = access.makePassword(fresh);
    row.passwordSetBy = 'user';
    revokePasskeysFor(passkeyTargetsForStaff(row.id));
    state.updatedAt = Date.now();
    if (!(await persist())) {
      row.password = previous;
      state.passkeys = previousPasskeys;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    revokeStaffSessions(row.id);
    audit(auditFrom(req, sess, 'staff-password', row.id, { role: row.role }));
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== inviti agli atleti (pubblici) ==================== */
  /* L'atleta apre il link ricevuto dal coach e sceglie la password. Il token è
     monouso, scade e nell'archivio ne resta solo l'impronta. */
  if (pathname.indexOf('/api/invite/') === 0 && !/^\/api\/invites/.test(pathname)) {
    let token = '';
    try { token = decodeURIComponent(pathname.slice('/api/invite/'.length)); }
    catch (e) { return sendJson(res, 404, { error: 'invito non valido, scaduto o già usato' }); }
    token = token.slice(0, 200);
    const invite = inviteBook.findByToken(state.invites, token);
    if (!invite) return sendJson(res, 404, { error: 'invito non valido, scaduto o già usato' });
    const athlete = state.athletes.find(function (x) { return x.id === invite.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non disponibile' });

    if (req.method === 'GET') {
      const cred = (state.auth || {})[invite.athleteId];
      /* `create` vuol dire che la persona non ha ancora una password: la pagina
         del link chiede anche il nome, così completa il profilo. Il tipo scritto
         nell'invito vale più del resto: dopo un riavvio l'accesso non cambia
         tipo, e un link vecchio senza tipo si legge dalla password. */
      const kind = invite.kind === 'create' ? 'create'
        : invite.kind === 'password' ? 'password'
          : (cred && cred.password ? 'password' : 'create');
      return sendJson(res, 200, {
        athleteName: athlete.name,
        user: (cred && cred.user) || invite.user || '',
        kind: kind,
        newProfile: kind === 'create',
        createdBy: invite.createdBy || 'coach',
        expiresAt: invite.expiresAt
      });
    }

    if (req.method === 'POST') {
      /* SEC-03: scegliere la password è una scrittura protetta anche senza
         sessione: in manutenzione la fa solo l'amministratore. */
      const maintenanceBlock = protectedWriteBlock(sess, pathname);
      if (maintenanceBlock && maintenanceBlock.code === 503) {
        return sendJson(res, 503, { error: maintenanceBlock.error });
      }
      if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
      const blocked = storageBlocker();
      if (blocked) return sendJson(res, 503, { error: blocked });
      const body = (await bodyJson(req)) || {};
      const pass = String(body.password || '');
      /* SEC-02: il token è monouso anche con due richieste in parallelo: dopo
         la lettura del corpo si ricontrolla che nessuno lo abbia già usato,
         revocato o fatto scadere nel frattempo. */
      if (inviteBook.statusOf(invite) !== 'valid') {
        return sendJson(res, 404, { error: 'invito non valido, scaduto o già usato' });
      }
      invite.attempts = (Number(invite.attempts) || 0) + 1;
      if (invite.attempts > inviteBook.MAX_ATTEMPTS) {
        invite.revokedAt = Date.now();
        await persist();
        return sendJson(res, 429, { error: 'troppi tentativi: chiedi un nuovo invito allo staff' });
      }
      if (pass.length < 8 || pass.length > 64) {
        return sendJson(res, 400, { error: 'la password deve avere tra 8 e 64 caratteri' });
      }
      /* Il nome lo raccoglie solo il link che crea il profilo: un link di sola
         password non rinomina l'atleta da una pagina che non mostra il campo. */
      const entry = state.auth && state.auth[invite.athleteId];
      if (!entry) return sendJson(res, 404, { error: 'accesso non disponibile: chiedi allo staff' });
      const creating = invite.kind === 'create' || !entry.password;
      const asksName = creating && body.name != null;
      const wantedName = asksName ? String(body.name).trim() : '';
      if (asksName && (wantedName.length < 2 || wantedName.length > 80)) {
        return sendJson(res, 400, { error: 'il nome deve avere tra 2 e 80 caratteri' });
      }
      const previousName = athlete.name;
      const previousEntry = Object.assign({}, entry);
      const previousInvites = JSON.parse(JSON.stringify(state.invites));
      const previousSessions = revokeAccountSessions('atleta', invite.athleteId);
      if (!entry.user) entry.user = uniqueUserFor(wantedName || athlete.name);
      setCredential(entry, pass);
      if (wantedName) athlete.name = wantedName;
      invite.usedAt = Date.now();
      invite.usedByIp = clientIp(req);
      state.invites = Array.isArray(state.invites) ? state.invites : [];
      state.invites.forEach(function (other) {
        if (other && other.id !== invite.id && other.athleteId === invite.athleteId && !other.revokedAt && !other.usedAt) {
          other.revokedAt = Date.now();
        }
      });
      state.updatedAt = Date.now();
      if (!(await persist())) {
        Object.assign(entry, previousEntry);
        athlete.name = previousName;
        state.invites = previousInvites;
        restoreSessionMap(previousSessions);
        return sendJson(res, 503, { error: 'password non salvata, riprova' });
      }
      audit({
        role: 'atleta', user: entry.user, action: 'invite-password', target: invite.athleteId, ok: true,
        ip: clientIp(req), meta: { kind: creating ? 'create' : 'password', renamed: !!wantedName }
      });
      return sendJson(res, 200, { ok: true, user: entry.user, athleteName: athlete.name });
    }

    return sendJson(res, 405, { error: 'metodo non consentito' });
  }

  /* Ritorno dai servizi esterni: la richiesta arriva dal browser con un
     rimando, quindi è pubblica, ma lo `state` monouso la lega all'atleta. */
  if (pathname === '/api/connections/callback') {
    const callbackBlock = protectedWriteBlock(sess, pathname);
    if (callbackBlock) return sendJson(res, callbackBlock.code, { error: callbackBlock.error });
    const handledByConnections = await connectionRoutes.publicHandle(routeContext(req, res, sess, pathname, searchParams));
    if (handledByConnections) return true;
  }

  /* Webhook firmato di Open Health Sync: arriva dal server dell'istanza
     dell'atleta, senza sessione; la firma Standard Webhooks lo autentica. */
  if (pathname === '/api/connections/openhealthsync/hook') {
    const handledByOhs = await connectionRoutes.publicHandle(routeContext(req, res, null, pathname, searchParams));
    if (handledByOhs) return true;
  }

  /* Ritorno dall'accesso al fornitore AI: arriva dal browser con un rimando,
     quindi è pubblica, ma lo `state` monouso la lega alla persona. */
  if (pathname === '/api/ai/callback') {
    const callbackBlock = protectedWriteBlock(sess, pathname);
    if (callbackBlock) return sendJson(res, callbackBlock.code, { error: callbackBlock.error });
    const handledByAi = await aiRoutes.publicHandle(routeContext(req, res, sess, pathname, searchParams));
    if (handledByAi) return true;
  }

  /* Sveglia periodica dall'esterno (GitHub Actions, cron-job.org): prende il
     posto del timer quando il servizio è stato sospeso per inattività. */
  if (pathname === '/api/ops/backup' || pathname === '/api/ops/backup-receipt' || pathname === '/api/ops/backup-bundle') {
    const expected = String(process.env.BACKUP_TOKEN || '').trim();
    const presented = String(req.headers['x-backup-token'] || '');
    if (!expected || !security.equal(expected, presented)) return sendJson(res, 403, { error: 'accesso non consentito' });
    if (!storageReady || storageBlocker()) return sendJson(res, 503, { error: 'archivio non pronto' });
    if (pathname.endsWith('/backup-bundle') && req.method === 'GET') {
      const bundleSnapshot = internalSnapshotCopy(state);
      const collected = await backupKit.collectBackupFiles({ state: bundleSnapshot }, {
        env: process.env,
        dataDir: DATA_DIR,
        fetchImpl: typeof fetch === 'function' ? fetch : null
      });
      if (!collected.ok) {
        return sendJson(res, 502, {
          error: collected.error,
          code: collected.code || 'backup-files-unavailable',
          missing: Array.isArray(collected.missing) ? collected.missing.length : 0
        });
      }
      audit(auditFrom(req, null, 'ops.backup-bundle', 'state', { files: collected.files.length }));
      return sendJson(res, 200, {
        ok: true,
        state: bundleSnapshot,
        files: collected.files.map(function (file) {
          return { ref: file.ref, mime: file.mime, data: file.data.toString('base64') };
        })
      });
    }
    if (pathname.endsWith('/backup') && req.method === 'GET') {
      const snapshot = internalSnapshotCopy(state);
      audit(auditFrom(req, null, 'ops.backup', 'state', { user: 'ops:backup-token' }));
      return sendJson(res, 200, snapshot);
    }
    if (pathname.endsWith('/backup-receipt') && req.method === 'POST') {
      const previous = { ...(state.ops || {}) };
      state.ops = { ...previous, lastBackupAt: Date.now() };
      if (!(await persist())) { state.ops = previous; return sendJson(res, 503, { error: 'ricevuta non salvata' }); }
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 405, { error: 'metodo non consentito' });
  }

  /* Recupero quando la password **dell'amministratore** è dimenticata: stessa
     credenziale tecnica del backup (`BACKUP_TOKEN`, presente solo su Render e
     nei segreti di GitHub), più una conferma esplicita nel corpo.
     Tocca solo l'amministratore: il coach e i nutrizionisti sono account che
     l'amministratore crea e a cui assegna la password dal pannello, quindi il
     recupero non deve cambiarli né spedirli. Con `email: true` la password nuova
     non torna al chiamante: parte per posta a `RECOVERY_EMAIL` (o `EMAIL_FROM`).
     Se la posta non parte, la password resta quella di prima invece di lasciare
     il sito senza accesso. */
  if (pathname === '/api/ops/reset-passwords' && req.method === 'POST') {
    const expected = String(process.env.BACKUP_TOKEN || '').trim();
    const presented = String(req.headers['x-backup-token'] || '');
    if (!expected || !security.equal(expected, presented)) return sendJson(res, 403, { error: 'accesso non consentito' });
    if (!storageReady || storageBlocker()) return sendJson(res, 503, { error: 'archivio non pronto' });
    const body = (await bodyJson(req)) || {};
    if (String(body.confirm || '') !== 'RESET') return sendJson(res, 400, { error: 'conferma mancante: serve confirm: "RESET"' });

    const byEmail = body.email === true;
    let mailConfig = null;
    let to = '';
    if (byEmail) {
      /* La casella del recupero: `RECOVERY_EMAIL` se c'è; altrimenti il mittente
         configurato, che può stare nelle variabili **o** essere stato salvato dal
         pannello (Email del sito). `EMAIL_FROM` da solo non basta: il pannello
         salva il mittente nell'archivio e la variabile può non esserci. */
      mailConfig = mailer.config(emailEnv());
      const rawTo = String(process.env.RECOVERY_EMAIL || '').trim() || String(mailConfig.from || '').trim();
      /* `EMAIL_FROM` può avere la forma «Fuel Coach <nome@dominio>»: per la
         destinazione serve solo l'indirizzo dentro le parentesi. */
      to = (rawTo.match(/<([^>]+)>/) || [null, rawTo])[1].trim();
      if (!to || !mailConfig.ready) {
        return sendJson(res, 409, {
          error: 'posta non configurata: imposta RECOVERY_EMAIL (o il mittente in Amministrazione → Canali) e la chiave del fornitore; la password non è cambiata'
        });
      }
    }

    /* Con la posta la password non si genera e non si spedisce: parte un link
       monouso di trenta minuti (admin-reset.js) e chi lo apre sceglie la
       password nuova. Così nessuna credenziale passa per la posta. */
    if (byEmail) {
      /* Senza indirizzo pubblico il link nella mail sarebbe monco: meglio
         fermarsi prima di cambiare niente, che mandare una promessa rotta. */
      const base = publicBaseUrl();
      if (!base) {
        return sendJson(res, 409, {
          error: 'indirizzo pubblico non noto: imposta PUBLIC_BASE_URL o RENDER_EXTERNAL_URL; la password non è cambiata'
        });
      }
      const previousReset = state.adminReset;
      const link = adminResetBook.linkFor(base, adminResetBook.create(state).token);
      const sentLink = await mailer.send({
        to: to,
        subject: 'Fuel Coach — reimposta la password dell’amministratore',
        text: [
          'Hai chiesto di reimpostare la password dell’amministratore.',
          '',
          'Apri questo link entro 30 minuti e scegli la nuova password:',
          link,
          '',
          'Il link funziona una sola volta. Nessuna password compare in questa email.',
          'Se non hai chiesto tu il recupero, ignora il messaggio: il link scade da solo.'
        ].join('\n')
      }, { config: mailConfig });
      if (!sentLink || sentLink.ok !== true) {
        state.adminReset = previousReset;
        await persist();
        return sendJson(res, 502, { error: 'posta non inviata: la password non è cambiata', detail: (sentLink && sentLink.error) || '' });
      }
      audit({ role: 'sistema', user: 'ops:backup-token', action: 'ops.password-reset-link', target: 'admin', ip: clientIp(req), meta: {} });
      await persist();
      return sendJson(res, 200, { ok: true, emailed: true, to: to.replace(/^(.)[^@]*@/, '$1***@'), admin: { user: ADMIN_USER }, expiresMinutes: 30 });
    }

    const freshAdmin = access.generatePassword(16);
    const madeAdmin = makePass(freshAdmin);
    const previous = { adminPass: state.adminPass };

    /* `setBy: 'user'` vale come una scelta fatta nell'app: la variabile
       d'ambiente non la sovrascrive al prossimo avvio. */
    const previousPasskeys = state.passkeys;
    state.adminPass = { salt: madeAdmin.salt, hash: madeAdmin.hash, setBy: 'user', createdAt: Date.now() };
    revokeAccountSessions('admin');
    revokePasskeysFor(['admin']);
    audit({ role: 'sistema', user: 'ops:backup-token', action: 'ops.password-reset', target: 'admin', ip: clientIp(req), meta: {} });
    if (!(await persist())) {
      state.adminPass = previous.adminPass;
      state.passkeys = previousPasskeys;
      return sendJson(res, 503, { error: 'nuova password non salvata' });
    }
    return sendJson(res, 200, {

      ok: true,
      admin: { user: ADMIN_USER, password: freshAdmin }
    });
  }

  /* Reimpostazione della password dell'amministratore dal link ricevuto per
     posta (admin-reset.js). Il token è monouso e scade in trenta minuti; chi
     ha il link sceglie la password, e tutte le sessioni dell'amministratore si
     chiudono. Nessuna credenziale passa per la posta. */
  if (pathname === '/api/admin-reset' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const blocked = storageBlocker();
    if (blocked) return sendJson(res, 503, { error: blocked });
    const body = (await bodyJson(req)) || {};
    const token = String(body.token || '').slice(0, 200);
    const pass = String(body.password || '');
    const record = state.adminReset;
    if (!adminResetBook.usable(record, Date.now())) {
      return sendJson(res, 404, { error: 'link non valido, scaduto o già usato: chiedine uno nuovo' });
    }
    if (!adminResetBook.matches(record, token, Date.now())) {
      record.attempts = (Number(record.attempts) || 0) + 1;
      await persist();
      return sendJson(res, 404, { error: 'link non valido, scaduto o già usato: chiedine uno nuovo' });
    }
    if (pass.length < 10 || pass.length > 64) {
      return sendJson(res, 400, { error: 'la password deve avere tra 10 e 64 caratteri' });
    }
    const made = makePass(pass);
    const previous = { adminPass: state.adminPass, adminReset: state.adminReset };
    const previousPasskeys = state.passkeys;
    const previousSessions = revokeAccountSessions('admin');
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'user', createdAt: Date.now() };
    revokePasskeysFor(['admin']);
    record.usedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.adminPass = previous.adminPass;
      state.adminReset = previous.adminReset;
      state.passkeys = previousPasskeys;
      restoreSessionMap(previousSessions);
      return sendJson(res, 503, { error: 'password non salvata, riprova' });
    }
    audit({ role: 'sistema', user: 'ops:admin-reset', action: 'ops.password-reset-link-used', target: 'admin', ip: clientIp(req), meta: {} });
    return sendJson(res, 200, { ok: true, user: ADMIN_USER });
  }

  if (pathname === '/api/cron/tick' && req.method === 'POST') {
    const expected = String(process.env.CRON_SECRET || '').trim();
    if (!expected) {
      return sendJson(res, 503, { error: 'CRON_SECRET non impostata: la sveglia periodica dall’esterno è disattivata' });
    }
    const presented = String(req.headers['x-cron-secret'] || (req.headers.authorization || '').replace(/^Bearer\s+/i, '') || '').trim();
    if (!security.equal(presented, expected)) return sendJson(res, 403, { error: 'segreto non valido' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    /* `?sync=1` fa scaricare anche le attività: serve a chi usa la sveglia
       esterna al posto del timer. */
    const withSync = String(searchParams.get('sync') || '') === '1';
    const scheduled = await runScheduledWork({ withSync: withSync });
    const beforeOps = { ...(state.ops || {}) };
    state.ops = { ...beforeOps, lastCronAt: Date.now() };
    if (!(await persist())) { state.ops = beforeOps; return sendJson(res, 503, { error: 'esito cron non salvato' }); }
    return sendJson(res, 200, { ok: true, report: scheduled });
  }

  /* Feed iCalendar del calendario di un atleta. È pubblico per necessità: i
     calendari dei telefoni non fanno login, quindi la protezione è il token
     personale nell'indirizzo. Contiene solo date, titoli e luoghi degli
     impegni: nessun dato clinico, nessun diario, nessuna nota del coach.
     La rotta accetta **solo** gli indirizzi che finiscono in `.ics`: senza
     questo vincolo intercetterebbe `/api/calendar/events` e la scheda
     Calendario del coach smetterebbe di caricarsi. */
  if (/^\/api\/calendar\/[^/]+\.ics$/.test(pathname) && req.method === 'GET') {
    const token = pathname.slice('/api/calendar/'.length).replace(/\.ics$/, '');
    /* Un token malformato e uno sconosciuto rispondono lo stesso 404: chi prova
       indirizzi non deve poter distinguere un feed esistente da uno revocato. */
    if (!/^ics_[a-f0-9]{36}$/.test(token)) return sendJson(res, 404, { error: 'calendario non trovato' });
    const digest = crypto.createHash('sha256').update(token).digest('hex');
    const owner = (state.athletes || []).find(function (a) {
      const slot = a && a.integrations && a.integrations.ics;
      return !!(slot && slot.tokenHash === digest);
    });
    if (!owner) return sendJson(res, 404, { error: 'calendario non trovato' });
    const events = (state.calendar && Array.isArray(state.calendar.events)) ? state.calendar.events : [];
    let occurrences = [];
    try {
      occurrences = calendarBook.occurrencesIn(events, calendarBook.addDays(today(), -30), calendarBook.addDays(today(), 400), { athleteId: owner.id });
    } catch (e) { occurrences = []; }
    const body = icsBook.buildCalendar(occurrences, {
      name: 'Fuel Coach · ' + String(owner.name || 'atleta'),
      reminderMinutes: calendarBook.REMINDER_BEFORE_MIN,
      now: Date.now()
    });
    /* La data d'uso serve al pannello e non deve far attendere chi scarica il
       calendario: si salva senza bloccare la risposta. */
    if (!owner.integrations.ics.lastUsedAt && storageReady) {
      owner.integrations.ics.lastUsedAt = Date.now();
      persist().catch(function () {});
    }
    res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="fuel-coach.ics"',
      'Cache-Control': 'no-store'
    });
    return res.end(body);
  }

  /* Passkey: l'accesso con la sola credenziale del dispositivo avviene **prima**
     del controllo di sessione (è il login); la gestione più sotto lo stesso
     file la rifiuta senza sessione. */
  if (pathname.indexOf('/api/passkeys') === 0) {
    if (await passkeyRoutes.handle(routeContext(req, res, sess, pathname, searchParams))) return true;
  }

  if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });

  /* Token personale per il feed iCalendar del proprio calendario. */
  if (pathname === '/api/ics-token' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const body = (await bodyJson(req)) || {};
    const action = String(body.action || '');
    athlete.integrations = athlete.integrations && typeof athlete.integrations === 'object' ? athlete.integrations : {};
    if (action === 'revoke') {
      delete athlete.integrations.ics;
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      audit(auditFrom(req, sess, 'ics.revoke', athlete.id, {}));
      return sendJson(res, 200, { ok: true, revoked: true });
    }
    const token = 'ics_' + crypto.randomBytes(18).toString('hex');
    athlete.integrations.ics = {
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      createdAt: Date.now(),
      lastUsedAt: 0
    };
    state.updatedAt = Date.now();
    if (!(await persist())) { delete athlete.integrations.ics; return sendJson(res, 503, { error: 'salvataggio non riuscito' }); }
    audit(auditFrom(req, sess, 'ics.generate', athlete.id, {}));
    const origin = publicOriginOf(req) || '';
    const feedUrl = origin + '/api/calendar/' + token + '.ics';
    /* `webcal:` è la forma che iPhone apre nel calendario. Vale solo con https:
       su un servizio locale in http sarebbe un indirizzo che non funziona,
       quindi si omette invece di restituirlo sbagliato. */
    const webcalUrl = /^https:/.test(origin) ? origin.replace(/^https:/, 'webcal:') + '/api/calendar/' + token + '.ics' : '';
    return sendJson(res, 200, {
      ok: true,
      token: token,
      url: feedUrl,
      webcal: webcalUrl,
      note: 'Incolla l’indirizzo nel calendario del telefono una volta sola: si aggiorna da sé.'
    });
  }

  if (pathname === '/api/ics-token' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    const slot = athlete && athlete.integrations && athlete.integrations.ics;
    return sendJson(res, 200, {
      enabled: !!slot,
      createdAt: slot ? Number(slot.createdAt) || 0 : 0,
      lastUsedAt: slot ? Number(slot.lastUsedAt) || 0 : 0
    });
  }

  /* Foglio della settimana: HTML pronto da stampare, consegnato in JSON perché
     il browser dell'atleta lo apre con la propria sessione (un semplice link non
     porterebbe il token) e lo stampa. Serve a chi vuole il piano in mano,
     senza aprire l'app in palestra. */
  if (pathname === '/api/athlete/week' && req.method === 'GET' && sess.role === 'atleta') {
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, {
      ok: true,
      week: calendarBook.isoWeek(calendarBook.startOfWeek(today())),
      html: foglioSettimana(athlete)
    });
  }

  /* Consenso ai dati sanitari: esplicito, separato e revocabile. È l'**unica**
     rotta del consenso: prima ne esisteva una seconda (`/api/me/consent`) che
     scriveva lo stesso storico e poteva contraddire questa. Il client manda
     `accept`; il vecchio nome `granted` resta accettato per compatibilità. */
  if (pathname === '/api/me/health-consent' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    const me = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!me) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, { consent: healthConsentOf(me), version: HEALTH_CONSENT_VERSION });
  }

  /* ==================== allenamento, nutrizione e spesa ==================== */
  /* Regola del prodotto: il coach decide l'allenamento, il nutrizionista decide
     nutrizione e predefiniti per carico, l'atleta può cambiare il proprio
     allenamento — e se il nutrizionista ha scelto «automatico» la sua dieta segue
     i predefiniti. Con la separazione dei compiti accesa, il coach non scrive la
     nutrizione e il nutrizionista non scrive l'allenamento. */
  const planAthlete = function (wanted) {
    if (sess.role === 'atleta') return state.athletes.find(function (x) { return x.id === sess.athleteId; }) || null;
    const id = String(wanted || (searchParams && searchParams.get('athleteId')) || '');
    return id ? (state.athletes.find(function (x) { return x.id === id; }) || null) : null;
  };
  const planView = function (athlete) {
    const presets = nutritionBook.normalizePresets(state.nutritionPresets, state.schemes);
    const loads = nutritionBook.dayLoads(athlete, state.schemes);
    const week = nutritionBook.effectiveWeek(athlete, state.schemes, presets);
    const mode = nutritionBook.isMode(athlete.nutritionMode) ? athlete.nutritionMode : 'manuale';
    const names = {};
    (state.schemes || []).forEach(function (s) { if (s && s.id) names[s.id] = s.name; });
    return {
      ok: true,
      athleteId: athlete.id,
      mode: mode,
      /* Chi può scrivere cosa lo decide il server, una volta sola: il client
         lo legge da qui invece di indovinarlo dai permessi. I predefiniti del
         carico li decide il nutrizionista, il piano di allenamento il coach. */
      role: String(sess.role || ''),
      canEditPresets: access.canWriteNutrition(sess.role, settings().separationOfDuties),
      canEditLoads: access.canWriteTraining(sess.role, settings().separationOfDuties),
      loads: loads,
      week: week.map(function (id, index) {
        return { index: index, schemeId: id || '', schemeName: id ? (names[id] || '') : '', load: loads[index] };
      }),
      presets: presets
    };
  };
  const planNotify = function (kind, text, athlete, extra) {
    /* «Messaggi e recap a tutti»: al coach (che ha assegnato l'allenamento),
       all'atleta e nella coda delle comunicazioni per il riepilogo. */
    pushNotificationTo(kind, 'coach', text, Object.assign({ athleteId: athlete.id }, extra || {}));
    pushNotificationTo(kind, athlete.id, text, extra || {});
    if (state.comms && Array.isArray(state.comms.queue)) {
      state.comms.queue.push({
        id: 'cq_' + crypto.randomBytes(6).toString('hex'),
        at: Date.now(),
        kind: 'recap',
        to: [athlete.id, 'coach'],
        text: text,
        reason: kind
      });
      if (state.comms.queue.length > 2000) state.comms.queue = state.comms.queue.slice(-2000);
    }
  };

  if (pathname === '/api/athlete/plan' && req.method === 'GET') {
    const athlete = planAthlete();
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, planView(athlete));
  }

  if (pathname === '/api/athlete/shopping' && req.method === 'GET') {
    const athlete = planAthlete();
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const list = nutritionBook.shoppingList(athlete, state.schemes, state.foods, {
      presets: nutritionBook.normalizePresets(state.nutritionPresets, state.schemes)
    });
    return sendJson(res, 200, Object.assign({ ok: true, athleteId: athlete.id }, list, {
      text: nutritionBook.shoppingText(list)
    }));
  }

  /* Il carico di un giorno: lo cambia l'atleta (il proprio) o il coach; con la
     separazione accesa il nutrizionista non lo cambia, perché è allenamento. */
  if (pathname === '/api/athlete/training' && req.method === 'POST') {
    if (!access.isStaff(sess.role) && sess.role !== 'atleta') return sendJson(res, 403, { error: 'accesso non consentito' });
    if (sess.role !== 'atleta' && !access.canWriteTraining(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'il piano di allenamento è del coach: il nutrizionista non lo cambia', code: 'training-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const athlete = planAthlete(body.athleteId);
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const presets = nutritionBook.normalizePresets(state.nutritionPresets, state.schemes);
    const result = nutritionBook.changeLoad(athlete, state.schemes, presets, { index: body.index, load: body.load });
    if (result.error) return sendJson(res, 400, { error: result.error });
    if (!result.changed) return sendJson(res, 200, Object.assign(planView(athlete), { changed: false }));
    const before = athlete.dayLoad && Array.isArray(athlete.dayLoad) ? athlete.dayLoad.slice() : null;
    athlete.dayLoad = result.loads;
    /* Cambio seduta di oggi: registrato, così la proposta pasti rimanenti
       sa perché l'obiettivo è cambiato anche senza diario. */
    const previousSessionChanges = Array.isArray(athlete.sessionChanges) ? athlete.sessionChanges : null;
    if (Number(body.index) === weekDayIndex(today())) {
      athlete.sessionChanges = (previousSessionChanges || []).concat({
        date: today(), from: result.before, to: result.after, at: Date.now(), by: sess.role
      }).slice(-60);
    }
    /* In «automatico» la dieta segue il predefinito del nuovo carico: si salva
       la settimana effettiva, così quello che l'atleta legge è quello che mangia. */
    const previousWeek = Array.isArray(athlete.week) ? athlete.week.slice() : [];
    const previousReviews = state.nutritionReviews;
    athlete.week = result.week;
    if (result.significant) {
      const currentReviews = Array.isArray(previousReviews) ? previousReviews : [];
      const date = today();
      state.nutritionReviews = nutritionBook.queueReview(currentReviews, athlete, result, result.schemeBefore, date, Number(body.index), Date.now());
    }
    const queuedReviews = state.nutritionReviews;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      athlete.dayLoad = before;
      if (previousSessionChanges) athlete.sessionChanges = previousSessionChanges;
      else delete athlete.sessionChanges;
      athlete.week = previousWeek;
      if (state.nutritionReviews === queuedReviews) state.nutritionReviews = previousReviews;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    const day = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'][Number(body.index)] || 'giorno';
    audit(auditFrom(req, sess, 'training.load', athlete.id, { day: day, from: result.before, to: result.after, nutrition: result.significant }));
    if (result.significant) {
      const mode = nutritionBook.isMode(athlete.nutritionMode) ? athlete.nutritionMode : 'manuale';
      const text = (athlete.name || 'Un atleta') + ': ' + day + ' da «' + result.before + '» a «' + result.after + '»' +
        (mode === 'auto' ? ' — la dieta segue il predefinito del nutrizionista' : ' — la dieta resta quella fissata dal nutrizionista');
      planNotify('training-change', text, athlete, { day: day });
      /* Il nutrizionista lo deve sapere: la dieta può seguire il carico, e tocca
         a lui correggere il pre e il post della seduta. */
      (Array.isArray(state.staff) ? state.staff : []).forEach(function (row) {
        if (!row || row.disabled) return;
        if (row.role !== 'nutrizionista' && row.role !== 'nutricoach') return;
        pushNotificationTo('nutrition-load', row.id, text, { athleteId: athlete.id, day: day, dayIndex: Number(body.index), load: result.after });
      });
    }
    return sendJson(res, 200, Object.assign(planView(athlete), {
      changed: true,
      significant: result.significant,
      schemeBefore: result.schemeBefore,
      schemeAfter: result.schemeAfter
    }));
  }

  /* Predefiniti del nutrizionista: per ogni carico, lo schema che vale. */
  if (pathname === '/api/nutrition/presets' && req.method === 'POST') {
    /* Spenta la separazione, una sola persona dello staff copre i due ruoli e
       i predefiniti li scrive anche lei; l'atleta mai (SEC-04). */
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'i predefiniti li decide il nutrizionista', code: 'nutrition-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const before = JSON.parse(JSON.stringify(state.nutritionPresets || {}));
    state.nutritionPresets = nutritionBook.normalizePresets(body.presets, state.schemes);
    state.updatedAt = Date.now();
    if (!(await persist())) { state.nutritionPresets = before; return sendJson(res, 503, { error: 'salvataggio non riuscito' }); }
    audit(auditFrom(req, sess, 'nutrition.presets', 'presets', { set: Object.keys(state.nutritionPresets).filter(function (k) { return !!state.nutritionPresets[k]; }).length }));
    /* Un predefinito nuovo cambia la dieta di chi è in «automatico»: lo si dice
       a tutti, con un riepilogo nella coda delle comunicazioni. */
    const affected = (state.athletes || []).filter(function (a) {
      return a && (nutritionBook.isMode(a.nutritionMode) ? a.nutritionMode : 'manuale') === 'auto';
    });
    if (affected.length) {
      const text = 'Nuovi predefiniti di nutrizione: ' + affected.length + ' atleti in automatico cambiano la dieta secondo il carico di allenamento.';
      pushNotificationTo('nutrition-presets', 'coach', text, { athletes: affected.length });
      if (state.comms && Array.isArray(state.comms.queue)) {
        state.comms.queue.push({ id: 'cq_' + crypto.randomBytes(6).toString('hex'), at: Date.now(), kind: 'recap', to: ['coach'], text: text, reason: 'nutrition-presets' });
      }
    }
    return sendJson(res, 200, { ok: true, presets: state.nutritionPresets, affected: affected.length });
  }


  /* Carico automatico dalla seduta sincronizzata: l'atleta lo accende o lo
     spegne per sé, lo staff per il proprio atleta. */
  if (pathname === '/api/athlete/auto-load' && req.method === 'POST') {
    if (!access.isStaff(sess.role) && sess.role !== 'atleta') return sendJson(res, 403, { error: 'accesso non consentito' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    if (typeof body.enabled !== 'boolean') return sendJson(res, 400, { error: 'enabled deve essere vero o falso' });
    const athlete = planAthlete(body.athleteId);
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const before = athlete.autoLoad;
    athlete.autoLoad = body.enabled;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      athlete.autoLoad = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'training.auto-load', athlete.id, { enabled: body.enabled }));
    return sendJson(res, 200, { ok: true, athleteId: athlete.id, autoLoad: athlete.autoLoad });
  }

  /* Chi decide la dieta: «automatico» segue l'allenamento, «manuale» resta
     quella fissata dal nutrizionista. */
  if (pathname === '/api/athlete/nutrition-mode' && req.method === 'POST') {
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'la dieta la decide il nutrizionista', code: 'nutrition-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    if (!nutritionBook.isMode(body.mode)) return sendJson(res, 400, { error: 'modalità non valida: auto o manuale' });
    const athlete = planAthlete(body.athleteId);
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const before = { mode: athlete.nutritionMode, week: Array.isArray(athlete.week) ? athlete.week.slice() : [] };
    athlete.nutritionMode = String(body.mode);
    athlete.week = nutritionBook.effectiveWeek(athlete, state.schemes, state.nutritionPresets);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      athlete.nutritionMode = before.mode;
      athlete.week = before.week;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'nutrition.mode', athlete.id, { mode: athlete.nutritionMode }));
    planNotify('nutrition-mode',
      (athlete.name || 'Un atleta') + ': dieta ' + (athlete.nutritionMode === 'auto' ? 'automatica sul carico di allenamento' : 'fissata dal nutrizionista'),
      athlete, { mode: athlete.nutritionMode });
    return sendJson(res, 200, planView(athlete));
  }

  /* Il menù ideale: la persona (nutrizionista o nutricoach) sceglie lo schema e
     lo applica a un giorno, alla settimana o al mese. Con la separazione accesa
     non lo fa il coach: la dieta non è sua. Il mese imposta anche il predefinito
     del carico, così la dieta continua a seguire l'allenamento del coach. */
  if (pathname === '/api/athlete/nutrition-menu' && req.method === 'POST') {
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'il menù lo applica il nutrizionista', code: 'nutrition-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const athlete = planAthlete(body.athleteId);
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const before = {
      week: Array.isArray(athlete.week) ? athlete.week.slice() : [],
      mode: athlete.nutritionMode,
      presets: JSON.parse(JSON.stringify(state.nutritionPresets || {}))
    };
    const result = nutritionBook.applyMenu(athlete, state.schemes, state.nutritionPresets, {
      schemeId: body.schemeId,
      scope: body.scope,
      day: body.day
    });
    if (result.error) return sendJson(res, 400, { error: result.error, code: 'nutrition-menu-invalid' });
    athlete.week = result.week;
    athlete.nutritionMode = result.mode;
    state.nutritionPresets = result.presets;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      athlete.week = before.week;
      athlete.nutritionMode = before.mode;
      state.nutritionPresets = before.presets;
      return sendJson(res, 503, { error: 'menù non applicato: riprova' });
    }
    const where = result.scope === 'giorno'
      ? 'al giorno ' + ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'][result.day]
      : (result.scope === 'settimana' ? 'alla settimana' : 'al mese');
    audit(auditFrom(req, sess, 'nutrition.menu', athlete.id, { schemeId: result.schemeId, scope: result.scope, day: result.day }));
    planNotify('nutrition-menu',
      'Menù applicato ' + where + ' per ' + (athlete.name || 'un atleta'),
      athlete, { schemeId: result.schemeId, scope: result.scope, day: result.day });
    return sendJson(res, 200, Object.assign(planView(athlete), {
      scope: result.scope,
      presetChanged: result.presetChanged
    }));
  }

  if (pathname === '/api/me/health-consent' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, {
      error: 'il consenso è personale dell’atleta: il coach non può darlo né revocarlo'
    });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const me = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!me) return sendJson(res, 404, { error: 'atleta non trovato' });
    const body = (await bodyJson(req)) || {};
    const accept = typeof body.accept === 'boolean' ? body.accept : body.granted;
    if (typeof accept !== 'boolean') return sendJson(res, 400, { error: 'serve accept: true o false' });
    /* Lo storico vive in `privacy.js`: per annullare un salvataggio non riuscito
       si toglie l'ultima riga, invece di tenere due copie del consenso. */
    const beforeAthlete = Array.isArray(me.consents) ? me.consents.length : 0;
    const beforeState = Array.isArray(state.consents) ? state.consents.length : 0;
    recordHealthConsent(me, accept, req);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      if (Array.isArray(me.consents)) me.consents = me.consents.slice(0, beforeAthlete);
      if (Array.isArray(state.consents)) state.consents = state.consents.slice(0, beforeState);
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, accept ? 'health-consent.grant' : 'health-consent.revoke', me.id, { version: HEALTH_CONSENT_VERSION }));
    /* Se l'atleta revoca, il coach lo deve sapere: non è un permesso, è
       un'informazione per non inserire nuovi dati clinici senza parlarne. */
    if (!accept) {
      pushNotificationTo('consent', 'coach',
        (me.name || 'Un atleta') + ' ha revocato il consenso ai dati sanitari: non inserire nuovi dati clinici senza parlarne.',
        { athleteId: me.id });
    }
    return sendJson(res, 200, { ok: true, consent: healthConsentOf(me) });
  }

  /* Promemoria di idratazione la sera: l'atleta sceglie l'ora nel Profilo e
     lo accende o lo spegne; il lavoro periodico lo manda una volta al giorno
     se all'ora scelta è ancora sotto l'obiettivo di idratazione. */
  if (pathname === '/api/me/hydration-reminder' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    const me = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!me) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, { hydrationReminder: engagementBook.hydrationConfig(me) });
  }

  if (pathname === '/api/me/hydration-reminder' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const me = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!me) return sendJson(res, 404, { error: 'atleta non trovato' });
    const body = (await bodyJson(req)) || {};
    const cleaned = engagementBook.cleanHydration(body);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    const before = me.hydrationReminder;
    me.hydrationReminder = cleaned.value;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      if (before === undefined) delete me.hydrationReminder;
      else me.hydrationReminder = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'hydration-reminder', me.id, { enabled: cleaned.value.enabled, time: cleaned.value.time }));
    return sendJson(res, 200, { ok: true, hydrationReminder: cleaned.value });
  }

  const moduleCtx = routeContext(req, res, sess, pathname, searchParams);
  if (await mfaHandler(moduleCtx)) return true;

  /* Manutenzione: solo l'amministratore può lavorare. */
  if (settings().maintenance && sess.role !== 'admin') {
    return sendJson(res, 503, { error: 'manutenzione in corso: il gestionale è temporaneamente chiuso. Riprova più tardi.' });
  }

  /* Obbligo di secondo fattore per lo staff. Chi non lo ha ancora attivato entra
     ma può soltanto attivarlo: la via d'uscita è configurarlo, non restare
     chiuso fuori — per questo non si rifiuta l'accesso, si limita ciò che si
     può fare. */
  if (mfaEnforcedBlocked(sess, pathname)) {
    return sendJson(res, 403, {
      error: 'questa installazione richiede la verifica a due fattori: attivala da Sicurezza accesso',
      code: 'mfa-setup-required'
    });
  }

  /* Rotte modulari: salute, attrezzatura, calendario, comunicazioni, connessioni.
     Ogni file risponde `true` se ha gestito la richiesta. */
  if (await coachingRoutes.handle(moduleCtx)) return true;
  if (await productRoutes.handle(moduleCtx)) return true;
  if (await assistantRoutes.handle(moduleCtx)) return true;
  if (await aiRoutes.handle(moduleCtx)) return true;
  if (await healthRoutes.handle(moduleCtx)) return true;
  if (await equipmentRoutes.handle(moduleCtx)) return true;
  if (await planningRoutes.handle(moduleCtx)) return true;
  if (await connectionRoutes.handle(moduleCtx)) return true;
  if (await supportRoutes.handle(moduleCtx)) return true;

  /* ==================== inviti: dallo staff all'atleta ==================== */
  /* Lo staff invita: coach, nutrizionista, nutricoach e amministratore creano
     l'atleta e l'accesso con lo stesso link, e chi lo riceve sceglie la
     password. Nessuno legge la password di un altro. */
  if (pathname === '/api/invites' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const before = {
      athletes: (state.athletes || []).slice(),
      auth: Object.assign({}, state.auth || {}),
      invites: JSON.parse(JSON.stringify(state.invites || []))
    };
    let athlete = null;
    let createdAthlete = false;
    if (body.athleteId) {
      athlete = state.athletes.find(function (x) { return x.id === body.athleteId; });
      if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
      /* SEC-02: per un atleta esistente il link può reimpostare la password:
         lo crea solo il coach proprietario (o l'amministratore), come per
         /api/code. Un altro staff non riceve un link per entrare come lui. */
      if (!canInviteExistingAthlete(sess, athlete)) {
        return sendJson(res, 403, {
          error: 'questo atleta è di un altro coach: l’invito lo manda lui o l’amministratore',
          code: 'athletes-own-coach'
        });
      }
      /* Un atleta senza accesso lo riceve da qui: il link lo crea, invece di
         rimandare al pannello Utenti. */
      if (!state.auth || !state.auth[athlete.id]) {
        const wanted = String(body.user || '').trim();
        if (wanted && (wanted.length < 2 || wanted.length > 80)) return sendJson(res, 400, { error: 'il nome utente deve avere tra 2 e 80 caratteri' });
        if (wanted && userTakenIn(wanted)) return sendJson(res, 409, { error: 'nome utente già in uso' });
        state.auth = state.auth || {};
        state.auth[athlete.id] = { user: wanted || uniqueUserFor(athlete.name), password: null };
      }
    } else {
      const name = String(body.name || '').trim();
      if (name.length < 2 || name.length > 80) return sendJson(res, 400, { error: 'il nome dell’atleta deve avere tra 2 e 80 caratteri' });
      const wanted = String(body.user || '').trim();
      if (wanted && (wanted.length < 2 || wanted.length > 80)) return sendJson(res, 400, { error: 'il nome utente deve avere tra 2 e 80 caratteri' });
      if (wanted && userTakenIn(wanted)) return sendJson(res, 409, { error: 'nome utente già in uso' });
      athlete = newAthleteFor(name);
      createdAthlete = true;
      /* L'atleta creato dal coach è suo; quello creato dall'amministratore
         resta senza proprietario e lo prende chi fa il coach. */
      const legacyCoach = sess.role === 'coach' && !sess.staffId ? coachAccount() : null;
      athlete.coachId = access.isCoachRole(sess.role) ? String(sess.staffId || (legacyCoach && legacyCoach.id) || '') : '';
      state.auth = state.auth || {};
      /* Nessuna password provvisoria: la sceglie chi apre il link, e
         `noPassword` resta scritto finché non la sceglie. */
      state.auth[athlete.id] = { user: wanted || uniqueUserFor(name), password: null, noPassword: true };
    }
    const entry = state.auth[athlete.id];
    const made = inviteBook.createInvite({
      athleteId: athlete.id,
      createdBy: sess.role,
      createdByRole: sess.role,
      createdByStaffId: sess.staffId || (sess.role === 'coach' && coachAccount() ? coachAccount().id : sess.role),
      hours: body.hours,
      kind: entry.password ? 'password' : 'create',
      user: entry.user
    });
    state.invites = inviteBook.prune(state.invites);
    state.invites.push(made.invite);
    state.updatedAt = Date.now();
    const origin = publicOriginOf(req);
    const url = (origin || '') + '/?invito=' + encodeURIComponent(made.token);
    const wanted = Array.isArray(body.channels)
      ? body.channels.filter(function (c) { return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0; })
      : [];
    let delivery = null;
    if (wanted.length) {
      try {
        delivery = await channels.deliver(
          athlete.contact || {},
          'Sei stato invitato su Fuel Coach. Imposta la password da qui: ' + url +
            ' (scade il ' + new Date(made.invite.expiresAt).toLocaleDateString('it-IT') + ').',
          { channels: wanted }
        );
      } catch (e) {
        delivery = { errore: { ok: false, error: e.message } };
      }
    }
    if (!(await persist())) {
      state.athletes = before.athletes;
      state.auth = before.auth;
      state.invites = before.invites;
      return sendJson(res, 503, { error: 'invito non salvato' });
    }
    audit(auditFrom(req, sess, 'invite-create', athlete.id, {
      channels: wanted, created: createdAthlete, kind: made.invite.kind
    }));
    return sendJson(res, 200, {
      id: made.invite.id,
      url: url,
      expiresAt: made.invite.expiresAt,
      athleteId: athlete.id,
      athleteName: athlete.name,
      user: entry.user,
      newProfile: made.invite.kind === 'create',
      /* La scheda Atleti del browser la aggiunge subito: senza, l'atleta
         appena creato comparirebbe solo ricaricando la pagina. */
      athlete: createdAthlete ? {
        id: athlete.id,
        name: athlete.name,
        primarySport: athlete.primarySport || 'entrambi',
        base: Number(athlete.base) || 0,
        weight: athlete.weight || '',
        week: Array.isArray(athlete.week) ? athlete.week : []
      } : null,
      delivery: delivery
    });
  }

  if (pathname === '/api/invites' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    const athleteId = String((searchParams && searchParams.get('athleteId')) || '');
    const now = Date.now();
    const list = (state.invites || [])
      .filter(function (invite) { return !athleteId || invite.athleteId === athleteId; })
      /* SEC-02: si vedono gli inviti dei propri atleti (o quelli mandati da
         sé), non l'elenco di tutto lo staff. */
      .filter(function (invite) {
        if (sess.role === 'admin' || inviteCreatorIs(sess, invite)) return true;
        const athlete = (state.athletes || []).find(function (x) { return x.id === invite.athleteId; });
        return !!athlete && canInviteExistingAthlete(sess, athlete);
      })
      .map(function (invite) { return inviteBook.publicView(invite, now); });
    return sendJson(res, 200, { invites: list });
  }

  if (pathname === '/api/invites/revoke' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    const body = (await bodyJson(req)) || {};
    const invite = (state.invites || []).find(function (x) { return x.id === body.id; });
    if (!invite) return sendJson(res, 404, { error: 'invito non trovato' });
    /* SEC-02: revoca chi poteva crearlo per quell'atleta, chi l'ha mandato o
       l'amministratore; non un altro staff. */
    const inviteAthlete = (state.athletes || []).find(function (x) { return x.id === invite.athleteId; });
    if (sess.role !== 'admin' && !inviteCreatorIs(sess, invite) &&
        !(inviteAthlete && canInviteExistingAthlete(sess, inviteAthlete))) {
      return sendJson(res, 403, { error: 'questo invito è di un altro coach', code: 'athletes-own-coach' });
    }
    const previousRevokedAt = invite.revokedAt;
    invite.revokedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await persist())) { invite.revokedAt = previousRevokedAt; return sendJson(res, 503, { error: 'non salvato' }); }
    audit(auditFrom(req, sess, 'invite-revoke', invite.athleteId, {}));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/food-search' && req.method === 'GET') {
    /* Atleti e coach cercano nello stesso modo: anche l'atleta deve poter
       registrare un alimento confezionato nel proprio diario. */
    const query = String(searchParams && searchParams.get('q') || '').trim().slice(0, 120);
    if (query.length < 2) return sendJson(res, 400, { error: 'inserisci almeno due caratteri' });
    try {
      const found = await integrations.searchFoods(query, { localFoods: state.foods, sources: ['off'] });
      /* Un alimento già in libreria si importa con il suo id, senza duplicarlo. */
      const byName = {};
      state.foods.forEach(function (food) { byName[String(food.name).toLowerCase()] = food.id; });
      const foods = found.foods.map(function (food) {
        const hit = byName[String(food.name || '').toLowerCase()];
        return hit ? Object.assign({}, food, { libraryId: hit }) : food;
      });
      const labels = { off: 'Open Food Facts', locale: 'Libreria Fuel Coach' };
      return sendJson(res, 200, {
        foods: foods,
        source: labels[found.source] || found.source || '',
        notice: found.notice || '',
        attempts: found.attempts || []
      });
    } catch (e) {
      return sendJson(res, 502, { error: 'ricerca non disponibile: ' + e.message });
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
        supabaseSqlEditorUrl: SB_SQL_EDITOR_URL,
        authEntries: Object.keys(state.auth || {}).length,
        recipes: (state.recipes || []).length,
        groups: (state.groups || []).length,
        notifications: (state.notifications || []).length,
        securityContact: securityTxt.summaryFor(state, process.env)
      }
    }));
  }

  if (pathname === '/api/state' && req.method === 'GET') {
    if (access.isStaff(sess.role)) {
      const sanitized = sanitizeStateForClient({
        v: state.v, schemaVersion: state.schemaVersion || 1,
        foods: state.foods, schemes: state.schemes, athletes: state.athletes,
        savedStudies: state.savedStudies || [], shareDrafts: draftsVisibleTo(sess), auth: security.publicAuth(state.auth), updatedAt: state.updatedAt || 0,
        groups: state.groups || [], notifications: state.notifications || [],
        scheduledNotifs: state.scheduledNotifs || [],
        recipes: state.recipes || [], racePlans: state.racePlans || [],
        /* Il calendario dello staff legge gli eventi e le giornate speciali
           dalla copia dell'archivio: senza, la scheda Calendario restava
           vuota. Gli invii di promemoria (`calendar.sent`) restano al server. */
        calendar: { events: (state.calendar && Array.isArray(state.calendar.events)) ? state.calendar.events : [] },
        specialDays: Array.isArray(state.specialDays) ? state.specialDays : [],
        challenges: challengesView(sess),
        nutritionReviews: (state.nutritionReviews || []).filter(row => state.athletes.some(a => a.id === row.athleteId)),
        /* Il tema serve al pannello e alla barra laterale; il resto delle
           impostazioni si legge solo da /api/admin/settings. */
        settings: { theme: access.normalizeTheme(settings().theme) }
      });
      return sendStateJson(req, res, sanitized);
    }
    const st = athleteState(sess.athleteId);
    if (!st) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendStateJson(req, res, sanitizeStateForClient(st));
  }

  if (pathname === '/api/state' && req.method === 'PUT') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach può modificare i piani' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);

    /* Il client manda solo le voci cambiate (`collections`): così due persone
       che scrivono non si sovrascrivono l'intero archivio, e il salvataggio non
       cresce con tutta la storia. Il formato vecchio (documento intero) resta
       accettato, perché una pagina già aperta può ancora usarlo. */
    if (body && body.collections && typeof body.collections === 'object') {
      return applyStatePatch(res, sess, req, body);
    }

    if (!body || !Array.isArray(body.foods) || !Array.isArray(body.schemes) || !Array.isArray(body.athletes) ||
        (body.savedStudies !== undefined && !Array.isArray(body.savedStudies))) {
      return sendJson(res, 400, { error: 'formato non valido' });
    }

    /* Il divieto vale anche qui: chi non scrive gli atleti non li toglie
       mandando la propria copia intera dello stato. */
    if (!access.can(sess.role, 'athletes:write') && removesAthletes(body)) {
      return sendJson(res, 403, {
        error: 'eliminare un atleta spetta al coach o all’amministratore',
        code: 'athletes-role-required'
      });
    }

    const beforeWrite = JSON.parse(JSON.stringify(state));
    const beforeSessions = [...sessions.entries()];
    let incoming;
    try { incoming = migrateState(fieldcrypto.openState(body, process.env).state); }
    catch (e) {
      const future = Number(body.schemaVersion || 1) > CURRENT_SCHEMA_VERSION;
      return sendJson(res, future ? 409 : 400, { error: e.message });
    }

    /* La separazione dei compiti vale anche col documento intero: una pagina
       vecchia manda tutto l'archivio, e il coach non deve cambiare la
       nutrizione passando di lì. Le collezioni identiche passano: quella
       pagina manda il proprio piano di allenamento, non la dieta. */
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) {
      const changedNutrition = ['foods', 'schemes', 'recipes'].filter(function (name) {
        return Array.isArray(incoming[name]) &&
          statePatchBook.canonical(incoming[name]) !== statePatchBook.canonical(state[name]);
      });
      if (changedNutrition.length) {
        return sendJson(res, 403, {
          error: 'la nutrizione la modifica il nutrizionista: questo coach non può',
          code: 'nutrition-role-required'
        });
      }
    }
    /* La dieta di ogni giorno (`week`) è del nutrizionista, il carico (`dayLoad`)
       del coach: chi manda l'archivio intero non cambia l'una o l'altra. */
    if (settings().separationOfDuties) {
      const sameIn = function (field, row, previous) {
        if (!Array.isArray(row[field])) return Array.isArray(previous[field]) && previous[field].length > 0;
        return statePatchBook.canonical(row[field]) !== statePatchBook.canonical(Array.isArray(previous[field]) ? previous[field] : []);
      };
      const scalarIn = function (field, row, previous) {
        return statePatchBook.canonical(row[field] === undefined ? null : row[field]) !==
          statePatchBook.canonical(previous[field] === undefined ? null : previous[field]);
      };
      const findPrev = function (a) { return state.athletes.find(function (x) { return x && x.id === a.id; }) || null; };
      if (!access.isNutritionist(sess.role) && incoming.athletes.some(function (a) {
        const previous = a ? findPrev(a) : null;
        if (!previous) return false;
        return ['week','restrictions','supplements'].some(function(f){ return sameIn(f,a,previous); }) ||
          ['base', 'nutritionMode', 'allergens','macroMode','macroP','macroC','macroF','overrides'].some(function (field) { return scalarIn(field, a, previous); });
      })) {
        return sendJson(res, 403, {
          error: 'la dieta la decide il nutrizionista: questa persona non può cambiarla',
          code: 'nutrition-role-required'
        });
      }
      if (!access.isCoachRole(sess.role) && incoming.athletes.some(function (a) {
        const previous = a ? findPrev(a) : null;
        return !!previous && (sameIn('dayLoad', a, previous) || ['weightGoal','carbPeriodization'].some(function(f){ return scalarIn(f,a,previous); }));
      })) {
        return sendJson(res, 403, {
          error: 'il carico di allenamento lo decide il coach: questa persona non può cambiarlo',
          code: 'training-role-required'
        });
      }
    }

    const fullGuard = stateWriteGuard(sess, incoming.athletes, Array.isArray(incoming.racePlans) ? incoming.racePlans : []);
    if (fullGuard) return sendJson(res, fullGuard.code, { error: fullGuard.error, code: fullGuard.codeName });
    /* le note e i check-in scritti dagli atleti non devono andare persi
       quando il coach salva la sua copia dello stato */
    const prevById = {};
    state.athletes.forEach((a) => { prevById[a.id] = a; });
    incoming.athletes.forEach((a) => {
      const p = prevById[a.id];
      if (p) preserveAthlete(a, p, sess);
      else sanitizeNewAthlete(a, sess);
    });

    state.foods = incoming.foods;
    /* Gli alimenti nuovi del catalogo raggiungono anche gli archivi creati da
       una versione precedente (era il motivo delle ricette con ingredienti
       "non più in libreria"); quelli eliminati dall'amministratore restano
       eliminati. */
    const removedIds = Array.from(new Set(
      (Array.isArray(state.removedFoodIds) ? state.removedFoodIds : [])
        .concat(Array.isArray(incoming.removedFoodIds) ? incoming.removedFoodIds : [])
    )).slice(0, 5000);
    state.removedFoodIds = removedIds;
    ensureFoodCatalog();
    state.schemes = incoming.schemes;
    state.athletes = incoming.athletes;
    /* Gli inviti di atleti eliminati non servono più. */
    state.invites = (state.invites || []).filter(function (invite) {
      return invite && state.athletes.some(function (a) { return a.id === invite.athleteId; });
    });
    if (Array.isArray(incoming.savedStudies)) {
      state.savedStudies = incoming.savedStudies.map(evidenceBook.cleanStudy).filter(Boolean);
    }
    /* Un ripristino da copia riporta anche le bozze da condivisione: restano
       voci della persona, non un salvataggio del coach. Lo staff che non è
       amministratore riporta solo le proprie: quelle degli altri restano come
       sono, così un archivio intero non le sostituisce né le cancella. */
    if (Array.isArray(incoming.shareDrafts)) {
      const cleanedDrafts = incoming.shareDrafts.map(shareBook.cleanDraft).filter(Boolean);
      if (sess.role === 'admin') {
        state.shareDrafts = cleanedDrafts;
      } else {
        const mineKey = shareBook.ownerKeyOf(shareOwnerOf(sess));
        const others = (state.shareDrafts || []).filter(function (row) { return row && row.ownerKey !== mineKey; });
        const mine = cleanedDrafts.filter(function (row) { return row.ownerKey === mineKey; }).slice(-shareBook.MAX_DRAFTS);
        state.shareDrafts = others.concat(mine);
      }
    }
    if (Array.isArray(incoming.groups)) state.groups = incoming.groups;
    if (Array.isArray(incoming.challenges)) {
      state.challenges = incoming.challenges.map(challengesBook.cleanStored).filter(Boolean);
    }
    pruneScheduledNotifs();
    pruneChallenges();
    pruneProgressShares();
    if (Array.isArray(incoming.recipes)) state.recipes = incoming.recipes;
    if (Array.isArray(incoming.racePlans)) state.racePlans = incoming.racePlans;
    /* notifications è di sola competenza del server: un salvataggio del coach
       non deve cancellare i messaggi appena creati da /api/notify-group né
       riportare a "non letto" quelli già letti dagli atleti. */
    state.schemaVersion = CURRENT_SCHEMA_VERSION;
    state.updatedAt = Date.now();
    /* Come per la modifica a pezzi: un accesso mancante si ricrea senza
       password, e nessuno crede di conoscerne una. */
    state.auth = rebuildAuth(state.auth || {}, state.athletes, { recover: true });
    cleanupRemovedAthletes(beforeWrite.athletes);
    if (!(await persist())) { state = beforeWrite; restoreSessionMap(beforeSessions); return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' }); }
    await attachmentDeletes.drain(state, persist);
    /* La risposta non deve rimandare al browser i token che la lettura filtra. */
    return sendJson(res, 200, {
      ok: true,
      auth: security.publicAuth(state.auth),
      foods: state.foods,
      athletes: sanitizeStateForClient({ athletes: state.athletes }).athletes
    });
  }

  if (pathname === '/api/checkin' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const a = state.athletes.find((x) => x.id === sess.athleteId);
    if (!a) return sendJson(res, 404, { error: 'atleta non trovato' });

    /* La coda offline può ritentare lo stesso check-in dopo un'assenza di rete:
       l'identificativo dell'operazione lo registra una volta sola. */
    const clientId = String((body && body.clientId) || '').trim();
    const opKey = /^[a-zA-Z0-9_-]{12,80}$/.test(clientId) ? 'checkin:' + clientId : '';
    if (!Array.isArray(a.diaryOps)) a.diaryOps = [];
    if (opKey && a.diaryOps.some(function (op) { return op && op.id === opKey; })) {
      return sendJson(res, 200, { ok: true, duplicate: true, log: a.log || [], weight: a.weight });
    }

    /* Il check-in porta peso, sonno ed energia: sono dati di salute, quindi
       senza il consenso esplicito non si registra nulla. Il client mostra il
       riquadro del consenso e riprova dopo l'accettazione. */
    if (!healthConsentOf(a).granted) {
      return sendJson(res, 409, {
        error: 'serve il consenso ai dati di salute: aprilo dal profilo e accettalo, poi registra il check-in',
        code: 'health-consent'
      });
    }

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
    /* Dati facoltativi di benessere: FC a riposo e HRV dalla fascia o dall'orologio. */
    const restingHrRaw = body && body.restingHr;
    const restingHrValue = restingHrRaw == null || restingHrRaw === '' ? NaN : Number(restingHrRaw);
    const restingHr = Number.isFinite(restingHrValue) && restingHrValue >= 25 && restingHrValue <= 120 ? Math.round(restingHrValue) : null;
    const hrvRaw = body && body.hrv;
    const hrvValue = hrvRaw == null || hrvRaw === '' ? NaN : Number(hrvRaw);
    const hrv = Number.isFinite(hrvValue) && hrvValue >= 0 && hrvValue <= 400 ? Math.round(hrvValue) : null;
    const sorenessValue = Number(body && body.soreness);
    const soreness = Number.isInteger(sorenessValue) && sorenessValue >= 1 && sorenessValue <= 5 ? sorenessValue : null;
    if (!hasWeight && energy == null && sleepHours == null && !adherence && !note && restingHr == null && hrv == null && soreness == null) {
      return sendJson(res, 400, { error: 'inserisci almeno un dato nel check-in' });
    }

    a.log = a.log || [];
    a.log.push({
      id: crypto.randomBytes(4).toString('hex'),
      date: today(),
      at: Date.now(),
      weight: hasWeight ? Math.round(weight * 10) / 10 : null,
      energy: energy,
      sleepHours: sleepHours,
      adherence: adherence,
      restingHr: restingHr,
      hrv: hrv,
      soreness: soreness,
      note: note,
      author: 'atleta'
    });
    if (hasWeight) a.weight = Math.round(weight * 10) / 10;
    if (opKey) {
      const retained = a.diaryOps.filter(function (op) { return op && Number(op.at) > Date.now() - 7 * 86400000; });
      a.diaryOps = retained.concat({ id: opKey, at: Date.now() }).slice(-1000);
    }

    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    const summary = [
      hasWeight ? a.weight + ' kg' : '',
      energy ? 'energia ' + energy + '/5' : '',
      sleepHours != null ? 'sonno ' + sleepHours + ' h' : '',
      restingHr ? 'FC riposo ' + restingHr : ''
    ].filter(Boolean).join(' · ');
    void notifyCoachOfAthlete(a, 'check-in', summary || note || 'nuovo check-in');
    return sendJson(res, 200, { ok: true, log: a.log, weight: a.weight });
  }

  /* ==================== report e adattamento ==================== */
  if (pathname === '/api/athlete/report' && req.method === 'GET') {
    let athleteId = sess.role === 'atleta' ? sess.athleteId : '';
    if (sess.role !== 'atleta') {
      if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
      athleteId = String((searchParams && searchParams.get('athleteId')) || '');
    }
    const athlete = state.athletes.find(function (a) { return a.id === athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const wanted = String((searchParams && searchParams.get('month')) || '');
    const month = /^\d{4}-\d{2}$/.test(wanted) ? wanted : today().slice(0, 7);
    const doc = reportBook.buildReport({ athlete: athlete, month: month, now: Date.now() });
    if (!doc) return sendJson(res, 400, { error: 'mese non valido' });
    const pdf = reportBook.buildPdf(doc);
    const slug = String(athlete.name || athleteId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'atleta';
    res.writeHead(200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment; filename="fuel-coach-' + slug + '-' + month + '.pdf"',
      'Cache-Control': 'no-store',
      'Content-Length': pdf.length
    });
    res.end(pdf);
    audit(auditFrom(req, sess, 'report', athleteId, { month: month }));
    return true;
  }

  /* Il file ZWO di una seduta: lo scarica il coach, o l'atleta a cui è
     assegnata, e lo carica su Zwift o sul suo rullo. Il file si costruisce dai
     dati della seduta: durata e carico. */
  if (pathname === '/api/calendar/workout.zwo' && req.method === 'GET') {
    const eventId = String((searchParams && searchParams.get('id')) || '');
    const eventsList = state.calendar && Array.isArray(state.calendar.events) ? state.calendar.events : [];
    const session = eventsList.find(function (row) { return row && row.id === eventId; }) || null;
    if (!session) return sendJson(res, 404, { error: 'seduta non trovata' });
    /* Prima di chi guarda: chi non è della seduta non deve nemmeno sapere che
       tipo è (una gara rispondeva 400, cioè «esiste ed è una gara»). */
    if (sess.role === 'atleta') {
      if (!Array.isArray(session.athleteIds) || session.athleteIds.indexOf(sess.athleteId) < 0) {
        return sendJson(res, 403, { error: 'questa seduta non è tua' });
      }
    } else if (!access.isStaff(sess.role)) {
      return sendJson(res, 403, { error: 'accesso non consentito' });
    }
    if (session.type !== 'allenamento') return sendJson(res, 400, { error: 'il file ZWO esiste per una seduta di allenamento', code: 'workout-not-training' });
    const file = workoutBook.zwo(session);
    if (file.error) return sendJson(res, 400, { error: file.error, code: 'workout-not-usable' });
    res.writeHead(200, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + file.name + '"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(file.xml)
    });
    res.end(file.xml);
    audit(auditFrom(req, sess, 'workout.zwo', session.id, { minutes: file.minutes, load: file.load }));
    return true;
  }

  /* La seduta sul calendario Intervals.icu dell'atleta. Il file è lo stesso
     ZWO, mandato come contenuto dell'evento: Intervals lo converte nei suoi
     passi e, se l'atleta collega il suo Garmin, lo manda all'orologio. La
     chiave è quella personale dell'atleta: l'app non ha un account suo e non
     spende niente. Ripubblicare la stessa seduta la aggiorna (`uid`). */
  if (pathname === '/api/calendar/intervals' && req.method === 'POST') {
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    if (sess.role !== 'atleta' && !access.canWriteTraining(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'la seduta è del coach: il nutrizionista non la manda', code: 'training-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const eventsList = state.calendar && Array.isArray(state.calendar.events) ? state.calendar.events : [];
    const session_ = eventsList.find(function (row) { return row && row.id === String(body.id || ''); }) || null;
    if (!session_) return sendJson(res, 404, { error: 'seduta non trovata' });
    if (sess.role === 'atleta' &&
        (!Array.isArray(session_.athleteIds) || session_.athleteIds.indexOf(sess.athleteId) < 0)) {
      return sendJson(res, 403, { error: 'questa seduta non è tua' });
    }
    const targetId = String(
      body.athleteId ||
      (Array.isArray(session_.athleteIds) ? session_.athleteIds[0] : '') ||
      (sess.role === 'atleta' ? sess.athleteId : '')
    );
    const target = state.athletes.find(function (a) { return a.id === targetId; }) || null;
    if (!target) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (!canOperateAthleteConnection(sess, target)) {
      return sendJson(res, 403, { error: 'la chiave Intervals.icu la usa solo l’atleta, l’amministratore o il coach proprietario', code: 'connection-owner-required' });
    }
    /* Prima la seduta: se non è una seduta utilizzabile è quello il motivo da
       dire, non «non c'è la chiave». */
    const plan = workoutBook.intervalsEvent(session_);
    if (plan.error) return sendJson(res, 400, { error: plan.error, code: 'workout-not-usable' });
    const slot = target.integrations && target.integrations.intervals;
    const intervalsKey = intervalsApiKey(slot);
    if (!slot || !intervalsKey) {
      return sendJson(res, 400, {
        error: 'l’atleta non ha collegato Intervals.icu: la chiave personale si mette nel suo Profilo → Connessioni',
        code: 'intervals-not-connected'
      });
    }
    const previous = session_.intervals ? JSON.parse(JSON.stringify(session_.intervals)) : null;
    let pushed = null;
    try {
      pushed = await integrations.intervalsPushEvent(intervalsKey, slot.athleteId, plan);
    } catch (e) {
      return sendJson(res, 502, { error: 'Intervals.icu: ' + ((e && e.message) || 'non raggiungibile'), code: 'intervals-failed' });
    }
    session_.intervals = { id: (pushed && pushed.id) || 0, uid: plan.uid, athleteId: target.id, pushedAt: Date.now() };
    state.updatedAt = Date.now();
    if (!(await persist())) {
      session_.intervals = previous || null;
      return sendJson(res, 503, { error: 'invio non salvato, riprova' });
    }
    audit(auditFrom(req, sess, 'workout.intervals', session_.id, { athleteId: target.id, uid: plan.uid }));
    return sendJson(res, 200, { ok: true, uid: plan.uid, athleteId: target.id, intervals: session_.intervals });
  }

  /* La stessa seduta strutturata verso Garmin, COROS o Suunto, quando il
     collegamento dell'atleta lo consente. L'esito e l'ultima sincronizzazione
     restano sulla seduta, senza cambiarne durata, carico o orario. */
  if (pathname === '/api/calendar/workout/send' && req.method === 'POST') {
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    if (sess.role !== 'atleta' && !access.canWriteTraining(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, { error: 'la seduta è del coach: il nutrizionista non la manda', code: 'training-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const provider = String(body.provider || '').toLowerCase();
    const info = workoutBook.deliveryProvider(provider);
    if (!info) return sendJson(res, 400, { error: 'servizio di invio sconosciuto', code: 'workout-provider-unknown' });
    const eventsList = state.calendar && Array.isArray(state.calendar.events) ? state.calendar.events : [];
    const session_ = eventsList.find(function (row) { return row && row.id === String(body.id || ''); }) || null;
    if (!session_) return sendJson(res, 404, { error: 'seduta non trovata' });
    if (sess.role === 'atleta' &&
        (!Array.isArray(session_.athleteIds) || session_.athleteIds.indexOf(sess.athleteId) < 0)) {
      return sendJson(res, 403, { error: 'questa seduta non è tua' });
    }
    const targetId = String(
      body.athleteId ||
      (Array.isArray(session_.athleteIds) ? session_.athleteIds[0] : '') ||
      (sess.role === 'atleta' ? sess.athleteId : '')
    );
    const target = state.athletes.find(function (a) { return a.id === targetId; }) || null;
    if (!target) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (!canOperateAthleteConnection(sess, target)) {
      return sendJson(res, 403, { error: 'il collegamento del servizio lo usa solo l’atleta, l’amministratore o il coach proprietario', code: 'connection-owner-required' });
    }
    const prepared = workoutBook.providerWorkout(provider, session_);
    if (prepared.error) return sendJson(res, 400, { error: prepared.error, code: 'workout-not-usable' });
    const slot = target.integrations && target.integrations[provider];
    const availability = workoutBook.deliveryAvailability(provider, slot);
    if (!availability.ready) {
      return sendJson(res, 400, {
        error: info.label + ': ' + (availability.reason || 'collegamento non disponibile'),
        code: provider + (availability.connected ? '-not-ready' : '-not-connected')
      });
    }
    const providerCall = await (async function () {
      if (provider === 'garmin') {
        const token = await connectionRoutes.garminAccessToken({ save: persist }, slot);
        if (token.error) {
          slot.needsReauth = !!token.needsReauth;
          slot.error = token.error;
          state.updatedAt = Date.now();
          try { await persist(); } catch (e) { /* l'errore del token resta nel messaggio */ }
          return { error: info.label + ': ' + token.error, code: 'garmin-not-ready' };
        }
        return { run: function () { return integrations.garminPushWorkout(token.token, prepared, (oauthBook.PROVIDERS.garmin && oauthBook.PROVIDERS.garmin.apiBase) || 'https://personal.connectapi.garmin.com'); } };
      }
      let accessToken = secretsBook.open(slot.sealedAccess || slot.sealedToken || '', process.env);
      if (!accessToken) return { error: info.label + ': token non leggibile, ricollega il servizio', code: provider + '-not-ready' };
      const credentials = connectionRoutes.appCredentials(state, provider);
      if (oauthBook.needsRefresh({ expiresAt: slot.expiresAt }) && slot.sealedRefresh) {
        const refreshed = await connectionRoutes.refreshAccessToken({ save: persist }, target, provider, slot, credentials);
        if (refreshed.error) return { error: info.label + ': ' + refreshed.error, code: provider + '-not-ready' };
        accessToken = refreshed.accessToken;
      }
      if (provider === 'coros') {
        const openId = String(slot.userId || slot.openId || '');
        return { run: function () { return integrations.corosPushWorkout(accessToken, openId, prepared); } };
      }
      const subscriptionKey = String(credentials.subscriptionKey || secretsBook.open(slot.sealedSubscriptionKey || '', process.env) || '');
      if (!subscriptionKey) return { error: info.label + ': manca la chiave di sottoscrizione (SUUNTO_SUBSCRIPTION_KEY)', code: 'suunto-not-ready' };
      return { run: function () { return integrations.suuntoPushGuide(accessToken, subscriptionKey, prepared); } };
    })();
    if (providerCall.error) return sendJson(res, 400, { error: providerCall.error, code: providerCall.code });
    let sent = null;
    let failure = '';
    try {
      sent = await providerCall.run();
    } catch (e) {
      failure = (e && e.message) || 'servizio non raggiungibile';
    }
    const previousSends = session_.workoutSends && typeof session_.workoutSends === 'object'
      ? JSON.parse(JSON.stringify(session_.workoutSends))
      : null;
    const previousRow = previousSends && previousSends[provider] ? previousSends[provider] : null;
    const at = Date.now();
    const row = {
      provider: provider,
      ok: !failure,
      outcome: failure ? 'failed' : 'sent',
      error: failure ? String(failure).slice(0, 300) : '',
      at: at,
      lastSync: failure ? (previousRow && previousRow.lastSync ? Number(previousRow.lastSync) : 0) : at,
      externalId: !failure && sent && sent.id != null ? String(sent.id).slice(0, 120) : ''
    };
    const nextSends = Object.assign({}, previousSends || {});
    nextSends[provider] = row;
    session_.workoutSends = nextSends;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      if (previousSends) session_.workoutSends = previousSends;
      else delete session_.workoutSends;
      return sendJson(res, 503, { error: 'invio non salvato, riprova', code: 'workout-send-not-saved' });
    }
    audit(auditFrom(req, sess, 'workout.send', session_.id, { athleteId: target.id, provider: provider, outcome: row.outcome }));
    return sendJson(res, 200, {
      ok: row.ok,
      provider: provider,
      label: info.label,
      outcome: row.outcome,
      error: row.error,
      at: row.at,
      lastSync: row.lastSync,
      send: row,
      event: session_
    });
  }

  if (pathname === '/api/athlete/base' && req.method === 'POST') {
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) return sendJson(res, 403, { error: 'il fabbisogno lo decide il nutrizionista', code: 'nutrition-role-required' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const athlete = state.athletes.find(function (a) { return a.id === String(body.athleteId || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const base = Math.round(Number(body.base));
    if (!Number.isFinite(base) || base < 800 || base > 8000) return sendJson(res, 400, { error: 'fabbisogno fuori intervallo (800–8000 kcal)' });
    const previous = Number(athlete.base) || 0;
    athlete.base = base;
    state.updatedAt = Date.now();
    if (!(await persist())) { athlete.base = previous; return sendJson(res, 503, { error: 'modifica non salvata' }); }
    audit(auditFrom(req, sess, 'athlete.base', athlete.id, { from: previous, to: base }));
    return sendJson(res, 200, { ok: true, base: base });
  }

  /* Modelli di settimana: una settimana di schemi salvata e riusata su un altro
     atleta. Salvare, leggere ed eliminare un modello non assegna niente; applicarlo
     sì: scrive la dieta dei sette giorni, quindi con la separazione accesa lo fa
     chi nutre. */
  if (pathname === '/api/plan-templates') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'riservato a coach e amministratore' });
    if (req.method === 'GET') {
      const rows = (Array.isArray(state.planTemplates) ? state.planTemplates : []).map(function (row) {
        return { id: row.id, name: row.name, createdAt: row.createdAt, by: row.by, days: (row.week || []).filter(Boolean).length };
      });
      return sendJson(res, 200, { templates: rows });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'metodo non consentito' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const athlete = state.athletes.find(function (a) { return a.id === String(body.athleteId || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name) return sendJson(res, 400, { error: 'dai un nome al modello' });
    const week = (Array.isArray(athlete.week) ? athlete.week : []).slice(0, 7).map(function (id) { return id || ''; });
    if (!week.some(Boolean)) return sendJson(res, 400, { error: 'assegna almeno un giorno del piano prima di salvarlo' });
    const used = Array.from(new Set(week.filter(Boolean)));
    const schemes = state.schemes.filter(function (s) { return used.indexOf(s.id) >= 0; }).map(function (s) { return JSON.parse(JSON.stringify(s)); });
    if (!schemes.length) return sendJson(res, 400, { error: 'i giorni del piano non puntano a schemi validi' });
    if (!Array.isArray(state.planTemplates)) state.planTemplates = [];
    if (state.planTemplates.length >= 20) return sendJson(res, 400, { error: 'massimo 20 modelli: elimina quelli che non usi' });
    const previous = JSON.parse(JSON.stringify(state.planTemplates));
    const row = {
      id: 'pt_' + crypto.randomBytes(4).toString('hex'),
      name: name,
      createdAt: Date.now(),
      by: sess.staffId || sess.role,
      week: week,
      schemes: schemes
    };
    state.planTemplates.push(row);
    state.updatedAt = Date.now();
    if (!(await persist())) { state.planTemplates = previous; return sendJson(res, 503, { error: 'modello non salvato' }); }
    audit(auditFrom(req, sess, 'plan-template.create', row.id, { name: name }));
    return sendJson(res, 200, { ok: true, template: { id: row.id, name: row.name, createdAt: row.createdAt, by: row.by, days: week.filter(Boolean).length }, templates: state.planTemplates.map(function (t) { return { id: t.id, name: t.name, createdAt: t.createdAt, by: t.by, days: (t.week || []).filter(Boolean).length }; }) });
  }

  if (pathname === '/api/plan-templates/apply' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'riservato a coach e amministratore' });
    /* Applicare un modello assegna la dieta dei sette giorni: è nutrizione, e con
       la separazione accesa la fa chi nutre. */
    if (!access.canWriteNutrition(sess.role, settings().separationOfDuties)) {
      return sendJson(res, 403, {
        error: 'il modello assegna la dieta: con la separazione lo applica il nutrizionista',
        code: 'nutrition-role-required'
      });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const template = (state.planTemplates || []).find(function (t) { return t.id === String(body.id || ''); });
    if (!template) return sendJson(res, 404, { error: 'modello non trovato' });
    const athlete = state.athletes.find(function (a) { return a.id === String(body.athleteId || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const previousSchemes = JSON.parse(JSON.stringify(state.schemes));
    const previousWeek = (Array.isArray(athlete.week) ? athlete.week : []).slice();
    const known = new Set(state.schemes.map(function (s) { return s.id; }));
    (template.schemes || []).forEach(function (scheme) {
      if (scheme && scheme.id && !known.has(scheme.id)) { state.schemes.push(JSON.parse(JSON.stringify(scheme))); known.add(scheme.id); }
    });
    athlete.week = (template.week || []).slice(0, 7).map(function (id) { return id || ''; });
    while (athlete.week.length < 7) athlete.week.push('');
    state.updatedAt = Date.now();
    if (!(await persist())) { state.schemes = previousSchemes; athlete.week = previousWeek; return sendJson(res, 503, { error: 'modello non applicato' }); }
    pushNotificationTo('plan', athlete.id, 'È stato applicato il modello «' + template.name + '» alla tua settimana.', { templateId: template.id });
    audit(auditFrom(req, sess, 'plan-template.apply', athlete.id, { templateId: template.id }));
    return sendJson(res, 200, { ok: true, week: athlete.week });
  }

  if (pathname === '/api/plan-templates/delete' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'riservato a coach e amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const previous = JSON.parse(JSON.stringify(state.planTemplates || []));
    const before = previous.length;
    state.planTemplates = previous.filter(function (t) { return t.id !== String(body.id || ''); });
    if (state.planTemplates.length === before) return sendJson(res, 404, { error: 'modello non trovato' });
    state.updatedAt = Date.now();
    if (!(await persist())) { state.planTemplates = previous; return sendJson(res, 503, { error: 'modello non eliminato' }); }
    audit(auditFrom(req, sess, 'plan-template.delete', String(body.id || '')));
    return sendJson(res, 200, { ok: true, templates: state.planTemplates.map(function (t) { return { id: t.id, name: t.name, createdAt: t.createdAt, by: t.by, days: (t.week || []).filter(Boolean).length }; }) });
  }

  if (pathname === '/api/plan/adaptation' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'riservato a coach e amministratore' });
    const athlete = state.athletes.find(function (a) { return a.id === String((searchParams && searchParams.get('athleteId')) || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, Object.assign({ athleteId: athlete.id }, adaptationBook.propose({ athlete: athlete, foods: state.foods, today: today() })));
  }

  /* Annotazioni del coach sull'andamento: l'atleta le vede, così sa perché la
     linea si è mossa. Non sono dati sanitari nuovi: sono contesto. */
  if (pathname === '/api/annotations') {
    /* In scrittura l'atleta viaggia nel corpo, in lettura nella query. */
    const annotationBody = req.method === 'POST' ? ((await bodyJson(req)) || {}) : {};
    let athleteId = sess.role === 'atleta' ? sess.athleteId : String(annotationBody.athleteId || (searchParams && searchParams.get('athleteId')) || '');
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    const athlete = state.athletes.find(function (a) { return a.id === athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (req.method === 'GET') {
      return sendJson(res, 200, { annotations: Array.isArray(athlete.annotations) ? athlete.annotations.slice(-100) : [] });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'metodo non consentito' });
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'le annotazioni le scrive il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = annotationBody;
    const text = String(body.text || '').trim().slice(0, 300);
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date || '')) ? String(body.date) : today();
    if (!text) return sendJson(res, 400, { error: 'scrivi l’annotazione' });
    if (!Array.isArray(athlete.annotations)) athlete.annotations = [];
    const row = { id: 'an_' + crypto.randomBytes(4).toString('hex'), date: date, text: text, at: Date.now(), by: sess.staffId ? 'staff' : sess.role };
    athlete.annotations.push(row);
    if (athlete.annotations.length > 200) athlete.annotations = athlete.annotations.slice(-200);
    state.updatedAt = Date.now();
    if (!(await persist())) { athlete.annotations = athlete.annotations.filter(function (x) { return x.id !== row.id; }); return sendJson(res, 503, { error: 'annotazione non salvata' }); }
    pushNotificationTo('annotation', athlete.id, 'Il coach ha aggiunto una nota sul ' + date + ': ' + text.slice(0, 120), { date: date });
    audit(auditFrom(req, sess, 'annotation.create', athlete.id, { date: date }));
    return sendJson(res, 200, { ok: true, annotation: row, annotations: athlete.annotations.slice(-100) });
  }

  /* Errori lato client: finiscono nel registro e vengono contati per firma, così
     un guasto che colpisce dieci volte si vede come dieci e non come dieci righe
     da leggere in Amministrazione → Panoramica. */
  if (pathname === '/api/client-error' && req.method === 'POST') {
    const body = (await bodyJson(req)) || {};
    const message = String(body.message || '').slice(0, 300);
    if (!message) return sendJson(res, 400, { error: 'messaggio mancante' });
    const previous = Array.isArray(state.clientErrors) ? JSON.parse(JSON.stringify(state.clientErrors)) : [];
    state.clientErrors = clientErrorsBook.count(previous, { message: message, url: String(body.url || '').slice(0, 200) });
    audit(auditFrom(req, sess, 'client-error', String(body.url || '').slice(0, 200), { message: message, app: APP_VERSION }));
    /* Il conteggio non deve far attendere chi ha appena avuto un errore. */
    if (storageReady) persist().catch(function () { state.clientErrors = previous; });
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== i miei dati ==================== */
  if (pathname === '/api/me/export' && req.method === 'GET') {
    let athleteId = sess.role === 'atleta' ? sess.athleteId : '';
    if (sess.role !== 'atleta') {
      if (sess.role !== 'admin') return sendJson(res, 403, { error: 'accesso non consentito' });
      athleteId = String((searchParams && searchParams.get('athleteId')) || '');
    }
    const athlete = state.athletes.find(function (a) { return a.id === athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const text = JSON.stringify(privacyBook.athleteExport(state, athlete, { now: Date.now() }), null, 1);
    const slug = String(athlete.name || athleteId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'atleta';
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-' + slug + '-' + today() + '.json"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(text)
    });
    res.end(text);
    audit(auditFrom(req, sess, 'me.export', athleteId));
    return true;
  }

  if (pathname === '/api/me/delete' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    if (String(body.confirm || '') !== 'ELIMINA') return sendJson(res, 400, { error: 'scrivi ELIMINA per confermare' });
    let athleteId = '';
    let by = '';
    if (sess.role === 'atleta') {
      athleteId = sess.athleteId;
      by = 'atleta';
      const entry = state.auth && state.auth[athleteId];
      if (!entry || !verifyPass(String(body.password || ''), entry.password)) {
        return sendJson(res, 403, { error: 'password non valida' });
      }
    } else if (sess.role === 'admin') {
      athleteId = String(body.athleteId || '');
      by = 'admin';
    } else {
      return sendJson(res, 403, { error: 'solo l’atleta o l’amministratore' });
    }
    const previousState = JSON.parse(JSON.stringify(state));
    const removed = privacyBook.removeAthlete(state, athleteId, { by: by });
    if (!removed) return sendJson(res, 404, { error: 'atleta non trovato' });
    state.updatedAt = Date.now();
    if (!(await persist())) { state = previousState; return sendJson(res, 503, { error: 'cancellazione non salvata: nessun dato rimosso' }); }
    cleanupRemovedAthletes([removed.athlete]);
    await attachmentDeletes.drain(state, persist);
    revokeAccountSessions('atleta', athleteId);
    audit(auditFrom(req, sess, 'me.delete', athleteId, { by: by }));
    return sendJson(res, 200, {
      ok: true,
      receipt: removed.receipt,
      message: 'Dati eliminati. La ricevuta resta disponibile all’amministratore.'
    });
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
    a.notes.push({ id: crypto.randomBytes(4).toString('hex'), date: today(), at: Date.now(), text, author: 'atleta', vis: true });
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    void notifyCoachOfAthlete(a, 'messaggio', text.slice(0, 300));
    return sendJson(res, 200, { ok: true, notes: a.notes });
  }

  /* ==================== Messaggi e notifiche (coach e atleta) ==================== */

  /* Conversazione: il coach la vede per ogni atleta, l'atleta la propria. */
  if (pathname === '/api/messages' && req.method === 'GET') {
    const wanted = String(searchParams.get('athleteId') || sess.athleteId || '');
    const target = access.isStaff(sess.role)
      ? state.athletes.find(function (x) { return x.id === wanted; })
      : state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!target) return sendJson(res, 404, { error: 'atleta non trovato' });
    const thread = (target.notes || []).filter(function (n) { return n && n.vis !== false && !n._deleted; });
    const unseen = thread.filter(function (n) { return n.author === 'atleta' && !n.readAt; }).length;
    return sendJson(res, 200, {
      athleteId: target.id,
      athleteName: target.name,
      messages: thread.slice(-200),
      unread: unseen,
      /* Chi c'è nel thread: per lo staff serve a sapere con chi parla l'atleta,
         per l'atleta a scegliere a chi scrivere. */
      counterparts: threadCounterparts(),
      me: access.isStaff(sess.role) ? staffAuthorOf(sess) : { id: target.id, name: target.name, role: 'atleta' },
      contact: access.isStaff(sess.role) ? sanitizeStateForClient({ athletes: [{ id: target.id, contact: target.contact || null }] }).athletes[0].contact : undefined
    });
  }

  /* Invio: il coach scrive a un atleta, l'atleta al proprio coach. Il testo
     finisce sempre nel thread dell'app; i canali scelti portano una copia. */
  if (pathname === '/api/messages' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const text = String(body.text || '').trim().slice(0, 4000);
    if (!text) return sendJson(res, 400, { error: 'scrivi un messaggio' });
    const requested = Array.isArray(body.channels)
      ? body.channels.filter(function (c) { return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0; })
      : [];

    if (access.isStaff(sess.role)) {
      /* I messaggi sono di coach, nutrizionisti e atleti: l'amministratore li
         legge dalle schede e dal registro, e non vi scrive. */
      if (sess.role === 'admin') {
        return sendJson(res, 403, {
          error: 'la messaggistica è di coach, nutrizionisti e atleti: l’amministratore la legge, non vi scrive',
          code: 'messages-no-admin'
        });
      }
      const target = state.athletes.find(function (x) { return x.id === String(body.athleteId || ''); });
      if (!target) return sendJson(res, 404, { error: 'atleta non trovato' });
      const author = staffAuthorOf(sess);
      target.notes = Array.isArray(target.notes) ? target.notes : [];
      const note = {
        id: 'n_' + crypto.randomBytes(4).toString('hex'),
        date: today(),
        at: Date.now(),
        text: text,
        author: 'coach',
        authorId: author.id,
        authorName: author.name,
        authorRole: author.role,
        vis: true,
        channels: requested
      };
      target.notes.push(note);
      state.updatedAt = Date.now();
      const delivery = requested.length && target.contact
        ? await deliverToContact(target.contact, text, requested, 'Fuel Coach · messaggio di ' + (author.name || 'coach'))
        : {};
      note.delivery = delivery;
      if (!(await persist())) return sendJson(res, 503, { error: 'messaggio non salvato, riprova' });
      audit(auditFrom(req, sess, 'message.send', target.id, { channels: requested.length, by: author.role }));
      return sendJson(res, 200, { ok: true, message: note, delivery: delivery });
    }

    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'accesso non riconosciuto' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    /* A chi scrive: un coach o un nutrizionista del thread, non l'amministratore. */
    const to = String(body.to || '');
    const staffRow = to ? staffBook.byId(state.staff, to) : null;
    if (to && (!staffRow || staffRow.disabled || THREAD_ROLES.indexOf(staffRow.role) < 0)) {
      return sendJson(res, 400, { error: 'destinatario non valido: coach o nutrizionista', code: 'messages-to' });
    }
    athlete.notes = Array.isArray(athlete.notes) ? athlete.notes : [];
    const message = {
      id: 'n_' + crypto.randomBytes(4).toString('hex'),
      date: today(),
      at: Date.now(),
      text: text,
      author: 'atleta',
      authorName: String(athlete.name || 'Atleta'),
      to: to,
      toName: staffRow ? String(staffRow.name || staffRow.user || 'Staff') : '',
      vis: true,
      channels: requested
    };
    athlete.notes.push(message);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'messaggio non salvato, riprova' });
    /* Si avvisa la persona scelta; senza scelta resta il coach, come prima. */
    if (staffRow) pushNotificationTo('message', staffRow.id, (athlete.name || 'Atleta') + ': ' + text.slice(0, 300), { athleteId: athlete.id });
    else void notifyCoachOfAthlete(athlete, 'messaggio', text.slice(0, 300));
    return sendJson(res, 200, { ok: true, message: message, delivery: {} });
  }

  /* Lettura: il lato che riceve marca i messaggi come letti. */
  if (pathname === '/api/messages/read' && req.method === 'POST') {
    const body = (await bodyJson(req)) || {};
    const athleteId = access.isStaff(sess.role) ? String(body.athleteId || '') : sess.athleteId;
    const athlete = state.athletes.find(function (x) { return x.id === athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const wantedId = body.id ? String(body.id) : '';
    let changed = 0;
    (athlete.notes || []).forEach(function (n) {
      if (!n || n._deleted) return;
      if (wantedId && n.id !== wantedId) return;
      /* il coach marca i messaggi dell'atleta, l'atleta quelli del coach */
      const incoming = access.isStaff(sess.role) ? n.author === 'atleta' : n.author === 'coach';
      if (!incoming || n.readAt) return;
      n.readAt = today();
      changed += 1;
    });
    if (changed) {
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    return sendJson(res, 200, { ok: true, changed: changed });
  }

  /* Segnale leggero per l'aggiornamento in tempo reale: conteggi e ultima attività. */
  if (pathname === '/api/pulse' && req.method === 'GET') {
    if (access.isStaff(sess.role)) {
      let unread = 0;
      let last = 0;
      state.athletes.forEach(function (a) {
        (a.notes || []).forEach(function (n) {
          if (!n || n._deleted || n.author !== 'atleta' || n.readAt) return;
          unread += 1;
          const at = Number(n.at) || (Date.parse(n.date || '') || 0);
          if (at > last) last = at;
        });
      });
      return sendJson(res, 200, { role: sess.role, unreadMessages: unread, lastActivity: last, at: Date.now() });
    }
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    let unreadAthlete = 0;
    let latest = 0;
    (athlete.notes || []).forEach(function (n) {
      if (!n || n._deleted || n.author !== 'coach') return;
      const at = Number(n.at) || (Date.parse(n.date || '') || 0);
      if (at > latest) latest = at;
      if (!n.readAt) unreadAthlete += 1;
    });
    const assignments = (athlete.assignedRecipes || []).length;
    return sendJson(res, 200, {
      role: 'atleta',
      unreadMessages: unreadAthlete,
      unreadNotifications: (state.notifications || []).filter(function (n) { return n.to === athlete.id && !n.read; }).length,
      assignedRecipes: assignments,
      lastActivity: latest,
      at: Date.now()
    });
  }

  /* ==================== Web Push (avvisi ad app chiusa) ==================== */
  /* La chiave pubblica VAPID serve al browser per sottoscriversi; la
     sottoscrizione resta legata alla persona della sessione. Il permesso del
     browser non si chiede qui: lo chiede l'app quando l'utente lo decide. */
  if (pathname === '/api/push/key' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    const vapid = pushVapid();
    const target = pushTargetOf(sess);
    return sendJson(res, 200, {
      key: vapid ? vapid.publicKey : '',
      subscribed: pushSubscriptions().some(function (row) { return row && pushMatches(row, target); })
    });
  }

  if (pathname === '/api/push/subscribe' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const clean = pushBook.normalizeSubscription(body.subscription || body);
    if (clean.error) return sendJson(res, 400, { error: clean.error });
    const target = pushTargetOf(sess);
    if (!target) return sendJson(res, 404, { error: 'profilo non trovato' });
    const vapid = pushVapid();
    if (!vapid) return sendJson(res, 503, { error: 'chiave push non disponibile: riprova tra poco' });
    const rows = pushSubscriptions();
    const before = rows.map(function (row) { return Object.assign({}, row); });
    const now = Date.now();
    const existing = rows.find(function (row) { return row && row.endpoint === clean.subscription.endpoint; });
    const row = existing || { id: 'pw_' + crypto.randomBytes(5).toString('hex'), created: now };
    row.target = target;
    row.endpoint = clean.subscription.endpoint;
    row.p256dh = clean.subscription.p256dh;
    row.auth = clean.subscription.auth;
    row.updatedAt = now;
    if (!existing) {
      rows.push(row);
      if (rows.length > 500) state.pushSubscriptions = rows.slice(-500);
    }
    state.updatedAt = now;
    if (!(await persist())) {
      state.pushSubscriptions = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
    audit(auditFrom(req, sess, 'push.subscribe', target, { ok: true, created: !existing }));
    return sendJson(res, 200, { ok: true, subscribed: true });
  }

  if (pathname === '/api/push/unsubscribe' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    /* Con l'indirizzo si toglie quella sottoscrizione; senza, tutte quelle
       della persona. Le sottoscrizioni di un altro non si toccano. */
    const endpoint = pushBook.allowedEndpoint(body.endpoint || '');
    const target = pushTargetOf(sess);
    const rows = pushSubscriptions();
    const before = rows.map(function (row) { return Object.assign({}, row); });
    let removed = 0;
    state.pushSubscriptions = rows.filter(function (row) {
      if (!row || row.target !== target) return true;
      if (endpoint && row.endpoint !== endpoint) return true;
      removed += 1;
      return false;
    });
    const still = pushSubscriptions().some(function (row) { return row && row.target === target; });
    if (!removed) return sendJson(res, 200, { ok: true, removed: 0, subscribed: still });
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.pushSubscriptions = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
    audit(auditFrom(req, sess, 'push.unsubscribe', target, { ok: true, removed: removed }));
    return sendJson(res, 200, { ok: true, removed: removed, subscribed: still });
  }


  /* Avviso di prova a se stessi: serve a dimostrare la consegna ad app
     chiusa senza un secondo account. Ritardo fino a 60 secondi per dare
     il tempo di chiudere l'app; una prova al minuto per persona. */
  if (pathname === '/api/push/test' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    const target = pushTargetOf(sess);
    if (!target) return sendJson(res, 404, { error: 'profilo non trovato' });
    const rows = pushSubscriptions().filter(function (row) { return row && pushMatches(row, target); });
    if (!rows.length) return sendJson(res, 409, { error: 'nessun avviso attivo su questo account: prima tocca Attiva' });
    const body = (await bodyJson(req)) || {};
    const delay = Math.max(0, Math.min(60, Number(body.delaySeconds) || 0));
    const now = Date.now();
    if (pushTestLast.get(target) && now - pushTestLast.get(target) < 60000) {
      return sendJson(res, 429, { error: 'prova già inviata: aspetta un minuto' });
    }
    pushTestLast.set(target, now);
    const send = function () {
      const item = pushNotificationTo('test', target,
        'Avviso di prova Fuel Coach: se lo leggi ad app chiusa, le notifiche funzionano.',
        { test: true }, true);
      void sendPushForNotification(item);
    };
    if (delay > 0) setTimeout(send, delay * 1000); else send();
    audit(auditFrom(req, sess, 'push.test', target, { subscriptions: rows.length, delaySeconds: delay }));
    return sendJson(res, 200, { ok: true, subscriptions: rows.length, delaySeconds: delay });
  }

  /* Opzioni e contatti personali: ogni lato configura i propri canali. */
  /* SEC-07: i canali personali sono di coach, amministratore (contatto
     separato) e atleta, come dicono i permessi (`channels:self`). Il
     nutrizionista e il nutricoach non ne hanno uno e non modificano quello
     del coach. I due webhook restano pubblici per necessità. */
  const channelsPath = pathname === '/api/channels' || pathname.indexOf('/api/channels/') === 0;
  const channelsWebhook = pathname === '/api/channels/telegram/webhook' || pathname === '/api/channels/whatsapp/webhook';
  const channelsDeliveries = pathname === '/api/channels/deliveries';
  if (channelsPath && !channelsWebhook && !channelsDeliveries && !access.canUsePersonalChannels(sess.role)) {
    return sendJson(res, 403, {
      error: 'i canali di notifica sono del coach, dell’amministratore e dell’atleta',
      code: 'channels-role-required'
    });
  }

  /* Registro consegne: in sola lettura, per lo staff. Il filtro per canale ed
     esito vive nella richiesta e non tocca archivio, preferenze o code. */
  if (channelsDeliveries) {
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'metodo non consentito' });
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'il registro delle consegne è dello staff' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const result = deliveryLogBook.listForClient(state.deliveryLog, {
      channel: String(searchParams.get('channel') || 'all'),
      outcome: String(searchParams.get('outcome') || 'all')
    });
    if (result.error) return sendJson(res, 400, { error: result.error });
    return sendJson(res, 200, result);
  }

  if (pathname === '/api/channels' && req.method === 'GET') {
    const owner = contactOwner(sess.role, sess.athleteId);
    if (!owner) return sendJson(res, 404, { error: 'profilo non trovato' });
    const clean = channels.normalizeContact(owner.contact, owner.contact);
    delete clean.linkCode;
    delete clean.linkCodeExpiresAt;
    return sendJson(res, 200, {
      contact: clean,
      status: channels.status(),
      botUsername: channels.config().telegram.username
    });
  }

  if (pathname === '/api/channels/contact' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const owner = contactOwner(sess.role, sess.athleteId);
    if (!owner) return sendJson(res, 404, { error: 'profilo non trovato' });
    const body = (await bodyJson(req)) || {};
    const previous = Object.assign({}, owner.contact);
    const next = channels.normalizeContact({
      email: body.email,
      whatsapp: body.whatsapp,
      telegramChatId: body.telegramChatId,
      pref: body.pref
    }, previous);
    /* Una notifica solo-telegram senza chat collegata non riceverebbe nulla. */
    if (next.pref.telegram && !next.telegramChatId) {
      return sendJson(res, 400, { error: 'collega prima Telegram con un codice, poi attiva il canale' });
    }
    if (next.pref.email && !next.email) {
      return sendJson(res, 400, { error: 'inserisci un indirizzo email valido per attivare le email' });
    }
    if (next.pref.whatsapp && !next.whatsapp) {
      return sendJson(res, 400, { error: 'inserisci un numero WhatsApp valido (con prefisso internazionale)' });
    }
    Object.assign(owner.contact, next);
    /* Per lo staff le preferenze di notifica seguono il contatto: spegnere qui
       un canale lo spegne anche là, senza che resti acceso di nascosto. */
    const staffProfile = sess.role === 'admin' ? adminProfile() : (sess.role === 'coach' ? coachProfile() : null);
    const beforeNotify = staffProfile && staffProfile.notify ? JSON.parse(JSON.stringify(staffProfile.notify)) : null;
    if (staffProfile) {
      staffProfile.notify = staffProfile.notify && typeof staffProfile.notify === 'object' ? staffProfile.notify : {};
      staffProfile.notify.channels = ['app'].concat(['email', 'telegram', 'whatsapp'].filter(function (channel) {
        return next.pref[channel] === true;
      }));
    }
    state.updatedAt = Date.now();
    if (!(await persist())) {
      Object.assign(owner.contact, previous);
      if (staffProfile) {
        if (beforeNotify) staffProfile.notify = beforeNotify;
        else delete staffProfile.notify;
      }
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'channels.contact', owner.id, { channels: Object.keys(next.pref).filter(function (k) { return next.pref[k]; }) }));
    const clean = channels.normalizeContact(owner.contact, owner.contact);
    delete clean.linkCode;
    delete clean.linkCodeExpiresAt;
    return sendJson(res, 200, { ok: true, contact: clean });
  }

  /* Telegram: genera un codice monouso e restituisce il collegamento al bot. */
  if (pathname === '/api/channels/telegram-link' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const owner = contactOwner(sess.role, sess.athleteId);
    if (!owner) return sendJson(res, 404, { error: 'profilo non trovato' });
    const conf = channels.config().telegram;
    if (!conf.token) return sendJson(res, 503, { error: 'Telegram non configurato: imposta TELEGRAM_BOT_TOKEN nelle chiavi del progetto' });
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    owner.contact.linkCode = code;
    owner.contact.linkCodeExpiresAt = Date.now() + 15 * 60 * 1000;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    let username = conf.username;
    if (!username) {
      try {
        const me = await channels.telegramMe();
        username = String(me.username || '');
      } catch (e) { username = ''; }
    }
    const deepLink = username ? 'https://t.me/' + username + '?start=' + code : '';
    return sendJson(res, 200, {
      ok: true,
      code: code,
      deepLink: deepLink,
      botUsername: username,
      expiresInMinutes: 15
    });
  }

  /* Telegram: verifica del collegamento leggendo gli aggiornamenti del bot
     (ripiego quando il webhook non può essere registrato). */
  if (pathname === '/api/channels/telegram-verify' && req.method === 'POST') {
    const owner = contactOwner(sess.role, sess.athleteId);
    if (!owner) return sendJson(res, 404, { error: 'profilo non trovato' });
    if (!owner.contact.linkCode || Number(owner.contact.linkCodeExpiresAt || 0) < Date.now()) {
      return sendJson(res, 409, { error: 'codice scaduto: generane uno nuovo' });
    }
    let updates;
    try {
      updates = await channels.telegramUpdates(30);
    } catch (e) {
      return sendJson(res, 502, { error: e.message });
    }
    const wanted = owner.contact.linkCode;
    let linked = null;
    updates.forEach(function (update) {
      const parsed = channels.parseTelegramUpdate(update);
      if (!linked && parsed && parsed.code === wanted) linked = parsed;
    });
    if (!linked) {
      return sendJson(res, 404, { error: 'nessun messaggio con questo codice: apri il bot, premi Start e riprova' });
    }
    owner.contact.telegramChatId = linked.chatId;
    owner.contact.telegramName = linked.name;
    owner.contact.pref = Object.assign({}, owner.contact.pref, { telegram: true });
    owner.contact.linkCode = '';
    owner.contact.linkCodeExpiresAt = 0;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    try { await channels.deliver(owner.contact, 'Telegram collegato a Fuel Coach.', { channels: ['telegram'] }); }
    catch (e) { /* il collegamento vale anche se il saluto non parte */ }
    return sendJson(res, 200, { ok: true, telegramChatId: owner.contact.telegramChatId, telegramName: linked.name });
  }

  /* Prova di consegna sui propri canali: dice subito se la chiave funziona. */
  if (pathname === '/api/channels/test' && req.method === 'POST') {
    const owner = contactOwner(sess.role, sess.athleteId);
    if (!owner) return sendJson(res, 404, { error: 'profilo non trovato' });
    const body = (await bodyJson(req)) || {};
    const requested = Array.isArray(body.channels) && body.channels.length
      ? body.channels.filter(function (c) { return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0; })
      : ['email', 'telegram', 'whatsapp'].filter(function (c) { return owner.contact.pref && owner.contact.pref[c]; });
    if (!requested.length) return sendJson(res, 400, { error: 'attiva almeno un canale prima di inviare la prova' });
    const results = await deliverToContact(owner.contact, 'Prova di consegna da Fuel Coach: se leggi questo messaggio il canale funziona.', requested, 'Fuel Coach · prova');
    return sendJson(res, 200, { ok: true, results: results });
  }

  /* Token personale per far arrivare diario e attività da servizi esterni
     (automazioni, Health Auto Export, script personali). */
  if (pathname === '/api/ingest-token' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const revoke = String((await bodyJson(req) || {}).action || '') === 'revoke';
    athlete.integrations = athlete.integrations || {};
    if (revoke) {
      delete athlete.integrations.ingest;
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      return sendJson(res, 200, { ok: true, revoked: true });
    }
    const token = 'fc_' + crypto.randomBytes(18).toString('hex');
    athlete.integrations.ingest = {
      tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      createdAt: Date.now(),
      lastUsedAt: 0
    };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'ingest-token', athlete.id));
    return sendJson(res, 200, {
      ok: true,
      token: token,
      endpoint: '/api/ingest',
      hint: 'Invia POST /api/ingest con header Authorization: Bearer <token> e JSON { "entries": [{ "date": "2026-03-05", "meal": "Pranzo", "foodName": "…", "kcal": 650, "p": 30, "c": 80, "fat": 20 }], "water": [{ "date": "2026-03-05", "amount": 500 }] }'
    });
  }

  /* Il diario del mese in CSV: una riga per voce, con data, pasto, alimento,
     grammi, calorie, proteine, carboidrati e grassi. Solo le voci dell'atleta
     della sessione; il file non cambia l'archivio. Senza voci nel mese lo
     dice invece di scaricare un file vuoto. */
  if (pathname === '/api/diary-export' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const month = String((searchParams && searchParams.get('month')) || '');
    const out = diary.exportCsv(athlete.foodLog, { month: month });
    if (out.error) return sendJson(res, 400, { error: out.error });
    if (!out.count) return sendJson(res, 404, { error: 'nessuna voce nel mese scelto: niente da esportare' });
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-diario-' + month + '.csv"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(out.csv)
    });
    res.end(out.csv);
    audit(auditFrom(req, sess, 'diary-export', athlete.id, { month: month, rows: out.count }));
    return true;
  }

  /* I check-in del periodo in CSV: una riga per check-in, con data, peso,
     sonno, energia e FC a riposo. Solo i check-in dell'atleta della sessione;
     il file non cambia l'archivio. Senza check-in nel periodo lo dice invece
     di scaricare un file vuoto. */
  if (pathname === '/api/weights-export' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const from = String((searchParams && searchParams.get('from')) || '');
    const to = String((searchParams && searchParams.get('to')) || '');
    const out = healthBook.exportCsv(athlete.log, { from: from, to: to });
    if (out.error) return sendJson(res, 400, { error: out.error });
    if (!out.count) return sendJson(res, 404, { error: 'nessun check-in nel periodo scelto: niente da esportare' });
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-pesi-' + from + '_' + to + '.csv"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(out.csv)
    });
    res.end(out.csv);
    audit(auditFrom(req, sess, 'weights-export', athlete.id, { from: from, to: to, rows: out.count }));
    return true;
  }

  /* Elenco atleti in CSV per il coach e l'amministrazione: solo gli atleti che
     il ruolo vede (tutti quelli del suo archivio), una riga per atleta con
     utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette
     giorni. Nessuna modifica all'archivio; senza atleti lo dice. */
  if (pathname === '/api/athletes-export' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'accesso richiesto' });
    if (sess.role !== 'coach' && sess.role !== 'admin') return sendJson(res, 403, { error: 'riservato al coach e all’amministrazione' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const out = access.athletesCsv(state, { today: today() });
    if (!out.count) return sendJson(res, 404, { error: 'nessun atleta: niente da esportare' });
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-atleti.csv"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(out.csv)
    });
    res.end(out.csv);
    audit(auditFrom(req, sess, 'athletes-export', 'state', { rows: out.count }));
    return true;
  }

  if (pathname === '/api/diary-import' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const athlete = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const body = (await bodyJson(req)) || {};
    const text = String(body.csv || '');
    if (text.length < 20) return sendJson(res, 400, { error: 'incolla il contenuto di un export CSV (intestazione compresa)' });
    const source = String(body.source || 'mfp').slice(0, 40);
    const parsed = integrations.diaryParse(text, { source: source, defaultDate: today() });
    if (!parsed.entries.length && !parsed.water.length) {
      return sendJson(res, 400, { error: 'nessuna voce riconosciuta: servono le colonne data, nome e calorie' });
    }
    athlete.foodLog = Array.isArray(athlete.foodLog) ? athlete.foodLog : [];
    const known = {};
    athlete.foodLog.forEach(function (entry) { if (entry && entry.id) known[entry.id] = true; });
    let added = 0;
    parsed.entries.forEach(function (entry) {
      if (known[entry.id]) return;
      known[entry.id] = true;
      athlete.foodLog.push(entry);
      added += 1;
    });
    athlete.hydration = Array.isArray(athlete.hydration) ? athlete.hydration : [];
    let waterAdded = 0;
    parsed.water.forEach(function (day) {
      const existing = athlete.hydration.find(function (h) { return h.date === day.date && h.source === source + '-import'; });
      if (existing) { existing.amount = day.amount; return; }
      athlete.hydration.push({ id: 'h_' + crypto.randomBytes(4).toString('hex'), date: day.date, amount: day.amount, source: source + '-import', loggedAt: Date.now() });
      waterAdded += 1;
    });
    if (athlete.foodLog.length > 1500) athlete.foodLog = athlete.foodLog.slice(-1500);
    if (athlete.hydration.length > 600) athlete.hydration = athlete.hydration.slice(-600);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, added: added, water: waterAdded, skipped: parsed.entries.length - added, warnings: parsed.warnings });
  }

  if ((pathname === '/api/code' || pathname === '/api/admin/athlete-password') && req.method === 'POST') {
    /* Impostare la password di un atleta è un **accesso**, non una scrittura
       della dieta: vale per chi ha `athletes:write` (coach, nutricoach,
       amministratore) e non per il nutrizionista, che pure entra nel
       gestionale. La variante sotto `/admin/` resta del solo amministratore. */
    const canSetAthletePassword = access.can(sess.role, 'athletes:write');
    if (!canSetAthletePassword || (pathname.indexOf('/admin/') >= 0 && sess.role !== 'admin')) {
      return sendJson(res, 403, { error: 'impostare la password di un atleta spetta al coach o all’amministratore', code: 'athletes-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio non pronto' });
    const body = (await bodyJson(req)) || {};
    const entry = state.auth[body.id];
    if (!entry) return sendJson(res, 404, { error: 'accesso non trovato' });
    /* La proprietà: un atleta che ha già un coach lo tocca **solo lui**; uno
       senza coach resta a chi fa il coach finché uno se lo prende in carico (la
       migrazione non inventa proprietari). L'amministratore non è limitato. */
    if (sess.role !== 'admin') {
      const ownedAthlete = (state.athletes || []).find(function (a) { return a && a.id === body.id; }) || null;
      const ownerId = String((ownedAthlete && ownedAthlete.coachId) || '');
      if (ownerId && ownerId !== String(sess.staffId || '')) {
        return sendJson(res, 403, { error: 'questo atleta è di un altro coach', code: 'athletes-own-coach' });
      }
    }
    const next = { ...entry };
    if (body.user != null) {
      const wanted = String(body.user).trim();
      if (wanted.length < 2 || wanted.length > 80) return sendJson(res, 400, { error: 'nome utente non valido' });
      if (Object.keys(state.auth).some(id => id !== body.id && state.auth[id].user.toLowerCase() === wanted.toLowerCase()) || [COACH_USER, ADMIN_USER].some(u => u.toLowerCase() === wanted.toLowerCase())) return sendJson(res, 409, { error: 'nome utente già in uso' });
      next.user = wanted;
    }
    let fresh = body.code != null ? String(body.code) : '';
    if (fresh && (fresh.length < 8 || fresh.length > 128)) return sendJson(res, 400, { error: 'la nuova password deve avere tra 8 e 128 caratteri' });
    const generated = !fresh && (body.regenerate || pathname.indexOf('/admin/') >= 0);
    if (generated) fresh = access.generatePassword(16);
    const beforeSessions = [...sessions.entries()];
    const beforeInvites = JSON.parse(JSON.stringify(state.invites || []));
    if (fresh) { setCredential(next, fresh); revokeAccountSessions('atleta', body.id); revokeInvitesFor(body.id); }
    state.auth[body.id] = next;
    if (!(await persist())) { state.auth[body.id] = entry; state.invites = beforeInvites; restoreSessionMap(beforeSessions); return sendJson(res, 503, { error: 'salvataggio non riuscito' }); }
    audit(auditFrom(req, sess, 'athlete-credentials', body.id));
    return sendJson(res, 200, { ok: true, user: next.user, passwordSet: true, ...(generated ? { temporaryPassword: fresh } : {}) });
  }
  if (pathname === '/api/athlete-password' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!settings().allowAthleteSelfPassword) return sendJson(res, 403, { error: 'chiedi il reset al coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio non pronto' });
    const body = (await bodyJson(req)) || {};
    const entry = state.auth[sess.athleteId];
    if (!entry || !verifyPass(String(body.oldPass || ''), entry.password)) return sendJson(res, 403, { error: 'password attuale non valida' });
    const fresh = String(body.newPass || '');
    if (fresh.length < 8 || fresh.length > 128) return sendJson(res, 400, { error: 'la nuova password deve avere tra 8 e 128 caratteri' });
    const previous = { ...entry }, previousInvites = JSON.parse(JSON.stringify(state.invites || []));
    const previousSessions = revokeAccountSessions('atleta', sess.athleteId);
    setCredential(entry, fresh); revokeInvitesFor(sess.athleteId);
    if (!(await persist())) { state.auth[sess.athleteId] = previous; state.invites = previousInvites; restoreSessionMap(previousSessions);
      return sendJson(res, 503, { error: 'salvataggio non riuscito' }); }
    return sendJson(res, 200, { ok: true, loginRequired: true });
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
    /* Gli account dello staff (e quindi anche il coach, che dal 4.44.32 è una
       riga come le altre) non sono dati dimostrativi: un ripristino non deve
       togliere l'accesso alle persone. */
    state.staff = Array.isArray(previousState.staff) ? previousState.staff : state.staff;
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
    if (!Array.isArray(state.challenges)) state.challenges = [];
    if (!Array.isArray(state.notifications)) state.notifications = [];
    if (!Array.isArray(state.scheduledNotifs)) state.scheduledNotifs = [];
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
    ensureGroups();
    state.groups = (state.groups || []).filter(function (g) { return g.id !== dGid; });
    var dCancelled = pruneScheduledNotifs();
    var dRemovedChallenges = pruneChallenges();
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, {
      ok: true,
      groups: state.groups,
      cancelled: dCancelled,
      challengesRemoved: dRemovedChallenges,
      challenges: challengesView(sess)
    });
  }

  /* Sfide di gruppo: il coach sceglie gruppo, abitudine e periodo; la
     classifica si ricalcola leggendo l'archivio (solo nome e punteggio). */
  if (pathname === '/api/challenges' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'accesso richiesto' });
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    ensureGroups();
    return sendJson(res, 200, {
      challenges: challengesView(sess),
      metrics: challengesBook.metricsForClient(),
      privacyNote: challengesBook.PRIVACY_NOTE,
      today: today()
    });
  }

  if (pathname === '/api/challenges' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    ensureGroups();
    const body = (await bodyJson(req)) || {};
    const groupId = String(body.groupId || '').trim();
    const group = state.groups.find(function (g) { return g && g.id === groupId; });
    if (!group) return sendJson(res, 404, { error: 'gruppo non trovato' });
    const cleaned = challengesBook.cleanChallenge(body);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    if (state.challenges.length >= challengesBook.MAX_CHALLENGES) {
      return sendJson(res, 400, { error: 'troppe sfide in archivio (massimo ' + challengesBook.MAX_CHALLENGES + ')' });
    }
    const before = state.challenges.slice();
    const challenge = Object.assign({
      id: 'ch_' + crypto.randomBytes(4).toString('hex'),
      createdBy: sess.role,
      createdAt: Date.now()
    }, cleaned.challenge);
    state.challenges.push(challenge);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.challenges = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'challenge.create', challenge.id, { groupId: challenge.groupId, metric: challenge.metric }));
    const enriched = challengesBook.enrich(challenge, {
      groups: state.groups,
      athletes: state.athletes,
      today: today(),
      consentFor: challengeConsentFor
    });
    return sendJson(res, 200, {
      ok: true,
      challenge: enriched,
      challenges: challengesView(sess),
      metrics: challengesBook.metricsForClient(),
      privacyNote: challengesBook.PRIVACY_NOTE
    });
  }

  if (pathname === '/api/challenges' && req.method === 'DELETE') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    ensureGroups();
    const body = (await bodyJson(req)) || {};
    const id = String(body.id || '');
    const at = state.challenges.findIndex(function (ch) { return ch && ch.id === id; });
    if (at < 0) return sendJson(res, 404, { error: 'sfida non trovata' });
    const removed = state.challenges[at];
    const before = state.challenges.slice();
    state.challenges.splice(at, 1);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.challenges = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'challenge.delete', id, { groupId: removed.groupId || '' }));
    return sendJson(res, 200, { ok: true, removed: id, challenges: challengesView(sess) });
  }

  /* Condivisione in sola lettura dei progressi: l'atleta sceglie le categorie
     e la durata, riceve link e codice una sola volta (in archivio resta solo
     l'impronta del token) e può revocare subito. Chi apre il link passa dalla
     rotta pubblica `/api/progress-share/` e vede solo le categorie scelte. */
  if (pathname === '/api/progress-shares' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    ensureProgressShares();
    return sendJson(res, 200, {
      shares: progressSharesFor(sess.athleteId),
      categories: progressShareBook.CATEGORIES.map(function (row) {
        return { key: row.key, label: row.label, note: row.note };
      }),
      durations: progressShareBook.DURATIONS,
      note: progressShareBook.PUBLIC_NOTE,
      today: today()
    });
  }

  if (pathname === '/api/progress-shares' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    ensureProgressShares();
    const body = (await bodyJson(req)) || {};
    const cleaned = progressShareBook.cleanInput(body);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    const athlete = (state.athletes || []).find(function (a) { return a && a.id === sess.athleteId; });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    pruneProgressShares();
    const now = Date.now();
    const activeMine = state.progressShares.filter(function (row) {
      return row && row.athleteId === sess.athleteId && progressShareBook.statusOf(row, now) === 'active';
    });
    if (activeMine.length >= progressShareBook.MAX_SHARES) {
      return sendJson(res, 409, { error: 'limite di condivisioni attive raggiunto: revocane una' });
    }
    const token = progressShareBook.generateToken();
    if (!token) return sendJson(res, 503, { error: 'token di condivisione non generato, riprova' });
    const share = {
      id: 'pgs_' + crypto.randomBytes(5).toString('hex'),
      athleteId: athlete.id,
      tokenHash: progressShareBook.hashToken(token),
      categories: cleaned.share.categories,
      days: cleaned.share.days,
      createdAt: now,
      expiresAt: now + cleaned.share.days * 86400000,
      revokedAt: 0
    };
    const before = state.progressShares.slice();
    state.progressShares.push(share);
    state.updatedAt = now;
    if (!(await persist())) {
      state.progressShares = before;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'progress-share.create', share.id, { categories: share.categories, days: share.days }));
    return sendJson(res, 200, {
      ok: true,
      share: progressShareBook.publicView(share, { now: now }),
      token: token,
      code: token,
      url: progressShareBook.buildUrl(publicOriginOf(req), token),
      shares: progressSharesFor(athlete.id)
    });
  }

  if (pathname === '/api/progress-shares' && req.method === 'DELETE') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    ensureProgressShares();
    const body = (await bodyJson(req)) || {};
    const id = String(body.id || '');
    const share = state.progressShares.find(function (row) {
      return row && row.id === id && row.athleteId === sess.athleteId;
    });
    if (!share) return sendJson(res, 404, { error: 'condivisione non trovata' });
    const now = Date.now();
    if (progressShareBook.statusOf(share, now) === 'revoked') {
      return sendJson(res, 200, {
        ok: true,
        share: progressShareBook.publicView(share, { now: now }),
        shares: progressSharesFor(sess.athleteId)
      });
    }
    const previousRevokedAt = share.revokedAt || 0;
    share.revokedAt = now;
    state.updatedAt = now;
    if (!(await persist())) {
      share.revokedAt = previousRevokedAt;
      return sendJson(res, 503, { error: 'revoca non salvata, riprova' });
    }
    audit(auditFrom(req, sess, 'progress-share.revoke', share.id, { categories: share.categories || [] }));
    return sendJson(res, 200, {
      ok: true,
      share: progressShareBook.publicView(share, { now: now }),
      shares: progressSharesFor(sess.athleteId)
    });
  }



  if (pathname === '/api/groups/shopping' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo lo staff' });
    var sGroup = (state.groups || []).find(function (g) { return g.id === url.searchParams.get('groupId'); });
    if (!sGroup) return sendJson(res, 404, { error: 'gruppo non trovato' });
    var sIndexRaw = url.searchParams.get('index');
    var sIndex = sIndexRaw === null || sIndexRaw === '' ? null : Number(sIndexRaw);
    if (sIndex !== null && (!Number.isInteger(sIndex) || sIndex < 0 || sIndex > 6)) {
      return sendJson(res, 400, { error: 'giorno non valido' });
    }
    var sMembers = (sGroup.ids || []).map(function (id) {
      return (state.athletes || []).find(function (a) { return a.id === id; });
    }).filter(Boolean);
    var sList = nutritionBook.groupShoppingList(sMembers, state.schemes, state.foods, {
      presets: nutritionBook.normalizePresets(state.nutritionPresets, state.schemes),
      index: sIndex
    });
    return sendJson(res, 200, Object.assign({ ok: true, groupId: sGroup.id, groupName: sGroup.name }, sList, {
      text: nutritionBook.shoppingText(sList)
    }));
  }

  /* Piano collettivo del gruppo con eccezioni: anteprima con differenze
     individuali, poi una conferma applica lo schema al giorno scelto per
     tutti i membri non esclusi. Chi decide la nutrizione lo assegna; con la
     separazione accesa il coach non scrive piani. */
  if (pathname === '/api/groups/plan' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo lo staff' });
    var pPerms = access.effectivePermissions(sess.role, settings().separationOfDuties);
    if (pPerms.indexOf('*') < 0 && pPerms.indexOf('plans:write') < 0) {
      return sendJson(res, 403, { error: 'il piano alimentare è del nutrizionista', code: 'plans-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var pBody = await bodyJson(req);
    var pGroup = (state.groups || []).find(function (g) { return g.id === (pBody && pBody.groupId); });
    if (!pGroup) return sendJson(res, 404, { error: 'gruppo non trovato' });
    var pIndex = Number(pBody && pBody.index);
    if (!Number.isInteger(pIndex) || pIndex < 0 || pIndex > 6) return sendJson(res, 400, { error: 'giorno non valido' });
    var pScheme = (state.schemes || []).find(function (x) { return x.id === (pBody && pBody.schemeId); });
    if (!pScheme) return sendJson(res, 404, { error: 'schema non trovato' });
    var pExclude = Array.isArray(pBody && pBody.excludeIds) ? pBody.excludeIds.map(String) : [];
    var pRows = (pGroup.ids || []).map(function (id) {
      var athlete = (state.athletes || []).find(function (a) { return a.id === id; });
      if (!athlete) return { athleteId: id, name: id, missing: true, excluded: true };
      var currentId = Array.isArray(athlete.week) ? String(athlete.week[pIndex] || '') : '';
      var current = (state.schemes || []).find(function (x) { return x.id === currentId; });
      return {
        athleteId: athlete.id, name: athlete.name || athlete.id,
        currentSchemeId: currentId, currentSchemeName: current ? current.name : 'nessuno schema',
        mode: athlete.nutritionMode === 'auto' ? 'auto' : 'manuale',
        base: Number(athlete.base) || 0,
        changed: currentId !== pScheme.id,
        excluded: pExclude.indexOf(athlete.id) >= 0
      };
    });
    if (!pBody || pBody.confirm !== true) {
      return sendJson(res, 200, { ok: true, preview: true, groupId: pGroup.id, index: pIndex,
        schemeId: pScheme.id, schemeName: pScheme.name, rows: pRows,
        changed: pRows.filter(function (r) { return r.changed && !r.excluded; }).length });
    }
    var pTargets = pRows.filter(function (r) { return !r.missing && !r.excluded; });
    if (!pTargets.length) return sendJson(res, 400, { error: 'nessun atleta da aggiornare: tutti esclusi' });
    var pBefore = pTargets.map(function (r) {
      var athlete = (state.athletes || []).find(function (a) { return a.id === r.athleteId; });
      return { athlete: athlete, week: Array.isArray(athlete.week) ? athlete.week.slice() : null, mode: athlete.nutritionMode };
    });
    var pBeforeNotifs = (state.notifications || []).slice();
    var pBeforeUpdated = state.updatedAt;
    pTargets.forEach(function (r) {
      var athlete = (state.athletes || []).find(function (a) { return a.id === r.athleteId; });
      if (!Array.isArray(athlete.week)) athlete.week = ['', '', '', '', '', '', ''];
      athlete.week[pIndex] = pScheme.id;
      athlete.nutritionMode = 'manuale';
    });
    var pDay = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'][pIndex];
    var pCreated = sendNotification('message', pTargets.filter(function (r) { return r.changed; }).map(function (r) { return r.athleteId; }),
      'Piano di ' + pDay + ' aggiornato: ' + pScheme.name, { group: pGroup.id, from: 'coach', channels: [] });
    state.updatedAt = Date.now();
    if (!(await persist())) {
      pBefore.forEach(function (row) { row.athlete.week = row.week; row.athlete.nutritionMode = row.mode; });
      state.notifications = pBeforeNotifs;
      state.updatedAt = pBeforeUpdated;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'groups.plan', pGroup.id, { day: pDay, schemeId: pScheme.id, updated: pTargets.length, excluded: pExclude.length }));
    return sendJson(res, 200, { ok: true, groupId: pGroup.id, index: pIndex, schemeId: pScheme.id,
      updated: pTargets.length, changed: pTargets.filter(function (r) { return r.changed; }).length,
      excluded: pRows.filter(function (r) { return r.excluded; }).length,
      notifications: pCreated, rows: pRows });
  }

  /* Notifica rapida a un gruppo (coach): senza data parte subito, con data e
     ora resta programmata e parte da sola a quell'ora. */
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
    ensureGroups();
    var requestedChannels = Array.isArray(nBody && nBody.channels)
      ? nBody.channels.filter(function (c) { return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0; })
      : (nKind === 'email' ? ['email'] : []);
    var schedDate = nBody && nBody.scheduledDate ? String(nBody.scheduledDate) : '';
    var schedTime = nBody && nBody.scheduledTime ? String(nBody.scheduledTime) : '';
    if (schedDate || schedTime) {
      if (!commsBook.isDate(schedDate)) return sendJson(res, 400, { error: 'data di invio non valida' });
      if (!commsBook.isTime(schedTime)) return sendJson(res, 400, { error: 'ora di invio non valida' });
      var schedAt = commsBook.stamp(schedDate, schedTime);
      if (!schedAt || !isFinite(schedAt)) return sendJson(res, 400, { error: 'data di invio non valida' });
      /* Un'ora passata non diventa un invio immediato: il coach crede di aver
         programmato, e il messaggio partirebbe davanti a tutti. Entro due
         minuti vale «adesso» (il giro periodico non è più fine del minuto). */
      if (schedAt < Date.now() - 120000) {
        return sendJson(res, 400, { error: 'l’ora scelta è già passata: scegli un orario futuro' });
      }
      if (schedAt > Date.now()) {
        var schedItem = {
          id: 'sn_' + crypto.randomBytes(4).toString('hex'),
          groupId: nEntry.id, text: nText, kind: nKind, channels: requestedChannels,
          created: Date.now(), scheduledDate: schedDate, scheduledTime: schedTime, at: schedAt
        };
        state.scheduledNotifs.push(schedItem);
        state.updatedAt = Date.now();
        if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
        return sendJson(res, 200, { ok: true, sent: 0, scheduled: 1, scheduledMessage: schedItem, notifications: [] });
      }
    }
    var outcome = await deliverGroupMessage(nEntry, nText, nKind, requestedChannels);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, sent: outcome.created.length, notifications: outcome.created, delivered: outcome.delivered });
  }

  /* Annulla un messaggio di gruppo programmato, prima che parta: sparisce
     senza lasciare notifiche. */
  if (pathname === '/api/notify-group/cancel' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var cBody = await bodyJson(req);
    var cId = cBody && cBody.id ? String(cBody.id) : '';
    ensureGroups();
    var cAt = state.scheduledNotifs.findIndex(function (item) { return item && item.id === cId; });
    if (cAt < 0) return sendJson(res, 404, { error: 'programmazione non trovata' });
    var cBefore = state.scheduledNotifs.slice();
    var cBeforeUpdated = state.updatedAt;
    state.scheduledNotifs.splice(cAt, 1);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.scheduledNotifs = cBefore;
      state.updatedAt = cBeforeUpdated;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    return sendJson(res, 200, { ok: true, cancelled: cId, scheduledNotifs: state.scheduledNotifs });
  }

  /* Ritira le notifiche non lette di un invio a un gruppo: toglie le sole non
     lette di quell'invio, quelle già lette restano, gli altri invii non si
     toccano e il thread dei messaggi non cambia. */
  if (pathname === '/api/notify-group/withdraw' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var wBody = await bodyJson(req);
    var wGroup = wBody && wBody.groupId ? String(wBody.groupId) : '';
    var wCreated = wBody && wBody.created !== undefined && wBody.created !== null ? String(wBody.created) : '';
    var wText = wBody && wBody.text !== undefined && wBody.text !== null ? String(wBody.text) : '';
    if (!wGroup || !wCreated || !wText) return sendJson(res, 400, { error: 'invio non indicato' });
    /* Stesso invio = stesso gruppo, stessa ora di creazione e stesso testo. */
    var wOfSend = function (n) {
      return !!(n && n.meta && String(n.meta.group || '') === wGroup &&
        String(n.created || '') === wCreated && String(n.text || '') === wText);
    };
    var wAll = state.notifications || [];
    var wRemoved = wAll.filter(function (n) { return wOfSend(n) && !n.read; });
    if (!wRemoved.length) return sendJson(res, 200, { ok: true, removed: 0 });
    var wBeforeList = state.notifications;
    var wBeforeUpdated = state.updatedAt;
    /* Le lette che restano portano il segno del ritiro: quell'invio non deve
       far partire l'avviso «tutti hanno letto» al coach. */
    var wKept = wAll.filter(function (n) { return wOfSend(n) && n.read; });
    var wBeforeMeta = wKept.map(function (n) { return n.meta; });
    wKept.forEach(function (n) { n.meta = Object.assign({}, n.meta, { withdrawn: true }); });
    state.notifications = wAll.filter(function (n) { return !(wOfSend(n) && !n.read); });
    state.updatedAt = Date.now();
    if (!(await persist())) {
      wKept.forEach(function (n, i) { n.meta = wBeforeMeta[i]; });
      state.notifications = wBeforeList;
      state.updatedAt = wBeforeUpdated;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    return sendJson(res, 200, { ok: true, removed: wRemoved.length });
  }

  /* Reinvia lo stesso messaggio al gruppo: testo, tipo e canali sono quelli
     dell'invio indicato (stesso gruppo, stessa ora, stesso testo), letti
     dall'archivio e non dal client; va ai membri attuali del gruppo e il
     vecchio invio con i suoi esiti di lettura resta com'è. Per gli invii
     vecchi senza canali registrati vale solo l'email degli invii email. */
  if (pathname === '/api/notify-group/resend' && req.method === 'POST') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var sBody = await bodyJson(req);
    var sGroup = sBody && sBody.groupId ? String(sBody.groupId) : '';
    var sCreated = sBody && sBody.created !== undefined && sBody.created !== null ? String(sBody.created) : '';
    var sText = sBody && sBody.text !== undefined && sBody.text !== null ? String(sBody.text) : '';
    if (!sGroup || !sCreated || !sText) return sendJson(res, 400, { error: 'invio non indicato' });
    var sOriginal = (state.notifications || []).find(function (n) {
      return !!(n && n.meta && String(n.meta.group || '') === sGroup &&
        String(n.created || '') === sCreated && String(n.text || '') === sText);
    });
    if (!sOriginal) return sendJson(res, 404, { error: 'invio non trovato' });
    var sEntry = (state.groups || []).find(function (g) { return g.id === sGroup; });
    if (!sEntry) return sendJson(res, 404, { error: 'gruppo non trovato' });
    var sKind = sOriginal.kind === 'email' ? 'email' : 'message';
    var sChannels = Array.isArray(sOriginal.meta.channels)
      ? sOriginal.meta.channels.filter(function (c) {
          return ['email', 'telegram', 'whatsapp'].indexOf(c) >= 0;
        })
      : groupChannelsChosen(null, sKind);
    /* Prima le notifiche in app salvate, poi le copie esterne: un salvataggio
       fallito non lascia un messaggio già uscito senza il suo invio. */
    var sBeforeList = state.notifications;
    var sBeforeUpdated = state.updatedAt;
    var sCreatedNotifs = sendNotification(sKind, sEntry.ids || [], sOriginal.text,
      { group: sEntry.id, from: 'coach', channels: sChannels });
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.notifications = sBeforeList;
      state.updatedAt = sBeforeUpdated;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    var sDelivered = await deliverGroupChannels(sEntry, sOriginal.text, sChannels, sKind);
    return sendJson(res, 200, {
      ok: true, sent: sCreatedNotifs.length, notifications: sCreatedNotifs,
      delivered: sDelivered, channels: sChannels
    });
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
    /* «Segna tutte come lette»: solo le non lette dell'atleta collegato. Le già
       lette restano, quelle degli altri non si toccano e nessuna si cancella. */
    if (rBody && rBody.all) {
      var rUnread = (state.notifications || []).filter(function (n) { return n.to === sess.athleteId && !n.read; });
      if (!rUnread.length) return sendJson(res, 200, { ok: true, marked: 0 });
      var rBeforeRead = rUnread.map(function (n) { return n.read; });
      var rBeforeUpdated = state.updatedAt;
      var rBeforeNotifs = (state.notifications || []).slice();
      rUnread.forEach(function (n) { n.read = true; });
      var rNotices = groupAllReadNotices(rUnread);
      state.updatedAt = Date.now();
      if (!(await persist())) {
        rUnread.forEach(function (n, i) { n.read = rBeforeRead[i]; });
        state.notifications = rBeforeNotifs;
        state.updatedAt = rBeforeUpdated;
        return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      }
      rNotices.forEach(function (notice) { void sendPushForNotification(notice); });
      return sendJson(res, 200, { ok: true, marked: rUnread.length });
    }
    /* «Elimina lette»: toglie dall'archivio le sole notifiche già lette
       dell'atleta collegato. Le non lette restano, quelle degli altri non si
       toccano e il thread dei messaggi non si tocca. */
    if (rBody && rBody.removeRead) {
      var rAllNotifs = state.notifications || [];
      var rKept = rAllNotifs.filter(function (n) { return !(n.to === sess.athleteId && n.read); });
      var rRemovedCount = rAllNotifs.length - rKept.length;
      if (!rRemovedCount) return sendJson(res, 200, { ok: true, removed: 0 });
      var rBeforeList = state.notifications;
      var rBeforeUpdatedAt = state.updatedAt;
      state.notifications = rKept;
      state.updatedAt = Date.now();
      if (!(await persist())) {
        state.notifications = rBeforeList;
        state.updatedAt = rBeforeUpdatedAt;
        return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      }
      return sendJson(res, 200, { ok: true, removed: rRemovedCount });
    }
    var rNid = rBody && rBody.id;
    var rNotif = (state.notifications || []).find(function (n) { return n.id === rNid && n.to === sess.athleteId; });
    if (!rNotif) return sendJson(res, 404, { error: 'notifica non trovata' });
    var rWasRead = rNotif.read;
    var rBeforeListSingle = (state.notifications || []).slice();
    var rBeforeUpdatedSingle = state.updatedAt;
    rNotif.read = true;
    var rSingleNotices = rWasRead ? [] : groupAllReadNotices([rNotif]);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      rNotif.read = rWasRead;
      state.notifications = rBeforeListSingle;
      state.updatedAt = rBeforeUpdatedSingle;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    rSingleNotices.forEach(function (notice) { void sendPushForNotification(notice); });
    return sendJson(res, 200, { ok: true });
  }

  /* ==================== Email transazionali ==================== */
  if (pathname === '/api/email-config' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    const mail = mailer.config(emailEnv());
    const saved = state.emailSettings || {};
    const savedKey = saved.keySealed ? secretsBook.open(saved.keySealed) : '';
    return sendJson(res, 200, {
      configured: mail.ready,
      /* Il canale email è pronto solo se configurato e verificato: un'email
         non verificata resta facoltativa. */
      verified: !!(mail.ready && saved.verified === true),
      verifiedAt: Number(saved.verifiedAt) || 0,
      domainVerified: saved.domainVerified === true ? true : (saved.domainVerified === false ? false : null),
      verifyDetail: saved.verifyDetail || '',
      provider: mail.name,
      providerLabel: mail.label,
      emailFrom: mail.from,
      missing: mail.missing,
      dashboard: mail.dashboard,
      note: mail.note,
      providers: mailer.providers(),
      saved: {
        from: saved.from || '',
        provider: saved.provider || '',
        keySet: !!savedKey,
        keyMasked: secretsBook.mask(savedKey),
        keySource: savedKey ? 'pannello' : (process.env[mail.keyEnv] ? 'ambiente' : ''),
        updatedAt: saved.updatedAt || 0
      },
      canEdit: sess.role === 'admin'
    });
  }

  /* Configurazione dell'email dal pannello: la chiave del fornitore è cifrata
     nell'archivio (FC_SECRET_KEY) e prevale sull'ambiente, così chi gestisce
     l'app non deve toccare le variabili di Render per cambiare mittente. */
  if (pathname === '/api/email-config' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const wanted = String((body && body.provider) || 'resend').trim().toLowerCase();
    if (mailer.PROVIDER_NAMES.indexOf(wanted) < 0) return sendJson(res, 400, { error: 'fornitore email non riconosciuto' });
    const from = String((body && body.from) || '').trim().slice(0, 200);
    if (from && !mailer.isEmail(mailer.splitFrom(from).email)) return sendJson(res, 400, { error: 'indirizzo del mittente non valido' });
    const key = String((body && body.key) || '').trim();
    const current = state.emailSettings || {};
    let keySealed = current.keySealed || '';
    if (key) {
      try {
        keySealed = secretsBook.seal(key);
      } catch (error) {
        return sendJson(res, 400, { error: 'chiave non salvata: ' + ((error && error.message) || 'cifratura non disponibile') });
      }
    }
    if (body && body.clearKey) keySealed = '';
    /* La verifica di prima vale solo se fornitore, mittente e chiave restano
       gli stessi: cambiando uno dei tre il dominio va verificato di nuovo. */
    const same = (current.provider || 'resend') === wanted && (current.from || '') === from &&
      (current.keySealed || '') === keySealed;
    const keep = same && current.verified === true;
    state.emailSettings = {
      provider: wanted,
      from: from,
      keySealed: keySealed,
      verified: keep,
      verifiedAt: keep ? Number(current.verifiedAt) || 0 : 0,
      domainVerified: keep ? (current.domainVerified === true ? true : (current.domainVerified === false ? false : null)) : null,
      verifyDetail: keep ? String(current.verifyDetail || '') : '',
      updatedAt: Date.now(),
      updatedBy: sess.user || sess.role
    };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'email-config', 'state', { provider: wanted, from: from, keySet: !!keySealed }));
    const mail = mailer.config(emailEnv());
    return sendJson(res, 200, {
      ok: true,
      configured: mail.ready,
      verified: !!(mail.ready && state.emailSettings.verified === true),
      missing: mail.missing,
      provider: mail.name,
      emailFrom: mail.from
    });
  }

  /* Verifica la chiave salvata e, se c'è un destinatario, invia una prova. */
  if (pathname === '/api/email-config/test' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    const body = await bodyJson(req);
    const to = String((body && body.to) || '').trim().toLowerCase();
    if (to && !mailer.isEmail(to)) return sendJson(res, 400, { error: 'indirizzo di prova non valido' });
    if (to) {
      const known = new Set();
      (state.athletes || []).forEach(function (athlete) {
        const email = athlete && athlete.contact && athlete.contact.email;
        if (email) known.add(String(email).trim().toLowerCase());
      });
      [coachProfile().contact, adminProfile().contact].forEach(function (contact) {
        if (contact && contact.email) known.add(String(contact.email).trim().toLowerCase());
      });
      if (!known.has(to)) {
        audit(auditFrom(req, sess, 'email-config.test', to, { ok: false, reason: 'recipient-not-known' }));
        return sendJson(res, 403, { error: 'destinatario di prova non presente nei contatti Fuel Coach', code: 'recipient-not-known' });
      }
      const nowMs = Date.now();
      if (!Array.isArray(state.emailSendLog)) state.emailSendLog = [];
      state.emailSendLog = state.emailSendLog.filter(function (row) { return row && nowMs - Number(row.at || 0) < 60 * 60 * 1000; });
      if (state.emailSendLog.filter(function (row) { return row.to === to; }).length >= 5 || state.emailSendLog.length >= 100) {
        audit(auditFrom(req, sess, 'email-config.test', to, { ok: false, reason: 'rate-limit' }));
        return sendJson(res, 429, { error: 'limite invii email raggiunto, riprova più tardi' });
      }
      state.emailSendLog.push({ actor: 'admin', to: to, at: nowMs });
      if (!(await persist())) { state.emailSendLog.pop(); return sendJson(res, 503, { error: 'invio non registrato: riprova' }); }
    }
    const cfg = mailer.config(emailEnv());
    const check = await mailer.verify({ config: cfg });
    /* La verifica appena fatta resta nell'archivio: il canale email è pronto
       solo se il dominio è verificato, e chi amministra non deve rifarla. */
    if (storageReady) {
      const beforeSettings = state.emailSettings ? JSON.parse(JSON.stringify(state.emailSettings)) : null;
      storeEmailVerification(check, cfg);
      if (!(await persist())) {
        if (beforeSettings) state.emailSettings = beforeSettings;
        else delete state.emailSettings;
      }
    }
    let proof = null;
    if (to && cfg.ready) {
      proof = await mailer.send({
        to: to,
        subject: 'Fuel Coach · prova di invio',
        text: 'Questa email conferma che l’invio da Fuel Coach funziona: mittente ' + cfg.from + ', fornitore ' + cfg.label + '.'
      }, { config: cfg });
    }
    audit(auditFrom(req, sess, 'email-config.test', to || 'state', { ok: !!check.ok, sent: !!(proof && proof.ok) }));
    return sendJson(res, 200, { verify: check, sent: proof });
  }

  if (pathname === '/api/send-email' && req.method === 'POST') {
    if (!access.can(sess.role, 'email:send')) return sendJson(res, 403, { error: 'invio email non consentito per questo ruolo' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var eBody = await bodyJson(req);
    var eTo = String((eBody && eBody.to) || '').trim().toLowerCase();
    var eSubject = String((eBody && eBody.subject) || 'Fuel Coach').trim().slice(0, 160);
    var eText = String((eBody && eBody.text) || '').trim();
    if (!eTo || !eText) return sendJson(res, 400, { error: 'destinatario e messaggio obbligatori' });
    if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(eTo) || eText.length > 10000) {
      audit(auditFrom(req, sess, 'email', eTo.slice(0, 120), { ok: false, reason: 'invalid-recipient-or-size' }));
      return sendJson(res, 400, { error: 'destinatario non valido o messaggio troppo lungo' });
    }
    const knownRecipients = new Set();
    (state.athletes || []).forEach(function (athlete) {
      const email = athlete && athlete.contact && athlete.contact.email;
      if (!email) return;
      const owner = String(athlete.coachId || '');
      const me = String(sess.staffId || '');
      const allowed = sess.role === 'admin' || sess.role === 'nutrizionista' || !owner || (!!me && owner === me);
      if (allowed) knownRecipients.add(String(email).trim().toLowerCase());
    });
    if (sess.role === 'admin') {
      const coachEmail = coachProfile().contact && coachProfile().contact.email;
      if (coachEmail) knownRecipients.add(String(coachEmail).trim().toLowerCase());
      const adminEmail = adminProfile().contact && adminProfile().contact.email;
      if (adminEmail) knownRecipients.add(String(adminEmail).trim().toLowerCase());
    }
    if (!knownRecipients.has(eTo)) {
      audit(auditFrom(req, sess, 'email', eTo, { ok: false, reason: 'recipient-not-known' }));
      return sendJson(res, 403, { error: 'destinatario non presente nei contatti Fuel Coach', code: 'recipient-not-known' });
    }
    const actor = sess.staffId ? 'staff:' + sess.staffId : sess.role;
    const nowMs = Date.now();
    if (!Array.isArray(state.emailSendLog)) state.emailSendLog = [];
    state.emailSendLog = state.emailSendLog.filter(function (row) { return row && nowMs - Number(row.at || 0) < 60 * 60 * 1000; });
    const recent = state.emailSendLog.filter(function (row) { return row.actor === actor; });
    const toRecent = state.emailSendLog.filter(function (row) { return row.to === eTo; });
    if (recent.length >= 20 || toRecent.length >= 5 || state.emailSendLog.length >= 100) {
      audit(auditFrom(req, sess, 'email', eTo, { ok: false, reason: 'rate-limit' }));
      return sendJson(res, 429, { error: 'limite invii email raggiunto, riprova più tardi' });
    }
    state.emailSendLog.push({ actor: actor, to: eTo, at: nowMs });
    if (!(await persist())) {
      state.emailSendLog.pop();
      return sendJson(res, 503, { error: 'invio non registrato: riprova' });
    }
    const delivered = await channels.deliver({ email: eTo }, eText, { channels: ['email'], subject: eSubject });
    const outcome = delivered.email || { ok: false, error: 'invio non eseguito' };
    if (!outcome.ok) {
      audit(auditFrom(req, sess, 'email', eTo, { ok: false, provider: outcome.provider || '' }));
      return sendJson(res, 502, { error: 'email non inviata: ' + (outcome.error || 'errore sconosciuto') });
    }
    ensureGroups();
    sendNotification('email', [sess.athleteId || 'coach'], 'Email inviata: ' + eSubject, { to: eTo });
    state.updatedAt = Date.now();
    audit(auditFrom(req, sess, 'email', eTo, { ok: true, provider: outcome.provider || '' }));
    if (!(await persist())) return sendJson(res, 503, { error: 'email inviata ma salvataggio stato non riuscito' });
    return sendJson(res, 200, { ok: true, provider: outcome.provider || '' });
  }

  /* Diagnostica dei canali: interroga i fornitori e dice cosa manca davvero. */
  if (pathname === '/api/channels/diagnostics' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo il coach' });
    const result = await channels.diagnose();
    audit(auditFrom(req, sess, 'channels.diagnostics', 'state', {}));
    /* La verifica appena fatta si conserva: un'email non verificata non
       compare come canale pronto. Se l'archivio non si salva, resta com'era. */
    if (storageReady && result && result.email) {
      const beforeSettings = state.emailSettings ? JSON.parse(JSON.stringify(state.emailSettings)) : null;
      if (result.email.configured) {
        storeEmailVerification(result.email, mailer.config(emailEnv()));
      } else if (state.emailSettings) {
        state.emailSettings = Object.assign({}, state.emailSettings, { verified: false, verifiedAt: 0, domainVerified: null, verifyDetail: '' });
      }
      if (!(await persist())) {
        if (beforeSettings) state.emailSettings = beforeSettings;
        else delete state.emailSettings;
      }
    }
    return sendJson(res, 200, { diagnostics: result, status: channels.status() });
  }

  /* ==================== Integrazioni salute ==================== */

  /* Strava: URL di autorizzazione con nonce OAuth monouso legato alla sessione. */
  if (pathname === '/api/strava/auth-url' && req.method === 'GET') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    var clientId = process.env.STRAVA_CLIENT_ID || '';
    if (!clientId) return sendJson(res, 503, { error: 'Strava non configurato: imposta STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET' });
    var sessionId = parseCookies(req).fc_sid;
    if (!sessionId || sessions.get(sessionHash(sessionId)) !== sess) {
      return sendJson(res, 401, { error: 'collega Strava da una sessione browser attiva' });
    }
    var now = Date.now();
    stravaOAuthStates.forEach(function (pending, nonce) {
      if (pending.expiresAt <= now || !sessions.has(sessionHash(pending.sessionId))) stravaOAuthStates.delete(nonce);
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
        expiresAt: tokenData.expiresAt,
        athleteId: tokenData.athleteId,
        athleteName: tokenData.athleteName,
        connected: true,
        connectedAt: Date.now()
      };
      storeStravaTokens(a.integrations.strava, tokenData.accessToken, tokenData.refreshToken);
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
    if (!secretsBook.available()) return sendJson(res, 503, { error: 'FC_SECRET_KEY non impostata: la chiave non si salva in chiaro' });
    var ia = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ia) return sendJson(res, 404, { error: 'atleta non trovato' });
    ia.integrations = ia.integrations || {};
    ia.integrations.intervals = {
      sealedApiKey: secretsBook.seal(apiKey, process.env),
      keyHint: secretsBook.mask(apiKey),
      athleteId: iAthleteId,
      connected: true,
      connectedAt: Date.now()
    };
    audit(auditFrom(req, sess, 'connections.connected', ia.id, { provider: 'intervals', actorRole: 'atleta' }));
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
      var iacts = await integrations.intervalsFetchActivities(intervalsApiKey(ia2.integrations.intervals), ia2.integrations.intervals.athleteId);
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
        intervalsApiKey(syncIntervalsAthlete.integrations.intervals), syncIntervalsAthlete.integrations.intervals.athleteId
      );
      var intervalsSyncResult = await saveSyncedActivities(syncIntervalsAthlete, 'intervals', intervalsActivities);
      /* Benessere quotidiano (riposo, HRV, sonno, peso, fitness): arricchisce
         il check-in senza chiedere nulla all'atleta. Un errore qui non deve far
         fallire la sincronizzazione delle attività. */
      var wellnessCount = 0;
      try {
        var since = new Date(Date.now() - 120 * 24 * 3600 * 1000).toISOString().slice(0, 10);
        var wellness = await integrations.fetchIntervalsWellness(
          intervalsApiKey(syncIntervalsAthlete.integrations.intervals),
          syncIntervalsAthlete.integrations.intervals.athleteId,
          since, today()
        );
        if (wellness.length) {
          syncIntervalsAthlete.wellness = integrations.mergeWellness(syncIntervalsAthlete.wellness, wellness);
          if (syncIntervalsAthlete.wellness.length > 800) syncIntervalsAthlete.wellness = syncIntervalsAthlete.wellness.slice(-800);
          wellnessCount = wellness.length;
          if (!(await persist())) throw integrationError('benessere ricevuto ma salvataggio non riuscito', 503);
        }
      } catch (wellnessError) {
        console.warn('Intervals benessere: ' + (wellnessError && wellnessError.message));
      }
      return sendJson(res, 200, Object.assign({ ok: true, wellness: wellnessCount, syncedAt: syncIntervalsAthlete.integrations.intervals.lastSyncedAt }, intervalsSyncResult));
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
    audit(auditFrom(req, sess, 'connections.revoked', ia3.id, { provider: 'intervals', actorRole: 'atleta' }));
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

  /* Meteo e vento al momento di un’attività con traccia GPS, da una fonte
     pubblica (Open-Meteo, senza chiave). La richiesta porta solo coordinate
     arrotondate a due decimali, data e ora: nessun dato di salute, nome o
     identificativo esce. Se mancano traccia o data si dice cosa manca; la
     risposta resta in memoria per qualche ora senza salvare nulla. */
  if (pathname === '/api/activities/weather' && req.method === 'GET') {
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) {
      return sendJson(res, 403, { error: 'accesso non consentito' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var weatherRequestedAthlete = String((searchParams && searchParams.get('athleteId')) || '').trim().slice(0, 100);
    var weatherActivityId = String((searchParams && searchParams.get('activityId')) || '').trim().slice(0, 200);
    if (sess.role === 'atleta' && weatherRequestedAthlete && weatherRequestedAthlete !== String(sess.athleteId || '')) {
      return sendJson(res, 403, { error: 'puoi vedere solo il meteo delle tue attività', code: 'activity-own-athlete' });
    }
    var weatherAthleteId = sess.role === 'atleta' ? String(sess.athleteId || '') : weatherRequestedAthlete;
    if (!weatherAthleteId || !weatherActivityId) {
      return sendJson(res, 400, { error: 'atleta e attività sono obbligatori', code: 'weather-target' });
    }
    var weatherAthlete = (state.athletes || []).find(function (x) { return x && x.id === weatherAthleteId; });
    if (!weatherAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    var weatherActivity = (Array.isArray(weatherAthlete.activities) ? weatherAthlete.activities : []).find(function (x) {
      return x && String(x.id) === weatherActivityId;
    });
    if (!weatherActivity) return sendJson(res, 404, { error: 'attività non trovata' });
    var weatherTarget = activityWeatherBook.target(weatherActivity);
    if (!weatherTarget.ok) {
      return sendJson(res, 200, {
        ok: true,
        available: false,
        athleteId: weatherAthleteId,
        activityId: weatherActivityId,
        code: weatherTarget.code,
        message: weatherTarget.message
      });
    }
    var weatherNow = Date.now();
    var weatherCached = activityWeatherCache.get(weatherTarget.key);
    var weatherValue = weatherCached && weatherCached.expires > weatherNow ? weatherCached.weather : null;
    if (!weatherValue) {
      var weatherUrl = activityWeatherBook.buildUrl(weatherTarget, { today: today() });
      try {
        var weatherResponse = await fetch(weatherUrl, {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'application/json' }
        });
        if (!weatherResponse.ok) {
          return sendJson(res, 502, { error: 'la fonte meteo ha risposto ' + weatherResponse.status, code: 'weather-provider' });
        }
        var weatherData = await weatherResponse.json().catch(function () { return null; });
        var weatherParsed = activityWeatherBook.parse(weatherData, weatherTarget);
        if (weatherParsed.error) return sendJson(res, 502, { error: weatherParsed.error, code: 'weather-invalid' });
        weatherValue = weatherParsed.value;
        activityWeatherCache.set(weatherTarget.key, { weather: weatherValue, expires: weatherNow + 6 * 3600000 });
        if (activityWeatherCache.size > 500) activityWeatherCache.delete(activityWeatherCache.keys().next().value);
        audit(auditFrom(req, sess, 'activity.weather', weatherAthleteId, { activityId: weatherActivityId }));
      } catch (error) {
        var weatherTimedOut = error && (error.name === 'AbortError' || error.code === 'ABORT_ERR');
        return sendJson(res, 502, {
          error: weatherTimedOut ? 'la fonte meteo non ha risposto in tempo' : 'fonte meteo non raggiungibile',
          code: 'weather-unreachable'
        });
      }
    }
    return sendJson(res, 200, {
      ok: true,
      available: true,
      athleteId: weatherAthleteId,
      activityId: weatherActivityId,
      source: activityWeatherBook.SOURCE,
      sourceUrl: activityWeatherBook.SOURCE_URL,
      startedAt: weatherTarget.startedAt,
      hour: weatherTarget.hour,
      weather: weatherValue
    });
  }

  /* L’atleta (per le proprie attività) o il coach (`activities:review`) esclude
     i picchi impossibili di FC o GPS dalla traccia. La correzione conserva i
     valori originali e si annulla con `action: 'undo'`; legge e scrive solo
     l’attività indicata. */
  if (pathname === '/api/activities/fix' && req.method === 'POST') {
    if (sess.role !== 'atleta' && !access.can(sess.role, 'activities:review')) {
      return sendJson(res, 403, { error: 'solo l’atleta o il coach possono escludere i picchi dell’attività' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var fixBody = await bodyJson(req);
    var fixActivityId = String((fixBody && fixBody.activityId) || '').trim().slice(0, 200);
    var fixAction = String((fixBody && fixBody.action) || '');
    var requestedFixAthlete = String((fixBody && fixBody.athleteId) || '').trim().slice(0, 100);
    if (!fixActivityId || ['exclude', 'undo'].indexOf(fixAction) < 0) {
      return sendJson(res, 400, { error: 'attività e azione (exclude o undo) sono obbligatorie' });
    }
    if (sess.role === 'atleta' && requestedFixAthlete && requestedFixAthlete !== String(sess.athleteId || '')) {
      return sendJson(res, 403, { error: 'puoi correggere solo le tue attività', code: 'activity-own-athlete' });
    }
    var fixAthleteId = sess.role === 'atleta' ? String(sess.athleteId || '') : requestedFixAthlete;
    if (!fixAthleteId) return sendJson(res, 400, { error: 'atleta obbligatorio' });
    var fixAthlete = state.athletes.find(function (x) { return x && x.id === fixAthleteId; });
    if (!fixAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    var fixList = Array.isArray(fixAthlete.activities) ? fixAthlete.activities : [];
    var fixIndex = -1;
    for (var fi = 0; fi < fixList.length; fi += 1) {
      if (fixList[fi] && String(fixList[fi].id) === fixActivityId) { fixIndex = fi; break; }
    }
    if (fixIndex < 0) return sendJson(res, 404, { error: 'attività non trovata' });
    var beforeFixActivity = fixList[fixIndex];
    var fixResult = fixAction === 'exclude'
      ? activityFixesBook.excludeSpikes(beforeFixActivity, { at: Date.now(), by: sess.role })
      : activityFixesBook.undoFix(beforeFixActivity);
    if (fixResult.error) {
      return sendJson(res, fixResult.code === 'invalid-activity' ? 400 : 409, {
        error: fixResult.error,
        code: 'activity-' + fixResult.code
      });
    }
    fixList[fixIndex] = fixResult.activity;
    state.updatedAt = Date.now();
    audit(auditFrom(req, sess, 'activity.fix', fixAthleteId, {
      action: fixAction,
      points: fixResult.fixes ? fixResult.fixes.length : 0
    }));
    if (!(await persist())) {
      fixList[fixIndex] = beforeFixActivity;
      return sendJson(res, 503, { error: 'correzione non salvata, riprova' });
    }
    return sendJson(res, 200, { ok: true, athleteId: fixAthleteId, activity: fixResult.activity });
  }

  /* Foto e video allegati dall'atleta a una propria attività: allegati protetti
     (lo stesso archivio dei referti) con la posizione GPS letta dal file, se
     c'è. Visibili all'atleta e al suo staff; non toccano il piano alimentare. */
  if (pathname === '/api/activities/media' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const mediaBody = (await bodyJson(req)) || {};
    const requestedMediaAthlete = String(mediaBody.athleteId || '').trim();
    if (requestedMediaAthlete && requestedMediaAthlete !== String(sess.athleteId || '')) {
      return sendJson(res, 403, { error: 'puoi allegare file solo alle tue attività', code: 'activity-own-athlete' });
    }
    const mediaAthlete = state.athletes.find(function (x) { return x && x.id === sess.athleteId; });
    if (!mediaAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const mediaActivityId = String(mediaBody.activityId || '').trim();
    const mediaActivity = (Array.isArray(mediaAthlete.activities) ? mediaAthlete.activities : [])
      .find(function (x) { return x && String(x.id) === mediaActivityId; });
    if (!mediaActivity) return sendJson(res, 404, { error: 'attività non trovata' });
    const cleanedMedia = activityMediaBook.cleanUpload(mediaBody);
    if (cleanedMedia.error) return sendJson(res, 400, { error: cleanedMedia.error });
    if (!Array.isArray(mediaAthlete.attachments)) mediaAthlete.attachments = [];
    if (mediaAthlete.attachments.length >= activityMediaBook.MAX_ATTACHMENTS) {
      return sendJson(res, 400, { error: 'limite allegati raggiunto' });
    }
    const previousMedia = mediaAthlete.attachments.slice();
    const oldMediaQueue = (Array.isArray(state.attachmentDeletes) ? state.attachmentDeletes : []).slice();
    const storedMedia = await attachmentsBook.put({
      athleteId: mediaAthlete.id,
      name: cleanedMedia.media.name,
      mime: cleanedMedia.media.mime,
      data: mediaBody.data,
      kind: 'activity-media'
    }, { env: process.env });
    if (!storedMedia.ok) return sendJson(res, 400, { error: storedMedia.error });
    storedMedia.meta.activityId = String(mediaActivity.id);
    if (cleanedMedia.media.lat != null && cleanedMedia.media.lon != null) {
      storedMedia.meta.lat = cleanedMedia.media.lat;
      storedMedia.meta.lon = cleanedMedia.media.lon;
    }
    mediaAthlete.attachments = previousMedia.concat([storedMedia.meta]);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      mediaAthlete.attachments = previousMedia;
      state.attachmentDeletes = oldMediaQueue;
      attachmentDeletes.enqueue(state, [storedMedia.meta]);
      await persist();
      await attachmentDeletes.drain(state, persist);
      return sendJson(res, 503, { error: 'file non allegato: riprova' });
    }
    audit(auditFrom(req, sess, 'activity.media', mediaAthlete.id, {
      activityId: String(mediaActivity.id),
      mediaKind: cleanedMedia.media.mediaKind,
      bytes: storedMedia.meta.bytes,
      hasPoint: cleanedMedia.media.lat != null
    }));
    return sendJson(res, 200, {
      ok: true,
      media: activityMediaBook.publicMeta(storedMedia.meta),
      mediaList: activityMediaBook.listFor(mediaAthlete, mediaActivity.id)
    });
  }

  /* Segmenti personali sui percorsi GPS: l'atleta crea un segmento da un tratto
     di una propria attività con traccia GPS e lo elimina; lo staff legge quelli
     dell'atleta scelto. Tempi, miglior tempo, storico e heatmap si ricavano
     dalle tracce delle proprie attività (segments.js). I segmenti restano
     dell'atleta e visibili al suo staff, senza classifiche pubbliche. */
  if (pathname === '/api/segments' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (sess.role !== 'atleta' && !access.isStaff(sess.role)) return sendJson(res, 403, { error: 'accesso non consentito' });
    var segmentsWanted = String((searchParams && searchParams.get('athleteId')) || '').trim();
    var segmentsTarget = null;
    if (sess.role === 'atleta') {
      if (segmentsWanted && segmentsWanted !== String(sess.athleteId || '')) {
        return sendJson(res, 403, { error: 'puoi vedere solo i tuoi segmenti', code: 'segments-own-athlete' });
      }
      segmentsTarget = state.athletes.find(function (x) { return x && x.id === sess.athleteId; });
    } else {
      if (!segmentsWanted) return sendJson(res, 400, { error: 'indica l’atleta' });
      segmentsTarget = state.athletes.find(function (x) { return x && x.id === segmentsWanted; });
    }
    if (!segmentsTarget) return sendJson(res, 404, { error: 'atleta non trovato' });
    var segmentsReport = segmentsBook.compute(segmentsTarget);
    audit(auditFrom(req, sess, 'segments.read', segmentsTarget.id, { segments: segmentsReport.count }));
    return sendJson(res, 200, {
      ok: true,
      athleteId: segmentsTarget.id,
      segments: segmentsReport.segments,
      report: segmentsReport
    });
  }

  if (pathname === '/api/segments' && req.method === 'POST') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'i segmenti li crea l’atleta', code: 'segments-athlete-only' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var segmentBody = (await bodyJson(req)) || {};
    var segmentRequestedAthlete = String(segmentBody.athleteId || '').trim();
    if (segmentRequestedAthlete && segmentRequestedAthlete !== String(sess.athleteId || '')) {
      return sendJson(res, 403, { error: 'puoi creare segmenti solo per le tue attività', code: 'segments-own-athlete' });
    }
    var segmentAthlete = state.athletes.find(function (x) { return x && x.id === sess.athleteId; });
    if (!segmentAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    var segmentActivityId = String(segmentBody.activityId || '').trim();
    if (!segmentActivityId) return sendJson(res, 400, { error: 'attività mancante' });
    var segmentActivity = (Array.isArray(segmentAthlete.activities) ? segmentAthlete.activities : [])
      .find(function (x) { return x && String(x.id) === segmentActivityId; });
    if (!segmentActivity) return sendJson(res, 404, { error: 'attività non trovata' });
    var cleanedSegment = segmentsBook.cleanSegment({
      name: segmentBody.name,
      activity: segmentActivity,
      from: segmentBody.from,
      to: segmentBody.to
    });
    if (cleanedSegment.error) return sendJson(res, 400, { error: cleanedSegment.error });
    if (!Array.isArray(segmentAthlete.segments)) segmentAthlete.segments = [];
    if (segmentAthlete.segments.length >= segmentsBook.MAX_SEGMENTS) {
      return sendJson(res, 400, { error: 'limite segmenti raggiunto' });
    }
    var previousSegments = segmentAthlete.segments.slice();
    var segment = Object.assign({
      id: 'seg_' + crypto.randomBytes(6).toString('hex'),
      createdAt: Date.now()
    }, cleanedSegment.segment);
    segmentAthlete.segments.push(segment);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      segmentAthlete.segments = previousSegments;
      if (!segmentAthlete.segments.length) delete segmentAthlete.segments;
      return sendJson(res, 503, { error: 'segmento non salvato, riprova' });
    }
    audit(auditFrom(req, sess, 'segment.create', segmentAthlete.id, {
      segmentId: segment.id,
      activityId: segmentActivityId,
      distanceM: segment.distanceM
    }));
    return sendJson(res, 200, {
      ok: true,
      athleteId: segmentAthlete.id,
      segment: segment,
      report: segmentsBook.compute(segmentAthlete)
    });
  }

  if (pathname === '/api/segments' && req.method === 'DELETE') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'i segmenti li elimina l’atleta', code: 'segments-athlete-only' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var deleteSegmentBody = (await bodyJson(req)) || {};
    var deleteSegmentWanted = String(deleteSegmentBody.athleteId || '').trim();
    if (deleteSegmentWanted && deleteSegmentWanted !== String(sess.athleteId || '')) {
      return sendJson(res, 403, { error: 'puoi eliminare solo i tuoi segmenti', code: 'segments-own-athlete' });
    }
    var deleteSegmentAthlete = state.athletes.find(function (x) { return x && x.id === sess.athleteId; });
    if (!deleteSegmentAthlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    var deleteSegmentId = String(deleteSegmentBody.id || '');
    var segmentList = Array.isArray(deleteSegmentAthlete.segments) ? deleteSegmentAthlete.segments : [];
    var segmentIndex = segmentList.findIndex(function (row) { return row && String(row.id) === deleteSegmentId; });
    if (segmentIndex < 0) return sendJson(res, 404, { error: 'segmento non trovato' });
    var beforeSegments = segmentList.slice();
    var removedSegment = segmentList[segmentIndex];
    segmentList.splice(segmentIndex, 1);
    if (!segmentList.length) delete deleteSegmentAthlete.segments;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      deleteSegmentAthlete.segments = beforeSegments;
      return sendJson(res, 503, { error: 'segmento non eliminato, riprova' });
    }
    audit(auditFrom(req, sess, 'segment.delete', deleteSegmentAthlete.id, {
      segmentId: String(removedSegment.id || '')
    }));
    return sendJson(res, 200, {
      ok: true,
      athleteId: deleteSegmentAthlete.id,
      removed: deleteSegmentId,
      report: segmentsBook.compute(deleteSegmentAthlete)
    });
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
    var flClientId = String((flBody && flBody.clientId) || '').trim();
    var flOpKey = /^[a-zA-Z0-9_-]{12,80}$/.test(flClientId) ? 'foodlog:' + flClientId : '';
    if (!Array.isArray(fla.diaryOps)) fla.diaryOps = [];
    if (flOpKey && fla.diaryOps.some(function (op) { return op && op.id === flOpKey; })) {
      return sendJson(res, 200, {
        ok: true, duplicate: true, athleteId: fla.id,
        foodLog: fla.foodLog || [], hydration: fla.hydration || []
      });
    }
    var foodId = String((flBody && flBody.foodId) || '').trim();
    var grams = Number(flBody && flBody.grams);
    var meal = diary.normalizeMeal(flBody && flBody.meal, '');
    var date = String((flBody && flBody.date) || today()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return sendJson(res, 400, { error: 'data non valida' });
    if (!meal) {
      return sendJson(res, 400, { error: 'tipo pasto obbligatorio: ' + diary.MEALS.join(', ') });
    }
    if (!Number.isFinite(grams) || grams <= 0) return sendJson(res, 400, { error: 'grammatura non valida' });
    var food = foodId ? state.foods.find(function (f) { return f.id === foodId; }) : null;
    /* Una voce scelta da un database esterno (o inserita a mano) porta con sé i
       propri valori: così l'atleta non deve prima importarla in libreria. */
    var external = flBody && flBody.external ? flBody.external : null;
    if (!food && !external) return sendJson(res, foodId ? 404 : 400, { error: foodId ? 'alimento non trovato' : 'alimento obbligatorio' });
    var basis = food ? { kcal: food.kcal, p: food.p, c: food.c, fat: food.fat, fiber: food.fiber, sugar: food.sugar, sodium: food.sodium } : {
      kcal: Number(external.kcal) || 0,
      p: Number(external.p) || 0,
      c: Number(external.c) || 0,
      fat: Number(external.fat) || 0,
      fiber: external.fiber == null ? null : Number(external.fiber),
      sugar: external.sugar == null ? null : Number(external.sugar),
      sodium: external.sodium == null ? null : Number(external.sodium)
    };
    var entry = diary.recompute({ grams: grams }, basis, grams);
    if (!entry) return sendJson(res, 400, { error: 'grammatura non valida' });
    entry.id = 'fl_' + crypto.randomBytes(4).toString('hex');
    entry.foodId = foodId || '';
    entry.foodName = String(food ? food.name : (external.name || 'Alimento')).slice(0, 120);
    entry.unit = 'g';
    entry.meal = meal;
    entry.date = date;
    entry.time = new Date().toISOString().slice(11, 16);
    entry.source = food ? '' : String((external && external.source) || 'esterno');
    /* La voce arrivata dalla stima dell'assistente (foto, etichetta o voce)
       resta una stima: si salva solo dopo la conferma dell'atleta e porta il
       segno `estimated`, con la confidenza proposta quando c'è. */
    const estimated = !!(flBody && flBody.estimated === true) && !food;
    if (estimated) {
      entry.estimated = true;
      const confidence = Number(flBody && flBody.confidence);
      if (Number.isFinite(confidence) && confidence >= 0 && confidence <= 1) entry.confidence = Math.round(confidence * 100) / 100;
    }
    entry.loggedAt = Date.now();
    fla.foodLog = fla.foodLog || [];
    fla.foodLog.push(entry);
    if (fla.foodLog.length > 1500) fla.foodLog = fla.foodLog.slice(-1500);
    if (flOpKey) {
      const retained = fla.diaryOps.filter(function (op) { return op && Number(op.at) > Date.now() - 7 * 86400000; });
      fla.diaryOps = retained.concat({ id: flOpKey, at: Date.now() }).slice(-1000);
    }
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, {
      ok: true, entry: entry, athleteId: fla.id,
      foodLog: fla.foodLog || [], hydration: fla.hydration || []
    });
  }

  /* Modifica della dose di una voce del diario: ricalcola i valori e conserva
     la revisione, così resta tracciato chi ha cambiato cosa. */
  if (pathname === '/api/food-log' && req.method === 'PATCH') {
    if (sess.role !== 'atleta') return sendJson(res, 403, { error: 'riservato agli atleti' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const ath = state.athletes.find(function (x) { return x.id === sess.athleteId; });
    if (!ath) return sendJson(res, 404, { error: 'atleta non trovato' });
    const body = await bodyJson(req);
    const id = String((body && body.id) || '');
    const grams = Number(body && body.grams);
    if (!id || !Number.isFinite(grams) || grams <= 0) return sendJson(res, 400, { error: 'grammatura non valida' });
    const entry = (ath.foodLog || []).find(function (l) { return l.id === id; });
    if (!entry) return sendJson(res, 404, { error: 'voce non trovata' });
    const food = entry.foodId ? state.foods.find(function (f) { return f.id === entry.foodId; }) : null;
    const next = diary.recompute(entry, food, grams);
    if (!next) return sendJson(res, 400, { error: 'grammatura non valida' });
    ath.foodLogRevisions = Array.isArray(ath.foodLogRevisions) ? ath.foodLogRevisions : [];
    ath.foodLogRevisions.push({
      id: entry.id,
      at: Date.now(),
      by: 'atleta',
      from: { grams: entry.grams, kcal: entry.kcal, p: entry.p, c: entry.c, fat: entry.fat },
      to: { grams: next.grams, kcal: next.kcal, p: next.p, c: next.c, fat: next.fat }
    });
    if (ath.foodLogRevisions.length > 200) ath.foodLogRevisions = ath.foodLogRevisions.slice(-200);
    Object.assign(entry, next);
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

  /* ==================== Condivisioni da verificare (UX-10) ==================== */
  /* Una pagina condivisa verso l'app diventa una bozza da verificare: non è una
     registrazione automatica (niente nota, ricetta o alimento nel diario). La
     conferma o lo scarto li fa la persona che l'ha condivisa; l'amministratore
     può tutte. */
  function shareOwnerOf(sess) {
    if (sess.role === 'atleta') return { role: 'atleta', athleteId: sess.athleteId, staffId: '' };
    return { role: sess.role, athleteId: '', staffId: sess.staffId || (sess.role === 'coach' ? 'coach' : '') };
  }
  function draftsVisibleTo(sess) {
    const owner = shareOwnerOf(sess);
    return shareBook.visibleDrafts(state.shareDrafts || [], {
      role: sess.role, athleteId: owner.athleteId, staffId: owner.staffId
    });
  }
  function canTouchDraft(sess, draft) {
    if (!draft) return false;
    if (sess.role === 'admin') return true;
    return draft.ownerKey === shareBook.ownerKeyOf(shareOwnerOf(sess));
  }

  if (pathname === '/api/share-drafts' && req.method === 'GET') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    return sendJson(res, 200, { drafts: draftsVisibleTo(sess) });
  }

  if (pathname === '/api/share-drafts' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const owner = shareOwnerOf(sess);
    const draft = shareBook.draftOf(body, {
      id: 'sd_' + crypto.randomBytes(6).toString('hex'),
      kind: body.kind,
      author: sess.role,
      athleteId: owner.athleteId,
      staffId: owner.staffId,
      role: sess.role,
      date: today(),
      now: Date.now()
    });
    if (!draft) return sendJson(res, 400, { error: 'niente di condiviso da salvare' });
    state.shareDrafts = Array.isArray(state.shareDrafts) ? state.shareDrafts : [];
    const mine = state.shareDrafts.filter(function (row) { return row && row.ownerKey === draft.ownerKey; });
    if (mine.length >= shareBook.MAX_DRAFTS) {
      return sendJson(res, 409, { error: 'limite di bozze condivise raggiunto: confermane o scartane una' });
    }
    state.shareDrafts.push(draft);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.shareDrafts = state.shareDrafts.filter(function (row) { return row !== draft; });
      return sendJson(res, 503, { error: 'bozza non salvata, riprova' });
    }
    audit(auditFrom(req, sess, 'share-draft.create', draft.id, { kind: draft.kind }));
    return sendJson(res, 200, { ok: true, draft: draft, drafts: draftsVisibleTo(sess) });
  }

  if (pathname === '/api/share-drafts/confirm' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const draft = (state.shareDrafts || []).find(function (row) { return row && row.id === String(body.id || ''); });
    if (!draft) return sendJson(res, 404, { error: 'bozza non trovata' });
    if (!canTouchDraft(sess, draft)) return sendJson(res, 403, { error: 'la bozza è di un’altra persona' });
    if (draft.status !== 'draft') return sendJson(res, 409, { error: 'bozza già confermata' });
    const before = JSON.parse(JSON.stringify(draft));
    const confirmed = shareBook.confirmDraft(draft, { now: Date.now(), by: sess.role });
    if (!confirmed) return sendJson(res, 409, { error: 'bozza già confermata' });
    Object.keys(draft).forEach(function (key) { delete draft[key]; });
    Object.assign(draft, confirmed);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      Object.keys(draft).forEach(function (key) { delete draft[key]; });
      Object.assign(draft, before);
      return sendJson(res, 503, { error: 'conferma non salvata, riprova' });
    }
    audit(auditFrom(req, sess, 'share-draft.confirm', draft.id, { kind: draft.kind }));
    return sendJson(res, 200, { ok: true, draft: draft, drafts: draftsVisibleTo(sess) });
  }

  if (pathname === '/api/share-drafts/discard' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const drafts = Array.isArray(state.shareDrafts) ? state.shareDrafts : [];
    const draft = drafts.find(function (row) { return row && row.id === String(body.id || ''); });
    if (!draft) return sendJson(res, 404, { error: 'bozza non trovata' });
    if (!canTouchDraft(sess, draft)) return sendJson(res, 403, { error: 'la bozza è di un’altra persona' });
    const before = drafts.slice();
    state.shareDrafts = drafts.filter(function (row) { return row !== draft; });
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.shareDrafts = before;
      return sendJson(res, 503, { error: 'scarto non salvato, riprova' });
    }
    audit(auditFrom(req, sess, 'share-draft.discard', draft.id, { kind: draft.kind }));
    return sendJson(res, 200, { ok: true, drafts: draftsVisibleTo(sess) });
  }

  /* ==================== Ricette (catalogo, coach e atleta) ==================== */
  /* `visibility: 'shared'` è il catalogo visibile a tutti gli atleti;
     `'private'` è una ricetta del singolo atleta, visibile solo a lui e al coach. */
  function visibleRecipesFor(session) {
    const all = state.recipes || [];
    if (access.isStaff(session.role)) return all;
    const mine = session.athleteId;
    return all.filter(function (r) {
      if (!r) return false;
      if (r.visibility === 'private') return r.ownerId === mine;
      return true;
    });
  }

  if (pathname === '/api/recipes' && req.method === 'GET') {
    ensureGroups();
    return sendJson(res, 200, { recipes: visibleRecipesFor(sess) });
  }

  if (pathname === '/api/recipes' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    /* Il catalogo delle ricette è della nutrizione (F-016): lo scrive chi ha
       `recipes:write` — il nutrizionista, il nutricoach, l'amministratore — e
       l'atleta, che le sue private le crea. Il coach le legge. */
    if (sess.role !== 'atleta' && !access.can(sess.role, 'recipes:write')) {
      return sendJson(res, 403, { error: 'il catalogo delle ricette lo scrive il nutrizionista', code: 'recipes-role-required' });
    }
    const rb = await bodyJson(req);
    const athleteOwn = sess.role === 'atleta';
    const cleaned = cleanRecipeInput(rb, state.foods);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    const recipe = Object.assign({
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      created: Date.now(),
      ownerId: athleteOwn ? sess.athleteId : '',
      visibility: athleteOwn ? 'private' : (rb && rb.visibility === 'private' ? 'private' : 'shared')
    }, cleaned.recipe, {
      macros: recipeBook.computeMacros(cleaned.recipe, state.foods)
    });
    state.recipes = state.recipes || [];
    state.recipes.push(recipe);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipe: recipe, recipes: visibleRecipesFor(sess) });
  }

  if (pathname === '/api/recipes' && req.method === 'PUT') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    /* Stessa regola della creazione (F-016): il catalogo lo modifica chi nutre,
       l'atleta solo le sue. */
    if (sess.role !== 'atleta' && !access.can(sess.role, 'recipes:write')) {
      return sendJson(res, 403, { error: 'il catalogo delle ricette lo scrive il nutrizionista', code: 'recipes-role-required' });
    }
    const body = await bodyJson(req);
    const entry = (state.recipes || []).find(function (r) { return r.id === (body && body.id); });
    if (!entry) return sendJson(res, 404, { error: 'ricetta non trovata' });
    if (sess.role === 'atleta' && entry.ownerId !== sess.athleteId) {
      return sendJson(res, 403, { error: 'puoi modificare solo le tue ricette' });
    }
    const cleaned = cleanRecipeInput(Object.assign({}, entry, body), state.foods);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    Object.assign(entry, cleaned.recipe, {
      macros: recipeBook.computeMacros(cleaned.recipe, state.foods),
      updated: Date.now()
    });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipe: entry, recipes: visibleRecipesFor(sess) });
  }

  if (pathname === '/api/recipes' && req.method === 'DELETE') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    /* Stessa regola della creazione (F-016). */
    if (sess.role !== 'atleta' && !access.can(sess.role, 'recipes:write')) {
      return sendJson(res, 403, { error: 'il catalogo delle ricette lo scrive il nutrizionista', code: 'recipes-role-required' });
    }
    const body = await bodyJson(req);
    const id = body && body.id;
    const entry = (state.recipes || []).find(function (r) { return r.id === id; });
    if (!entry) return sendJson(res, 404, { error: 'ricetta non trovata' });
    if (sess.role === 'atleta' && entry.ownerId !== sess.athleteId) {
      return sendJson(res, 403, { error: 'puoi eliminare solo le tue ricette' });
    }
    /* Le ricette del catalogo vengono nascoste, non ricreate al riavvio. */
    if (entry.source && entry.source.type === 'catalogo') {
      if (!Array.isArray(state.removedRecipeSeeds)) state.removedRecipeSeeds = [];
      state.removedRecipeSeeds.push(entry.id);
    }
    state.recipes = (state.recipes || []).filter(function (r) { return r.id !== id; });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipes: visibleRecipesFor(sess) });
  }

  /* Ricette pronte da un catalogo esterno gratuito (TheMealDB). */
  if (pathname === '/api/recipes/search' && req.method === 'GET') {
    const query = String(searchParams.get('q') || '').trim().slice(0, 60);
    try {
      const meals = await integrations.searchRecipes(query);
      const recipes = meals.map(function (meal) { return recipeBook.normalizeExternal(meal, state.foods); }).filter(Boolean);
      return sendJson(res, 200, {
        recipes: recipes,
        source: 'TheMealDB',
        notice: query ? '' : 'Catalogo italiano: nomina un piatto per cercare tra tutte le cucine.'
      });
    } catch (e) {
      return sendJson(res, 502, { error: 'catalogo online non raggiungibile: ' + e.message });
    }
  }

  /* Importazione da un link: il server legge la pagina (schema.org ld+json o
     microdata) e restituisce una bozza da controllare. Non scrive nell'archivio:
     la ricetta entra solo quando l'utente conferma con POST /api/recipes. */
  if (pathname === '/api/recipes/import-link' && req.method === 'POST') {
    if (sess.role !== 'atleta' && !access.can(sess.role, 'recipes:write')) {
      return sendJson(res, 403, { error: 'il catalogo delle ricette lo scrive il nutrizionista', code: 'recipes-role-required' });
    }
    const body = (await bodyJson(req)) || {};
    try {
      const draft = await recipeImportBook.fetchRecipePage(body.url);
      return sendJson(res, 200, { ok: true, draft: draft });
    } catch (e) {
      const status = Number(e && e.status) || 502;
      const code = String((e && e.code) || 'recipe-import');
      const message = (e && e.message) || 'importazione non riuscita';
      return sendJson(res, status, { error: message, code: code });
    }
  }

  if (pathname === '/api/recipes/import' && req.method === 'POST') {
    /* L'importazione scrive nel catalogo condiviso: nutrizione (F-016). */
    if (!access.isStaff(sess.role) || !access.can(sess.role, 'recipes:write')) {
      return sendJson(res, 403, { error: 'il catalogo lo alimenta il nutrizionista', code: 'recipes-role-required' });
    }
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const cleaned = cleanRecipeInput(body, state.foods);
    if (cleaned.error) return sendJson(res, 400, { error: cleaned.error });
    const recipe = Object.assign({
      id: 'r_' + crypto.randomBytes(4).toString('hex'),
      created: Date.now(),
      ownerId: '',
      visibility: 'shared'
    }, cleaned.recipe, { macros: recipeBook.computeMacros(cleaned.recipe, state.foods) });
    state.recipes = state.recipes || [];
    state.recipes.push(recipe);
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, recipe: recipe, recipes: state.recipes });
  }

  /* La ricetta assegnata a un atleta: una copia con le grammature scalate
     resta nello storico dell'atleta. La fa chi cura la nutrizione
     (`recipes:publish`), non il coach (F-016). */
  if (pathname === '/api/recipes/assign' && req.method === 'POST') {
    if (!access.can(sess.role, 'recipes:publish')) return sendJson(res, 403, { error: 'le ricette le assegna chi cura la nutrizione', code: 'recipes-role-required' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const recipe = (state.recipes || []).find(function (r) { return r.id === String(body.recipeId || ''); });
    if (!recipe) return sendJson(res, 404, { error: 'ricetta non trovata' });
    const targets = Array.isArray(body.athleteIds) && body.athleteIds.length
      ? body.athleteIds
      : (body.athleteId ? [body.athleteId] : (state.groups || []).filter(function (g) { return g.id === body.groupId; }).reduce(function (ids, g) { return ids.concat(g.ids || []); }, []));
    if (!targets.length) return sendJson(res, 400, { error: 'scegli almeno un atleta' });
    const factor = Number(body.factor) > 0 ? Math.max(0.2, Math.min(6, Number(body.factor))) : 1;
    const note = String(body.note || '').slice(0, 300);
    const created = [];
    targets.forEach(function (id) {
      const athlete = state.athletes.find(function (x) { return x.id === id; });
      if (!athlete) return;
      athlete.assignedRecipes = Array.isArray(athlete.assignedRecipes) ? athlete.assignedRecipes : [];
      const entry = {
        id: 'ar_' + crypto.randomBytes(4).toString('hex'),
        recipeId: recipe.id,
        name: recipe.name,
        meal: recipe.meal || 'Pranzo',
        ingredients: recipeBook.scaledIngredients(recipe, factor),
        instructions: recipe.instructions || '',
        servings: 1,
        factor: Math.round(factor * 100) / 100,
        macros: recipeBook.computeMacros(recipeBook.scale(recipe, factor), state.foods),
        estimated: recipe.estimated === true,
        note: note,
        assignedAt: Date.now(),
        assignedBy: sess.role
      };
      athlete.assignedRecipes.push(entry);
      if (athlete.assignedRecipes.length > 60) athlete.assignedRecipes = athlete.assignedRecipes.slice(-60);
      athlete.notes = Array.isArray(athlete.notes) ? athlete.notes : [];
      athlete.notes.push({
        id: 'n_' + crypto.randomBytes(4).toString('hex'),
        date: today(),
        at: Date.now(),
        text: 'Ricetta assegnata: ' + recipe.name + ' (' + entry.macros.perServing.kcal + ' kcal)' + (note ? ' — ' + note : ''),
        author: 'coach',
        vis: true,
        kind: 'recipe'
      });
      sendNotification('recipe', [athlete.id], 'Nuova ricetta: ' + recipe.name, { recipeId: recipe.id });
      created.push({ athleteId: athlete.id, assignment: entry });
    });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, assigned: created.length, created: created });
  }

  if (pathname === '/api/recipes/assign' && req.method === 'DELETE') {
    if (!access.can(sess.role, 'recipes:publish')) return sendJson(res, 403, { error: 'le ricette le assegna chi cura la nutrizione', code: 'recipes-role-required' });
    const body = (await bodyJson(req)) || {};
    let removed = 0;
    const athletes = body.athleteId
      ? state.athletes.filter(function (a) { return a.id === body.athleteId; })
      : state.athletes;
    athletes.forEach(function (athlete) {
      const before = (athlete.assignedRecipes || []).length;
      athlete.assignedRecipes = (athlete.assignedRecipes || []).filter(function (x) { return x.id !== body.id; });
      removed += before - athlete.assignedRecipes.length;
    });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, removed: removed });
  }

  /* ==================== Valutazioni del coach ==================== */
  /* BIA (bioimpedenziometria) e test di endurance: li inserisce il coach,
     l'atleta li vede nella propria scheda. */
  if (pathname === '/api/athlete-tests' && req.method === 'POST') {
    if (!access.can(sess.role, 'tests:write')) return sendJson(res, 403, { error: 'solo il coach inserisce le valutazioni' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova dopo' });
    const body = (await bodyJson(req)) || {};
    const athlete = state.athletes.find(function (x) { return x.id === String(body.athleteId || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    const built = buildAssessment(body);
    if (built.error) return sendJson(res, 400, { error: built.error });
    if (!healthConsentOf(athlete).granted) return sendJson(res, 409, { error: 'serve il consenso ai dati di salute prima di registrarli', code: 'health-consent' });
    athlete.tests = Array.isArray(athlete.tests) ? athlete.tests : [];
    const entry = Object.assign({ id: 't_' + crypto.randomBytes(4).toString('hex'), createdAt: Date.now(), createdBy: sess.role }, built.test);
    athlete.tests.push(entry);
    if (athlete.tests.length > 200) athlete.tests = athlete.tests.slice(-200);
    /* La BIA più recente aggiorna i dati del profilo usati dai piani. */
    if (built.test.kind === 'bia' && built.test.weight) athlete.weight = built.test.weight;
    if (built.test.kind === 'bia' && built.test.fatPct) athlete.bodyFat = built.test.fatPct;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'athlete-test', athlete.id, { kind: built.test.kind }));
    return sendJson(res, 200, { ok: true, test: entry, tests: athlete.tests });
  }

  if (pathname === '/api/athlete-tests' && req.method === 'DELETE') {
    if (!access.can(sess.role, 'tests:write')) return sendJson(res, 403, { error: 'solo il coach' });
    const body = (await bodyJson(req)) || {};
    const athlete = state.athletes.find(function (x) { return x.id === String(body.athleteId || ''); });
    if (!athlete) return sendJson(res, 404, { error: 'atleta non trovato' });
    athlete.tests = (athlete.tests || []).filter(function (t) { return t.id !== body.id; });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    return sendJson(res, 200, { ok: true, tests: athlete.tests });
  }


  /* ==================== Race fueling calculator (coach/atleta) ==================== */
  /* Una traccia GPX diventa i tre numeri che servono al piano: durata, distanza
     e dislivello positivo. La traccia non si conserva: si legge e si scarta. */
  if (pathname === '/api/race-fuel/gpx' && req.method === 'POST') {
    if (!sess) return sendJson(res, 401, { error: 'Accesso richiesto' });
    const body = (await bodyJson(req)) || {};
    const text = String(body.gpx || '');
    if (text.length > 4 * 1024 * 1024) return sendJson(res, 413, { error: 'il file GPX supera i 4 MB: esporta solo la traccia' });
    const track = gpxBook.summary(text);
    if (track.error) return sendJson(res, 400, { error: track.error });
    return sendJson(res, 200, track);
  }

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

  /* ==================== Obiettivo peso (solo coach) ==================== */
  /* L'obiettivo lo fissa il coach: l'atleta lo vede e lo segue, non lo cambia. */
  if (pathname === '/api/weight-goal' && req.method === 'POST') {
    if (!access.can(sess.role, 'weight-goal:write')) return sendJson(res, 403, { error: 'solo il coach può fissare l’obiettivo peso' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var wb = await bodyJson(req);
    var wa = state.athletes.find(function (x) { return x.id === String((wb && wb.athleteId) || ''); });
    if (!wa) return sendJson(res, 404, { error: 'atleta non trovato' });
    if (wb && wb.clear) {
      wa.weightGoal = null;
      state.updatedAt = Date.now();
      if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
      audit(auditFrom(req, sess, 'weight-goal', wa.id, { cleared: true }));
      return sendJson(res, 200, { ok: true, weightGoal: null });
    }
    var target = Number(wb && wb.target);
    var deadline = String((wb && wb.deadline) || '').trim();
    if (!Number.isFinite(target) || target < 30 || target > 150) return sendJson(res, 400, { error: 'peso target non valido (30-150 kg)' });
    if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return sendJson(res, 400, { error: 'scadenza non valida (AAAA-MM-GG)' });
    wa.weightGoal = {
      target: target,
      deadline: deadline,
      note: String((wb && wb.note) || '').slice(0, 300),
      setAt: Date.now(),
      setBy: sess.role
    };
    /* Il deficit giornaliero è una stima: 7700 kcal per kg di massa grassa. */
    var currentWeight = wa.weight || target;
    var diff = currentWeight - target;
    var weeks = deadline ? Math.max(1, Math.ceil((new Date(deadline) - Date.now()) / (7 * 24 * 3600 * 1000))) : 8;
    var weeklyRate = diff / weeks;
    wa.weightGoal.dailyDeficit = Math.round(weeklyRate * 7700 / 7);
    wa.weightGoal.weeklyRate = Math.round(weeklyRate * 100) / 100;
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'weight-goal', wa.id, { target: target }));
    return sendJson(res, 200, { ok: true, weightGoal: wa.weightGoal });
  }

  if (pathname === '/api/weight-goal' && req.method === 'GET') {
    var wgId = access.isStaff(sess.role) ? String(searchParams.get('athleteId') || '') : sess.athleteId;
    var wg = state.athletes.find(function (x) { return x.id === wgId; });
    if (!wg) return sendJson(res, 404, { error: 'atleta non trovato' });
    return sendJson(res, 200, { weightGoal: wg.weightGoal || null, currentWeight: wg.weight || null });
  }

  /* ==================== Periodizzazione carboidrati (solo coach) ==================== */
  if (pathname === '/api/carb-periodization' && req.method === 'POST') {
    if (!access.can(sess.role, 'periodization:write')) return sendJson(res, 403, { error: 'solo il coach imposta la periodizzazione' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    var cpb = await bodyJson(req);
    var cpa = state.athletes.find(function (x) { return x.id === String((cpb && cpb.athleteId) || ''); });
    if (!cpa) return sendJson(res, 404, { error: 'atleta non trovato' });
    var enabled = !!(cpb && cpb.enabled);
    var method = ['conservative', 'moderate', 'aggressive'].indexOf(String((cpb && cpb.method) || '')) >= 0
      ? String(cpb.method)
      : 'moderate';
    cpa.carbPeriodization = { enabled: enabled, method: method, updatedAt: Date.now(), setBy: sess.role };
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'carb-periodization', cpa.id, { enabled: enabled, method: method }));
    return sendJson(res, 200, { ok: true, carbPeriodization: cpa.carbPeriodization });
  }

  if (pathname === '/api/carb-periodization' && req.method === 'GET') {
    var cpId = access.isStaff(sess.role) ? String(searchParams.get('athleteId') || '') : sess.athleteId;
    var cpg = state.athletes.find(function (x) { return x.id === cpId; });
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
    var todayIdx = weekDayIndex();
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

  /* Età dell'ultimo backup cifrato fuori sede: il coach la vede nel pannello
     Backup, così un fermo dei job pianificati si nota prima che `/opsz` scatti
     sulle 72 ore. Solo metadati operativi, nessun dato personale. */
  if (pathname === '/api/backup-status' && req.method === 'GET') {
    if (!access.isStaff(sess.role)) return sendJson(res, 403, { error: 'solo coach e amministratore' });
    const at = Number(state && state.ops && state.ops.lastBackupAt) || 0;
    const ageMs = at ? Date.now() - at : Infinity;
    return sendJson(res, 200, {
      at: at || null,
      hours: Number.isFinite(ageMs) ? Math.floor(ageMs / 3600000) : null,
      recent: ageMs <= OPS_WINDOWS.backupRecentMs,
      stale: ageMs > OPS_WINDOWS.backupMaxAgeMs,
      warnHours: OPS_WINDOWS.backupRecentMs / 3600000,
      stopHours: OPS_WINDOWS.backupMaxAgeMs / 3600000,
      snapshotAt: lastSnapshotAt || null,
      name: String((state && state.ops && state.ops.lastBackupName) || ''),
      bytes: Number((state && state.ops && state.ops.lastBackupBytes) || 0)
    });
  }

  /* ==================== amministrazione del sito ==================== */
  /* Tutte le rotte qui sotto sono riservate all'amministratore: il coach
     gestisce atleti e piani, ma non l'archivio, le sessioni o le impostazioni. */
  if (pathname.indexOf('/api/admin/') === 0 && !access.isAdmin(sess.role)) {
    return sendJson(res, 403, { error: 'riservato all\'amministratore del sito' });
  }

  if (pathname === '/api/admin/role-preview' && req.method === 'GET') {
    const role = searchParams.get('role');
    if (!access.ROLES.includes(role)) {
      return sendJson(res, 400, { error: 'scegli un ruolo valido' });
    }
    const demoSettings = access.normalizeSettings({ separationOfDuties: settings().separationOfDuties });
    const preview = JSON.stringify({
      role,
      version: APP_VERSION,
      settings: demoSettings,
      permissions: access.effectivePermissions(role, demoSettings.separationOfDuties)
    }).replace(/</g, '\\u003c');
    const [index, style] = await Promise.all(['index.html', 'app.css'].map((file) =>
      fs.promises.readFile(path.join(__dirname, file), 'utf8')
    ));
    const nonce = crypto.randomBytes(18).toString('base64');
    const shell = index
      .replace(/\b(src|href)="([a-z][^":]*)"/gi, '$1="/$2"')
      .replace(/<link rel="stylesheet" href="\/app\.css[^"]*">/, () => '<style>' + style + '</style>')
      .replace(/<script([^>]*)\ssrc=/g, '<script$1 nonce="' + nonce + '" src=')
      .replace('<body data-role="none">', () => '<body data-role="none" data-role-preview>' +
        '<script id="rolePreviewConfig" type="application/json">' + preview + '</script>');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; font-src 'self'; style-src 'unsafe-inline'; " +
      "script-src 'nonce-" + nonce + "'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'; sandbox allow-scripts");
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(shell);
  }

  if (pathname === '/api/admin/handoff' && req.method === 'GET') {
    try {
      const markdown = await fs.promises.readFile(path.join(__dirname, 'ops', 'Passaggio-Fuel-Coach.md'), 'utf8');
      return sendJson(res, 200, { markdown: markdown });
    } catch (e) {
      return sendJson(res, 500, { error: 'documento operativo non disponibile' });
    }
  }

  if (pathname === '/api/admin/channels' && req.method === 'GET') {
    const conf = channels.config().telegram;
    const origin = publicOriginOf(req);
    let webhook = null;
    if (conf.token) {
      try { webhook = await channels.telegramWebhookInfo(); }
      catch (e) { webhook = { url: '', pending: 0, lastError: e.message, lastErrorAt: 0 }; }
    }
    return sendJson(res, 200, {
      status: channels.status(),
      telegramWebhookSecret: TELEGRAM_WEBHOOK_SECRET.slice(0, 6) + '…',
      webhookPath: '/api/channels/telegram/webhook',
      whatsappWebhookPath: '/api/channels/whatsapp/webhook',
      expectedWebhookUrl: origin ? origin + '/api/channels/telegram/webhook' : '',
      webhook: webhook
    });
  }

  /* Registra il webhook del bot: senza di questo Telegram consegna i messaggi
     solo se qualcuno interroga getUpdates, e un servizio che dorme non lo fa. */
  if (pathname === '/api/admin/channels/telegram-webhook' && req.method === 'POST') {
    const conf = channels.config().telegram;
    if (!conf.token) {
      return sendJson(res, 503, { error: 'Telegram non configurato: imposta TELEGRAM_BOT_TOKEN nelle chiavi del progetto' });
    }
    const body = (await bodyJson(req)) || {};
    const origin = publicOriginOf(req);
    const url = String(body.url || '').trim() || (origin ? origin + '/api/channels/telegram/webhook' : '');
    if (!/^https:\/\//i.test(url)) {
      return sendJson(res, 400, {
        error: 'Serve un indirizzo pubblico https: avvia il servizio su Render o Cloud Run, oppure indica l’URL completo del webhook'
      });
    }
    try {
      await channels.setTelegramWebhook(url, TELEGRAM_WEBHOOK_SECRET);
    } catch (e) {
      return sendJson(res, 502, { error: e.message });
    }
    audit(auditFrom(req, sess, 'channels.telegram-webhook', url, {}));
    return sendJson(res, 200, { ok: true, url: url });
  }

  /* Copia completa per il backup automatico: la legge solo l'amministratore.
     Passa dall'app (e non dalla chiave di servizio Supabase) così il backup
     funziona con le sole credenziali che l'app già conosce; il file viene
     cifrato prima di lasciare il runner. */
  if (pathname === '/api/admin/backup' && req.method === 'GET') {
    if (!access.isAdmin(sess.role)) return sendJson(res, 403, { error: 'riservato all’amministratore del sito' });
    if (!state || !storageReady) return sendJson(res, 503, { error: 'archivio in caricamento, riprova tra poco' });
    if (!adminReauthenticated(req, sess)) {
      audit(auditFrom(req, sess, 'admin.backup', 'state', { ok: false, reason: 'reauth-required' }));
      return sendJson(res, 403, { error: 'riauthenticazione richiesta: invia la password attuale in x-reauth-password', code: 'reauth-required' });
    }
    audit(auditFrom(req, sess, 'admin.backup', 'state', { ok: true, credentialsIncluded: false }));
    return sendJson(res, 200, minimizedAdminCopy(false));
  }

  if (pathname === '/api/admin/overview' && req.method === 'GET') {
    const list = [];
    sessions.forEach(function (s, sid) { list.push(sessionPublic(sid, s)); });
    /* L'archivio viaggia intero al browser del coach a ogni lettura: la
       dimensione che conta è quella del corpo già sanitizzato, non del file
       su disco (che contiene anche hash e segreti). Quando cresce, il
       salvataggio e il polling diventano lenti prima che qualcuno se ne
       accorga: la soglia lo rende visibile in Panoramica. */
    const archiveSizeWarn = (function () {
      const body = JSON.stringify(sanitizeStateForClient({
        v: state.v, schemaVersion: state.schemaVersion || 1,
        foods: state.foods, schemes: state.schemes, athletes: state.athletes,
        savedStudies: state.savedStudies || [], shareDrafts: state.shareDrafts || [], auth: security.publicAuth(state.auth), updatedAt: state.updatedAt || 0,
        groups: state.groups || [], notifications: state.notifications || [],
        recipes: state.recipes || [], racePlans: state.racePlans || [],
        settings: { theme: access.normalizeTheme(settings().theme) }
      }));
      return { bytes: Buffer.byteLength(body), warnMb: 8, stopMb: 20 };
    })();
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
      supabaseSqlEditorUrl: SB_SQL_EDITOR_URL,
      historyReady: USE_SUPABASE && historyReady !== false,
      lastSnapshotAt: lastSnapshotAt,
      uptimeSeconds: Math.round((Date.now() - STARTED_AT) / 1000),
      node: process.version,
      memoryMb: Math.round(process.memoryUsage().rss / 1048576),
      archiveSizeWarn: archiveSizeWarn,
      /* Errori JavaScript degli utenti, contati per firma: la lista vera sta nel
         registro, qui c'è il numero che serve per accorgersene. */
      clientErrorCount: clientErrorsBook.summary(state.clientErrors),
      adminUser: ADMIN_USER,
      coachUser: COACH_USER,
      adminPasswordFromEnv: adminPasswordManagedByEnv(),
      coachPasswordFromEnv: coachCredentialSetBy() === 'env',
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

  /* Rapporto operativo mensile del cliente: solo aggregati d'uso e stato dei
     servizi, in un file di testo o PDF scaricabile. Sola lettura: non scrive
     nell'archivio, non registra voci e non invia nulla. */
  if (pathname === '/api/admin/ops-report' && req.method === 'GET') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const wanted = String((searchParams && searchParams.get('month')) || '').trim();
    const month = wanted || today().slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return sendJson(res, 400, { error: 'mese non valido: usa AAAA-MM' });
    }
    const format = String((searchParams && searchParams.get('format')) || '').trim().toLowerCase();
    if (format && format !== 'txt' && format !== 'pdf') {
      return sendJson(res, 400, { error: 'formato non valido: usa txt o pdf' });
    }
    const report = opsReportBook.build(state, { month: month, now: Date.now(), version: APP_VERSION });
    if (!report || report.error) {
      return sendJson(res, 400, { error: (report && report.error) || 'mese non valido: usa AAAA-MM' });
    }
    const isPdf = format === 'pdf';
    const body = isPdf ? opsReportBook.pdf(report) : opsReportBook.text(report);
    res.writeHead(200, {
      'Content-Type': isPdf ? 'application/pdf' : 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="fuel-coach-rapporto-operativo-' + month + (isPdf ? '.pdf' : '.txt') + '"',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(body)
    });
    return res.end(body);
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
    const currentKey = currentSid ? sessionHash(currentSid) : '';
    /* Un dispositivo per volta: si chiude solo quella sessione, e mai quella che
       sta chiedendo la revoca (l'amministratore non si butta fuori da solo). */
    if (scope === 'device') {
      const wanted = String(body.id || '');
      if (!wanted) return sendJson(res, 400, { error: 'manca il dispositivo da disconnettere' });
      let found = 0;
      sessions.forEach(function (s, key) {
        if (key === currentKey) return;
        if (sessionLabel(key) !== wanted) return;
        sessions.delete(key); found += 1;
      });
      syncSessionsToState();
      if (storageReady) void persist();
      audit(auditFrom(req, sess, 'sessions-revoke', 'device', { removed: found }));
      return sendJson(res, 200, { ok: true, removed: found, remaining: sessions.size });
    }
    sessions.forEach(function (s, key) {
      if (scope === 'all') { sessions.delete(key); removed += 1; return; }
      if (scope === 'role' && s.role === body.role && key !== currentKey) { sessions.delete(key); removed += 1; return; }
      if (scope === 'athlete' && s.athleteId === body.athleteId) { sessions.delete(key); removed += 1; return; }
      if (scope === 'others' && key !== currentKey) { sessions.delete(key); removed += 1; }
    });
    syncSessionsToState();
    if (storageReady) void persist();
    audit(auditFrom(req, sess, 'sessions-revoke', scope, { removed: removed }));
    return sendJson(res, 200, { ok: true, removed: removed, remaining: sessions.size });
  }

  /* Migrazione reversibile delle voci di diario importate da USDA verso gli
     alimenti italiani in libreria. Le ambigue restano visibili come "da rivedere". */
  if (pathname === '/api/admin/migrate-usda' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    const report = diary.migrateUsdaEntries(state, state.foods, { reverse: !!body.reverse });
    state.updatedAt = Date.now();
    if (!(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, body.reverse ? 'migrate-usda-reverse' : 'migrate-usda', 'diary', report));
    return sendJson(res, 200, { ok: true, report: report });
  }

  if (pathname === '/api/admin/audit' && req.method === 'GET') {
    const limit = Math.min(200, Math.max(1, Number(searchParams && searchParams.get('limit')) || 100));
    const all = Array.isArray(state.audit) ? state.audit.slice().reverse() : [];
    /* Registro esportabile: le stesse righe del pannello, filtrabili per
       persona, azione e periodo. Il file non contiene niente che il registro
       non conservi già. */
    if (String((searchParams && searchParams.get('format')) || '') === 'csv') {
      const stamp = function (value, fallback) {
        const text = String(value || '');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return fallback;
        return Date.parse(text + 'T00:00:00Z');
      };
      const out = access.auditCsv(state.audit, {
        who: String((searchParams && searchParams.get('who')) || ''),
        action: String((searchParams && searchParams.get('action')) || ''),
        from: stamp((searchParams && searchParams.get('from')), 0),
        to: stamp((searchParams && searchParams.get('to')), 0) + (stamp((searchParams && searchParams.get('to')), 0) ? 86399999 : 0),
        limit: 5000
      });
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="fuel-coach-registro-' + today() + '.csv"',
        'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(out.csv)
      });
      res.end(out.csv);
      audit(auditFrom(req, sess, 'audit-export', 'audit', { rows: out.count }));
      return true;
    }
    return sendJson(res, 200, { entries: all.slice(0, limit), total: all.length, cap: access.AUDIT_CAP });
  }

  /* Stato del sistema in una lettura sola: versione, uptime, lavoro periodico,
     archivio, copia, email, quote ed errori del client, con la soglia
     dichiarata. Un servizio facoltativo spento non è un guasto. */
  if (pathname === '/api/admin/system' && req.method === 'GET') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    const env = process.env;
    /* La posta si legge da `emailEnv()` — cioè dalle chiavi salvate dal pannello
       che prevalgono su quelle dell'ambiente — e non dal solo `process.env`:
       così la scheda Sistema non dice più «spento» a un servizio che sta
       inviando davvero. */
    let mail = { ready: false, name: 'resend' };
    try { mail = mailer.config(emailEnv()); } catch (e) { mail = { ready: false, name: 'resend' }; }
    const errors = state.clientErrors;
    const errorCount = Array.isArray(errors)
      ? errors.length
      : (errors && typeof errors === 'object'
        ? Object.keys(errors).reduce(function (sum, key) {
          const value = errors[key];
          if (Array.isArray(value)) return sum + value.length;
          return sum + (Number(value && value.count) || 0);
        }, 0)
        : 0);
    const metrics = {
      version: APP_VERSION,
      uptimeMinutes: Math.round(process.uptime() / 60),
      lastWorkAt: typeof lastWorkOkAt === 'number' ? lastWorkOkAt : 0,
      lastBackupAt: state.ops && state.ops.lastBackupAt ? state.ops.lastBackupAt : 0,
      storage: { ready: storageReady, configured: !!(env.SUPABASE_URL && env.SUPABASE_SERVICE_KEY) },
      email: { configured: !!mail.ready, verified: !!(mail.ready && state.emailSettings && state.emailSettings.verified === true), provider: String(mail.name || 'resend'), missing: mail.missing || [] },
      quotas: access.quotas(state),
      clientErrors: errorCount,
      /* Cifratura dei dati sanitari: se la chiave c'è e quanti campi sono
         davvero sigillati nell'archivio. Senza chiave si dice «non attiva»
         invece di lasciar credere che sia tutto protetto. */
      crypto: {
        configured: fieldcrypto.keyAvailable(env),
        sealed: fieldcrypto.count(state).sealed
      },
      /* Recapito per le segnalazioni: se manca, la scheda Sistema lo dice
         invece di lasciar credere che il file di segnalazione sia a posto. */
      securityContact: securityTxt.summaryFor(state, env)
    };
    metrics.memory = memoryInfo(process.memoryUsage());
    const summary = statusBook.build(metrics, { now: Date.now() });
    summary.memory = metrics.memory;
    summary.securityContact = metrics.securityContact;
    summary.providers = await statusBook.providers({
      env, mail, storage: metrics.storage, version: APP_VERSION,
      verify: !(process.env.NODE_ENV === 'test' || process.env.FC_DISABLE_JOBS === '1') && searchParams.get('verifyProviders') === '1'
    }, fetch);
    const staffRows = staffBook.list(state && state.staff).filter(function (row) { return row && !row.disabled; });
    let staffCount = staffRows.length;
    if (hasCoachCredential() && !staffRows.some(function (row) {
      return String(row.user || '').toLowerCase() === String(COACH_USER || 'coach').toLowerCase();
    })) staffCount += 1;
    const adminCreated = !!(state && state.adminPass && state.adminPass.salt && state.adminPass.hash) ||
      staffRows.some(function (row) { return row.role === 'admin'; });
    const probes = probesSnapshot();
    probes.lastAt = PROBE_HITS.lastAt;
    summary.deliveryChecklist = deliveryChecklistBook.build({
      supabase: {
        url: !!String(env.SUPABASE_URL || '').trim(),
        key: !!String(env.SUPABASE_SERVICE_KEY || '').trim(),
        configured: USE_SUPABASE,
        error: SB_CONFIG_ERROR || ''
      },
      crypto: secretsBook.status(env),
      accounts: { admin: adminCreated, staff: staffCount },
      backup: {
        lastBackupAt: Number(state.ops && state.ops.lastBackupAt) || 0,
        restoreAt: Number(state.ops && (state.ops.restoreDrillAt || (state.ops.restoreDrill && state.ops.restoreDrill.at))) || 0,
        restoreOk: !!(state.ops && state.ops.restoreDrill && state.ops.restoreDrill.ok === true)
      },
      monitoring: { probes: probes },
      email: {
        configured: !!mail.ready,
        verified: !!(mail.ready && state.emailSettings && state.emailSettings.verified === true)
      },
      channels: deliveryChecklistChannels(),
      version: {
        app: APP_VERSION,
        package: PACKAGE_VERSION,
        schema: state.schemaVersion,
        currentSchema: CURRENT_SCHEMA_VERSION,
        archiveTooNew: archiveTooNew
      }
    }, { now: Date.now() });
    return sendJson(res, 200, summary);
  }

  /* Quote: quanto si sta usando di ogni tetto, con «attenzione» all'80% e
     «pieno» al tetto. I tetti si possono alzare da qui, senza toccare la
     regola: un'installazione più grande non deve cambiare il codice. */
  if (pathname === '/api/admin/quotas' && req.method === 'GET') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    const wanted = String((searchParams && searchParams.get('maxAthletes')) || '');
    const overrides = {};
    if (Number(wanted) > 0) overrides.athletes = Number(wanted);
    return sendJson(res, 200, access.quotas(state, { max: overrides }));
  }

  if (pathname === '/api/admin/settings' && req.method === 'GET') {
    return sendJson(res, 200, {
      settings: settings(),
      defaults: access.DEFAULT_SETTINGS,
      themeDefaults: access.DEFAULT_THEME,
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

  /* Recapito per le segnalazioni di sicurezza: lo sceglie l'amministratore dal
     pannello Sistema e resta nell'archivio; /.well-known/security.txt lo
     pubblica. Vuoto toglie il recapito salvato; uno non valido non entra. */
  if (pathname === '/api/admin/security-contact' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await bodyJson(req)) || {};
    if (typeof body.contact !== 'string') return sendJson(res, 400, { error: 'manca il recapito' });
    const raw = body.contact.trim();
    const normalized = securityTxt.normalizeContact(raw);
    if (raw && !normalized) return sendJson(res, 400, { error: 'recapito non valido: usa mailto:... oppure https://...' });
    const had = Object.prototype.hasOwnProperty.call(state, 'securityContact');
    const previous = had ? state.securityContact : undefined;
    state.securityContact = normalized;
    state.updatedAt = Date.now();
    if (!(await persist())) {
      if (had) state.securityContact = previous;
      else delete state.securityContact;
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'security-contact', 'state', { contact: normalized }));
    return sendJson(res, 200, { ok: true, securityContact: securityTxt.summaryFor(state, process.env) });
  }

  /* Solo l'amministratore vede **se** una persona ha collegato il proprio
     assistente: nessuna chiave, nemmeno mascherata, e nemmeno il modello — sono
     della persona, non del servizio. */
  if (pathname === '/api/admin/ai-connections' && req.method === 'GET') {
    const profiles = state.aiProfiles && typeof state.aiProfiles === 'object' ? state.aiProfiles : {};
    const rows = [];
    const seen = {};
    const add = function (id, name, role) {
      const key = String(id || '');
      if (!key || seen[key]) return;
      seen[key] = true;
      const box = profiles[key] || null;
      rows.push({
        id: key,
        name: name,
        role: role,
        connected: !!(box && box.keySealed),
        provider: box && box.provider ? String(box.provider) : '',
        since: box && (box.connectedAt || box.updatedAt) ? Number(box.connectedAt || box.updatedAt) : 0
      });
    };
    add('admin', 'Amministratore del sito', 'admin');
    if (hasCoachCredential()) add('coach', 'Coach', 'coach');
    (Array.isArray(state.staff) ? state.staff : []).forEach(function (row) {
      if (!row || !row.id) return;
      add(String(row.id), String(row.name || row.user || 'Staff'), String(row.role || ''));
    });
    state.athletes.forEach(function (a) {
      if (a && a.id) add(String(a.id), String(a.name || 'Atleta'), 'atleta');
    });
    return sendJson(res, 200, { ok: true, rows: rows });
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
    }];
    /* L'accesso storico `coach` compare nell'elenco solo se esiste ancora: dopo
       averlo eliminato dal pannello Staff, un utente che non può entrare non ha
       senso nella tabella degli accessi. */
    if (hasCoachCredential()) rows.push({
      role: 'coach',
      name: 'Coach',
      user: COACH_USER,
      id: 'coach',
      passwordManagedByEnv: false,
      passwordSetBy: coachCredentialSetBy() || 'assente',
      lastLogin: lastLoginFromAudit('coach', 'coach'),
      sessions: countSessionsFor(function (s) { return s.role === 'coach'; })
    });
    state.athletes.forEach(function (a) {
      const credentials = (state.auth || {})[a.id] || {};
      rows.push({
        role: 'atleta',
        id: a.id,
        name: a.name,
        user: credentials.user || '',
        passwordSet: !!credentials.password,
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
    /* L'amministratore assegna la password dell'accesso coach: anche qui si
       scrive nella riga dello staff, e le sessioni di quel conto si chiudono. */
    const previousSessions = revokeAccountSessions('coach');
    const previousPasskeys = state.passkeys;
    const written = setCoachPassword(fresh, 'admin');
    revokeStaffSessions(written.row.id);
    revokePasskeysFor(['coach', 'staff:' + written.row.id]);
    state.updatedAt = Date.now();
    if (!(await persist())) {
      written.undo();
      state.passkeys = previousPasskeys;
      restoreSessionMap(previousSessions);
      return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    }
    audit(auditFrom(req, sess, 'coach-password-reset', 'coach'));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/admin-password' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const oldPass = String((body && body.oldPass) || '');
    const fresh = String((body && body.newPass) || '');
    if (!checkAdminPass(oldPass)) return sendJson(res, 403, { error: 'password attuale non valida' });
    if (fresh.length < 10) return sendJson(res, 400, { error: 'la password dell\'amministratore deve avere almeno 10 caratteri' });
    const made = makePass(fresh);
    const previousCredential = state.adminPass;
    const previousPasskeys = state.passkeys;
    const previousSessions = revokeAccountSessions('admin');
    state.adminPass = { salt: made.salt, hash: made.hash, setBy: 'user', createdAt: Date.now() };
    revokePasskeysFor(['admin']);
    state.updatedAt = Date.now();
    if (!(await persist())) { state.adminPass = previousCredential; state.passkeys = previousPasskeys; restoreSessionMap(previousSessions);
      return sendJson(res, 503, { error: 'salvataggio non riuscito' }); }
    audit(auditFrom(req, sess, 'admin-password', 'admin'));
    return sendJson(res, 200, { ok: true });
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
      /* Copie giornaliere fuori dal database: si elencano qui perché sono la
         rete di sicurezza quando lo storico non basta, e si ripristinano dalla
         stessa tabella. Se l'elenco non arriva il pannello mostra solo lo
         storico, invece di restare vuoto. */
      let offsiteCopies = [];
      let offsiteAvailable = false;
      try {
        const listed = await offsiteBook.list(offsiteBook.config(process.env), fetch);
        if (listed.ok) {
          offsiteAvailable = true;
          offsiteCopies = listed.objects
            .filter(function (o) { return /^fuel-\d{4}-\d{2}-\d{2}\.json\.gz$/.test(o.name); })
            .sort(function (a, b) { return a.name < b.name ? 1 : -1; });
        }
      } catch (e) { /* l'elenco non è indispensabile */ }
      return sendJson(res, 200, {
        available: true,
        backups: rows,
        labelsAvailable: historyLabel !== false,
        offsite: { available: offsiteAvailable, copies: offsiteCopies },
        settings: { intervalMinutes: settings().snapshotIntervalMinutes, retentionDays: settings().snapshotRetentionDays }
      });
    } catch (e) {
      return sendJson(res, 200, { available: false, reason: e.message, backups: [] });
    }
  }

  /* Controllo di una copia prima di ripristinarla: la copia si migra in
     memoria e si butta via, e il pannello dice cosa porterebbe. Non tocca
     l'archivio vivo: nessun dato viene sostituito da qui. */
  if (pathname === '/api/admin/snapshot-check' && req.method === 'POST') {
    if (!access.isAdmin(sess && sess.role)) return sendJson(res, 403, { error: 'il controllo della copia è dell’amministratore' });
    const body = (await bodyJson(req)) || {};
    let snapshot = body.snapshot;
    /* La copia si legge sul server: dal suo identificativo o dallo Storage.
       Passarla dal browser significherebbe mandare a una pagina dati che il
       controllo non usa. */
    if (!snapshot && body.offsite) {
      try { snapshot = await sbOffsiteOpen(String(body.offsite)); }
      catch (e) { return sendJson(res, 404, { error: e.message }); }
    }
    if (!snapshot && body.id) {
      try {
        const row = await sbHistoryGet(String(body.id));
        snapshot = row && row.snapshot;
      } catch (e) { return sendJson(res, 404, { error: e.message }); }
    }
    if (typeof snapshot === 'string') {
      try { snapshot = JSON.parse(snapshot); }
      catch (e) { return sendJson(res, 400, { error: 'il backup non è un JSON valido' }); }
    }
    const checked = restoreCheckBook.check(snapshot);
    if (checked.error) return sendJson(res, 400, { error: checked.error, code: checked.code || '' });
    audit(auditFrom(req, sess, 'snapshot-check', 'state'));
    return sendJson(res, 200, checked);
  }

  if (pathname === '/api/admin/backups/create' && req.method === 'POST') {
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    try {
      const snapshot = internalSnapshotCopy(state);
      await sbHistoryInsert(snapshot, 'manuale');
      lastSnapshotAt = Date.now();
      audit(auditFrom(req, sess, 'backup-create', 'state'));
      return sendJson(res, 200, { ok: true });
    } catch (e) {
      return sendJson(res, 502, { error: e.message });
    }
  }

  if (pathname === '/api/admin/backups/get' && req.method === 'GET') {
    if (!adminReauthenticated(req, sess)) {
      audit(auditFrom(req, sess, 'admin.backup-get', 'state', { ok: false, reason: 'reauth-required' }));
      return sendJson(res, 403, { error: 'riauthenticazione richiesta', code: 'reauth-required' });
    }
    const id = searchParams && searchParams.get('id');
    try {
      const row = await sbHistoryGet(id);
      const opened = fieldcrypto.openState(JSON.parse(JSON.stringify(row.snapshot || {})), process.env).state;
      const backup = Object.assign({}, row, { snapshot: minimizedAdminCopy(false, opened) });
      audit(auditFrom(req, sess, 'admin.backup-get', String(id || 'state'), { ok: true, credentialsIncluded: false }));
      return sendJson(res, 200, { backup: backup });
    } catch (e) {
      audit(auditFrom(req, sess, 'admin.backup-get', String(id || 'state'), { ok: false, reason: 'read-failed' }));
      return sendJson(res, 404, { error: e.message });
    }
  }

  /* ==================== prova di ripristino ==================== */
  if (pathname === '/api/admin/restore-drill') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (req.method === 'GET') {
      /* Le voci si rileggono dal codice: una prova salvata settimane fa porta le
         misure di allora, non le parole di allora. Senza questo, un'etichetta
         corretta continuava a mostrarsi vecchia finché non si rifaceva la prova. */
      const stored = (state.ops && state.ops.restoreDrill) || null;
      const drill = stored ? JSON.parse(JSON.stringify(stored)) : null;
      if (drill && Array.isArray(drill.checks)) {
        drill.checks.forEach(function (c) {
          const label = drillBook.labelOf(c && c.id);
          if (label) c.label = label;
        });
      }
      return sendJson(res, 200, {
        drill: drill,
        failedAt: (state.ops && state.ops.restoreDrillError) || null,
        maxAgeHours: drillBook.MAX_AGE_HOURS,
        available: !!USE_SUPABASE
      });
    }
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'metodo non consentito' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    if (!USE_SUPABASE) return sendJson(res, 409, { error: 'la prova richiede lo storico delle copie su Supabase' });
    let drill;
    try {
      const body = (await bodyJson(req)) || {};
      if (body.snapshot) {
        drill = drillBook.inspect({ snapshot: body.snapshot, live: state, env: process.env });
        drill.source = 'snapshot inviato';
      } else if (body.id) {
        const row = await sbHistoryGet(body.id);
        drill = drillBook.inspect({ snapshot: row && row.snapshot, live: state, env: process.env });
        drill.source = 'copia ' + body.id;
        drill.backupId = String(body.id);
      } else {
        drill = await runRestoreDrill('manuale');
      }
    } catch (e) {
      return sendJson(res, 502, { error: 'copia non leggibile: ' + ((e && e.message) || e) });
    }
    if (!drill) return sendJson(res, 409, { error: 'nessuna copia disponibile: creane una e riprova' });
    const previousOps = Object.assign({}, state.ops || {});
    state.ops = Object.assign({}, previousOps, { restoreDrill: drill, restoreDrillAt: drill.at, restoreDrillError: null });
    state.updatedAt = Date.now();
    if (!(await persist())) { state.ops = previousOps; return sendJson(res, 503, { error: 'esito non salvato' }); }
    audit(auditFrom(req, sess, 'restore-drill', drill.backupId || 'snapshot', { ok: drill.ok }));
    return sendJson(res, 200, { ok: drill.ok, drill: drill });
  }

  /* ==================== account staff ==================== */
  if (pathname === '/api/admin/staff' && req.method === 'GET') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    return sendJson(res, 200, {
      staff: staffBook.list(state).map(staffBook.publicRow),
      max: staffBook.MAX_STAFF,
      legacy: { coach: COACH_USER, admin: ADMIN_USER, coachActive: hasCoachCredential() }
    });
  }

  if (pathname === '/api/admin/staff' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const previous = JSON.parse(JSON.stringify(state.staff || []));
    const made = staffBook.create(state, body, {
      reserved: [COACH_USER.toLowerCase(), ADMIN_USER.toLowerCase()],
      by: sess.staffId || 'admin'
    });
    if (made.error) return sendJson(res, 400, { error: made.error });
    state.updatedAt = Date.now();
    if (!(await persist())) { state.staff = previous; return sendJson(res, 503, { error: 'account non salvato' }); }
    audit(auditFrom(req, sess, 'staff-create', made.staff.id, { role: made.staff.role }));
    return sendJson(res, 200, { ok: true, staff: made.staff, password: made.password || null, staffList: staffBook.list(state).map(staffBook.publicRow) });
  }

  if (pathname === '/api/admin/staff/update' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    if (sess.staffId && String(body.id || '') === sess.staffId && body.disabled === true) {
      return sendJson(res, 400, { error: 'non puoi disattivare il tuo stesso accesso' });
    }
    /* Due guardie sul ruolo: non si toglie l'ultimo amministratore e non ci si
       toglie il ruolo da soli, o si resta fuori dalla stanza da cui si decide. */
    const target = staffBook.byId(state, body.id);
    if (!target) return sendJson(res, 404, { error: 'account non trovato' });
    if (body.role !== undefined && String(body.role) !== target.role) {
      if (sess.staffId && target.id === sess.staffId) {
        return sendJson(res, 400, { error: 'non puoi cambiare il tuo stesso ruolo' });
      }
      if (target.role === 'admin' && staffBook.adminsCount(state, target.id) < 1) {
        return sendJson(res, 400, { error: 'è l’ultimo amministratore: nominane un altro prima di cambiargli ruolo' });
      }
    }
    const previous = JSON.parse(JSON.stringify(state.staff || []));
    const previousPasskeys = state.passkeys;
    const roleBefore = target.role;
    const disabledBefore = !!target.disabled;
    const changed = staffBook.update(state, body, { by: sess.staffId || 'admin' });
    if (changed.error) return sendJson(res, 400, { error: changed.error });
    /* SEC-01: cambio ruolo (demozione o promozione), disattivazione e reset
       password revocano le passkey della persona: rientra con la password e
       le registra di nuovo, con il ruolo corrente. */
    if (changed.staff.role !== roleBefore || (changed.staff.disabled && !disabledBefore) ||
        body.resetPassword === true || body.password) {
      revokePasskeysFor(passkeyTargetsForStaff(changed.staff.id));
    }
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.staff = previous;
      state.passkeys = previousPasskeys;
      return sendJson(res, 503, { error: 'modifica non salvata' });
    }
    /* Disattivare o cambiare password chiude subito le sessioni di quella
       persona: l'accesso revocato non resta aperto su un telefono. */
    if (body.disabled === true || body.resetPassword === true || body.password || body.role !== undefined) {
      revokeStaffSessions(changed.staff.id);
      if (String(changed.staff.user || '').toLowerCase() === COACH_USER.toLowerCase()) revokeAccountSessions('coach');
      if (storageReady) void persist();
    }
    audit(auditFrom(req, sess, 'staff-update', changed.staff.id, { disabled: changed.staff.disabled, role: changed.staff.role }));
    return sendJson(res, 200, { ok: true, staff: changed.staff, password: changed.password || null, staffList: staffBook.list(state).map(staffBook.publicRow) });
  }

  /* Eliminare un account staff: solo l'amministratore, mai il proprio, e non
     l'ultimo amministratore (nessuno potrebbe più entrare nel pannello).
     L'accesso principale «coach» e «admin» non sono account staff: restano. */
  if (pathname === '/api/admin/staff/remove' && req.method === 'POST') {
    if (sess.role !== 'admin') return sendJson(res, 403, { error: 'solo l’amministratore' });
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    const id = String((body && body.id) || '');
    if (sess.staffId && id === sess.staffId) return sendJson(res, 400, { error: 'non puoi eliminare il tuo accesso' });
    const checked = staffBook.canRemove(state, id);
    if (checked.error) return sendJson(res, 400, { error: checked.error });
    const previous = JSON.parse(JSON.stringify(state.staff || []));
    const previousRemoved = Array.isArray(state.removedStaffUsers) ? state.removedStaffUsers.slice() : [];
    const previousProfiles = state.aiProfiles && typeof state.aiProfiles === 'object' ? JSON.parse(JSON.stringify(state.aiProfiles)) : null;
    /* SEC-01: i bersagli passkey si calcolano prima di togliere l'account
       (dopo, la riga del coach storico non si riconoscerebbe più). */
    const passkeyTargets = passkeyTargetsForStaff(id);
    const removed = staffBook.remove(state, id);
    if (removed.error) return sendJson(res, 400, { error: removed.error });
    /* Il nome resta segnato: l'ambiente non ricrea un accesso che
       l'amministratore ha eliminato (era il caso del coach condiviso, che
       tornava al primo riavvio). */
    if (!Array.isArray(state.removedStaffUsers)) state.removedStaffUsers = [];
    const gone = String(removed.removed.user || '').toLowerCase();
    if (gone && state.removedStaffUsers.indexOf(gone) < 0) state.removedStaffUsers.push(gone);
    if (state.removedStaffUsers.length > 100) state.removedStaffUsers = state.removedStaffUsers.slice(-100);
    /* La chiave AI di quella persona non ha più un padrone: si toglie con
       l'account, così nell'archivio non resta un segreto senza uso. */
    if (state.aiProfiles && typeof state.aiProfiles === 'object') delete state.aiProfiles[id];
    const previousPasskeys = state.passkeys;
    revokePasskeysFor(passkeyTargets);
    revokeStaffSessions(id);
    if (gone === COACH_USER.toLowerCase()) revokeAccountSessions('coach');
    state.updatedAt = Date.now();
    if (!(await persist())) {
      state.staff = previous;
      state.removedStaffUsers = previousRemoved;
      if (previousProfiles) state.aiProfiles = previousProfiles;
      state.passkeys = previousPasskeys;
      return sendJson(res, 503, { error: 'eliminazione non salvata' });
    }
    audit(auditFrom(req, sess, 'staff-remove', id, { role: removed.removed.role }));
    return sendJson(res, 200, { ok: true, removed: removed.removed, staffList: staffBook.list(state).map(staffBook.publicRow) });
  }

  if (pathname === '/api/admin/restore' && req.method === 'POST') {
    /* Il tempo si misura: senza un numero, «il backup è pronto» resta
       un'ipotesi e non una promessa che si può fare a un cliente. */
    const restoreStartedAt = Date.now();
    if (!storageReady) return sendJson(res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = await bodyJson(req);
    if (!adminReauthenticated(req, sess)) {
      audit(auditFrom(req, sess, 'restore', 'state', { ok: false, reason: 'reauth-required' }));
      return sendJson(res, 403, { error: 'riauthenticazione richiesta per ripristinare', code: 'reauth-required' });
    }
    if (String((body && body.confirm) || '') !== 'RIPRISTINA') {
      return sendJson(res, 400, { error: 'conferma mancante: inviare confirm: "RIPRISTINA"' });
    }
    let snapshot = body && body.snapshot;
    /* Copia giornaliera nello Storage: si legge da lì, non dallo storico. È la
       strada che resta quando la tabella delle copie è il problema. */
    if (!snapshot && body && body.offsite) {
      try {
        snapshot = await sbOffsiteOpen(body.offsite);
      } catch (e) {
        return sendJson(res, 404, { error: e.message });
      }
    }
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
    if (snapshot.exportIntegrity && snapshot.exportIntegrity.digest) {
      const check = JSON.parse(JSON.stringify(snapshot));
      const digest = String(check.exportIntegrity.digest || '');
      delete check.exportIntegrity;
      const actual = crypto.createHash('sha256').update(JSON.stringify(check)).digest('hex');
      if (!security.equal(digest, actual)) {
        audit(auditFrom(req, sess, 'restore', String(body.id || 'snapshot-inviato'), { ok: false, reason: 'integrity-mismatch' }));
        return sendJson(res, 400, { error: 'copia alterata: impronta di integrità non valida', code: 'integrity-mismatch' });
      }
    }
    let restored;
    try {
      restored = migrateState(fieldcrypto.openState(JSON.parse(JSON.stringify(snapshot)), process.env).state);
    } catch (e) {
      return sendJson(res, 400, { error: 'copia non ripristinabile: ' + e.message });
    }
    /* Una copia senza credenziali rigenera la password di ogni atleta: chi le
       aveva non entra più, e prima la risposta diceva soltanto «ok». La copia che
       il pannello scarica è proprio quella, quindi il ripristino non la accetta in
       silenzio: o si esporta con `?credentials=1`, o si dice `resetCredentials:
       true` e la risposta conta gli accessi azzerati. */
    const keptCredentials = restored.auth && typeof restored.auth === 'object' ? Object.keys(restored.auth).length : 0;
    const currentCredentials = state.auth && typeof state.auth === 'object' ? Object.keys(state.auth).length : 0;
    const resetsCredentials = keptCredentials === 0 && currentCredentials > 0;
    if (resetsCredentials && (body && body.resetCredentials) !== true) {
      return sendJson(res, 409, {
        error: 'copia senza credenziali: ripristinandola gli atleti resterebbero fuori. ' +
          'Esportare con ?credentials=1, oppure inviare resetCredentials: true per ripristinare lo stesso',
        code: 'credentials-missing',
        athletes: restored.athletes.length
      });
    }
    /* Copia di sicurezza dello stato attuale prima di sostituirlo: se lo
       storico è configurato e la copia fallisce, il ripristino si ferma. */
    if (USE_SUPABASE) {
      try { await sbHistoryInsert(internalSnapshotCopy(state), 'pre-ripristino'); lastSnapshotAt = Date.now(); }
      catch (e) {
        audit(auditFrom(req, sess, 'restore', String(body.id || 'snapshot-inviato'), { ok: false, reason: 'pre-restore-snapshot-failed' }));
        return sendJson(res, 503, { error: 'copia pre-ripristino non riuscita: ripristino fermato' });
      }
    }
    const beforeRestore = state;
    const beforeRestoreSessions = [...sessions.entries()];
    restored.adminPass = state.adminPass;
    restored.settings = state.settings;
    restored.audit = Array.isArray(state.audit) ? state.audit : [];
    /* SEC-10: i bucket di sicurezza correnti non vengono né resuscitati da
       una copia vecchia né azzerati da una copia minimizzata. */
    ['mfa', 'passkeys', 'providers', 'aiProfiles', 'emailSettings', 'adminProfile', 'coachProfile', 'adminReset', 'ops', 'emailSendLog', 'assistantAccesses', 'assistantRequests', 'mcpClients', 'mcpAuthRequests', 'mcpAuthCodes', 'idempotency'].forEach(function (key) {
      if (state[key] !== undefined) restored[key] = JSON.parse(JSON.stringify(state[key]));
      else delete restored[key];
    });
    /* Le pietre tombali dell'archivio in uso valgono anche per la copia: chi ha
       chiesto la cancellazione non torna indietro perché esiste uno snapshot, e
       la riga sparisce di nuovo con la sua ricevuta. */
    restored.tombstones = Array.isArray(state.tombstones) ? state.tombstones : [];
    const tombstoned = privacyBook.applyTombstones(restored, { by: 'ripristino' });
    /* Una copia senza credenziali non inventa password: gli accessi si ricreano
       senza, e la risposta dice quanti ne ha azzerati. */
    restored.auth = rebuildAuth(restored.auth || {}, restored.athletes, { recover: true });
    restored.updatedAt = Date.now();
    state = restored;
    accessRebuilt = [];
    /* Lo stato ripristinato non deve resuscitare sessioni vecchie: restano
       quelle aperte adesso. Lo stesso vale per i link di invito e per le
       condivisioni in sola lettura dei progressi. */
    syncSessionsToState();
    state.invites = [];
    state.progressShares = [];
    sweepLegacyIntegrationSecrets(state);
    audit(auditFrom(req, sess, 'restore', String(body.id || 'snapshot-inviato'), { tombstoned: tombstoned.removed }));
    if (!(await persist())) {
      state = beforeRestore;
      restoreSessionMap(beforeRestoreSessions);
      return sendJson(res, 503, { error: 'salvataggio non riuscito: ripristino annullato' });
    }
    return sendJson(res, 200, {
      ok: true,
      athletes: state.athletes.length,
      foods: state.foods.length,
      schemes: state.schemes.length,
      /* Chi era stato cancellato non è tornato indietro: il numero lo dice. */
      tombstoned: tombstoned.removed,
      schemaVersion: state.schemaVersion,
      /* Una copia senza credenziali azzera gli accessi: il numero lo dice, così
         non lo si scopre dal telefono di un atleta. */
      credentialsReset: resetsCredentials ? Object.keys(state.auth || {}).length : 0,
      ms: Date.now() - restoreStartedAt
    });
  }

  if (pathname === '/api/admin/export' && req.method === 'GET') {
    const includeCredentials = String(searchParams && searchParams.get('credentials')) === '1';
    if (!adminReauthenticated(req, sess)) {
      audit(auditFrom(req, sess, 'admin.export', 'state', { ok: false, reason: 'reauth-required', credentialsIncluded: includeCredentials }));
      return sendJson(res, 403, { error: 'riauthenticazione richiesta per esportare l’archivio', code: 'reauth-required' });
    }
    const copy = minimizedAdminCopy(includeCredentials);
    audit(auditFrom(req, sess, 'admin.export', 'state', { ok: true, credentialsIncluded: includeCredentials }));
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
      const entry = (state.auth || {})[a.id];
      if (!entry) add('error', 'atleta-senza-accesso', 'Atleta senza credenziali: non può entrare', a.name || a.id);
      else if (accessRebuilt.indexOf(a.id) >= 0) {
        /* L'accesso c'era e l'archivio non lo aveva più: il riavvio lo ha
           ricreato senza password, e nessuno la conosce (F-013). */
        add('error', 'atleta-senza-accesso',
          'Accesso ricreato leggendo l’archivio: nessuna password, non può entrare',
          (entry.user || '') + ' · ' + (a.name || a.id));
      } else if (!entry.password) {
        /* Mai avuto una password — appena invitato, o mai invitato: non è un
           allarme, è la coda di lavoro dell'amministratore. */
        add('info', 'atleta-senza-password',
          'Nessuna password: non può entrare finché non gli dai un codice',
          (entry.user || '') + ' · ' + (a.name || a.id));
      }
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
      /* Anche lo staff riceve notifiche: sono legittime, non orfane. L'elenco dei
         destinatari validi sta in `repair.js`, così i due conti coincidono. */
      if (n.to && !repairBook.recipients(state).has(String(n.to))) {
        add('info', 'notifica-orfana', 'Notifica destinata a un atleta rimosso', n.id);
      }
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

  /* Riparazioni guidate: prima l'anteprima di cosa è rotto e quanto è grande,
     poi si applica solo quello scelto e solo con una conferma. La riparazione
     non tocca i dati buoni e, se il salvataggio non riesce, torna indietro. */
  if (pathname === '/api/admin/repairs' && req.method === 'GET') {
    return sendJson(res, 200, repairBook.plan(state));
  }

  if (pathname === '/api/admin/repairs' && req.method === 'POST') {
    const body = (await bodyJson(req)) || {};
    const before = JSON.parse(JSON.stringify({ athletes: state.athletes, notifications: state.notifications, invites: state.invites }));
    const fixed = repairBook.apply(state, {
      ids: Array.isArray(body.ids) ? body.ids : [],
      confirm: body.confirm === true
    });
    if (fixed.error) return sendJson(res, 400, { error: fixed.error });
    const beforeTime = state.updatedAt;
    state.updatedAt = Date.now();
    if (storageReady && !(await persist())) {
      state.athletes = before.athletes;
      state.notifications = before.notifications;
      state.invites = before.invites;
      state.updatedAt = beforeTime;
      return sendJson(res, 503, { error: 'riparazione non salvata: nessuna modifica applicata' });
    }
    audit(auditFrom(req, sess, 'admin.repairs', 'state', fixed.counts));
    return sendJson(res, 200, { ok: true, fixed: fixed.fixed, counts: fixed.counts, plan: repairBook.plan(state) });
  }

  if (pathname === '/api/admin/cleanup' && req.method === 'POST') {
    const removedSessions = pruneExpiredSessions();
    const before = (state.notifications || []).length;
    if (Array.isArray(state.notifications) && state.notifications.length > 500) {
      state.notifications = state.notifications.slice(-500);
    }
    /* Una notifica destinata a un atleta che non c'è più non serve a nessuno e
       resta a sporcare l'Integrità come avviso. Si tolgono solo quelle con un
       identificativo di atleta (a_…): le notifiche di gruppo e del coach non si
       toccano. */
    const liveIds = {};
    (state.athletes || []).forEach(function (a) { if (a && a.id) liveIds[a.id] = true; });
    state.notifications = (state.notifications || []).filter(function (n) {
      if (!n || typeof n !== 'object') return false;
      const to = String(n.to || '');
      if (!to || to === 'coach' || !/^a_/.test(to)) return true;
      return !!liveIds[to];
    });
    const removedNotifications = before - (state.notifications || []).length;
    /* Il conteggio degli errori del client è un campanello, non un registro: il
       registro tiene ogni segnalazione con la sua data e il suo indirizzo.
       Azzerarlo dopo una correzione evita che la Panoramica resti arancione per
       un guasto già risolto. */
    const removedClientErrors = Array.isArray(state.clientErrors) ? state.clientErrors.length : 0;
    state.clientErrors = [];
    state.updatedAt = Date.now();
    if (storageReady && !(await persist())) return sendJson(res, 503, { error: 'salvataggio non riuscito' });
    audit(auditFrom(req, sess, 'cleanup', 'sessions', {
      removedSessions: removedSessions,
      removedNotifications: removedNotifications,
      removedClientErrors: removedClientErrors
    }));
    return sendJson(res, 200, {
      ok: true,
      removedSessions: removedSessions,
      removedNotifications: removedNotifications,
      removedClientErrors: removedClientErrors
    });
  }

  return sendJson(res, 404, { error: 'non trovato' });
}

/* ---------------- file statici ---------------- */
const STATIC = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/coaching.js': ['coaching.js', 'application/javascript; charset=utf-8'],
  '/workout.js': ['workout.js', 'application/javascript; charset=utf-8'],
  '/challenges.js': ['challenges.js', 'application/javascript; charset=utf-8'],
  /* Condivisione in sola lettura dei progressi: logica pura, pagina pubblica e
     script che la disegna (nessun dato dell'archivio arriva senza token). */
  '/progress-share.js': ['progress-share.js', 'application/javascript; charset=utf-8'],
  '/progress-share-page.js': ['progress-share-page.js', 'application/javascript; charset=utf-8'],
  '/progress.html': ['progress.html', 'text/html; charset=utf-8'],
  '/product.js': ['product.js', 'application/javascript; charset=utf-8'],
  '/operational-day.js': ['operational-day.js', 'application/javascript; charset=utf-8'],
  '/fueling-plan.js': ['fueling-plan.js', 'application/javascript; charset=utf-8'],
  '/carb-codes.js': ['carb-codes.js', 'application/javascript; charset=utf-8'],
  '/gpx.js': ['gpx.js', 'application/javascript; charset=utf-8'],
  '/expenditure.js': ['expenditure.js', 'application/javascript; charset=utf-8'],
  /* Il riquadro del prodotto (porzioni, ricette assegnate): senza questa voce
     il browser riceve index.html al posto dello script. */
  '/extras-product.js': ['extras-product.js', 'application/javascript; charset=utf-8'],
  '/offline.js': ['offline.js', 'application/javascript; charset=utf-8'],
  '/device.js': ['device.js', 'application/javascript; charset=utf-8'],
  '/extras-security.js': ['extras-security.js', 'application/javascript; charset=utf-8'],
  '/extras-coaching.js': ['extras-coaching.js', 'application/javascript; charset=utf-8'],
  '/extras-nutrition.js': ['extras-nutrition.js', 'application/javascript; charset=utf-8'],
  '/extras-ai.js': ['extras-ai.js', 'application/javascript; charset=utf-8'],
  '/share.js': ['share.js', 'application/javascript; charset=utf-8'],
  '/extras-share.js': ['extras-share.js', 'application/javascript; charset=utf-8'],
  '/app.js': ['app.js', 'application/javascript; charset=utf-8'],
  '/data.js': ['data.js', 'application/javascript; charset=utf-8'],
  '/theme.js': ['theme.js', 'application/javascript; charset=utf-8'],
  '/app.css': ['app.css', 'text/css; charset=utf-8'],
  /* I caratteri del tema Pedale Bellariese, serviti da casa (nessuna CDN). */
  '/fonts/manrope-latin-wght-normal.woff2': ['fonts/manrope-latin-wght-normal.woff2', 'font/woff2'],
  '/fonts/barlow-condensed-latin-600-normal.woff2': ['fonts/barlow-condensed-latin-600-normal.woff2', 'font/woff2'],
  '/fonts/barlow-condensed-latin-700-normal.woff2': ['fonts/barlow-condensed-latin-700-normal.woff2', 'font/woff2'],
  '/fonts/barlow-condensed-latin-800-normal.woff2': ['fonts/barlow-condensed-latin-800-normal.woff2', 'font/woff2'],
  '/physio.js': ['physio.js', 'application/javascript; charset=utf-8'],
  '/recipes.js': ['recipes.js', 'application/javascript; charset=utf-8'],
  /* Modalità cucina: passi, timer e ingredienti porzionati, senza toccare la ricetta. */
  '/cooking.js': ['cooking.js', 'application/javascript; charset=utf-8'],
  /* Lista della spesa per reparto: settimana o ricette, senza toccare il piano. */
  '/shopping.js': ['shopping.js', 'application/javascript; charset=utf-8'],
  /* Porzioni a occhio (cucchiaio, tazza, palmo): le usa il diario dell'atleta. */
  '/portions.js': ['portions.js', 'application/javascript; charset=utf-8'],
  /* Installazione sul telefono: la schermata del Profilo che dice come si fa. */
  '/install.js': ['install.js', 'application/javascript; charset=utf-8'],
  /* Dopo un avviso perso: quando mostrare la riga del permesso Web Push. */
  '/push-prompt.js': ['push-prompt.js', 'application/javascript; charset=utf-8'],
  '/extras.js': ['extras.js', 'application/javascript; charset=utf-8'],
  /* Le schermate di governo (staff, prova di ripristino, dati dell'atleta):
     senza questa voce il server risponde con index.html e il browser rifiuta
     lo script, lasciando l'interfaccia vecchia senza errori visibili. */
  '/extras-governance.js': ['extras-governance.js', 'application/javascript; charset=utf-8'],
  /* Il pannello «Sistema» (stato, quote, riparazioni guidate). */
  '/extras-admin.js': ['extras-admin.js', 'application/javascript; charset=utf-8'],
  '/extras-health.js': ['extras-health.js', 'application/javascript; charset=utf-8'],
  '/extras-channels.js': ['extras-channels.js', 'application/javascript; charset=utf-8'],
  /* Accessi per assistenti: token con scope, richieste da confermare e revoca. */
  '/extras-assistants.js': ['extras-assistants.js', 'application/javascript; charset=utf-8'],
  /* Pagina OAuth dell'MCP: accesso atleta, poi consenso e ritorno al client. */
  '/oauth-login.js': ['oauth-login.js', 'application/javascript; charset=utf-8'],
  '/extras-recipes.js': ['extras-recipes.js', 'application/javascript; charset=utf-8'],
  '/extras-invites.js': ['extras-invites.js', 'application/javascript; charset=utf-8'],
  '/health.js': ['health.js', 'application/javascript; charset=utf-8'],
  /* Attrezzatura e manutenzione: stesse regole di uso e scadenze nel browser. */
  '/equipment.js': ['equipment.js', 'application/javascript; charset=utf-8'],
  /* Diario del ciclo: stesse regole di fase e previsione nel browser. */
  '/cycle.js': ['cycle.js', 'application/javascript; charset=utf-8'],
  /* Evidenze PubMed legate a schemi, alimenti, ricette, protocolli e note:
     la logica pura condivisa con il server. */
  '/evidence.js': ['evidence.js', 'application/javascript; charset=utf-8'],
  '/radar.js': ['radar.js', 'application/javascript; charset=utf-8'],
  '/blood.js': ['blood.js', 'application/javascript; charset=utf-8'],
  '/calendar.js': ['calendar.js', 'application/javascript; charset=utf-8'],
  /* Analisi dell’attività importata (giri, intervalli, zone, salite e
     decoupling): le usa la scheda Allenamenti di atleta e coach. */
  '/activity-analysis.js': ['activity-analysis.js', 'application/javascript; charset=utf-8'],
  /* Migliori sforzi per durata e distanza dalle tracce importate. */
  '/best-efforts.js': ['best-efforts.js', 'application/javascript; charset=utf-8'],
  /* Picchi impossibili di FC e GPS nella traccia: rilevamento e correzione con annulla. */
  '/activity-fixes.js': ['activity-fixes.js', 'application/javascript; charset=utf-8'],
  /* Meteo e vento dell’attività con traccia GPS: soglie, coordinate e risposta. */
  '/activity-weather.js': ['activity-weather.js', 'application/javascript; charset=utf-8'],
  /* Foto e video dell’attività: posizione dal file, mappa schematica e allegati protetti. */
  '/activity-media.js': ['activity-media.js', 'application/javascript; charset=utf-8'],
  /* Segmenti personali sui percorsi GPS: tempi, miglior tempo, storico e heatmap. */
  '/segments.js': ['segments.js', 'application/javascript; charset=utf-8'],
  '/comms.js': ['comms.js', 'application/javascript; charset=utf-8'],
  '/extras-clinic.js': ['extras-clinic.js', 'application/javascript; charset=utf-8'],
  '/extras-calendar.js': ['extras-calendar.js', 'application/javascript; charset=utf-8'],
  '/extras-comms.js': ['extras-comms.js', 'application/javascript; charset=utf-8'],
  '/extras-connections.js': ['extras-connections.js', 'application/javascript; charset=utf-8'],
  '/extras-radar.js': ['extras-radar.js', 'application/javascript; charset=utf-8'],
  '/timeline.js': ['timeline.js', 'application/javascript; charset=utf-8'],
  '/extras-timeline.js': ['extras-timeline.js', 'application/javascript; charset=utf-8'],
  /* Centro assistenza: FAQ, contatti e richieste per atleta e staff. */
  '/extras-support.js': ['extras-support.js', 'application/javascript; charset=utf-8'],
  '/manifest.json': ['manifest.json', 'application/json; charset=utf-8'],
  /* I termini della licenza si leggono anche dal sito: l'intestazione
     X-License rimanda qui. */
  '/LICENSE': ['LICENSE', 'text/plain; charset=utf-8'],
  /* L'informativa privacy si legge dal sito: la schermata di consenso la
     collega, così i termini sono consultabili senza aprire l'app. */
  '/PRIVACY.md': ['PRIVACY.md', 'text/markdown; charset=utf-8'],
  /* Applicazione privata: nessuna pagina va indicizzata. Senza questo file la
     richiesta ricadeva su index.html e riceveva HTML al posto del testo. */
  '/robots.txt': ['robots.txt', 'text/plain; charset=utf-8'],
  '/SECURITY.md': ['SECURITY.md', 'text/markdown; charset=utf-8'],
  /* Specifica OpenAPI 3.1 delle rotte pubbliche e MCP. */
  '/openapi.json': ['openapi.json', 'application/json; charset=utf-8'],
  '/sw.js': ['sw.js', 'application/javascript; charset=utf-8']
};

/* I file dell'interfaccia non cambiano dentro un rilascio: il loro indirizzo
   porta `?v=<versione>` e la cache del browser li tiene per un anno. Rileggerli
   dal disco a ogni richiesta apre, legge e alloca lo stesso contenuto ogni
   volta; qui si legge una volta sola e resta in memoria. La chiave è il nome
   del file, non il percorso chiesto: così un indirizzo sconosciuto (che ricade
   su index.html) non aggiunge voci e la mappa resta quella dei file serviti. I
   file oltre 2 MB non si tengono. */
const STATIC_CACHE = new Map();
function readStaticFile(file, done) {
  const cached = STATIC_CACHE.get(file);
  if (cached) return done(null, cached);
  fs.readFile(path.join(__dirname, file), (err, buf) => {
    if (err) return done(err);
    if (buf.length <= 2 * 1024 * 1024) STATIC_CACHE.set(file, buf);
    done(null, buf);
  });
}

function serveStatic(req, res, pathname) {
  if (pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
  /* Il recapito per le segnalazioni (RFC 9116) si genera qui, non si legge da un
     file: il contatto sta nell'archivio (lo sceglie l'amministratore in
     Sistema) o, in mancanza, in SECURITY_CONTACT, e una copia su disco andrebbe
     fuori sincrono senza che nessuno se ne accorga. L'origine viene dalla
     richiesta, così lo stesso codice serve il dominio, l'anteprima e una prova
     locale. Senza recapito il file non inventa un indirizzo: lo dice. */
  if (pathname === '/.well-known/security.txt') {
    const text = securityTxt.body({
      contact: securityTxt.contactFor(state, process.env),
      origin: securityTxt.originOf(publicBaseUrl() || String(req.headers['x-forwarded-host'] || req.headers.host || '')),
      now: Date.now()
    });
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(text)
    });
    return res.end(text);
  }
  const entry = STATIC[pathname] || STATIC['/'];
  readStaticFile(entry[0], (err, buf) => {
    if (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('File non disponibile');
    }
    /* Solo gli script portano `?v=<versione>`: sono immutabili per costruzione
       e una copia vecchia non viene mai riletta, perché il percorso cambia a
       ogni rilascio. `sw.js` è un file `.js` ma **non** porta `?v=`: il browser
       lo richiede a ogni navigazione per cercare un service worker nuovo, quindi
       resta `no-store` insieme a pagina e manifest. */
    const immutable = /\.js$/i.test(entry[0]) && pathname !== '/sw.js';
    res.writeHead(200, {
      'Content-Type': entry[1],
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
      'Content-Length': buf.length
    });
    res.end(buf);
  });
}

/* ---------------- header di sicurezza ---------------- */
/* Applicazione privata: niente indicizzazione, nessun uso dentro un iframe,
   nessuno script o stile da origini esterne. Gli stili inline di `index.html`
   sono ammessi con 'unsafe-inline'; gli script **no**. */
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
  'X-Robots-Tag': 'noindex, nofollow',
  /* Il Programma è proprietario: l'indicazione viaggia con ogni risposta e con
     i file dell'interfaccia, così non si perde per strada. */
  'X-Copyright': 'Copyright (c) 2026 Francesco Quadrelli. Tutti i diritti riservati.',
  'X-License': 'Proprietary - use granted, not assigned. See /LICENSE.',
  /* `script-src` senza `'unsafe-inline'`: nessuno script sta dentro l'HTML, e
     senza questa restrizione un `unsafe-inline` avrebbe reso la CSP quasi
     decorativa — qualunque testo iniettato poteva eseguire codice. `style-src`
     invece lo tiene: gli attributi `style` sono generati dall'app in centinaia
     di punti, e uno stile iniettato non esegue codice. */
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: https:; media-src 'self' https:; style-src 'self' 'unsafe-inline'; " +
    "script-src 'self'; connect-src 'self'; form-action 'self'; " +
    "base-uri 'none'; frame-ancestors 'none'"
};

function applySecurityHeaders(res) {
  Object.keys(SECURITY_HEADERS).forEach(function (name) {
    res.setHeader(name, SECURITY_HEADERS[name]);
  });
}

const opsStatus = require('./readiness').opsStatus;
const memoryInfo = require('./readiness').memoryInfo;
const OPS_WINDOWS = require('./readiness').OPS_WINDOWS;

const storageProbe = require('./readiness').createProbe(async function () {
  if (!USE_SUPABASE) return true;
  const r = await sbFetch(SB_URL + '/rest/v1/fuel_state?id=eq.1&select=id&limit=1', { headers: sbHeaders() });
  if (!r.ok) return false;
  const rows = await r.json();
  return Array.isArray(rows) && rows.length === 1 && !lastRemoteError;
});

/* ---------------- avvio ---------------- */
const server = http.createServer((req, res) => {
  applySecurityHeaders(res);
  let parsedUrl;
  try { parsedUrl = new URL(req.url, 'http://localhost'); }
  catch (e) { parsedUrl = new URL('/', 'http://localhost'); }
  const pathname = parsedUrl.pathname;
  const isApi = pathname.indexOf('/api/') === 0;

  /* Sonda di salute per il proxy (Render interroga /healthz): 200 con il
     processo vivo, anche mentre l'archivio carica. Deve stare prima dei file
     statici, che per ogni altro percorso ripiegano su index.html. */
  if (pathname === '/healthz') {
    noteProbe('healthz', pathname);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    });
    return res.end(JSON.stringify({ ok: true, version: APP_VERSION, ready: storageReady }));
  }

  if (pathname === '/readyz' || pathname === '/opsz') {
    noteProbe(pathname === '/readyz' ? 'readyz' : 'opsz', pathname);
    /* Il health check di Render chiama /readyz ogni pochi secondi: è la
       sveglia più affidabile che abbia il servizio. Senza questa riga il
       lavoro periodico girava solo con /api/ping, che nessuno chiama, e i
       promemoria si fermavano quando il timer del processo si fermava.
       wakeScheduledWork salta il giro se il timer l'ha fatto da meno di 65 s:
       il polling fitto non lo moltiplica. */
    if (storageReady && state) wakeScheduledWork();
    void (async function () {
      const ready = storageReady && !storageBlocker() && await storageProbe();
      const ops = state && state.ops || {};
      /* Il lavoro periodico gira nel processo ogni minuto; la sveglia esterna
         (GitHub, cron-job.org) è una seconda strada, e GitHub può ritardarla di
         ore. Vale l'esito più recente delle due: guardare solo la sveglia
         esterna segnalava un guasto mentre il lavoro stava girando. Invece il
         backup cifrato fuori sede resta obbligatorio: la copia di ripristino
         dentro l'archivio non protegge dalla perdita dell'archivio. */
      const status = opsStatus({
        ready: ready,
        workAt: Math.max(Number(ops.lastCronAt) || 0, lastWorkOkAt || 0),
        bootAt: BOOTED_AT,
        jobsEnabled: !JOBS_DISABLED,
        backupAt: ops.lastBackupAt,
        snapshotAt: lastSnapshotAt
      });
      const ok = pathname === '/readyz' ? status.ready : status.ok;
      res.writeHead(ok ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(pathname === '/readyz'
        ? { ok, ready: status.ready }
        : Object.assign({ ok }, status, {
          /* Quanto è vivo questo processo e quante volte le sonde l'hanno
             chiamato: è la misura della sveglia, non un'ipotesi. */
          uptimeMinutes: Math.round((Date.now() - BOOTED_AT) / 60000),
          probes: probesSnapshot(),
          memory: memoryInfo(process.memoryUsage())
        })));
    })();
    return;
  }

  /* OAuth 2.1 per il server MCP: metadati in /.well-known e pagine/rotte del
     consenso e del token in /oauth, prima del ripiego su index.html. La
     sessione atleta serve solo alla pagina di autorizzazione; token e
     registrazione si autenticano da soli. */
  if (pathname.indexOf('/oauth/') === 0 || pathname.indexOf('/.well-known/oauth-') === 0) {
    const oauthSess = sessionOf(req);
    assistantRoutes.oauthHandle(routeContext(req, res, oauthSess, pathname, parsedUrl.searchParams)).catch(function (e) {
      console.error('OAuth MCP: ' + ((e && e.message) || e));
      if (!res.headersSent) sendJson(res, 500, { error: 'errore interno' });
    });
    return;
  }

  /* rate limiting: solo le API, per non contare i file statici */
  if (isApi && rateLimited(req)) {
    res.setHeader('Retry-After', '60');
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'troppe richieste: riprova tra poco' }));
  }
  /* CSRF protection: il server MCP si autentica con l'header Authorization,
     non con il cookie, quindi un altro sito non può usarlo per conto della
     persona. */
  if (isApi && pathname !== '/api/mcp' && !checkCsrf(req)) {
    res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify({ error: 'richiesta non autorizzata (CSRF)' }));
  }

  if (isApi) {
    api(req, res, pathname, parsedUrl.searchParams).catch((e) => {
      console.error('API:', e && e.message);
      if (res.headersSent) return;
      if (e && (e.code === 'BODY_TOO_LARGE' || e.status === 413)) {
        sendJson(res, 413, { error: 'richiesta troppo grande: il limite è 4 MB' });
        if (req.socket) req.socket.destroy();
        return;
      }
      sendJson(res, 500, { error: 'errore interno' });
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
  const opened = fieldcrypto.openState(remote, process.env).state;
  const previousVersion = Number(opened.schemaVersion || 1);
  const migrated = migrateState(opened);
  const rebuilt = [];
  migrated.auth = rebuildAuth(migrated.auth || {}, migrated.athletes, { recover: true, missing: rebuilt });
  accessRebuilt = rebuilt;
  return { state: migrated, migrated: previousVersion < CURRENT_SCHEMA_VERSION };
}

async function initStorage() {
  if (!USE_SUPABASE) {
    const loaded = loadState();
    if (loaded) {
      state = loaded.state;
      const changed = ensureDefaults();
      if ((loaded.migrated || changed) && !(await persist())) throw new Error('migrazione archivio locale non salvata');
    } else {
      state = seedState({});
      ensureDefaults();
      if (!(await persist())) throw new Error('creazione archivio locale non riuscita');
    }
    console.log('Archivio: file locale ' + STATE_FILE);
    loadSessionsFromState();
    syncSessionsToState();
    return;
  }

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const remote = await loadRemote();
      if (remote) {
        state = remote.state;
        const changed = ensureDefaults();
        if ((remote.migrated || changed) && !(await persist())) throw new Error('migrazione archivio non salvata');
        console.log('Archivio: Supabase, ' + remote.state.athletes.length + ' atleti caricati.');
      } else {
        state = seedState({});
        ensureDefaults();
        const ok = await persist();
        if (!ok) throw new Error('primo salvataggio Supabase non riuscito');
        console.log('Archivio: Supabase, primi dati di esempio creati.');
      }
      await loadLastSnapshot();
      loadSessionsFromState();
      syncSessionsToState();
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
      const changed = ensureDefaults();
      if ((remote.migrated || changed) && !(await persist())) throw new Error('migrazione archivio non salvata');
    } else {
      state = seedState({});
      remoteOffline = false;
      ensureDefaults();
      if (!(await persist())) throw new Error('primo salvataggio Supabase non riuscito');
    }
    await loadLastSnapshot();
    loadSessionsFromState();
    syncSessionsToState();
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

/* ---------------- cataloghi (alimenti, ricette) ---------------- */
/* Un archivio creato da una versione precedente ha una libreria più vecchia:
   senza questo, le ricette del catalogo citano alimenti che non esistono più e
   restano con ingredienti "non in libreria". L'aggiunta è solo additiva e non
   tocca gli alimenti già presenti né quelli eliminati dall'amministratore. */
function ensureFoodCatalog() {
  if (!state || !Array.isArray(state.foods)) return false;
  const removed = new Set(Array.isArray(state.removedFoodIds) ? state.removedFoodIds : []);
  const known = new Set(state.foods.map(function (f) { return f && f.id; }));
  let changed = false;
  SEED_FOODS.forEach(function (food) {
    if (!food || !food.id) return;
    if (known.has(food.id) || removed.has(food.id)) return;
    state.foods.push(Object.assign({}, food));
    known.add(food.id);
    changed = true;
  });
  return changed;
}

/* Al primo avvio, e dopo ogni aggiornamento che ne aggiunge di nuove, il
   catalogo viene completato senza toccare le ricette già modificate. */
function ensureRecipeCatalog() {
  if (!state) return false;
  if (recipeBook.ensureSeed(state, state.foods)) return true;
  /* I macro del catalogo seguono la libreria alimentare: si ricalcolano solo
     per le ricette non modificate dall'utente. */
  let changed = false;
  (state.recipes || []).forEach(function (recipe) {
    if (!recipe || !recipe.source || recipe.source.type !== 'catalogo' || recipe.updated) return;
    const macros = recipeBook.computeMacros(recipe, state.foods);
    if (!recipe.macros || recipe.macros.kcal !== macros.kcal) {
      recipe.macros = macros;
      changed = true;
    }
  });
  return changed;
}

function ensureDefaults() {
  const reset = resetAllPasswordsOnce();
  const seeded = ensureCoachPass();
  const adminSeeded = ensureAdminPass();
  const recipes = ensureRecipeCatalog();
  const foods = ensureFoodCatalog();
  /* Le chiavi VAPID nascono al primo avvio e restano nell'archivio. */
  const push = ensurePushKeys();
  return reset || seeded || adminSeeded || recipes || foods || push;
}

function scheduleRemoteRecovery() {
  const t = setTimeout(async () => {
    await remoteRecovery();
    if (remoteOffline) scheduleRemoteRecovery();
  }, 30000);
  if (t.unref) t.unref();
}

/* Indirizzo pubblico del servizio: Render lo espone in RENDER_EXTERNAL_URL,
   che è la stessa origine da cui il browser chiama l'app. */
function publicBaseUrl() {
  const raw = String(process.env.PUBLIC_BASE_URL || process.env.RENDER_EXTERNAL_URL || '').trim();
  if (!raw) return '';
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' ? u.origin : '';
  } catch (e) { return ''; }
}

/* Il webhook di Telegram si registra da solo all'avvio quando l'indirizzo
   pubblico è noto: un servizio inattivo non risponde a getUpdates, mentre
   Telegram riconsegna al webhook appena il container riparte. Un webhook già
   attivo non viene sovrascritto, perché può essere un dominio personalizzato. */
async function autoRegisterTelegramWebhook() {
  if (!channels.config().telegram.token) return;
  const base = publicBaseUrl();
  if (!base) {
    console.log('Telegram: nessun indirizzo pubblico noto (PUBLIC_BASE_URL): webhook da registrare a mano in Canali');
    return;
  }
  const wanted = base + '/api/channels/telegram/webhook';
  try {
    const info = await channels.telegramWebhookInfo();
    if (info.url) {
      if (info.url !== wanted) console.log('Telegram: webhook già attivo su ' + info.url + ' (atteso ' + wanted + ')');
      return;
    }
    await channels.setTelegramWebhook(wanted, TELEGRAM_WEBHOOK_SECRET);
    console.log('Telegram: webhook registrato su ' + wanted);
  } catch (e) {
    console.error('Telegram: registrazione del webhook non riuscita (' + ((e && e.message) || e) + ')');
  }
}

/* I dati di esempio esistono da subito, così una richiesta non trova mai
   l'archivio vuoto: finché storageReady è falso le scritture sono bloccate. */
if (!state) state = seedState({});

/* Lavoro periodico: comunicazioni scadute, promemoria del calendario,
   scadenze delle visite e riepilogo del coach, più la sincronizzazione delle
   attività dei servizi collegati. Il servizio è un processo solo, quindi un
   timer basta; /api/cron/tick copre il caso in cui Render sospenda il servizio
   per inattività. */
const WORK_TICK_MS = 60 * 1000;
const workTimer = setInterval(function () {
  if (!state || !storageReady || JOBS_DISABLED) return;
  runScheduledWork({ withSync: true }).catch(function (e) {
    console.error('Lavoro periodico: ' + ((e && e.message) || e));
  });
}, WORK_TICK_MS);
if (workTimer.unref) workTimer.unref();

const listenHost = JOBS_DISABLED && process.env.FC_LOCAL_ONLY === '1' ? '127.0.0.1' : '0.0.0.0';
server.listen(PORT, listenHost, function () { serverReadyMsg(); if (JOBS_DISABLED) console.log('RESTORE_PORT=' + server.address().port); });
if (!JOBS_DISABLED) void autoRegisterTelegramWebhook();
initStorage()
  .then(function () {
    storageReady = true;
    /* Primo giro subito dopo il caricamento: un processo appena risvegliato dal
       piano gratuito non deve aspettare un minuto perché le sonde lo vedano. */
    if (!JOBS_DISABLED) {
      void runScheduledWork({ withSync: true }).catch(function (e) {
        console.error('Lavoro periodico (avvio): ' + ((e && e.message) || e));
      });
    }
  })
  .catch(function (e) {
    storageError = e.message;
    /* Un archivio più nuovo del codice non è un guasto: è un servizio da
       aggiornare (o un ritorno indietro da annullare). Il pannello di accesso
       lo dice con queste due cifre. */
    archiveTooNew = (e && e.code === 'archive-too-new')
      ? { archive: Number(e.archiveVersion) || 0, server: Number(e.serverVersion) || CURRENT_SCHEMA_VERSION }
      : null;
    console.error('Archivio non inizializzato: ' + e.message + '. Avvio in sola lettura per proteggere i dati.');
  });
