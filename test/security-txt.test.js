'use strict';
/* Il file di contatto per le segnalazioni (RFC 9116) non è più un file su disco:
   lo genera il server dal recapito `SECURITY_CONTACT`. Qui si prova che la rotta
   è servita prima del ripiego su index.html, che la policy esiste e che la
   scheda Sistema sa dire se il recapito manca. La forma del testo e la
   validazione del recapito sono in `securitytxt.test.js`. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

function read(name) {
  return fs.readFileSync(name, 'utf8');
}

test('security.txt è servito dal server, generato e non da un file', () => {
  const src = read('server.js');
  assert.ok(src.includes("'/.well-known/security.txt'"), 'security.txt non è servito');
  assert.match(src, /securityTxt\.body\(/, 'la rotta non genera il testo');
  assert.match(src, /securityTxt\.contactFor\(state, process\.env\)/, 'il recapito non viene dall’archivio o dall’ambiente');
  /* Prima del ripiego su index.html: chi cerca un contatto non deve ricevere HTML. */
  assert.ok(
    src.indexOf("pathname === '/.well-known/security.txt'") < src.indexOf("STATIC[pathname] || STATIC['/']"),
    'la rotta del contatto deve venire prima del ripiego sulla pagina'
  );
  /* Nessuna voce statica che rimetta in gioco un file su disco: la rotta è una
     sola, quella generata qui sopra. */
  assert.ok(
    !/'\.well-known\/security\.txt': \[/.test(src),
    'la mappa STATIC non deve servire un file al posto del testo generato'
  );
});

test('la policy indicata da security.txt è servita dal server', () => {
  assert.ok(read('server.js').includes("'/SECURITY.md'"), 'la policy indicata da Contact non è servita');
});

test('la policy entra nell’immagine Docker', () => {
  const docker = read('Dockerfile');
  assert.match(docker, /SECURITY\.md \.\//, 'il Dockerfile non copia SECURITY.md');
  const ignore = read('.dockerignore').split('\n').map((line) => line.trim());
  assert.ok(!ignore.includes('SECURITY.md'), '.dockerignore esclude la policy');
});

test('il recapito mancante si vede nella scheda Sistema', () => {
  const src = read('server.js');
  assert.match(src, /securityContact: securityTxt\.summaryFor\(state/, 'lo stato del sistema non riporta il recapito');
  assert.match(read('status.js'), /Contatto di sicurezza/, 'lo stato del sistema non ha la riga');
});
