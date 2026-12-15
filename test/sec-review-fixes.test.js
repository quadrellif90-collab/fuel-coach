'use strict';
/* Revisione PR #23: bypass indiretti SEC-08..12 chiusi lato server. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const access = require('../access.js');

test('SEC-12 audit: flooding non espelle critici, meta sensibili rimossi', () => {
  const state = { audit: [] };
  access.appendAudit(state, { role: 'admin', user: 'admin', action: 'admin.export', ok: true, meta: { url: 'https://x/?token=segreto', message: 'ciao', reason: 'qa' } });
  for (let i = 0; i < access.AUDIT_CAP + 500; i += 1) {
    access.appendAudit(state, { role: 'sistema', user: 'x', action: 'client-error', ok: false });
  }
  assert.ok(state.audit.some(row => row.action === 'admin.export'), 'evento critico sopravvive al flooding');
  assert.ok(!JSON.stringify(state.audit).includes('segreto'));
});

test('HTTP revisione SEC: state-write server-owned, chiavi/email/restore', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-secreview-'));
  const adminPass = crypto.randomBytes(18).toString('hex');
  const coachPass = crypto.randomBytes(18).toString('hex');
  const env = {
    PATH: process.env.PATH, NODE_ENV: 'test', FC_DISABLE_JOBS: '1', PORT: '0',
    DATA_DIR: dir, COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
  };
  let child, base;
  async function stop() { if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); } }
  async function start() {
    let output = '', errors = '';
    child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', b => output += b);
    child.stderr.on('data', b => errors += b);
    for (let i = 0; i < 300; i++) {
      const m = output.match(/RESTORE_PORT=(\d+)/);
      if (m) { base = 'http://127.0.0.1:' + m[1]; if ((await fetch(base + '/readyz')).ok) return; }
      if (child.exitCode !== null) throw Error('server terminato: ' + (errors.trim() || output.trim()));
      await new Promise(r => setTimeout(r, 100));
    }
    throw Error('server non pronto: ' + errors.trim());
  }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  async function req(method, url, bearer, body, headers) {
    const r = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}), ...(headers || {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await r.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (e) { payload = { raw: text.slice(0, 300) }; }
    return { status: r.status, body: payload };
  }
  async function login(user, pass) {
    const answer = await req('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'login ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }
  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 240));
    return answer.body;
  }

  await start();
  const admin = await login('admin', adminPass);
  const suffix = crypto.randomBytes(3).toString('hex');
  async function makeStaff(name, user, role) {
    const made = is('admin crea ' + user, await req('POST', '/api/admin/staff', admin, { name, user, role }), 200);
    return { id: made.staff.id, user: made.staff.user, pass: made.password, token: await login(made.staff.user, made.password) };
  }
  const coachA = await makeStaff('Coach A', 'coach.a.' + suffix, 'coach');
  const coachB = await makeStaff('Coach B', 'coach.b.' + suffix, 'coach');
  const nutri = await makeStaff('Nutri', 'nutri.' + suffix, 'nutrizionista');

  const invited = is('coachA invita atleta', await req('POST', '/api/invites', coachA.token, {
    name: 'Atleta Review', user: 'atleta.review.' + suffix
  }), 200);
  const athleteId = invited.athleteId;
  const token = /invito=([A-Za-z0-9_-]+)/.exec(invited.url)[1];
  const athletePass = 'atleta-' + crypto.randomBytes(8).toString('hex');
  is('atleta sceglie password', await req('POST', '/api/invite/' + token, '', { password: athletePass }), 200);
  const athlete = await login(invited.user, athletePass);
  is('atleta imposta contatto', await req('POST', '/api/channels/contact', athlete, {
    email: 'atleta.review@example.test', whatsapp: '', telegramChatId: '',
    pref: { email: true, telegram: false, whatsapp: false, app: true }
  }), 200);
  is('atleta collega Intervals', await req('POST', '/api/intervals/connect', athlete, {
    apiKey: 'intervals-qa-key-123456', athleteId: 'qa1'
  }), 200);
  is('atleta salva chiave nutrizionale', await req('POST', '/api/nutrition/keys', athlete, {
    provider: 'edamam', appId: 'qa-app', appKey: 'qa-key-123456'
  }), 200);

  async function athleteRow() {
    const state = is('admin legge stato', await req('GET', '/api/state', admin), 200);
    return { state, row: state.athletes.find(a => a.id === athleteId) };
  }
  let view = await athleteRow();
  assert.equal(view.row.coachId, coachA.id);
  const consentsBefore = (view.row.consents || []).length;

  /* Patch: coach non proprietario prova a rimuovere proprietà/connessioni e
     a sostituire contatto/consensi. Il server conserva i campi propri. */
  const patchItem = JSON.parse(JSON.stringify(view.row));
  delete patchItem.coachId;
  patchItem.contact = { email: 'vittima@example.test', whatsapp: '', telegramChatId: '999', pref: { email: true } };
  patchItem.consents = [{ provider: 'edamam', by: 'staff:falso' }];
  patchItem.integrations = {};
  patchItem.nutrition = { edamam: { sealed: 'falso' } };
  is('patch stato coachB', await req('PUT', '/api/state', coachB.token, {
    collections: { athletes: { upsert: [{ item: patchItem, base: view.row }] } }
  }), 200);
  view = await athleteRow();
  assert.equal(view.row.coachId, coachA.id, 'patch non rimuove il proprietario');
  assert.equal(view.row.contact.email, 'atleta.review@example.test', 'patch non sostituisce il contatto');
  assert.equal((view.row.consents || []).length, consentsBefore, 'patch non sostituisce i consensi');
  assert.equal(view.row.integrations.intervals.connected, true, 'patch non cancella Intervals');
  assert.ok(view.row.nutrition.edamam, 'patch non cancella la chiave nutrizionale');

  /* Documento intero: stessa regola + atleta nuovo sanificato. */
  const full = JSON.parse(JSON.stringify(view.state));
  const fullRow = full.athletes.find(a => a.id === athleteId);
  fullRow.coachId = coachB.id;
  fullRow.contact.email = 'vittima2@example.test';
  fullRow.consents = [];
  fullRow.integrations = { intervals: { apiKey: 'plain-fake', connected: true } };
  full.athletes.push({
    id: 'fake-' + suffix, name: 'Finto', coachId: coachB.id,
    contact: { email: 'vittima3@example.test', telegramChatId: '111' },
    consents: [{ provider: 'edamam', by: 'staff:falso' }],
    integrations: { intervals: { apiKey: 'plain-fake', connected: true } },
    nutrition: { edamam: { sealed: 'falso' } }, week: ['x'], dayLoad: ['alto'], raceStrategies: [{status:'approved'}], weeklyReviews: [{decision:'x'}], metrics: [{weight:70}], attachments: [{id:'a'}]
  });
  is('stato intero nutri', await req('PUT', '/api/state', nutri.token, full), 200);
  view = await athleteRow();
  assert.equal(view.row.coachId, coachA.id, 'documento intero non ruba la proprietà');
  assert.equal(view.row.contact.email, 'atleta.review@example.test');
  assert.equal(view.row.integrations.intervals.connected, true);
  const fake = view.state.athletes.find(a => a.id === 'fake-' + suffix);
  assert.ok(fake, 'atleta nuovo creato');
  assert.equal(fake.coachId, '', 'nutrizionista non assegna proprietario da stato');
  assert.equal(fake.contact.email, '', 'contatto nuovo azzerato');
  assert.deepEqual(fake.consents, []);
  assert.deepEqual(fake.integrations, {});
  assert.deepEqual(fake.nutrition, {});
  assert.deepEqual(fake.raceStrategies, []); assert.deepEqual(fake.weeklyReviews, []);
  assert.deepEqual(fake.metrics, []); assert.deepEqual(fake.attachments, []);
  assert.deepEqual(fake.dayLoad, [], 'nutrizionista non crea carico con separazione attiva');

  /* Separazione attiva di default: salute e approvazione gara non si
     aggirano dal salvataggio stato. */
  view = await athleteRow();
  const healthItem = JSON.parse(JSON.stringify(view.row));
  healthItem.metrics = (healthItem.metrics || []).concat([{ id: 'hm-qa', date: '2026-12-15', weight: 70 }]);
  assert.equal((await req('PUT', '/api/state', coachA.token, {
    collections: { athletes: { upsert: [{ item: healthItem, base: view.row }] } }
  })).status, 403, 'coach non scrive salute da stato con separazione attiva');
  assert.equal((await req('PUT', '/api/state', nutri.token, {
    collections: { racePlans: { upsert: [{ item: { id: 'race-qa', athleteId, status: 'approved', approvedBy: 'nutrizionista', approvedAt: Date.now() } }] } }
  })).status, 403, 'nutrizionista non approva gara da stato');

  /* Uso chiavi personali: non proprietario e nutrizionista bloccati prima
     di qualunque chiamata al fornitore. */
  assert.equal((await req('GET', '/api/nutrition/search?provider=edamam&q=mela&athleteId=' + athleteId, coachB.token)).status, 403);
  assert.equal((await req('GET', '/api/nutrition/search?provider=edamam&q=mela&athleteId=' + athleteId, nutri.token)).status, 403);
  const event = is('coachA crea seduta', await req('POST', '/api/calendar/events', coachA.token, {
    title: 'Seduta QA', type: 'allenamento', startDate: '2026-12-20', athleteIds: [athleteId], minutes: 60, load: 'moderato'
  }), 200).event;
  assert.equal((await req('POST', '/api/calendar/intervals', coachB.token, { id: event.id, athleteId })).status, 403,
    'coach non proprietario non usa la chiave Intervals');

  /* Email: destinatario atleta altrui e prova admin arbitraria bloccati. */
  assert.equal((await req('POST', '/api/send-email', coachB.token, {
    to: 'atleta.review@example.test', subject: 'QA', text: 'prova'
  })).status, 403, 'coach non proprietario non scrive all’atleta altrui');
  assert.equal((await req('POST', '/api/email-config/test', admin, { to: 'arbitrario@example.test' })).status, 403,
    'prova email admin solo contatti noti');

  /* SEC-05: staff non registra salute senza consenso dell'atleta. */
  assert.equal((await req('POST', '/api/health/metrics', nutri.token, { athleteId, date: '2026-12-15', weight: 70 })).status, 409);
  /* SEC-01: accesso storico coach è riga staff con staffId. */
  const legacy = is('login coach storico', await req('POST', '/api/login', '', { user: 'coach', pass: coachPass }), 200);
  assert.ok(legacy.staffId, 'sessione legacy collegata alla riga staff');
  /* SEC-03: letture sensibili chiuse in manutenzione, sessione aperta. */
  is('admin manutenzione on', await req('POST', '/api/admin/settings', admin, { maintenance: true }), 200);
  assert.equal((await req('GET', '/api/athlete/plan?athleteId=' + athleteId, nutri.token)).status, 503);
  assert.equal((await req('GET', '/api/session', nutri.token)).status, 200);
  is('admin manutenzione off', await req('POST', '/api/admin/settings', admin, { maintenance: false }), 200);

  /* Export atleta reale: nessun linkCode/segreto annidato. */
  const exported = is('export atleta', await req('GET', '/api/me/export?athleteId=' + athleteId, athlete), 200);
  const rawExport = JSON.stringify(exported);
  assert.ok(!rawExport.includes('intervals-qa-key-123456'));
  assert.ok(!rawExport.includes('qa-key-123456'));
  assert.ok(!rawExport.includes('linkCode'));

  /* Export admin minimizzato: bucket segreti assenti, credenziali solo esplicite. */
  const plain = is('export admin', await req('GET', '/api/admin/export', admin, null, { 'x-reauth-password': adminPass }), 200);
  for (const key of ['sessions', 'invites', 'mfa', 'passkeys', 'providers', 'aiProfiles', 'emailSettings', 'adminReset', 'adminProfile', 'auth']) {
    assert.equal(plain[key], undefined, key + ' assente dall’export minimizzato');
  }
  assert.ok(!JSON.stringify(plain).includes('linkCode'));
  assert.ok(!JSON.stringify(plain).includes('sealedApiKey'));

  /* Restore: riauth obbligatoria; copia minimizzata non azzera bucket sicurezza. */
  assert.equal((await req('POST', '/api/admin/restore', admin, {
    snapshot: plain, confirm: 'RIPRISTINA', resetCredentials: true
  })).status, 403, 'restore senza riauth bloccato');
  const restored = is('restore con riauth', await req('POST', '/api/admin/restore', admin, {
    snapshot: plain, confirm: 'RIPRISTINA', resetCredentials: true
  }, { 'x-reauth-password': adminPass }), 200);
  assert.equal(restored.ok, true);
  const adminAfter = await login('admin', adminPass);
  assert.ok(adminAfter, 'admin resta operativo dopo restore minimizzato');
});
