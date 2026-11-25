'use strict';

/* Le migrazioni sono additive e conservano i campi che non conoscono: client
   vecchi e server nuovi possono convivere senza perdere dati. */
const access = require('./access.js');
const CURRENT_SCHEMA_VERSION = 8;

function migrateState(input) {
  if (!input || !Array.isArray(input.foods) || !Array.isArray(input.schemes) || !Array.isArray(input.athletes)) {
    throw new Error('formato archivio non valido');
  }

  const state = input;
  const version = Number(state.schemaVersion || 1);
  if (!Number.isInteger(version) || version < 1) throw new Error('versione archivio non valida');
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error('archivio versione ' + version + ' più nuova del server (' + CURRENT_SCHEMA_VERSION + '); aggiornare il server, nessun dato è stato sovrascritto');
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

  if (!Array.isArray(state.savedStudies)) state.savedStudies = [];
  if (!Array.isArray(state.groups)) state.groups = [];
  if (!Array.isArray(state.notifications)) state.notifications = [];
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
    if (!a.contact || typeof a.contact !== 'object') a.contact = {};
    if (!['ciclismo', 'corsa', 'entrambi'].includes(a.primarySport)) a.primarySport = 'entrambi';
    if (!a.streak) a.streak = { current: 0, best: 0, lastDate: null };
    if (!a.carbPeriodization) a.carbPeriodization = { enabled: false, method: 'moderate' };
    if (!a.weightGoal) a.weightGoal = null;
  });
  state.settings = access.normalizeSettings(state.settings);
  if (!Array.isArray(state.audit)) state.audit = [];
  if (state.adminPass === undefined) state.adminPass = null;
  if (!state.coachProfile || typeof state.coachProfile !== 'object') state.coachProfile = {};
  return state;
}

module.exports = { CURRENT_SCHEMA_VERSION, migrateState };
