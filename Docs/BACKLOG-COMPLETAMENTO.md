# Fuel Coach · backlog di completamento (riconciliato)

Registro delle attività **01–42**, delle evidenze e del lavoro manuale o esterno. Non è una roadmap operativa: la roadmap unica è [`ROADMAP.md`](../ROADMAP.md) (stato calcolato dal codice). La classificazione completa di passi e attività, la mappa degli ID, i doppioni e i limiti della verifica sono in [`RICONCILIAZIONE-ROADMAP.md`](RICONCILIAZIONE-ROADMAP.md). Il testo originale del 15/12/2026 è conservato in [`ARCHIVIO-BACKLOG-COMPLETAMENTO.md`](ARCHIVIO-BACKLOG-COMPLETAMENTO.md); il piano della stessa base è archiviato in [`PIANO-COMPLETAMENTO.md`](PIANO-COMPLETAMENTO.md). `CHANGELOG.md` e la storia (`WORKLOG`, handoff, `audit/STATE`, `MASTER-ROADMAP`) raccontano i rilasci, non sono liste di lavoro aperto.

Verifica del 31/12/2026 sulla versione 5.203.0, registrata con la versione 5.204.0. Un'attività è **completato e verificato** solo con la prova nel repository; un'evidenza esterna mancante (account, dispositivo, documento firmato, pilota, pagamento, SLA) lascia l'attività **implementato ma non verificato**, **aperto** o **bloccato da decisione** e non viene dichiarata completata.

Aggiornamento 5.205.0: registro delle formule e fixture **solo sintetiche** pronti ([FORMULE-E-SOGLIE.md](FORMULE-E-SOGLIE.md), [fixture-sintetiche-formule.json](pilota/fixture-sintetiche-formule.json)) e protocollo pilota esteso ([PIL-01/02](pilota/PIL-01-02-reclutamento-baseline.md)); nessun dato reale e nessuna validazione professionale o pilota eseguito, quindi gli esiti delle attività 10 e 38 restano invariati.

Aggiornamento 5.206.0: documento decisionale sul modello di distribuzione ([MODELLO-DISTRIBUZIONE.md](MODELLO-DISTRIBUZIONE.md)) con sintesi senza duplicati di M2-04, M3-06, M4-04, M5-01/M15-05, M5-02, M5-04, M5-05 e M15-04, opzioni A/B/C, costi, rischi e decisioni D-DIST-01–D-DIST-12 per il proprietario; verifica di consegna email/notifiche in ambiente di test con fornitori simulati (`test/distribution-delivery.test.js`). Nessuna decisione registrata, nessuna riscrittura del database, nessun pagamento/SLA/supporto implementato e nessuna comunicazione reale inviata; gli esiti delle attività collegate restano invariati.

Aggiornamento 5.207.0: centro assistenza in app (`support.js`, `routes/support.js`, `extras-support.js`): FAQ per ruolo nelle cinque categorie ricercabili e richiudibili, contatti configurati dall'amministratore, modulo di richiesta con categoria, descrizione e consenso facoltativo ai soli dati tecnici (senza dati di salute), richieste visibili al mittente e allo staff autorizzato con stato aperta/chiusa e rimozione con l'atleta cancellato. L'attività 30 resta **aperta**: restano da decidere e provare il canale umano, la persona responsabile e il tempo di risposta; il centro assistenza li può mostrare nei contatti ma non li inventa.

## 1. Esito per attività (01–42)

| ID | Attività | Esito | Evidenza / residuo |
|---|---|---|---|
| 01 | Stabilizzare Decisione settimanale su WebKit | implementato ma non verificato | fix F-058 in `app.js`, `test/ui.test.js`, `test/browser/product-staff-flow.js`; manca la ripetizione su Safari/iPhone reale e sul candidato |
| 02 | Unificare l'autorizzazione di approvazione gara | completato e verificato | D-01 confermata 15/12/2026, `access.canWeeklyDecision`, `routes/product.js`, `test/sec-04-07.test.js`, `test/product-http.test.js`, `test/race-priorities.test.js` |
| 03 | Censire schermate, azioni, menu e popup | aperto | `audit/MATRIX.md` copre le famiglie di rotte; manca la matrice di schermate, azioni, menu e popup con percorso, ruolo, breakpoint, stato e test |
| 04 | Creare il selettore globale e il contratto di composizione | obsoleto | sei temi superati dalla tavolozza sola 5.141.0; `theme.js`, `test/theme.test.js`, `test/contrast.test.js` |
| 05 | Realizzare i primi flussi in Scrivania e Performance | obsoleto | temi soppressi; UI unica con `test/schede-atleta.test.js`, `test/pannello-staff.test.js` |
| 06 | Completare Agenda e Confronto | obsoleto | temi soppressi; calendario e revisione nella UI unica (`extras-calendar.js`, `extras-product.js`, `test/calendar.test.js`, `test/review.test.js`) |
| 07 | Completare Endurance e Console | obsoleto | temi soppressi; gara e pannello nella UI unica (`extras-product.js`, `extras-admin.js`, `test/pannello-staff.test.js`) |
| 08 | Estendere e chiudere la copertura di tutte le viste | obsoleto | copertura dei sei temi superata; pulizia UI 5.152.0 e `scripts/audit-unused.js`; restano 03 e 39 |
| 09 | Rendere affidabile il giorno operativo | completato e verificato | `operational-day.js`, `test/remaining-meals.test.js` |
| 10 | Generare una proposta per i pasti rimanenti | implementato ma non verificato | `remainingMealsProposal`, `adaptation.js`, `test/remaining-meals.test.js`; fixture sintetiche delle soglie in `Docs/pilota/fixture-sintetiche-formule.json` (`SYN-PASTI-01`) e registro in `Docs/FORMULE-E-SOGLIE.md`; manca la validazione registrata del responsabile nutrizionale |
| 11 | Confermare e rendere visibile il nuovo piano | completato e verificato | `routes/coaching.js`, `coaching.js`, `extras-coaching.js`, `test/remaining-meals.test.js`, `test/coaching-http.test.js` |
| 12 | Guidare il profilo atleta e gli obiettivi | aperto | `primarySport`, `goal`, `onboardingSteps` (`test/onboarding.test.js`); mancano disponibilità/preferenze per sport e revisione qualificata |
| 13 | Offrire modelli riusabili di piano | completato e verificato | `/api/plan-templates`, UI `extras-governance.js`, `test/roles-matrix.test.js`, `test/workflows.test.js` |
| 14 | Unificare il percorso di registrazione | implementato ma non verificato | diario rapido, barcode, preferiti, recenti, ricette, porzioni e offline (`test/quick-log.test.js`, `test/barcode-arricchito.test.js`, `test/portions.test.js`, `test/offline-durable.test.js`, `test/queue.test.js`); manca la misura one-handed |
| 15 | Curare e rendere misurabile il catalogo | implementato ma non verificato | Open Food Facts, USDA, libreria locale, filtri e confronto (`test/data.test.js`, `test/food-filter-compare.test.js`, `test/portions.test.js`); mancano prodotti reali, copertura/tempo, licenze e barcode su telefono fisico |
| 16 | Portare le ricette dalla libreria al pasto | implementato ma non verificato | `recipes.js`, `extras-recipes.js`, scala, allergeni, spesa e stampa (`test/recipes.test.js`, `test/recipe-search.test.js`, `test/shopping-departments.test.js`); manca il catalogo curato con fonti autorizzate |
| 17 | Riconciliare calendario, attività e import | implementato ma non verificato | `calendar.js`, `integrations.js`, import FIT/TCX/CSV, `test/calendar.test.js`, `test/integrations.test.js`, `test/sync.test.js`; mancano prove su fonti reali |
| 18 | Collaudare e consolidare i connettori presenti | implementato ma non verificato | Strava, Intervals.icu e Garmin hanno codice e test (`test/oauth.test.js`, `test/sync.test.js`, `test/garmin-health.test.js`); mancano account autorizzati reali |
| 19 | Verificare e integrare TrainingPeaks | bloccato da decisione | import file disponibile; connettore diretto bloccato da accesso e condizioni del fornitore |
| 20 | Verificare e integrare Wahoo e JOIN | bloccato da decisione | import file disponibile; connettori diretti bloccati da accessi distinti e condizioni |
| 21 | Preparare la gara collegandola al percorso | completato e verificato | `product.js` `cleanRace`, `gpx.js`, `routes/product.js`, `test/product.test.js`, `test/product-http.test.js`, `test/race-versions.test.js`, `test/gpx.test.js` |
| 22 | Mostrare la prossima azione durante la gara | implementato ma non verificato | countdown, fasi, checklist e copia offline in `extras-product.js`, `sw.js`; manca la modalità aereo su iOS/Android reali |
| 23 | Fare il consuntivo della gara | aperto | esistono piano, Diario, attività e report; manca il consuntivo gara previsto/registrato con modifica, duplicato, interruzione e versione |
| 24 | Offrire una coda staff con motivazioni | completato e verificato | `attentionQueue`, `inboxQueue`, UI Inbox, `test/attention.test.js`, `test/attention-queue-load.test.js`, `test/queue.test.js`, `test/coaching-http.test.js` |
| 25 | Collegare note e report alle decisioni | completato e verificato | nota settimanale, commento pasto, memoria coach, messaggi e report (`test/week-note.test.js`, `test/meal-note.test.js`, `test/coach-memory.test.js`, `test/insights.test.js`); attribuzione piena dipende da `M4-04` |
| 26 | Definire e provare i confini dei team | bloccato da decisione | gruppi e isolamento atleta (`test/isolation-proof.test.js`); confine legato a `M5-01`/`M2-04` |
| 27 | Applicare un piano collettivo con eccezioni | completato e verificato | `/api/groups/plan`, UI, `test/group-plan.test.js` |
| 28 | Consegnare flussi chef e buffet | aperto | lista spesa aggregata gruppo/chef fatta (`test/group-shopping.test.js`); mancano vista chef e flusso buffet |
| 29 | Rendere il percorso guidato misurabile | implementato ma non verificato | focus, progresso e medaglie (`test/focus-medals.test.js`); manca la prova di completamento/ripresa/cambio focus nel pilota |
| 30 | Offrire guida e passaggio a supporto umano | aperto | guide (`GUIDA-COACH.md`, `RUNBOOK.md`, `SENZA-EMAIL.md`) e centro assistenza in app con FAQ per ruolo, contatti configurabili e richieste con stato (`test/support.test.js`, `test/support-http.test.js`, `test/support-ui.test.js`); mancano canale, responsabile e tempo di risposta concordati |
| 31 | Evolvere l'assistente AI con contesto autorizzato | implementato ma non verificato | ambiti, proposte, conferma, conflitti, memoria, pasti e ricette da foto, lettura seduta (`test/ai*.test.js`, `test/meal-estimate.test.js`, `test/recipe-photo-ai.test.js`); manca la prova con provider reale |
| 32 | Collaudare notifiche, inviti e recupero account | implementato ma non verificato | `mailer.js`, `channels.js`, `push.js`, inviti, passkey e recupero con test; manca la consegna reale su destinatario autorizzato e iOS/Android |
| 33 | Rendere verificabile l'allineamento dei servizi | aperto | `scripts/sync-status.js` esiste; mancano chiavi, registro live e prova di divergenza |
| 34 | Ripristinare uno snapshot storico su QA | implementato ma non verificato | `backup-kit.js`, script, workflow e `test/independent-backup.test.js`; manca l'ambiente isolato reale con tempo misurato |
| 35 | Verificare disponibilità, cron e capacità | implementato ma non verificato | monitor, sonde, backup e cron con test; mancano prova live, avvio a freddo e carico (Render sospeso dal billing) |
| 36 | Chiudere privacy, consensi, esportazione e cancellazione | aperto | codice verificato (`test/health-consent-http.test.js`, `test/governance.test.js`, `test/tombstone.test.js`, `test/fieldcrypto.test.js`); bozze DPIA/registro; mancano DPIA formale, ruoli, DPA e registro violazioni |
| 37 | Consolidare permessi e audit per persona | implementato ma non verificato | account staff, permessi, audit CSV e revoca sessioni con test; resta la decisione `M4-04` e la prova QA di ruoli combinati |
| 38 | Condurre il pilota osservato | bloccato da decisione | protocollo pronto (`Docs/PILOT.md`, `Docs/pilota/`), registro formule e fixture sintetiche (`Docs/FORMULE-E-SOGLIE.md`, `Docs/pilota/fixture-sintetiche-formule.json`) e consenso alla revisione in bozza; mancano reclutamento, consenso firmato, decisioni D-02–D-05, DPIA e persone |
| 39 | Collaudare accessibilità, prestazioni e aggiornamento | implementato ma non verificato | test browser automatici (`test/browser/ci/*`) e statici; mancano dispositivi reali, lettori di schermo, zoom, upgrade e cache |
| 40 | Definire la consegna commerciale, se prevista | bloccato da decisione | `COMMERCIAL.md` e `CONSEGNA.md` come bozze; mancano modello, contratto, pagamenti, supporto, uscita e continuità |
| 41 | Validare l'uso al ristorante | aperto | piatto salvato verificato (`test/dish.test.js`, `M15-07`); mancano menu campione, revisione e banca dati/fornitore `M15-04` |
| 42 | Chiudere parità, rilascio e handoff | aperto | attività composita; dipende da 01–41, decisioni del titolare e verifica live |

## 2. Registro delle attività aperte o non verificate

| ID | Esito | Priorità | Responsabile/ruolo | Codice verificabile / accettazione | Lavoro manuale / evidenza esterna | Dipendenze |
|---|---|---|---|---|---|---|
| 01 | implementato ma non verificato | P1 | QA/Operations con Dev | Fix F-058, `test/ui.test.js`, `test/browser/product-staff-flow.js`; un clic apre il modulo, conserva la bozza e produce una decisione | Ripetere a freddo e sotto aggiornamento su WebKit/Safari e dispositivo reale | suite browser sul candidato |
| 03 | aperto | P2 | Dev con QA | Matrice di schermate, azioni, menu e popup con accesso, percorso, ruolo, breakpoint, stato e test; duplicati etichettati | Revisione del titolare sulle voci da rimuovere | UI unica stabile; `audit/MATRIX.md` come base |
| 10 | implementato ma non verificato | P1 | Responsabile nutrizionale con Dev | `remainingMealsProposal` e casi limite in `test/remaining-meals.test.js`; fixture sintetiche in `Docs/pilota/fixture-sintetiche-formule.json` (`SYN-PASTI-01`); proposta motivata, parziale dichiarata, dati mancanti elencati | Validazione registrata delle soglie e del registro `Docs/FORMULE-E-SOGLIE.md`, comprese proposte impossibili; nessun dato reale | 09; D-01; verifica del professionista |
| 12 | aperto | P1 | Titolare e Responsabile nutrizionale con Dev | Sport, disponibilità e preferenze; obiettivi e metodo espliciti; profilo incompleto senza azzerare il diario | Revisione qualificata di metodo e vincoli; prova delle tipologie di atleta | 09; pilota 38 |
| 14 | implementato ma non verificato | P1 | UX/Titolare con Dev | Flusso unico da Piano e Diario con ricerca, barcode, preferiti, recenti, ricetta, alimento personale, porzione e offline; test dedicati | Misurare passaggi e tempo in una prova con una mano nel pilota | 09; 15; 16; 39 |
| 15 | implementato ma non verificato | P1 | Responsabile nutrizionale e QA con Dev | Fonti Open Food Facts, USDA e locale; filtri, confronto, porzioni e fallback con test | Prodotti reali del mercato, copertura e tempo misurati, licenze, barcode su telefono fisico | 14; 16 |
| 16 | implementato ma non verificato | P1 | Responsabile nutrizionale con Dev | Ricette, scala, allergeni, unità, spesa e stampa con test | Catalogo curato con fonti autorizzate e prova di stampa nel pilota | 13; 14; 15 |
| 17 | implementato ma non verificato | P1 | Dev con QA/Operations | Unione pianificato/svolto e import FIT/TCX/CSV, unità, fuso, duplicati e correzioni con test | Prova con fonti reali autorizzate, API in ritardo e rettifiche locali | 09; 18 |
| 18 | implementato ma non verificato | P1 | Titolare e QA/Operations | Strava, Intervals.icu e Garmin con chiave personale: autorizzazione, sync, refresh, revoca, stato, ultima riuscita con test | Account reali autorizzati per ciascun fornitore; aggiornare guida e matrice | 17; accessi provider |
| 19 | bloccato da decisione | P2 | Titolare con fornitore | Import file resta il percorso provato | Accesso, condizioni, sandbox e consenso di TrainingPeaks; prova QA | 17; decisione fornitore |
| 20 | bloccato da decisione | P2 | Titolare con i fornitori | Import file resta il percorso provato | Accessi distinti Wahoo e JOIN, condizioni e prova QA | 17; decisioni fornitori |
| 22 | implementato ma non verificato | P1 | QA/Operations con Dev | Countdown, fasi, checklist, copia offline e versione con test | Modalità aereo su iOS e Android reali, prima/durante/dopo gara, fuso e orario passato | 21; 39 |
| 23 | aperto | P2 | Dev con Responsabile prodotto | Consuntivo gara previsto/registrato; distinzione tra spunte, Diario e attività; modifica, duplicato, interruzione | Prova con gara reale o fixture concordate e passaggio al coach | 21; 22; 17 |
| 26 | bloccato da decisione | P2 | Titolare | Gruppi, assegnazioni e isolamento atleta esistono | Scegliere il confine installazione/cliente; per SaaS provare isolamento e sostituzione membro | M2-04; M5-01; 02; 37 |
| 28 | aperto | P2 | Titolare con Responsabile nutrizionale e Dev | Lista spesa aggregata gruppo/chef con allergeni già coperta | Vista chef con quantità, ricette, varianti e allergeni; flusso buffet e ritorno al Diario; prova da telefono | 16; 27 |
| 29 | implementato ma non verificato | P1 | Titolare con Dev | Focus, progresso, medaglie e dati mancanti con test | Prova di completamento, ripresa e cambio focus nel pilota | 12; 14; 38 |
| 30 | aperto | P1 | Titolare (canale/SLA) con Dev | FAQ per ruolo, ricerca, contatti e richieste con stato in app (`test/support.test.js`, `test/support-http.test.js`, `test/support-ui.test.js`) | Canale, persona responsabile e tempo di risposta; prova richiesta, risposta e chiusura | 24; 29; 38 |
| 31 | implementato ma non verificato | P1 | Dev con Titolare (provider/costi) | Ambiti, proposte, conferma, rifiuto, conflitti, memoria e lettura seduta con test | Provider reale con due atleti/ruoli; lingua, costi, fallback e consenso registrati | 11; 12; 30; 36 |
| 32 | implementato ma non verificato | P0 | Titolare con Operations e QA | Inviti, logout, recupero, revoca, preferenze, quiet hours, deduplica e Web Push con test | Consegna reale su destinatario QA autorizzato; iOS/Android e canale mancante | 02; 36; M3-06 |
| 33 | aperto | P1 | Operations con Titolare (chiavi) | `scripts/sync-status.js` come base | Registro unico con commit desktop/GitHub, Render, schema Supabase, domini, Resend e FreeMilk; prova di divergenza | 34; chiavi di lettura |
| 34 | implementato ma non verificato | P0 | Titolare con Operations | `backup-kit.js`, script, workflow e test coprono artefatto cifrato, integrità e QA isolato | Ambiente Supabase/Render isolato da snapshot storico; misurare ultimo dato, tempo e assenza di notifiche reali | 33; 35; M1-04 |
| 35 | implementato ma non verificato | P0 (P2 capacità commerciale) | Titolare con Operations | Monitor, sonde, backup, cron e soglie con test | Avviso reale per fermo, job mancante, backup scaduto, errore invii e deploy incompleto; avvio a freddo, carico e tempi | 33; 34; Render attivo e decisione M5-02 |
| 36 | aperto | P0 | Titolare con consulente privacy/DPO | Consenso, revoca, export, cancellazione e cifratura con test e documenti tecnici | DPIA formale, registro approvato, ruoli, DPA, registro violazioni e parere competente; prova su account sintetico | 26; 38; decisioni D-PR-01–D-PR-11 |
| 37 | implementato ma non verificato | P2 | Titolare con Dev | Permessi, audit per persona, CSV, sessioni e recupero con test | QA ruoli combinati, permessi negati, sessioni revocate, cambi ruolo; decisione M4-04 | 02; 33; M4-04 |
| 38 | bloccato da decisione | P1 | Titolare | Protocollo, metriche aggregate, template, registro formule e fixture sintetiche pronti; consenso alla revisione in bozza | Revisione professionale delle formule, reclutare, consenso, sessioni reali, 4/5 atleti attivi e mediana pasto; decisione continua/correggi/ferma | 08; 11; 14; 18; 22; 24; 32; 34–37; D-02–D-05; privacy |
| 39 | implementato ma non verificato | P1 | QA/Operations | Scenari browser automatici e test statici per accessibilità, responsive, affidabilità e ruoli | Dispositivi reali, lettori di schermo, zoom, testo ingrandito, upgrade, cache, logout e offline | 08; 32; flussi in rollout |
| 40 | bloccato da decisione | P2 | Titolare | Consegna e pacchetto in `CONSEGNA.md` e `COMMERCIAL.md` | Modello, supporto, uscita, continuità, contratti, fatturazione e accessi; prova acquisto/disdetta/pagamento fallito se si vende | 26; 34–38; M5-01; M5-02; M5-04; M5-05 |
| 41 | aperto | P3 | Titolare con Responsabile nutrizionale | Salvataggio piatto una volta con `test/dish.test.js` e `product.cleanDish` | Menu campione, revisione alimento/porzione, salvataggio volontario e alternativa accessibile | 14; 15; 16; 31; M15-04 |
| 42 | aperto | P1 | Titolare con Dev | Prove del commit, CI, rollout, verifica live e handoff ripetibile | Decisione sui bloccanti o equivalente approvato con prova; consegna a un altro agente | 01–41 secondo il perimetro concordato |

## 3. Attività obsolete e sostituzioni

| ID | Attività storica | Sostituzione / prova corrente |
|---|---|---|
| 04 | selettore globale e contratto dei sei temi | tavolozza sola 5.141.0 (`theme.js`, `test/theme.test.js`, `test/contrast.test.js`) |
| 05 | primi flussi Scrivania e Performance | UI unica 5.143–5.151/5.177 (`test/schede-atleta.test.js`, `test/pannello-staff.test.js`) |
| 06 | Agenda e Confronto per tema | UI unica (`extras-calendar.js`, `extras-product.js`, `test/calendar.test.js`, `test/review.test.js`) |
| 07 | Endurance e Console per tema | UI unica (`extras-product.js`, `extras-admin.js`, `test/pannello-staff.test.js`) |
| 08 | copertura di tutte le viste nei sei temi | pulizia 5.152.0 e `scripts/audit-unused.js`; restano 03 e 39 |

## 4. Incrocio con la roadmap preesistente

Le voci aperte storiche erano 12: `M1-03`, `M1-04`, `M2-04`, `M3-06`, `M4-03`, `M4-04`, `M5-01`, `M5-02`, `M5-04`, `M5-05`, `M15-04` e `M15-05`. Dopo la verifica, `M15-05` è risultato duplicato di `M5-01` ed è stato ritirato; le altre restano gli stessi ID. La mappa completa è in [`RICONCILIAZIONE-ROADMAP.md`](RICONCILIAZIONE-ROADMAP.md) §10 e l'incrocio originale è conservato in [`ARCHIVIO-BACKLOG-COMPLETAMENTO.md`](ARCHIVIO-BACKLOG-COMPLETAMENTO.md).

| Voci ROADMAP | Attività del registro | Note |
|---|---|---|
| M1-03, M1-04 | 34, 35 | monitor e ripristino QA: codice e test ci sono, manca la prova esterna |
| M2-04 | 26, 37, 40 | isolamento cliente/team legato alla decisione sul modello di vendita |
| M3-06 | 32 | canali: codice e test, manca la consegna reale |
| M4-03, M4-04 | 36, 37 | DPIA/registro e decisione sull'attribuzione per persona |
| M5-01, M5-02, M5-04, M5-05 | 30, 35, 40 | modello di vendita, hosting, supporto, pagamenti e SLA |
| M15-04 | 41 | menu ristorante e diritto d'uso della banca dati |
| M15-05 | M5-01 | duplicato ritirato; il requisito resta su M5-01 |

## 5. Comandi e prove

- Locale con fixture separate: `npm run offline`; il [runbook di allineamento](SVILUPPO-E-ALLINEAMENTO.md) descrive porta, dati e lavoro disconnesso.
- Controlli del repository: `npm run check`, `node --test test/*.test.js`, `node scripts/coverage.js`, `node scripts/audit-plan.js --check`, `node scripts/audit-routes.js --check`, `node scripts/roadmap.js --check` e `node scripts/package.js --check`.
- Browser: `npm ci --prefix test/browser`, `npm exec --prefix test/browser -- playwright install chromium webkit` e `npm test --prefix test/browser`; registrare motore, viewport, ruolo, dati di prova e stato della rete.
- Rilascio: CI sullo SHA esatto, build e commit live Render, `GET /healthz`, controllo della copia Desktop pulita, stato dei servizi pertinenti e prova QA della funzionalità; conservare artefatti sintetici o oscurati e il riferimento al ritorno alla release precedente.
- Prova esterna: scrivere nel registro solo l'esito osservato, con data, ambiente autorevole, account o destinatario autorizzato e riferimento all'evidenza; non dedurre una consegna, un ripristino o una firma dalla presenza del codice o di un test simulato.
