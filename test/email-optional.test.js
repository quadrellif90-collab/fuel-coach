'use strict';
/* L'email è facoltativa: si spegne per atleta e per staff senza spegnere App e
   Telegram; un'email non verificata non è un canale pronto, non tenta l'invio e
   non promette consegna. Il prodotto funziona senza un solo messaggio email. */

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

test('HTTP: l’email è facoltativa per atleta e staff, e non verificata non promette consegna', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-email-optional-'));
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
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: '',
    SENDGRID_API_KEY: '',
    MAILGUN_API_KEY: '',
    BREVO_API_KEY: '',
    EMAIL_FROM: '',
    TELEGRAM_BOT_TOKEN: 'bot-prova',
    TELEGRAM_BOT_USERNAME: 'fuel_coach_qa_bot',
    PUBLIC_BASE_URL: '',
    RENDER_EXTERNAL_URL: ''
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
  let up = false;
  for (let attempt = 0; attempt < 300 && !up; attempt += 1) {
    try { if (await waitReady(base)) up = true; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    if (!up) await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!up) throw new Error('server non pronto');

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

  const coach = (await login('coach', coachPass)).token;
  const admin = (await login('admin', adminPass)).token;
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];
  const athleteUser = state.auth[athlete.id].user;
  const athletePass = 'atleta-' + crypto.randomBytes(8).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = (await login(athleteUser, athletePass)).token;

  /* Per il telefono basta la chat di Telegram: l'email si spegne e Telegram
     resta acceso. */
  const savedAthlete = await request('POST', '/api/channels/contact', athleteToken, {
    email: 'atleta@esempio.test', telegramChatId: '424242',
    pref: { email: false, telegram: true, whatsapp: false, app: true }
  });
  assert.equal(savedAthlete.status, 200, 'l’atleta spegne l’email e tiene Telegram: ' + JSON.stringify(savedAthlete.body));
  let mine = (await request('GET', '/api/channels', athleteToken)).body;
  assert.equal(mine.contact.pref.email, false);
  assert.equal(mine.contact.pref.telegram, true, 'Telegram resta acceso');
  assert.equal(mine.contact.pref.app, true, 'l’app resta sempre');
  assert.equal(mine.status.telegram.configured, true);
  assert.equal(mine.status.email.configured, false, 'senza chiavi l’email non è configurata');
  assert.equal(mine.status.email.verified, false);
  assert.equal(mine.status.email.ready, false);

  /* Anche lo staff spegne l'email dal proprio contatto, senza rompere niente. */
  for (const [who, token] of [['coach', coach], ['admin', admin]]) {
    const saved = await request('POST', '/api/channels/contact', token, {
      email: who + '@esempio.test',
      pref: { email: false, telegram: false, whatsapp: false, app: true }
    });
    assert.equal(saved.status, 200, who + ': spegne l’email');
    assert.equal(saved.body.contact.pref.email, false);
    assert.equal(saved.body.contact.pref.app, true, who + ': l’app resta accesa');
  }

  /* La chiave c'è ma il dominio non è verificato: l'email si configura, non
     compare come canale pronto, non tenta l'invio e non promette consegna. */
  const configured = await request('POST', '/api/email-config', admin, {
    provider: 'resend', from: 'Fuel Coach <posta@dominio.test>', key: 're_prova'
  });
  assert.equal(configured.status, 200, JSON.stringify(configured.body));
  assert.equal(configured.body.configured, true);
  assert.equal(configured.body.verified, false, 'senza verifica del dominio non è pronta');
  mine = (await request('GET', '/api/channels', athleteToken)).body;
  assert.equal(mine.status.email.configured, true);
  assert.equal(mine.status.email.verified, false);
  assert.equal(mine.status.email.ready, false, 'un’email non verificata non è un canale pronto');

  const tested = await request('POST', '/api/channels/test', coach, { channels: ['email'] });
  assert.equal(tested.status, 200);
  assert.equal(tested.body.results.email.ok, false, 'non tenta l’invio');
  assert.match(tested.body.results.email.error, /non verificata/);

  const sent = await request('POST', '/api/send-email', admin, {
    to: 'atleta@esempio.test', subject: 'Prova', text: 'Ciao'
  });
  assert.equal(sent.status, 502);
  assert.match(sent.body.error, /non verificata/);

  const system = await request('GET', '/api/admin/system', admin);
  assert.equal(system.status, 200);
  const emailRow = system.body.rows.filter(function (row) { return row.key === 'email'; })[0];
  assert.equal(emailRow.state, 'spento', 'l’email facoltativa non colora di rosso');
  assert.equal(emailRow.value, 'da verificare');
  assert.match(emailRow.hint, /dominio non è verificato/);
  assert.match(emailRow.hint, /app/, 'gli avvisi restano nell’app');

  /* Cambiando il mittente la verifica di prima non vale più. */
  const changed = await request('POST', '/api/email-config', admin, {
    provider: 'resend', from: 'Fuel Coach <altra@dominio.test>', key: 're_prova'
  });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.verified, false);
});
