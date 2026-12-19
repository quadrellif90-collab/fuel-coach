/* Coda offline durevole: cifrata, legata all'account e valida anche dopo la
   riapertura dell'app. La chiave AES-GCM sta in IndexedDB (CryptoKey non
   estraibile); dove IndexedDB non è disponibile resta una copia locale. La
   coda e l'ultima copia dello stato dell'atleta stanno in localStorage, mai in
   chiaro. Il logout le elimina. */
(function () {
  'use strict';
  if (document.body.hasAttribute('data-role-preview')) return;
  var FC = window.FC;
  if (!FC || !FC.util) return;
  var Q = 'fuelcoach.pending.v1';
  var K = 'fuelcoach.pending.key';
  var O = 'fuelcoach.pending.optin';
  var OPT = 'fuelcoach.offline.optout.';
  var SNAP = 'fuelcoach.offline.snapshot.v1';
  var DUR = 'fuelcoach.offline.key.v1';
  var LOCK = 'fuelcoach.pending.lock';
  var TTL = 30 * 24 * 3600000;
  var MAX = 100;
  var TAB = uuid();
  var busy = false;

  function uuid() {
    try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (_) {}
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    var hex = Array.prototype.map.call(b, function (c) { return ('0' + c.toString(16)).slice(-2); }).join('');
    return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
  }
  function owner() {
    var m = FC.getMe ? FC.getMe() : null;
    return m && m.role === 'atleta' ? String(m.athleteId || '') : '';
  }
  function b64(a) { return btoa(String.fromCharCode.apply(null, new Uint8Array(a))); }
  function bytes(s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); }
  function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function read(storage, key) { try { return storage.getItem(key) || ''; } catch (_) { return ''; } }
  function write(storage, key, value) { try { storage.setItem(key, value); } catch (_) { /* archivio pieno o privato */ } }
  function remove(storage, key) { try { storage.removeItem(key); } catch (_) {} }

  /* ---------------- chiave durevole ---------------- */
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB non disponibile'));
      var req = indexedDB.open('fuelcoach-offline', 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('keys')) db.createObjectStore('keys');
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IndexedDB non disponibile')); };
    });
  }
  function idbDo(mode, fn) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction('keys', mode);
        var req = fn(tx.objectStore('keys'));
        tx.oncomplete = function () { db.close(); resolve(req.result); };
        tx.onerror = function () { db.close(); reject(tx.error || req.error || new Error('IndexedDB non disponibile')); };
        tx.onabort = function () { db.close(); reject(tx.error || new Error('IndexedDB non disponibile')); };
      });
    });
  }
  function idbGet(key) { return idbDo('readonly', function (store) { return store.get(key); }); }
  function idbPut(key, value) { return idbDo('readwrite', function (store) { return store.put(value, key); }); }
  function idbDel(key) { return idbDo('readwrite', function (store) { return store.delete(key); }); }

  async function cryptoKey(create) {
    var raw = read(sessionStorage, K);
    if (raw) {
      var imported = await crypto.subtle.importKey('raw', bytes(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
      try { await idbPut('key', imported); } catch (_) { write(localStorage, DUR, raw); }
      return imported;
    }
    var stored = null;
    try { stored = await idbGet('key'); } catch (_) { stored = null; }
    if (stored) return stored;
    var fallback = read(localStorage, DUR);
    if (fallback) {
      var fromFallback = await crypto.subtle.importKey('raw', bytes(fallback), 'AES-GCM', false, ['encrypt', 'decrypt']);
      write(sessionStorage, K, fallback);
      return fromFallback;
    }
    if (!create) return null;
    raw = b64(crypto.getRandomValues(new Uint8Array(32)));
    write(sessionStorage, K, raw);
    var key = await crypto.subtle.importKey('raw', bytes(raw), 'AES-GCM', false, ['encrypt', 'decrypt']);
    try { await idbPut('key', key); } catch (_) { write(localStorage, DUR, raw); }
    return key;
  }

  /* ---------------- abilitazione e dati ---------------- */
  function optedOut(id) {
    return !!id && read(localStorage, OPT + id) === 'off';
  }
  function enabled() {
    var id = owner();
    return !!id && !optedOut(id) && read(sessionStorage, O) !== 'off';
  }
  function enable() {
    var id = owner();
    if (!id) throw Error('Accedi come atleta');
    remove(localStorage, OPT + id);
    remove(sessionStorage, O);
  }
  function rows() {
    try {
      var raw = JSON.parse(localStorage.getItem(Q) || '[]');
      if (!Array.isArray(raw)) raw = [];
      var valid = raw.filter(function (r) {
        return r && typeof r === 'object' && r.owner && r.iv && r.data && Number(r.at) > Date.now() - TTL;
      });
      if (valid.length !== raw.length) localStorage.setItem(Q, JSON.stringify(valid));
      return valid;
    } catch (_) { return []; }
  }
  function saveRows(list) {
    try { localStorage.setItem(Q, JSON.stringify(list)); } catch (_) {}
  }
  function hasPending(id) {
    return rows().some(function (r) { return r.owner === id; });
  }
  async function clear() {
    remove(localStorage, Q);
    remove(localStorage, SNAP);
    remove(localStorage, DUR);
    remove(localStorage, LOCK);
    remove(sessionStorage, K);
    remove(sessionStorage, O);
    try {
      Object.keys(localStorage).filter(function (key) { return key.indexOf(OPT) === 0; })
        .forEach(function (key) { localStorage.removeItem(key); });
    } catch (_) {}
    try { await idbDel('key'); } catch (_) {}
  }
  async function disable() {
    var id = owner();
    await clear();
    if (id) write(localStorage, OPT + id, 'off');
  }

  /* ---------------- crittografia ---------------- */
  async function encryptRow(id, plain) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var cipher = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv, additionalData: new TextEncoder().encode(id) },
      await cryptoKey(true),
      new TextEncoder().encode(JSON.stringify(plain))
    );
    return { owner: id, at: Date.now(), iv: b64(iv), data: b64(cipher) };
  }
  async function decryptRow(row) {
    var key = await cryptoKey(false);
    if (!key) throw Error('Chiave offline non disponibile');
    var plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes(row.iv), additionalData: new TextEncoder().encode(row.owner) },
      key,
      bytes(row.data)
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }

  /* ---------------- copia dello stato ---------------- */
  async function cache(me, state, force) {
    if (!me || me.role !== 'atleta' || !me.athleteId || !state) return;
    if (optedOut(String(me.athleteId)) || read(sessionStorage, O) === 'off') return;
    if (!force && hasPending(String(me.athleteId))) return;
    try {
      var row = await encryptRow(String(me.athleteId), { me: me, state: state });
      write(localStorage, SNAP, JSON.stringify(row));
    } catch (_) { /* spazio o crittografia non disponibili */ }
  }
  async function restore() {
    try {
      var raw = read(localStorage, SNAP);
      if (!raw) return null;
      var row = JSON.parse(raw);
      if (!row || !row.owner || !row.iv || !row.data) return null;
      var plain = await decryptRow(row);
      if (!plain || !plain.me || !plain.state) return null;
      return { me: plain.me, state: plain.state, at: Number(row.at) || 0 };
    } catch (_) { return null; }
  }

  /* ---------------- lock fra schede ---------------- */
  function readLock() {
    try { return JSON.parse(localStorage.getItem(LOCK) || 'null'); } catch (_) { return null; }
  }
  async function withLock(fn) {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      return navigator.locks.request('fuelcoach-offline-queue', { mode: 'exclusive' }, fn);
    }
    var lease = { id: TAB, until: Date.now() + 120000 };
    var started = Date.now();
    while (Date.now() - started < 5000) {
      var current = readLock();
      if (!current || Number(current.until) < Date.now() || current.id === TAB) {
        write(localStorage, LOCK, JSON.stringify(lease));
        await sleep(20);
        current = readLock();
        if (current && current.id === TAB) {
          try { return await fn(); }
          finally {
            var latest = readLock();
            if (latest && latest.id === TAB) remove(localStorage, LOCK);
          }
        }
      }
      await sleep(40);
    }
    /* Senza un lock disponibile, il server resta la difesa contro i doppioni. */
    return fn();
  }
  async function enqueue(row) {
    return withLock(async function () {
      var pending = rows();
      if (pending.length >= MAX) throw Error('Coda piena: sincronizza prima di aggiungere altre voci');
      pending.push(row);
      saveRows(pending);
    });
  }

  /* ---------------- modifiche locali (piano B) ---------------- */
  function currentAthlete() {
    var s = FC.getState ? FC.getState() : null;
    var m = FC.getMe ? FC.getMe() : null;
    if (!s || !Array.isArray(s.athletes)) return null;
    if (m && m.athleteId) {
      var mine = s.athletes.find(function (a) { return a && a.id === m.athleteId; });
      if (mine) return mine;
    }
    return s.athletes[0] || null;
  }
  function round1(n) { return Math.round((Number(n) || 0) * 10) / 10; }
  function optimisticDiary(payload) {
    var a = currentAthlete();
    if (!a) return null;
    var date = String(payload.date || FC.util.today());
    if (payload.kind === 'water') {
      var amount = Number(payload.amount);
      if (!(amount > 0)) return null;
      var hydration = (Array.isArray(a.hydration) ? a.hydration : []).concat({
        id: 'h_off_' + uuid().replace(/-/g, '').slice(0, 16), date: date, amount: amount, source: 'app', loggedAt: Date.now()
      }).slice(-3000);
      return { athleteId: a.id, hydration: hydration };
    }
    var meal = String(payload.meal || '');
    if (payload.repeatDate) {
      var previousDay = (Array.isArray(a.foodLog) ? a.foodLog : []).filter(function (r) {
        return r && r.date === payload.repeatDate && String(r.meal || '') === meal;
      });
      if (previousDay.length) {
        var repeated = previousDay.map(function (r) {
          return Object.assign({}, r, {
            id: 'fl_off_' + uuid().replace(/-/g, '').slice(0, 16),
            date: date, at: Date.now(), loggedAt: Date.now(), offline: true
          });
        });
        return { athleteId: a.id, foodLog: (Array.isArray(a.foodLog) ? a.foodLog : []).concat(repeated).slice(-10000) };
      }
    }
    var food = payload.foodId ? (FC.getState().foods || []).find(function (f) { return f.id === payload.foodId; }) : null;
    var external = payload.external && typeof payload.external === 'object' ? payload.external : null;
    var base = food || external;
    if (!base) return null;
    var grams = Number(payload.grams) > 0 ? Number(payload.grams) : 100;
    var factor = grams / 100;
    var entry = {
      id: 'fl_off_' + uuid().replace(/-/g, '').slice(0, 16),
      foodId: food ? String(food.id) : '',
      foodName: String(food ? food.name : (external.name || 'Alimento')).slice(0, 120),
      meal: String(payload.meal || '').slice(0, 40),
      date: date,
      grams: Math.round(grams * 10) / 10,
      kcal: Math.round((Number(base.kcal) || 0) * factor),
      p: round1((Number(base.p) || 0) * factor),
      c: round1((Number(base.c) || 0) * factor),
      fat: round1((Number(base.fat) || 0) * factor),
      source: food ? 'libreria' : String(external.source || 'esterno'),
      loggedAt: Date.now(),
      offline: true
    };
    var foodLog = (Array.isArray(a.foodLog) ? a.foodLog : []).concat(entry).slice(-10000);
    return { athleteId: a.id, foodLog: foodLog };
  }
  function optimisticCheckin(payload) {
    var a = currentAthlete();
    if (!a) return null;
    var weight = Number(payload.weight);
    var hasWeight = Number.isFinite(weight) && weight >= 30 && weight <= 150;
    var log = (Array.isArray(a.log) ? a.log : []).concat({
      id: 'log_off_' + uuid().replace(/-/g, '').slice(0, 16),
      date: FC.util.today(),
      at: Date.now(),
      weight: hasWeight ? Math.round(weight * 10) / 10 : null,
      energy: payload.energy == null || payload.energy === '' ? null : Number(payload.energy),
      sleepHours: payload.sleepHours == null || payload.sleepHours === '' ? null : Number(payload.sleepHours),
      adherence: String(payload.adherence || ''),
      restingHr: payload.restingHr == null || payload.restingHr === '' ? null : Number(payload.restingHr),
      hrv: payload.hrv == null || payload.hrv === '' ? null : Number(payload.hrv),
      soreness: payload.soreness == null || payload.soreness === '' ? null : Number(payload.soreness),
      note: String(payload.note || '').trim().slice(0, 500),
      author: 'atleta',
      offline: true
    });
    return {
      athleteId: a.id,
      log: log,
      weight: hasWeight ? Math.round(weight * 10) / 10 : a.weight
    };
  }
  function optimisticRace(payload) {
    var a = currentAthlete();
    if (!a || !window.FCProductBook || !window.FCProductBook.cleanRace) return null;
    var cleaned = window.FCProductBook.cleanRace(payload, FC.util.today());
    if (!cleaned || cleaned.error) return null;
    var list = Array.isArray(a.raceStrategies) ? a.raceStrategies.slice() : [];
    var previous = list.find(function (r) { return r && r.id === payload.id; });
    var id = previous ? previous.id : (payload.id || 'race_' + (payload.clientId || uuid()));
    var row = Object.assign({}, cleaned.value, {
      id: id,
      version: previous ? (Number(previous.version) || 1) + 1 : 1,
      status: payload.status === 'approved' ? 'approved' : 'draft',
      updatedAt: Date.now(),
      author: FC.getRole ? FC.getRole() : 'atleta',
      history: previous && Array.isArray(previous.history) ? previous.history.concat(Object.assign({}, previous, { history: undefined })).slice(-10) : [],
      offline: true
    });
    return {
      athleteId: a.id,
      raceStrategies: list.filter(function (r) { return r && r.id !== id; }).concat(row)
    };
  }

  /* ---------------- invio e coda ---------------- */
  function shouldQueue(error) {
    if (!error || !error.status) return true;
    return [401, 502, 503, 504].indexOf(Number(error.status)) >= 0;
  }
  async function queueOperation(op, path, body, options) {
    var id = owner();
    if (!id) throw Error('Accedi come atleta');
    var plain = op === 'diary' ? Object.assign({}, body, { op: 'diary' }) : { op: op, body: body };
    var row = await encryptRow(id, plain);
    await enqueue(row);
    var local = null;
    try {
      if (op === 'diary' || op === 'food-log') local = optimisticDiary(body);
      else if (op === 'checkin') local = optimisticCheckin(body);
      else if (op === 'race') local = optimisticRace(body);
    } catch (_) { local = null; }
    if (local && FC.acceptProduct) FC.acceptProduct(local);
    await cache(FC.getMe(), FC.getState(), true);
    if (options && typeof options.afterQueue === 'function') options.afterQueue(body);
    return { queued: true };
  }
  async function send(payload, options) {
    var opts = options || {};
    var op = String(opts.op || 'diary');
    var path = String(opts.path || '/api/product/diary');
    var body = Object.assign({}, payload || {});
    if (!body.clientId) body.clientId = uuid();
    if (!enabled()) return FC.util.api('POST', path, body);
    /* Con voci già in coda si resta in ordine: la copia locale non viene
       sovrascritta da uno stato del server che non le contiene ancora. */
    if (hasPending(owner())) return queueOperation(op, path, body, opts);
    try {
      return await FC.util.api('POST', path, body);
    } catch (e) {
      if (!shouldQueue(e)) throw e;
      return queueOperation(op, path, body, opts);
    }
  }
  function sendFoodLog(payload) {
    return send(payload, { op: 'food-log', path: '/api/food-log' });
  }
  function sendCheckin(payload) {
    return send(payload, { op: 'checkin', path: '/api/checkin' });
  }
  function sendRace(payload) {
    var body = Object.assign({}, payload || {});
    if (!body.clientId) body.clientId = uuid();
    if (!body.id) body.id = 'race_' + body.clientId;
    return send(body, { op: 'race', path: '/api/product/race' });
  }

  async function sync() {
    if (busy || !owner()) return;
    busy = true;
    try {
      await withLock(async function () {
        var current = owner();
        if (!current) return;
        var key = await cryptoKey(false);
        if (!key) return;
        var processed = 0;
        while (owner() === current) {
          var list = rows().filter(function (r) { return r.owner === current; });
          if (!list.length) break;
          var row = list[0];
          var plain = await decryptRow(row);
          var op = String(plain && plain.op || 'diary');
          var path = op === 'checkin' ? '/api/checkin'
            : op === 'race' ? '/api/product/race'
              : op === 'food-log' ? '/api/food-log' : '/api/product/diary';
          var body = op === 'diary' ? Object.assign({}, plain) : (plain && plain.body ? plain.body : plain);
          if (op === 'diary' && body && body.op) delete body.op;
          await FC.util.api('POST', path, body);
          var fresh = rows().filter(function (r) { return !(r.owner === current && r.data === row.data); });
          saveRows(fresh);
          processed += 1;
        }
        if (processed && FC.render && FC.render.refresh) {
          try { await FC.render.refresh(); } catch (_) {}
        } else if (processed && FC.util.render) {
          FC.util.render();
        }
      });
    } finally {
      busy = false;
    }
  }

  window.FCOffline = {
    send: send,
    sendFoodLog: sendFoodLog,
    sendCheckin: sendCheckin,
    sendRace: sendRace,
    sync: sync,
    enabled: enabled,
    enable: enable,
    disable: disable,
    clear: clear,
    cache: cache,
    restore: restore,
    count: function () {
      var id = owner();
      return id ? rows().filter(function (r) { return r.owner === id; }).length : 0;
    }
  };
  window.addEventListener('online', function () {
    sync().catch(function () {});
  });
  window.addEventListener('storage', function (event) {
    if (!event) return;
    if (event.key === 'fuelcoach.logout') { void clear(); return; }
    if ((event.key === Q || event.key === SNAP) && window.FCX) {
      try { FCX.render(); } catch (_) {}
    }
  });
})();
