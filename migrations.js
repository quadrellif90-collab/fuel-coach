'use strict';

/* Le migrazioni sono additive e conservano i campi che non conoscono: client
   vecchi e server nuovi possono convivere senza perdere dati. */
const access = require('./access.js');
const supportBook = require('./support.js');
const deliveryLogBook = require('./delivery-log.js');
const CURRENT_SCHEMA_VERSION = 18;

function migrateState(input) {
  if (!input || !Array.isArray(input.foods) || !Array.isArray(input.schemes) || !Array.isArray(input.athletes)) {
    throw new Error('formato archivio non valido');
  }

  const state = input;
  const version = Number(state.schemaVersion || 1);
  if (!Number.isInteger(version) || version < 1) throw new Error('versione archivio non valida');
  if (version > CURRENT_SCHEMA_VERSION) {
    /* Errore tipizzato: il server lo traduce in una spiegazione utile
       ("aggiorna il servizio") invece di un guasto generico. */
    const error = new Error('archivio versione ' + version + ' più nuova del server (' + CURRENT_SCHEMA_VERSION + '); aggiornare il server, nessun dato è stato sovrascritto');
    error.code = 'archive-too-new';
    error.archiveVersion = version;
    error.serverVersion = CURRENT_SCHEMA_VERSION;
    throw error;
  }

  if (version < 2) {
    state.foods.forEach((food) => {
      if (!food.source) {
        food.source = {
          type: 'legacy',
          label: 'Dato storico Fuel Coach: fonte non registrata, verificare prima dell’uso',
          verified: false
        };
      }
    });
    if (!Array.isArray(state.savedStudies)) state.savedStudies = [];
    state.schemaVersion = 2;
  }

  if (version < 3) {
    if (!Array.isArray(state.groups)) state.groups = [];
    if (!Array.isArray(state.notifications)) state.notifications = [];
    state.schemaVersion = 3;
  }

  if (version < 4) {
    // Schema v4: food logging, ricette, race fueling, analytics
    state.athletes.forEach(function (a) {
      if (!Array.isArray(a.foodLog)) a.foodLog = [];
      if (!Array.isArray(a.recipes)) a.recipes = [];
      if (!a.weightGoal) a.weightGoal = null;
      if (!a.hydration) a.hydration = [];
    });
    if (!Array.isArray(state.recipes)) state.recipes = [];
    if (!Array.isArray(state.racePlans)) state.racePlans = [];
    state.schemaVersion = 4;
  }

  if (version < 5) {
    state.athletes.forEach(function (a) {
      if (!Array.isArray(a.achievements)) a.achievements = [];
      if (!a.streak) a.streak = { current: 0, best: 0, lastDate: null };
      if (!a.carbPeriodization) a.carbPeriodization = { enabled: false, method: 'moderate' };
      if (!a.weightGoal) a.weightGoal = null;
    });
    state.schemaVersion = 5;
  }

  if (version < 6) {
    /* Schema v6: amministratore del sito, impostazioni operative, registro. */
    if (state.adminPass === undefined) state.adminPass = null;
    state.settings = access.normalizeSettings(state.settings);
    if (!Array.isArray(state.audit)) state.audit = [];
    state.schemaVersion = 6;
  }

  if (version < 7) {
    /* Schema v7: attività condivise e sport dichiarato; token legacy non
       utilizzati dei provider senza connettore diretto vengono rimossi. */
    state.athletes.forEach(function (a) {
      var previousActivities = Array.isArray(a.activities) ? a.activities : [];
      var legacyUploads = a.integrations && Array.isArray(a.integrations.uploads) ? a.integrations.uploads : [];
      var byId = {};
      previousActivities.concat(legacyUploads).forEach(function (activity) {
        if (activity && activity.id != null) byId[String(activity.id)] = activity;
      });
      a.activities = Object.keys(byId).map(function (id) { return byId[id]; });
      if (!['ciclismo', 'corsa', 'entrambi'].includes(a.primarySport)) a.primarySport = 'entrambi';
      if (a.integrations) {
        delete a.integrations.uploads;
        ['garmin', 'wahoo', 'trainingpeaks'].forEach(function (provider) { delete a.integrations[provider]; });
      }
    });
    state.schemaVersion = 7;
  }

  if (version < 8) {
    /* Schema v8: valutazioni (bioimpedenziometria e test di endurance), dati di
       benessere dalle integrazioni, ricette assegnate e personali, canali di
       contatto per i messaggi. */
    state.athletes.forEach(function (a) {
      if (!Array.isArray(a.tests)) a.tests = [];
      if (!Array.isArray(a.wellness)) a.wellness = [];
      if (!Array.isArray(a.assignedRecipes)) a.assignedRecipes = [];
      if (!Array.isArray(a.recipes)) a.recipes = [];
      if (!a.contact || typeof a.contact !== 'object') a.contact = {};
    });
    if (!state.coachProfile || typeof state.coachProfile !== 'object') state.coachProfile = {};
    state.schemaVersion = 8;
  }

  if (version < 9) {
    /* Schema v9: salute completa — parametri biometrici, esami, visite,
       infortuni e metadati degli allegati (i byte stanno fuori dall'archivio). */
    state.athletes.forEach(function (a) {
      ['metrics', 'bloodPanels', 'visits', 'injuries', 'attachments'].forEach(function (key) {
        if (!Array.isArray(a[key])) a[key] = [];
      });
    });
    state.schemaVersion = 9;
  }

  if (version < 10) {
    /* Schema v10: calendario degli eventi e promemoria già inviati. */
    if (!state.calendar || typeof state.calendar !== 'object') state.calendar = {};
    if (!Array.isArray(state.calendar.events)) state.calendar.events = [];
    if (!Array.isArray(state.calendar.sent)) state.calendar.sent = [];
    state.schemaVersion = 10;
  }

  if (version < 11) {
    /* Schema v11: comunicazioni del coach (modelli, comunicazioni, coda, log)
       e preferenze di notifica per atleta. */
    if (!state.comms || typeof state.comms !== 'object') state.comms = {};
    ['templates', 'items', 'queue', 'log'].forEach(function (key) {
      if (!Array.isArray(state.comms[key])) state.comms[key] = [];
    });
    state.athletes.forEach(function (a) {
      if (!a.notify || typeof a.notify !== 'object') {
        a.notify = { channels: ['app'], events: {}, quiet: { from: '', to: '' } };
      }
    });
    if (!state.coachProfile) state.coachProfile = {};
    if (state.coachProfile.notify === undefined) state.coachProfile.notify = { channels: ['app'], digestTime: '07:30' };
    state.schemaVersion = 11;
  }

  if (version < 12) {
    /* Schema v12: connessioni ai servizi esterni — consensi, chiavi personali
       dei servizi nutrizionali e credenziali dei provider (cifrate). */
    state.athletes.forEach(function (a) {
      if (!Array.isArray(a.consents)) a.consents = [];
      if (!a.nutrition || typeof a.nutrition !== 'object') a.nutrition = {};
      if (!a.integrations || typeof a.integrations !== 'object') a.integrations = {};
      if (!a.oauth1 || typeof a.oauth1 !== 'object') a.oauth1 = {};
    });
    if (!state.providers || typeof state.providers !== 'object') state.providers = {};
    state.schemaVersion = 12;
  }

  if (version < 13) {
    state.athletes.forEach(function (a) {
      ['fuelTrials', 'planRequests', 'planHistory'].forEach(function (key) { if (!Array.isArray(a[key])) a[key] = []; });
      if (typeof a.coachingIntro !== 'string') a.coachingIntro = '';
      a.planRevision = Number(a.planRevision) || 0;
    });
    state.schemaVersion = 13;
  }

  if (version < 14) {
    Object.values(state.auth || {}).forEach(function (entry) { require('./security').migrateCredential(entry); });
    state.mfa = state.mfa || {};
    state.ops = state.ops || {};
    state.attachmentDeletes = Array.isArray(state.attachmentDeletes) ? state.attachmentDeletes : [];
    state.schemaVersion = 14;
  }

  if (version < 15) {
    state.athletes.forEach(function(a) { ['userFeedback','foodFavorites','raceStrategies','weeklyReviews','diaryOps'].forEach(function(k) { if(!Array.isArray(a[k]))a[k]=[]; }); });
    state.schemaVersion = 15;
  }

  if (version < 16) {
    /* Schema v16: account staff separati, consensi, ricevute di cancellazione,
       risultato della prova di ripristino. */
    if (!Array.isArray(state.staff)) state.staff = [];
    if (!Array.isArray(state.consents)) state.consents = [];
    if (!Array.isArray(state.deletions)) state.deletions = [];
    state.ops = state.ops && typeof state.ops === 'object' ? state.ops : {};
    state.settings = access.normalizeSettings(state.settings);
    state.schemaVersion = 16;
  }

  if (version < 17) {
    /* Schema v17: modelli di settimana riutilizzabili dal coach. */
    if (!Array.isArray(state.planTemplates)) state.planTemplates = [];
    state.athletes.forEach(function (a) {
      if (!Array.isArray(a.annotations)) a.annotations = [];
    });
    state.schemaVersion = 17;
  }

  if (version < 18) {
    /* Schema v18: la proprietà dell'atleta — il coach che lo allena. Vuoto vuol
       dire «nessun coach l'ha ancora in carico»: la migrazione **non inventa un
       proprietario** per gli atleti che c'erano prima, e uno senza proprietario
       resta a chi fa il coach finché uno se lo prende. */
    state.athletes.forEach(function (a) {
      if (typeof a.coachId !== 'string') a.coachId = '';
    });
    state.schemaVersion = 18;
  }

  if (!Array.isArray(state.savedStudies)) state.savedStudies = [];
  /* Schema senza salto: le bozze da condivisione (UX-10) stanno accanto alle
     citazioni, e un archivio che non le ha le riceve vuote. */
  if (!Array.isArray(state.shareDrafts)) state.shareDrafts = [];
  /* Accessi per assistenti e richieste di scrittura da confermare: un archivio
     che non li ha li riceve vuoti, senza toccare i dati esistenti. */
  if (!Array.isArray(state.assistantAccesses)) state.assistantAccesses = [];
  if (!Array.isArray(state.assistantRequests)) state.assistantRequests = [];
  if (!Array.isArray(state.groups)) state.groups = [];
  /* Sfide di gruppo su abitudini misurabili: additive, vuote se mancano. */
  if (!Array.isArray(state.challenges)) state.challenges = [];
  /* Condivisioni in sola lettura dei progressi: additive, vuote se mancano. */
  if (!Array.isArray(state.progressShares)) state.progressShares = [];
  if (!Array.isArray(state.notifications)) state.notifications = [];
  /* Messaggi di gruppo programmati: un archivio che non li ha li riceve vuoti. */
  if (!Array.isArray(state.scheduledNotifs)) state.scheduledNotifs = [];
  /* Giornate speciali del calendario (malattia, ferie, viaggio…): additive,
     un archivio che non le ha le riceve vuote. */
  if (!Array.isArray(state.specialDays)) state.specialDays = [];
  if (!Array.isArray(state.recipes)) state.recipes = [];
  if (!Array.isArray(state.racePlans)) state.racePlans = [];
  /* Inviti agli atleti (link monouso per scegliere la password). */
  if (!Array.isArray(state.invites)) state.invites = [];
  state.athletes.forEach(function (a) {
    if (!Array.isArray(a.foodLog)) a.foodLog = [];
    if (!Array.isArray(a.recipes)) a.recipes = [];
    if (!Array.isArray(a.hydration)) a.hydration = [];
    if (!Array.isArray(a.achievements)) a.achievements = [];
    if (!Array.isArray(a.activities)) a.activities = [];
    if (!Array.isArray(a.tests)) a.tests = [];
    if (!Array.isArray(a.wellness)) a.wellness = [];
    if (!Array.isArray(a.assignedRecipes)) a.assignedRecipes = [];
    /* I piatti personali (ristorante salvato una volta) non stanno nella libreria
       del coach: vivono sull'atleta, e senza la voce restano un elenco vuoto. */
    if (!Array.isArray(a.myDishes)) a.myDishes = [];
    if (!a.contact || typeof a.contact !== 'object') a.contact = {};
    if (!['ciclismo', 'corsa', 'entrambi'].includes(a.primarySport)) a.primarySport = 'entrambi';
    if (!a.streak) a.streak = { current: 0, best: 0, lastDate: null };
    if (!a.carbPeriodization) a.carbPeriodization = { enabled: false, method: 'moderate' };
    if (!a.weightGoal) a.weightGoal = null;
  });
  state.settings = access.normalizeSettings(state.settings);
  /* Centro assistenza: contatti scelti dall'amministratore e richieste.
     Additivo e idempotente, un archivio che non ce l'ha lo riceve vuoto. */
  state.support = supportBook.normalizeSupport(state.support);
  /* Registro delle consegne notifiche: additivo e idempotente, solo metadati
     non sensibili (canale, esito, motivo, destinatario mascherato). */
  state.deliveryLog = deliveryLogBook.normalizeLog(state.deliveryLog);
  /* Dal 4.44.49 la tavolozza è panna, rosso e blu notte. Una tavolozza che
     nessuno ha mai toccato (quella predefinita di prima) si porta alla nuova
     una volta sola; una scelta dall'amministratore resta com'è. */
  if (state.themeMigratedAt === undefined) {
    const theme = state.settings.theme || {};
    const oldDefault = String(theme.cream || '').toUpperCase() === '#F4ECDD' &&
      String(theme.red || '').toUpperCase() === '#B42A24' &&
      String(theme.charcoal || '').toUpperCase() === '#2A2C2E';
    if (oldDefault) state.settings.theme = access.DEFAULT_THEME;
    state.themeMigratedAt = Date.now();
  }
  /* Dal 4.44.34 la separazione dei compiti è accesa di default. Un archivio
     creato prima ha `false` scritto dalla vecchia impostazione predefinita: si
     accende una volta sola, e poi comanda il pannello (chi la spegne di proposito
     non se la ritrova accesa al riavvio). */
  if (state.dutiesMigratedAt === undefined) {
    state.settings.separationOfDuties = true;
    state.dutiesMigratedAt = Date.now();
  }
  if (!Array.isArray(state.audit)) state.audit = [];
  if (!Array.isArray(state.nutritionReviews)) state.nutritionReviews = [];
  if (state.adminPass === undefined) state.adminPass = null;
  if (!state.coachProfile || typeof state.coachProfile !== 'object') state.coachProfile = {};
  /* La chiave AI è della persona, sigillata sul suo account: un archivio senza
     la mappa resta valido e ognuno accende la propria dalla scheda. */
  if (!state.aiProfiles || typeof state.aiProfiles !== 'object' || Array.isArray(state.aiProfiles)) state.aiProfiles = {};
  /* Fino alla 4.44.31 il coach era una credenziale a parte (`coachPass`), senza
     un'identità: dal 4.44.32 è un account dello staff come quelli che crea
     l'amministratore. La conversione riusa l'hash — la password in chiaro non
     passa mai di qui — così nessuno resta fuori; un archivio senza `coachPass`
     non riceve nessun account inventato. */
  if (!Array.isArray(state.staff)) state.staff = [];
  /* Gli accessi eliminati dall'amministratore: l'ambiente non li ricrea. Restano
     solo nomi utente in minuscolo, non credenziali. */
  if (!Array.isArray(state.removedStaffUsers)) state.removedStaffUsers = [];
  state.removedStaffUsers = state.removedStaffUsers
    .filter(function (user) { return typeof user === 'string' && user; })
    .map(function (user) { return user.toLowerCase().slice(0, 40); })
    .slice(-100);
  const legacyCoach = state.coachPass;
  const coachAccountExists = state.staff.some(function (row) {
    return row && String(row.user || '').toLowerCase() === 'coach';
  });
  if (!coachAccountExists && legacyCoach && legacyCoach.salt && legacyCoach.hash) {
    state.staff.push({
      id: 'st_legacy_coach',
      user: 'coach',
      name: 'Coach',
      role: 'coach',
      password: { salt: legacyCoach.salt, hash: legacyCoach.hash },
      passwordSetBy: String(legacyCoach.setBy || 'user'),
      disabled: false,
      createdAt: Number(legacyCoach.createdAt) || Date.now(),
      lastLoginAt: null,
      createdBy: 'migrazione'
    });
    state.coachPass = null;
    state.coachMigratedAt = Date.now();
  }
  return state;
}

module.exports = { CURRENT_SCHEMA_VERSION, migrateState };
