'use strict';
/* Il consenso ai dati sanitari deve essere una condizione vera, non una
   casella: senza, il server deve rifiutare peso, sonno, BIA ed esami, e deve
   tornare a rifiutarli dopo la revoca. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

async function freePort() {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

test('HTTP: senza consenso ai dati sanitari il server rifiuta, con il consenso accetta, con la revoca richiude', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-health-consent-'));
  const port = await freePort();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: String(port), DATA_DIR: dir, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  /* Trenta secondi, come le altre prove HTTP: la build di Render ha meno CPU
     della macchina di sviluppo, e con dieci secondi questo file cadeva a caso
     (F-014). Un processo morto si vede subito, perché il ciclo esce. */
  for (let i = 0; i < 300; i += 1) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(400) })).ok) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(up, 'il server non è partito');

  const call = (method, url, body, token) => fetch(base + url, {
    method,
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const post = (url, body, token) => call('POST', url, body, token);
  const get = (url, token) => call('GET', url, undefined, token);

  const coach = (await (await post('/api/login', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const athlete = stateBody.athletes[0];
  const athleteUser = stateBody.auth[athlete.id].user;

  /* L'atleta entra con un invito: percorso vero, senza conoscere password. */
  const invite = await (await post('/api/invites', { athleteId: athlete.id }, coach)).json();
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
  assert.ok(inviteToken, 'invito senza token');
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  assert.equal((await post('/api/invite/' + encodeURIComponent(inviteToken[1]), { password: athletePass })).status, 200);
  const athleteSession = (await (await post('/api/login', { user: athleteUser, pass: athletePass })).json()).token;
  assert.ok(athleteSession, 'login atleta non riuscito');

  /* 1. Senza consenso: il check-in è rifiutato, con un codice che il client
        può riconoscere per mostrare il riquadro del consenso. */
  const blocked = await post('/api/checkin', { weight: 70, energy: 3 }, athleteSession);
  assert.equal(blocked.status, 409, 'senza consenso il check-in non deve passare');
  assert.equal((await blocked.json()).code, 'health-consent');

  /* 2. Lo stato del consenso è leggibile e dice "non concesso". */
  const before = await (await get('/api/me/health-consent', athleteSession)).json();
  assert.equal(before.consent.granted, false);
  assert.ok(before.version, 'la versione del consenso deve essere dichiarata');

  /* 3. Il coach non accetta al posto dell'atleta: il consenso è personale. */
  assert.equal((await post('/api/me/health-consent', { accept: true }, coach)).status, 403);

  /* 4. Un valore non booleano è rifiutato: niente consensi impliciti. */
  assert.equal((await post('/api/me/health-consent', { accept: 'sì' }, athleteSession)).status, 400);

  /* 5. Consenso concesso: ora il check-in passa e il consenso porta data. */
  const granted = await post('/api/me/health-consent', { accept: true }, athleteSession);
  assert.equal(granted.status, 200);
  const grantedBody = await granted.json();
  assert.equal(grantedBody.consent.granted, true);
  assert.ok(grantedBody.consent.at > 0, 'la data del consenso deve essere registrata');
  const accepted = await post('/api/checkin', { weight: 70, energy: 3 }, athleteSession);
  assert.equal(accepted.status, 200, 'con il consenso il check-in deve passare');

  /* 6. Revoca: il consenso si chiude e il check-in torna rifiutato. */
  const revoked = await post('/api/me/health-consent', { accept: false }, athleteSession);
  assert.equal(revoked.status, 200);
  const revokedBody = await revoked.json();
  assert.equal(revokedBody.consent.granted, false);
  assert.ok(revokedBody.consent.revokedAt > 0, 'la revoca deve restare scritta');
  const blockedAgain = await post('/api/checkin', { weight: 71, energy: 4 }, athleteSession);
  assert.equal(blockedAgain.status, 409, 'dopo la revoca il check-in torna rifiutato');

  /* 7. La sessione dell'atleta riporta lo stato: il client non deve indovinare. */
  const session = await (await get('/api/session', athleteSession)).json();
  assert.equal(session.healthConsent, false, 'la sessione deve dire se il consenso c’è');
});
