'use strict';

/* Ruoli, permessi e password di Fuel Coach.
   Un unico posto in cui è scritto chi può fare cosa: il server decide con
   `can()`, il client riceve la stessa lista e nasconde ciò che non compete,
   ma la verifica che conta resta sempre sul server. */

const crypto = require('crypto');

const ROLES = ['admin', 'coach', 'atleta'];

/* Permessi in forma "risorsa:azione".
   `*` è riservato all'amministratore del sito. */
const PERMISSIONS = {
  admin: ['*'],
  coach: [
    'state:read',
    'state:write',
    'athletes:read',
    'athletes:write',
    'plans:write',
    'foods:read',
    'foods:write',
    'foods:search',
    'research:search',
    'groups:read',
    'groups:write',
    'notify:send',
    'recipes:read',
    'recipes:write',
    'analytics:read',
    'email:send',
    'backup:export',
    'activities:read',
    'activities:review',
    'password:coach'
  ],
  atleta: [
    'state:self',
    'checkin:write',
    'note:write',
    'food-log:write',
    'hydration:write',
    'weight-goal:write',
    'carb-periodization:write',
    'recipes:read',
    'integrations:self',
    'activities:upload',
    'achievements:read',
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

/* Chi entra nel gestionale vero e proprio (piani, atleti, messaggi). */
function isStaff(role) {
  return role === 'admin' || role === 'coach';
}

function isAdmin(role) {
  return role === 'admin';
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
const DEFAULT_SETTINGS = Object.freeze({
  maintenance: false,
  loginMaxFailures: 8,
  rateLimitMax: 180,
  snapshotIntervalMinutes: 60,
  snapshotRetentionDays: 14,
  allowAthleteSelfPassword: true,
  sessionTtlDays: 30
});

const SETTINGS_BOUNDS = {
  loginMaxFailures: [3, 30],
  rateLimitMax: [30, 2000],
  snapshotIntervalMinutes: [5, 1440],
  snapshotRetentionDays: [1, 90],
  sessionTtlDays: [1, 90]
};

function normalizeSettings(raw) {
  const out = Object.assign({}, DEFAULT_SETTINGS);
  if (!raw || typeof raw !== 'object') return out;
  if (typeof raw.maintenance === 'boolean') out.maintenance = raw.maintenance;
  if (typeof raw.allowAthleteSelfPassword === 'boolean') out.allowAthleteSelfPassword = raw.allowAthleteSelfPassword;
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
  if (patch.allowAthleteSelfPassword !== undefined) {
    if (typeof patch.allowAthleteSelfPassword !== 'boolean') errors.push('allowAthleteSelfPassword deve essere vero o falso');
    else next.allowAthleteSelfPassword = patch.allowAthleteSelfPassword;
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
const AUDIT_CAP = 500;

const SENSITIVE_KEY = /(pass|secret|token|code|key|cookie|authorization|credential)/i;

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
    id: crypto.randomBytes(4).toString('hex'),
    at: Date.now(),
    role: String(source.role || 'sistema'),
    user: String(source.user || ''),
    action: String(source.action || 'n/d'),
    target: String(source.target || ''),
    ip: String(source.ip || ''),
    ok: source.ok !== false,
    meta: cleanMeta(source.meta)
  };
  state.audit.push(item);
  if (state.audit.length > AUDIT_CAP) state.audit = state.audit.slice(-AUDIT_CAP);
  return item;
}

module.exports = {
  ROLES,
  PERMISSIONS,
  ADMIN_ONLY,
  permissionsFor,
  can,
  isStaff,
  isAdmin,
  hashPassword,
  makePassword,
  verifyPassword,
  generatePassword,
  DEFAULT_SETTINGS,
  SETTINGS_BOUNDS,
  normalizeSettings,
  applySettingsPatch,
  appendAudit,
  AUDIT_CAP
};
