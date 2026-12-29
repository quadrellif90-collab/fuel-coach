/* Fuel Coach — ricette.
   Catalogo di ricette pronte che il coach adatta ai fabbisogni dell'atleta,
   ricette personali dell'atleta e generatore che compone una ricetta partendo
   dagli alimenti di un pasto. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var R = window.FCRecipes;
  if (!FC || !X || !R) return;

  var esc = X.esc;
  var api = FC.util.api;
  var cook = { session: null, step: 0, timer: null };

  var ui = {
    tab: 'assegnate',
    scale: {},
    coachTab: 'catalogo',
    search: '',
    searchResults: [],
    searchLoading: false,
    searchError: '',
    filter: '',
    generator: { meal: 'Pranzo', items: [], preview: null, name: '' },
    link: { url: '', loading: false, error: '', draft: null },
    photo: { photo: '', photoName: '', busy: false, error: '', draft: null }
  };

  function state() { return X.state(); }
  function foods() { return (state() || {}).foods || []; }
  function foodById(id) { return X.foodById(id); }
  function recipes() { return (state() || {}).recipes || []; }
  /* I permessi li dice la sessione, con lo stesso elenco che il server usa per
     decidere: il catalogo delle ricette lo scrive chi nutre (F-016). */
  function permissions() {
    var me = FC.getMe ? FC.getMe() : null;
    return (me && Array.isArray(me.permissions)) ? me.permissions : [];
  }
  function canWriteRecipes() { return permissions().indexOf('recipes:write') >= 0; }
  function canAssignRecipes() { return permissions().indexOf('recipes:publish') >= 0; }

  /* ---------------- scheda ricetta ---------------- */

  function ingredientName(ing) {
    var food = ing.foodId ? foodById(ing.foodId) : null;
    return food ? food.name : (ing.name || '—');
  }

  function scaleFor(recipe) {
    if (!recipe) return { servings: 1, target: '' };
    var current = ui.scale[recipe.id];
    if (current && typeof current === 'object') return current;
    return { servings: Number(recipe.servings) || 1, target: '' };
  }

  function factorOf(recipe) {
    var value = scaleFor(recipe);
    var servings = Number(recipe.servings) || 1;
    if (value.target && Number(value.target) > 0) {
      return R.factorFor(recipe, foods(), Number(value.target), 'kcal');
    }
    var wanted = Number(value.servings) || servings;
    return Math.max(0.2, Math.min(6, wanted / servings));
  }

  function recipeCard(recipe, options) {
    var o = options || {};
    var factor = factorOf(recipe);
    var scaled = R.scale(recipe, factor);
    var macros = R.computeMacros(scaled, foods());
    var per = macros.perServing;
    var value = scaleFor(recipe);
    var ingredients = scaled.ingredients.map(function (ing) {
      var f = foods().find(function (x) { return x.id === ing.foodId; });
      var info = window.FCProductView && f ? '<details class="recipe-source"><summary>Fonte e allergeni</summary>' +
        FCProductView.quality(f, (FC.getState().athletes.find(function (a) { return a.id === FC.getMe().athleteId; })) || {}) + '</details>' : '';
      return info + '<div class="recipe-ingredient"><span>' + esc(ingredientName(ing)) + '</span><b>' + ing.grams + ' g</b></div>';
    }).join('');
    var actions = o.athlete
      ? '<div class="recipe-actions">' +
          '<button class="btn sm primary" data-act="x-recipe-log" data-id="' + esc(recipe.id) + '" data-kind="' + (o.assigned ? 'assigned' : 'catalog') + '">Aggiungi al diario</button>' +
          '<button class="btn sm ghost" data-act="x-recipe-cook" data-id="' + esc(recipe.id) + '">Modalità cucina</button>' +
          (o.assigned ? '<button class="btn sm ghost" data-act="x-assign-remove" data-id="' + esc(recipe.id) + '">Togli</button>' : '') +
        '</div>'
      : '<div class="recipe-actions">' +
          '<button class="btn sm ghost" data-act="x-recipe-cook" data-id="' + esc(recipe.id) + '">Modalità cucina</button>' +
          (canAssignRecipes() ? '<button class="btn sm primary" data-act="x-assign" data-id="' + esc(recipe.id) + '">Assegna</button>' : '') +
          (canWriteRecipes() ? '<button class="btn sm ghost" data-act="x-recipe-edit" data-id="' + esc(recipe.id) + '">Modifica</button>' +
          '<button class="btn sm ghost danger" data-act="x-recipe-del" data-id="' + esc(recipe.id) + '">Elimina</button>' : '') +
        '</div>';
    return '<article class="card recipe-card">' +
      '<div class="card-head"><div><h2>' + esc(recipe.name) + '</h2>' +
        '<div class="hint">' + esc(recipe.meal || '') + ' · ' + esc(recipe.description || '') +
        (recipe.source && recipe.source.label ? ' · ' + esc(recipe.source.label) : '') + '</div></div>' +
        '<span class="chip">' + per.kcal + ' kcal/porzione</span></div>' +
      (recipe.image ? '<img class="recipe-photo" src="' + esc(recipe.image) + '" alt="' + esc(recipe.name) + '" loading="lazy">' : '') +
      '<div class="recipe-scale">' +
        '<label class="field"><span>Porzioni</span>' +
          '<input class="input num" type="number" min="1" max="8" step="0.5" value="' + esc(value.servings) + '" data-recipe-servings="' + esc(recipe.id) + '" aria-label="porzioni"></label>' +
        '<label class="field"><span>Kcal per porzione</span>' +
          '<input class="input num" type="number" min="100" max="1500" step="10" value="' + esc(value.target) + '" placeholder="auto" data-recipe-target="' + esc(recipe.id) + '" aria-label="kcal per porzione"></label>' +
      '</div>' +
      '<div class="recipe-meta"><b>' + per.kcal + ' kcal</b> · P ' + FC.util.num1(per.p) + ' · C ' + FC.util.num1(per.c) + ' · G ' + FC.util.num1(per.fat) +
        (factor !== 1 ? ' · grammature ×' + String(Math.round(factor * 100) / 100).replace('.', ',') : '') + '</div>' +
      (recipe.estimated ? '<div class="hint"><b>Valori nutrizionali stimati dall’assistente AI: da verificare.</b></div>' : '') +
      '<div class="recipe-ingredients">' + ingredients + '</div>' +
      (recipe.instructions ? '<details><summary class="recipe-summary">Procedimento</summary><p class="recipe-steps">' + esc(recipe.instructions) + '</p></details>' : '') +
      (!o.athlete && FC.evidence && FC.evidence.block
        ? FC.evidence.block('recipes', recipe.id, 'Le evidenze collegate si ritrovano qui, accanto alla ricetta.', { flat: true })
        : '') +
      actions +
    '</article>';
  }

  /* ---------------- vista atleta ---------------- */

  /* Ricerca a schermo fra le ricette per nome o ingrediente: vive solo in
     memoria, non cambia l'archivio e si azzera ricaricando l'app. */
  function filterRecipes(list) {
    if (!R.filterRecipes) return Array.isArray(list) ? list.slice() : [];
    return R.filterRecipes(list, ui.filter, foods());
  }

  function recipeListHtml(a) {
    var tab = ui.tab;
    var query = String(ui.filter || '').trim();
    var noMatch = query ? '<div class="empty-box">Nessuna ricetta con questo nome.</div>' : '';
    if (tab === 'assegnate') {
      var assigned = filterRecipes((a.assignedRecipes || []).slice().reverse());
      return assigned.length ? assigned.map(function (entry) {
        var pseudo = {
          id: entry.id, name: entry.name, meal: entry.meal, description: entry.note || 'Assegnata dal coach',
          servings: 1, ingredients: entry.ingredients, instructions: entry.instructions,
          estimated: entry.estimated === true,
          source: { label: 'Assegnata dal coach · ' + X.dateLabel(String(entry.assignedAt ? new Date(entry.assignedAt).toISOString().slice(0, 10) : '')) }
        };
        return recipeCard(pseudo, { athlete: true, assigned: true });
      }).join('') : (noMatch || '<div class="empty-box">Il coach non ha ancora assegnato ricette.</div>');
    }
    if (tab === 'mie') {
      var personal = filterRecipes(((state() || {}).recipes || []).filter(function (r) { return r.visibility === 'private' && r.ownerId === a.id; }));
      return personal.length ? personal.map(function (recipe) { return recipeCard(recipe, { athlete: true }); }).join('')
        : (noMatch || '<div class="empty-box">Non hai ancora ricette tue. Creane una dai pasti del diario o dagli alimenti.</div>');
    }
    var catalog = filterRecipes(((state() || {}).recipes || []).filter(function (r) { return r.visibility !== 'private'; }));
    return catalog.length ? catalog.map(function (recipe) { return recipeCard(recipe, { athlete: true }); }).join('')
      : (noMatch || '<div class="empty-box">Nessuna ricetta nel catalogo.</div>');
  }

  function athletePane(a) {
    var allAssigned = (a.assignedRecipes || []).slice().reverse();
    var allPersonal = ((state() || {}).recipes || []).filter(function (r) { return r.visibility === 'private' && r.ownerId === a.id; });
    var allCatalog = ((state() || {}).recipes || []).filter(function (r) { return r.visibility !== 'private'; });
    var tab = ui.tab;

    var header = '<div class="recipe-pane">' +
      '<div class="notice">' + (a.restrictions ? 'Le tue restrizioni: ' + esc(a.restrictions) + '. ' : '') +
        'Verifica ingredienti, allergeni e contaminazioni sull’etichetta; dati non dichiarati non significano assenza di allergeni.</div>' +
      '<section class="card recipe-head"><div class="card-head"><div><h2>Ricette</h2>' +
        '<div class="hint">Il coach ne assegna alcune adattate ai tuoi fabbisogni; puoi anche crearne una dai tuoi pasti.</div></div>' +
        '<div class="recipe-actions"><button class="btn primary sm" data-act="x-recipe-generator">Crea una ricetta</button>' +
          '<button class="btn ghost sm" data-act="x-recipe-link">Importa da link</button>' +
          '<button class="btn ghost sm" data-act="x-recipe-photo">Da foto con l’AI</button></div></div>' +
      '<div class="tabs recipe-tabs">' +
        ['assegnate', 'catalogo', 'mie'].map(function (id) {
          var labels = { assegnate: 'Assegnate (' + allAssigned.length + ')', catalogo: 'Catalogo (' + allCatalog.length + ')', mie: 'Mie (' + allPersonal.length + ')' };
          return '<button data-act="x-recipes-tab" data-tab="' + id + '" class="' + (tab === id ? 'on' : '') + '">' + labels[id] + '</button>';
        }).join('') +
      '</div>' +
      '<label class="field recipe-search"><span>Cerca per nome o ingrediente</span>' +
        '<input class="input" id="xRecipeFilter" type="search" placeholder="Scrivi per cercare…" value="' + esc(ui.filter) + '" autocomplete="off"></label>' +
      '</section>';

    return header + '<div id="xRecipeList" class="recipe-list">' + recipeListHtml(a) + '</div></div>';
  }

  function logRecipe(recipeId, kind) {
    var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
    if (!a) return;
    var recipe = kind === 'assigned'
      ? (a.assignedRecipes || []).filter(function (x) { return x.id === recipeId; })[0]
      : recipes().filter(function (x) { return x.id === recipeId; })[0];
    if (!recipe) { X.toast('Ricetta non trovata', true); return; }
    var factor = kind === 'assigned' ? 1 : factorOf(recipe);
    var scaled = kind === 'assigned' ? recipe : R.scale(recipe, factor);
    var meal = R.MEALS.indexOf(scaled.meal) >= 0 ? scaled.meal : 'Pranzo';
    var items = (scaled.ingredients || []).filter(function (ing) {
      return ing.foodId && foodById(ing.foodId);
    });
    if (!items.length) { X.toast('Questa ricetta non ha alimenti collegati alla libreria', true); return; }
    var index = 0;
    function next() {
      if (index >= items.length) {
        X.toast('Ricetta aggiunta al diario (' + items.length + ' voci)');
        X.render();
        return;
      }
      var ing = items[index];
      index += 1;
      api('POST', '/api/food-log', { foodId: ing.foodId, grams: ing.grams, meal: meal, date: X.today() }).then(function (r) {
        if (r.ok && r.entry) {
          a.foodLog = a.foodLog || [];
          a.foodLog.push(r.entry);
        }
        next();
      }).catch(function () { next(); });
    }
    next();
  }

  /* ---------------- generatore ---------------- */

  function generatorModal(prefillMeal) {
    var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
    ui.generator = { meal: prefillMeal || 'Pranzo', items: [], preview: null, name: '' };
    if (prefillMeal && a) {
      /* Se il pasto esiste già nel diario, si parte dai suoi alimenti. */
      (a.foodLog || []).filter(function (l) { return l.date === X.today() && l.meal === prefillMeal && l.foodId; })
        .forEach(function (l) {
          ui.generator.items.push({ foodId: l.foodId, grams: Number(l.grams) || 100 });
        });
    }
    openGenerator();
  }

  function openGenerator() {
    var mealOptions = R.MEALS.map(function (meal) {
      return '<option value="' + esc(meal) + '"' + (ui.generator.meal === meal ? ' selected' : '') + '>' + esc(meal) + '</option>';
    }).join('');
    var itemsHtml = ui.generator.items.map(function (item, index) {
      var food = foodById(item.foodId);
      return '<div class="item-row" data-gen-item="' + index + '">' +
        '<span class="fname">' + esc(food ? food.name : 'alimento') + '</span>' +
        '<input class="input num" type="number" min="1" step="5" value="' + item.grams + '" data-gen-grams="' + index + '" style="width:90px">' +
        '<span class="unit">g</span>' +
        '<button class="btn ghost sm" data-act="x-gen-remove" data-index="' + index + '">×</button></div>';
    }).join('') || '<div class="empty">Nessun alimento: aggiungine almeno uno.</div>';

    var preview = '';
    if (ui.generator.preview) {
      var p = ui.generator.preview;
      var macros = R.computeMacros(p, foods());
      preview = '<div class="notice"><b>' + esc(p.name) + '</b><br>' +
        'Porzione: ' + macros.kcal + ' kcal · P ' + FC.util.num1(macros.p) + ' · C ' + FC.util.num1(macros.c) + ' · G ' + FC.util.num1(macros.fat) +
        '<div class="ing-list" style="margin-top:8px">' + p.ingredients.map(function (ing) {
          var f=foods().find(function(f){return f.id===ing.foodId;});
      var info=window.FCProductView&&f?'<details><summary>Fonte e allergeni</summary>'+FCProductView.quality(f,(FC.getState().athletes.find(function(a){return a.id===FC.getMe().athleteId;}))||{})+'</details>':'';
      return info + '<div class="ing-line"><span>' + esc(ingredientName(ing)) + '</span><b>' + ing.grams + ' g</b></div>';
        }).join('') + '</div>' +
        '<p class="steps">' + esc(p.instructions) + '</p></div>' +
        '<label class="field"><span>Nome della ricetta</span><input class="input" id="xGenName" value="' + esc(ui.generator.name || p.name) + '"></label>';
    }

    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Generatore</span><h2 style="margin-top:8px">Crea una ricetta</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Componi la ricetta dagli alimenti che usi davvero: le grammature restano modificabili e i macro si calcolano da soli.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Pasto</span><select class="input" id="xGenMeal" data-xchange>' + mealOptions + '</select></label>' +
        '<label class="field"><span>Aggiungi alimento</span>' +
          '<input class="input" id="xGenSearch" list="xGenFoods" placeholder="Scrivi per cercare…" data-xchange>' +
          '<datalist id="xGenFoods">' + foods().slice(0, 400).map(function (f) {
            return '<option value="' + esc(f.name) + '"></option>';
          }).join('') + '</datalist>' +
        '</label>' +
      '</div>' +
      '<div class="chan-pills">' +
        '<button class="btn sm" data-act="x-gen-from-diary">Da un pasto del diario</button>' +
        '<button class="btn sm ghost" data-act="x-gen-add">Aggiungi alimento</button>' +
      '</div>' +
      '<div style="margin-top:10px">' + itemsHtml + '</div>' +
      '<div class="row wrap" style="gap:8px;margin-top:10px">' +
        '<button class="btn" data-act="x-gen-preview">Genera la ricetta</button>' +
        (ui.generator.preview ? '<button class="btn primary" data-act="x-gen-save">Salva ricetta</button>' : '') +
      '</div>' +
      preview
    );
  }

  function genFromDiary() {
    var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
    if (!a) return;
    var days = ['oggi', 'ieri'];
    var found = 0;
    [0, 1].forEach(function (offset) {
      if (found) return;
      var date = new Date();
      date.setDate(date.getDate() - offset);
      var key = FC.util.dateStr(date);
      var logs = (a.foodLog || []).filter(function (l) { return l.date === key && l.foodId; });
      if (!logs.length) return;
      /* Gli alimenti di un solo pasto: prendere tutto il giorno mescolerebbe
         colazione e cena in un'unica ricetta. */
      var meal = R.MEALS.indexOf(logs[0].meal) >= 0 ? logs[0].meal : '';
      var picked = meal ? logs.filter(function (l) { return l.meal === meal; }) : logs;
      ui.generator.items = picked.map(function (l) { return { foodId: l.foodId, grams: Number(l.grams) || 100 }; });
      if (meal) ui.generator.meal = meal;
      found = 1;
      X.toast('Alimenti presi dal diario di ' + days[offset]);
    });
    if (!found) X.toast('Nessun alimento con id nel diario: aggiungine uno a mano', true);
    openGenerator();
  }

  function genAdd(name) {
    var query = String(name || '').trim().toLowerCase();
    if (!query) { X.toast('Scrivi il nome dell’alimento', true); return; }
    var list = foods();
    var match = list.filter(function (f) { return String(f.name).toLowerCase().indexOf(query) >= 0; })[0];
    if (!match) { X.toast('Alimento non trovato nella libreria', true); return; }
    ui.generator.items.push({ foodId: match.id, grams: 100 });
    openGenerator();
  }

  function genPreview() {
    var built = R.generateFromMeal(ui.generator.meal, ui.generator.items, foods());
    if (!built) { X.toast('Aggiungi almeno un alimento con grammatura', true); return; }
    ui.generator.preview = built;
    ui.generator.name = built.name;
    openGenerator();
  }

  function genSave() {
    var p = ui.generator.preview;
    if (!p) return;
    var nameInput = X.byId('xGenName');
    var name = (nameInput ? nameInput.value : (ui.generator.name || p.name)).trim();
    if (name.length < 2) { X.toast('Serve un nome', true); return; }
    api('POST', '/api/recipes', {
      name: name,
      meal: p.meal,
      description: p.description,
      ingredients: p.ingredients,
      instructions: p.instructions,
      servings: 1,
      tags: ['generata']
    }).then(function (r) {
      var s = state();
      if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
      else if (s && r.recipe) { s.recipes = s.recipes || []; s.recipes.push(r.recipe); }
      FC.util.closeModal();
      ui.tab = 'mie';
      X.render();
      X.toast('Ricetta salvata');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  /* ---------------- vista coach ---------------- */

  function coachView(host) {
    if (!host) return;
    var list = recipes();
    var tab = ui.coachTab;
    var catalog = list.filter(function (r) { return r.visibility !== 'private'; });
    var personal = list.filter(function (r) { return r.visibility === 'private'; });
    var header = '<div class="page-head"><div><h1>Ricette</h1>' +
      '<div class="sub">Catalogo pronto con porzioni e procedimento, ricette dei tuoi atleti e importazione da TheMealDB. Le grammature si adattano ai fabbisogni.</div></div>' +
      '<div class="head-tools">' + (canWriteRecipes()
        ? '<button class="btn" data-act="x-recipe-new">+ Nuova ricetta</button>' +
          '<button class="btn ghost" data-act="x-recipe-link">Importa da link</button>' +
          '<button class="btn ghost" data-act="x-recipe-photo">Da foto con l’AI</button>' +
          '<button class="btn ghost" data-act="x-catalog-online">Cerca online</button>'
        : '<span class="hint">Il catalogo lo scrive il nutrizionista: il coach lo legge e lo usa.</span>') + '</div></div>' +
      '<div class="tabs">' +
        '<button data-act="x-coach-tab" data-tab="catalogo" class="' + (tab === 'catalogo' ? 'on' : '') + '">Catalogo (' + catalog.length + ')</button>' +
        '<button data-act="x-coach-tab" data-tab="atleti" class="' + (tab === 'atleti' ? 'on' : '') + '">Degli atleti (' + personal.length + ')</button>' +
        '<button data-act="x-coach-tab" data-tab="online" class="' + (tab === 'online' ? 'on' : '') + '">Online</button>' +
      '</div>';

    var body = '';
    if (tab === 'online') {
      body = '<div class="card"><div class="card-head"><h2>Catalogo internazionale</h2><span class="chip">TheMealDB · gratuito</span></div>' +
        '<div class="row wrap" style="gap:8px">' +
          '<input class="input grow" id="xRecipeQuery" placeholder="Cerca: pasta, chicken, risotto…" style="max-width:320px" value="' + esc(ui.search) + '">' +
          '<button class="btn primary" data-act="x-recipe-search">Cerca</button>' +
          '<button class="btn ghost" data-act="x-recipe-search-italian">Cucina italiana</button>' +
        '</div>' +
        (ui.searchLoading ? '<div class="empty" style="margin-top:10px">Ricerca in corso…</div>' : '') +
        (ui.searchError ? '<div class="notice" style="margin-top:10px;border-color:var(--danger);color:var(--danger)">' + esc(ui.searchError) + '</div>' : '') +
        '<div style="margin-top:12px">' + (ui.searchResults.length ? ui.searchResults.map(function (recipe, index) {
          return '<article class="card flat"><div class="card-head"><div><h2>' + esc(recipe.name) + '</h2>' +
            '<div class="hint">' + esc(recipe.description || '') + ' · ' + recipe.ingredients.length + ' ingredienti</div></div>' +
            (canWriteRecipes() ? '<button class="btn primary sm" data-act="x-recipe-import" data-index="' + index + '">Importa</button>' : '') + '</div>' +
            '<details><summary class="hint" style="cursor:pointer">Ingredienti</summary>' +
            recipe.ingredients.map(function (ing) {
              var f=foods().find(function(f){return f.id===ing.foodId;});
      var info=window.FCProductView&&f?'<details><summary>Fonte e allergeni</summary>'+FCProductView.quality(f,(FC.getState().athletes.find(function(a){return a.id===FC.getMe().athleteId;}))||{})+'</details>':'';
      return info + '<div class="ing-line"><span>' + esc(ing.name) + (ing.foodId ? ' ✓' : ' · da collegare') + '</span><b>' + ing.grams + ' g</b></div>';
            }).join('') + '</details></article>';
        }).join('') : '<div class="empty">Apri la ricerca per vedere le ricette pronte.</div>') + '</div></div>';
    } else {
      var rows = tab === 'atleti' ? personal : catalog;
      body = rows.length ? rows.map(function (recipe) { return recipeCard(recipe); }).join('')
        : '<div class="empty-box">Nessuna ricetta in questa sezione.</div>';
    }
    host.innerHTML = header + body;
  }

  function assignModal(recipeId) {
    var recipe = recipes().filter(function (r) { return r.id === recipeId; })[0];
    if (!recipe) return;
    var athletes = (state().athletes || []);
    var macros = R.computeMacros(recipe, foods());
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Assegnazione</span><h2 style="margin-top:8px">' + esc(recipe.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">La ricetta viene copiata nello storico dell’atleta con le grammature adattate: resta identica anche se il catalogo cambia.</p>' +
      '<label class="field"><span>Atleta</span><select class="input" id="xAssignAthlete">' +
        athletes.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.name) + ' · base ' + a.base + ' kcal</option>'; }).join('') +
      '</select></label>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Fattore porzione</span><input class="input num" id="xAssignFactor" type="number" min="0.4" max="3" step="0.05" value="1">' +
          '<small class="hint">1 = porzione della ricetta (' + macros.perServing.kcal + ' kcal)</small></label>' +
        '<label class="field"><span>Nota per l’atleta</span><input class="input" id="xAssignNote" placeholder="es. da mangiare 3 ore prima della gara"></label>' +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-assign-save" data-id="' + esc(recipeId) + '">Assegna</button></div>'
    );
  }

  function saveAssignment(recipeId) {
    var athleteId = (X.byId('xAssignAthlete') || {}).value || '';
    var factor = Number((X.byId('xAssignFactor') || {}).value) || 1;
    var note = (X.byId('xAssignNote') || {}).value || '';
    api('POST', '/api/recipes/assign', { recipeId: recipeId, athleteId: athleteId, factor: factor, note: note }).then(function (r) {
      var target = X.athleteById(athleteId);
      var created = (r.created || [])[0];
      if (target && created && created.assignment) {
        target.assignedRecipes = target.assignedRecipes || [];
        target.assignedRecipes.push(created.assignment);
      }
      FC.util.closeModal();
      X.render();
      X.toast('Ricetta assegnata');
    }).catch(function (error) { X.toast((error && error.message) || 'Non assegnata', true); });
  }

  function searchOnline(italian) {
    ui.searchLoading = true;
    ui.searchError = '';
    ui.searchResults = [];
    if (italian) ui.search = '';
    coachView(X.byId('view-ricette'));
    var query = italian ? '' : ((X.byId('xRecipeQuery') || {}).value || ui.search || '');
    ui.search = query;
    api('GET', '/api/recipes/search?q=' + encodeURIComponent(query)).then(function (r) {
      ui.searchLoading = false;
      ui.searchResults = Array.isArray(r.recipes) ? r.recipes : [];
      coachView(X.byId('view-ricette'));
    }).catch(function (error) {
      ui.searchLoading = false;
      ui.searchError = (error && error.message) || 'Ricerca non disponibile';
      coachView(X.byId('view-ricette'));
    });
  }

  function importRecipe(index) {
    var recipe = ui.searchResults[index];
    if (!recipe) return;
    api('POST', '/api/recipes/import', recipe).then(function (r) {
      var s = state();
      if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
      ui.coachTab = 'catalogo';
      X.render();
      X.toast('Ricetta importata: collega gli ingredienti con "Modifica"');
    }).catch(function (error) { X.toast((error && error.message) || 'Non importata', true); });
  }

  function editorModal(recipeId) {
    var recipe = recipeId ? recipes().filter(function (r) { return r.id === recipeId; })[0] : null;
    var data = recipe || { name: '', meal: 'Pranzo', description: '', servings: 1, instructions: '', ingredients: [], tags: [] };
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Ricetta</span><h2 style="margin-top:8px">' + (recipe ? 'Modifica' : 'Nuova ricetta') + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Nome</span><input class="input" id="xRecName" value="' + esc(data.name) + '"></label>' +
        '<label class="field"><span>Pasto</span><select class="input" id="xRecMeal">' + R.MEALS.map(function (m) {
          return '<option value="' + esc(m) + '"' + (data.meal === m ? ' selected' : '') + '>' + esc(m) + '</option>';
        }).join('') + '</select></label>' +
      '</div>' +
      '<label class="field"><span>Descrizione</span><input class="input" id="xRecDesc" value="' + esc(data.description || '') + '"></label>' +
      '<label class="field"><span>Ingredienti (uno per riga: nome e grammi)</span>' +
        '<textarea class="input" id="xRecIngredients" rows="6" style="font-family:ui-monospace,Menlo,monospace;font-size:12px">' +
        esc((data.ingredients || []).map(function (ing) { return (ing.foodId ? (foodById(ing.foodId) || {}).name : ing.name) + ' ' + ing.grams; }).join('\n')) +
        '</textarea><small class="hint">I nomi che corrispondono alla libreria vengono collegati; gli altri restano ingredienti liberi.</small></label>' +
      '<label class="field"><span>Procedimento</span><textarea class="input" id="xRecInstructions" rows="4">' + esc(data.instructions || '') + '</textarea></label>' +
      '<div class="row" style="justify-content:flex-end;gap:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-recipe-save" data-id="' + esc(recipeId || '') + '">Salva</button></div>'
    );
  }

  function parseIngredientLines(text) {
    var list = foods();
    return String(text || '').split('\n').map(function (line) {
      var match = line.trim().match(/^(.*?)[\s:]+(\d+(?:[.,]\d+)?)\s*(?:g|gr|grammi)?$/i);
      if (!match) return null;
      var name = match[1].trim().toLowerCase();
      var grams = Number(String(match[2]).replace(',', '.'));
      if (!name || !isFinite(grams) || grams <= 0) return null;
      var food = list.filter(function (f) { return String(f.name).toLowerCase() === name; })[0] ||
        list.filter(function (f) { return String(f.name).toLowerCase().indexOf(name) >= 0; })[0];
      return food ? { foodId: food.id, grams: grams } : { foodId: '', name: match[1].trim(), grams: grams };
    }).filter(Boolean);
  }

  function saveRecipeEditor(recipeId) {
    var payload = {
      name: (X.byId('xRecName') || {}).value || '',
      meal: (X.byId('xRecMeal') || {}).value || 'Pranzo',
      description: (X.byId('xRecDesc') || {}).value || '',
      ingredients: parseIngredientLines((X.byId('xRecIngredients') || {}).value || ''),
      instructions: (X.byId('xRecInstructions') || {}).value || ''
    };
    if (payload.name.trim().length < 2) { X.toast('Serve un nome', true); return; }
    if (!payload.ingredients.length) { X.toast('Serve almeno un ingrediente con i grammi', true); return; }
    var request = recipeId
      ? api('PUT', '/api/recipes', Object.assign({ id: recipeId }, payload))
      : api('POST', '/api/recipes', payload);
    request.then(function (r) {
      var s = state();
      if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
      FC.util.closeModal();
      X.render();
      X.toast('Ricetta salvata');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function deleteRecipe(recipeId) {
    FC.util.confirmDialog('Eliminare la ricetta?', 'Le assegnazioni già fatte restano nello storico degli atleti.', 'Elimina', function () {
      api('DELETE', '/api/recipes', { id: recipeId }).then(function (r) {
        var s = state();
        if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
        X.render();
        X.toast('Ricetta eliminata');
      }).catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
    });
  }

  function removeAssignment(assignmentId) {
    api('DELETE', '/api/recipes/assign', { id: assignmentId }).then(function () {
      var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
      if (a) a.assignedRecipes = (a.assignedRecipes || []).filter(function (x) { return x.id !== assignmentId; });
      X.render();
      X.toast('Ricetta rimossa');
    }).catch(function (error) { X.toast((error && error.message) || 'Non rimossa', true); });
  }

  /* ---------------- importazione da link ---------------- */

  /* Il server legge la pagina e restituisce una bozza (schema.org ld+json o
     microdata): l'utente controlla i campi e solo allora salva la ricetta.
     Gli allergeni sono una segnalazione automatica, mai una dichiarazione di
     sicurezza. */
  function linkImportModal() {
    var s = ui.link;
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Da link</span><h2 style="margin-top:8px">Importa una ricetta da link</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Incolla l’indirizzo di una pagina di ricetta: il server legge i dati strutturati schema.org (ld+json o microdata). Nulla viene salvato finché non confermi.</p>' +
      '<label class="field"><span>Indirizzo della ricetta</span>' +
        '<input class="input" id="xImpUrl" type="url" inputmode="url" autocomplete="off" placeholder="https://…" value="' + esc(s.url) + '"></label>' +
      (s.error ? '<div class="notice" role="alert" style="border-color:var(--danger);color:var(--danger)">' + esc(s.error) + '</div>' : '') +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-imp-fetch">' + (s.loading ? 'Lettura in corso…' : 'Estrai ricetta') + '</button></div>'
    );
  }

  function linkImportFetch() {
    var input = X.byId('xImpUrl');
    var url = String((input ? input.value : ui.link.url) || '').trim();
    ui.link.url = url;
    if (!url) {
      ui.link.error = 'Incolla l’indirizzo di una ricetta';
      ui.link.loading = false;
      linkImportModal();
      return;
    }
    ui.link.error = '';
    ui.link.loading = true;
    linkImportModal();
    api('POST', '/api/recipes/import-link', { url: url }).then(function (r) {
      ui.link.loading = false;
      if (!r || !r.draft) {
        ui.link.error = 'La pagina non ha restituito una ricetta';
        linkImportModal();
        return;
      }
      ui.link.draft = r.draft;
      linkReviewModal();
    }).catch(function (error) {
      ui.link.loading = false;
      ui.link.error = (error && error.message) || 'Importazione non riuscita';
      linkImportModal();
    });
  }

  function allergenNoticeHtml(draft) {
    var list = Array.isArray(draft.allergens) ? draft.allergens : [];
    var rows = list.map(function (row) {
      return row.allergen + (row.ingredients && row.ingredients.length ? ' (' + row.ingredients.join(', ') + ')' : '');
    }).join('; ');
    return '<div class="notice">' +
      (rows ? '<b>Possibili allergeni:</b> ' + esc(rows) + '. '
        : '<b>Allergeni:</b> nessuno riconosciuto automaticamente nei nomi degli ingredienti. ') +
      esc(draft.allergenNotice || 'Segnalazione automatica: non dichiara la ricetta sicura — verifica etichette, contaminazioni e fonte.') +
      '</div>';
  }

  function linkReviewModal() {
    var d = ui.link.draft || {};
    var lines = (d.ingredients || []).map(function (ing) { return ing.name + ' ' + ing.grams; }).join('\n');
    var preview = d.imagePreview && /^data:image\/(?:png|jpeg|webp|gif|avif);base64,/i.test(d.imagePreview)
      ? '<img class="recipe-photo" src="' + esc(d.imagePreview) + '" alt="Anteprima immagine della ricetta">'
      : '';
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Da link</span><h2 style="margin-top:8px">Controlla la ricetta</h2>' +
        '<div class="hint">' + esc((d.source && d.source.label) || '') + '</div></div>' +
        '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Controlla e correggi quello che la pagina dichiara prima di salvare. Le grammature sono stimate quando la fonte non le dichiara.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Nome</span><input class="input" id="xImpName" value="' + esc(d.name || '') + '"></label>' +
        '<label class="field"><span>Pasto</span><select class="input" id="xImpMeal">' + R.MEALS.map(function (m) {
          return '<option value="' + esc(m) + '"' + (m === 'Pranzo' ? ' selected' : '') + '>' + esc(m) + '</option>';
        }).join('') + '</select></label>' +
      '</div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Porzioni</span><input class="input num" id="xImpServings" type="number" min="1" max="20" step="1" value="' + esc(d.servings == null ? '' : d.servings) + '" placeholder="non indicate"></label>' +
        '<label class="field"><span>Immagine (indirizzo https)</span><input class="input" id="xImpImage" type="url" value="' + esc(d.image || '') + '" placeholder="nessuna immagine"></label>' +
      '</div>' +
      (preview || '<div class="hint">La pagina non dichiara un’immagine: puoi lasciare vuoto o incollare un indirizzo https.</div>') +
      '<label class="field"><span>Ingredienti (uno per riga: nome e grammi)</span>' +
        '<textarea class="input" id="xImpIngredients" rows="8" style="font-family:ui-monospace,Menlo,monospace;font-size:12px">' + esc(lines) + '</textarea>' +
        '<small class="hint">Le grammature mancanti sono stimate: correggile prima di salvare.</small></label>' +
      '<label class="field"><span>Procedimento</span><textarea class="input" id="xImpInstructions" rows="6">' + esc(d.instructions || '') + '</textarea></label>' +
      allergenNoticeHtml(d) +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-imp-save">Salva ricetta</button></div>'
    );
  }

  function linkImportSave() {
    var d = ui.link.draft || {};
    var name = String((X.byId('xImpName') || {}).value || '').trim();
    if (name.length < 2) { X.toast('Serve un nome', true); return; }
    var ingredients = parseIngredientLines((X.byId('xImpIngredients') || {}).value || '');
    if (!ingredients.length) { X.toast('Serve almeno un ingrediente con i grammi', true); return; }
    var servingsValue = Number((X.byId('xImpServings') || {}).value);
    var servings = Math.max(1, Math.min(20, isFinite(servingsValue) && servingsValue > 0 ? Math.round(servingsValue) : 1));
    var image = String((X.byId('xImpImage') || {}).value || '').trim().slice(0, 500);
    if (!/^https:\/\/\S+$/i.test(image)) image = '';
    var payload = {
      name: name,
      meal: (X.byId('xImpMeal') || {}).value || 'Pranzo',
      description: '',
      ingredients: ingredients,
      instructions: String((X.byId('xImpInstructions') || {}).value || '').slice(0, 4000),
      servings: servings,
      tags: ['importata'],
      image: image,
      source: {
        type: 'link',
        label: (d.source && d.source.label) || '',
        url: (d.source && d.source.url) || ui.link.url
      }
    };
    api('POST', '/api/recipes', payload).then(function (r) {
      var s = state();
      if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
      else if (s && r.recipe) { s.recipes = s.recipes || []; s.recipes.push(r.recipe); }
      FC.util.closeModal();
      var athlete = typeof FC.getRole === 'function' && FC.getRole() === 'atleta';
      if (athlete) ui.tab = 'mie'; else ui.coachTab = 'catalogo';
      X.render();
      X.toast('Ricetta importata');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  /* ---------------- ricetta da una foto con l'assistente AI ---------------- */

  /* La foto va al fornitore AI scelto dalla persona, con la sua chiave; il
     server non la conserva e restituisce una bozza con nome, ingredienti,
     procedimento e una stima nutrizionale. Nulla entra nel ricettario finché
     l'utente non corregge e preme «Salva ricetta»: i valori stimati restano
     marcati da verificare. */
  function photoRecipeRound1(value) {
    return Math.round((Number(value) || 0) * 10) / 10;
  }

  function photoNumberField(label, id, value, step) {
    return '<label class="field"><span>' + esc(label) + '</span>' +
      '<input class="input num" id="' + esc(id) + '" type="number" min="0" step="' + esc(step) + '" value="' +
      esc(value === null || value === undefined ? '' : String(value)) + '"></label>';
  }

  function photoRecipeModal() {
    var s = ui.photo;
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Da foto con l’AI</span><h2 style="margin-top:8px">Ricetta da una foto</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Scegli la foto di una ricetta o di un piatto: l’assistente propone nome, ingredienti con grammature, procedimento e una stima nutrizionale da verificare. La foto va al fornitore AI con la chiave personale impostata in Profilo → Il mio assistente AI e non si conserva sul server. Nulla entra nel ricettario finché non confermi.</p>' +
      '<div class="health-actions-row">' +
        '<label class="btn ghost health-file">Scegli foto<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" id="xRecPhoto"></label>' +
        '<button type="button" class="btn sm ghost" data-act="x-recipe-photo-clear"' + (s.photo ? '' : ' hidden') + '>Togli foto</button>' +
      '</div>' +
      '<div class="hint" role="status" id="xRecPhotoState">' + esc(s.photoName ? 'Foto pronta: ' + s.photoName : 'Nessuna foto scelta.') + '</div>' +
      (s.photo ? '<img class="ai-meal-photo" id="xRecPhotoPreview" alt="Foto della ricetta scelta" src="' + esc(s.photo) + '">' : '') +
      (s.error ? '<div class="notice" role="alert" style="border-color:var(--danger);color:var(--danger)">' + esc(s.error) + '</div>' : '') +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-recipe-photo-run"' + (!s.photo || s.busy ? ' disabled' : '') + '>' + (s.busy ? 'L’assistente sta leggendo…' : 'Proponi la ricetta') + '</button></div>'
    );
  }

  function fitRecipePhoto(dataUrl, done) {
    var image = new Image();
    image.onload = function () {
      try {
        var max = 1280;
        var w = image.naturalWidth || image.width || 1;
        var h = image.naturalHeight || image.height || 1;
        var scale = Math.min(1, max / Math.max(w, h));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        var ctx = canvas.getContext('2d');
        if (!ctx) { done(dataUrl); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        var jpeg = canvas.toDataURL('image/jpeg', 0.82);
        done(jpeg && /^data:image\/jpeg/.test(jpeg) && jpeg.length < dataUrl.length ? jpeg : dataUrl);
      } catch (e) { done(dataUrl); }
    };
    image.onerror = function () { done(dataUrl); };
    image.src = dataUrl;
  }

  function readRecipePhoto(input) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    if (!/^image\//.test(String(file.type || ''))) { X.toast('Scegli una foto (JPEG, PNG o WebP)', true); input.value = ''; return; }
    if (file.size > 15 * 1024 * 1024) { X.toast('Foto troppo grande: il limite è 15 MB', true); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function (event) {
      var dataUrl = String((event && event.target && event.target.result) || '');
      fitRecipePhoto(dataUrl, function (ready) {
        if (ready.length > 2800000) { X.toast('Foto troppo grande: scegline una più piccola', true); return; }
        ui.photo.photo = ready;
        ui.photo.photoName = String(file.name || 'foto').slice(0, 80);
        ui.photo.error = '';
        photoRecipeModal();
      });
    };
    reader.onerror = function () { X.toast('Foto non leggibile: riprova', true); };
    reader.readAsDataURL(file);
    input.value = '';
  }

  function photoRecipeRun() {
    var s = ui.photo;
    if (s.busy) return;
    if (!s.photo) { s.error = 'Scegli una foto della ricetta o del piatto'; photoRecipeModal(); return; }
    s.error = '';
    s.busy = true;
    photoRecipeModal();
    api('POST', '/api/ai/recipe', { image: s.photo }).then(function (r) {
      s.busy = false;
      var items = r && Array.isArray(r.ingredients) ? r.ingredients : [];
      if (!items.length) {
        s.error = 'L’assistente non ha proposto una ricetta utilizzabile: riprova con una foto più chiara.';
        photoRecipeModal();
        return;
      }
      s.draft = {
        name: String(r.name || ''),
        servings: r.servings === null || r.servings === undefined ? null : Number(r.servings) || null,
        ingredients: items.map(function (item) {
          var macro = function (key) { return item[key] === null || item[key] === undefined ? null : Number(item[key]); };
          return {
            name: String(item.name || ''),
            grams: Number(item.grams) || 0,
            kcal: macro('kcal'),
            p: macro('p'),
            c: macro('c'),
            fat: macro('fat'),
            confidence: item.confidence === undefined ? null : item.confidence,
            per100: item.per100 && typeof item.per100 === 'object' ? item.per100 : null
          };
        }),
        instructions: String(r.instructions || ''),
        note: String(r.note || ''),
        nutrition: r.nutrition && typeof r.nutrition === 'object' ? r.nutrition : null
      };
      photoRecipeReviewModal();
    }).catch(function (error) {
      s.busy = false;
      s.error = (error && error.message) || 'Proposta non riuscita';
      photoRecipeModal();
    });
  }

  function photoRowsHtml(draft) {
    return (draft.ingredients || []).map(function (item, index) {
      var conf = item.confidence === null || item.confidence === undefined
        ? ''
        : '<div class="health-meta">confidenza ' + Math.round(Number(item.confidence) * 100) + '%</div>';
      return '<div class="ai-meal-row" data-photo-row="' + index + '">' +
        '<div class="health-row"><div class="health-main"><b>Voce ' + (index + 1) + '</b>' + conf + '</div>' +
          '<div class="health-chips"><button type="button" class="btn sm ghost danger" data-act="x-photo-remove" data-photo-index="' + index + '" aria-label="Togli la voce ' + (index + 1) + '">Togli</button></div></div>' +
        '<div class="health-form-grid">' +
          '<label class="field"><span>Ingrediente</span><input class="input" id="xPhotoName' + index + '" type="text" maxlength="80" value="' + esc(item.name || '') + '"></label>' +
          photoNumberField('Grammi', 'xPhotoGrams' + index, item.grams, '1') +
          photoNumberField('kcal', 'xPhotoKcal' + index, item.kcal, '1') +
          photoNumberField('Proteine (g)', 'xPhotoP' + index, item.p, '0.1') +
          photoNumberField('Carboidrati (g)', 'xPhotoC' + index, item.c, '0.1') +
          photoNumberField('Grassi (g)', 'xPhotoFat' + index, item.fat, '0.1') +
        '</div></div>';
    }).join('');
  }

  function photoRecipeReviewModal() {
    var d = ui.photo.draft || {};
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Da foto con l’AI</span><h2 style="margin-top:8px">Controlla la ricetta</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Controlla e correggi nome, ingredienti, grammature, procedimento e valori <b>stimati da verificare</b>: l’assistente propone una stima, non un valore misurato. Nulla entra nel ricettario finché non premi «Salva ricetta».</p>' +
      '<label class="field"><span>Nome</span><input class="input" id="xPhotoRecName" value="' + esc(d.name || '') + '"></label>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Pasto</span><select class="input" id="xPhotoRecMeal">' + R.MEALS.map(function (m) {
          return '<option value="' + esc(m) + '"' + (m === 'Pranzo' ? ' selected' : '') + '>' + esc(m) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field"><span>Porzioni</span><input class="input num" id="xPhotoRecServings" type="number" min="1" max="20" step="1" value="' + esc(d.servings == null ? '' : d.servings) + '" placeholder="non indicate"></label>' +
      '</div>' +
      '<div class="section-title">Ingredienti proposti: correggi e conferma</div>' +
      photoRowsHtml(d) +
      '<p class="hint" id="xPhotoRecTotal"></p>' +
      (d.note ? '<p class="hint">' + esc(d.note) + '</p>' : '') +
      '<label class="field"><span>Procedimento</span><textarea class="input" id="xPhotoRecInstructions" rows="5">' + esc(d.instructions || '') + '</textarea></label>' +
      '<div class="notice"><b>Valori stimati da verificare.</b> L’assistente AI ha proposto una stima nutrizionale: correggila e controllala prima di salvare. La ricetta salvata resta marcata come stimata da verificare.</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-recipe-photo-save">Salva ricetta</button></div>'
    );
    updatePhotoRecipeTotals();
  }

  function photoCollectRows() {
    var d = ui.photo.draft || {};
    var list = Array.isArray(d.ingredients) ? d.ingredients : [];
    return list.map(function (base, index) {
      var value = function (id) {
        var el = X.byId(id);
        return String((el && el.value) || '').trim();
      };
      var number = function (id) {
        var text = value(id);
        if (!text) return null;
        var n = Number(text.replace(',', '.'));
        return isFinite(n) ? n : null;
      };
      return {
        name: value('xPhotoName' + index).slice(0, 80),
        grams: number('xPhotoGrams' + index),
        kcal: number('xPhotoKcal' + index),
        p: number('xPhotoP' + index),
        c: number('xPhotoC' + index),
        fat: number('xPhotoFat' + index),
        confidence: base && base.confidence !== undefined ? base.confidence : null,
        per100: base && base.per100 ? base.per100 : null
      };
    });
  }

  function photoScaleRow(index) {
    var d = ui.photo.draft || {};
    var base = d.ingredients && d.ingredients[index] ? d.ingredients[index].per100 : null;
    var gramsEl = X.byId('xPhotoGrams' + index);
    var grams = Number(String((gramsEl && gramsEl.value) || '').replace(',', '.'));
    if (!base || !isFinite(grams) || grams <= 0) return;
    var set = function (id, value) {
      var el = X.byId(id);
      if (el) el.value = String(value);
    };
    set('xPhotoKcal' + index, Math.round((Number(base.kcal) || 0) * grams / 100));
    set('xPhotoP' + index, photoRecipeRound1((Number(base.p) || 0) * grams / 100));
    set('xPhotoC' + index, photoRecipeRound1((Number(base.c) || 0) * grams / 100));
    set('xPhotoFat' + index, photoRecipeRound1((Number(base.fat) || 0) * grams / 100));
  }

  function updatePhotoRecipeTotals() {
    var host = X.byId('xPhotoRecTotal');
    if (!host) return;
    var rows = photoCollectRows();
    var sum = rows.reduce(function (acc, row) {
      acc.kcal += row.kcal || 0;
      acc.p += row.p || 0;
      acc.c += row.c || 0;
      acc.fat += row.fat || 0;
      return acc;
    }, { kcal: 0, p: 0, c: 0, fat: 0 });
    var servingsEl = X.byId('xPhotoRecServings');
    var servings = Math.max(1, Number(servingsEl && servingsEl.value) || 1);
    host.textContent = rows.length
      ? 'Stima proposta (da verificare): ' + Math.round(sum.kcal) + ' kcal · P ' + photoRecipeRound1(sum.p) +
        ' g · C ' + photoRecipeRound1(sum.c) + ' g · G ' + photoRecipeRound1(sum.fat) +
        ' g · per porzione ' + Math.round(sum.kcal / servings) + ' kcal'
      : '';
  }

  function photoRemoveIngredient(index) {
    var d = ui.photo.draft || {};
    if (!d.ingredients || !d.ingredients[index]) return;
    var rows = photoCollectRows();
    rows.splice(index, 1);
    if (!rows.length) {
      ui.photo.draft = null;
      ui.photo.error = 'Serve almeno un ingrediente: l’assistente non ne ha lasciati di utilizzabili.';
      photoRecipeModal();
      return;
    }
    d.ingredients = rows;
    photoRecipeReviewModal();
  }

  function photoRecipeSave() {
    var d = ui.photo.draft || {};
    var name = String((X.byId('xPhotoRecName') || {}).value || '').trim();
    if (name.length < 2) { X.toast('Serve un nome', true); return; }
    var rows = photoCollectRows();
    if (!rows.length) { X.toast('Serve almeno un ingrediente', true); return; }
    var clean = [];
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var okRow = row.name && row.name.length >= 2 &&
        row.grams !== null && row.grams > 0 && row.grams <= 3000 &&
        row.kcal !== null && row.kcal >= 0 && row.kcal <= 5000 &&
        row.p !== null && row.p >= 0 && row.p <= 500 &&
        row.c !== null && row.c >= 0 && row.c <= 500 &&
        row.fat !== null && row.fat >= 0 && row.fat <= 500;
      if (!okRow) { X.toast('Controlla ingrediente, grammi e valori della voce ' + (i + 1), true); return; }
      clean.push({
        foodId: '',
        name: row.name,
        grams: Math.round(Math.min(3000, row.grams)),
        per: 100,
        kcal: photoRecipeRound1(row.kcal / row.grams * 100),
        p: photoRecipeRound1(row.p / row.grams * 100),
        c: photoRecipeRound1(row.c / row.grams * 100),
        fat: photoRecipeRound1(row.fat / row.grams * 100)
      });
    }
    var servingsValue = Number((X.byId('xPhotoRecServings') || {}).value);
    var servings = Math.max(1, Math.min(20, isFinite(servingsValue) && servingsValue > 0 ? Math.round(servingsValue) : 1));
    var payload = {
      name: name,
      meal: (X.byId('xPhotoRecMeal') || {}).value || 'Pranzo',
      description: '',
      ingredients: clean,
      instructions: String((X.byId('xPhotoRecInstructions') || {}).value || '').slice(0, 4000),
      servings: servings,
      tags: ['stimata', 'da verificare'],
      estimated: true,
      source: { type: 'ai-foto', label: 'Stimata da foto con l’assistente AI' }
    };
    api('POST', '/api/recipes', payload).then(function (r) {
      var s = state();
      if (s && Array.isArray(r.recipes)) s.recipes = r.recipes;
      else if (s && r.recipe) { s.recipes = s.recipes || []; s.recipes.push(r.recipe); }
      FC.util.closeModal();
      ui.photo = { photo: '', photoName: '', busy: false, error: '', draft: null };
      var athlete = typeof FC.getRole === 'function' && FC.getRole() === 'atleta';
      if (athlete) ui.tab = 'mie'; else ui.coachTab = 'catalogo';
      X.render();
      X.toast('Ricetta salvata · valori stimati da verificare');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function onPhotoRecipeInput(e) {
    var t = e.target;
    if (!t || !t.id || String(t.id).indexOf('xPhoto') !== 0) return;
    var grams = /^xPhotoGrams(\d+)$/.exec(t.id);
    if (grams) photoScaleRow(Number(grams[1]));
    updatePhotoRecipeTotals();
  }

  /* ---------------- modalità cucina ---------------- */
  /* Passo per passo con ingredienti porzionati, timer e avanzamento. Tutto
     vive nella scheda e in una copia locale della ricetta: nessuna chiamata
     al server, nessuna modifica alla ricetta. Dopo la prima apertura la copia
     resta in localStorage e la modalità funziona anche senza rete. */

  function cookKey() {
    return (window.FCCooking && window.FCCooking.SNAPSHOT_KEY) || 'fuel-coach-cooking-v1';
  }

  function cookStorage() {
    try {
      if (typeof localStorage !== 'undefined') return localStorage;
      return window.localStorage || null;
    } catch (e) { return null; }
  }

  function cookStore() {
    var store = cookStorage();
    if (!store) return {};
    try {
      var raw = store.getItem(cookKey());
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) { return {}; }
  }

  function saveCookSnapshot(session) {
    var store = cookStorage();
    if (!store || !session || !session.id) return;
    try {
      var all = cookStore();
      all[String(session.id)] = session;
      var ids = Object.keys(all);
      if (ids.length > 20) {
        ids.sort(function (a, b) { return (Number(all[a].savedAt) || 0) - (Number(all[b].savedAt) || 0); });
        ids.slice(0, ids.length - 20).forEach(function (id) { delete all[id]; });
      }
      store.setItem(cookKey(), JSON.stringify(all));
    } catch (e) { /* memoria piena: la modalità funziona lo stesso */ }
  }

  function cookRecipeSource(id) {
    var a = (window.FCAthlete && window.FCAthlete.current()) || ((state() && state().athletes) || [])[0];
    var assigned = ((a && a.assignedRecipes) || []).filter(function (x) { return x && x.id === id; })[0];
    if (assigned) return { recipe: assigned, kind: 'assigned' };
    var catalog = recipes().filter(function (r) { return r && r.id === id; })[0];
    return catalog ? { recipe: catalog, kind: 'recipe' } : null;
  }

  function cookStep() {
    var s = cook.session;
    if (!s || !Array.isArray(s.steps) || !s.steps.length) return null;
    cook.step = Math.max(0, Math.min(s.steps.length - 1, Number(cook.step) || 0));
    return s.steps[cook.step];
  }

  function initCookTimer() {
    stopCookTimer();
    var step = cookStep();
    if (!step) { cook.timer = null; return; }
    var seconds = Number(step.timerSeconds) > 0 ? Number(step.timerSeconds) : 5 * 60;
    cook.timer = { total: seconds, remaining: seconds, running: false, handle: null };
  }

  function stopCookTimer() {
    if (cook.timer && cook.timer.handle) {
      var clearer = window.clearInterval || clearInterval;
      clearer(cook.timer.handle);
      cook.timer.handle = null;
    }
    if (cook.timer) cook.timer.running = false;
  }

  function updateCookTimerUi(status) {
    var C = window.FCCooking;
    var t = cook.timer;
    var display = X.byId('cookTimerDisplay');
    var statusEl = X.byId('cookTimerStatus');
    var toggle = X.byId('cookTimerToggle');
    if (display && t && C) display.textContent = C.formatClock(t.remaining);
    if (statusEl) statusEl.textContent = status || '';
    if (toggle && t) {
      toggle.textContent = t.running ? 'Pausa' : ((t.remaining > 0 && t.remaining < t.total) ? 'Riprendi' : 'Avvia');
      if (toggle.setAttribute) toggle.setAttribute('aria-pressed', t.running ? 'true' : 'false');
    }
  }

  function cookTimerTick() {
    var t = cook.timer;
    if (!t || !t.running) return;
    if (!X.byId('cookTimerDisplay')) { stopCookTimer(); return; }
    t.remaining = Math.max(0, t.remaining - 1);
    if (t.remaining <= 0) {
      stopCookTimer();
      updateCookTimerUi('Tempo scaduto');
      return;
    }
    updateCookTimerUi('In corso');
  }

  function cookTimerToggle() {
    var t = cook.timer;
    if (!t) return;
    if (t.running) {
      stopCookTimer();
      updateCookTimerUi('In pausa');
      return;
    }
    if (t.remaining <= 0) t.remaining = t.total;
    t.running = true;
    var setter = window.setInterval || setInterval;
    t.handle = setter(cookTimerTick, 1000);
    updateCookTimerUi('In corso');
  }

  function cookTimerReset() {
    stopCookTimer();
    var step = cookStep();
    if (!cook.timer || !step) return;
    if (Number(step.timerSeconds) > 0) cook.timer.total = Number(step.timerSeconds);
    cook.timer.remaining = cook.timer.total;
    updateCookTimerUi('');
  }

  function cookMove(delta) {
    var s = cook.session;
    if (!s || !Array.isArray(s.steps) || !s.steps.length) return;
    var next = cook.step + delta;
    if (next < 0) return;
    if (next >= s.steps.length) { closeCooking(); return; }
    cook.step = next;
    initCookTimer();
    renderCooking();
  }

  function closeCooking() {
    stopCookTimer();
    cook.session = null;
    cook.step = 0;
    cook.timer = null;
    FC.util.closeModal();
  }

  function cookTimerHtml(step) {
    var t = cook.timer || { total: 0, remaining: 0 };
    var usesInput = !(Number(step.timerSeconds) > 0);
    var minutes = Math.max(1, Math.round(t.total / 60));
    var label = window.FCCooking ? window.FCCooking.formatClock(t.remaining) : '';
    return '<div class="cook-timer" role="group" aria-label="Timer del passo">' +
      '<b class="cook-time" id="cookTimerDisplay" role="timer">' + esc(label) + '</b>' +
      '<div class="cook-timer-actions">' +
        '<button class="btn sm" id="cookTimerToggle" data-act="x-cook-timer" aria-pressed="false">Avvia</button>' +
        '<button class="btn sm ghost" data-act="x-cook-timer-reset">Azzera</button>' +
        (usesInput
          ? '<label class="field cook-timer-minutes"><span>Minuti</span>' +
            '<input class="input num" id="cookTimerMinutes" type="number" min="1" max="120" step="1" value="' + esc(minutes) + '"></label>'
          : '') +
      '</div>' +
      '<span class="hint" id="cookTimerStatus" role="status" aria-live="polite"></span>' +
    '</div>';
  }

  function renderCooking() {
    var C = window.FCCooking;
    var s = cook.session;
    if (!s || !C) return;
    var steps = Array.isArray(s.steps) ? s.steps : [];
    var total = steps.length;
    var progress = C.progressOf(s, cook.step);
    var current = total ? C.stepAt(s, cook.step) : null;
    var portions = Number(s.servings) === 1 ? '1 porzione' : esc(s.servings) + ' porzioni';
    var ingredientRows = (s.ingredients || []).map(function (ing) {
      return '<div class="recipe-ingredient"><span>' + esc(ing.name) + '</span><b>' + esc(ing.grams) + ' g</b></div>';
    }).join('') || '<div class="empty">Nessun ingrediente indicato.</div>';
    var progressHtml = total
      ? '<div class="cook-progress">' +
          '<div class="hint" role="status" aria-live="polite">Passo ' + progress.step + ' di ' + progress.total + '</div>' +
          '<progress class="cook-bar" max="' + progress.total + '" value="' + progress.step + '" aria-label="Avanzamento della ricetta">' +
            progress.step + '/' + progress.total + '</progress>' +
        '</div>'
      : '';
    var navHtml = total
      ? '<div class="row wrap cook-nav">' +
          '<button class="btn sm ghost" data-act="x-cook-prev"' + (cook.step <= 0 ? ' disabled' : '') + '>Indietro</button>' +
          '<button class="btn sm primary" data-act="x-cook-next">' + (cook.step >= total - 1 ? 'Fine e chiudi' : 'Avanti') + '</button>' +
        '</div>'
      : '<div class="row wrap cook-nav"><button class="btn sm primary" data-act="x-cook-close">Chiudi</button></div>';
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Modalità cucina</span><h2 class="cook-title">' + esc(s.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">' + esc([s.meal, portions].filter(Boolean).join(' · ')) + '</p>' +
      progressHtml +
      (current
        ? '<p class="cook-step">' + esc(current.text) + '</p>' + cookTimerHtml(current)
        : '<div class="notice">Questa ricetta non ha un procedimento scritto: usa gli ingredienti porzionati qui sotto.</div>') +
      '<details class="cook-ingredients"' + (cook.step === 0 ? ' open' : '') + '>' +
        '<summary>Ingredienti porzionati (' + esc(portions) + ')</summary>' +
        '<div class="recipe-ingredients">' + ingredientRows + '</div>' +
      '</details>' +
      navHtml,
      'Modalità cucina'
    );
    updateCookTimerUi('');
  }

  function openCooking(id) {
    var C = window.FCCooking;
    if (!C) { X.toast('Modalità cucina non disponibile: ricarica la pagina', true); return; }
    var source = cookRecipeSource(id);
    var session = null;
    if (source) {
      var factor = factorOf(source.recipe);
      var scaled = R.scale(source.recipe, factor);
      var value = scaleFor(source.recipe);
      session = C.buildSession({
        id: source.recipe.id,
        kind: source.kind,
        name: source.recipe.name,
        meal: source.recipe.meal,
        servings: Number(value.servings) || Number(source.recipe.servings) || 1,
        factor: factor,
        ingredients: (scaled.ingredients || []).map(function (ing) {
          return { name: ingredientName(ing), grams: Number(ing.grams) || 0 };
        }),
        instructions: source.recipe.instructions || ''
      });
      saveCookSnapshot(session);
    } else {
      var cached = cookStore()[String(id)];
      if (cached && Array.isArray(cached.ingredients) && Array.isArray(cached.steps)) session = cached;
    }
    if (!session) { X.toast('Ricetta non trovata', true); return; }
    stopCookTimer();
    cook.session = session;
    cook.step = 0;
    initCookTimer();
    renderCooking();
  }

  /* ---------------- eventi ---------------- */

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    /* Chiudere la finestra (×, Annulla, sfondo) ferma il timer e lascia
       tornare alla scheda della ricetta. */
    if (cook.session && t.closest('[data-close]')) {
      stopCookTimer();
      cook.session = null;
      cook.step = 0;
      cook.timer = null;
    }
    var el = t.closest('[data-act]');
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (String(name).indexOf('x-') !== 0) return;
    var handled = true;
    if (name === 'x-recipes-tab') { ui.tab = el.getAttribute('data-tab'); X.render(); }
    else if (name === 'x-coach-tab') { ui.coachTab = el.getAttribute('data-tab'); coachView(X.byId('view-ricette')); }
    else if (name === 'x-recipe-cook') openCooking(el.getAttribute('data-id'));
    else if (name === 'x-cook-next') cookMove(1);
    else if (name === 'x-cook-prev') cookMove(-1);
    else if (name === 'x-cook-close') closeCooking();
    else if (name === 'x-cook-timer') cookTimerToggle();
    else if (name === 'x-cook-timer-reset') cookTimerReset();
    else if (name === 'x-recipe-generator') generatorModal();
    else if (name === 'x-gen-from-diary') genFromDiary();
    else if (name === 'x-gen-add') genAdd((X.byId('xGenSearch') || {}).value);
    else if (name === 'x-gen-preview') genPreview();
    else if (name === 'x-gen-save') genSave();
    else if (name === 'x-gen-remove') {
      ui.generator.items.splice(Number(el.getAttribute('data-index')), 1);
      openGenerator();
    }
    else if (name === 'x-recipe-log') logRecipe(el.getAttribute('data-id'), el.getAttribute('data-kind'));
    else if (name === 'x-assign') assignModal(el.getAttribute('data-id'));
    else if (name === 'x-assign-save') saveAssignment(el.getAttribute('data-id'));
    else if (name === 'x-assign-remove') removeAssignment(el.getAttribute('data-id'));
    else if (name === 'x-recipe-search') searchOnline(false);
    else if (name === 'x-recipe-search-italian' || name === 'x-catalog-online') {
      ui.coachTab = 'online';
      searchOnline(name === 'x-recipe-search-italian');
    }
    else if (name === 'x-recipe-import') importRecipe(Number(el.getAttribute('data-index')));
    else if (name === 'x-recipe-link') {
      ui.link = { url: '', loading: false, error: '', draft: null };
      linkImportModal();
    }
    else if (name === 'x-imp-fetch') linkImportFetch();
    else if (name === 'x-imp-save') linkImportSave();
    else if (name === 'x-recipe-photo') {
      ui.photo = { photo: '', photoName: '', busy: false, error: '', draft: null };
      photoRecipeModal();
    }
    else if (name === 'x-recipe-photo-run') photoRecipeRun();
    else if (name === 'x-recipe-photo-clear') {
      ui.photo.photo = '';
      ui.photo.photoName = '';
      ui.photo.error = '';
      photoRecipeModal();
    }
    else if (name === 'x-recipe-photo-save') photoRecipeSave();
    else if (name === 'x-photo-remove') photoRemoveIngredient(Number(el.getAttribute('data-photo-index')));
    else if (name === 'x-recipe-new') editorModal('');
    else if (name === 'x-recipe-edit') editorModal(el.getAttribute('data-id'));
    else if (name === 'x-recipe-save') saveRecipeEditor(el.getAttribute('data-id') || '');
    else if (name === 'x-recipe-del') deleteRecipe(el.getAttribute('data-id'));
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.hasAttribute) return;
    if (t.id === 'cookTimerMinutes' && cook.timer) {
      var minutes = Math.max(1, Math.min(120, Math.round(Number(t.value) || 5)));
      stopCookTimer();
      cook.timer.total = minutes * 60;
      cook.timer.remaining = cook.timer.total;
      updateCookTimerUi('');
      return;
    }
    if (t.hasAttribute('data-recipe-servings') || t.hasAttribute('data-recipe-target')) {
      var id = t.getAttribute('data-recipe-servings') || t.getAttribute('data-recipe-target');
      var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
      var source = recipes().filter(function (r) { return r.id === id; })[0] ||
        (((a && a.assignedRecipes) || []).filter(function (x) { return x.id === id; })[0]) ||
        { id: id, servings: 1 };
      var current = scaleFor(source);
      if (t.hasAttribute('data-recipe-servings')) current.servings = Number(t.value) || 1;
      else current.target = t.value;
      ui.scale[id] = current;
      X.render();
      return;
    }
    if (t.id === 'xGenMeal') {
      ui.generator.meal = t.value;
      return;
    }
    if (t.hasAttribute('data-gen-grams')) {
      var index = Number(t.getAttribute('data-gen-grams'));
      if (ui.generator.items[index]) ui.generator.items[index].grams = Number(t.value) || 1;
      return;
    }
    if (t.id === 'xRecPhoto') readRecipePhoto(t);
  });

  /* Il campo di ricerca filtra a schermo per nome o ingrediente: si ridisegna
     solo l'elenco, così il fuoco resta nel campo; l'archivio non cambia. */
  function onSearchInput(e) {
    var t = e.target;
    if (!t || t.id !== 'xRecipeFilter') return;
    ui.filter = String(t.value || '');
    var host = X.byId('xRecipeList');
    var a = (window.FCAthlete && window.FCAthlete.current()) || (state().athletes || [])[0];
    if (!host || !a) return;
    host.innerHTML = recipeListHtml(a);
  }

  document.addEventListener('input', onSearchInput);
  document.addEventListener('input', onPhotoRecipeInput);

  /* Il coach vede, nella scheda dell'atleta, le ricette assegnate e quelle che
     l'atleta si è creato: sola lettura, gli inserimenti restano dalla sua
     sezione Ricette. */
  function staffAthletePane(a) {
    if (!a) return '<div class="empty-box">Nessun atleta selezionato.</div>';
    var assigned = (a.assignedRecipes || []).slice().reverse();
    var personal = ((state() || {}).recipes || []).filter(function (r) {
      return r && r.visibility === 'private' && r.ownerId === a.id;
    });
    function row(r, note) {
      var ingredients = Array.isArray(r.ingredients) ? r.ingredients.length : 0;
      return '<div class="list-row"><div class="grow"><b>' + esc(r.name || 'Ricetta') + '</b>' +
        '<div class="hint" style="margin:0">' + esc([r.meal, ingredients ? ingredients + ' ingredienti' : '', note].filter(Boolean).join(' · ')) + '</div>' +
        (r.note ? '<div class="hint" style="margin:0">' + esc(r.note) + '</div>' : '') + '</div></div>';
    }
    var assignedRows = assigned.map(function (entry) {
      var when = entry.assignedAt ? X.dateLabel(String(new Date(entry.assignedAt).toISOString().slice(0, 10))) : '';
      return row(entry, when ? 'assegnata il ' + when : '');
    }).join('') || '<div class="empty">Nessuna ricetta assegnata a questo atleta.</div>';
    var personalRows = personal.map(function (recipe) { return row(recipe, 'creata dall’atleta'); }).join('')
      || '<div class="empty">L’atleta non ha ricette proprie.</div>';
    return '<div class="card"><div class="card-head"><h2>Ricette assegnate</h2>' +
        '<span class="hint" style="margin:0">' + assigned.length + '</span></div>' + assignedRows +
        '<p class="hint" style="margin-top:8px">Le assegnazioni si fanno da Ricette e dal piano dell’atleta.</p></div>' +
      '<div class="card"><div class="card-head"><h2>Ricette dell’atleta</h2>' +
        '<span class="hint" style="margin:0">' + personal.length + '</span></div>' + personalRows + '</div>';
  }

  window.FCRecipesView = {
    athletePane: athletePane,
    staffAthletePane: staffAthletePane,
    render: coachView,
    generatorModal: generatorModal
  };
  window.FCStaffRecipes = {
    render: coachView
  };
})();
