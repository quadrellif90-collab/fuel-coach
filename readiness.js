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

/* Soglie della sonda operativa. Il backup cifrato fuori sede è un requisito,
   non un dettaglio: una copia dentro lo stesso archivio non protegge dalla
   perdita dell'archivio. La soglia è tollerante per assorbire i ritardi dei job
   pianificati di GitHub (fino a 72 ore), ma oltre resta rossa. */
const OPS_WINDOWS = {
  workMs: 25 * 60 * 1000,           /* lavoro periodico concluso da meno di */
  bootMs: 5 * 60 * 1000,            /* tolleranza subito dopo l'avvio */
  backupRecentMs: 36 * 3600 * 1000, /* backup fuori sede puntuale (<36 h) */
  backupMaxAgeMs: 72 * 3600 * 1000, /* oltre: la sonda scatta anche se tutto il resto va */
  snapshotMs: 6 * 3600 * 1000       /* copia di ripristino nell'archivio */
};

/* Soglia dichiarata della memoria dell'istanza: il contenitore ha 512 MB e a
   metà strada si avvisa, prima che l'heap o il processo vengano uccisi. Vale
   sia per l'RSS sia per l'heap usato, misurati in MB. */
const MEMORY_THRESHOLD_MB = 256;

function mb(bytes) {
  const value = Number(bytes) || 0;
  return Math.round(value / 1048576 * 10) / 10;
}

function memoryInfo(usage) {
  const value = usage && typeof usage === 'object' ? usage : {};
  const rssMb = mb(value.rss);
  const heapUsedMb = mb(value.heapUsed);
  const externalMb = mb(value.external);
  const arrayBuffersMb = mb(value.arrayBuffers);
  const thresholdMb = MEMORY_THRESHOLD_MB;
  const over = rssMb > thresholdMb || heapUsedMb > thresholdMb;
  return {
    rssMb: rssMb,
    heapUsedMb: heapUsedMb,
    externalMb: externalMb,
    arrayBuffersMb: arrayBuffersMb,
    thresholdMb: thresholdMb,
    over: over,
    warning: over ? 'Memoria dell’istanza oltre la soglia dichiarata di ' + thresholdMb + ' MB (RSS ' + rssMb + ' MB, heap ' + heapUsedMb + ' MB)' : ''
  };
}

/* Stato operativo senza dati personali: le stesse regole per `/opsz` e per i
   test. `snapshot` è informativo e non sostituisce il backup fuori sede. */
function opsStatus(input) {
  const opts = input || {};
  const now = Number(opts.now) || Date.now();
  const workAt = Number(opts.workAt) || 0;
  const bootAt = Number(opts.bootAt) || 0;
  const backupAt = Number(opts.backupAt) || 0;
  const snapshotAt = Number(opts.snapshotAt) || 0;
  const ready = !!opts.ready;
  const cron = now - workAt < OPS_WINDOWS.workMs ||
    (!!opts.jobsEnabled && bootAt > 0 && now - bootAt < OPS_WINDOWS.bootMs);
  const backupAge = backupAt > 0 ? now - backupAt : Infinity;
  const workAge = workAt > 0 ? now - workAt : Infinity;
  const backup = backupAge <= OPS_WINDOWS.backupMaxAgeMs;
  return {
    ok: ready && cron && backup,
    ready: ready,
    cron: cron,
    backup: backup,
    backupRecent: backupAge <= OPS_WINDOWS.backupRecentMs,
    backupHours: Number.isFinite(backupAge) ? Math.round(backupAge / 3600000) : null,
    /* L'età del lavoro periodico concluso: con una sveglia che funziona resta
       bassa; se cresce, la sveglia non sta svegliando il servizio. */
    workMinutes: Number.isFinite(workAge) ? Math.round(workAge / 60000) : null,
    snapshot: snapshotAt > 0 && now - snapshotAt <= OPS_WINDOWS.snapshotMs
  };
}

module.exports = { createProbe, opsStatus, memoryInfo, OPS_WINDOWS, MEMORY_THRESHOLD_MB };
