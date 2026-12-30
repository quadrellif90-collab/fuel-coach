'use strict';

/* Rotte pubbliche: licenza, stato del servizio, condizioni d'uso, colori del
   sito e la condivisione in sola lettura dei progressi. Sono le uniche che
   rispondono senza sessione oltre all'accesso, e stanno qui — non sparse nel
   server — così si legge in un file cosa è pubblico e cosa no.

   Nessuna restituisce dati dell'archivio senza un segreto: licenza, data, testi
   fissi e la tavolozza scelta dal coach. L'unica eccezione è la condivisione dei
   progressi, che risponde solo con il token a scadenza scelto dall'atleta e
   restituisce soltanto le categorie che ha selezionato. */

const progressShareBook = require('../progress-share.js');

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

  /* Condivisione in sola lettura dei progressi: il token è il segreto, scade e
     si revoca. Senza token valido risponde 404; una scrittura non modifica nulla
     (405). Restituisce solo le categorie scelte dall'atleta. */
  if (path.indexOf('/api/progress-share/') === 0) {
    if (method !== 'GET') {
      return ctx.json(ctx.res, 405, { error: 'condivisione in sola lettura: si può solo leggere' });
    }
    if (ctx.ready === false) {
      return ctx.json(ctx.res, 503, { error: 'archivio in caricamento, riprova tra poco' });
    }
    let token = '';
    try { token = decodeURIComponent(path.slice('/api/progress-share/'.length)); }
    catch (e) { token = ''; }
    if (!token || token.length > 200) {
      return ctx.json(ctx.res, 404, { error: 'condivisione non valida, scaduta o revocata' });
    }
    const list = ctx.state && Array.isArray(ctx.state.progressShares) ? ctx.state.progressShares : [];
    const share = progressShareBook.findActive(list, progressShareBook.hashToken(token), Date.now());
    const athlete = share && (Array.isArray(ctx.state.athletes) ? ctx.state.athletes : [])
      .find(function (row) { return row && row.id === share.athleteId; });
    if (!share || !athlete) {
      return ctx.json(ctx.res, 404, { error: 'condivisione non valida, scaduta o revocata' });
    }
    const healthConsent = typeof ctx.healthConsentFor === 'function' ? ctx.healthConsentFor(athlete.id) === true : false;
    const payload = progressShareBook.payloadFor(athlete, share, {
      today: ctx.today || '',
      healthConsent: healthConsent
    });
    return ctx.json(ctx.res, 200, Object.assign({ ok: true }, payload));
  }

  return false;
}

module.exports = { handle };
