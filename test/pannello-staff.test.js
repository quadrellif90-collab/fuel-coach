'use strict';

/* Il pannello dello staff rifatto con la grafica sola: barra laterale scura
   con le voci del ruolo, elenchi, tabelle e riepiloghi con lo stesso aspetto,
   moduli e finestre della stessa forma. Nessuno stile scritto a mano nelle
   viste, ruoli ed esclusioni quelli provati. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const css = read('app.css');
const app = read('app.js');
const calendar = read('extras-calendar.js');
const governance = read('extras-governance.js');
const admin = read('extras-admin.js');
const invites = read('extras-invites.js');
const health = read('extras-health.js');
const product = read('extras-product.js');

function slice(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, 'manca la parte ' + from);
  return source.slice(start, end);
}

const MARK = '/* ===== Pannello dello staff ===== */';
const at = css.indexOf(MARK);
const lib = css.indexOf('/* ===== Libreria dei comandi ===== */');
const block = css.slice(at, lib);

test('il blocco CSS dello staff sta prima della libreria, usa i token e non scrive colori suoi', function () {
  assert.ok(at > css.indexOf('/* ===== Schede dell’atleta: Salute, Ricette, Messaggi, Profilo ===== */'), 'il blocco sta dopo le schede dell’atleta');
  assert.ok(at < lib, 'il blocco sta prima della libreria dei comandi');
  assert.ok(block.length > 2000, 'manca il blocco del pannello dello staff');
  assert.doesNotMatch(block, /#[0-9a-f]{3,6}/i, 'il pannello dello staff scrive colori fissi');
  assert.doesNotMatch(block, /linear-gradient\(/, 'il pannello dello staff usa un gradiente');
  assert.match(block, /\.side\{[^}]*background:var\(--panel\)[^}]*color:var\(--panel-ink\)/, 'la barra laterale non è scura');
  assert.match(block, /\.side \.nav button\{[^}]*min-height:44px/, 'le voci della barra laterale sotto 44 px');
  assert.match(block, /\.side \.nav button\.on\{[^}]*box-shadow:inset 3px 0 0 var\(--panel-accent\)/, 'la voce attiva non è dell’accento del pannello');
  assert.match(block, /\.workspace-metric\{[^}]*background:var\(--glass\)/, 'i riepiloghi non usano la superficie comune');
  assert.match(block, /\.workspace-metric:first-child\{[^}]*background:var\(--glass\)/, 'il primo riepilogo ha ancora un riquadro suo');
  assert.match(block, /\.workspace-toolbar\{[^}]*flex-wrap:wrap/, 'la barra degli strumenti non va a capo');
  assert.match(block, /\.review-queue-item\{[^}]*min-height:44px/, 'le voci della revisione sotto 44 px');
  assert.match(block, /\.admin-section\{[^}]*border:0[^}]*background:transparent/, 'le sezioni di amministrazione hanno ancora riquadri propri');
  assert.match(block, /\.admin-form\{[^}]*repeat\(auto-fit,minmax\(min\(100%,220px\),1fr\)\)/, 'i moduli non stanno nella griglia comune');
  assert.match(block, /\.admin-check\{[^}]*min-height:44px/, 'le caselle sotto 44 px');
  assert.match(block, /\.cal-form-actions \.btn\{[^}]*min-height:44px/, 'i comandi delle finestre del calendario sotto 44 px');
  assert.match(block, /@media \(max-width:560px\)\{[\s\S]*?\.calendar-heading-actions \.btn,\.calendar-filters \.btn,\.cal-form-actions \.btn\{flex:1 1 100%\}/);
});

test('banco di lavoro, revisione e inbox usano la grafica sola: niente stili a mano', function () {
  const overview = slice(app, '  function workspaceOverview(', '  /* ===================== vista: elenco atleti');
  const dashboard = slice(app, '  function renderDashboard()', '  function workspaceMetric(');
  const review = slice(app, '  function reviewPlan(person, item, label)', '  function transitionNutritionReview(');
  const inbox = slice(app, '  function renderInbox()', '  /* ===================== letteratura scientifica');
  const profile = slice(app, "      case 'myProfile':", "      case 'moreMenu':");
  [['riepilogo atleta', overview], ['elenco atleti', dashboard], ['revisione', review], ['inbox', inbox], ['profilo', profile]].forEach(function (pair) {
    assert.doesNotMatch(pair[1], /style="/, pair[0] + ' scrive ancora stili a mano');
  });
  assert.match(app, /function renderNav\(\)/);
  assert.match(overview, /<h4>Sessione di oggi<\/h4>/);
  assert.match(overview, /<h4>Motivazione<\/h4>/);
  assert.match(overview, /class="workspace-intake"/);
  assert.doesNotMatch(overview, /workspace-energy-ring/, 'il riepilogo disegna ancora un cerchio suo');
  assert.match(dashboard, /data-act="x-invite-new">Invita atleta</);
  assert.match(dashboard, /data-act="newAthlete">Crea senza accesso</);
  assert.match(dashboard, /aria-label="Riepilogo atleti"/);
  assert.match(dashboard, /class="ath-card"/);
  assert.match(dashboard, /data-load="/);
  assert.match(inbox, /data-inbox-open="/);
  assert.match(inbox, /data-inbox-read="/);
  assert.match(inbox, /aria-label="Riepilogo inbox"/);
  assert.match(inbox, /data-act="inboxAll"/);
  assert.match(inbox, /data-act="inboxPending"/);
  assert.match(review, /id="revisionScheme"/);
  assert.match(review, /id="revisionNote"/);
  assert.match(review, /id="review-board-title"/);
  assert.match(review, /review-meals/);
  assert.match(app, /window\.FCCalendar\.occurrencesIn\(S\.calendar && S\.calendar\.events, today, today/);
});

test('amministrazione: elenchi e moduli della stessa forma, senza stili a mano', function () {
  const adminSlice = slice(app, '  function renderAdmin()', '  /* ===================== avvio ===================== */');
  const backup = slice(app, '  function backupAgeHtml(', '  function showTemporaryPassword(');
  [['amministrazione', adminSlice], ['backup', backup]].forEach(function (pair) {
    assert.doesNotMatch(pair[1], /style="/, pair[0] + ' scrive ancora stili a mano');
  });
  assert.match(adminSlice, /Amministrazione del sito/);
  assert.match(adminSlice, /aria-label="Sezioni di amministrazione"/);
  assert.match(adminSlice, /data-admin-tab="/);
  assert.match(adminSlice, /FCGovernance\.staffPane\(\)/);
  assert.match(adminSlice, /FCAdmin\.pane\(\)/);
  assert.match(adminSlice, /id="setSeparation"/);
  assert.match(adminSlice, /data-act="adminCheckCopy"/);
  assert.match(adminSlice, /data-act="adminRestore"/);
  assert.match(adminSlice, /data-act="adminExport"/);
  assert.match(adminSlice, /data-act="adminSaveSettings"/);
  assert.match(adminSlice, /class="admin-form"/);
  assert.match(adminSlice, /class="list-row admin-row"/);
  assert.match(adminSlice, /class="admin-stack"/);
  assert.match(backup, /Backup dei dati/);
  assert.match(backup, /id="bkText"/);
  assert.match(backup, /id="bkCopy"/);
  assert.match(backup, /id="bkApply"/);
});

test('accessi staff, sistema e inviti: righe e moduli comuni, senza stili a mano', function () {
  const staffBlock = slice(governance, '  function staffHostHtml()', '  /* ---------------- report e adattamento');
  const staffForms = slice(governance, '  function annotationsCard(', '  /* ---------------- azioni');
  [['accessi staff', staffBlock], ['modelli e note', staffForms], ['sistema', admin], ['inviti', invites]].forEach(function (pair) {
    assert.doesNotMatch(pair[1], /style="/, pair[0] + ' scrive ancora stili a mano');
  });
  assert.match(staffBlock, /id="govStaffName"/);
  assert.match(staffBlock, /id="govStaffRole"/);
  assert.match(staffBlock, /data-gov="staff-create"/);
  assert.match(staffBlock, /data-gov="staff-role"/);
  assert.match(staffBlock, /id="govStaffHost"/);
  assert.match(staffBlock, /data-gov="drill-run"/);
  assert.match(staffBlock, /id="govDrillHost"/);
  assert.match(staffBlock, /id="setReminderEnabled"/);
  assert.match(staffBlock, /id="setReminderHour"/);
  assert.match(staffBlock, /id="setReminderWeight"/);
  assert.match(staffBlock, /class="list-row staff-row"/);
  assert.match(staffBlock, /class="staff-fieldset"/);
  assert.match(staffForms, /id="govTplName"/);
  assert.match(staffForms, /data-gov="annot-save"/);
  assert.match(admin, /function statusCard/);
  assert.match(admin, /function quotasCard/);
  assert.match(admin, /function repairsCard/);
  assert.match(admin, /data-admin-system="quota-preview"/);
  assert.match(admin, /data-admin-system="repair"/);
  assert.match(admin, /data-admin-system="reload"/);
  assert.match(admin, /data-admin-repair/);
  assert.match(invites, /id="xInviteName"/);
  assert.match(invites, /id="xInviteEmail"/);
  assert.match(invites, /Genera il link/);
  assert.match(invites, /Link pronto/);
  assert.match(invites, /id="xInviteCopy"/);
});

test('i colori del sito e la coda delle priorità usano la grafica sola', function () {
  const themePanel = slice(health, '    panel: function (theme, defaults) {', '  window.FCThemeAdmin.save');
  assert.doesNotMatch(themePanel, /style="/, 'i colori del sito scrivono ancora stili a mano');
  assert.match(themePanel, /<h2>Colori del sito<\/h2>/);
  assert.match(themePanel, /data-palette-key="' \+ row\[0/);
  assert.match(themePanel, /data-palette-hex="' \+ row\[0/);
  assert.match(themePanel, /class="swatch theme-swatch-accent"/);
  const attention = slice(product, ' function attention(state)', ' function raceModal(');
  assert.doesNotMatch(attention, /style="/, 'la coda delle priorità scrive ancora stili a mano');
  assert.match(attention, /Chi richiede attenzione oggi/);
  assert.match(attention, /data-product-open/);
  assert.match(attention, /class="row wrap inbox-tools"/);
});

test('calendario condiviso: stessi comandi, nessuno stile a mano', function () {
  const parts = [
    ['barra', slice(calendar, '  function toolbar(periodTitle) {', '  /* Cosa manca a una seduta')],
    ['mese', slice(calendar, '  function monthView() {', '  function listView() {')],
    ['elenco', slice(calendar, '  function listView() {', '  /* Libreria delle sedute')],
    ['strumenti', slice(calendar, '  function blockPreview() {', '  function integratedWeek() {')],
    ['evento', slice(calendar, '  function eventForm(occ) {', '  function openEvent(id) {')],
    ['sposta', slice(calendar, '  function moveEvent(element) {', '  function applyMove(id) {')],
    ['prossimi impegni', slice(calendar, '  function athleteUpcoming(athlete) {', '  window.FCCalendarView = {')]
  ];
  parts.forEach(function (pair) {
    assert.doesNotMatch(pair[1], /style="/, 'il calendario (' + pair[0] + ') scrive ancora stili a mano');
  });
  assert.doesNotMatch(slice(calendar, '  function chip(occ) {', '  /* Fabbisogno del giorno scelto'), /typeColor|border-left-color/, 'i chip hanno ancora un colore per tipo');
  assert.match(calendar, /class="cal-macros" aria-hidden="true"/);
  assert.match(calendar, /cal-macro cal-macro-/);
  assert.match(calendar, /data-cal-move-save="/);
  assert.match(calendar, /id="calTitle"/);
  assert.match(calendar, /data-cal-save="/);
  assert.match(calendar, /occ\.skipped \? '<small>saltata<\/small>'/);
  assert.match(calendar, /'<span class="chip">Saltata<\/span>'/);
  assert.match(calendar, /class="calendar-filters"/);
  assert.match(calendar, /class="cal-form-grid"/);
  assert.match(calendar, /class="calendar-legend"/);
  assert.match(calendar, /class="calendar-actions"/);
  const integrated = slice(calendar, '  function integratedWeek() {', '  function render(host) {');
  assert.match(integrated, /FC\.model\.macroTargets\(person, day\.target\)/);
  assert.match(integrated, /Allenamenti' \+ \(trainingMin > 0/);
});
