'use strict';
/* Il file di segnalazione (RFC 9116) si genera dal server: qui si prova la
   forma del testo, la validazione del recapito e il caso in cui il recapito
   non è dichiarato. Un indirizzo inventato non deve mai comparire. */

const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../securitytxt.js');

const NOW = Date.parse('2026-12-08T12:00:00Z');

test('un recapito si accetta solo con la forma attesa', function () {
  assert.equal(T.normalizeContact('mailto:sicurezza@example.org'), 'mailto:sicurezza@example.org');
  assert.equal(T.normalizeContact('https://example.org/segnalazioni'), 'https://example.org/segnalazioni');
  assert.equal(T.normalizeContact('  mailto:sicurezza@example.org  '), 'mailto:sicurezza@example.org');
  assert.equal(T.normalizeContact('http://example.org'), '', 'senza HTTPS non si pubblica un recapito');
  assert.equal(T.normalizeContact('javascript:alert(1)'), '');
  assert.equal(T.normalizeContact('sicurezza@example.org'), '', 'senza schema non è un recapito');
  assert.equal(T.normalizeContact('mailto:nonvalido'), '');
  assert.equal(T.normalizeContact(''), '');
  assert.equal(T.normalizeContact(null), '');
});

test('il recapito dell’archivio vince sull’ambiente e uno vuoto lo toglie', function () {
  const env = { SECURITY_CONTACT: 'mailto:env@example.org' };
  assert.equal(T.contactFor({}, env), 'mailto:env@example.org');
  assert.equal(T.contactFor({ securityContact: 'mailto:archivio@example.org' }, env), 'mailto:archivio@example.org');
  assert.equal(T.contactFor({ securityContact: '' }, env), '', 'vuoto salvato toglie il recapito');
  assert.equal(T.contactFor({ securityContact: 'http://non-valido' }, env), '', 'un recapito non valido non ripiega sull’ambiente');
  const archive = T.summaryFor({ securityContact: 'https://example.org/security' }, env);
  assert.equal(archive.configured, true);
  assert.equal(archive.contact, 'https://example.org/security');
  assert.equal(archive.stored, 'https://example.org/security');
  assert.equal(archive.source, 'archive');
  const fromEnv = T.summaryFor({}, env);
  assert.equal(fromEnv.configured, true);
  assert.equal(fromEnv.stored, '');
  assert.equal(fromEnv.source, 'env');
  assert.equal(T.summaryFor({}, {}).source, 'none');
  assert.equal(T.summaryFor({ securityContact: '' }, env).configured, false);
  assert.equal(T.summaryFor({ securityContact: '' }, env).source, 'none');
});

test('un recapito non può aggiungere righe al file', function () {
  const injected = T.normalizeContact('mailto:a@b.it\nContact: mailto:male@evil.test');
  assert.equal(injected, '', 'la riga nuova avrebbe creato un secondo Contact');
  const text = T.body({ contact: 'mailto:a@b.it\nExpires: 2000-01-01T00:00:00.000Z', origin: 'fuel-coach.test', now: NOW });
  assert.equal(text.split('\n').filter(function (line) { return /^Expires:/.test(line); }).length, 1);
  assert.match(text, /Expires: 2027-/, 'la scadenza è quella calcolata, non quella iniettata');
});

test('con il recapito dichiarato il file lo pubblica', function () {
  const text = T.body({ contact: 'mailto:sicurezza@example.org', origin: 'fuel-coach.test', now: NOW });
  assert.match(text, /^Contact: mailto:sicurezza@example\.org$/m);
  assert.match(text, /^Expires: 2027-12-08T12:00:00\.000Z$/m);
  assert.match(text, /^Preferred-Languages: it, en$/m);
  assert.match(text, /^Policy: https:\/\/fuel-coach\.test\/SECURITY\.md$/m);
  assert.match(text, /^Canonical: https:\/\/fuel-coach\.test\/\.well-known\/security\.txt$/m);
});

test('senza recapito non si inventa un contatto', function () {
  const text = T.body({ contact: '', origin: 'fuel-coach.test', now: NOW });
  assert.doesNotMatch(text, /^Contact:/m, 'nessun Contact contraffatto');
  assert.match(text, /^# Contact non configurato/m, 'la mancanza si dichiara');
  assert.match(text, /^Policy: /m, 'la policy resta leggibile');
  assert.equal(T.summarize({}).configured, false);
  assert.equal(T.summarize({ SECURITY_CONTACT: 'mailto:sicurezza@example.org' }).configured, true);
});

test('l’origine si accetta solo come host e sempre in HTTPS', function () {
  assert.equal(T.originOf('fuel-coach.onrender.com'), 'https://fuel-coach.onrender.com');
  assert.equal(T.originOf('https://fuel-coach.onrender.com/'), 'https://fuel-coach.onrender.com');
  assert.equal(T.originOf('https://fuel-coach.onrender.com/app'), 'https://fuel-coach.onrender.com', 'il percorso non entra nell’origine');
  assert.equal(T.originOf('http://fuel-coach.onrender.com'), 'https://fuel-coach.onrender.com', 'lo schema è sempre HTTPS');
  assert.equal(T.originOf(''), '');
  assert.equal(T.originOf('non un host'), '');
});

test('la scadenza si sposta da sola: fra un anno non è già passata', function () {
  const later = Date.parse('2031-06-01T00:00:00Z');
  const text = T.body({ contact: 'mailto:sicurezza@example.org', origin: 'fuel-coach.test', now: later });
  const expires = /^Expires: (\S+)$/m.exec(text);
  assert.ok(expires, 'manca Expires');
  assert.ok(Date.parse(expires[1]) > later, 'Expires è sempre davanti, senza doverlo aggiornare a mano');
});
