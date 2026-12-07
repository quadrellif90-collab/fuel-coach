'use strict';

/* Rotte dell'assistente AI e dei conti del giorno.
   Due regole che valgono più della comodità:
   1. ognuno propone **solo nel proprio ambito** (nutrizionista → nutrizione,
      coach → allenamento, amministratore → entrambi) e solo la sua approvazione
      applica la proposta: nessun piano si scrive da sé;
   2. senza la chiave del fornitore l'AI è spenta e la rotta lo dice con un codice chiaro
      (`ai-not-configured`), invece di fallire in modo opaco.
   La chiamata al fornitore è compatibile con `/chat/completions` (OpenAI, Groq,
   OpenRouter, un server locale): la chiave non lascia mai il server e non viene
   mai scritta nell'archivio. */

const crypto = require('node:crypto');
const A = require('../ai.js');
const AUTO = require('../auto.js');
const secretsBook = require('../secrets.js');
const outbound = require('../outbound.js');

const list = value => Array.isArray(value) ? value : [];
const id = prefix => prefix + '_' + crypto.randomBytes(8).toString('hex');

/* Un tetto per persona e non per servizio: una raffica di un utente non deve
   consumare il credito di tutti. */
const RATE = { windowMs: 60 * 60 * 1000, max: 12 };
const hits = new Map();
let inFlight = 0;

function rateHit(identity) {
  const key = String(identity || 'anonimo');
  const now = Date.now();
  const rows = (hits.get(key) || []).filter(at => now - at < RATE.windowMs);
  if (rows.length >= RATE.max) {
    hits.set(key, rows);
    return false;
  }
  rows.push(now);
  hits.set(key, rows);
  if (hits.size > 500) {
    hits.forEach((value, name) => { if (!value.some(at => now - at < RATE.windowMs)) hits.delete(name); });
  }
  return true;
}

function providerHost(baseUrl) {
  try { return new URL(baseUrl).host; } catch (e) { return ''; }
}

/* Una richiesta al fornitore, con un tetto di tempo: un modello lento non deve
   tenere appesa la richiesta dell'utente. */
async function ask(config, messages) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await outbound.safeFetch(config.baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + config.key },
      body: JSON.stringify({ model: config.model, temperature: 0.2, messages: messages }),
      signal: controller.signal
    }, outbound.hostList(process.env.FC_AI_ALLOWED_HOSTS));
    const raw = await response.text();
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) return { error: 'la chiave del fornitore è stata rifiutata', code: 'ai-key-invalid' };
      if (response.status === 429) return { error: 'il fornitore ha esaurito la quota: riprova più tardi', code: 'ai-quota' };
      return { error: 'il fornitore ha risposto ' + response.status, code: 'ai-provider-error' };
    }
    let data;
    try { data = JSON.parse(raw); } catch (e) { return { error: 'la risposta del fornitore non è leggibile', code: 'ai-provider-error' }; }
    const first = data && Array.isArray(data.choices) ? data.choices[0] : null;
    const content = first && first.message ? String(first.message.content || '') : '';
    if (!content.trim()) return { error: 'il fornitore ha risposto senza testo', code: 'ai-empty' };
    return { content: content };
  } catch (error) {
    const aborted = error && (error.name === 'AbortError' || error.code === 'ABORT_ERR');
    return { error: aborted ? 'il fornitore non ha risposto in tempo' : 'fornitore non raggiungibile', code: 'ai-unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

/* La chiave del fornitore è **della persona**, non del servizio: ognuno mette la
   propria, sigillata sul proprio account, e la vede solo lui (mascherata).
   L'amministratore non legge quella degli altri e nessuno usa quella di un altro. */
function profileOf(ctx) {
  const box = (ctx.state.aiProfiles && ctx.state.aiProfiles[ctx.identity]) || null;
  if (!box) return null;
  let key = '';
  try { key = box.keySealed ? secretsBook.open(box.keySealed) : ''; } catch (e) { key = ''; }
  return { key: key || '', model: box.model || '', baseUrl: box.baseUrl || '', masked: box.masked || '', updatedAt: Number(box.updatedAt) || 0 };
}

function configFor(ctx) {
  const mine = profileOf(ctx);
  return A.config({
    AI_API_KEY: mine ? mine.key : '',
    AI_MODEL: mine ? mine.model : '',
    AI_BASE_URL: mine ? mine.baseUrl : ''
  });
}

function statusFor(role, config, profile) {
  return {
    configured: config.configured,
    model: config.configured ? config.model : '',
    host: config.configured ? providerHost(config.baseUrl) : '',
    /* La chiave non esce: solo le ultime quattro cifre, per riconoscerla. */
    masked: profile && profile.masked ? profile.masked : '',
    endpointAllowed: outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS),
    domains: A.domainsFor(role),
    promptVersion: A.PROMPT_VERSION
  };
}

function pendingFor(state, role, athleteId) {
  return list(state.aiProposals)
    .filter(row => row && row.status === 'proposta' && A.allowed(role, row.kind))
    .filter(row => !athleteId || row.athleteId === String(athleteId))
    .slice(-20)
    .reverse()
    .map(A.publicRow);
}

async function handle(ctx) {
  if (!/^\/api\/(?:ai|auto)(?:\/|$)/.test(ctx.pathname)) return false;
  const path = ctx.pathname;
  const method = ctx.req.method;
  const role = String(ctx.role || '');
  const mine = profileOf(ctx);
  const config = configFor(ctx);

  /* Stato dell'assistente: dice se è acceso, con quale modello e quali ambiti
     ha questa persona. La chiave non esce dal server. */
  if (path === '/api/ai/status' && method === 'GET') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'l’assistente è dello staff', code: 'ai-staff-only' });
    return ctx.json(ctx.res, 200, statusFor(role, config, mine));
  }

  if (path === '/api/auto/daily' && method === 'GET') {
    const wanted = String(ctx.params.get('athleteId') || (role === 'atleta' ? ctx.selfId : ''));
    if (role === 'atleta') {
      if (wanted && wanted !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'accesso riservato al proprio profilo' });
      const mine = ctx.athlete(ctx.selfId);
      if (!mine) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
      return ctx.json(ctx.res, 200, AUTO.brief(ctx.state, mine, { today: ctx.today }));
    }
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'accesso non consentito' });
    if (!wanted) return ctx.json(ctx.res, 200, AUTO.snapshot(ctx.state, ctx.today));
    const athlete = ctx.athlete(wanted);
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    return ctx.json(ctx.res, 200, AUTO.brief(ctx.state, athlete, { today: ctx.today }));
  }

  if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'accesso riservato allo staff', code: 'ai-staff-only' });

  /* Le proposte in attesa, solo degli ambiti di chi guarda. */
  /* Aderenza col punto di rottura: per ogni giorno con schema dice quanto
     manca e quali pasti sono rimasti vuoti. Non è una percentuale. */
  if (path === '/api/auto/adherence' && method === 'GET') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'l’aderenza la legge lo staff' });
    const who = ctx.athlete(String(ctx.params.get('athleteId') || ''));
    if (!who) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    const requestedSpan = Number(ctx.params.get('days')) || 7;
    const span = requestedSpan > 0 ? Math.min(14, Math.round(requestedSpan)) || 7 : 7;
    const found = AUTO.adherenceBreak(who, ctx.state, {
      today: ctx.today,
      days: span
    });
    if (found.error) return ctx.json(ctx.res, 400, { error: found.error });
    /* Confronto con il periodo precedente della stessa lunghezza: la media
       delle calorie mancanti per giorno con schema, prima e adesso. Se uno dei
       due periodi non ha giorni con schema, il confronto non si dà: nessun
       delta inventato. */
    const previous = AUTO.adherenceBreak(who, ctx.state, {
      today: AUTO.addDays(ctx.today, -span),
      days: span
    });
    const comparable = found.plannedDays > 0 && !previous.error && previous.plannedDays > 0;
    found.previous = comparable ? {
      averageMissingKcal: previous.averageMissingKcal,
      plannedDays: previous.plannedDays
    } : null;
    found.deltaKcal = comparable ? found.averageMissingKcal - previous.averageMissingKcal : null;
    return ctx.json(ctx.res, 200, found);
  }

  if (path === '/api/ai/proposals' && method === 'GET') {
    return ctx.json(ctx.res, 200, {
      status: statusFor(role, config, mine),
      proposals: pendingFor(ctx.state, role, String(ctx.params.get('athleteId') || ''))
    });
  }

  if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento: riprova tra poco' });

  /* La chiave del fornitore è della persona: qui ognuno mette la propria, la
     cambia o la toglie. Resta sigillata nell'archivio (`secrets.js`) e al
     browser torna solo `masked`: nessuno legge quella di un altro e
     l'amministratore non ne ha una che valga per tutti. */
  if (path === '/api/ai/key' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const profiles = ctx.state.aiProfiles && typeof ctx.state.aiProfiles === 'object' ? ctx.state.aiProfiles : {};
    const previous = profiles[ctx.identity] || null;
    ctx.state.aiProfiles = profiles;

    if (body.clear) {
      delete profiles[ctx.identity];
      ctx.state.updatedAt = Date.now();
      if (!(await ctx.save())) {
        if (previous) profiles[ctx.identity] = previous;
        return ctx.json(ctx.res, 503, { error: 'chiave non rimossa: riprova', code: 'ai-save' });
      }
      ctx.audit('ai.key.removed', ctx.identity, {});
      return ctx.json(ctx.res, 200, { ok: true, status: statusFor(role, configFor(ctx), profileOf(ctx)) });
    }

    const apiKey = String(body.apiKey || '').trim();
    if (apiKey && (apiKey.length < 8 || apiKey.length > 200)) {
      return ctx.json(ctx.res, 400, { error: 'la chiave deve avere tra 8 e 200 caratteri', code: 'ai-key-invalid' });
    }
    if (!apiKey && !(previous && previous.keySealed)) {
      return ctx.json(ctx.res, 400, { error: 'serve la chiave del fornitore', code: 'ai-key-invalid' });
    }
    const baseUrl = String(body.baseUrl || '').trim().slice(0, 200);
    if (baseUrl && !outbound.isAllowedAiBaseUrl(baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore deve essere HTTPS, con un nome ammesso dal server (niente IP, porte o credenziali)', code: 'ai-base-invalid' });
    }
    const model = String(body.model || '').trim().slice(0, 80);

    let keySealed = previous ? String(previous.keySealed || '') : '';
    if (apiKey) {
      try { keySealed = secretsBook.seal(apiKey); }
      catch (e) {
        return ctx.json(ctx.res, 503, { error: 'cifratura non disponibile: manca FC_SECRET_KEY sul server', code: 'ai-key-unavailable' });
      }
    }
    if (!keySealed) {
      return ctx.json(ctx.res, 503, { error: 'cifratura non disponibile: manca FC_SECRET_KEY sul server', code: 'ai-key-unavailable' });
    }

    const next = {
      keySealed: keySealed,
      masked: apiKey ? secretsBook.mask(apiKey) : String(previous && previous.masked || ''),
      model: model || String(previous && previous.model || ''),
      baseUrl: baseUrl || String(previous && previous.baseUrl || ''),
      updatedAt: Date.now()
    };
    profiles[ctx.identity] = next;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      if (previous) profiles[ctx.identity] = previous; else delete profiles[ctx.identity];
      return ctx.json(ctx.res, 503, { error: 'chiave non salvata: riprova', code: 'ai-save' });
    }
    ctx.audit('ai.key.saved', ctx.identity, { model: next.model, host: providerHost(next.baseUrl), changed: !!apiKey });
    return ctx.json(ctx.res, 200, { ok: true, status: statusFor(role, configFor(ctx), profileOf(ctx)) });
  }

  if (path === '/api/ai/proposal' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const domain = String(body.kind || '');
    if (!A.allowed(role, domain)) {
      return ctx.json(ctx.res, 403, {
        error: domain === 'nutrition'
          ? 'la nutrizione la propone il nutrizionista'
          : 'l’allenamento lo propone il coach',
        code: 'ai-domain'
      });
    }
    if (!config.configured) {
      return ctx.json(ctx.res, 400, { error: 'l’assistente non è configurato: inserisci la tua chiave del fornitore', code: 'ai-not-configured' });
    }
    if (!outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore salvato non è più ammesso: sostituiscilo nel tuo profilo', code: 'ai-endpoint-denied' });
    }
    const athlete = ctx.athlete(String(body.athleteId || ''));
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    /* Modificare uno schema esistente è una scelta della persona, non del
       modello: qui si controlla che esista, al momento dell'approvazione si
       controlla che esista ancora. */
    const replaceSchemeId = String(body.replaceSchemeId || '');
    if (replaceSchemeId && !list(ctx.state.schemes).some(row => row && row.id === replaceSchemeId)) {
      return ctx.json(ctx.res, 404, { error: 'lo schema da modificare non esiste più: ricarica la scheda' });
    }
    if (!rateHit(ctx.identity)) return ctx.json(ctx.res, 429, { error: 'troppe proposte in un’ora: riprova più tardi', code: 'ai-rate' });
    if (inFlight >= 3) return ctx.json(ctx.res, 429, { error: 'una proposta alla volta: riprova tra poco', code: 'ai-busy' });

    const context = A.buildContext(ctx.state, athlete, domain);
    const messages = A.buildMessages({ domain: domain, brief: body.brief, context: context });
    inFlight += 1;
    let answer;
    try { answer = await ask(config, messages); } finally { inFlight -= 1; }
    if (answer.error) {
      return ctx.json(ctx.res, answer.code === 'ai-quota' || answer.code === 'ai-busy' ? 429 : 502, {
        error: answer.error,
        code: answer.code
      });
    }
    const parsed = A.parseProposal(answer.content, { domain: domain, context: context });
    if (parsed.error) return ctx.json(ctx.res, 422, { error: parsed.error, code: 'ai-invalid-proposal' });

    const row = {
      id: id('ai'),
      kind: domain,
      athleteId: athlete.id,
      status: 'proposta',
      createdAt: Date.now(),
      createdBy: { role: role, id: ctx.identity },
      source: { provider: providerHost(config.baseUrl), model: config.model, promptVersion: A.PROMPT_VERSION },
      brief: String(body.brief || '').trim().slice(0, 600),
      replaceSchemeId: replaceSchemeId || '',
      payload: parsed.value,
      summary: A.summary(parsed.value),
      unknown: parsed.unknown.length
    };
    ctx.state.aiProposals = list(ctx.state.aiProposals).concat(row).slice(-A.MAX_SAVED);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.aiProposals = list(ctx.state.aiProposals).filter(item => item && item.id !== row.id);
      return ctx.json(ctx.res, 503, { error: 'proposta non salvata: riprova', code: 'ai-save' });
    }
    ctx.audit('ai.proposal', row.id, { kind: domain, athleteId: athlete.id, unknown: row.unknown });
    return ctx.json(ctx.res, 200, { ok: true, proposal: A.publicRow(row), status: statusFor(role, config, mine) });
  }

  if (path === '/api/ai/proposal/approve' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const row = list(ctx.state.aiProposals).find(item => item && item.id === String(body.id || ''));
    if (!row) return ctx.json(ctx.res, 404, { error: 'proposta non trovata' });
    if (row.status !== 'proposta') return ctx.json(ctx.res, 409, { error: 'proposta già decisa' });
    if (!A.allowed(role, row.kind)) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta la decide chi ha quell’ambito', code: 'ai-domain' });
    }
    /* Alimenti nuovi: entrano in libreria solo con l'approvazione, quindi il
       tetto si controlla qui, prima di toccare l'archivio. */
    const newFoods = row.payload && Array.isArray(row.payload.foods) ? row.payload.foods.length : 0;
    if (newFoods && list(ctx.state.foods).length + newFoods > 8000) {
      return ctx.json(ctx.res, 409, { error: 'libreria alimenti piena: elimina qualche voce prima di approvare', code: 'ai-library-full' });
    }
    const before = JSON.parse(JSON.stringify({
      athletes: ctx.state.athletes,
      schemes: ctx.state.schemes,
      calendar: ctx.state.calendar,
      nutritionPresets: ctx.state.nutritionPresets,
      notifications: ctx.state.notifications
    }));
    const applied = A.applyProposal(ctx.state, row.payload, {
      athleteId: row.athleteId,
      today: ctx.today,
      by: ctx.identity,
      at: Date.now(),
      replaceSchemeId: row.replaceSchemeId || '',
      idFor: id
    });
    if (applied.error) return ctx.json(ctx.res, 400, { error: applied.error });
    row.status = 'approvata';
    row.decidedAt = Date.now();
    row.decidedBy = ctx.identity;
    row.applied = applied;
    const text = row.kind === 'nutrition'
      ? 'Il nutrizionista ha approvato il piano «' + String(row.payload.title || '').slice(0, 80) + '»'
      : 'Il coach ha approvato la settimana «' + String(row.payload.title || '').slice(0, 80) + '»';
    ctx.notify(row.athleteId, text, { kind: 'plan', athleteId: row.athleteId });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.athletes = before.athletes;
      ctx.state.schemes = before.schemes;
      ctx.state.calendar = before.calendar;
      ctx.state.nutritionPresets = before.nutritionPresets;
      ctx.state.notifications = before.notifications;
      row.status = 'proposta';
      delete row.decidedAt; delete row.decidedBy; delete row.applied;
      return ctx.json(ctx.res, 503, { error: 'approvazione non salvata: nessuna modifica applicata', code: 'ai-save' });
    }
    ctx.audit('ai.approve', row.id, { kind: row.kind, athleteId: row.athleteId, newFoods: Array.isArray(applied.foods) ? applied.foods.length : 0 });
    return ctx.json(ctx.res, 200, { ok: true, proposal: A.publicRow(row), applied: applied });
  }

  if (path === '/api/ai/proposal/reject' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const row = list(ctx.state.aiProposals).find(item => item && item.id === String(body.id || ''));
    if (!row) return ctx.json(ctx.res, 404, { error: 'proposta non trovata' });
    if (row.status !== 'proposta') return ctx.json(ctx.res, 409, { error: 'proposta già decisa' });
    if (!A.allowed(role, row.kind)) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta la decide chi ha quell’ambito', code: 'ai-domain' });
    }
    row.status = 'rifiutata';
    row.decidedAt = Date.now();
    row.decidedBy = ctx.identity;
    row.reason = String(body.reason || '').trim().slice(0, 600);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      row.status = 'proposta';
      delete row.decidedAt; delete row.decidedBy; delete row.reason;
      return ctx.json(ctx.res, 503, { error: 'decisione non salvata: riprova', code: 'ai-save' });
    }
    ctx.audit('ai.reject', row.id, { kind: row.kind, athleteId: row.athleteId });
    return ctx.json(ctx.res, 200, { ok: true, proposal: A.publicRow(row) });
  }

  return ctx.json(ctx.res, 405, { error: 'operazione non consentita' });
}

module.exports = { handle, statusFor };
