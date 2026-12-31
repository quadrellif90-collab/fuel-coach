'use strict';

/* HTTP: il centro assistenza restituisce FAQ del ruolo, contatti scelti
   dall'amministratore e richieste visibili al mittente e allo staff; i dati
   tecnici facoltativi non portano dati di salute; lo stato si chiude e si
   riapre; la cancellazione dell'atleta porta via le sue richieste. */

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
const version = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;

test('HTTP: il centro assistenza rispetta ruoli, contatti, richieste, stato e cancellazione', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-support-'));
  const port = portPick();
  const password = crypto.randomBytes(15).toString('hex');
  const secret = crypto.randomBytes(32).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      DATA_DIR: dir,
      PORT: String(port),
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: password,
      ADMIN_PASSWORD: password,
      FC_SECRET_KEY: secret,
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  const serverLog = [];
  if (child.stderr) child.stderr.on('data', function (chunk) { serverLog.push(String(chunk)); });
  t.after(async function () {
    if (child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  assert.ok(up, 'il server non è partito');

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: Object.assign(
        { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
        token ? { Authorization: 'Bearer ' + token } : {}
      ),
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, body: parsed };
  }
  async function login(user) {
    const result = await request('POST', '/api/login', '', { user: user, pass: password });
    assert.equal(result.status, 200, 'login ' + user);
    return result.body.token;
  }

  const admin = await login('admin');
  const coach = await login('coach');
  const stateResult = await request('GET', '/api/state', coach);
  assert.equal(stateResult.status, 200);
  const athleteOne = stateResult.body.athletes[0];
  const athleteTwo = stateResult.body.athletes[1];
  assert.ok(athleteOne && athleteTwo);
  assert.equal((await request('POST', '/api/code', coach, { id: athleteOne.id, code: password })).status, 200);
  assert.equal((await request('POST', '/api/code', coach, { id: athleteTwo.id, code: password })).status, 200);
  const athleteOneToken = await login(stateResult.body.auth[athleteOne.id].user);
  const athleteTwoToken = await login(stateResult.body.auth[athleteTwo.id].user);

  /* Senza sessione non si legge il centro assistenza. */
  assert.equal((await request('GET', '/api/support')).status, 401);

  const athleteView = await request('GET', '/api/support', athleteOneToken);
  assert.equal(athleteView.status, 200);
  assert.deepEqual(athleteView.body.categories.map(function (row) { return row.key; }),
    ['accesso', 'diario', 'notifiche', 'backup', 'privacy']);
  assert.ok(athleteView.body.faq.some(function (row) { return row.id === 'faq-accesso-password-atleta'; }));
  assert.ok(!athleteView.body.faq.some(function (row) { return row.id === 'faq-accesso-password-staff'; }));
  assert.equal(athleteView.body.hasContacts, false, 'senza contatti la risposta lo dice');
  assert.deepEqual(athleteView.body.contacts, { email: '', phone: '', url: '', hours: '', note: '' });
  assert.deepEqual(athleteView.body.requests, []);
  assert.equal(athleteView.body.canManageContacts, false);
  assert.equal(athleteView.body.canManageRequests, false);

  const coachView = await request('GET', '/api/support', coach);
  assert.equal(coachView.status, 200);
  assert.ok(coachView.body.faq.some(function (row) { return row.id === 'faq-accesso-password-staff'; }));
  assert.ok(!coachView.body.faq.some(function (row) { return row.id === 'faq-diario-pasto'; }));
  assert.equal(coachView.body.isStaff, true);
  assert.equal(coachView.body.canManageRequests, true);
  assert.equal(coachView.body.canManageContacts, false);
  const adminView = await request('GET', '/api/support', admin);
  assert.equal(adminView.status, 200);
  assert.equal(adminView.body.canManageContacts, true);

  /* Contatti: li imposta solo l'amministratore e uno sbagliato non entra. */
  assert.equal((await request('PUT', '/api/support/contacts', '', { contacts: { email: 'x@y.it' } })).status, 401);
  assert.equal((await request('PUT', '/api/support/contacts', coach, { contacts: { email: 'x@y.it' } })).status, 403);
  assert.equal((await request('PUT', '/api/support/contacts', athleteOneToken, { contacts: { email: 'x@y.it' } })).status, 403);
  assert.equal((await request('PUT', '/api/support/contacts', admin, { contacts: { email: 'non-valida' } })).status, 400);
  assert.equal((await request('PUT', '/api/support/contacts', admin, { contacts: { url: 'ftp://esempio.it' } })).status, 400);
  const savedContacts = await request('PUT', '/api/support/contacts', admin, {
    contacts: {
      email: 'assistenza@esempio.it',
      phone: '+39 06 1234567',
      url: 'https://esempio.it/assistenza',
      hours: 'Lun–Ven 9–18',
      note: 'Rispondiamo entro un giorno lavorativo'
    }
  });
  assert.equal(savedContacts.status, 200);
  assert.equal(savedContacts.body.hasContacts, true);
  assert.equal(savedContacts.body.contacts.email, 'assistenza@esempio.it');
  const afterContacts = await request('GET', '/api/support', athleteOneToken);
  assert.equal(afterContacts.body.hasContacts, true);
  assert.equal(afterContacts.body.contacts.url, 'https://esempio.it/assistenza');

  /* Richieste: validazione e dati tecnici solo se acconsentiti, mai salute. */
  assert.equal((await request('POST', '/api/support/requests', athleteOneToken, { category: 'altro', description: 'testo' })).status, 400);
  assert.equal((await request('POST', '/api/support/requests', athleteOneToken, { category: 'diario', description: '   ' })).status, 400);
  assert.equal((await request('POST', '/api/support/requests', athleteOneToken, {
    category: 'diario', description: 'testo', includeTechnical: 'sì'
  })).status, 400);
  assert.equal((await request('POST', '/api/support/requests', athleteOneToken, {
    category: 'diario', description: 'x'.repeat(2001)
  })).status, 400);

  const plain = await request('POST', '/api/support/requests', athleteOneToken, {
    category: 'diario',
    description: 'Non vedo il pasto di ieri nel diario.',
    includeTechnical: false,
    technical: { screen: '390x844', route: 'diario', weight: 71, sleepHours: 8, hrv: 55 }
  });
  assert.equal(plain.status, 200);
  assert.equal(plain.body.request.status, 'open');
  assert.equal(plain.body.request.statusLabel, 'Aperta');
  assert.equal(plain.body.request.includeTechnical, false);
  assert.equal(Object.prototype.hasOwnProperty.call(plain.body.request, 'technical'), false);
  assert.ok(!JSON.stringify(plain.body.request).includes('sleepHours'));
  const firstId = plain.body.request.id;

  const withTech = await request('POST', '/api/support/requests', athleteOneToken, {
    category: 'notifiche',
    description: 'Gli avvisi non arrivano sul telefono.',
    includeTechnical: true,
    technical: { screen: '390x844', route: 'assistenza', weight: 71, sleepHours: 8, hrv: 55, foodLog: [{ kcal: 2000 }] }
  });
  assert.equal(withTech.status, 200);
  assert.equal(withTech.body.request.includeTechnical, true);
  assert.deepEqual(Object.keys(withTech.body.request.technical).sort(), ['appVersion', 'route', 'screen', 'userAgent']);
  assert.equal(withTech.body.request.technical.appVersion, version);
  assert.equal(withTech.body.request.technical.screen, '390x844');
  assert.equal(withTech.body.request.technical.route, 'assistenza');
  assert.ok(!JSON.stringify(withTech.body.request).includes('sleepHours'));
  assert.ok(!JSON.stringify(withTech.body.request).includes('hrv'));
  assert.ok(!JSON.stringify(withTech.body.request).includes('foodLog'));

  /* Visibilità: l'atleta vede solo le proprie, lo staff tutte. */
  const athleteTwoView = await request('GET', '/api/support', athleteTwoToken);
  assert.deepEqual(athleteTwoView.body.requests, []);
  const coachAll = await request('GET', '/api/support', coach);
  assert.equal(coachAll.body.requests.length, 2);
  assert.ok(coachAll.body.requests.some(function (row) { return row.id === firstId; }));
  const staffCreated = await request('POST', '/api/support/requests', coach, {
    category: 'accesso',
    description: 'Serve una verifica sull’accesso dello staff.',
    includeTechnical: false
  });
  assert.equal(staffCreated.status, 200);
  assert.equal(staffCreated.body.request.requesterRole, 'coach');
  const athleteOneAgain = await request('GET', '/api/support', athleteOneToken);
  assert.equal(athleteOneAgain.body.requests.length, 2);
  assert.ok(!athleteOneAgain.body.requests.some(function (row) { return row.requesterRole === 'coach'; }));

  /* Stato: lo cambia solo lo staff autorizzato; il mittente lo vede. */
  assert.equal((await request('PATCH', '/api/support/requests', athleteOneToken, { id: firstId, status: 'closed' })).status, 403);
  assert.equal((await request('PATCH', '/api/support/requests', coach, { id: firstId, status: 'boh' })).status, 400);
  assert.equal((await request('PATCH', '/api/support/requests', coach, { id: 'sup_assente', status: 'closed' })).status, 404);
  const closed = await request('PATCH', '/api/support/requests', coach, { id: firstId, status: 'closed' });
  assert.equal(closed.status, 200);
  assert.equal(closed.body.request.status, 'closed');
  assert.equal(closed.body.request.statusLabel, 'Chiusa');
  assert.ok(closed.body.request.closedAt > 0);
  const senderSeesClosed = await request('GET', '/api/support', athleteOneToken);
  assert.equal(senderSeesClosed.body.requests.find(function (row) { return row.id === firstId; }).status, 'closed');
  const reopened = await request('PATCH', '/api/support/requests', coach, { id: firstId, status: 'open' });
  assert.equal(reopened.status, 200);
  assert.equal(reopened.body.request.status, 'open');
  assert.equal(reopened.body.request.closedAt, 0);

  /* Cancellazione dell'atleta: le sue richieste spariscono dallo staff. */
  const removed = await request('POST', '/api/me/delete', admin, { confirm: 'ELIMINA', athleteId: athleteOne.id });
  assert.equal(removed.status, 200, JSON.stringify(removed.body) + ' · log: ' + serverLog.join('').slice(-800));
  const afterDelete = await request('GET', '/api/support', coach);
  assert.ok(!afterDelete.body.requests.some(function (row) { return row.id === firstId; }));
  assert.ok(!afterDelete.body.requests.some(function (row) { return row.requesterRole === 'atleta'; }),
    'le richieste dell’atleta cancellato non restano visibili');
  assert.ok(afterDelete.body.requests.some(function (row) { return row.requesterRole === 'coach'; }),
    'la richiesta dello staff resta');

  /* Anche la cancellazione da /api/me/erasure porta via le richieste. */
  assert.equal((await request('POST', '/api/support/requests', athleteTwoToken, {
    category: 'privacy', description: 'Vorrei cancellare i miei dati.', includeTechnical: false
  })).status, 200);
  const erased = await request('POST', '/api/me/erasure', athleteTwoToken, { confirm: 'CANCELLA' });
  assert.equal(erased.status, 200);
  const afterErase = await request('GET', '/api/support', coach);
  assert.ok(!afterErase.body.requests.some(function (row) { return row.requesterRole === 'atleta'; }),
    'nessuna richiesta degli atleti cancellati resta visibile');
  assert.equal(afterErase.body.requests.length, 1, 'resta solo la richiesta dello staff');
});
