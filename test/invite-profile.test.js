'use strict';
/* Lo staff invita: il link crea l'atleta e il suo accesso, e chi lo apre sceglie
   la password. La prova fa il percorso intero con il server vero — link creato da
   coach, nutrizionista e nutricoach, profilo creato, primo accesso — e controlla
   quello che deve rifiutare.

   Le password nascono dentro la prova: nessuna credenziale è condivisa. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

test('HTTP: l’invito dello staff crea l’atleta, l’accesso e il primo ingresso', { timeout: 120000 }, async t => {
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'invite-profile-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;

  t.after(async () => {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
    fs.rmSync(directory, { recursive: true, force: true });
  });

  child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
  for (let attempt = 0; attempt < 300; attempt++) {
    try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) break; } catch (_) { /* avvio */ }
    if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 299) throw new Error('server non pronto');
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
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (e) { payload = { raw: text.slice(0, 200) }; }
    return { status: response.status, body: payload };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }

  function tokenOf(answer) {
    const match = /invito=([A-Za-z0-9_-]+)/.exec(answer.url || '');
    assert.ok(match, 'il link non porta il token: ' + (answer.url || ''));
    return match[1];
  }

  async function logout(label, token) {
    is(label + ': esce', await request('POST', '/api/logout', token), 200);
  }

  /* ---------------- coach: crea una persona nuova ---------------- */
  const coach = await login('coach', coachPass);
  const made = is('coach: invita un atleta nuovo', await request('POST', '/api/invites', coach, {
    name: 'Giulia Rossi', user: 'giulia.rossi'
  }), 200);
  assert.equal(made.user, 'giulia.rossi');
  assert.equal(made.newProfile, true, 'la password la sceglie l’atleta');
  assert.equal(made.athleteName, 'Giulia Rossi');
  const invitation = tokenOf(made);

  /* L'accesso c'è ma la password no: nessuna password provvisoria inventata
     (nessuno la conoscerebbe) e il link resta di creazione. */
  const pending = is('coach: l’accesso è creato senza password', await request('GET', '/api/state', coach), 200);
  assert.equal(pending.auth[made.athleteId].passwordSet, false, 'nessuna password prima del link');
  assert.equal(pending.athletes.some(a => a.id === made.athleteId), true, 'l’atleta è già in archivio');

  const page = is('pubblico: la pagina dell’invito', await request('GET', '/api/invite/' + invitation), 200);
  assert.equal(page.newProfile, true);
  assert.equal(page.user, 'giulia.rossi');
  assert.equal(page.createdBy, 'coach', 'la pagina dice chi ha invitato');

  const pass = 'giulia-' + crypto.randomBytes(8).toString('hex');
  const accepted = is('pubblico: crea il profilo', await request('POST', '/api/invite/' + invitation, '', {
    password: pass, name: 'Giulia Rossi Bianchi'
  }), 200);
  assert.equal(accepted.user, 'giulia.rossi', 'il nome utente è quello del link');
  assert.equal(accepted.athleteName, 'Giulia Rossi Bianchi');
  assert.equal((await request('GET', '/api/invite/' + invitation)).status, 404, 'il link è monouso');

  /* La persona entra con il nome utente che il link le ha detto. */
  const athlete = await login('giulia.rossi', pass);
  assert.equal(is('atleta nuovo: la sessione dice il ruolo', await request('GET', '/api/session', athlete), 200).role, 'atleta');
  const mine = is('atleta nuovo: il proprio spazio', await request('GET', '/api/state', athlete), 200);
  assert.equal(mine.athletes.length, 1, 'l’atleta nuovo vede solo sé stesso');
  assert.equal(mine.athletes[0].name, 'Giulia Rossi Bianchi', 'il nome è quello scritto nel link');
  await logout('atleta nuovo', athlete);

  /* Il coach la trova in archivio e la password non torna al browser. */
  const coachState = is('coach: archivio', await request('GET', '/api/state', coach), 200);
  const created = coachState.athletes.find(a => a.name === 'Giulia Rossi Bianchi');
  assert.ok(created, 'l’atleta creato è in archivio');
  assert.equal(coachState.auth[created.id].passwordSet, true, 'la password è impostata');
  assert.equal(JSON.stringify(coachState).includes(pass), false, 'la password non arriva al browser');

  assert.equal((await request('POST', '/api/invites', coach, { name: 'Altra Persona', user: 'giulia.rossi' })).status, 409, 'il nome utente è già di qualcuno');
  assert.equal((await request('POST', '/api/invites', coach, { name: 'A' })).status, 400, 'un nome troppo corto si rifiuta');
  assert.equal((await request('POST', '/api/invites', coach, { name: 'Nome Valido', user: 'x' })).status, 400, 'un nome utente troppo corto si rifiuta');

  /* Un link di sola password non rinomina l'atleta: la pagina non mostra il
     campo del nome, quindi il nome non si cambia da lì. */
  const nameBefore = coachState.athletes[0];
  const reset = is('coach: invita un atleta che c’è', await request('POST', '/api/invites', coach, {
    athleteId: nameBefore.id
  }), 200);
  assert.equal(reset.newProfile, false, 'chi ha già una password non completa il profilo');
  is('pubblico: imposta la password senza rinominare', await request('POST', '/api/invite/' + tokenOf(reset), '', {
    password: 'reset-' + crypto.randomBytes(8).toString('hex'), name: 'Nome Scelto Da Altri'
  }), 200);
  const afterReset = is('coach: rilegge l’atleta', await request('GET', '/api/state', coach), 200)
    .athletes.find(a => a.id === nameBefore.id);
  assert.equal(afterReset.name, nameBefore.name, 'il nome resta quello che l’atleta aveva');
  await logout('coach', coach);

  /* ---------------- nutrizionista e nutricoach invitano quanto il coach ------ */
  const admin = await login('admin', adminPass);
  const suffix = crypto.randomBytes(3).toString('hex');
  const nutri = is('admin: crea il nutrizionista', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutri Inviti', user: 'nutri.inviti.' + suffix, role: 'nutrizionista'
  }), 200);
  const both = is('admin: crea il nutricoach', await request('POST', '/api/admin/staff', admin, {
    name: 'Both Inviti', user: 'both.inviti.' + suffix, role: 'nutricoach'
  }), 200);
  await logout('admin', admin);

  for (const [label, row] of [['nutrizionista', nutri], ['nutricoach', both]]) {
    const staff = await login(row.staff.user, row.password);
    const invited = is(label + ': invita un atleta nuovo', await request('POST', '/api/invites', staff, {
      name: 'Atleta del ' + label
    }), 200);
    assert.equal(invited.newProfile, true);
    assert.ok(invited.user, 'il nome utente lo ricava il server dal nome');
    const view = is(label + ': la pagina dell’invito', await request('GET', '/api/invite/' + tokenOf(invited)), 200);
    assert.equal(view.createdBy, label, 'l’invito dice il ruolo vero di chi l’ha creato');
    assert.equal(view.user, invited.user);
    await logout(label, staff);
  }

  /* L'atleta non invita e non crea nessuno. */
  const athleteAgain = await login('giulia.rossi', pass);
  assert.equal((await request('POST', '/api/invites', athleteAgain, { name: 'Altro Atleta' })).status, 403, 'l’atleta non invita');
  assert.equal((await request('POST', '/api/invites/revoke', athleteAgain, { id: 'i_inventato' })).status, 403, 'l’atleta non revoca gli inviti');
  await logout('atleta nuovo', athleteAgain);

  /* ---------------- un atleta che c'era già e non aveva un accesso --------- */
  const coachAgain = await login('coach', coachPass);
  is('coach: aggiunge un atleta senza accesso', await request('PUT', '/api/state', coachAgain, {
    collections: {
      athletes: {
        upsert: [{
          item: {
            id: 'a_senza_accesso', name: 'Senza Accesso', base: 3400,
            week: [null, null, null, null, null, null, null], overrides: {}, notes: []
          }
        }],
        remove: []
      }
    }
  }), 200);
  const withAccess = is('coach: invita l’atleta senza accesso', await request('POST', '/api/invites', coachAgain, {
    athleteId: 'a_senza_accesso'
  }), 200);
  assert.equal(withAccess.athleteId, 'a_senza_accesso');
  assert.ok(withAccess.user, 'l’invito crea anche l’accesso');
  const pass2 = 'senza-' + crypto.randomBytes(8).toString('hex');
  const done = is('pubblico: imposta la password dell’atleta esistente', await request('POST', '/api/invite/' + tokenOf(withAccess), '', {
    password: pass2
  }), 200);
  const inside = await login(done.user, pass2);
  assert.equal(is('atleta esistente: dentro', await request('GET', '/api/session', inside), 200).role, 'atleta');
  await logout('atleta esistente', inside);

  /* La creazione chiede una sessione: senza, nessun atleta e nessun link. */
  assert.equal((await request('POST', '/api/invites', '', { name: 'Senza Sessione' })).status, 401, 'senza sessione non si invita');

  /* La revoca: il link aperto smette di valere, e lo può fare solo lo staff. */
  const toRevoke = is('coach: crea un invito da revocare', await request('POST', '/api/invites', coachAgain, {
    name: 'Atleta Da Revocare'
  }), 200);
  assert.equal((await request('POST', '/api/invites/revoke', '', { id: toRevoke.id })).status, 401, 'senza sessione non si revoca');
  assert.equal((await request('POST', '/api/invites/revoke', coachAgain, { id: 'i_inventato' })).status, 404, 'un invito che non c’è non si revoca');
  is('coach: revoca l’invito', await request('POST', '/api/invites/revoke', coachAgain, { id: toRevoke.id }), 200);
  assert.equal((await request('GET', '/api/invite/' + tokenOf(toRevoke))).status, 404, 'il link revocato non vale più');
  await logout('coach', coachAgain);
});
