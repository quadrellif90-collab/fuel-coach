'use strict';

/* La porta di un server di prova, scelta una volta sola.
   Prima ogni prova apriva un socket su porta 0, ne leggeva il numero, lo
   chiudeva e passava quel numero a `server.js`. Fra la chiusura e l'ascolto la
   porta torna libera: con molti file di prova in parallelo due file la
   prendevano e il secondo server non nasceva (o nasceva su quella del primo),
   così un login finiva sul server sbagliato e rispondeva `401`. La prova
   cadeva a caso, e la ripetizione isolata — più lenta, senza concorrenza —
   passava (F-051).
   Qui la porta si ricava dal processo: file diversi sono processi diversi,
   quindi non si contendono più il numero. La stessa regola che
   `test/browser/ci/responsive.spec.js` usava già per il suo server. */

let counter = 0;

/**
 * Una porta diversa per ogni chiamata nello stesso processo di prova.
 * @returns {number} porta TCP in uso esclusivo al processo di prova
 */
function pick() {
  const base = 20000 + (process.pid % 8000);
  const port = base + (counter % 800) * 11;
  counter += 1;
  return port > 65000 ? port - 40000 : port;
}

module.exports = { pick };
