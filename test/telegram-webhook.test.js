'use strict';
/* Webhook Telegram (NOT-01): un aggiornamento ritentato non entra due volte
   nel thread, il collegamento si fa solo in chat privata (non in un gruppo,
   dove il codice lo vedono tutti i membri), e la conferma arriva solo dopo il
   salvataggio. Nessun bot vero: il segreto del webhook è di prova e il token
   del bot non c'è, quindi nessun invio esce verso Telegram. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const WEBHOOK_SECRET = 'prova-segreto-telegram';

test('HTTP webhook Telegram: dedup, chat privata e conferma dopo il salvataggio', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'telegram-webhook-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', TELEGRAM_WEBHOOK_SECRET: WEBHOOK_SECRET, TELEGRAM_BOT_TOKEN: '', TELEGRAM_BOT_USERNAME: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; } }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token; }
  async function telegram(update, secret) {
    const response = await fetch(base + '/api/channels/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret === undefined ? WEBHOOK_SECRET : secret },
      body: JSON.stringify(update)
    });
    return { status: response.status, body: await response.json() };
  }
  function messageFrom(updateId, chatId, type, text) {
    return {
      update_id: updateId,
      message: { chat: { id: chatId, type: type }, from: { first_name: 'Giulia' }, text: text }
    };
  }

  await start();
  /* Si spegne prima di toccare l'archivio: il lavoro periodico o un timer
     dell'audit del server acceso riscriverebbero lo stato in memoria sopra
     le modifiche, e la prova diventerebbe incerta. */
  await stop();
  const stateFile = path.join(directory, 'state.json');
  const local = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const athlete = local.athletes[0];
  /* Un codice di collegamento che vale ancora, scritto nell'archivio come lo
     scrive la rotta `/api/channels/telegram-link`. */
  local.athletes[0].contact = {
    email: 'atleta.webhook@example.test',
    whatsapp: '',
    telegramChatId: '',
    pref: { email: true, telegram: false, whatsapp: false, app: true },
    linkCode: 'ABCD1234',
    linkCodeExpiresAt: Date.now() + 10 * 60 * 1000
  };
  /* Un altro atleta già collegato alla chat 111 e uno con un codice scaduto:
     servono a provare che un codice sbagliato, scaduto o già usato non tocca
     il collegamento di qualcun altro. */
  local.athletes[1].contact = {
    email: 'altro.webhook@example.test',
    whatsapp: '',
    telegramChatId: '111',
    telegramName: 'Altro atleta',
    pref: { email: false, telegram: true, whatsapp: false, app: true }
  };
  local.athletes[2].contact = {
    email: '',
    whatsapp: '',
    telegramChatId: '',
    pref: { email: false, telegram: false, whatsapp: false, app: true },
    linkCode: 'SCADUTO1',
    linkCodeExpiresAt: Date.now() - 1000
  };
  fs.writeFileSync(stateFile, JSON.stringify(local));
  await start();

  const coach = await login('coach', coachPass);
  const athletePass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(local.auth[athlete.id].user, athletePass);

  /* Senza il segreto giusto il webhook non fa niente. */
  assert.equal((await telegram(messageFrom(3000, 777, 'private', 'Ciao coach'), 'sbagliato')).status, 403);

  /* Un collegamento tentato da un gruppo non collega niente: il codice lo
     vedono tutti i membri, e la chat non è di una sola persona. */
  const group = await telegram(messageFrom(3001, -100555, 'group', '/start ABCD1234'));
  assert.equal(group.status, 200, JSON.stringify(group.body));
  const afterGroup = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(afterGroup.athletes[0].contact.telegramChatId, '', 'il gruppo non collega l’atleta');
  assert.equal(afterGroup.athletes[0].contact.linkCode, 'ABCD1234', 'il codice non si consuma da un gruppo');

  /* Un codice scaduto e uno sbagliato non collegano niente e non toccano il
     collegamento di un altro atleta: la chat 111 resta dell’atleta 1. */
  assert.equal((await telegram(messageFrom(3005, 111, 'private', '/start SCADUTO1'))).status, 200);
  assert.equal((await telegram(messageFrom(3006, 111, 'private', '/start ZZZZ9999'))).status, 200);
  const afterBad = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(afterBad.athletes[0].contact.telegramChatId, '', 'codice scaduto o sbagliato non collega');
  assert.equal(afterBad.athletes[2].contact.telegramChatId, '', 'il codice scaduto non collega il suo atleta');
  assert.equal(afterBad.athletes[1].contact.telegramChatId, '111', 'il collegamento di un altro atleta resta');
  assert.equal(afterBad.athletes[1].contact.pref.telegram, true, 'la preferenza dell’altro atleta resta');

  /* In chat privata il collegamento si fa, e il codice si consuma una volta. */
  const linked = await telegram(messageFrom(3002, 777, 'private', '/start ABCD1234'));
  assert.equal(linked.status, 200, JSON.stringify(linked.body));
  const contact = (await request('GET', '/api/channels', athleteToken)).body.contact;
  assert.equal(contact.telegramChatId, '777');
  assert.equal(contact.telegramName, 'Giulia', 'il nome della chat collegata si conserva');
  assert.equal(contact.pref.telegram, true);
  assert.equal(contact.linkCode, undefined, 'il codice monouso non si rilegge');

  /* Un messaggio dell'atleta entra nel thread una volta sola: il servizio
     ritenta lo stesso `update_id` e la ripetizione si scarta. */
  assert.equal((await telegram(messageFrom(3003, 777, 'private', 'Ciao coach'))).status, 200);
  const onceThread = (await request('GET', '/api/messages', athleteToken)).body.messages;
  assert.equal(onceThread.filter(m => m.text === 'Ciao coach').length, 1);
  assert.equal(onceThread.filter(m => m.text === 'Ciao coach')[0].via, 'telegram');
  const replay = await telegram(messageFrom(3003, 777, 'private', 'Ciao coach'));
  assert.equal(replay.status, 200);
  assert.equal(replay.body.duplicate, true, 'lo stesso aggiornamento si riconosce e non si ripete');
  const afterReplay = (await request('GET', '/api/messages', athleteToken)).body.messages;
  assert.equal(afterReplay.filter(m => m.text === 'Ciao coach').length, 1, 'ritentato: non entra due volte');
  /* Anche il collegamento ritentato non si rifà. */
  assert.equal((await telegram(messageFrom(3002, 777, 'private', '/start ABCD1234'))).status, 200);

  /* Un codice già usato non collega un’altra chat e non tocca il
     collegamento di un altro atleta. */
  assert.equal((await telegram(messageFrom(3007, 111, 'private', '/start ABCD1234'))).status, 200);
  const afterUsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  assert.equal(afterUsed.athletes[0].contact.telegramChatId, '777', 'il token usato non sposta la chat');
  assert.equal(afterUsed.athletes[1].contact.telegramChatId, '111', 'il collegamento dell’altro atleta resta');

  /* Un messaggio da un gruppo non entra nel thread di nessuno. */
  assert.equal((await telegram(messageFrom(3004, -100555, 'group', 'Ciao a tutti'))).status, 200);
  const afterGroupMessage = (await request('GET', '/api/messages', athleteToken)).body.messages;
  assert.equal(afterGroupMessage.length, afterReplay.length, 'il gruppo non scrive nel thread');
});
