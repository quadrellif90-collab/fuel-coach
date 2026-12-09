'use strict';

/* Account dello staff: più persone con un accesso proprio, così il registro
   dice chi ha fatto cosa e togliere l'accesso a una persona non obbliga a
   cambiare la password a tutte. L'amministratore e il coach storico restano
   invariati: questi account si aggiungono. */

const crypto = require('crypto');
const access = require('./access.js');

const MAX_STAFF = 10;
/* Il nutrizionista è un ruolo a sé: decide nutrizione, predefiniti e salute, e
   non il piano di allenamento, che resta del coach. Il nutricoach fa entrambi. */
const ROLES = ['coach', 'nutrizionista', 'nutricoach', 'admin'];
const USER_RE = /^[a-z0-9][a-z0-9._-]{2,39}$/;

function normalizeUser(value) {
  return String(value || '').trim().toLowerCase().slice(0, 40);
}

/* Accetta l'archivio intero o direttamente l'elenco: il server ha in mano
   `state`, il pannello e i test possono passare la sola lista. */
function list(state) {
  if (Array.isArray(state)) return state;
  return Array.isArray(state && state.staff) ? state.staff : [];
}

function byId(state, id) {
  return list(state).find(function (row) { return row && row.id === String(id || ''); }) || null;
}

function find(state, user) {
  const wanted = normalizeUser(user);
  if (!wanted) return null;
  return list(state).find(function (row) { return row && normalizeUser(row.user) === wanted; }) || null;
}

function publicRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user: row.user,
    name: row.name,
    role: row.role,
    disabled: !!row.disabled,
    createdAt: row.createdAt || null,
    lastLoginAt: row.lastLoginAt || null,
    createdBy: row.createdBy || ''
  };
}

function validate(state, body, options) {
  const opts = options || {};
  const body2 = body && typeof body === 'object' ? body : {};
  const user = normalizeUser(body2.user);
  const name = String(body2.name || '').trim().slice(0, 80);
  /* Un ruolo che non esiste non diventa «coach» in silenzio: chi crea un
     account si accorgerebbe dell'errore solo quando quella persona entra con i
     permessi sbagliati. */
  const wantedRole = String(body2.role || 'coach').trim() || 'coach';
  if (ROLES.indexOf(wantedRole) < 0) return { error: 'ruolo non valido: coach, nutrizionista o admin' };
  const role = wantedRole;
  if (!USER_RE.test(user)) return { error: 'nome utente: 3–40 caratteri, lettere minuscole, numeri, punto, trattino' };
  if (!name) return { error: 'scrivi nome e cognome della persona' };
  if (opts.reserved && opts.reserved.indexOf(user) >= 0) return { error: 'questo nome utente è già usato dall’accesso principale' };
  if (find(state, user)) return { error: 'nome utente già in uso' };
  if (list(state).length >= MAX_STAFF) return { error: 'massimo ' + MAX_STAFF + ' account staff' };
  return { value: { user: user, name: name, role: role } };
}

function create(state, body, options) {
  const opts = options || {};
  if (!Array.isArray(state.staff)) state.staff = [];
  const checked = validate(state, body, opts);
  if (checked.error) return checked;
  const given = String((body && body.password) || '');
  const password = given ? given : access.generatePassword(16);
  if (password.length < 12) return { error: 'la password deve avere almeno 12 caratteri' };
  const row = {
    id: 'st_' + crypto.randomBytes(6).toString('hex'),
    user: checked.value.user,
    name: checked.value.name,
    role: checked.value.role,
    password: access.makePassword(password),
    disabled: false,
    createdAt: Date.now(),
    lastLoginAt: null,
    createdBy: String(opts.by || 'admin')
  };
  state.staff.push(row);
  return { staff: publicRow(row), password: given ? undefined : password };
}

function update(state, body, options) {
  const opts = options || {};
  const body2 = body && typeof body === 'object' ? body : {};
  const row = byId(state, body2.id);
  if (!row) return { error: 'account non trovato' };
  const name = body2.name === undefined ? row.name : String(body2.name || '').trim().slice(0, 80);
  if (!name) return { error: 'il nome non può restare vuoto' };
  const role = body2.role === undefined ? row.role : String(body2.role || '');
  if (ROLES.indexOf(role) < 0) return { error: 'ruolo non valido' };
  const disabled = body2.disabled === undefined ? !!row.disabled : !!body2.disabled;
  let password;
  if (body2.resetPassword === true) password = access.generatePassword(16);
  else if (typeof body2.password === 'string' && body2.password) {
    password = body2.password;
    if (password.length < 12) return { error: 'la password deve avere almeno 12 caratteri' };
  }
  row.name = name;
  row.role = role;
  row.disabled = disabled;
  if (password) row.password = access.makePassword(password);
  if (opts.by) row.updatedBy = String(opts.by);
  row.updatedAt = Date.now();
  return { staff: publicRow(row), password: body2.resetPassword === true ? password : undefined };
}

function verify(staff, password) {
  if (!staff || staff.disabled) return false;
  return access.verifyPassword(password, staff.password);
}

function markLogin(staff, at) {
  if (!staff) return;
  staff.lastLoginAt = Number(at) || Date.now();
}

/* Ruolo e cancellazione di un account. Due guardie che valgono più di ogni
   comodità: non si toglie l'ultimo amministratore (nessuno potrebbe più
   entrare nel pannello) e non ci si toglie il ruolo da soli (si resterebbe
   fuori dalla stanza da cui si decide). Il controllo su «chi sono io» resta al
   server, che conosce la sessione; qui si contano gli amministratori. */
function adminsCount(state, exceptId) {
  return list(state).filter(function (row) {
    return row && row.role === 'admin' && !row.disabled && row.id !== String(exceptId || '');
  }).length;
}

function canRemove(state, id) {
  const row = byId(state, id);
  if (!row) return { error: 'account non trovato' };
  if (row.role === 'admin' && adminsCount(state, row.id) < 1) {
    return { error: 'è l’ultimo amministratore: nominane un altro prima di eliminarlo' };
  }
  return { value: row };
}

function remove(state, id) {
  const checked = canRemove(state, id);
  if (checked.error) return checked;
  const row = checked.value;
  state.staff = list(state).filter(function (item) { return item && item.id !== row.id; });
  return { removed: publicRow(row) };
}

module.exports = {
  MAX_STAFF: MAX_STAFF,
  ROLES: ROLES,
  normalizeUser: normalizeUser,
  list: list,
  byId: byId,
  find: find,
  publicRow: publicRow,
  create: create,
  update: update,
  adminsCount: adminsCount,
  canRemove: canRemove,
  remove: remove,
  verify: verify,
  markLogin: markLogin
};
