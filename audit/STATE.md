# Dove siamo — il registro del controllo a tappeto

Per il lavoro successivo alla base 5.69.1, consultare il
[piano di completamento](../Docs/PIANO-COMPLETAMENTO.md) e il
[backlog operativo](../Docs/BACKLOG-COMPLETAMENTO.md). Il registro che segue
riporta le verifiche storiche delle versioni indicate.

**Giro del 26/12/2026 — 5.160.0.** Confronto con la settimana prima nella schermata Settimana: `extras.js` aggiunge `weekStats(a, monday)` e `weekDelta(current, previous, format)`, `view.weekCompareOn` e il comando «Confronta con la settimana prima» (`data-x-week-compare`, `aria-pressed`): accanto a peso medio, sonno medio, aderenza, pasti e idratazione compaiono le differenze rispetto ai sette giorni prima e la nota quando in una delle due settimane mancano dati; il comando toglie il confronto; sola lettura, solo archivio dell’atleta collegato e nessuna chiamata al server. `app.css` aggiunge `week-compare*`, `week-delta*` e `week-hydration-values` con i soli token e il comando da 44 px. Prova aggiornata `test/settimana.test.js`; `README.md` aggiornato. Versione 5.160.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.160.0 (deploy `dep-dcno9i5ckfvc7394qrdg` sul commit `6c73bb3`, `/healthz` → `{"ok":true,"version":"5.160.0","ready":true}`, `/api/ping` → 5.160.0, `/opsz` → `ok` true con `memory` RSS 98.7 MB e heap 14 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi.

**Giro del 26/12/2026 — 5.159.0.** Riepilogo del Sistema in testo: nella scheda Sistema (`extras-admin.js`) il pulsante «Scarica riepilogo» (`summaryCard`, `summaryText`, `data-admin-system="summary-download"`) compone al clic un file di testo con versione, data, righe dello stato (etichetta, esito, valore, soglia), quote e contatto di sicurezza, senza dati personali né segreti, senza chiamare il server e senza modificare l’archivio; se lo stato non è ancora stato letto lo dice. Nuova `test/system-summary.test.js`; `Docs/ADMIN.md` e `README.md` aggiornati. Versione 5.159.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.159.0 (deploy `dep-dcnnlnmq1p3s73c5hnh0` sul commit `10f06ad`, `/healthz` → `{"ok":true,"version":"5.159.0","ready":true}`, `/api/ping` → 5.159.0, `/opsz` → `ok` true con `memory` RSS 97.7 MB e heap 12.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi.

**Giro del 25/12/2026 — 5.158.0.** Settimana dell’atleta in sola lettura: `extras.js` aggiunge la scheda «Settimana» alla barra dell’atleta (`X.athleteTabs`) e `tabSettimana(a)` con `view.weekOffset` e `data-x-week`: testata con la settimana scelta dal lunedì alla domenica e frecce precedente/successiva, peso medio, sonno medio e aderenza al piano dai check-in dell’atleta, grafico a barre dei pasti registrati giorno per giorno, attività della settimana (`activityRows`) e idratazione media giornaliera in fondo; legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server. `app.css` aggiunge le regole `week-*` (`week-arrow` da 44 px, soli token, nessuno scorrimento orizzontale). Nuova `test/settimana.test.js`; `README.md` aggiornato. Versione 5.158.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.158.0 (deploy `dep-dcnj3861egvs73ahji70` sul commit `20c7405`, `/healthz` → `{"ok":true,"version":"5.158.0","ready":true}`, `/api/ping` → 5.158.0, `/opsz` → `ok` true con `memory` RSS 100.6 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi.

**Giro del 25/12/2026 — 5.157.0.** Elenco atleti in CSV: `access.js` aggiunge `ROSTER_CSV_HEADERS` e `athletesCsv(state, { today })` (utente, nome, gruppo, peso, ultimo check-in, aderenza degli ultimi sette giorni; le voci del coach e le attività sincronizzate non contano come check-in; niente note né dati di salute, celle quotate con formule protette, nessuna modifica all’archivio); `server.js` aggiunge `GET /api/athletes-export` (solo coach e amministrazione, `401` senza sessione, `403` agli altri ruoli, `404` «nessun atleta: niente da esportare» senza atleti, altrimenti `fuel-coach-atleti.csv`); `app.js` mostra «Esporta CSV» nell’elenco Atleti del coach e dell’amministrazione e senza atleti dice «Non c’è niente da esportare: nessun atleta.». Nuova `test/athletes-export.test.js`; `audit/MATRIX.md` e `README.md` aggiornati. Versione 5.157.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.157.0 (deploy `dep-dcnapmgm7kps73833g00` sul commit `a235ff4`, `/healthz` → `{"ok":true,"version":"5.157.0","ready":true}`, `/api/ping` → 5.157.0, `/opsz` → `ok` true con `memory` RSS 102.5 MB e heap 12.5 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 4m 22s, job 160219213076, Chromium e WebKit).

**Giro del 25/12/2026 — 5.156.0.** Riepilogo settimanale al coach e banco di lavoro sul telefono: `comms.js` `weeklyDigest` guarda la settimana appena conclusa (sette giorni fino a ieri) e riporta atleti senza check-in da sette giorni, aderenza media al piano, richieste del piano ancora aperte e visite in scadenza nei prossimi trenta giorni; senza dati da segnalare dice «La settimana è in ordine». `server.js` `runCoachWeekly` manda al coach la notifica `digest-weekly` (lunedì all’ora scelta, una volta al giorno con `profile.weeklyDigest.lastDate`; `pushNotificationTo` manda anche il Web Push se attivo) e `app.js` `applyPushTarget` apre il banco di lavoro (`UI.view = 'atleti'`) da `?push=digest-weekly`. In `app.css` il blocco del tema Pedale riportava `.app` a `var(--shell) minmax(0,1fr)` dopo il `@media (max-width:920px)`, lasciando lo staff dentro 252 px sul telefono: ora `.app` torna a `minmax(0,1fr)` e `.main` non ha più `max-width` da scrivania. Aggiornati `test/digest.test.js` e `test/pedale-style.test.js`; documenti (`README.md`, `Docs/GUIDA-COACH.md`) allineati. Versione 5.156.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.156.0 (deploy `dep-dcn7m5942hec73bsaj70` sul commit `65490ee`, `/healthz` → `{"ok":true,"version":"5.156.0","ready":true}`, `/api/ping` → 5.156.0, `/opsz` → `ok` true con `memory` RSS 100.5 MB e heap 12.4 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi); suite Node e build Docker verdi.

**Giro del 25/12/2026 — 5.155.0.** Contatto di sicurezza scelto dal pannello Sistema: `securitytxt.js` aggiunge `storedContact`, `contactFor` e `summaryFor` (il recapito dell’archivio vince sull’ambiente, una stringa vuota lo toglie); `server.js` aggiunge `POST /api/admin/security-contact` (solo amministratore, `403` agli altri ruoli, `400` se non valido o con righe nuove, salva in `state.securityContact`, voce nel registro; vuoto toglie) e `/.well-known/security.txt` pubblica il recapito salvato con `Contact` e `Expires` (senza, resta `# Contact non configurato`); la scheda Sistema (`extras-admin.js`, `status.js`) ha il riquadro «Contatto di sicurezza» con campo e salvataggio. Nuova `test/security-contact.test.js` (ruoli, recapiti sbagliati, archivio su disco, riavvio, prevalenza sull’ambiente, rimozione); aggiornate `test/securitytxt.test.js` e `test/security-txt.test.js`; documenti aggiornati (`Docs/ADMIN.md`, `README.md`, `SECURITY.md`, `ops/Passaggio-Fuel-Coach.md`, `.env.example`, `audit/MATRIX.md`). Versione 5.155.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.155.0 (deploy `dep-dcn67l3bc2fs73esppo0` sul commit `6b74392`, `/healthz` → `{"ok":true,"version":"5.155.0","ready":true}`, `/api/ping` → 5.155.0, `/.well-known/security.txt` → `# Contact non configurato: imposta il recapito in Sistema o SECURITY_CONTACT sul server` con `Expires` a un anno e `Policy`/`Canonical`, in produzione nessun recapito è ancora stato scelto dal pannello); suite Node e build Docker verdi (CI: 8 controlli, browser in 3m 52s, job 160097331977, Chromium e WebKit).

**Giro del 24/12/2026 — 5.154.0.** Memoria dell’istanza visibile e stabile: `readiness.js` aggiunge `MEMORY_THRESHOLD_MB = 256`, `mb()` e `memoryInfo(usage)` (`rssMb`, `heapUsedMb`, `thresholdMb`, `over`, `warning`); `GET /opsz` porta `memory`, `/api/admin/system` lo espone in `metrics.memory` e `summary.memory`, e il pannello Sistema (`status.js`) ha la riga «Memoria dell’istanza» con RSS e heap in MB, stato «attenzione» e avviso oltre la soglia dichiarata di 256 MB. La crescita fra i giri veniva da `sanitizeStateForClient` in `server.js`, che per ogni `/api/state` clonava e riparsava l’intero archivio con `JSON.parse(JSON.stringify(stateObj))`: ora fa una copia in superficie, copia solo gli atleti e i pezzi toccati e lascia l’archivio intatto. Nuova `test/memory.test.js` (200 atleti, tetto API alzato per la prova, 60 giri di riscaldamento e 100 letture di `/api/state`, server di prova senza JIT con `--jitless` e raccolta dei rifiuti con `--expose-gc` e `test/gc-hook.js` anche durante le letture, crescita di heap usato e RSS ≤ 5% fra inizio e fine, riga del pannello Sistema, `/opsz` e avviso oltre soglia); aggiornate `test/status.test.js` e `test/ops-probe.test.js`; `Docs/ADMIN.md` e `Docs/RUNBOOK.md` aggiornati. F-076 corretto in `test/activity-load.test.js`: la prova sceglie un atleta senza settimana (carico di partenza «riposo») invece del primo, che venerdì e sabato ha già «molto». Versione 5.154.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.154.0 (deploy `dep-dcn46n7b9u1s73df9rrg` sul commit `59dd83d`, `/healthz` → `{"ok":true,"version":"5.154.0","ready":true}`, `/api/ping` → 5.154.0, `/opsz` → `memory` RSS 100.1 MB e heap 12.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 3m 59s, job 160043326648, Chromium e WebKit).

**Giro del 24/12/2026 — 5.153.0.** Tema e layout Pedale Bellariese: `theme.js` e `app.css` passano alla palette del club (fondo carta `#EEF3F5`, blu cyano `#0066B3`, nero della scritta `#001319`, turchese `#1DBECF`, verde `#00FABC`, ambra avvisi `#92400E`, rosso `#A62C21`), con `access.js` allineato (`DEFAULT_THEME`, vecchie tavolozze rilette come la nuova), `extras-health.js` con etichette e valori nuovi, `manifest.json`/`index.html` con sfondo `#EEF3F5` e icone nere/verdi, piano gara offline in `extras-product.js` con gli stessi colori. Caratteri Manrope e Barlow Condensed serviti da casa in `fonts/` (`@font-face`, `STATIC` in `server.js`, `COPY fonts` in `Dockerfile`, precache in `sw.js`, nessuna CDN). Nuovo blocco `Tema Pedale Bellariese` in fondo ad `app.css`: barra laterale nera da 252 px con voce attiva turchese, testata atleta scura e barra di schede a pillola, intestazioni con occhiello e titolo condensato, schede in vetro chiaro con luce in alto, comandi e campi a pillola o angoli morbidi, schede attive nere, tabelle con intestazioni maiuscole, finestre e avvisi in vetro, striscia di Oggi scura, riepiloghi numerici condensati, accesso in scheda di vetro, ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa. Prove aggiornate (`test/theme.test.js`, `test/tema-sobrio.test.js`, `test/vetro.test.js`, `test/avvio-leggero.test.js`, `test/stylesheet.test.js`, `test/ui.test.js`, `test/browser/`) e nuova `test/pedale-style.test.js`; il controllo di ciò che non serve resta verde. Versione 5.153.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.153.0 (deploy `dep-dcmkf2u0tbcc73dk5eeg` sul commit `91a5b1a`, `/healthz` → `{"ok":true,"version":"5.153.0","ready":true}`, `/api/ping` → 5.153.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 3m 34s, job 159568153688, Chromium e WebKit).

**Giro del 24/12/2026 — 5.152.0.** Pulizia di ciò che nessuno usa: nuovo controllo statico `scripts/audit-unused.js` (in `Dockerfile` con `--check` prima della suite e in `package.json` `check`) che ferma la build su moduli JavaScript che nessun file carica o richiede, classi e id di `app.css` che nessuna vista nomina, token dichiarati e mai richiamati con `var()`, funzioni dichiarate e mai chiamate (le prove contano come uso) e residui del tema sparito (`data-theme`, `fc_theme`, `data-workspace`, `fc_workspace`, `FC.workspace`, `fc-workspace-change`); prova in `test/audit-unused.test.js` (casi finti per ogni regola e controllo del repository). Tolti i rami morti di `FC.workspace()` (sempre `'classic'`): `theme.js` perde `workspace()` e i token e gli alias mai usati (`bg-deep`, `accent-lift`, `hi-soft`, `navy-soft`, `navy-line`, `roman-line`, `roman-glow`, `avatar-bg`, `s7`, `s8`, `fs-base`, `fs-display`, `lime`, `lime-soft`); `app.js` toglie `workspaceOverview`, `detailRoster`, i rami `persistent` della scheda atleta, i rami «Impostazioni» dell’amministrazione e l’ascoltatore `fc-workspace-change`; `extras.js` toglie `plannedDaySummary`, `guidedDay`, i riordini di Oggi e il ramo «Sicurezza accesso» del Profilo; `extras-calendar.js` toglie `integratedWeek`, la barra del calendario integrata, `data-cal-view` e `data-cal-inspect`; `extras-product.js` toglie la gara dedicata (`racePhases`, `refillCountdown`, `nowMinutes`, `raceStartMinutes`); tolte `athleteIdsOf` in `routes/planning.js`, `consentOf` in `extras-governance.js`, `hashPass` in `server.js`; `app.css` perde 76 classi e 12 token senza uso. Aggiornate le prove che nominavano voci tolte (`test/ui.test.js`, `test/pannello-staff.test.js`, `test/oggi-tab.test.js`, `test/theme.test.js`, `test/theme-mode.test.js`, `test/channels.test.js`, `test/stylesheet.test.js`) e `Docs/DESIGN.md`. Versione 5.152.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.152.0 (deploy `dep-dcmjbc3bc2fs73c5vbt0` sul commit `af8e7fb`, `/healthz` → `{"ok":true,"version":"5.152.0","ready":true}`, `/api/ping` → 5.152.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 4m 22s, job 159525210615, Chromium e WebKit).

**Giro del 24/12/2026 — 5.151.0.** Il pannello dello staff rifatto con la grafica sola: `app.css` ha il blocco `Pannello dello staff` dopo le schede dell’atleta e prima della libreria dei comandi, con soli token, barra laterale scura con le voci del ruolo, riepiloghi e righe con lo stesso aspetto, moduli e finestre della stessa forma, comandi da 44 px e ripiego sotto i 380 px; `app.js` toglie gli stili in linea da riepilogo atleta (barra condivisa al posto del cerchio), elenco atleti (`data-load`), Inbox e revisione, amministrazione (Panoramica, Utenti, Sessioni, Backup, Manutenzione, Impostazioni, Registro, Integrità) e finestre di invito, profilo, backup e controllo copia; `extras-calendar.js` rifà barra, mese, elenco, libreria, finestra evento e sposta con le classi del foglio e toglie il colore per tipo dai chip (`data-cal-*` invariati); `extras-governance.js`, `extras-admin.js`, `extras-invites.js`, `extras-health.js` (pannello «Colori del sito») e `extras-product.js` (coda delle priorità) senza stili in linea. Ruoli, esclusioni, filtri e comandi restano quelli provati. Prova in `test/pannello-staff.test.js`. Versione 5.151.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.151.0 (deploy `dep-dcmh2pq9lscs73f79mlg` sul commit `9b9f7e4`, `/healthz` → `{"ok":true,"version":"5.151.0","ready":true}`, `/api/ping` → 5.151.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 3m 57s, job 159439745457, Chromium e WebKit).

**Giro del 24/12/2026 — 5.150.0.** Le schede «Salute», «Ricette», «Messaggi» e «Profilo» dell’atleta rifatte con la grafica sola: `extras-clinic.js` ha «Elenco salute» con misure, esami, visite e infortuni in un elenco solo e righe `health-row` al posto delle tabelle; `extras-health.js` e `extras-radar.js` usano le stesse righe, gli stessi token e i grafici del foglio; `extras-recipes.js` ha ricerca, ingredienti in righe e azioni senza stili propri; `extras-channels.js` ha thread, compositore e avvisi in righe con un solo comando Canali; `extras.js` riordina il Profilo con canali, Telegram, calendario (lo stesso feed del Diario), consenso, promemoria e privacy, togliendo i comandi doppi; `extras-comms.js`, `extras-connections.js`, `extras-governance.js`, `extras-timeline.js`, `extras-ai.js` tolgono gli stili in linea delle schede. `app.css` ha il blocco `Schede dell’atleta: Salute, Ricette, Messaggi, Profilo` dopo quello di Piano, Diario e Allenamenti e prima della libreria, con soli token, comandi da 44 px, righe a capo e barra delle schede a 44 px. Prova in `test/schede-atleta-restanti.test.js`. Versione 5.150.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.150.0 (deploy `dep-dcmg8bmi0phs73e3c4og` sul commit `8620264`, `/healthz` → `{"ok":true,"version":"5.150.0","ready":true}`, `/api/ping` → 5.150.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 4m 18s, job 159409566257, Chromium e WebKit).

**Giro del 24/12/2026 — 5.149.0.** Le schede «Piano», «Diario» e «Allenamenti» dell’atleta rifatte con la grafica sola: `extras.js` ha il calendario del mese con pasti e totale per data (`planMonth`) e il piano della settimana in sette righe (`planWeek`), il diario riordinato con riepilogo, pasti di oggi, aggiunta alimento, idratazione, importazione, esportazione e calendario, e gli allenamenti con «Volume di allenamento», «Forma e fatica» (tre serie dai token: Fitness `--accent`, Fatica `--gold`, Forma `--navy`), «Servizi di allenamento» e «Tutte le attività» in righe (`activityRows` al posto di `activityTable`); il dettaglio del giorno resta il disegno condiviso `FC.render.roDay` e il modulo rapido è nel diario (`extras-product.js`). `app.css` ha il blocco `Schede dell’atleta: Piano, Diario, Allenamenti` dopo `Grafica sola` e prima della libreria dei comandi, con soli token, comandi da 44 px, righe a capo e ripiego sotto i 380 px. Prova in `test/schede-atleta.test.js` (statiche e con esecuzione delle tre viste in un documento minimo). Versione 5.149.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **In produzione** la 5.149.0 (deploy `dep-dcmfa7bbc2fs73c00qng` sul commit `1f778cd`, `/healthz` → `{"ok":true,"version":"5.149.0","ready":true}`, `/api/ping` → 5.149.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: 8 controlli, browser in 3m 59s, job 159374811078, Chromium e WebKit).

**Giro del 24/12/2026 — 5.148.0.** Avvio più leggero e manifesto nella tavolozza sola: `index.html` differisce i 45 script del corpo (`defer`, stesso ordine; `theme.js` resta nella testata per applicare la tavolozza prima del primo disegno) e porta `?v=5.148.0` su tutti gli indirizzi; `manifest.json` torna nei colori della tavolozza sola (sfondo e tema `#FDFBF7`, icone verde `#4C6427` e panna `#F2E8D5`, via il verde acqua e l’azzurro del tema sparito); `server.js` legge una volta sola i file dell’interfaccia e li tiene in memoria (`STATIC_CACHE` in `readStaticFile`, al massimo 2 MB per file). Prova in `test/avvio-leggero.test.js`; aggiornate `test/docker-contract.test.js` e `test/service-worker.test.js` perché leggono i tag `<script>` di `index.html` con `defer`. Corretta l’anteprima per ruolo (la regola del nonce ora regge `<script defer src=`, prova in `test/avvio-leggero.test.js`). **In produzione** la 5.148.0 (deploy `dep-dcme1u97lnhs73d0c8ug` sul commit `62ef5fd`, `/healthz` → `{"ok":true,"version":"5.148.0","ready":true}`, `/api/ping` → 5.148.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi.

**Giro del 23/12/2026 — 5.147.0.** Grafica sola e sobria in tutte le viste: `app.css` non scrive più colori fissi né gradienti su marchio, pulsanti, avatar, barre e tessere (barre piene `--accent`, oltre l’obiettivo `--gold`; punto attivo della gara dell’accento; stampa con i token), una sola famiglia di caratteri per titoli e testi (via i residui serif), etichette di servizio con la stessa spaziatura, raggi coerenti (`--r`, `--r-sm`) e fuoco visibile anche su `summary`, in un nuovo blocco `Grafica sola` dopo `Scheda Oggi` e prima della libreria; `theme.js` ricava dalla tavolozza anche le ombre (`shadow`, `shadow-lg`) e smorza i derivati (velo dell’accento, avvisi neutri, bagliori), i token `--studio-rail*` seguono il pannello; `app.js` usa i token nei puntini dei carichi e dello stato dell’archivio; il piano gara offline porta la tavolozza sola. Prova in `test/tema-sobrio.test.js`. **In produzione** la 5.147.0 (deploy `dep-dcmcgb97lnhs73cubb50` sul commit `54e92f3`, `/healthz` → `{"ok":true,"version":"5.147.0","ready":true}`, `/api/ping` → 5.147.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi.

**Giro del 23/12/2026 — 5.146.0.** Scheda «Oggi» dell’atleta rifatta con la grafica sola: `extras.js` (`todayStats`, `nextMealFor`, `syncOggiLive`, `tabOggi`) ha la striscia di oggi in cima con acqua, calorie, peso, check-in e messaggi, il riepilogo nutrizionale con barra e macro, il piano del giorno con «Prossimo pasto» (primo pasto del piano non ancora registrato, con alimenti e kcal, oppure «Hai registrato tutti i pasti di oggi.») e i riquadri senza Idratazione e Peso (ora nella striscia); `app.css` ha il blocco `Scheda Oggi` dopo il Vetro con solo token, comandi da 44 px, righe a capo a 320 px, `macro-grid` `auto-fit` e ripiego sotto i 380 px; `#oggiLive` (`role="status" aria-live="polite" aria-atomic="true"`) annuncia i numeri quando cambiano. Prove in `test/oggi-tab.test.js` (statiche e con esecuzione della vista in un documento minimo) e `test/browser/athlete-smoke.js` (striscia, regione viva, riquadri, 320 px). **In produzione** la 5.146.0 (deploy `dep-dcmbvuei0phs73dtj0cg` sul commit `c37401a`, `/healthz` → `{"ok":true,"version":"5.146.0","ready":true}`, `/api/ping` → 5.146.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 3m 59s**, job 159252999163, Chromium e WebKit: 60 prove).

**Giro del 23/12/2026 — 5.145.0.** Accesso e prima volta rifatti con la grafica sola e a ogni larghezza: `app.css` ha la card di accesso in una colonna sola da 320 px al computer (`padding:clamp(20px,5.5vw,34px)`, ripiego sotto i 380 px), il riquadro del codice di verifica con bordo `--glass-line`, raggio `--r-sm` e titolo da 44 px, il modulo della prima password con la stessa forma; `app.js` accende il pulsante e la nota della passkey con `display:flex`/`block`, `extras-invites.js` accende il riquadro dell’invito e del recupero con `display:block`. Spariscono il comando «Passa alla versione desktop» e il viewport fissato a 1180 px: `theme.js` non ha più `decideLayout`/`applyLayout`/`setLayout`/`isDesktop`, `?layout=`, `data-layout` né `data-layout-label`, `index.html`, `app.js` ed `extras.js` non hanno più `toggleLayout`, e `app.css` non ha più `html[data-layout="desktop"]`. Titolo, modulo, errori e nomi accessibili restano quelli provati. Prova in `test/ui.test.js`; suite Node e build Docker verdi; preview ispezionata senza login (430, 394, 390, 320 px e 1280 px: nessun errore di console, nessuno scorrimento orizzontale, «Mostra» e «Accedi» dentro il bordo, passkey e nota visibili, codice di verifica dentro la card, contrasto 15,5:1 e 5,6:1). **In produzione** la 5.145.0 (deploy `dep-dcm191u7bikc73bq2520` sul commit `67fdb97`, `/healthz` → `{"ok":true,"version":"5.145.0","ready":true}`, `/api/ping` → 5.145.0, `/opsz` → cron, backup, backupRecent e snapshot verdi); suite Node e build Docker verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 6m 23s**, job 158846050208, Chromium e WebKit: 60 prove). Resta non verificato dal telefono il fuoco al primo campo all’avvio (la preview gira in secondo piano).

**Giro del 23/12/2026 — 5.144.0.** Stile «Vetro»: `app.css` ha il blocco `Vetro` dopo le schede e prima della libreria (schede, finestre, popover, barra laterale, barra inferiore, avvisi e stati vuoti traslucidi con sfocatura leggera e filo di luce; comandi, campi, pillole e card della libreria con il solo velo; ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa), con i token ricavati dalla tavolozza sola in `theme.js`, e `box-sizing:border-box` su tutto il foglio: campi e card di accesso non sommano più il padding alla larghezza; prova in `test/vetro.test.js`. F-074 chiuso con prova in 5.144.0: la prova `test/browser/product-flow.js` sceglie il pulsante offline per nome intero (`/^Attiva offline$/`, `/^Disattiva offline$/`), `test/browser-flow-fix.test.js` la tiene, la prova `test/browser/ci/a11y.spec.js` accende il modulo di configurazione con `display='block'` e il job `browser` della CI è verde sul commit `58b29e1` (job 158806509836, 4m 21s, Chromium e WebKit). Giro periodico ottimizzato: la sveglia di Render salta il giro se il timer l'ha fatto da meno di 65 secondi e un giro alla volta vale per timer, sveglia e `/api/cron/tick` (`workRun` in `runScheduledWork`, `scheduledWorkOnce`); prova in `test/cron-plan.test.js`. **In produzione** la 5.144.0 (deploy `dep-dcm0f567bikc73bod1fg` sul commit `58b29e1`, `/healthz` → `{"ok":true,"version":"5.144.0","ready":true}`, `/api/ping` → 5.144.0, `/opsz` → cron, backup e snapshot verdi); suite Node e build Docker verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e browser). La preview privata è stata ispezionata senza login: nessun errore di console, nessuno scorrimento orizzontale a 430, 394, 390, 320 px e 1280 px, «Mostra» e «Accedi» dentro il bordo, contrasto 15,5:1 del testo e 5,6:1 del secondario.

**Allineamento del 22/12/2026 — 5.135.0.** Dal telefono la copia locale, ferma al
5.116.0, è stata portata con fast-forward a `ee38dc3` (diciannove commit, nessun
conflitto), la roadmap della chat è tornata a 54/54 e la regola permanente di
allineamento è scritta in `AGENTS.md` §8: ogni giro parte da `git fetch` e dal
confronto locale/`origin/main`/`/healthz` e si chiude con changelog, handoff,
questo file, master roadmap e worklog aggiornati. Guardando la CI è emerso che il
job `browser` è rosso dal 5.109.0 sulla prova «percorso prodotto»: è registrato
come **F-074** e il fronte A9 torna «difetti aperti». La produzione non dipende da
quel job (la build Docker esegue i controlli Node, non Playwright), quindi i
rilasci sono proseguiti: la copertura dell'interfaccia è però cieca da giorni.

**Giro del 22/12/2026 — 5.116.0.** Corretti cinque difetti trovati dal
controllo sui messaggi ai gruppi: F-069 (la copia esterna va solo a chi ha
acceso il canale), F-070 (un’ora passata non diventa un invio immediato),
F-071 (si salva prima di mandare le copie, senza doppioni), F-072 (un gruppo
eliminato porta via le sue programmazioni), F-073 (l’ora si calcola a Roma,
non nel fuso del processo). Tutti in `audit/FINDINGS.md` con prova e rilascio
5.116.0. Nessun fronte nuovo da verificare: restano i quattro lavori di
prodotto in roadmap e la passata di UI/UX/design descritta in
[`Docs/PASSO-AGENTE-PC.md`](../Docs/PASSO-AGENTE-PC.md).

**Revisione UI chiusa in 5.66.2.** F-048–F-050 sono corretti e tenuti chiusi da
prove eseguite, non da correzioni in attesa: la suite browser è stata eseguita
qui con Chromium 1234 e WebKit 2215, 50 prove verdi (25 per motore) sui quattro
scenari `a11y`, `reliability`, `responsive`, `staff-roles`. In questa ripresa si
è chiuso anche il sesto giro di difetti della suite: F-051 e F-052 (porte di
prova contese e lettura di `state.json` prima dell'archivio), F-053 (soglia di
copertura cieca da Node 24) e F-054 (porta 3000 fissa nella suite browser). Il
difetto trovato durante la verifica a 320 px — «Altro» fuori dal bordo della
barra inferiore — è F-055; quello trovato eseguendo la suite su WebKit — il
percorso coach che cadeva fra due ridisegni — è F-056. Entrambi corretti con la
prova davanti, rossa prima e verde dopo.

Ultimo aggiornamento: 14/12/2026 — **5.66.2 in produzione**: commit `7f9b036`
pushato su `main`, sonda `/healthz` → `{"ok":true,"version":"5.66.2","ready":true}`,
`/opsz` con `cron`, `backup`, `backupRecent` e `snapshot` verdi (`uptimeMinutes` 4,
`backupHours` 11), e `index.html` servito che contiene la regola

**Aggiornamento 17/12/2026 — 5.69.3 in produzione, Tranche U chiusa** (merge
PR #30, `0880727`): deploy `dep-dchptpqvcj2c738ma61g` `live`, sonda `/healthz` →
`{"ok":true,"version":"5.69.3","ready":true}`, e CI verde sul merge (8 controlli:
test 20, 22 e 24, coverage, browser su Chromium e WebKit in 3m 28s, secrets,
roadmap, Supabase Preview). La 5.69.3 porta la tranche di sicurezza SEC-01..12
e D-01, la parità mockup UIX-01..06 e F-059/F-060/F-061 con la PR #29, e
F-058 (guardia del clic sotto aggiornamento) e F-062 (tetto API della prova
browser) con la PR #30: **nessun difetto aperto**.
`@media (max-width:380px)` di F-055 — cioè il deploy è del commit corretto, non di
uno precedente con lo stesso numero. I rami `codex/fuel-coach-*` sono allineati a
`main` (stesso `7f9b036`). Il riferimento storico della 5.64.153 (commit
`150fe7f`, build `bld-dcfss78u01pc73brf450`, sonda `/healthz` → `5.64.152`)
resta sotto, nelle onde.
**A9 è verificato** in 5.64.153 (Docker, Chromium e WebKit) e **ri-verificato**
in 5.66.2 con Chromium 1234 e WebKit 2215 in locale: F-047 (zoom 200%), F-048
(menu Profilo), F-049 (Altro e secondo dialogo), F-050 (scala degli spazi),
F-055 (barra a 320 px), F-056 (percorso coach stabile), F-005 (invito senza
ricaricare) e le sei interfacce. A1–A8 e A10–A14 restano verificati dalle prove
Node e HTTP elencate nei fronti. Della preview privata è stata aperta soltanto la schermata di login, senza credenziali, accesso o verifiche autenticate.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

Tutti i fronti A1–A14 sono verificati: l'ultimo, **A9 — Interfaccia,
accessibilità e stati vuoti**, è chiuso con prova in **5.144.0** (job `browser`
della CI verde sul commit `58b29e1`, Chromium e WebKit: 60 prove; F-074
chiuso). La prova in ambiente reale del 23/12 resta in
[`Docs/QA-AMBIENTE-REALE-2026-12-23.md`](../Docs/QA-AMBIENTE-REALE-2026-12-23.md).
**F-075 è chiuso con prova in 5.136.0**: il nome accessibile dei campi
password («Password Mostra») è ora il solo nome del campo.

Il resto del lavoro è **prodotto e servizi**, non audit: le onde P0–P3 di
[`Docs/MASTER-ROADMAP.md`](../Docs/MASTER-ROADMAP.md) elencano monitoraggio
esterno su `/healthz` e `/opsz`, ripristino di una copia vecchia su installazione
isolata, prove delle notifiche fuori app su dispositivi reali, estrazione dei
moduli da `app.js` e `server.js`, isolamento per cliente, modello di vendita,
pagamenti, DPIA e supporto dichiarato. I gate manuali — hosting sempre acceso,
DPIA, pagamenti, reclutamento del pilota — restano decisioni del titolare e non si
possono chiudere da un agente.

## Riscontro statico A9

- `index.html`, `app.js` e 19 moduli extras caricati: 125 valori letterali
  di `data-act` prima della pulizia, 56 con prefisso `x-*`. `dayScheme` è un
  `change`, non un `case` di `act`; `extras-channels.js` compone dinamicamente
  l'azione di invio e `extras.js` assegna `moreMenu` via `setAttribute`.
- `data-admin-tab`, `data-nav`, `data-tab` e `data-athlete` sono gestiti in
  `app.js`; le famiglie `data-ai`, `data-gov`, `data-coaching`, `data-cal-*`,
  `data-conn-*`, `data-cm-*`, `data-clinic-*`, `data-mfa` e `data-passkey`
  hanno listener nei moduli, e gli scenari autenticati li percorrono davvero
  (clinica, radar, ricette, diario veloce, approvazione gara, «Altro»).
- Rimossi i sette `case` senza produttore (F-032); `setupPass` è rimasto fuori
  dalla pulizia, dato il controllo esistente sul dispatch prima dell'accesso.
  Nel solo fallback Ricette è sparito il pulsante non operativo (F-033).
- Tab è confinato nel modale (F-034); il menu profilo dichiara lo stato,
  sposta il fuoco e si chiude con Escape (F-035, F-048). Rimossi i rami
  Connessioni per controlli mai generati (F-037). F-036 è chiuso con la prova
  runtime (inventario statico completo + suite browser).
- A10 verificato (F-038–F-040), A12 verificato (F-006, F-041, F-042),
  A13 verificato con misure a 200 atleti, A14 verificato con installazione
  da zero su archivio temporaneo (F-043).
- **5.66.2 — verifica locale ripetuta con il Chromium già installato** (rev.
  1234) **e con WebKit 2215** (la rev. 1194 di Chromium richiesta da
  `@playwright/test` 1.56.1 non è scaricabile qui: `FC_CHROMIUM_PATH` punta al
  Chromium completo già presente). `a11y.spec.js` 6/6, `reliability.spec.js`
  7/7, `responsive.spec.js` 6/6, `staff-roles.spec.js` 6/6 — 25 prove per
  motore, 50 in tutto, verdi su entrambi. Le sei interfacce non producono
  scorrimento orizzontale a 1280, 834 e 320 px (`scrollWidth === clientWidth`
  su tutte e sette le modalità, Classico compreso). Il popup «Altro» ha nome
  accessibile, selettore Interfaccia e comandi account.
- **F-055**, trovato in questa verifica: a 320 px la barra inferiore offriva
  284 px e le cinque voci ne volevano 326, quindi «Altro» usciva dal bordo
  (332 px) e si raggiungeva solo scorrendo. Corretto con una regola sotto i
  380 px; la prova è rossa senza la regola («Altro esce a destra della barra»,
  332.2 > 309) e verde con.
- **F-056**, trovato eseguendo la suite su WebKit: il percorso coach cadeva a
  intervalli e in punti diversi (`[data-product="review"]`, `#reviewNote`,
  `#loginUser`), mentre la ripetizione subito dopo passava. Causa: il percorso
  toccava il comando della schermata successiva mentre `render()` stava
  sostituendo i nodi. Corretto aspettando condizioni vere (scheda atleta
  visibile con le sue schede); cinque giri consecutivi verdi su WebKit.
- Inventario statico completato: tutti i `data-act` con gestore; namespace
  dinamici (`data-coaching`, `data-gov`, `data-ai`, `data-share`,
  `data-admin-system`, clinica in `change`) coperti, incluso `staff-role`
  gestito in `change`.
  Prova anonima sulla preview privata (login, desktop 1280 e telefono 430 px,
  in un browser vero): nessun overflow orizzontale (misurato su
  `getBoundingClientRect`: card entro 416/430 px), campi etichettati, pulsanti
  nominati, toggle password con `aria-pressed`, nessun tabindex positivo,
  bersagli ≥24 px; anche con caratteri a 20 px nessun overflow.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  nessun fronte di audit aperto (A1–A14 verificati); il
                        lavoro resta di prodotto: le prossime funzioni in coda
                        alla roadmap.
Fronte e passo:         A9 verificato in 5.144.0 (job browser verde sul commit
                        58b29e1, Chromium e WebKit: 60 prove; F-074 chiuso);
                        A1–A8 e A10–A14 verificati come nella tabella dei fronti.
Cosa ho verificato:    locale = origin/main = produzione 5.160.0 (/healthz
                        pronto, /api/ping 5.160.0, /opsz ok con memory e cron,
                        backup, backupRecent e snapshot verdi); suite Node e
                        build Docker verdi sul commit 6c73bb3; registro
                        coerente secondo scripts/audit-plan.js.
Cosa NON ho verificato: nessun iPhone o iPad fisico; la suite browser gira nella
                        CI, non dal telefono; i gate manuali di MASTER-ROADMAP
                        (hosting sempre acceso, monitoraggio esterno, DPIA,
                        pagamenti, pilota).
Rischio lasciato:       il recapito di sicurezza non è ancora impostato in
                        produzione: si sceglie dal pannello Sistema; integrazioni
                        e notifiche fuori app restano da provare su account e
                        telefoni reali; la memoria dell’istanza è misurata e
                        ferma, ma il tetto di 512 MB del contenitore resta da
                        tenere d’occhio in produzione.
```

Nota sulla matrice: `/api/me/password` (la password personale di ogni staff, con
la vecchia) è una rotta diversa da `/api/coach-password` e non è stata toccata.

## I fronti

Una riga per fronte. `Prova` vuota (`—`) finché il fronte non è verificato; per
`difetti aperti` contiene i numeri `F-…` ancora aperti. La data e il «chi»
servono a un altro agente per sapere quanto è vecchia la verifica: una verifica
di dieci rilasci fa vale meno.

| Fronte | Onda | Stato | Prova | Rilascio | Data | Chi |
|---|---|---|---|---|---|---|
| A1 | 1 | verificato | una prova nominata per ogni riga: `test/roles-matrix.test.js` (/api/session, /api/connections, /api/logout, /api/athlete-password), `test/security-http.test.js` (/api/login 200/401/429, /api/terms/*, /api/me/password, /api/connections/*, /api/security/*, /api/ops/*, /api/cron/*), `test/admin-claim.test.js` (i quattro casi di F-008), `test/invite-profile.test.js` (/api/invites in tutti i suoi esiti e la revoca), `test/ics-http.test.js` (/api/ics-token), `test/passkeys.test.js`, `test/admin-reset.test.js`, `test/ingest-http.test.js` e `test/workflows.test.js` (/api/logout) | 5.64.116 | 09/12/2026 | — |
| A2 | 1 | verificato | test/roles-matrix.test.js · F-007 (`/api/code` con la proprietà), F-009 (`/api/coach-password`) e F-010 (`coachId`, la proprietà non si ruba), chiusi con la prova davanti | 5.64.108 | 09/12/2026 | — |
| A3 | 2 | verificato | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice» (F-012 chiuso); test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi» (F-013 chiuso, 5.64.118); test/offsite-restore.test.js (5.64.120) · «la copia fuori dal database si ripristina dalla rotta»: copia scritta dal servizio con il tick su un finto Supabase, controllo della copia dallo Storage, ripristino che riporta la password di prima, tre guardie; test/archive-old-install.test.js (5.64.121) · «l’archivio di una versione precedente si apre su un’installazione di prova»: schema v1, dati e password conservati, accesso ricreato senza password che si elenca in Integrità, secondo avvio che non cambia niente; le migrazioni come funzione in `test/migrations.test.js` | 5.64.121 | 11/12/2026 | — |
| A4 | 3 | verificato | test/roles-matrix.test.js · le dieci righe del MATRIX A4 con la loro prova (prefisso `/api/nutrition`, chiavi personali, ricerca alimenti, letteratura, ricette con F-016, modelli di settimana, adattamento, diario con F-017) · test/nutrition-day.test.js (5.64.125) · «il giorno tipo chiude coi numeri a mano»: due alimenti con l'Atwater esatto (165 e 290 kcal/100 g), il mese applicato (sette giorni + predefinito `riposo`, mode `auto`), il coach alza il carico del giovedì a gara e la dieta segue (`schemeAfter` `s_qa_gara`), l'atleta mangia 100 g e 150 g e il diario chiude a 600 kcal con 4·110 + 4·22 + 9·8 | 5.64.125 | 11/12/2026 | — |
| A5 | 3 | verificato | test/session-copy.test.js (5.64.128) · «la copia è una seduta a sé»: due atleti, la copia che non tocca l'originale (i due file ZWO sono diversi, l'originale identico prima e dopo), il blocco 3:1 letto con `periodizationBlocks` e applicato in calendario con le sue date, la traccia GPX che diventa piano (10 min, distanza dai punti), il calcolo carboidrati dell'atleta a mano (F-020); le celle di ruolo in test/roles-matrix.test.js (calendario, obiettivo peso, periodizzazione, valutazioni, servizi personali, Strava con F-019, revisione); la notifica al nutrizionista in test/workflows.test.js · «nutrizionista: gli avvisi dello staff» | 5.64.128 | 11/12/2026 | — |
| A6 | 3 | verificato | test/roles-matrix.test.js (5.64.129) · le sei righe del MATRIX A6 con la loro prova (F-021: check-in, import, nota e sonda); il giro del consenso in test/health-consent-http.test.js · test/encryption-install.test.js (5.64.130) · «la visita entra in chiaro via API, sta cifrata su disco e riapre al riavvio»: medico, studio ed esito sigillati uno per uno su disco (`sealed_`), nessun testo sensibile in chiaro nel `state.json`, la lettura API che riapre con lo stesso identificativo · la cifratura in test/fieldcrypto.test.js | 5.64.130 | 11/12/2026 | — |
| A7 | 4 | verificato | test/a7-comms.test.js · preview 5.64.138, build completa verde: cinque ruoli e metodi, preferenze prima del body, Telegram, WhatsApp HMAC e segreti mancanti, coda dopo riavvio e ricorrenza successiva | 5.64.138 | 12/12/2026 | — |
| A8 | 3 | verificato | test/ai-roles.test.js · preview 5.64.137: coach/nutrizionista/nutricoach/atleta, chiavi personali, proposta non applicata prima dell’approvazione, atleta isolato dal coach, rifiuto, istruzione ostile, assistente spento; build completa verde · test/ai.test.js (`saveOk = false`) | 5.64.137 | 12/12/2026 | — |
| A9 | 4 | verificato | F-074 chiuso con prova in 5.144.0: il job `browser` della CI è verde sul commit `58b29e1` (job 158806509836, 4m 21s, 60 prove su Chromium e WebKit), con la prova `test/browser/product-flow.js` che sceglie il pulsante offline per nome intero e la prova di configurazione che accende il modulo con `block` · il nome accessibile dei campi password («Password Mostra») è chiuso con prova in 5.136.0 · rapporto in `Docs/QA-AMBIENTE-REALE-2026-12-23.md`. Prove Node del fronte: test/ui.test.js, test/ui-ux-pass.test.js, test/contrast.test.js, test/vetro.test.js, test/browser-flow-fix.test.js, test/cron-plan.test.js; suite browser su Chromium e WebKit in test/browser/ci/reliability.spec.js, test/browser/ci/a11y.spec.js, test/browser/ci/responsive.spec.js e test/browser/ci/staff-roles.spec.js | 5.144.0 | 23/12/2026 | telefono |
| A10 | 4 | verificato | F-046 chiuso con la build davanti: `bld-dcfss78u01pc73brf450` `succeeded` e `/healthz` → 5.64.152. Le prove restano quelle esistenti: header su 200/401/403/sonda/statico, corpo oltre 4 MB = 413, segreto Telegram casuale (F-038–F-040), con l'attesa del server portata a novanta secondi | 5.64.152 | 14/12/2026 | — |
| A11 | 2 | verificato | F-045 chiuso con la build davanti: `bld-dcfqfcd9el5s73ao9180` (commit `112d25b`) ha superato il passo delle prove e il deploy `dep-dcfqfcd9el5s73ao917g` è `live`; `/healthz` → 5.64.149 e `/opsz` → `cron`/`backup` verdi, `workMinutes: 0`, `uptimeMinutes: 0`. Resta la causa storica F-011/F-014 (attesa a trenta secondi) | 5.64.149 | 14/12/2026 | — |
| A12 | 4 | verificato | test/api-docs.test.js · «A12: .env.example parla al cliente, non allo sviluppatore» e «A12: le intestazioni delle guide dichiarano le versioni del codice» (F-006, F-041, F-042 chiusi); roadmap e package verdi | 5.64.141 | 12/12/2026 | — |
| A13 | 2 | verificato | test/a13-scale.test.js · 200 atleti: /api/state ~298 kB sotto la soglia 8 MB, 304 senza corpo, soglie 8/20 MB in Panoramica; tetti di diario/acqua/notifiche/audit/coda nel codice | 5.64.141 | 12/12/2026 | — |
| A14 | 5 | verificato | test/a14-delivery.test.js · installazione da zero su archivio temporaneo (admin, staff dal pannello, invito senza canali, reset demo), pacchetto completo, PROVENANCE rigenerato (F-043 chiuso) | 5.64.141 | 12/12/2026 | — |

Fuori dalla tabella, ma da sapere: **nessun difetto aperto** — F-074 è chiuso
con prova in 5.144.0 (job `browser` della CI verde sul commit `58b29e1`, job
158806509836, Chromium e WebKit). Tutti gli altri sono chiusi. In 5.66.2 sono
chiusi con la prova davanti F-048, F-049, F-050 (difetti dell'interfaccia
rimasti `aperto` solo perché la prova non era mai stata eseguita qui) e F-055
(barra inferiore a 320 px, trovato durante questa verifica). F-045, F-046 e
F-047 restano chiusi con il deploy e la prova davanti. Il 17/12/2026, con la CI
verde del merge `0880727`, sono chiusi con la prova davanti F-058 (guardia del
clic sotto aggiornamento) e F-062 (tetto API della suite browser); il 22/12/2026
si chiudono F-069–F-073 con la 5.116.0.
I chiusi con prova arrivano a `F-073`; `F-008` è chiuso «senza difetto» perché
il difetto non c'era e mancava solo la prova. Il conteggio esatto lo stampa
`node scripts/audit-plan.js` («chiusi con prova», «chiusi senza prova»).

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105–5.64.116 | 09/12/2026 | chiusa: A2 senza difetti aperti (F-007, F-009 e F-010 chiusi) e A1 verificato con una prova nominata per ogni riga |
| 2 | 5.64.117–5.64.141 | 12/12/2026 | A3 verificato con quattro prove (F-012 e F-013 chiusi con la prova davanti) e A11 verificato con la produzione davanti; **A13 verificato in 5.64.141** (misure a 200 atleti) |
| 3 | 5.64.122–5.64.137 | 12/12/2026 | A4 verificato (F-015–F-017), A5 verificato (F-018–F-020), A6 verificato (F-021), A8 verificato in preview (F-022 e F-023 corretti con prova) |
| 4 | 5.64.138–5.64.153 | 14/12/2026 | A7, A10, A12 e A13 verificati; **A9 verificato in 5.64.153** con la prova browser in Docker (Chromium e WebKit) e F-047 corretto |
| 5 | 5.64.141–5.64.153 | 14/12/2026 | A14 verificato con installazione da zero su archivio temporaneo; ripassata finale dentro 5.64.152–5.64.153 |
| 6 | 5.66.1–5.66.2 | 14/12/2026 | F-051–F-054 (suite verde a ogni giro, soglia di copertura, porta della suite browser), F-055 (barra a 320 px), F-056 (percorso coach stabile su WebKit) e F-057 (roadmap che perdeva passi); F-048–F-050 chiusi con la prova browser su due motori. **In produzione**: `/healthz` 5.66.2, `/opsz` verde |
| 7 | 5.117.0–5.135.0 | 22/12/2026 | quattro lavori sui messaggi ai gruppi e giro UI/UX (5.117–5.121), poi dodici funzioni di prodotto: giorno operativo e pasti rimanenti (5.122–5.123), promemoria ai non lettori (5.124), piano collettivo e spesa aggregata (5.125–5.126), coda staff su 200 atleti (5.127), carico automatico (5.128), pasti lampo (5.129), ricette performance (5.130), focus e medaglie (5.131), isolamento e metriche pilota (5.132), push di prova (5.133), piano fueling (5.134), codici carboidrati ed EA (5.135). **In produzione** la 5.135.0, suite Node verde a ogni tappa; **job browser rosso dal 5.109.0** (F-074, aperto) |
| 8 | 5.136.0–5.143.0 | 23/12/2026 | F-075 chiuso con prova in 5.136.0 (nomi accessibili dei campi password, `test/ui.test.js` e `test/browser/ci/a11y.spec.js`), esportazione in CSV dei pesi nella scheda Salute in 5.137.0 (`health.js` `exportCsv`, `GET /api/weights-export`, riquadro «Esporta pesi», `test/weights-export.test.js`), confronto fra la settimana corrente e una passata nella scheda Piano in 5.138.0 (`coaching.js` `pastWeeks`/`weekCompare`, riquadro «Confronta con una settimana passata» in `extras.js`, `test/week-compare.test.js`), promemoria di idratazione la sera in 5.139.0 (`engagement.js` `hydrationReminder`, `operational-day.js` `hydrationGoal`, `GET`/`POST /api/me/hydration-reminder`, riquadro in Profilo, `test/hydration-reminder.test.js`), ricerca nelle ricette per nome e ingrediente in 5.140.0 (`recipes.js` `filterRecipes`/`recipeMatches`, campo `#xRecipeFilter` in `extras-recipes.js`, `test/recipe-search.test.js`), tavolozza sola in 5.141.0 (`theme.js` senza `data-theme` né temi, `access.js` `DEFAULT_THEME`, `test/theme.test.js`, contrasto ≥ 4,5:1), foglio di stile unico in 5.142.0 (`app.css` con token in cima e blocchi struttura, componenti, schede; `index.html` senza `<style>` né `style=` di struttura; `test/stylesheet.test.js`) e libreria dei comandi sola in 5.143.0 (`app.css` con `Libreria dei comandi`, varianti senza stili propri, 44 px, fuoco visibile, `test/command-library.test.js`). **In produzione** la 5.143.0 (deploy `dep-dclv7c0u01pc73ek346g`, `/healthz` → `{"ok":true,"version":"5.143.0","ready":true}`); **job browser rosso dal 5.109.0 al 5.143.0** (F-074, chiuso con prova in 5.144.0) |
| 9 | 5.144.0 | 23/12/2026 | stile «Vetro» (`app.css` blocco Vetro, token in `theme.js`, `box-sizing:border-box`), F-074 chiuso con prova (job `browser` verde sul commit `58b29e1`, Chromium e WebKit: 60 prove), giro periodico ottimizzato (`WAKE_MIN_INTERVAL_MS` 65 s, guardia `workRun`); **In produzione** la 5.144.0 (deploy `dep-dcm0f567bikc73bod1fg`, `/healthz` → `{"ok":true,"version":"5.144.0","ready":true}`, `/opsz` → cron, backup e snapshot verdi) |
| 10 | 5.145.0–5.147.0 | 23/12/2026 | accesso e prima volta rifatti senza versione desktop (5.145.0, `test/ui.test.js`), scheda «Oggi» rifatta con la grafica sola (5.146.0, `test/oggi-tab.test.js`, prova browser del percorso atleta), grafica sola e sobria in tutte le viste (5.147.0, `test/tema-sobrio.test.js`); **In produzione** la 5.147.0 (deploy `dep-dcmcgb97lnhs73cubb50`, `/healthz` → 5.147.0, `/opsz` verde) |
| 11 | 5.148.0 | 24/12/2026 | avvio più leggero (script con `defer`, `theme.js` nella testata), manifesto e icone nella tavolozza sola, file dell’interfaccia tenuti in memoria dal server (`STATIC_CACHE`); prova in `test/avvio-leggero.test.js`; **In produzione** la 5.148.0 (deploy `dep-dcme1u97lnhs73d0c8ug`, `/healthz` → 5.148.0, `/opsz` verde) |
| 12 | 5.149.0 | 24/12/2026 | schede Piano, Diario e Allenamenti rifatte con la grafica sola (calendario del mese e piano settimanale, diario riordinato con modulo rapido, grafici del foglio e attività in righe senza tabelle); prova in `test/schede-atleta.test.js`; **In produzione** la 5.149.0 (deploy `dep-dcmfa7bbc2fs73c00qng`, `/healthz` → 5.149.0, `/opsz` verde) |
| 13 | 5.150.0 | 24/12/2026 | schede Salute, Ricette, Messaggi e Profilo rifatte con la grafica sola (elenco salute unico, ricette con ricerca e ingredienti in righe, thread e avvisi a capo, profilo con canali, Telegram, calendario e consenso, senza comandi doppi né stili propri); prova in `test/schede-atleta-restanti.test.js`; **In produzione** la 5.150.0 (deploy `dep-dcmg8bmi0phs73e3c4og`, `/healthz` → 5.150.0, `/opsz` verde) |
| 14 | 5.151.0 | 24/12/2026 | pannello dello staff rifatto con la grafica sola (barra laterale scura con le voci del ruolo, riepiloghi, elenchi, tabelle, moduli e finestre della stessa forma, banco di lavoro, revisione, calendario condiviso, impostazioni e amministrazione senza stili in linea); prova in `test/pannello-staff.test.js`; **In produzione** la 5.151.0 (deploy `dep-dcmh2pq9lscs73f79mlg`, `/healthz` → 5.151.0, `/opsz` verde) |
| 15 | 5.152.0 | 24/12/2026 | pulizia di ciò che non serve (controllo statico `scripts/audit-unused.js` che ferma la build su moduli, classi, id, token e funzioni senza uso e sui residui del tema sparito; tolti i rami morti di `FC.workspace()`, `workspace()` in `theme.js`, token e alias mai usati, `athleteIdsOf`, `consentOf`, `hashPass`; `app.css` senza 76 classi e 12 token); prova in `test/audit-unused.test.js`; **In produzione** la 5.152.0 (deploy `dep-dcmjbc3bc2fs73c5vbt0`, `/healthz` → 5.152.0, `/opsz` verde) |
| 16 | 5.153.0 | 24/12/2026 | tema e layout Pedale Bellariese (palette del club in `theme.js`/`app.css`, caratteri Manrope e Barlow Condensed in `fonts/` serviti da casa, barra laterale nera da 252 px con voce turchese, testata atleta scura e schede a pillola, schede in vetro chiaro, comandi e campi a pillola, titoli condensati maiuscoli, striscia di Oggi scura, accesso in scheda di vetro, ripieghi di trasparenza/contrasto/stampa); prova in `test/pedale-style.test.js`; **In produzione** la 5.153.0 (deploy `dep-dcmkf2u0tbcc73dk5eeg`, `/healthz` → 5.153.0, `/opsz` verde) |
| 17 | 5.154.0 | 24/12/2026 | memoria dell’istanza visibile e stabile (soglia dichiarata di 256 MB, riga «Memoria dell’istanza» nel pannello Sistema, `memory` in `/opsz`; `sanitizeStateForClient` copia in superficie invece di clonare l’archivio a ogni lettura di `/api/state`); prova in `test/memory.test.js` con 200 atleti e crescita di heap usato e RSS ≤ 5%; F-076 corretto (`test/activity-load.test.js` senza dipendenza dal giorno); **In produzione** la 5.154.0 (deploy `dep-dcn46n7b9u1s73df9rrg`, `/healthz` → 5.154.0, `/opsz` con `memory` e cron, backup, backupRecent e snapshot verdi) |
| 18 | 5.155.0 | 25/12/2026 | contatto di sicurezza scelto dal pannello Sistema (recapito `mailto:` o `https://` salvato in `state.securityContact` con `POST /api/admin/security-contact`, solo amministratore, validato; `/.well-known/security.txt` lo pubblica come `Contact` con `Expires`, l’ambiente resta il ripiego, vuoto toglie); prova in `test/security-contact.test.js`; **In produzione** la 5.155.0 (deploy `dep-dcn67l3bc2fs73esppo0`, `/healthz` → 5.155.0, `security.txt` senza Contact in attesa che l’amministratore lo scelga, `/opsz` verde) |
| 19 | 5.156.0 | 25/12/2026 | riepilogo settimanale al coach (settimana appena conclusa, atleti senza check-in da sette giorni, aderenza media, richieste aperte, visite in scadenza; «La settimana è in ordine»; notifica `digest-weekly` lunedì una volta al giorno con Web Push e tocco che apre `atleti`) e banco di lavoro sul telefono (`.app` a una colonna sotto i 920 px nel tema Pedale, `.main` senza `max-width` da scrivania); prove in `test/digest.test.js` e `test/pedale-style.test.js`, F-077 chiuso; **In produzione** la 5.156.0 (deploy `dep-dcn7m5942hec73bsaj70`, `/healthz` → 5.156.0, `/api/ping` → 5.156.0, `/opsz` ok con memory e cron, backup, backupRecent verdi) |
| 20 | 5.157.0 | 25/12/2026 | elenco atleti in CSV (pulsante «Esporta CSV» nell’elenco Atleti di coach e amministrazione; `GET /api/athletes-export` con utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni; niente note né dati di salute, archivio invariato, `404` senza atleti); prova in `test/athletes-export.test.js`; **In produzione** la 5.157.0 (deploy `dep-dcnapmgm7kps73833g00`, `/healthz` → 5.157.0, `/opsz` ok con memory e cron, backup, backupRecent verdi) |
| 21 | 5.158.0 | 25/12/2026 | settimana dell’atleta in sola lettura (scheda «Settimana» nella barra, settimana scelta con frecce, peso medio, sonno medio e aderenza dai check-in, grafico a barre dei pasti per giorno, attività della settimana e idratazione media; solo l’archivio dell’atleta collegato, nessuna modifica e nessuna chiamata al server); prova in `test/settimana.test.js`; **In produzione** la 5.158.0 (deploy `dep-dcnj3861egvs73ahji70`, `/healthz` → 5.158.0, `/opsz` ok con memory e cron, backup, backupRecent e snapshot verdi) |
| 22 | 5.159.0 | 26/12/2026 | riepilogo del Sistema in testo nella scheda Sistema (pulsante «Scarica riepilogo», versione, data, righe dello stato con etichetta, esito, valore e soglia, quote e contatto di sicurezza, senza dati personali né segreti, nessuna chiamata al server e archivio invariato; se lo stato non è ancora letto lo dice); prova in `test/system-summary.test.js`; **In produzione** la 5.159.0 (deploy `dep-dcnnlnmq1p3s73c5hnh0`, `/healthz` → 5.159.0, `/opsz` ok con memory e cron, backup, backupRecent e snapshot verdi) |
| 23 | 5.160.0 | 26/12/2026 | confronto con la settimana prima nella schermata Settimana (comando «Confronta con la settimana prima» con `aria-pressed`, differenze di peso medio, sonno medio, aderenza, pasti e idratazione rispetto ai sette giorni prima, nota quando mancano dati in una delle due settimane, confronto che si toglie; sola lettura, solo archivio dell’atleta e nessuna chiamata al server); prova in `test/settimana.test.js`; **In produzione** la 5.160.0 (deploy `dep-dcno9i5ckfvc7394qrdg`, `/healthz` → 5.160.0, `/opsz` ok con memory e cron, backup, backupRecent e snapshot verdi) |

## Come si aggiorna questo file

- Una riga per fronte, **sette colonne**, sempre nello stesso ordine. Il
  controllo automatico legge solo le righe fatte così: una riga scritta diversa
  sparisce dal conteggio e il rilascio si ferma.
- Uno stato fra `da fare`, `in corso`, `verificato`, `difetti aperti`. Per dire
  «verificato» serve una prova nella sua colonna (formato in `PLAN.md` §10).
- Il **blocco di passaggio** si riscrive ogni volta che ci si ferma: cinque righe,
  nessuna facoltativa (`PLAN.md` §11.3).
- Quando un'onda si chiude, la riga si aggiunge alla tabella delle onde e
  l'«Ultimo aggiornamento» in cima cambia.
- Il «Prossimo passo esatto» si riscrive **sempre**: è la prima riga che un altro
  agente legge, e una riga vaga costa mezz'ora di ricerche.
