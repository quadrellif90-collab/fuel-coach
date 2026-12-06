'use strict';

/* Controllo di una copia di sicurezza **senza ripristinarla**: la copia si
   migra in memoria e si butt via, e il pannello dice cosa porterebbe — schema,
   numero di atleti, alimenti e schemi, e se una password è scritta in chiaro.
   Serve prima di un ripristino vero: una copia rotta si scopre qui, non davanti
   all'atleta. Logica pura: non tocca l'archivio vivo, così
   `test/restore-check.test.js` la prova. */
const { CURRENT_SCHEMA_VERSION, migrateState } = require('./migrations.js');

/**
 * Controlla una copia e dice cosa porterebbe.
 * @param {object} snapshot contenuto del backup (JSON già letto)
 * @returns {object} `{ok, schemaVersion, fromVersion, athletes, foods, schemes, notes}` o `{error, code}`
 */
function check(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return { error: 'il backup non è un oggetto JSON' };
  let copy;
  try {
    copy = JSON.parse(JSON.stringify(snapshot));
  } catch (e) {
    return { error: 'il backup non si legge: non è un JSON valido' };
  }

  let migrated;
  try {
    migrated = migrateState(copy);
  } catch (e) {
    return { error: (e && e.message) || 'il backup non ha il formato dell’archivio', code: (e && e.code) || '' };
  }

  const athletes = Array.isArray(migrated.athletes) ? migrated.athletes : [];
  const foods = Array.isArray(migrated.foods) ? migrated.foods : [];
  const schemes = Array.isArray(migrated.schemes) ? migrated.schemes : [];
  const auth = migrated.auth && typeof migrated.auth === 'object' ? migrated.auth : {};
  const ids = Object.keys(auth);

  /* Una password in chiaro in un backup è un difetto da dire, non da copiare:
     nel controllo si segnala e non si usa. */
  const plain = ids.filter(function (id) { return auth[id] && typeof auth[id].pass === 'string' && auth[id].pass; });
  const notes = [];
  if (plain.length) notes.push(plain.length + ' accessi con una password in chiaro: non usarli, reimpostali dopo il ripristino');
  if (ids.some(function (id) { return auth[id] && auth[id].code; })) notes.push('il backup contiene codici di accesso: cambiali dopo il ripristino');
  if (!athletes.length) notes.push('il backup non ha atleti: il ripristino darebbe un archivio vuoto');

  return {
    ok: true,
    schemaVersion: Number(migrated.schemaVersion) || CURRENT_SCHEMA_VERSION,
    fromVersion: Number(snapshot.schemaVersion) || 1,
    athletes: athletes.length,
    foods: foods.length,
    schemes: schemes.length,
    credentials: ids.length,
    notes: notes
  };
}

module.exports = { check };
