/* Fuel Coach — unione di un salvataggio per differenza.
   Il client manda solo le voci cambiate (`upsert` con la copia che aveva letto,
   `remove` con gli identificativi spariti); qui si uniscono all'archivio.
   Logica pura: non tocca lo stato, non salva, non conosce il server.
   Regola: se una voce è cambiata sul server dopo la lettura del client, vince
   quella del server e la voce finisce nei `conflicts` — meglio dirlo che
   sovrascrivere in silenzio il lavoro di un'altra persona. */
'use strict';

const COLLECTIONS = ['athletes', 'schemes', 'foods', 'savedStudies', 'groups', 'recipes', 'racePlans'];

/* JSON canonico (chiavi ordinate): due voci sono "la stessa" se producono la
   stessa stringa, senza conservare una data per ogni campo. */
function canonical(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  return '{' + Object.keys(value).sort().map(function (key) {
    return JSON.stringify(key) + ':' + canonical(value[key]);
  }).join(',') + '}';
}

function keyOf(item) {
  return item && item.id != null ? String(item.id) : '';
}

/* `current` è l'archivio del server (`{ athletes: [...], ... }`), `patch` è
   `{ athletes: { upsert: [{ item, base }], remove: [id] }, ... }`.
   `options.prepare(item, collection, previous)` può completare una voce (le
   regole di conservazione del server). `options.collections` limita le
   collezioni ammesse. */
function merge(current, patch, options) {
  const opts = options || {};
  const allowed = Array.isArray(opts.collections) && opts.collections.length ? opts.collections : COLLECTIONS;
  const prepare = typeof opts.prepare === 'function' ? opts.prepare : null;
  const source = current && typeof current === 'object' ? current : {};
  const changes = patch && typeof patch === 'object' ? patch : {};

  const result = {};
  const conflicts = [];
  let applied = 0;

  allowed.forEach(function (name) {
    if (!Array.isArray(source[name])) return;
    const change = changes[name];
    if (!change || typeof change !== 'object') {
      result[name] = source[name];
      return;
    }

    let list = source[name].slice();

    const remove = Array.isArray(change.remove) ? change.remove : [];
    if (remove.length) {
      const gone = {};
      remove.forEach(function (id) { gone[String(id == null ? '' : id)] = true; });
      list = list.filter(function (item) { return !gone[keyOf(item)]; });
    }

    const index = new Map();
    list.forEach(function (item, at) {
      const key = keyOf(item);
      if (key) index.set(key, at);
    });

    const upsert = Array.isArray(change.upsert) ? change.upsert : [];
    upsert.forEach(function (row) {
      const raw = row && typeof row === 'object' ? row : {};
      const item = raw.item && typeof raw.item === 'object' ? raw.item : null;
      const key = keyOf(item);
      if (!key) return;
      if (prepare) prepare(item, name, source[name].find(function (a) { return keyOf(a) === key; }) || null);
      const at = index.get(key);
      if (at === undefined) {
        index.set(key, list.length);
        list.push(item);
        applied += 1;
        return;
      }
      /* La voce esiste già: se il client ne aveva letta una versione diversa da
         quella sul server, qualcun altro l'ha cambiata nel frattempo. */
      if (raw.base !== undefined && canonical(raw.base) !== canonical(list[at])) {
        conflicts.push({ collection: name, id: item.id, name: String(item.name || '') });
        return;
      }
      list[at] = item;
      applied += 1;
    });

    result[name] = list;
  });

  return { collections: result, conflicts, applied };
}

module.exports = { COLLECTIONS, canonical, keyOf, merge };
