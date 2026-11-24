'use strict';

const crypto = require('crypto');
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
    byId.set(id, merged);
  });
  return Array.from(byId.values()).sort(function (a, b) {
    return String(b.date || '').localeCompare(String(a.date || ''));
  });
}

async function requestJson(url, options) {
  const response = await fetch(url, Object.assign({ signal: AbortSignal.timeout(12000) }, options || {}));
  if (!response.ok) {
    if (response.status === 429) throw new Error('limite temporaneo della fonte raggiunto, riprova tra poco');
    throw new Error('la fonte esterna ha risposto HTTP ' + response.status);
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
    const data = await requestJson(url.toString());
    const products = Array.isArray(data && data.products) ? data.products : [];
    return products.map((product) => {
      const n = (product && product.nutriments) || {};
      const numOrNull = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
      const code = String(product.code || product._id || product.id || '').trim();
      const name = String(product.product_name_it || product.product_name || product.generic_name || 'Alimento senza nome').trim();
      const sodiumG = numOrNull(n['sodium_100g']);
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
        sourceUrl: code ? 'https://world.openfoodfacts.org/product/' + encodeURIComponent(code) : ''
      };
    });
  });
}

module.exports = { searchPubMed, searchOpenFoodFacts, stravaExchangeToken, stravaRefreshToken, stravaFetchActivities, intervalsFetchActivities, parseTcx, parseCsv, parseFitSummary, normalizeSport, mergeActivities };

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
    return {
      id: 'strava_' + a.id,
      source: 'Strava',
      name: a.name || 'Attività',
      type: a.sport_type || a.type || 'Activity',
      sport: normalizeSport(a.sport_type || a.type),
      date: a.start_date ? a.start_date.slice(0, 10) : '',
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
    return {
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
      url: 'https://intervals.icu/activities/' + a.id
    };
  });
}

/* ==================== TCX / CSV / FIT parsing ==================== */

function parseTcx(xmlText) {
  var activities = [];
  var activityBlocks = xmlText.match(/<Activity[\s\S]*?<\/Activity>/gi) || [];
  activityBlocks.forEach(function (block) {
    var sport = (block.match(/<Activity\s+Sport="([^"]+)"/i) || [])[1] || 'Ride';
    var id = (block.match(/<Id>([^<]+)<\/Id>/i) || [])[1] || '';
    var totalTimeSec = parseFloat((block.match(/<TotalTimeSeconds>([^<]+)/i) || [])[1] || '0');
    var distanceM = parseFloat((block.match(/<DistanceMeters>([^<]+)/i) || [])[1] || '0');
    var calories = parseInt((block.match(/<Calories>([^<]+)/i) || [])[1] || '0', 10);
    var avgHr = parseInt((block.match(/<AverageHeartRateBpm>[\s\S]*?<Value>([^<]+)/i) || [])[1] || '0', 10);
    var maxHr = parseInt((block.match(/<MaximumHeartRateBpm>[\s\S]*?<Value>([^<]+)/i) || [])[1] || '0', 10);
    if (totalTimeSec < 1 && distanceM < 1) return;
    var dateStr = id ? id.slice(0, 10) : '';
    activities.push({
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
    });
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
   cardiaca si ricavano dai record (messaggio 20). Le scale seguono il profilo
   FIT: distanza in centesimi di metro, tempi in millesimi di secondo. */
var FIT_EPOCH_OFFSET_SECONDS = 631065600; /* 1989-12-31T00:00:00Z */
var FIT_SESSION_MESSAGE = 18;
var FIT_RECORD_MESSAGE = 20;

function fitSecondsToDate(seconds) {
  if (seconds == null || seconds <= 0) return '';
  try {
    return new Date((seconds + FIT_EPOCH_OFFSET_SECONDS) * 1000).toISOString().slice(0, 10);
  } catch (e) {
    return '';
  }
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
        if (values[2] != null) session.date = fitSecondsToDate(values[2]);
        if (!session.date && values[253] != null) session.date = fitSecondsToDate(values[253]);
      } else if (def.global === FIT_RECORD_MESSAGE) {
        if (values[5] != null) recordDistanceM = Math.max(recordDistanceM, values[5] / 100);
        if (values[3] != null) {
          recordHrSum += values[3];
          recordHrCount += 1;
          if (values[3] > recordMaxHr) recordMaxHr = values[3];
        }
      }
    }

    var distanceM = (session && session.distanceM) || recordDistanceM || 0;
    var seconds = (session && session.seconds) || 0;
    if (distanceM <= 0 && seconds <= 0) return results;

    var sport = session ? session.sport : null;
    var type = sport === 1 ? 'Run' : (sport === 2 ? 'Ride' : (sport === 5 ? 'Swim' : (sport === 11 ? 'Walk' : 'Activity')));
    var avgHr = (session && session.avgHr) || (recordHrCount ? Math.round(recordHrSum / recordHrCount) : null);

    results.push({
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
    });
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
    const data = await requestJson(url);
    if (!data || data.status !== 1 || !data.product) return null;
    const p = data.product;
    const n = (p && p.nutriments) || {};
    const numOrNull = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
    const sodiumG = numOrNull(n['sodium_100g']);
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
      sourceUrl: 'https://world.openfoodfacts.org/product/' + encodeURIComponent(code),
      barcode: code
    };
  } catch (e) {
    return null;
  }
}

module.exports = Object.assign(module.exports, { searchOpenFoodFactsByBarcode });
