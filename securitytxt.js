'use strict';

/* Contatto per le segnalazioni di sicurezza (RFC 9116), generato dal server.
   Non si scrive a mano in un file: un indirizzo inventato è peggio di nessun
   indirizzo, e una copia su disco invecchierebbe senza che nessuno se ne
   accorga. Il titolare dichiara il recapito dall'archivio (pannello Sistema) o
   con `SECURITY_CONTACT` (`mailto:` o `https://`). Finché quel recapito non
   c'è, il file **non** finge: al posto di `Contact` mette un commento e la
   scheda **Sistema** dice «non configurato», così la mancanza si vede invece
   di sembrare a posto. Logica pura: nessun accesso a disco, all'orologio o
   alla rete. */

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

/* Il recapito salvato dall'amministratore nell'archivio. `undefined` vuol dire
   «mai scelto dall'app» (si usa l'ambiente); una stringa vuota vuol dire che
   l'amministratore l'ha tolto. */
function storedContact(state) {
  if (!state || typeof state !== 'object') return undefined;
  if (!Object.prototype.hasOwnProperty.call(state, 'securityContact')) return undefined;
  return normalizeContact(state.securityContact);
}

function contactFor(state, env) {
  const stored = storedContact(state);
  if (stored !== undefined) return stored;
  return contactFrom(env);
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
    contact ? 'Contact: ' + contact : '# Contact non configurato: imposta il recapito in Sistema o SECURITY_CONTACT sul server',
    'Expires: ' + new Date(now + YEAR_MS).toISOString(),
    'Preferred-Languages: ' + String(opts.languages || LANGUAGES)
  ];
  if (origin) {
    lines.push('Policy: ' + origin + '/SECURITY.md');
    lines.push('Canonical: ' + origin + '/.well-known/security.txt');
  }
  return lines.join('\n') + '\n';
}

/* Quello che serve alla scheda Sistema: se il recapito è dichiarato e da dove
   arriva. `summarize(env)` resta per l'ambiente da solo; `summaryFor` guarda
   prima l'archivio, poi l'ambiente. */
function summarize(env) {
  const contact = contactFrom(env);
  return { configured: !!contact, contact: contact };
}

function summaryFor(state, env) {
  const stored = storedContact(state);
  const fromEnv = contactFrom(env);
  const contact = stored !== undefined ? stored : fromEnv;
  const source = stored !== undefined ? (stored ? 'archive' : 'none') : (fromEnv ? 'env' : 'none');
  return {
    configured: !!contact,
    contact: contact,
    stored: stored === undefined ? '' : stored,
    source: source
  };
}

module.exports = {
  LANGUAGES: LANGUAGES,
  MAX_LENGTH: MAX_LENGTH,
  normalizeContact: normalizeContact,
  contactFrom: contactFrom,
  storedContact: storedContact,
  contactFor: contactFor,
  originOf: originOf,
  body: body,
  summarize: summarize,
  summaryFor: summaryFor
};
