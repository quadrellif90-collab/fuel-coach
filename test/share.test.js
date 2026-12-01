'use strict';
/* Condivisione verso l'app: si leggono titolo, testo e link, si limitano e si
   compongono in un testo. Solo indirizzi http/https e niente scritture. */

const test = require('node:test');
const assert = require('node:assert/strict');
const share = require('../share.js');

test('una pagina condivisa diventa titolo, testo e link, più una nota ', function () {
  const payload = share.parse('?share_title=Allenamento%20di%20oggi&share_text=Ciao%20a%20tutti&share_url=https%3A%2F%2Fesempio.test%2Fa');
  assert.ok(payload);
  assert.equal(payload.title, 'Allenamento di oggi');
  assert.equal(payload.text, 'Ciao a tutti');
  assert.equal(payload.url, 'https://esempio.test/a');
  assert.match(payload.note, /Allenamento di oggi\nCiao a tutti\nhttps:\/\/esempio\.test\/a/);
});

test('senza niente di condiviso la pagina non mostra niente', function () {
  assert.equal(share.parse(''), null);
  assert.equal(share.parse('?altra=cosa'), null);
  assert.equal(share.parse(null), null);
});

test('un link che non è http/https non diventa un link da aprire', function () {
  const payload = share.parse('?share_text=guarda&share_url=javascript%3Aalert(1)');
  assert.equal(payload.url, '', 'javascript: viene scartato');
  assert.ok(share.isHttpUrl('https://esempio.test'));
  assert.ok(!share.isHttpUrl('ftp://esempio.test'));
  assert.equal(share.parse('?share_url=javascript%3Aalert(1)'), null, 'senza testo né titolo non c’è niente da mostrare');
});

test('testo e titolo si limitano invece di crescere senza fine', function () {
  const long = 'a'.repeat(4000);
  const payload = share.parse('?share_title=' + long + '&share_text=' + long);
  assert.equal(payload.title.length, share.MAX_TITLE);
  assert.equal(payload.text.length, share.MAX_TEXT);
  assert.equal(payload.note.length <= share.MAX_TEXT * 2, true);
});

test('gli spazi e gli a capo in eccesso si compattano', function () {
  const payload = share.parse('?share_text=' + encodeURIComponent('  ciao   mondo  \n\n nuova riga '));
  assert.equal(payload.text, 'ciao mondo nuova riga');
});
