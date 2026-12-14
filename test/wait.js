'use strict';

/* Attesa che un server di prova abbia finito di caricare l’archivio.
   `/healthz` risponde 200 appena il processo ascolta, ma `ready` nel corpo
   diventa vero solo dopo `initStorage()`: chi aspetta solo il codice 200 può
   leggere `state.json` (o fare login) prima che l’archivio esista, e la prova
   cade a caso (F-052). `/readyz` invece dice la stessa cosa ma chiama anche
   `wakeScheduledWork()`: sotto `FC_DISABLE_JOBS=1` fa partire subito un giro
   del lavoro periodico, che scrive la copia giornaliera prima del momento
   voluto dalla prova (offsite-restore). Qui si guarda il campo `ready` di
   `/healthz`, che non ha effetti collaterali. */

/**
 * Aspetta che il server risponda e dichiari l’archivio pronto.
 * @param {string} base indirizzo del server di prova
 * @returns {Promise<boolean>} vero quando `ready` è vero
 */
async function ready(base) {
  try {
    const response = await fetch(base + '/healthz', { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return false;
    const body = await response.json();
    return body && body.ready === true;
  } catch (_) {
    return false;
  }
}

module.exports = { ready };
