'use strict';

/* Rotte pubbliche: licenza, stato del servizio, condizioni d'uso e colori del
   sito. Sono le uniche che rispondono senza sessione oltre all'accesso, e
   stanno qui — non sparse nel server — così si legge in un file cosa è
   pubblico e cosa no.

   Nessuna di queste restituisce un dato dell'archivio: solo versione, data,
   testi fissi e la tavolozza scelta dal coach. */

async function handle(ctx) {
  const path = ctx.pathname;
  const method = ctx.req.method;

  /* Licenza del Programma: pubblica e senza dati, così chiunque apra il sito
     sa che l'uso è concesso e non ceduto, e dove leggere i termini. */
  if (path === '/api/license' && method === 'GET') {
    return ctx.json(ctx.res, 200, {
      software: 'Fuel Coach',
      version: ctx.version || '',
      license: 'Proprietary',
      holder: 'Francesco Quadrelli',
      year: 2026,
      rights: 'Tutti i diritti riservati. Uso concesso, non ceduto.',
      terms: '/LICENSE',
      contact: 'quadrellif90-collab'
    });
  }

  /* Stato pubblico del servizio: nessun dato, solo se è vivo e che versione
     gira. Serve ai monitoraggi esterni (UptimeRobot, cron-job.org) e tiene
     sveglio il servizio quando il piano lo sospende per inattività. */
  if (path === '/api/ping' && method === 'GET') {
    if (typeof ctx.noteProbe === 'function') ctx.noteProbe('ping', path);
    /* Ogni sveglia esterna è anche un'occasione per il lavoro periodico: così
       promemoria e riepiloghi non dipendono dal timer di un processo che il
       piano gratuito sospende. Il lavoro non blocca la risposta. */
    if (ctx.ready && ctx.state && typeof ctx.wakeWork === 'function') ctx.wakeWork();
    return ctx.json(ctx.res, 200, { ok: true, version: ctx.version || '', time: Date.now() });
  }

  /* Condizioni d'uso e informativa privacy: pubbliche, così la schermata di
     consenso può collegarle senza aprire l'app. */
  if (path === '/api/terms' && method === 'GET') {
    return ctx.json(ctx.res, 200, {
      version: ctx.termsVersion || '',
      terms: 'Condizioni d\'uso: uso personale dell\'applicazione, dati dell\'atleta visibili al coach che lo segue.',
      privacy: 'Informativa privacy: dati di nutrizione, allenamento e salute conservati nell\'archivio; puoi esportarli o chiederne la cancellazione.',
      documents: { privacy: '/PRIVACY.md', license: '/LICENSE' }
    });
  }

  /* Colori del sito: pubblici, servono alla pagina di accesso prima del login. */
  if (path === '/api/theme' && method === 'GET') {
    const access = require('../access.js');
    const theme = access.normalizeTheme(ctx.settings ? ctx.settings.theme : null);
    return ctx.json(ctx.res, 200, { theme: theme });
  }

  return false;
}

module.exports = { handle };
