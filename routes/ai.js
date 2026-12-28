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
const oauthBook = require('../oauth.js');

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

/* La stima di un pasto ha un tetto suo: la foto o la descrizione si provano
   più volte al giorno, senza consumare il tetto delle proposte di piano. */
const MEAL_RATE = { windowMs: 60 * 60 * 1000, max: 40 };
const mealHits = new Map();

function mealRateHit(identity) {
  const key = String(identity || 'anonimo');
  const now = Date.now();
  const rows = (mealHits.get(key) || []).filter(at => now - at < MEAL_RATE.windowMs);
  if (rows.length >= MEAL_RATE.max) {
    mealHits.set(key, rows);
    return false;
  }
  rows.push(now);
  mealHits.set(key, rows);
  if (mealHits.size > 500) {
    mealHits.forEach((value, name) => { if (!value.some(at => now - at < MEAL_RATE.windowMs)) mealHits.delete(name); });
  }
  return true;
}

/* La lettura della seduta ha un tetto suo, come la stima del pasto. */
const SESSION_RATE = { windowMs: 60 * 60 * 1000, max: 40 };
const sessionHits = new Map();

function sessionRateHit(identity) {
  const key = String(identity || 'anonimo');
  const now = Date.now();
  const rows = (sessionHits.get(key) || []).filter(at => now - at < SESSION_RATE.windowMs);
  if (rows.length >= SESSION_RATE.max) {
    sessionHits.set(key, rows);
    return false;
  }
  rows.push(now);
  sessionHits.set(key, rows);
  if (sessionHits.size > 500) {
    sessionHits.forEach((value, name) => { if (!value.some(at => now - at < SESSION_RATE.windowMs)) sessionHits.delete(name); });
  }
  return true;
}

/* La ricetta da foto ha un tetto suo, come la stima del pasto. */
const RECIPE_RATE = { windowMs: 60 * 60 * 1000, max: 40 };
const recipeHits = new Map();

function recipeRateHit(identity) {
  const key = String(identity || 'anonimo');
  const now = Date.now();
  const rows = (recipeHits.get(key) || []).filter(at => now - at < RECIPE_RATE.windowMs);
  if (rows.length >= RECIPE_RATE.max) {
    recipeHits.set(key, rows);
    return false;
  }
  rows.push(now);
  recipeHits.set(key, rows);
  if (recipeHits.size > 500) {
    recipeHits.forEach((value, name) => { if (!value.some(at => now - at < RECIPE_RATE.windowMs)) recipeHits.delete(name); });
  }
  return true;
}

function providerHost(baseUrl) {
  try { return new URL(baseUrl).host; } catch (e) { return ''; }
}

/* Accesso con login (OpenRouter): lo `state` è monouso, legato alla persona, e
   scade in dieci minuti. Il verifier resta qui e non finisce mai in un URL. */
const CONNECT_TTL_MS = 10 * 60 * 1000;
const connects = new Map();

/* Le piattaforme che si collegano con il proprio account, senza incollare niente. */
function loginCatalog() {
  return ['openrouter'].map(function (key) {
    const info = oauthBook.PROVIDERS[key];
    return {
      key: key,
      label: info.label,
      console: info.console,
      cost: info.cost,
      note: info.note,
      model: info.model,
      baseUrl: info.apiBase
    };
  });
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
  return { key: key || '', model: box.model || '', baseUrl: box.baseUrl || '', masked: box.masked || '', updatedAt: Number(box.updatedAt) || 0, provider: box.provider || '', method: box.method || 'key', account: box.account || '', connectedAt: Number(box.connectedAt) || 0 };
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
    /* Da dove arriva la chiave: collegando l'account o incollandola. */
    provider: profile && profile.provider ? String(profile.provider) : '',
    method: profile && profile.method ? String(profile.method) : (config.configured ? 'key' : ''),
    account: profile && profile.account ? String(profile.account) : '',
    connectedAt: profile && profile.connectedAt ? Number(profile.connectedAt) : 0,
    endpointAllowed: outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS),
    domains: A.domainsFor(role),
    promptVersion: A.PROMPT_VERSION,
    /* Le piattaforme con accesso: la persona entra nel proprio account e la
       chiave arriva qui cifrata, senza incollare niente. */
    login: loginCatalog()
  };
}

function athleteCreatedProposal(row, identity) {
  return !!(row && row.createdBy && row.createdBy.role === 'atleta' &&
    String(row.createdBy.id || '') === String(identity || ''));
}

function pendingFor(state, role, athleteId, identity) {
  return list(state.aiProposals)
    .filter(row => row && row.status === 'proposta' && A.allowed(role, row.kind))
    .filter(row => role !== 'atleta' || athleteCreatedProposal(row, identity))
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
    /* Ognuno vede il **proprio** stato, atleta compreso: la chiave degli altri
       non si vede, nemmeno mascherata. */
    return ctx.json(ctx.res, 200, statusFor(role, config, mine));
  }

  /* Collegare l'account del fornitore invece di incollare una chiave: la
     persona entra nel proprio account e torna qui. La chiave che il fornitore
     restituisce resta cifrata sul server, legata a chi l'ha collegata. */
  if (path === '/api/ai/connect' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const wanted = String(body.provider || 'openrouter').slice(0, 20);
    if (!A.domainsFor(role).length) {
      return ctx.json(ctx.res, 403, { error: 'l’assistente è dello staff che ha quell’ambito', code: 'ai-staff-only' });
    }
    const info = oauthBook.PROVIDERS[wanted];
    if (!info || info.flow !== 'oauth2-pkce') {
      return ctx.json(ctx.res, 400, { error: 'questa piattaforma si collega con la chiave, non con l’accesso', code: 'ai-connect-provider' });
    }
    if (!secretsBook.available()) {
      return ctx.json(ctx.res, 503, { error: 'cifratura non disponibile: manca FC_SECRET_KEY sul server', code: 'ai-key-unavailable' });
    }
    const origin = String(ctx.origin || '');
    /* Il ritorno deve essere HTTPS (o localhost in prova): su HTTP il codice
       viaggia in chiaro e PKCE non basta a proteggerlo. */
    const secure = /^https:\/\//.test(origin) || /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
    if (!secure) {
      return ctx.json(ctx.res, 400, { error: 'l’accesso richiede HTTPS: apri l’app dal sito pubblicato', code: 'ai-connect-insecure' });
    }
    const verifier = oauthBook.pkceVerifier();
    const state = oauthBook.randomState();
    const made = oauthBook.pkceAuthorizeUrl({
      callbackUrl: origin + '/api/ai/callback',
      verifier: verifier,
      state: state,
      label: 'Fuel Coach'
    });
    if (!made.ok) return ctx.json(ctx.res, 400, { error: made.error, code: 'ai-connect-invalid' });
    const now = Date.now();
    /* Un tetto alla memoria: le richieste scadute non servono più. */
    connects.forEach(function (row, name) { if (!row || now - row.createdAt > CONNECT_TTL_MS) connects.delete(name); });
    if (connects.size > 200) connects.delete(connects.keys().next().value);
    connects.set(state, { identity: String(ctx.identity || ''), provider: wanted, verifier: verifier, createdAt: now });
    ctx.audit('ai.connect', String(ctx.identity || ''), { provider: wanted });
    return ctx.json(ctx.res, 200, { ok: true, url: made.url, providers: loginCatalog() });
  }

  /* Scollegare l'account: la chiave ricevuta dall'accesso si toglie insieme
     alle impostazioni, così il fornitore non resta collegato a chi non vuole. */
  if (path === '/api/ai/disconnect' && method === 'POST') {
    if (!A.domainsFor(role).length) {
      return ctx.json(ctx.res, 403, { error: 'l’assistente è dello staff che ha quell’ambito', code: 'ai-staff-only' });
    }
    const profiles = ctx.state.aiProfiles && typeof ctx.state.aiProfiles === 'object' ? ctx.state.aiProfiles : {};
    const previous = profiles[ctx.identity] || null;
    ctx.state.aiProfiles = profiles;
    if (!previous) return ctx.json(ctx.res, 200, { ok: true, status: statusFor(role, configFor(ctx), null) });
    delete profiles[ctx.identity];
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      profiles[ctx.identity] = previous;
      return ctx.json(ctx.res, 503, { error: 'scollegamento non salvato: riprova', code: 'ai-save' });
    }
    ctx.audit('ai.disconnect', String(ctx.identity || ''), { provider: String(previous.provider || '') });
    return ctx.json(ctx.res, 200, { ok: true, status: statusFor(role, configFor(ctx), null) });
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

  /* Da qui in poi ogni rotta guarda il proprio ambito: lo staff che ha
     l'assistente (coach, nutrizionista, nutricoach, amministratore) e l'atleta,
     che ha il proprio e propone solo il proprio allenamento. */

  /* Le proposte in attesa, solo degli ambiti di chi guarda: l'atleta vede le
     sue, non quelle dello staff. */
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
    /* L'atleta vede le proposte che riguardano sé: quelle dello staff restano
       allo staff. */
    const wanted = role === 'atleta' ? String(ctx.selfId || '') : String(ctx.params.get('athleteId') || '');
    return ctx.json(ctx.res, 200, {
      status: statusFor(role, config, mine),
      proposals: pendingFor(ctx.state, role, wanted, ctx.identity)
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

  /* Stima nutrizionale di un pasto da una foto (piatto, etichetta o menu) o da
     una descrizione dettata o scritta. L'atleta usa la propria chiave e la
     risposta propone soltanto voci con alimento, grammi, macro e confidenza:
     nessun pasto entra nel diario da qui. La foto non si conserva sul server;
     l'atleta corregge e conferma le voci salvandole dal diario. */
  if (path === '/api/ai/meal' && method === 'POST') {
    if (role !== 'atleta') {
      return ctx.json(ctx.res, 403, { error: 'la stima del pasto si chiede dal proprio diario', code: 'ai-diary-only' });
    }
    const body = (await ctx.body(ctx.req)) || {};
    const brief = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, 600);
    const rawImage = String(body.image || '').trim();
    if (rawImage) {
      if (rawImage.length > A.MEAL_MAX_IMAGE_CHARS) {
        return ctx.json(ctx.res, 400, { error: 'la foto è troppo grande: scegline una più piccola', code: 'ai-meal-image' });
      }
      if (!/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(rawImage)) {
        return ctx.json(ctx.res, 400, { error: 'immagine non valida: serve una foto JPEG, PNG o WebP', code: 'ai-meal-image' });
      }
    }
    if (!brief && !rawImage) {
      return ctx.json(ctx.res, 400, { error: 'servono una foto o una descrizione del pasto', code: 'ai-meal-empty' });
    }
    if (!config.configured) {
      return ctx.json(ctx.res, 400, { error: 'l’assistente non è configurato: inserisci la tua chiave del fornitore in Profilo → Il mio assistente AI', code: 'ai-not-configured' });
    }
    if (!outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore salvato non è più ammesso: sostituiscilo nel tuo profilo', code: 'ai-endpoint-denied' });
    }
    const athlete = ctx.athlete(String(ctx.selfId || ''));
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!mealRateHit(ctx.identity)) return ctx.json(ctx.res, 429, { error: 'troppe stime in un’ora: riprova più tardi', code: 'ai-rate' });
    if (inFlight >= 3) return ctx.json(ctx.res, 429, { error: 'una richiesta alla volta: riprova tra poco', code: 'ai-busy' });
    const context = A.buildMealContext(athlete);
    const messages = A.buildMealMessages({ text: brief, image: rawImage, context: context });
    inFlight += 1;
    let answer;
    try { answer = await ask(config, messages); } finally { inFlight -= 1; }
    if (answer.error) {
      return ctx.json(ctx.res, answer.code === 'ai-quota' || answer.code === 'ai-busy' ? 429 : 502, {
        error: answer.error,
        code: answer.code
      });
    }
    const parsed = A.parseMealEstimate(answer.content);
    if (parsed.error) return ctx.json(ctx.res, 422, { error: parsed.error, code: 'ai-invalid-meal' });
    ctx.audit('ai.meal', String(ctx.selfId || ''), { items: parsed.value.items.length, photo: !!rawImage, unknown: parsed.unknown.length });
    return ctx.json(ctx.res, 200, {
      ok: true,
      items: parsed.value.items,
      note: parsed.value.note,
      unknown: parsed.unknown,
      source: { provider: providerHost(config.baseUrl), model: config.model, promptVersion: A.MEAL_PROMPT_VERSION }
    });
  }

  /* Ricetta da una foto (pagina di ricetta o piatto): l'assistente propone
     nome, ingredienti con grammature, procedimento e stima nutrizionale. È una
     bozza da controllare: nessuna ricetta entra nel ricettario da qui, la salva
     solo l'utente dopo la revisione dalla scheda Ricette. La foto non si
     conserva sul server; ognuno usa la propria chiave del fornitore. */
  if (path === '/api/ai/recipe' && method === 'POST') {
    const canWriteRecipes = role === 'atleta' || A.allowed(role, 'nutrition');
    if (!canWriteRecipes) {
      return ctx.json(ctx.res, 403, { error: 'la ricetta da foto si propone dalla scheda Ricette di chi scrive il ricettario', code: 'ai-recipe-role' });
    }
    const body = (await ctx.body(ctx.req)) || {};
    const rawImage = String(body.image || '').trim();
    if (!rawImage) {
      return ctx.json(ctx.res, 400, { error: 'serve una foto della ricetta o del piatto', code: 'ai-recipe-empty' });
    }
    if (rawImage.length > A.MEAL_MAX_IMAGE_CHARS) {
      return ctx.json(ctx.res, 400, { error: 'la foto è troppo grande: scegline una più piccola', code: 'ai-recipe-image' });
    }
    if (!/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(rawImage)) {
      return ctx.json(ctx.res, 400, { error: 'immagine non valida: serve una foto JPEG, PNG o WebP', code: 'ai-recipe-image' });
    }
    if (!config.configured) {
      return ctx.json(ctx.res, 400, { error: 'l’assistente non è configurato: inserisci la tua chiave del fornitore in Profilo → Il mio assistente AI', code: 'ai-not-configured' });
    }
    if (!outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore salvato non è più ammesso: sostituiscilo nel tuo profilo', code: 'ai-endpoint-denied' });
    }
    if (!recipeRateHit(ctx.identity)) return ctx.json(ctx.res, 429, { error: 'troppe ricette da foto in un’ora: riprova più tardi', code: 'ai-rate' });
    if (inFlight >= 3) return ctx.json(ctx.res, 429, { error: 'una richiesta alla volta: riprova tra poco', code: 'ai-busy' });
    const messages = A.buildRecipeMessages({ image: rawImage });
    inFlight += 1;
    let answer;
    try { answer = await ask(config, messages); } finally { inFlight -= 1; }
    if (answer.error) {
      return ctx.json(ctx.res, answer.code === 'ai-quota' || answer.code === 'ai-busy' ? 429 : 502, {
        error: answer.error,
        code: answer.code
      });
    }
    const parsed = A.parseRecipeProposal(answer.content);
    if (parsed.error) return ctx.json(ctx.res, 422, { error: parsed.error, code: 'ai-invalid-recipe' });
    const who = role === 'atleta' ? String(ctx.selfId || '') : String(ctx.identity || '');
    ctx.audit('ai.recipe', who, {
      ingredients: parsed.value.ingredients.length,
      steps: parsed.value.steps.length,
      photo: true,
      unknown: parsed.unknown.length
    });
    return ctx.json(ctx.res, 200, {
      ok: true,
      name: parsed.value.name,
      servings: parsed.value.servings,
      ingredients: parsed.value.ingredients,
      instructions: parsed.value.instructions,
      steps: parsed.value.steps,
      note: parsed.value.note,
      nutrition: parsed.value.nutrition,
      estimated: true,
      unknown: parsed.unknown,
      source: { provider: providerHost(config.baseUrl), model: config.model, promptVersion: A.RECIPE_PROMPT_VERSION }
    });
  }

  /* Lettura di una seduta con la chiave personale di chi guarda: una lettura
     breve e tre domande su come è andata. Non salva e non tocca piano o carichi;
     l'atleta legge solo le proprie attività, lo staff quelle dell'atleta scelto
     con la propria chiave. Le risposte alimentano il check-in solo dopo la
     conferma dell'atleta, dalla rotta del check-in. */
  if (path === '/api/ai/session-reading' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const activityId = String(body.activityId || '').trim().slice(0, 200);
    if (role === 'atleta' && body.athleteId && String(body.athleteId) !== String(ctx.selfId || '')) {
      return ctx.json(ctx.res, 403, { error: 'la lettura riguarda solo le tue attività', code: 'ai-own-athlete' });
    }
    if (role !== 'atleta' && !ctx.isStaff) {
      return ctx.json(ctx.res, 403, { error: 'la lettura della seduta è dello staff o dell’atleta', code: 'ai-session-role' });
    }
    if (!activityId) {
      return ctx.json(ctx.res, 400, { error: 'indica l’attività da leggere', code: 'ai-session-activity' });
    }
    if (!config.configured) {
      return ctx.json(ctx.res, 400, { error: 'l’assistente non è configurato: inserisci la tua chiave del fornitore in Profilo → Il mio assistente AI', code: 'ai-not-configured' });
    }
    if (!outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore salvato non è più ammesso: sostituiscilo nel tuo profilo', code: 'ai-endpoint-denied' });
    }
    const athlete = ctx.athlete(role === 'atleta' ? String(ctx.selfId || '') : String(body.athleteId || ''));
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    const activity = list(athlete.activities).find(function (row) {
      return row && String(row.id) === activityId;
    });
    if (!activity) return ctx.json(ctx.res, 404, { error: 'attività non trovata', code: 'ai-session-activity' });
    if (!sessionRateHit(ctx.identity)) return ctx.json(ctx.res, 429, { error: 'troppe letture in un’ora: riprova più tardi', code: 'ai-rate' });
    if (inFlight >= 3) return ctx.json(ctx.res, 429, { error: 'una richiesta alla volta: riprova tra poco', code: 'ai-busy' });
    const context = A.buildSessionContext(activity);
    const messages = A.buildSessionMessages({ context: context });
    inFlight += 1;
    let answer;
    try { answer = await ask(config, messages); } finally { inFlight -= 1; }
    if (answer.error) {
      return ctx.json(ctx.res, answer.code === 'ai-quota' || answer.code === 'ai-busy' ? 429 : 502, {
        error: answer.error,
        code: answer.code
      });
    }
    const parsed = A.parseSessionReading(answer.content);
    if (parsed.error) return ctx.json(ctx.res, 422, { error: parsed.error, code: 'ai-invalid-session' });
    ctx.audit('ai.session-reading', athlete.id, {
      activityId: activityId,
      questions: parsed.value.questions.length
    });
    return ctx.json(ctx.res, 200, {
      ok: true,
      athleteId: athlete.id,
      activityId: activityId,
      reading: parsed.value.reading,
      questions: parsed.value.questions,
      source: { provider: providerHost(config.baseUrl), model: config.model, promptVersion: A.SESSION_PROMPT_VERSION }
    });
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
    /* L'atleta propone per sé: un altro atleta non si tocca. Il divieto viene
       prima della chiave, così la risposta dice il motivo vero. */
    if (role === 'atleta' && body.athleteId && String(body.athleteId) !== String(ctx.selfId || '')) {
      return ctx.json(ctx.res, 403, { error: 'l’assistente propone per te, non per un altro atleta', code: 'ai-own-athlete' });
    }
    if (!config.configured) {
      return ctx.json(ctx.res, 400, { error: 'l’assistente non è configurato: inserisci la tua chiave del fornitore', code: 'ai-not-configured' });
    }
    if (!outbound.isAllowedAiBaseUrl(config.baseUrl, process.env.FC_AI_ALLOWED_HOSTS)) {
      return ctx.json(ctx.res, 400, { error: 'l’indirizzo del fornitore salvato non è più ammesso: sostituiscilo nel tuo profilo', code: 'ai-endpoint-denied' });
    }
    /* L'atleta propone per sé: il proprio spazio, non quello di un altro. */
    const athlete = ctx.athlete(role === 'atleta' ? String(ctx.selfId || '') : String(body.athleteId || ''));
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
    const conflicts = A.proposalConflicts(parsed.value, ctx.state, athlete, { today: ctx.today, excludedAllergens: parsed.allergens });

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
      conflicts: conflicts,
      excludedAllergens: parsed.allergens,
      summary: A.summary(parsed.value),
      unknown: parsed.unknown.length
    };
    ctx.state.aiProposals = list(ctx.state.aiProposals).concat(row).slice(-A.MAX_SAVED);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.aiProposals = list(ctx.state.aiProposals).filter(item => item && item.id !== row.id);
      return ctx.json(ctx.res, 503, { error: 'proposta non salvata: riprova', code: 'ai-save' });
    }
    ctx.audit('ai.proposal', row.id, { kind: domain, athleteId: athlete.id, unknown: row.unknown, conflicts: conflicts.length });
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
    /* L'atleta decide solo le proprie: quella di un altro atleta non è sua. */
    if (role === 'atleta' && String(row.athleteId) !== String(ctx.selfId || '')) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta non è tua: la decide chi segue quell’atleta', code: 'ai-own-athlete' });
    }
    if (role === 'atleta' && !athleteCreatedProposal(row, ctx.identity)) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta non appartiene al tuo assistente', code: 'ai-proposal-owner' });
    }
    const athlete = list(ctx.state.athletes).find(function (item) { return item && item.id === row.athleteId; }) || null;
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    /* I conflitti si ricalcolano al momento dell'approvazione: tra la
       generazione e adesso memoria, allergeni, gara, malattia o infortunio e
       giornate speciali possono essere cambiati. Una proposta in conflitto non
       entra senza una conferma esplicita; l'approvazione resta manuale. */
    const conflicts = A.proposalConflicts(row.payload, ctx.state, athlete, { today: ctx.today, excludedAllergens: row.excludedAllergens });
    if (conflicts.length && body.confirm !== true) {
      return ctx.json(ctx.res, 409, {
        error: 'conflitti nella proposta: ' + conflicts.map(function (item) { return item.title; }).join(', ') + '. Conferma per approvarla.',
        code: 'ai-conflicts-confirm',
        conflicts: conflicts
      });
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
      foods: ctx.state.foods,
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
    row.conflicts = conflicts;
    const text = row.kind === 'nutrition'
      ? 'Il nutrizionista ha approvato il piano «' + String(row.payload.title || '').slice(0, 80) + '»'
      : 'Il coach ha approvato la settimana «' + String(row.payload.title || '').slice(0, 80) + '»';
    ctx.notify(row.athleteId, text, { kind: 'plan', athleteId: row.athleteId });
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      ctx.state.athletes = before.athletes;
      ctx.state.schemes = before.schemes;
      /* Anche gli alimenti nuovi: senza, restavano in libreria segnati «proposti»
         per un piano che non è stato applicato. */
      ctx.state.foods = before.foods;
      ctx.state.calendar = before.calendar;
      ctx.state.nutritionPresets = before.nutritionPresets;
      ctx.state.notifications = before.notifications;
      row.status = 'proposta';
      delete row.decidedAt; delete row.decidedBy; delete row.applied;
      return ctx.json(ctx.res, 503, { error: 'approvazione non salvata: nessuna modifica applicata', code: 'ai-save' });
    }
    ctx.audit('ai.approve', row.id, { kind: row.kind, athleteId: row.athleteId, newFoods: Array.isArray(applied.foods) ? applied.foods.length : 0, conflicts: conflicts.length });
    return ctx.json(ctx.res, 200, { ok: true, proposal: A.publicRow(row), applied: applied, conflicts: conflicts });
  }

  if (path === '/api/ai/proposal/reject' && method === 'POST') {
    const body = (await ctx.body(ctx.req)) || {};
    const row = list(ctx.state.aiProposals).find(item => item && item.id === String(body.id || ''));
    if (!row) return ctx.json(ctx.res, 404, { error: 'proposta non trovata' });
    if (row.status !== 'proposta') return ctx.json(ctx.res, 409, { error: 'proposta già decisa' });
    if (!A.allowed(role, row.kind)) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta la decide chi ha quell’ambito', code: 'ai-domain' });
    }
    /* L'atleta decide solo le proprie: quella di un altro atleta non è sua. */
    if (role === 'atleta' && String(row.athleteId) !== String(ctx.selfId || '')) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta non è tua: la decide chi segue quell’atleta', code: 'ai-own-athlete' });
    }
    if (role === 'atleta' && !athleteCreatedProposal(row, ctx.identity)) {
      return ctx.json(ctx.res, 403, { error: 'questa proposta non appartiene al tuo assistente', code: 'ai-proposal-owner' });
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

/* ---------------- ritorno pubblico dall'accesso ----------------
   Il browser torna dal fornitore con un rimando: la richiesta è pubblica, ma lo
   `state` monouso la lega alla persona che ha iniziato l'accesso. Il codice si
   scambia subito, la chiave si sigilla e resta sul server: al browser si torna
   con l'esito, mai con la chiave. */
async function publicHandle(ctx) {
  const path = ctx.pathname;
  if (path !== '/api/ai/callback' || ctx.req.method !== 'GET') return false;
  const state = String(ctx.params.get('state') || '').slice(0, 80);
  const code = String(ctx.params.get('code') || '').slice(0, 2000);
  const denied = String(ctx.params.get('error') || '');
  const entry = connects.get(state);
  connects.delete(state);
  const origin = String(ctx.origin || '');

  function back(result, detail) {
    const target = (origin || '') + '/?ai=' + encodeURIComponent(result) +
      (detail ? '&messaggio=' + encodeURIComponent(String(detail).slice(0, 160)) : '');
    ctx.res.writeHead(302, { Location: target || '/' });
    ctx.res.end();
    return true;
  }

  if (denied) return back('annullato', denied);
  if (!entry || Date.now() - entry.createdAt > CONNECT_TTL_MS) {
    return back('scaduto', 'L’accesso è scaduto o non è più valido: riprova dall’app.');
  }
  if (!secretsBook.available()) {
    return back('errore', 'FC_SECRET_KEY non impostata: la chiave non si può salvare in modo sicuro.');
  }
  if (!code) return back('errore', 'Il fornitore non ha restituito il codice di accesso.');
  const request = oauthBook.pkceTokenRequest({ code: code, verifier: entry.verifier });
  if (!request.ok) return back('errore', request.error);
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: AbortSignal.timeout(20000)
    });
    const text = await response.text().catch(function () { return ''; });
    let payload = {};
    try { payload = JSON.parse(text || '{}'); } catch (e) { payload = {}; }
    if (!response.ok) {
      return back('errore', payload && payload.error
        ? String(payload.error)
        : 'Scambio del codice non riuscito (HTTP ' + response.status + ').');
    }
    const token = oauthBook.normalizePkceKey(payload);
    if (!token.ok) return back('errore', token.error);
    const info = oauthBook.PROVIDERS[entry.provider] || oauthBook.PROVIDERS.openrouter;
    const profiles = ctx.state.aiProfiles && typeof ctx.state.aiProfiles === 'object' ? ctx.state.aiProfiles : {};
    ctx.state.aiProfiles = profiles;
    profiles[entry.identity] = {
      provider: entry.provider,
      method: 'login',
      baseUrl: info.apiBase,
      model: info.model,
      keySealed: secretsBook.seal(token.key),
      masked: secretsBook.mask(token.key),
      account: info.label,
      connectedAt: Date.now(),
      updatedAt: Date.now()
    };
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return back('errore', 'La chiave non è stata salvata: riprova.');
    ctx.audit('ai.connected', entry.identity, { provider: entry.provider });
    return back('ok');
  } catch (e) {
    return back('errore', (e && e.message) || 'fornitore non raggiungibile');
  }
}

module.exports = { handle, publicHandle, statusFor, profileOf, configFor, CONNECT_TTL_MS };
