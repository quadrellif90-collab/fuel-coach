'use strict';

/* Inviti per gli atleti: un link monouso con cui l'atleta sceglie la propria
   password. Il token non viene mai salvato in chiaro: nell'archivio resta solo
   l'impronta SHA-256, come per le sessioni. Il codice della password continua a
   essere visibile al coach, come richiesto. */

const crypto = require('crypto');

const DEFAULT_TTL_HOURS = 72;
const MAX_TTL_HOURS = 7 * 24;
const MAX_ATTEMPTS = 10;
const KEEP_DAYS = 30;

function generateToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(token) {
  return crypto.createHash('sha256')
    .update('fuel-invite:' + String(token || ''))
    .digest('hex');
}

function createInvite(options) {
  const opts = options || {};
  const now = Number(opts.now) || Date.now();
  const hours = Math.min(MAX_TTL_HOURS, Math.max(1, Number(opts.hours) || DEFAULT_TTL_HOURS));
  const token = opts.token || generateToken();
  const invite = {
    id: 'i_' + crypto.randomBytes(6).toString('hex'),
    athleteId: String(opts.athleteId || ''),
    tokenHash: hashToken(token),
    createdAt: now,
    createdBy: opts.createdBy === 'admin' ? 'admin' : 'coach',
    expiresAt: now + hours * 3600 * 1000,
    usedAt: 0,
    usedByIp: '',
    attempts: 0,
    revokedAt: 0
  };
  return { invite: invite, token: token };
}

function statusOf(invite, now) {
  if (!invite) return 'not-found';
  if (invite.revokedAt) return 'revoked';
  if (invite.usedAt) return 'used';
  if (!invite.expiresAt || Number(invite.expiresAt) < (Number(now) || Date.now())) return 'expired';
  return 'valid';
}

function findByToken(invites, token, now) {
  if (!Array.isArray(invites) || !token) return null;
  const wanted = hashToken(token);
  for (let i = 0; i < invites.length; i += 1) {
    const invite = invites[i];
    if (invite && invite.tokenHash === wanted && statusOf(invite, now) === 'valid') return invite;
  }
  return null;
}

/* Tiene solo gli inviti creati negli ultimi `keepDays` giorni: gli altri non
   servono più e non devono gonfiare l'archivio. */
function prune(invites, now, keepDays) {
  if (!Array.isArray(invites)) return [];
  const at = Number(now) || Date.now();
  const days = Math.max(1, Number(keepDays) || KEEP_DAYS);
  const cutoff = at - days * 24 * 3600 * 1000;
  return invites.filter(function (invite) {
    return invite && invite.id && (Number(invite.createdAt) || 0) >= cutoff;
  });
}

/* Versione senza impronta: è quella che può viaggiare verso il browser. */
function publicView(invite, now) {
  return {
    id: invite.id,
    athleteId: invite.athleteId,
    createdAt: invite.createdAt,
    expiresAt: invite.expiresAt,
    usedAt: invite.usedAt || 0,
    revokedAt: invite.revokedAt || 0,
    attempts: invite.attempts || 0,
    status: statusOf(invite, now)
  };
}

module.exports = {
  DEFAULT_TTL_HOURS,
  MAX_TTL_HOURS,
  MAX_ATTEMPTS,
  KEEP_DAYS,
  generateToken,
  hashToken,
  createInvite,
  statusOf,
  findByToken,
  prune,
  publicView
};
