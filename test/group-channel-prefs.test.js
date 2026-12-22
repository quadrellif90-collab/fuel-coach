'use strict';

/* F-069: il canale spento dall'atleta non riceve la copia di un messaggio di
   gruppo. La richiesta del coach vale solo dove la persona non ha spento quel
   canale in «Canali e notifiche» (`contact.pref`), come per le comunicazioni
   programmate; la notifica nell'app c'è sempre.

   La regola è pura in `comms.js` (`groupChannels`), il server la usa per ogni
   destinatario (`channelsFor`) e qui si prova: la scelta della persona conta,
   l'app resta sempre, e il server non manda a chi ha spento. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const comms = require('../comms.js');

const root = path.join(__dirname, '..');
const ALL = { app: true, email: true, telegram: true, whatsapp: true };

test('groupChannels: chi ha spento il canale non riceve la copia; l’app resta sempre', function () {
  const off = { pref: { email: false, telegram: true, whatsapp: false, app: true } };
  const chosen = comms.groupChannels(off, ['email', 'telegram', 'whatsapp'], ALL);
  assert.deepEqual(chosen, ['telegram'], 'solo il canale acceso dalla persona');

  const nothing = comms.groupChannels(
    { pref: { email: false, telegram: false, whatsapp: false, app: true } },
    ['email', 'telegram'], ALL);
  assert.deepEqual(nothing, [], 'con tutto spento nessuna copia esterna');
  assert.ok(comms.resolveChannels({ email: false, telegram: false, whatsapp: false }, ['email'], ALL).indexOf('app') >= 0,
    'l’app c’è sempre');

  const fresh = comms.groupChannels({}, ['email'], ALL);
  assert.deepEqual(fresh, ['email'], 'chi non ha mai spento niente accetta il canale scelto dal coach');
  assert.deepEqual(comms.groupChannels(null, ['email'], ALL), ['email']);
});

test('groupChannels: un canale non pronto non riceve la copia, e non se ne aggiungono altri', function () {
  assert.deepEqual(
    comms.groupChannels({ pref: { email: true } }, ['email'], { app: true, email: false, telegram: true }),
    [], 'email richiesta ma non pronta: nessuna copia');
  assert.deepEqual(
    comms.groupChannels({ pref: {} }, ['telegram'], { app: true, email: false, telegram: true }),
    ['telegram'], 'richiesto e pronto: parte');
  assert.deepEqual(
    comms.groupChannels({ pref: { email: true } }, ['email', 'telegram'], { app: true, email: false, telegram: true }),
    ['telegram'], 'il canale non pronto si salta, l’altro resta');
});

test('HTTP: il messaggio al gruppo arriva nell’app a chi ha spento i canali e nessuna copia parte', { timeout: 180000 }, async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-group-prefs-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    NODE_ENV: 'test',
    FC_DISABLE_JOBS: '1',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: '',
    RESEND_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: '',
    WHATSAPP_TOKEN: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 900; attempt += 1) {
    try { if (await waitReady(base)) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (_) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body.token;
  }

  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  assert.ok(athleteA && athleteB, 'servono due atleti di esempio');

  async function athleteSession(athlete) {
    const pass = crypto.randomBytes(18).toString('hex');
    const set = await request('POST', '/api/code', admin, { id: athlete.id, code: pass });
    assert.equal(set.status, 200, 'password atleta: ' + JSON.stringify(set.body).slice(0, 200));
    return login(state.auth[athlete.id].user, pass);
  }
  const tokenA = await athleteSession(athleteA);
  const tokenB = await athleteSession(athleteB);

  /* Entrambi spengono i canali esterni; il coach manda lo stesso l'email. */
  for (const [athlete, token] of [[athleteA, tokenA], [athleteB, tokenB]]) {
    const saved = await request('POST', '/api/channels/contact', token, {
      email: athlete.id + '@esempio.test',
      pref: { email: false, telegram: false, whatsapp: false, app: true }
    });
    assert.equal(saved.status, 200, 'preferenze: ' + JSON.stringify(saved.body).slice(0, 200));
  }

  const made = await request('POST', '/api/groups', coach, { name: 'Coppia prefs QA', ids: [athleteA.id, athleteB.id] });
  assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body).slice(0, 200));
  const groupId = made.body.group.id;

  const sent = await request('POST', '/api/notify-group', coach, {
    groupId: groupId, text: 'Avviso con email QA', kind: 'email', channels: ['email']
  });
  assert.equal(sent.status, 200, 'invio: ' + JSON.stringify(sent.body).slice(0, 300));
  assert.equal(sent.body.sent, 2, 'la notifica in app arriva a entrambi');
  assert.deepEqual(sent.body.delivered, {}, 'tutti hanno spento l’email: nessun tentativo');

  const notifsA = (await request('GET', '/api/notifications', tokenA)).body.notifications || [];
  const notifsB = (await request('GET', '/api/notifications', tokenB)).body.notifications || [];
  assert.equal(notifsA.filter(function (n) { return n.text === 'Avviso con email QA'; }).length, 1, 'A vede l’avviso nell’app');
  assert.equal(notifsB.filter(function (n) { return n.text === 'Avviso con email QA'; }).length, 1, 'B vede l’avviso nell’app');

  /* Statico: il server decide i canali destinatario per destinatario con la
     regola pura, non con la sola lista del coach. */
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /return commsBook\.groupChannels\(contactOfAthlete\(athlete\), requested, channelsAvailable\(\)\);/,
    'il server usa la regola che legge le preferenze della persona');
  assert.match(server, /channelsFor: function \(target\) \{ return groupExternalChannels\(target\.athlete, channelsWanted\); \}/,
    'ogni destinatario ha i suoi canali, non quelli del coach per tutti');
});
