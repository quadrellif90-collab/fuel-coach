'use strict';

/* JSDoc sui moduli puri: non è decorazione, è la ragione per cui una funzione
   si può chiamare senza rileggere tutto il file. Il test controlla che ogni
   funzione esportata abbia **subito davanti** un blocco con `@returns`: se
   qualcuno ne aggiunge una senza documentarla, la CI lo dice. */

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const FILES = ['webauthn.js', 'fieldcrypto.js'];

function sourceOf(file) {
  return fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
}

FILES.forEach(function (file) {
  test('ogni funzione esportata di ' + file + ' ha un blocco JSDoc con @returns', function () {
    const source = sourceOf(file);
    const loaded = require('../' + file);
    const names = Object.keys(loaded).filter(function (name) { return typeof loaded[name] === 'function'; });
    assert.ok(names.length >= 4, file + ': troppo poche funzioni esportate per un controllo sensato');
    const missing = [];
    names.forEach(function (name) {
      const at = source.indexOf('function ' + name + '(');
      if (at < 0) { missing.push(name + ': non dichiarata come «function nome(»'); return; }
      /* Il JSDoc più vicino alla funzione: il blocco deve chiudersi prima della
         dichiarazione, altrimenti appartiene a un'altra funzione. */
      const docAt = source.lastIndexOf('/**', at);
      if (docAt < 0) { missing.push(name + ': nessun blocco JSDoc davanti'); return; }
      const docEnd = source.indexOf('*/', docAt);
      if (docEnd < 0 || docEnd > at) { missing.push(name + ': il JSDoc non chiude prima della funzione'); return; }
      /* Fra la fine del blocco e la funzione non deve starci un'altra
         dichiarazione: altrimenti il JSDoc è di quella, non di questa. */
      if (/\bfunction\b/.test(source.slice(docEnd + 2, at))) { missing.push(name + ': il JSDoc è di un’altra funzione'); return; }
      const doc = source.slice(docAt, docEnd + 2);
      if (!/@returns/.test(doc)) { missing.push(name + ': manca @returns'); return; }
      if (loaded[name].length > 0 && !/@param/.test(doc)) missing.push(name + ': manca @param');
    });
    assert.deepEqual(missing, [], file + ': funzioni senza documentazione');
  });
});

test('i moduli nuovi hanno un’intestazione che dice a cosa servono', function () {
  ['webauthn.js', 'fieldcrypto.js', 'routes/passkeys.js', 'routes/public.js'].forEach(function (file) {
    const source = sourceOf(file);
    assert.match(source, /'use strict';/, file + ': manca «use strict»');
    /* Il primo blocco di commento del file è l'intestazione: quanto sia lunga
       non è una regola, che ci sia e dica qualcosa sì. */
    const end = source.indexOf('*/');
    assert.ok(end > 80, file + ': manca l’intestazione con lo scopo del file');
    const header = source.slice(0, end + 2);
    assert.ok(header.indexOf('/*') >= 0 && header.length >= 120, file + ': intestazione troppo corta per dire qualcosa');
  });
});
