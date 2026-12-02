'use strict';

/* I piatti personali: quelli che l'atleta salva una volta (ristorante, casa
   d'altri) e riusa invece di riscriverli. Le regole sono quelle pure di
   `product.js`; la rotta e l'interfaccia si controllano sul testo, perché il
   server qui non gira. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../product.js');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

test('un piatto si salva con nome, porzione e valori per 100 g', function () {
  const dish = P.cleanDish({ name: '  Pizza   margherita ', grams: 300, kcal: 270, p: 11, c: 35, fat: 10, unit: 'trancio' });
  assert.equal(dish.error, undefined);
  assert.equal(dish.value.name, 'Pizza margherita');
  assert.equal(dish.value.cat, 'I miei piatti');
  assert.equal(dish.value.grams, 300);
  assert.equal(dish.value.kcal, 270);
  assert.equal(dish.value.unit, 'trancio');
  assert.equal(dish.value.source, 'atleta');
  assert.equal(dish.value.verified, false);
});

test('senza nome, porzione o valori il piatto non si salva', function () {
  assert.match(P.cleanDish({}).error, /nome del piatto/);
  assert.match(P.cleanDish({ name: 'Piadina', grams: 0, kcal: 300 }).error, /da 1 a 3000 g/);
  assert.match(P.cleanDish({ name: 'Piadina', grams: 100 }).error, /devono essere numeri/);
  assert.match(P.cleanDish({ name: 'Piadina', grams: 100, kcal: 0 }).error, /calorie o i macro/);
  assert.match(P.cleanDish({ name: 'Piadina', grams: 100, kcal: 300, p: 120 }).error, /da 0 a 100/);
});

test('le calorie incoerenti con i macro si ricalcolano 4/4/9', function () {
  const fixed = P.cleanDish({ name: 'Piatto del ristorante', grams: 250, kcal: 200, p: 10, c: 20, fat: 20 });
  assert.equal(fixed.value.kcal, 300, '10·4 + 20·4 + 20·9');
  const honest = P.cleanDish({ name: 'Piatto del ristorante', grams: 250, kcal: 255, p: 10, c: 20, fat: 15 });
  assert.equal(honest.value.kcal, 255, 'le calorie coerenti con i macro restano');
  const piatto = P.cleanDish({ name: 'Piatto del ristorante', grams: 250, kcal: 320, p: 0, c: 0, fat: 0 });
  assert.equal(piatto.error, undefined, 'un piatto con solo calorie resta salvabile');
  assert.equal(piatto.value.kcal, 320);
});

test('la rotta, l’archivio e l’interfaccia usano il piatto salvato', function () {
  const routes = read('routes/product.js');
  assert.match(routes, /'\/api\/product\/dish'&&method==='POST'/, 'manca il salvataggio del piatto');
  assert.match(routes, /'\/api\/product\/dish'&&method==='DELETE'/, 'manca l’eliminazione del piatto');
  assert.match(routes, /P\.cleanDish\(body\)/, 'la rotta non valida con le regole pure');
  assert.match(routes, /myDishes:/, 'il piatto salvato non torna al client');
  assert.match(read('product.js'), /cleanDish:cleanDish/, 'cleanDish non è esportata');
  assert.match(read('migrations.js'), /a\.myDishes = \[\]/, 'un archivio esistente non riceve l’elenco vuoto');
  const extras = read('extras.js');
  assert.match(extras, /data-x-dish-save/, 'manca il pulsante «Salva nei miei piatti»');
  assert.match(extras, /FCPortions\.per100/, 'la porzione registrata non diventa valori per 100 g');
  assert.match(extras, /personalFoods\(query\)/, 'i piatti personali non entrano nella ricerca');
  assert.match(extras, /data-x-dish-del/, 'un piatto salvato non si può eliminare');
});


test('la porzione con cui il piatto è salvato diventa la dose proposta', function () {
  /* Senza questa riga l'unità e i grammi salvati sarebbero dati morti: il
     piatto tornerebbe nella ricerca con le unità generiche e 100 g. */
  const extras = read('extras.js');
  assert.match(extras, /porzione salvata/, 'la porzione salvata non si offre nella ricerca');
  assert.match(extras, /unitSelect\.value === 'salvata'/, 'la porzione salvata non si usa al momento di aggiungere');
  assert.match(extras, /Number\(food\.portion\.grams\) \* parts/, 'il numero di porzioni non moltiplica la dose salvata');
});

test('HTTP: il piatto si salva, lo stesso nome aggiorna, e gli altri atleti non lo vedono', { timeout: 60000 }, async (t) => {
  const os = require('node:os');
  const crypto = require('node:crypto');
  const { spawn } = require('node:child_process');
  const { once } = require('node:events');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-dish-'));
  const pass = crypto.randomBytes(18).toString('hex');
  let child = null;
  let base = '';
  async function stop() {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function start() {
    let out = '';
    child = spawn(process.execPath, ['server.js'], {
      env: {
        PATH: process.env.PATH, PORT: '0', NODE_ENV: 'test', FC_DISABLE_JOBS: '1',
        DATA_DIR: dir, COACH_PASSWORD: pass, ADMIN_PASSWORD: pass
      },
      stdio: ['ignore', 'pipe', 'ignore']
    });
    child.stdout.on('data', (buffer) => { out += buffer; });
    for (let i = 0; i < 300; i += 1) {
      const found = out.match(/RESTORE_PORT=(\d+)/);
      if (found) {
        base = 'http://127.0.0.1:' + found[1];
        if ((await fetch(base + '/readyz')).ok) return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error('server non avviato');
  }
  async function req(method, url, token, body) {
    const r = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: r.status, body: await r.json() };
  }
  async function login(user) {
    const r = await req('POST', '/api/login', '', { user, pass });
    assert.equal(r.status, 200);
    return r.body.token;
  }
  await start();
  const coach = await login('coach');
  const state = (await req('GET', '/api/state', coach)).body;
  const first = state.athletes[0];
  const second = state.athletes[1];
  await req('POST', '/api/code', coach, { id: first.id, code: pass });
  await req('POST', '/api/code', coach, { id: second.id, code: pass });
  const athlete = await login(state.auth[first.id].user);
  const other = await login(state.auth[second.id].user);
  const dish = { name: 'Pizza margherita', grams: 300, kcal: 270, p: 11, c: 35, fat: 10, unit: 'trancio' };
  let r = await req('POST', '/api/product/dish', athlete, dish);
  assert.equal(r.status, 200);
  assert.equal(r.body.myDishes.length, 1);
  assert.equal(r.body.myDishes[0].name, 'Pizza margherita');
  const id = r.body.myDishes[0].id;
  /* Lo stesso nome aggiorna il piatto invece di duplicarlo. */
  r = await req('POST', '/api/product/dish', athlete, { ...dish, kcal: 260 });
  assert.equal(r.status, 200);
  assert.equal(r.body.myDishes.length, 1);
  assert.equal(r.body.myDishes[0].id, id);
  /* Il piatto è dell'atleta: un altro atleta non lo vede e il coach non ne
     scrive uno al posto suo. */
  assert.equal((await req('GET', '/api/product', other)).body.myDishes.length, 0);
  assert.equal((await req('POST', '/api/product/dish', coach, { athleteId: first.id, ...dish })).status, 403);
  r = await req('DELETE', '/api/product/dish', athlete, { id });
  assert.equal(r.status, 200);
  assert.equal(r.body.myDishes.length, 0);
  assert.equal((await req('DELETE', '/api/product/dish', athlete, { id })).status, 404);
});
