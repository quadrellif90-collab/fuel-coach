/* Regression guards per il restyling 4.8.0.
   Sono controlli sul testo dei sorgenti: economici, e impediscono che una
   modifica futura tolga i requisiti di accessibilità e di feedback.
   Run: node --test test/ui.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const html = read('index.html') + read('app.css');
const app = read('app.js');

test('le aree di tocco principali sono almeno 44px', function () {
  const rules = {
    '.btn.sm': /\.btn\.sm\{min-height:44px/,
    '.tab-mini': /\.tab-mini\{[^}]*min-height:44px/,
    '.chan-pill': /\.chan-pill\{[^}]*min-height:44px/,
    '.iconbtn': /\.iconbtn\{[^}]*width:44px;height:44px/,
    '.pick-item': /\.pick-item\{[^}]*min-height:44px/,
    '.nav button': /\.nav button\{[^}]*min-height:44px/,
    '.input': /\.input\{[^}]*min-height:44px/
  };
  Object.keys(rules).forEach((name) => {
    assert.match(html, rules[name], name + ' è sotto la soglia di 44px');
  });
});

test('la griglia compatta degli alimenti è un’eccezione documentata', function () {
  assert.match(html, /\/\* shortcut: la griglia degli alimenti resta compatta/, 'l’eccezione va spiegata');
  assert.match(html, /\.food-row \.input\{min-height:34px\}/, 'senza ripiego i campi crescono su 221 righe');
});

test('il fuoco non usa un verde estraneo alla tavolozza', function () {
  assert.doesNotMatch(html, /html\[data-theme="dark"\] \.input:focus\{box-shadow:0 0 0 3px rgba\(93,219,159/,
    'il colore del focus deve seguire i tre colori configurabili');
  assert.match(html, /\.input:focus\{outline:none;border-color:var\(--accent\);background:var\(--card\);box-shadow:0 0 0 3px var\(--accent-soft\)\}/);
});

test('il movimento ha un’unica curva e rispetta reduced-motion', function () {
  assert.match(html, /--ease:cubic-bezier\(\.2,\.7,\.2,1\)/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)\{/);
  assert.match(html, /scroll-behavior:auto!important/);
});

test('il salvataggio comunica lo stato con il puntino che pulsa', function () {
  assert.match(app, /el\.className = 'sync' \+ \(v === 'errore' \? ' err' : ''\) \+ \(v === 'busy' \? ' busy' : ''\)/);
  assert.match(html, /\.sync\.busy::before\{animation:syncPulse/);
});

test('toast e finestre sono annunciati e raggiungibili da tastiera', function () {
  assert.match(html, /id="toasts" role="status" aria-live="polite"/);
  assert.match(html, /id="modalBox" role="dialog" aria-modal="true"/);
  assert.match(app, /el\.setAttribute\('role', bad \? 'alert' : 'status'\)/);
  assert.match(app, /e\.key === 'Escape' && modal && modal\.classList\.contains\('on'\) && !TERMS_GATE/);
});

test('l’apertura di una finestra sposta il fuoco e la chiusura lo restituisce', function () {
  assert.match(app, /var MODAL_RETURN = null;/);
  assert.match(app, /MODAL_RETURN = document\.activeElement;/);
  assert.match(app, /\(first \|\| box\)\.focus\(\)/);
  assert.match(app, /if \(MODAL_RETURN && MODAL_RETURN\.isConnected\) MODAL_RETURN\.focus\(\);/);
});

test('il consenso resta non chiudibile', function () {
  assert.match(app, /if \(TERMS_GATE\) return;\s*closeModal\(\);/);
});

test('il login ha campi essenziali e il controllo password è accessibile', function () {
  assert.match(html, /<h1 class="login-title" id="loginTitle">Accedi<\/h1>/);
  assert.match(html, /id="loginUser"[^>]*autofocus required/);
  assert.match(html, /id="loginPass"[^>]*enterkeyhint="go" required/);
  assert.match(html, /id="loginShow"[^>]*aria-pressed="false"/);
  assert.match(app, /showBtn\.setAttribute\('aria-pressed', hidden \? 'true' : 'false'\)/);
});

test('il setup password indica il contesto e guida la correzione degli errori', function () {
  assert.match(html, /id="setupPass1"[^>]*required[^>]*aria-describedby="setupHint setupErr"/);
  assert.match(html, /id="setupPass2"[^>]*required[^>]*aria-describedby="setupHint setupErr"/);
  assert.match(html, /id="setupErr" role="alert"/);
  assert.match(html, /id="setupShow1"[^>]*aria-pressed="false"/);
  assert.match(app, /title\.textContent = 'Imposta la password'/);
  assert.match(app, /if \(second\) \{ second\.focus\(\); if \(second\.select\) second\.select\(\); \}/);
  assert.match(app, /setupSubmit\.disabled = true; setupSubmit\.textContent = 'Salvataggio…'/);
});

test('F-075: i campi password si chiamano solo «Password», non col comando «Mostra»', function () {
  /* Il nome accessibile viene da `aria-labelledby`, che prevale sul `<label>`
     che avvolge campo e comando: senza, il lettore di schermo dice «Password
     Mostra» e, dopo il tocco, «Password Nascondi». */
  assert.match(html, /<span id="loginPassLabel">Password<\/span>/);
  assert.match(html, /id="loginPass"[^>]*aria-labelledby="loginPassLabel"/);
  assert.match(html, /<span id="setupPass1Label">Nuova password<\/span>/);
  assert.match(html, /id="setupPass1"[^>]*aria-labelledby="setupPass1Label"/);
  assert.match(html, /<span id="setupPass2Label">Ripeti la password<\/span>/);
  assert.match(html, /id="setupPass2"[^>]*aria-labelledby="setupPass2Label"/);
  /* Il comando conserva il proprio nome e lo stato premuto. */
  assert.match(html, /id="loginShow"[^>]*aria-label="Mostra la password" aria-pressed="false"/);
  assert.match(html, /id="setupShow1"[^>]*aria-label="Mostra la password" aria-pressed="false"/);
  assert.match(html, /id="setupShow2"[^>]*aria-label="Mostra la password" aria-pressed="false"/);
  assert.match(app, /showBtn\.setAttribute\('aria-label', hidden \? 'Nascondi la password' : 'Mostra la password'\)/);
  assert.match(app, /showBtn\.setAttribute\('aria-pressed', hidden \? 'true' : 'false'\)/);
});

test('il codice di verifica è progressivo e il login guida al campo quando serve', function () {
  assert.match(html, /<details id="loginVerification" class="login-verification">/);
  assert.match(html, /<summary>Hai un codice di verifica\?<\/summary>/);
  assert.match(html, /id="loginOtp"[^>]*aria-describedby="loginOtpHint"/);
  assert.match(app, /verification\.open = true;/);
  assert.match(app, /submitBtn\.disabled = true; submitBtn\.textContent = 'Accesso in corso…'/);
  assert.match(app, /submitBtn\.disabled = false; submitBtn\.textContent = submitLabel/);
});


test('dopo l’accesso il consenso prende il posto del modulo, non lo copre', function () {
  assert.match(html, /id="view-consenso"/, 'manca la schermata del consenso');
  assert.match(html, /id="consentExit"/, 'serve un’uscita senza accettare');
  assert.match(app, /if \(s\.termsAccepted === false\) \{ consentGate\(\); return; \}/,
    'il consenso deve passare dalla sua schermata');
  /* Prima si spengono le viste, poi si apre la finestra: è questo che toglie
     il modulo di accesso da sotto il consenso. */
  assert.match(app, /function consentGate\(\)[\s\S]{0,400}classList\.remove\('on'\)[\s\S]{0,400}show\('consenso'\)[\s\S]{0,700}termsGate\(\)/,
    'la schermata di accesso deve sparire prima della finestra');
  assert.match(app, /'login', 'consenso', 'atleti'/, 'la schermata del consenso va spenta da render()');
  assert.match(app, /id="termsExit"/, 'la finestra del consenso deve offrire l’uscita');
});

test('le schede e le griglie si adattano a desktop e tablet', function () {
  assert.match(html, /@media \(min-width:1000px\)\{ \.tabs\{flex-wrap:wrap;overflow-x:visible\} \}/,
    'su desktop le schede devono andare a capo, non scorrere di nascosto');
  assert.match(html, /@media \(max-width:1000px\)\{ \.g3,\.g4\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\} \}/,
    'sul tablet tre e quattro colonne sono troppo strette');
  assert.match(html, /@media \(max-width:760px\)\{ \.g2,\.g3,\.g4\{grid-template-columns:1fr\} \}/,
    'sotto 760px resta una colonna sola');
});


test('il modulo di accesso resta allineato anche su schermo largo', function () {
  /* «Mostra» deve stare nella riga del campo: la regola dei sottotitoli
     (.field>span) la mandava a capo e sembrava testo semplice. */
  assert.match(html, /\.field>span\.row\{display:flex/, 'il pulsante «Mostra» va tenuto nella riga del campo');
  assert.match(html, /\.btn\.block\{display:flex;width:100%\}/, 'un pulsante a tutta larghezza non deve coprire il campo successivo');
  /* Il codice e l’errore restano prima dell’azione principale. */
  assert.ok(html.indexOf('id="loginOtp"') < html.indexOf('id="loginErr"'), 'l’errore segue il campo del codice');
  assert.ok(html.indexOf('id="loginErr"') < html.indexOf('id="loginSubmit"'), 'l’errore deve stare prima dell’azione di accesso');
  assert.match(app, /var pass = \$\('#loginPass'\);[\s\S]{0,140}pass\.select\(\)/, 'dopo un rifiuto il cursore torna nella password');
});


test('Utenti, Sessioni e Registro sono righe, non tabelle larghe', function () {
  /* Sul telefono le tabelle da cinque a sette colonne uscivano dalla scheda:
     «ULTIMO ACCESSO», «Esci» e le colonne di Registro non si vedevano e la
     data si spezzava a metà. Le tre schermate ora usano una riga per voce. */
  assert.ok(!app.includes('<th>Ultimo accesso</th><th>Sessioni</th>'), 'la tabella Utenti è ancora larga');
  assert.ok(!app.includes('<th>Dispositivo</th><th></th>'), 'la tabella Sessioni è ancora larga');
  assert.ok(!app.includes('<th>Oggetto</th><th>Indirizzo</th>'), 'la tabella Registro è ancora larga');
});

test('le barre che scorrono si vedono anche nella scheda atleta e nella settimana', function () {
  /* La scheda atleta ha dieci schede e la settimana sette giorni: non entrano in
     una riga, quindi scorrono — ma senza barra visibile le voci oltre il bordo
     sembravano perse. */
  assert.match(html, /#view-atleta \.tabs\{[^}]*scrollbar-width:thin/, 'la barra delle schede atleta non si vede');
  assert.match(html, /#view-atleta \.tabs::-webkit-scrollbar\{height:6px\}/, 'manca la barra visibile per le schede atleta');
  assert.match(html, /#view-atleta \.tabs::-webkit-scrollbar-thumb\{background:var\(--line-strong\)/, 'manca il pollice della barra');
  assert.match(html, /\.week::-webkit-scrollbar\{height:6px\}/, 'manca la barra visibile per la settimana');
});

test('Integrità: «0 errori» non è rosso', function () {
  /* Il rosso arriva solo se il conteggio è sopra zero: «0 errori» in rosso si
     leggeva come un allarme. */
  assert.ok(!app.includes("'<span class=\"badge bad\">' + esc(s.error || 0) + ' errori</span>'"),
    'il badge degli errori è ancora rosso a zero');
  assert.match(app, /Number\(s\.error\) > 0/, 'manca la condizione sul conteggio');
  assert.match(app, /Number\(s\.warn\) > 0/, 'manca la condizione sugli avvisi');
});

test('le tabelle larghe si scorrono invece di sembrare tagliate', function () {
  /* Le tabelle dell’amministrazione hanno fino a sette colonne: senza una barra
     visibile le colonne oltre il bordo sembravano perse, e la data si spezzava
     a metà («07/12/26,» / «19:45»). */
  assert.match(html, /\.table-wrap\{-webkit-overflow-scrolling:touch;scrollbar-width:thin/,
    'lo scorrimento orizzontale delle tabelle non si vede');
  assert.match(html, /\.table-wrap::-webkit-scrollbar\{height:6px\}/, 'manca la barra orizzontale visibile');
  assert.match(html, /\.table th,\.table td:first-child,\.table td:last-child\{white-space:nowrap\}/,
    'la data e la colonna delle azioni non devono andare a capo');
});

test('una vista non parte invisibile: l’ingresso non nasconde il contenuto', function () {
  /* Fino alla 4.44.66 l'ingresso partiva da opacità 0: se l'animazione non
     avanzava (scheda in secondo piano, animazioni ferme) ogni schermata restava
     trasparente e l'app sembrava vuota. Ora l'ingresso sposta soltanto. */
  const keyframes = /@keyframes viewIn\{([^}]*)\}[^}]*\}/.exec(html);
  assert.ok(keyframes, 'manca l’animazione d’ingresso della vista');
  assert.doesNotMatch(keyframes[1], /opacity/, 'l’ingresso non deve cambiare l’opacità');
  assert.match(keyframes[1], /translateY/, 'l’ingresso resta un piccolo spostamento');
});


test('la scheda attiva si annuncia, non solo si colora', function () {
  /* Lo stato attivo era solo il colore della scheda: un lettore di schermo
     leggeva undici pulsanti uguali. `aria-current` dice quale è quello scelto.
     Il conteggio si legge sulla forma condizionale, non sulla riga intera: una
     riga che cambia di poco romperebbe la prova senza cambiare il difetto. */
  const marked = app.match(/aria-current="page"/g) || [];
  assert.ok(marked.length >= 4, 'schede e navigazione senza stato annunciato: ' + marked.length);
  const conditional = app.match(/\? ' aria-current="page"' : ''/g) || [];
  assert.ok(conditional.length >= 4, 'lo stato deve stare solo sulla voce attiva, non su tutte: ' + conditional.length);
  ['data-nav', 'data-tab', 'data-admin-tab'].forEach(function (attribute) {
    const list = new RegExp(attribute + '="', 'g');
    assert.ok((app.match(list) || []).length > 0, 'manca ' + attribute);
  });
});



test('F-033: senza il modulo Ricette il fallback non offre una modifica inesistente', function () {
  const host = {};
  const context = {
    $: () => host,
    S: { recipes: [{ id: 'qa', name: 'Ricetta QA' }] },
    esc: String,
    can: () => true
  };
  const start = app.indexOf('  function renderRicette()');
  const end = app.indexOf('  /* ===================== vista: analytics', start);
  require('node:vm').runInNewContext(app.slice(start, end) + '\nrenderRicette();', context);
  assert.match(host.innerHTML, /Ricetta QA/);
  assert.match(host.innerHTML, /data-recipe-del="qa"/);
  assert.doesNotMatch(host.innerHTML, />Modifica<|data-recipe-edit/);
  assert.match(host.innerHTML, /Ricarica la pagina per modificare le ricette/);
});

test('F-032: le schede admin e le connessioni usano i dispatcher attivi', function () {
  assert.match(app, /adminLoad\(adminTabEl\.getAttribute\('data-admin-tab'\)\)/);
  assert.match(read('extras-connections.js'), /syncNow\(syncBtn\.getAttribute\('data-conn-sync'\)/);
  assert.doesNotMatch(app, /case '(adminTab|connectGarmin|connectWahoo|connectTrainingPeaks|disconnectIntegration|garminInfo|tpInfo)'/);
});



test('F-034: il modale confina Tab e non lascia raggiungere la pagina dietro', function () {
  const modalStart = app.indexOf('  function openModal(html, label)');
  const modalEnd = app.indexOf('  function confirmDialog', modalStart);
  const modalCode = app.slice(modalStart, modalEnd);
  const chrome = app.slice(app.indexOf('  function bindChrome()'), app.indexOf('    var form =', app.indexOf('  function bindChrome()')));
  assert.match(modalCode, /MODAL_RETURN = document\.activeElement;/);
  assert.match(modalCode, /box\.setAttribute\('aria-labelledby', title\.id\)/);
  assert.match(chrome, /e\.key !== 'Tab'/);
  assert.match(chrome, /\[data-close\]/);
  assert.match(chrome, /modalBox\.contains\(document\.activeElement\)/);
  assert.match(chrome, /modalBox\.querySelectorAll\('a\[href\],button:not\(\[disabled\]\),input:not\(\[type="hidden"\]\):not\(\[disabled\]\),select,textarea,\[tabindex\]:not\(\[tabindex="-1"\]\)'\)/);
});

test('F-035: il menu profilo dichiara lo stato, sposta il fuoco e si chiude con Escape', function () {
  const extras = read('extras.js');
  const menu = extras.slice(extras.indexOf('  function openProfileMenu(trigger)'), extras.indexOf('  function onInput(e)'));
  assert.match(extras, /data-x-profile="1" aria-controls="profileMenu" aria-expanded="false"/);
  assert.match(menu, /profileOpener = trigger/);
  assert.match(menu, /trigger\.setAttribute\('aria-expanded', 'true'\)/);
  assert.match(menu, /first\.focus\(\)/);
  assert.match(menu, /trigger\.setAttribute\('aria-expanded', 'false'\)/);
  assert.match(menu, /trigger\.focus\(\)/);
  assert.match(extras, /if \(event\.key === 'Escape' && menu && menu\.classList\.contains\('on'\)\) \{\s*event\.preventDefault\(\); closePopover\(true\); return; \}/);
});

test('F-037: Connessioni non conserva rami per controlli mai generati', function () {
  const conn = read('extras-connections.js');
  assert.doesNotMatch(conn, /data-conn-(nutrition|slack)/);
  assert.doesNotMatch(conn, /nutritionProvider|nutritionAppId|nutritionAppKey|slackWebhook/);
  assert.doesNotMatch(conn, /var nutrition = providers\.filter|var messaging = providers\.filter/);
});



test('⌘K: comando rapido — scorciatoia, modale accessibile e voci con gestore', function () {
  assert.match(app, /function openQuickSearch\(\)/);
  assert.match(app, /e\.key === 'k' && \(e\.metaKey \|\| e\.ctrlKey\)/);
  assert.match(app, /ROLE && S && !TERMS_GATE/);
  assert.match(app, /id="quickSearchInput"[^>]*role="combobox" aria-expanded="true" aria-controls="quickSearchList" aria-activedescendant=/);
  assert.match(app, /id="quickSearchList" class="quick-list" role="listbox" aria-label="Risultati"/);
  assert.match(app, /role="option" id="quick-opt-/);
  assert.match(app, /quickSearchGo\(\)/);
  assert.match(app, /function quickSearchGo\(\)/);
  assert.doesNotMatch(app, /data-act="quickSearchGo"/);
  assert.match(html, /\.quick-hit\.on\{/);
});



test('F-044: login essenziale — niente tema duplicato, rigo legale e nota di routine', function () {
  assert.doesNotMatch(html, /id="themeBtn"/, 'il pulsante tema di testa è duplicato dalla barra laterale');
  assert.doesNotMatch(html, /id="themeBtnSide"|data-act="chooseTheme"/, 'il comando «Temi» è tolto: la tavolozza è una sola');
  const loginForm = html.split('id="loginForm"')[1].split('</form>')[0];
  assert.doesNotMatch(loginForm, /© 2026 Francesco Quadrelli/, 'il rigo legale non sta nel modulo di accesso');
  const infoFn = app.slice(app.indexOf('  function loginInfo()'), app.indexOf('  function showSetup()'));
  assert.doesNotMatch(infoFn, /Utente coach:/, 'niente nota informativa di routine quando tutto va bene');
  assert.doesNotMatch(infoFn, /password attiva\. Accedi per cambiarla/, 'niente consiglio di routine nel modulo');
  assert.match(infoFn, /schemaMissing/, 'il guasto tabella mancante resta segnalato');
  assert.match(infoFn, /canWrite/, 'l’archivio non pronto resta segnalato');
  assert.match(infoFn, /needsSetup/, 'il setup senza coach resta segnalato');
  assert.match(infoFn, /adminClaimAvailable/, 'l’azione di configurazione admin resta quando serve');
});



test('striscia Oggi: stato del giorno in una riga, con azioni esistenti', function () {
  const extras = read('extras.js');
  assert.match(extras, /today-strip/);
  assert.doesNotMatch(extras, /today-strip-kcal/);
  assert.match(extras, /kcal assunte/);
  assert.match(extras, /today-strip-checkin/);
  assert.match(extras, /data-x-hydration="250"/);
  assert.match(html, /\.today-strip\{/);
  assert.doesNotMatch(html, /\.today-strip-kcal/);
});



test('Inbox unica: messaggi, check-in e richieste del coach in una coda sola', function () {
  assert.match(app, /function renderInbox\(\)/);
  assert.match(app, /planRequests/);
  assert.match(app, /Richiesta sul piano/);
  assert.match(app, /da rispondere/);
  assert.match(app, /data-inbox-open=/);
  assert.match(app, /data-inbox-read=/);
  assert.match(html, /\.inbox-item\.unread\{/);
});



test('Diario rapido: ripeti l’ultimo pasto con un tocco, prima della ricerca', function () {
  const product = read('extras-product.js');
  assert.match(product, /Ripeti l['’]ultimo/);
  assert.match(product, /quick-add|repeat/);
  assert.match(product, /quickGrams|quickFood/);
  assert.match(html, /\.quick-repeat\{/);
});



test('Scheda atleta a colonne: su desktop le tab sono una colonna, non una striscia', function () {
  assert.match(app, /athlete-cols/);
  assert.match(app, /athlete-cols-nav/);
  assert.match(html, /\.athlete-cols\{/);
  /* La colonna si applica sulla larghezza della vista, non della finestra: con
     lo zoom al 200% la finestra resta larga e la vista no (F-047). */
  assert.match(html, /#view-atleta\{container-type:inline-size\}/);
  assert.match(html, /@container \(min-width:1000px\)\{[^}]*\.athlete-cols\{[^}]*grid-template-columns/);
  assert.match(html, /\.athlete-cols-nav button\.on\{[^}]*border-left:3px solid var\(--accent\)/);
});



test('La mia gara: una schermata sola, conto alla rovescia e approvazione del coach', function () {
  const extras = read('extras.js');
  const product = read('extras-product.js');
  assert.match(extras, /\{ id: 'gara', label: 'Gara'/);
  assert.match(extras, /view\.tab === 'gara'[^\n]*race\(a, false\)/);
  assert.match(app, /\['gara', 'Gara'\]/);
  assert.match(app, /UI\.tab === 'gara'[^\n]*race\(a, true\)/);
  /* I numeri vengono dalle righe del piano: nessuna stima inventata. */
  assert.match(product, /function raceMetrics\(r\)/);
  assert.match(product, /carbPerHour:hours>0\?Math\.round\(carbs\/hours\):null/);
  assert.match(product, /giorni al via/);
  assert.match(product, /Approvato dal coach/);
  assert.match(product, /race-approve/);
  /* La home dell'atleta annuncia la gara solo se è davanti. */
  assert.match(product, /if\(!pick\|\|!pick\.upcoming\)return ''/);
  assert.match(extras, /FCProductView\.raceBanner\(a\)/);
  /* Con la gara davanti la barra in basso ha una voce in più: sei colonne. */
  assert.match(extras, /primary\.indexOf\('gara'\) >= 0 \? ' race-week'/);
  assert.match(html, /\.athlete-nav\.race-week\{grid-template-columns:repeat\(6/);
  assert.match(html, /\.race-count b\{/);
  assert.match(html, /\.race-banner\{/);
});



test('l’accesso sta in una colonna sola e non ha più la versione desktop', function () {
  const theme = require('../theme.js');
  const extras = read('extras.js');
  const themeSrc = read('theme.js');
  /* Spariscono il comando «Passa alla versione desktop» e il viewport fissato
     a 1180 px: la pagina sta in una colonna sola da 320 px fino al computer. */
  assert.equal(theme.DESKTOP_WIDTH, undefined);
  assert.equal(theme.decideLayout, undefined);
  assert.equal(theme.layoutChoice, undefined);
  assert.equal(theme.applyLayout, undefined);
  assert.equal(theme.setLayout, undefined);
  assert.equal(theme.isDesktop, undefined);
  [themeSrc, html, app, extras].forEach(function (source, index) {
    const name = ['theme.js', 'index.html + app.css', 'app.js', 'extras.js'][index];
    assert.doesNotMatch(source, /data-layout(?![\w-])/, name + ': resta data-layout');
    assert.doesNotMatch(source, /toggleLayout/, name + ': resta il comando della versione desktop');
  });
  [themeSrc, html, app].forEach(function (source, index) {
    const name = ['theme.js', 'index.html + app.css', 'app.js'][index];
    assert.doesNotMatch(source, /1180/, name + ': resta il viewport a 1180 px');
  });
  assert.doesNotMatch(html, /Passa alla versione (desktop|mobile)/, 'resta il comando della versione desktop');
  assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">/,
    'il viewport torna quello del telefono a ogni larghezza');
  assert.match(html, /\.login-wrap\{[^}]*width:100%;[^}]*max-width:/, 'la card di accesso resta una colonna sola');
  assert.match(html, /\.login-wrap\{[^}]*padding:clamp\(/, 'la card di accesso si adatta alla larghezza');
  assert.match(html, /@media \(max-width:380px\)\{\n  \.login-wrap\{padding:20px 16px\}/, 'manca il ripiego sotto i 380 px');
  /* Titolo, modulo, errori e nomi accessibili restano quelli provati: il campo
     «Password» si chiama solo «Password», l’errore è role="alert" e il fuoco va
     al primo campo. */
  assert.match(html, /id="loginPass" type="password"[\s\S]*?aria-labelledby="loginPassLabel"/);
  assert.match(html, /id="loginErr" role="alert"/);
  assert.match(html, /id="setupErr" role="alert"/);
  assert.match(html, /id="loginUser"[^>]*autofocus/);
});

test('accesso, codice di verifica, passkey e prima password hanno la grafica sola', function () {
  /* Codice di verifica: un riquadro chiuso della stessa forma delle altre
     superfici, con il titolo provato e il bersaglio da 44 px. */
  assert.match(html, /\.login-verification\{[^}]*border:1px solid var\(--glass-line\)[^}]*border-radius:var\(--r-sm\)/);
  assert.match(html, /\.login-verification summary\{[^}]*min-height:44px/);
  assert.match(html, /\.login-verification summary:focus-visible\{outline:2px solid var\(--accent\)/);
  /* Passkey e prima password: nascosti all’avvio (li accende app.js), con lo
     stesso modulo e gli stessi nomi accessibili. */
  assert.match(html, /\.login-passkey-btn\{[^}]*display:none/);
  assert.match(html, /\.login-passkey-note\{[^}]*display:none/);
  assert.match(html, /\.login-setup-form\{display:none\}/);
  assert.match(html, /\.login-wrap \.err:not\(:empty\)\{[^}]*border:1px solid var\(--danger\)/);
  assert.match(html, /\.login-password-row\{[^}]*gap:8px[^}]*min-width:0/);
  assert.doesNotMatch(html, /\.login-toggle-row/, 'resta lo spazio del comando sparito');
  assert.match(app, /passkeyBtn\.style\.display = 'flex'/, 'il pulsante della passkey resta nascosto dal foglio');
  assert.match(app, /if \(title\) title\.textContent = 'Imposta la password'/);
  assert.match(app, /if \(el\) el\.focus\(\)/, 'il fuoco va al primo campo della prima password');
});

test('F-058: un aggiornamento in secondo piano aspetta la fine della pressione', function () {
  /* Fra pointerdown e pointerup la vista non si rifà: il pulsante premuto
     resta al suo posto e il clic arriva. Su WebKit il nodo spariva e il clic
     finiva su un nodo staccato, che non arrivava a document. */
  assert.match(app, /var PRESSING = false;\n  var PRESS_TOKEN = 0;\n  var PRESS_DRAW = false;/);
  assert.match(app, /document\.addEventListener\('pointerdown', function \(\) \{ PRESSING = true; PRESS_TOKEN \+= 1; \}, true\);/);
  assert.match(app, /document\.addEventListener\('pointerup', releasePress, true\);/);
  assert.match(app, /document\.addEventListener\('pointercancel', releasePress, true\);/);
  assert.match(app, /if \(PRESSING\) \{ PRESS_DRAW = true; return; \}/);
  assert.match(app, /PRESS_DRAW = false;\s*\n\s*render\(\);/);
});

test('UIX-06: Console offre la dimensione del testo, ricordata per dispositivo', function () {
  const theme = read('theme.js');
  /* Tre misure (normale, grande, molto grande); la scelta vive in `fc_font`,
     si applica alla radice e «normale» non tocca il foglio. */
  assert.match(theme, /var FONT_KEY = 'fc_font';/);
  assert.match(theme, /var FONT_SIZES = \{ normale: '', grande: '112\.5%', molto: '125%' \};/);
  assert.match(theme, /data-font-preference/);
  assert.match(theme, /function fontPicker\(\)/);
  assert.match(theme, /function applyFont\(value, remember\)/);
  assert.match(theme, /document\.documentElement\.style\.fontSize = FONT_SIZES\[id\];/);
  assert.match(theme, /applyFont: applyFont/);
  assert.match(app, /window\.FCTheme\.fontPicker \? window\.FCTheme\.fontPicker\(\)/);
});

test('UIX-02: Agenda mostra le barre dei macronutrienti nella griglia', function () {
  const calendar = read('extras-calendar.js');
  const css = read('app.css');
  /* Ogni giorno con uno schema porta tre barre (carboidrati, proteine, grassi)
     rapportate ai valori del fabbisogno: la stessa regola di Oggi. */
  assert.match(calendar, /class="cal-macros" aria-hidden="true"/);
  assert.match(calendar, /cal-macro cal-macro-/);
  assert.match(calendar, /FC\.model\.macroTargets\(person, day\.target\)/);
  assert.match(calendar, /day\.tot\.c, goals\.c/);
  /* Durata della seduta nel chip e carico settimanale nella riga
     Allenamenti (mockup Calendario integrato); senza eventi nessun totale. */
  assert.match(calendar, /function durText\(m\)/);
  assert.match(calendar, /cal-dur/);
  assert.match(calendar, /var trainingMin = calendar\.reduce/);
  assert.match(calendar, /Allenamenti' \+ \(trainingMin > 0/);
  /* Le occorrenze portano durata e carico: senza, né la griglia né il
     «Sessione di oggi» di Scrivania possono mostrarli. */
  assert.match(read('calendar.js'), /minutes: Number\(event\.minutes\) \|\| 0,\n          load: String\(event\.load \|\| ''\),/);
  assert.match(css, /\.cal-chip \.cal-dur \{ display: block; color: var\(--muted\); \}/);
  assert.match(css, /\.integrated-week th \.cal-dur \{ color: var\(--muted\); font-weight: 400; \}/);
  assert.match(css, /\.cal-macros \{ display: grid; gap: 2px; margin: \.2rem 0; \}/);
  assert.match(css, /\.cal-macro::before \{ content: ""; position: absolute; inset: 0 auto 0 0; width: calc\(var\(--pct, 0\) \* 1%\); background: var\(--accent\); \}/);
});

test('UIX-01: Scrivania mostra la sessione di oggi e la motivazione quando sono registrate', function () {
  const css = read('app.css');
  const overview = app.slice(app.indexOf('  function workspaceOverview('), app.indexOf('  /* ===================== vista: elenco atleti'));
  /* Nel riepilogo laterale di Scrivania: la seduta del giorno dal calendario,
     il prima e dopo della revisione, e il motivo dell’ultima versione del piano
     (solo quando registrati, mai inventati). */
  assert.match(overview, /<h4>Sessione di oggi<\/h4>/);
  assert.match(overview, /desk-session/);
  assert.match(overview, /window\.FCCalendar\.occurrencesIn\(S\.calendar && S\.calendar\.events, today, today/);
  assert.match(overview, /<h4>Motivazione<\/h4>/);
  assert.match(overview, /desk-reason/);
  assert.match(overview, /var history = person\.planHistory \|\| \[\];/);
  assert.match(css, /\.desk-session, \.desk-reason \{ border-top: 1px solid var\(--line\); padding-block-start: \.45rem; \}/);
});

test('UIX-03: Performance mostra la nutrizione in allenamento dalla prova registrata', function () {
  const extras = read('extras.js');
  const css = read('app.css');
  const summary = extras.slice(extras.indexOf('  function plannedDaySummary('), extras.indexOf('  function guidedDay('));
  /* I carboidrati della seduta vengono dalla prova registrata (g/h × ore):
     senza prova la sezione non compare. */
  assert.match(summary, /during-nutrition/);
  assert.match(summary, /Nutrizione in allenamento/);
  assert.match(summary, /a\.fuelTrials/);
  assert.match(summary, /Math\.round\(Number\(fuel\.carbsPerHour\) \* session\.minutes \/ 60\)/);
  assert.match(summary, /prova registrata/);
  assert.match(css, /\.during-nutrition \{ display: grid; gap: \.15rem; margin: \.5rem 0; padding: \.7rem \.8rem; border: 1px solid var\(--line\); border-radius: \.65rem; background: var\(--card\); \}/);
});

test('UIX-04: le revisioni mostrano l’icona del pasto accanto al nome', function () {
  const css = read('app.css');
  /* La riga del confronto porta l’icona del pasto davanti al nome; il pasto
     fuori elenco resta senza icona. */
  assert.match(app, /function mealKind\(name\)/);
  assert.match(app, /function mealIcon\(name\)/);
  assert.match(app, /review-meal-icon/);
  assert.match(app, /return '<tr><th scope="row">' \+ mealIcon\(meal\.name\) \+ esc\(meal\.name\) \+ '<\/th>' \+ cells\(macros\) \+ '<\/tr>';/);
  assert.match(css, /\.review-meals \.review-meal-icon \{ width: 16px; height: 16px; margin-inline-end: \.35rem; vertical-align: -3px; \}/);
});

test('UIX-05: Endurance mostra il conto alla rovescia e le fasi della gara', function () {
  const product = read('extras-product.js');
  const css = read('app.css');
  /* L’ora si legge nel fuso del prodotto, come le date; senza ora di
     partenza o fuori dal giorno della gara non si inventa il conto alla rovescia. */
  assert.match(product, /timeZone:'Europe\/Rome'/);
  assert.match(product, /function refillCountdown\(r\)/);
  assert.match(product, /function racePhases\(r\)/);
  assert.match(product, /race-next-timer/);
  assert.match(product, /race-phases" aria-label="Fasi della gara"/);
  assert.match(product, /hero\+racePhases\(r\)\+refillCountdown\(r\)\+checklist/);
  assert.match(css, /\.race-phases \{ display: flex; flex-wrap: wrap; gap: \.4rem 1\.1rem; list-style: none; margin: \.3rem 0 \.6rem; padding: 0; color: var\(--muted\); font-size: \.88rem; \}/);
  assert.match(css, /\.race-next-timer \{ margin: 0 0 \.6rem; font-size: \.92rem; \}/);
});
