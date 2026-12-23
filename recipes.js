/* Fuel Coach — ricette pronte, calcolo dei macro e generazione da un pasto.

   Un catalogo di ricette già pronte (porzioni, grammature e procedimento) che
   gli atleti possono scalare sui propri fabbisogni e il coach può assegnare;
   il generatore compone una ricetta partendo dagli alimenti di un pasto.
   Serve al server (require), al browser (window.FCRecipes) e ai test. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory(require('./data.js'));
  } else {
    root.FCRecipes = factory(null);
  }
})(typeof self !== 'undefined' ? self : this, function (data) {
  'use strict';

  var MEALS = ['Colazione', 'Spuntino', 'Pranzo', 'Merenda', 'Cena', 'Durante', 'Post attività'];
  var SEED_MARKER = 1;

  function round1(v) { return Math.round((Number(v) || 0) * 10) / 10; }
  function roundGrams(g) {
    var value = Number(g) || 0;
    if (value >= 100) return Math.round(value / 5) * 5;
    if (value >= 20) return Math.round(value);
    return Math.max(1, Math.round(value));
  }
  function foodMap(foods) {
    var map = {};
    (Array.isArray(foods) ? foods : []).forEach(function (f) { if (f && f.id) map[f.id] = f; });
    return map;
  }

  /* Valori per 100 g di un ingrediente: dalla libreria oppure dal prodotto
     esterno che porta già i propri macro (campi `per` = grammi di riferimento). */
  function per100(ing, byId) {
    if (!ing) return null;
    var food = byId ? byId[ing.foodId] : null;
    var source = food || ing;
    var base = food ? 100 : (Number(ing.per) > 0 ? Number(ing.per) : 100);
    var kcal = source.kcal;
    var p = source.p;
    var c = source.c;
    var fat = source.fat;
    if (![kcal, p, c, fat].some(function (v) { return v != null && v !== ''; })) return null;
    return {
      name: food ? food.name : String(ing.name || 'Alimento'),
      kcal: (Number(kcal) || 0) * 100 / base,
      p: (Number(p) || 0) * 100 / base,
      c: (Number(c) || 0) * 100 / base,
      fat: (Number(fat) || 0) * 100 / base
    };
  }

  function computeMacros(recipe, foods) {
    var byId = foodMap(foods);
    var total = { kcal: 0, p: 0, c: 0, fat: 0 };
    ((recipe && recipe.ingredients) || []).forEach(function (ing) {
      var ref = per100(ing, byId);
      if (!ref) return;
      var k = (Number(ing.grams) || 0) / 100;
      total.kcal += ref.kcal * k;
      total.p += ref.p * k;
      total.c += ref.c * k;
      total.fat += ref.fat * k;
    });
    var servings = Math.max(1, Number(recipe && recipe.servings) || 1);
    return {
      kcal: Math.round(total.kcal),
      p: round1(total.p),
      c: round1(total.c),
      fat: round1(total.fat),
      perServing: {
        kcal: Math.round(total.kcal / servings),
        p: round1(total.p / servings),
        c: round1(total.c / servings),
        fat: round1(total.fat / servings)
      }
    };
  }

  /* Scala gli ingredienti di un fattore (porzioni o adattamento ai macro). */
  function scale(recipe, factor) {
    var k = Math.max(0.2, Math.min(6, Number(factor) || 1));
    var copy = Object.assign({}, recipe, {
      ingredients: ((recipe && recipe.ingredients) || []).map(function (ing) {
        return Object.assign({}, ing, { grams: roundGrams((Number(ing.grams) || 0) * k) });
      })
    });
    return copy;
  }

  /* Fattore che porta la ricetta verso un obiettivo (kcal o carboidrati per porzione). */
  function factorFor(recipe, foods, target, unit) {
    var useCarbs = unit === 'c';
    var macros = computeMacros(recipe, foods);
    var per = macros.perServing;
    var have = useCarbs ? per.c : per.kcal;
    if (!have || !target) return 1;
    return Math.max(0.2, Math.min(6, Number(target) / have));
  }

  /* Ingredienti di una ricetta con i grammi scalati, per il server che salva
     un'assegnazione al singolo atleta. */
  function scaledIngredients(recipe, factor) {
    return scale(recipe, factor).ingredients;
  }

  /* ---------------- generatore da un pasto ---------------- */

  var CARB_WORDS = ['pasta', 'riso', 'pane', 'patate', 'farro', 'orzo', 'quinoa', 'polenta', 'avena', 'muesli', 'cous', 'pizza', 'focaccia', 'gnocchi', 'piadina'];
  var FAT_WORDS = ['olio', 'burro', 'mandorle', 'noci', 'nocciole', 'avocado', 'semi', 'pesto', 'mascarpone', 'panna'];

  function isCarbish(name) {
    var n = String(name || '').toLowerCase();
    return CARB_WORDS.some(function (w) { return n.indexOf(w) >= 0; });
  }
  function isFatty(name) {
    var n = String(name || '').toLowerCase();
    return FAT_WORDS.some(function (w) { return n.indexOf(w) >= 0; });
  }
  function isAnimal(name) {
    return /pollo|tacchino|manzo|vitello|maiale|coniglio|merluzzo|salmone|tonno|orata|spigola|sgombro|acciughe|sarde|gamberi|calamari|cozze|vongole|uova|albume|bresaola|crudo|cotto|speck|salsiccia|wurstel|mortadella/i.test(String(name || ''));
  }

  /* steps: [{ foodId, grams, name }] — `name` indica l'alimento già risolto. */
  function generateFromMeal(mealName, steps, foods) {
    var byId = foodMap(foods);
    var ingredients = [];
    (Array.isArray(steps) ? steps : []).forEach(function (step) {
      if (!step) return;
      var food = step.foodId ? byId[step.foodId] : null;
      var grams = Number(step.grams) || 0;
      if (grams <= 0) return;
      if (!food && !step.name) return;
      ingredients.push({
        foodId: food ? food.id : '',
        name: food ? food.name : String(step.name),
        grams: roundGrams(grams)
      });
    });
    if (!ingredients.length) return null;

    var withFoods = ingredients.map(function (ing) {
      var food = byId[ing.foodId];
      return { ing: ing, food: food };
    });
    withFoods.sort(function (a, b) {
      var pa = a.food ? Number(a.food.p) || 0 : 0;
      var pb = b.food ? Number(b.food.p) || 0 : 0;
      return pb - pa;
    });
    var protein = withFoods[0] ? withFoods[0].ing : null;
    var carb = ingredients.filter(function (i) { return isCarbish(i.name); })[0] || null;
    var vegetable = ingredients.filter(function (i) {
      var food = byId[i.foodId];
      return food && food.cat === 'Verdura';
    })[0] || null;
    var fruit = ingredients.filter(function (i) {
      var food = byId[i.foodId];
      return food && food.cat === 'Frutta';
    })[0] || null;

    var name;
    if (/colazione/i.test(mealName) && (fruit || carb)) {
      name = 'Bowl da colazione con ' + [fruit, carb, protein].filter(Boolean).map(function (i) { return i.name.toLowerCase(); }).slice(0, 3).join(', ');
    } else if (carb && protein) {
      name = carb.name + ' con ' + protein.name.toLowerCase();
    } else if (protein) {
      name = protein.name + ' con contorno';
    } else {
      name = 'Piatto ' + ingredients[0].name.toLowerCase();
    }

    var stepsText = [];
    ingredients.forEach(function (ing) {
      var food = byId[ing.foodId];
      var cat = food ? food.cat : '';
      var nameLower = ing.name.toLowerCase();
      if (isCarbish(ing.name)) {
        if (/avena|muesli/.test(nameLower)) stepsText.push('Pesa ' + ing.grams + ' g di ' + nameLower + ' e cuocili con latte o acqua per 4-5 minuti.');
        else if (/pane|focaccia|piadina/.test(nameLower)) stepsText.push('Taglia ' + ing.grams + ' g di ' + nameLower + ' a fette.');
        else stepsText.push('Cuoci ' + ing.grams + ' g di ' + nameLower + ' seguendo i tempi della confezione e pesali dopo la cottura.');
      } else if (isAnimal(ing.name)) {
        stepsText.push('Cuoci ' + ing.grams + ' g di ' + nameLower + ' alla piastra o al forno, senza bruciare la superficie.');
      } else if (cat === 'Verdura') {
        stepsText.push('Lava e taglia ' + ing.grams + ' g di ' + nameLower + '; cuocili a vapore o in padella per 8-10 minuti.');
      } else if (isFatty(ing.name) || cat === 'Grassi') {
        stepsText.push('Aggiungi ' + ing.grams + ' g di ' + nameLower + ' a crudo, a fine preparazione.');
      } else if (cat === 'Frutta') {
        stepsText.push('Taglia ' + ing.grams + ' g di ' + nameLower + ' e uniscili alla preparazione.');
      } else if (cat === 'Latticini') {
        stepsText.push('Unisci ' + ing.grams + ' g di ' + nameLower + '.');
      } else {
        stepsText.push('Pesa ' + ing.grams + ' g di ' + nameLower + ' e aggiungili alla preparazione.');
      }
    });
    stepsText.push('Se il piatto è per dopo, conservalo in frigorifero e consumalo entro 24 ore.');

    var recipe = {
      name: name.charAt(0).toUpperCase() + name.slice(1),
      meal: MEALS.indexOf(mealName) >= 0 ? mealName : 'Pranzo',
      description: 'Generata dagli alimenti del pasto: ' + ingredients.length + ' ingredienti.',
      ingredients: ingredients,
      instructions: stepsText.join('\n'),
      servings: 1,
      tags: ['generata'],
      source: { type: 'generata', label: 'Generata dagli alimenti del pasto' }
    };
    if (carb) void carb;
    if (vegetable) void vegetable;
    return recipe;
  }

  /* ---------------- importazione da un catalogo esterno (TheMealDB) ---------------- */

  var UNIT_GRAMS = { g: 1, gr: 1, gram: 1, grammi: 1, kg: 1000, ml: 1, cl: 10, l: 1000, litro: 1000, litri: 1000 };
  var SPOON_GRAMS = {
    cucchiaio: 15, cucchiai: 15, tbsp: 15, tablespoon: 15, tablespoons: 15,
    cucchiaino: 5, cucchiaini: 5, tsp: 5, teaspoon: 5, teaspoons: 5
  };

  function parseMeasure(raw) {
    var text = String(raw || '').trim().toLowerCase().replace(',', '.');
    if (!text) return null;
    if (/^(to taste|qb|q\.b\.|a piacere|quanto basta)/.test(text)) return null;
    var numberMatch = text.match(/^(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)/);
    if (!numberMatch) return null;
    var qty = numberMatch[1].indexOf('/') >= 0
      ? (function () {
        var parts = numberMatch[1].split('/');
        return (parseFloat(parts[0]) || 0) / (parseFloat(parts[1]) || 1);
      })()
      : parseFloat(numberMatch[1]);
    if (!isFinite(qty) || qty <= 0) return null;
    var rest = text.slice(numberMatch[0].length).trim().replace(/^di\s+/, '');
    var unitMatch = rest.match(/^([a-zà-ù]+)/);
    var unit = unitMatch ? unitMatch[1] : '';
    if (UNIT_GRAMS[unit]) return roundGrams(qty * UNIT_GRAMS[unit]);
    if (SPOON_GRAMS[unit]) return roundGrams(qty * SPOON_GRAMS[unit]);
    if (!unit) return roundGrams(qty * 100);
    return null;
  }

  /* Normalizza una voce del catalogo esterno in una ricetta del nostro modello.
     Gli ingredienti non riconosciuti restano come testo con le grammature
     stimate: il coach li collega alla libreria con l'editor. */
  function normalizeExternal(meal, foods) {
    if (!meal || !meal.idMeal) return null;
    var byId = foodMap(foods);
    var aliases = [
      [/pasta|spaghetti|penne|farfalle|macaroni|rigatoni/i, ['f_pasta', 'f_pasta_integra']],
      [/rice|risotto/i, ['f_riso', 'f_riso_integrale']],
      [/bread|toast/i, ['f_pane', 'f_paneint']],
      [/chicken|poultry/i, ['f_pollo', 'f_tacchino']],
      [/beef|steak/i, ['f_manzo', 'f_manzo_trita']],
      [/salmon/i, ['f_salmone']],
      [/tuna/i, ['f_tonno', 'f_tonno_sottolio']],
      [/cod|merluzzo/i, ['f_merluzzo']],
      [/egg/i, ['f_uova']],
      [/milk/i, ['f_latte']],
      [/yogurt/i, ['f_yogurt', 'f_yogurt_nat']],
      [/parmesan|pecorino|cheese/i, ['f_parmigiano', 'f_grana', 'f_pecorino']],
      [/mozzarella/i, ['f_mozzarella']],
      [/ricotta/i, ['f_ricotta']],
      [/olive oil/i, ['f_olio']],
      [/butter/i, ['f_burro']],
      [/tomato/i, ['f_pomodori', 'f_passata']],
      [/zucchini|courgette/i, ['f_zucchine']],
      [/spinach/i, ['f_spinaci']],
      [/broccoli/i, ['f_broccoli']],
      [/potato/i, ['f_patate', 'f_patate_dolci']],
      [/banana/i, ['f_banana']],
      [/apple/i, ['f_mela']],
      [/orange/i, ['f_arancia']],
      [/almond/i, ['f_mandorle']],
      [/walnut/i, ['f_noci']],
      [/honey/i, ['f_miele']],
      [/oats|porridge/i, ['f_avena']],
      [/lentil/i, ['f_lenticchie']],
      [/chickpea/i, ['f_ceci']],
      [/bean/i, ['f_fagioli']],
      [/salad|lettuce|rucola/i, ['f_insalata', 'f_rucola']],
      [/mushroom/i, ['f_funghi']],
      [/onion/i, ['f_cipolla']],
      [/garlic/i, ['f_aglio']]
    ];
    var ingredients = [];
    for (var i = 1; i <= 20; i += 1) {
      var rawName = meal['strIngredient' + i];
      if (!rawName || !String(rawName).trim()) continue;
      var grams = parseMeasure(meal['strMeasure' + i]);
      if (!grams) continue;
      var match = null;
      for (var a = 0; a < aliases.length && !match; a += 1) {
        if (aliases[a][0].test(rawName)) {
          match = aliases[a][1].filter(function (id) { return byId[id]; })[0] || null;
        }
      }
      ingredients.push({
        foodId: match || '',
        name: String(rawName).trim(),
        grams: grams
      });
    }
    if (!ingredients.length) return null;
    var area = String(meal.strArea || '');
    var category = String(meal.strCategory || '');
    return {
      name: String(meal.strMeal || 'Ricetta').slice(0, 80),
      meal: /breakfast|dessert|starter/i.test(category) ? 'Colazione' : 'Pranzo',
      description: [area, category].filter(Boolean).join(' · '),
      ingredients: ingredients,
      instructions: String(meal.strInstructions || '').replace(/\r\n/g, '\n').slice(0, 4000),
      servings: 2,
      tags: [category, area].filter(Boolean),
      source: {
        type: 'themealdb',
        label: 'TheMealDB',
        id: String(meal.idMeal),
        url: 'https://www.themealdb.com/meal/' + encodeURIComponent(String(meal.idMeal))
      }
    };
  }

  /* ---------------- catalogo predefinito ---------------- */

  function r(id, name, meal, tags, description, ingredients, instructions) {
    return {
      id: 'r_' + id,
      name: name,
      meal: meal,
      tags: tags,
      description: description,
      ingredients: ingredients.map(function (pair) { return { foodId: pair[0], grams: pair[1] }; }),
      instructions: instructions.join('\n'),
      servings: 1,
      source: { type: 'catalogo', label: 'Catalogo Fuel Coach' }
    };
  }

  function defaultRecipes() {
    return [
      r('porridge', 'Porridge di avena, banana e miele', 'Colazione', ['cereali', 'vegetariano'],
        'Colazione digeribile con carboidrati a rilascio lento e zuccheri semplici.',
        [['f_avena', 60], ['f_latte', 250], ['f_banana', 120], ['f_miele', 15], ['f_mandorle', 15], ['f_caffe', 200]],
        ['Porta il latte a sobbollire in un pentolino.',
         'Versa l’avena e cuoci 4-5 minuti mescolando finché non si addensa.',
         'Togli dal fuoco, aggiungi il miele e mescola.',
         'Taglia la banana a rondelle, sistemala sopra e completa con le mandorle.']),
      r('pancake', 'Pancake di avena e banana', 'Colazione', ['senza glutine', 'vegetariano'],
        'Pochi ingredienti, cottura rapida: ideale prima di un allenamento mattutino.',
        [['f_avena', 50], ['f_banana', 120], ['f_albume', 120], ['f_cannella', 2], ['f_olio', 5], ['f_miele', 10]],
        ['Frulla avena, banana e albume fino a ottenere una pastella densa.',
         'Scalda una padella antiaderente con l’olio.',
         'Cuoci un mestolo per volta 2 minuti per lato.',
         'Impila i pancake e finisci con il miele e un pizzico di cannella.']),
      r('toast_uova', 'Pane integrale con avocado e uova', 'Colazione', ['proteico', 'vegetariano'],
        'Grassi buoni, proteine complete e carboidrati per una colazione salata.',
        [['f_paneint', 80], ['f_avocado', 80], ['f_uova', 120], ['f_limone', 10], ['f_sale', 1]],
        ['Tosta il pane integrale.',
         'Schiaccia l’avocado con succo di limone e un pizzico di sale.',
         'Cuoci le uova in padella, al tegamino o sode a piacere.',
         'Spalma l’avocado sul pane e completa con le uova.']),
      r('yogurt_cereali', 'Yogurt greco con frutta secca e miele', 'Colazione', ['proteico', 'veloce'],
        'Colazione pronta in due minuti, utile quando la mattina è in corsa.',
        [['f_yogurt', 250], ['f_muesli', 40], ['f_mandorle', 15], ['f_fragole', 100], ['f_miele', 10]],
        ['Versa lo yogurt in una ciotola.',
         'Aggiungi il muesli e le mandorle.',
         'Completa con le fragole tagliate e il miele.']),
      r('fette_allenante', 'Fette biscottate con marmellata e ricotta', 'Colazione', ['facile', 'vegetariano'],
        'Colazione classica, con proteine della ricotta per bilanciare gli zuccheri.',
        [['f_fette', 60], ['f_marmellata', 30], ['f_ricotta', 80], ['f_latte', 200], ['f_kefir', 100]],
        ['Spalma la ricotta sulle fette biscottate.',
         'Aggiungi la marmellata sopra la ricotta.',
         'Accompagna con latte o kefir.']),
      r('frullato', 'Frullato di recupero', 'Colazione', ['post attività', 'frullato'],
        'Da bere entro 30 minuti dalla fine dell’allenamento.',
        [['f_latte', 300], ['f_banana', 120], ['f_frsecca', 15], ['f_proteine', 25], ['f_cannella', 2]],
        ['Versa il latte nel frullatore.',
         'Aggiungi banana, frutta secca e proteine.',
         'Frulla 30 secondi e bevi subito.']),

      r('pasta_pomodoro', 'Pasta al pomodoro e basilico', 'Pranzo', ['vegetariano', 'classico'],
        'Il piatto di riferimento per i giorni di lavoro: semplice e digeribile.',
        [['f_pasta', 120], ['f_passata', 150], ['f_olio', 15], ['f_basilico', 5], ['f_parmigiano', 10], ['f_sale', 2]],
        ['Metti a bollire l’acqua e sala quando raggiunge il bollore.',
         'Scalda la passata in padella con l’olio per 8 minuti.',
         'Cuoci la pasta al dente e scolala conservando un po’ di acqua di cottura.',
         'Salta la pasta nel sugo, aggiungi il basilico e servi con il parmigiano.']),
      r('pasta_tonno', 'Pasta con tonno e pomodorini', 'Pranzo', ['proteico', 'veloce'],
        'Proteine nobili e carboidrati: pranzo completo in 15 minuti.',
        [['f_pasta', 120], ['f_tonno', 150], ['f_pomodori', 200], ['f_olio', 15], ['f_aglio', 5], ['f_prezzemolo', 5]],
        ['Cuoci la pasta in acqua salata.',
         'In padella scalda olio e aglio, aggiungi i pomodorini tagliati e cuoci 7 minuti.',
         'Unisci il tonno sgocciolato e spegni il fuoco.',
         'Condisci la pasta con il sugo e completa con il prezzemolo.']),
      r('riso_pollo', 'Riso con pollo e zucchine', 'Pranzo', ['proteico', 'monopiatto'],
        'Monopiatto bilanciato, adatto anche la sera prima di un allenamento lungo.',
        [['f_riso', 110], ['f_pollo', 180], ['f_zucchine', 250], ['f_olio', 15], ['f_parmigiano', 10], ['f_sale', 2]],
        ['Cuoci il riso in acqua salata.',
         'Griglia il petto di pollo e taglialo a striscioline.',
         'Salta le zucchine a fette con metà dell’olio per 8 minuti.',
         'Unisci riso, pollo e zucchine, condisci con l’olio rimasto e il parmigiano.']),
      r('quinoa_ceci', 'Bowl di quinoa e ceci', 'Pranzo', ['vegetariano', 'fibre'],
        'Ricca di fibre e proteine vegetali, ottima nei giorni di recupero.',
        [['f_quinoa', 100], ['f_ceci', 180], ['f_spinaci', 200], ['f_olio', 15], ['f_limone', 15], ['f_semi_zucca', 10]],
        ['Sciacqua la quinoa e cuocila 15 minuti in acqua salata.',
         'Salta gli spinaci in padella con poco olio.',
         'Unisci quinoa, ceci e spinaci in una ciotola.',
         'Condisci con olio, limone e semi di zucca.']),
      r('farro_tonno', 'Insalata di farro e tonno', 'Pranzo', ['freddo', 'trasportabile'],
        'Da preparare la sera prima e portare in ufficio.',
        [['f_farro', 110], ['f_tonno', 150], ['f_pomodori', 200], ['f_cetrioli', 150], ['f_olio', 15], ['f_oliva', 20], ['f_sale', 2]],
        ['Cuoci il farro e lascialo raffreddare.',
         'Taglia pomodori e cetrioli a cubetti.',
         'Unisci tutto con il tonno sgocciolato e le olive.',
         'Condisci con olio e sale solo prima di mangiare.']),
      r('pasta_fagioli', 'Pasta e fagioli', 'Pranzo', ['vegetariano', 'fibre'],
        'Piatto unico della tradizione: carboidrati, proteine vegetali e fibre.',
        [['f_pasta', 90], ['f_fagioli', 200], ['f_passata', 150], ['f_cipolla', 50], ['f_olio', 12], ['f_rosmarino', 2]],
        ['Soffriggi la cipolla tritata con l’olio.',
         'Aggiungi la passata, i fagioli e un rametto di rosmarino; cuoci 15 minuti.',
         'Cuoci la pasta a parte e scolala al dente.',
         'Unisci la pasta al sugo di fagioli e lascia insaporire un minuto.']),
      r('uova_riso', 'Riso con uova e piselli', 'Pranzo', ['post attività', 'veloce'],
        'Carboidrati e proteine in un piatto pronto in dieci minuti.',
        [['f_riso', 110], ['f_uova', 120], ['f_piselli', 150], ['f_olio', 10], ['f_parmigiano', 15], ['f_sale', 2]],
        ['Cuoci il riso e i piselli nella stessa pentola.',
         'Sbatti le uova con il parmigiano.',
         'Versa le uova sul riso caldo, mescolando fuori dal fuoco per farlo rapprendere.',
         'Aggiungi l’olio a crudo e servi.'])

      ,
      r('salmone_patate', 'Salmone al forno con patate', 'Cena', ['omega 3', 'recupero'],
        'Cena di recupero ricca di omega 3, con carboidrati per il glicogeno.',
        [['f_salmone', 160], ['f_patate', 350], ['f_broccoli', 200], ['f_olio', 12], ['f_limone', 15], ['f_rosmarino', 2]],
        ['Scalda il forno a 190 °C.',
         'Taglia le patate a spicchi, condiscile con olio e rosmarino e inforna 25 minuti.',
         'Aggiungi il salmone negli ultimi 12 minuti.',
         'Cuoci i broccoli a vapore 8 minuti e servi con una scorza di limone.']),
      r('merluzzo_patate', 'Merluzzo al forno con patate e zucchine', 'Cena', ['magro', 'digeribile'],
        'Cena leggera e ricca di proteine, adatta la sera prima di una gara.',
        [['f_merluzzo', 220], ['f_patate', 300], ['f_zucchine', 250], ['f_olio', 12], ['f_aglio', 5], ['f_prezzemolo', 5]],
        ['Inforna le patate a spicchi con olio e aglio a 200 °C per 20 minuti.',
         'Aggiungi il merluzzo e le zucchine a rondelle e cuoci altri 15 minuti.',
         'Completa con prezzemolo fresco prima di servire.']),
      r('tacchino_polenta', 'Tacchino con polenta e spinaci', 'Cena', ['proteico', 'senza latticini'],
        'Carboidrati della polenta e proteine magre: buona anche dopo una seduta di forza.',
        [['f_tacchino', 200], ['f_polenta', 350], ['f_spinaci', 250], ['f_olio', 15], ['f_sale', 2]],
        ['Prepara la polenta seguendo i tempi della confezione.',
         'Griglia la fesa di tacchino a fette spesse.',
         'Salta gli spinaci con metà dell’olio.',
         'Servi la polenta con il tacchino, gli spinaci e l’olio rimasto a crudo.']),
      r('frittata_verdure', 'Frittata di verdure al forno', 'Cena', ['vegetariano', 'recupero'],
        'Cena veloce con uova e verdure; si conserva anche il giorno dopo.',
        [['f_uova', 150], ['f_albume', 60], ['f_zucchine', 200], ['f_peperoni', 150], ['f_olio', 12], ['f_parmigiano', 20], ['f_sale', 2]],
        ['Taglia le verdure sottili e falle appassire in padella con metà dell’olio.',
         'Sbatti uova e albume con il parmigiano e un pizzico di sale.',
         'Versa il composto sulle verdure e cuoci in forno a 180 °C per 18 minuti.',
         'Lascia intiepidire, taglia a spicchi e servi.']),
      r('ricotta_zucca', 'Ricotta con zucca al forno', 'Cena', ['vegetariano', 'leggero'],
        'Cena leggera quando il pasto di mezzogiorno è stato abbondante.',
        [['f_ricotta', 150], ['f_zucca', 300], ['f_paneint', 60], ['f_olio', 10], ['f_rosmarino', 2], ['f_sale', 2]],
        ['Taglia la zucca a cubetti e infornala a 200 °C con olio e rosmarino per 25 minuti.',
         'Disponi la ricotta accanto alla zucca.',
         'Tosta il pane integrale e servilo con la cena.']),

      r('spuntino_ricotta', 'Spuntino con yogurt, noci e miele', 'Spuntino', ['proteico', 'veloce'],
        'Spuntino di metà mattina, pronto in un minuto.',
        [['f_yogurt', 200], ['f_noci', 20], ['f_miele', 10], ['f_mirtilli', 80]],
        ['Versa lo yogurt in una ciotola.',
         'Aggiungi le noci spezzettate, il miele e i mirtilli.']),
      r('piadina_tacchino', 'Panino integrale con bresaola e pomodori', 'Spuntino', ['trasportabile', 'proteico'],
        'Spuntino salato da portare in borsa, per il pomeriggio.',
        [['f_paneint', 70], ['f_bresaola', 60], ['f_pomodori', 100], ['f_rucola', 30], ['f_olio', 5]],
        ['Taglia il pane a metà.',
         'Farcisci con bresaola, pomodori a fette e rucola.',
         'Completa con un filo d’olio.']),
      r('barretta_casa', 'Barretta di avena e miele', 'Durante', ['gara', 'trasportabile'],
        'Da preparare in anticipo e portare in tasca durante le uscite lunghe.',
        [['f_avena', 120], ['f_miele', 60], ['f_mandorle', 40], ['f_uvetta', 40], ['f_arachidi', 20]],
        ['Trita grossolanamente la frutta secca.',
         'Mescola avena, frutta secca, uvetta e miele fino a ottenere un composto compatto.',
         'Compatta il composto in una teglia con carta forno, alto circa 2 cm.',
         'Cuoci a 170 °C per 15 minuti, lascia raffreddare e taglia in 4 barrette.']),
      r('pane_marmellata', 'Pane e marmellata (pre gara)', 'Durante', ['pre gara', 'facile'],
        'Ideale nelle tre ore prima del via: pochi grassi e fibre, carboidrati disponibili.',
        [['f_pane', 100], ['f_marmellata_90', 40], ['f_miele', 15], ['f_banana', 120]],
        ['Taglia il pane a fette.',
         'Spalma la marmellata e un filo di miele.',
         'Accompagna con la banana, da mangiare fino a 90 minuti dal via.']),
      r('bevanda_isotonica', 'Bevanda isotonica fatta in casa', 'Durante', ['gara', 'idratazione'],
        'Per uscite oltre l’ora: 6 g di carboidrati per 100 ml, con un po’ di sodio.',
        [['f_succo_arancia', 500], ['f_acqua', 500], ['f_miele', 20], ['f_sale', 2]],
        ['Diluisci il succo con l’acqua.',
         'Aggiungi miele e sale e mescola finché non si sciolgono.',
         'Conserva in borraccia al fresco e consuma entro 12 ore.']),
      r('riso_pollo_gara', 'Riso con pollo e carote (pre gara)', 'Pranzo', ['pre gara', 'digeribile'],
        'Il classico pasto della sera prima: pochi grassi, carboidrati alti.',
        [['f_riso', 120], ['f_pollo', 160], ['f_carote', 150], ['f_olio', 8], ['f_sale', 2]],
        ['Cuoci il riso in acqua salata e scolalo al dente.',
         'Griglia il pollo e taglialo a strisce.',
         'Cuoci le carote a vapore e condiscile con l’olio.',
         'Componi il piatto e condisci solo con poco olio a crudo.']),
      r('torta_ricotta', 'Torta salata di ricotta e spinaci', 'Cena', ['vegetariano', 'preparazione anticipata'],
        'Preparazione per due giorni: si scalda in forno in pochi minuti.',
        [['f_pasta', 150], ['f_ricotta', 200], ['f_spinaci', 300], ['f_uova', 60], ['f_parmigiano', 30], ['f_olio', 10], ['f_sale', 2]],
        ['Stendi la pasta in una tortiera con un filo d’olio.',
         'Mescola ricotta, spinaci cotti e strizzati, uovo e parmigiano.',
         'Versa il composto sulla pasta e ripiega i bordi.',
         'Cuoci a 190 °C per 35 minuti e lascia riposare 10 minuti prima di tagliare.']),
      r('gara_gel', 'Rifornimento da gara con gel e barrette', 'Durante', ['gara', 'rifornimento'],
        'Schema pratico per una gara di 3-4 ore: cosa e ogni quanto.',
        [['f_gel', 180], ['f_barretta', 90], ['f_sport', 1500], ['f_acqua', 1000]],
        ['Prima delle 3 ore: colazione con carboidrati, poi solo gel leggeri.',
         'Ogni 30 minuti: un gel (o mezza barretta) con un sorso d’acqua.',
         'Ogni ora: 500-750 ml di bevanda sportiva, di più se fa caldo.',
         'Tieni un gel di scorta e non provare cibi nuovi il giorno della gara.'])
    ].concat(performanceRecipes());
  }


  /* Libreria performance: combinazioni dichiarate per contesto, costruite
     solo con alimenti del catalogo verificato e macro calcolati dagli
     ingredienti. Non sono ricette da chef inventate: sono piatti base
     dell'atleta, etichettati per quando servono (pre, post, recupero,
     vigilia, carico, leggero). */
  function foodName(id) {
    var foods = (data && data.DEFAULT_FOODS) || [];
    var found = foods.find(function (f) { return f.id === id; });
    return found ? found.name : id;
  }
  function performanceRecipes() {
    var contexts = [
      { key: 'pre', label: 'Pre allenamento', meal: 'Spuntino', tags: ['pre allenamento', 'digeribile'],
        desc: 'Carboidrati digeribili prima della seduta, pochi grassi e fibre.',
        carbs: [['f_pane', 80], ['f_fette', 60], ['f_avena', 60], ['f_riso', 80], ['f_panera', 80], ['f_corn', 50]],
        extras: [['f_marmellata', 30], ['f_miele', 20], ['f_banana', 120], ['f_ricotta', 80], ['f_yogurt_nat', 150], ['f_succo_arancia', 200]] },
      { key: 'post', label: 'Post allenamento', meal: 'Merenda', tags: ['post allenamento', 'proteico'],
        desc: 'Proteine e carboidrati per chiudere la seduta e ripartire.',
        carbs: [['f_paneint', 80], ['f_avena', 60], ['f_riso', 90], ['f_patate', 250], ['f_pasta', 90], ['f_quinoa', 80]],
        extras: [['f_yogurt', 250], ['f_proteine', 30], ['f_uova', 120], ['f_tonno', 100], ['f_pollo', 150], ['f_ricotta', 150]] },
      { key: 'recupero', label: 'Cena di recupero', meal: 'Cena', tags: ['recupero', 'proteico'],
        desc: 'Cena completa dopo la giornata dura: proteine, carboidrati e verdura.',
        carbs: [['f_riso_integrale', 100], ['f_pasta_integra', 100], ['f_patate_dolci', 300], ['f_couscous', 90], ['f_farro', 90], ['f_polenta', 90]],
        extras: [['f_salmone', 180], ['f_pollo', 200], ['f_tacchino', 200], ['f_merluzzo', 220], ['f_manzo', 180], ['f_tofu', 180]] },
      { key: 'vigilia', label: 'Vigilia gara', meal: 'Cena', tags: ['pre gara', 'digeribile'],
        desc: 'Sera prima della gara: carboidrati alti, grassi e fibre bassi.',
        carbs: [['f_pasta', 140], ['f_riso', 130], ['f_gnocchi', 250], ['f_patate', 400], ['f_pane', 120], ['f_polenta', 110]],
        extras: [['f_pollo', 150], ['f_tacchino', 150], ['f_merluzzo', 180], ['f_parmigiano', 20], ['f_olio', 10], ['f_carote', 150]] },
      { key: 'carico', label: 'Carico carboidrati', meal: 'Pranzo', tags: ['carico', 'carboidrati'],
        desc: 'Giorno di carico: quota carboidrati alta per riempire le scorte.',
        carbs: [['f_pasta', 160], ['f_riso', 150], ['f_couscous', 130], ['f_orzo', 130], ['f_quinoa', 120], ['f_tortellini', 200]],
        extras: [['f_salsa_pomodoro', 120], ['f_pesto', 40], ['f_tonno', 100], ['f_piselli', 150], ['f_parmigiano', 30], ['f_olio', 12]] },
      { key: 'leggero', label: 'Giorno leggero', meal: 'Pranzo', tags: ['leggero', 'proteico'],
        desc: 'Giorno di riposo o scarico: proteine e verdura, carboidrati contenuti.',
        carbs: [['f_quinoa', 60], ['f_lenticchie', 80], ['f_ceci', 80], ['f_paneint', 60], ['f_patate', 200], ['f_farro', 60]],
        extras: [['f_pollo', 180], ['f_salmone', 150], ['f_uova', 120], ['f_mozzarella_bf', 125], ['f_bresaola', 80], ['f_tofu', 150]] }
    ];
    var out = [];
    contexts.forEach(function (ctx) {
      ctx.carbs.forEach(function (carb, i) {
        var extra = ctx.extras[i % ctx.extras.length];
        var veg = ctx.key === 'recupero' || ctx.key === 'leggero' ? [['f_zucchine', 200], ['f_broccoli', 200], ['f_insalata', 100]][i % 3] : null;
        var ingredients = [carb, extra].concat(veg ? [veg] : []);
        out.push(r('perf_' + ctx.key + '_' + (i + 1),
          ctx.label + ': ' + foodName(carb[0]) + ' con ' + foodName(extra[0]).toLowerCase(),
          ctx.meal, ctx.tags.concat(['performance']), ctx.desc, ingredients,
          ['Pesa gli ingredienti secondo le dosi indicate.',
           'Cuoci la base di carboidrati seguendo i tempi della confezione.',
           'Prepara la parte proteica o il condimento e componi il piatto.',
           'Adatta le dosi allo schema assegnato: i macro si ricalcolano dagli ingredienti.']));
      });
    });
    return out;
  }

  /* Aggiunge i macro calcolati a ogni ricetta. */
  function withMacros(list, foods) {
    return (Array.isArray(list) ? list : []).map(function (recipe) {
      var copy = Object.assign({}, recipe);
      copy.macros = computeMacros(copy, foods);
      return copy;
    });
  }

  /* Inserisce nel catalogo le ricette predefinite che mancano.
     Restituisce true se lo stato è cambiato. */
  function ensureSeed(state, foods) {
    if (!state) return false;
    var recipes = Array.isArray(state.recipes) ? state.recipes : [];
    var removed = (state.removedRecipeSeeds && Array.isArray(state.removedRecipeSeeds)) ? state.removedRecipeSeeds : [];
    var present = {};
    recipes.forEach(function (x) { if (x && x.id) present[x.id] = true; });
    var changed = false;
    defaultRecipes().forEach(function (recipe) {
      if (present[recipe.id]) return;
      if (removed.indexOf(recipe.id) >= 0) return;
      recipes.push(Object.assign({}, recipe, { macros: computeMacros(recipe, foods) }));
      changed = true;
    });
    state.recipes = recipes;
    return changed;
  }

  /* Ricerca fra le ricette per nome o per nome degli ingredienti: il testo
     vuoto restituisce l'elenco com'è, senza toccare le ricette; l'ingrediente
     si riconosce dalla libreria (`foodId`) o dal nome libero. */
  function filterRecipes(list, query, foods) {
    var items = Array.isArray(list) ? list : [];
    var text = String(query == null ? '' : query).trim().toLowerCase();
    if (!text) return items.slice();
    var byId = foodMap(foods);
    return items.filter(function (recipe) {
      if (!recipe) return false;
      if (String(recipe.name || '').toLowerCase().indexOf(text) >= 0) return true;
      return (Array.isArray(recipe.ingredients) ? recipe.ingredients : []).some(function (ing) {
        if (!ing) return false;
        var food = ing.foodId ? byId[ing.foodId] : null;
        return String((food && food.name) || ing.name || '').toLowerCase().indexOf(text) >= 0;
      });
    });
  }

  function recipeMatches(recipe, query, foods) {
    return filterRecipes([recipe], query, foods).length > 0;
  }

  return {
    MEALS: MEALS,
    SEED_MARKER: SEED_MARKER,
    defaultRecipes: defaultRecipes,
    computeMacros: computeMacros,
    scale: scale,
    factorFor: factorFor,
    scaledIngredients: scaledIngredients,
    generateFromMeal: generateFromMeal,
    parseMeasure: parseMeasure,
    normalizeExternal: normalizeExternal,
    withMacros: withMacros,
    ensureSeed: ensureSeed,
    filterRecipes: filterRecipes,
    recipeMatches: recipeMatches,
    per100: per100,
    roundGrams: roundGrams
  };
});
