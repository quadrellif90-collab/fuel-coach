'use strict';

/* SEC-01..03, percorso HTTP con il server vero e archivio temporaneo:
   - SEC-02 inviti: solo proprietario/admin per un atleta esistente (il link
     può reimpostare la password), creazione nuovo atleta aperta allo staff,
     token monouso;
   - SEC-03 gate manutenzione/MFA prima delle scritture protette, anche
     quelle che nel dispatcher stanno sopra il vecchio controllo;
   - SEC-01 revoca passkey su demozione e cambio password.
   Nessuna credenziale reale: nascono tutte dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const S = require('../security');

test('HTTP SEC-01..03: proprietà inviti, gate MFA/manutenzione, revoca passkey', { timeout: 120000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-sec0103-'));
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

  async function req(method, url, bearer, body) {
    const r = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(bearer ? { Authorization: 'Bearer ' + bearer } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    const text = await r.text();
    let payload = {};
    try { payload = text ? JSON.parse(text) : {}; } catch (e) { payload = { raw: text.slice(0, 200) }; }
    return { status: r.status, body: payload };
  }
  async function login(user, pass, otp) {
    const answer = await req('POST', '/api/login', '', { user, pass, otp });
    assert.equal(answer.status, 200, 'login ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body.token;
  }
  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }
  function tokenOf(answer) {
    const match = /invito=([A-Za-z0-9_-]+)/.exec(answer.url || '');
    assert.ok(match, 'il link porta il token');
    return match[1];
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

  /* ---------------- SEC-02: proprietà degli inviti ---------------- */
  const invited = is('coachA invita un atleta nuovo', await req('POST', '/api/invites', coachA.token, {
    name: 'Atleta Uno', user: 'atleta.uno.' + suffix
  }), 200);
  const athleteId = invited.athleteId;
  let athletePass = 'atleta-' + crypto.randomBytes(8).toString('hex');
  is('atleta sceglie la password', await req('POST', '/api/invite/' + tokenOf(invited), '', { password: athletePass }), 200);
  assert.equal((await req('POST', '/api/invite/' + tokenOf(invited), '', { password: athletePass })).status, 404,
    'il token è monouso: la seconda volta non vale');
  let athlete = await login(invited.user, athletePass);

  assert.equal((await req('POST', '/api/invites', coachB.token, { athleteId })).status, 403,
    'un altro coach non riceve un link per reimpostare la password');
  assert.equal((await req('POST', '/api/invites', nutri.token, { athleteId })).status, 403,
    'il nutrizionista non reimposta la password di un atleta esistente');
  assert.equal((await req('POST', '/api/invites', athlete, { name: 'Altro Atleta' })).status, 403,
    'l’atleta non invita');

  const ownerInvite = is('il proprietario invita il suo atleta', await req('POST', '/api/invites', coachA.token, { athleteId }), 200);
  assert.equal((await req('POST', '/api/invites/revoke', coachB.token, { id: ownerInvite.id })).status, 403,
    'un altro coach non revoca l’invito');
  assert.deepEqual(is('nutrizionista: elenco inviti altrui', await req('GET', '/api/invites?athleteId=' + athleteId, nutri.token), 200).invites, [],
    'l’elenco non mostra gli inviti degli atleti altrui');
  assert.ok(is('proprietario: elenco inviti', await req('GET', '/api/invites?athleteId=' + athleteId, coachA.token), 200)
    .invites.some(row => row.id === ownerInvite.id), 'il proprietario vede i suoi inviti');
  is('il proprietario revoca', await req('POST', '/api/invites/revoke', coachA.token, { id: ownerInvite.id }), 200);
  assert.equal((await req('GET', '/api/invite/' + tokenOf(ownerInvite))).status, 404, 'il link revocato non vale');

  const adminInvite = is('admin invita qualsiasi atleta', await req('POST', '/api/invites', admin, { athleteId }), 200);
  athletePass = 'atleta2-' + crypto.randomBytes(8).toString('hex');
  is('password reimpostata dal link admin', await req('POST', '/api/invite/' + tokenOf(adminInvite), '', { password: athletePass }), 200);
  athlete = await login(invited.user, athletePass);

  const nutriInvite = is('nutrizionista invita un atleta nuovo', await req('POST', '/api/invites', nutri.token, {
    name: 'Atleta Due'
  }), 200);
  is('chi ha mandato l’invito lo revoca', await req('POST', '/api/invites/revoke', nutri.token, { id: nutriInvite.id }), 200);

  /* ---------------- SEC-03: manutenzione ---------------- */
  const pendingInvite = is('invito in attesa prima della manutenzione',
    await req('POST', '/api/invites', coachA.token, { athleteId }), 200);
  is('admin attiva la manutenzione', await req('POST', '/api/admin/settings', admin, { maintenance: true }), 200);
  assert.equal((await req('POST', '/api/athlete/training', coachA.token, { athleteId, index: 0, load: 'riposo' })).status, 503,
    'manutenzione: scrittura allenamento bloccata (stava sopra il vecchio gate)');
  assert.equal((await req('POST', '/api/ics-token', athlete, {})).status, 503,
    'manutenzione: token ICS atleta bloccato');
  assert.equal((await req('POST', '/api/me/health-consent', athlete, { accept: true })).status, 503,
    'manutenzione: consenso bloccato');
  assert.equal((await req('POST', '/api/invite/' + tokenOf(pendingInvite), '', { password: 'manutenzione-123' })).status, 503,
    'manutenzione: accettazione invito bloccata anche senza sessione');
  is('eccezione documentata: condizioni d’uso', await req('POST', '/api/terms/accept', coachA.token, { accept: true }), 200);
  is('admin lavora in manutenzione e la spegne', await req('POST', '/api/admin/settings', admin, { maintenance: false }), 200);
  athletePass = 'atleta3-' + crypto.randomBytes(8).toString('hex');
  is('finita la manutenzione il link torna a valere',
    await req('POST', '/api/invite/' + tokenOf(pendingInvite), '', { password: athletePass }), 200);
  athlete = await login(invited.user, athletePass);

  /* ---------------- SEC-03: MFA obbligatoria ---------------- */
  is('admin richiede MFA allo staff', await req('POST', '/api/admin/settings', admin, { mfaRequiredForStaff: true }), 200);
  for (const [label, method, url, body] of [
    ['allenamento', 'POST', '/api/athlete/training', { athleteId, index: 0, load: 'riposo' }],
    ['inviti', 'POST', '/api/invites', { name: 'Atleta Tre' }],
    ['propria password', 'POST', '/api/me/password', { oldPass: coachA.pass, newPass: 'nuova-password-lunga' }],
    ['passkey', 'POST', '/api/passkeys/options', { password: coachA.pass }],
    ['predefiniti', 'POST', '/api/nutrition/presets', { presets: {} }]
  ]) {
    const answer = await req(method, url, coachA.token, body);
    assert.equal(answer.status, 403, 'MFA mancante blocca: ' + label);
    assert.equal(answer.body.code, 'mfa-setup-required', 'codice MFA per: ' + label);
  }
  is('eccezione: sessione leggibile', await req('GET', '/api/session', coachA.token), 200);
  is('eccezione: condizioni d’uso', await req('POST', '/api/terms/accept', coachA.token, { accept: true }), 200);
  const setup = is('eccezione: configurazione MFA', await req('POST', '/api/security/mfa/setup', coachA.token, { password: coachA.pass }), 200);
  is('MFA attivata', await req('POST', '/api/security/mfa/enable', coachA.token, {
    code: S.totp(setup.secret, Math.floor(Date.now() / 30000))
  }), 200);
  is('con MFA attiva le scritture riprendono', await req('POST', '/api/invites', coachA.token, { name: 'Atleta Tre' }), 200);

  assert.equal((await req('POST', '/api/admin/settings', admin, { mfaRequiredForStaff: false })).status, 403,
    'anche l’amministratore senza MFA è bloccato finché non la attiva');
  const adminSetup = is('admin configura MFA', await req('POST', '/api/security/mfa/setup', admin, { password: adminPass }), 200);
  const adminMfa = is('admin attiva MFA', await req('POST', '/api/security/mfa/enable', admin, {
    code: S.totp(adminSetup.secret, Math.floor(Date.now() / 30000))
  }), 200);
  is('admin spegne l’obbligo MFA', await req('POST', '/api/admin/settings', admin, { mfaRequiredForStaff: false }), 200);

  /* ---------------- SEC-01: revoca passkey ---------------- */
  await stop();
  const stateFile = path.join(dir, 'state.json');
  const disk = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  disk.passkeys = [
    { id: 'pk_a', target: 'staff:' + coachA.id, role: 'coach', staffId: coachA.id, credentialId: 'cred-a', publicKey: {}, signCount: 0 },
    { id: 'pk_b', target: 'staff:' + coachB.id, role: 'coach', staffId: coachB.id, credentialId: 'cred-b', publicKey: {}, signCount: 0 },
    { id: 'pk_admin', target: 'admin', role: 'admin', staffId: '', credentialId: 'cred-admin', publicKey: {}, signCount: 0 }
  ];
  fs.writeFileSync(stateFile, JSON.stringify(disk));
  await start();
  const admin2 = await login('admin', adminPass, adminMfa.recoveryCodes[0]);
  const passkeyTargets = () => (JSON.parse(fs.readFileSync(stateFile, 'utf8')).passkeys || []).map(row => row.target);

  is('admin demuove coachA', await req('POST', '/api/admin/staff/update', admin2, { id: coachA.id, role: 'nutrizionista' }), 200);
  assert.ok(!passkeyTargets().includes('staff:' + coachA.id), 'demozione: passkey revocate');
  assert.ok(passkeyTargets().includes('staff:' + coachB.id), 'le passkey degli altri restano');

  const coachB2 = await login(coachB.user, coachB.pass);
  is('coachB cambia la propria password', await req('POST', '/api/me/password', coachB2, {
    oldPass: coachB.pass, newPass: 'password-nuova-coach-b'
  }), 200);
  assert.ok(!passkeyTargets().includes('staff:' + coachB.id), 'cambio password: passkey revocate');

  is('admin cambia la propria password', await req('POST', '/api/admin/admin-password', admin2, {
    oldPass: adminPass, newPass: 'password-nuova-admin-1'
  }), 200);
  assert.deepEqual(passkeyTargets(), [], 'cambio password admin: passkey admin revocate');
});
