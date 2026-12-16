'use strict';

/* Passkey per lo staff: registrazione dal proprio account e accesso senza
   password. Il server non si fida del browser: la sfida la genera lui, la
   firma la verifica `webauthn.js` e la credenziale si salva solo se torna.

   Ambito voluto: **solo staff**. Le passkey di un atleta le gestisce il suo
   dispositivo, ma un atleta può perdere il telefono e il coach deve poterlo
   far rientrare; senza un canale di recupero verificato, dare all'atleta una
   passkey vorrebbe dire poterlo chiudere fuori per sempre. Resta la password.

   Le sfide vivono in memoria, cinque minuti, una per sessione (registrazione)
   o una per sfida (accesso): dopo il riavvio si ricomincia, che è il
   comportamento giusto per un dato monouso. */

const crypto = require('node:crypto');
const webauthn = require('../webauthn.js');

const PENDING_TTL_MS = 5 * 60 * 1000;
const MAX_PER_TARGET = 5;
const MAX_PENDING = 200;
const pending = new Map(); /* chiave → { challenge, expires, ... } */

function listOf(state) {
  if (!Array.isArray(state.passkeys)) state.passkeys = [];
  return state.passkeys;
}

function targetOf(ctx) {
  return ctx.sess && ctx.sess.staffId ? 'staff:' + ctx.sess.staffId : String(ctx.role || '');
}

function rpIdOf(ctx) {
  try {
    return new URL(String(ctx.origin || '')).hostname;
  } catch (e) {
    return String((ctx.req && ctx.req.headers && ctx.req.headers.host) || '').split(':')[0];
  }
}

function originOf(ctx) {
  return String(ctx.origin || '').replace(/\/+$/, '');
}

function publicRow(row) {
  return {
    id: row.id,
    label: row.label || 'Dispositivo',
    created: Number(row.created) || 0,
    lastUsed: Number(row.lastUsed) || 0
  };
}

function rowsFor(state, target) {
  return listOf(state).filter(function (row) { return row && row.target === target; });
}

function newId() {
  return 'pk_' + crypto.randomBytes(8).toString('hex');
}

function prune(now) {
  for (const [key, row] of pending) if (!row || row.expires < now) pending.delete(key);
}

function tooManyAttempts(ctx) {
  const guard = ctx.loginGuard || {};
  const retryAfter = guard.blocked ? guard.blocked() : 0;
  if (!retryAfter) return false;
  ctx.res.setHeader('Retry-After', String(retryAfter));
  ctx.json(ctx.res, 429, { error: 'troppi tentativi: riprova fra ' + Math.ceil(retryAfter / 60) + ' minuti' });
  return true;
}

async function handle(ctx) {
  const path = ctx.pathname;
  if (path.indexOf('/api/passkeys') !== 0) return false;
  const method = ctx.req.method;
  const rpId = rpIdOf(ctx);
  const origin = originOf(ctx);

  /* ==================== accesso (senza sessione) ==================== */

  if (path === '/api/passkeys/login/options' && method === 'POST') {
    if (tooManyAttempts(ctx)) return true;
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    if (!rpId) return ctx.json(ctx.res, 400, { error: 'indirizzo del servizio non riconosciuto' });
    const body = (await ctx.body(ctx.req)) || {};
    const user = String(body.user || '').trim();
    const staff = user && ctx.findStaff ? ctx.findStaff(user) : null;
    /* Un utente sconosciuto riceve la stessa risposta di uno conosciuto senza
       passkey: l'elenco vuoto non dice se l'account esiste. */
    const allowed = staff && !staff.disabled ? rowsFor(ctx.state, 'staff:' + staff.id) : [];
    const challenge = webauthn.randomChallenge();
    prune(Date.now());
    if (pending.size >= MAX_PENDING) return ctx.json(ctx.res, 429, { error: 'riprova fra cinque minuti' });
    pending.set('login:' + challenge, { challenge: challenge, expires: Date.now() + PENDING_TTL_MS });
    return ctx.json(ctx.res, 200, {
      challenge: challenge,
      rpId: rpId,
      timeout: 60000,
      userVerification: 'required',
      allowCredentials: allowed.map(function (row) {
        return { type: 'public-key', id: row.credentialId };
      })
    });
  }

  if (path === '/api/passkeys/login' && method === 'POST') {
    if (tooManyAttempts(ctx)) return true;
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const challenge = String(body.challenge || '');
    const request = pending.get('login:' + challenge);
    if (!challenge || !request || request.expires < Date.now()) {
      return ctx.json(ctx.res, 409, { error: 'sfida scaduta: ricomincia l’accesso', code: 'passkey-challenge' });
    }
    const credentialId = String(body.credentialId || '');
    const row = listOf(ctx.state).find(function (item) { return item && item.credentialId === credentialId; });
    if (!row) {
      pending.delete('login:' + challenge);
      if (ctx.loginGuard && ctx.loginGuard.fail) ctx.loginGuard.fail();
      return ctx.json(ctx.res, 401, { error: 'passkey non riconosciuta' });
    }
    const verified = webauthn.verifyAssertion({
      credential: { publicKey: row.publicKey, signCount: row.signCount },
      authenticatorData: body.authenticatorData,
      clientDataJSON: body.clientDataJSON,
      signature: body.signature,
      challenge: challenge,
      origin: origin,
      rpId: rpId
    });
    if (!verified.ok) {
      pending.delete('login:' + challenge);
      if (ctx.loginGuard && ctx.loginGuard.fail) ctx.loginGuard.fail();
      return ctx.json(ctx.res, 401, { error: verified.error || 'passkey non valida' });
    }
    pending.delete('login:' + challenge);
    /* SEC-01: il ruolo della sessione è quello **corrente** dell'account, mai
       quello salvato nella credenziale alla registrazione: una demozione non
       deve lasciare in giro una passkey che emette il vecchio ruolo. Una
       credenziale senza account personale vale solo per gli accessi storici
       coach/admin, e solo se quell'accesso esiste ancora ed è attivo; una
       credenziale nutrizionista/nutricoach senza staffId è scollegata da ogni
       account verificabile e si rifiuta (va registrata di nuovo). */
    const staff = row.staffId && ctx.findStaffById ? ctx.findStaffById(row.staffId) : null;
    let currentRole = '';
    let currentUser = '';
    if (row.staffId) {
      if (!staff || staff.disabled) return ctx.json(ctx.res, 403, { error: 'account disattivato' });
      if (!['coach', 'admin', 'nutrizionista', 'nutricoach'].includes(staff.role)) {
        return ctx.json(ctx.res, 403, { error: 'account non valido' });
      }
      currentRole = staff.role;
      currentUser = staff.user || '';
    } else if (row.role === 'coach') {
      const coachRow = ctx.coachAccount ? ctx.coachAccount() : null;
      if (coachRow) {
        if (coachRow.disabled) return ctx.json(ctx.res, 403, { error: 'account disattivato' });
        if (!['coach', 'admin', 'nutrizionista', 'nutricoach'].includes(coachRow.role)) {
          return ctx.json(ctx.res, 403, { error: 'account non valido' });
        }
        currentRole = coachRow.role;
        currentUser = coachRow.user || '';
      } else {
        currentRole = 'coach';
      }
    } else if (row.role === 'admin') {
      if (ctx.hasAdminCredential && !ctx.hasAdminCredential()) {
        return ctx.json(ctx.res, 403, { error: 'account non valido' });
      }
      currentRole = 'admin';
    } else {
      return ctx.json(ctx.res, 403, { error: 'account non valido' });
    }
    const foundEarly = row.staffId ? { role: currentRole, staffId: row.staffId, userName: currentUser }
      : (currentRole === 'coach' && ctx.coachAccount && ctx.coachAccount() ? { role: currentRole, staffId: ctx.coachAccount().id, userName: currentUser } : { role: currentRole });
    if (ctx.mfaLogin) {
      const mfa = await ctx.mfaLogin(foundEarly, body.otp);
      if (!mfa.ok) {
        if (body.otp && ctx.loginGuard && ctx.loginGuard.fail) ctx.loginGuard.fail();
        return ctx.json(ctx.res, mfa.unavailable ? 503 : 401, { error: mfa.unavailable ? 'verifica non salvata: riprova' : 'Inserisci un codice dell’autenticatore o di recupero valido', mfaRequired: !!mfa.mfaRequired });
      }
    }
    if (ctx.loginGuard && ctx.loginGuard.clear) ctx.loginGuard.clear();
    row.signCount = Number(verified.signCount) || Number(row.signCount) || 0;
    row.lastUsed = Date.now();
    ctx.state.updatedAt = Date.now();
    /* Il contatore e l'ultimo uso si salvano senza bloccare l'accesso: se il
       salvataggio non riesce, la sessione parte lo stesso e il registro lo dice. */
    try { await ctx.save(); } catch (e) { /* niente: il login non si perde per questo */ }
    const found = foundEarly;
    ctx.audit('passkey.login', found.staffId || found.role, { credential: row.label || 'Dispositivo' });
    return ctx.startSession(ctx.req, ctx.res, found);
  }

  /* ==================== gestione (sessione staff) ==================== */

  if (!ctx.sess) return ctx.json(ctx.res, 401, { error: 'Accesso richiesto' });
  if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'riservato a coach, nutrizionista e amministratore' });

  if (path === '/api/passkeys' && method === 'GET') {
    return ctx.json(ctx.res, 200, {
      ok: true,
      rpId: rpId,
      credentials: rowsFor(ctx.state, targetOf(ctx)).map(publicRow),
      max: MAX_PER_TARGET
    });
  }

  if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });

  if (path === '/api/passkeys/options' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    if (!ctx.checkOwnPassword || !ctx.checkOwnPassword(String(body.password || ''))) {
      return ctx.json(ctx.res, 403, { error: 'password attuale non valida' });
    }
    if (!rpId) return ctx.json(ctx.res, 400, { error: 'indirizzo del servizio non riconosciuto' });
    const target = targetOf(ctx);
    const mine = rowsFor(ctx.state, target);
    if (mine.length >= MAX_PER_TARGET) {
      return ctx.json(ctx.res, 409, { error: 'hai già ' + MAX_PER_TARGET + ' passkey: togli quella che non usi' });
    }
    const challenge = webauthn.randomChallenge();
    prune(Date.now());
    if (pending.size >= MAX_PENDING) return ctx.json(ctx.res, 429, { error: 'riprova fra cinque minuti' });
    pending.set('reg:' + ctx.sess.hash, { challenge: challenge, target: target, expires: Date.now() + PENDING_TTL_MS });
    const label = ctx.staff && ctx.staff.name ? ctx.staff.name : (ctx.identity || ctx.role);
    return ctx.json(ctx.res, 200, {
      challenge: challenge,
      rp: { id: rpId, name: webauthn.RP_NAME },
      user: { id: webauthn.bufferToB64url(Buffer.from(String(ctx.identity || 'staff'), 'utf8')), name: String(ctx.identity || 'staff'), displayName: String(label) },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      timeout: 60000,
      attestation: 'none',
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' },
      excludeCredentials: mine.map(function (row) { return { type: 'public-key', id: row.credentialId }; })
    });
  }

  if (path === '/api/passkeys/register' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const request = pending.get('reg:' + ctx.sess.hash);
    if (!request || request.expires < Date.now()) return ctx.json(ctx.res, 409, { error: 'sfida scaduta: ricomincia' });
    if (request.target !== targetOf(ctx)) return ctx.json(ctx.res, 409, { error: 'sfida di un altro account: ricomincia' });
    const verified = webauthn.verifyRegistration({
      attestationObject: body.attestationObject,
      clientDataJSON: body.clientDataJSON,
      challenge: request.challenge,
      origin: origin,
      rpId: rpId
    });
    if (!verified.ok) return ctx.json(ctx.res, 400, { error: verified.error || 'registrazione non valida' });
    const list = listOf(ctx.state);
    if (list.some(function (row) { return row && row.credentialId === verified.credential.credentialId; })) {
      return ctx.json(ctx.res, 409, { error: 'questa passkey è già registrata' });
    }
    const row = {
      id: newId(),
      target: targetOf(ctx),
      role: ctx.role,
      staffId: ctx.sess.staffId || '',
      user: ctx.staff ? String(ctx.staff.user || '') : '',
      label: String(body.label || 'Dispositivo').slice(0, 60),
      credentialId: verified.credential.credentialId,
      publicKey: verified.credential.publicKey,
      alg: verified.credential.alg,
      signCount: verified.credential.signCount,
      created: Date.now(),
      lastUsed: 0
    };
    list.push(row);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      const at = list.indexOf(row);
      if (at >= 0) list.splice(at, 1);
      return ctx.json(ctx.res, 503, { error: 'passkey non salvata: riprova' });
    }
    pending.delete('reg:' + ctx.sess.hash);
    ctx.audit('passkey.add', ctx.identity, { label: row.label });
    return ctx.json(ctx.res, 200, { ok: true, credential: publicRow(row) });
  }

  if (path === '/api/passkeys/remove' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    if (!ctx.checkOwnPassword || !ctx.checkOwnPassword(String(body.password || ''))) {
      return ctx.json(ctx.res, 403, { error: 'password attuale non valida' });
    }
    const list = listOf(ctx.state);
    const at = list.findIndex(function (row) {
      return row && row.id === String(body.id || '') && row.target === targetOf(ctx);
    });
    if (at < 0) return ctx.json(ctx.res, 404, { error: 'passkey non trovata' });
    const removed = list.splice(at, 1)[0];
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      list.splice(at, 0, removed);
      return ctx.json(ctx.res, 503, { error: 'rimozione non salvata: riprova' });
    }
    ctx.audit('passkey.remove', ctx.identity, { label: removed.label || 'Dispositivo' });
    return ctx.json(ctx.res, 200, { ok: true, remaining: rowsFor(ctx.state, targetOf(ctx)).length });
  }

  return ctx.json(ctx.res, 405, { error: 'operazione non consentita' });
}

module.exports = { handle, MAX_PER_TARGET };
