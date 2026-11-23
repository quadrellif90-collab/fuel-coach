'use strict';

const PUBMED_URL = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
const cache = new Map();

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

module.exports = { searchPubMed, searchOpenFoodFacts, stravaExchangeToken, stravaFetchActivities, intervalsFetchActivities, parseTcx, parseCsv, parseFitSummary };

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
    refreshToken: refreshToken,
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
      type: a.type || 'Ride',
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
      type: a.type || 'Ride',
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
      id: 'tcx_' + (id || Date.now() + activities.length),
      source: 'TCX',
      name: 'Attività ' + sport,
      type: sport === 'Biking' ? 'Ride' : (sport === 'Running' ? 'Run' : sport),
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
      id: 'csv_' + i,
      source: 'CSV',
      name: name,
      type: row['type'] || row['sport'] || 'Ride',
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

function parseFitSummary(buffer) {
  /* Basic FIT file parser: extracts key metrics from the summary records.
     FIT files are binary; this is a simplified parser that looks for known
     field definitions. For full parsing use a FIT SDK. */
  var results = [];
  try {
    var buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    if (buf.length < 12 || buf[0] !== 0x0E) return [];
    var headerSize = buf[0];
    var dataOffset = headerSize;
    var dataSize = buf.readUInt32LE(4);
    var crc = buf.readUInt16LE(8);
    var data = buf.slice(dataOffset, dataOffset + dataSize);
    /* Parse FIT records */
    var offset = 0;
    var totalDistance = 0;
    var totalTime = 0;
    var totalCalories = 0;
    var maxHr = 0;
    var avgHrSum = 0;
    var hrCount = 0;
    while (offset < data.length) {
      var recordHeader = data[offset];
      offset++;
      if (recordHeader & 0x80) {
        /* Compressed timestamp header */
        offset += 1;
        continue;
      }
      var recordType = recordHeader & 0x0F;
      var hasTimestamp = recordHeader & 0x10;
      var messageType = (recordHeader >> 5) & 0x03;
      var definitionNumber = 0;
      if (recordType === 0) {
        /* Definition record */
        offset++; /* reserved */
        definitionNumber = data[offset];
        offset++;
        var architecture = data[offset];
        offset++;
        var numFields = data[offset];
        offset++;
        var fields = [];
        for (var f = 0; f < numFields; f++) {
          var fieldDefNum = data[offset];
          var fieldSize = data[offset + 1];
          var fieldType = data[offset + 2];
          offset += 3;
          fields.push({ num: fieldDefNum, size: fieldSize, type: fieldType });
        }
        /* Store definition for data records */
        data._defs = data._defs || {};
        data._defs[definitionNumber] = { architecture: architecture, fields: fields };
      } else {
        /* Data record */
        var def = data._defs && data._defs[definitionNumber];
        if (!def) { offset += recordType; continue; }
        var fieldValues = {};
        for (var f2 = 0; f2 < def.fields.length; f2++) {
          var fld = def.fields[f2];
          var bytes = data.slice(offset, offset + fld.size);
          offset += fld.size;
          if (fld.size === 2 && def.architecture === 0) fieldValues[fld.num] = bytes.readUInt16LE(0);
          else if (fld.size === 4 && def.architecture === 0) fieldValues[fld.num] = bytes.readUInt32LE(0);
          else if (fld.size === 2 && def.architecture === 1) fieldValues[fld.num] = bytes.readUInt16BE(0);
          else if (fld.size === 4 && def.architecture === 1) fieldValues[fld.num] = bytes.readUInt32BE(0);
          else if (fld.size === 1) fieldValues[fld.num] = bytes[0];
        }
        /* Extract summary metrics */
        /* Field 101 = total_distance (cm), 103 = total_time (s), 111 = avg_speed (mm/s) */
        if (fieldValues[101]) totalDistance = Math.max(totalDistance, fieldValues[101] / 100000);
        if (fieldValues[103] || fieldValues[104]) totalTime = Math.max(totalTime, fieldValues[103] || fieldValues[104]);
        /* Calories field 129 in session record */
        if (fieldValues[129]) totalCalories = Math.max(totalCalories, fieldValues[129]);
        /* Heart rate: field 104 in record message, field 142 in session */
        if (fieldValues[104]) { avgHrSum += fieldValues[104]; hrCount++; if (fieldValues[104] > maxHr) maxHr = fieldValues[104]; }
        /* Field 2 in session = sport, field 253 = timestamp */
      }
    }
    if (totalDistance > 0 || totalTime > 0) {
      results.push({
        id: 'fit_' + Date.now(),
        source: 'FIT',
        name: 'Attività FIT',
        type: 'Ride',
        date: new Date().toISOString().slice(0, 10),
        duration: Math.round(totalTime / 60),
        distance: Math.round(totalDistance * 10) / 10,
        elevation: null,
        avgHr: hrCount > 0 ? Math.round(avgHrSum / hrCount) : null,
        maxHr: maxHr || null,
        calories: totalCalories || null,
        avgSpeed: null,
        url: ''
      });
    }
  } catch (e) {
    /* Parsing error: return empty */
  }
  return results;
}
