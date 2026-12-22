'use strict';
/* Segna tutte le notifiche come lette: il gesto tocca solo le non lette
   dell'atleta collegato, dice quante ne ha segnate, lascia stare le già lette
   e quelle degli altri, e non cancella nessuna notifica. */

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

const root = path.join(__dirname, '..');

test('HTTP: «Segna tutte come lette» tocca solo le non lette dell’atleta', { timeout: 180000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-notif-all-'));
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
    TELEGRAM_BOT_USERNAME: '',
    TELEGRAM_WEBHOOK_SECRET: '',
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_VERIFY_TOKEN: '',
    WHATSAPP_APP_SECRET: ''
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

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt += 1) {
      try {
        if (await waitReady(base)) return;
      } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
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
    let parsed;
    try { parsed = JSON.parse(text); } catch (_) { parsed = text; }
    return { status: response.status, body: parsed };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  await start();
  const admin = await login('admin', adminPass);
  const coach = await login('coach', coachPass);
  const archive = await request('GET', '/api/state', admin.token);
  assert.equal(archive.status, 200);
  const athleteA = archive.body.athletes[0];
  const athleteB = archive.body.athletes[1];
  const passA = crypto.randomBytes(18).toString('hex');
  const passB = crypto.randomBytes(18).toString('hex');
  for (const [athlete, pass] of [[athleteA, passA], [athleteB, passB]]) {
    const set = await request('POST', '/api/code', admin.token, { id: athlete.id, code: pass });
    assert.equal(set.status, 200, 'password atleta: ' + JSON.stringify(set.body));
  }
  const sessionA = await login(archive.body.auth[athleteA.id].user, passA);
  const sessionB = await login(archive.body.auth[athleteB.id].user, passB);

  async function makeGroup(name, ids) {
    const made = await request('POST', '/api/groups', coach.token, { name, ids });
    assert.equal(made.status, 200, 'crea gruppo: ' + JSON.stringify(made.body));
    return made.body.group.id;
  }
  async function notify(groupId, text) {
    const sent = await request('POST', '/api/notify-group', coach.token, { groupId, text, channels: [] });
    assert.equal(sent.status, 200, 'invia avviso: ' + JSON.stringify(sent.body));
    return sent.body.notifications;
  }

  const bothGroup = await makeGroup('Entrambi', [athleteA.id, athleteB.id]);
  await notify(bothGroup, 'Avviso per tutti e due');
  const onlyBGroup = await makeGroup('Solo B', [athleteB.id]);
  await notify(onlyBGroup, 'Avviso per il secondo atleta');
  const onlyAGroup = await makeGroup('Solo A', [athleteA.id]);
  const already = await notify(onlyAGroup, 'Avviso già letto');

  await t.test('solo l’atleta può segnare le notifiche come lette', async () => {
    assert.equal((await request('POST', '/api/notifications', '', { all: true })).status, 401, 'serve la sessione');
    assert.equal((await request('POST', '/api/notifications', coach.token, { all: true })).status, 403, 'il coach non le segna');
    assert.equal((await request('POST', '/api/notifications', admin.token, { all: true })).status, 403, 'l’amministratore non le segna');
  });

  await t.test('una notifica già letta resta letta e non viene contata', async () => {
    const mine = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    const target = mine.find(n => n.id === already[0].id);
    assert.ok(target, 'la notifica appena inviata arriva all’atleta');
    const single = await request('POST', '/api/notifications', sessionA.token, { id: target.id });
    assert.equal(single.status, 200, 'segna una sola notifica come letta');
    const after = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(after.find(n => n.id === target.id).read, true, 'la singola notifica risulta letta');
  });

  await t.test('l’atleta segna tutte le proprie non lette e il conteggio torna', async () => {
    const before = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(before.length, 2, 'le due notifiche dell’atleta restano');
    const answer = await request('POST', '/api/notifications', sessionA.token, { all: true });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.ok, true);
    assert.equal(answer.body.marked, 1, 'solo la notifica non letta viene toccata');
    const after = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(after.length, 2, 'nessuna notifica viene cancellata');
    assert.equal(after.every(n => n.read === true), true, 'le già lette restano e la nuova è segnata');
    const again = await request('POST', '/api/notifications', sessionA.token, { all: true });
    assert.equal(again.status, 200);
    assert.equal(again.body.marked, 0, 'senza notifiche non lette lo dice con zero');
    const still = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(still.length, 2, 'un secondo tocco non cancella nulla');
    assert.equal(still.every(n => n.read === true), true);
  });

  await t.test('le notifiche dell’altro atleta non vengono toccate', async () => {
    const other = (await request('GET', '/api/notifications', sessionB.token)).body.notifications;
    assert.equal(other.length, 2, 'l’altro atleta ha le sue due notifiche');
    assert.equal(other.every(n => n.read === false), true, 'l’altro atleta le ha ancora da leggere');
    const answer = await request('POST', '/api/notifications', sessionB.token, { all: true });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.marked, 2, 'l’altro atleta segna le proprie due');
    const next = (await request('GET', '/api/notifications', sessionB.token)).body.notifications;
    assert.equal(next.every(n => n.read === true), true);
  });

  await t.test('le notifiche restano tutte nell’archivio del coach', async () => {
    const whole = await request('GET', '/api/state', admin.token);
    assert.equal(whole.status, 200);
    const all = whole.body.notifications || [];
    const athleteNotifs = all.filter(n => n.kind !== 'group-read');
    assert.equal(athleteNotifs.length, 4, 'nessuna notifica è stata cancellata');
    assert.equal(athleteNotifs.every(n => n.read === true), true, 'tutte risultano lette');
    assert.equal(all.filter(n => n.kind === 'group-read' && n.to === 'coach').length, 3,
      'ogni invio letto da tutti ha il suo avviso per il coach');
  });

  await t.test('le schermate hanno il pulsante «Segna tutte come lette»', () => {
    const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const channels = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
    assert.match(app, /data-notif-read-all="1"/, 'pulsante nella scheda delle notifiche dell’atleta');
    assert.match(app, /Segna tutte come lette/, 'etichetta del pulsante');
    assert.match(app, /api\('POST', '\/api\/notifications', \{ all: true \}\)/, 'la pressione manda «all» al server');
    assert.match(app, /Nessuna notifica da segnare come letta/, 'senza non lette lo dice');
    assert.match(channels, /data-notif-read-all="1"/, 'pulsante anche nell’elenco Avvisi');
    assert.match(channels, /Segna tutte come lette/, 'stessa etichetta nell’elenco Avvisi');
  });
});
