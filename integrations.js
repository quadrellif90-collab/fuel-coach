'use strict';

const crypto = require('crypto');
const zlib = require('zlib');
const activityAnalysis = require('./activity-analysis.js');
const PUBMED_URL = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const cache = new Map();

function normalizeSport(type) {
  var value = String(type || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (/run|running|trail|jog|corsa/.test(value)) return 'corsa';
  if (/ride|cycling|bike|biking|ciclismo|gravel/.test(value)) return 'ciclismo';
  return 'altro';
}

function stableActivityId(prefix, value) {
  var input = Buffer.isBuffer(value) ? value : String(value || '');
  return prefix + '_' + crypto.createHash('sha256').update(input).digest('hex').slice(0, 20);
}

/* Posizione GPS e istante di inizio dell’attività: servono al meteo e alla
   direzione del vento. Coordinate finite nei limiti; valori assenti restano
   assenti (nessun punto inventato). */
function cleanGps(latValue, lonValue) {
  var lat = Number(latValue);
  var lon = Number(lonValue);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat: Math.round(lat * 1000000) / 1000000, lon: Math.round(lon * 1000000) / 1000000 };
}

function activityGpsOf(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (Array.isArray(raw.start_latlng) && raw.start_latlng.length >= 2) {
    return cleanGps(raw.start_latlng[0], raw.start_latlng[1]);
  }
  if (raw.gps && typeof raw.gps === 'object') return cleanGps(raw.gps.lat, raw.gps.lon);
  if (raw.start_lat != null || raw.start_lng != null) return cleanGps(raw.start_lat, raw.start_lng);
  return null;
}

function activityStartedAtOf(value) {
  if (value == null || value === '') return '';
  var date = new Date(typeof value === 'number' ? value : String(value));
  return isNaN(date.getTime()) ? '' : date.toISOString();
}

function mergeActivities(existing, incoming) {
  var byId = new Map();
  (Array.isArray(existing) ? existing : []).forEach(function (activity) {
    if (activity && activity.id != null) byId.set(String(activity.id), activity);
  });
  (Array.isArray(incoming) ? incoming : []).forEach(function (activity) {
    if (!activity || activity.id == null) return;
    var id = String(activity.id);
    var previous = byId.get(id);
    var merged = Object.assign({}, previous || {}, activity, {
      id: id,
      sport: activity.sport || normalizeSport(activity.type)
    });
    if (previous && previous.review && !activity.review) merged.review = previous.review;
    /* Una correzione dei picchi fatta dall’atleta o dal coach resta sulla
       traccia: la sincronizzazione non riporta indietro i valori originali. */
    if (previous && previous.sampleFix) {
      if (previous.samples) merged.samples = previous.samples;
      else delete merged.samples;
      merged.sampleFix = previous.sampleFix;
    }
    byId.set(id, merged);
  });
  return Array.from(byId.values()).sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
}

async function requestJson(url, options) {
  const response = await fetch(url, Object.assign({ signal: AbortSignal.timeout(12000) }, options || {}));
  if (!response.ok) {
    const error = new Error(response.status === 429
      ? 'limite temporaneo della fonte raggiunto, riprova tra poco'
      : 'la fonte esterna ha risposto HTTP ' + response.status);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function cached(key, ttl, loader) {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.value;
  const value = await loader();
  cache.set(key, { value: value, expires: now + ttl });
  if (cache.size > 100) {
    const first = cache.keys().next().value;
    cache.delete(first);
  }
  return value;
}

function nutrient(food, id, name) {
  const rows = Array.isArray(food.foodNutrients) ? food.foodNutrients : [];
  const match = rows.find((row) => Number(row.nutrientId || (row.nutrient && row.nutrient.id)) === id) ||
    rows.find((row) => String(row.nutrientName || (row.nutrient && row.nutrient.name) || '').toLowerCase() === name.toLowerCase());
  return match && match.value != null && match.value !== '' && Number.isFinite(Number(match.value))
    ? Number(match.value)
    : null;
}

/* L'identificativo dell'app nelle chiamate a Open Food Facts: la loro guida
   chiede uno User-Agent che dica chi chiama, e le richieste senza vengono
   rallentate o rifiutate. */
function appAgent() {
  return 'FuelCoach/3.5 (https://github.com/quadrellif90-collab/fuel-coach; app di nutrizione sportiva)';
}

function numOrNull(value) {
  return value != null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

/* Gli allergeni di Open Food Facts arrivano in inglese: si riportano in italiano
   perché l'atleta li legga subito. */
const ALLERGENS_IT = {
  gluten: 'glutine', milk: 'latte', eggs: 'uova', nuts: 'frutta a guscio', peanuts: 'arachidi',
  soybeans: 'soia', fish: 'pesce', crustaceans: 'crostacei', molluscs: 'molluschi',
  celery: 'sedano', mustard: 'senape', sesame: 'sesamo', sulphites: 'solfiti', lupin: 'lupini'
};

function allergensLabel(tags) {
  var list = (Array.isArray(tags) ? tags : []).slice(0, 6).map(function (tag) {
    var key = String(tag || '').replace(/^..:/, '').toLowerCase();
    return ALLERGENS_IT[key] || key;
  }).filter(Boolean);
  return list.length ? list.join(', ') : '';
}

/* Tracce, additivi, ingredienti e punteggi di Open Food Facts: se la fonte
   non li dichiara restano vuoti (o null per NOVA), senza valori inventati. */
function offTagList(tags, format) {
  var list = (Array.isArray(tags) ? tags : []).slice(0, 20).map(function (tag) {
    var key = String(tag || '').replace(/^[a-z]{2}:/i, '').trim();
    return key ? format(key) : '';
  }).filter(Boolean);
  return list.join(', ');
}

function offTracesLabel(product) {
  var tags = offTagList(product && product.traces_tags, function (key) {
    return ALLERGENS_IT[key.toLowerCase()] || key.toLowerCase();
  });
  if (tags) return tags.slice(0, 350);
  var direct = String((product && product.traces) || '').trim();
  if (!direct) return '';
  var mapped = direct.split(/[,;]+/).map(function (part) {
    var raw = part.trim();
    var key = raw.replace(/^[a-z]{2}:/i, '').trim().toLowerCase();
    return key && ALLERGENS_IT[key] ? ALLERGENS_IT[key] : raw;
  }).filter(Boolean).join(', ');
  return mapped.slice(0, 350);
}

function offAdditivesLabel(product) {
  var tags = offTagList(product && product.additives_tags, function (key) {
    var lower = key.toLowerCase();
    return /^e\d+[a-z]?$/.test(lower) ? lower.toUpperCase() : key.replace(/-/g, ' ');
  });
  if (tags) return tags.slice(0, 300);
  return String((product && product.additives) || '').trim().slice(0, 300);
}

function offGrade(value, allowF) {
  var grade = String(value || '').trim().toLowerCase();
  return (allowF ? /^[a-f]$/ : /^[a-e]$/).test(grade) ? grade.toUpperCase() : '';
}

function offNova(value) {
  var number = Number(value);
  return Number.isInteger(number) && number >= 1 && number <= 4 ? number : null;
}

function offExtras(product) {
  var p = product && typeof product === 'object' ? product : {};
  return {
    traces: offTracesLabel(p),
    additives: offAdditivesLabel(p),
    ingredients: String(p.ingredients_text_it || p.ingredients_text || '').trim().slice(0, 2000),
    nutriScore: offGrade(p.nutriscore_grade || p.nutrition_grades),
    nova: offNova(p.nova_group),
    greenScore: offGrade(p.ecoscore_grade || p.environmental_score_grade, true)
  };
}

/* Voce alimento uniforme per il client, qualunque sia la fonte. */
function offProductToFood(product) {
  var n = (product && product.nutriments) || {};
  var code = String((product && (product.code || product._id)) || '').trim();
  var name = String((product && (product.product_name_it || product.product_name || product.generic_name)) || '').trim();
  var brands = product && Array.isArray(product.brands) ? product.brands.filter(Boolean)[0] : '';
  var label = brands && name.toLowerCase().indexOf(String(brands).toLowerCase()) < 0 ? name + ' (' + brands + ')' : name;
  var sodiumG = numOrNull(n['sodium_100g']);
  var kcal = numOrNull(n['energy-kcal_100g']);
  if (kcal == null && numOrNull(n['energy_100g']) != null) kcal = Math.round(Number(n['energy_100g']) / 4.184);
  var extras = offExtras(product);
  return {
    id: code,
    source: 'off',
    name: label || 'Alimento senza nome',
    category: String((product && product.categories) || '').split(',')[0].trim(),
    dataType: 'Open Food Facts',
    kcal: kcal,
    p: numOrNull(n['proteins_100g']),
    c: numOrNull(n['carbohydrates_100g']),
    fat: numOrNull(n['fat_100g']),
    fiber: numOrNull(n['fiber_100g']),
    sugar: numOrNull(n['sugars_100g']),
    sodium: sodiumG == null ? null : Math.round(sodiumG * 1000),
    allergens: allergensLabel(product && product.allergens_tags),
    traces: extras.traces,
    additives: extras.additives,
    ingredients: extras.ingredients,
    nutriScore: extras.nutriScore,
    nova: extras.nova,
    greenScore: extras.greenScore,
    sourceUrl: code ? 'https://world.openfoodfacts.org/product/' + encodeURIComponent(code) : ''
  };
}

/* Ricerca principale: il servizio di ricerca dedicato restituisce solo i campi
   richiesti (risposte piccole e veloci), il vecchio endpoint resta come ripiego. */
const OFF_SEARCH_V2 = 'https://search.openfoodfacts.org/search';

async function openFoodFactsSearchOnce(query, extraParams) {
  const url = new URL(extraParams && extraParams.legacy ? OFF_SEARCH_LEGACY : OFF_SEARCH_V2);
  if (extraParams && extraParams.legacy) {
    url.searchParams.set('search_terms', query);
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    url.searchParams.set('page_size', '15');
    url.searchParams.set('lc', 'it');
  } else {
    url.searchParams.set('q', query);
    url.searchParams.set('langs', 'it,en');
    url.searchParams.set('page_size', '15');
  }
  url.searchParams.set('fields', 'code,product_name,product_name_it,generic_name,brands,categories,nutriments,allergens_tags,traces_tags,traces,additives_tags,additives,ingredients_text,ingredients_text_it,nutriscore_grade,nova_group,ecoscore_grade,environmental_score_grade');
  const data = await requestJson(url.toString(), { headers: { 'User-Agent': appAgent(), 'Accept': 'application/json' } });
  const rows = Array.isArray(data && data.products) ? data.products : (Array.isArray(data && data.hits) ? data.hits : []);
  return rows.map(offProductToFood).filter(function (food) {
    return food.name && food.name !== 'Alimento senza nome' && food.kcal != null;
  });
}

/* ---------------- USDA FoodData Central (riserva gratuita, opzionale) ---------------- */

const USDA_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const USDA_NUTRIENTS = { kcal: 208, p: 203, fat: 204, c: 205, fiber: 291, sugar: 269, sodium: 307 };

async function searchUsdaFoods(query) {
  const key = String(process.env.USDA_API_KEY || '').trim() || 'DEMO_KEY';
  const url = new URL(USDA_URL);
  url.searchParams.set('api_key', key);
  url.searchParams.set('query', query);
  url.searchParams.set('pageSize', '15');
  url.searchParams.set('dataType', 'Foundation,SR Legacy,Survey (FNDDS)');
  const data = await requestJson(url.toString(), { headers: { 'Accept': 'application/json' } });
  const rows = Array.isArray(data && data.foods) ? data.foods : [];
  return rows.map(function (item) {
    const nutrients = Array.isArray(item.foodNutrients) ? item.foodNutrients : [];
    function pick(id) {
      const found = nutrients.find(function (n) { return Number(n.nutrientId) === id; });
      return found ? numOrNull(found.value) : null;
    }
    const per = String(item.servingSizeUnit || '').toLowerCase() === 'g' ? 100 : 100;
    return {
      id: String(item.fdcId),
      source: 'usda',
      name: String(item.description || 'Alimento senza nome').toLowerCase().replace(/\b\w/g, function (m) { return m.toUpperCase(); }),
      category: String(item.foodCategory || ''),
      dataType: 'USDA FoodData Central',
      kcal: pick(USDA_NUTRIENTS.kcal),
      p: pick(USDA_NUTRIENTS.p),
      c: pick(USDA_NUTRIENTS.c),
      fat: pick(USDA_NUTRIENTS.fat),
      fiber: pick(USDA_NUTRIENTS.fiber),
      sugar: pick(USDA_NUTRIENTS.sugar),
      sodium: pick(USDA_NUTRIENTS.sodium),
      sourceUrl: 'https://fdc.nal.usda.gov/food-details/' + encodeURIComponent(String(item.fdcId)) + '/nutrients',
      per: per
    };
  }).filter(function (food) { return food.name && food.kcal != null; });
}

/* ---------------- ricerca a cascata ---------------- */

/* Prova le fonti in ordine; la prima che risponde con risultati vince. Un
   guasto di una fonte non deve far fallire la ricerca: si passa alla
   successiva e si conserva il motivo per dirlo all'utente. */
async function searchFoods(query, options) {
  const opts = options || {};
  const text = String(query || '').trim().slice(0, 120);
  if (text.length < 2) return { foods: [], source: '', attempts: [], notice: '' };
  const attempts = [];
  const cacheKey = 'foods:' + text.toLowerCase();
  if (!opts.skipCache) {
    const hit = cache.get(cacheKey);
    if (hit && hit.expires > Date.now()) return hit.value;
  }

  /* Fonti online: solo Open Food Facts. USDA è esclusa (fonti italiane al
     centro); un chiamante può comunque chiederla esplicitamente. */
  const sources = Array.isArray(opts.sources) && opts.sources.length ? opts.sources : ['off'];
  for (const source of sources) {
    if (opts.only && opts.only !== source) continue;
    try {
      let foods;
      if (source === 'off') {
        foods = await cached('off2:' + text.toLowerCase(), 300000, function () {
          return openFoodFactsSearchOnce(text, {}).catch(function () {
            return openFoodFactsSearchOnce(text, { legacy: true });
          });
        });
      } else {
        foods = await cached('usda:' + text.toLowerCase(), 600000, function () { return searchUsdaFoods(text); });
      }
      attempts.push({ source: source, ok: true, count: foods.length });
      if (foods.length) {
        const result = { foods: foods, source: source, attempts: attempts, notice: '' };
        cache.set(cacheKey, { value: result, expires: Date.now() + 120000 });
        return result;
      }
    } catch (e) {
      attempts.push({ source: source, ok: false, error: String((e && e.message) || e).slice(0, 160) });
    }
  }

  /* Ripiego locale: il dataset incluso nell'app risponde sempre, anche offline. */
  const local = searchLocalFoods(text, opts.localFoods);
  attempts.push({ source: 'locale', ok: true, count: local.length });
  const failed = attempts.filter(function (a) { return a.source !== 'locale' && !a.ok; });
  return {
    foods: local,
    source: 'locale',
    attempts: attempts,
    notice: failed.length
      ? 'Le fonti online non hanno risposto (' + failed.map(function (a) { return a.source + ': ' + a.error; }).join('; ') + '): stai vedendo la libreria locale.'
      : (local.length ? 'Nessun risultato online: stai vedendo la libreria locale.' : '')
  };
}

/* Ricerca nel dataset dell'app: utile come ripiego e per i nomi italiani. */
function searchLocalFoods(query, foods) {
  const seed = require('./data.js');
  const source = Array.isArray(foods) && foods.length ? foods : seed.DEFAULT_FOODS;
  const words = String(query || '').toLowerCase().split(/\s+/).filter(function (w) { return w.length > 1; });
  if (!words.length) return [];
  return source.filter(function (food) {
    if (!food || !food.name) return false;
    const hay = String(food.name).toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }).slice(0, 15).map(function (food) {
    return {
      id: String(food.id),
      libraryId: String(food.id),
      source: 'local',
      name: food.name,
      category: food.cat || '',
      dataType: 'Libreria Fuel Coach',
      kcal: food.kcal, p: food.p, c: food.c, fat: food.fat,
      fiber: food.fiber, sugar: food.sugar, sodium: food.sodium,
      sourceUrl: ''
    };
  });
}

async function searchPubMed(query) {
  const normalized = query.trim().toLowerCase();
  return cached('pubmed:' + normalized, 600000, async () => {
    const searchUrl = new URL('esearch.fcgi', PUBMED_URL);
    searchUrl.searchParams.set('db', 'pubmed');
    searchUrl.searchParams.set('term', query);
    searchUrl.searchParams.set('retmode', 'json');
    searchUrl.searchParams.set('retmax', '12');
    searchUrl.searchParams.set('sort', 'pub+date');
    const search = await requestJson(searchUrl.toString());
    const ids = search && search.esearchresult && search.esearchresult.idlist;
    if (!Array.isArray(ids) || !ids.length) return [];

    const summaryUrl = new URL('esummary.fcgi', PUBMED_URL);
    summaryUrl.searchParams.set('db', 'pubmed');
    summaryUrl.searchParams.set('id', ids.join(','));
    summaryUrl.searchParams.set('retmode', 'json');
    const summary = await requestJson(summaryUrl.toString());
    const result = summary && summary.result ? summary.result : {};

    return ids.map((id) => {
      const item = result[id] || {};
      const doi = (item.articleids || []).filter((x) => x.idtype === 'doi').map((x) => x.value)[0] || '';
      const pubdate = String(item.pubdate || '');
      const yearMatch = pubdate.match(/\b(?:19|20)\d{2}\b/);
      return {
        pmid: String(id),
        title: String(item.title || 'Titolo non disponibile').replace(/\.$/, ''),
        year: yearMatch ? yearMatch[0] : '',
        journal: item.fulljournalname || item.source || '',
        authors: (item.authors || []).slice(0, 4).map((author) => author.name).filter(Boolean),
        doi: doi,
        url: 'https://pubmed.ncbi.nlm.nih.gov/' + encodeURIComponent(String(id)) + '/'
      };
    });
  });
}

const OFF_SEARCH_URL = 'https://world.openfoodfacts.org/cgi/search.pl';
const OFF_SEARCH_LEGACY = OFF_SEARCH_URL;

async function searchOpenFoodFacts(query) {
  const normalized = query.trim().toLowerCase();
  if (normalized.length < 2) return [];
  return cached('off:' + normalized, 120000, async () => {
    const url = new URL(OFF_SEARCH_URL);
    url.searchParams.set('search_terms', query);
    url.searchParams.set('search_simple', '1');
    url.searchParams.set('action', 'process');
    url.searchParams.set('json', '1');
    url.searchParams.set('page_size', '12');
    url.searchParams.set('lc', 'it');
    url.searchParams.set('fields', 'code,product_name,product_name_it,generic_name,brands,categories,nutriments,allergens_tags,traces_tags,traces,additives_tags,additives,ingredients_text,ingredients_text_it,nutriscore_grade,nova_group,ecoscore_grade,environmental_score_grade');
    const data = await requestJson(url.toString(), { headers: { 'User-Agent': appAgent(), 'Accept': 'application/json' } });
    const products = Array.isArray(data && data.products) ? data.products : [];
    return products.map((product) => {
      const n = (product && product.nutriments) || {};
      const numOrNull = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
      const code = String(product.code || product._id || product.id || '').trim();
      const name = String(product.product_name_it || product.product_name || product.generic_name || 'Alimento senza nome').trim();
      const sodiumG = numOrNull(n['sodium_100g']);
      const extras = offExtras(product);
      return {
        id: code || name,
        source: 'off',
        name: name,
        category: String(product.categories || product.category || '').split(',')[0].trim(),
        dataType: 'Open Food Facts',
        kcal: numOrNull(n['energy-kcal_100g']),
        p: numOrNull(n['proteins_100g']),
        c: numOrNull(n['carbohydrates_100g']),
        fat: numOrNull(n['fat_100g']),
        fiber: numOrNull(n['fiber_100g']),
        sugar: numOrNull(n['sugars_100g']),
        sodium: sodiumG == null ? null : Math.round(sodiumG * 1000),
        traces: extras.traces,
        additives: extras.additives,
        ingredients: extras.ingredients,
        nutriScore: extras.nutriScore,
        nova: extras.nova,
        greenScore: extras.greenScore,
        sourceUrl: code ? 'https://world.openfoodfacts.org/product/' + encodeURIComponent(code) : ''
      };
    });
  });
}

/* Webhook Strava: due cose pure, così `test/strava-webhook.test.js` le prova.
   - `stravaWebhookVerify`: la verifica all'iscrizione, con il token del server;
   - `stravaEventOf`: quali eventi toccano il diario e di quale atleta.
   Gli altri eventi si ignorano invece di sbagliare: Strava ne manda molti. */
function stravaWebhookVerify(search, expected) {
  const params = new URLSearchParams(String(search == null ? '' : search).replace(/^\?/, ''));
  const mode = String(params.get('hub.mode') || '');
  const given = String(params.get('hub.verify_token') || '');
  const expectedToken = String(expected || '');
  const challenge = String(params.get('hub.challenge') || '');
  if (mode !== 'subscribe') return { ok: false, error: 'modo non valido' };
  if (!expectedToken) return { ok: false, error: 'manca il token di verifica sul server' };
  if (given !== expectedToken) return { ok: false, error: 'token di verifica diverso' };
  if (!challenge) return { ok: false, error: 'manca la sfida da restituire' };
  return { ok: true, challenge: challenge };
}

function stravaEventOf(body) {
  const b = body && typeof body === 'object' ? body : {};
  const objectType = String(b.object_type || '');
  const aspect = String(b.aspect_type || '');
  const ownerId = String(b.owner_id || '').trim();
  if (!ownerId) return { handle: false, reason: 'manca il proprietario' };
  const objectId = String(b.object_id || '');
  if (objectType === 'activity') {
    if (aspect === 'create' || aspect === 'update') return { handle: true, action: 'sync', ownerId: ownerId, objectId: objectId };
    /* Attività cancellata su Strava: si toglie anche dal diario locale. */
    if (aspect === 'delete') return { handle: true, action: 'delete', ownerId: ownerId, objectId: objectId };
    return { handle: false, reason: 'evento non gestito' };
  }
  /* L'atleta toglie l'accesso a Fuel Coach da Strava: l'integrazione si
     chiude, così il servizio non continua a usare un token revocato. */
  if (objectType === 'athlete' && aspect === 'update' &&
      b.updates && String(b.updates.authorized || '') === 'false') {
    return { handle: true, action: 'disconnect', ownerId: ownerId, objectId: objectId };
  }
  return { handle: false, reason: 'evento non gestito' };
}

module.exports = {
  searchPubMed,
  searchOpenFoodFacts,
  searchOpenFoodFactsByBarcode,
  stravaWebhookVerify,
  stravaEventOf,
  searchFoods,
  searchLocalFoods,
  searchUsdaFoods,
  fetchIntervalsWellness,
  mergeWellness,
  searchRecipes,
  fetchRecipe,
  diaryParse,
  stravaExchangeToken,
  stravaRefreshToken,
  stravaFetchActivities,
  intervalsFetchActivities,
  intervalsPushEvent,
  corosPushWorkout,
  garminPushWorkout,
  suuntoPushGuide,
  parseTcx,
  parseCsv,
  parseFitSummary,
  normalizeSport,
  mergeActivities
};

/* ==================== Strava OAuth2 ==================== */

async function stravaExchangeToken(code) {
  var clientId = process.env.STRAVA_CLIENT_ID || '';
  var clientSecret = process.env.STRAVA_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) throw new Error('Strava non configurato: imposta STRAVA_CLIENT_ID e STRAVA_CLIENT_SECRET');
  var body = new URLSearchParams();
  body.set('client_id', clientId);
  body.set('client_secret', clientSecret);
  body.set('code', code);
  body.set('grant_type', 'authorization_code');
  var resp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  var data = await resp.json();
  if (!resp.ok) throw new Error('Strava token error: ' + (data.message || resp.status));
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: data.expires_at,
    athleteId: data.athlete ? data.athlete.id : null,
    athleteName: data.athlete ? (data.athlete.firstname + ' ' + data.athlete.lastname) : ''
  };
}

async function stravaRefreshToken(refreshToken) {
  var clientId = process.env.STRAVA_CLIENT_ID || '';
  var clientSecret = process.env.STRAVA_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) throw new Error('Strava non configurato');
  var body = new URLSearchParams();
  body.set('client_id', clientId);
  body.set('client_secret', clientSecret);
  body.set('refresh_token', refreshToken);
  body.set('grant_type', 'refresh_token');
  var resp = await fetch('https://www.strava.com/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });
  var data = await resp.json();
  if (!resp.ok) throw new Error('Strava refresh error: ' + (data.message || resp.status));
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: data.expires_at
  };
}

async function stravaFetchActivities(accessToken, perPage) {
  var url = 'https://www.strava.com/api/v3/athlete/activities?per_page=' + (perPage || 20);
  var resp = await fetch(url, {
    headers: { 'Authorization': 'Bearer ' + accessToken }
  });
  var data = await resp.json();
  if (!resp.ok) throw new Error('Strava activities error: ' + (data.message || resp.status));
  return (Array.isArray(data) ? data : []).map(function (a) {
    var activity = {
      id: 'strava_' + a.id,
      source: 'Strava',
      name: a.name || 'Attività',
      type: a.sport_type || a.type || 'Activity',
      sport: normalizeSport(a.sport_type || a.type),
      date: a.start_date ? a.start_date.slice(0, 10) : (a.start_date_local ? String(a.start_date_local).slice(0, 10) : ''),
      duration: a.moving_time ? Math.round(a.moving_time / 60) : 0,
      distance: a.distance ? Math.round(a.distance / 1000 * 10) / 10 : 0,
      elevation: a.total_elevation_gain ? Math.round(a.total_elevation_gain) : 0,
      avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : null,
      maxHr: a.max_heartrate ? Math.round(a.max_heartrate) : null,
      calories: a.calories ? Math.round(a.calories) : null,
      avgSpeed: a.average_speed ? Math.round(a.average_speed * 3.6 * 10) / 10 : null,
      kudos: a.kudos_count || 0,
      url: 'https://www.strava.com/activities/' + a.id
    };
    var gps = activityGpsOf(a);
    if (gps) activity.gps = gps;
    var startedAt = activityStartedAtOf(a.start_date || a.start_date_local);
    if (startedAt) activity.startedAt = startedAt;
    return activity;
  });
}

/* ==================== Intervals.icu ==================== */

async function intervalsFetchActivities(apiKey, athleteId) {
  if (!apiKey) throw new Error('API key Intervals.icu mancante');
  var auth = Buffer.from('API_KEY:' + apiKey).toString('base64');
  var url = 'https://intervals.icu/api/v1/athlete/' + encodeURIComponent(athleteId || '0') + '/activities?limit=20';
  var resp = await fetch(url, {
    headers: { 'Authorization': 'Basic ' + auth }
  });
  var data = await resp.json();
  if (!resp.ok) throw new Error('Intervals.icu error: ' + (data.message || resp.status));
  return (Array.isArray(data) ? data : []).map(function (a) {
    var activity = {
      id: 'intervals_' + a.id,
      source: 'Intervals.icu',
      name: a.name || a.type || 'Attività',
      type: a.type || 'Activity',
      sport: normalizeSport(a.type),
      date: a.start_date ? String(a.start_date).slice(0, 10) : '',
      duration: a.duration ? Math.round(a.duration / 60) : 0,
      distance: a.distance ? Math.round(a.distance / 1000 * 10) / 10 : 0,
      elevation: a.elevation ? Math.round(a.elevation) : 0,
      avgHr: a.avg_hr ? Math.round(a.avg_hr) : null,
      maxHr: a.max_hr ? Math.round(a.max_hr) : null,
      calories: a.calories ? Math.round(a.calories) : null,
      avgSpeed: a.avg_speed ? Math.round(a.avg_speed * 3.6 * 10) / 10 : null,
      load: a.load || null,
      intensity: a.intensity || null,
      url: 'https://intervals.icu/activities/' + a.id
    };
    var gps = activityGpsOf(a);
    if (gps) activity.gps = gps;
    var startedAt = activityStartedAtOf(a.start_date);
    if (startedAt) activity.startedAt = startedAt;
    return activity;
  });
}

/* Una seduta programmata sul calendario Intervals.icu dell'atleta: il file ZWO
   va come contenuto dell'evento e `uid` lega la stessa seduta, così
   ripubblicarla la aggiorna invece di crearne una seconda. La chiave è quella
   personale dell'atleta (gratuita): l'app non ha un account suo. */
async function intervalsPushEvent(apiKey, athleteId, payload) {
  if (!apiKey) throw new Error('API key Intervals.icu mancante');
  if (!payload || !payload.body || !payload.uid) throw new Error('seduta non pronta per Intervals.icu');
  var auth = Buffer.from('API_KEY:' + apiKey).toString('base64');
  var url = 'https://intervals.icu/api/v1/athlete/' + encodeURIComponent(athleteId || '0') + '/events?upsertOnUid=true';
  var resp = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + auth, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload.body)
  });
  var data = await resp.json().catch(function () { return null; });
  if (!resp.ok) throw new Error('Intervals.icu HTTP ' + resp.status + (data && data.message ? ': ' + data.message : ''));
  return {
    id: data && data.id ? data.id : 0,
    uid: payload.uid,
    date: payload.body.start_date_local
  };
}

/* ==================== Sedute strutturate verso Garmin, COROS e Suunto ==================== */

async function workoutResponse(response) {
  var text = await response.text().catch(function () { return ''; });
  var data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  return { text: text, data: data };
}

async function corosPushWorkout(accessToken, openId, payload) {
  if (!accessToken) throw new Error('token COROS mancante: ricollega il servizio');
  if (!openId) throw new Error('openId COROS mancante: ricollega il servizio');
  if (!payload || !payload.body) throw new Error('seduta non pronta per COROS');
  var form = new URLSearchParams();
  form.set('token', String(accessToken));
  form.set('openId', String(openId));
  form.set('data', JSON.stringify(payload.body));
  var resp = await fetch('https://open.coros.com/coros/tp/workout/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form.toString()
  });
  var parsed = await workoutResponse(resp);
  if (!resp.ok) throw new Error('COROS HTTP ' + resp.status + (parsed.data && parsed.data.message ? ': ' + parsed.data.message : ''));
  if (parsed.data && parsed.data.result && parsed.data.result !== '0000') {
    throw new Error('COROS ' + parsed.data.result + (parsed.data.message ? ': ' + parsed.data.message : ''));
  }
  return { id: payload.body.Id || payload.id || '', result: (parsed.data && parsed.data.result) || '0000' };
}

async function garminPushWorkout(accessToken, payload, baseUrl) {
  if (!accessToken) throw new Error('token Garmin mancante: ricollega la chiave personale');
  if (!payload || !payload.body) throw new Error('seduta non pronta per Garmin Connect');
  var base = String(baseUrl || 'https://personal.connectapi.garmin.com').replace(/\/+$/, '');
  var headers = { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json', Accept: 'application/json' };
  var created = await fetch(base + '/workout-service/workout', {
    method: 'POST',
    headers: headers,
    body: JSON.stringify(payload.body)
  });
  var parsed = await workoutResponse(created);
  if (!created.ok) throw new Error('Garmin Connect HTTP ' + created.status + (parsed.data && parsed.data.message ? ': ' + parsed.data.message : ''));
  var workoutId = parsed.data && (parsed.data.workoutId || parsed.data.id);
  if (!workoutId) throw new Error('Garmin Connect non ha restituito la seduta creata');
  if (payload.date) {
    var scheduled = await fetch(base + '/workout-service/schedule/' + encodeURIComponent(String(workoutId)), {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ workoutId: workoutId, date: payload.date })
    });
    var scheduledBody = await workoutResponse(scheduled);
    if (!scheduled.ok) throw new Error('Garmin Connect calendario HTTP ' + scheduled.status + (scheduledBody.data && scheduledBody.data.message ? ': ' + scheduledBody.data.message : ''));
  }
  return { id: workoutId, date: payload.date || '' };
}

/* ZIP minimo (metodo store) per la guida SuuntoPlus: al servizio servono
   guide.json e l'icona PNG. */
function crc32(buffer) {
  var crc = 0xffffffff;
  for (var i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (var k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files) {
  var chunks = [];
  var central = [];
  var offset = 0;
  files.forEach(function (file) {
    var name = Buffer.from(file.name, 'utf8');
    var data = Buffer.isBuffer(file.data) ? file.data : Buffer.from(String(file.data), 'utf8');
    var crc = crc32(data);
    var local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, data);
    var entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(0, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(0, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt16LE(0, 30);
    entry.writeUInt16LE(0, 32);
    entry.writeUInt16LE(0, 34);
    entry.writeUInt16LE(0, 36);
    entry.writeUInt32LE(0, 38);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);
    offset += local.length + name.length + data.length;
  });
  var centralBuf = Buffer.concat(central);
  var end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat(chunks.concat([centralBuf, end]));
}

function pngSolid(size, rgb) {
  var width = size;
  var height = size;
  var row = Buffer.alloc(1 + width * 3);
  row[0] = 0;
  for (var x = 0; x < width; x += 1) {
    row[1 + x * 3] = rgb[0];
    row[2 + x * 3] = rgb[1];
    row[3 + x * 3] = rgb[2];
  }
  var raw = Buffer.alloc(row.length * height);
  for (var y = 0; y < height; y += 1) row.copy(raw, y * row.length);
  var chunk = function (type, data) {
    var len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    var typeBuf = Buffer.from(type, 'ascii');
    var check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, check]);
  };
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function suuntoGuideZip(guide) {
  return zipStore([
    { name: 'guide.json', data: Buffer.from(JSON.stringify(guide || {}), 'utf8') },
    { name: 'icon.png', data: pngSolid(300, [0, 102, 179]) }
  ]);
}

async function suuntoPushGuide(accessToken, subscriptionKey, payload) {
  if (!accessToken) throw new Error('token Suunto mancante: ricollega il servizio');
  if (!subscriptionKey) throw new Error('chiave di sottoscrizione Suunto mancante');
  if (!payload || !payload.body) throw new Error('guida non pronta per Suunto');
  var zip = suuntoGuideZip(payload.body);
  var resp = await fetch('https://cloudapi.suunto.com/v2/guides/files', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + accessToken,
      'Ocp-Apim-Subscription-Key': String(subscriptionKey),
      'Content-Type': 'application/zip',
      Accept: 'application/json'
    },
    body: zip
  });
  var parsed = await workoutResponse(resp);
  if (!resp.ok) throw new Error('Suunto HTTP ' + resp.status + (parsed.data && parsed.data.message ? ': ' + parsed.data.message : ''));
  return { id: payload.externalId || (parsed.data && parsed.data.id) || '', uploaded: true };
}

/* Benessere quotidiano da Intervals.icu: riposo, HRV, sonno, peso, forma.
   Utili al coach accanto alle attività sincronizzate. */
async function fetchIntervalsWellness(apiKey, athleteId, oldest, newest) {
  if (!apiKey) throw new Error('API key Intervals.icu mancante');
  var auth = Buffer.from('API_KEY:' + apiKey).toString('base64');
  var url = 'https://intervals.icu/api/v1/athlete/' + encodeURIComponent(athleteId || '0') + '/wellness';
  var params = [];
  if (oldest) params.push('oldest=' + encodeURIComponent(String(oldest).slice(0, 10)));
  if (newest) params.push('newest=' + encodeURIComponent(String(newest).slice(0, 10)));
  if (params.length) url += '?' + params.join('&');
  var resp = await fetch(url, { headers: { Authorization: 'Basic ' + auth, Accept: 'application/json' } });
  var data = await resp.json().catch(function () { return null; });
  if (!resp.ok) throw new Error('Intervals.icu benessere: HTTP ' + resp.status);
  var rows = Array.isArray(data) ? data : [];
  return rows.map(function (w) {
    var date = String((w && w.id) || (w && w.date) || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    var sleepSeconds = numOrNull(w.sleepSecs);
    return {
      date: date,
      restingHr: numOrNull(w.restingHR),
      hrv: numOrNull(w.hrv),
      /* secondi → ore con un decimale */
      sleepHours: sleepSeconds == null ? null : Math.round(sleepSeconds / 360) / 10,
      sleepScore: numOrNull(w.sleepScore),
      weight: numOrNull(w.weight),
      ctl: numOrNull(w.ctl),
      atl: numOrNull(w.atl),
      vo2max: numOrNull(w.vo2max),
      source: 'Intervals.icu'
    };
  }).filter(Boolean);
}

/* Unisce i giorni di benessere per data: i campi nuovi completano quelli noti,
   quelli assenti restano (un giorno incompleto non cancella il precedente). */
function mergeWellness(existing, incoming) {
  var byDate = new Map();
  (Array.isArray(existing) ? existing : []).forEach(function (row) {
    if (row && row.date) byDate.set(String(row.date).slice(0, 10), Object.assign({}, row));
  });
  (Array.isArray(incoming) ? incoming : []).forEach(function (row) {
    if (!row || !row.date) return;
    var date = String(row.date).slice(0, 10);
    var previous = byDate.get(date) || { date: date };
    var merged = Object.assign({}, previous);
    Object.keys(row).forEach(function (key) {
      if (row[key] === null || row[key] === undefined || row[key] === '') return;
      merged[key] = row[key];
    });
    byDate.set(date, merged);
  });
  return Array.from(byDate.values()).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
}

/* ==================== Ricette (TheMealDB, gratuito) ==================== */
/* Il catalogo Fuel Coach copre i pasti di tutti i giorni; TheMealDB aggiunge
   ricette internazionali già pronte che il coach può importare. Gli ingredienti
   arrivano come testo: chi importa li collega alla libreria degli alimenti. */

const MEALDB_URL = 'https://www.themealdb.com/api/json/v1/1/';

async function mealDbFetch(path) {
  const data = await requestJson(MEALDB_URL + path, { headers: { Accept: 'application/json' } });
  return Array.isArray(data && data.meals) ? data.meals : [];
}

async function searchRecipes(query) {
  const text = String(query || '').trim().slice(0, 60);
  if (!text) {
    /* Il catalogo italiano ha una voce per ricetta: si leggono i dettagli
       delle prime, così il risultato è già completo. */
    return cached('mealdb:italia', 3600000, async function () {
      const list = await mealDbFetch('filter.php?a=Italian');
      const ids = list.slice(0, 18).map(function (m) { return m.idMeal; }).filter(Boolean);
      const details = [];
      for (const id of ids) {
        try {
          const found = await mealDbFetch('lookup.php?i=' + encodeURIComponent(id));
          if (found[0]) details.push(found[0]);
        } catch (e) { /* una ricetta mancante non blocca il resto */ }
      }
      return details;
    });
  }
  return cached('mealdb:q:' + text.toLowerCase(), 1800000, function () {
    return mealDbFetch('search.php?s=' + encodeURIComponent(text));
  });
}

/* Una ricetta precisa, usata quando si importa una voce del catalogo. */
async function fetchRecipe(id) {
  const wanted = String(id || '').replace(/[^0-9]/g, '');
  if (!wanted) return null;
  const found = await mealDbFetch('lookup.php?i=' + encodeURIComponent(wanted));
  return found[0] || null;
}

/* ==================== Diario alimentare: importazione da file ==================== */

/* I nomi delle colonne cambiano da app ad app (MyFitnessPal, Cronometer,
   Yazio, Lose It!): si riconoscono per sinonimi, in italiano e in inglese. */
const DIARY_COLUMNS = {
  date: ['date', 'data', 'day', 'giorno'],
  meal: ['meal', 'pasto', 'category', 'categoria'],
  name: ['name', 'food', 'food name', 'alimento', 'item', 'description', 'descrizione', 'product'],
  grams: ['grams', 'g', 'quantity', 'quantita', 'peso', 'serving size'],
  kcal: ['calories', 'calorie', 'kcal', 'energy', 'energia'],
  p: ['protein', 'proteine', 'proteins'],
  c: ['carbohydrates', 'carbs', 'carboidrati', 'carbohydrate'],
  fat: ['fat', 'fats', 'grassi'],
  fiber: ['fiber', 'fibre', 'fibra'],
  water: ['water', 'acqua', 'hydration', 'idratazione']
};

function splitCsvLine(line, delimiter) {
  const out = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (line.charAt(i + 1) === '"') { current += '"'; i += 1; }
        else quoted = false;
      } else current += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { out.push(current); current = ''; }
    else current += ch;
  }
  out.push(current);
  return out.map(function (cell) { return cell.trim(); });
}

function parseCsvRows(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(function (l) { return l.trim(); });
  if (lines.length < 2) return [];
  const delimiter = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
  const headers = splitCsvLine(lines[0], delimiter).map(function (h) { return h.toLowerCase().replace(/^"|"$/g, '').trim(); });
  const mapping = {};
  Object.keys(DIARY_COLUMNS).forEach(function (key) {
    const aliases = DIARY_COLUMNS[key];
    for (let i = 0; i < headers.length; i += 1) {
      const header = headers[i].replace(/\s*\([^)]*\)\s*$/, '');
      if (aliases.indexOf(header) >= 0) { mapping[key] = i; return; }
    }
  });
  const rows = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i], delimiter);
    const row = {};
    Object.keys(mapping).forEach(function (key) { row[key] = cells[mapping[key]] || ''; });
    rows.push(row);
  }
  return rows;
}

/* Numeri con virgola o punto, migliaia con il separatore opposto. */
function parseDiaryNumber(value) {
  const text = String(value == null ? '' : value).replace(/[^0-9.,-]/g, '');
  if (!text) return null;
  const lastComma = text.lastIndexOf(',');
  const lastDot = text.lastIndexOf('.');
  let normalized = text;
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? ',' : '.';
    const thousand = decimal === ',' ? '.' : ',';
    normalized = text.split(thousand).join('').replace(decimal, '.');
  } else if (lastComma >= 0) {
    normalized = text.replace(',', '.');
  }
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : null;
}

const IT_MONTHS = { gen: 1, genn: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6, lug: 7, ago: 8, set: 9, sett: 9, ott: 10, nov: 11, dic: 12 };
const EN_MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function pad2(value) { return (Number(value) < 10 ? '0' : '') + Number(value); }

/* Le date arrivano come 2026-03-05, 05/03/2026, "5 marzo 2026" o "March 5, 2026". */
function parseDiaryDate(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  let m = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]);
  m = text.match(/(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    return year + '-' + pad2(m[2]) + '-' + pad2(m[1]);
  }
  const words = text.toLowerCase().split(/[\s.,-]+/).filter(Boolean);
  const month = words.map(function (w) { return IT_MONTHS[w.slice(0, 4)] || IT_MONTHS[w.slice(0, 3)] || EN_MONTHS[w.slice(0, 3)]; }).filter(Boolean)[0];
  const numbers = words.map(Number).filter(function (n) { return isFinite(n); });
  const year = numbers.filter(function (n) { return n >= 2000 && n <= 2100; })[0];
  const day = numbers.filter(function (n) { return n >= 1 && n <= 31; })[0];
  if (month && day && year) return year + '-' + pad2(month) + '-' + pad2(day);
  return '';
}

function hashString(value) {
  let hash = 5381;
  const text = String(value || '');
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return hash;
}

/* Converte il testo di un export in voci del diario.
   Restituisce { entries, water, warnings }: le voci hanno un id stabile,
   così importare due volte lo stesso file non duplica nulla. */
function diaryParse(text, options) {
  const opts = options || {};
  const rows = parseCsvRows(text).slice(0, 3000);
  const entries = [];
  const water = {};
  const warnings = [];
  if (!rows.length) return { entries: entries, water: [], warnings: ['Nessuna riga leggibile: serve un export CSV con intestazione.'] };

  rows.forEach(function (row, index) {
    const date = parseDiaryDate(row.date) || opts.defaultDate || '';
    if (!date) {
      if (warnings.length < 3) warnings.push('Riga ' + (index + 2) + ': data non riconosciuta, riga saltata.');
      return;
    }
    const kcal = parseDiaryNumber(row.kcal);
    const name = String(row.name || '').trim().slice(0, 120);
    const p = parseDiaryNumber(row.p) || 0;
    const c = parseDiaryNumber(row.c) || 0;
    const fat = parseDiaryNumber(row.fat) || 0;
    const waterValue = parseDiaryNumber(row.water);
    if (waterValue != null && waterValue > 0) {
      water[date] = Math.round(waterValue > 50 ? waterValue : waterValue * 1000);
    }
    if (!name && kcal == null) return;
    const mealName = String(row.meal || 'Pasto').slice(0, 40);
    entries.push({
      id: 'ext_' + Math.abs(hashString((opts.source || 'import') + '|' + date + '|' + mealName + '|' + (name || kcal))).toString(36),
      date: date,
      meal: mealName,
      foodName: name || ('Riepilogo esterno: ' + mealName),
      grams: parseDiaryNumber(row.grams),
      kcal: kcal == null ? 0 : Math.round(kcal),
      p: Math.round(p * 10) / 10,
      c: Math.round(c * 10) / 10,
      fat: Math.round(fat * 10) / 10,
      fiber: parseDiaryNumber(row.fiber),
      source: opts.source || 'import'
    });
  });

  return {
    entries: entries,
    water: Object.keys(water).map(function (date) { return { date: date, amount: water[date] }; }),
    warnings: warnings
  };
}

/* ==================== TCX / CSV / FIT parsing ==================== */

/* Potenza, FC e dislivello di un giro TCX dai suoi trackpoint, quando il
   file porta la traccia con gli orari. */
function tcxLapRangeStats(records, startMs, endMs) {
  var powerSum = 0;
  var powerCount = 0;
  var hrSum = 0;
  var hrCount = 0;
  var ascent = 0;
  var lastAlt = null;
  records.forEach(function (record) {
    if (record.at < startMs || record.at > endMs) return;
    if (record.power != null) { powerSum += record.power; powerCount += 1; }
    if (record.hr != null) { hrSum += record.hr; hrCount += 1; }
    if (record.altitude != null) {
      if (lastAlt != null && record.altitude > lastAlt) ascent += record.altitude - lastAlt;
      lastAlt = record.altitude;
    }
  });
  return {
    avgPower: powerCount ? Math.round(powerSum / powerCount) : null,
    avgHr: hrCount ? Math.round(hrSum / hrCount) : null,
    ascentM: lastAlt == null ? null : Math.round(ascent)
  };
}

function parseTcx(xmlText) {
  var activities = [];
  var activityBlocks = xmlText.match(/<Activity[\s\S]*?<\/Activity>/gi) || [];
  activityBlocks.forEach(function (block) {
    var sport = (block.match(/<Activity\s+Sport="([^"]+)"/i) || [])[1] || 'Ride';
    var id = (block.match(/<Id>([^<]+)<\/Id>/i) || [])[1] || '';
    var avgHr = parseInt((block.match(/<AverageHeartRateBpm>[\s\S]*?<Value>([^<]+)/i) || [])[1] || '0', 10);
    var maxHr = parseInt((block.match(/<MaximumHeartRateBpm>[\s\S]*?<Value>([^<]+)/i) || [])[1] || '0', 10);
    var calories = parseInt((block.match(/<Calories>([^<]+)/i) || [])[1] || '0', 10);

    /* I trackpoint portano tempo, distanza, quota, FC e potenza: la traccia
       si conserva in forma compatta per l’analisi (giri, zone, salite,
       decoupling). Un TCX senza trackpoint resta un’attività di riepilogo.
       La prima posizione GPS e il primo istante servono al meteo. */
    var records = [];
    var gps = null;
    var tpPattern = /<Trackpoint\b[^>]*>([\s\S]*?)<\/Trackpoint>/gi;
    var tpMatch;
    while ((tpMatch = tpPattern.exec(block))) {
      var body = tpMatch[1] || '';
      var position = /<Position>[\s\S]*?<LatitudeDegrees>([^<]+)<\/LatitudeDegrees>[\s\S]*?<LongitudeDegrees>([^<]+)<\/LongitudeDegrees>[\s\S]*?<\/Position>/i.exec(body);
      var pointGps = position ? cleanGps(position[1], position[2]) : null;
      if (!gps && pointGps) gps = pointGps;
      var at = Date.parse(((/<Time>([^<]+)<\/Time>/i.exec(body) || [])[1] || ''));
      if (!isFinite(at)) continue;
      var distM = parseFloat((/<DistanceMeters>([^<]+)<\/DistanceMeters>/i.exec(body) || [])[1]);
      var altM = parseFloat((/<AltitudeMeters>([^<]+)<\/AltitudeMeters>/i.exec(body) || [])[1]);
      var hrValue = parseInt((/<HeartRateBpm>[\s\S]*?<Value>([^<]+)<\/Value>/i.exec(body) || [])[1], 10);
      var watts = parseFloat((/<(?:\w+:)?Watts>([^<]+)<\/(?:\w+:)?Watts>/i.exec(body) || [])[1]);
      records.push({
        at: at,
        hr: isFinite(hrValue) ? hrValue : null,
        power: isFinite(watts) ? Math.round(watts) : null,
        altitude: isFinite(altM) ? altM : null,
        distance: isFinite(distM) ? distM / 1000 : null,
        lat: pointGps ? pointGps.lat : null,
        lon: pointGps ? pointGps.lon : null
      });
    }
    records.sort(function (a, b) { return a.at - b.at; });
    var startedAt = records.length ? new Date(records[0].at).toISOString() : '';
    if (!startedAt && /T\d\d:\d\d/.test(id)) {
      var idAt = Date.parse(id);
      if (isFinite(idAt)) startedAt = new Date(idAt).toISOString();
    }
    var samples = null;
    if (records.length >= 2) {
      var firstAt = records[0].at;
      samples = activityAnalysis.compressSamples(records.map(function (record) {
        return {
          t: (record.at - firstAt) / 1000,
          hr: record.hr,
          power: record.power,
          altitude: record.altitude,
          distance: record.distance,
          speed: null,
          lat: record.lat,
          lon: record.lon
        };
      }));
    }

    var laps = [];
    var totalLapSeconds = 0;
    var totalLapDistanceM = 0;
    var lapBlocks = block.match(/<Lap\b[^>]*>[\s\S]*?<\/Lap>/gi) || [];
    lapBlocks.forEach(function (lapBlock) {
      var seconds = parseFloat((/<TotalTimeSeconds>([^<]+)/i.exec(lapBlock) || [])[1] || '0');
      var distanceM = parseFloat((/<DistanceMeters>([^<]+)/i.exec(lapBlock) || [])[1] || '0');
      if (!(seconds > 0) && !(distanceM > 0)) return;
      if (seconds > 0) totalLapSeconds += seconds;
      if (distanceM > 0) totalLapDistanceM += distanceM;
      if (!(seconds > 0)) return;
      var lapAvgHr = parseInt((/<AverageHeartRateBpm>[\s\S]*?<Value>([^<]+)/i.exec(lapBlock) || [])[1] || '0', 10);
      var startText = (/<Lap\b[^>]*\bStartTime=["']([^"']+)["']/i.exec(lapBlock) || [])[1] || '';
      var startMs = Date.parse(startText);
      var stats = isFinite(startMs) && records.length
        ? tcxLapRangeStats(records, startMs, startMs + seconds * 1000)
        : { avgPower: null, avgHr: null, ascentM: null };
      laps.push({
        minutes: Math.round(seconds / 60 * 10) / 10,
        distanceKm: distanceM > 0 ? Math.round(distanceM / 10) / 100 : null,
        avgHr: isFinite(lapAvgHr) && lapAvgHr > 0 ? lapAvgHr : stats.avgHr,
        avgPower: stats.avgPower,
        ascentM: stats.ascentM
      });
    });

    var totalTimeSec = parseFloat((block.match(/<TotalTimeSeconds>([^<]+)/i) || [])[1] || '0');
    var distanceM = parseFloat((block.match(/<DistanceMeters>([^<]+)/i) || [])[1] || '0');
    if (totalLapSeconds > 0) totalTimeSec = totalLapSeconds;
    if (totalLapDistanceM > 0) distanceM = totalLapDistanceM;
    if (totalTimeSec < 1 && distanceM < 1) return;
    var dateStr = id ? id.slice(0, 10) : '';
    var activity = {
      id: id ? 'tcx_' + id : stableActivityId('tcx', block),
      source: 'TCX',
      name: 'Attività ' + sport,
      type: sport === 'Biking' ? 'Ride' : (sport === 'Running' ? 'Run' : sport),
      sport: normalizeSport(sport),
      date: dateStr,
      duration: Math.round(totalTimeSec / 60),
      distance: Math.round(distanceM / 1000 * 10) / 10,
      elevation: null,
      avgHr: avgHr || null,
      maxHr: maxHr || null,
      calories: calories || null,
      avgSpeed: null,
      url: ''
    };
    if (laps.length) activity.laps = laps;
    if (samples) activity.samples = samples;
    if (gps) activity.gps = gps;
    if (startedAt) activity.startedAt = startedAt;
    activities.push(activity);
  });
  return activities;
}

function parseCsv(csvText) {
  var lines = csvText.split(/\r?\n/).filter(function (l) { return l.trim(); });
  if (lines.length < 2) return [];
  var headers = lines[0].split(',').map(function (h) { return h.trim().toLowerCase().replace(/"/g, ''); });
  var activities = [];
  for (var i = 1; i < lines.length; i++) {
    var cols = lines[i].split(',').map(function (c) { return c.trim().replace(/"/g, ''); });
    var row = {};
    headers.forEach(function (h, idx) { row[h] = cols[idx] || ''; });
    var name = row['activity name'] || row['name'] || row['activity'] || 'Attività ' + i;
    var date = row['date'] || row['start time'] || '';
    date = String(date).slice(0, 10);
    var duration = parseFloat(row['time'] || row['duration'] || row['moving time'] || '0');
    if (String(row['time'] || '').match(/(\d+):(\d+):(\d+)/)) {
      var m = String(row['time']).match(/(\d+):(\d+):(\d+)/);
      duration = parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + parseInt(m[3], 10) / 60;
    }
    var distance = parseFloat(row['distance'] || row['distance (km)'] || '0');
    var calories = parseFloat(row['calories'] || '0') || null;
    var avgHr = parseFloat(row['avg hr'] || row['avg heart rate'] || row['average heart rate'] || '0') || null;
    var maxHr = parseFloat(row['max hr'] || row['max heart rate'] || '0') || null;
    if (!date && !duration && !distance) continue;
    activities.push({
      id: stableActivityId('csv', lines[i]),
      source: 'CSV',
      name: name,
      type: row['type'] || row['sport'] || 'Activity',
      sport: normalizeSport(row['type'] || row['sport']),
      date: date,
      duration: Math.round(duration),
      distance: Math.round(distance * 10) / 10,
      elevation: null,
      avgHr: avgHr ? Math.round(avgHr) : null,
      maxHr: maxHr ? Math.round(maxHr) : null,
      calories: calories ? Math.round(calories) : null,
      avgSpeed: null,
      url: ''
    });
  }
  return activities;
}

/* File FIT: header, messaggi di definizione e messaggi dati. Si leggono i campi
   della sessione (messaggio globale 18); se manca, distanza e frequenza
   cardiaca si ricavano dai record (messaggio 20). I record portano anche la
   traccia (tempo, quota, distanza, velocità, potenza) e i giri (messaggio 19)
   portano durata, distanza, FC media, potenza media e dislivello: servono
   all’analisi dell’attività. Le scale seguono il profilo FIT: distanza in
   centesimi di metro, tempi in millesimi di secondo. */
var FIT_EPOCH_OFFSET_SECONDS = 631065600; /* 1989-12-31T00:00:00Z */
var FIT_SESSION_MESSAGE = 18;
var FIT_LAP_MESSAGE = 19;
var FIT_RECORD_MESSAGE = 20;

function fitSecondsToDate(seconds) {
  if (seconds == null || seconds <= 0) return '';
  try {
    return new Date((seconds + FIT_EPOCH_OFFSET_SECONDS) * 1000).toISOString().slice(0, 10);
  } catch (e) {
    return '';
  }
}

function fitSecondsToIso(seconds) {
  if (seconds == null || seconds <= 0) return '';
  try {
    return new Date((seconds + FIT_EPOCH_OFFSET_SECONDS) * 1000).toISOString();
  } catch (e) {
    return '';
  }
}

/* Le posizioni FIT sono interi con segno (semicerchi): il valore letto senza
   segno va riportato al negativo quando il bit più alto è acceso. */
function fitSigned(value, size) {
  if (value == null) return null;
  if (size === 4 && value > 0x7fffffff) return value - 0x100000000;
  if (size === 2 && value > 0x7fff) return value - 0x10000;
  return value;
}

function fitReadValue(buffer, offset, size, bigEndian) {
  if (size === 1) return buffer.readUInt8(offset);
  if (size === 2) return bigEndian ? buffer.readUInt16BE(offset) : buffer.readUInt16LE(offset);
  if (size === 4) return bigEndian ? buffer.readUInt32BE(offset) : buffer.readUInt32LE(offset);
  return null;
}

/* Un campo pieno di 1 bit è "non valido" secondo il profilo FIT. */
function fitValid(value, size) {
  if (value == null) return null;
  if (size === 1 && value === 0xff) return null;
  if (size === 2 && value === 0xffff) return null;
  if (size === 4 && value === 0xffffffff) return null;
  return value;
}

/* I record FIT diventano la traccia compatta dell’attività: tempi relativi in
   secondi, FC, potenza, quota, distanza in km e velocità in km/h. I campi
   mancanti restano vuoti; senza almeno due istanti non c’è traccia. */
function fitRecordsToSamples(records) {
  if (!records || !records.length) return null;
  var first = null;
  records.forEach(function (record) {
    if (record.at == null) return;
    if (first == null || record.at < first) first = record.at;
  });
  if (first == null) return null;
  var points = [];
  records.forEach(function (record) {
    if (record.at == null || record.at < first) return;
    points.push({
      t: record.at - first,
      hr: record.hr != null ? record.hr : null,
      power: record.power != null ? record.power : null,
      altitude: record.altitudeM != null ? record.altitudeM : null,
      distance: record.distanceM != null ? record.distanceM / 1000 : null,
      speed: record.speedMs != null ? record.speedMs * 3.6 : null,
      lat: record.lat != null ? record.lat : null,
      lon: record.lon != null ? record.lon : null
    });
  });
  return activityAnalysis.compressSamples(points);
}

function parseFitSummary(buffer) {
  var results = [];
  try {
    var buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
    if (buf.length < 14) return results;
    var headerSize = buf[0];
    if (headerSize !== 12 && headerSize !== 14) return results;
    if (buf.length < headerSize) return results;
    var dataSize = buf.readUInt32LE(4);
    if (!dataSize || dataSize < 0) return results;
    var data = buf.subarray(headerSize, Math.min(buf.length, headerSize + dataSize));

    var definitions = {}; /* tipo locale -> { bigEndian, global, fields } */
    var session = null;
    var recordDistanceM = 0;
    var recordHrSum = 0;
    var recordHrCount = 0;
    var recordMaxHr = 0;
    var records = [];
    var laps = [];
    var gps = null;
    var sessionStartSeconds = null;
    var recordFirstSeconds = null;
    var offset = 0;

    while (offset < data.length) {
      var header = data[offset];
      offset += 1;

      /* header compresso: tipo locale nei bit 5-6, un byte di timestamp */
      if (header & 0x80) { offset += 1; continue; }

      var localType = header & 0x0f;

      if (header & 0x40) {
        /* messaggio di definizione */
        if (offset + 5 > data.length) break;
        offset += 1; /* reserved */
        var bigEndian = data[offset] === 1;
        offset += 1;
        if (offset + 2 > data.length) break;
        var global = bigEndian ? data.readUInt16BE(offset) : data.readUInt16LE(offset);
        offset += 2;
        var fieldCount = data[offset];
        offset += 1;
        var fields = [];
        for (var f = 0; f < fieldCount; f += 1) {
          if (offset + 3 > data.length) { offset = data.length; break; }
          fields.push({ num: data[offset], size: data[offset + 1] });
          offset += 3;
        }
        if (header & 0x20) {
          /* campi definiti dallo sviluppatore */
          if (offset >= data.length) break;
          var devCount = data[offset];
          offset += 1 + devCount * 3;
        }
        definitions[localType] = { bigEndian: bigEndian, global: global, fields: fields };
        continue;
      }

      var def = definitions[localType];
      if (!def) break;

      var values = {};
      var readable = true;
      for (var i = 0; i < def.fields.length; i += 1) {
        var field = def.fields[i];
        if (offset + field.size > data.length) { readable = false; break; }
        values[field.num] = fitValid(fitReadValue(data, offset, field.size, def.bigEndian), field.size);
        offset += field.size;
      }
      if (!readable) break;

      if (def.global === FIT_SESSION_MESSAGE) {
        session = session || {};
        if (values[9] != null) session.distanceM = values[9] / 100;
        if (values[8] != null) session.seconds = values[8] / 1000;
        else if (values[7] != null) session.seconds = values[7] / 1000;
        if (values[11] != null) session.calories = values[11];
        if (values[16] != null) session.avgHr = values[16];
        if (values[17] != null) session.maxHr = values[17];
        if (values[5] != null) session.sport = values[5];
        if (values[2] != null) { session.date = fitSecondsToDate(values[2]); sessionStartSeconds = values[2]; }
        if (!session.date && values[253] != null) session.date = fitSecondsToDate(values[253]);
      } else if (def.global === FIT_RECORD_MESSAGE) {
        if (values[5] != null) recordDistanceM = Math.max(recordDistanceM, values[5] / 100);
        if (values[3] != null) {
          recordHrSum += values[3];
          recordHrCount += 1;
          if (values[3] > recordMaxHr) recordMaxHr = values[3];
        }
        var semi = 180 / 2147483648;
        var recPosition = values[0] != null && values[1] != null
          ? cleanGps(fitSigned(values[0], 4) * semi, fitSigned(values[1], 4) * semi)
          : null;
        if (!gps && recPosition) gps = recPosition;
        if (values[253] != null && (recordFirstSeconds == null || values[253] < recordFirstSeconds)) {
          recordFirstSeconds = values[253];
        }
        if (values[253] != null && records.length < 100000) {
          var recAltitude = values[78] != null
            ? values[78] / 5 - 500
            : (values[2] != null ? values[2] / 5 - 500 : null);
          var recSpeed = values[73] != null
            ? values[73] / 1000
            : (values[6] != null ? values[6] / 1000 : null);
          records.push({
            at: values[253],
            hr: values[3] != null ? Math.round(values[3]) : null,
            power: values[7] != null ? Math.round(values[7]) : null,
            altitudeM: recAltitude,
            distanceM: values[5] != null ? values[5] / 100 : null,
            speedMs: recSpeed,
            lat: recPosition ? recPosition.lat : null,
            lon: recPosition ? recPosition.lon : null
          });
        }
      } else if (def.global === FIT_LAP_MESSAGE) {
        var lapSeconds = values[8] != null ? values[8] / 1000 : (values[7] != null ? values[7] / 1000 : null);
        var lapDistanceM = values[9] != null ? values[9] / 100 : null;
        if ((lapSeconds != null && lapSeconds > 0) || (lapDistanceM != null && lapDistanceM > 0)) {
          laps.push({
            seconds: lapSeconds,
            distanceM: lapDistanceM,
            avgHr: values[14] != null ? Math.round(values[14]) : null,
            avgPower: values[18] != null ? Math.round(values[18]) : null,
            ascentM: values[20] != null ? Math.round(values[20]) : null
          });
        }
      }
    }

    var distanceM = (session && session.distanceM) || recordDistanceM || 0;
    var seconds = (session && session.seconds) || 0;
    if (distanceM <= 0 && seconds <= 0) return results;

    var sport = session ? session.sport : null;
    var type = sport === 1 ? 'Run' : (sport === 2 ? 'Ride' : (sport === 5 ? 'Swim' : (sport === 11 ? 'Walk' : 'Activity')));
    var avgHr = (session && session.avgHr) || (recordHrCount ? Math.round(recordHrSum / recordHrCount) : null);

    var fitActivity = {
      id: stableActivityId('fit', buf),
      source: 'FIT',
      name: 'Attività FIT',
      type: type,
      sport: normalizeSport(type),
      date: (session && session.date) || new Date().toISOString().slice(0, 10),
      duration: Math.round(seconds / 60),
      distance: Math.round(distanceM / 100) / 10,
      elevation: null,
      avgHr: avgHr,
      maxHr: (session && session.maxHr) || recordMaxHr || null,
      calories: (session && session.calories) || null,
      avgSpeed: null,
      url: ''
    };
    var fitLaps = laps.map(function (lap) {
      return {
        minutes: lap.seconds != null && lap.seconds > 0 ? Math.round(lap.seconds / 60 * 10) / 10 : null,
        distanceKm: lap.distanceM != null ? Math.round(lap.distanceM / 10) / 100 : null,
        avgHr: lap.avgHr,
        avgPower: lap.avgPower,
        ascentM: lap.ascentM
      };
    }).filter(function (lap) { return lap.minutes != null && lap.minutes > 0; });
    if (fitLaps.length) fitActivity.laps = fitLaps;
    var fitSamples = fitRecordsToSamples(records);
    if (fitSamples) fitActivity.samples = fitSamples;
    if (gps) fitActivity.gps = gps;
    var fitStartedAt = fitSecondsToIso(sessionStartSeconds != null ? sessionStartSeconds : recordFirstSeconds);
    if (fitStartedAt) fitActivity.startedAt = fitStartedAt;
    results.push(fitActivity);
  } catch (e) {
    /* file non interpretabile: nessuna attività */
  }
  return results;
}

/* ==================== Open Food Facts Barcode Lookup ==================== */

async function searchOpenFoodFactsByBarcode(barcode) {
  const code = String(barcode || '').trim();
  if (!code) return null;
  const url = 'https://world.openfoodfacts.org/api/v2/product/' + encodeURIComponent(code) + '.json';
  try {
    const data = await requestJson(url, { headers: { 'User-Agent': appAgent(), 'Accept': 'application/json' } });
    if (!data || data.status !== 1 || !data.product) return null;
    const p = data.product;
    const n = (p && p.nutriments) || {};
    const numOrNull = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
    const sodiumG = numOrNull(n['sodium_100g']);
    const extras = offExtras(p);
    return {
      id: String(p.code || code),
      source: 'off',
      name: String(p.product_name_it || p.product_name || p.generic_name || 'Prodotto senza nome').trim(),
      category: String(p.categories || p.category || '').split(',')[0].trim(),
      dataType: 'Open Food Facts (barcode)',
      kcal: numOrNull(n['energy-kcal_100g']),
      p: numOrNull(n['proteins_100g']),
      c: numOrNull(n['carbohydrates_100g']),
      fat: numOrNull(n['fat_100g']),
      fiber: numOrNull(n['fiber_100g']),
      sugar: numOrNull(n['sugars_100g']),
      sodium: sodiumG == null ? null : Math.round(sodiumG * 1000),
      allergens: String(p.allergens || '').trim().slice(0, 350),
      traces: extras.traces,
      additives: extras.additives,
      ingredients: extras.ingredients,
      nutriScore: extras.nutriScore,
      nova: extras.nova,
      greenScore: extras.greenScore,
      sourceUrl: 'https://world.openfoodfacts.org/product/' + encodeURIComponent(code),
      barcode: code
    };
  } catch (e) {
    if (e.status === 404) return null;
    throw e;
  }
}
