'use strict';
const crypto = require('node:crypto');
const S = require('./security');
const vault = require('./secrets');
function handler(pending) {
  return async function handle(ctx) {
    if (!ctx.pathname.startsWith('/api/security/mfa')) return false;
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'riservato a coach e amministratore' });
    const record = (ctx.state.mfa || {})[ctx.mfaKey];
    if (ctx.req.method === 'GET' && ctx.pathname === '/api/security/mfa') return ctx.json(ctx.res, 200, { enabled: !!record, available: vault.available(process.env), recoveryRemaining: record ? record.recovery.length : 0 });
    if (!ctx.ready) return ctx.json(ctx.res, 503, { error: 'archivio non pronto' });
    const body = (await ctx.body(ctx.req)) || {};
    const key = ctx.sess.hash;
    const now = Date.now();
    for (const [id, row] of pending) if (row.expires < now) pending.delete(id);
    if (ctx.pathname.endsWith('/setup') && ctx.req.method === 'POST') {
      if (!ctx.checkOwnPassword(String(body.password || ''))) return ctx.json(ctx.res, 403, { error: 'password attuale non valida' });
      if (record) return ctx.json(ctx.res, 409, { error: 'verifica già attiva' });
      if (!vault.available(process.env)) return ctx.json(ctx.res, 503, { error: 'configura la cifratura dei segreti prima di attivare la verifica' });
      if (pending.size >= 100 && !pending.has(key)) return ctx.json(ctx.res, 429, { error: 'riprova tra cinque minuti' });
      const secret = S.base32(crypto.randomBytes(20));
      pending.set(key, { secret, role: ctx.role, mfaKey: ctx.mfaKey, expires: now + 5 * 60000 });
      return ctx.json(ctx.res, 200, { secret, uri: 'otpauth://totp/' + encodeURIComponent('Fuel Coach:' + ctx.role) + '?secret=' + secret + '&issuer=Fuel%20Coach&digits=6&period=30' });
    }
    if (ctx.pathname.endsWith('/enable') && ctx.req.method === 'POST') {
      const request = pending.get(key);
      if (!request || request.mfaKey !== ctx.mfaKey || request.expires < now) return ctx.json(ctx.res, 409, { error: 'configurazione scaduta: ricomincia' });
      const counter = S.checkTotp(request.secret, body.code);
      if (counter === null) return ctx.json(ctx.res, 403, { error: 'codice non valido' });
      if (record) return ctx.json(ctx.res, 409, { error: 'verifica già attiva' });
      const made = S.enroll(request.secret, counter, process.env);
      ctx.state.mfa = ctx.state.mfa || {};
      ctx.state.mfa[ctx.mfaKey] = made.record;
      const sessions = ctx.revokeOwnSessions(key);
      if (!(await ctx.save())) { delete ctx.state.mfa[ctx.mfaKey]; ctx.restoreSessions(sessions); return ctx.json(ctx.res, 503, { error: 'attivazione non salvata' }); }
      pending.delete(key);
      ctx.audit('mfa.enable', ctx.identity, {});
      return ctx.json(ctx.res, 200, { ok: true, recoveryCodes: made.recoveryCodes });
    }
    if (ctx.pathname.endsWith('/disable') && ctx.req.method === 'POST') {
      if (!record || !ctx.checkOwnPassword(String(body.password || '')) || !S.verifyMfa(record, body.code, process.env).ok) return ctx.json(ctx.res, 403, { error: 'password o codice non validi' });
      delete ctx.state.mfa[ctx.mfaKey];
      const sessions = ctx.revokeOwnSessions(key);
      if (!(await ctx.save())) { ctx.state.mfa[ctx.mfaKey] = record; ctx.restoreSessions(sessions); return ctx.json(ctx.res, 503, { error: 'modifica non salvata' }); }
      ctx.audit('mfa.disable', ctx.identity, {});
      return ctx.json(ctx.res, 200, { ok: true });
    }
    return ctx.json(ctx.res, 405, { error: 'operazione non consentita' });
  };
}
module.exports = { handler };
