'use strict';

/* Recupero della password dell'amministratore per posta, senza mai spedire
   la password. La mail contiene solo un link monouso: chi lo apre sceglie la
   password nuova dalla pagina di accesso. Il token non entra nell'archivio in
   chiaro: resta solo la sua impronta SHA-256, come per gli inviti e le sessioni.
   Il link vale trenta minuti e si consuma una sola volta. */

const crypto = require('crypto');

const TTL_MS = 30 * 60 * 1000;
const MAX_ATTEMPTS = 5;

/**
 * Crea un nuovo link di reset e lo registra nello stato.
 * @param {object} state Stato dell'app: si aggiorna `state.adminReset`.
 * @param {number} [now] Istante di riferimento, in millisecondi.
 * @returns {{token: string, expiresAt: number}} Token da mettere nel link (una volta sola).
 */
function create(state, now) {
  const at = Number(now) || Date.now();
  const token = crypto.randomBytes(32).toString('base64url');
  state.adminReset = {
    tokenHash: hash(token),
    createdAt: at,
    expiresAt: at + TTL_MS,
    attempts: 0,
    usedAt: 0
  };
  return { token: token, expiresAt: state.adminReset.expiresAt };
}

/**
 * Dice se il link è ancora utilizzabile.
 * @param {object} record Voce `state.adminReset`.
 * @param {number} [now] Istante di riferimento.
 * @returns {boolean} true se il link non è scaduto, non è stato usato e ha tentativi.
 */
function usable(record, now) {
  if (!record || !record.tokenHash) return false;
  if (record.usedAt) return false;
  if (Number(record.attempts) >= MAX_ATTEMPTS) return false;
  return Number(record.expiresAt) > (Number(now) || Date.now());
}

/**
 * Controlla un token presentato contro la voce registrata.
 * @param {object} record Voce `state.adminReset`.
 * @param {string} token Token ricevuto dal link.
 * @param {number} [now] Istante di riferimento.
 * @returns {boolean} true solo se il token corrisponde e il link è utilizzabile.
 */
function matches(record, token, now) {
  if (!usable(record, now) || !token) return false;
  const a = Buffer.from(record.tokenHash, 'hex');
  const b = Buffer.from(hash(token), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Impronta del token: il token in chiaro non si conserva.
 * @param {string} token Token da impronta.
 * @returns {string} Impronta SHA-256 in esadecimale.
 */
function hash(token) {
  return crypto.createHash('sha256').update('fuel-admin-reset:' + String(token || '')).digest('hex');
}

/**
 * Link che il messaggio di posta porta alla pagina di reset.
 * @param {string} base Indirizzo pubblico del servizio, senza barra finale.
 * @param {string} token Token monouso.
 * @returns {string} URL completo della pagina di reset.
 */
function linkFor(base, token) {
  return String(base || '').replace(/\/+$/, '') + '/#reset-admin=' + encodeURIComponent(token);
}

module.exports = { TTL_MS, MAX_ATTEMPTS, create, usable, matches, hash, linkFor };
