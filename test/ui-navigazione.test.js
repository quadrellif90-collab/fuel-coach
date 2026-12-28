'use strict';

/* Correzione UI 5.177.0: navigazione e testata leggibili a ogni larghezza,
   gruppi del menu chiari per ruolo, barra inferiore che sa dove siamo,
   libreria alimenti a blocchi e anteprima per ruolo senza schermate d'errore.
   Controlli statici sui sorgenti che tengono ferme le regole corrette. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const css = read('app.css');
const app = read('app.js');
const extras = read('extras.js');

const fixAt = css.indexOf('/* ===== Correzione UI 5.177.0 ===== */');
const fix = css.slice(fixAt);

test('testata dell’atleta scura e leggibile, non più sovrapposta al contenuto', function () {
  assert.ok(fixAt > css.indexOf('/* ===== Tema Pedale Bellariese ===== */'), 'le correzioni stanno in fondo al foglio');
  assert.match(fix, /body\[data-role="atleta"\] \.topbar\{[\s\S]*?position:static[\s\S]*?background-color:var\(--panel\)/,
    'la testata dell’atleta deve vincere sul livello precedente e restare scura');
  assert.match(fix, /body\[data-role="atleta"\] \.topbar \.brand\{[\s\S]*?font-size:1\.12rem/, 'il marchio nella testata ha la sua misura');
  assert.doesNotMatch(extras, /<span class="brand" style="padding:0;font-size:15px;gap:9px">/,
    'la testata non scrive più la misura del marchio a mano');
  assert.match(extras, /return '<header class="topbar">' \+\s*'<span class="brand">' \+\s*'<span class="mark"/,
    'il marchio della testata usa la classe del foglio');
});

test('barra delle schede dell’atleta: niente pillole tagliate, «Altro» dentro lo schermo', function () {
  assert.match(fix, /body\[data-role="atleta"\] \.athlete-nav\{[\s\S]*?flex-wrap:wrap[\s\S]*?overflow:visible/,
    'su schermo largo le schede vanno a capo invece di uscire dal bordo');
  const phone = fix.slice(fix.indexOf('@media (max-width:760px){\n  body[data-role="atleta"] .main'));
  assert.match(phone, /body\[data-role="atleta"\] \.athlete-nav\{[\s\S]*?position:fixed[\s\S]*?grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/,
    'sul telefono la barra inferiore ha cinque colonne uguali');
  assert.match(phone, /\.race-week\{grid-template-columns:repeat\(6,minmax\(0,1fr\)\)\}/,
    'nel mese della gara le colonne diventano sei');
  assert.match(phone, /\.nav-primary\{display:contents\}/, 'le voci principali stanno nella griglia della barra');
  assert.match(phone, /\.athlete-nav\.expanded \.nav-secondary\{[\s\S]*?display:grid[\s\S]*?bottom:calc\(100% \+ 8px\)/,
    'il pannello «Altro» si apre sopra la barra, dentro lo schermo');
});

test('menu dello staff: gruppi chiari e «Altro» attivo quando la sezione non è in barra', function () {
  const sections = app.slice(app.indexOf('  function navSections(items) {'), app.indexOf('  /* Icone delle voci di navigazione'));
  ['Priorità', 'Libreria', 'Coordinamento', 'Sistema'].forEach(function (label) {
    assert.match(sections, new RegExp("label: '" + label + "'"), 'manca il gruppo ' + label);
  });
  assert.doesNotMatch(sections, /Altre sezioni/, 'resta il gruppo generico «Altre sezioni»');
  const nav = app.slice(app.indexOf('  function renderNav() {'), app.indexOf('  function render() {'));
  assert.match(nav, /var moreActive = bottomItems\.every\(function \(n\) \{ return n\.id !== active; \}\);/,
    'la voce «Altro» deve sapere quando la sezione corrente non è in barra');
  assert.match(nav, /data-act="moreMenu" aria-haspopup="dialog" class="' \+ \(moreActive \? 'on' : ''\) \+ '">/,
    'la voce «Altro» si accende sulla sezione corrente');
});

test('comandi per ruolo: Backup solo a chi lo può usare, istruzioni Supabase solo all’amministratore', function () {
  const render = app.slice(app.indexOf('  function render() {'), app.indexOf('  /* ===================== vista: elenco atleti'));
  assert.match(render, /if \(backupBtn\) backupBtn\.style\.display = can\('backup:export'\) \? '' : 'none';/,
    'il pulsante Backup deve seguire il permesso del ruolo');
  const more = app.slice(app.indexOf("      case 'moreMenu': {"), app.indexOf("      case 'openBackup':"));
  assert.match(more, /can\('backup:export'\) \? '<button class="btn" data-act="openBackup">Backup dei dati<\/button>' : ''/,
    'il menu Altro non offre Backup a chi non può leggerlo');
  const storage = app.slice(app.indexOf("     case 'storageInfo': {"), app.indexOf("        /* Il pulsante c'è solo quando l'archivio non è ancora su Supabase:"));
  assert.match(storage, /var setup = isAdmin\(\) && !\(st === 'supabase' && !h\.schemaMissing\);/,
    'le istruzioni di collegamento Supabase valgono solo per l’amministratore');
  assert.match(storage, /'<div class="row wrap" style="gap:8px;margin-top:10px">' \+\s*'<button class="btn" data-act="changePass">Cambia password<\/button>' \+\s*'<button class="btn primary" data-close>Chiudi<\/button>'/,
    'la finestra Archivio ha sempre il comando Chiudi, anche con Supabase collegato');
});

test('libreria alimenti a blocchi da 40, con reset su ricerca e filtri', function () {
  assert.match(app, /foodLimit: 40,/, 'manca il blocco iniziale della libreria');
  const library = app.slice(app.indexOf('  function renderAlimenti() {'), app.indexOf('  function nutritionValue('));
  assert.match(library, /list\.slice\(0, Number\(UI\.foodLimit\) > 0 \? Number\(UI\.foodLimit\) : 40\)/,
    'la libreria disegna solo il blocco corrente');
  assert.match(library, /data-food-more>Mostra altri</, 'manca il comando per il blocco successivo');
  assert.match(app, /var foodMore = t\.closest\('\[data-food-more\]'\);[\s\S]*?UI\.foodLimit = \(Number\(UI\.foodLimit\) > 0 \? Number\(UI\.foodLimit\) : 40\) \+ 40;/,
    '«Mostra altri» deve allungare il blocco');
  assert.match(app, /if \(t\.id === 'foodCategory'\) \{ UI\.foodCategory = t\.value; UI\.foodLimit = 40; render\(\); return; \}/,
    'cambiare categoria riparte dal primo blocco');
  assert.match(app, /UI\.foodQ = t\.value;\s*UI\.foodLimit = 40;/, 'cercare riparte dal primo blocco');
  assert.match(app, /UI\.foodFilter = \{ exclude: \[\], min: \{\}, max: \{\} \};\s*UI\.foodLimit = 40;/,
    'azzerare i filtri riparte dal primo blocco');
  assert.match(fix, /\.food-more\{[^}]*display:flex[^}]*flex-wrap:wrap/, 'la riga «Mostra altri» va a capo');
  assert.match(fix, /@media \(max-width:760px\)\{\s*\.food-row \.input\{min-height:44px\}/,
    'sul telefono i campi degli alimenti tornano da 44 px');
});

test('anteprima per ruolo: comunicazioni, analytics e salute mostrano dati invece di errori', function () {
  const preview = app.slice(app.indexOf('  function rolePreviewData(method, url) {'), app.indexOf('  var ROLE_PREVIEW;'));
  ['/api/comms', '/api/analytics', '/api/backup-status', '/api/health/summary'].forEach(function (route) {
    assert.ok(preview.includes("path === '" + route + "'"), 'manca ' + route + ' nell’anteprima per ruolo');
  });
  assert.match(preview, /adherenceCounts: \{ low: 0, medium: 1, high: 2 \}/, 'analytics dell’anteprima con la forma attesa');
  assert.match(preview, /metrics: \[\], panels: \[\], visits: \[\], injuries: \[\], summary: \{ latest: \{\}, alerts: \[\] \}/,
    'riepilogo salute dell’anteprima con la forma attesa');
});
