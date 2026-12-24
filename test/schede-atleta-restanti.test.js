'use strict';

/* Le schede Salute, Ricette, Messaggi e Profilo rifatte con la grafica sola:
   un solo elenco salute per misure, esami e visite, ricette con ricerca e
   ingredienti in righe, thread e avvisi che vanno a capo, profilo con canali,
   Telegram, calendario e consenso. Nessuna tabella e nessuno stile scritto a
   mano nelle viste; la barra delle schede resta da 44 px. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const extras = read('extras.js');
const clinic = read('extras-clinic.js');
const recipes = read('extras-recipes.js');
const channels = read('extras-channels.js');
const css = read('app.css');

const MARK = '/* ===== Schede dell’atleta: Salute, Ricette, Messaggi, Profilo ===== */';
const at = css.indexOf(MARK);
const lib = css.indexOf('/* ===== Libreria dei comandi ===== */');
const block = css.slice(at, lib);

function slice(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, 'manca la parte ' + from);
  return source.slice(start, end);
}

test('Salute: misure, esami e visite in un elenco solo, senza tabelle né stili a mano', function () {
  assert.match(clinic, /function healthHistoryCard\(a, data\)/);
  assert.match(clinic, /<h2>Elenco salute<\/h2>/);
  assert.match(clinic, /Misure, esami e visite in un elenco solo/);
  assert.match(slice(clinic, 'function parametriSection(', '/* ---------------- esami'), /healthHistoryCard\(a, data\)/);
  assert.doesNotMatch(clinic, /<table\b/, 'la scheda Salute usa ancora tabelle');
  assert.doesNotMatch(clinic, /\sstyle="/, 'la scheda Salute scrive ancora stili a mano');
  ['data-clinic-tab', 'data-clinic-metric-save', 'data-clinic-panel-save', 'data-clinic-visit-save', 'data-clinic-injury-save'].forEach(function (attr) {
    assert.ok(clinic.includes(attr), 'manca ' + attr);
  });
  assert.match(clinic, /flagChip\(row\.flag\)/, 'l’esito dell’esame resta visibile');
  assert.match(clinic, /H\.mergeSeries\(clinical, checkins\)/, 'il grafico unisce ancora misure e check-in');
});

test('Ricette: ricerca, ingredienti in righe e azioni senza stili propri', function () {
  const pane = slice(recipes, 'function athletePane(a)', 'function logRecipe(');
  const card = slice(recipes, 'function recipeCard(', '/* ---------------- vista atleta');
  assert.match(pane, /class="recipe-pane"/);
  assert.match(pane, /<span>Cerca per nome o ingrediente<\/span>/);
  assert.match(pane, /<input class="input" id="xRecipeFilter" type="search"/);
  assert.match(pane, /id="xRecipeList"/);
  assert.doesNotMatch(pane, /\sstyle="/, 'la scheda Ricette scrive ancora stili a mano');
  assert.match(card, /class="recipe-ingredients"/);
  assert.match(card, /class="recipe-ingredient"/);
  assert.match(card, /ingredientName\(ing\)/);
  assert.match(card, /data-act="x-recipe-log"/);
  assert.doesNotMatch(card, /\sstyle="/, 'la scheda della ricetta scrive ancora stili a mano');
});

test('Messaggi e Profilo: thread, avvisi, canali, Telegram, calendario e consenso', function () {
  const pane = slice(channels, 'function athletePane(a)', 'function notesAboutNotifications(');
  const notes = slice(channels, 'function notesAboutNotifications(', 'function settingsCard(');
  const settings = slice(channels, 'function settingsCard(', 'function loadStatus(');
  const profile = slice(extras, 'function tabProfilo(a)', 'function telegramCard(');
  assert.match(pane, /class="card messages-card" data-msg-card="1"/);
  assert.match(pane, /composer\(a\.id, 'atleta'\)/);
  assert.doesNotMatch(pane, /data-act="x-channels"|data-act="x-notify-settings"/, 'comandi doppi in testa ai messaggi');
  assert.doesNotMatch(pane, /\sstyle="/, 'la scheda Messaggi scrive ancora stili a mano');
  assert.match(notes, /<div class="list-row">/, 'le righe degli avvisi restano list-row');
  assert.match(notes, /data-notif-unread="1"/);
  assert.match(notes, /class="notif-open" data-notif-open=/);
  assert.doesNotMatch(notes, /\sstyle="/, 'gli avvisi scrivono ancora stili a mano');
  assert.match(settings, /<h2>Canali e notifiche<\/h2>/);
  assert.match(settings, /data-act="x-channels"/);
  assert.match(settings, /data-act="x-notify-settings"/);
  assert.doesNotMatch(settings, /\sstyle="/, 'i canali scrivono ancora stili a mano');
  assert.match(profile, /window\.FCMessages \? window\.FCMessages\.settingsCard\(a\) : ''/);
  assert.match(profile, /telegramCard\(a\)/);
  assert.match(profile, /calendarFeedCard\(\)/);
  assert.match(profile, /healthConsentCard\(a\)/);
  assert.match(profile, /hydrationReminderCard\(a\) \+/);
  assert.match(profile, /data-x-logout="1"/);
  assert.doesNotMatch(profile, /\sstyle="/, 'il Profilo scrive ancora stili a mano');
  assert.doesNotMatch(profile, /data-x-channels|data-x-notify-settings/, 'i comandi dei canali stanno in un posto solo');
  assert.match(extras, /function calendarFeedCard\(\)[\s\S]*data-x-ics-token="1"/);
});

test('il blocco CSS delle quattro schede sta prima della libreria, usa i token e va a capo', function () {
  assert.ok(at > css.indexOf('/* ===== Schede dell’atleta: Piano, Diario, Allenamenti ===== */'), 'il blocco sta dopo le altre schede dell’atleta');
  assert.ok(at < lib, 'il blocco sta prima della libreria dei comandi');
  assert.ok(block.length > 500, 'manca il blocco delle quattro schede');
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}/i, 'le quattro schede scrivono colori fissi');
  assert.doesNotMatch(block, /linear-gradient\(/, 'le quattro schede usano un gradiente');
  assert.match(block, /\.health-row\{[^}]*flex-wrap:wrap/);
  assert.match(block, /\.recipe-ingredient\{[^}]*flex-wrap:wrap/);
  assert.match(block, /\.msg-composer\{[^}]*flex-wrap:wrap/);
  assert.match(block, /\.profile-actions\{[^}]*flex-wrap:wrap/);
  assert.match(block, /\.profile-actions \.btn\{[^}]*min-height:44px/);
  assert.match(block, /\.msg-composer \.btn\{[^}]*min-height:44px/);
  assert.match(block, /\.athlete-nav button\{min-height:44px\}/);
  assert.match(block, /@media \(max-width:560px\)\{[\s\S]*?\.msg-composer \.btn\{flex:1 1 100%\}/);
  assert.match(block, /@media \(max-width:380px\)\{[\s\S]*?\.health-kpis,\.prefs-grid\{grid-template-columns:minmax\(0,1fr\)\}/);
});
