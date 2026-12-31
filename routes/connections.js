'use strict';

/* Rotte delle connessioni: autorizzazione OAuth dei servizi di allenamento,
   chiavi personali dei servizi nutrizionali, consensi, esportazione e
   cancellazione dei dati.
   I token si salvano solo cifrati (secrets.js): senza chiave configurata il
   collegamento viene rifiutato con un messaggio chiaro, mai salvato in chiaro. */

const crypto = require('crypto');
const oauthBook = require('../oauth.js');
const secrets = require('../secrets.js');
const attachments = require('../attachments.js');
const outbound = require('../outbound.js');
const healthBook = require('../health.js');
const privacyBook = require('../privacy.js');
const openHealthSync = require('../openhealthsync.js');

const STATE_TTL_MS = 10 * 60 * 1000;
/* Nessuna richiesta verso un fornitore deve poter bloccare il ciclo periodico
   o una risposta HTTP: oltre questo tempo si considera irraggiungibile. */
const REQUEST_TIMEOUT_MS = 20 * 1000;
const WHOOP_MAX_PAGES = 8;
const HEALTH_METRICS_CAP = 3000;
const pending = new Map(); /* state -> { provider, athleteId, createdAt } */

const CONSENT_VERSION = '2026-05';

const CONSENT_TEXT = {
  training: 'Collegando questo servizio Fuel Coach riceve le tue attività allenanti (data, durata, distanza, battito, potenza, dislivello) e, dove previsto, i dati di benessere e salute (FC a riposo, HRV, sonno, Body Battery, stress, saturazione, idratazione e, se presenti, i dati del ciclo mestruale). I token restano cifrati sul server; puoi revocare il collegamento quando vuoi e i dati già importati restano nel tuo storico finché non li cancelli.',
  nutrition: 'Collegando questo servizio Fuel Coach userà le tue chiavi personali per cercare alimenti e valori nutrizionali. Le chiavi sono cifrate sul server e non vengono mai inviate al browser; la ricerca invia al servizio solo il testo che digiti.',
  messaging: 'Collegando questo servizio Fuel Coach invierà i promemoria e i messaggi del coach all’indirizzo che indichi. Puoi revocare il collegamento quando vuoi.'
};

const WHOOP_HEALTH_TEXT = 'WHOOP importa dati di salute (recupero, HRV, FC a riposo, sonno, strain e allenamenti): serve anche il consenso esplicito ai dati di salute, separato da quello del collegamento. I valori inseriti a mano non vengono sovrascritti e la revoca ferma la sincronizzazione.';
const OPENHEALTHSYNC_HEALTH_TEXT = 'Open Health Sync importa dati di salute (sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti): serve anche il consenso esplicito ai dati di salute, separato da quello del collegamento. I valori inseriti a mano non vengono sovrascritti, il consenso per sorgente di Open Health Sync viene rispettato e la revoca ferma la sincronizzazione.';
const GARMIN_HEALTH_TEXT = 'Garmin Connect importa anche dati di salute (Body Battery, stress, saturazione, idratazione e, se tracciati, i dati del ciclo mestruale): serve anche il consenso esplicito ai dati di salute, separato da quello del collegamento. I valori inseriti a mano non vengono sovrascritti e la revoca della chiave ferma la sincronizzazione.';

/* I servizi che importano dati di salute richiedono il consenso esplicito
   dell'atleta, oltre al consenso al collegamento. */
function needsHealthConsent(provider) {
  return provider === 'whoop' || provider === 'openhealthsync' || provider === 'garmin';
}

function healthLabelOf(provider) {
  if (provider === 'garmin') return 'Garmin Connect';
  return provider === 'whoop' ? 'WHOOP' : 'Open Health Sync';
}

function healthTextOf(provider) {
  if (provider === 'garmin') return GARMIN_HEALTH_TEXT;
  return provider === 'whoop' ? WHOOP_HEALTH_TEXT : (provider === 'openhealthsync' ? OPENHEALTHSYNC_HEALTH_TEXT : '');
}

function healthConsentGranted(athlete) {
  if (!athlete) return false;
  const active = privacyBook.activeConsent({}, athlete);
  return active.granted === true && active.version === privacyBook.HEALTH_CONSENT_VERSION;
}

function id(prefix) {
  return prefix + '_' + crypto.randomBytes(6).toString('hex');
}

function athleteOf(ctx, wanted) {
  if (ctx.role === 'atleta') return ctx.athlete(ctx.selfId);
  return ctx.athlete(String(wanted || '')) || null;
}

/* SEC-08: il consenso e le chiavi personali li dichiara solo l'atleta.
   Lo staff può leggere lo stato; sincronizzazione e revoca sono riservate
   ad admin o coach/nutricoach proprietario (o atleta legacy senza coachId). */
function canOperateConnection(ctx, athlete) {
  if (!athlete) return false;
  if (ctx.role === 'atleta') return athlete.id === ctx.selfId;
  if (ctx.role === 'admin') return true;
  if (ctx.role !== 'coach' && ctx.role !== 'nutricoach') return false;
  const owner = String(athlete.coachId || '');
  const me = String((ctx.sess && ctx.sess.staffId) || '');
  return !owner || (!!me && owner === me);
}
function consentRow(ctx, athlete, provider, scopes) {
  const row = {
    provider: provider,
    at: Date.now(),
    version: CONSENT_VERSION,
    by: 'atleta:' + athlete.id,
    actorRole: 'atleta',
    method: 'self-service'
  };
  if (scopes) row.scopes = scopes;
  return row;
}

function integrationOf(athlete, provider) {
  if (!athlete) return null;
  if (!athlete.integrations || typeof athlete.integrations !== 'object') athlete.integrations = {};
  const slot = athlete.integrations[provider];
  return slot && typeof slot === 'object' ? slot : null;
}

function ensureIntegration(athlete, provider) {
  if (!athlete.integrations || typeof athlete.integrations !== 'object') athlete.integrations = {};
  if (!athlete.integrations[provider] || typeof athlete.integrations[provider] !== 'object') athlete.integrations[provider] = {};
  return athlete.integrations[provider];
}

/* Credenziali dell'applicazione: prima le variabili d'ambiente, poi quelle
   inserite dall'amministratore (cifrate nell'archivio). */
function appCredentials(state, providerKey) {
  const fromEnv = oauthBook.credentials(providerKey, process.env);
  if (fromEnv.ok) return fromEnv;
  const stored = state.providers && state.providers[providerKey];
  if (stored && stored.sealed) {
    const raw = secrets.open(stored.sealed, process.env);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const subscriptionKey = String(parsed.subscriptionKey || fromEnv.subscriptionKey || '');
        const hasSubscription = (oauthBook.PROVIDERS[providerKey].envKeys || []).some(function (key) { return /SUBSCRIPTION_KEY$/.test(key); });
        return {
          ok: !!parsed.clientId && !!parsed.clientSecret && (!hasSubscription || !!subscriptionKey),
          missing: [],
          clientId: String(parsed.clientId || ''),
          clientSecret: String(parsed.clientSecret || ''),
          consumerKey: String(parsed.clientId || ''),
          consumerSecret: String(parsed.clientSecret || ''),
          subscriptionKey: subscriptionKey,
          flow: oauthBook.PROVIDERS[providerKey].flow,
          label: oauthBook.PROVIDERS[providerKey].label,
          fromAdmin: true
        };
      } catch (e) { /* valore illeggibile: si tratta come assente */ }
    }
  }
  return fromEnv;
}

/* Istanza Open Health Sync condivisa: prima le variabili d'ambiente, poi il
   valore salvato dall'amministratore. Una sola configurazione serve tutti gli
   atleti: dal pannello non serve più costruire un server né incollare chiavi. */
function openHealthSyncShared(state) {
  const fromEnv = openHealthSync.sharedConfig(process.env);
  if (fromEnv.ok) return fromEnv;
  const stored = state && state.providers && state.providers.openhealthsync;
  if (stored && stored.sealed) {
    const raw = secrets.open(stored.sealed, process.env);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const config = openHealthSync.cleanConfig({
          baseUrl: parsed.baseUrl || parsed.clientId,
          apiKey: parsed.apiKey || parsed.clientSecret
        });
        if (config.ok) return { ok: true, configured: true, baseUrl: config.baseUrl, apiKey: config.apiKey, source: 'admin' };
      } catch (e) { /* valore illeggibile: si tratta come assente */ }
    }
  }
  return { ok: false, configured: false };
}

function statusOf(ctx, athlete, provider) {
  const providerInfo = oauthBook.PROVIDERS[provider];
  const credentials = appCredentials(ctx.state, provider);
  const slot = integrationOf(athlete, provider) || {};
  const consent = (athlete.consents || []).find(function (c) { return c && c.provider === provider; });
  const status = {
    key: provider,
    label: providerInfo.label,
    kind: providerInfo.kind,
    flow: providerInfo.flow,
    scope: providerInfo.scope || '',
    console: providerInfo.console || '',
    cost: providerInfo.cost || '',
    note: providerInfo.note || '',
    configured: providerInfo.flow === 'webhook' || providerInfo.flow === 'key' ? true : credentials.ok,
    missing: credentials.missing || [],
    connected: !!slot.connected,
    connectedAt: Number(slot.connectedAt) || 0,
    lastSync: Number(slot.lastSync || slot.lastSyncedAt) || 0,
    lastError: String(slot.error || ''),
    needsReauth: !!slot.needsReauth,
    account: String(slot.accountName || slot.athleteName || ''),
    consent: consent ? { at: consent.at, version: consent.version } : null
  };
  if (needsHealthConsent(provider)) {
    status.healthConsentRequired = true;
    status.healthConsent = healthConsentGranted(athlete);
  }
  if (provider === 'openhealthsync') {
    const shared = openHealthSyncShared(ctx.state);
    status.shared = !!shared.ok;
    status.sharedBaseUrl = shared.ok ? String(shared.baseUrl) : '';
    status.webhookEnabled = !!slot.webhookEnabled;
    status.baseUrl = String(slot.baseUrl || '');
    status.userId = String(slot.userId || '');
  }
  return status;
}

function listFor(ctx, athlete) {
  const rows = [];
  oauthBook.TRAINING.concat(oauthBook.NUTRITION, oauthBook.MESSAGING).forEach(function (provider) {
    rows.push(statusOf(ctx, athlete, provider));
  });
  return rows;
}

async function postForm(url, headers, body, method) {
  const response = await fetch(url, { method: method || 'POST', headers: headers, body: body || undefined });
  const text = await response.text().catch(function () { return ''; });
  return { ok: response.ok, status: response.status, text: text };
}

/* ---------------- webhook firmato Open Health Sync ---------------- */
/* OHS chiama questo indirizzo per dire che qualcosa è cambiato; il corpo è
   firmato (Standard Webhooks) con il segreto salvato dall'atleta. Si risponde
   subito e la sincronizzazione parte dopo, così OHS non aspetta. */
async function handleOpenHealthSyncWebhook(ctx) {
  if (ctx.req.method !== 'POST') {
    ctx.json(ctx.res, 405, { error: 'metodo non consentito' });
    return true;
  }
  const athleteId = String(ctx.params.get('athlete') || ctx.params.get('athleteId') || '').slice(0, 120);
  const athlete = ctx.athlete(athleteId);
  const slot = athlete && integrationOf(athlete, 'openhealthsync');
  if (!slot || !slot.connected || !slot.sealedWebhookSecret) {
    ctx.json(ctx.res, 404, { error: 'webhook non configurato' });
    return true;
  }
  const secret = secrets.open(slot.sealedWebhookSecret, process.env);
  if (!secret) {
    ctx.json(ctx.res, 503, { error: 'segreto del webhook non leggibile' });
    return true;
  }
  let payload = null;
  try { payload = await ctx.body(ctx.req); } catch (e) { payload = null; }
  const raw = ctx.req.fcRawBody !== undefined ? Buffer.from(ctx.req.fcRawBody).toString('utf8') : '';
  const verified = openHealthSync.verifyWebhook(secret, ctx.req.headers || {}, raw, Math.floor(Date.now() / 1000));
  if (!verified.ok) {
    ctx.audit('connections.webhook-rejected', athlete.id, { provider: 'openhealthsync', reason: verified.error });
    return ctx.json(ctx.res, 401, { error: verified.error });
  }
  const type = payload && typeof payload === 'object' ? String(payload.type || '') : '';
  const data = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object' ? payload.data : {};
  if (slot.userId && data.user_id && String(data.user_id) !== String(slot.userId)) {
    return ctx.json(ctx.res, 200, { ok: true, ignored: true });
  }
  const seen = Array.isArray(slot.webhookSeen) ? slot.webhookSeen.map(String) : [];
  if (seen.indexOf(verified.id) >= 0) return ctx.json(ctx.res, 200, { ok: true, duplicate: true });
  slot.webhookSeen = seen.concat([verified.id]).slice(-100);
  const saved = await ctx.save();
  if (saved === false) {
    slot.webhookSeen = seen;
    return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
  }
  ctx.audit('connections.webhook', athlete.id, { provider: 'openhealthsync', event: type });
  if (openHealthSync.webhookSyncDue(type)) {
    ctx.json(ctx.res, 200, { ok: true });
    setImmediate(function () {
      syncProvider(ctx, athlete, 'openhealthsync').catch(function (e) {
        console.error('Open Health Sync webhook: ' + ((e && e.message) || e));
      });
    });
    return true;
  }
  return ctx.json(ctx.res, 200, { ok: true });
}

/* ---------------- callback pubblico ---------------- */
async function publicHandle(ctx) {
  const path = ctx.pathname;
  if (path === '/api/connections/openhealthsync/hook') return handleOpenHealthSyncWebhook(ctx);
  if (path !== '/api/connections/callback' || ctx.req.method !== 'GET') return false;

  const provider = String(ctx.params.get('provider') || '').slice(0, 20);
  const state = String(ctx.params.get('state') || '').slice(0, 80);
  const code = String(ctx.params.get('code') || '');
  const oauthToken = String(ctx.params.get('oauth_token') || '');
  const verifier = String(ctx.params.get('oauth_verifier') || '');
  const denied = String(ctx.params.get('error') || '');

  const entry = pending.get(state);
  pending.delete(state);
  const origin = ctx.origin || ('/' === path ? '' : '');

  function back(result, detail) {
    const target = (origin || '') + '/?connessione=' + encodeURIComponent(result) + (provider ? '&provider=' + encodeURIComponent(provider) : '') +
      (detail ? '&messaggio=' + encodeURIComponent(String(detail).slice(0, 160)) : '');
    ctx.res.writeHead(302, { Location: target || '/' });
    ctx.res.end();
    return true;
  }

  if (denied) return back('annullata', denied);
  if (!entry || entry.provider !== provider || Date.now() - entry.createdAt > STATE_TTL_MS) {
    return back('scaduta', 'Il collegamento è scaduto o non è più valido: riprova dall’app.');
  }
  const athlete = ctx.athlete(entry.athleteId);
  if (!athlete) return back('errore', 'Atleta non trovato.');
  if (!secrets.available()) return back('errore', 'FC_SECRET_KEY non impostata: i token non possono essere salvati in modo sicuro.');

  const credentials = appCredentials(ctx.state, provider);
  const providerInfo = oauthBook.PROVIDERS[provider];
  if (!providerInfo) return back('errore', 'Servizio sconosciuto.');

  try {
    if (providerInfo.flow === 'oauth2') {
      if (!code) return back('errore', 'Il servizio non ha restituito il codice di autorizzazione.');
      const request = oauthBook.tokenRequest(provider, {
        code: code,
        clientId: credentials.clientId,
        clientSecret: credentials.clientSecret,
        redirectUri: (origin || '') + '/api/connections/callback?provider=' + provider
      });
      if (!request.ok) return back('errore', request.error);
      const response = await postForm(request.url, request.headers, request.body);
      if (!response.ok) return back('errore', 'Scambio del codice non riuscito (HTTP ' + response.status + ')');
      let payload = {};
      try { payload = JSON.parse(response.text || '{}'); } catch (e) { payload = {}; }
      const token = oauthBook.normalizeToken(provider, payload);
      if (!token.ok) return back('errore', 'Il servizio non ha restituito un token valido.');
      const slot = ensureIntegration(athlete, provider);
      slot.connected = true;
      slot.connectedAt = Date.now();
      slot.lastSync = 0;
      slot.error = '';
      slot.needsReauth = false;
      slot.sealedAccess = secrets.seal(token.accessToken, process.env);
      slot.sealedRefresh = token.refreshToken ? secrets.seal(token.refreshToken, process.env) : '';
      slot.expiresAt = token.expiresAt;
      slot.scope = token.scope || providerInfo.scope || '';
      slot.accountName = token.raw.athleteName || '';
      slot.userId = token.raw.userId || '';
      if (entry.verifier) slot.oauthVerifier = secrets.seal(entry.verifier, process.env);
      const oauth1 = athlete.oauth1 || (athlete.oauth1 = {});
      if (entry.tokenSecret) oauth1[provider] = secrets.seal(entry.tokenSecret, process.env);
      (athlete.consents = athlete.consents || []).push(consentRow(ctx, athlete, provider, slot.scope));
      ctx.state.updatedAt = Date.now();
      await ctx.save();
      ctx.audit('connections.connected', athlete.id, { provider: provider });
      return back('ok');
    }

    if (providerInfo.flow === 'oauth1') {
      if (!oauthToken || !verifier) return back('errore', 'Il servizio non ha restituito il token di autorizzazione.');
      const tokenSecret = secrets.open((athlete.oauth1 && athlete.oauth1[provider]) || '', process.env);
      const request = oauthBook.accessTokenRequest(provider, {
        token: oauthToken,
        tokenSecret: tokenSecret,
        verifier: verifier,
        consumerKey: credentials.consumerKey,
        consumerSecret: credentials.consumerSecret
      });
      if (!request.ok) return back('errore', request.error);
      const response = await postForm(request.url, request.headers, request.body);
      if (!response.ok) return back('errore', 'Scambio del token non riuscito (HTTP ' + response.status + ')');
      const params = new URLSearchParams(response.text || '');
      const accessToken = params.get('oauth_token') || '';
      const accessSecret = params.get('oauth_token_secret') || '';
      if (!accessToken) return back('errore', 'Il servizio non ha restituito un token valido.');
      const slot = ensureIntegration(athlete, provider);
      slot.connected = true;
      slot.connectedAt = Date.now();
      slot.sealedAccess = secrets.seal(accessToken, process.env);
      slot.sealedSecret = secrets.seal(accessSecret, process.env);
      slot.error = '';
      slot.needsReauth = false;
      (athlete.consents = athlete.consents || []).push(consentRow(ctx, athlete, provider));
      ctx.state.updatedAt = Date.now();
      await ctx.save();
      ctx.audit('connections.connected', athlete.id, { provider: provider });
      return back('ok');
    }
  } catch (e) {
    return back('errore', (e && e.message) || 'collegamento non riuscito');
  }
  return back('errore', 'Flusso non previsto');
}

/* ---------------- sincronizzazione delle attività ---------------- */

/* Rinnova il token di accesso quando è scaduto, salvando i nuovi valori cifrati.
   Un errore qui significa che l'atleta deve ripetere l'autorizzazione. */
async function refreshAccessToken(ctx, athlete, provider, slot, credentials) {
  const refreshToken = secrets.open(slot.sealedRefresh || '', process.env);
  if (!refreshToken) return { error: 'token scaduto: ripeti il collegamento', needsReauth: true };
  const request = oauthBook.refreshRequest(provider, {
    refreshToken: refreshToken,
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret
  });
  if (!request.ok) return { error: request.error, needsReauth: true };
  try {
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      body: request.body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const text = await response.text().catch(function () { return ''; });
    if (!response.ok) {
      return { error: 'rinnovo del token non riuscito (HTTP ' + response.status + ')', needsReauth: true };
    }
    let payload = {};
    try { payload = JSON.parse(text || '{}'); } catch (e) { payload = {}; }
    const token = oauthBook.normalizeToken(provider, payload);
    if (!token.ok) return { error: 'il servizio non ha restituito un token valido', needsReauth: true };
    slot.sealedAccess = secrets.seal(token.accessToken, process.env);
    if (token.refreshToken) slot.sealedRefresh = secrets.seal(token.refreshToken, process.env);
    slot.expiresAt = token.expiresAt;
    await ctx.save();
    return { accessToken: token.accessToken };
  } catch (e) {
    return { error: (e && e.message) || 'fornitore non raggiungibile', needsReauth: false };
  }
}

/* Garmin Connect Personal: la chiave personale si scambia con un token di 24
   ore (nessun refresh). Il token resta cifrato: si richiede solo quando è
   scaduto, così una sincronizzazione non consuma uno scambio per volta. */
async function garminAccessToken(ctx, slot) {
  var now = Math.floor(Date.now() / 1000);
  var cached = secrets.open(slot.sealedToken || '', process.env);
  if (cached && Number(slot.tokenExpiresAt) > now + 120) return { token: cached };
  var apiKey = secrets.open(slot.sealedApiKey || '', process.env);
  if (!apiKey) return { error: 'chiave personale Garmin non leggibile: ricollegala', needsReauth: true };
  var request = oauthBook.garminTokenRequest(apiKey);
  if (!request.ok) return { error: request.error, needsReauth: true };
  try {
    var response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    var text = (await response.text()).trim();
    if (!response.ok || !text) {
      return {
        error: 'Garmin ha rifiutato la chiave (HTTP ' + response.status + '): ricopiala per intero',
        needsReauth: response.status === 401 || response.status === 403
      };
    }
    slot.sealedToken = secrets.seal(text, process.env);
    slot.tokenExpiresAt = oauthBook.garminTokenExpiry(text);
    await ctx.save();
    return { token: text };
  } catch (e) {
    return { error: (e && e.message) || 'Garmin non raggiungibile', needsReauth: false };
  }
}

/* ---------------- sincronizzazione Garmin ---------------- */
async function garminFetchJson(request) {
  const response = await fetch(request.url, {
    method: request.method || 'GET',
    headers: request.headers || {},
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const text = await response.text().catch(function () { return ''; });
  let payload = {};
  if (text) {
    try { payload = JSON.parse(text); } catch (e) { payload = {}; }
  }
  return { ok: response.ok, status: response.status, payload: payload };
}

function garminHealthDays(since, now) {
  const endMs = Date.parse(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z');
  let startMs = Date.parse(new Date(Number(since) || now).toISOString().slice(0, 10) + 'T00:00:00Z');
  const minStart = endMs - 29 * 86400000;
  if (!isFinite(startMs) || startMs < minStart) startMs = minStart;
  const days = [];
  for (let cursor = startMs; cursor <= endMs && days.length < 31; cursor += 86400000) {
    days.push(new Date(cursor).toISOString().slice(0, 10));
  }
  return days;
}

/* Body Battery, stress, idratazione e SpO2 degli ultimi giorni. Una risposta
   204/404 è un giorno senza dati, non un errore. */
async function fetchGarminHealth(accessToken, since, now) {
  const days = garminHealthDays(since, now);
  if (!days.length) return { payloads: { bodyBattery: [], stress: [], hydration: [], spo2: [], menstrualCycle: null, menstrualDay: null } };
  const startDate = days[0];
  const endDate = days[days.length - 1];
  const payloads = { bodyBattery: [], stress: [], hydration: [], spo2: [], menstrualCycle: null, menstrualDay: null };
  const rangeKinds = ['bodyBattery', 'stress', 'hydration'];
  for (let i = 0; i < rangeKinds.length; i += 1) {
    const kind = rangeKinds[i];
    const request = oauthBook.garminHealthRequest(kind, accessToken, { startDate: startDate, endDate: endDate });
    if (!request.ok) return { error: request.error, needsReauth: true };
    const result = await garminFetchJson(request);
    if (result.ok) payloads[kind] = result.payload;
    else if (result.status !== 204 && result.status !== 404) {
      const expired = result.status === 401 || result.status === 403;
      return {
        error: 'Garmin salute: HTTP ' + result.status + (expired ? ': autorizzazione scaduta o revocata' : ''),
        needsReauth: expired
      };
    }
  }
  for (let i = 0; i < days.length; i += 1) {
    const request = oauthBook.garminHealthRequest('spo2', accessToken, { date: days[i] });
    if (!request.ok) return { error: request.error, needsReauth: true };
    const result = await garminFetchJson(request);
    if (result.ok) payloads.spo2.push({ date: days[i], payload: result.payload });
    else if (result.status !== 204 && result.status !== 404) {
      const expired = result.status === 401 || result.status === 403;
      return {
        error: 'Garmin SpO2: HTTP ' + result.status + (expired ? ': autorizzazione scaduta o revocata' : ''),
        needsReauth: expired
      };
    }
  }
  /* Il ciclo mestruale c’è solo se l’atleta lo tiene tracciato in Garmin: una
     risposta mancante o un errore qui non fermano la sincronizzazione. */
  try {
    const cycleStart = new Date(Date.parse(endDate + 'T00:00:00Z') - 89 * 86400000).toISOString().slice(0, 10);
    const calendarRequest = oauthBook.garminHealthRequest('menstrualCycle', accessToken, { startDate: cycleStart, endDate: endDate });
    if (calendarRequest.ok) {
      const calendar = await garminFetchJson(calendarRequest);
      if (calendar.ok) payloads.menstrualCycle = calendar.payload;
    }
    const dayRequest = oauthBook.garminHealthRequest('menstrualDay', accessToken, { date: endDate });
    if (dayRequest.ok) {
      const dayview = await garminFetchJson(dayRequest);
      if (dayview.ok) payloads.menstrualDay = dayview.payload;
    }
  } catch (e) { /* il ciclo mestruale è un di più */ }
  return { payloads: payloads };
}

async function syncGarmin(ctx, athlete, slot, accessToken, since) {
  const now = Date.now();
  try {
    const request = oauthBook.activityRequest('garmin', {
      accessToken: accessToken,
      since: since,
      sinceDate: new Date(Number(since) || now - 30 * 86400000).toISOString().slice(0, 10)
    });
    if (!request.ok) {
      const reauth = /token/i.test(String(request.error));
      slot.error = request.error;
      slot.needsReauth = reauth;
      await ctx.save();
      return { provider: 'garmin', ok: false, error: request.error, needsReauth: reauth };
    }
    const response = await fetch(request.url, {
      method: request.method || 'GET',
      headers: request.headers || {},
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const text = await response.text().catch(function () { return ''; });
    if (!response.ok) {
      const expired = response.status === 401 || response.status === 403;
      const limited = response.status === 429;
      slot.needsReauth = expired;
      slot.error = 'HTTP ' + response.status +
        (expired ? ': autorizzazione scaduta o revocata' : (limited ? ': troppe richieste, riprova tra qualche minuto' : ''));
      await ctx.save();
      return { provider: 'garmin', ok: false, error: slot.error, needsReauth: expired, rateLimited: limited };
    }
    let payload = {};
    try { payload = JSON.parse(text || '{}'); } catch (e) { payload = {}; }
    const raw = Array.isArray(payload) ? payload : [];
    const prepared = raw.map(function (item) { return oauthBook.normalizeActivity('garmin', item); }).filter(Boolean);
    const saved = prepared.length
      ? await ctx.saveActivities(athlete, 'oauth-garmin', prepared)
      : { added: 0, total: (athlete.activities || []).length };
    const health = await fetchGarminHealth(accessToken, since, now);
    if (health.error) {
      slot.error = health.error;
      slot.needsReauth = !!health.needsReauth;
      await ctx.save();
      return { provider: 'garmin', ok: false, error: slot.error, needsReauth: !!health.needsReauth, added: saved.added || 0 };
    }
    const normalized = oauthBook.normalizeGarminHealth(health.payloads);
    let metricsImported = 0;
    let days = 0;
    if (normalized.rows.length) {
      if (!Array.isArray(athlete.metrics)) athlete.metrics = [];
      const merged = healthBook.importRows(athlete.metrics, normalized.rows, 'Garmin', { syncedAt: now });
      const cleaned = [];
      merged.metrics.forEach(function (metric) {
        if (!metric || typeof metric !== 'object') return;
        if (!metric.id) metric.id = id('hm');
        if (metric.syncedAt && !metric.at) metric.at = now;
        cleaned.push(metric);
      });
      athlete.metrics = cleaned.length > HEALTH_METRICS_CAP ? cleaned.slice(-HEALTH_METRICS_CAP) : cleaned;
      metricsImported = merged.report.imported || 0;
      days = merged.report.days || 0;
    }
    if (normalized.cycle) {
      athlete.menstrualCycle = Object.assign({}, normalized.cycle, { source: 'Garmin', syncedAt: now });
    }
    slot.lastSync = now;
    slot.error = '';
    slot.needsReauth = false;
    await ctx.save();
    ctx.audit('connections.sync', athlete.id, { provider: 'garmin', added: saved.added || 0, metrics: metricsImported });
    return {
      provider: 'garmin',
      ok: true,
      added: saved.added || 0,
      total: saved.total || 0,
      received: prepared.length,
      metrics: metricsImported,
      days: days
    };
  } catch (e) {
    slot.error = (e && e.message) || 'Garmin non raggiungibile';
    await ctx.save();
    return { provider: 'garmin', ok: false, error: slot.error };
  }
}

/* ---------------- sincronizzazione WHOOP ---------------- */
async function whoopFetchJson(request) {
  const response = await fetch(request.url, {
    method: request.method || 'GET',
    headers: request.headers || {},
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const text = await response.text().catch(function () { return ''; });
  let payload = {};
  if (text) {
    try { payload = JSON.parse(text); } catch (e) { payload = {}; }
  }
  return { ok: response.ok, status: response.status, payload: payload };
}

function whoopErrorMessage(status) {
  if (status === 401 || status === 403) return 'HTTP ' + status + ': autorizzazione WHOOP scaduta o revocata';
  if (status === 429) return 'HTTP 429: troppe richieste a WHOOP, riprova tra qualche minuto';
  return 'HTTP ' + status + ': lettura WHOOP non riuscita';
}

async function whoopCollectionPages(accessToken, kind, startIso, endIso) {
  const records = [];
  let nextToken = '';
  for (let page = 0; page < WHOOP_MAX_PAGES; page += 1) {
    const request = oauthBook.whoopCollectionRequest(kind, accessToken, {
      start: startIso,
      end: endIso,
      limit: 25,
      nextToken: nextToken
    });
    if (!request.ok) return { ok: false, error: request.error };
    const response = await whoopFetchJson(request);
    if (!response.ok) return { ok: false, status: response.status };
    const list = response.payload && Array.isArray(response.payload.records) ? response.payload.records : [];
    list.forEach(function (record) { records.push(record); });
    nextToken = response.payload && response.payload.next_token ? String(response.payload.next_token) : '';
    if (!nextToken || !list.length) break;
  }
  return { ok: true, records: records };
}

async function syncWhoop(ctx, athlete, slot, accessToken, since) {
  const now = Date.now();
  const startIso = new Date(Number(since) || now - 30 * 86400000).toISOString();
  const endIso = new Date(now).toISOString();
  try {
    if (!slot.accountName) {
      try {
        const profileRequest = oauthBook.whoopProfileRequest(accessToken);
        if (profileRequest.ok) {
          const profile = await whoopFetchJson(profileRequest);
          if (profile.ok && profile.payload) {
            const name = [profile.payload.first_name, profile.payload.last_name].filter(Boolean).join(' ').trim();
            if (name) slot.accountName = name.slice(0, 120);
            if (profile.payload.user_id !== undefined && profile.payload.user_id !== null) slot.userId = String(profile.payload.user_id);
          }
        }
      } catch (e) { /* il profilo è un di più: i dati si scaricano lo stesso */ }
    }
    const kinds = ['recovery', 'sleep', 'cycle', 'workout'];
    const payloads = { recovery: [], sleep: [], cycle: [], workout: [] };
    for (let i = 0; i < kinds.length; i += 1) {
      const kind = kinds[i];
      const result = await whoopCollectionPages(accessToken, kind, startIso, endIso);
      if (!result.ok) {
        if (result.error) {
          slot.error = result.error;
          slot.needsReauth = /token/i.test(String(result.error));
          await ctx.save();
          return { provider: 'whoop', ok: false, error: result.error, needsReauth: slot.needsReauth };
        }
        const expired = result.status === 401 || result.status === 403;
        const limited = result.status === 429;
        slot.needsReauth = expired;
        slot.error = whoopErrorMessage(result.status);
        await ctx.save();
        return { provider: 'whoop', ok: false, error: slot.error, needsReauth: expired, rateLimited: limited };
      }
      payloads[kind] = result.records;
    }
    const normalized = oauthBook.normalizeWhoopData(payloads);
    if (!Array.isArray(athlete.metrics)) athlete.metrics = [];
    const merged = normalized.rows.length
      ? healthBook.importRows(athlete.metrics, normalized.rows, 'WHOOP', { syncedAt: now })
      : { metrics: athlete.metrics, report: { imported: 0, merged: 0, skipped: 0, days: 0 } };
    const cleaned = [];
    merged.metrics.forEach(function (metric) {
      if (!metric || typeof metric !== 'object') return;
      if (!metric.id) metric.id = id('hm');
      if (metric.syncedAt && !metric.at) metric.at = now;
      cleaned.push(metric);
    });
    athlete.metrics = cleaned.length > HEALTH_METRICS_CAP ? cleaned.slice(-HEALTH_METRICS_CAP) : cleaned;
    const saved = normalized.workouts.length
      ? await ctx.saveActivities(athlete, 'oauth-whoop', normalized.workouts)
      : { added: 0, total: (athlete.activities || []).length };
    slot.lastSync = now;
    slot.error = '';
    slot.needsReauth = false;
    await ctx.save();
    ctx.audit('connections.sync', athlete.id, { provider: 'whoop', added: saved.added || 0, metrics: merged.report.imported || 0 });
    return {
      provider: 'whoop',
      ok: true,
      added: saved.added || 0,
      total: saved.total || 0,
      received: normalized.workouts.length,
      metrics: merged.report.imported || 0,
      days: merged.report.days || 0
    };
  } catch (e) {
    slot.error = (e && e.message) || 'WHOOP non raggiungibile';
    await ctx.save();
    return { provider: 'whoop', ok: false, error: slot.error };
  }
}

/* ---------------- sincronizzazione Open Health Sync ---------------- */
async function ohsFetchJson(url, apiKey) {
  const response = await fetch(url, {
    method: 'GET',
    headers: openHealthSync.authHeaders(apiKey),
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const text = await response.text().catch(function () { return ''; });
  let payload = {};
  if (text) {
    try { payload = JSON.parse(text); } catch (e) { payload = {}; }
  }
  return { ok: response.ok, status: response.status, payload: payload };
}

function openHealthSyncErrorMessage(status) {
  if (status === 401 || status === 403) return 'HTTP ' + status + ': chiave API di Open Health Sync rifiutata o senza permessi sufficienti';
  if (status === 404) return 'HTTP 404: utente Open Health Sync non trovato';
  if (status === 429) return 'HTTP 429: troppe richieste a Open Health Sync, riprova tra qualche minuto';
  if (status === 400) return 'HTTP 400: richiesta non valida per Open Health Sync';
  return 'HTTP ' + status + ': Open Health Sync non risponde correttamente';
}

async function ohsCollection(baseUrl, apiKey, path, params) {
  const records = [];
  let cursor = '';
  for (let page = 0; page < 8; page += 1) {
    const query = Object.assign({}, params || {});
    if (cursor) query.cursor = cursor;
    const response = await ohsFetchJson(openHealthSync.apiUrl(baseUrl, path, query), apiKey);
    if (!response.ok) return { ok: false, status: response.status, error: openHealthSyncErrorMessage(response.status) };
    const list = response.payload && Array.isArray(response.payload.data) ? response.payload.data : [];
    list.forEach(function (record) { records.push(record); });
    cursor = response.payload && response.payload.next_cursor ? String(response.payload.next_cursor) : '';
    if (!cursor || !list.length) break;
  }
  return { ok: true, records: records };
}

async function resolveOpenHealthSyncUser(baseUrl, apiKey, userRef, athleteId) {
  const wanted = String(userRef || '').trim();
  async function listByRef(externalRef) {
    const response = await ohsFetchJson(openHealthSync.apiUrl(baseUrl, '/v1/users', { external_ref: externalRef, limit: 1 }), apiKey);
    if (!response.ok) return { ok: false, status: response.status, error: openHealthSyncErrorMessage(response.status) };
    const first = response.payload && Array.isArray(response.payload.data) ? response.payload.data[0] : null;
    return { ok: true, user: first || null };
  }
  async function getUser(id) {
    const response = await ohsFetchJson(openHealthSync.apiUrl(baseUrl, '/v1/users/' + encodeURIComponent(id), {}), apiKey);
    if (response.ok && response.payload && typeof response.payload === 'object' && response.payload.id) return { ok: true, user: response.payload };
    if (response.status === 404) return { ok: true, user: null };
    return { ok: false, status: response.status, error: openHealthSyncErrorMessage(response.status) };
  }
  try {
    if (wanted) {
      const byRef = await listByRef(wanted);
      if (!byRef.ok) return byRef;
      if (byRef.user) return { ok: true, user: byRef.user };
      if (/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(wanted)) {
        const byId = await getUser(wanted);
        if (!byId.ok) return byId;
        if (byId.user) return { ok: true, user: byId.user };
      }
      return { ok: false, status: 404, error: 'utente Open Health Sync non trovato: controlla l’id o l’external_ref' };
    }
    const mine = await listByRef(athleteId);
    if (!mine.ok) return mine;
    if (mine.user) return { ok: true, user: mine.user };
    const list = await ohsFetchJson(openHealthSync.apiUrl(baseUrl, '/v1/users', { limit: 2 }), apiKey);
    if (!list.ok) return { ok: false, status: list.status, error: openHealthSyncErrorMessage(list.status) };
    const rows = list.payload && Array.isArray(list.payload.data) ? list.payload.data : [];
    if (rows.length === 1) return { ok: true, user: rows[0] };
    if (!rows.length) return { ok: false, status: 404, error: 'nessun utente in Open Health Sync: creane uno o indica id o external_ref' };
    return { ok: false, status: 400, error: 'ci sono più utenti in Open Health Sync: indica id o external_ref' };
  } catch (e) {
    return { ok: false, status: 502, error: 'Open Health Sync non raggiungibile: ' + ((e && e.message) || 'errore di rete') };
  }
}

async function syncOpenHealthSync(ctx, athlete, slot, apiKey, since) {
  const now = Date.now();
  try {
    if (!slot.baseUrl || !slot.userId) {
      slot.error = 'collegamento Open Health Sync incompleto: ricollega il servizio';
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: slot.error };
    }
    const base = String(slot.baseUrl);
    const userId = String(slot.userId);
    const userResponse = await ohsFetchJson(openHealthSync.apiUrl(base, '/v1/users/' + encodeURIComponent(userId), {}), apiKey);
    if (!userResponse.ok) {
      slot.error = openHealthSyncErrorMessage(userResponse.status);
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: slot.error, rateLimited: userResponse.status === 429 };
    }
    const user = userResponse.payload && typeof userResponse.payload === 'object' ? userResponse.payload : {};
    if (typeof user.timezone === 'string') slot.timezone = user.timezone;
    const consentsResponse = await ohsFetchJson(openHealthSync.apiUrl(base, '/v1/users/' + encodeURIComponent(userId) + '/consents', {}), apiKey);
    let consents = null;
    if (consentsResponse.ok) {
      consents = consentsResponse.payload;
    } else if (consentsResponse.status !== 403 && consentsResponse.status !== 404) {
      slot.error = openHealthSyncErrorMessage(consentsResponse.status);
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: slot.error, rateLimited: consentsResponse.status === 429 };
    }
    const sinceMs = Math.max(0, Number(since) || (now - 30 * 86400000));
    const startIso = new Date(sinceMs).toISOString();
    const endIso = new Date(now).toISOString();
    const dailyStart = startIso.slice(0, 10);
    const dailyEnd = new Date(now + 86400000).toISOString().slice(0, 10);
    const userPath = '/v1/users/' + encodeURIComponent(userId);
    const daily = await ohsCollection(base, apiKey, userPath + '/daily', { start: dailyStart, end: dailyEnd, view: 'merged', order: 'asc', limit: 1000 });
    if (!daily.ok) {
      slot.error = daily.error;
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: daily.error, rateLimited: daily.status === 429 };
    }
    const sleep = await ohsCollection(base, apiKey, userPath + '/sleep', { start: startIso, end: endIso, view: 'merged', order: 'asc', limit: 1000 });
    if (!sleep.ok) {
      slot.error = sleep.error;
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: sleep.error, rateLimited: sleep.status === 429 };
    }
    const workouts = await ohsCollection(base, apiKey, userPath + '/workouts', { start: startIso, end: endIso, view: 'merged', order: 'asc', limit: 1000 });
    if (!workouts.ok) {
      slot.error = workouts.error;
      await ctx.save();
      return { provider: 'openhealthsync', ok: false, error: workouts.error, rateLimited: workouts.status === 429 };
    }
    const samples = {};
    for (let i = 0; i < openHealthSync.SAMPLE_TYPES.length; i += 1) {
      const def = openHealthSync.SAMPLE_TYPES[i];
      const result = await ohsCollection(base, apiKey, userPath + '/samples', {
        type: def.type, start: startIso, end: endIso, view: 'merged', order: 'asc', limit: 1000
      });
      if (!result.ok && result.status !== 400) {
        slot.error = result.error;
        await ctx.save();
        return { provider: 'openhealthsync', ok: false, error: result.error, rateLimited: result.status === 429 };
      }
      samples[def.type] = result.ok ? result.records : [];
    }
    const normalized = openHealthSync.normalizeData({
      user: user,
      consents: consents,
      daily: daily.records,
      sleep: sleep.records,
      workouts: workouts.records,
      samples: samples
    });
    if (!Array.isArray(athlete.metrics)) athlete.metrics = [];
    const merged = normalized.rows.length
      ? healthBook.importRows(athlete.metrics, normalized.rows, openHealthSync.SOURCE_LABEL, { syncedAt: now })
      : { metrics: athlete.metrics, report: { imported: 0, merged: 0, skipped: 0, days: 0 } };
    const cleaned = [];
    merged.metrics.forEach(function (metric) {
      if (!metric || typeof metric !== 'object') return;
      if (!metric.id) metric.id = id('hm');
      if (metric.syncedAt && !metric.at) metric.at = now;
      cleaned.push(metric);
    });
    athlete.metrics = cleaned.length > HEALTH_METRICS_CAP ? cleaned.slice(-HEALTH_METRICS_CAP) : cleaned;
    const saved = normalized.workouts.length
      ? await ctx.saveActivities(athlete, 'oauth-openhealthsync', normalized.workouts)
      : { added: 0, total: (athlete.activities || []).length };
    slot.lastSync = now;
    slot.error = '';
    slot.needsReauth = false;
    await ctx.save();
    ctx.audit('connections.sync', athlete.id, { provider: 'openhealthsync', added: saved.added || 0, metrics: merged.report.imported || 0 });
    return {
      provider: 'openhealthsync',
      ok: true,
      added: saved.added || 0,
      total: saved.total || 0,
      received: normalized.workouts.length,
      metrics: merged.report.imported || 0,
      days: merged.report.days || 0
    };
  } catch (e) {
    slot.error = 'Open Health Sync non raggiungibile: ' + ((e && e.message) || 'errore di rete');
    await ctx.save();
    return { provider: 'openhealthsync', ok: false, error: slot.error };
  }
}

/* Scarica le nuove attività di un servizio e le unisce allo storico. Non lancia:
   ogni esito è descritto nel risultato, così il pannello può dire cosa è andato
   storto canale per canale. */
async function syncProvider(ctx, athlete, provider) {
  const info = oauthBook.PROVIDERS[provider];
  const slot = integrationOf(athlete, provider);
  if (!info) return { provider: provider, ok: false, error: 'servizio sconosciuto' };
  if (!slot || !slot.connected) return { provider: provider, ok: false, error: 'servizio non collegato' };
  if (needsHealthConsent(provider) && !healthConsentGranted(athlete)) {
    const label = healthLabelOf(provider);
    slot.error = 'serve il consenso ai dati di salute per importare i dati ' + label;
    await ctx.save();
    return { provider: provider, ok: false, error: slot.error, code: 'health-consent', needsReauth: false };
  }
  if (provider === 'openhealthsync') {
    const apiKey = secrets.open(slot.sealedKey || '', process.env);
    if (!apiKey) {
      slot.error = 'chiave Open Health Sync non leggibile: ricollega il servizio';
      await ctx.save();
      return { provider: provider, ok: false, error: slot.error };
    }
    const since = Number(slot.lastSync) ? Number(slot.lastSync) - 86400000 : (Date.now() - 30 * 86400000);
    return syncOpenHealthSync(ctx, athlete, slot, apiKey, since);
  }
  const credentials = appCredentials(ctx.state, provider);
  let accessToken = '';
  if (provider === 'garmin') {
    /* La chiave personale vale solo per il proprio account e non ha refresh:
       l'errore più comune è una chiave copiata a metà. */
    const token = await garminAccessToken(ctx, slot);
    if (token.error) {
      slot.needsReauth = !!token.needsReauth;
      slot.error = token.error;
      await ctx.save();
      return { provider: provider, ok: false, error: token.error, needsReauth: !!token.needsReauth };
    }
    accessToken = token.token;
  } else {
    accessToken = secrets.open(slot.sealedAccess || '', process.env);
    if (!accessToken) {
      slot.needsReauth = true;
      slot.error = 'token non leggibile: ripeti il collegamento';
      await ctx.save();
      return { provider: provider, ok: false, error: slot.error, needsReauth: true };
    }
    if (oauthBook.needsRefresh({ expiresAt: slot.expiresAt }) && slot.sealedRefresh) {
      const refreshed = await refreshAccessToken(ctx, athlete, provider, slot, credentials);
      if (refreshed.error) {
        slot.needsReauth = true;
        slot.error = refreshed.error;
        await ctx.save();
        return { provider: provider, ok: false, error: refreshed.error, needsReauth: true };
      }
      accessToken = refreshed.accessToken;
    }
  }
  /* Si riprendono gli ultimi 30 giorni la prima volta, poi dall'ultima
     sincronizzazione meno un giorno di margine per i fusi. */
  const since = Number(slot.lastSync) ? Number(slot.lastSync) - 86400000 : (Date.now() - 30 * 86400000);
  if (provider === 'garmin') return syncGarmin(ctx, athlete, slot, accessToken, since);
  if (provider === 'whoop') return syncWhoop(ctx, athlete, slot, accessToken, since);
  const request = oauthBook.activityRequest(provider, {
    accessToken: accessToken,
    since: since,
    /* COROS vuole le date in chiaro (AAAA-MM-GG), non un istante. */
    sinceDate: new Date(since).toISOString().slice(0, 10),
    userId: slot.userId,
    subscriptionKey: credentials.subscriptionKey || ''
  });
  if (!request.ok) {
    /* Un problema di configurazione (per esempio l'identificativo Polar
       mancante) non è un'autorizzazione scaduta: segnalarlo come tale
       porterebbe l'atleta a ripetere un collegamento inutile. */
    const reauth = /token/i.test(String(request.error));
    slot.error = request.error;
    slot.needsReauth = reauth;
    await ctx.save();
    return { provider: provider, ok: false, error: request.error, needsReauth: reauth };
  }
  try {
    const response = await fetch(request.url, {
      method: request.method || 'GET',
      headers: request.headers || {},
      body: request.body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    const text = await response.text().catch(function () { return ''; });
    if (!response.ok) {
      const expired = response.status === 401 || response.status === 403;
      const limited = response.status === 429;
      slot.needsReauth = expired;
      slot.error = 'HTTP ' + response.status +
        (expired ? ': autorizzazione scaduta o revocata' : (limited ? ': troppe richieste, riprova tra qualche minuto' : ''));
      await ctx.save();
      return { provider: provider, ok: false, error: slot.error, needsReauth: expired, rateLimited: limited };
    }
    let payload = {};
    try { payload = JSON.parse(text || '{}'); } catch (e) { payload = {}; }
    const list = provider === 'polar'
      ? (Array.isArray(payload) ? payload : (Array.isArray(payload.exercises) ? payload.exercises : []))
      : (provider === 'coros'
        ? (Array.isArray(payload) ? payload : (Array.isArray(payload.data) ? payload.data : (Array.isArray(payload.activities) ? payload.activities : [])))
        : payload);
    const raw = Array.isArray(list) ? list : [];
    const prepared = raw.map(function (item) { return oauthBook.normalizeActivity(provider, item); }).filter(Boolean);
    const saved = prepared.length
      ? await ctx.saveActivities(athlete, 'oauth-' + provider, prepared)
      : { added: 0, total: (athlete.activities || []).length };
    slot.lastSync = Date.now();
    slot.error = '';
    slot.needsReauth = false;
    await ctx.save();
    ctx.audit('connections.sync', athlete.id, { provider: provider, added: saved.added || 0 });
    return {
      provider: provider,
      ok: true,
      added: saved.added || 0,
      total: saved.total || 0,
      received: prepared.length
    };
  } catch (e) {
    slot.error = (e && e.message) || 'servizio non raggiungibile';
    await ctx.save();
    return { provider: provider, ok: false, error: slot.error };
  }
}

/* ---------------- rotte autenticate ---------------- */
async function handle(ctx) {
  const state = ctx.state;
  const path = ctx.pathname;
  if (path.indexOf('/api/connections') !== 0 && path.indexOf('/api/nutrition') !== 0 &&
      path !== '/api/me/export' && path !== '/api/me/erasure' && path !== '/api/admin/providers') {
    return false;
  }

  const athlete = athleteOf(ctx, ctx.params.get('athleteId'));

  if (path === '/api/connections' && ctx.req.method === 'GET') {
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    return ctx.json(ctx.res, 200, {
      providers: listFor(ctx, athlete),
      encryption: secrets.status(process.env),
      consentText: CONSENT_TEXT,
      consentVersion: CONSENT_VERSION
    });
  }

  /* Catalogo delle integrazioni pronte per lo staff: dice quali sono già
     configurate sul server, quali vanno configurate una volta e quali
     chiedono una chiave personale dell'atleta. Nessun segreto esce. */
  if (path === '/api/connections/catalog' && ctx.req.method === 'GET') {
    if (ctx.role === 'atleta') return ctx.json(ctx.res, 403, { error: 'catalogo riservato allo staff' });
    const intervalsRow = {
      key: 'intervals', kind: 'training', label: 'Intervals.icu', flow: 'key', scope: '',
      envKeys: [], console: 'https://intervals.icu/settings',
      cost: 'gratuito (API key personale)',
      note: 'Raccoglie Polar, COROS, Wahoo e Zwift e riceve le sedute pianificate dal calendario: l’atleta inserisce la propria API key una volta.',
      ready: true, shared: false, requiresKey: true
    };
    const rows = [intervalsRow].concat(oauthBook.providerList().filter(function (p) { return p.key !== 'openrouter'; }).map(function (p) {
      let ready = true;
      let shared = false;
      if (p.key === 'openhealthsync') {
        shared = openHealthSyncShared(state).ok;
        ready = shared;
      } else if (p.flow === 'oauth2' || p.flow === 'oauth1' || p.flow === 'oauth2-pkce') {
        ready = appCredentials(state, p.key).ok;
      }
      return Object.assign({}, p, {
        ready: ready,
        shared: shared,
        requiresKey: p.flow === 'key' && !(p.key === 'openhealthsync' && shared)
      });
    }));
    return ctx.json(ctx.res, 200, { providers: rows });
  }

  if (path === '/api/connections/consent' && ctx.req.method === 'GET') {
    const provider = String(ctx.params.get('provider') || '');
    const info = oauthBook.PROVIDERS[provider];
    if (!info) return ctx.json(ctx.res, 404, { error: 'servizio sconosciuto' });
    const needsHealth = needsHealthConsent(provider);
    return ctx.json(ctx.res, 200, {
      provider: provider,
      label: info.label,
      kind: info.kind,
      scope: info.scope || '',
      text: CONSENT_TEXT[info.kind] || '',
      version: CONSENT_VERSION,
      healthConsent: needsHealth,
      healthConsentText: healthTextOf(provider)
    });
  }

  if (path === '/api/connections/authorize' && ctx.req.method === 'POST') {
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role !== 'atleta' || athlete.id !== ctx.selfId) {
      return ctx.json(ctx.res, 403, { error: 'il collegamento e il consenso li dichiara solo l’atleta dal proprio profilo', code: 'athlete-consent-required' });
    }
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const provider = String(body.provider || '');
    const info = oauthBook.PROVIDERS[provider];
    if (!info) return ctx.json(ctx.res, 404, { error: 'servizio sconosciuto' });
    if (body.consent !== true) {
      return ctx.json(ctx.res, 400, { error: 'serve il consenso esplicito prima di collegare il servizio', consentText: CONSENT_TEXT[info.kind] || '' });
    }
    if (needsHealthConsent(provider) && !healthConsentGranted(athlete)) {
      return ctx.json(ctx.res, 409, {
        error: 'serve il consenso ai dati di salute prima di collegare ' + healthLabelOf(provider),
        code: 'health-consent'
      });
    }
    if (!secrets.available()) {
      return ctx.json(ctx.res, 503, { error: 'FC_SECRET_KEY non impostata: senza chiave i token non si possono salvare in modo sicuro. Chiedi all’amministratore di configurarla.' });
    }
    const credentials = appCredentials(state, provider);
    if (!credentials.ok && info.flow !== 'webhook' && provider !== 'openhealthsync') {
      return ctx.json(ctx.res, 503, {
        error: 'Servizio non configurato: ' + (info.note || '') ,
        missing: credentials.missing || info.envKeys,
        console: info.console
      });
    }

    /* Open Health Sync: con l'istanza condivisa basta il consenso; altrimenti
       l'atleta indica la propria istanza, la chiave API e (facoltativamente)
       l'utente OHS. Si verifica subito che l'utente esista, poi si conservano
       chiave e segreto del webhook cifrati. */
    if (provider === 'openhealthsync') {
      const shared = openHealthSyncShared(state);
      const ownUrl = String((body.baseUrl !== undefined ? body.baseUrl : body.url) || '').trim();
      const ownKey = String(body.apiKey || '').trim();
      const useShared = !ownUrl && !ownKey && shared.ok;
      const config = openHealthSync.cleanConfig({
        baseUrl: useShared ? shared.baseUrl : (body.baseUrl !== undefined ? body.baseUrl : body.url),
        apiKey: useShared ? shared.apiKey : body.apiKey,
        user: body.user !== undefined ? body.user : (body.userRef !== undefined ? body.userRef : body.externalRef),
        webhookSecret: body.webhookSecret
      });
      if (!config.ok) {
        if (!ownUrl && !ownKey && !shared.ok) {
          return ctx.json(ctx.res, 400, { error: 'Open Health Sync non è configurato sul server: indica indirizzo e chiave API oppure chiedi all’amministratore di impostare l’istanza condivisa' });
        }
        return ctx.json(ctx.res, 400, { error: config.error });
      }
      const found = await resolveOpenHealthSyncUser(config.baseUrl, config.apiKey, config.userRef, athlete.id);
      if (!found.ok) return ctx.json(ctx.res, found.status || 502, { error: found.error });
      const user = found.user && typeof found.user === 'object' ? found.user : {};
      const previous = integrationOf(athlete, 'openhealthsync') || {};
      const previousBase = String(previous.baseUrl || '');
      const slot = ensureIntegration(athlete, 'openhealthsync');
      slot.connected = true;
      slot.connectedAt = Date.now();
      slot.baseUrl = config.baseUrl;
      slot.shared = useShared;
      slot.sealedKey = secrets.seal(config.apiKey, process.env);
      slot.userId = String(user.id || '');
      slot.externalRef = String(user.external_ref || '');
      slot.accountName = String(slot.externalRef || slot.userId || '').slice(0, 120);
      slot.timezone = typeof user.timezone === 'string' ? user.timezone : '';
      slot.lastSync = previousBase === config.baseUrl ? Number(previous.lastSync) || 0 : 0;
      slot.error = '';
      slot.needsReauth = false;
      if (previousBase && previousBase !== config.baseUrl) {
        delete slot.sealedWebhookSecret;
        slot.webhookEnabled = false;
        delete slot.webhookId;
        delete slot.webhookSeen;
      }
      if (config.webhookSecret) {
        slot.sealedWebhookSecret = secrets.seal(config.webhookSecret, process.env);
        slot.webhookEnabled = true;
      }
      (athlete.consents = athlete.consents || []).push(consentRow(ctx, athlete, provider));
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('connections.connected', athlete.id, { provider: provider });
      return ctx.json(ctx.res, 200, {
        ok: true,
        connected: true,
        account: slot.accountName,
        userId: slot.userId,
        webhookUrl: openHealthSync.webhookUrl(ctx.origin, athlete.id)
      });
    }

    const redirectBase = (ctx.origin || '') + '/api/connections/callback';
    pending.forEach(function (row, key) {
      if (Date.now() - row.createdAt > STATE_TTL_MS) pending.delete(key);
    });
    if (pending.size > 500) pending.clear();
    const oauthState = oauthBook.randomState(provider === 'whoop' ? 8 : 32);
    pending.set(oauthState, { provider: provider, athleteId: athlete.id, createdAt: Date.now() });

    /* Garmin Connect Personal: la chiave la crea l'atleta nel proprio account
       e vale solo per lui. Si valida subito con uno scambio: se Garmin la
       rifiuta non si salva niente, così il pannello non mostra un
       collegamento che non funziona. */
    if (info.flow === 'key' && provider === 'garmin') {
      const apiKey = String(body.apiKey || '').trim();
      if (!apiKey) {
        return ctx.json(ctx.res, 400, { error: 'incolla la chiave personale che trovi in Garmin Connect → Impostazioni → API personale' });
      }
      const request = oauthBook.garminTokenRequest(apiKey);
      if (!request.ok) return ctx.json(ctx.res, 400, { error: request.error });
      let tokenText = '';
      try {
        const response = await fetch(request.url, {
          method: request.method,
          headers: request.headers,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
        tokenText = (await response.text()).trim();
        if (!response.ok || !tokenText) {
          return ctx.json(ctx.res, response.status === 401 || response.status === 403 ? 401 : 502, {
            error: 'Garmin ha rifiutato la chiave (HTTP ' + response.status + '): ricopiala per intero, non scade e non si può vedere dopo'
          });
        }
      } catch (e) {
        return ctx.json(ctx.res, 502, { error: (e && e.message) || 'Garmin non raggiungibile' });
      }
      const slot = ensureIntegration(athlete, provider);
      slot.connected = true;
      slot.connectedAt = Date.now();
      slot.sealedApiKey = secrets.seal(apiKey, process.env);
      slot.sealedToken = secrets.seal(tokenText, process.env);
      slot.tokenExpiresAt = oauthBook.garminTokenExpiry(tokenText);
      slot.error = '';
      slot.needsReauth = false;
      (athlete.consents = athlete.consents || []).push(consentRow(ctx, athlete, provider));
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('connections.connected', athlete.id, { provider: provider });
      return ctx.json(ctx.res, 200, { ok: true, connected: true, expiresAt: slot.tokenExpiresAt });
    }

    if (info.flow === 'oauth2') {
      const built = oauthBook.authorizeUrl(provider, {
        clientId: credentials.clientId,
        redirectUri: redirectBase + '?provider=' + provider,
        state: oauthState
      });
      if (!built.ok) return ctx.json(ctx.res, 400, { error: built.error });
      ctx.audit('connections.authorize', athlete.id, { provider: provider });
      return ctx.json(ctx.res, 200, { ok: true, url: built.url });
    }

    if (info.flow === 'oauth1') {
      const request = oauthBook.requestTokenRequest(provider, {
        consumerKey: credentials.consumerKey,
        consumerSecret: credentials.consumerSecret,
        callbackUrl: redirectBase + '?provider=' + provider
      });
      if (!request.ok) return ctx.json(ctx.res, 400, { error: request.error });
      const response = await postForm(request.url, request.headers, request.body);
      if (!response.ok) return ctx.json(ctx.res, 502, { error: 'richiesta del token non riuscita (HTTP ' + response.status + ')' });
      const params = new URLSearchParams(response.text || '');
      const token = params.get('oauth_token') || '';
      const tokenSecret = params.get('oauth_token_secret') || '';
      if (!token) return ctx.json(ctx.res, 502, { error: 'il servizio non ha restituito un token di richiesta' });
      athlete.oauth1 = athlete.oauth1 || {};
      athlete.oauth1[provider] = secrets.seal(tokenSecret, process.env);
      state.updatedAt = Date.now();
      await ctx.save();
      return ctx.json(ctx.res, 200, { ok: true, url: oauthBook.oauth1AuthorizeUrl(provider, token) });
    }

    if (info.flow === 'webhook') {
      const url = String(body.webhookUrl || '').trim();
      if (!outbound.isAllowedSlackWebhookUrl(url)) {
        return ctx.json(ctx.res, 400, { error: 'incolla l’indirizzo del webhook di Slack (comincia con https://hooks.slack.com/)' });
      }
      const slot = ensureIntegration(athlete, provider);
      slot.connected = true;
      slot.connectedAt = Date.now();
      slot.sealedWebhook = secrets.seal(url, process.env);
      slot.error = '';
      (athlete.consents = athlete.consents || []).push(consentRow(ctx, athlete, provider));
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('connections.connected', athlete.id, { provider: provider });
      return ctx.json(ctx.res, 200, { ok: true, connected: true });
    }

    return ctx.json(ctx.res, 400, { error: 'flusso non previsto' });
  }

  /* Webhook firmato di Open Health Sync: si registra l'endpoint sull'istanza
     dell'atleta (quando la chiave ha il permesso webhooks:write) oppure si
     salva il segreto whsec_… che l'atleta ha copiato dalla propria istanza. */
  if (path === '/api/connections/openhealthsync/webhook' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const target = athlete || athleteOf(ctx, body.athleteId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!canOperateConnection(ctx, target)) return ctx.json(ctx.res, 403, { error: 'configurazione del webhook non consentita per questo atleta', code: 'connection-owner-required' });
    const slot = integrationOf(target, 'openhealthsync');
    if (!slot || !slot.connected) return ctx.json(ctx.res, 404, { error: 'Open Health Sync non collegato' });
    const webhookUrl = openHealthSync.webhookUrl(ctx.origin, target.id);
    const mode = String(body.mode || (body.secret ? 'secret' : 'register'));
    if (mode === 'secret') {
      const parsed = openHealthSync.normalizeWebhookSecret(body.secret);
      if (!parsed.ok) return ctx.json(ctx.res, 400, { error: parsed.error });
      slot.sealedWebhookSecret = secrets.seal(parsed.secret, process.env);
      slot.webhookEnabled = true;
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('connections.webhook', target.id, { provider: 'openhealthsync', mode: 'secret' });
      return ctx.json(ctx.res, 200, { ok: true, webhookUrl: webhookUrl, registered: false });
    }
    if (mode === 'register') {
      const apiKey = secrets.open(slot.sealedKey || '', process.env);
      if (!apiKey) return ctx.json(ctx.res, 409, { error: 'chiave Open Health Sync non leggibile: ricollega il servizio' });
      if (!/^https?:\/\//.test(String(ctx.origin || ''))) return ctx.json(ctx.res, 400, { error: 'indirizzo pubblico non disponibile per registrare il webhook' });
      let response;
      try {
        response = await fetch(openHealthSync.apiUrl(slot.baseUrl, '/v1/webhooks', {}), {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json' }, openHealthSync.authHeaders(apiKey)),
          body: JSON.stringify({ url: webhookUrl, event_types: openHealthSync.WEBHOOK_EVENT_TYPES, description: 'Fuel Coach' }),
          redirect: 'error',
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
      } catch (e) {
        return ctx.json(ctx.res, 502, { error: 'Open Health Sync non raggiungibile: ' + ((e && e.message) || 'errore di rete') });
      }
      const text = await response.text().catch(function () { return ''; });
      let payload = {};
      if (text) {
        try { payload = JSON.parse(text); } catch (e) { payload = {}; }
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          return ctx.json(ctx.res, response.status, { error: 'Open Health Sync ha rifiutato la chiave o manca il permesso webhooks:write: puoi incollare il segreto whsec_… a mano' });
        }
        return ctx.json(ctx.res, 502, { error: 'registrazione del webhook non riuscita (HTTP ' + response.status + ')' });
      }
      const secret = openHealthSync.normalizeWebhookSecret(payload.secret);
      if (!secret.ok) return ctx.json(ctx.res, 502, { error: 'Open Health Sync non ha restituito il segreto del webhook' });
      slot.sealedWebhookSecret = secrets.seal(secret.secret, process.env);
      slot.webhookEnabled = true;
      slot.webhookId = String(payload.id || '');
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('connections.webhook', target.id, { provider: 'openhealthsync', mode: 'register' });
      return ctx.json(ctx.res, 200, { ok: true, webhookUrl: webhookUrl, registered: true, id: slot.webhookId });
    }
    return ctx.json(ctx.res, 400, { error: 'modalità del webhook non valida' });
  }

  if (path === '/api/connections/sync' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const target = athlete || athleteOf(ctx, body.athleteId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!canOperateConnection(ctx, target)) return ctx.json(ctx.res, 403, { error: 'sincronizzazione non consentita per questo atleta', code: 'connection-owner-required' });
    /* Senza un servizio indicato si sincronizzano tutti quelli collegati: i
       servizi non collegati non sono un errore, si saltano. */
    const wanted = body.provider
      ? [String(body.provider)]
      : oauthBook.TRAINING.filter(function (key) {
        const slot = target.integrations && target.integrations[key];
        return !!(slot && slot.connected);
      });
    if (!wanted.length) {
      return ctx.json(ctx.res, 200, {
        ok: true,
        results: [],
        syncedAt: Date.now(),
        updated: 0,
        message: 'nessun servizio di allenamento collegato'
      });
    }
    const results = [];
    for (let i = 0; i < wanted.length; i += 1) {
      const provider = wanted[i];
      const info = oauthBook.PROVIDERS[provider];
      if (!info || info.kind !== 'training') {
        results.push({ provider: provider, ok: false, error: 'non è un servizio di allenamento' });
        continue;
      }
      results.push(await syncProvider(ctx, target, provider));
    }
    const touched = results.filter(function (row) { return row.ok && row.added; }).length;
    return ctx.json(ctx.res, 200, {
      ok: results.every(function (row) { return row.ok; }),
      results: results,
      syncedAt: Date.now(),
      updated: touched
    });
  }

  if (path === '/api/connections/revoke' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova poco dopo' });
    const body = (await ctx.body(ctx.req)) || {};
    /* Il pannello manda l'atleta nel corpo: senza questo ripiego il coach non
       potrebbe revocare il collegamento di un atleta. */
    const target = athlete || athleteOf(ctx, body.athleteId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!canOperateConnection(ctx, target)) return ctx.json(ctx.res, 403, { error: 'revoca non consentita per questo atleta', code: 'connection-owner-required' });
    const provider = String(body.provider || '');
    const slot = integrationOf(target, provider);
    if (!slot) return ctx.json(ctx.res, 404, { error: 'servizio non collegato' });
    const credentials = appCredentials(state, provider);
    const accessToken = secrets.open(slot.sealedAccess || slot.accessToken || '', process.env);
    try {
      const revoke = oauthBook.revokeRequest(provider, {
        accessToken: accessToken,
        consumerKey: credentials.consumerKey,
        consumerSecret: credentials.consumerSecret,
        tokenSecret: secrets.open(slot.sealedSecret || '', process.env)
      });
      if (revoke.ok && revoke.url) {
        if (provider === 'strava' || provider === 'whoop') await postForm(revoke.url, revoke.headers, revoke.body, revoke.method);
      }
      if (provider === 'openhealthsync' && slot.webhookId && slot.baseUrl) {
        const ohsKey = secrets.open(slot.sealedKey || '', process.env);
        if (ohsKey) {
          try {
            await fetch(openHealthSync.apiUrl(slot.baseUrl, '/v1/webhooks/' + encodeURIComponent(slot.webhookId), {}), {
              method: 'DELETE',
              headers: openHealthSync.authHeaders(ohsKey),
              redirect: 'error',
              signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            });
          } catch (e) { /* la rimozione del webhook su OHS è un di più */ }
        }
      }
    } catch (e) { /* la revoca lato fornitore è un di più: il token si cancella comunque */ }
    delete target.integrations[provider];
    if (target.oauth1) delete target.oauth1[provider];
    target.consents = target.consents || [];
    target.consents.push({ provider: provider, at: Date.now(), version: CONSENT_VERSION, by: ctx.role === 'atleta' ? 'atleta:' + target.id : ctx.role, actorRole: ctx.role, method: 'revoked', revoked: true });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('connections.revoked', target.id, { provider: provider, actorRole: ctx.role });
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* Chiavi personali dei servizi nutrizionali: mai restituite al browser. */
  if (path === '/api/nutrition/keys' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const target = athlete || athleteOf(ctx, body.athleteId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (ctx.role !== 'atleta' || target.id !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'le chiavi personali le inserisce solo l’atleta', code: 'athlete-consent-required' });
    const provider = String(body.provider || '');
    const info = oauthBook.PROVIDERS[provider];
    if (!info || info.kind !== 'nutrition') return ctx.json(ctx.res, 404, { error: 'servizio nutrizionale sconosciuto' });
    if (!secrets.available()) return ctx.json(ctx.res, 503, { error: 'FC_SECRET_KEY non impostata: le chiavi non possono essere salvate in modo sicuro' });
    const appId = String(body.appId || '').trim();
    const appKey = String(body.appKey || '').trim();
    if (!appId || !appKey) return ctx.json(ctx.res, 400, { error: 'servono sia l’identificativo sia la chiave del servizio' });
    target.nutrition = target.nutrition || {};
    target.nutrition[provider] = {
      sealed: secrets.seal(JSON.stringify({ appId: appId, appKey: appKey }), process.env),
      hint: secrets.mask(appKey),
      updatedAt: Date.now()
    };
    target.consents = target.consents || [];
    if (!target.consents.some(function (c) { return c.provider === provider; })) {
      target.consents.push(consentRow(ctx, target, provider));
    }
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('nutrition.keys', target.id, { provider: provider });
    return ctx.json(ctx.res, 200, { ok: true, hint: secrets.mask(appKey) });
  }

  if (path === '/api/nutrition/keys' && ctx.req.method === 'DELETE') {
    const body = (await ctx.body(ctx.req)) || {};
    const target = athlete || athleteOf(ctx, body.athleteId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!canOperateConnection(ctx, target)) return ctx.json(ctx.res, 403, { error: 'rimozione chiave non consentita per questo atleta', code: 'connection-owner-required' });
    const provider = String(body.provider || '');
    if (target.nutrition) delete target.nutrition[provider];
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('nutrition.keys.revoked', target.id, { provider: provider, actorRole: ctx.role });
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* Ricerca online con le chiavi dell'atleta: la chiave non lascia il server. */
  if (path === '/api/nutrition/search' && ctx.req.method === 'GET') {
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if (!canOperateConnection(ctx, athlete)) {
      return ctx.json(ctx.res, 403, { error: 'le chiavi personali le usa solo l’atleta, l’amministratore o il coach proprietario', code: 'connection-owner-required' });
    }
    const provider = String(ctx.params.get('provider') || '');
    const query = String(ctx.params.get('q') || '').trim();
    const stored = athlete.nutrition && athlete.nutrition[provider];
    if (!stored || !stored.sealed) return ctx.json(ctx.res, 400, { error: 'collega prima il servizio dal profilo' });
    const raw = secrets.open(stored.sealed, process.env);
    if (!raw) return ctx.json(ctx.res, 503, { error: 'chiave non leggibile: reinseriscila dal profilo' });
    let keys = {};
    try { keys = JSON.parse(raw); } catch (e) { keys = {}; }
    const request = oauthBook.nutritionSearch(provider, { query: query, appId: keys.appId, appKey: keys.appKey });
    if (!request.ok) return ctx.json(ctx.res, 400, { error: request.error });
    try {
      const response = await fetch(request.url, {
        method: request.method,
        headers: request.headers,
        body: request.body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
      const text = await response.text().catch(function () { return ''; });
      if (!response.ok) return ctx.json(ctx.res, 502, { error: 'ricerca non riuscita (HTTP ' + response.status + ')' });
      let payload = {};
      try { payload = JSON.parse(text || '{}'); } catch (e) { payload = {}; }
      return ctx.json(ctx.res, 200, { provider: provider, foods: oauthBook.normalizeFoods(provider, payload) });
    } catch (e) {
      return ctx.json(ctx.res, 502, { error: (e && e.message) || 'servizio non raggiungibile' });
    }
  }

  /* Credenziali dei provider inserite dall'amministratore (cifrate). Per Open
     Health Sync si salva l'istanza condivisa: indirizzo e chiave API. */
  if (path === '/api/admin/providers' && ctx.req.method === 'POST') {
    if (ctx.role !== 'admin') return ctx.json(ctx.res, 403, { error: 'riservato all’amministratore' });
    if (!secrets.available()) return ctx.json(ctx.res, 503, { error: 'FC_SECRET_KEY non impostata: imposta la chiave prima di salvare credenziali' });
    const body = (await ctx.body(ctx.req)) || {};
    const provider = String(body.provider || '');
    if (!oauthBook.PROVIDERS[provider]) return ctx.json(ctx.res, 404, { error: 'servizio sconosciuto' });
    if (provider === 'openhealthsync') {
      const config = openHealthSync.cleanConfig({ baseUrl: body.baseUrl, apiKey: body.apiKey });
      if (!config.ok) return ctx.json(ctx.res, 400, { error: config.error });
      state.providers = state.providers || {};
      state.providers[provider] = {
        sealed: secrets.seal(JSON.stringify({
          baseUrl: config.baseUrl, apiKey: config.apiKey,
          clientId: config.baseUrl, clientSecret: config.apiKey
        }), process.env),
        updatedAt: Date.now(),
        hint: secrets.mask(config.apiKey)
      };
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      ctx.audit('providers.credentials', provider, {});
      return ctx.json(ctx.res, 200, { ok: true, shared: true, baseUrl: config.baseUrl });
    }
    const clientId = String(body.clientId || '').trim();
    const clientSecret = String(body.clientSecret || '').trim();
    const subscriptionKey = String(body.subscriptionKey || '').trim();
    if (!clientId || !clientSecret) return ctx.json(ctx.res, 400, { error: 'servono identificativo e segreto dell’applicazione' });
    state.providers = state.providers || {};
    const storedSecret = { clientId: clientId, clientSecret: clientSecret };
    if (subscriptionKey) storedSecret.subscriptionKey = subscriptionKey;
    state.providers[provider] = {
      sealed: secrets.seal(JSON.stringify(storedSecret), process.env),
      updatedAt: Date.now(),
      hint: secrets.mask(clientSecret)
    };
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('providers.credentials', provider, {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  if (path === '/api/admin/providers' && ctx.req.method === 'GET') {
    if (ctx.role !== 'admin') return ctx.json(ctx.res, 403, { error: 'riservato all’amministratore' });
    return ctx.json(ctx.res, 200, {
      providers: oauthBook.providerList().map(function (p) {
        const fromEnv = oauthBook.credentials(p.key, process.env);
        const stored = state.providers && state.providers[p.key];
        const row = Object.assign({}, p, {
          fromEnv: fromEnv.ok,
          fromAdmin: !!(stored && stored.sealed),
          hint: stored ? stored.hint : '',
          missing: fromEnv.missing || []
        });
        if (p.key === 'openhealthsync') {
          const shared = openHealthSyncShared(state);
          row.shared = shared.ok;
          row.sharedBaseUrl = shared.ok ? shared.baseUrl : '';
          row.sharedSource = shared.ok ? shared.source : '';
        }
        return row;
      }),
      encryption: secrets.status(process.env)
    });
  }

  /* ---------------- portabilità e oblio ---------------- */
  if (path === '/api/me/export' && ctx.req.method === 'GET') {
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    if ((ctx.role === 'atleta' && athlete.id !== ctx.selfId) || (ctx.role !== 'atleta' && ctx.role !== 'admin')) return ctx.json(ctx.res, 403, { error: 'puoi esportare solo i tuoi dati' });
    ctx.audit('me.export', athlete.id, {});
    const strip = function (value) {
      if (Array.isArray(value)) return value.map(strip);
      if (!value || typeof value !== 'object') return value;
      const out = {};
      Object.keys(value).forEach(function (key) {
        if (/sealed|token|secret|hash|password|linkCode|oauthVerifier|webhookUrl/i.test(key)) return;
        if (/^(apiKey|appKey|oauth1)$/i.test(key)) return;
        out[key] = strip(value[key]);
      });
      return out;
    };
    const copy = strip(JSON.parse(JSON.stringify(athlete)));
    return ctx.json(ctx.res, 200, {
      exportedAt: new Date().toISOString(),
      format: 'fuel-coach-v1',
      athlete: copy
    });
  }

  if (path === '/api/me/erasure' && ctx.req.method === 'POST') {
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'la cancellazione la richiede l’atleta dal proprio profilo' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    if (String(body.confirm || '') !== 'CANCELLA') {
      return ctx.json(ctx.res, 400, { error: 'per confermare scrivi CANCELLA nel campo di conferma' });
    }
    const target = athleteOf(ctx, ctx.selfId);
    if (!target) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    const attachmentsList = Array.isArray(target.attachments) ? target.attachments.slice() : [];
    const beforeErase = JSON.parse(JSON.stringify(state));
    const beforeSessions = ctx.snapshotSessions();
    const deletion = require('../attachment-deletes');
    deletion.enqueue(state, attachmentsList);
    const providers = Object.keys(target.integrations || {});
    providers.forEach(function (provider) {
      const slot = target.integrations[provider];
      if (slot && slot.sealedAccess) {
        try {
          const revoke = oauthBook.revokeRequest(provider, {
            accessToken: secrets.open(slot.sealedAccess, process.env)
          });
          if (revoke.ok && revoke.url) void postForm(revoke.url, revoke.headers, revoke.body, revoke.method).catch(function () {});
        } catch (e) { /* niente da fare: si cancella comunque */ }
      }
    });
    state.athletes = state.athletes.filter(function (a) { return a.id !== target.id; });
    if (state.auth) delete state.auth[target.id];
    state.invites = (state.invites || []).filter(function (inv) { return inv.athleteId !== target.id; });
    /* Le richieste di assistenza dell’atleta spariscono con lui. */
    require('../support.js').removeForAthlete(state, target.id);
    /* Gli accessi per assistenti e le richieste in attesa seguono l'atleta:
       senza, un token cancellato potrebbe ancora leggere dopo la cancellazione. */
    state.assistantAccesses = (state.assistantAccesses || []).filter(function (row) { return !row || row.athleteId !== target.id; });
    state.assistantRequests = (state.assistantRequests || []).filter(function (row) { return !row || row.athleteId !== target.id; });
    if (state.calendar && Array.isArray(state.calendar.events)) {
      state.calendar.events = state.calendar.events.filter(function (event) {
        if (!Array.isArray(event.athleteIds) || !event.athleteIds.length) return true;
        return event.athleteIds.indexOf(target.id) < 0;
      });
    }
    state.notifications = (state.notifications || []).filter(function (n) { return n.to !== target.id; });
    ctx.revokeSessions(target.id);
    /* La cancellazione non deve poter essere annullata da un ripristino: la
       pietra tombale resta nell'archivio e i ripristini la rispettano. Non
       contiene dati sanitari, solo l'identificativo e la data. */
    const privacyBook = require('../privacy.js');
    privacyBook.recordTombstone(state, target.id, { by: 'atleta' });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) { Object.keys(state).forEach(key => delete state[key]); Object.assign(state, beforeErase); ctx.restoreSessions(beforeSessions); return ctx.json(ctx.res, 503, { error: 'cancellazione non completata: riprova' }); }
    const pendingDeletes = await deletion.drain(state, ctx.save);
    ctx.audit('me.erasure', target.id, { providers: providers.length });
    return ctx.json(ctx.res, 200, {
      ok: true,
      removed: { providers: providers.length, attachments: attachmentsList.length },
      pendingDeletes,
      note: 'Per i servizi esterni la revoca è stata chiesta dove il fornitore la espone; i dati già consegnati a Garmin o Strava restano nel loro account, che l’atleta può gestire dai loro siti.'
    });
  }

  return false;
}

module.exports = {
  handle,
  publicHandle,
  CONSENT_TEXT,
  CONSENT_VERSION,
  appCredentials,
  statusOf,
  canOperateConnection,
  listFor,
  syncProvider,
  refreshAccessToken,
  garminAccessToken
};
