'use strict';

/* Ruoli, permessi e password di Fuel Coach.
   Un unico posto in cui è scritto chi può fare cosa: il server decide con
   `can()`, il client riceve la stessa lista e nasconde ciò che non compete,
   ma la verifica che conta resta sempre sul server. */

const crypto = require('crypto');

const ROLES = ['admin', 'coach', 'nutrizionista', 'nutricoach', 'atleta'];

/* Permessi in forma "risorsa:azione".
   `*` è riservato all'amministratore del sito. */
const PERMISSIONS = {
  admin: ['*'],
  /* Coach: allenamento. Assegna le sedute, decide i carichi, la periodizzazione,
     l'obiettivo peso, e registra le valutazioni (test). Non scrive la dieta:
     schemi, alimenti, ricette, predefiniti, allergeni, base calorica e dati di
     salute sono del nutrizionista. */
  coach: [
    'state:read',
    'state:write',
    'athletes:read',
    'athletes:write',
    'training:write',
    'training:loads',
    'periodization:write',
    'weight-goal:write',
    'tests:write',
    'research:search',
    'groups:read',
    'groups:write',
    'notify:send',
    'analytics:read',
    'email:send',
    'backup:export',
    'activities:read',
    'activities:review',
    'messages:read',
    'messages:write',
    'athlete-targets',
    'channels:test',
    'channels:self',
    'password:coach',
    'health:read',
    'calendar:write',
    'comms:read',
    'comms:write',
    'connections:read',
    'foods:read',
    'foods:search',
    'recipes:read'
  ],
  atleta: [
    'state:self',
    'checkin:write',
    'note:write',
    'food-log:write',
    'hydration:write',
    'recipes:read',
    'recipes:write',
    'integrations:self',
    'activities:upload',
    'achievements:read',
    'messages:self',
    'channels:self',
    'channels:test',
    'diary:import',
    'password:self',
    'health:self',
    'calendar:self',
    'comms:self',
    'connections:self',
    /* Il piano di allenamento lo cambia l'atleta (il coach lo assegna): da quel
       carico, se il nutrizionista ha scelto «automatico», segue la dieta. */
    'training:self',
    'shopping:self'
  ],
  /* Nutrizionista: dieta, predefiniti per carico, allergeni, base calorica, dati
     di salute, test e report. Non assegna le sedute né decide i carichi: quelli
     sono del coach. Non amministra il sito. */
  nutrizionista: [
    'state:read',
    /* Scrivere gli schemi (e i predefiniti per carico) passa dal salvataggio
       dell'archivio: senza questa voce il nutrizionista poteva leggerli e non
       salvarli. */
    'state:write',
    'athletes:read',
    'athletes:write',
    'plans:write',
    'nutrition:presets',
    'foods:read',
    'foods:write',
    'foods:search',
    'research:search',
    'groups:read',
    /* Anche il nutrizionista scrive gruppi e comunicazioni: la separazione dei
       compiti riguarda nutrizione contro allenamento, non i messaggi. */
    'groups:write',
    'notify:send',
    'recipes:read',
    'recipes:write',
    'recipes:publish',
    'analytics:read',
    'email:send',
    'messages:read',
    'messages:write',
    'tests:write',
    'health:read',
    'health:write',
    'calendar:read',
    'comms:read',
    'comms:write',
    'shopping:read',
    /* Niente canali personali: sono del coach, dell'amministratore e dell'atleta (SEC-07). */
    /* La propria password: ognuno la cambia conoscendo quella attuale. */
    'password:self'
  ],
  /* Nutricoach: fa il lavoro del nutrizionista e quello del coach. Con la
     separazione dei compiti accesa non è limitato da nessuna delle due metà:
     è la persona che copre entrambi i ruoli senza doverne cambiare account. */
  nutricoach: [
    'state:read',
    'state:write',
    'athletes:read',
    'athletes:write',
    'training:write',
    'training:loads',
    'periodization:write',
    'weight-goal:write',
    'plans:write',
    'nutrition:presets',
    'foods:read',
    'foods:write',
    'foods:search',
    'research:search',
    'recipes:read',
    'recipes:write',
    'recipes:publish',
    'groups:read',
    'groups:write',
    'notify:send',
    'analytics:read',
    'email:send',
    'messages:read',
    'messages:write',
    'tests:write',
    'health:read',
    'health:write',
    'calendar:write',
    'comms:read',
    'comms:write',
    'shopping:read',
    /* Niente canali personali: sono del coach, dell'amministratore e dell'atleta (SEC-07). */
    'password:self'
  ]
};

/* Azioni che solo l'amministratore può compiere. */
const ADMIN_ONLY = [
  'admin:read',
  'admin:settings',
  'admin:sessions',
  'admin:backup',
  'admin:restore',
  'admin:maintenance',
  'admin:audit',
  'admin:export',
  'admin:password',
  'data:reset'
];

function permissionsFor(role) {
  const list = PERMISSIONS[role] || [];
  return list.slice();
}

function can(role, action) {
  const list = PERMISSIONS[role] || [];
  if (list.indexOf('*') >= 0) return true;
  return list.indexOf(action) >= 0;
}

/* I permessi **effettivi** di una persona: quelli del suo ruolo, meno le
   scritture che la separazione dei compiti toglie. Regola del prodotto: **tutti
   vedono tutto**, e ognuno modifica solo ciò che gli compete.
   - con la separazione accesa, il coach non scrive nutrizione né dati di salute;
   - il nutrizionista non scrive l'allenamento (sedute, carichi, periodizzazione);
   - il nutricoach copre entrambi i ruoli e non è limitato da nessuna delle due metà;
   - gruppi, comunicazioni, messaggi e test restano a tutti.
   Le letture non si tolgono mai: la separazione riguarda le modifiche. */
const NUTRITION_WRITES = ['plans:write', 'nutrition:presets', 'foods:write', 'recipes:write', 'health:write'];
const TRAINING_WRITES = ['training:write', 'training:loads', 'periodization:write', 'weight-goal:write'];

function effectivePermissions(role, separationOn) {
  const list = permissionsFor(role);
  if (!separationOn) return list;
  if (role === 'coach') {
    return list.filter(function (action) { return NUTRITION_WRITES.indexOf(action) < 0; });
  }
  if (role === 'nutrizionista') {
    return list.filter(function (action) { return TRAINING_WRITES.indexOf(action) < 0; });
  }
  return list;
}

/* Chi entra nel gestionale vero e proprio (piani, atleti, messaggi). */
function isStaff(role) {
  return role === 'admin' || role === 'coach' || role === 'nutrizionista' || role === 'nutricoach';
}

/* Chi decide la nutrizione: il nutrizionista, il nutricoach e l'amministratore. */
function isNutritionist(role) {
  return role === 'admin' || role === 'nutrizionista' || role === 'nutricoach';
}

/* Chi decide l'allenamento: il coach, il nutricoach e l'amministratore. */
function isCoachRole(role) {
  return role === 'admin' || role === 'coach' || role === 'nutricoach';
}

function isAdmin(role) {
  return role === 'admin';
}

/* Scritture staff per ambito, con la separazione dei compiti.
   Regola SEC-04: l'atleta non è mai scrittore della nutrizione globale
   (preset, menù, modalità, fabbisogno), nemmeno con la separazione spenta:
   spegnerla allarga solo lo staff (il pilota in cui una persona copre coach
   e nutrizionista), non promuove l'atleta. Simmetrico per l'allenamento. */
function canWriteNutrition(role, separationOn) {
  return isStaff(role) && (!separationOn || isNutritionist(role));
}

function canWriteTraining(role, separationOn) {
  return isStaff(role) && (!separationOn || isCoachRole(role));
}

/* D-01: il coach approva il piano gara e scrive la decisione settimanale;
   il nutrizionista propone e commenta (bozza, nota nutrizionale).
   Nutricoach e amministratore coprono il ruolo coach. */
function canApproveRace(role) {
  return isCoachRole(role);
}

function canWeeklyDecision(role) {
  return isCoachRole(role);
}

/* SEC-07: i canali personali sono di coach, amministratore (contatto
   separato da quello del coach) e atleta. Nutrizionista e nutricoach non
   ne hanno uno: permessi, UI e server dicono la stessa cosa. */
function canUsePersonalChannels(role) {
  return role === 'coach' || role === 'admin' || role === 'atleta';
}

/* ---------------- password ---------------- */
/* scrypt con salt casuale: la stessa password non produce mai lo stesso hash. */
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString('hex');
}

function makePassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { salt, hash: hashPassword(password, salt) };
}

function verifyPassword(password, stored) {
  if (!stored || !stored.salt || !stored.hash) return false;
  let a;
  let b;
  try {
    a = Buffer.from(hashPassword(password, stored.salt), 'hex');
    b = Buffer.from(stored.hash, 'hex');
  } catch (e) {
    return false;
  }
  if (a.length !== b.length || !a.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/* Senza caratteri ambigui (0/O, 1/l/I): la password va copiata a mano. */
const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function generatePassword(length) {
  const size = Math.max(8, Math.min(64, Number(length) || 14));
  const bytes = crypto.randomBytes(size);
  let out = '';
  for (let i = 0; i < size; i += 1) out += PASSWORD_ALPHABET[bytes[i] % PASSWORD_ALPHABET.length];
  return out;
}

/* ---------------- impostazioni operative ---------------- */
/* I tre colori di base della tavolozza Pedale Bellariese: fondo carta freddo,
   blu cyano dell'accento e nero della scritta. Tutte le altre tinte si ricavano
   da questi (vedi theme.js). */
const DEFAULT_THEME = Object.freeze({ cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' });
const THEME_KEYS = ['cream', 'red', 'charcoal'];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

function normalizeTheme(raw) {
  const out = {};
  THEME_KEYS.forEach(function (key) {
    const value = raw && typeof raw[key] === 'string' ? raw[key].trim() : '';
    out[key] = HEX_COLOR.test(value) ? value.toUpperCase() : DEFAULT_THEME[key];
  });
  if (out.cream === '#F2E8D5' && out.red === '#4C6427' && out.charcoal === '#13253A') return { ...DEFAULT_THEME };
  if (out.cream === '#F2E8D5' && out.red === '#A3261E' && out.charcoal === '#1A2331') return { ...DEFAULT_THEME };
  if (out.cream === '#E8F0F6' && out.red === '#00675F' && out.charcoal === '#13253A') return { ...DEFAULT_THEME };
  return out;
}

const DEFAULT_SETTINGS = Object.freeze({
  maintenance: false,
  mfaRequiredForStaff: false,
  /* Separazione dei compiti: accesa di default dal 4.44.34. Il coach non scrive
     la nutrizione e il nutrizionista non scrive il piano di allenamento; tutti
     leggono tutto. Si spegne dal pannello quando una sola persona copre
     entrambi i ruoli (il pilota). */
  separationOfDuties: true,
  loginMaxFailures: 8,
  rateLimitMax: 180,
  snapshotIntervalMinutes: 60,
  snapshotRetentionDays: 14,
  allowAthleteSelfPassword: true,
  sessionTtlDays: 30,
  reminders: { enabled: true, checkinHour: 20, weeklyWeight: true },
  theme: DEFAULT_THEME
});

const SETTINGS_BOUNDS = {
  loginMaxFailures: [3, 30],
  rateLimitMax: [30, 2000],
  snapshotIntervalMinutes: [5, 1440],
  snapshotRetentionDays: [1, 90],
  sessionTtlDays: [1, 90]
};

/* Promemoria di adesione: ora del check-in e peso settimanale. */
function normalizeReminders(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const hour = Number(source.checkinHour);
  return {
    enabled: source.enabled !== false,
    checkinHour: Number.isInteger(hour) && hour >= 6 && hour <= 23 ? hour : 20,
    weeklyWeight: source.weeklyWeight !== false
  };
}

function normalizeSettings(raw) {
  /* Il tema resta quello già salvato se la modifica non lo contiene: un
     salvataggio parziale non deve riportare la tavolozza ai colori di fabbrica. */
  const theme = raw && raw.theme && typeof raw.theme === 'object' ? raw.theme : DEFAULT_THEME;
  const out = Object.assign({}, DEFAULT_SETTINGS, { theme: normalizeTheme(theme) });
  out.reminders = normalizeReminders(raw && raw.reminders);
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.maintenance === 'boolean') out.maintenance = raw.maintenance;
  if (typeof raw.allowAthleteSelfPassword === 'boolean') out.allowAthleteSelfPassword = raw.allowAthleteSelfPassword;
  /* Obbligo di secondo fattore per lo staff: policy dell'installazione, non
     preferenza della persona. Chi non lo ha ancora attivato entra ma può solo
     attivarlo, così nessuno resta chiuso fuori. */
  if (typeof raw.mfaRequiredForStaff === 'boolean') out.mfaRequiredForStaff = raw.mfaRequiredForStaff;
  /* Separazione dei compiti fra coach e nutrizionista. */
  if (typeof raw.separationOfDuties === 'boolean') out.separationOfDuties = raw.separationOfDuties;
  Object.keys(SETTINGS_BOUNDS).forEach(function (key) {
    const value = Number(raw[key]);
    if (!Number.isFinite(value)) return;
    const bounds = SETTINGS_BOUNDS[key];
    out[key] = Math.min(bounds[1], Math.max(bounds[0], Math.round(value)));
  });
  return out;
}

/* Applica una modifica parziale e restituisce gli errori di validazione,
   senza mai eccedere i limiti di sicurezza. */
function applySettingsPatch(current, patch) {
  const next = normalizeSettings(current);
  const errors = [];
  if (!patch || typeof patch !== 'object') {
    return { settings: next, errors: ['modifica non valida'] };
  }
  if (patch.maintenance !== undefined) {
    if (typeof patch.maintenance !== 'boolean') errors.push('maintenance deve essere vero o falso');
    else next.maintenance = patch.maintenance;
  }
  if (patch.mfaRequiredForStaff !== undefined) {
    if (typeof patch.mfaRequiredForStaff !== 'boolean') errors.push('mfaRequiredForStaff deve essere vero o falso');
    else next.mfaRequiredForStaff = patch.mfaRequiredForStaff;
  }
  if (patch.separationOfDuties !== undefined) {
    if (typeof patch.separationOfDuties !== 'boolean') errors.push('separationOfDuties deve essere vero o falso');
    else next.separationOfDuties = patch.separationOfDuties;
  }
  if (patch.reminders !== undefined) {
    if (!patch.reminders || typeof patch.reminders !== 'object') {
      errors.push('reminders deve essere un oggetto con enabled, checkinHour e weeklyWeight');
    } else {
      if (patch.reminders.enabled !== undefined && typeof patch.reminders.enabled !== 'boolean') errors.push('reminders.enabled deve essere vero o falso');
      if (patch.reminders.weeklyWeight !== undefined && typeof patch.reminders.weeklyWeight !== 'boolean') errors.push('reminders.weeklyWeight deve essere vero o falso');
      if (patch.reminders.checkinHour !== undefined) {
        const hour = Number(patch.reminders.checkinHour);
        if (!Number.isInteger(hour) || hour < 6 || hour > 23) errors.push('reminders.checkinHour deve essere un’ora tra 6 e 23');
      }
      next.reminders = normalizeReminders(Object.assign({}, next.reminders, patch.reminders));
    }
  }
  if (patch.allowAthleteSelfPassword !== undefined) {
    if (typeof patch.allowAthleteSelfPassword !== 'boolean') errors.push('allowAthleteSelfPassword deve essere vero o falso');
    else next.allowAthleteSelfPassword = patch.allowAthleteSelfPassword;
  }
  if (patch.theme !== undefined) {
    if (!patch.theme || typeof patch.theme !== 'object') {
      errors.push('theme deve essere un oggetto con cream, red e charcoal');
    } else {
      const changed = {};
      THEME_KEYS.forEach(function (key) {
        if (patch.theme[key] === undefined) return;
        const value = String(patch.theme[key] || '').trim();
        if (!HEX_COLOR.test(value)) {
          errors.push('theme.' + key + ' deve essere un colore esadecimale #RRGGBB');
          return;
        }
        changed[key] = value.toUpperCase();
      });
      next.theme = normalizeTheme(Object.assign({}, next.theme, changed));
    }
  }
  Object.keys(SETTINGS_BOUNDS).forEach(function (key) {
    if (patch[key] === undefined) return;
    const value = Number(patch[key]);
    const bounds = SETTINGS_BOUNDS[key];
    if (!Number.isFinite(value)) {
      errors.push(key + ' deve essere un numero');
      return;
    }
    const rounded = Math.round(value);
    if (rounded < bounds[0] || rounded > bounds[1]) {
      errors.push(key + ' deve stare tra ' + bounds[0] + ' e ' + bounds[1]);
      return;
    }
    next[key] = rounded;
  });
  return { settings: next, errors };
}

/* ---------------- registro delle operazioni ---------------- */
const AUDIT_CAP = 5000;
const AUDIT_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

const SENSITIVE_KEY = /(pass|secret|token|code|key|cookie|authorization|credential|url|message|from|email|name|subject|text)/i;

/* Il registro descrive l'azione, non il contenuto: scarta le chiavi che
   potrebbero contenere credenziali o dati personali e non accetta oggetti
   annidati. */
function cleanMeta(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const out = {};
  let count = 0;
  Object.keys(meta).forEach(function (key) {
    if (count >= 8) return;
    if (SENSITIVE_KEY.test(key)) return;
    const value = meta[key];
    if (value === null || typeof value === 'number' || typeof value === 'boolean') {
      out[key.slice(0, 40)] = value;
      count += 1;
      return;
    }
    if (typeof value === 'string') {
      out[key.slice(0, 40)] = value.slice(0, 120);
      count += 1;
    }
  });
  return out;
}

/* Non registrare mai password, token o contenuti sanitari: solo l'azione. */
function appendAudit(state, entry) {
  if (!state) return null;
  if (!Array.isArray(state.audit)) state.audit = [];
  const source = entry && typeof entry === 'object' ? entry : {};
  const item = {
    id: crypto.randomBytes(8).toString('hex'),
    at: Date.now(),
    role: String(source.role || 'sistema').slice(0, 40),
    user: String(source.user || '').slice(0, 120),
    action: String(source.action || 'n/d').slice(0, 80),
    target: String(source.target || '').slice(0, 160),
    ip: String(source.ip || '').slice(0, 80),
    ok: source.ok !== false,
    meta: cleanMeta(source.meta)
  };
  state.audit.push(item);
  const cutoff = item.at - AUDIT_RETENTION_MS;
  state.audit = state.audit.filter(function (row) { return row && Number(row.at || 0) >= cutoff; });
  if (state.audit.length > AUDIT_CAP) {
    /* SEC-12: un flooding di eventi ordinari (es. login falliti) non deve
       espellere gli eventi critici prima della retention. Si conservano tutti
       i critici recenti e si riempie il resto con gli ordinari più nuovi. */
    const critical = /(export|backup|restore|invite|email|connections|staff-|admin\.|passkey|mfa|password|erasure|delete|audit|login)/i;
    const keep = new Set();
    state.audit.forEach(function (row) {
      if (critical.test(String(row.action || '')) && row.ok !== false) keep.add(row);
    });
    /* Anche i fallimenti critici restano, ma con un tetto separato per non
       trasformare il flooding stesso nella retention. */
    state.audit.filter(function (row) {
      return critical.test(String(row.action || '')) && row.ok === false;
    }).slice(-1000).forEach(function (row) { keep.add(row); });
    for (let i = state.audit.length - 1; i >= 0 && keep.size < AUDIT_CAP; i -= 1) keep.add(state.audit[i]);
    state.audit = state.audit.filter(function (row) { return keep.has(row); }).slice(-AUDIT_CAP);
  }
  return item;
}

/* Registro esportabile: le stesse righe del pannello, in un formato che si apre
   con un foglio di calcolo. Filtra per persona, azione e periodo; non aggiunge
   niente che il registro non conservi già (niente password, niente contenuti
   sanitari: il registro non li ha). */
function auditCsv(rows, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const who = String(opts.who || '').toLowerCase();
  const action = String(opts.action || '').toLowerCase();
  const from = Number(opts.from) || 0;
  const to = Number(opts.to) || 0;
  const limit = Number(opts.limit) > 0 ? Math.min(5000, Number(opts.limit)) : 5000;
  const source = Array.isArray(rows) ? rows : [];
  const cell = function (value) {
    const text = String(value == null ? '' : value).slice(0, 200);
    const guarded = /^[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + guarded.replace(/"/g, '""') + '"';
  };
  const list = source.filter(function (row) {
    if (!row) return false;
    if (from && Number(row.at) < from) return false;
    if (to && Number(row.at) > to) return false;
    if (who) {
      const person = String(row.user || '').toLowerCase();
      const role = String(row.role || '').toLowerCase();
      if (person.indexOf(who) < 0 && role.indexOf(who) < 0) return false;
    }
    if (action && String(row.action || '').toLowerCase().indexOf(action) < 0) return false;
    return true;
  }).slice(-limit);
  const lines = ['data,ruolo,persona,azione,bersaglio,esito,dettagli'];
  list.forEach(function (row) {
    const at = Number(row.at) || 0;
    const date = at > 0 ? new Date(at).toISOString().slice(0, 19).replace('T', ' ') : '';
    lines.push([
      cell(date), cell(row.role), cell(row.user), cell(row.action), cell(row.target),
      cell(row.ok === false ? 'no' : 'sì'), cell(row.meta ? JSON.stringify(row.meta) : '')
    ].join(','));
  });
  return { csv: lines.join('\n') + '\n', count: list.length, total: source.length };
}

/* Quote: quanto si sta usando di ogni tetto. Non è una pagella: numero in uso e
   tetto dichiarato, «attenzione» all'80% e «pieno» al tetto. I tetti arrivano
   dai parametri, così un'installazione più grande li alza senza toccare la
   regola e i test provano il confine (79/80/100%). */
const QUOTA_DEFAULTS = { athletes: 50, staff: 10, foods: 8000, notifications: 500, proposals: 40 };

function quotas(state, options) {
  const s = state && typeof state === 'object' ? state : {};
  const opts = options && typeof options === 'object' ? options : {};
  const max = Object.assign({}, QUOTA_DEFAULTS, opts.max && typeof opts.max === 'object' ? opts.max : {});
  const used = {
    athletes: Array.isArray(s.athletes) ? s.athletes.length : 0,
    staff: Array.isArray(s.staff) ? s.staff.length : 0,
    foods: Array.isArray(s.foods) ? s.foods.length : 0,
    notifications: Array.isArray(s.notifications) ? s.notifications.length : 0,
    proposals: (Array.isArray(s.aiProposals) ? s.aiProposals : []).filter(function (row) { return row && row.status === 'proposta'; }).length
  };
  const labels = { athletes: 'Atleti', staff: 'Account staff', foods: 'Alimenti in libreria', notifications: 'Notifiche conservate', proposals: 'Proposte AI in attesa' };
  const rows = Object.keys(labels).map(function (key) {
    const limit = Number(max[key]) > 0 ? Math.round(Number(max[key])) : QUOTA_DEFAULTS[key];
    const share = limit ? used[key] / limit : 0;
    return {
      key: key,
      label: labels[key],
      used: used[key],
      max: limit,
      percent: Math.round(share * 100),
      state: used[key] >= limit ? 'pieno' : (share >= 0.8 ? 'attenzione' : 'ok')
    };
  });
  return {
    rows: rows,
    alarmed: rows.filter(function (row) { return row.state !== 'ok'; }).length,
    full: rows.filter(function (row) { return row.state === 'pieno'; }).length
  };
}

/* Elenco atleti esportabile (coach e amministrazione): una riga per atleta con
   utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette
   giorni. Niente note né dati di salute, e nessuna modifica all'archivio. */
const ROSTER_CSV_HEADERS = ['utente', 'nome', 'gruppo', 'peso', 'ultimo_checkin', 'aderenza_7gg'];

function rosterDateMinus(date, days) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  if (!m) return '';
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

function athletesCsv(state, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(opts.today || '')) ? String(opts.today) : '';
  const from = today ? rosterDateMinus(today, -6) : '';
  const s = state && typeof state === 'object' ? state : {};
  const list = (Array.isArray(s.athletes) ? s.athletes : []).filter(function (a) { return a && a.id; });
  if (!list.length) return { count: 0, csv: '' };
  const groups = Array.isArray(s.groups) ? s.groups : [];
  const auth = s.auth && typeof s.auth === 'object' ? s.auth : {};
  function cell(value) {
    const text = String(value === undefined || value === null ? '' : value);
    const guarded = /^[=+\-@]/.test(text) ? "'" + text : text;
    return '"' + guarded.replace(/"/g, '""') + '"';
  }
  const lines = [ROSTER_CSV_HEADERS.join(',')];
  list.forEach(function (a) {
    const checkins = (Array.isArray(a.log) ? a.log : []).filter(function (row) {
      return row && /^\d{4}-\d{2}-\d{2}$/.test(String(row.date || '')) &&
        (!row.author || row.author === 'atleta');
    });
    let last = '';
    checkins.forEach(function (row) { if (row.date > last) last = row.date; });
    let score = 0;
    let count = 0;
    if (today) {
      checkins.forEach(function (row) {
        if (row.date < from || row.date > today) return;
        if (row.adherence === 'high') { score += 3; count += 1; }
        else if (row.adherence === 'medium') { score += 2; count += 1; }
        else if (row.adherence === 'low') { score += 1; count += 1; }
      });
    }
    const adherence = count ? Math.round(score / (count * 3) * 100) + '%' : '';
    const names = groups.filter(function (g) {
      return g && Array.isArray(g.ids) && g.ids.indexOf(a.id) >= 0;
    }).map(function (g) { return String(g.name || ''); }).filter(Boolean);
    const user = auth[a.id] && auth[a.id].user ? String(auth[a.id].user) : '';
    const weight = a.weight === undefined || a.weight === null ? '' : a.weight;
    lines.push([cell(user), cell(a.name || ''), cell(names.join('; ')), cell(weight), cell(last), cell(adherence)].join(','));
  });
  return { count: list.length, csv: lines.join('\n') + '\n' };
}

module.exports = {
  QUOTA_DEFAULTS,
  quotas,
  auditCsv,
  ROSTER_CSV_HEADERS,
  athletesCsv,
  ROLES,
  PERMISSIONS,
  ADMIN_ONLY,
  permissionsFor,
  can,
  isStaff,
  isAdmin,
  isNutritionist,
  isCoachRole,
  canWriteNutrition,
  canWriteTraining,
  canApproveRace,
  canWeeklyDecision,
  canUsePersonalChannels,
  effectivePermissions,
  NUTRITION_WRITES,
  TRAINING_WRITES,
  hashPassword,
  makePassword,
  verifyPassword,
  generatePassword,
  DEFAULT_SETTINGS,
  DEFAULT_THEME,
  THEME_KEYS,
  normalizeTheme,
  SETTINGS_BOUNDS,
  normalizeSettings,
  normalizeReminders,
  applySettingsPatch,
  appendAudit,
  AUDIT_CAP,
  AUDIT_RETENTION_MS
};
