'use strict';

/* Confronto di due settimane del piano alimentare: nella scheda Piano si
   sceglie una settimana passata (una versione registrata in `planHistory`)
   e la si vede affiancata a quella corrente; per ogni giorno e pasto gli
   alimenti aggiunti, tolti o cambiati. Il confronto è in sola lettura, non
   cambia il piano e senza una settimana passata dice che non c’è niente da
   confrontare. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching.js');

const FOODS = [
  { id: 'f_avena', name: 'Avena' },
  { id: 'f_latte', name: 'Latte' },
  { id: 'f_pane', name: 'Pane' },
  { id: 'f_pasta', name: 'Pasta' },
  { id: 'f_riso', name: 'Riso' },
  { id: 'f_mela', name: 'Mela' }
];

function item(id, foodId, grams) { return { id: id, foodId: foodId, grams: grams, alts: [] }; }
function meal(id, name, items) { return { id: id, name: name, items: items }; }
function day(id, name, meals) { return { id: id, name: name, load: 'moderato', adj: 0, rule: '', meals: meals }; }
function planOf(week, overrides) { return { week: week, foods: FOODS, overrides: overrides || {} }; }

test('il confronto dice per ogni giorno e pasto gli alimenti aggiunti, tolti o cambiati', function () {
  const past = planOf([
    day('s_breve', 'Allenamento breve', [
      meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 80), item('i_latte', 'f_latte', 300)]),
      meal('m_cena', 'Cena', [item('i_riso', 'f_riso', 100)])
    ]),
    day('s_riposo', 'Riposo', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 60)])]),
    null,
    day('s_lungo', 'Allenamento lungo', [meal('m_pranzo', 'Pranzo', [item('i_pasta', 'f_pasta', 120), item('i_pane', 'f_pane', 60)])])
  ]);
  const current = planOf([
    day('s_breve', 'Allenamento breve', [
      meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 100), item('i_latte', 'f_latte', 300), item('i_pane', 'f_pane', 50)]),
      meal('m_cena', 'Cena', [item('i_pasta', 'f_pasta', 100)])
    ]),
    day('s_riposo', 'Riposo', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 60)])]),
    day('s_riposo', 'Riposo', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 60)])]),
    day('s_lungo', 'Allenamento lungo', [meal('m_pranzo', 'Pranzo', [item('i_pasta', 'f_pasta', 120), item('i_pane', 'f_pane', 60)])])
  ]);
  const beforePast = JSON.stringify(past);
  const beforeCurrent = JSON.stringify(current);
  const diff = C.weekCompare(current, past);
  assert.equal(JSON.stringify(past), beforePast, 'il confronto non cambia la settimana passata');
  assert.equal(JSON.stringify(current), beforeCurrent, 'il confronto non cambia la settimana corrente');
  assert.equal(diff.same, false);
  assert.equal(diff.days.length, 7, 'sette giorni, da lunedì a domenica');
  assert.equal(diff.count, 5, 'quattro differenze lunedì e una martedì');

  const monday = diff.days[0];
  assert.equal(monday.same, false);
  assert.equal(monday.beforeScheme, 'Allenamento breve');
  assert.equal(monday.afterScheme, 'Allenamento breve');
  assert.deepEqual(monday.meals.map((m) => m.name), ['Colazione', 'Cena'], 'i pasti nell’ordine della settimana passata');
  const breakfast = monday.meals[0].changes;
  assert.deepEqual(breakfast.map((c) => c.action + ':' + c.food), ['changed:Avena', 'added:Pane'], 'il latte uguale non entra');
  assert.equal(breakfast[0].before, 80);
  assert.equal(breakfast[0].after, 100);
  assert.equal(breakfast[1].after, 50);
  const dinner = monday.meals[1].changes;
  assert.deepEqual(dinner.map((c) => c.action + ':' + c.food), ['removed:Riso', 'added:Pasta'], 'un alimento diverso è tolto e uno aggiunto');
  assert.equal(dinner[0].before, 100);
  assert.equal(dinner[1].after, 100);

  assert.equal(diff.days[1].same, true, 'martedì è uguale');
  assert.equal(diff.days[1].meals.length, 0);
  const wednesday = diff.days[2];
  assert.equal(wednesday.same, false);
  assert.equal(wednesday.beforeScheme, '', 'prima era giorno libero');
  assert.equal(wednesday.afterScheme, 'Riposo');
  assert.deepEqual(wednesday.meals[0].changes.map((c) => c.action + ':' + c.food), ['added:Avena']);
  assert.equal(diff.days[3].same, true, 'giovedì è uguale');
  assert.equal(diff.days[4].same, true, 'venerdì è libero in entrambe');
});

test('la sostituzione registrata vince sullo schema e i giorni tolti portano via gli alimenti', function () {
  const past = planOf([
    day('s_breve', 'Allenamento breve', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 80)])])
  ]);
  const current = planOf([
    day('s_breve', 'Allenamento breve', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 80)])])
  ], { 's_breve|m_col|i_avena': { foodId: 'f_pane', grams: 70 } });
  const diff = C.weekCompare(current, past);
  const changes = diff.days[0].meals[0].changes;
  assert.deepEqual(changes.map((c) => c.action + ':' + c.food), ['removed:Avena', 'added:Pane'], 'la sostituzione cambia l’alimento del pasto');
  assert.equal(changes[1].after, 70);

  const withoutMonday = planOf([]);
  const removed = C.weekCompare(withoutMonday, past);
  assert.equal(removed.days[0].afterScheme, '', 'lunedì è diventato giorno libero');
  assert.deepEqual(removed.days[0].meals[0].changes.map((c) => c.action + ':' + c.food), ['removed:Avena']);
});

test('due settimane uguali si dicono senza differenze e senza piani non si inventa niente', function () {
  const week = planOf([day('s_riposo', 'Riposo', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 80)])])]);
  const same = C.weekCompare(week, week);
  assert.equal(same.same, true);
  assert.equal(same.count, 0);
  assert.equal(same.days.length, 7);
  assert.ok(same.days.every((d) => d.same && d.meals.length === 0));
  const empty = C.weekCompare(null, null);
  assert.equal(empty.same, true);
  assert.equal(empty.count, 0);
  assert.equal(empty.days.length, 7);
});

test('le settimane passate sono le versioni registrate, dalla più recente, senza voci senza settimana', function () {
  const week = planOf([day('s_riposo', 'Riposo', [meal('m_col', 'Colazione', [item('i_avena', 'f_avena', 80)])])]);
  const a = {
    planHistory: [
      { id: 'p1', version: 1, createdAt: 100, reason: 'Prima settimana', plan: week },
      { id: 'rotta', version: 2, createdAt: 200, reason: 'Senza settimana', plan: {} },
      { id: 'p3', version: 3, createdAt: 300, reason: 'Più leggera', plan: week }
    ]
  };
  const past = C.pastWeeks(a);
  assert.deepEqual(past.map((row) => row.id), ['p3', 'p1'], 'dalla più recente, senza la versione senza settimana');
  assert.equal(past[0].version, 3);
  assert.equal(past[0].reason, 'Più leggera');
  assert.equal(past[0].createdAt, 300);
  assert.deepEqual(C.pastWeeks(null), []);
  assert.deepEqual(C.pastWeeks({}), []);
  assert.deepEqual(C.pastWeeks({ planHistory: [{ id: 'x', plan: null }] }), []);
});

test('nella scheda Piano si sceglie la settimana passata e il confronto è in sola lettura', function () {
  const extras = fs.readFileSync(path.join(__dirname, '..', 'extras.js'), 'utf8');
  const coaching = fs.readFileSync(path.join(__dirname, '..', 'coaching.js'), 'utf8');
  assert.match(coaching, /function pastWeeks\(a\)/, 'mancano le settimane passate');
  assert.match(coaching, /function weekCompare\(current, past\)/, 'manca il confronto fra le settimane');
  assert.match(coaching, /pastWeeks: pastWeeks, weekCompare: weekCompare/, 'il confronto non è esportato');
  const piano = extras.slice(extras.indexOf('function tabPiano('), extras.indexOf('function tabDiario('));
  assert.match(piano, /weekCompareCard\(a\)/, 'la scheda Piano non porta il confronto');
  assert.match(extras, /function weekCompareCard\(a\)/, 'manca il riquadro del confronto');
  assert.match(extras, /<h2>Confronta con una settimana passata<\/h2>/, 'manca il titolo del confronto');
  assert.match(extras, /<span>Settimana passata da confrontare<\/span>/, 'manca la scelta della settimana passata');
  assert.match(extras, /<select class="input" id="xCompareWeek">/, 'manca la tendina delle settimane passate');
  assert.match(extras, /Nessuna settimana passata registrata: niente da confrontare\./, 'senza settimana passata non lo dice');
  assert.match(extras, /C\.weekCompare\(C\.planSnapshot\(state\(\), a\), pastWeek\.plan\)/, 'il confronto non usa le due settimane');
  assert.match(extras, /Senza differenze: /, 'una settimana uguale non si dice senza differenze');
  assert.match(extras, />Tolto<\/span>/, 'gli alimenti tolti non si segnano');
  assert.match(extras, />Aggiunto<\/span>/, 'gli alimenti aggiunti non si segnano');
  assert.match(extras, />Cambiato<\/span>/, 'gli alimenti cambiati non si segnano');
  assert.match(extras, /Settimana passata<\/span>/, 'manca la colonna della settimana passata');
  assert.match(extras, /Settimana corrente<\/span>/, 'manca la colonna della settimana corrente');
  assert.match(extras, /id="xCompareResult" aria-live="polite"/, 'il risultato del confronto non si annuncia');
  assert.match(extras, /id !== 'xCompareWeek'/, 'la scelta non guarda la tendina');
  assert.match(extras, /host\.innerHTML = weekCompareHtml\(a, past\)/, 'la scelta non ridisegna il risultato');
  assert.match(extras, /addEventListener\('change', onCompareChange\)/, 'la scelta non è ascoltata');
  const start = extras.indexOf('function weekCompareCard(a)');
  const end = extras.indexOf('\n  }', start);
  const body = extras.slice(start, end);
  assert.doesNotMatch(body, /api\(|fetch\(|X\.save|POST|PUT|PATCH|DELETE/, 'il confronto non scrive nel piano');
});
