'use strict';

/* Open Health Sync: collegamento a un'istanza OHS con URL e chiave API (e
   webhook firmato facoltativo). Qui sta la logica pura — validazione,
   indirizzi, verifica delle firme Standard Webhooks e normalizzazione dei dati
   in misure salute e attività — senza rete: le rotte la usano e le prove la
   esercitano da sole. */

const crypto = require('crypto');

const PROVIDER = 'openhealthsync';
const SOURCE_LABEL = 'Open Health Sync';
const SHARED_ENV = { baseUrl: 'OPENHEALTHSYNC_BASE_URL', apiKey: 'OPENHEALTHSYNC_API_KEY' };
const WEBHOOK_PATH = '/api/connections/openhealthsync/hook';
const WEBHOOK_TOLERANCE_SECONDS = 300;
const WEBHOOK_EVENT_TYPES = [
  'data.written', 'data.deleted', 'data.erased', 'consent.granted', 'consent.revoked',
  'connection.needs_reauth', 'connection.broken', 'connection.restored'
];
const SYNC_EVENTS = ['data.written', 'data.deleted', 'data.erased', 'consent.granted', 'consent.revoked', 'connection.restored'];

/* Le quantità che Fuel Coach sa leggere da OHS, con la categoria di consenso
   che le governa e le cifre con cui si conservano. */
const SAMPLE_TYPES = [
  { type: 'body_mass', key: 'weight', category: 'body', digits: 1 },
  { type: 'body_fat_percentage', key: 'bodyFat', category: 'body', digits: 1 },
  { type: 'lean_body_mass', key: 'leanMass', category: 'body', digits: 1 },
  { type: 'blood_glucose', key: 'glucose', category: 'glucose', digits: 0 },
  { type: 'resting_heart_rate', key: 'rhr', category: 'heart', digits: 0 },
  { type: 'hrv_rmssd', key: 'hrv', category: 'heart', digits: 0 }
];

function text(value) {
  return value === null || value === undefined ? '' : String(value).trim();
}

function number(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return isFinite(parsed) ? parsed : null;
}

function round(value, digits) {
  const factor = Math.pow(10, digits || 0);
  return Math.round(Number(value) * factor) / factor;
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function normalizeBaseUrl(raw) {
  const value = text(raw);
  if (!value) return { ok: false, error: 'incolla l’indirizzo della tua istanza Open Health Sync' };
  if (value.length > 300) return { ok: false, error: 'l’indirizzo di Open Health Sync è troppo lungo' };
  let url;
  try {
    url = new URL(value);
  } catch (e) {
    return { ok: false, error: 'l’indirizzo di Open Health Sync non è valido' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { ok: false, error: 'l’indirizzo di Open Health Sync deve cominciare con https:// (o http:// per un’istanza locale)' };
  }
  if (url.username || url.password) return { ok: false, error: 'l’indirizzo di Open Health Sync non deve contenere nome utente o password' };
  if (url.search || url.hash) return { ok: false, error: 'l’indirizzo di Open Health Sync non deve avere parametri o frammenti' };
  return { ok: true, baseUrl: url.origin + url.pathname.replace(/\/+$/, '') };
}

function normalizeApiKey(raw) {
  const value = text(raw);
  if (!value) return { ok: false, error: 'incolla la chiave API di Open Health Sync (ohs_sk_…)' };
  if (/^ohs_ut_/.test(value)) return { ok: false, error: 'serve la chiave API dell’istanza (ohs_sk_…), non un token utente' };
  if (value.length > 200 || !/^ohs_sk_[A-Za-z0-9+/=_-]{8,}$/.test(value)) {
    return { ok: false, error: 'la chiave API di Open Health Sync deve cominciare con ohs_sk_' };
  }
  return { ok: true, apiKey: value };
}

function cleanUserRef(raw) {
  const value = text(raw);
  if (value.length > 120 || /[\u0000-\u001f]/.test(value)) return { ok: false, error: 'l’utente Open Health Sync indicato non è valido' };
  return { ok: true, userRef: value };
}

function normalizeWebhookSecret(raw) {
  const value = text(raw);
  if (!value) return { ok: false, error: 'incolla il segreto del webhook (whsec_…)' };
  if (!value.startsWith('whsec_')) return { ok: false, error: 'il segreto del webhook deve cominciare con whsec_' };
  const encoded = value.slice(6);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return { ok: false, error: 'il segreto del webhook non è un valore base64 valido' };
  if (Buffer.from(encoded, 'base64').length < 8) return { ok: false, error: 'il segreto del webhook è troppo corto' };
  return { ok: true, secret: value };
}

function cleanConfig(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const base = normalizeBaseUrl(raw.baseUrl !== undefined ? raw.baseUrl : raw.url);
  if (!base.ok) return base;
  const key = normalizeApiKey(raw.apiKey !== undefined ? raw.apiKey : raw.key);
  if (!key.ok) return key;
  const ref = cleanUserRef(raw.user !== undefined ? raw.user : (raw.userRef !== undefined ? raw.userRef : raw.externalRef));
  if (!ref.ok) return ref;
  let webhookSecret = '';
  if (text(raw.webhookSecret)) {
    const secret = normalizeWebhookSecret(raw.webhookSecret);
    if (!secret.ok) return secret;
    webhookSecret = secret.secret;
  }
  return { ok: true, baseUrl: base.baseUrl, apiKey: key.apiKey, userRef: ref.userRef, webhookSecret: webhookSecret };
}

/* Istanza condivisa configurata una volta dal servizio (variabili d'ambiente):
   l'atleta non crea né indirizzo né chiave, preme solo Collega. */
function sharedConfig(env) {
  const source = env || process.env || {};
  const baseRaw = text(source[SHARED_ENV.baseUrl]);
  const keyRaw = text(source[SHARED_ENV.apiKey]);
  if (!baseRaw && !keyRaw) return { ok: false, configured: false, missing: [SHARED_ENV.baseUrl, SHARED_ENV.apiKey] };
  if (!baseRaw) return { ok: false, configured: false, missing: [SHARED_ENV.baseUrl], error: 'manca ' + SHARED_ENV.baseUrl };
  if (!keyRaw) return { ok: false, configured: false, missing: [SHARED_ENV.apiKey], error: 'manca ' + SHARED_ENV.apiKey };
  const config = cleanConfig({ baseUrl: baseRaw, apiKey: keyRaw });
  if (!config.ok) return { ok: false, configured: false, error: config.error };
  return { ok: true, configured: true, baseUrl: config.baseUrl, apiKey: config.apiKey, source: 'env' };
}

function authHeaders(apiKey) {
  return { Authorization: 'Bearer ' + text(apiKey), Accept: 'application/json' };
}

function apiUrl(baseUrl, path, params) {
  const base = text(baseUrl).replace(/\/+$/, '');
  const suffix = path.charAt(0) === '/' ? path : '/' + path;
  const query = [];
  const values = params && typeof params === 'object' ? params : {};
  Object.keys(values).forEach(function (key) {
    const value = values[key];
    if (value === undefined || value === null || value === '') return;
    query.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(value)));
  });
  return base + suffix + (query.length ? '?' + query.join('&') : '');
}

function webhookUrl(baseOrigin, athleteId) {
  const origin = text(baseOrigin).replace(/\/+$/, '');
  return origin + WEBHOOK_PATH + '?athlete=' + encodeURIComponent(text(athleteId));
}

/* Standard Webhooks: `v1,` + base64 HMAC-SHA256 di
   `{webhook-id}.{webhook-timestamp}.{body}` con il segreto, dopo `whsec_`,
   decodificato da base64. */
function signWebhook(secret, id, timestamp, body) {
  const parsed = normalizeWebhookSecret(secret);
  if (!parsed.ok) return '';
  const key = Buffer.from(parsed.secret.slice(6), 'base64');
  const payload = text(id) + '.' + String(timestamp) + '.' + (body === null || body === undefined ? '' : String(body));
  return 'v1,' + crypto.createHmac('sha256', key).update(payload).digest('base64');
}

function verifyWebhook(secret, headers, body, nowSeconds) {
  const parsed = normalizeWebhookSecret(secret);
  if (!parsed.ok) return { ok: false, error: 'segreto del webhook non valido' };
  const source = headers && typeof headers === 'object' ? headers : {};
  function header(name) {
    const lower = name.toLowerCase();
    if (source[lower] !== undefined) return String(source[lower]);
    const keys = Object.keys(source);
    for (let i = 0; i < keys.length; i += 1) {
      if (keys[i].toLowerCase() === lower) return String(source[keys[i]]);
    }
    return '';
  }
  const id = header('webhook-id').trim();
  const timestamp = header('webhook-timestamp').trim();
  const signature = header('webhook-signature').trim();
  if (!id || !timestamp || !signature) return { ok: false, error: 'firma del webhook mancante' };
  const sent = Number(timestamp);
  if (!isFinite(sent) || Math.floor(sent) !== sent) return { ok: false, error: 'timestamp del webhook non valido' };
  const now = Number(nowSeconds) || Math.floor(Date.now() / 1000);
  if (Math.abs(now - sent) > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, error: 'timestamp del webhook fuori dalla finestra di 5 minuti' };
  const expected = signWebhook(parsed.secret, id, timestamp, body);
  const expectedBuf = Buffer.from(expected);
  let match = false;
  signature.split(/\s+/).filter(Boolean).forEach(function (candidate) {
    const buf = Buffer.from(candidate);
    if (buf.length === expectedBuf.length && crypto.timingSafeEqual(buf, expectedBuf)) match = true;
  });
  if (!match) return { ok: false, error: 'firma del webhook non valida' };
  return { ok: true, id: id, timestamp: sent };
}

function webhookSyncDue(type) {
  return SYNC_EVENTS.indexOf(String(type || '')) >= 0;
}

function dateInZone(ms, zone) {
  if (!isFinite(ms)) return '';
  const name = text(zone) || 'UTC';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: name, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date(ms));
    let year = '';
    let month = '';
    let day = '';
    parts.forEach(function (part) {
      if (part.type === 'year') year = part.value;
      else if (part.type === 'month') month = part.value;
      else if (part.type === 'day') day = part.value;
    });
    if (year && month && day) return year + '-' + month + '-' + day;
  } catch (e) { /* fuso non valido: si usa UTC */ }
  return new Date(ms).toISOString().slice(0, 10);
}

function zoneOf(record, fallback) {
  const meta = record && record.metadata && typeof record.metadata === 'object' ? record.metadata : {};
  const zone = typeof meta.timezone === 'string' ? meta.timezone.trim() : '';
  return zone || fallback || 'UTC';
}

/* Consenso per sorgente e categoria: una sorgente senza consenso registrato
   permette tutto (come fa OHS); una sorgente con consenso registrato permette
   solo le categorie concesse. */
function consentAllows(consents, provider, category) {
  const list = consents && Array.isArray(consents.data) ? consents.data : (Array.isArray(consents) ? consents : []);
  if (!list.length) return true;
  const name = text(provider);
  if (!name) return true;
  const source = list.find(function (row) { return row && text(row.provider) === name; });
  if (!source) return true;
  const categories = Array.isArray(source.categories) ? source.categories : [];
  const row = categories.find(function (item) { return item && item.category === category; });
  return !!(row && row.granted === true);
}

function sportOf(raw) {
  const value = String(raw || '').toLowerCase();
  if (/run|corsa|trail|jog/.test(value)) return 'corsa';
  if (/ride|cycl|bike|biking|ciclismo|virtualride/.test(value)) return 'ciclismo';
  if (/swim|nuoto/.test(value)) return 'nuoto';
  if (/strength|weight|palestra/.test(value)) return 'palestra';
  return 'altro';
}

/* I dati letti da OHS diventano righe giornaliere di `athlete.metrics` (con la
   data locale dell'utente) e attività del modello unico. Nessun valore
   inventato: si tengono solo i campi presenti e concessi dal consenso. */
function normalizeData(payloads) {
  const data = payloads && typeof payloads === 'object' ? payloads : {};
  const user = data.user && typeof data.user === 'object' ? data.user : {};
  const timezone = typeof user.timezone === 'string' && user.timezone.trim() ? user.timezone.trim() : 'UTC';
  const consents = data.consents || null;
  const byDate = {};

  function rowFor(date) {
    if (!isDate(date)) return null;
    if (!byDate[date]) byDate[date] = { date: date };
    return byDate[date];
  }
  function put(row, key, value) {
    if (!row || value === null || value === undefined) return;
    if (row[key] === undefined || row[key] === null) row[key] = value;
  }

  (Array.isArray(data.daily) ? data.daily : []).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const row = rowFor(String(item.date || '').slice(0, 10));
    if (!row) return;
    const sources = item.sources && typeof item.sources === 'object' ? item.sources : {};
    function providerFor(field) {
      return sources[field] || item.provider || item.source || '';
    }
    [
      ['resting_hr', 'rhr', 'heart', 0],
      ['hrv_avg_ms', 'hrv', 'heart', 0],
      ['recovery_score', 'recovery', 'heart', 0],
      ['strain_score', 'strain', 'activity', 1]
    ].forEach(function (def) {
      const value = number(item[def[0]]);
      if (value === null) return;
      if (!consentAllows(consents, providerFor(def[0]), def[2])) return;
      put(row, def[1], round(value, def[3]));
    });
  });

  /* Del sonno si prende la sessione più lunga del giorno (di solito la notte,
     non un pisolino), attribuita al giorno della sveglia nel fuso dell'utente. */
  const sleepByDate = {};
  (Array.isArray(data.sleep) ? data.sleep : []).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const provider = item.provider || item.source || '';
    if (!consentAllows(consents, provider, 'sleep')) return;
    const endMs = Date.parse(item.bedtime_end || item.bedtime_start || '');
    if (!isFinite(endMs)) return;
    const date = dateInZone(endMs, zoneOf(item, timezone));
    if (!isDate(date)) return;
    let seconds = number(item.total_sleep_seconds);
    if (seconds === null) {
      const deep = number(item.deep_sleep_seconds);
      const rem = number(item.rem_sleep_seconds);
      const light = number(item.light_sleep_seconds);
      if (deep !== null && rem !== null && light !== null) seconds = deep + rem + light;
    }
    if (seconds === null) {
      const startMs = Date.parse(item.bedtime_start || '');
      const awake = number(item.awake_seconds);
      if (isFinite(startMs) && awake !== null && endMs > startMs) seconds = (endMs - startMs) / 1000 - awake;
    }
    if (seconds === null || seconds <= 0) return;
    const entry = { seconds: seconds, hrv: null, rhr: null, spo2: null };
    if (consentAllows(consents, provider, 'heart')) {
      entry.hrv = number(item.hrv_avg_ms);
      entry.rhr = number(item.resting_hr);
    }
    if (consentAllows(consents, provider, 'respiratory')) entry.spo2 = number(item.spo2_avg);
    if (!sleepByDate[date] || seconds > sleepByDate[date].seconds) sleepByDate[date] = entry;
  });
  Object.keys(sleepByDate).forEach(function (date) {
    const row = rowFor(date);
    const entry = sleepByDate[date];
    const hours = round(entry.seconds / 3600, 1);
    if (hours > 0 && hours <= 24) put(row, 'sleep', hours);
    if (entry.hrv !== null) put(row, 'hrv', round(entry.hrv, 0));
    if (entry.rhr !== null) put(row, 'rhr', round(entry.rhr, 0));
    if (entry.spo2 !== null) put(row, 'spo2', round(entry.spo2, 0));
  });

  const latest = {};
  SAMPLE_TYPES.forEach(function (def) {
    const list = data.samples && Array.isArray(data.samples[def.type]) ? data.samples[def.type] : [];
    list.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      const value = number(item.value);
      if (value === null) return;
      const provider = item.provider || item.source || '';
      if (!consentAllows(consents, provider, def.category)) return;
      const ms = Date.parse(item.start_date || item.end_date || '');
      if (!isFinite(ms)) return;
      const date = dateInZone(ms, zoneOf(item, timezone));
      if (!isDate(date)) return;
      if (!latest[def.key]) latest[def.key] = {};
      const previous = latest[def.key][date];
      if (!previous || ms >= previous.ms) latest[def.key][date] = { ms: ms, value: round(value, def.digits) };
    });
  });
  Object.keys(latest).forEach(function (key) {
    Object.keys(latest[key]).forEach(function (date) {
      put(rowFor(date), key, latest[key][date].value);
    });
  });

  const workouts = [];
  (Array.isArray(data.workouts) ? data.workouts : []).forEach(function (item) {
    if (!item || typeof item !== 'object') return;
    const provider = item.provider || item.source || '';
    if (!consentAllows(consents, provider, 'activity')) return;
    const startMs = Date.parse(item.start_date || '');
    if (!isFinite(startMs)) return;
    const date = dateInZone(startMs, zoneOf(item, timezone));
    if (!isDate(date)) return;
    const external = text(item.external_id || item.id);
    if (!external) return;
    const id = 'ohs_' + (external.length > 60 ? crypto.createHash('sha1').update(external).digest('hex').slice(0, 20) : external);
    const type = text(item.activity_type).replace(/_/g, ' ');
    const endMs = Date.parse(item.end_date || '');
    let seconds = number(item.duration_s);
    if (seconds === null && isFinite(endMs) && endMs > startMs) seconds = (endMs - startMs) / 1000;
    const distanceM = number(item.distance_m);
    const avgHr = number(item.avg_heart_rate);
    const maxHr = number(item.max_heart_rate);
    const elevation = number(item.elevation_gain_m);
    workouts.push({
      id: id,
      source: PROVIDER,
      date: date,
      name: (type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Allenamento Open Health Sync').slice(0, 120),
      sport: sportOf(type),
      duration: seconds === null ? 0 : Math.max(0, Math.round(seconds / 60)),
      distance: distanceM === null ? 0 : Math.round(distanceM / 100) / 10,
      avgHr: avgHr === null ? null : Math.round(avgHr),
      maxHr: maxHr === null ? null : Math.round(maxHr),
      avgPower: null,
      elevation: elevation === null ? null : Math.round(elevation),
      notes: ('Open Health Sync' + (provider ? ' · ' + provider : '')).slice(0, 300)
    });
  });

  const rows = Object.keys(byDate).sort().map(function (date) {
    const row = byDate[date];
    const values = Object.keys(row).filter(function (key) { return key !== 'date'; });
    return values.length ? row : null;
  }).filter(Boolean);
  return { rows: rows, workouts: workouts, counts: { rows: rows.length, workouts: workouts.length } };
}

module.exports = {
  PROVIDER: PROVIDER,
  SOURCE_LABEL: SOURCE_LABEL,
  SHARED_ENV: SHARED_ENV,
  WEBHOOK_PATH: WEBHOOK_PATH,
  WEBHOOK_EVENT_TYPES: WEBHOOK_EVENT_TYPES,
  SAMPLE_TYPES: SAMPLE_TYPES,
  normalizeBaseUrl: normalizeBaseUrl,
  normalizeApiKey: normalizeApiKey,
  normalizeWebhookSecret: normalizeWebhookSecret,
  cleanConfig: cleanConfig,
  sharedConfig: sharedConfig,
  authHeaders: authHeaders,
  apiUrl: apiUrl,
  webhookUrl: webhookUrl,
  signWebhook: signWebhook,
  verifyWebhook: verifyWebhook,
  webhookSyncDue: webhookSyncDue,
  normalizeData: normalizeData
};
