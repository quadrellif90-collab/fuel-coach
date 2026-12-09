'use strict';
/* Regola del prodotto: il nutrizionista decide la dieta per ogni carico, il coach
   decide l'allenamento, l'atleta cambia il proprio allenamento e la dieta segue i
   predefiniti. Qui si prova la regola, senza server. */
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../nutrition.js');

const schemes = [
  { id: 's_riposo', name: 'Riposo', load: 'riposo', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }, { foodId: 'f2', grams: 50 }] }] },
  { id: 's_leggero', name: 'Leggero', load: 'leggero', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 150 }] }] },
  { id: 's_intenso', name: 'Intenso', load: 'intenso', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 200 }, { foodId: 'f3', grams: 80 }] }] },
  { id: 's_gara', name: 'Gara', load: 'gara', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 250 }] }] }
];
const foods = [
  { id: 'f1', name: 'Pasta', category: 'Cereali', unit: 'g' },
  { id: 'f2', name: 'Petto di pollo', category: 'Carne', unit: 'g' },
  { id: 'f3', name: 'Gel', category: 'Integratori', unit: 'g' }
];

function athlete(extra) {
  return Object.assign({
    id: 'a1',
    name: 'Anna',
    week: ['s_riposo', 's_leggero', 's_intenso', '', '', '', 's_gara'],
    nutritionMode: 'auto'
  }, extra || {});
}

test('in automatico la dieta di ogni giorno segue il carico secondo i predefiniti', function () {
  const presets = N.normalizePresets({ riposo: 's_riposo', leggero: 's_leggero', moderato: 's_leggero', intenso: 's_intenso', molto: 's_gara', gara: 's_gara' }, schemes);
  const who = athlete({ dayLoad: ['riposo', 'leggero', 'intenso', 'intenso', 'moderato', 'gara', 'gara'] });
  const week = N.effectiveWeek(who, schemes, presets);
  assert.deepEqual(week, ['s_riposo', 's_leggero', 's_intenso', 's_intenso', 's_leggero', 's_gara', 's_gara']);
});

test('in manuale la dieta resta quella fissata dal nutrizionista', function () {
  const presets = N.normalizePresets({ intenso: 's_intenso' }, schemes);
  const who = athlete({ nutritionMode: 'manuale', dayLoad: ['intenso', 'intenso', 'intenso', 'intenso', 'intenso', 'intenso', 'intenso'] });
  const week = N.effectiveWeek(who, schemes, presets);
  assert.deepEqual(week, who.week, 'il carico non deve cambiare la dieta in manuale');
});

test('un predefinito verso uno schema che non esiste più viene ignorato', function () {
  const presets = N.normalizePresets({ intenso: 's_sparito', gara: 's_gara' }, schemes);
  assert.equal(presets.intenso, '', 'lo schema sparito non resta nel predefinito');
  assert.equal(presets.gara, 's_gara');
  /* Con il carico «intenso» e nessun predefinito valido resta la settimana già
     assegnata: non si svuota la dieta di nessuno. */
  const who = athlete({ dayLoad: ['intenso', 'intenso', 'intenso', 'intenso', 'intenso', 'intenso', 'intenso'] });
  const week = N.effectiveWeek(who, schemes, presets);
  assert.deepEqual(week.slice(0, 2), [who.week[0], who.week[1]]);
  /* Con il carico «gara» il predefinito valido si applica a tutti i giorni. */
  const race = athlete({ dayLoad: ['gara', 'gara', 'gara', 'gara', 'gara', 'gara', 'gara'] });
  assert.deepEqual(N.effectiveWeek(race, schemes, presets).slice(0, 2), ['s_gara', 's_gara']);
});

test('cambiare il carico dice se è cambiato e se è rilevante per la dieta', function () {
  const presets = N.normalizePresets({ riposo: 's_riposo', leggero: 's_leggero', intenso: 's_intenso' }, schemes);
  const who = athlete({ dayLoad: ['riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo'] });
  const same = N.changeLoad(who, schemes, presets, { index: 0, load: 'riposo' });
  assert.equal(same.changed, false);
  const up = N.changeLoad(who, schemes, presets, { index: 0, load: 'intenso' });
  assert.equal(up.changed, true);
  assert.equal(up.significant, true, 'la dieta cambia: lo schema passa da riposo a intenso');
  assert.equal(up.schemeBefore, 's_riposo');
  assert.equal(up.schemeAfter, 's_intenso');
  assert.equal(up.loads[0], 'intenso');
});

test('cambiare il carico in manuale è rilevante ma non tocca la dieta', function () {
  const presets = N.normalizePresets({ riposo: 's_riposo', intenso: 's_intenso' }, schemes);
  const who = athlete({ nutritionMode: 'manuale', dayLoad: ['riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo'] });
  const result = N.changeLoad(who, schemes, presets, { index: 3, load: 'intenso' });
  assert.equal(result.changed, true);
  assert.equal(result.significant, true, 'l\'allenamento è cambiato: va detto a tutti');
  assert.equal(result.week[3], who.week[3], 'la dieta in manuale non si muove');
});

test('un giorno o un carico non validi sono rifiutati', function () {
  assert.ok(N.changeLoad(athlete(), schemes, {}, { index: 9, load: 'riposo' }).error);
  assert.ok(N.changeLoad(athlete(), schemes, {}, { index: 0, load: 'maratona' }).error);
});

test('il menù si applica a un giorno, alla settimana o al mese', function () {
  const who = athlete({ week: ['', '', '', '', '', '', ''], nutritionMode: 'auto' });
  const day = N.applyMenu(who, schemes, {}, { schemeId: 's_intenso', scope: 'giorno', day: 3 });
  assert.equal(day.week[3], 's_intenso');
  assert.equal(day.week[0], '', 'gli altri giorni non si toccano');
  assert.equal(day.mode, 'manuale', 'la dieta scelta a mano non segue più il carico da sola');
  assert.equal(day.presetChanged, false, 'un giorno non cambia i predefiniti');

  const week = N.applyMenu(who, schemes, {}, { schemeId: 's_leggero', scope: 'settimana' });
  assert.deepEqual(week.week, ['s_leggero', 's_leggero', 's_leggero', 's_leggero', 's_leggero', 's_leggero', 's_leggero']);
  assert.equal(week.mode, 'manuale');

  /* Il mese è la settimana più il predefinito del carico: da lì la dieta segue
     le indicazioni dell'allenamento anche nei giorni che verranno. */
  const month = N.applyMenu(who, schemes, { riposo: 's_riposo' }, { schemeId: 's_gara', scope: 'mese' });
  assert.equal(month.presets.gara, 's_gara');
  assert.equal(month.presets.riposo, 's_riposo', 'gli altri predefiniti restano');
  assert.equal(month.presetChanged, true);
  assert.equal(month.mode, 'auto');
  assert.deepEqual(month.week, ['s_gara', 's_gara', 's_gara', 's_gara', 's_gara', 's_gara', 's_gara']);
});

test('un menù da applicare deve esistere, e il mese vuole il carico', function () {
  const who = athlete();
  assert.ok(N.applyMenu(who, schemes, {}, { schemeId: 's_sparito', scope: 'giorno', day: 1 }).error);
  assert.ok(N.applyMenu(who, schemes, {}, { schemeId: 's_intenso', scope: 'anno' }).error);
  assert.ok(N.applyMenu(who, schemes, {}, { schemeId: 's_intenso', scope: 'giorno', day: 9 }).error);
  /* Uno schema senza carico non può valere per il mese: non si saprebbe quando
     riapplicarlo, e resterebbe appeso a un carico inventato. */
  const noLoad = [{ id: 's_libero', name: 'Libero', meals: [] }];
  assert.ok(N.applyMenu(who, noLoad, {}, { schemeId: 's_libero', scope: 'mese' }).error);
});


test('la lista della spesa somma le grammature della settimana effettiva', function () {
  const presets = N.normalizePresets({ riposo: 's_riposo', leggero: 's_leggero', intenso: 's_intenso', gara: 's_gara' }, schemes);
  const who = athlete({ dayLoad: ['riposo', 'leggero', 'intenso', 'intenso', 'leggero', 'gara', 'gara'] });
  const list = N.shoppingList(who, schemes, foods, { presets: presets });
  assert.equal(list.days, 7, 'sette giorni con uno schema');
  const pasta = list.items.find(function (i) { return i.foodId === 'f1'; });
  /* 100 (riposo) + 150 (leggero) + 200 + 200 (intenso) + 150 (leggero) + 250 + 250 (gara) */
  assert.equal(pasta.grams, 1300);
  const chicken = list.items.find(function (i) { return i.foodId === 'f2'; });
  assert.equal(chicken.grams, 50, 'solo il giorno di riposo lo prevede');
  const gel = list.items.find(function (i) { return i.foodId === 'f3'; });
  assert.equal(gel.grams, 160, 'due giorni intensi da 80 g');
  assert.ok(list.groups.Cereali && list.groups.Cereali.length === 1, 'la lista è divisa per reparto');
});

test('un alimento non più in libreria non si inventa: si segnala', function () {
  const who = athlete({ week: ['s_riposo', '', '', '', '', '', ''] });
  const list = N.shoppingList(who, schemes, [{ id: 'f1', name: 'Pasta', category: 'Cereali' }], {});
  assert.deepEqual(list.unknown, ['f2'], 'il pollo non c\'è in libreria');
  assert.ok(list.items.some(function (i) { return i.foodId === 'f1'; }));
});

test('la lista vuota dice perché è vuota', function () {
  const list = N.shoppingList(athlete({ week: ['', '', '', '', '', '', ''] }), schemes, foods, {});
  assert.equal(list.items.length, 0);
  assert.equal(list.days, 0);
  assert.match(N.shoppingText(list), /nessun giorno di piano/i);
});

test('la lista si copia come testo, per reparto', function () {
  const who = athlete({ week: ['s_riposo', '', '', '', '', '', ''] });
  const list = N.shoppingList(who, schemes, foods, {});
  const text = N.shoppingText(list);
  assert.match(text, /CEREALI/);
  assert.match(text, /Pasta — 100 g/);
  assert.match(text, /CARNE/);
});


test('la lista della spesa divide per reparto anche gli alimenti della libreria locale (cat)', function () {
  const catalogue = [
    { id: 'f1', name: 'Pasta', cat: 'Cereali', unit: 'g' },
    { id: 'f2', name: 'Petto di pollo', cat: 'Carne', unit: 'g' },
    { id: 'f3', name: 'Yogurt', category: 'Latticini', unit: 'g' }
  ];
  const who = athlete({
    week: ['s_misto', null, null, null, null, null, null],
    nutritionMode: 'manuale',
    dayLoad: ['riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo', 'riposo']
  });
  const schemes = [{
    id: 's_misto',
    name: 'Misto',
    load: 'moderato',
    meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }, { foodId: 'f2', grams: 100 }, { foodId: 'f3', grams: 100 }] }]
  }];
  const found = N.shoppingList(who, schemes, catalogue, { presets: {} });
  assert.deepEqual(Object.keys(found.groups).sort(), ['Carne', 'Cereali', 'Latticini'], 'un reparto per categoria, non tutto sotto Altro');
});
