'use strict';
/* Il server serve solo i file elencati nella mappa STATIC: un file nuovo
   dimenticato lì risponde con index.html e il browser lo rifiuta, quindi la
   schermata resta vecchia senza errori visibili. Questo test lo impedisce. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');

function staticMap() {
  const src = fs.readFileSync('server.js', 'utf8');
  const start = src.indexOf('const STATIC = {');
  const block = src.slice(start, src.indexOf('};', start));
  const map = {};
  for (const m of block.matchAll(/'(\/[^']*)': \[([^\]]+)\]/g)) map[m[1]] = m[2].split(',')[0].trim().replace(/^'|'$/g, '');
  return map;
}

test('ogni script caricato da index.html è servito dal server', () => {
  const map = staticMap();
  const html = fs.readFileSync('index.html', 'utf8');
  /* index.html usa percorsi relativi (theme.js?v=…): li normalizzo su /file. */
  const refs = [...html.matchAll(/<script[^>]+src="([^"?#]+)/g)]
    .map(m => m[1])
    .filter(p => !/^(https?:)?\/\//.test(p))
    .map(p => (p.startsWith('/') ? p : '/' + p));
  assert.ok(refs.length > 10, 'script trovati: ' + refs.length);
  for (const ref of refs) assert.ok(map[ref], ref + ' non è nella mappa STATIC di server.js');
});

test('ogni file della mappa STATIC esiste', () => {
  const map = staticMap();
  assert.ok(Object.keys(map).length > 20, 'voci nella mappa STATIC: ' + Object.keys(map).length);
  for (const [pathname, file] of Object.entries(map)) {
    assert.ok(fs.existsSync(file), pathname + ' punta a ' + file + ' che non esiste');
  }
});
