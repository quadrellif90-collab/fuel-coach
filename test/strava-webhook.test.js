'use strict';
/* Webhook Strava: la verifica e quali eventi toccano il diario.
   La risposta a Strava parte prima della sincronizzazione, perché il fornitore
   chiude la connessione se aspetta. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const integrations = require('../integrations.js');

test('la verifica risponde con la sfida solo con il token giusto', function () {
  const query = 'hub.mode=subscribe&hub.verify_token=segreto-di-prova&hub.challenge=12345';
  const ok = integrations.stravaWebhookVerify(query, 'segreto-di-prova');
  assert.equal(ok.ok, true, ok.error || '');
  assert.equal(ok.challenge, '12345', 'la sfida va restituita come arriva');
  assert.ok(!integrations.stravaWebhookVerify(query, 'altro-token').ok, 'token diverso');
  assert.ok(!integrations.stravaWebhookVerify(query, '').ok, 'senza token sul server');
  assert.ok(!integrations.stravaWebhookVerify('hub.mode=subscribe&hub.verify_token=&hub.challenge=1', '').ok, 'senza niente non si accetta');
  assert.ok(!integrations.stravaWebhookVerify('hub.mode=unsubscribe&hub.verify_token=segreto-di-prova&hub.challenge=1', 'segreto-di-prova').ok);
});

test('attività create o aggiornate si sincronizzano; cancellate e accesso tolto hanno la loro azione', function () {
  assert.deepEqual(integrations.stravaEventOf({ object_type: 'activity', aspect_type: 'create', owner_id: '42', object_id: '9' }),
    { handle: true, action: 'sync', ownerId: '42', objectId: '9' });
  assert.deepEqual(integrations.stravaEventOf({ object_type: 'activity', aspect_type: 'update', owner_id: '42', object_id: '9' }),
    { handle: true, action: 'sync', ownerId: '42', objectId: '9' });
  assert.deepEqual(integrations.stravaEventOf({ object_type: 'activity', aspect_type: 'delete', owner_id: '42', object_id: '9' }),
    { handle: true, action: 'delete', ownerId: '42', objectId: '9' }, 'attività cancellata su Strava: si toglie anche dal diario locale');
  assert.deepEqual(integrations.stravaEventOf({ object_type: 'athlete', aspect_type: 'update', owner_id: '42', object_id: '42', updates: { authorized: 'false' } }),
    { handle: true, action: 'disconnect', ownerId: '42', objectId: '42' }, 'accesso tolto dall’atleta: l’integrazione si chiude');
  assert.equal(integrations.stravaEventOf({ object_type: 'athlete', aspect_type: 'update', owner_id: '42', updates: { authorized: 'true' } }).handle, false);
  assert.equal(integrations.stravaEventOf({ object_type: 'athlete', aspect_type: 'update', owner_id: '42' }).handle, false);
  assert.equal(integrations.stravaEventOf({ object_type: 'activity', aspect_type: 'create' }).handle, false, 'senza proprietario');
  assert.equal(integrations.stravaEventOf(null).handle, false);
});

test('il webhook si risponde prima della sincronizzazione', function () {
  const server = fs.readFileSync('server.js', 'utf8');
  const start = server.indexOf("pathname === '/api/strava/webhook' && req.method === 'POST'");
  const end = server.indexOf("pathname === '/api/strava/sync'");
  assert.ok(start > 0 && end > start, 'la rotta del webhook deve precedere quella della sincronizzazione');
  const block = server.slice(start, end);
  assert.match(block, /setImmediate\(/, 'la sincronizzazione parte dopo la risposta');
  assert.match(block, /sendJson\(res, 202/, 'Strava riceve subito che è in coda');
  assert.match(block, /fetchStravaActivitiesFor/, 'la sincronizzazione usa la funzione provata');
  assert.ok(block.indexOf('setImmediate(') < block.indexOf('sendJson(res, 202'), 'prima si risponde, poi si sincronizza');
  assert.doesNotMatch(block, /sendJson\(res, 500/, 'un errore del fornitore non si racconta a Strava come guasto nostro');
});

test('il token di verifica arriva dalla configurazione del server', function () {
  const server = fs.readFileSync('server.js', 'utf8');
  assert.match(server, /stravaWebhookVerify\([\s\S]{0,200}process\.env\.STRAVA_WEBHOOK_VERIFY_TOKEN/,
    'il token si legge dalla configurazione, non da ciò che arriva nella richiesta');
});

/* `.env.example` non entra nel contesto della build (solo nomi di variabili,
   ma il contesto esclude i file che cominciano con un punto): la prova gira in
   locale e in CI, dove il file c'è. Nell'immagine resta la prova qui sopra. */
test('il nome della variabile è dichiarato nell’esempio di configurazione', { skip: !fs.existsSync('.env.example') && 'il contesto della build non porta .env.example' }, function () {
  const env = fs.readFileSync('.env.example', 'utf8');
  assert.match(env, /STRAVA_WEBHOOK_VERIFY_TOKEN=/, 'il nome della variabile va dichiarato, senza il valore');
});
