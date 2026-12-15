/* Fuel Coach — allenamento che guida la dieta, lista della spesa e predefiniti del
   nutrizionista. Tre cose in un modulo solo, perché sono la stessa regola vista
   da tre persone: l'atleta cambia il carico, il nutrizionista decide i
   predefiniti, il coach legge cosa cambia nella dieta. */
(function () {
  'use strict';
  var FC = window.FC;
  if (!FC) return;
  var esc = FC.util.esc;
  var api = FC.util.api;

  var LOADS = [
    ['riposo', 'Riposo'],
    ['leggero', 'Leggero'],
    ['moderato', 'Moderato'],
    ['intenso', 'Intenso'],
    ['molto', 'Molto'],
    ['gara', 'Gara']
  ];
  var DAY_NAMES = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

  function loadLabel(load) {
    var found = LOADS.filter(function (pair) { return pair[0] === load; })[0];
    return found ? found[1] : String(load || '');
  }

  function can(action) { return !!(FC.can && FC.can(action)); }
  function role() { return FC.getRole ? FC.getRole() : ''; }
  function me() { return FC.getMe ? FC.getMe() : {}; }
  function state() { return FC.getState ? FC.getState() : null; }
  function toast(text, bad) { if (FC.util.toast) FC.util.toast(text, bad); }

  /* Una richiesta sola per atleta, e se non risponde si smette di riprovare per
     mezzo minuto. Prima il riquadro richiedeva i dati a ogni disegno: con la
     rotta che non risponde, ogni risposta faceva ridisegnare la scheda e la
     scheda faceva una nuova richiesta — un ciclo senza fine (la CI del browser
     è arrivata a 12 minuti). */
  var RETRY_MS = 30000;
  var cache = { key: '', plan: null, shopping: null, loading: false, planFailedAt: 0, shopFailedAt: 0 };
  var loadingShopping = false;

  function loadPlan(athleteId, force) {
    var key = String(athleteId || '');
    if (!key) return Promise.resolve(null);
    var now = Date.now();
    if (!force && cache.key === key && cache.plan) return Promise.resolve(cache.plan);
    if (!force && cache.key === key && cache.planFailedAt && now - cache.planFailedAt < RETRY_MS) return Promise.resolve(null);
    if (cache.key !== key) {
      cache.plan = null;
      cache.planFailedAt = 0;
    }
    cache.key = key;
    cache.loading = true;
    return api('GET', '/api/athlete/plan' + (role() === 'atleta' ? '' : '?athleteId=' + encodeURIComponent(key)))
      .then(function (data) {
        if (cache.key !== key) return null;
        cache.plan = data; cache.planFailedAt = 0; cache.loading = false; return data;
      })
      .catch(function () {
        if (cache.key === key) { cache.loading = false; cache.plan = null; cache.planFailedAt = Date.now(); }
        return null;
      });
  }

  /* ---------------- atleta: come ti alleni ---------------- */
  function trainingCard(a) {
    if (!a) return '';
    var plan = cache.plan && cache.key === a.id ? cache.plan : null;
    if (!plan) {
      if (!cache.planFailedAt || Date.now() - cache.planFailedAt >= RETRY_MS) {
        loadPlan(a.id).then(function (data) {
          if (data && FC.util.render) FC.util.render();
        });
      }
      return '<div class="card"><div class="card-head"><h2>Come ti alleni</h2></div>' +
        '<div class="hint">' + (cache.planFailedAt
          ? 'Piano non disponibile in questo momento.'
          : 'Caricamento…') + '</div>' +
        (cache.planFailedAt ? '<button class="btn sm ghost" data-x-plan-retry="' + esc(a.id) + '">Riprova</button>' : '') +
        '</div>';
    }
    var auto = plan.mode === 'auto';
    /* Il carico lo cambia chi allena; l'atleta il proprio. Il nutrizionista lo
       legge soltanto: il comando spento glielo dice, invece di un rifiuto. */
    var writable = role() === 'atleta' || !!plan.canEditLoads;
    var rows = plan.week.map(function (day) {
      var options = LOADS.map(function (pair) {
        return '<option value="' + pair[0] + '"' + (day.load === pair[0] ? ' selected' : '') + '>' + pair[1] + '</option>';
      }).join('');
      return '<div class="list-row"><div class="grow"><b>' + esc(DAY_NAMES[day.index]) + '</b>' +
        '<div class="hint" style="margin:0">' +
        (day.schemeName ? esc(day.schemeName) : 'nessuno schema assegnato') +
        (auto ? ' · segue il carico' : ' · dieta fissata dal nutrizionista') + '</div></div>' +
        (writable
          ? '<select class="input" style="max-width:150px" data-x-load="' + day.index + '" aria-label="Carico di ' + esc(DAY_NAMES[day.index]) + '">' + options + '</select>'
          : '<span class="chip">' + esc(loadLabel(day.load)) + '</span>') + '</div>';
    }).join('');
    return '<div class="card"><div class="card-head"><h2>Come ti alleni</h2>' +
        '<span class="chip">' + (auto ? 'dieta automatica' : 'dieta dal nutrizionista') + '</span></div>' +
      '<p class="hint" style="margin:0 0 10px">' + (writable
        ? 'Il piano di allenamento lo assegni o lo cambi tu: se il nutrizionista ha scelto «automatico», la dieta del giorno segue il carico che scegli qui.'
        : 'Il carico di allenamento lo decide il coach: qui si legge.') + '</p>' +
      rows + '</div>';
  }

  function quickLoad(a, index) {
    var plan = cache.key === a.id ? cache.plan : null;
    if (!plan && !(cache.key === a.id && cache.loading)) {
      loadPlan(a.id).then(function (data) { if (data && FC.util.render) FC.util.render(); });
    }
    var day = plan && plan.week[index];
    if (!day) return '';
    var control = plan.canEditLoads ? '<select class="input" data-x-load="' + index +
      '" data-load-athlete="' + esc(a.id) + '" aria-label="Carico di oggi">' +
      LOADS.map(function (item) {
        return '<option value="' + item[0] + '"' + (item[0] === day.load ? ' selected' : '') + '>' + esc(item[1]) + '</option>';
      }).join('') + '</select>' : '<strong>' + esc(loadLabel(day.load)) + '</strong>';
    return '<section class="workspace-quick-load"><h4>Cambio carico</h4>' + control +
      '<p>' + (plan.mode === 'auto' ? 'Piano collegato al carico di allenamento' : 'Piano fissato dal nutrizionista') + '</p></section>';
  }

  function setLoad(index, load, athleteId) {
    api('POST', '/api/athlete/training', { index: Number(index), load: load, athleteId: athleteId }).then(function (r) {
      if (r.athleteId === cache.key) cache.plan = r;
      if (r && r.significant) {
        toast('Allenamento cambiato: ' + (r.schemeAfter ? 'la dieta passa a ' + r.schemeAfter : 'la dieta non cambia'));
      } else if (r && r.changed) {
        toast('Carico aggiornato');
      }
      if (r.changed) FC.acceptTraining(r, Number(index));
      if (FC.util.render) FC.util.render();
      if (athleteId && r.significant) return FC.render.refresh();
    }).catch(function (error) {
      toast((error && error.message) || 'Carico non cambiato', true);
      if (FC.util.render) FC.util.render();
    });
  }

  /* ---------------- atleta: lista della spesa ---------------- */
  function shoppingCard(a) {
    if (!a) return '';
    var list = cache.shopping && cache.shopping.key === a.id ? cache.shopping.data : null;
    if (!list) {
      if (!cache.shopFailedAt || Date.now() - cache.shopFailedAt >= RETRY_MS) {
        loadingShopping = true;
        api('GET', '/api/athlete/shopping' + (role() === 'atleta' ? '' : '?athleteId=' + encodeURIComponent(a.id)))
          .then(function (data) {
            cache.shopping = { key: a.id, data: data };
            cache.shopFailedAt = 0;
            loadingShopping = false;
            if (FC.util.render) FC.util.render();
          }).catch(function () {
            cache.shopFailedAt = Date.now();
            loadingShopping = false;
            if (FC.util.render) FC.util.render();
          });
      }
      return '<div class="card"><div class="card-head"><h2>Lista della spesa</h2></div>' +
        '<div class="hint">' + (cache.shopFailedAt ? 'Lista non disponibile in questo momento.' : 'Calcolo…') + '</div>' +
        (cache.shopFailedAt ? '<button class="btn sm ghost" data-x-shopping-retry="' + esc(a.id) + '">Riprova</button>' : '') +
        '</div>';
    }
    if (!list.items || !list.items.length) {
      return '<div class="card"><div class="card-head"><h2>Lista della spesa</h2></div>' +
        '<div class="empty-box">Nessun alimento da comprare: nessun giorno di piano assegnato.</div></div>';
    }
    var groups = Object.keys(list.groups || {}).map(function (category) {
      return '<div class="section-title" style="margin:12px 0 6px">' + esc(category) + '</div>' +
        list.groups[category].map(function (item) {
          return '<div class="list-row"><div class="grow">' + esc(item.name) + '</div>' +
            '<b style="white-space:nowrap">' + esc(item.grams) + ' ' + esc(item.unit) + '</b></div>';
        }).join('');
    }).join('');
    return '<div class="card"><div class="card-head"><h2>Lista della spesa</h2>' +
        '<span class="chip">' + esc(list.items.length) + ' alimenti · ' + esc(list.days) + ' giorni</span></div>' +
      '<p class="hint" style="margin:0 0 6px">Dalla dieta del nutrizionista e dagli allenamenti della settimana. Se un alimento non è più in libreria, la lista lo dice invece di inventarlo' +
      (list.unknown && list.unknown.length ? ': mancano ' + esc(list.unknown.length) + ' voci' : '') + '.</p>' +
      groups +
      '<div class="row wrap" style="gap:8px;margin-top:12px">' +
        '<button class="btn sm" data-x-shopping-copy="' + esc(a.id) + '">Copia la lista</button>' +
        '<button class="btn sm ghost" data-x-shopping-refresh="' + esc(a.id) + '">Ricalcola</button>' +
      '</div></div>';
  }

  function copyShopping(athleteId) {
    var list = cache.shopping && cache.shopping.key === athleteId ? cache.shopping.data : null;
    if (!list) return;
    var text = list.text || '';
    var done = function () { toast('Lista copiata'); };
    var failed = function () { toast('Copia non consentita: seleziona il testo', true); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(failed);
      return;
    }
    try {
      var area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
      done();
    } catch (e) { failed(); }
  }

  /* ---------------- staff: predefiniti del nutrizionista ---------------- */
  /* Il menù ideale: lo schema scelto si applica a un giorno, ai sette giorni o al
     mese. «Al mese» imposta anche il predefinito del carico, così da lì la dieta
     continua a seguire le indicazioni dell'allenamento. Chi preferisce far
     scegliere l'assistente lo trova nel riquadro «Assistente AI». */
  function menuCard(a, plan) {
    if (!a || !plan || !plan.canEditPresets) return '';
    var schemes = Array.isArray(state() && state().schemes) ? state().schemes.slice(-80) : [];
    if (!schemes.length) {
      return '<div class="card"><div class="card-head"><h2>Menù ideale</h2></div>' +
        '<p class="hint" style="margin:0">Prima serve uno schema: se ne crea dalla libreria o lo propone l’assistente, poi si applica da qui.</p></div>';
    }
    var current = plan.week && plan.week[0] ? plan.week[0].schemeId : '';
    var options = '<option value="">— scegli il menù —</option>' + schemes.map(function (scheme) {
      return '<option value="' + esc(scheme.id) + '"' + (scheme.id === current ? ' selected' : '') + '>' +
        esc(scheme.name || scheme.id) + (scheme.load ? ' · ' + esc(scheme.load) : '') + '</option>';
    }).join('');
    var days = '<option value="">— giorno —</option>' + DAY_NAMES.map(function (name, index) {
      return '<option value="' + index + '">' + name + '</option>';
    }).join('');
    return '<div class="card"><div class="card-head"><h2>Menù ideale</h2></div>' +
      '<p class="hint" style="margin:0 0 8px">Scegli tu il menù e dove vale: un giorno, tutta la settimana o il mese. «Al mese» imposta anche il predefinito del carico, così la dieta segue le indicazioni del coach anche nei giorni che verranno.</p>' +
      '<label class="field"><span>Menù</span><select class="input" data-x-menu>' + options + '</select></label>' +
      '<div class="row wrap" style="gap:8px;align-items:flex-end">' +
        '<label class="field grow" style="margin:0"><span>Giorno</span><select class="input" data-x-menu-day>' + days + '</select></label>' +
        '<button class="btn sm" data-x-menu-apply="giorno">Al giorno</button>' +
        '<button class="btn sm" data-x-menu-apply="settimana">Alla settimana</button>' +
        '<button class="btn sm primary" data-x-menu-apply="mese">Al mese</button>' +
      '</div></div>';
  }

  function applyChosenMenu(scope) {
    var menuEl = document.querySelector('[data-x-menu]');
    var dayEl = document.querySelector('[data-x-menu-day]');
    var schemeId = menuEl ? menuEl.value : '';
    if (!schemeId) { toast('Scegli prima il menù', true); return; }
    var payload = { athleteId: cache.key, schemeId: schemeId, scope: scope };
    if (scope === 'giorno') {
      if (!dayEl || dayEl.value === '') { toast('Scegli il giorno', true); return; }
      payload.day = Number(dayEl.value);
    }
    api('POST', '/api/athlete/nutrition-menu', payload).then(function (res) {
      cache.plan = res && res.athleteId ? res : null;
      toast(scope === 'giorno' ? 'Menù applicato al giorno'
        : scope === 'settimana' ? 'Menù applicato alla settimana'
        : 'Menù applicato al mese: segue il carico');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) { toast((error && (error.message || error.error)) || 'Menù non applicato', true); });
  }

  function staffCard(a) {
    if (!a) return '';
    var plan = cache.plan && cache.key === a.id ? cache.plan : null;
    if (!plan) {
      loadPlan(a.id).then(function () { if (FC.util.render) FC.util.render(); });
      return '';
    }
    /* Chi scrive cosa lo dice il server (`canEditPresets`, `canEditLoads`): il
       client non lo indovina dai permessi, che possono non arrivare. */
    var nutrition = !!plan.canEditPresets;
    var coach = !!plan.canEditLoads;
    var schemes = (state() && state().schemes) || [];
    var presetRows = LOADS.map(function (pair) {
      var options = '<option value="">— nessuno —</option>' + schemes.filter(function (s) {
        return s && s.load === pair[0];
      }).map(function (s) {
        return '<option value="' + esc(s.id) + '"' + (plan.presets && plan.presets[pair[0]] === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>';
      }).join('');
      return '<label class="field"><span>' + esc(pair[1]) + '</span>' +
        '<select class="input" data-x-preset="' + pair[0] + '"' + (nutrition ? '' : ' disabled') + '>' + options + '</select></label>';
    }).join('');
    var modeRow = nutrition
      ? '<label class="field"><span>Chi decide la dieta</span>' +
        '<select class="input" data-x-nutrition-mode="' + esc(a.id) + '">' +
          '<option value="auto"' + (plan.mode === 'auto' ? ' selected' : '') + '>Automatica: segue il carico di allenamento</option>' +
          '<option value="manuale"' + (plan.mode === 'manuale' ? ' selected' : '') + '>Fissata dal nutrizionista</option>' +
        '</select></label>'
      : '<p class="hint" style="margin:0 0 10px">' + (coach
        ? 'La dieta e i predefiniti li decide il nutrizionista; tu assegni l’allenamento.'
        : 'Qui non decidi né la dieta né l’allenamento.') + '</p>';
    return '<div class="card"><div class="card-head"><h2>Nutrizione guidata dall\'allenamento</h2>' +
        (nutrition ? '<button class="btn sm" data-x-preset-save="1">Salva i predefiniti</button>' : '') + '</div>' +
      modeRow +
      '<p class="hint" style="margin:0 0 8px">Per ogni carico della giornata, lo schema che vale quando la dieta è automatica. Vuoto significa «nessun cambio»: resta la dieta già assegnata.</p>' +
      '<div class="grid g2">' + presetRows + '</div></div>' +
      menuCard(a, plan) + allergensCard(a) + toolsCard(a);
  }

  /* ---------------- staff: allergeni dell'atleta ---------------- */
  var allergenCache = { key: '', data: null, failedAt: 0, error: '' };

  function allergensCard(a) {
    if (!a) return '';
    var canPresets = !!(cache.plan && cache.key === a.id && cache.plan.canEditPresets);
    var data = allergenCache.key === a.id ? allergenCache.data : null;
    if (!data) {
      if (!allergenCache.failedAt || Date.now() - allergenCache.failedAt >= RETRY_MS) {
        api('GET', '/api/coaching/allergens?athleteId=' + encodeURIComponent(a.id)).then(function (res) {
          allergenCache = { key: a.id, data: res, failedAt: 0, error: '' };
          if (FC.util.render) FC.util.render();
        }).catch(function (error) {
          /* Il motivo resta scritto nella card: un avviso che sparisce lascia
             solo un pulsante che sembra non fare nulla. */
          allergenCache = { key: a.id, data: null, failedAt: Date.now(), error: (error && (error.message || error.error)) || 'lettura non riuscita' };
          if (FC.util.render) FC.util.render();
        });
      }
      return '<div class="card"><div class="card-head"><h2>Allergeni</h2></div>' +
        '<div class="hint">' + (allergenCache.failedAt ? 'Allergeni non disponibili: ' + esc(allergenCache.error) : 'Caricamento…') + '</div>' +
        (allergenCache.failedAt && allergenCache.key === a.id ? '<button class="btn sm ghost" data-x-allergen-retry="' + esc(a.id) + '">Riprova</button>' : '') +
        '</div>';
    }
    var chosen = data.allergens || [];
    var boxes = (data.available || []).map(function (name) {
      return '<label class="field" style="flex-direction:row;align-items:center;gap:8px">' +
        '<input type="checkbox" data-x-allergen="' + esc(name) + '"' + (chosen.indexOf(name) >= 0 ? ' checked' : '') + (canPresets ? '' : ' disabled') + '>' +
        '<span style="margin:0">' + esc(name) + '</span></label>';
    }).join('');
    var rows = ((data.conflicts && data.conflicts.rows) || []).map(function (row) {
      return '<div class="list-row"><div class="grow">' + esc(row.name) +
        '<div class="hint" style="margin:0">' + esc(row.scheme) + ' · ' + esc(row.meal) + '</div></div>' +
        '<span class="chip">' + esc(row.allergen) + '</span></div>';
    }).join('');
    var unknown = (data.conflicts && data.conflicts.unknown) || [];
    return '<div class="card"><div class="card-head"><h2>Allergeni</h2>' +
        (canPresets ? '<button class="btn sm" data-x-allergen-save="' + esc(a.id) + '">Salva gli allergeni</button>' : '') + '</div>' +
      '<p class="hint" style="margin:0 0 8px">Quello che l’atleta dichiara. L’app dice quali alimenti dello schema li contengono; quello che un alimento non dichiara resta da controllare sull’etichetta: non è una garanzia.</p>' +
      '<div class="grid g2">' + boxes + '</div>' +
      (rows ? '<div class="section-title" style="margin:12px 0 6px">Alimenti dello schema che li contengono</div>' + rows
            : '<div class="hint" style="margin-top:10px">Nessun conflitto negli schemi della settimana.</div>') +
      (unknown.length ? '<div class="hint" style="margin-top:8px">Senza allergeni dichiarati: ' + esc(unknown.join(', ')) + '</div>' : '') +
      '</div>';
  }

  function saveAllergens(athleteId) {
    var picked = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-allergen]'), function (box) {
      if (box.checked) picked.push(box.getAttribute('data-x-allergen'));
    });
    api('POST', '/api/coaching/allergens', { athleteId: athleteId, allergens: picked }).then(function (res) {
      allergenCache = { key: athleteId, data: null, failedAt: 0 };
      toast(picked.length ? 'Allergeni salvati: ' + picked.length : 'Allergeni tolti');
      if (FC.util.render) FC.util.render();
      void res;
    }).catch(function (error) { toast((error && error.message) || 'Allergeni non salvati', true); });
  }

  /* ---------------- staff: baratto alimentare e aderenza ---------------- */
  var toolsCache = { key: '', adherence: null, swap: null, failedAt: 0, loading: false };

  function loadAdherence(a) {
    var key = String(a.id || '');
    if (toolsCache.key !== key) toolsCache = { key: key, adherence: null, swap: null, failedAt: 0, loading: false };
    if (toolsCache.loading || toolsCache.adherence) return;
    if (toolsCache.failedAt && Date.now() - toolsCache.failedAt < RETRY_MS) return;
    toolsCache.loading = true;
    api('GET', '/api/auto/adherence?athleteId=' + encodeURIComponent(key)).then(function (res) {
      toolsCache.adherence = res || null;
      toolsCache.failedAt = 0;
    }).catch(function () {
      toolsCache.failedAt = Date.now();
    }).then(function () {
      toolsCache.loading = false;
      if (FC.util.render) FC.util.render();
    });
  }

  function swapBlock(a) {
    var foods = (state() && state().foods) || [];
    var options = foods.slice(0, 120).map(function (food) {
      return '<option value="' + esc(food.id) + '">' + esc(food.name) + '</option>';
    }).join('');
    var swap = toolsCache.swap;
    var rows = swap && swap.items ? swap.items.map(function (item) {
      return '<div class="list-row"><div class="grow">' + esc(item.name) +
        '<div class="hint" style="margin:0">' + esc(item.grams) + ' g · ' + esc(item.kcal) + ' kcal</div></div>' +
        '<span class="chip">' + esc(item.category || '') + '</span></div>';
    }).join('') : '';
    return '<div class="section-title" style="margin:14px 0 6px">Baratto alimentare</div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Alimento</span><select class="input" data-x-swap-food>' + options + '</select></label>' +
        '<label class="field"><span>Grammi della porzione</span><input class="input" type="number" data-x-swap-grams value="100" min="5" max="2000"></label>' +
      '</div>' +
      '<button class="btn sm" data-x-swap-run="' + esc(a.id) + '">Trova gli equivalenti</button>' +
      (swap && swap.from ? '<p class="hint" style="margin:8px 0 0">' + esc(swap.from.grams) + ' g di ' + esc(swap.from.name) + ' = ' + esc(swap.from.kcal) + ' kcal: le alternative tengono quelle calorie, non gli stessi macro.</p>' : '') +
      (rows || (swap && swap.error ? '<p class="hint">' + esc(swap.error) + '</p>' : ''));
  }

  function adherenceBlock() {
    var data = toolsCache.adherence;
    if (!data) {
      return '<div class="section-title" style="margin:14px 0 6px">Aderenza</div>' +
        '<div class="hint">' + (toolsCache.failedAt ? 'Aderenza non disponibile in questo momento.' : 'Calcolo l’aderenza…') + '</div>';
    }
    if (data.state === 'dato mancante') {
      return '<div class="section-title" style="margin:14px 0 6px">Aderenza</div>' +
        '<div class="hint">Nessuno schema negli ultimi giorni: non c’è aderenza da calcolare.</div>';
    }
    var rows = (data.days || []).map(function (day) {
      return '<div class="list-row"><div class="grow"><b>' + esc(day.date) + '</b>' +
        '<div class="hint" style="margin:0">' + esc(day.scheme) + ' · ' + esc(day.loggedKcal) + ' su ' + esc(day.targetKcal) + ' kcal' +
        (day.emptyMeals && day.emptyMeals.length ? ' · pasti vuoti: ' + esc(day.emptyMeals.join(', ')) : '') + '</div></div>' +
        '<span class="chip">−' + esc(day.missingKcal) + ' kcal</span></div>';
    }).join('');
    var comparison = '';
    var delta = Number(data.deltaKcal);
    if (data.previous && data.deltaKcal != null && Number.isFinite(delta)) {
      var change = delta > 0
        ? esc(Math.abs(delta)) + ' kcal mancanti in più al giorno.'
        : delta < 0
          ? esc(Math.abs(delta)) + ' kcal mancanti in meno al giorno.'
          : 'Nessuna variazione media delle calorie mancanti.';
      comparison = '<p class="hint" style="margin:0 0 6px">Periodo precedente: ' +
        esc(data.previous.averageMissingKcal) + ' kcal mancanti al giorno su ' + esc(data.previous.plannedDays) +
        ' giorni con schema. ' + change + '</p>';
    }
    return '<div class="section-title" style="margin:14px 0 6px">Aderenza: dove si è rotta</div>' +
      '<p class="hint" style="margin:0 0 6px">Non è una percentuale: sono le calorie che mancano e i pasti rimasti vuoti, giorno per giorno. Media ' +
      esc(data.averageMissingKcal) + ' kcal al giorno su ' + esc(data.plannedDays) + ' giorni con schema.</p>' +
      comparison + rows;
  }

  function toolsCard(a) {
    if (!a) return '';
    loadAdherence(a);
    return '<div class="card"><div class="card-head"><h2>Baratto e aderenza</h2></div>' +
      swapBlock(a) + adherenceBlock() + '</div>';
  }

  function readPresets() {
    var presets = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-preset]'), function (el) {
      presets[el.getAttribute('data-x-preset')] = el.value || '';
    });
    return presets;
  }

  function savePresets() {
    api('POST', '/api/nutrition/presets', { presets: readPresets() }).then(function (r) {
      toast(r && r.affected ? 'Predefiniti salvati: ' + r.affected + ' atleti in automatico' : 'Predefiniti salvati');
      cache.plan = null;
      if (FC.util.render) FC.util.render();
    }).catch(function (error) { toast((error && error.message) || 'Non salvati', true); });
  }

  function setMode(athleteId, mode) {
    api('POST', '/api/athlete/nutrition-mode', { athleteId: athleteId, mode: mode }).then(function (r) {
      cache.plan = r && r.athleteId ? r : null;
      toast(mode === 'auto' ? 'La dieta segue il carico di allenamento' : 'Dieta fissata dal nutrizionista');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) { toast((error && error.message) || 'Non cambiato', true); });
  }

  document.addEventListener('change', function (event) {
    var el = event.target;
    if (!el || !el.getAttribute) return;
    if (el.getAttribute('data-x-load') !== null && el.getAttribute('data-x-load') !== undefined) {
      setLoad(el.getAttribute('data-x-load'), el.value, el.getAttribute('data-load-athlete') || undefined);
      return;
    }
    if (el.getAttribute('data-x-nutrition-mode')) {
      setMode(el.getAttribute('data-x-nutrition-mode'), el.value);
    }
  });

  document.addEventListener('click', function (event) {
    var el = event.target;
    if (!el || !el.closest) return;
    var copy = el.closest('[data-x-shopping-copy]');
    if (copy) { copyShopping(copy.getAttribute('data-x-shopping-copy')); return; }
    var planRetry = el.closest('[data-x-plan-retry]');
    if (planRetry) {
      loadPlan(planRetry.getAttribute('data-x-plan-retry'), true).then(function () {
        if (FC.util.render) FC.util.render();
      });
      return;
    }
    var shopRetry = el.closest('[data-x-shopping-retry]');
    if (shopRetry) {
      cache.shopFailedAt = 0;
      cache.shopping = null;
      if (FC.util.render) FC.util.render();
      return;
    }
    var refresh = el.closest('[data-x-shopping-refresh]');
    if (refresh) {
      cache.shopping = null;
      if (FC.util.render) FC.util.render();
      return;
    }
    var save = el.closest('[data-x-preset-save]');
    if (save) { savePresets(); return; }
    var menuApply = el.closest('[data-x-menu-apply]');
    if (menuApply) { applyChosenMenu(menuApply.getAttribute('data-x-menu-apply')); return; }
    var allergenSave = el.closest('[data-x-allergen-save]');
    if (allergenSave) { saveAllergens(allergenSave.getAttribute('data-x-allergen-save')); return; }
    var allergenRetry = el.closest('[data-x-allergen-retry]');
    if (allergenRetry) {
      allergenCache.failedAt = 0;
      if (FC.util.render) FC.util.render();
      return;
    }
    var swapRun = el.closest('[data-x-swap-run]');
    if (swapRun) {
      var foodEl = document.querySelector('[data-x-swap-food]');
      var gramsEl = document.querySelector('[data-x-swap-grams]');
      api('POST', '/api/coaching/equivalents', {
        foodId: foodEl ? foodEl.value : '',
        grams: gramsEl ? Number(gramsEl.value) : 100
      }).then(function (res) {
        toolsCache.swap = res;
        var many = res && res.items ? res.items.length : 0;
        toast(many ? many + ' alternative nella stessa categoria' : 'Nessuna alternativa nella stessa categoria', !many);
        if (FC.util.render) FC.util.render();
      }).catch(function (error) { toast((error && error.message) || 'Baratto non disponibile', true); });
      return;
    }
  });

  window.FCNutrition = {
    trainingCard: trainingCard,
    quickLoad: quickLoad,
    shoppingCard: shoppingCard,
    staffCard: staffCard,
    allergensCard: allergensCard,
    toolsCard: toolsCard,
    loadPlan: loadPlan,
    reset: function () { cache.plan = null; cache.shopping = null; allergenCache = { key: '', data: null, failedAt: 0 }; toolsCache = { key: '', adherence: null, swap: null, failedAt: 0, loading: false }; }
  };
})();
