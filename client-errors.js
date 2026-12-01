'use strict';

/* Errori JavaScript visti nei browser degli utenti, raggruppati per firma.
   Il registro (`audit`) conserva già ogni segnalazione, ma è una lista: qui si
   contano, così un errore che colpisce dieci volte si vede come dieci e non
   come dieci righe da leggere. Logica pura: non tocca l'archivio. */

const CAP = 50;
const KEEP = 40;

/* La firma non contiene dati personali: messaggio senza numeri e percorso
   senza identificativi. Due atleti che incontrano lo stesso guasto contano
   insieme, che è ciò che serve per accorgersene. */
function signature(message, url) {
  const text = String(message || '')
    .replace(/\s+/g, ' ')
    .replace(/\d+/g, '#')
    .trim()
    .slice(0, 120);
  const where = String(url || '')
    .replace(/[?#].*$/, '')
    .replace(/[a-f0-9]{8,}/gi, '#')
    .slice(0, 80);
  return (text || 'errore') + (where ? ' @ ' + where : '');
}

function count(list, entry, options) {
  const opts = options || {};
  const now = Number(opts.now) || Date.now();
  const source = Array.isArray(list) ? list.slice(0, CAP) : [];
  const sign = signature(entry && entry.message, entry && entry.url);
  const found = source.find(function (row) { return row && row.signature === sign; });
  if (found) {
    found.count = Number(found.count || 0) + 1;
    found.lastAt = now;
    return source;
  }
  source.push({ signature: sign, count: 1, firstAt: now, lastAt: now });
  /* Le firme più vecchie escono per prime: un guasto risolto non resta per
     sempre nell'elenco. */
  return source.sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); }).slice(0, KEEP);
}

/* Riepilogo per il pannello: totale e prime firme. */
function summary(list) {
  const source = Array.isArray(list) ? list.filter(function (row) { return row && row.signature; }) : [];
  const total = source.reduce(function (sum, row) { return sum + (Number(row.count) || 0); }, 0);
  const top = source.slice()
    .sort(function (a, b) { return (Number(b.count) || 0) - (Number(a.count) || 0); })
    .slice(0, 5)
    .map(function (row) {
      return {
        signature: String(row.signature),
        count: Number(row.count) || 0,
        lastAt: Number(row.lastAt) || 0
      };
    });
  return { total: total, signatures: source.length, top: top };
}

module.exports = { CAP: CAP, KEEP: KEEP, signature: signature, count: count, summary: summary };
