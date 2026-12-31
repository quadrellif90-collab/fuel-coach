'use strict';

/* Centro assistenza: elenco FAQ del ruolo, contatti configurati
   dall'amministratore, richieste inviate da atleta o staff e stato
   aperta/chiusa. Le richieste le vede il mittente e lo staff autorizzato; il
   testo libero non viene toccato e i dati tecnici facoltativi passano solo se
   il mittente li acconsente, senza dati di salute. */

const crypto = require('crypto');
const supportBook = require('../support.js');

function requestId() {
  return 'sup_' + crypto.randomBytes(6).toString('hex');
}

function actorOf(ctx) {
  if (ctx.role === 'atleta') {
    const athlete = ctx.athlete(ctx.selfId) || {};
    return {
      role: 'atleta',
      athleteId: String(ctx.selfId || ''),
      staffId: '',
      name: String(athlete.name || 'Atleta')
    };
  }
  const staff = ctx.staff || null;
  return {
    role: String(ctx.role || ''),
    athleteId: '',
    staffId: ctx.sess && ctx.sess.staffId ? String(ctx.sess.staffId) : '',
    name: String((staff && staff.name) || (ctx.role === 'admin' ? 'Amministratore' : 'Staff'))
  };
}

function viewerOf(ctx) {
  return {
    role: ctx.role,
    athleteId: String(ctx.selfId || ''),
    isStaff: !!ctx.isStaff
  };
}

function payload(ctx) {
  const support = supportBook.normalizeSupport(ctx.state.support);
  const contacts = supportBook.publicContacts(support.contacts);
  return {
    ok: true,
    version: ctx.version,
    role: ctx.role,
    isStaff: !!ctx.isStaff,
    canManageContacts: ctx.role === 'admin',
    canManageRequests: !!ctx.isStaff,
    categories: supportBook.CATEGORIES,
    faq: supportBook.faqFor(ctx.role),
    contacts: contacts,
    hasContacts: supportBook.hasContacts(contacts),
    requests: supportBook.visibleRequests(support.requests, viewerOf(ctx))
  };
}

async function handle(ctx) {
  const path = ctx.pathname;
  const method = ctx.req.method;
  if (!/^\/api\/support(?:\/|$)/.test(path)) return false;
  if (!ctx.role) return ctx.json(ctx.res, 401, { error: 'accesso richiesto' });

  if (path === '/api/support' && method === 'GET') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    return ctx.json(ctx.res, 200, payload(ctx));
  }

  if (path === '/api/support/contacts' && method === 'PUT') {
    if (ctx.role !== 'admin') {
      return ctx.json(ctx.res, 403, { error: 'i contatti di assistenza li imposta l’amministratore' });
    }
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const source = body && body.contacts !== undefined ? body.contacts : body;
    const cleaned = supportBook.cleanContacts(source);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const previous = ctx.state.support;
    ctx.state.support = supportBook.normalizeSupport(ctx.state.support);
    ctx.state.support.contacts = cleaned.contacts;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.support = previous;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: riprova' });
    }
    ctx.audit('support.contacts', 'assistenza', {
      fields: supportBook.CONTACT_FIELDS.filter(function (field) { return !!cleaned.contacts[field]; }).length
    });
    return ctx.json(ctx.res, 200, {
      ok: true,
      contacts: cleaned.contacts,
      hasContacts: supportBook.hasContacts(cleaned.contacts)
    });
  }

  if (path === '/api/support/requests' && method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const cleaned = supportBook.cleanRequestInput(body);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const previous = ctx.state.support;
    const support = supportBook.normalizeSupport(ctx.state.support);
    if (support.requests.length >= supportBook.MAX_REQUESTS) {
      return ctx.json(ctx.res, 409, { error: 'limite richieste di assistenza raggiunto: riprova più tardi' });
    }
    const technical = cleaned.value.includeTechnical
      ? supportBook.cleanTechnical(body.technical, {
        appVersion: ctx.version,
        userAgent: ctx.req.headers && ctx.req.headers['user-agent']
      })
      : null;
    const row = supportBook.buildRequest({
      id: requestId(),
      at: Date.now(),
      input: cleaned.value,
      technical: technical,
      requester: actorOf(ctx)
    });
    support.requests.push(row);
    support.requests = support.requests.slice(-supportBook.MAX_REQUESTS);
    ctx.state.support = support;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.support = previous;
      return ctx.json(ctx.res, 503, { error: 'richiesta non salvata: riprova' });
    }
    ctx.audit('support.request-create', row.id, { category: row.category, technical: row.includeTechnical });
    return ctx.json(ctx.res, 200, {
      ok: true,
      request: supportBook.publicRequest(row),
      requests: supportBook.visibleRequests(support.requests, viewerOf(ctx))
    });
  }

  if (path === '/api/support/requests' && method === 'PATCH') {
    if (!ctx.isStaff) {
      return ctx.json(ctx.res, 403, { error: 'solo lo staff autorizzato aggiorna lo stato della richiesta' });
    }
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const wantedId = String(body.id || '').trim();
    const status = String(body.status || '').trim();
    if (supportBook.STATUSES.indexOf(status) < 0) {
      return ctx.json(ctx.res, 400, { error: 'stato non valido: usa open o closed' });
    }
    const previous = ctx.state.support;
    const support = supportBook.normalizeSupport(ctx.state.support);
    const index = support.requests.findIndex(function (row) { return row && row.id === wantedId; });
    if (index < 0) return ctx.json(ctx.res, 404, { error: 'richiesta non trovata' });
    const actor = actorOf(ctx);
    const updated = supportBook.applyStatus(support.requests[index], status, {
      at: Date.now(),
      by: actor.name || ctx.role
    });
    if (!updated) return ctx.json(ctx.res, 400, { error: 'stato non valido: usa open o closed' });
    support.requests[index] = updated;
    ctx.state.support = support;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.support = previous;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: riprova' });
    }
    ctx.audit('support.request-status', updated.id, { status: updated.status });
    return ctx.json(ctx.res, 200, {
      ok: true,
      request: supportBook.publicRequest(updated),
      requests: supportBook.visibleRequests(support.requests, viewerOf(ctx))
    });
  }

  if (path === '/api/support' || path === '/api/support/requests' || path === '/api/support/contacts') {
    return ctx.json(ctx.res, 405, { error: 'metodo non consentito' });
  }
  return ctx.json(ctx.res, 404, { error: 'rotta non trovata' });
}

module.exports = { handle };
