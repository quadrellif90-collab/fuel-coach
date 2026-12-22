'use strict';
/* «Elimina lette»: il pulsante toglie le sole notifiche già lette dell'atleta
   e dice quante ne ha tolte; le non lette restano, le notifiche degli altri
   non si toccano, senza lette lo dice e il thread dei messaggi non cambia. */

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

test('HTTP: «Elimina lette» toglie solo le già lette dell’atleta', { timeout: 180000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-notif-remove-'));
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

  const groupA = await makeGroup('Solo A', [athleteA.id]);
  const firstA = await notify(groupA, 'Avviso letto di A');
  await notify(groupA, 'Avviso non letto di A');
  const groupB = await makeGroup('Solo B', [athleteB.id]);
  await notify(groupB, 'Avviso di B');
  const threadSent = await request('POST', '/api/messages', sessionA.token, {
    athleteId: athleteA.id, text: 'Messaggio nel thread di A'
  });
  assert.equal(threadSent.status, 200, 'messaggio nel thread: ' + JSON.stringify(threadSent.body));
  const threadBefore = await request('GET', '/api/messages?athleteId=' + athleteA.id, sessionA.token);
  assert.equal(threadBefore.status, 200);
  const messagesBefore = (threadBefore.body.messages || []).map(row => row.text);

  await t.test('solo l’atleta può eliminare le proprie notifiche lette', async () => {
    assert.equal((await request('POST', '/api/notifications', '', { removeRead: true })).status, 401, 'serve la sessione');
    assert.equal((await request('POST', '/api/notifications', coach.token, { removeRead: true })).status, 403, 'il coach non elimina');
    assert.equal((await request('POST', '/api/notifications', admin.token, { removeRead: true })).status, 403, 'l’amministratore non elimina');
  });

  await t.test('toglie solo le già lette e dice quante ne ha tolte', async () => {
    const single = await request('POST', '/api/notifications', sessionA.token, { id: firstA[0].id });
    assert.equal(single.status, 200, 'segna una notifica come letta');
    const before = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(before.length, 2, 'A ha le sue due notifiche');
    assert.equal(before.filter(n => n.read).length, 1, 'una sola è letta');
    const answer = await request('POST', '/api/notifications', sessionA.token, { removeRead: true });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.ok, true);
    assert.equal(answer.body.removed, 1, 'toglie solo la notifica già letta');
    const after = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(after.length, 1, 'la non letta resta');
    assert.equal(after.every(n => !n.read), true, 'la rimasta è ancora da leggere');
    assert.equal(after.some(n => n.id === firstA[0].id), false, 'la già letta non c’è più');
    const again = await request('POST', '/api/notifications', sessionA.token, { removeRead: true });
    assert.equal(again.status, 200);
    assert.equal(again.body.removed, 0, 'senza lette lo dice con zero');
    const still = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(still.length, 1, 'senza lette la non letta resta');
  });

  await t.test('le notifiche dell’altro atleta non vengono toccate', async () => {
    const other = (await request('GET', '/api/notifications', sessionB.token)).body.notifications;
    assert.equal(other.length, 1, 'B ha la sua notifica');
    assert.equal(other[0].text, 'Avviso di B');
    assert.equal(other[0].read, false, 'quella di B resta da leggere');
  });

  await t.test('il thread dei messaggi non cambia', async () => {
    const threadAfter = await request('GET', '/api/messages?athleteId=' + athleteA.id, sessionA.token);
    assert.equal(threadAfter.status, 200);
    const messagesAfter = (threadAfter.body.messages || []).map(row => row.text);
    assert.deepEqual(messagesAfter, messagesBefore, 'i messaggi del thread restano com’erano');
    assert.equal(messagesAfter.includes('Messaggio nel thread di A'), true);
  });

  await t.test('anche l’ultima già letta si elimina e nell’archivio resta quella di B', async () => {
    await request('POST', '/api/notifications', sessionA.token, { all: true });
    const answer = await request('POST', '/api/notifications', sessionA.token, { removeRead: true });
    assert.equal(answer.status, 200);
    assert.equal(answer.body.removed, 1, 'l’ultima già letta viene tolta');
    const mine = (await request('GET', '/api/notifications', sessionA.token)).body.notifications;
    assert.equal(mine.length, 0, 'ad A non resta nessuna notifica');
    const whole = await request('GET', '/api/state', admin.token);
    const athleteNotifs = (whole.body.notifications || []).filter(n => n.kind !== 'group-read');
    assert.equal(athleteNotifs.length, 1, 'nell’archivio resta solo quella di B');
    assert.equal(athleteNotifs[0].to, athleteB.id);
    assert.equal(athleteNotifs[0].read, false);
    assert.equal((whole.body.notifications || []).filter(n => n.kind === 'group-read').length, 2,
      'i due invii letti da A hanno il loro avviso per il coach');
  });

  await t.test('le schermate hanno il pulsante «Elimina lette»', () => {
    const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
    const channels = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
    const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
    assert.match(app, /data-notif-remove-read="1"/, 'pulsante nella scheda delle notifiche dell’atleta');
    assert.match(app, /Elimina lette/, 'etichetta del pulsante');
    assert.match(app, /api\('POST', '\/api\/notifications', \{ removeRead: true \}\)/, 'la pressione manda «removeRead» al server');
    assert.match(app, /Nessuna notifica letta da eliminare/, 'senza lette lo dice');
    assert.match(app, /S\.notifications = \(S\.notifications \|\| \[\]\)\.filter\(function \(n\) \{/, 'toglie solo in locale le proprie lette');
    assert.match(channels, /data-notif-remove-read="1"/, 'pulsante anche nell’elenco Avvisi');
    assert.match(channels, /Elimina lette/, 'stessa etichetta nell’elenco Avvisi');
    assert.match(server, /if \(rBody && rBody\.removeRead\)/, 'manca la rotta per eliminare le lette');
    assert.match(server, /rKept = rAllNotifs\.filter\(function \(n\) \{ return !\(n\.to === sess\.athleteId && n\.read\); \}\)/, 'la rotta tocca solo le lette dell’atleta');
  });
});
