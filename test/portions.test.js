'use strict';

/* Porzioni a occhio: la stima si prova senza browser e senza server.
   Le regole provate qui sono quelle del modulo: l'unità deve avere senso per
   l'alimento (niente tazze di pane, niente cucchiai di tonno sott'olio), i grammi
   si arrotondano, e un alimento senza valori per 100 g non viene stimato. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../portions.js');
const library = require('../data.js');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

function food(name, cat, kcal, p, c, fat) {
  return { id: 'prova', name: name, cat: cat, kcal: kcal, p: p, c: c, fat: fat };
}

test('la forma segue il nome prima della categoria: contano crudo, cotto e sott’olio', function () {
  /* Il tonno è «sott'olio» ma non si mangia a cucchiai: senza questa regola
     l'app avrebbe proposto un cucchiaio di tonno invece di un palmo. */
  assert.equal(P.shapeOf({ name: 'Tonno sott’olio sgocciolato', cat: 'Proteine' }), 'carne');
  assert.equal(P.shapeOf({ name: 'Latte di soia', cat: 'Latticini' }), 'liquido');
  assert.equal(P.shapeOf({ name: 'Pasta di semola', cat: 'Carboidrati' }), 'secco');
  assert.equal(P.shapeOf({ name: 'Cous cous cotto', cat: 'Carboidrati' }), 'cotto');
  assert.equal(P.shapeOf({ name: 'Cannella in polvere', cat: 'Altro' }), 'spezia');
  assert.equal(P.shapeOf({ name: 'Mozzarella', cat: 'Latticini' }), 'formaggio');
  assert.equal(P.shapeOf({ name: 'Yogurt greco 0%', cat: 'Latticini' }), 'crema');
  assert.equal(P.shapeOf({ name: 'Mela', cat: 'Frutta' }), 'frutta');
  assert.equal(P.shapeOf({ name: 'Zucchine', cat: 'Verdura' }), 'verdura');
  assert.equal(P.shapeOf({ name: 'Mistero', cat: '' }), 'misto');
});

test('le unità proposte hanno senso per l’alimento', function () {
  const pane = P.unitsFor(food('Pane integrale', 'Carboidrati', 243, 9, 41, 3.5));
  const ids = pane.map(function (row) { return row.id; });
  assert.ok(ids.indexOf('fetta') >= 0, 'una fetta di pane deve esserci');
  assert.ok(ids.indexOf('tazza') < 0, 'una tazza di pane non è una porzione');
  assert.equal(pane.find(function (row) { return row.id === 'fetta'; }).grams, 35);
  assert.match(pane.find(function (row) { return row.id === 'fetta'; }).label, /^1 fetta ≈ 35 g$/);
  const pasta = P.unitsFor(food('Pasta di semola', 'Carboidrati', 353, 11, 71, 1.5));
  assert.deepEqual(pasta.map(function (row) { return row.id; }), ['cucchiaio', 'tazza', 'porzione']);
});

test('grammi, calorie e macro di una porzione a occhio', function () {
  const olio = P.estimate(food('Olio extravergine d’oliva', 'Grassi', 899, 0, 0, 100), 'cucchiaio', 1);
  assert.equal(olio.ok, true);
  assert.equal(olio.grams, 14);
  assert.equal(olio.kcal, 126);
  assert.equal(olio.fat, 14);
  assert.equal(olio.text, '1 cucchiaio ≈ 14 g');
  assert.match(olio.note, /cucchiaio raso/);

  const latte = P.estimate(food('Latte parz. scremato', 'Latticini', 46, 3.3, 4.9, 1.5), 'bicchiere', 1);
  assert.equal(latte.grams, 200, 'un bicchiere sono 200 ml');
  assert.equal(latte.kcal, 92);
  assert.equal(latte.p, 6.6);
  assert.equal(latte.fat, 3);

  const pasta = P.estimate(food('Pasta di semola', 'Carboidrati', 353, 11, 71, 1.5), 'porzione', 1);
  assert.equal(pasta.grams, 80, 'la pasta si pesa a crudo: una porzione sono 80 g');
  assert.equal(pasta.kcal, 282);

  const cous = P.estimate(food('Cous cous cotto', 'Carboidrati', 112, 3.8, 23, 0.2), 'piatto', 1);
  assert.equal(cous.grams, 250, 'un piatto di prodotto cotto sono 250 g');
  assert.equal(cous.kcal, 280);

  const pane = P.estimate(food('Pane integrale', 'Carboidrati', 243, 9, 41, 3.5), 'fetta', 1);
  assert.equal(pane.grams, 35);
  assert.equal(pane.kcal, 85);
});

test('mezza porzione e due porzioni si arrotondano a 5 g', function () {
  const olio = food('Olio extravergine d’oliva', 'Grassi', 899, 0, 0, 100);
  const half = P.estimate(olio, 'cucchiaio', 0.5);
  assert.equal(half.grams, 7, 'mezzo cucchiaio sono 7 g');
  assert.equal(half.kcal, 63);
  const due = P.estimate(food('Yogurt greco 0%', 'Latticini', 57, 10, 3.6, 0.4), 'cucchiaio', 2);
  assert.equal(due.grams, 40);
  assert.equal(due.text, '2 cucchiai ≈ 40 g');
  assert.equal(P.roundGrams(18), 18);
  assert.equal(P.roundGrams(83), 85);
});

test('i nomi delle unità sono in italiano, con il plurale giusto', function () {
  assert.equal(P.label('cucchiaio', 1), '1 cucchiaio');
  assert.equal(P.label('cucchiaio', 2), '2 cucchiai');
  assert.equal(P.label('cucchiaio', 1.5), '1,5 cucchiai');
  assert.equal(P.label('unità', 1), '1 unità');
  assert.equal(P.label('tazza', 3), '3 tazze');
  assert.equal(P.label('sconosciuta', 1), '');
});

test('i dati che non hanno senso si rifiutano, non si stimano', function () {
  const pasta = food('Pasta di semola', 'Carboidrati', 353, 11, 71, 1.5);
  assert.match(P.estimate(pasta, 'palmo', 1).error, /unità non valida/);
  assert.match(P.estimate(pasta, 'cucchiaio', 0).error, /da 0,5 a 20 porzioni/);
  assert.match(P.estimate(pasta, 'cucchiaio', 21).error, /da 0,5 a 20 porzioni/);
  /* Un alimento esterno senza valori per 100 g non produce calorie finte. */
  const senza = P.estimate({ id: 'x', name: 'Piatto del ristorante', cat: 'Altro' }, 'porzione', 1);
  assert.match(senza.error, /non ha i valori per 100 g/);
  assert.match(P.estimate(null, 'cucchiaio', 1).error, /manca l’alimento/);
});

test('ogni alimento della libreria ha un’unità plausibile', function () {
  /* La libreria è quella che l'atleta vede davvero: se un alimento proponesse
     una tazza da 500 g o nessuna unità, la stima sarebbe una bugia comoda. */
  const foods = library.DEFAULT_FOODS;
  assert.ok(foods.length > 30, 'libreria troppo piccola per il controllo: ' + foods.length);
  const unknown = [];
  foods.forEach(function (item) {
    const units = P.unitsFor(item);
    if (!units.length) { unknown.push(item.name + ': nessuna unità'); return; }
    units.forEach(function (unit) {
      if (!P.unitOf(unit.id)) unknown.push(item.name + ': unità «' + unit.id + '» sconosciuta');
      if (!(unit.grams >= 3 && unit.grams <= 400)) unknown.push(item.name + ': ' + unit.grams + ' g per ' + unit.id);
    });
  });
  assert.deepEqual(unknown, [], unknown.join('; '));
});

test('gli alimenti della libreria cadono nella forma giusta', function () {
  /* Un identificativo per reparto: se la forma sbaglia, la stima sbaglia di
     molto (una tazza di pasta secca sono 80 g, non 240). */
  const byId = {};
  library.DEFAULT_FOODS.forEach(function (item) { byId[item.id] = item; });
  const expected = {
    f_pasta: 'secco',
    f_riso: 'secco',
    f_couscous: 'cotto',
    f_pane: 'pane',
    f_grissini: 'croccante',
    f_latte: 'liquido',
    f_yogurt: 'crema',
    f_parmigiano: 'formaggio',
    f_pollo: 'carne',
    f_uova: 'uovo',
    f_mandorle: 'fruttasecca',
    f_mela: 'frutta',
    f_zucchine: 'verdura',
    f_olio: 'olio',
    f_cioccolata: 'dolce'
  };
  Object.keys(expected).forEach(function (id) {
    assert.ok(byId[id], 'alimento assente dalla libreria: ' + id);
    assert.equal(P.shapeOf(byId[id]), expected[id], id + ' (' + byId[id].name + ')');
  });
});

test('i valori per 100 g di una voce registrata salvano il piatto', function () {
  const latte = P.per100({ grams: 200, kcal: 92, p: 6.6, c: 9.8, fat: 3 });
  assert.equal(latte.ok, true);
  assert.equal(latte.values.kcal, 46);
  assert.equal(latte.values.p, 3.3);
  assert.equal(latte.values.fat, 1.5);
  const olio = P.per100({ grams: 14, kcal: 126, p: 0, c: 0, fat: 14 });
  assert.equal(olio.values.kcal, 900, '14 g di olio per 100 g sono 900 kcal');
  /* Calorie incoerenti con i macro non restano: i macro vincono (4/4/9). */
  const finto = P.per100({ grams: 100, kcal: 200, p: 0, c: 0, fat: 30 });
  assert.equal(finto.values.kcal, 270);
  assert.match(P.per100({ grams: 0, kcal: 100 }).error, /grammi/);
  assert.match(P.per100({ grams: 100 }).error, /valori/);
  /* La ricerca dei piatti salvati usa la stessa forma senza accenti. */
  assert.equal(P.normalize('Tè (100 ml)'), ' te 100 ml ');
});

test('l’interfaccia usa la stima e la carica prima di extras.js', function () {
  const extras = read('extras.js');
  assert.match(extras, /data-x-portion-unit/, 'manca la scelta della porzione nel diario');
  assert.match(extras, /FCPortions\.estimate/, 'l’interfaccia non chiama la stima');
  const html = read('index.html');
  assert.ok(html.includes('portions.js?v='), 'index.html non carica portions.js');
  assert.ok(html.indexOf('portions.js') < html.indexOf('src="extras.js'),
    'portions.js deve arrivare prima di extras.js');
  assert.ok(read('sw.js').includes("'/portions.js'"), 'portions.js non è precaricato dal service worker');
  assert.ok(read('server.js').includes("'/portions.js':"), 'il server non serve portions.js');
});
