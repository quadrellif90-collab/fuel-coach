'use strict';

/* Preload della prova di memoria: il server di prova parte con --expose-gc e
   questo file risponde a un messaggio «gc» del processo di test raccogliendo i
   rifiuti prima della misura. Restituisce la fotografia completa della memoria
   (RSS, heap totale e usato, memoria esterna e array buffer) prima e dopo la
   raccolta: così la prova separa la memoria viva del servizio dallo spazio
   nativo del processo e dai rifiuti delle risposte appena inviate. */
function sample() {
  const usage = process.memoryUsage();
  return {
    rss: Number(usage.rss) || 0,
    heapTotal: Number(usage.heapTotal) || 0,
    heapUsed: Number(usage.heapUsed) || 0,
    external: Number(usage.external) || 0,
    arrayBuffers: Number(usage.arrayBuffers) || 0
  };
}

process.on('message', function (message) {
  if (!message || message.type !== 'gc') return;
  const available = typeof global.gc === 'function';
  const before = sample();
  if (available) {
    global.gc();
    global.gc();
  }
  /* Un giro dell'event loop lascia finire la pulizia differita prima di
     rispondere: la misura che segue è quella del servizio a riposo. */
  setTimeout(function () {
    if (available) {
      global.gc();
      global.gc();
    }
    const after = sample();
    if (process.send) process.send({ type: 'gc-done', collected: available, before: before, after: after });
  }, 25);
});

