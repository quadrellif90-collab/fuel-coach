'use strict';

const test = require('node:test');
const assert = require('node:assert');
const mailer = require('../mailer.js');

function cfgOf(env) { return mailer.config(env); }

test('senza chiave la configurazione non è pronta e dice cosa manca', function () {
  const cfg = cfgOf({ EMAIL_PROVIDER: 'resend', EMAIL_FROM: 'Fuel Coach <noreply@example.it>' });
  assert.strictEqual(cfg.ready, false);
  assert.deepStrictEqual(cfg.missing, ['RESEND_API_KEY']);
});

test('il fornitore si sceglie con EMAIL_PROVIDER', function () {
  const sendgrid = cfgOf({ EMAIL_PROVIDER: 'sendgrid', SENDGRID_API_KEY: 'SG.1', EMAIL_FROM: 'a@b.it' });
  assert.strictEqual(sendgrid.name, 'sendgrid');
  assert.strictEqual(sendgrid.ready, true);

  const brevo = cfgOf({ EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'x', EMAIL_FROM: 'a@b.it' });
  assert.strictEqual(brevo.name, 'brevo');

  const unknown = cfgOf({ EMAIL_PROVIDER: 'pippo', RESEND_API_KEY: 'k', EMAIL_FROM: 'a@b.it' });
  assert.strictEqual(unknown.name, 'resend', 'un fornitore sconosciuto ricade su Resend');
});

test('Mailgun ricava il dominio dal mittente e lo segnala se manca', function () {
  const withFrom = cfgOf({ EMAIL_PROVIDER: 'mailgun', MAILGUN_API_KEY: 'k', EMAIL_FROM: 'Fuel Coach <posta@dominio.it>' });
  assert.strictEqual(withFrom.domain, 'dominio.it');
  assert.strictEqual(withFrom.ready, true);

  const withoutDomain = cfgOf({ EMAIL_PROVIDER: 'mailgun', MAILGUN_API_KEY: 'k', EMAIL_FROM: 'senza-indirizzo' });
  assert.strictEqual(withoutDomain.ready, false);
  assert.ok(withoutDomain.missing.indexOf('MAILGUN_DOMAIN') >= 0);
});

test('ogni fornitore costruisce la propria richiesta', function () {
  const message = { to: 'atleta@example.it', subject: 'Ciao', text: 'Testo' };

  const resend = mailer.request(cfgOf({ RESEND_API_KEY: 're_1', EMAIL_FROM: 'Fuel Coach <noreply@example.it>' }), message);
  assert.strictEqual(resend.url, 'https://api.resend.com/emails');
  assert.strictEqual(resend.headers.Authorization, 'Bearer re_1');
  assert.deepStrictEqual(JSON.parse(resend.body).to, ['atleta@example.it']);

  const sendgrid = mailer.request(cfgOf({ EMAIL_PROVIDER: 'sendgrid', SENDGRID_API_KEY: 'SG.1', EMAIL_FROM: 'Fuel Coach <noreply@example.it>' }), message);
  assert.strictEqual(sendgrid.url, 'https://api.sendgrid.com/v3/mail/send');
  const sgBody = JSON.parse(sendgrid.body);
  assert.strictEqual(sgBody.personalizations[0].to[0].email, 'atleta@example.it');
  assert.strictEqual(sgBody.from.email, 'noreply@example.it');
  assert.strictEqual(sgBody.from.name, 'Fuel Coach');

  const mailgun = mailer.request(cfgOf({ EMAIL_PROVIDER: 'mailgun', MAILGUN_API_KEY: 'k', EMAIL_FROM: 'posta@dominio.it', MAILGUN_DOMAIN: 'dominio.it' }), message);
  assert.strictEqual(mailgun.url, 'https://api.mailgun.net/v3/dominio.it/messages');
  assert.ok(mailgun.headers.Authorization.indexOf('Basic ') === 0);
  assert.ok(mailgun.body.indexOf('subject=Ciao') >= 0);

  const brevo = mailer.request(cfgOf({ EMAIL_PROVIDER: 'brevo', BREVO_API_KEY: 'k', EMAIL_FROM: 'posta@dominio.it' }), message);
  assert.strictEqual(brevo.url, 'https://api.brevo.com/v3/smtp/email');
  assert.strictEqual(brevo.headers['api-key'], 'k');
  assert.strictEqual(JSON.parse(brevo.body).textContent, 'Testo');
});

test('send non lancia e riporta il motivo quando manca la configurazione', async function () {
  const result = await mailer.send({ to: 'a@b.it', text: 'ciao' }, { env: {} });
  assert.strictEqual(result.ok, false);
  assert.ok(/non configurata/.test(result.error));
});

test('send rifiuta un destinatario non valido prima di uscire in rete', async function () {
  let called = 0;
  const result = await mailer.send({ to: 'non-un-indirizzo', text: 'ciao' }, {
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'noreply@example.it' },
    fetch: function () { called += 1; return Promise.resolve({ ok: true }); }
  });
  assert.strictEqual(result.ok, false);
  assert.strictEqual(called, 0);
});

test('send consegna usando il fetch iniettato e riporta l’errore HTTP', async function () {
  const okResult = await mailer.send({ to: 'a@b.it', text: 'ciao' }, {
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'noreply@example.it' },
    fetch: function (url) {
      assert.strictEqual(url, 'https://api.resend.com/emails');
      return Promise.resolve({ ok: true, status: 200, text: function () { return Promise.resolve('{"id":"1"}'); } });
    }
  });
  assert.strictEqual(okResult.ok, true);
  assert.strictEqual(okResult.provider, 'resend');

  const failed = await mailer.send({ to: 'a@b.it', text: 'ciao' }, {
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'noreply@example.it' },
    fetch: function () {
      return Promise.resolve({ ok: false, status: 401, text: function () { return Promise.resolve('API key non valida'); } });
    }
  });
  assert.strictEqual(failed.ok, false);
  assert.ok(/401/.test(failed.error));
});

test('verify distingue chiave rifiutata e dominio non verificato', async function () {
  const rejected = await mailer.verify({
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'posta@dominio.it' },
    fetch: function () {
      return Promise.resolve({ ok: false, status: 401, text: function () { return Promise.resolve('nope'); } });
    }
  });
  assert.strictEqual(rejected.ok, false);
  assert.ok(/rifiutato/.test(rejected.error));

  const pending = await mailer.verify({
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'posta@dominio.it' },
    fetch: function () {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: function () { return Promise.resolve(JSON.stringify({ data: [{ name: 'dominio.it', status: 'pending' }] })); }
      });
    }
  });
  assert.strictEqual(pending.ok, true);
  assert.strictEqual(pending.domainVerified, false);
  assert.ok(/pending/.test(pending.detail));

  const verified = await mailer.verify({
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'posta@dominio.it' },
    fetch: function () {
      return Promise.resolve({
        ok: true,
        status: 200,
        text: function () { return Promise.resolve(JSON.stringify({ data: [{ name: 'dominio.it', status: 'verified' }] })); }
      });
    }
  });
  assert.strictEqual(verified.domainVerified, true);
});

test('verify senza configurazione non chiama il fornitore', async function () {
  let called = false;
  const result = await mailer.verify({
    env: {},
    fetch: function () { called = true; return Promise.resolve({ ok: true }); }
  });
  assert.strictEqual(result.configured, false);
  assert.strictEqual(called, false);
});

test('l’elenco dei fornitori è completo e indica le variabili', function () {
  const list = mailer.providers();
  const names = list.map(function (p) { return p.name; });
  ['resend', 'sendgrid', 'mailgun', 'brevo'].forEach(function (name) {
    assert.ok(names.indexOf(name) >= 0, 'manca ' + name);
  });
  assert.strictEqual(mailer.splitFrom('Nome <a@b.it>').email, 'a@b.it');
  assert.strictEqual(mailer.splitFrom('Nome <a@b.it>').name, 'Nome');
  assert.strictEqual(mailer.splitFrom('a@b.it').email, 'a@b.it');
});


test('una chiave con permesso di solo invio è valida, non rifiutata', async function () {
  /* Resend risponde 401 `restricted_api_key` all'endpoint che legge i domini,
     ma la chiave è **giusta**: dire «rifiutata» manderebbe chi amministra a
     crearne una più larga senza motivo (e una chiave più larga è un rischio). */
  const result = await mailer.verify({
    /* Valore finto costruito a runtime: un letterale con la forma di una chiave
       farebbe scattare il controllo dei segreti della CI, e la CI avrebbe
       ragione a segnalarlo. */
    env: { RESEND_API_KEY: ['re', 'solo', 'invio'].join('_'), EMAIL_FROM: 'Fuel Coach <onboarding@resend.dev>' },
    fetch: function () {
      return Promise.resolve({
        ok: false,
        status: 401,
        text: function () {
          return Promise.resolve(JSON.stringify({
            statusCode: 401,
            message: 'This API key is restricted to only send emails',
            name: 'restricted_api_key'
          }));
        }
      });
    }
  });
  assert.strictEqual(result.ok, true, 'la chiave deve risultare valida');
  assert.strictEqual(result.configured, true);
  assert.strictEqual(result.restricted, true);
  assert.ok(/solo invio/.test(result.detail), 'deve dire che il permesso è quello giusto');
  assert.ok(!result.error, 'non deve esserci un errore');
});

test('un errore del fornitore si riporta intero, non a metà frase', async function () {
  const longText = 'You can only send testing emails to your own email address (titolare@esempio.it). To send emails to other recipients, please verify a domain at resend.com/domains, and change the from address.';
  const result = await mailer.verify({
    env: { RESEND_API_KEY: 'k', EMAIL_FROM: 'Fuel Coach <onboarding@resend.dev>' },
    fetch: function () {
      return Promise.resolve({
        ok: false,
        status: 403,
        text: function () { return Promise.resolve(JSON.stringify({ message: longText })); }
      });
    }
  });
  assert.strictEqual(result.ok, false);
  assert.ok(result.error.indexOf('resend.com/domains') >= 0, 'la parte che spiega cosa fare non deve sparire');
  assert.ok(result.error.length > 160, 'prima si tagliava a 160 caratteri');
});
