'use strict';

/* Connessioni ai servizi esterni: OAuth 2.0 e OAuth 1.0a, più i connettori a
   chiave (Edamam, Nutritionix) e il webhook Slack.
   Qui si costruiscono soltanto le richieste: chi le esegue è il server, che
   salva i token cifrati con secrets.js. Nessuna funzione fa rete, così le
   firme e gli indirizzi si provano senza credenziali e senza connessione. */

const crypto = require('crypto');

const TRAINING = ['strava', 'garmin', 'polar', 'coros', 'suunto', 'whoop', 'openhealthsync'];
const NUTRITION = ['fatsecret', 'edamam', 'nutritionix'];
const MESSAGING = ['slack'];

const PROVIDERS = {
  strava: {
    key: 'strava',
    kind: 'training',
    label: 'Strava',
    flow: 'oauth2',
    authorizeUrl: 'https://www.strava.com/oauth/authorize',
    tokenUrl: 'https://www.strava.com/oauth/token',
    revokeUrl: 'https://www.strava.com/oauth/deauthorize',
    apiBase: 'https://www.strava.com/api/v3',
    scope: 'activity:read',
    envKeys: ['STRAVA_CLIENT_ID', 'STRAVA_CLIENT_SECRET'],
    console: 'https://www.strava.com/settings/api',
    note: 'Autorizzazione immediata e gratuita. Scope minimo: sola lettura delle attività.'
  },
  garmin: {
    key: 'garmin',
    kind: 'training',
    label: 'Garmin Connect',
    flow: 'key',
    /* Garmin Connect Personal API: l'atleta crea la chiave dal proprio
       account e la incolla qui. La chiave vale solo per sé, è in sola lettura
       e non ha refresh token: si scambia con un token di 24 ore. */
    tokenUrl: 'https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token',
    apiBase: 'https://personal.connectapi.garmin.com',
    envKeys: ['GARMIN_API_KEY'],
    console: 'https://connect.garmin.com/app/settings/personalApiToken',
    cost: 'gratuito (chiave personale, dati propri, sola lettura)',
    note: 'La chiave si crea in Garmin Connect → Impostazioni → API personale e scade dopo 30, 90, 180 giorni o un anno.'
  },
  polar: {
    key: 'polar',
    kind: 'training',
    label: 'Polar AccessLink',
    flow: 'oauth2',
    authorizeUrl: 'https://flow.polar.com/oauth2/authorization',
    tokenUrl: 'https://polarremote.com/v2/oauth2/token',
    apiBase: 'https://www.polaraccesslink.com/v3',
    scope: 'accesslink.read_all',
    basicAuth: true,
    envKeys: ['POLAR_CLIENT_ID', 'POLAR_CLIENT_SECRET'],
    console: 'https://admin.polaraccesslink.com/',
    note: 'Gratuita e self-service: qualunque utente Polar Flow può creare il client API. L’autorizzazione è per singolo atleta.'
  },
  coros: {
    key: 'coros',
    kind: 'training',
    label: 'COROS',
    flow: 'oauth2',
    authorizeUrl: 'https://open.coros.com/oauth/authorize',
    tokenUrl: 'https://open.coros.com/oauth/token',
    apiBase: 'https://open.coros.com',
    scope: 'read',
    envKeys: ['COROS_CLIENT_ID', 'COROS_CLIENT_SECRET'],
    console: 'https://open.coros.com/',
    note: 'Accesso riservato ai partner COROS: il flusso è pronto, si attiva con le credenziali.'
  },
  suunto: {
    key: 'suunto',
    kind: 'training',
    label: 'Suunto',
    flow: 'oauth2',
    authorizeUrl: 'https://cloudapi-oauth.suunto.com/oauth/authorize',
    tokenUrl: 'https://cloudapi-oauth.suunto.com/oauth/token',
    apiBase: 'https://cloudapi.suunto.com',
    scope: '',
    basicAuth: true,
    envKeys: ['SUUNTO_CLIENT_ID', 'SUUNTO_CLIENT_SECRET', 'SUUNTO_SUBSCRIPTION_KEY'],
    console: 'https://apizone.suunto.com/',
    note: 'Accesso partner Suunto: il flusso è pronto, si attiva con le credenziali e la chiave di sottoscrizione APIZone. Le sedute partono come guide SuuntoPlus.'
  },
  whoop: {
    key: 'whoop',
    kind: 'training',
    label: 'WHOOP',
    flow: 'oauth2',
    authorizeUrl: 'https://api.prod.whoop.com/oauth/oauth2/auth',
    tokenUrl: 'https://api.prod.whoop.com/oauth/oauth2/token',
    revokeUrl: 'https://api.prod.whoop.com/developer/v2/user/access',
    apiBase: 'https://api.prod.whoop.com/developer/v2',
    scope: 'read:recovery read:cycles read:sleep read:workout read:profile offline',
    envKeys: ['WHOOP_CLIENT_ID', 'WHOOP_CLIENT_SECRET'],
    console: 'https://developer-dashboard.whoop.com/',
    cost: 'gratuito per app di sviluppo (fino a 10 atleti senza approvazione)',
    note: 'Richiede il consenso ai dati di salute. Crea un’app sul WHOOP Developer Dashboard e registra come redirect https://<tuo-dominio>/api/connections/callback?provider=whoop.'
  },
  openhealthsync: {
    key: 'openhealthsync',
    kind: 'training',
    label: 'Open Health Sync',
    flow: 'key',
    /* Un'unica istanza configurata dal servizio (OPENHEALTHSYNC_BASE_URL e
       OPENHEALTHSYNC_API_KEY, oppure dall'amministratore): l'atleta preme
       Collega e basta. Resta possibile indicare un'istanza propria. */
    envKeys: ['OPENHEALTHSYNC_BASE_URL', 'OPENHEALTHSYNC_API_KEY'],
    console: 'https://github.com/soma-intelligence/open-health-sync',
    cost: 'gratuito (istanza condivisa dal servizio)',
    note: 'Sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti: l’istanza è configurata dal servizio, l’atleta la collega con un tocco. Richiede il consenso ai dati di salute.'
  },
  fatsecret: {
    key: 'fatsecret',
    kind: 'nutrition',
    label: 'FatSecret',
    flow: 'oauth1',
    requestTokenUrl: 'https://www.fatsecret.com/oauth/request_token',
    authorizeUrl: 'https://www.fatsecret.com/oauth/authorize',
    accessTokenUrl: 'https://www.fatsecret.com/oauth/access_token',
    apiBase: 'https://platform.fatsecret.com/rest/server.api',
    envKeys: ['FATSECRET_CONSUMER_KEY', 'FATSECRET_CONSUMER_SECRET'],
    console: 'https://platform.fatsecret.com/',
    cost: 'gratuito (Basic, 5.000 chiamate al giorno, dati USA)',
    note: 'Richiede l’approvazione del caso d’uso da parte di FatSecret.'
  },
  edamam: {
    key: 'edamam',
    kind: 'nutrition',
    label: 'Edamam',
    flow: 'key',
    searchUrl: 'https://api.edamam.com/api/food-database/v2/parser',
    envKeys: ['EDAMAM_APP_ID', 'EDAMAM_APP_KEY'],
    console: 'https://developer.edamam.com/food-database-api',
    cost: 'a pagamento (nessun piano gratuito: 14 $/mese dopo la prova)',
    note: 'Chiavi personali dell’atleta. La prova dura 30 giorni.'
  },
  nutritionix: {
    key: 'nutritionix',
    kind: 'nutrition',
    label: 'Nutritionix',
    flow: 'key',
    searchUrl: 'https://trackapi.nutritionix.com/v2/natural/nutrients',
    envKeys: ['NUTRITIONIX_APP_ID', 'NUTRITIONIX_APP_KEY'],
    console: 'https://developer.nutritionix.com/',
    cost: 'a pagamento (prova fino a 2 utenti, poi 499 $/mese)',
    note: 'Le chiavi di produzione sono a pagamento; in prova esiste la business trial.'
  },
  slack: {
    key: 'slack',
    kind: 'messaging',
    label: 'Slack',
    flow: 'webhook',
    envKeys: [],
    console: 'https://api.slack.com/messaging/webhooks',
    note: 'Ogni atleta o il coach incolla l’indirizzo del proprio webhook Slack.'
  },
  openrouter: {
    key: 'openrouter',
    kind: 'ai',
    label: 'OpenRouter',
    /* Accesso con PKCE: non serve una credenziale dell'applicazione (niente
       client id né secret), perché è la persona che autorizza il proprio account.
       Al fornitore arriva solo la sfida SHA-256 del verifier. */
    flow: 'oauth2-pkce',
    authorizeUrl: 'https://openrouter.ai/auth',
    tokenUrl: 'https://openrouter.ai/api/v1/auth/keys',
    apiBase: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    envKeys: [],
    console: 'https://openrouter.ai/settings/keys',
    cost: 'nessun costo per il servizio: si usa il credito dell’account collegato',
    note: 'La persona entra nel proprio account OpenRouter e l’app riceve una chiave sua: non si incolla niente. La chiave resta cifrata sul server e si revoca dai collegamenti.'
  }
};

/* ---------------- codifica OAuth ---------------- */
function percentEncode(value) {
  return encodeURIComponent(String(value === null || value === undefined ? '' : value))
    .replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16).toUpperCase(); });
}

function nonce() {
  return crypto.randomBytes(16).toString('hex');
}

/* RFC 5849 §3.4: base string e firma HMAC-SHA1. */
function signOAuth1(options) {
  const opts = options || {};
  const method = String(opts.method || 'POST').toUpperCase();
  const url = String(opts.url || '');
  const params = Object.assign({}, opts.params || {});
  const parsed = new URL(url);
  const baseUrl = parsed.origin + parsed.pathname;
  const queryParams = {};
  parsed.searchParams.forEach(function (value, key) {
    queryParams[key] = value;
  });
  const all = Object.assign({}, queryParams, params, {
    oauth_consumer_key: String(opts.consumerKey || ''),
    oauth_nonce: String(opts.nonce || nonce()),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(opts.timestamp || Math.floor(Date.now() / 1000)),
    oauth_version: '1.0'
  });
  if (opts.token) all.oauth_token = String(opts.token);
  delete all.oauth_signature;

  const normalized = Object.keys(all)
    .sort()
    .map(function (key) { return percentEncode(key) + '=' + percentEncode(all[key]); })
    .join('&');
  const baseString = method + '&' + percentEncode(baseUrl) + '&' + percentEncode(normalized);
  const signingKey = percentEncode(opts.consumerSecret || '') + '&' + percentEncode(opts.tokenSecret || '');
  const signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');

  const headerParams = {};
  Object.keys(all).forEach(function (key) {
    if (key.indexOf('oauth_') === 0) headerParams[key] = all[key];
  });
  headerParams.oauth_signature = signature;
  const header = 'OAuth ' + Object.keys(headerParams).sort()
    .map(function (key) { return percentEncode(key) + '="' + percentEncode(headerParams[key]) + '"'; })
    .join(', ');

  return {
    header: header,
    signature: signature,
    baseString: baseString,
    oauthToken: all.oauth_token || '',
    params: all
  };
}

/* ---------------- credenziali dell'applicazione ---------------- */
function credentials(providerKey, env) {
  const provider = PROVIDERS[providerKey];
  if (!provider) return { ok: false, error: 'servizio sconosciuto' };
  const source = env || process.env || {};
  const values = {};
  const missing = [];
  (provider.envKeys || []).forEach(function (key) {
    const value = String(source[key] || '').trim();
    values[key] = value;
    if (!value) missing.push(key);
  });
  const isOAuth1 = provider.flow === 'oauth1';
  const subscriptionEnv = (provider.envKeys || []).filter(function (key) { return /SUBSCRIPTION_KEY$/.test(key); })[0] || '';
  return {
    ok: missing.length === 0,
    missing: missing,
    clientId: values[provider.envKeys[0]] || '',
    clientSecret: values[provider.envKeys[1]] || '',
    consumerKey: values[provider.envKeys[0]] || '',
    consumerSecret: values[provider.envKeys[1]] || '',
    subscriptionKey: subscriptionEnv ? (values[subscriptionEnv] || '') : '',
    flow: provider.flow,
    label: provider.label
  };
}

function providerList() {
  return Object.keys(PROVIDERS).map(function (key) {
    const provider = PROVIDERS[key];
    return {
      key: provider.key,
      kind: provider.kind,
      label: provider.label,
      flow: provider.flow,
      scope: provider.scope || '',
      envKeys: provider.envKeys || [],
      console: provider.console || '',
      cost: provider.cost || '',
      note: provider.note || ''
    };
  });
}

/* ---------------- OAuth 2.0 ---------------- */
function authorizeUrl(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  if (!provider || provider.flow !== 'oauth2') return { ok: false, error: 'servizio senza OAuth 2.0' };
  const opts = options || {};
  if (!opts.clientId) return { ok: false, error: 'client id non configurato' };
  if (!opts.redirectUri) return { ok: false, error: 'indirizzo di ritorno mancante' };
  const url = new URL(provider.authorizeUrl);
  url.searchParams.set('client_id', opts.clientId);
  url.searchParams.set('redirect_uri', opts.redirectUri);
  url.searchParams.set('response_type', 'code');
  if (provider.scope) url.searchParams.set('scope', opts.scope || provider.scope);
  if (opts.state) url.searchParams.set('state', opts.state);
  if (providerKey === 'strava') url.searchParams.set('approval_prompt', 'auto');
  return { ok: true, url: url.toString(), state: opts.state || '' };
}

/* Richiesta di scambio del codice. `basicAuth` vale per Polar, che vuole le
   credenziali nell'header e non nel corpo. */
function tokenRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  if (!provider || provider.flow !== 'oauth2') return { ok: false, error: 'servizio senza OAuth 2.0' };
  const opts = options || {};
  if (!opts.code) return { ok: false, error: 'codice di autorizzazione mancante' };
  if (!opts.clientId || !opts.clientSecret) return { ok: false, error: 'credenziali dell’applicazione mancanti' };
  const form = new URLSearchParams();
  form.set('grant_type', 'authorization_code');
  form.set('code', opts.code);
  if (opts.redirectUri) form.set('redirect_uri', opts.redirectUri);
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  if (provider.basicAuth) {
    headers.Authorization = 'Basic ' + Buffer.from(opts.clientId + ':' + opts.clientSecret).toString('base64');
  } else {
    form.set('client_id', opts.clientId);
    form.set('client_secret', opts.clientSecret);
  }
  return { ok: true, url: provider.tokenUrl, method: 'POST', headers: headers, body: form.toString() };
}

function refreshRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  if (!provider || provider.flow !== 'oauth2') return { ok: false, error: 'rinnovo non previsto per questo servizio' };
  const opts = options || {};
  if (!opts.refreshToken) return { ok: false, error: 'refresh token assente: serve riautorizzare il servizio' };
  if (!opts.clientId || !opts.clientSecret) return { ok: false, error: 'credenziali dell’applicazione mancanti' };
  const form = new URLSearchParams();
  form.set('grant_type', 'refresh_token');
  form.set('refresh_token', opts.refreshToken);
  if (providerKey === 'whoop') form.set('scope', 'offline');
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' };
  if (provider.basicAuth) {
    headers.Authorization = 'Basic ' + Buffer.from(opts.clientId + ':' + opts.clientSecret).toString('base64');
  } else {
    form.set('client_id', opts.clientId);
    form.set('client_secret', opts.clientSecret);
  }
  return { ok: true, url: provider.tokenUrl, method: 'POST', headers: headers, body: form.toString() };
}

function revokeRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  const opts = options || {};
  if (!provider) return { ok: false, error: 'servizio sconosciuto' };
  if (providerKey === 'strava') {
    const form = new URLSearchParams();
    form.set('access_token', String(opts.accessToken || ''));
    return { ok: true, url: provider.revokeUrl, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString() };
  }
  if (providerKey === 'whoop') {
    if (!opts.accessToken) return { ok: false, error: 'token assente' };
    return {
      ok: true,
      url: provider.revokeUrl,
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + String(opts.accessToken || ''), Accept: 'application/json' },
      body: ''
    };
  }
  if (provider.flow === 'oauth1') {
    const signed = signOAuth1({
      method: 'POST',
      url: provider.apiBase + '?method=foods.search&search_expression=&format=json',
      params: {},
      consumerKey: opts.consumerKey,
      consumerSecret: opts.consumerSecret,
      token: opts.accessToken,
      tokenSecret: opts.tokenSecret
    });
    void signed;
  }
  /* Gli altri servizi non espongono una revoca pubblica: si cancella il token
     dal nostro archivio, che è quanto possiamo garantire. */
  return { ok: true, local: true, url: '', method: 'POST', headers: {}, body: '' };
}

/* Normalizza la risposta del fornitore. */
function normalizeToken(providerKey, payload) {
  const data = payload && typeof payload === 'object' ? payload : {};
  const accessToken = String(data.access_token || data.accessToken || data.oauth_token || '');
  const refreshToken = String(data.refresh_token || data.refreshToken || '');
  const expiresIn = Number(data.expires_in || 0);
  const expiresAt = Number(data.expires_at || 0) || (expiresIn ? Math.floor(Date.now() / 1000) + expiresIn : 0);
  return {
    ok: !!accessToken,
    accessToken: accessToken,
    refreshToken: refreshToken,
    expiresAt: expiresAt,
    scope: String(data.scope || ''),
    tokenSecret: String(data.oauth_token_secret || ''),
    raw: {
      athleteId: data.athlete && data.athlete.id ? String(data.athlete.id) : '',
      athleteName: data.athlete ? [data.athlete.firstname, data.athlete.lastname].filter(Boolean).join(' ') : '',
      userId: data.user_id || data.userId || data.openId || data.open_id || ''
    }
  };
}

function needsRefresh(token, skewSeconds) {
  const expiresAt = Number(token && token.expiresAt);
  if (!expiresAt) return false;
  return expiresAt <= Math.floor(Date.now() / 1000) + (Number(skewSeconds) || 120);
}

/* ---------------- OAuth 1.0a (Garmin, FatSecret) ---------------- */
function requestTokenRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  if (!provider || provider.flow !== 'oauth1') return { ok: false, error: 'servizio senza OAuth 1.0a' };
  const opts = options || {};
  if (!opts.consumerKey || !opts.consumerSecret) return { ok: false, error: 'credenziali dell’applicazione mancanti' };
  const signed = signOAuth1({
    method: 'POST',
    url: provider.requestTokenUrl,
    params: { oauth_callback: opts.callbackUrl || '' },
    consumerKey: opts.consumerKey,
    consumerSecret: opts.consumerSecret
  });
  return {
    ok: true,
    url: provider.requestTokenUrl,
    method: 'POST',
    headers: { Authorization: signed.header, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: ''
  };
}

function accessTokenRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  if (!provider || provider.flow !== 'oauth1') return { ok: false, error: 'servizio senza OAuth 1.0a' };
  const opts = options || {};
  if (!opts.token || !opts.tokenSecret) return { ok: false, error: 'token di richiesta mancante' };
  const signed = signOAuth1({
    method: 'POST',
    url: provider.accessTokenUrl,
    params: { oauth_verifier: opts.verifier || '' },
    consumerKey: opts.consumerKey,
    consumerSecret: opts.consumerSecret,
    token: opts.token,
    tokenSecret: opts.tokenSecret
  });
  return {
    ok: true,
    url: provider.accessTokenUrl,
    method: 'POST',
    headers: { Authorization: signed.header },
    body: ''
  };
}

function oauth1AuthorizeUrl(providerKey, token) {
  const provider = PROVIDERS[providerKey];
  if (!provider) return '';
  return provider.authorizeUrl + '?oauth_token=' + encodeURIComponent(String(token || ''));
}

/* ---------------- attività ---------------- */
/* Durata ISO 8601 ("PT1H2M3S") in minuti. */
function parseIsoDuration(value) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(value || ''));
  if (!match) return 0;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const minutes = Number(match[3] || 0);
  const seconds = Number(match[4] || 0);
  return Math.round(days * 1440 + hours * 60 + minutes + seconds / 60);
}

function sportOf(raw) {
  const text = String(raw || '').toLowerCase();
  if (/run|corsa|trail|jog/.test(text)) return 'corsa';
  if (/ride|cycl|bike|biking|ciclismo|virtualride/.test(text)) return 'ciclismo';
  if (/swim|nuoto/.test(text)) return 'nuoto';
  if (/strength|weight|palestra/.test(text)) return 'palestra';
  return 'altro';
}

/* Data locale di un istante WHOOP: `timezone_offset` è il fuso dell'utente
   (es. "-05:00") e serve a leggere il giorno giusto invece del giorno UTC. */
function whoopDate(iso, offset) {
  const ms = Date.parse(String(iso || ''));
  if (!isFinite(ms)) return '';
  const match = /^([+-])(\d{2}):?(\d{2})$/.exec(String(offset || ''));
  let local = ms;
  if (match) {
    const minutes = Number(match[2]) * 60 + Number(match[3]);
    local = ms + (match[1] === '-' ? -minutes : minutes) * 60000;
  }
  return new Date(local).toISOString().slice(0, 10);
}

function whoopNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return isFinite(n) ? n : null;
}

/* Posizione di partenza e istante di inizio, quando il servizio li dichiara:
   servono al meteo dell’attività. Se mancano restano assenti, senza inventare
   coordinate né orari. */
function cleanGps(latValue, lonValue) {
  const lat = Number(latValue);
  const lon = Number(lonValue);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat: Math.round(lat * 1000000) / 1000000, lon: Math.round(lon * 1000000) / 1000000 };
}

function startGpsOf(item) {
  if (!item || typeof item !== 'object') return null;
  if (Array.isArray(item.start_latlng) && item.start_latlng.length >= 2) return cleanGps(item.start_latlng[0], item.start_latlng[1]);
  if (item.start_lat != null || item.start_lng != null) return cleanGps(item.start_lat, item.start_lng);
  if (item.startLatitude != null || item.startLongitude != null) return cleanGps(item.startLatitude, item.startLongitude);
  return null;
}

function startIsoOf(value, asUtc) {
  if (value == null || value === '') return '';
  let text = String(value).trim().replace(' ', 'T');
  if (asUtc && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(text)) text += 'Z';
  const date = new Date(text);
  return isNaN(date.getTime()) ? '' : date.toISOString();
}

function withActivityStart(activity, item, startValue, asUtc) {
  if (!activity) return activity;
  const gps = startGpsOf(item);
  if (gps) activity.gps = gps;
  const started = startIsoOf(startValue, asUtc);
  if (started) activity.startedAt = started;
  return activity;
}

/* Modello unico di attività: data, durata, distanza, sport, FC, potenza,
   dislivello e note. */
function normalizeActivity(providerKey, raw) {
  const item = raw && typeof raw === 'object' ? raw : {};
  const id = item.id != null ? String(item.id) : (item.summaryId || item.activityId || '');
  if (!id) return null;
  if (providerKey === 'strava') {
    var strava = {
      id: 'strava_' + id,
      source: 'strava',
      date: String(item.start_date_local || item.start_date || '').slice(0, 10),
      name: String(item.name || 'Attività Strava').slice(0, 120),
      sport: sportOf(item.sport_type || item.type),
      duration: Math.round(Number(item.moving_time || item.elapsed_time || 0) / 60),
      distance: Math.round(Number(item.distance || 0) / 100) / 10,
      avgHr: item.average_heartrate ? Math.round(Number(item.average_heartrate)) : null,
      maxHr: item.max_heartrate ? Math.round(Number(item.max_heartrate)) : null,
      avgPower: item.average_watts ? Math.round(Number(item.average_watts)) : null,
      elevation: item.total_elevation_gain ? Math.round(Number(item.total_elevation_gain)) : null,
      notes: String(item.description || '').slice(0, 300)
    };
    return withActivityStart(strava, item, item.start_date || item.start_date_local, false);
  }
  if (providerKey === 'polar') {
    var polar = {
      id: 'polar_' + id,
      source: 'polar',
      date: String(item.startTime || item['start-time'] || '').slice(0, 10),
      name: String(item.detailedSport || item.sport || 'Attività Polar').slice(0, 120),
      sport: sportOf(item.sport || item.detailedSport),
      duration: parseIsoDuration(item.duration),
      distance: Math.round(Number(item.distance || 0) / 100) / 10,
      avgHr: item.heartRate && item.heartRate.average ? Math.round(Number(item.heartRate.average)) : null,
      maxHr: item.heartRate && item.heartRate.maximum ? Math.round(Number(item.heartRate.maximum)) : null,
      avgPower: null,
      elevation: null,
      notes: ''
    };
    return withActivityStart(polar, item, item.startTime || item['start-time'], false);
  }
  if (providerKey === 'coros') {
    var coros = {
      id: 'coros_' + id,
      source: 'coros',
      date: String(item.startTime || item.start_time || '').slice(0, 10),
      name: String(item.name || item.sportType || 'Attività COROS').slice(0, 120),
      sport: sportOf(item.sportType || item.mode),
      duration: Math.round(Number(item.duration || item.totalTime || 0) / 60),
      distance: Math.round(Number(item.distance || 0) / 100) / 10,
      avgHr: item.avgHr ? Math.round(Number(item.avgHr)) : null,
      maxHr: item.maxHr ? Math.round(Number(item.maxHr)) : null,
      avgPower: item.avgPower ? Math.round(Number(item.avgPower)) : null,
      elevation: item.totalAscent ? Math.round(Number(item.totalAscent)) : null,
      notes: ''
    };
    return withActivityStart(coros, item, item.startTime || item.start_time, false);
  }
  if (providerKey === 'suunto') {
    /* Suunto Cloud API: allenamenti in `/v3/workouts` e chiave di
       sottoscrizione in `Ocp-Apim-Subscription-Key`. */
    var suuntoId = item.id != null ? String(item.id) : (item.workoutId != null ? String(item.workoutId) : (item.workoutKey != null ? String(item.workoutKey) : ''));
    if (!suuntoId) return null;
    var sStart = String(item.startTime || item.startTimeLocal || item.date || '');
    var sDuration = Number(item.duration || item.totalTime || item.movingTime || 0);
    var sDistance = Number(item.distance || item.totalDistance || 0);
    var suunto = {
      id: 'suunto_' + suuntoId,
      source: 'suunto',
      date: /^\d{4}-\d{2}-\d{2}/.test(sStart) ? sStart.slice(0, 10) : '',
      name: String(item.name || item.sport || item.activityType || 'Attività Suunto').slice(0, 120),
      sport: sportOf(item.sport || item.activityType || item.type),
      duration: sDuration > 0 ? Math.round(sDuration / 60) : 0,
      distance: sDistance > 0 ? Math.round(sDistance / 100) / 10 : 0,
      avgHr: item.avgHr || item.averageHeartRate ? Math.round(Number(item.avgHr || item.averageHeartRate)) : null,
      maxHr: item.maxHr || item.maximumHeartRate ? Math.round(Number(item.maxHr || item.maximumHeartRate)) : null,
      avgPower: item.avgPower || item.averagePower ? Math.round(Number(item.avgPower || item.averagePower)) : null,
      elevation: item.ascent || item.totalAscent ? Math.round(Number(item.ascent || item.totalAscent)) : null,
      notes: ''
    };
    return withActivityStart(suunto, item, sStart, false);
  }
  if (providerKey === 'garmin') {
    /* Garmin Connect Personal API: `startTimeLocal` è "AAAA-MM-GG HH:MM:SS",
       la durata è in secondi e la distanza in metri. */
    var start = String(item.startTimeLocal || item.startTimeGmt || '');
    var typeKey = (item.activityType && (item.activityType.typeKey || item.activityType.parentTypeId)) || item.activityType || '';
    var garmin = {
      id: 'garmin_' + id,
      source: 'garmin',
      date: /^\d{4}-\d{2}-\d{2}/.test(start) ? start.slice(0, 10) : '',
      name: String(item.activityName || 'Attività Garmin').slice(0, 120),
      sport: sportOf(typeKey),
      duration: Math.round(Number(item.duration || item.durationInSeconds || 0) / 60),
      distance: Math.round(Number(item.distance || item.distanceInMeters || 0) / 100) / 10,
      avgHr: item.averageHR ? Math.round(Number(item.averageHR)) : (item.averageHeartRateInBeatsPerMinute ? Math.round(Number(item.averageHeartRateInBeatsPerMinute)) : null),
      maxHr: item.maxHR ? Math.round(Number(item.maxHR)) : (item.maxHeartRateInBeatsPerMinute ? Math.round(Number(item.maxHeartRateInBeatsPerMinute)) : null),
      avgPower: item.avgPower ? Math.round(Number(item.avgPower)) : null,
      elevation: item.elevationGain ? Math.round(Number(item.elevationGain)) : null,
      notes: ''
    };
    return withActivityStart(garmin, item, item.startTimeGmt || item.startTimeLocal, !!item.startTimeGmt);
  }
  if (providerKey === 'whoop') {
    /* WHOOP v2: `start`/`end` in UTC, `timezone_offset` per il giorno locale,
       `score` con strain, FC, distanza in metri e dislivello in metri. */
    var wStart = String(item.start || '');
    var wEnd = String(item.end || '');
    var wScore = item.score && typeof item.score === 'object' ? item.score : {};
    var wStartMs = Date.parse(wStart);
    var wEndMs = Date.parse(wEnd);
    var wMinutes = isFinite(wStartMs) && isFinite(wEndMs) ? Math.round((wEndMs - wStartMs) / 60000) : 0;
    if (!isFinite(wMinutes) || wMinutes < 0) wMinutes = 0;
    var wSport = String(item.sport_name || '');
    var wName = wSport ? wSport.charAt(0).toUpperCase() + wSport.slice(1) : 'Allenamento WHOOP';
    var wDistance = whoopNumber(wScore.distance_meter);
    var wElevation = whoopNumber(wScore.altitude_gain_meter);
    var wStrain = whoopNumber(wScore.strain);
    return {
      id: 'whoop_' + id,
      source: 'whoop',
      date: whoopDate(wStart, item.timezone_offset) || wStart.slice(0, 10),
      name: wName.slice(0, 120),
      sport: sportOf(wSport),
      duration: wMinutes,
      distance: wDistance === null ? 0 : Math.round(wDistance / 100) / 10,
      avgHr: wScore.average_heart_rate ? Math.round(Number(wScore.average_heart_rate)) : null,
      maxHr: wScore.max_heart_rate ? Math.round(Number(wScore.max_heart_rate)) : null,
      avgPower: null,
      elevation: wElevation === null ? null : Math.round(wElevation),
      notes: wStrain === null ? '' : 'Strain ' + String(Math.round(wStrain * 10) / 10).replace('.', ',')
    };
  }
  return null;
}

/* Richiesta delle attività più recenti, per fornitore. */
function activityRequest(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  const opts = options || {};
  if (!provider) return { ok: false, error: 'servizio sconosciuto' };
  if (providerKey === 'strava') {
    if (!opts.accessToken) return { ok: false, error: 'token assente' };
    const after = Math.floor((Number(opts.since) || (Date.now() - 30 * 86400000)) / 1000);
    return {
      ok: true,
      url: provider.apiBase + '/athlete/activities?after=' + after + '&per_page=' + Math.min(100, Number(opts.limit) || 30),
      headers: { Authorization: 'Bearer ' + opts.accessToken }
    };
  }
  if (providerKey === 'polar') {
    if (!opts.accessToken) return { ok: false, error: 'token assente' };
    if (!opts.userId) return { ok: false, error: 'identificativo Polar dell’atleta assente: ripeti il collegamento' };
    return {
      ok: true,
      url: provider.apiBase + '/users/' + encodeURIComponent(opts.userId) + '/exercise-transactions',
      method: 'POST',
      headers: { Authorization: 'Bearer ' + opts.accessToken, Accept: 'application/json' }
    };
  }
  if (providerKey === 'coros') {
    if (!opts.accessToken) return { ok: false, error: 'token assente' };
    const since = String(opts.sinceDate || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    const until = String(opts.untilDate || new Date().toISOString().slice(0, 10));
    return {
      ok: true,
      url: provider.apiBase + '/v1/coros/activity?startDate=' + encodeURIComponent(since) + '&endDate=' + encodeURIComponent(until) + '&size=30',
      headers: { Authorization: 'Bearer ' + opts.accessToken, accessToken: opts.accessToken }
    };
  }
  if (providerKey === 'suunto') {
    if (!opts.accessToken) return { ok: false, error: 'token assente' };
    if (!opts.subscriptionKey) return { ok: false, error: 'chiave di sottoscrizione Suunto mancante' };
    const since = String(opts.sinceDate || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    return {
      ok: true,
      url: provider.apiBase + '/v3/workouts?from=' + encodeURIComponent(since) + '&limit=30',
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + opts.accessToken,
        'Ocp-Apim-Subscription-Key': String(opts.subscriptionKey),
        Accept: 'application/json'
      }
    };
  }
  if (providerKey === 'garmin') {
    if (!opts.accessToken) return { ok: false, error: 'token Garmin assente: ricollega la chiave personale' };
    var since = String(opts.sinceDate || new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    var limit = Math.min(99, Math.max(1, Number(opts.limit) || 30));
    return {
      ok: true,
      url: provider.apiBase + '/activitylist-service/activities/search/activities?start=0&limit=' + limit +
        '&startDate=' + encodeURIComponent(since) + '&sortOrder=desc',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + opts.accessToken, Accept: 'application/json' }
    };
  }
  return { ok: false, error: 'attività non previste per questo servizio' };
}

/* ---------------- WHOOP ---------------- */
function whoopProfileRequest(accessToken) {
  if (!accessToken) return { ok: false, error: 'token assente' };
  return {
    ok: true,
    url: PROVIDERS.whoop.apiBase + '/user/profile/basic',
    method: 'GET',
    headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' }
  };
}

const WHOOP_COLLECTIONS = {
  recovery: '/recovery',
  sleep: '/activity/sleep',
  cycle: '/cycle',
  workout: '/activity/workout'
};

function whoopCollectionRequest(kind, accessToken, options) {
  if (!accessToken) return { ok: false, error: 'token assente' };
  const path = WHOOP_COLLECTIONS[kind];
  if (!path) return { ok: false, error: 'dati WHOOP sconosciuti' };
  const opts = options || {};
  const url = new URL(PROVIDERS.whoop.apiBase + path);
  if (opts.start) url.searchParams.set('start', String(opts.start));
  if (opts.end) url.searchParams.set('end', String(opts.end));
  url.searchParams.set('limit', String(Math.min(25, Math.max(1, Number(opts.limit) || 25))));
  if (opts.nextToken) url.searchParams.set('nextToken', String(opts.nextToken));
  return {
    ok: true,
    url: url.toString(),
    method: 'GET',
    headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' }
  };
}

/* Recupero, sonno, strain e allenamenti WHOOP diventano misure salute
   giornaliere e attività del modello unico. Si leggono solo i record con
   punteggio calcolato: niente valori inventati per i giorni non misurati. */
function normalizeWhoopData(payloads) {
  const data = payloads && typeof payloads === 'object' ? payloads : {};
  const byDate = {};
  function rowFor(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
    if (!byDate[date]) byDate[date] = { date: date };
    return byDate[date];
  }
  (Array.isArray(data.recovery) ? data.recovery : []).forEach(function (record) {
    if (!record || record.score_state !== 'SCORED') return;
    const score = record.score && typeof record.score === 'object' ? record.score : {};
    const date = String(record.created_at || '').slice(0, 10);
    const row = rowFor(date);
    if (!row) return;
    const recovery = whoopNumber(score.recovery_score);
    const hrv = whoopNumber(score.hrv_rmssd_milli);
    const rhr = whoopNumber(score.resting_heart_rate);
    if (recovery !== null && row.recovery === undefined) row.recovery = recovery;
    if (hrv !== null && row.hrv === undefined) row.hrv = hrv;
    if (rhr !== null && row.rhr === undefined) row.rhr = rhr;
  });
  (Array.isArray(data.sleep) ? data.sleep : []).forEach(function (record) {
    if (!record || record.nap === true || record.score_state !== 'SCORED') return;
    const score = record.score && typeof record.score === 'object' ? record.score : {};
    const stage = score.stage_summary && typeof score.stage_summary === 'object' ? score.stage_summary : {};
    const date = whoopDate(record.end, record.timezone_offset) || String(record.end || '').slice(0, 10);
    const row = rowFor(date);
    if (!row || row.sleep !== undefined) return;
    const stages = [stage.total_light_sleep_time_milli, stage.total_slow_wave_sleep_time_milli, stage.total_rem_sleep_time_milli].map(whoopNumber);
    let ms = null;
    if (stages.every(function (value) { return value !== null; })) {
      ms = stages[0] + stages[1] + stages[2];
    } else {
      const inBed = whoopNumber(stage.total_in_bed_time_milli);
      const awake = whoopNumber(stage.total_awake_time_milli);
      if (inBed !== null && awake !== null) ms = inBed - awake;
    }
    if (ms !== null && ms > 0) row.sleep = Math.round((ms / 3600000) * 10) / 10;
  });
  (Array.isArray(data.cycle) ? data.cycle : []).forEach(function (record) {
    if (!record || record.score_state !== 'SCORED') return;
    const score = record.score && typeof record.score === 'object' ? record.score : {};
    const strain = whoopNumber(score.strain);
    if (strain === null) return;
    const date = whoopDate(record.start, record.timezone_offset) || String(record.start || '').slice(0, 10);
    const row = rowFor(date);
    if (!row || row.strain !== undefined) return;
    row.strain = strain;
  });
  const rows = Object.keys(byDate).sort().map(function (date) {
    const row = byDate[date];
    if (row.recovery === undefined && row.hrv === undefined && row.rhr === undefined && row.sleep === undefined && row.strain === undefined) return null;
    return row;
  }).filter(Boolean);
  const workouts = [];
  (Array.isArray(data.workout) ? data.workout : []).forEach(function (record) {
    if (!record || record.score_state !== 'SCORED') return;
    const activity = normalizeActivity('whoop', record);
    if (activity && activity.date) workouts.push(activity);
  });
  return { rows: rows, workouts: workouts };
}

/* Garmin Connect Personal API: la chiave personale si scambia con un token
   (testo semplice, un JWT) che vale 24 ore; non esiste refresh token. La
   chiave non si usa mai sulle risorse, solo su questo scambio. */
function garminTokenRequest(apiKey) {
  var key = String(apiKey || '').trim();
  if (!key) return { ok: false, error: 'chiave personale Garmin mancante' };
  return {
    ok: true,
    url: PROVIDERS.garmin.tokenUrl,
    method: 'POST',
    headers: { Authorization: 'ApiKey ' + key, Accept: 'text/plain' },
    body: ''
  };
}

/* Scadenza dal JWT (`exp`): se il token non è leggibile si usa un ripiego
   breve, così non si riusa per sempre un token che Garmin ha già scartato. */
function garminTokenExpiry(token, nowSeconds) {
  var parts = String(token || '').split('.');
  var now = Number(nowSeconds) || Math.floor(Date.now() / 1000);
  if (parts.length === 3) {
    try {
      var payload = JSON.parse(Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
      var exp = Number(payload && payload.exp);
      if (isFinite(exp) && exp > now) return exp;
    } catch (e) { /* token non leggibile: si usa il ripiego */ }
  }
  return now + 6 * 3600;
}

/* ---------------- Garmin Connect Personal: dati di recupero ---------------- */
/* Body Battery, stress, idratazione, SpO2 e ciclo mestruale sono letti con le
   risposte difensive: un campo o una risposta assente resta vuoto, non diventa
   zero, e il ciclo non ferma la sincronizzazione se Garmin non lo espone. */
const GARMIN_HEALTH_PATHS = {
  bodyBattery: '/wellness-service/wellness/bodyBattery/reports/daily',
  stress: '/usersummary-service/stats/stress/daily',
  hydration: '/usersummary-service/stats/hydration/daily',
  spo2: '/wellness-service/wellness/daily/spo2',
  menstrualCycle: '/periodichealth-service/menstrualcycle/calendar',
  menstrualDay: '/periodichealth-service/menstrualcycle/dayview'
};

function garminHealthRequest(kind, accessToken, options) {
  if (!accessToken) return { ok: false, error: 'token Garmin assente: ricollega la chiave personale' };
  const opts = options || {};
  const base = PROVIDERS.garmin.apiBase;
  const path = GARMIN_HEALTH_PATHS[kind];
  if (!path) return { ok: false, error: 'dato Garmin sconosciuto' };
  const start = String(opts.startDate || opts.date || '');
  const end = String(opts.endDate || opts.date || start);
  const date = String(opts.date || end);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: 'data Garmin non valida' };
  }
  let url = base + path;
  if (kind === 'bodyBattery') url += '?startDate=' + encodeURIComponent(start) + '&endDate=' + encodeURIComponent(end);
  else if (kind === 'stress' || kind === 'hydration' || kind === 'menstrualCycle') url += '/' + start + '/' + end;
  else if (kind === 'spo2') url += '/' + date;
  else if (kind === 'menstrualDay') url += '/' + date + '?todayDate=' + encodeURIComponent(date);
  return {
    ok: true,
    url: url,
    method: 'GET',
    headers: { Authorization: 'Bearer ' + accessToken, Accept: 'application/json' }
  };
}

function garminNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return isFinite(n) ? n : null;
}

function garminPick(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (let i = 0; i < keys.length; i += 1) {
    const value = obj[keys[i]];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

function garminDay(value) {
  const text = String(value || '');
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
}

function garminArray(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const keys = ['data', 'values', 'items', 'records', 'results', 'dailySummaries', 'cycleSummaries', 'cycles', 'menstrualCycles', 'days'];
  for (let i = 0; i < keys.length; i += 1) {
    if (Array.isArray(payload[keys[i]])) return payload[keys[i]];
  }
  return [];
}

function garminBodyBatteryHigh(item) {
  const values = garminPick(item, ['bodyBatteryValuesArray', 'bodyBatteryValues', 'values']);
  if (Array.isArray(values)) {
    let high = null;
    values.forEach(function (point) {
      const value = Array.isArray(point)
        ? garminNumber(point[1])
        : garminNumber(point && (point.value !== undefined ? point.value : point.bodyBattery));
      if (value !== null && (high === null || value > high)) high = value;
    });
    if (high !== null) return high;
  }
  return garminNumber(garminPick(item, ['highest', 'bodyBatteryHighestValue', 'maxValue', 'high', 'charged']));
}

function garminCycleLengths(item) {
  const periodLength = garminNumber(garminPick(item, ['periodLength', 'periodLengthDays', 'periodDuration', 'bleedingDuration', 'flowLength']));
  const cycleLength = garminNumber(garminPick(item, ['cycleLength', 'cycleLengthDays', 'cycleDuration', 'length']));
  return {
    periodLength: periodLength !== null && periodLength >= 1 && periodLength <= 20 ? Math.round(periodLength) : null,
    cycleLength: cycleLength !== null && cycleLength >= 15 && cycleLength <= 90 ? Math.round(cycleLength) : null
  };
}

function garminCycleSummaries(payload) {
  const out = [];
  garminArray(payload).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const start = garminDay(garminPick(item, ['startDate', 'cycleStartDate', 'periodStartDate', 'startDateLocal', 'date', 'calendarDate']));
    if (!start) return;
    const lengths = garminCycleLengths(item);
    if (lengths.periodLength === null && lengths.cycleLength === null) return;
    out.push({ startDate: start, periodLength: lengths.periodLength, cycleLength: lengths.cycleLength });
  });
  out.sort(function (a, b) { return a.startDate.localeCompare(b.startDate); });
  const unique = [];
  out.forEach(function (row) {
    if (unique.some(function (seen) { return seen.startDate === row.startDate; })) return;
    unique.push(row);
  });
  return unique.slice(-12);
}

function garminMenstrualDay(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const src = garminPick(payload, ['daySummary', 'dayView', 'summary', 'currentCycle', 'cycleSummary']) || payload;
  if (!src || typeof src !== 'object') return null;
  const cycleDayRaw = garminNumber(garminPick(src, ['cycleDay', 'dayInCycle', 'cycleDayNumber', 'cycleDayOfCycle']));
  const day = {
    cycleStartDate: garminDay(garminPick(src, ['cycleStartDate', 'startDate', 'periodStartDate', 'lastPeriodStart'])),
    cycleDay: cycleDayRaw !== null && cycleDayRaw >= 1 && cycleDayRaw <= 90 ? Math.round(cycleDayRaw) : null,
    phase: String(garminPick(src, ['phase', 'cyclePhase', 'phaseName', 'cyclePhaseName']) || '').slice(0, 40)
  };
  const lengths = garminCycleLengths(src);
  day.periodLength = lengths.periodLength;
  day.cycleLength = lengths.cycleLength;
  if (!day.cycleStartDate && day.cycleDay === null && !day.phase && day.periodLength === null && day.cycleLength === null) return null;
  return day;
}

function normalizeGarminHealth(payloads) {
  const data = payloads && typeof payloads === 'object' ? payloads : {};
  const byDate = {};
  function rowFor(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
    if (!byDate[date]) byDate[date] = { date: date };
    return byDate[date];
  }
  garminArray(data.bodyBattery).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const date = garminDay(garminPick(item, ['date', 'calendarDate', 'summaryDate', 'startTimestampLocal']));
    const row = rowFor(date);
    if (!row) return;
    const high = garminBodyBatteryHigh(item);
    if (high !== null && high >= 0 && high <= 100 && row.bodyBattery === undefined) row.bodyBattery = Math.round(high);
  });
  garminArray(data.stress).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const date = garminDay(garminPick(item, ['calendarDate', 'date', 'summaryDate']));
    const row = rowFor(date);
    if (!row) return;
    const avg = garminNumber(garminPick(item, ['avgStressLevel', 'averageStressLevel', 'stressLevel', 'value', 'avg']));
    if (avg !== null && avg >= 0 && avg <= 100 && row.stress === undefined) row.stress = Math.round(avg);
  });
  garminArray(data.hydration).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const date = garminDay(garminPick(item, ['calendarDate', 'date', 'summaryDate']));
    const row = rowFor(date);
    if (!row) return;
    const ml = garminNumber(garminPick(item, ['valueInML', 'totalIntakeInML', 'intakeInML', 'consumedValueInML', 'value']));
    if (ml !== null && ml >= 0 && ml <= 15000 && row.hydration === undefined) row.hydration = Math.round(ml / 10) / 100;
  });
  (Array.isArray(data.spo2) ? data.spo2 : []).forEach(function (entry) {
    if (!entry || typeof entry !== 'object') return;
    const date = garminDay(entry.date);
    const row = rowFor(date);
    if (!row) return;
    const payload = entry.payload && typeof entry.payload === 'object' ? entry.payload : {};
    const src = garminPick(payload, ['dailySummary', 'summary']) || payload;
    const spo2 = garminNumber(garminPick(src, ['averageSpO2', 'averageSpO2Value', 'latestSpO2', 'latestSpO2Value', 'lowestSpO2']));
    if (spo2 !== null && spo2 >= 70 && spo2 <= 100 && row.spo2 === undefined) row.spo2 = Math.round(spo2);
  });
  const rows = Object.keys(byDate).sort().map(function (date) {
    const row = byDate[date];
    if (row.bodyBattery === undefined && row.stress === undefined && row.hydration === undefined && row.spo2 === undefined) return null;
    return row;
  }).filter(Boolean);
  const cycles = garminCycleSummaries(data.menstrualCycle);
  const day = garminMenstrualDay(data.menstrualDay);
  let cycle = null;
  if (cycles.length || day) {
    const latest = cycles.length ? cycles[cycles.length - 1] : null;
    const lastPeriodStart = (day && day.cycleStartDate) || (latest && latest.startDate) || '';
    const periodLength = day && day.periodLength !== null ? day.periodLength : (latest ? latest.periodLength : null);
    const cycleLength = day && day.cycleLength !== null ? day.cycleLength : (latest ? latest.cycleLength : null);
    cycle = {
      cycles: cycles,
      lastPeriodStart: lastPeriodStart,
      periodLength: periodLength,
      cycleLength: cycleLength,
      cycleDay: day ? day.cycleDay : null,
      phase: day ? day.phase : ''
    };
  }
  return { rows: rows, cycle: cycle };
}

/* ---------------- nutrizione ---------------- */
function nutritionSearch(providerKey, options) {
  const provider = PROVIDERS[providerKey];
  const opts = options || {};
  if (!provider || provider.kind !== 'nutrition') return { ok: false, error: 'servizio di nutrizione sconosciuto' };
  const query = String(opts.query || '').trim();
  if (query.length < 2) return { ok: false, error: 'scrivi almeno due caratteri' };
  if (providerKey === 'edamam') {
    if (!opts.appId || !opts.appKey) return { ok: false, error: 'chiavi Edamam mancanti' };
    const url = new URL(provider.searchUrl);
    url.searchParams.set('ingr', query);
    url.searchParams.set('app_id', opts.appId);
    url.searchParams.set('app_key', opts.appKey);
    url.searchParams.set('nutrition-type', 'logging');
    return { ok: true, url: url.toString(), method: 'GET', headers: {} };
  }
  if (providerKey === 'nutritionix') {
    if (!opts.appId || !opts.appKey) return { ok: false, error: 'chiavi Nutritionix mancanti' };
    return {
      ok: true,
      url: provider.searchUrl,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-app-id': opts.appId, 'x-app-key': opts.appKey },
      body: JSON.stringify({ query: query })
    };
  }
  if (providerKey === 'fatsecret') {
    if (!opts.consumerKey || !opts.consumerSecret || !opts.accessToken) {
      return { ok: false, error: 'FatSecret richiede il collegamento dell’account (OAuth)' };
    }
    const target = new URL(provider.apiBase);
    target.searchParams.set('method', 'foods.search');
    target.searchParams.set('search_expression', query);
    target.searchParams.set('format', 'json');
    const signed = signOAuth1({
      method: 'GET',
      url: target.toString(),
      params: {},
      consumerKey: opts.consumerKey,
      consumerSecret: opts.consumerSecret,
      token: opts.accessToken,
      tokenSecret: opts.tokenSecret
    });
    return { ok: true, url: target.toString(), method: 'GET', headers: { Authorization: signed.header } };
  }
  return { ok: false, error: 'ricerca non prevista' };
}

/* Risultati normalizzati in alimenti compatibili con la libreria. */
function normalizeFoods(providerKey, payload) {
  const data = payload && typeof payload === 'object' ? payload : {};
  const out = [];
  if (providerKey === 'edamam') {
    const hints = Array.isArray(data.hints) ? data.hints : [];
    hints.forEach(function (hint) {
      const food = hint && hint.food ? hint.food : null;
      if (!food) return;
      const nutrients = food.nutrients || {};
      out.push({
        name: String(food.label || 'Alimento').slice(0, 120),
        kcal: Math.round(Number(nutrients.ENERC_KCAL) || 0),
        p: Math.round(Number(nutrients.PROCNT) || 0),
        c: Math.round(Number(nutrients.CHOCDF) || 0),
        fat: Math.round(Number(nutrients.FAT) || 0),
        fiber: Math.round(Number(nutrients.FIBTG) || 0),
        source: 'edamam'
      });
    });
    return out.slice(0, 12);
  }
  if (providerKey === 'nutritionix') {
    const foods = Array.isArray(data.foods) ? data.foods : [];
    foods.forEach(function (food) {
      const grams = Number(food.serving_weight_grams) || 0;
      if (!grams) return;
      const factor = 100 / grams;
      out.push({
        name: String(food.food_name || 'Alimento').slice(0, 120),
        kcal: Math.round((Number(food.nf_calories) || 0) * factor),
        p: Math.round((Number(food.nf_protein) || 0) * factor),
        c: Math.round((Number(food.nf_total_carbohydrate) || 0) * factor),
        fat: Math.round((Number(food.nf_total_fat) || 0) * factor),
        fiber: Math.round((Number(food.nf_dietary_fiber) || 0) * factor),
        source: 'nutritionix'
      });
    });
    return out.slice(0, 12);
  }
  if (providerKey === 'fatsecret') {
    const foods = data.foods && data.foods.food ? data.foods.food : [];
    (Array.isArray(foods) ? foods : [foods]).forEach(function (food) {
      if (!food) return;
      const description = String(food.food_description || 'per 100 g');
      const kcalMatch = /Calories:\s*(\d+)/i.exec(description);
      out.push({
        name: String(food.food_name || 'Alimento').slice(0, 120),
        kcal: kcalMatch ? Number(kcalMatch[1]) : 0,
        p: 0,
        c: 0,
        fat: 0,
        fiber: 0,
        source: 'fatsecret'
      });
    });
    return out.slice(0, 12);
  }
  return out;
}

function randomState(chars) {
  const wanted = Number(chars) > 0 ? Math.max(8, Math.min(64, Math.round(Number(chars)))) : 32;
  return crypto.randomBytes(Math.ceil(wanted / 2)).toString('hex').slice(0, wanted);
}

/* ---------------- accesso al fornitore AI con PKCE ----------------
   Il verifier resta sul server; al fornitore va solo la sfida SHA-256. Chi
   intercetta il codice di ritorno non può scambiarlo senza il verifier, quindi
   la chiave dell'account non si ruba dalla cronologia del browser. */
function pkceVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function pkceChallenge(verifier) {
  return crypto.createHash('sha256').update(String(verifier || ''), 'utf8').digest('base64url');
}

function pkceAuthorizeUrl(options) {
  const opts = options || {};
  const callbackUrl = String(opts.callbackUrl || '');
  const verifier = String(opts.verifier || '');
  if (!/^https:\/\/[^\s]+$/.test(callbackUrl)) return { ok: false, error: 'il ritorno deve essere un indirizzo HTTPS' };
  if (!verifier) return { ok: false, error: 'manca il verifier dell’accesso' };
  const url = new URL(PROVIDERS.openrouter.authorizeUrl);
  url.searchParams.set('callback_url', callbackUrl);
  url.searchParams.set('code_challenge', pkceChallenge(verifier));
  url.searchParams.set('code_challenge_method', 'S256');
  if (opts.state) url.searchParams.set('state', String(opts.state));
  if (opts.label) url.searchParams.set('key_label', String(opts.label).slice(0, 40));
  return { ok: true, url: url.toString() };
}

/* Scambio del codice: la richiesta si costruisce qui e la esegue il server. */
function pkceTokenRequest(options) {
  const opts = options || {};
  const code = String(opts.code || '');
  const verifier = String(opts.verifier || '');
  if (!code) return { ok: false, error: 'manca il codice di autorizzazione' };
  if (!verifier) return { ok: false, error: 'manca il verifier dell’accesso' };
  return {
    ok: true,
    url: PROVIDERS.openrouter.tokenUrl,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ code: code, code_verifier: verifier, code_challenge_method: 'S256' })
  };
}

/* La chiave che torna vale per l'account della persona: vuota o troppo corta
   non si accetta, perché un collegamento rotto è peggio di nessun collegamento. */
function normalizePkceKey(payload) {
  const key = payload && typeof payload === 'object' ? String(payload.key || '').trim() : '';
  if (!key || key.length < 8 || key.length > 200) {
    return { ok: false, error: 'il fornitore non ha restituito una chiave valida' };
  }
  return { ok: true, key: key };
}

module.exports = {
  TRAINING,
  NUTRITION,
  MESSAGING,
  PROVIDERS,
  percentEncode,
  signOAuth1,
  nonce,
  credentials,
  providerList,
  authorizeUrl,
  tokenRequest,
  refreshRequest,
  revokeRequest,
  normalizeToken,
  needsRefresh,
  requestTokenRequest,
  accessTokenRequest,
  oauth1AuthorizeUrl,
  parseIsoDuration,
  normalizeActivity,
  activityRequest,
  whoopProfileRequest,
  whoopCollectionRequest,
  normalizeWhoopData,
  garminTokenRequest,
  garminTokenExpiry,
  garminHealthRequest,
  normalizeGarminHealth,
  nutritionSearch,
  normalizeFoods,
  randomState,
  pkceVerifier,
  pkceChallenge,
  pkceAuthorizeUrl,
  pkceTokenRequest,
  normalizePkceKey
};
