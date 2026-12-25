# Fuel Coach — Master Roadmap (ciclo continuo)

Aggiornata 2026-12-23. Metodo: Zero Drift / Zero Downtime — verità su
ipotesi, gate obbligatorio prima del rilascio, stato sempre allineato
(repo, CI, host, database, configurazioni, documenti), pubblicazione solo
di ciò che è verde, verifica live dopo ogni deploy.

## Fase 0 — Baseline verificata (2026-12-22)

- Repo `quadrellif90-collab/fuel-coach`, `main` = produzione Render
  `fuel-coach.onrender.com`, checkout locale pulito e allineato.
- Stack: Node ≥20 senza dipendenze runtime (zero pacchetti), vanilla JS,
  Docker su Render, archivio su Supabase (schema v18), email Resend.
- 399 file, ~83k righe JS, 176 file di test, suite **1102/1102**,
  copertura righe **85,3%** alla 5.123.0.
- Gate di rilascio esistente: syntax check, secrets-check, audit-plan,
  audit-routes, verify-backup-restore, suite completa con copertura;
  build Docker di produzione come cancello del deploy.
- Allineamento verificabile: `npm run sync:status` (GitHub, produzione;
  Render/Supabase/Resend richiedono chiavi di lettura non configurate in
  questa sessione: dichiarato, non presunto).
- Roadmap storica `ROADMAP.md`: 79/91 chiusi; i 12 aperti sono tutti
  **manuali** (monitoraggio esterno, restore su installazione di prova,
  notifiche fuori app provate, DPIA, modello di vendita, pagamenti,
  supporto, menu ristorante, isolamento per cliente).
- Backlog di completamento `Docs/BACKLOG-COMPLETAMENTO.md`: attività
  09–11 (giorno operativo, pasti rimanenti, conferma) avviate e in gran
  parte consegnate in 5.122.0–5.123.0.

## Fase 1 — Audit sintetico

Punti forti verificati: zero dipendenze (superficie di attacco minima),
logica pura condivisa server/client, permessi decisi dal server, prove
HTTP reali, backup con ripristino verificato, UI accessibile e 320 px.

Debiti e rischi concreti:

1. **Suite browser Docker non eseguibile in questo ambiente**: la UI è
   provata da test statici e HTTP, non da screenshot Chromium/WebKit.
2. **Notifiche fuori app non provate end-to-end** su dispositivi reali
   (M3-06): Web Push, Telegram, WhatsApp dichiarati, non dimostrati.
3. **Monitoraggio esterno assente** (M1-03): una sosta Render si scopre
   a mano; `sync:status` non ha chiavi di lettura per Render/Supabase.
4. **File monolite**: `app.js` ~6.900 righe, `server.js` ~9.300 righe;
   moduli puri già estratti, ma la navigazione resta costosa.
5. **Integrazioni non provate su account reali** (Strava, Intervals.icu,
   Garmin): sync/refresh/revoca da dimostrare.
6. **Validazione sul campo assente**: nessun pilota osservato, metriche
   di registrazione pasto non misurate su atleti veri.
7. **Commerciale indefinito**: isolamento per cliente, pagamenti,
   supporto, DPIA (M2-04, M4-03, M5-*).

## Fase 2 — Roadmap operativa a wave

### Wave P0 — Sicurezza operativa e uptime

| ID | Obiettivo | Ambito | DoD | Rollback |
| --- | --- | --- | --- | --- |
| FC-P0-1 | Monitoraggio esterno gratuito su `/healthz` + `/opsz` con avviso | Ops | Sonda esterna attiva, avviso ricevuto in prova | Disattivare sonda |
| FC-P0-2 | Chiavi di lettura in `sync:status` (Render/Supabase/Resend) | Ops | Registro allineamento completo senza segreti in repo | Rimuovere variabili |
| FC-P0-3 | Restore di copia vecchia su installazione isolata (M1-04) | Ops | Tempi e conteggi misurati, documento aggiornato | Ambiente usa e getta |
| FC-P0-4 | Prove notifiche fuori app su dispositivi reali (M3-06) | Prodotto | Esito per canale iOS/Android registrato | Nessun cambio codice |

### Wave P1 — Core prodotto e pilota

| ID | Obiettivo | Ambito | DoD | Rollback |
| --- | --- | --- | --- | --- |
| FC-P1-1 | Promemoria automatico ai non lettori dei gruppi | Prodotto | Sollecito una-tantum, test HTTP orologio controllato | Release precedente |
| FC-P1-2 | Registrazione pasto sotto 30 s misurata | UX | Mediana misurata su flussi reali/sintetici | Release precedente |
| FC-P1-3 | Prove integrazioni Strava/Intervals/Garmin su account QA | Integrazioni | Sync/refresh/revoca dimostrati per fornitore | Disconnessione |
| FC-P1-4 | Pilota osservato con metriche (Docs/PILOT.md) | Prodotto | 4/5 atleti attivi, mediana pasto, tempo staff | — |
| FC-P1-5 | Coda staff eccezioni con motivazioni | Prodotto | 200 atleti sintetici, ogni riga spiega la priorità | Release precedente |

### Wave P2 — Semplificazione e vendita

| ID | Obiettivo | Ambito | DoD | Rollback |
| --- | --- | --- | --- | --- |
| FC-P2-1 | Estrazione moduli da `app.js`/`server.js` per dominio | Codice | Nessun cambio comportamento, suite verde | Release precedente |
| FC-P2-2 | Isolamento per cliente dimostrato (M2-04) | Sicurezza | Due clienti, nessuna fuga da API/job/export | — |
| FC-P2-3 | Modello di vendita, pagamenti, supporto (M5-*) | Commerciale | Scelta scritta prima del codice incasso | — |
| FC-P2-4 | DPIA e registro trattamenti (M4-03) | Privacy | Documenti firmati dal responsabile | — |

### Wave P3 — Innovazione

| ID | Obiettivo | Ambito | DoD | Rollback |
| --- | --- | --- | --- | --- |
| FC-P3-1 | Piano collettivo gruppo con eccezioni | Prodotto | Assegnazione con conflitti mostrati, una conferma | Release precedente |
| FC-P3-2 | Chef/buffet e lista spesa aggregata | Prodotto | Quantità e allergeni per servizio | Release precedente |
| FC-P3-3 | Gara offline: prossima azione e consuntivo | Prodotto | Modalità aereo provata iOS/Android | Release precedente |
| FC-P3-4 | Menu ristorante assistito (M15-04) | Prodotto | Stima da confermare, mai valori inventati | Release precedente |

## Fase 3 — Registro esecuzione

- **5.117.0–5.121.0** (2026-12-22): quattro lavori messaggi ai gruppi +
  giro UI/UX, pubblicati e verificati live uno alla volta.
- **5.122.0** (2026-12-22): giorno operativo + pasti rimanenti adattivi
  con soglie tarate su simulazioni, pubblicata e verificata live.
- **5.123.0** (2026-12-22): trigger cambio seduta + vista coach,
  suite 1102/1102, pubblicata (`99ad5e9`) e verificata live
  (`/healthz` 5.123.0 ready, `/opsz` ok, repo pulita allineata).
- **5.124.0** (2026-12-22): FC-P1-1 promemoria automatico ai non lettori,
  suite 1104/1104, pubblicata (`6b115ac`) e verificata live.
- **5.125.0** (2026-12-22): FC-P3-1 piano collettivo gruppo con eccezioni,
  suite 1106/1106, pubblicata (`75932a4`) e verificata live.
- **5.126.0** (2026-12-22): FC-P3-2 lista spesa aggregata gruppo/chef,
  suite 1108/1108, pubblicata (`b0c9ba3`) e verificata live.
- **5.127.0** (2026-12-22): FC-P1-5 coda staff su 200 atleti sintetici,
  suite 1109/1109, pubblicata (`3b0fb88`) e verificata live.
- **5.128.0** (2026-12-22): carico automatico da seduta sincronizzata
  (gap FoodCoach 1), suite 1111/1111, pubblicata (`c7e0ec8`) e verificata live;
  prove account reali e Wahoo/TrainingPeaks/JOIN restano.
- **5.129.0** (2026-12-22): registrazione lampo un tocco + come ieri
  (gap FoodCoach 2), suite 1113/1113, pubblicata (`0afa847`) e verificata live;
  foto/voce e mediana reale su telefono restano.
- **5.130.0** (2026-12-22): libreria ricette performance 62 (gap FoodCoach 4),
  suite 1114/1114, pubblicata (`fc10616`) e verificata live.
- **5.131.0** (2026-12-22): focus settimanale e medaglie (gap FoodCoach 5),
  suite 1116/1116, pubblicata (`e6b1b65`) e verificata live.
- **5.132.0** (2026-12-22): prova isolamento e metriche pilota (gap FoodCoach 6),
  suite 1117/1117, pubblicata (`90fad7f`) e verificata live.
- **5.133.0** (2026-12-22): avviso di prova push (gap FoodCoach 3), suite 1118/1118,
  pubblicata (`663fafc`) e verificata live; prova iPhone di Filippo rimandata da lui.
- **5.134.0** (2026-12-22): piano fueling seduta/gara (gap EatMyRide), suite 1119/1119,
  pubblicata (`1df9b18`) e verificata live.
- **5.135.0**: codici carboidrati 72h e disponibilità energetica (gap Hexis, gate in corso).
  P0 manuali richiedono account/decisioni del titolare.
- **5.136.0** (23/12/2026): F-075 chiuso — i campi «Password», «Nuova password» e «Ripeti la password» hanno il solo nome del campo come nome accessibile (`aria-labelledby` sullo span del nome, che prevale sul `<label>`), con prova statica in `test/ui.test.js` e browser in `test/browser/ci/a11y.spec.js`; il comando «Mostra»/«Nascondi» conserva nome e `aria-pressed`.
- **5.137.0** (23/12/2026): esportazione in CSV dei pesi nella scheda Salute — `health.js` `exportCsv(log, { from, to })` con intestazione `data,peso,sonno,energia,fc_a_riposo` e una riga per check-in, `GET /api/weights-export` (solo atleta, `404` senza check-in nel periodo, `400` periodo sbagliato), riquadro «Esporta pesi» con date Dal e Al e pulsante «Esporta pesi CSV» in `extras.js`, riga in `audit/MATRIX.md`; prova in `test/weights-export.test.js`, suite Node e build Docker verdi, pubblicata (`0ca1328`, deploy `dep-dclqg4ijnfac73encht0`) e verificata live (`/healthz` 5.137.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.138.0** (23/12/2026): confronto fra la settimana corrente e una settimana passata del piano alimentare nella scheda Piano — `coaching.js` `pastWeeks(a)` (versioni registrate in `planHistory`, dalla più recente) e `weekCompare(current, past)` (per ogni giorno e pasto alimenti aggiunti, tolti o cambiati, con `overrides`; sola lettura), riquadro «Confronta con una settimana passata» in `extras.js` con tendina «Settimana passata da confrontare» e due colonne affiancate (passata e corrente), «Nessuna settimana passata registrata: niente da confrontare» senza versioni; prova in `test/week-compare.test.js`, suite Node e build Docker verdi, pubblicata (`00cc46f`, deploy `dep-dclqqru7bikc73bdja90`) e verificata live (`/healthz` 5.138.0).
- **5.139.0** (23/12/2026): promemoria di idratazione la sera — `engagement.js` `hydrationConfig`/`cleanHydration`/`hydrationReminder` (avviso `hydration`, una volta al giorno all’ora scelta o dopo, se l’atleta è sotto l’obiettivo e non ha spento gli avvisi), `operational-day.js` `hydrationGoal` (33 ml/kg, più 100 ml per 100 kcal di carico, fra 2 e 4,5 L), `GET`/`POST /api/me/hydration-reminder` (solo atleta, conservato in `preserveAthlete`), `runHydrationReminders(now)` nel giro periodico con `pushNotificationTo` (Web Push se attivo), riquadro «Promemoria di idratazione» nel Profilo con `#xHydrationTime` e `#xHydrationEnabled`, tocco sull’avviso che apre il Diario su `#xHydrationCard` (in app e dal Web Push); prova in `test/hydration-reminder.test.js`, suite Node e build Docker verdi, pubblicata (`670da19`, deploy `dep-dclrkd8ae00c73aijb50`) e verificata live (`/healthz` 5.139.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.140.0** (23/12/2026): ricerca nella scheda Ricette per nome e ingrediente — `recipes.js` `filterRecipes(list, query, foods)` e `recipeMatches` (per nome della ricetta o per nome degli ingredienti, collegati con `foodId` o liberi; senza testo tornano tutte e l’archivio non cambia), campo `#xRecipeFilter` in `extras-recipes.js` che filtra a schermo l’elenco `#xRecipeList` (in memoria, `ui.filter`) e dice «Nessuna ricetta con questo nome» senza risultati; prova in `test/recipe-search.test.js`, suite Node e build Docker verdi, pubblicata (`88ab3a7`, deploy `dep-dcls1jtbedkc73aifh0g`) e verificata live (`/healthz` 5.140.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.141.0** (23/12/2026): tavolozza sola — `theme.js` unico insieme di token dai tre colori di base (panna `#F2E8D5`, verde `#4C6427`, blu notte `#13253A`): fondo panna, pannello blu notte, accento dell’atleta e oro del banco di lavoro, senza `data-theme`, senza `fc_theme`/`fc_workspace`, senza il comando «Temi» e il tema di ogni scheda; `access.js` `DEFAULT_THEME` e «Colori del sito» allineati, contrasto ≥ 4,5:1; prove in `test/theme.test.js`, `test/theme-mode.test.js`, `test/contrast.test.js`, `test/ui-ux-pass.test.js` e riquadri browser; i sei mockup in `Docs/mockup/` si rifanno con la tavolozza in `Docs/mockup/tavolozza-sola/`. Suite Node e build Docker verdi, pubblicata (`8dc4827`, deploy `dep-dcltk8142hec739deld0`) e verificata live (`/healthz` 5.141.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.142.0** (23/12/2026): un foglio di stile solo — lo stile in linea di `index.html` e `workspaces.css` diventano `app.css`, con i token in cima (colori, scala di spazi `--s1`…`--s8`, scala di caratteri `--fs-*`, raggi, ombre, caratteri), i blocchi in ordine `Struttura`, `Componenti`, `Schede`; tolti i blocchi `:root` doppi, le regole `data-workspace` e `adminInterfaceGuide`; `index.html` senza blocchi `<style>` né attributi `style` di struttura; server, anteprima per ruolo, Dockerfile e `sw.js` su `app.css`, `workspaces.css` tolto; controllo statico in `test/stylesheet.test.js`, suite Node e build Docker verdi, pubblicata (`382d076`, deploy `dep-dclud9bncjis73bj39r0`) e verificata live (`/healthz` 5.142.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.143.0** (23/12/2026): una libreria di comandi sola in `app.css` — pulsanti (`.btn` e soli `.primary`, `.ghost`, `.danger`, `.sm`, `.block`), campi, schede, pillole (`.tab-mini`, `.chan-pill`), voci a elenco (`.pick-item`), card, tabelle, finestre, avvisi e stati vuoti (`.empty-box`, `.empty`, `.loading`) con una forma sola; tolti gli stili propri delle varianti fuori dalla libreria; bersagli ≥ 44 px, fuoco visibile, 320 px senza scorrimento orizzontale e stati vuoti, di caricamento e di errore con lo stesso riquadro; prova in `test/command-library.test.js`, suite Node e build Docker verdi, pubblicata (`d5a81c0`, deploy `dep-dclv7c0u01pc73ek346g`) e verificata live (`/healthz` 5.143.0). Il job `browser` della CI resta rosso (F-074, aperto).
- **5.144.0** (23/12/2026): stile «Vetro» — `theme.js` ricava dalla tavolozza sola i token del vetro (`glass`, `glass-strong`, `glass-panel`, `glass-line`, `glass-hi`), `app.css` ha il blocco `/* ===== Vetro ===== */` dopo le schede e prima della libreria (schede, finestre, popover, barra laterale, barra inferiore, avvisi e stati vuoti traslucidi con sfocatura leggera e filo di luce; comandi, campi, pillole e card della libreria con il solo velo; ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa; raggi `--r:20px`, `--r-sm:12px`) e `box-sizing:border-box` su tutto il foglio, prova in `test/vetro.test.js`; F-074 chiuso con prova: `test/browser/product-flow.js` sceglie il pulsante offline per nome intero (`test/browser-flow-fix.test.js`), la prova browser F-075 accende il modulo con `block`, e il job `browser` della CI è verde sul commit `58b29e1` (job 158806509836, 4m 21s, Chromium e WebKit: 60 prove); giro periodico ottimizzato (`WAKE_MIN_INTERVAL_MS = 65 * 1000`, guardia `workRun` in `runScheduledWork`, prova in `test/cron-plan.test.js`). Suite Node e build Docker verdi, pubblicata (`24cb3ff`, `37d3587`, `58b29e1`, deploy `dep-dcm0f567bikc73bod1fg`) e verificata live (`/healthz` 5.144.0, `/api/ping` 5.144.0, `/opsz` con cron, backup e snapshot verdi; preview ispezionata senza login: nessun errore di console, nessun overflow a 430, 394, 390, 320 px e 1280 px).
- **5.145.0** (23/12/2026): accesso e prima volta rifatti con la grafica sola e a ogni larghezza — `app.css` card di accesso in una colonna sola da 320 px al computer (`padding:clamp(20px,5.5vw,34px)`, ripiego sotto i 380 px), riquadro del codice di verifica con bordo `--glass-line`, raggio `--r-sm` e titolo da 44 px, passkey con pulsante e nota visibili quando il browser la offre (`display:flex`/`block` in `app.js`), modulo della prima password con la stessa forma, invito e recupero con `display:block` in `extras-invites.js`; tolti il comando «Passa alla versione desktop», il viewport a 1180 px, `data-layout`, `data-layout-label` e le regole `html[data-layout="desktop"]` da `theme.js`, `app.js`, `extras.js`, `index.html` e `app.css`; titolo, modulo, errori e nomi accessibili restano quelli provati. Prova in `test/ui.test.js`; suite Node e build Docker verdi; preview ispezionata senza login (430, 394, 390, 320 px e 1280 px: nessun errore di console, nessuno overflow, contrasto 15,5:1 e 5,6:1). Suite Node e build Docker verdi, pubblicata (`67fdb97`, deploy `dep-dcm191u7bikc73bq2520`) e verificata live (`/healthz` 5.145.0, `/api/ping` 5.145.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 6m 23s, job 158846050208, Chromium e WebKit: 60 prove). Resta non verificato dal telefono il fuoco al primo campo all’avvio.
- **5.146.0** (23/12/2026): scheda «Oggi» dell’atleta rifatta con la grafica sola — `extras.js` (`todayStats`, `nextMealFor`, `syncOggiLive`, `tabOggi`): striscia di oggi in cima con acqua, calorie, peso, check-in e messaggi, riepilogo nutrizionale con barra e macro, piano del giorno con «Prossimo pasto» (primo pasto non ancora registrato, con alimenti e kcal, o «Hai registrato tutti i pasti di oggi.»), riquadri senza Idratazione e Peso; `app.css` blocco `Scheda Oggi` dopo il Vetro con token, comandi da 44 px, righe a capo a 320 px, `macro-grid` `auto-fit` e ripiego sotto i 380 px; `#oggiLive` regione viva aggiornata solo quando i numeri cambiano. Prove in `test/oggi-tab.test.js` (anche esecuzione della vista in un documento minimo) e `test/browser/athlete-smoke.js` (striscia, regione viva, riquadri, 320 px); suite Node e build Docker verdi, pubblicata (`c37401a`, deploy `dep-dcmbvuei0phs73dtj0cg`) e verificata live (`/healthz` 5.146.0, `/api/ping` 5.146.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 3m 59s, job 159252999163, Chromium e WebKit: 60 prove).
- **5.147.0** (23/12/2026): grafica sola e sobria in tutte le viste — `app.css` senza colori fissi né gradienti su marchio, pulsanti, avatar, barre e tessere (barre piene `--accent`, oltre l’obiettivo `--gold`, punto attivo della gara dell’accento, stampa con i token), una sola famiglia di caratteri per titoli e testi (via i residui serif), etichette di servizio con la stessa spaziatura, raggi coerenti (`--r`, `--r-sm`), fuoco visibile anche su `summary`, nuovo blocco `Grafica sola` dopo `Scheda Oggi` e prima della libreria; `theme.js` ricava le ombre dalla tavolozza e smorza i derivati (velo dell’accento, avvisi neutri, bagliori), `--studio-rail*` segue il pannello; `app.js` usa i token nei puntini dei carichi e dello stato dell’archivio; piano gara offline con la tavolozza sola; prova in `test/tema-sobrio.test.js`; suite Node e build Docker verdi, pubblicata (`54e92f3`, deploy `dep-dcmcgb97lnhs73cubb50`) e verificata live (`/healthz` 5.147.0, `/api/ping` 5.147.0, `/opsz` con cron, backup, backupRecent e snapshot verdi).
- **5.148.0** (24/12/2026): avvio più leggero e manifesto nella tavolozza sola — `index.html` differisce i 45 script del corpo (`defer`, stesso ordine; `theme.js` resta nella testata) e porta `?v=5.148.0`; `manifest.json` torna nei colori della tavolozza sola (sfondo e tema `#FDFBF7`, icone verde `#4C6427` e panna `#F2E8D5`); `server.js` tiene in memoria i file dell’interfaccia (`STATIC_CACHE` in `readStaticFile`, al massimo 2 MB per file) invece di rileggerli dal disco a ogni richiesta; prova in `test/avvio-leggero.test.js`, prove statiche dei tag `<script>` aggiornate in `test/docker-contract.test.js` e `test/service-worker.test.js`; suite Node e build Docker verdi, pubblicata (`62ef5fd`, deploy `dep-dcme1u97lnhs73d0c8ug`) e verificata live (`/healthz` 5.148.0, `/api/ping` 5.148.0, `/opsz` con cron, backup, backupRecent e snapshot verdi).
- **5.149.0** (24/12/2026): schede Piano, Diario e Allenamenti rifatte con la grafica sola — `extras.js`: calendario del mese con pasti e totale per data (`planMonth`) e piano della settimana in sette righe (`planWeek`) prima del dettaglio del giorno condiviso (`FC.render.roDay`), diario riordinato con riepilogo, pasti di oggi in voci una per riga, aggiunta alimento, idratazione con un solo chip dei litri, importazione, esportazione e calendario, allenamenti con «Volume di allenamento», «Forma e fatica» (Fitness `--accent`, Fatica `--gold`, Forma `--navy`), riquadri di sintesi, «Servizi di allenamento» e «Tutte le attività» in righe (`activityRows`, tolta `activityTable`); modulo rapido riordinato in `extras-product.js` (`quick-form`, `quick-actions`, `quick-chips`); `app.css` blocco `Schede dell’atleta: Piano, Diario, Allenamenti` dopo `Grafica sola` e prima della libreria, soli token, comandi da 44 px, righe a capo e ripiego sotto i 380 px; prova in `test/schede-atleta.test.js`; suite Node e build Docker verdi, pubblicata (`1f778cd`, deploy `dep-dcmfa7bbc2fs73c00qng`) e verificata live (`/healthz` 5.149.0, `/api/ping` 5.149.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 3m 59s, job 159374811078).
- **5.150.0** (24/12/2026): schede Salute, Ricette, Messaggi e Profilo rifatte con la grafica sola — `extras-clinic.js`: «Elenco salute» con misure, esami, visite e infortuni in un elenco solo, righe `health-row` al posto delle tabelle, moduli in `health-form-grid`; `extras-health.js` e `extras-radar.js` con le stesse righe e i grafici del foglio; `extras-recipes.js`: ricerca per nome o ingrediente, ingredienti in righe `recipe-ingredient`, porzioni etichettate; `extras-channels.js`: thread, compositore e avvisi in righe `notif-open`, un solo comando Canali; `extras.js`: Profilo riordinato con canali, Telegram, calendario (`calendarFeedCard`), consenso, promemoria e privacy, tolti i comandi doppi; `extras-comms.js`, `extras-connections.js`, `extras-governance.js`, `extras-timeline.js`, `extras-ai.js` senza stili in linea nelle schede; `app.css` blocco `Schede dell’atleta: Salute, Ricette, Messaggi, Profilo` dopo quello di Piano, Diario e Allenamenti e prima della libreria, soli token, comandi da 44 px, righe a capo e barra delle schede a 44 px; prova in `test/schede-atleta-restanti.test.js`; suite Node e build Docker verdi, pubblicata (`8620264`, deploy `dep-dcmg8bmi0phs73e3c4og`) e verificata live (`/healthz` 5.150.0, `/api/ping` 5.150.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 4m 18s, job 159409566257).
- **5.155.0** (25/12/2026): contatto di sicurezza scelto dal pannello Sistema — `securitytxt.js` aggiunge `storedContact`, `contactFor` e `summaryFor` (il recapito dell’archivio vince su `SECURITY_CONTACT`, che resta il ripiego; vuoto lo toglie); `server.js` aggiunge `POST /api/admin/security-contact` (solo amministratore, `403` agli altri ruoli, `400` se non valido o con righe nuove, salva in `state.securityContact`, voce nel registro; vuoto toglie) e `/.well-known/security.txt` pubblica il recapito come `Contact` con `Expires` (senza, resta `# Contact non configurato`); la scheda Sistema (`extras-admin.js`, `status.js`) ha il riquadro «Contatto di sicurezza» con campo e salvataggio; nuova `test/security-contact.test.js` (ruoli, recapiti sbagliati, archivio su disco, riavvio, prevalenza sull’ambiente, rimozione), aggiornate `test/securitytxt.test.js` e `test/security-txt.test.js`, documenti allineati; suite Node e build Docker verdi, pubblicata (`6b74392`, deploy `dep-dcn67l3bc2fs73esppo0`) e verificata live (`/healthz` 5.155.0, `/api/ping` 5.155.0, `/.well-known/security.txt` risponde senza `Contact` e dice che non è configurato, con `Expires` a un anno); CI verde (8 controlli, browser in 3m 52s, job 160097331977).
- **5.154.0** (24/12/2026): memoria dell’istanza visibile e stabile — `readiness.js` aggiunge `MEMORY_THRESHOLD_MB = 256` e `memoryInfo(usage)` (`rssMb`, `heapUsedMb`, `thresholdMb`, `over`, `warning`); `GET /opsz` porta `memory`, `/api/admin/system` lo espone in `metrics.memory` e `summary.memory`, e il pannello Sistema (`status.js`) ha la riga «Memoria dell’istanza» con RSS e heap in MB, stato «attenzione» e avviso oltre la soglia dichiarata di 256 MB; `sanitizeStateForClient` (`server.js`) non clona più l’intero archivio con `JSON.parse(JSON.stringify())` a ogni `/api/state`: copia in superficie e copia solo gli atleti e i pezzi toccati, lasciando l’archivio intatto; nuova `test/memory.test.js` (200 atleti, tetto API alzato per la prova, giri di riscaldamento e 100 letture di `/api/state`, server di prova senza JIT con `--jitless` e raccolta dei rifiuti con `--expose-gc` e `test/gc-hook.js` anche durante le letture, crescita di heap usato e RSS ≤ 5% fra inizio e fine, riga del pannello, `/opsz` e avviso oltre soglia); aggiornate `test/status.test.js` e `test/ops-probe.test.js`; `Docs/ADMIN.md` e `Docs/RUNBOOK.md` aggiornati; F-076 corretto in `test/activity-load.test.js` (atleta senza settimana per non dipendere dal giorno); suite Node e build Docker verdi, pubblicata (`59dd83d`, deploy `dep-dcn46n7b9u1s73df9rrg`) e verificata live (`/healthz` 5.154.0, `/api/ping` 5.154.0, `/opsz` con `memory` a 100.1 MB RSS / 12.5 MB heap e cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 3m 59s, job 160043326648).
- **5.153.0** (24/12/2026): tema e layout Pedale Bellariese — palette del club in `theme.js`/`app.css` (fondo carta `#EEF3F5`, blu cyano `#0066B3`, nero della scritta `#001319`, turchese `#1DBECF`, verde `#00FABC`, ambra avvisi `#92400E`, rosso `#A62C21`), `access.js` allineato e vecchie tavolozze rilette come la nuova, pannello «Colori del sito» con etichette nuove, `manifest.json`/`index.html` con sfondo `#EEF3F5` e icone nere/verdi, piano gara offline con gli stessi colori; caratteri Manrope e Barlow Condensed serviti da casa in `fonts/` (`@font-face`, `STATIC` in `server.js`, `COPY fonts` in `Dockerfile`, precache in `sw.js`); blocco `Tema Pedale Bellariese` in `app.css`: barra laterale nera da 252 px con voce attiva turchese, testata atleta scura e schede a pillola, titoli condensati maiuscoli, schede in vetro chiaro con luce in alto, comandi e campi a pillola, schede attive nere, tabelle, finestre e avvisi del club, striscia di Oggi scura, riepiloghi numerici condensati, accesso in scheda di vetro, ripieghi per trasparenza ridotta/contrasto alto/stampa; prove aggiornate e nuova `test/pedale-style.test.js`; suite Node e build Docker verdi, pubblicata (`91a5b1a`, deploy `dep-dcmkf2u0tbcc73dk5eeg`) e verificata live (`/healthz` 5.153.0, `/api/ping` 5.153.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 3m 34s, job 159568153688).
- **5.152.0** (24/12/2026): pulizia di ciò che nessuno usa — nuovo controllo statico `scripts/audit-unused.js` (in `Dockerfile` prima della suite e in `package.json` `check`): elenca e ferma la build su moduli JavaScript che nessun file carica, classi e id di `app.css` che nessuna vista nomina, token dichiarati e mai richiamati con `var()`, funzioni dichiarate e mai chiamate (le prove contano come uso) e residui del tema sparito (`data-theme`, `fc_theme`, `data-workspace`, `fc_workspace`, `FC.workspace`, `fc-workspace-change`); prova in `test/audit-unused.test.js`; tolti i rami morti di `FC.workspace()` (sempre `'classic'`) da `app.js` (`workspaceOverview`, `detailRoster`, scheda atleta persistente, «Impostazioni» dell’amministrazione, ascoltatore `fc-workspace-change`), `extras.js` (`plannedDaySummary`, `guidedDay`, riordini di Oggi, «Sicurezza accesso»), `extras-calendar.js` (`integratedWeek`, barra e cambio vista del calendario integrato), `extras-product.js` (`racePhases`, `refillCountdown`, `nowMinutes`, `raceStartMinutes`) e da `theme.js` (`workspace()`, token e alias mai usati); tolte `athleteIdsOf`, `consentOf` e `hashPass`; `app.css` perde 76 classi e 12 token senza uso; prove aggiornate (`test/ui.test.js`, `test/pannello-staff.test.js`, `test/oggi-tab.test.js`, `test/theme.test.js`, `test/theme-mode.test.js`, `test/channels.test.js`, `test/stylesheet.test.js`) e `Docs/DESIGN.md` allineato; suite Node e build Docker verdi, pubblicata (`af8e7fb`, deploy `dep-dcmjbc3bc2fs73c5vbt0`) e verificata live (`/healthz` 5.152.0, `/api/ping` 5.152.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 4m 22s, job 159525210615).
- **5.151.0** (24/12/2026): pannello dello staff rifatto con la grafica sola — `app.css`: blocco `Pannello dello staff` dopo le schede dell’atleta e prima della libreria, con soli token (nessun colore fisso né gradiente), barra laterale scura (`--panel`, `--panel-ink`, `--panel-muted`, `--panel-line`, `--panel-2`) con le voci del ruolo raggruppate come prima, riepiloghi uguali per tutti (`.workspace-metric` senza riquadro proprio del primo), righe e comandi da 44 px, ripiego sotto i 380 px; `app.js`: riepilogo atleta con barra condivisa (tolto il cerchio `workspace-energy-ring`), carichi dell’elenco con `data-load`, Inbox e revisione con classi comuni, amministrazione (Panoramica, Utenti, Sessioni, Backup, Manutenzione, Impostazioni, Registro, Integrità) senza stili in linea con `admin-row`, `admin-toolbar`, `admin-stack`, `admin-form`, `admin-check` e `notice notice-bad`, finestre di invito, profilo, backup e controllo copia con `modal-head`, `modal-actions`, `invite-result`; `extras-calendar.js`: barra, mese, elenco, libreria, finestra evento e sposta con `calendar-toolbar`, `calendar-filters`, `calendar-legend`, `calendar-event`, `cal-form-grid`, `cal-form-actions` e chip senza colore per tipo; `extras-governance.js` (accessi personali in `staff-row`, prova di ripristino e promemoria in `staff-fieldset`), `extras-admin.js`, `extras-invites.js`, `extras-health.js` (pannello «Colori del sito») ed `extras-product.js` (coda delle priorità) senza stili in linea; ruoli, esclusioni, filtri e comandi restano quelli provati; prova in `test/pannello-staff.test.js`; suite Node e build Docker verdi, pubblicata (`9b9f7e4`, deploy `dep-dcmh2pq9lscs73f79mlg`) e verificata live (`/healthz` 5.151.0, `/api/ping` 5.151.0, `/opsz` con cron, backup, backupRecent e snapshot verdi); CI verde (8 controlli, browser in 3m 57s, job 159439745457).
- **Allineamento del 22/12/2026 (telefono ↔ GitHub, 5.135.0)**: la copia locale,
  ferma a `de5b815` (5.116.0), è stata portata a `ee38dc3` con fast-forward (19
  commit, nessun conflitto); la roadmap della chat è tornata a 54/54; la regola
  permanente di allineamento è scritta in `AGENTS.md` §8 e ripetuta in
  `Docs/AGENT-HANDOFF.md`; `audit/STATE.md`, `audit/FINDINGS.md` e `WORKLOG.md`
  sono riallineati alla 5.135.0. Guardando la CI è emerso che il job `browser`
  è rosso dal 5.109.0 sulla prova «percorso prodotto»: registrato come
  **F-074** (aperto, S3, fronte A9) e il fronte A9 è tornato «difetti aperti».
  La produzione non dipende da quel job, quindi il rosso non ha fermato i
  rilasci: la copertura dell’interfaccia va ripristinata dal PC con Docker.
