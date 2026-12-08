'use strict';

/* Contatto per le segnalazioni di sicurezza (RFC 9116), generato dal server.
   Non si scrive a mano in un file: un indirizzo inventato è peggio di nessun
   indirizzo, e una copia su disco invecchierebbe senza che nessuno se ne
   accorga. Il titolare dichiara il recapito con `SECURITY_CONTACT`
   (`mailto:` o `https://`). Finché quel recapito non c'è, il file **non**
   finge: al posto di `Contact` mette un commento e la scheda **Sistema** dice
   «non configurato», così la mancanza si vede invece di sembrare a posto.
   Logica pura: nessun accesso a disco, all'orologio o alla rete. */

const LANGUAGES = 'it, en';
const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const MAX_LENGTH = 300;

/* Un recapito entra nel file solo se ha la forma attesa: `mailto:` con un
   indirizzo vero, oppure un URL HTTPS. Spazi e caratteri di controllo si
   rifiutano perché una riga nuova dentro il valore aggiungerebbe un campo che
   nessuno ha dichiarato (per esempio un `Contact:` contraffatto). */
function normalizeContact(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text || text.length > MAX_LENGTH) return '';
  if (/\s/.test(text) || /[\u0000-\u001f\u007f]/.test(text)) return '';
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(text)) return text;
  if (/^https:\/\/[a-z0-9.-]+(?::\d+)?(?:[/?#]\S*)?$/i.test(text)) return text;
  return '';
}

function contactFrom(env) {
  return normalizeContact(env && env.SECURITY_CONTACT);
}

/* L'origine si ricava dalla richiesta, non da un indirizzo scritto qui: lo
   stesso codice serve il dominio del titolare, l'anteprima e un'installazione
   locale senza cambiare niente. Il percorso si scarta: l'origine è solo host. */
function originOf(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  let url;
  try { url = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (e) { return ''; }
  if (!/^[a-z0-9.-]+$/i.test(url.hostname)) return '';
  return 'https://' + url.host;
}

/* `options`: `{ contact, origin, now, languages }`. `now` è un parametro perché
   la prova controlli il confine della scadenza senza aspettare un anno. */
function body(options) {
  const opts = options || {};
  const origin = originOf(opts.origin);
  const contact = normalizeContact(opts.contact);
  const now = Number(opts.now) || 0;
  const lines = [
    /* Un commento, non un `Contact:` vuoto: un campo senza valore si legge come
       un recapito che c'è, e chi trova un difetto scriverebbe nel vuoto. */
    contact ? 'Contact: ' + contact : '# Contact non configurato: imposta SECURITY_CONTACT sul server',
    'Expires: ' + new Date(now + YEAR_MS).toISOString(),
    'Preferred-Languages: ' + String(opts.languages || LANGUAGES)
  ];
  if (origin) {
    lines.push('Policy: ' + origin + '/SECURITY.md');
    lines.push('Canonical: ' + origin + '/.well-known/security.txt');
  }
  return lines.join('\n') + '\n';
}

/* Quello che serve alla scheda Sistema: se il recapito è dichiarato. */
function summarize(env) {
  const contact = contactFrom(env);
  return { configured: !!contact, contact: contact };
}

module.exports = {
  LANGUAGES: LANGUAGES,
  MAX_LENGTH: MAX_LENGTH,
  normalizeContact: normalizeContact,
  contactFrom: contactFrom,
  originOf: originOf,
  body: body,
  summarize: summarize
};
