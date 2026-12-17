'use strict';
/* Webhook Strava (INT-02): l'attività cancellata su Strava si toglie dal
   diario locale, l'accesso tolto dall'atleta chiude l'integrazione e butta i
   token, e lo stesso evento ripetuto non cambia niente. Nessuna rete: i token
   sono di prova, sigillati con la chiave di prova. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const secrets = require('../secrets.js');

test('HTTP webhook Strava: attività cancellata tolta, accesso tolto chiude, evento ripetuto ignorato', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'strava-events-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const secretKey = crypto.randomBytes(32).toString('hex');
  /* Il lavoro periodico spento: al riavvio l'integrazione Strava di prova è
     collegata, e `runScheduledWork({ withSync: true })` all'avvio manderebbe
     il token finto a Strava e potrebbe salvare risultati di sync mentre
     girano le prove. Niente rete, niente archivio che dipende da fuori. */
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, NODE_ENV: 'test', FC_DISABLE_JOBS: '1', COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '', FC_SECRET_KEY: secretKey };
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
  async function webhook(body) { return request('POST', '/api/strava/webhook', '', body); }
  async function until(check, label) {
    for (let i = 0; i < 80; i += 1) {
      if (await check()) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('non è arrivato: ' + label);
  }

  await start();
  /* Si spegne prima di toccare l'archivio: il lavoro periodico o un timer
     dell'audit del server acceso riscriverebbero lo stato in memoria sopra
     le modifiche, e la prova diventerebbe incerta. */
  await stop();
  const stateFile = path.join(directory, 'state.json');
  const local = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const athleteId = local.athletes[0].id;
  local.athletes[0].integrations = {
    strava: {
      connected: true,
      athleteId: '4242',
      sealedAccess: secrets.seal('access-token-di-prova', { FC_SECRET_KEY: secretKey }),
      sealedRefresh: secrets.seal('refresh-token-di-prova', { FC_SECRET_KEY: secretKey }),
      expiresAt: Math.floor(Date.now() / 1000) + 3600
    }
  };
  local.athletes[0].activities = [
    { id: 'strava_101', source: 'strava', date: '2026-12-16', name: 'Giro di prova', sport: 'ciclismo' },
    { id: 'strava_102', source: 'strava', date: '2026-12-15', name: 'Corsa di prova', sport: 'corsa' },
    { id: 'intervals_101', source: 'intervals', date: '2026-12-14', name: 'Seduta Intervals', sport: 'ciclismo' }
  ];
  fs.writeFileSync(stateFile, JSON.stringify(local));
  await start();
  const coach = await login('coach', coachPass);

  async function stateRow() {
    const st = await request('GET', '/api/state', coach);
    return ((st.body && st.body.athletes) || []).find(a => a.id === athleteId) || {};
  }
  async function activityIds() {
    const row = await stateRow();
    return (row.activities || []).map(x => x.id).sort();
  }

  assert.deepEqual(await activityIds(), ['intervals_101', 'strava_101', 'strava_102']);

  /* Attività cancellata su Strava: esce dal diario locale, le altre restano
     (anche la seduta Intervals con lo stesso numero). */
  const deleted = await webhook({ object_type: 'activity', aspect_type: 'delete', object_id: '101', owner_id: '4242' });
  assert.equal(deleted.status, 202, JSON.stringify(deleted.body));
  await until(async () => (await activityIds()).indexOf('strava_101') < 0, 'la cancellazione dell’attività');
  assert.deepEqual(await activityIds(), ['intervals_101', 'strava_102'], 'la seduta Intervals con lo stesso numero resta');

  /* Lo stesso evento ripetuto da Strava non toglie altro. */
  assert.equal((await webhook({ object_type: 'activity', aspect_type: 'delete', object_id: '101', owner_id: '4242' })).status, 202);
  await new Promise(resolve => setTimeout(resolve, 400));
  assert.deepEqual(await activityIds(), ['intervals_101', 'strava_102']);

  /* Un evento di un atleta non collegato si ignora. */
  const stranger = await webhook({ object_type: 'activity', aspect_type: 'delete', object_id: '999', owner_id: '9999' });
  assert.equal(stranger.status, 200);
  assert.equal(stranger.body.ignored, 'nessun atleta collegato');

  /* Accesso tolto dall'atleta: l'integrazione si chiude e i token si buttano. */
  const revoked = await webhook({ object_type: 'athlete', aspect_type: 'update', object_id: '4242', owner_id: '4242', updates: { authorized: 'false' } });
  assert.equal(revoked.status, 202, JSON.stringify(revoked.body));
  await until(async () => {
    const row = await stateRow();
    const strava = row.integrations && row.integrations.strava;
    return !!(strava && strava.connected === false && strava.revokedAt);
  }, 'la chiusura dell’integrazione');
  const row = await stateRow();
  assert.equal(row.integrations.strava.connected, false);
  assert.equal(row.integrations.strava.sealedAccess, undefined, 'i token non restano');
  assert.equal(JSON.stringify(row).indexOf('access-token-di-prova'), -1);
  /* Lo stesso evento ripetuto non cambia niente. */
  assert.equal((await webhook({ object_type: 'athlete', aspect_type: 'update', object_id: '4242', owner_id: '4242', updates: { authorized: 'false' } })).status, 202);

  /* Dopo la chiusura un evento di attività non arriva più. */
  const late = await webhook({ object_type: 'activity', aspect_type: 'create', object_id: '103', owner_id: '4242' });
  assert.equal(late.status, 200);
  assert.equal(late.body.ignored, 'nessun atleta collegato');
});
