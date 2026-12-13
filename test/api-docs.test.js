'use strict';
/* La documentazione dell'API resta vera: ogni percorso documentato esiste nel
   server e ogni limite scritto è quello del codice. Se il codice cambia e il
   documento no, la CI diventa rossa invece di lasciare un documento che mente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const path = require('node:path');
const ROOT = path.join(__dirname, '..');
const read = function (name) { return fs.readFileSync(path.join(ROOT, name), 'utf8'); };
const docs = read('Docs/API.md');
const server = read('server.js');
const ingest = read('ingest.js');
const readme = read('README.md');

test('ogni percorso documentato esiste nel server', function () {
  const paths = [...docs.matchAll(/`(?:GET|POST) (\/api\/[^`?\s]+)/g)].map(function (m) { return m[1]; });
  assert.ok(paths.length >= 1, 'nessun percorso documentato');
  for (const pathname of paths) {
    assert.ok(server.includes("'" + pathname + "'"), pathname + ' non compare in server.js');
  }
});

test('i limiti documentati sono quelli del codice', function () {
  const claims = [...docs.matchAll(/massimo \*\*(\d+)\*\*/g)].map(function (m) { return m[1]; });
  assert.deepEqual(claims.slice().sort(), ['2000', '60', '800'].sort(), 'i limiti dell’API sono nel documento');
  for (const number of claims) {
    assert.ok(server.includes(number), 'il limite ' + number + ' non compare in server.js');
  }
  assert.ok(ingest.includes('entries: 200'), 'le voci del diario: 200 per richiesta');
  assert.ok(ingest.includes('water: 60'), 'l’acqua: 60 per richiesta');
  assert.ok(ingest.includes('activities: 50'), 'le attività: 50 per richiesta');
  assert.ok(ingest.includes('MAX_ENTRIES = 2000'), 'in archivio: 2000 voci');
  assert.ok(ingest.includes('MAX_WATER = 800'), 'in archivio: 800 voci d’acqua');
});

test('il README rimanda all’API e il token si vede una volta sola', function () {
  assert.match(readme, /API\.md/, 'il README deve rimandare all’API');
  assert.match(docs, /Bearer/, 'l’autenticazione a token va scritta');
  assert.match(server, /tokenHash/, 'il token si conserva come impronta');
  assert.doesNotMatch(docs, /[0-9a-f]{32,}/, 'il documento non deve contenere un token vero');
});

test('gli errori documentati sono quelli che il server risponde', function () {
  [401, 409, 503].forEach(function (code) {
    assert.ok(docs.includes('`' + code + '`'), code + ' manca nel documento');
    assert.ok(new RegExp('sendJson\\(res, ' + code).test(server), code + ' non compare nel server');
  });
});


test('A12: .env.example parla al cliente, non allo sviluppatore', function () {
  const target = path.join(ROOT, '.env.example');
  if (!fs.existsSync(target)) return; // fuori dal contesto Docker: il file non entra nella build
  const env = read('.env.example');
  const head = env.split('\n').slice(0, 4).join('\n');
  assert.doesNotMatch(head, /sviluppo locale|FreeMilk/i);
  assert.match(head, /Render|Supabase/);
  assert.match(env, /COACH_PASSWORD=/);
});

test('A12: le intestazioni delle guide dichiarano le versioni del codice', function () {
  const admin = read('Docs/ADMIN.md');
  const guida = read('Docs/GUIDA-COACH.md');
  const migrations = read('migrations.js');
  const current = /CURRENT_SCHEMA_VERSION = (\d+)/.exec(migrations)[1];
  assert.ok(new RegExp('schema dell\'archivio \\*\\*v' + current + '\\*\\*').test(admin),
    'ADMIN deve dichiarare lo schema v' + current);
  assert.doesNotMatch(guida, /aggiornata alla\s+versione \*\*4\./, 'la GUIDA non deve fermarsi alla 4.x');
});
