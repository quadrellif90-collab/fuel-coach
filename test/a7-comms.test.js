'use strict';
/* Prove A7 with generated accounts, a temporary file archive and a local server.
   Outbound channels remain unconfigured; no real messages or credentials are used. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

test('HTTP A7: matrice, preferenze, firme webhook e retry dopo riavvio', { timeout: 180000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-a7-comms-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const whatsappVerify = crypto.randomBytes(24).toString('hex');
  const whatsappSecret = crypto.randomBytes(32).toString('hex');
  const telegramSecret = crypto.randomBytes(24).toString('hex');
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
    TELEGRAM_WEBHOOK_SECRET: telegramSecret,
    WHATSAPP_TOKEN: '',
    WHATSAPP_PHONE_NUMBER_ID: '',
    WHATSAPP_VERIFY_TOKEN: whatsappVerify,
    WHATSAPP_APP_SECRET: whatsappSecret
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
        if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return;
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

  async function requestBeforeBodyEnds(url, token) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: url,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Transfer-Encoding': 'chunked',
          'X-Requested-With': 'fuel-coach',
          Authorization: 'Bearer ' + token
        }
      }, response => {
        const chunks = [];
        response.on('data', chunk => chunks.push(chunk));
        response.on('end', () => {
          settled = true;
          clearTimeout(timer);
          const text = Buffer.concat(chunks).toString('utf8');
          let body;
          try { body = JSON.parse(text); } catch (_) { body = text; }
          req.destroy();
          resolve({ status: response.statusCode, body });
        });
      });
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        req.destroy();
        reject(new Error('il server ha atteso il corpo prima di rifiutare il ruolo'));
      }, 750);
      req.on('error', error => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(error);
        }
      });
      req.flushHeaders();
    });
  }

  async function rawRequest(url, raw, signature, telegramToken) {
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' };
    if (signature !== undefined) headers['X-Hub-Signature-256'] = signature;
    if (telegramToken !== undefined) headers['X-Telegram-Bot-Api-Secret-Token'] = telegramToken;
    const response = await fetch(base + url, { method: 'POST', headers, body: raw });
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
  const adminToken = admin.token;
  const coachToken = coach.token;
  const created = {};
  for (const role of ['nutrizionista', 'nutricoach']) {
    const made = await request('POST', '/api/admin/staff', adminToken, {
      name: 'A7 ' + role, user: 'a7.' + role, role
    });
    assert.equal(made.status, 200, 'creazione account ' + role + ': ' + JSON.stringify(made.body));
    created[role] = await login('a7.' + role, made.body.password);
  }
  const adminState = await request('GET', '/api/state', adminToken);
  assert.equal(adminState.status, 200);
  const athlete = adminState.body.athletes[0];
  const athletePass = crypto.randomBytes(18).toString('hex');
  const code = await request('POST', '/api/code', coachToken, { id: athlete.id, code: athletePass });
  assert.equal(code.status, 200);
  const athleteSession = await login(adminState.body.auth[athlete.id].user, athletePass);
  const roles = [
    { role: 'admin', token: adminToken },
    { role: 'coach', token: coachToken },
    { role: 'nutrizionista', token: created.nutrizionista.token },
    { role: 'nutricoach', token: created.nutricoach.token },
    { role: 'atleta', token: athleteSession.token }
  ];
  const staff = roles.filter(row => row.role !== 'atleta');

  const contactSaved = await request('POST', '/api/channels/contact', athleteSession.token, {
    whatsapp: '393331234567'
  });
  assert.equal(contactSaved.status, 200, 'prepara il numero fittizio dal profilo atleta temporaneo');
  assert.equal(contactSaved.body.contact.whatsapp, '393331234567', 'il contatto di prova viene normalizzato e salvato');

  await t.test('A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali', async () => {
    assert.equal((await request('GET', '/api/channels')).status, 401, 'i canali richiedono sessione');
    assert.equal((await request('GET', '/api/comms')).status, 401, 'le comunicazioni richiedono sessione');
    assert.equal((await request('GET', '/api/notify-prefs')).status, 401, 'le preferenze richiedono sessione');

    const channelStatus = { admin: 200, coach: 200, nutrizionista: 403, nutricoach: 403, atleta: 200 };
    const commsStatus = { admin: 200, coach: 200, nutrizionista: 200, nutricoach: 200, atleta: 403 };
    const notificationStatus = { admin: 403, coach: 403, nutrizionista: 403, nutricoach: 403, atleta: 200 };
    const prefsStatus = { admin: 200, coach: 200, nutrizionista: 403, nutricoach: 403, atleta: 200 };
    for (const person of roles) {
      assert.equal((await request('GET', '/api/channels', person.token)).status, channelStatus[person.role], person.role + ': /api/channels');
      assert.equal((await request('GET', '/api/comms', person.token)).status, commsStatus[person.role], person.role + ': /api/comms');
      assert.equal((await request('GET', '/api/coach/news', person.token)).status, person.role === 'atleta' ? 403 : 200, person.role + ': novità coach');
      assert.equal((await request('GET', '/api/groups', person.token)).status, person.role === 'atleta' ? 403 : 200, person.role + ': gruppi');
      assert.equal((await request('GET', '/api/notifications', person.token)).status, notificationStatus[person.role], person.role + ': avvisi personali');
      assert.equal((await request('GET', '/api/notify-prefs', person.token)).status, prefsStatus[person.role], person.role + ': preferenze notifiche');
      assert.equal((await request('GET', '/api/email-config', person.token)).status, person.role === 'atleta' ? 403 : 200, person.role + ': configurazione email');
      assert.equal((await request('GET', '/api/messages?athleteId=' + athlete.id, person.token)).status, 200, person.role + ': thread');
      if (person.role === 'nutrizionista' || person.role === 'nutricoach') {
        const denied = await requestBeforeBodyEnds('/api/notify-prefs', person.token);
        assert.equal(denied.status, 403, person.role + ': blocca le preferenze prima che il corpo sia completo');
        assert.equal(denied.body.code, 'notify-prefs-role-required', person.role + ': codice del divieto');
      } else {
        const saved = await request('POST', '/api/notify-prefs', person.token, {
          notify: { channels: ['app'], events: {}, quiet: { from: '', to: '' } }
        });
        assert.equal(saved.status, 200, person.role + ': salva le proprie preferenze');
      }
    }

    const groups = {};
    for (const person of staff) {
      const made = await request('POST', '/api/groups', person.token, { name: 'A7 ' + person.role, ids: [athlete.id] });
      assert.equal(made.status, 200, person.role + ': crea gruppo');
      groups[person.role] = made.body.group.id;
      const sent = await request('POST', '/api/notify-group', person.token, {
        groupId: groups[person.role], text: 'Avviso A7 ' + person.role, channels: []
      });
      assert.equal(sent.status, 200, person.role + ': invia avviso in-app al gruppo');
      assert.equal((await request('POST', '/api/coach/news', person.token, { ids: [] })).status, 200, person.role + ': segna novità');
      assert.equal((await request('POST', '/api/comms/templates', person.token, {
        name: 'A7 ' + person.role, text: 'Messaggio di prova', kind: 'promemoria'
      })).status, 200, person.role + ': crea modello');
      assert.equal((await request('POST', '/api/send-email', person.token, {})).status, 400, person.role + ': supera la guardia, ma senza destinatario non invia');
      assert.equal((await request('POST', '/api/messages/read', person.token, { athleteId: athlete.id })).status, 200, person.role + ': segna il thread come letto');
    }
    const adminWrite = await request('POST', '/api/messages', adminToken, { athleteId: athlete.id, text: 'non autorizzato' });
    assert.equal(adminWrite.status, 403, 'l’amministratore legge, non scrive nel thread');
    for (const person of roles.filter(row => row.role !== 'admin')) {
      assert.equal((await request('POST', '/api/messages', person.token, { athleteId: athlete.id, text: 'Messaggio A7 ' + person.role })).status, 200, person.role + ': scrive nel thread');
    }

    const forAdmin = await request('POST', '/api/email-config', adminToken, {});
    assert.equal(forAdmin.status, 200, 'solo il salvataggio di configurazione email è amministrativo');
    assert.equal((await request('POST', '/api/email-config', coachToken, {})).status, 403);
    assert.equal((await request('POST', '/api/email-config', created.nutrizionista.token, {})).status, 403);
    assert.equal((await request('POST', '/api/email-config', created.nutricoach.token, {})).status, 403);
    assert.equal((await request('POST', '/api/email-config', athleteSession.token, {})).status, 403);
    assert.equal((await request('POST', '/api/email-config/test', adminToken, {})).status, 200, 'la prova senza destinatario non invia email');
    for (const person of roles.filter(row => row.role !== 'admin')) {
      assert.equal((await request('POST', '/api/email-config/test', person.token, {})).status, 403, person.role + ': test email');
    }
  });

  await t.test('WhatsApp: rifiuta corpi senza firma o con HMAC errato, accetta quello valido', async t => {
    const payload = text => JSON.stringify({ entry: [{ changes: [{ value: { messages: [
      { from: '393331234567', type: 'text', text: { body: text } }
    ] } }] }] });
    const missingRaw = payload('A7 senza firma');
    const invalidRaw = payload('A7 firma errata');
    const validRaw = payload('A7 firma valida');
    const goodSignature = 'sha256=' + crypto.createHmac('sha256', whatsappSecret).update(validRaw).digest('hex');
    const answers = [
      await rawRequest('/api/channels/whatsapp/webhook', missingRaw),
      await rawRequest('/api/channels/whatsapp/webhook', invalidRaw, 'sha256=' + '0'.repeat(64)),
      await rawRequest('/api/channels/whatsapp/webhook', validRaw, goodSignature)
    ];
    const thread = await request('GET', '/api/messages?athleteId=' + athlete.id, athleteSession.token);
    const texts = thread.body.messages.map(row => row.text);
    await t.test('firma assente: 403 e nessun messaggio non firmato', async () => {
      assert.equal(answers[0].status, 403, 'HTTP ' + answers[0].status);
      assert.equal(texts.includes('A7 senza firma'), false);
    });
    await t.test('HMAC errato: 403 e nessun messaggio contraffatto', async () => {
      assert.equal(answers[1].status, 403, 'HTTP ' + answers[1].status);
      assert.equal(texts.includes('A7 firma errata'), false);
    });
    await t.test('firma HMAC valida: HTTP ' + answers[2].status, async () => {
      assert.equal(answers[2].status, 200, 'una firma valida deve essere accettata');
    });
    await t.test('messaggio firmato presente nel thread: ' + texts.includes('A7 firma valida'), async () => {
      assert.equal(texts.includes('A7 firma valida'), true, 'il webhook firmato deve salvare il messaggio nel thread');
    });
  });

  await t.test('Telegram: il token webhook rifiuta richieste non firmate', async () => {
    const raw = JSON.stringify({ update_id: 1 });
    const invalid = await rawRequest('/api/channels/telegram/webhook', raw, undefined, 'non-il-segreto');
    const valid = await rawRequest('/api/channels/telegram/webhook', raw, undefined, telegramSecret);
    assert.equal(invalid.status, 403);
    assert.equal(valid.status, 200);
  });

  await t.test('WhatsApp: il webhook resta chiuso se manca uno dei segreti', async () => {
    for (const missing of ['app secret', 'verify token']) {
      await stop();
      env.WHATSAPP_APP_SECRET = missing === 'app secret' ? '' : whatsappSecret;
      env.WHATSAPP_VERIFY_TOKEN = missing === 'verify token' ? '' : whatsappVerify;
      await start();
      const text = 'A7 ' + missing + ' mancante';
      const raw = JSON.stringify({ entry: [{ changes: [{ value: { messages: [
        { from: '393331234567', type: 'text', text: { body: text } }
      ] } }] }] });
      const signature = 'sha256=' + crypto.createHmac('sha256', whatsappSecret).update(raw).digest('hex');
      const answer = await rawRequest('/api/channels/whatsapp/webhook', raw, signature);
      const freshAthlete = await login(adminState.body.auth[athlete.id].user, athletePass);
      const thread = await request('GET', '/api/messages?athleteId=' + athlete.id, freshAthlete.token);
      assert.equal(answer.status, 503, missing + ' mancante');
      assert.equal(thread.body.messages.some(row => row.text === text), false, 'nessun messaggio con ' + missing + ' mancante');
    }
    env.WHATSAPP_APP_SECRET = whatsappSecret;
    env.WHATSAPP_VERIFY_TOKEN = whatsappVerify;
  });

  await t.test('retry della coda dopo il riavvio: l’avviso in-app esiste una sola volta', async () => {
    await stop();
    env.WHATSAPP_APP_SECRET = whatsappSecret;
    const archive = path.join(directory, 'state.json');
    const state = JSON.parse(fs.readFileSync(archive, 'utf8'));
    const queueText = 'A7 avviso della coda ritentato';
    state.comms = state.comms && typeof state.comms === 'object' ? state.comms : {};
    state.comms.queue = Array.isArray(state.comms.queue) ? state.comms.queue : [];
    state.comms.queue.push({
      id: 'q_a7_retry', itemId: 'cm_a7_retry', athleteId: athlete.id,
      text: queueText, subject: 'A7', channels: ['email'], status: 'queued',
      attempts: 1, nextAttemptAt: Date.now() - 1000, quiet: null, created: Date.now() - 60000, error: 'email non disponibile'
    });
    state.notifications = Array.isArray(state.notifications) ? state.notifications : [];
    state.notifications.push({
      id: 'n_a7_previous', kind: 'message', to: athlete.id, text: queueText,
      meta: { itemId: 'cm_a7_retry', from: 'coach' }, created: Date.now() - 60000, read: false
    });
    fs.writeFileSync(archive, JSON.stringify(state));
    await start();
    const restartedCoach = await login('coach', coachPass);
    const restartedAthlete = await login(adminState.body.auth[athlete.id].user, athletePass);
    const retry = await request('POST', '/api/comms/run', restartedCoach.token, {});
    assert.equal(retry.status, 200, 'il retry parte dopo il riavvio');
    const after = await request('GET', '/api/notifications', restartedAthlete.token);
    const matching = after.body.notifications.filter(row => row.text === queueText);
    assert.equal(matching.length, 1, 'un retry non duplica l’avviso già registrato');

    await stop();
    const repeatedState = JSON.parse(fs.readFileSync(archive, 'utf8'));
    repeatedState.comms.queue.push({
      id: 'q_a7_recurrence', itemId: 'cm_a7_retry', athleteId: athlete.id,
      text: queueText, subject: 'A7', channels: ['email'], status: 'queued',
      attempts: 0, nextAttemptAt: Date.now() - 1000, quiet: null, created: Date.now(), error: ''
    });
    fs.writeFileSync(archive, JSON.stringify(repeatedState));
    await start();
    const nextCoach = await login('coach', coachPass);
    const nextAthlete = await login(adminState.body.auth[athlete.id].user, athletePass);
    assert.equal((await request('POST', '/api/comms/run', nextCoach.token, {})).status, 200);
    const later = await request('GET', '/api/notifications', nextAthlete.token);
    const laterMatches = later.body.notifications.filter(row => row.text === queueText);
    assert.equal(laterMatches.length, 2,
      'una comunicazione ricorrente successiva non viene soppressa dal ripiego legacy');
    assert.equal(laterMatches.find(row => row.meta.queueId === 'q_a7_recurrence') != null, true,
      'la nuova occorrenza registra il proprio ID di coda');
  });
});
