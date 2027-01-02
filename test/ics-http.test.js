'use strict';
/* La rotta del feed è pubblica per necessità (i calendari dei telefoni non fanno
   login), quindi la prova che conta è che risponda solo al token giusto, che
   porti gli impegni e nessun dato di salute, e che la revoca lo spenga. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

async function freePort() {
  const port = portPick();
  return port;
}

test('HTTP: feed iCalendar dell’atleta, con token revocabile e senza dati clinici', { timeout: 60000 }, async (t) => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-ics-'));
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
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(up, 'il server non è partito');

  const post = (url, body, token) => fetch(base + url, {
    method: 'POST',
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: JSON.stringify(body || {})
  });
  const get = (url, token) => fetch(base + url, { headers: token ? { Authorization: 'Bearer ' + token } : {} });

  const coachLogin = await post('/api/login', { user: 'coach', pass: coachPass });
  const coach = (await coachLogin.json()).token;
  assert.ok(coach, 'login coach non riuscito');

  const stateBody = await (await get('/api/state', coach)).json();
  const athlete = stateBody.athletes[0];
  assert.ok(athlete && athlete.id, 'nessun atleta di esempio');
  const athleteUser = stateBody.auth && stateBody.auth[athlete.id] && stateBody.auth[athlete.id].user;
  assert.ok(athleteUser, 'l’atleta di esempio non ha un accesso');

  /* L'atleta entra con un invito: è il percorso vero, senza conoscere password. */
  const inviteResponse = await post('/api/invites', { athleteId: athlete.id }, coach);
  assert.equal(inviteResponse.status, 200, 'invito non creato');
  const inviteBody = await inviteResponse.json();
  const inviteToken = /invito=([A-Za-z0-9_-]+)/.exec(inviteBody.url || '');
  assert.ok(inviteToken, 'l’invito non porta il token: ' + (inviteBody.url || ''));
  const athletePass = 'prova-' + crypto.randomBytes(9).toString('hex');
  const accept = await post('/api/invite/' + encodeURIComponent(inviteToken[1]), { password: athletePass });
  assert.equal(accept.status, 200, 'l’atleta non ha impostato la password');

  /* Il feed è dell'atleta: il coach non lo genera. */
  const asCoach = await post('/api/ics-token', { action: 'generate' }, coach);
  assert.equal(asCoach.status, 403, 'il feed è personale dell’atleta');

  const athleteLogin = await post('/api/login', { user: athleteUser, pass: athletePass });
  assert.equal(athleteLogin.status, 200, 'login atleta non riuscito');
  const athleteSession = (await athleteLogin.json()).token;
  assert.ok(athleteSession);

  /* Un indirizzo inventato e uno malformato non rivelano nulla. */
  assert.equal((await get('/api/calendar/ics_' + 'a'.repeat(36) + '.ics')).status, 404);
  assert.equal((await get('/api/calendar/non-un-token.ics')).status, 404);

  /* L'evento lo crea il coach, come nella realtà. Data futura dinamica
     (oggi Europe/Rome + 7 giorni): il feed esclude gli eventi passati, quindi
     una data fissa prima o poi esce dal feed e la prova cade a calendario. */
  const romeToday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  const eventDate = new Date(romeToday + 'T12:00:00Z');
  eventDate.setUTCDate(eventDate.getUTCDate() + 7);
  const eventDateStr = eventDate.toISOString().slice(0, 10);
  const eventBasic = eventDateStr.replace(/-/g, '');
  const created = await post('/api/calendar/events', {
    title: 'Ripetute in salita',
    type: 'allenamento',
    date: eventDateStr,
    time: '18:00',
    endTime: '19:30',
    place: 'Colle',
    notes: 'Riscaldamento 20 min',
    athleteIds: [athlete.id]
  }, coach);
  assert.equal(created.status, 200, 'evento non creato');

  const beforeToken = await (await get('/api/ics-token', athleteSession)).json();
  assert.equal(beforeToken.enabled, false, 'nessun feed prima di generarlo');

  const generated = await post('/api/ics-token', { action: 'generate' }, athleteSession);
  assert.equal(generated.status, 200, 'token non generato');
  const tokenBody = await generated.json();
  assert.match(tokenBody.token, /^ics_[a-f0-9]{36}$/);
  assert.match(tokenBody.url, /\/api\/calendar\/ics_[a-f0-9]{36}\.ics$/);
  /* Su un servizio in http il «webcal» non si restituisce: sarebbe un indirizzo
     che non funziona. Con https è la forma che apre il calendario di iPhone. */
  assert.equal(tokenBody.webcal, '', 'in http non deve esserci un indirizzo webcal');

  const feed = await fetch(tokenBody.url);
  assert.equal(feed.status, 200);
  assert.match(feed.headers.get('content-type'), /text\/calendar/);
  const text = await feed.text();
  assert.match(text, /^BEGIN:VCALENDAR/);
  assert.match(text, /SUMMARY:Ripetute in salita/);
  assert.match(text, new RegExp('DTSTART:' + eventBasic + 'T180000'));
  assert.match(text, new RegExp('DTEND:' + eventBasic + 'T193000'));
  /* Nessun dato di salute, di peso o del diario nel feed. */
  assert.doesNotMatch(text, /peso|weight|kcal|check-?in|massa grassa|hrv|bmi/i,
    'il feed non deve contenere dati clinici o del diario');

  /* Il token usato si vede nel pannello. */
  const afterToken = await (await get('/api/ics-token', athleteSession)).json();
  assert.equal(afterToken.enabled, true);
  assert.ok(afterToken.lastUsedAt > 0, 'la data d’uso deve risultare nel pannello');

  /* Revoca: lo stesso indirizzo smette di funzionare. */
  const revoked = await post('/api/ics-token', { action: 'revoke' }, athleteSession);
  assert.equal(revoked.status, 200);
  assert.equal((await fetch(tokenBody.url)).status, 404, 'dopo la revoca il feed deve sparire');
  const finalToken = await (await get('/api/ics-token', athleteSession)).json();
  assert.equal(finalToken.enabled, false);
});
