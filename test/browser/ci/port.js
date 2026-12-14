'use strict';

/* La porta della suite browser, in un posto solo.
   Gli scenari avviano un server vero e poi navigano con indirizzi relativi
   (`page.goto('/')`), che passano dalla `baseURL` di `playwright.config.js`.
   Se la porta fosse scritta a mano in tre file, cambiarne una sola lascerebbe
   gli altri due a parlare con un server che non c'è. Con `FC_QA_PORT` la suite
   può anche girare su una macchina dove la 3000 è già occupata da un altro
   servizio: qui non si assume che sia libera. */

const port = Number(process.env.FC_QA_PORT) > 0 ? Number(process.env.FC_QA_PORT) : 3000;

module.exports = {
  port: port,
  base: 'http://127.0.0.1:' + port,
  /* Porta dedicata agli scenari che hanno bisogno del loro server mentre un
     altro è ancora vivo (responsive): multiplo della principale, così resta
     nello stesso intervallo e non collide nemmeno con `FC_QA_PORT`. */
  sibling: function (offset) {
    return port + (Number(offset) || 1);
  }
};
