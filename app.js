/* Fuel Coach — applicazione (vanilla JS, nessuna dipendenza) */
(function () {
  'use strict';

  /* ===================== costanti ===================== */
  var LOADS = {
    riposo:   { label: 'Riposo',   mult: 0.85, color: 'var(--muted)' },
    leggero:  { label: 'Leggero',  mult: 0.95, color: 'var(--navy)' },
    moderato: { label: 'Moderato', mult: 1.08, color: 'var(--ok)' },
    intenso:  { label: 'Intenso',  mult: 1.22, color: 'var(--gold)' },
    molto:    { label: 'Molto',    mult: 1.35, color: 'var(--danger)' },
    gara:     { label: 'Gara',     mult: 1.45, color: 'var(--accent)' }
  };
  var LOAD_KEYS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
  var DAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  var DAYS_FULL = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];
  var CATS = ['Carboidrati', 'Proteine', 'Latticini', 'Grassi', 'Verdura', 'Frutta', 'Energetici', 'Altro'];
  /* Versione dello schema nota al client. Non è una costante: il server è
     l'autorità (migra l'archivio prima di inviarlo) e comunica la propria
     versione in /api/login-info. Con un numero fisso qui, un archivio migrato
     dal server veniva rifiutato al primo accesso e nessuno riusciva più a
     entrare. Ora il client si allinea a ciò che riceve e non declassa mai. */
  var SCHEMA_VERSION = 0;
  function adoptSchemaVersion(value) {
    var n = Number(value) || 0;
    if (Math.floor(n) === n && n > SCHEMA_VERSION) SCHEMA_VERSION = n;
    return SCHEMA_VERSION;
  }
  var GOALS = {
    performance:  { label: 'Performance',  p: 0.20, c: 0.55, f: 0.25 },
    gara:         { label: 'Gara / picco', p: 0.18, c: 0.60, f: 0.22 },
    mantenimento: { label: 'Mantenimento', p: 0.22, c: 0.52, f: 0.26 },
    dimagrimento: { label: 'Dimagrimento', p: 0.30, c: 0.40, f: 0.30 }
  };

  var ACHIEVEMENTS = [
    { id: 'first_checkin', name: 'Primo check-in', desc: 'Hai registrato il tuo primo check-in', icon: '🎯', condition: function (a) { return (a.log || []).filter(function (l) { return l.author === 'atleta'; }).length >= 1; } },
    { id: 'week_streak', name: 'Settimana perfetta', desc: '7 check-in consecutivi', icon: '🔥', condition: function (a) { return (a.streak && a.streak.current >= 7); } },
    { id: 'month_streak', name: 'Mese di ferro', desc: '30 check-in consecutivi', icon: '💪', condition: function (a) { return (a.streak && a.streak.current >= 30); } },
    { id: 'food_log_10', name: 'Food logger', desc: '10 pasti registrati', icon: '🍽️', condition: function (a) { return (a.foodLog || []).length >= 10; } },
    { id: 'food_log_50', name: 'Nutrition tracker', desc: '50 pasti registrati', icon: '📊', condition: function (a) { return (a.foodLog || []).length >= 50; } },
    { id: 'hydration_goal', name: 'Idratato', desc: 'Raggiunto obiettivo idratazione (2L)', icon: '💧', condition: function (a) { var todayKey = todayStr(); var today = a.hydration ? a.hydration.filter(function (h) { return h.date === todayKey; }) : []; var total = today.reduce(function (s, h) { return s + (h.amount || 0); }, 0); return total >= 2000; } },
    { id: 'weight_goal', name: 'Obiettivo peso', desc: 'Raggiunto il peso target', icon: '⚖️', condition: function (a) { if (!a.weightGoal || !a.weight) return false; return Math.abs(a.weight - a.weightGoal.target) <= 0.5; } },
    { id: 'first_race', name: 'Prima gara', desc: 'Completato il primo piano gara', icon: '🏁', condition: function (a) { return (a.log || []).some(function (l) { return l.activity && l.activity.type === 'Ride' && l.activity.distance > 50; }); } },
    { id: 'protein_master', name: 'Protein master', desc: 'Media proteine > 2g/kg per 7 giorni', icon: '🥩', condition: function (a) { return false; } }, // placeholder
    { id: 'carb_periodization', name: 'Carb periodizer', desc: 'Attivato la periodizzazione carboidrati', icon: '🔄', condition: function (a) { return a.carbPeriodization && a.carbPeriodization.enabled; } }
  ];
  var S = null;
  var ROLE = null;
  var ME = null;
  var pushing = false, pushAgain = false, pushTimer = null;
  var pickCb = null;
  var HEALTH = null;
  var LOGIN_INFO = null;
  var stateEtag = '';
  var NAV_UNREAD_SEEN = null;
  var LOGIN_RETRY = null;
  var CACHE_KEY = 'fuelcoach.cache.v1';
  var TOKEN_KEY = 'fuelcoach.token';
  var SQL_SETUP = 'create table if not exists fuel_state (\n  id integer primary key,\n  data jsonb not null,\n  updated_at timestamptz not null default now()\n);\n\nalter table fuel_state enable row level security;';

  var UI = {
    view: 'atleti',
    athleteId: null,
    tab: 'piano',
    day: 0,
    schemeId: null,
    foodQ: '',
    foodCategory: '',
    foodLimit: 40,
    foodRemoteQuery: '',
    foodRemoteSource: 'usda',
    foodRemoteResults: [],
    foodRemoteLoading: false,
    foodRemoteError: '',
    foodFilter: null,
    researchQuery: '',
    researchResults: [],
    researchLoading: false,
    researchError: '',
    addItem: null,
    addAlt: null,
    search: '',
    inboxFilter: 'all',
    recipeIngredients: [],
    activitySync: null,
    /* Il filtro «Solo da leggere» vive solo a schermo: non si salva e si
       azzera ricaricando l'app. */
    notifUnreadOnly: false,
    /* Anche il filtro per gruppo delle «Notifiche recenti» vive solo a
       schermo: vuoto vuol dire tutti i gruppi, ricaricando si azzera. */
    notifGroupFilter: '',
    /* Filtri del Registro in amministrazione: vivono solo a schermo, non si
       salvano nell'archivio e si azzerano ricaricando l'app. */
    adminAuditAction: '',
    adminAuditUser: ''
  };

  /* ===================== utilità ===================== */
  function isStaff() { return ROLE === 'coach' || ROLE === 'admin' || ROLE === 'nutrizionista' || ROLE === 'nutricoach'; }
  function isAdmin() { return ROLE === 'admin'; }
  /* Il nome del proprio ruolo, per le impostazioni: prima ogni ruolo diverso
     dall'amministratore si leggeva «Coach». */
  function roleLabel() {
    if (ROLE === 'admin') return 'Amministratore';
    if (ROLE === 'nutrizionista') return 'Nutrizionista';
    if (ROLE === 'nutricoach') return 'Nutricoach';
    return 'Coach';
  }
  /* L'amministratore **dell'installazione** non ha una riga staff: la sua
     password si cambia dalla finestra dell'amministrazione. Un secondo
     amministratore, che è un account personale, cambia la **propria** dal
     profilo come ogni altra persona dello staff. */
  function isInstallationAdmin() {
    var me = (FC.getMe && FC.getMe()) || {};
    return isAdmin() && !me.staffId;
  }
  /* I canali di notifica sono del coach (la copia dei messaggi degli atleti) e
     dell'atleta (i propri): il nutrizionista e il nutricoach non ne hanno uno, e
     il riquadro avrebbe modificato quello del coach. */
  function canChannels() { return ROLE === 'coach' || ROLE === 'admin' || ROLE === 'atleta'; }
  /* I permessi arrivano dal server con la sessione: qui servono solo a non
     mostrare comandi che verrebbero comunque rifiutati. */
  function can(action) {
    if (!ME || !Array.isArray(ME.permissions)) return false;
    return ME.permissions.indexOf('*') >= 0 || ME.permissions.indexOf(action) >= 0;
  }
  function $(sel) { return document.querySelector(sel); }
  function $$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeHref(value) {
    try {
      var url = new URL(String(value || ''));
      return url.protocol === 'https:' ? esc(url.href) : '#';
    } catch (e) { return '#'; }
  }
  function uid(p) { return p + Math.random().toString(36).slice(2, 8); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function r0(n) { return Math.round(n || 0); }
  function num1(n) { return String(Math.round((n || 0) * 10) / 10); }
  function num(v, fb) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : fb; }
  /* Le date operative seguono il fuso del server. Per una data generica
     mantiene la data civile del browser. */
  function dateStr(d, timeZone) {
    var date = d || new Date();
    try {
      var local = date.toLocaleDateString('sv-SE', timeZone ? { timeZone: timeZone } : undefined);
      if (/^\d{4}-\d{2}-\d{2}$/.test(local)) return local;
    } catch (e) { /* browser senza Intl completo */ }
    return date.toISOString().slice(0, 10);
  }
  function todayStr() { return dateStr(new Date(), 'Europe/Rome'); }
  /* Usata da diario alimentare, idratazione e invio dei pasti. */
  function today() { return todayStr(); }
  function roundGrams(g) { return g >= 20 ? Math.round(g / 5) * 5 : Math.max(1, Math.round(g)); }
  function initials(name) {
    return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2)
      .map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }
  /* L'animazione d'ingresso parte solo quando cambia la vista: un semplice
     aggiornamento della stessa schermata non deve farla lampeggiare. */
  var VIEW_SHOWN = null;
  function show(id) {
    var el = document.getElementById('view-' + id);
    if (!el) return;
    if (VIEW_SHOWN !== id) {
      VIEW_SHOWN = id;
      el.classList.remove('enter');
      void el.offsetWidth;
      el.classList.add('enter');
    }
    el.classList.add('on');
  }

  /* ===================== rete ===================== */
  function token() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(t) {
    try { if (t) sessionStorage.setItem(TOKEN_KEY, t); else sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* nulla */ }
  }

  function api(method, url, payload, options) {
    if (document.body.hasAttribute('data-role-preview')) return rolePreviewData(method, url);
    var headers = {};
    if (payload) headers['Content-Type'] = 'application/json';
    /* Segnala al server che la richiesta arriva dal client dell'app: dietro
       un proxy l'header Host può non coincidere con l'indirizzo pubblico e il
       controllo dello stesso origin da solo rifiuterebbe il login. */
    if (String(method || 'GET').toUpperCase() !== 'GET') headers['X-Requested-With'] = 'fuel-coach';
    var tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    /* Il polling di /api/state manda l'hash della copia già letta: se non è
       cambiata il server risponde 304 senza rimandare l'archivio intero. */
    if (options && options.etag) headers['If-None-Match'] = options.etag;
    if (options && options.headers) Object.keys(options.headers).forEach(function (key) { headers[key] = options.headers[key]; });

    return fetch(url, {
      method: method,
      credentials: 'same-origin',
      headers: headers,
      body: payload ? JSON.stringify(payload) : undefined
    }).then(function (r) {
      if (r.status === 304) return null;
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) {
          if (r.status === 401 && url !== '/api/login') {
            setToken('');
            if (window.FCDevice) {
              if (window.FCDevice.expire) window.FCDevice.expire();
              else void window.FCDevice.purge();
            }
          }
          var e = new Error((d && d.error) ? d.error : 'errore di rete');
          e.status = r.status;
          /* Il codice permette al client di reagire a un caso preciso (per
             esempio il consenso ai dati di salute mancante) invece di mostrare
             solo il testo. */
          if (d && d.code) e.code = String(d.code);
          if (d && Array.isArray(d.conflicts)) e.conflicts = d.conflicts;
          throw e;
        }
        /* L'etag viaggia con i dati, non serve memorizzarlo altrove. */
        if (options && options.etagSink && r.headers.get('ETag')) {
          try { options.etagSink(r.headers.get('ETag')); } catch (e) { /* nulla */ }
        }
        return d;
      });
    });
  }

  /* Esporta l'elenco atleti in CSV (coach e amministrazione): il file arriva dal
     server con solo gli atleti visibili a quel ruolo; senza atleti lo dice. */
  function exportAthletesCsv() {
    if (ROLE !== 'coach' && ROLE !== 'admin') return;
    if (!Array.isArray(S.athletes) || !S.athletes.length) {
      toast('Non c’è niente da esportare: nessun atleta.');
      return;
    }
    var headers = {};
    var tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    fetch('/api/athletes-export', { credentials: 'same-origin', headers: headers })
      .then(function (r) {
        return r.text().then(function (text) {
          if (!r.ok) {
            var message = null;
            try { message = JSON.parse(text).error; } catch (e) { message = null; }
            toast(message || 'Esportazione non riuscita.', true);
            return;
          }
          var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'fuel-coach-atleti.csv';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          toast('Elenco atleti esportato in CSV.');
        });
      })
      .catch(function () { toast('Esportazione non riuscita.', true); });
  }

  function setSync(v) {
    var el = document.getElementById('syncDot');
    if (!el) return;
    el.textContent = v === 'ok' ? 'salvato' : (v === 'errore' ? 'non salvato' : 'salvataggio…');
    el.className = 'sync' + (v === 'errore' ? ' err' : '') + (v === 'busy' ? ' busy' : '');
  }

  function save() {
    if (document.body.hasAttribute('data-role-preview')) { toast('Modifica limitata all’anteprima'); return; }
    if (!isStaff() || !S) return;
    if (pushing) { pushAgain = true; return; }
    setSync('busy');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushState, 350);
  }

  /* ===================== salvataggio per differenza ===================== */
  /* Il coach non rispedisce tutto l'archivio: manda solo le voci che ha
     cambiato. Così due persone che lavorano insieme non si cancellano il
     lavoro a vicenda, e il salvataggio non diventa lento con la storia. */
  var DIFF_COLLECTIONS = ['athletes', 'schemes', 'foods', 'savedStudies', 'groups', 'recipes', 'racePlans'];
  var LOADED = null;
  /* Il ripristino di un backup deve sostituire tutto: in quel caso si manda il
     documento intero, come il formato vecchio. */
  var FULL_SAVE = false;

  function canonical(value) {
    if (value === null || value === undefined) return 'null';
    if (typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    return '{' + Object.keys(value).sort().map(function (key) {
      return JSON.stringify(key) + ':' + canonical(value[key]);
    }).join(',') + '}';
  }

  /* La chiave di una voce nel salvataggio per differenza: `id` quando c'è
     (atleti, schemi, alimenti…), altrimenti il PMID di un'evidenza PubMed,
     che di `id` è priva. Lo stesso calcolo sta in `statepatch.js` (`keyOf`). */
  function diffKey(item) {
    if (!item || typeof item !== 'object') return '';
    if (item.id != null) return String(item.id);
    if (item.pmid != null) return 'pmid_' + String(item.pmid);
    return '';
  }

  /* Fotografia delle voci appena lette dal server: è il termine di paragone. */
  function snapshotLoaded() {
    LOADED = {};
    DIFF_COLLECTIONS.forEach(function (name) {
      var map = {};
      (Array.isArray(S[name]) ? S[name] : []).forEach(function (item) {
        var key = diffKey(item);
        if (key) map[key] = canonical(item);
      });
      LOADED[name] = map;
    });
  }

  function buildPatch() {
    if (!LOADED) return null;
    var collections = {};
    var changed = 0;
    DIFF_COLLECTIONS.forEach(function (name) {
      var base = LOADED[name] || {};
      var now = Array.isArray(S[name]) ? S[name] : [];
      var seen = {};
      var upsert = [];
      now.forEach(function (item) {
        var key = diffKey(item);
        if (!key) return;
        seen[key] = true;
        var json = canonical(item);
        if (base[key] === json) return;
        /* Con `base` il server riconosce una voce che qualcun altro ha già
           cambiato; senza (voce nuova) la aggiunge. */
        var label = item.id != null ? item.id : (item.pmid || '');
        if (base[key] !== undefined) upsert.push({ id: label, base: JSON.parse(base[key]), item: item });
        else upsert.push({ id: label, item: item });
      });
      var remove = Object.keys(base).filter(function (key) { return !seen[key]; });
      if (upsert.length || remove.length) {
        collections[name] = { upsert: upsert, remove: remove };
        changed += upsert.length + remove.length;
      }
    });
    if (!changed) return null;
    return {
      base: S.updatedAt || 0,
      collections: collections,
      removedFoodIds: S.removedFoodIds || []
    };
  }

  function pushState() {
    if (!S || pushing) return;
    var patch = FULL_SAVE ? null : buildPatch();
    if (!patch && !FULL_SAVE) {
      setSync('ok');
      if (pushAgain) { pushAgain = false; pushState(); }
      return;
    }
    pushing = true;
    var body = patch || {
      v: S.v || 1, schemaVersion: S.schemaVersion || SCHEMA_VERSION,
      foods: S.foods, schemes: S.schemes, athletes: S.athletes,
      savedStudies: S.savedStudies || [], shareDrafts: S.shareDrafts || [], groups: S.groups || [],
      challenges: S.challenges || [],
      notifications: S.notifications || [], recipes: S.recipes || [],
      racePlans: S.racePlans || [], removedFoodIds: S.removedFoodIds || []
    };
    api('PUT', '/api/state', body)
      .then(function (d) {
        FULL_SAVE = false;
        if (d && d.auth) {
          var had = Object.keys(S.auth || {}).length;
          S.auth = d.auth;
          if (Object.keys(d.auth).length !== had) render();
        }
        if (d && d.updatedAt) S.updatedAt = d.updatedAt;
        if (d && Array.isArray(d.foods)) S.foods = d.foods;
        if (d && Array.isArray(d.athletes)) adoptServerData(d.athletes);
        /* Una voce cambiata da un'altra persona non viene sovrascritta: la
           versione del server è quella che resta e l'utente lo viene a sapere. */
        if (d && Array.isArray(d.conflicts) && d.conflicts.length) {
          /* Dopo un conflitto si adotta la versione del server anche delle
             citazioni: senza, la fotografia locale resterebbe quella di prima
             e il collegamento perso sembrerebbe ancora salvato. */
          if (Array.isArray(d.savedStudies)) S.savedStudies = d.savedStudies;
          var labels = d.conflicts.map(function (row) {
            return (row.name || row.id) + (row.collection === 'athletes' ? '' : ' (' + row.collection + ')');
          }).slice(0, 3);
          toast('Modificato da un’altra persona: ' + labels.join(', ') + ' — caricata la versione salvata', true);
          snapshotLoaded();
          render();
        } else {
          snapshotLoaded();
        }
        setSync('ok');
        cacheState();
      })
      .catch(function (e) {
        if (e && e.status === 409) {
          setSync('busy');
          clearTimeout(pushTimer);
          pushTimer = setTimeout(pushState, 2500);
          return;
        }
        setSync('errore');
      })
      .then(function () {
        pushing = false;
        if (pushAgain) { pushAgain = false; save(); }
      });
  }

  /* note e check-in scritti dagli atleti non vanno sovrascritti dal salvataggio del coach */
  function adoptServerData(serverAthletes) {
    serverAthletes.forEach(function (da) {
      var a = athleteById(da.id);
      if (!a) return;
      if (Array.isArray(da.notes)) a.notes = da.notes;
      if (Array.isArray(da.log)) a.log = da.log;
      if (da.weight) a.weight = da.weight;
      if (Array.isArray(da.foodLog)) a.foodLog = da.foodLog;
      if (Array.isArray(da.hydration)) a.hydration = da.hydration;
      if (Array.isArray(da.achievements)) a.achievements = da.achievements;
      if (da.streak) a.streak = da.streak;
      if (Array.isArray(da.activities)) a.activities = da.activities;
      if (da.weightGoal !== undefined) a.weightGoal = da.weightGoal;
      if (da.carbPeriodization) a.carbPeriodization = da.carbPeriodization;
      ['fuelTrials', 'planRequests', 'planHistory', 'planRevision', 'coachingIntro', 'weeklyCoachNotes', 'coachMemory'].forEach(function (key) { if (da[key] !== undefined) a[key] = da[key]; });
    });
  }

  /* Le versioni precedenti conservavano una copia privata nel browser.
     Ora il backup è server-side e il dispositivo mantiene solo i file statici. */
  function cacheState() { /* I dati privati restano sul server. */ }
  function cachedState() { return null; }

  function stateScore(st) {
    if (!st || !Array.isArray(st.athletes)) return 0;
    return st.athletes.reduce(function (s, a) {
      return s + 1 + (a.week || []).filter(Boolean).length + (a.notes || []).length + (a.log || []).length;
    }, 0);
  }

  function offerRestore(c) {
    openModal(
      '<h2>Ripristinare i dati salvati?</h2>' +
      '<p class="hint">Il server ha dati più vecchi di quelli conservati in questo browser il ' +
        esc(new Date(c.at).toLocaleString('it-IT')) + '. Posso ricaricarli io.</p>' +
      '<div class="row" style="justify-content:flex-end;gap:8px">' +
        '<button class="btn" data-close>Non ora</button>' +
        '<button class="btn primary" id="restoreOk">Ripristina</button>' +
      '</div>'
    );
    $('#restoreOk').addEventListener('click', function () {
      try {
        applySnapshot(c.data);
        closeModal();
        save();
        render();
        toast('Dati ripristinati');
      } catch (error) {
        toast(error.message || 'Backup non valido', true);
      }
    });
  }

  function storageChip() {
    /* Lo stato sceglie il colore nel foglio (var(--ok), var(--gold),
       var(--danger)): qui non si scrivono colori. */
    var label = 'archivio…';
    var state = 'pending';
    if (HEALTH) {
      if (HEALTH.storage === 'supabase') { label = 'archivio Supabase'; state = 'ok'; }
      else if (HEALTH.storage === 'file') { label = 'archivio su file'; state = 'warn'; }
      else if (HEALTH.storage === 'offline') { label = 'archivio Supabase non pronto'; state = 'bad'; }
      else { label = 'archivio non disponibile'; state = 'bad'; }
    }
    return '<button class="chip" data-act="storageInfo" data-storage="' + state + '"><i class="dot"></i>' + label + '</button>';
  }

  /* ===================== modello ===================== */
  function normalize() {
    if (!Array.isArray(S.foods)) S.foods = [];
    if (!Array.isArray(S.schemes)) S.schemes = [];
    if (!Array.isArray(S.athletes)) S.athletes = [];
    if (!Array.isArray(S.savedStudies)) S.savedStudies = [];
    /* Le bozze da condivisione restano sul server come le citazioni: la pagina
       le legge all'avvio e non le registra da sola (UX-10). */
    if (!Array.isArray(S.shareDrafts)) S.shareDrafts = [];
    /* Le condivisioni in sola lettura dei progressi: solo l'atleta le riceve
       nel proprio stato, senza il token (in archivio resta l'impronta). */
    if (!Array.isArray(S.progressShares)) S.progressShares = [];
    /* Un'evidenza PubMed prende l'identificativo stabile dal PMID e i
       collegamenti noti: senza `id` il salvataggio per differenza non la
       mandava al server (F-064), e il collegamento a uno schema, un alimento,
       una ricetta, un protocollo gara o una nota si perdeva. */
    if (window.FCEvidence) {
      S.savedStudies = S.savedStudies.map(function (study) {
        return window.FCEvidence.cleanStudy(study);
      }).filter(Boolean);
    }
    if (!Array.isArray(S.groups)) S.groups = [];
    if (!Array.isArray(S.challenges)) S.challenges = [];
    if (!Array.isArray(S.specialDays)) S.specialDays = [];
    if (!S.calendar || typeof S.calendar !== 'object') S.calendar = { events: [] };
    if (!Array.isArray(S.calendar.events)) S.calendar.events = [];
    if (!Array.isArray(S.notifications)) S.notifications = [];
    if (!Array.isArray(S.scheduledNotifs)) S.scheduledNotifs = [];
    if (!Array.isArray(S.recipes)) S.recipes = [];
    if (!Array.isArray(S.racePlans)) S.racePlans = [];
    if (!Array.isArray(S.removedFoodIds)) S.removedFoodIds = [];
    var version = Number(S.schemaVersion || 1);
    if (!isFinite(version) || Math.floor(version) !== version || version < 1) throw new Error('versione archivio non valida');
    /* Il server ha già migrato: la sua versione è quella giusta. Si adotta
       invece di rifiutare, altrimenti ogni rilascio che alza lo schema chiude
       fuori chi ha in mano il client di prima. */
    adoptSchemaVersion(version);
    S.schemaVersion = SCHEMA_VERSION;
    S.foods.forEach(function (f) {
      if (!f.source) f.source = { type: 'legacy', label: 'Fonte non registrata — verificare', verified: false };
    });
    if (!S.auth || typeof S.auth !== 'object') S.auth = {};

    S.athletes.forEach(function (a) {
      if (!Array.isArray(a.week)) a.week = [];
      while (a.week.length < 7) a.week.push(null);
      a.week = a.week.slice(0, 7);
      if (!a.overrides || typeof a.overrides !== 'object') a.overrides = {};
      if (!Array.isArray(a.notes)) a.notes = [];
      if (!Array.isArray(a.log)) a.log = [];
      if (!Array.isArray(a.foodLog)) a.foodLog = [];
      if (!Array.isArray(a.hydration)) a.hydration = [];
      if (!Array.isArray(a.achievements)) a.achievements = [];
      if (!Array.isArray(a.activities)) a.activities = [];
      if (!Array.isArray(a.tests)) a.tests = [];
      if (!Array.isArray(a.wellness)) a.wellness = [];
      if (!Array.isArray(a.assignedRecipes)) a.assignedRecipes = [];
      if (!Array.isArray(a.recipes)) a.recipes = [];
      if (!Array.isArray(a.weeklyCoachNotes)) a.weeklyCoachNotes = [];
      if (!a.contact || typeof a.contact !== 'object') {
        a.contact = { email: '', whatsapp: '', telegramChatId: '', telegramName: '', pref: { email: false, telegram: false, whatsapp: false, app: true } };
      }
      if (!a.integrations) a.integrations = {};
      if (!a.streak) a.streak = { current: 0, best: 0, lastDate: null };
      if (!a.carbPeriodization) a.carbPeriodization = { enabled: false, method: 'moderate' };
      if (a.weightGoal === undefined) a.weightGoal = null;
      if (!GOALS[a.goal]) a.goal = 'performance';
      if (!a.macroMode) a.macroMode = 'auto';
      if (a.weight === undefined) a.weight = '';
      if (a.height === undefined) a.height = '';
      if (a.birth === undefined) a.birth = '';
      if (a.bodyFat === undefined) a.bodyFat = '';
      if (a.restrictions === undefined) a.restrictions = '';
      if (a.supplements === undefined) a.supplements = '';
      if (['ciclismo', 'corsa', 'entrambi'].indexOf(a.primarySport) < 0) a.primarySport = 'entrambi';
    });

    S.schemes.forEach(function (s) {
      if (!Array.isArray(s.meals)) s.meals = [];
      if (!LOADS[s.load]) s.load = 'moderato';
      if (typeof s.adj !== 'number') s.adj = 0;
      if (s.rule === undefined) s.rule = '';
      s.meals.forEach(function (m) {
        if (!Array.isArray(m.items)) m.items = [];
        m.items.forEach(function (it) { if (!Array.isArray(it.alts)) it.alts = []; });
      });
    });
  }

  function applySnapshot(data) {
    if (!data || !Array.isArray(data.foods) || !Array.isArray(data.schemes) || !Array.isArray(data.athletes)) {
      throw new Error('struttura backup non riconosciuta');
    }
    /* Il ripristino di un backup è un salvataggio intero: deve sostituire, non
       differenziare. */
    FULL_SAVE = true;
    var version = Number(data.schemaVersion || 1);
    if (!isFinite(version) || Math.floor(version) !== version || version < 1) throw new Error('versione archivio non valida');
    /* Un backup più nuovo si accetta: il server lo migra e, se davvero non lo
       conosce, lo rifiuta lui con un messaggio preciso (HTTP 409). */
    adoptSchemaVersion(version);

    var previous = S;
    S = Object.assign({}, S, {
      v: data.v || S.v || 1,
      schemaVersion: version,
      foods: JSON.parse(JSON.stringify(data.foods)),
      schemes: JSON.parse(JSON.stringify(data.schemes)),
      athletes: JSON.parse(JSON.stringify(data.athletes)),
      savedStudies: Array.isArray(data.savedStudies) ? JSON.parse(JSON.stringify(data.savedStudies)) : [],
      shareDrafts: Array.isArray(data.shareDrafts) ? JSON.parse(JSON.stringify(data.shareDrafts)) : [],
      groups: Array.isArray(data.groups) ? JSON.parse(JSON.stringify(data.groups)) : [],
      challenges: Array.isArray(data.challenges) ? JSON.parse(JSON.stringify(data.challenges)) : [],
      notifications: Array.isArray(data.notifications) ? JSON.parse(JSON.stringify(data.notifications)) : [],
      scheduledNotifs: Array.isArray(data.scheduledNotifs) ? JSON.parse(JSON.stringify(data.scheduledNotifs)) : [],
      recipes: Array.isArray(data.recipes) ? JSON.parse(JSON.stringify(data.recipes)) : [],
      racePlans: Array.isArray(data.racePlans) ? JSON.parse(JSON.stringify(data.racePlans)) : []
    });
    try { normalize(); }
    catch (error) { S = previous; throw error; }
  }

  function athleteById(id) {
    return (S && S.athletes) ? (S.athletes.filter(function (a) { return a.id === id; })[0] || null) : null;
  }
  function athlete() { return athleteById(UI.athleteId); }
  function schemeById(id) { return (S && S.schemes) ? (S.schemes.filter(function (s) { return s.id === id; })[0] || null) : null; }
  function foodById(id) { return (S && S.foods) ? (S.foods.filter(function (f) { return f.id === id; })[0] || null) : null; }
  function findMeal(sc, mealId) {
    if (!sc) return null;
    return sc.meals.filter(function (m) { return m.id === mealId; })[0] || null;
  }
  function findItem(sc, ds) {
    var m = findMeal(sc, ds.meal);
    if (!m) return null;
    return m.items.filter(function (i) { return i.id === ds.item; })[0] || null;
  }
  function foodUsed(fid) {
    return S.schemes.some(function (s) {
      return s.meals.some(function (m) {
        return m.items.some(function (it) {
          return it.foodId === fid || (it.alts || []).some(function (al) { return al.foodId === fid; });
        });
      });
    });
  }
  function age(a) {
    var y = parseInt(a.birth, 10);
    if (!y || y < 1930 || y > 2020) return null;
    return new Date().getFullYear() - y;
  }

  /* ===================== calcoli ===================== */
  function zeroN() { return { kcal: 0, p: 0, c: 0, fat: 0 }; }
  function addN(a, b) { a.kcal += b.kcal; a.p += b.p; a.c += b.c; a.fat += b.fat; return a; }
  function nutr(food, grams) {
    var k = (grams || 0) / 100;
    return { kcal: food.kcal * k, p: food.p * k, c: food.c * k, fat: food.fat * k };
  }

  function schemeMacros(sc) {
    var scal = zeroN(), fix = zeroN();
    sc.meals.forEach(function (m) {
      m.items.forEach(function (it) {
        var f = foodById(it.foodId);
        if (!f) return;
        addN(f.scale ? scal : fix, nutr(f, it.grams));
      });
    });
    return { scal: scal, fix: fix, total: scal.kcal + fix.kcal };
  }

  function dayTarget(a, sc) {
    var l = LOADS[sc.load] || LOADS.moderato;
    return Math.round(a.base * l.mult * (1 + ((sc.adj || 0) / 100)));
  }

  /* ===================== superficie per le viste aggiuntive ===================== */
  /* app.js espone qui ciò che extras.js deve usare: stato, ruoli, modelli e
     funzioni già scritte. Uso `var FC` e assegno i getter, perché S cambia
     quando lo stato viene ricaricato dal server. */
  var FC = (window.FC = window.FC || {});
  FC.getState = function () { return S; };
  FC.getRole = function () { return ROLE; };
  FC.getMe = function () { return ME; };
  FC.SCHEMA_VERSION = SCHEMA_VERSION;
  FC.CATS = CATS;
  FC.LOADS = LOADS;
  FC.DAYS = DAYS;
  FC.DAYS_FULL = DAYS_FULL;
  FC.GOALS = GOALS;
  FC.util = {
    esc: esc, num: num, num1: num1, r0: r0, clamp: clamp, today: today, todayStr: todayStr,
    dateStr: dateStr, initials: initials, uid: uid, safeHref: safeHref, api: api, toast: toast,
    openModal: openModal, closeModal: closeModal, confirmDialog: confirmDialog, field: field, scanBarcode: scanBarcode,
    macroBox: macroBox, sparkline: sparkline, save: save, render: render, show: show
  };
  FC.model = {
    athlete: athlete, athleteById: athleteById, schemeById: schemeById, foodById: foodById,
    computeDay: computeDay, dayTarget: dayTarget, macroTargets: macroTargets, nutr: nutr,
    zeroN: zeroN, schemeMacros: schemeMacros
  };
  /* Le evidenze collegate ai contesti decisionali: le viste aggiuntive
     (ricette, protocolli gara, note sull'andamento) disegnano lo stesso
     riquadro dell'app, con la stessa logica di evidence.js. */
  FC.evidence = {
    block: function (kind, targetId, note, options) { return evidenceBlock(kind, targetId, note, options); },
    body: function (kind, targetId) { return evidenceBody(kind, targetId); }
  };
  FC.render = {
    integrations: function (a) { return integrationsCard(a); },
    checkinDetails: checkinDetails,
    weekStrip: weekStrip,
    roDay: roDay,
    isStaff: isStaff,
    isAdmin: isAdmin,
    can: can,
    doLogout: function () { doLogout(); },
    refresh: function () { return refresh(); },
    setDay: function (index) { UI.day = Number(index) || 0; }
  };
  /* Le scritture del percorso aggiornano solo campi gestiti dal server.
     Anche la base del differenziale viene aggiornata senza perdere le bozze. */
  FC.openProductAthlete = function(id) { if(!isStaff())return; UI.athleteId=id; UI.tab='piano'; UI.view='atleta'; render(); };
  FC.acceptProduct = function(result) {
    var a=athleteById(result.athleteId); if(!a)return;
    var baseline=LOADED && LOADED.athletes && LOADED.athletes[a.id]?JSON.parse(LOADED.athletes[a.id]):null;
    ['userFeedback','foodLog','hydration','foodFavorites','raceStrategies','weeklyReviews','log','weeklyFocus','remainingAdjustments'].forEach(function(k){if(result[k]!==undefined){a[k]=result[k];if(baseline)baseline[k]=JSON.parse(JSON.stringify(result[k]));}});
    if(result.weight!==undefined){a.weight=result.weight;if(baseline)baseline.weight=result.weight;}
    if(baseline)LOADED.athletes[a.id]=canonical(baseline);
    if(window.FCOffline&&window.FCOffline.cache)window.FCOffline.cache(ME,S);
  };
  /* Una correzione dell’attività arriva da una rotta dedicata: si aggiorna la
     copia locale e la base del salvataggio per differenza, così il prossimo
     salvataggio dello staff non la vede come un conflitto. */
  FC.acceptActivity = function (result) {
    var a = result && athleteById(result.athleteId);
    if (!a || !result.activity) return;
    var list = Array.isArray(a.activities) ? a.activities : (a.activities = []);
    var at = -1;
    list.forEach(function (item, index) {
      if (item && String(item.id) === String(result.activity.id)) at = index;
    });
    if (at < 0) return;
    list[at] = result.activity;
    var baseline = LOADED && LOADED.athletes && LOADED.athletes[a.id] ? JSON.parse(LOADED.athletes[a.id]) : null;
    if (baseline && Array.isArray(baseline.activities)) {
      for (var i = 0; i < baseline.activities.length; i += 1) {
        if (baseline.activities[i] && String(baseline.activities[i].id) === String(result.activity.id)) {
          baseline.activities[i] = JSON.parse(JSON.stringify(result.activity));
        }
      }
      LOADED.athletes[a.id] = canonical(baseline);
    }
    if (window.FCOffline && window.FCOffline.cache) window.FCOffline.cache(ME, S);
  };
  FC.acceptCoaching = function (result) {
    var a = athleteById(result.athleteId);
    if (!a) return;
    var fields = ['fuelTrials', 'planRequests', 'planHistory', 'planRevision', 'coachingIntro', 'weeklyCoachNotes', 'coachMemory'];
    var baseline = LOADED && LOADED.athletes && LOADED.athletes[a.id] ? JSON.parse(LOADED.athletes[a.id]) : null;
    fields.forEach(function (key) {
      if (result[key] === undefined) return;
      a[key] = result[key];
      if (baseline) baseline[key] = JSON.parse(JSON.stringify(result[key]));
    });
    if (baseline) LOADED.athletes[a.id] = canonical(baseline);
    if (window.FCOffline && window.FCOffline.cache) window.FCOffline.cache(ME, S);
  };
  FC.acceptTraining = function (result, index) {
    var a = athleteById(result.athleteId);
    var day = result.week && result.week[index];
    if (!a || !day) return;
    a.week[index] = day.schemeId;
    a.dayLoad = result.loads;
    if (LOADED && LOADED.athletes && LOADED.athletes[a.id]) {
      var baseline = JSON.parse(LOADED.athletes[a.id]);
      baseline.week[index] = day.schemeId;
      baseline.dayLoad = result.loads;
      LOADED.athletes[a.id] = canonical(baseline);
    }
    if (window.FCOffline && window.FCOffline.cache) window.FCOffline.cache(ME, S);
  };
  FC.applyTheme = function () {
    if (!window.FCTheme) return;
    var current = S && S.settings && S.settings.theme ? S.settings.theme : null;
    if (current) window.FCTheme.setPalette(current);
    else window.FCTheme.refresh();
  };
  /* Il giorno scelto vive in app.js (ui del piano): le viste aggiuntive lo
     leggono da qui, così un clic sulla settimana resta coerente ovunque. */
  FC.getDay = function () { return Number(UI.day) || 0; };
  FC.setDay = function (index) { UI.day = Math.max(0, Math.min(6, Number(index) || 0)); };
  /* Il filtro «Solo da leggere» delle notifiche dell'atleta: vive in memoria
     (si azzera ricaricando l'app) e le viste aggiuntive lo leggono da qui. */
  FC.getNotifUnreadOnly = function () { return !!UI.notifUnreadOnly; };
  FC.setNotifUnreadOnly = function (on) { UI.notifUnreadOnly = !!on; };

  function macroTargets(a, kcal) {
    var k = kcal || a.base || 0;
    var g = GOALS[a.goal] || GOALS.performance;
    if (a.macroMode === 'manuale' && a.macroP != null && a.macroC != null && a.macroF != null) {
      return { p: a.macroP, c: a.macroC, f: a.macroF };
    }
    return { p: Math.round(k * g.p / 4), c: Math.round(k * g.c / 4), f: Math.round(k * g.f / 9) };
  }

  /* pasti del giorno già scalati sul fabbisogno dell'atleta */
  function computeDay(a, sc) {
    var base = schemeMacros(sc);
    var target = dayTarget(a, sc);
    var factor = base.scal.kcal > 0
      ? clamp((target - base.fix.kcal) / base.scal.kcal, 0.6, 1.6)
      : 1;
    var tot = zeroN();
    var ovs = a.overrides || {};

    var meals = sc.meals.map(function (m) {
      var items = m.items.map(function (it) {
        var key = sc.id + '|' + m.id + '|' + it.id;
        var ov = ovs[key];
        var foodId = ov ? ov.foodId : it.foodId;
        var f = foodById(foodId);
        var grams = ov ? ov.grams : ((f && f.scale) ? roundGrams(it.grams * factor) : it.grams);
        var n = f ? nutr(f, grams) : zeroN();
        addN(tot, n);
        return {
          id: it.id, key: key, food: f, grams: grams, ov: !!ov,
          kcal: n.kcal, p: n.p, c: n.c, fat: n.fat,
          alts: (it.alts || []).map(function (al) {
            var af = foodById(al.foodId);
            if (!af) return null;
            return { food: af, grams: af.scale ? roundGrams(al.grams * factor) : al.grams };
          }).filter(Boolean)
        };
      });
      return { id: m.id, name: m.name, items: items, kcal: items.reduce(function (s, i) { return s + i.kcal; }, 0) };
    });

    return { target: target, factor: factor, meals: meals, tot: tot, baseKcal: base.total };
  }

  /* ===================== interfaccia: avvisi ===================== */
  function toast(msg, bad) {
    var host = $('#toasts');
    if (!host) return;
    var el = document.createElement('div');
    el.className = 'toast' + (bad ? ' bad' : '');
    el.setAttribute('role', bad ? 'alert' : 'status');
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  var MODAL_RETURN = null;
  function openModal(html, label) {
    var modal = $('#modal');
    var box = $('#modalBox');
    if (!modal.classList.contains('on')) MODAL_RETURN = document.activeElement;
    box.innerHTML = html;
    var title = box.querySelector('h1,h2,h3');
    box.removeAttribute('aria-labelledby');
    box.removeAttribute('aria-label');
    if (label || !title) {
      box.setAttribute('aria-label', label || 'Opzioni');
    } else {
      if (!title.id) title.id = 'modalTitle';
      box.setAttribute('aria-labelledby', title.id);
    }
    modal.classList.add('on');
    var first = box.querySelector('button:not([disabled]),input:not([type="checkbox"]):not([type="hidden"]):not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]');
    (first || box).focus();
  }
  function closeModal() {
    $('#modal').classList.remove('on');
    $('#modalBox').innerHTML = '';
    if (MODAL_RETURN && MODAL_RETURN.isConnected) MODAL_RETURN.focus();
    MODAL_RETURN = null;
  }

  function scanBarcode(onRead, onUnavailable) {
    if (typeof BarcodeDetector === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      onUnavailable();
      return;
    }
    var detector;
    try { detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] }); }
    catch (error) {
      try { detector = new BarcodeDetector(); }
      catch (unsupported) { onUnavailable(); return; }
    }
    openModal('<h2>Inquadra il codice a barre</h2>' +
      '<p class="hint">Tieni la confezione dentro l’inquadratura.</p>' +
      '<video id="scanVideo" playsinline muted style="width:100%;max-height:280px;background:#000"></video>' +
      '<div class="row"><button class="btn" data-close>Chiudi</button></div>');
    var video = $('#scanVideo');
    var stream, retry, timeout;
    var stopped = false;
    var observer = new MutationObserver(function () { if (!video.isConnected) stop(); });
    observer.observe($('#modalBox'), { childList: true });

    function stop() {
      stopped = true;
      observer.disconnect();
      clearTimeout(retry);
      clearTimeout(timeout);
      if (stream) stream.getTracks().forEach(function (track) { track.stop(); });
      video.srcObject = null;
    }
    function finish(callback, value) {
      if (stopped || !video.isConnected) { stop(); return; }
      stop();
      closeModal();
      callback(value);
    }
    function readFrame() {
      if (stopped) return;
      detector.detect(video).then(function (codes) {
        if (stopped) return;
        var matches = (codes || []).map(function (item) { return String(item.rawValue || '').trim(); });
        var code = matches.find(Boolean);
        if (code) finish(onRead, code);
        else retry = setTimeout(readFrame, 400);
      }).catch(function () { finish(onUnavailable); });
    }
    timeout = setTimeout(function () { finish(onUnavailable); }, 20000);
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (input) {
      if (stopped || !video.isConnected) {
        input.getTracks().forEach(function (track) { track.stop(); });
        stop();
        return;
      }
      stream = input;
      video.srcObject = input;
      return video.play().then(readFrame);
    }).catch(function () { finish(onUnavailable); });
  }
  /* Un clic è giù e su sullo stesso pulsante. Se fra i due arriva un
     aggiornamento in secondo piano, `render()` rifà la vista e il nodo
     sparisce: WebKit manda allora il clic su un nodo staccato, che non arriva
     a `document`, e il dialogo non si apre (F-058). Finché c'è una pressione
     in corso il ridisegno aspetta, e riparte quando il clic è già passato. */
  var PRESSING = false;
  var PRESS_TOKEN = 0;
  var PRESS_DRAW = false;
  function releasePress() {
    if (!PRESSING) return;
    var token = PRESS_TOKEN;
    setTimeout(function () {
      if (PRESS_TOKEN !== token) return;
      PRESSING = false;
      if (!PRESS_DRAW) return;
      PRESS_DRAW = false;
      render();
    }, 0);
  }
  function confirmDialog(title, msg, okLabel, onOk) {
    openModal(
      '<h2>' + esc(title) + '</h2>' +
      '<p class="hint" style="font-size:13.5px;margin:6px 0 18px;color:var(--muted)">' + esc(msg) + '</p>' +
      '<div class="row" style="justify-content:flex-end">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" id="confirmOk">' + esc(okLabel || 'Conferma') + '</button>' +
      '</div>'
    );
    $('#confirmOk').addEventListener('click', function () { closeModal(); onOk(); });
  }

  /* ⌘K — comando rapido: cerca atleti, alimenti, ricette ed eventi nello
     stato già caricato (niente rete) e apre la schermata giusta. Il modale
     confina Tab (F-034); qui le frecce muovono la selezione attiva. */
  var QUICK = { items: [], active: 0, open: false };
  function quickNorm(text) {
    return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
  function quickTargets() {
    var out = [];
    function add(group, label, hint, run) { out.push({ group: group, label: label, hint: hint || '', run: run }); }
    var navLabel = {};
    if (isStaff()) navForRole().forEach(function (n) { navLabel[n.id] = n.label; });
    Object.keys(navLabel).forEach(function (id) {
      add('Schermate', navLabel[id], '', function () { UI.view = id; render(); });
    });
    if (S && isStaff()) {
      var day = (new Date(todayStr() + 'T12:00:00Z').getUTCDay() + 6) % 7;
      (S.athletes || []).forEach(function (a) {
        if (!a || a._deleted) return;
        var sc = a.week && a.week[day] ? schemeById(a.week[day]) : null;
        add('Atleti', a.name || a.id, sc ? (LOADS[sc.load] ? LOADS[sc.load].label : '') + ' · ' + r0(dayTarget(a, sc)) + ' kcal' : 'giorno libero', function () {
          UI.athleteId = a.id; UI.view = 'atleta'; render();
        });
      });
      (S.foods || []).slice(0, 400).forEach(function (f) {
        if (!f || !f.name) return;
        add('Alimenti', f.name, r0(f.kcal || 0) + ' kcal/100 g', function () {
          UI.view = 'alimenti'; render();
          var row = document.querySelector('[data-food-field="name"][data-id="' + String(f.id).replace(/"/g, '') + '"]');
          if (row) { row.focus(); }
        });
      });
      (S.recipes || []).forEach(function (r) {
        if (!r || !r.name) return;
        add('Ricette', r.name, (r.servings || 1) + ' porzioni', function () { UI.view = 'ricette'; render(); });
      });
      var events = (S.calendar && S.calendar.events) || [];
      events.slice(0, 200).forEach(function (e) {
        if (!e || !e.title) return;
        add('Eventi', e.title, e.startDate || '', function () { UI.view = 'calendario'; render(); });
      });
    }
    if (ROLE === 'atleta') {
      ((window.FCX && window.FCX.athleteTabs) || []).forEach(function (tab) {
        add('Schermate', tab.label, '', function () { goAthleteTab(tab.id); });
      });
      add('Azioni', 'Registra un pasto', 'Diario', function () { goAthleteTab('diario'); });
      add('Azioni', 'Check-in di oggi', 'Salute', function () { goAthleteTab('salute'); });
    } else if (isStaff()) {
      add('Azioni', 'Invita atleta', 'Atleti', function () {
        UI.view = 'atleti';
        render();
        var invite = $('#view-atleti [data-act="x-invite-new"]');
        if (invite) { invite.focus(); invite.click(); }
      });
    }
    return out;
  }
  function goAthleteTab(tab) {
    if (window.FCAthlete && FCAthlete.render) { UI.view = 'mio'; render(); }
    /* La scheda è costruita da extras.js: senza render sincrono la voce
       può non esistere ancora; il retry breve la raggiunge quando c’è. */
    var tries = 0;
    (function tap() {
      var el = document.querySelector('[data-x-tab="' + tab + '"]');
      if (el) { el.click(); return; }
      if (tries++ < 8) setTimeout(tap, 60);
    })();
  }
  function quickRenderList() {
    var host = $('#quickSearchList');
    var input = $('#quickSearchInput');
    if (!host || !input) return;
    var q = quickNorm(input.value);
    var items = QUICK.items.filter(function (it) {
      return !q || quickNorm(it.group + ' ' + it.label + ' ' + it.hint).indexOf(q) >= 0;
    }).slice(0, 30);
    QUICK.visible = items;
    if (!items.length) {
      host.innerHTML = '<p class="hint" style="margin:10px 2px">Nessun risultato per «' + esc(input.value.trim()) + '».</p>';
      input.setAttribute('aria-activedescendant', '');
      return;
    }
    if (QUICK.active >= items.length) QUICK.active = items.length - 1;
    if (QUICK.active < 0) QUICK.active = 0;
    var lastGroup = '';
    host.innerHTML = items.map(function (it, i) {
      var head = it.group !== lastGroup ? '<div class="quick-group">' + esc(it.group) + '</div>' : '';
      lastGroup = it.group;
      return head +
        '<button type="button" role="option" id="quick-opt-' + i + '" class="quick-hit' + (i === QUICK.active ? ' on' : '') + '" aria-selected="' + (i === QUICK.active) + '" data-quick-index="' + i + '">' +
          '<span>' + esc(it.label) + '</span>' +
          (it.hint ? '<span class="quick-hint">' + esc(it.hint) + '</span>' : '') +
        '</button>';
    }).join('');
    input.setAttribute('aria-activedescendant', 'quick-opt-' + QUICK.active);
  }
  function quickSearchGo() {
    var items = QUICK.visible || [];
    var it = items[QUICK.active];
    if (!it || !it.run) return;
    QUICK.open = false;
    closeModal();
    it.run();
  }
  function openQuickSearch() {
    if (!ROLE || !S || TERMS_GATE) return;
    QUICK.items = quickTargets();
    QUICK.visible = null;
    QUICK.active = 0;
    QUICK.open = true;
    openModal(
      '<div class="quick-search">' +
        '<label class="field quick-field"><span>Cerca</span>' +
          '<input class="input quick-input" id="quickSearchInput" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Atleti, alimenti, schermate…" role="combobox" aria-expanded="true" aria-controls="quickSearchList" aria-activedescendant="" aria-autocomplete="list">' +
        '</label>' +
        '<div id="quickSearchList" class="quick-list" role="listbox" aria-label="Risultati" tabindex="-1"></div>' +
        '<p class="hint quick-foot">↑↓ naviga · Invio conferma · Esc chiude</p>' +
      '</div>',
      'Cerca in Fuel Coach'
    );
    var input = $('#quickSearchInput');
    if (!input) return;
    quickRenderList();
    input.focus();
    input.addEventListener('input', function () { QUICK.active = 0; quickRenderList(); });
    input.addEventListener('keydown', function (e) {
      var items = QUICK.visible || [];
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!items.length) return;
        QUICK.active = e.key === 'ArrowDown'
          ? Math.min(items.length - 1, QUICK.active + 1)
          : Math.max(0, QUICK.active - 1);
        quickRenderList();
        return;
      }
      if (e.key === 'Enter') { e.preventDefault(); quickSearchGo(); }
    });
    var list = $('#quickSearchList');
    if (list) list.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-quick-index]');
      if (!btn) return;
      QUICK.active = Number(btn.getAttribute('data-quick-index')) || 0;
      quickSearchGo();
    });
  }

  function pickFood(onPick) {
    pickCb = onPick;
    var q = '';
    function listHtml() {
      var list = S.foods.filter(function (f) { return !q || f.name.toLowerCase().indexOf(q) >= 0; });
      if (!list.length) return '<div class="empty" style="padding:14px">Nessun alimento trovato.</div>';
      return list.map(function (f) {
        return '<button class="pick-item" data-pick="' + f.id + '">' +
          '<span>' + esc(f.name) + '</span>' +
          '<small>' + r0(f.kcal) + ' kcal · P' + num1(f.p) + ' · C' + num1(f.c) + ' · G' + num1(f.fat) + '</small>' +
        '</button>';
      }).join('');
    }
    openModal(
      '<h2>Scegli alimento</h2>' +
      '<input class="input" id="pickQ" placeholder="Cerca per nome…" autocomplete="off" style="margin-top:8px">' +
      '<div class="pick-list" id="pickList">' + listHtml() + '</div>'
    );
    var inp = $('#pickQ');
    if (inp) {
      inp.focus();
      inp.addEventListener('input', function () {
        q = inp.value.toLowerCase().trim();
        $('#pickList').innerHTML = listHtml();
      });
    }
  }

  /* ===================== navigazione ===================== */
  var NAV = [
    { id: 'admin', label: 'Amministrazione' },
    { id: 'atleti', label: 'Atleti' },
    { id: 'calendario', label: 'Calendario' },
    { id: 'comunicazioni', label: 'Comunicazioni' },
    { id: 'gruppi', label: 'Gruppi' },
    { id: 'inbox', label: 'Inbox' },
    { id: 'schemi', label: 'Schemi' },
    { id: 'alimenti', label: 'Alimenti' },
    { id: 'ricette', label: 'Ricette' },
    { id: 'evidenze', label: 'Evidenze' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'integrazioni', label: 'Integrazioni' },
    { id: 'assistenza', label: 'Assistenza' }
  ];

  var NAV_PRIMARY = {
    admin: ['admin', 'atleti', 'inbox', 'calendario'],
    coach: ['atleti', 'calendario', 'inbox', 'gruppi'],
    nutrizionista: ['atleti', 'schemi', 'inbox', 'ricette'],
    nutricoach: ['atleti', 'calendario', 'schemi', 'inbox']
  };
  var NAV_LIBRARY = ['schemi', 'alimenti', 'ricette', 'evidenze'];

  function navForRole() {
    var primary = NAV_PRIMARY[ROLE] || [];
    var items = NAV.filter(function (item) { return item.id !== 'admin' || isAdmin(); });
    return primary.map(function (id) { return items.find(function (item) { return item.id === id; }); })
      .concat(items.filter(function (item) { return primary.indexOf(item.id) < 0; }));
  }

  function navSections(items) {
    var priority = NAV_PRIMARY[ROLE] || [];
    var rest = items.filter(function (item) { return priority.indexOf(item.id) < 0; });
    function inGroup(ids) {
      return rest.filter(function (item) { return ids.indexOf(item.id) >= 0; });
    }
    return [
      { label: 'Priorità', items: items.filter(function (item) { return priority.indexOf(item.id) >= 0; }) },
      { label: 'Libreria', items: inGroup(NAV_LIBRARY) },
      { label: 'Coordinamento', items: inGroup(['calendario', 'gruppi', 'comunicazioni']) },
      { label: 'Sistema', items: inGroup(['assistenza', 'analytics', 'integrazioni', 'admin']) }
    ].filter(function (group) { return group.items.length; });
  }

  /* Icone delle voci di navigazione: tracciati SVG in linea, così restano
     nitidi su ogni schermo e seguono il colore del testo (currentColor). */
  var NAV_ICONS = {
    atleti: '<circle cx="9" cy="7" r="4"/><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    gruppi: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    inbox: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M22 6l-10 7L2 6"/>',
    schemi: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/>',
    alimenti: '<circle cx="12" cy="13" r="8"/><path d="M12 5V3M12 5c2-2 4-1 5-3"/>',
    ricette: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    evidenze: '<circle cx="11" cy="11" r="6"/><path d="m21 21-4.5-4.5"/>',
    analytics: '<path d="M3 20h18"/><path d="M7 20v-6M12 20V9M17 20v-9"/>',
    calendario: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 11h18"/><path d="M8 15h3v3H8z"/>',
    comunicazioni: '<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M22 6l-10 7L2 6"/>',
    integrazioni: '<path d="M9 3v6M15 3v6"/><rect x="6" y="9" width="12" height="6" rx="2"/><path d="M9 15v6M15 15v6"/>',
    admin: '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3z"/>',
    assistenza: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.5 1.5c0 1.5-2 2-2 3.5"/><circle cx="12" cy="17.2" r=".8"/>',
    more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
  };

  function navIcon(id) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      (NAV_ICONS[id] || '') + '</svg>';
  }

  function renderNav() {
    var items = navForRole();
    var active = (UI.view === 'atleta') ? 'atleti' : UI.view;
    var unread = S ? S.athletes.reduce(function (total, a) {
      return total + (a.notes || []).filter(function (n) { return n.author === 'atleta' && !n.readAt && !n._deleted; }).length;
    }, 0) : 0;
    var counts = {
      admin: '',
      atleti: S ? S.athletes.length : 0,
      gruppi: S ? (S.groups || []).length : 0,
      ricette: S ? (S.recipes || []).length : 0,
      analytics: '',
      inbox: unread,
      schemi: S ? S.schemes.length : 0,
      alimenti: S ? S.foods.length : 0,
      evidenze: S ? (S.savedStudies || []).length : 0,
      calendario: S && S.calendar && Array.isArray(S.calendar.events) ? S.calendar.events.length : 0,
      comunicazioni: S && S.comms && Array.isArray(S.comms.items) ? S.comms.items.length : 0,
      integrazioni: ''
    };
    function navButton(n) {
      var countLabel = counts[n.id] > 0
        ? (n.id === 'inbox'
          ? ', ' + counts[n.id] + (counts[n.id] === 1 ? ' messaggio da leggere' : ' messaggi da leggere')
          : ', ' + counts[n.id] + ' elementi')
        : '';
      return '<button data-nav="' + n.id + '" title="' + n.label + '" class="' + (active === n.id ? 'on' : '') + '"' +
        ' aria-label="' + esc(n.label + countLabel) + '"' +
        (active === n.id ? ' aria-current="page"' : '') + '>' + navIcon(n.id) + '<span>' + n.label + '</span>' +
        (counts[n.id] > 0 ? '<em aria-hidden="true">' + counts[n.id] + '</em>' : '') + '</button>';
    }
    /* Il conteggio non lette si annuncia ai lettori di schermo quando cambia,
       senza rileggere tutta la barra a ogni giro. */
    var unreadLive = document.getElementById('navUnreadLive');
    if (unreadLive) {
      var unreadText = unread > 0
        ? unread + (unread === 1 ? ' messaggio da leggere in Posta' : ' messaggi da leggere in Posta')
        : 'Nessun messaggio da leggere in Posta';
      if (NAV_UNREAD_SEEN === null) {
        NAV_UNREAD_SEEN = unreadText;
      } else if (NAV_UNREAD_SEEN !== unreadText) {
        NAV_UNREAD_SEEN = unreadText;
        unreadLive.textContent = unreadText;
      }
    }
    $('#nav').innerHTML = navSections(items).map(function (group) {
      return '<div class="staff-nav-group" role="group" aria-label="' + group.label + '">' +
        '<div class="staff-nav-caption" aria-hidden="true">' + group.label + '</div>' +
        group.items.map(navButton).join('') + '</div>';
    }).join('');
    /* Sul telefono la barra in basso resta a cinque voci: le altre stanno in
       "Altro", come nelle app native. */
    var bottomItems = items.slice(0, NAV_PRIMARY[ROLE].length);
    var shortLabel = { admin: 'Admin', analytics: 'Dati' };
    var moreActive = bottomItems.every(function (n) { return n.id !== active; });
    $('#bottomnav').innerHTML = bottomItems.map(function (n) {
      return '<button data-nav="' + n.id + '" class="' + (active === n.id ? 'on' : '') + '"' + (active === n.id ? ' aria-current="page"' : '') + '">' +
        navIcon(n.id) + '<span>' + (shortLabel[n.id] || n.label) + '</span></button>';
    }).join('') + '<button data-act="moreMenu" aria-haspopup="dialog" class="' + (moreActive ? 'on' : '') + '">' + navIcon('more') + '<span>Altro</span></button>';
  }

  function render() {
    document.body.setAttribute('data-role', ROLE || 'none');
    var shell = document.querySelector('.app');
    var side = document.querySelector('.side');
    var bn = document.getElementById('bottomnav');
    var staff = isStaff();
    if (side) side.style.display = staff ? '' : 'none';
    if (bn) bn.style.display = staff ? '' : 'none';
    /* I canali di notifica sono del coach e dell’atleta: agli altri il comando
       non compare, così non si modificano le impostazioni di un altro. */
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="x-channels"]'), function (button) {
      button.style.display = canChannels() ? '' : 'none';
    });
    var backupBtn = document.getElementById('backupBtn');
    if (backupBtn) backupBtn.style.display = can('backup:export') ? '' : 'none';
    if (shell) shell.style.gridTemplateColumns = staff ? '' : '1fr';
    if (window.FCTheme && S && S.settings && S.settings.theme) window.FCTheme.setPalette(S.settings.theme);

    ['login', 'consenso', 'atleti', 'atleta', 'inbox', 'evidenze', 'schemi', 'alimenti', 'gruppi', 'ricette', 'calendario', 'comunicazioni', 'integrazioni', 'analytics', 'admin', 'assistenza', 'mio'].forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.classList.remove('on');
    });

    if (!ROLE) { show('login'); return; }
    /* L'atleta ha una sua interfaccia, costruita in extras.js: schede, box e
       navigazione propria. Se non è disponibile si resta sulla scheda storica. */
    if (ROLE === 'atleta') {
      if (window.FCAthlete && window.FCAthlete.render) {
        show('mio');
        window.FCAthlete.render(ME, S);
      } else {
        show('mio');
        renderMio();
      }
      return;
    }

    renderNav();
    if (UI.view === 'admin' && isAdmin()) {
      show('admin');
      renderAdmin();
      if (!ADMIN_DATA.overview && !ADMIN_DATA.loading) adminLoad('panoramica');
    }
    else if (UI.view === 'schemi') {
      show('schemi');
      renderSchemi();
      // Chi non scrive la nutrizione la legge con la spiegazione, non con un 403.
      var noteSchemi = $('#view-schemi');
      if (noteSchemi && !can('plans:write')) noteSchemi.insertAdjacentHTML('afterbegin', readOnlyNote('plans:write', 'Gli schemi li modifica il nutrizionista: qui li puoi leggere.'));
    }
    else if (UI.view === 'alimenti') {
      show('alimenti');
      renderAlimenti();
      var noteAlimenti = $('#view-alimenti');
      if (noteAlimenti && !can('foods:write')) noteAlimenti.insertAdjacentHTML('afterbegin', readOnlyNote('foods:write', 'La libreria la modifica il nutrizionista: qui la puoi leggere.'));
    }
    else if (UI.view === 'ricette') {
      show('ricette');
      if (window.FCStaffRecipes && window.FCStaffRecipes.render) window.FCStaffRecipes.render($('#view-ricette'));
      else renderRicette();
      var noteRicette = $('#view-ricette');
      if (noteRicette && !can('recipes:write')) noteRicette.insertAdjacentHTML('afterbegin', readOnlyNote('recipes:write', 'Le ricette le modifica il nutrizionista: qui le puoi leggere.'));
    }
    else if (UI.view === 'calendario') {
      show('calendario');
      if (window.FCCalendarView) window.FCCalendarView.render($('#view-calendario'));
    }
    else if (UI.view === 'comunicazioni') {
      show('comunicazioni');
      if (window.FCCommsView) window.FCCommsView.render($('#view-comunicazioni'));
    }
    else if (UI.view === 'integrazioni') {
      show('integrazioni');
      if (window.FCConnections) window.FCConnections.staffPane($('#view-integrazioni'));
    }
    else if (UI.view === 'inbox') { show('inbox'); renderInbox(); }
    else if (UI.view === 'evidenze') { show('evidenze'); renderEvidence(); }
    else if (UI.view === 'gruppi') { show('gruppi'); renderGruppi(); }
    else if (UI.view === 'analytics') { show('analytics'); renderAnalytics(); }
    else if (UI.view === 'assistenza') { show('assistenza'); renderAssistenza(); }
    else if (UI.view === 'atleta' && athlete()) { show('atleta'); renderAthletePage(); }
    else { UI.view = 'atleti'; show('atleti'); renderDashboard(); }
    syncNotifBatch();
  }


  /* ===================== vista: assistenza ===================== */
  function renderAssistenza() {
    var host = $('#view-assistenza');
    if (!host) return;
    host.innerHTML = '<div class="page-head"><div><h1>Assistenza</h1>' +
      '<p class="hint">FAQ, contatti e richieste di assistenza dell’installazione.</p></div></div>' +
      (window.FCSupport ? window.FCSupport.staffScreen() : '<div class="empty-box">Centro assistenza non disponibile.</div>');
  }

  /* ===================== vista: elenco atleti ===================== */
  function renderDashboard() {
    var host = $('#view-atleti');
    var q = (UI.search || '').toLowerCase().trim();
    var list = S.athletes.filter(function (a) {
      return !q || a.name.toLowerCase().indexOf(q) >= 0;
    });
    var today = todayStr();
    var todayIdx = (new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7;

    var plannedToday = S.athletes.filter(function (a) { return !!schemeById(a.week[todayIdx]); }).length;
    var awaiting = S.athletes.reduce(function (total, a) {
      return total + (a.notes || []).filter(function (n) {
        return n.author === 'atleta' && !n.readAt && !n._deleted;
      }).length + (a.planRequests || []).filter(function (r) {
        return r && !r._deleted && r.status !== 'resolved' && r.status !== 'closed';
      }).length;
    }, 0);

    var cards = list.map(function (a) {
      var sc = a.week[todayIdx] ? schemeById(a.week[todayIdx]) : null;
      var msgs = (a.notes || []).filter(function (n) { return n.author === 'atleta' && !n._deleted; });
      var lastMsg = msgs.length ? msgs[msgs.length - 1].date : null;
      var wk = a.week.filter(Boolean).length;

      return '<button class="ath-card" data-athlete="' + esc(a.id) + '">' +
        '<div class="top">' +
          '<span class="avatar">' + esc(initials(a.name)) + '</span>' +
          '<div class="grow">' +
            '<div class="nm">' + esc(a.name) + '</div>' +
            '<div class="mt">' + (a.weight ? a.weight + ' kg' : 'peso —') + (age(a) ? ' · ' + age(a) + ' anni' : '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="row between">' +
          '<span class="chip' + (sc ? ' ok' : '') + '"><i class="dot"' + (sc ? ' data-load="' + esc(sc.load) + '"' : '') + '></i>' + (sc ? LOADS[sc.load].label : 'libero') + '</span>' +
          '<span class="kcal">' + (sc ? r0(dayTarget(a, sc)) : '—') + ' <small>kcal</small></span>' +
        '</div>' +
        '<div class="foot">' +
          '<span class="mt">' + wk + '/7 giorni pianificati</span>' +
          (lastMsg ? '<span class="chip warn">msg ' + esc(lastMsg.slice(5)) + '</span>' : '') +
          ((a.planRequests || []).some(function (r) { return r.status === 'open'; }) ? '<span class="chip warn">Richiesta sul piano</span>' : '') +
        '</div>' +
      '</button>';
    }).join('');
    var roster = '<div class="ath-grid">' + (cards ||
      '<div class="empty-box">' + (q ? 'Nessun atleta corrisponde alla ricerca.' : 'Non ci sono ancora atleti. Inizia con un invito.') + '</div>') + '</div>';

    host.innerHTML =
      '<div class="page-head">' +
        '<div><h1>Atleti</h1></div>' +
        '<div class="head-tools">' +
          storageChip() +
          ((ROLE === 'coach' || ROLE === 'admin')
            ? '<button class="btn" data-act="exportAthletes">Esporta CSV</button>' : '') +
          /* Lo staff invita: il link crea l'atleta e il suo accesso, così
             nessuno consegna una password a voce. */
          '<button class="btn primary" data-act="x-invite-new">Invita atleta</button>' +
          (can('athletes:write') ? '<button class="btn" data-act="newAthlete">Crea senza accesso</button>' : '') +
        '</div>' +
      '</div>' +
      '<section class="workspace-metrics" aria-label="Riepilogo atleti">' +
        workspaceMetric('In gestione', S.athletes.length, true) +
        workspaceMetric('Con piano oggi', plannedToday, true) +
        '<button type="button" class="workspace-metric" data-nav="inbox"><span>Da rispondere in Inbox</span><b data-metric-number>' + awaiting + '</b></button>' +
      '</section>' +
      '<div class="workspace-toolbar"><div><h2>Elenco atleti</h2><p class="hint">' + list.length + ' di ' + S.athletes.length + '</p></div>' +
        '<input type="search" class="input" id="athSearch" aria-label="Cerca atleta" placeholder="Cerca atleta" value="' + esc(UI.search) + '"></div>' +
      roster;
  }

  function workspaceMetric(label, content, numeric) {
    return '<div class="workspace-metric"><span>' + esc(label) + '</span><b' +
      (numeric ? ' data-metric-number' : '') + '>' + esc(content) + '</b></div>';
  }

  function reviewKey(row) { return row.athleteId + '|' + row.date; }

  /* Icona del pasto (mockup Revisioni, UIX-04): la stessa forma per ogni riga
     del confronto; i pasti fuori elenco restano senza icona. */
  var MEAL_ICONS = {
    colazione: '<path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z"/><path d="M16 9h2a2 2 0 0 1 0 4h-2M3 21h16"/>',
    pranzo: '<path d="M7 3v8M5 3v4a2 2 0 0 0 4 0V3M7 11v10M17 3v18M17 3a3 3 0 0 0-3 3v5h3"/>',
    cena: '<path d="M12 3a9 9 0 0 1 0 18"/><path d="M12 3v18M9 7h6"/>',
    spuntino: '<path d="M4 12c0-5 3.5-8 8-8 3 0 5 2 5 5 0 5-4 10-9 10a4 4 0 0 1-4-4z"/><path d="M5 9c2 2 4 3 7 3"/>'
  };
  function mealKind(name) {
    var text = String(name || '').toLowerCase();
    if (text.indexOf('colazione') >= 0) return 'colazione';
    if (text.indexOf('pranzo') >= 0) return 'pranzo';
    if (text.indexOf('cena') >= 0) return 'cena';
    if (text.indexOf('spuntino') >= 0 || text.indexOf('merenda') >= 0) return 'spuntino';
    if (text.indexOf('attività') >= 0 || text.indexOf('attivita') >= 0) return 'spuntino';
    return '';
  }
  function mealIcon(name) {
    var kind = mealKind(name);
    return kind ? '<svg class="icon review-meal-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + MEAL_ICONS[kind] + '</svg>' : '';
  }

  function reviewPlan(person, item, label) {
    var scheme = schemeById(item.schemeId);
    var day = scheme && computeDay(person, scheme);
    function cells(n) {
      return [n.kcal, n.c, n.p, n.fat].map(function (value) { return '<td>' + r0(value) + '</td>'; }).join('');
    }
    var meals = day ? '<dd><table class="review-meals" aria-label="' + label +
      '"><thead><tr><th scope="col">Pasto</th><th scope="col">kcal</th><th scope="col">Carb. (g)</th><th scope="col">Prot. (g)</th><th scope="col">Grassi (g)</th></tr></thead><tbody>' +
      day.meals.map(function (meal) {
        var macros = meal.items.reduce(function (sum, line) { addN(sum, line); return sum; }, zeroN());
        return '<tr><th scope="row">' + mealIcon(meal.name) + esc(meal.name) + '</th>' + cells(macros) + '</tr>';
      }).join('') + '</tbody><tfoot><tr><th scope="row">Totale</th>' + cells(day.tot) + '</tr></tfoot></table></dd>' : '';
    return '<dt>' + label + '</dt><dd>' + esc(LOADS[item.load] ? LOADS[item.load].label : item.load) +
      '</dd><dd>' + esc(scheme ? scheme.name + ' · ' + r0(dayTarget(person, scheme)) + ' kcal' : 'Giorno senza schema') + '</dd>' + meals;
  }

  function nutritionReviewPanel() {
    var rows = (S.nutritionReviews || []).filter(function (row) {
      return row.date >= todayStr() && athleteById(row.athleteId);
    }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (!rows.length) return '';
    var status = { pending: 'Da rivedere', reviewing: 'In revisione', approved: 'Approvate' };
    var selected = rows.find(function (row) { return reviewKey(row) === UI.nutritionReview; }) ||
      rows.find(function (row) { return row.status !== 'approved'; }) || rows[0];
    status.approved = 'Approvato';
    var items = rows.map(function (row) {
      return '<button type="button" class="review-queue-item" data-nutrition-review="' + esc(reviewKey(row)) +
        '" aria-pressed="' + (row === selected) + '"><strong>' + esc(athleteById(row.athleteId).name) +
        '</strong><span>' + esc(row.date) + ' · ' + status[row.status] + '</span></button>';
    }).join('');
    var detail = '';
    if (selected) {
      var person = athleteById(selected.athleteId);
      var proposed = selected.status === 'approved' ? { schemeId: selected.schemeId, load: selected.proposed.load } : selected.proposed;
      var compare = '<div>' + reviewPlan(person, selected.before, 'Piano precedente') +
        '</div><div data-review-preview aria-live="polite">' + reviewPlan(person, proposed, 'Nuovo piano') + '</div>';
      var editable = can('plans:write') && selected.date >= todayStr();
      var buttons = '';
      if (editable && selected.status === 'pending') {
        buttons = '<button type="button" class="btn primary" data-review-action="take">Prendi in carico</button>';
      } else if (editable && selected.status === 'reviewing' && selected.by === (ME.staffId || ROLE)) {
        buttons = '<div class="review-approval"><label class="field"><span>Schema da approvare</span><select id="revisionScheme" class="input" data-review-athlete="' +
          esc(person.id) + '" data-review-load="' + esc(proposed.load) + '">' +
          '<option value="">Scegli uno schema</option>' + S.schemes.map(function (sc) {
            return '<option value="' + esc(sc.id) + '"' + (sc.id === proposed.schemeId ? ' selected' : '') + '>' + esc(sc.name) + '</option>';
          }).join('') + '</select></label>' +
          '<label class="field"><span>Nota per l’atleta</span><textarea id="revisionNote" class="input" maxlength="500"></textarea></label>' +
          '<button type="button" class="btn primary" data-review-action="approve">Approva revisione</button></div>';
      }
      detail = '<article class="card review-detail"><header class="review-person"><span class="avatar" aria-hidden="true">' +
        esc(initials(person.name)) + '</span><h3>' + esc(person.name) + '</h3><time datetime="' + esc(selected.date) + '">' +
        esc(window.FCX.dateLabel(selected.date)) + '</time></header>' +
        '<ol class="review-steps">' + Object.keys(status).map(function (key) {
          return '<li' + (key === selected.status ? ' aria-current="step"' : '') + '>' + status[key] + '</li>';
        }).join('') + '</ol><dl class="review-compare">' + compare + '</dl>' +
        (selected.note ? '<p>' + esc(selected.note) + '</p>' : '') + buttons + '</article>';
    }
    return '<section class="review-board" aria-labelledby="review-board-title">' +
      '<h2 id="review-board-title">Revisioni del piano</h2>' +
      '<div class="review-board-grid"><div class="card review-queue">' +
      (items || '<p class="empty-box">Nessuna revisione da mostrare.</p>') + '</div>' + detail + '</div></section>';
  }

  function transitionNutritionReview(button) {
    var rows = S.nutritionReviews || [];
    var selected = $('.review-queue [data-nutrition-review][aria-pressed="true"]');
    var row = selected && rows.find(function (item) { return reviewKey(item) === selected.getAttribute('data-nutrition-review'); });
    if (!row || button.disabled) return;
    var action = button.getAttribute('data-review-action');
    var scheme = $('#revisionScheme');
    if (action === 'approve' && (!scheme || !scheme.value)) { toast('Scegli lo schema da approvare', true); return; }
    button.disabled = true;
    api('POST', '/api/coaching/nutrition-revision', {
      athleteId: row.athleteId, date: row.date, version: row.version, action: action,
      schemeId: scheme ? scheme.value : '', note: $('#revisionNote') ? $('#revisionNote').value : ''
    }).then(function (response) {
      S.nutritionReviews = (S.nutritionReviews || []).map(function (item) {
        return reviewKey(item) === reviewKey(response.review) ? response.review : item;
      });
      UI.nutritionReview = reviewKey(response.review);
      if (UI.view === 'inbox') {
        renderInbox();
        var title = $('#review-board-title');
        if (title) { title.tabIndex = -1; title.focus(); }
      }
      toast(action === 'approve' ? 'Piano del giorno approvato' : 'Revisione presa in carico');
    }).catch(function (error) {
      button.disabled = false;
      toast(error.message, true);
    });
  }

  function nutritionInboxUpdates() {
    if (!ME || !ME.staffId || (ROLE !== 'nutrizionista' && ROLE !== 'nutricoach')) return '';
    var days = DAYS_FULL.map(function (day) { return day.toLocaleLowerCase('it-IT'); });
    var used = new Set();
    var cutoff = Date.now() - 7 * 86400000;
    var items = (S.notifications || []).filter(function (row) {
      return row && row.kind === 'nutrition-load' && row.to === ME.staffId && row.created >= cutoff;
    }).sort(function (a, b) { return b.created - a.created; }).map(function (row) {
      var meta = row.meta || {};
      var person = athleteById(meta.athleteId);
      var day = Number.isInteger(meta.dayIndex) ? meta.dayIndex : days.indexOf(meta.day);
      if (!person || day < 0 || day >= days.length) return '';
      var key = person.id + '|' + day;
      if (used.has(key)) return '';
      used.add(key);
      return '<article class="card inbox-item"><div class="card-head"><b>' + esc(DAYS_FULL[day]) + '</b>' +
        '<button type="button" class="btn sm" data-plan-day="' + day + '" data-plan-person="' + esc(person.id) + '">Rivedi il piano</button></div>' +
        '<p class="inbox-text">' + esc(row.text) + '</p></article>';
    }).filter(Boolean).join('');
    return items ? '<section class="training-updates" aria-label="Cambi di carico recenti"><h2>Cambi di carico recenti</h2><div class="inbox-items">' + items + '</div></section>' : '';
  }

  /* ===================== inbox coach ===================== */
  function checkinDetails(item, includeWeight) {
    var details = [];
    if (includeWeight && item.weight) details.push(item.weight + ' kg');
    if (item.energy != null) details.push('energia ' + item.energy + '/5');
    if (item.sleepHours != null) details.push('sonno ' + num1(item.sleepHours) + ' h');
    if (item.restingHr != null) details.push('FC riposo ' + item.restingHr);
    if (item.hrv != null) details.push('HRV ' + item.hrv);
    if (item.soreness != null) details.push('dolori ' + item.soreness + '/5');
    if (item.adherence) details.push('aderenza ' + ({ low: 'bassa', medium: 'media', high: 'alta' }[item.adherence] || item.adherence));
    return details.join(' · ');
  }

  function renderInbox() {
    var host = $('#view-inbox');
    var entries = [];
    S.athletes.forEach(function (a) {
      (a.notes || []).forEach(function (n) {
        if (n.author === 'atleta' && !n._deleted) entries.push({ athlete: a, item: n, kind: 'Messaggio' });
      });
      (a.log || []).forEach(function (l) {
        if (l.author === 'atleta' && (l.note || l.weight || l.energy != null || l.sleepHours != null || l.adherence)) {
          entries.push({ athlete: a, item: l, kind: 'Check-in' });
        }
      });
      /* Le richieste sul piano vivono nella scheda atleta (Coaching): qui
         entrano nella stessa coda, così il coach le vede senza aprire ogni
         scheda. Solo quelle non ancora gestite contano come «da rispondere»;
         «Apri scheda» porta alla scheda, dove rispondi e prendi in carico. */
      (a.planRequests || []).forEach(function (r) {
        if (r && !r._deleted) entries.push({ athlete: a, item: r, kind: 'Richiesta sul piano', request: true });
      });
    });
    function requestDone(r) { return r.status === 'resolved' || r.status === 'closed'; }
    function needsReply(entry) {
      if (entry.kind === 'Messaggio') return !entry.item.readAt;
      if (entry.request) return !requestDone(entry.item);
      return entry.item.date === todayStr();
    }
    function sortKey(entry) {
      return String(entry.item.date || entry.item.createdAt || '');
    }
    entries.sort(function (x, y) {
      var nx = needsReply(x) ? 0 : 1;
      var ny = needsReply(y) ? 0 : 1;
      if (nx !== ny) return nx - ny;
      return sortKey(y).localeCompare(sortKey(x));
    });
    var unread = entries.filter(function (entry) { return entry.kind === 'Messaggio' && !entry.item.readAt; }).length;
    var openRequests = entries.filter(function (entry) { return entry.request && !requestDone(entry.item); }).length;
    var todayCheckins = entries.filter(function (entry) { return entry.kind === 'Check-in' && entry.item.date === todayStr(); }).length;
    var pending = UI.inboxFilter === 'pending';
    var visibleEntries = pending ? entries.filter(needsReply) : entries;
    var cards = visibleEntries.map(function (entry) {
      var item = entry.item;
      var isMessage = entry.kind === 'Messaggio';
      var isRequest = !!entry.request;
      var openKey = entry.athlete.id + '|' + item.id;
      var text = isMessage ? item.text : (isRequest ? (item.note || 'Richiesta sul piano') : (item.note || 'Check-in inviato'));
      var details = '';
      if (isRequest) {
        details = [item.date || '', item.reason ? (window.FCCoachingBook && FCCoachingBook.REASONS && FCCoachingBook.REASONS[item.reason]) || item.reason : ''].filter(Boolean).join(' · ');
      } else if (!isMessage) {
        details = checkinDetails(item, true);
      }
      var reply = needsReply(entry);
      return '<article class="card inbox-item' + (reply ? ' unread' : '') + '">' +
        '<div class="card-head"><div class="row"><span class="avatar">' + esc(initials(entry.athlete.name)) + '</span>' +
          '<div><b>' + esc(entry.athlete.name) + '</b><div class="hint inbox-meta">' + esc(entry.kind) + ' · ' + esc(item.date || '') + (isRequest && item.takenBy ? ' · presa in carico da ' + esc(item.takenBy) : '') + '</div></div></div>' +
          '<button class="btn sm" data-inbox-open="' + esc(openKey) + '">' + (isRequest ? 'Apri richiesta' : 'Apri scheda') + '</button></div>' +
        (text ? '<p class="inbox-text">' + esc(isRequest && text.length > 180 ? text.slice(0, 180) + '…' : text) + '</p>' : '') +
        (details ? '<div class="chip">' + esc(details) + '</div>' : '') +
        (isMessage && !item.readAt ? '<button class="btn ghost sm" data-inbox-read="' + esc(openKey) + '">Segna come gestito</button>' : '') +
      '</article>';
    }).join('') || '<div class="empty-box">' + (pending ? 'Non ci sono elementi da gestire.' : 'Nessun messaggio, check-in o richiesta ricevuto.') + '</div>';
    var toReply = unread + openRequests;
    var inboxMetrics = '<section class="workspace-metrics" aria-label="Riepilogo inbox">' +
        workspaceMetric('Da rispondere', toReply, true) +
        workspaceMetric('Richieste aperte', openRequests, true) +
        workspaceMetric('Check-in oggi', todayCheckins, true) +
      '</section>';
    var activity = nutritionInboxUpdates() + (window.FCProductView ? FCProductView.attention(S) : '') +
      '<div class="workspace-toolbar"><h2>Attività degli atleti</h2><div class="workspace-filter" role="group" aria-label="Filtra inbox">' +
        '<button type="button" class="btn sm" data-act="inboxAll" aria-pressed="' + !pending + '">Tutte</button>' +
        '<button type="button" class="btn sm" data-act="inboxPending" aria-pressed="' + pending + '">Da gestire</button>' +
      '</div></div><div class="inbox-items">' + cards + '</div>';
    host.innerHTML = '<div class="page-head"><div><h1>Inbox</h1></div><button class="btn" data-nav="atleti">Vai agli atleti</button></div>' +
      inboxMetrics + nutritionReviewPanel() + activity;
  }

  /* ===================== letteratura scientifica ===================== */
  /* Un'evidenza salvata si lega a uno schema, un alimento, una ricetta, un
     protocollo gara o una nota sull'andamento: dal contesto decisionale la si
     ritrova, e qui si vede a cosa è legata. La logica pura sta in evidence.js
     (`FCEvidence`). */
  function evidenceItemHtml(study, kind, targetId) {
    var book = window.FCEvidence;
    if (!book || !study) return '';
    var key = book.studyId(study);
    var meta = [study.year, study.journal].filter(Boolean).map(esc).join(' · ');
    var href = safeHref(book.pubmedUrl(study) || study.url);
    return '<div class="saved-study"><div class="grow"><b style="overflow-wrap:anywhere">' +
        esc(study.title || 'Titolo non disponibile') + '</b>' +
        '<div class="hint" style="margin:0">' + (meta ? meta + ' · ' : '') + 'PMID ' + esc(study.pmid || '—') + '</div></div>' +
      '<div class="row" style="gap:6px;flex-wrap:wrap">' +
        (href !== '#' ? '<a class="btn ghost sm" href="' + href + '" target="_blank" rel="noopener noreferrer">Apri</a>' : '') +
        (kind ? '<button class="btn ghost danger sm" data-evidence-unlink="' + esc(kind + '|' + targetId + '|' + key) + '" aria-label="Togli evidenza dal contesto">Togli</button>' : '') +
      '</div></div>';
  }

  function evidenceBody(kind, targetId) {
    var book = window.FCEvidence;
    if (!book || !S) return '';
    var linked = book.linkedStudies(S, kind, targetId);
    var saved = S.savedStudies || [];
    var linkedKeys = {};
    linked.studies.forEach(function (study) { linkedKeys[book.studyId(study)] = true; });
    var rows = linked.studies.map(function (study) {
      return evidenceItemHtml(study, kind, targetId);
    }).join('');
    var choices = saved.filter(function (study) { return !linkedKeys[book.studyId(study)]; });
    var pick = '';
    if (choices.length) {
      pick = '<label class="field" style="margin:8px 0 0"><span>Collega un’evidenza salvata</span>' +
        '<select class="input" data-evidence-pick="' + esc(kind + '|' + targetId) + '">' +
          '<option value="">— scegli un articolo dalla libreria Evidenze —</option>' +
          choices.map(function (study) {
            return '<option value="' + esc(book.studyId(study)) + '">' +
              esc(String(study.title || 'Titolo non disponibile').slice(0, 90)) +
              (study.year ? ' · ' + esc(study.year) : '') + ' · PMID ' + esc(study.pmid || '') + '</option>';
          }).join('') +
        '</select></label>';
    } else if (!saved.length) {
      pick = '<p class="hint" style="margin:6px 0 0">Nessuna evidenza salvata: cerca un articolo qui in Evidenze e salvalo in libreria.</p>';
    } else if (linked.total > linked.studies.length) {
      pick = '<p class="hint" style="margin:6px 0 0">Altre ' + (linked.total - linked.studies.length) + ' evidenze collegate non sono mostrate qui.</p>';
    }
    return (rows || '<p class="hint" style="margin:4px 0 0">Nessuna evidenza collegata a questo contesto.</p>') + pick;
  }

  function evidenceBlock(kind, targetId, note, options) {
    if (!window.FCEvidence || !S || !isStaff()) return '';
    var o = options || {};
    var key = kind + '|' + targetId;
    var body = '<div data-evidence-body="' + esc(key) + '">' + evidenceBody(kind, targetId) + '</div>';
    if (o.details) {
      var total = window.FCEvidence.linkedStudies(S, kind, targetId).total;
      return '<details class="evidence-card" data-evidence-box="' + esc(key) + '" style="margin-top:6px">' +
        '<summary class="hint" style="cursor:pointer">Evidenze collegate (<span data-evidence-count="' + esc(key) + '">' + total + '</span>)</summary>' +
        (note ? '<p class="hint" style="margin:4px 0 0">' + esc(note) + '</p>' : '') + body + '</details>';
    }
    if (o.flat) {
      return '<div class="evidence-card" data-evidence-box="' + esc(key) + '" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)">' +
        '<div class="row between wrap" style="gap:8px"><b>Evidenze collegate</b><span class="hint" style="margin:0">PubMed</span></div>' +
        (note ? '<p class="hint" style="margin:4px 0 0">' + esc(note) + '</p>' : '') + body + '</div>';
    }
    return '<div class="card evidence-card" data-evidence-box="' + esc(key) + '">' +
      '<div class="card-head"><h2>Evidenze collegate</h2><span class="chip">PubMed</span></div>' +
      (note ? '<p class="hint" style="margin:0 0 4px">' + esc(note) + '</p>' : '') + body + '</div>';
  }

  function refreshEvidenceBox(kind, targetId) {
    var book = window.FCEvidence;
    if (!book) return;
    var key = kind + '|' + targetId;
    $$('[data-evidence-body]').forEach(function (node) {
      if (node.getAttribute('data-evidence-body') === key) node.innerHTML = evidenceBody(kind, targetId);
    });
    $$('[data-evidence-count]').forEach(function (node) {
      if (node.getAttribute('data-evidence-count') === key) node.textContent = String(book.linkedStudies(S, kind, targetId).total);
    });
  }

  /* Collega o toglie un'evidenza al contesto: lo stato cambia subito e il
     riquadro aperto si ridisegna (anche nel dialogo dell'alimento) senza
     rifare la pagina; dalla libreria Evidenze si rifà l'elenco. */
  function saveEvidenceLink(kind, targetId, studyKey, linked) {
    var book = window.FCEvidence;
    if (!book || !S || !isStaff()) return;
    var study = (S.savedStudies || []).find(function (row) { return book.studyId(row) === studyKey; });
    if (!study) { toast('Evidenza non trovata', true); return; }
    var next = linked ? book.link(study, kind, targetId) : book.unlink(study, kind, targetId);
    if (!next) { toast('Collegamento non valido', true); return; }
    var at = S.savedStudies.indexOf(study);
    if (at < 0) return;
    S.savedStudies[at] = next;
    save();
    if (UI.view === 'evidenze') render();
    refreshEvidenceBox(kind, targetId);
    toast(linked ? 'Evidenza collegata' : 'Evidenza tolta dal contesto');
  }

  function renderEvidence() {
    var host = $('#view-evidenze');
    var saved = S.savedStudies || [];
    var savedIds = {};
    saved.forEach(function (item) { savedIds[item.pmid] = true; });
    var results = UI.researchResults.map(function (study, index) {
      var authors = (study.authors || []).join(', ');
      return '<article class="card research-result"><div class="row wrap between">' +
        '<span class="chip ok">PubMed · ' + esc(study.year || 'anno n/d') + '</span>' +
        '<span class="hint" style="margin:0">PMID ' + esc(study.pmid) + '</span></div>' +
        '<h2>' + esc(study.title) + '</h2>' +
        '<p class="hint">' + esc(authors) + (study.journal ? ' · ' + esc(study.journal) : '') + '</p>' +
        '<div class="row wrap"><a class="btn sm" href="' + safeHref(study.url) + '" target="_blank" rel="noopener noreferrer">Apri abstract e scheda PubMed</a>' +
        (study.doi ? '<a class="btn ghost sm" href="https://doi.org/' + encodeURIComponent(study.doi) + '" target="_blank" rel="noopener noreferrer">DOI</a>' : '') +
        (savedIds[study.pmid] ? '<span class="chip">Salvato</span>' : '<button class="btn primary sm" data-study-save="' + index + '">Salva in libreria</button>') +
        '</div></article>';
    }).join('');
    var savedHtml = saved.map(function (study, index) {
      var book = window.FCEvidence;
      var targets = book ? book.studyTargets(S, study) : [];
      var links = targets.length
        ? '<div class="row wrap" style="gap:6px;margin-top:6px">' + targets.map(function (target) {
            return '<span class="chip" style="gap:6px;max-width:100%;white-space:normal">' +
              esc(target.label) + (target.name ? ' · ' + esc(target.name) : ' · non trovato') +
              '<button class="btn ghost sm" data-evidence-unlink="' + esc(target.kind + '|' + target.targetId + '|' + (book ? book.studyId(study) : '')) + '" style="padding:0 4px;font-size:12px" aria-label="Togli il collegamento">×</button></span>';
          }).join('') + '</div>'
        : '<div class="hint" style="margin:4px 0 0">Nessun collegamento: si lega da uno schema, un alimento, una ricetta, un protocollo gara o una nota.</div>';
      return '<div class="saved-study"><div class="grow"><b style="overflow-wrap:anywhere">' + esc(study.title) + '</b>' +
        '<div class="hint">' + esc(study.year || '') + (study.journal ? ' · ' + esc(study.journal) : '') + ' · PMID ' + esc(study.pmid) + '</div>' + links + '</div>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn ghost sm" href="' + safeHref(study.url) + '" target="_blank" rel="noopener noreferrer">Apri</a>' +
        '<button class="btn ghost danger sm" data-study-remove="' + index + '" aria-label="Rimuovi studio salvato">Rimuovi</button></div></div>';
    }).join('') || '<p class="hint">Salva qui i riferimenti utili per ritrovarli nella tua libreria.</p>';
    var resultBlock = UI.researchLoading ? '<div class="empty-box">Ricerca PubMed in corso…</div>' :
      (UI.researchError ? '<div class="empty-box" style="color:var(--danger)">' + esc(UI.researchError) + '</div>' :
        (UI.researchQuery && !UI.researchResults.length ? '<div class="empty-box">Nessun risultato. Prova una query in inglese più breve, per esempio “cycling nutrition carbohydrate”.</div>' : results));

    host.innerHTML = '<div class="page-head"><div><h1>Evidenze</h1><div class="sub">Cerca articoli scientifici indicizzati in PubMed/NCBI e salva le citazioni utili alla pratica.</div></div><span class="chip">Fonte: PubMed · ricerca gratuita</span></div>' +
      '<div class="card"><form id="researchForm"><label class="field"><span>Cerca studi per argomento, sport, nutriente o popolazione</span>' +
      '<input class="input" id="researchQuery" value="' + esc(UI.researchQuery) + '" placeholder="es. cycling nutrition carbohydrate" autocomplete="off"></label>' +
      '<div class="row wrap"><button class="btn primary" type="submit">Cerca in PubMed</button>' +
      '<button class="btn sm" type="button" data-study-query="cycling nutrition carbohydrate">Ciclismo e carboidrati</button>' +
      '<button class="btn sm" type="button" data-study-query="endurance athletes protein recovery">Proteine e recupero</button>' +
      '<button class="btn sm" type="button" data-study-query="REDs athletes consensus sport nutrition">REDs / salute atleta</button>' +
      '<button class="btn sm" type="button" data-study-query="endurance exercise hydration sodium">Idratazione e sodio</button></div></form></div>' +
      '<div class="row between" style="margin:20px 0 10px"><h2>Risultati</h2><span class="hint">' + UI.researchResults.length + ' riferimenti</span></div>' + resultBlock +
      '<div class="card"><div class="card-head"><h2>Libreria salvata</h2><span class="chip">' + saved.length + '</span></div>' +
      '<p class="hint" style="margin:0 0 8px">Ogni evidenza si collega a uno schema, un alimento, una ricetta, un protocollo gara o una nota: dal contesto decisionale la ritrovi. Qui togli il collegamento quando non serve più.</p>' +
      savedHtml + '</div>' +
      '<div class="notice"><b>Uso responsabile</b><br>Gli articoli sono pubblicati da terzi. Verifica metodi, popolazione e data; la ricerca non costituisce una raccomandazione clinica. <a href="https://pubmed.ncbi.nlm.nih.gov/" target="_blank" rel="noopener noreferrer">PubMed</a> · <a href="https://www.alimentinutrizione.it/" target="_blank" rel="noopener noreferrer">CREA AlimentiNUTrizione</a>.</div>';
  }

  /* ===================== vista: scheda atleta ===================== */
  function renderAthletePage() {
    var a = athlete();
    if (!a) { UI.view = 'atleti'; render(); return; }
    var host = $('#view-atleta');
    var restoreDayFocus = host.contains(document.activeElement) &&
      document.activeElement.matches('button.day-btn[data-day]');

    /* Gli stessi tab che vede l'atleta (diario, allenamenti, ricette) accanto a
       quelli che solo il coach ha: così vede tutto e può inserire ciò che
       spetta a lui, senza scrivere al posto dell'atleta. */
    var tabs = [['piano', 'Piano'], ['gara', 'Gara'], ['diario', 'Diario'], ['ricette', 'Ricette'], ['progressi', 'Progressi'], ['radar', 'Radar'], ['fisiologia', 'Check-in e test'], ['clinica', 'Salute'], ['note', 'Messaggi'], ['profilo', 'Profilo']];
    tabs.splice(ROLE === 'nutrizionista' ? 4 : 1, 0, ['allenamenti', 'Allenamenti']);
    var noteCount = (a.notes || []).filter(function (n) { return !n._deleted && n.author === 'atleta' && !n.readAt; }).length;
    function tabButton(t) {
      var badge = (t[0] === 'note' && noteCount) ? ' <span class="chip" style="padding:0 6px">' + noteCount + '</span>' : '';
      return '<button data-tab="' + t[0] + '" class="' + (UI.tab === t[0] ? 'on' : '') + '"' +
        (UI.tab === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + badge + '</button>';
    }
    var tabHtml = tabs.map(tabButton).join('');

    var body = '';
    if (UI.tab === 'diario') body = window.FCCoachViews ? window.FCCoachViews.diary(a) : '<div class="empty-box">Diario non disponibile.</div>';
    else if (UI.tab === 'gara') body = window.FCProductView ? window.FCProductView.race(a, true) : '<div class="empty-box">Piano gara non disponibile.</div>';
    else if (UI.tab === 'allenamenti') body = window.FCCoachViews ? window.FCCoachViews.activities(a) : '<div class="empty-box">Allenamenti non disponibili.</div>';
    else if (UI.tab === 'ricette') body = window.FCRecipesView && window.FCRecipesView.staffAthletePane ? window.FCRecipesView.staffAthletePane(a) : '<div class="empty-box">Ricette non disponibili.</div>';
    else if (UI.tab === 'fisiologia' && window.FCPhysiology) body = window.FCPhysiology.coachPane(a);
    else if (UI.tab === 'radar') body = window.FCRadarView ? window.FCRadarView.coachPane(a) : '<div class="empty-box">Radar non disponibile.</div>';
    else if (UI.tab === 'clinica') body = window.FCClinic ? window.FCClinic.coachPane(a) : '<div class="empty-box">Scheda salute non disponibile.</div>';
    else if (UI.tab === 'profilo') body = profilePane(a);
    else if (UI.tab === 'note') body = notesPane(a);
    else if (UI.tab === 'progressi') body = progressPane(a);
    else body = planPane(a);

    if (UI.tab === 'piano') body += operationalCoachCard(a);
    if (window.FCCoaching && UI.tab === 'piano') body += window.FCCoaching.staffPanel(a);
    if (window.FCGovernance && UI.tab === 'piano') body += window.FCGovernance.planCards(a);
    if (window.FCNutrition && UI.tab === 'piano') body += window.FCNutrition.staffCard(a);
    /* Assistente AI: propone, la persona approva. Le chiavi e l'account
       collegato stanno **nel profilo della persona** (menu Altro → Il mio
       profilo); qui si propone per questo atleta. La memoria del coach sta
       accanto all'assistente, perché serve solo alle sue proposte. */
    if (window.FCAi && UI.tab === 'piano') body += window.FCAi.memoryCard(a);
    if (window.FCAi && UI.tab === 'piano') body += window.FCAi.proposalCard(a);
    if (window.FCCoaching && UI.tab === 'progressi') body += window.FCCoaching.confidenceCard(a);
    var tools = '<button class="btn" data-act="x-invite" data-id="' + esc(a.id) + '">Invito</button>' +
      '<button class="btn" data-act="printWeek">Stampa settimana</button>' +
      '<a class="btn ghost" href="/api/athlete/report?athleteId=' + encodeURIComponent(a.id) + '" target="_blank" rel="noopener">Report del mese</a>' +
      (can('athletes:write') ? '<button class="btn ghost danger" data-act="delAthlete">Elimina</button>' : '');
    host.innerHTML =
      '<div class="page-head">' +
        '<div class="row" style="gap:12px;align-items:flex-start">' +
          '<button class="btn ghost sm" data-nav="atleti" aria-label="Torna agli atleti" style="align-self:center">←</button>' +
          '<span class="avatar lg">' + esc(initials(a.name)) + '</span>' +
          '<div>' +
            '<h1>' + esc(a.name) + '</h1>' +
            '<div class="sub">' + (GOALS[a.goal] ? GOALS[a.goal].label : '') +
              (a.weight ? ' · ' + a.weight + ' kg' : '') +
              (age(a) ? ' · ' + age(a) + ' anni' : '') +
              ' · base ' + a.base + ' kcal</div>' +
          '</div>' +
        '</div>' +
        '<div class="head-tools">' + tools + '</div>' +
      '</div>' +
      '<div class="athlete-cols">' +
        '<nav class="athlete-cols-nav tabs" aria-label="Sezioni della scheda atleta">' + tabHtml + '</nav>' +
        '<div class="athlete-cols-body">' +
          (UI.tab === 'clinica' && !can('health:write')
            ? readOnlyNote('health:write', 'I dati di salute li modifica il nutrizionista: qui li puoi leggere.')
            : '') +
          body +
        '</div>' +
      '</div>';
    if (restoreDayFocus) {
      var selectedDay = host.querySelector('button.day-btn.on[data-day]');
      if (selectedDay) selectedDay.focus({ preventScroll: true });
    }
  }

  /* ---- scheda: piano ---- */
  function planPane(a) {
    var i = UI.day;
    var sc = a.week[i] ? schemeById(a.week[i]) : null;

    var select = '<select class="input no-print" style="max-width:300px" data-act="dayScheme" data-day="' + i + '"' +
      (can('plans:write') ? '' : ' disabled title="La dieta la decide il nutrizionista"') + '>' +
      '<option value="">— nessuno schema —</option>' +
      S.schemes.map(function (s) {
        return '<option value="' + s.id + '"' + (s.id === (a.week[i] || '') ? ' selected' : '') + '>' +
          esc(s.name) + ' · ' + LOADS[s.load].label + '</option>';
      }).join('') +
    '</select>';

    var weekCard = '<div class="card">' +
      '<div class="card-head"><h2>Settimana</h2>' +
        '<span class="hint" style="margin:0">' + a.name.split(' ')[0] + '</span>' +
      '</div>' +
      weekStrip(a) +
    '</div>';

    if (!sc) {
      return weekCard + '<div class="card">' +
        '<div class="day-head"><div><div class="section-title" style="margin:0">' + DAYS_FULL[i] + '</div><h2>Giorno libero</h2></div>' + select + '</div>' +
        '<div class="empty-box">Nessuno schema assegnato a questo giorno.<br>Assegnane uno dal menu qui sopra.</div>' +
      '</div>';
    }

    var p = computeDay(a, sc);
    var mt = macroTargets(a, p.target);
    var diff = p.tot.kcal - p.target;
    var pct = p.target > 0 ? Math.round(p.tot.kcal / p.target * 100) : 0;

    var meals = p.meals.map(function (m) {
      return '<div class="meal">' +
        '<div class="meal-head"><span class="meal-name">' + esc(m.name) + '</span>' +
          '<span class="meal-kcal">' + r0(m.kcal) + ' kcal</span></div>' +
        m.items.map(itemRowHtml).join('') +
      '</div>';
    }).join('') || '<div class="empty">Questo schema non ha ancora pasti.</div>';

    return weekCard +
      '<div class="card">' +
        '<div class="day-head">' +
          '<div><div class="section-title" style="margin:0">' + DAYS_FULL[i] + '</div>' +
            '<h2>' + esc(sc.name) + '</h2>' +
            '<div class="row wrap" style="gap:6px;margin-top:6px">' +
              '<span class="chip"><i class="dot" style="background:' + LOADS[sc.load].color + '"></i>' + LOADS[sc.load].label + '</span>' +
              '<span class="chip">grammature al ' + Math.round(p.factor * 100) + '%</span>' +
            '</div>' +
          '</div>' + select +
        '</div>' +

        '<div class="summary">' +
          '<span class="big">' + r0(p.tot.kcal) + ' kcal</span>' +
          '<span class="hint">obiettivo ' + r0(p.target) + ' · scarto ' + (diff >= 0 ? '+' : '') + r0(diff) + ' (' + (diff >= 0 ? '+' : '') + Math.round(diff / (p.target || 1) * 100) + '%)</span>' +
        '</div>' +
        '<div class="bar' + (p.tot.kcal > p.target * 1.03 ? ' over' : '') + '"><i style="width:' + clamp(pct, 0, 100) + '%"></i></div>' +

        '<div class="macros">' +
          macroBox('Proteine', p.tot.p, mt.p) +
          macroBox('Carboidrati', p.tot.c, mt.c) +
          macroBox('Grassi', p.tot.fat, mt.f) +
        '</div>' +

        (sc.rule ? '<p class="hint" style="margin-bottom:12px">Regola del giorno: ' + esc(sc.rule) + '</p>' : '') +
        meals +
        evidenceBlock('schemes', sc.id, 'Le evidenze collegate allo schema si ritrovano qui, accanto alla decisione.', { flat: true }) +
        '<div class="row wrap no-print" style="margin-top:14px;gap:8px">' +
          '<button class="btn sm" data-open-scheme="' + sc.id + '">Modifica schema</button>' +
          '<button class="btn sm" data-act="printDay">Stampa il giorno</button>' +
        '</div>' +
      '</div>';
  }

  function macroBox(label, val, target) {
    var t = target ? r0(target) : 0;
    return '<div class="macro"><span>' + label + '</span><b>' + r0(val) + ' g</b>' +
      (t ? '<div class="t">su ' + t + ' g</div>' : '') + '</div>';
  }

  function weekStrip(a) {
    return '<div class="week">' + DAYS.map(function (d, i) {
      var sc = a.week[i] ? schemeById(a.week[i]) : null;
      return '<button class="day-btn' + (i === UI.day ? ' on' : '') + (sc ? '' : ' empty') + '" data-day="' + i + '">' +
        '<span class="dow">' + d + '</span>' +
        '<span class="nm">' + (sc ? esc(sc.name) : '— libero —') + '</span>' +
        '<span class="kc">' + (sc ? r0(dayTarget(a, sc)) + ' kcal' : '&nbsp;') + '</span>' +
        '<span class="chip" style="font-size:9.5px;padding:2px 6px;align-self:flex-start"><i class="dot" style="background:' + (sc ? LOADS[sc.load].color : 'var(--line-strong)') + '"></i>' + (sc ? LOADS[sc.load].label : '') + '</span>' +
      '</button>';
    }).join('') + '</div>';
  }

  function itemRowHtml(it) {
    if (!it.food) return '';
    var alts = it.alts.length
      ? '<div class="alt-row"><span class="hint" style="margin:0">oppure</span>' + it.alts.map(function (al) {
          return '<button class="alt-btn no-print" data-swap="' + it.key + '" data-food="' + al.food.id + '" data-grams="' + al.grams + '">' +
            esc(al.food.name) + ' ' + al.grams + ' g</button>' +
            '<span class="alt-btn" style="display:none">' + esc(al.food.name) + ' ' + al.grams + ' g</span>';
        }).join('') + '</div>'
      : '';
    return '<div class="item-row">' +
      '<span class="fname">' + esc(it.food.name) + (it.ov ? '<i class="ovflag" title="personalizzato"></i>' : '') + '</span>' +
      '<input class="input num no-print" style="width:76px" type="number" min="0" step="5" data-grams="' + it.key + '" data-food="' + it.food.id + '" value="' + it.grams + '">' +
      '<span class="unit no-print">g</span>' +
      '<span class="kcal">' + r0(it.kcal) + ' kcal</span>' +
      (it.ov ? '<button class="btn ghost sm no-print" data-reset="' + it.key + '" title="torna al piano base">↺</button>' : '') +
    '</div>' + alts;
  }


  /* ---- scheda: profilo ---- */
  function field(label, control) {
    return '<label class="field"><span>' + label + '</span>' + control + '</label>';
  }

  function profilePane(a) {
    var g = GOALS[a.goal] || GOALS.performance;
    var mt = macroTargets(a, a.base);

    var goalOpts = Object.keys(GOALS).map(function (k) {
      return '<option value="' + k + '"' + (k === a.goal ? ' selected' : '') + '>' + GOALS[k].label + '</option>';
    }).join('');

    var macroBlock;
    if (a.macroMode === 'manuale') {
      macroBlock = '<div class="grid g3">' +
        field('Proteine (g)', '<input class="input num" type="number" step="5" data-ath="macroP" value="' + (a.macroP != null ? a.macroP : mt.p) + '">') +
        field('Carboidrati (g)', '<input class="input num" type="number" step="5" data-ath="macroC" value="' + (a.macroC != null ? a.macroC : mt.c) + '">') +
        field('Grassi (g)', '<input class="input num" type="number" step="5" data-ath="macroF" value="' + (a.macroF != null ? a.macroF : mt.f) + '">') +
      '</div>' +
      '<p class="hint">I grammi valgono per il giorno base; nei giorni con carico diverso l’app li scala proporzionalmente.</p>';
    } else {
      macroBlock = '<div class="macros">' +
        '<div class="macro"><span>Proteine</span><b>' + r0(mt.p) + ' g</b><div class="t">' + Math.round(g.p * 100) + '% kcal</div></div>' +
        '<div class="macro"><span>Carboidrati</span><b>' + r0(mt.c) + ' g</b><div class="t">' + Math.round(g.c * 100) + '% kcal</div></div>' +
        '<div class="macro"><span>Grassi</span><b>' + r0(mt.f) + ' g</b><div class="t">' + Math.round(g.f * 100) + '% kcal</div></div>' +
      '</div>' +
      '<p class="hint">Ripartizione legata all’obiettivo. Passa a “Manuale” se preferisci fissare i grammi.</p>';
    }

    return '<div class="card">' +
        '<div class="card-head"><h2>Dati atleta</h2></div>' +
        '<div class="grid g2">' +
          field('Nome', '<input class="input" data-ath="name" value="' + esc(a.name) + '">') +
          field('Sport praticato', '<select class="input" data-ath="primarySport">' +
            '<option value="ciclismo"' + (a.primarySport === 'ciclismo' ? ' selected' : '') + '>Ciclismo</option>' +
            '<option value="corsa"' + (a.primarySport === 'corsa' ? ' selected' : '') + '>Corsa</option>' +
            '<option value="entrambi"' + (!a.primarySport || a.primarySport === 'entrambi' ? ' selected' : '') + '>Ciclismo e corsa</option>' +
          '</select>') +
          field('Anno di nascita', '<input class="input num" type="number" min="1940" max="2015" data-ath="birth" value="' + (a.birth || '') + '" placeholder="1998">') +
          field('Peso (kg)', '<input class="input num" type="number" step="0.1" data-ath="weight" value="' + (a.weight || '') + '">') +
          field('Altezza (cm)', '<input class="input num" type="number" step="1" data-ath="height" value="' + (a.height || '') + '">') +
          field('Massa grassa (%)', '<input class="input num" type="number" step="0.1" data-ath="bodyFat" value="' + (a.bodyFat || '') + '">') +
          field('Obiettivo', '<select class="input" data-ath="goal">' + goalOpts + '</select>') +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>Fabbisogno e macro</h2>' +
          '<button class="btn sm" data-act="calcKcal">Calcola fabbisogno</button></div>' +
        '<div class="grid g2">' +
          field('Fabbisogno base (kcal, giorno medio)', '<input class="input num" type="number" step="50" data-ath="base" value="' + a.base + '"' + (can('plans:write') ? '' : ' disabled title="Il fabbisogno lo decide il nutrizionista"') + '>') +
          field('Ripartizione', '<select class="input" data-ath="macroMode">' +
            '<option value="auto"' + (a.macroMode === 'auto' ? ' selected' : '') + '>Automatica per obiettivo</option>' +
            '<option value="manuale"' + (a.macroMode === 'manuale' ? ' selected' : '') + '>Manuale (grammi)</option>' +
          '</select>') +
        '</div>' +
        macroBlock +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>Note alimentari</h2></div>' +
        field('Intolleranze, allergie, alimenti da evitare', '<textarea class="input" data-ath="restrictions" placeholder="es. intolleranza al lattosio, niente frutta secca…">' + esc(a.restrictions) + '</textarea>') +
        field('Integratori e timing', '<textarea class="input" data-ath="supplements" placeholder="es. maltodestrine 60 g/h in gara…">' + esc(a.supplements) + '</textarea>') +
      '</div>' +
      (window.FCGovernance ? window.FCGovernance.annotationsCard(a) : '') +
      accessCard(a) +
      (window.FCPhysiology ? window.FCPhysiology.coachControls(a) : '');
  }

  function accessCard(a) {
    var e = (S.auth && S.auth[a.id]) || null;
    if (!e) {
      return '<div class="card"><div class="card-head"><h2>Accesso dell’atleta</h2></div>' +
        '<p class="hint">Le credenziali vengono generate al primo salvataggio dell’atleta.</p></div>';
    }
    return '<div class="card">' +
      '<div class="card-head"><h2>Accesso dell’atleta</h2>' +
        '<button class="btn sm" data-act="regenCode" data-id="' + a.id + '">Nuova password</button></div>' +
      '<div class="grid g2">' +
        field('Nome utente', '<input class="input" data-auth-field="user" data-auth-id="' + a.id + '" value="' + esc(e.user) + '">') +
        field('Password', '<input class="input" data-auth-field="code" data-auth-id="' + a.id + '" value="" type="password" autocomplete="new-password" placeholder="Nuova password (minimo 8)">') +
      '</div>' +
      '<p class="hint">Modifica nome utente o password e premi Invio o esci dal campo per salvare. Oppure usa “Nuova password” per generarne una casuale. L’atleta apre ' + esc(location.origin) + ' e vede solo la sua settimana, i suoi check-in e i messaggi con te.</p>' +
    '</div>' +
    /* Il diario dell'atleta serve anche al coach: piano, pasti, check-in,
       attività, valutazioni e impegni in un unico elenco ricercabile. */
    (window.FCTimeline ? window.FCTimeline.card(a) : '');
  }

  /* ---- scheda: note ---- */
  function notesPane(a) {
    if (window.FCMessages) {
      return window.FCMessages.staffPane(a) + '<div class="card">' +
        '<div class="card-head"><h2>Nota privata</h2><span class="hint" style="margin:0">non visibile all’atleta</span></div>' +
        '<textarea class="input" id="noteInput" rows="3" placeholder="Osservazione, richiesta, promemoria…"></textarea>' +
        '<button class="btn primary" data-act="addNote" style="margin-top:10px">Aggiungi nota</button>' +
      '</div>';
    }
    var list = (a.notes || []).filter(function (n) { return !n._deleted; }).slice().reverse().map(function (n) {
      var who = n.author === 'atleta' ? 'atleta' : 'coach';
      var priv = (n.author !== 'atleta' && n.vis === false) ? '<span class="tag">privata</span>' : '';
      return '<div class="note">' +
        '<div class="when">' + esc(n.date) + ' · ' + who + ' ' + priv +
          '<button class="btn ghost sm" data-del-note="' + n.id + '" style="margin-left:auto">×</button></div>' +
        '<div class="txt">' + esc(n.text) + '</div>' +
      '</div>';
    }).join('') || '<div class="empty">Nessuna nota per questo atleta.</div>';

    return '<div class="card">' +
        '<div class="card-head"><h2>Note e messaggi</h2></div>' +
        list +
      '</div>' +
      '<div class="card">' +
        '<textarea class="input" id="noteInput" rows="3" placeholder="Osservazione, richiesta, promemoria…"></textarea>' +
        '<label class="row" style="margin:10px 0;gap:8px;font-size:13px;color:var(--muted)">' +
          '<input type="checkbox" id="noteVis"> condividi con l’atleta' +
        '</label>' +
        '<button class="btn primary" data-act="addNote">Aggiungi nota</button>' +
      '</div>';
  }

  /* ---- scheda: progressi ---- */
  function sparkline(points) {
    if (!points || points.length < 2) {
      return '<div class="empty">Servono almeno due pesate per disegnare l’andamento.</div>';
    }
    var w = 600, h = 160, pad = 12;
    var vals = points.map(function (p) { return p.v; });
    var min = Math.min.apply(null, vals);
    var max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    var step = (w - pad * 2) / (points.length - 1);
    var pts = points.map(function (p, i) {
      var x = pad + i * step;
      var y = h - pad - ((p.v - min) / span) * (h - pad * 2);
      return { x: x, y: y };
    });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' ');
    var area = d + 'L' + pts[pts.length - 1].x.toFixed(1) + ' ' + (h - pad) +
      'L' + pts[0].x.toFixed(1) + ' ' + (h - pad) + 'Z';
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' +
      '<path d="' + area + '" fill="var(--accent-soft)" stroke="none"></path>' +
      '<path d="' + d + '" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"></path>' +
    '</svg>';
  }

  function progressPane(a) {
    var log = (a.log || []).slice().sort(function (x, y) { return x.date < y.date ? -1 : (x.date > y.date ? 1 : 0); });
    var withW = log.filter(function (l) { return l.weight; });
    var pts = withW.slice(-14).map(function (l) { return { v: l.weight, d: l.date }; });

    var trend = '';
    if (withW.length >= 2) {
      var delta = Math.round((withW[withW.length - 1].weight - withW[0].weight) * 10) / 10;
      trend = '<span class="chip ' + (delta < -0.2 ? 'warn' : (delta > 0.2 ? 'ok' : '')) + '">' +
        (delta > 0 ? '+' : '') + String(delta).replace('.', ',') + ' kg dal primo check-in</span>';
    }

    var rows = log.slice().reverse().map(function (l) {
      var details = checkinDetails(l, false);
      return '<div class="log-row">' +
        '<div><b>' + esc(l.date) + '</b>' + (l.author === 'atleta' ? ' <span class="tag">atleta</span>' : '') +
          (l.note ? '<div class="hint" style="margin:0">' + esc(l.note) + '</div>' : '') +
          (details ? '<div class="hint" style="margin:0">' + esc(details) + '</div>' : '') + '</div>' +
        '<div class="kcal">' + (l.weight ? l.weight + ' kg' : '—') + '</div>' +
      '</div>';
    }).join('') || '<div class="empty">Nessun check-in registrato.</div>';

    return '<div class="card">' +
        '<div class="card-head"><h2>Andamento peso</h2>' + trend + '</div>' +
        sparkline(pts) +
      '</div>' +
      '<div class="card">' +
        '<div class="card-head"><h2>Check-in</h2>' +
          '<button class="btn sm" data-act="addMeasure">+ Aggiungi misurazione</button></div>' +
        rows +
      '</div>' +
      activitiesCard(a, true) +
      (window.FCPhysiology ? window.FCPhysiology.coachPane(a) + window.FCPhysiology.coachControls(a) : '');
  }

  function activitySportLabel(activity) {
    var sport = activity && activity.sport;
    if (!sport) {
      var type = String(activity && activity.type || '').toLowerCase();
      sport = /run|corsa|trail|jog/.test(type) ? 'corsa' : (/ride|cycl|bike|biking|ciclismo/.test(type) ? 'ciclismo' : 'altro');
    }
    return sport === 'corsa' ? 'Corsa' : (sport === 'ciclismo' ? 'Ciclismo' : 'Altro');
  }

  function activityDateLabel(value) {
    var dateText = String(value || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) return 'Data non disponibile';
    var date = new Date(dateText + 'T12:00:00');
    return isNaN(date.getTime()) ? 'Data non disponibile' : date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  function sortedActivities(a) {
    return (a.activities || []).slice().sort(function (x, y) {
      return String(y.date || '').localeCompare(String(x.date || ''));
    }).slice(0, 20);
  }

  function activityRowsHtml(a, allowReview) {
    return sortedActivities(a).map(function (activity) {
      var review = activity.review || null;
      var decision = review && review.decision;
      var decisionLabel = decision === 'keep' ? 'Piano confermato' : (decision === 'adapt' ? 'Piano da adattare' : 'In attesa del coach');
      var reviewUi = allowReview
        ? '<div class="row wrap activity-review" style="gap:8px;margin-top:8px">' +
          '<button class="btn sm activity-review-btn' + (decision === 'keep' ? ' primary' : '') + '" data-act="reviewActivity" data-athlete-id="' + esc(a.id) + '" data-activity-id="' + esc(activity.id) + '" data-decision="keep" aria-pressed="' + (decision === 'keep') + '">Mantieni piano</button>' +
          '<button class="btn sm activity-review-btn' + (decision === 'adapt' ? ' primary' : '') + '" data-act="reviewActivity" data-athlete-id="' + esc(a.id) + '" data-activity-id="' + esc(activity.id) + '" data-decision="adapt" aria-pressed="' + (decision === 'adapt') + '">Adatta piano</button></div>'
        : '<div class="hint" style="margin:4px 0 0">Decisione del coach: ' + esc(decisionLabel) + (decision === 'adapt' ? '. Il piano va aggiornato manualmente.' : '') + '</div>';
      var metrics = [activitySportLabel(activity), esc(activity.source || 'File'), activityDateLabel(activity.date)];
      if (activity.duration) metrics.push(r0(activity.duration) + ' min');
      if (activity.distance) metrics.push(num1(activity.distance) + ' km');
      if (activity.avgHr) metrics.push(r0(activity.avgHr) + ' bpm');
      return '<div class="activity-entry"><div class="row wrap between"><b>' + esc(activity.name || 'Attività') + '</b>' +
        (allowReview ? '<span class="chip">' + esc(decisionLabel) + '</span>' : '') + '</div>' +
        '<div class="hint" style="margin:3px 0">' + metrics.join(' · ') + '</div>' +
        (activity.url ? '<a href="' + safeHref(activity.url) + '" target="_blank" rel="noopener noreferrer">Apri attività</a>' : '') + reviewUi + '</div>';
    }).join('');
  }

  function activitiesCard(a, allowReview) {
    var activities = sortedActivities(a);
    return '<div class="card"><div class="card-head"><h2>Attività sincronizzate</h2><span class="hint">' + activities.length + (activities.length === 20 ? ' · ultime 20' : '') + '</span></div>' +
      (activityRowsHtml(a, allowReview) || '<div class="empty">Non ci sono ancora attività. Collega Strava o Intervals.icu, oppure importa un file FIT, TCX o CSV.</div>') +
      (allowReview ? '<p class="hint" style="margin:12px 0 0">La decisione non modifica automaticamente il piano: aggiorna pasti e grammature dalla scheda Piano.</p>' : '') +
      '</div>';
  }


  /* ===================== vista: schemi ===================== */
  /* Chi legge tutto ma non scrive una parte la vede con la spiegazione: senza,
     un pulsante che risponde 403 sembra un guasto. */
  function readOnlyNote(action, text) {
    if (can(action)) return '';
    return '<div class="notice" style="margin-bottom:12px"><b>Sola lettura</b>' +
      '<p class="hint" style="margin:6px 0 0">' + esc(text) + '</p></div>';
  }

  /* Chi legge e non scrive non deve poter digitare: il server rifiuterebbe
     comunque, ma un campo attivo che risponde 403 sembra un guasto. I comandi
     elencati sono quelli che modificano; la ricerca e il ritorno restano. */
  var SCHEME_WRITE_CONTROLS = ['[data-scheme-name]', '[data-scheme-load]', '[data-scheme-adj]', '[data-scheme-rule]',
    '[data-meal-name]', '[data-del-meal]', '[data-add-item]', '[data-del-item]', '[data-add-alt]', '[data-del-alt]',
    '[data-pick-item]', '[data-grams-base]', '[data-act="newMeal"]', '[data-act="delScheme"]'];
  var FOOD_WRITE_CONTROLS = ['[data-food-field]', '[data-food-scale]', '[data-del-food]', '[data-food-import]', '[data-act="newFood"]'];
  var RECIPE_WRITE_CONTROLS = ['[data-recipe-del]', '[data-act="newRecipe"]'];

  function lockWrites(host, selectors) {
    if (!host || !selectors) return;
    selectors.forEach(function (selector) {
      var found = host.querySelectorAll(selector);
      for (var i = 0; i < found.length; i += 1) {
        found[i].disabled = true;
        found[i].setAttribute('title', 'Sola lettura');
      }
    });
  }

  function renderSchemi() {
    var host = $('#view-schemi');
    var sc = schemeById(UI.schemeId);
    if (sc) {
      host.innerHTML = schemeEditor(sc);
      if (!can('plans:write')) lockWrites(host, SCHEME_WRITE_CONTROLS);
      return;
    }

    var cards = S.schemes.map(function (s) {
      var used = S.athletes.filter(function (a) { return a.week.indexOf(s.id) >= 0; }).length;
      var base = schemeMacros(s);
      return '<button class="ath-card" data-open-scheme="' + s.id + '">' +
        '<div class="row between" style="margin-bottom:8px">' +
          '<span class="chip"><i class="dot" style="background:' + LOADS[s.load].color + '"></i>' + LOADS[s.load].label + '</span>' +
          '<span class="kcal">' + r0(base.total) + ' <small>kcal</small></span>' +
        '</div>' +
        '<div class="nm" style="font-size:15px">' + esc(s.name) + '</div>' +
        '<div class="mt" style="margin-top:4px">' + s.meals.length + ' pasti · usato da ' + used + ' atleti</div>' +
      '</button>';
    }).join('') || '<div class="empty-box">Nessuno schema. Creane uno per iniziare.</div>';

    host.innerHTML =
      '<div class="page-head">' +
        '<div><h1>Schemi</h1><div class="sub">Giornate tipo condivise da tutti gli atleti: le grammature si adattano al fabbisogno.</div></div>' +
        (can('plans:write') ? '<div class="head-tools"><button class="btn primary" data-act="newScheme">+ Nuovo schema</button></div>' : '') +
      '</div>' +
      '<div class="ath-grid">' + cards + '</div>';
  }

  function schemeEditor(sc) {
    var base = schemeMacros(sc);
    var all = zeroN();
    addN(all, base.scal);
    addN(all, base.fix);

    var loadOpts = LOAD_KEYS.map(function (k) {
      return '<option value="' + k + '"' + (k === sc.load ? ' selected' : '') + '>' +
        LOADS[k].label + ' · ×' + String(LOADS[k].mult).replace('.', ',') + '</option>';
    }).join('');

    var meals = sc.meals.map(function (m) {
      var rows = m.items.map(function (it) { return itemEditRow(m, it); }).join('') ||
        '<div class="empty">Nessun alimento in questo pasto.</div>';
      var mk = m.items.reduce(function (s, it) {
        var f = foodById(it.foodId);
        return s + (f ? nutr(f, it.grams).kcal : 0);
      }, 0);
      return '<div class="meal">' +
        '<div class="meal-head">' +
          '<input class="input" data-meal-name="' + m.id + '" value="' + esc(m.name) + '" style="max-width:280px">' +
          '<div class="row"><span class="meal-kcal">' + r0(mk) + ' kcal</span>' +
            '<button class="btn ghost sm" data-del-meal="' + m.id + '">×</button></div>' +
        '</div>' +
        rows +
        '<button class="btn sm" data-add-item="' + m.id + '">+ alimento</button>' +
      '</div>';
    }).join('') || '<div class="empty-box">Nessun pasto: aggiungine uno.</div>';

    return '<div class="page-head">' +
        '<div class="row" style="gap:12px;align-items:flex-start">' +
          '<button class="btn ghost sm" data-act="closeScheme" style="align-self:center">←</button>' +
          '<div><div class="sub">Schema condiviso</div>' +
            '<input class="input scheme-name" data-scheme-name value="' + esc(sc.name) + '">' +
          '</div>' +
        '</div>' +
        '<div class="head-tools"><button class="btn ghost danger" data-act="delScheme">Elimina schema</button></div>' +
      '</div>' +

      '<div class="card">' +
        '<div class="grid g3">' +
          field('Carico della giornata', '<select class="input" data-scheme-load>' + loadOpts + '</select>') +
          field('Correzione calorie (%)', '<input class="input num" type="number" step="1" min="-30" max="30" data-scheme-adj value="' + (sc.adj || 0) + '">') +
          field('Piano base', '<div class="input readonly"><b>' + r0(all.kcal) + ' kcal</b> · P ' + r0(all.p) + ' · C ' + r0(all.c) + ' · G ' + r0(all.fat) + '</div>') +
        '</div>' +
        field('Regola del giorno', '<textarea class="input" data-scheme-rule rows="2">' + esc(sc.rule || '') + '</textarea>') +
      '</div>' +

      evidenceBlock('schemes', sc.id, 'Le evidenze collegate allo schema si ritrovano qui, accanto alla decisione.') +

      '<div class="card">' +
        '<div class="card-head"><h2>Pasti</h2><button class="btn sm" data-act="newMeal">+ pasto</button></div>' +
        meals +
      '</div>';
  }

  function itemEditRow(m, it) {
    var f = foodById(it.foodId);
    var k = f ? nutr(f, it.grams).kcal : 0;
    var alts = (it.alts || []).map(function (al, idx) {
      var af = foodById(al.foodId);
      return '<span class="chip" style="gap:4px;padding-right:4px">' + esc(af ? af.name : '—') + ' ' + al.grams + ' g' +
        '<button class="btn ghost sm" data-del-alt="' + m.id + '|' + it.id + '|' + idx + '" style="padding:0 4px;font-size:12px">×</button></span>';
    }).join('');

    return '<div class="item-row">' +
        '<button class="btn ghost" data-pick-item="' + m.id + '|' + it.id + '" style="flex:1 1 160px;justify-content:flex-start;font-weight:600">' +
          esc(f ? f.name : '— scegli alimento —') + '</button>' +
        '<input class="input num" style="width:78px" type="number" min="0" step="5" data-grams-base="' + m.id + '|' + it.id + '" value="' + it.grams + '">' +
        '<span class="unit">g</span>' +
        '<span class="kcal">' + r0(k) + ' kcal</span>' +
        '<button class="btn ghost sm" data-del-item="' + m.id + '|' + it.id + '">×</button>' +
      '</div>' +
      '<div class="alt-row"><span class="hint" style="margin:0">oppure</span>' + alts +
        '<button class="alt-btn" data-add-alt="' + m.id + '|' + it.id + '">+ alternativa</button></div>';
  }

  function foodFilterTerms() {
    var P = window.FCProductBook;
    return P && Array.isArray(P.FOOD_ALLERGENS)
      ? P.FOOD_ALLERGENS.slice()
      : ['glutine', 'lattosio', 'uova', 'pesce', 'crostacei', 'frutta a guscio', 'soia', 'sedano', 'senape', 'sesamo'];
  }

  function appFoodFilterState() {
    if (!UI.foodFilter || typeof UI.foodFilter !== 'object') UI.foodFilter = { exclude: [], min: {}, max: {} };
    if (!Array.isArray(UI.foodFilter.exclude)) UI.foodFilter.exclude = [];
    if (!UI.foodFilter.min || typeof UI.foodFilter.min !== 'object') UI.foodFilter.min = {};
    if (!UI.foodFilter.max || typeof UI.foodFilter.max !== 'object') UI.foodFilter.max = {};
    return UI.foodFilter;
  }

  function appFoodFilterQuery() {
    var f = appFoodFilterState();
    return {
      exclude: f.exclude.slice(),
      min: { kcal: f.min.kcal, p: f.min.p, c: f.min.c, fat: f.min.fat },
      max: { kcal: f.max.kcal, p: f.max.p, c: f.max.c, fat: f.max.fat }
    };
  }

  function appFoodFilterActive(filters) {
    var f = filters || appFoodFilterQuery();
    return f.exclude.length > 0 || ['kcal', 'p', 'c', 'fat'].some(function (key) {
      return (f.min[key] != null && f.min[key] !== '') || (f.max[key] != null && f.max[key] !== '');
    });
  }

  function foodFilterHtml() {
    var f = appFoodFilterState();
    var boxes = foodFilterTerms().map(function (name) {
      return '<label class="food-check"><input type="checkbox" data-food-exclude="' + esc(name) + '"' +
        (f.exclude.indexOf(name) >= 0 ? ' checked' : '') + '><span>' + esc(name) + '</span></label>';
    }).join('');
    function range(key, label) {
      var min = f.min[key] == null ? '' : f.min[key];
      var max = f.max[key] == null ? '' : f.max[key];
      return '<div class="field"><span>' + esc(label) + ' per 100 g</span><div class="food-range">' +
        '<input class="input num" type="number" min="0" step="0.1" inputmode="decimal" data-food-min="' + key + '" value="' + esc(min) +
        '" placeholder="min" aria-label="' + esc(label) + ' minimo per 100 g">' +
        '<em aria-hidden="true">–</em>' +
        '<input class="input num" type="number" min="0" step="0.1" inputmode="decimal" data-food-max="' + key + '" value="' + esc(max) +
        '" placeholder="max" aria-label="' + esc(label) + ' massimo per 100 g">' +
        '</div></div>';
    }
    return '<div class="food-filters" role="group" aria-label="Filtri della ricerca alimenti">' +
      '<div class="food-filters-head"><b>Escludi allergeni o tracce</b>' +
      '<button type="button" class="btn ghost sm" data-food-filter-reset>Azzera filtri</button></div>' +
      '<div class="food-exclude-list">' + boxes + '</div>' +
      '<div class="food-filter-grid">' + range('kcal', 'Calorie') + range('p', 'Proteine') + range('c', 'Carboidrati') + range('fat', 'Grassi') + '</div>' +
      '<p class="hint">Gli alimenti che non dichiarano allergeni o tracce restano visibili: controlla l’etichetta. I limiti sono per 100 g; ricerca e confronto non modificano l’archivio.</p>' +
      '</div>';
  }

  function syncFoodFilterControl(t) {
    if (!t || !t.hasAttribute) return false;
    var f = appFoodFilterState();
    if (t.hasAttribute('data-food-exclude')) {
      var term = String(t.getAttribute('data-food-exclude') || '');
      if (t.checked) { if (term && f.exclude.indexOf(term) < 0) f.exclude.push(term); }
      else f.exclude = f.exclude.filter(function (name) { return name !== term; });
      UI.foodLimit = 40;
      render();
      var found = Array.prototype.filter.call(document.querySelectorAll('[data-food-exclude]'), function (box) {
        return box.getAttribute('data-food-exclude') === term;
      })[0];
      if (found) found.focus();
      return true;
    }
    var isMax = t.hasAttribute('data-food-max');
    var key = t.getAttribute(isMax ? 'data-food-max' : 'data-food-min');
    if (!key || ['kcal', 'p', 'c', 'fat'].indexOf(key) < 0) return false;
    var bucket = isMax ? f.max : f.min;
    bucket[key] = String(t.value == null ? '' : t.value);
    UI.foodLimit = 40;
    var start = t.selectionStart, end = t.selectionEnd;
    render();
    var selector = isMax ? '[data-food-max="' + key + '"]' : '[data-food-min="' + key + '"]';
    var el = document.querySelector(selector);
    if (el) {
      el.focus();
      try { if (start != null) el.setSelectionRange(start, end == null ? start : end); } catch (e) { /* niente */ }
    }
    return true;
  }

  function openFoodCompare() {
    var picked = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-food-pick]'), function (box) {
      if (!box.checked) return;
      var index = Number(box.getAttribute('data-food-pick'));
      if (isFinite(index) && UI.foodRemoteResults && UI.foodRemoteResults[index]) picked.push(UI.foodRemoteResults[index]);
    });
    if (picked.length < 2) { toast('Scegli almeno due prodotti da confrontare', true); return; }
    var P = window.FCProductBook;
    var table = P && P.foodComparisonHtml ? P.foodComparisonHtml(picked, esc) : '<p class="hint">Confronto non disponibile.</p>';
    openModal('<h2>Confronto alimenti</h2>' +
      '<p class="hint">Calorie, macro, allergeni e punteggi per 100 g · sola lettura, l’archivio non cambia.</p>' +
      table + '<div class="modal-actions"><button class="btn" data-close>Chiudi</button></div>');
  }

  /* ===================== vista: alimenti ===================== */
  function foodFactsHtml(food) {
    var f = food && typeof food === 'object' ? food : {};
    var lines = [];
    if (f.traces) lines.push('<b>Tracce:</b> ' + esc(f.traces));
    if (f.additives) lines.push('<b>Additivi:</b> ' + esc(f.additives));
    if (f.ingredients) lines.push('<b>Ingredienti:</b> ' + esc(f.ingredients));
    var scores = [];
    if (f.nutriScore) scores.push('<b>Nutri-Score:</b> ' + esc(f.nutriScore));
    if (f.nova != null && f.nova !== '') scores.push('<b>NOVA:</b> ' + esc(f.nova));
    if (f.greenScore) scores.push('<b>Green-Score:</b> ' + esc(f.greenScore));
    if (scores.length) lines.push(scores.join(' · '));
    return lines.length ? lines.map(function (line) { return '<div class="hint">' + line + '</div>'; }).join('') : '';
  }

  function renderAlimenti() {
    var host = $('#view-alimenti');
    var q = (UI.foodQ || '').toLowerCase().trim();
    var P = window.FCProductBook;
    var filters = appFoodFilterQuery();
    var list = S.foods.filter(function (f) {
      var source = f.source || {};
      var hay = [f.name, f.cat, source.label, source.type, source.id, f.kcal, f.p, f.c, f.fat].join(' ').toLowerCase();
      return (!q || hay.indexOf(q) >= 0) && (!UI.foodCategory || f.cat === UI.foodCategory);
    });
    if (P && P.filterFoodResults) list = P.filterFoodResults(list, filters);

    var rows = list.slice(0, Number(UI.foodLimit) > 0 ? Number(UI.foodLimit) : 40).map(function (f) {
      var source = f.source || { label: 'Fonte non registrata' };
      var id = esc(f.id);
      var sourceName = source.label || (source.type === 'USDA' ? 'USDA FoodData Central' : 'Inserito manualmente');
      return '<div class="food-row">' +
        '<div class="fname"><input class="input" data-food-field="name" data-id="' + id + '" value="' + esc(f.name) + '">' +
          '<div class="food-meta"><span>' + esc(sourceName) + (source.verified ? ' · verificato' : ' · da verificare') + '</span>' +
          '<button class="btn ghost sm" data-food-details="' + id + '">Dettagli</button></div></div>' +
        '<select class="input cat" data-food-field="cat" data-id="' + id + '">' +
          CATS.map(function (c) { return '<option' + (c === f.cat ? ' selected' : '') + '>' + c + '</option>'; }).join('') +
        '</select>' +
        '<input class="input num" type="number" step="1" min="0" data-food-field="kcal" data-id="' + id + '" value="' + Number(f.kcal || 0) + '" aria-label="kcal per 100 grammi">' +
        '<input class="input num" type="number" step="0.1" min="0" data-food-field="p" data-id="' + id + '" value="' + Number(f.p || 0) + '" aria-label="proteine per 100 grammi">' +
        '<input class="input num" type="number" step="0.1" min="0" data-food-field="c" data-id="' + id + '" value="' + Number(f.c || 0) + '" aria-label="carboidrati per 100 grammi">' +
        '<input class="input num" type="number" step="0.1" min="0" data-food-field="fat" data-id="' + id + '" value="' + Number(f.fat || 0) + '" aria-label="grassi per 100 grammi">' +
        '<label class="row" style="gap:5px;font-size:11px;color:var(--muted);justify-content:center"><input type="checkbox" data-food-scale="' + id + '"' + (f.scale ? ' checked' : '') + '>scala</label>' +
        '<button class="btn ghost sm" data-del-food="' + id + '" aria-label="Elimina alimento">×</button>' +
      '</div>';
    }).join('') || '<div class="empty">Nessun alimento trovato. Prova a cambiare filtro o aggiungi un alimento.</div>';

    var remoteAll = Array.isArray(UI.foodRemoteResults) ? UI.foodRemoteResults : [];
    var remoteFiltered = P && P.filterFoodResults ? P.filterFoodResults(remoteAll, filters) : remoteAll;
    var remoteRows = remoteAll.map(function (food, index) { return { food: food, index: index }; })
      .filter(function (row) { return remoteFiltered.indexOf(row.food) >= 0; });
    var remoteResults = UI.foodRemoteLoading ? '<div class="empty">Ricerca ' + (UI.foodRemoteSource === 'usda' ? 'USDA FoodData Central' : 'Open Food Facts') + ' in corso…</div>' :
      (UI.foodRemoteError ? '<div class="empty" style="color:var(--danger)">' + esc(UI.foodRemoteError) + '</div>' :
        (!remoteAll.length ? '' : (!remoteRows.length
          ? '<div class="empty-box">Nessun risultato con questi filtri: allarga i valori per 100 g o togli un allergene escluso.</div>'
          : remoteRows.map(function (row) {
            var food = row.food;
            var index = row.index;
            var remoteId = food.id || food.fdcId;
            var imported = S.foods.some(function (f) { return f.source && String(f.source.id) === String(remoteId); }) || !!food.libraryId;
            var complete = food.kcal != null && food.p != null && food.c != null && food.fat != null;
            return '<article class="remote-food"><div class="grow"><b>' + esc(food.name) + '</b><div class="hint">' + esc(food.category || food.dataType || food.source || '') + ' · ' + esc(food.dataType || '') + '</div>' +
              '<div class="food-macros">' + nutritionValue(food.kcal) + ' kcal · P ' + nutritionValue(food.p) + ' g · C ' + nutritionValue(food.c) + ' g · G ' + nutritionValue(food.fat) + ' g' +
              (food.fiber != null ? ' · fibre ' + nutritionValue(food.fiber) + ' g' : '') +
              (food.allergens ? ' · allergeni: ' + esc(food.allergens) : '') +
              (food.traces ? ' · tracce: ' + esc(food.traces) : '') + '</div>' +
              foodFactsHtml(food) + '</div>' +
              '<div class="row wrap">' +
              '<label class="food-compare-pick"><input type="checkbox" data-food-pick="' + index + '" aria-label="Scegli ' + esc(food.name) + ' per il confronto"><span>Confronta</span></label>' +
              '<a class="btn ghost sm" href="' + safeHref(food.sourceUrl) + '" target="_blank" rel="noopener noreferrer">Scheda prodotto</a>' +
              (imported ? '<span class="chip">Già importato</span>' : (complete ? '<button class="btn primary sm" data-food-import="' + index + '">Importa</button>' : '<span class="chip warn">Macro incompleti</span>')) + '</div></article>';
          }).join(''))));
    var compareHtml = remoteRows.length >= 2 ? '<div class="food-compare-actions">' +
      '<button type="button" class="btn sm" data-food-compare-open>Confronta selezionati</button>' +
      '<span class="hint">Spunta due o più prodotti e confronta calorie, macro, allergeni e punteggi.</span></div>' : '';

    host.innerHTML = '<div class="page-head"><div><h1>Alimenti</h1><div class="sub">Ricerca ampia, valori tracciabili e modifica della tua libreria nutrizionale.</div></div>' +
      (can('foods:write') ? '<button class="btn primary" data-act="newFood">+ Inserisci alimento</button>' : '') + '</div>' +
      '<div class="card"><div class="card-head"><div><h2>Filtri di ricerca</h2><div class="hint">Escludi allergeni o tracce e limita i valori per 100 g: valgono per i risultati Open Food Facts e per la libreria. Non modificano l’archivio.</div></div></div>' +
      foodFilterHtml() + '</div>' +
      '<div class="card"><div class="card-head"><div><h2>Ricerca in Open Food Facts (Italia)</h2><div class="hint">Database collaborativo di prodotti alimentari italiani · dati per 100 g · l’importazione mantiene l’attribuzione originale.</div></div>' +
      '<span class="chip ok">Disponibile senza chiave</span></div>' +
      '<form id="foodRemoteForm"><div class="row wrap"><input class="input grow" id="foodRemoteQuery" value="' + esc(UI.foodRemoteQuery) + '" placeholder="Cerca: pasta, riso, banana, olio…" autocomplete="off">' +
      '<button class="btn primary" type="submit">Cerca database</button></div></form>' +
      (appFoodFilterActive(filters) && remoteAll.length ? '<p class="hint">Mostrati ' + remoteRows.length + ' di ' + remoteAll.length + ' risultati.</p>' : '') +
      '<div class="remote-list">' + remoteResults + '</div>' + compareHtml +
      '<p class="hint">Fonte: <a href="https://world.openfoodfacts.org/" target="_blank" rel="noopener noreferrer">Open Food Facts</a>, dati collaborativi (ODbL). I dati importati sono bozze: verifica alimento, forma cruda/cotta e unità prima di usarli in un piano.</p></div>' +
      '<div class="card"><div class="card-head"><div><h2>Libreria alimenti</h2><div class="hint">' + list.length + ' di ' + S.foods.length + ' alimenti · macro per 100 g</div></div>' +
      '<div class="row wrap"><input class="input" id="foodSearch" placeholder="Cerca nome, categoria o fonte…" value="' + esc(UI.foodQ) + '" style="max-width:280px">' +
      '<select class="input" id="foodCategory" style="max-width:170px"><option value="">Tutte le categorie</option>' +
      CATS.map(function (c) { return '<option value="' + esc(c) + '"' + (UI.foodCategory === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="food-head"><span>Alimento / fonte</span><span>Categoria</span><span>kcal</span><span>P</span><span>C</span><span>G</span><span style="text-align:center">Scala</span><span></span></div>' + rows +
      (list.length > (Number(UI.foodLimit) > 0 ? Number(UI.foodLimit) : 40)
        ? '<div class="food-more"><span class="hint">Mostrati ' + (Number(UI.foodLimit) > 0 ? Number(UI.foodLimit) : 40) + ' di ' + list.length + ' alimenti.</span>' +
          '<button type="button" class="btn sm" data-food-more>Mostra altri</button></div>'
        : '') + '</div>' +
      '<div class="notice"><b>Qualità del dato</b><br>I valori iniziali e quelli inseriti manualmente non sono certificati. CREA AlimentiNUTrizione è una fonte italiana autorevole consultabile per singola scheda; i dati non vengono copiati in blocco. Per uso clinico verifica sempre la fonte, la parte edibile e il metodo di preparazione.</div>';
    if (!can('foods:write')) lockWrites(host, FOOD_WRITE_CONTROLS);
  }

  function nutritionValue(value) {
    return value == null || !isFinite(Number(value)) ? 'n/d' : num1(Number(value));
  }

  function showFoodDetails(id) {
    var food = foodById(id);
    if (!food) return;
    var src = food.source || {};
    var srcUrl = src.url || food.sourceUrl || '';
    openModal('<div class="row between"><div><span class="chip">Profilo alimento</span><h2 style="margin-top:8px">' + esc(food.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Valori per 100 g, salvo diversa indicazione della fonte.</p>' +
      '<div class="source-panel"><b>Provenienza</b><div>' + esc(src.label || 'Inserito manualmente — fonte non dichiarata') + '</div>' +
      (src.type === 'USDA' ? '<div class="hint">Tipo dataset: ' + esc(src.dataType || 'n/d') + ' · ID: ' + esc(src.id || '') + '</div>' : '') +
      (srcUrl ? '<a href="' + safeHref(srcUrl) + '" target="_blank" rel="noopener noreferrer">Apri scheda del prodotto</a>' : '') +
      '<div class="hint">' + (src.verified ? 'Verificato dal coach' : 'Non verificato: controlla alimento, preparazione e unità prima di usarlo') + '</div></div>' +
      foodFactsHtml(food) +
      '<div class="grid g3">' +
      field('Fibre (g)', '<input class="input num" id="foodFiber" type="number" min="0" step="0.1" value="' + (food.fiber == null ? '' : esc(food.fiber)) + '" placeholder="n/d">') +
      field('Zuccheri (g)', '<input class="input num" id="foodSugar" type="number" min="0" step="0.1" value="' + (food.sugar == null ? '' : esc(food.sugar)) + '" placeholder="n/d">') +
      field('Sodio (mg)', '<input class="input num" id="foodSodium" type="number" min="0" step="1" value="' + (food.sodium == null ? '' : esc(food.sodium)) + '" placeholder="n/d">') +
      '</div><label class="row" style="font-size:13px;margin:8px 0 14px"><input type="checkbox" id="foodVerified"' + (src.verified ? ' checked' : '') + '> Ho verificato i dati sulla fonte originale</label>' +
      evidenceBlock('foods', food.id, 'Le evidenze collegate all’alimento restano nella sua scheda.', { flat: true }) +
      '<div class="row" style="justify-content:flex-end;gap:8px"><button class="btn" data-close>Annulla</button><button class="btn primary" data-act="saveFoodDetails" data-id="' + esc(food.id) + '">Salva profilo</button></div>');
  }

  function categoryFromExternal(raw) {
    var text = String(raw || '').toLowerCase();
    if (/fruit|frutta/.test(text)) return 'Frutta';
    if (/vegetable|verdura/.test(text)) return 'Verdura';
    if (/dairy|milk|egg|lattic/.test(text)) return 'Latticini';
    if (/grain|cereal|pasta|bread|cereali/.test(text)) return 'Carboidrati';
    if (/meat|poultry|fish|seafood|legume|protein|carne|pesce|legum/.test(text)) return 'Proteine';
    if (/oil|fat|nut|seed|grassi|olio/.test(text)) return 'Grassi';
    if (/beverage|sport|supplement|bevanda|integrat/.test(text)) return 'Energetici';
    return 'Altro';
  }

  function searchFoodDatabase(query) {
    UI.foodRemoteQuery = query;
    UI.foodRemoteLoading = true;
    UI.foodRemoteError = '';
    UI.foodRemoteResults = [];
    render();
    api('GET', '/api/food-search?q=' + encodeURIComponent(query)).then(function (data) {
      UI.foodRemoteResults = Array.isArray(data.foods) ? data.foods : [];
      UI.foodRemoteLoading = false;
      if (UI.view === 'alimenti') render();
    }).catch(function (error) {
      UI.foodRemoteLoading = false;
      UI.foodRemoteError = error.message || 'Ricerca non disponibile';
      if (UI.view === 'alimenti') render();
    });
  }

  function searchLiterature(query) {
    UI.researchQuery = query;
    UI.researchLoading = true;
    UI.researchError = '';
    UI.researchResults = [];
    render();
    api('GET', '/api/research-search?q=' + encodeURIComponent(query)).then(function (data) {
      UI.researchResults = Array.isArray(data.studies) ? data.studies : [];
      UI.researchLoading = false;
      if (UI.view === 'evidenze') render();
    }).catch(function (error) {
      UI.researchLoading = false;
      UI.researchError = error.message || 'Ricerca non disponibile';
      if (UI.view === 'evidenze') render();
    });
  }

  function importFoodFromRemote(index) {
    var data = UI.foodRemoteResults[index];
    if (!data) return;
    if (data.kcal == null || data.p == null || data.c == null || data.fat == null) {
      toast('La fonte non contiene tutti i macro essenziali: non importato', true);
      return;
    }
    var remoteId = data.id || data.fdcId;
    if (data.source === 'local' || data.libraryId) {
      toast('Questo alimento è già nella libreria');
      return;
    }
    if (S.foods.some(function (f) { return f.source && String(f.source.id) === String(remoteId); })) {
      toast('Questo alimento è già nella libreria');
      return;
    }
    var isOff = data.source === 'off';
    var food = {
      id: (isOff ? 'off_' : 'fdc_') + String(remoteId).replace(/[^a-z0-9]/gi, ''),
      name: data.name,
      cat: categoryFromExternal(data.category),
      kcal: data.kcal,
      p: data.p,
      c: data.c,
      fat: data.fat,
      fiber: data.fiber,
      sugar: data.sugar,
      sodium: data.sodium,
      traces: data.traces || '',
      additives: data.additives || '',
      ingredients: data.ingredients || '',
      nutriScore: data.nutriScore || '',
      nova: data.nova == null ? null : data.nova,
      greenScore: data.greenScore || '',
      barcode: data.barcode || (isOff ? String(remoteId) : ''),
      scale: true,
      source: {
        type: isOff ? 'OpenFoodFacts' : 'USDA',
        label: isOff ? 'Open Food Facts' : 'USDA FoodData Central',
        id: remoteId,
        dataType: data.dataType, url: data.sourceUrl,
        basis: 'per 100 g', retrievedAt: todayStr(), verified: false
      }
    };
    S.foods.unshift(food);
    save();
    render();
    toast('Alimento importato: verifica la preparazione e i dati');
  }

  /* ===================== stampa ===================== */
  /* La lista della spesa è stata tolta dal prodotto nella 4.16.0: la voce di
     menu, la vista `view-spesa` e le funzioni che la disegnavano non esistono
     più. Resta la classe CSS `.spesa-row`, usata dalla stampa del giorno. */
  function printHtml(html) {
    $('#printArea').innerHTML = html;
    window.print();
  }

  function printDay() {
    var a = athlete();
    var sc = a && a.week[UI.day] ? schemeById(a.week[UI.day]) : null;
    if (!sc) { toast('Nessuno schema in questo giorno', true); return; }
    var p = computeDay(a, sc);
    var mt = macroTargets(a, p.target);

    var meals = p.meals.map(function (m) {
      return '<div class="card"><div class="meal-head"><span class="meal-name">' + esc(m.name) + '</span>' +
        '<span class="meal-kcal">' + r0(m.kcal) + ' kcal</span></div>' +
        m.items.map(function (it) {
          if (!it.food) return '';
          return '<div class="spesa-row"><span>' + esc(it.food.name) + '</span><b>' + it.grams + ' g</b></div>';
        }).join('') + '</div>';
    }).join('');

    printHtml(
      '<div style="font-family:-apple-system,sans-serif;padding:8px">' +
        '<h1 style="font-size:22px">' + esc(a.name) + ' — ' + DAYS_FULL[UI.day] + '</h1>' +
        '<p style="color:#666;font-size:13px;margin:4px 0 16px">' + esc(sc.name) + ' · ' + r0(p.tot.kcal) + ' kcal' +
          ' · P ' + r0(p.tot.p) + ' g · C ' + r0(p.tot.c) + ' g · G ' + r0(p.tot.fat) + ' g</p>' +
        (sc.rule ? '<p style="font-size:13px;margin-bottom:14px">' + esc(sc.rule) + '</p>' : '') +
        meals +
        '<p style="color:#888;font-size:11px;margin-top:18px">Fuel Coach · piano generato il ' + todayStr() + '</p>' +
      '</div>'
    );
  }

  function printWeek() {
    var a = athlete();
    if (!a) return;
    var days = DAYS.map(function (d, i) {
      var sc = a.week[i] ? schemeById(a.week[i]) : null;
      if (!sc) return '<div class="card"><b>' + DAYS_FULL[i] + '</b><div style="font-size:12px;color:#777">giorno libero</div></div>';
      var p = computeDay(a, sc);
      var meals = p.meals.map(function (m) {
        return '<div style="margin:6px 0"><b style="font-size:12px">' + esc(m.name) + '</b>' +
          m.items.map(function (it) {
            return it.food ? '<div style="font-size:12px;color:#333">' + esc(it.food.name) + ' — ' + it.grams + ' g</div>' : '';
          }).join('') + '</div>';
      }).join('');
      return '<div class="card"><b>' + DAYS_FULL[i] + '</b>' +
        '<div style="font-size:12px;color:#777">' + esc(sc.name) + ' · ' + r0(p.tot.kcal) + ' kcal</div>' + meals + '</div>';
    }).join('');

    printHtml('<div style="font-family:-apple-system,sans-serif;padding:8px">' +
      '<h1 style="font-size:22px">' + esc(a.name) + ' — settimana</h1>' +
      '<p style="color:#666;font-size:13px;margin:4px 0 16px">Fabbisogno base ' + a.base + ' kcal · generato il ' + todayStr() + '</p>' +
      days + '</div>');
  }

  /* ===================== calcolatore fabbisogno ===================== */
  function calcModal(a) {
    openModal(
      '<h2>Calcola fabbisogno</h2>' +
      '<p class="hint">Stima con la formula di Mifflin-St Jeor, moltiplicata per il livello di attività. È un punto di partenza da verificare con i dati reali dell’atleta.</p>' +
      '<div class="grid g2">' +
        field('Sesso', '<select class="input" id="cSex"><option value="m">Uomo</option><option value="f">Donna</option></select>') +
        field('Peso (kg)', '<input class="input num" id="cW" type="number" step="0.1" value="' + (a.weight || 70) + '">') +
        field('Altezza (cm)', '<input class="input num" id="cH" type="number" step="1" value="' + (a.height || 178) + '">') +
        field('Età', '<input class="input num" id="cAge" type="number" step="1" value="' + (age(a) || 25) + '">') +
        field('Attività', '<select class="input" id="cAct">' +
          '<option value="1.6">Leggera (5-8 h/settimana)</option>' +
          '<option value="1.8" selected>Media (10-15 h/settimana)</option>' +
          '<option value="2.0">Alta (16-20 h/settimana)</option>' +
          '<option value="2.2">Molto alta (>20 h/settimana)</option>' +
        '</select>') +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" id="calcOk">Applica</button>' +
      '</div>'
    );

    $('#calcOk').addEventListener('click', function () {
      var sex = $('#cSex').value;
      var kg = num($('#cW').value, 70);
      var cm = num($('#cH').value, 178);
      var eta = num($('#cAge').value, 25);
      var act = num($('#cAct').value, 1.8);
      var bmr = 10 * kg + 6.25 * cm - 5 * eta + (sex === 'm' ? 5 : -161);
      var kcal = Math.round(bmr * act / 10) * 10;
      a.base = kcal;
      a.weight = kg;
      a.height = cm;
      save();
      closeModal();
      render();
      toast('Fabbisogno impostato: ' + kcal + ' kcal');
    });
  }


  /* ===================== vista: gruppi ===================== */
  /* Se l'elenco di un invio è aperto, la chiave dell'invio si ricorda qui
     (solo in memoria) per aggiornare numero e righe quando gli atleti leggono. */
  var NOTIF_BATCH = '';

  /* Il server crea una notifica per ogni atleta del gruppo: nel riepilogo del
     coach vanno raggruppate per invio (stessa ora, gruppo e testo) e per ogni
     invio si contano i destinatari e quanti l'hanno letto. Il conteggio legge
     solo le notifiche di quell'invio: quelle di altri invii non lo cambiano. */
  function notifBatches(list) {
    var batches = {};
    var order = [];
    (list || []).forEach(function (n) {
      var key = notifBatchKey(n);
      if (!batches[key]) {
        batches[key] = { key: key, item: n, count: 0, read: 0, items: [] };
        order.push(batches[key]);
      }
      batches[key].count += 1;
      batches[key].items.push(n);
      if (n.read) batches[key].read += 1;
    });
    return order;
  }

  /* Gli invii da mostrare in «Notifiche recenti»: prima si filtra per gruppo
     (vuoto vuol dire tutti, comprese le notifiche senza gruppo), poi si
     tengono al massimo gli ultimi venti invii, dal più recente. Il filtro
     legge soltanto: non cancella niente e non tocca le notifiche. */
  function notifRecentBatches(list, groupId) {
    var batches = notifBatches(list);
    if (groupId) {
      batches = batches.filter(function (batch) {
        return !!(batch.item.meta && batch.item.meta.group === groupId);
      });
    }
    return batches.slice(-20).reverse();
  }

  /* L'ultimo invio di un gruppo: quello con l'ora di creazione più recente
     fra gli invii di quel gruppo (a pari ora, l'ultimo nell'elenco). Senza
     invii per il gruppo non c'è un ultimo invio. Legge soltanto. */
  function notifLastGroupBatch(list, groupId) {
    var last = null;
    notifBatches(list).forEach(function (batch) {
      if (!(batch.item.meta && batch.item.meta.group === groupId)) return;
      if (!last || Number(batch.item.created || 0) >= Number(last.item.created || 0)) last = batch;
    });
    return last;
  }

  /* Quanti non hanno ancora letto un invio: «2 da leggere», oppure «tutto
     letto» quando l'hanno letto tutti i destinatari. */
  function notifUnreadText(batch) {
    var unread = batch.count - batch.read;
    return unread > 0 ? unread + ' da leggere' : 'tutto letto';
  }

  /* La chiave di un invio a un gruppo: stessa ora, stesso gruppo e stesso
     testo. Serve al raggruppamento e al ritiro delle non lette. */
  function notifBatchKey(n) {
    return String(n.created || '') + '|' + String((n.meta && n.meta.group) || '') + '|' + String(n.text || '');
  }

  /* Per un invio a un gruppo il numero dice quanti atleti l'hanno letto e
     quanti no («2 di 5 letti»); per le altre notifiche resta «letto» se la
     prima è letta. */
  function notifReadCount(batch) {
    return batch.read + ' di ' + batch.count + (batch.count === 1 ? ' letto' : ' letti');
  }

  function notifReadText(batch, n) {
    if (!(n.meta && n.meta.group)) return n.read ? ' · letto' : '';
    return ' · ' + notifReadCount(batch);
  }

  /* L'elenco degli atleti di un invio a un gruppo: uno per riga con «letto» o
     «non letto»; il numero in alto è lo stesso del riepilogo. */
  function notifBatchBody(batch) {
    if (!batch) return '';
    var athletes = (S && S.athletes) || [];
    var rows = batch.items.map(function (n) {
      var person = athletes.find(function (a) { return a.id === n.to; });
      var name = person ? (person.name || person.id) : 'Atleta non più presente';
      return '<div class="list-row"><div class="grow"><b>' + esc(name) + '</b></div>' +
        '<span class="chip' + (n.read ? ' ok' : '') + '">' + (n.read ? 'letto' : 'non letto') + '</span></div>';
    }).join('');
    return '<div class="hint" style="margin:0 0 8px" data-notif-batch-count="1">' + esc(notifReadCount(batch)) + '</div>' +
      (rows || '<div class="empty">Nessun destinatario.</div>');
  }

  function openNotifBatch(key) {
    var batch = notifBatches((S && S.notifications) || []).find(function (b) { return b.key === key; });
    if (!batch || !(batch.item.meta && batch.item.meta.group)) return;
    var grp = ((S && S.groups) || []).find(function (g) { return g.id === batch.item.meta.group; });
    var text = String(batch.item.text || '');
    NOTIF_BATCH = key;
    openModal(
      '<div class="row between"><div><span class="chip">Invio</span><h2 style="margin-top:8px">Chi ha letto l’invio</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint" style="margin:0 0 6px">' + esc(text.slice(0, 120)) + (text.length > 120 ? '…' : '') +
        (grp ? ' · ' + esc(grp.name) : '') + '</p>' +
      '<div id="notifBatchBody" aria-live="polite">' + notifBatchBody(batch) + '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" data-close>Chiudi</button></div>',
      'Chi ha letto l’invio'
    );
  }

  /* Se l'elenco di un invio è aperto, il numero e le righe si aggiornano da
     soli quando gli atleti leggono: l'archivio del coach arriva a ogni giro. */
  function syncNotifBatch() {
    if (!NOTIF_BATCH) return;
    var modal = document.getElementById('modal');
    var host = document.getElementById('notifBatchBody');
    if (!modal || !modal.classList.contains('on') || !host) { NOTIF_BATCH = ''; return; }
    var batch = notifBatches((S && S.notifications) || []).find(function (b) { return b.key === NOTIF_BATCH; });
    if (!batch) { NOTIF_BATCH = ''; return; }
    var nextBody = notifBatchBody(batch);
    if (host.innerHTML !== nextBody) host.innerHTML = nextBody;
  }

  /* Ritira le notifiche non lette di un invio a un gruppo: il server toglie le
     sole non lette e dice quante ne ha tolte; quelle già lette restano, gli
     altri invii non si toccano e il thread dei messaggi non cambia. */
  function withdrawNotifBatch(el) {
    var key = el.getAttribute('data-notif-withdraw');
    var batch = notifBatches((S && S.notifications) || []).find(function (b) { return b.key === key; });
    if (!batch) { toast('Nessuna notifica non letta da ritirare'); return; }
    var item = batch.item;
    el.disabled = true;
    api('POST', '/api/notify-group/withdraw', {
      groupId: item.meta.group,
      created: item.created,
      text: item.text
    }).then(function (r) {
      el.disabled = false;
      var removed = Number(r && r.removed) || 0;
      if (!removed) { toast('Nessuna notifica non letta da ritirare'); return; }
      S.notifications = (S.notifications || []).filter(function (n) {
        return !(notifBatchKey(n) === key && !n.read);
      });
      if (NOTIF_BATCH === key && !notifBatches(S.notifications).some(function (b) { return b.key === key; })) {
        closeModal();
      }
      render();
      toast(removed === 1 ? '1 notifica non letta ritirata' : removed + ' notifiche non lette ritirate');
    }).catch(function (error) {
      el.disabled = false;
      toast((error && error.message) || 'Ritiro non riuscito', true);
    });
  }

  /* I canali di un invio a un gruppo, come li ha scelti il coach: registrati
     nelle notifiche nuove; per gli invii vecchi senza registrazione vale
     solo l'email degli invii email, e si dice che il resto non è noto. */
  function notifBatchChannels(batch) {
    var item = batch.item;
    if (item.meta && Array.isArray(item.meta.channels)) {
      return { channels: item.meta.channels.slice(), known: true };
    }
    return { channels: item.kind === 'email' ? ['email'] : [], known: item.kind === 'email' };
  }

  function notifChannelsLabel(batch) {
    var picked = notifBatchChannels(batch);
    var names = { email: 'Email', telegram: 'Telegram', whatsapp: 'WhatsApp' };
    var labels = picked.channels.map(function (c) { return names[c] || c; });
    if (labels.length) return 'app + ' + labels.join(', ');
    return picked.known
      ? 'solo nell’app'
      : 'solo nell’app (canali esterni non registrati per questo invio)';
  }

  /* «Reinvia»: conferma con testo, gruppo attuale e canali già scelti, poi il
     server crea un nuovo invio uguale; il vecchio e i suoi esiti restano. */
  function resendNotifModal(key) {
    var batch = notifBatches((S && S.notifications) || []).find(function (b) { return b.key === key; });
    if (!batch || !(batch.item.meta && batch.item.meta.group)) return;
    var grp = ((S && S.groups) || []).find(function (g) { return g.id === batch.item.meta.group; });
    if (!grp) { toast('Gruppo non più presente: reinvio non possibile', true); return; }
    var text = String(batch.item.text || '');
    openModal(
      '<div class="row between"><div><span class="chip">Invio</span><h2 style="margin-top:8px">Reinvia al gruppo</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(text) + '</p>' +
      '<p class="hint">A ' + esc(grp.name) + ' (' + (grp.ids || []).length + ' atleti attuali) · canali: ' +
      esc(notifChannelsLabel(batch)) + '. Il vecchio invio e i suoi esiti di lettura restano.</p>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:12px">' +
      '<button class="btn" data-close>Annulla</button>' +
      '<button class="btn primary" data-notif-resend-confirm="' + esc(batch.key) + '">Reinvia ora</button></div>',
      'Reinvia al gruppo'
    );
  }

  function resendNotifBatch(el) {
    var key = el.getAttribute('data-notif-resend-confirm');
    var batch = notifBatches((S && S.notifications) || []).find(function (b) { return b.key === key; });
    if (!batch) { toast('Invio non trovato', true); return; }
    var item = batch.item;
    el.disabled = true;
    api('POST', '/api/notify-group/resend', {
      groupId: item.meta.group,
      created: item.created,
      text: item.text
    }).then(function (r) {
      el.disabled = false;
      if (Array.isArray(r.notifications)) {
        S.notifications = (S.notifications || []).concat(r.notifications);
      }
      var extra = '';
      if (r.delivered) {
        var parts = Object.keys(r.delivered).map(function (channel) {
          return channel + ' ' + (r.delivered[channel].ok || 0) + ' ok';
        });
        if (parts.length) extra = ' · ' + parts.join(', ');
      }
      closeModal(); render();
      toast('Messaggio reinviato a ' + (r.sent || 0) + ' atleti' + extra);
    }).catch(function (error) {
      el.disabled = false;
      toast((error && error.message) || 'Reinvio non riuscito', true);
    });
  }

  function groupChallengesHtml(g) {
    var list = (S.challenges || []).filter(function (ch) { return ch && ch.groupId === g.id; });
    if (!list.length) return '<div class="hint" style="margin-top:10px">Nessuna sfida per questo gruppo.</div>';
    return '<div class="hint" style="margin-top:10px"><b>Sfide del gruppo</b></div>' + list.map(function (ch) {
      var rows = (ch.leaderboard || []).map(function (row) {
        return '<div class="row wrap" style="align-items:center;gap:6px;margin-top:4px"><span class="chip">#' + esc(row.rank) + '</span>' +
          '<span class="grow">' + esc(row.name) + '</span><span class="chip ok">' + esc(row.score) + ' ' + esc(row.unit || '') + '</span></div>';
      }).join('') || '<div class="hint">Nessun atleta nel gruppo.</div>';
      return '<div class="list-row" style="display:block;margin-top:8px"><div class="card-head"><div><b>' + esc(ch.title) + '</b>' +
        '<div class="hint">' + esc(ch.metricLabel) + ' · ' + esc(ch.startDate) + ' → ' + esc(ch.endDate) + ' · ' + esc(ch.statusLabel) + '</div></div>' +
        '<button class="btn ghost sm danger" data-group-challenge-del="' + esc(ch.id) + '">Elimina</button></div>' +
        '<div class="hint" style="margin-top:6px"><b>Regola:</b> ' + esc(ch.rule) + '</div>' + rows +
        '<div class="hint" style="margin-top:6px">' + esc(window.FCChallenges ? window.FCChallenges.PRIVACY_NOTE : 'In classifica solo nome e punteggio.') + '</div></div>';
    }).join('');
  }

  function renderGruppi() {
    var host = $('#view-gruppi');
    var groups = S.groups || [];
    var athletes = S.athletes || [];
    var notifs = (S.notifications || []).filter(function (n) { return n.kind === 'message' || n.kind === 'email'; });

    var groupCards = groups.map(function (g) {
      var members = athletes.filter(function (a) { return (g.ids || []).indexOf(a.id) >= 0; });
      var memberChips = members.length ? members.map(function (a) {
        return '<button class="chip" data-group-rem-ath="' + esc(g.id) + '|' + esc(a.id) + '" style="margin:2px;cursor:pointer" title="Rimuovi dal gruppo">' + esc(a.name) + ' ×</button>';
      }).join('') : '<span class="hint">Nessun atleta assegnato</span>';
      var avail = athletes.filter(function (a) { return (g.ids || []).indexOf(a.id) < 0; });
      /* Messaggi programmati del gruppo: restano qui finché non parte l'ora
         scelta, e si possono annullare prima dell'invio. */
      var sched = (S.scheduledNotifs || []).filter(function (item) { return item && item.groupId === g.id; });
      var schedRows = sched.length ? '<div class="hint" style="margin-top:10px"><b>Programmati:</b></div>' + sched.map(function (item) {
        var schedText = String(item.text || '');
        return '<div class="row wrap" style="align-items:center;gap:8px;margin-top:6px">' +
          '<span class="grow" style="min-width:140px"><b>' + esc(schedText.slice(0, 80)) + (schedText.length > 80 ? '…' : '') + '</b>' +
          '<div class="hint">' + esc(item.scheduledDate || '') + ' · ' + esc(item.scheduledTime || '') + '</div></span>' +
          '<button class="btn ghost sm" type="button" data-group-sched-cancel="' + esc(item.id) + '">Annulla programmazione</button></div>';
      }).join('') : '<div class="hint" style="margin-top:10px">Nessuna programmazione per questo gruppo.</div>';
      /* L'ultimo invio del gruppo dice quanti non l'hanno ancora letto
         («2 da leggere» / «tutto letto»); il tocco apre l'elenco «Chi ha
         letto l'invio». Senza invii non si mostra niente. */
      var lastBatch = notifLastGroupBatch(notifs, g.id);
      var lastRow = '';
      if (lastBatch) {
        var lastText = String(lastBatch.item.text || '');
        var lastDate = lastBatch.item.created
          ? new Date(lastBatch.item.created).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
          : '';
        lastRow = '<div class="row wrap" style="align-items:center;gap:8px;margin-top:10px">' +
          '<button type="button" data-notif-batch="' + esc(lastBatch.key) + '" data-group-last-send="' + esc(g.id) + '" ' +
          'style="all:unset;display:block;flex:1 1 200px;min-width:0;text-align:left;cursor:pointer;color:inherit;font:inherit">' +
          '<span class="hint"><b>Ultimo invio:</b> ' + esc(lastText.slice(0, 80)) + (lastText.length > 80 ? '…' : '') +
          (lastDate ? ' · ' + esc(lastDate) : '') + '</span></button>' +
          '<span class="chip' + (lastBatch.read >= lastBatch.count ? ' ok' : '') + '">' +
          esc(notifUnreadText(lastBatch)) + '</span></div>';
      }
      return '<div class="card" data-group-id="' + esc(g.id) + '">' +
        '<div class="card-head"><div><h2>' + esc(g.name) + '</h2><div class="hint">' + members.length + ' atleti</div></div>' +
        '<div class="row wrap">' +
        '<button class="btn ghost sm" data-group-rename="' + esc(g.id) + '">Rinomina</button>' +
        '<button class="btn ghost sm danger" data-group-del="' + esc(g.id) + '">Elimina</button>' +
        '<button class="btn primary sm" data-group-notify="' + esc(g.id) + '">Invia messaggio</button>' +
        (can('plans:write') ? '<button class="btn ghost sm" data-group-plan="' + esc(g.id) + '">Piano collettivo</button>' : '') +
        '<button class="btn ghost sm" data-group-shopping="' + esc(g.id) + '">Lista spesa gruppo</button>' +
        '<button class="btn ghost sm" data-group-challenge="' + esc(g.id) + '">Sfida di gruppo</button>' +
        '</div></div>' +
        '<div class="card-body"><div class="hint" style="margin-bottom:8px"><b>Membri:</b> ' + memberChips + '</div>' +
        schedRows + lastRow + groupChallengesHtml(g) +
        (avail.length ? '<div class="row wrap" style="margin-top:10px"><span class="hint">Aggiungi:</span>' +
          avail.map(function (a) {
            return '<button class="btn ghost sm" data-group-add-ath="' + esc(g.id) + '|' + esc(a.id) + '">+ ' + esc(a.name) + '</button>';
          }).join('') + '</div>' : '') +
        '</div></div>';
    }).join('') || '<div class="empty-box">Nessun gruppo creato. Crea il primo gruppo per organizzare gli atleti.</div>';

    /* Il server crea una notifica per ogni atleta del gruppo: nel riepilogo
       del coach vanno raggruppate per invio, non ripetute venti volte. Il
       selettore filtra per gruppo (Tutti = ogni invio) e si tengono al
       massimo gli ultimi venti invii del gruppo scelto; se il gruppo scelto
       non c'è più si torna a Tutti. Il filtro non cancella niente. */
    var notifGroup = groups.some(function (g) { return g.id === UI.notifGroupFilter; })
      ? UI.notifGroupFilter : '';
    var notifGroupOptions = '<option value=""' + (notifGroup ? '' : ' selected') + '>Tutti i gruppi</option>' +
      groups.map(function (g) {
        return '<option value="' + esc(g.id) + '"' + (g.id === notifGroup ? ' selected' : '') + '>' +
          esc(g.name) + '</option>';
      }).join('');
    var batchOrder = notifRecentBatches(notifs, notifGroup);
    var notifRows = batchOrder.length ? batchOrder.map(function (batch) {
      var n = batch.item;
      var dateStr = n.created ? new Date(n.created).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      var groupSend = !!(n.meta && n.meta.group);
      var groupName = '';
      if (groupSend) {
        var grp = groups.find(function (g) { return g.id === n.meta.group; });
        groupName = grp ? ' → ' + esc(grp.name) : '';
      }
      var rowBody = '<b>' + esc(n.text.slice(0, 80)) + (n.text.length > 80 ? '…' : '') + '</b>' +
        '<div class="hint">' + esc(n.kind) + groupName + ' · ' + esc(dateStr) + ' · ' + batch.count +
        (batch.count === 1 ? ' destinatario' : ' destinatari') + notifReadText(batch, n) +
        (n.meta && n.meta.remindedAt ? ' · promemoria ai non lettori inviato' : '') + '</div>';
      /* Il tocco su un invio a un gruppo apre l'elenco degli atleti del gruppo
         con «letto» o «non letto»; l'apertura non cambia il gruppo né le
         notifiche. Accanto ci sono «Reinvia», che dopo conferma rimanda lo
         stesso messaggio con testo e canali già scelti lasciando il vecchio
         invio com'è, e «Ritira non lette»: toglie le sole notifiche non lette
         di quell'invio, senza toccare quelle già lette né gli altri invii. */
      return '<div class="list-row"><div class="grow">' + (groupSend
        ? '<button type="button" data-notif-batch="' + esc(batch.key) + '" style="all:unset;display:block;width:100%;text-align:left;cursor:pointer;color:inherit;font:inherit">' + rowBody + '</button>'
        : rowBody) + '</div>' +
        (groupSend ? '<button type="button" class="btn ghost sm" data-notif-resend="' + esc(batch.key) + '">Reinvia</button>' +
          '<button type="button" class="btn ghost sm" data-notif-withdraw="' + esc(batch.key) + '">Ritira non lette</button>' : '') +
        '</div>';
    }).join('') : '<div class="empty">' + (notifGroup
      ? 'Nessuna notifica inviata di recente a questo gruppo.'
      : 'Nessuna notifica inviata di recente.') + '</div>';

    /* Gli avvisi «tutti hanno letto» per il coach: uno per invio, il tocco
       apre «Chi ha letto l'invio». */
    var readNotices = (S.notifications || []).filter(function (n) {
      return n && n.kind === 'group-read' && n.to === 'coach';
    }).slice(-10).reverse();
    var readNoticeCard = '<div class="card"><div class="card-head"><div><h2>Avvisi letture</h2>' +
        '<div class="hint">Invii letti da tutti gli atleti del gruppo</div></div></div>' +
        (readNotices.length ? readNotices.map(function (n) {
          var noticeDate = n.created
            ? new Date(n.created).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
            : '';
          return '<div class="list-row"><div class="grow">' +
            '<button type="button" data-group-read-notice="' + esc(n.id) + '" ' +
            'style="all:unset;display:block;width:100%;text-align:left;cursor:pointer;color:inherit;font:inherit">' +
            '<b>' + esc(n.text) + '</b><div class="hint">' + esc(noticeDate) + '</div></button></div>' +
            '<span class="chip ok">tutto letto</span></div>';
        }).join('')
        : '<div class="empty-box">Nessun avviso per ora: quando tutti gli atleti di un gruppo avranno letto un invio, lo troverai qui.</div>') +
        '</div>';

    host.innerHTML = '<div class="page-head"><div><h1>Gruppi atleti</h1><div class="sub">Organizza gli atleti in gruppi e invia messaggi o email in blocco.</div></div>' +
      '<button class="btn primary" data-act="newGroup">+ Nuovo gruppo</button></div>' +
      '<div class="card"><div class="card-head"><div><h2>Gruppi creati</h2><div class="hint">' + groups.length + ' gruppi · ' + athletes.length + ' atleti totali</div></div></div>' +
      groupCards + '</div>' + readNoticeCard +
      '<div class="card"><div class="card-head"><div><h2>Notifiche recenti</h2><div class="hint">Messaggi e email inviate ai gruppi</div></div>' +
      '<label class="row" style="gap:6px;margin:0;font-size:13px;color:var(--muted);flex-wrap:wrap;min-width:0">Gruppo ' +
      '<select class="input" data-notif-group-filter="1" aria-label="Filtra le notifiche recenti per gruppo" ' +
      'style="max-width:100%;min-width:0">' + notifGroupOptions + '</select></label></div>' + notifRows + '</div>';
  }

  /* --- modali gruppi --- */
  function newGroupModal() {
    var athletes = S.athletes || [];
    var checks = athletes.map(function (a) {
      return '<label class="row" style="gap:8px;padding:4px 0"><input type="checkbox" name="grpAth" value="' + esc(a.id) + '"> ' + esc(a.name) + '</label>';
    }).join('') || '<div class="empty">Nessun atleta disponibile</div>';
    openModal(
      '<div class="row between"><div><span class="chip">Gruppo</span><h2 style="margin-top:8px">Nuovo gruppo</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<input class="input" id="grpName" placeholder="Nome gruppo (es. agonisti, master, esordienti)…" maxlength="80">' +
      '<div style="max-height:260px;overflow-y:auto">' + checks + '</div>' +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
      '<button class="btn primary" data-act="saveNewGroup">Crea gruppo</button></div>');
  }

  function renameGroupModal(gid) {
    var group = (S.groups || []).find(function (g) { return g.id === gid; });
    if (!group) return;
    openModal(
      '<div class="row between"><div><span class="chip">Gruppo</span><h2 style="margin-top:8px">Rinomina gruppo</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<input class="input" id="grpRenameName" value="' + esc(group.name) + '" maxlength="80">' +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
      '<button class="btn primary" data-act="saveRenameGroup" data-id="' + esc(gid) + '">Salva</button></div>');
  }

  function challengeModal(gid) {
    var group = (S.groups || []).find(function (g) { return g.id === gid; });
    if (!group) return;
    var metrics = window.FCChallenges ? window.FCChallenges.METRICS : [];
    var start = today();
    var endDate = new Date(start + 'T12:00:00Z');
    endDate.setUTCDate(endDate.getUTCDate() + 6);
    var endDefault = dateStr(endDate);
    var options = metrics.map(function (metric) {
      return '<option value="' + esc(metric.key) + '">' + esc(metric.label) + '</option>';
    }).join('');
    openModal(
      '<div class="row between"><div><span class="chip">Sfida</span><h2 style="margin-top:8px">Nuova sfida · ' + esc(group.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<label class="field"><span>Titolo sfida</span><input class="input" id="chTitle" maxlength="80" placeholder="es. 7 giorni di idratazione"></label>' +
      '<label class="field"><span>Abitudine misurabile</span><select class="input" id="chMetric" data-ch-metric="1">' + options + '</select></label>' +
      '<p class="hint" id="chRule">' + esc(metrics.length ? metrics[0].rule : '') + '</p>' +
      '<div class="row wrap" style="gap:10px">' +
      '<label class="field" style="flex:1;min-width:120px;margin:0"><span>Dal</span><input class="input" type="date" id="chStart" value="' + esc(start) + '"></label>' +
      '<label class="field" style="flex:1;min-width:120px;margin:0"><span>Al</span><input class="input" type="date" id="chEnd" value="' + esc(endDefault) + '"></label>' +
      '</div>' +
      '<p class="hint">Durata massima 90 giorni. La classifica conta solo il periodo della sfida fino a oggi.</p>' +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
      '<button class="btn primary" data-group-challenge-save="' + esc(gid) + '">Crea sfida</button></div>');
  }

  function createChallenge(gid) {
    var payload = {
      groupId: gid,
      title: String((($('#chTitle') || {}).value) || '').trim(),
      metric: String((($('#chMetric') || {}).value) || ''),
      startDate: String((($('#chStart') || {}).value) || ''),
      endDate: String((($('#chEnd') || {}).value) || '')
    };
    api('POST', '/api/challenges', payload).then(function (r) {
      if (r && r.ok) {
        S.challenges = r.challenges || S.challenges;
        closeModal();
        render();
        toast('Sfida creata');
      } else {
        toast((r && r.error) || 'Sfida non creata', true);
      }
    }).catch(function (error) { toast((error && error.message) || 'Sfida non creata', true); });
  }

  function deleteChallenge(id) {
    var challenge = (S.challenges || []).find(function (ch) { return ch && ch.id === id; });
    if (!challenge) return;
    confirmDialog('Eliminare la sfida "' + challenge.title + '"?', 'La classifica e le regole spariscono per il gruppo.', 'Elimina', function () {
      api('DELETE', '/api/challenges', { id: id }).then(function (r) {
        if (r && r.ok) {
          S.challenges = r.challenges || (S.challenges || []).filter(function (ch) { return ch && ch.id !== id; });
          closeModal();
          render();
          toast('Sfida eliminata');
        } else {
          toast((r && r.error) || 'Sfida non eliminata', true);
        }
      }).catch(function (error) { toast((error && error.message) || 'Sfida non eliminata', true); });
    });
  }

  function notifyGroupModal(gid) {
    var group = (S.groups || []).find(function (g) { return g.id === gid; });
    if (!group) return;
    var memberCount = (group.ids || []).length;
    openModal(
      '<div class="row between"><div><span class="chip">Notifica</span><h2 style="margin-top:8px">Invia a ' + esc(group.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">' + memberCount + ' atleti nel gruppo</p>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<textarea class="input" id="grpNotifText" rows="4" placeholder="Scrivi il messaggio da inviare al gruppo…" maxlength="2000"></textarea>' +
      /* Data e ora di invio: vuote il messaggio parte subito; con data e ora
         resta programmato e parte da solo a quell'ora. */
      '<div class="row wrap" style="gap:8px;align-items:flex-end">' +
      '<label class="field" style="flex:1;min-width:140px;margin:0"><span>Data di invio</span>' +
      '<input class="input" type="date" id="grpNotifDate"></label>' +
      '<label class="field" style="flex:1;min-width:120px;margin:0"><span>Ora di invio</span>' +
      '<input class="input" type="time" id="grpNotifTime"></label>' +
      '</div>' +
      '<p class="hint" style="margin:0">Senza data il messaggio parte subito. Con data e ora resta programmato e parte da solo.</p>' +
      '<div class="chan-pills">' +
      '<label class="chan-pill"><input type="checkbox" data-grp-channel="email"> Email</label>' +
      '<label class="chan-pill"><input type="checkbox" data-grp-channel="telegram"> Telegram</label>' +
      '<label class="chan-pill"><input type="checkbox" data-grp-channel="whatsapp"> WhatsApp</label>' +
      '</div>' +
      '<p class="hint" style="margin:0">Il messaggio compare sempre nell’app; i canali spuntati inviano una copia a chi li ha attivati.</p>' +
      '</div>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
      '<button class="btn primary" data-act="sendGroupNotif" data-id="' + esc(gid) + '">Invia notifica</button></div>');
  }

  function saveNewGroup() {
    var nameInput = $('#grpName');
    var name = nameInput ? nameInput.value.trim() : '';
    if (!name || name.length < 2) { toast('Nome gruppo non valido (minimo 2 caratteri)', true); return; }
    var checks = document.querySelectorAll('input[name="grpAth"]:checked');
    var ids = Array.prototype.map.call(checks, function (c) { return c.value; });
    api('POST', '/api/groups', { name: name, ids: ids }).then(function (r) {
      if (r.ok) {
        S.groups = r.groups || S.groups;
        closeModal(); save(); render(); toast('Gruppo "' + name + '" creato');
      } else { toast(r.error || 'Errore creazione gruppo', true); }
    });
  }

  function saveRenameGroup(el) {
    var gid = el.getAttribute('data-id');
    var nameInput = $('#grpRenameName');
    var name = nameInput ? nameInput.value.trim() : '';
    if (!name || name.length < 2) { toast('Nome non valido', true); return; }
    api('PUT', '/api/groups', { id: gid, name: name }).then(function (r) {
      if (r.ok) {
        var g = (S.groups || []).find(function (x) { return x.id === gid; });
        if (g) g.name = name;
        closeModal(); save(); render(); toast('Gruppo rinominato');
      } else { toast(r.error || 'Errore', true); }
    });
  }

  function sendGroupNotif(el) {
    var gid = el.getAttribute('data-id');
    var textInput = $('#grpNotifText');
    var text = textInput ? textInput.value.trim() : '';
    if (!text) { toast('Scrivi prima il messaggio', true); return; }
    var dateInput = $('#grpNotifDate');
    var timeInput = $('#grpNotifTime');
    var schedDate = dateInput ? dateInput.value : '';
    var schedTime = timeInput ? timeInput.value : '';
    if ((schedDate && !schedTime) || (!schedDate && schedTime)) {
      toast('Scegli sia la data sia l’ora di invio', true); return;
    }
    var picked = Array.prototype.map.call(document.querySelectorAll('[data-grp-channel]:checked'), function (input) {
      return input.getAttribute('data-grp-channel');
    });
    var kind = picked.indexOf('email') >= 0 ? 'email' : 'message';
    var payload = { groupId: gid, text: text, kind: kind, channels: picked };
    if (schedDate) { payload.scheduledDate = schedDate; payload.scheduledTime = schedTime; }
    api('POST', '/api/notify-group', payload).then(function (r) {
      if (r.ok) {
        /* Programmato: il messaggio resta in attesa e non nascono notifiche
           finché non arriva l'ora scelta. */
        if (r.scheduled) {
          if (r.scheduledMessage) {
            S.scheduledNotifs = (S.scheduledNotifs || []).concat([r.scheduledMessage]);
          }
          closeModal(); render();
          toast('Messaggio programmato per il ' + schedDate + ' alle ' + schedTime);
          return;
        }
        /* il server restituisce le notifiche realmente create e le ha già
           salvate: non serve un altro salvataggio dello stato */
        if (Array.isArray(r.notifications)) {
          S.notifications = (S.notifications || []).concat(r.notifications);
        }
        var extra = '';
        if (r.delivered) {
          var parts = Object.keys(r.delivered).map(function (channel) {
            return channel + ' ' + (r.delivered[channel].ok || 0) + ' ok';
          });
          if (parts.length) extra = ' · ' + parts.join(', ');
        }
        closeModal(); render(); toast('Notifica inviata a ' + (r.sent || 0) + ' atleti' + extra);
      } else { toast(r.error || 'Errore invio notifica', true); }
    }).catch(function (error) { toast((error && error.message) || 'Errore invio notifica', true); });
  }

  /* Annulla un messaggio programmato prima dell'invio: sparisce e non lascia
     notifiche. */
  function cancelScheduledGroup(el) {
    var id = el.getAttribute('data-group-sched-cancel');
    api('POST', '/api/notify-group/cancel', { id: id }).then(function (r) {
      if (r.ok) {
        S.scheduledNotifs = Array.isArray(r.scheduledNotifs)
          ? r.scheduledNotifs
          : (S.scheduledNotifs || []).filter(function (item) { return item && item.id !== id; });
        render(); toast('Programmazione annullata');
      } else { toast(r.error || 'Errore annullamento', true); }
    }).catch(function (error) { toast((error && error.message) || 'Errore annullamento', true); });
  }


  /* ===================== vista: ricette ===================== */
  function renderRicette() {
    var host = $('#view-ricette');
    var recipes = S.recipes || [];
    var cards = recipes.map(function (r) {
      var ingNames = (r.ingredients || []).map(function (ing) {
        var f = foodById(ing.foodId);
        return esc(f ? f.name : ing.foodId) + ' ' + ing.grams + 'g';
      }).join(', ');
      var macros = r.macros || { kcal: 0, p: 0, c: 0, fat: 0 };
      return '<div class="card" data-recipe-id="' + esc(r.id) + '">' +
        '<div class="card-head"><div><h2>' + esc(r.name) + '</h2>' +
        '<div class="hint">' + esc(r.description || '') + ' · ' + (r.servings || 1) + ' porzioni</div></div>' +
        '<div class="row wrap">' +
        '<button class="btn ghost sm danger" data-recipe-del="' + esc(r.id) + '">Elimina</button>' +
        '</div></div>' +
        '<div class="card-body"><div class="hint" style="margin-bottom:6px"><b>Ingredienti:</b> ' + ingNames + '</div>' +
        '<div class="food-macros"><b>' + macros.kcal + ' kcal</b> · P ' + macros.p + 'g · C ' + macros.c + 'g · G ' + macros.fat + 'g (totale)</div>' +
        (r.instructions ? '<div class="hint" style="margin-top:8px">' + esc(r.instructions) + '</div>' : '') +
        '</div></div>';
    }).join('') || '<div class="empty-box">Nessuna ricetta creata. Crea la prima ricetta per comporre pasti.</div>';

    host.innerHTML = '<div class="page-head"><div><h1>Ricette</h1><div class="sub">Componi pasti con ingredienti e calcolo automatico dei macros.</div></div>' +
      (can('recipes:write') ? '<button class="btn primary" data-act="newRecipe">+ Nuova ricetta</button>' : '') + '</div>' +
      (can('recipes:write') ? '<p class="notice">Ricarica la pagina per modificare le ricette.</p>' : '') +
      '<div class="card"><div class="card-head"><div><h2>Ricette create</h2><div class="hint">' + recipes.length + ' ricette</div></div></div>' +
      cards + '</div>';
    if (!can('recipes:write')) lockWrites(host, RECIPE_WRITE_CONTROLS);
  }

  /* ===================== vista: analytics ===================== */
  function renderAnalytics() {
    var host = $('#view-analytics');
    api('GET', '/api/analytics').then(function (data) {
      var analytics = (data && data.analytics) || [];
      var rows = analytics.map(function (a) {
        var adherence = a.adherenceCounts || { low: 0, medium: 0, high: 0 };
        var recorded = adherence.low + adherence.medium + adherence.high;
        var total = recorded || 1;
        var highPct = Math.round(adherence.high / total * 100);
        return '<div class="list-row">' +
          '<div class="grow"><b>' + esc(a.name) + '</b>' +
          '<div class="hint">' + a.checkinCount + ' check-in · energia media ' + (a.avgEnergy || 'n/d') + ' · sonno medio ' + (a.avgSleep || 'n/d') + 'h' +
          (a.weightTrend != null ? ' · peso ' + (a.weightTrend > 0 ? '+' : '') + a.weightTrend + ' kg' : '') +
          ' · kcal oggi ' + (a.todayKcal || 0) + '</div>' +
          '<div class="hint">' + (recorded ? 'Aderenza: ' + highPct + '% alta · ' + Math.round(adherence.medium / total * 100) + '% media · ' + Math.round(adherence.low / total * 100) + '% bassa' : 'Aderenza non valutabile: nessun check-in con aderenza registrata') + '</div></div>' +
          '<button class="btn ghost sm" data-athlete="' + esc(a.id) + '">Dettagli</button>' +
          '</div>';
      }).join('') || '<div class="empty">Nessun atleta.</div>';

      host.innerHTML = '<div class="page-head"><div><h1>Analytics</h1><div class="sub">Panoramica aderenza, energia, sonno e peso degli atleti.</div></div>' +
        '<button class="btn ghost sm" data-act="refreshAnalytics">Aggiorna</button></div>' +
        '<div class="card"><div class="card-head"><div><h2>Panoramica atleti</h2><div class="hint">' + analytics.length + ' atleti</div></div></div>' + rows + '</div>';
    }).catch(function (e) {
      host.innerHTML = '<div class="empty-box">Errore caricamento analytics: ' + esc(e.message || '') + '</div>';
    });
  }

  function checkAchievements(a) {
    if (!a || !a.achievements) return;
    ACHIEVEMENTS.forEach(function (ach) {
      if (a.achievements.indexOf(ach.id) >= 0) return; // already earned
      try {
        if (ach.condition(a)) {
          a.achievements.push(ach.id);
          toast('🏆 Nuovo traguardo: ' + ach.name + ' ' + ach.icon);
        }
      } catch (e) { /* condition failed */ }
    });
  }

  function achievementsCard(a) {
    var earned = a.achievements || [];
    var total = ACHIEVEMENTS.length;
    var pct = Math.round(earned.length / total * 100);
    var badges = ACHIEVEMENTS.map(function (ach) {
      var isEarned = earned.indexOf(ach.id) >= 0;
      return '<div class="achievement' + (isEarned ? ' earned' : '') + '">' +
        '<span class="ach-icon">' + ach.icon + '</span> ' +
        '<span class="ach-name">' + esc(ach.name) + '</span>' +
        (isEarned ? '' : '<div class="ach-desc">' + esc(ach.desc) + '</div>') +
        '</div>';
    }).join('');
    return '<div class="card"><div class="card-head"><h2>Traguardi</h2><div class="hint">' + earned.length + ' / ' + total + ' (' + pct + '%)</div></div>' +
      '<div class="card-body">' +
      '<div class="bar" style="margin-bottom:10px"><i style="width:' + pct + '%"></i></div>' +
      badges + '</div></div>';
  }
  function weightGoalCard(a) {
    var wg = a.weightGoal;
    var current = a.weight || 0;
    var target = wg ? wg.target : null;
    return '<div class="card"><div class="card-head"><h2>Obiettivo peso</h2><div class="hint">' + (wg ? 'Target: ' + target + ' kg' : 'Nessun obiettivo') + '</div></div>' +
      '<div class="card-body">' +
      (wg ? '<div style="margin-bottom:8px"><b>Peso attuale:</b> ' + current + ' kg · <b>Target:</b> ' + target + ' kg' +
        (wg.dailyDeficit ? '<br><b>Deficit giornaliero:</b> ' + wg.dailyDeficit + ' kcal' : '') + '</div>' : '') +
      '<div class="row wrap" style="gap:8px">' +
      '<input class="input" id="wgTarget" type="number" min="30" max="150" placeholder="Peso target (kg)" style="max-width:140px">' +
      '<input class="input" id="wgDeadline" type="date" style="max-width:160px">' +
      '<button class="btn primary sm" data-act="setWeightGoal">Imposta</button>' +
      '</div></div></div>';
  }

  function carbPeriodizationCard(a) {
    var cp = a.carbPeriodization || { enabled: false, method: 'moderate' };
    return '<div class="card"><div class="card-head"><h2>Periodizzazione carboidrati</h2><div class="hint">' + (cp.enabled ? 'Attiva' : 'Disattivata') + '</div></div>' +
      '<div class="card-body">' +
      '<div class="row wrap" style="gap:8px">' +
      '<label class="row" style="gap:6px"><input type="checkbox" id="cpEnabled"' + (cp.enabled ? ' checked' : '') + '> Attiva</label>' +
      '<select class="input" id="cpMethod" style="max-width:160px">' +
      '<option value="conservative"' + (cp.method === 'conservative' ? ' selected' : '') + '>Conservativo</option>' +
      '<option value="moderate"' + (cp.method === 'moderate' ? ' selected' : '') + '>Moderato</option>' +
      '<option value="aggressive"' + (cp.method === 'aggressive' ? ' selected' : '') + '>Aggressivo</option>' +
      '</select>' +
      '<button class="btn primary sm" data-act="setCarbPeriodization">Salva</button>' +
      '</div></div></div>';
  }

  function renderMio() {
    var host = $('#view-mio');
    var a = athlete() || (S.athletes && S.athletes[0]);
    if (!a) { host.innerHTML = '<div class="empty-box">Profilo non collegato a questa sessione.</div>'; return; }
    UI.athleteId = a.id;

    var i = UI.day || 0;
    var sc = a.week[i] ? schemeById(a.week[i]) : null;

    host.innerHTML =
      '<div class="page-head">' +
        '<div class="row" style="gap:12px">' +
          '<span class="avatar lg">' + esc(initials(a.name)) + '</span>' +
          '<div><h1>' + esc(a.name) + '</h1>' +
            '<div class="sub">' + (GOALS[a.goal] ? GOALS[a.goal].label : '') + ' · base ' + a.base + ' kcal</div></div>' +
        '</div>' +
        '<div class="head-tools"><button class="btn" data-act="printDay">Stampa</button></div>' +
      '</div>' +
      '<div class="card"><div class="card-head"><h2>La tua settimana</h2></div>' + weekStrip(a) + '</div>' +
      (sc ? roDay(a, sc, i)
        : '<div class="card"><div class="section-title" style="margin:0">' + DAYS_FULL[i] + '</div><h2>Giorno libero</h2>' +
          '<p class="hint">Il coach non ha assegnato un piano a questo giorno.</p></div>') +
      checkinCard(a) +
      messagesCard(a) +
      foodLogCard(a) +
      remainingMealsCard(a) +
      carbCodesCard(a) +
      hydrationCard(a) +
      achievementsCard(a) +
      weightGoalCard(a) +
      carbPeriodizationCard(a) +
      notificationsCard(a) +
      integrationsCard(a) +
      passwordCard(a);
  }

  function foodLogCard(a) {
    var todayLogs = (a.foodLog || []).filter(function (l) { return l.date === today(); });
    var totalKcal = todayLogs.reduce(function (s, l) { return s + (l.kcal || 0); }, 0);
    var totalP = todayLogs.reduce(function (s, l) { return s + (l.p || 0); }, 0);
    var totalC = todayLogs.reduce(function (s, l) { return s + (l.c || 0); }, 0);
    var totalF = todayLogs.reduce(function (s, l) { return s + (l.fat || 0); }, 0);
    var rows = todayLogs.slice().reverse().map(function (l) {
      return '<div class="list-row"><div class="grow"><b>' + esc(l.foodName) + '</b>' +
        '<div class="hint">' + l.grams + 'g · ' + l.meal + ' · ' + l.time + ' · ' + l.kcal + ' kcal</div></div>' +
        '<button class="btn ghost sm danger" data-del-foodlog="' + esc(l.id) + '">×</button></div>';
    }).join('') || '<div class="empty">Nessun pasto registrato oggi.</div>';
    return '<div class="card"><div class="card-head"><h2>Diario alimentare oggi</h2><div class="hint">' + totalKcal + ' kcal · P ' + totalP.toFixed(1) + 'g · C ' + totalC.toFixed(1) + 'g · G ' + totalF.toFixed(1) + 'g</div></div>' +
      '<div class="card-body">' +
      '<div class="row wrap" style="gap:8px;margin-bottom:10px">' +
      '<input class="input grow" id="foodLogSearch" placeholder="Cerca alimento…" style="max-width:200px">' +
      '<input class="input" id="barcodeInput" placeholder="Codice a barre…" style="max-width:140px">' +
      '<button class="btn ghost sm" data-act="scanBarcode">Barcode</button>' +
      '<select class="input" id="foodLogMeal" style="max-width:120px"><option>Colazione</option><option>Spuntino</option><option>Pranzo</option><option>Merenda</option><option>Cena</option><option>Altro</option></select>' +
      '<input class="input num" id="foodLogGrams" type="number" min="1" value="100" style="max-width:80px" placeholder="g">' +
      '<button class="btn primary sm" data-act="logFood">Registra</button>' +
      '</div>' +
      '<div id="foodLogResults" style="max-height:200px;overflow-y:auto;margin-bottom:10px"></div>' +
      rows + '</div></div>';
  }

  /* Pasti rimanenti adattivi: la proposta la calcola la stessa logica pura
     del server (operational-day.js); alla conferma il server la ricalcola
     dal diario vero, quindi qui si mostra e basta. */
  function remainingMealsCard(a) {
    if (!window.FCOperationalDay) return '';
    var day = window.FCOperationalDay.operationalDay({
      athlete: a, schemes: S.schemes, foods: S.foods,
      presets: S.nutritionPresets, date: today()
    });
    var head = '<div class="card"><div class="card-head"><h2>Pasti rimanenti di oggi</h2>' +
      '<div class="hint">' + esc(day.schemeName || 'Nessun piano assegnato') +
      (day.targetKcal ? ' · obiettivo ' + day.targetKcal + ' kcal' : '') + '</div></div><div class="card-body">' +
      '<label class="list-row" style="cursor:pointer"><input type="checkbox" data-auto-load' +
      (a.autoLoad === false ? '' : ' checked') + '><span class="grow"><b>Carico automatico dalla seduta sincronizzata</b>' +
      '<div class="hint">Se la seduta di oggi è più dura del piano, il carico sale da solo e i pasti rimanenti si adattano. Mai abbassato in automatico.</div></span></label>';
    var adjustment = (a.remainingAdjustments || []).find(function (r) { return r && r.date === today(); });
    if (adjustment && adjustment.status === 'confirmed') {
      var confirmedRows = (adjustment.meals || []).map(function (m) {
        return '<div class="list-row"><div class="grow"><b>' + esc(m.name) + '</b>' +
          '<div class="hint">' + m.planned.kcal + ' → ' + m.proposed.kcal + ' kcal · P ' + m.proposed.p +
          'g · C ' + m.proposed.c + 'g · G ' + m.proposed.fat + 'g</div></div>' +
          '<span class="chip ok">' + (m.deltaKcal > 0 ? '+' : '') + m.deltaKcal + ' kcal</span></div>';
      }).join('');
      return head + '<p aria-live="polite"><b>Piano di oggi adattato.</b> Scarto registrato ' +
        adjustment.deviation + ' kcal, ridistribuito sui pasti rimanenti. Il diario già registrato non cambia.</p>' +
        confirmedRows +
        '<div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn ghost sm" data-remaining-meals="undo">Annulla adattamento</button></div></div></div>';
    }
    var proposal = window.FCOperationalDay.remainingMealsProposal(day);
    if (!proposal.available) {
      return head + '<div class="empty">' + esc(proposal.reason) + '</div></div></div>';
    }
    if (adjustment && adjustment.status === 'rejected' && adjustment.deviation === proposal.deviation) {
      return head + '<div class="empty">Proposta rifiutata: il piano di oggi resta quello assegnato. ' +
        'Se registri altro, una nuova proposta può comparire.</div></div></div>';
    }
    var rows = proposal.meals.map(function (m) {
      return '<div class="list-row"><div class="grow"><b>' + esc(m.name) + '</b>' +
        '<div class="hint">' + m.planned.kcal + ' → ' + m.proposed.kcal + ' kcal · P ' + m.proposed.p +
        'g · C ' + m.proposed.c + 'g · G ' + m.proposed.fat + 'g</div></div>' +
        '<span class="chip">' + (m.deltaKcal > 0 ? '+' : '') + m.deltaKcal + ' kcal</span></div>';
    }).join('');
    return head + '<p aria-live="polite">' + esc(proposal.reason) + '</p>' + rows +
      '<p class="hint">' + esc(proposal.note) + ' Confermando, solo i pasti rimanenti cambiano: diario e piano assegnato restano.</p>' +
      '<div class="row wrap" style="gap:8px;margin-top:10px">' +
      '<button class="btn primary sm" data-remaining-meals="confirm">Conferma proposta</button>' +
      '<button class="btn ghost sm" data-remaining-meals="reject">Rifiuta</button></div></div></div>';
  }


  /* Codici carboidrati 72h e disponibilità energetica (tipo Hexis): codici
     per pasto da carichi di oggi/domani/dopodomani, EA da diario e attività
     sincronizzate, massa magra solo se registrata in un test BIA. */
  function carbCodesCard(a) {
    if (!window.FCCarbCodes || !window.FCOperationalDay) return '';
    function datePlus(days) {
      var d = new Date(today() + 'T12:00:00');
      d.setDate(d.getDate() + days);
      return dateStr(d);
    }
    var loads = [0, 1, 2].map(function (offset) {
      return window.FCOperationalDay.operationalDay({
        athlete: a, schemes: S.schemes, foods: S.foods, presets: S.nutritionPresets, date: datePlus(offset)
      }).load;
    });
    var codes = window.FCCarbCodes.codes72(loads);
    var labels = ['Oggi', 'Domani'];
    var rows = codes.days.map(function (day) {
      return '<div class="list-row"><div class="grow"><b>' + labels[day.offset] + '</b> · carico ' + esc(day.load) +
        '<div class="hint">' + day.meals.map(function (m) { return esc(m.meal) + ': <b>' + esc(m.code) + '</b>'; }).join(' · ') + '</div></div></div>';
    }).join('');
    var intake = (a.foodLog || []).filter(function (l) { return l.date === today(); })
      .reduce(function (sum, l) { return sum + (Number(l.kcal) || 0); }, 0);
    var exercise = (a.activities || []).filter(function (x) { return String(x.date || '').slice(0, 10) === today(); })
      .reduce(function (sum, x) { return sum + (Number(x.calories) || 0); }, 0);
    var bia = (a.tests || []).filter(function (t) { return t && t.kind === 'bia' && Number(t.leanMass) > 0; })
      .sort(function (x, y) { return String(x.date || '').localeCompare(String(y.date || '')); }).slice(-1)[0];
    var ea = window.FCCarbCodes.energyAvailability({
      intakeKcal: intake, exerciseKcal: exercise,
      leanMassKg: bia ? Number(bia.leanMass) : 0, weightKg: Number(a.weight) || 0
    });
    var eaRow = ea.available
      ? '<div class="list-row"><div class="grow"><b>Disponibilità energetica oggi: ' + ea.value + ' ' + esc(ea.perKg) + '</b>' +
        (ea.band ? ' <span class="chip' + (ea.band === 'adeguata' ? ' ok' : '') + '">' + esc(ea.band) + '</span>' : '') +
        '<div class="hint">Introito ' + ea.intakeKcal + ' kcal − esercizio ' + ea.exerciseKcal + ' kcal, base: ' + esc(ea.basis) + '. ' + esc(ea.note) + '</div></div></div>'
      : '<div class="empty">' + esc(ea.reason) + '</div>';
    return '<div class="card"><div class="card-head"><h2>Codici carboidrati prossime 72 ore</h2>' +
      '<div class="hint">' + esc(codes.source) + '</div></div><div class="card-body">' +
      '<p class="hint">Basso, medio, alto o carico per pasto: la cena sale prima di una giornata dura, il giorno di gara è carico. Il piano assegnato resta quello del coach.</p>' +
      rows + eaRow + '</div></div>';
  }

  function remainingMealsAction(el) {
    var act = el.getAttribute('data-remaining-meals');
    if (el.disabled) return;
    el.disabled = true;
    var target = athlete() || (S.athletes && S.athletes[0]);
    api('POST', '/api/product/remaining-meals', { action: act, date: today(), athleteId: target && target.id }).then(function (r) {
      var a = target;
      if (a && r.remainingAdjustments) a.remainingAdjustments = r.remainingAdjustments;
      render();
      toast(act === 'confirm' ? 'Pasti rimanenti adattati' : act === 'reject' ? 'Proposta rifiutata: piano invariato' : 'Adattamento annullato');
    }).catch(function (e) {
      el.disabled = false;
      toast(e.message || 'Operazione non riuscita', true);
    });
  }


  /* Vista coach: giorno operativo di oggi, proposta e storico adattamenti.
     Stessa logica pura del server; le azioni passano dalla stessa rotta, che
     ricalcola e registra chi ha confermato. */
  function operationalCoachCard(a) {
    if (!window.FCOperationalDay || !isStaff()) return '';
    var day = window.FCOperationalDay.operationalDay({
      athlete: a, schemes: S.schemes, foods: S.foods,
      presets: S.nutritionPresets, date: today()
    });
    var proposal = window.FCOperationalDay.remainingMealsProposal(day);
    var adjustment = (a.remainingAdjustments || []).find(function (r) { return r && r.date === today(); });
    var status = adjustment
      ? (adjustment.status === 'confirmed' ? 'Adattamento confermato' : 'Proposta rifiutata') +
        ' da ' + esc(adjustment.by || '') + ' · scarto ' + adjustment.deviation + ' kcal, applicato ' + adjustment.applied + ' kcal'
      : proposal.available
        ? 'Proposta in attesa: scarto ' + proposal.deviation + ' kcal (' + esc(proposal.source) + ')'
        : esc(proposal.reason);
    var history = (a.remainingAdjustments || []).slice().reverse().slice(0, 7).map(function (r) {
      return '<div class="list-row"><div class="grow"><b>' + esc(r.date) + '</b>' +
        '<div class="hint">' + (r.status === 'confirmed' ? 'confermato' : 'rifiutato') + ' da ' + esc(r.by || '') +
        ' · scarto ' + r.deviation + ' kcal · applicato ' + r.applied + ' kcal' +
        (r.residual ? ' · residuo ' + r.residual + ' kcal' : '') + '</div></div></div>';
    }).join('') || '<div class="empty">Nessun adattamento registrato finora.</div>';
    var actions = proposal.available && !(adjustment && adjustment.status === 'confirmed')
      ? '<div class="row wrap" style="gap:8px;margin-top:10px">' +
        '<button class="btn primary sm" data-remaining-meals="confirm">Conferma per l’atleta</button>' +
        '<button class="btn ghost sm" data-remaining-meals="reject">Rifiuta</button></div>'
      : adjustment && adjustment.status === 'confirmed'
        ? '<div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn ghost sm" data-remaining-meals="undo">Annulla adattamento</button></div>'
        : '';
    return '<div class="card"><div class="card-head"><h2>Giorno operativo e pasti rimanenti</h2>' +
      '<div class="hint">oggi · ' + esc(day.load) + ' · ' + esc(day.schemeName || 'nessun piano') + '</div></div>' +
      '<div class="card-body">' +
      '<p>Obiettivo <b>' + day.targetKcal + ' kcal</b> · pianificate ' + day.plannedTotal.kcal +
      ' · registrate ' + day.loggedTotal.kcal + ' (' + day.loggedEntries + ' voci)' +
      (day.sessionChange ? ' · seduta cambiata da «' + esc(day.sessionChange.from) + '» a «' + esc(day.sessionChange.to) + '»' : '') +
      '</p><p aria-live="polite">' + status + '</p>' + actions +
      '<h3 style="margin-top:14px">Storico adattamenti</h3>' + history +
      '</div></div>';
  }


  /* Piano collettivo: scegli giorno e schema, guarda le differenze per
     atleta, escludi le eccezioni, conferma una volta. */
  function groupPlanModal(groupId) {
    var group = (S.groups || []).find(function (g) { return g.id === groupId; });
    if (!group) return;
    var dayOptions = DAYS_FULL.map(function (name, i) {
      return '<option value="' + i + '">' + esc(name) + '</option>';
    }).join('');
    var schemeOptions = (S.schemes || []).map(function (sc) {
      return '<option value="' + esc(sc.id) + '">' + esc(sc.name) + ' · ' + esc(LOADS[sc.load] ? LOADS[sc.load].label : sc.load) + '</option>';
    }).join('');
    openModal(
      '<div class="row between"><div><span class="chip">Gruppo</span><h2 style="margin-top:8px">Piano collettivo · ' + esc(group.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<label class="field"><span>Giorno</span><select class="input" id="groupPlanDay">' + dayOptions + '</select></label>' +
      '<label class="field"><span>Schema</span><select class="input" id="groupPlanScheme">' + schemeOptions + '</select></label>' +
      '<div id="groupPlanPreview" aria-live="polite"><div class="empty">Scegli giorno e schema, poi guarda l’anteprima.</div></div>' +
      '<div class="row wrap" style="justify-content:flex-end;gap:8px">' +
      '<button class="btn" data-close>Annulla</button>' +
      '<button class="btn ghost" data-group-plan-preview="' + esc(groupId) + '">Anteprima differenze</button>' +
      '<button class="btn primary" data-group-plan-confirm="' + esc(groupId) + '" disabled>Conferma per il gruppo</button>' +
      '</div></div>',
      'Piano collettivo'
    );
  }

  function groupPlanPreview(el) {
    var groupId = el.getAttribute('data-group-plan-preview');
    var index = Number(($('#groupPlanDay') || {}).value || 0);
    var schemeId = ($('#groupPlanScheme') || {}).value || '';
    el.disabled = true;
    api('POST', '/api/groups/plan', { groupId: groupId, index: index, schemeId: schemeId }).then(function (r) {
      var host = $('#groupPlanPreview');
      if (host) {
        host.innerHTML = '<p><b>' + esc(r.schemeName) + '</b> · ' + r.changed + ' atleti cambiano schema. ' +
          'Togli la spunta a chi deve restare com’è (eccezione).</p>' +
          (r.rows || []).map(function (row) {
            return '<label class="list-row" style="cursor:pointer"><input type="checkbox" data-group-plan-include="' +
              esc(row.athleteId) + '"' + (row.missing ? ' disabled' : ' checked') + '>' +
              '<span class="grow"><b>' + esc(row.name) + '</b><div class="hint">' +
              (row.missing ? 'atleta non trovato' : 'ora: ' + esc(row.currentSchemeName) + ' · ' + esc(row.mode) +
                (row.changed ? ' · cambia' : ' · già questo schema')) + '</div></span></label>';
          }).join('');
      }
      var confirm = document.querySelector('[data-group-plan-confirm]');
      if (confirm) confirm.disabled = false;
      el.disabled = false;
    }).catch(function (e) { el.disabled = false; toast(e.message || 'Anteprima non riuscita', true); });
  }

  function groupPlanConfirm(el) {
    var groupId = el.getAttribute('data-group-plan-confirm');
    var index = Number(($('#groupPlanDay') || {}).value || 0);
    var schemeId = ($('#groupPlanScheme') || {}).value || '';
    var excludeIds = [];
    document.querySelectorAll('[data-group-plan-include]').forEach(function (box) {
      if (!box.checked) excludeIds.push(box.getAttribute('data-group-plan-include'));
    });
    if (el.disabled) return;
    el.disabled = true;
    api('POST', '/api/groups/plan', { groupId: groupId, index: index, schemeId: schemeId, confirm: true, excludeIds: excludeIds })
      .then(function (r) {
        (r.rows || []).forEach(function (row) {
          if (row.excluded || row.missing) return;
          var athlete = athleteById(row.athleteId);
          if (athlete) {
            if (!Array.isArray(athlete.week)) athlete.week = ['', '', '', '', '', '', ''];
            athlete.week[index] = schemeId;
            athlete.nutritionMode = 'manuale';
          }
        });
        if (r.notifications && r.notifications.length) {
          S.notifications = (S.notifications || []).concat(r.notifications);
        }
        closeModal();
        render();
        toast('Piano collettivo applicato a ' + r.updated + ' atleti (' + r.changed + ' cambiati, ' + r.excluded + ' eccezioni)');
      }).catch(function (e) { el.disabled = false; toast(e.message || 'Applicazione non riuscita', true); });
  }


  /* Lista della spesa aggregata del gruppo (chef/buffet): settimana o un
     giorno, quantità sommate e allergeni dichiarati in vista. */
  function groupShoppingModal(groupId) {
    var group = (S.groups || []).find(function (g) { return g.id === groupId; });
    if (!group) return;
    var dayOptions = '<option value="">Settimana intera</option>' + DAYS_FULL.map(function (name, i) {
      return '<option value="' + i + '">' + esc(name) + '</option>';
    }).join('');
    openModal(
      '<div class="row between"><div><span class="chip">Gruppo</span><h2 style="margin-top:8px">Lista spesa · ' + esc(group.name) + '</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid" style="gap:12px;margin-top:12px">' +
      '<label class="field"><span>Periodo</span><select class="input" id="groupShoppingDay">' + dayOptions + '</select></label>' +
      '<div id="groupShoppingList" aria-live="polite"><div class="empty">Carico la lista aggregata…</div></div>' +
      '<div class="row wrap" style="justify-content:flex-end;gap:8px">' +
      '<button class="btn" data-close>Chiudi</button>' +
      '<button class="btn ghost" data-group-shopping-load="' + esc(groupId) + '">Aggiorna</button>' +
      '<button class="btn primary" data-group-shopping-copy>Copia lista</button>' +
      '</div></div>',
      'Lista spesa gruppo'
    );
    groupShoppingLoad(groupId);
  }

  function groupShoppingLoad(groupId) {
    var day = ($('#groupShoppingDay') || {}).value;
    var query = '/api/groups/shopping?groupId=' + encodeURIComponent(groupId) +
      (day === '' || day == null ? '' : '&index=' + encodeURIComponent(day));
    api('GET', query).then(function (r) {
      var host = $('#groupShoppingList');
      if (!host) return;
      host.setAttribute('data-shopping-text', r.text || '');
      var allergenNames = Object.keys(r.allergens || {});
      var allergenHtml = allergenNames.length
        ? '<p><b>Allergeni dichiarati:</b> ' + allergenNames.map(function (name) {
            return esc(name) + ' (' + esc((r.allergens[name] || []).join(', ')) + ')';
          }).join(' · ') + '</p>'
        : '<p class="hint">Nessun allergene dichiarato dai membri.</p>';
      host.innerHTML = '<p class="hint">' + r.members + ' atleti · ' + (r.items || []).length + ' alimenti</p>' +
        allergenHtml +
        ((r.items || []).length ? (r.items || []).map(function (item) {
          return '<div class="list-row"><div class="grow"><b>' + esc(item.name) + '</b>' +
            '<div class="hint">' + esc(item.category) + '</div></div>' +
            '<span class="chip">' + item.grams + ' ' + esc(item.unit) + '</span></div>';
        }).join('') : '<div class="empty">Nessun alimento: nessun piano assegnato nel periodo.</div>');
    }).catch(function (e) { toast(e.message || 'Lista non riuscita', true); });
  }

  function hydrationCard(a) {
    var todayHyd = (a.hydration || []).filter(function (l) { return l.date === today(); });
    var totalMl = todayHyd.reduce(function (s, l) { return s + (l.amount || 0); }, 0);
    var goal = 2000; // 2L default
    var pct = Math.min(100, Math.round(totalMl / goal * 100));
    return '<div class="card"><div class="card-head"><h2>Idratazione oggi</h2><div class="hint">' + totalMl + ' / ' + goal + ' ml (' + pct + '%)</div></div>' +
      '<div class="card-body">' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="row wrap" style="gap:8px">' +
      '<button class="btn ghost sm" data-act="addHydration" data-amount="250">+250ml</button>' +
      '<button class="btn ghost sm" data-act="addHydration" data-amount="500">+500ml</button>' +
      '<button class="btn ghost sm" data-act="addHydration" data-amount="750">+750ml</button>' +
      '</div></div></div>';
  }

  function integrationSyncLabel(integration) {
    if (!integration || !integration.lastSyncedAt) return 'Mai sincronizzato';
    var date = new Date(integration.lastSyncedAt);
    return isNaN(date.getTime()) ? 'Ultima sincronizzazione non disponibile' : 'Ultima sincronizzazione: ' + date.toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
  }

  function integrationsCard(a) {
    if (ROLE !== 'atleta') return '';
    var ints = a.integrations || {};
    var stravaConnected = ints.strava && ints.strava.connected;
    var intervalsConnected = ints.intervals && ints.intervals.connected;
    var stravaBusy = UI.activitySync === 'strava';
    var intervalsBusy = UI.activitySync === 'intervals';
    var stravaRow = stravaConnected
      ? '<div class="integration-row"><div><b>Strava</b><div class="hint">Connesso come ' + esc(ints.strava.athleteName || 'atleta') + ' · ' + esc(integrationSyncLabel(ints.strava)) + '</div></div>' +
        '<div class="row wrap"><button class="btn primary sm integration-sync" data-act="syncActivities" data-provider="strava"' + (stravaBusy ? ' disabled' : '') + '>' + (stravaBusy ? 'Sincronizzazione…' : 'Sincronizza') + '</button>' +
        '<button class="btn ghost sm danger integration-sync" data-act="stravaDisconnect">Disconnetti</button></div></div>'
      : '<div class="integration-row"><div><b>Strava</b><div class="hint">Collega il tuo account per sincronizzare le attività</div></div>' +
        '<button class="btn primary sm integration-sync" data-act="stravaConnect">Collega</button></div>';
    var intervalsRow = intervalsConnected
      ? '<div class="integration-row"><div><b>Intervals.icu</b><div class="hint">Connesso' + (ints.intervals.athleteId ? ' · atleta ' + esc(ints.intervals.athleteId) : '') + ' · ' + esc(integrationSyncLabel(ints.intervals)) + '</div></div>' +
        '<div class="row wrap"><button class="btn primary sm integration-sync" data-act="syncActivities" data-provider="intervals"' + (intervalsBusy ? ' disabled' : '') + '>' + (intervalsBusy ? 'Sincronizzazione…' : 'Sincronizza') + '</button>' +
        '<button class="btn ghost sm danger integration-sync" data-act="intervalsDisconnect">Disconnetti</button></div></div>'
      : '<div class="integration-row"><div><b>Intervals.icu</b><div class="hint">Collega una API key privata per sincronizzare le attività</div></div>' +
        '<button class="btn primary sm integration-sync" data-act="intervalsConnect">Collega</button></div>';
    var manualProviders = '<div class="integration-row"><div><b>Garmin Connect, Wahoo e TrainingPeaks</b>' +
      '<div class="hint">Garmin ha il collegamento diretto con la chiave personale: lo trovi in <b>Profilo → Connessioni</b>. Wahoo e TrainingPeaks non hanno un’API aperta: esporta le attività e importale come file FIT, TCX o CSV.</div></div></div>';
    var activityRows = activityRowsHtml(a, false) || '<div class="empty">Nessuna attività ancora. Sincronizza un provider o importa un file.</div>';
    return '<div class="card"><div class="card-head"><h2>Attività e integrazioni</h2><div class="hint">Le attività sono visibili anche al coach</div></div>' +
      '<div class="card-body"><div class="grid" style="gap:12px">' +
      stravaRow + intervalsRow + manualProviders +
      '<div><b>Importa file attività</b><div class="hint" style="margin:4px 0 8px">FIT, TCX, XML o CSV</div>' +
      '<div class="row wrap"><input type="file" id="fitFile" accept=".fit,.tcx,.xml,.csv" style="display:none">' +
      '<button class="btn ghost sm integration-sync" data-act="uploadActivity">Scegli file…</button></div></div>' +
      '<div><h3>Attività sincronizzate</h3>' + activityRows + '</div>' +
      '</div></div></div>';
  }

  function syncActivities(provider) {
    if (UI.activitySync) return;
    var route = provider === 'strava' ? '/api/strava/sync' : (provider === 'intervals' ? '/api/intervals/sync' : '');
    if (!route) { toast('Provider non supportato', true); return; }
    var targetAthlete = athlete() || (S.athletes && S.athletes[0]);
    UI.activitySync = provider;
    render();
    api('POST', route, {}).then(function (result) {
      if (targetAthlete) {
        targetAthlete.activities = result.activities || [];
        targetAthlete.integrations = targetAthlete.integrations || {};
        targetAthlete.integrations[provider] = targetAthlete.integrations[provider] || {};
        targetAthlete.integrations[provider].lastSyncedAt = result.syncedAt || Date.now();
      }
      toast((result.added || 0) + ' nuove attività sincronizzate · ' + (result.total || 0) + ' totali');
    }).catch(function (error) {
      toast((error && error.message) || 'Sincronizzazione non riuscita', true);
    }).then(function () {
      UI.activitySync = null;
      render();
    });
  }

  function passwordCard(a) {
    if (ROLE !== 'atleta') return '';
    return '<div class="card"><div class="card-head"><h2>La tua password</h2></div>' +
      '<div class="card-body">' +
      '<p class="hint" style="margin:0 0 10px">Cambia la password di accesso al tuo profilo. Il coach resta l\'unico a poterla reimpostare se la dimentichi.</p>' +
      '<div class="grid" style="gap:8px">' +
      '<input class="input" id="athOldPass" type="password" placeholder="Password attuale" autocomplete="current-password">' +
      '<input class="input" id="athNewPass" type="password" placeholder="Nuova password (minimo 8 caratteri)" autocomplete="new-password">' +
      '<button class="btn primary" data-act="athleteChangePass">Cambia password</button>' +
      '</div></div></div>';
  }

  function notificationsCard(a) {
    var notifs = (S.notifications || []).filter(function (n) { return n.to === a.id; });
    if (!notifs.length) return '';
    var unread = notifs.filter(function (n) { return !n.read; }).length;
    /* «Solo da leggere» filtra a schermo: non cancella niente, non tocca le
       notifiche degli altri e si azzera ricaricando l'app. */
    var onlyUnread = !!UI.notifUnreadOnly;
    var visible = onlyUnread ? notifs.filter(function (n) { return !n.read; }) : notifs;
    var rows = visible.slice(-10).reverse().map(function (n) {
      var dateStr = n.created ? new Date(n.created).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      var icon = n.kind === 'email' ? '✉' : '💬';
      /* Un avviso di messaggio si tocca e apre la scheda «Messaggi» sul thread
         con il coach, segnandolo letto; gli altri restano come sono. */
      var body = '<b>' + icon + ' ' + esc(n.text.slice(0, 100)) + (n.text.length > 100 ? '…' : '') + '</b>' +
        '<div class="hint">' + esc(dateStr) + (n.read ? ' · letto' : ' · nuovo') + '</div>';
      return '<div class="list-row" style="' + (n.read ? 'opacity:0.6' : '') + '">' +
        '<div class="grow">' + (n.kind === 'message'
          ? '<button type="button" data-notif-open="' + esc(n.id) + '" style="all:unset;display:block;width:100%;text-align:left;cursor:pointer;color:inherit;font:inherit">' + body + '</button>'
          : body) + '</div>' +
        (!n.read ? '<button class="btn ghost sm" data-notif-read="' + esc(n.id) + '">Segna letto</button>' : '') +
        '</div>';
    }).join('') || '<div class="empty-box">Nessuna notifica da leggere</div>';
    var hint = onlyUnread
      ? (unread ? unread + (unread === 1 ? ' notifica da leggere' : ' notifiche da leggere') : 'Nessuna notifica da leggere')
      : notifs.length + ' messaggi · ' + (unread ? unread + ' da leggere' : 'tutte lette');
    return '<div class="card"><div class="card-head"><div><h2>Notifiche dal coach</h2>' +
      '<div class="hint">' + hint + '</div></div>' +
      '<div class="row wrap" style="align-items:center;gap:8px">' +
      '<label class="row" style="gap:6px;margin:0;font-size:13px;color:var(--muted)"><input type="checkbox" data-notif-unread="1"' + (onlyUnread ? ' checked' : '') + '> Solo da leggere</label>' +
      '<button class="btn ghost sm" data-notif-remove-read="1">Elimina lette</button>' +
      '<button class="btn ghost sm" data-notif-read-all="1">Segna tutte come lette</button></div></div>' + rows + '</div>';
  }

  function roDay(a, sc, i) {
    var p = computeDay(a, sc);
    var mt = macroTargets(a, p.target);
    var diff = p.tot.kcal - p.target;
    var pct = p.target ? Math.round(p.tot.kcal / p.target * 100) : 0;

    var meals = p.meals.map(function (m) {
      return '<div class="meal">' +
        '<div class="meal-head"><span class="meal-name">' + esc(m.name) + '</span>' +
          '<span class="meal-kcal">' + r0(m.kcal) + ' kcal</span></div>' +
        m.items.map(function (it) {
          if (!it.food) return '';
          var alts = it.alts.length
            ? '<div class="alt-row"><span class="hint">oppure</span>' +
              it.alts.map(function (al) {
                return '<span class="alt-btn alt-off">' + esc(al.food.name) + ' ' + al.grams + ' g</span>';
              }).join('') + '</div>'
            : '';
          return '<div class="item-row"><span class="fname">' + esc(it.food.name) + '</span>' +
            '<span class="kcal">' + it.grams + ' g · ' + r0(it.kcal) + ' kcal</span></div>' + alts;
        }).join('') +
      '</div>';
    }).join('');

    return '<section class="card plan-day">' +
      '<div class="day-head">' +
        '<div><div class="section-title day-title">' + DAYS_FULL[i] + '</div><h2>' + esc(sc.name) + '</h2></div>' +
        '<span class="chip"><i class="dot" style="background:' + LOADS[sc.load].color + '"></i>' + LOADS[sc.load].label + '</span>' +
      '</div>' +
      '<div class="summary"><span class="big">' + r0(p.tot.kcal) + ' kcal</span>' +
        '<span class="hint">obiettivo ' + r0(p.target) + ' · ' + (diff >= 0 ? '+' : '') + r0(diff) + ' kcal</span></div>' +
      '<div class="bar' + (p.tot.kcal > p.target * 1.03 ? ' over' : '') + '"><i style="width:' + clamp(pct, 0, 100) + '%"></i></div>' +
      '<div class="macros">' +
        macroBox('Proteine', p.tot.p, mt.p) +
        macroBox('Carboidrati', p.tot.c, mt.c) +
        macroBox('Grassi', p.tot.fat, mt.f) +
      '</div>' +
      (sc.rule ? '<p class="hint">' + esc(sc.rule) + '</p>' : '') +
      '<div class="plan-meals">' + meals + '</div>' +
    '</section>';
  }

  function checkinCard(a) {
    var last = (a.log || []).slice(-1)[0];
    return '<div class="card">' +
      '<div class="card-head"><h2>Check-in</h2>' +
        (last ? '<span class="hint" style="margin:0">ultimo ' + esc(last.date) + (last.weight ? ' · ' + last.weight + ' kg' : '') + '</span>' : '') +
      '</div>' +
      '<div class="grid g2">' +
        field('Peso di oggi (kg)', '<input class="input num" id="mioWeight" type="number" min="30" max="150" step="0.1" value="' + (a.weight || '') + '">') +
        field('Energia percepita', '<select class="input" id="mioEnergy"><option value="">Non indicata</option><option value="1">1 · Molto bassa</option><option value="2">2 · Bassa</option><option value="3">3 · Nella norma</option><option value="4">4 · Buona</option><option value="5">5 · Ottima</option></select>') +
        field('Sonno (ore)', '<input class="input num" id="mioSleep" type="number" min="0" max="24" step="0.5" placeholder="es. 8">') +
        field('Aderenza al piano', '<select class="input" id="mioAdherence"><option value="">Non indicata</option><option value="low">Bassa</option><option value="medium">Media</option><option value="high">Alta</option></select>') +
      '</div>' +
      field('Note facoltative', '<input class="input" id="mioNote" placeholder="appetito, digestione, allenamento…">') +
      '<button class="btn primary" data-act="sendCheckin">Invia check-in</button>' +
    '</div>';
  }

  function messagesCard(a) {
    var list = (a.notes || []).filter(function (n) { return n.vis !== false && !n._deleted; }).slice().reverse().map(function (n) {
      return '<div class="note"><div class="when">' + esc(n.date) + ' · ' + (n.author === 'atleta' ? 'tu' : 'coach') + '</div>' +
        '<div class="txt">' + esc(n.text) + '</div></div>';
    }).join('') || '<div class="empty">Nessun messaggio.</div>';

    return '<div class="card">' +
      '<div class="card-head"><h2>Messaggi con il coach</h2></div>' +
      list +
      '<textarea class="input" id="mioMsg" rows="2" placeholder="Scrivi al coach…"></textarea>' +
      '<button class="btn" data-act="sendMsg" style="margin-top:8px">Invia messaggio</button>' +
    '</div>';
  }

  /* ===================== finestre aggiuntive ===================== */
  function measureModal(a) {
    openModal(
      '<h2>Aggiungi misurazione</h2>' +
      '<div class="grid g2">' +
        field('Data', '<input class="input" id="mDate" type="date" value="' + todayStr() + '">') +
        field('Peso (kg)', '<input class="input num" id="mWeight" type="number" step="0.1" value="' + (a.weight || '') + '">') +
      '</div>' +
      field('Nota', '<input class="input" id="mNote" placeholder="opzionale">') +
      '<div class="row" style="justify-content:flex-end;gap:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" id="mOk">Salva</button>' +
      '</div>'
    );
    $('#mOk').addEventListener('click', function () {
      var w = num($('#mWeight').value, 0);
      a.log = a.log || [];
      a.log.push({
        id: uid('l_'), date: $('#mDate').value || todayStr(),
        weight: w || null, note: $('#mNote').value.trim(), author: 'coach'
      });
      if (w) a.weight = w;
      save(); closeModal(); render(); toast('Misurazione salvata');
    });
  }

  /* ===================== eventi ===================== */
  function onClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    /* I comandi delle viste aggiuntive (extras.js) hanno data-act "x-" e li
       gestisce quel file: qui si ignorano. */
    var own = t.closest('[data-act^="x-"]');
    if (own) return;
    /* Prima del login non c'è stato caricato, ma alcuni comandi della pagina
       di accesso devono funzionare lo stesso: configurazione iniziale
       dell'amministratore e creazione della password del coach. */
    if (!S) {
      var earlyEl = t.closest('[data-act]');
      var earlyName = earlyEl && earlyEl.getAttribute('data-act');
      if (earlyName === 'adminClaim' || earlyName === 'adminClaimSave' || earlyName === 'setupPass') {
        act(earlyName, earlyEl);
      }
      return;
    }

    var closeBtn = t.closest('[data-close]');
    if (closeBtn) { closeModal(); return; }

    var pick = t.closest('[data-pick]');
    if (pick && pickCb) {
      var cb = pickCb;
      pickCb = null;
      closeModal();
      cb(pick.getAttribute('data-pick'));
      return;
    }

    var studyQuery = t.closest('[data-study-query]');
    if (studyQuery) { searchLiterature(studyQuery.getAttribute('data-study-query')); return; }

    var studySave = t.closest('[data-study-save]');
    if (studySave) {
      var foundStudy = UI.researchResults[+studySave.getAttribute('data-study-save')];
      var cleanStudyRow = foundStudy && window.FCEvidence ? window.FCEvidence.cleanStudy(foundStudy) : foundStudy;
      if (cleanStudyRow && !(S.savedStudies || []).some(function (item) { return item.pmid === cleanStudyRow.pmid; })) {
        S.savedStudies = S.savedStudies || [];
        S.savedStudies.unshift(cleanStudyRow);
        save(); render(); toast('Riferimento salvato');
      }
      return;
    }

    var studyRemove = t.closest('[data-study-remove]');
    if (studyRemove) {
      S.savedStudies.splice(+studyRemove.getAttribute('data-study-remove'), 1);
      save(); render();
      return;
    }

    var evidenceUnlink = t.closest('[data-evidence-unlink]');
    if (evidenceUnlink) {
      var evidenceParts = String(evidenceUnlink.getAttribute('data-evidence-unlink') || '').split('|');
      if (evidenceParts.length === 3) saveEvidenceLink(evidenceParts[0], evidenceParts[1], evidenceParts[2], false);
      return;
    }

    var reviewChoice = t.closest('[data-nutrition-review]');
    if (reviewChoice) {
      UI.nutritionReview = reviewChoice.getAttribute('data-nutrition-review');
      renderInbox();
      var selectedReview = $('.review-queue [data-nutrition-review][aria-pressed="true"]');
      if (selectedReview) selectedReview.focus();
      return;
    }
    var reviewAction = t.closest('[data-review-action]');
    if (reviewAction) { transitionNutritionReview(reviewAction); return; }

    var inboxRead = t.closest('[data-inbox-read]');
    if (inboxRead) {
      var readParts = inboxRead.getAttribute('data-inbox-read').split('|');
      var readAthlete = athleteById(readParts[0]);
      var readNote = readAthlete && (readAthlete.notes || []).filter(function (n) { return n.id === readParts[1]; })[0];
      if (readNote) readNote.readAt = todayStr();
      save(); render();
      return;
    }

    var review = t.closest('[data-plan-day][data-plan-person]');
    if (review) {
      var reviewId = review.getAttribute('data-plan-person');
      var reviewDay = Number(review.getAttribute('data-plan-day'));
      if (!athleteById(reviewId) || !Number.isInteger(reviewDay) || reviewDay < 0 || reviewDay >= DAYS_FULL.length) return;
      UI.athleteId = reviewId;
      UI.day = reviewDay;
      UI.tab = 'piano';
      UI.view = 'atleta';
      render();
      requestAnimationFrame(function () {
        if (UI.view !== 'atleta' || UI.athleteId !== reviewId || UI.day !== reviewDay) return;
        var dayButton = $('#view-atleta button.day-btn.on[data-day]');
        if (dayButton) dayButton.focus();
      });
      return;
    }

    var inboxOpen = t.closest('[data-inbox-open]');
    if (inboxOpen) {
      var openParts = inboxOpen.getAttribute('data-inbox-open').split('|');
      var openAthlete = athleteById(openParts[0]);
      if (openAthlete) {
        var openNote = (openAthlete.notes || []).filter(function (n) { return n.id === openParts[1]; })[0];
        var openCheckin = (openAthlete.log || []).filter(function (item) { return item.id === openParts[1]; })[0];
        if (openNote && !openNote.readAt) { openNote.readAt = todayStr(); save(); }
        UI.athleteId = openAthlete.id;
        UI.tab = openCheckin ? 'progressi' : 'note';
        UI.view = 'atleta';
        render();
      }
      return;
    }

    var foodCompareOpen = t.closest('[data-food-compare-open]');
    if (foodCompareOpen) { openFoodCompare(); return; }
    var foodFilterReset = t.closest('[data-food-filter-reset]');
    if (foodFilterReset) {
      UI.foodFilter = { exclude: [], min: {}, max: {} };
      UI.foodLimit = 40;
      render();
      return;
    }
    var foodMore = t.closest('[data-food-more]');
    if (foodMore) {
      UI.foodLimit = (Number(UI.foodLimit) > 0 ? Number(UI.foodLimit) : 40) + 40;
      render();
      return;
    }

    var foodDetails = t.closest('[data-food-details]');
    if (foodDetails) { showFoodDetails(foodDetails.getAttribute('data-food-details')); return; }

    var foodImport = t.closest('[data-food-import]');
    if (foodImport) { importFoodFromRemote(+foodImport.getAttribute('data-food-import')); return; }

    var nav = t.closest('[data-nav]');
    if (nav) {
      closeModal();
      UI.view = nav.getAttribute('data-nav');
      UI.schemeId = null;
      render();
      var heading = $('.main .view.on h1') || $('.main');
      if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
      return;
    }

    var ath = t.closest('[data-athlete]');
    if (ath) {
      UI.athleteId = ath.getAttribute('data-athlete');
      var planDay = ath.getAttribute('data-plan-day');
      UI.tab = ath.getAttribute('data-athlete-tab') || 'piano';
      UI.day = planDay === null ? 0 : Number(planDay);
      UI.view = 'atleta';
      render();
      var heading = $('#view-atleta h1');
      if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
      return;
    }

    var adminTabEl = t.closest('[data-admin-tab]');
    if (adminTabEl) {
      adminLoad(adminTabEl.getAttribute('data-admin-tab'));
      return;
    }
    var adminShortcut = t.closest('[data-admin-shortcut]');
    if (adminShortcut) {
      adminLoad(adminShortcut.getAttribute('data-admin-shortcut'));
      return;
    }

    var tab = t.closest('[data-tab]');
    if (tab) {
      UI.tab = tab.getAttribute('data-tab');
      render();
      var selected = $('#view-atleta.on .athlete-cols-nav [aria-current="page"]');
      if (selected) selected.focus();
      return;
    }

    /* solo i pulsanti del calendario cambiano giorno: il <select> dello schema
       porta data-day per il salvataggio e non deve ridisegnare la vista */
    var day = t.closest('button[data-day]');
    if (day) { UI.day = +day.getAttribute('data-day'); render(); return; }

    var openScheme = t.closest('[data-open-scheme]');
    if (openScheme) {
      UI.schemeId = openScheme.getAttribute('data-open-scheme');
      UI.view = 'schemi';
      render();
      return;
    }

    var pickItem = t.closest('[data-pick-item]');
    if (pickItem) {
      var parts = pickItem.getAttribute('data-pick-item').split('|');
      var sc0 = schemeById(UI.schemeId);
      pickFood(function (foodId) {
        var it = findItem(sc0, { meal: parts[0], item: parts[1] });
        if (it) { it.foodId = foodId; save(); render(); }
      });
      return;
    }

    var addItem = t.closest('[data-add-item]');
    if (addItem) {
      var mealId = addItem.getAttribute('data-add-item');
      pickFood(function (foodId) {
        var sc1 = schemeById(UI.schemeId);
        var m = findMeal(sc1, mealId);
        if (m) { m.items.push({ id: uid('i_'), foodId: foodId, grams: 100, alts: [] }); save(); render(); }
      });
      return;
    }

    var addAlt = t.closest('[data-add-alt]');
    if (addAlt) {
      var seg = addAlt.getAttribute('data-add-alt').split('|');
      pickFood(function (foodId) {
        var sc2 = schemeById(UI.schemeId);
        var it2 = findItem(sc2, { meal: seg[0], item: seg[1] });
        if (it2) {
          it2.alts = it2.alts || [];
          it2.alts.push({ foodId: foodId, grams: it2.grams });
          save(); render();
        }
      });
      return;
    }

    var delItem = t.closest('[data-del-item]');
    if (delItem) {
      var s2 = delItem.getAttribute('data-del-item').split('|');
      var sc3 = schemeById(UI.schemeId);
      var m3 = findMeal(sc3, s2[0]);
      if (m3) { m3.items = m3.items.filter(function (i) { return i.id !== s2[1]; }); save(); render(); }
      return;
    }

    var delAlt = t.closest('[data-del-alt]');
    if (delAlt) {
      var s3 = delAlt.getAttribute('data-del-alt').split('|');
      var sc4 = schemeById(UI.schemeId);
      var it4 = findItem(sc4, { meal: s3[0], item: s3[1] });
      if (it4 && it4.alts) { it4.alts.splice(+s3[2], 1); save(); render(); }
      return;
    }

    var delMeal = t.closest('[data-del-meal]');
    if (delMeal) {
      var sc5 = schemeById(UI.schemeId);
      var id5 = delMeal.getAttribute('data-del-meal');
      confirmDialog('Eliminare il pasto?', 'Verrà tolto da questo schema per tutti gli atleti.', 'Elimina', function () {
        sc5.meals = sc5.meals.filter(function (m) { return m.id !== id5; });
        save(); render();
      });
      return;
    }

    var delFood = t.closest('[data-del-food]');
    if (delFood) {
      var fid = delFood.getAttribute('data-del-food');
      if (foodUsed(fid)) { toast('Alimento usato in uno schema: toglilo prima dai pasti', true); return; }
      confirmDialog('Eliminare alimento?', 'Verrà rimosso dalla banca dati.', 'Elimina', function () {
        S.foods = S.foods.filter(function (f) { return f.id !== fid; });
        /* Segna l'eliminazione: il catalogo del server non deve rimetterlo. */
        S.removedFoodIds = (S.removedFoodIds || []).concat([fid]);
        save(); render();
      });
      return;
    }

    var delNote = t.closest('[data-del-note]');
    if (delNote) {
      var nid = delNote.getAttribute('data-del-note');
      var aa = athlete();
      if (aa) {
        /* contrassegno invece di rimozione: la sincronizzazione con il server
           altrimenti rimette la nota appena cancellata */
        (aa.notes || []).forEach(function (n) { if (n.id === nid) n._deleted = true; });
        save(); render(); toast('Nota eliminata');
      }
      return;
    }

    var swap = t.closest('[data-swap]');
    if (swap) {
      var a2 = athlete();
      if (a2) {
        a2.overrides = a2.overrides || {};
        a2.overrides[swap.getAttribute('data-swap')] = {
          foodId: swap.getAttribute('data-food'),
          grams: +swap.getAttribute('data-grams') || 0
        };
        save(); render();
      }
      return;
    }

    var reset = t.closest('[data-reset]');
    if (reset) {
      var a3 = athlete();
      if (a3 && a3.overrides) { delete a3.overrides[reset.getAttribute('data-reset')]; save(); render(); }
      return;
    }

    var notifRead = t.closest('[data-notif-read]');
    if (notifRead) {
      var nid = notifRead.getAttribute('data-notif-read');
      var nObj = (S.notifications || []).find(function (n) { return n.id === nid; });
      if (nObj) {
        nObj.read = true;
        save();
        api('POST', '/api/notifications', { id: nid }).catch(function () {});
        render();
      }
      return;
    }

    /* «Segna tutte come lette»: il server decide quali sono le non lette
       dell'atleta collegato e dice quante ne ha toccate; nessuna si cancella. */
    var notifReadAll = t.closest('[data-notif-read-all]');
    if (notifReadAll) {
      api('POST', '/api/notifications', { all: true }).then(function (r) {
        var marked = Number(r && r.marked) || 0;
        if (!marked) { toast('Nessuna notifica da segnare come letta'); return; }
        var myId = ME && ME.athleteId;
        (S.notifications || []).forEach(function (n) {
          if (n.to === myId) n.read = true;
        });
        toast(marked === 1 ? '1 notifica segnata come letta' : marked + ' notifiche segnate come lette');
        render();
      }).catch(function (error) {
        toast((error && error.message) || 'Non riuscito', true);
      });
      return;
    }

    /* «Elimina lette»: il server toglie le sole notifiche già lette
       dell'atleta collegato e dice quante ne ha tolte; il thread dei messaggi
       non cambia. */
    var notifRemoveRead = t.closest('[data-notif-remove-read]');
    if (notifRemoveRead) {
      api('POST', '/api/notifications', { removeRead: true }).then(function (r) {
        var removed = Number(r && r.removed) || 0;
        if (!removed) { toast('Nessuna notifica letta da eliminare'); return; }
        var myId = ME && ME.athleteId;
        S.notifications = (S.notifications || []).filter(function (n) {
          return !(n.to === myId && n.read);
        });
        toast(removed === 1 ? '1 notifica letta eliminata' : removed + ' notifiche lette eliminate');
        render();
      }).catch(function (error) {
        toast((error && error.message) || 'Non riuscito', true);
      });
      return;
    }

    /* Il tocco su un invio a un gruppo apre l'elenco degli atleti del gruppo
       con «letto» o «non letto», senza cambiare il gruppo né le notifiche. */
    var notifBatchRow = t.closest('[data-notif-batch]');
    if (notifBatchRow) {
      openNotifBatch(notifBatchRow.getAttribute('data-notif-batch'));
      return;
    }

    /* «Ritira non lette»: toglie le sole notifiche non lette di quell'invio e
       dice quante ne ha tolte; senza non lette lo dice. */
    var notifWithdraw = t.closest('[data-notif-withdraw]');
    if (notifWithdraw) {
      withdrawNotifBatch(notifWithdraw);
      return;
    }

    /* «Reinvia»: prima la conferma con testo e canali, poi il nuovo invio. */
    var notifResend = t.closest('[data-notif-resend]');
    if (notifResend) {
      resendNotifModal(notifResend.getAttribute('data-notif-resend'));
      return;
    }
    var notifResendConfirm = t.closest('[data-notif-resend-confirm]');
    if (notifResendConfirm) {
      resendNotifBatch(notifResendConfirm);
      return;
    }

    var autoLoadBox = t.closest('[data-auto-load]');
    if (autoLoadBox) {
      var autoTarget = athlete() || (S.athletes && S.athletes[0]);
      api('POST', '/api/athlete/auto-load', { enabled: autoLoadBox.checked, athleteId: autoTarget && autoTarget.id })
        .then(function (r) { if (autoTarget) autoTarget.autoLoad = r.autoLoad; toast(r.autoLoad ? 'Carico automatico acceso' : 'Carico automatico spento'); })
        .catch(function (e) { autoLoadBox.checked = !autoLoadBox.checked; toast(e.message || 'Non riuscito', true); });
      return;
    }
    var remainingMeals = t.closest('[data-remaining-meals]');
    if (remainingMeals) {
      remainingMealsAction(remainingMeals);
      return;
    }

    /* Avviso «tutti hanno letto»: il tocco apre «Chi ha letto l'invio». */
    var groupReadNotice = t.closest('[data-group-read-notice]');
    if (groupReadNotice) {
      var notice = (S.notifications || []).find(function (n) {
        return n.id === groupReadNotice.getAttribute('data-group-read-notice');
      });
      var noticeKey = notice && notice.meta
        ? String(notice.meta.batchCreated || '') + '|' + String(notice.meta.group || '') + '|' +
          String(notice.meta.batchText || '')
        : '';
      if (noticeKey && notifBatches(S.notifications || []).some(function (b) { return b.key === noticeKey; })) {
        openNotifBatch(noticeKey);
      } else {
        toast('Invio non più presente', true);
      }
      return;
    }

    var groupRename = t.closest('[data-group-rename]');
    if (groupRename) { renameGroupModal(groupRename.getAttribute('data-group-rename')); return; }

    var groupDel = t.closest('[data-group-del]');
    if (groupDel) {
      var gdelId = groupDel.getAttribute('data-group-del');
      var gdelName = (S.groups || []).find(function (g) { return g.id === gdelId; });
      if (gdelName) {
        confirmDialog('Eliminare il gruppo "' + gdelName.name + '"?', 'Gli atleti non verranno eliminati, solo il gruppo.', 'Elimina', function () {
          S.groups = (S.groups || []).filter(function (g) { return g.id !== gdelId; });
          S.challenges = (S.challenges || []).filter(function (ch) { return !ch || ch.groupId !== gdelId; });
          /* Con il gruppo se ne vanno le sue programmazioni: il server le toglie
             al salvataggio, e qui spariscono subito dalla scheda. */
          S.scheduledNotifs = (S.scheduledNotifs || []).filter(function (item) { return !item || item.groupId !== gdelId; });
          save(); render(); toast('Gruppo eliminato');
        });
      }
      return;
    }

    var groupNotify = t.closest('[data-group-notify]');
    if (groupNotify) { notifyGroupModal(groupNotify.getAttribute('data-group-notify')); return; }
    var groupChallenge = t.closest('[data-group-challenge]');
    if (groupChallenge) { challengeModal(groupChallenge.getAttribute('data-group-challenge')); return; }
    var groupChallengeSave = t.closest('[data-group-challenge-save]');
    if (groupChallengeSave) { createChallenge(groupChallengeSave.getAttribute('data-group-challenge-save')); return; }
    var groupChallengeDel = t.closest('[data-group-challenge-del]');
    if (groupChallengeDel) { deleteChallenge(groupChallengeDel.getAttribute('data-group-challenge-del')); return; }
    var groupPlan = t.closest('[data-group-plan]');
    if (groupPlan) { groupPlanModal(groupPlan.getAttribute('data-group-plan')); return; }
    var groupPlanPreviewBtn = t.closest('[data-group-plan-preview]');
    if (groupPlanPreviewBtn) { groupPlanPreview(groupPlanPreviewBtn); return; }
    var groupPlanConfirmBtn = t.closest('[data-group-plan-confirm]');
    if (groupPlanConfirmBtn) { groupPlanConfirm(groupPlanConfirmBtn); return; }
    var groupShopping = t.closest('[data-group-shopping]');
    if (groupShopping) { groupShoppingModal(groupShopping.getAttribute('data-group-shopping')); return; }
    var groupShoppingLoadBtn = t.closest('[data-group-shopping-load]');
    if (groupShoppingLoadBtn) { groupShoppingLoad(groupShoppingLoadBtn.getAttribute('data-group-shopping-load')); return; }
    var groupShoppingCopy = t.closest('[data-group-shopping-copy]');
    if (groupShoppingCopy) {
      var shoppingHost = $('#groupShoppingList');
      var shoppingText = shoppingHost ? shoppingHost.getAttribute('data-shopping-text') || '' : '';
      if (navigator.clipboard && shoppingText) {
        navigator.clipboard.writeText(shoppingText).then(function () { toast('Lista copiata'); });
      } else toast('Lista non ancora pronta', true);
      return;
    }

    var groupSchedCancel = t.closest('[data-group-sched-cancel]');
    if (groupSchedCancel) { cancelScheduledGroup(groupSchedCancel); return; }

    var groupAddAth = t.closest('[data-group-add-ath]');
    if (groupAddAth) {
      var gaaParts = groupAddAth.getAttribute('data-group-add-ath').split('|');
      var gaaGid = gaaParts[0];
      var gaaAid = gaaParts[1];
      var gaaGroup = (S.groups || []).find(function (g) { return g.id === gaaGid; });
      if (gaaGroup) {
        gaaGroup.ids = gaaGroup.ids || [];
        if (gaaGroup.ids.indexOf(gaaAid) < 0) gaaGroup.ids.push(gaaAid);
        gaaGroup.updated = Date.now();
        save(); render(); toast('Atleta aggiunto al gruppo');
      }
      return;
    }

    var groupRemAth = t.closest('[data-group-rem-ath]');
    if (groupRemAth) {
      var graParts = groupRemAth.getAttribute('data-group-rem-ath').split('|');
      var graGid = graParts[0];
      var graAid = graParts[1];
      var graGroup = (S.groups || []).find(function (g) { return g.id === graGid; });
      if (graGroup) {
        graGroup.ids = (graGroup.ids || []).filter(function (id) { return id !== graAid; });
        graGroup.updated = Date.now();
        save(); render(); toast('Atleta rimosso dal gruppo');
      }
      return;
    }

    var delFoodLog = t.closest('[data-del-foodlog]');
    if (delFoodLog) {
      var flid = delFoodLog.getAttribute('data-del-foodlog');
      api('DELETE', '/api/food-log', { id: flid }).then(function (r) {
        if (r.ok) {
          var ath = athlete() || (S.athletes && S.athletes[0]);
          if (ath) ath.foodLog = (ath.foodLog || []).filter(function (l) { return l.id !== flid; });
          save(); render(); toast('Pasto eliminato');
        } else { toast(r.error || 'Errore', true); }
      });
      return;
    }

    var logFoodItem = t.closest('[data-log-food]');
    if (logFoodItem) {
      var lfid = logFoodItem.getAttribute('data-log-food');
      var gramsInput = $('#foodLogGrams');
      var grams = gramsInput ? +gramsInput.value || 100 : 100;
      var mealSel = $('#foodLogMeal');
      var meal = mealSel ? mealSel.value : 'Pasto';
      api('POST', '/api/food-log', { foodId: lfid, grams: grams, meal: meal, date: today() }).then(function (r) {
        if (r.ok) {
          var ath = athlete() || (S.athletes && S.athletes[0]);
          if (ath) ath.foodLog = ath.foodLog || [];
          if (ath) ath.foodLog.push(r.entry);
          save(); render(); toast('Pasto registrato');
        } else { toast(r.error || 'Errore', true); }
      });
      return;
    }

    var recipeDel = t.closest('[data-recipe-del]');
    if (recipeDel) {
      var rid = recipeDel.getAttribute('data-recipe-del');
      confirmDialog('Eliminare questa ricetta?', 'L\'operazione non è reversibile.', 'Elimina', function () {
        api('DELETE', '/api/recipes', { id: rid }).then(function (r) {
          if (r.ok) {
            S.recipes = (S.recipes || []).filter(function (x) { return x.id !== rid; });
            save(); render(); toast('Ricetta eliminata');
          } else { toast(r.error || 'Errore', true); }
        });
      });
      return;
    }

    var actEl = t.closest('[data-act]');
    if (!actEl) return;
    act(actEl.getAttribute('data-act'), actEl);
  }

  function act(name, el) {
    var a = athlete();
    var sc = schemeById(UI.schemeId);

    switch (name) {
      case 'workspaceSearch':
        openQuickSearch();
        break;

      case 'inboxAll':
      case 'inboxPending': {
        UI.inboxFilter = name === 'inboxPending' ? 'pending' : 'all';
        renderInbox();
        var selectedFilter = $('#view-inbox .workspace-filter [aria-pressed="true"]');
        if (selectedFilter) selectedFilter.focus();
        break;
      }

      /* ---------- amministrazione ---------- */
      case 'rolePreview':
        if (isAdmin() && !document.body.hasAttribute('data-role-preview')) openRolePreview();
        break;

      case 'adminRefresh':
        adminLoad(ADMIN_TAB);
        break;

      case 'adminAuditReset': {
        UI.adminAuditAction = '';
        UI.adminAuditUser = '';
        renderAdmin();
        var resetFilter = $('[data-admin-audit-action]');
        if (resetFilter) resetFilter.focus();
        break;
      }

      case 'adminExport':
        downloadExport();
        break;

      case 'adminOpsReport':
        downloadOpsReport();
        break;

      case 'adminOpsReportPdf':
        downloadOpsReport('pdf');
        break;

      case 'adminRevokeAll':
        if (!isAdmin()) return;
        confirmDialog('Chiudere le altre sessioni?', 'Restano attive solo le tue. Coach e atleti dovranno rientrare.', 'Chiudi', function () {
          api('POST', '/api/admin/sessions/revoke', { scope: 'others' }).then(function (r) {
            closeModal();
            toast('Chiuse ' + (r.removed || 0) + ' sessioni');
            adminLoad('sessioni');
          }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        });
        break;

      case 'adminRevokeDevice':
        if (!isAdmin()) return;
        confirmDialog('Disconnettere questo dispositivo?', 'Quella sessione si chiude subito: chi la usa deve rientrare. Le altre restano attive.', 'Disconnetti', function () {
          api('POST', '/api/admin/sessions/revoke', { scope: 'device', id: el.getAttribute('data-id') }).then(function (r) {
            closeModal();
            toast(r.removed ? 'Dispositivo disconnesso' : 'Nessuna sessione da chiudere');
            adminLoad('sessioni');
          }).catch(function (e) { toast((e && e.message) || 'Non disconnesso', true); });
        });
        break;

      case 'adminRevokeAthlete':
        if (!isAdmin()) return;
        api('POST', '/api/admin/sessions/revoke', { scope: 'athlete', athleteId: el.getAttribute('data-id') })
          .then(function (r) { toast('Chiuse ' + (r.removed || 0) + ' sessioni'); adminLoad('utenti'); })
          .catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;

      case 'adminAthletePass': {
        if (!isAdmin()) return;
        var targetId = el.getAttribute('data-id');
        confirmDialog('Nuova password per l\'atleta?', 'La password attuale smetterà di funzionare. Potrai copiarla dal riepilogo.', 'Genera', function () {
          api('POST', '/api/admin/athlete-password', { id: targetId }).then(function (r) {
            closeModal();
            showTemporaryPassword(r.temporaryPassword);
            adminLoad('utenti');
          }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        });
        break;
      }

      case 'adminSnapshot':
        if (!isAdmin()) return;
        api('POST', '/api/admin/backups/create', {}).then(function () {
          toast('Copia creata');
          adminLoad('backup');
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;

      case 'adminRestore': {
        if (!isAdmin()) return;
        var backupId = el.getAttribute('data-id');
        /* Due sorgenti, un solo ripristino: lo storico nel database e la copia
           giornaliera nello Storage (`data-name`). Il server distingue dal
           campo presente nel corpo. */
        var offsiteName = el.getAttribute('data-name');
        var offsiteDay = String(offsiteName || '').replace(/^fuel-/, '').replace(/\.json\.gz$/, '');
        confirmDialog(offsiteName ? 'Ripristinare la copia del ' + offsiteDay + '?' : 'Ripristinare questa copia?',
          'Lo stato attuale viene prima copiato, poi sostituito con quello scelto. Piani e messaggi successivi alla copia andranno persi.',
          'Ripristina', function () {
            var password = window.prompt('Per ripristinare inserisci la password attuale dell’amministratore');
            if (!password) return;
            api('POST', '/api/admin/restore', offsiteName
              ? { offsite: offsiteName, confirm: 'RIPRISTINA' }
              : { id: backupId, confirm: 'RIPRISTINA' }, { headers: { 'x-reauth-password': password } }).then(function (r) {
              closeModal();
              /* Il tempo come il server lo misura: millisecondi sotto il
                 secondo, secondi sopra, senza arrotondare via il dato. */
              var time = r && r.ms ? (r.ms < 1000 ? r.ms + ' ms' : (r.ms / 1000).toFixed(1).replace('.', ',') + ' s') : '';
              var nA = r.athletes || 0, nF = r.foods || 0, nS = r.schemes || 0;
              toast('Ripristinati ' + nA + ' ' + (nA === 1 ? 'atleta' : 'atleti') +
                ' · ' + nF + ' ' + (nF === 1 ? 'alimento' : 'alimenti') +
                ' · ' + nS + ' ' + (nS === 1 ? 'schema' : 'schemi') +
                (time ? ' in ' + time : ''));
              api('GET', '/api/state').then(function (st) {
                S = st;
                normalize();
                /* Dopo un ripristino la fotografia del differenziale è
                   vecchia: senza questa riga il salvataggio successivo
                   confronterebbe voci che non esistono più. */
                snapshotLoaded();
                render();
                adminLoad('backup');
              });
            }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
          });
        break;
      }

      case 'adminCheckCopy': {
        if (!isAdmin()) return;
        /* Il controllo non ripristina: la copia si migra in memoria sul server e
           si butta via. Serve a scoprire una copia rotta adesso, non davanti
           all'atleta dopo il ripristino. */
        var checkId = el.getAttribute('data-id');
        var checkName = el.getAttribute('data-name');
        /* Quale copia si sta controllando va detto: senza, il risultato non si
           sa a cosa si riferisca. */
        var checkLabel = el.getAttribute('data-label') || (checkName ? 'copia ' + checkName : 'copia ' + checkId);
        var checkHead = '<h2>Controllo della copia</h2>' +
          '<p class="chip modal-chip">' + esc(checkLabel) + '</p>';
        openModal(checkHead + '<p class="hint">Leggo la copia e la migro in memoria. L’archivio in uso non viene toccato.</p>');
        api('POST', '/api/admin/snapshot-check', checkName ? { offsite: checkName } : { id: checkId }).then(function (r) {
          var rows = [
            ['Versione dello schema', 'v' + r.schemaVersion + (r.fromVersion && r.fromVersion !== r.schemaVersion ? ' · da v' + r.fromVersion : '')],
            ['Atleti', r.athletes],
            ['Alimenti', r.foods],
            ['Schemi', r.schemes],
            ['Accessi', r.credentials]
          ].map(function (row) {
            return '<div class="list-row"><b>' + esc(row[0]) + '</b> <span class="chip">' + esc(row[1]) + '</span></div>';
          }).join('');
          var notes = (r.notes && r.notes.length)
            ? r.notes.map(function (n) { return '<div class="notice">' + esc(n) + '</div>'; }).join('')
            : '<p class="hint">Nessun avviso: la copia si può ripristinare.</p>';
          openModal(checkHead + rows + notes +
            '<p class="hint">Per ripristinare serve la conferma dalla riga della copia: questo controllo non ha sostituito niente.</p>' +
            '<div class="modal-actions"><button class="btn" data-close>Chiudi</button></div>');
        }).catch(function (e) {
          openModal(checkHead +
            '<p class="err" role="alert">' + esc((e && e.message) || 'Copia non leggibile') + '</p>' +
            '<p class="hint">Una copia che non si legge non si ripristina: scegline un’altra o usa <b>Scarica archivio completo</b> in Backup.</p>' +
            '<div class="modal-actions"><button class="btn" data-close>Chiudi</button></div>');
        });
        break;
      }

      case 'adminToggleMaintenance': {
        if (!isAdmin()) return;
        var current = (ADMIN_DATA.overview && ADMIN_DATA.overview.settings && ADMIN_DATA.overview.settings.maintenance) ||
          (ADMIN_DATA.settings && ADMIN_DATA.settings.settings && ADMIN_DATA.settings.settings.maintenance) || false;
        api('POST', '/api/admin/settings', { settings: { maintenance: !current } }).then(function () {
          toast(!current ? 'Manutenzione attiva' : 'Manutenzione disattivata');
          adminLoad('manutenzione');
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;
      }

      case 'adminCleanup':
        if (!isAdmin()) return;
        api('POST', '/api/admin/cleanup', {}).then(function (r) {
          toast('Pulizia: ' + (r.removedSessions || 0) + ' sessioni, ' + (r.removedNotifications || 0) +
            ' notifiche, ' + (r.removedClientErrors || 0) + ' errori del client');
          adminLoad('manutenzione');
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;

      case 'adminResetDemo':
        if (!isAdmin()) return;
        confirmDialog('Ripristinare i dati dimostrativi?',
          'Tutti gli atleti, i piani e i messaggi reali vengono cancellati. Password di amministratore, impostazioni e registro restano.',
          'Ripristina', function () {
            api('POST', '/api/reset', { confirm: 'RESET' }).then(function () {
              closeModal();
              toast('Dati dimostrativi ripristinati');
              location.reload();
            }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
          });
        break;

      case 'adminCoachPass': {
        if (!isAdmin()) return;
        openModal(
          '<h2>Nuova password del coach</h2>' +
          '<p class="hint">Da questo momento il coach entra solo con questa password.</p>' +
          '<label class="field"><span>Nuova password (almeno 6 caratteri)</span><input class="input" id="adminNewCoachPass" type="password" autocomplete="new-password"></label>' +
          '<div class="modal-actions"><button class="btn" data-close>Annulla</button><button class="btn primary" data-act="adminCoachPassSave">Salva</button></div>'
        );
        break;
      }

      case 'adminCoachPassSave': {
        if (!isAdmin()) return;
        var coachPass = ($('#adminNewCoachPass') || {}).value || '';
        api('POST', '/api/admin/coach-password', { newPass: coachPass }).then(function () {
          closeModal();
          toast('Password del coach aggiornata');
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;
      }

      case 'adminAdminPass': {
        if (!isAdmin()) return;
        openModal(
          '<h2>Cambia la password di amministratore</h2>' +
          '<label class="field"><span>Password attuale</span><input class="input" id="adminOldPass" type="password" autocomplete="current-password"></label>' +
          '<label class="field"><span>Nuova password (almeno 10 caratteri)</span><input class="input" id="adminNewPass" type="password" autocomplete="new-password"></label>' +
          '<div class="modal-actions"><button class="btn" data-close>Annulla</button><button class="btn primary" data-act="adminAdminPassSave">Salva</button></div>'
        );
        break;
      }

      case 'adminAdminPassSave': {
        if (!isAdmin()) return;
        api('POST', '/api/admin/admin-password', {
          oldPass: ($('#adminOldPass') || {}).value || '',
          newPass: ($('#adminNewPass') || {}).value || ''
        }).then(function () {
          closeModal();
          window.FCDevice.logout().then(function () { location.reload(); });
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;
      }

      case 'adminSaveSettings': {
        if (!isAdmin()) return;
        var payload = {
          loginMaxFailures: num(($('#setLoginMax') || {}).value, 8),
          rateLimitMax: num(($('#setRateLimit') || {}).value, 180),
          snapshotIntervalMinutes: num(($('#setSnapshotInterval') || {}).value, 60),
          snapshotRetentionDays: num(($('#setSnapshotRetention') || {}).value, 14),
          sessionTtlDays: num(($('#setSessionTtl') || {}).value, 30),
          allowAthleteSelfPassword: !!($('#setAthletePass') || {}).checked,
          reminders: {
            enabled: !!($('#setReminderEnabled') || {}).checked,
            checkinHour: num(($('#setReminderHour') || {}).value, 20),
            weeklyWeight: !!($('#setReminderWeight') || {}).checked
          },
          /* Obbligo di secondo fattore per lo staff: policy dell'installazione,
             non preferenza della persona. */
          mfaRequiredForStaff: !!($('#setMfaRequired') || {}).checked
        };
        /* La separazione dei compiti si manda solo se la casella è a schermo: una
           pagina vecchia in cache non deve spegnerla per omissione. */
        if ($('#setSeparation')) payload.separationOfDuties = !!$('#setSeparation').checked;
        api('POST', '/api/admin/settings', { settings: payload }).then(function () {
          toast('Impostazioni salvate');
          adminLoad('impostazioni');
        }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
        break;
      }

      case 'adminClaim':
        openModal(
          '<h2>Configura l\'amministratore</h2>' +
          '<p class="hint">Serve la password del coach per dimostrare che sei il titolare. Da qui scegli la password con cui entrerai come amministratore del sito.</p>' +
          '<label class="field"><span>Password del coach</span><input class="input" id="claimCoachPass" type="password" autocomplete="current-password"></label>' +
          '<label class="field"><span>Nuova password amministratore (almeno 10 caratteri)</span><input class="input" id="claimAdminPass" type="password" autocomplete="new-password"></label>' +
          '<label class="field"><span>Ripetila</span><input class="input" id="claimAdminPass2" type="password" autocomplete="new-password"></label>' +
          '<p class="err" id="claimErr"></p>' +
          '<button class="btn primary block" data-act="adminClaimSave">Salva</button>'
        );
        break;

      case 'adminClaimSave': {
        var claimCoach = ($('#claimCoachPass') || {}).value || '';
        var claimNew = ($('#claimAdminPass') || {}).value || '';
        var claimNew2 = ($('#claimAdminPass2') || {}).value || '';
        var claimErr = $('#claimErr');
        if (claimErr) claimErr.textContent = '';
        if (claimNew !== claimNew2) {
          if (claimErr) claimErr.textContent = 'Le due password non coincidono.';
          toast('Le due password non coincidono', true);
          return;
        }
        api('POST', '/api/admin-claim', { coachPass: claimCoach, newPass: claimNew }).then(function () {
          closeModal();
          toast('Amministratore configurato: entra con l\'utente admin');
          location.reload();
        }).catch(function (e) {
          var message = (e && e.message) || 'Non riuscito';
          /* L'errore resta nel modale, vicino al campo che lo ha causato. */
          if (claimErr) claimErr.textContent = message;
          var coachField = $('#claimCoachPass');
          if (coachField && /coach/i.test(message)) { coachField.value = ''; coachField.focus(); }
          toast(message, true);
        });
        break;
      }

      case 'myProfile':
        /* Il proprio profilo: nome e ruolo, l'assistente personale e la via alla
           sicurezza. L'amministratore vede solo **se** gli altri l'hanno
           collegato, dal pannello. */
        openModal(
          '<div class="modal-head"><div><span class="chip">' + esc(roleLabel()) + '</span><h2>Il mio profilo</h2></div>' +
          '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
          '<p class="hint">L’assistente è <b>tuo</b>: la chiave o l’account collegato restano sul tuo profilo e nessuno li vede — l’amministratore vede soltanto se l’hai collegato.</p>' +
          (window.FCAi ? window.FCAi.personalCard() : '') +
          '<div class="card staff-subcard"><div class="card-head"><h2>Le mie impostazioni</h2></div>' +
            '<p class="hint">Qui gestisci la sicurezza del tuo account.</p>' +
            '<div class="staff-actions">' +
              '<button class="btn" data-act="changePass">' + (isInstallationAdmin() ? 'Password amministratore' : 'Cambia la mia password') + '</button>' +
              '<button class="btn" data-mfa="open">Sicurezza accesso</button>' +
            '</div>' +
          '</div>'
        );
        break;

      case 'moreMenu': {
        /* Su telefono la barra laterale è nascosta: questi comandi devono
           restare raggiungibili lo stesso. */
        var mobileMenu = el && el.closest('#bottomnav');
        var sections = mobileMenu ? navSections(navForRole().filter(function (item) {
          return NAV_PRIMARY[ROLE].indexOf(item.id) < 0;
        })) : [];
        openModal(
          '<div class="staff-menu-head row between"><h2>Altro</h2>' +
          '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
          sections.map(function (group) {
            return '<h3 class="section-title">' + group.label + '</h3><div class="staff-menu-grid">' +
              group.items.map(function (n) {
                return '<button class="btn" data-nav="' + n.id + '">' + navIcon(n.id) + n.label + '</button>';
              }).join('') + '</div>';
          }).join('') +
          '<h3 class="section-title">Account e strumenti</h3>' +
          '<div class="staff-menu-grid">' +
            /* Il proprio profilo: nome, ruolo e il **proprio** assistente. La
               chiave non sta nella scheda di un atleta, che è il lavoro. */
            '<button class="btn" data-act="myProfile">Il mio profilo e l’assistente</button>' +
            '<button class="btn" data-mfa="open">Sicurezza accesso</button>' +
            '<button class="btn" data-act="storageInfo">Archivio e versione</button>' +
            (can('backup:export') ? '<button class="btn" data-act="openBackup">Backup dei dati</button>' : '') +
            '<button class="btn" data-act="changePass">' + (isInstallationAdmin() ? 'Password amministratore' : 'La mia password') + '</button>' +
            '<button class="btn" data-act="raceFuel">Calcolatore race fueling</button>' +
          '</div>' +
          '<div class="staff-menu-exit"><button class="btn danger" data-act="logout">Esci</button></div>'
        );
        break;
      }

      case 'openBackup':
        backupModal();
        break;

      case 'logout':
        doLogout();
        break;

      case 'newGroup':
        newGroupModal();
        break;

      case 'saveNewGroup':
        saveNewGroup();
        break;

      case 'saveRenameGroup':
        saveRenameGroup(el);
        break;

      case 'sendGroupNotif':
        sendGroupNotif(el);
        break;

      case 'scanBarcode': {
        var barcodeInput = $('#barcodeInput');
        var code = barcodeInput ? barcodeInput.value.trim() : '';
        if (!code) {
          scanBarcode(function (found) {
            if (barcodeInput && barcodeInput.isConnected) { barcodeInput.value = found; barcodeInput.focus(); }
            toast('Codice letto: ' + found);
          }, function () {
            if (barcodeInput && barcodeInput.isConnected) barcodeInput.focus();
            toast('Fotocamera non disponibile: digita il codice', true);
          });
          return;
        }
        api('GET', '/api/barcode?code=' + encodeURIComponent(code)).then(function (r) {
          if (r.product) {
            var p = r.product;
            // Add to foods if not already present
            var existing = S.foods.find(function (f) { return f.id === p.id || (f.barcode && f.barcode === p.barcode); });
            if (!existing) {
              S.foods.push(Object.assign({}, p, {
                barcode: p.barcode || code,
                scale: true,
                source: {
                  type: 'openfoodfacts',
                  label: 'Open Food Facts',
                  id: p.barcode || p.id,
                  dataType: p.dataType,
                  url: p.sourceUrl,
                  basis: 'per 100 g',
                  verified: false
                }
              }));
              save();
            }
            // Auto-fill search
            var searchInput = $('#foodLogSearch');
            if (searchInput) searchInput.value = p.name;
            toast('Prodotto trovato: ' + p.name);
            render();
          } else { toast(r.error || 'Prodotto non trovato', true); }
        }).catch(function (error) { toast(error.message || 'Ricerca del codice non disponibile', true); });
        break;
      }

      case 'logFood': {
        var searchInput = $('#foodLogSearch');
        var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
        if (!q) { toast('Cerca prima un alimento', true); return; }
        var matches = S.foods.filter(function (f) { return f.name.toLowerCase().indexOf(q) >= 0; }).slice(0, 5);
        var resDiv = $('#foodLogResults');
        if (!matches.length) { if (resDiv) resDiv.innerHTML = '<div class="empty">Nessun alimento trovato</div>'; return; }
        if (resDiv) {
          resDiv.innerHTML = matches.map(function (f) {
            return '<div class="list-row" style="cursor:pointer" data-log-food="' + esc(f.id) + '">' +
              '<div class="grow"><b>' + esc(f.name) + '</b><div class="hint">' + f.kcal + ' kcal/100g · P ' + f.p + ' · C ' + f.c + ' · G ' + f.fat + '</div></div>' +
              '<button class="btn primary sm" data-log-food="' + esc(f.id) + '">Aggiungi</button></div>';
          }).join('');
        }
        break;
      }

      case 'addHydration': {
        var amount = +el.getAttribute('data-amount') || 250;
        api('POST', '/api/hydration', { amount: amount }).then(function (r) {
          if (r.ok) {
            var ath = athlete() || (S.athletes && S.athletes[0]);
            if (ath) {
              ath.hydration = ath.hydration || [];
              ath.hydration.push({ id: 'h_' + Date.now(), amount: amount, date: today(), time: new Date().toISOString().slice(11, 16), loggedAt: Date.now() });
            }
            save(); render(); toast('+' + amount + 'ml registrati');
          } else { toast(r.error || 'Errore', true); }
        });
        break;
      }

      case 'newRecipe': {
        openModal(
          '<div class="row between"><div><span class="chip">Ricetta</span><h2 style="margin-top:8px">Nuova ricetta</h2></div>' +
          '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
          '<div class="grid" style="gap:12px;margin-top:12px">' +
          '<input class="input" id="recName" placeholder="Nome ricetta (es. Pasta al tonno)…" maxlength="80">' +
          '<textarea class="input" id="recDesc" rows="2" placeholder="Descrizione…" maxlength="200"></textarea>' +
          '<textarea class="input" id="recInstr" rows="3" placeholder="Istruzioni di preparazione…"></textarea>' +
          '<input class="input" id="recServings" type="number" min="1" value="1" placeholder="Porzioni" style="max-width:100px">' +
          '<div><div class="hint" style="margin-bottom:6px">Ingredienti (cerca e aggiungi)</div>' +
          '<div class="row wrap" style="gap:8px;margin-bottom:8px">' +
          '<input class="input grow" id="recFoodSearch" placeholder="Cerca alimento…" style="max-width:200px">' +
          '<input class="input num" id="recFoodGrams" type="number" min="1" value="100" style="max-width:80px">' +
          '<button class="btn primary sm" data-act="recAddIng">Aggiungi</button></div>' +
          '<div id="recIngList" style="max-height:200px;overflow-y:auto"></div>' +
          '</div></div>' +
          '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
          '<button class="btn primary" data-act="recSave">Salva ricetta</button></div>');
        UI.recipeIngredients = [];
        break;
      }

      case 'recAddIng': {
        var rfs = $('#recFoodSearch');
        var rfg = $('#recFoodGrams');
        var q2 = rfs ? rfs.value.trim().toLowerCase() : '';
        var grams2 = rfg ? +rfg.value || 100 : 100;
        if (!q2) { toast('Cerca un alimento', true); return; }
        var match = S.foods.filter(function (f) { return f.name.toLowerCase().indexOf(q2) >= 0; })[0];
        if (!match) { toast('Alimento non trovato', true); return; }
        UI.recipeIngredients = UI.recipeIngredients || [];
        UI.recipeIngredients.push({ foodId: match.id, grams: grams2 });
        var listEl = $('#recIngList');
        if (listEl) {
          listEl.innerHTML = UI.recipeIngredients.map(function (ing, idx) {
            var f = foodById(ing.foodId);
            return '<div class="list-row"><div class="grow"><b>' + esc(f ? f.name : ing.foodId) + '</b> ' + ing.grams + 'g</div>' +
              '<button class="btn ghost sm danger" data-act="recRemIng" data-idx="' + idx + '">×</button></div>';
          }).join('');
        }
        if (rfs) rfs.value = '';
        break;
      }

      case 'recRemIng': {
        var idx = +el.getAttribute('data-idx');
        if (UI.recipeIngredients) UI.recipeIngredients.splice(idx, 1);
        var listEl2 = $('#recIngList');
        if (listEl2 && UI.recipeIngredients) {
          listEl2.innerHTML = UI.recipeIngredients.map(function (ing, i) {
            var f = foodById(ing.foodId);
            return '<div class="list-row"><div class="grow"><b>' + esc(f ? f.name : ing.foodId) + '</b> ' + ing.grams + 'g</div>' +
              '<button class="btn ghost sm danger" data-act="recRemIng" data-idx="' + i + '">×</button></div>';
          }).join('');
        }
        break;
      }

      case 'recSave': {
        var recName = $('#recName') ? $('#recName').value.trim() : '';
        if (!recName || recName.length < 2) { toast('Nome ricetta non valido', true); return; }
        var recDesc = $('#recDesc') ? $('#recDesc').value.trim() : '';
        var recInstr = $('#recInstr') ? $('#recInstr').value.trim() : '';
        var recServ = $('#recServings') ? +$('#recServings').value || 1 : 1;
        var ings = UI.recipeIngredients || [];
        if (!ings.length) { toast('Aggiungi almeno un ingrediente', true); return; }
        api('POST', '/api/recipes', {
          name: recName, description: recDesc, instructions: recInstr,
          servings: recServ, ingredients: ings, tags: []
        }).then(function (r) {
          if (r.ok) {
            S.recipes = r.recipes || S.recipes;
            S.recipes.push(r.recipe);
            // dedup
            var seen = {};
            S.recipes = S.recipes.filter(function (x) { if (seen[x.id]) return false; seen[x.id] = true; return true; });
            closeModal(); save(); render(); toast('Ricetta "' + recName + '" creata');
            UI.recipeIngredients = [];
          } else { toast(r.error || 'Errore', true); }
        });
        break;
      }

      case 'raceFuel': {
        openModal(
          '<div class="row between"><div><span class="chip">Race Fueling</span><h2 style="margin-top:8px">Calcolatore fueling gara</h2></div>' +
          '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
          '<div class="grid" style="gap:12px;margin-top:12px">' +
          '<input class="input" id="rfDuration" type="number" min="30" value="240" placeholder="Durata (minuti)">' +
          '<select class="input" id="rfIntensity"><option value="leggero">Leggero</option><option value="moderato" selected>Moderato</option><option value="intenso">Intenso</option><option value="gara">Gara</option></select>' +
          '<input class="input" id="rfWeight" type="number" min="40" max="120" value="70" placeholder="Peso (kg)">' +
          '<input class="input" id="rfTemp" type="number" min="0" max="45" value="20" placeholder="Temperatura (°C)">' +
          '<select class="input" id="rfGut"><option value="low">Tolleranza bassa</option><option value="medium" selected>Media</option><option value="high">Alta</option></select>' +
          '</div>' +
          /* La traccia GPX compila durata e intensità: il file non si conserva. */
          '<div class="row" style="gap:8px;margin-top:12px;align-items:center;flex-wrap:wrap">' +
          '<input class="input" id="rfGpx" type="file" accept=".gpx,application/gpx+xml,text/xml" style="flex:1 1 200px">' +
          '<button class="btn sm" data-act="rfGpx">Leggi la traccia</button></div>' +
          '<p class="hint" style="margin:6px 0 0">Dal GPX si leggono durata, distanza e dislivello: i campi si compilano da soli.</p>' +
          '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
          '<button class="btn primary" data-act="rfCalc">Calcola</button></div>' +
          '<div id="rfResult" style="margin-top:14px"></div>');
        break;
      }

      case 'rfGpx': {
        var gpxInput = $('#rfGpx');
        var gpxFile = gpxInput && gpxInput.files && gpxInput.files[0];
        if (!gpxFile) { toast('Scegli un file GPX', true); break; }
        var gpxReader = new FileReader();
        gpxReader.onload = function () {
          api('POST', '/api/race-fuel/gpx', { gpx: String(gpxReader.result || '') }).then(function (r) {
            if (!r.ok) { toast(r.error || 'GPX non letto', true); return; }
            if ($('#rfDuration')) $('#rfDuration').value = r.durationMin;
            if ($('#rfIntensity')) $('#rfIntensity').value = r.intensity;
            var gpxOut = $('#rfResult');
            if (gpxOut) {
              gpxOut.innerHTML = '<div class="hint">Dal GPX: <b>' + r.distanceKm + ' km</b> · +' +
                r.ascentM + ' m · <b>' + r.durationMin + ' min</b> · ' + r.speedKmh + ' km/h. Premi Calcola per il piano.</div>';
            }
            toast('Traccia letta: ' + r.distanceKm + ' km, +' + r.ascentM + ' m');
          }).catch(function (e) { toast((e && e.message) || 'GPX non letto', true); });
        };
        gpxReader.readAsText(gpxFile);
        break;
      }

      case 'rfCalc': {
        var rfDur = +$('#rfDuration').value || 240;
        var rfInt = $('#rfIntensity').value;
        var rfW = +$('#rfWeight').value || 70;
        var rfT = +$('#rfTemp').value || 20;
        var rfG = $('#rfGut').value;
        api('POST', '/api/race-fuel', { duration: rfDur, intensity: rfInt, weight: rfW, temp: rfT, gutTolerance: rfG }).then(function (r) {
          if (r.ok) {
            var resEl = $('#rfResult');
            if (resEl) {
              var hourlyHtml = r.hourlyPlan.map(function (h) {
                return '<div class="list-row"><div class="grow"><b>Ora ' + h.hour + '</b> (' + h.duration + ' min)</div>' +
                  '<div class="hint">Carb ' + h.carbs + 'g · Fluidi ' + h.fluid + 'ml · Sodio ' + h.sodium + 'mg</div></div>';
              }).join('');
              resEl.innerHTML = '<div class="card" style="margin-top:10px"><div class="card-head"><h3>Piano fueling</h3></div>' +
                '<div class="card-body">' +
                '<div class="grid g3" style="gap:8px;margin-bottom:10px">' +
                '<div><b>Carb totali</b><br>' + r.totalCarbs + 'g (' + r.totalKcal + ' kcal)</div>' +
                '<div><b>Fluidi totali</b><br>' + r.totalFluid + 'ml</div>' +
                '<div><b>Sodio totale</b><br>' + r.totalSodium + 'mg</div>' +
                '</div>' +
                '<div class="hint" style="margin-bottom:6px"><b>Carb/h:</b> ' + r.carbPerHour + 'g · <b>Fluidi/h:</b> ' + r.fluidPerHour + 'ml · <b>Sodio/h:</b> ' + r.sodiumPerHour + 'mg</div>' +
                '<div class="hint" style="margin-bottom:8px"><b>Carb-load (3gg prima):</b> ' + r.carbLoadPerDay + 'g/giorno</div>' +
                hourlyHtml +
                '<div class="hint" style="margin-top:8px">' + r.tips.map(function (t) { return '• ' + t; }).join('<br>') + '</div>' +
                '</div></div>';
            }
          } else { toast(r.error || 'Errore calcolo', true); }
        });
        break;
      }

      case 'refreshAnalytics':
        renderAnalytics();
        break;

      case 'setWeightGoal': {
        var wgTarget = +$('#wgTarget').value || 0;
        var wgDeadline = $('#wgDeadline') ? $('#wgDeadline').value : '';
        var wgAthlete = el.getAttribute('data-id') || (athlete() ? athlete().id : '');
        if (!wgAthlete) { toast('Scegli prima l’atleta', true); return; }
        if (!wgTarget || wgTarget < 30 || wgTarget > 150) { toast('Peso target non valido (30-150 kg)', true); return; }
        api('POST', '/api/weight-goal', { athleteId: wgAthlete, target: wgTarget, deadline: wgDeadline }).then(function (r) {
          if (r.ok) {
            var target = athleteById(wgAthlete);
            if (target) target.weightGoal = r.weightGoal;
            render(); toast('Obiettivo peso impostato: ' + wgTarget + ' kg');
          } else { toast(r.error || 'Errore', true); }
        }).catch(function (error) { toast((error && error.message) || 'Errore', true); });
        break;
      }

      case 'setCarbPeriodization': {
        var cpEnabled = $('#cpEnabled') ? $('#cpEnabled').checked : false;
        var cpMethod = $('#cpMethod') ? $('#cpMethod').value : 'moderate';
        var cpAthlete = el.getAttribute('data-id') || (athlete() ? athlete().id : '');
        if (!cpAthlete) { toast('Scegli prima l’atleta', true); return; }
        api('POST', '/api/carb-periodization', { athleteId: cpAthlete, enabled: cpEnabled, method: cpMethod }).then(function (r) {
          if (r.ok) {
            var target = athleteById(cpAthlete);
            if (target) target.carbPeriodization = r.carbPeriodization;
            render(); toast('Periodizzazione ' + (cpEnabled ? 'attivata' : 'disattivata'));
          } else { toast(r.error || 'Errore', true); }
        }).catch(function (error) { toast((error && error.message) || 'Errore', true); });
        break;
      }

      case 'exportAthletes':
        exportAthletesCsv();
        break;

      case 'newAthlete': {
        if (!can('athletes:write')) return;
        var n = S.athletes.length + 1;
        var na = {
          id: uid('a_'), name: 'Nuovo atleta ' + n, base: 3400, weight: '', height: '', birth: '',
          bodyFat: '', goal: 'performance', macroMode: 'auto', restrictions: '', supplements: '',
          primarySport: 'entrambi', activities: [], foodLog: [], hydration: [], achievements: [],
          week: [null, null, null, null, null, null, null], overrides: {}, notes: [], log: []
        };
        S.athletes.push(na);
        UI.athleteId = na.id; UI.tab = 'profilo'; UI.view = 'atleta'; UI.day = 0;
        save(); render(); toast('Atleta creato');
        break;
      }

      case 'delAthlete':
        if (!a) return;
        confirmDialog('Eliminare ' + a.name + '?', 'Verranno persi piano, note e check-in di questo atleta.', 'Elimina', function () {
          S.athletes = S.athletes.filter(function (x) { return x.id !== a.id; });
          UI.athleteId = S.athletes[0] ? S.athletes[0].id : null;
          UI.view = 'atleti';
          save(); render();
        });
        break;

      case 'addNote': {
        var ta = $('#noteInput');
        var vis = $('#noteVis');
        if (!a || !ta || !ta.value.trim()) { toast('Scrivi prima la nota', true); return; }
        a.notes = a.notes || [];
        a.notes.push({
          id: uid('n_'), date: todayStr(), text: ta.value.trim(),
          author: 'coach', vis: !!(vis && vis.checked)
        });
        save(); render(); toast('Nota aggiunta');
        break;
      }

      case 'addMeasure':
        if (a) measureModal(a);
        break;

      case 'calcKcal':
        if (a) calcModal(a);
        break;

      case 'printDay':
        printDay();
        break;

      case 'printWeek':
        printWeek();
        break;

      case 'setupPass':
        showSetup();
        break;

      case 'athleteChangePass': {
        var oldPass = $('#athOldPass') ? $('#athOldPass').value : '';
        var newPass = $('#athNewPass') ? $('#athNewPass').value : '';
        if (!oldPass || !newPass) { toast('Compila entrambi i campi', true); return; }
        if (newPass.length < 8) { toast('La nuova password deve avere almeno 8 caratteri', true); return; }
        api('POST', '/api/athlete-password', { oldPass: oldPass, newPass: newPass }).then(function (r) {
          if (r.ok) {
            if ($('#athOldPass')) $('#athOldPass').value = '';
            if ($('#athNewPass')) $('#athNewPass').value = '';
            toast('Password cambiata: accedi di nuovo'); doLogout();
          } else { toast(r.error || 'Errore cambio password', true); }
        });
        break;
      }

      case 'stravaConnect':
        api('GET', '/api/strava/auth-url').then(function (r) {
          if (r.url) { window.location.href = r.url; }
          else { toast(r.error || 'Strava non disponibile', true); }
        });
        break;

      case 'stravaDisconnect':
        confirmDialog('Disconnettere Strava?', 'Le attività già importate resteranno nel tuo profilo.', 'Disconnetti', function () {
          api('POST', '/api/strava/disconnect').then(function (r) {
            if (r.ok) {
              var ath0 = athlete() || (S.athletes && S.athletes[0]);
              if (ath0 && ath0.integrations) delete ath0.integrations.strava;
              save(); render(); toast('Strava disconnesso');
            } else { toast(r.error || 'Errore', true); }
          });
        });
        break;

      case 'intervalsConnect':
        openModal(
          '<div class="row between"><div><span class="chip">Integrazione</span><h2 style="margin-top:8px">Collega Intervals.icu</h2></div>' +
          '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
          '<p class="hint" style="margin:12px 0">Inserisci la tua API key da Intervals.icu (Impostazioni → Developer Settings). L\'ID atleta è facoltativo: serve solo se hai più profili.</p>' +
          '<div class="grid" style="gap:8px">' +
          '<input class="input" id="intervalsKey" type="password" placeholder="API key">' +
          '<input class="input" id="intervalsAth" placeholder="ID atleta (opzionale, default 0)">' +
          '</div>' +
          '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:16px"><button class="btn" data-close>Annulla</button>' +
          '<button class="btn primary" data-act="intervalsSave">Connetti</button></div>');
        break;

      case 'intervalsSave': {
        var iKey = $('#intervalsKey') ? $('#intervalsKey').value.trim() : '';
        var iAth = $('#intervalsAth') ? $('#intervalsAth').value.trim() : '';
        if (!iKey) { toast('Inserisci la API key', true); return; }
        api('POST', '/api/intervals/connect', { apiKey: iKey, athleteId: iAth }).then(function (r) {
          if (r.ok) {
            var ath1 = athlete() || (S.athletes && S.athletes[0]);
            if (ath1) {
              ath1.integrations = ath1.integrations || {};
              ath1.integrations.intervals = { athleteId: iAth, connected: true, connectedAt: Date.now() };
            }
            closeModal(); save(); render(); toast('Intervals.icu connesso');
          } else { toast(r.error || 'Errore connessione', true); }
        });
        break;
      }

      case 'intervalsDisconnect':
        confirmDialog('Disconnettere Intervals.icu?', 'I dati già importati resteranno nel profilo.', 'Disconnetti', function () {
          api('POST', '/api/intervals/disconnect').then(function (r) {
            if (r.ok) {
              var ath2 = athlete() || (S.athletes && S.athletes[0]);
              if (ath2 && ath2.integrations) delete ath2.integrations.intervals;
              save(); render(); toast('Intervals.icu disconnesso');
            } else { toast(r.error || 'Errore', true); }
          });
        });
        break;

      case 'uploadActivity': {
        var fileInput = $('#fitFile');
        if (fileInput) { fileInput.value = ''; fileInput.click(); }
        break;
      }

      case 'syncActivities':
        syncActivities(el.getAttribute('data-provider'));
        break;

      case 'reviewActivity': {
        var rvAthleteId = el.getAttribute('data-athlete-id');
        var rvActivityId = el.getAttribute('data-activity-id');
        var rvDecision = el.getAttribute('data-decision');
        var rvAthlete = rvAthleteId ? athleteById(rvAthleteId) : null;
        var rvActivity = rvAthlete && (rvAthlete.activities || []).filter(function (x) { return String(x.id) === String(rvActivityId); })[0];
        if (!rvAthlete || !rvActivity) return;
        api('POST', '/api/activities/review', { athleteId: rvAthleteId, activityId: rvActivityId, decision: rvDecision })
          .then(function (r) {
            if (r.ok && r.activity) {
              rvActivity.review = r.activity.review;
              save(); render();
              toast(rvDecision === 'keep' ? 'Piano confermato per questa attività' : 'Piano segnato da adattare');
            } else { toast((r && r.error) || 'Decisione non salvata', true); }
          })
          .catch(function (e) { toast((e && e.message) || 'Decisione non salvata', true); });
        break;
      }

      case 'changePass':
        if (!isStaff()) return;
        if (isInstallationAdmin()) { act('adminAdminPass'); return; }
        passwordModal(false);
        break;

     case 'storageInfo': {
        var h = HEALTH || {};
        var st = h.storage || 'file';
        var setup = isAdmin() && !(st === 'supabase' && !h.schemaMissing);
        openModal(
          '<h2>Archivio dei dati</h2>' +
          '<p class="hint" style="margin:-2px 0 10px">Versione ' + esc(h.version || '—') +
            (h.schemaVersion ? ' · archivio schema v' + h.schemaVersion : '') +
            (h.history ? ' · copie di sicurezza attive' : '') + '</p>' +
          '<p class="hint">' + (st === 'supabase'
            ? 'I dati sono su Supabase: restano anche quando il server si riavvia.'
            : (st === 'offline'
              ? 'Supabase è configurato ma non utilizzabile: l’accesso resta sospeso e le modifiche non vengono salvate finché il problema non è risolto.' +
                (h.schemaMissing ? ' Manca la tabella <b>fuel_state</b>: esegui il codice qui sotto nel SQL Editor di Supabase, poi pubblica di nuovo.' : '')
              : 'I dati sono in un file sul disco configurato. Sul PC restano dopo il riavvio. Su un servizio con disco effimero possono andare persi quando l’istanza viene sostituita.')) + '</p>' +
          (h.error ? '<p class="hint" style="color:var(--danger)">Ultimo errore Supabase: ' + esc(h.error) + '</p>' : '') +
          /* Le istruzioni di collegamento servono solo all'amministratore e
             finché l'archivio non è su Supabase: agli altri ruoli e a chi è
             già collegato confondono chi legge («devo fare qualcosa?»). */
          (setup
            ? '<h3 style="margin-top:16px">Collegare Supabase (piano Free)</h3>' +
              '<ol class="hint" style="font-size:13px;line-height:1.6;padding-left:18px;margin:6px 0 10px;color:var(--ink)">' +
                '<li>Crea un progetto su supabase.com e scegli il piano Free.</li>' +
                '<li>Apri il SQL Editor, incolla questo e premi Run.</li>' +
                '<li>Registra SUPABASE_URL e SUPABASE_SERVICE_KEY nelle chiavi del progetto FreeMilk; non incollare la service_role qui nel sito. Poi esegui Run per applicarle.</li>' +
              '</ol>' +
              '<textarea class="input" id="sqlText" rows="6" readonly style="font-family:ui-monospace,Menlo,monospace;font-size:11px">' + esc(SQL_SETUP) + '</textarea>' +
              '<div class="row wrap" style="gap:8px;margin-top:10px">' +
                (h.admin && h.admin.supabaseSqlEditorUrl ? '<a class="btn" href="' + esc(h.admin.supabaseSqlEditorUrl) + '" target="_blank" rel="noopener noreferrer">Apri SQL Editor</a>' : '') +
                '<button class="btn" id="sqlCopy">Copia SQL</button>' +
              '</div>'
            : '') +
          '<div class="row wrap" style="gap:8px;margin-top:10px">' +
            '<button class="btn" data-act="changePass">Cambia password</button>' +
            '<button class="btn primary" data-close>Chiudi</button>' +
          '</div>'
        );
        /* Il pulsante c'è solo quando l'archivio non è ancora su Supabase:
           senza questo controllo, con l'archivio collegato, la finestra
           sollevava `null is not an object` in console. */
        var copySql = $('#sqlCopy');
        if (copySql) copySql.addEventListener('click', function () {
          var t = $('#sqlText');
          if (!t) return;
          t.select();
          try { document.execCommand('copy'); toast('SQL copiato'); } catch (e) { toast('Copia manuale', true); }
        });
        break;
      }

      case 'newScheme': {
        var ns = {
          id: uid('s_'), name: 'Nuovo schema', load: 'moderato', adj: 0, rule: '',
          meals: [{ id: uid('m_'), name: 'Colazione', items: [] }]
        };
        S.schemes.push(ns);
        UI.schemeId = ns.id;
        save(); render();
        break;
      }

      case 'closeScheme':
        UI.schemeId = null; render();
        break;

      case 'delScheme':
        if (!sc) return;
        confirmDialog('Eliminare lo schema?', 'Verrà tolto anche dai giorni degli atleti che lo usano.', 'Elimina', function () {
          S.schemes = S.schemes.filter(function (s) { return s.id !== sc.id; });
          S.athletes.forEach(function (x) {
            x.week = x.week.map(function (id) { return id === sc.id ? null : id; });
          });
          UI.schemeId = null;
          save(); render();
        });
        break;

      case 'newMeal':
        if (!sc) return;
        sc.meals.push({ id: uid('m_'), name: 'Nuovo pasto', items: [] });
        save(); render();
        break;

      case 'saveFoodDetails': {
        var detailFood = foodById(el.getAttribute('data-id'));
        if (!detailFood) return;
        detailFood.fiber = $('#foodFiber').value === '' ? null : Math.max(0, num($('#foodFiber').value, 0));
        detailFood.sugar = $('#foodSugar').value === '' ? null : Math.max(0, num($('#foodSugar').value, 0));
        detailFood.sodium = $('#foodSodium').value === '' ? null : Math.max(0, num($('#foodSodium').value, 0));
        detailFood.source = detailFood.source || { type: 'custom', label: 'Inserito manualmente' };
        detailFood.source.verified = !!$('#foodVerified').checked;
        detailFood.source.verifiedAt = detailFood.source.verified ? todayStr() : '';
        save(); closeModal(); render(); toast('Profilo nutrizionale aggiornato');
        break;
      }

      case 'newFood': {
        var nf = { id: uid('f_'), name: 'Nuovo alimento', cat: 'Carboidrati', kcal: 0, p: 0, c: 0, fat: 0, fiber: null, sugar: null, sodium: null, scale: true,
          source: { type: 'custom', label: 'Inserito manualmente — verificare', verified: false } };
        S.foods.unshift(nf);
        save(); render();
        var inp = document.querySelector('[data-food-field="name"][data-id="' + nf.id + '"]');
        if (inp) { inp.focus(); inp.select(); }
        break;
      }

      case 'regenCode':
        api('POST', '/api/code', { id: el.getAttribute('data-id'), regenerate: true }).then(function (d) {
          if (S.auth && S.auth[el.getAttribute('data-id')]) S.auth[el.getAttribute('data-id')].passwordSet = true;
          if (d.temporaryPassword) showTemporaryPassword(d.temporaryPassword);
          render(); toast('Nuova password generata');
        }).catch(function () { toast('Non riuscito', true); });
        break;

      case 'sendCheckin': {
        var w = num(($('#mioWeight') || {}).value, 0);
        var note = ($('#mioNote') || {}).value || '';
        var checkinBody = {
          weight: w || null,
          energy: ($('#mioEnergy') || {}).value || null,
          sleepHours: ($('#mioSleep') || {}).value || null,
          adherence: ($('#mioAdherence') || {}).value || '',
          restingHr: ($('#mioRhr') || {}).value || null,
          hrv: ($('#mioHrv') || {}).value || null,
          soreness: ($('#mioSoreness') || {}).value || null,
          note: note.trim()
        };
        var finishCheckin = function (d, queued) {
          var ath = (S.athletes || [])[0];
          if (ath) {
            if (!queued) {
              if (Array.isArray(d.log)) ath.log = d.log;
              if (d.weight) ath.weight = d.weight;
            }
            // Update streak
            var todayKey = today();
            ath.streak = ath.streak || { current: 0, best: 0, lastDate: null };
            if (ath.streak.lastDate !== todayKey) {
              var yesterday = new Date();
              yesterday.setDate(yesterday.getDate() - 1);
              var yStr = dateStr(yesterday);
              if (ath.streak.lastDate === yStr) {
                ath.streak.current += 1;
              } else {
                ath.streak.current = 1;
              }
              ath.streak.lastDate = todayKey;
              if (ath.streak.current > ath.streak.best) ath.streak.best = ath.streak.current;
            }
            checkAchievements(ath);
          }
          if (window.FCOffline && window.FCOffline.cache) window.FCOffline.cache(ME, S, true);
          render();
          toast(queued ? 'Check-in in attesa di sincronizzazione' : 'Check-in inviato');
        };
        var checkinRequest = window.FCOffline && window.FCOffline.sendCheckin
          ? window.FCOffline.sendCheckin(checkinBody)
          : api('POST', '/api/checkin', checkinBody);
        checkinRequest.then(function (d) {
          finishCheckin(d || {}, !!(d && d.queued));
        }).catch(function (error) {
          /* Senza consenso ai dati di salute il server rifiuta il check-in: il
             messaggio dice dove accettarlo, invece di un errore generico. */
          if (error && error.code === 'health-consent') {
            toast('Serve il consenso ai dati di salute: è nella scheda Profilo.', true);
            return;
          }
          toast(error.message || 'Invio non riuscito', true);
        });
        break;
      }

      case 'sendMsg': {
        var txt = (($('#mioMsg') || {}).value || '').trim();
        if (!txt) { toast('Scrivi un messaggio', true); return; }
        api('POST', '/api/note', { text: txt }).then(function (d) {
          if (S.athletes[0] && Array.isArray(d.notes)) S.athletes[0].notes = d.notes;
          render(); toast('Messaggio inviato');
        }).catch(function () { toast('Invio non riuscito', true); });
        break;
      }
    }
  }

  function onChange(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (!S) return;
    if (t.hasAttribute && t.hasAttribute('data-food-exclude')) {
      syncFoodFilterControl(t);
      return;
    }
    /* «Solo da leggere»: il filtro vive solo a schermo e si azzera ricaricando
       l'app; non salva niente e non cancella nessuna notifica. */
    if (t.hasAttribute && t.hasAttribute('data-notif-unread')) {
      UI.notifUnreadOnly = !!t.checked;
      render();
      var notifToggle = $('[data-notif-unread]');
      if (notifToggle) notifToggle.focus();
      return;
    }
    /* Il filtro per gruppo delle «Notifiche recenti» vive solo a schermo e
       si azzera ricaricando l'app; non salva niente e non cancella nessuna
       notifica. */
    if (t.hasAttribute && t.hasAttribute('data-notif-group-filter')) {
      UI.notifGroupFilter = String(t.value || '');
      render();
      var notifGroupSelect = $('[data-notif-group-filter]');
      if (notifGroupSelect) notifGroupSelect.focus();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-ch-metric')) {
      var challengeMetric = window.FCChallenges ? window.FCChallenges.metricOf(t.value) : null;
      var challengeRule = $('#chRule');
      if (challengeMetric && challengeRule) challengeRule.textContent = challengeMetric.rule;
      return;
    }
    /* I filtri del Registro vivono solo a schermo: non salvano niente e non
       cancellano nessuna voce. */
    if (t.hasAttribute && t.hasAttribute('data-admin-audit-action')) {
      UI.adminAuditAction = String(t.value || '');
      renderAdmin();
      var auditActionSelect = $('[data-admin-audit-action]');
      if (auditActionSelect) auditActionSelect.focus();
      return;
    }
    if (t.hasAttribute && t.hasAttribute('data-admin-audit-user')) {
      UI.adminAuditUser = String(t.value || '');
      renderAdmin();
      var auditUserSelect = $('[data-admin-audit-user]');
      if (auditUserSelect) auditUserSelect.focus();
      return;
    }
    /* Il menù di un contesto (schema, alimento, ricetta, protocollo gara,
       nota) collega l'evidenza scelta e ridisegna il riquadro. */
    if (t.hasAttribute && t.hasAttribute('data-evidence-pick')) {
      var evidencePick = String(t.getAttribute('data-evidence-pick') || '');
      var evidenceCut = evidencePick.indexOf('|');
      if (t.value && evidenceCut > 0) {
        saveEvidenceLink(evidencePick.slice(0, evidenceCut), evidencePick.slice(evidenceCut + 1), t.value, true);
      }
      return;
    }
    if (t.id === 'revisionScheme') {
      var preview = $('#view-inbox [data-review-preview]');
      var person = athleteById(t.getAttribute('data-review-athlete'));
      if (preview && person) {
        preview.innerHTML = reviewPlan(person, { schemeId: t.value, load: t.getAttribute('data-review-load') }, 'Nuovo piano');
      }
      return;
    }
    if (t.getAttribute && String(t.getAttribute('data-act') || '').indexOf('x-') === 0) return;
    if (t.hasAttribute && t.hasAttribute('data-xchange')) return;
    var a = athlete();
    var sc = schemeById(UI.schemeId);

    if (t.id === 'foodCategory') { UI.foodCategory = t.value; UI.foodLimit = 40; render(); return; }
    if (t.id === 'foodSource') { UI.foodRemoteSource = t.value; UI.foodRemoteResults = []; UI.foodRemoteError = ''; render(); return; }
    if (t.hasAttribute('data-food-extra')) {
      var extraFood = foodById(t.getAttribute('data-id'));
      if (extraFood) {
        var extraKey = t.getAttribute('data-food-extra');
        extraFood[extraKey] = t.value === '' ? null : Math.max(0, num(t.value, 0));
        save();
      }
      return;
    }

    if (t.hasAttribute('data-act') && t.getAttribute('data-act') === 'dayScheme') {
      if (a && can('plans:write')) { a.week[+t.getAttribute('data-day')] = t.value || null; save(); render(); }
      return;
    }

    if (t.hasAttribute('data-grams')) {
      if (a) {
        a.overrides = a.overrides || {};
        a.overrides[t.getAttribute('data-grams')] = {
          foodId: t.getAttribute('data-food'), grams: Math.max(0, num(t.value, 0))
        };
        save(); render();
      }
      return;
    }

    if (t.hasAttribute('data-grams-base')) {
      var seg = t.getAttribute('data-grams-base').split('|');
      var it = findItem(sc, { meal: seg[0], item: seg[1] });
      if (it) { it.grams = Math.max(0, num(t.value, it.grams)); save(); render(); }
      return;
    }

    if (t.hasAttribute('data-meal-name')) {
      var m = findMeal(sc, t.getAttribute('data-meal-name'));
      if (m) { m.name = t.value; save(); }
      return;
    }

    if (t.hasAttribute('data-scheme-name')) { if (sc) { sc.name = t.value.trim() || sc.name; save(); render(); } return; }
    if (t.hasAttribute('data-scheme-load')) { if (sc) { sc.load = t.value; save(); render(); } return; }
    if (t.hasAttribute('data-scheme-adj')) { if (sc) { sc.adj = clamp(num(t.value, 0), -30, 30); save(); render(); } return; }
    if (t.hasAttribute('data-scheme-rule')) { if (sc) { sc.rule = t.value; save(); } return; }

    if (t.hasAttribute('data-ath')) {
      if (!a) return;
      var f = t.getAttribute('data-ath');
      if (f === 'name') a.name = t.value.trim() || a.name;
      else if (f === 'goal') a.goal = t.value;
      else if (f === 'primarySport') a.primarySport = ['ciclismo', 'corsa', 'entrambi'].indexOf(t.value) >= 0 ? t.value : 'entrambi';
      else if (f === 'macroMode') a.macroMode = t.value;
      else if (f === 'restrictions') a.restrictions = t.value;
      else if (f === 'supplements') a.supplements = t.value;
      else if (f === 'birth') a.birth = t.value === '' ? '' : clamp(num(t.value, 0), 1940, 2015);
      else if (f === 'height') a.height = t.value === '' ? '' : clamp(num(t.value, 0), 100, 230);
      else if (f === 'weight') a.weight = t.value === '' ? '' : clamp(num(t.value, 0), 30, 150);
      else if (f === 'bodyFat') a.bodyFat = t.value === '' ? '' : clamp(num(t.value, 0), 0, 60);
      else if (f === 'base') a.base = clamp(num(t.value, 2000), 800, 8000);
      else if (f === 'macroP' || f === 'macroC' || f === 'macroF') a[f] = Math.max(0, num(t.value, 0));
      save(); render();
      return;
    }

    if (t.hasAttribute('data-food-field')) {
      var ff = foodById(t.getAttribute('data-id'));
      if (!ff) return;
      var key = t.getAttribute('data-food-field');
      if (key === 'name') ff.name = t.value.trim() || ff.name;
      else if (key === 'cat') ff.cat = t.value;
      else ff[key] = Math.max(0, num(t.value, ff[key]));
      ff.source = ff.source || { type: 'custom', label: 'Inserito manualmente — verificare' };
      ff.source.verified = false;
      if (ff.source.type === 'USDA') ff.source.modified = true;
      save(); render();
      return;
    }

    if (t.hasAttribute('data-food-scale')) {
      var fs = foodById(t.getAttribute('data-food-scale'));
      if (fs) { fs.scale = t.checked; save(); render(); }
    }

    if (t.id === 'fitFile' && t.files && t.files[0]) {
      var file = t.files[0];
      var fileName = file.name || 'upload';
      var ext = fileName.toLowerCase().split('.').pop();
      if (ext === 'fit') {
        var reader = new FileReader();
        reader.onload = function (e) {
          var buf = new Uint8Array(e.target.result);
          var binary = '';
          for (var i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
          var b64 = btoa(binary);
          uploadActivityFile(fileName, b64);
        };
        reader.readAsArrayBuffer(file);
      } else {
        var reader2 = new FileReader();
        reader2.onload = function (e2) {
          uploadActivityFile(fileName, e2.target.result);
        };
        reader2.readAsText(file);
      }
      return;
    }

    if (t.hasAttribute('data-auth-field')) {
      var authId = t.getAttribute('data-auth-id');
      var authField = t.getAttribute('data-auth-field');
      var authEntry = S.auth && S.auth[authId];
      if (!authEntry) return;
      var payload = { id: authId };
      if (authField === 'user') payload.user = t.value;
      else if (authField === 'code') payload.code = t.value;
      api('POST', '/api/code', payload).then(function (d) {
        if (S.auth && S.auth[authId]) {
          S.auth[authId].user = d.user;
          S.auth[authId].passwordSet = true; t.value = ''; if (d.temporaryPassword) showTemporaryPassword(d.temporaryPassword);
        }
        toast('Credenziali aggiornate');
        render();
      }).catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
      return;
    }
  }

  function uploadActivityFile(name, content) {
    toast('Caricamento ' + name + '…');
    api('POST', '/api/upload-activity', { name: name, content: content }).then(function (r) {
      if (r.ok) {
        var ath = athlete() || (S.athletes && S.athletes[0]);
        if (ath) {
          /* Il server salva le attività nello storico condiviso e restituisce
             la lista già unita: la copia locale non va ricomposta, e le
             decisioni del coach vanno conservate. */
          ath.activities = Array.isArray(r.activities) ? r.activities : (ath.activities || []);
        }
        save(); render();
        toast((r.added != null ? r.added : r.count) + ' nuove attività importate da ' + name);
      } else { toast(r.error || 'Errore upload', true); }
    }).catch(function (e) { toast((e && e.message) || 'Upload fallito', true); });
  }

  function onInput(e) {
    var t = e.target;
    if (!t) return;
    if (t.hasAttribute && (t.hasAttribute('data-food-min') || t.hasAttribute('data-food-max'))) {
      syncFoodFilterControl(t);
      return;
    }
    if (!t.id) return;
    if (t.id === 'athSearch') {
      UI.search = t.value;
      var pos = t.selectionStart;
      render();
      var el = $('#athSearch');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (err) {} }
    } else if (t.id === 'foodLogSearch') {
      var pos3 = t.selectionStart;
      var q3 = t.value.trim().toLowerCase();
      var resDiv2 = $('#foodLogResults');
      if (resDiv2) {
        if (q3.length < 2) { resDiv2.innerHTML = ''; return; }
        var matches2 = S.foods.filter(function (f) { return f.name.toLowerCase().indexOf(q3) >= 0; }).slice(0, 8);
        resDiv2.innerHTML = matches2.map(function (f) {
          return '<div class="list-row" style="cursor:pointer" data-log-food="' + esc(f.id) + '">' +
            '<div class="grow"><b>' + esc(f.name) + '</b><div class="hint">' + f.kcal + ' kcal/100g</div></div>' +
            '<button class="btn primary sm" data-log-food="' + esc(f.id) + '">+</button></div>';
        }).join('') || '<div class="empty">Nessun risultato</div>';
      }
    } else if (t.id === 'foodSearch') {
      UI.foodQ = t.value;
      UI.foodLimit = 40;
      var pos2 = t.selectionStart;
      render();
      var el2 = $('#foodSearch');
      if (el2) { el2.focus(); try { el2.setSelectionRange(pos2, pos2); } catch (err) {} }
    }
  }

  function onSubmit(e) {
    var form = e.target;
    if (!form || !form.id) return;
    if (form.id === 'foodRemoteForm') {
      e.preventDefault();
      var foodQuery = ($('#foodRemoteQuery') || {}).value || '';
      if (foodQuery.trim().length < 2) { toast('Inserisci almeno due caratteri', true); return; }
      var srcSel = ($('#foodSource') || {}).value || UI.foodRemoteSource;
      searchFoodDatabase(foodQuery.trim(), srcSel);
    } else if (form.id === 'researchForm') {
      e.preventDefault();
      var researchQuery = ($('#researchQuery') || {}).value || '';
      if (researchQuery.trim().length < 3) { toast('Inserisci almeno tre caratteri', true); return; }
      searchLiterature(researchQuery.trim());
    }
  }

  /* Età della copia giornaliera fuori dal database. Vive nello Storage del
     progetto, non in `fuel_state_history`; la scrive il servizio quando il
     lavoro periodico gira, quindi non c'è un job esterno da controllare. */
  function backupAgeHtml(st) {
    if (!st) return '<b>Copia giornaliera fuori dal database</b><p class="hint">Stato non disponibile in questo momento.</p>';
    var warn = Number(st.warnHours) || 36;
    var stop = Number(st.stopHours) || 72;
    var badge, body;
    if (!st.at) {
      badge = '<span class="badge warn">non ancora scritta</span>';
      body = 'Il servizio ne scrive una al giorno appena l’archivio è pronto.';
    } else {
      var h = Number(st.hours) || 0;
      badge = st.stale ? '<span class="badge bad">' + esc(h) + ' ore</span>'
        : (st.recent ? '<span class="badge ok">' + esc(h) + ' ore</span>'
          : '<span class="badge warn">' + esc(h) + ' ore</span>');
      body = 'Ultima copia: ' + esc(when(st.at)) + ' · ' + esc(h) + ' ' + plur(h, 'ora', 'ore') + ' fa' +
        (st.name ? ' · ' + esc(st.name) + (Number(st.bytes) ? ' (' + esc(Math.max(1, Math.round(Number(st.bytes) / 1024))) + ' KB compressi)' : '') : '') + '.';
    }
    return '<b>Copia giornaliera fuori dal database</b> ' + badge +
      '<p class="hint">' + body +
      ' Sta nello Storage del progetto, compressa, trenta giorni: è separata dal database, quindi un errore sull’archivio non la porta via con sé.' +
      ' Avviso oltre ' + esc(warn) + ' ore, allarme oltre ' + esc(stop) + ' (sonda <code>/opsz</code>).</p>';
  }

  /* Backup: raggiungibile dalla barra laterale e dal menu "Altro" su telefono. */
  function backupModal() {
    if (!isStaff() || !S) return;
    openModal(
      '<h2>Backup dei dati</h2>' +
      '<div class="notice" id="bkOffsite">' + backupAgeHtml(null) + '</div>' +
      '<p class="hint">Esporta periodicamente una copia di sicurezza o incolla qui un backup valido e premi Applica. Include atleti, piani, alimenti e riferimenti salvati; le credenziali non sono incluse. Conserva il file in un luogo sicuro.</p>' +
      '<label class="field"><span>Contenuto del backup</span><textarea class="input backup-text" id="bkText" rows="10"></textarea></label>' +
      '<div class="modal-actions modal-actions-between">' +
        '<button class="btn" id="bkCopy">Copia</button>' +
        '<div class="staff-actions">' +
          '<button class="btn" data-close>Chiudi</button>' +
          '<button class="btn primary" id="bkApply">Applica</button>' +
        '</div>' +
      '</div>'
    );
    $('#bkText').value = JSON.stringify({ v: S.v, schemaVersion: S.schemaVersion || SCHEMA_VERSION, foods: S.foods, schemes: S.schemes, athletes: S.athletes, savedStudies: S.savedStudies || [], shareDrafts: S.shareDrafts || [], groups: S.groups || [], challenges: S.challenges || [], notifications: S.notifications || [], recipes: S.recipes || [], racePlans: S.racePlans || [] }, null, 1);
    api('GET', '/api/backup-status').then(function (st) {
      var box = $('#bkOffsite');
      if (box) box.innerHTML = backupAgeHtml(st);
    }).catch(function () {
      var box = $('#bkOffsite');
      if (box) box.innerHTML = backupAgeHtml(null);
    });
    $('#bkCopy').addEventListener('click', function () {
      $('#bkText').select();
      try { document.execCommand('copy'); toast('Copiato'); } catch (e) { toast('Copia manuale', true); }
    });
    $('#bkApply').addEventListener('click', function () {
      try {
        var d = JSON.parse($('#bkText').value);
        applySnapshot(d);
        save(); closeModal(); render(); toast('Backup ripristinato');
      } catch (err) {
        toast(err.message || 'Backup non valido', true);
      }
    });
  }

  function showTemporaryPassword(password) {
    openModal('<h2>Nuova password temporanea</h2><p>Copiala ora e consegnala in privato all’atleta. Non sarà più recuperabile.</p><input class="input" readonly aria-label="Password temporanea" value="' + esc(password || '') + '"><button class="btn" data-close>Ho conservato la password</button>');
  }
  function doLogout() {
    var done = function () { setToken(''); Promise.resolve(window.FCDevice ? window.FCDevice.logout() : null).finally(function () { location.reload(); }); };
    api('POST', '/api/logout', {}).then(done).catch(done);
  }

  /* Scarica l'archivio completo usando il token della sessione: un semplice
     link non basterebbe dove i cookie sono bloccati dal browser in-app. */
  function downloadExport() {
    if (!isAdmin()) return;
    var password = window.prompt('Per scaricare l’archivio inserisci la password attuale dell’amministratore');
    if (!password) return;
    var headers = { 'x-reauth-password': password };
    if (token()) headers.Authorization = 'Bearer ' + token();
    fetch('/api/admin/export', { headers: headers })
      .then(function (r) {
        if (!r.ok) throw new Error('esportazione non riuscita (HTTP ' + r.status + ')');
        return r.blob();
      })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'fuel-coach-' + todayStr() + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        toast('Archivio scaricato');
      })
      .catch(function (e) { toast((e && e.message) || 'Non riuscito', true); });
  }

  /* Rapporto operativo mensile: il file di testo o PDF arriva dal server con i
     soli aggregati del mese scelto. Nessuna scrittura e nessun invio. */
  function downloadOpsReport(format) {
    if (!isAdmin()) return;
    var isPdf = format === 'pdf';
    var input = document.getElementById('adminReportMonth');
    var month = input && input.value ? String(input.value) : '';
    if (!/^\d{4}-\d{2}$/.test(month)) {
      toast('Scegli un mese valido per il rapporto', true);
      return;
    }
    var headers = {};
    var tk = token();
    if (tk) headers.Authorization = 'Bearer ' + tk;
    fetch('/api/admin/ops-report?month=' + encodeURIComponent(month) + (isPdf ? '&format=pdf' : ''),
      { credentials: 'same-origin', headers: headers })
      .then(function (r) {
        if (!r.ok) {
          return r.text().then(function (text) {
            var message = null;
            try { message = JSON.parse(text).error; } catch (e) { message = null; }
            toast(message || (isPdf ? 'Rapporto operativo PDF non scaricato.' : 'Rapporto operativo non scaricato.'), true);
          });
        }
        return r.blob().then(function (blob) {
          var url = URL.createObjectURL(blob);
          var link = document.createElement('a');
          link.href = url;
          link.download = 'fuel-coach-rapporto-operativo-' + month + (isPdf ? '.pdf' : '.txt');
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
          toast(isPdf ? 'Rapporto operativo mensile in PDF scaricato.' : 'Rapporto operativo mensile scaricato.');
        });
      })
      .catch(function () {
        toast(isPdf ? 'Rapporto operativo PDF non scaricato.' : 'Rapporto operativo non scaricato.', true);
      });
  }

  /* ===================== amministrazione del sito ===================== */
  var ADMIN_TAB = 'panoramica';
  var ADMIN_DATA = {
    loading: false,
    error: '',
    overview: null,
    users: null,
    sessions: null,
    backups: null,
    backupStatus: null,
    audit: null,
    settings: null,
    integrity: null
  };

  var ADMIN_SECTIONS = [
    { label: 'Stato e configurazione', tabs: [
      ['panoramica', 'Panoramica'], ['sistema', 'Sistema'], ['impostazioni', 'Impostazioni'], ['passaggio', 'Passaggio tecnico']
    ] },
    { label: 'Accessi e registro', tabs: [
      ['utenti', 'Utenti'], ['staff', 'Staff'], ['sessioni', 'Sessioni'], ['registro', 'Registro']
    ] },
    { label: 'Archivio', tabs: [
      ['backup', 'Backup'], ['integrita', 'Integrità'], ['manutenzione', 'Manutenzione']
    ] }
  ];

  function when(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); }
    catch (e) { return String(ts); }
  }

  var ADMIN_REQUEST = 0;
  function adminLoad(tab) {
    var sequence = ++ADMIN_REQUEST;
    function store(key) {
      return function (value) {
        if (sequence === ADMIN_REQUEST) ADMIN_DATA[key] = value;
      };
    }
    ADMIN_TAB = tab || ADMIN_TAB;
    ADMIN_DATA.loading = true;
    ADMIN_DATA.error = '';
    if (ADMIN_TAB === 'panoramica') ADMIN_DATA.overview = null;
    if (ADMIN_TAB === 'utenti') ADMIN_DATA.users = null;
    if (ADMIN_TAB === 'sessioni') ADMIN_DATA.sessions = null;
    if (ADMIN_TAB === 'backup') { ADMIN_DATA.backups = null; ADMIN_DATA.backupStatus = null; }
    if (ADMIN_TAB === 'registro') ADMIN_DATA.audit = null;
    if (ADMIN_TAB === 'impostazioni') ADMIN_DATA.settings = null;
    if (ADMIN_TAB === 'integrita') ADMIN_DATA.integrity = null;
    /* Le caselle spuntate in una visita precedente non devono restare spuntate. */
    if (ADMIN_TAB === 'sistema' && window.FCAdmin) FCAdmin.reset();
    renderAdmin();

    var request;
    if (ADMIN_TAB === 'panoramica') {
      request = api('GET', '/api/admin/overview').then(store('overview'));
    } else     if (ADMIN_TAB === 'utenti') {
      request = api('GET', '/api/admin/users').then(store('users'));
    } else if (ADMIN_TAB === 'staff') {
      request = window.FCGovernance ? FCGovernance.loadStaff() : Promise.resolve();
    } else if (ADMIN_TAB === 'sessioni') {
      request = api('GET', '/api/admin/sessions').then(store('sessions'));
    } else if (ADMIN_TAB === 'backup') {
      /* Due letture: le copie dentro l'archivio e l'età del backup cifrato
         fuori sede, che è quella che fa scattare la sonda. */
      request = Promise.all([
        api('GET', '/api/admin/backups').then(store('backups')),
        api('GET', '/api/backup-status').then(store('backupStatus')).catch(function () { store('backupStatus')(null); })
      ]);
    } else if (ADMIN_TAB === 'impostazioni') {
      request = api('GET', '/api/admin/settings').then(store('settings'));
    } else if (ADMIN_TAB === 'registro') {
      request = api('GET', '/api/admin/audit?limit=150').then(store('audit'));
    } else if (ADMIN_TAB === 'integrita') {
      request = api('GET', '/api/admin/integrity').then(store('integrity'));
    } else if (ADMIN_TAB === 'sistema') {
      /* Stato, quote e riparazioni: tre letture che non si bloccano a vicenda. */
      request = window.FCAdmin ? FCAdmin.load() : Promise.resolve();
    } else if (ADMIN_TAB === 'passaggio') {
      request = window.FCAdmin ? FCAdmin.loadHandoff() : Promise.resolve();
    } else if (ADMIN_TAB === 'manutenzione') {
      request = api('GET', '/api/admin/overview').then(store('overview'));
    } else {
      request = Promise.resolve();
    }
    return request.then(function () {
      if (sequence !== ADMIN_REQUEST) return;
      ADMIN_DATA.loading = false;
      renderAdmin();
      /* La prova di ripristino arriva dopo: il riquadro esiste già. */
      if (ADMIN_TAB === 'backup' && window.FCGovernance) FCGovernance.loadDrill();
    }).catch(function (e) {
      if (sequence !== ADMIN_REQUEST) return;
      ADMIN_DATA.loading = false;
      ADMIN_DATA.error = (e && (e.message || e.error)) || 'caricamento non riuscito';
      renderAdmin();
    });
  }

  /* L'anteprima per ruolo apre la schermata principale del ruolo con i dati
     di esempio: nessun tema da scegliere, la tavolozza è una sola. */
  function rolePreviewLanding(role, person) {
    if (role === 'atleta') {
      UI.athleteId = person ? person.id : null;
      UI.day = (new Date(todayStr() + 'T12:00Z').getUTCDay() + 6) % 7;
      if (window.FCAthlete && window.FCAthlete.setThemeTab) window.FCAthlete.setThemeTab('oggi');
    } else {
      UI.view = role === 'admin' ? 'admin' : 'atleti';
      UI.athleteId = person ? person.id : null;
    }
    render();
  }

  function openRolePreview() {
    openModal('<section class="role-preview-tool"><header><h2>Anteprima per ruolo</h2>' +
      '<button class="btn" type="button" data-close>Chiudi</button></header>' +
      '<p class="hint">Esplora la navigazione e le schermate del ruolo con dati di esempio.</p>' +
      '<div class="role-preview-controls">' +
      '<label>Ruolo<select class="input" id="previewRole"><option value="coach">Coach</option>' +
      '<option value="nutrizionista">Nutrizionista</option><option value="nutricoach">Nutricoach</option>' +
      '<option value="atleta">Atleta</option><option value="admin">Amministratore</option></select></label>' +
      '<label>Formato<select class="input" id="previewFormat"><option value="desktop">Desktop</option>' +
      '<option value="mobile">Telefono</option></select></label><button class="btn primary" type="button" id="previewApply">Apri anteprima</button></div>' +
      '<iframe id="previewFrame" title="Anteprima delle schermate" tabindex="0" sandbox="allow-scripts"></iframe></section>');
    var role = $('#previewRole');
    var format = $('#previewFormat');
    var frame = $('#previewFrame');
    function updatePreview() {
      frame.title = 'Anteprima ' + role.selectedOptions[0].textContent;
      frame.src = '/api/admin/role-preview?' + new URLSearchParams({ role: role.value }).toString();
    }
    $('#previewApply').addEventListener('click', updatePreview);
    format.addEventListener('change', function () { frame.classList.toggle('phone', format.value === 'mobile'); });
    updatePreview();
    role.focus();
  }

  function renderAdmin() {
    var host = $('#view-admin');
    if (!host) return;
    var focused = document.activeElement;
    var restoreTabFocus = focused && host.contains(focused) && (focused.hasAttribute('data-admin-tab') || focused.hasAttribute('data-admin-shortcut'));
    var sections = '<nav class="admin-sections" aria-label="Sezioni di amministrazione">' + ADMIN_SECTIONS.map(function (section) {
      return '<div class="admin-section" role="group" aria-label="' + section.label + '">' +
        '<div class="staff-nav-caption" aria-hidden="true">' + section.label + '</div><div class="admin-section-actions">' +
        section.tabs.map(function (t) {
          return '<button class="btn" data-admin-tab="' + t[0] + '"' +
            (ADMIN_TAB === t[0] ? ' aria-current="page"' : '') + '>' + t[1] + '</button>';
        }).join('') + '</div></div>';
    }).join('') + '</nav>';
    host.innerHTML =
      '<div class="card admin-workspace">' +
        '<div class="card-head">' +
          '<h1>Amministrazione del sito</h1>' +
          '<div class="admin-header-actions">' +
            (window.FCTheme && window.FCTheme.fontPicker ? window.FCTheme.fontPicker() : '') +
            '<button class="btn sm" data-act="rolePreview">Anteprima per ruolo</button>' +
            '<button class="btn sm" data-act="adminRefresh">Aggiorna</button>' +
            (ADMIN_TAB === 'backup' ? '<button class="btn sm ghost" data-act="adminExport">Scarica archivio completo</button>' : '') +
          '</div>' +
        '</div>' +
        sections +
        '<div class="card-body" id="adminBody">' + adminBody() + '</div>' +
      '</div>';
    if (restoreTabFocus) {
      var nextFocus = host.querySelector('[data-admin-shortcut][aria-pressed="true"]') ||
        host.querySelector('.admin-sections [aria-current="page"]');
      if (nextFocus) nextFocus.focus();
    }
  }

  function adminBody() {
    if (ADMIN_DATA.loading) return '<div class="empty">Caricamento…</div>';
    if (ADMIN_DATA.error) return '<div class="notice notice-bad">' + esc(ADMIN_DATA.error) + '</div>';
    if (ADMIN_TAB === 'panoramica') return adminOverview();
    if (ADMIN_TAB === 'utenti') return adminUsers();
    if (ADMIN_TAB === 'staff') return window.FCGovernance ? FCGovernance.staffPane() : '';
    if (ADMIN_TAB === 'sessioni') return adminSessions();
    if (ADMIN_TAB === 'backup') return adminBackups();
    if (ADMIN_TAB === 'manutenzione') return adminMaintenance();
    if (ADMIN_TAB === 'impostazioni') return adminSettings();
    if (ADMIN_TAB === 'registro') return adminAudit();
    if (ADMIN_TAB === 'sistema') return window.FCAdmin ? FCAdmin.pane() : '';
    if (ADMIN_TAB === 'integrita') return adminIntegrity();
    if (ADMIN_TAB === 'passaggio') return window.FCAdmin ? FCAdmin.handoffPane() : '';
    return '';
  }

  /* "1 sessione" invece di "1 sessioni": i numeri del pannello sono contati a mano. */
  function plur(n, one, many) {
    return Number(n) === 1 ? one : many;
  }

  function kv(rows) {
    return '<dl class="kv">' + rows.map(function (r) {
      return '<dt>' + esc(r[0]) + '</dt><dd>' + r[1] + '</dd>';
    }).join('') + '</dl>';
  }

  function adminOverview() {
    var d = ADMIN_DATA.overview;
    if (!d) return '';
    var storageBadge = d.storage === 'supabase' ? '<span class="badge ok">Supabase</span>'
      : d.storage === 'offline' ? '<span class="badge bad">Supabase non raggiungibile</span>'
      : '<span class="badge warn">Archivio locale</span>';
    var writeBadge = d.canWrite ? '<span class="badge ok">scrittura attiva</span>' : '<span class="badge bad">scrittura bloccata</span>';
    var c = d.counts || {};
    var size = d.archiveSizeWarn || { bytes: 0, warnMb: 8, stopMb: 20 };
    var mb = (size.bytes || 0) / 1048576;
    var sizeBadge = mb >= size.stopMb ? '<span class="badge bad">oltre la soglia: salvataggi lenti</span>'
      : mb >= size.warnMb ? '<span class="badge warn">in crescita: alleggerire la storia</span>'
      : '<span class="badge ok">nella norma</span>';
    var sizeText = mb.toFixed(2) + ' MB ' + sizeBadge;
    return '<section class="workspace-metrics" aria-label="Stato operativo">' +
      workspaceMetric('Archivio', d.storage === 'supabase' ? 'Supabase' : d.storage === 'offline' ? 'Non raggiungibile' : 'Locale') +
      workspaceMetric('Scrittura', d.canWrite ? 'Attiva' : 'Bloccata') +
      workspaceMetric('Copie di sicurezza', d.historyReady ? 'Attive' : 'Non attive') +
      '</section>' + kv([
      ['Versione', esc(d.version) + ' · schema v' + esc(d.schemaVersion)],
      ['Archivio', storageBadge + ' ' + writeBadge + (d.supabaseHost ? ' <span class="hint">' + esc(d.supabaseHost) + '</span>' : '')],
      ['Copie di sicurezza', d.historyReady ? '<span class="badge ok">attive</span> ultima ' + esc(when(d.lastSnapshotAt)) : '<span class="badge warn">non attive</span>'],
      ['Server', esc(d.node) + ' · ' + Math.round((d.uptimeSeconds || 0) / 60) + ' min · ' + esc(d.memoryMb) + ' MB'],
      ['Dimensione archivio', sizeText + ' <span class="hint">(soglia ' + esc(size.warnMb) + ' MB, attenzione oltre ' + esc(size.stopMb) + ' MB)</span>'],
      ['Utenti', esc(c.athletes) + ' ' + plur(c.athletes, 'atleta', 'atleti') + ' · ' + esc(c.auths) + ' ' + plur(c.auths, 'accesso', 'accessi') + ' · ' + esc(c.sessions) + ' ' + plur(c.sessions, 'sessione', 'sessioni') + ' ' + plur(c.sessions, 'attiva', 'attive')],
      ['Dati', esc(c.foods) + ' ' + plur(c.foods, 'alimento', 'alimenti') + ' · ' + esc(c.schemes) + ' ' + plur(c.schemes, 'schema', 'schemi') + ' · ' + esc(c.recipes) + ' ' + plur(c.recipes, 'ricetta', 'ricette') + ' · ' + esc(c.groups) + ' ' + plur(c.groups, 'gruppo', 'gruppi')],
      ['Attività', esc(c.checkins) + ' check-in · ' + esc(c.foodLogEntries) + ' ' + plur(c.foodLogEntries, 'pasto registrato', 'pasti registrati') + ' · ' + esc(c.notifications) + ' ' + plur(c.notifications, 'notifica', 'notifiche')],
      ['Ultima modifica', esc(when(d.updatedAt))],
      ['Manutenzione', d.settings && d.settings.maintenance ? '<span class="badge bad">attiva: solo tu puoi entrare</span>' : '<span class="badge ok">spenta</span>'],
      ['Password amministratore', d.adminPasswordFromEnv ? 'inizializzata da ambiente (modificabile qui)' : 'salvata nell\'archivio (modificabile qui)'],
      ['Errori archivio', d.storageError || d.lastRemoteError ? '<span class="admin-error">' + esc(d.storageError || d.lastRemoteError) + '</span>' : 'nessuno'],
      /* Gli errori JavaScript degli utenti, contati per firma: la lista completa
         resta nel registro, qui basta sapere se stanno crescendo. */
      ['Errori del client', (function () {
        var c = d.clientErrorCount || {};
        var total = Number(c.total) || 0;
        if (!total) return '<span class="badge ok">nessuno</span>';
        var top = (c.top || [])[0];
        return '<span class="badge ' + (total > 20 ? 'bad' : 'warn') + '">' + esc(total) + ' in ' + esc(c.signatures || 0) + ' firme</span>' +
          (top ? ' <span class="hint admin-hint">più frequente: ' + esc(top.signature) + ' (' + esc(top.count) + ')</span>' : '');
      })()]
    ]) +
      '<section class="notice" aria-labelledby="adminReportTitle">' +
        '<b id="adminReportTitle">Rapporto operativo mensile</b>' +
        '<p class="hint">Scegli il mese e scarica un file di testo o in PDF con atleti attivi, pasti e check-in registrati, aderenza media al piano, proposte accettate e rifiutate, consegne notifiche per esito, stato di backup e ripristino, incidenti registrati e accessi di supporto. Solo aggregati: nessun valore individuale di peso, sonno o referti; la generazione è in sola lettura, non cambia l’archivio e non invia nulla.</p>' +
        '<div class="admin-inline-form">' +
          '<label class="field"><span>Mese del rapporto</span>' +
          '<input class="input" id="adminReportMonth" type="month" value="' + esc(todayStr().slice(0, 7)) + '"></label>' +
          '<button type="button" class="btn sm" data-act="adminOpsReport">Scarica rapporto operativo</button>' +
          '<button type="button" class="btn sm" data-act="adminOpsReportPdf">Scarica PDF</button>' +
        '</div>' +
      '</section>';
  }

  function adminUsers() {
    var d = ADMIN_DATA.users;
    if (!d) return '';
    var setByLabel = {
      initial: 'iniziale',
      user: 'scelta dall’utente',
      admin: 'reimpostata dall’amministratore',
      generated: 'generata',
      env: 'da variabile d’ambiente',
      assente: 'assente'
    };
    /* Una riga per persona invece di sei colonne: sul telefono le colonne oltre
       «Password» finivano fuori dalla scheda e il pulsante «Esci» non si vedeva. */
    var rows = d.users.map(function (u) {
      var badge = u.role === 'admin' ? '<span class="badge bad">amministratore</span>'
        : u.role === 'coach' ? '<span class="badge ok">coach</span>'
        : u.role === 'nutrizionista' ? '<span class="badge ok">nutrizionista</span>'
        : u.role === 'nutricoach' ? '<span class="badge ok">nutricoach</span>'
        : '<span class="badge">atleta</span>';
      var pass = u.role === 'atleta'
        ? 'protetta con hash'
        : (u.passwordManagedByEnv ? 'password da variabile d’ambiente'
          : 'password impostata (' + esc(setByLabel[u.passwordSetBy] || u.passwordSetBy || 'assente') + ')');
      return '<div class="list-row admin-row"><div class="grow">' + badge + ' <b>' + esc(u.name || '') + '</b>' +
        '<div class="hint"><code>' + esc(u.user || '—') + '</code> · ' + pass + '</div>' +
        '<div class="hint">Ultimo accesso ' + esc(when(u.lastLogin)) + ' · ' + esc(u.sessions || 0) + ' ' +
        plur(u.sessions || 0, 'sessione attiva', 'sessioni attive') + '</div></div>' +
        '<div class="admin-row-actions">' +
          (u.role === 'atleta' ? '<button class="btn sm ghost" data-act="adminAthletePass" data-id="' + esc(u.id) + '">Nuova password</button>' : '') +
          (u.role === 'atleta' ? '<button class="btn sm ghost danger" data-act="adminRevokeAthlete" data-id="' + esc(u.id) + '">Esci</button>' : '') +
        '</div></div>';
    }).join('');
    return rows +
      '<p class="hint">Le password degli atleti sono conservate come <b>hash</b>: non si possono leggere, nemmeno da qui. Per consegnarne una usa <b>Nuova password</b>: viene mostrata una sola volta, con il comando registrato. Chi non deve gestire gli accessi non deve avere accesso a questa pagina.</p>';
  }

  function adminSessions() {
    var d = ADMIN_DATA.sessions;
    if (!d) return '';
    /* Una riga per sessione invece di sette colonne: su un telefono la data
       d'inizio si spezzava a metà e «Disconnetti» restava fuori dalla scheda. */
    var body = d.sessions.length ? d.sessions.map(function (s) {
      var badge = s.role === 'admin' ? '<span class="badge bad">admin</span>'
        : s.role === 'coach' ? '<span class="badge ok">coach</span>'
        : s.role === 'nutrizionista' ? '<span class="badge ok">nutrizionista</span>'
        : s.role === 'nutricoach' ? '<span class="badge ok">nutricoach</span>' : '<span class="badge">atleta</span>';
      return '<div class="list-row admin-row"><div class="grow">' + badge + ' <b>' + esc(s.name) + '</b>' +
        '<div class="hint">' + esc(s.ip || '—') + ' · inizio ' + esc(when(s.created)) + '</div>' +
        '<div class="hint">Ultima attività ' + esc(when(s.seen)) + (s.agent ? ' · ' + esc(s.agent) : '') + '</div></div>' +
        '<div class="admin-row-actions">' +
          (s.id ? '<button class="btn sm ghost" data-act="adminRevokeDevice" data-id="' + esc(s.id) + '">Disconnetti</button>' : '') +
        '</div></div>';
    }).join('') : '<div class="empty">Nessuna sessione attiva.</div>';
    return '<div class="admin-toolbar">' +
      '<div class="hint">' + esc(d.total) + ' ' + plur(d.total, 'sessione attiva', 'sessioni attive') + '. Il token non è mai mostrato.</div>' +
      '<button class="btn sm danger" data-act="adminRevokeAll">Chiudi tutte le altre sessioni</button></div>' +
      body;
  }

  function adminBackups() {
    var d = ADMIN_DATA.backups;
    if (!d) return '';
    var offsite = '<div class="notice">' + backupAgeHtml(ADMIN_DATA.backupStatus) + '</div>';
    /* Copie giornaliere fuori dal database: elenco e ripristino dalla stessa
       tabella. Si mostrano anche quando lo storico nel database non risponde,
       perché è proprio lì che servono di più. */
    var dailyCopies = (d.offsite && d.offsite.copies) || [];
    var daily = dailyCopies.length
      ? '<div class="notice"><b>Elenco delle copie giornaliere</b>' +
        '<p class="hint">Nello Storage del progetto, compresse, una al giorno per trenta giorni. Le scrive il servizio: non c\'è niente da avviare.</p>' +
        /* Una riga per copia invece di una tabella: su un telefono le tre
           colonne stringevano la data spezzandola e tagliavano «Ripristina». */
        dailyCopies.map(function (c) {
          var size = Number(c.bytes) || 0;
          var day = String(c.name || '').replace(/^fuel-/, '').replace(/\.json\.gz$/, '');
          return '<div class="list-row admin-row"><div class="grow"><b>' + esc(day) + '</b> ' +
            '<span class="chip">' + (size ? esc(Math.max(1, Math.round(size / 1024))) + ' KB' : '—') + '</span></div>' +
            '<div class="admin-row-actions">' +
            '<button class="btn sm" data-act="adminCheckCopy" data-name="' + esc(c.name) + '" data-label="copia del ' + esc(day) + '">Controlla</button>' +
            '<button class="btn sm ghost" data-act="adminRestore" data-name="' + esc(c.name) + '">Ripristina</button></div></div>';
        }).join('') + '</div>'
      : '';
    if (!d.available) {
      return offsite + daily + '<div class="notice">' + esc(d.reason || 'Storico non disponibile.') + '</div>' +
        '<p class="hint">Usa <b>Scarica archivio completo</b> per esportare i dati, oppure apri il backup manuale dalla barra laterale.</p>' +
        /* La prova di ripristino riguarda la copia fuori sede: si mostra anche
           quando lo storico interno non è disponibile. */
        (window.FCGovernance ? FCGovernance.drillCard() : '');
    }
    /* Una riga per copia, come per le copie giornaliere: quattro colonne su un
       telefono tagliavano «Ripristina» e la data andava a capo a metà. */
    var rows = (d.backups || []).map(function (b) {
      var kind = b.label === 'manuale' ? '<span class="badge">manuale</span>'
        : (b.label === 'pre-ripristino' ? '<span class="badge warn">pre-ripristino</span>'
          : '<span class="hint">automatica</span>');
      return '<div class="list-row admin-row"><div class="grow"><b>' + esc(when(new Date(b.created_at).getTime())) + '</b> ' +
        kind + ' <span class="hint">schema v' + esc(b.schema_version) + '</span></div>' +
        '<div class="admin-row-actions">' +
          '<button class="btn sm" data-act="adminCheckCopy" data-id="' + esc(b.id) + '" data-label="copia del ' + esc(when(new Date(b.created_at).getTime())) + '">Controlla</button>' +
          '<button class="btn sm ghost" data-act="adminRestore" data-id="' + esc(b.id) + '">Ripristina</button>' +
        '</div></div>';
    }).join('') || '<div class="empty">Nessuna copia registrata: la prima arriva entro un\'ora dall\'avvio.</div>';
    /* Archivi creati prima della colonna label: le copie si mostrano senza
       tipo, con la riga di SQL che lo riattiva. */
    var labelHint = d.labelsAvailable === false
      ? '<div class="notice"><b>Tipo di copia non disponibile</b>' +
        '<p class="hint">Il database non ha la colonna dell\'etichetta, quindi ogni copia appare «automatica». Per attivarla, esegui nel SQL Editor di Supabase: <code>alter table fuel_state_history add column if not exists label text;</code></p></div>'
      : '';
    return '<div class="admin-stack">' + offsite + daily +
      '<div class="admin-toolbar">' +
      '<div><b>Storico nel database</b>' +
      '<div class="hint">Una copia ogni ' + esc(d.settings ? d.settings.intervalMinutes : 60) + ' minuti, conservate ' + esc(d.settings ? d.settings.retentionDays : 14) + ' giorni.</div></div>' +
      '<button class="btn sm primary" data-act="adminSnapshot">Crea copia adesso</button></div>' +
      labelHint +
      '<div class="staff-list">' + rows + '</div>' + '</div>' +
      (window.FCGovernance ? FCGovernance.drillCard() : '');
  }

  function adminMaintenance() {
    var o = ADMIN_DATA.overview || {};
    var settingsNow = (ADMIN_DATA.settings && ADMIN_DATA.settings.settings) || o.settings || {};
    return '<div class="admin-stack">' +
      '<div class="notice"><b>Manutenzione</b><p class="hint">Con la manutenzione attiva solo l\'amministratore può usare il gestionale: coach e atleti ricevono un avviso di servizio chiuso.</p>' +
        '<button class="btn ' + (settingsNow.maintenance ? 'danger' : 'primary') + ' sm" data-act="adminToggleMaintenance">' + (settingsNow.maintenance ? 'Disattiva manutenzione' : 'Attiva manutenzione') + '</button></div>' +
      '<div class="notice"><b>Pulizia</b><p class="hint">Chiude le sessioni scadute, limita le notifiche accumulate e azzera il conteggio degli errori del client (il registro ne tiene la traccia).</p>' +
        '<button class="btn sm" data-act="adminCleanup">Esegui pulizia</button></div>' +
      '<div class="notice notice-bad"><b>Ripristino dati dimostrativi</b><p class="hint">Cancella piani, atleti e messaggi reali e ricrea i dati di esempio. Password di amministratore, impostazioni e registro restano.</p>' +
        '<button class="btn danger sm" data-act="adminResetDemo">Ripristina dati dimostrativi</button></div>' +
      '<div class="notice"><b>Password</b><p class="hint">Reimposta la password del coach o la tua.</p>' +
        '<div class="staff-actions"><button class="btn sm" data-act="adminCoachPass">Nuova password coach</button>' +
        '<button class="btn sm" data-act="adminAdminPass">Cambia la mia password</button></div></div>' +
    '</div>';
  }

  function adminSettings() {
    var d = ADMIN_DATA.settings;
    if (!d) return '';
    var s = d.settings;
    var field = function (id, label, value, min, max, hint) {
      return '<label class="field"><span>' + esc(label) + '</span>' +
        '<input class="input" id="' + id + '" type="number" min="' + min + '" max="' + max + '" value="' + esc(value) + '">' +
        (hint ? '<small class="hint">' + esc(hint) + '</small>' : '') + '</label>';
    };
    return '<div class="admin-form">' +
      field('setLoginMax', 'Tentativi di accesso prima del blocco', s.loginMaxFailures, d.bounds.loginMaxFailures[0], d.bounds.loginMaxFailures[1], 'per indirizzo IP, finestra di 10 minuti') +
      field('setRateLimit', 'Richieste API al minuto', s.rateLimitMax, d.bounds.rateLimitMax[0], d.bounds.rateLimitMax[1]) +
      field('setSnapshotInterval', 'Copia di sicurezza ogni (minuti)', s.snapshotIntervalMinutes, d.bounds.snapshotIntervalMinutes[0], d.bounds.snapshotIntervalMinutes[1]) +
      field('setSnapshotRetention', 'Conservazione copie (giorni)', s.snapshotRetentionDays, d.bounds.snapshotRetentionDays[0], d.bounds.snapshotRetentionDays[1]) +
      field('setSessionTtl', 'Durata sessione (giorni)', s.sessionTtlDays, d.bounds.sessionTtlDays[0], d.bounds.sessionTtlDays[1]) +
      (window.FCGovernance ? FCGovernance.remindersFields(s) : '') +
      '<label class="admin-check"><input type="checkbox" id="setAthletePass"' + (s.allowAthleteSelfPassword ? ' checked' : '') + '><span>L\'atleta può cambiare la propria password</span></label>' +
      /* Obbligo di secondo fattore: chi non lo ha attivato entra ma può solo
         attivarlo, così nessuno resta chiuso fuori. */
      '<label class="admin-check"><input type="checkbox" id="setMfaRequired"' + (s.mfaRequiredForStaff ? ' checked' : '') + '><span>Richiedi la verifica a due fattori per coach e amministratore</span></label>' +
      '<p class="hint">Chi non l\'ha attivata continua a entrare, ma vede solo «Sicurezza accesso» finché non la configura. Le sessioni già aperte non vengono chiuse.</p>' +
      /* Separazione dei compiti: era una promessa dei documenti senza un comando
         a schermo, e un\'installazione con una persona sola non poteva
         spegnerla. Accesa di default. */
      '<label class="admin-check"><input type="checkbox" id="setSeparation"' + (s.separationOfDuties ? ' checked' : '') + '><span>Separazione dei compiti: il coach non scrive la nutrizione, il nutrizionista non scrive l\'allenamento</span></label>' +
      '<p class="hint">Tutti leggono tutto; cambia chi può <b>modificare</b>. Spegnila quando una sola persona copre entrambi i ruoli.</p>' +
      '<div class="admin-actions"><button class="btn primary" data-act="adminSaveSettings">Salva impostazioni</button></div>' +
    '</div>' +
    (window.FCThemeAdmin ? window.FCThemeAdmin.panel(s.theme, d.themeDefaults) : '');
  }

  /* Il filtro del Registro lavora solo sulle voci già lette, non cancella
     niente e non chiama il server. `__none__` indica le operazioni senza
     utente. */
  function auditMatches(entry, action, user) {
    if (!entry) return false;
    if (action && String(entry.action || '') !== action) return false;
    if (user === '__none__') return !String(entry.user || '');
    if (user && String(entry.user || '') !== user) return false;
    return true;
  }

  function auditValues(entries, field) {
    var seen = {}, out = [];
    (Array.isArray(entries) ? entries : []).forEach(function (entry) {
      if (!entry) return;
      var value = String(entry[field] || '');
      if (!value || seen[value]) return;
      seen[value] = true;
      out.push(value);
    });
    return out;
  }

  function adminAudit() {
    var d = ADMIN_DATA.audit;
    if (!d) return '';
    /* Il registro conserva l'identificativo dell'atleta; qui si mostra il nome,
       così «chi» si legge davvero (era una promessa della scheda Staff). */
    var names = {};
    ((S && S.athletes) || []).forEach(function (a) { if (a && a.id) names[a.id] = a.name || a.id; });
    var label = function (value) { return names[value] || value; };
    var entries = Array.isArray(d.entries) ? d.entries : [];
    var filterAction = String(UI.adminAuditAction || '');
    var filterUser = String(UI.adminAuditUser || '');
    var actions = auditValues(entries, 'action');
    if (filterAction && actions.indexOf(filterAction) < 0) actions.push(filterAction);
    actions.sort(function (a, b) { return a.localeCompare(b, 'it'); });
    var users = auditValues(entries, 'user');
    if (filterUser && filterUser !== '__none__' && users.indexOf(filterUser) < 0) users.push(filterUser);
    users.sort(function (a, b) { return String(label(a)).localeCompare(String(label(b)), 'it'); });
    var hasNoUser = entries.some(function (entry) { return entry && !String(entry.user || ''); });
    var actionOptions = '<option value=""' + (filterAction ? '' : ' selected') + '>Tutte le azioni</option>' +
      actions.map(function (action) {
        return '<option value="' + esc(action) + '"' + (filterAction === action ? ' selected' : '') + '>' +
          esc(action) + '</option>';
      }).join('');
    var userOptions = '<option value=""' + (filterUser ? '' : ' selected') + '>Tutti gli utenti</option>' +
      users.map(function (user) {
        return '<option value="' + esc(user) + '"' + (filterUser === user ? ' selected' : '') + '>' +
          esc(label(user)) + '</option>';
      }).join('') +
      (hasNoUser || filterUser === '__none__'
        ? '<option value="__none__"' + (filterUser === '__none__' ? ' selected' : '') + '>Senza utente</option>'
        : '');
    var filtered = entries.filter(function (entry) { return auditMatches(entry, filterAction, filterUser); });
    var filterOn = !!(filterAction || filterUser);
    /* Una riga per operazione invece di sei colonne: su un telefono Oggetto e
       Indirizzo non si potevano raggiungere, e la data andava a capo. */
    var rows = filtered.map(function (e) {
      var badge = e.ok ? '<span class="badge ok">ok</span>' : '<span class="badge bad">rifiutato</span>';
      return '<div class="list-row admin-row"><div class="grow"><b>' + esc(when(e.at)) + '</b> ' + badge +
        ' <span class="chip">' + esc(e.action) + '</span>' +
        '<div class="hint">' + esc(e.role) + (e.user ? ' · ' + esc(label(e.user)) : '') +
        ' · oggetto ' + esc(label(e.target) || '—') + '</div>' +
        '<div class="hint">Indirizzo ' + esc(e.ip || '—') + '</div></div></div>';
    }).join('') || (filterOn
      ? '<div class="empty">Nessuna operazione con questi filtri</div>'
      : '<div class="empty">Ancora nessuna operazione registrata.</div>');
    var filters = '<div class="admin-inline-form admin-audit-filters">' +
      '<label class="field"><span>Azione</span>' +
      '<select class="input" data-admin-audit-action="1" aria-label="Filtra il registro per azione">' +
      actionOptions + '</select></label>' +
      '<label class="field"><span>Utente</span>' +
      '<select class="input" data-admin-audit-user="1" aria-label="Filtra il registro per utente">' +
      userOptions + '</select></label>' +
      '<button type="button" class="btn sm ghost" data-act="adminAuditReset">Azzera filtri</button>' +
      '</div>';
    return filters +
      '<div class="hint" role="status" aria-live="polite">' +
        (filterOn ? 'Mostrate ' + esc(filtered.length) + ' di ' + esc(entries.length) + ' operazioni caricate. ' : '') +
        'Ultime ' + esc(entries.length) + ' di ' + esc(d.total) + ' operazioni (massimo ' + esc(d.cap) + ').' +
      '</div>' +
      '<div class="staff-list">' + rows + '</div>';
  }

  function adminIntegrity() {
    var d = ADMIN_DATA.integrity;
    if (!d) return '';
    var s = d.summary || {};
    /* «0 errori» in rosso si leggeva come un allarme: il colore arriva solo se
       il conteggio è sopra zero. */
    var head = '<div class="admin-toolbar"><div class="row wrap">' +
      (Number(s.error) > 0 ? '<span class="badge bad">' + esc(s.error) + ' ' + plur(s.error, 'errore', 'errori') + '</span>'
        : '<span class="badge">0 errori</span>') +
      (Number(s.warn) > 0 ? '<span class="badge warn">' + esc(s.warn) + ' ' + plur(s.warn, 'avviso', 'avvisi') + '</span>'
        : '<span class="badge">0 avvisi</span>') +
      '<span class="badge">' + esc(s.info || 0) + ' note</span></div>' +
      '<button class="btn sm ghost" data-act="adminRefresh">Ricontrolla</button></div>';
    if (!d.issues || !d.issues.length) {
      return head + '<div class="notice">Nessun problema rilevato su ' + esc(d.checked.athletes) + ' atleti, ' + esc(d.checked.schemes) + ' schemi e ' + esc(d.checked.foods) + ' alimenti.</div>';
    }
    var rows = d.issues.map(function (i) {
      var badge = i.level === 'error' ? '<span class="badge bad">errore</span>' : i.level === 'warn' ? '<span class="badge warn">avviso</span>' : '<span class="badge">nota</span>';
      return '<tr><td>' + badge + '</td><td>' + esc(i.message) + '<div class="hint">' + esc(i.ref || '') + '</div></td></tr>';
    }).join('');
    return head + '<div class="table-wrap"><table class="table"><thead><tr><th>Livello</th><th>Problema</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (d.totalIssues > 200 ? '<p class="hint">Mostrati i primi 200 di ' + esc(d.totalIssues) + '.</p>' : '');
  }

  /* ===================== avvio ===================== */
  function bindChrome() {
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('pointerdown', function () { PRESSING = true; PRESS_TOKEN += 1; }, true);
    document.addEventListener('pointerup', releasePress, true);
    document.addEventListener('pointercancel', releasePress, true);

    var modal = $('#modal');
    /* La schermata di consenso non si chiude da fuori: è la condizione per
       usare l'app. */
    if (modal) modal.addEventListener('click', function (e) {
      if (e.target !== modal) return;
      if (TERMS_GATE) return;
      closeModal();
    });

    /* Escape chiude le finestre, ma non il consenso obbligatorio. Tab resta
       confinato nella finestra aperta: il contenuto dietro non è raggiungibile
       da tastiera finché il modale è visibile. */
    document.addEventListener('keydown', function (e) {
      /* ⌘K / Ctrl-K apre il comando rapido (solo con sessione e stato
         caricato, e mai sopra il consenso obbligatorio). */
      if (e.key === 'k' && (e.metaKey || e.ctrlKey) && ROLE && S && !TERMS_GATE) {
        e.preventDefault();
        openQuickSearch();
        return;
      }
      if (e.key === 'Escape' && modal && modal.classList.contains('on') && !TERMS_GATE) closeModal();
      if (e.key !== 'Tab' || !modal || !modal.classList.contains('on')) return;
      var modalBox = $('#modalBox');
      if (!modalBox) return;
      var focusable = Array.prototype.slice.call(modalBox.querySelectorAll('a[href],button:not([disabled]),input:not([type="hidden"]):not([disabled]),select,textarea,[tabindex]:not([tabindex="-1"])'));
      var closeBtn = modalBox.querySelector('[data-close]');
      if (closeBtn && focusable.indexOf(closeBtn) < 0) focusable.push(closeBtn);
      if (!focusable.length) { e.preventDefault(); return; }
      var first = focusable[0];
      var last = focusable[focusable.length - 1];
      if (!modalBox.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    var form = $('#loginForm');
    var verification = $('#loginVerification');
    var submitBtn = form && form.querySelector('button[type="submit"]');
    var submitLabel = submitBtn ? submitBtn.textContent : '';
    /* «Mostra» aiuta a vedere cosa è stato digitato (o suggerito dal telefono)
       prima di sprecare un tentativo. */
    var showBtn = $('#loginShow');
    if (showBtn) showBtn.addEventListener('click', function () {
      var field = $('#loginPass');
      if (!field) return;
      var hidden = field.type === 'password';
      field.type = hidden ? 'text' : 'password';
      showBtn.textContent = hidden ? 'Nascondi' : 'Mostra';
      showBtn.setAttribute('aria-label', hidden ? 'Nascondi la password' : 'Mostra la password');
      showBtn.setAttribute('aria-pressed', hidden ? 'true' : 'false');
    });
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (submitBtn && submitBtn.disabled) return;
      var err = $('#loginErr');
      if (err) err.textContent = '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Accesso in corso…'; }
      form.setAttribute('aria-busy', 'true');
      api('POST', '/api/login', { user: $('#loginUser').value.trim(), pass: $('#loginPass').value, otp: ($('#loginOtp') || {}).value || '' })
        .then(function (d) {
          if (d && d.token) setToken(d.token);
          location.reload();
        })
        .catch(function (e) {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = submitLabel; }
          form.removeAttribute('aria-busy');
          if (err) err.textContent = (e.status === 401)
            ? (e.message || 'Nome utente o password non validi.')
            : 'Accesso non riuscito (' + ((e && (e.message || e.status)) || 'errore') + '). Riprova.';
          var needsVerification = /codice dell.?autenticatore|codice di recupero/i.test(String((e && e.message) || ''));
          if (needsVerification && verification) {
            verification.open = true;
            var otp = $('#loginOtp');
            if (otp) { otp.focus(); return; }
          }
          /* Dopo un rifiuto il cursore torna dove va corretto e la password
             resta selezionata: si riscrive senza cancellarla a mano. */
          var pass = $('#loginPass');
          if (pass) { pass.focus(); if (pass.select) pass.select(); }
        });
    });

    /* Passkey: accesso con l'impronta o Face ID. Il pulsante compare solo se il
       browser la supporta; la password resta sempre valida, perché una passkey
       persa non deve poter chiudere nessuno fuori. */
    var passkeyBtn = $('#loginPasskey');
    var passkeyNote = $('#loginPasskeyNote');
    function b64uToBuffer(value) {
      var text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
      var padded = text + '='.repeat((4 - (text.length % 4)) % 4);
      var binary = atob(padded);
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return bytes.buffer;
    }
    function bufferToB64u(buffer) {
      var bytes = new Uint8Array(buffer);
      var binary = '';
      for (var i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
      return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    if (passkeyBtn) {
      if (window.PublicKeyCredential && navigator.credentials && navigator.credentials.get) {
        /* Lo stile in linea vince sulla regola del foglio (`display:none`
           all’avvio, niente lampo): il pulsante resta un comando a tutta
           larghezza e la nota un blocco. */
        passkeyBtn.style.display = 'flex';
        if (passkeyNote) {
          passkeyNote.style.display = 'block';
          passkeyNote.textContent = 'Se hai registrato una passkey dal profilo, entri senza digitare la password.';
        }
      } else {
        passkeyBtn.style.display = 'none';
        if (passkeyNote) passkeyNote.style.display = 'none';
      }
      passkeyBtn.addEventListener('click', function () {
        var err = $('#loginErr');
        if (err) err.textContent = '';
        passkeyBtn.disabled = true;
        api('POST', '/api/passkeys/login/options', { user: $('#loginUser').value.trim() })
          .then(function (options) {
            return navigator.credentials.get({
              publicKey: {
                challenge: b64uToBuffer(options.challenge),
                rpId: options.rpId,
                timeout: options.timeout || 60000,
                userVerification: options.userVerification || 'preferred',
                allowCredentials: (options.allowCredentials || []).map(function (row) {
                  return { type: row.type || 'public-key', id: b64uToBuffer(row.id) };
                })
              }
            }).then(function (credential) {
              return api('POST', '/api/passkeys/login', {
                challenge: options.challenge,
                credentialId: bufferToB64u(credential.rawId),
                authenticatorData: bufferToB64u(credential.response.authenticatorData),
                clientDataJSON: bufferToB64u(credential.response.clientDataJSON),
                signature: bufferToB64u(credential.response.signature)
              });
            });
          })
          .then(function (d) {
            if (d && d.token) setToken(d.token);
            location.reload();
          })
          .catch(function (e) {
            passkeyBtn.disabled = false;
            if (!err) return;
            err.textContent = (e && e.name === 'NotAllowedError')
              ? 'Nessuna passkey usata: puoi entrare con la password.'
              : ((e && (e.message || e.status)) || 'Accesso con passkey non riuscito.');
          });
      });
    }

    function bindSetupPassword(fieldId, buttonId) {
      var field = $('#' + fieldId);
      var button = $('#' + buttonId);
      if (!field || !button) return;
      button.addEventListener('click', function () {
        var hidden = field.type === 'password';
        field.type = hidden ? 'text' : 'password';
        button.textContent = hidden ? 'Nascondi' : 'Mostra';
        button.setAttribute('aria-label', hidden ? 'Nascondi la password' : 'Mostra la password');
        button.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      });
    }
    bindSetupPassword('setupPass1', 'setupShow1');
    bindSetupPassword('setupPass2', 'setupShow2');

    var setup = $('#setupForm');
    var setupSubmit = setup && setup.querySelector('button[type="submit"]');
    var setupSubmitLabel = setupSubmit ? setupSubmit.textContent : '';
    if (setup) setup.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (setupSubmit && setupSubmit.disabled) return;
      var err = $('#setupErr');
      if (err) err.textContent = '';
      var first = $('#setupPass1');
      var second = $('#setupPass2');
      var a = first ? first.value : '';
      var b = second ? second.value : '';
      if (a.length < 6) {
        if (err) err.textContent = 'Servono almeno 6 caratteri.';
        if (first) first.focus();
        return;
      }
      if (a !== b) {
        if (err) err.textContent = 'Le due password non coincidono.';
        if (second) { second.focus(); if (second.select) second.select(); }
        return;
      }
      if (setupSubmit) { setupSubmit.disabled = true; setupSubmit.textContent = 'Salvataggio…'; }
      setup.setAttribute('aria-busy', 'true');
      api('POST', '/api/coach-password', { newPass: a, oldPass: ($('#pwCurrent') || {}).value || '' })
        .then(function () {
          return api('POST', '/api/login', {
            user: (LOGIN_INFO && LOGIN_INFO.coachUser) || 'coach',
            pass: a
          });
        })
        .then(function (d) {
          if (d && d.token) setToken(d.token);
          location.reload();
        })
        .catch(function (e) {
          if (setupSubmit) { setupSubmit.disabled = false; setupSubmit.textContent = setupSubmitLabel; }
          setup.removeAttribute('aria-busy');
          if (err) err.textContent = 'Non riuscito: ' + ((e && (e.message || e.status)) || 'errore');
        });
    });

    var setupCancel = $('#setupCancel');
    if (setupCancel) setupCancel.addEventListener('click', hideSetup);

    var backup = $('#backupBtn');
    if (backup) backup.addEventListener('click', backupModal);

    var logout = $('#logoutBtn');
    if (logout) logout.addEventListener('click', doLogout);
  }

  function refresh() {
    var options = stateEtag ? { etag: stateEtag, etagSink: function (v) { stateEtag = v; } } : { etagSink: function (v) { stateEtag = v; } };
    return api('GET', '/api/state', null, options).then(function (st) {
      /* 304: l'archivio è identico a quello già in memoria. Nessun ricalcolo,
         nessun ridisegno: è il caso normale del polling ogni due minuti. */
      if (!st) return;
      if (isStaff()) {
        adoptServerData(st.athletes || []);
        if (Array.isArray(st.nutritionReviews)) S.nutritionReviews = st.nutritionReviews;
        if (st.auth) S.auth = st.auth;
        if (Array.isArray(st.groups)) S.groups = st.groups;
        if (Array.isArray(st.challenges)) S.challenges = st.challenges;
        if (Array.isArray(st.notifications)) S.notifications = st.notifications;
        if (Array.isArray(st.scheduledNotifs)) S.scheduledNotifs = st.scheduledNotifs;
        if (Array.isArray(st.recipes)) S.recipes = st.recipes;
        /* Il calendario e le giornate speciali arrivano con la copia dello
           staff: un evento o una giornata segnata da un altro account compare
           anche qui senza ricaricare. */
        if (st.calendar && Array.isArray(st.calendar.events)) S.calendar = { events: st.calendar.events };
        if (Array.isArray(st.specialDays)) S.specialDays = st.specialDays;
      } else {
        if (Array.isArray(st.foods)) S.foods = st.foods;
        if (Array.isArray(st.schemes)) S.schemes = st.schemes;
        if (Array.isArray(st.notifications)) S.notifications = st.notifications;
        if (Array.isArray(st.recipes)) S.recipes = st.recipes;
        if (Array.isArray(st.specialDays)) S.specialDays = st.specialDays;
        if (Array.isArray(st.challenges)) S.challenges = st.challenges;
        if (Array.isArray(st.progressShares)) S.progressShares = st.progressShares;
        var mine = (st.athletes || [])[0];
        if (mine) {
          var cur = athleteById(mine.id);
          if (cur) {
            cur.notes = mine.notes || [];
            cur.log = mine.log || [];
            cur.foodLog = mine.foodLog || cur.foodLog || [];
            cur.hydration = mine.hydration || cur.hydration || [];
            cur.achievements = mine.achievements || cur.achievements || [];
            if (mine.streak) cur.streak = mine.streak;
            if (mine.weightGoal !== undefined) cur.weightGoal = mine.weightGoal;
            if (mine.carbPeriodization) cur.carbPeriodization = mine.carbPeriodization;
            ['userFeedback', 'foodFavorites', 'raceStrategies', 'weeklyReviews', 'fuelTrials', 'planRequests', 'planHistory', 'planRevision', 'coachingIntro', 'weeklyCoachNotes', 'coachMemory'].forEach(function (key) { if (mine[key] !== undefined) cur[key] = mine[key]; });
            cur.week = mine.week || cur.week;
            cur.overrides = mine.overrides || cur.overrides;
            cur.base = mine.base;
            if (Array.isArray(mine.activities)) cur.activities = mine.activities;
            if (mine.weight) cur.weight = mine.weight;
            /* Il collegamento Telegram arriva dal webhook: al ritorno nell'app
               la scheda Profilo mostra la chat collegata senza ricaricare. */
            if (mine.contact) cur.contact = mine.contact;
          }
        }
        if (ROLE === 'atleta' && window.FCOffline && window.FCOffline.cache) window.FCOffline.cache(ME, S);
      }
      /* Nel pannello di amministrazione i dati si ricaricano per scheda:
         ridisegnare qui cancellerebbe i campi mentre si scrivono. */
      if (isAdmin() && UI.view === 'admin') return;
      /* Con un tasto premuto il ridisegno aspetta: il clic deve arrivare al
         pulsante che si sta premendo (F-058). */
      if (PRESSING) { PRESS_DRAW = true; return; }
      render();
    }).catch(function () {});
  }

  function autoRefresh() {
    if (!ROLE || document.visibilityState !== 'visible') return;
    var el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) return;
    if (ROLE === 'atleta' && window.FCOffline && window.FCOffline.count && window.FCOffline.count() > 0) {
      window.FCOffline.sync().catch(function () {});
      return;
    }
    refresh();
  }

  /* Dice quale utente usare e permette di creare la password del coach. */
  function loginInfo() {
    api('GET', '/api/login-info').then(function (i) {
      LOGIN_INFO = i || null;
      /* La versione dello schema la detta il server: è lui a migrare. */
      if (i && i.serverSchemaVersion) adoptSchemaVersion(i.serverSchemaVersion);
      /* I colori del sito valgono anche per la pagina di accesso. */
      if (i && i.theme && window.FCTheme) window.FCTheme.setPalette(i.theme);
      var el = document.getElementById('loginInfo');
      if (!el || !i) return;
      var text = '';
      var red = function (msg) { return '<br><span style="color:var(--danger)">' + msg + '</span>'; };

      var note = '';
      if (i.supabaseConfigError) {
        note = red('Supabase non configurato: ' + esc(i.supabaseConfigError) + ' Intanto l’app usa l’archivio locale temporaneo.');
      }

      if (i.schemaMissing && !i.canWrite) {
        text += 'Supabase è collegato, ma manca la tabella <b>fuel_state</b>. ' +
          'Apri il SQL Editor del progetto Supabase, incolla questo codice e premi Run, poi ricarica la pagina:' +
          '<textarea class="input" readonly rows="6" style="font-family:ui-monospace,Menlo,monospace;font-size:11px;margin-top:6px" id="loginSql">' + esc(SQL_SETUP) + '</textarea>' +
          '<button class="btn sm" type="button" id="loginSqlCopy" style="margin-top:6px">Copia SQL</button>' +
          (i.supabaseSqlEditorUrl ? ' <a class="btn sm ghost" href="' + esc(i.supabaseSqlEditorUrl) + '" target="_blank" rel="noopener noreferrer" style="margin-top:6px">Apri SQL Editor</a>' : '');
      } else if (!i.canWrite) {
        text += 'Archivio non pronto, accesso sospeso per proteggere i dati. ' +
          (i.supabaseError ? red('Errore Supabase: ' + esc(i.supabaseError)) : '') +
          (i.storageError ? red('Archivio: ' + esc(i.storageError)) : '');
      } else if (i.needsSetup) {
        /* Dal 4.44.32 il coach non è più una credenziale pre-creata: l'account
           lo crea l'amministratore dal pannello Staff (o l'ambiente con
           COACH_PASSWORD). Nessun account è lo stato normale di un'installazione
           nuova, non un guasto. */
        text += 'Nessun account coach: entra come amministratore e creane uno dal pannello <b>Staff</b>, oppure imposta la variabile <b>COACH_PASSWORD</b>.';
      } else {
        /* Autobuono e pronto: nessuna nota di routine nel modulo. Restano
           solo gli avvisi effettivi e, quando il
           primo avvio lo richiede, l’azione per configurare l’amministratore. */
        if (i.adminUser && i.adminPasswordGenerated && i.adminClaimAvailable) {
          text += '<br><button class="btn sm" type="button" data-act="adminClaim" style="margin-top:8px">Configura ora l\'amministratore</button>';
        }
        if (i.supabaseError) text += red('Errore Supabase: ' + esc(i.supabaseError));
        if (i.storageError) text += red('Archivio protetto in sola lettura: ' + esc(i.storageError));
      }
      text = note + text;
      el.innerHTML = text;

      var copyBtn = document.getElementById('loginSqlCopy');
      if (copyBtn) copyBtn.addEventListener('click', function () {
        var area = document.getElementById('loginSql');
        if (!area) return;
        area.select();
        area.setSelectionRange(0, area.value.length);
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        if (ok) toast('SQL copiato');
        else if (navigator.clipboard) {
          navigator.clipboard.writeText(area.value).then(function () { toast('SQL copiato'); }, function () { toast('Copia manuale', true); });
        } else toast('Copia manuale', true);
      });

      /* Finché l'archivio non è utilizzabile la pagina si aggiorna da sola:
         appena la tabella esiste l'accesso torna disponibile. */
      if (LOGIN_RETRY) { clearTimeout(LOGIN_RETRY); LOGIN_RETRY = null; }
      if (!ROLE && !i.canWrite) LOGIN_RETRY = setTimeout(loginInfo, 15000);
    }).catch(function () {});
  }

  function showSetup() {
    var f = $('#loginForm');
    var s = $('#setupForm');
    if (!f || !s) return;
    f.style.display = 'none';
    s.style.display = 'block';
    var title = $('#loginTitle');
    var lead = $('#loginLead');
    if (title) title.textContent = 'Imposta la password';
    if (lead) lead.textContent = 'Crea la password per il tuo account coach.';
    var el = $('#setupPass1');
    if (el) el.focus();
  }

  function hideSetup() {
    var f = $('#loginForm');
    var s = $('#setupForm');
    if (!f || !s) return;
    s.style.display = 'none';
    f.style.display = 'block';
    var title = $('#loginTitle');
    var lead = $('#loginLead');
    if (title) title.textContent = 'Accedi';
    if (lead) lead.textContent = 'Inserisci il nome utente e la password del tuo account.';
    var user = $('#loginUser');
    if (user) user.focus();
  }

  function passwordModal(isSetup) {
    /* Ognuno cambia la **propria** password conoscendo quella attuale;
       l'amministratore le assegna dal pannello Staff, senza conoscerle. */
    var me = (FC.getMe && FC.getMe()) || {};
    var personal = !isSetup && !!me.staffId;
    openModal(
      '<h2>' + (isSetup ? 'Password del coach' : 'Cambia la tua password') + '</h2>' +
      '<p class="hint">' + (personal
        ? 'Almeno 10 caratteri. Dopo il cambio si rientra con la password nuova; l’amministratore può reimpostarla dal pannello, non leggerla.'
        : 'Minimo 6 caratteri. È l’accesso storico del coach: le persone dello staff hanno il proprio account e cambiano la propria password dal loro profilo.') + '</p>' +
      '<label class="field"><span>Password attuale</span><input class="input" id="pwCurrent" type="password" autocomplete="current-password"></label>' +
      '<label class="field"><span>Nuova password</span><input class="input" id="pw1" type="password" autocomplete="new-password"></label>' +
      '<label class="field"><span>Ripetila</span><input class="input" id="pw2" type="password" autocomplete="new-password"></label>' +
      '<p class="err" id="pwErr"></p>' +
      '<div class="row" style="justify-content:flex-end;gap:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" id="pwOk">Salva ed entra</button>' +
      '</div>'
    );

    $('#pwOk').addEventListener('click', function () {
      var a = $('#pw1').value;
      var b = $('#pw2').value;
      var err = $('#pwErr');
      var minimum = personal ? 10 : 6;
      if (err) err.textContent = '';
      if (a.length < minimum) { if (err) err.textContent = 'Servono almeno ' + minimum + ' caratteri.'; return; }
      if (a !== b) { if (err) err.textContent = 'Le due password non coincidono.'; return; }

      api('POST', personal ? '/api/me/password' : '/api/coach-password', { newPass: a, oldPass: ($('#pwCurrent') || {}).value || '' })
        .then(function () { return window.FCDevice.logout(); }).then(function () { location.reload(); })
        .catch(function (e) {
          if (err) err.textContent = 'Non riuscito: ' + ((e && e.message) || 'errore');
        });
    });
  }

  /* Il messaggio che l'utente legge quando l'archivio non si apre. Tre casi
     diversi meritano tre risposte diverse: servizio in avvio, archivio più
     recente del codice (serve un Deploy, i dati sono salvi), guasto vero. */
  function archiveErrorText(message) {
    var text = String(message || '');
    if (/più nuova del server/i.test(text)) {
      return 'L’archivio è stato aggiornato da una versione più recente dell’app: sul servizio (Render) serve un nuovo Deploy. I dati non sono andati persi.';
    }
    if (/non inizializzato/i.test(text)) {
      return 'Il servizio si sta avviando: riprova tra qualche secondo.';
    }
    return 'Accesso riuscito ma l’archivio non risponde (' + (text || 'errore') + '). Riprova tra qualche secondo.';
  }

  /* Condizioni d'uso e privacy: al primo accesso (e a ogni nuova versione)
     serve un consenso esplicito. Il consenso si registra sul server con data e
     indirizzo, così si può dimostrare chi ha accettato cosa. */
  var TERMS_GATE = false;

  /* Dopo l'accesso il modulo sparisce: la schermata del consenso prende il suo
     posto e la finestra si apre sopra quella. Prima la finestra compariva sopra
     il modulo ancora visibile e sembrava che l'accesso non fosse riuscito. */
  function consentGate() {
    var views = $$('.view');
    for (var i = 0; i < views.length; i++) views[i].classList.remove('on');
    VIEW_SHOWN = null;
    show('consenso');
    var lead = $('#consentLead');
    if (lead) {
      var who = (ME && ME.name) ? String(ME.name) : '';
      lead.textContent = (who ? 'Ciao ' + who + '. ' : '') +
        'L’accesso è riuscito: manca solo il consenso alle condizioni e all’informativa.';
    }
    var open = $('#consentOpen');
    if (open) open.addEventListener('click', function () { termsGate(); });
    var exit = $('#consentExit');
    if (exit) exit.addEventListener('click', function () {
      exit.disabled = true;
      exit.textContent = 'Esco…';
      doLogout();
    });
    termsGate();
  }

  function termsGate() {
    TERMS_GATE = true;
    var hint = $('#consentHint');
    if (hint) hint.textContent = 'Prima di continuare serve il consenso alle condizioni e all’informativa: la finestra qui sopra si chiude solo dopo l’accettazione.';
    api('GET', '/api/terms').then(function (info) {
      FC.util.openModal(
        '<div class="row between"><div><span class="chip">Primo accesso</span>' +
          '<h2 style="margin-top:8px">Condizioni e privacy</h2></div></div>' +
        '<p class="hint">Sei entrato come ' + esc((ME && (ME.name || ME.role)) || 'utente') +
          ': prima di usare Fuel Coach serve il tuo consenso. I dati di nutrizione, allenamento e salute sono trattati come descritto qui sotto.</p>' +
        '<p>' + esc(info.terms) + '</p>' +
        '<p>' + esc(info.privacy) + '</p>' +
        '<p class="hint">Testi completi: <a href="/PRIVACY.md" target="_blank" rel="noopener noreferrer">informativa privacy</a> · ' +
          '<a href="/LICENSE" target="_blank" rel="noopener noreferrer">condizioni d’uso</a> · versione ' + esc(info.version) + '</p>' +
        '<label class="chan-pill"><input type="checkbox" id="termsOk"> Ho letto e accetto le condizioni e l’informativa</label>' +
        /* Chi non vuole accettare deve poter uscire: altrimenti resta
           bloccato in una finestra che non si chiude. */
        '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px">' +
          '<button class="btn ghost" id="termsExit">Esci</button>' +
          '<button class="btn primary" id="termsGo" disabled>Accetto e continuo</button>' +
        '</div>'
      );
      var box = $('#termsOk');
      var go = $('#termsGo');
      var exit = $('#termsExit');
      if (box && go) box.addEventListener('change', function () { go.disabled = !box.checked; });
      if (exit) exit.addEventListener('click', function () {
        exit.disabled = true;
        exit.textContent = 'Esco…';
        doLogout();
      });
      if (go) go.addEventListener('click', function () {
        go.disabled = true;
        api('POST', '/api/terms/accept', { accept: true }).then(function () {
          window.location.reload();
        }).catch(function (e) {
          go.disabled = false;
          toast((e && e.message) || 'Consenso non salvato', true);
        });
      });
    }).catch(function (e) {
      /* Senza la descrizione non si blocca l'accesso per sempre: il riquadro
         resta e il consenso si può ritentare. */
      TERMS_GATE = false;
      var box = $('#consentHint');
      if (box) box.textContent = 'Descrizione non disponibile (' + ((e && (e.message || e.status)) || 'rete') +
        '). Riprova tra qualche secondo con «Rileggi e accetta».';
    });
  }

  function rolePreviewData(method, url) {
    if (method === 'GET') {
      var path = url.split('?')[0];
      if (path === '/api/state') return Promise.resolve(S);
      if (path === '/api/session') return Promise.resolve(ME);
      if (path === '/api/admin/overview') return Promise.resolve({
        version: ROLE_PREVIEW.version, schemaVersion: SCHEMA_VERSION, canWrite: false,
        counts: { athletes: S.athletes.length, foods: S.foods.length, schemes: S.schemes.length }
      });
      if (path === '/api/admin/settings') return Promise.resolve({ settings: S.settings });
      if (path === '/api/comms') return Promise.resolve({ items: [], templates: [], queue: [], log: [], groups: S.groups || [] });
      if (path === '/api/analytics') return Promise.resolve({
        analytics: S.athletes.map(function (a) {
          return { id: a.id, name: a.name, checkinCount: (a.log || []).length, avgEnergy: 3,
            avgSleep: 7.5, weightTrend: 0, todayKcal: 0, adherenceCounts: { low: 0, medium: 1, high: 2 } };
        })
      });
      if (path === '/api/backup-status') return Promise.resolve({
        at: Date.now() - 2 * 3600 * 1000, hours: 2, recent: true, stale: false,
        name: 'fuel-coach-esempio.json', bytes: 240000
      });
      if (path === '/api/health/summary') return Promise.resolve({
        metrics: [], panels: [], visits: [], injuries: [], summary: { latest: {}, alerts: [] },
        sources: {}, latestPanel: null, menstrualCycle: null
      });
      if (path === '/api/athlete/plan') {
        var id = new URL(url, location.href).searchParams.get('athleteId') || ME.athleteId;
        var person = athleteById(id);
        if (person) return Promise.resolve({
          athleteId: id, mode: 'manuale', canEditLoads: can('training:loads'), canEditPresets: can('plans:write'),
          week: person.week.map(function (schemeId, index) {
            var scheme = schemeById(schemeId);
            return { index: index, schemeId: schemeId, load: scheme ? scheme.load : 'riposo', schemeName: scheme ? scheme.name : '' };
          })
        });
      }
    }
    return Promise.reject(new Error(method === 'GET' ? 'Nessun dato di esempio per questa sezione.' : 'Le modifiche sono disattivate in anteprima.'));
  }

  var ROLE_PREVIEW;
  function startRolePreview(config) {
    ROLE_PREVIEW = JSON.parse(config.textContent);
    ROLE = ROLE_PREVIEW.role;
    var demo = buildDefaultAthletes().slice(0, 3);
    var person = demo[0];
    var date = todayStr();
    var index = (new Date(date + 'T12:00Z').getUTCDay() + 6) % 7;
    var personId = person.id;
    ME = { role: ROLE, name: ROLE === 'atleta' ? person.name : 'Utente di esempio',
      staffId: isStaff() ? 'staff-demo' : null, athleteId: ROLE === 'atleta' ? personId : null,
      permissions: ROLE_PREVIEW.permissions, termsAccepted: true };
    person.foodLog = [{ id: 'preview-meal', date: date, meal: 'Colazione', kcal: 480,
      foodName: 'Colazione di esempio', grams: 250, c: 72, p: 18, fat: 13 }];
    person.raceStrategies = [{ id: 'preview-race', title: 'Gran Fondo di esempio', date: date, start: '08:00',
      status: 'approved', version: 1, before: 'Controllo del materiale prima della partenza.',
      recovery: 'Recupero e rientro.', rows: [{ minute: 25, product: 'Gel', carbs: 25, fluid: 150 },
        { minute: 55, product: 'Borraccia', carbs: 30, fluid: 350 }] }];
    var current = { schemeId: person.week[index], load: 'moderato' };
    S = { schemaVersion: SCHEMA_VERSION, settings: ROLE_PREVIEW.settings, foods: DEFAULT_FOODS.slice(),
      schemes: buildDefaultSchemes(), athletes: ROLE === 'atleta' ? [person] : demo,
      calendar: { events: [{ id: 'preview-session', athleteIds: [personId], type: 'allenamento', title: 'Intervalli',
        startDate: date, time: '16:00', minutes: 75, load: 'intenso' }] },
      nutritionReviews: [{ athleteId: personId, date: date, before: current, proposed: { schemeId: 's_lavori', load: 'intenso' },
        schemeId: 's_lavori', status: ROLE === 'atleta' ? 'approved' : 'pending', version: 1,
        approvedAt: ROLE === 'atleta' ? Date.now() : null, note: 'Piano di esempio per la seduta di oggi.' }] };
    normalize();
    UI.athleteId = personId;
    UI.day = index;
    var unsafe = 'a, [data-act="logout"], [data-x-logout], #logoutBtn, #backupBtn, [data-act="rolePreview"]';
    document.addEventListener('click', function (event) {
      if (!event.target.closest(unsafe)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      toast('Comando disattivato in anteprima');
    }, true);
    document.addEventListener('submit', function (event) { event.preventDefault(); event.stopImmediatePropagation(); }, true);
    rolePreviewLanding(ROLE, person);
  }

  /* Un clic su un avviso Web Push apre l'app sulla schermata giusta: la
     notifica porta il tipo (`?push=…`) e qui si sceglie dove portare la
     persona. Per l'atleta è la scheda del suo spazio; per lo staff è la vista
     dello stesso ambito (Inbox per i messaggi, Calendario per gli eventi). */
  function applyPushTarget() {
    var kind = '';
    try { kind = new URLSearchParams(location.search).get('push') || ''; } catch (e) { kind = ''; }
    if (!kind) return;
    if (ROLE === 'atleta') {
      var tab = { message: 'messaggi', coaching: 'messaggi', plan: 'piano', calendar: 'oggi', 'nutrition-load': 'diario', assistant: 'diario', 'assistant-expiry': 'diario', 'assistant-daily': 'diario', 'assistant-paused': 'diario', 'assistant-errors': 'diario', 'assistant-idle': 'diario', 'checkin-missing': 'salute', hydration: 'diario' }[kind] || 'oggi';
      if (window.FCAthlete && window.FCAthlete.setThemeTab) window.FCAthlete.setThemeTab(tab);
      if (kind === 'assistant') {
        setTimeout(function () {
          if (window.FCAssistants && window.FCAssistants.focusCard) window.FCAssistants.focusCard();
        }, 0);
      } else if (kind === 'assistant-expiry' || kind === 'assistant-daily' || kind === 'assistant-paused' || kind === 'assistant-errors' || kind === 'assistant-idle') {
        setTimeout(function () {
          if (window.FCAssistants && window.FCAssistants.openPanel) window.FCAssistants.openPanel();
        }, 0);
      } else if (kind === 'checkin-missing') {
        setTimeout(function () {
          var card = document.getElementById('xCheckinCard');
          if (!card) return;
          try {
            card.setAttribute('tabindex', '-1');
            if (card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (card.focus) card.focus({ preventScroll: true });
          } catch (e) { /* l’apertura resta */ }
        }, 0);
      } else if (kind === 'hydration') {
        setTimeout(function () {
          var card = document.getElementById('xHydrationCard');
          if (!card) return;
          try {
            card.setAttribute('tabindex', '-1');
            if (card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            if (card.focus) card.focus({ preventScroll: true });
          } catch (e) { /* l’apertura resta */ }
        }, 0);
      }
      return;
    }
    if (kind === 'message' || kind === 'coaching') UI.view = 'inbox';
    else if (kind === 'calendar') UI.view = 'calendario';
    /* Il riepilogo settimanale del coach apre il suo banco di lavoro. */
    else if (kind === 'plan' || kind === 'digest-weekly') UI.view = 'atleti';
  }

  /* La rete manca o il servizio non risponde: l'ultima copia cifrata del
     proprio stato permette di aprire piano, diario, check-in e gara. Una
     sessione scaduta (401) resta invece il login normale, con la coda intatta. */
  var LIVE_BOUND = false;
  function offlineFailure(error) {
    if (!error) return true;
    if (!error.status) return true;
    return [502, 503, 504].indexOf(Number(error.status)) >= 0;
  }
  function bindLiveRefresh() {
    if (LIVE_BOUND) return;
    LIVE_BOUND = true;
    window.addEventListener('focus', autoRefresh);
    document.addEventListener('visibilitychange', autoRefresh);
    setInterval(autoRefresh, 120000);
  }
  function applyOfflineState(snap, fallbackMe) {
    if (!snap || !snap.me || !snap.state) return false;
    var me = snap.me;
    if (fallbackMe && fallbackMe.athleteId && me.athleteId && String(fallbackMe.athleteId) !== String(me.athleteId)) return false;
    ROLE = me.role;
    ME = me;
    S = snap.state;
    normalize();
    snapshotLoaded();
    FC.applyTheme();
    UI.athleteId = (ROLE === 'atleta') ? ME.athleteId : (S.athletes[0] ? S.athletes[0].id : null);
    UI.day = 0;
    UI.view = isAdmin() ? 'admin' : 'atleti';
    applyPushTarget();
    render();
    if (window.FCAthlete && window.FCAthlete.start) window.FCAthlete.start();
    bindLiveRefresh();
    toast('Offline: ultima copia salvata');
    return true;
  }
  function restoreOffline(fallbackMe) {
    if (!window.FCOffline || !window.FCOffline.restore) return Promise.resolve(false);
    return window.FCOffline.restore().then(function (snap) {
      return applyOfflineState(snap, fallbackMe);
    }).catch(function () { return false; });
  }

  function boot() {
    bindChrome();
    if (window.FCTheme) window.FCTheme.boot();
    var rolePreview = $('#rolePreviewConfig');
    if (rolePreview) { startRolePreview(rolePreview); return; }
    /* Il testo di aiuto non deve aspettare il controllo della sessione:
       su un servizio gratuito il primo avvio può richiedere secondi. */
    loginInfo();
    api('GET', '/api/session').then(function (s) {
      if (!s || !s.role) { ROLE = null; render(); return; }
      ROLE = s.role;
      ME = s;
      /* L'accesso è riuscito ma manca il consenso: il modulo di accesso
         sparisce e resta il riquadro del consenso, con la finestra sopra. */
      if (s.termsAccepted === false) { consentGate(); return; }
      return api('GET', '/api/state').then(function (st) {
        S = st;
        normalize();
        /* Il termine di paragone per il salvataggio per differenza. */
        snapshotLoaded();
        FC.applyTheme();
        UI.athleteId = (ROLE === 'atleta') ? ME.athleteId : (S.athletes[0] ? S.athletes[0].id : null);
        UI.day = 0;
        UI.view = isAdmin() ? 'admin' : 'atleti';
        applyPushTarget();
        render();
        if (window.FCAthlete && window.FCAthlete.start) window.FCAthlete.start();
        bindLiveRefresh();
        if (ROLE === 'atleta' && window.FCOffline) {
          if (window.FCOffline.cache) window.FCOffline.cache(ME, S);
          if (window.FCOffline.count && window.FCOffline.count() > 0) {
            window.FCOffline.sync().catch(function () {});
          }
        }

        if (isStaff()) {
          /* leggo la copia locale PRIMA di sovrascriverla con lo stato del server */
          var cached = cachedState();
          var needsRestore = !!(cached && cached.at > (S.updatedAt || 0) + 60000 && stateScore(cached.data) > stateScore(S));
          if (!needsRestore) cacheState();

          api('GET', '/api/health').then(function (h) {
            HEALTH = h || null;
            render();
            if (h && h.storage === 'offline') {
              toast('Archivio Supabase non pronto: le modifiche non vengono salvate', true);
            } else if (h && h.canWrite === false) {
              toast('Archivio in sola lettura: le modifiche non vengono salvate', true);
            }
          }).catch(function () {});

          if (needsRestore) offerRestore(cached);
        }
      }).catch(function (e) {
        if (offlineFailure(e) && ROLE === 'atleta') {
          restoreOffline(ME).then(function (restored) {
            if (restored) return;
            ROLE = null;
            render();
            var err = $('#loginErr');
            if (err) err.textContent = archiveErrorText(e && (e.message || e.status));
          });
          return;
        }
        ROLE = null;
        render();
        var err = $('#loginErr');
        if (err) err.textContent = archiveErrorText(e && (e.message || e.status));
      });
    }).catch(function (e) {
      if (offlineFailure(e)) {
        restoreOffline(null).then(function (restored) {
          if (restored) return;
          ROLE = null;
          render();
          var err = $('#loginErr');
          if (err) err.textContent = 'Server non raggiungibile.';
        });
        return;
      }
      ROLE = null;
      render();
      var err = $('#loginErr');
      if (err) err.textContent = 'Server non raggiungibile.';
    });
  }

  if ($('#rolePreviewConfig')) {
    window.addEventListener('load', boot, { once: true });
  } else {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})();
