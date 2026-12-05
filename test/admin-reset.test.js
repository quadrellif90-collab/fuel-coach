'use strict';
/* Il recupero della password dell'amministratore: la posta porta un link
   monouso, mai la password. */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../admin-reset.js');

test('il link di reset vale trenta minuti e si riconosce solo con il suo token', function () {
  const state = {};
  const now = Date.parse('2026-12-05T10:00:00Z');
  const made = R.create(state, now);
  assert.equal(made.expiresAt, now + 30 * 60 * 1000);
  assert.equal(R.matches(state.adminReset, made.token, now + 60000), true);
  assert.equal(R.matches(state.adminReset, 'token-sbagliato', now + 60000), false);
});

test('nell’archivio non resta il token in chiaro, solo l’impronta', function () {
  const state = {};
  const made = R.create(state, Date.now());
  assert.equal(JSON.stringify(state).indexOf(made.token), -1, 'il token non deve stare nello stato');
  assert.match(state.adminReset.tokenHash, /^[0-9a-f]{64}$/);
});

test('scaduto, già usato o con troppi tentativi il link non vale più', function () {
  const state = {};
  const now = Date.parse('2026-12-05T10:00:00Z');
  const made = R.create(state, now);
  assert.equal(R.matches(state.adminReset, made.token, now + 31 * 60 * 1000), false, 'scaduto');
  state.adminReset.usedAt = now + 1;
  assert.equal(R.matches(state.adminReset, made.token, now + 2), false, 'già usato');
  state.adminReset = { tokenHash: R.hash(made.token), expiresAt: now + 1e6, attempts: R.MAX_ATTEMPTS, usedAt: 0 };
  assert.equal(R.matches(state.adminReset, made.token, now), false, 'troppi tentativi');
});

test('il link porta alla pagina di reset senza credenziali nell’indirizzo', function () {
  const link = R.linkFor('https://fuel-coach.onrender.com/', 'abc_DEF-123');
  assert.equal(link, 'https://fuel-coach.onrender.com/#reset-admin=abc_DEF-123');
  assert.doesNotMatch(link, /password/i);
  /* Il token sta nel frammento: non arriva al server e non finisce nei log. */
  assert.equal(R.linkFor('https://x.it', 'tok').indexOf('#reset-admin=') > 0, true);
});

test('la mail di recupero non porta la password e il token vale una volta', function () {
  const fs = require('node:fs');
  const source = fs.readFileSync(__dirname + '/../server.js', 'utf8');
  /* La mail: solo il link, nessuna password generata. Il blocco finisce dove
     comincia il ramo senza email, che invece genera la password per chi ha già
     la credenziale tecnica: quello non è la posta. */
  const start = source.indexOf("if (byEmail) {");
  const end = source.indexOf('const freshAdmin = access.generatePassword(16);', start);
  const mail = source.slice(start, end > start ? end : start + 4000);
  assert.ok(mail.length > 200, 'blocco della posta non trovato');
  assert.doesNotMatch(mail, /freshAdmin/, 'la mail non deve contenere la password generata');
  assert.match(mail, /adminResetBook\.linkFor/, 'la mail porta il link monouso');
  assert.match(mail, /expiresMinutes: 30/, 'il link scade in trenta minuti');
  /* La rotta che consuma il link: controlla il token e chiude le sessioni. */
  const routeStart = source.indexOf("pathname === '/api/admin-reset'");
  const routeEnd = source.indexOf("pathname === '/api/cron/tick'", routeStart);
  const route = source.slice(routeStart, routeEnd > routeStart ? routeEnd : routeStart + 4000);
  assert.match(route, /adminResetBook\.matches/, 'la rotta controlla il token');
  assert.match(route, /adminResetBook\.usable/, 'un link scaduto non vale');
  assert.match(route, /revokeAccountSessions\('admin'\)/, 'chi reimposta chiude le vecchie sessioni');
  assert.match(route, /record\.usedAt = Date\.now\(\)/, 'il link si consuma');
});
