'use strict';
/* Web Push: chiavi VAPID, cifratura aes128gcm (RFC 8291), firma ES256
   (RFC 8292) e invio. L'esempio del RFC 8291 è la prova che la cifratura
   parla la stessa lingua dei browser, non solo la nostra. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const push = require('../push.js');
const prompt = require('../push-prompt.js');

function receiver() {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    p256dh: ecdh.getPublicKey(null, 'uncompressed').toString('base64url'),
    auth: crypto.randomBytes(16).toString('base64url')
  };
}

function publicKeyOf(vapid) {
  const pub = Buffer.from(vapid.publicKey, 'base64url');
  return crypto.createPublicKey({
    key: {
      kty: 'EC',
      crv: 'P-256',
      x: pub.subarray(1, 33).toString('base64url'),
      y: pub.subarray(33, 65).toString('base64url')
    },
    format: 'jwk'
  });
}

test('VAPID: chiavi generate una volta, pubblica non compressa e coppia coerente', function () {
  const first = push.generateVapid();
  const pub = Buffer.from(first.publicKey, 'base64url');
  assert.equal(pub.length, 65, 'la pubblica è un punto non compresso di 65 byte');
  assert.equal(pub[0], 4, 'il punto comincia con 0x04');
  assert.equal(Buffer.from(first.privateKey, 'base64url').length, 32, 'la privata sono 32 byte');
  assert.equal(push.validVapid(first), true);
  assert.equal(push.validVapid(null), false);
  assert.equal(push.validVapid({ publicKey: 'x', privateKey: 'y' }), false);
  const other = push.generateVapid();
  assert.equal(push.validVapid({ publicKey: first.publicKey, privateKey: other.privateKey }), false,
    'pubblica e privata di due coppie diverse non sono una coppia valida');
  assert.equal(push.ensureVapid(first).publicKey, first.publicKey, 'le chiavi già presenti non si rigenerano');
  const made = push.ensureVapid(null);
  assert.equal(push.validVapid(made), true);
  assert.notEqual(made.publicKey, first.publicKey, 'senza chiavi se ne genera una nuova');
});

test('cifratura: l’esempio del RFC 8291 esce identico (aes128gcm)', function () {
  const keys = {
    p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    auth: 'BTBZMqHH6r4Tts7J_aSIgg'
  };
  const body = push.encrypt('When I grow up, I want to be a watermelon', keys, {
    salt: Buffer.from('DGv6ra1nlYgDCS1FRnbzlw', 'base64url'),
    ephemeral: { privateKey: Buffer.from('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', 'base64url') }
  });
  const expected = 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';
  assert.equal(body.toString('base64url'), expected);
  assert.equal(body.length, 144, '86 di intestazione e 58 di record (41 + delimitatore + tag)');
});

test('sottoscrizione: servizio push noto, https, chiavi della misura giusta', function () {
  const keys = receiver();
  for (const endpoint of [
    'https://fcm.googleapis.com/fcm/send/abc123',
    'https://updates.push.services.mozilla.com/wpush/v2/abc123',
    'https://web.push.apple.com/QIabc123',
    'https://wns2-par02p.notify.windows.com/w/?token=abc'
  ]) {
    const ok = push.normalizeSubscription({ endpoint: endpoint, keys: keys });
    assert.ok(ok.subscription, endpoint + ': ' + (ok.error || ''));
    assert.equal(ok.subscription.p256dh, keys.p256dh);
  }
  assert.match(push.normalizeSubscription({ endpoint: 'http://fcm.googleapis.com/fcm/send/a', keys: keys }).error, /indirizzo/, 'serve https');
  assert.match(push.normalizeSubscription({ endpoint: 'https://evil.example/push', keys: keys }).error, /indirizzo/, 'solo servizi push noti');
  assert.match(push.normalizeSubscription({ endpoint: 'https://fcm.googleapis.com:8443/fcm/send/a', keys: keys }).error, /indirizzo/, 'nessuna porta');
  assert.match(push.normalizeSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: 'AAAA', auth: keys.auth } }).error, /p256dh/);
  assert.match(push.normalizeSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: keys.p256dh, auth: 'AAAA' } }).error, /auth/);
  assert.match(push.normalizeSubscription(null).error, /sottoscrizione/);
  /* Un punto della misura giusta ma fuori dalla curva non si accetta. */
  const fake = Buffer.alloc(65, 7);
  fake[0] = 4;
  const offCurve = push.normalizeSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/a', keys: { p256dh: fake.toString('base64url'), auth: keys.auth } });
  assert.ok(offCurve.error && /p256dh/.test(offCurve.error), 'un punto fuori dalla P-256 si rifiuta');
});

test('invio: la firma VAPID è ES256, l’intestazione punta al servizio della sottoscrizione', async function () {
  const vapid = push.generateVapid();
  const keys = receiver();
  const sub = {
    id: 'pw_1',
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123',
    p256dh: keys.p256dh,
    auth: keys.auth
  };
  const seen = [];
  const now = Date.UTC(2026, 11, 17, 9, 0, 0);
  const result = await push.send(sub, JSON.stringify({ title: 'Fuel Coach', body: 'Ciao' }), {
    vapid: vapid,
    subject: 'https://fuel-coach.test',
    now: now,
    fetcher: async function (url, options) { seen.push({ url: url, options: options }); return new Response('', { status: 201 }); }
  });
  assert.equal(result.ok, true);
  assert.equal(result.status, 201);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, sub.endpoint);
  assert.equal(seen[0].options.method, 'POST');
  assert.equal(seen[0].options.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(seen[0].options.headers['Content-Type'], 'application/octet-stream');
  assert.equal(seen[0].options.headers.TTL, String(push.TTL_SECONDS));
  assert.equal(seen[0].options.headers['Content-Length'], String(seen[0].options.body.length));
  assert.ok(seen[0].options.body.length > 86, 'il corpo porta intestazione e record cifrato');
  const auth = seen[0].options.headers.Authorization;
  assert.match(auth, /^vapid t=[^,]+, k=/);
  const parts = auth.slice('vapid t='.length).split(', k=');
  assert.equal(parts[1], vapid.publicKey, 'k è la chiave pubblica VAPID');
  const jwt = parts[0].split('.');
  assert.equal(jwt.length, 3);
  assert.deepEqual(JSON.parse(Buffer.from(jwt[0], 'base64url').toString('utf8')), { typ: 'JWT', alg: 'ES256' });
  const claims = JSON.parse(Buffer.from(jwt[1], 'base64url').toString('utf8'));
  assert.equal(claims.aud, 'https://fcm.googleapis.com');
  assert.equal(claims.sub, 'https://fuel-coach.test');
  assert.equal(claims.exp, Math.floor(now / 1000) + 12 * 3600);
  const verified = crypto.createVerify('SHA256').update(jwt[0] + '.' + jwt[1])
    .verify({ key: publicKeyOf(vapid), dsaEncoding: 'ieee-p1363' }, Buffer.from(jwt[2], 'base64url'));
  assert.equal(verified, true, 'la firma si verifica con la chiave pubblica VAPID');
});

test('invio: 404 e 410 dicono che la sottoscrizione non vale più; un errore non lancia', async function () {
  const vapid = push.generateVapid();
  const keys = receiver();
  const sub = { id: 'pw_1', endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/abc', p256dh: keys.p256dh, auth: keys.auth };
  const gone = await push.send(sub, 'ciao', { vapid: vapid, fetcher: async function () { return new Response('', { status: 410 }); } });
  assert.equal(gone.ok, false);
  assert.equal(gone.gone, true);
  assert.equal(gone.status, 410);
  const missing = await push.send(sub, 'ciao', { vapid: vapid, fetcher: async function () { return new Response('', { status: 404 }); } });
  assert.equal(missing.gone, true);
  const denied = await push.send(sub, 'ciao', { vapid: vapid, fetcher: async function () { return new Response('', { status: 403 }); } });
  assert.equal(denied.ok, false);
  assert.equal(denied.gone, false, 'un rifiuto di firma non toglie la sottoscrizione');
  const thrown = await push.send(sub, 'ciao', { vapid: vapid, fetcher: async function () { throw new Error('rete giù'); } });
  assert.equal(thrown.ok, false);
  assert.match(thrown.error, /rete giù/);
  const empty = await push.send({ id: 'x', endpoint: 'https://evil.example/push', p256dh: keys.p256dh, auth: keys.auth }, 'ciao', { vapid: vapid, fetcher: async function () { return new Response('', { status: 201 }); } });
  assert.equal(empty.ok, false);
  assert.match(empty.error, /indirizzo/);
});

test('sendAll: conta le riuscite e mette da parte le sottoscrizioni da togliere', async function () {
  const vapid = push.generateVapid();
  const one = receiver();
  const two = receiver();
  const rows = [
    { id: 'pw_a', endpoint: 'https://fcm.googleapis.com/fcm/send/one', p256dh: one.p256dh, auth: one.auth },
    { id: 'pw_b', endpoint: 'https://fcm.googleapis.com/fcm/send/two', p256dh: two.p256dh, auth: two.auth }
  ];
  const outcome = await push.sendAll(rows, 'ciao', {
    vapid: vapid,
    fetcher: async function (url) { return new Response('', { status: url === rows[1].endpoint ? 410 : 201 }); }
  });
  assert.equal(outcome.sent, 1);
  assert.equal(outcome.failed, 0);
  assert.deepEqual(outcome.gone, ['pw_b']);
});


test('consegna: una riga staff disattivata o un atleta eliminato non ricevono più avvisi', function () {
  const state = {
    athletes: [{ id: 'a1', name: 'Giulia' }],
    staff: [
      { id: 's1', user: 'coach', role: 'coach', disabled: false },
      { id: 's2', user: 'nutri', role: 'nutrizionista', disabled: true }
    ],
    coachPass: {}
  };
  assert.equal(push.canDeliver(state, { target: 'a1' }, 'a1'), true);
  assert.equal(push.canDeliver(state, { target: 'a1' }, 'a2'), false, 'la sottoscrizione di un atleta non riceve gli avvisi di un altro');
  assert.equal(push.canDeliver({ athletes: [], staff: state.staff }, { target: 'a1' }, 'a1'), false, 'un atleta eliminato non riceve più avvisi');
  assert.equal(push.canDeliver(state, { target: 's1' }, 's1'), true);
  assert.equal(push.canDeliver(state, { target: 's2' }, 's2'), false, 'una riga staff disattivata non riceve più avvisi, nemmeno diretti');
  assert.equal(push.canDeliver(state, { target: 's2' }, 'coach'), false, 'una riga staff disattivata non riceve le notifiche del coach');
  assert.equal(push.canDeliver(state, { target: 's1' }, 'coach'), true, 'chi fa il coach con una riga attiva riceve le notifiche del coach');
  const disabled = { athletes: state.athletes, staff: [{ id: 's1', user: 'coach', role: 'coach', disabled: true }] };
  assert.equal(push.canDeliver(disabled, { target: 's1' }, 's1'), false);
  assert.equal(push.canDeliver(disabled, { target: 's1' }, 'coach'), false);
  assert.equal(push.canDeliver({ athletes: [], staff: [] }, { target: 'coach' }, 'coach'), false, 'senza credenziale coach non riceve');
  assert.equal(push.canDeliver({ athletes: [], staff: [], coachPass: { salt: 's', hash: 'h' } }, { target: 'coach' }, 'coach'), true, 'l’accesso storico del coach riceve');
  assert.equal(push.canDeliver(state, { target: 'admin' }, 'admin'), true);
  assert.equal(push.canDeliver(state, null, 'a1'), false);
});

test('permesso push: si chiede dopo un avviso perso, non all’ingresso', function () {
  const openedAt = 1000;
  assert.equal(prompt.hasMissed([{ created: 900, read: false }], { openedAt: openedAt, away: [] }), true,
    'un avviso creato prima dell’apertura è perso');
  assert.equal(prompt.hasMissed([{ created: 900, read: true }], { openedAt: openedAt, away: [] }), false,
    'un avviso già letto non è perso');
  assert.equal(prompt.hasMissed([{ created: 1100, read: false }], { openedAt: openedAt, away: [] }), false,
    'un avviso arrivato con l’app aperta non si chiede');
  assert.equal(prompt.hasMissed([{ created: 1200, read: false }], { openedAt: openedAt, away: [{ from: 1150, to: 1300 }] }), true,
    'un avviso arrivato mentre l’app era in secondo piano è perso');

  const ask = prompt.plan({ missed: true, supported: true, permission: 'default', platform: 'Mozilla/5.0 (X11; Linux x86_64)' });
  assert.equal(ask.show, true);
  assert.equal(ask.action, 'ask');
  assert.match(ask.text, /browser chiederà il permesso/);
  assert.match(ask.text, /iOS 16\.4/, 'il limite di iPhone è detto');
  assert.equal(prompt.plan({ missed: false, supported: true, permission: 'default' }).show, false,
    'senza avviso perso non si mostra niente');
  assert.equal(prompt.plan({ missed: true, supported: true, permission: 'granted', subscribed: true }).show, false,
    'già attivo');
  assert.equal(prompt.plan({ missed: true, supported: true, permission: 'granted' }).show, false,
    'permesso già concesso');
  const denied = prompt.plan({ missed: true, supported: true, permission: 'denied' });
  assert.equal(denied.show, true);
  assert.equal(denied.action, '');
  assert.match(denied.text, /bloccato/);
  const iphone = prompt.plan({ missed: true, supported: false, permission: 'default', platform: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' });
  assert.equal(iphone.show, true);
  assert.equal(iphone.action, 'profile');
  assert.match(iphone.text, /schermata di avvio/);
  assert.match(iphone.text, /iOS 16\.4/);
});

test('interfaccia: l’avviso ad app chiusa si attiva dalle impostazioni, con il limite di iPhone', function () {
  const root = path.join(__dirname, '..');
  const channels = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
  assert.match(channels, /data-act="x-push-toggle"/);
  assert.match(channels, /applicationServerKey: pushKeyBytes/);
  assert.match(channels, /schermata Home \(iOS 16\.4\)/, 'il limite di iPhone è detto dove si attiva');
  assert.match(channels, /Notification\.requestPermission\(\)/, 'il permesso si chiede al clic, non all’avvio');
  assert.match(channels, /\{ local: !!out\[1\] \}/, 'lo stato del pulsante è quello di questo browser');
  assert.match(channels, /if \(\(pushCache \|\| \{\}\)\.local\) disablePush\(\); else enablePush\(\)/, 'il pulsante parla del browser, non dell’account');
  assert.match(channels, /if \(!subscription\) \{/, 'senza sottoscrizione in questo browser non si tocca il server');
  assert.match(channels, /function pushLostCard\(a\)/, 'dopo un avviso perso c’è la riga del permesso');
  assert.match(channels, /hasMissed\(notifications/, 'la riga guarda gli avvisi persi');
  assert.match(channels, /data-act="x-push-lost-enable"/, 'il permesso si chiede al clic della riga');
  assert.match(channels, /else if \(name === 'x-push-lost-enable'\) enablePush\(\)/, 'la riga attiva lo stesso pulsante del browser');
  assert.match(channels, /pushLostCard: pushLostCard/, 'la riga è esposta alla scheda atleta');
  const extras = fs.readFileSync(path.join(root, 'extras.js'), 'utf8');
  assert.match(extras, /pushLostNotice\(a\)/, 'la scheda atleta mostra la riga dopo un avviso perso');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /function applyPushTarget\(\)/);
  assert.match(app, /URLSearchParams\(location\.search\)\.get\('push'\)/);
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /addEventListener\('push'/);
  assert.match(sw, /addEventListener\('notificationclick'/);
  assert.match(sw, /'\/push-prompt\.js'/);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /push-prompt\.js\?v=/);
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /'\/push-prompt\.js':/);
});
