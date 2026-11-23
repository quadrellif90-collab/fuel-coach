'use strict';

const FDC_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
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

async function searchFoodDataCentral(query, apiKey) {
  if (!apiKey) throw new Error('ricerca USDA non configurata: registra una chiave gratuita su api.data.gov/signup');
  const normalized = query.trim().toLowerCase();
  return cached('fdc:' + normalized, 120000, async () => {
    const url = new URL(FDC_URL);
    url.searchParams.set('api_key', apiKey);
    const data = await requestJson(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: query,
        pageSize: 10,
        pageNumber: 1,
        dataType: ['Foundation', 'SR Legacy', 'Survey (FNDDS)']
      })
    });

    return (Array.isArray(data.foods) ? data.foods : []).map((food) => ({
      fdcId: String(food.fdcId),
      source: 'usda',
      name: food.description || 'Alimento senza nome',
      category: food.foodCategory || '',
      dataType: food.dataType || '',
      kcal: nutrient(food, 1008, 'Energy'),
      p: nutrient(food, 1003, 'Protein'),
      c: nutrient(food, 1005, 'Carbohydrate, by difference'),
      fat: nutrient(food, 1004, 'Total lipid (fat)'),
      fiber: nutrient(food, 1079, 'Fiber, total dietary'),
      sugar: nutrient(food, 2000, 'Sugars, total including NLEA'),
      sodium: nutrient(food, 1093, 'Sodium, Na'),
      sourceUrl: 'https://fdc.nal.usda.gov/food-details/' + encodeURIComponent(String(food.fdcId)) + '/nutrients'
    }));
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

module.exports = { searchFoodDataCentral, searchPubMed, searchOpenFoodFacts };
