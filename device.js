/* Nessun dato sanitario persistente nel browser: offline resta solo l'interfaccia. */
(function () {
  'use strict';
  if (document.body.hasAttribute('data-role-preview')) return;
  var legacy = ['fuelcoach.cache.v1', 'fuelcoach.token'];
  var sessionKey = 'fuelcoach.token';
  function clearLegacy() { try { legacy.forEach(function (key) { localStorage.removeItem(key); }); } catch (_) {} }
  function expire() {
    /* La sessione è scaduta: si chiude l'accesso, ma la coda offline e
       l'ultima copia cifrata restano per il prossimo ingresso. */
    clearLegacy();
    try { sessionStorage.removeItem(sessionKey); } catch (_) {}
  }
  async function purge() {
    clearLegacy();
    if (window.FCOffline) await window.FCOffline.clear();
    try {
      sessionStorage.removeItem(sessionKey);
      Object.keys(sessionStorage).filter(function (key) { return key.indexOf('fc-race-') === 0; })
        .forEach(function (key) { sessionStorage.removeItem(key); });
    } catch (_) {}
    if (window.caches) {
      var keys = await caches.keys();
      await Promise.all(keys.filter(function (key) { return key.indexOf('fuel-coach-state-') === 0; }).map(function (key) { return caches.delete(key); }));
    }
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('purge-private-data');
  }
  // Non trasferisce vecchi bearer persistenti: il cookie HttpOnly mantiene la sessione.
  clearLegacy();
  if (window.caches) caches.keys().then(function (keys) { return Promise.all(keys.filter(function (key) { return key.indexOf('fuel-coach-state-') === 0; }).map(function (key) { return caches.delete(key); })); }).catch(function () {});
  window.addEventListener('storage', function (event) { if (event.key === 'fuelcoach.logout') { void purge().then(function () { location.reload(); }); } });
  window.FCDevice = { purge: purge, expire: expire, logout: async function () { await purge(); try { localStorage.setItem('fuelcoach.logout', String(Date.now())); } catch (_) {} } };
})();
