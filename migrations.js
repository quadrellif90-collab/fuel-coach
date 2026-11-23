'use strict';

/* State migrations are additive and preserve unknown fields so older clients
   and newer server versions can coexist without dropping user data. */
const CURRENT_SCHEMA_VERSION = 2;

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

  if (!Array.isArray(state.savedStudies)) state.savedStudies = [];
  return state;
}

module.exports = { CURRENT_SCHEMA_VERSION, migrateState };
