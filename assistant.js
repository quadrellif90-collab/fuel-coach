'use strict';

/* Accessi per assistenti e partner: token personali con scope limitati,
   richieste di scrittura da confermare (che scadono dopo sette giorni) e
   revoca. Logica pura: qui si validano token, scope e richieste; il server
   scrive nell'archivio, applica le modifiche solo dopo la conferma della
   persona e registra chi le chiede. Il token completo si mostra una volta
   sola: in archivio resta la sua impronta SHA-256. */

const crypto = require('crypto');

const CONSENT_VERSION = '2026-12';
const CONSENT_TEXT = 'Collegando un assistente esterno, Fuel Coach gli permette di leggere solo i dati scelti e di chiedere modifiche al diario, alle ricette, al piano, al piano gara e al calendario. Ogni modifica entra solo dopo la tua conferma nell’app; il registro dice chi l’ha chiesta. Puoi revocare l’accesso quando vuoi.';

const SCOPES = [
  { key: 'plan:read', label: 'Leggere il piano', action: 'read' },
  { key: 'diary:read', label: 'Leggere il diario', action: 'read' },
  { key: 'checkin:read', label: 'Leggere i check-in', action: 'read' },
  { key: 'activities:read', label: 'Leggere le attività', action: 'read' },
  { key: 'tests:read', label: 'Leggere i test', action: 'read' },
  { key: 'shopping:read', label: 'Leggere la lista della spesa', action: 'read' },
  { key: 'calendar:read', label: 'Leggere il calendario degli allenamenti', action: 'read' },
  { key: 'recipes:read', label: 'Leggere le ricette', action: 'read' },
  { key: 'race:read', label: 'Leggere il piano gara approvato', action: 'read' },
  { key: 'recovery:read', label: 'Leggere sonno, HRV, frequenza a riposo, prontezza e ciclo', action: 'read' },
  { key: 'plan:write', label: 'Chiedere modifiche al piano', action: 'write' },
  { key: 'diary:write', label: 'Chiedere voci nel diario', action: 'write' },
  { key: 'recipes:write', label: 'Chiedere ricette', action: 'write' },
  { key: 'race:write', label: 'Chiedere modifiche al piano gara', action: 'write' },
  { key: 'calendar:write', label: 'Chiedere eventi nel calendario', action: 'write' }
];
const SCOPE_KEYS = SCOPES.map(function (row) { return row.key; });

const TOKEN_PREFIX = 'fc_as_';
const EXPIRY_DAYS = [30, 90, 365];
const DEFAULT_EXPIRY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRY_NOTICE_DAYS = 7;
const PAUSED_NOTICE_DAYS = 14;
const IDLE_NOTICE_DAYS = 30;
const REQUEST_EXPIRY_DAYS = 7;
const REQUEST_EXPIRY_MS = REQUEST_EXPIRY_DAYS * DAY_MS;
const MCP_PER_MINUTE = 30;
const MCP_PER_DAY = 500;
const DAILY_LIMITS = [100, 500, 2000];
const DEFAULT_DAILY_LIMIT = MCP_PER_DAY;
const DAILY_NOTICE_SHARE = 90;
const PENDING_PER_ACCESS = 20;
const PENDING_LIMITS = [10, 20, 50];
const DEFAULT_PENDING_LIMIT = PENDING_PER_ACCESS;
const MAX_ACCESSES = 20;
const MAX_LABEL = 60;
const MAX_CLIENT_NAME = 60;
const MAX_CLIENT_VERSION = 40;
const MAX_PENDING = 50;
const MAX_CLOSED = 50;
const REQUEST_KINDS = ['diary', 'recipe', 'plan', 'race', 'calendar', 'calendar-done'];
/* Lo scope che autorizza una richiesta: la ricetta e la seduta da segnare come
   fatta usano lo scope del loro ambito, le altre il proprio nome. */
const REQUEST_SCOPES = {
  recipe: 'recipes:write',
  'calendar-done': 'calendar:write'
};

function requestScope(kind) {
  const wanted = String(kind || '');
  return REQUEST_SCOPES[wanted] || (wanted + ':write');
}
const STATUS = {
  pending: 'in-attesa',
  confirmed: 'confermata',
  rejected: 'rifiutata',
  withdrawn: 'ritirata'
};

function list(value) { return Array.isArray(value) ? value : []; }
function nowOf(now) { return Number(now) > 0 ? Number(now) : Date.now(); }
function makeId(prefix) { return prefix + '_' + crypto.randomBytes(8).toString('hex'); }
function hashToken(token) { return crypto.createHash('sha256').update(String(token || '')).digest('hex'); }
function newToken() { return TOKEN_PREFIX + crypto.randomBytes(18).toString('hex'); }

function cleanLabel(value) {
  return String(value == null ? '' : value).trim().slice(0, MAX_LABEL);
}

/* Gli scope si conservano nell'ordine del catalogo: due richieste con gli
   stessi scope danno sempre la stessa lista. */
function cleanScopes(raw) {
  const wanted = list(raw).map(function (value) { return String(value || ''); });
  return SCOPE_KEYS.filter(function (key) { return wanted.indexOf(key) >= 0; });
}

function ensureLists(state) {
  if (!Array.isArray(state.assistantAccesses)) state.assistantAccesses = [];
  if (!Array.isArray(state.assistantRequests)) state.assistantRequests = [];
  return state;
}

function cleanExpiryDays(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_EXPIRY_DAYS;
  const days = Number(value);
  return EXPIRY_DAYS.indexOf(days) >= 0 ? days : 0;
}

function cleanDailyLimit(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_DAILY_LIMIT;
  const limit = Number(value);
  return DAILY_LIMITS.indexOf(limit) >= 0 ? limit : 0;
}

/* Il tetto delle richieste di scrittura in attesa si sceglie fra 10, 20 e 50:
   senza scelta vale 20, come per un accesso creato prima. */
function cleanPendingLimit(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_PENDING_LIMIT;
  const limit = Number(value);
  return PENDING_LIMITS.indexOf(limit) >= 0 ? limit : 0;
}

/* Il tetto giornaliero al 90%: raggiunto questo numero di chiamate del giorno
   nasce l'avviso per l'atleta (100 → 90, 500 → 450, 2000 → 1800). */
function dailyNoticeAt(limit) {
  const value = Number(limit) > 0 ? Number(limit) : DEFAULT_DAILY_LIMIT;
  return Math.ceil(value * DAILY_NOTICE_SHARE / 100);
}

/* Nome e versione del client MCP: si accorciano e si tolgono i caratteri di
   controllo; non si conserva niente delle chiamate. */
function cleanClientPart(value, max) {
  const raw = String(value == null ? '' : value).split('').map(function (ch) {
    const code = ch.charCodeAt(0);
    return code < 32 || code === 127 ? ' ' : ch;
  }).join('').trim();
  return raw.slice(0, max);
}

/* Il client che si presenta con initialize lascia nome e versione sull'accesso;
   restituisce se la riga è cambiata, così il server sa se deve salvare. */
function recordClient(access, info) {
  if (!access || typeof access !== 'object') return false;
  const source = info && typeof info === 'object' ? info : {};
  const name = cleanClientPart(source.name, MAX_CLIENT_NAME);
  const version = cleanClientPart(source.version, MAX_CLIENT_VERSION);
  if (!name && !version) return false;
  if (String(access.clientName || '') === name && String(access.clientVersion || '') === version) return false;
  access.clientName = name;
  access.clientVersion = version;
  return true;
}

/* Le ultime chiamate MCP dell'accesso: ora, strumento ed esito, senza gli
   argomenti né i dati letti. Oltre venti si tengono le più recenti. */
const CALL_LOG_MAX = 20;
/* Tre chiamate in errore nello stesso giorno fanno nascere un avviso: una
   chiamata respinta per il tetto non è un errore e non conta. */
const ERROR_NOTICE_CALLS = 3;

function cleanCallOutcome(value) {
  return value === 'cap' || value === 'error' ? value : 'ok';
}

function publicCall(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    at: Number(row.at) || 0,
    tool: String(row.tool || '').slice(0, 80),
    outcome: cleanCallOutcome(row.outcome)
  };
}

function publicCalls(row) {
  return list(row && row.calls).map(publicCall).filter(Boolean).slice(-CALL_LOG_MAX);
}

function recordCall(access, tool, outcome, now) {
  if (!access || typeof access !== 'object') return null;
  const entry = {
    at: nowOf(now),
    tool: String(tool || '').slice(0, 80),
    outcome: cleanCallOutcome(outcome)
  };
  if (!Array.isArray(access.calls)) access.calls = [];
  access.calls.push(entry);
  if (access.calls.length > CALL_LOG_MAX) access.calls = access.calls.slice(-CALL_LOG_MAX);
  return publicCall(entry);
}

/* Chiamate MCP in errore dell'accesso in un intervallo di tempo: una chiamata
   respinta per il tetto (`cap`) non è un errore e non conta. */
function errorCallsOn(access, from, to) {
  const start = Number(from) || 0;
  const end = Number(to) || 0;
  return list(access && access.calls).filter(function (call) {
    if (!call || call.outcome !== 'error') return false;
    const at = Number(call.at) || 0;
    return at >= start && at < end;
  });
}

function publicAccess(row) {
  if (!row) return null;
  return {
    id: String(row.id || ''),
    label: String(row.label || ''),
    scopes: cleanScopes(row.scopes),
    createdAt: Number(row.createdAt) || 0,
    lastUsedAt: Number(row.lastUsedAt) || 0,
    consentAt: Number(row.consentAt) || 0,
    consentVersion: String(row.consentVersion || ''),
    expiresInDays: Number(row.expiresInDays) || 0,
    expiresAt: Number(row.expiresAt) || 0,
    expiredAt: Number(row.expiredAt) || 0,
    revokedAt: Number(row.revokedAt) || 0,
    pausedAt: Number(row.pausedAt) || 0,
    dailyLimit: cleanDailyLimit(row.dailyLimit) || DEFAULT_DAILY_LIMIT,
    pendingLimit: cleanPendingLimit(row.pendingLimit) || DEFAULT_PENDING_LIMIT,
    clientName: cleanClientPart(row.clientName, MAX_CLIENT_NAME),
    clientVersion: cleanClientPart(row.clientVersion, MAX_CLIENT_VERSION),
    calls: publicCalls(row)
  };
}

function scopeAllows(access, scope) {
  return !!(access && cleanScopes(access.scopes).indexOf(String(scope || '')) >= 0);
}

function isActive(row, now) {
  return isOpen(row, now) && !isPaused(row);
}

function isPaused(row) {
  return !!(row && row.pausedAt);
}

/* Un accesso aperto non è revocato né scaduto: una pausa non lo chiude, quindi
   revoca, rotazione e riattivazione lo trovano ancora. */
function isOpen(row, now) {
  if (!row || !row.id || row.revokedAt || row.expiredAt) return false;
  const at = nowOf(now);
  return !(Number(row.expiresAt) > 0 && Number(row.expiresAt) <= at);
}

/* Accessi attivi che scadono entro sette giorni: servono per l'avviso
   prima della scadenza. Un accesso revocato, ruotato o già scaduto non c'è. */
function expiringAccesses(state, now) {
  const at = nowOf(now);
  expireAccesses(state, at);
  const limit = EXPIRY_NOTICE_DAYS * DAY_MS;
  return list(state && state.assistantAccesses).filter(function (row) {
    if (!row || !row.id || row.revokedAt || row.expiredAt) return false;
    const expiresAt = Number(row.expiresAt) || 0;
    if (!expiresAt || expiresAt <= at) return false;
    return expiresAt - at <= limit;
  }).map(function (row) {
    return Object.assign({ athleteId: String(row.athleteId || '') }, publicAccess(row));
  });
}

/* Accessi sospesi da almeno quattordici giorni: servono per l'avviso di
   sospensione lunga. Un accesso riattivato, revocato, ruotato o scaduto non
   c'è, perché non è più sospeso. */
function pausedAccesses(state, now) {
  const at = nowOf(now);
  expireAccesses(state, at);
  const limit = PAUSED_NOTICE_DAYS * DAY_MS;
  return list(state && state.assistantAccesses).filter(function (row) {
    if (!row || !row.id || row.revokedAt || row.expiredAt) return false;
    const pausedAt = Number(row.pausedAt) || 0;
    const expiresAt = Number(row.expiresAt) || 0;
    if (!pausedAt || (expiresAt && expiresAt <= at)) return false;
    return at - pausedAt >= limit;
  }).map(function (row) {
    return Object.assign({ athleteId: String(row.athleteId || '') }, publicAccess(row));
  });
}

/* Accessi attivi senza uso da almeno trenta giorni: servono per l'avviso di
   accesso dimenticato. L'attesa conta dall'ultimo uso, o dalla creazione per
   un accesso mai usato; un accesso sospeso, revocato, ruotato o scaduto non
   c'è, perché non è più attivo o non aspetta più. */
function idleAccesses(state, now) {
  const at = nowOf(now);
  expireAccesses(state, at);
  const limit = IDLE_NOTICE_DAYS * DAY_MS;
  return list(state && state.assistantAccesses).filter(function (row) {
    if (!row || !row.id || !isActive(row, at)) return false;
    const expiresAt = Number(row.expiresAt) || 0;
    if (expiresAt && expiresAt <= at) return false;
    const lastUsedAt = Number(row.lastUsedAt) || 0;
    const since = lastUsedAt || Number(row.createdAt) || 0;
    if (!since) return false;
    return at - since >= limit;
  }).map(function (row) {
    return Object.assign({ athleteId: String(row.athleteId || '') }, publicAccess(row));
  });
}

/* Un accesso scaduto non vale più; le sue richieste ancora in attesa si
   chiudono come alla revoca. Restituisce cosa è cambiato, così il server sa
   se deve salvare. */
function expireAccesses(state, now) {
  const at = nowOf(now);
  const expired = [];
  let closed = 0;
  list(state && state.assistantAccesses).forEach(function (row) {
    if (!row || !row.id || row.revokedAt || row.expiredAt) return;
    const expiresAt = Number(row.expiresAt) || 0;
    if (!expiresAt || expiresAt > at) return;
    row.expiredAt = expiresAt;
    expired.push(publicAccess(row));
    list(state.assistantRequests).forEach(function (request) {
      if (!request || request.accessId !== row.id || request.status !== STATUS.pending) return;
      request.status = STATUS.withdrawn;
      request.decidedAt = at;
      request.decidedBy = 'scadenza';
      closed += 1;
    });
  });
  const expiredRequests = expireRequests(state, at);
  return {
    expired: expired,
    closed: closed,
    withdrawn: expiredRequests.withdrawn,
    changed: expired.length > 0 || closed > 0 || expiredRequests.changed
  };
}

/* Una richiesta in attesa scade dopo sette giorni: passa a «ritirata» come alla
   revoca e smette di contare nel tetto. Confermate e rifiutate restano. */
function requestExpired(request, at) {
  if (!request || request.status !== STATUS.pending) return false;
  const created = Number(request.createdAt) || 0;
  return !!created && at - created >= REQUEST_EXPIRY_MS;
}

function expireRequests(state, now) {
  const at = nowOf(now);
  let withdrawn = 0;
  list(state && state.assistantRequests).forEach(function (request) {
    if (!requestExpired(request, at)) return;
    request.status = STATUS.withdrawn;
    request.decidedAt = at;
    request.decidedBy = 'scadenza';
    withdrawn += 1;
  });
  return { withdrawn: withdrawn, changed: withdrawn > 0 };
}

function accessFor(state, token) {
  if (!state || !token) return null;
  const digest = hashToken(token);
  return list(state.assistantAccesses).find(function (row) {
    return row && row.tokenHash === digest;
  }) || null;
}

function findAccess(state, token, now) {
  const at = nowOf(now);
  expireAccesses(state, at);
  const row = accessFor(state, token);
  return isActive(row, at) ? row : null;
}

/* L'ultimo uso si aggiorna al massimo una volta al minuto: una lettura non
   deve riscrivere l'archivio a ogni richiesta. */
function touchAccess(access, now) {
  if (!access) return false;
  const at = nowOf(now);
  if (at - Number(access.lastUsedAt || 0) < 60000) return false;
  access.lastUsedAt = at;
  return true;
}

function activeAccessesFor(state, athleteId, now) {
  const owner = String(athleteId || '');
  const at = nowOf(now);
  expireAccesses(state, at);
  return list(state && state.assistantAccesses)
    .filter(function (row) { return isOpen(row, at) && row.athleteId === owner; })
    .sort(function (a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); })
    .map(publicAccess);
}

function pruneAccesses(state, owner) {
  const closed = list(state.assistantAccesses)
    .filter(function (item) { return item && item.athleteId === owner && (item.revokedAt || item.expiredAt); });
  if (closed.length <= 20) return;
  const keep = new Set(closed.slice().sort(function (a, b) {
    return (Number(b.revokedAt || b.expiredAt) || 0) - (Number(a.revokedAt || a.expiredAt) || 0);
  }).slice(0, 20));
  state.assistantAccesses = state.assistantAccesses.filter(function (item) {
    return !item || item.athleteId !== owner || (!item.revokedAt && !item.expiredAt) || keep.has(item);
  });
}

function createAccess(state, athleteId, input, now) {
  const owner = String(athleteId || '');
  if (!owner) return { error: 'atleta non indicato' };
  const source = input && typeof input === 'object' ? input : {};
  const label = cleanLabel(source.label);
  if (!label) return { error: 'dai un nome all’accesso (per esempio «Claude» o «Partner»)' };
  const scopes = cleanScopes(source.scopes);
  if (!scopes.length) return { error: 'scegli almeno uno scope per questo accesso' };
  const expiresInDays = cleanExpiryDays(source.expiresInDays);
  if (!expiresInDays) return { error: 'la scadenza deve essere di 30, 90 o 365 giorni' };
  const dailyLimit = cleanDailyLimit(source.dailyLimit);
  if (!dailyLimit) return { error: 'il tetto giornaliero deve essere di 100, 500 o 2000 chiamate' };
  const pendingLimit = cleanPendingLimit(source.pendingLimit);
  if (!pendingLimit) return { error: 'il tetto delle richieste in attesa deve essere di 10, 20 o 50' };
  ensureLists(state);
  const at = nowOf(now);
  expireAccesses(state, at);
  const active = list(state.assistantAccesses).filter(function (row) { return isOpen(row, at) && row.athleteId === owner; });
  if (active.length >= MAX_ACCESSES) {
    return { error: 'limite di accessi attivi raggiunto: revocane uno prima di crearne un altro' };
  }
  const token = newToken();
  const row = {
    id: makeId('aa'),
    athleteId: owner,
    label: label,
    scopes: scopes,
    tokenHash: hashToken(token),
    createdAt: at,
    lastUsedAt: 0,
    consentAt: at,
    consentVersion: CONSENT_VERSION,
    expiresInDays: expiresInDays,
    expiresAt: at + expiresInDays * DAY_MS,
    expiredAt: 0,
    revokedAt: 0,
    pausedAt: 0,
    dailyLimit: dailyLimit,
    pendingLimit: pendingLimit,
    calls: []
  };
  if (source.oauthClientId) row.oauthClientId = String(source.oauthClientId);
  if (source.oauth === true) row.oauth = true;
  if (source.clientName) row.clientName = cleanClientPart(source.clientName, MAX_CLIENT_NAME);
  state.assistantAccesses.push(row);
  pruneAccesses(state, owner);
  return { ok: true, access: publicAccess(row), token: token };
}

/* Revoca: da quel momento il token non vale più e le richieste ancora in
   attesa di quell'accesso non si possono più applicare. */
function revokeAccess(state, athleteId, id, now) {
  const owner = String(athleteId || '');
  const wanted = String(id || '');
  ensureLists(state);
  const at = nowOf(now);
  expireAccesses(state, at);
  const row = list(state.assistantAccesses).find(function (item) {
    return isOpen(item, at) && item.athleteId === owner && item.id === wanted;
  });
  if (!row) return { error: 'accesso non trovato' };
  row.revokedAt = at;
  /* La revoca chiude anche il registro delle chiamate dell'accesso. */
  row.calls = [];
  let withdrawn = 0;
  list(state.assistantRequests).forEach(function (request) {
    if (!request || request.accessId !== row.id || request.status !== STATUS.pending) return;
    request.status = STATUS.withdrawn;
    request.decidedAt = at;
    request.decidedBy = 'revoca';
    withdrawn += 1;
  });
  return { ok: true, access: publicAccess(row), withdrawn: withdrawn };
}

/* Rotazione: nasce un token nuovo con gli stessi scope e la stessa durata,
   quello vecchio si revoca e le sue richieste in attesa si chiudono. */
function rotateAccess(state, athleteId, id, now) {
  const owner = String(athleteId || '');
  const wanted = String(id || '');
  ensureLists(state);
  const at = nowOf(now);
  expireAccesses(state, at);
  const old = list(state.assistantAccesses).find(function (item) {
    return isOpen(item, at) && item.athleteId === owner && item.id === wanted;
  });
  if (!old) return { error: 'accesso non trovato' };
  const expiresInDays = (function () {
    const stored = Number(old.expiresInDays);
    if (EXPIRY_DAYS.indexOf(stored) >= 0) return stored;
    const created = Number(old.createdAt) || 0;
    const expires = Number(old.expiresAt) || 0;
    if (created && expires > created) {
      const days = Math.round((expires - created) / DAY_MS);
      if (EXPIRY_DAYS.indexOf(days) >= 0) return days;
    }
    return DEFAULT_EXPIRY_DAYS;
  })();
  const token = newToken();
  const row = {
    id: makeId('aa'),
    athleteId: owner,
    label: String(old.label || ''),
    scopes: cleanScopes(old.scopes),
    tokenHash: hashToken(token),
    createdAt: at,
    lastUsedAt: 0,
    consentAt: Number(old.consentAt) || at,
    consentVersion: String(old.consentVersion || CONSENT_VERSION),
    expiresInDays: expiresInDays,
    expiresAt: at + expiresInDays * DAY_MS,
    expiredAt: 0,
    revokedAt: 0,
    pausedAt: 0,
    dailyLimit: cleanDailyLimit(old.dailyLimit) || DEFAULT_DAILY_LIMIT,
    pendingLimit: cleanPendingLimit(old.pendingLimit) || DEFAULT_PENDING_LIMIT,
    rotatedFrom: old.id,
    calls: []
  };
  old.revokedAt = at;
  old.calls = [];
  let withdrawn = 0;
  list(state.assistantRequests).forEach(function (request) {
    if (!request || request.accessId !== old.id || request.status !== STATUS.pending) return;
    request.status = STATUS.withdrawn;
    request.decidedAt = at;
    request.decidedBy = 'rotazione';
    withdrawn += 1;
  });
  state.assistantAccesses.push(row);
  pruneAccesses(state, owner);
  return {
    ok: true,
    token: token,
    access: publicAccess(row),
    revoked: publicAccess(old),
    withdrawn: withdrawn
  };
}

/* Sospendere un accesso non lo revoca: il token smette di valere finché non
   si riattiva, le richieste in attesa restano da confermare e scopes, scadenza,
   tetto e client restano quelli. */
function pauseAccess(state, athleteId, id, now) {
  const owner = String(athleteId || '');
  const wanted = String(id || '');
  ensureLists(state);
  const at = nowOf(now);
  expireAccesses(state, at);
  const row = list(state.assistantAccesses).find(function (item) {
    return isOpen(item, at) && item.athleteId === owner && item.id === wanted;
  });
  if (!row) return { error: 'accesso non trovato' };
  if (isPaused(row)) return { ok: true, access: publicAccess(row), changed: false };
  row.pausedAt = at;
  return { ok: true, access: publicAccess(row), changed: true };
}

function resumeAccess(state, athleteId, id, now) {
  const owner = String(athleteId || '');
  const wanted = String(id || '');
  ensureLists(state);
  const at = nowOf(now);
  expireAccesses(state, at);
  const row = list(state.assistantAccesses).find(function (item) {
    return isOpen(item, at) && item.athleteId === owner && item.id === wanted;
  });
  if (!row) return { error: 'accesso non trovato' };
  if (!isPaused(row)) return { ok: true, access: publicAccess(row), changed: false };
  row.pausedAt = 0;
  return { ok: true, access: publicAccess(row), changed: true };
}

function summaryOf(kind, payload) {
  const row = payload && typeof payload === 'object' ? payload : {};
  if (kind === 'diary') {
    return String(row.foodName || 'Voce') + ' · ' + Math.round(Number(row.kcal) || 0) + ' kcal · ' + String(row.meal || 'Pasto') + ' · ' + String(row.date || '');
  }
  if (kind === 'recipe') {
    return 'Ricetta «' + String(row.name || '') + '» · ' + list(row.ingredients).length + ' ingredienti';
  }
  if (kind === 'plan') {
    return 'Piano · giorno ' + (Number(row.index) + 1) + ' · ' + String(row.load || '');
  }
  if (kind === 'race') {
    const plan = row.plan && typeof row.plan === 'object' ? row.plan : row;
    return 'Piano gara «' + String(plan.title || '') + '» · ' + String(plan.date || '') +
      ' · ' + list(plan.rows).length + ' rifornimenti';
  }
  if (kind === 'calendar') {
    return 'Calendario · «' + String(row.title || 'Evento') + '» · ' + String(row.date || '') +
      (row.time ? ' ' + String(row.time) : '') +
      (Number(row.minutes) ? ' · ' + Math.round(Number(row.minutes)) + ' min' : '');
  }
  if (kind === 'calendar-done') {
    return 'Calendario · seduta fatta · «' + String(row.title || 'Evento') + '» · ' + String(row.date || '');
  }
  return '';
}

function publicRequest(row) {
  if (!row) return null;
  return {
    id: String(row.id || ''),
    accessId: String(row.accessId || ''),
    requester: String(row.requester || ''),
    kind: String(row.kind || ''),
    status: String(row.status || STATUS.pending),
    payload: row.payload || {},
    summary: summaryOf(row.kind, row.payload),
    createdAt: Number(row.createdAt) || 0,
    decidedAt: Number(row.decidedAt) || 0
  };
}

function pendingCountForAccess(state, accessId) {
  const wanted = String(accessId || '');
  return list(state && state.assistantRequests).filter(function (row) {
    return row && row.accessId === wanted && row.status === STATUS.pending;
  }).length;
}

/* Esiti delle richieste di scrittura di un accesso, letti dall'archivio: solo
   conteggi per stato, senza il contenuto delle richieste. */
function requestOutcomesForAccess(state, accessId) {
  const wanted = String(accessId || '');
  const counts = { confirmed: 0, rejected: 0, withdrawn: 0, pending: 0 };
  list(state && state.assistantRequests).forEach(function (row) {
    if (!row || row.accessId !== wanted) return;
    if (row.status === STATUS.confirmed) counts.confirmed += 1;
    else if (row.status === STATUS.rejected) counts.rejected += 1;
    else if (row.status === STATUS.withdrawn) counts.withdrawn += 1;
    else if (row.status === STATUS.pending) counts.pending += 1;
  });
  return counts;
}

function pendingRequestsFor(state, athleteId, now) {
  const owner = String(athleteId || '');
  expireAccesses(state, nowOf(now));
  return list(state && state.assistantRequests)
    .filter(function (row) { return row && row.athleteId === owner && row.status === STATUS.pending; })
    .sort(function (a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); })
    .map(publicRequest);
}

function requestsForAccess(state, accessId, limit, now) {
  const id = String(accessId || '');
  const max = Number(limit) > 0 ? Math.min(50, Number(limit)) : 50;
  expireAccesses(state, nowOf(now));
  return list(state && state.assistantRequests)
    .filter(function (row) { return row && row.accessId === id; })
    .sort(function (a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); })
    .slice(0, max)
    .map(publicRequest);
}

function findRequest(state, athleteId, id) {
  const owner = String(athleteId || '');
  const wanted = String(id || '');
  return list(state && state.assistantRequests).find(function (row) {
    return row && row.athleteId === owner && row.id === wanted;
  }) || null;
}

function createRequest(state, access, kind, payload, now) {
  const at = nowOf(now);
  if (!isOpen(access, at)) return { error: 'accesso non valido, revocato o scaduto' };
  if (isPaused(access)) return { error: 'accesso sospeso' };
  const wanted = String(kind || '');
  if (REQUEST_KINDS.indexOf(wanted) < 0) return { error: 'tipo di richiesta sconosciuto' };
  const scope = requestScope(wanted);
  if (!scopeAllows(access, scope)) {
    return { error: 'scope ' + scope + ' richiesto per questo accesso' };
  }
  const pendingAccess = list(state && state.assistantRequests).filter(function (row) {
    return row && row.accessId === access.id && row.status === STATUS.pending && !requestExpired(row, at);
  });
  const pendingLimit = cleanPendingLimit(access.pendingLimit) || DEFAULT_PENDING_LIMIT;
  if (pendingAccess.length >= pendingLimit) {
    return {
      error: 'tetto di richieste in attesa raggiunto per questo accesso: confermane o rifiutane qualcuna nell’app',
      status: 429,
      retryAfter: 60,
      code: 'assistant-pending-limit'
    };
  }
  const pending = list(state && state.assistantRequests).filter(function (row) {
    return row && row.athleteId === access.athleteId && row.status === STATUS.pending && !requestExpired(row, at);
  });
  if (pending.length >= MAX_PENDING) {
    return {
      error: 'troppe richieste in attesa: confermane o rifiutane qualcuna nell’app',
      status: 429,
      retryAfter: 60,
      code: 'assistant-pending-limit'
    };
  }
  ensureLists(state);
  expireAccesses(state, at);
  const row = {
    id: makeId('ar'),
    accessId: access.id,
    athleteId: access.athleteId,
    requester: String(access.label || ''),
    kind: wanted,
    payload: payload && typeof payload === 'object' ? JSON.parse(JSON.stringify(payload)) : {},
    status: STATUS.pending,
    createdAt: at,
    decidedAt: 0
  };
  state.assistantRequests.push(row);
  /* Le richieste già decise si tengono per ultime cinquanta per atleta: quelle
     in attesa restano tutte. */
  const decided = list(state.assistantRequests)
    .filter(function (item) {
      return item && item.athleteId === access.athleteId && item.status !== STATUS.pending;
    })
    .sort(function (a, b) { return (Number(b.decidedAt) || 0) - (Number(a.decidedAt) || 0); });
  if (decided.length > MAX_CLOSED) {
    const keep = new Set(decided.slice(0, MAX_CLOSED));
    state.assistantRequests = state.assistantRequests.filter(function (item) {
      return !item || item.athleteId !== access.athleteId || item.status === STATUS.pending || keep.has(item);
    });
  }
  return { ok: true, request: publicRequest(row) };
}

module.exports = {
  CONSENT_VERSION,
  CONSENT_TEXT,
  SCOPES,
  SCOPE_KEYS,
  TOKEN_PREFIX,
  EXPIRY_DAYS,
  DEFAULT_EXPIRY_DAYS,
  EXPIRY_NOTICE_DAYS,
  PAUSED_NOTICE_DAYS,
  IDLE_NOTICE_DAYS,
  REQUEST_EXPIRY_DAYS,
  MCP_PER_MINUTE,
  MCP_PER_DAY,
  DAILY_LIMITS,
  DEFAULT_DAILY_LIMIT,
  DAILY_NOTICE_SHARE,
  PENDING_PER_ACCESS,
  PENDING_LIMITS,
  DEFAULT_PENDING_LIMIT,
  CALL_LOG_MAX,
  ERROR_NOTICE_CALLS,
  MAX_ACCESSES,
  MAX_LABEL,
  MAX_PENDING,
  MAX_CLOSED,
  REQUEST_KINDS,
  REQUEST_SCOPES,
  requestScope,
  STATUS,
  cleanLabel,
  cleanScopes,
  cleanExpiryDays,
  cleanDailyLimit,
  cleanPendingLimit,
  dailyNoticeAt,
  cleanClientPart,
  recordClient,
  ensureLists,
  publicAccess,
  publicCall,
  publicCalls,
  errorCallsOn,
  recordCall,
  scopeAllows,
  isActive,
  isOpen,
  isPaused,
  expireAccesses,
  expireRequests,
  expiringAccesses,
  pausedAccesses,
  idleAccesses,
  accessByToken: accessFor,
  findAccess,
  touchAccess,
  activeAccessesFor,
  createAccess,
  revokeAccess,
  rotateAccess,
  pauseAccess,
  resumeAccess,
  publicRequest,
  pendingCountForAccess,
  requestOutcomesForAccess,
  pendingRequestsFor,
  requestsForAccess,
  findRequest,
  createRequest,
  hashToken,
  newToken,
  summaryOf
};
