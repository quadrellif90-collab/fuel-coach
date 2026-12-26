'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching');
const { commit, handle } = require('../routes/coaching');
const seed = require('../data');
const today = '2026-11-29';
const state = () => ({ foods: structuredClone(seed.DEFAULT_FOODS), schemes: seed.buildDefaultSchemes(), athletes: seed.buildDefaultAthletes(), notifications: [] });

test('prove: zero fastidi è diverso da nessuna valutazione; limiti e date reali', () => {
  const base = { sport: 'ciclismo', duration: 90, carbsPerHour: 70, date: today };
  assert.equal(C.cleanFuel(base, today).value.symptoms, null);
  assert.equal(C.cleanFuel({ ...base, symptoms: 0 }, today).value.symptoms, 0);
  for (const patch of [{ duration: 0 }, { carbsPerHour: 201 }, { symptoms: -1 }, { fluidPerHour: 9999 }, { date: '2026-02-30' }, { date: '2026-11-30' }, { sport: 'non valido' }]) assert.ok(C.cleanFuel({ ...base, ...patch }, today).error);
});
test('richieste: motivo chiuso e data limitata, altro richiede una spiegazione', () => {
  assert.ok(C.cleanRequest({ reason: 'altro' }, today).error);
  assert.ok(C.cleanRequest({ reason: 'bad' }, today).error);
  assert.ok(C.cleanRequest({ reason: 'lavoro', date: '2027-02-01' }, today).error);
  assert.equal(C.cleanRequest({ reason: 'viaggio' }, today).value.date, today);
});
test('nota settimanale: settimana al lunedì, massimo 500 caratteri e vuoto per toglierla', () => {
  assert.equal(C.weekStart('2026-12-23'), '2026-12-21');
  assert.equal(C.weekStart('2026-12-21'), '2026-12-21');
  assert.equal(C.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(C.weekStart('2026-02-30'), '');
  assert.equal(C.cleanWeekNote({ week: '2026-12-23', text: '  Nota  ' }, today).value.week, '2026-12-21');
  assert.equal(C.cleanWeekNote({ week: '2026-12-23', text: '  Nota  ' }, today).value.text, 'Nota');
  assert.equal(C.cleanWeekNote({ week: '2026-12-21', text: '   ' }, today).value.text, '');
  assert.equal(C.cleanWeekNote({ week: '2026-12-21', text: 'x'.repeat(500) }, today).value.text.length, 500);
  assert.ok(C.cleanWeekNote({ week: '2026-12-21', text: 'x'.repeat(501) }, today).error);
  assert.ok(C.cleanWeekNote({ week: 'non-valida', text: 'x' }, today).error);
  assert.ok(C.cleanWeekNote({ text: 'x' }, today).value.week, 'senza settimana si usa oggi');
});
test('la completezza non confonde assenza di dati, dati vecchi e fastidio zero', () => {
  const a = { foodLog: [{ date: today }, { date: today }], activities: [{ date: '2020-01-01' }], metrics: [], fuelTrials: [{ date: today, duration: 90, symptoms: null }] };
  const result = C.confidence(a, today);
  assert.equal(result[0].count, 1);
  assert.equal(result[1].count, 0);
  assert.equal(result[2].enough, false);
  assert.equal(result[3].count, 0);
  a.fuelTrials[0].symptoms = 0;
  assert.equal(C.confidence(a, today)[3].count, 1);
});
test('anteprima segnala dati mancanti e alimenti eliminati senza scrivere lo stato', () => {
  const s = state(), a = s.athletes[0];
  const before = JSON.stringify(s);
  assert.equal(C.readiness(s, a).find(r => r.label.includes('benvenuto')).ok, false);
  assert.equal(JSON.stringify(s), before);
  a.coachingIntro = 'Benvenuto';
  assert.ok(C.readiness(s, a).every(r => r.ok));
  s.foods = [];
  assert.equal(C.readiness(s, a)[3].ok, false);
});
test('snapshot conserva alimenti, alternative e override anche dopo cambi successivi', () => {
  const s = state(), a = s.athletes[0];
  const p = C.planSnapshot(s, a);
  const saved = JSON.stringify(p);
  a.base += 200;
  s.foods[0].name = 'Modificato';
  s.schemes[0].meals[0].items[0].grams = 999;
  assert.equal(JSON.stringify(p), saved);
  assert.notEqual(C.canonical(C.planSnapshot(s, a)), C.canonical(p));
  assert.ok(p.week.some(d => d && d.meals.some(m => m.items.some(i => i.alts.length))));
});
test('salvataggio fallito ripristina campi e timestamp senza cancellare altre modifiche', async () => {
  const a = { fuelTrials: [{ id: 'old' }] }, s = { updatedAt: 5 };
  assert.equal(await commit({ state: s, save: async () => false }, a, { fuelTrials: [{ id: 'new' }] }), false);
  assert.deepEqual(a.fuelTrials, [{ id: 'old' }]);
  assert.equal(s.updatedAt, 5);
});

function context(role, path, method, body = {}, ready = true) {
  const s = state();
  const ctx = { role, pathname: path, req: { method }, params: new URLSearchParams(), selfId: s.athletes[0].id, isStaff: role === 'coach' || role === 'admin', ready, today, state: s, athlete: id => s.athletes.find(a => a.id === id), body: async () => body, save: async () => true, audit() {}, notify: () => null, json: (_, status, data) => { ctx.response = { status, data }; return true; } };
  return ctx;
}
test('permessi: atleta isolato e nessuna versione/risposta/intro scrivibile da atleta', async () => {
  for (const path of ['/plan-versions', '/intro', '/requests']) {
    const ctx = context('atleta', '/api/coaching' + path, path === '/requests' ? 'PATCH' : 'POST');
    await handle(ctx); assert.equal(ctx.response.status, 403);
  }
  const foreign = context('atleta', '/api/coaching', 'GET');
  foreign.params.set('athleteId', foreign.state.athletes[1].id);
  await handle(foreign); assert.equal(foreign.response.status, 403);
});
test('nota settimanale: la scrive il coach, resta per atleta e non tocca piano, diario o check-in', async () => {
  const coach = context('coach', '/api/coaching/week-note', 'POST');
  coach.identity = 'coach';
  const a = coach.state.athletes[0];
  const before = { week: JSON.stringify(a.week), foodLog: JSON.stringify(a.foodLog), log: JSON.stringify(a.log) };
  coach.body = async () => ({ athleteId: a.id, week: '2026-12-23', text: '  Tieni alta l’idratazione  ' });
  await handle(coach);
  assert.equal(coach.response.status, 200);
  assert.equal(a.weeklyCoachNotes.length, 1);
  assert.equal(a.weeklyCoachNotes[0].week, '2026-12-21');
  assert.equal(a.weeklyCoachNotes[0].text, 'Tieni alta l’idratazione');
  assert.equal(a.weeklyCoachNotes[0].by, 'coach');
  assert.equal(JSON.stringify(a.week), before.week);
  assert.equal(JSON.stringify(a.foodLog), before.foodLog);
  assert.equal(JSON.stringify(a.log), before.log);

  coach.body = async () => ({ athleteId: a.id, week: '2026-12-21', text: 'Aggiornata' });
  await handle(coach);
  assert.equal(coach.response.status, 200);
  assert.equal(a.weeklyCoachNotes.length, 1, 'la stessa settimana si modifica, non si duplica');
  assert.equal(a.weeklyCoachNotes[0].text, 'Aggiornata');

  coach.body = async () => ({ athleteId: a.id, week: '2026-12-21', text: '   ' });
  await handle(coach);
  assert.equal(coach.response.status, 200);
  assert.equal(a.weeklyCoachNotes.length, 0, 'nota vuota = tolta');

  coach.body = async () => ({ athleteId: a.id, week: '2026-12-21', text: 'x'.repeat(501) });
  await handle(coach);
  assert.equal(coach.response.status, 400);
  assert.equal(a.weeklyCoachNotes.length, 0);

  const athlete = context('atleta', '/api/coaching/week-note', 'POST', { athleteId: a.id, week: '2026-12-21', text: 'forged' });
  await handle(athlete);
  assert.equal(athlete.response.status, 403);
  const nutri = context('nutrizionista', '/api/coaching/week-note', 'POST', { athleteId: a.id, week: '2026-12-21', text: 'forged' });
  nutri.isStaff = true;
  await handle(nutri);
  assert.equal(nutri.response.status, 403);
  const nutricoach = context('nutricoach', '/api/coaching/week-note', 'POST', { athleteId: a.id, week: '2026-12-21', text: 'Nota nutricoach' });
  nutricoach.isStaff = true;
  await handle(nutricoach);
  assert.equal(nutricoach.response.status, 200);

  a.weeklyCoachNotes = [{ week: '2026-12-21', text: 'Solo per Rita' }];
  const own = context('atleta', '/api/coaching', 'GET');
  own.state.athletes[0].weeklyCoachNotes = [{ week: '2026-12-21', text: 'Solo per Rita' }];
  await handle(own);
  assert.equal(own.response.status, 200);
  assert.equal(own.response.data.weeklyCoachNotes[0].text, 'Solo per Rita');
  const foreign = context('atleta', '/api/coaching', 'GET');
  foreign.params.set('athleteId', foreign.state.athletes[1].id);
  await handle(foreign);
  assert.equal(foreign.response.status, 403);
});
test('versioni richiedono piano corrispondente, motivazione, sequenza e copie indipendenti', async () => {
  const ctx = context('coach', '/api/coaching/plan-versions', 'POST');
  const a = ctx.state.athletes[0];
  let payload = { athleteId: a.id, reason: 'Prima settimana', plan: C.planSnapshot(ctx.state, a) };
  ctx.body = async () => payload;
  await handle(ctx); assert.equal(ctx.response.status, 200); assert.equal(a.planHistory[0].version, 1);
  await handle(ctx); assert.equal(ctx.response.status, 409);
  a.base += 100;
  await handle(ctx); assert.equal(ctx.response.status, 409, 'bozza vecchia rifiutata');
  payload = { ...payload, reason: 'Più energia per il carico', plan: C.planSnapshot(ctx.state, a) };
  await handle(ctx); assert.equal(ctx.response.status, 200); assert.equal(a.planHistory[1].version, 2);
  assert.notEqual(a.planHistory[0].plan.base, a.planHistory[1].plan.base);
});
test('richieste duplicate rifiutate, risposte non vuote e impossibile gestire due volte', async () => {
  const ctx = context('atleta', '/api/coaching/requests', 'POST', { reason: 'viaggio' });
  await handle(ctx); assert.equal(ctx.response.status, 200);
  await handle(ctx); assert.equal(ctx.response.status, 409);
  const a = ctx.state.athletes[0];
  ctx.role = 'coach'; ctx.isStaff = true; ctx.req.method = 'PATCH';
  ctx.body = async () => ({ athleteId: a.id, id: a.planRequests[0].id, reply: 'Usa l’alternativa concordata' });
  await handle(ctx); assert.equal(ctx.response.status, 200);
  await handle(ctx); assert.equal(ctx.response.status, 409);
});

test('fotografia normalizzata uguale tra archivio legacy e browser', () => {
  const s = state(), a = s.athletes[0];
  const raw = C.planSnapshot(s, a);
  const browser = { ...a, goal: 'performance', macroMode: 'auto', week: (a.week || []).concat(Array(7).fill(null)).slice(0, 7) };
  assert.equal(C.canonical(C.planSnapshot(s, browser)), C.canonical(raw));
});
test('GET del percorso non scrive e non include credenziali', async () => {
  const ctx = context('atleta', '/api/coaching', 'GET');
  ctx.state.athletes[0].integrations = { example: { sealedAccess: 'must-stay-on-server' } };
  const original = JSON.stringify(ctx.state);
  await handle(ctx);
  assert.equal(ctx.response.status, 200);
  assert.equal(JSON.stringify(ctx.state), original);
  assert.equal(JSON.stringify(ctx.response.data).includes('must-stay-on-server'), false);
});
test('versioni limitate a 20 senza riusare numeri di versione', async () => {
  const ctx = context('coach', '/api/coaching/plan-versions', 'POST');
  const a = ctx.state.athletes[0];
  for (let i = 0; i < 22; i++) {
    a.base += 10;
    ctx.body = async () => ({ athleteId: a.id, reason: 'Aggiornamento ' + i, plan: C.planSnapshot(ctx.state, a) });
    await handle(ctx);
    assert.equal(ctx.response.status, 200);
  }
  assert.equal(a.planHistory.length, 20);
  assert.equal(a.planHistory[0].version, 3);
  assert.equal(a.planHistory[19].version, 22);
});

test('normalizzazione conserva lo sport valido invece di creare falsi conflitti', () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const source = fs.readFileSync(require.resolve('../app'), 'utf8');
  const line = source.split('\n').find(row => row.includes("indexOf(a.primarySport)"));
  for (const sport of ['ciclismo', 'corsa', 'entrambi', 'invalid']) {
    const context = { a: { primarySport: sport } };
    vm.runInNewContext(line, context);
    assert.equal(context.a.primarySport, sport === 'invalid' ? 'entrambi' : sport);
  }
});
