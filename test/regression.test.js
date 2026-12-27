/* Regression guards per i bug corretti nella 3.0.1.
   Sono controlli sul testo dei sorgenti: economici, e impediscono che una
   modifica futura reintroduca gli stessi difetti.
   Run: node --test test/regression.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('app.js definisce today() e todayStr()', function () {
  const app = read('app.js');
  assert.match(app, /function todayStr\s*\(/, 'manca function todayStr()');
  assert.match(app, /function today\s*\(/, 'manca function today(): il diario alimentare e l\'idratazione lo chiamano');
});

test('le date "di oggi" non usano toISOString nel client', function () {
  const app = read('app.js');
  const lines = app.split('\n');
  const offenders = lines.filter((line) => {
    if (line.indexOf('toISOString().slice(0, 10)') < 0) return false;
    /* l'unico uso accettabile è il ripiego dentro dateStr */
    return !/return date\.toISOString\(\)\.slice\(0, 10\);/.test(line.trim());
  });
  assert.deepStrictEqual(offenders, [], 'date UTC fuori da dateStr(): ' + offenders.join(' | '));
});

test('server.js conserva diario e idratazione scritti dagli atleti', function () {
  const server = read('server.js');
  assert.match(server, /a\.foodLog = Array\.isArray\(p\.foodLog\)/, 'il salvataggio del coach perderebbe il diario alimentare');
  assert.match(server, /a\.hydration = Array\.isArray\(p\.hydration\)/, 'il salvataggio del coach perderebbe l\'idratazione');
});

test('server.js conserva i token delle integrazioni rimossi dalla risposta', function () {
  const server = read('server.js');
  assert.match(server, /\/\^sealed\/i\.test\(field\) \|\| \/token\|secret\|hash\|key\|password\/i\.test\(field\)/,
    'la risposta deve filtrare token, segreti e chiavi');
  assert.match(server, /a\.integrations = p\.integrations/, 'le integrazioni restano quelle del server al salvataggio');
});

test('lo stato completo del coach include ricette e piani gara', function () {
  const server = read('server.js');
  assert.match(server, /recipes: state\.recipes \|\| \[\]/, 'le ricette non arriverebbero al coach dopo un ricaricamento');
  assert.match(server, /if \(Array\.isArray\(incoming\.recipes\)\) state\.recipes = incoming\.recipes;/, 'il salvataggio deve accettare le ricette');
});

test('il service worker non serve l\'app dalla cache prima della rete', function () {
  const sw = read('sw.js');
  assert.match(sw, /function networkFirst/, 'manca la strategia network-first');
  assert.match(sw, /request\.mode === 'navigate'/, 'la navigazione deve passare dalla rete');
  assert.doesNotMatch(sw, /caches\.match\(event\.request\)\.then\(function \(cached\) \{\s*return cached \|\| fetch/, 'la vecchia strategia cache-first è tornata');
});

test('la cache del service worker è versionata come package.json', function () {
  const version = JSON.parse(read('package.json')).version;
  const sw = read('sw.js');
  const match = sw.match(/CACHE_NAME = '([^']+)'/);
  assert.ok(match, 'CACHE_NAME assente');
  assert.ok(match[1].indexOf(version) >= 0, 'CACHE_NAME (' + match[1] + ') deve contenere la versione ' + version);
  const server = read('server.js');
  assert.ok(server.indexOf("'" + version + "'") >= 0, 'server.js deve dichiarare la versione ' + version + ' come ripiego');
});

test('il backup GitHub cifra lo stato prima di caricarlo come artefatto', function () {
  const workflow = read('.github/workflows/backup.yml');
  const artifact = read('scripts/backup-artifact.js');
  assert.doesNotMatch(workflow, /git push/, 'il backup non deve committare lo stato su un branch');
  assert.doesNotMatch(workflow, /git commit/, 'il backup non deve committare lo stato');
  assert.match(artifact, /aes-256-gcm/, 'lo stato deve essere cifrato con AES-256-GCM');
  assert.match(workflow, /SUPABASE_BACKUP_PASSPHRASE/, 'serve una chiave di cifratura dedicata');
  assert.match(workflow, /backup-artifact\.js encrypt/, 'la cifratura passa dallo script verificato');
  assert.match(workflow, /backup-artifact\.js decrypt/, 'la decifratura verifica l’artefatto');
  assert.match(workflow, /sha256sum -c/, 'l’artefatto scaricato deve essere verificato');
  assert.match(workflow, /backup\.json\.enc/, 'solo il file cifrato può essere conservato');
  assert.match(workflow, /retention-days: 30/, 'la conservazione è di trenta giorni');
  assert.match(workflow, /schedule:/, 'il backup cifrato parte da solo ogni giorno');
});

test('ogni risposta porta gli header di sicurezza, HSTS compreso', function () {
  const server = read('server.js');
  ['Content-Security-Policy', 'X-Content-Type-Options', 'X-Frame-Options',
   'Referrer-Policy', 'Permissions-Policy', 'X-Robots-Tag', 'Strict-Transport-Security'
  ].forEach(function (header) {
    assert.ok(server.indexOf("'" + header + "'") >= 0, 'manca ' + header);
  });
  assert.match(server, /applySecurityHeaders\(res\);/, 'gli header devono essere applicati a ogni richiesta');
});

test('la CSP non ammette script inline, e nessuno script sta dentro l’HTML', function () {
  /* Con `script-src 'unsafe-inline'` la CSP non proteggeva dall'XSS: qualunque
     testo iniettato poteva eseguire codice. Il tema si applicava con uno script
     inline in `index.html`; ora lo fa `theme.js`, che è servito da `/theme.js`. */
  const server = read('server.js');
  const csp = /'Content-Security-Policy':\s*"([\s\S]*?)"\s*\+?\s*"([\s\S]*?)"/.exec(server);
  assert.ok(csp, 'la CSP non si legge');
  const policy = (csp[1] + csp[2]).replace(/\s+/g, ' ');
  assert.match(policy, /script-src 'self';/, 'script-src deve restare su \'self\'');
  assert.doesNotMatch(policy, /script-src[^;]*'unsafe-inline'/, 'script-src non deve ammettere script inline');
  const html = read('index.html');
  assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)[^>]*>/, 'index.html contiene uno script inline');
  assert.match(read('theme.js'), /root\.FCTheme\.boot\(\);/, 'il tema non si applica più da solo nel browser');
});

test('ogni rotta /api/admin/ richiede il ruolo admin', function () {
  const server = read('server.js');
  assert.match(server, /pathname\.indexOf\('\/api\/admin\/'\) === 0 && !access\.isAdmin\(sess\.role\)/,
    'le rotte di amministrazione devono essere protette prima di ogni endpoint');
  const guardIndex = server.indexOf("pathname.indexOf('/api/admin/') === 0 && !access.isAdmin(sess.role)");
  const firstAdminEndpoint = server.indexOf("pathname === '/api/admin/overview'");
  assert.ok(guardIndex >= 0 && guardIndex < firstAdminEndpoint, 'il controllo deve precedere il primo endpoint');
});

test('le credenziali iniziali non sono pubbliche né prevedibili', function () {
  const server = read('server.js');
  assert.doesNotMatch(server, /coach2026/);
  assert.match(server, /COACH_PASSWORD \|\| crypto.randomBytes\(24\)/);
  /* Dal 4.44.41 l'ambiente non risuscita un accesso eliminato: il nome finisce
     in `removedStaffUsers` e `ensureCoachPass` lo legge. Senza, eliminare il
     coach condiviso veniva annullato al primo riavvio. */
  assert.match(server, /removedStaffUsers/, 'manca il segno dell’accesso eliminato');
  assert.match(server, /function coachSeededAllowed\(\)/, 'manca la guardia sul collaudo');
  const info = server.slice(server.indexOf("if (pathname === '/api/login-info'"), server.indexOf("if (pathname === '/api/login-info'") + 4000);
  assert.doesNotMatch(info, /initialPassword:|INITIAL_COACH_PASSWORD/);
  assert.doesNotMatch(read('app.js'), /i\.initialPassword|password iniziale del coach:/);
});

test('admin-claim applica il blocco per tentativi di password falliti', function () {
  const server = read('server.js');
  const route = server.slice(server.indexOf("if (pathname === '/api/admin-claim'"), server.indexOf("if (pathname === '/api/logout'"));
  assert.match(route, /loginBlockedFor\(req\)/, 'la rotta admin-claim deve verificare il rate limit login');
  assert.match(route, /noteLoginFailure\(req\)/, 'la password coach errata deve incrementare il contatore');
});

test('il rate limiting non si fida di X-Forwarded-For controllabile dal client', function () {
  const server = read('server.js');
  const ipHelper = server.slice(server.indexOf('function clientIp(req)'), server.indexOf('function loginBlockedFor(req)'));
  assert.match(ipHelper, /process\.env\.RENDER === 'true'/, 'il proxy header va usato solo su Render');
  assert.match(ipHelper, /cf-connecting-ip/, 'su Render va letto l\'IP inserito dal proxy');
  assert.doesNotMatch(ipHelper, /x-forwarded-for/i, 'X-Forwarded-For non deve influenzare i limiti');
});

test('Strava OAuth lega lo state monouso alla stessa sessione atleta', function () {
  const server = read('server.js');
  assert.match(server, /stravaOAuthStates\.set\(oauthState/, 'il nonce deve essere conservato lato server');
  assert.match(server, /stravaOAuthStates\.delete\(oauthStateValue\)/, 'il nonce deve essere monouso');
  assert.match(server, /callbackSessionId !== pendingOAuth\.sessionId/, 'il callback deve tornare alla stessa sessione');
  assert.match(server, /storeStravaTokens\(integration, refreshed\.accessToken, refreshed\.refreshToken \|\| refreshToken\)/, 'il refresh token ruotato deve essere conservato');
});

test('il ripristino dei dati dimostrativi richiede la conferma RESET', function () {
  const server = read('server.js');
  assert.match(server, /access\.can\(sess\.role, 'data:reset'\)/, 'solo admin può ripristinare i dati');
  assert.match(server, /!== 'RESET'/, 'serve la conferma esplicita');
});

test('la password dell\'amministratore non viene mai restituita dalle API', function () {
  const server = read('server.js');
  /* Una condizione che **legge** `adminPass` non è una fuga: distinguere le due
     cose serve, o il controllo segnala anche `if (!sess && state.adminPass)`, che
     non manda niente. Qui si cerca `adminPass` **dentro** il corpo di una
     risposta, che è la fuga vera. */
  const leaks = server.split('\n').filter(function (line) {
    return /sendJson\([^;]*\badminPass\b/.test(line) ||
      /JSON\.stringify\(state\)[^;]*\badminPass\b/.test(line) ||
      /\badminPass\s*:/.test(line) && /sendJson|JSON\.stringify\(state\)/.test(line);
  });
  assert.deepStrictEqual(leaks, [], 'la password dell\'amministratore non deve uscire dal server');
});

test('il registro non conserva password', function () {
  const accessSrc = read('access.js');
  assert.match(accessSrc, /SENSITIVE_KEY/, 'il registro deve riconoscere le chiavi sensibili');
  const auditFn = accessSrc.slice(accessSrc.indexOf('function appendAudit'), accessSrc.indexOf('module.exports'));
  assert.doesNotMatch(auditFn, /password\s*:/i, 'il registro non deve copiare campi password');
});

test('il pannello di amministrazione esiste nel client e ha le sue rotte', function () {
  const app = read('app.js');
  const index = read('index.html');
  assert.match(index, /id="view-admin"/, 'manca la sezione del pannello');
  assert.match(app, /function renderAdmin\(\)/, 'manca il render del pannello');
  assert.match(app, /'\/api\/admin\/overview'/, 'manca la chiamata alla panoramica');
  assert.match(app, /data-admin-tab=/, 'le schede non devono collidere con data-tab della scheda atleta');
});

test('i comandi della pagina di accesso funzionano senza stato caricato', function () {
  const app = read('app.js');
  const onClick = app.slice(app.indexOf('function onClick(e)'), app.indexOf('function onClick(e)') + 900);
  assert.match(onClick, /earlyName === 'adminClaim'/, 'la configurazione admin deve funzionare prima del login');
  assert.match(onClick, /earlyName === 'setupPass'/, 'la creazione della password coach deve funzionare prima del login');
});

test('la configurazione iniziale dell\'amministratore è limitata e si chiude', function () {
  const server = read('server.js');
  assert.match(server, /function adminClaimAvailable\(\)/, 'manca il controllo di disponibilità');
  assert.match(server, /ADMIN_CLAIM_WINDOW_MS/, 'deve avere una finestra temporale');
  assert.match(server, /checkCoachPass\(String\(body\.coachPass/, 'deve richiedere la password del coach');
  assert.match(server, /ap\.setBy !== 'generated'/, 'deve chiudersi quando la password è già scelta');
  assert.match(server, /if \(ADMIN_PASSWORD_ENV\) return false;/, 'deve tacere quando la password è da ambiente');
});

test('l\'elenco sessioni non espone il token', function () {
  const server = read('server.js');
  assert.match(server, /function sessionLabel\(sid\)/, 'manca l\'etichetta non reversibile');
  const publicFn = server.slice(server.indexOf('function sessionPublic'), server.indexOf('function pruneExpiredSessions'));
  assert.doesNotMatch(publicFn, /sid\.slice\(/, 'l\'elenco non deve contenere parti del token');
  assert.match(publicFn, /sessionLabel\(sid\)/, 'deve usare solo l\'impronta');
});

test('il limitatore di frequenza riguarda solo le API', function () {
  const server = read('server.js');
  assert.match(server, /const isApi = pathname\.indexOf\('\/api\/'\) === 0;/, 'manca il riconoscimento delle API');
  assert.match(server, /isApi && rateLimited\(req\)/, 'i file statici non devono consumare la quota');
});


test('la protezione CSRF accetta il client dietro un proxy', function () {
  const server = read('server.js');
  const app = read('app.js');
  const fn = server.slice(server.indexOf('function checkCsrf(req)'), server.indexOf('/* ---------------- rate limiting generico'));
  assert.match(fn, /x-forwarded-host/, 'dietro un proxy va usato l\'host inoltrato, non solo Host');
  assert.match(fn, /x-requested-with/, 'il client deve poter segnalare le proprie richieste');
  assert.match(fn, /same-origin/, 'va accettato anche Sec-Fetch-Site: same-origin');
  assert.match(app, /X-Requested-With/, 'il client deve inviare l\'header sulle richieste che modificano lo stato');
});


test('il ripristino delle password rimane una tantum', function () {
  const server = read('server.js');
  assert.match(server, /function resetAllPasswordsOnce\(\)/, 'deve esistere il ripristino una tantum');
  assert.match(server, /state\.passwordsReset = PASSWORD_RESET_MARKER/, 'il ripristino non deve ripetersi a ogni avvio');
  assert.match(server, /sessions\.clear\(\)/, 'il ripristino deve chiudere le sessioni');
});


test('le date usano il fuso italiano e non quello del container', function () {
  const server = read('server.js');
  assert.match(server, /Europe\/Rome/, 'il fuso del prodotto deve essere Europe/Rome');
  const helper = server.slice(server.indexOf('function romeParts'), server.indexOf('function weekDayIndex'));
  assert.match(helper, /timeZone: PRODUCT_TIMEZONE/, 'Intl deve ricevere il fuso del prodotto');
  assert.doesNotMatch(helper, /toLocaleDateString\('sv-SE'\)\s*;/, 'niente date dal fuso del sistema');
});

test('la sonda di salute /healthz risponde prima dei file statici', function () {
  const server = read('server.js');
  const posHealth = server.indexOf("pathname === '/healthz'");
  /* La chiamata, non la definizione della funzione (che sta più sopra). */
  const posStatic = server.indexOf('serveStatic(req, res, pathname);');
  assert.ok(posHealth > 0, 'manca la rotta /healthz usata dal proxy');
  assert.ok(posStatic > 0 && posHealth < posStatic, '/healthz deve essere gestita prima del ripiego su index.html');
});


test('il client non rifiuta un archivio migrato dal server', function () {
  const app = read('app.js');
  /* Il difetto che ha bloccato l'accesso: un numero fisso nel client che
     rifiutava l'archivio già migrato dal server. */
  assert.match(app, /var SCHEMA_VERSION = 0;/, 'il client parte senza versione nota e la adotta dal server');
  assert.doesNotMatch(app, /var SCHEMA_VERSION = [1-9]\d*;/, 'la versione dello schema non può essere una costante del client');
  assert.match(app, /function adoptSchemaVersion/, 'il client deve allinearsi alla versione del server');
  assert.doesNotMatch(app, /richiede una versione più nuova dell’app/, 'il client non deve rifiutare l’archivio del server');
  assert.match(app, /adoptSchemaVersion\(i\.serverSchemaVersion\)/, 'la versione va presa da /api/login-info');
});

test('il server dichiara la versione dello schema su /api/login-info', function () {
  const server = read('server.js');
  assert.match(server, /serverSchemaVersion: CURRENT_SCHEMA_VERSION/, 'manca serverSchemaVersion per il client');
});


test('il menu "Altro" del coach non richiama se stesso', function () {
  const extras = read('extras.js');
  const html = read('index.html');
  const fn = extras.slice(extras.indexOf('function openProfileMenu'), extras.indexOf('function closePopover'));
  assert.doesNotMatch(fn, /\.click\(\)|createElement/, 'il menu dello staff non passa più da un clic sintetico');
  assert.match(html, /data-act="moreMenu" aria-haspopup="dialog">Menu<\/button>/);
});

test('il pannello delle credenziali non ricarica a ogni disegno', function () {
  const connections = read('extras-connections.js');
  const fn = connections.slice(connections.indexOf('function loadAdmin'), connections.indexOf('function statusPill'));
  assert.match(fn, /adminCache\.at && Date\.now\(\) - adminCache\.at < 30000/, 'manca la scadenza della cache: ciclo di richieste');
  assert.match(fn, /FC\.getRole\(\) === 'admin'/, 'la richiesta va fatta solo dall’amministratore');
});


test('nessuna vista chiama FC.render() come funzione: è un oggetto', function () {
  /* Il difetto che rendeva muti tutti i comandi del calendario, della clinica,
     delle comunicazioni e del radar: `FC.render` è un oggetto di viste, non la
     funzione di ridisegno (quella è `FC.util.render`). */
  const files = ['extras.js', 'extras-calendar.js', 'extras-clinic.js', 'extras-comms.js', 'extras-radar.js', 'extras-connections.js'];
  files.forEach(function (name) {
    const src = read(name);
    assert.doesNotMatch(src, /FC\.render\(\s*\)/, name + ' chiama FC.render() come funzione: usa FC.util.render()');
  });
});


test('nessuna vista passa FC.render come funzione di ridisegno', function () {
  /* Il test qui sopra copre solo la chiamata `FC.render()`. Restava scoperta la
     forma senza parentesi — `ensureLoad(..., FC.render)` nella clinica e
     `loadAdmin(FC.render)` nelle connessioni — che fallisce dentro il .then:
     la scheda resta su «Caricamento…» per sempre. La funzione di ridisegno è
     `FC.util.render`; `FC.render` è l'oggetto delle viste e si usa solo con
     una proprietà (`FC.render.weekStrip`). */
  const files = ['extras.js', 'extras-calendar.js', 'extras-clinic.js', 'extras-comms.js', 'extras-radar.js', 'extras-connections.js'];
  files.forEach(function (name) {
    const code = read(name).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    assert.doesNotMatch(code, /FC\.render\s*[,)]/, name + ' passa FC.render come funzione: usa FC.util.render');
  });
});


test('la Panoramica della clinica mostra il prossimo controllo medico', function () {
  /* Una visita con scadenza compariva solo nella scheda Visite: chi guardava
     la Panoramica non vedeva la scadenza. Il promemoria ora sta in entrambe. */
  const clinic = read('extras-clinic.js');
  const panorama = clinic.slice(clinic.indexOf('function parametriSection'), clinic.indexOf('/* ---------------- esami'));
  assert.match(panorama, /nextVisitRow\(data\)/, 'la Panoramica non richiama il promemoria della visita');
  const fn = clinic.slice(clinic.indexOf('function nextVisitRow'), clinic.indexOf('function metricTile'));
  assert.match(fn, /H\.upcomingVisits\(/, 'il promemoria deve leggere le visite con prossimo controllo');
  assert.match(fn, /v\.nextDue/, 'manca la data del prossimo controllo');
});


test('le frecce del mese non passano da toISOString', function () {
  /* Con new Date(anno, mese, 1).toISOString() il fuso del browser riportava
     al giorno prima: "avanti" non cambiava mese e "indietro" ne saltava due. */
  const app = read('extras-calendar.js');
  const fn = app.slice(app.indexOf('function shift(direction)'), app.indexOf('/* ---------------- eventi del calendario'));
  /* I commenti spiegano il difetto citandolo: si guarda solo il codice. */
  const code = fn.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(code, /toISOString\(\)/, 'il mese non va costruito passando dal fuso');
  assert.match(code, /view\.anchor = String\(y\)/, 'il primo del mese si compone come testo');
});


test('la licenza proprietaria c’è e viaggia con il Programma', function () {
  const license = read('LICENSE');
  assert.match(license, /LICENZA PROPRIETARIA — Fuel Coach/, 'manca l’intestazione della licenza');
  assert.match(license, /Francesco Quadrelli/, 'manca il titolare dei diritti');
  assert.match(license, /Tutti i diritti riservati/i, 'manca la riserva dei diritti');
  assert.match(license, /Nessuna licenza implicita/, 'manca la clausola contro le licenze implicite');
  assert.match(license, /opere derivate/, 'manca il divieto di opere derivate');
  assert.match(license, /addestrare modelli di intelligenza artificiale/, 'manca il divieto di addestrare modelli');
});

test('package.json dichiara la licenza e il titolare', function () {
  const pkg = JSON.parse(read('package.json'));
  assert.strictEqual(pkg.license, 'SEE LICENSE IN LICENSE');
  assert.strictEqual(pkg.private, true, 'il pacchetto non deve poter essere pubblicato per sbaglio');
  assert.match(pkg.author, /Quadrelli/);
  assert.match(pkg.copyright, /Tutti i diritti riservati/i);
});

test('il copyright esce con ogni risposta e la pagina lo mostra', function () {
  const server = read('server.js');
  assert.match(server, /'X-Copyright':/, 'manca l’intestazione X-Copyright');
  assert.match(server, /'X-License':/, 'manca l’intestazione X-License');
  /* La rotta è pubblica e vive in routes/public.js: il test la cerca lì. */
  assert.match(read('routes/public.js'), /path === '\/api\/license'/, 'manca la rotta pubblica della licenza');
  assert.match(server, /'\/LICENSE': \['LICENSE'/, 'i termini non sono serviti dal sito');

  const index = read('index.html');
  assert.match(index, /name="copyright"/, 'manca il meta copyright');
  assert.match(index, /© 2026 Francesco Quadrelli/, 'manca l’avviso visibile nella pagina');
  assert.match(index, /noindex, nofollow, noarchive/, 'la pagina non deve essere indicizzata');
  assert.doesNotMatch(index, /cdn\.jsdelivr|unpkg\.com|fonts\.googleapis/, 'nessuna risorsa esterna: il Programma non si distribuisce da terzi');
});


test('il backup passa dall’app e non dalla chiave di servizio', function () {
  const workflow = read('.github/workflows/backup.yml');
  assert.doesNotMatch(workflow, /SUPABASE_SERVICE_KEY/, 'la chiave di servizio non deve servire al backup');
  assert.match(workflow, /\/api\/ops\/backup/, 'il backup legge l’archivio dall’app');
  assert.match(workflow, /BACKUP_TOKEN/, 'serve una credenziale tecnica separata');
  assert.doesNotMatch(workflow, /ADMIN_PASSWORD/, 'il cambio password non interrompe i backup');

  const server = read('server.js');
  const route = server.indexOf("pathname === '/api/admin/backup'");
  assert.ok(route > 0, 'manca la rotta del backup');
  const guard = server.indexOf('access.isAdmin(sess.role)', route);
  assert.ok(guard > route && guard - route < 400, 'il backup deve essere riservato all’amministratore');
});


test('le condizioni si accettano al primo accesso e restano nel registro', function () {
  const server = read('server.js');
  assert.match(server, /const TERMS_VERSION = '/, 'manca la versione delle condizioni');
  assert.match(server, /function termsAcceptedFor/, 'manca il controllo dell’accettazione');
  assert.match(server, /function recordTermsAcceptance/, 'manca la registrazione dell’accettazione');
  assert.match(server, /termsAccepted: termsAcceptedFor\('atleta'/, 'la sessione deve dire se le condizioni sono accettate');
  assert.match(server, /pathname === '\/api\/terms\/accept'/, 'manca la rotta del consenso');
  assert.match(server, /body.accept !== true/, 'serve un consenso esplicito');
  assert.match(server, /terms.accept/, 'l’accettazione va nel registro');
  assert.match(server, /delete out.terms/, 'le accettazioni non viaggiano verso il browser');
  assert.match(server, /'\/PRIVACY.md': \['PRIVACY.md'/, 'l’informativa non è servita dal sito');

  const app = read('app.js');
  assert.match(app, /function termsGate/, 'manca la schermata di consenso');
  assert.match(app, /if \(s.termsAccepted === false\)/, 'la schermata deve precedere l’archivio');
  assert.match(app, /if \(TERMS_GATE\) return;/, 'la schermata non si deve chiudere senza accettare');
});

test('la sveglia esterna fa anche il lavoro periodico', function () {
  const server = read('server.js');
  /* Le rotte pubbliche stanno in routes/public.js: il ping sveglia il lavoro
     periodico tramite il contesto che il server passa alla rotta. */
  const publicRoutes = read('routes/public.js');
  const ping = publicRoutes.slice(publicRoutes.indexOf("path === '/api/ping'"), publicRoutes.indexOf("path === '/api/terms'"));
  assert.match(ping, /ctx\.wakeWork\(\)/, 'il ping deve fare partire il lavoro periodico');
  assert.match(server, /wakeWork: wakeScheduledWork/, 'il contesto deve esporre la sveglia');
  assert.match(server, /function wakeScheduledWork/, 'manca la funzione della sveglia');
  assert.match(server, /now - lastWorkAt < WAKE_MIN_INTERVAL_MS/, 'la sveglia non deve ripetere il giro a ogni ping');

  assert.match(server, /now - lastWorkAt < WAKE_MIN_INTERVAL_MS/, 'la sveglia non deve ripetere il giro a ogni ping');
});

test('i workflow si accendono solo dove deciso: CI su main e rami agent', function () {
  /* Il 16 dicembre 2026 il proprietario ha reso pubblico il repository e
     riacciinto i trigger: la CI gira a ogni push su `main` e sui rami
     `agent/**`. Prima i rifiuti di fatturazione mandavano un'email a ogni
     corsa (fino a dodici a push) e i file restavano solo avviabili a mano.
     Dal consolidamento Fase 1 solo backup e monitoraggio esterno hanno un
     orario: gli altri restano manuali. */
  const scheduled = ['backup.yml', 'monitor-external.yml'];
  const workflowDir = path.join(root, '.github/workflows');
  const workflows = fs.readdirSync(workflowDir).filter(function (name) { return /\.ya?ml$/.test(name); });
  assert.ok(workflows.length >= 5, 'i workflow restano nel repository');
  workflows.forEach(function (name) {
    const text = read('.github/workflows/' + name);
    const triggers = text.slice(0, text.indexOf('\njobs:'));
    assert.match(triggers, /workflow_dispatch:/, name + ': deve restare avviabile a mano');
    if (name === 'ci.yml') {
      assert.match(triggers, /^\s+push:/m, 'ci.yml: porta la CI a ogni push');
      assert.match(triggers, /- main/, 'ci.yml: il push scatta su main');
      assert.match(triggers, /- 'agent\/\*\*'/, 'ci.yml: il push scatta sui rami agent');
      assert.doesNotMatch(triggers, /^\s+schedule:/m, 'ci.yml: niente orari programmati');
    } else {
      assert.doesNotMatch(triggers, /^\s+push:/m, name + ': fuori dalla CI non parte a ogni push');
      if (scheduled.indexOf(name) >= 0) {
        assert.match(triggers, /^\s+schedule:/m, name + ': parte a un orario deciso');
      } else {
        assert.doesNotMatch(triggers, /^\s+schedule:/m, name + ': non parte a un orario');
      }
      assert.doesNotMatch(triggers, /^\s+pull_request:/m, name + ': non parte a ogni richiesta');
    }
  });
});

test('Dependabot non apre proposte mentre le Actions sono spente', function () {
  /* Una proposta di Dependabot fa partire la CI e ogni corsa rifiutata manda
     un'email: senza CI da tenere aggiornata, il file settimanale è solo rumore. */
  assert.equal(fs.existsSync(path.join(root, '.github/dependabot.yml')), false,
    'Dependabot aprirebbe una proposta a settimana e farebbe partire la CI');
});

test('la sveglia funziona anche senza CRON_SECRET', function () {
  const keepalive = read('.github/workflows/keepalive.yml');
  assert.match(keepalive, /if \[ -n "\$\{CRON_SECRET:-\}" \]/, 'deve scegliere fra cron e ping');
  assert.match(keepalive, /\/api\/ping/, 'senza segreto deve usare il ping pubblico');
  assert.doesNotMatch(keepalive, /::error::Configura CRON_SECRET/,
    'un segreto mancante non deve rendere rossa la sveglia ogni dieci minuti');
});

test('il salvataggio remoto aggiorna la data dell’archivio, con ripiego se la colonna manca', function () {
  const server = read('server.js');
  const save = server.slice(server.indexOf('function sbSave()'), server.indexOf('/* ---------------- password del coach'));
  assert.match(save, /row\.updated_at = new Date\(\)\.toISOString\(\)/, 'la colonna updated_at deve seguire i salvataggi');
  assert.match(save, /r\.status === 400\) r = await write\(false\)/, 'senza la colonna si deve riscrivere senza data');
});

test('il salvataggio per differenza è collegato al client e al server', function () {
  const server = read('server.js');
  assert.match(server, /require\('\.\/statepatch\.js'\)/, 'il server deve usare statepatch.js');
  assert.match(server, /body\.collections && typeof body\.collections === 'object'/, 'il server deve accettare il salvataggio per differenza');
  assert.match(server, /statePatchBook\.merge\(/, 'l’unione deve passare dal modulo');
  assert.match(server, /Array\.isArray\(body\.foods\)/, 'il formato intero deve restare accettato');

  const app = read('app.js');
  assert.match(app, /function buildPatch\(/, 'il client deve costruire il differenziale');
  assert.match(app, /function snapshotLoaded\(/, 'serve la fotografia dopo la lettura');
  assert.match(app, /FULL_SAVE = true;/, 'il ripristino di un backup deve sostituire tutto');
  assert.match(app, /d\.conflicts/, 'i conflitti vanno mostrati');
});

test('il ripristino si misura e rinfresca il differenziale', function () {
  const server = read('server.js');
  const route = server.slice(server.indexOf("pathname === '/api/admin/restore'"), server.indexOf("pathname === '/api/admin/export'"));
  assert.match(route, /restoreStartedAt/, 'il ripristino deve misurare il tempo');
  assert.match(route, /ms: Date\.now\(\) - restoreStartedAt/, 'il tempo va restituito');
  assert.match(route, /sbHistoryInsert\(internalSnapshotCopy\(state\), 'pre-ripristino'\)/, 'prima del ripristino si copia lo stato attuale minimizzato e sigillato');
  assert.match(route, /lastSnapshotAt = Date\.now\(\)/, 'la copia pre-ripristino aggiorna l\'ultima copia in Panoramica');
  assert.match(route, /restored\.settings = state\.settings/, 'impostazioni e password non tornano indietro');
  assert.match(route, /syncSessionsToState\(\)/, 'le sessioni aperte restano aperte');
  assert.match(server, /historyLabel = false/, 'lo storico ripiega senza etichetta quando la colonna manca (archivi vecchi)');
  assert.match(server, /HISTORY_LABEL_RETRY_MS/, 'il ripiego non è per sempre: dopo un 400 si riprova con l\'etichetta');
  assert.match(read('supabase/schema.sql'), /add column if not exists label text/, 'lo schema crea la colonna dell\'etichetta anche su archivi esistenti');

  const app = read('app.js');
  const restore = app.slice(app.indexOf("'/api/admin/restore'"), app.indexOf("'/api/reset'"));
  assert.match(restore, /snapshotLoaded\(\)/, 'dopo il ripristino va rifatta la fotografia del differenziale');
  assert.match(restore, /r\.ms/, 'il tempo del ripristino va mostrato');
  assert.match(restore, /schemes/, 'il messaggio di ripristino conta anche gli schemi');
  assert.match(app, /pre-ripristino/, 'la tabella delle copie mostra il tipo: automatica, manuale, pre-ripristino');
  assert.match(app, /Tipo di copia non disponibile/, 'senza colonna label il pannello spiega come attivarla invece di perdere l\'elenco');
});

test('l’email si configura dal pannello e la chiave resta cifrata', function () {
  const server = read('server.js');
  assert.match(server, /function emailEnv\(\)/, 'il server deve comporre l’ambiente email dalle impostazioni salvate');
  assert.match(server, /secretsBook\.seal\(key\)/, 'la chiave del fornitore va cifrata prima di salvarla');
  assert.match(server, /channels\.useEnvSource\(emailEnv\)/, 'i canali devono leggere la configurazione salvata');
  assert.match(server, /saved\.keySealed/, 'la chiave salvata prevale sull’ambiente');
  const route = server.slice(server.indexOf("pathname === '/api/email-config' && req.method === 'POST'"),
    server.indexOf("pathname === '/api/email-config/test'"));
  assert.match(route, /sess\.role !== 'admin'/, 'solo l’amministratore modifica le chiavi');
  assert.match(route, /mailer\.isEmail\(mailer\.splitFrom\(from\)\.email\)/, 'il mittente va validato');
  assert.match(server, /mailer\.mask\(savedKey\)|secretsBook\.mask\(savedKey\)/, 'la chiave non torna mai in chiaro: si mostra mascherata');

  const channels = require('../channels.js');
  assert.equal(typeof channels.useEnvSource, 'function', 'i canali devono accettare una sorgente di configurazione');
  channels.useEnvSource(function () {
    return { EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 'prova', EMAIL_FROM: 'ciao@esempio.it' };
  });
  assert.equal(channels.status().email.configured, true, 'le chiavi salvate attivano il canale email');
  assert.equal(channels.status().email.from, 'ciao@esempio.it', 'il mittente salvato arriva ai canali');
  channels.useEnvSource(null);

  const ui = read('extras-channels.js');
  assert.match(ui, /data-act="x-mail-save"/, 'il pannello deve poter salvare l’email');
  assert.match(ui, /id="mailKey"/, 'il pannello deve avere il campo della chiave API');
  assert.match(ui, /id="mailTestTo"/, 'serve un campo per l’email di prova');
});

test('l’email di prova verifica la chiave e invia senza esporla', function () {
  const server = read('server.js');
  const route = server.slice(server.indexOf("pathname === '/api/email-config/test'"),
    server.indexOf("pathname === '/api/send-email'"));
  assert.match(route, /mailer\.verify\(\{ config: cfg \}\)/, 'la prova deve interrogare il fornitore');
  assert.match(route, /mailer\.send\(/, 'la prova deve inviare davvero');
  assert.doesNotMatch(route, /key:\s*cfg\.key/, 'la chiave non deve tornare nella risposta');
});

test('la scheda Salute non si spegne se un riquadro fallisce', function () {
  const extras = read('extras.js');
  assert.match(extras, /function safeSection\(/, 'ogni riquadro della scheda Salute va protetto');
  const salute = extras.slice(extras.indexOf('function tabSalute('), extras.indexOf('function checkinCard('));
  assert.match(salute, /safeSection\('Check-in'/, 'anche il check-in passa dal riquadro protetto');
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /lastCheckin/, 'la Panoramica usa i check-in quando mancano le misurazioni');
  assert.match(clinic, /check-in del /, 'la provenienza del dato deve essere dichiarata');
});

test('il piano dell’atleta è un calendario del mese', function () {
  const extras = read('extras.js');
  assert.match(extras, /function planMonth\(/, 'il mese si disegna da una funzione dedicata');
  assert.match(extras, /data-x-pday=/, 'ogni giorno del mese è selezionabile');
  assert.match(extras, /data-x-pmonth=/, 'si naviga tra i mesi');
  const piano = extras.slice(extras.indexOf('function tabPiano('), extras.indexOf('function tabDiario('));
  assert.doesNotMatch(piano, /weekStrip/, 'il piano non si limita alla settimana tipo');
  assert.match(piano, /planMonth\(a\)/, 'il calendario del mese sta sopra il dettaglio del giorno');
});

test('l’andamento della salute usa i check-in quando mancano le misurazioni', function () {
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /function checkinPoints\(/, 'serve una serie costruita dai check-in');
  assert.match(clinic, /entry\.restingHr/, 'la FC a riposo del check-in si chiama restingHr');
  const chart = clinic.slice(clinic.indexOf('function metricChart('), clinic.indexOf('function fieldRow('));
  assert.match(chart, /H\.mergeSeries\(clinical, checkins\)/, 'bastano due punti uniti per disegnare');
  assert.match(chart, /source === 'check-in'/, 'la provenienza del dato va tracciata');
  assert.match(chart, /check-in/, 'la legenda deve dire che i valori vengono dai check-in');
  const section = clinic.slice(clinic.indexOf('function parametriSection('), clinic.indexOf('/* ---------------- esami'));
  assert.match(section, /metricChart\(metrics, a\)/, 'il grafico riceve l’atleta per leggere i check-in');
});

test('i punti dei check-in hanno la forma attesa dal grafico', function () {
  const H = require('../health.js');
  const day = (date) => Math.round(Date.parse(date + 'T00:00:00Z') / 86400000);
  assert.equal(H.isDate('2026-11-28'), true, 'isDate è disponibile al client');
  const points = [
    { x: day('2026-11-28'), y: 69.9, date: '2026-11-28' },
    { x: day('2026-11-30'), y: 69.2, date: '2026-11-30' }
  ].sort((p, q) => p.x - q.x);
  assert.equal(points.length, 2, 'due giorni distinti');
  assert.ok(points[1].x - points[0].x === 2, 'le date diventano giorni progressivi');
  const source = read('extras-clinic.js');
  assert.match(source, /Math\.round\(ms \/ 86400000\)/, 'le date vanno convertite in giorni come in health.js');
});

test('la serie mista unisce misurazioni cliniche e check-in senza duplicare le date', function () {
  const H = require('../health.js');
  const merged = H.mergeSeries(
    [{ x: H.dayNumber('2026-11-30'), y: 69.1, date: '2026-11-30' }],
    [{ x: H.dayNumber('2026-11-28'), y: 69.9, date: '2026-11-28' },
      { x: H.dayNumber('2026-11-30'), y: 69.2, date: '2026-11-30' }]
  );
  assert.equal(merged.length, 2, 'lo stesso giorno non si duplica');
  assert.deepEqual(merged.map(function (p) { return p.date; }), ['2026-11-28', '2026-11-30'], 'i punti sono ordinati per data');
  assert.equal(merged[1].y, 69.1, 'sulla stessa data vince la misurazione clinica');
  const onlyClinical = H.mergeSeries([{ x: 10, y: 70, date: '2026-01-10' }], []);
  assert.equal(onlyClinical.length, 1, 'con una sola misurazione il punto resta');
  assert.equal(H.mergeSeries([], []).length, 0, 'senza punti non si inventa nulla');
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /H\.mergeSeries\(clinical, checkins\)/, 'il grafico deve usare la serie unita');
  assert.match(clinic, /source === 'misto'/, 'la legenda deve dire che la serie è mista');
  assert.equal(merged[0].source, 'check-in', 'il punto del check-in si riconosce');
  assert.equal(merged[1].source, 'clinico', 'il punto clinico vince e resta riconoscibile');
});

test('i punti clinici e quelli dei check-in si disegnano in modo diverso', function () {
  const H = require('../health.js');
  const P = require('../physio.js');
  const merged = H.mergeSeries(
    [{ x: H.dayNumber('2026-11-29'), y: 70.1, date: '2026-11-29' }],
    [{ x: H.dayNumber('2026-11-28'), y: 69.9, date: '2026-11-28' },
      { x: H.dayNumber('2026-11-30'), y: 69.2, date: '2026-11-30' }]
  );
  const points = merged.map(function (p) {
    return { x: p.x, y: p.y, date: p.date, hollow: p.source === 'check-in', title: p.date + ' · ' + p.source };
  });
  const svg = P.lineChart({ series: [{ name: 'Peso', points: points, area: true, trend: true }], height: 220, label: 'Andamento' });
  assert.equal((svg.match(/class="chart-dot hollow"/g) || []).length, 2, 'i due check-in sono cavi');
  assert.equal((svg.match(/class="chart-dot"/g) || []).length, 1, 'la misurazione clinica è piena');
  assert.match(svg, /stroke-width:1\.8/, 'il punto del check-in è un anello');
  assert.match(svg, /<title>2026-11-29 · clinico<\/title>/, 'ogni punto dice da dove viene');

  /* Un punto cavo non deve sporcare gli altri grafici: senza il flag resta pieno. */
  const plain = P.lineChart({ series: [{ name: 'Peso', points: [{ x: 1, y: 70 }, { x: 2, y: 71 }] }], label: 'Andamento' });
  assert.doesNotMatch(plain, /hollow/, 'gli altri grafici non cambiano');

  const clinic = read('extras-clinic.js');
  assert.match(clinic, /hollow: fromCheckin/, 'la scheda Salute marca i punti dei check-in');
  assert.match(clinic, /misurazione clinica \(' \+ clinicalCount/, 'la legenda conta le misurazioni cliniche');
  assert.match(clinic, /check-in \(' \+ checkinCount/, 'la legenda conta i check-in');
});

test('il coach vede le schede dell’atleta e mantiene le sue', function () {
  const app = read('app.js');
  assert.match(app, /\['diario', 'Diario'\]/, 'il coach deve vedere il diario');
  assert.match(app, /\['allenamenti', 'Allenamenti'\]/, 'il coach deve vedere gli allenamenti');
  assert.match(app, /\['ricette', 'Ricette'\]/, 'il coach deve vedere le ricette');
  assert.match(app, /\['clinica', 'Salute'\]/, 'la scheda Salute del coach resta');
  assert.match(app, /\['fisiologia', 'Check-in e test'\]/, 'i parametri che inserisce il coach restano');
  assert.match(app, /FCCoachViews\.diary\(a\)/, 'la scheda Diario deve usare la vista del coach');
  assert.match(app, /FCCoachViews\.activities\(a\)/, 'la scheda Allenamenti deve usare la vista del coach');

  const extras = read('extras.js');
  assert.match(extras, /window\.FCCoachViews = \{/, 'le viste del coach vanno esportate');
  assert.match(extras, /function coachDiary\(/, 'serve la vista Diario del coach');
  assert.match(extras, /function coachActivities\(/, 'serve la vista Allenamenti del coach');
  const coachDiary = extras.slice(extras.indexOf('function coachDiary('), extras.indexOf('function coachActivities('));
  assert.doesNotMatch(coachDiary, /data-x-food-add|data-x-hydration/, 'il coach legge, non scrive al posto dell’atleta');
  assert.match(read('extras-recipes.js'), /staffAthletePane:/, 'il coach deve vedere le ricette assegnate all’atleta');
});


test('il recupero delle password usa la credenziale tecnica e tocca solo l’amministratore', function () {
  const server = read('server.js');
  const route = server.indexOf("pathname === '/api/ops/reset-passwords'");
  assert.ok(route > 0, 'manca la rotta di recupero delle password');
  /* Il blocco arriva alla rotta successiva: il recupero chiude le sessioni e
     scrive il registro più in basso delle assegnazioni, e un taglio a numero
     fisso di caratteri farebbe fallire la prova per il motivo sbagliato. */
  const next = server.indexOf("if (pathname === '/api/cron/tick'", route);
  const block = server.slice(route, next > route ? next : route + 4000);
  assert.match(block, /x-backup-token/, 'il recupero deve usare la credenziale tecnica del backup');
  assert.match(block, /body\.confirm/, 'serve una conferma esplicita nel corpo');
  assert.match(block, /state\.adminPass = \{[^}]*setBy: 'user'/,
    'l’amministratore deve salvarsi come scelta fatta nell’app');
  /* Regola del 4.44.26: coach e nutrizionisti sono account che crea
     l'amministratore, con la password che assegna lui. Il recupero non li tocca
     e non ne spedisce la password: si cambia solo quella dell'amministratore. */
  assert.doesNotMatch(block, /state\.coachPass\s*=/, 'il recupero non deve toccare la credenziale del coach');
  assert.match(block, /revokeAccountSessions\('admin'\)/, 'il recupero chiude le sessioni dell’amministratore');
  assert.match(block, /ops\.password-reset/, 'il recupero va scritto nel registro');
  assert.doesNotMatch(block, /sendJson\(res, 200, \{ ok: true, password/, 'le password non escono da altre rotte');
});

test('il workflow di recupero usa il segreto e non scrive password nel repository', function () {
  const workflow = read('.github/workflows/reset-passwords.yml');
  assert.match(workflow, /secrets\.BACKUP_TOKEN/, 'deve usare il segreto BACKUP_TOKEN, non una password nel file');
  assert.match(workflow, /workflow_dispatch/, 'si deve poter avviare a mano');
  assert.match(workflow, /\/api\/ops\/reset-passwords/, 'deve chiamare la rotta di recupero');
  assert.doesNotMatch(workflow, /(\bpass(word)?|\btoken|secret)\s*[:=]\s*['"]/i,
    'nessuna password o token scritto nel workflow: si usano i segreti');
  assert.match(workflow, /GITHUB_STEP_SUMMARY/, 'il risultato va nel riepilogo del run');
  assert.match(workflow, /link monouso/i, 'il riepilogo deve descrivere il link, non una password inviata');
  assert.match(workflow, /entro 30 minuti/, 'il riepilogo indica la scadenza del link');
  assert.doesNotMatch(workflow, /La nuova password è stata inviata/, 'la mail contiene un link: la password la sceglie l’utente');
  assert.doesNotMatch(workflow, /::error::Password reimpostate/, 'il run non deve più fallire apposta');
});

test('la verifica dell’email sta in /api/login-info, senza la chiave', function () {
  const server = read('server.js');
  const info = server.slice(server.indexOf("pathname === '/api/login-info'"), server.indexOf("pathname === '/api/ingest'"));
  assert.match(info, /mailer\.config\(emailEnv\(\)\)/, 'deve leggere la configurazione email');
  assert.match(info, /configured: !!mail\.ready/, 'deve dire se l’invio è configurato');
  assert.match(info, /missing: mail\.missing/, 'deve dire quali variabili mancano');
  assert.doesNotMatch(info, /mail\.key\b/, 'la chiave del fornitore non deve uscire');
});
