'use strict';

/* Preload della prova di memoria: il server di prova parte con --expose-gc e
   questo file risponde a un messaggio «gc» del processo di test raccogliendo i
   rifiuti prima della misura. Senza raccolta, l'heap usato contiene anche la
   spazzatura delle risposte appena inviate e non dice quanto pesa il servizio. */
process.on('message', function (message) {
  if (!message || message.type !== 'gc') return;
  const available = typeof global.gc === 'function';
  if (available) {
    global.gc();
    global.gc();
  }
  /* Un giro dell'event loop lascia finire la pulizia differita prima di
     rispondere: la misura che segue è quella del servizio a riposo. */
  setTimeout(function () {
    if (available) global.gc();
    if (process.send) process.send({ type: 'gc-done', collected: available });
  }, 25);
});
