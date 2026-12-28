/* Fuel Coach — lista della spesa per reparto del supermercato.
   Funzioni pure condivise tra server (require) e browser (window.FCShopping):
   dalla settimana del piano o dalle ricette scelte sommano le quantità, le
   dividono per reparto del supermercato e preparano il testo da copiare,
   stampare o condividere in sola lettura. Non toccano l'archivio: la spunta
   «comprato» vive nello schermo e non cambia il piano. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.FCShopping = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Reparti del supermercato, nell'ordine in cui si incontrano di solito. */
  var AISLES = [
    'Frutta e verdura',
    'Carne e pesce',
    'Latticini e uova',
    'Pane e cereali',
    'Legumi e conserve',
    'Frutta secca e semi',
    'Dispensa',
    'Bevande',
    'Surgelati',
    'Integratori e sport',
    'Altro'
  ];

  function norm(value) {
    return String(value == null ? '' : value)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function hasAny(text, words) {
    return words.some(function (word) { return text.indexOf(word) >= 0; });
  }

  function hasWord(text, word) {
    return new RegExp('(^|[^a-z])' + word + '([^a-z]|$)').test(text);
  }

  /* Il reparto si ricava dalla categoria dell'alimento e, dove la categoria
     della libreria è troppo larga (le patate sono «Carboidrati», le uova
     «Proteine»), dal nome. Nessun reparto inventato: quello che non si
     riconosce resta in «Altro». */
  function aisleOf(food) {
    var name = norm(food && food.name);
    var category = norm(food && (food.category || food.cat));
    var text = name + ' ' + category;
    if (hasAny(text, ['surgelat', 'frozen', 'gelato', 'ghiaccio'])) return 'Surgelati';
    if (hasAny(name, ['gel energetico', 'barretta', 'maltodestrin', 'sportiv', 'proteic', 'integratore']) ||
        (category.indexOf('energetic') >= 0 && hasAny(name, ['gel', 'barretta', 'sportiv', 'proteic']))) {
      return 'Integratori e sport';
    }
    if (category.indexOf('bevand') >= 0 || category.indexOf('bibite') >= 0 ||
        hasAny(name, ['acqua', 'succo', 'bibita', 'bevanda', 'caffe', 'vino', 'birra']) ||
        hasWord(name, 'te')) {
      return 'Bevande';
    }
    if (hasAny(name, ['passata', 'concentrato', 'pelati', 'pomodori secchi', 'pesto', 'salsa', 'sugo'])) {
      return 'Legumi e conserve';
    }
    if (category === 'frutta' || category === 'verdura' || hasAny(category, ['frutta e verdura', 'vegetali', 'ortofrutta']) ||
        hasAny(name, ['patat', 'avocado'])) {
      return 'Frutta e verdura';
    }
    if (category.indexOf('latticin') >= 0 || category.indexOf('latte') >= 0 || category.indexOf('formagg') >= 0 ||
        hasAny(name, ['uova', 'uovo', 'albume', 'latte', 'yogurt', 'ricotta', 'mozzarella', 'parmigian', 'grana',
          'pecorin', 'burro', 'panna', 'stracc', 'mascar', 'kefir', 'formagg', 'crescenz', 'provolon', 'robiol', 'feta'])) {
      return 'Latticini e uova';
    }
    if (category.indexOf('legum') >= 0 ||
        hasAny(name, ['lenticchi', 'ceci', 'fagioli', 'fagiolo', 'piselli', 'fave', 'soia', 'tofu', 'edamame', 'seitan'])) {
      return 'Legumi e conserve';
    }
    if (category.indexOf('frutta secca') >= 0 || category.indexOf('semi') >= 0 ||
        hasAny(name, ['mandorl', 'noci', 'noce', 'nocciol', 'pistacch', 'arachid', 'anacard', 'frutta secca', 'semi di', 'semi ', 'lino', 'chia'])) {
      return 'Frutta secca e semi';
    }
    if (category.indexOf('protein') >= 0 || category.indexOf('carne') >= 0 || category.indexOf('pesce') >= 0 || category.indexOf('salumi') >= 0 ||
        hasAny(name, ['pollo', 'tacchino', 'manzo', 'vitello', 'maiale', 'coniglio', 'merluzz', 'salmone', 'tonno', 'orata',
          'spigola', 'sgombro', 'acciugh', 'sarde', 'gamber', 'calamar', 'cozz', 'vongol', 'bresaola', 'prosciutt',
          'speck', 'salsicc', 'wurstel', 'mortadell', 'pesce', 'carne', 'hamburger'])) {
      return 'Carne e pesce';
    }
    if (category.indexOf('carboidrat') >= 0 || category.indexOf('cereal') >= 0 || category.indexOf('pane') >= 0 ||
        category.indexOf('pasta') >= 0 || category.indexOf('riso') >= 0 ||
        hasAny(name, ['pane', 'pasta', 'riso', 'avena', 'muesli', 'fette', 'grissini', 'cracker', 'couscous', 'polenta',
          'orzo', 'farro', 'gnocchi', 'tortellini', 'ravioli', 'lasagna', 'pizza', 'focaccia', 'biscott', 'corn flakes',
          'quinoa', 'miglio', 'grano saraceno', 'farina', 'mais'])) {
      return 'Pane e cereali';
    }
    if (category.indexOf('condiment') >= 0 || category.indexOf('dolci') >= 0 || category.indexOf('snack') >= 0 ||
        category.indexOf('colazione') >= 0 || category.indexOf('conserve') >= 0 || category.indexOf('spezi') >= 0 ||
        category.indexOf('energetic') >= 0 ||
        hasAny(name, ['olio', 'aceto', 'sale', 'pepe', 'spezi', 'erbe', 'maionese', 'tahin', 'zucchero', 'miele',
          'marmellat', 'cioccolat', 'caffe', 'condiment'])) {
      return 'Dispensa';
    }
    return 'Altro';
  }

  function cleanItem(raw) {
    var grams = Number(raw && raw.grams);
    if (!isFinite(grams) || grams <= 0) return null;
    var name = String(raw && raw.name || '').trim().slice(0, 120);
    if (!name) return null;
    return {
      foodId: String(raw && raw.foodId || ''),
      name: name,
      grams: grams,
      unit: raw && raw.unit === 'ml' ? 'ml' : 'g',
      category: String(raw && (raw.category || raw.cat) || '').trim()
    };
  }

  /* Somma le quantità dello stesso alimento (per identificativo di libreria o
     per nome libero), assegna il reparto e ordina reparti e voci. */
  function build(rawItems, meta) {
    var opts = meta || {};
    var totals = {};
    (Array.isArray(rawItems) ? rawItems : []).forEach(function (raw) {
      var item = cleanItem(raw);
      if (!item) return;
      var key = item.foodId ? 'food:' + item.foodId : 'free:' + norm(item.name);
      if (!totals[key]) {
        totals[key] = { key: key, foodId: item.foodId, name: item.name, category: item.category, unit: item.unit, grams: 0 };
      } else {
        if (!totals[key].category && item.category) totals[key].category = item.category;
        if (item.unit === 'ml') totals[key].unit = 'ml';
      }
      totals[key].grams += item.grams;
    });
    var items = Object.keys(totals).map(function (key) {
      var row = totals[key];
      return {
        key: row.key,
        foodId: row.foodId,
        name: row.name,
        category: row.category,
        aisle: aisleOf({ name: row.name, category: row.category }),
        grams: Math.round(row.grams * 10) / 10,
        unit: row.unit
      };
    }).sort(function (a, b) {
      var ai = AISLES.indexOf(a.aisle);
      var bi = AISLES.indexOf(b.aisle);
      if (ai !== bi) return ai - bi;
      return a.name.localeCompare(b.name, 'it');
    });
    var groups = {};
    items.forEach(function (item) {
      if (!groups[item.aisle]) groups[item.aisle] = [];
      groups[item.aisle].push(item);
    });
    var aisleOrder = Object.keys(groups).sort(function (a, b) { return AISLES.indexOf(a) - AISLES.indexOf(b); });
    var source = opts.source === 'recipes' ? 'recipes' : 'week';
    return {
      source: source,
      items: items,
      groups: groups,
      aisleOrder: aisleOrder,
      days: Number(opts.days) || 0,
      recipes: Array.isArray(opts.recipes) ? opts.recipes.slice() : [],
      unknown: Array.isArray(opts.unknown) ? opts.unknown.slice() : [],
      emptyText: items.length ? '' : (opts.emptyText ||
        (source === 'recipes'
          ? 'Nessun alimento da comprare nelle ricette scelte.'
          : 'Nessun alimento da comprare: nessun giorno di piano assegnato.'))
    };
  }

  /* Dalla settimana del piano: prende le voci già sommate dalla rotta della
     spesa e le raggruppa per reparto. */
  function fromWeekItems(items, options) {
    var opts = options || {};
    return build(items, {
      source: 'week',
      days: opts.days,
      unknown: opts.unknown,
      emptyText: opts.emptyText
    });
  }

  /* Dalle ricette scelte: ogni ingrediente collegato alla libreria prende nome,
     reparto e unità dalla libreria; quelli liberi restano col loro nome e
     finiscono in «Altro» se il reparto non si riconosce. Nessun valore si
     inventa: grammi non validi restano fuori. */
  function fromRecipes(recipes, foods, options) {
    var opts = options || {};
    var byId = {};
    (Array.isArray(foods) ? foods : []).forEach(function (food) { if (food && food.id) byId[food.id] = food; });
    var raw = [];
    var unknown = [];
    var names = [];
    (Array.isArray(recipes) ? recipes : []).forEach(function (recipe) {
      if (!recipe) return;
      if (recipe.name) names.push(String(recipe.name).slice(0, 80));
      (Array.isArray(recipe.ingredients) ? recipe.ingredients : []).forEach(function (ing) {
        if (!ing) return;
        var grams = Number(ing.grams) || 0;
        if (grams <= 0) return;
        var foodId = String(ing.foodId || '');
        if (foodId) {
          var food = byId[foodId];
          if (food) {
            raw.push({
              foodId: foodId,
              name: String(food.name || foodId),
              category: String(food.category || food.cat || ''),
              grams: grams,
              unit: food.unit === 'ml' ? 'ml' : 'g'
            });
            return;
          }
          var label = String(ing.name || '').trim();
          if (unknown.indexOf(foodId) < 0) unknown.push(foodId);
          if (label) raw.push({ foodId: foodId, name: label, grams: grams, unit: 'g' });
          return;
        }
        var free = String(ing.name || '').trim();
        if (!free) return;
        raw.push({ foodId: '', name: free, grams: grams, unit: 'g' });
      });
    });
    return build(raw, { source: 'recipes', recipes: names, unknown: unknown, emptyText: opts.emptyText });
  }

  /* Testo in sola lettura per copiare, condividere o stampare: reparto in
     maiuscolo, una riga per alimento con quantità e unità, e la spunta
     «comprato» (`[x]` o `[ ]`) se lo stato è passato. */
  function toText(list, options) {
    var source = list && typeof list === 'object' ? list : {};
    var items = Array.isArray(source.items) ? source.items : [];
    if (!items.length) return source.emptyText || 'Nessun alimento da comprare.';
    var bought = options && options.bought && typeof options.bought === 'object' ? options.bought : {};
    var lines = [];
    var order = Array.isArray(source.aisleOrder) ? source.aisleOrder : Object.keys(source.groups || {});
    order.forEach(function (aisle) {
      var rows = source.groups && Array.isArray(source.groups[aisle]) ? source.groups[aisle] : [];
      if (!rows.length) return;
      lines.push(String(aisle).toUpperCase());
      rows.forEach(function (item) {
        lines.push((bought[item.key] ? '[x] ' : '[ ] ') + item.name + ' — ' + item.grams + ' ' + item.unit);
      });
      lines.push('');
    });
    return lines.join('\n').trim();
  }

  return {
    AISLES: AISLES,
    aisleOf: aisleOf,
    build: build,
    fromWeekItems: fromWeekItems,
    fromRecipes: fromRecipes,
    toText: toText
  };
});
