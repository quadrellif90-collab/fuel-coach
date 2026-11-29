'use strict';
// Un probe condiviso al massimo ogni 30 secondi, senza caricare dati personali.
function createProbe(read, ttl = 30000) {
  let at = 0, healthy = false, pending;
  return async function probe() {
    if (pending) return pending;
    if (at && Date.now() - at < ttl) return healthy;
    pending = (async () => {
      try { healthy = !!(await read()); } catch (_) { healthy = false; }
      at = Date.now(); pending = null; return healthy;
    })();
    return pending;
  };
}
module.exports = { createProbe };
