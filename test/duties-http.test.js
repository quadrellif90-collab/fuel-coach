'use strict';
/* La separazione dei compiti è accesa di default: il coach non scrive la
   nutrizione (schemi, alimenti, ricette) e i dati di salute, il nutrizionista
   non scrive il piano di allenamento. Tutti leggono tutto. Si spegne dal pannello
   quando una sola persona copre entrambi i ruoli. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('HTTP: la separazione dei compiti è accesa di default e comanda il pannello', { timeout: 60000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'duties-http-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' };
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
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }

  await start();
  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const made = await request('POST', '/api/admin/staff', admin, { name: 'Anna Nutri', user: 'anna.nutri', role: 'nutrizionista' });
  assert.equal(made.status, 200);
  const nutritionist = await login('anna.nutri', made.body.password);
  const state = (await request('GET', '/api/state', coach)).body;
  const athlete = state.athletes[0];

  /* Accesa di default: lo dice la stessa risposta delle impostazioni. */
  const settings = await request('GET', '/api/admin/settings', admin);
  assert.equal(settings.body.settings.separationOfDuties, true, 'la separazione è accesa di default');

  /* Le letture restano a tutti. */
  assert.equal((await request('GET', '/api/state', coach)).status, 200);
  assert.equal((await request('GET', '/api/state', nutritionist)).status, 200);

  /* Il coach non scrive la nutrizione, né per differenza né col documento
     intero; il nutrizionista sì. */
  const scheme = { id: 's_qa', name: 'Giorno QA', load: 'moderato', meals: [] };
  const coachScheme = await request('PUT', '/api/state', coach, {
    collections: { schemes: { upsert: [{ item: scheme }], remove: [] } }
  });
  assert.equal(coachScheme.status, 403);
  assert.equal(coachScheme.body.code, 'nutrition-role-required');
  const whole = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  whole.schemes = whole.schemes.concat([scheme]);
  const coachWhole = await request('PUT', '/api/state', coach, whole);
  assert.equal(coachWhole.status, 403, 'nemmeno il documento intero aggira la regola');
  const nutritionistScheme = await request('PUT', '/api/state', nutritionist, {
    collections: { schemes: { upsert: [{ item: scheme }], remove: [] } }
  });
  assert.equal(nutritionistScheme.status, 200, 'il nutrizionista salva lo schema');

  /* Il coach continua a scrivere il piano di allenamento: atleta e calendario. */
  const coached = await request('PUT', '/api/state', coach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, athlete, { weight: 71.5 }) }], remove: [] } }
  });
  assert.equal(coached.status, 200, 'il peso dell’atleta resta del coach');

  /* Il carico di un giorno è allenamento: lo cambia il coach, non il nutrizionista. */
  const freshAthlete = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === athlete.id);
  const load = (Array.isArray(freshAthlete.dayLoad) ? freshAthlete.dayLoad.slice(0, 7) : [])
    .concat(['riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo']).slice(0, 7);
  load[2] = load[2] === 'intenso' ? 'leggero' : 'intenso';
  const nutriLoad = await request('PUT', '/api/state', nutritionist, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, freshAthlete, { dayLoad: load }) }], remove: [] } }
  });
  assert.equal(nutriLoad.status, 403);
  assert.equal(nutriLoad.body.code, 'training-role-required');
  assert.equal((await request('PUT', '/api/state', coach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, freshAthlete, { dayLoad: load }) }], remove: [] } }
  })).status, 200, 'il coach imposta il carico');

  /* I dati di salute li scrive il nutrizionista, non il coach. */
  const coachVisit = await request('POST', '/api/health/visits', coach, { athleteId: athlete.id, date: '2026-11-29', type: 'QA' });
  assert.equal(coachVisit.status, 403);
  assert.equal(coachVisit.body.code, 'nutrition-role-required');
  const given = await request('POST', '/api/admin/athlete-password', admin, { id: athlete.id });
  const athleteToken = await login(state.auth[athlete.id].user, given.body.temporaryPassword);
  assert.equal((await request('POST', '/api/me/health-consent', athleteToken, { accept: true })).status, 200);
  assert.equal((await request('POST', '/api/health/visits', nutritionist, { athleteId: athlete.id, date: '2026-11-29', type: 'QA' })).status, 200);

  /* Il pannello la spegne di proposito: da quel momento il coach scrive anche
     la nutrizione, e al riavvio resta spenta (la migrazione non torna). */
  assert.equal((await request('POST', '/api/admin/settings', admin, { separationOfDuties: false })).status, 200);
  const after = await request('PUT', '/api/state', coach, {
    collections: { schemes: { upsert: [{ item: Object.assign({}, scheme, { name: 'Giorno QA 2' }) }], remove: [] } }
  });
  assert.equal(after.status, 200, 'spenta la separazione, il coach scrive la nutrizione');
  await stop();
  await start();
  const restarted = await login('admin', adminPass);
  const reread = await request('GET', '/api/admin/settings', restarted);
  assert.equal(reread.body.settings.separationOfDuties, false, 'la scelta del pannello resta dopo il riavvio');
});
