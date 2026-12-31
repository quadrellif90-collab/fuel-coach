/* Fuel Coach — interfaccia estesa.
   Contiene ciò che app.js non copriva: la nuova dashboard dell'atleta con schede
   e box, il diario con importazione dai servizi esterni, le ricette da generare
   o assegnare, la messaggistica con i canali esterni e le preferenze di suono.
   Gira sopra la superficie pubblicata da app.js (window.FC). */
(function () {
  'use strict';

  var FC = window.FC;
  if (!FC) return;

  /* ---------------- utilità condivise ---------------- */
  var X = (window.FCX = window.FCX || {});
  var esc = FC.util.esc;
  var api = FC.util.api;

  X.toast = FC.util.toast;
  X.esc = esc;
  X.num = FC.util.num;
  X.r0 = FC.util.r0;
  X.today = FC.util.today;
  X.save = FC.util.save;
  X.render = FC.util.render;
  X.uid = FC.util.uid;

  /* L'evento dell'installazione arriva una volta sola, prima che qualcuno prema
     il pulsante: si conserva qui, altrimenti si perde al primo render. */
  X.installPrompt = null;
  X.installDismissed = function () {
    try { return Number(localStorage.getItem('fc_install_later')) || 0; } catch (_) { return 0; }
  };
  window.addEventListener('beforeinstallprompt', function (event) {
    if (event && event.preventDefault) event.preventDefault();
    X.installPrompt = event;
    /* L'evento può arrivare dopo il primo disegno: senza ridisegnare, il
       riquadro del Profilo comparirebbe solo al giro successivo. */
    if (X.render) { try { X.render(); } catch (_) { /* niente */ } }
  });

  function state() { return FC.getState(); }
  function role() { return FC.getRole(); }
  function me() { return FC.getMe(); }
  function athleteById(id) { return FC.model.athleteById(id); }
  function foodById(id) { return FC.model.foodById(id); }
  X.athleteById = athleteById;
  X.foodById = foodById;
  X.state = state;

  X.macros = function (list, foods) {
    if (window.FCRecipes) return window.FCRecipes.computeMacros({ ingredients: list }, foods || (state() || {}).foods || []);
    return { kcal: 0, p: 0, c: 0, fat: 0, perServing: { kcal: 0, p: 0, c: 0, fat: 0 } };
  };

  X.byId = function (id) { return document.getElementById(id); };
  X.escAttr = function (value) { return esc(value); };

  X.when = function (ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return String(ts); }
  };

  X.dateLabel = function (value) {
    var text = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
    var date = new Date(text + 'T12:00:00');
    return date.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  /* ---------------- suoni e notifiche di sistema ---------------- */
  var PREFS_KEY = 'fuelcoach.notify';

  X.prefs = function () {
    var fallback = { sound: 'chime', soundOn: true, desktop: false, vibrate: true };
    try {
      var raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return Object.assign(fallback, parsed && typeof parsed === 'object' ? parsed : {});
    } catch (e) { return fallback; }
  };

  X.savePrefs = function (patch) {
    var next = Object.assign(X.prefs(), patch || {});
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch (e) { /* navigazione privata */ }
    return next;
  };

  var TONES = {
    chime: [{ f: 880, t: 0 }, { f: 1320, t: 0.12 }],
    ping: [{ f: 1046, t: 0 }],
    basso: [{ f: 320, t: 0 }, { f: 240, t: 0.1 }],
    trillo: [{ f: 1180, t: 0 }, { f: 1180, t: 0.09 }, { f: 1180, t: 0.18 }],
    silenzio: []
  };

  /* Il suono è sintetizzato: nessun file da scaricare, funziona anche offline.
     Su iOS parte solo dopo un gesto dell'utente: le preferenze si aprono da un
     tocco, quindi il contesto audio è già sbloccato. */
  var audioCtx = null;
  X.playSound = function (name) {
    var prefs = X.prefs();
    if (!prefs.soundOn) return;
    var notes = TONES[name || prefs.sound] || TONES.chime;
    if (!notes.length) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audioCtx = audioCtx || new Ctx();
      if (audioCtx.state === 'suspended' && audioCtx.resume) audioCtx.resume();
      notes.forEach(function (note) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = note.f;
        var start = audioCtx.currentTime + note.t;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.26);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
      if (prefs.vibrate && navigator.vibrate) navigator.vibrate(18);
    } catch (e) { /* audio non disponibile */ }
  };

  X.notify = function (title, body) {
    var prefs = X.prefs();
    X.playSound();
    if (!prefs.desktop || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      new Notification(title, { body: body, tag: 'fuel-coach', silent: true });
    } catch (e) { /* alcuni browser richiedono il service worker */ }
  };

  X.askDesktop = function () {
    if (typeof Notification === 'undefined') return Promise.resolve('unsupported');
    if (Notification.permission === 'granted') return Promise.resolve('granted');
    try { return Notification.requestPermission(); } catch (e) { return Promise.resolve('denied'); }
  };

  /* ---------------- componenti ---------------- */
  X.ring = function (value, max, label, center) {
    var pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    var r = 44;
    var circumference = 2 * Math.PI * r;
    var dash = (pct * circumference).toFixed(1) + ' ' + circumference.toFixed(1);
    return '<div class="ring"><svg viewBox="0 0 104 104" aria-hidden="true">' +
      '<circle class="track" cx="52" cy="52" r="' + r + '"></circle>' +
      '<circle class="value" cx="52" cy="52" r="' + r + '" stroke-dasharray="' + dash + '"></circle>' +
      '</svg><span class="center"><span><b>' + esc(center == null ? Math.round(pct * 100) + '%' : center) + '</b><small>' + esc(label || '') + '</small></span></span></div>';
  };

  X.tile = function (options) {
    var o = options || {};
    return '<section class="tile' + (o.hero ? ' hero' : '') + '">' +
      '<div class="tile-head"><span class="tile-label">' + esc(o.label || '') + '</span>' +
      (o.chip || '') + '</div>' +
      (o.body || '') +
      (o.footer || '') +
      '</section>';
  };

  X.progressBar = function (value, max, overOk) {
    var pct = max > 0 ? Math.round(value / max * 100) : 0;
    var over = !overOk && value > max * 1.03;
    return '<div class="bar' + (over ? ' over' : '') + '"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>';
  };

  X.macroLine = function (m) {
    return 'P ' + FC.util.num1(m.p) + ' g · C ' + FC.util.num1(m.c) + ' g · G ' + FC.util.num1(m.fat) + ' g';
  };

  /* Barra in basso per telefono e testata personale per ogni ruolo. */
  X.athleteTabs = [
    { id: 'oggi', label: 'Oggi', icon: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>' },
    { id: 'piano', label: 'Piano', icon: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/>' },
    { id: 'gara', label: 'Gara', icon: '<path d="M4 22V3h9l-1 4h8v9h-8l1-4H4"/>' },
    { id: 'diario', label: 'Diario', icon: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>' },
    { id: 'allenamenti', label: 'Allenamenti', icon: '<path d="M4 12h4l3-7 4 14 3-7h2"/>' },
    { id: 'salute', label: 'Salute', icon: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.5-7 10-7 10z"/>' },
    { id: 'settimana', label: 'Settimana', icon: '<path d="M4 20V12M10 20V6M16 20v-9M22 20H2"/>' },
    { id: 'ricette', label: 'Ricette', icon: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
    { id: 'messaggi', label: 'Messaggi', icon: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M22 6l-10 7L2 6"/>' },
    { id: 'assistenza', label: 'Assistenza', icon: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.5 1.5c0 1.5-2 2-2 3.5"/><circle cx="12" cy="17.2" r=".8"/>' },
    { id: 'profilo', label: 'Profilo', icon: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>' }
  ];

  /* ==================================================================== */
  /*  Dashboard dell'atleta                                                */
  /* ==================================================================== */
  var view = { tab: 'oggi', day: 0, more: false, compareWeek: '', weekOffset: 0, weekCompareOn: false, foodFilter: null, checkinPrefill: null, equipmentEdit: '' };
  var pulse = { timer: null, last: 0 };

  function currentAthlete() {
    var s = state();
    if (!s || !Array.isArray(s.athletes) || !s.athletes.length) return null;
    var mine = me() && me().athleteId ? athleteById(me().athleteId) : null;
    return mine || s.athletes[0];
  }

  function schemeById(id) { return FC.model.schemeById(id); }
  function approvedNutrition(a, date) {
    var state = FC.getState();
    return ((state && state.nutritionReviews) || []).find(function (row) {
      return row.athleteId === a.id && row.date === date && row.status === 'approved' && schemeById(row.schemeId);
    });
  }
  function dayScheme(a, index, date) {
    var approved = date && approvedNutrition(a, date);
    var id = approved ? approved.schemeId : a && a.week ? a.week[index] : null;
    return id ? schemeById(id) : null;
  }
  function todayIndex() { return weekdayOf(X.today()); }

  function unreadFor(a) {
    return (a.notes || []).filter(function (n) { return n && n.author === 'coach' && !n.readAt && !n._deleted; }).length;
  }

  /* Notifiche dal coach ancora da leggere: solo quelle dell'atleta, contate
     dai dati ad ogni disegno, così il numero si aggiorna da sé quando ne
     arriva una o quando viene segnata letta. */
  function unreadNotifFor(a) {
    var rows = (state() && state().notifications) || [];
    return rows.filter(function (n) { return n && n.to === a.id && !n.read; }).length;
  }

  function topbar(a) {
    var unread = unreadFor(a);
    return '<header class="topbar">' +
      '<span class="brand">' +
        '<span class="mark" aria-hidden="true"><svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span>' +
        '<span>Fuel <em>Coach</em></span>' +
      '</span>' +
      '<div class="actions">' +
        '<button class="iconbtn" data-x-tab="messaggi" aria-label="Messaggi">' +
          '<svg class="icon" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M22 6l-10 7L2 6"/></svg>' +
          (unread ? '<span class="count">' + unread + '</span>' : '') +
        '</button>' +
        '<button class="iconbtn" data-x-profile="1" aria-controls="profileMenu" aria-expanded="false" aria-label="Profilo">' +
          '<svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>' +
        '</button>' +
      '</div>' +
    '</header>';
  }

  function tabbar() {
    /* Nel mese della gara «Gara» sale fra le voci principali: è il giorno per
       cui si allena, non una voce da cercare sotto «Altro». Negli altri giorni
       resta lì, senza occupare spazio. */
    var nearRace = window.FCProductView && window.FCProductView.racePick
      ? window.FCProductView.racePick(currentAthlete(), X.today()) : null;
    var raceFirst = !!(nearRace && nearRace.upcoming && typeof nearRace.days === 'number' && nearRace.days >= 0 && nearRace.days <= 30);
    var primary = ['oggi', 'piano'].concat(raceFirst ? ['gara'] : []).concat(['diario', 'salute']);
    var athlete = currentAthlete();
    var unreadNotifs = athlete ? unreadNotifFor(athlete) : 0;
    function link(t) {
      var badge = t.id === 'messaggi' && unreadNotifs
        ? '<span class="count" title="' + unreadNotifs + (unreadNotifs === 1 ? ' notifica da leggere' : ' notifiche da leggere') + '">' + unreadNotifs + '</span>'
        : '';
      return '<button data-x-tab="' + t.id + '"' + (view.tab === t.id ? ' aria-current="page"' : '') + ' class="' + (view.tab === t.id ? 'on' : '') + '">' +
        '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + t.icon + '</svg><span>' + t.label + '</span>' + badge + '</button>';
    }
    return '<nav class="athlete-nav' + (view.more ? ' expanded' : '') + (primary.indexOf('gara') >= 0 ? ' race-week' : '') + '" aria-label="Navigazione atleta">' +
      '<span class="nav-caption">Il tuo spazio</span><div class="nav-primary">' + primary.map(function (id) {
        return X.athleteTabs.find(function (item) { return item.id === id; });
      }).filter(Boolean).map(link).join('') + '</div>' +
      '<div class="nav-secondary" id="athleteMore">' + X.athleteTabs.filter(function (t) { return primary.indexOf(t.id) < 0; }).map(link).join('') + '</div>' +
      '<button class="nav-more' + (primary.indexOf(view.tab) < 0 ? ' on' : '') + '" data-x-more aria-controls="athleteMore" aria-expanded="' + view.more + '">' +
        '<svg class="icon" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg><span>Altro</span></button>' +
      '<div class="nav-foot"><span class="eyebrow">Fuel Coach</span><span>Nutrizione · Allenamento · Salute</span></div></nav>';
  }

  function render(meInfo, st) {
    void meInfo; void st;
    var host = X.byId('view-mio');
    var a = currentAthlete();
    if (!host) return;
    if (!a) { host.innerHTML = '<div class="empty-box">Profilo non collegato a questa sessione.</div>'; return; }
    if (FC.getDay) view.day = FC.getDay();

    var body = '';
    if (view.tab === 'piano') body = tabPiano(a);
    else if (view.tab === 'gara') body = window.FCProductView ? window.FCProductView.race(a, false) : '<div class="empty-box">Piano gara non disponibile.</div>';
    else if (view.tab === 'diario') body = tabDiario(a);
    else if (view.tab === 'settimana') body = tabSettimana(a);
    else if (view.tab === 'allenamenti') body = tabAllenamenti(a);
    else if (view.tab === 'salute') body = tabSalute(a);
    else if (view.tab === 'ricette') body = tabRicette(a);
    else if (view.tab === 'messaggi') body = tabMessaggi(a);
    else if (view.tab === 'assistenza') body = window.FCSupport ? window.FCSupport.athleteScreen(a) : '<div class="empty-box">Centro assistenza non disponibile.</div>';
    else if (view.tab === 'profilo') body = tabProfilo(a);
    else body = tabOggi(a);

    if (window.FCCoaching) {
      if (view.tab === 'oggi') {
        var onboarding = window.FCCoaching.welcome(a) + window.FCCoaching.onboardingCard(a);
        body = onboarding + body + window.FCCoaching.requestCard(a, false);
      }
      if (view.tab === 'piano') body += window.FCCoaching.requestCard(a, false) + window.FCCoaching.versionsCard(a, false);
      if (view.tab === 'allenamenti') body += window.FCCoaching.fuelingPlanCard(a) + window.FCCoaching.fuelCard(a, false) + window.FCCoaching.sweatCard(a) + window.FCCoaching.reviewCard(a, false) + window.FCCoaching.confidenceCard(a);
      if (view.tab === 'salute') body += window.FCCoaching.confidenceCard(a);
    }

    if (window.FCProductView) {
      if (view.tab === 'diario') body = FCProductView.diary(a) + body;
      if (view.tab === 'profilo') body += FCProductView.feedback(a);
      if (view.tab === 'oggi') {
        var race = FCProductView.raceBanner(a);
        body = race + body + FCProductView.weekly(a, false);
      }
      if (view.tab === 'allenamenti') body += FCProductView.races(a, false);
    }

    /* I prossimi impegni del coach compaiono dove l'atleta guarda il piano. */
    if ((view.tab === 'oggi' || view.tab === 'piano') && window.FCCalendarView && window.FCCalendarView.athleteUpcoming) {
      body += window.FCCalendarView.athleteUpcoming(a);
    }

    var context = {
      piano: ['Il tuo piano', 'Pasti e quantità per accompagnare la tua settimana di allenamento.'],
      gara: ['La mia gara', 'Il giorno per cui ti alleni: il piano di rifornimento e l’approvazione del coach.'],
      diario: ['Diario alimentare', 'Registra pasti e idratazione e confrontali con il tuo obiettivo.'],
      settimana: ['La tua settimana', 'Peso, sonno, aderenza, pasti, attività e idratazione della settimana scelta.'],
      allenamenti: ['Allenamenti', 'Attività, carico e servizi collegati in un unico posto.'],
      salute: ['La tua salute', 'Misurazioni, esami e controlli: segui i dati nel tempo.'],
      ricette: ['Le tue ricette', 'Idee e porzioni per mettere in pratica il piano.'],
      messaggi: ['Parla con il coach', 'Aggiornamenti e indicazioni per il tuo percorso.'],
      assistenza: ['Assistenza', 'FAQ, contatti e richieste per il tuo account.'],
      profilo: ['Profilo e preferenze', 'Personalizza l’esperienza e gestisci i tuoi collegamenti.']
    }[view.tab];
    var intro = context ? '<div class="athlete-intro"><p class="eyebrow">Il tuo percorso</p><h1>' + context[0] + '</h1><p>' + context[1] + '</p></div>' : '';
    var content = host.querySelector('.athlete-content');
    if (!content) {
      host.innerHTML = topbar(a) + '<div class="athlete-workspace">' + tabbar() + '<div class="athlete-content"></div></div>' +
        '<span class="sr-only" id="oggiLive" role="status" aria-live="polite" aria-atomic="true"></span>' +
        '<input type="file" id="fitFile" accept=".fit,.tcx,.xml,.csv" style="display:none">';
      content = host.querySelector('.athlete-content');
    } else {
      /* Mantiene i controlli in uso durante l’arrivo di dati asincroni. */
      var chrome = document.createElement('template');
      chrome.innerHTML = topbar(a) + tabbar();
      var nextHeader = chrome.content.firstElementChild;
      var nextNav = nextHeader.nextElementSibling;
      var header = host.firstElementChild;
      var nav = host.querySelector('.athlete-nav');
      if (!header.isEqualNode(nextHeader)) header.replaceWith(nextHeader);
      if (!nav.isEqualNode(nextNav)) {
        var active = nav.contains(document.activeElement) && document.activeElement;
        var tab = active && active.getAttribute('data-x-tab');
        nav.replaceWith(nextNav);
        if (active) {
          var next = tab && nextNav.querySelector('[data-x-tab="' + tab + '"]');
          if (!next || !next.getClientRects().length) next = nextNav.querySelector('[data-x-more]');
          if (next) next.focus({ preventScroll: true });
        }
      }
    }
    content.innerHTML = intro + pushLostNotice(a) + body;
    if (view.tab === 'oggi') syncOggiLive(a);
    if (view.tab === 'gara' && window.FCProductView) FCProductView.bindRacePage(host);
  }

  /* Dopo un avviso perso mentre l'app era chiusa, la riga del permesso push
     sta in cima alla scheda: spiega perché e chiede il permesso solo al clic. */
  function pushLostNotice(a) {
    if (!window.FCChannels || !window.FCChannels.pushLostCard) return '';
    return window.FCChannels.pushLostCard(a);
  }

  /* ---- scheda: oggi ---- */
  /* Numeri del giorno della scheda Oggi, calcolati una volta sola: li usano
     la striscia, il riepilogo nutrizionale, il piano e la regione viva. */
  function todayStats(a) {
    var index = todayIndex();
    var sc = dayScheme(a, index, X.today());
    var plan = sc ? FC.model.computeDay(a, sc) : null;
    var target = plan ? plan.target : (a.base || 0);
    var eaten = (a.foodLog || []).filter(function (l) { return l && l.date === X.today(); });
    var sum = eaten.reduce(function (s, l) {
      s.kcal += Number(l.kcal) || 0;
      s.p += Number(l.p) || 0;
      s.c += Number(l.c) || 0;
      s.fat += Number(l.fat) || 0;
      return s;
    }, { kcal: 0, p: 0, c: 0, fat: 0 });
    var hydration = (a.hydration || []).filter(function (h) { return h && h.date === X.today(); })
      .reduce(function (s, h) { return s + (Number(h.amount) || 0); }, 0);
    return {
      index: index,
      sc: sc,
      plan: plan,
      target: target,
      eaten: eaten,
      kcalEaten: sum.kcal,
      p: sum.p,
      c: sum.c,
      fat: sum.fat,
      hydration: hydration,
      hydrationGoal: hydrationGoalFor(a, target),
      checkinDone: (a.log || []).some(function (l) { return l && l.date === X.today() && l.author === 'atleta'; }),
      unread: unreadFor(a)
    };
  }

  /* Il prossimo pasto del piano di oggi: il primo pasto non ancora registrato
     nel diario. Senza schema o con tutti i pasti registrati torna null. */
  function nextMealFor(plan, eaten) {
    if (!plan || !Array.isArray(plan.meals)) return null;
    return plan.meals.find(function (meal) {
      var name = mealOf(meal.name);
      if (!name) return true;
      return !(eaten || []).some(function (entry) { return mealOf(entry.meal) === name; });
    }) || null;
  }

  /* Un'unica regione viva per i numeri della scheda Oggi: si aggiorna solo
     quando cambiano, così il lettore di schermo non ripete tutto a ogni giro. */
  var oggiLiveSeen = null;
  function syncOggiLive(a) {
    var live = X.byId('oggiLive');
    if (!live || !a) return;
    var st = todayStats(a);
    var text = 'Oggi: ' + X.r0(st.kcalEaten) + (st.target ? ' su ' + X.r0(st.target) : '') + ' kcal; acqua ' +
      litres(st.hydration) + ' su ' + litres(st.hydrationGoal) + ' litri; check-in ' +
      (st.checkinDone ? 'fatto' : 'non ancora') + '; ' +
      (st.unread ? st.unread + (st.unread === 1 ? ' messaggio nuovo' : ' messaggi nuovi') : 'nessun messaggio nuovo') + '.';
    if (oggiLiveSeen === null) { oggiLiveSeen = text; return; }
    if (oggiLiveSeen !== text) {
      oggiLiveSeen = text;
      live.textContent = text;
    }
  }

  function tabOggi(a) {
    var st = todayStats(a);
    var approved = approvedNutrition(a, X.today());
    var index = st.index;
    var sc = st.sc;
    var plan = st.plan;
    var target = st.target;
    var eaten = st.eaten;
    var kcalEaten = st.kcalEaten;
    var p = st.p;
    var c = st.c;
    var fat = st.fat;
    var hydration = st.hydration;
    var hydrationGoal = st.hydrationGoal;
    var mt = FC.model.macroTargets(a, target);
    var checkinDone = st.checkinDone;
    var unread = st.unread;

    var macroCards = [
      { name: 'Carboidrati', value: c, target: mt.c, className: 'carbs' },
      { name: 'Proteine', value: p, target: mt.p, className: 'protein' },
      { name: 'Grassi', value: fat, target: mt.f, className: 'fats' }
    ].map(function (m) {
      return '<div class="macro-stat ' + m.className + '"><span>' + m.name + '</span><div><b>' + X.r0(m.value) + '</b><small> / ' + X.r0(m.target) + ' g</small></div>' +
        X.progressBar(m.value, m.target || 1) + '</div>';
    }).join('');
    /* Dispendio adattivo: dal peso dei check-in e dai pasti registrati. Se i dati
       non bastano non compare niente: un numero inventato è peggio di nessun
       numero. La stima si aggiorna con quello che c'è (ultimi 28 giorni). */
    var expenditure = null;
    if (window.FCExpenditure) {
      var endDate = X.today();
      var startAt = new Date(Date.parse(endDate + 'T00:00:00Z') - 27 * 86400000);
      expenditure = FCExpenditure.estimate(a.foodLog || [], a.log || [], { from: startAt.toISOString().slice(0, 10), to: endDate });
    }
    var expenditureChip = expenditure && expenditure.ok
      ? '<span class="chip" title="Stima dai pasti e dal peso">dispendio ≈ ' + X.r0(expenditure.perDay) + ' kcal · confidenza ' + expenditure.confidence + '</span>'
      : '';
    var percent = target ? Math.round(kcalEaten / target * 100) : null;
    var hero = '<section class="card nutrition-summary" aria-labelledby="oggiNutritionTitle">' +
      '<div class="card-head"><h2 id="oggiNutritionTitle">Nutrizione di oggi</h2>' +
      '<div class="chip-row"><span class="chip">' + eaten.length + ' registrazioni</span>' + expenditureChip + '</div></div>' +
      '<div class="energy-total"><strong>' + X.r0(kcalEaten) + '</strong><span>kcal assunte<br><b>' + (target ? 'su ' + X.r0(target) + ' previste' : 'obiettivo non impostato') + '</b></span></div>' +
      '<div class="energy-progress" aria-hidden="true">' + X.progressBar(kcalEaten, target || 1) + '</div>' +
      '<div class="energy-caption"><span>' + (percent != null ? percent + '% dell’obiettivo' : 'Il coach può impostare il tuo fabbisogno') + '</span><b>' +
        (target ? (kcalEaten > target ? X.r0(kcalEaten - target) + ' kcal oltre l’obiettivo' : X.r0(target - kcalEaten) + ' kcal rimanenti') : '') + '</b></div>' +
      '<div class="macro-grid">' + macroCards + '</div></section>';
    var strip = '<section class="today-strip" aria-label="Oggi in breve">' +
      '<div class="today-strip-meta">' +
        '<span>Acqua <b>' + litres(hydration) + ' / ' + litres(hydrationGoal) + ' L</b></span>' +
        '<span class="today-strip-energy">Calorie <b>' + (target ? X.r0(kcalEaten) + ' / ' + X.r0(target) + ' kcal' : X.r0(kcalEaten) + ' kcal') + '</b></span>' +
        '<span class="today-strip-weight">Peso <b>' + (a.weight ? FC.util.num1(a.weight) + ' kg' : '—') + '</b></span>' +
        '<span class="today-strip-checkin">Check-in ' + (checkinDone ? '<b class="ok">fatto</b>' : '<b>non ancora</b>') + '</span>' +
        '<span class="today-strip-messages">Messaggi ' + (unread ? '<b class="bad">' + unread + (unread === 1 ? ' nuovo' : ' nuovi') + '</b>' : '<b>nessuno</b>') + '</span>' +
      '</div>' +
      '<div class="today-strip-actions">' +
        '<button class="btn primary" data-x-tab="diario">＋ Registra un pasto</button>' +
        '<button class="btn" data-x-hydration="250">Acqua +250 ml</button>' +
        '<button class="btn ghost" data-x-tab="salute">Check-in</button>' +
      '</div>' +
    '</section>';
    var nextMeal = nextMealFor(plan, eaten);
    var nextMealRow = '';
    if (sc) {
      nextMealRow = '<div class="day-next"><h3>Prossimo pasto</h3>' + (nextMeal
        ? '<ol class="day-events"><li><button class="day-event" type="button" data-x-tab="piano"><strong>' + esc(nextMeal.name) + '</strong><small>' +
          X.r0(nextMeal.kcal) + ' kcal' + (nextMeal.items && nextMeal.items.length ? ' · ' + nextMeal.items.map(function (item) {
            return esc(item.food && item.food.name ? item.food.name : 'alimento');
          }).join(', ') : '') + '</small></button></li></ol>'
        : '<div class="empty">Hai registrato tutti i pasti di oggi.</div>') + '</div>';
    }
    var dayPlan = '<section class="card day-plan" aria-labelledby="oggiPlanTitle">' +
      '<span class="eyebrow">Il piano di oggi</span>' +
      '<svg class="plan-icon icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h4l3-7 4 14 3-7h2"/></svg>' +
      '<h2 id="oggiPlanTitle">' + (sc ? esc(sc.name) : 'Giornata senza piano') + '</h2>' +
      '<p>' + (sc ? 'Alimentazione calibrata sul carico della giornata.' : 'Chiedi al coach di assegnare un piano per oggi.') + '</p>' +
      (approved ? '<span class="chip ok">Piano approvato</span>' + (approved.note ? '<p>' + esc(approved.note) + '</p>' : '') : '') +
      (sc ? '<span class="chip">' + esc(FC.LOADS[sc.load].label) + ' · ' + X.r0(target) + ' kcal</span>' : '') +
      nextMealRow +
      '<button class="btn" data-x-tab="piano">' + (sc ? 'Consulta i pasti' : 'Apri la settimana') + ' <span aria-hidden="true">→</span></button></section>';

    var lastActivity = (a.activities || []).slice(0, 3);
    var trainingTile = X.tile({
      label: 'Ultimi allenamenti',
      chip: '<span class="chip">' + (a.activities || []).length + '</span>',
      body: lastActivity.length ? lastActivity.map(function (act) {
        return '<div class="today-row"><span class="grow">' + esc(act.name || 'Attività') +
          '<div class="hint">' + X.dateLabel(act.date) + (act.distance ? ' · ' + FC.util.num1(act.distance) + ' km' : '') + '</div></span>' +
          '<span class="kcal">' + (act.duration ? X.r0(act.duration) + '′' : '') + '</span></div>';
      }).join('') : '<div class="empty">Nessuna attività: collega Strava in Allenamenti.</div>',
      footer: '<button class="btn sm ghost" data-x-tab="allenamenti">Apri allenamenti</button>'
    });

    var lastCoach = (a.notes || []).filter(function (n) { return n && n.author === 'coach' && !n._deleted; }).slice(-1)[0];
    var messageTile = X.tile({
      label: 'Dal coach',
      chip: unread ? '<span class="chip bad">' + unread + ' nuovi</span>' : '',
      body: lastCoach
        ? '<div class="today-preview">' + esc(lastCoach.text.slice(0, 140)) + (lastCoach.text.length > 140 ? '…' : '') +
          '<div class="hint">' + esc(X.when(lastCoach.at || lastCoach.date)) + '</div></div>'
        : '<div class="empty">Nessun messaggio: scrivi tu al coach.</div>',
      footer: '<button class="btn sm' + (unread ? ' primary' : '') + '" data-x-tab="messaggi">Apri i messaggi</button>'
    });

    var assigned = (a.assignedRecipes || []).slice(-1)[0];
    var recipesTile = X.tile({
      label: 'Ricette',
      chip: '<span class="chip">' + (a.assignedRecipes || []).length + ' assegnate</span>',
      body: assigned
        ? '<div class="today-recipe">' + esc(assigned.name) + '</div><div class="hint">' +
          esc(assigned.meal || '') + ' · ' + (assigned.macros && assigned.macros.perServing ? assigned.macros.perServing.kcal : '—') + ' kcal</div>'
        : '<div class="empty">Il coach non ha ancora assegnato ricette.</div>',
      footer: '<button class="btn sm ghost" data-x-tab="ricette">Vedi le ricette</button>'
    });

    var freshness = wellnessTile(a);
    var tiles = readinessTile(a) + messageTile + (freshness || '');

    var week = '<section class="card today-week"><div class="card-head"><h2>La tua settimana</h2><span class="hint">tocca un giorno</span></div>' +
        '<div class="week">' + FC.DAYS.map(function (d, i) {
          var s = dayScheme(a, i);
          return '<button class="day-btn' + (i === index ? ' on' : '') + (s ? '' : ' empty') + '" data-x-day="' + i + '">' +
            '<span class="dow">' + d + '</span><span class="nm">' + (s ? esc(s.name) : '— libero —') + '</span>' +
            '<span class="kc">' + (s ? X.r0(FC.model.dayTarget(a, s)) + ' kcal' : '&nbsp;') + '</span></button>';
        }).join('') + '</div></section>';

    var sections = {
      actions: strip,
      nutrition: '<div class="daily-layout">' + hero + dayPlan + '</div>',
      week: week,
      monitoring: '<div class="section-heading"><h2>Monitoraggio di oggi</h2></div><div class="tiles today-support">' + tiles + '</div>',
      support: '<div class="tiles support-secondary">' + trainingTile + recipesTile + '</div>'
    };
    var order = ['actions', 'nutrition', 'monitoring', 'week', 'support'];
    return '<div class="page-head today-heading"><div><p class="eyebrow">' + esc(X.dateLabel(X.today())) + '</p><h1>La tua giornata</h1></div></div>' +
      order.map(function (section) { return sections[section]; }).join('');
  }

  function litres(ml) { return (ml / 1000).toFixed(1).replace('.', ','); }

  function hydrationGoalFor(a, target) {
    var goal = window.FCOperationalDay && window.FCOperationalDay.hydrationGoal;
    if (goal) return goal({ weight: a.weight, base: a.base, targetKcal: target });
    var base = Number(a.weight) ? Math.round(Number(a.weight) * 33 / 50) * 50 : 2500;
    var training = target && a.base ? Math.round((target - a.base) / 100) * 100 : 0;
    return Math.max(2000, Math.min(4500, base + Math.max(0, training)));
  }

  function wellnessTile(a) {
    var series = (a.wellness || []).slice(-7).reverse();
    if (!series.length) return '';
    var latest = series[0];
    var parts = [];
    if (latest.restingHr) parts.push('FC riposo ' + latest.restingHr + ' bpm');
    if (latest.hrv) parts.push('HRV ' + latest.hrv);
    if (latest.sleepHours) parts.push('sonno ' + FC.util.num1(latest.sleepHours) + ' h');
    return X.tile({
      label: 'Recupero',
      chip: '<span class="chip">' + esc(X.dateLabel(latest.date)) + '</span>',
      body: '<div class="today-preview">' + (parts.join(' · ') || 'Dati dal tuo dispositivo') +
        (latest.ctl != null ? '<div class="hint">Fitness ' + FC.util.num1(latest.ctl) + ' · fatica ' + FC.util.num1(latest.atl) + '</div>' : '') +
        '</div>'
    });
  }

  /* Prontezza sulla baseline personale: lo stesso indicatore della scheda
     Salute, in breve nella scheda Oggi. Ogni componente dice valore e media
     degli ultimi 30 giorni; senza abbastanza dati dichiara cosa manca. */
  function readinessTile(a) {
    var H = window.FCHealth;
    if (!H || typeof H.readiness !== 'function') return '';
    var result = H.readiness((a && a.metrics) || [], (a && a.log) || [], { today: X.today() });
    var rows = result.components.map(function (c) {
      var detail = c.status === 'ok'
        ? (c.key === 'checkin'
          ? [c.energy !== null ? 'energia ' + c.energy + '/5' : '', c.soreness !== null ? 'dolori ' + c.soreness + '/5' : ''].filter(Boolean).join(' · ')
          : String(c.value).replace('.', ',') + ' ' + c.unit + ' · media ' + String(c.baseline).replace('.', ',') + ' ' + c.unit)
        : c.reason;
      return '<div class="today-row"><span class="grow">' + esc(c.label) +
        '<div class="hint">' + esc(detail) + '</div></span>' +
        '<span class="kcal">' + (c.status === 'ok' ? c.score : '—') + '</span></div>';
    }).join('');
    return X.tile({
      label: 'Prontezza',
      chip: '<span class="chip">' + esc(result.ok ? result.band : 'dati insufficienti') + '</span>',
      body: (result.ok
        ? '<div class="today-preview"><b>' + result.score + ' / 100</b> sulla tua media degli ultimi ' + result.windowDays + ' giorni</div>'
        : '<div class="today-preview">Dati insufficienti per un indice: manca ' +
          esc(result.missing.map(function (m) { return m.label; }).join(', ') || 'qualcosa') + '</div>') + rows,
      footer: '<button class="btn sm ghost" data-x-tab="salute">Apri la salute</button>'
    });
  }

  /* ---- scheda: piano ---- */
  /* Il piano segue i giorni della settimana, quindi il mese intero si disegna
     riportando su ogni data la giornata-tipo del suo giorno: si vede il mese,
     non solo la settimana in corso. */
  var MONTH_NAMES = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

  function monthAnchor() {
    var text = String(view.calMonth || '');
    return /^\d{4}-\d{2}$/.test(text) ? text : X.today().slice(0, 7);
  }

  function monthLabel(anchor) {
    return MONTH_NAMES[Number(anchor.slice(5, 7)) - 1] + ' ' + anchor.slice(0, 4);
  }

  function weekdayOf(date) {
    var parts = String(date).split('-');
    return (new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getDay() + 6) % 7;
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* Data a distanza di giorni da una data AAAA-MM-GG, sempre in UTC: il
     cambio d'ora non sposta il giorno. */
  function addDaysIso(date, delta) {
    var parts = String(date || '').split('-').map(Number);
    var day = new Date(Date.UTC(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + (Number(delta) || 0)));
    return day.getUTCFullYear() + '-' + pad2(day.getUTCMonth() + 1) + '-' + pad2(day.getUTCDate());
  }

  function planMonth(a) {
    var anchor = monthAnchor();
    var year = Number(anchor.slice(0, 4));
    var month = Number(anchor.slice(5, 7));
    var pad = weekdayOf(anchor + '-01');
    var total = new Date(year, month, 0).getDate();
    var today = X.today();
    var selected = view.calDate || today;
    var cells = [];
    var i;
    for (i = 0; i < pad; i += 1) cells.push('<div class="cal-day off" aria-hidden="true"></div>');
    for (i = 1; i <= total; i += 1) {
      var date = anchor + '-' + pad2(i);
      var sc = dayScheme(a, weekdayOf(date), date);
      var plan = sc ? FC.model.computeDay(a, sc) : null;
      var meals = plan && plan.meals ? plan.meals.length : 0;
      var meta = plan ? meals + (meals === 1 ? ' pasto · ' : ' pasti · ') + X.r0(plan.tot.kcal) + ' kcal' : '—';
      cells.push('<button type="button" class="cal-day' + (date === today ? ' today' : '') + '"' +
        (date === selected ? ' aria-current="date"' : '') +
        ' data-x-pday="' + date + '"><span class="cal-num">' + i + '</span>' +
        '<span class="cal-day-name">' + esc(sc ? sc.name : 'libero') + '</span>' +
        '<span class="cal-day-meta">' + esc(meta) + '</span></button>');
    }
    while (cells.length % 7) cells.push('<div class="cal-day off" aria-hidden="true"></div>');
    return '<section class="card plan-month-card"><div class="card-head"><div><h2>Calendario del piano</h2>' +
        '<div class="hint">' + esc(monthLabel(anchor)) + ' · i pasti seguono il giorno della settimana</div></div>' +
        '<div class="calendar-actions">' +
          '<button class="btn sm ghost" data-x-pmonth="-1" aria-label="Mese precedente">‹</button>' +
          '<button class="btn sm ghost" data-x-pmonth="0">Oggi</button>' +
          '<button class="btn sm ghost" data-x-pmonth="1" aria-label="Mese successivo">›</button>' +
        '</div></div>' +
      '<div class="cal-head">' + FC.DAYS.map(function (d) {
        return '<span>' + esc(d) + '</span>';
      }).join('') + '</div>' +
      '<div class="cal-week">' + cells.join('') + '</div>' +
      '<div class="calendar-actions calendar-foot">' +
        '<button class="btn sm" data-act="printWeek">Stampa la settimana</button>' +
        '<span class="hint">Tocca un giorno per vedere i pasti.</span>' +
      '</div></section>';
  }

  /* Il piano della settimana: una riga per giorno, con i pasti del giorno e il
     totale. Toccare un giorno lo sceglie come il calendario del mese. */
  function planWeek(a) {
    var selected = view.calDate || X.today();
    var monday = addDaysIso(selected, -weekdayOf(selected));
    var sunday = addDaysIso(monday, 6);
    var thisMonday = addDaysIso(X.today(), -weekdayOf(X.today()));
    var rows = FC.DAYS.map(function (name, index) {
      var date = addDaysIso(monday, index);
      var sc = dayScheme(a, index, date);
      var plan = sc ? FC.model.computeDay(a, sc) : null;
      var meals = plan && plan.meals ? plan.meals.map(function (meal) { return meal.name; }).filter(Boolean) : [];
      return '<button type="button" class="plan-week-row' + (date === selected ? ' on' : '') + '"' +
        ' aria-pressed="' + (date === selected ? 'true' : 'false') + '" data-x-pday="' + date + '">' +
        '<span class="plan-week-day">' + esc(name) + '</span>' +
        '<span class="plan-week-main"><span class="plan-week-name">' + esc(sc ? sc.name : 'Giorno libero') + '</span>' +
          '<span class="plan-week-meals">' + (meals.length ? esc(meals.join(' · ')) : 'Nessun pasto assegnato') + '</span></span>' +
        '<span class="plan-week-total">' + (plan ? X.r0(plan.tot.kcal) + ' kcal' : '—') + '</span></button>';
    }).join('');
    return '<section class="card plan-week-card"><div class="card-head"><div><h2>Piano della settimana</h2>' +
        '<div class="hint">' + esc(X.dateLabel(monday)) + ' → ' + esc(X.dateLabel(sunday)) + ' · pasti e totale di ogni giorno</div></div>' +
        '<span class="chip">' + (monday === thisMonday ? 'questa settimana' : 'settimana scelta') + '</span></div>' +
      '<div class="plan-week">' + rows + '</div></section>';
  }

  /* Confronto fra la settimana corrente e una settimana passata del piano:
     si sceglie una versione registrata e si vedono affiancate, per ogni
     giorno e pasto, gli alimenti aggiunti, tolti o cambiati. Sola lettura:
     non tocca il piano. Senza una settimana passata dice che non c'è niente
     da confrontare. */
  function weekCompareHtml(a, pastWeek) {
    var C = window.FCCoachingBook;
    if (!C || !pastWeek || typeof C.weekCompare !== 'function' || typeof C.planSnapshot !== 'function') {
      return '<div class="empty">Confronto non disponibile.</div>';
    }
    var diff = C.weekCompare(C.planSnapshot(state(), a), pastWeek.plan);
    if (!diff || diff.same) {
      return '<div class="empty">Nessuna differenza: gli alimenti della settimana sono gli stessi in tutti i giorni.</div>';
    }
    var days = [];
    var same = [];
    diff.days.forEach(function (day) {
      var label = FC.DAYS_FULL[day.index] || ('Giorno ' + (day.index + 1));
      if (day.same) { same.push(label); return; }
      var scheme = day.beforeScheme !== day.afterScheme
        ? '<div class="hint" style="margin:2px 0 0">' + esc(day.beforeScheme || 'Giorno libero') + ' → ' +
          esc(day.afterScheme || 'Giorno libero') + '</div>'
        : '';
      var meals = day.meals.map(function (meal) {
        var before = [];
        var after = [];
        meal.changes.forEach(function (change) {
          var oldGrams = change.before == null ? '' : ' · ' + esc(String(change.before)) + ' g';
          var newGrams = change.after == null ? '' : ' · ' + esc(String(change.after)) + ' g';
          if (change.action === 'removed') {
            before.push('<div style="padding:3px 0;font-size:13px"><span class="tag">Tolto</span> ' + esc(change.food) + oldGrams + '</div>');
          } else if (change.action === 'added') {
            after.push('<div style="padding:3px 0;font-size:13px"><span class="tag">Aggiunto</span> ' + esc(change.food) + newGrams + '</div>');
          } else {
            before.push('<div style="padding:3px 0;font-size:13px"><span class="tag">Cambiato</span> ' + esc(change.food) + oldGrams + '</div>');
            after.push('<div style="padding:3px 0;font-size:13px"><span class="tag">Cambiato</span> ' + esc(change.food) + newGrams + '</div>');
          }
        });
        return '<div style="margin-top:8px"><b>' + esc(meal.name) + '</b>' +
          '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:4px">' +
            '<div style="min-width:0;overflow-wrap:anywhere"><span class="eyebrow">Settimana passata</span>' +
              (before.join('') || '<div class="hint">Nessun alimento tolto o cambiato.</div>') + '</div>' +
            '<div style="min-width:0;overflow-wrap:anywhere"><span class="eyebrow">Settimana corrente</span>' +
              (after.join('') || '<div class="hint">Nessun alimento aggiunto o cambiato.</div>') + '</div>' +
          '</div></div>';
      }).join('');
      days.push('<div style="margin-top:10px"><b>' + esc(label) + '</b>' + scheme + meals + '</div>');
    });
    return days.join('') + (same.length ? '<p class="hint" style="margin-top:10px">Senza differenze: ' +
      esc(same.join(' · ')) + '.</p>' : '');
  }

  function weekCompareCard(a) {
    var C = window.FCCoachingBook;
    if (!C || typeof C.pastWeeks !== 'function') return '';
    var past = C.pastWeeks(a);
    if (!past.length) {
      return '<div class="card" id="xWeekCompare"><div class="card-head"><h2>Confronta con una settimana passata</h2>' +
          '<span class="chip">sola lettura</span></div>' +
        '<div class="empty-box">Nessuna settimana passata registrata: niente da confrontare.</div></div>';
    }
    var picked = null;
    past.forEach(function (row) { if (!picked && row.id === view.compareWeek) picked = row; });
    if (!picked) picked = past[0];
    view.compareWeek = picked.id;
    var options = past.map(function (row) {
      return '<option value="' + esc(row.id) + '"' + (row.id === picked.id ? ' selected' : '') + '>Versione ' +
        esc(String(row.version)) + (row.createdAt ? ' · ' + esc(X.when(row.createdAt)) : '') +
        (row.reason ? ' · ' + esc(row.reason) : '') + '</option>';
    }).join('');
    return '<div class="card" id="xWeekCompare"><div class="card-head"><div><h2>Confronta con una settimana passata</h2>' +
        '<div class="hint">Sola lettura: il piano non cambia.</div></div><span class="chip">confronto</span></div>' +
      '<label class="field"><span>Settimana passata da confrontare</span>' +
        '<select class="input" id="xCompareWeek">' + options + '</select></label>' +
      '<div id="xCompareResult" aria-live="polite">' + weekCompareHtml(a, picked) + '</div></div>';
  }

  function tabPiano(a) {
    var index = view.day || 0;
    if (FC.getDay) index = FC.getDay();
    var extra = (window.FCNutrition ? window.FCNutrition.trainingCard(a) + window.FCNutrition.shoppingCard(a) : '');
    var compare = weekCompareCard(a);
    var sc = dayScheme(a, index, view.calDate || X.today());
    var detail = sc
      ? FC.render.roDay(a, sc, index)
      : '<section class="card plan-day"><div class="card-head"><h2>' + FC.DAYS_FULL[index] + '</h2>' +
          '<span class="chip">giorno libero</span></div>' +
          '<div class="empty-box">Il coach non ha assegnato un piano a questo giorno.</div></section>';
    return planMonth(a) + planWeek(a) + detail + compare + extra;
  }

  /* ---- scheda: diario ---- */
  /* Il feed del calendario del telefono: un solo indirizzo privato, lo stesso
     comando nel Diario e nel Profilo. */
  function calendarFeedCard() {
    return '<section class="card diary-calendar profile-calendar"><div class="card-head"><h2>Allenamenti nel calendario</h2>' +
        '<span class="chip">si aggiorna da sé</span></div>' +
      '<p class="hint">Un indirizzo privato da aggiungere una volta sola al calendario del telefono: allenamenti e gare compaiono lì, senza aprire l’app e senza dati di salute.</p>' +
      '<div class="profile-actions"><button class="btn" data-x-ics-token="1">Apri il feed del calendario</button></div></section>';
  }
  /* Sei pasti canonici: non si salva una voce senza sceglierne uno. */
  var DIARY_MEALS = ['Colazione', 'Spuntino mattina', 'Pranzo', 'Spuntino pomeriggio', 'Cena', 'Spuntino sera'];
  var DIARY_LEGACY = {
    'colazione': 'Colazione', 'spuntino': 'Spuntino mattina', 'pranzo': 'Pranzo',
    'merenda': 'Spuntino pomeriggio', 'cena': 'Cena', 'durante': 'Spuntino pomeriggio',
    'post attività': 'Spuntino pomeriggio', 'altro': 'Spuntino pomeriggio', 'pasto': 'Spuntino pomeriggio'
  };

  function mealOf(value) {
    var raw = String(value || '').trim();
    if (!raw) return '';
    for (var i = 0; i < DIARY_MEALS.length; i += 1) {
      if (DIARY_MEALS[i].toLowerCase() === raw.toLowerCase()) return DIARY_MEALS[i];
    }
    return DIARY_LEGACY[raw.toLowerCase()] || '';
  }

  function diaryEntryRow(l) {
    return '<div class="diary-entry"><div class="grow"><b>' + esc(l.foodName) + '</b>' +
        '<div class="diary-entry-macros">' + (Number(l.kcal) || 0) + ' kcal · P ' +
        FC.util.num1(l.p || 0) + ' · C ' + FC.util.num1(l.c || 0) + ' · G ' + FC.util.num1(l.fat || 0) +
        (l.review ? ' · da rivedere' : '') +
        (l.source ? ' · ' + esc(l.source) : '') +
        (l.estimated ? ' · stimata, non automatica' : '') +
        (l.coachNote && l.coachNote.text ? ' · <b>dal coach:</b> ' + esc(l.coachNote.text) : '') + '</div></div>' +
        '<div class="diary-entry-amount">' +
        '<input class="input num" type="number" min="1" step="1" value="' + esc(l.grams || 100) + '" data-x-foodlog-grams="' + esc(l.id) + '" aria-label="grammi">' +
        '<span class="hint">g</span>' +
        '<button class="btn ghost sm" data-x-foodlog-save="' + esc(l.id) + '">Salva</button>' +
        /* Una voce arrivata da un database esterno o scritta a mano (il piatto del
           ristorante) si salva una volta e torna nella ricerca dell'atleta. */
        (l.foodId || role() !== 'atleta' ? '' : '<button class="btn ghost sm" data-x-dish-save="' + esc(l.id) + '">Salva nei miei piatti</button>') +
        '<button class="btn ghost sm danger" data-x-foodlog-del="' + esc(l.id) + '" aria-label="Elimina">×</button></div></div>';
  }

  function tabDiario(a) {
    var day = X.today();
    var logs = (a.foodLog || []).filter(function (l) { return l.date === day; });
    var total = logs.reduce(function (s, l) {
      s.kcal += Number(l.kcal) || 0; s.p += Number(l.p) || 0; s.c += Number(l.c) || 0; s.fat += Number(l.fat) || 0; return s;
    }, { kcal: 0, p: 0, c: 0, fat: 0 });
    var sc = dayScheme(a, todayIndex(), day);
    var target = sc ? FC.model.dayTarget(a, sc) : (a.base || 0);
    var hydrationGoal = hydrationGoalFor(a, target);
    var hydration = (a.hydration || []).filter(function (h) { return h.date === day; })
      .reduce(function (s, h) { return s + (Number(h.amount) || 0); }, 0);

    var mealsHtml = DIARY_MEALS.map(function (meal) {
      var items = logs.filter(function (l) { return mealOf(l.meal) === meal; });
      if (!items.length) return '';
      var sub = items.reduce(function (s, l) {
        s.kcal += Number(l.kcal) || 0; s.p += Number(l.p) || 0; s.c += Number(l.c) || 0; s.fat += Number(l.fat) || 0; return s;
      }, { kcal: 0, p: 0, c: 0, fat: 0 });
      return '<div class="meal"><div class="meal-head"><span class="meal-name">' + esc(meal) + '</span>' +
          '<span class="meal-kcal">' + X.r0(sub.kcal) + ' kcal · P ' + FC.util.num1(sub.p) +
          ' · C ' + FC.util.num1(sub.c) + ' · G ' + FC.util.num1(sub.fat) + '</span></div>' +
        items.map(diaryEntryRow).join('') +
        '<button class="btn ghost sm" data-x-recipe-from-meal="' + esc(meal) + '">Crea una ricetta da questo pasto</button>' +
      '</div>';
    }).join('') || '<div class="empty-box">Nessun pasto registrato oggi: usa il modulo rapido qui sopra o cerca un alimento.</div>';

    var summary = '<section class="card diary-summary" aria-labelledby="diaryTodayTitle"><div class="card-head"><div><h2 id="diaryTodayTitle">Diario di oggi</h2>' +
        '<div class="hint">' + X.dateLabel(day) + ' · ' + X.r0(total.kcal) + ' kcal su ' + X.r0(target) + '</div></div>' +
        '<span class="chip">' + X.macroLine(total) + '</span></div>' +
      X.progressBar(total.kcal, target || 1) +
      '</section>';

    var todayCard = '<section class="card diary-today" aria-labelledby="diaryMealsTitle"><div class="card-head"><h2 id="diaryMealsTitle">Pasti di oggi</h2>' +
        '<span class="chip">' + logs.length + (logs.length === 1 ? ' voce' : ' voci') + '</span></div>' + mealsHtml + '</section>';

    var addCard = '<section class="card diary-add" aria-labelledby="diaryAddTitle"><div class="card-head"><div><h2 id="diaryAddTitle">Aggiungi un alimento</h2>' +
        '<div class="hint">La ricerca unisce la libreria del coach (fonti italiane) e Open Food Facts; se nessuna fonte risponde resta la libreria locale.</div></div>' +
        '<span class="chip ok">libreria + database online</span></div>' +
      '<div class="diary-search-row">' +
        '<label class="field grow"><span>Cerca alimento</span><input class="input" id="xFoodQuery" placeholder="pasta, banana, yogurt greco…" autocomplete="off"></label>' +
        '<label class="field"><span>Tipo pasto</span><select class="input" id="xFoodMeal" required aria-label="Tipo pasto">' +
          '<option value="">Pasto…</option>' +
          DIARY_MEALS.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field diary-grams"><span>Grammi</span><input class="input num" id="xFoodGrams" type="number" min="1" value="100" aria-label="grammi"></label>' +
        '<button class="btn primary" data-x-food-search="1">Cerca</button>' +
      '</div>' +
      '<label class="field"><span>Fonte della ricerca</span><select class="input" id="xFoodSource"><option value="all">Tutte le fonti</option><option value="library">Libreria coach</option><option value="external">Database esterni</option></select></label>' +
      foodFilterHtml() +
      '<form id="xBarcodeForm" class="diary-barcode">' +
        '<label class="field"><span>Codice a barre</span><input class="input" id="xBarcodeCode" inputmode="numeric" maxlength="14" autocomplete="off" aria-describedby="xBarcodeStatus"></label>' +
        '<button class="btn" type="submit">Cerca codice</button>' +
        '<button class="btn ghost" type="button" data-x-barcode-scan>Scansiona barcode</button>' +
      '</form><div id="xBarcodeStatus" class="hint" role="status"></div><div id="xBarcodeResult"></div>' +
      '<p class="hint">Senza bilancia: nel risultato scegli «grammi» o una porzione a occhio (cucchiaio, tazza, palmo…). La stima è indicativa e la dose resta correggibile nel diario.</p>' +
      '<div id="xFoodResults"></div>' +
    '</section>';

    var hydrationCard = '<section class="card" id="xHydrationCard"><div class="card-head"><h2>Idratazione</h2>' +
        '<span class="chip">' + litres(hydration) + ' / ' + litres(hydrationGoal) + ' L</span></div>' +
      X.progressBar(hydration, hydrationGoal, true) +
      '<div class="diary-actions">' +
        '<button class="btn sm" data-x-hydration="250">+250 ml</button>' +
        '<button class="btn sm" data-x-hydration="500">+500 ml</button>' +
        '<button class="btn sm" data-x-hydration="750">+750 ml</button>' +
      '</div></section>';

    var importCard = '<section class="card diary-import"><div class="card-head"><div><h2>Importa da un’altra app</h2>' +
        '<div class="hint">MyFitnessPal e gli altri diari non offrono un’API pubblica: si importa l’export CSV (MyFitnessPal → Impostazioni → Esporta dati) oppure si collega un’automazione con il token personale.</div></div>' +
        '<span class="chip">MyFitnessPal, Cronometer, Yazio</span></div>' +
      '<div class="diary-import-grid">' +
        '<label class="field"><span>App di origine</span><select class="input" id="xImportSource">' +
          '<option value="mfp">MyFitnessPal</option><option value="cronometer">Cronometer</option>' +
          '<option value="yazio">Yazio</option><option value="altro">Altro CSV</option></select></label>' +
        '<label class="field"><span>File del diario</span><input type="file" id="xImportFile" accept=".csv,.txt" class="input"></label>' +
        '<div class="diary-actions">' +
          '<button class="btn" data-x-diary-import="1">Importa file</button>' +
          '<button class="btn ghost" data-x-ingest-token="1">Token per automazioni</button>' +
        '</div>' +
      '</div>' +
      '<div id="xImportResult" class="hint" role="status"></div>' +
      '<div class="chan-pills">' +
        '<span class="chan-pill">Health Auto Export → token</span>' +
        '<span class="chan-pill">Garmin/Strava → allenamenti</span>' +
      '</div></section>';

    var exportCard = '<section class="card diary-export"><div class="card-head"><h2>Esporta il diario</h2>' +
        '<span class="chip">CSV</span></div>' +
      '<p class="hint">Il file porta le voci del mese scelto, una riga per voce: data, pasto, alimento, grammi, calorie, proteine, carboidrati e grassi. Solo le voci di questo diario; il diario non cambia.</p>' +
      '<div class="diary-export-row">' +
        '<label class="field"><span>Mese da esportare</span><input class="input" id="xExportMonth" type="month" value="' + esc(day.slice(0, 7)) + '" placeholder="AAAA-MM" maxlength="7" autocomplete="off"></label>' +
        '<button class="btn" data-x-diary-export="1">Esporta CSV</button>' +
      '</div></section>';

    var calendarCard = calendarFeedCard();
    var mealCard = window.FCAi && typeof window.FCAi.mealCard === 'function' ? window.FCAi.mealCard(a) : '';

    return summary + todayCard + mealCard + addCard + hydrationCard + importCard + exportCard + calendarCard +
      (window.FCAssistants ? window.FCAssistants.card(a) : '');
  }

  /* ---- scheda: allenamenti ---- */
  function tabAllenamenti(a) {
    var physio = window.FCPhysio;
    var activities = (a.activities || []).slice().sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
    var volume = physio ? physio.weeklyVolume(activities, 8) : [];
    var volumeChart = physio && volume.length
      ? physio.barChart({ rows: volume, label: 'Volume settimanale per sport' })
      : '<div class="chart-empty">Nessuna attività sincronizzata: quando ne arriva una, qui compare il volume delle ultime otto settimane.</div>';
    var fitness = physio ? physio.fitnessFatigue(a.wellness, activities, 56) : [];
    var loadChart = physio && fitness.length
      ? physio.lineChart({
        label: 'Forma e fatica delle ultime otto settimane',
        height: 190,
        series: [
          { name: 'Fitness', color: 'var(--accent)', points: fitness.map(function (d) { return { x: d.x, y: d.ctl }; }), area: true },
          { name: 'Fatica', color: 'var(--gold)', points: fitness.map(function (d) { return { x: d.x, y: d.atl }; }) },
          { name: 'Forma', color: 'var(--navy)', points: fitness.map(function (d) { return { x: d.x, y: d.form }; }) }
        ]
      })
      : '<div class="chart-empty">Servono attività o dati di recupero per disegnare forma e fatica.</div>';
    var latest = fitness.length ? fitness[fitness.length - 1] : null;
    var formSummary = latest
      ? '<div class="chart-summary">' +
          '<div class="kpi"><span>Fitness</span><b>' + FC.util.num1(latest.ctl) + '</b><em>media 42 giorni</em></div>' +
          '<div class="kpi"><span>Fatica</span><b>' + FC.util.num1(latest.atl) + '</b><em>media 7 giorni</em></div>' +
          '<div class="kpi"><span>Forma</span><b>' + FC.util.num1(latest.form) + '</b><em>fitness − fatica</em></div>' +
        '</div>'
      : '';

    return equipmentAlert(a) + '<section class="card chart-card"><div class="card-head"><div><h2>Volume di allenamento</h2>' +
        '<div class="hint">Minuti per settimana, divisi per sport: le ultime otto settimane con attività.</div></div>' +
        '<span class="chip">' + (activities.length ? 'ultime 8 settimane' : 'nessun dato') + '</span></div>' +
        '<div class="chart-body">' + volumeChart + '</div>' +
        '<div class="chart-legend"><span><i class="legend-accent"></i>Ciclismo</span>' +
        '<span><i class="legend-gold"></i>Corsa</span><span><i class="legend-line"></i>Altro</span></div>' +
      '</section>' +
      '<section class="card chart-card"><div class="card-head"><div><h2>Forma e fatica</h2>' +
        '<div class="hint">Fitness (media dei carichi a 42 giorni), fatica (a 7 giorni) e forma: la differenza fra le due.</div></div>' +
        '<span class="chip">calcolate dai carichi</span>' + cyclePhaseChip(a) + '</div>' +
        formSummary +
        '<div class="chart-body">' + loadChart + '</div>' +
        '<div class="chart-legend"><span><i class="legend-accent"></i>Fitness</span>' +
        '<span><i class="legend-gold"></i>Fatica</span><span><i class="legend-navy"></i>Forma</span></div>' +
      '</section>' +
      activityAnalysisCard(a) +
      bestEffortsCard(a) +
      segmentsCard(a) +
      '<section class="card"><div class="card-head"><h2>Servizi di allenamento</h2>' +
        '<span class="chip">' + ((a.integrations && a.integrations.strava && a.integrations.strava.connected) ? 'Strava attivo' : 'Strava non collegato') + '</span></div>' +
        '<p class="hint">Garmin Connect ha qui il suo collegamento diretto con la chiave personale dell’atleta. Polar, COROS, Wahoo, Suunto e Zwift si collegano una volta sola in Intervals.icu: da lì le attività arrivano qui e le <b>sedute pianificate</b> partono dal calendario. Strava non passa da Intervals.icu per scelta loro: ha il suo collegamento diretto qui sopra. TrainingPeaks non ha un’API aperta; esporta TCX o CSV e importalo.</p>' +
        FC.render.integrations(a) +
      '</section>' +
      equipmentCard(a) +
      '<section class="card"><div class="card-head"><h2>Tutte le attività</h2><span class="chip">' + activities.length + '</span></div>' +
        (activities.length ? activityRows(activities) : '<div class="empty-box">Nessuna attività sincronizzata: collegate Garmin, Strava o Intervals.icu per vederle qui.</div>') +
      '</section>';
  }

  /* Analisi dell’attività importata: giri, intervalli ripetuti, tempo in zone,
     salite e decoupling aerobico. Legge l’attività scelta e i test dell’atleta;
     non modifica niente e, se i dati non bastano, mostra cosa manca. */
  function analysisActivities(a) {
    return (a && Array.isArray(a.activities) ? a.activities : []).filter(function (act) {
      return act && act.id != null;
    }).slice().sort(function (x, y) {
      return String(y.date || '').localeCompare(String(x.date || ''));
    });
  }

  function hasActivityTrace(activity) {
    if (!activity) return false;
    if (Array.isArray(activity.laps) && activity.laps.length) return true;
    return !!(activity.samples && Array.isArray(activity.samples.t) && activity.samples.t.length >= 2);
  }

  function selectedAnalysisActivity(activities) {
    var wanted = view.analysisActivity ? String(view.analysisActivity) : '';
    var found = null;
    if (wanted) {
      activities.forEach(function (act) { if (!found && String(act.id) === wanted) found = act; });
    }
    if (found) return found;
    var detailed = null;
    activities.forEach(function (act) {
      if (!detailed && hasActivityTrace(act)) detailed = act;
    });
    return detailed || activities[0] || null;
  }

  function athleteTrainingZones(a) {
    var physio = window.FCPhysio;
    if (!physio || typeof physio.trainingZones !== 'function') return null;
    var tests = (a && Array.isArray(a.tests) ? a.tests : []).filter(function (test) {
      return test && test.kind === 'endurance';
    }).slice().sort(function (x, y) {
      return String(x.date || '').localeCompare(String(y.date || ''));
    });
    var last = tests.length ? tests[tests.length - 1] : null;
    return physio.trainingZones({
      ftp: last ? (last.ftp || last.thresholdPower) : null,
      lthr: last ? last.thresholdHr : null
    });
  }

  function analyzeActivity(a, activity) {
    var book = window.FCActivityAnalysis;
    if (!book || typeof book.analyze !== 'function') return null;
    return book.analyze(activity, { zones: athleteTrainingZones(a) });
  }

  function canFixActivityData() {
    if (role() === 'atleta') return true;
    return !!(FC.render && typeof FC.render.can === 'function' && FC.render.can('activities:review'));
  }

  function fixClock(seconds) {
    if (seconds == null || !isFinite(Number(seconds))) return '—';
    var total = Math.max(0, Math.round(Number(seconds)));
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function fixNumber(value, digits) {
    if (value == null || !isFinite(Number(value))) return '—';
    var f = Math.pow(10, digits == null ? 1 : digits);
    return String(Math.round(Number(value) * f) / f);
  }

  function fixValueText(channel, value) {
    if (value == null) return 'escluso';
    if (channel === 'hr') return fixNumber(value, 0) + ' bpm';
    if (channel === 'distance') return fixNumber(value, 2) + ' km';
    if (channel === 'speed') return fixNumber(value, 1) + ' km/h';
    return String(value);
  }

  function fixSuspectTitle(row) {
    var name = row.kind === 'hr' ? 'Frequenza cardiaca' : (row.channel === 'speed' ? 'GPS · velocità' : 'GPS · distanza');
    return name + ' · ' + fixClock(row.t);
  }

  function fixSuspectDetail(row) {
    if (row.kind === 'hr') {
      if (row.reason === 'hr-ceiling') {
        return 'FC ' + fixNumber(row.value, 0) + ' bpm oltre il massimo plausibile di ' + row.limit + ' bpm.';
      }
      return 'FC ' + fixNumber(row.value, 0) + ' bpm fra ' + fixNumber(row.previous, 0) + ' e ' +
        fixNumber(row.next, 0) + ' bpm: picco isolato.';
    }
    if (row.channel === 'speed') {
      return 'Velocità ' + fixNumber(row.value, 1) + ' km/h oltre il limite plausibile di ' + row.limitKmh + ' km/h.';
    }
    if (row.reason === 'gps-drop') {
      return 'Distanza tornata indietro di ' + fixNumber(Math.abs(row.deltaKm), 2) + ' km in ' + fixNumber(row.dt, 1) + ' s.';
    }
    return 'Salto GPS di ' + fixNumber(row.deltaKm, 2) + ' km in ' + fixNumber(row.dt, 1) + ' s (' +
      fixNumber(row.speedKmh, 1) + ' km/h; limite ' + row.limitKmh + ' km/h).';
  }

  /* Picchi impossibili di FC o GPS nella traccia scelta: elenco dei punti
     sospetti con il comando per escluderli dai calcoli, oppure la correzione
     applicata con prima/dopo e il comando per annullarla. */
  function activityFixesBox(a, activity) {
    var book = window.FCActivityFixes;
    if (!book || typeof book.detect !== 'function' || !activity) return '';
    var canFix = canFixActivityData();
    var attrs = ' data-x-activity-id="' + esc(activity.id) + '" data-x-athlete-id="' + esc(a && a.id) + '"';
    var fix = activity.sampleFix;
    if (fix && Array.isArray(fix.fixes) && fix.fixes.length) {
      var count = Array.isArray(fix.changes) ? fix.changes.length : fix.fixes.length;
      var rows = fix.fixes.map(function (row) {
        return '<div class="activity-analysis-item"><b>' + esc(fixSuspectTitle(row)) + '</b>' +
          '<span>Prima ' + esc(fixValueText(row.channel, row.before)) + ' · dopo ' + esc(fixValueText(row.channel, row.after)) + '</span></div>';
      }).join('');
      return '<section class="activity-analysis-section" aria-label="Picchi esclusi dai calcoli">' +
        '<h3 class="activity-analysis-title">Picchi esclusi dai calcoli</h3>' +
        '<p class="activity-analysis-lead"><b>Correzione applicata</b> su ' + count + (count === 1 ? ' punto' : ' punti') +
          ' della traccia. I valori originali restano disponibili per l’annullamento.</p>' +
        '<div class="activity-analysis-list">' + rows + '</div>' +
        (canFix
          ? '<div class="row wrap"><button type="button" class="btn" data-x-activity-fix="undo"' + attrs + '>Annulla correzione</button></div>'
          : '<p class="hint">Solo l’atleta o il coach possono annullare la correzione.</p>') +
      '</section>';
    }
    var suspects = book.detect(activity);
    if (!suspects.length) return '';
    var suspectRows = suspects.map(function (row) {
      return '<div class="activity-analysis-item"><b>' + esc(fixSuspectTitle(row)) + '</b>' +
        '<span>' + esc(fixSuspectDetail(row)) + '</span></div>';
    }).join('');
    return '<section class="activity-analysis-section" aria-label="Picchi sospetti">' +
      '<h3 class="activity-analysis-title">Picchi sospetti</h3>' +
      '<p class="activity-analysis-lead"><b>' + suspects.length + (suspects.length === 1 ? ' picco sospetto' : ' picchi sospetti') +
        '</b> di frequenza cardiaca o GPS nella traccia. Escludendoli non entrano nei calcoli di analisi e migliori sforzi; la modifica si può annullare.</p>' +
      '<div class="activity-analysis-list">' + suspectRows + '</div>' +
      (canFix
        ? '<div class="row wrap"><button type="button" class="btn primary" data-x-activity-fix="exclude"' + attrs + '>Escludi dai calcoli</button></div>'
        : '<p class="hint">Solo l’atleta o il coach possono escluderli dai calcoli.</p>') +
    '</section>';
  }

  /* Meteo e vento dell’attività con traccia GPS: la fonte pubblica si interroga
     solo con coordinate arrotondate, data e ora. Se mancano traccia o data si
     dice cosa manca; nessun valore si inventa. */
  var weatherView = { key: '', loading: false, loaded: false, data: null, missing: null, error: '' };

  function weatherStateFor(a, activity) {
    var key = String(a && a.id != null ? a.id : '') + '|' + String(activity && activity.id != null ? activity.id : '');
    if (weatherView.key !== key) {
      weatherView.key = key;
      weatherView.loading = false;
      weatherView.loaded = false;
      weatherView.data = null;
      weatherView.missing = null;
      weatherView.error = '';
    }
    return weatherView;
  }

  function weatherNumber(value, unit, digits) {
    if (value == null || !isFinite(Number(value))) return '—';
    var f = Math.pow(10, digits == null ? 1 : digits);
    var text = String(Math.round(Number(value) * f) / f).replace('.', ',');
    return text + (unit ? ' ' + unit : '');
  }

  function weatherTimeLabel(iso) {
    if (!iso) return '—';
    try {
      var date = new Date(String(iso));
      if (isNaN(date.getTime())) return '—';
      return date.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (error) { return '—'; }
  }

  function refreshWeatherBox(a, activity) {
    var host = X.byId('activityWeatherBox');
    if (!host) return;
    host.outerHTML = activityWeatherBox(a, activity);
  }

  function loadActivityWeather(a, activity, target) {
    var key = String(a && a.id != null ? a.id : '') + '|' + String(activity && activity.id != null ? activity.id : '');
    void target;
    if (weatherView.key !== key) return;
    api('GET', '/api/activities/weather?athleteId=' + encodeURIComponent(a.id) + '&activityId=' + encodeURIComponent(activity.id)).then(function (r) {
      if (weatherView.key !== key) return;
      weatherView.loading = false;
      if (r && r.available === false) {
        weatherView.missing = { code: r.code || 'no-gps', message: r.message || 'Meteo non disponibile per questa attività.' };
        weatherView.data = null;
        weatherView.loaded = false;
        weatherView.error = '';
      } else if (r && r.available && r.weather) {
        weatherView.data = r;
        weatherView.loaded = true;
        weatherView.missing = null;
        weatherView.error = '';
      } else {
        weatherView.error = (r && r.error) || 'Meteo non disponibile: riprova';
      }
      refreshWeatherBox(a, activity);
    }).catch(function (error) {
      if (weatherView.key !== key) return;
      weatherView.loading = false;
      weatherView.error = (error && (error.message || error.error)) || 'Meteo non disponibile: riprova';
      refreshWeatherBox(a, activity);
    });
  }

  function activityWeatherBox(a, activity) {
    if (!activity) return '';
    var book = window.FCActivityWeather;
    if (!book || typeof book.target !== 'function') return '';
    var state = weatherStateFor(a, activity);
    var target = book.target(activity);
    var attrs = ' data-x-weather-athlete="' + esc(a && a.id) + '" data-x-weather-activity="' + esc(activity.id) + '"';
    var body = '';
    var missing = !target.ok ? target : state.missing;
    if (missing) {
      state.loading = false;
      state.loaded = false;
      state.data = null;
      body = '<p class="activity-analysis-lead">' + esc(missing.message) + '</p>' +
        '<p class="hint">Nessun valore inventato: servono la traccia GPS e la data con l’ora di inizio dell’attività.</p>';
    } else {
      if (!state.loaded && !state.loading && !state.error) {
        state.loading = true;
        setTimeout(function () { loadActivityWeather(a, activity, target); }, 0);
      }
      if (state.error) {
        body = '<p class="hint" role="alert">' + esc(state.error) + '</p>' +
          '<div class="row wrap"><button type="button" class="btn sm" data-x-weather-retry="1"' + attrs + '>Riprova</button></div>';
      } else if (state.loaded && state.data) {
        var w = state.data.weather || {};
        var rows = [
          ['Condizioni', w.weather || '—'],
          ['Temperatura', weatherNumber(w.temperatureC, '°C', 1)],
          ['Vento', weatherNumber(w.windKmh, 'km/h', 1)],
          ['Direzione del vento', w.windDirectionDeg == null ? '—' : (w.windDirection || '—') + ' (' + w.windDirectionDeg + '°)'],
          ['Ora dell’attività', weatherTimeLabel(state.data.startedAt)]
        ];
        body = '<div class="activity-analysis-list">' + rows.map(function (row) {
          return '<div class="activity-analysis-item"><b>' + esc(row[0]) + '</b><span>' + esc(row[1]) + '</span></div>';
        }).join('') + '</div>' +
          '<p class="hint">Meteo e vento all’ora di inizio dell’attività (UTC ' + esc(target.hourLabel || '') + '), dalla fonte pubblica Open-Meteo.</p>';
      } else {
        body = '<p class="hint" role="status">Carico meteo e vento…</p>';
      }
    }
    return '<section class="activity-analysis-section" id="activityWeatherBox" aria-label="Meteo e vento sull’attività">' +
      '<h3 class="activity-analysis-title">Meteo e vento sull’attività</h3>' +
      body +
      (!missing ? '<p class="hint">Coordinate arrotondate a due decimali: nessun dato di salute viene inviato alla richiesta meteo.</p>' : '') +
    '</section>';
  }

  /* Lettura della seduta con l’assistente: una lettura breve e tre domande su
     come è andata, con la chiave personale di chi guarda. La lettura non tocca
     piano o carichi; le risposte dell’atleta compilano il check-in di oggi solo
     dopo la conferma, e il check-in si invia sempre a mano. */
  var sessionRead = { key: '', busy: false, reading: '', questions: [], error: '', errorCode: '', answers: ['', '', ''] };

  function sessionReadState(a, activity) {
    var key = String(a && a.id != null ? a.id : '') + '|' + String(activity && activity.id != null ? activity.id : '');
    if (sessionRead.key !== key) {
      sessionRead.key = key;
      sessionRead.busy = false;
      sessionRead.reading = '';
      sessionRead.questions = [];
      sessionRead.error = '';
      sessionRead.errorCode = '';
      sessionRead.answers = ['', '', ''];
    }
    return sessionRead;
  }

  function sessionOptions(rows, value) {
    return rows.map(function (row) {
      return '<option value="' + esc(row[0]) + '"' + (String(value == null ? '' : value) === row[0] ? ' selected' : '') + '>' + esc(row[1]) + '</option>';
    }).join('');
  }

  function sessionAnswerInput(field, index, value) {
    var attrs = ' data-x-session-answer="' + index + '"';
    if (field === 'energy') {
      return '<select class="input"' + attrs + '>' + sessionOptions([['', 'Non indicata'], ['1', '1 · Molto bassa'], ['2', '2 · Bassa'], ['3', '3 · Nella norma'], ['4', '4 · Buona'], ['5', '5 · Ottima']], value) + '</select>';
    }
    if (field === 'adherence') {
      return '<select class="input"' + attrs + '>' + sessionOptions([['', 'Non indicata'], ['low', 'Bassa'], ['medium', 'Media'], ['high', 'Alta']], value) + '</select>';
    }
    if (field === 'soreness') {
      return '<select class="input"' + attrs + '>' + sessionOptions([['', 'Non indicati'], ['1', '1 · Nessuno'], ['2', '2 · Lieve'], ['3', '3 · Moderato'], ['4', '4 · Forte'], ['5', '5 · Molto forte']], value) + '</select>';
    }
    if (field === 'sleepHours') {
      return '<input class="input num" type="number" min="0" max="24" step="0.5" placeholder="es. 8" value="' + esc(value == null ? '' : value) + '"' + attrs + '>';
    }
    if (field === 'restingHr') {
      return '<input class="input num" type="number" min="30" max="110" placeholder="es. 48" value="' + esc(value == null ? '' : value) + '"' + attrs + '>';
    }
    if (field === 'hrv') {
      return '<input class="input num" type="number" min="0" max="250" placeholder="es. 72" value="' + esc(value == null ? '' : value) + '"' + attrs + '>';
    }
    return '<input class="input" maxlength="500" placeholder="come è andata" value="' + esc(value == null ? '' : value) + '"' + attrs + '>';
  }

  function activitySessionBox(a, activity) {
    if (!activity) return '';
    var state = sessionReadState(a, activity);
    var canAnswer = role() === 'atleta';
    var attrs = ' data-x-session-athlete="' + esc(a && a.id) + '" data-x-session-activity="' + esc(activity.id) + '"';
    var hasAnswer = state.answers.some(function (value) { return String(value == null ? '' : value).trim() !== ''; });
    var body = '';
    if (state.busy) {
      body += '<p class="hint" role="status">L’assistente sta leggendo la seduta…</p>';
    } else if (state.reading) {
      body += '<p class="activity-analysis-lead"><b>Lettura</b> · ' + esc(state.reading) + '</p>' +
        '<div class="activity-analysis-list">' + state.questions.map(function (q, i) {
          var field = q && q.field ? q.field : 'note';
          var question = String(q && q.question || '');
          if (!canAnswer) {
            return '<div class="activity-analysis-item"><b>Domanda ' + (i + 1) + '</b><span>' + esc(question) + '</span></div>';
          }
          return '<label class="field"><span>Domanda ' + (i + 1) + ' · ' + esc(question) + '</span>' +
            sessionAnswerInput(field, i, state.answers[i] || '') + '</label>';
        }).join('') + '</div>' +
        (canAnswer
          ? '<div class="row wrap"><button type="button" class="btn primary" data-x-session-checkin="1"' + attrs + (hasAnswer ? '' : ' disabled') + '>Porta le risposte nel check-in</button></div>' +
            '<p class="hint">Le risposte non sono ancora nel check-in: dopo la conferma compilano il check-in di oggi, che invii tu. La lettura non cambia piano né carichi.</p>'
          : '<p class="hint">Le risposte al check-in le compila e conferma l’atleta dal proprio accesso. La lettura non cambia piano né carichi.</p>');
    }
    var errorLine = state.error
      ? '<p class="hint" role="alert">' + esc(state.error) + (state.errorCode === 'ai-not-configured' && canAnswer ? ' <button type="button" class="btn sm ghost" data-x-tab="profilo">Apri il profilo</button>' : '') + '</p>'
      : '';
    return '<section class="activity-analysis-section" id="sessionReadBox" aria-label="Lettura della seduta con l’assistente">' +
      '<h3 class="activity-analysis-title">Lettura della seduta con l’assistente</h3>' +
      '<p class="activity-analysis-lead">Una lettura breve della seduta e tre domande su come è andata, con la <b>chiave personale di chi guarda</b> (impostata nel proprio profilo). La lettura è in sola lettura e non cambia piano o carichi.</p>' +
      '<div class="row wrap"><button type="button" class="btn" data-x-session-read="1"' + attrs + (state.busy ? ' disabled' : '') + '>' +
        (state.busy ? 'L’assistente sta leggendo…' : 'Fai leggere la seduta all’assistente') + '</button></div>' +
      errorLine +
      body +
    '</section>';
  }

  function sessionAnswerChanged(target) {
    var index = Number(target.getAttribute('data-x-session-answer'));
    if (!isFinite(index) || index < 0 || index >= 3) return;
    sessionRead.answers[index] = String(target.value == null ? '' : target.value);
    var button = document.querySelector('[data-x-session-checkin]');
    if (button) {
      var has = sessionRead.answers.some(function (value) { return String(value == null ? '' : value).trim() !== ''; });
      button.disabled = !has;
    }
  }

  /* Foto e video dell'attività: allegati protetti con la posizione letta dal
     file (EXIF o metadati del video), mostrati sulla mappa della traccia nei
     punti in cui sono stati scattati. Solo l'atleta allega; l'atleta e il suo
     staff vedono. Il piano alimentare non cambia. */
  var activityMediaDraft = null;
  var activityMediaUrls = {};

  function activityMediaListFor(a, activityId) {
    var book = window.FCActivityMedia;
    if (book && typeof book.listFor === 'function') return book.listFor(a, activityId);
    return ((a && Array.isArray(a.attachments)) ? a.attachments : []).filter(function (meta) {
      return meta && meta.kind === 'activity-media' && String(meta.activityId || '') === String(activityId || '');
    });
  }

  function activityMediaOpenButton(media, athleteId, label) {
    return '<button type="button" class="btn sm" data-x-media-open="' + esc(media.id) + '" data-x-media-athlete="' + esc(athleteId) + '">' +
      esc(label || 'Apri') + '</button>';
  }

  function activityMediaCard(a, activity) {
    if (!activity) return '';
    var book = window.FCActivityMedia;
    if (!book || typeof book.listFor !== 'function') return '';
    var media = activityMediaListFor(a, activity.id);
    var canAdd = role() === 'atleta';
    var mapHtml = typeof book.activityMapHtml === 'function'
      ? book.activityMapHtml(activity, media, { label: 'Mappa dell’attività con foto e video' })
      : '';
    var rows = media.map(function (item, index) {
      var hasPoint = item.lat != null && item.lon != null;
      var kindLabel = item.mediaKind === 'video' ? 'Video' : 'Foto';
      var pointText = hasPoint
        ? 'punto ' + (index + 1) + ' sulla mappa · ' + book.pointLabel(item.lat, item.lon)
        : 'senza posizione';
      return '<div class="list-row activity-media-row">' +
        '<div class="grow"><b>' + esc(item.name) + '</b>' +
          '<div class="hint">' + esc(kindLabel) + ' · ' + esc(pointText) + '</div></div>' +
        activityMediaOpenButton(item, a && a.id, item.mediaKind === 'video' ? 'Apri video' : 'Apri foto') +
      '</div>';
    }).join('');
    var uploader = '';
    if (canAdd) {
      var draft = activityMediaDraft
        && activityMediaDraft.activityId === String(activity.id)
        && activityMediaDraft.athleteId === String(a && a.id) ? activityMediaDraft : null;
      uploader = '<div class="activity-media-add">' +
        '<label class="field"><span>Aggiungi una foto o un video all’attività</span>' +
        '<input class="input" type="file" id="activityMediaFile" accept="image/jpeg,image/png,image/heic,video/mp4,video/quicktime,video/webm" data-x-media-file="1" data-x-media-athlete="' + esc(a && a.id) + '" data-x-media-activity="' + esc(activity.id) + '"></label>' +
        '<div id="activityMediaState" class="hint" role="status">' + (draft ? esc(draft.status || 'File pronto') : 'Nessun file scelto.') + '</div>' +
        '<button type="button" class="btn primary" data-x-media-save="1" data-x-media-athlete="' + esc(a && a.id) + '" data-x-media-activity="' + esc(activity.id) + '"' + (draft ? '' : ' disabled') + '>Allega all’attività</button>' +
        '<img id="activityMediaPreview" class="activity-media-preview" alt="File scelto" hidden>' +
        '<p class="hint">Allegato protetto: lo vedono l’atleta e il suo staff. La posizione si legge dai dati GPS del file (EXIF nelle foto JPEG, metadati ISO 6709 nei video); senza posizione il file resta nell’elenco. Non entra nel piano alimentare.</p>' +
      '</div>';
    }
    return '<section class="activity-analysis-section" id="activityMediaCard" aria-label="Foto e video dell’attività">' +
      '<h3 class="activity-analysis-title">Foto e video dell’attività</h3>' +
      '<p class="activity-analysis-lead">Le foto e i video allegati all’attività, con il punto in cui sono stati scattati sulla mappa della traccia. ' +
        (canAdd ? 'Solo tu puoi aggiungerli; li vedi tu e il tuo staff.' : 'Allegati protetti: li vedono l’atleta e il suo staff.') + '</p>' +
      mapHtml +
      (media.length ? '<div class="activity-media-list">' + rows + '</div>'
        : '<div class="empty-box">Nessuna foto o video allegato a questa attività.</div>') +
      uploader +
    '</section>';
  }

  function bytesFromDataUrl(dataUrl) {
    var text = String(dataUrl || '');
    var raw = text.indexOf(',') >= 0 ? text.slice(text.indexOf(',') + 1) : text;
    try {
      var binary = atob(raw);
      var out = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
      return out;
    } catch (e) { return null; }
  }

  function fitActivityMediaImage(dataUrl, done) {
    var image = new Image();
    image.onload = function () {
      try {
        var max = 1600;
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

  function readActivityMediaFile(input) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    var book = window.FCActivityMedia;
    var athleteId = String(input.getAttribute('data-x-media-athlete') || '');
    var activityId = String(input.getAttribute('data-x-media-activity') || '');
    if (!book || !athleteId || !activityId) return;
    var mime = book.mimeForFile(file.name, file.type);
    if (!mime) {
      X.toast('Scegli una foto (JPG, PNG, HEIC) o un video (MP4, MOV, WEBM)', true);
      input.value = '';
      return;
    }
    var type = book.typeOf(mime);
    if (type.kind === 'video' && file.size > book.MAX_MEDIA_BYTES) {
      X.toast('Video troppo grande: il limite è 6 MB', true);
      input.value = '';
      return;
    }
    if (type.kind === 'photo' && file.size > 15 * 1024 * 1024) {
      X.toast('Foto troppo grande: il limite è 15 MB', true);
      input.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function (event) {
      var dataUrl = String((event && event.target && event.target.result) || '');
      if (!dataUrl) { X.toast('File non leggibile: riprova', true); return; }
      var bytes = bytesFromDataUrl(dataUrl);
      var point = bytes ? book.gpsFromBytes(mime, bytes) : null;
      function finish(ready, finalMime) {
        if (ready.length > 7900000) {
          X.toast(type.kind === 'video' ? 'Video troppo grande: il limite è 6 MB' : 'Foto troppo grande: scegline una più piccola', true);
          return;
        }
        activityMediaDraft = {
          athleteId: athleteId,
          activityId: activityId,
          name: String(file.name || 'media').slice(0, 120),
          mime: finalMime,
          data: ready,
          lat: point ? point.lat : null,
          lon: point ? point.lon : null,
          preview: type.kind === 'photo' ? ready : '',
          busy: false,
          status: 'File pronto: ' + String(file.name || 'media') + ' · ' +
            (point ? 'posizione ' + book.pointLabel(point.lat, point.lon) : 'senza posizione')
        };
        var stateEl = X.byId('activityMediaState');
        if (stateEl) stateEl.textContent = activityMediaDraft.status;
        var preview = X.byId('activityMediaPreview');
        if (preview) {
          if (type.kind === 'photo') {
            preview.src = ready;
            if (preview.removeAttribute) preview.removeAttribute('hidden');
          } else if (preview.setAttribute) {
            preview.setAttribute('hidden', '');
          }
        }
        var saveBtn = document.querySelector('[data-x-media-save]');
        if (saveBtn) saveBtn.disabled = false;
      }
      if (type.kind === 'photo') {
        fitActivityMediaImage(dataUrl, function (ready) {
          var outMime = 'image/jpeg';
          var match = /^data:([^;]+);/.exec(ready);
          if (match && /^image\//.test(match[1])) outMime = match[1];
          finish(ready, outMime);
        });
      } else {
        finish(dataUrl, mime);
      }
    };
    reader.onerror = function () { X.toast('File non leggibile: riprova', true); };
    reader.readAsDataURL(file);
    input.value = '';
  }

  function saveActivityMedia(button) {
    if (role() !== 'atleta' || !button) return;
    var athleteId = String(button.getAttribute('data-x-media-athlete') || '');
    var activityId = String(button.getAttribute('data-x-media-activity') || '');
    var a = athleteById(athleteId) || currentAthlete();
    if (!a || !activityId || !activityMediaDraft || activityMediaDraft.busy) {
      X.toast('Scegli un file da allegare', true);
      return;
    }
    if (activityMediaDraft.athleteId !== athleteId || activityMediaDraft.activityId !== activityId) {
      X.toast('Scegli un file per questa attività', true);
      return;
    }
    activityMediaDraft.busy = true;
    button.disabled = true;
    api('POST', '/api/activities/media', {
      athleteId: athleteId,
      activityId: activityId,
      name: activityMediaDraft.name,
      mime: activityMediaDraft.mime,
      data: activityMediaDraft.data,
      lat: activityMediaDraft.lat,
      lon: activityMediaDraft.lon
    }).then(function (r) {
      if (r && r.media) {
        if (!Array.isArray(a.attachments)) a.attachments = [];
        if (!a.attachments.some(function (meta) { return meta && meta.id === r.media.id; })) a.attachments.push(r.media);
      }
      activityMediaDraft = null;
      X.toast('File allegato all’attività');
      X.render();
      var host = X.byId('activityMediaCard');
      if (host && typeof host.scrollIntoView === 'function') {
        try { host.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* nulla */ }
      }
    }).catch(function (error) {
      activityMediaDraft.busy = false;
      button.disabled = false;
      X.toast((error && error.message) || 'File non allegato', true);
    });
  }

  function openActivityMedia(element) {
    var id = element && element.getAttribute ? String(element.getAttribute('data-x-media-open') || '') : String(element || '');
    if (!id) return;
    var cached = activityMediaUrls[id];
    function show(r) {
      if (!r || !r.url) { X.toast('File non disponibile', true); return; }
      var meta = r.attachment || {};
      var name = String(meta.name || 'File dell’attività');
      var isVideo = /^video\//i.test(String(meta.mime || ''));
      var media = isVideo
        ? '<video class="activity-media-full" controls playsinline preload="metadata" src="' + esc(r.url) + '">Video non supportato dal browser.</video>'
        : '<img class="activity-media-full" src="' + esc(r.url) + '" alt="' + esc(name) + '">';
      FC.util.openModal('<h2>' + esc(name) + '</h2>' +
        '<div class="activity-media-view">' + media +
        '<p class="hint">Allegato protetto dell’attività: visibile solo all’atleta e al suo staff. Il link scade dopo ' + esc(r.expiresIn || 60) + ' secondi.</p>' +
        '<div class="row"><button class="btn" type="button" data-close>Chiudi</button></div></div>');
    }
    if (cached && Date.now() - cached.at < 45000) { show(cached.data); return; }
    api('GET', '/api/attachments/' + encodeURIComponent(id)).then(function (r) {
      activityMediaUrls[id] = { data: r, at: Date.now() };
      show(r);
    }).catch(function (error) { X.toast((error && error.message) || 'File non disponibile', true); });
  }

  function activityAnalysisCard(a) {
    var book = window.FCActivityAnalysis;
    if (!book || typeof book.analysisHtml !== 'function') return '';
    var activities = analysisActivities(a);
    if (!activities.length) {
      return '<section class="card activity-analysis-card" aria-labelledby="activityAnalysisTitle">' +
        '<div class="card-head"><div><h2 id="activityAnalysisTitle">Analisi dell’attività</h2>' +
          '<div class="hint">Giri, intervalli ripetuti, tempo in zone, salite e decoupling aerobico dell’attività importata. Sola lettura.</div></div></div>' +
        '<div class="empty-box">Nessuna attività importata: l’analisi compare quando arriva la prima.</div>' +
      '</section>';
    }
    var selected = selectedAnalysisActivity(activities);
    var picker = '';
    if (activities.length > 1) {
      picker = '<label class="field activity-analysis-pick"><span>Attività da analizzare</span>' +
        '<select class="input" data-x-analysis-activity="1" data-x-analysis-athlete="' + esc(a.id) + '">' +
        activities.slice(0, 30).map(function (act) {
          var label = ((act.date || '') + ' · ' + (act.name || act.sport || act.type || 'Attività')).replace(/^ · /, '');
          return '<option value="' + esc(act.id) + '"' + (selected && String(act.id) === String(selected.id) ? ' selected' : '') + '>' +
            esc(label) + '</option>';
        }).join('') +
        '</select></label>';
    } else if (selected) {
      picker = '<p class="hint activity-analysis-picked">' +
        esc(((selected.date || '') + ' · ' + (selected.name || selected.sport || selected.type || 'Attività')).replace(/^ · /, '')) + '</p>';
    }
    return '<section class="card chart-card activity-analysis-card" aria-labelledby="activityAnalysisTitle">' +
      '<div class="card-head"><div><h2 id="activityAnalysisTitle">Analisi dell’attività</h2>' +
        '<div class="hint">Giri, intervalli ripetuti, tempo in zone, salite e decoupling aerobico dell’attività scelta. Sola lettura: se i dati non bastano si dice cosa manca, senza inventare valori. I picchi impossibili di FC o GPS si possono escludere dai calcoli e annullare.</div></div>' +
        '<span class="chip">' + (hasActivityTrace(selected) ? 'traccia' : 'solo riepilogo') + '</span></div>' +
      picker +
      '<div id="activityAnalysisResult" class="activity-analysis-result" role="region" aria-label="Analisi dell’attività">' +
        book.analysisHtml(analyzeActivity(a, selected)) +
        activityMediaCard(a, selected) +
        activityFixesBox(a, selected) +
        activityWeatherBox(a, selected) +
        activitySessionBox(a, selected) +
      '</div>' +
    '</section>';
  }

  /* Migliori sforzi per durata e distanza: legge le tracce dell’atleta,
     raggruppa per sport e mostra i record con data e attività; ogni record
     apre l’attività originale nell’analisi qui sopra. Sola lettura. */
  function bestEffortsCard(a) {
    var book = window.FCBestEfforts;
    if (!book || typeof book.compute !== 'function' || typeof book.bestEffortsHtml !== 'function') return '';
    var result = book.compute(a && a.activities);
    return '<section class="card chart-card activity-analysis-card" aria-labelledby="bestEffortsTitle">' +
      '<div class="card-head"><div><h2 id="bestEffortsTitle">Migliori sforzi</h2>' +
        '<div class="hint">Migliori sforzi per sport, durata o distanza dalle tracce importate. Compaiono solo quando la traccia copre quella durata o distanza; il comando apre l’attività originale nell’analisi. Sola lettura.</div></div>' +
        '<span class="chip">' + esc(result.count ? result.count + ' record' : 'nessun dato') + '</span></div>' +
      '<div id="bestEffortsResult" class="activity-analysis-result" role="region" aria-label="Migliori sforzi">' +
        book.bestEffortsHtml(result, { athleteId: a && a.id, dateLabel: X.dateLabel }) +
      '</div>' +
    '</section>';
  }

  /* Segmenti personali e record sui percorsi: legge le tracce GPS dell'atleta,
     confronta i tempi sullo stesso percorso e mostra miglior tempo, storico e
     heatmap delle uscite. L'atleta crea un segmento da un tratto di una propria
     attività; lo staff lo vede in sola lettura. Nessuna classifica pubblica. */
  function segmentsCard(a) {
    var book = window.FCSegments;
    if (!book || typeof book.compute !== 'function' || typeof book.segmentsHtml !== 'function') return '';
    var report = book.compute(a);
    var canCreate = role() === 'atleta';
    var form = '';
    if (canCreate) {
      var eligible = typeof book.eligibleActivities === 'function' ? book.eligibleActivities(a && a.activities) : [];
      if (!eligible.length) {
        form = '<p class="hint">Per creare un segmento serve un’attività con traccia GPS: quando ne arriva una con le coordinate, il tratto si sceglie qui.</p>';
      } else {
        var first = eligible[0];
        var firstRange = book.rangeFor(first) || { unit: 'km', max: 0 };
        var unitLabel = firstRange.unit === 'km' ? 'km' : 'min';
        var options = eligible.slice(0, 60).map(function (act) {
          var range = book.rangeFor(act) || { unit: 'km', max: 0 };
          var label = ((act.date || '') + ' · ' + (act.name || act.sport || act.type || 'Attività')).replace(/^ · /, '');
          return '<option value="' + esc(act.id) + '" data-unit="' + esc(range.unit) + '" data-max="' + esc(range.max) + '"' +
            (act === first ? ' selected' : '') + '>' + esc(label) + '</option>';
        }).join('');
        form = '<div class="segments-create">' +
          '<h3 class="activity-analysis-title">Crea un segmento personale</h3>' +
          '<p class="hint">Scegli un’attività con traccia GPS e il tratto fra due valori (chilometri dell’attività, oppure minuti se la traccia non porta la distanza): il percorso del segmento viene preso dalla traccia. I tempi si confrontano su tutte le tue attività che passano da quello stesso percorso, con miglior tempo, storico e heatmap delle uscite. I segmenti restano tuoi e visibili al tuo staff; nessuna classifica pubblica.</p>' +
          '<label class="field"><span>Attività con traccia GPS</span>' +
            '<select class="input" data-x-segment-activity="1" data-x-segment-athlete="' + esc(a && a.id) + '">' + options + '</select></label>' +
          '<label class="field"><span>Nome del segmento</span>' +
            '<input class="input" id="segmentName" maxlength="60" placeholder="es. Salita del Colle" data-x-segment-name="1"></label>' +
          '<div class="segments-range">' +
            '<label class="field"><span>Da (<span id="segmentFromUnit">' + unitLabel + '</span>)</span>' +
              '<input class="input num" type="number" min="0" step="0.1" id="segmentFrom" value="0" data-x-segment-from="1"></label>' +
            '<label class="field"><span>A (<span id="segmentToUnit">' + unitLabel + '</span>)</span>' +
              '<input class="input num" type="number" min="0" step="0.1" id="segmentTo" value="' + esc(firstRange.max) + '" data-x-segment-to="1"></label>' +
          '</div>' +
          '<div class="row wrap"><button type="button" class="btn primary" data-x-segment-save="1" data-x-segment-athlete="' + esc(a && a.id) + '">Crea segmento</button></div>' +
          '<div id="segmentFormState" class="hint" role="status"></div>' +
        '</div>';
      }
    }
    var html = book.segmentsHtml(report, {
      athleteId: a && a.id,
      dateLabel: X.dateLabel,
      activities: a && a.activities,
      canDelete: canCreate
    });
    return '<section class="card chart-card activity-analysis-card segments-card" id="xSegmentsCard" aria-labelledby="segmentsTitle">' +
      '<div class="card-head"><div><h2 id="segmentsTitle">Segmenti e record sui percorsi</h2>' +
        '<div class="hint">Dalle tracce GPS nascono segmenti personali: per ognuno il miglior tempo, lo storico dei passaggi e la heatmap delle uscite. Restano dell’atleta e visibili al suo staff, senza classifiche pubbliche. Sola lettura sui dati delle attività.</div></div>' +
        '<span class="chip">' + esc(report.count ? report.count + (report.count === 1 ? ' segmento' : ' segmenti') : 'nessun segmento') + '</span></div>' +
      form +
      '<div id="segmentsResult" class="activity-analysis-result" role="region" aria-label="Segmenti e record sui percorsi">' +
        html +
      '</div>' +
    '</section>';
  }

  function saveSegment(button) {
    if (role() !== 'atleta' || !button) return;
    var athleteId = String(button.getAttribute('data-x-segment-athlete') || '');
    var a = athleteById(athleteId) || currentAthlete();
    if (!a) return;
    var select = document.querySelector('[data-x-segment-activity]');
    var activityId = select ? String(select.value || '') : '';
    var nameEl = X.byId('segmentName');
    var name = nameEl ? String(nameEl.value || '').trim() : '';
    var fromEl = X.byId('segmentFrom');
    var toEl = X.byId('segmentTo');
    var fromRaw = fromEl ? String(fromEl.value || '').trim() : '';
    var toRaw = toEl ? String(toEl.value || '').trim() : '';
    var stateEl = X.byId('segmentFormState');
    function fail(message) {
      if (stateEl) stateEl.textContent = message;
      X.toast(message, true);
    }
    if (!activityId) { fail('Scegli un’attività con traccia GPS'); return; }
    if (!name) { fail('Dai un nome al segmento'); return; }
    if (fromRaw === '' || toRaw === '') { fail('Indica dove inizia e dove finisce il segmento'); return; }
    var from = Number(fromRaw.replace(',', '.'));
    var to = Number(toRaw.replace(',', '.'));
    if (!isFinite(from) || !isFinite(to)) { fail('Indica dove inizia e dove finisce il segmento'); return; }
    if (stateEl) stateEl.textContent = 'Creo il segmento…';
    api('POST', '/api/segments', {
      athleteId: athleteId,
      activityId: activityId,
      name: name,
      from: from,
      to: to
    }).then(function (r) {
      if (r && r.segment) {
        if (!Array.isArray(a.segments)) a.segments = [];
        if (!a.segments.some(function (row) { return row && String(row.id) === String(r.segment.id); })) a.segments.push(r.segment);
      }
      X.toast('Segmento creato');
      X.render();
      var card = X.byId('xSegmentsCard');
      if (card && typeof card.scrollIntoView === 'function') {
        try { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* nulla */ }
      }
    }).catch(function (error) {
      fail((error && error.message) || 'Segmento non creato');
    });
  }

  function deleteSegment(button) {
    if (role() !== 'atleta' || !button) return;
    var athleteId = String(button.getAttribute('data-x-segment-athlete') || '');
    var segmentId = String(button.getAttribute('data-x-segment-del') || '');
    var a = athleteById(athleteId) || currentAthlete();
    if (!a || !segmentId) return;
    api('DELETE', '/api/segments', { athleteId: athleteId, id: segmentId }).then(function () {
      a.segments = (Array.isArray(a.segments) ? a.segments : []).filter(function (row) {
        return !row || String(row.id) !== segmentId;
      });
      X.toast('Segmento eliminato');
      X.render();
    }).catch(function (error) {
      X.toast((error && error.message) || 'Segmento non eliminato', true);
    });
  }

  function segmentsActivityChanged(target) {
    var options = target && target.options ? target.options : [];
    var option = target && target.selectedIndex >= 0 ? options[target.selectedIndex] : null;
    var unit = option ? String(option.getAttribute('data-unit') || 'km') : 'km';
    var max = option ? String(option.getAttribute('data-max') || '') : '';
    var label = unit === 'km' ? 'km' : 'min';
    var fromUnit = X.byId('segmentFromUnit');
    var toUnit = X.byId('segmentToUnit');
    if (fromUnit) fromUnit.textContent = label;
    if (toUnit) toUnit.textContent = label;
    var fromEl = X.byId('segmentFrom');
    var toEl = X.byId('segmentTo');
    if (fromEl) fromEl.value = '0';
    if (toEl) toEl.value = max;
  }

  /* Le attività sincronizzate in righe che vanno a capo: data, nome e sport
     davanti, i numeri e la decisione del coach come pillole compatte. */
  function activityRows(list) {
    var a = currentAthlete();
    var items = a && Array.isArray(a.equipment) ? a.equipment : [];
    var assignments = a && a.equipmentAssignments && typeof a.equipmentAssignments === 'object' && !Array.isArray(a.equipmentAssignments)
      ? a.equipmentAssignments : {};
    var selectable = items.filter(function (item) { return item && (item.kind !== 'part' || !item.parentId); });
    var canAssign = role() === 'atleta' && selectable.length > 0;
    return '<div class="activity-list">' + list.slice(0, 60).map(function (act) {
      var review = act.review && act.review.decision === 'keep' ? 'piano confermato' : (act.review && act.review.decision === 'adapt' ? 'da adattare' : '');
      var assigned = act && act.id != null ? String(assignments[String(act.id)] || '') : '';
      var assignedName = '';
      if (assigned) {
        items.forEach(function (item) {
          if (!assignedName && item && String(item.id) === assigned) assignedName = item.name || '';
        });
      }
      var equipControl = '';
      if (canAssign && act && act.id != null) {
        equipControl = '<div class="activity-equip"><label class="equip-assign"><span>Attrezzatura</span>' +
          '<select class="input" data-x-equip-assign="' + esc(act.id) + '" data-athlete="' + esc(a.id) + '" aria-label="Attrezzatura per ' + esc(act.name || act.sport || 'attività') + '">' +
          '<option value="">Nessuna</option>' + selectable.map(function (item) {
            return '<option value="' + esc(item.id) + '"' + (assigned === String(item.id) ? ' selected' : '') + '>' + esc(item.name) + '</option>';
          }).join('') + '</select></label></div>';
      } else if (assignedName) {
        equipControl = '<div class="activity-equip"><span class="chip">' + esc(assignedName) + '</span></div>';
      }
      return '<div class="activity-row">' +
        '<div class="activity-main"><b class="activity-name">' + esc(act.name || act.sport || act.type || 'Attività') + '</b>' +
          '<span class="activity-meta">' + esc(X.dateLabel(act.date) || act.date || '') +
            (act.sport || act.type ? ' · ' + esc(act.sport || act.type) : '') + '</span></div>' +
        '<div class="activity-figures">' +
          (act.duration ? '<span class="chip">' + X.r0(act.duration) + ' min</span>' : '') +
          (act.distance ? '<span class="chip">' + FC.util.num1(act.distance) + ' km</span>' : '') +
          (act.avgHr ? '<span class="chip">FC ' + esc(act.avgHr) + '</span>' : '') +
          (review ? '<span class="chip' + (act.review.decision === 'adapt' ? ' warn' : ' ok') + '">' + esc(review) + '</span>' : '') +
        '</div>' + equipControl + '</div>';
    }).join('') + '</div>';
  }

  /* ---- attrezzatura e manutenzione ---- */
  /* Uso e stato dell'attrezzatura sono calcolati da FCEquipment con le stesse
     regole del server; qui si compone solo la scheda e l'avviso. */
  function equipmentSummaryFor(a) {
    var book = window.FCEquipment;
    if (!book || !a) return null;
    return book.summary(a.equipment, a.activities, a.equipmentAssignments, X.today());
  }

  function equipmentAlert(a) {
    var sum = equipmentSummaryFor(a);
    if (!sum || !sum.due) return '';
    var dueRows = sum.rows.filter(function (row) { return row.level === 'due'; });
    var names = dueRows.slice(0, 3).map(function (row) { return row.name; }).join(', ');
    return '<div class="notice notice-bad equipment-alert" role="alert"><b>' +
      (dueRows.length === 1 ? 'Attrezzatura da controllare' : dueRows.length + ' voci di attrezzatura da controllare') + '</b> ' +
      esc(names) + (dueRows.length > 3 ? ' e altre ' + (dueRows.length - 3) : '') +
      ': registra l’intervento nella scheda Attrezzatura qui sotto.</div>';
  }

  function equipmentStatusChip(row) {
    if (row.level === 'due') return '<span class="chip bad">Da controllare</span>';
    if (row.level === 'soon') return '<span class="chip warn">In scadenza</span>';
    return '<span class="chip ok">In ordine</span>';
  }

  function equipmentRow(row, parentName, a, canEdit, book) {
    var unitText = book.unitLabel(row.unit) || row.unit;
    var meta = 'Uso dall’ultimo intervento: ' + FC.util.num1(row.used) + ' ' + unitText;
    if (row.interval !== null && row.interval !== undefined) {
      meta += ' · intervallo ' + FC.util.num1(row.interval) + ' ' + unitText;
      if (row.remaining !== null && row.remaining !== undefined && row.remaining > 0) {
        meta += ' · mancano ' + FC.util.num1(row.remaining) + ' ' + unitText;
      }
    }
    var dueText = '';
    if (row.dueDate) {
      if (row.daysToDue !== null && row.daysToDue !== undefined) {
        if (row.daysToDue < 0) {
          dueText = 'scadenza ' + row.dueDate + ' (scaduta da ' + Math.abs(row.daysToDue) +
            (Math.abs(row.daysToDue) === 1 ? ' giorno' : ' giorni') + ')';
        } else if (row.daysToDue === 0) {
          dueText = 'scadenza oggi (' + row.dueDate + ')';
        } else {
          dueText = 'prossima scadenza ' + row.dueDate + ' (fra ' + row.daysToDue +
            (row.daysToDue === 1 ? ' giorno' : ' giorni') + ')';
        }
      } else {
        dueText = 'prossima scadenza ' + row.dueDate;
      }
    }
    var lastText = row.lastService
      ? 'Ultimo intervento: ' + row.lastService.date + ' · ' + row.lastService.note
      : 'Nessun intervento registrato';
    var reasonChips = '';
    if (row.level === 'due' || row.level === 'soon') {
      var reasons = [];
      if (row.reasons.indexOf('interval') >= 0) {
        reasons.push(row.level === 'due' && row.used >= (row.interval || 0) ? 'intervallo raggiunto' : 'vicino all’intervallo');
      }
      if (row.reasons.indexOf('date') >= 0) {
        reasons.push(row.level === 'due' && row.dueDate && row.daysToDue !== null && row.daysToDue <= 0 ? 'scadenza arrivata' : 'scadenza vicina');
      }
      if (reasons.length) reasonChips = '<span class="chip' + (row.level === 'due' ? ' bad' : ' warn') + '">' + esc(reasons.join(' · ')) + '</span>';
    }
    var log = '';
    if (row.serviceCount && row.services.length) {
      log = '<details><summary>Registro interventi (' + row.serviceCount + ')</summary><ul class="equipment-services">' +
        row.services.map(function (s) {
          return '<li><b>' + esc(s && s.date || '') + '</b> ' + esc(s && s.note || '') +
            (s && s.nextDue ? ' · prossima scadenza ' + esc(s.nextDue) : '') + '</li>';
        }).join('') + '</ul></details>';
    }
    var actions = '';
    if (canEdit) {
      actions = '<div class="equipment-row-actions">' +
        '<button class="btn sm ghost" data-x-equip-service="' + esc(row.id) + '" data-athlete="' + esc(a.id) + '">Registra intervento</button>' +
        '<button class="btn sm ghost" data-x-equip-edit="' + esc(row.id) + '" data-athlete="' + esc(a.id) + '">Modifica</button>' +
        '<button class="btn sm ghost danger" data-x-equip-del="' + esc(row.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>' +
      '</div>';
    }
    return '<div class="equipment-row">' +
      '<div class="equipment-main"><b>' + esc(row.name) + '</b>' +
        '<div class="equipment-meta">' + esc(book.kindLabel(row.kind) || row.kind) +
          (parentName ? ' · parte di ' + esc(parentName) : '') +
          (row.notes ? ' · ' + esc(row.notes) : '') + '</div>' +
        '<div class="equipment-meta">' + esc(meta) + (dueText ? ' · ' + esc(dueText) : '') + '</div>' +
        '<div class="equipment-meta">' + esc(lastText) + '</div>' + log +
      '</div>' +
      '<div class="equipment-chips">' + equipmentStatusChip(row) + reasonChips + '</div>' +
      actions +
    '</div>';
  }

  function equipmentCard(a) {
    var book = window.FCEquipment;
    if (!book || !a) return '';
    var canEdit = role() === 'atleta';
    var summary = equipmentSummaryFor(a);
    if (!summary) return '';
    var items = summary.rows;
    var byId = {};
    items.forEach(function (row) { byId[row.id] = row; });
    var editing = view.equipmentEdit
      ? items.filter(function (row) { return row.id === String(view.equipmentEdit); })[0] || null
      : null;
    if (view.equipmentEdit && !editing) view.equipmentEdit = '';
    var parents = items.filter(function (row) { return row.kind !== 'part' && (!editing || row.id !== editing.id); });
    var kindOptions = book.KINDS.map(function (kind) {
      var chosen = editing ? editing.kind === kind.key : kind.key === 'bike';
      return '<option value="' + esc(kind.key) + '"' + (chosen ? ' selected' : '') + '>' + esc(kind.label) + '</option>';
    }).join('');
    var parentOptions = '<option value="">Nessuna (bici o scarpe)</option>' + parents.map(function (row) {
      var chosen = editing && editing.parentId === row.id;
      return '<option value="' + esc(row.id) + '"' + (chosen ? ' selected' : '') + '>' + esc(row.name) + '</option>';
    }).join('');
    var unitOptions = book.UNITS.map(function (unit) {
      var chosen = editing ? editing.unit === unit.key : unit.key === 'km';
      return '<option value="' + esc(unit.key) + '"' + (chosen ? ' selected' : '') + '>' + esc(unit.label) + '</option>';
    }).join('');
    var form = canEdit
      ? '<p class="hint">' + (editing ? 'Modifica l’attrezzatura scelta. ' : 'Aggiungi bici, scarpe o una parte che si consuma. ') +
          'L’intervallo è la distanza o le ore dopo cui controllarla; la scadenza è una data.</p>' +
        '<div class="equipment-form">' +
          '<label class="field"><span>Nome</span><input class="input" id="xEquipName" maxlength="80" placeholder="es. Bici da strada" value="' + esc(editing ? editing.name : '') + '"></label>' +
          '<label class="field"><span>Tipo</span><select class="input" id="xEquipKind">' + kindOptions + '</select></label>' +
          '<label class="field"><span>Parte di</span><select class="input" id="xEquipParent">' + parentOptions + '</select></label>' +
          '<label class="field"><span>Unità di consumo</span><select class="input" id="xEquipUnit">' + unitOptions + '</select></label>' +
          '<label class="field"><span>Intervallo di controllo</span><input class="input num" id="xEquipInterval" type="number" min="0.1" max="100000" step="0.1" placeholder="es. 3000" value="' + esc(editing && editing.interval !== null && editing.interval !== undefined ? editing.interval : '') + '"></label>' +
          '<label class="field"><span>Prossima scadenza</span><input class="input" id="xEquipDueDate" type="date" value="' + esc(editing ? editing.dueDate : '') + '"></label>' +
          '<label class="field"><span>Note</span><input class="input" id="xEquipNotes" maxlength="300" placeholder="taglia, modello, altro" value="' + esc(editing ? editing.notes : '') + '"></label>' +
        '</div>' +
        '<div class="equipment-actions">' +
          '<button class="btn primary" data-x-equip-add="1" data-athlete="' + esc(a.id) + '">' + (editing ? 'Salva modifiche' : 'Aggiungi attrezzatura') + '</button>' +
          (editing ? '<button class="btn ghost" data-x-equip-cancel="1">Annulla modifica</button>' : '') +
        '</div>'
      : '';
    var list = items.length
      ? '<div class="equipment-list">' + items.map(function (row) {
          var parent = row.parentId ? byId[row.parentId] : null;
          return equipmentRow(row, parent ? parent.name : '', a, canEdit, book);
        }).join('') + '</div>'
      : '<div class="empty-box">Nessuna attrezzatura registrata: aggiungi una bici, un paio di scarpe o una parte che si consuma per tenere il conto di distanza, ore e interventi.</div>';
    return '<section class="card equipment-card" id="xEquipmentCard"><div class="card-head"><div><h2>Attrezzatura e manutenzione</h2>' +
        '<div class="hint">Bici, scarpe e parti che si consumano con distanza o ore. L’uso conta le attività associate dopo l’ultimo intervento; l’avviso compare quando una parte è da controllare.</div></div>' +
        '<span class="chip">' + summary.total + (summary.total === 1 ? ' voce' : ' voci') + '</span></div>' +
      form + list +
    '</section>';
  }

  function openEquipmentService(a, item) {
    FC.util.openModal('<h2>Registra intervento</h2>' +
      '<p class="hint">' + esc(item.name) + ' · dopo l’intervento l’uso riparte da quella data.</p>' +
      '<label class="field"><span>Data</span><input class="input" id="xEquipServiceDate" type="date" value="' + esc(X.today()) + '" maxlength="10"></label>' +
      '<label class="field"><span>Cosa è stato fatto</span><textarea class="input" id="xEquipServiceNote" rows="3" maxlength="300" placeholder="es. cambio catena, pulizia, controllo freni"></textarea></label>' +
      '<label class="field"><span>Prossima scadenza (facoltativa)</span><input class="input" id="xEquipServiceNext" type="date" maxlength="10"></label>' +
      '<p class="hint">La prossima scadenza, se indicata, aggiorna quella dell’attrezzatura.</p>' +
      '<div class="modal-actions">' +
        '<button class="btn primary" data-x-equip-service-save="' + esc(item.id) + '" data-athlete="' + esc(a.id) + '">Salva intervento</button>' +
        '<button class="btn ghost" data-close>Chiudi</button>' +
      '</div>');
  }

  /* La fase del ciclo accanto ai carichi settimanali: legge solo l'archivio
     dell'atleta e non cambia piano, carichi o diario. Senza diario o senza
     periodo registrato non mostra niente. */
  function cyclePhaseChip(a) {
    var book = window.FCCycle;
    if (!book || !a) return '';
    var status = book.analysis(a.cycleLog, X.today());
    if (!status || !status.phase) return '';
    return '<span class="chip cycle-phase-chip">Ciclo: ' + esc(status.phaseLabel) + ' · giorno ' + esc(String(status.cycleDay)) + '</span>';
  }

  /* ---- scheda: settimana ---- */
  /* Numeri di una settimana (lunedì–domenica) dall'archivio dell'atleta:
     solo letture filtrate, nessuna modifica. */
  function weekStats(a, monday) {
    var sunday = addDaysIso(monday, 6);
    var days = [];
    var i;
    for (i = 0; i < 7; i += 1) days.push(addDaysIso(monday, i));
    var checkins = (a.log || []).filter(function (row) {
      var date = row && row.date != null ? String(row.date) : '';
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= monday && date <= sunday &&
        (!row.author || row.author === 'atleta');
    });
    var weights = [];
    var sleeps = [];
    var adherenceScore = 0;
    var adherenceCount = 0;
    checkins.forEach(function (row) {
      var weight = Number(row.weight);
      if (row.weight != null && row.weight !== '' && isFinite(weight) && weight > 0) weights.push(weight);
      var sleep = Number(row.sleepHours);
      if (row.sleepHours != null && row.sleepHours !== '' && isFinite(sleep) && sleep >= 0) sleeps.push(sleep);
      if (row.adherence === 'high') { adherenceScore += 3; adherenceCount += 1; }
      else if (row.adherence === 'medium') { adherenceScore += 2; adherenceCount += 1; }
      else if (row.adherence === 'low') { adherenceScore += 1; adherenceCount += 1; }
    });
    var mealCounts = days.map(function (date) {
      return (a.foodLog || []).filter(function (entry) {
        return entry && String(entry.date || '') === date;
      }).length;
    });
    var hydrationTotal = (a.hydration || []).filter(function (h) {
      var date = h && h.date != null ? String(h.date) : '';
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= monday && date <= sunday;
    }).reduce(function (s, h) { return s + (Number(h.amount) || 0); }, 0);
    return {
      monday: monday,
      sunday: sunday,
      days: days,
      weights: weights,
      sleeps: sleeps,
      adherenceCount: adherenceCount,
      avgWeight: weights.length ? weights.reduce(function (s, v) { return s + v; }, 0) / weights.length : null,
      avgSleep: sleeps.length ? sleeps.reduce(function (s, v) { return s + v; }, 0) / sleeps.length : null,
      adherencePct: adherenceCount ? Math.round(adherenceScore / (adherenceCount * 3) * 100) : null,
      mealCounts: mealCounts,
      mealTotal: mealCounts.reduce(function (s, count) { return s + count; }, 0),
      hydrationTotal: hydrationTotal
    };
  }

  /* CSV della settimana: una riga per ciascuno dei sette giorni con data,
     pasti registrati, peso, sonno, aderenza e idratazione; i valori mancanti
     restano vuoti. Legge solo l'atleta collegato e non modifica l'archivio. */
  function weekCsv(a, monday) {
    var days = [];
    var byDay = {};
    var i;
    for (i = 0; i < 7; i += 1) {
      var date = addDaysIso(monday, i);
      days.push(date);
      byDay[date] = { meals: 0, weight: null, sleep: null, adherence: '', hydration: 0, hydrationSeen: false };
    }
    (a.log || []).forEach(function (row) {
      if (!row) return;
      var day = byDay[row.date != null ? String(row.date) : ''];
      if (!day || (row.author && row.author !== 'atleta')) return;
      var weight = Number(row.weight);
      if (row.weight != null && row.weight !== '' && isFinite(weight) && weight > 0) day.weight = weight;
      var sleep = Number(row.sleepHours);
      if (row.sleepHours != null && row.sleepHours !== '' && isFinite(sleep) && sleep >= 0) day.sleep = sleep;
      if (row.adherence === 'high' || row.adherence === 'medium' || row.adherence === 'low') day.adherence = row.adherence;
    });
    (a.foodLog || []).forEach(function (entry) {
      var day = entry && byDay[String(entry.date || '')];
      if (day) day.meals += 1;
    });
    (a.hydration || []).forEach(function (h) {
      var day = h && byDay[String(h.date || '')];
      if (!day) return;
      var amount = Number(h.amount);
      if (isFinite(amount)) {
        day.hydration += amount;
        day.hydrationSeen = true;
      }
    });
    var hasData = false;
    var lines = ['data,pasti_registrati,peso,sonno,aderenza,idratazione'];
    days.forEach(function (date) {
      var day = byDay[date];
      var hydration = day.hydrationSeen && day.hydration > 0 ? String(Math.round(day.hydration)) : '';
      if (day.meals > 0 || day.weight != null || day.sleep != null || day.adherence || hydration) hasData = true;
      lines.push([
        '"' + date + '"',
        String(day.meals),
        day.weight == null ? '' : FC.util.num1(day.weight),
        day.sleep == null ? '' : FC.util.num1(day.sleep),
        day.adherence ? '"' + day.adherence + '"' : '',
        hydration
      ].join(','));
    });
    return { csv: lines.join('\n') + '\n', hasData: hasData, rows: 7, start: days[0], end: days[6] };
  }

  /* Differenza rispetto alla settimana prima: se in una delle due manca il
     dato, al posto del numero c'è la nota; non modifica niente. */
  function weekDelta(current, previous, format) {
    if (current == null || previous == null) {
      return '<div class="week-delta week-delta-missing">' +
        (current == null && previous == null ? 'mancano dati in entrambe le settimane' : 'manca in una delle due settimane') + '</div>';
    }
    var diff = current - previous;
    var sign = diff > 0 ? '+' : (diff < 0 ? '-' : '');
    return '<div class="week-delta">' + sign + esc(format(Math.abs(diff))) + '</div>';
  }

  /* La settimana dell'atleta in sola lettura: peso, sonno e aderenza dai
     check-in, i pasti registrati giorno per giorno, le attività e
     l'idratazione media. Legge solo l'archivio dell'atleta collegato e non
     lo modifica. */
  function tabSettimana(a) {
    a = a || {};
    var today = X.today();
    var offset = Number(view.weekOffset) || 0;
    var monday = addDaysIso(today, -weekdayOf(today) + 7 * offset);
    var thisMonday = addDaysIso(today, -weekdayOf(today));
    var stats = weekStats(a, monday);
    var days = stats.days;
    var sunday = stats.sunday;
    var i;
    var compareOn = !!view.weekCompareOn;
    var prevMonday = addDaysIso(monday, -7);
    var prevSunday = addDaysIso(prevMonday, 6);
    var prevStats = compareOn ? weekStats(a, prevMonday) : null;
    var currentHydration = stats.hydrationTotal > 0 ? stats.hydrationTotal / 7 : null;
    var previousHydration = prevStats && prevStats.hydrationTotal > 0 ? prevStats.hydrationTotal / 7 : null;
    var currentMeals = stats.mealTotal > 0 ? stats.mealTotal : null;
    var previousMeals = prevStats && prevStats.mealTotal > 0 ? prevStats.mealTotal : null;

    var weightDelta = compareOn ? weekDelta(stats.avgWeight, prevStats.avgWeight, function (v) { return FC.util.num1(v) + ' kg'; }) : '';
    var sleepDelta = compareOn ? weekDelta(stats.avgSleep, prevStats.avgSleep, function (v) { return FC.util.num1(v) + ' h'; }) : '';
    var adherenceDelta = compareOn ? weekDelta(stats.adherencePct, prevStats.adherencePct, function (v) { return Math.round(v) + '%'; }) : '';
    var mealsDelta = compareOn ? weekDelta(currentMeals, previousMeals, function (v) { return v + (v === 1 ? ' pasto' : ' pasti'); }) : '';
    var hydrationDelta = compareOn ? weekDelta(currentHydration, previousHydration, function (v) { return litres(v) + ' L / giorno'; }) : '';
    var anyMissing = compareOn && (
      stats.avgWeight == null || prevStats.avgWeight == null ||
      stats.avgSleep == null || prevStats.avgSleep == null ||
      stats.adherencePct == null || prevStats.adherencePct == null ||
      currentMeals == null || previousMeals == null ||
      currentHydration == null || previousHydration == null
    );

    var activities = (a.activities || []).filter(function (act) {
      var date = act && act.date != null ? String(act.date) : '';
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= monday && date <= sunday;
    }).sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });

    var coachNotes = Array.isArray(a.weeklyCoachNotes) ? a.weeklyCoachNotes : [];
    var coachNote = '';
    for (var n = 0; n < coachNotes.length; n += 1) {
      if (coachNotes[n] && String(coachNotes[n].week || '') === monday && String(coachNotes[n].text || '').trim()) {
        coachNote = String(coachNotes[n].text).trim();
        break;
      }
    }

    var mondayLabel = X.dateLabel(monday) || monday;
    var sundayLabel = X.dateLabel(sunday) || sunday;
    var yearText = monday.slice(0, 4) === sunday.slice(0, 4)
      ? monday.slice(0, 4)
      : monday.slice(0, 4) + '–' + sunday.slice(0, 4);
    var weekState = monday === thisMonday ? 'questa settimana' : (offset < 0 ? 'settimana passata' : 'settimana futura');
    var title = 'Settimana ' + mondayLabel + ' – ' + sundayLabel;

    var compareBar = '<div class="week-compare">' +
      '<button type="button" class="btn sm ghost week-compare-btn" data-x-week-compare="1" aria-pressed="' + (compareOn ? 'true' : 'false') + '">Confronta con la settimana prima</button>' +
      '<button type="button" class="btn sm ghost week-export-btn" data-x-week-export="1">Esporta settimana CSV</button>' +
      (compareOn
        ? '<div class="hint week-compare-label">Confronto con la settimana ' +
            esc((X.dateLabel(prevMonday) || prevMonday) + ' – ' + (X.dateLabel(prevSunday) || prevSunday)) + '</div>'
        : '') +
      (anyMissing
        ? '<p class="hint week-compare-note" role="status">Mancano dati in una delle due settimane: la differenza compare solo dove ci sono valori in entrambe.</p>'
        : '') +
    '</div>';

    var summary = '<section class="card week-card" aria-labelledby="weekTitle" data-week-start="' + esc(monday) + '" data-week-end="' + esc(sunday) + '">' +
      '<div class="card-head week-head">' +
        '<div><h2 id="weekTitle">' + esc(title) + '</h2>' +
          '<div class="hint">' + esc(yearText) + ' · ' + esc(weekState) + ' · sola lettura</div></div>' +
        '<div class="week-nav" role="group" aria-label="Cambia settimana">' +
          '<button type="button" class="btn sm ghost week-arrow" data-x-week="-1" aria-label="Settimana precedente">‹</button>' +
          '<button type="button" class="btn sm ghost week-arrow" data-x-week="1" aria-label="Settimana successiva">›</button>' +
        '</div>' +
      '</div>' +
      compareBar +
      '<div class="chart-summary week-summary">' +
        '<div class="kpi"><span>Peso medio</span><b>' + (stats.avgWeight == null ? '—' : esc(FC.util.num1(stats.avgWeight)) + ' kg') + '</b>' +
          '<em>' + (stats.weights.length ? stats.weights.length + ' check-in' : 'nessun dato') + '</em>' + weightDelta + '</div>' +
        '<div class="kpi"><span>Sonno medio</span><b>' + (stats.avgSleep == null ? '—' : esc(FC.util.num1(stats.avgSleep)) + ' h') + '</b>' +
          '<em>' + (stats.sleeps.length ? stats.sleeps.length + ' check-in' : 'nessun dato') + '</em>' + sleepDelta + '</div>' +
        '<div class="kpi"><span>Aderenza al piano</span><b>' + (stats.adherencePct == null ? '—' : stats.adherencePct + '%') + '</b>' +
          '<em>' + (stats.adherenceCount ? 'su ' + stats.adherenceCount + ' check-in' : 'nessun dato') + '</em>' + adherenceDelta + '</div>' +
      '</div></section>';

    var mealsChart;
    if (stats.mealTotal) {
      var width = 640;
      var height = 200;
      var pad = { l: 28, r: 12, t: 22, b: 28 };
      var maxMeals = Math.max.apply(null, stats.mealCounts) || 1;
      var plotH = height - pad.t - pad.b;
      var slot = (width - pad.l - pad.r) / 7;
      var barW = Math.max(8, Math.min(38, slot * 0.56));
      var mealLabels = [];
      var bars = [];
      for (i = 0; i < 7; i += 1) {
        var count = stats.mealCounts[i];
        var x = pad.l + slot * i + (slot - barW) / 2;
        var barH = count ? Math.max(2, (count / maxMeals) * plotH) : 0;
        var barY = height - pad.b - barH;
        if (count) {
          bars.push('<rect class="week-chart-bar" x="' + x.toFixed(1) + '" y="' + barY.toFixed(1) + '" width="' +
            barW.toFixed(1) + '" height="' + barH.toFixed(1) + '" rx="3"></rect>');
        }
        bars.push('<text class="chart-label" x="' + (x + barW / 2).toFixed(1) + '" y="' + (barY - 5).toFixed(1) +
          '" text-anchor="middle">' + count + '</text>');
        bars.push('<text class="chart-label" x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 8) +
          '" text-anchor="middle">' + esc(FC.DAYS[i]) + '</text>');
        mealLabels.push(FC.DAYS[i] + ' ' + count);
      }
      mealsChart = '<div class="chart-body"><svg class="chart" viewBox="0 0 ' + width + ' ' + height +
        '" role="img" aria-label="' + esc('Pasti registrati giorno per giorno: ' + mealLabels.join(', ')) +
        '" preserveAspectRatio="xMidYMid meet">' +
        '<line x1="' + pad.l + '" y1="' + (height - pad.b) + '" x2="' + (width - pad.r) + '" y2="' + (height - pad.b) +
        '" class="chart-grid"></line>' + bars.join('') + '</svg></div>';
    } else {
      mealsChart = '<div class="chart-empty">Nessun pasto registrato in questa settimana.</div>';
    }
    var mealsCard = '<section class="card chart-card" aria-labelledby="weekMealsTitle">' +
      '<div class="card-head"><div><h2 id="weekMealsTitle">Pasti registrati</h2>' +
        '<div class="hint">Voci del diario alimentare giorno per giorno, da lunedì a domenica.</div></div>' +
        '<span class="chip">' + stats.mealTotal + (stats.mealTotal === 1 ? ' pasto' : ' pasti') + '</span>' + mealsDelta + '</div>' +
      mealsChart + '</section>';

    var activitiesCard = '<section class="card" aria-labelledby="weekActivitiesTitle">' +
      '<div class="card-head"><div><h2 id="weekActivitiesTitle">Attività della settimana</h2>' +
        '<div class="hint">Le attività sincronizzate nei giorni della settimana scelta.</div></div>' +
        '<span class="chip">' + activities.length + '</span></div>' +
      (activities.length ? activityRows(activities) : '<div class="empty-box">Nessuna attività in questa settimana.</div>') +
      '</section>';

    var hydrationCard = '<section class="card week-hydration-card" aria-label="Idratazione media della settimana">' +
      '<div class="week-hydration-line">' +
        '<div><h2>Idratazione media</h2>' +
          '<div class="hint">Acqua registrata nella settimana, media giornaliera sui sette giorni.</div></div>' +
        '<div class="week-hydration-values"><b class="week-hydration-value">' + (stats.hydrationTotal > 0 ? esc(litres(stats.hydrationTotal / 7)) + ' L / giorno' : 'nessun dato') + '</b>' + hydrationDelta + '</div>' +
      '</div></section>';

    var coachNoteCard = '<section class="card week-coach-note-card" aria-labelledby="weekCoachNoteTitle">' +
      '<div class="card-head"><div><h2 id="weekCoachNoteTitle">Nota settimanale del coach</h2>' +
        '<div class="hint">Per la settimana scelta, in sola lettura.</div></div></div>' +
      (coachNote
        ? '<p class="week-coach-note-text">' + esc(coachNote) + '</p>'
        : '<p class="hint">Nessuna nota del coach per questa settimana.</p>') +
      '</section>';

    /* Pianificato e svolto della settimana: lo stesso confronto del calendario
       dello staff, in sola lettura. Le sedute sono quelle del calendario
       dell'atleta; il carico è stimato da minuti × intensità. */
    var planCard = '';
    var calendarBook = window.FCCalendar;
    if (calendarBook && typeof calendarBook.trainingComparison === 'function') {
      var calendarState = FC.getState ? FC.getState() : null;
      var calendarEvents = calendarState && calendarState.calendar && Array.isArray(calendarState.calendar.events)
        ? calendarState.calendar.events : [];
      var comparison = calendarBook.trainingComparison(calendarEvents, monday, sunday, { athleteId: a.id, today: today });
      if (comparison) {
        planCard = '<section class="card week-plan-compare" aria-labelledby="weekPlanCompareTitle">' +
          '<div class="card-head"><div><h2 id="weekPlanCompareTitle">Pianificato e svolto</h2>' +
            '<div class="hint">Sedute in calendario e carico stimato della settimana scelta: pianificate, svolte (segnate come fatte) e saltate. Sola lettura.</div></div>' + cyclePhaseChip(a) + '</div>' +
          calendarBook.comparisonHtml(comparison) +
          '</section>';
      }
    }

    return summary + planCard + coachNoteCard + mealsCard + activitiesCard + hydrationCard;
  }

  /* ---- viste del coach: gli stessi dati dell'atleta, in sola lettura ----
     Il coach deve vedere ciò che l'atleta registra (diario alimentare,
     allenamenti importati, ricette) senza i comandi che scrivono al posto suo:
     gli inserimenti restano nelle schede che solo lui può compilare. */
  function dayKeyBack(offset) {
    var d = new Date();
    d.setDate(d.getDate() - (offset || 0));
    function two(n) { return n < 10 ? '0' + n : String(n); }
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate());
  }

  function coachDiary(a) {
    if (!a) return '<div class="empty-box">Nessun atleta selezionato.</div>';
    var day = X.today();
    var sc = dayScheme(a, todayIndex());
    var target = sc ? FC.model.dayTarget(a, sc) : (a.base || 0);
    var logs = (a.foodLog || []).filter(function (l) { return l && l.date === day; });
    var total = logs.reduce(function (s, l) {
      s.kcal += Number(l.kcal) || 0;
      s.p += Number(l.p) || 0;
      s.c += Number(l.c) || 0;
      s.fat += Number(l.fat) || 0;
      return s;
    }, { kcal: 0, p: 0, c: 0, fat: 0 });
    var hydration = (a.hydration || []).filter(function (h) { return h && h.date === day; })
      .reduce(function (s, h) { return s + (Number(h.amount) || 0); }, 0);

    var meals = DIARY_MEALS.map(function (meal) {
      var items = logs.filter(function (l) { return mealOf(l.meal) === meal; });
      if (!items.length) return '';
      var kcal = items.reduce(function (s, l) { return s + (Number(l.kcal) || 0); }, 0);
      return '<div class="meal"><div class="meal-head"><span class="meal-name">' + esc(meal) + '</span>' +
          '<span class="meal-kcal">' + X.r0(kcal) + ' kcal · ' + items.length + (items.length === 1 ? ' voce' : ' voci') + '</span></div>' +
        items.map(function (l) {
          return '<div class="list-row" style="padding:6px 0"><div class="grow"><b>' + esc(l.foodName || 'alimento') + '</b>' +
            '<div class="hint" style="margin:0">' + (l.grams ? esc(l.grams) + ' g · ' : '') + (Number(l.kcal) || 0) + ' kcal' +
            (l.source ? ' · ' + esc(l.source) : '') + '</div>' +
            (l.coachNote && l.coachNote.text ? '<div class="hint" style="margin:0"><b>Il tuo commento:</b> ' + esc(l.coachNote.text) + '</div>' : '') +
            '</div>' +
            '<button class="btn ghost sm" data-coach-note="' + esc(l.id) + '" data-coach-note-athlete="' + esc(a.id) + '">' +
              (l.coachNote && l.coachNote.text ? 'Cambia' : 'Commenta') + '</button></div>';
        }).join('') + '</div>';
    }).join('') || '<div class="empty">Nessun pasto registrato oggi.</div>';

    var week = [];
    for (var i = 0; i < 7; i += 1) {
      var key = dayKeyBack(i);
      var rows = (a.foodLog || []).filter(function (l) { return l && l.date === key; });
      var kcal = rows.reduce(function (s, l) { return s + (Number(l.kcal) || 0); }, 0);
      week.push({ date: key, kcal: kcal, count: rows.length });
    }
    var weekMax = week.reduce(function (m, d) { return Math.max(m, d.kcal); }, 1);

    return '<div class="card"><div class="card-head"><div><h2>Diario di oggi</h2>' +
        '<div class="hint">' + X.dateLabel(day) + ' · ' + X.r0(total.kcal) + ' kcal su ' + X.r0(target) + '</div></div>' +
        '<span class="chip">' + X.macroLine(total) + '</span></div>' +
      X.progressBar(total.kcal, target || 1) +
      '<p class="hint" style="margin-top:8px">Idratazione ' + hydration + ' ml.</p>' +
      '<p class="hint">Sola lettura: il diario lo compila l’atleta dal suo accesso.</p>' +
    '</div>' +

    '<div class="card"><div class="card-head"><h2>Pasti di oggi</h2><span class="hint" style="margin:0">' + logs.length + ' voci</span></div>' + meals + '</div>' +

    '<div class="card"><div class="card-head"><h2>Ultimi 7 giorni</h2><span class="hint" style="margin:0">kcal registrate</span></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Giorno</th><th>kcal</th><th>Voci</th><th></th></tr></thead><tbody>' +
        week.map(function (d) {
          return '<tr><td>' + esc(X.dateLabel(d.date)) + '</td><td>' + (d.count ? X.r0(d.kcal) : '—') + '</td>' +
            '<td>' + d.count + '</td><td style="width:40%">' +
            (d.count ? X.progressBar(d.kcal, weekMax || 1) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
    '</div>';
  }

  function coachActivities(a) {
    if (!a) return '<div class="empty-box">Nessun atleta selezionato.</div>';
    var physio = window.FCPhysio;
    var activities = (a.activities || []).slice().sort(function (x, y) {
      return String(y.date || '').localeCompare(String(x.date || ''));
    });
    var volume = physio && physio.weeklyVolume ? physio.weeklyVolume(activities, 8) : [];
    var chart = physio && physio.barChart && volume.length ? physio.barChart({ rows: volume, label: 'Volume settimanale' }) : '';
    var totalMinutes = activities.reduce(function (s, x) { return s + (Number(x.duration) || 0); }, 0);
    var totalKm = activities.reduce(function (s, x) { return s + (Number(x.distance) || 0); }, 0);
    var rows = activities.slice(0, 40).map(function (x) {
      return '<tr><td>' + esc(x.date || '') + '</td><td>' + esc(x.name || x.sport || 'Attività') + '</td>' +
        '<td>' + (x.duration ? esc(x.duration) + ' min' : '—') + '</td>' +
        '<td>' + (x.distance ? FC.util.num1(x.distance) + ' km' : '—') + '</td>' +
        '<td>' + (x.avgHr ? esc(x.avgHr) : '—') + '</td>' +
        '<td>' + (x.source ? esc(x.source) : '—') + '</td></tr>';
    }).join('');

    return '<div class="card"><div class="card-head"><h2>Allenamenti</h2>' +
        '<span class="chip">' + activities.length + ' attività</span></div>' +
      '<div class="tiles">' +
        '<div class="kpi"><span>Attività</span><b>' + activities.length + '</b><em>in archivio</em></div>' +
        '<div class="kpi"><span>Tempo totale</span><b>' + X.r0(totalMinutes) + ' <em>min</em></b></div>' +
        '<div class="kpi"><span>Distanza</span><b>' + FC.util.num1(totalKm) + ' <em>km</em></b></div>' +
      '</div>' +
      (chart ? '<div style="margin-top:12px">' + chart + '</div>' : '') +
      '<p class="hint" style="margin-top:8px">Sola lettura: arrivano dall’atleta (Garmin, Strava, Intervals.icu o import manuale).</p>' +
    '</div>' +

    '<div class="card"><div class="card-head"><h2>Ultime attività</h2></div>' +
      (rows ? '<div class="table-wrap"><table class="table"><thead><tr><th>Data</th><th>Attività</th><th>Durata</th><th>Distanza</th><th>FC media</th><th>Fonte</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : '<div class="empty">Nessuna attività registrata.</div>') +
    '</div>' + activityAnalysisCard(a) + bestEffortsCard(a) + segmentsCard(a);
  }

  /* Commento del coach su un singolo pasto: resta attaccato a quella voce, e
     una nota vuota toglie il commento senza togliere il pasto. */
  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-coach-note]') : null;
    if (!el) return;
    event.preventDefault();
    var athleteId = el.getAttribute('data-coach-note-athlete');
    var entryId = el.getAttribute('data-coach-note');
    var athlete = (FC.getState().athletes || []).filter(function (a) { return a.id === athleteId; })[0];
    var entry = athlete && (athlete.foodLog || []).filter(function (l) { return l.id === entryId; })[0];
    var current = entry && entry.coachNote ? entry.coachNote.text : '';
    FC.util.openModal('<h2>Commento sul pasto</h2>' +
      '<p class="hint">' + esc(entry ? entry.foodName : '') + (entry && entry.meal ? ' · ' + esc(entry.meal) : '') + '</p>' +
      '<label class="field"><span>Commento per l’atleta</span><textarea class="input" id="coachNoteText" rows="3" maxlength="500">' + esc(current) + '</textarea></label>' +
      '<p class="hint">Il commento resta su quel pasto, non sul giorno intero. Una nota vuota lo toglie; il pasto resta.</p>' +
      '<div class="row wrap" style="gap:8px;margin-top:12px">' +
        '<button class="btn" data-coach-note-save="' + esc(entryId) + '" data-coach-note-athlete="' + esc(athleteId) + '">Salva</button>' +
        '<button class="btn ghost" data-close>Chiudi</button>' +
      '</div>');
  });
  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-coach-note-save]') : null;
    if (!el) return;
    event.preventDefault();
    var athleteId = el.getAttribute('data-coach-note-athlete');
    var entryId = el.getAttribute('data-coach-note-save');
    var noteEl = document.getElementById('coachNoteText');
    var text = noteEl ? String(noteEl.value || '') : '';
    api('POST', '/api/coaching/meal-note', { athleteId: athleteId, id: entryId, note: text })
      .then(function () {
        FC.util.closeModal();
        var a = (FC.getState().athletes || []).filter(function (row) { return row.id === athleteId; })[0];
        var entry = a && (a.foodLog || []).filter(function (l) { return l.id === entryId; })[0];
        if (entry) {
          var clean = text.trim().slice(0, 500);
          if (clean) entry.coachNote = { text: clean, by: 'coach', at: Date.now() };
          else delete entry.coachNote;
        }
        X.toast('Commento salvato');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Commento non salvato', true); });
  });

  window.FCCoachViews = {
    diary: coachDiary,
    activities: coachActivities
  };

  /* ---- scheda: salute ---- */
  /* Un riquadro che fallisce non deve portarsi via tutta la scheda: si annota
     nel registro e si mostra un avviso al suo posto. */
  function safeSection(label, build) {
    try {
      return build() || '';
    } catch (error) {
      if (window.console && window.console.warn) window.console.warn('[salute] ' + label, error);
      return '<div class="notice" role="status">' + esc(label) + ' non disponibile in questa versione.</div>';
    }
  }

  function tabSalute(a) {
    /* Il pannello fisiologico dell'atleta è in extras-health.js (FCPhysiology);
       `FCPhysio` è la libreria dei grafici e non ha una vista atleta: chiamarla
       qui interrompeva tutta la scheda Salute. */
    return '<div class="health-view">' + safeSection('Parametri e visite', function () {
        return window.FCClinic ? window.FCClinic.athletePane(a) : '';
      }) +
      safeSection('Check-in', function () { return checkinCard(a); }) +
      safeSection('Esporta pesi', function () { return weightsExportCard(); }) +
      safeSection('Radar', function () {
        return window.FCRadarView ? window.FCRadarView.athleteCard(a) : '';
      }) +
      safeSection('Bioimpedenza e test', function () {
        return window.FCPhysiology ? window.FCPhysiology.athletePane(a) : '';
      }) +
      safeSection('Traguardi', function () { return achievementsCard(a); }) + '</div>';
  }

  function checkinCard(a) {
    /* Senza consenso ai dati di salute il server rifiuta il check-in: la scheda
       lo dice prima, con il pulsante per concederlo, invece di lasciare
       compilare il modulo e ricevere il rifiuto solo dopo il salvataggio. */
    var me = FC.getMe ? FC.getMe() : null;
    if (me && me.healthConsent === false) return healthConsentCard(a);
    var last = (a.log || []).slice(-1)[0];
    /* Risposte della lettura della seduta confermate dall’atleta: riempiono il
       check-in di oggi una volta sola (si consumano qui), poi si invia a mano. */
    var prefill = view.checkinPrefill && view.checkinPrefill.athleteId === String(a.id || '') &&
      view.checkinPrefill.date === X.today() ? view.checkinPrefill.values || {} : null;
    if (prefill) view.checkinPrefill = null;
    function prefValue(key) {
      return prefill && prefill[key] != null ? String(prefill[key]) : '';
    }
    function prefSelected(key, value) {
      return prefill && String(prefill[key]) === value ? ' selected' : '';
    }
    return '<section class="card health-card" id="xCheckinCard"><div class="card-head"><h2>Check-in di oggi</h2>' +
        (last ? '<span class="hint">ultimo ' + esc(last.date) + '</span>' : '') + '</div>' +
      '<div class="health-form-grid">' +
        '<label class="field"><span>Peso (kg)</span><input class="input num" id="mioWeight" type="number" min="30" max="150" step="0.1" value="' + (a.weight || '') + '"></label>' +
        '<label class="field"><span>Energia percepita</span><select class="input" id="mioEnergy"><option value="">Non indicata</option><option value="1"' + prefSelected('energy', '1') + '>1 · Molto bassa</option><option value="2"' + prefSelected('energy', '2') + '>2 · Bassa</option><option value="3"' + prefSelected('energy', '3') + '>3 · Nella norma</option><option value="4"' + prefSelected('energy', '4') + '>4 · Buona</option><option value="5"' + prefSelected('energy', '5') + '>5 · Ottima</option></select></label>' +
        '<label class="field"><span>Sonno (ore)</span><input class="input num" id="mioSleep" type="number" min="0" max="24" step="0.5" placeholder="es. 8" value="' + esc(prefValue('sleepHours')) + '"></label>' +
        '<label class="field"><span>Aderenza al piano</span><select class="input" id="mioAdherence"><option value="">Non indicata</option><option value="low"' + prefSelected('adherence', 'low') + '>Bassa</option><option value="medium"' + prefSelected('adherence', 'medium') + '>Media</option><option value="high"' + prefSelected('adherence', 'high') + '>Alta</option></select></label>' +
        '<label class="field"><span>FC a riposo (bpm)</span><input class="input num" id="mioRhr" type="number" min="30" max="110" placeholder="es. 48" value="' + esc(prefValue('restingHr')) + '"></label>' +
        '<label class="field"><span>HRV (ms)</span><input class="input num" id="mioHrv" type="number" min="0" max="250" placeholder="es. 72" value="' + esc(prefValue('hrv')) + '"></label>' +
        '<label class="field"><span>Dolori muscolari</span><select class="input" id="mioSoreness"><option value="">Non indicati</option><option value="1"' + prefSelected('soreness', '1') + '>1 · Nessuno</option><option value="2"' + prefSelected('soreness', '2') + '>2 · Lieve</option><option value="3"' + prefSelected('soreness', '3') + '>3 · Moderato</option><option value="4"' + prefSelected('soreness', '4') + '>4 · Forte</option><option value="5"' + prefSelected('soreness', '5') + '>5 · Molto forte</option></select></label>' +
        '<label class="field"><span>Note</span><input class="input" id="mioNote" placeholder="appetito, digestione…" value="' + esc(prefValue('note')) + '"></label>' +
      '</div>' +
      (prefill ? '<p class="hint">Risposte della lettura della seduta riportate qui: controllale e invia tu il check-in.</p>' : '') +
      '<div class="health-actions-row"><button class="btn primary" data-act="sendCheckin">Invia check-in</button></div>' +
    '</section>';
  }

  /* Esporta in CSV i check-in del periodo scelto: una riga per check-in con
     data, peso, sonno, energia e FC a riposo. Solo i dati dell'atleta e senza
     toccare l'archivio; senza check-in nel periodo il server risponde
     dicendo che non c'è niente da esportare. */
  function weightsExportCard() {
    var day = X.today();
    var start = day.slice(0, 7) + '-01';
    return '<section class="card health-card" id="xWeightsExportCard"><div class="card-head"><h2>Esporta pesi</h2>' +
        '<span class="chip">CSV</span></div>' +
      '<p class="hint">Il file porta i check-in del periodo scelto, una riga per check-in: data, peso, sonno, energia e FC a riposo. Solo i tuoi check-in; l’archivio non cambia.</p>' +
      '<div class="health-form-row">' +
        '<label class="field"><span>Dal</span><input class="input" id="xWeightsFrom" type="date" value="' + esc(start) + '" maxlength="10" autocomplete="off"></label>' +
        '<label class="field"><span>Al</span><input class="input" id="xWeightsTo" type="date" value="' + esc(day) + '" maxlength="10" autocomplete="off"></label>' +
        '<button class="btn" data-x-weights-export="1">Esporta pesi CSV</button>' +
      '</div></section>';
  }

  function achievementsCard(a) {
    var earned = (a.achievements || []).length;
    var list = [
      { id: 'checkin', label: 'Primo check-in', on: (a.log || []).some(function (l) { return l.author === 'atleta'; }) },
      { id: 'week', label: 'Settimana di check-in', on: a.streak && a.streak.current >= 7 },
      { id: 'food', label: '10 pasti registrati', on: (a.foodLog || []).length >= 10 },
      { id: 'hydro', label: '2 litri in un giorno', on: (a.hydration || []).some(function (h) { return h.amount >= 2000; }) },
      { id: 'activity', label: 'Prima attività importata', on: (a.activities || []).length > 0 },
      { id: 'recipe', label: 'Prima ricetta salvata', on: (a.recipes || []).length > 0 }
    ];
    return '<section class="card health-card"><div class="card-head"><h2>Traguardi</h2><span class="hint">' +
        list.filter(function (x) { return x.on; }).length + ' / ' + list.length + '</span></div>' +
      '<div class="chan-pills">' + list.map(function (x) {
        return '<span class="chan-pill' + (x.on ? ' on' : '') + '">' + (x.on ? '✓ ' : '') + esc(x.label) + '</span>';
      }).join('') + '</div>' +
      (earned ? '<p class="hint health-note">' + earned + ' traguardi dal coach.</p>' : '') +
    '</section>';
  }

  /* ---- scheda: ricette ---- */
  function tabRicette(a) {
    return (window.FCRecipesView ? window.FCRecipesView.athletePane(a) : '<div class="empty-box">Ricette non disponibili.</div>');
  }

  /* ---- scheda: messaggi ---- */
  function tabMessaggi(a) {
    return window.FCMessages ? window.FCMessages.athletePane(a) : '<div class="empty-box">Messaggi non disponibili.</div>';
  }

  /* ---- scheda: profilo ---- */
  function tabProfilo(a) {
    var wg = a.weightGoal;
    var cp = a.carbPeriodization || { enabled: false, method: 'moderate' };
    var contact = a.contact || {};
    var channels = [];
    if (contact.pref && contact.pref.email) channels.push('email ' + (contact.email || ''));
    if (contact.pref && contact.pref.telegram) channels.push('Telegram');
    if (contact.pref && contact.pref.whatsapp) channels.push('WhatsApp ' + (contact.whatsapp || ''));
    var picker = (window.FCTheme && window.FCTheme.fontPicker ? window.FCTheme.fontPicker() : '');
    var profile = '<section class="card profile-card"><div class="card-head"><div><h2>Il tuo profilo</h2>' +
        '<div class="hint">Dati, preferenze e accesso al tuo spazio.</div></div>' +
        '<span class="avatar lg">' + esc(FC.util.initials(a.name)) + '</span></div>' +
      '<dl class="kv">' +
        '<dt>Sport</dt><dd>' + esc(a.primarySport === 'corsa' ? 'Corsa' : (a.primarySport === 'ciclismo' ? 'Ciclismo' : 'Ciclismo e corsa')) + '</dd>' +
        '<dt>Obiettivo</dt><dd>' + esc(FC.GOALS[a.goal] ? FC.GOALS[a.goal].label : '—') + '</dd>' +
        '<dt>Fabbisogno base</dt><dd>' + X.r0(a.base) + ' kcal</dd>' +
        '<dt>Peso</dt><dd>' + (a.weight ? a.weight + ' kg' : '—') + (wg ? ' · obiettivo ' + wg.target + ' kg fissato dal coach' : '') + '</dd>' +
        '<dt>Periodizzazione carboidrati</dt><dd>' + (cp.enabled ? 'attiva (' + cp.method + '), impostata dal coach' : 'non attiva') + '</dd>' +
        '<dt>Canali attivi</dt><dd>' + (channels.length ? esc(channels.join(' · ')) + ' · app sempre' : 'solo app (gli avvisi arrivano nell’app)') + '</dd>' +
      '</dl>' +
      (picker ? '<div class="profile-pref">' + picker + '</div>' : '') +
      '<div class="profile-actions">' +
        '<button class="btn ghost" data-x-week-sheet="1">Stampa la settimana</button>' +
        '<button class="btn ghost danger" data-x-logout="1">Esci</button>' +
      '</div></section>';
    return '<div class="profile-view">' + profile +
      '<section class="card profile-card" id="xSupportCard"><div class="card-head"><div><h2>Assistenza</h2>' +
        '<div class="hint">Domande frequenti, contatti dello staff e richieste.</div></div></div>' +
        '<div class="profile-actions"><button class="btn" data-x-tab="assistenza">Apri il centro assistenza</button></div></section>' +
      (window.FCMessages ? window.FCMessages.settingsCard(a) : '') +
      telegramCard(a) +
      calendarFeedCard() +
      healthConsentCard(a) +
      challengesCard(a) +
      progressShareCard(a) +
      hydrationReminderCard(a) +
      installCard() +
      passwordCard(a) +
      (window.FCGovernance ? window.FCGovernance.athleteData(a) : '') +
      (window.FCConnections ? window.FCConnections.athleteCard(a) : '') +
      (window.FCTimeline ? window.FCTimeline.card(a) : '') +
      (window.FCCommsView ? window.FCCommsView.prefsCard(a) : '') +
      /* Il proprio assistente: la connessione e le proposte per sé. Sta nel
         profilo, non in un pannello dello staff. */
      (window.FCAi ? window.FCAi.ownCard(a) : '') + '</div>';
  }

  /* Sfide di gruppo: l'atleta vede solo quelle dei propri gruppi, con la
     regola dichiarata e la classifica di soli nomi e punteggi. */
  function challengesCard(a) {
    var list = (FC.getState() && Array.isArray(FC.getState().challenges)) ? FC.getState().challenges : [];
    if (!list.length) {
      return '<section class="card profile-card" id="xChallengesCard"><div class="card-head"><h2>Sfide del gruppo</h2></div>' +
        '<p class="hint">Nessuna sfida per i tuoi gruppi.</p></section>';
    }
    var note = window.FCChallenges
      ? window.FCChallenges.PRIVACY_NOTE
      : 'In classifica compaiono solo nome e punteggio: nessun valore di salute.';
    var blocks = list.map(function (ch) {
      var board = (ch.leaderboard || []).map(function (row) {
        return '<div class="list-row"><span class="chip">#' + esc(row.rank) + '</span>' +
          '<span class="grow">' + esc(row.name) + (a && row.athleteId === a.id ? ' (tu)' : '') + '</span>' +
          '<span class="chip ok">' + esc(row.score) + ' ' + esc(row.unit || '') + '</span></div>';
      }).join('') || '<div class="hint">Nessun atleta nel gruppo.</div>';
      return '<div class="profile-details"><b>' + esc(ch.title) + '</b>' +
        '<div class="hint">' + esc(ch.groupName || '') + ' · ' + esc(ch.metricLabel) + ' · ' +
        esc(ch.startDate) + ' → ' + esc(ch.endDate) + ' · ' + esc(ch.statusLabel) + '</div>' +
        '<div class="hint"><b>Regola:</b> ' + esc(ch.rule) + '</div>' + board + '</div>';
    }).join('');
    return '<section class="card profile-card" id="xChallengesCard"><div class="card-head"><h2>Sfide del gruppo</h2>' +
      '<span class="chip">' + list.length + '</span></div>' + blocks +
      '<p class="hint">' + esc(note) + '</p></section>';
  }

  /* Progressi condivisi: l'atleta genera un link (o codice) in sola lettura a
     scadenza con le categorie scelte, lo copia subito (il token si mostra una
     volta sola) e lo revoca quando vuole. Chi apre il link vede solo quelle
     sezioni. Il peso esce solo con il consenso ai dati di salute. */
  var progressShareLast = null;

  function progressShareCard(a) {
    var book = window.FCProgressShare;
    var shares = (FC.getState() && Array.isArray(FC.getState().progressShares)) ? FC.getState().progressShares : [];
    var categories = (book && Array.isArray(book.CATEGORIES)) ? book.CATEGORIES : [];
    var durations = (book && Array.isArray(book.DURATIONS)) ? book.DURATIONS : [];
    var checks = categories.map(function (row) {
      return '<label class="profile-check"><input type="checkbox" data-x-share-cat="' + esc(row.key) + '"> ' +
        '<span><b>' + esc(row.label) + '</b> · ' + esc(row.note) + '</span></label>';
    }).join('');
    var options = durations.map(function (row) {
      return '<option value="' + esc(row.days) + '"' + (row.days === 7 ? ' selected' : '') + '>' + esc(row.label) + '</option>';
    }).join('');
    var latest = progressShareLast
      ? '<div class="notice"><b>Link pronto:</b>' +
          '<label class="field"><span>Link in sola lettura</span>' +
          '<input class="input" id="xShareLink" type="text" readonly value="' + esc(progressShareLast.url) + '"></label>' +
          '<div class="profile-actions"><button class="btn" data-x-progress-share="copy">Copia link</button></div>' +
          '<p class="hint">Codice: <b>' + esc(progressShareLast.code) + '</b>. Il link completo si vede solo adesso: copialo subito.</p></div>'
      : '';
    var activeCount = shares.filter(function (row) { return row && row.status === 'active'; }).length;
    var rows = shares.length ? shares.map(function (row) {
      var labels = row.categoryLabels || row.categories || [];
      var active = row.status === 'active';
      return '<div class="list-row">' +
        '<div class="grow"><b>' + esc((labels || []).join(' · ')) + '</b>' +
        '<div class="hint">Creato ' + esc(X.when(row.createdAt)) + ' · scade ' + esc(X.when(row.expiresAt)) +
        (row.revokedAt ? ' · revocato ' + esc(X.when(row.revokedAt)) : '') + '</div></div>' +
        '<span class="chip' + (active ? ' ok' : '') + '">' + esc(row.statusLabel || row.status || '') + '</span>' +
        (active ? '<button class="btn ghost danger" data-x-progress-share="revoke" data-id="' + esc(row.id) + '">Revoca</button>' : '') +
        '</div>';
    }).join('') : '<p class="hint">Nessuna condivisione creata.</p>';
    return '<section class="card profile-card" id="xProgressShareCard"><div class="card-head"><h2>Progressi condivisi</h2>' +
        '<span class="chip">' + esc(activeCount) + ' attivi</span></div>' +
      '<p class="hint">Genera un link o codice in sola lettura che scade: chi lo apre vede solo le categorie scelte e non può modificare nulla. Puoi revocarlo quando vuoi. ' +
        esc(book ? book.PUBLIC_NOTE : '') + '</p>' +
      '<div class="profile-form-row">' + checks + '</div>' +
      '<div class="profile-form-row">' +
        '<label class="field"><span>Durata del link</span><select class="input" id="xShareDays">' + options + '</select></label>' +
        '<button class="btn primary" data-x-progress-share="create">Crea link di condivisione</button>' +
      '</div>' + latest + rows + '</section>';
  }

  function createProgressShare() {
    var categories = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-share-cat]'), function (box) {
      if (box && box.checked) categories.push(box.getAttribute('data-x-share-cat'));
    });
    var daysField = X.byId('xShareDays');
    var days = Number(daysField ? daysField.value : 7);
    if (!categories.length) { X.toast('Scegli almeno una categoria da condividere', true); return; }
    api('POST', '/api/progress-shares', { categories: categories, days: days }).then(function (r) {
      var state = FC.getState();
      if (state && Array.isArray(r.shares)) state.progressShares = r.shares;
      progressShareLast = { url: r.url || '', code: r.code || r.token || '' };
      X.render();
      X.toast('Link di condivisione creato');
    }).catch(function (error) { X.toast((error && error.message) || 'Condivisione non creata', true); });
  }

  function revokeProgressShare(id) {
    if (!id) return;
    api('DELETE', '/api/progress-shares', { id: id }).then(function (r) {
      var state = FC.getState();
      if (state && Array.isArray(r.shares)) state.progressShares = r.shares;
      if (progressShareLast && r.share && r.share.id === id) progressShareLast = null;
      X.render();
      X.toast('Condivisione revocata');
    }).catch(function (error) { X.toast((error && error.message) || 'Revoca non riuscita', true); });
  }

  function copyProgressShareLink() {
    var field = X.byId('xShareLink');
    var text = String(progressShareLast && progressShareLast.url ? progressShareLast.url : (field ? field.value : ''));
    if (!text) { X.toast('Nessun link da copiare', true); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { X.toast('Link copiato'); })
        .catch(function () { X.toast('Copia il link dal campo', true); });
      return;
    }
    try {
      if (field) { field.focus(); field.select(); document.execCommand('copy'); X.toast('Link copiato'); return; }
    } catch (e) { /* nulla */ }
    X.toast('Copia il link dal campo', true);
  }

  /* Avvisi su Telegram: il collegamento guidato sta nel profilo. Il codice
     monouso lo genera il server per questa persona, il bot lo consuma al primo
     Start e il webhook associa la chat; il campo a mano del chat id resta in
     Canali come ripiego. */
  function telegramCard(a) {
    var contact = (a && a.contact) || {};
    if (contact.telegramChatId) {
      return '<section class="card profile-card telegram-card" data-telegram-card="linked"><div class="card-head"><h2>Avvisi su Telegram</h2>' +
          '<span class="badge ok">collegato</span></div>' +
        '<p class="hint"><b>Telegram collegato</b>' +
          (contact.telegramName ? ' · ' + esc(contact.telegramName) : '') + '.</p>' +
        '<div class="profile-actions"><button class="btn ghost danger" data-act="x-telegram-unlink">Scollega</button></div></section>';
    }
    return '<section class="card profile-card telegram-card" data-telegram-card="unlinked"><div class="card-head"><h2>Avvisi su Telegram</h2></div>' +
      '<p class="hint">Apri il bot e premi Start: il collegamento arriva da solo. Il codice monouso scade dopo 15 minuti e si usa una volta sola.</p>' +
      '<div class="profile-actions"><button class="btn primary" data-act="x-telegram-open">Apri Telegram</button></div></section>';
  }

  /* Il consenso ai dati sanitari è separato da quello generale: qui si vede cosa
     è registrato, si può accettare e revocare. Senza, il server rifiuta peso,
     sonno, BIA, esami e referti. */
  function healthConsentCard(a) {
    var box = (a && a.healthConsent) || {};
    var granted = box.granted === true && box.version === '2026-11';
    return '<section class="card profile-card consent-card"><div class="card-head"><h2>Consenso ai dati di salute</h2>' +
        (granted ? '<span class="badge ok">concesso</span>' : '<span class="badge warn">manca</span>') + '</div>' +
      '<p class="hint">Peso, sonno, bioimpedenza, esami del sangue, visite, infarti e referti sono dati dell’art. 9 del GDPR: servono un consenso <b>esplicito e separato</b> dalle condizioni generali. Puoi revocarlo quando vuoi: i dati già registrati restano e puoi cancellarli dal profilo.</p>' +
      '<p class="hint">' + (granted
        ? 'Concesso il ' + esc(X.when(box.at)) + ' · versione ' + esc(box.version || '') + '.'
        : (box.revokedAt ? 'Revocato il ' + esc(X.when(box.revokedAt)) + '. Finché non lo concedi di nuovo, il server non registra nuovi dati di salute.' : 'Nessun consenso registrato: il server rifiuta di registrare dati di salute.')) + '</p>' +
      '<div class="profile-actions">' +
        (granted ? '<button class="btn ghost danger" data-x-health-consent="revoke">Revoca</button>'
          : '<button class="btn primary" data-x-health-consent="grant">Concedi il consenso</button>') +
      '</div></section>';
  }

  /* Promemoria di idratazione la sera: si sceglie l'ora nel Profilo e lo si
     accende o si spegne; all'ora scelta, se l'atleta è ancora sotto
     l'obiettivo del giorno, riceve un avviso in app (e Web Push se attivo). */
  function hydrationReminderCard(a) {
    var config = a && a.hydrationReminder && typeof a.hydrationReminder === 'object' ? a.hydrationReminder : {};
    var time = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(config.time || '')) ? String(config.time) : '20:00';
    var enabled = config.enabled !== false;
    return '<section class="card profile-card" id="xHydrationReminderCard"><div class="card-head"><h2>Promemoria di idratazione</h2>' +
        '<span class="chip' + (enabled ? ' ok' : '') + '">' + (enabled ? 'acceso' : 'spento') + '</span></div>' +
      '<p class="hint">All’ora scelta, se sei ancora sotto l’obiettivo di idratazione del giorno, ricevi un avviso nell’app (e sul telefono se hai attivato gli avvisi ad app chiusa). Una volta al giorno; non arriva se l’obiettivo è già raggiunto.</p>' +
      '<div class="profile-form-row">' +
        '<label class="field"><span>Ora dell’avviso</span><input class="input" id="xHydrationTime" type="time" value="' + esc(time) + '"></label>' +
        '<label class="profile-check"><input type="checkbox" id="xHydrationEnabled"' + (enabled ? ' checked' : '') + '> <span>Avvisi di idratazione</span></label>' +
        '<button class="btn" data-x-hydration-reminder="1">Salva promemoria</button>' +
      '</div></section>';
  }

  function saveHydrationReminder() {
    var timeField = X.byId('xHydrationTime');
    var enabledField = X.byId('xHydrationEnabled');
    var time = String(timeField ? timeField.value : '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) { X.toast('Scegli l’ora del promemoria (HH:MM)', true); return; }
    var enabled = !!(enabledField && enabledField.checked);
    api('POST', '/api/me/hydration-reminder', { time: time, enabled: enabled }).then(function (r) {
      var a = currentAthlete();
      if (a && r && r.hydrationReminder) a.hydrationReminder = r.hydrationReminder;
      X.toast(enabled ? 'Promemoria di idratazione acceso · ' + time : 'Promemoria di idratazione spento');
      X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Promemoria non salvato', true); });
  }

  function healthConsent(action) {
    api('POST', '/api/me/health-consent', { accept: action === 'grant' }).then(function (r) {
      var a = X.athleteById((FC.getMe() || {}).athleteId);
      if (a) a.healthConsent = r.consent;
      /* La sessione porta lo stato del consenso: senza aggiornarlo, la scheda
         Salute restava chiusa finché non si ricaricava la pagina. */
      var me = FC.getMe ? FC.getMe() : null;
      if (me) me.healthConsent = !!(r.consent && r.consent.granted);
      X.render();
      X.toast(r.consent && r.consent.granted ? 'Consenso registrato' : 'Consenso revocato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non registrato', true); });
  }

  /* Foglio della settimana: il server manda l'HTML già composto, qui si apre in
     una scheda nuova e si stampa. Senza sessione non si scarica nulla: nessun
     indirizzo pubblico con dentro il piano. */
  function printWeek() {
    api('GET', '/api/athlete/week').then(function (r) {
      if (!r || !r.html) { X.toast('Foglio non disponibile', true); return; }
      var blob = new Blob([r.html], { type: 'text/html' });
      var url = URL.createObjectURL(blob);
      var win = window.open(url, '_blank');
      if (!win) { X.toast('Il browser ha bloccato la scheda: consenti i popup', true); return; }
      X.toast('Settimana ' + (r.week || '') + ' pronta da stampare');
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (error) { X.toast((error && error.message) || 'Foglio non disponibile', true); });
  }

  /* L'app si installa dal telefono: su Android e desktop il browser offre un
     pulsante, su iPhone e iPad solo il menù di Safari. Il piano è in install.js:
     qui si mostra quello che vale davvero, senza un pulsante che non farebbe
     niente. Già installata, il riquadro non compare. */
  function installCard() {
    if (role() !== 'atleta' || !window.FCInstall) return '';
    var standalone = false;
    try {
      standalone = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    } catch (_) { standalone = false; }
    var plan = window.FCInstall.plan({
      standalone: standalone,
      prompt: !!X.installPrompt,
      platform: String((window.navigator && window.navigator.userAgent) || '') + ' ' + String((window.navigator && window.navigator.platform) || ''),
      touch: Number((window.navigator && window.navigator.maxTouchPoints) || 0),
      dismissedAt: X.installDismissed(),
      now: Date.now()
    });
    if (!plan.show) return '';
    return '<section class="card profile-card"><div class="card-head"><h2>' + esc(plan.title) + '</h2>' +
        '<span class="chip">PWA</span></div>' +
      '<p class="hint">' + esc(plan.note) + '</p>' +
      (plan.kind === 'pulsante'
        ? '<div class="profile-actions"><button class="btn primary" data-x-install="1">' + esc(plan.label) + '</button></div>'
        : '<ol class="hint profile-steps">' + plan.steps.map(function (step) {
          return '<li>' + esc(step) + '</li>';
        }).join('') + '</ol>') +
      '<div class="profile-actions"><button class="btn ghost sm" data-x-install-later="1">Non ora</button></div></section>';
  }

  function passwordCard(a) {
    void a;
    if (role() !== 'atleta') return '';
    return '<section class="card profile-card"><div class="card-head"><h2>La tua password</h2></div>' +
      '<p class="hint">Il coach resta l’unico a poterla reimpostare se la dimentichi.</p>' +
      '<div class="profile-form-row">' +
        '<label class="field"><span>Password attuale</span><input class="input" id="athOldPass" type="password" placeholder="Password attuale" autocomplete="current-password"></label>' +
        '<label class="field"><span>Nuova password</span><input class="input" id="athNewPass" type="password" placeholder="Nuova password (minimo 8 caratteri)" autocomplete="new-password"></label>' +
      '</div>' +
      '<div class="profile-actions"><button class="btn primary" data-act="athleteChangePass">Cambia password</button></div></section>';
  }

  /* ---------------- azioni dell'atleta ---------------- */
  /* Porzione a occhio: le unità che hanno senso per questo alimento, ognuna con
     i grammi che valgono per una. Vuoto vuol dire «uso i grammi»: la stima è una
     comodità per chi non ha la bilancia, non un obbligo. */
  function portionControls(food, index) {
    if (!window.FCPortions) return '';
    var units = window.FCPortions.unitsFor(food);
    /* La porzione con cui il piatto è stato salvato è la dose di partenza:
       senza questa riga l'unità salvata non si sarebbe mai vista. */
    var saved = food && food.portion && Number(food.portion.grams) > 0 ? Math.round(Number(food.portion.grams)) : 0;
    if (!units.length && !saved) return '';
    return '<select class="input portion-unit" data-x-portion-unit="' + index + '" aria-label="Porzione a occhio">' +
        '<option value="">grammi</option>' +
        (saved ? '<option value="salvata" selected>porzione salvata ≈ ' + saved + ' g</option>' : '') +
        units.map(function (unit) {
          return '<option value="' + esc(unit.id) + '">' + esc(unit.label) + '</option>';
        }).join('') +
      '</select>' +
      '<input class="input num portion-count" type="number" min="0.5" max="20" step="0.5" value="1" data-x-portion-count="' + index + '" aria-label="Quante porzioni">';
  }

  /* I piatti che l'atleta ha salvato una volta (ristorante, casa d'altri): sono
     suoi, quindi compaiono nella ricerca prima dei database esterni e non toccano
     la libreria del coach. La ricerca è la stessa forma senza accenti. */
  function personalFoods(query) {
    var athlete = currentAthlete();
    var dishes = (athlete && athlete.myDishes) || [];
    if (!dishes.length) return [];
    var normalize = window.FCPortions && window.FCPortions.normalize;
    var wanted = normalize ? normalize(query).trim() : String(query || '').toLowerCase().trim();
    if (!wanted) return [];
    return dishes.filter(function (dish) {
      var name = normalize ? normalize(dish.name).trim() : String(dish.name || '').toLowerCase();
      return name.indexOf(wanted) >= 0;
    }).map(function (dish) {
      return {
        id: 'dish_' + dish.id, dish: dish.id, name: dish.name, kcal: dish.kcal,
        p: dish.p, c: dish.c, fat: dish.fat, category: 'I miei piatti',
        source: 'I miei piatti', portion: { unit: dish.unit, grams: dish.grams }
      };
    });
  }

  function defaultFoodExclude() {
    var a = currentAthlete();
    return a && Array.isArray(a.allergens)
      ? a.allergens.map(function (name) { return String(name || '').trim().toLowerCase(); }).filter(Boolean)
      : [];
  }

  function foodFilterState() {
    if (!view.foodFilter || typeof view.foodFilter !== 'object') {
      view.foodFilter = { exclude: defaultFoodExclude(), min: {}, max: {} };
    }
    if (!Array.isArray(view.foodFilter.exclude)) view.foodFilter.exclude = [];
    if (!view.foodFilter.min || typeof view.foodFilter.min !== 'object') view.foodFilter.min = {};
    if (!view.foodFilter.max || typeof view.foodFilter.max !== 'object') view.foodFilter.max = {};
    return view.foodFilter;
  }

  function foodFilterTerms() {
    var P = window.FCProductBook;
    var base = P && Array.isArray(P.FOOD_ALLERGENS)
      ? P.FOOD_ALLERGENS.slice()
      : ['glutine', 'lattosio', 'uova', 'pesce', 'crostacei', 'frutta a guscio', 'soia', 'sedano', 'senape', 'sesamo'];
    var a = currentAthlete();
    ((a && a.allergens) || []).forEach(function (name) {
      var term = String(name || '').trim().toLowerCase();
      if (term && base.indexOf(term) < 0) base.push(term);
    });
    return base;
  }

  function foodFilterHtml() {
    var f = foodFilterState();
    var boxes = foodFilterTerms().map(function (name) {
      return '<label class="food-check"><input type="checkbox" data-x-food-exclude="' + esc(name) + '"' +
        (f.exclude.indexOf(name) >= 0 ? ' checked' : '') + '><span>' + esc(name) + '</span></label>';
    }).join('');
    function range(key, label) {
      var min = f.min[key] == null ? '' : f.min[key];
      var max = f.max[key] == null ? '' : f.max[key];
      return '<div class="field"><span>' + esc(label) + ' per 100 g</span><div class="food-range">' +
        '<input class="input num" type="number" min="0" step="0.1" inputmode="decimal" data-x-food-min="' + key + '" value="' + esc(min) +
        '" placeholder="min" aria-label="' + esc(label) + ' minimo per 100 g">' +
        '<em aria-hidden="true">–</em>' +
        '<input class="input num" type="number" min="0" step="0.1" inputmode="decimal" data-x-food-max="' + key + '" value="' + esc(max) +
        '" placeholder="max" aria-label="' + esc(label) + ' massimo per 100 g">' +
        '</div></div>';
    }
    return '<div class="food-filters" role="group" aria-label="Filtri della ricerca alimenti">' +
      '<div class="food-filters-head"><b>Escludi allergeni o tracce</b>' +
      '<button type="button" class="btn ghost sm" data-x-food-filter-reset>Azzera filtri</button></div>' +
      '<div class="food-exclude-list">' + boxes + '</div>' +
      '<div class="food-filter-grid">' + range('kcal', 'Calorie') + range('p', 'Proteine') + range('c', 'Carboidrati') + range('fat', 'Grassi') + '</div>' +
      '<p class="hint">Gli alimenti che non dichiarano allergeni o tracce restano visibili: controlla l’etichetta. I limiti sono per 100 g; ricerca e confronto non modificano l’archivio.</p>' +
      '</div>';
  }

  function foodFilterQuery() {
    var f = foodFilterState();
    return {
      exclude: f.exclude.slice(),
      min: { kcal: f.min.kcal, p: f.min.p, c: f.min.c, fat: f.min.fat },
      max: { kcal: f.max.kcal, p: f.max.p, c: f.max.c, fat: f.max.fat }
    };
  }

  function foodFilterActive(filters) {
    var f = filters || foodFilterQuery();
    return f.exclude.length > 0 || ['kcal', 'p', 'c', 'fat'].some(function (key) {
      return (f.min[key] != null && f.min[key] !== '') || (f.max[key] != null && f.max[key] !== '');
    });
  }

  function syncFoodFilterControl(t) {
    if (!t || !t.hasAttribute) return false;
    var f = foodFilterState();
    if (t.hasAttribute('data-x-food-exclude')) {
      var term = String(t.getAttribute('data-x-food-exclude') || '');
      if (t.checked) { if (term && f.exclude.indexOf(term) < 0) f.exclude.push(term); }
      else f.exclude = f.exclude.filter(function (name) { return name !== term; });
      renderFoodResults();
      return true;
    }
    var isMax = t.hasAttribute('data-x-food-max');
    var key = t.getAttribute(isMax ? 'data-x-food-max' : 'data-x-food-min');
    if (!key || ['kcal', 'p', 'c', 'fat'].indexOf(key) < 0) return false;
    var bucket = isMax ? f.max : f.min;
    bucket[key] = String(t.value == null ? '' : t.value);
    renderFoodResults();
    return true;
  }

  function resetFoodFilters() {
    var f = foodFilterState();
    f.exclude = [];
    ['kcal', 'p', 'c', 'fat'].forEach(function (key) { f.min[key] = ''; f.max[key] = ''; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-food-exclude]'), function (box) { box.checked = false; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-food-min],[data-x-food-max]'), function (input) { input.value = ''; });
    renderFoodResults();
  }

  function openFoodCompare() {
    var picked = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-x-food-pick]'), function (box) {
      if (!box.checked) return;
      var index = Number(box.getAttribute('data-x-food-pick'));
      if (isFinite(index)) picked.push(index);
    });
    var foods = picked.map(function (index) { return (X.lastFoodResults || [])[index]; }).filter(Boolean);
    if (foods.length < 2) { X.toast('Scegli almeno due alimenti da confrontare', true); return; }
    var P = window.FCProductBook;
    var table = P && P.foodComparisonHtml
      ? P.foodComparisonHtml(foods, esc)
      : '<p class="hint">Confronto non disponibile.</p>';
    FC.util.openModal('<h2>Confronto alimenti</h2>' +
      '<p class="hint">Calorie, macro, allergeni e punteggi per 100 g · sola lettura, l’archivio non cambia.</p>' +
      table + '<div class="modal-actions"><button class="btn" data-close>Chiudi</button></div>');
  }

  function renderFoodResults() {
    var host = X.byId('xFoodResults');
    if (!host) return;
    var cached = X.lastFoodSearch;
    if (!cached) return;
    var all = Array.isArray(cached.foods) ? cached.foods : [];
    var notice = cached.notice ? '<div class="notice">' + esc(cached.notice) + '</div>' : '';
    if (!all.length) {
      X.lastFoodResults = [];
      host.innerHTML = notice + '<div class="empty-box">Nessun risultato: prova un nome più semplice o inserisci i valori a mano.</div>' +
        '<div class="diary-manual">' +
        '<label class="field"><span>Nome alimento</span><input class="input" id="xManualName" placeholder="Nome alimento"></label>' +
        '<label class="field diary-grams"><span>kcal/100 g</span><input class="input num" id="xManualKcal" type="number" placeholder="kcal"></label>' +
        '<label class="field diary-grams"><span>P</span><input class="input num" id="xManualP" type="number" placeholder="P"></label>' +
        '<label class="field diary-grams"><span>C</span><input class="input num" id="xManualC" type="number" placeholder="C"></label>' +
        '<label class="field diary-grams"><span>G</span><input class="input num" id="xManualFat" type="number" placeholder="G"></label>' +
        '<button class="btn primary sm" data-x-food-manual="1">Aggiungi al diario</button></div>';
      return;
    }
    var filters = foodFilterQuery();
    var P = window.FCProductBook;
    var foods = P && P.filterFoodResults ? P.filterFoodResults(all, filters) : all;
    X.lastFoodResults = foods;
    if (!foods.length) {
      host.innerHTML = notice + '<div class="empty-box">Nessun risultato con questi filtri: allarga i valori per 100 g o togli un allergene escluso.</div>';
      return;
    }
    var compare = foods.length >= 2 ? '<div class="food-compare-actions">' +
      '<button type="button" class="btn sm" data-x-food-compare-open>Confronta selezionati</button>' +
      '<span class="hint">Spunta due o più alimenti e confronta calorie, macro, allergeni e punteggi.</span></div>' : '';
    host.innerHTML = notice +
      (foodFilterActive(filters) ? '<p class="hint">Mostrati ' + foods.length + ' di ' + all.length + ' risultati.</p>' : '') +
      '<div class="diary-food-list">' + foods.map(function (food, index) {
        return '<div class="diary-food-row"><div class="grow"><b>' + esc(food.name) + '</b>' +
          '<div class="diary-entry-macros">' + esc(food.source || '') + (food.category ? ' · ' + esc(food.category) : '') +
          ' · ' + (food.kcal == null ? 'kcal n/d' : X.r0(food.kcal) + ' kcal/100 g') + ' · P ' + FC.util.num1(food.p) + ' · C ' + FC.util.num1(food.c) + ' · G ' + FC.util.num1(food.fat) +
          (food.allergens ? ' · allergeni: ' + esc(food.allergens) : '') +
          (food.traces ? ' · tracce: ' + esc(food.traces) : '') + '</div></div>' +
          '<div class="diary-food-actions">' +
          '<label class="food-compare-pick"><input type="checkbox" data-x-food-pick="' + index + '" aria-label="Scegli ' + esc(food.name) + ' per il confronto"><span>Confronta</span></label>' +
          portionControls(food, index) +
          '<button class="btn primary sm" data-x-food-add="' + index + '">Aggiungi</button>' +
          (food.dish ? '<button class="btn ghost sm danger" data-x-dish-del="' + esc(food.dish) + '" aria-label="Elimina il piatto">×</button>' : '') +
          '</div></div>';
      }).join('') + '</div>' + compare;
  }

  function searchFoods() {
    var input = X.byId('xFoodQuery');
    var host = X.byId('xFoodResults');
    var query = input ? input.value.trim() : '';
    if (!host) return;
    if (query.length < 2) { host.innerHTML = '<div class="empty">Scrivi almeno due caratteri.</div>'; return; }
    host.innerHTML = '<div class="empty">Ricerca in corso…</div>';
    api('GET', '/api/food-search?q=' + encodeURIComponent(query)).then(function (data) {
      var foods = personalFoods(query).concat(Array.isArray(data.foods) ? data.foods : []);
      var source = (document.getElementById('xFoodSource') || {}).value || 'all';
      foods = foods.filter(function(f) { var local=!!f.libraryId || !!f.dish || (state().foods || []).some(function(x){return x.id===f.id;}); return source==='all' || (source==='library'?local:!local); });
      X.lastFoodSearch = { foods: foods, notice: data.notice || '' };
      renderFoodResults();
    }).catch(function (error) {
      X.lastFoodSearch = null;
      host.innerHTML = '<div class="notice notice-bad">' + esc(error.message || 'Ricerca non disponibile') + '</div>';
    });
  }

  /* Il risultato del barcode mostra tracce, additivi, ingredienti e punteggi
     solo quando la fonte li dichiara; fonte e link al prodotto restano
     visibili e i valori mancanti restano vuoti. */
  function barcodeSourceUrl(food) {
    return String((food && (food.sourceUrl || (food.source && food.source.url))) || '');
  }

  function barcodeProductFacts(food) {
    var f = food && typeof food === 'object' ? food : {};
    var lines = [];
    var traces = String(f.traces || '').trim();
    var additives = String(f.additives || '').trim();
    var ingredients = String(f.ingredients || '').trim();
    if (traces) lines.push('<p class="hint"><b>Tracce:</b> ' + esc(traces) + '</p>');
    if (additives) lines.push('<p class="hint"><b>Additivi:</b> ' + esc(additives) + '</p>');
    if (ingredients) lines.push('<p class="hint"><b>Ingredienti:</b> ' + esc(ingredients) + '</p>');
    var scores = [];
    var nutri = String(f.nutriScore || '').trim();
    var nova = f.nova == null ? '' : String(f.nova).trim();
    var green = String(f.greenScore || '').trim();
    if (nutri) scores.push('<b>Nutri-Score:</b> ' + esc(nutri));
    if (nova) scores.push('<b>NOVA:</b> ' + esc(nova));
    if (green) scores.push('<b>Green-Score:</b> ' + esc(green));
    if (scores.length) lines.push('<p class="hint">' + scores.join(' · ') + '</p>');
    var sourceLabel = f.source && typeof f.source === 'object' ? String(f.source.label || f.source.type || '') : '';
    var sourceName = sourceLabel || (String(f.source || '') === 'off' ? 'Open Food Facts' : String(f.source || ''));
    var url = barcodeSourceUrl(f);
    if (url) {
      var href = FC.util.safeHref ? FC.util.safeHref(url) : esc(url);
      lines.push('<p class="hint">Fonte: <a href="' + href + '" target="_blank" rel="noopener noreferrer">' +
        esc(sourceName || 'Open Food Facts') + ' · scheda del prodotto</a></p>');
    } else if (sourceName) {
      lines.push('<p class="hint">Fonte: ' + esc(sourceName) + '</p>');
    }
    return lines.join('');
  }

  function lookupDiaryBarcode(form) {
    var codeInput = X.byId('xBarcodeCode');
    var code = codeInput.value.trim();
    var status = X.byId('xBarcodeStatus');
    var result = X.byId('xBarcodeResult');
    var submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    result.replaceChildren();
    var local = (state().foods || []).find(function (food) { return food.barcode && String(food.barcode) === code; });
    if (!local && !/^\d{8,14}$/.test(code)) {
      status.textContent = 'Inserisci un codice a barre da 8 a 14 cifre.';
      return;
    }
    submit.disabled = true;
    status.textContent = 'Ricerca del codice in corso…';
    var lookup = local
      ? Promise.resolve(Object.assign({}, local, { libraryId: local.id }))
      : api('GET', '/api/barcode?code=' + encodeURIComponent(code)).then(function (response) {
        return Object.assign({}, response.product, { source: 'Open Food Facts', verified: false });
      });
    lookup.then(function (food) {
      if (!result.isConnected || codeInput.value.trim() !== code) return;
      var verified = food.verified === true || (food.source && food.source.verified === true);
      var complete = ['kcal', 'p', 'c', 'fat'].every(function (key) {
        return food[key] != null && food[key] !== '' && isFinite(Number(food[key])) && Number(food[key]) >= 0;
      });
      status.textContent = 'Prodotto trovato.';
      result.innerHTML = '<div class="notice"><b>' + esc(food.name) + '</b> · ' +
        (verified ? 'Verificato' : 'Non verificato') +
        '<p class="hint">' + (food.allergens ? 'Allergeni dichiarati dalla fonte: ' + esc(food.allergens) :
          'Allergeni non dichiarati dalla fonte. Controlla l’etichetta.') + '</p>' +
        (complete
          ? '<p class="hint">' + esc(food.kcal) + ' kcal per 100 g · P ' + esc(food.p) +
            ' · C ' + esc(food.c) + ' · G ' + esc(food.fat) + '</p>'
          : '<p class="hint">Valori nutrizionali incompleti. Cerca per nome o inserisci i valori dell’etichetta a mano.</p>') +
        barcodeProductFacts(food) +
        (complete ? '<button type="button" class="btn primary" data-barcode-add>Aggiungi al diario</button>' : '') +
        '</div>';
      var add = result.querySelector('[data-barcode-add]');
      if (!add) return;
      add.addEventListener('click', function () {
        var meal = X.byId('xFoodMeal');
        var grams = X.byId('xFoodGrams');
        if (!mealOf(meal.value)) { X.toast('Scegli il tipo di pasto', true); meal.focus(); return; }
        if (!(Number(grams.value) > 0) || !grams.checkValidity()) { X.toast('Grammatura non valida', true); grams.focus(); return; }
        add.disabled = true;
        X.addFoodToDiary(food, grams.value, meal.value).finally(function () { add.disabled = false; });
      });
    }).catch(function (error) {
      if (result.isConnected && codeInput.value.trim() === code) status.textContent = error.status === 404
        ? 'Codice non trovato. Prova a cercare per nome.'
        : 'Ricerca del codice non disponibile. Riprova o cerca per nome.';
    }).finally(function () { submit.disabled = false; });
  }

  X.addFoodToDiary = function (food, grams, meal) {
    var chosen = mealOf(meal);
    if (!chosen) { X.toast('Scegli il tipo di pasto', true); return; }
    var gramsValue = Number(grams) > 0 ? Number(grams) : 100;
    /* Un alimento già in libreria si registra per id; uno arrivato da un
       database esterno porta i propri valori, così non sporca il catalogo. */
    var inLibrary = food.libraryId || (food.source === 'local' ? food.id : '');
    var payload = {
      foodId: inLibrary || '',
      grams: gramsValue,
      meal: chosen,
      date: X.today()
    };
    if (!inLibrary) {
      payload.external = {
        name: food.name,
        kcal: Number(food.kcal) || 0,
        p: Number(food.p) || 0,
        c: Number(food.c) || 0,
        fat: Number(food.fat) || 0,
        source: food.source || 'esterno'
      };
    }
    var request = window.FCOffline
      ? (inLibrary ? FCOffline.send(Object.assign({kind:'food'},payload)) : FCOffline.sendFoodLog(Object.assign({kind:'food'},payload)))
      : api('POST', inLibrary ? '/api/product/diary' : '/api/food-log', payload);
    return request.then(function (r) {
      if(r.queued){X.toast('In attesa di sincronizzazione');X.render();return;}
      if(r.foodLog){FC.acceptProduct(r);X.render();X.toast('Aggiunto al diario');return;}
      if (r.ok) {
        var a = currentAthlete();
        if (a) { a.foodLog = a.foodLog || []; a.foodLog.push(r.entry); }
        X.toast('Aggiunto: ' + r.entry.foodName);
        X.render();
      } else { X.toast(r.error || 'Non aggiunto', true); }
    }).catch(function (error) { X.toast((error && error.message) || 'Non aggiunto', true); });
  };

  function addHydration(amount) {
    var request = window.FCOffline ? FCOffline.send({kind:'water',date:X.today(),amount:amount}) : api('POST','/api/hydration',{amount:amount});
    request.then(function(r){if(r.queued)X.toast('Acqua in attesa di sincronizzazione');else{if(r.athleteId)FC.acceptProduct(r);X.toast('+'+amount+' ml');}X.render();}).catch(function(e){X.toast(e.message||'Non registrato',true);});
  }

  /* ---------------- collegamento iniziale ---------------- */
  function start() {
    if (role() !== 'atleta') return;
    if (pulse.timer) clearInterval(pulse.timer);
    api('GET', '/api/pulse').then(function (data) { pulse.last = Number(data.lastActivity) || 0; }).catch(function () {});
    pulse.timer = setInterval(function () {
      if (document.visibilityState !== 'visible') return;
      api('GET', '/api/pulse').then(function (data) {
        var at = Number(data.lastActivity) || 0;
        if (pulse.last && at > pulse.last) {
          X.notify('Fuel Coach', 'Hai un nuovo messaggio dal coach.');
          FC.util.render();
        }
        pulse.last = at || pulse.last;
      }).catch(function () {});
    }, 20000);
  }

  /* ---------------- eventi della sola interfaccia atleta ---------------- */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var logout = t.closest('[data-x-logout]');
    if (logout) { if (FC.render.doLogout) FC.render.doLogout(); return; }

    if (t.closest('[data-x-more]')) {
      view.more = !view.more;
      var nav = t.closest('.athlete-nav');
      nav.classList.toggle('expanded', view.more);
      t.closest('[data-x-more]').setAttribute('aria-expanded', String(view.more));
      return;
    }
    var tab = t.closest('[data-x-tab]');
    if (tab) { view.tab = tab.getAttribute('data-x-tab'); view.more = false; closePopover(); X.render(); window.scrollTo(0, 0); return; }

    var mediaOpenBtn = t.closest('[data-x-media-open]');
    if (mediaOpenBtn) { openActivityMedia(mediaOpenBtn); return; }
    var mediaSaveBtn = t.closest('[data-x-media-save]');
    if (mediaSaveBtn) { saveActivityMedia(mediaSaveBtn); return; }
    var segmentSaveBtn = t.closest('[data-x-segment-save]');
    if (segmentSaveBtn) { saveSegment(segmentSaveBtn); return; }
    var segmentDelBtn = t.closest('[data-x-segment-del]');
    if (segmentDelBtn) { deleteSegment(segmentDelBtn); return; }

    /* Un record dei migliori sforzi porta all’attività che lo ha prodotto:
       si sceglie nell’analisi e si porta il fuoco sul riquadro dell’analisi. */
    var bestOpen = t.closest('[data-x-best-open]');
    if (bestOpen) {
      var bestActivityId = String(bestOpen.getAttribute('data-x-best-open') || '');
      var bestAthlete = athleteById(bestOpen.getAttribute('data-x-best-athlete') || '') || currentAthlete();
      var bestActivity = bestAthlete && (bestAthlete.activities || []).filter(function (activity) {
        return activity && String(activity.id) === bestActivityId;
      })[0];
      if (!bestAthlete || !bestActivity) return;
      view.analysisActivity = bestActivityId;
      X.render();
      var bestTarget = X.byId('activityAnalysisTitle') || X.byId('activityAnalysisResult');
      if (bestTarget) {
        if (typeof bestTarget.scrollIntoView === 'function') {
          try { bestTarget.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
          catch (error) { bestTarget.scrollIntoView(); }
        }
        bestTarget.setAttribute('tabindex', '-1');
        bestTarget.focus();
      }
      return;
    }

    /* Le risposte della lettura entrano nel check-in di oggi solo dopo la
       conferma: si compilano i campi del check-in esistente e il check-in si
       invia sempre a mano. */
    var sessionCheckin = t.closest('[data-x-session-checkin]');
    if (sessionCheckin) {
      if (role() !== 'atleta') return;
      var scAthlete = athleteById(sessionCheckin.getAttribute('data-x-session-athlete') || '') || currentAthlete();
      var scActivityId = String(sessionCheckin.getAttribute('data-x-session-activity') || '');
      var scKey = String(scAthlete && scAthlete.id != null ? scAthlete.id : '') + '|' + scActivityId;
      if (!scAthlete || sessionRead.key !== scKey || !Array.isArray(sessionRead.questions) || !sessionRead.questions.length) {
        X.toast('Prima fai leggere la seduta all’assistente', true);
        return;
      }
      var scValues = {};
      var scAnswered = 0;
      sessionRead.questions.forEach(function (q, i) {
        var field = q && q.field ? q.field : 'note';
        var raw = String(sessionRead.answers[i] == null ? '' : sessionRead.answers[i]).trim();
        if (!raw) return;
        if (field === 'note') {
          scValues.note = raw.slice(0, 500);
          scAnswered += 1;
          return;
        }
        if (field === 'adherence') {
          if (['low', 'medium', 'high'].indexOf(raw) >= 0) { scValues.adherence = raw; scAnswered += 1; }
          return;
        }
        var n = Number(raw.replace(',', '.'));
        if (!isFinite(n)) return;
        if (field === 'energy' && Number.isInteger(n) && n >= 1 && n <= 5) { scValues.energy = n; scAnswered += 1; }
        else if (field === 'soreness' && Number.isInteger(n) && n >= 1 && n <= 5) { scValues.soreness = n; scAnswered += 1; }
        else if (field === 'sleepHours' && n >= 0 && n <= 24) { scValues.sleepHours = Math.round(n * 2) / 2; scAnswered += 1; }
        else if (field === 'restingHr' && Number.isInteger(n) && n >= 25 && n <= 120) { scValues.restingHr = n; scAnswered += 1; }
        else if (field === 'hrv' && Number.isInteger(n) && n >= 0 && n <= 400) { scValues.hrv = n; scAnswered += 1; }
      });
      if (!scAnswered) {
        X.toast('Scrivi almeno una risposta valida prima di portarla nel check-in', true);
        return;
      }
      if (!FC.util.confirmDialog) {
        X.toast('Conferma non disponibile: riprova', true);
        return;
      }
      FC.util.confirmDialog('Portare le risposte nel check-in',
        'Le risposte compilate vengono riportate nel check-in di oggi. Potrai controllarle e inviare tu il check-in: niente viene salvato senza la tua conferma.',
        'Porta nel check-in',
        function () {
          view.checkinPrefill = { athleteId: String(scAthlete.id), date: X.today(), values: scValues };
          view.tab = 'salute';
          view.more = false;
          closePopover();
          X.render();
          X.toast('Risposte riportate nel check-in: controlla e invia');
          setTimeout(function () {
            var card = X.byId('xCheckinCard');
            if (card) {
              if (typeof card.scrollIntoView === 'function') {
                try { card.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
                catch (error) { card.scrollIntoView(); }
              }
              card.setAttribute('tabindex', '-1');
              card.focus();
            }
          }, 0);
        });
      return;
    }

    /* Riprova meteo: azzera l’errore del riquadro e richiede di nuovo i dati. */
    var weatherRetry = t.closest('[data-x-weather-retry]');
    if (weatherRetry) {
      var wAthlete = athleteById(weatherRetry.getAttribute('data-x-weather-athlete') || '') || currentAthlete();
      var wActivityId = String(weatherRetry.getAttribute('data-x-weather-activity') || '');
      var wActivity = wAthlete ? (wAthlete.activities || []).filter(function (act) { return act && String(act.id) === wActivityId; })[0] : null;
      if (!wAthlete || !wActivity) return;
      var wState = weatherStateFor(wAthlete, wActivity);
      wState.error = '';
      wState.loaded = false;
      wState.loading = false;
      wState.data = null;
      refreshWeatherBox(wAthlete, wActivity);
      return;
    }

    /* Lettura della seduta con l’assistente: chiede la lettura e le tre domande
       con la chiave di chi guarda e ridisegna il riquadro; se il server
       rifiuta, l’errore resta scritto nel riquadro. */
    var sessionReadBtn = t.closest('[data-x-session-read]');
    if (sessionReadBtn) {
      var srAthlete = athleteById(sessionReadBtn.getAttribute('data-x-session-athlete') || '') || currentAthlete();
      var srActivityId = String(sessionReadBtn.getAttribute('data-x-session-activity') || '');
      if (!srAthlete || !srActivityId || sessionReadBtn.disabled || sessionRead.busy) return;
      var srState = sessionReadState(srAthlete, { id: srActivityId });
      sessionReadBtn.disabled = true;
      srState.busy = true;
      srState.error = '';
      srState.errorCode = '';
      var srHost = X.byId('sessionReadBox');
      if (srHost) srHost.outerHTML = activitySessionBox(srAthlete, (srAthlete.activities || []).filter(function (act) { return act && String(act.id) === srActivityId; })[0]);
      api('POST', '/api/ai/session-reading', { athleteId: srAthlete.id, activityId: srActivityId }).then(function (r) {
        srState.busy = false;
        if (r && r.ok && r.reading && Array.isArray(r.questions)) {
          srState.reading = String(r.reading);
          srState.questions = r.questions.slice(0, 3).map(function (q) {
            return { field: q && q.field ? String(q.field) : 'note', question: String(q && q.question ? q.question : '') };
          });
          srState.answers = ['', '', ''];
          srState.error = '';
          srState.errorCode = '';
        } else {
          srState.error = (r && r.error) || 'Lettura non riuscita: riprova';
          srState.errorCode = (r && r.code) || '';
        }
        var act = (srAthlete.activities || []).filter(function (row) { return row && String(row.id) === srActivityId; })[0];
        var box = X.byId('sessionReadBox');
        if (box) box.outerHTML = activitySessionBox(srAthlete, act);
        if (srState.error) X.toast(srState.error, true);
      }).catch(function (error) {
        srState.busy = false;
        srState.error = (error && (error.message || error.error)) || 'Lettura non riuscita: riprova';
        srState.errorCode = (error && error.code) || '';
        var act = (srAthlete.activities || []).filter(function (row) { return row && String(row.id) === srActivityId; })[0];
        var box = X.byId('sessionReadBox');
        if (box) box.outerHTML = activitySessionBox(srAthlete, act);
        X.toast(srState.error, true);
      });
      return;
    }

    /* Un picco sospetto si esclude dai calcoli (o si annulla) dalla rotta
       dedicata: l’attività corretta arriva dal server e si ridisegna. */
    var fixButton = t.closest('[data-x-activity-fix]');
    if (fixButton) {
      var fixAction = fixButton.getAttribute('data-x-activity-fix');
      var fixActivityId = String(fixButton.getAttribute('data-x-activity-id') || '');
      var fixAthlete = athleteById(fixButton.getAttribute('data-x-athlete-id') || '') || currentAthlete();
      if (!fixAthlete || !fixActivityId || fixButton.disabled) return;
      fixButton.disabled = true;
      api('POST', '/api/activities/fix', { athleteId: fixAthlete.id, activityId: fixActivityId, action: fixAction })
        .then(function (r) {
          if (r && r.ok && r.activity) {
            if (FC.acceptActivity) FC.acceptActivity(r);
            X.render();
            X.toast(fixAction === 'undo' ? 'Valori originali ripristinati' : 'Picchi esclusi dai calcoli');
            var target = X.byId('activityAnalysisResult');
            if (target) {
              if (typeof target.scrollIntoView === 'function') {
                try { target.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
                catch (error) { target.scrollIntoView(); }
              }
              target.setAttribute('tabindex', '-1');
              target.focus();
            }
          } else {
            fixButton.disabled = false;
            X.toast((r && r.error) || 'Correzione non salvata', true);
          }
        })
        .catch(function (error) {
          fixButton.disabled = false;
          X.toast((error && error.message) || 'Correzione non salvata', true);
        });
      return;
    }

    /* Attrezzatura: aggiunta o modifica, registro intervento ed eliminazione. */
    var equipServiceBtn = t.closest('[data-x-equip-service]');
    if (equipServiceBtn) {
      if (role() !== 'atleta') return;
      var eqsAthlete = athleteById(equipServiceBtn.getAttribute('data-athlete') || '') || currentAthlete();
      var eqsId = String(equipServiceBtn.getAttribute('data-x-equip-service') || '');
      var eqsItem = eqsAthlete && (eqsAthlete.equipment || []).filter(function (row) {
        return row && String(row.id) === eqsId;
      })[0];
      if (!eqsAthlete || !eqsItem) return;
      openEquipmentService(eqsAthlete, eqsItem);
      return;
    }

    var equipServiceSave = t.closest('[data-x-equip-service-save]');
    if (equipServiceSave) {
      if (role() !== 'atleta') return;
      var eqssAthlete = athleteById(equipServiceSave.getAttribute('data-athlete') || '') || currentAthlete();
      var eqssId = String(equipServiceSave.getAttribute('data-x-equip-service-save') || '');
      if (!eqssAthlete || !eqssId) return;
      var eqsDateField = X.byId('xEquipServiceDate');
      var eqsNoteField = X.byId('xEquipServiceNote');
      var eqsNextField = X.byId('xEquipServiceNext');
      api('POST', '/api/equipment/service', {
        athleteId: eqssAthlete.id,
        equipmentId: eqssId,
        date: String(eqsDateField && eqsDateField.value ? eqsDateField.value : ''),
        note: String(eqsNoteField && eqsNoteField.value ? eqsNoteField.value : ''),
        nextDue: String(eqsNextField && eqsNextField.value ? eqsNextField.value : '')
      }).then(function (r) {
        if (r && Array.isArray(r.equipment)) eqssAthlete.equipment = r.equipment;
        if (r && r.assignments && typeof r.assignments === 'object') eqssAthlete.equipmentAssignments = r.assignments;
        if (FC.util.closeModal) FC.util.closeModal();
        X.toast('Intervento registrato');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Intervento non salvato', true); });
      return;
    }

    var equipAddBtn = t.closest('[data-x-equip-add]');
    if (equipAddBtn) {
      if (role() !== 'atleta') return;
      var eqaAthlete = athleteById(equipAddBtn.getAttribute('data-athlete') || '') || currentAthlete();
      var eqBook = window.FCEquipment;
      if (!eqaAthlete) return;
      if (!eqBook) { X.toast('Attrezzatura non disponibile', true); return; }
      var eqPayload = {
        athleteId: eqaAthlete.id,
        name: String((X.byId('xEquipName') || {}).value || ''),
        kind: String((X.byId('xEquipKind') || {}).value || ''),
        parentId: String((X.byId('xEquipParent') || {}).value || ''),
        unit: String((X.byId('xEquipUnit') || {}).value || ''),
        interval: String((X.byId('xEquipInterval') || {}).value || ''),
        dueDate: String((X.byId('xEquipDueDate') || {}).value || ''),
        notes: String((X.byId('xEquipNotes') || {}).value || '')
      };
      var eqCleaned = eqBook.cleanEquipment(eqPayload);
      if (eqCleaned.error) { X.toast(eqCleaned.error, true); return; }
      var eqEditingId = view.equipmentEdit ? String(view.equipmentEdit) : '';
      if (eqEditingId) eqPayload.id = eqEditingId;
      api(eqEditingId ? 'PUT' : 'POST', '/api/equipment', eqPayload).then(function (r) {
        if (r && Array.isArray(r.equipment)) eqaAthlete.equipment = r.equipment;
        if (r && r.assignments && typeof r.assignments === 'object') eqaAthlete.equipmentAssignments = r.assignments;
        view.equipmentEdit = '';
        X.toast(eqEditingId ? 'Attrezzatura aggiornata' : 'Attrezzatura aggiunta');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Attrezzatura non salvata', true); });
      return;
    }

    var equipEditBtn = t.closest('[data-x-equip-edit]');
    if (equipEditBtn) {
      if (role() !== 'atleta') return;
      view.equipmentEdit = String(equipEditBtn.getAttribute('data-x-equip-edit') || '');
      X.render();
      var eqCard = X.byId('xEquipmentCard');
      if (eqCard && typeof eqCard.scrollIntoView === 'function') {
        try { eqCard.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
        catch (error) { eqCard.scrollIntoView(); }
      }
      return;
    }

    var equipCancelBtn = t.closest('[data-x-equip-cancel]');
    if (equipCancelBtn) {
      view.equipmentEdit = '';
      X.render();
      return;
    }

    var equipDelBtn = t.closest('[data-x-equip-del]');
    if (equipDelBtn) {
      if (role() !== 'atleta') return;
      var eqdAthlete = athleteById(equipDelBtn.getAttribute('data-athlete') || '') || currentAthlete();
      var eqdId = String(equipDelBtn.getAttribute('data-x-equip-del') || '');
      if (!eqdAthlete || !eqdId) return;
      api('DELETE', '/api/equipment', { athleteId: eqdAthlete.id, id: eqdId }).then(function (r) {
        if (r && Array.isArray(r.equipment)) eqdAthlete.equipment = r.equipment;
        if (r && r.assignments && typeof r.assignments === 'object') eqdAthlete.equipmentAssignments = r.assignments;
        if (view.equipmentEdit === eqdId) view.equipmentEdit = '';
        X.toast('Attrezzatura eliminata');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Attrezzatura non eliminata', true); });
      return;
    }

    var day = t.closest('[data-x-day]');
    if (day) {
      view.day = Number(day.getAttribute('data-x-day')) || 0;
      if (FC.setDay) FC.setDay(view.day);
      view.tab = 'piano';
      X.render();
      return;
    }

    var planDay = t.closest('[data-x-pday]');
    if (planDay) {
      var picked = planDay.getAttribute('data-x-pday');
      view.calDate = picked;
      view.calMonth = picked.slice(0, 7);
      view.day = weekdayOf(picked);
      if (FC.setDay) FC.setDay(view.day);
      X.render();
      return;
    }

    var planMonthBtn = t.closest('[data-x-pmonth]');
    if (planMonthBtn) {
      var step = Number(planMonthBtn.getAttribute('data-x-pmonth')) || 0;
      if (!step) {
        view.calMonth = X.today().slice(0, 7);
        view.calDate = X.today();
        view.day = FC.getDay ? FC.getDay() : 0;
      } else {
        var current = monthAnchor();
        var shifted = new Date(Number(current.slice(0, 4)), Number(current.slice(5, 7)) - 1 + step, 1);
        var shiftMonth = shifted.getMonth() + 1;
        view.calMonth = shifted.getFullYear() + '-' + (shiftMonth < 10 ? '0' + shiftMonth : shiftMonth);
      }
      X.render();
      return;
    }

    var weekNav = t.closest('[data-x-week]');
    if (weekNav) {
      view.weekOffset = (Number(view.weekOffset) || 0) + (Number(weekNav.getAttribute('data-x-week')) || 0);
      X.render();
      return;
    }

    var weekCompare = t.closest('[data-x-week-compare]');
    if (weekCompare) {
      view.weekCompareOn = !view.weekCompareOn;
      X.render();
      return;
    }

    var weekExport = t.closest('[data-x-week-export]');
    if (weekExport) { exportWeekCsv(); return; }

    var hydration = t.closest('[data-x-hydration]');
    if (hydration) { addHydration(Number(hydration.getAttribute('data-x-hydration')) || 250); return; }

    var compareBtn = t.closest('[data-x-food-compare-open]');
    if (compareBtn) { openFoodCompare(); return; }

    var filterReset = t.closest('[data-x-food-filter-reset]');
    if (filterReset) { resetFoodFilters(); return; }

    var searchBtn = t.closest('[data-x-food-search]');
    if (searchBtn) { searchFoods(); return; }

    if (t.closest('[data-x-barcode-scan]')) {
      var barcode = X.byId('xBarcodeCode');
      FC.util.scanBarcode(function (value) {
        if (!barcode.isConnected) return;
        barcode.value = value;
        lookupDiaryBarcode(barcode.form);
      }, function () {
        if (!barcode.isConnected) return;
        X.byId('xBarcodeStatus').textContent = 'Fotocamera non disponibile. Digita il codice a barre.';
        barcode.focus();
      });
      return;
    }

    /* Il piatto del ristorante salvato una volta si riusa dalla ricerca. */
    var dishDel = t.closest('[data-x-dish-del]');
    if (dishDel) {
      var dishId = dishDel.getAttribute('data-x-dish-del');
      api('DELETE', '/api/product/dish', { id: dishId }).then(function (r) {
        var a = currentAthlete();
        if (a && r && Array.isArray(r.myDishes)) a.myDishes = r.myDishes;
        X.toast('Piatto eliminato');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }

    var dishSave = t.closest('[data-x-dish-save]');
    if (dishSave) {
      var dishEntryId = dishSave.getAttribute('data-x-dish-save');
      var dishAthlete = currentAthlete();
      var dishEntry = ((dishAthlete && dishAthlete.foodLog) || []).filter(function (l) { return l.id === dishEntryId; })[0];
      if (!dishEntry) { X.toast('Voce non trovata', true); return; }
      if (!window.FCPortions) { X.toast('Stima non disponibile', true); return; }
      var dishValues = window.FCPortions.per100(dishEntry);
      if (!dishValues.ok) { X.toast(dishValues.error, true); return; }
      api('POST', '/api/product/dish', {
        name: dishEntry.foodName, grams: dishEntry.grams, unit: '',
        kcal: dishValues.values.kcal, p: dishValues.values.p,
        c: dishValues.values.c, fat: dishValues.values.fat
      }).then(function (r) {
        var a = currentAthlete();
        if (a && r && Array.isArray(r.myDishes)) a.myDishes = r.myDishes;
        X.toast('Piatto salvato: ' + dishEntry.foodName);
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
      return;
    }

    var addBtn = t.closest('[data-x-food-add]');
    if (addBtn) {
      var portionIndex = Number(addBtn.getAttribute('data-x-food-add'));
      var food = (X.lastFoodResults || [])[portionIndex];
      var gramsInput = X.byId('xFoodGrams');
      var mealInput = X.byId('xFoodMeal');
      var chosenMeal = mealInput ? mealOf(mealInput.value) : '';
      if (!chosenMeal) { X.toast('Scegli il tipo di pasto', true); return; }
      var portionGrams = gramsInput ? gramsInput.value : 100;
      /* Una porzione a occhio scelta nella riga vale più dei grammi scritti
         sopra la ricerca; il grammo stimato finisce nel diario, dove si corregge. */
      var unitSelect = document.querySelector('[data-x-portion-unit="' + portionIndex + '"]');
      if (food && unitSelect && unitSelect.value && window.FCPortions) {
        var countInput = document.querySelector('[data-x-portion-count="' + portionIndex + '"]');
        var countValue = countInput ? countInput.value : 1;
        if (unitSelect.value === 'salvata' && food.portion && Number(food.portion.grams) > 0) {
          /* La porzione con cui il piatto è stato salvato: la dose si ripete
             senza riscriverla, e il numero di porzioni la moltiplica. */
          var parts = Number(countValue);
          if (!(parts > 0 && parts <= 20)) { X.toast('la quantità va da 0,5 a 20 porzioni', true); return; }
          portionGrams = Math.round(Number(food.portion.grams) * parts);
          X.toast('Porzione salvata: ' + portionGrams + ' g');
        } else {
          var portion = window.FCPortions.estimate(food, unitSelect.value, countValue);
          if (!portion.ok) { X.toast(portion.error, true); return; }
          portionGrams = portion.grams;
          X.toast(portion.text + ' · ' + portion.kcal + ' kcal');
        }
      }
      if (food) X.addFoodToDiary(food, portionGrams, chosenMeal);
      return;
    }

    var manual = t.closest('[data-x-food-manual]');
    if (manual) {
      var name = (X.byId('xManualName') || {}).value || '';
      var kcal = Number((X.byId('xManualKcal') || {}).value);
      if (!name.trim() || !isFinite(kcal) || kcal <= 0) { X.toast('Nome e kcal sono obbligatori', true); return; }
      X.addFoodToDiary({
        name: name.trim(), kcal: kcal,
        p: Number((X.byId('xManualP') || {}).value) || 0,
        c: Number((X.byId('xManualC') || {}).value) || 0,
        fat: Number((X.byId('xManualFat') || {}).value) || 0,
        source: 'inserito a mano'
      }, (X.byId('xFoodGrams') || {}).value || 100, mealOf((X.byId('xFoodMeal') || {}).value));
      return;
    }

    var del = t.closest('[data-x-foodlog-del]');
    if (del) {
      var id = del.getAttribute('data-x-foodlog-del');
      api('DELETE', '/api/food-log', { id: id }).then(function () {
        var a = currentAthlete();
        if (a) a.foodLog = (a.foodLog || []).filter(function (l) { return l.id !== id; });
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }

    /* Modifica della dose con ricalcolo: il server restituisce la voce aggiornata. */
    var saveGrams = t.closest('[data-x-foodlog-save]');
    if (saveGrams) {
      var entryId = saveGrams.getAttribute('data-x-foodlog-save');
      var gramsField = document.querySelector('[data-x-foodlog-grams="' + entryId + '"]');
      var grams = Number(gramsField ? gramsField.value : 0);
      if (!(grams > 0)) { X.toast('Grammatura non valida', true); return; }
      api('PATCH', '/api/food-log', { id: entryId, grams: grams }).then(function (r) {
        var a = currentAthlete();
        if (a && r && r.entry) {
          a.foodLog = (a.foodLog || []).map(function (l) { return l.id === r.entry.id ? r.entry : l; });
        }
        X.toast('Dose aggiornata');
        X.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non aggiornato', true); });
      return;
    }

    var importBtn = t.closest('[data-x-diary-import]');
    if (importBtn) { importDiary(); return; }

    var exportBtn = t.closest('[data-x-diary-export]');
    if (exportBtn) { exportDiary(); return; }

    var weightsExportBtn = t.closest('[data-x-weights-export]');
    if (weightsExportBtn) { exportWeights(); return; }

    var tokenBtn = t.closest('[data-x-ingest-token]');
    if (tokenBtn) { if (window.FCChannels) window.FCChannels.ingestModal(); return; }

    var icsBtn = t.closest('[data-x-ics-token]');
    if (icsBtn) { if (window.FCChannels) window.FCChannels.icsModal(); return; }

    var healthConsentBtn = t.closest('[data-x-health-consent]');
    if (healthConsentBtn) { healthConsent(healthConsentBtn.getAttribute('data-x-health-consent')); return; }

    var progressShareBtn = t.closest('[data-x-progress-share]');
    if (progressShareBtn) {
      var shareAct = progressShareBtn.getAttribute('data-x-progress-share');
      if (shareAct === 'create') createProgressShare();
      else if (shareAct === 'revoke') revokeProgressShare(progressShareBtn.getAttribute('data-id'));
      else if (shareAct === 'copy') copyProgressShareLink();
      return;
    }

    var hydrationReminderBtn = t.closest('[data-x-hydration-reminder]');
    if (hydrationReminderBtn) { saveHydrationReminder(); return; }

    var weekBtn = t.closest('[data-x-week-sheet]');
    if (weekBtn) { printWeek(); return; }

    var fromMeal = t.closest('[data-x-recipe-from-meal]');
    if (fromMeal) {
      if (window.FCRecipesView) window.FCRecipesView.generatorModal(fromMeal.getAttribute('data-x-recipe-from-meal'));
      return;
    }

    var channels = t.closest('[data-x-channels]');
    if (channels) { if (window.FCChannels) window.FCChannels.modal(); return; }

    var notify = t.closest('[data-x-notify-settings]');
    if (notify) { if (window.FCChannels) window.FCChannels.soundModal(); return; }

    /* Installazione: il browser offre la scelta una volta sola; se la persona la
       rimanda, il riquadro resta via trenta giorni invece di tornare a ogni giro. */
    var installBtn = t.closest('[data-x-install]');
    if (installBtn) {
      var installEvent = X.installPrompt;
      if (!installEvent || !installEvent.prompt) { X.toast('L’installazione la offre il browser', true); return; }
      installEvent.prompt();
      if (installEvent.userChoice && installEvent.userChoice.then) {
        installEvent.userChoice.then(function (choice) {
          X.installPrompt = null;
          if (choice && choice.outcome === 'dismissed') {
            try { localStorage.setItem('fc_install_later', String(Date.now())); } catch (_) { /* niente */ }
          }
          X.render();
        }).catch(function () { X.render(); });
      } else X.render();
      return;
    }

    var installLater = t.closest('[data-x-install-later]');
    if (installLater) {
      try { localStorage.setItem('fc_install_later', String(Date.now())); } catch (_) { /* niente */ }
      X.render();
      return;
    }

    var profile = t.closest('[data-x-profile]');
    if (profile) { openProfileMenu(profile); return; }

    if (!t.closest('#profileMenu')) closePopover();
  }

  /* Esporta in CSV la settimana scelta: una riga per ciascuno dei sette
     giorni, solo l'archivio dell'atleta collegato e senza modificarlo. Senza
     dati scarica comunque il file con l'intestazione e lo dice. */
  function exportWeekCsv() {
    var a = currentAthlete();
    if (!a) { X.toast('Profilo non collegato: niente da esportare', true); return; }
    var today = X.today();
    var offset = Number(view.weekOffset) || 0;
    var monday = addDaysIso(today, -weekdayOf(today) + 7 * offset);
    var sunday = addDaysIso(monday, 6);
    var out = weekCsv(a, monday);
    var url = URL.createObjectURL(new Blob([out.csv], { type: 'text/csv;charset=utf-8' }));
    var link = document.createElement('a');
    link.href = url;
    link.download = 'fuel-coach-settimana-' + monday + '_' + sunday + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    if (out.hasData) X.toast('Settimana esportata · 7 giorni');
    else X.toast('Nessun dato in questa settimana: esportato il file con l\'intestazione e i giorni vuoti');
  }

  /* Esporta in CSV le voci del mese scelto: una riga per voce, solo quelle
     dell'atleta e senza toccare l'archivio. Senza voci nel mese il server
     risponde dicendo che non c'è niente da esportare. */
  function exportDiary() {
    var field = X.byId('xExportMonth');
    var month = String(field ? field.value : '').trim();
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { X.toast('Scegli il mese da esportare (AAAA-MM)', true); return; }
    var headers = {};
    try {
      var token = sessionStorage.getItem('fuelcoach.token');
      if (token) headers.Authorization = 'Bearer ' + token;
    } catch (e) { /* il cookie della sessione resta come ripiego */ }
    fetch('/api/diary-export?month=' + encodeURIComponent(month), { credentials: 'same-origin', headers: headers })
      .then(function (response) {
        if (!response.ok) {
          return response.json().catch(function () { return {}; }).then(function (body) {
            throw new Error((body && body.error) || 'Esportazione non riuscita');
          });
        }
        return response.text().then(function (csv) {
          var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
          var link = document.createElement('a');
          link.href = url;
          link.download = 'fuel-coach-diario-' + month + '.csv';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          var count = Math.max(0, csv.replace(/\n+$/, '').split('\n').length - 1);
          X.toast('Diario esportato · ' + count + (count === 1 ? ' voce' : ' voci'));
        });
      })
      .catch(function (error) { X.toast((error && error.message) || 'Esportazione non riuscita', true); });
  }

  /* Esporta in CSV i check-in del periodo scelto: una riga per check-in, solo
     quelli dell'atleta e senza toccare l'archivio. Senza check-in nel periodo
     il server risponde dicendo che non c'è niente da esportare. */
  function exportWeights() {
    var fromField = X.byId('xWeightsFrom');
    var toField = X.byId('xWeightsTo');
    var from = String(fromField ? fromField.value : '').trim();
    var to = String(toField ? toField.value : '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      X.toast('Scegli il periodo da esportare (dal e al)', true); return;
    }
    if (to < from) { X.toast('Il periodo non è valido: la data finale viene prima di quella iniziale', true); return; }
    var headers = {};
    try {
      var token = sessionStorage.getItem('fuelcoach.token');
      if (token) headers.Authorization = 'Bearer ' + token;
    } catch (e) { /* il cookie della sessione resta come ripiego */ }
    fetch('/api/weights-export?from=' + encodeURIComponent(from) + '&to=' + encodeURIComponent(to), { credentials: 'same-origin', headers: headers })
      .then(function (response) {
        if (!response.ok) {
          return response.json().catch(function () { return {}; }).then(function (body) {
            throw new Error((body && body.error) || 'Esportazione non riuscita');
          });
        }
        return response.text().then(function (csv) {
          var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
          var link = document.createElement('a');
          link.href = url;
          link.download = 'fuel-coach-pesi-' + from + '_' + to + '.csv';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          var count = Math.max(0, csv.replace(/\n+$/, '').split('\n').length - 1);
          X.toast('Pesi esportati · ' + count + ' check-in');
        });
      })
      .catch(function (error) { X.toast((error && error.message) || 'Esportazione non riuscita', true); });
  }

  function importDiary() {
    var input = X.byId('xImportFile');
    var source = (X.byId('xImportSource') || {}).value || 'mfp';
    var result = X.byId('xImportResult');
    if (!input || !input.files || !input.files[0]) { X.toast('Scegli prima il file CSV', true); return; }
    var file = input.files[0];
    var reader = new FileReader();
    if (result) result.textContent = 'Lettura del file…';
    reader.onload = function (event) {
      api('POST', '/api/diary-import', { csv: String(event.target.result || ''), source: source }).then(function (r) {
        var a = currentAthlete();
        if (a) {
          /* il server restituisce i conteggi: una ricarica mostra le voci nuove */
          FC.util.api('GET', '/api/state').then(function (st) {
            if (st && Array.isArray(st.athletes) && st.athletes[0]) {
              a.foodLog = st.athletes[0].foodLog || a.foodLog;
              a.hydration = st.athletes[0].hydration || a.hydration;
            }
            X.render();
          }).catch(function () { X.render(); });
        }
        if (result) {
          result.innerHTML = 'Importate ' + (r.added || 0) + ' voci' + (r.water ? ' e ' + r.water + ' giornate di idratazione' : '') +
            (r.skipped ? ' · ' + r.skipped + ' già presenti' : '') +
            (Array.isArray(r.warnings) && r.warnings.length ? '<br>' + r.warnings.map(esc).join('<br>') : '');
        }
        X.toast('Diario importato');
      }).catch(function (error) {
        if (result) result.textContent = (error && error.message) || 'Importazione non riuscita';
        X.toast((error && error.message) || 'Importazione non riuscita', true);
      });
    };
    reader.readAsText(file);
  }

  var profileOpener = null;
  function openProfileMenu(trigger) {
    var menu = X.byId('profileMenu');
    if (!menu) return;
    if (menu.classList.contains('on')) { closePopover(true); return; }
    profileOpener = trigger;
    var items = [
      ['x-tab-messaggi', 'Messaggi'],
      ['x-tab-profilo', 'Profilo e impostazioni'],
      ['x-channels', 'Canali e notifiche'],
      ['x-logout', 'Esci']
    ];
    menu.innerHTML = items.map(function (item) {
      var attr = item[0] === 'x-channels' ? 'data-x-channels="1"' : (item[0] === 'x-logout' ? 'data-x-logout="1"' : 'data-x-tab="' + item[0].replace('x-tab-', '') + '"');
      return '<button ' + attr + ' class="' + (item[0] === 'x-logout' ? 'danger' : '') + '">' + esc(item[1]) + '</button>';
    }).join('');
    menu.classList.add('on');
    trigger.setAttribute('aria-expanded', 'true');
    var first = menu.querySelector('button');
    if (first && first.focus) first.focus();
  }
  function closePopover(restoreFocus) {
    var menu = X.byId('profileMenu');
    var trigger = profileOpener;
    var focusWasInside = menu && menu.contains(document.activeElement);
    profileOpener = null;
    if (menu && menu.classList.contains('on')) menu.classList.remove('on');
    if (trigger) trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && trigger && trigger.isConnected && focusWasInside) trigger.focus();
  }

  function onInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.hasAttribute && t.hasAttribute('data-x-session-answer')) { sessionAnswerChanged(t); return; }
    if (t.hasAttribute && (t.hasAttribute('data-x-food-min') || t.hasAttribute('data-x-food-max'))) {
      syncFoodFilterControl(t);
      return;
    }
    if (!t.id) return;
    if (t.id === 'xFoodQuery' && t.value.trim().length >= 3) searchFoods();
    if (t.id === 'xBarcodeCode') {
      X.byId('xBarcodeResult').replaceChildren();
      X.byId('xBarcodeStatus').textContent = '';
    }
  }

  /* La settimana passata si sceglie dal confronto: si ridisegna solo il
     risultato, così il fuoco resta sulla tendina. Sola lettura. */
  function onCompareChange(e) {
    var t = e.target;
    if (!t) return;
    if (t.hasAttribute && t.hasAttribute('data-x-session-answer')) { sessionAnswerChanged(t); return; }
    if (t.hasAttribute && t.hasAttribute('data-x-media-file')) { readActivityMediaFile(t); return; }
    if (t.hasAttribute && t.hasAttribute('data-x-segment-activity')) { segmentsActivityChanged(t); return; }
    if (t.hasAttribute && t.hasAttribute('data-x-food-exclude')) {
      syncFoodFilterControl(t);
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-x-analysis-activity')) {
      view.analysisActivity = String(t.value || '');
      var athleteId = t.getAttribute('data-x-analysis-athlete') || '';
      var athlete = athleteById(athleteId) || currentAthlete();
      var host = X.byId('activityAnalysisResult');
      var activity = athlete
        ? analysisActivities(athlete).filter(function (row) { return String(row.id) === view.analysisActivity; })[0]
        : null;
      if (host && athlete && activity && window.FCActivityAnalysis) {
        host.innerHTML = window.FCActivityAnalysis.analysisHtml(analyzeActivity(athlete, activity)) +
          activityMediaCard(athlete, activity) +
          activityFixesBox(athlete, activity) +
          activityWeatherBox(athlete, activity) +
          activitySessionBox(athlete, activity);
      }
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-x-equip-assign')) {
      if (role() !== 'atleta' || !window.FCEquipment) return;
      var eqAssignAthlete = athleteById(t.getAttribute('data-athlete') || '') || currentAthlete();
      var eqAssignActivity = String(t.getAttribute('data-x-equip-assign') || '');
      if (!eqAssignAthlete || !eqAssignActivity) return;
      var eqAssignId = String(t.value || '');
      api('POST', '/api/equipment/assign', {
        athleteId: eqAssignAthlete.id,
        activityId: eqAssignActivity,
        equipmentId: eqAssignId
      }).then(function (r) {
        if (r && Array.isArray(r.equipment)) eqAssignAthlete.equipment = r.equipment;
        if (r && r.assignments && typeof r.assignments === 'object') eqAssignAthlete.equipmentAssignments = r.assignments;
        X.toast(eqAssignId ? 'Attrezzatura associata all’attività' : 'Associazione tolta');
        X.render();
      }).catch(function (error) {
        X.toast((error && error.message) || 'Associazione non salvata', true);
        X.render();
      });
      return;
    }
    if (t.id !== 'xCompareWeek') return;
    var value = String(t.value || '');
    view.compareWeek = value;
    var a = currentAthlete();
    var host = X.byId('xCompareResult');
    var C = window.FCCoachingBook;
    if (!a || !host || !C || typeof C.pastWeeks !== 'function') return;
    var past = null;
    C.pastWeeks(a).forEach(function (row) { if (!past && row.id === value) past = row; });
    if (!past) return;
    host.innerHTML = weekCompareHtml(a, past);
  }

  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onCompareChange);
  document.addEventListener('submit', function (event) {
    if (event.target.id !== 'xBarcodeForm') return;
    event.preventDefault();
    lookupDiaryBarcode(event.target);
  });
  document.addEventListener('keydown', function (event) {
    var menu = X.byId('profileMenu');
    if (event.key === 'Escape' && menu && menu.classList.contains('on')) { event.preventDefault(); closePopover(true); return; }
    if (event.key !== 'Escape' || !view.more) return;
    view.more = false;
    var nav = document.querySelector('.athlete-nav');
    if (nav) {
      nav.classList.remove('expanded');
      var button = nav.querySelector('[data-x-more]');
      if (button) { button.setAttribute('aria-expanded', 'false'); button.focus(); }
    }
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (view.more && !t.closest('.athlete-nav')) {
      view.more = false;
      var nav = document.querySelector('.athlete-nav');
      if (nav) {
        nav.classList.remove('expanded');
        nav.querySelector('[data-x-more]').setAttribute('aria-expanded', 'false');
      }
    }
    if (t.closest('[data-x-profile]') || t.closest('#profileMenu')) return;
    closePopover();
  });

  window.FCAthlete = {
    render: render,
    start: start,
    setThemeTab: function (tab) { view.tab = tab; view.more = false; closePopover(); },
    current: currentAthlete,
    resetDay: function (index) { view.day = index; }
  };
})();
