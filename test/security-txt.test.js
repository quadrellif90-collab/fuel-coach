'use strict';
/* Il file di contatto per le segnalazioni (RFC 9116) deve essere servito dal
   server, presente nell'immagine e non escluso dal contesto di build. Senza una
   di queste tre cose la richiesta ricadrebbe su index.html. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('security.txt ha Contact e Expires non scaduto (RFC 9116)', () => {
  const text = fs.readFileSync('.well-known/security.txt', 'utf8');
  assert.match(text, /^Contact: /m, 'manca Contact');
  const expires = /^Expires: (\S+)/m.exec(text);
  assert.ok(expires, 'manca Expires');
  assert.ok(Date.parse(expires[1]) > Date.now(), 'Expires è già passato');
});

test('security.txt è nella mappa STATIC del server', () => {
  const src = fs.readFileSync('server.js', 'utf8');
  assert.ok(src.includes("'/.well-known/security.txt'"), 'rotta non servita');
});

test('security.txt entra nell’immagine Docker e non è escluso dal contesto', () => {
  const docker = fs.readFileSync('Dockerfile', 'utf8');
  assert.match(docker, /COPY \.well-known \.\/\.well-known/, 'il Dockerfile non copia .well-known');
  const ignore = fs.readFileSync('.dockerignore', 'utf8').split('\n').map(l => l.trim());
  assert.ok(!ignore.includes('.well-known'), '.dockerignore esclude .well-known');
});
