'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const OD = require('../operational-day');
const seed = require('../data.js');

function fixture(log) {
  const foods = seed.DEFAULT_FOODS, schemes = seed.buildDefaultSchemes();
  const athlete = seed.buildDefaultAthletes()[0];
  athlete.foodLog = log;
  return OD.operationalDay({ athlete, schemes, foods, presets: {}, date: '2026-12-22' });
}

test('giorno operativo: data, carico, schema, obiettivo e origine', () => {
  const day = fixture([{ date: '2026-12-22', meal: 'Colazione', kcal: 1100, p: 40, c: 150, fat: 30 }]);
  assert.equal(day.available, true);
  assert.equal(day.weekdayIndex, 1); /* martedì */
  assert.equal(day.timezone, 'Europe/Rome');
  assert.equal(day.schemeName, 'Allenamento breve');
  assert.ok(day.targetKcal > 0);
  assert.equal(day.meals[0].state, 'consumato');
  assert.ok(day.meals.slice(1).every(m => m.state === 'rimanente'));
  assert.equal(day.loggedTotal.kcal, 1100);
  assert.match(day.origin.scheme, /schema/);
});

test('proposta: pasto in più alleggerisce i rimanenti in proporzione, con tetti', () => {
  const proposal = OD.remainingMealsProposal(fixture([
    { date: '2026-12-22', meal: 'Colazione', kcal: 1100, p: 40, c: 150, fat: 30 }
  ]));
  assert.equal(proposal.available, true);
  assert.ok(proposal.deviation > 300);
  assert.ok(proposal.applied < 0);
  assert.equal(proposal.partial, false);
  for (const meal of proposal.meals) {
    const cap = meal.kind === 'fueling' ? 0.15 : meal.kind === 'main' ? 0.25 : 0.35;
    assert.ok(Math.abs(meal.deltaKcal) <= Math.floor(meal.planned.kcal * cap) + 1, meal.name + ' tetto ' + cap);
    assert.ok(meal.proposed.kcal >= (meal.kind === 'main' ? 300 : 120), meal.name);
  }
  const pre = proposal.meals.find(m => m.name === 'Pre attività');
  assert.equal(pre.kind, 'fueling', 'il carburante della seduta è protetto');
  const pranzo = proposal.meals.find(m => m.name === 'Pranzo');
  const spuntino = proposal.meals.find(m => m.name === 'Spuntino');
  assert.ok(Math.abs(pranzo.deltaKcal) > Math.abs(spuntino.deltaKcal), 'il pasto più grande assorbe di più');
});

test('proposta: pasto saltato rinforza i rimanenti; scarto enorme resta parziale ed esplicito', () => {
  const skipped = OD.remainingMealsProposal(fixture([
    { date: '2026-12-22', meal: 'Pranzo', kcal: 900, p: 50, c: 110, fat: 25 }
  ]));
  assert.equal(skipped.available, true);
  assert.ok(skipped.deviation < 0, 'colazione e spuntino saltati contano come scarto');
  assert.ok(skipped.applied > 0);

  const huge = OD.remainingMealsProposal(fixture([
    { date: '2026-12-22', meal: 'Colazione', kcal: 2600, p: 80, c: 320, fat: 90 },
    { date: '2026-12-22', meal: 'Pranzo', kcal: 1800, p: 70, c: 220, fat: 60 }
  ]));
  assert.equal(huge.available, true);
  assert.equal(huge.partial, true);
  assert.ok(Math.abs(huge.residual) > 20);
  assert.match(huge.note, /restano fuori/);
});

test('proposta: niente diario, in linea, nessun pasto rimanente, nessun piano', () => {
  assert.equal(OD.remainingMealsProposal(fixture([])).available, false);
  const day = fixture([{ date: '2026-12-22', meal: 'Colazione', kcal: 721, p: 20, c: 150, fat: 7 }]);
  const inline = OD.remainingMealsProposal(day);
  assert.equal(inline.available, false);
  assert.match(inline.reason, /in linea/);
  const late = OD.remainingMealsProposal(fixture([
    { date: '2026-12-22', meal: 'Cena', kcal: 2000, p: 80, c: 220, fat: 70 }
  ]));
  assert.equal(late.available, false);
  assert.match(late.reason, /nessun pasto rimanente/);
  const athlete = seed.buildDefaultAthletes()[0];
  athlete.week = ['', '', '', '', '', '', ''];
  athlete.foodLog = [{ date: '2026-12-22', meal: 'Colazione', kcal: 1100 }];
  const noPlan = OD.operationalDay({ athlete, schemes: seed.buildDefaultSchemes(), foods: seed.DEFAULT_FOODS, presets: {}, date: '2026-12-22' });
  assert.equal(OD.remainingMealsProposal(noPlan).available, false);
});

test('HTTP pasti rimanenti: server ricalcola, conferma/rifiuto/annulla, isolamento', { timeout: 60000 }, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-remaining-')), pass = crypto.randomBytes(18).toString('hex');
  let child, base;
  async function stop() { if (child && child.exitCode === null && child.signalCode === null) { child.kill(); await once(child, 'exit'); } }
  t.after(async () => { await stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  let out = '';
  child = spawn(process.execPath, ['server.js'], { env: { PATH: process.env.PATH, PORT: '0', NODE_ENV: 'test', FC_DISABLE_JOBS: '1', DATA_DIR: dir, COACH_PASSWORD: pass, ADMIN_PASSWORD: pass }, stdio: ['ignore', 'pipe', 'ignore'] });
  child.stdout.on('data', b => out += b);
  for (let i = 0; i < 300; i++) {
    const m = out.match(/RESTORE_PORT=(\d+)/);
    if (m) { base = 'http://127.0.0.1:' + m[1]; if ((await fetch(base + '/readyz')).ok) break; }
    await new Promise(r => setTimeout(r, 100));
  }
  assert.ok(base, 'avvio QA');
  async function req(method, url, token, body) {
    const r = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json() };
  }
  async function login(user) { const r = await req('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200); return r.body.token; }
  const coach = await login('coach');
  const state = (await req('GET', '/api/state', coach)).body;
  const a = state.athletes[0], b = state.athletes[1];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  await req('POST', '/api/code', coach, { id: a.id, code: pass });
  await req('POST', '/api/code', coach, { id: b.id, code: pass });
  const athlete = await login(state.auth[a.id].user), second = await login(state.auth[b.id].user);
  /* Colazione abbondante dal diario vero: il PUT dello stato non sovrascrive
     i campi gestiti dal server, e la prova deve passare dalla rotta reale. */
  const rich = state.foods.slice().sort((x, y) => (y.kcal || 0) - (x.kcal || 0))[0];
  const logged = await req('POST', '/api/product/diary', athlete, { clientId: 'qa_remaining_big_01', date: today, foodId: rich.id, grams: 400, meal: 'Colazione' });
  assert.equal(logged.status, 200, JSON.stringify(logged.body));
  assert.ok(logged.body.foodLog.some(r => r.date === today && r.kcal > 1200), 'colazione sopra il piano');

  let r = await req('GET', '/api/product/operational-day', athlete);
  assert.equal(r.status, 200);
  assert.equal(r.body.day.date, today);
  assert.equal(r.body.proposal.available, true, JSON.stringify(r.body));
  assert.ok(r.body.proposal.deviation > 100);
  assert.equal((await req('GET', '/api/product/operational-day?athleteId=' + a.id, second)).status, 403);

  /* Numeri manomessi dal client: il server li ignora e ricalcola. */
  r = await req('POST', '/api/product/remaining-meals', athlete, { action: 'confirm', date: today, deviation: 1, applied: 1, meals: [] });
  assert.equal(r.status, 200);
  assert.equal(r.body.remainingAdjustments.length, 1);
  assert.equal(r.body.remainingAdjustments[0].status, 'confirmed');
  assert.ok(r.body.remainingAdjustments[0].deviation > 100, 'deviazione ricalcolata dal server');
  assert.ok(r.body.remainingAdjustments[0].meals.length > 0);
  assert.equal(r.body.operational.adjustment.status, 'confirmed');

  r = await req('POST', '/api/product/remaining-meals', athlete, { action: 'undo', date: today });
  assert.equal(r.status, 200);
  assert.equal(r.body.remainingAdjustments.length, 0);
  assert.equal((await req('POST', '/api/product/remaining-meals', athlete, { action: 'undo', date: today })).status, 404);

  r = await req('POST', '/api/product/remaining-meals', athlete, { action: 'reject', date: today });
  assert.equal(r.status, 200);
  assert.equal(r.body.remainingAdjustments[0].status, 'rejected');
  assert.equal((await req('POST', '/api/product/remaining-meals', athlete, { action: 'confirm', date: '2999-01-01' })).status, 400);
  assert.equal((await req('POST', '/api/product/remaining-meals', second, { action: 'confirm', date: today, athleteId: a.id })).status, 403);

  /* Cambio seduta di oggi: registrato dal server, proposta con fonte
     sessione, conferma dello staff per l'atleta. */
  const todayIndex = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const loads = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
  const currentLoad = a.dayLoad && loads.includes(a.dayLoad[todayIndex]) ? a.dayLoad[todayIndex] : null;
  const schemeLoad = state.schemes.find(x => x.id === a.week[todayIndex]);
  const fromLoad = currentLoad || (schemeLoad && schemeLoad.load) || 'moderato';
  const toLoad = fromLoad === 'riposo' ? 'gara' : 'riposo';
  r = await req('POST', '/api/athlete/training', athlete, { index: todayIndex, load: toLoad });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await req('GET', '/api/product/operational-day', athlete);
  assert.equal(r.status, 200);
  assert.ok(r.body.day.sessionChange, 'cambio seduta registrato');
  assert.equal(r.body.day.sessionChange.to, toLoad);
  assert.equal(r.body.proposal.available, true, JSON.stringify(r.body.proposal));
  assert.equal(r.body.proposal.source, 'sessione');
  r = await req('POST', '/api/product/remaining-meals', coach, { action: 'confirm', date: today, athleteId: a.id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.remainingAdjustments.slice(-1)[0].status, 'confirmed');
  assert.equal(r.body.remainingAdjustments.slice(-1)[0].by, 'coach');
  r = await req('GET', '/api/product/attention', coach);
  assert.equal(r.status, 200);
  assert.ok(JSON.stringify(r.body).includes('Seduta di oggi cambiata'), 'coda coach avvisata');
});

test('UI pasti rimanenti: scheda, azioni e modulo condiviso collegati', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.match(app, /function remainingMealsCard/);
  assert.match(app, /data-remaining-meals="confirm"/);
  assert.match(app, /data-remaining-meals="reject"/);
  assert.match(app, /data-remaining-meals="undo"/);
  assert.match(app, /\/api\/product\/remaining-meals/);
  assert.match(index, /operational-day\.js\?v=/);
  assert.match(sw, /'\/operational-day\.js'/);
});

test('taratura: soglia relativa all’obiettivo e tetti per tipo di pasto', () => {
  assert.equal(OD.thresholdKcal(1710), 100);
  assert.equal(OD.thresholdKcal(3705), 148);
  assert.equal(OD.mealKind({ name: 'Post attività', slot: 'Spuntino pomeriggio' }), 'fueling');
  assert.equal(OD.mealKind({ name: 'Cena', slot: 'Cena' }), 'main');
  assert.equal(OD.mealKind({ name: 'Spuntino', slot: 'Spuntino mattina' }), 'snack');
  /* Atleta grande, scarto 120: sotto la soglia del 4%, nessuna proposta. */
  const day = fixture([{ date: '2026-12-22', meal: 'Colazione', kcal: 841, p: 25, c: 170, fat: 10 }]);
  const proposal = OD.remainingMealsProposal(day);
  assert.equal(proposal.available, false);
  assert.equal(proposal.threshold, 148);
});

test('trigger cambio seduta: senza diario, obiettivo nuovo contro piano fissato', () => {
  const foods = seed.DEFAULT_FOODS, schemes = seed.buildDefaultSchemes();
  const athlete = seed.buildDefaultAthletes()[0];
  athlete.dayLoad = [null, 'riposo'];
  athlete.sessionChanges = [{ date: '2026-12-22', from: 'leggero', to: 'riposo', at: 1, by: 'atleta' }];
  athlete.foodLog = [];
  const day = OD.operationalDay({ athlete, schemes, foods, presets: {}, date: '2026-12-22' });
  assert.equal(day.load, 'riposo');
  assert.equal(day.schemeLoad, 'leggero');
  assert.ok(day.targetKcal < day.plannedTotal.kcal);
  const proposal = OD.remainingMealsProposal(day);
  assert.equal(proposal.available, true);
  assert.equal(proposal.source, 'sessione');
  assert.ok(proposal.applied < 0);
  assert.match(proposal.reason, /Seduta di oggi cambiata/);
  /* Con diario, scarto diario e divergenza piano si sommano senza doppioni. */
  athlete.foodLog = [{ date: '2026-12-22', meal: 'Colazione', kcal: 900, p: 30, c: 140, fat: 20 }];
  const withDiary = OD.remainingMealsProposal(OD.operationalDay({ athlete, schemes, foods, presets: {}, date: '2026-12-22' }));
  assert.equal(withDiary.deviation, withDiary.diaryDeviation + withDiary.planDeviation);
  assert.ok(withDiary.planDeviation > 300);
});

test('vista coach: scheda giorno operativo, storico e azioni staff', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const product = fs.readFileSync(path.join(__dirname, '..', 'product.js'), 'utf8');
  assert.match(app, /function operationalCoachCard/);
  assert.match(app, /Giorno operativo e pasti rimanenti/);
  assert.match(app, /Storico adattamenti/);
  assert.match(app, /Conferma per l’atleta/);
  assert.match(app, /operationalCoachCard\(a\)/);
  assert.match(product, /Seduta di oggi cambiata/);
  assert.match(product, /Pasti rimanenti adattati oggi/);
});
