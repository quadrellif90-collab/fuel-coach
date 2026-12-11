'use strict';

/* A4 · il criterio di chiusura numerico, da `audit/PLAN.md` §A4: «un giorno
   tipo, un mese applicato e un cambio di carico sono provati end-to-end, con i
   numeri ricalcolati a mano una volta».

   Come si ricalcolano a mano: gli alimenti della prova nascono con macro
   scelte perché il conteggio Atwater torni esatto — kcal = 4 × carboidrati +
   4 × proteine + 9 × grassi per 100 g. Poi tutto il resto è aritmetica da
   mano: 100 g del primo, 150 g del secondo, e il giorno tipo chiude a 600 kcal
   che tornano con 4·110 + 4·22 + 9·8. Il diario dell'atleta, che mangia esattamente
   quello che il piano dice, deve raccontare lo stesso giorno: se un numero
   diverge, la prova lo dice.

   End-to-end: il nutrizionista applica il menù al mese (sette giorni più il
   predefinito del carico), il coach cambia il carico di un giorno e la dieta
   segue il predefinito nuovo, l'atleta mangia. Nessuna credenziale è
   condivisa: le password nascono dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

/* Gli alimenti della prova: il conteggio Atwater torna esatto per costruzione. */
const FOOD_A = { id: 'f_qa_a', name: 'Cereale QA A', cat: 'Carboidrati', kcal: 165, p: 10, c: 20, fat: 5, scale: true };
const FOOD_B = { id: 'f_qa_b', name: 'Cereale QA B', cat: 'Carboidrati', kcal: 290, p: 8, c: 60, fat: 2, scale: true };
/* Il giorno tipo: 100 g del primo (Colazione), 150 g del secondo (Cena). */
const SCHEME_REST = {
  id: 's_qa_riposo', name: 'Giorno tipo QA', load: 'riposo',
  meals: [
    { name: 'Colazione', items: [{ foodId: 'f_qa_a', grams: 100 }] },
    { name: 'Cena', items: [{ foodId: 'f_qa_b', grams: 150 }] }
  ]
};
const SCHEME_RACE = {
  id: 's_qa_gara', name: 'Gara QA', load: 'gara',
  meals: [{ name: 'Colazione', items: [{ foodId: 'f_qa_a', grams: 200 }] }]
};
/* I numeri a mano, scritti qui una volta. */
const HAND = {
  a100: { kcal: 165, p: 10, c: 20, fat: 5 },
  b150: { kcal: 435, p: 12, c: 90, fat: 3 },
  day: { kcal: 600, p: 22, c: 110, fat: 8 }
};

test('HTTP: il giorno tipo chiude coi numeri a mano, il mese segue il carico', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-numbers-'));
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

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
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
    return { status: response.status, body: await response.json() };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 200));
    return answer.body;
  }

  await start();

  /* ---------------- la libreria della prova e i due schemi ---------------- */
  const admin = (await login('admin', adminPass)).token;
  is('la libreria degli alimenti entra', await request('PUT', '/api/state', admin, {
    collections: { foods: { upsert: [{ item: FOOD_A }, { item: FOOD_B }], remove: [] } }
  }), 200);
  is('i due schemi entrano', await request('PUT', '/api/state', admin, {
    collections: { schemes: { upsert: [{ item: SCHEME_REST }, { item: SCHEME_RACE }], remove: [] } }
  }), 200);

  /* Il ricalcolo a mano comincia dagli alimenti: il conteggio Atwater deve
     tornare sul dato che la prova stessa ha scritto. */
  assert.equal(4 * FOOD_A.c + 4 * FOOD_A.p + 9 * FOOD_A.fat, FOOD_A.kcal, 'l’alimento A chiude con 4/4/9');
  assert.equal(4 * FOOD_B.c + 4 * FOOD_B.p + 9 * FOOD_B.fat, FOOD_B.kcal, 'l’alimento B chiude con 4/4/9');

  /* ---------------- l’atleta entra ---------------- */
  const state = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = state.athletes[0].id;
  const athleteUser = state.auth[athleteId].user;
  const given = is('l’amministratore genera la password dell’atleta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  const athlete = (await login(athleteUser, given.temporaryPassword)).token;

  /* ---------------- il mese applicato dal nutrizionista ---------------- */
  const menuMonth = is('il menù ideale si applica al mese',
    await request('POST', '/api/athlete/nutrition-menu', admin, {
      athleteId, schemeId: SCHEME_REST.id, scope: 'mese'
    }), 200);
  assert.equal(menuMonth.mode, 'auto', 'il mese mette la dieta in automatico');
  for (let day = 0; day < 7; day += 1) {
    assert.equal(menuMonth.week[day].schemeId, SCHEME_REST.id, 'il giorno ' + day + ' porta il menù del mese');
  }
  assert.equal(menuMonth.presets.riposo, SCHEME_REST.id, 'il mese diventa il predefinito del suo carico');

  /* Il predefinito del carico di gara: è quello a cui la dieta passerà quando
     il coach alza il carico. */
  is('il predefinito del carico di gara entra', await request('POST', '/api/nutrition/presets', admin, {
    presets: Object.assign({}, menuMonth.presets, { gara: SCHEME_RACE.id })
  }), 200);

  /* ---------------- il coach cambia il carico, la dieta segue ---------------- */
  const coach = (await login('coach', coachPass)).token;
  const changed = is('il coach alza il carico del giovedì a gara',
    await request('POST', '/api/athlete/training', coach, {
      athleteId, index: 3, load: 'gara'
    }), 200);
  assert.equal(changed.significant, true, 'il cambio è rilevante per l’alimentazione');
  assert.equal(changed.schemeBefore, SCHEME_REST.id, 'prima c’era il giorno tipo');
  assert.equal(changed.schemeAfter, SCHEME_RACE.id, 'dopo c’è il predefinito del carico di gara');
  const planAfter = is('il piano rilegge la settimana effettiva',
    await request('GET', '/api/athlete/plan?athleteId=' + athleteId, admin), 200);
  assert.equal(planAfter.week[3].schemeId, SCHEME_RACE.id, 'il giovedì segue il carico di gara');
  assert.equal(planAfter.week[0].schemeId, SCHEME_REST.id, 'gli altri giorni restano al giorno tipo');

  /* ---------------- il giorno tipo, mangiato dal diario ---------------- */
  const day = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
  const logA = is('l’atleta mangia la colazione del piano',
    await request('POST', '/api/food-log', athlete, {
      foodId: FOOD_A.id, grams: 100, meal: 'Colazione', date: day
    }), 200);
  assert.equal(logA.entry.kcal, HAND.a100.kcal, '100 g di A → ' + HAND.a100.kcal + ' kcal, ricalcolate a mano');
  assert.equal(logA.entry.p, HAND.a100.p, 'le proteine tornano');
  assert.equal(logA.entry.c, HAND.a100.c, 'i carboidrati tornano');
  assert.equal(logA.entry.fat, HAND.a100.fat, 'i grassi tornano');
  const logB = is('l’atleta mangia la cena del piano',
    await request('POST', '/api/food-log', athlete, {
      foodId: FOOD_B.id, grams: 150, meal: 'Cena', date: day
    }), 200);
  assert.equal(logB.entry.kcal, HAND.b150.kcal, '150 g di B → ' + HAND.b150.kcal + ' kcal, ricalcolate a mano');

  /* Il giorno tipo si chiude: il diario e il piano raccontano lo stesso numero. */
  const diary = is('l’atleta rilegge il proprio diario',
    await request('GET', '/api/food-log?date=' + day, athlete), 200);
  const totals = diary.logs.reduce(function (sum, entry) {
    return { kcal: sum.kcal + entry.kcal, p: sum.p + entry.p, c: sum.c + entry.c, fat: sum.fat + entry.fat };
  }, { kcal: 0, p: 0, c: 0, fat: 0 });
  assert.equal(Math.round(totals.kcal), HAND.day.kcal, 'il diario chiude a ' + HAND.day.kcal + ' kcal');
  assert.equal(Math.round(totals.p * 10) / 10, HAND.day.p, 'le proteine del giorno tornano');
  assert.equal(Math.round(totals.c * 10) / 10, HAND.day.c, 'i carboidrati del giorno tornano');
  assert.equal(Math.round(totals.fat * 10) / 10, HAND.day.fat, 'i grassi del giorno tornano');
  /* Il ricalcolo a mano, con i coefficienti Atwater, sui totali: */
  const handKcal = Math.round(4 * totals.c + 4 * totals.p + 9 * totals.fat);
  assert.equal(handKcal, HAND.day.kcal, '4·110 + 4·22 + 9·8 = ' + handKcal + ': il giorno chiude');
});
