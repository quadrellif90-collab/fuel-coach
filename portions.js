'use strict';

/* Porzioni a occhio: quanto pesa «un cucchiaio», «una tazza», «un palmo».
   L'atleta senza bilancia — a casa d'altri, al ristorante, in viaggio — sceglie
   l'unità e quante porzioni, e l'app dice i grammi con i macro che ne seguono.
   Sono **stime**, non pesi: cambiano con il piatto, il taglio e la mano, quindi
   l'interfaccia mostra sempre i grammi usati e la dose resta correggibile dopo.
   Il modulo non inventa niente: un alimento senza valori per 100 g non viene
   stimato, i grammi seguono i valori dichiarati (crudo o cotto, e la forma lo
   dice), e per pasta, riso e cereali si pesa a crudo.
   Logica pura: nessun accesso all'archivio, così `test/portions.test.js` la
   prova senza server. */

(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCPortions = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Nome dell'unità al singolare e al plurale: si legge «2 cucchiai», non
     «2 cucchiaio». Il peso non sta qui: lo stesso cucchiaio è 14 g di olio e
     20 g di yogurt, quindi vive nella forma dell'alimento. */
  const UNITS = [
    { id: 'cucchiaio', one: 'cucchiaio', many: 'cucchiai' },
    { id: 'cucchiaino', one: 'cucchiaino', many: 'cucchiaini' },
    { id: 'tazza', one: 'tazza', many: 'tazze' },
    { id: 'bicchiere', one: 'bicchiere', many: 'bicchieri' },
    { id: 'fetta', one: 'fetta', many: 'fette' },
    { id: 'palmo', one: 'palmo', many: 'palmi' },
    { id: 'pugno', one: 'pugno', many: 'pugni' },
    { id: 'manciata', one: 'manciata', many: 'manciate' },
    { id: 'porzione', one: 'porzione', many: 'porzioni' },
    { id: 'piatto', one: 'piatto', many: 'piatti' },
    { id: 'trancio', one: 'trancio', many: 'tranci' },
    { id: 'panino', one: 'panino', many: 'panini' },
    { id: 'quadretto', one: 'quadretto', many: 'quadretti' },
    { id: 'barretta', one: 'barretta', many: 'barrette' },
    { id: 'bustina', one: 'bustina', many: 'bustine' },
    { id: 'misurino', one: 'misurino', many: 'misurini' },
    { id: 'pallina', one: 'pallina', many: 'palline' },
    { id: 'coppetta', one: 'coppetta', many: 'coppette' },
    { id: 'unità', one: 'unità', many: 'unità' }
  ];

  /* Una forma raggruppa alimenti che si pesano allo stesso modo. I grammi sono
     una misura di cucina, non un simbolo: si arrotondano e si correggono. */
  const SHAPES = {
    liquido: {
      note: 'Un bicchiere sono 200 ml, una tazza 240 ml.',
      units: { cucchiaio: 15, cucchiaino: 5, bicchiere: 200, tazza: 240 }
    },
    olio: {
      note: 'Un cucchiaio raso d’olio sono 14 g.',
      units: { cucchiaio: 14, cucchiaino: 5 }
    },
    crema: {
      note: 'Un cucchiaio colmo: la densità cambia il peso di qualche grammo.',
      units: { cucchiaio: 20, cucchiaino: 7, tazza: 220 }
    },
    dolce: {
      note: 'Un quadretto di cioccolato fondente sono 10 g.',
      units: { barretta: 40, bustina: 35, quadretto: 10, cucchiaio: 20 }
    },
    spezia: {
      note: 'Un cucchiaino di spezia sono 3 g: la polvere pesa poco.',
      units: { cucchiaino: 3, cucchiaio: 8 }
    },
    cotto: {
      note: 'Valori per 100 g di prodotto già cotto.',
      units: { cucchiaio: 20, tazza: 200, piatto: 250 }
    },
    fresco: {
      note: 'Pasta fresca o ripiena: valori per 100 g di prodotto fresco.',
      units: { porzione: 200, piatto: 250 }
    },
    secco: {
      note: 'Valori per 100 g di prodotto crudo: pasta e riso raddoppiano cuocendo.',
      units: { cucchiaio: 12, tazza: 80, porzione: 80 }
    },
    pane: {
      note: 'Una fetta di pane comune sono 35 g.',
      units: { fetta: 35, trancio: 120, panino: 90 }
    },
    croccante: {
      note: 'Una manciata copre cracker, grissini e taralli.',
      units: { manciata: 30, porzione: 40 }
    },
    affettato: {
      note: 'Una fetta sottile: 18 g.',
      units: { fetta: 18, porzione: 50 }
    },
    formaggio: {
      note: 'Una fetta sottile; il cucchiaio è per il grattugiato.',
      units: { fetta: 30, cucchiaio: 15 }
    },
    carne: {
      note: 'Un palmo senza dita, spesso come il mignolo: circa 100 g.',
      units: { palmo: 100, porzione: 150 }
    },
    uovo: {
      note: 'Un uovo medio senza guscio sono 55 g.',
      units: { unità: 55 }
    },
    frutta: {
      note: 'Unità media: una mela o una banana piccola.',
      units: { unità: 150, pugno: 120, tazza: 150 }
    },
    verdura: {
      note: 'Un pugno di verdura cruda o cotta.',
      units: { pugno: 100, manciata: 30, porzione: 150 }
    },
    fruttasecca: {
      note: 'Una manciata chiusa di frutta secca.',
      units: { manciata: 30, cucchiaio: 12 }
    },
    gelato: {
      note: 'Una pallina sono 50 g.',
      units: { pallina: 50, coppetta: 100 }
    },
    misto: {
      note: 'Stima grossolana: correggila con la bilancia quando puoi.',
      units: { porzione: 100, misurino: 30, cucchiaio: 15 }
    }
  };

  /* Il nome decide prima della categoria: «latte» è un liquido anche quando il
     database esterno lo classifica fra i latticini. L'ordine conta: le parole
     più precise stanno davanti a quelle generiche. */
  const BY_NAME = [
    /* «Tonno sott'olio» è carne prima che olio: la parola «olio» da sola non
       basta, quindi carne viene prima e «olio» resta per l'olio da condimento. */
    ['carne', ['pollo', 'tacchino', 'manzo', 'vitello', 'maiale', 'coniglio', 'merluzzo', 'salmone',
      'tonno', 'orata', 'spigola', 'sgombro', 'acciughe', 'sarde', 'gamberi', 'calamari', 'cozze',
      'vongole', 'carne', 'pesce', 'seitan', 'tofu', 'chicken', 'beef', 'pork', 'salmon', 'tuna', 'fish']],
    ['olio', ['olio', 'oil']],
    ['uovo', ['uovo', 'uova', 'albume', 'egg']],
    ['spezia', ['cannella', 'rosmarino', 'origano', 'pepe', 'sale', 'spezia', 'curcuma', 'zafferano']],
    ['misto', ['integratore', 'proteico', 'maltodestrine']],
    ['affettato', ['prosciutto', 'bresaola', 'speck', 'mortadella', 'wurstel', 'salsiccia', 'salame', 'ham']],
    ['gelato', ['gelato', 'sorbetto', 'frozen yogurt']],
    ['dolce', ['cioccolata', 'cioccolato', 'barretta', 'gel', 'chocolate']],
    ['crema', ['yogurt', 'ricotta', 'miele', 'marmellata', 'panna', 'mascarpone', 'pesto', 'sugo',
      'salsa', 'stracchino', 'robiola', 'crescenza']],
    ['formaggio', ['parmigiano', 'grana', 'pecorino', 'provolone', 'mozzarella', 'formaggio', 'cacio', 'burro', 'cheese']],
    ['fruttasecca', ['mandorle', 'noci', 'nocciole', 'pistacchi', 'arachidi', 'anacardi', 'frutta secca',
      'nuts', 'almonds', 'walnuts']],
    ['liquido', ['latte', 'bevanda', 'bibita', 'succo', 'te', 'caffe', 'kefir', 'acqua', 'sportiva', 'energetica',
      'milk', 'juice', 'water', 'coffee']],
    ['fresco', ['ravioli', 'tortellini', 'gnocchi', 'lasagna', 'lasagne', 'cannelloni']],
    ['cotto', ['cotto', 'cotta', 'cotti', 'cotte', 'polenta', 'risotto', 'minestra', 'zuppa', 'cous cous', 'patate']],
    ['pane', ['pane', 'focaccia', 'pizza', 'panino', 'piadina', 'tramezzino', 'pandoro', 'panettone', 'colomba',
      'croissant', 'bread']],
    ['croccante', ['grissini', 'cracker', 'fette biscottate', 'taralli', 'gallette']]
  ];

  /* Le categorie dei database esterni arrivano in inglese e a volte con un
     prefisso («en:beverages»): la parola singola decide, non la frase intera. */
  const BY_CATEGORY = {
    carboidrati: 'secco',
    proteine: 'carne',
    latticini: 'formaggio',
    grassi: 'fruttasecca',
    frutta: 'frutta',
    verdura: 'verdura',
    energetici: 'misto',
    altro: 'misto',
    cereals: 'secco',
    bread: 'pane',
    cheese: 'formaggio',
    dairy: 'formaggio',
    meats: 'carne',
    fruits: 'frutta',
    vegetables: 'verdura',
    nuts: 'fruttasecca',
    beverages: 'liquido',
    drinks: 'liquido',
    waters: 'liquido'
  };

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : NaN;
  }

  /* Nome ridotto a parole separate: così «sott'olio» non diventa «olio» e un
     accento non decide se un alimento è liquido. */
  function normalize(text) {
    const raw = String(text == null ? '' : text)
      .toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
    return ' ' + raw + ' ';
  }

  function unitOf(id) {
    return UNITS.find(function (unit) { return unit.id === String(id || ''); }) || null;
  }

  /** Forma di un alimento: la parola più precisa fra nome e categoria.
   * @param {object} food alimento della libreria o di un database esterno
   * @returns {string} identificativo della forma, «misto» quando nulla si riconosce
   */
  function shapeOf(food) {
    const item = food && typeof food === 'object' ? food : {};
    const name = normalize(item.name);
    const found = BY_NAME.find(function (entry) {
      return entry[1].some(function (word) { return name.indexOf(' ' + word + ' ') >= 0; });
    });
    if (found) return found[0];
    const category = normalize(item.category || item.cat).trim();
    if (BY_CATEGORY[category]) return BY_CATEGORY[category];
    const words = category.split(' ').filter(Boolean);
    for (let i = 0; i < words.length; i += 1) {
      if (BY_CATEGORY[words[i]]) return BY_CATEGORY[words[i]];
    }
    return 'misto';
  }

  /** Unità che hanno senso per un alimento, con i grammi di una porzione.
   * @param {object} food alimento della libreria o di un database esterno
   * @returns {Array<object>} righe `{ id, label, grams }`, vuote se la forma è ignota
   */
  function unitsFor(food) {
    const shape = SHAPES[shapeOf(food)];
    if (!shape) return [];
    return Object.keys(shape.units).map(function (id) {
      const unit = unitOf(id);
      const grams = shape.units[id];
      return { id: id, grams: grams, label: '1 ' + (unit ? unit.one : id) + ' ≈ ' + grams + ' g' };
    });
  }

  /** Nome di una quantità: «1 cucchiaio», «2 cucchiai», «1,5 cucchiai».
   * @param {string} id identificativo dell'unità
   * @param {number} count quante porzioni
   * @returns {string} testo leggibile, vuoto se l'unità non esiste
   */
  function label(id, count) {
    const unit = unitOf(id);
    if (!unit) return '';
    const n = num(count);
    const many = Number.isFinite(n) && n !== 1;
    const text = Number.isFinite(n) ? String(n).replace('.', ',') : '1';
    return text + ' ' + (many ? unit.many : unit.one);
  }

  /* I grammi si arrotondano a 5 g sopra i 20: una stima al grammo sarebbe
     finta precisione, e un numero tondo si corregge a occhio. */
  function roundGrams(value) {
    const n = num(value);
    if (!(n > 0)) return 0;
    return n >= 20 ? Math.round(n / 5) * 5 : Math.max(1, Math.round(n));
  }

  function round1(value) {
    const n = num(value);
    return Number.isFinite(n) ? Math.round(n * 10) / 10 : 0;
  }

  /** Grammi e macro di una porzione a occhio.
   * @param {object} food alimento con i valori per 100 g
   * @param {string} unitId unità scelta, fra quelle di `unitsFor`
   * @param {number} count quante porzioni (0,5–20), una se tace
   * @returns {object} `{ ok, grams, kcal, p, c, fat, text, note }` oppure `{ error }`
   */
  function estimate(food, unitId, count) {
    if (!food || typeof food !== 'object') return { error: 'manca l’alimento da stimare' };
    const shapeId = shapeOf(food);
    const shape = SHAPES[shapeId];
    const perUnit = shape ? shape.units[String(unitId || '')] : 0;
    if (!(perUnit > 0)) {
      const names = unitsFor(food).map(function (row) { return row.id; });
      return { error: names.length ? 'unità non valida: scegli ' + names.join(', ') : 'alimento non riconosciuto: scrivi i grammi' };
    }
    const quantity = count === undefined || count === null || count === '' ? 1 : num(count);
    if (!(quantity > 0 && quantity <= 20)) return { error: 'la quantità va da 0,5 a 20 porzioni' };
    const per100 = num(food.kcal);
    if (!(per100 > 0 && per100 <= 900)) return { error: 'questo alimento non ha i valori per 100 g: scrivi i grammi' };
    const grams = roundGrams(perUnit * quantity);
    const factor = grams / 100;
    return {
      ok: true,
      shape: shapeId,
      unit: unitId,
      count: quantity,
      grams: grams,
      text: label(unitId, quantity) + ' ≈ ' + grams + ' g',
      kcal: Math.round(per100 * factor),
      p: round1((num(food.p) || 0) * factor),
      c: round1((num(food.c) || 0) * factor),
      fat: round1((num(food.fat) || 0) * factor),
      note: shape.note
    };
  }

  /** Valori per 100 g di una voce già registrata: serve a salvare un piatto.
   * @param {object} portion voce del diario con `grams` e i valori della dose
   * @returns {object} `{ ok, values: { kcal, p, c, fat } }` oppure `{ error }`
   */
  function per100(portion) {
    const row = portion && typeof portion === 'object' ? portion : {};
    const grams = num(row.grams);
    if (!(grams > 0 && grams <= 3000)) return { error: 'la porzione in grammi non è valida' };
    const calories = num(row.kcal);
    const p = Math.max(0, num(row.p) || 0);
    const c = Math.max(0, num(row.c) || 0);
    const fat = Math.max(0, num(row.fat) || 0);
    if (!(calories > 0) && !(p + c + fat > 0)) return { error: 'la voce non ha valori da cui stimare il piatto' };
    const factor = 100 / grams;
    const kcal = (Number.isFinite(calories) ? calories : 0) * factor;
    const macro = (p * 4 + c * 4 + fat * 9) * factor;
    let value = kcal > 0 ? kcal : macro;
    /* Calorie e macro che si scostano oltre un quarto non stanno insieme: i
       macro vincono, come nella proposta dell'assistente. */
    if (kcal > 0 && macro > 0 && Math.abs(kcal - macro) > Math.max(25, macro * 0.25)) value = macro;
    value = Math.min(900, Math.max(0, value));
    if (!(value > 0)) return { error: 'le calorie del piatto non sono coerenti con i macro' };
    return {
      ok: true,
      values: {
        kcal: Math.round(value),
        p: round1(p * factor),
        c: round1(c * factor),
        fat: round1(fat * factor)
      }
    };
  }

  return {
    UNITS: UNITS,
    SHAPES: SHAPES,
    unitOf: unitOf,
    shapeOf: shapeOf,
    unitsFor: unitsFor,
    label: label,
    normalize: normalize,
    roundGrams: roundGrams,
    estimate: estimate,
    per100: per100
  };
});
