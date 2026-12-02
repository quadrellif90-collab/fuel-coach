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
    names.forEach(function (name) {
      const at = source.indexOf('function ' + name + '(');
      assert.ok(at > 0, file + ': ' + name + ' non è dichiarata come «function nome(»');
      /* Il blocco deve chiudersi subito prima della funzione: fra `*/` e
         `function` solo spazi. Così il controllo non si accontenta del JSDoc
         della funzione precedente. */
      const closeAt = source.lastIndexOf('*/', at);
      assert.ok(closeAt > 0, file + ': ' + name + ' non ha un blocco JSDoc davanti');
      assert.match(source.slice(closeAt + 2, at), /^\s*$/, file + ': ' + name + ' ha codice fra il JSDoc e la funzione');
      const openAt = source.lastIndexOf('/**', closeAt);
      assert.ok(openAt >= 0 && openAt < closeAt, file + ': ' + name + ' ha davanti un commento che non è JSDoc');
      const doc = source.slice(openAt, closeAt + 2);
      assert.match(doc, /@returns/, file + ': ' + name + ' non dichiara cosa restituisce');
      if (loaded[name].length > 0) assert.match(doc, /@param/, file + ': ' + name + ' non dichiara cosa riceve');
    });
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
