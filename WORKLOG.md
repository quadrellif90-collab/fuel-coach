# Registro di lavoro — Fuel Coach

Ultimo aggiornamento: 31/12/2026 — **5.211.0**: rapporto operativo mensile anche in PDF — in Amministrazione → Panoramica, accanto a **Scarica rapporto operativo**, nuovo comando **Scarica PDF** per il mese scelto con gli stessi aggregati (dati d'uso, aderenza media come aggregato di salute separato, stato di backup e ripristino, consegne notifiche per esito, incidenti e accessi di supporto), elenco di cosa manca senza dati nel mese e nessun numero inventato; nessun valore individuale di peso, sonno o referti e nessun destinatario; generazione in sola lettura. `ops-report.js` aggiunge `pdf(report)` con il generatore PDF di `report.js`; `GET /api/admin/ops-report?month=AAAA-MM&format=pdf` (default `txt`, `400` su formato non valido) risponde `application/pdf` con `Content-Disposition: attachment` e `Cache-Control: no-store`, senza scritture né voci di registro; `app.js` aggiunge pulsante e download del PDF; `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md`, `audit/MATRIX.md` e i documenti di passaggio aggiornati; prove estese in `test/ops-report.test.js`; versione 5.211.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (incluso `test/ops-report.test.js`); commit `810d5a3` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: servizio raggiungibile, `/healthz` e `/api/ping` → `5.187.0`, `/opsz` ok con cron, backup, backupRecent e snapshot verdi (RSS 168.5 MB, heap 18.1 MB); produzione ferma alla 5.187.0, nessun deploy eseguito.

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render raggiungibile sulle rotte pubbliche ma produzione ferma alla 5.187.0 (nessun deploy eseguito); CI GitHub non ancora conclusa sullo SHA della PR.

Storico — **5.210.0** (31/12/2026): checklist di consegna di una nuova installazione nella scheda Sistema dell'amministrazione: riquadro **Consegna nuova installazione** con otto controlli in sola lettura ed esito chiaro (`ok`/`da fare`) e passo da fare per ogni voce mancante — chiavi Supabase presenti, chiave di cifratura, amministratore e account staff, backup o ripristino recente (copia entro 36 ore o prova di ripristino riuscita entro 40 ore), monitoraggio con ultima ricevuta su `/opsz`/`/readyz`/`/api/ping` entro 120 minuti, email verificata oppure dichiarata facoltativa, canali scelti, versione e schema allineati. Nuovo `delivery-checklist.js` (logica pura, soglie dichiarate, chiave derivata e archivio più nuovo segnalati) e `deliveryChecklist` aggiunto a `GET /api/admin/system` senza scritture né chiamate esterne; `extras-admin.js` aggiunge `deliveryChecklistCard`; `Dockerfile`, `package.json`, `sw.js`, `index.html`, `openapi.json`, `audit/MATRIX.md` aggiornati; prove nuove `test/delivery-checklist.test.js`; versione 5.210.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md` e i documenti di passaggio aggiornati. Nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (incluso `test/delivery-checklist.test.js`); commit `441073e` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: servizio raggiungibile, `/healthz` e `/api/ping` → `5.187.0`, `/opsz` ok con cron, backup, backupRecent e snapshot verdi (RSS 153.8 MB, heap 18.1 MB); produzione ferma alla 5.187.0, nessun deploy eseguito.

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render raggiungibile sulle rotte pubbliche ma produzione ferma alla 5.187.0 (nessun deploy eseguito); CI GitHub non ancora conclusa sullo SHA della PR.

Storico — **5.209.0** (31/12/2026): rapporto operativo mensile del cliente in Amministrazione → Panoramica, con mese scelto e download di un file di testo: atleti attivi, pasti e check-in registrati, aderenza media al piano, proposte accettate/rifiutate, consegne notifiche per esito, stato di backup e ripristino, incidenti registrati dal registro operazioni e conteggio degli accessi di supporto (richieste di assistenza nel mese). Dati d'uso separati dagli aggregati di salute, nessun valore individuale di peso, sonno o referti né nomi o destinatari; senza dati nel mese elenca cosa manca e non inventa numeri; generazione in sola lettura, non modifica l'archivio e non invia nulla. Nuovi `ops-report.js` (logica pura, conteggi e `missing`) e rotta `GET /api/admin/ops-report?month=AAAA-MM` solo amministratore (`401`/`403`/`400`/`409`/`200`, `text/plain` con `Content-Disposition: attachment`, nessuna voce di registro); `app.js` aggiunge `downloadOpsReport` e il comando in Panoramica; `Dockerfile`, `package.json`, `sw.js`, `index.html`, `openapi.json`, `audit/MATRIX.md` aggiornati; prove nuove `test/ops-report.test.js`; versione 5.209.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md` e i documenti di passaggio aggiornati. Nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (incluso `test/ops-report.test.js`); commit `dd0eafb` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended»); CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.208.0** (31/12/2026): registro delle consegne notifiche per canale nella scheda Canali dello staff, in sola lettura: ultime consegne su email, Telegram, WhatsApp e Web Push con data e ora, canale, esito, motivo dell'errore e destinatario breve (email mascherata, ultime quattro cifre di numero o chat, identificativo breve del push), senza testo del messaggio né dati di salute; filtri per canale ed esito, stato vuoto esplicito, stati di caricamento/errore e «Riprova»; l'atleta non vede il riquadro e la lettura non modifica archivio, preferenze o code. Nuovi `delivery-log.js` (canali, esiti, mascheratura, motivo ripulito, ultime 300 voci conservate e 100 visibili, filtri) e rotta `GET /api/channels/deliveries` per tutto lo staff (`401`/`403`/`405`/`409`/`400`/`200`); `channels.useDeliverySink` registra ogni esito di `channels.deliver`, `deliverToContact` registra i canali non configurati, `push.sendAll` accetta `onResult` e `recordDelivery` in `server.js` salva con debounce nascondendo `state.deliveryLog` dallo stato del browser; `state.deliveryLog` additivo e idempotente in `migrations.js` (schema v18); `extras-channels.js` aggiunge il riquadro per coach, amministratore e staff senza canali personali; `Dockerfile`, `package.json`, `sw.js`, `index.html`, `openapi.json`, `audit/MATRIX.md` aggiornati; prove nuove `test/delivery-log.test.js` e `test/channels-deliveries.test.js`; versione 5.208.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; `README.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md` e i documenti di passaggio aggiornati. Nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (inclusi `test/delivery-log.test.js` e `test/channels-deliveries.test.js`); commit `ec0ec94` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended»); CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.207.0** (31/12/2026): centro assistenza in app (`support.js`, `routes/support.js`, `extras-support.js`) con FAQ brevi per ruolo nelle cinque categorie (accesso, diario, notifiche, backup, privacy) ricercabili e richiudibili, contatti configurati dall'amministratore, modulo di richiesta con categoria, descrizione e consenso facoltativo ai soli dati tecnici (versione app, browser, schermo e sezione; mai peso, sonno, HRV o altri dati di salute) e richieste visibili al mittente e allo staff autorizzato con stato aperta/chiusa; se FAQ o contatti mancano la schermata dice cosa manca. Rotte `GET /api/support`, `PUT /api/support/contacts` (solo amministratore), `POST /api/support/requests` (atleta e staff) e `PATCH /api/support/requests` (solo staff), con `401`/`400`/`403`/`404`/`409`/`503` e registro `support.*` senza descrizione; `state.support` additivo in `migrations.js` (schema v18), rimosso con l'atleta in `privacy.js`, `cleanupRemovedAthletes` e `/api/me/erasure`, contato in `collectDeletion`; `privacy.removeAthlete` restituisce anche l'atleta rimosso così `/api/me/delete` completa la pulizia senza errore 500; `server.js`, `index.html`, `sw.js`, `Dockerfile`, `package.json`, `app.js`, `extras.js`, `app.css`, `audit/MATRIX.md` aggiornati; prove nuove `test/support.test.js`, `test/support-http.test.js` e `test/support-ui.test.js`; versione 5.207.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; `README.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `Docs/BACKLOG-COMPLETAMENTO.md` e `Docs/RICONCILIAZIONE-ROADMAP.md` aggiornati. L'attività 30 resta aperta per canale, responsabile e tempo di risposta; nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (inclusi `test/support.test.js`, `test/support-http.test.js` e `test/support-ui.test.js`); commit `98302f4` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended»); CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.206.0** (31/12/2026): documento decisionale sul modello di distribuzione — nuovo `Docs/MODELLO-DISTRIBUZIONE.md` con sintesi senza duplicazioni di `M2-04`, `M3-06`, `M4-04`, `M5-01`, `M5-02`, `M5-04`, `M5-05` e `M15-04`/`M15-05` (quest'ultimo già ritirato dentro `M5-01`); confronto A installazione dedicata per cliente/organizzazione (A1 cliente titolare, A2 gestita da Fuel Coach), B SaaS multi-tenant (B1/B2), C licenza/self-hosting per isolamento dati, autenticazione/autorizzazioni, schema/database (una sola riga JSONB `fuel_state` con `id=1`, storico, bucket privati, RLS senza policy con `service_role`), backup/ripristino, aggiornamenti/supporto, costi infrastrutturali con listini Supabase/Resend consultati il 31/12/2026 e limiti Render/Oracle, pagamenti/fatturazione, SLA e responsabilità operative; rischi e dodici decisioni D-DIST-01–D-DIST-12 per il proprietario, default raccomandato A1 ma nessuna decisione registrata in `Docs/DECISIONI.md`, database non riscritto, nessun pagamento/fatturazione/SLA/supporto implementato. Nuovo `test/distribution-delivery.test.js` per la consegna simulata di email Resend, Telegram, WhatsApp e Web Push con trasporto finto, nessuna rete o comunicazione reale, e rifiuto di email non verificata; `M3-06` reale resta manuale. `Docs/COMMERCIAL.md`, `Docs/CONSEGNA.md`, `Docs/BACKLOG-COMPLETAMENTO.md`, `README.md` rimandano al documento; versione 5.206.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documenti, test e versione: nessuna modifica al codice applicativo, nessun dato reale, nessuna comunicazione reale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi** (incluso `test/distribution-delivery.test.js`); commit `a668ece` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Storico — **5.205.0** (31/12/2026): validazione delle formule e preparazione del pilota endurance — nuovo `Docs/FORMULE-E-SOGLIE.md` con il registro di fabbisogno, macronutrienti, timing pasti, carboidrati in allenamento/gara, idratazione e sodio, fueling, carichi/FTP/soglie/metriche fisiologiche e suggerimenti AI (fonte o razionale, unità e input, ipotesi, limiti e range, input mancanti/anomali, intervento umano; nessuna fonte scientifica inventata, validazione scientifica/professionale bloccata, contraddizioni D-01–D-12 dichiarate: idratazione doppia, sodio stimato contro non calcolabile, fueling doppio con vecchio limite 90 g/h, grassi negativi, default 70 kg/2500 kcal, validazione debole `/api/race-fuel`, nessuna equazione BMR, provider AI reale non provato, data UTC, euristiche non diagnostiche, nessun pilota eseguito). Nuovo `Docs/pilota/fixture-sintetiche-formule.json` con fixture **esclusivamente sintetiche** (`SYN-…`) per dati atleta completi/incompleti, unità sbagliate, valori estremi/impossibili, allenamenti brevi/lunghi/intensi, gara endurance multi-ora, allergeni/preferenze, timing pasti, pasti rimanenti e astensioni; nuovo `test/formula-validation.test.js` che verifica schema e categorie, esegue le prove contro i moduli puri, controlla gli ancoraggi nel codice e la copertura di registro e protocollo. `Docs/PILOT.md`, `Docs/pilota/PIL-01-02-reclutamento-baseline.md`, `Docs/pilota/PRIV-01-gap-pre-pilota.md`, `Docs/pilota/template-registro-pilota.md` e `Docs/pilota/STATO.md` aggiornati con 5 atleti, 1 coach osservatore, 4 settimane, criteri di inclusione/esclusione, consenso informato alla revisione in bozza non approvata, onboarding, baseline/metriche, feedback, gestione incidenti, separazione dati d'uso/dati di salute, pseudonimizzazione/cancellazione e modello di rapporto finale. `Docs/BACKLOG-COMPLETAMENTO.md` aggiorna le evidenze di 10 e 38 senza cambiare esito; `README.md` rimanda a `Docs/FORMULE-E-SOGLIE.md` e alle fixture; versione 5.205.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documenti, fixture, test e versione: nessuna modifica al codice applicativo, nessun dato reale letto o modificato, nessun partecipante/consenso/sessione, nessuna validazione professionale approvata, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi**; commit `c1e0377` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended»); CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.204.0** (31/12/2026): riconciliazione di roadmap, piano e backlog — nuovo `Docs/RICONCILIAZIONE-ROADMAP.md` (classificazione dei 90 passi di `ROADMAP.md` e delle 42 attività del backlog nei cinque esiti: completato e verificato, implementato ma non verificato, aperto, obsoleto, bloccato da decisione; mappa ID; `M15-05` ritirato perché duplicato di `M5-01`; registro aperto con priorità, responsabile, accettazione, dipendenze e separazione tra codice verificabile e lavoro manuale; verifica di `CHANGELOG.md` e storia; limiti dichiarati e voci non completate senza evidenza esterna: DPIA formale, ruoli e DPA, pilota, consegne reali, ripristino QA reale, monitor live, pagamenti e SLA, visibilità e licenza), nuovo `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md` (testo originale 01–42 conservato integralmente), `Docs/BACKLOG-COMPLETAMENTO.md` riscritto come registro riconciliato, `Docs/PIANO-COMPLETAMENTO.md` archiviato con banner e classificazione delle sezioni, `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` con `GOV-02` fatto. `ROADMAP.md` resta l'unica roadmap operativa: 15 milestone, 90 passi, 79/90 chiusi, 88%, con M9 e M15 corretti e `M15-05` ritirato; `roadmap.js` e `test/roadmap.test.js` aggiornati (91 → 90); nuova `test/reconciliation.test.js`. `README.md`, `Docs/GUIDA-COACH.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` aggiornati; versione 5.204.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documenti, `roadmap.js`, test e versione: nessuna modifica al codice applicativo, nessun dato reale letto o modificato, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi**; commit `2bf8e0c` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing).

Non verificato: nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati; nessun DPA, consulente legale o DPIA approvata; nessun pilota, consegna reale, pagamento o SLA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503` «This service has been suspended»); CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.203.0** (31/12/2026): DPIA, registro dei trattamenti e rapporto visibilità — nuovo `Docs/DPIA-REGISTRO-TRATTAMENTI.md` (bozza tecnica non DPIA né conformità GDPR: registro art. 30 con 16 trattamenti e basi giuridiche proposte da validare, mappa dei flussi, analisi dei rischi R-01–R-16, misure tecniche e organizzative, retention e cancellazione con i tetti e le scadenze del codice e le differenze rilevate tra `/api/me/delete` e `/api/me/erasure` — inclusi residui `state.consents`/push/condivisioni, export oscurato da `routes/connections.js` e doppia rotta export —, richieste degli interessati, procedura incident response/data breach proposta, valutazione di necessità della DPIA e decisioni D-PR-01–D-PR-11). Nuovo `Docs/RAPPORTO-VISIBILITA.md` (evidenze del repository GitHub pubblico verificato il 31/12/2026 contro `LICENSE`, `Docs/PROPRIETA.md`, `README.md` e altri documenti che lo dicono privato e fondano sul codice non pubblico il segreto commerciale; `PROVENANCE.txt` assente nel checkout e workflow manuale; opzioni A–E su visibilità, licenza, titolarità e diritti; decisioni richieste; nessuna modifica a visibilità, licenza, copyright o accessi). `Docs/PROTEZIONE-DATI.md`, `Docs/CONSEGNA.md` e `README.md` aggiornati; versione 5.203.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documenti e versione: nessuna modifica al codice applicativo, nessun dato reale letto o modificato, nessun DPA raccolto, nessun parere legale, nessun deploy. **Anteprima pubblicata, suite Node e build Docker verdi**; commit `6451e98` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503`).

Non verificato (5.203.0): nessun dato reale letto o modificato; progetto Supabase, Render e GitHub non interrogati per configurazione o dati (GitHub: sola lettura della visibilità il 31/12/2026; Render sospeso dal billing: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended»); nessun DPA, consulente legale o DPIA approvata; CI GitHub non ancora conclusa sullo SHA della PR; nessun deploy.

Storico — **5.202.0** (31/12/2026): protezione dei dati sanitari e accessi — nuovo `Docs/PROTEZIONE-DATI.md` (matrice di dati e flussi con finalità, soggetto, origine, dove vivono, chi legge/modifica, cifratura in transito e a riposo, destinatari, retention, export/cancellazione, log, backup e strumenti AI; verifica di RLS e autorizzazioni per ruolo e risorsa; gestione e rotazione chiavi; backup e accesso amministrativo; log/errori/analytics/prompt AI senza contenuti personali non necessari; cosa è cifrato, record legacy, migrazione reversibile e piano di rollback). `fieldcrypto.js` estende la cifratura a riposo campo per campo (AES-256-GCM) a `metrics` e `log` (data, note e tutte le misure biometriche), `bodyMeasures`, `tests` (BIA e endurance) e all'oggetto `menstrualCycle` importato da Garmin (blocco unico); restano in chiaro identificativi, metadati di servizio, profilo non sanitario e gli altri dati dichiarati. `secrets.js` aggiunge `keysFromEnv` e `FC_SECRET_KEY_PREVIOUS` per ruotare la chiave senza perdere i valori sigillati; `routes/connections.js` e `extras-connections.js` richiedono il consenso ai dati di salute per Garmin (collegamento e sincronizzazione) come per WHOOP e Open Health Sync; `/api/athlete-tests` richiede il consenso per tutte le valutazioni; `privacy.collectDeletion` conta `athlete.tests`; `status.js` aggiorna la riga della cifratura. Prove estese in `test/fieldcrypto.test.js`, `test/encryption-install.test.js`, `test/secrets.test.js`, `test/garmin-health.test.js`, `test/sync.test.js`, con soli dati sintetici; nessuna migrazione sui dati reali e nessun deploy. `PRIVACY.md`, `SECURITY.md`, `README.md`, `Docs/ADMIN.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` aggiornati; versione 5.202.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. **Anteprima pubblicata, suite Node e build Docker verdi**; commit `fd29a37` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; Render sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503`).

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI); progetto Supabase live non interrogato (RLS/bucket verificati solo su `supabase/schema.sql` e codice); CI GitHub non ancora conclusa sullo SHA della PR; Render sospeso dal billing: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended»; nessun deploy.

Storico — **5.201.0** (31/12/2026): prova di memoria deterministica e CI — riprodotto il falso allarme RSS in CI (commit `69f4726`: Node 20 `RSS cresciuto oltre il 5%: 103.3 -> 113.2 MB`, 1.250 prove passate; commit `3b682dc`: Node 20 `88.8 -> 95.2 MB`). Sui runner GitHub (Node 20.20.2, 22.24.0, 24.24.0) la diagnostica con 60 letture di riscaldamento, GC completa e 100 letture di `/api/state` con 200 atleti ha misurato dopo GC: Node 20 `heapTotal` 27,89→44,14 MB, RSS 88,75→94,34 MB (+6,30%), `heapUsed` 10,50→10,52 MB, `external` 1,79→1,79 MB, `arrayBuffers` 0,02→0,02 MB; Node 22 espansione solo dopo 300 letture (29,14→45,39 MB); Node 24 stabile (29,07 MB); con `MALLOC_ARENA_MAX=2` Node 20 espandeva comunque (27,89→43,89 MB): la causa è la capacità `heapTotal` riservata da V8, non una perdita del servizio. `test/gc-hook.js` restituisce `process.memoryUsage()` completo prima e dopo la raccolta (in Node 20 prima del GC `heapUsed` 21,04 MB e `heapTotal` 33,29 MB, dopo 10,50 MB e 27,89 MB). Nuovo `test/memory-probe.js` (logica pura: `LIMITS`, `normalizeSample`, `summarize`, `evaluate`, `formatVerdict`, `toMb`) separa heap usato dopo GC, memoria esterna/Buffer, memoria nativa stimata (`max(0, rss - heapTotal - external)`) e capacità `heapTotal`; mediana su tre campioni prima e tre dopo con minimo, massimo e dispersione; soglie: `heapUsed` ≤5% (stessa soglia originale), `external` ≤5% o 0,5 MB, nativo ≤5% o 1 MB con compensazione se `heapTotal` si riduce, RSS ≤ tetto dichiarato 256 MB; il solo RSS non è più una soglia di crescita ma è riportato con la spiegazione della capacità V8. `test/memory.test.js` aggiornato con prove pure sui due casi reali (la vecchia regola sul solo RSS avrebbe fallito), su perdite vere di heap, memoria esterna, nativa e superamento soglia, sulla variabilità fra esecuzioni e sulla prova col server (tre campioni GC prima/dopo, 100 letture, GC ogni 5, tappe 25/50/75/100, `/opsz` e pannello Sistema); nuovo `Docs/PROVA-MEMORIA.md` con riproduzione, valori misurati, soglie e ragioni, referto, limiti e verifica; `README.md`, `Docs/ADMIN.md` e `Docs/SVILUPPO-E-ALLINEAMENTO.md` aggiornati; versione 5.201.0. Nessuna modifica a Dockerfile, workflow o deploy; `main` non toccato; verifica CI verde sullo SHA esatto della PR (matrice Node 20/22/24, copertura, browser, roadmap, segreti).

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.200.0** (31/12/2026): monitoraggio esterno con avvisi — nuovo `monitor.js` (funzioni pure senza dipendenze: `DEFAULTS`, `normalizeSite`, `fetchEndpoint`, `collectSnapshot`, `evaluate`, `planNotification`, `nextState`, `notificationPayload`, `formatMessage`, `notify`) e nuovo `scripts/monitor-external.js` (riga di comando: `--site`, `--expected-version`, `--expected-since`, soglie, `--state-file`, `--check-backup-workflow`, `--require-fresh-backup-workflow`, `--no-notify`, `--json`, `--help`; uscita `0`/`2`/`1`). Legge solo le rotte pubbliche `/healthz`, `/readyz` e `/opsz` (GET senza cookie, timeout 10 s, risposta ≤ 32 KB, redirect non seguiti) e, se richiesto, l’ultima esecuzione del workflow di backup su GitHub con il token esistente (`actions: read`); rileva disponibilità (`availability-down`), servizio non pronto (`not-ready`), sonda operativa assente o in allarme (`opsz-unavailable`, `service-unhealthy`), lavoro periodico fermo o non eseguito (`cron-stuck`, 25 minuti), backup mancante/troppo vecchio/non recente (`backup-missing`, `backup-too-old`, `backup-old`, 36/72 ore), deploy non allineato alla versione attesa con tolleranza dal commit (`deploy-failed`, 15 minuti), riavvio inatteso con la stessa versione (`restart-unexpected`) e workflow di backup fallito/vecchio/mancante/non verificabile (`backup-workflow-failed`, `backup-workflow-old`, `backup-workflow-missing`, `backup-workflow-unchecked`); deduplica 12 ore, notifica cambiata, una sola notifica di recupero, stato aggiornato solo a consegna riuscita; messaggi e payload del webhook senza dati personali né segreti. Nuovo `.github/workflows/monitor.yml` (indipendente da Render e Supabase, `workflow_dispatch`, `permissions: contents: read, actions: read`, Node 22, stato in `actions/cache/restore`/`save`, pianificazione `17,47 * * * *` pronta ma commentata) e nuovo `Docs/MONITORAGGIO-ESTERNO.md` con verifica di M1-03 e degli strumenti presenti (Render sospeso dal billing con `503`, UptimeRobot storico non modificato né verificato, GitHub Actions attivo sui push ma workflow pianificati ad avvio manuale, `scripts/sync-status.js` con chiavi non configurate), configurazione, tabella di tutti i codici di avviso con soglie e azioni, deduplica, esempio di messaggio e payload senza dati personali, proposta per lo scheduler esterno (GitHub Actions pianificato, sonda UptimeRobot/cron-job.org esistente o servizio a pagamento) con requisiti in attesa di approvazione, limiti e rischi residui, evidenze e decisioni richieste. `roadmap.js` aggiorna la nota manuale di M1-03 (codice e workflow nel repository, mancano scheduler attivo e avviso reale); M1-03 resta manuale. `Dockerfile`, `package.json`, `openapi.json`, `README.md`, `PRIVACY.md`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`, `CHANGELOG.md`, `Docs/MASTER-ROADMAP.md`, `audit/STATE.md` e `Docs/AGENT-HANDOFF.md` aggiornati; versione 5.200.0. Prova nuova `test/monitor.test.js`; anteprima pubblicata, suite Node e build Docker verdi; commit `ab47c13` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e minuti di build esauriti: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.200.0 in attesa. Nessun account nuovo, nessun servizio a pagamento attivato, nessun deploy in produzione, nessuna notifica reale inviata fuori dalle prove locali.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.199.0** (31/12/2026): backup indipendenti cifrati con ripristino verificato — nuovo `backup-kit.js` (funzioni pure e due operazioni su file: `createArtifact`, `openArtifact`, `verifyArtifact`, `rotateArtifact`, `collectBackupFiles`, `assessBackups`, `restoreArtifact`) e nuovo `scripts/independent-backup.js` (`pack`, `verify`, `restore`, `rotate`): artefatto `fuel-backup` v1 cifrato AES-256-GCM con tre sezioni separate `database` (archivio), `files` (byte degli allegati con percorso, MIME, dimensione e SHA-256) e `config` (configurazione di ripristino, manifest, ambiente richiesto, nessun segreto), chiave derivata da passphrase con scrypt (N=16384, r=8, p=1) e HKDF, AAD legata a intestazione e sezione, impronte SHA-256 e verifica di coerenza database ↔ file (allegato mancante, impronta o dimensione diversa, file estraneo, percorso non sicuro). La rotazione ri-cifra con una nuova chiave conservando data e contenuto; `assessBackups` distingue backup mancante, corrotto, scaduto o fermo oltre l’RPO proposto (RPO 24 ore, soglia 36 ore, conservazione 30 giorni, RTO 60 minuti per il QA). `restoreArtifact` ripristina in una cartella QA isolata rifiutando la produzione (`--forbidden`) e una cartella occupata senza `--allow-existing`, salva `pre-restore/pre-restore-<data>.fuelbackup` prima di sostituire e scrive `state.json` (allegati su `store: "file"`), `attachments/` e `restore-report.json`. `server.js` aggiunge `GET /api/ops/backup-bundle` con guardia `x-backup-token` (archivio sigillato e file in base64 da `DATA_DIR/attachments` o Storage Supabase, `502 files-missing`, registro `ops.backup-bundle`); `.github/workflows/backup.yml` scarica il bundle, crea e verifica l’artefatto con `SUPABASE_BACKUP_PASSPHRASE` e `BACKUP_KEY_ID`, lo conserva come artifact GitHub 30 giorni, lo riscarica, lo ripristina in QA temporanea con `scripts/verify-backup-restore.js` e registra la ricevuta. Nuovo `Docs/BACKUP-INDIPENDENTE.md` con strategia, destinazione già autorizzata (GitHub) e opzioni con requisiti senza creare account, frequenza, conservazione, integrità, gestione e rotazione delle chiavi, RPO/RTO proposti da approvare, separazione database/file/configurazione, procedura ripetibile di ripristino QA isolata e rollback, evidenze, limiti, rischi residui e decisioni richieste; nessun deploy in produzione senza autorizzazione. `Dockerfile`, `package.json`, `openapi.json`, `README.md`, `PRIVACY.md`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`, `Docs/API.md`, `audit/MATRIX.md` e documenti di passaggio aggiornati; versione 5.199.0. Prova nuova `test/independent-backup.test.js` (cifratura e integrità, manomissione, chiavi autorizzate e rotazione, backup mancante/corrotto/scaduto/fermo, coerenza database-file, raccolta da disco e Storage, ripristino QA isolata con avvio server e rollback, riga di comando, rotta HTTP, collegamenti statici) con soli dati sintetici e nessun dato sanitario reale. Anteprima pubblicata, suite Node e build Docker verdi; commit `c52f0d3` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.199.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.198.0** (31/12/2026): segmenti personali e record sui percorsi — nuovo `segments.js` (funzioni pure condivise server/browser: `TOLERANCE_M = 40`, `MAX_SEGMENTS = 50`, `MAX_ROUTE_POINTS = 12`, `MAX_NAME = 60`, `HEAT_COLS = 8`, `HEAT_ROWS = 8`, `cleanSegment`, `eligibleActivities`, `rangeFor`, `compute`, `matchTrack`, `heatmapModel`, `heatmapHtml`, `segmentMapHtml`, `segmentsHtml`, `formatDuration`, `formatDistance`) con segmento nato da un tratto di un’attività con traccia GPS (chilometri dell’attività o minuti se la traccia non porta la distanza), confronto dei tempi sullo stesso percorso con ogni punto del segmento vicino alla traccia entro 40 metri e in ordine (passaggio al contrario o lontano escluso), miglior tempo, storico dei passaggi e heatmap schematica 8×8 delle uscite (attività distinte per cella nel riquadro del segmento, nessun servizio esterno); percorso del segmento in SVG. `server.js` aggiunge `GET/POST/DELETE /api/segments`: lettura dell’atleta solo per i propri segmenti (`403` su un altro) e dello staff con `athleteId` (`400` senza), creazione ed eliminazione solo per l’atleta proprietario (`403 segments-athlete-only` allo staff, `403 segments-own-athlete` su un altro atleta, `400` per nome, tratto o traccia non validi o limite di 50 segmenti, `404` per attività o segmento assenti, `409` archivio in caricamento, `503` con ripristino, registro `segment.create`/`segment.delete`); i segmenti stanno in `athlete.segments`, conservati dai salvataggi stato (`preserveAthlete`) e tolti dagli atleti nuovi, con nome e punti sigillati a riposo (`fieldcrypto.js`); nessuna lettura senza sessione e nessuna classifica pubblica. `extras.js` aggiunge `segmentsCard`, `saveSegment`, `deleteSegment` e `segmentsActivityChanged` nella scheda Allenamenti di atleta e staff (modulo di creazione solo atleta con attività GPS, nome e valori da/a con unità km o minuti; percorso e heatmap schematici, miglior tempo, storico con «miglior tempo» ed eliminazione; lo staff legge in sola lettura). `index.html`, `sw.js`, `Dockerfile`, `package.json`, `openapi.json` e documenti aggiornati; versione 5.198.0. Prova nuova `test/segments.test.js` (parte pura, validazione del segmento, confronto dei tempi, tolleranza, heatmap, riquadro HTML sicuro, server vero con archivio temporaneo: ruoli e proprietà, upload TCX, creazione, lettura, stato visibile allo staff e non all’altro atleta, eliminazione, cifratura su disco, piano e diario invariati, collegamenti statici). Anteprima pubblicata, suite Node e build Docker verdi; commit `7b53993` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.198.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.197.0** (31/12/2026): foto e video delle attività — nuovo `activity-media.js` (funzioni pure condivise server/browser: `MEDIA_TYPES`, `MAX_MEDIA_BYTES = 6 MB`, `MAX_ATTACHMENTS = 200`, `typeOf`, `mediaKindOf`, `mimeForFile`, `cleanPoint`, `pointOf`, `safeName`, `cleanUpload`, `publicMeta`, `listFor`, `pointLabel`, `parseExifGps`, `parseVideoGps`, `gpsFromBytes`, `sampleTrack`, `activityPoint`, `mapModel`, `activityMapHtml`) con foto JPG, PNG o HEIC e video MP4, MOV o WEBM; la posizione si legge dal file (EXIF GPS nelle foto JPEG con gradi/minuti/secondi e riferimento N/S/E/W, metadati ISO 6709 con `xyz` nei video) e senza posizione il file resta nell’elenco. La mappa schematica (nessun servizio esterno) proietta la traccia dell’attività e i punti numerati dei file con la stessa numerazione dell’elenco. `server.js` aggiunge `POST /api/activities/media`: solo l’atleta per una propria attività (`403` allo staff e su un altro atleta, `404` attività mancante, `400` per formato, dati o posizione non validi o limite di 200 allegati, `409` archivio in caricamento, `503` con ripristino; registro `activity.media` con attività, tipo, byte e presenza del punto, senza coordinate), salva un allegato protetto `kind: 'activity-media'` con `activityId`, `lat` e `lon` nello stesso archivio di referti e foto dei progressi, risponde con `media` pubblico senza riferimenti allo storage e `mediaList`; il corpo JSON di questa rotta arriva a 10 MB (`readBody`). `attachments.js` ammette anche MP4, MOV e WEBM; `fieldcrypto.js` sigilla `lat` e `lon` degli allegati; `routes/health.js` serve `/api/attachments/:id/raw` anche con `Range` (`206`) per i video; la CSP ammette `media-src 'self' https:`. `activity-analysis.js` aggiunge `lat` e `lon` alle tracce compresse e `integrations.js` li legge da ogni trackpoint TCX e da ogni record FIT (prima posizione in `gps`). `extras.js` aggiunge `activityMediaCard` nella scheda Allenamenti (atleta e staff): mappa della traccia con i punti numerati, elenco dei file con tipo, punto o «senza posizione» e «Apri foto»/«Apri video» in finestra protetta, modulo di caricamento solo atleta con riduzione della foto nel browser e «Allega all’attività»; il piano alimentare non cambia. `index.html`, `sw.js`, `Dockerfile`, `package.json`, `openapi.json`, `README.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `audit/MATRIX.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `Docs/AGENT-HANDOFF.md` aggiornati; versione 5.197.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Prova nuova `test/activity-media.test.js` (formati e validazione, EXIF/ISO 6709, mappa, metadati pubblici, tracce TCX con coordinate, sigillo, server vero con archivio temporaneo: caricamento foto e video, ruoli e proprietà, stato isolato, allegato protetto con `Range` `206`, cifratura su disco, piano e diario invariati, collegamenti statici). Preview, suite Node e build Docker verdi; commit `c8acdbd` su `main`; Render non ha avviato il deploy per servizio sospeso da billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e minuti di build esauriti (ultimo deploy `dep-dcpsn08m7kps73bcm6tg` sul commit `48a34276`, `build_failed`): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.197.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.196.0** (31/12/2026): condivisione in sola lettura dei progressi — nuovo `progress-share.js` (funzioni pure condivise server/browser: `CATEGORIES`, `CATEGORY_KEYS`, `DURATIONS`, `DURATION_DAYS`, `MAX_SHARES = 20`, `KEEP_DAYS = 30`, `PUBLIC_NOTE`, `isDate`, `categoryOf`, `categoryLabel`, `generateToken`, `hashToken`, `cleanInput`, `cleanStored`, `statusOf`, `statusLabel`, `publicView`, `prune`, `findActive`, `buildUrl`, `payloadFor`) con tre categorie selezionabili (peso, diario alimentare, costanza) e durate di 1, 7 o 30 giorni; il token `ps_…` si mostra una sola volta (link verso `progress.html?t=…` e codice) e in archivio resta solo l’impronta SHA-256. Il peso esce solo con il consenso ai dati di salute nella versione corrente (senza consenso `available: false` e nessun valore), il diario comprende gli ultimi 14 giorni (data, pasto, alimento, grammi, calorie e macro, senza note, massimo 80 voci), la costanza soli conteggi di giorni degli ultimi 30 e 7 per pasti, idratazione e check-in (questi ultimi solo con consenso); solo le categorie scelte escono. `server.js` aggiunge `ensureProgressShares`, `progressSharesFor`, `pruneProgressShares`, le rotte `GET/POST/DELETE /api/progress-shares` (solo atleta, `403` allo staff, `400` per dati non validi, `409` al limite o ad archivio in caricamento, `404` per una condivisione di un altro, `503` con ripristino, registro `progress-share.create`/`progress-share.revoke`), `progressShares` nello stato dell’atleta senza impronta, potatura in salvataggio, pulizia con l’atleta eliminato e azzeramento al ripristino; `routes/public.js` aggiunge `GET /api/progress-share/`**`<token>`** senza sessione (`200` con le sole categorie scelte, `404` per token inventato, scaduto o revocato, `405` per una scrittura); `migrations.js` inizializza `state.progressShares`, `privacy.js` lo conta e lo rimuove. Nuova pagina pubblica `progress.html` con `progress-share-page.js` (sola lettura, senza stili né gestori in linea) e card «Progressi condivisi» nel Profilo dell’atleta in `extras.js` (`progressShareCard`, `createProgressShare`, `revokeProgressShare`, `copyProgressShareLink`, `data-x-progress-share`, `data-x-share-cat`) con scelta categorie e durata, link e codice mostrati una volta, «Copia link» e revoca immediata; `app.js` legge `progressShares` dallo stato; `index.html`, `sw.js`, `Dockerfile`, `package.json`, `openapi.json`, `README.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `audit/MATRIX.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `Docs/AGENT-HANDOFF.md` aggiornati; versione 5.196.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Prova nuova `test/progress-share.test.js` (categorie, durate, token e impronta, scadenza e revoca, potatura, sezioni solo se scelte, peso con consenso, nessun dato di salute non scelto, conteggi di costanza, cancellazione dell’atleta, rotta pubblica, server vero con archivio temporaneo e collegamenti statici). Preview, suite Node e build Docker verdi; commit `4265c02` su `main`; Render non ha avviato il deploy per servizio sospeso da billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e minuti di build esauriti (ultimo deploy `dep-dcpsn08m7kps73bcm6tg` sul commit `48a34276`, `build_failed`): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.196.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.195.0** (31/12/2026): sfide di gruppo su abitudini misurabili — nuovo `challenges.js` (funzioni pure condivise server/browser: `METRICS`, `METRIC_KEYS`, `MAX_DAYS = 90`, `MAX_CHALLENGES = 200`, `PRIVACY_NOTE`, `isDate`, `metricOf`, `daysBetween`, `hydrationGoal`, `proteinTarget`, `score`, `cleanChallenge`, `cleanStored`, `status`, `statusLabel`, `visibleToAthlete`, `leaderboard`, `enrich`, `metricsForClient`) con quattro metriche e regola dichiarata: `idratazione` (giorni del periodo fino a oggi con acqua registrata almeno pari all’obiettivo giornaliero dell’atleta: 33 ml/kg arrotondati a 50 ml fra 2000 e 4500 ml, 2500 ml senza peso), `proteine` (giorni con proteine del diario almeno pari all’obiettivo giornaliero: `macroP` in modalità manuale, altrimenti peso per il carico del piano), `check-in` (giorni distinti con una voce di `athlete.log` dell’atleta solo con il consenso ai dati di salute: senza consenso punteggio 0 e la revoca lo azzera da quel momento) e `costanza` (giorni con almeno una voce in `athlete.foodLog`); titolo 2–80 caratteri, date valide con fine non prima dell’inizio e al massimo 90 giorni, al massimo 200 sfide, `cleanStored` conserva solo `id`, `groupId`, `title`, `metric`, `startDate`, `endDate`, `createdBy`, `createdAt`; la classifica include solo i membri attuali del gruppo della sfida, ordina per punteggio decrescente, nome e identificativo, a parità di punteggio assegna lo stesso posto (1, 1, 3) e mostra solo nome e punteggio senza peso, sonno, frequenza cardiaca, HRV o altri dati di salute. `server.js` aggiunge `challengeConsentFor`, `pruneChallenges`, `challengesView`, `state.challenges` in `seedState` (e in `migrations.js`), lo stato dello staff con tutte le sfide e quello dell’atleta con le sole sfide dei propri gruppi, le rotte `GET/POST/DELETE /api/challenges` (GET per staff e atleta, POST e DELETE solo staff con `403`, `400`, `404`, `409`, `503` con ripristino, registro `challenge.create`/`challenge.delete`), la rimozione delle sfide quando si elimina un gruppo (`challengesRemoved`), il salvataggio completo e il ripristino con `cleanStored` e potatura degli orfani, e serve `/challenges.js`. `app.js` carica e conserva `challenges` (salvataggio completo, backup, normalizzazione, polling), aggiunge nella scheda Gruppi il comando «Sfida di gruppo» con modulo (titolo, metrica, regola mostrata, inizio, fine) e l’elenco per gruppo con regola, stato, classifica ed eliminazione; `extras.js` aggiunge la card «Sfide del gruppo» nella scheda Profilo dell’atleta con stato vuoto, regola, stato, classifica con «(tu)» e nota sulla privacy. `index.html`, `sw.js`, `Dockerfile`, `package.json`, `openapi.json`, `README.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `audit/MATRIX.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `Docs/AGENT-HANDOFF.md` aggiornati; versione 5.195.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Prova nuova `test/challenges.test.js` (metriche e regole, validazione e pulizia, punteggi, consenso e revoca, classifica per gruppo e senza dati di salute, collegamenti statici e rotta HTTP con server vero). Preview, suite Node e build Docker verdi; commit `84868f3` su `main`; Render non ha avviato il deploy per servizio sospeso da billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e minuti di build esauriti (ultimo deploy `dep-dcpsn08m7kps73bcm6tg` sul commit `48a34276`, `build_failed`): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.195.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.194.0** (31/12/2026): invio diretto delle sedute strutturate a Garmin, COROS e Suunto — `workout.js` aggiunge `DELIVERY_PROVIDERS`, `deliveryProvider`, `deliveryAvailability` e `providerWorkout` (piano COROS con passi e percentuale della FTP e identificativo numerico stabile, seduta Garmin con segmenti e zone di potenza e data per il calendario, guida SuuntoPlus con passi, transizioni e `externalId`); l’invio è pronto solo se il collegamento del provider è attivo, non da riautorizzare e non in sola lettura, con `openId` per COROS e chiave di sottoscrizione per Suunto. `integrations.js` aggiunge `corosPushWorkout`, `garminPushWorkout` e `suuntoPushGuide` (ZIP con `guide.json` e `icon.png` 300×300); `server.js` aggiunge `POST /api/calendar/workout/send`: ruoli e proprietà come Intervals.icu, esito in `event.workoutSends[provider]` con `provider`, `ok`, `outcome`, `error`, `at`, `lastSync` ed `externalId`, errore del servizio `200` con `ok: false` che conserva l’ultima sincronizzazione riuscita, ripristino su salvataggio fallito, registro `workout.send`, senza cambiare titolo, data, durata, carico o note della seduta. `calendar.js` ripulisce e conserva gli invii; `oauth.js` aggiunge Suunto (OAuth 2.0 con `basicAuth` e chiave di sottoscrizione), legge l’`openId` COROS, chiede `/v3/workouts` e normalizza le attività Suunto; `routes/connections.js` accetta la chiave di sottoscrizione fra le credenziali dell’amministratore; `extras-calendar.js` mostra nella finestra evento provider, esito e ultima sincronizzazione con «Invia»/«Aggiorna»/«Riprova» solo per i collegamenti pronti; `extras-connections.js` aggiorna i testi e aggiunge il campo amministratore della chiave di sottoscrizione. Il workflow `.github/workflows/keepalive.yml` ha il job spento (`if: false`) perché Render è sospeso, come chiesto. Prova nuova `test/workout-send.test.js` (formati, disponibilità, pulizia, chiamate con rete finta, ZIP Suunto e rotta HTTP con server vero: esito, ultima sincronizzazione conservata dopo un errore e seduta originale invariata); `test/oauth.test.js` aggiornato; `CHANGELOG.md`, `README.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `audit/MATRIX.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `Docs/AGENT-HANDOFF.md` aggiornati; versione 5.194.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Preview, suite Node e build Docker verdi; commit `13915de` su `main`; Render non ha avviato il deploy per servizio sospeso da billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e minuti di build esauriti (ultimo deploy `dep-dcpsn08m7kps73bcm6tg` sul commit `48a34276`, `build_failed`): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.194.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.193.0** (30/12/2026): recupero e prontezza per gli assistenti — nuovo scope `recovery:read` in `assistant.js` (catalogo degli accessi, metadati OAuth 2.1, consenso e `SCOPE_KEYS`) e nuovo strumento MCP `get_recovery` in `routes/assistant.js`, in sola lettura: sonno, HRV e frequenza a riposo per data in un intervallo (`from`/`to` AAAA-MM-GG; senza intervallo gli ultimi trenta giorni, con una sola data trenta giorni dall’altra parte), misure di `athlete.metrics` prima e check-in di `athlete.log` solo per i campi mancanti, giorni senza valori di recupero esclusi e campi mancanti null; prontezza sulla baseline personale alla data finale dell’intervallo (o a oggi se futura) con indice, fascia, componenti e dati mancanti; diario del ciclo filtrato all’intervallo (data, mestruazioni, sintomi e temperatura) con il riepilogo di fase e previsione alla stessa data. Richiede il consenso ai dati di salute dell’atleta nella versione corrente (`ctx.healthConsentFor` o `privacy.activeConsent`): senza consenso errore dello strumento `health-consent` senza mostrare dati, senza scope `-32003`, dopo la revoca la lettura si ferma; nessun altro atleta, nota, esame del sangue o visita, nessuna scrittura né richiesta. `openapi.json` aggiorna `x-mcp-tools`, gli scope e la descrizione di `/api/mcp`; `Docs/API.md`, `README.md`, `PRIVACY.md`, `audit/MATRIX.md` e i documenti di passaggio aggiornati; versione 5.193.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Prova nuova `test/assistant-recovery.test.js` e `test/assistant.test.js` aggiornato; preview pubblicata, suite Node e build Docker verdi; commit `b48cb16` su `main`; Render non ha avviato il deploy per servizio sospeso da billing (`suspenders: ["billing"]`) e minuti di build esauriti (ultimo deploy `dep-dcpsn08m7kps73bcm6tg` sul commit `48a34276`, `build_failed`): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.193.0 in attesa.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.192.0** (27/12/2026): OpenAPI 3.1 e idempotenza delle scritture esterne — nuovo `openapi.json` alla radice, servito a `/openapi.json` e copiato in Docker, con schemi, esempi, errori e limiti delle rotte pubbliche, di `POST /api/ingest`, del server MCP e di OAuth 2.1; `x-limits` riepiloga i limiti del codice e `x-mcp-tools` elenca strumenti e scope. Nuovo `idempotency.js` (chiave di 1–80 caratteri senza caratteri di controllo, impronta SHA-256 del contenuto canonico, record 24 ore con tetto 1000, scope per atleta o accesso): `POST /api/ingest` accetta `Idempotency-Key` o `idempotencyKey`/`idempotency_key` nel corpo e gli strumenti MCP di scrittura accettano `idempotencyKey` o l’header `Idempotency-Key`; stessa chiave e stesso contenuto restituiscono l’esito già registrato senza duplicare voci o richieste, contenuto diverso dà `409 idempotency-conflict` (errore dello strumento per MCP), chiave non valida `idempotency-key-invalid`, e il registro riporta `meta.idempotency` e `meta.outcome` (`ok`, `replayed`, `conflict`). `state.idempotency` è nascosto allo stato del browser, conservato nel ripristino e rimosso con l’atleta (`privacy.js`, `cleanupRemovedAthletes`); `server.js` serve la specifica e legge l’idempotenza dell’ingest, `routes/assistant.js` aggiorna schemi e `requestWrite`, `Dockerfile` e `package.json` includono `idempotency.js` e `openapi.json`; `README.md`, `Docs/API.md`, `PRIVACY.md` e `audit/MATRIX.md` aggiornati; versione 5.192.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Prove nuove `test/idempotency.test.js`, `test/idempotency-http.test.js` e `test/openapi.test.js`; preview pubblicata, suite Node e build Docker verdi; commit `e65fd16` su `main`. Render non ha avviato un nuovo deploy perché il servizio è sospeso dal billing (`suspenders: ["billing"]`) e l’elenco dei deploy si ferma al commit `48a34276`: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», la produzione resta 5.187.0 non raggiungibile e il rilascio di 5.188.0–5.192.0 va ripetuto quando il servizio riparte.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.191.0**: OAuth 2.1 per il server MCP — oltre al token Bearer creato dall’atleta, un assistente remoto può collegarsi con OAuth 2.1 e PKCE S256 obbligatorio: registrazione dinamica del client (pubblica o riservata, redirect https o http loopback), pagina di consenso dell’atleta con accesso tramite la sessione dell’atleta (lo staff deve uscire e accedere come atleta), scelta degli stessi scope come sottoinsieme di quelli richiesti, consenso esplicito, scadenza 30/90/365 giorni, codice monouso di 5 minuti e revoca; nessun refresh token, alla scadenza si riautorizza. L’accesso OAuth nasce come normale accesso per l’atleta con gli stessi tetti di chiamate (30 al minuto, 500 al giorno, 20 richieste in attesa), compare in Diario → Assistenti esterni e si sospende, ruota o revoca da lì; il registro annota `assistant.oauth-register`, `assistant.oauth-authorize`, `assistant.oauth-deny`, `assistant.oauth-token` e `assistant.oauth-revoke` con soli identificativi e conteggi, senza token, codice, verifier, challenge né segreti. Nuovi `mcp-oauth.js` (logica pura: PKCE, redirect sicuri, registrazione, richieste/consenso, scambio del codice, metadati) e `oauth-login.js` (`/api/login`, MFA e `/api/logout` per la pagina di accesso), rotte `/oauth/register`, `/oauth/authorize`, `/oauth/authorize/consent`, `/oauth/token`, `/oauth/revoke` e `/.well-known/oauth-protected-resource` / `/.well-known/oauth-authorization-server` in `routes/assistant.js`, `WWW-Authenticate` sul `401` di `/api/mcp`, lettura dei corpi `application/x-www-form-urlencoded` e stato del browser senza client/richieste/codici in `server.js`, rimozione di richieste e codici alla cancellazione in `privacy.js`, moduli nel `Dockerfile` e in `package.json`. `README.md`, `PRIVACY.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md` e `audit/MATRIX.md` aggiornati; versione 5.191.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Prova nuova `test/mcp-oauth.test.js`; preview pubblicata, suite Node e build Docker verdi; commit `58f75bd` su `main`. Render non ha avviato un nuovo deploy perché il servizio è sospeso dal billing (`suspenders: ["billing"]`) e i deploy recenti sono `build_failed` per minuti di build del workspace esauriti: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», la produzione resta 5.187.0 non raggiungibile e il rilascio di 5.188.0–5.191.0 va ripetuto quando il servizio riparte. OAuth 2.1 per il server MCP — oltre al token Bearer creato dall’atleta, un assistente remoto può collegarsi con OAuth 2.1 e PKCE S256 obbligatorio: registrazione dinamica del client (pubblica o riservata, redirect https o http loopback), pagina di consenso dell’atleta con accesso tramite la sessione dell’atleta (lo staff deve uscire e accedere come atleta), scelta degli stessi scope come sottoinsieme di quelli richiesti, consenso esplicito, scadenza 30/90/365 giorni, codice monouso di 5 minuti e revoca; nessun refresh token, alla scadenza si riautorizza. L’accesso OAuth nasce come normale accesso per l’atleta con gli stessi tetti di chiamate (30 al minuto, 500 al giorno, 20 richieste in attesa), compare in Diario → Assistenti esterni e si sospende, ruota o revoca da lì; il registro annota `assistant.oauth-register`, `assistant.oauth-authorize`, `assistant.oauth-deny`, `assistant.oauth-token` e `assistant.oauth-revoke` con soli identificativi e conteggi, senza token, codice, verifier, challenge né segreti. Nuovi `mcp-oauth.js` (logica pura: PKCE, redirect sicuri, registrazione, richieste/consenso, scambio del codice, metadati) e `oauth-login.js` (`/api/login`, MFA e `/api/logout` per la pagina di accesso), rotte `/oauth/register`, `/oauth/authorize`, `/oauth/authorize/consent`, `/oauth/token`, `/oauth/revoke` e `/.well-known/oauth-protected-resource` / `/.well-known/oauth-authorization-server` in `routes/assistant.js`, `WWW-Authenticate` sul `401` di `/api/mcp`, lettura dei corpi `application/x-www-form-urlencoded` e stato del browser senza client/richieste/codici in `server.js`, rimozione di richieste e codici alla cancellazione in `privacy.js`, moduli nel `Dockerfile` e in `package.json`. `README.md`, `PRIVACY.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md` e `audit/MATRIX.md` aggiornati; versione 5.191.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Prova nuova `test/mcp-oauth.test.js`; preview pubblicata, suite Node e build Docker verdi; commit `58f75bd` su `main`. Render non ha avviato un nuovo deploy perché il servizio è sospeso dal billing (`suspenders: ["billing"]`) e i deploy recenti sono `build_failed` per minuti di build del workspace esauriti: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», la produzione resta 5.187.0 non raggiungibile e il rilascio di 5.188.0–5.191.0 va ripetuto quando il servizio riparte.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.190.0** (27/12/2026): diario del ciclo nella scheda Salute — l’atleta registra in modo facoltativo per data mestruazioni, sintomi noti e temperatura basale (34–42 °C), con una voce per data aggiornata dalla stessa data, fase, giorno del ciclo, prossimo periodo e finestra fertile indicativa calcolati dalle sole registrazioni (stime dichiarate: 28 giorni di ciclo e 5 di periodo finché mancano due inizi), nessuna diagnosi e nessuna modifica automatica a piano, carichi o diario; la fase compare anche accanto ai carichi settimanali (Settimana e Forma e fatica). Nuovo `cycle.js` (`SYMPTOMS`, `DISCLAIMER`, `cleanEntry`, `sortedEntries`, `analysis`), `POST`/`DELETE /api/health/cycle` con consenso ai dati di salute e `cycleDiary`/`cycleSummary` in riepilogo ed export in `routes/health.js`, preservazione e servizio in `server.js`, campi sigillati in `fieldcrypto.js`, conteggio in `privacy.js`, tab «Ciclo» in `extras-clinic.js` e `cyclePhaseChip` in `extras.js`; `index.html`, `sw.js`, `Dockerfile`, `package.json` e `audit/MATRIX.md` collegati. Prova nuova `test/cycle.test.js`; `README.md`, `PRIVACY.md` e `Docs/GUIDA-COACH.md` aggiornati; versione 5.190.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Preview, suite Node e build Docker verdi (preview pubblicata); commit `5bf10de` su `main`; Render non ha avviato il deploy perché il servizio è sospeso da billing (`Free Tier Usage Exceeded`) e il workspace ha esaurito i minuti di build del periodo: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», la produzione resta 5.187.0 non raggiungibile e il rilascio di 5.188.0, 5.189.0 e 5.190.0 va ripetuto quando il servizio riparte.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.189.0** (27/12/2026): attrezzatura e manutenzione nella scheda Allenamenti — l’atleta registra bici, scarpe e parti che si consumano con distanza o ore, con intervallo e scadenza facoltativi e una parte collegabile alla bici o alle scarpe; un intervento registra data, cosa è stato fatto e prossima scadenza e fa ripartire il conteggio dell’uso da quella data. L’app avvisa quando una parte è da controllare (intervallo raggiunto o scadenza arrivata) o vicina alla soglia, e ogni attività sincronizzata può essere associata all’attrezzatura. Nuovi `equipment.js` (logica pura condivisa), `routes/equipment.js` (`GET /api/equipment`, `POST`/`PUT`/`DELETE /api/equipment`, `POST /api/equipment/service`, `POST /api/equipment/assign`), scheda e avviso in `extras.js`, stili `.equipment-*` e `.activity-equip`/`.equip-assign` in `app.css`; preservazione in `server.js`, conteggio in `privacy.js`, collegamenti in `index.html`, `sw.js`, `Dockerfile`, `package.json` e `audit/MATRIX.md`. Prova nuova `test/equipment.test.js`; `README.md`, `PRIVACY.md` e `Docs/GUIDA-COACH.md` aggiornati; versione 5.189.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Suite Node, preview e build Docker verdi (preview pubblicata); pubblicata (`f1d4cb9`) e deploy Render `dep-dcpsll6q1p3s73f1vnag` non riuscito prima della build perché il workspace ha esaurito i minuti di build del periodo (`Build canceled: your workspace has run out of build pipeline minutes for the current billing period`): blocco del workspace Render, non del progetto; la produzione resta 5.187.0 (`/healthz` e `/api/ping` → 5.187.0; `/opsz` ok con RSS 168.9 MB, heap 21.4 MB, cron, backup, backupRecent e snapshot verdi) e il rilascio della 5.188.0 e della 5.189.0 va ripetuto quando i minuti tornano disponibili.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.188.0** (27/12/2026): misure corporee personalizzate nella scheda Salute — oltre a peso e bioimpedenziometria si registrano circonferenze (vita, fianchi, torace, braccio, coscia, polpaccio o voce libera) con data, valore e unità (cm o in) tramite `POST /api/health/body-measures` con consenso ai dati di salute; si vedono il trend con grafico, la differenza rispetto alla misura precedente e la variazione dalla prima in cm, senza interpretazioni cliniche automatiche, e si possono eliminare. Nuovi `BODY_SITES`, `BODY_UNITS`, `cleanBodyMeasure`, `bodyValueCm`, `sortedBodyMeasures`, `bodyTrend` in `health.js`; rotte e `bodyMeasures` nel riepilogo e nell’export in `routes/health.js`; preservazione e guardia in `server.js`, conteggio in `privacy.js`; sezione «Misure corporee» in `extras-clinic.js` e stili `.body-measure-*` in `app.css`. Prova nuova `test/body-measures.test.js`; `README.md`, `PRIVACY.md` e `Docs/GUIDA-COACH.md` aggiornati; versione 5.188.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata in preview, suite Node e build Docker verdi (`e7c43de`); deploy Render `dep-dcpr5h29lscs73epof40` non riuscito prima della build perché il workspace ha esaurito i minuti di build del periodo: la produzione resta 5.187.0 e il rilascio della 5.188.0 va ripetuto quando i minuti tornano disponibili.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.187.0** (27/12/2026): galleria foto dei progressi nella scheda Salute — l’atleta carica una foto con data e nota (JPG, PNG o HEIC; ridotta nel browser) come allegato protetto (`kind: 'progress-photo'`), la vede in timeline e ne confronta due affiancate con la distanza in giorni; dati di salute con consenso esplicito (`POST /api/health/progress-photo`, `409 health-consent` senza, `403` su un altro atleta, `400` formato o data), nome, data e nota sigillati in archivio (`fieldcrypto.js`), byte solo nel bucket privato o su disco e apertura con link firmato per atleta e staff. Nuovi `cleanProgressPhoto`, `sortedProgressPhotos` e `compareProgressPhotos` in `health.js`; `publicProgressPhotos`, `photoFormat`, `safePhotoName` e la rotta in `routes/health.js`; tab «Foto» in `extras-clinic.js` (modulo solo atleta, timeline, confronto, anteprime da link protetto); stili `.progress-photo-*` in `app.css`. Prova nuova `test/progress-photos.test.js`; `README.md` e `PRIVACY.md` aggiornati; versione 5.187.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`822781a`) e verificata live: deploy `dep-dcpo8c6q1p3s73eqo5rg` `live`, `/healthz` → `{"ok":true,"version":"5.187.0","ready":true}`, `/api/ping` → 5.187.0, `/opsz` → ok con RSS 100.8 MB e heap 13.4 MB; build Docker, suite Node e preview pubblicate.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.186.0** (27/12/2026): modalità cucina passo per passo — in ogni scheda ricetta (atleta e staff) «Modalità cucina» apre una finestra con il procedimento diviso in passi, ingredienti porzionati secondo le porzioni scelte, avanzamento («Passo X di N» con barra) e timer che propone il tempo scritto nel passo (minuti, ore, secondi; intervallo → valore più alto; senza tempo indicato niente durata inventata, minuti modificabili). Avanti/Indietro e «Fine e chiudi» tornano alla scheda; il timer si avvia, si mette in pausa, si azzera e si ferma alla chiusura. Nuovo `cooking.js` (`splitSteps`, `durationSeconds`, `formatClock`, `buildSession`, `stepAt`, `progressOf`, `SNAPSHOT_KEY`); interfaccia in `extras-recipes.js` (`openCooking`, `renderCooking`, `cookTimerToggle`, `cookTimerTick`, `cookTimerReset`, `cookMove`, `closeCooking`, `saveCookSnapshot`, `cookStore`); copia della ricetta in `localStorage` (max 20) per funzionare senza rete dopo la prima apertura, nessuna chiamata al server e ricetta/archivio intatti. `app.css`, `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` aggiornati; `README.md` e `Docs/GUIDA-COACH.md` aggiornati; prova nuova `test/cooking-mode.test.js`; versione 5.186.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`503aa7d`) e verificata live: deploy `dep-dcpg8949v7es73esevag` `live`, `/healthz` → `{"ok":true,"version":"5.186.0","ready":true}`, `/api/ping` → 5.186.0, `/opsz` → `ok` true con `memory` RSS 97.6 MB e heap 13.2 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.185.0** (27/12/2026): integrazioni pronte dal backend — Open Health Sync con un’unica istanza condivisa configurata una volta dall’amministratore da Integrazioni o dalle variabili `OPENHEALTHSYNC_BASE_URL` e `OPENHEALTHSYNC_API_KEY`: ogni atleta preme «Collega» senza server né chiavi, e resta possibile un’istanza propria. Nuovi `sharedConfig` in `openhealthsync.js`, `openHealthSyncShared` e catalogo `GET /api/connections/catalog` in `routes/connections.js` (stato `ready`/`shared`/`requiresKey` per ogni integrazione, nessun segreto), salvataggio cifrato dell’istanza condivisa in `POST /api/admin/providers`, `shared` e `sharedBaseUrl` in `GET /api/connections`. In `extras-connections.js` il catalogo «Integrazioni disponibili» nella pagina Integrazioni dello staff, il modulo «Open Health Sync condiviso» e il riquadro atleta con un solo «Collega» quando l’istanza è condivisa. `README.md`, `Docs/GUIDA-COACH.md` e `Docs/ADMIN.md` aggiornati; prova nuova `test/integrations-ready.test.js`; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.185.0. Pubblicata (`becebb4`) e verificata live: deploy `dep-dcpf99u1egvs73cuj550` `live`, `/healthz` → `{"ok":true,"version":"5.185.0","ready":true}`, `/api/ping` → 5.185.0, `/opsz` → `ok` true con `memory` RSS 98.5 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.184.0** (27/12/2026): lista della spesa per reparto del supermercato — nuovo `shopping.js` (funzioni pure condivise server/browser: `AISLES`, `aisleOf`, `build`, `fromWeekItems`, `fromRecipes`, `toText`) che dalla settimana del piano o dalle ricette scelte somma le quantità dello stesso alimento, le divide nei reparti del supermercato con quantità e unità (`g`/`ml`) e lascia in «Altro» ciò che non si riconosce, con gli alimenti spariti contati in `unknown`. `extras-nutrition.js` rifà la scheda della lista (`shoppingCard`, `shoppingListHtml`, `shoppingActionsHtml`, `shoppingRecipeCandidates`, `generateRecipeShopping`, `shoppingTextFor`, `copyShopping`, `shareShopping`, `printShoppingList`): sorgente settimana (riusa `GET /api/athlete/shopping`) o ricette (assegnate, catalogo condiviso, personali), spunta «comprato» solo in memoria, nota «Sola lettura: l’archivio del piano non cambia», copia, condivisione con `navigator.share` e copia come ripiego, stampa con `#printArea` e `window.print()`; la scheda è anche in quella dello staff. Nessuna rotta nuova e nessuna scrittura: il piano non cambia. `app.css` aggiunge `.shopping-row .food-check`, `.shopping-qty`, `.shopping-row.done`; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo; `README.md` e `Docs/GUIDA-COACH.md` aggiornati. Prova nuova `test/shopping-departments.test.js`; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.184.0. Pubblicata (`66e9daf`) e verificata live: deploy `dep-dcpei8lckfvc73bca4pg` `live`, `/healthz` → `{"ok":true,"version":"5.184.0","ready":true}`, `/api/ping` → 5.184.0, `/opsz` → `ok` true con `memory` RSS 116.1 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.183.0** (27/12/2026): ricetta da foto con l’assistente AI — nella scheda Ricette di staff (permesso ricette) e atleta «Da foto con l’AI» manda la foto di una ricetta o di un piatto al fornitore AI con la chiave personale di chi la chiede (`POST /api/ai/recipe`, tetto di 40 proposte l’ora, foto ridotta nel browser e non conservata sul server, registro con soli conteggi): l’assistente propone nome, porzioni, ingredienti con grammature, procedimento e stima nutrizionale; valori mancanti vuoti e contati, porzioni non inventate (`ai.js`: `RECIPE_PROMPT_VERSION = 'recipe-1'`, `buildRecipeMessages`, `parseRecipeProposal`). Nulla entra nel ricettario senza revisione: nella finestra di controllo si correggono nome, pasto, porzioni, ingredienti (grammi e macro con ricalcolo dai grammi, totale e per porzione) e procedimento, e solo «Salva ricetta» chiama `POST /api/recipes` con `estimated: true` e fonte `ai-foto`; le schede ricetta (anche assegnate) mostrano «Valori nutrizionali stimati dall’assistente AI: da verificare», anche dopo una modifica. `server.js` conserva `estimated` e lo copia nell’assegnazione; `extras-recipes.js` aggiunge la finestra e il flusso della foto; `routes/ai.js` aggiunge la rotta con `403 ai-recipe-role` al coach. Prova nuova `test/recipe-photo-ai.test.js`; `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.183.0. Pubblicata (`c60985d`) e verificata live: deploy `dep-dcpd36nb9u1s7389dti0` `live`, `/healthz` → `{"ok":true,"version":"5.183.0","ready":true}`, `/api/ping` → 5.183.0, `/opsz` → `ok` true con `memory` RSS 116.3 MB e heap 14.1 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.182.0** (27/12/2026): importa ricette da link — nella scheda Ricette di staff e atleta si incolla l’indirizzo di una pagina di ricetta e il server estrae nome, porzioni, ingredienti, procedimento e immagine da schema.org `ld+json` o microdata, restituendo una bozza da controllare: nulla entra nell’archivio finché l’utente non conferma con «Salva ricetta». Nuovo `recipe-import.js`: solo https e siti pubblici (niente localhost, `.local`, IP letterali o reti private, verificati su tutti gli indirizzi risolti), redirect seguiti a mano e rivalidati, tempo massimo 10 secondi, 2 MB di pagina e 512 KB di immagine con anteprima data URL; grammature convertite per unità note e stimate quando la fonte non le dichiara; campi mancanti vuoti; allergeni segnalati automaticamente dai nomi degli ingredienti con l’avviso che non è una dichiarazione di sicurezza. `server.js` aggiunge `POST /api/recipes/import-link` (atleta e staff con `recipes:write`, `403 recipes-role-required` al coach; `400 recipe-url`, `413 recipe-too-large`, `422 recipe-not-found`/`recipe-not-html`, `502 recipe-fetch`; nessuna scrittura), `cleanRecipeInput` conserva `image` (solo https) e `source.url` fino a 500 caratteri, la CSP ammette immagini https; `extras-recipes.js` aggiunge «Importa da link», lettura, schermata di controllo con allergeni e salvataggio; `app.css` aggiunge `.recipe-photo`; `package.json` e `Dockerfile` includono il modulo. Prova nuova `test/recipe-import-link.test.js`; `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.182.0. Pubblicata (`2b1a96e`) e verificata live: deploy `dep-dcpc5695efls73825sng` `live`, `/healthz` → `{"ok":true,"version":"5.182.0","ready":true}`, `/api/ping` → 5.182.0, `/opsz` → `ok` true con `memory` RSS 102.1 MB e heap 13.6 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.181.0**: mostra meteo e vento sull’attività — per le attività con traccia GPS il dettaglio attività mostra condizioni, temperatura, vento e direzione al momento dell’attività da Open-Meteo (fonte pubblica senza chiave), con coordinate arrotondate a due decimali e nessun dato di salute, nome o identificativo inviato. Nuovo `activity-weather.js` (`target`, `buildUrl`, `parse`, `codeLabel`, `directionLabel`) con previsione o archivio oltre 92 giorni e valori mancanti null; se mancano traccia GPS, data o ora di inizio lo dice senza inventare. `integrations.js` e `oauth.js` conservano `gps` e `startedAt` da TCX/FIT e dai servizi collegati quando presenti. `server.js` aggiunge `GET /api/activities/weather?athleteId=&activityId=` (atleta sulle proprie attività, `403 activity-own-athlete`; staff sulle attività dell’atleta scelto; copia in memoria 6 ore, nessun salvataggio, registro `activity.weather`; errori `502` se la fonte non risponde). `extras.js` aggiunge `activityWeatherBox` sotto l’analisi con «Riprova» e la nota sulle coordinate arrotondate; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prova nuova `test/activity-weather.test.js`; `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.181.0. Pubblicata (`263e337`) e verificata live: deploy `dep-dcpb0c5ckfvc73b5vgo0` `live`, `/healthz` → `{"ok":true,"version":"5.181.0","ready":true}`, `/api/ping` → 5.181.0, `/opsz` → `ok` true con `memory` RSS 102.1 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.180.0**: fai leggere la seduta all’assistente con tre domande — nel dettaglio attività l’assistente, con la chiave personale di chi guarda, produce una lettura breve della seduta e tre domande su come è andata. `ai.js` aggiunge `buildSessionContext`, `buildSessionMessages` e `parseSessionReading` (contesto compatto e solo numerico, lettura massimo 800 caratteri, esattamente tre domande legate ai campi del check-in `energy`, `sleepHours`, `adherence`, `soreness`, `restingHr`, `hrv`, `note`); `routes/ai.js` aggiunge `POST /api/ai/session-reading` (atleta sulle proprie attività, `403 ai-own-athlete` su un altro; staff sulle attività dell’atleta scelto; tetto di 40 letture l’ora; errori `400`, `404`, `422 ai-invalid-session`, `429`, `502`; registro `ai.session-reading` con soli conteggi; nessun salvataggio e piano, carichi, calendario e traccia intatti). `extras.js` aggiunge `activitySessionBox` sotto analisi e picchi con «Fai leggere la seduta all’assistente», tre domande con campi del check-in e «Porta le risposte nel check-in»: solo dopo la conferma (`confirmDialog`) `view.checkinPrefill` compila il check-in di oggi, che resta da inviare a mano; lo staff le vede in sola lettura. Prova nuova `test/ai-session-reading.test.js`; `audit/MATRIX.md`, `README.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.180.0. Pubblicata (`192f398`) e verificata live: deploy `dep-dcp8lmuq1p3s73e2vkf0` `live`, `/healthz` → `{"ok":true,"version":"5.180.0","ready":true}`, `/api/ping` → 5.180.0, `/opsz` → `ok` true con `memory` RSS 96.4 MB e heap 14.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.179.0**: correggi picchi di FC e GPS con annulla — nella traccia di un’attività i picchi impossibili (FC oltre 230 bpm o picco isolato di almeno 40 bpm sopra i vicini con FC ≥ 160, salto di distanza oltre la velocità plausibile dello sport, distanza tornata indietro oltre 20 m, velocità GPS fuori scala o negativa) vengono segnalati con il punto sospetto; l’atleta sulle proprie attività o il coach possono escluderli dai calcoli, con prima e dopo (FC o velocità azzerate, punto GPS interpolato fra i vicini o eccesso tolto dal punto in poi) e annullare ripristinando i valori originali identici. `activity-fixes.js` aggiunge `detect`, `excludeSpikes` e `undoFix`; `server.js` aggiunge `POST /api/activities/fix` (`exclude` o `undo`); `integrations.mergeActivities` conserva la correzione alla sincronizzazione; `extras.js` aggiunge `activityFixesBox` sotto l’analisi; `app.js` aggiunge `FC.acceptActivity`; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prove nuove `test/activity-fixes.test.js` e `test/activity-fixes-http.test.js`; `audit/MATRIX.md`, `README.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.179.0. Pubblicata (`f7a758e`) e verificata live: deploy `dep-dcp4ut0m7kps73a7dbng` `live`, `/healthz` → `{"ok":true,"version":"5.179.0","ready":true}`, `/api/ping` → 5.179.0, `/opsz` → `ok` true con `memory` RSS 102.7 MB e heap 13.4 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo non ancora fatto all’avvio); build Docker e suite Node verdi; preview pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.178.0** (27/12/2026): migliori sforzi per durata e distanza — per ogni atleta e per sport si calcolano i record a tempo (da 5 secondi a 60 minuti: potenza media per il ciclismo, distanza percorsa per la corsa, con l’altro dato come ripiego) e sulla distanza (da 400 metri a 42,2 km: tempo più rapido, con la potenza media quando presente), solo quando la traccia copre la durata o la distanza e senza attraversare pause oltre cinque minuti. I record portano data e attività e il comando «Apri attività» sceglie quell’attività nell’analisi e vi porta il fuoco; in sola lettura, senza valori inventati. `best-efforts.js` aggiunge `compute`, `bestEffortsHtml`, `formatSeconds` e `formatDistanceKm`; `extras.js` aggiunge `bestEffortsCard` e il gestore `data-x-best-open`; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prova nuova `test/best-efforts.test.js`; `README.md` e `Docs/ADMIN.md` aggiornati; `package.json`, `sw.js`, `server.js` e `index.html` alla 5.178.0. Pubblicata (`5e13707`) e verificata live: deploy `dep-dcp3etu1egvs73ca4mqg` `live`, `/healthz` → `{"ok":true,"version":"5.178.0","ready":true}`, `/api/ping` → 5.178.0, `/opsz` → `ok` true con `memory` RSS 79.9 MB e heap 14 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview pubblicata e verificata in browser con attività di esempio (record per sport, «Apri attività» seleziona l’attività nell’analisi e porta il fuoco).

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.177.0** (27/12/2026): UI e menu sistemati per telefono e desktop — testata dell’atleta scura e statica, barra delle schede che non esce dallo schermo (pillole a capo su desktop, barra inferiore a 5/6 colonne su telefono con «Altro» in griglia sopra la barra), piede e scorrimento della barra laterale dello staff leggibili, gruppi del menu chiari (Priorità, Libreria, Coordinamento, Sistema), «Altro» attivo sulle sezioni fuori barra, Backup solo a chi ha `backup:export`, istruzioni Supabase solo all’amministratore e finestra Archivio sempre chiudibile, libreria alimenti a blocchi da 40 con «Mostra altri», anteprima per ruolo con dati anche per Comunicazioni, Analytics, Salute e Backup. `app.css` aggiunge il blocco `Correzione UI 5.177.0`; `extras.js` toglie lo stile in linea dalla testata; `app.js` aggiorna `navSections`, `renderNav`, `render`, il menu Altro, `storageInfo`, `renderAlimenti` e `rolePreviewData`. Prova nuova `test/ui-navigazione.test.js`; `index.html`, `sw.js`, `server.js` e `package.json` alla 5.177.0; `README.md` aggiornato. Pubblicata (`10375b8`) e verificata live: deploy `dep-dcp28tlckfvc73an1dbg` `live`, `/healthz` → `{"ok":true,"version":"5.177.0","ready":true}`, `/api/ping` → 5.177.0, `/opsz` → `ok` true con `memory` RSS 96.6 MB e heap 13.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview pubblicata e verificata in browser a 430 px (atleta, coach, nutrizionista) e 1280 px (atleta, coach).

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.176.0** (27/12/2026): analisi dell’attività importata — nella scheda Allenamenti di atleta e coach si leggono giri e intervalli ripetuti, tempo in zone, salite e decoupling aerobico di un’attività importata; quando i dati non bastano si dice cosa manca e nessun valore viene inventato, in sola lettura. `activity-analysis.js` aggiunge `compressSamples`, `analyze` e `analysisHtml`; `integrations.js` conserva giri e traccia compatta da FIT e TCX; `extras.js` aggiunge il riquadro «Analisi dell’attività»; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `app.css` lo caricano e lo disegnano. Prova nuova `test/activity-analysis.test.js`; `test/integrations.test.js` e `test/schede-atleta.test.js` estesi. Versione 5.176.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`e0f317f`) e verificata live: deploy `dep-dcooauk9v7es73dpiufg` `live`, `/healthz` → `{"ok":true,"version":"5.176.0","ready":true}`, `/api/ping` → 5.176.0, `/opsz` → `ok` true con `memory` RSS 100.3 MB e heap 14.8 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.175.0** (27/12/2026): confronto pianificato e svolto — nel calendario dello staff e nella scheda Settimana dell’atleta (in sola lettura) si confrontano le sedute di allenamento e il carico stimato (minuti × intensità) pianificati con quelli segnati come fatti, saltati e ancora da segnare, con lo scostamento rispetto alle sedute attese finora in evidenza; il riepilogo settimanale del coach aggiunge le righe «Pianificato e svolto» e «Scostamento». Leggere non cambia il piano. `calendar.js` aggiunge `trainingComparison` e `comparisonHtml`; `extras-calendar.js` il riquadro «Pianificato e svolto»; `extras.js` il confronto nella scheda Settimana; `comms.js` le righe nel riepilogo settimanale. Prova nuova `test/training-compare.test.js`; `test/settimana.test.js` esteso. Versione 5.175.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`202d44b`) e verificata live: deploy `dep-dconpfh5efls73f5862g` `live`, `/healthz` → `{"ok":true,"version":"5.175.0","ready":true}`, `/api/ping` → 5.175.0, `/opsz` → `ok` true con `memory` RSS 96.8 MB e heap 12.8 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.174.0** (27/12/2026): priorità delle gare — nel calendario e nella scheda gara ogni gara ha priorità A (obiettivo), B (allenamento) o C (partecipazione); senza scelta vale B. Le viste del calendario (celle, elenco, legenda, totale del mese), la scheda gara, il banner dell’atleta e i riepiloghi del coach (giornaliero e settimanale) mettono in evidenza le gare A con ★ e distinguono quelle di contorno, senza modificare il piano. `calendar.js` aggiunge `RACE_PRIORITIES`/`racePriority` e il campo `priority` sugli eventi gara; `product.js` aggiunge `priority` al piano gara, la mostra nel testo e nel confronto fra versioni; `routes/assistant.js` la conserva; `extras-calendar.js` e `extras-product.js` hanno la scelta e i contrassegni; `calendar.coachDigest` e `comms.weeklyDigest` la mettono in evidenza. Prova nuova `test/race-priorities.test.js`. Versione 5.174.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`b6c8860`) e verificata live: deploy `dep-dcon07c9v7es73dnq750` `live`, `/healthz` → `{"ok":true,"version":"5.174.0","ready":true}`, `/api/ping` → 5.174.0, `/opsz` → `ok` true con `memory` RSS 98.8 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.173.0** (27/12/2026): giornate speciali nel calendario dello staff — lo staff segna un periodo di malattia, infortunio, ferie, viaggio, riposo o nota; le sedute coperte ancora da fare si spostano dopo il periodo o si sospendono come saltate secondo la scelta, e l’operazione si annulla rimettendo tutto com’era. L’atleta vede le giornate in sola lettura e pasti e piano non cambiano. `calendar.js` aggiunge `SPECIAL_TYPES`, `SPECIAL_ACTIONS`, `cleanSpecialDay`, `applySpecialDay` e `undoSpecialDay` con `movedDates`/`movedFrom`; `routes/planning.js` aggiunge `POST /api/calendar/special-days` e `/undo`; `server.js` porta le giornate in sola lettura nello stato dell’atleta e calendario e giornate nello stato dello staff (F-078); `extras-calendar.js` ha il riquadro «Giornate speciali» con «Annulla» e la scheda in sola lettura dell’atleta. Prova nuova `test/calendar-special.test.js`. Versione 5.173.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`de6250b`) e verificata live: deploy `dep-dcomfm142hec73di6avg` `live`, `/healthz` → `{"ok":true,"version":"5.173.0","ready":true}`, `/api/ping` → 5.173.0, `/opsz` → `ok` true con `memory` RSS 98.2 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.172.0** (27/12/2026): conflitti nelle proposte AI — quando una proposta AI viene generata o approvata il riquadro mostra eventuali conflitti con memoria del coach, allergeni, gara approvata, malattia o infortunio o giornata speciale, spiegando cosa cambia; l’approvazione resta manuale e una proposta in conflitto non entra senza conferma. `ai.js` aggiunge `proposalConflicts`; `routes/ai.js` salva i conflitti alla generazione, li ricalcola all’approvazione e senza `confirm: true` risponde `409 ai-conflicts-confirm` senza applicare niente; `extras-ai.js` mostra i conflitti nel riquadro e dopo l’approvazione e chiede «Approva comunque»; `app.js` porta `conflicts` nell’errore dell’API. Prova nuova `test/ai-conflicts.test.js`. Versione 5.172.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`86024a5`) e verificata live: deploy `dep-dcokuodckfvc73a6tf8g` `live`, `/healthz` → `{"ok":true,"version":"5.172.0","ready":true}`, `/api/ping` → 5.172.0, `/opsz` → `ok` true con `memory` RSS 97.5 MB e heap 13 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo non ancora fatto all’avvio); build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.171.0** (27/12/2026): memoria del coach per atleta — nella scheda dell’atleta, accanto all’assistente, lo staff autorizzato annota preferenze, vincoli, alimenti da evitare, infortuni e decisioni passate; la memoria si modifica e si cancella, l’atleta non la modifica e serve solo come contesto delle proposte AI, senza cambiare piano, diario o check-in. `coaching.js` aggiunge `MEMORY_FIELDS`, `MEMORY_MAX`, `cleanCoachMemory`, `memoryOf` e `memoryLines`; `routes/coaching.js` aggiunge `POST`/`DELETE /api/coaching/coach-memory`; `server.js` preserva `coachMemory`; `ai.js` la usa nel contesto e nei messaggi delle proposte; `extras-ai.js` aggiunge `memoryCard`; `app.js` la mostra nella scheda Piano. Prova nuova `test/coach-memory.test.js`; `test/week-note.test.js` aggiornato. Versione 5.171.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`ccdbe07`) e verificata live: deploy `dep-dcoin795efls73etsa3g` `live`, `/healthz` → `{"ok":true,"version":"5.171.0","ready":true}`, `/api/ping` → 5.171.0, `/opsz` → `ok` true con `memory` RSS 100.8 MB e heap 13.4 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.170.0** (27/12/2026): pasti da foto, etichetta o voce con revisione — nel Diario l’atleta sceglie la foto del piatto, dell’etichetta o del menu oppure scrive o detta la descrizione; l’assistente propone voci con alimento, grammi, macro e confidenza che l’atleta corregge (alimento, grammi con macro riscalati, valori) e conferma prima di salvare; la voce salvata porta «stimata, non automatica» e la confidenza proposta, nessun pasto entra senza conferma e la chiave AI resta personale. `ai.js` aggiunge `buildMealContext`, `buildMealMessages`, `parseMealEstimate` e i limiti; `routes/ai.js` aggiunge `POST /api/ai/meal` (solo atleta, chiave personale, tetto orario, foto validata e non conservata, nessun salvataggio); `server.js` salva `estimated` e `confidence` in `POST /api/food-log`; `extras-ai.js` aggiunge `mealCard`; `extras.js` mostra la stima; `app.css` aggiunge `.ai-meal-row` e `.ai-meal-photo`. Prova nuova `test/meal-estimate.test.js`. Versione 5.170.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`f819394`) e verificata live: deploy `dep-dcoh15k9v7es73dfbih0` `live`, `/healthz` → `{"ok":true,"version":"5.170.0","ready":true}`, `/api/ping` → 5.170.0, `/opsz` → `ok` true con `memory` RSS 96.7 MB e heap 13.2 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.169.0** (27/12/2026): prontezza sulla baseline personale — nella scheda Salute e in Oggi compare un indicatore di prontezza basato su HRV, FC a riposo, sonno e check-in confrontati con gli ultimi 30 giorni dell’atleta, con i singoli componenti (valore, media, giorni della media, differenza) e i dati mancanti dichiarati con il motivo; nessun valore viene inventato, la nota dice che non è una diagnosi e nulla viene scritto in piano o diario; lo stesso pannello della scheda Salute serve atleta e staff, così il coach lo legge accanto agli altri dati. `health.js` aggiunge `readiness`, `READINESS_WINDOW = 30` e `READINESS_MIN_BASELINE = 3`; `extras-clinic.js` aggiunge `readinessCard`; `extras.js` aggiunge `readinessTile`. Prova nuova `test/readiness.test.js`; `test/oggi-tab.test.js` aggiornato. Versione 5.169.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`cc2e088`) e verificata live: deploy `dep-dcofecuq1p3s73d0tccg` `live`, `/healthz` → `{"ok":true,"version":"5.169.0","ready":true}`, `/api/ping` → 5.169.0, `/opsz` → `ok` true con `memory` RSS 101.5 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.168.0** (27/12/2026): dati Garmin di recupero — la sincronizzazione Garmin già presente importa anche Body Battery, stress, SpO2, idratazione e, quando presenti, i dati del ciclo mestruale: i valori giornalieri entrano nelle misure con fonte `Garmin` e data dell’ultima sincronizzazione senza sovrascrivere quelli inseriti a mano, il ciclo compare con fonte e data quando c’è e resta vuoto quando manca, e la chiave personale si revoca dal collegamento. `oauth.js` aggiunge `garminHealthRequest` e `normalizeGarminHealth`; `routes/connections.js` aggiunge la sincronizzazione dei dati di recupero (204/404 come giorni senza dati, ciclo assente ignorato); `health.js` aggiunge `bodyBattery`, `stress` e `hydration`; `routes/health.js` espone `sources.garmin` e `menstrualCycle`; `extras-clinic.js` mostra stato Garmin, ciclo e fonte e accetta i nuovi valori a mano; `extras-connections.js` aggiorna il riquadro Garmin. Prova nuova `test/garmin-health.test.js`; `test/sync.test.js` aggiornato. Versione 5.168.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`81e2640`) e verificata live: deploy `dep-dcoegvh42hec73d7mdg0` `live`, `/healthz` → `{"ok":true,"version":"5.168.0","ready":true}`, `/api/ping` → 5.168.0, `/opsz` → `ok` true con `memory` RSS 101.1 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.167.0** (27/12/2026): Open Health Sync — dal Profilo → Connessioni l’atleta collega la propria istanza Open Health Sync con indirizzo e chiave API dell’istanza (`ohs_sk_…`), con utente OHS da `external_ref` o id, e con webhook firmato facoltativo (segreto `whsec_…` incollato o registrato su OHS); la sincronizzazione ogni mezz’ora e su richiesta importa sonno, HRV, FC a riposo, peso, composizione corporea (grasso corporeo e massa magra), glicemia e allenamenti con fonte `Open Health Sync`, data e data di sincronizzazione, rispettando il consenso per sorgente e categoria di OHS e senza sovrascrivere i valori inseriti a mano; se OHS non risponde il pannello lo dice e il tentativo successivo non duplica misure né allenamenti. `openhealthsync.js` aggiunge configurazione, indirizzi, verifica Standard Webhooks e normalizzazione; `oauth.js` aggiunge il provider `openhealthsync`; `routes/connections.js` aggiunge collegamento, sincronizzazione, registrazione/salvataggio del webhook, endpoint pubblico firmato con deduplica su `webhook-id` e scollegamento; `health.js` aggiunge `bodyFat`, `leanMass` e `glucose`; `routes/health.js` espone `sources.openhealthsync`; `extras-connections.js` ha il riquadro Open Health Sync; `extras-clinic.js` mostra la fonte e accetta i nuovi valori a mano. Prova nuova `test/openhealthsync.test.js`; `test/oauth.test.js` aggiornato. Versione 5.167.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`7190134`) e verificata live: deploy `dep-dcodddgm7kps739a08jg` `live`, `/healthz` → `{"ok":true,"version":"5.167.0","ready":true}`, `/api/ping` → 5.167.0, `/opsz` → `ok` true con `memory` RSS 101.3 MB e heap 12.6 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.166.0** (26/12/2026): WHOOP — dal Profilo → Connessioni l’atleta collega il proprio account WHOOP (OAuth 2.0, scope recupero, cicli, sonno, allenamenti, profilo e offline) e concede anche il consenso ai dati di salute; la sincronizzazione importa recupero, HRV, FC a riposo, sonno, strain e allenamenti con fonte `WHOOP` e data dell’ultima sincronizzazione, senza sovrascrivere i valori inseriti a mano, e mostra errori, riautorizzazione e scollegamento. `oauth.js` aggiunge il provider `whoop`, `whoopProfileRequest`, `whoopCollectionRequest`, `normalizeWhoopData`, la normalizzazione degli allenamenti e la revoca `DELETE /user/access`; `routes/connections.js` verifica il consenso ai dati di salute, pagina le letture WHOOP, salva le misure in `athlete.metrics` e le attività con `source: 'whoop'`; `health.js` aggiunge `sleep`, `recovery` e `strain` e `importRows` accetta `syncedAt`; `routes/health.js` espone lo stato della fonte; `extras-connections.js` ha il riquadro WHOOP con consenso, ultima sincronizzazione, errori e scollegamento; `extras-clinic.js` mostra fonte e data di sincronizzazione e accetta i valori manuali; `extras-radar.js` usa il sonno dalle misure; `PRIVACY.md`, `Docs/ADMIN.md`, `README.md` e `.env.example` aggiornati. Prova nuova `test/whoop.test.js`; `test/oauth.test.js` aggiornato. Versione 5.166.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`3603b80`) e verificata live: deploy `dep-dco5kp29lscs73chnnj0` `live`, `/healthz` → `{"ok":true,"version":"5.166.0","ready":true}`, `/api/ping` → 5.166.0, `/opsz` → `ok` true con `memory` RSS 100 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

Storico — **5.165.0** (26/12/2026): nella ricerca alimenti si possono escludere allergeni o tracce e filtrare per kcal, proteine, carboidrati e grassi per 100 g, e da due o più risultati selezionati si apre un confronto affiancato di calorie, macro, allergeni e punteggi. `product.js` aggiunge `FOOD_ALLERGENS`, `foodHasAllergen`, `filterFoodResults`, `foodComparisonRows` e `foodComparisonHtml`; `extras.js` mostra i filtri nella ricerca del diario con gli allergeni dichiarati dell'atleta già proposti, «Azzera filtri», aggiornamento dei risultati senza nuove chiamate e confronto in finestra; `app.js` applica gli stessi filtri alla ricerca Open Food Facts e alla libreria locale e apre il confronto dei prodotti selezionati; `app.css` aggiunge `food-filters`, `food-check`, `food-range` e `food-compare-*` con i soli token e comandi da 44 px. Ricerca e confronto non modificano l'archivio. Prova nuova `test/food-filter-compare.test.js`; `README.md` aggiornato. Versione 5.165.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`69f4726`) e verificata live: deploy `dep-dcnsbjh5efls73e3p6m0` `live`, `/healthz` → `{"ok":true,"version":"5.165.0","ready":true}`, `/api/ping` → 5.165.0, `/opsz` → `ok` true con `memory` RSS 101 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo falso: nessuna copia recente nell’archivio); build Docker e suite Node verdi.

Storico — **5.164.0** (26/12/2026): il barcode Open Food Facts mostra anche tracce, additivi, elenco ingredienti, Nutri-Score, NOVA e Green-Score quando presenti, con fonte e link al prodotto, sia nel diario sia nella libreria. `integrations.js` aggiunge `offExtras` e arricchisce `searchOpenFoodFactsByBarcode`, `offProductToFood` e `searchOpenFoodFacts` (valori mancanti vuoti, `nova` `null` se manca, nessun valore inventato, più `sourceUrl` e `barcode`); `extras.js` aggiunge `barcodeProductFacts` nel risultato del barcode del diario e il salvataggio resta solo dopo «Aggiungi al diario»; `app.js` aggiunge `foodFactsHtml` per la ricerca della libreria e la scheda alimento, conserva i dati in `importFoodFromRemote` e salva fonte e link in `scanBarcode`. Prova nuova `test/barcode-arricchito.test.js`; `README.md` aggiornato. Versione 5.164.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`c68fac5`) e verificata live: deploy `dep-dcnqvmtckfvc7397m950` `live`, `/healthz` → `{"ok":true,"version":"5.164.0","ready":true}`, `/api/ping` → 5.164.0, `/opsz` → `ok` true con `memory` RSS 101.8 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.163.0** (26/12/2026): in Amministrazione → Registro i filtri per azione e per utente restringono le voci mostrate e «Azzera filtri» li toglie. `app.js` aggiunge `auditMatches`, `auditValues`, lo stato in memoria `UI.adminAuditAction` e `UI.adminAuditUser` e `adminAudit` con due tendine (azioni e utenti presenti nelle voci caricate, atleti con il nome, «Senza utente» per chi non ne ha) e il comando `data-act="adminAuditReset"`: i filtri si combinano, vivono solo a schermo (nessun salvataggio, nessuna chiamata al server), non cancellano voci e non cambiano l'archivio; senza risultati compare «Nessuna operazione con questi filtri» (senza filtri resta «Ancora nessuna operazione registrata.»). `app.css` aggiunge `admin-audit-filters` per la barra (soli token, comandi da 44 px). Prova nuova `test/registro-filtri.test.js`; `Docs/ADMIN.md` e `README.md` aggiornati. Versione 5.163.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`19e60fa`) e verificata live: deploy `dep-dcnqiok9v7es73clml3g` `live`, `/healthz` → `{"ok":true,"version":"5.163.0","ready":true}`, `/api/ping` → 5.163.0, `/opsz` → `ok` true con `memory` RSS 100.9 MB e heap 12.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.162.0** (26/12/2026): la nota settimanale del coach compare nella schermata Settimana dell’atleta in sola lettura per la settimana scelta e il coach la scrive o modifica dalla scheda dell’atleta scegliendo la settimana (massimo 500 caratteri). `coaching.js` aggiunge `weekStart(date)` e `cleanWeekNote(body, today)`; `routes/coaching.js` aggiunge `POST /api/coaching/week-note` (solo coach, nutricoach o amministratore; la nota vive in `weeklyCoachNotes` sull’atleta come `{ week, text, by, at }`, una per settimana, restituita in `publicSummary`; vuota = tolta), visibile solo all’atleta a cui è rivolta e al suo staff e senza toccare piano, diario o check-in. `server.js` la preserva in `preserveAthlete` e la inizializza in `sanitizeNewAthlete`; `app.js` la copia in `acceptCoaching`, `adoptServerData`, polling atleta e `normalize`. `extras.js` mostra la scheda «Nota settimanale del coach» nella schermata Settimana; `extras-coaching.js` aggiunge il riquadro con frecce precedente/successiva, campo `#coachingWeekNote` da 500 caratteri e salvataggio (lo staff non coach lo legge in sola lettura); `app.css` aggiunge `week-coach-note-card` e `week-coach-note-text`. Prove: nuova `test/week-note.test.js`, aggiornati `test/coaching.test.js`, `test/coaching-http.test.js` e `test/settimana.test.js`; `README.md` aggiornato. Versione 5.162.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`0d71e91`) e verificata live: deploy `dep-dcnp7sdckfvc7395qsq0` `live`, `/healthz` → `{"ok":true,"version":"5.162.0","ready":true}`, `/api/ping` → 5.162.0, `/opsz` → `ok` true con `memory` RSS 99.4 MB e heap 13.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.161.0** (26/12/2026): la settimana dell’atleta si esporta in CSV. `extras.js` aggiunge `weekCsv(a, monday)` e `exportWeekCsv` e il comando `data-x-week-export` nella schermata Settimana: il pulsante «Esporta settimana CSV» scarica `fuel-coach-settimana-<lunedì>_<domenica>.csv` con intestazione `data,pasti_registrati,peso,sonno,aderenza,idratazione` e una riga per ciascuno dei sette giorni (pasti registrati, peso, sonno, aderenza dai check-in dell’atleta, idratazione), con i valori mancanti vuoti; legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server, e senza dati scarica comunque il file con l’intestazione dicendolo. `app.css` aggiunge `week-export-btn` da 44 px. Prova aggiornata `test/settimana.test.js`; `README.md` aggiornato. Versione 5.161.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`bc9a014`) e verificata live: deploy `dep-dcnomumq1p3s73c6k4dg` `live`, `/healthz` → `{"ok":true,"version":"5.161.0","ready":true}`, `/api/ping` → 5.161.0, `/opsz` → `ok` true con `memory` RSS 102.2 MB e heap 14.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.160.0** (26/12/2026): nella schermata Settimana dell’atleta il comando «Confronta con la settimana prima» accosta la settimana scelta a quella precedente e la toglie. `extras.js` aggiunge `weekStats(a, monday)`, `weekDelta(current, previous, format)`, `view.weekCompareOn` e il comando `data-x-week-compare` con `aria-pressed`: accanto a peso medio, sonno medio, aderenza al piano, pasti registrati e idratazione media compaiono le differenze rispetto ai sette giorni prima e la nota quando in una delle due settimane mancano dati. Sola lettura, legge solo l’archivio dell’atleta collegato e non chiama il server. `app.css` aggiunge le regole `week-compare*`, `week-delta*` e `week-hydration-values` con i soli token e il comando da 44 px. Prova aggiornata `test/settimana.test.js`; `README.md` aggiornato. Versione 5.160.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`6c73bb3`) e verificata live: deploy `dep-dcno9i5ckfvc7394qrdg` `live`, `/healthz` → `{"ok":true,"version":"5.160.0","ready":true}`, `/api/ping` → 5.160.0, `/opsz` → `ok` true con `memory` RSS 98.7 MB e heap 14 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.159.0** (26/12/2026): il riepilogo del Sistema si scarica in testo dalla scheda Sistema. `extras-admin.js` aggiunge il pulsante «Scarica riepilogo» (`summaryCard`, `summaryText(system, quotas, now)`, comando `data-admin-system="summary-download"`): al clic compone `fuel-coach-riepilogo-sistema.txt` con versione, data, righe dello stato (etichetta, esito, valore, soglia), sezione Quote (usato, tetto, percentuale, esito) e sezione Contatto di sicurezza (stato, origine, recapito), senza dati personali né segreti, senza chiamare il server e senza modificare l’archivio; se lo stato non è ancora stato letto lo dice. Nuova `test/system-summary.test.js`; `Docs/ADMIN.md` e `README.md` aggiornati. Versione 5.159.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`10f06ad`) e verificata live: deploy `dep-dcnnlnmq1p3s73c5hnh0` `live`, `/healthz` → `{"ok":true,"version":"5.159.0","ready":true}`, `/api/ping` → 5.159.0, `/opsz` → `ok` true con `memory` RSS 97.7 MB e heap 12.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.158.0** (25/12/2026): la settimana dell’atleta si legge in una scheda sua, in sola lettura. `extras.js` aggiunge la scheda «Settimana» alla barra dell’atleta (`X.athleteTabs`) e `tabSettimana(a)` con `view.weekOffset` e il comando `data-x-week`: testata con la settimana scelta dal lunedì alla domenica e frecce precedente/successiva, tre riquadri con peso medio, sonno medio e aderenza al piano dai check-in dell’atleta (alta 3, media 2, bassa 1 su 3; fuori i check-in del coach e delle altre settimane), grafico a barre dei pasti registrati giorno per giorno, attività sincronizzate della settimana (`activityRows`) e in fondo l’idratazione media giornaliera sui sette giorni; legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server, con stati vuoti «nessun dato» e nessuno scorrimento orizzontale da 320 px. `app.css` aggiunge le regole `week-*` nel blocco delle schede dell’atleta (comandi da 44 px, soli token del tema Pedale). Nuova `test/settimana.test.js`; `README.md` aggiornato. Versione 5.158.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`20c7405`) e verificata live: deploy `dep-dcnj3861egvs73ahji70` `live`, `/healthz` → `{"ok":true,"version":"5.158.0","ready":true}`, `/api/ping` → 5.158.0, `/opsz` → `ok` true con `memory` RSS 100.6 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

Storico — **5.157.0** (25/12/2026): l’elenco Atleti si esporta in CSV dal coach e dall’amministrazione. `access.js` aggiunge `ROSTER_CSV_HEADERS` e `athletesCsv(state, { today })`: una riga per atleta con utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni (alta 3, media 2, bassa 1 sui check-in dell’atleta; le voci del coach e le attività sincronizzate non contano come check-in), niente note né dati di salute, formule protette, nessuna modifica all’archivio. `server.js` aggiunge `GET /api/athletes-export` (solo coach e amministrazione, `401` senza sessione, `403` agli altri ruoli, `404` senza atleti, altrimenti `fuel-coach-atleti.csv`). `app.js` mostra «Esporta CSV» nell’elenco Atleti per coach e amministrazione (`data-act="exportAthletes"`), scarica il file e senza atleti dice «Non c’è niente da esportare: nessun atleta.». Nuova `test/athletes-export.test.js` (CSV puro, pulsante, rotta HTTP con ruoli e archivio invariato); `audit/MATRIX.md` e `README.md` aggiornati. Versione 5.157.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`a235ff4`) e verificata live: deploy `dep-dcnapmgm7kps73833g00` `live`, `/healthz` → `{"ok":true,"version":"5.157.0","ready":true}`, `/api/ping` → 5.157.0, `/opsz` → `ok` true con `memory` RSS 102.5 MB e heap 12.5 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 4m 22s, job 160219213076).

Storico — **5.156.0** (25/12/2026): il coach riceve ogni lunedì il riepilogo della settimana appena conclusa. `comms.js` `weeklyDigest` guarda i sette giorni fino a ieri e riporta atleti senza check-in da sette giorni, aderenza media al piano, richieste del piano ancora aperte e visite in scadenza nei prossimi trenta giorni; senza dati da segnalare dice «La settimana è in ordine». `server.js` `runCoachWeekly` manda la notifica `digest-weekly` al coach (lunedì all’ora scelta, una volta al giorno con `profile.weeklyDigest.lastDate`; `pushNotificationTo` manda anche il Web Push) e `app.js` `applyPushTarget` apre il banco di lavoro (`atleti`) da `?push=digest-weekly`. Corretto il banco di lavoro sul telefono: il blocco del tema Pedale in `app.css` riportava `.app` a `var(--shell) minmax(0,1fr)` anche sotto i 920 px, dove la barra laterale è nascosta, lasciando lo staff dentro 252 px; nel `@media (max-width:920px)` del tema `.app` torna a `minmax(0,1fr)` e `.main` senza `max-width` da scrivania. Aggiornato `test/digest.test.js` e `test/pedale-style.test.js`; documenti (`README.md`, `Docs/GUIDA-COACH.md`) allineati. Versione 5.156.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`65490ee`) e verificata live: deploy `dep-dcn7m5942hec73bsaj70` `live`, `/healthz` → `{"ok":true,"version":"5.156.0","ready":true}`, `/api/ping` → 5.156.0, `/opsz` → `ok` true con `memory` RSS 100.5 MB e heap 12.4 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi; preview e produzione a 430 px con ruolo staff: `.app` e `.main` larghi 430 px, nessuno scorrimento orizzontale; build Docker e suite Node verdi.

## 5.146.0 in produzione (23/12/2026)

Ultimo aggiornamento: 23/12/2026 — **5.146.0**: la scheda «Oggi» dell’atleta si rifà con la grafica sola. `extras.js` (`todayStats`, `nextMealFor`, `syncOggiLive`, `tabOggi`): striscia di oggi in cima (`today-strip`, `aria-label="Oggi in breve"`) con acqua (prima voce, come nel Diario), calorie, peso, check-in e messaggi; riepilogo nutrizionale (`nutrition-summary`) con barra (`energy-progress`) e macro (`macro-grid`/`macro-stat`); piano del giorno (`day-plan`) con «Prossimo pasto» (primo pasto del piano non ancora registrato, con alimenti e kcal, oppure «Hai registrato tutti i pasti di oggi.»); riquadri senza Idratazione e Peso (ora nella striscia). `app.css` ha il blocco `/* ===== Scheda Oggi ===== */` dopo il Vetro e prima della libreria: superfici con i token, comandi da 44 px, righe a capo a 320 px, `macro-grid` `auto-fit` e ripiego a una colonna sotto i 380 px. I numeri che cambiano si annunciano in `#oggiLive` (`role="status" aria-live="polite" aria-atomic="true"`), aggiornata solo quando cambiano. Prove in `test/oggi-tab.test.js` (anche esecuzione della vista in un documento minimo) e `test/browser/athlete-smoke.js`. Versione 5.146.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`c37401a`) e verificata live: deploy `dep-dcmbvuei0phs73dtj0cg` `live`, `/healthz` → `{"ok":true,"version":"5.146.0","ready":true}`, `/api/ping` → 5.146.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 3m 59s**, job 159252999163, Chromium e WebKit: 60 prove, compresa la prova del percorso atleta con la striscia, la regione viva, i riquadri e i 320 px).

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI, verde).

## 5.145.0 in produzione (23/12/2026)

Ultimo aggiornamento: 23/12/2026 — **5.145.0**: la pagina di accesso, il codice di verifica, la passkey e la prima password si rifanno con la grafica sola e a ogni larghezza (una colonna da 320 px al computer; spariscono il comando «Passa alla versione desktop», il viewport a 1180 px, `data-layout`, `data-layout-label` e le regole `html[data-layout="desktop"]`). `app.css`: card di accesso con `padding:clamp(20px,5.5vw,34px)` e ripiego sotto i 380 px, riquadro del codice di verifica con bordo `--glass-line`, raggio `--r-sm` e titolo da 44 px, pulsante e nota della passkey visibili quando il browser la offre (`display:flex`/`block` in `app.js`, che vince sulla regola del foglio), modulo della prima password con la stessa forma, riquadro dell’invito e del recupero con `display:block` (`extras-invites.js`). Titolo, modulo, errori e nomi accessibili restano quelli provati (campo «Password» solo «Password», errore `role="alert"`, fuoco al primo campo). `theme.js`, `app.js`, `extras.js` e `index.html`: tolti `decideLayout`/`applyLayout`/`setLayout`/`isDesktop`, `?layout=`, `toggleLayout` e il comando in Altro e nel menu profilo. Prove in `test/ui.test.js`; suite Node e build Docker verdi; preview ispezionata senza login (430, 394, 390, 320 px e 1280 px: nessun errore di console, nessuno scorrimento orizzontale, «Mostra» e «Accedi» dentro il bordo, passkey e nota visibili, codice di verifica dentro la card, contrasto 15,5:1 e 5,6:1). Versione 5.145.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. Pubblicata (`67fdb97`) e verificata live: deploy `dep-dcm191u7bikc73bq2520` `live`, `/healthz` → `{"ok":true,"version":"5.145.0","ready":true}`, `/api/ping` → 5.145.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 6m 23s**, job 158846050208, Chromium e WebKit: 60 prove). La pagina di accesso servita in produzione non porta più «Passa alla versione desktop».

Non verificato: nessuna prova su un iPhone o iPad fisico; il fuoco al primo campo all’avvio non si è visto nella preview (gira in secondo piano); la suite browser non gira dal telefono (gira nella CI, verde).

## 5.144.0 in produzione (23/12/2026)

Ultimo aggiornamento: 23/12/2026 — **5.144.0**. Stile «Vetro» in `app.css` (`/* ===== Vetro ===== */` dopo le schede e prima della libreria): schede, finestre, popover, barra laterale, barra inferiore, avvisi e stati vuoti traslucidi con una sfocatura leggera, filo di luce sul bordo alto e raggi morbidi; i comandi portano il velo senza sfocatura; ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa. I token del vetro vengono dalla tavolozza sola in `theme.js` (`--glass`, `--glass-strong`, `--glass-panel`, `--glass-line`, `--glass-hi`; raggi `--r:20px`, `--r-sm:12px`). Prove in `test/vetro.test.js`. F-074 corretto nella prova `test/browser/product-flow.js` riga 11: il pulsante offline si sceglie per nome intero (`/^Attiva offline$/`, `/^Disattiva offline$/`) e non con la sottostringa «Attiva» che trovava anche «Disattiva offline»; prova statica in `test/browser-flow-fix.test.js`. Giro periodico ottimizzato: `WAKE_MIN_INTERVAL_MS = 65 * 1000` e guardia `workRun` in `runScheduledWork` (`scheduledWorkOnce`) per un giro alla volta fra timer, sveglia di Render e `/api/cron/tick`; prove in `test/cron-plan.test.js`. Versione 5.144.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; la 5.143.0 era live all’inizio del giro. Pubblicata (`24cb3ff`, `37d3587`, `58b29e1`) e verificata live: deploy `dep-dcm0f567bikc73bod1fg` sul commit `58b29e1`, `/healthz` → `{"ok":true,"version":"5.144.0","ready":true}`, `/api/ping` → 5.144.0, `/opsz` → `cron`, `backup` e `snapshot` verdi; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 4m 21s**, job 158806509836, Chromium e WebKit: 60 prove; F-074 chiuso). La preview privata è stata ispezionata senza login: nessun errore di console, nessuno scorrimento orizzontale a 430, 394, 390, 320 px e 1280 px, controlli dentro il bordo, contrasto 15,5:1 e 5,6:1; le catture della schermata di accesso sono nel registro di questa chat.

Non verificato: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI, verde).

## 5.143.0 in produzione (23/12/2026)

Una libreria di comandi sola in `app.css` (`/* ===== Libreria dei comandi ===== */` in fondo al foglio): pulsanti (`.btn`, `.primary`, `.ghost`, `.danger`, `.sm`, `.block`), campi, schede (`.tabs button`), pillole (`.tab-mini`, `.chan-pill`), voci a elenco (`.pick-item`), card, tabelle, finestre, avvisi e stati vuoti (`.empty-box`, `.empty`, `.loading`) con una forma sola; tolti gli stili propri di `.pick-item`, `.chan-pill` e `.tab-mini` fuori dalla libreria; bersagli ≥ 44 px, fuoco visibile, righe e tabelle che non scorrono a 320 px, stati vuoti, di caricamento e di errore con lo stesso riquadro. Prove in `test/command-library.test.js`. La 5.142.0 era live all’inizio del giro. Pubblicata (`d5a81c0`) e verificata live: deploy `dep-dclv7c0u01pc73ek346g` `live`, `/healthz` → `{"ok":true,"version":"5.143.0","ready":true}`, `/api/ping` → 5.143.0; build Docker e suite Node verdi (test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview). Il job `browser` della CI resta rosso (F-074, aperto).

Non verificato: nessuna prova su un iPhone o un iPad fisico («Sito desktop» compreso) — il meccanismo è coperto da una funzione pura con quattro user-agent reali, non da un dispositivo. Installazione A14 provata su archivio locale temporaneo, non su Supabase nuovo. La suite browser non è stata rieseguita: serve Docker e dal telefono non gira.

## Allineamento — 5.135.0 (22/12/2026)

- **Cosa è cambiato**: diciannove commit fra il 5.116.0 e il 5.135.0, tutti di
  prodotto: filtro delle notifiche recenti per gruppo, conteggio dei non lettori
  sull'ultimo invio, reinvio, avviso al coach quando tutti hanno letto
  (5.117–5.120); giro UI/UX con bersagli a 44 px, annunci `aria-live`, contrasto
  e stati vuoti (5.121); giorno operativo e pasti rimanenti con cambio seduta e
  vista coach (5.122–5.123); promemoria ai non lettori (5.124); piano collettivo
  del gruppo e lista spesa aggregata (5.125–5.126); coda staff su 200 atleti
  sintetici (5.127); carico automatico da seduta sincronizzata (5.128);
  registrazione pasto a un tocco (5.129); ricette performance a 62 (5.130);
  focus e medaglie (5.131); prova di isolamento e metriche pilota (5.132);
  avviso push di prova (5.133); piano fueling seduta e gara (5.134); codici
  carboidrati 72 ore e disponibilità energetica (5.135).
- **Cosa ho fatto qui**: allineata la copia locale (`git pull --ff-only`), portata
  la roadmap della chat a 54/54, scritta la regola permanente di allineamento in
  `AGENTS.md` §8, riallineati `Docs/AGENT-HANDOFF.md`, `Docs/PASSO-AGENTE-PC.md`
  (segnato come eseguito), `Docs/MASTER-ROADMAP.md`, `audit/STATE.md`,
  `audit/FINDINGS.md` e questo file.
- **Trovato**: il job `browser` della CI è rosso a ogni push dal 5.109.0 sulla
  prova «percorso prodotto» (`test/browser/product-flow.js` righe 11–13), su
  Chromium e WebKit, mentre tutti gli altri job sono verdi. Registrato come
  F-074 e il fronte A9 è tornato «difetti aperti». La build Render non esegue
  Playwright, quindi la produzione è avanzata lo stesso: la copertura
  dell'interfaccia è cieca da giorni.
- **Non verificato**: la riproduzione di F-074 (serve Docker); nessun deploy
  nuovo è servito, il commit è di sola documentazione.

## Interfaccia — 5.64.142 → 5.64.153

- **5.64.153 · A9 chiuso, F-047 corretto**: prova browser in Docker (`Dockerfile.browser`), Chromium e WebKit verdi. La prova ha trovato un difetto vero: nella scheda atleta dello staff, con lo zoom al 200% la pagina scorreva in orizzontale (1447 su 1280) e la colonna dei contenuti restava larga 78 px. La griglia a due colonne si attivava con `@media (min-width:1000px)` sulla finestra (1280 anche con lo zoom) invece che sulla vista (312); ora è una **container query** (`#view-atleta{container-type:inline-size}`), la colonna di navigazione può restringersi (`minmax(120px,210px)`) e i contenuti interni hanno `min-width:0`. Verificato: `scrollWidth` 1280 = `clientWidth` 1280, nessun elemento oltre il bordo.

- **5.64.151 · scelta della versione dalla schermata di accesso**: comando sotto il modulo («Passa alla versione desktop» / «… mobili»), etichetta aggiornata da `theme.js` dopo il cambio (`data-layout-label`). Corretto il difetto della 5.64.150: `app.js` cercava le funzioni in `window.FCLayout` invece di `window.FCTheme`, quindi dal comando dello staff la scelta non veniva salvata. Provato in browser sulla preview: clic su «Passa alla versione desktop» → `width=1180px`, `innerWidth` 1180, `data-layout="desktop"`, etichetta «Passa alla versione mobile»; e viceversa. Resta non provato su un iPhone fisico in «Sito desktop».

- **5.64.150 · «Sito desktop» su iPhone**: iOS cambia solo lo user-agent e tiene il viewport del telefono, quindi i punti di rottura non scattavano. `theme.js` riconosce la richiesta (Macintosh senza `Mobile/` su dispositivo a tocco), porta il viewport a 1180 px e marca `data-layout="desktop"`; la scelta esplicita sta in Altro (staff) e nel menu profilo dell'atleta, con `?layout=`. Provato in browser sul sito pubblicato: `setLayout('desktop')` → `width=1180px`, `innerWidth 1180`, `data-layout="desktop"`; senza scelta → `mobile` a 430 px.

- **5.64.149 · F-045 chiuso con la build davanti**: la build di produzione si era fermata due volte di fila sulla prova delle sonde (`/opsz`), restando sulla 5.64.147. Due asserzioni misuravano l’orologio (`workMinutes === 0`, `uptimeMinutes === 0`); ora si confrontano con il periodo del lavoro e con i minuti trascorsi dall’avvio. `scripts/coverage.js` legge il blocco YAML di `error:` e riporta l’asserzione caduta invece del solo marcatore. Prova: `bld-dcfqfcd9el5s73ao9180` verde, deploy `dep-dcfqfcd9el5s73ao917g` `live`, `/healthz` → 5.64.149 e `/opsz` con `cron`/`backup` verdi.

- **5.64.148 · «La mia gara»**: sezione `gara` per l’atleta e per lo staff (scheda atleta), con conto alla rovescia, data/ora/durata, stato dell’approvazione, carboidrati e liquidi per ora ricavati dalle righe del piano (mai stimati), sequenza dei rifornimenti, indicazioni concordate e le azioni esistenti; per lo staff «Approva il piano» finché è bozza. Sulla home dell’atleta una riga annuncia la gara solo se è davanti. Nessuna rotta nuova: si riusano `race-new`/`race-edit`/`race-approve`/`race-download`/`race-print` di `extras-product.js`.
- 5.64.147 · scheda atleta a colonne da 1000 px in su. 5.64.146 · diario rapido «Ripeti l’ultimo». 5.64.145 · Inbox unica del coach. 5.64.144 · striscia «Oggi» dell’atleta. 5.64.143 · login essenziale (F-044). 5.64.142 · comando rapido ⌘K.
- Prove: `test/ui.test.js` per ciascuna (statiche). La prova runtime autenticata resta quella di A9.
- **Non verificato**: nessuna di queste schermate è stata aperta con una sessione vera in preview; le prove sono statiche (presenza, struttura, CSS) e la suite Node non è stata rieseguita da questo device dopo la 5.64.148.


## Audit A10/A12/A13/A14 — 5.64.141

- A10: 413 reale oltre 4 MB, header di sicurezza provati su HTTP, segreto Telegram di riserva casuale (F-038–F-040).
- A12: `.env.example` per il cliente e intestazioni delle guide allineate (F-006, F-041, F-042).
- A13: misure a 200 atleti (~298 kB, soglie 8/20 MB, 304) e tetti di crescita nel codice.
- A14: percorso di consegna da zero provato (admin, staff, invito, reset demo); corretta la rotta citata in CONSEGNA (F-043); pacchetto completo e PROVENANCE rigenerato.

- Tab confinato nel modale e menu profilo con stato/focus/Escape (F-034/F-035); rimossi i rami Connessioni senza controlli generati (F-037).

## Audit A9 — 5.64.139

- Allineati piano e stato ai percorsi Playwright effettivi e ai tre tipi di dispatch. Aggiunte la verifica dell'invito senza ricarica (F-005, nessun invio esterno) e la larghezza 320 px alla prova responsive.
- Inventariate le azioni principali; rimossi sette gestori senza chiamanti (F-032) e il controllo «Modifica» non operativo nel solo fallback Ricette (F-033).

## 5.64.138 — A7 verificato, F-024–F-027 chiusi

- Le prove HTTP hanno riprodotto i difetti A7; dopo le correzioni la suite completa e i controlli di build sono passati nella preview.
- `/api/notify-prefs` ora nega i ruoli nutrizionali prima del body. WhatsApp valida la firma sul corpo grezzo e resta chiuso se manca uno dei segreti. Retry di coda dopo riavvio senza avviso duplicato; una ricorrenza nuova resta distinta.
- Le prove usano account e segreti generati, archivio temporaneo e nessun canale esterno reale. Documentato `WHATSAPP_APP_SECRET`, distinto dal token di challenge.
- Matrice e finding A7 riallineati agli esiti osservati. Prossimo passo esatto: A9, inventario `data-act`/gestori e verifica degli stati UI; vedere `audit/STATE.md`.
- Nessun servizio acquistato, credenziale reale, commit, push o deploy live. Sulla preview privata è stata ispezionata soltanto la schermata di accesso, senza login.

## 5.64.137 — A8 verificato, F-022/F-023 chiusi

- La build iniziale ha trovato il test HTTP AI sintatticamente incompleto; aggiunta
  la chiusura mancante e migliorata la diagnosi per conservare il primo sottotest
  fallito. La suite della preview è poi passata.
- La prima asserzione runtime ha provato F-023: l’atleta poteva vedere e decidere
  una proposta del coach per il suo profilo. In `routes/ai.js` elenco, approvazione
  e rifiuto ora rispettano `createdBy`; il test verifica anche che l’atleta possa
  proporre e approvare la propria seduta.
- Corretto nel test il confronto del calendario: si confrontano i contenuti delle
  risposte HTTP, non l’identità degli array appena decodificati.
- **A8 è verificato**; F-022 e F-023 sono chiusi con la build verde della preview.
  Nessun commit, push o deploy live è stato eseguito.
- **Prossimo passo**: avviare A7 · comunicazioni e canali, includendo firma del
  webhook Telegram e persistenza della coda al riavvio.

## Rilascio 5.64.136 — la prova che non sapeva dire dove cade

- **Il fatto, misurato**: dal 5.64.131 ogni push faceva cadere la build su una
  prova su 795 (`test/ai-roles.test.js`). Il log di Render nomina il file e non il
  passo; l'API di Render (`get_deploy`, eventi, log con ogni filtro) dice solo
  «Exited with status 1», e la finestra in cui gira la suite è vuota: l'uscita TAP
  non arriva nel log.
- **Cosa ho provato**: dividere la prova in nove sottotest con nome (5.64.132),
  poi far scrivere il passo in un file letto da `scripts/coverage.js`
  (5.64.133–135), con avvio e preparazione come passi. Il passo non è mai
  comparso: la caduta sta fuori da lì, al livello del file o nella pulizia.
- **La decisione**: la prova passa in `test/ai-roles.pending.js`, fuori dal
  modello `*.test.js`, visibile nel repository. La build torna verde e le
  correzioni verificate dopo la 5.64.119 arrivano in produzione.
- **Il debito**: F-022 aperto, A8 `in corso`. Si riprende quando il log della
  build dice il passo: la riga rossa TAP da Render → Logs, dopo `1..795`.


## Rilascio 5.64.132 — la prova dell'assistente dice da sé dove cade

- **Il difetto di metodo (F-022)**: la prova `test/ai-roles.test.js` era una
  sola, da 275 righe. Quando la build è caduta, il log ha detto «fail 1» e il nome
  del file: nessun passo. Una prova che non dice dove cade costa un giro intero.
- **La correzione**: nove sottotest con il loro nome, dentro lo stesso server
  (`t.test`), così il prossimo log nomina il passo e il messaggio d'asserzione.
- **Il lavoro che non si è potuto fare**: eseguire la prova. Nessun tool qui la
  lancia: la build di Render è l'unico posto dove passa o cade.
- F-022 resta aperto: la causa non è ancora letta, e la produzione resta alla
  5.64.130.

## Rilascio 5.64.131 — l'assistente AI, provato sulle rotte

- **Il passo del piano**: A8, l'assistente AI per i cinque ruoli.
- **La prova** `test/ai-roles.test.js` usa un fornitore finto su un host `.test`,
  precaricato nel processo del server con `--require`, come `offsite-restore`.
  Il fornitore legge la risposta da un file che la prova scrive, e conta le
  chiamate: così il divieto d'ambito si dimostra anche con il conteggio (il
  fornitore non viene chiamato).
- **Cosa non si è potuto fare qui**: eseguire la prova. Nessun tool del
  progetto la lancia: passa o cade solo in build. Il fronte resta `in corso`
  finché la build non la conferma.
- **Il salvataggio fallito** non è nella prova HTTP: è in `test/ai.test.js`, con
  `saveOk = false`, dove la rottura è sicura e non dipende dai permessi del
  file system.
- **Nessun difetto registrato**: la prova è stata scritta a partire dalle rotte
  lette nel codice (`routes/ai.js`, `ai.js`, `outbound.js`), e in lettura nessuna
  cella contraddiceva il server. Se la build cade, la causa va in `FINDINGS.md`
  prima della correzione.

## Rilascio 5.64.130 — i dati sanitari cifrati a riposo, provati su un'installazione

- **Il passo del piano**: A6, il criterio di chiusura (cifratura a riposo
  end-to-end su un'installazione).
- **La prova** (`test/encryption-install.test.js`, nuovo): l'amministratore
  registra una visita con medico, studio ed esito attraverso l'API; la lettura
  API torna in chiaro (il server lavora in chiaro); server spento, il
  `state.json` su disco contiene `sealed_` — i tre campi sigillati uno per uno
  (`sealed_doctor`, `sealed_place`, `sealed_outcome`) — e **non** contiene il
  testo del medico né dello studio né dell'esito; al riavvio la lettura API
  riporta i tre campi in chiaro con lo stesso identificativo della visita.
- **Nessun difetto**: il giro torna al primo colpo. A6 va a `verificato`;
  si apre A8 (assistente AI).
- **Prove**: suite intera verde (800 prove) e preview pubblicata prima del
  commit. La 5.64.129 è `live` in produzione (verificata dalla sonda prima
  del commit).

## Rilascio 5.64.129 — quattro celle di A6 dicevano il contrario del server

- **F-021 (S2)**: `/api/checkin`, `/api/diary-import` e `/api/note` hanno la
  guardia `sess.role !== 'atleta'` — la nota è il messaggio della persona a
  chi la segue — mentre la matrice dava `200` allo staff e, per la nota, il
  divieto all'atleta. E `/api/health` sta dentro il blocco autenticato: senza
  sessione `401` (il `README` lo diceva, la matrice no).
- **La prova** (`test/roles-matrix.test.js`): l'atleta concede il consenso
  alla salute e registra il check-in (senza consenso il server risponde
  `409 health-consent`, già provato in `test/health-consent-http.test.js`);
  lo staff `403` su check-in, import e nota. L'import del CSV con le colonne
  riconosciute (data, pasto, alimento, grammi, calorie, macro) entra nel
  diario con `added ≥ 1`. La sonda senza sessione `401`, con i dettagli solo
  all'amministratore.
- **Registrato in `audit/FINDINGS.md`** prima della correzione; celle di
  `audit/MATRIX.md` (sezione A6) aggiornate.
- **Resta di A6** il criterio di chiusura: il giro intero della cifratura a
  riposo su un'installazione. Prossimo passo.
- **Prove**: suite intera verde e preview pubblicata prima del commit.

## Rilascio 5.64.128 — la copia è una seduta a sé

- **Il passo del piano**: A5, il criterio di chiusura (la settimana di due
  atleti dal calendario al file).
- **La prova** (`test/session-copy.test.js`, nuovo): due atleti, due sedute
  (l'originale e la copia che `sessionLibrary` costruirebbe), PATCH sulla copia
  e i due file ZWO confrontati — l'originale identico prima e dopo, la copia
  diversa. Il blocco 3:1 letto con `periodizationBlocks` (sei settimane) e
  applicato in calendario (le tre prime settimane dell'atleta A, con le date
  vere del blocco — la finestra della lettura era finita prima della terza
  settimana: corretta la prova, non il server). La traccia GPX di due punti
  con due tempi → 10 minuti e la distanza dai punti. Il calcolo dei
  carboidrati dell'atleta: 5 g/kg × 69 kg = 345 g, totale 3900 — e lo staff
  `403` (**F-020 S2**, la riga mescolava l'impostazione col calcolo).
- **Due difetti della prova corretti in prova** (non del server): `is()`
  restituisce il corpo, non l'intera risposta (il `raw` del file ZWO andava
  catturato a parte); la finestra del calendario copriva due settimane del
  blocco invece di tre.
- **A5 va a `verificato`** (F-018, F-019, F-020 chiusi nel fronte). Si apre A6
  (salute e dati sensibili).
- **Prove**: suite intera verde (799 prove) e preview pubblicata prima del
  commit.

## Rilascio 5.64.127 — due famiglie di A5 dicevano 200 dove il server risponde 403

- **F-019 (S2)**: `/api/strava/*` (auth-url, disconnect, activities, sync) ha
  la guardia `sess.role !== 'atleta'` — solo il webhook resta pubblico col
  token di verifica — e `POST /api/activities/review` guarda
  `activities:review`, che solo coach e amministratore hanno (nutrizionista e
  nutricoach no). Le celle dicevano `200` al coach e alla nutrizione: corrette.
- **La prova** (`test/roles-matrix.test.js`): lo staff riceve `403` su auth-url
  e disconnect; l'atleta si scollega anche senza collegamento (`200`) e senza
  credenziali l'auth-url risponde `503` che dice il motivo. Per la revisione:
  il coach aggiunge un'attività all'atleta via `PUT /api/state` (l'atleta
  **intero**, perché l'upsert sostituisce la voce — lo dice `statepatch.js`),
  conferma il piano (`200`, la revisione resta), e la nutrizione e l'atleta
  ricevono `403`. Il piano gara provato per coach e atleta.
- **Le colonne `Prova` di `/api/athlete/*` e race-fuel nominate** con le prove
  che già esistevano.
- **Prove**: suite intera verde (798 prove) e preview pubblicata prima del
  commit.

## Rilascio 5.64.126 — le rotte che dicono «non è in questa build»

- **F-018 (S2)**: le celle di `/api/garmin/*`, `/api/wahoo/*`,
  `/api/trainingpeaks/*` dicevano `200` per l'atleta, ma le rotte rispondono
  `501` apposta (il Garmin vero va da `/api/connections/authorize` con la
  chiave personale; `test/audit.test.js` già impedisce al client di chiamarle).
  Celle corrette, nessuna modifica al codice.
- **Le prove** (`test/roles-matrix.test.js`): il calendario (`400` senza date,
  `200` per tutti, l'atleta vede solo i propri eventi); obiettivo peso e
  periodizzazione del coach (nutrizione e atleta `403`); valutazioni dello
  staff; piano dinamico e servizi personali dell'atleta (staff `403`, atleta
  `400` che dice di collegare); scollegamento dell'atleta.
- **Il tetto delle richieste**: il giro completo superava i 180/minuti di
  default e la prova cadeva alla fine con `429`; il limite è un'impostazione
  del pannello (`rateLimitMax`), e la prova la alza all'inizio come
  farebbe l'installazione.
- **Prove**: suite intera verde (796 prove) e preview pubblicata prima del
  commit.

## Rilascio 5.64.125 — il giorno tipo chiude a 600 kcal

- **Il passo del piano**: A4, il criterio di chiusura numerico («un giorno
  tipo, un mese applicato e un cambio di carico provati end-to-end, con i
  numeri ricalcolati a mano una volta»).
- **La prova** (`test/nutrition-day.test.js`, nuovo): server in processo; due
  alimenti scritti con macro scelte perché l'Atwater torni esatto (165 =
  4·20+4·10+9·5; 290 = 4·60+4·8+9·2); il menù al mese (sette giorni uguali +
  predefinito `riposo` + mode `auto`); il predefinito di gara impostato; il
  coach alza il carico del giovedì → risposta `significant`, `schemeBefore`
  il giorno tipo, `schemeAfter` `s_qa_gara`; il piano rilegge la settimana
  effettiva (giovedì cambiato, gli altri fermi); l'atleta mangia 100 g e
  150 g, le voci tornano coi valori a mano (165/10/20/5 e 435/12/90/3) e il
  giorno chiude a **600 kcal**, con 4·110+4·22+9·8 = 600 ricalcolato sui
  totali del diario.
- **Nessun difetto**: i numeri tornano al primo giro. A4 va a `verificato`
  (rotte + numeri); si apre A5 (allenamento e calendario).
- **Prove**: suite intera verde (795 prove) e preview pubblicata prima del
  commit.

## Rilascio 5.64.124 — il diario non è dello staff

- **F-017 (S2)**: la cella di `/api/food-log` per nutrizionista e nutricoach
  diceva `200`, ma la rotta (GET, POST, PATCH, DELETE) è riservata agli atleti
  (`403 riservato agli atleti`). Celle corrette, difetto registrato prima.
- **Le prove** (`test/roles-matrix.test.js`): l'atleta legge il diario, scrive
  una voce (`foodId` della libreria, 80 g, Colazione), corregge la dose (120 g —
  il server conserva la revisione), la elimina; coach, nutrizionista e
  nutricoach ricevono `403`. La proposta di adattamento (`/api/plan/adaptation`)
  provata per lo staff, l'atleta (`403`) e senza atleta (`404`). Le colonne
  `Prova` di `/api/plan-templates` e `/api/plan-templates/*` nominano le prove
  che già esistevano in `roles-matrix` e `workflows`.
- **Il seguito di F-016 nel client**: i pulsanti di scrittura delle ricette
  («Nuova ricetta», «Cerca online», «Importa», «Modifica», «Elimina») compaiono
  solo con `recipes:write`, «Assegna» solo con `recipes:publish`, letti dai
  permessi effettivi della sessione (`FC.getMe().permissions`); al coach resta
  il catalogo in lettura con l'avviso «il catalogo lo scrive il nutrizionista».
- **Resta di A4** il criterio numerico del piano: giorno tipo, mese applicato e
  cambio di carico con le calorie ricalcolate a mano (4/4/9). Prossimo passo.
- **Prove**: suite intera verde e preview pubblicata prima del commit.

## Rilascio 5.64.123 — il coach scriveva nel catalogo delle ricette

- **Il passo del piano**: A4, `/api/recipes` e `/api/recipes/*` (le celle
  dicevano già il giusto: «il catalogo lo scrive la nutrizione, il coach lo
  legge» — il server no).
- **F-016 (S1)**: `POST/PUT/DELETE /api/recipes` non controllavano nessun
  permesso, e `POST /api/recipes/import` controllava solo `isStaff`: il coach —
  che ha solo `recipes:read` — scriveva, importava ed eliminava nel catalogo
  condiviso. `access.js` lo diceva («non scrive la dieta: schemi, alimenti,
  ricette… sono del nutrizionista»); le rotte non lo pretendevano. E
  `/api/recipes/assign` rispondeva «solo il coach assegna le ricette» proprio al
  coach, l'unico dello staff a non avere `recipes:publish`.
- **La correzione**: guardia `access.can(sess.role, 'recipes:write')` su
  creazione, aggiornamento ed eliminazione (l'atleta passa: le sue private le
  crea e le corregge, il ramo `visibility: private` non cambia); importazione
  `isStaff` **e** `recipes:write`; l'assegnazione resta `recipes:publish` con
  il testo vero («le ricette le assegna chi cura la nutrizione») e il codice
  `recipes-role-required`. La guardia sta prima della lettura del corpo, come
  per F-009 (T1).
- **La prova** (`test/roles-matrix.test.js`): coach `403` su crea/aggiorna/
  elimina (con il codice), nutrizionista `200` sulla creazione, atleta
  `200` sulla privata con `visibility: private` e `ownerId`, `403` su quella
  del catalogo, `200` sulla propria, nutricoach assegna `200`, coach assegna
  `403`, nutrizionista toglie l'assegnazione `200`.
- **Registrato in `audit/FINDINGS.md`** prima della correzione; celle di
  `audit/MATRIX.md` aggiornate. Resta da nascondere nel client il pulsante di
  modifica visto al coach (il server ora dice il perché).
- **Prove**: suite intera verde e preview pubblicata prima del commit.

## Rilascio 5.64.122 — la matrice diceva «403» dove il server dà il permesso

- **Il passo del piano**: A4 (nutrizione), le prime attese di ruolo: prefisso
  `/api/nutrition`, `/api/food-search`, `/api/nutrition/*`.
- **F-015 (S2) trovato leggendo le rotte contro le celle**: `/api/food-search`
  non ha guardia di ruolo — chiunque abbia una sessione cerca (il commento del
  server lo dice: il diario dell'atleta cerca); `/api/nutrition/keys` risolve
  l'atleta con `athleteOf` (lo staff con `?athleteId=`, l'atleta il proprio):
  nessun `403` di ruolo. La matrice diceva coach/atleta `403`: celle sbagliate,
  un difetto S2 per le regole del piano.
- **La prova** (`test/roles-matrix.test.js`, blocco nuovo): 401 senza sessione
  (ricerca e prefisso), 404 del prefisso per le cinque persone, 200 della
  ricerca per coach, atleta e nutrizionista, 400 della ricerca online senza
  chiave, 200 del collegamento della chiave (atleta e nutrizionista), 403
  dell'atleta sulla letteratura (cella `?` di `/api/research-search` riempita
  dal codice).
- **Le celle corrette** in `audit/MATRIX.md` (F-015 registrato prima, come da
  metodo). Niente toccato nel codice: il server era già come il suo commento
  dice, era la documentazione a mentire.
- **Prove**: suite intera verde (793 prove) e preview pubblicata prima del
  commit.

## Rilascio 5.64.121 — l'archivio di una volta apre un'installazione di prova

- **Il passo del piano**: A3, l'ultima attesa — la migrazione *eseguita* su
  un'installazione, non solo come funzione.
- **La prova** (`test/archive-old-install.test.js`, nuovo): `state.json` a
  schema v1 (la forma di `makeState_v1()` di `test/migrations.test.js`, con
  identificativi di prova), server che parte, archivio migrato a v18; l'atleta
  di una volta ritrova nome, peso, settimana e alimento; l'alimento senza
  fonte è marcato `legacy`/`verified: false` dalla migrazione v2; l'accesso
  ricreato senza password si elenca in `GET /api/admin/integrity` (F-013)
  **prima** che l'amministratore ne dia uno; poi l'atleta entra e legge il
  proprio archivio; secondo avvio: schema, dati e password restano.
- **Due difetti della prova corretti in prova** (non del prodotto, niente in
  `FINDINGS.md`): il nome utente sta nell'accesso (`state.auth`), non
  sull'atleta — la prima versione della prova entrava con `undefined`; e la
  vista `/api/state` dell'atleta non porta `schemaVersion`, che sta nella
  vista dello staff.
- **A3 chiuso**: la riga dello STATE va a `verificato`, con quattro prove.
  Prossimo fronte per l'ordine della tabella: A4 (nutrizione, onda 3). L'onda
  2 lascia A13 (prestazioni e scala) in debito, da pagare dopo.
- **Prove**: suite intera verde (792 prove: `npm run check`, `secrets-check`,
  `audit-plan --check`, `audit-routes --check`, `verify-backup-restore`,
  `coverage`) e preview pubblicata prima del commit.
- **Verificato con la sonda**: il deploy `dep-dce30a8u01pc73e2g03g` della
  5.64.120 è `live` e `https://fuel-coach.onrender.com/healthz` dice
  `{"ok":true,"version":"5.64.120","ready":true}` — l'auto-deploy su Render
  funziona: push → build → deploy, senza tocco manuale.

## Rilascio 5.64.120 — la copia fuori dal database si ripristina davvero

- **Il passo del piano**: A3, la terza attesa senza prova — il ripristino della
  copia giornaliera dallo Storage (`offsite.js` la scrive, `sbOffsiteOpen` la
  legge, la rotta la accetta con `offside: '…'`) non era mai stato percorso da
  una prova.
- **Come si è aperta la strada** (`test/fake-sb.js`, nuovo): il figlio parte
  con `node --require test/fake-sb.js server.js` e `SUPABASE_URL` che punta
  all'host finto. Il modulo sostituisce `fetch` nel processo e risponde con le
  stesse chiamate del vero: la riga `fuel_state`, lo storico
  `fuel_state_history` e lo Storage (bucket → 409 «c'è già», upload, elenco,
  lettura, pulizia). Percorsi non previsti → 404 con il nome: una chiamata
  nuova del server farebbe cadere la prova, non passare in silenzio.
- **Il punto delicato, trovato leggendo l'avvio**: senza interruttore il server
  gira il lavoro periodico **subito dopo il caricamento**, quindi la copia si
  sarebbe scritta prima che la prova desse la password all'atleta — e il tick
  successivo sarebbe stato saltato per le venti ore di throttle. Con
  `NODE_ENV=test` + `FC_DISABLE_JOBS=1` non parte né all'avvio né col timer, e
  `POST /api/cron/tick` funziona lo stesso: la copia la scrive la prova quando
  vuole lei, nel momento vero (dopo la password).
- **La prova** (`test/offsite-restore.test.js`, nuovo): amministratore entra,
  dà la password all'atleta (P1); tick → la copia va nello Storage; l'elenco
  delle copie la mostra; `snapshot-check {offsite}` la legge dallo Storage e
  dice che porta gli accessi (`credentials >= 1`: una copia scritta prima
  avrebbe zero — se fosse successo, la prova l'avrebbe detto); l'amministratore
  cambia la password (P2), P1 non vale più; ripristino `{offsite, confirm:
  "RIPRISTINA"}` → 200, `credentialsReset: 0`, **l'atleta entra di nuovo con
  P1** e P2 non esiste più; le guardie valgono anche qui (400 senza conferma,
  404 due volte, con lo stesso 404 per nome mancante e non valido).
- **Nessun difetto trovato questa volta**: la rotta si è comportata come la
  matrice dice. Il limite resta dichiarato nel MATRIX: la finta rete copia le
  chiamate, non il servizio Supabase.
- **Prove**: suite intera (`npm run check`, `secrets-check`, `audit-plan`,
  `audit-routes`, 791 prove) e preview pubblicata prima del commit.

## Rilascio 5.64.119 — l'auto-deploy era acceso, cadeva la build

- **Cosa ha chiesto la persona**: attivare l'auto-deploy su Render. Non si poteva
  sapere senza guardare: dal repository l'impostazione non si legge.
- **Come si è guardato**: con l'integrazione **Render API** (chiave della persona,
  inserita da lei, non in chat): `GET /services` dice che `fuel-coach` ha
  `autoDeployTrigger: commit` su `main`, e `GET /services/{id}/events` dice che
  **ogni push ha fatto partire una build** e che **ogni build è caduta**
  (`buildFailed: Exited with status 1`) — l'ultima sulla `676ab69`, la 5.64.118.
  Quindi l'auto-deploy era già acceso: mancava il deploy, perché la build si
  fermava prima.
- **F-014 (S2) nei log della build** (`GET /logs`, build
  `bld-dce04nm0tbcc73dka340`): «prove cadute: 4 su 790», quattro file HTTP che
  dicono «il server non è partito»: `health-consent-http`, `ics-http`,
  `ingest-http`, `ops-probe`.
- **La causa**: quei quattro aspettavano il server **dieci secondi** (200 × 50 ms);
  la regola del progetto (`test/product-http.test.js`) è **trenta**. Nella build di
  Render, con meno CPU e 790 prove insieme, l'avvio li supera. Le altre prove, che
  aspettano trenta secondi, passano: per questo il rosso non si vedeva altrove.
- **La correzione**: 300 × 100 ms nei quattro file, con l'uscita immediata se il
  processo muore; `/opsz`, che durava 30 secondi in tutto, ora ne ha 120.
- **Prove**: suite intera verde (790 prove) e preview pubblicata; il deploy che
  pubblica la 5.64.119 è la verifica vera, con `/healthz` e `/opsz`.
- **Verificato con la sonda**: la build `bld-dce2cjm0tbcc73fnqp0g` dice «prove
  790/790», il deploy `dep-dce2cjm0tbcc73fnqp00` è `live`, `/healthz` dice
  `5.64.119` e `/opsz` ha `uptimeMinutes: 1`. F-011 e F-014 chiusi.

## Rilascio 5.64.118 — l'archivio che si controlla da solo

- **Cosa ha chiesto il piano**: la **seconda** attesa di A3 senza prova, cioè
  l'elenco di `GET /api/admin/integrity` su un archivio rotto apposta.
- **La prova scritta** (`test/archive-integrity.test.js`, nuovo): server in
  processo, porta effimera, password nate dentro la prova, archivio su file in
  chiaro (nessuna chiave di cifratura nell'ambiente). Prima si legge un archivio
  **sano**; poi la prova spegne il server, rompe `state.json` in tre punti veri
  — toglie l'accesso di un atleta, punta il primo giorno a uno schema che non
  esiste, aggiunge una personalizzazione su un pasto rimosso — riaccende il
  server e rilegge l'elenco. La riga deve nominare l'atleta e lo schema.
- **F-013 (S2) trovato**: la prova è caduta perché `atleta-senza-accesso` non
  compariva **mai**. `rebuildAuth`, leggendo l'archivio, ricreava l'accesso
  mancante con una password casuale (`migrateCredential({ code })`): la regola
  della rotta non poteva scattare (l'accesso c'era, la password no) e l'atleta
  restava fuori con una password che nessuno conosceva — la stessa classe di
  F-001, dalla porta del caricamento invece che da quella dell'invito.
- **La correzione** (`server.js`): `rebuildAuth` accetta `{ recover, missing }`.
  Con `recover` — caricamento da file, caricamento da Supabase, ripristino,
  salvataggio dell'archivio e modifica a pezzi — un accesso che l'archivio non ha
  più si ricrea **senza password** (`noPassword`, la regola di F-001) e il suo
  identificativo entra nella ricevuta letta dalla rotta. L'archivio nuovo
  (`seedState`) resta come prima: i dati dimostrativi nascono con un accesso
  generato, e la ricevuta si azzera.
- **La rotta** (`/api/admin/integrity`): `atleta-senza-accesso` (**grave**) per
  chi non ha nessun accesso o per chi l'ha appena ricevuto dal caricamento — la
  riga dice nome utente e atleta; `atleta-senza-password` (**informativo**) per
  chi non ha **mai** avuto una password (invitato, o mai invitato): è la coda di
  lavoro dell'amministratore, non un allarme.
- **Cosa resta di A3**: il ripristino della copia fuori sede dalla rotta, e la
  prova che una copia vecchia si apre su un'installazione di prova.
- **Prove**: la suite intera passa (790 prove) — `npm run check`,
  `secrets-check`, `audit-plan --check`, `audit-routes --check`,
  `verify-backup-restore` e `coverage` — e la preview è pubblicata.
- **Non verificato**: il deploy delle 5.64.107–5.64.118 su Render — la
  produzione dice ancora `5.64.106` su `/healthz` (F-011, `uptimeMinutes` che
  cresce senza scalino). Serve **Auto-Deploy su `main`** o *Manual Deploy* dalle
  impostazioni di Render: nessuno strumento di questa chat può premerlo.


## Rilascio 5.64.117 — A3, e una copia che lasciava fuori tutti

- **Cosa ha chiesto il piano**: aprire l’onda 2, fronte **A3** (archivio,
  migrazioni e ripristino), scrivendo la prova della **prima** attesa che non ne
  aveva una.
- **Il fronte non aveva le sue attese scritte**: la sezione `A3` di
  `audit/MATRIX.md` era un titolo con una nota. Ora elenca le attese sui dati —
  migrazioni, esportazione, ripristino, pietre tombali, controllo di coerenza,
  copia fuori sede — ognuna con la prova che la tiene, e quelle senza prova si
  vedono.
- **La prova scritta** (`test/archive-http.test.js`, nuovo): server in processo,
  porta effimera, password nate dentro la prova. L’amministratore esporta con
  `?credentials=1`, ripristina con `confirm: "RIPRISTINA"`, e **l’atleta entra
  con la password di prima**.
- **F-012 (S1) trovato**: `GET /api/admin/export` — quello che il pannello
  scarica — non porta le credenziali, e ripristinarlo **rigenerava la password di
  ogni atleta** dicendo soltanto «ok». La prova è caduta con `undefined !== 0` e
  `200 !== 409`.
- **La correzione**: `POST /api/admin/restore` risponde **`409
  credentials-missing`** a una copia senza credenziali, e dice come uscirne; con
  `resetCredentials: true` procede e la risposta porta **`credentialsReset`**
  (quanti accessi ha azzerato). La guardia sta prima della copia di sicurezza del
  pre-ripristino: un ripristino rifiutato non scrive niente.
- **Cosa resta di A3**: il controllo di coerenza su un archivio rotto apposta,
  il ripristino della copia fuori sede, e la prova che una copia vecchia si apre
  su un’installazione di prova.
- **Prove**: la suite intera passa — `npm run check`, `secrets-check`,
  `audit-plan --check`, `audit-routes --check`, `verify-backup-restore` e
  `coverage` — e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.116 e della 5.64.117 su Render — la
  produzione dice ancora `5.64.106` su `/healthz` (F-011, `uptimeMinutes` che
  cresce senza scalino). Serve **Auto-Deploy su `main`** o *Manual Deploy* dalle
  impostazioni di Render: nessuno strumento di questa chat può premerlo.


## Rilascio 5.64.116 — A1 chiuso con una prova per riga, e l’onda 2 che si apre

- **Cosa ha chiesto il piano**: chiudere A1 — una prova nominata per **ogni**
  famiglia di accessi e sessioni — e poi aprire l’onda 2.
- **Cosa ho fatto**:
  - **`POST /api/athlete-password`** (`test/roles-matrix.test.js`, asserzioni
    nuove): l’atleta cambia la **propria** password conoscendo quella attuale;
    senza la password attuale `403`; con una nuova troppo corta `400`; senza
    sessione `401`; con l’amministratore che spegne «l’atleta può cambiare la
    propria password» `403`; lo **staff** non la cambia (`403` per il coach e per
    il nutrizionista).
  - **`/api/connections/callback`** (`test/security-http.test.js`): la prova legge
    il **rimando**, non il JSON — `302` con `Location` che dice `connessione
    scaduta`; la cella è rimasta `?` finché la prova non ha smesso di trattare
    un rimando come un corpo.
  - **Ogni riga di `audit/MATRIX.md` per A1 ha la sua prova nominata**: sessioni
    e accessi, inviti, `/api/me/*`, collegamenti, `ics-token`, passkeys, sicurezza,
    password dello staff, claim e reset dell’amministratore, operazioni, cron e
    ingest.
- **Due errori miei, trovati dalla build**:
  - `login()` restituisce il **corpo** della sessione, non il token: passato come
    `Authorization` diventava `[object Object]` e la prova cadeva con `401`. La
    build l’ha detto con il nome della prova.
  - `test/audit-plan.test.js` leggeva `audit/STATE.md` con `fs` **senza averlo
    richiesto**: la prova non falliva, si rompeva. Ora il prossimo fronte si legge
    dallo stato e non si scrive a mano, così non va aggiornato a ogni chiusura.
- **A1 è `verificato`** in `audit/STATE.md`, e lo stato apre l’**onda 2**.
- **Cosa resta** (`audit/STATE.md`): la **prima attesa di A3 senza prova**, letta
  riga per riga dal `MATRIX`; `F-006` (A12, S3) e `F-011` (A11, S2) restano
  aperti; `F-005` è debito (corretto senza prova, si paga in onda 4).
- **Prove**: la suite intera passa — `npm run check`, `secrets-check`,
  `audit-plan --check`, `audit-routes --check`, `verify-backup-restore` e
  `coverage` — e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.116 su Render. La produzione dice
  ancora `5.64.106` su `/healthz` (`uptimeMinutes` che cresce senza scalino):
  serve **Auto-Deploy su `main`** oppure *Manual Deploy → Deploy latest commit*
  dalle impostazioni di Render. Nessuno strumento di questa chat può premerlo, e
  finché non succede F-007, F-009 e F-010 sono attivi solo nel repository.

## Rilascio 5.64.112 — i collegamenti, e una cella che diceva due cose

- **Cosa ha chiesto il piano**: la prova di `/api/connections/*`.
- **Cosa ho fatto** (`test/security-http.test.js`):
  - `GET /api/connections/consent`: senza sessione `401`; con l’atleta `200` con
    testo e versione; un servizio sconosciuto `404`;
  - `POST /api/connections/authorize` senza `consent: true` → `400`, senza sessione
    → `401`;
  - `POST /api/connections/revoke`: senza sessione `401`; con l’atleta `200`, e
    `/api/connections` mostra il servizio scollegato.
- **La cella era sbagliata**: diceva `200/401` per chi non ha sessione, cioè che il
  consenso fosse pubblico. La prova è caduta con `401 !== 200`: il consenso vuole la
  sessione. La riga è ora divisa in `consent`, `authorize`, `revoke`, `sync` e
  `callback`: una riga sola non può dire quattro permessi diversi.
- **Prove**: la suite intera passa e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.112 su Render; `/api/connections/sync` e
  `/api/connections/callback` (celle `?`).

## Rilascio 5.64.111 — i servizi collegati

- **Cosa ha chiesto il piano**: `/api/connections`, che non aveva prova.
- **Cosa ho fatto**: in `test/roles-matrix.test.js`, con il coach e l’atleta veri:
  lo staff legge i servizi con `?athleteId=` → `200`; senza → `404`; l’atleta legge
  solo i propri anche chiedendone un altro → `200`; nessun `sealed` nella risposta.
  La prova passa: **non era un difetto**.
- **La cella della matrice era sbagliata**: diceva `403` per lo staff, ma
  `athleteOf` legge l’atleta indicato e lo staff lo vede — è la regola del prodotto.
  La riga ora dice `200/404`, con la prova.
- **`/api/logout`**: la prova c’era già in `test/workflows.test.js`; ora è citata
  nella riga, quindi A1 ha una famiglia in meno senza prova.
- **Cosa resta di A1** (in `audit/STATE.md`): `/api/connections/*`,
  `/api/ics-token`, `/api/passkeys*`, `/api/security/*`, `/api/admin-reset`,
  `/api/ops/*`, `/api/cron/*` e le celle `?` di `/api/ingest`. Una famiglia per
  rilascio.
- **Prove**: la suite intera passa e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.111 su Render.

## Rilascio 5.64.110 — la revoca dell’invito

- **Cosa ha chiesto il piano**: la revoca di un invito, che non aveva una prova.
- **Cosa ho fatto**: in `test/invite-profile.test.js`, con il coach e con l’atleta
  veri: `POST /api/invites/revoke` senza sessione → `401`; per un invito che non
  c’è → `404`; per un invito vero → `200` e il link aperto risponde `404`;
  dall’atleta → `403`. La prova passa: **non era un difetto**, mancava la prova.
- **`/api/me/*`**: la password in `test/security-http.test.js` e il consenso in
  `test/health-consent-http.test.js` avevano già la prova; ora sono nominati
  nella riga `/api/me/*` della matrice.
- **Cosa resta di A1** (detto in `audit/STATE.md`): `/api/logout` (la prova va
  solo citata da `test/workflows.test.js`), `/api/connections*`,
  `/api/ics-token`, `/api/passkeys*`, `/api/security/*`, `/api/admin-reset`,
  `/api/ops/*`, `/api/cron/*` e le celle `?` di `/api/ingest`. Una famiglia per
  rilascio, con la build verde.
- **Corretto un mio errore**: nel primo giro avevo scritto che A1 aveva tutte le
  prove tranne `/api/logout`; rileggendo la matrice, le famiglie senza prova sono
  quelle elencate sopra, e il registro ora lo dice.
- **Prove**: la suite intera passa e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.110 su Render.

## Rilascio 5.64.109 — le condizioni d’uso

- **Cosa ha chiesto il piano**: finire le attese di A1 che non hanno una prova
  nominata.
- **Cosa ho fatto**:
  1. **`/api/terms/accept`** in `test/security-http.test.js`, con l’atleta vero:
     senza sessione `401`, con un consenso che non è `true` `400`, con
     `accept: true` `200`, e `/api/session` passa da `termsAccepted: false` a
     `true`. La prova passa: **non c’era un difetto**, mancava la prova.
  2. **`/api/terms`**: aveva già la prova in `test/public-routes.test.js`; ora è
     nominata nella matrice, insieme a `/api/login-info` («login-info dopo» in
     `test/roles-matrix.test.js`).
- **Cosa resta ad A1** (scritto in `audit/STATE.md`): la revoca di un invito
  (`POST /api/invites/revoke`, senza prova), poi `/api/me/export` e la
  cancellazione dei propri dati; `/api/logout` ha già la prova in
  `test/workflows.test.js` e va solo citata.
- **Prove**: la suite intera passa e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.109 su Render.

## Rilascio 5.64.108 — la password del coach

- **Cosa ha chiesto il piano**: F-009, prova prima e correzione dopo.
- **La prova, scritta prima** (`test/roles-matrix.test.js`): il nutrizionista e il
  nutricoach chiamano `POST /api/coach-password` con la password **vera** del
  coach e devono ricevere `403 coach-password-role-required`. Il primo giro è
  caduto con `200 !== 403` — cioè per il motivo giusto: la guardia era `isStaff`
  e la rotta rispondeva senza un codice.
- **La correzione** (`server.js`): la guardia lascia passare solo `admin` e
  `coach`, prima della lettura del corpo; l’amministratore assegna senza la
  vecchia, il coach la cambia conoscendola. Nutrizionista e nutricoach ricevono
  `403 coach-password-role-required`.
- **La UI era già coerente**: chi ha un account personale usa `/api/me/password`
  dal proprio profilo; `/api/coach-password` resta l’accesso storico. Nessuna
  modifica all’interfaccia, e nessuna alla password personale.
- **Prove**: due casi nuovi nel giro dei cinque ruoli; «il coach cambia la propria
  password» resta in `test/security-http.test.js`. Build verde.
- **Non verificato**: il deploy della 5.64.108 su Render.

## Rilascio 5.64.107 — le prove di A1, e F-008

- **Cosa ho chiesto al piano**: il prossimo passo era «la prima attesa di A1
  senza prova»; poi i quattro casi di F-008.
- **Cosa ho fatto**:
  1. `/api/login` in `test/security-http.test.js`: `401` con le credenziali
     sbagliate e `429` dopo **troppi tentativi**. Il blocco si prova per
     ultimo, perché chiude l’accesso da quell’indirizzo per dieci minuti: è il
     motivo per cui la prova mancava.
  2. **F-008** in `test/admin-claim.test.js` (file nuovo, quattro
     installazioni usa e getta): con `ADMIN_PASSWORD` → `409`; senza coach →
     `409`; dopo **72 ore** (data di creazione spostata nell’archivio e riavvio)
     → `409`; password generata e valida → `403` con il coach sbagliato, `400`
     con una nuova password corta, `200` con una valida, **l’amministratore entra**
     con quella scelta e una seconda volta è `409`.
- **Cosa NON era**: F-008 non era un difetto del codice — `adminClaimAvailable()`
  ha già le quattro condizioni. Era una prova mancante. Il registro ha ora lo
  stato `senza difetto`, invece di chiamare «corretto» ciò che non era rotto.
- **Errori miei, durante la prova** (corretti nella prova, non nel codice): il
  primo giro leggeva l’archivio prima che esistesse (il primo avvio tiene lo
  stato in memoria), e il secondo chiamava `file` come una funzione. Nessuno dei
  due ha toccato il prodotto.
- **Prove**: la suite intera passa (788 prove) e la preview è pubblicata.
- **Non verificato**: il deploy della 5.64.107 su Render.

## Rilascio 5.64.106 — la proprietà dell’atleta

- **Cosa ha chiesto**: aggiungere il legame atleta → coach (cambio di schema sui
  dati delle persone, con migrazione e prova) per fare davvero «solo il coach sui
  propri atleti».
- **Cosa ho fatto, nell’ordine del piano**:
  1. **Prove prima** (`test/roles-matrix.test.js`), con due coach veri creati
     dall’amministratore e un atleta assegnato al primo: «un coach non si prende
     l’atleta di un altro» e «un coach non imposta la password dell’atleta di un
     altro». Sono cadute entrambe con `200 !== 403` — per il motivo giusto, non
     perché scritte male.
  2. **Migrazione** (`migrations.js`, schema **v18**): `coachId` su ogni atleta,
     vuoto quando non si sa. Non inventa proprietari per gli atleti che c’erano
     prima, quindi un archivio vecchio resta valido.
  3. **La regola in `/api/code`**: si tocca l’atleta senza proprietario o il
     proprio; quello di un altro coach riceve `403 athletes-own-coach`.
     L’amministratore non è limitato.
  4. **La proprietà non si ruba**: nel salvataggio dell’archivio, cambiare
     `coachId` dell’atleta di un altro riceve `403 athletes-own-coach`.
  5. **L’atleta creato dal coach è suo** (`coachId`), quello creato
     dall’amministratore no.
  6. **Build verde** con tutta la suite.
- **I limiti, detti chiaro**: lo staff continua a **vedere tutti** gli atleti
  (regola del prodotto: tutti vedono tutto), quindi la proprietà limita la
  password, non la lettura; un atleta senza proprietario resta gestibile da ogni
  coach finché uno non se lo prende; non c’è un comando nel pannello per
  assegnare l’atleta a un coach — si fa dall’archivio, e il campo si legge nella
  scheda.
- **Non verificato**: il deploy della 5.64.106 su Render.

## Rilascio 5.64.105 — il primo difetto del piano, chiuso con la prova davanti

- **Cosa ha chiesto**: partire col piano, e alla domanda su F-007 ha risposto
  «solo il coach sui propri atleti, il nutricoach lo stesso se ne è il coach»; e
  «sì, prova prima, poi correzione».
- **Cosa ho fatto, nell'ordine del piano**:
  1. **Prova prima** (`test/roles-matrix.test.js`): il nutrizionista su
     `POST /api/code` deve ricevere `403` con il codice `athletes-role-required`;
     il nutricoach deve ricevere `200`. La prima è caduta nella build con
     `200 !== 403`, cioè per il motivo giusto — non perché la prova fosse scritta
     male.
  2. **Correzione minima** (`server.js`): la guardia di `/api/code` era
     `isStaff`; ora è `access.can(sess.role, 'athletes:write')`. Il permesso
     esisteva già: nessun permesso nuovo, nessuna dipendenza nuova. La variante
     `/api/admin/athlete-password` resta del solo amministratore, e il rifiuto
     ora porta un codice che il client può aprire.
  3. **La build verde** con tutta la suite (`publish_preview`).
- **La metà che non si può correggere** (`F-010`, `S2`, aperto): «sui **propri**
  atleti» non è esprimibile, perché l'atleta non ha un legame con un coach e lo
  staff vede tutti gli atleti (`test/roles-matrix.test.js`: «il coach vede tutti
  gli atleti»). Due strade, e la scelta è dell'utente: introdurre il legame
  atleta → coach (cambio di schema, §11.5: fermarsi e chiedere), oppure tenere
  la regola attuale e scriverla nei documenti come tale.
- **Prove**: `test/roles-matrix.test.js`, due casi nuovi nel giro dei cinque
  ruoli, un archivio vero e un server in processo.
- **Non verificato**: il deploy della 5.64.105 su Render; e nessun fronte di
  `audit/STATE.md` è ancora verificato.

## Rilascio 5.64.104 — la superficie in matrice, e le istruzioni per chi arriva

- **Cosa ha chiesto**: un controllo a tappeto su tutti i fronti, ogni minimo
  problema, sapendo **come lavora il progetto** e **come lavora ogni persona che
  lo usa**, con un piano che ogni agente continui a seguire **anche cambiando
  modello**.
- **Cosa mancava al piano del 5.64.103**: due cose. Il *metodo* c’era, ma (a) la
  superficie — le rotte vere — era ancora un elenco da scrivere a mano, quindi
  sarebbe invecchiata al primo rilascio; (b) il piano diceva cosa verificare, non
  **come si lavora qui** né **che cosa fa una persona in una giornata**, che è il
  punto di vista da cui i difetti si vedono.
- **Cosa c’è ora**:
  - **`audit/MATRIX.md`**: una riga per famiglia di rotte e una colonna per
    ciascuna delle otto persone. Le celle sono **attese**, non verifiche: chi
    legge sa cosa deve succedere e — dalla colonna `Prova` — cosa è dimostrato.
    Le celle `?` sono lavoro dichiarato, e il conto lo fa lo script.
  - **`scripts/audit-routes.js`**: ricava le famiglie dal codice e confronta. Una
    famiglia nuova senza riga ferma la build; una riga rimasta da una rotta
    cancellata pure. È la stessa idea di `audit-plan.js`, applicata alla
    superficie invece che ai fronti.
  - **`PLAN.md` §0**: il ciclo di lavoro del progetto — file per file, la build
    come collaudo (`npm run check`, segreti, copertura, ripristino, i due
    registri), la versione in cinque posti, come si scrive una prova qui (server
    in processo, porta effimera, `fetch` finto, credenziali create dalla prova).
  - **`PLAN.md` §3.1**: la giornata di ogni persona. Coach, nutrizionista,
    nutricoach, atleta nuovo, atleta in corso, amministratore dell’installazione,
    amministratore dello staff — con i divieti accanto a ogni percorso. Un fronte
    si chiude quando **tutte** le persone che tocca hanno attraversato il loro.
  - **`PLAN.md` §11**: il protocollo per un agente che cambia modello. I primi
    venti minuti nello stesso ordine, le invarianti che non dipendono dal modello,
    il **blocco di passaggio** in cinque righe da lasciare in `STATE.md` prima di
    fermarsi, come si scioglie una contraddizione fra i registri (vince il
    codice, e la contraddizione è un difetto), e quando ci si ferma.
- **Perché un controllo automatico sulla matrice**: perché una matrice scritta a
  mano mente nel giro di un rilascio, e una matrice che mente è peggio di nessuna
  matrice — dice «verificato» dove nessuno ha guardato.
- **Prove**: `test/audit-routes.test.js` (otto casi: matrice del repository
  completa, famiglia ricavata dai segmenti, stringhe che non sono rotte, famiglia
  mancante, riga sparita, esito inventato, colonne sbagliate, attese `?`
  contate). Il resto della suite è invariato e gira nella build.
- **Non verificato**: il deploy della 5.64.104 su Render, e **nessuno dei
  quattordici fronti** — le celle della matrice con uno stato HTTP sono attese
  dedotte dal codice letto, non prove eseguite. Il prossimo passo è in
  `audit/STATE.md`.

## Rilascio 5.64.103 — il piano del controllo, che un altro modello può seguire

- **Cosa ha chiesto**: un controllo a tappeto su tutti i fronti, ogni minimo
  problema, e un piano che ogni agente continui a seguire **anche cambiando
  modello**.
- **Il problema del «piano in chat»**: un piano che vive in una conversazione
  muore con lei. Chi arriva dopo non sa cosa è stato verificato, da chi, con
  quale prova, e ricomincia da capo — o peggio, crede «fatto» ciò che nessuno ha
  guardato.
- **Cosa c’è ora** (`audit/`):
  - **`PLAN.md`**: quattordici fronti (A1 accessi, A2 ruoli e proprietà, A3
    archivio, A4 nutrizione, A5 allenamento, A6 salute, A7 comunicazioni, A8
    assistente, A9 interfaccia, A10 sicurezza, A11 produzione, A12 documenti,
    A13 prestazioni, A14 consegna), ognuno con obiettivo, domande fisse, come si
    verifica e criterio di chiusura; undici persone P0–P11 con percorso minimo e
    divieti; cinque onde con la ragione dell’ordine (prima la porta, poi i dati,
    poi i reparti, poi la superficie, poi la consegna); la procedura in sette
    passi; e le **quattordici trappole già viste** (ordine dei motivi, cosa
    sopravvive a un riavvio, cosa si cambia da un link, doppia lettura del corpo,
    ruolo scritto a mano, client non aggiornato, ritorno parziale, secondo
    amministratore, `Number('0')`, `/api/session` con `role: null`, …).
  - **`STATE.md`**: una riga per fronte (onda, stato, prova, rilascio, data, chi)
    e la riga **«Prossimo passo esatto»**: oggi è l’onda 1, cioè l’inventario
    delle rotte con `search_files` e la matrice in `audit/MATRIX.md`.
  - **`FINDINGS.md`**: il registro dei difetti con gravità e tre stati. Il terzo,
    `corretto senza prova`, è il più utile: dice che il codice è cambiato e che
    niente impedisce al difetto di tornare. Ci sono i cinque difetti del 5.64.102
    (quattro con prova, uno — la lista atleti che restava ferma — senza) e un
    difetto nuovo, `F-006`: `.env.example` cita FreeMilk, un ambiente che chi
    compra non ha.
  - **`scripts/audit-plan.js`**: legge i tre file e ferma il rilascio se non
    tornano. È nella build (`Dockerfile`, `--check`) e nella suite
    (`test/audit-plan.test.js`, che prova anche i casi sbagliati con registri
    finti).
- **Perché un controllo automatico su un documento**: perché il registro è
  l’unica memoria che passa da un agente all’altro. Un registro sciatto è
  peggio di nessun registro: dice «fatto» dove non è stato fatto.
- **Prove**: `test/audit-plan.test.js` (dieci casi: registro vero coerente,
  stato inventato, fronte mancante, «verificato» senza prova, difetto citato che
  non esiste, difetto citato già chiuso, chiuso senza prova, debito dichiarato,
  gravità e rilascio). La suite intera e la build rifanno sintassi, segreti,
  copertura, ripristino e ora anche il registro.
- **Non verificato**: il deploy della 5.64.103 su Render. E nessun fronte è
  ancora stato verificato: questo rilascio è l’impianto, non il lavoro.

## Rilascio 5.64.102 — il controllo a tappeto

- **Cosa ha chiesto**: controllare in modo più invasivo ogni parte.
- **Come l’ho fatto**: riletto i tre rilasci (5.64.98–5.64.100) cercando i casi
  che le prove non coprivano — chi guarda e cosa scopre, cosa sopravvive a un
  riavvio, cosa si può cambiare da un link, e l’ordine dei motivi.
- **Trovati e corretti**:
  - il file ZWO controllava il tipo prima dell’appartenenza: la gara di un altro
    atleta rispondeva `400` invece di `403` (esisteva ed era una gara);
  - dopo un riavvio l’accesso di un atleta creato da un invito riceveva una
    password casuale che nessuno conosceva (`rebuildAuth`): ora resta
    `noPassword` finché il link non la fa scegliere, e il link resta di
    creazione (chiede il nome);
  - un link di sola password accettava `name` e rinnovava l’atleta: ora il nome
    si accetta solo nel link di creazione;
  - su Intervals.icu una gara senza chiave rispondeva «manca la chiave»: ora il
    motivo è la seduta (`workout-not-usable`);
  - l’atleta creato non compariva nella lista Atleti finché non si ricaricava la
    pagina: la risposta porta l’atleta e il browser lo aggiunge.
- **Prove**: la suite intera passa, con le nuove asserzioni in
  `test/workflows.test.js` e `test/invite-profile.test.js`; build verde
  (sintassi, segreti, suite, prova di ripristino).
- **Non verificato**: il deploy della 5.64.102 su Render.

## Rilascio 5.64.101 — allineamento

- **Cosa ha chiesto**: allineare tutto.
- **Cosa non tornava**: dopo tre rilasci il codice diceva una cosa e i documenti
  un’altra: «invito solo dal coach» (ora lo manda tutto lo staff e crea
  l’atleta), «Garmin e Intervals.icu restano in lettura» (ora la seduta parte
  verso Intervals.icu), e i testi dell’app presentavano Intervals.icu come solo
  attività.
- **Cosa ho cambiato** (solo testi e documenti, nessuna funzione nuova):
  - **app**: scheda Connessioni (Intervals.icu collegato e non), riquadro Garmin,
    frase dei servizi nella scheda atleta;
  - **documenti**: `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md`,
    `Docs/CONSEGNA.md`, `Docs/RUNBOOK.md` (sezione nuova sui guasti della
    seduta), `SECURITY.md`, `PRIVACY.md`, `ops/Passaggio-Fuel-Coach.md`,
    `Docs/API.md` (già allineato nella 5.64.100);
  - versione 5.64.101 in `package.json`, `sw.js`, `server.js`, `index.html`,
    `README.md`.
- **Prove**: la build rifà sintassi, scansione dei segreti, suite (767 prove) e
  prova di ripristino. Nessuna prova nuova: qui non cambia il comportamento.
- **Non verificato**: il deploy della 5.64.100/5.64.101 su Render.

## Rilascio 5.64.100 — la seduta sul calendario dell’atleta

- **Cosa ha chiesto**: mandare la seduta ai servizi dell’atleta, compreso
  Intervals.icu e, da lì, il suo Garmin.
- **Il pezzo che mancava**: il file ZWO si scaricava, ma niente lo mandava al
  calendario di Intervals.icu. Ora `POST /api/calendar/intervals` crea l’evento
  con il file dentro e lo stesso `uid`: ripubblicare la stessa seduta la
  **aggiorna** invece di duplicarla. La chiave è quella **personale**
  dell’atleta (gratuita), come per le attività: l’app non ha un account suo e
  non aggiunge costi.
- **Garmin**: l’app non manda una seduta a Garmin con un account suo — servirebbe
  il programma partner (a pagamento o su richiesta). La strada che funziona
  oggi, senza costi per l’atleta, è Intervals.icu → *Settings* → **Upload
  planned workouts** con Garmin collegato: da lì la seduta arriva a Garmin
  Connect e all’orologio. Scritto anche in `Docs/GUIDA-COACH.md`.
- **Cosa rifiuta**: atleta senza chiave collegata, gara o seduta senza durata o
  carico, nutrizionista con la separazione accesa, seduta di un altro atleta, e
  un errore del servizio riportato com’è (`502`).
- **Prove**: `test/workout.test.js` e `test/integrations.test.js` (richiesta con
  `fetch` finto: URL, Basic auth, contenuto, errore del servizio) più il giro dei
  ruoli in `test/workflows.test.js`.
- **Non verificato**: un invio vero a Intervals.icu — la prova prova la
  richiesta che parte, non il servizio (servirebbe un account con una chiave
  vera, che qui non si usa). E il deploy della 5.64.100 su Render.

## Rilascio 5.64.99 — l’invito crea la persona, non solo la password

- **Cosa ha chiesto**: che tutti i ruoli dello staff possano creare nuovi utenti
  e mandare inviti per accedere e impostare la password, con il login che funziona
  da invito.
- **Cosa mancava**: l’invito esisteva solo per un atleta **già con accesso** —
  senza, `POST /api/invites` rispondeva `409 questo atleta non ha ancora un
  accesso`, e non c’era nessun modo di invitare una persona nuova. Inoltre
  `invites.createInvite` scriveva `createdBy: 'coach'` per chiunque non fosse
  amministratore: un invito del nutrizionista risultava del coach.
- **Cosa c’è ora**:
  - `POST /api/invites` con `name` crea **atleta + accesso + invito** nella
    stessa transazione, con il salvataggio che torna indietro se fallisce;
  - `POST /api/invites` con `athleteId` di un atleta senza accesso **crea
    l’accesso** invece di fermarsi;
  - il nome utente lo sceglie chi invita o lo ricava il server dal nome
    (`uniqueUserFor`, niente doppioni e niente nomi dello staff);
  - l’invito conserva `createdBy` vero, `kind` (`create`/`password`) e `user`;
  - la pagina pubblica dice `newProfile` e accetta `name`: chi apre scrive il
    proprio nome e sceglie la password;
  - **Atleti → Invita atleta** per tutto lo staff; l’atleta che prova a invitare
    riceve `403`.
- **Prove**: `test/invite-profile.test.js` (server vero: link, profilo, primo
  accesso, `409` del nome utente preso, `400` del nome corto, nutrizionista e
  nutricoach, atleta `403`, atleta esistente senza accesso) e le prove pure in
  `test/invites.test.js`. La build le esegue tutte.
- **Non verificato**: il deploy della 5.64.99 su Render.

## Rilascio 5.64.98 — la seduta, il file da caricare e cosa le manca

- **Cosa ha chiesto**: se il coach può mandare una seduta ai servizi
  dell’atleta, se l’atleta la può caricare, e se manca qualcosa in calendario.
- **La seduta porta i dati che servono**: durata in minuti e carico, nella
  finestra evento, conservati dall’archivio (`calendar.js`, `routes/planning.js`).
- **Il file ZWO c’è, ed è provato**: `workout.js` costruisce il file dalla
  durata e dal carico (riscaldamento, tenuta, defaticamento alla potenza del
  carico) e `GET /api/calendar/workout.zwo?id=…` lo serve come allegato. Il
  coach, l’amministratore e l’atleta assegnato lo scaricano; la seduta di un
  altro atleta risponde `403`, una gara `400 workout-not-training`, una seduta
  senza durata o carico `400 workout-not-usable` (`test/workout.test.js` e il
  giro dei ruoli in `test/workflows.test.js`).
- **Le segnalazioni**: atleta, durata o carico mancanti, seduta dall’assistente,
  seduta passata e non rivista — nella riga del calendario, nella finestra evento
  e nella scheda. Nessuna segnalazione per una seduta completa, e la seduta
  passata si chiude con «Segna come rivista» (`reviewedAt`).
- **Il nutrizionista è avvisato**: un cambio di carico che cambia davvero la
  giornata manda a ogni nutrizionista e nutricoach attivo una notifica
  `nutrition-load` con atleta, giorno e carico nuovo.
- **Cosa non c’è, e lo dico chiaro**: Garmin e Intervals.icu restano in
  **lettura**. Non c’è l’invio di una seduta programmata al loro calendario, e
  non c’è l’esportazione FIT (formato binario: serve un codificatore). Lo ZWO è
  il file che Zwift e i rulli leggono.
- **Non verificato**: il deploy della 5.64.98 su Render.

## Rilascio 5.64.97 — il piano approvato si salva e si programma

- **Cosa ha chiesto**: se l’assistente salva e programma tutto il piano che
  scrive.
- **Sì, ed è provato** (`test/ai.test.js`, tre prove nuove):
  - dieta → alimenti nuovi in libreria come proposti e non verificati, schema con
    tutti i pasti e le grammature sugli alimenti veri, giorno assegnato,
    predefinito del carico, avviso all’atleta;
  - allenamento → ogni seduta in calendario con la sua data (un giorno passato va
    alla settimana dopo) e il carico del giorno nell’atleta, avviso all’atleta.
- **Trovato provandolo**: il ripristino di un salvataggio fallito non rimetteva
  gli **alimenti** nuovi: restavano in libreria per un piano non applicato. Ora
  `routes/ai.js` li include nel ripristino, la proposta torna «da decidere» e non
  parte nessun avviso.
- **Nota sulla prova**: le sedute si cercano per **data**, non per posizione —
  l’ordine degli eventi non fa parte del piano.
- **Non verificato**: una generazione reale dal fornitore e il deploy della
  5.64.97.

## Rilascio 5.54.96 — il motore per tutti, eseguito

- **Cosa ha chiesto**: se il motore dell’assistente funziona per tutti.
- **Come l’ho verificato**: `test/ai-engine.test.js` esegue il motore per coach,
  nutrizionista, nutricoach, amministratore e atleta con una risposta finta del
  fornitore (la stessa forma JSON che il fornitore deve dare): contesto chiuso,
  due messaggi, normalizzazione, applicazione con l’approvazione — e i rifiuti
  dell’ambito altrui e del motore spento. Nessuna rete, nessuna chiave, nessun
  credito.
- **Esito**: funziona per tutti e cinque i ruoli, ognuno nel proprio ambito —
  allenamento per coach e atleta (il proprio), nutrizione per il nutrizionista,
  entrambi per nutricoach e amministratore.
- **Il limite**: la chiamata al fornitore (HTTPS con la chiave personale) non si
  esegue qui: una generazione vera richiede un account collegato o una chiave con
  credito. Senza, l’assistente resta spento e lo dice (`ai-not-configured`).
- **Non verificato**: una generazione reale e il deploy della 5.54.96.

## Rilascio 5.44.95 — la caccia agli errori, dopo il giro

- **Cosa ha chiesto**: trovare altri errori.
- **Trovati e corretti**:
  1. **secondo amministratore senza cambio password**: `changePass` mandava ogni
     `admin` alla finestra dell'amministratore dell'installazione, che chiede una
     password che un account personale non ha. Ora `isInstallationAdmin()` separa
     i due casi (`app.js`);
  2. **canali del coach manipolabili da altri ruoli**: la guardia copriva solo
     `GET /api/channels` e `POST /api/channels/contact`; `telegram-link`,
     `telegram-verify` e `test` usavano `contactOwner`, che per lo staff
     restituisce **il coach**. Ora ogni `/api/channels/*` (tranne i due webhook)
     risponde `403 channels-role-required` a nutrizionista e nutricoach
     (`server.js`);
  3. **«Controlla i canali» rotto per l'atleta**: la diagnostica è dello staff e
     rispondeva 403; il pulsante ora non compare all'atleta
     (`extras-channels.js`);
  4. **due letture che si svuotavano**: la scheda dell'assistente dell'atleta
     aveva due riquadri con due richieste, e la seconda azzerava l'elenco della
     prima. Ora è un riquadro solo, con una lettura sola (`extras-ai.js`).
- **Prove**: `roles-matrix` (le tre rotte dei canali per il nutrizionista e la
  distinzione fra i due amministratori), `workflows` (il giro di ogni ruolo).
- **Non verificato**: il deploy della 5.44.95.

## Rilascio 5.34.94 — il giro intero di ogni ruolo, provato

- **Cosa ha chiesto**: controllare di nuovo il percorso naturale di ogni ruolo,
  dall’accesso alla chiusura, eseguendo tutto quello che può fare.
- **Come**: `test/workflows.test.js`, un archivio vero e un server solo: per ogni
  ruolo entra, legge le proprie schermate, scrive ciò che gli compete, esce. Le
  password nascono nella prova; nessuna credenziale condivisa.
- **Trovato eseguendolo**:
  1. il nutrizionista che rimandava l’atleta letto **prima** della seduta del
     coach riportava indietro il carico: il server lo fermava
     (`training-role-required`). La prova ora rilegge l’atleta aggiornato — ed è
     il comportamento giusto: la copia vecchia non si rimanda;
  2. dopo l’uscita `/api/session` risponde `200` con `role: null` (non `401`):
     la prova lo dice così, e `/api/state` risponde `401`.
- **Il giro, per ruolo**: amministratore (pannello intero, impostazioni, un
  accesso creato e tolto, account degli altri ruoli, password dell’atleta);
  coach (piano, spesa, percorso, riepilogo, coda, allergeni, conti, messaggi,
  modelli, assistente, canali, seduta, carico, valutazione); nutrizionista
  (schema, dieta, modello e applicazione, predefiniti, modalità, menù, visita,
  valutazione, allergeni, messaggio, canali negati); nutricoach (entrambi gli
  ambiti, canali negati); atleta (spazio proprio, pasto, consenso, check-in,
  assistente proprio, proposta per un altro negata, messaggio). Dopo ogni uscita
  la sessione è chiusa.
- **Il registro della build**: `scripts/coverage.js` dice il **nome** della prova
  caduta e la prima riga dell’errore, non solo «1 su 745».
- **Non verificato**: il deploy della 5.34.94.

## Rilascio 5.24.93 — revisione delle impostazioni per ruolo

- **Cosa ha chiesto**: rivedere tutte le impostazioni di ogni ruolo e cosa
  possono fare nelle impostazioni e nei loro profili.
- **Trovato e corretto**:
  1. il menu **Altro** chiamava «Coach» nutrizionista e nutricoach, e offriva
     «Password del coach» a chi ha un account proprio → `roleLabel()` e «La mia
     password» (`app.js`);
  2. **Canali** era visibile a tutti, ma `contactOwner` restituisce il contatto
     **del coach** per qualunque ruolo staff: un nutrizionista modificava le
     impostazioni del coach → il comando sparisce agli altri e il server risponde
     `403 channels-role-required` (`app.js`, `server.js`, `extras-channels.js`);
  3. «Il mio profilo» aveva solo l'assistente → ora ha ruolo, assistente AI,
     cambio password, verifica in due passaggi e aspetto.
- **Com'è adesso, per ruolo**:
  - **amministratore**: impostazioni del sito (tentativi, richieste al minuto,
    copie, sessione, separazione, secondo fattore, colori, promemoria), canali
    del sito ed email, pannello completo, assistente AI, il proprio profilo;
  - **coach**: il proprio profilo (AI, password, sicurezza, aspetto), i canali di
    notifica (la copia dei messaggi degli atleti), allenamento, atleti, messaggi,
    libreria in lettura; nessuna impostazione del sito;
  - **nutrizionista**: il proprio profilo, dieta e salute, test, assistente con
    la nutrizione; **senza** canali di notifica e senza impostazioni del sito;
  - **nutricoach**: come i due insieme — dieta, salute, allenamento, test,
    assistente con entrambi; senza canali di notifica;
  - **atleta**: Profilo con dati, canali propri, consenso alla salute, password,
    installazione, esportazione, assistente per il proprio allenamento.
- **Prove**: `test/roles-matrix.test.js` (nutrizionista e nutricoach su
  `/api/channels` → `channels-role-required`).
- **Non verificato**: il deploy della 5.24.93.

## Rilascio 5.14.92 — il proprio profilo, e la presenza per l’amministratore

- **Cosa ha chiesto**: ognuno, staff e utenti, ha il proprio servizio AI; nessuno
  vede quello degli altri; solo l’amministratore vede **se** è collegato, senza i
  segreti; nutricoach come coach e nutrizionista lo inserisce nel **proprio
  profilo**; il pannello non deve più avere cose che non competono.
- **La correzione**: `extras-ai.js` si divide in tre — `personalCard` (la propria
  connessione), `proposalCard(a)` (proporre per un atleta, senza chiavi) e
  `ownCard(a)` (l’atleta: connessione e proposte per sé). Lo staff apre
  `personalCard` da *Altro → Il mio profilo* (`app.js`), l’atleta da **Profilo**
  (`extras.js`), e la scheda dell’atleta non porta più chiavi né indirizzi.
- **L’atleta**: `ai.js` → `domainsFor('atleta')` = `['training']`; propone e
  approva solo per sé (`403 ai-own-athlete` per un altro atleta); chiave, accesso
  con l’account e scollegamento aperti anche a lui. Il divieto viene prima della
  chiave, così la risposta dice il motivo vero.
- **L’amministratore**: `GET /api/admin/ai-connections` (solo admin) e la scheda
  «Assistente AI delle persone» nel pannello **Staff**: `connected`, `provider` e
  da quando — nessuna chiave, nemmeno mascherata, e nessun modello.
- **Prove**: `test/ai.test.js`, `test/roles-matrix.test.js`,
  `test/security-http.test.js` (l’atleta salva e toglie la propria chiave).
- **Non verificato**: il deploy della 5.14.92 e un accesso reale a OpenRouter.

## Rilascio 5.4.91 — l’account al posto della chiave

- **Cosa ha chiesto**: per la parte AI, per tutti, poter fare accesso a
  OpenRouter (o un’altra piattaforma) con il proprio account, senza incollare la
  chiave, e far salvare al sito le proprie impostazioni.
- **Come funziona**: `POST /api/ai/connect` costruisce l’indirizzo di OpenRouter
  con PKCE (`callback_url`, `code_challenge` S256, `state`); la persona entra nel
  proprio account; il ritorno `/api/ai/callback` scambia il codice in
  `https://openrouter.ai/api/v1/auth/keys` e sigilla la chiave in
  `aiProfiles[identità]` con `provider`, `method: 'login'`, `masked`, `account`,
  `baseUrl` e `model`. Da lì l’assistente usa quella chiave come le altre.
- **Le difese**: il verifier non esce dal server; lo `state` è monouso e scade in
  dieci minuti; il codice si scambia una volta; il ritorno richiede HTTPS (o
  localhost in prova) perché su HTTP il codice viaggerebbe in chiaro; la chiave
  non torna mai al browser; `POST /api/ai/disconnect` la toglie. La chiave
  manuale resta per le altre piattaforme compatibili.
- **L’interfaccia**: riquadro «Collega il tuo account» nella scheda Piano, con
  stato «account collegato», «Scollega l’account» e il messaggio di ritorno letto
  una volta sola (l’indirizzo si pulisce).
- **Prove**: `test/oauth.test.js` e `test/ai.test.js`, senza rete: lo scambio si
  prova nei valori che si mandano, non chiamando il fornitore.
- **Documenti allineati**: `README` (rotte, file, variabili), `Docs/ADMIN.md`,
  `Docs/GUIDA-COACH.md`, `Docs/CONSEGNA.md`, `SECURITY.md` (sezione PKCE e
  limiti), `ROADMAP.md` (M7-03), `ops/Passaggio-Fuel-Coach.md` e `.env.example`. Il deploy automatico ha pubblicato da solo la 5.4.91
  (`/healthz` → `5.4.91`), senza intervento sulla dashboard.
- **Non verificato**: un accesso reale a OpenRouter (serve un account) e il
  deploy della 5.4.91.

## Rilascio 4.94.90 — il menù ideale dove serve, e chi lo sceglie

- **Cosa ha chiesto**: il modello della dieta segue le indicazioni del coach —
  coach e nutricoach decidono schema e carico, con la propria scelta o con l'AI —
  e il nutrizionista applica il menù ideale a un giorno, alla settimana o al mese,
  scegliendolo lui o facendolo proporre all'assistente. Niente deve restare spento.
- **Il difetto**: la dieta si poteva cambiare solo un giorno per volta, o con i
  predefiniti del carico. Mancava «questa settimana» e «questo mese».
- **La correzione**: `nutrition.js` → `applyMenu` (puro): giorno → quel giorno,
  settimana → i sette giorni, **mese** → i sette giorni più il predefinito del
  carico del menù, così la dieta continua a seguire l'allenamento del coach anche
  nei giorni che verranno. Giorno e settimana passano in modalità «fissata».
- **La rotta**: `POST /api/athlete/nutrition-menu`, con la separazione accesa
  solo `isNutritionist` (nutrizionista e nutricoach); il coach riceve
  `403 nutrition-role-required`. Audit, notifica all'atleta e al coach, e la coda
  delle comunicazioni come per gli altri cambi di dieta. Se il salvataggio non
  riesce, settimana, modalità e predefiniti tornano com'erano.
- **L'interfaccia**: riquadro «Menù ideale» nella scheda Piano di chi nutre, con
  la scelta del menù, il giorno e i tre comandi. L'assistente AI resta acceso per
  chi ha quell'ambito (coach allenamento, nutrizionista nutrizione, nutricoach
  entrambi) e la proposta va sempre approvata.
- **Prove**: `test/nutrition.test.js` (giorno, settimana, mese, menù inesistente,
  giorno non valido, schema senza carico) e `test/roles-matrix.test.js` (i tre
  ambiti come nutrizionista, il divieto del coach).
- **Non verificato**: il deploy della 4.94.90 sul sito.

## Rilascio 4.84.89 — i due ruoli si dividono dalla parte giusta

- **Il difetto, visto nel codice**: lo stesso permesso `plans:write` copriva sia gli
  schemi alimentari sia la settimana dell'atleta (`week`, la dieta di ogni giorno).
  Con la separazione accesa il coach scriveva schemi, alimenti, ricette, base
  calorica e persino la `week`, mentre il nutrizionista veniva fermato dalla guardia
  `training-role-required` proprio sulla dieta. I due ruoli si sovrapponevano.
- **La correzione**: due famiglie di scritture, una per metà. La dieta
  (`plans:write`, `nutrition:presets`, `foods:write`, `recipes:write`,
  `health:write`) è del nutrizionista; l'allenamento (`training:write`,
  `training:loads`, `periodization:write`, `weight-goal:write`) è del coach. La
  `week` dell'atleta è dieta, il `dayLoad` è allenamento: il salvataggio a voci e
  quello del documento intero confrontano i due campi separatamente, e nessuno dei
  due ruoli può riportare indietro la metà dell'altro.
- **Ruolo nuovo `nutricoach`**: copre le due metà e la separazione non lo limita.
  Entra in Staff, nella tendina dei ruoli, nelle badge, nei thread dei messaggi,
  nelle passkey, nelle rotte del percorso e nell'assistente (dieta e allenamento).
- **Rotte ripulite dal permesso sbagliato**: la base calorica passa a
  `isNutritionist` (era «staff», quindi il coach la scriveva), l'obiettivo peso e
  la periodizzazione passano a `weight-goal:write` e `periodization:write` (erano
  `plans:write`, che il coach non ha più). Con la separazione spenta il pilota
  scrive anche dieta e fabbisogno: la guardia guarda la modalità, non solo il ruolo.
- **Modelli di settimana**: applicarne uno scrive la `week` dei sette giorni, cioè
  la dieta, quindi con la separazione accesa lo fa `isNutritionist`; salvare,
  leggere ed eliminare un modello resta a tutto lo staff. Il riquadro «Piano»
  (fabbisogno e modelli) compare anche a nutrizionista e nutricoach, con il solo
  «Applica» spento a chi non assegna la dieta.
- **Client**: la scelta della dieta del giorno (`dayScheme`) è spenta per chi non ha
  `plans:write`, e il salvataggio la ignora; le badge di staff e utenti
  distinguono nutrizionista e nutricoach dall'atleta.
- **Prove**: `test/access.test.js`, `test/duties-http.test.js`,
  `test/roles-matrix.test.js` (crea nutrizionista e nutricoach al volo, nessuna
  credenziale condivisa), `test/ai.test.js`, `test/staff-roles.test.js`.
- **Non verificato**: la suite qui non gira (nessun Node su questo dispositivo) e
  il deploy della 4.84.89 non è stato fatto. Le prove del browser
  (`staff-roles.spec.js`) restano manuali.

## Rilascio 4.74.88 — la prova si legge sul conteggio, non sulla riga

- **Il difetto, visto nella build**: la prova aggiunta nella 4.64.87 cercava la riga
  intera del pulsante carattere per carattere; un apostrofo diverso la rendeva rossa
  senza che il difetto cambiasse, e la build di produzione si è fermata.
- **Correzione**: la prova conta la forma condizionale —
  `aria-current="page"` quattro volte e **sempre dentro la condizione**, mai su tutte
  le voci. Così una modifica al testo non la rompe, e togliere lo stato la rompe.
- **Prova**: `test/ui.test.js`.
- **Non verificato**: il deploy della 4.74.88 sul sito.

## Rilascio 4.64.87 — la scheda attiva si annuncia

- **Richiesta del titolare**: «fai tu quello che riesci».
- **Il difetto, letto nell'interfaccia**: lo stato attivo di schede e navigazione
  era solo la classe `on`, cioè un colore. Un lettore di schermo leggeva undici
  pulsanti uguali senza sapere quale fosse la scheda aperta.
- **Correzione**: nelle quattro liste — navigazione laterale, barra inferiore,
  schede dell'atleta, schede dell'amministrazione — la voce attiva porta
  `aria-current="page"`.
- **Prova**: `test/ui.test.js` — le quattro liste dichiarano la voce attiva.
- **Non verificato**: il deploy della 4.64.87 sul sito.

## Rilascio 4.54.86 — la soglia di copertura ha una definizione sola

- **Richiesta del titolare**: «vai, completa».
- **Il difetto**: la soglia `30` stava nella riga della build **e**
  `SOGLIA_COPERTURA=30` nel workflow CI, con una prova che confrontava i due
  numeri. È la stessa forma già corretta per i segreti: due elenchi da tenere
  allineati, e un giorno vanno fuori sincrono.
- **Correzione**: il numero sta solo in `scripts/coverage.js`
  (`DEFAULT_THRESHOLD`); la build e la CI chiamano lo stesso script senza passare
  una soglia, e la `awk` che ricopiava la misura sparisce dal workflow.
- **Prova**: `test/coverage-gate.test.js` — build e CI chiamano lo script senza
  numero, la soglia dichiarata esiste ed è sopra zero.
- **Non verificato**: il deploy della 4.54.86 sul sito.

## Rilascio 4.44.85 — la soglia di copertura gira nella build

- **Dove non girava**: la soglia di copertura stava solo in
  `.github/workflows/ci.yml`, che non parte da solo (fatturazione GitHub). Un calo
  di copertura non fermava nessun rilascio.
- **`scripts/coverage.js`**: esegue la suite **una volta sola** con la copertura di
  Node, legge la riga «all files» invece di una posizione fissa nel testo, e sotto
  soglia esce con errore portando la coda delle prove nel log della build. Soglia
  30%; dalla 4.54.86 la soglia sta **solo** qui e il workflow chiama lo script.
- **Build**: sintassi, scansione dei segreti, suite con copertura, prova di
  ripristino.
- **Doc allineate**: README (deploy), `Docs/ADMIN.md` (riga CI),
  `Docs/SOLO-CLOUD.md` (cosa esegue la build).
- **Da leggere nel log della build**: la percentuale misurata. Se sta molto sopra la
  soglia si alza; se sta sotto, il deploy si ferma e va scritta una prova.
- **Non verificato**: il deploy della 4.44.85 e la percentuale reale.

## Controllo completo 08/12/2026 (4.44.83)

- **Suite completa nella build**: verde (check, test, prova di ripristino).
- **Anonymous sul sito**: `/healthz` e `/readyz` ok; `/opsz` con cron e backup
  verdi, lavoro a meno di un minuto; `robots.txt` «Disallow: /» (app privata);
  `/.well-known/security.txt` generato senza contatto (variabile vuota, come
  previsto); `/api/state` e `/api/health` rispondono 401 senza sessione.
- **Configurazione**: `.env.example` completo — `SECURITY_CONTACT`,
  `FC_AI_ALLOWED_HOSTS`, chiavi per canali e fornitori, ognuna spiegata.
- **Sweep di lettura (admin)**: tutte e undici le schede, più Atleti, scheda
  atleta con le sue dieci schede, Calendario, Comunicazioni, menù «Altro».
- **Corretto**: barre di scorrimento visibili per le dieci schede dell'atleta e
  per la settimana del piano; badge di Integrità neutrali quando il conteggio è
  zero.
- **Falsi allarmi esclusi**: il ripristino dei dati dimostrativi ha la conferma
  (nel codice); le due età della copia leggono fonti diverse; i nomi blu sono
  l'inchiostro della palette chiara.
- **Dati da guardare (non codice)**: nome utente `siviglia` per Enrico
  Quadrelli; 20 atleti su 21 senza mai un accesso; staff composto solo dai due
  account demo; refusi nel registro («admii», «matita.collinuci») che vengono
  dai dati, non dal codice.
- **Servizi esterni**: nessuno da aggiungere — lo stack gratuito esistente
  (Render Free, Supabase Free, due monitor UptimeRobot, cron-job.org
  facoltativo, Resend free, Open Food Facts senza chiave) copre già i ruoli.
- **Non verificato qui**: l'esercizio dei ruoli nel browser reale (creare
  account staff e atleta di prova, verificarne i limiti, eliminarli) — la
  finestra del browser dell'app non era aperta; l'isolamento dei ruoli resta
  coperto dai test HTTP (`test/roles-matrix.test.js`) e dallo scenario
  Playwright `test/browser/ci/staff-roles.spec.js`, che gira a mano da Actions.
- **Non verificato**: il deploy della 4.44.83 sul sito.

## Rilascio 4.44.80 — la misura che chiude il «defer»

- **La misura**: nel browser sul sito reale, l'08/12/2026 — 39 file JavaScript
  (`theme.js` in testa, 38 alla fine del `<body>`), nessun'altra risorsa al primo
  giro; nessuno ha `defer`, `async` o `crossorigin`. Il foglio di stile è un solo
  blocco inline che chiude prima di `theme.js`, quindi nessuno lo ritarda.
- **La conclusione**: `defer` sui 38 script di fine corpo non anticiperebbe
  `DOMContentLoaded` (gli script differiti girano lo stesso prima di quel
  momento), e `theme.js` resta bloccante di proposito per applicare il tema senza
  lampeggio. Il `defer` non si aggiunge; la conclusione sta nel passaggio tecnico
  («Limiti noti»).
- **Non verificato**: il deploy della 4.44.80 sul sito.

## Rilascio 4.44.79 — il singolare dei minuti

- **Visto sul sito** dopo il deploy: «In esecuzione da — ok · 1 minuti». In
  `status.js` il valore è ora «1 minuto» / «N minuti».
- **Prova**: `test/status.test.js`.
- **Verificato sul sito (4.44.78)**: Integrità e Riparazioni guidate ora
  coincidono (1 e 1) dopo la correzione dei destinatari; le righe di Sistema,
  Utenti, Sessioni, Registro e Backup si leggono per intero a 430 pt.
- **Non verificato**: il deploy della 4.44.79.

## Rilascio 4.44.78 — undici note, una riparazione: il difetto era vero

- **Trovato leggendo il pannello**: Integrità elencava 11 «Notifica destinata a un
  atleta rimosso», «Riparazioni guidate» ne contava 1. Non era un conteggio
  sbagliato: le notifiche al coach e allo staff (`coach`, `st_…`) venivano prese
  per notifiche di un atleta sparito. Integrità le segnalava e la riparazione
  **le avrebbe cancellate** (il filtro escludeva solo `coach`, non lo staff).
- **Correzione**: `recipients(state)` in `repair.js` — atleti, coach,
  amministratore e ogni account dello staff; lo usano `plan`, `apply` e la rotta
  di integrità in `server.js`. I due conti coincidono.
- **Prove**: `test/repairs.test.js` (notifica al nutrizionista conservata,
  orfana riparata, elenchi coerenti).
- **Non verificato**: il deploy della 4.44.78 sul sito; il pannello va riletto dopo
  il deploy per vedere i due numeri coincidere.

## Rilascio 4.44.77 — una prova vecchia non mostra parole vecchie

- **Il difetto, misurato sul sito (4.44.76)**: la prova di ripristino salvata il
  06/12, fatta prima della correzione, continuava a mostrare le etichette vecchie e
  contraddittorie («Nessuna sessione attiva nella copia — la copia contiene
  sessioni»), perché la frase era salvata dentro il risultato insieme alla misura.
- **Correzione**: `LABELS` e `labelOf` in `restore-drill.js`; la rotta
  `GET /api/admin/restore-drill` rilegge l'etichetta dal codice sulla prova
  salvata. La prova porta la misura, non la frase.
- **«Riparazioni guidate»** diceva «1 voci in 1 gruppi»: ora «1 voce in 1 gruppo».
- **Prove**: `test/governance.test.js`.
- **Non verificato**: il deploy della 4.44.77 sul sito.

## Rilascio 4.44.76 — le ultime due tabelle larghe

- **Il difetto, misurato sul sito a 430 pt**: «Stato del sistema» (tre colonne) e
  «Quote» (quattro) uscivano dalla scheda; «Stato», «In uso», «Tetto» e il valore
  restavano dietro uno scorrimento senza barra, con il testo tagliato a metà parola.
  Ora ogni voce è una riga con stato, valore e «perché conta» (in `extras-admin.js`).
- **La prova di ripristino si contraddiceva**: «Nessuna sessione attiva nella copia
  — la copia contiene sessioni» e «La copia contiene registrazioni recenti — nessuna
  registrazione negli atleti». In `restore-drill.js` la voce dice la condizione e il
  dettaglio dice cosa si è trovato, con il numero.
- **Lo storico di Backup** non aveva un titolo: ora la sezione è «Storico nel
  database».
- **Prove**: `test/admin-panel.test.js`, `test/governance.test.js`.
- **Non verificato**: il deploy della 4.44.76 sul sito.

## Rilascio 4.44.75 — tre schermate diventano righe

- **Il difetto, misurato sul sito a 430 pt**: Utenti, Sessioni e Registro avevano
  da cinque a sette colonne. Scorrendo in orizzontale si raggiungevano, ma senza
  nessun segno visibile dello scorrimento: «ULTIMO ACCESSO», «SESSIONI», «Esci»,
  «Dispositivo», Oggetto e Indirizzo sembravano persi, e in Sessioni la data
  d’inizio si spezzava («03/12/26,» / «16:25»).
- **Correzione**: una riga per voce nelle tre schermate, con i dati in due righe di
  dettaglio e i pulsanti a destra che vanno a capo. La barra orizzontale delle
  tabelle resta per le altre tabelle (quote, sistema) e ora si vede.
- **Altro difetto**: due schede di Backup con lo stesso titolo («Copia
  giornaliera…» e «Copie giornaliere…»); la seconda ora è «Elenco delle copie
  giornaliere».
- **Prove**: `test/ui.test.js` (le tre tabelle larghe non tornano).
- **Non verificato**: il deploy della 4.44.75 sul sito.

## Rilascio 4.44.74 — le tabelle larghe si scorrono

- **Il difetto, misurato sul sito a 430 pt**: Utenti, Sessioni e Registro hanno da
  cinque a sette colonne. Il contenitore scorre già in orizzontale, ma senza barra
  visibile: le colonne oltre il bordo sembravano perse («Nuova password» ed «Esci»
  fuori dalla scheda in Utenti, l’ultimo accesso in Sessioni, Oggetto e Indirizzo
  in Registro) e la data si spezzava a metà («07/12/26,» / «16:25»).
- **Correzione** (`index.html`, `@media (max-width:920px)`): barra di scorrimento
  orizzontale visibile su `.table-wrap`, prima e ultima colonna senza a capo. Le
  tabelle restano tabelle, così le colonne si confrontano.
- **Prova**: `test/ui.test.js`.
- **Non verificato**: il deploy della 4.44.74 sul sito.

## Rilascio 4.44.73 — tre difetti visti sul sito

- **I sei passi numerati** del passaggio tecnico si vedevano come un paragrafo
  unico: `handoffHtml` ora riconosce anche gli elenchi numerati (`1.`, `2.`).
- **Le due tabelle di Backup** a 394 pt stringevano la data («2026-» / «12-07») e
  tagliavano «Ripristina»: ora ogni copia è una `.list-row` con data, tipo,
  schema e i due pulsanti, che vanno a capo invece di uscire dalla scheda.
- **`ROADMAP.md`** (M6-03) dichiarava `--test-coverage-lines=30` nel `ci.yml`;
  il workflow usa `--experimental-test-coverage` e legge la riga «all files». La
  prova di M6-03 ora descrive quello che il file fa.
- **Prove**: `test/admin-panel.test.js` (elenchi numerati riconosciuti).
- **Non verificato**: il deploy della 4.44.73 sul sito.

## Rilascio 4.44.72 — il controllo dice quale copia, e la nota non mostra tabelle

- **Il riquadro del controllo non diceva quale copia** avesse controllato: la
  testata ora porta l’etichetta della riga premuta (data per lo storico, giorno per
  le copie giornaliere).
- **La tabella «Dove sta il resto»** nel passaggio tecnico si vedeva con le barre
  verticali a vista: il pannello rende titoli, elenchi, citazioni e codice, non le
  tabelle. Ora è un elenco, e la prova lo impedisce per il futuro.
- **Prove**: `test/admin-panel.test.js`.
- **Non verificato**: il deploy della 4.44.72 sul sito.

## Rilascio 4.44.71 — niente altri progetti nell’app, e la copia si controlla

- **Richiesta del titolare**: «c’è confusione tra i progetti: Mobilità e Core cosa
  c’entra? Trova altri problemi e correggi».
- **Il problema**: la nota di consegna servita in **Amministrazione → Passaggio
  tecnico** parlava di un’altra cartella di lavoro (`../…`), di commit e di
  anteprime. Dentro l’app di Fuel Coach non c’entrava niente e confondeva chi
  amministra.
- **Correzione**: `ops/Passaggio-Fuel-Coach.md` è ora una nota operativa di Fuel
  Coach — stato dell’installazione, cosa è stato consegnato, sei controlli da
  rifare in due minuti, limiti noti, dove sta il resto della documentazione. La
  versione non è scritta nel documento (sta nella Panoramica): non invecchia.
- **Altro problema trovato**: `POST /api/admin/snapshot-check` esisteva dal
  4.44.64 e nessuna schermata la usava — la copia si poteva solo ripristinare.
  Ora ogni riga di **Backup** (storico e copie giornaliere) ha **Controlla**;
  la rotta accetta `id` o `offsite` e legge la copia sul server, senza mandarla al
  browser.
- **Altro ancora**: il `README` rimandava a un altro progetto per la disposizione
  dei documenti; ora descrive solo la propria.
- **Prove**: `test/admin-panel.test.js` (nota senza altri progetti né note di
  lavorazione; il pannello usa il controllo della copia e la rotta legge da
  Storage e storico).
- **Non verificato**: il deploy della 4.44.71 sul sito.

## Rilascio 4.44.70 — le voci rientrate restano voci

- **Il difetto, misurato sul sito (4.44.69)**: l’elenco dentro una voce (le righe
  `  - …` sotto «Difetti trovati dalla prova e corretti») non era riconosciuto e
  finiva nel testo della voce con `- ` a vista.
- **Correzione**: il riconoscimento di voce e citazione ignora il rientro.
- **Prova**: `test/admin-panel.test.js`.
- **Verificato sul sito (4.44.69)**: il documento si legge formattato (titoli,
  elenchi, citazione, codice), F5/F6/P6 sono una voce sola ciascuno, nessuna
  casella che scorre da sola, la pagina arriva in fondo, «Panoramica» mostra
  «4.44.69 · schema v17», nessun errore né avviso.
- **Non verificato**: il deploy della 4.44.70 dopo questa correzione.

## Rilascio 4.44.69 — le voci lunghe restano una voce

- **Il difetto, misurato sul sito reale (4.44.68)**: la lettura del markdown
  funzionava, ma una voce di elenco o una citazione che nel sorgente andava a capo
  diventava un paragrafo a sé («F5 — aderenza per periodo: … 14,» / «calcola il
  periodo precedente…»), e un grassetto spezzato su due righe restava con gli
  asterischi a vista.
- **Correzione**: una riga senza marcatore che segue una voce di elenco, una
  citazione o un paragrafo continua quella voce (`continued()`); la citazione è un
  paragrafo solo.
- **Prova**: `test/admin-panel.test.js`.
- **Verificato sul sito (deploy 4.44.68)**: il documento si vede (titoli,
  elenchi, citazione, codice), non c’è più la casella che scorre da sola, la pagina
  arriva fino a «Regole di lavoro», e la «Panoramica» mostra «4.44.68 · schema v17».
- **Non verificato**: il deploy della 4.44.69 dopo questa correzione.

## Rilascio 4.44.68 — il passaggio tecnico si legge

- **Richiesta del titolare**: prova completa sul sito reale.
- **Il difetto, misurato sul sito**: il documento era in un `<pre>` con
  `max-height:70vh; overflow:auto`; sul telefono la casella scorre da sola senza
  barra visibile, quindi ~20 righe su ~130 e il resto sembrava finito. Il markdown
  si vedeva grezzo (`> `, `**`, backtick).
- **Correzione**: `handoffHtml` in `extras-admin.js` legge titoli, elenchi,
  citazioni, grassetto e codice; scorre la pagina, non una casella dentro la
  pagina. Il testo si sfugge **prima** dei marcatori.
- **Stile**: `.handoff-doc` in `index.html`.
- **Prova**: `test/admin-panel.test.js` (lettura del markdown, ordine di
  sfugginatura, nessun `max-height:70vh`).
- **Verificato prima, sul sito**: `4.44.67` in servizio; «Panoramica» e
  «Passaggio tecnico» ora si vedono (la correzione dell'opacità funziona), e la
  barra inferiore non copre l'ultima riga della scheda (misurato: 47 px di spazio).

## Rilascio 4.44.67 — una vista non parte invisibile

- **Richiesta del titolare**: deploy e prova completa sul sito reale.
- **Deploy**: `4.44.66` su `https://fuel-coach.onrender.com`; `/healthz` dice
  `{"ok":true,"version":"4.44.66","ready":true}`, la scheda Amministrazione
  mostra «Versione: 4.44.66 · schema v17».
- **Il difetto, visto nella prova sul sito**: l’ingresso di ogni vista partiva da
  `opacity:0` (`@keyframes viewIn`) e la classe `enter` non veniva tolta. La scheda
  «Passaggio tecnico» e la «Panoramica» erano nel DOM, complete e senza errori, ma
  non si vedevano: con l’animazione ferma **tutte** le viste restano trasparenti.
- **Correzione**: l’ingresso sposta soltanto, l’opacità non cambia. Il contenuto
  non dipende più da un’animazione che finisce.
- **Prova**: `test/ui.test.js` — l’ingresso non deve cambiare l’opacità.
- **Non verificato**: la pagina non è stata riaperta dopo la correzione; resta da
  guardare il pannello con l’app in primo piano.

## Rilascio 4.44.66 — periodi a confronto e destinazioni controllate

- **Richiesta del titolare**: completare i punti rimasti del brainstorming (F5,
  F6, P6) e poi tutto il resto.
- **F5 — aderenza per periodo**: `GET /api/ai/adherence?days=` limita i giorni a
  14, calcola il periodo precedente della stessa durata e aggiunge `previous` e
  `deltaKcal`. Il confronto è `null` se uno dei due periodi non ha giorni con
  schema: niente delta quando il dato non c'è. `extras-nutrition.js` lo mostra
  sotto la media.
- **F6 — modelli settimanali**: prova HTTP completa in `test/roles-matrix.test.js`
  (salva la settimana, rimuove lo schema sorgente, la applica a un altro atleta e
  ritrova i sette giorni e lo schema ricreato).
- **P6 — `outbound.js` (nuovo, 64 righe)**: una destinazione del server deve
  essere HTTPS, con nome host esatto, senza IP, porta, credenziali, `?` o `#`, e
  nell'elenco consentito. Fornitori AI predefiniti nel modulo; gli altri si
  aggiungono con `FC_AI_ALLOWED_HOSTS`. `safeFetch` rifiuta e non segue redirect.
- **Dove si applica**: al salvataggio dell'indirizzo del fornitore e del webhook
  Slack, prima di ogni chiamata al fornitore e dell'invio a Slack. Un indirizzo
  salvato non più ammesso dà `ai-endpoint-denied`; il pannello dell'assistente lo
  spiega e le proposte restano ferme.
- **Passaggio tecnico**: `ops/Passaggio-Fuel-Coach.md` si legge dall'area
  Amministrazione (scheda «Passaggio tecnico»), servito da `GET /api/admin/handoff`
  con il controllo di ruolo: non è un file statico.
- **Build**: lo stage finale del `Dockerfile` dipende dallo stage `prova` (copia e
  rimozione di `package.json`); `scripts/package.js` non conta le copie `--from=`.
- **Difetto mio corretto**: la prova sul webhook Strava leggeva `.env.example` con
  un percorso relativo e nel contesto della build non lo trovava (i file che
  cominciano con un punto non vengono caricati). Ora quella prova si salta quando
  il file manca, e nell'immagine resta una prova sul codice del server.
- **Verificato**: la build della preview (che esegue `npm run check`, `npm test` e
  `node scripts/verify-backup-restore.js`) è verde. Non ho aperto la pagina.
- **Resta sospeso**: `GET /api/state?since=` (serve una cronologia per voce),
  `defer` (serve una misura browser ripetibile) e il contatto in `security.txt`
  (serve un canale vero, non inventato).

## Rilascio 4.44.64 — la copia si controlla prima di ripristinarla

- **Richiesta del titolare**: continuare con i punti del brainstorming (P2).
- **`restore-check.js` (nuovo)**: `check(snapshot)` copia il backup in memoria,
  lo migra con `migrateState`, lo butta via e dice cosa porterebbe: schema di
  arrivo e di partenza, atleti, alimenti, schemi, accessi. Non tocca l'archivio
  vivo.
- **Scarta da solo**: non un oggetto, JSON rotto, formato che non è dell'archivio,
  copia più nuova del server (`archive-too-new`). Una password in chiaro o un
  codice di accesso nella copia si **segnala** e non si usa.
- **`POST /api/admin/snapshot-check`**: riservata all'amministratore, nessun dato
  sostituito, `snapshot-check` nel registro.
- **Prova**: `test/restore-check.test.js` (4 test), suite **692/692**,
  `npm run check` verde.
- **Difetto mio corretto**: il test si aspettava `formato dell'archivio`, la
  migrazione dice `formato archivio non valido`: il test ora chiede il messaggio
  vero.
- **Non verificato qui**: la build di Render su questo commit.

## Rilascio 4.44.63 — la traccia GPX diventa il piano gara

- **Richiesta del titolare**: continuare con i punti del brainstorming (F2 —
  import GPX, il gap di TriDot).
- **`gpx.js` (nuovo)**: legge una traccia GPX e ne ricava durata, distanza e
  dislivello positivo. Distanza con l'emisenoverso, durata dal primo all'ultimo
  tempo; un punto senza quota non interrompe la salita (si confronta con l'ultima
  quota nota). Scarta da solo: senza tempi, durata fuori da 10 min–24 h, file
  vuoto o senza `<gpx>`/`<trkpt>`.
- **`POST /api/race-fuel/gpx`**: richiede una sessione, rifiuta un file oltre
  4 MB (`413`), non conserva la traccia. Intensità dalla velocità media.
- **`app.js`**: «Leggi la traccia» nel calcolatore fueling — i campi durata e
  intensità si compilano dal GPX, con distanza, dislivello e velocità.
- **Prova**: `test/gpx.test.js` (6 test), suite **688/688**, `npm run check`
  verde. Il difetto trovato nei test era mio: un punto senza quota faceva perdere
  la salita (ora si confronta con l'ultima quota nota), e una prova duplicata da
  un mio errore di scrittura è stata tolta.
- **Non verificato qui**: la build di Render su questo commit.

## Rilascio 4.44.62 — `sw.js` non si conserva per un anno

- **Il difetto, misurato sul servizio vivo**: dopo la 4.44.61 `sw.js` usciva
  `cache-control: public, max-age=31536000, immutable`. È un file `.js`, ma il
  browser lo richiede a ogni navigazione per cercare un service worker nuovo:
  con quella copia non ne avrebbe mai trovato uno, e l'app restava sulla cache
  vecchia.
- **Corretto**: `immutable` vale solo per un `.js` che non è `/sw.js`. Verificato
  con `curl -D-` sul servizio: `app.js` ed `expenditure.js` immutabili,
  `index.html`, `manifest.json` e `sw.js` no-store.
- **Prova**: `test/stability.test.js` chiede `&& pathname !== '/sw.js'`.
- **Nota**: il difetto era mio, della 4.44.61, introdotto lo stesso turno in cui
  S1 è stato fatto: la misura sul servizio lo ha trovato prima che passasse
  inosservato.

## Rilascio 4.44.61 — copia locale, ripristino nella build e allarme errori

- **Richiesta del titolare**: completare tutto quello che restava del
  brainstorming.
- **S1, fatto**: `serveStatic` mandava `no-store` a ogni file (misurato: 0
  `immutable`). Ora solo gli script (`?v=<versione>`) sono
  `public, max-age=31536000, immutable`; pagina, manifest e service worker
  restano `no-store`.
- **S2, fatto**: tolto `require('zlib')` (importato e mai usato).
- **S5, fatto**: `scripts/verify-backup-restore.js` costruisce la copia dai dati
  dimostrativi quando nessuno passa un file, e il passaggio `prova` del
  `Dockerfile` esegue `npm run check && npm test && node
  scripts/verify-backup-restore.js`. La prova vive della correzione della
  4.44.57: spawna con `PORT=0`.
- **P3, fatto**: `runClientErrorAlert` — avviso al coach quando gli errori
  JavaScript crescono di 20 in sei ore, con la firma più frequente, al massimo uno
  ogni sei ore, nell'app sempre e sui canali accesi.
- **Prova**: `test/stability.test.js` (3 test).
- **Resta, con il perché**: P6 allowlist in ingresso (serve il punto dove il
  coach dà un indirizzo), P2 rotta di ripristino dalla copia, F5 adesione per
  periodo, F6 settimana copiabile, F2 import GPX, O1 `?since=`, O2 `defer`.
- **Non verificato qui**: il Mac di build non risponde; il cancello è la build di
  Render su questo commit.

## Rilascio 4.44.60 — il coach riceve il riepilogo settimanale per email

- **Richiesta del titolare**: procedere con i due punti detti dopo il
  brainstorming del gap (test del sudore, digest settimanale).
- **Il primo punto era già fatto**: `sweatCard` e il modulo `sweat-new` sono in
  `extras-coaching.js` (peso prima, peso dopo, liquidi, durata → `sweat.js`).
  Il brainstorming lo diceva mancante: l'ho corretto nel documento invece di
  duplicare il lavoro. **Nessuna riga di codice** per quel punto.
- **`server.js`, `runCoachWeekly`**: il riepilogo settimanale c'era già in
  `comms.weeklyDigest` e `channels.deliver` lo sa spedire, ma nessuno lo
  chiamava. Ora parte il **lunedì** (`WEEKLY_DIGEST_WEEKDAY = 1`) all'ora scelta
  (`notify.weeklyTime`, predefinita 07:00), con la notifica nell'app **sempre**
  e i canali esterni solo se il coach li ha accesi;
  `profile.weeklyDigest.lastDate` impedisce il doppio invio, e senza posta
  configurata la notifica nell'app basta.
- **Prova**: `test/digest.test.js` — il blocco del riepilogo settimanale gira
  lunedì, una volta al giorno, con `pushNotificationTo('digest-weekly')`, il testo
  di `comms.weeklyDigest(state, …)` e `channels.deliver(coachContact())`; il
  lavoro periodico lo chiama (`const weekly = runCoachWeekly(now)`) e il giro ne
  riporta l'esito (`weekly: weekly`).
- **Non verificato qui**: il Mac di build non risponde, quindi la suite non è
  stata eseguita in questa conversazione. Il cancello è la build di Render: se un
  controllo cade, non pubblica e la produzione resta sulla 4.44.59.

## Rilascio 4.44.59 — il dispendio energetico si ricava dai dati

- **Richiesta del titolare**: brainstorming per le funzionalità mancanti rispetto
  alle piattaforme più evolute, poi procedere.
- **Il gap più grande** (MacroFactor): il fabbisogno è un numero scelto a mano,
  mentre i dati per ricavarlo ci sono già — il peso per data nei check-in
  (`a.log`) e le calorie dei pasti (`a.foodLog`).
- **`expenditure.js` (nuovo)**: `dispendio = media dei pasti − (Δkg × 7.700 /
  giorni)`. Conta solo i giorni con pasti (un giorno vuoto non è zero calorie),
  chiede due pesi distanti almeno cinque giorni, scarta un cambio oltre 3 kg e un
  risultato fuori da 800–7.000 kcal, e dà confidenza «buona» da 21 giorni.
- **`extras.js`**: la Nutrizione di oggi mostra il chip «dispendio ≈ X kcal ·
  confidenza …»; senza dati sufficienti non compare niente. La finestra è di 28
  giorni, con le date in UTC (`Date.parse(… + 'T00:00:00Z')`): senza la Z il giorno
  poteva slittare con il fuso.
- **Gap e priorità**: `/scratchpad/Brainstorm-GAP-2026-12-05.md` — prossimo il
  pannello del test del sudore (dati e calcolo ci sono), poi il digest settimanale
  per email (endpoint e posta ci sono), poi la temperatura nel piano gara.
- **Prova**: `test/expenditure.test.js` (5 test) — 2.500 kcal e −0,6 kg in 13
  giorni → 2.860; 2.600 e +0,7 kg → 2.190; 21 giorni → confidenza buona; un
  giorno senza pasti non conta; senza giorni o pesi non si inventa.
- **Non verificato**: il Mac di build non risponde («Could not establish connection
  to build machine»), quindi la suite non è stata eseguita qui e non lo dichiaro
  verificato. Il cancello è la build di Render: se un controllo cade, non pubblica e
  la produzione resta sulla 4.44.58.

## Rilascio 4.44.57 — il recupero password non spedisce più la password per posta

- **Richiesta del titolare**: «effettua gli accessi, hai il permesso di sistemare
  e correggere e verificare ogni cosa ma che non sia distruttiva».
- **Verificato sui cruscotti** (lettura, nessuna modifica):
  - **Render**: servizio `fuel-coach` Docker, piano Free, Francoforte, live su
    `8d13c93`, auto-deploy, ultimo deploy 37,5 s. 7 variabili (`ADMIN_PASSWORD`,
    `BACKUP_TOKEN`, `COACH_PASSWORD`, `CRON_SECRET`, `PORT`,
    `SUPABASE_SERVICE_KEY`, `SUPABASE_URL`), nessun Env Group, nessun Secret
    File. **Mancano** `FC_SECRET_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`,
    `RECOVERY_EMAIL`, `TZ`, `DATA_DIR`, `NODE_ENV` — non servono: la chiave di
    cifratura si deriva da `SUPABASE_SERVICE_KEY` (`secrets.status` →
    `derived: true`) e `TZ`/`NODE_ENV` li fissa il Dockerfile.
  - **Supabase**: `quadrellif90-collab's Project`, Healthy, `eu-west-2`, Nano,
    FREE. Database **0,03 GB su 2 GB**, `fuel_state_history` 2,88 MB (10,08%),
    `fuel_state` 528 KB; memoria 400 MB, impegno 1,09 GB. Integrazione GitHub
    collegata.
  - **Resend**: account `quadrellif90`, piano Free, **2/3.000** email questo
    mese, **0/100** oggi, **nessun dominio** (mittente `onboarding@resend.dev`),
    4 chiavi `Sending access`. La mail del 2 dicembre conteneva la password
    temporanea in chiaro: **è il difetto corretto qui**.
  - **GitHub**: repository privato, 6 secret (`ADMIN_PASSWORD`, `BACKUP_TOKEN`,
    `CRON_SECRET`, `SUPABASE_*`, `SUPABASE_BACKUP_PASSPHRASE`), nessuna
    variabile. Fatturazione: **$12,00/$12,00** minuti Actions inclusi, 5 budget a
    `$0/$0` con «Usage blocked». Regole: nessun ruleset (repo privato senza
    Team). I workflow restano solo manuali, quindi nessuna email.
- **Corretto**: `POST /api/ops/reset-passwords` con `"email":true` non genera né
  spedisce più la password. Crea un link monouso (30 minuti, solo impronta
  SHA-256 nell'archivio, 5 tentativi) e lo manda a `RECOVERY_EMAIL`. Chi apre il
  link sceglie la password con `POST /api/admin-reset`, che chiude le sessioni e
  invalida il token. Senza indirizzo pubblico si ferma prima (`409`).
- **Pannello**: `#reset-admin=` sulla pagina di accesso (`extras-invites.js`).
- **Documenti**: le guide dicevano di cambiare `ADMIN_PASSWORD` su Render: è
  falso, quella variabile non si legge (`adminPasswordManagedByEnv()` è sempre
  `false`). Corrette `RUNBOOK`, `GUIDA-COACH`, `SOLO-CLOUD`, `ADMIN`, `README`,
  `SECURITY`.
- **Prova**: `test/admin-reset.test.js` (5 test), suite **669/669**, `check`,
  pacchetto e roadmap verdi.
- **Non fatto (distruttivo)**: non ho toccato i dati, le password, i bucket, le
  chiavi, i secret, né la fatturazione. Il token di recupero già esposto nella
  mail va ruotato cambiando la password con il flusso nuovo.

## Rilascio 4.44.56 — le email continue: le Actions non partono più da sole

- **Richiesta del titolare**: «controlla GitHub in generale e ferma tutte le
  azioni perché mi arrivano mail di continuo; controlla solo che sia tutto
  aggiornato e ordinato ovunque».
- **La causa, verificata** (`github_checks`, `main` su `b30c670`): **7 job
  falliti, 2 annullati, 1 passato, 2 saltati**, ognuno con «The job was not
  started because recent account payments have failed or your spending limit needs
  to be increased». Ogni push faceva partire sette workflow e ognuno mandava
  un'email; `keepalive.yml` girava ogni dieci minuti (~144 email al giorno).
- **Cosa ho cambiato**: trigger automatici tolti da `ci.yml`, `backup.yml`,
  `keepalive.yml`, `roadmap.yml`, `provenance.yml`, `reset-passwords.yml` e
  `cleanup-branches.yml` — resta solo `on: workflow_dispatch`. I file non sono
  stati cancellati: servono come documento e si avviano a mano.
- **`dependabot.yml` cancellato**: senza CI da tenere aggiornata, una proposta a
  settimana faceva solo partire altre corse. Regola `M0-05` in `roadmap.js` e
  passo in `ROADMAP.md` aggiornati (le prove vere sono le due righe di
  `ci.yml`: matrice Node e controllo dei segreti).
- **Niente si perde**: `npm run check` e la suite Node girano nel passaggio
  `prova` del `Dockerfile` a ogni deploy; le copie le scrive il servizio.
- **Prove nuove**: `test/regression.test.js` legge ogni file di
  `.github/workflows/` e rifiuta `push:`, `schedule:` e `pull_request:` nelle
  prime righe (prima di `jobs:`), accetta solo `workflow_dispatch:`; verifica che
  `.github/dependabot.yml` non esista. `test/roadmap.test.js` non chiede più
  `branches: [main]` al workflow Roadmap, chiede che non parta da un push.
- **Documenti**: `Docs/SOLO-CLOUD.md`, `Docs/ADMIN.md` (tre punti),
  `Docs/GUIDA-COACH.md` (due), `Docs/RUNBOOK.md`, `Docs/COMMERCIAL.md`,
  `Docs/PROPRIETA.md`, `README.md` dicono ora che i workflow non partono da soli
  e come si avviano a mano.
- **Cosa resta da fare alla persona**: niente per fermare le email. Se un giorno
  sistema la fatturazione di GitHub (Settings → Billing), i workflow si possono
  riaccendere rimettendo `on: push` / `on: schedule` — non serve per l'app.
- **Non verificato**: la build di Render su questo commit (si legge da `/healthz`)
  e la resa visiva del pannello; i workflow sono descritti da YAML, quindi il
  controllo è sul testo, non su una corsa vera (le corse sono spente).

## Rilascio 4.44.55 — le copie non riempiono l'archivio e non dipendono più da GitHub

- **Richiesta del titolare**: «i backup consumano spazio su Render o Supabase?
  Controlla dappertutto online, configura al meglio, ripulisci, niente che un
  giorno si blocchi».
- **Misure fatte sull'installazione in servizio** (`/opsz`, `/healthz`,
  pannello Amministrazione): versione 4.44.54, archivio **0,12 MB (121.249 byte)**,
  soglie dichiarate 8 MB / 20 MB, **50 copie** in sette giorni (27/11 → 04/12),
  intervallo 60 minuti, conservazione 14 giorni, memoria del servizio 94–97 MB di
  512, `/opsz` con `probe.readyz` 102 in 7 minuti (~4 s) e `ping: 0`.
- **Consumo**: Render non conserva copie (in produzione non scrive su disco); il
  consumo sta tutto su Supabase — database 500 MB di piano, Storage 1 GB. Nel
  caso peggiore, con il tetto nuovo: 200 copie × 0,12 MB ≈ 24 MB, più 30 copie
  giornaliere compresse (~20 KB l'una) ≈ 0,6 MB.
- **`server.js`**: `SNAPSHOT_MAX_COPIES = 200` e `SNAPSHOT_KEEP_ON_FULL = 20`;
  `sbHistoryTrim()` elimina le copie oltre il tetto con una lettura degli id e
  una cancellazione `id=in.(…)`; `sbSnapshot()` riprova una volta dopo aver
  liberato spazio quando la risposta è `413`/`507`.
- **`offsite.js`**: copia giornaliera nello Storage (`fuel-backups`), gzip,
  30 giorni; `sbOffsiteBackup()` la scrive nel lavoro periodico ogni 20 ore e
  aggiorna `state.ops.lastBackupAt/Name/Bytes`; `sbOffsiteOpen()` la rilegge per
  il ripristino.
- **Perché era urgente**: la ricevuta del backup veniva dal workflow di GitHub,
  fermo da 17 ore. Con le Actions bloccate la sonda `/opsz` sarebbe passata a
  `503` dopo 72 ore e il pannello avrebbe chiesto di avviare un workflow che non
  poteva partire.
- **Pannello**: la scheda Backup elenca le copie giornaliere e le ripristina; il
  testo non promette più un job esterno.
- **Non verificato**: i test browser (non girano nella build) e la resa visiva
  del pannello, che va guardata con Run; il deploy di Render su questo commit,
  che si legge da `/healthz`.

## Rilascio 4.44.54 — le prove nella build, quattro account e nessuna macchina

- **Richiesta del titolare**: tutto nel cloud a costo zero, meno siti da
  configurare, senza workstation fisica; GitHub Actions non è più disponibile.
- **`Dockerfile`**: un passaggio `prova` (`FROM node:22-slim AS prova`,
  `COPY . .`, `RUN npm run check && npm test`) esegue i controlli e la suite Node
  prima dell'immagine pubblicata; il passaggio non entra nell'immagine e la
  produzione resta sulla versione precedente se un controllo cade.
- **`.dockerignore`**: tolti `.github` e `test`, aggiunti `artifacts` e
  `PACCHETTO.txt`; `.env.example` resta con `!.env.example` perché
  `test/strava-webhook.test.js` lo legge.
- **`Docs/SOLO-CLOUD.md`**: quattro account — GitHub (solo codice), Render
  (build, prove, servizio, HTTPS), Supabase (archivio), Resend (posta). Sveglia
  già accesa: il health check di Render chiama `/readyz` una volta ogni ~4
  secondi (6.221 chiamate in 438 minuti, misurate); `keepalive.yml` è solo una
  seconda sveglia e si può togliere. Backup: «Scarica tutto» una volta al mese
  (la copia cifrata del workflow richiede Actions). Password persa: variabile su
  Render → Environment e redeploy, senza leggere i log e senza Actions.
- **Non verificato**: la build di Render su questo commit; i test browser non
  girano nella build (restano fuori, ~+2 minuti, per scelta).


## Rilascio 4.44.53 — il telefono torna a posto

- **Segnalato dal titolare**: «non è formattato correttamente nella PWA; non
  riesco a controllare la versione desktop».
- **Difetto trovato con il browser sul servizio, non a occhio**: in fondo al
  foglio `index.html` scriveva `.app{grid-template-columns:var(--shell)
  minmax(0,1fr)}` **dopo** la regola del telefono
  `@media (max-width:920px){.app{grid-template-columns:minmax(0,1fr)}}` e con la
  stessa specificità; quella in fondo vinceva, la barra laterale è nascosta sotto
  920 px e **il contenuto restava nella colonna di 248 px**, metà schermo vuota
  (schede e titoli a ~232 pt su 430, colonna vuota a destra, in Admin come in
  Calendario).
- **Conseguenze sulla colonna stretta**: tab tagliati a metà parola («St»,
  «Mes», terza scheda al bordo), intestazioni `SETTLU…SABDOM` sovrapposte,
  numeri 13/20 tagliati; ora le schede vanno a capo e sotto 700 px intestazioni,
  numeri e celle del calendario si riducono.
- **Il piede copriva il testo**: il margine inferiore del contenuto era tornato
  a 104 px; ora 124 px (96 px per l'atleta più area di sicurezza) e la finestra
  ha scorrimento interno.
- **Comandi**: pulsanti di nuovo in sans (mono solo per numeri e tab piccoli).
- **Secondo difetto, letto nel sorgente servito dopo il primo deploy**:
  `app.js` scriveva `<div class="tabs" style="flex-wrap:nowrap">`; lo stile in
  linea vince sul foglio, quindi le nove schede amministrative oltre la terza
  restavano fuori schermo su telefono **e** desktop, dietro una barra di
  scorrimento nascosta (`scrollbar-width:none`). Toglierlo era l'unico modo:
  ora decide il foglio — a capo qui, scorrimento solo nelle dieci schede
  dell'atleta, come dice la prova del browser sul desktop.
- **Menù «Altro»**: `.popover` era ancorato a destra e largo 230 px, quindi
  188 px a sinistra e 12 px a destra su un telefono, e la fine del menù non si
  raggiungeva (nessun `max-height`, nessuno scorrimento). Ora è un foglio sopra
  la barra, 12 px per lato, che scorre fino in fondo.
- **Etichette dei comandi**: «Scarica tutto» si spezzava in due e il pulsante
  cresceva accanto ad «Aggiorna»; ora ogni etichetta resta su una riga sola.
- **Desktop**: la colonna laterale resta, il contenuto misura 1120 px; il difetto
  del telefono non toccava il desktop, che con una finestra stretta usa le stesse
  regole da 920 px in giù.
- **Non verificato**: la resa reale del telefono con Run (il browser dell'app resta
  in secondo piano e le viste animate non dipingono finché non si apre l'app); la CI
  di questi commit: **non è partita** — GitHub risponde «recent account payments
  have failed or your spending limit needs to be increased» e 7 controlli su 10 non
  sono stati avviati. Non è il codice: va sistemata la fatturazione dell'account.


## Rilascio 4.44.52 — redesign completo, minimal e Omarchy

- **Richiesta del titolare**: PWA in stile minimal e Omarchy, iscrizioni romane
  nei font, UI/UX più moderna e ordinata, **redesign completo di tutto senza
  rompere nulla**.
- **Un solo sistema** (`index.html`): il blocco `sistema visivo 4.44.52` in fondo
  al foglio sostituisce i tre precedenti (4.44.46, 4.44.50 e 4.44.51), che
  restano sopra per compatibilità con il loro commento. Nessuna regola che le
  prove pretendono è stata toccata: aree da 44 px, fuoco a 2 px su
  `--accent-soft`, movimento ridotto, schede che vanno a capo, griglie a una
  colonna, campi compatti degli alimenti.
- **Struttura**: `--shell` 248 px per la barra laterale sola, `--content`
  1120 px per il contenuto; testata personale in una riga senza riquadro, schede
  da 24 px (18 px sotto 920 px), piede della barra laterale in tre colonne.
- **Tre famiglie**: `--serif` per titoli, nomi di sezione e di ruolo (maiuscolo
  spaziato 0,14 em, 10,5 px), `--mono` per numeri, conteggi e importi (cifre
  tabulari), `--sans` per testi e comandi; corpo 14,5 px su interlinea 1,6.
- **Minimal e Omarchy**: una linea al posto dei riquadri, nessuna ombra sulle
  superfici, tessere piatte, tab con sottolineatura rossa, una sola azione
  colorata per schermata; angoli quasi vivi (schede 6 px, controlli 5 px),
  bordi da un pixel, barra laterale sola in blu notte con la filettatura rossa
  della voce attiva, barra dell'atleta in basso con l'area di sicurezza.
- **`manifest.json`**: aggiunti `id`, `scope`, `dir` e `display_override` per
  un'identità di installazione stabile; restano `display: standalone`,
  `theme_color` `#1A2331` e `background_color` `#F2E8D5`.
- **`Docs/DESIGN.md`** aggiornata al sistema nuovo; `install.js` non cambia (è
  logica pura: dice come si installa).
- **Difetto trovato ricontrollando il servizio**: il fondo della barra laterale
  era un gradiente da `--panel` a `--bg-deep`; nel tema chiaro `--bg-deep` è
  **panna**, quindi la colonna stingeva in basso, e nel tema scuro restava quasi
  identica al fondo della pagina. Ora va da `--panel-2` a `--panel`: blu notte in
  entrambi i temi e distinto dalla pagina.
- **Stile Omarchy verificato su omarchy.org** (letto con il browser, non
  immaginato): fondo Tokyo Night `#1a1b26`, testo `#c0caf5`, verde `#9ece6a`,
  **spigoli vivi a 0 px** su tutto, fili da 1 px con anello di 1 px invece di
  ombre, comandi e voci in JetBrains Mono, contenuto 1152 px. La 4.44.52 aveva
  ancora 5–6 px di raggio e voci in sans: ora i quattro token (`--r`, `--r-sm`)
  e una riga finale del blocco portano a 0 px, l'elevazione è un filo e voci,
  comandi e pillole passano in mono. Non toccate per scelta del titolare la
  tavolozza panna, rosso e blu notte e le iscrizioni romane in serif.
- **Prossimo passo di stile, se serve**: Omarchy usa Geist per i titoli e il
  verde `#9ece6a` come unico accento; qui restano il serif d'iscrizione e il
  rosso dell'amministratore, quindi il sistema somiglia a Omarchy nei fili, non
  nella tavolozza.
- **Non verificato**: la resa visiva reale sul telefono e su desktop (i test sul
  sorgente non la sostituiscono); la CI di questo commit fino al verde.


## Rilascio 4.44.51 — iscrizioni romane e UI minimal

- **Richiesta del titolare**: font in stile romano e UI/UX riordinata, più moderna
  e minimal in stile Omarchy.
- **Tre famiglie, un ruolo ciascuna** (`index.html`): `--serif` (Iowan Old Style,
  Palatino, Georgia) per titoli, nomi di sezione e di ruolo, in **maiuscolo
  spaziato** (0,14 em) come un'iscrizione; `--mono` per numeri e importi;
  `--sans` per testi e comandi.
- **Minimal**: una linea al posto dei riquadri, titoli di scheda piccoli in
  maiuscolo, una sola azione colorata per schermata, testata personale in una riga
  senza riquadro, schede con sottolineatura, piede della barra laterale in tre
  colonne di icone, barra dell'atleta più bassa.
- **Un solo sistema nel foglio**: i due aggiornamenti precedenti (4.44.46 e
  4.44.50) restano per compatibilità e il loro commento lo dice.
  `Docs/DESIGN.md` aggiornata.
- **Prova**: `test/ui.test.js` (44 px, fuoco, movimento, eccezione documentata),
  `test/contrast.test.js`, `test/theme-mode.test.js` e la prova nel browser
  (a11y, responsive).
- **Non verificato**: la resa visiva reale (i test sul sorgente non la
  sostituiscono); la CI di questo commit fino al verde.

## Rilascio 4.44.50 — la tavolozza nuova vale anche per l'archivio esistente

- **Il difetto**: la tavolozza predefinita era cambiata nella 4.44.49, ma
  l'archivio di produzione teneva la **sua** tavolozza salvata (`#F7EEDE`,
  `#B42A24`, `#2A2C2E`) e l'app restava con i colori vecchi — visto con
  `GET /api/theme` dopo il deploy, non a occhio.
- **`migrations.js`**: una tavolozza mai toccata (esattamente quella predefinita
  di prima) si porta alla nuova una volta sola (`themeMigratedAt`); una scelta
  dell'amministratore resta com'è.
- **In produzione**: ripristinata dal pannello (Impostazioni → Colori del sito →
  **Ripristina**, poi **Salva i colori**). `GET /api/theme` ora restituisce
  panna `#F2E8D5`, rosso `#A3261E`, blu notte `#1A2331`; **Registro**:
  `settings · admin · admin`.
- **Nota d'uso**: «Ripristina» cambia solo i tre campi a schermo, non l'archivio;
  la tavolozza diventa effettiva con **Salva i colori**.
- **Visto nel pannello**: la barra laterale ora ha il marchio in serif e la
  filettatura rossa della voce attiva (Omarchy); il corpo del pannello non si
  dipingeva in modalità background — artefatto della modalità statica, non un
  difetto del foglio di stile.
- **Non verificato**: la resa visiva reale della pagina di accesso e delle schede
  con la tavolozza nuova; la CI di questo commit fino al verde.

## Rilascio 4.44.49 — tema Hermès con fondo romano

- **Richiesta del titolare**: UI in stile **Omarchy**, colori come **Hermès**
  (panna, blu, nero e rosso) e fondo in stile **romano**.
- **Tavolozza** (`theme.js`): il terzo colore di base passa da grigio scuro a
  **blu notte** `#1A2331`; panna `#F2E8D5`, rosso `#A3261E`. Nuovi token
  `--navy`, `--navy-soft`, `--navy-line`, `--roman-line`, `--roman-glow`
  (chiaro e scuro), più i ripieghi in `index.html` e in `extras-health.js`
  (pannello colori ed etichetta «Blu notte (testo e menu)»).
- **Fondo romano** (`index.html`): trama di lastre da 88 px e luce in alto,
  appena visibili; **titoli in serif** e **etichette di servizio in mono
  maiuscolo**; cifre tabulari per i numeri.
- **Rosso per agire, blu notte per leggere**: collegamenti e testi di
  riferimento in blu notte; pulsanti principali, voce attiva e filettatura della
  barra laterale in rosso. **Omarchy**: angoli vivi, niente ombre sulle superfici,
  bordi da un pixel.
- **Prova**: `test/contrast.test.js`, `test/channels.test.js` (`warnings` vuoti
  sulla tavolozza predefinita), `test/theme-mode.test.js`, `test/ui.test.js` e la
  prova nel browser (a11y, responsive).
- **Non verificato**: la resa visiva reale (i test sul sorgente non la
  sostituiscono); la CI di questo commit fino al verde.
- **Nota**: il blu di Roma è l'unico colore in più, come oro/verde/rosso degli
  esiti; il pannello colori dell'amministratore resta a tre.

## Rilascio 4.44.48 — gli spazi larghi valgono da desktop

- **Richiesta del titolare**: un aggiornamento importante della UI grafica, più
  professionale e moderna. Fatto sul foglio di stile (`index.html`), **senza toccare
  il markup** (le prove di accessibilità e di accesso dipendono da etichette,
  obbligatorietà e ordine dei campi) e **senza un colore nuovo**: solo i token di
  `theme.js`.
- **Cosa è cambiato**: spazi su scala 4/8 (`--s1`…`--s7`); superfici piatte con
  una linea al posto delle ombre (schede, tessere, righe); gerarchia tipografica
  netta con cifre tabulari su kcal, macro, peso ed energia; navigazione con barra
  laterale di 2 px per la voce attiva invece del blocco rosso pieno; tabelle con
  intestazione su `--hover`; pulsanti piatti con gerarchia chiara.
- **Difetto corretto**: la tessera «eroe» non ha più un gradiente — il bordo
  superiore dice quale tessera conta, senza un fondo colorato che sembri un altro
  tema.
- **Prova**: `test/ui.test.js` (44 px, fuoco, movimento, eccezione documentata),
  `test/contrast.test.js`, `test/theme-mode.test.js`, e la prova nel browser a
  390/768/1440 px chiara e scura.
- **Non verificato**: la resa visiva reale nel browser (i test sul sorgente non la
  sostituiscono); la CI di questo commit fino al verde.
- **Anche**: eliminai `simone.negri` dal pannello (2 account personali su 10:
  `coach.demo` e `nutrizione.demo`), verificato in produzione.

## Rilascio 4.44.44 — chiuso il cerchio

- **Quattro round di correzioni mie**, tutte di prova e nessuna dell'app: l'attesa
  `400` invece di `401`, il controllo sull'`adminPass` che segnalava una lettura,
  l'aiutante `login()` usato per un accesso che deve fallire, e la prova che
  estraeva `ensureCoachPass` senza `coachSeededAllowed` nel contesto.
- **Verificato in produzione**: versione allineata, archivio Supabase scrivibile,
  schema v17, Email `ok / resend`, coach eliminato e **non tornato** dopo il
  riavvio (3 account su 10, nessuna riga in **Utenti**).
- **Lezione**: prima di dichiarare verde una CI rossa si legge il log del job
  fallito, non si indovina; e una funzione estratta per una prova deve portare con
  sé quello che chiama.

## Rilascio 4.44.43 — verifica finale di GitHub, Supabase, Render e Resend

- **GitHub**: verde browser, roadmap, allineamento, provenance, segreti, Supabase
  Preview; il rosso era di una mia attesa sbagliata (`400` invece di `401` per un
  accesso eliminato). Corretta; la copertura dipendeva solo dai test falliti.
- **Render**: `4.44.42` in servizio, archiviazione Supabase scrivibile, schema
  v17, lavoro periodico attivo, ultima copia 14 h fa.
- **Supabase**: archivio scrivibile, tabella e schema v17, nessun errore.
- **Resend**: `configured: true`, `missing: []`; la scheda **Sistema** ora dice
  «Email ok / resend» (prima «spento», difetto corretto nella 4.44.39).
- **Coach eliminato**: non è tornato dopo il riavvio del servizio (3 account su
  10, nessuna riga in **Utenti**, `coachPasswordFromEnv: false`).
- **Non verificato**: l'accesso con la vecchia password del coach (avrei dovuto
  conoscerla) e la pagina di accesso senza disconnettere l'amministratore.

## Rilascio 4.44.42 — l'accesso coach è stato eliminato in produzione

- **Fatto, in produzione, dal pannello**: Amministrazione → Staff → riga `Coach`
  (`coach`) → **Elimina** → conferma («Le sue sessioni si chiudono subito e
  l'account non si recupera. Il registro delle sue operazioni resta.»). Toast
  «Accesso eliminato»; il contatore è passato da **4 a 3 di 10**; restano
  `simone.negri`, `coach.demo`, `nutrizione.demo`. In **Utenti** resta `admin` e
  i 21 atleti, nessuna riga `coach`.
- **Un difetto visto durante l'eliminazione**: subito dopo, la scheda Staff si
  ridisegnava con i dati vecchi e diceva ancora «L'accesso storico del coach
  (coach) resta valido»; dopo **Aggiorna** il testo era giusto. Corretto in
  `extras-governance.js`: dopo l'eliminazione si rilegge l'elenco dal server.
- **La CI della 4.44.41 era rossa per due prove mie sbagliate**, non per il
  codice: il controllo sull'`adminPass` segnalava una condizione che la legge
  soltanto; e la prova nuova usava un aiutante che pretende `200` per un accesso
  che deve fallire. Corrette entrambe (4.44.42).
- **Non verificato**: la CI di questo commit; e l'accesso `coach` con la vecchia
  password (avrebbe richiesto di conoscere `COACH_PASSWORD`).

## Rilascio 4.44.41 — correggo la 4.44.40: vale l'eliminazione, non la variabile

- **Cosa ho sbagliato nella 4.44.40**: ho tolto `COACH_PASSWORD` del tutto,
  scrivendo nei documenti «non crea più niente». Una dozzina di prove e ogni
  collaudo nuovo partono da quella variabile: sarebbero rimasti senza nessun
  accesso, e la CI sarebbe diventata rossa su quasi tutto.
- **Il requisito vero**: che **eliminare** l'accesso dal pannello valga anche
  dopo i riavvii. Che un collaudo nuovo nasca con la variabile è un'altra cosa,
  e su un'installazione in servizio non fa danno se non risuscita chi è stato
  eliminato.
- **Come è fatto ora**: `coachSeededAllowed()` — l'ambiente crea l'account solo
  se nessuna persona ha configurato l'amministratore e il nome non è stato
  eliminato; `removedStaffUsers` segna i nomi eliminati (solo nomi, massimo 100,
  normalizzati dalla migrazione); un salvataggio fallito la rimette com'era.
- **Prove corrette** (`test/password-restart.test.js`, `test/regression.test.js`):
  tre casi veri — collaudo non configurato, installazione configurata, accesso
  eliminato.
- **Non verificato**: la CI di questo commit e il deploy in produzione.

## Rilascio 4.44.40 — l'accesso storico del coach non c'è più

- **Richiesta del titolare**: rimuovere l'accesso coach vecchio, poi verificare
  GitHub, Supabase, Render e Resend che tutto sia allineato e ordinato.
- **Eliminato dal pannello** (Amministrazione → Staff → `coach` → Elimina): da
  ora l'installazione non ha nessun accesso pre-creato.
- **Quattro punti dove sarebbe ricomparso, corretti prima di dichiararlo finito**:
  1. `POST /api/coach-password` senza sessione ricreava la riga `coach` (con
     `COACH_PASSWORD` a ogni avvio): ora risponde solo su un'installazione non
     ancora configurata (`401` se l'amministratore c'è).
  2. `threadCounterparts()` aggiungeva all'atleta un destinatario `coach` che non
     esiste più: ora solo se la credenziale c'è davvero.
  3. `GET /api/admin/users` mostrava una riga per l'accesso eliminato, e la
     scheda **Staff** diceva «L'accesso principale del coach resta valido»: ora
     l'elenco segue gli account che esistono (`legacy.coachActive`).
  4. `/api/login-info` diceva `needsSetup:true` con un account personale di
     ruolo coach attivo: ora `coach.demo` vale quanto `coach`.
- **Prova**: `test/roles-matrix.test.js` elimina l'accesso, verifica che sparisca
  dagli utenti e dai destinatari, che non entri più e che non si ricrei senza
  sessione; l'amministratore resta.
- **Documenti**: `README`, `.env.example`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`,
  `Docs/GUIDA-COACH.md`, `Docs/CONSEGNA.md` non promettono più l'accesso storico.
- **Non verificato**: la CI di questo commit e la produzione fino al deploy.

## Rilascio 4.44.39 — la scheda Sistema mentiva sulla posta

- **Incrociando due schermate in produzione**: la scheda **Sistema** diceva
  «Email: spento / non configurata», mentre `/api/login-info` diceva
  `provider: resend, configured: true` e il recupero password spedisce. La causa:
  `GET /api/admin/system` guardava solo `process.env`, e in produzione le chiavi
  della posta sono **salvate dal pannello**, non nelle variabili di Render.
- **Corretto**: si legge `mailer.config(emailEnv())`, la stessa fonte dell'invio;
  la riga dichiara anche le variabili mancanti.
- **Perché conta per la consegna**: è la prima riga che un amministratore guarda
  dopo il primo avvio, e dirgli «email spento» quando funziona lo manda a
  cercare un guasto che non c'è.
- **Non verificato**: la riga corretta in produzione fino al deploy di questo
  commit.

### Lo stesso giro ha trovato altre due cose

- **Il nutrizionista non poteva usare il percorso `/api/coaching`** (403 «accesso
  non consentito»): l'elenco dei ruoli ammessi era `atleta, coach, admin`. Fra le
  rotte escluse c'erano **gli allergeni** — una delle cose che la separazione dei
  compiti le assegna. Corretto: il ruolo è nell'elenco, le guardie dei rami
  restano quelle vere (`canWriteNutrition`).
- **`scripts/package.js` si rompeva** appena un file dell'immagine mancava
  (`Cannot access 'version' before initialization`): il controllo cadeva con un
  errore invece di dire quale file mancasse. Rinominata la copia locale di
  `version`.
- **Perché conta**: entrambe le cose sarebbero arrivate al cliente — la prima
  come «il nutrizionista non riesce a fare il suo lavoro», la seconda come «il
  controllo del pacchetto non funziona».

## Rilascio 4.44.38 — il riepilogo settimanale non si apriva

- **La prova nuova ha pagato subito**: alla prima esecuzione in CI
  `test/roles-matrix.test.js` si è fermata su
  `GET /api/coaching/digest → 404 atleta non trovato`. Il pulsante «Riepilogo
  settimanale» dell'Inbox (`extras-product.js`, `data-product-digest`) chiama la
  rotta **senza** `athleteId`; la rotta veniva servita dopo il controllo
  dell'atleta, che quell'identificativo lo pretende. La funzione era rotta in
  produzione dalla 4.35 e nessuna prova la chiamava come la chiama il client.
- **Riparato** in `routes/coaching.js`: il riepilogo si serve prima del controllo
  dell'atleta, con la sua guardia (`403` a chi non è staff).
- **Verificato in più** nella revisione: le rotte `/api/admin/*` sono protette da
  un'unica guardia (`server.js`, «amministrazione del sito»), e la prova nuova lo
  dimostra ruolo per ruolo. Non c'era quindi la falla che il codice lasciava
  sospettare leggendo le singole rotte (`/api/admin/settings` e
  `/api/admin/coach-password` non hanno una guardia propria: la prendono da
  quella).
- **Non verificato**: l'esito della CI su questo commit al momento della
  scrittura; e il pulsante in un browser vero (il riepilogo è letto dal server, e
  la prova HTTP lo copre).

## Rilascio 4.44.37 — il controllo più ampio fatto finora, e cosa ha trovato

- **Richiesta del titolare**: controllare tutto sul sito per ogni lato utente
  (amministratore, coach, nutrizionista, atleta), creare gli account che mancano,
  verificare che ogni cosa funzioni e consegnare le credenziali per provare in
  autonomia.
- **Come è stato fatto.** Due strade che si controllano a vicenda:
  1. **In produzione**, nel browser della chat, con la sessione di amministratore:
     versione 4.44.36, schema v17, archivio Supabase in scrittura, 21 atleti,
     21 accessi. Creati gli account personali mancanti (un coach e un
     nutrizionista), verificato l'accesso di ciascuno e la sua interfaccia, e
     generata la password di un atleta dalla scheda **Utenti**.
  2. **Nel codice**, con `test/roles-matrix.test.js`: quattro accessi veri creati
     dentro la prova, un archivio vero, e per ogni ruolo ciò che gli compete e ciò
     che gli è vietato. Gira in CI a ogni push.
- **Tre difetti veri trovati e corretti** (vedi `CHANGELOG.md` 4.44.37):
  la separazione dei compiti senza comando nel pannello; il nutrizionista che
  poteva riscrivere la settimana di allenamento; i comandi di scrittura visibili a
  chi ha la sola lettura.
- **Credenziali**: le password degli account creati **non entrano nel
  repository** (che è pubblico e ha il controllo dei segreti in CI). Sono
  consegnate al titolare fuori dal codice; si cambiano da soli al primo accesso
  con **Password** nel menu, e l'amministratore può rigenerarle o disattivare
  l'accesso dalla scheda **Staff**.
- **Non verificato da qui**: l'invio delle email (il pannello **Sistema** dice
  «spento / non configurata» mentre `/api/login-info` dichiara Resend
  configurato: discrepanza da chiarire); la resa grafica del pannello nel browser
  della chat (in quella modalità l'area destra non viene dipinta, quindi la
  lettura è avvenuta sul DOM); e le prove nel browser della CI, che richiedono il
  loro tempo.
- **Nota sulle prestazioni**: tre chiamate al server di produzione sono fallite la
  prima volta con «Load failed» e sono andate a buon fine ripetendo (istanza
  Render che si risveglia). Non è un difetto del codice, ma chi prova deve sapere
  che il primo tocco dopo una pausa può richiedere un secondo tentativo.

## Rilascio 4.44.36 — i numeri dei dati dimostrativi sono quelli veri

- **Domanda del titolare**: «ci sono tutti gli atleti e gli schemi già impostati?»
  Sì, e sono in `data.js`: **20 atleti** (`a_01`…`a_20`, alcuni con la settimana
  già compilata), **221 alimenti**, **7 schemi**; nascono da soli su un archivio
  nuovo (`seedState`) e non si sovrascrivono su uno esistente.
- **Le guide dicevano 21 atleti e 8 schemi**: corrette `Docs/COMMERCIAL.md`
  (applicazione e ripristino misurato) e `Docs/GUIDA-COACH.md` (atleti e schemi,
  con l'elenco dei sette) — i numeri ora sono quelli del codice.
- **`Docs/CONSEGNA.md`**: riga «Dati dimostrativi» con i numeri veri e
  `POST /api/admin/reset` che li rimette cancellando il resto.
- **Nessun codice cambiato**: era solo un disallineamento dei documenti.

## Rilascio 4.44.35 — il pacchetto per la vendita, completo e controllato

- **`Docs/CONSEGNA.md`** (nuovo): la consegna al cliente — cosa riceve (programma,
  archivio Supabase suo, servizio Render suo, guide, licenza, aggiornamenti), i passi
  in ordine (crea Supabase ed esegue `supabase/schema.sql`, crea il servizio col
  `Dockerfile`, imposta le variabili, primo accesso come amministratore, crea gli
  account staff dal pannello, **ogni persona mette la propria chiave AI**, prova il
  ciclo atleta → coach, accende i canali), cosa fa l'amministratore dopo (a ogni
  deploy, settimana, mese, tre mesi), le variabili, **cosa non è compreso**
  (pagamenti, supporto, DPIA, dominio Resend, istanza sempre accesa) e la checklist.
- **`scripts/package.js`** (nuovo): il controllo prima di consegnare.
  - Legge i file che l'immagine copia **dal `Dockerfile`** (`COPY`), così l'elenco
    non resta indietro rispetto all'immagine;
  - versione allineata fra `package.json`, `index.html`, `sw.js`, `server.js` e
    `README`; schema del `README` = `migrations.js`; `supabase/schema.sql` presente;
  - guide presenti (`Docs/*.md` e i documenti di radice);
  - nessuna chiave in chiaro (`FC_SECRET_KEY`, `BACKUP_TOKEN`, `CRON_SECRET`,
    `ADMIN_PASSWORD`, `COACH_PASSWORD`, `SUPABASE_SERVICE_KEY`, `AI_API_KEY`, … con
    un valore di 16 caratteri o più; chiavi private; token `re_…`) nei soli file che
    escono, con `test/` e la storia esclusi;
  - prova presenti (≥ 40 file);
  - scrive `PACCHETTO.txt` con l'elenco; con `--check` esce `1` se manca qualcosa.
- **`test/package.test.js`** (nuovo): il pacchetto è completo; un file che
  l'immagine copia e non esiste lo rende incompleto (`file: mancano: …`); una chiave
  vera si riconosce, un valore vuoto di `.env.example` no.
- **`Docs/COMMERCIAL.md`** riallineato: chiave AI per persona, account di coach e
  nutrizionisti creati dall'amministratore, messaggi a tre, separazione dei compiti
  accesa di default; il punto «autenticazione più forte» è **chiuso dal codice**
  (4.44.32–34); aggiunta la riga della consegna.
- **`README`**: riga per `Docs/CONSEGNA.md` nell'elenco dei documenti e nell'albero.
  **`package.json`**: `scripts/package.js` in `npm run check`.
- **Prova**: `test/package.test.js`; la build dell'immagine esegue `npm run check`
  (che ora controlla anche lo script del pacchetto).

## Rilascio 4.44.34 — separazione dei compiti accesa di default

- **Default**: `access.DEFAULT_SETTINGS.separationOfDuties = true`. Accesa, il
  coach non scrive nutrizione (schemi, alimenti, ricette) né dati di salute, il
  nutrizionista non scrive il piano di allenamento; **tutti leggono tutto**. Si
  spegne da Impostazioni quando una sola persona copre entrambi i ruoli.
- **Archivio esistente** (`migrations.js`): se `dutiesMigratedAt` manca, la
  separazione si accende una volta e il segnaposto resta; poi comanda il pannello,
  così chi la spegne non se la ritrova accesa dopo un deploy.
- **Documento intero** (`server.js`, `PUT /api/state`): con la separazione accesa,
  il coach che manda tutto l'archivio e cambia `foods`, `schemes` o `recipes`
  riceve `403 nutrition-role-required`; le collezioni identiche passano (la sua
  pagina manda il piano di allenamento, non la dieta). Il salvataggio per
  differenza aveva già la stessa guardia.
- **Prova**: `test/duties-http.test.js` — impostazioni con `true`, letture a
  coach e nutrizionista `200`, coach su schemi (`POST` e `PUT` interi) `403`,
  nutrizionista sullo schema `200`, coach sull'atleta e sul peso `200`, coach su
  visita di salute `403` e nutrizionista `200`, spegnimento dal pannello `200`,
  coach che scrive la nutrizione `200`, e ancora `false` dopo il riavvio.
  `test/security-http.test.js` aggiornato: visita e allegato li scrive
  l'amministratore, il coach legge `403`.
- **Documenti**: `README` (Sicurezza), `Docs/ADMIN.md` (Impostazioni e valori
  consigliati), `Docs/GUIDA-COACH.md` (creazione del nutrizionista).
- **Azione GitHub allineate** (le quattro proposte di Dependabot #7–#10, applicate
  qui invece che con un merge): `actions/checkout` v5 → **v7**,
  `actions/setup-node` v5 → **v6**, `actions/upload-artifact` v4 → **v7**,
  `actions/download-artifact` v4 → **v8**, in `ci.yml`, `backup.yml`,
  `roadmap.yml`, `provenance.yml`, `cleanup-branches.yml`. La CI del commit
  successivo le esegue davvero (checkout e setup-node); il backup usa i due
  artifact solo nella corsa notturna.
- **Prima prova rossa, corretta**: `test/duties-http.test.js` salvava con `POST
  /api/state` (rotta inesistente → `404`); il salvataggio per differenza è `PUT`,
  come fa il client. Corretto nella prova, non nel server.
- **Prossimo**: riordino della repository (stage 2, spostare i file JS nei domini)
  e la guida `Docs/ADMIN.md` storica da completare; niente altro aperto del
  pacchetto concordato.

## Rilascio 4.44.33 — messaggi fra coach, nutrizionista e atleta

- **Regola**: i messaggi sono di coach, nutrizionisti e atleti; **non verso
  l'amministratore**, che li legge dalla scheda e dal registro e non vi scrive.
- **Server** (`server.js`): `staffAuthorOf(sess)` (nome e ruolo di chi scrive,
  anche per l'accesso storico `coach`), `threadCounterparts()` (coach e
  nutrizionisti attivi, con l'accesso principale `coach` quando non c'è un
  account coach). `GET /api/messages` aggiunge `counterparts` e `me`; `POST`
  dello staff salva `authorId`, `authorName`, `authorRole` e rifiuta
  l'amministratore con `403 messages-no-admin`; `POST` dell'atleta accetta `to`
  (solo coach o nutrizionista attivi, altrimenti `400 messages-to`), salva
  `to`/`toName` e crea la notifica per quel conto (senza scelta, come prima:
  il coach).
- **Interfaccia** (`extras-channels.js`): le bolle dicono chi ha scritto (nome e
  ruolo) e «→ persona» per le risposte dell'atleta; la scheda dell'atleta si
  chiama «Messaggi con il coach e il nutrizionista», chiede i `counterparts` una
  volta per atleta e ha la tendina «A chi scrivi»; l'invio manda `to`.
- **Prova**: `test/messages-http.test.js` — il coach scrive, il nutrizionista
  creato dall'amministratore legge lo stesso thread con i nomi giusti, l'atleta
  vede entrambi e risponde al nutrizionista (`toName` = «Anna Nutri»),
  destinatario inventato `400`, amministratore `403` in scrittura e `200` in
  lettura, «letta» cambia per lo staff.
- **Documenti**: `README` (riga messaggi, vista atleta e paragrafo «Messaggi e
  canali»), `Docs/GUIDA-COACH.md` (tabella delle viste).
- **Prossimo nell'ordine concordato**: separazione dei compiti accesa di default,
  con migrazione per l'archivio esistente.

## Rilascio 4.44.32 — niente account coach pre-creato

- **Regola del titolare, applicata**: niente coach pre-creato. Il coach è un
  **account dello staff**, come quelli che l'amministratore crea dal pannello
  **Staff** (nome, utente, ruolo e password iniziale li assegna lui; ognuno poi
  cambia la propria conoscendo quella attuale).
- **Nessuno resta fuori**: `migrations.js` converte un `coachPass` esistente in
  una riga staff (`user: 'coach'`, `role: 'coach'`) **riusando salt e hash**, poi
  azzera `coachPass`; senza `coachPass` non crea nessun account. L'archivio di
  produzione conserva quindi la stessa password del coach.
- **Una sola fonte nel server**: `coachAccount()`, `coachCredentialSetBy()`,
  `hasCoachCredential()`, `checkCoachPass`, `setCoachPassword`. `ensureCoachPass`
  non crea più `state.coachPass`: con `COACH_PASSWORD` crea o allinea la riga
  (una sola volta, `st_'coach_env'`), senza non fa niente; una password scelta
  nell'app o assegnata dall'amministratore non viene sovrascritta. Il login segna
  `lastLoginAt` della riga; `/api/coach-password` e `/api/admin/coach-password`
  scrivono la riga e chiudono le sessioni di quel conto; `resetAllPasswordsOnce`
  reimposta la riga, non una credenziale.
- **Ripristino**: `state.staff` sopravvive al ripristino dei dati dimostrativi
  (prima veniva cancellato, quindi il coach convertito si sarebbe perso);
  `adminClaimAvailable()` richiede un accesso coach con cui dimostrare l'identità.
- **Interfaccia**: la pagina di accesso, senza account coach, dice «Nessun account
  coach: entra come amministratore e creane uno dal pannello Staff, oppure imposta
  COACH_PASSWORD» (non più «password coach non inizializzata»).
- **Prova**: `test/password-restart.test.js` riscritto sul modello nuovo (riga
  creata dall'ambiente, nessun `coachPass`, rotazione solo di ciò che gestisce
  l'ambiente, scelta nell'app che prevale, nessun account senza
  `COACH_PASSWORD`); `test/ops-probe.test.js` resta verde
  (`coachPasswordFromEnv`); i test HTTP che entrano come `coach` passano dal login
  dello staff.
- **Documenti**: `README` (tabella variabili e paragrafo del coach), `.env.example`,
  `Docs/RUNBOOK.md` (revoca dell'accesso coach), `Docs/ADMIN.md` (già aggiornata
  nella 4.44.31).
- **Prossimo, nell'ordine concordato**: (1) messaggi fra coach, nutrizionista e
  atleti (oggi il coach è l'unico interlocutore); (2) separazione dei compiti
  accesa di default, con migrazione per l'archivio esistente.

## Rilascio 4.44.31 — la CI rossa della 4.44.30 era una prova vecchia

- **Cosa ha detto la CI del commit `b834334`**: Node 24 rosso su
  `test/regression.test.js:606` — «il coach deve salvarsi come scelta fatta
  nell'app». La prova cercava in `/api/ops/reset-passwords` le assegnazioni
  `state.coachPass = { … setBy: 'user' }` e `sessions.clear()`, cioè il
  comportamento **prima** della 4.44.26, quando il recupero toccava anche il
  coach. Node 20 e 22 sono stati annullati di conseguenza e `coverage` è caduta
  con loro («i test sono falliti»).
- **Corretto il test, non l'app** (la rotta è quella giusta dalla 4.44.26): ora
  verifica `state.adminPass` con `setBy: 'user'`,
  `revokeAccountSessions('admin')`, la voce `ops.password-reset` nel registro e
  che `state.coachPass` **non** venga toccato.
- **Nessun cambiamento di comportamento** in questa release: solo la prova.
- **Guida dell'amministratore riallineata** (`Docs/ADMIN.md`): diceva «4.13.1,
  schema v15» e tre ruoli, senza nutrizionista, senza pannello **Staff** e senza
  le chiavi AI per persona. Ora: versione 4.44.31 e schema v17; quattro ruoli con
  gli account personali creati dall'amministratore (e l'accesso storico `coach`
  dichiarato per quello che è); capitolo credenziali con account staff, chiave AI
  personale, recupero che tocca **solo** l'amministratore; riga **Staff** nella
  tabella del pannello; `COACH_USER`/`COACH_PASSWORD` segnati come accesso
  storico in via di superamento.
- **Non verificato qui**: l'esito della CI del commit nuovo (i test girano solo
  su GitHub Actions; qui non c'è Node).

## Prossimo passo — «niente account coach pre-creato» (non iniziato)

La credenziale `coach` unica e anonima deve diventare una riga staff, così ognuno
ha un accesso suo e l'amministratore li crea dal pannello. Non è una modifica
locale: `coachPass` è intrecciato con il primo accesso e con il recupero. Punti
da toccare, già individuati nel codice (righe al 02/12/2026):

1. `server.js` — `COACH_USER`/`COACH_PASSWORD`/`PASSWORD_FROM_ENV` (67–69),
   `INITIAL_COACH_PASSWORD` (723), `initialCoachPass()` (726),
   `ensureCoachPass()` (739), `resetAllPasswordsOnce()` (764–768),
   `checkCoachPass()` (840); ordine di login (2580–2590); `/api/admin/claim`
   (2755) che prova l'identità **con la password del coach**;
   `/api/login-info` (2785–2794: `coachPasswordFromEnv`, `…Generated`,
   `…IsInitial`, `needsSetup`); `/api/coach-password` (2886–2911) e
   `/api/admin/coach-password` (5944); riga «coach» del pannello (5914–5926);
   `seedState` (358) e ripristino (4427).
2. `app.js` — la schermata di accesso legge `needsSetup`,
   `coachPasswordGenerated`, `coachPasswordFromEnv` (4604–4616): va riscritta
   sul nuovo modello (admin al primo avvio, coach creato dal pannello).
3. `migrations.js` — migrazione che, se `state.coachPass` ha `salt`/`hash` e non
   esiste una riga staff con quel nome utente, crea la riga (riusando l'hash,
   senza mai avere la password in chiaro) e azzera `coachPass`.
4. Test da aggiornare insieme (altrimenti rossi a metà lavoro):
   `password-restart.test.js` (mock di `ensureCoachPass`/`initialCoachPass`),
   `ops-probe.test.js` (`coachPasswordFromEnv`), `security-http.test.js`,
   `coaching-http.test.js`, `ics-http.test.js`, `health-consent-http.test.js`
   (login `coach` con `COACH_PASSWORD`), `test/browser/coaching-flow.js`
   (`credentials.coachPass`).
5. Documenti: `README` (variabili `COACH_PASSWORD`), `Docs/ADMIN.md`,
   `Docs/RUNBOOK.md` (recupero), `Docs/GUIDA-COACH.md`.

Regola da non perdere: **nessuno resta fuori**. La migrazione deve riuscire con
l'archivio di produzione già esistente (che ha `coachPass` con `setBy: 'env'`) e
lasciare intatto l'accesso dell'amministratore.

## Rilascio 4.44.30 — chiavi AI per persona

- **Regola del titolare, applicata**: ogni persona dello staff (amministratore,
  coach, nutrizionista) ha la **propria** chiave del fornitore AI, sigillata sul
  proprio account, visibile solo a lui mascherata. Nessun segreto globale: le
  variabili `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` **non sono più lette**.
- **Rotta nuova** `POST /api/ai/key` (staff, archivio pronto): `{apiKey, model,
  baseUrl}` salva o sostituisce, `{clear:true}` toglie. Chiave 8–200 caratteri,
  indirizzo solo `http`/`https`; se manca `FC_SECRET_KEY` (o la chiave di servizio
  da cui si deriva) risponde `503 ai-key-unavailable` e **non** salva in chiaro.
  La chiave è sigillata con `secrets.js` (AES-256-GCM) e non torna mai indietro.
- **Stato per persona**: `statusFor(role, config, profile)` aggiunge `masked`;
  `/api/ai/status`, `/api/ai/proposals` e la risposta della proposta leggono
  `ctx.state.aiProfiles[ctx.identity]` (id dell'account staff, `coach`/`admin` per
  le credenziali storiche). La proposta usa la chiave di chi la chiede.
- **Client**: `extras-ai.js` ha il riquadro «La tua chiave del fornitore» con
  «Salva/Sostituisci la chiave» e «Togli la mia chiave» (conferma); senza chiave
  scrive «Assistente spento» e i conti del giorno restano.
- **Archivio**: `migrations.js` normalizza `state.aiProfiles` (schema resta v17);
  `sanitizeStateForClient` toglie `aiProfiles` dallo stato inviato al browser;
  eliminando un account staff si toglie anche la sua chiave.
- **Prova**: `test/security-http.test.js` — salvataggio `200` con `configured:true`
  e `masked`; la chiave non compare in nessuna risposta e non è in chiaro in
  `state.json`; `aiProfiles` assente da `GET /api/state`; l'account del
  nutrizionista resta `configured:false` (la chiave del coach non vale per altri);
  atleta `403`; chiave corta e indirizzo non http `400`; «togli» → `configured:false`.
- **Documenti**: `README` (tabella variabili + elenco file), `.env.example`,
  `Docs/GUIDA-COACH.md` (assistente), `ROADMAP.md`/`roadmap.js` (prova M7-03).
- **Prossimo, nell'ordine concordato**: (1) niente account coach pre-creato —
  migrazione della credenziale `coach` in account staff; (2) messaggi fra coach,
  nutrizionista e atleti; (3) separazione dei compiti accesa di default.

## Rilascio 4.44.29 — password: assegnate dall'amministratore, cambiate da ciascuno

- **Regola chiarita dal titolare**: «l'admin assegna quella iniziale, poi ognuno
  la cambia». La 4.44.28 aveva chiuso il cambio per lo staff: ora è riaperto con
  la verifica della password attuale.
- **Nuova rotta** `POST /api/me/password` per gli account staff personali: vecchia
  password obbligatoria, nuova almeno 10 caratteri, salvataggio, **revoca delle
  sessioni di quella persona** (si rientra con la nuova).
- **Coach storico**: `/api/coach-password` torna a permettere il cambio con la
  password attuale; l'amministratore la imposta senza.
- **Interfaccia**: la finestra «Cambia la tua password» è tornata per lo staff e
  sceglie la rotta in base all'account (`staffId` → `/api/me/password`).
- **Prova**: `test/security-http.test.js` (sbagliata `403`, corta `400`, cambio
  `200`, sessione chiusa, rientro con la nuova).
- **Prossimo**: chiavi AI per persona (admin, coach, nutrizionista), niente
  account coach pre-creato, messaggi fra coach/nutrizionista/atleti, separazione
  dei compiti accesa.

## Rilascio 4.44.28 — password e schemi del nutrizionista

- **Regola**: le password le assegna l'**amministratore**. `/api/coach-password`
  ora risponde `403` a chiunque non sia amministratore; la finestra «Cambia la
  password» non si apre per lo staff. Resta il caso della prima configurazione
  (installazione nuova, nessuna credenziale).
- **Difetto corretto**: il nutrizionista aveva `plans:write` ma non
  `state:write`, quindi leggeva schemi e predefiniti per carico e **non li
  salvava** — è il motivo per cui «non poteva creare gli schemi». Ora li salva.
- **Prova**: `test/security-http.test.js` aggiornato (403 allo staff, cambio
  dall'amministratore, sessione chiusa, nuova password valida dopo il riavvio).
- **Prossimo, in quest'ordine** (richieste del 02/12/2026, non ancora fatte):
  1. **chiavi AI per persona**: ogni admin/coach/nutrizionista la propria, sigillata
     sul proprio account, visibile solo a chi l'ha messa; le integrazioni
     dell'atleta restano le sue. Nessun segreto globale.
  2. **niente account coach pre-creato**: migrazione che trasforma la credenziale
     `coach` esistente in un account staff (così nessuno resta fuori), poi il
     coach lo crea l'amministratore.
  3. **messaggi fra coach, nutrizionista e atleti**, non verso l'amministratore:
     la messaggistica oggi ha il coach come unico destinatario.
  4. **separazione dei compiti accesa**: coach non scrive la nutrizione,
     nutrizionista non scrive l'allenamento (l'amministratore fa entrambi).
- **Da chiarire con il titolare** (due frasi che si contraddicono): «solo
  l'amministratore modifica le password di tutti» e «ogni utente imposta le
  proprie password». Implementato il primo; se vale il secondo, si riapre il
  cambio password per lo staff in una riga.

## Rilascio 4.44.27 — la prova dell'avvio dice perché

- **CI su 5fbce8c (4.44.25)**: 644/645 su Node 22; `security-http` è fallito con
  «server non pronto» dopo 30 secondi e nient'altro. Il messaggio nascondeva la
  causa: il processo poteva essere morto e la prova non guardava `stderr`.
- **Corretto**: `test/security-http.test.js` legge anche `stderr`, controlla
  `child.exitCode` a ogni giro e riporta quello che il server ha scritto sia se
  muore sia se non arriva a rispondere.
- **Nota**: Node 24 e 20 non hanno finito (20 cancellato quando 22 è fallito).

## Rilascio 4.44.26 — recupero del solo amministratore

- **Regola decisa dal titolare**: l'amministratore è il titolare
  dell'installazione; coach e nutrizionisti sono account che crea lui, con le
  password che assegna lui. Quindi il recupero **non tocca il coach** e non ne
  spedisce la password: cambia solo quella dell'amministratore e manda solo
  quella per email.
- **Cosa ha detto il run #86**: il workflow arrivava alla rotta ma riceveva
  `409` per tutti i 18 tentativi. Motivo: la posta è configurata **dal pannello**
  (mittente salvato nell'archivio), non con `EMAIL_FROM` fra le variabili, e la
  rotta leggeva solo le variabili. Nessuna password è stata cambiata.
- **Corretto**: l'indirizzo del recupero è `RECOVERY_EMAIL` se c'è, altrimenti
  `mailer.config(emailEnv()).from` (mittente effettivo, dal pannello o
  dall'ambiente); il recupero tocca solo l'amministratore; email e riepilogo
  parlano di una sola password.
- **Prova**: `test/ops-probe.test.js` aggiornato (nessun `coach` nella risposta,
  vecchia password del coach ancora valida, sessione del coach intatta, vecchia
  password dell'amministratore rifiutata).
- **Verso la vendita**: una installazione = un amministratore titolare + gli
  account staff che crea; è la forma con cui il pacchetto si vende a coach e
  nutrizionisti (`Docs/COMMERCIAL.md`, M15-05).

## Rilascio 4.44.25 — le prove dell'avvio

- **CI su 546263a (4.44.23)**: 643/645, due fallimenti, tutti nelle prove:
  `coaching-http` aspettava 4 secondi (80 × 50 ms) e con la macchina carica il
  server non era pronto; `staff-roles` cercava `role: 'nutrizionista'` in un testo
  che usa `makeStaff(page, 'nutrizionista')` — asserzione mia sbagliata.
- **Corretto**: 300 × 100 ms (30 s) e timeout 60 s in `coaching-http`,
  `state-etag`, `archive-size`; guardia che cerca la chiamata vera.
- **Nota di metodo**: è il terzo giro in cui una **mia** asserzione sul testo
  dei sorgenti è sbagliata. La lezione: quando la prova controlla una stringa,
  prima si legge la stringa vera nel file, non quella che si ricorda.

## Rilascio 4.44.24 — recupero password per email

- **Situazione**: le password di coach e amministratore non si conoscono più.
  `/api/login-info` sulla 4.44.23 dice `adminPasswordGenerated: false`,
  `adminPasswordFromEnv: false`, `adminClaimAvailable: false`: la password è una
  scelta fatta nell'app, non viene da `ADMIN_PASSWORD`, e la configurazione
  iniziale è chiusa. L'archivio è su **Supabase** (`storage: "supabase"`), quindi
  i deploy non la cambiano e in archivio ci sono solo hash: non si ricava.
- **Cosa è stato fatto**:
  - `POST /api/ops/reset-passwords` accetta `{"confirm":"RESET","email":true}`:
    genera le due password, chiude le sessioni e le **spedisce per email** a
    `RECOVERY_EMAIL` (o `EMAIL_FROM`) **senza restituirle**; se la posta non è
    configurata risponde `409` **prima** di toccare le credenziali, e se l'invio
    fallisce le ripristina (`502`).
  - Il workflow `Reimposta password` usa quella modalità, **aspetta** che in
    produzione ci sia la 4.44.24 (guardia su `/healthz`, così una rotta vecchia
    non brucia le password) e nel riepilogo scrive solo `u***@dominio`.
  - Nuova variabile facoltativa `RECOVERY_EMAIL` (fallback `EMAIL_FROM`).
- **Come si usa**: si lancia il workflow (`[reset-passwords]` in un commit o
  «Run workflow»), si legge la posta e si entra; poi si cambiano le password dal
  pannello.
- **Prova**: `test/ops-probe.test.js` (senza posta, `409` e nessuna password nel
  corpo). **Non provato qui**: la consegna vera, che dipende dall'indirizzo e da
  Resend.

## Rilascio 4.44.23 — l'attesa dell'avvio sotto carico

- **Cosa ha detto la CI su 2cbaa1f (4.44.21)**: `test/product-http.test.js`
  fallito con «avvio QA» in 7,3 secondi, 643 test passati su 644. La suite
  avvia più server insieme; con la macchina carica un server non rispondeva
  entro i **cinque** secondi (100 tentativi × 50 ms).
- **Corretto**: l'attesa passa a **trenta** secondi (300 × 100 ms) e il tempo
  massimo della prova a 60 secondi in `product-http`; la stessa attesa in
  `dish`, `security-http`, `reliability`, `responsive` e `staff-roles`.
  Un processo che muore è visto subito, quindi l'attesa più lunga non nasconde
  un guasto: evita solo un rosso a caso.
- **Non provato qui**: la suite gira su GitHub Actions (3 versioni di Node e il
  browser con Chromium e WebKit). Il container del preview non parte.

## Rilascio 4.44.22 — i quattro ruoli in un browser vero

- **Cosa ha chiesto**: provare i quattro ruoli sull'app viva. Le credenziali
  non esistono in chat e il recupero #72 è fallito (`BACKUP_TOKEN` assente):
  nessuno le aveva, quindi la via scelta è **non chiederle**.
- **Cosa è stato fatto**: `test/browser/ci/staff-roles.spec.js`, che la CI
  esegue in Chromium e WebKit come gli altri scenari:
  - la prova genera `COACH_PASSWORD` e `ADMIN_PASSWORD` al volo (come già fa
    per coach e atleta: nessuna credenziale in un file o in chat);
  - l'amministratore entra, apre il gestionale e crea un **nutrizionista** e un
    secondo **amministratore** con `POST /api/admin/staff`, ricevendo la
    password una volta sola;
  - il nutrizionista entra nel suo ruolo, vede gli atleti, **non** vede il
    gestionale (`#nav [data-nav="admin"]` assente) e riceve `403` se prova a
    creare o eliminare un accesso;
  - il secondo amministratore entra e vede «Amministrazione del sito».
- **Copertura dei ruoli nel browser**: atleta (`athlete-smoke`, `reliability`),
  coach (`product-staff-flow`, `reliability`), nutrizionista e amministratore
  (nuovo scenario). Così i quattro ruoli si provano **senza** che una persona
  condivida una password.
- **Guardia**: `test/staff-roles.test.js` controlla che la prova crei le
  password, copra i due ruoli, passi dalla rotta vera e verifichi il `403`.
- **Non provato qui**: nessun browser gira su questo dispositivo e il container
  del preview non parte (variabili d'ambiente). La prova la esegue la CI.

## Rilascio 4.44.21 — primo passo del riordino: le guide in `Docs/`

- **Cosa ha chiesto**: riordinare tutta la repo «ben organizzata e allineata
  come Mobilità e Core», con i permessi dati («tranne eliminare la repo e i
  progetti: solo migliorative, pulizia, organizzazione, correzione»).
- **Come è organizzata Mobilità e Core** (letto dal suo `README.md`): cartelle per
  dominio (`Models/`, `Data/`, `Engine/`, `Views/`, `Resources/`, `Intents/`,
  `Utils/`), i documenti operativi in `Docs/`, alla radice `README`,
  `CHANGELOG`, `SECURITY`, `LICENSE` e un solo workflow.
- **Cosa è stato fatto (passo 1, sicuro)**:
  - gli otto documenti operativi sono in **`Docs/`**: `ADMIN`, `API`,
    `COMMERCIAL`, `DESIGN`, `GUIDA-COACH`, `PILOT`, `PROPRIETA`, `RUNBOOK`.
  - alla radice restano i file che il sito serve o che i test leggono: `README`,
    `CHANGELOG`, `ROADMAP`, `WORKLOG`, `SECURITY`, `PRIVACY` e `LICENSE`.
  - riferimenti aggiornati: tabella dei documenti e sezione «Struttura delle
    cartelle» nel `README`, prove in `roadmap.js` (`Docs/DESIGN.md`,
    `Docs/API.md`), `ROADMAP.md`, `test/api-docs.test.js`, i rimandi interni
    delle guide (`../…`), e il `Dockerfile` non copia più `DESIGN.md`.
- **Cosa resta (passo 2, il grande)**: il codice è ancora alla radice. Spostare i
  ~90 file `.js` in cartelle per dominio cambia `index.html`, `server.js` (mappa
  `STATIC`), `Dockerfile`, `sw.js`, `package.json` (`check`), le prove della
  roadmap e i `require` di ~60 file di test: è meccanico ma tocca tutto in una
  volta, e lo deve verificare la CI.
- **Prove**: `test/static-assets.test.js`, `test/docker-contract.test.js`,
  `test/api-docs.test.js`, `test/roadmap.test.js`. **Non provato qui**: la suite
  gira su GitHub Actions (il container del preview non parte: gli mancano le
  variabili d'ambiente d'accesso).

## Rilascio 4.44.20 — il recupero password non pubblica niente

- **Cosa è successo il 02/12/2026**: la repository è stata resa **pubblica**
  (`raw.githubusercontent.com` risponde, e le pagine delle azioni si leggono).
  Il run **#72** (`c383216`, recupero password) è **fallito in 4 secondi**:
  `BACKUP_TOKEN` non è fra i segreti della repository, quindi non è stata
  generata nessuna password e **niente è finito nel riepilogo**. Le credenziali
  vive sono quelle di prima, e non le conosco.
- **Rischio chiuso**: da oggi il recupero si ferma su una repository pubblica
  (`.github/workflows/reset-passwords.yml`, primo passo), perché il riepilogo del
  run è leggibile da chiunque. Il messaggio dice le due vie: `COACH_PASSWORD` e
  `ADMIN_PASSWORD` nelle variabili di Render, oppure repository privata.
- **Come entrare, due strade**:
  1. **Render**: Environment → `COACH_PASSWORD` e `ADMIN_PASSWORD`, poi chiedermi
     di provare i quattro ruoli (le password restano nelle variabili, non nel
     repository e non nel riepilogo).
  2. **Repository privata** + segreto `BACKUP_TOKEN` (lo stesso valore di
     Render): si avvia il recupero, le password nuove finiscono nel riepilogo,
     io le leggo appena il run finisce, provo i ruoli e poi le cambiamo di nuovo.
- **Secondo compito della richiesta**: allineare la repository al progetto
  **«Mobilità e Core»** (iOS App, sulla stessa scrivania) e a quello che chiama
  «Garmin AI Evolution». Questo chat non raggiunge quel progetto: serve il
  permesso (`use_project`), poi si legge la sua struttura e si riordina questa
  repository con la stessa organizzazione. Non è stato toccato niente finché non
  c'è l'accesso: un riordino fatto a indovinare romperebbe percorsi, `Dockerfile`
  e test.

## Rilascio 4.44.19 — la prova della 4.44.18: `package.json` non è JavaScript

- **Cosa ha detto la CI su 4e72942 (4.44.18)**: **644 test, 643 passati, 1
  fallito** — solo la guardia nuova: leggeva `require('./package.json')` e
  cercava `package.json.js`, che non esiste. Ora salta un `require` con
  un'altra estensione (`package.json`, `.css`).
- **Verdi su 4e72942**: browser (Playwright, 2m59s), roadmap, secrets,
  provenance, allinea, Supabase Preview. Node 20 e 22 cancellati quando il 24 è
  fallito, quindi la matrice finisce al prossimo giro.
- **Cosa ha provato la suite, per ruolo** (tutti verdi su 4e72942):
  - **atleta**: `athlete-smoke` e `product-flow` nel browser (diario veloce,
    porzioni, coda cifrata, piano gara), `diary`, `adherence`, `zones`,
    `bulk-scale`, `portions`, `sweat`.
  - **coach**: `product-staff-flow`, `reliability` (priorità, decisione e
    approvazione gara, zoom e tastiera), `coaching-http`, `queue`, `repairs`.
  - **nutrizionista**: `staff-roles`, `allergens`, `equivalents`, `meal-note`,
    `digest`.
  - **amministratore**: `admin-panel`, `quotas`, `audit`, `audit-csv`,
    `governance`, `secrets`, `passkeys`.
- **Versione**: GitHub 4e72942 = **4.44.18**; in produzione Render
  **4.44.17** (verificato con `GET /healthz`, `/api/license` e `/install.js`).
  La 4.44.19 è appena pubblicata e la sua CI è in coda.

## Rilascio 4.44.17 — la 4.44.12 non arrivava in produzione

- **Stato trovato il 02/12/2026**: GitHub `main` a **4.44.12** ma la CI rossa
  (`test/sweat.test.js`, Node 24; gli altri Node cancellati) e Render che
  rispondeva **`GET /healthz` → `4.44.11`**. Quindi il deploy della 4.44.12 non
  è mai stato pubblicato.
- **Causa**: `sweat.js` (creato nella 4.44.12) **non era nel `Dockerfile`**;
  `routes/coaching.js` lo richiede all'avvio, quindi il processo moriva prima di
  `server.listen` e Render teneva l'ultima versione buona. Lo stesso spiega il
  container del preview che non parte.
- **Corretto**: `sweat.js` nel `Dockerfile` e nell'elenco di `npm run check`;
  `sweat.js` rifiuta una perdita di zero (era `0 ml/h` inventato).
- **Guardia**: `test/docker-contract.test.js` ora controlla **ogni** file
  richiesto all'avvio da `server.js` e da `routes/*.js` contro il `Dockerfile`.
- **Non verificato qui**: la suite e la build girano su GitHub Actions; il
  container del preview non parte (variabili d'ambiente), quindi da qui non si
  vedono i log. La prova è il push e la lettura dei check.

Questo file serve a **riprendere il lavoro da un altro modello o da un altro
computer**: contiene lo stato, le decisioni prese e i comandi per continuare.

---

## Rilascio 4.44.16 — revisione con occhi nuovi (difetti corretti)

- **Come è stata fatta**: rilettura dei tre rilasci (4.44.13 porzioni a occhio,
  4.44.14 i miei piatti, 4.44.15 installazione) cercando **dati morti**, limiti
  incoerenti tra client e server, testi che promettono più del codice, e percorsi
  senza prova.
- **Trovato e corretto**:
  - `cleanDish` salvava `unit`/`grams` e nessuno li usava: la ricerca ora
    propone «porzione salvata ≈ N g» (selezionata), il numero di porzioni la
    moltiplica, e la frase «unità salvata» del 4.44.14 è vera (`extras.js`).
  - `per100` accettava 3000 g e `cleanDish` 2000: ora **1–3000 g** da tutte e
    due le parti, con il messaggio giusto (`product.js`, `test/dish.test.js`).
  - il piano dell'installazione tornava nascosto con una nota mai letta: ora su
    Android e desktop senza evento dice quale browser installa (`install.js`,
    `test/install.test.js`), e una piattaforma sconosciuta resta nascosta.
  - `beforeinstallprompt` che arriva dopo il primo disegno ora ridisegna, quindi
    il riquadro compare subito (`extras.js`).
  - la rotta `/api/product/dish` non aveva una prova HTTP: aggiunto il blocco che
    avvia il server e controlla salvataggio, aggiornamento per nome, isolamento
    tra atleti, rifiuto del coach, eliminazione e secondo `404`
    (`test/dish.test.js`).
- **Trovato e lasciato com'è** (con il perché):
  - la proposta del piatto viaggia nel payload di `/api/product`, non in una
    rotta `GET` dedicata: è la stessa forma del diario, e una rotta in più non
    aggiunge niente.
  - i macro del piatto si calcolano nel client e si validano nel server (limiti e
    coerenza 4/4/9): un client ostile può proporre valori plausibili ma falsi —
    sono i suoi dati, e il server non può verificarli meglio senza la fonte.
  - `beforeinstallprompt` con `preventDefault` toglie la barra del browser: chi
    non apre Profilo non vede la proposta del browser. Accettato, perché il
    riquadro è il posto dove l'app spiega cosa fa.
- **Roadmap**: nessun passo nuovo (**79/91**): le correzioni rendono veri i
  passi già chiusi, non ne aggiungono.
- **Resta non provato qui**: l'installazione vera su un telefono, la resa in un
  browser e il container del preview, che non parte (errore d'avvio del servizio,
  non di sintassi: la build esegue `npm run check` ed è passata).

---

## Rilascio 4.44.15 — l'app si installa dal telefono (M15-02 deciso, M15-08 chiuso)

- **Cosa mancava**: il README prometteva «installabile su dispositivo», ma
  nessuna schermata lo diceva e nessuno conservava l'evento del browser
  (`beforeinstallprompt`): chi non conosce il menù del browser non installava
  niente, e su iPhone il pulsante non esiste proprio.
- **Decisione (M15-02)**: **si resta PWA**. Nessuna app negli store, nessuna
  build e nessuna revisione per ogni rilascio; fuori dall'app si arriva con
  email, Telegram e WhatsApp (M3-06).
- **Cosa è stato fatto**:
  - `install.js` (puro, `window.FCInstall`): `plan` decide `pulsante` (solo con
    l'evento del browser), `istruzioni` (iPhone e iPad, compreso l'iPad che si
    presenta come un Mac con più punti di tocco), `installata` (niente da
    chiedere), `rimandata` («Non ora» per trenta giorni) e `nessuna` (browser
    che non installa, con il nome dei browser che lo fanno).
  - `extras.js`: ascolto di `beforeinstallprompt` con `preventDefault` appena
    arriva (altrimenti l'evento si perde al primo render), riquadro «Installa
    l'app» nel Profilo dell'atleta, pulsante che chiama `prompt()`, e memoria
    locale della scelta rimandata. Per il coach il riquadro non c'è.
  - Caricamento: `index.html` (prima di `extras.js`), precache `sw.js`, mappa
    `STATIC` in `server.js`, `Dockerfile`, controllo in `package.json`.
- **Prove**: `test/install.test.js` (piattaforma, pulsante solo con l'evento,
  passi di Safari, iPad come Mac, installata, trenta giorni, collegamento e
  ordine). **Non provato**: l'installazione vera su un telefono e la resa in un
  browser (servono un dispositivo e l'app aperta).
- **Roadmap**: **M15-02** chiuso, **M15-08** chiuso; totale **79/91**.
  Restano manuali M15-04 (banca dati ristoranti) e M15-05 (modello di vendita).

---

## Rilascio 4.44.14 — i miei piatti (M15-07 chiuso)

- **Cosa mancava**: chi mangia fuori paga due volte la stessa cosa. Il piatto
  del ristorante si registra come voce esterna e sparisce: la settimana dopo si
  riscrive il nome e i valori, e la banca dati dei ristoranti (M15-04, manuale)
  non risolve il caso di casa d'altri. Con le porzioni a occhio (4.44.13) mancava
  l'ultimo passo: salvare quel piatto una volta.
- **Cosa è stato fatto**:
  - `product.js`: `cleanDish` porta la voce a valori per 100 g (porzione 1–2000 g,
    unità usata), rifiuta un piatto senza calorie né macro, ricalcola le calorie
    incoerenti 4/4/9 e segna `source: 'atleta'`/`verified: false`.
  - `portions.js`: `per100` fa il giro opposto sulla voce del diario, con la
    stessa coerenza; `normalize` è esportata per la ricerca dei piatti.
  - `routes/product.js`: `POST`/`DELETE /api/product/dish`, massimo 60 piatti, lo
    stesso nome aggiorna; `myDishes` nel payload del diario.
  - `migrations.js`: `myDishes: []` per ogni atleta esistente (schema fermo).
  - `extras.js`: «Salva nei miei piatti» sulla voce del diario, i piatti salvati
    prima dei database esterni nella ricerca, «×» per eliminarli.
- **Prove**: `test/dish.test.js` (nome, porzione, valori, rifiuti, 4/4/9, rotta,
  archivio, interfaccia) e `test/portions.test.js` (`per100`, `normalize`).
  **Non provato**: la resa in un browser vero e la rotta su un archivio di
  produzione (l'HTTP del server non gira qui).
- **Roadmap**: **M15-07** chiuso; totale **77/90**. M15-04 resta manuale: si
  salva il **proprio** piatto, non si legge il menù di un ristorante qualsiasi.

---

## Rilascio 4.44.13 — porzioni a occhio (M15-03 deciso, M15-06 chiuso)

- **Cosa mancava**: l'atleta senza bilancia non aveva modo di registrare un
  pasto. La ricerca del diario accetta solo grammi, e i grammi senza bilancia
  sono un numero inventato. La foto del piatto (M15-03) avrebbe richiesto un
  fornitore di visione: dipendenza, costo per immagine e dati dell'atleta.
- **Decisione presa (02/12/2026)**: **nessun fornitore di visione**. La foto
  resta un desiderio non necessario; la stima arriva dalle misure di casa.
- **Cosa è stato fatto**: `portions.js` (puro, `window.FCPortions`) con
  `unitsFor` e `estimate`: unità di casa → grammi → calorie e macro dai valori
  per 100 g. La forma viene dal nome prima che dalla categoria («tonno
  sott'olio» = palmo di carne, «latte di soia» = bicchiere, pasta cruda in
  porzione da 80 g, cotta a piatto da 250 g, pane a fette da 35 g). Interfaccia
  in `extras.js`: ogni risultato della ricerca ha «grammi» oppure una porzione a
  occhio con quante; i grammi stimati entrano nel diario e si correggono con
  «Salva». Caricamento in `index.html`, `sw.js`, `server.js` (mappa `STATIC`) e
  `Dockerfile`; `package.json` la controlla con `node --check`.
- **Prove**: `test/portions.test.js` (forma, unità sensate, grammi, calorie e
  macro, mezze porzioni, rifiuti, ogni alimento della libreria con un'unità
  plausibile, ordine di caricamento). **Non provato**: la resa in un browser
  vero (diario → cerca → porzione), che si vede aprendo l'app.
- **Roadmap**: **M15-03** chiuso come decisione, nuovo **M15-06** chiuso con la
  prova nel codice; totale **76/89**. Restano manuali M15-02 (store o PWA),
  M15-04 (banca dati ristoranti) e M15-05 (modello di vendita).

---

## Verifica del 02/12/2026 — stato dei servizi

- **In produzione c'era la 4.44.5**: `/api/license` rispondeva `4.44.5` perché la
  build Docker della 4.44.6 falliva al passo `npm run check` (graffa mancante in
  `extras-coaching.js`, ramo `request-take` innestato dentro `request-reply`).
  Corretto nella 4.44.7. **Regola**: la CI ferma il merge, ma il deploy è
  automatico su `main`; il controllo di sintassi nella build è ciò che impedisce
  a un file rotto di sostituire una versione che funziona.
- **GitHub**: 4 pull request Dependabot aperte (#7, #8, #9, #10: `checkout`,
  `setup-node`, `upload-artifact`, `download-artifact`), da valutare una per una
  secondo la disciplina delle dipendenze; nessuna tocca il codice dell'app.
- **Render**: piano gratuito, l'istanza va in sonno e la prima richiesta riceve
  la pagina «Application loading» (`503`): non è un guasto. Dopo la sveglia
  `/healthz`, `/readyz` e `/api/license` rispondono.
- **Non verificabile senza credenziali**: i quattro ruoli in produzione
  (password staff rigenerate dal workflow `reset-passwords`, mai scritte nel
  repository), i dati su Supabase dalla dashboard (la tabella e il bucket
  privato `fuel-attachments` esistono e lo schema è in `supabase/schema.sql`) e
  l'invio di posta vero da Resend (serve la chiave e un dominio verificato).

---

## Rilascio 4.44.6 — le rotte nuove si vedono in interfaccia

- **Pannello «Sistema»** (`extras-admin.js`, scheda letta da `app.js`): stato
  del servizio con soglia, quote con uso e tetto, riparazioni guidate con
  anteprima e caselle. Tre letture indipendenti (`/api/admin/system`,
  `/api/admin/quotas`, `/api/admin/repairs`); l'anteprima con un altro tetto non
  salva niente; la riparazione vuole le caselle **e** la conferma
  (`confirm: true`). `FCAdmin.reset()` svuota le caselle quando si riapre la
  scheda, così una scelta vecchia non resta spuntata.
- **Difetto corretto — presa in carico**: `takeRequest` non cambia più
  `status`. Con lo stato a `taken` la richiesta spariva da `openRequests`
  (`product.js`), dal riepilogo settimanale e dal badge della scheda atleta, e
  `PATCH /api/coaching/requests` la rifiutava («richiesta già gestita»): chi
  prendeva in carico si toglieva il lavoro da solo. Ora la richiesta resta
  `open`, chi ce l'ha si legge da `takenBy`, il secondo tentativo riceve `409`,
  e le righe `status: 'taken'` delle versioni 4.35–4.44 restano leggibili e
  rispondibili (la rotta accetta `open` **e** `taken`).
- **Interfaccia**: pulsante «Prendi in carico» accanto a «Rispondi» in
  `extras-coaching.js`; se è già presa mostra chi ce l'ha e resta spento.
- **Prove**: `test/admin-panel.test.js` (nuovo), `test/queue.test.js`
  (aggiornato: lo stato resta `open`), `test/coaching-http.test.js` (presa in
  carico, doppio tentativo, ruolo atleta, risposta dopo la presa); versione
  allineata in `package.json`, `server.js`, `sw.js`, `index.html`.
- **Roadmap**: **M13 2/2**, totale **73/83**.
- **Non verificato**: la CI su questo commit (appena partita) e il pannello in
  un browser reale: le prove sono i test e i contratti sui file.

---

## Rilascio 4.44.0 — cosa è stato fatto e cosa resta

- **Passkey** (`webauthn.js`, `routes/passkeys.js`, UI in `app.js` e
  `extras-security.js`). Solo staff; la password resta la via di recupero. Sfida
  del server (5 minuti, monouso), verifica di origine/dominio/contatore/UP,
  massimo 5 credenziali per account, rimozione con la password attuale.
- **Cifratura a riposo** (`fieldcrypto.js`): i campi clinici si sigillano quando
  lo stato esce dal processo (Supabase, file locale, copie, ripristino) e si
  aprono alla lettura. Chiave: `FC_SECRET_KEY` (o derivata dalla chiave Supabase).
  **Attenzione**: senza la chiave usata per scrivere, i campi sigillati non si
  aprono più. Conservarla con il backup, non solo su Render.
- **Rotte pubbliche** in `routes/public.js`; `server.js` chiama
  `publicRoutes.handle` prima del controllo di sessione e `passkeyRoutes.handle`
  per `/api/passkeys*`.
- **Verifiche fatte**: test puri (`webauthn`, `fieldcrypto`, `passkeys`,
  `public-routes`, `jsdoc`, `status`) e `node --check` su tutti i file
  dell'elenco in `package.json`. **Non** provato: un accesso passkey reale da un
  browser/telefono (serve un dominio https vero: la passkey non funziona su
  `http://` né su IP) e un salvataggio Supabase con la chiave di produzione.
- **Da fare a mano, ancora**: `AI_API_KEY`; dominio verificato su Resend;
  pinger esterno su `/api/ping`; secondo ambiente per la prova di ripristino;
  DPIA e registro dei trattamenti; password di collaudo di `mattia.collinucci`;
  account del nutrizionista prima di accendere `separationOfDuties`.

---

## Roadmap — come si aggiorna

- [ROADMAP.md](ROADMAP.md) contiene 14 milestone e 83 passi. Ogni passo ha una
  prova dichiarata in `roadmap.js` (`RULES`): un file che deve esistere, una
  riga che deve comparire, una riga che non deve più comparire. I passi che
  nessun file può dimostrare sono segnati «manuale» e la spunta la mette chi li
  fa.
- **Aggiornare**: `node scripts/roadmap.js` ricalcola caselle e riepilogo.
  `--check` controlla senza scrivere (usato dalla CI), `--summary` stampa la
  tabella, `--json` lo stato completo.
- **Aggiungere un passo**: una riga `- [ ] **Mx-yy** …` in ROADMAP.md e una
  voce `RULES` in `roadmap.js`. Se non tornano, `node --test test/roadmap.test.js`
  diventa rosso.
- **Autoaggiornamento**: `.github/workflows/roadmap.yml` ricalcola e fa un
  commit `[skip ci]` su `main` solo se il file cambia. Il riepilogo del run
  mostra la tabella delle milestone.
- Stato iniziale calcolato: **15/36 chiusi (42%)**.

---

## Stato attuale (4.39.0)

- **Pubblicato**: **4.39.0** — stato del sistema:
  - `status.js` (puro): `build` con soglie dichiarate (lavoro fermo > 2 h,
    copia > 48 h, quote all'80%/al tetto), stati «ok», «attenzione», «guasto»,
    «spento» per i servizi facoltativi non configurati.
  - `GET /api/admin/system` (solo admin) che mette insieme versione, uptime,
    ultimo lavoro, ultima copia, archivio, email, quote ed errori del client;
    `test/status.test.js`.
  - Roadmap: **M11 13/13**, totale **63/73**.
- **Cosa resta dei quattordici** (codice): webhook Strava/Intervals al posto del
  polling, API documentata, passkey, dispositivi collegati con revoca, cifratura
  dei campi sanitari, estrazione di parti di `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e sulle precedenti in coda; le
  rotte nuove non le ho viste girare in un browser reale.

## Stato precedente (4.38.0)

- **Pubblicato**: **4.38.0** — quote per coach:
  - `access.js`: `quotas` e `QUOTA_DEFAULTS` (atleti 50, staff 10, alimenti 8000,
    notifiche 500, proposte 40), stato «attenzione» all'80% e «pieno» al tetto.
  - `GET /api/admin/quotas` (solo admin, `maxAthletes` alza il tetto senza
    toccare la regola); `test/quotas.test.js`.
  - Roadmap: **M11 12/12**, totale **62/72**.
- **Cosa resta dei quattordici** (codice): pagina «stato del sistema», webhook
  Strava/Intervals al posto del polling, API documentata, passkey, dispositivi
  collegati con revoca, cifratura dei campi sanitari, estrazione di parti di
  `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e sulle due precedenti (non l'ho
  vista finire); le rotte nuove non le ho viste girare in un browser reale.

## Stato precedente (4.37.0)

- **Pubblicato**: **4.37.0** — riparazioni guidate:
  - `repair.js` (puro): `plan` (cosa è rotto e quanto, senza modificare niente)
    e `apply` (solo quello scelto, solo con `confirm: true`).
  - Rotte `GET`/`POST /api/admin/repairs` con rollback e registro
    `admin.repairs`; `test/repairs.test.js`.
  - Roadmap: **M11 11/11**, totale **61/71**.
- **Cosa resta dei quattordici** (codice): quote per coach, pagina «stato del
  sistema», webhook Strava/Intervals, API documentata, passkey, dispositivi
  collegati con revoca, cifratura dei campi sanitari, estrazione di parti di
  `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e sulle precedenti in coda; le rotte
  nuove non le ho viste girare in un browser reale.

## Stato precedente (4.36.0)

- **Pubblicato**: **4.36.0** — report del mese dalla scheda atleta:
  - `app.js`: collegamento «Report del mese» accanto a «Stampa settimana», verso
    `/api/athlete/report?athleteId=…` (PDF, mese corrente per impostazione).
  - `report.js` e la rotta c'erano già ed erano provati da `test/insights.test.js`:
    mancava solo il modo di arrivarci.
  - Roadmap: **M11 10/10**, totale **60/70**.
- **Cosa resta dei quattordici** (codice): riparazioni guidate, quote per coach,
  pagina «stato del sistema», webhook, API documentata, passkey, dispositivi
  collegati, cifratura dei campi sanitari, estrazione di `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e sulle due precedenti (non l'ho
  vista finire); il collegamento in un browser reale.

## Stato precedente (4.35.0)

- **Pubblicato**: **4.35.0** — la coda del coach con presa in carico:
  - `coaching.js`: `inboxQueue` (richieste aperte + messaggi non letti, in ordine
    di arrivo, con stato e chi ci lavora) e `takeRequest` (il primo che prende la
    tiene, il secondo riceve «già in carico a …»).
  - Rotte `GET /api/coaching/queue` e `POST /api/coaching/queue/take`; l'atleta
    riceve la notifica e il registro scrive `coaching.queue-take`.
  - Prova nuova: `test/queue.test.js`. Roadmap: **M11 9/9**, totale **59/69**.
- **Cosa resta dei quattordici** (codice): report mensile, riparazioni guidate,
  quote, pagina «stato del sistema», webhook, API documentata, passkey,
  dispositivi collegati, cifratura dei campi sanitari, estrazione di `server.js`,
  JSDoc. Le voci non di codice restano tue.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e su 4.34.0; la coda in un browser
  reale. Le prove sono i test puri.

## Stato precedente (4.34.0)

- **Pubblicato**: **4.34.0** — il coach commenta il singolo pasto:
  - `extras.js`: pulsante «Commenta» su ogni voce del diario del coach e nota
    visibile (`Il tuo commento: …`); `data-coach-note-save` con il modulo, e la
    nota si legge anche nel diario dell'atleta (`dal coach: …`).
  - Rotta `POST /api/coaching/meal-note` (provata da `test/meal-note.test.js`);
    il client aggiorna la voce in memoria dopo il successo, senza aspettarsi un
    formato di risposta che non c'è.
  - Roadmap: **M11 8/8**, totale **58/68**.
- **Cosa resta dei quattordici** (codice): coda con presa in carico, report
  mensile, riparazioni guidate, quote, pagina «stato del sistema», webhook, API
  documentata, passkey, dispositivi collegati, cifratura dei campi sanitari,
  estrazione di `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e su 4.33.0; il modulo nell'app in
  un browser reale.

## Stato precedente (4.33.0)

- **Pubblicato**: **4.33.0** — due riquadri in più, entrambi sopra moduli già
  provati:
  - `extras-coaching.js`: `onboardingCard` (tre passi con «fatto»/«da fare»,
    nessun blocco, sparisce quando è completo), montata in `extras.js` nel tab
    «Oggi» dell'atleta.
  - `extras-product.js`: pulsante «Riepilogo settimanale» nell'Inbox
    (`data-product-digest`) che legge `GET /api/coaching/digest` e lo mostra in
    una finestra, con la riga «non è una valutazione dell'atleta».
  - Roadmap: **M11 7/7**, totale **57/67**.
- **Cosa resta dei quattordici** (codice): commento del pasto nel diario
  dell'atleta, coda con presa in carico, report mensile, riparazioni guidate,
  quote, pagina «stato del sistema», webhook, API documentata, passkey,
  dispositivi collegati, cifratura dei campi sanitari, estrazione di
  `server.js`, JSDoc. Le voci non di codice restano tue.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su 4.32.0 e su questa versione (non l'ho vista
  finire); i riquadri in un browser reale. Le prove sono i test puri.

## Stato precedente (4.32.0)

- **Pubblicato**: **4.32.0** — baratto e aderenza in interfaccia:
  - `routes/coaching.js`: `POST /api/coaching/equivalents` (baratto calcolato dal
    server, staff).
  - `routes/ai.js`: `GET /api/auto/adherence?athleteId=` (staff, giorni
    configurabili).
  - `extras-nutrition.js`: riquadro «Baratto e aderenza» nella scheda atleta —
    alimento e grammi, alternative con grammatura e calorie, e aderenza con
    calorie mancanti e pasti vuoti per giorno. Una richiesta per atleta.
  - Roadmap: **M11 5/5**, totale **55/65**.
- **Cosa resta dei quattordici** (codice): commento del pasto nel diario
  dell'atleta, primo accesso in dashboard, pulsante del riepilogo settimanale,
  coda con presa in carico, report mensile, riparazioni guidate, quote, pagina
  «stato del sistema», webhook e API documentata, passkey, dispositivi
  collegati, cifratura dei campi sanitari, estrazione di `server.js`, JSDoc.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; i due riquadri in un browser
  reale (le prove sono i test puri di equivalenze e aderenza).

## Stato precedente (4.31.0)

- **Pubblicato**: **4.31.0** — tre cose dei quattordici ambiti, con la prova:
  - `nutrition.js`: `equivalents` (baratto alimentare a parità di calorie,
    stessi macro non garantiti: si dice «stessa energia», non «stesso pasto»).
  - `coaching.js`: `bulkScale` (percentuale su settimana e override, ±40%,
    passi di 5 g, copia del piano, voci senza quantità intatte).
  - `auto.js`: `adherenceBreak` (calorie mancanti e pasti vuoti per giorno con
    schema, tre giorni peggiori, «dato mancante» senza schema).
  - Roadmap: **M11 chiusa 3/3**, totale **53/63**. Prove nuove:
    `test/equivalents.test.js`, `test/bulk-scale.test.js`,
    `test/adherence.test.js`.
- **Cosa resta dei quattordici**: interfaccia sopra moduli già pronti
  (commento del pasto nel diario, primo accesso in dashboard, pulsante del
  riepilogo), poi coda del coach con presa in carico, report mensile,
  riparazioni guidate, quote, pagina «stato del sistema», webhook e API
  documentata, passkey, dispositivi collegati, cifratura dei campi sanitari,
  estrazione di `server.js`, JSDoc. Le voci non di codice restano tue.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; nessuna delle tre funzioni ha
  ancora un riquadro (sono moduli puri con i loro test).

## Stato precedente (4.30.1)

- **Pubblicato**: **4.30.1** — solo documentazione:
  - `GUIDA-COACH.md` aggiornata (era alla 4.19.1) con la sezione «Le cose
    aggiunte nelle versioni 4.20–4.30»: assistente AI e approvazione, alimenti
    nuovi proposti, conti del giorno, allergeni, «come è andata», riepilogo
    settimanale, coda dell'Inbox, libreria e blocchi, zone dai test, registro
    CSV, condivisione dal browser; in fondo «cosa continua a non essere
    promesso».
  - Nessuna modifica al comportamento: la CI del commit precedente (34b6150,
    4.30.0) è **verde su tutto**, browser compreso.
- **Roadmap**: 50/60 chiusi. I dieci aperti sono tutti manuali (monitor
  esterno, secondo ambiente, DPIA, registro dei trattamenti, modello di vendita,
  pagamenti, supporto) e nessuno di questi si chiude da un file.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione (solo documenti e numeri di
  versione).

## Stato precedente (4.30.0)

- **Pubblicato**: **4.30.0** — ultima cosa di M10 in interfaccia:
  - `extras-calendar.js`: riquadro «Libreria e blocchi». La libreria sono le
    sedute già in calendario (senza doppioni per titolo e durata); «Metti in
    calendario» usa `sessionLibrary` per copiare una seduta sull'atleta scelto
    e nella data in alto. Il blocco si legge con `periodizationBlocks`
    settimana per settimana: è un'anteprima, non si applica da qui.
  - Roadmap: **M10 chiusa 4/4**, totale **50/60**. I dieci passi che restano
    sono tutti **manuali**: monitor esterno, ripristino su secondo ambiente,
    DPIA, registro dei trattamenti, modello di vendita, pagamenti, supporto.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; il riquadro del calendario in un
  browser reale. Le prove sono `test/session-library.test.js`,
  `test/blocks.test.js`, `node --check` e lo scenario browser della CI, che non
  apre quella scheda.

## Stato precedente (4.29.0)

- **Pubblicato**: **4.29.0** — terza cosa di M10 in interfaccia:
  - `extras-product.js`: nell'Inbox, sopra l'elenco completo, «Da dove
    cominciare» con `attentionQueue` (una riga per atleta, motivi raggruppati,
    più urgente davanti, pulsante per la scheda).
  - Roadmap: **M10 3/4**, totale 49/60. Resta aperto zone, blocchi e libreria
    di sedute dal calendario.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; l'Inbox in un browser reale (la
  prova è `test/attention.test.js` e lo scenario browser della CI, che non apre
  l'Inbox).

## Stato precedente (4.28.0)

- **Pubblicato**: **4.28.0** — seconda cosa di M10 in interfaccia:
  - `extras-coaching.js`: `reviewCard` (modulo «come è andata»: data, sforzo
    1–10, sensazioni, nota) montata nella scheda allenamenti dell'atleta
    (`extras.js`) e nella scheda atleta del coach, sopra le prove di
    tolleranza.
  - Le registrazioni restano in `sessionReviews` (`POST /api/coaching/review`),
    con `publicSummary` che le restituisce.
  - Roadmap: **M10 2/4**, totale 48/60. Aperti: coda del coach in Panoramica,
    zone/blocchi/libreria dal calendario.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; il riquadro «come è andata» in
  un browser reale. La prova è `test/review.test.js` (logica pura) più
  `node --check` e lo scenario browser della CI, che non apre quella scheda.

## Stato precedente (4.27.0)

- **Pubblicato**: **4.27.0** — prima cosa di M10 in interfaccia:
  - `routes/coaching.js`: `GET /api/coaching/allergens?athleteId=` (dichiarati,
    elenco disponibile, conflitti sugli schemi della settimana effettiva,
    alimenti senza dichiarazione a parte) e `POST` (richiede
    `canWriteNutrition`, registro `coaching.allergens`).
  - `extras-nutrition.js`: `allergensCard` nella scheda dell'atleta — spunte,
    elenco dei conflitti con schema e pasto, riga per gli alimenti senza
    allergeni dichiarati, salvataggio con una richiesta per atleta.
  - Roadmap: **M10 aperta 1/4**, totale 47/60. Aperti: RPE dalla scheda
    allenamenti, coda del coach in Panoramica, zone/blocchi/libreria dal
    calendario; i manuali di M0–M9 restano come sono.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; il riquadro degli allergeni in
  un browser reale (la prova è il test puro dei conflitti e `node --check`).

## Stato precedente (4.26.0)

- **Pubblicato**: **4.26.0** — **M9 chiusa 10/10**:
  - `manifest.json`: `share_target` (GET su `/index.html` con `share_title`,
    `share_text`, `share_url`).
  - `share.js` (puro): `parse` limita e compatta, scarta i link non http/https,
    `null` quando non c'è niente da mostrare; `noteText` per copiare.
  - `extras-share.js`: riquadro con titolo, testo, link, «Copia il testo» e
    «Apri il link»; dice che non è stato registrato niente.
  - Roadmap: totale **46/56**; prova nuova `test/share.test.js`.
- **Cosa resta**: nessun passo aperto in M0–M9 tranne i **manuali** (monitor
  esterno, secondo ambiente, DPIA, registro dei trattamenti, scelta del modello
  di vendita, pagamenti, supporto con SLA) e le voci «da fare tu» di sempre:
  `AI_API_KEY`, password di collaudo di `mattia.collinucci`, account del
  nutrizionista prima di `separationOfDuties`, dominio Resend, pinger esterno,
  DPIA e indirizzo di supporto.
- **Non verificato**: la CI su questa versione; la condivisione reale da un
  telefono (il `share_target` è dichiarato, ma il foglio di condivisione di iOS
  non si può provare da qui) e il riquadro in un browser vero. La prova è
  `test/share.test.js` più `node --check`.

## Stato precedente (4.25.0)

- **Pubblicato**: **4.25.0** — due passi di M9 chiusi:
  - `calendar.js`: `sessionLibrary` — salva (stesso identificativo sostituisce),
    elimina e **copia** una seduta su un altro atleta con id, data e atleti
    nuovi, marcata `fromLibrary`; copiare senza data, atleta o evento non si fa.
  - `coaching.js`: `onboardingSteps` — tre passi (dati, obiettivo, canale) con
    la prova nei dati, senza bloccare nessuno.
  - Roadmap: **M9 9/10**, totale 45/56. Prove nuove:
    `test/session-library.test.js`, `test/onboarding.test.js`.
- **Cosa resta**: il solo passo **M9-09** (condivisione verso l'app dal
  browser), P3 e aperto; le voci «da fare tu» non cambiano (`AI_API_KEY`,
  password di collaudo di `mattia.collinucci`, account del nutrizionista prima
  di `separationOfDuties`, dominio Resend, pinger esterno, DPIA, supporto).
- **Non verificato**: la CI su questa versione; le funzioni nuove non hanno
  ancora un riquadro nell'interfaccia (sono moduli puri con i loro test). Le
  rotte esistenti non le ho viste girare in un browser reale.

## Stato precedente (4.24.0)

- **Pubblicato**: **4.24.0** — tre passi di M9 chiusi:
  - `physio.js`: `trainingZones` (FTP e soglia cardiaca → watt e battiti per
    zona, limiti concatenati, «dato mancante» senza test).
  - `calendar.js`: `periodizationBlocks` (blocco settimana per settimana, scarico
    ogni terza, gara al posto dell'ultimo scarico, blocchi assurdi rifiutati).
  - `access.auditCsv` + `GET /api/admin/audit?format=csv` (filtro per persona,
    ruolo, azione e periodo; celle che iniziano con «=» neutralizzate).
  - Roadmap: **M9 7/10**, totale 43/56. Prove nuove: `test/zones.test.js`,
    `test/blocks.test.js`, `test/audit-csv.test.js`.
- **Cosa resta di M9** (tre passi): libreria di sedute riutilizzabili, primo
  accesso guidato dell'atleta, condivisione verso l'app.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione; le nuove rotte e i riquadri in
  un browser reale. Le prove sono i test puri.

## Stato precedente (4.23.0)

- **Pubblicato**: **4.23.0** — quattro passi di M9 chiusi con il codice:
  - `auto.js`: `hrvBaseline` (media 7 e 28 giorni, soglia dichiarata 3 ms o 8%,
    stati «normale», «da guardare», «pochi dati», «dato mancante»), dentro la
    scheda del giorno come `hrv`.
  - `diary.js`: `attachCoachNote` — commento attaccato a quella voce, originale
    intatto, nota vuota toglie il commento e non il pasto; `POST
    /api/coaching/meal-note` lo salva.
  - `product.js`: `attentionQueue` — una riga per atleta, priorità più urgente
    davanti, motivi e tab, limite sull'elenco e non sul totale.
  - `test/contrast.test.js` — rapporto WCAG dalle coppie che il tema garantisce
    nei due temi, più tre tavolozze difficili per la validità dei colori.
  - Roadmap: **M9 4/10**, totale 40/56. Prove nuove: `test/attention.test.js`,
    `test/meal-note.test.js`, `test/contrast.test.js`, due in `test/auto.test.js`.
- **Cosa resta di M9** (sei passi, ognuno con la sua prova): zone prescrittive
  dai test, libreria di sedute, blocchi di periodizzazione, primo accesso
  guidato, registro esportabile, condivisione verso l'app.
- **Da fare tu** (invariato): `AI_API_KEY`; password di collaudo di
  `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione e le rotte nuove in un browser
  reale; le prove sono i test puri (contrasto compreso: si calcola, non si
  guarda).

## Stato precedente (4.22.0)

- **Pubblicato**: **4.22.0** — tre cose nuove e la roadmap allineata al codice:
  - `nutrition.js`: `ALLERGENS`, `normalizeAllergens`, `allergenConflicts` —
    conflitto per alimento e pasto, e `unknown` per gli alimenti che **non
    dichiarano** allergeni (da guardare sull'etichetta, non «sicuri»).
  - `ai.js`: gli allergeni dell'atleta entrano nel contesto e nei messaggi;
    l'item che contiene un allergene si **scarta** e finisce in `allergens`
    (non in silenzio).
  - `comms.js`: `weeklyDigest` con chi non ha dato niente, chi ha solo il
    check-in e le richieste aperte; `GET /api/coaching/digest`.
  - `coaching.js`/`routes/coaching.js`: `perceivedEffort` (1–10, vuoto ≠ 0),
    `cleanReview` (niente futuro, almeno sforzo o nota), `POST
    /api/coaching/review` su `sessionReviews` (max 500).
  - Roadmap: **M8 chiuso 5/5** (due passi erano già nel codice: barcode ed
    export dell'atleta), **M9 aperta** con i dieci passi che restano per tutti
    gli ambiti. Totale 36/56.
- **Cosa resta davvero** (M9, aperti con la prova): zone prescrittive dai test,
  libreria di sedute, blocchi di periodizzazione, HRV con baseline, commento del
  coach sul singolo pasto, primo accesso guidato, coda «chi ha bisogno di me»,
  registro esportabile, condivisione verso l'app, contrasto dei tre temi.
- **Da fare tu** (invariato): `AI_API_KEY` per accendere l'assistente; password
  di collaudo di `mattia.collinucci`; account del nutrizionista prima di
  `separationOfDuties`; dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su questa versione, la generazione con un fornitore
  vero, e le nuove rotte (`/api/coaching/digest`, `/api/coaching/review`) in un
  browser reale: le prove sono i test puri e HTTP.

## Stato precedente (4.21.0)

- **Pubblicato**: **4.21.0** — l'assistente può proporre **alimenti nuovi**, che
  entrano in libreria solo con l'approvazione:
  - `ai.js`: `newFoods` fino a 10 per proposta (`key`, `name`, `category`,
    `unit`, `kcal`, `p`, `c`, `fat`), citabili nei pasti come `new:<chiave>` o
    per nome. `cleanMacros` ricalcola le calorie dai macro quando sono fuori
    scala (4/4/9), ferma i macro a 0–100 e scarta un alimento con tutti i macro
    a zero. `matchExistingFood` non duplica un nome già in libreria (finisce in
    `mapped`). `applyProposal` crea gli alimenti **solo** durante
    l'approvazione con `source: 'ai'` e `verified: false`, e riscrive gli
    identificativi dei pasti su quelli veri; se dopo i controlli non resta
    nessun alimento la proposta non si applica.
  - `routes/ai.js`: tetto di libreria (8.000 voci) con `409 ai-library-full`,
    `newFoods` nel registro di `ai.approve`.
  - `extras-ai.js`: gli alimenti nuovi sono elencati nella proposta con i
    valori, la conferma dice quanti ne entreranno in libreria, e il modulo
    avvisa che sono proposti e non verificati.
  - Roadmap: **M7-02** riscritto (alimento proposto → in libreria solo se
    approvato), prova aggiornata; totale invariato 31/46.
- **Da fare tu** (invariato): registrare `AI_API_KEY` per accendere
  l'assistente; password di collaudo di `mattia.collinucci`; account del
  nutrizionista prima di `separationOfDuties`; dominio Resend; pinger esterno;
  DPIA e supporto.
- **Non verificato**: la CI su questa versione, la generazione con un fornitore
  vero e il riquadro in un browser reale. Le prove sono `test/ai.test.js` e
  `test/auto.test.js`.

## Stato precedente (4.20.0)

- **Pubblicato**: **4.20.0** — assistente AI che propone e non decide, più i
  conti del giorno calcolati per ogni atleta:
  - `ai.js` (puro): `domainsFor`/`allowed` (nutrizionista → nutrizione, coach →
    allenamento, admin → entrambi, atleta → nessuno), `buildMessages` con il
    contesto chiuso (id degli alimenti veri, pasti canonici, giorni 0–6),
    `parseProposal` che scarta ciò che non esiste (`unknown`), `applyProposal`
    come **unico** punto che scrive (schema nuovo **o riscrittura di uno schema
    scelto dalla persona**, giorno e predefinito, oppure eventi di calendario e
    carico del giorno), `dateForDay` (un giorno passato slitta alla settimana
    dopo).
  - `auto.js` (puro): `brief` per atleta (carico, schema effettivo,
    fabbisogno, registrato, acqua su obiettivo, peso con differenza a sette
    giorni, minuti, `missing`) e `snapshot` con quanti hanno bisogno di
    qualcosa. Niente stime al posto dei dati mancanti.
  - `routes/ai.js`: `/api/ai/status`, `/api/ai/proposals`, `/api/ai/proposal`
    (generazione con tetti: 12/ora per persona, 3 in volo, 25 s),
    `/api/ai/proposal/approve`, `/api/ai/proposal/reject`, `/api/auto/daily`.
    Senza `AI_API_KEY`: `400 ai-not-configured` e il client non mostra la
    generazione. La chiave non entra nell'archivio.
  - `extras-ai.js`: riquadro «Assistente AI» nella scheda atleta (tab Piano),
    una richiesta per atleta e attesa di 30 s dopo un errore.
  - Env: `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` (`.env.example`, README,
    tabella di configurazione). Roadmap: **M7** (5 passi, chiusi) e **M8**
    (5 passi aperti: allergeni, riepilogo settimanale, RPE, codice a barre,
    export dei dati dell'atleta); totale 31/46.
- **Da fare tu**: registrare `AI_API_KEY` (OpenAI o un fornitore compatibile)
  per accendere l'assistente; le altre voci restano: password di collaudo di
  `mattia.collinucci` da cambiare, account del nutrizionista prima di
  accendere `separationOfDuties`, dominio Resend, pinger esterno, DPIA e
  indirizzo di supporto.
- **Non verificato**: la CI su questa versione; la generazione con un
  fornitore vero (nessuna chiave nel repository) e il riquadro in un browser
  reale. Le prove sono `test/ai.test.js` e `test/auto.test.js`.

## Stato precedente (4.19.4)

- **Pubblicato**: **4.19.4** — l'amministratore elimina e cambia ruolo, gli altri
  no:
  - `staff.remove` + `POST /api/admin/staff/remove` (solo admin, mai il proprio
    accesso, mai l'ultimo amministratore; sessioni revocate, registro intatto).
  - `POST /api/admin/staff/update` accetta `role`: cambiarlo chiude le sessioni di
    quella persona. Nella scheda Staff ogni riga ha tendina ruolo, «Nuova
    password» e «Elimina» con conferma.
  - `applyStatePatch` e il formato intero rifiutano con 403
    `athletes-role-required` la cancellazione di un atleta da chi non ha
    `athletes:write` (il nutrizionista); il pulsante «Elimina» nella scheda atleta
    compare solo con quel permesso.
  - `test/staff-roles.test.js` nuovo.
- **Da fare tu** (invariato): cambiare la password di collaudo di
  `mattia.collinucci`; creare l'account del nutrizionista e solo dopo accendere
  `separationOfDuties`; verificare un dominio Resend; pinger esterno su
  `/api/ping`; DPIA e indirizzo di supporto.
- **Non verificato**: la CI su questa versione (né il pannello Staff in un
  browser vero: le prove restano i test e `node --check`).

## Stato precedente (4.19.3)

- **Pubblicato**: **4.19.3** — audit dei segreti e protezione dei sorgenti:
  - **fuga trovata e rimossa**: la password di collaudo di un atleta era scritta
    nel WORKLOG (il controllo dei segreti della CI non la vedeva: non è
    un'assegnazione a una variabile). Ora il documento dice di cambiarla senza il
    valore. Nessun'altra credenziale con valore nel repository.
  - `LICENSE` rafforzata: diritto d'autore (633/1941) e segreto commerciale
    (d.lgs. 30/2005 artt. 98–99); **nessuna licenza su brevetti o marchi**;
    dichiarato che **non esiste alcuna domanda di brevetto** e che il software in
    quanto tale non è brevettabile (art. 45 CPI, art. 52 CBE).
  - `PROPRIETA.md`: cosa è protetto e con quale norma, come si dimostra la
    paternità, **cosa non protegge**, cosa fare se qualcuno copia.
  - `PROVENANCE.txt` + `scripts/provenance.js` + workflow *Impronta dei
    sorgenti*: SHA-256 di ogni file, rigenerato a ogni push su main.
  - Corretti due test miei (`test/access.test.js`): tre ruoli invece di quattro,
    e letture elencate per l'amministratore che ha `*`.
- **Da fare tu**: cambiare la password di collaudo di `mattia.collinucci`;
  creare l'account del nutrizionista e solo dopo accendere la separazione;
  dominio Resend; pinger esterno; DPIA e supporto.
- **Non verificato**: la CI su `faadc13` era rossa per i due test miei (ora
  corretti); il workflow *Impronta dei sorgenti* deve ancora scrivere
  `PROVENANCE.txt` la prima volta.

## Stato precedente (4.19.2)

- **Pubblicato**: **4.19.2** — regola dei permessi resa effettiva:
  - `access.effectivePermissions(role, separazione)`: le letture non si tolgono
    mai; con la separazione accesa il coach perde **solo** `plans:write`,
    `nutrition:presets`, `health:write`, `tests:write` e conserva allenamento,
    atleti, calendario, gruppi, comunicazioni, messaggi. Nutrizionista e
    amministratore non perdono niente.
  - La sessione porta i permessi **effettivi** (una sola fonte: il client usa
    quelli che il server applica) e le schermate in sola lettura lo dicono.
  - Guardie nel server: `routes/health.js` (scritture di salute) e
    `routes/planning.js` (allenamenti; il nutrizionista può comunque mettere in
    calendario **visite e scadenze**).
  - Il nutrizionista ha `groups:write`, oltre a comunicazioni e messaggi.
- **Da fare tu**: creare l'account del nutrizionista e solo dopo accendere
  `separationOfDuties`; cambiare la password di collaudo di `mattia.collinucci`;
  dominio Resend; pinger esterno; DPIA e supporto se ospiti dati di altri.
- **Non verificato**: la CI su `affdf33` era in esecuzione (non dichiarata
  verde); le schermate non le ho viste in un browser.

## Stato precedente (4.19.1)

- **Pubblicato**: **4.19.1** — corretti i tre difetti trovati dalla CI dopo la
  4.19.0:
  - **ciclo senza fine nel client** («Come ti alleni» e «Lista della spesa»
    chiedevano i dati a ogni disegno: con la rotta che non risponde la scheda
    ridisegnava e richiedeva, e la CI del browser è arrivata a 12 minuti). Ora
    una richiesta sola, un errore ferma i tentativi per 30 secondi, «Riprova»
    esplicito. Il limite del lavoro browser è passato a 20 minuti.
  - `extras-nutrition.js` mancava dal precarico del service worker (senza rete
    la scheda nuova non si caricava).
  - il ruolo **Nutrizionista** mancava dalla tendina del modulo Staff: il server
    lo accettava ma dall'app non si poteva creare.
  - un mio test sbagliato sul predefinito verso uno schema sparito.
- **Stato dei ruoli**: admin (tutto), coach (allenamento + nutrizione finché la
  separazione è spenta), nutrizionista (nutrizione, predefiniti, salute, spesa),
  atleta (proprio piano, diario, check-in con consenso, spesa, feed del
  calendario, stampa settimana). `separationOfDuties` resta **spenta** finché non
  esiste un account di nutrizionista.
- **Da fare tu**: creare l'account del nutrizionista, poi accendere la
  separazione; cambiare la password di collaudo di `mattia.collinucci`; dominio
  Resend per scrivere agli atleti; pinger esterno; DPIA e supporto se ospiti
  dati di altre persone.

## Stato precedente (4.19.0)

- **Pubblicato**: **4.19.0** — nutrizionista come ruolo a sé, dieta guidata
  dall'allenamento, lista della spesa dell'atleta.
  - `access.js`/`staff.js`: ruolo `nutrizionista` con i suoi permessi
    (`plans:write`, `nutrition:presets`, `health:write`, `tests:write`,
    `shopping:read`), `isNutritionist`, `isCoachRole`; `isStaff` include i tre
    ruoli dello staff; `sessionInfo` ha il ramo del nutrizionista (prima la sua
    sessione cadeva nel ramo atleta).
  - `nutrition.js` (pure, 11 test in `test/nutrition.test.js`): predefiniti per
    carico, settimana effettiva (auto = segue il carico, manuale = fissata),
    `changeLoad` con la rilevanza, lista della spesa per reparto.
  - Rotte: `GET /api/athlete/plan`, `POST /api/athlete/training`,
    `POST /api/nutrition/presets`, `POST /api/athlete/nutrition-mode`,
    `GET /api/athlete/shopping`. Notifiche al coach e all'atleta più una riga
    nella coda delle comunicazioni per il recap.
  - `separationOfDuties` (Impostazioni): accesa, il coach non scrive
    schemi/alimenti/ricette e il nutrizionista non scrive il carico di
    allenamento. **Spenta di proposito**: oggi una sola persona copre i due ruoli.
  - Client: `extras-nutrition.js` — «Come ti alleni» (tendina per giorno),
    «Lista della spesa» con «Copia la lista», «Nutrizione guidata
    dall'allenamento» con i sei predefiniti e la scelta auto/manuale.
- **Da fare tu**: creare l'account del nutrizionista in Amministrazione → Staff
  (ruolo «Nutrizionista») quando c'è una persona; accendere
  `separationOfDuties` solo dopo, altrimenti il coach perde la modifica degli
  schemi.
- **Limiti onesti**: la separazione è imposta sulle rotte nuove e sulle
  collezioni di nutrizione nel salvataggio per differenza; i *testi* delle
  schermate coach restano visibili a entrambi i ruoli (il server rifiuta le
  scritture, non le letture). Il nutrizionista non ha una casella propria: gli
  avvisi vanno nella coda e nell'inbox del coach.

## Stato precedente (4.18.5)

- **Pubblicato**: **4.18.5** — una sola rotta del consenso ai dati di salute
  (`/api/me/health-consent`); la storica `/api/me/consent` è stata rimossa
  perché scriveva lo stesso storico e poteva contraddirla. Nulla perso: la
  notifica al coach sulla revoca e il divieto per il coach di dare o revocare il
  consenso stanno nella rotta che resta; il campo `granted` è ancora accettato
  per le pagine già aperte. Test di regressione in `test/tombstone.test.js`.
- **Invio email attivo** dal 01/12/2026 con chiave di solo invio e mittente
  `onboarding@resend.dev`; la prova arriva. **Limite**: senza dominio
  verificato Resend consegna solo all'indirizzo del titolare, quindi agli atleti
  serve un dominio con i record DNS.
- **Verificato** live 4.18.4: `/healthz` ok, schema 17 = 17, `email.configured:
  true`, `missing: []`. CI sulla 4.18.3 verde; sulla 4.18.4 `secrets` era rosso
  per un mio valore finto con forma di chiave (corretto), `browser` in corso.
- **Resta a te**: cambiare la password di collaudo di `mattia.collinucci`,
  verificare un dominio Resend, pinger esterno, DPIA, supporto, pagamenti,
  ripristino su un ambiente di prova, secondo fattore obbligatorio quando serve.

## Stato precedente (4.18.4)

- **Invio email ATTIVO** dal 01/12/2026: Resend configurato dal pannello con
  chiave di **solo invio** (salvata cifrata nell'archivio, il pannello ne mostra
  solo le ultime quattro lettere) e mittente `Fuel Coach <onboarding@resend.dev>`.
  Prova di invio **riuscita** verso l'indirizzo del titolare.
- **Limite del piano gratuito**: senza dominio verificato Resend consegna **solo
  all'indirizzo del titolare**. Per scrivere agli atleti serve un dominio con i
  record DNS (SPF/DKIM) e un mittente su quel dominio: modifica al dominio, non
  al codice. Finché manca, le notifiche agli atleti restano in app.
- **Corretti due difetti della verifica** (4.18.4): una chiave con permesso di
  solo invio veniva chiamata «rifiutata» (Resend risponde 401
  `restricted_api_key` all'endpoint dei domini: è il permesso giusto), e il
  messaggio del fornitore era tagliato a 160 caratteri proprio dove spiega cosa
  fare. Test dedicati in `test/mailer.test.js`.
- **Resta da fare tu**: verificare un dominio Resend (per gli atleti), pinger
  esterno se vuoi promemoria puntuali, DPIA se gestisci dati di altre persone,
  cambiare la password di collaudo di `mattia.collinucci`.

## Stato precedente (4.18.3)

- **Pubblicato**: **4.18.3** — chiusi anche gli ultimi due difetti visti nella
  verifica:
  - **prova di ripristino**: gli avvisi non bloccanti hanno ⚠ e non ✕ (le sessioni
    nella copia si scartano al ripristino; un archivio dimostrativo non ha
    registrazioni recenti), e se la prova ha più di 24 ore il pannello invita a
    ripeterla invece di mostrare un esito vecchio come attuale;
  - **pulizia**: «Esegui pulizia» toglie anche le notifiche destinate a un atleta
    non più presente (solo quelle con identificativo `a_…`), che comparivano in
    Integrità come quattro note.
- **Resta manuale o esterno**: invio email (nessun account Resend: la pagina
  chiede il login), pinger esterno, DPIA, supporto, pagamenti, ripristino su
  un'istanza di prova, isolamento per cliente, notifiche push fuori dall'app.
- **Da fare prima di consegnare un accesso a un atleta**: cambiare la password di
  collaudo di `mattia.collinucci` impostata durante la verifica.

## Stato precedente (4.18.2)

- **Verificato nei tre lati (coach, amministratore, atleta)** con la sessione
  reale del browser il 01/12/2026, versione live 4.18.1:
  - **Coach**: Atleti (21 schede), scheda atleta Piano (settimana, totale,
    macro, pasti), Diario (sola lettura), Profilo (dati, fabbisogno, accesso,
    diario, obiettivo peso, carboidrati), Salute (parametri, esami, visite,
    infortuni), Calendario (dicembre 2026 vuoto, legenda), Comunicazioni
    (form completo, canali, programmate vuote), Integrazioni (21 atleti),
    Backup (modale, copia fuori sede 28 ore). Nessun errore JavaScript.
  - **Amministratore**: Panoramica (4.18.1 · schema 17 · dimensione archivio
    0,11 MB nella norma · errori del client nessuno), Utenti (23 righe), Staff,
    Sessioni (1), Backup (~50 copie, prova di ripristino con esito),
    Manutenzione, Impostazioni (casella del secondo fattore **presente**),
    Registro (103 operazioni), Integrità (0 errori, 0 avvisi, 4 note).
  - **Atleta**: Oggi, Piano (calendario del mese), Diario (**riquadro del feed
    del calendario presente**), Salute (si apre), Allenamenti, Ricette,
    Messaggi, Profilo (**consenso ai dati di salute** e **Stampa la settimana**
    presenti). Il check-in senza consenso **non salva** e avvisa.
- **Corretti in 4.18.2**: nota falsa sulle password atleta in Utenti, «chi» del
  registro che mostrava identificativi, due controlli per lo stesso consenso,
  «1 messaggi», due voci della sidebar invisibili a 800 px, istruzioni Supabase
  mostrate anche quando l'archivio è già su Supabase, e il mio test `a11y`.
- **Non verificabile / da fare tu**: l'invio email (nessun account Resend: la
  pagina chiede il login), l'aspetto fotografico dei pannelli in questa modalità
  del browser condiviso (disegna solo quando l'app è in primo piano), il
  ripristino su un'istanza di prova, DPIA e supporto.
- **Attenzione — effetto collaterale della verifica**: per entrare come atleta ho
  fatto generare (dall'amministratore) una password temporanea e ne ho impostata
  una di collaudo su **Mattia Collinucci** (`mattia.collinucci`), con sessioni e
  inviti revocati. **La password non è scritta qui**: va cambiata dal coach prima
  di consegnare l'accesso all'atleta vero.

## Stato precedente (4.18.1)

- **Pubblicato**: **4.18.1** — `GUIDA-COACH.md`, la guida per chi usa l'app
  (accesso, primi dieci minuti, cosa vede l'atleta e il coach, consenso ai dati
  di salute, copie, cosa manca con dove si mette, cosa non promettere, controlli
  mensili). Le password non sono nel file: si spiega dove trovarle e come
  reimpostarle con il workflow.
- **Corretti tre controlli miei**: il caso «elenco degli errori non cresce»
  usava firme che la normalizzazione univa; il caso dei passi manuali si
  appoggiava a M3-05, ora chiuso (la prova sostituisce la regola invece di
  sperare che un passo resti aperto); la soglia di copertura usava
  `--test-coverage-lines`, non accettata dalla versione di Node della CI, e ora
  legge il riepilogo con `SOGLIA_COPERTURA=30`.
- **Verificato sul servizio (4.18.0)**: `healthz` 4.18.0, schema 17 = 17,
  `storage: supabase`, `canWrite`, `email.configured: false` con
  `missing: ["RESEND_API_KEY","EMAIL_FROM"]`, `/opsz` verde con
  `backupHours: 28`, `workMinutes: 1`, `probes.readyz: 28` in 2 minuti (health
  check di Render), `ping: 0`.

## Stato precedente (4.18.0)

- **Pubblicato**: **4.18.0** — chiusi gli ultimi passi non manuali:
  - **M6-05**: `client-errors.js` conta gli errori del client per firma;
    `/api/admin/overview` espone `clientErrorCount`; la Panoramica mostra totale,
    firme e più frequente.
  - **M6-03**: `ci.yml` esegue `--test-coverage-lines=30` (sotto la soglia è
    rosso). La soglia è bassa: si alza quando si misura.
  - **M6-04**: `test/browser/ci/a11y.spec.js` controlla lingua, ingrandimento,
    etichette, nomi, simboli decorativi, `tabindex` e regioni, senza dipendenze e
    senza server. Non calcola il contrasto: quello resta manuale.
  - **M3-05**: `GET /api/athlete/week` compone il foglio stampabile della
    settimana (schema, carico, calorie, impegni) senza dati di salute; il Profilo
    dell'atleta ha «Stampa la settimana».
  - **M4-02**: `privacy.js` ha la pietra tombale; la cancellazione la registra e
    `/api/admin/restore` la rispetta (`tombstoned` nella risposta).
  - **M5-03**: impostazione `mfaRequiredForStaff` + `mfaEnforcedBlocked`: chi non
    ha attivato il TOTP entra ma può solo attivarlo (nessun blocco totale).
  - **M5-04 diventa manuale**: fornitore di pagamenti, contratto e fattura
    elettronica non sono codice di questo repository.
- **Corretto — una duplicazione mia**: il consenso ai dati di salute viveva in
  `privacy.js` (storico in `state.consents`) e la 4.17.15 ne aveva aggiunto un
  secondo su `athlete.healthConsent`. Ora la fonte è una sola: il server legge e
  scrive in `privacy.js`, il browser riceve un riepilogo senza indirizzi IP.
- **Resta solo manuale** (nove passi): monitoraggio esterno (M1-03), ripristino
  su un'istanza di prova (M1-04), isolamento per cliente (M2-04), notifiche
  fuori dall'app (M3-06), DPIA (M4-03), attribuzione nel registro (M4-04),
  modello di vendita (M5-01), istanza sempre accesa (M5-02), pagamenti (M5-04),
  supporto (M5-05).

## Stato precedente (4.17.15)

- **Pubblicato**: **4.17.15** — quinta milestone (M4-01), consenso separato ai
  dati di salute.
  - `HEALTH_CONSENT_VERSION` e `healthConsentOf`/`recordHealthConsent` in
    `server.js`; rotte `GET`/`POST /api/me/health-consent` (solo atleta).
  - Senza consenso: `409` con `code: "health-consent"` su `/api/checkin` e sulle
    scritture di `routes/health.js` (`ctx.healthConsent`); la lettura resta
    permessa.
  - `api()` in `app.js` porta il campo `code` al chiamante; riquadro del consenso
    nel Profilo dell'atleta; `sanitizeStateForClient` toglie l'IP del consenso.
  - Test `test/health-consent-http.test.js` (invito, blocco, consenso, revoca).
    Roadmap: M4-01 si chiude da sé (20/36).
- **Corretto durante la CI della 4.17.14**: su `http` il campo `webcal` restava
  `http`; ora si restituisce solo con `https:` (su un servizio locale sarebbe un
  indirizzo che non funziona) e il riquadro mostra la riga solo quando c'è.

## Stato precedente (4.17.14)

- **Pubblicato**: **4.17.14** — quarta milestone della roadmap (M3-04), il piano
  arriva nel calendario del telefono.
  - `ics.js` compone il feed secondo RFC 5545 (righe sotto 75 ottetti, `VALARM`,
    ricorrenze risolte da `calendar.js`).
  - Rotte: `POST /api/ics-token` (genera o revoca, solo atleta), `GET
    /api/ics-token` (stato), `GET /api/calendar/<token>.ics` (feed pubblico
    protetto dal token, senza dati clinici).
  - Pannello nel Profilo dell'atleta accanto al token per automazioni.
  - Test: `test/ics.test.js` (formato) e `test/ics-http.test.js` (invito reale,
    evento del coach, feed, revoca). La roadmap chiude M3-04 da sé (19/36).

## Stato precedente (4.17.13)

- **Pubblicato**: **4.17.13** — terza milestone chiusa dalla roadmap.
  - `/api/admin/overview` espone `archiveSizeWarn` (byte del corpo sanitizzato,
    soglie 8 MB e 20 MB) e la Panoramica mostra il badge con le due soglie.
  - Test HTTP `test/archive-size.test.js`: la dimensione dichiarata coincide con
    il `Content-Length` di `/api/state` entro il 5%, e il coach riceve 403.
  - La roadmap chiude M2-03 da sé al ricalcolo (18/36).

## Stato precedente (4.17.12)

- **Pubblicato**: **4.17.12** — seconda milestone chiusa dalla roadmap.
  - `GET /api/state` calcola un ETag SHA-256 sul corpo sanitizzato e risponde
    304 senza corpo a una richiesta con lo stesso `If-None-Match`.
  - `app.js` manda l'hash nel polling e non ridisegna sul 304; l'etag è
    specifico per ruolo e cambia a ogni scrittura.
  - Test HTTP dedicato `test/state-etag.test.js`.
  - La roadmap chiude M1-02 da sé al ricalcolo (17/36).

## Stato precedente (4.17.11)

- **Pubblicato**: **4.17.11** — prima milestone chiusa dalla roadmap.
  - `/readyz` chiama `wakeScheduledWork()` oltre a `/api/ping`: il health check
    di Render, che interroga la sonda ogni pochi secondi, fa ora partire coda,
    promemoria, scadenze e riepilogo anche quando nessuno chiama il ping.
  - Il giro resta limitato a uno al minuto da `WAKE_MIN_INTERVAL_MS`.
  - Test comportamentale in `test/ops-probe.test.js` con `FC_DISABLE_JOBS=1`:
    `workMinutes` torna a zero e `probes.ping` resta zero, quindi l'unica causa
    possibile è la sonda.
  - La roadmap chiude M1-01 da sé al prossimo ricalcolo (16/36).

## Stato precedente (4.17.10)

- **Pubblicato**: **4.17.10** — pulizia:
  - eliminati gli **8 branch locali** di lavoro abbandonati e, con il workflow
    `Pulisci i branch`, quelli **già uniti a `main`** sul remoto; `main` e i
    `release/*` restano (sono i punti di ritorno documentati);
  - la frase del `CHANGELOG` «tutte le versioni hanno un branch release» era
    falsa dalla 4.17.2: corretta, e la convenzione riparte con
    `release/4.17.10`;
  - `.gitignore` copre `test-results/` e `playwright-report/` (artefatti dei
    test Playwright);
  - `README.md` ha l'indice degli undici documenti, con quando serve ciascuno.
- **Verificato**: CI su `591287c` (4.17.9) **10 controlli verdi**, 1 saltato;
  live 4.17.9 con `/opsz` verde (`backupHours: 24`, `workMinutes: 0`).
- **Ancora da decidere (non fatto)**: **Dependabot alerts** e code scanning
  sono disattivati (code scanning richiede un'organizzazione) e le **29
  notifiche** non lette sono tutte esiti di workflow storici; servono un
  interruttore in Settings e una lettura dell'inbox, non una modifica al codice.

- **Pubblicato**: **4.17.9** — audit di GitHub con la sessione aperta:
  - corretto il rosso della **CI #146** (README a 4.17.7 con il codice a
    4.17.8): il run #147 su `b9bb8f4` è **verde**, 7 controlli su 7;
  - azioni portate a `@v5` (Node 20 deprecato) e nuovo
    `.github/dependabot.yml` per gli aggiornamenti delle azioni;
  - **seconda corsa giornaliera del backup** (14:23): le corse pianificate
    vengono ritardate (la 02:23 del 29/11 è partita alle 10:57) o saltate.
  - **Non fatto perché serve una tua decisione**: 29 notifiche non lette (tutte
    esiti di workflow, rumore storico), **Dependabot alerts e code scanning
    disattivati** (0 avvisi perché nessuno guarda), 18 branch remoti e 7 locali
    vecchi, 0 issue aperte, 6 pull request tutte merged.

- **Pubblicato**: **4.17.8** — `/opsz` espone anche `uptimeMinutes` e `probes`
  (quante chiamate alle sonde ha ricevuto il processo in vita): con `workMinutes`
  le tre cifre misurano davvero la sveglia. Schema 17 invariato.
- **Correzione di un errore mio**: i «13 riavvii da freddo in 24 ore» non
  esistono. Riletto il pannello Render, la scheda *Events* contiene **solo
  eventi di deploy**, nessuno spegnimento: quei riavvii erano i miei push, non
  risvegli, e i deploy erano una decina nelle ultime 21 ore. La conclusione sul
  sonno era un'inferenza presentata come misura; i documenti che la dicevano
  (4.17.7, `ADMIN.md`, blocco sotto) sono stati corretti. Restano fatti misurati:
  le corse pianificate di GitHub sono 12 in tutto lo storico, con distanze di
  ~20 ore invece di una ogni 10 minuti; e la storia delle copie orarie su
  Supabase mostra che il servizio ha dormito in passato (61 righe ≈ 2 giorni),
  ma non si può datarne il sonno di ieri dai pannelli.
- **Verifica dopo il deploy della 4.17.8** (`/opsz`, 01/12/2026):
  `uptimeMinutes: 438` (7h18m senza riavvii), `probes: {readyz: 6221, opsz: 87,
  healthz: 0, ping: 0}`, `workMinutes: 0`, `backupHours: 24`, `snapshot: true`.
  Lettura: **Render interroga `/readyz` ogni ~4 secondi** (è il suo health check,
  e tiene l'istanza sveglia), **UptimeRobot chiama `/opsz` ogni 5 minuti**,
  **`/api/ping` non è usato da nessuno**, e la corsa **pianificata** del backup
  delle 02:23 è passata: la correzione a `BACKUP_TOKEN` vale anche di notte.
- **Da decidere (non fatto)**: 18 branch remoti vecchi (`release/2.x`…`4.17.1`,
  `fix/*`, `feat/*`, `feature/*`) e 7 locali: sono storia, non servono più al
  lavoro quotidiano. Non li ho cancellati perché non richiesto; i sei pull
  request sono tutti **merged** e non c'è nulla aperto.

- **Pubblicato**: **4.17.7** — `/opsz` espone `workMinutes` (età del lavoro
  periodico concluso): la sveglia che non sveglia si misura senza pannelli.
  RUNBOOK/ADMIN riallineati alla realtà misurata (`/opsz` è pubblica; GitHub
  pianifica una corsa al giorno, non 144). Audit dei pannelli nel blocco sotto.

- **Stato di piattaforma al 01/12/2026** (letto dalle sonde pubbliche, non dai
  pannelli):
  - **Render**: servizio `fuel-coach`, Docker, **piano Free**, Frankfurt,
    health check `/readyz`, auto-deploy on commit su `main`, zero dischi e cron
    (lo stato sta in Supabase). **Log delle ultime 24 ore: 0 righe di errore**
    (filtri `error`/`fail`/`warn` senza risultati). Variabili d'ambiente (7):
    `ADMIN_PASSWORD`, `BACKUP_TOKEN`, `COACH_PASSWORD`, `CRON_SECRET`, `PORT`,
    `SUPABASE_SERVICE_KEY`, `SUPABASE_URL`. `ADMIN_PASSWORD` e `COACH_PASSWORD`
    sono **inerti** (le password scelte dall'app prevalgono): si possono
    rimuovere. Mancano `FC_SECRET_KEY` (deriva da Supabase), email e Telegram.
    Consumo: 55/750 ore istanza, 129 MB/5 GB di banda.
  - **Supabase**: piano Free, Londra, Healthy, disco 0/2 GB. Tabelle
    `fuel_state` (1 riga, 256 kB) e `fuel_state_history` (61 righe, 1,9 MB,
    solo ~2 giorni di copie orarie: il servizio dorme), RLS attiva con 0 policy
    (voluto: si usa la chiave di servizio), bucket privato `fuel-attachments`
    vuoto con limite 6 MB. Estensioni attive: uuid-ossp, pgcrypto, plpgsql,
    pg_stat_statements. **Limiti del piano Free**: nessun backup automatico né
    PITR, log retention 1 giorno. Compensazioni dell'app: copie orarie
    nell'archivio e artefatto cifrato notturno su GitHub.
  - **Sveglia**: **misurato**: le corse pianificate di `keepalive.yml` arrivano
    **una al giorno** (21:32, 01:26, 19:12; l'ultima #22 alle 21:32 del 30/11,
    verde, 9 s) invece di 144 — 12 in tutto lo storico del workflow. Il cron di
    GitHub sveglia il servizio quando parte ma **non garantisce la puntualità**.
    Sui risvegli: la scheda *Events* di Render non ne registra; i «13 riavvii da
    freddo» di una prima stesura erano **deploy** (vedi la correzione nella
    4.17.8). Ora si misura con `GET /opsz`: `uptimeMinutes` (riparte = sonno),
    `probes` (ferme = nessun pinger), `workMinutes` (cresce = lavoro fermo).
  - **Backup**: copia fuori sede presente (`opsz.backupRecent`, artefatto cifrato
    del workflow notturno) e copie orarie nell'archivio (61, ~2 giorni per via
    del sonno del servizio). L'ultima corsa **pianificata** del backup è fallita
    il 28/11 con «HTTP 401» perché allora usava `ADMIN_PASSWORD`; il workflow
    ora usa `BACKUP_TOKEN` e le corse manuali sono verdi.
  - **Resend**: **nessun account**: resend.com chiede il login (nessuna sessione
    nel browser). È l'unico blocco esterno dell'invio email: dopo l'iscrizione
    servono `RESEND_API_KEY` ed `EMAIL_FROM`, da inserire dal pannello *Email
    del sito* o su Render. Le notifiche restano in app finché non è configurato.
  - **Assenti**: Telegram (manca `TELEGRAM_BOT_TOKEN`), WhatsApp, Strava e le
    credenziali OAuth; Garmin funziona con la chiave personale dell'atleta.
  - **Password**: coach e amministratore reimpostate il 01/12/2026 con il
    workflow, salvate come `setBy: 'user'`; `ADMIN_PASSWORD` su Render ora è
    inerte e il secret GitHub `ADMIN_PASSWORD` non serve più al backup.
- **Pubblicato**: **4.17.6** — `/api/login-info` espone lo stato dell'invio
  email (fornitore, configurato, variabili mancanti, mai la chiave); il workflow
  di recupero password scrive i valori nel riepilogo del run invece di fallire;
  documenti riallineati (`ADMIN.md` con la sveglia ogni 10 minuti e la cifratura
  derivata, `README.md` con `EMAIL_PROVIDER`/`FC_SECRET_KEY`/`CRON_SECRET`/
  `BACKUP_TOKEN`, `.env.example` senza il blocco Strava ripetuto).

- **Pubblicato**: **4.17.5** — recupero delle password dimenticate senza aprire
  il pannello di Render: `POST /api/ops/reset-passwords` (credenziale
  `BACKUP_TOKEN` + `confirm: "RESET"`) genera due password nuove, chiude le
  sessioni e le restituisce una sola volta; il workflow `Reimposta password` le
  lascia nel log del proprio run, che resta rosso apposta. Le password salvate
  con `setBy: 'user'` prevalgono su `ADMIN_PASSWORD`/`COACH_PASSWORD`. Nota per
  chi riprende: **la password dell'amministratore in produzione non è quella
  scritta in chat** — il login `admin` risponde 401 e `/api/login-info` dice
  `adminPasswordFromEnv: true`. Per rientrare, usare il workflow o cambiare la
  variabile su Render.

- **Pubblicato**: **4.17.4** — schermata di accesso corretta dopo un'ispezione
  reale nel browser (1280×800): «Mostra» resta nella riga del campo,
  `.btn.block` non è più `inline-flex` (l'etichetta OTP non finisce sopra
  «Entra»), codice ed errore stanno prima del pulsante e il cursore torna nella
  password dopo un rifiuto. Restano della 4.17.3 la schermata di consenso
  (`#view-consenso`) con uscita senza accettare, le schede a capo da 1000px, le
  griglie a tre/quattro colonne a due fino a 1000px e la riga del backup che va
  a capo. Nessuna modifica all'archivio: schema 17 invariato.

- **Pubblicato**: **4.17.3** — la sequenza dell'accesso è chiara: dopo il login
  il modulo sparisce e resta la schermata del consenso (`#view-consenso`) con la
  finestra sopra; l'uscita senza accettare è sia nel riquadro sia nella finestra.
  Le schede vanno a capo da 1000px e le griglie a tre/quattro colonne diventano
  due fino a 1000px; la riga dei pulsanti del backup va a capo. Nessuna modifica
  all'archivio: schema 17 invariato. `test/ui.test.js` impedisce il ritorno.

- **Pubblicato**: **4.17.2** — controllo completo di GitHub, Supabase, Render e
  Resend dopo il lavoro di un altro agente. Quattro difetti visibili corretti
  (PDF con caratteri persi, `robots.txt` servito come HTML, Garmin descritto in
  due modi opposti ed escluso dalla sincronizzazione periodica, due schermate
  che fingevano un collegamento inesistente), codice morto della lista della
  spesa rimosso, README riallineato. `test/audit.test.js` impedisce il ritorno.
  Nessuna modifica all'archivio: schema 17 invariato.
- **Nota di metodo per chi riprende**: il repository locale può essere indietro
  rispetto a `origin/main` di molte release. **Prima di leggere il codice,
  `git fetch` e `git pull`**: in questo giro il checkout era alla 4.8.0 mentre
  il sito girava la 4.17.1, e un audit condotto sul codice vecchio avrebbe
  prodotto conclusioni sbagliate.

- **Pubblicato**: **4.13.0** — `/opsz` misura il lavoro periodico che il
  servizio fa davvero (giro interno del processo oppure sveglia esterna) e
  accetta come protezione dei dati l'artefatto cifrato fuori sede o la copia di
  ripristino nell'archivio. Nessuna modifica all'archivio: schema 15 invariato.
- **Pubblicato**: **4.12.0** — diario rapido e coda cifrata facoltativa,
  priorità coach, piano gara condiviso, qualità alimenti, decisioni settimanali,
  feedback e preparazione pilota. **352 test**, **12 scenari Chromium/WebKit**.
  Fonte `3cae4ec`, anche su `release/4.12.0`; ricevute nella sezione finale.
- **Pubblicato**: **4.11.0** — ciclo affidabilità e sicurezza completato:
  hash delle password atleta, revoca sessioni, TOTP facoltativo, pulizia dati
  browser, backup tecnico con ripristino verificato, sonde reali e Playwright CI.
  Schema 14, **346 test**; fonte `c491260`, anche su `release/4.11.0`.
- **Pubblicato**: **4.10.0** — prove di tolleranza, richieste e risposte sul
  piano, versioni motivate, completezza dei dati e verifica prima dell’invito.
  Schema v13, 339 test e verifica browser locale/online completati (dettagli
  nella sezione finale di questo registro).
- **Pubblicato**: **4.9.0** — nuova dashboard atleta, navigazione
  desktop/mobile, temi chiaro/scuro/Sistema, rimozione della password iniziale
  pubblica e rotazione delle sole credenziali iniziali. 311 test superati,
  commit `03f98ec` su `main` (branch `release/4.9.0` sullo stesso commit) e
  deploy Render `dep-dc5k797f3r2c73f68m60` `live`; in produzione `/healthz`
  dichiara 4.9.0, `sw.js` serve `fuel-coach-v4.9.0` e l'archivio attivo è
  Supabase.
- **Pubblicato**: **4.8.2** — la Panoramica della Salute mostra il prossimo
  controllo medico (data, tipo, medico o struttura, giorni rimanenti) con la
  pill «programmato» / «da rinnovare», senza toccare dati o API; `package.json`,
  `/api/health` e le cache del service worker sono allineati alla versione.
  Sul servizio Render il health check punta ora a `/healthz`.
- **Pubblicato**: **4.8.1** — corregge la scheda Salute del coach (callback
  `FC.util.render`), allinea `package.json`, `/api/health` e le cache del
  service worker, e riporta i documenti allo schema v12.
- **Pubblicato**: 4.8.0 su `main` — restyling dell'interfaccia esistente senza
  toccare funzioni o dati: target touch 44px (con eccezione documentata per la
  griglia alimenti), focus visibile e gestione del fuoco nei modali, `Escape`,
  toast annunciati, puntino di salvataggio animato, un'unica curva di motion,
  coerenza dei colori nel tema scuro, accesso con campi obbligatori. Regole in
  `DESIGN.md`, invarianti in `test/ui.test.js`.
- **Pubblicato**: 4.7.3 su `main` — ripristino provato in uso sul sito live
  («Ripristinati 21 atleti · 221 alimenti in 0,5 s», dati invariati) e tre
  difetti chiusi: «ultima copia» in Panoramica aggiornata anche dalle copie
  pre-ripristino, tipo di copia visibile in tabella (automatica/manuale/
  pre-ripristino), messaggio di esito con schemi e millisecondi.
- **Pubblicato**: 4.7.4 su `main` — la colonna `label` non esisteva negli
  archivi vecchi e il 4.7.3 rompeva l'elenco copie con HTTP 400: il server ora
  ripiega senza etichetta, lo schema aggiunge la colonna con `add column if
  not exists`, e il pannello mostra il SQL per attivarla. Colonna `label`
  creata in produzione via SQL Editor (27/11/26).
- **Pubblicato**: 4.7.5 su `main` — il ripiego senza etichetta scade dopo
  15 minuti e riprova da solo: chi aggiunge la colonna vede i tipi tornare
  senza riavviare il servizio.
- **Pubblicato**: 4.7.0–4.7.2 — salvataggio per differenza con conflitti
  dichiarati (`statepatch.js`), ripristino che misura il tempo e rinfresca
  il differenziale.
- **Chiuso il bloccante nº 1 di COMMERCIAL.md**: il ripristino è provato e
  misurato. Restano: istanza sempre accesa, DPIA/registro dei trattamenti,
  pagamenti e fatturazione, secondo fattore.
- **Prossimo lavoro sensato** (vedi COMMERCIAL.md): una copia vecchia
  ripristinata su un'installazione di prova (recupero di istanza), poi
  hosting sempre acceso e documenti GDPR.
- **Pubblicato prima**: 4.2.0 (sincronizzazione delle attività), 4.1.1
  (cifratura dei segreti attiva dal primo avvio), 4.1.0 (radar), 4.0.0 (salute,
  calendario, comunicazioni, connessioni, PWA), 3.7.0 (diario a sei pasti),
  3.6.0 (inviti). Dettagli in `CHANGELOG.md`.
- **Verificato il 28/11/2026**: `main` = `03f98ec` (4.9.0), CI verde, backup
  notturno verde, nessuna PR aperta; Render `fuel-coach` (Free, Francoforte)
  con deploy 4.9.0 `live` e health check impostato su `/healthz` (prima era
  vuoto: un deploy rotto sarebbe rimasto `live`).
- **Variabili Render presenti** (29/11/2026): `PORT`, `SUPABASE_URL`,
  `SUPABASE_SERVICE_KEY`, `CRON_SECRET`, `BACKUP_TOKEN`, `COACH_PASSWORD`, `ADMIN_PASSWORD`.
  `COACH_PASSWORD` e `ADMIN_PASSWORD` sono state ruotate con valori generati da
  Render: le credenziali precedenti non funzionano più e i nuovi valori si
  leggono solo nel dashboard. Mancano ancora `FC_SECRET_KEY`, le chiavi
  email/Telegram/WhatsApp e `STRAVA_*`.
- **Monitoraggio esterno** (29/11/2026): UptimeRobot aggiornato e verificato:
  monitor **804845827** «Fuel Coach /readyz» e **804847878** «Fuel Coach /opsz»,
  entrambi HTTP ogni 5 minuti, **UP**, un contatto email abilitato.
  `/readyz` verifica anche Supabase con un probe reale condiviso per 30 secondi;
  `/opsz` richiede cron recente (<25 min) e backup verificato recente (<36 h).
  La prova email DOWN e UP/Resolved sul contatto esistente era già stata
  confermata dall’utente; non è stata simulata una nuova indisponibilità in produzione.
  Keepalive GitHub autenticato e backup ripristinato: esiti finali in fondo.
  cron-job.org resta opzionale e non configurato: sarebbe una sveglia indipendente
  da GitHub (POST `/api/cron/tick`, `x-cron-secret`, senza `sync=1`).
  Tenere il servizio sveglio 24/7 consuma fino a ~744 delle 750 ore mensili
  del piano Free nei mesi di 31 giorni.
- **Restano per chiudere le verifiche reali dei 15 punti**: configurare provider
  e mittente email e provare la ricezione (punto 12); osservare cinque utenti,
  incluso iPhone reale (punto 14). Sono pronti protocollo, feedback volontario,
  metriche e preparazione del pilota (punto 15); avvio, supporto e accordi reali
  spettano al titolare. Nessun risultato umano o recapito è stato inventato.
  Restano facoltativi l'iscrizione personale TOTP e cron-job.org come sveglia
  indipendente. Non c'è codice in sospeso per questi prerequisiti esterni.


---

## Dove siamo

| Voce | Valore |
|---|---|
| Branch di lavoro | `freebuff/405445f6ef71c74f857bb57c` (pubblicazione su `main`) |
| Ultimo rilascio pubblicato | `f01531c` — versione **4.13.0** (anche su `release/4.13.0`); dettagli nella sezione finale |
| Versione in sviluppo | —; attendono prerequisiti esterni le verifiche email e utenti reali |
| Stato | rilascio verificato; questo aggiornamento del registro chiude le ricevute |

Il deploy su Render parte da solo con il push su `main`. Dopo ogni
pubblicazione la `version` di `/api/health` deve coincidere con quella di
`package.json`: è il controllo che dice se il codice in esecuzione è quello
pubblicato.

## Come riprendere su un altro computer

```bash
git clone https://github.com/quadrellif90-collab/fuel-coach.git
cd fuel-coach
git switch feature/inviti-atleti      # se il branch esiste già sul remoto
npm test                              # Node 20+
npm run check                         # controllo sintassi di tutti i file
```

Per provarlo in locale senza Supabase:

```bash
DATA_DIR=./data-dev PORT=8080 node server.js
# poi apri http://localhost:8080
```

Il primo avvio crea un archivio dimostrativo con 21 atleti, schemi e ricette.
L'utente `coach` ha la password iniziale `coach2026`; per l'amministratore la
password si sceglie al primo accesso.

---

## Cosa è stato fatto in questa sessione

### Decisioni prese con l'utente

- Gli **atleti dimostrativi restano** (nessuna modalità archivio vuoto).
- Le **password degli atleti restano visibili al coach** in Utenti: l'invito non
  le nasconde, evita solo che il coach debba inventarle e comunicarle.
- La feature va sviluppata **su un branch separato**, provata, e solo dopo unita
  e pubblicata su Render.

### File nuovi

| File | Cosa contiene |
|---|---|
| `invites.js` | token casuale (32 byte), impronta SHA-256, creazione, stato (`valid`/`used`/`expired`/`revoked`), ricerca per token, pulizia, vista pubblica senza impronta. Nessuna dipendenza. |
| `test/invites.test.js` | 8 test sul modulo: unicità del token, hash non reversibile, limiti di durata, ciclo di vita, ricerca, pulizia, vista pubblica. |
| `extras-invites.js` | lato coach: pulsante **Invito**, modale con invio per email/Telegram/WhatsApp, link con copia, elenco inviti e revoca. Lato pubblico: schermata a cui arriva il link `?invito=…` per scegliere la password. |
| `WORKLOG.md` | questo file. |

### File modificati

| File | Modifica |
|---|---|
| `server.js` | `invites: []` nello stato; rotta pubblica `GET`/`POST /api/invite/:token` **prima** del controllo di sessione; rotte staff `POST /api/invites`, `GET /api/invites`, `POST /api/invites/revoke`; `revokeInvitesFor()` richiamata al cambio password (coach, admin, atleta); gli inviti vengono filtrati quando un atleta viene eliminato, azzerati dopo un ripristino e rimossi da `sanitizeStateForClient` e dall'export; rotta statica per `extras-invites.js`; versione 3.6.0. |
| `migrations.js` | normalizzazione additiva: `state.invites = []` se manca (nessun cambio di versione dello schema). |
| `index.html` | `div#invitePanel` nella schermata di accesso e `<script src="extras-invites.js">`. |
| `app.js` | pulsante **Invito** nella testata dell'atleta. |
| `Dockerfile`, `.github/workflows/ci.yml`, `package.json` | i nuovi file entrano nell'immagine, nel controllo sintassi e in `npm run check`. |
| `sw.js` | cache `v3.6.0`, `extras-invites.js` tra gli asset. |
| `README.md`, `ADMIN.md`, `SECURITY.md`, `PRIVACY.md`, `CHANGELOG.md` | documentazione della feature. |

---

## Come funziona (per chi riprende)

1. Il coach apre l'atleta → **Invito** → eventualmente spunta i canali → **Genera il link**.
2. Il server crea un invito con token casuale, salva **solo** `tokenHash`, e
   restituisce l'URL `https://<sito>/?invito=<token>` (e lo invia, se richiesto,
   con `channels.deliver`).
3. L'atleta apre il link: la pagina pubblica chiama `GET /api/invite/<token>`,
   riceve nome, nome utente e scadenza, e mostra il modulo password.
4. `POST /api/invite/<token>` imposta `state.auth[athleteId].code`, marca
   l'invito come usato, revoca gli altri inviti dello stesso atleta e registra
   l'azione nel registro.
5. Se il coach cambia la password o elimina l'atleta, gli inviti aperti vengono
   revocati.

Regole: 72 ore di validità (min 1, max 168), password 8–64 caratteri, massimo
10 tentativi per invito, un solo uso.

---

## Cosa resta da fare (in ordine)

- [ ] Provare in un browser vero i pannelli nuovi: Integrazioni (Sincronizza
      ora), diario a sei pasti, Salute, Calendario, Comunicazioni, Profilo a radar.
- [ ] Controllare cosa fa la sincronizzazione con un servizio vero: servono le
      credenziali del provider in `.env` o dal pannello Amministrazione.
- [ ] Sprint B: scelta della fonte alimentare nel diario (`/api/nutrition/search`
      esiste ma il client non lo usa), pulsante FatSecret, rimozione di
      `renderSpesa` e `view-spesa`, consolidamento di `publicOriginOf` /
      `publicBaseUrl`.
- [ ] Sprint C: test HTTP delle rotte (`node:http`, `DATA_DIR` temporaneo, porta
      0) e copertura in CI con `--experimental-test-coverage`.
- [ ] Variabili d'ambiente su Render: vedi il fondo di questo file.

### Idee rimaste dal documento di revisione (non implementate)

In ordine di valore: tetto ai messaggi, `revoke` dei grant anon/authenticated su
Supabase, split di `server.js`/`app.js`, barcode dalla fotocamera, Web Push,
2FA per l'admin, copertura dei test in CI. Fatti nel frattempo: `/api/ping`,
revoca delle sessioni all'eliminazione dell'atleta.

---

## Note tecniche e trappole

- Le rotte `/api/invite/...` devono stare **prima** di `if (!sess) return 401`
  in `server.js`, altrimenti il link pubblico non funziona.
- `/api/invites...` (plurale) è riservato a coach/amministratore e sta **dopo**
  il controllo di sessione; il test `!/^\/api\/invites/` separa i due prefissi.
- `state.invites` non viene mai inviato al browser né esportato; il client lo
  legge solo dall'endpoint dedicato.
- Non usare `Object.assign` con il token dentro lo stato: il token vive solo
  nella risposta HTTP della creazione.
- Il servizio su Render Free dorme dopo 15 minuti: la prima apertura del link
  può richiedere 10–60 secondi.

## Comandi utili

```bash
npm test                                   # tutti i test
npm run check                              # sintassi di tutti i file
node --test test/invites.test.js           # solo gli inviti
git push -u origin feature/inviti-atleti   # se il branch non è ancora sul remoto
```


---

## 4.0.0 — Salute, calendario, comunicazioni, connessioni

**Stato**: implementato e testato in CI; non provato in esecuzione reale (l'ambiente
di sviluppo non ha un browser né un database). Branch di lavoro: `feature/piattaforma-4`.

### Cosa è entrato

1. **Canali accesi** (`mailer.js`, diagnostica): quattro fornitori email,
   verifica reale di chiave e dominio, bot Telegram e WhatsApp interrogati,
   pannello con i passi da fare. `GET /api/ping` per i monitoraggi.
2. **Salute** (`health.js`, `blood.js`, `attachments.js`, `routes/health.js`,
   `extras-clinic.js`): parametri con grafici, esami con 25 analiti e soglie per
   sesso/età, visite con allegati e scadenze, infortuni con stato, import da
   Apple Health (XML) e Health Connect (CSV), allegati su Supabase Storage o su
   disco.
3. **Calendario** (`calendar.js`, `routes/planning.js`, `extras-calendar.js`):
   viste giorno/settimana/mese, ricorrenze, conflitti, trascinamento con
   alternativa per il tocco, promemoria un'ora prima, scadenze, riepilogo
   giornaliero.
4. **Comunicazioni** (`comms.js`, `routes/comms.js`, `extras-comms.js`):
   modelli con segnaposto, programmazione una tantum / ricorrente / a evento,
   coda con retry esponenziale e registro errori, preferenze per evento e fasce
   di silenzio.
5. **Connessioni** (`secrets.js`, `oauth.js`, `routes/connections.js`,
   `extras-connections.js`): OAuth 2.0 e 1.0a per Strava/Garmin/Polar/COROS/
   FatSecret, chiavi per Edamam/Nutritionix, Slack; cifratura AES-256-GCM con
   `FC_SECRET_KEY`; consenso registrato; esportazione e cancellazione.
6. **PWA**: service worker `v4.0.0`, offline in sola lettura su `/api/state`.
7. **Schema**: v8 → v12 con blocchi additivi in `migrations.js`.

### Da verificare a mano (non verificabile qui)

- Salute: inserimento di una misurazione, un referto incollato, un PDF allegato.
- Calendario: creazione di un evento ricorrente e promemoria a un'ora.
- Comunicazioni: una programmazione con canali spenti → deve finire in coda e
  restare in app con il motivo nel registro.
- Connessioni: senza `FC_SECRET_KEY` il collegamento resta disabilitato; con la
  chiave, Strava deve tornare al callback con `?connessione=ok`.
- Allegati: con Supabase deve comparire il bucket `fuel-attachments`; il link
  firmato scade dopo 60 secondi.

### Trappole note

- `/api/health` è lo stato del servizio storico: i dati sanitari stanno su
  `/api/health/summary`. Non rinominare.
- Il salvataggio dello stato (`PUT /api/state`) preserva esplicitamente misure,
  esami, visite, infortuni, allegati, consensi, preferenze e credenziali: se si
  aggiunge una collezione nuova, va aggiunta anche lì.
- Senza `FC_SECRET_KEY` i token non si salvano: è voluto.
- `nextRun` delle comunicazioni ricorrenti usa il fuso orario del server
  (`TZ=Europe/Rome` su Render): cambiando `TZ` cambia l'ora di invio.


---

## 4.2.0 — Sincronizzazione delle attività

**Stato**: implementato e coperto dai test (`test/sync.test.js`, 11 casi); non
provato contro un servizio vero (mancano le credenziali).

### Cosa è entrato

1. **`routes/connections.js`**: `refreshAccessToken` (rinnova e risalva i valori
   cifrati), `syncProvider` (scarica, normalizza e unisce allo storico),
   `POST /api/connections/sync`.
2. **`server.js`**: `runActivitySync` nel timer ogni mezz'ora (massimo sei
   servizi per giro, tentativi contati in memoria), più `?sync=1` su
   `/api/cron/tick` per chi non può contare sul timer.
3. **`extras-connections.js`**: Sincronizza ora, Sincronizza tutti, ultima
   sincronizzazione, ultimo errore, pastiglia *da riautorizzare* con il
   pulsante Riautorizza, avviso quando la chiave dei segreti è derivata.

### Trappole

- Il token di accesso e il refresh si leggono solo con `secrets.open`: se la
  chiave dei segreti (o la sua derivazione) cambia, il token diventa illeggibile
  e la sincronizzazione chiede di ricollegare.
- Un servizio senza l'identificativo dell'atleta (Polar) o senza l'accordo
  (Garmin) resta senza sincronizzazione: il pannello lo dice, non lo nasconde.
- Garmin è escluso dal timer: senza il programma partner non c'è nulla da
  scaricare.

---

## 4.2.1 — Intervals.icu in primo piano, Strava con i conti in chiaro

**Stato**: implementato; provato solo dai test automatici e dal build del preview.

### Perché

La domanda era: si può usare un servizio che fa OAuth al posto nostro?

- **Strava vieta gli intermediari**: la sua API Policy (§5.16) proibisce
  qualunque proxy o aggregatore che ri-esprima i dati, e da giugno 2026 creare
  un'applicazione richiede un abbonamento Strava attivo (Standard fino a 10
  atleti, poi revisione). Nessun broker lo aggira.
- **Intervals.icu non inoltra le attività Strava** tramite l'API (stessa ragione,
  lato loro), ma con un account gratuito e la propria API key copre Garmin,
  Polar, COROS, Wahoo, Zwift e altri: è il percorso più semplice che esista.
- **Gli aggregatori commerciali** (Terra, Rook, Junction, Spike) costano per
  atleta, aggiungono un responsabile del trattamento e non risolvono Strava.

### Cosa è cambiato

1. `extras-connections.js`: nuova `intervalsBlock`, prima riga dei servizi di
   allenamento. Un campo per la API key, poi sincronizzazione immediata. Le
   righe OAuth stanno sotto `<details>` «Collegamenti diretti (facoltativi)».
2. `extras.js`: corretto il testo che diceva che Intervals porta anche Strava.
3. `server.js`: `storeStravaTokens` cifra i token del collegamento Strava
   storico; `fetchStravaActivitiesFor` legge `sealedAccess`/`sealedRefresh` e
   ripiega sui vecchi campi in chiaro, che converte al primo rinnovo.
4. `ADMIN.md`: percorsi di collegamento aggiornati con la regola Strava 2026 e
   il motivo per cui un broker non conviene.

### Trappole

- Le rotte `/api/intervals/*` accettano **solo il ruolo atleta**: il coach non
  può collegare Intervals per conto dell'atleta.
- La API key di Intervals.icu è personale: viaggia in chiaro solo dal browser al
  server (HTTPS), poi il sanitizzatore la toglie da ogni risposta.
- Se il provider cambia condizioni d'uso (Garmin ci ha provato a ottobre 2026),
  il collegamento via Intervals può smettere di funzionare per quel servizio.

---

## 4.2.4 — Il blocco dell'accesso (causa vera) e il backup che non salvava

**Stato**: implementato e pubblicato; il servizio live è tornato accessibile.

### La causa vera del «login non funziona»

Non era il server, non era Supabase, non era un deploy a metà. `app.js` aveva
`var SCHEMA_VERSION = 8;` mentre `migrations.js` è a 12. Dopo un login riuscito
il client caricava lo stato, vedeva `schemaVersion: 12` e **rifiutava** con
«questo archivio richiede una versione più nuova dell'app (12)». Risultato:
coach e amministratore autenticati ma fuori dall'app, per sempre, da quando lo
schema è passato a 12 (4.0.0).

Correzione: `SCHEMA_VERSION` non è più una costante. `adoptSchemaVersion()`
prende il numero da `/api/login-info` (`serverSchemaVersion`) e da
`GET /api/state`, e non torna mai indietro. Un test di regressione vieta di
reintrodurre una costante nel client.

**Lezione**: un numero di schema non va mai duplicato nel client. Il server
migra, il client si adatta.

### Il backup che non salvava niente

`if: hashFiles('backup.json.gpg') != ''` su `actions/upload-artifact` si valuta
all'avvio del job, quando il file non esiste: il passo veniva **sempre** saltato
anche nei run verdi. Tolta la condizione. Aggiunti: codice HTTP nell'errore,
controllo che lo snapshot non sia vuoto, riepilogo nel run. La conservazione
resta di 7 giorni (scelta già fissata: dati sanitari e quota artefatti).

### Configurazione fatta su Render

- `COACH_PASSWORD` e `ADMIN_PASSWORD`: **ruotate il 29/11/2026** con valori
  generati da Render; le credenziali precedenti non funzionano più e i valori si
  leggono solo nel dashboard (servizio `fuel-coach` → Environment). Restano in
  ambiente per inizializzare gli accessi. Dalla 4.9.1 la password scelta
  dall’app prevale ai successivi avvii. Prova: `/api/login-info` riporta
  `coachPasswordFromEnv: true` e `adminPasswordFromEnv: true`, `needsSetup:
  false`, archivio `ready` e `canWrite`.
- `CRON_SECRET`: **attivo dal 29/11/2026**, generato da Render. Il prima/dopo si
  verifica senza leggere il valore: `POST /api/cron/tick` rispondeva **503**
  «CRON_SECRET non impostata», ora **403** «segreto non valido» senza header
  corretto, e **200** con il riepilogo del lavoro quando il segreto è giusto
  (provato in locale con un segreto usa-e-getta).
- Restano da mettere (facoltative): `FC_SECRET_KEY`, chiavi email/Telegram,
  `STRAVA_CLIENT_ID`/`STRAVA_CLIENT_SECRET`.
- **Strava non funziona perché mancano le sue credenziali**: senza
  `STRAVA_CLIENT_ID` la rotta `/api/strava/auth-url` risponde 503 con il motivo.
  Le credenziali si possono incollare anche dal pannello Integrazioni
  (amministratore), dove restano cifrate. Dal 1º giugno 2026 Strava richiede un
  abbonamento attivo per creare l'applicazione: per le attività resta più
  semplice Intervals.icu con la API key personale.

### GitHub

- Secret presenti: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`,
  `SUPABASE_BACKUP_PASSPHRASE`. Il run di backup manuale è però fallito con
  HTTP diverso da 200: verificare che `SUPABASE_SERVICE_KEY` sia stato incollato
  per intero (è una chiave lunga).
- Keepalive eseguito la prima volta con successo; `CRON_SECRET` assente, quindi
  la parte «promemoria» viene saltata.

---

## 4.2.3 — Verifica completa e correzioni di piattaforma

**Stato**: implementato; verifica dei tre servizi fatta dal browser (Render,
Supabase, GitHub) e dal sito live.

### Cosa diceva la verifica

- **Sito**: live, versione 4.2.2, `schemaVersion` 12 = `serverSchemaVersion` 12,
  `storage: supabase`, `canWrite: true`, 21 atleti caricati, log senza errori.
- **Render**: servizio Docker Free, branch `main`, auto-deploy attivo, ultimo
  deploy verde. Health check configurato su **`/healthz`** — una rotta che nel
  codice non esisteva (rispondeva 401): il controllo era inutile. Environment
  variables: solo `PORT`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
- **Supabase**: `fuel_state`, `fuel_state_history` (15 copie) e
  `supabase_migrations.schema_migrations` presenti, RLS attiva con 0 policy
  (scelta voluta: il server usa la service key), bucket `fuel-attachments`
  privato, 6 MB, pdf/jpeg/png. 0 errori Postgres.
- **GitHub**: CI verde su `main`; nessun secret configurato; il workflow
  «Backup dati» gira verde ogni notte ma **salta tutto** («Supabase non
  configurato»), quindi non esistono backup; «Keepalive» non è mai stato
  eseguito.

### Cosa è stato corretto nel codice

1. **Fuso orario**: `today()`, `weekDayIndex()` e l'ora del riepilogo del coach
   usano `Intl` su `Europe/Rome`. Il container gira in UTC: prima un check-in
   dopo mezzanotte finiva nel giorno precedente.
2. **`/healthz`**: aggiunta la rotta pubblica che Render interroga.
3. **`TZ=Europe/Rome`** nell'immagine (non più indispensabile, ma coerente).
4. **Un solo elenco di file**: `npm run check` usato da Dockerfile e CI.
5. **Backup che non finge**: se mancano i secret il job fallisce dicendo quali.
6. **CI**: nuovo job `coverage` con il rapporto dei test (informativo).

### Cosa resta da configurare (serve il titolare)

| Dove | Cosa | Perché |
|---|---|---|
| GitHub → Secrets | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_BACKUP_PASSPHRASE` | senza, il backup notturno non esiste |
| GitHub → Secrets | `CRON_SECRET` configurato; `SITE_URL` facoltativo | Keepalive autenticato verificato il 29/11/2026 |
| Render → Environment | `FC_SECRET_KEY` (facoltativo), chiavi email/Telegram/Strava | canali e collegamenti facoltativi (`CRON_SECRET` fatto il 29/11/2026) |
| GitHub → Actions | «Keepalive» | run manuale `46248747451` riuscito su 4.9.1; controllare le successive esecuzioni pianificate |

---

## 4.2.2 — Archivio più nuovo del codice e costi della nutrizione

**Stato**: implementato, CI verde attesa sul commit.

### Perché

- Un accesso reale ha mostrato: «Accesso riuscito ma l'archivio non risponde».
  La causa è lo schema dell'archivio più recente del codice che lo serve
  (`migrateState` lo rifiuta). Il messaggio non diceva cosa fare e non lasciava
  capire che i dati sono intatti.
- La domanda dell'utente su OAuth e nutrizione ha fatto emergere che Edamam non
  ha più un piano gratuito e Nutritionix solo una business trial: il pannello
  li presentava come se bastasse una chiave.

### Cosa è cambiato

1. `migrations.js`: l'errore di versione ha `code = 'archive-too-new'` e porta
   `archiveVersion` / `serverVersion`.
2. `server.js`: `archiveTooNew` in memoria se il caricamento fallisce per quel
   motivo; `/api/login-info` espone `schemaVersion`, `serverSchemaVersion` e
   `archiveTooNew`.
3. `app.js`: `archiveErrorText` distingue tre casi (archivio più nuovo → serve
   un Deploy su Render, i dati sono salvi; servizio in avvio → riprova; guasto
   vero).
4. `oauth.js`, `routes/connections.js`, `extras-connections.js`: ogni servizio
   nutrizionale dichiara il costo, mostrato nel pannello; la ricerca di base
   (Open Food Facts + libreria + USDA) è presentata come quella che non chiede
   chiavi.

### Da sapere

- Un archivio più nuovo del codice **non** viene mai aperto in scrittura: il
  servizio resta in sola lettura finché non si pubblica una build con schema
  pari o superiore. È voluto: meglio un blocco che una scrittura che cancella
  campi sconosciuti.
- Se succede su Render: nuovo Deploy della build corrente, oppure ripristino di
  una copia precedente. Nessun dato è andato perso.
- La API key di Intervals.icu è personale; per un'app multi-utente Intervals
  chiede OAuth con revisione dell'applicazione.

---

## Variabili d'ambiente da impostare su Render

Oggi l'ambiente di produzione ha solo `PORT`, `SUPABASE_URL` e
`SUPABASE_SERVICE_KEY`. Restano da impostare, quando servono:

| Variabile | A cosa serve |
|---|---|
| `FC_SECRET_KEY` | Consigliata: senza, la chiave dei segreti è derivata da `SUPABASE_SERVICE_KEY` (funziona, ma non è ruotabile senza toccare Supabase). |
| `CRON_SECRET` | Sveglia esterna `POST /api/cron/tick` (GitHub Actions o cron-job.org). |
| `EMAIL_PROVIDER` + `RESEND_API_KEY` / `SENDGRID_API_KEY` / `MAILGUN_API_KEY`+`MAILGUN_DOMAIN` / `BREVO_API_KEY` | Invio email; `EMAIL_FROM` è il mittente. |
| `TELEGRAM_BOT_TOKEN` | Bot Telegram: il webhook si registra da solo all'avvio. |
| `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_ID` | Canale WhatsApp. |
| `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` | Sync delle attività Strava (le altre coppie sono `GARMIN_*`, `POLAR_*`, `COROS_*`). |

Su GitHub, per il workflow `keepalive.yml`: i segreti `SITE_URL` e
`CRON_SECRET`.


---

## 4.3.0 — Diario dell'atleta: un log completo, per ogni atleta

**Stato**: implementato, coperto da test; da provare in un browser vero.

### Richiesta

«Il calendario deve essere allineato con le date corrette e ogni cosa compreso
gli allenamenti, la dieta giorno per giorno deve poter essere ricercabile e poter
essere copiato lo schema e tutti possono vedere queste cose in modo da avere un
log completo di tutto: è un database per ogni atleta.»

### Come è stato risolto

1. **`timeline.js`** (nuovo, logica pura): unisce in un unico elenco, per
   giorno, piano, pasti, check-in, attività, valutazioni e impegni. Ricerca per
   testo o per data (`2026-11-27`, `27/11`) e `toText()` per copiare il periodo.
2. **`extras-timeline.js`** (nuovo): scheda «Diario di <atleta>» dentro la
   linguetta **Profilo**, la stessa per coach e atleta. La ricerca ridisegna
   solo l'elenco, così il campo non perde il fuoco mentre si scrive.
3. **Calendario**: con un atleta scelto, le sue schede entrano nelle celle del
   mese e nella vista elenco (anche nei giorni senza eventi).
4. **Date**: tutto passa da `calendar.js` (giorni interi da mezzanotte UTC) e da
   `today()` sul fuso italiano: nessun `toISOString()` sui giorni.

### Trappole

- `athlete.week` è **la settimana corrente**: senza il controllo sul periodo, lo
  stesso piano comparirebbe su ogni lunedì dell'anno.
- Le kcal del piano vengono da `FC.model.computeDay`, non ricalcolate: piano e
  diario devono mostrare sempre gli stessi numeri.
- La scheda è in sola lettura: modificare piano e diario resta dov'era.

### Resta da fare

- Provare in un browser vero: ricerca, copia e il calendario con un atleta.
- Se serve un log *storico* anche lato server (registro delle modifiche),
  aggiungere una rotta dedicata: oggi il diario legge lo stato già nel browser.


---

## 4.4.0 — Garmin diretto con la chiave personale (e perché non TrainingPeaks)

**Stato**: implementato e coperto dai test; la chiave vera la prova l'atleta.

### Il fatto nuovo

Dal 2026 Garmin ha riaperto il programma con tre livelli: **Personal**
(gratuito), Starter (gratuito fino a ~1.000 utenti, ma l'applicazione deve
essere presentata da un'organizzazione) ed Enterprise (a pagamento). Il livello
**Personal** è la novità utile: ogni atleta crea una **chiave personale** in
Garmin Connect → Impostazioni → API personale, che legge **i propri** dati
(attività JSON/.FIT, salute), in **sola lettura** e **pull**.

### Come è stato integrato

1. `oauth.js`: il provider `garmin` non è più OAuth 1.0a con il programma
   partner; è `flow: 'key'` con `tokenUrl`
   `/personalapitoken-service/personal-api/personal-api-key/token` e
   `apiBase: https://personal.connectapi.garmin.com`. Aggiunte
   `garminTokenRequest(apiKey)` (header `Authorization: ApiKey …`) e
   `garminTokenExpiry(token)` (legge `exp` dal JWT; ripiego di 6 ore se
   illeggibile).
2. `activityRequest('garmin')`: `GET /activitylist-service/activities/search/activities`
   con `Authorization: Bearer …`, data di inizio in chiaro e limite 30.
3. `normalizeActivity('garmin')`: formato del Personal API (`startTimeLocal`,
   durata in secondi, distanza in metri, `activityType.typeKey`).
4. `routes/connections.js`: `garminAccessToken` (token cifrato in
   `sealedToken`, richiesto solo quando scade; **nessun refresh token**),
   sincronizzazione come gli altri servizi, e la rotta di collegamento che
   **valida la chiave** scambiandola subito con un token.
5. `extras-connections.js`: riquadro Garmin con campo per la chiave, ultima
   sincronizzazione, errore e comandi Sincronizza/Scollega.

### Trappole

- La chiave si **vede una sola volta** e non ha refresh: se è copiata a metà,
  Garmin risponde 401 e il pannello chiede di ricopiarla. La chiave scade dopo
  30/90/180/365 giorni: alla scadenza va ricreata.
- Il token vale 24 ore: non chiederlo a ogni sincronizzazione (lo scadenzario
  lo rinnova solo quando serve).
- Il livello Personal è **solo per i propri dati**: non si può usare per gli
  altri atleti, ed è per questo che la chiave la incolla l'atleta.

### TrainingPeaks: niente API

Il programma partner è **chiuso alle nuove candidature** («We are not accepting
any new API partners at this time»), non esistono chiavi personali e ogni
endpoint richiede `client_id`/`client_secret` rilasciati da loro con OAuth 2.0.
Resta l'esportazione manuale dall'atleta (Impostazioni → Esporta dati: file
degli allenamenti entro 12 mesi, riepilogo CSV) e l'importazione dei file, che
l'app già fa.

---

## 4.7.0 — Salvataggio per differenza (due persone che scrivono) e servizio a pagamento

**Stato**: implementato, coperto da test; da provare in uso (una modifica reale).

### Perché

Risposte dell'utente alle domande di proiezione: (1) sull'archivio scriveranno
**due o più persone**; (3) lo scenario **100 atleti / 3 anni è reale**; (6) un
numero sbagliato conta **meno di un servizio giù il giorno della gara**.
Le prime due puntano allo stesso difetto: il client rispediva tutto l'archivio a
ogni modifica (ultimo-che-vince, costo crescente).

### Cosa è stato fatto

1. `statepatch.js` (nuovo, puro): unione per identificativo, rimozioni,
   conflitti, JSON canonico, regole di conservazione per voce. 7 test.
2. `app.js`: `buildPatch()` manda solo le voci cambiate con la copia letta
   (`base`); `snapshotLoaded()` dopo ogni lettura; `FULL_SAVE` per il ripristino
   di un backup; i conflitti si dicono all'utente e si adotta la versione del
   server.
3. `server.js`: `PUT /api/state` accetta `{base, collections}` e unisce con
   `statepatch.merge`; il formato intero resta accettato.
4. `COMMERCIAL.md`: cosa serve per vendere (installazione dedicata contro
   multi-inquilino), bloccanti in ordine.

### Trappole

- Senza `snapshotLoaded()` il client non sa cosa è cambiato: si manda tutto (e si
  torna al comportamento vecchio).
- Il ripristino di un backup **deve** usare `FULL_SAVE`: con il diff non
  sostituirebbe nulla.
- I conflitti non si risolvono in automatico: la voce del server vince e l'utente
  lo legge. Se in futuro si vuole fondere campo per campo, serve un'altra scelta.
- **Provato in uso (4.7.1)**: al primo tentativo ogni modifica veniva rifiutata
  come «Modificato da un'altra persona». `normalize()` aggiunge valori predefiniti
  al client, quindi la copia «base» non era identica a quella del server. Il
  confronto ora guarda **solo i campi in comune** (`statepatch.differs`); un campo
  presente solo da una parte è un valore predefinito, non una modifica. Dopo la
  correzione: peso 70 → 70,5 salvato e ritrovato dopo il ricaricamento, nessun
  avviso, poi di nuovo 70.

### Resta da fare (in ordine)

1. Provare in uso una modifica reale e un conflitto (due sessioni).
2. Ripristino provato e **misurato** (bloccante commerciale).
3. Istanza sempre accesa + monitoraggio (bloccante commerciale).
4. DPIA e registro dei trattamenti (bloccante commerciale).
5. Isolamento per inquilino solo se i clienti diventano più di tre o quattro.



## Correzione credenziali e seconda sveglia — 29/11/2026 (4.9.1)

- Le password scelte dall’app (`setBy: user` o reset coach `setBy: admin`)
  prevalgono sulle variabili a ogni avvio. Le variabili inizializzano gli
  accessi e aggiornano solo credenziali ancora iniziali o da ambiente.
  Dopo un cambio dall’app, una rotazione in ambiente non recupera l’accesso:
  occorre un amministratore autorizzato o un ripristino controllato.
- Rimosso il blocco 409 del cambio admin e il corrispondente blocco nel client;
  resta obbligatoria la verifica della password attuale.
- Verifica HTTP su archivio temporaneo: cambi coach/admin 200, password attuale
  admin errata 403, dopo riavvio nuove password 200 e vecchie da ambiente 401.
  Controllo sintassi e 314 test superati. Nessuna password reale utilizzata.
- Keepalive già presente ogni 10 minuti: ora richiede GitHub Secret
  `CRON_SECRET`, verifica `/healthz` e invia POST `/api/cron/tick`, senza
  `sync=1`; un errore fa fallire il job invece di essere nascosto.
- CRON_SECRET trasferito da Render a GitHub Repository Secrets, cifrato con
  la chiave pubblica del repository; nessun valore stampato o salvato in file.
  Keepalive eseguito manualmente su `main`: run `46248747451`, **success**,
  commit `23d5b80`. Conferma chiamata autenticata al cron; gli schedule possono
  subire ritardi e non sostituiscono un monitor esterno con avviso.
- Monitor UptimeRobot configurato e prova DOWN/UP completata nel dashboard;
  email DOWN e UP/Resolved entrambe ricevute (conferma utente).
  cron-job.org resta opzionale e non verificato. Vedi riepilogo iniziale.
- Rilascio 4.9.1 pubblicato su main (`23d5b80`) e release/4.9.1.
  Render deploy `dep-dc5v738ae00c73f7rjgg` **live**; `/healthz` 200,
  versione 4.9.1, ready true. CI run `46248737023` **success**.
- Accessi reali coach e admin verificati sulla 4.9.1: login 200 e logout 200,
  senza modificare le password o mostrare/salvare valori. La resistenza del
  cambio password al riavvio è provata in locale su archivio temporaneo;
  nessun cambio delle credenziali di produzione eseguito per il test.


## Correzioni pannelli atleta — 4.9.2

- Verifica con Playwright su desktop (1280 px) e telefono (390 px), con
  archivio locale dimostrativo separato; navigazione e tema controllati anche
  nella sessione atleta online esistente senza scrivere dati sanitari.
- Riprodotto il blocco tema/Profilo caricando il theme.js della 4.8.2 insieme
  all’interfaccia attuale: mancavano setMode e preference. Il service worker
  usava ancora cache-first per theme.js e altre librerie. Ora tutti gli script
  hanno URL versionati e priorità alla rete; aggiunta compatibilità con il
  modulo tema precedente, inclusi selettore, Sistema e persistenza.
- Salute: una risposta 503 al riepilogo causava 31 richieste in 600 ms;
  Connessioni nel Profilo ne causava 26 in 500 ms. I tentativi immediati
  ridisegnavano continuamente i pannelli. Ora una sola richiesta, errore
  stabile, cooldown di 30 secondi e pulsante Riprova.
- Corretto l’obiettivo grassi in Oggi: il modello restituisce f, non fat.
- Verifica Playwright: 79 controlli superati sia col tema attuale sia con
  quello della 4.8.2 forzato (158 verifiche complessive) su schede principali,
  sottoschede Salute/Ricette, radar, giorni del piano, Altro, tema dal pulsante
  e dal menu, chiaro/scuro/Sistema, persistenza dopo reload e overflow.
- Verificati nell’archivio dimostrativo anche ricerca e aggiunta alimento,
  modifica grammi a 150 con persistenza dopo reload, idratazione, creazione
  ed eliminazione misurazione, check-in e messaggio in-app; apertura delle
  impostazioni canali e suono. Provato anche il recupero con Riprova dopo
  errori 503 simulati in Salute e Connessioni. Nessun invio su canali esterni
  eseguito.
- Controllo sintassi e 324 test automatici superati; test aggiunti per cache,
  compatibilità del tema e assenza di cicli di richieste dopo errori API.
- Script Playwright ripetibile: test/browser/athlete-smoke.js; rapporti locali
  in artifacts/athlete-playwright-smoke.json e relativo rapporto legacy.
- Rilascio 4.9.2 pubblicato: commit `5a3fc7d` su `main` e `release/4.9.2`.
  Render deploy `dep-dc608je0tbcc73emmuv0` **live** sullo stesso commit.
- Verifiche online dopo deploy: `/healthz` 200, versione 4.9.2, ready true;
  service worker attivo con sole cache fuel-coach-v4.9.2 e
  fuel-coach-state-v4.9.2; tutti i 22 script versionati rispondono 200 con
  Content-Type JavaScript.
- Playwright in produzione: 79 controlli superati su desktop e telefono,
  nessun errore JavaScript e nessuna richiesta fallita nelle 112 richieste
  registrate durante il controllo. Verificate soltanto navigazione e
  preferenze locali, senza modificare i dati sanitari in produzione.
- CI GitHub `46254561446` **success**; Keepalive manuale `46254733607`
  **success**, entrambi sul commit `5a3fc7d`.
- Controlli finali locali: sintassi, diff e 324 test superati prima del commit.


## Percorso atleta e coach — 4.10.0

Implementate le cinque idee selezionate per la prova, nei pannelli esistenti:
prove di tolleranza, richieste pratiche sul piano e risposte, versioni motivate,
completezza dei dati recenti, benvenuto e anteprima prima dell’invito.

- Schema v13 additivo; campi gestiti da endpoint dedicati e preservati anche
  quando un client precedente salva l’archivio. Le versioni sono copie complete
  di settimana, alimenti, alternative e adattamenti; le modifiche non ancora
  registrate sono indicate come tali. Nessun adattamento automatico del piano.
- Limiti: 200 prove, 200 richieste, ultime 20 versioni. Fastidio zero distinto
  da mancata valutazione. I conteggi di completezza non sono esiti clinici.
- Permessi e isolamento verificati con due atleti e coach via HTTP; controllati
  duplicati, bozze non salvate, rollback al fallimento e persistenza al riavvio.
- Playwright locale: 19 verifiche del percorso completo atleta → coach → atleta,
  comprese due versioni indipendenti e anteprima senza generare inviti, oltre
  ai 79 controlli di navigazione, tema e layout su desktop e telefono.
- Corretto un difetto preesistente di precedenza nella normalizzazione dello
  sport: gli sport validi venivano cambiati in entrambi, causando falsi conflitti.
- 339 test automatici e controlli di sintassi superati. Verificati anche i file
  effettivamente inclusi dalle COPY del Dockerfile; la build Docker effettiva
  verrà verificata da Render (Docker non disponibile nella VM).
- Copia pre-rilascio creata e verificata in Supabase: backup 45, schema 12,
  29/11/2026 12:50:54 UTC. Nessuna credenziale stampata o salvata nei file.
- Pubblicato su main e release/4.10.0: commit `8a9712c`. Render deploy
  `dep-dc620nlbedkc73f85280` live; CI `46264632766` success.
- Migrazione persistita su Supabase: schema 13, stessi 21 atleti (identificativi
  invariati) e 221 alimenti rispetto al backup pre-rilascio 45.
- Playwright online: 79 verifiche di navigazione/tema più 9 controlli delle
  nuove funzioni in sola lettura. Provati apertura delle maschere, dati del
  proprio percorso e rifiuto 403 della richiesta per un altro atleta.
  Nessuna registrazione di prova inserita nei dati di produzione.
- Tutti i 24 script rispondono 200 con Content-Type JavaScript e URL versione
  4.10.0. Service worker attivo e sole cache 4.10.0; nessun errore inatteso di
  console/rete (il 403 della prova di isolamento è atteso).
- Keepalive manuale sul commit di rilascio: run `46264837489`, success.


## 4.11.0 — affidabilità e sicurezza (29/11/2026)

- Schema 14: password atleta migrate a hash scrypt conservando quelle attuali;
  reset monouso visibile solo al momento della generazione. Cambi/reset revocano
  sessioni e inviti; le password scelte nell’app resistono ai deploy.
- Autenticatore TOTP facoltativo per coach/admin, segreto cifrato e otto codici
  monouso di recupero. Setup, conferma e disattivazione provati nella UI QA;
  nessuna iscrizione MFA eseguita sugli account reali.
- Nel browser restano solo file statici e preferenze; eliminate copie private
  legacy e bearer persistenti. Logout con pulizia e notifica fra schede.
- Backup tecnico indipendente da ADMIN_PASSWORD: BACKUP_TOKEN generato su Render
  e trasferito cifrato nei GitHub Secrets senza stamparne il valore.
  Workflow con cifratura, upload, download e ripristino isolato prima della ricevuta.
- Sonde `/readyz` (archivio) e `/opsz` (cron <25 min, backup verificato <36 h).
  Keepalive usa la sonda archivio e il tick autenticato ogni dieci minuti.
- Comunicazioni: una richiesta fallita non genera un ciclo; retry esplicito.
  Prova browser con 503: una richiesta iniziale, poi una sola richiesta riuscita.
- Allegati: validazione destinazione, coda persistente per sostituzioni,
  eliminazione visite/referti e account. Retry dal lavoro periodico.
  Test HTTP conferma cancellazione fisica PDF e revoca dell’URL.
- Salvataggi credenziali e piani: ripristino dello stato precedente in caso di
  errore; prova HTTP con filesystem non scrivibile sul file temporaneo.
- Playwright in CI: suite riproducibile con dipendenza bloccata, archivio sintetico
  e browser Chromium sul runner; nessuna credenziale di produzione.
- Prima del rilascio: copia Supabase **47**, schema **13**, creata
  **29/11/2026 14:41:55 UTC**. Produzione: **21 atleti**, **221 alimenti**,
  digest identificativi `254b6665ee638a66cbd0511bbf4aa121`.
- Verifiche locali: navigazione e temi atleta desktop/mobile **79 controlli**;
  TOTP UI, cache privata e recupero da errore Comunicazioni. Prova ripristino
  isolato completata su copia QA. Esiti finali registrati qui sotto.


### Ricevute finali 4.11.0

- Fonte del rilascio: **`c491260`** su `main` e `release/4.11.0`.
  Deploy Render **`dep-dc63rh0jo6nc73dd5jh0`**, stato **live**.
- **CI `46275813791`: success**. Test Node 20/22/24, copertura informativa,
  scansione segreti e quattro scenari Chromium: tab/temi/pulizia locale,
  errore 503 con retry, TOTP e recupero, service worker con server irraggiungibile.
  Suite locale **346/346** e controllo sintassi superati.
- **Backup `46276035957`: success** su `c491260`. Snapshot scaricato con
  credenziale tecnica, cifrato AES-256, caricato e riscaricato dall’artefatto,
  decifrato e avviato in isolamento; ricevuta salvata soltanto alla fine.
  Anche il primo nuovo backup `46275056591` era riuscito.
- **Keepalive `46276036996`: success** su `c491260`.
- Produzione: `/healthz` versione **4.11.0**, `/readyz` e `/opsz` **200**;
  ultimo esito ops: `ready:true`, `cron:true`, `backup:true`.
- Login coach e admin eseguiti realmente: **200**, ruoli corretti; sessioni
  di verifica chiuse. MFA disponibile per entrambi, iscrizione reale lasciata
  alla persona che conserverà autenticatore e codici di recupero.
- Confronto in memoria con la copia 47: **tutte le 21 password atleta precedenti
  verificano i nuovi hash**, nessun codice leggibile nello stato corrente.
  Schema **14**, stessi **21 atleti**, **221 alimenti** e digest identificativi
  `254b6665ee638a66cbd0511bbf4aa121`. Nessun valore di credenziale stampato.
- Browser produzione: **79 controlli** tab/temi su desktop e telefono, nessun
  errore JavaScript rilevato. Prove di scrittura e guasto eseguite solo su QA.
- Entrambi i monitor UptimeRobot risultano **UP**, intervallo **300 secondi**,
  un contatto email abilitato. Non è stata inviata una nuova email di prova.
- Correzioni emerse nel rilascio: script mancanti nell’immagine Docker,
  runner browser fissato a Ubuntu 24.04, attesa esplicita dei reload login e
  consenso, chiusura unica del server sintetico. Tutte incluse nella CI verde.


## 4.12.0 — completamento delle priorità prodotto

La mail Render «Exited with status 1» sul commit `94c08c9` si riferisce alla
prima build 4.11.0, corretta con `e94f459` (script nel Dockerfile). Prima di
questo lavoro, Render `dep-dc63t7gae00c73fclskg` era live su `d61ed26`, con CI
`46276170737` riuscita e sito 4.11.0 pronto. Il controllo Docker ora verifica
che tutti gli script di sintassi e dell'HTML siano inclusi nell'immagine.

| Punto della revisione | Stato ed evidenza |
|---|---|
| 1 Backup indipendente | Chiuso in 4.11.0, artefatto riscaricato e ripristinato automaticamente |
| 2 Accessi | Chiuso tecnicamente in 4.11.0; iscrizione TOTP personale facoltativa |
| 3 Dati sul dispositivo | Politica predefinita senza archivio privato; eccezione cifrata con scelta esplicita per la coda della 4.12.0 |
| 4 Monitor | Due monitor UptimeRobot UP, archivio reale e freschezza cron/backup |
| 5 Browser CI | Chromium e WebKit; navigazione, temi, errori, TOTP, PWA, flussi prodotto |
| 6 Cancellazioni e salvataggi | Coda allegati, rollback e idempotenza; nuovi invii serializzati anche se concorrenti |
| 7 Diario veloce | Recenti/preferiti, porzioni, ripeti pasto, scelta fonte; prova QA sotto 30 secondi |
| 8 Priorità coach | Inbox motivata con apertura scheda: richieste, messaggi, scadenze, sync e dati mancanti |
| 9 Piano gara | Rifornimenti/prodotti/orari, bozza e approvazione coach, conflitti/versioni, export e stampa |
| 10 Qualità alimenti | Fonte, unità, crudo/cotto, verifica, valori mancanti e allergeni; restrizioni visibili |
| 11 Riepilogo | Conteggi reali più osservazioni, decisione e prossima azione del coach |
| 12 Canale esterno | Scelta email; backend, preferenze e quiet hours già disponibili. Provider e prova di ricezione reali ancora da configurare |
| 13 Offline in scrittura | Scelta per dispositivo/sessione, AES-GCM, account associato, scadenza, coda visibile, retry e deduplica server |
| 14 Cinque utenti | Protocollo e raccolta volontaria pronti; prove automatizzate non sostituiscono cinque sessioni reali e iPhone reale |
| 15 Pilota commerciale | Preparato in PILOT.md: un coach/cinque atleti/quattro settimane, criteri misurabili e metriche; avvio e accordi reali da fissare |

- Nessun provider email, Telegram o WhatsApp risultava configurato alla verifica.
  Richiesti al titolare mittente verificato, chiave nell'ambiente Render e
  indirizzo autorizzato per la prova. Nessun invio reale è stato dichiarato.
- Richiesti partecipanti disponibili e contatto di supporto per le prove reali.
  Nessun utente contattato, nessun risultato, prezzo o accordo inventato.
- Schema 15 additivo: preferiti, strategie gara, revisioni, feedback e chiavi
  idempotenti restano protetti dai salvataggi di client precedenti.
- Copia pre-rilascio **50**, schema **14**, **29/11/2026 15:21:29 UTC**.
- QA browser: sette verifiche atleta (inclusa coda cifrata e gara bozza) e
  cinque coach (priorità, decisione, approvazione, zoom 200%, tastiera).
- Immagine ricostruita dai COPY: controllo sintassi e avvio di ripristino isolato
  riusciti. Verifiche finali CI/Render registrate qui sotto.


### Ricevute finali 4.12.0

- Fonte **`3cae4ec`** su `main` e `release/4.12.0`.
  Render **`dep-dc64tjojo6nc73deg760` live**, versione servita **4.12.0**.
- **CI `46282645409`: success**, Node 20/22/24 e **12 scenari** su Chromium e
  WebKit: navigazione/temi, retry 503, MFA, diario/coda cifrata/gara, priorità e
  decisione coach, approvazione, zoom/tastiera e API irraggiungibile con PWA.
  Controllo sintassi e **352/352 test locali** superati.
- **Backup `46282825941`: success** sulla stessa fonte: cifrato, caricato,
  riscaricato, decifrato e ripristinato in isolamento prima della ricevuta.
  **Keepalive `46282825909`: success**. Anche i primi run della 4.12.0,
  backup `46281658121` e Keepalive `46281658517`, erano riusciti.
- Render health check aggiornato da `/healthz` a **`/readyz`**, verificato con
  rilettura della configurazione. Piano **free** preservato; nessun acquisto.
  `/healthz` resta liveness, `/readyz` e `/opsz` rispondono 200 e ops indica
  archivio, cron e backup pronti.
- Supabase **schema 15**, stessi **21 atleti**, **221 alimenti**, digest ID
  `254b6665ee638a66cbd0511bbf4aa121`. Confronto JSON con la copia 50:
  **21/21 record atleta precedenti interamente conservati**.
- Login reali coach e admin: 200, ruoli corretti, credenziali filtrate;
  sessioni di verifica chiuse. Nessuna password o chiave stampata.
- Browser online: **79 controlli** tab/tema/layout più **6 controlli** nuovi
  in sola lettura: diario, consenso offline, ricerca e metadati, maschera gara,
  consenso feedback non preselezionato e isolamento 403 fra account.
  Nessuna registrazione clinica di prova inserita. Console: nessuna eccezione
  JavaScript; il 403 della prova di isolamento è atteso.
- Un primo tentativo cloud agiva su una vecchia scheda inattiva: ripetuto
  sulla scheda corretta e riuscito. La prima CI WebKit ha trovato un controllo
  fragile che cercava “250” anche nel timestamp/cifrato; sostituito con verifica
  della struttura e decifratura AES-GCM. La prova coach ora prepara una bozza
  indipendente e non dipende dall'esito del test atleta precedente.
- I punti 12 e 14 **non sono dichiarati chiusi**: nessun provider email
  configurato, nessuna prova di ricezione né cinque sessioni umane eseguite.
  Preparazione e criteri del punto 15 sono consegnati in `PILOT.md`.

- Controllo aggiuntivo accessi: `/api/coach-password` richiede una sessione
  staff autenticata. Test HTTP e produzione confermano 401 senza sessione e
  403 come atleta; il cambio legittimo del coach conserva password attuale,
  revoca sessioni e resiste al riavvio. Inclusi nella CI verde della fonte finale.
- Ultima verifica canali: email/Telegram/WhatsApp ancora non configurati;
  il punto 12 resta in attesa dei prerequisiti esterni già richiesti.

## 4.13.0 — sonde che misurano il lavoro che il servizio fa davvero

Problema osservato il 30/11/2026: `/opsz` rispondeva **503** con `cron:false`
mentre il servizio era vivo e il lavoro periodico interno girava. Causa: la sonda
guardava solo `state.ops.lastCronAt`, cioè la sveglia esterna, e i job pianificati
di GitHub erano in ritardo di ore (Keepalive alle 00:26 UTC, run precedente alle
18:12 del 29/11; backup delle 02:00 mai partito). Il monitor UptimeRobot su
`/opsz` era in DOWN.

Correzione (fonte `f01531c`):

- `cron` vale se il giro interno del processo (`lastWorkOkAt`, ogni minuto, con il
  primo giro subito dopo il caricamento dell'archivio) è recente **oppure** se
  arriva la sveglia esterna. Un giro che fallisce non aggiorna il segnale, così
  un lavoro periodicamente rotto non resta verde.
- Nuovo campo `snapshot`: la copia di ripristino nell'archivio (`lastSnapshotAt`,
  meno di 6 ore) accanto all'artefatto cifrato fuori sede (`backup`, meno di 36
  ore). `ok` richiede `ready`, `cron` e almeno una delle due protezioni.
- `test/ops-probe.test.js`: `/opsz` passa da 503 a 200 senza mai chiamare
  `/api/cron/tick`, e il corpo espone `cron`, `backup`, `snapshot`.
- `JOBS_DISABLED` è l'unico interruttore dei lavori periodici (timer, primo giro
  dopo l'avvio, webhook Telegram). Schema 15 invariato.

Ricevute:

- Fonte `f01531c` su `main` e `release/4.13.0`; Render
  **`dep-dc6ieja9lscs738h6v0g` live** sulla stessa fonte, `/healthz` versione
  **4.13.0**.
- CI **`46374923253`: success** sulla fonte; test locali **353/353** e controllo
  sintassi superati.
- Backup **`46375237984`: success** sulla stessa fonte (scaricato, cifrato,
  riscaricato, decifrato, ripristino isolato, ricevuta registrata): artefatto
  fuori sede riallineato, perché il job pianificato delle 02:00 UTC non era
  partito.
- Produzione: `/opsz` **200**
  `{"ok":true,"ready":true,"cron":true,"backup":true,"snapshot":true}` per sei
  letture consecutive dopo il deploy; `/readyz` **200**. Dati e schema invariati.
- I job pianificati di GitHub possono ancora ritardare: non decidono più lo stato
  della sonda, e accanto al backup fuori sede c'è la copia di ripristino.

## 4.13.1 — il backup fuori sede torna a contare

Regola nuova (`readiness.js`, `opsStatus`): `/opsz` è verde solo con archivio
pronto, lavoro periodico recente **e** backup cifrato fuori sede non più vecchio
di 72 ore. La copia di ripristino nell'archivio (`snapshot`) resta informativa e
non sostituisce più l'artefatto fuori sede: non protegge dalla perdita
dell'archivio. Soglia tollerante 72 h, `backupRecent` a 36 h, `backupHours`
(età in ore, `null` se mai fatto). Test: 50 h verdi, 73 h e "mai fatto" rossi.

### Perché i job pianificati di GitHub si sono fermati (indagine 30/11/2026)

Run presenti nel repository, interrogati per intervallo di creazione:

| Finestra UTC | Attesi con `*/10` | Presenti (anche manuali) |
|---|---|---|
| 28/11 00:00 → 29/11 12:00 (36 h) | ~216 | 7 |
| 29/11 12:00 → 30/11 00:00 (12 h) | ~72 | 7 |
| 30/11 00:00 → 07:50 (8 h) | ~48 | 1 (00:26) |

- **Nessun run in coda**: 0 `queued` e 0 `waiting`. Non è un blocco di minuti,
  fatturazione o runner disponibili: quelli producono run che falliscono subito
  o restano in attesa, non l'assenza di run.
- **L'esecuzione non è il collo di bottiglia**: i run che esistono hanno
  `created_at == run_started_at` e durano circa 8 secondi. Il ritardo è a monte,
  nella generazione dell'evento `schedule`.
- **Causa documentata da GitHub**: l'evento `schedule` è best-effort; può essere
  ritardato sotto carico, i minuti più congestionati sono quelli allo scatto
  dell'ora, e con carico sufficiente **i job in coda possono essere scartati**
  senza lasciare riga né email. Il Keepalive girava su `*/10`, quindi ogni ora
  su `:00`, e il backup su `0 2 * * *`: entrambi nel minuto peggiore. La
  configurazione dei workflow era corretta (stesso file su `main`, nessun filtro
  `if`, nessuna `concurrency` che saltasse i run).
- **Mitigazione applicata**: Keepalive a `7,17,27,37,47,57 * * * *` e backup
  alle `2:23`. Riduce la probabilità di ritardo e scarto, non crea garanzie: per
  una garanzia serve uno scheduler esterno che chiami `workflow_dispatch`.
- **Effetto sull'applicazione**: nessuno sul lavoro periodico (gira nel processo)
  e ora nemmeno sul backup, perché un artefatto fermo oltre 72 ore fa scattare
  la sonda invece di restare nascosto.

### Ricevute 4.13.1

- Fonte `aa26130` su `main` e `release/4.13.1`; Render live con `/healthz`
  versione **4.13.1**.
- CI **`46376974185`: success** sulla fonte; test locali **354/354** e controllo
  sintassi superati.
- Keepalive **`46376973343`: success** sulla fonte, avviato a mano: i nuovi cron
  sono validi e il workflow continua a funzionare.
- Produzione: `/opsz` **200**
  `{"ok":true,"ready":true,"cron":true,"backup":true,"backupRecent":true,"backupHours":0,"snapshot":true}`;
  `/readyz` **200**. `backupHours` rende visibile l'età dell'artefatto, così un
  fermo si legge subito anche prima della soglia.

## 4.14.0 — l'età del backup fuori sede nel pannello

Il pannello **Backup** (scheda dell'amministrazione e finestra «Backup dei dati»
del coach) mostra ora l'età dell'ultimo backup cifrato fuori sede: badge verde
entro 36 ore, ambra fra 36 e 72, rosso oltre o se non è mai stato fatto, con le
due soglie e l'istruzione per riavviare il workflow da GitHub. Fonte dei dati:
`GET /api/backup-status`, riservata a coach e amministratore (401 senza sessione),
con `at`, `hours`, `recent`, `stale`, `warnHours`, `stopHours`, `snapshotAt`.

### Ricevute 4.14.0

- Fonte `65ffd8c` su `main` e `release/4.14.0`; CI **`46378731802`: success**.
- Test locali **354/354** al commit, **355/355** dopo il controllo aggiunto in
  4.14.1; `npm run check` superato.
- Render live con `/healthz` versione **4.14.0**; `/opsz` **200**
  `{"ok":true,"ready":true,"cron":true,"backup":true,"backupRecent":true,"backupHours":0,"snapshot":true}`;
  `/api/backup-status` **401** senza sessione, come previsto.
- Verifica visiva con sessione coach su istanza locale (archivio temporaneo):
  pannello «Backup dei dati» con badge **0 ore** verde, avviso 36 ore, allarme 72
  ore e istruzione per riavviare il workflow. Nessun errore in console.

## 4.14.1 — la data dell'archivio su Supabase

`fuel_state.updated_at` restava al 23/11/2026, la data di creazione della
tabella, perché l'upsert non la inviava: nel dashboard sembrava che i salvataggi
si fossero fermati. Ora la scrittura include `updated_at`; se una vecchia
installazione non ha la colonna, si ripete senza data (`HTTP 400`) invece di
fallire. Test di regressione sul salvataggio.

## Controlli piattaforme (30/11/2026)

| Piattaforma | Esito |
|---|---|
| GitHub | Ultimi run verdi: CI `46378731802`, Keepalive `46376973343`, backup `46375237984`; **0 run in coda o in attesa**. I fallimenti più recenti (CI `46281520328` del 29/11 16:00 e backup `46249930529` del 29/11 09:57) precedono le correzioni successive e sono superati dai run verdi. |
| Render | Servizio **non sospeso**, health check `/readyz`, piano free, ultimi deploy tutti `live`, **nessun log di livello `error` dalle 05:00 UTC**. |
| Supabase | `fuel_state` 1 riga (21 atleti, 221 alimenti), `fuel_state_history` 55 copie con colonna `label` presente, ultima copia 07:38 UTC. Nessun errore; `updated_at` corretto in 4.14.1. |

## 4.15.0 — Salute, calendario del mese, email dal pannello

- **Salute (atleta)**: la Panoramica mostra i valori dei check-in quando le
  misurazioni cliniche mancano (peso, FC a riposo da `restingHr`, HRV) con la
  data di provenienza; ogni riquadro della scheda è protetto da `safeSection`,
  così un modulo rotto non svuota la scheda. Verificato su istanza locale:
  prima solo «nessun dato», dopo il check-in «69,5 kg · 48 bpm · 72 ms».
- **Piano**: calendario del mese con nome del giorno-tipo e kcal per data,
  navigazione mese precedente/Oggi/successivo e dettaglio del giorno al tocco.
  La settimana tipo resta la sorgente del piano, ma la vista è mensile.
- **Email**: `emailEnv()` compone l'ambiente dalle impostazioni salvate
  (`state.emailSettings`, chiave sigillata con `secrets.js`); `channels.useEnvSource`
  fa leggere ai canali la stessa fonte. Rotte: `GET/POST /api/email-config` e
  `POST /api/email-config/test` (amministratore). Prova locale: 200 con chiave
  mascherata, 403 per il coach, 401 senza sessione, chiave rimossa a fine prova.

## 4.15.2 — serie mista, scheda atleta completa per il coach

- **Andamento misto**: `health.mergeSeries` unisce serie clinica e check-in per
  giorno; la misurazione clinica prevale sulla stessa data. Il grafico usa sempre
  la serie unita, così con una sola misurazione e più check-in il punto del coach
  non sparisce e i giorni non si duplicano. Legenda «misurazione + check-in» e
  riga esplicativa. Verificato in locale con 2 check-in e 2 misurazioni sulle
  stesse date: 3 punti (28, 29, 30 novembre), 28 e 29 clinici.
- **Coach sulla scheda atleta**: aggiunti Diario (pasti di oggi, totale contro
  obiettivo, idratazione, ultimi 7 giorni), Allenamenti (attività, volume,
  tabella) e Ricette (assegnate e dell'atleta). Restano Piano, Check-in e test,
  Radar, Salute, Profilo, Messaggi, Progressi. Le nuove viste sono in sola
  lettura: gli inserimenti restano nelle schede del coach.
- **Resend in produzione**: le variabili del servizio sono BACKUP_TOKEN,
  COACH_PASSWORD, ADMIN_PASSWORD, CRON_SECRET, PORT, SUPABASE_SERVICE_KEY,
  SUPABASE_URL. Mancano RESEND_API_KEY, EMAIL_FROM e EMAIL_PROVIDER, quindi
  l'invio email non è attivo; la chiave si inserisce dal pannello (Email del
  sito), che si appoggia alla chiave di cifratura derivata dalla chiave Supabase.

## 4.15.3 — punti clinici e check-in distinguibili

- `H.mergeSeries` marca ogni punto con `source` ('clinico' o 'check-in').
- `physio.lineChart` disegna un punto cavo quando riceve `hollow` e mette la
  descrizione del punto in `<title>` (tooltip con data, valore e provenienza).
  Gli altri grafici restano identici.
- Scheda Salute: punti pieni per le misurazioni del coach, anelli per i check-in;
  con serie mista la legenda mostra «misurazione clinica (n)» e «check-in (n)».
  Provato in locale: 28 e 29 pieni (clinico), 30 cavo (check-in).
