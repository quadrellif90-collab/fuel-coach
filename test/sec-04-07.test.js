'use strict';
/* SEC-04..07 — permessi per ruolo/proprietà sulle rotte vere, offline.
   SEC-04 preset globali: atleta mai scrittore (separazione on/off).
   SEC-05 salute: atleta proprietario con consenso anche a separazione
          attiva; senza consenso bloccato; altro atleta 403.
   SEC-06 D-01: coach approva gara e scrive la decisione settimanale;
          nutrizionista propone/commenta (bozza + nota nutrizionale).
   SEC-07 canali personali coerenti: nutri/nutricoach senza canale in
          permessi/UI/server; admin con contatto separato dal coach. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const access = require('../access.js');

test('SEC-04/06/07: regole di ruolo in access.js', () => {
  for (const sep of [true, false]) {
    assert.equal(access.canWriteNutrition('atleta', sep), false, 'atleta mai scrittore nutrizione');
    assert.equal(access.canWriteTraining('atleta', sep), false);
    assert.equal(access.canWriteNutrition('nutrizionista', sep), true);
    assert.equal(access.canWriteNutrition('nutricoach', sep), true);
    assert.equal(access.canWriteNutrition('admin', sep), true);
  }
  assert.equal(access.canWriteNutrition('coach', true), false, 'coach con separazione: no preset');
  assert.equal(access.canWriteNutrition('coach', false), true, 'coach senza separazione (pilota): sì');
  assert.equal(access.canWriteTraining('nutrizionista', true), false);
  assert.equal(access.canWriteTraining('nutrizionista', false), true);

  assert.equal(access.canApproveRace('coach'), true);
  assert.equal(access.canApproveRace('nutricoach'), true);
  assert.equal(access.canApproveRace('admin'), true);
  assert.equal(access.canApproveRace('nutrizionista'), false);
  assert.equal(access.canApproveRace('atleta'), false);
  assert.equal(access.canWeeklyDecision('nutrizionista'), false);
  assert.equal(access.canWeeklyDecision('coach'), true);

  assert.equal(access.canUsePersonalChannels('coach'), true);
  assert.equal(access.canUsePersonalChannels('admin'), true);
  assert.equal(access.canUsePersonalChannels('atleta'), true);
  assert.equal(access.canUsePersonalChannels('nutrizionista'), false);
  assert.equal(access.canUsePersonalChannels('nutricoach'), false);
  assert.ok(!access.permissionsFor('nutrizionista').includes('channels:self'));
  assert.ok(!access.permissionsFor('nutricoach').includes('channels:self'));
  assert.ok(access.permissionsFor('coach').includes('channels:self'));
  assert.ok(access.permissionsFor('atleta').includes('channels:self'));
  assert.ok(access.permissionsFor('atleta').includes('channels:test'));
  assert.ok(!access.permissionsFor('atleta').includes('nutrition:presets'));
});

test('SEC-06/07: la UI non mostra azioni vietate', () => {
  const root = path.join(__dirname, '..');
  const product = fs.readFileSync(path.join(root, 'extras-product.js'), 'utf8');
  assert.match(product, /canApprove\(\)&&r\.status!=='approved'/, 'Approva solo per chi può approvare');
  assert.doesNotMatch(product, /staff&&r\.status!=='approved'\?button\('race-approve'/);
  assert.match(product, /Aggiungi la nota nutrizionale/);
  assert.match(product, /reviewNutritionNote/);
  const channels = fs.readFileSync(path.join(root, 'extras-channels.js'), 'utf8');
  assert.match(channels, /function canChannels\(\)/);
  assert.match(channels, /channelsButton\('btn sm ghost'\)/);
  assert.match(channels, /if \(canChannels\(\)\) loadStatus\(\)/);
});

test('HTTP SEC-04..07: ruoli, proprietà, separazione on/off', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-sec0407-'));
  const pass = crypto.randomBytes(18).toString('hex');
  let child; let base = '';
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      const done = once(child, 'exit'); child.kill('SIGTERM'); await done;
    }
  }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });

  let out = '';
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: '0', NODE_ENV: 'test', FC_DISABLE_JOBS: '1', DATA_DIR: dir, COACH_PASSWORD: pass, ADMIN_PASSWORD: pass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' },
    stdio: ['ignore', 'pipe', 'ignore']
  });
  child.stdout.on('data', b => { out += b; });
  for (let i = 0; i < 300; i++) {
    const m = out.match(/RESTORE_PORT=(\d+)/);
    if (m) { base = 'http://127.0.0.1:' + m[1]; if ((await fetch(base + '/readyz')).ok) break; }
    if (child.exitCode !== null) throw new Error('server terminato in avvio');
    await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(base, 'server non pronto');

  async function req(method, url, token, body) {
    const r = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body == null ? undefined : JSON.stringify(body)
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  }
  async function login(user, password) {
    const r = await req('POST', '/api/login', '', { user, pass: password || pass });
    assert.equal(r.status, 200, 'login ' + user + ' ' + JSON.stringify(r.body).slice(0, 160));
    return r.body;
  }
  const is = (label, answer, expected) => {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  };

  const admin = (await login('admin')).token;
  const coach = (await login('coach')).token;
  is('admin alza tetto richieste', await req('POST', '/api/admin/settings', admin, { rateLimitMax: 2000 }), 200);
  const nutriMade = is('crea nutrizionista', await req('POST', '/api/admin/staff', admin, { name: 'Nutri QA', user: 'qa.nutri.sec', role: 'nutrizionista' }), 200);
  const nutricoachMade = is('crea nutricoach', await req('POST', '/api/admin/staff', admin, { name: 'Nutricoach QA', user: 'qa.nutricoach.sec', role: 'nutricoach' }), 200);
  const nutriSession = await login('qa.nutri.sec', nutriMade.password);
  const nutricoachSession = await login('qa.nutricoach.sec', nutricoachMade.password);
  const nutri = nutriSession.token; const nutricoach = nutricoachSession.token;
  assert.ok(!nutriSession.permissions.includes('channels:self'), 'nutrizionista senza channels:self in sessione');
  assert.ok(!nutricoachSession.permissions.includes('channels:self'), 'nutricoach senza channels:self in sessione');

  const state = is('coach legge archivio', await req('GET', '/api/state', coach), 200);
  const a = state.athletes[0]; const b = state.athletes[1];
  const schemeId = state.schemes[0].id;
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  await req('POST', '/api/code', coach, { id: b.id, code: pass });
  const athlete = (await login(state.auth[a.id].user)).token;
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

  /* ---- SEC-04 separazione attiva (default) ---- */
  is('atleta preset 403 (sep on)', await req('POST', '/api/nutrition/presets', athlete, { presets: {} }), 403);
  is('coach preset 403 (sep on)', await req('POST', '/api/nutrition/presets', coach, { presets: {} }), 403);
  is('nutrizionista preset ok', await req('POST', '/api/nutrition/presets', nutri, { presets: {} }), 200);
  is('nutricoach preset ok', await req('POST', '/api/nutrition/presets', nutricoach, { presets: {} }), 200);
  is('atleta menù 403', await req('POST', '/api/athlete/nutrition-menu', athlete, { athleteId: a.id, schemeId, scope: 'mese' }), 403);
  is('atleta modalità 403', await req('POST', '/api/athlete/nutrition-mode', athlete, { athleteId: a.id, mode: 'auto' }), 403);
  is('atleta fabbisogno 403', await req('POST', '/api/athlete/base', athlete, { athleteId: a.id, base: 2500 }), 403);
  const planAthlete = is('atleta legge piano', await req('GET', '/api/athlete/plan', athlete), 200);
  assert.equal(planAthlete.canEditPresets, false);

  /* ---- SEC-05 salute: consenso, proprietario, altro atleta ---- */
  const noConsent = await req('POST', '/api/health/metrics', athlete, { athleteId: a.id, date: day, weight: 70 });
  assert.equal(noConsent.status, 409, 'senza consenso bloccato');
  assert.equal(noConsent.body.code, 'health-consent');
  is('atleta concede consenso', await req('POST', '/api/me/health-consent', athlete, { accept: true }), 200);
  is('atleta scrive propria salute (sep on)', await req('POST', '/api/health/metrics', athlete, { athleteId: a.id, date: day, weight: 70 }), 200);
  is('atleta check-in proprio', await req('POST', '/api/checkin', athlete, { weight: 70, energy: 3 }), 200);
  const otherWrite = await req('POST', '/api/health/metrics', athlete, { athleteId: b.id, date: day, weight: 80 });
  assert.equal(otherWrite.status, 403, 'altro atleta 403 in scrittura');
  assert.equal(otherWrite.body.code, 'health-own-athlete');
  is('altro atleta 403 in lettura', await req('GET', '/api/health/summary?athleteId=' + b.id, athlete), 403);
  is('coach salute 403 (sep on)', await req('POST', '/api/health/metrics', coach, { athleteId: a.id, date: day, weight: 71 }), 403);
  is('nutrizionista salute ok', await req('POST', '/api/health/metrics', nutri, { athleteId: a.id, date: day, weight: 70.5 }), 200);

  /* ---- SEC-06 gara e decisione settimanale D-01 ---- */
  const racePlan = { athleteId: a.id, title: 'Gara QA', date: day, start: '08:00', rows: [{ minute: 20, product: 'Gel provato', carbs: 25, fluid: 250 }], nutritionNote: 'Gel già provato in allenamento' };
  let r = is('nutrizionista propone bozza gara', await req('POST', '/api/product/race', nutri, racePlan), 200);
  let race = r.raceStrategies[r.raceStrategies.length - 1];
  assert.equal(race.status, 'draft');
  assert.equal(race.nutritionNote, 'Gel già provato in allenamento');
  const nutriApprove = await req('POST', '/api/product/race', nutri, { ...race, athleteId: a.id, status: 'approved' });
  assert.equal(nutriApprove.status, 403, 'nutrizionista non approva');
  assert.equal(nutriApprove.body.code, 'race-approval-coach-required');
  is('atleta non approva', await req('POST', '/api/product/race', athlete, { ...race, status: 'approved' }), 403);
  r = is('coach approva gara', await req('POST', '/api/product/race', coach, { ...race, athleteId: a.id, status: 'approved' }), 200);
  race = r.raceStrategies.find(x => x.id === race.id);
  assert.equal(race.status, 'approved');
  assert.equal(race.approvedBy, 'coach');
  assert.equal(race.nutritionNote, 'Gel già provato in allenamento', 'nota nutrizionale conservata');

  r = is('nutrizionista nota nutrizionale settimanale', await req('POST', '/api/product/review', nutri, { athleteId: a.id, nutritionNote: 'Aumentare i carboidrati nei giorni intensi' }), 200);
  let review = r.weeklyReviews[r.weeklyReviews.length - 1];
  assert.equal(review.nutritionNote, 'Aumentare i carboidrati nei giorni intensi');
  assert.equal(review.decision || '', '', 'nessuna decisione dal nutrizionista');
  const nutriDecision = await req('POST', '/api/product/review', nutri, { athleteId: a.id, note: 'x', decision: 'y', next: 'z' });
  assert.equal(nutriDecision.status, 403);
  assert.equal(nutriDecision.body.code, 'weekly-decision-coach-required');
  is('atleta decisione 403', await req('POST', '/api/product/review', athlete, { nutritionNote: 'forged' }), 403);
  r = is('coach decisione settimanale', await req('POST', '/api/product/review', coach, { athleteId: a.id, note: 'Settimana regolare', decision: 'Carico confermato', next: 'Lungo domenica' }), 200);
  review = r.weeklyReviews[r.weeklyReviews.length - 1];
  assert.equal(review.decision, 'Carico confermato');
  assert.equal(review.nutritionNote, 'Aumentare i carboidrati nei giorni intensi', 'nota nutrizionale accanto alla decisione');

  /* ---- SEC-07 canali personali ---- */
  for (const [who, token] of [['nutrizionista', nutri], ['nutricoach', nutricoach]]) {
    const denied = await req('GET', '/api/channels', token);
    assert.equal(denied.status, 403, who + ' senza canale personale');
    assert.equal(denied.body.code, 'channels-role-required');
    is(who + ' non tocca contatto', await req('POST', '/api/channels/contact', token, { email: 'x@example.test', pref: { email: false } }), 403);
  }
  is('coach imposta proprio contatto', await req('POST', '/api/channels/contact', coach, { email: 'coach@example.test', pref: { email: false, telegram: false, whatsapp: false } }), 200);
  const adminChannels = is('admin legge propri canali', await req('GET', '/api/channels', admin), 200);
  assert.notEqual(adminChannels.contact.email, 'coach@example.test', 'admin non vede/modifica il contatto del coach');
  is('admin imposta proprio contatto', await req('POST', '/api/channels/contact', admin, { email: 'admin@example.test', pref: { email: false, telegram: false, whatsapp: false } }), 200);
  const coachChannels = is('coach rilegge canali', await req('GET', '/api/channels', coach), 200);
  assert.equal(coachChannels.contact.email, 'coach@example.test', 'contatto coach intatto dopo admin');
  is('atleta propri canali', await req('GET', '/api/channels', athlete), 200);

  /* ---- SEC-04 separazione spenta: staff allargato, atleta mai ---- */
  is('admin spegne separazione', await req('POST', '/api/admin/settings', admin, { separationOfDuties: false }), 200);
  is('atleta preset 403 (sep off)', await req('POST', '/api/nutrition/presets', athlete, { presets: {} }), 403);
  is('atleta menù 403 (sep off)', await req('POST', '/api/athlete/nutrition-menu', athlete, { athleteId: a.id, schemeId, scope: 'mese' }), 403);
  is('atleta modalità 403 (sep off)', await req('POST', '/api/athlete/nutrition-mode', athlete, { athleteId: a.id, mode: 'auto' }), 403);
  is('atleta fabbisogno 403 (sep off)', await req('POST', '/api/athlete/base', athlete, { athleteId: b.id, base: 2500 }), 403);
  is('coach preset ok (sep off, pilota)', await req('POST', '/api/nutrition/presets', coach, { presets: {} }), 200);
  is('atleta salute propria ok (sep off)', await req('POST', '/api/health/metrics', athlete, { athleteId: a.id, date: day, weight: 70.2 }), 200);
  is('admin riaccende separazione', await req('POST', '/api/admin/settings', admin, { separationOfDuties: true }), 200);
});
