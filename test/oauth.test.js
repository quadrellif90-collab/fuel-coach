'use strict';

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const oauth = require('../oauth.js');

test('l’accesso al fornitore AI usa PKCE: al fornitore va solo la sfida SHA-256', function () {
  const verifier = oauth.pkceVerifier();
  assert.match(verifier, /^[A-Za-z0-9_-]{43}$/, 'il verifier è base64url di 32 byte');
  const challenge = oauth.pkceChallenge(verifier);
  assert.match(challenge, /^[A-Za-z0-9_-]{43}$/, 'la sfida è base64url senza riempimento');
  const expected = crypto.createHash('sha256').update(verifier, 'utf8').digest('base64url');
  assert.strictEqual(challenge, expected);
  assert.notStrictEqual(oauth.pkceVerifier(), verifier, 'un verifier nuovo per ogni accesso');

  /* L’indirizzo porta al fornitore il ritorno, la sfida e lo state: il
     verifier non compare da nessuna parte. */
  const made = oauth.pkceAuthorizeUrl({
    callbackUrl: 'https://fuel-coach.example/api/ai/callback',
    verifier: verifier,
    state: 'stato-monouso',
    label: 'Fuel Coach'
  });
  assert.equal(made.ok, true, made.error || '');
  const url = new URL(made.url);
  assert.equal(url.origin + url.pathname, 'https://openrouter.ai/auth');
  assert.equal(url.searchParams.get('callback_url'), 'https://fuel-coach.example/api/ai/callback');
  assert.equal(url.searchParams.get('code_challenge'), challenge);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('state'), 'stato-monouso');
  assert.equal(url.searchParams.get('key_label'), 'Fuel Coach');
  assert.equal(made.url.indexOf(verifier), -1, 'il verifier non esce dal server');
});

test('senza ritorno HTTPS o senza verifier l’accesso non si avvia', function () {
  assert.ok(oauth.pkceAuthorizeUrl({ callbackUrl: 'http://fuel-coach.example/api/ai/callback', verifier: 'v' }).ok === false);
  assert.ok(oauth.pkceAuthorizeUrl({ callbackUrl: 'https://fuel-coach.example/api/ai/callback', verifier: '' }).ok === false);
});

test('lo scambio del codice porta codice e verifier e nient’altro', function () {
  const request = oauth.pkceTokenRequest({ code: 'codice-1', verifier: 'verifier-1' });
  assert.equal(request.ok, true, request.error || '');
  assert.equal(request.url, 'https://openrouter.ai/api/v1/auth/keys');
  assert.equal(request.method, 'POST');
  const body = JSON.parse(request.body);
  assert.deepEqual(body, { code: 'codice-1', code_verifier: 'verifier-1', code_challenge_method: 'S256' });
  assert.ok(oauth.pkceTokenRequest({ code: '', verifier: 'v' }).ok === false);
  assert.ok(oauth.pkceTokenRequest({ code: 'c', verifier: '' }).ok === false);

  /* La chiave che torna vale per l’account della persona: vuota o troppo corta
     non si accetta. */
  assert.deepEqual(oauth.normalizePkceKey({ key: 'sk-or-v1-abcdef123456' }), { ok: true, key: 'sk-or-v1-abcdef123456' });
  assert.equal(oauth.normalizePkceKey({ key: 'corta' }).ok, false);
  assert.equal(oauth.normalizePkceKey({}).ok, false);
  assert.equal(oauth.normalizePkceKey(null).ok, false);
});

test('il fornitore AI dichiara di collegarsi con l’accesso, non con la chiave', function () {
  const info = oauth.PROVIDERS.openrouter;
  assert.equal(info.kind, 'ai');
  assert.equal(info.flow, 'oauth2-pkce');
  assert.equal(info.apiBase, 'https://openrouter.ai/api/v1');
  assert.deepEqual(info.envKeys, [], 'nessuna credenziale dell’app da configurare');
});

test('percentEncode segue RFC 3986', function () {
  assert.strictEqual(oauth.percentEncode('a b'), 'a%20b');
  assert.strictEqual(oauth.percentEncode('a+b'), 'a%2Bb');
  assert.strictEqual(oauth.percentEncode('!*'), '%21%2A');
  assert.strictEqual(oauth.percentEncode("l'arte"), 'l%27arte');
});

test('la firma OAuth 1.0a è coerente con la base string', function () {
  const signed = oauth.signOAuth1({
    method: 'POST',
    url: 'https://api.example.com/1.1/resource.json?include=true',
    params: { status: 'Ciao mondo' },
    consumerKey: 'ck',
    consumerSecret: 'cs',
    token: 'tk',
    tokenSecret: 'ts',
    nonce: 'abc123',
    timestamp: 1700000000
  });

  const expected = crypto.createHmac('sha1', oauth.percentEncode('cs') + '&' + oauth.percentEncode('ts'))
    .update(signed.baseString)
    .digest('base64');
  assert.strictEqual(signed.signature, expected);
  assert.ok(signed.baseString.indexOf('POST&') === 0);
  assert.ok(signed.baseString.indexOf(encodeURIComponent('https://api.example.com/1.1/resource.json')) >= 0);
  assert.ok(signed.header.indexOf('OAuth ') === 0);
  assert.ok(signed.header.indexOf('oauth_signature=') >= 0);
  assert.ok(signed.header.indexOf('oauth_token=') >= 0);
  assert.ok(signed.header.indexOf('oauth_nonce=') >= 0);
});

test('cambiare il segreto cambia la firma', function () {
  const base = {
    method: 'GET', url: 'https://api.example.com/x', params: {},
    consumerKey: 'ck', token: 'tk', tokenSecret: 'ts', nonce: 'n1', timestamp: 1700000000
  };
  const first = oauth.signOAuth1(Object.assign({}, base, { consumerSecret: 'uno' }));
  const second = oauth.signOAuth1(Object.assign({}, base, { consumerSecret: 'due' }));
  assert.notStrictEqual(first.signature, second.signature);
});

test('le credenziali si leggono dall’ambiente e dicono cosa manca', function () {
  const ok = oauth.credentials('strava', { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: '2' });
  assert.strictEqual(ok.ok, true);
  assert.strictEqual(ok.clientId, '1');

  /* Garmin ora usa una chiave personale, non le credenziali dell'app. */
  const missing = oauth.credentials('garmin', {});
  assert.strictEqual(missing.ok, false);
  assert.deepStrictEqual(missing.missing, ['GARMIN_API_KEY']);
  const withKey = oauth.credentials('garmin', { GARMIN_API_KEY: 'chiave' });
  assert.strictEqual(withKey.ok, true);
});

test('l’indirizzo di autorizzazione OAuth 2.0 contiene scope e state', function () {
  const built = oauth.authorizeUrl('strava', { clientId: '42', redirectUri: 'https://app.example/api/connections/callback', state: 's1' });
  assert.strictEqual(built.ok, true);
  const url = new URL(built.url);
  assert.strictEqual(url.searchParams.get('client_id'), '42');
  assert.strictEqual(url.searchParams.get('scope'), 'activity:read');
  assert.strictEqual(url.searchParams.get('state'), 's1');
  assert.strictEqual(url.searchParams.get('response_type'), 'code');
});

test('Polar vuole le credenziali nell’header, Strava nel corpo', function () {
  const polar = oauth.tokenRequest('polar', { code: 'c', clientId: 'id', clientSecret: 'sec', redirectUri: 'https://x' });
  assert.strictEqual(polar.ok, true);
  assert.ok(polar.headers.Authorization.indexOf('Basic ') === 0);
  assert.strictEqual(Buffer.from(polar.headers.Authorization.slice(6), 'base64').toString(), 'id:sec');

  const strava = oauth.tokenRequest('strava', { code: 'c', clientId: 'id', clientSecret: 'sec' });
  assert.ok(strava.body.indexOf('client_secret=sec') >= 0);
  assert.ok(strava.body.indexOf('grant_type=authorization_code') >= 0);
});

test('senza codice o credenziali non si costruisce lo scambio', function () {
  assert.ok(oauth.tokenRequest('strava', { clientId: 'a', clientSecret: 'b' }).error);
  assert.ok(oauth.tokenRequest('strava', { code: 'c' }).error);
  assert.ok(oauth.refreshRequest('strava', { clientId: 'a', clientSecret: 'b' }).error);
});

test('normalizeToken calcola la scadenza e legge il segreto OAuth 1', function () {
  const token = oauth.normalizeToken('strava', { access_token: 'a', refresh_token: 'r', expires_in: 3600, athlete: { id: 99, firstname: 'Giulia', lastname: 'Rossi' } });
  assert.strictEqual(token.ok, true);
  assert.strictEqual(token.accessToken, 'a');
  assert.ok(token.expiresAt > Math.floor(Date.now() / 1000));
  assert.strictEqual(token.raw.athleteName, 'Giulia Rossi');

  const oauth1 = oauth.normalizeToken('garmin', { oauth_token: 't', oauth_token_secret: 's' });
  assert.strictEqual(oauth1.tokenSecret, 's');
  assert.strictEqual(oauth.normalizeToken('strava', {}).ok, false);
});

test('needsRefresh scatta poco prima della scadenza', function () {
  const now = Math.floor(Date.now() / 1000);
  assert.strictEqual(oauth.needsRefresh({ expiresAt: now + 60 }), true);
  assert.strictEqual(oauth.needsRefresh({ expiresAt: now + 3600 }), false);
  assert.strictEqual(oauth.needsRefresh({ expiresAt: 0 }), false);
});

/* Garmin usa la chiave personale (flow 'key'), quindi il flusso OAuth 1.0a si
   prova su FatSecret, che resta un servizio OAuth 1.0a. */
test('OAuth 1.0a costruisce richiesta del token, autorizzazione e accesso', function () {
  const request = oauth.requestTokenRequest('fatsecret', { consumerKey: 'ck', consumerSecret: 'cs', callbackUrl: 'https://app.example/cb' });
  assert.strictEqual(request.ok, true);
  assert.strictEqual(request.url, oauth.PROVIDERS.fatsecret.requestTokenUrl);
  assert.ok(request.headers.Authorization.indexOf('OAuth ') === 0);

  const access = oauth.accessTokenRequest('fatsecret', { token: 't', tokenSecret: 'ts', verifier: 'v', consumerKey: 'ck', consumerSecret: 'cs' });
  assert.strictEqual(access.ok, true);
  assert.ok(access.headers.Authorization.indexOf('oauth_verifier') >= 0);

  assert.strictEqual(oauth.oauth1AuthorizeUrl('fatsecret', 'TOKEN'),
    oauth.PROVIDERS.fatsecret.authorizeUrl + '?oauth_token=TOKEN');

  /* Garmin non è più OAuth 1.0a: non deve costruire una richiesta di token. */
  assert.strictEqual(oauth.requestTokenRequest('garmin', { consumerKey: 'ck', consumerSecret: 'cs' }).ok, false);
  assert.strictEqual(oauth.PROVIDERS.garmin.flow, 'key');
});

test('le attività si normalizzano in un modello unico', function () {
  assert.strictEqual(oauth.parseIsoDuration('PT1H2M3S'), 62);
  assert.strictEqual(oauth.parseIsoDuration('P1DT2H'), 1560);
  assert.strictEqual(oauth.parseIsoDuration(''), 0);

  const activity = oauth.normalizeActivity('strava', {
    id: 1234, name: 'Giro lungo', type: 'Ride', start_date_local: '2026-05-10T07:30:00Z',
    moving_time: 7200, distance: 65000, average_heartrate: 132.4, max_heartrate: 168, average_watts: 210, total_elevation_gain: 640
  });
  assert.strictEqual(activity.id, 'strava_1234');
  assert.strictEqual(activity.date, '2026-05-10');
  assert.strictEqual(activity.sport, 'ciclismo');
  assert.strictEqual(activity.duration, 120);
  assert.strictEqual(activity.distance, 65);
  assert.strictEqual(activity.avgHr, 132);
  assert.strictEqual(activity.maxHr, 168);
  assert.strictEqual(activity.avgPower, 210);
  assert.strictEqual(activity.elevation, 640);

  assert.strictEqual(oauth.normalizeActivity('strava', {}), null);
});

test('le attività si chiedono a Strava, Polar e Garmin personale', function () {
  const strava = oauth.activityRequest('strava', { accessToken: 't', since: 0 });
  assert.strictEqual(strava.ok, true);
  assert.ok(strava.url.indexOf('/athlete/activities?after=') >= 0);
  assert.strictEqual(strava.headers.Authorization, 'Bearer t');

  assert.ok(oauth.activityRequest('polar', { accessToken: 't' }).error, 'Polar richiede l’identificativo utente');
  const polar = oauth.activityRequest('polar', { accessToken: 't', userId: 'u1' });
  assert.ok(polar.url.indexOf('/users/u1/exercise-transactions') >= 0);

  /* Garmin Connect Personal: serve il token dello scambio, non la chiave. */
  assert.ok(oauth.activityRequest('garmin', {}).error, 'senza token non si chiede nulla');
  const garmin = oauth.activityRequest('garmin', { accessToken: 'g-token', sinceDate: '2026-11-01' });
  assert.strictEqual(garmin.ok, true);
  assert.ok(garmin.url.indexOf('personal.connectapi.garmin.com/activitylist-service') >= 0, garmin.url);
  assert.ok(garmin.url.indexOf('startDate=2026-11-01') >= 0);
  assert.strictEqual(garmin.headers.Authorization, 'Bearer g-token');
});

test('la chiave personale Garmin si scambia con un token e la scadenza viene dal JWT', function () {
  const request = oauth.garminTokenRequest(' chiave-di-prova ');
  assert.strictEqual(request.ok, true);
  assert.strictEqual(request.method, 'POST');
  assert.ok(request.url.indexOf('/personalapitoken-service/personal-api/personal-api-key/token') > 0);
  assert.strictEqual(request.headers.Authorization, 'ApiKey chiave-di-prova');
  assert.strictEqual(oauth.garminTokenRequest('').ok, false);

  const payload = Buffer.from(JSON.stringify({ exp: 1800000000 })).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const token = 'aaa.' + payload + '.ccc';
  assert.strictEqual(oauth.garminTokenExpiry(token, 1700000000), 1800000000);
  /* Token illeggibile: ripiego di poche ore, non l'eternità. */
  const fallback = oauth.garminTokenExpiry('non-un-jwt', 1700000000);
  assert.ok(fallback > 1700000000 && fallback <= 1700000000 + 6 * 3600);
});

test('le ricerche nutrizionali costruiscono gli indirizzi giusti', function () {
  const edamam = oauth.nutritionSearch('edamam', { query: 'riso', appId: 'id', appKey: 'k' });
  assert.strictEqual(edamam.ok, true);
  const url = new URL(edamam.url);
  assert.strictEqual(url.searchParams.get('ingr'), 'riso');
  assert.strictEqual(url.searchParams.get('app_id'), 'id');

  const nutritionix = oauth.nutritionSearch('nutritionix', { query: 'riso', appId: 'id', appKey: 'k' });
  assert.strictEqual(nutritionix.method, 'POST');
  assert.strictEqual(nutritionix.headers['x-app-id'], 'id');

  assert.ok(oauth.nutritionSearch('fatsecret', { query: 'riso' }).error);
  assert.ok(oauth.nutritionSearch('edamam', { query: 'r' }).error);
});

test('i risultati esterni diventano alimenti con valori per 100 g', function () {
  const edamam = oauth.normalizeFoods('edamam', {
    hints: [{ food: { label: 'Riso bianco', nutrients: { ENERC_KCAL: 130, PROCNT: 2.7, CHOCDF: 28, FAT: 0.3, FIBTG: 0.4 } } }]
  });
  assert.strictEqual(edamam.length, 1);
  assert.strictEqual(edamam[0].kcal, 130);
  assert.strictEqual(edamam[0].source, 'edamam');

  const nutritionix = oauth.normalizeFoods('nutritionix', {
    foods: [{ food_name: 'Riso', serving_weight_grams: 50, nf_calories: 65, nf_protein: 1.35, nf_total_carbohydrate: 14, nf_total_fat: 0.15 }]
  });
  assert.strictEqual(nutritionix[0].kcal, 130, 'i valori vengono riportati a 100 g');

  assert.deepStrictEqual(oauth.normalizeFoods('sconosciuto', {}), []);
});

test('l’elenco dei provider copre allenamento, nutrizione e messaggistica', function () {
  const list = oauth.providerList();
  const keys = list.map(function (p) { return p.key; });
  ['strava', 'garmin', 'polar', 'coros', 'fatsecret', 'edamam', 'nutritionix', 'slack'].forEach(function (key) {
    assert.ok(keys.indexOf(key) >= 0, 'manca ' + key);
  });
  assert.deepStrictEqual(oauth.TRAINING, ['strava', 'garmin', 'polar', 'coros', 'suunto', 'whoop', 'openhealthsync']);
  assert.ok(oauth.randomState().length === 32);
});


test('i servizi nutrizionali dichiarano se sono gratuiti o a pagamento', function () {
  const list = oauth.providerList();
  oauth.NUTRITION.forEach(function (key) {
    const provider = list.filter(function (p) { return p.key === key; })[0];
    assert.ok(provider, 'manca ' + key + ' nell’elenco');
    assert.ok(provider.cost && provider.cost.length > 5, key + ' deve dichiarare il costo');
  });
  const edamam = list.filter(function (p) { return p.key === 'edamam'; })[0];
  assert.ok(/pagamento/.test(edamam.cost), 'Edamam non ha più un piano gratuito');
  const fatsecret = list.filter(function (p) { return p.key === 'fatsecret'; })[0];
  assert.ok(/gratuito/.test(fatsecret.cost), 'FatSecret Basic è gratuito');
});
