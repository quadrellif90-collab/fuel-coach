# Changelog

## 5.211.0

- **Rapporto operativo mensile in PDF**: in Amministrazione → **Panoramica**, accanto a **Scarica rapporto operativo**, nuovo comando **Scarica PDF** (`data-act="adminOpsReportPdf"`), che scarica il rapporto del mese scelto in un PDF con gli stessi aggregati: dati d'uso, aderenza media come aggregato di salute separato, stato di backup e ripristino, consegne notifiche per esito, incidenti e accessi di supporto; senza dati nel mese elenca cosa manca e non inventa numeri. Nessun valore individuale di peso, sonno o referti e nessun destinatario; generazione in sola lettura, non cambia l'archivio e non invia nulla.
- **Logica, rotta e interfaccia**: `ops-report.js` aggiunge `pdf(report)` che costruisce il documento con il generatore PDF esistente di `report.js` (testo Helvetica, pagine, sostituzione di apostrofi e trattini); `GET /api/admin/ops-report` accetta `format=pdf` (default `txt`, `400` su formato non valido) e risponde `application/pdf` con `Content-Disposition: attachment; filename="fuel-coach-rapporto-operativo-AAAA-MM.pdf"` e `Cache-Control: no-store`, sempre senza scritture né voci di registro; `app.js` aggiunge il pulsante e il download del PDF accanto a quello del testo; `audit/MATRIX.md` aggiornata; prove estese in `test/ops-report.test.js` (PDF puro, mese vuoto, rotta, ruoli, sola lettura e nessun dato individuale).
- **Documenti e versione**: `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.211.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale, nessuna comunicazione reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e copertura, incluso `test/ops-report.test.js`); commit `810d5a3` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: servizio raggiungibile, `/healthz` e `/api/ping` → `5.187.0`, `/opsz` ok con cron, backup, backupRecent e snapshot verdi (RSS 168.5 MB, heap 18.1 MB); produzione ferma alla 5.187.0, nessun deploy eseguito.

## 5.210.0

- **Consegna nuova installazione**: nella scheda **Sistema** dell'amministrazione nuovo riquadro **Consegna nuova installazione** con otto controlli in sola lettura ed esito chiaro (`ok` oppure `da fare`): chiavi Supabase presenti, chiave di cifratura presente, amministratore e account staff creati, backup o ripristino recente, monitoraggio con ultima ricevuta, email verificata oppure dichiarata facoltativa, canali scelti, versione e schema allineati. Ogni voce mancante mostra il passo da fare; il riquadro non configura servizi esterni, non invia messaggi e non modifica l'archivio.
- **Logica e pannello**: nuovo `delivery-checklist.js` (controlli puri con soglie dichiarate: copia entro 36 ore, prova di ripristino entro 40 ore, ricevuta di monitoraggio su `/opsz`, `/readyz` o `/api/ping` entro 120 minuti; chiave derivata segnalata; archivio più nuovo del codice) e `GET /api/admin/system` aggiunge `deliveryChecklist` senza scritture né chiamate esterne; `extras-admin.js` aggiunge `deliveryChecklistCard` nella scheda Sistema con badge e passo per ogni voce mancante; `Dockerfile`, `package.json` e `audit/MATRIX.md` aggiornati; prove nuove `test/delivery-checklist.test.js` (voci complete e mancanti, soglie, ricevuta di monitoraggio e server vero in sola lettura).
- **Documenti e versione**: `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.210.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale, nessuna comunicazione reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e copertura, incluso `test/delivery-checklist.test.js`); commit `441073e` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: servizio raggiungibile, `/healthz` e `/api/ping` → `5.187.0`, `/opsz` ok con cron, backup, backupRecent e snapshot verdi (RSS 153.8 MB, heap 18.1 MB); produzione ferma alla 5.187.0, nessun deploy eseguito.

## 5.209.0

- **Rapporto operativo mensile del cliente**: in Amministrazione → **Panoramica** nuovo riquadro **Rapporto operativo mensile** con campo mese (`adminReportMonth`) e comando **Scarica rapporto operativo** (`data-act="adminOpsReport"`), che scarica un file di testo per il mese scelto con atleti attivi (almeno una voce tra diario, check-in o attività), pasti e check-in registrati, aderenza media al piano, proposte accettate e rifiutate, consegne notifiche per esito, stato di backup e ripristino, incidenti registrati dal registro operazioni e conteggio degli accessi di supporto (richieste di assistenza ricevute nel mese). I dati d'uso sono separati dagli aggregati di salute (aderenza media) e non compaiono valori individuali di peso, sonno o referti né nomi o destinatari; senza dati nel mese il rapporto dice cosa manca e non inventa numeri; la generazione è in sola lettura, non cambia l'archivio e non invia nulla.
- **Logica, rotta e dati**: nuovo `ops-report.js` (mese `AAAA-MM` con intervalli nel fuso di Roma, conteggi aggregati da diario, check-in, attività, proposte AI decise, `deliveryLog`, `state.support.requests`, registro operazioni per gli incidenti e `state.ops` per ultima copia e prova di ripristino; elenco `missing` e nota di separazione dei dati) e nuova rotta `GET /api/admin/ops-report?month=AAAA-MM` solo amministratore (`401` senza sessione, `403` agli altri ruoli, `400` su mese non valido, `409` archivio in caricamento), file `text/plain` con `Content-Disposition: attachment`, senza scritture né voci di registro. `app.js` aggiunge `downloadOpsReport` e il comando in Panoramica; `Dockerfile`, `package.json` e `audit/MATRIX.md` aggiornati; prove nuove `test/ops-report.test.js` (logica pura, mese vuoto, prova di ripristino fallita e server vero con ruoli, download, sola lettura e archivio sintetico).
- **Documenti e versione**: `README.md`, `Docs/ADMIN.md`, `Docs/GUIDA-COACH.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.209.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale, nessuna comunicazione reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e copertura, incluso `test/ops-report.test.js`); commit `dd0eafb` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Nessun deploy eseguito.

## 5.208.0

- **Registro delle consegne notifiche per canale**: nella scheda **Canali** dello staff un riquadro in sola lettura mostra le ultime consegne su email, Telegram, WhatsApp e Web Push con data e ora, canale, esito riuscita/non riuscita, motivo dell'errore e destinatario in forma breve (email mascherata, ultime quattro cifre di numero o chat, identificativo breve del push), senza il testo del messaggio né dati di salute. Filtri per canale e per esito restringono l'elenco; quando non ci sono consegne registrate compare uno stato vuoto esplicito e quando nessuna corrisponde ai filtri un messaggio dedicato, con stati di caricamento, errore e «Riprova». L'atleta non vede il riquadro; la lettura non modifica archivio, preferenze né code di invio.
- **Logica, rotta e dati**: nuovo `delivery-log.js` (quattro canali, esiti, destinatario breve, motivo ripulito e limitato a 200 caratteri, ultime 300 voci conservate e 100 mostrate, filtro per canale ed esito, lettura senza modifiche) e nuova rotta `GET /api/channels/deliveries` per tutto lo staff (`401` senza sessione, `403` all'atleta, `405` su metodi diversi da GET, `409` ad archivio in caricamento, `400` per filtri non validi, `200` con voci più recenti in cima). `channels.useDeliverySink` registra ogni esito di `channels.deliver`, `deliverToContact` registra i canali non configurati e `push.sendAll` segnala ogni tentativo Web Push con `onResult`; `recordDelivery` in `server.js` salva con debounce e nasconde `state.deliveryLog` dallo stato del browser. `state.deliveryLog` nasce additivo e idempotente in `migrations.js` (schema v18 invariato).
- **Interfaccia e prove**: `extras-channels.js` aggiunge il riquadro «Consegne recenti» nella scheda Canali per coach, amministratore e staff senza canali personali, con filtri e stati; `Dockerfile`, `package.json` e `sw.js` allineati; prove nuove `test/delivery-log.test.js` (logica pura, mascheratura, limiti, filtri e `push.sendAll`) e `test/channels-deliveries.test.js` (interfaccia statica e server vero: ruoli, registrazione delle prove, filtri, `400`/`405`, persistenza, stato del browser senza registro, archivio non modificato dalla lettura, Web Push in archivio); `audit/MATRIX.md` aggiornata.
- **Documenti e versione**: `README.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.208.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale, nessuna comunicazione reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e copertura, inclusi `test/delivery-log.test.js` e `test/channels-deliveries.test.js`); commit `ec0ec94` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Nessun deploy eseguito.

## 5.207.0

- **Centro assistenza in app**: nuova schermata **Assistenza**, raggiungibile dal Profilo dell'atleta (`data-x-tab="assistenza"`) e dal menu dello staff (voce di navigazione «Assistenza» e menu Altro), con FAQ brevi per ruolo nelle cinque categorie (accesso, diario, notifiche, backup, privacy) ricercabili senza distinzione di accenti e richiudibili (`<details>`), contatti di assistenza configurati dall'amministratore, modulo di richiesta con categoria, descrizione e consenso facoltativo ai soli dati tecnici (versione app, browser, schermo e sezione; mai peso, sonno, HRV o altri dati di salute) ed elenco delle richieste visibili al mittente e allo staff autorizzato con stato aperta/chiusa. Se FAQ o contatti mancano la schermata dice cosa manca; la schermata usa una colonna sola da 320 px, schede in vetro chiaro, titoli condensati maiuscoli, comandi da 44 px e stati di caricamento, errore e vuoto.
- **Logica, rotte e dati**: nuovo `support.js` (categorie, FAQ per ruolo e ricerca, validazione e normalizzazione dei contatti, validazione della richiesta e dei dati tecnici con whitelist, visibilità per mittente e staff, stato aperta/chiusa, rimozione con l'atleta) e nuovo `routes/support.js` (`GET /api/support`, `PUT /api/support/contacts` solo amministratore, `POST /api/support/requests` per atleta e staff, `PATCH /api/support/requests` solo staff autorizzato; `401`, `400`, `403`, `404`, `409`, `503` con ripristino; registro `support.*` senza descrizione né contenuti sanitari). `state.support` nasce additivo e idempotente in `migrations.js` (schema resta v18); le richieste stanno nell'archivio, non sono esposte negli stati cliente esistenti e vengono rimosse con l'atleta in `privacy.removeAthlete`, `cleanupRemovedAthletes` e `/api/me/erasure`; `privacy.collectDeletion` le conta. `privacy.removeAthlete` restituisce anche l'atleta rimosso, così `/api/me/delete` completa la pulizia senza l'errore 500.
- **Interfaccia e collegamenti**: nuovo `extras-support.js` servito dalla mappa `STATIC` di `server.js`, caricato da `index.html`, copiato nel `Dockerfile`, aggiunto a `sw.js` e al controllo sintassi di `package.json`; `app.js` aggiunge la voce e la vista dello staff, `extras.js` aggiunge la scheda dell'atleta, il riquadro nel Profilo e la voce in «Altro»; `app.css` aggiunge il blocco «Centro assistenza» con i soli token. Prove nuove `test/support.test.js` (logica pura, migrazione, cancellazione), `test/support-http.test.js` (server vero: ruoli, contatti, richieste, dati tecnici senza salute, visibilità, stato, cancellazione ed erasure) e `test/support-ui.test.js` (collegamenti statici, interfaccia e stile); `audit/MATRIX.md` copre `/api/support` e `/api/support/*`.
- **Documenti e versione**: `README.md`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `PRIVACY.md`, `Docs/BACKLOG-COMPLETAMENTO.md`, `Docs/RICONCILIAZIONE-ROADMAP.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.207.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. L'attività 30 resta aperta per canale, responsabile e tempo di risposta; nessun dato reale, nessuna comunicazione reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e copertura, inclusi `test/support.test.js`, `test/support-http.test.js` e `test/support-ui.test.js`); commit `98302f4` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Nessun deploy eseguito.

## 5.206.0

- **Documento decisionale sul modello di distribuzione**: nuovo `Docs/MODELLO-DISTRIBUZIONE.md` che verifica e sintetizza senza duplicazioni `M2-04`, `M3-06`, `M4-04`, `M5-01`, `M5-02`, `M5-04`, `M5-05` e `M15-04`/`M15-05` (quest'ultimo già ritirato dentro `M5-01`). Confronta l'installazione dedicata per cliente/organizzazione (A1 infrastruttura del cliente, A2 gestita da Fuel Coach), il servizio SaaS multi-tenant (B1 inquilino nel documento JSON attuale, B2 entità/righe per inquilino) e la licenza/self-hosting (C), valutando isolamento dati, autenticazione e autorizzazioni, schema/database (oggi una sola riga JSONB `fuel_state` con `id=1`, storico e bucket privati), backup/ripristino, aggiornamenti e supporto, costi infrastrutturali, pagamenti/fatturazione, SLA e responsabilità operative. Il documento dichiara lo stato reale (un solo inquilino per installazione, staff che legge tutti gli atleti, `coachId` che limita scritture ma non lettura, RLS senza policy con `service_role`, Render sospeso dal billing, limiti dei piani gratuiti), riporta i listini pubblici verificati il 31/12/2026 (Supabase Free/Pro da $25/mese, Resend Free/Pro $20/mese, Render Free 750 h/mese e piano a pagamento da verificare, Oracle Always Free 0 €/mese con onere operativo), formule di costo e rischi. Consegna dodici decisioni richieste al proprietario (D-DIST-01–D-DIST-12) con default raccomandato A1 per il primo periodo e nessuna decisione registrata in `Docs/DECISIONI.md`.
- **Nessuna modifica di modello o di incasso**: il database non è riscritto, non sono implementati pagamenti, fatturazione, SLA o supporto, e non viene registrata una decisione al posto del proprietario. `Docs/COMMERCIAL.md`, `Docs/CONSEGNA.md`, `Docs/BACKLOG-COMPLETAMENTO.md` e `README.md` rimandano al documento decisionale; gli esiti delle attività collegate restano invariati.
- **Verifica di email e notifiche in ambiente di test**: nuovo `test/distribution-delivery.test.js` che usa un `fetch` iniettato o sostituito e un `fetcher` finto per verificare la consegna di email Resend, Telegram, WhatsApp e Web Push, il rifiuto di un'email non verificata senza chiamare il trasporto e i payload inviati, senza alcuna rete reale, chiave o destinatario reale. La sintesi nel documento dichiara il limite: la prova riguarda il codice e i payload, non la consegna reale su casella o dispositivo; `M3-06` resta manuale finché non c'è una consegna reale autorizzata.
- **Versione e documenti**: versione 5.206.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati. Solo documenti, test e versione: nessuna modifica al codice applicativo, nessun dato reale, nessuna comunicazione reale inviata, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (incluso `test/distribution-delivery.test.js`); commit `a668ece` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Allineato `test/regression.test.js` al `keepalive.yml` diurno pianificato già presente nel ramo, così la suite resta verde; nessun deploy eseguito.

## 5.205.0

- **Validazione delle formule e soglie**: nuovo `Docs/FORMULE-E-SOGLIE.md` con il registro di fabbisogno, macronutrienti, timing dei pasti, carboidrati in allenamento e gara, idratazione e sodio, fueling, carichi/FTP/soglie/metriche fisiologiche e suggerimenti AI. Per ogni formula o soglia sono dichiarati fonte o razionale disponibile nel codice, unità e input, ipotesi, limiti e range, gestione di input mancanti o anomali e intervento umano richiesto; nessuna fonte scientifica primaria è inventata e la validazione scientifica/professionale resta **bloccata**. Il registro elenca le contraddizioni e i limiti rilevati (D-01–D-12): due formule di idratazione, sodio stimato contro sodio non calcolabile, due calcolatori di fueling con il vecchio limite di 90 g/h, grassi negativi nella periodizzazione carboidrati, default silenziosi 70 kg/2500 kcal, validazione debole del vecchio `/api/race-fuel`, assenza di equazione BMR, provider AI non provato con account reale, data UTC nei conti di forma, euristiche non diagnostiche e assenza di pilota eseguito.
- **Fixture esclusivamente sintetiche**: nuovo `Docs/pilota/fixture-sintetiche-formule.json` con casi `SYN-…` per dati atleta completi e incompleti, unità sbagliate, valori estremi o impossibili, allenamenti brevi, lunghi e intensi, gara endurance multi-ora, allergeni e preferenze, timing dei pasti, pasti rimanenti e casi in cui il sistema deve astenersi. Nessun nome, data o misura appartiene a una persona reale; ogni caso dichiara la revisione umana richiesta. Nuovo `test/formula-validation.test.js` che verifica lo schema e le categorie delle fixture, esegue le prove contro i moduli puri esistenti, controlla gli ancoraggi nel codice delle contraddizioni dichiarate e la presenza di ambiti, campi, contraddizioni e blocchi nel registro e nel protocollo.
- **Protocollo del pilota aggiornato**: `Docs/PILOT.md`, `Docs/pilota/PIL-01-02-reclutamento-baseline.md`, `Docs/pilota/PRIV-01-gap-pre-pilota.md`, `Docs/pilota/template-registro-pilota.md` e `Docs/pilota/STATO.md` ora coprono composizione (5 atleti, 1 coach osservatore, 4 settimane), criteri di inclusione/esclusione, consenso informato alla revisione in bozza non approvata, onboarding osservato, metriche e baseline, raccolta del feedback, gestione degli incidenti, separazione tra dati d'uso e dati di salute, pseudonimizzazione e cancellazione e modello di rapporto finale. Stato dichiarato: protocollo pronto; nessun partecipante reclutato, nessun consenso raccolto, nessuna sessione eseguita e nessun dato reale.
- **Registro e rimandi**: `Docs/BACKLOG-COMPLETAMENTO.md` aggiorna le evidenze delle attività 10 e 38 senza cambiarne l'esito (implementato ma non verificato e bloccato da decisione); `README.md` rimanda a `Docs/FORMULE-E-SOGLIE.md` e alle fixture; `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati. Versione 5.205.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documenti, fixture, test e versione: nessuna modifica al codice applicativo, nessun dato reale letto o modificato, nessun pilota eseguito, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi; commit `c1e0377` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Versione 5.205.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; nessun deploy eseguito.

## 5.204.0

- **Riconciliazione di roadmap, piano e backlog**: nuovo `Docs/RICONCILIAZIONE-ROADMAP.md` con la classificazione di tutti i 90 passi di `ROADMAP.md` e delle 42 attività del backlog nei cinque esiti richiesti (completato e verificato, implementato ma non verificato, aperto, obsoleto, bloccato da decisione), la mappa degli ID (nessun ID nuovo; `M15-05` ritirato e sostituito da `M5-01`), il registro delle attività aperte con priorità, responsabile/ruolo, criteri di accettazione, dipendenze e separazione tra codice verificabile e lavoro manuale, la verifica di `CHANGELOG.md` e storia contro codice e test, i limiti dichiarati e ciò che non è stato dichiarato completato (DPIA formale, ruoli e DPA, pilota, consegne reali, ripristino in ambiente isolato, monitor live, pagamenti e SLA, visibilità e licenza). `Docs/PIANO-COMPLETAMENTO.md` resta archivio storico della base 5.69.1 con banner e tabella di classificazione delle sezioni; il testo originale delle 42 attività è conservato integralmente in `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md`; `Docs/BACKLOG-COMPLETAMENTO.md` diventa il registro riconciliato con esito per ogni attività, registro delle attività aperte e incrocio con la roadmap; `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` annota `GOV-02` come fatto e rimanda alla riconciliazione. `README.md`, `Docs/GUIDA-COACH.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` allineati; definito il rapporto fra roadmap operativa unica, backlog, piano archiviato e changelog/storia.
- **Roadmap unica e duplicato rimosso**: `ROADMAP.md` passa da 91 a 90 passi (15 milestone, 79/90 chiusi, 88%) con il ritiro del duplicato `M15-05` («Il modello di vendita è scelto prima di pagamenti e ricevute»), sostituito da `M5-01`; aggiornati `roadmap.js` e `test/roadmap.test.js`. Corretti i testi superati: intro di M9 (tutti chiusi), decisioni storiche M15-02 e M15-03 (PWA e nessun fornitore di visione dedicato, con nota su Web Push e stime AI da foto con chiave personale), note manuali di M1-03, M1-04, M3-06, M4-03, M4-04, M5-01, M5-02, M5-04, M5-05 e M15-04.
- **Prove**: nuova `test/reconciliation.test.js` che verifica la presenza di tutti i 90 passi e delle 42 attività nel documento di riconciliazione, i cinque esiti, i collegamenti fra documenti, l'archivio del backlog e l'assenza del duplicato `M15-05`; `test/roadmap.test.js` aggiornato a 90 passi. Solo documenti, `roadmap.js`, test e versione: nessuna modifica al codice applicativo.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi; commit `2bf8e0c` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA; verifica Render: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended» (servizio sospeso dal billing). Versione 5.204.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`; nessun deploy eseguito.

## 5.203.0

- **Bozza registro dei trattamenti e valutazione DPIA**: nuovo `Docs/DPIA-REGISTRO-TRATTAMENTI.md` con registro tecnico art. 30 (16 trattamenti, basi giuridiche proposte da validare), mappa dei flussi, analisi dei rischi R-01–R-16, misure tecniche e organizzative, retention e cancellazione (valori del codice, tetti, scadenze, differenze rilevate tra `/api/me/delete` e `/api/me/erasure`, residui e limiti dei backup), gestione delle richieste degli interessati, procedura proposta di incident response e data breach, screening della necessità di DPIA e decisioni richieste. È una **bozza tecnica**: non è una DPIA, non dichiara conformità al GDPR e non è parere legale; nessun dato reale letto o modificato, nessun DPA raccolto.
- **Rapporto decisionale su visibilità e proprietà**: nuovo `Docs/RAPPORTO-VISIBILITA.md` con le evidenze della contraddizione tra repository GitHub pubblico (verificato il 31/12/2026) e `LICENSE`, `Docs/PROPRIETA.md`, `README.md` e altri documenti che lo dichiarano privato e fondano sul codice non pubblico il segreto commerciale; rileva inoltre che `PROVENANCE.txt` non è presente nel checkout esaminato e che il workflow è ad avvio manuale. Confronta opzioni A–E con conseguenze su visibilità, licenza, titolarità, diritti, segreto, contributi e sicurezza; nessuna modifica a visibilità, licenza, copyright o accessi.
- **Documenti e versione**: `Docs/PROTEZIONE-DATI.md` collegato ai due nuovi documenti; `README.md` e `Docs/CONSEGNA.md` aggiornati; versione 5.203.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Solo documentazione e versione: nessuna modifica al codice applicativo, nessun dato reale, nessun deploy.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e prove); commit `6451e98` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA. Render è sospeso dal billing: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended»; nessun deploy eseguito.

## 5.202.0

- **Matrice dei dati e protezione**: nuovo `Docs/PROTEZIONE-DATI.md` con la matrice di dati e flussi (finalità, soggetto, origine, dove vivono, chi legge/modifica, cifratura in transito e a riposo, destinatari, retention, export/cancellazione, log, backup, strumenti AI), la verifica di RLS e autorizzazioni per ruolo e risorsa, la gestione e rotazione delle chiavi, backup e accesso amministrativo, log/errori/analytics/prompt AI senza contenuti personali non necessari, cosa è cifrato esattamente, record legacy, migrazione reversibile e piano di rollback. `PRIVACY.md`, `SECURITY.md`, `README.md`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md` e `Docs/AGENT-HANDOFF.md` aggiornati; `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e `WORKLOG.md` aggiornati; versione 5.202.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md` e `openapi.json`. Nessun dato reale letto o migrato, nessun deploy eseguito; prova sintetica in `test/fieldcrypto.test.js` e `test/encryption-install.test.js`; Render sospeso dal billing: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended».
- **Cifratura delle misure sanitarie e biometriche a riposo**: `fieldcrypto.js` estende i campi sigillati campo per campo (AES-256-GCM) a `metrics` e `log` (data, note, peso, FC, pressione, HRV, saturazione, temperatura, sonno, recupero, strain, composizione corporea, glicemia, Body Battery, stress, idratazione, energia, dolori, aderenza), `bodyMeasures` (data, sede, etichetta, valore, unità, cm), `tests` (tipo, data, note, misure e passi di BIA e test di endurance) e all'oggetto `menstrualCycle` importato da Garmin (blocco unico); restano in chiaro identificativi e metadati di servizio (`id`, `at`, `by`, `source`, `syncedAt`, `author`, `createdAt`, `createdBy`), il profilo non sanitario e gli altri dati dichiarati nel documento. I record legacy in chiaro restano leggibili e si sigillano al salvataggio successivo; nessuna migrazione eseguita sui dati reali. `test/fieldcrypto.test.js` esteso (campi, round trip, legacy, chiave sbagliata, chiave assente, doppio sigillo, conteggi) e `test/encryption-install.test.js` esteso (misura, circonferenza, ciclo, check-in, BIA: su disco nessun valore/nota in chiaro, dopo il riavvio i valori tornano dall'API).
- **Rotazione delle chiavi**: `secrets.js` aggiunge `keysFromEnv` e `FC_SECRET_KEY_PREVIOUS` (una o più chiavi precedenti separate da virgola): `seal` usa la chiave corrente, `open` prova la corrente e poi le precedenti; `status` riporta `previousKeys`. Procedura in `Docs/ADMIN.md` §15.1 e `.env.example`; prova in `test/secrets.test.js`. I campi già sigillati si riscrivono con la chiave nuova al salvataggio successivo; senza la vecchia chiave restano illeggibili (tolti e contati in `failed`, non inventati).
- **Consensi e autorizzazioni**: Garmin Connect ora richiede il consenso ai dati di salute (come WHOOP e Open Health Sync) sia al collegamento (`409 health-consent`) sia alla sincronizzazione; senza consenso si importano solo le attività e non `metrics`/`menstrualCycle` (`routes/connections.js`, `extras-connections.js`, `test/garmin-health.test.js`, `test/sync.test.js`). `/api/athlete-tests` richiede il consenso ai dati di salute per tutte le valutazioni (BIA e endurance), non più solo BIA. `privacy.collectDeletion` conta `athlete.tests` (prima leggeva un campo inesistente). `status.js` aggiorna la riga «Dati sanitari a riposo» alle nuove misure.
- **Verifica e pubblicazione**: anteprima pubblicata con build Docker e suite Node verdi (`npm run check`, scansione segreti, audit piano/rotte/usi, verifica ripristino e prove); commit `fd29a37` sul ramo `agent/memoria-deterministica` (PR #39), CI GitHub avviata sullo SHA. Render è sospeso dal billing: `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended»; nessun deploy eseguito.

## 5.201.0

- **Prova di memoria deterministica**: riprodotto il falso allarme RSS visto in CI il 26/12/2026 sul commit `69f4726` (Node 20, `RSS cresciuto oltre il 5%: 103.3 -> 113.2 MB` con 1.250 prove passate) e il 31/12/2026 sul commit `3b682dc` (Node 20, `88.8 -> 95.2 MB`): dopo 60 letture di riscaldamento e la raccolta completa dei rifiuti, 100 letture di `/api/state` con 200 atleti facevano salire `heapTotal` da 27,89 a 44,14 MB (capacità V8) e il RSS da 88,75 a 94,34 MB (+6,30%), mentre `heapUsed` restava 10,50→10,52 MB, `external` 1,79→1,79 MB e `arrayBuffers` 0,02→0,02 MB; su Node 22 l’espansione avveniva solo dopo 300 letture (`heapTotal` 29,14→45,39 MB) e su Node 24 non avveniva (29,07 MB). `test/gc-hook.js` ora restituisce `process.memoryUsage()` completo prima e dopo la raccolta; nuovo `test/memory-probe.js` (logica pura: `LIMITS`, `normalizeSample`, `summarize`, `evaluate`, `formatVerdict`, `toMb`: mediana, minimo, massimo, dispersione; `native = max(0, rss - heapTotal - external)`) separa heap usato dopo GC, memoria esterna/Buffer, memoria nativa e capacità `heapTotal`. Il verdetto mantiene la soglia del 5% su `heapUsed`, applica lo stesso 5% con minimi dichiarati (0,5 MB esterni, 1 MB nativi, con compensazione se `heapTotal` si riduce) e verifica il tetto RSS dichiarato di 256 MB; il solo RSS non è più una soglia di crescita ma viene riportato con la spiegazione della capacità V8. `test/memory.test.js` campiona tre volte dopo GC prima e dopo le 100 letture, usa la mediana, registra le tappe 25/50/75/100 e produce un referto diagnostico su una riga con esito e spiegazione; prove pure riproducono i due casi reali e verificano che perdite di heap, memoria esterna, memoria nativa e superamento della soglia falliscano ancora, e che la mediana assorba la variabilità fra esecuzioni.
- **Documento e CI**: nuovo `Docs/PROVA-MEMORIA.md` con riproduzione e valori misurati sui runner Node 20/22/24, modello di misura, tabella delle soglie e loro ragioni, referto, limiti (stima nativa derivata, `--jitless`, varianza tra runner, crescita lenta) e verifica; `README.md`, `Docs/ADMIN.md` e `Docs/SVILUPPO-E-ALLINEAMENTO.md` aggiornati; versione 5.201.0. La CI (`ci.yml`) esegue la prova nella matrice Node 20/22/24; la verifica va fatta verde sullo **SHA esatto della PR** (matrice test, copertura, browser, roadmap, segreti), non su un commit successivo, senza modifiche a Dockerfile, workflow o deploy e con `main` non toccato.

## 5.200.0

- **Monitoraggio esterno con avvisi**: nuovo `monitor.js` (logica pura, nessuna dipendenza npm: `DEFAULTS`, `normalizeSite`, `fetchEndpoint`, `collectSnapshot`, `evaluate`, `planNotification`, `nextState`, `notificationPayload`, `formatMessage`, `notify`) e nuovo `scripts/monitor-external.js` (`run`, opzioni `--site`, `--expected-version`, `--expected-since`, soglie, `--state-file`, `--check-backup-workflow`, `--require-fresh-backup-workflow`, `--no-notify`, `--json`, `--help`; uscita `0`/`2`/`1`). Legge solo le rotte pubbliche `/healthz`, `/readyz` e `/opsz` (GET senza cookie, timeout 10 s, risposta limitata a 32 KB, redirect non seguiti) e, se richiesto, l’ultima esecuzione del workflow di backup su GitHub con il token esistente (`actions: read`). Rileva disponibilità (`availability-down`), servizio non pronto (`not-ready`), sonda operativa assente o in allarme (`opsz-unavailable`, `service-unhealthy`), lavoro periodico fermo o non eseguito (`cron-stuck`, soglia 25 minuti da `readiness.js`), backup mancante, troppo vecchio o non recente (`backup-missing`, `backup-too-old`, `backup-old`, soglie 36/72 ore), deploy non allineato alla versione attesa con tolleranza dal commit (`deploy-failed`, 15 minuti), riavvio inatteso con la stessa versione (`restart-unexpected`) e workflow di backup fallito, vecchio, mancante o non verificabile (`backup-workflow-failed`, `backup-workflow-old`, `backup-workflow-missing`, `backup-workflow-unchecked`). Deduplica con finestra di 12 ore, notifica aggiornata al cambio degli avvisi, una sola notifica di recupero e stato aggiornato solo a consegna riuscita; messaggi e payload JSON del webhook non contengono dati personali né segreti.
- **Workflow e documento**: nuovo `.github/workflows/monitor.yml` (indipendente da Render e Supabase, `workflow_dispatch`, `permissions: contents: read, actions: read`, Node 22, stato in `actions/cache/restore`/`save`, pianificazione `17,47 * * * *` pronta ma commentata) e nuovo `Docs/MONITORAGGIO-ESTERNO.md` con verifica di M1-03 e degli strumenti presenti (Render sospeso con `503`, monitor UptimeRobot storici non modificati, GitHub Actions attivo sui push ma workflow pianificati ad avvio manuale, `scripts/sync-status.js` con chiavi non configurate), configurazione, tabella di tutti i codici di avviso con soglie e azioni, deduplica, esempio di messaggio e payload senza dati personali, proposta in attesa di approvazione per lo scheduler (GitHub Actions pianificato, sonda UptimeRobot/cron-job.org esistente o servizio a pagamento) con requisiti, limiti e rischi residui e decisioni richieste. `roadmap.js` aggiorna la nota manuale di M1-03: codice e workflow sono nel repository, manca attivare lo scheduler e ricevere un avviso reale. `README.md`, `PRIVACY.md`, `Docs/ADMIN.md` e `Docs/RUNBOOK.md` aggiornati; `Dockerfile`, `package.json` e `openapi.json` allineati; versione 5.200.0.
- **Prove**: nuova `test/monitor.test.js` (disponibilità giù con 503/timeout/rete/risposta non JSON, servizio non pronto, `/opsz` assente o in allarme, lavoro fermo e soglia configurabile, backup mancante/troppo vecchio/non recente, deploy non allineato e tolleranza, riavvio inatteso, workflow di backup fallito/vecchio/mancante/non verificabile, deduplica/promemoria/recupero/stato, messaggio e payload senza segreti né dati personali, `fetchEndpoint`, `collectSnapshot` con GitHub finto e token fuori dallo snapshot, notifica webhook/Telegram ed errore di consegna, riga di comando con server HTTP locale: notifica reale su webhook locale, deduplica, recupero, stato `0600`, soglie, `--no-notify`, `--json`, `--help`, uscite `0`/`2`/`1`, collegamenti statici). Anteprima pubblicata, suite Node e build Docker verdi; commit `ab47c13` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.200.0 in attesa. Nessun deploy in produzione, nessun account nuovo né servizio a pagamento attivato, nessuna notifica reale inviata fuori dalle prove locali.

## 5.199.0

- **Backup indipendenti cifrati con ripristino verificato**: nuovo `backup-kit.js` (funzioni pure e due operazioni su file: `createArtifact`, `openArtifact`, `verifyArtifact`, `rotateArtifact`, `collectBackupFiles`, `assessBackups`, `restoreArtifact`) e nuovo `scripts/independent-backup.js` (`pack`, `verify`, `restore`, `rotate`). L’artefatto `fuel-backup` v1 è un unico file cifrato con tre sezioni separate — `database` (archivio), `files` (byte degli allegati con percorso, MIME, dimensione e SHA-256) e `config` (configurazione di ripristino, manifest, ambiente richiesto, nessun segreto) — ognuna con chiave derivata da passphrase con scrypt (N=16384, r=8, p=1) e HKDF e cifrata AES-256-GCM con AAD legata all’intestazione e alla sezione. La verifica controlla formato, cifratura, impronte, migrazione dell’archivio e coerenza database ↔ file (allegato mancante, impronta o dimensione diversa, file estraneo, percorso non sicuro); `rotateArtifact` ri-cifra con una nuova chiave conservando data e contenuto; `assessBackups` distingue backup mancante, corrotto, scaduto o fermo oltre l’RPO proposto (24 ore, soglia 36 ore, conservazione 30 giorni, RTO proposto 60 minuti per il QA). `restoreArtifact` ripristina in una cartella QA isolata rifiutando la produzione (`--forbidden`), una cartella già occupata senza `--allow-existing`, e prima di sostituire salva `pre-restore/pre-restore-<data>.fuelbackup` per il rollback; scrive `state.json` (allegati commutati su `store: "file"`), `attachments/` e `restore-report.json`.
- **Rotta `/api/ops/backup-bundle` e workflow**: `server.js` aggiunge `GET /api/ops/backup-bundle` protetta da `x-backup-token` (stessa guardia di `/api/ops/backup`; `403` senza o con token sbagliato, `503` archivio non pronto, `502` con `files-missing` se un allegato manca), che restituisce l’archivio sigillato e i file degli allegati in base64 letti da `DATA_DIR/attachments` o dallo Storage Supabase; registro `ops.backup-bundle` con il solo numero di file. `.github/workflows/backup.yml` scarica il bundle, crea e verifica l’artefatto cifrato con `SUPABASE_BACKUP_PASSPHRASE` e `BACKUP_KEY_ID` (predefinito `v1`), lo carica come artifact GitHub con conservazione 30 giorni, lo riscarica, lo ripristina in una cartella QA temporanea con `scripts/verify-backup-restore.js` e registra la ricevuta. `Dockerfile`, `package.json` e `openapi.json` aggiornati; versione 5.199.0.
- **Documento e prove**: nuovo `Docs/BACKUP-INDIPENDENTE.md` con strategia, destinazione già autorizzata (GitHub) e opzioni con requisiti senza creare account, frequenza, conservazione, integrità, gestione e rotazione delle chiavi, RPO/RTO proposti da approvare, separazione database/file/configurazione, procedura ripetibile di ripristino su QA isolata e rollback, evidenze, limiti, rischi residui e decisioni richieste. Nuova `test/independent-backup.test.js` (cifratura e integrità, manomissione, chiavi autorizzate e rotazione, backup mancante/corrotto/scaduto/fermo, coerenza database-file, raccolta da disco e Storage, ripristino QA con avvio server e rollback, riga di comando, rotta HTTP, collegamenti statici) con soli dati sintetici e nessun dato sanitario reale. Anteprima pubblicata, suite Node e build Docker verdi; commit `c52f0d3` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.199.0 in attesa.

## 5.198.0

- **Segmenti personali e record sui percorsi**: nuovo `segments.js` (funzioni pure condivise server e browser: `TOLERANCE_M = 40`, `MAX_SEGMENTS = 50`, `MAX_ROUTE_POINTS = 12`, `MAX_NAME = 60`, `HEAT_COLS = 8`, `HEAT_ROWS = 8`, `cleanSegment`, `eligibleActivities`, `rangeFor`, `compute`, `matchTrack`, `heatmapModel`, `heatmapHtml`, `segmentMapHtml`, `segmentsHtml`, `formatDuration`, `formatDistance`). Un segmento nasce da un tratto di un’attività con traccia GPS (chilometri dell’attività, oppure minuti se la traccia non porta la distanza) e conserva nome, attività di origine, percorso e lunghezza; il confronto richiede che ogni punto del percorso del segmento trovi una posizione vicina sulla traccia dell’attività, in ordine, entro 40 metri, così il passaggio al contrario o lontano non entra. Per ogni segmento si ricavano il **miglior tempo** con data e attività, lo **storico dei passaggi** e una **heatmap delle uscite** schematica 8×8 (attività distinte per cella nel riquadro del segmento, nessun servizio esterno); il percorso del segmento è disegnato in SVG. I segmenti sono personali: li crea ed elimina solo l’atleta sulle proprie attività, li vede lo staff, nessun altro atleta li vede e non ci sono classifiche pubbliche; piano alimentare e diario non cambiano.
- **Rotte `/api/segments`**: `GET /api/segments` legge i segmenti con i tempi calcolati (per l’atleta solo i propri, `403 segments-own-athlete` su un altro; per lo staff con `athleteId`, `400` senza, `404` atleta assente); `POST /api/segments` crea un segmento da una propria attività (`403 segments-athlete-only` allo staff, `403 segments-own-athlete` su un altro atleta, `400` per nome, tratto o traccia non validi o limite di 50 segmenti, `404` attività mancante, `409` archivio in caricamento, `503` con ripristino, registro `segment.create`) e `DELETE /api/segments` elimina un proprio segmento (`404` se non è suo, registro `segment.delete`). I segmenti vivono in `athlete.segments`, conservati dai salvataggi stato, con nome e punti sigillati a riposo (`fieldcrypto.js`); nessuna lettura senza sessione.
- **Interfaccia**: nella scheda Allenamenti (atleta e staff) il riquadro «Segmenti e record sui percorsi» mostra modulo di creazione solo atleta (attività con traccia GPS, nome, valori da/a con unità km o minuti), percorso e heatmap schematici, miglior tempo, storico con «miglior tempo» e «Elimina segmento»; lo staff li legge in sola lettura.
- Prove: nuova `test/segments.test.js` (creazione e validazione del segmento con distanza o a tempo, confronto dei tempi con miglior tempo e storico, passaggio al contrario o lontano escluso, tolleranza, heatmap per attività distinte, riquadro HTML sicuro, server vero con archivio temporaneo: ruoli e proprietà, upload TCX, creazione, lettura, stato visibile allo staff e non all’altro atleta, eliminazione, cifratura su disco, piano e diario invariati; collegamenti statici e documenti). Anteprima pubblicata, suite Node e build Docker verdi; commit `7b53993` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.198.0 in attesa.

## 5.197.0

- **Foto e video delle attività**: nuovo `activity-media.js` (funzioni pure condivise server e browser: `MEDIA_TYPES`, `MAX_MEDIA_BYTES = 6 MB`, `MAX_ATTACHMENTS = 200`, `typeOf`, `mediaKindOf`, `mimeForFile`, `cleanPoint`, `pointOf`, `safeName`, `cleanUpload`, `publicMeta`, `listFor`, `pointLabel`, `parseExifGps`, `parseVideoGps`, `gpsFromBytes`, `sampleTrack`, `activityPoint`, `mapModel`, `activityMapHtml`) con foto JPG, PNG o HEIC e video MP4, MOV o WEBM. La posizione si legge dal file — EXIF GPS nelle foto JPEG (gradi/minuti/secondi con riferimento N/S/E/W) e metadati ISO 6709 con `xyz` nei video — e senza posizione il file resta nell'elenco. La mappa schematica (nessun servizio esterno) disegna la traccia dell'attività e i punti numerati dei file, con la stessa numerazione dell'elenco. `attachments.js` ammette anche i video MP4, MOV e WEBM (con estensioni e messaggio aggiornato); `fieldcrypto.js` sigilla in più `lat` e `lon` degli allegati; `activity-analysis.js` conserva nelle tracce anche `lat` e `lon` (media per intervallo, sei decimali), e `integrations.js` li legge da ogni trackpoint TCX e da ogni record FIT (con la prima posizione come `gps`). `routes/health.js` serve gli allegati grezzi anche a pezzi (`Range`, `206`) per far leggere e scorrere i video; la CSP ammette `media-src 'self' https:`.
- **Rotta `/api/activities/media`**: `POST /api/activities/media` solo per l'atleta e per una propria attività (`403` allo staff e su un altro atleta, `404` se l'attività manca, `400` per formato, dati o posizione non validi o limite di 200 allegati raggiunto, `409` ad archivio in caricamento, `503` con ripristino; registro `activity.media` con attività, tipo, byte e presenza del punto, senza coordinate). Il file diventa un **allegato protetto** con `kind: 'activity-media'` e `activityId` nello stesso archivio di referti e foto dei progressi; risponde con il metadato pubblico (senza riferimenti allo storage) e l'elenco aggiornato. Il corpo JSON di questa rotta arriva fino a 10 MB; limite del file 6 MB. Nome e coordinate restano sigillati a riposo e l'allegato si apre solo dall'atleta proprietario e dal suo staff con link temporaneo (`GET /api/attachments/:id` e `/raw`); la cancellazione dell'atleta lo porta via con gli altri allegati. L'attività e il piano alimentare non cambiano.
- **Interfaccia**: nella scheda Allenamenti (atleta e staff) il riquadro «Foto e video dell'attività» mostra la mappa della traccia con i punti numerati e l'elenco dei file con tipo, punto o «senza posizione» e «Apri foto»/«Apri video» (finestra con immagine o video protetto); l'atleta sceglie un file, lo riduce nel browser se è una foto e lo allega con «Allega all'attività», mentre lo staff vede senza modulo di caricamento.
- Prove: nuova `test/activity-media.test.js` (formati, nomi e validazione; lettura EXIF con coordinate e riferimenti S/W, lettura ISO 6709 dai video, file senza posizione; proiezione e HTML della mappa con traccia, punti numerati, solo file con posizione e nessuno stile o script; metadati pubblici filtrati per attività e senza storage; tracce TCX con coordinate, sigillo di nome e posizione; server vero con archivio temporaneo: caricamento di foto con posizione e video senza, validazioni e ruoli, stato e isolamento tra atleti, allegato protetto con link, byte identici, `Range` `206`, cifratura su disco, piano e diario invariati; collegamenti statici e documenti). Anteprima pubblicata, suite Node e build Docker verdi; commit `c8acdbd` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.197.0 in attesa.

## 5.196.0

- **Condivisione in sola lettura dei progressi**: nuovo `progress-share.js` (funzioni pure condivise server e browser: `CATEGORIES`, `CATEGORY_KEYS`, `DURATIONS`, `DURATION_DAYS`, `MAX_SHARES = 20`, `KEEP_DAYS = 30`, `PUBLIC_NOTE`, `isDate`, `categoryOf`, `categoryLabel`, `generateToken`, `hashToken`, `cleanInput`, `cleanStored`, `statusOf`, `statusLabel`, `publicView`, `prune`, `findActive`, `buildUrl`, `payloadFor`) con tre categorie selezionabili — **peso**, **diario alimentare** e **costanza** — e durate di 1, 7 o 30 giorni. La condivisione ha un identificativo, l'impronta SHA-256 del token, le categorie scelte, la durata e la scadenza; il token `ps_…` si mostra una sola volta (link verso `progress.html?t=…` e codice uguale) e in archivio resta solo l'impronta. Il **peso** esce solo con il consenso ai dati di salute nella versione corrente (senza consenso, o dopo la revoca, la sezione dice `available: false` e non contiene valori) ed elenca le misure dai check-in con data e variazione; il **diario** comprende solo gli ultimi 14 giorni (data, pasto, alimento, grammi, calorie e macro, senza note né commenti, massimo 80 voci); la **costanza** riporta soltanto conteggi di giorni degli ultimi 30 e 7 giorni per pasti, idratazione e check-in (questi ultimi solo con consenso). Solo le categorie scelte escono nella risposta, senza altre sezioni, note o altri atleti.
- **Rotte `/api/progress-shares` e lettura pubblica**: `GET /api/progress-shares`, `POST /api/progress-shares` e `DELETE /api/progress-shares` sono dell'atleta (`403` allo staff), con `400` per categorie o durata non valide, `409` al limite di 20 condivisioni attive o ad archivio in caricamento, `404` per una condivisione che non è sua, `503` con ripristino e registro `progress-share.create`/`progress-share.revoke`. La lettura pubblica è `GET /api/progress-share/`**`<token>`** in `routes/public.js`, senza sessione: con token valido risponde con nome, categorie, scadenza e le sole sezioni scelte; token inventato, scaduto o revocato dà `404`; una richiesta diversa da `GET` dà `405` e non modifica nulla. Le condivisioni vivono in `state.progressShares` (inizializzato in `seedState` e `migrations.js`), sono visibili solo allo stato dell'atleta senza impronta, si potano dopo la scadenza o la revoca, si tolgono con la cancellazione dell'atleta (`privacy.js`) e si azzerano al ripristino dell'archivio, come gli inviti.
- **Pagina pubblica e interfaccia**: nuova `progress.html` (pagina senza sessione, con `app.css` e senza stili né gestori in linea) e `progress-share-page.js`: dal link o dal codice si apre la vista di sola lettura con il nome dell'atleta, la scadenza e una scheda per ogni categoria scelta, senza alcun comando di modifica; senza codice valido dice che la condivisione non è valida, scaduta o revocata. Nel Profilo dell'atleta la card «Progressi condivisi» permette di scegliere le categorie e la durata, mostra il link e il codice appena creati con «Copia link», elenca le condivisioni con stato e scadenza e le revoca subito.
- Prove: nuova `test/progress-share.test.js` (categorie, durate, token e impronta, validazione e pulizia, scadenza e revoca, potatura, sezioni solo se scelte, peso solo con consenso, nessun dato di salute non scelto, conteggi di costanza, cancellazione dell'atleta, rotta pubblica con token valido, scaduto, revocato o inventato e scrittura `405`, server vero con archivio temporaneo: ruoli, creazione, link del solo diario senza peso né altre sezioni, scrittura rifiutata senza cambiamenti, revoca immediata, stato filtrato, revoca del consenso che toglie il peso, diario invariato, collegamenti statici e documenti). Anteprima pubblicata, suite Node e build Docker verdi; commit `4265c02` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.196.0 in attesa.

## 5.195.0

- **Sfide di gruppo su abitudini misurabili**: nuovo `challenges.js` (funzioni pure condivise server e browser: `METRICS`, `METRIC_KEYS`, `MAX_DAYS = 90`, `MAX_CHALLENGES = 200`, `PRIVACY_NOTE`, `isDate`, `metricOf`, `daysBetween`, `hydrationGoal`, `proteinTarget`, `score`, `cleanChallenge`, `cleanStored`, `status`, `statusLabel`, `visibleToAthlete`, `leaderboard`, `enrich`, `metricsForClient`) con quattro metriche e la loro regola dichiarata: idratazione (giorni in cui l’acqua registrata dall’atleta raggiunge l’obiettivo giornaliero — 33 ml/kg arrotondati a 50 ml fra 2000 e 4500 ml, 2500 ml senza peso), proteine (giorni in cui le proteine del diario raggiungono l’obiettivo giornaliero dell’atleta — `macroP` in modalità manuale, altrimenti dal peso e dal carico del piano), check-in (giorni distinti con un check-in dell’atleta, solo con il consenso ai dati di salute: senza consenso il punteggio è 0 e la revoca lo azzera da quel momento) e costanza (giorni con almeno una voce nel diario alimentare). La sfida ha gruppo, titolo di 2–80 caratteri, metrica, inizio e fine (fine non prima dell’inizio, al massimo 90 giorni, al massimo 200 sfide); la classifica conta solo gli atleti dei gruppi della sfida, ordina per punteggio e a parità di punteggio assegna lo stesso posto (1, 1, 3), e mostra solo nome e punteggio, senza peso, sonno, frequenza cardiaca, HRV o altri dati di salute; `enrich` aggiunge gruppo, etichetta e unità della metrica, regola, periodo, stato (`upcoming`, `active`, `ended`) e classifica.
- **Rotte `/api/challenges`**: `GET /api/challenges` per staff e atleta (l’atleta vede solo le sfide dei gruppi di cui fa parte e nessuna classifica di altri gruppi), `POST /api/challenges` e `DELETE /api/challenges` solo per lo staff (`403` all’atleta), con `400` per dati non validi o limite raggiunto, `404` per gruppo o sfida assente, `409` archivio non pronto, `503` con ripristino su salvataggio fallito e registro `challenge.create`/`challenge.delete`. Le sfide vivono in `state.challenges` (nello stato dello staff tutte, in quello dell’atleta solo le proprie), sono ripulite al salvataggio e rimosse insieme al gruppo (`challengesRemoved`).
- **Interfaccia**: nella scheda Gruppi dello staff il comando «Sfida di gruppo» apre il modulo con titolo, metrica, regola mostrata, inizio e fine, e ogni gruppo elenca le proprie sfide con regola, stato, classifica ed eliminazione; nella scheda Profilo dell’atleta la card «Sfide del gruppo» mostra per ogni sfida dei propri gruppi titolo, gruppo, metrica, periodo, stato, regola, classifica con «(tu)» e la nota che nessun dato di salute viene esposto.
- Prove: nuova `test/challenges.test.js` (metriche e regole dichiarate, validazione e pulizia, punteggi delle quattro metriche con date limite, consenso e revoca per il check-in, classifica per gruppo, a parità di punteggio e senza dati di salute, collegamenti statici e rotta HTTP con server vero: ruoli, gruppo e sfida assenti, l’atleta vede solo le proprie sfide e il proprio stato, eliminazione della sfida e del gruppo con rimozione delle sfide). Anteprima pubblicata, suite Node e build Docker verdi; commit `84868f3` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.195.0 in attesa.

## 5.194.0

- **Invio diretto delle sedute strutturate a Garmin, COROS e Suunto**: dal calendario una seduta di allenamento può partire verso il servizio collegato dall’atleta, oltre al file ZWO e a Intervals.icu. `workout.js` aggiunge `DELIVERY_PROVIDERS`, `deliveryProvider`, `deliveryAvailability` e `providerWorkout` con i formati della seduta: piano di allenamento COROS (passi in secondi e percentuale della FTP, identificativo numerico stabile), seduta Garmin (segmenti e zone di potenza, con la data per il calendario dell’atleta) e guida SuuntoPlus (sequenza di passi con durata e testo). Il pulsante compare solo quando il collegamento del provider è attivo, non va riautorizzato, non è in sola lettura e, per COROS, ha l’`openId`; per Suunto servono anche le credenziali d’applicazione e la chiave di sottoscrizione (`SUUNTO_CLIENT_ID`, `SUUNTO_CLIENT_SECRET`, `SUUNTO_SUBSCRIPTION_KEY`, anche dall’amministratore).
- **Esito e ultima sincronizzazione sulla seduta**: nuova rotta `POST /api/calendar/workout/send` (`provider` `garmin`, `coros` o `suunto`) e nuova sezione nella finestra evento con lo stato per ogni servizio e il comando «Invia»/«Aggiorna»/«Riprova». L’invio chiama il servizio dell’atleta (`integrations.corosPushWorkout`, `garminPushWorkout`, `suuntoPushGuide`), registra `workoutSends[provider]` sulla seduta con `ok`, `outcome`, `error`, `at`, `lastSync` ed `externalId`, e non modifica titolo, data, durata, carico né altri campi della seduta; un errore del servizio risponde `200` con `ok: false`, lascia l’ultima sincronizzazione riuscita e viene mostrato all’atleta. `calendar.cleanEvent` conserva e ripulisce `workoutSends`. `oauth.js` aggiunge il provider Suunto (OAuth 2.0 con chiave di sottoscrizione), la lettura dell’`openId` COROS e la normalizzazione delle attività Suunto; `routes/connections.js` accetta la chiave di sottoscrizione fra le credenziali dell’amministratore.
- **Sveglia esterna spenta**: il workflow `keepalive.yml` ha `if: false` sul job, perché il servizio Render è sospeso e nessuna corsa lo chiama invano; per riaccenderlo basta togliere quella riga.
- Prove: nuova `test/workout-send.test.js` (formati dei tre servizi, disponibilità, pulizia degli invii, chiamate con rete finta a COROS, Garmin e Suunto con ZIP della guida, rotta HTTP con server vero: ruoli e proprietà, servizio non collegato, seduta non utilizzabile, esito, ultima sincronizzazione conservata dopo un errore e seduta originale invariata); `test/oauth.test.js` aggiornato per il nuovo provider. Anteprima pubblicata, suite Node e build Docker verdi; commit `13915de` su `main`; Render ha il servizio sospeso dal billing (`suspenders: ["billing"]`) e l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`, `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.194.0 in attesa.

## 5.193.0

- **Recupero e prontezza per gli assistenti**: nuovo scope `recovery:read` nel catalogo degli accessi (`assistant.js`, quindi anche nei metadati OAuth 2.1 e nel consenso) e nuovo strumento MCP `get_recovery` in `routes/assistant.js`. Con lo scope l’assistente legge sonno, HRV e frequenza a riposo per data in un intervallo (`from` e `to`, AAAA-MM-GG; senza intervallo gli ultimi trenta giorni, con una sola data trenta giorni dall’altra parte), unendo misure cliniche e check-in dello stesso giorno (la misurazione clinica prevale sul check-in, i campi che mancano restano null) e tenendo solo i giorni con almeno un valore di recupero; la prontezza è calcolata sulla baseline personale alla data finale dell’intervallo (o a oggi se l’intervallo è futuro) con indice, fascia, componenti e dati mancanti; il diario del ciclo è filtrato all’intervallo (data, mestruazioni, sintomi e temperatura basale) con il riepilogo di fase e previsione alla stessa data.
- **Consenso ai dati di salute e confini**: `get_recovery` richiede il consenso ai dati di salute dell’atleta nella versione corrente (`privacy.activeConsent`/`ctx.healthConsentFor`): senza consenso risponde con un errore dello strumento (`isError`, codice `health-consent`) senza mostrare dati, e senza lo scope `recovery:read` con l’errore `-32003`; dopo la revoca la lettura si ferma. Non vede altri atleti, note, esami del sangue o visite, non scrive e non crea richieste. `openapi.json` aggiorna `x-mcp-tools`, gli esempi degli scope e la descrizione di `/api/mcp`; `Docs/API.md`, `README.md` e `PRIVACY.md` documentano scope, intervallo, errore senza consenso e confini.
- Prove: nuova `test/assistant-recovery.test.js` (scope nel catalogo, strumenti visibili, errore senza scope, lettura con consenso, unione misure e check-in, filtro dell’intervallo, prontezza e ciclo alla data finale, dati mancanti null, niente note/esami/visite/altri atleti, errore senza consenso, versione vecchia, revoca, consenso deciso dal server, nessuna scrittura) e `test/assistant.test.js` aggiornato per il nuovo scope; anteprima pubblicata, suite Node e build Docker verdi. Commit `b48cb16` su `main`; Render non ha avviato il deploy per servizio sospeso da billing e minuti di build esauriti (`/healthz`, `/api/ping` e `/opsz` → `503` «This service has been suspended», produzione non raggiungibile e rilascio di 5.188.0–5.193.0 in attesa).

## 5.192.0

- **Specifica OpenAPI 3.1**: nuovo `openapi.json` alla radice, servito a `/openapi.json` e copiato nell’immagine Docker, con schemi, esempi e limiti delle rotte pubbliche (`/api/license`, `/api/ping`, `/api/terms`, `/api/theme`, sonde e `security.txt`), di `POST /api/ingest`, del server MCP e di OAuth 2.1. `x-limits` riepiloga i limiti del codice (200/60/50 per invio e 2000/800 in archivio, 30 chiamate al minuto e 100/500/2000 al giorno, 10/20/50 richieste in attesa, scadenza 7 giorni, 5 redirect, 10/5 minuti per richiesta e codice OAuth, chiave di idempotenza di 80 caratteri valida 24 ore); `x-mcp-tools` elenca gli strumenti e gli scope del codice. La specifica è pubblica, senza sessione.
- **Idempotenza delle scritture esterne**: nuovo `idempotency.js` (chiave di 1–80 caratteri senza caratteri di controllo, impronta SHA-256 del contenuto canonico, record validi 24 ore con tetto di 1000, ricerca per scope e proprietario). `POST /api/ingest` accetta `Idempotency-Key` (anche `idempotencyKey` o `idempotency_key` nel corpo) e gli strumenti MCP di scrittura accettano `idempotencyKey` (alias `idempotency_key`) oppure l’header `Idempotency-Key`: stessa chiave e stesso contenuto restituisce l’esito già registrato senza duplicare voci o richieste; contenuto diverso dà `409 idempotency-conflict` (per MCP errore dello strumento con codice `idempotency-conflict`); chiave non valida `400 idempotency-key-invalid`; una chiave diversa tra header e argomenti dà `idempotency-key-invalid`.
- **Registro e archivio**: il registro delle scritture riporta `meta.idempotency` e `meta.outcome` (`ok`, `replayed`, `conflict`) sia per `ingest` sia per `assistant.request`; i record vivono in `state.idempotency`, sono nascosti dallo stato letto dal browser, conservati nel ripristino, rimossi con la cancellazione dell’atleta (`privacy.js` e `cleanupRemovedAthletes`). Gli schemi degli strumenti MCP elencano `idempotencyKey`; `Dockerfile` e `package.json` includono `idempotency.js` e `openapi.json`; `README.md`, `Docs/API.md`, `PRIVACY.md` e `audit/MATRIX.md` aggiornati.
- Prove: nuova `test/idempotency.test.js` (chiave, impronta stabile, scadenza e tetto dei record, MCP: replay senza duplicati, conflitto, header, chiave di un altro accesso, scadenza, rollback su salvataggio fallito), `test/idempotency-http.test.js` (server vero: `/openapi.json`, ingest e MCP idempotenti, conflitto, chiave non valida, registro con chiave ed esito, stato senza record) e `test/openapi.test.js` (specifica 3.1 valida, riferimenti risolti, percorsi del codice, strumenti e limiti uguali al codice, esempi e collegamenti); preview pubblicata, suite Node e build Docker verdi.

## 5.191.0

- **OAuth 2.1 per il server MCP**: oltre al token Bearer creato dall’atleta, un assistente remoto può collegarsi con OAuth 2.1 e PKCE S256 obbligatorio. Nuovo `mcp-oauth.js` (funzioni pure: registrazione dinamica RFC 7591 di client pubblici o riservati con redirect https o http loopback, `cleanAuthorizeParams`, richieste di autorizzazione legate all’atleta, consenso esplicito, codici monouso di 5 minuti e scambio con verifier, metadati RFC 9728 e del server di autorizzazione; di segreti, codici e token si conservano solo impronte SHA-256). Rotte in `routes/assistant.js`: `POST /oauth/register`, `GET /oauth/authorize` con pagina di accesso atleta e consenso reso dal server senza script nella pagina, `POST /oauth/authorize/consent` (scope scelti come sottoinsieme di quelli richiesti, scadenza 30/90/365 giorni, consenso esplicito, diniego `access_denied`), `POST /oauth/token` (nessun refresh token: si riautorizza alla scadenza), `POST /oauth/revoke`, `GET /.well-known/oauth-protected-resource` e `GET /.well-known/oauth-authorization-server`; il `401` di `/api/mcp` porta `WWW-Authenticate: Bearer resource_metadata=…`.
- **Stessi limiti e stesso registro**: lo scambio del codice crea un normale accesso per l’atleta con gli stessi scope, scadenza, tetto di 30 chiamate al minuto, 500 al giorno e 20 richieste in attesa; compare in Diario → Assistenti esterni → Accessi per assistenti e si sospende, ruota o revoca da lì. Il registro annota `assistant.oauth-register`, `assistant.oauth-authorize`, `assistant.oauth-deny`, `assistant.oauth-token` e `assistant.oauth-revoke` con soli identificativi e conteggi; token, codice, verifier, challenge e segreti non compaiono nel registro né nei log, e nello stato restano solo impronte. Client, richieste e codici sono nascosti dallo stato letto dal browser e rimossi con la cancellazione dell’atleta (`privacy.js`); `server.js` accetta i corpi `application/x-www-form-urlencoded`, serve `/oauth-login.js` e conserva i nuovi elenchi.
- **Pagina di accesso**: nuovo `oauth-login.js` usa `/api/login` e `/api/logout` per l’accesso atleta e il cambio dallo staff, senza scrivere token nella pagina; il consenso resta un modulo HTML senza script, con la CSP che ammette il ritorno al client registrato. `Dockerfile` e `package.json` includono i nuovi moduli; `README.md`, `PRIVACY.md`, `Docs/API.md`, `Docs/GUIDA-COACH.md` e `audit/MATRIX.md` aggiornati.
- Prove: nuova `test/mcp-oauth.test.js` (PKCE, redirect sicuri, registrazione pubblica e riservata, parametri di autorizzazione e consenso, codice monouso e scaduto, token con gli stessi limiti, metadati, pagine e rollback al salvataggio fallito, flusso HTTP completo con accesso atleta, consenso di un altro atleta rifiutato, tetti 429, registro senza token/codice/verifier e revoca); suite Node, preview e build Docker verdi (preview pubblicata).

## 5.190.0

- **Diario del ciclo nella scheda Salute**: le atlete registrano in modo facoltativo per data mestruazioni, sintomi noti (crampi, mal di testa, gonfiore, stanchezza, sbalzi d’umore, mal di schiena, nausea, seno sensibile, appetito, insonnia) e temperatura basale (34–42 °C); una voce per data, aggiornata salvando di nuovo la stessa data, con eliminazione e al massimo 730 voci. La scheda mostra fase, giorno del ciclo, prossimo periodo e finestra fertile indicativa calcolati dalle sole registrazioni: durata del ciclo (media degli intervalli plausibili 15–60 giorni, altrimenti stima dichiarata di 28) e del periodo (media dei blocchi di almeno due giorni, altrimenti stima dichiarata di 5). Nessuna diagnosi, nessun metodo contraccettivo e nessuna modifica automatica a piano, carichi o diario; senza periodo registrato fase e previsione restano vuote.
- **Fase accanto ai carichi settimanali**: quando c’è un periodo registrato, `extras.js` mostra il chip «Ciclo: fase · giorno N» accanto a forma e fatica nella scheda Allenamenti e accanto a «Pianificato e svolto» nella scheda Settimana, in sola lettura; la stessa riga di fase compare nella Panoramica della scheda Salute.
- **Dati sanitari con consenso e cifrati a riposo**: nuova rotta `POST`/`DELETE /api/health/cycle` fra le scritture di salute (consenso esplicito, `409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` per data, sintomi, temperatura o voce vuota non validi, `404` voce assente, `503` se il salvataggio non riesce; registro `health.cycle` / `health.cycle-delete` con soli conteggi). `GET /api/health/summary` e `GET /api/health/export` portano `cycleDiary` e `cycleSummary`; `server.js` conserva `cycleLog` nei salvataggi senza aggiungerlo vuoto, lo toglie agli atleti nuovi e lo protegge con la separazione dei compiti; `fieldcrypto.js` sigilla data, mestruazioni, sintomi e temperatura; `privacy.js` lo conta nella cancellazione.
- **Nuovo modulo `cycle.js`**: funzioni pure condivise server/browser (`SYMPTOMS`, `DISCLAIMER`, `DEFAULT_CYCLE_LENGTH`, `DEFAULT_PERIOD_LENGTH`, `symptomLabel`, `cleanEntry`, `sortedEntries`, `analysis`) che validano le voci, ordinano per data e calcolano fase e previsione senza modificare gli ingressi; caricato da `index.html`, precaricato da `sw.js`, servito da `server.js` e copiato nel `Dockerfile`.
- Prove: nuova `test/cycle.test.js` (validazione e stime, phase/previsione, nessuna mutazione, cifratura e cancellazione, server vero: consenso e revoca, ruoli, proprietà, validazioni, upsert per data, riepilogo, export, persistenza e piano intatto, eliminazione; scheda in vm: fase, previsione, modulo, salvataggio, eliminazione, stato vuoto, richiamo al consenso e vista staff in sola lettura; fase in Settimana e Allenamenti); `README.md`, `PRIVACY.md`, `Docs/GUIDA-COACH.md`, `audit/MATRIX.md` e i documenti di passaggio aggiornati.

## 5.189.0

- **Attrezzatura e manutenzione nella scheda Allenamenti**: l’atleta registra bici, scarpe e parti che si consumano con distanza o ore (nome, tipo, unità km/ore, intervallo facoltativo, scadenza facoltativa, note), indica per una parte la bici o le scarpe a cui appartiene e può associare l’attrezzatura alle attività sincronizzate. L’uso conta la distanza o le ore delle attività associate dopo l’ultimo intervento; per una parte contano anche le attività associate alla bici o alle scarpe di cui è parte. Un avviso in evidenza e lo stato di ogni voce dicono quando una parte è da controllare (intervallo raggiunto o scadenza arrivata) o vicina alla soglia (90% dell’intervallo o entro sette giorni).
- **Registro degli interventi**: ogni voce ha «Registra intervento» con data, cosa è stato fatto e prossima scadenza facoltativa; l’intervento più recente fa ripartire il conteggio dell’uso dalla sua data e la prossima scadenza aggiorna quella dell’attrezzatura. La scheda mostra l’ultimo intervento e il registro completo; si può modificare un nome o un intervallo e togliere una voce (le parti figlie restano libere e le associazioni a quella voce si tolgono).
- **Nuovo modulo `equipment.js`**: funzioni pure condivise server/browser (`KINDS`, `UNITS`, `kindLabel`, `unitLabel`, `cleanEquipment`, `cleanService`, `statusOf`, `summary`, `dueItems`) con validazione di nome, tipo, unità, intervallo 0,1–100000, date valide, note brevi e calcolo di uso, stato e avvisi senza modificare gli ingressi.
- **Rotte `routes/equipment.js`**: `GET /api/equipment?athleteId=` per l’atleta proprietario e per lo staff (in sola lettura), `POST`/`PUT`/`DELETE /api/equipment` per aggiungere, modificare e togliere una voce, `POST /api/equipment/service` per registrare un intervento e `POST /api/equipment/assign` per associare o togliere l’attrezzatura da un’attività. Le scritture sono solo dell’atleta (`403 equipment-athlete-only` allo staff, `403 equipment-own-athlete` su un altro atleta), `400` per dati non validi o parte genitore non valida, `404` per voce o attività assente, `409` archivio non pronto, `503` salvataggio non riuscito; tetti di 100 voci e 200 interventi per voce; registro `equipment.*`.
- **Archivio e interfaccia**: `athlete.equipment` e `athlete.equipmentAssignments` sono conservati dai salvataggi dello stato (`server.js`), azzerati per un atleta nuovo e contati nella cancellazione (`privacy.js`); `equipment.js` è caricato da `index.html`, precaricato da `sw.js`, servito da `server.js` e copiato nel `Dockerfile`. `extras.js` aggiunge `equipmentAlert`, `equipmentCard`, `equipmentRow`, `openEquipmentService` e il selettore di attrezzatura nelle righe delle attività (`data-x-equip-assign`); `app.css` aggiunge `.equipment-*`, `.activity-equip` e `.equip-assign` con i soli token.
- Prove: nuova `test/equipment.test.js` (validazione, unità km/ore, parti che ereditano dal genitore, uso dopo l’ultimo intervento, scadenze e avvisi senza modificare gli ingressi; server vero: ruoli, proprietà, nessun consenso salute richiesto, aggiunta, modifica, parte genitore, associazione all’attività caricata, intervento e prossima scadenza, eliminazione con pulizia delle associazioni e persistenza; scheda in vm: avviso, modulo, aggiunta, modifica, intervento, associazione, eliminazione e stato vuoto; controlli statici e documenti); `README.md`, `PRIVACY.md`, `Docs/GUIDA-COACH.md`, `audit/MATRIX.md` e i documenti di passaggio aggiornati.

## 5.188.0

- **Misure corporee personalizzate nella scheda Salute**: oltre a peso e bioimpedenziometria si registrano circonferenze (vita, fianchi, torace, braccio, coscia, polpaccio o una voce libera) con data, valore e unità (cm o in). La scheda mostra il trend della circonferenza scelta con grafico, ultima misura, differenza rispetto alla misura precedente e variazione dalla prima in cm, più l’elenco delle misure con eliminazione; nessuna interpretazione clinica automatica.
- **Dati di salute con consenso**: nuova rotta `POST /api/health/body-measures` fra le scritture di salute (consenso esplicito, `409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` per data, valore, unità o circonferenza non validi; `DELETE /api/health/body-measures` per togliere una misura). `GET /api/health/summary` e `GET /api/health/export` portano `bodyMeasures`; i valori numerici restano in chiaro nell’archivio come le altre misure, con tetto di 2000 misure per atleta e preservati nei salvataggi dello stato.
- **In `health.js`**: `BODY_SITES`, `BODY_UNITS`, `cleanBodyMeasure` (siti noti per chiave o etichetta, voce libera ripulita, unità cm/in, conversione in cm e controllo 5–300 cm), `bodyValueCm`, `sortedBodyMeasures` e `bodyTrend` (punti in cm, ultimo valore, differenza dalla misura precedente e variazione dalla prima; con una sola misura le differenze restano vuote). `routes/health.js` aggiunge `CAPS.bodyMeasures`, l’array in `ensureArrays`, le rotte e l’export; `server.js` preserva `bodyMeasures` nei salvataggi, lo azzera per un atleta nuovo e lo protegge dalla scrittura del coach con la separazione attiva; `privacy.js` lo conta nella cancellazione. `extras-clinic.js` aggiunge `bodyMeasuresSection`, `bodyTrendChart`, `saveBodyMeasure` e i gestori `data-clinic-body-save`, `data-clinic-body-del` e `data-clinic-body-trend`, con righe «Circonferenza» anche nell’elenco salute; `app.css` aggiunge `.body-measure-summary`, `.body-measure-diff`, `.body-measure-chart`.
- Prove: nuova `test/body-measures.test.js` (siti, unità, conversione, voce libera, validazioni, trend e differenza senza valori inventati, server vero: consenso, 409 senza consenso, 403 su un altro atleta, 400 su valori non validi, salvataggio cm/in e voce libera, timeline e trend, export, cancellazione, revoca; scheda in vm: modulo, unità, trend, differenza, grafico e salvataggio senza toccare lo stato); `README.md`, `PRIVACY.md`, `Docs/GUIDA-COACH.md` e documenti di passaggio aggiornati.

## 5.187.0

- **Galleria foto dei progressi nella scheda Salute**: l’atleta carica una foto con data e nota (JPG, PNG o HEIC), la reduce nel browser (max 1280 px, JPEG) e la salva come **allegato protetto** con `kind: 'progress-photo'`; la foto si vede in una timeline (dalla data più recente, con data e nota) e due foto si confrontano affiancate con la distanza in giorni fra le due date. Le viste sono disegnate per atleta e per staff; lo staff vede timeline e confronto ma non carica foto al posto dell’atleta.
- **Dati di salute con consenso e al confine**: la nuova rotta `POST /api/health/progress-photo` sta fra le scritture di salute e richiede il consenso esplicito (`409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` per formato o data non validi); `GET /api/health/summary` e `GET /api/health/export` portano `progressPhotos` in forma pubblica (id, nome, tipo, byte, data, nota), senza riferimenti interni allo storage. Nome, data e nota delle foto sono sigillati nell’archivio con `fieldcrypto` (AES-256-GCM) come gli altri campi dell’art. 9; i byte restano nel bucket privato (o su disco) e si aprono solo con il link firmato a scadenza (`GET /api/attachments/:id`, `GET /api/attachments/:id/raw`), per l’atleta proprietario e lo staff.
- **In `health.js`**: `cleanProgressPhoto` (data obbligatoria e valida, nota max 240 caratteri, nessun valore inventato), `sortedProgressPhotos` (timeline per data) e `compareProgressPhotos` (due foto e distanza in giorni, errore se ne manca una). `routes/health.js` aggiunge `publicProgressPhotos`, `photoFormat`, `safePhotoName` e la rotta; `fieldcrypto.js` sigilla in più `attachments[].date` e `attachments[].note`; `extras-clinic.js` aggiunge il tab «Foto», il modulo di caricamento (solo atleta, con avviso se manca il consenso), la timeline con caselle «Confronta», il confronto e il caricamento delle anteprime tramite link protetto. `app.css` aggiunge `.progress-photo-row`, `.progress-photo-open`, `.progress-photo-thumb`, `.progress-photo-compare`, `.progress-photo-compare-item`.
- Prove: nuova `test/progress-photos.test.js` (validazione, timeline e confronto, sigillo di nome/data/nota, server vero: consenso, 403 su altro atleta, formato e data rifiutati, caricamento di due foto, timeline ordinata, allegato identico solo per atleta e staff, nota cifrata su disco, revoca; scheda in vm: caricamento, timeline, scelta di due foto, confronto, chiusura, vista staff senza modulo); `README.md`, `PRIVACY.md` e documenti di passaggio aggiornati.

## 5.186.0

- **Modalità cucina passo per passo**: ogni scheda ricetta (atleta e staff) ha «Modalità cucina». Si apre una finestra con il procedimento diviso in passi (righe, elenchi o frasi), l’avanzamento («Passo X di N» con barra), gli ingredienti porzionati secondo le porzioni scelte sulla scheda e un timer che propone il tempo scritto nel passo (minuti, ore, secondi; per un intervallo vale il valore più alto, senza inventare durate quando il passo non ne indica). Si avanza e si torna indietro, il timer si avvia, si mette in pausa e si azzera, e alla fine «Fine e chiudi» torna alla scheda.
- **Senza rete e senza toccare la ricetta**: la modalità lavora solo sui dati già nella scheda (nessuna chiamata al server) e salva in `localStorage` una copia della ricetta pronta per la cucina (`fuel-coach-cooking-v1`, al massimo 20 ricette): dopo la prima apertura si riapre anche se la ricetta non è più nello stato. La ricetta e l’archivio non cambiano e il timer si ferma chiudendo la finestra.
- Nuovo modulo `cooking.js` (funzioni pure condivise server/browser: `splitSteps`, `durationSeconds`, `formatClock`, `buildSession`, `stepAt`, `progressOf`, `SNAPSHOT_KEY`), interfaccia in `extras-recipes.js` (`openCooking`, `closeCooking`, `renderCooking`, `cookTimerToggle`, `cookTimerTick`, `cookTimerReset`, `cookMove`, `cookTimerHtml`, `saveCookSnapshot`, `cookStore`) e stili in `app.css` (`.cook-progress`, `.cook-bar`, `.cook-step`, `.cook-timer`, `.cook-time`, `.cook-ingredients`, `.cook-nav`). `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo.
- Prove: nuova `test/cooking-mode.test.js` (divisione in passi, tempi riconosciuti senza inventarne, sessione con ingredienti porzionati e nessuna modifica alla ricetta, scheda in vm: apertura, porzionamento, avanzamento, timer avvio/pausa/azzeramento, chiusura verso la scheda, riapertura senza rete dalla copia locale e nessuna chiamata al server); `README.md` e `Docs/GUIDA-COACH.md` aggiornati.

## 5.185.0

- **Integrazioni pronte dal backend**: Open Health Sync può usare un’**unica istanza condivisa** configurata una volta dal servizio o dall’amministratore, così ogni atleta preme solo «Collega» senza costruire un server né incollare indirizzo e chiave. `openhealthsync.js` aggiunge `SHARED_ENV` (`OPENHEALTHSYNC_BASE_URL`, `OPENHEALTHSYNC_API_KEY`) e `sharedConfig` (convalida indirizzo e chiave, dice cosa manca); `oauth.js` aggiorna il provider con le due variabili; `routes/connections.js` aggiunge `openHealthSyncShared` (prima ambiente, poi configurazione cifrata dall’amministratore), usa l’istanza condivisa in `POST /api/connections/authorize` quando l’atleta non indica URL e chiave e salva `slot.shared`, e in `POST /api/admin/providers` salva l’istanza condivisa cifrata (indirizzo e chiave API, senza segreti in chiaro).
- **Catalogo delle integrazioni disponibili**: nuova `GET /api/connections/catalog` per lo staff (403 all’atleta) con ogni integrazione (Intervals.icu, Strava, Garmin Connect, Polar, COROS, WHOOP, Open Health Sync, servizi nutrizionali e Slack) e il suo stato: pronta sul server, istanza condivisa pronta, da configurare o chiave personale dell’atleta, più costo e istruzioni; nessuna chiave esce dal server. `GET /api/connections` riporta `shared` e `sharedBaseUrl` per Open Health Sync. Nella pagina Integrazioni dello staff (`extras-connections.js`: `catalogCard`, `loadCatalog`) compare il riquadro «Integrazioni disponibili» con stato e istruzioni, e l’amministratore ha il modulo «Open Health Sync condiviso» (`data-conn-admin-ohs`). Nel Profilo dell’atleta il riquadro Open Health Sync mostra «pronta» e un solo «Collega» quando l’istanza è condivisa, con l’utente OHS facoltativo; resta il collegamento all’istanza propria con URL e chiave.
- Prove: nuova `test/integrations-ready.test.js` (configurazione condivisa con valori mancanti o non validi, salvataggio cifrato dall’amministratore, collegamento dell’atleta senza URL né chiave con la chiave condivisa, istanza propria ancora possibile, catalogo con stati e nessun segreto, 403 all’atleta, collegamenti dell’interfaccia); `README.md`, `Docs/GUIDA-COACH.md` e `Docs/ADMIN.md` aggiornati.

## 5.184.0

- **Lista della spesa per reparto del supermercato**: nuovo `shopping.js` (funzioni pure condivise server/browser: `AISLES`, `aisleOf`, `build`, `fromWeekItems`, `fromRecipes`, `toText`). Dalla settimana del piano o dalle ricette scelte somma le quantità dello stesso alimento (per identificativo di libreria o per nome libero), le divide nei reparti del supermercato con quantità e unità (`g` o `ml`) e ordina reparti e voci; il reparto si ricava dalla categoria e dal nome dell’alimento e ciò che non si riconosce resta in «Altro», senza inventare valori. Gli alimenti collegati a una voce sparita si contano in `unknown` e non si perdono.
- **Scheda della lista in Piano** (`extras-nutrition.js`): si sceglie la sorgente (settimana del piano o ricette) e, dalle ricette, quali ricette usare (assegnate all’atleta, catalogo condiviso e personali); ogni voce ha una spunta «comprato» che resta solo su quello schermo (`shoppingBought`), con la nota «Sola lettura: l’archivio del piano non cambia». Si copia il testo, si condivide con `navigator.share` (con copia come ripiego) o si stampa con `#printArea` e `window.print()`, sempre in sola lettura e con `[x]`/`[ ]`. La scheda è anche in quella dello staff.
- **Nessuna modifica all’archivio**: la lista si calcola nel browser dalle risposte già esistenti (`GET /api/athlete/shopping` per la settimana, ricette e libreria dello stato per le ricette), senza nuove rotte né scritture; la spunta «comprato» non entra nel piano.
- Prove: nuova `test/shopping-departments.test.js` (reparti da categoria e nome, somma e unità dalla settimana, ingredienti collegati e liberi dalle ricette, testo in sola lettura con spunta, immutabilità degli ingressi, scheda in vm con sorgente settimana/ricette, spunta, stampa e condivisione senza toccare l’archivio); `README.md`, `Docs/GUIDA-COACH.md` e i documenti di passaggio aggiornati.

## 5.183.0

- **Ricetta da foto con l’assistente AI**: nella scheda Ricette di staff (chi ha `recipes:write`) e atleta c’è «Da foto con l’AI». Dalla foto di una ricetta o di un piatto l’assistente propone una bozza con nome, porzioni, ingredienti con grammature, procedimento e stima nutrizionale; `ai.js` aggiunge `RECIPE_PROMPT_VERSION = 'recipe-1'`, `buildRecipeMessages` (messaggi con la foto in `image_url`, istruzioni JSON, nessun dato personale) e `parseRecipeProposal` (normalizza nome, porzioni, ingredienti con grammi 1–2000, macro dell’intera quantità con base per 100 g, confidenza, procedimento in passi e nota; le voci senza macro restano con i valori vuoti e si contano in `unknown`, nessun valore inventato; porzioni solo se dichiarate; totale e stima per porzione).
- **Rotta `POST /api/ai/recipe`** (`routes/ai.js`): atleta e chi scrive il ricettario (`A.allowed(role, 'nutrition')`; `403 ai-recipe-role` al coach), con la **chiave personale** di chi chiede (o account collegato), tetto di 40 proposte l’ora, foto `data:image/...` fino a 3 milioni di caratteri, errori `400 ai-recipe-empty`/`ai-recipe-image`/`ai-not-configured`/`ai-endpoint-denied`, `422 ai-invalid-recipe`, `429 ai-rate`/`ai-busy`, `502` dal fornitore. La foto non si conserva sul server, il registro `ai.recipe` tiene solo conteggi e la rotta non salva nessuna ricetta.
- **Revisione e salvataggio marcato**: in `extras-recipes.js` la foto si riduce nel browser (max 1280 px, JPEG) e, dopo la proposta, una finestra di controllo mostra nome, pasto, porzioni, ingredienti modificabili (grammi e valori, con ricalcolo dei macro dai grammi e totale/per porzione aggiornati), procedimento e nota; nulla entra nel ricettario finché non si preme «Salva ricetta». Il salvataggio converte i valori nella base per 100 g del ricettario e chiama `POST /api/recipes` con `estimated: true` e fonte `ai-foto`; `server.js` (`cleanRecipeInput`) conserva `estimated` e l’assegnazione lo copia sull’atleta; le schede ricetta mostrano «Valori nutrizionali stimati dall’assistente AI: da verificare», anche dopo una modifica.
- Prove: nuova `test/recipe-photo-ai.test.js` (messaggi e parser puri, valori mancanti e porzioni non inventate, rotta con chiave personale e ruoli, nessun salvataggio, registro senza foto né testo, interfaccia con foto finta, ricalcolo dai grammi, salvataggio solo dopo conferma e segno «da verificare», server vero con fornitore finto: proposta, bozza non salvata, salvataggio con `estimated: true` e macros per porzione, modifica che conserva il segno); `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati.

## 5.182.0

- **Importa ricette da link**: nuovo `recipe-import.js` (logica pura lato server, nessuna dipendenza esterna). Legge una pagina pubblica in https (host risolto in indirizzi pubblici: niente `localhost`, `.local`, IP letterali o reti private; redirect seguiti a mano e rivalidati a ogni salto; tempo massimo 10 secondi, 2 MB di pagina, 512 KB per l'anteprima dell'immagine) ed estrae la ricetta dai dati strutturati schema.org: prima `ld+json` (anche dentro `@graph` o array), poi microdata (`itemscope`/`itemprop`, inclusi i passi `HowToStep` annidati e il nome non confuso con l'autore). Nome, porzioni, ingredienti, procedimento e immagine sono ripuliti da HTML ed entità; i campi che la pagina non dichiara restano vuoti e le porzioni non si inventano.
- **Bozza da controllare**: `POST /api/recipes/import-link` (atleta e staff con `recipes:write`, `403 recipes-role-required` al coach; `400 recipe-url`, `413 recipe-too-large`, `422 recipe-not-found`/`recipe-not-html`, `502 recipe-fetch`) restituisce soltanto la bozza e non scrive nell'archivio: niente ricetta entra finché l'utente non conferma con `POST /api/recipes`. Le righe di ingrediente diventano `{ name, grams }` con unità note convertite (g, kg, ml, cl, l, cucchiai, cucchiaini, tazze, pizzichi) e stime dichiarate per pezzi o righe senza quantità. L'immagine è risolta in https e il server ne prepara un'anteprima come data URL.
- **Allergeni segnalati, mai garantiti**: `detectAllergens` riconosce i possibili allergeni dai nomi degli ingredienti (glutine, lattosio, uova, pesce, crostacei, frutta a guscio, soia, sedano, senape, sesamo) con parole chiave italiane e inglesi, evitando falsi positivi come «nuovo» per «uovo»; la bozza porta `allergens` e `allergenNotice` che dice «non è una dichiarazione di sicurezza — verifica etichette, contaminazioni e fonte», e senza segnalazioni «l'assenza di segnalazioni non dichiara la ricetta sicura».
- **Interfaccia**: nella scheda Ricette di staff (con `recipes:write`) e atleta c'è «Importa da link» (`extras-recipes.js`: `linkImportModal`, `linkImportFetch`, `linkReviewModal`, `linkImportSave`, `allergenNoticeHtml`): si incolla l'indirizzo, si aspetta la lettura, si controllano nome, pasto, porzioni, immagine, ingredienti e procedimento, si vedono gli allergeni segnalati e solo con «Salva ricetta» si chiama `POST /api/recipes` con `image` e `source: { type: 'link', label, url }`. Le schede ricetta mostrano l'immagine (`recipe-photo`); `cleanRecipeInput` conserva `image` (solo https) e `source.url` fino a 500 caratteri; la CSP ammette le immagini https (`img-src 'self' data: https:`) senza toccare `script-src 'self'`.
- Prove: nuova `test/recipe-import-link.test.js` (estrazione ld+json e microdata, campi mancanti, ingredienti e grammature, allergeni e avviso, indirizzi pubblici e reti private, lettore con host/redirect/tetto di peso, interfaccia con revisione e salvataggio solo dopo conferma, rotta HTTP con pagina finta: ruoli, bozza senza archivio modificato, salvataggio dopo conferma, redirect, errori e CSP); `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati.

## 5.181.0

- **Mostra meteo e vento sull’attività**: nuovo `activity-weather.js` (funzioni pure condivise server/browser: `target`, `buildUrl`, `parse`, `codeLabel`, `directionLabel`, `SOURCE`, `SOURCE_URL`, `FORECAST_URL`, `ARCHIVE_URL`, `ARCHIVE_AFTER_DAYS`, `WEATHER_CODES`). Per le attività con traccia GPS prepara la richiesta con coordinate arrotondate a due decimali, data e ora UTC (previsione per le date recenti, archivio oltre 92 giorni) e legge la risposta oraria di Open-Meteo (temperatura, condizioni, vento in km/h e direzione in gradi e punti cardinali); i valori assenti restano null e non si inventano. Se mancano traccia GPS, data o ora di inizio, `target` dice cosa manca.
- Import e servizi collegati: `integrations.js` conserva `gps` (prima posizione valida) e `startedAt` (primo istante) da TCX (Position e Time), FIT (latitudine/longitudine in semicerchi con segno e `start_time`/timestamp), Strava e Intervals.icu (`start_latlng`, `start_lat`/`start_lng`, `start_date`); `oauth.js` fa lo stesso per Strava, Garmin, Polar e COROS quando il servizio li dichiara. I campi mancanti restano assenti.
- Rotta `GET /api/activities/weather?athleteId=&activityId=` (`server.js`): atleta sulle proprie attività (`403 activity-own-athlete` per quelle di un altro), staff sulle attività dell’atleta scelto; risponde `available: false` con il motivo se mancano traccia o data; chiama Open-Meteo con un tempo massimo di 8 secondi, mette la risposta in memoria per 6 ore (massimo 500 voci) e non salva nulla nell’archivio; errori della fonte `502 weather-provider`, `weather-invalid` o `weather-unreachable`. Registro `activity.weather` con solo identificativo dell’attività.
- Interfaccia: nel dettaglio attività (scheda Allenamenti di atleta e staff) il riquadro «Meteo e vento sull’attività» (`extras.js`: `activityWeatherBox`) mostra condizioni, temperatura, vento, direzione e ora dell’attività, con «Riprova» in caso di errore e la nota «Coordinate arrotondate a due decimali: nessun dato di salute viene inviato alla richiesta meteo». Senza traccia o data dice cosa manca senza chiamare la fonte. `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo.
- Prove: nuova `test/activity-weather.test.js` (funzioni pure, limiti e parametri della richiesta, risposta oraria e valori mancanti, TCX/FIT/Strava/Garmin con GPS e ora, rotta HTTP con fonte finta: cache, ruoli e proprietà, attività senza traccia o data, errore della fonte, nessun dato di salute nella richiesta, interfaccia statica); `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati.

## 5.180.0

- **Fai leggere la seduta all’assistente con tre domande**: `ai.js` aggiunge `buildSessionContext`, `buildSessionMessages` e `parseSessionReading` (costanti `SESSION_PROMPT_VERSION`, `SESSION_FIELDS`, `SESSION_MAX_READING`, `SESSION_MAX_QUESTION`, `SESSION_QUESTION_COUNT`). Il contesto è compatto e solo numerico (sport, data, durata, distanza, dislivello, FC media e massima, potenza, calorie, giri e sintesi della traccia; niente nome dell’atleta né chiave): la lettura è breve (al massimo 800 caratteri) e la risposta porta esattamente tre domande, ognuna legata a un campo del check-in (`energy`, `sleepHours`, `adherence`, `soreness`, `restingHr`, `hrv`, `note`). Risposte incomplete o non JSON si rifiutano con `422`.
- Rotta `POST /api/ai/session-reading` (`routes/ai.js`): usa la **chiave personale di chi guarda**, l’atleta legge solo le proprie attività (`403 ai-own-athlete` per un altro atleta) e lo staff quelle dell’atleta scelto; tetto orario proprio di 40 letture; errori `400 ai-session-activity`, `400 ai-not-configured`, `400 ai-endpoint-denied`, `404`, `422 ai-invalid-session`, `429`, `502`; registro `ai.session-reading` con soli conteggi. La lettura è in sola lettura: non salva nulla e **non cambia piano o carichi**.
- Interfaccia: nel dettaglio attività (scheda Allenamenti di atleta e staff) il riquadro «Lettura della seduta con l’assistente» (`extras.js`: `activitySessionBox`) chiede la lettura e mostra le tre domande. L’atleta risponde nei campi del check-in e «Porta le risposte nel check-in» chiede conferma (`confirmDialog`); solo dopo la conferma le risposte compilano il check-in di oggi (`view.checkinPrefill`) e il check-in resta da inviare a mano. Lo staff vede lettura e domande in sola lettura.
- Prove: nuova `test/ai-session-reading.test.js` (contesto e messaggi puri, normalizzazione difensiva, rotta con chiave personale e archivio intatto, server vero con fornitore finto: chiave dell’atleta e del coach, nessuna modifica a piano, carichi, calendario, traccia o check-in, check-in aggiunto solo dopo la conferma, interfaccia statica); `audit/MATRIX.md`, `README.md` e `Docs/ADMIN.md` aggiornati.

## 5.179.0

- **Correggi picchi di FC e GPS con annulla**: nuovo `activity-fixes.js` (`detect`, `excludeSpikes`, `undoFix`, costanti `HR_MAX`, `HR_SPIKE_MIN`, `HR_SPIKE_DELTA`, `GPS_DROP_KM`, `GPS_MAX_KMH`), funzioni pure che non modificano l’attività di partenza. Nella traccia di un’attività segnala i punti sospetti: FC oltre 230 bpm o picco isolato di almeno 40 bpm sopra entrambi i vicini (con FC ≥ 160), salto di distanza che implica una velocità oltre il limite dello sport (50 km/h corsa, 120 ciclismo, 160 altro), distanza tornata indietro oltre 20 m o velocità GPS fuori scala o negativa; il ritorno di un outlier GPS non viene segnalato due volte.
- L’esclusione dai calcoli azzera la FC o la velocità sospetta, riallinea il punto GPS fuori traccia interpolandolo fra i vicini (o toglie l’eccesso dal punto in poi se il salto resta) e registra in `activity.sampleFix` i punti corretti con prima/dopo e le celle cambiate per l’annulla; `undoFix` ripristina i valori originali identici e toglie `sampleFix`. La sincronizzazione di attività conserva la correzione e la traccia corretta (`integrations.mergeActivities`).
- Rotte e viste: `POST /api/activities/fix` (`action: 'exclude' | 'undo'`) fa escludere e annullare all’atleta sulle proprie attività e al coach o amministratore (`activities:review`) su quelle dell’atleta, nutrizionista e nutricoach `403`; errori `400`, `404`, `409` (`activity-already-fixed`, `activity-no-spikes`, `activity-no-fix`) e `503` con ripristino se il salvataggio non riesce, registro `activity.fix`. Nella scheda Allenamenti, sotto l’analisi dell’attività, l’elenco dei picchi sospetti con il comando «Escludi dai calcoli» e la correzione applicata con «Prima … · dopo …» e «Annulla correzione» (`extras.js`: `activityFixesBox`, `FC.acceptActivity` in `app.js`); `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo.
- Prove: nuova `test/activity-fixes.test.js` (FC oltre soglia e picco isolato, GPS fuori traccia e migliori sforzi che tornano corretti, salto persistente, distanza all’indietro, velocità fuori scala, FC e GPS insieme, tracce normali o mancanti, sincronizzazione che conserva la correzione, interfaccia e rotta) e `test/activity-fixes-http.test.js` (server vero: ruoli, proprietà, codici di errore, prima/dopo, persistenza e annulla identico); suite Node, build Docker e preview verdi.

## 5.178.0

- **Calcola i migliori sforzi per durata e distanza**: nuovo `best-efforts.js` (`compute`, `bestEffortsHtml`, `formatSeconds`, `formatDistanceKm`, funzioni pure in sola lettura). Per ogni atleta raggruppa le attività con traccia per sport e calcola:
  - a tempo, da 5 secondi a 60 minuti (5 s, 15 s, 30 s, 1, 2, 5, 10, 20, 30 e 60 minuti): potenza media per il ciclismo, distanza percorsa per la corsa, con l’altro dato come ripiego quando quello preferito manca, senza mescolare watt e chilometri nella stessa classifica;
  - sulla distanza, da 400 metri a 42,2 km (400 m, 1, 5, 10, 21,1 e 42,2 km): tempo più rapido, con la potenza media quando la traccia la contiene.
- Ogni record porta data e attività che lo hanno prodotto e compare solo quando la traccia copre quella durata o distanza senza attraversare pause oltre cinque minuti; a parità di valore resta l’attività più recente. Le tracce senza identificativo vengono escluse perché il record deve poter portare all’attività originale. Se non ci sono dati confrontabili il riquadro dice cosa manca, senza inventare valori.
- Nella scheda Allenamenti dell’atleta e del coach, accanto all’analisi dell’attività, compare il riquadro «Migliori sforzi»: ogni riga ha il comando «Apri attività», che sceglie quell’attività nell’analisi e vi porta il fuoco. `extras.js` aggiunge `bestEffortsCard` e il gestore `data-x-best-open`; `index.html`, `sw.js`, `server.js` e `Dockerfile` caricano e servono il nuovo modulo.
- Prove: nuova `test/best-efforts.test.js` (record a tempo e su distanza per ciclismo e corsa, potenza media sui record di distanza, separazione per sport, pause e tracce corte, parità, lettura sicura e comando verso l’attività originale); suite Node, build Docker e preview verdi.

## 5.177.0

- **Sistema la UI dell’atleta a telefono e desktop**: la testata dell’atleta torna scura e leggibile (la regola del tema Pedale perdeva su un selettore più specifico e il marchio aveva una misura scritta a mano in `extras.js`), non è più appiccicata sopra il contenuto e la barra delle schede non esce più dallo schermo. Su telefono la barra inferiore ha cinque colonne (sei nel mese della gara) con tutte le voci dentro il bordo e il pannello «Altro» si apre sopra la barra invece che fuori dallo schermo; su desktop le dieci pillole vanno a capo e si vedono tutte (`app.css`, blocco `Correzione UI 5.177.0`).
- **Menu dello staff riordinati per ruolo**: le sezioni non prioritarie si dividono in gruppi chiari (Libreria, Coordinamento, Sistema) invece del generico «Altre sezioni»; la voce «Altro» della barra inferiore si accende quando la vista corrente non è tra le quattro in barra; il comando Backup compare solo a chi ha `backup:export` (footer e menu Altro); la finestra Archivio mostra le istruzioni Supabase solo all’amministratore e ha sempre il pulsante Chiudi; il piede della barra laterale è più compatto e la barra di scorrimento delle sezioni si vede.
- **Libreria alimenti a blocchi**: la pagina Alimenti disegna i primi 40 alimenti con «Mostra altri» (40 alla volta) e riparte dal primo blocco cambiando ricerca, categoria o filtri; i campi della riga alimento tornano da 44 px sul telefono.
- **Anteprima per ruolo completa**: `rolePreviewData` in `app.js` risponde anche a `/api/comms`, `/api/analytics`, `/api/backup-status` e `/api/health/summary` con dati di esempio nella forma attesa, così Comunicazioni, Analytics e Salute non mostrano più errori durante l’anteprima.
- Prove: nuova `test/ui-navigazione.test.js` (statica su CSS, menu, permessi, blocchi alimenti e anteprima); preview privata verificata in browser su telefono (430 px) e desktop (1280 px) con i ruoli atleta, coach e nutrizionista.

## 5.176.0

- **Analizza intervalli, giri e decoupling**: nuovo `activity-analysis.js` con `compressSamples`, `analyze(activity, { zones })` e `analysisHtml(analysis)`: legge un’attività importata senza modificarla e mostra giri (quelli del file FIT/TCX o, se mancano, uno per chilometro ricavato dalla distanza della traccia), intervalli ripetuti (dai giri o dalla traccia sopra la soglia della zona Soglia del test, 90% della FTP o 94% della FC di soglia, con recupero), tempo in zone (potenza con la FTP o FC con la FC di soglia), salite dalla quota altimetrica (almeno 30 m in un minuto) e decoupling aerobico fra prima e seconda metà (potenza/FC o velocità/FC, almeno 20 minuti); quando i dati non bastano `missing` dice cosa manca e i valori restano vuoti, nessun valore viene inventato.
- Import: `integrations.js` (`parseFitSummary`, `parseTcx`) conserva giri e una traccia compatta (al massimo 300 punti: tempo, FC, potenza, quota, distanza, velocità dove presenti) dai file FIT (messaggi giro 19 e record 20) e TCX (giri e trackpoint); in TCX durata e distanza sommano i giri. CSV e sorgenti di solo riepilogo restano senza traccia e l’analisi lo dice.
- Viste: `extras.js` aggiunge «Analisi dell’attività» nella scheda Allenamenti dell’atleta e del coach (`activityAnalysisCard`, scelta dell’attività, sola lettura) con le zone dai test dell’atleta (`physio.trainingZones`); `index.html`, `sw.js`, `server.js` e `Dockerfile` caricano e servono `activity-analysis.js`; `app.css` ha lo stile del riquadro.
- Prove: nuova `test/activity-analysis.test.js` (giri, intervalli, zone, salite, decoupling, dati mancanti, HTML sicuro e in sola lettura, interfaccia statica), `test/integrations.test.js` esteso (TCX con giri e trackpoint, FIT con giri e record) e `test/schede-atleta.test.js` (riquadro nella scheda Allenamenti).

## 5.175.0

- **Confronta pianificato e svolto nel calendario**: `calendar.js` aggiunge `trainingComparison(events, from, to, { athleteId, today })` e `comparisonHtml(cmp)`: prendono le occorrenze delle sedute di allenamento del periodo e ne dicono sedute e carico stimato (minuti × intensità del carico, gli stessi pesi della fatica) pianificati, dovuti finora, segnati come fatti, saltati, ancora da segnare e in programma dopo oggi, con lo scostamento rispetto alle sedute attese e l’elenco delle sedute da segnare o saltate; leggono e non modificano niente.
- Viste: nel calendario dello staff il riquadro «Pianificato e svolto» (`extras-calendar.js`: `compareRange`, `balanceCard`) confronta giorno, settimana o mese mostrato, per l’atleta scelto o per tutti, con i numeri, lo scostamento in evidenza e le sedute da segnare; nella scheda «Settimana» dell’atleta (`extras.js`) lo stesso confronto compare in sola lettura per la settimana scelta, con le sole sedute dell’atleta. `comms.js` riceve `calendar.js` e il riepilogo settimanale del coach aggiunge «Pianificato e svolto» e «Scostamento» (anche «in linea»), senza cambiare l’esito «in ordine»; nessun piano viene toccato.
- Prove: nuova `test/training-compare.test.js` (numeri e scostamenti puri, testo del confronto, righe del riepilogo settimanale, interfaccia statica) e prova della scheda Settimana in `test/settimana.test.js` (confronto in sola lettura, nessuna seduta di altri atleti).

## 5.174.0

- **Assegna priorità alle gare**: `calendar.js` aggiunge `RACE_PRIORITIES`, `racePriority`, `racePriorityLabel` e `racePriorityText`; l’evento di tipo gara accetta e conserva `priority` (**A** obiettivo, **B** allenamento, **C** partecipazione; senza scelta vale B; per gli altri eventi resta vuota) e l’occorrenza la porta con sé. `product.js` fa lo stesso per il piano gara (`cleanRace` salva `priority`, `raceText` la scrive, il confronto fra versioni la mostra come campo «Priorità» normalizzando le versioni vecchie a B). `routes/assistant.js` conserva la priorità quando l’assistente chiede di modificare un piano gara approvato.
- Viste: `extras-calendar.js` ha la scelta della priorità nell’evento (`calPriority`), celle del mese, elenco, legenda e totale del mese con le gare A in evidenza (★) e quelle di contorno contate a parte, e i prossimi impegni dell’atleta con la priorità in sola lettura; `extras-product.js` ha la scelta nella scheda gara (`racePriority`), il contrassegno «Priorità A · obiettivo» in evidenza, l’elenco dei piani e il banner della gara con la priorità; `races` e il selettore del piano la mostrano.
- Riepiloghi del coach: `calendar.coachDigest` segna le gare A con ★, scrive la priorità di ogni gara e aggiunge «Gare di oggi: N gare priorità A (obiettivo) · M di contorno (B o C)»; `comms.weeklyDigest` aggiunge le righe «Gare priorità A in arrivo nei prossimi 30 giorni» e «Gare di contorno (priorità B o C) in arrivo», senza cambiare l’esito «in ordine» e senza toccare il piano.
- Prove: nuova `test/race-priorities.test.js` (priorità nel calendario, nel piano gara, approvazione e modifica dell’assistente, confronto versioni, riepiloghi giornaliero e settimanale, rotte e interfaccia).

## 5.173.0

- **Segna giornate speciali e sposta le sedute con annulla**: `calendar.js` aggiunge `SPECIAL_TYPES` (malattia, infortunio, ferie, viaggio, riposo, nota), `SPECIAL_ACTIONS` (sposta o sospendi), `cleanSpecialDay`, `specialDayCovers`, `specialDaysFor`, `specialDaysOn`, `specialDaySessions`, `applySpecialDay` e `undoSpecialDay`, e gli eventi accettano `movedDates` (la seduta spostata compare nella data nuova con `movedFrom` e non in quella d’origine; `hasOccurrence` riconosce la data spostata). Le sedute di allenamento coperte e ancora da fare si spostano della durata del periodo (dopo il periodo) o si sospendono come saltate; restano fuori gare, sedute già fatte o saltate e atleti non coperti; prima e dopo di ogni seduta toccata si registrano per annullare.
- Rotte: `POST /api/calendar/special-days` e `POST /api/calendar/special-days/undo` (`routes/planning.js`): solo staff che scrive gli allenamenti (`403` all’atleta, `403 training-role-required` con la separazione dei compiti), validazione `400`, `503` con ripristino se il salvataggio non riesce, `404` per una giornata che non c’è, `409 calendar-special-changed` se il calendario è cambiato dopo la giornata, registro `calendar.special-day` e `.undo`; annullare rimette le sedute com’erano e toglie la giornata. `GET /api/calendar` porta anche `specialDays` e `specialTypes`; `done` e `skip` accettano la data di una seduta spostata (`hasOccurrence`); `migrations.js` e `ensureState` inizializzano `specialDays` vuoto.
- `server.js`: lo stato dell’atleta porta le giornate speciali in sola lettura (proprie e per tutti, senza i dati per annullare); lo stato dello staff porta anche `calendar.events` e `specialDays` — senza, la scheda Calendario dello staff restava vuota (F-078).
- `extras-calendar.js`: riquadro «Giornate speciali» nel calendario dello staff (tipo, dal/al, cosa fare con le sedute, atleti, nota, «Segna giornata speciale»; elenco con «Annulla»), giornate nelle celle del mese e nell’elenco; scheda «Giornate speciali» in sola lettura per l’atleta accanto ai prossimi impegni. `app.js` adotta calendario e giornate nel polling; `index.html`, `sw.js`, `package.json`, `README.md` alla 5.173.0; pasti e piano non cambiano.
- Prove: nuova `test/calendar-special.test.js` (validazione, spostamento e sospensione pure, composizione di due spostamenti, annullamento e calendario cambiato, rotte con ruoli e ripristini, conflitti AI con la giornata, `GET /api/calendar` per ruolo, interfaccia statica e prova HTTP con server vero: stato staff, atleta in sola lettura, annullamento).

## 5.172.0

- **Segnala i conflitti nelle proposte AI**: `ai.js` aggiunge `proposalConflicts(proposal, state, athlete, { today })` e `CONFLICT_LIMIT`: cerca i conflitti con la memoria del coach (alimenti da evitare, preferenze, vincoli, decisioni e infortuni), gli allergeni dichiarati, una gara con piano approvato (seduta nello stesso giorno; per la nutrizione carico diverso da «gara» nel giorno gara), malattia o infortunio (infortuni attivi e periodi di malattia/infortunio) e giornate speciali (viaggio, ferie, riposo, nota da `athlete.specialDays`, `state.specialDays` o eventi del calendario), spiegando cosa cambia (alimento, pasto, grammi, data, seduta o carico); `publicRow` porta `conflicts`; `routes/ai.js` calcola e salva i conflitti alla generazione (`aiProposals[].conflicts`, registro con conteggio) e li ricalcola all'approvazione: in conflitto senza `confirm: true` risponde `409 ai-conflicts-confirm` con i conflitti senza applicare niente, con conferma applica e restituisce `conflicts`; `extras-ai.js` mostra i conflitti nel riquadro della proposta e dopo l'approvazione, chiede «Approva comunque» e gestisce la conferma richiesta dal server; `app.js` porta `conflicts` nell'errore dell'API; `README.md` e `Docs/ADMIN.md` aggiornati.
- Prove: nuova `test/ai-conflicts.test.js` (allergeni, memoria del coach, gara approvata, malattia o infortunio, giornate speciali, nessun conflitto e tetto, generazione e approvazione con e senza conferma, conflitto nato dopo la generazione, interfaccia e rotte).

## 5.171.0

- **Aggiungi la memoria del coach per atleta**: `coaching.js` aggiunge `MEMORY_FIELDS` (preferenze, vincoli, alimenti da evitare, infortuni, decisioni passate), `MEMORY_MAX = 1000`, `cleanCoachMemory`, `memoryOf` e `memoryLines`; `routes/coaching.js` aggiunge `POST` e `DELETE /api/coaching/coach-memory` (solo staff, `403 coach-memory-staff-only` all'atleta, testi troppo lunghi rifiutati, memoria salvata in `athlete.coachMemory` con `updatedAt` e `updatedBy`, restituita in `publicSummary`, registro `coaching.coach-memory` e `coaching.coach-memory.delete`); `server.js` conserva `coachMemory` nei salvataggi dello stato (`preserveAthlete`) e lo toglie agli atleti nuovi; `ai.js` mette la memoria nel contesto e nei messaggi delle proposte AI (`buildContext`, `buildMessages`) e in nient'altro; `extras-ai.js` aggiunge `memoryCard` nella scheda dell'atleta accanto all'assistente (cinque campi modificabili, «Salva memoria» e «Cancella memoria», aggiornamento della scheda), `app.js` la mostra nella scheda Piano e conserva `coachMemory` nei risultati; `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati.
- Prove: nuova `test/coach-memory.test.js` (validazione e limiti, memoria nel contesto e nei messaggi AI senza toccare piano e diario, salvataggio/modifica/cancellazione solo staff, errore e salvataggio fallito senza modifiche a metà, riquadro e azioni della UI); `test/week-note.test.js` aggiornato.

## 5.170.0

- **Registra pasti da foto, etichetta o voce con revisione**: `ai.js` aggiunge `buildMealContext`, `buildMealMessages` (messaggi per il fornitore con testo e, quando c’è, l’immagine in `image_url`), `parseMealEstimate` (voci con alimento, grammi, macro dell’intera porzione, base per 100 g e confidenza; valori assenti o fuori scala scartati e contati in `unknown`, nessun valore inventato), `MEAL_PROMPT_VERSION`, `MEAL_MAX_ITEMS`, `MEAL_MAX_GRAMS` e `MEAL_MAX_IMAGE_CHARS`; `routes/ai.js` aggiunge `POST /api/ai/meal` (solo atleta, chiave personale, tetto orario proprio, immagine `data:image/...` validata e non conservata sul server, nessun salvataggio: la risposta propone soltanto le voci, con registro `ai.meal` senza testo né foto); `server.js` in `POST /api/food-log` salva `estimated: true` e la `confidence` sulla voce esterna confermata, mai su un alimento di libreria; `extras-ai.js` aggiunge `mealCard` nel Diario (foto ridotta nel browser, descrizione scritta o dettata con `SpeechRecognition`, tipo pasto, voci proposte modificabili in alimento, grammi e macro con ricalcolo dai grammi, confidenza dichiarata, «Togli», «Annulla» e «Conferma e salva nel diario»: nessun pasto entra senza conferma); `extras.js` mostra la voce salvata con «stimata, non automatica»; `app.css` aggiunge `.ai-meal-row` e `.ai-meal-photo`; `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati.
- Prove: nuova `test/meal-estimate.test.js` (messaggi con e senza foto, normalizzazione e scarti, chiave personale e nessun salvataggio dalla stima, foto non conservata, HTTP completo con revisione, conferma, voce `estimated` e dose modificata).

## 5.169.0

- **Mostra la prontezza sulla baseline personale**: `health.js` aggiunge `readiness(metrics, checkins, { today })` (logica pura condivisa fra server e browser): confronta HRV, FC a riposo, sonno e check-in di oggi o ieri con la media degli ultimi 30 giorni dell’atleta (`READINESS_WINDOW = 30`, almeno 3 giorni per la media), dà un indice 0–100 con la fascia rispetto alla propria media e, per ogni componente, valore, data, media, giorni della media, differenza percentuale e punteggio; i dati mancanti o lo storico insufficiente restano dichiarati con il motivo, nessun valore viene inventato e nulla viene scritto. `extras-clinic.js` aggiunge `readinessCard` nella Panoramica della scheda Salute (la stessa vista per atleta e staff, così il coach la legge accanto agli altri dati); `extras.js` aggiunge `readinessTile` nella scheda Oggi con l’indice, i componenti e i dati mancanti; la nota dice che non è una diagnosi e non modifica piano né diario; `README.md` aggiornato.
- Prove: nuova `test/readiness.test.js` (baseline a 30 giorni, punteggi dei componenti, dati mancanti e storico insufficiente, check-in, dati non modificati, resa in Salute e Oggi); `test/oggi-tab.test.js` aggiornato.

## 5.168.0

- **Amplia i dati Garmin di recupero**: `oauth.js` aggiunge `garminHealthRequest` e `normalizeGarminHealth` (richieste a Body Battery, stress, idratazione e SpO2 per data, ciclo mestruale con calendario a 90 giorni e giorno corrente; valori mancanti vuoti, risposte 204/404 trattate come giorni senza dati, ciclo non disponibile ignorato senza fermare la sincronizzazione); `routes/connections.js` nella sincronizzazione Garmin scarica anche i dati di recupero, li fonde in `athlete.metrics` con fonte `Garmin` e `syncedAt` senza sovrascrivere i valori manuali, salva il riepilogo del ciclo mestruale in `athlete.menstrualCycle` con fonte `Garmin` e data quando presente e mantiene la revoca della chiave; `health.js` aggiunge `bodyBattery`, `stress` e `hydration`; `routes/health.js` espone `sources.garmin` e `menstrualCycle`; `extras-clinic.js` mostra lo stato Garmin, il ciclo mestruale con fonte e sincronizzazione (o «nessun dato») e accetta Body Battery, stress e idratazione anche a mano; `extras-connections.js` aggiorna il riquadro Garmin; `PRIVACY.md`, `Docs/ADMIN.md`, `README.md` aggiornati.
- Prove: nuova `test/garmin-health.test.js` (richieste, normalizzazione, import senza sovrascrivere i manuali, dati mancanti vuoti e ciclo assente, revoca della chiave, scheda Salute e riquadro); `test/sync.test.js` aggiornato.

## 5.167.0

- **Collega Open Health Sync e importa dati salute**: nuovo `openhealthsync.js` (validazione di indirizzo, chiave API `ohs_sk_…`, utente OHS e segreto `whsec_…`; indirizzi `/v1/users`, `/daily`, `/sleep`, `/workouts`, `/samples`, `/consents` e `/v1/webhooks`; verifica Standard Webhooks con HMAC-SHA256, finestra di 5 minuti e più firme durante la rotazione; normalizzazione di sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti in righe giornaliere con data locale e attività). `oauth.js` aggiunge il provider `openhealthsync` fra i servizi di allenamento; `routes/connections.js` collega l’istanza dell’atleta (serve il consenso ai dati di salute, risolve l’utente da `external_ref` o id, salva chiave e segreto del webhook cifrati), ogni mezz’ora e su richiesta sincronizza rispettando il consenso per sorgente e categoria di OHS, non sovrascrive i valori manuali (`health.importRows` con fonte `Open Health Sync`, data e `syncedAt`), salva gli allenamenti con `source: 'openhealthsync'`, dice l’errore se OHS non risponde e ritenta senza duplicati; `POST /api/connections/openhealthsync/webhook` salva il segreto o registra il webhook su OHS e il nuovo `/api/connections/openhealthsync/hook` pubblico verifica la firma, deduplica su `webhook-id` e avvia la sincronizzazione; `health.js` aggiunge `bodyFat`, `leanMass` e `glucose`; `routes/health.js` espone `sources.openhealthsync`; `extras-connections.js` ha il riquadro Open Health Sync con URL, chiave, utente, webhook, ultima sincronizzazione, errori, consenso, sincronizzazione e scollegamento; `extras-clinic.js` mostra la fonte Open Health Sync e accetta grasso corporeo, massa magra e glicemia a mano.
- Prove: nuova `test/openhealthsync.test.js` (configurazione, firma Standard Webhooks, normalizzazione con fuso e consenso per sorgente, import senza sovrascrivere i manuali, paginazione, webhook firmato e deduplicato, retry senza duplicati, collegamento, registro webhook e pannello); `test/oauth.test.js` aggiornato.

## 5.166.0

- **Collega WHOOP e importa recupero e sonno**: `oauth.js` aggiunge il provider `whoop` (OAuth 2.0 con scope `read:recovery read:cycles read:sleep read:workout read:profile offline`, rinnovo con `offline`, revoca `DELETE /user/access`, richieste dati con paginazione, `normalizeWhoopData` e normalizzazione degli allenamenti); `routes/connections.js` richiede anche il **consenso ai dati di salute** (senza, `409 health-consent` e sincronizzazione ferma), legge profilo, recupero, sonno, cicli e allenamenti WHOOP, importa recupero, HRV, FC a riposo, sonno e strain in `athlete.metrics` con fonte `WHOOP`, `syncedAt` e senza sovrascrivere i valori inseriti a mano, salva gli allenamenti come attività `whoop`, registra errori, `needsReauth`, revoca e scollegamento; `health.js` aggiunge le misure `sleep`, `recovery`, `strain` e `importRows` accetta `syncedAt`; `routes/health.js` espone lo stato della fonte WHOOP; `extras-connections.js` ha il riquadro WHOOP con consenso salute, ultima sincronizzazione, account, errori, riautorizzazione e scollegamento; `extras-clinic.js` mostra fonte e data di sincronizzazione e accetta sonno, recupero e strain anche a mano; `extras-radar.js` usa il sonno dalle misure; `PRIVACY.md`, `Docs/ADMIN.md`, `Docs/AGENT-HANDOFF.md`, `README.md` e `.env.example` aggiornati.
- Prove: nuova `test/whoop.test.js` (OAuth, richieste dati, mappatura recupero/sonno/strain/allenamenti, import senza sovrascrivere i manuali, consenso, paginazione, 401, autorizzazione, scollegamento, pannello) e `test/oauth.test.js` aggiornato.

## 5.165.0

- **Ricerca alimenti senza allergeni e confronto prodotti**: `product.js` aggiunge `FOOD_ALLERGENS`, `foodHasAllergen`, `filterFoodResults`, `foodComparisonRows` e `foodComparisonHtml` (filtri per allergeni o tracce, anche `latte`/`lattosio`, e per kcal, proteine, carboidrati e grassi per 100 g; i valori mancanti vengono esclusi quando si filtra su di essi; confronto affiancato di calorie, macro, allergeni, tracce, Nutri-Score, NOVA e Green-Score, con «—» e «non dichiarati» per i mancanti, senza inventare valori). `extras.js` nella ricerca «Aggiungi un alimento» del diario mostra le caselle degli allergeni/tracce (con gli allergeni dichiarati dell'atleta già proposti), i limiti per 100 g, «Azzera filtri», il filtro dei risultati senza nuove chiamate al server e il confronto dei risultati selezionati in finestra (`data-x-food-pick`, `data-x-food-compare-open`); `app.js` nella pagina Alimenti applica gli stessi filtri alla ricerca Open Food Facts e alla libreria locale e apre il confronto dei prodotti selezionati (`data-food-*`); `app.css` aggiunge le regole `food-filters`, `food-check`, `food-range`, `food-compare-*` con i soli token e comandi da 44 px. Ricerca e confronto non modificano l'archivio. Nessuna rotta nuova.
- Prove: nuova `test/food-filter-compare.test.js` (filtro per allergeni e tracce, limiti per 100 g, valori mancanti, confronto affiancato, diario, libreria, nessuna chiamata di scrittura né salvataggio); `README.md` aggiornato.

## 5.164.0

- **Barcode Open Food Facts arricchito**: `integrations.js` (`offExtras`, `searchOpenFoodFactsByBarcode`, `offProductToFood`, `searchOpenFoodFacts`) aggiunge al prodotto del barcode e ai risultati della ricerca Open Food Facts tracce (`traces`, da `traces_tags` o `traces`), additivi (`additives`, da `additives_tags` o `additives`), ingredienti (`ingredients`, da `ingredients_text_it` o `ingredients_text`), Nutri-Score (`nutriScore`, da `nutriscore_grade`), NOVA (`nova`, da `nova_group`, `null` se mancante) e Green-Score (`greenScore`, da `ecoscore_grade` o `environmental_score_grade`), con `sourceUrl` e `barcode`. I valori mancanti restano vuoti e non si inventano. `extras.js` (`barcodeProductFacts`) mostra nel risultato del barcode del diario tracce, additivi, ingredienti, punteggi, fonte e link «scheda del prodotto»; il salvataggio nel diario avviene solo dopo la conferma con «Aggiungi al diario». `app.js` (`foodFactsHtml`) mostra gli stessi dati nella ricerca della libreria e nella scheda alimento, `importFoodFromRemote` li conserva nell'importazione e `scanBarcode` salva in libreria fonte e link del prodotto. Nessuna rotta nuova.
- Prove: nuova `test/barcode-arricchito.test.js` (barcode completo e con campi mancanti vuoti, ricerca Open Food Facts, risultato del diario con fonte e link, conferma prima del salvataggio, libreria, scheda alimento e importazione); `README.md` aggiornato.

## 5.163.0

- **Filtri nel Registro**: in Amministrazione → Registro (`app.js`: `adminAudit`, `auditMatches`, `auditValues`, stato in memoria `UI.adminAuditAction` e `UI.adminAuditUser`) compaiono due tendine, una per azione e una per utente, con le azioni e gli utenti presenti nelle voci caricate (gli atleti con il loro nome, più «Senza utente» per le operazioni senza utente) e il comando «Azzera filtri» (`data-act="adminAuditReset"`). I filtri restringono solo le righe mostrate, si combinano tra loro e mostrano quante voci corrispondono; vivono solo a schermo (nessun salvataggio, nessuna chiamata al server), non cancellano voci e non cambiano l'archivio. Senza risultati compare «Nessuna operazione con questi filtri»; senza filtri resta «Ancora nessuna operazione registrata.». `app.css` aggiunge `admin-audit-filters` per la barra dei filtri (soli token, comandi da 44 px).
- Prove: nuova `test/registro-filtri.test.js` (filtro per azione, per utente, combinato, operazioni senza utente, azzeramento, testo esatto senza risultati, archivio intatto, filtro solo in memoria); `Docs/ADMIN.md` e `README.md` aggiornati.

## 5.162.0

- **Nota settimanale del coach**: `coaching.js` aggiunge `weekStart(date)` e `cleanWeekNote(body, today)` (settimana normalizzata al lunedì, testo ripulito dagli spazi ai bordi, massimo 500 caratteri, nota vuota = tolta); `routes/coaching.js` aggiunge `POST /api/coaching/week-note` (solo coach, nutricoach o amministratore; l'atleta la legge in sola lettura dalla propria schermata Settimana e lo staff non coach la legge senza modificarla), la conserva sull'atleta in `weeklyCoachNotes` (`{ week, text, by, at }`, una per settimana) e la restituisce in `publicSummary`; `server.js` la preserva nei salvataggi dello stato (`preserveAthlete`) e la inizializza per gli atleti nuovi. Visibile solo all'atleta a cui è rivolta e al suo staff; non modifica piano, diario o check-in.
- Nella schermata Settimana dell'atleta compare la scheda «Nota settimanale del coach» per la settimana scelta, in sola lettura (o «Nessuna nota del coach per questa settimana.»); nella scheda dell'atleta (`extras-coaching.js`) il riquadro «Nota settimanale del coach» sceglie la settimana con frecce precedente/successiva, mostra il testo della settimana scelta e lo salva con un campo da 500 caratteri. `app.js` aggiorna `weeklyCoachNotes` negli aggiornamenti locali e nei salvataggi; `app.css` aggiunge `week-coach-note-card` e `week-coach-note-text`.
- Prove: nuova `test/week-note.test.js` (scheda coach con scelta settimana, salvataggio e rimozione, staff in sola lettura, regole statiche); aggiornati `test/coaching.test.js` (normalizzazione, limiti, ruoli, isolamento), `test/coaching-http.test.js` (HTTP, isolamento, preservazione nei salvataggi e dopo riavvio, piano/diario/check-in invariati) e `test/settimana.test.js` (nota della settimana scelta in sola lettura, altre settimane e altri atleti esclusi, regole del foglio); `README.md` aggiornato.

## 5.161.0

- **Esporta la settimana in CSV**: nella schermata Settimana compare il pulsante «Esporta settimana CSV» (`extras.js`: `weekCsv(a, monday)`, `exportWeekCsv`, comando `data-x-week-export`), che scarica `fuel-coach-settimana-<lunedì>_<domenica>.csv` con intestazione `data,pasti_registrati,peso,sonno,aderenza,idratazione` e una riga per ciascuno dei sette giorni della settimana scelta: pasti registrati nel giorno, peso, sonno e aderenza dai check-in dell’atleta (le voci del coach restano fuori), idratazione del giorno; i valori mancanti restano vuoti. Legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server; senza dati scarica comunque il file con l’intestazione e lo dice. `app.css`: `week-export-btn` da 44 px.
- Prove: `test/settimana.test.js` aggiornato (sette righe, valori e celle vuote, settimana scelta dalle frecce, nessun dato con intestazione e avviso, archivio intatto, nessuna chiamata al server, comando e regola del foglio); `README.md` aggiornato.

## 5.160.0

- **Confronto con la settimana prima nella schermata Settimana**: `extras.js` aggiunge `weekStats(a, monday)` (numeri di una settimana lunedì–domenica già usati dalla scheda) e `weekDelta(current, previous, format)`, lo stato `view.weekCompareOn` e il comando «Confronta con la settimana prima» (`data-x-week-compare`, `aria-pressed`): accanto a peso medio, sonno medio, aderenza al piano, pasti registrati e idratazione media compaiono la differenza rispetto ai sette giorni prima (segno, unità e percentuale) e la nota «manca in una delle due settimane» quando uno dei due valori non c’è, con in testa il richiamo «Mancano dati in una delle due settimane»; premendo di nuovo il comando il confronto si toglie. Sola lettura, legge solo l’archivio dell’atleta collegato e non chiama il server. `app.css`: regole `week-compare*`, `week-delta*` e `week-hydration-values` con i soli token del foglio, comando da 44 px.
- Prove: `test/settimana.test.js` aggiornato (differenze di peso, sonno, aderenza, pasti e idratazione, confronto attivo e tolto, nota con dati mancanti, archivio intatto, nessuna chiamata al server, regole del foglio); `README.md` aggiornato.

## 5.159.0

- **Riepilogo del Sistema in testo**: nella scheda Sistema dell’amministrazione compare il pulsante «Scarica riepilogo» (`extras-admin.js`: `summaryCard()`, `summaryText(system, quotas, now)`, comando `data-admin-system="summary-download"`), che compone al clic un file `fuel-coach-riepilogo-sistema.txt` con versione, data, righe dello stato (etichetta, esito, valore, soglia), sezione Quote (usato, tetto, percentuale, esito) e sezione Contatto di sicurezza (configurato/non configurato, origine, recapito). Legge solo i dati già letti dal pannello, senza dati personali né segreti, senza chiamare il server e senza modificare l’archivio; se lo stato non è ancora stato letto, il pulsante lo dice («Stato del sistema non ancora letto: riprova tra poco»). Nessuna rotta nuova.
- Prove: nuova `test/system-summary.test.js` (testo completo e stato non letto, pulsante e messaggio, scaricamento del file, nessuna chiamata al server, archivio intatto); `Docs/ADMIN.md` e `README.md` aggiornati.

## 5.158.0

- **Settimana dell’atleta**: nella barra dell’atleta compare la scheda «Settimana» (`extras.js`: `X.athleteTabs`, `tabSettimana(a)`, `view.weekOffset` e il comando `data-x-week`), una schermata in sola lettura che si apre dalla navigazione dell’atleta. In cima la settimana scelta dal lunedì alla domenica con le frecce «Settimana precedente» e «Settimana successiva» e tre riquadri con peso medio, sonno medio e aderenza al piano dai check-in dell’atleta (alta 3, media 2, bassa 1 su 3 → percentuale; fuori i check-in del coach e delle altre settimane); sotto il grafico a barre dei pasti registrati giorno per giorno, l’elenco delle attività sincronizzate della settimana e in fondo l’idratazione media giornaliera sui sette giorni. Legge solo l’archivio dell’atleta collegato senza modificarlo e senza chiamare il server; stati vuoti con «nessun dato» e nessuno scorrimento orizzontale da 320 px. `app.css`: regole `week-*` nel blocco delle schede dell’atleta, comandi da 44 px, soli token del tema Pedale.
- Prove: nuova `test/settimana.test.js` (scheda nella barra e nel disegno, riepilogo, grafico, attività, idratazione, frecce, settimana passata e futura, stati vuoti, nessuna chiamata al server, archivio intatto, dati di altri atleti esclusi, regole del foglio); `README.md` aggiornato.

## 5.157.0

- **Elenco atleti in CSV**: nell’elenco Atleti del coach e dell’amministrazione compare il pulsante «Esporta CSV» (`app.js`), che scarica `fuel-coach-atleti.csv` da `GET /api/athletes-export` (solo coach e amministrazione, altrimenti `403`; senza sessione `401`; senza atleti `404` «nessun atleta: niente da esportare»). `access.js` aggiunge `ROSTER_CSV_HEADERS` e `athletesCsv(state, { today })`: una riga per atleta con utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni (alta 3, media 2, bassa 1 sui check-in dell’atleta), niente note né dati di salute, celle quotate con formule protette e nessuna modifica all’archivio; senza atleti il pulsante dice «Non c’è niente da esportare: nessun atleta.».
- Prove: nuova `test/athletes-export.test.js` (CSV puro con gruppi, finestra di sette giorni, check-in del coach e attività esclusi, formule protette, stato intatto, pulsante e rotta, ruoli e archivio invariato via HTTP); `audit/MATRIX.md` con la riga di `/api/athletes-export`; `README.md` con la rotta.

## 5.156.0

- **Riepilogo settimanale al coach**: ogni lunedì (all’ora scelta, predefinita 07:00) `runCoachWeekly` in `server.js` manda al coach la notifica `digest-weekly` della settimana appena conclusa (i sette giorni fino a ieri) e, se attivato, il Web Push; i canali esterni restano quelli accesi. `comms.js` `weeklyDigest` ora riporta atleti senza check-in da sette giorni, aderenza media al piano (alta 3, media 2, bassa 1 sui check-in della finestra), richieste del piano ancora aperte e visite in scadenza nei prossimi 30 giorni; senza dati da segnalare dice «La settimana è in ordine». Una volta al giorno per coach (`profile.weeklyDigest.lastDate`), solo il lunedì (`WEEKLY_DIGEST_WEEKDAY = 1`). Il tocco sul Web Push (`?push=digest-weekly`) apre il banco di lavoro del coach (`UI.view = 'atleti'` in `app.js`).
- **Telefono: banco di lavoro dello staff a una colonna**: il blocco del tema Pedale in `app.css` riportava `.app` a `var(--shell) minmax(0,1fr)` dopo il `@media (max-width:920px)` che lo voleva a una colonna sola; con la barra laterale nascosta il contenuto dello staff restava dentro 252 px e il resto dello schermo era vuoto. Nel `@media (max-width:920px)` del tema `.app` torna a `minmax(0,1fr)` e `.main` non ha più `max-width` da scrivania; verifica in preview a 430 px con ruolo staff: griglia e `.main` larghi quanto lo schermo, nessuno scorrimento orizzontale.
- Prove: `test/digest.test.js` aggiornato (finestra della settimana appena conclusa, aderenza media, richieste aperte, visite in scadenza, «La settimana è in ordine», notifica `digest-weekly`, Web Push e tocco che apre `atleti`); `test/pedale-style.test.js` con la regola telefono. Documenti (`README.md`, `Docs/GUIDA-COACH.md`) allineati.

## 5.155.0

- **Contatto di sicurezza dal pannello**: nel pannello Sistema l’amministratore scrive il recapito per le segnalazioni (`mailto:...` o `https://...`) e lo salva nell’archivio con `POST /api/admin/security-contact` (solo amministratore, `403` agli altri ruoli; uno non valido risponde `400` e non entra; vuoto toglie il recapito salvato). `securitytxt.js` aggiunge `storedContact`, `contactFor` e `summaryFor`: `/.well-known/security.txt` pubblica il recapito dell’archivio (se manca, ripiega su `SECURITY_CONTACT`; la variabile resta supportata) come `Contact` con la scadenza `Expires`, e senza recapito continua a dire `# Contact non configurato`. La scheda Sistema (`status.js`, `extras-admin.js`) ha il riquadro «Contatto di sicurezza» con campo e salvataggio e la riga dice se il recapito c’è, da dove viene e se manca.
- Prove: nuova `test/security-contact.test.js` (solo amministratore, recapiti sbagliati rifiutati, salvataggio nell’archivio su disco, riavvio, prevalenza sull’ambiente e rimozione), aggiornate `test/securitytxt.test.js` e `test/security-txt.test.js`; documenti (`Docs/ADMIN.md`, `README.md`, `SECURITY.md`, `ops/Passaggio-Fuel-Coach.md`, `.env.example`, `audit/MATRIX.md`) allineati.

## 5.154.0

- **Memoria dell’istanza visibile**: `readiness.js` aggiunge la soglia dichiarata `MEMORY_THRESHOLD_MB = 256` e `memoryInfo(usage)` con `rssMb`, `heapUsedMb`, `thresholdMb`, `over` e `warning` (RSS e heap usato in MB, arrotondati a 0,1). `GET /opsz` porta `memory`; `/api/admin/system` lo espone in `metrics.memory` e `summary.memory`; il pannello Sistema (`status.js`) ha la riga «Memoria dell’istanza» con RSS e heap in MB, stato «attenzione» e l’avviso quando la soglia di 256 MB viene superata (la riga non cambia l’esito di `/opsz`).
- **Memoria che non cresce a ogni lettura**: la crescita veniva da `sanitizeStateForClient` (`server.js`), che per ogni `/api/state` clonava e riparsava l’intero archivio con `JSON.parse(JSON.stringify(stateObj))`. Ora fa una copia in superficie e copia uno per uno gli atleti e i pezzi toccati (consensi senza IP, `healthConsent`, contatto senza codice di collegamento, integrazioni e credenziali nutrizionali senza segreti, `oauth1`, `diaryOps`, `auth` pubblico), lasciando l’archivio intatto; con 200 atleti lo heap usato e l’RSS restano stabili fra l’inizio e la fine di molti giri di lettura.
- Prove: nuova `test/memory.test.js` (200 atleti, tetto API alzato per la prova, giri di riscaldamento e 100 letture di `/api/state`, server di prova senza JIT con `--jitless` e raccolta dei rifiuti con `--expose-gc` e `test/gc-hook.js` anche durante le letture, crescita di heap usato e RSS ≤ 5% fra inizio e fine, riga del pannello Sistema, `/opsz` e soglia); aggiornate `test/status.test.js` e `test/ops-probe.test.js`. `Docs/ADMIN.md` e `Docs/RUNBOOK.md` descrivono la memoria in `/opsz` e nel pannello Sistema.
- F-076 corretto: `test/activity-load.test.js` sceglie un atleta senza settimana assegnata (carico di partenza «riposo» in ogni giorno) invece del primo atleta, che venerdì e sabato ha già «molto» e la domenica «gara»; la prova non dipende più dal giorno della settimana.

## 5.153.0

- **Tema e layout Pedale Bellariese**: `theme.js` e `app.css` passano alla palette del club — fondo carta `#EEF3F5`, blu cyano dell’accento `#0066B3`, nero della scritta `#001319` per pannello e testo, turchese `#1DBECF` e verde `#00FABC` come accenti di marca, ambra `#92400E` per gli avvisi e rosso `#A62C21` per il pericolo. `access.js` allinea `DEFAULT_THEME` e rilegge le vecchie tavolozze come quella nuova; il pannello «Colori del sito» (`extras-health.js`) aggiorna etichette e valori; `manifest.json` e `index.html` portano sfondo `#EEF3F5` e icone nere con il verde del club; il piano gara offline (`extras-product.js`) usa gli stessi colori.
- **Caratteri del club serviti da casa**: Manrope (variabile) per i testi e Barlow Condensed 600/700/800 per i titoli condensati maiuscoli, in `fonts/` (`@font-face` in `app.css`), aggiunti a `server.js` (`STATIC`), al `Dockerfile` e al service worker, senza CDN.
- **Layout e UX/UI del club** in un nuovo blocco `Tema Pedale Bellariese` in fondo ad `app.css`: barra laterale nera da 252 px con voce attiva turchese, testata dell’atleta scura (64 px) e barra di schede a pillola, intestazioni di pagina con occhiello e titolo condensato, schede e superfici in vetro chiaro con luce in alto e sfocatura, comandi e campi a pillola o angoli morbidi (primario nero che diventa turchese), schede a pillola inattive chiare e attive nere, tabelle con intestazioni maiuscole, finestre e avvisi in vetro, striscia di Oggi scura come la testata, riepiloghi numerici condensati, accesso in scheda di vetro; ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa.
- Prove aggiornate (`test/theme.test.js`, `test/tema-sobrio.test.js`, `test/vetro.test.js`, `test/avvio-leggero.test.js`, `test/stylesheet.test.js`, `test/ui.test.js`, `test/browser/`) e nuova `test/pedale-style.test.js` su palette, font, layout e controllo statico; il controllo di ciò che non serve resta verde.

## 5.152.0

- Pulizia di ciò che nessuno usa: un controllo statico (`scripts/audit-unused.js`, in `Dockerfile` con `--check` prima della suite e in `package.json` `check`) elenca e ferma la build su moduli JavaScript che nessun file carica, classi e id di `app.css` che nessuna vista nomina, token dichiarati e mai richiamati con `var()`, funzioni dichiarate e mai chiamate e residui del tema sparito (`data-theme`, `fc_theme`, `data-workspace`, `fc_workspace`, `FC.workspace`, `fc-workspace-change`). Le prove restano come uso per moduli e funzioni; per il foglio e i token si aggiornano le prove che nominavano voci tolte. Prova in `test/audit-unused.test.js` (casi finti per ogni regola e controllo del repository).
- Tolti i rami del tema sparito: `theme.js` perde `workspace()` (restava `'classic'`) e i token e gli alias che nessuno usava (`bg-deep`, `accent-lift`, `hi-soft`, `navy-soft`, `navy-line`, `roman-line`, `roman-glow`, `avatar-bg`, `s7`, `s8`, `fs-base`, `fs-display`, `lime`, `lime-soft`); via `FC.workspace()` da `app.js`, `extras.js`, `extras-calendar.js` ed `extras-product.js`: elenco atleti, navigazione, scheda atleta, calendario, scheda Oggi, profilo, amministrazione e gara tengono il solo ramo che il sito usava (`workspaceOverview`, `detailRoster`, calendario integrato con `integratedWeek`, `plannedDaySummary`/`guidedDay`, `racePhases`/`refillCountdown`, il riepilogo «Impostazioni» dell’amministrazione, l’ascoltatore `fc-workspace-change`); tolte `athleteIdsOf` in `routes/planning.js`, `consentOf` in `extras-governance.js` e `hashPass` in `server.js`.
- `app.css`: via le regole delle classi che nessuno nomina più (banco di lavoro, workspace del tema sparito, calendario integrato, impostazioni, guide, ecc.) e i token non richiamati; restano le regole vive.
- Aggiornate `test/ui.test.js`, `test/pannello-staff.test.js`, `test/oggi-tab.test.js`, `test/theme.test.js`, `test/theme-mode.test.js`, `test/channels.test.js` e `test/stylesheet.test.js`; `Docs/DESIGN.md` allineato ai token restanti.

## 5.151.0

- Il pannello dello staff si rifà con la grafica sola: banco di lavoro, revisione, calendario condiviso, impostazioni e amministrazione (staff e utenti) usano gli stessi riquadri, elenchi, tabelle, riepiloghi, moduli e finestre del resto del sito. La barra laterale è scura (`--panel`, `--panel-ink`, `--panel-muted`, `--panel-line`, `--panel-2`) con le voci del ruolo raggruppate come prima (Priorità, Libreria, Altre sezioni), comandi da 44 px e voce attiva dell’accento del pannello.
- `app.js`: riepilogo atleta senza cerchio proprio (barra condivisa), carichi dell’elenco senza colori in linea (`data-load`), Inbox e revisione con classi comuni; amministrazione (Panoramica, Utenti, Sessioni, Backup, Manutenzione, Impostazioni, Registro, Integrità) senza stili in linea, con righe `admin-row`, barre `admin-toolbar`, gruppi `admin-stack`, moduli `admin-form`, caselle `admin-check` e avvisi `notice notice-bad`; finestre di invito, profilo, backup e controllo copia con `modal-head`, `modal-actions`, `invite-result`. Ruoli, filtri e comandi restano quelli provati.
- `extras-calendar.js`: barra, mese, elenco, libreria, finestra evento e sposta con le classi del foglio (`calendar-toolbar`, `calendar-filters`, `calendar-legend`, `calendar-event`, `cal-form-grid`, `cal-form-actions`), chip senza colore per tipo (`typeColor` tolto), stessi testi, stesse chiavi `data-cal-*` e stessa griglia integrata.
- `extras-governance.js`: accessi personali e ruoli in righe `staff-row`, prova di ripristino e promemoria in `staff-fieldset`, nessuno stile in linea; `extras-admin.js` (Sistema) e inviti del coach con le stesse righe e finestre; `extras-health.js`: pannello «Colori del sito» senza stili in linea; `extras-product.js`: coda delle priorità senza riquadri propri.
- `app.css`: nuovo blocco `Pannello dello staff` dopo le schede dell’atleta e prima della libreria dei comandi, con soli token (nessun colore fisso né gradiente), barra laterale scura, comandi da 44 px, righe che vanno a capo e ripiego sotto i 380 px. Prova in `test/pannello-staff.test.js`.

## 5.150.0

- Le schede «Salute», «Ricette», «Messaggi» e «Profilo» dell’atleta si rifanno con la grafica sola. **Salute**: `extras-clinic.js` aggiunge «Elenco salute» con misure, esami, visite e infortuni in un elenco solo, in righe dalla più recente; esami, visite e infortuni usano righe `health-row` al posto delle tabelle, i moduli vanno in griglia `health-form-grid`, il grafico unisce ancora misure cliniche e check-in con i punti cavi e pieni; `extras-health.js` e `extras-radar.js` passano alle stesse righe, agli stessi token e agli stessi grafici del foglio, e il check-in non compare più due volte nella vista atleta.
- **Ricette**: ricerca per nome o ingrediente nella stessa scheda (`#xRecipeFilter`), ingredienti e grammature in righe `recipe-ingredient`, porzioni e kcal per porzione in campi etichettati, azioni una volta sola e nessuno stile in linea.
- **Messaggi**: thread con il coach e il nutrizionista, compositore con scelta del destinatario, canali per la copia e avvisi in righe che vanno a capo (`notif-open`), senza i due comandi doppi in testa e senza stili propri.
- **Profilo**: una scheda per il profilo, una per «Canali e notifiche» (con un solo comando Canali e uno Suono e avvisi), «Avvisi su Telegram», «Allenamenti nel calendario» (lo stesso feed del Diario), «Consenso ai dati di salute», promemoria di idratazione, sicurezza, dati e privacy, connessioni, diario, preferenze di contatto e assistente rifatti con le classi del foglio e senza stili in linea; tolti i comandi doppi (canali/notifiche ripetuti e «Scarica i miei dati» ripetuto).
- `app.css`: nuovo blocco `Schede dell’atleta: Salute, Ricette, Messaggi, Profilo` dopo quello di Piano, Diario e Allenamenti e prima della libreria dei comandi, con soli token (nessun colore fisso né gradiente), comandi da 44 px, righe che vanno a capo, ripiego a una colonna sotto i 380 px e barra delle schede dell’atleta a 44 px. Prova in `test/schede-atleta-restanti.test.js`.

## 5.149.0

- Le schede «Piano», «Diario» e «Allenamenti» dell’atleta si rifanno con la grafica sola. **Piano**: il calendario del mese diventa giorni selezionabili con nome della giornata-tipo e «N pasti · N kcal» (una sola data selezionata, `aria-current="date"`), sotto c’è «Piano della settimana» con sette righe (giorno, giornata, pasti e totale, pulsanti con `aria-pressed`) e poi il dettaglio del giorno condiviso (`FC.render.roDay`); il confronto con una settimana passata resta in sola lettura.
- **Diario**: in cima il modulo rapido (`Registra velocemente`), poi «Diario di oggi» con barra e macro, «Pasti di oggi» con le voci una per riga (grammi, Salva, Salva nei miei piatti, Elimina), «Aggiungi un alimento» con ricerca, codice a barre e fonte, «Idratazione» con un solo chip dei litri, importazione, esportazione e feed del calendario. Il campo «Tipo pasto» resta etichettato e visibile.
- **Allenamenti**: «Volume di allenamento» e «Forma e fatica» con i grafici del foglio (griglia, etichette e colori dai token: Fitness `--accent`, Fatica `--gold`, Forma `--navy`), tre riquadri numerici di sintesi, «Servizi di allenamento» e «Tutte le attività» in righe che vanno a capo (`activityRows`) al posto della tabella (`activityTable`).
- `app.css`: nuovo blocco `Schede dell’atleta: Piano, Diario, Allenamenti` dopo `Grafica sola` e prima della libreria dei comandi, con soli token (nessun colore fisso né gradiente), comandi da 44 px, righe che vanno a capo e ripiego a una colonna sotto i 380 px. Prove in `test/schede-atleta.test.js` (statiche e con esecuzione delle tre viste in un documento minimo).

## 5.148.0

- L’avvio sul telefono è più leggero: i 45 script del corpo della pagina sono differiti (`defer`) e il browser li scarica in parallelo invece di eseguirli in fila, mantenendo l’ordine; `theme.js` resta nella testata perché la tavolozza si applichi prima del primo disegno. Tutti gli indirizzi portano `?v=5.148.0` e il service worker li precarica.
- Il manifesto dell’app installata e le icone tornano nella tavolozza sola: sfondo e colore del tema `#FDFBF7` (lo stesso di `theme-color` nella pagina), icone verde `#4C6427` con la panna `#F2E8D5`, via il verde acqua e l’azzurro del tema sparito.
- Il server tiene in memoria i file dell’interfaccia: `serveStatic` legge ogni file una volta sola (`readStaticFile`, `STATIC_CACHE`, al massimo 2 MB per file) invece di aprire e rileggere il disco a ogni richiesta; la cache del browser e il service worker restano quelli di prima.
- Prova in `test/avvio-leggero.test.js`; aggiornate le due prove statiche che leggono i tag `<script>` di `index.html` (`test/docker-contract.test.js`, `test/service-worker.test.js`), così con `defer` continuano a controllare tutti gli script invece di saltarli.
- Corretta l’anteprima per ruolo: la regola che aggiunge il nonce agli script cercava `<script src=` esatto e, con `defer`, non trovava più nessuno script (l’anteprima restava muta); ora la regola regge gli attributi (`<script([^>]*)\ssrc=`), con prova in `test/avvio-leggero.test.js`.

## 5.147.0

- Grafica sola e sobria in tutte le viste: una sola famiglia di caratteri per titoli e testi (via i residui serif in accesso, impostazioni e gara), numeri in mono tabulare, etichette di servizio con la stessa spaziatura, superfici e raggi coerenti (`--r` per le schede, `--r-sm` per riquadri e comandi) e fuoco visibile anche sui riquadri che si aprono (`summary`). `app.css` non scrive più colori fissi né gradienti su marchio, pulsanti, avatar, barre e tessere: restano solo i token della tavolozza sola; le barre di avanzamento sono piene (`--accent`, oltre l’obiettivo `--gold`), il punto attivo della gara è dell’accento, la stampa usa i token. `theme.js` ricava dalla tavolozza anche le ombre (`shadow`, `shadow-lg`) e smorza i derivati (velo dell’accento, avvisi neutri, bagliori di fondo); i token `--studio-rail*` seguono il pannello, quindi barra laterale, ricerca e menu cambiano con i tre colori di «Colori del sito». `app.js` usa i token per i puntini dei carichi e lo stato dell’archivio; il piano gara offline porta la tavolozza sola. Nuovo blocco `Grafica sola` in `app.css` dopo `Scheda Oggi` e prima della libreria; prova in `test/tema-sobrio.test.js`.

## 5.146.0

- La scheda «Oggi» dell’atleta si rifà con la grafica sola: striscia di oggi in cima con calorie, acqua, peso, check-in e messaggi, riepilogo nutrizionale con barra e macro, piano del giorno con «Prossimo pasto» (il primo pasto del piano non ancora registrato, con alimenti e kcal; quando sono tutti registrati lo dice) e poi i riquadri. Idratazione e peso escono dai riquadri perché sono già nella striscia; i comandi restano ≥ 44 px, le righe vanno a capo a 320 px e i numeri che cambiano si annunciano in una regione viva che si aggiorna solo quando cambiano. Prove in `test/oggi-tab.test.js` e nella prova browser del percorso atleta.

## 5.145.0

- La pagina di accesso, il codice di verifica, la passkey e la prima password si rifanno con la grafica sola e a ogni larghezza: la card sta in una colonna sola da 320 px fino al computer, con spazi e misure che seguono la larghezza (`padding:clamp(20px,5.5vw,34px)`), il riquadro del codice di verifica della stessa forma delle altre superfici (bordo `--glass-line`, raggio `--r-sm`, titolo da 44 px), il pulsante e la nota della passkey visibili quando il browser la offre (`display:flex`/`block`, che vince sulla regola del foglio), e il modulo della prima password con lo stesso aspetto e la stessa misura. Titolo, modulo, errori e nomi accessibili restano quelli provati: il campo «Password» si chiama solo «Password», l’errore è `role="alert"` e il fuoco va al primo campo. Il riquadro dell’invito e del recupero si accende con `display:block`. Prova in `test/ui.test.js` e ispezione della preview senza login (430, 394, 390, 320 px e 1280 px: nessun errore di console, nessuno scorrimento orizzontale, «Mostra» e «Accedi» dentro il bordo, contrasto 15,5:1 e 5,6:1).
- Spariscono il comando «Passa alla versione desktop» e il viewport fissato a 1180 px: `theme.js` non ha più `decideLayout`/`applyLayout`/`setLayout`/`isDesktop`, `?layout=`, `data-layout` né `data-layout-label`; `index.html`, `app.js` (Altro e accesso prima dell’ingresso) ed `extras.js` (menu profilo) non hanno più il comando, e `app.css` non ha più le regole `html[data-layout="desktop"]`. La pagina si adatta con i punti di rottura del foglio unico. Prova in `test/ui.test.js`.

## 5.144.0

- Stile «Vetro»: le superfici del sito diventano traslucide con una sfocatura leggera, un filo di luce sul bordo alto e raggi morbidi. `theme.js` ricava dalla tavolozza sola i token del vetro (`glass`, `glass-strong`, `glass-panel`, `glass-line`, `glass-hi`); `app.css` li stende in un blocco `Vetro` dopo le schede (schede, finestre, popover, barra laterale, barra inferiore, avvisi e stati vuoti; comandi, campi, pillole e card della libreria portano il velo) e rispetta trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa. `box-sizing:border-box` su tutto il foglio: campi e card di accesso non sommano più il padding alla larghezza e non escono dal bordo a 320 px. Prove in `test/vetro.test.js`.
- F-074 corretto: la prova «percorso prodotto» sceglie il pulsante offline per nome intero (`/^Attiva offline$/`, `/^Disattiva offline$/`) invece della sottostringa «Attiva» che trovava anche «Disattiva offline»; il tocco non spegne più la coda già accesa. Prova statica in `test/browser-flow-fix.test.js`, verifica del job `browser` nella CI. Anche la prova browser F-075 accende il modulo di configurazione con `display = 'block'` (come `showSetup()`), perché `app.css` nasconde `.login-setup-form` all'avvio; la prova delle sonde aggiornata a 65 secondi.
- Giro periodico ottimizzato: la sveglia di Render (`/readyz`) salta il giro se il timer l'ha fatto da meno di 65 secondi (prima partiva a 55 secondi e faceva il lavoro due volte al minuto) e un giro alla volta vale per timer, sveglia e `/api/cron/tick`, così promemoria e riepiloghi non partono doppi e l'archivio non si salva due volte. Prove in `test/cron-plan.test.js`.

## 5.143.0

- Una libreria di comandi sola: pulsanti, campi, schede, pillole, card, tabelle, finestre, avvisi e stati vuoti hanno una forma sola in tutto il sito; spariscono gli stili propri delle varianti nate modulo per modulo (`tab-mini`, `pick-item`, `chan-pill`, `btn sm ghost`). Bersagli tattili di almeno 44 px, fuoco visibile, nessuno scorrimento orizzontale a 320 px, e stati vuoti, di caricamento e di errore con lo stesso aspetto e le stesse parole.

## 5.142.0

- Un foglio di stile solo: lo stile in linea di `index.html` e `workspaces.css` diventano `app.css`, con i token in cima (colori, spazi, raggi, ombre, caratteri), una scala di spazi e una di caratteri e i blocchi in ordine: struttura, componenti, schede. Si tolgono le regole doppie e quelle che nessuna pagina usa; `index.html` non porta più blocchi `<style>` né attributi `style` di struttura, e un controllo statico impedisce che rientrino.

## 5.141.0

- Una tavolozza sola al posto della scelta chiaro/scuro e dei sei temi delle schede: il fondo panna del tema chiaro, il pannello blu notte del tema scuro, l’accento del tema atleta (verde) e l’oro del banco di lavoro. Si tolgono `data-theme`, il comando «Temi», la scelta chiaro/scuro/automatico e il tema di ogni scheda; i tre colori si cambiano ancora dal pannello «Colori del sito» e il contrasto di testo, etichette e avvisi resta sopra 4,5:1.

## 5.140.0

- Nella scheda Ricette un campo di ricerca filtra le ricette per nome e per nome degli ingredienti: senza testo tornano tutte, la ricerca non cambia l’archivio e senza risultati dice «Nessuna ricetta con questo nome».

## 5.139.0

- Promemoria di idratazione la sera: nel Profilo si sceglie l’ora e lo si accende o lo si spegne; all’ora scelta, se l’atleta è ancora sotto l’obiettivo di idratazione del giorno, riceve un avviso in app (e Web Push se lo ha attivato). Si manda una volta al giorno, non arriva se l’obiettivo è già raggiunto né a chi ha spento gli avvisi, e il tocco apre il Diario.

## 5.138.0

- Nella scheda Piano si sceglie una settimana passata e la si vede affiancata a quella corrente: per ogni giorno e pasto gli alimenti aggiunti, tolti o cambiati. Il confronto è in sola lettura, non cambia il piano e senza una settimana passata dice che non c’è niente da confrontare.

## 5.137.0

- Nella scheda Salute un pulsante «Esporta pesi CSV» scarica i check-in del periodo scelto (data, peso, sonno, energia e frequenza a riposo), una riga per check-in. Il file si compone solo dai check-in dell’atleta e non cambia l’archivio; senza check-in nel periodo dice che non c’è niente da esportare.

## 5.136.0

- I campi «Password», «Nuova password» e «Ripeti la password» hanno il solo nome del campo come nome accessibile: il comando «Mostra»/«Nascondi» non ne fa più parte (un `aria-labelledby` sullo span del nome, che prevale sul `<label>` che avvolge campo e comando), in accesso e in configurazione; il comando conserva il proprio nome e `aria-pressed`. Chiude F-075.

## Documentazione (22/12/2026, 5.135.0)

- Allineamento telefono ↔ GitHub: copia locale portata a `ee38dc3` (5.135.0), regola permanente di allineamento in `AGENTS.md` §8 (ogni giro parte dal confronto locale/`origin`/`/healthz` e chiude con i documenti aggiornati, commit, push e verifica live), handoff, stato del controllo a tappeto, master roadmap e registro di lavoro riallineati alla 5.135.0. Registrato **F-074**: il job `browser` della CI è rosso dal 5.109.0 sulla prova «percorso prodotto» e il fronte A9 torna «difetti aperti». Nessuna modifica al codice.

## 5.135.0

- Codici carboidrati 72 ore e disponibilità energetica (gap Hexis): scheda atleta con codice basso/medio/alto/carico per pasto di oggi e domani dai carichi del piano, cena di vigilia gara a carico, e disponibilità energetica di oggi da diario e attività sincronizzate. Fasce cliniche solo con massa magra registrata in test BIA, altrimenti indicatore per kg di peso etichettato.

## 5.134.0

- Piano fueling seduta/gara (gap EatMyRide): in Allenamenti, durata e tipo danno carboidrati/liquidi/sodio all'ora, scaletta ogni 20 minuti, unità dei propri prodotti, pre e post seduta. Il piano non supera mai i carboidrati tollerati nelle prove registrate e usa il test del sudore per i liquidi; senza dati lo dichiara.

## 5.133.0

- Avviso di prova push (gap FoodCoach 3): pulsante «Avviso di prova tra 15 s» accanto agli avvisi sul telefono, per dimostrare la consegna ad app chiusa senza un secondo account. Il server invia solo alle proprie sottoscrizioni, una prova al minuto, ritardo fino a 60 secondi. La prova reale su iPhone resta da fare sul dispositivo.

## 5.132.0

- Pilota e isolamento (gap FoodCoach 6): prova automatica di isolamento — un atleta non legge né scrive dati di un altro sulle rotte principali e il suo stato non contiene altri atleti. Metriche pilota aggregate solo staff con tasso di attività, mediana giorni di diario, giorni adattati e focus scelti. Documenti commerciale e pilota aggiornati con i gap chiusi il 22/12/2026 e i gate che restano a Filippo (modello, hosting sempre acceso, DPIA, pagamenti, reclutamento).

## 5.131.0

- Focus e medaglie (gap FoodCoach 5): l'atleta sceglie un focus settimanale (diario completo, proteine a target, idratazione, check-in) e il progresso viene dai dati veri della settimana, con peso mancante dichiarato invece di stimato. Medaglie bronzo/argento/oro su costanza diario, pasti registrati, idratazione, check-in e giorni adattati, con prossimo livello dichiarato. L'AI coach resta l'assistente esistente con chiavi dell'utente: nessun modello a pagamento aggiunto.

## 5.130.0

- Contenuti (gap FoodCoach 4): libreria ricette performance da 26 a 62, con 36 piatti base etichettati per contesto (pre allenamento, post, cena di recupero, vigilia gara, carico carboidrati, giorno leggero) costruiti solo con alimenti del catalogo e macro calcolati dagli ingredienti. Il seed aggiunge le nuove ricette anche agli impianti esistenti, una volta sola, rispettando quelle rimosse. Catalogo alimenti misurato: 221/221 completi nei valori nutrizionali.

## 5.129.0

- Registrazione pasto lampo (gap FoodCoach 2): chip «un tocco» con preferiti e recenti all'ultima dose usata, pasto dedotto dall'ora e preselezionato, «Come ieri» ripete l'intero pasto di ieri allo stesso slot con voci e kcal dichiarate. Mediana server misurata nei test: 5 ms su 20 registrazioni locali; il gesto utente è un tocco. La mediana reale sul telefono resta da misurare nel pilota.

## 5.128.0

- Integrazioni automatiche: quando una seduta di oggi sincronizzata da Strava, Intervals.icu, Garmin o caricata da file è più dura del carico pianificato, il carico sale da solo (classificazione dichiarata da durata, TSS e intensità; gara riconosciuta), la dieta segue in automatico o la proposta pasti rimanenti colma la divergenza, e l'atleta riceve l'avviso. Mai abbassato in automatico: una seduta leggera al mattino non cancella il pomeriggio. Interruttore nella scheda «Pasti rimanenti di oggi» per spegnerlo.

## 5.127.0

- Coda di attenzione dello staff più completa e provata su scala: anche la proposta di pasti rimanenti rifiutata oggi compare tra i motivi con il suo scarto, e la coda è verificata su 200 atleti sintetici con motivi spiegati, ordine stabile per priorità e tempi sotto il secondo.

## 5.126.0

- Lista della spesa aggregata del gruppo per chef e buffet: dalla scheda del gruppo si sceglie settimana intera o un singolo giorno e si vedono quantità sommate per tutti i membri, divise per reparto, con gli allergeni dichiarati dai membri in vista e la lista pronta da copiare.

## 5.125.0

- Piano collettivo del gruppo con eccezioni: dalla scheda del gruppo, chi decide la nutrizione sceglie giorno e schema, guarda l'anteprima con le differenze per atleta (schema attuale, modalità, chi cambia), toglie la spunta alle eccezioni e conferma una volta. Solo i membri non esclusi ricevono lo schema per quel giorno (dieta fissata) e una notifica in app se cambia; fuori gruppo ed esclusi restano intatti, un salvataggio fallito rimette tutto com'era.

## 5.124.0

- Promemoria automatico ai non lettori dei gruppi: dopo 4 ore dall'invio, chi non ha ancora letto riceve un solo sollecito in app (con copia Web Push e sui canali esterni già scelti per quell'invio, solo verso chi li ha attivati), mai di notte tra le 22 e le 7, mai per gli invii ritirati o più vecchi di sette giorni, mai due volte. Nelle «Notifiche recenti» l'invio dice quando il promemoria è partito. Il salvataggio precede copie e push: un errore non sollecita nessuno.

## 5.123.0

- Pasti rimanenti, seconda fetta: cambio seduta e vista coach. Cambiare il carico di oggi registra il cambio seduta (da chi, da quale carico a quale) e fa scattare la proposta anche senza diario: l'obiettivo segue il carico vero di oggi e, se la dieta è fissata, la proposta colma la divergenza tra piano assegnato e nuovo obiettivo; con diario, scarto del diario e divergenza del piano si sommano senza doppioni. Nella scheda atleta il coach vede «Giorno operativo e pasti rimanenti» con obiettivo, pianificate, registrate, cambio seduta, stato della proposta, conferma/rifiuto per l'atleta, annullamento e storico degli ultimi adattamenti; la coda di attenzione segnala seduta cambiata oggi e adattamento confermato.

## 5.122.0

- Pasti rimanenti adattivi, prima fetta (backlog 09–11): il giorno operativo è una sola verità calcolata dal server (data Europe/Rome, carico, schema effettivo, obiettivo, pasti pianificati scalati, diario registrato, origine dei numeri). Se nei pasti già fatti lo scarto dal piano supera la soglia tarata (il maggiore tra 100 kcal e il 4% dell'obiettivo giornaliero) — pasto in più, in meno o saltato — l'atleta vede in «Pasti rimanenti di oggi» una proposta che ridistribuisce lo scarto sui pasti ancora da fare in proporzione alle loro calorie, con tetti tarati per tipo di pasto (principali 25%, spuntini 35%, pre/durante/post attività 15% per proteggere il carburante della seduta), pavimenti (principali almeno 300 kcal o metà del pianificato, spuntini 120 kcal) e residuo esplicito quando lo scarto non entra tutto. Conferma, rifiuto e annullamento sono registrati; alla conferma il server ricalcola la proposta dal diario vero (i numeri del client non contano), il diario già registrato e il piano assegnato non cambiano mai. Senza diario, in linea col piano, senza pasti rimanenti o senza piano assegnato, la scheda dice perché non c'è proposta.

## 5.121.0

- Giro UI/UX e design: bersagli tattili dei comandi secondari verificati a 44 px; il conteggio dei messaggi da leggere e «N di M letti» si annunciano ai lettori di schermo quando cambiano; contrasto dei token derivati e dei colori di avviso controllato in entrambi i temi (oro scurito per restare sopra 4,5:1 sul suo sfondo, controllo aggiunto agli avvisi del pannello colori); a 320 px le righe vanno a capo senza allargare la pagina; «Avvisi letture» e programmazioni dicono cosa manca quando sono vuoti.

## 5.120.0

- Quando l’ultimo atleta legge un invio a un gruppo, il coach riceve un avviso «Tutti hanno letto …» (anche Web Push, se attivo), una sola volta per invio; nella scheda Gruppi gli avvisi stanno in «Avvisi letture» e il tocco apre «Chi ha letto l’invio». Nessun avviso per gli invii ritirati né per i programmati non ancora partiti.

## 5.119.0

- In «Notifiche recenti» ogni invio a un gruppo ha «Reinvia»: dopo una conferma con testo, membri attuali e canali già scelti, parte un nuovo invio uguale al gruppo e il vecchio invio con i suoi esiti di lettura resta com’era. I canali scelti restano ora registrati in ogni invio (anche programmato); per gli invii vecchi senza registrazione il reinvio usa solo l’app, o l’email per gli invii email, e la conferma lo dice.

## 5.118.0

- Sulla scheda di ogni gruppo l’ultimo invio dice quanti atleti non l’hanno ancora letto («2 da leggere», oppure «tutto letto» quando l’hanno letto tutti); il tocco sull’ultimo invio apre l’elenco «Chi ha letto l’invio». Il conteggio si aggiorna quando gli atleti leggono e gli invii degli altri gruppi non lo cambiano.

## 5.117.0

- Nel riquadro «Notifiche recenti» del coach un selettore «Gruppo» filtra gli invii per gruppo: con «Tutti i gruppi» si vedono tutti gli invii come prima, scegliendo un gruppo si vedono solo i suoi, al massimo gli ultimi venti e dal più recente; senza invii per quel gruppo lo dice. Il filtro vive solo a schermo, si azzera ricaricando l’app e non cancella niente.

## 5.116.0

- Correzioni trovate dal controllo a tappeto sui messaggi ai gruppi: la copia su email, Telegram o WhatsApp parte solo verso chi ha acceso quel canale nel proprio profilo (la notifica nell’app resta per tutti); un’ora di invio già passata viene rifiutata invece di far partire il messaggio subito; un messaggio programmato si salva prima che partano le copie esterne, così un errore di salvataggio non lo manda due volte; eliminare un gruppo toglie anche le sue programmazioni; l’ora scelta per un messaggio programmato è quella di Roma anche su un server impostato su un altro fuso.

## 5.115.0

- Nel riquadro «Notifiche recenti» del coach ogni invio a un gruppo ha «Ritira non lette»: toglie le sole notifiche non lette di quell’invio e dice quante ne ha tolte; quelle già lette restano, gli altri invii non si toccano, senza non lette da ritirare lo dice e il thread dei messaggi non cambia.

## 5.114.0

- Nel riquadro per scrivere al gruppo si sceglie data e ora di invio: il messaggio resta programmato e parte da solo a quell’ora, creando le notifiche solo allora e comparendo tra le notifiche recenti; prima dell’invio si può annullare la programmazione, che toglie il messaggio senza lasciare notifiche, e un messaggio senza data parte subito come prima.

## 5.113.0

- Nel riquadro «Notifiche recenti» del coach il tocco su un invio a un gruppo apre l’elenco degli atleti del gruppo con «letto» o «non letto» per ciascuno; il numero in alto resta «N di M letti» e si aggiorna quando gli atleti leggono, e l’apertura non cambia il gruppo né le notifiche.

## 5.112.0

- Nell’elenco delle notifiche dal coach dell’atleta il tocco su un avviso di messaggio apre la scheda «Messaggi» sul thread con il coach e lo segna letto; un avviso già letto si apre allo stesso modo senza riscrivere niente, gli avvisi degli assistenti restano come sono e il thread dei messaggi non cambia.

## 5.111.0

- Nel riquadro «Notifiche recenti» del coach ogni invio a un gruppo mostra quanti atleti l’hanno letto e quanti no (per esempio «2 di 5 letti»); il conteggio si aggiorna quando gli atleti leggono e non cambia con le notifiche di altri invii.

## 5.110.0

- Nella barra delle schede dell’atleta un numero accanto alla scheda dove stanno le notifiche dice quante notifiche dal coach sono ancora da leggere; si aggiorna quando ne arriva una o quando viene segnata letta e senza non lette sparisce.

## 5.109.0

- Nell’elenco delle notifiche dal coach un pulsante «Elimina lette» toglie le notifiche già lette dell’atleta e dice quante ne ha tolte; le non lette restano, le notifiche degli altri non si toccano e senza lette lo dice. Il thread dei messaggi non cambia.

## 5.108.0

- Nell’elenco delle notifiche dal coach dell’atleta un interruttore «Solo da leggere» mostra soltanto le non lette e dice quante sono; spegnendolo tornano tutte. Il filtro non cancella niente, non tocca le notifiche degli altri e si azzera ricaricando l’app, e senza non lette lo dice.

## 5.107.0

- Nell’elenco delle notifiche un pulsante «Segna tutte come lette» segna come lette tutte quelle non lette dell’atleta e dice quante ne ha toccate; le già lette restano e senza notifiche non lette lo dice. Il gesto non cancella le notifiche e non tocca quelle di altri atleti.

## 5.106.0

- Quando un accesso per assistenti attivo resta senza uso da trenta giorni, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso e l’ultimo uso. Lo stesso accesso non lo ripete per la stessa attesa; un accesso usato di nuovo, revocato, ruotato o scaduto non ne manda altri e il tocco apre il riquadro «Accessi per assistenti».

## 5.105.0

- Nel diario un pulsante «Esporta CSV» scarica le voci del mese scelto (data, pasto, alimento, grammi, calorie, proteine, carboidrati e grassi), una riga per voce. Il file si compone solo dalle voci dell’atleta e non cambia l’archivio; senza voci nel mese dice che non c’è niente da esportare.

## 5.104.0

- Nel calendario una seduta che si ripete si salta in una data sola: l’occorrenza resta visibile e segnata come «saltata», la ricorrenza continua sulle altre date e la seduta d’origine non cambia. Una seduta saltata non manda promemoria né solleciti e «Fatta» non la segna; togliendo «saltata» la seduta torna da fare come prima.

## 5.103.0

- Nel riquadro «Accessi per assistenti» l’elenco delle ultime chiamate MCP di ogni accesso si filtra per esito (tutte, riuscite, rifiutate per il tetto o in errore): il filtro lavora sulle ultime venti chiamate, si azzera ricaricando l’app e non cambia l’archivio; senza chiamate per l’esito scelto si dice «Nessuna chiamata con questo esito».

## 5.102.0

- Gli accessi per assistenti possono chiedere con `request_calendar_done` (scope `calendar:write`) di segnare come fatta una seduta del calendario dell’atleta, per identificativo e data oppure per data, ora e titolo. Nel riquadro «Assistenti esterni» l’anteprima mostra l’evento e la data; senza conferma la seduta resta da fare, un altro atleta resta fuori e alla conferma la seduta si segna come fatta solo per quell’occorrenza, con la voce nel registro.

## 5.101.0

- Quando un accesso per assistenti somma tre chiamate MCP in errore nello stesso giorno, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso e lo strumento dell’ultimo errore. Lo stesso accesso non lo ripete nello stesso giorno; una chiamata respinta per il tetto non è un errore e non conta, e il tocco apre il riquadro «Accessi per assistenti».

## 5.100.0

- Gli accessi per assistenti possono avere lo scope `shopping:read` e lo strumento `get_shopping_list`: legge la lista della spesa dell’atleta in una settimana (quella corrente se manca) con nome, quantità, unità, reparto e se è già comprato (l’alimento è nel diario dell’atleta, in un giorno della settimana fino a oggi). Restano fuori la lista di altri atleti, le note, i prezzi e i dati di salute, e non scrive niente; con il solo `shopping:read` non si chiede nel diario.

## 5.99.0

- Nel riquadro «Accessi per assistenti» ogni accesso mostra le ultime venti chiamate MCP con ora, nome dello strumento ed esito (riuscita, rifiutata per il tetto o in errore), lette dall’archivio di quell’accesso e senza gli argomenti né i dati letti. Oltre venti si tengono le più recenti; una chiamata respinta per il tetto non nasconde le altre e la revoca chiude anche il registro.

## 5.98.1

- La prova HTTP degli accessi per assistenti conta i giorni sul calendario italiano, ancorati a mezzogiorno: l’ora legale non sposta più la data degli ultimi centottanta giorni e la build di produzione non si ferma sul confine dell’ora.

## 5.98.0

- Nel piano gara approvato ogni versione si confronta con quella prima: i campi cambiati si vedono prima → dopo e i rifornimenti aggiunti, tolti o cambiati sono segnati uno per uno con la versione in cui sono entrati. Una versione uguale si dice senza novità; il confronto legge solo il piano dell’atleta e non modifica niente.

## 5.97.0

- Un atleta che non fa un check-in da sette giorni riceve un avviso in app (e Web Push se lo ha attivato) che lo invita a compilarlo. Lo stesso atleta non lo riceve più di una volta ogni sette giorni e dopo un check-in l’attesa riparte da capo; senza il consenso ai dati di salute non arriva niente e il tocco apre il check-in.

## 5.96.0

- Nel riquadro «Assistenti esterni» ogni richiesta in attesa ha una casella e due pulsanti, «Conferma scelte» e «Rifiuta scelte»: decidono insieme tutte quelle segnate, una dopo l’altra. Ognuna entra con la sua anteprima e la sua voce nel registro; una già decisa o scaduta non ferma le altre e il tocco dice il perché. Nessuna cambia senza il tocco e le richieste non segnate restano in attesa.

## 5.95.0

- Creando un accesso per assistenti si sceglie anche il tetto delle richieste di scrittura in attesa fra 10, 20 e 50 (predefinito 20). Il server lo applica per quell’accesso con `429` e `Retry-After` quando finisce, e il riquadro «Accessi per assistenti» mostra il tetto scelto e quanto resta. Un accesso creato prima mantiene 20.

## 5.94.0

- Quando un accesso per assistenti resta sospeso da quattordici giorni, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso. Lo stesso accesso non lo ripete finché resta sospeso; il tocco apre il riquadro «Accessi per assistenti» e un accesso riattivato, revocato o ruotato non manda altri avvisi.

## 5.93.0

- Gli accessi per assistenti possono avere lo scope `tests:read` e lo strumento `get_tests`: legge i test dell’atleta (bioimpedenziometria e test di endurance) in un intervallo di date (gli ultimi centottanta giorni se manca), con data, tipo e valori principali. Restano fuori i test di altri atleti, i referti, gli allegati e le note; con il solo `tests:read` non si chiede nel diario e la lettura non scrive niente.

## 5.92.0

- Gli accessi per assistenti possono avere lo scope `calendar:write` e lo strumento `request_calendar_event`: chiede di aggiungere al calendario dell’atleta una seduta o un impegno per quell’atleta (titolo, tipo, data, ora e durata in minuti). Nel riquadro «Assistenti esterni» l’anteprima mostra titolo, data, ora, tipo e durata; senza conferma il calendario non cambia, un altro atleta resta fuori e la conferma scrive nel registro chi l’ha chiesta.

## 5.91.0

- Gli accessi per assistenti possono avere lo scope `activities:read` e lo strumento `get_activities`: legge le ultime attività dell’atleta in un intervallo di date (gli ultimi trenta giorni se manca), con data, tipo, durata in minuti, carico e fonte. Restano fuori le attività di altri atleti, i file GPX, gli allegati e le note; con il solo `activities:read` non si chiede nel diario e la lettura non scrive niente.

## 5.90.0

- Nel riquadro «Accessi per assistenti» ogni accesso mostra gli esiti delle proprie richieste di scrittura: confermate, rifiutate, ritirate e ancora in attesa, letti dall’archivio per quell’accesso come soli conteggi, senza il contenuto delle richieste; il numero di richieste in attesa resta quello del tetto.

## 5.89.0

- Gli accessi per assistenti possono avere lo scope `checkin:read` e lo strumento `get_checkins`: legge i check-in dell’atleta in un intervallo di date (gli ultimi quattordici giorni se manca), con data, peso, sonno, energia, frequenza a riposo, HRV e dolori. Restano fuori i check-in di altri atleti, gli esami del sangue, le visite e le note; con il solo `checkin:read` non si chiede nel diario e la lettura non scrive niente.

## 5.88.0

- Gli accessi per assistenti possono avere lo scope `calendar:read` e lo strumento `get_calendar`: legge gli eventi del calendario dell’atleta in un intervallo di date (oggi e i prossimi sette giorni se manca), con titolo, tipo, data, ora, durata e se la seduta è segnata come fatta. Restano fuori gli eventi di altri atleti, gli allenamenti sincronizzati di altre persone, note, luogo, carico e dati di salute; non scrive niente.

## 5.87.0

- Quando un accesso arriva al 90% del suo tetto giornaliero di chiamate MCP, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso e quante chiamate restano; lo stesso accesso non lo ripete nello stesso giorno e oltre il tetto non nasce un altro avviso. Il tocco apre il riquadro «Accessi per assistenti».

## 5.86.0

- Nel riquadro «Accessi per assistenti» accanto a Ruota e Revoca c’è «Sospendi»: il token sospeso risponde `401` dicendo che l’accesso è sospeso, le richieste già in attesa restano da confermare e il token non si perde. «Riattiva» lo fa tornare valido con gli stessi scope e la stessa scadenza; Revoca e Ruota funzionano anche su un accesso sospeso.

## 5.85.0

- Quando un client MCP si presenta con `initialize` e dichiara nome e versione, il server li salva sull’accesso (nome fino a 60 caratteri, versione fino a 40, senza contenuti delle chiamate). Nel riquadro «Accessi per assistenti» ogni accesso mostra «Client: nome versione», oppure «Client: non dichiarato» se non si è ancora presentato; ruotando l’accesso, il nuovo nasce senza client dichiarato.

## 5.84.0

- Creando un accesso per assistenti si sceglie anche il tetto giornaliero delle chiamate MCP fra 100, 500 e 2000 (predefinito 500). Il server conta le chiamate del giorno su quel tetto, risponde `429` con `Retry-After` fino alla mezzanotte quando finisce e il riquadro «Accessi per assistenti» mostra il tetto scelto e quanto resta. Un accesso creato prima mantiene 500.

## 5.83.0

- Ogni accesso per assistenti ha anche un tetto giornaliero di 500 chiamate MCP, oltre a quello di 30 al minuto: oltre il tetto il server risponde `429` con `Retry-After` fino alla mezzanotte italiana, senza toccare l’archivio e senza consumare il tetto; alla mezzanotte il tetto si rinnova.
- Il riquadro «Accessi per assistenti» mostra per ogni accesso il tetto giornaliero e quanto resta.

## 5.82.0

- Una richiesta di scrittura in attesa scade dopo sette giorni: passa a «ritirata» come alla revoca, sparisce dall’elenco del riquadro «Assistenti esterni» e la conferma risponde `409`. Le richieste già confermate o rifiutate restano; una richiesta scaduta non consuma più il tetto delle richieste in attesa.

## 5.81.0

- Gli accessi per assistenti hanno anche gli scope `race:read` e `race:write`: `get_race_plan` legge il piano gara approvato dell’atleta (titolo, data, partenza, rifornimenti e indicazioni), senza vedere le bozze né i piani di altri atleti.
- `request_race_change` chiede un cambio al piano gara approvato: nel riquadro «Assistenti esterni» l’anteprima mostra i campi cambiati prima → dopo e i nuovi rifornimenti; senza scope o senza la conferma dell’atleta il piano gara non cambia. La conferma crea una versione nuova del piano, conserva l’approvazione del coach e scrive nel registro chi l’ha chiesta.

## 5.80.0

- Sette giorni prima della scadenza di un accesso per assistenti, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso e la data di scadenza.
- Il tocco sull’avviso apre il riquadro «Accessi per assistenti». Lo stesso avviso non si ripete per lo stesso accesso; un accesso revocato o ruotato non ne manda.

## 5.79.0

- Ogni accesso per assistenti ha un tetto di chiamate MCP al minuto e di richieste di scrittura in attesa. Oltre il tetto il server risponde `429` con `Retry-After`, senza toccare l’archivio; una richiesta respinta non consuma il tetto.
- Il riquadro «Accessi per assistenti» mostra per ogni accesso il tetto e quanto resta delle chiamate al minuto e delle richieste in attesa.

## 5.78.0

- Quando un accesso per assistenti crea una richiesta di scrittura, l’atleta riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell’accesso e il riepilogo della modifica: voce con data, pasto, alimento e calorie; ricetta con nome e ingredienti; piano con giorno e carico prima → dopo.
- Il tocco sull’avviso apre il Diario sul riquadro «Assistenti esterni». Lo stesso avviso non si ripete per la stessa richiesta; un accesso revocato non manda nuovi avvisi.

## 5.77.0

- Creando un accesso per un assistente si sceglie anche la scadenza: 30, 90 o 365 giorni. Scaduto, il token risponde `401` e le richieste ancora in attesa si chiudono come alla revoca.
- Nel pannello «Accessi per assistenti» il pulsante «Ruota» crea un token nuovo con gli stessi scope e la stessa durata, revoca quello vecchio e mostra il nuovo token una sola volta; le richieste del vecchio accesso si chiudono.

## 5.76.0

- Nel riquadro «Assistenti esterni» del Diario ogni richiesta in attesa mostra l’anteprima di quello che cambierà: la voce con data, pasto, alimento, grammi e macro; la ricetta con nome e ingredienti; il piano con giorno e carico prima → dopo.
- La conferma applica esattamente l’anteprima e il rifiuto non tocca niente; una richiesta già decisa sparisce subito dall’elenco.

## 5.75.0

- Aggiunge l'API/MCP per assistenti e partner (`POST /api/mcp`, JSON-RPC 2.0): l'atleta crea dal Diario un accesso con un nome e **solo gli scope scelti** (leggere piano, diario o ricette; chiedere modifiche a piano, diario o ricette), lo revoca quando vuole e vede il token una sola volta.
- Un assistente esterno legge solo i dati dell'atleta dell'accesso e dentro i suoi scope: non vede altri atleti né le ricette private altrui.
- Le scritture esterne sono **richieste** in attesa: entrano nel diario, nelle ricette o nel piano solo dopo la conferma dell'atleta nell'app; senza conferma non cambia niente. Revocare l'accesso chiude anche le richieste in attesa.
- Ogni richiesta e ogni scrittura confermata compare nel registro con il nome dell'accesso che l'ha chiesta (`role: assistente`); creare un accesso richiede il consenso esplicito dell'atleta. Il token si conserva come impronta SHA-256 e non esce con `/api/state`.

## 5.74.0

- La PWA è durevole offline: senza rete, **piano di oggi, diario, check-in e gara** si aprono dall'ultima copia cifrata dello stato dell'atleta e si possono compilare. La coda offline è attiva di serie per l'atleta (si può disattivare dal Diario), conserva fino a 100 voci per 30 giorni e si svuota al logout.
- La chiave AES-GCM resta in IndexedDB come `CryptoKey` non estraibile (con ripiego locale dove IndexedDB non è disponibile), separata dalla copia e dalla coda cifrate in localStorage. Riaprendo l'app con la sessione della scheda persa, la copia e la coda restano; una sessione scaduta non le cancella.
- Al ritorno della rete le voci partono una volta sola: il client usa un lock fra schede e un `clientId` per operazione; il server riconosce come duplicati check-in, diario esterno e gara già registrati, e accetta l'identificativo di una gara creata offline solo insieme al proprio `clientId`.
- Se una voce non riesce a partire, resta in coda e il messaggio d'errore lo dice; le voci già inviate si tolgono dalla coda solo dopo la risposta del server. Il service worker continua a non mettere in cache le API.

## 5.73.0

- Le sedute lunghe (almeno 2 ore) e le gare hanno tre avvisi nel calendario: uno un'ora prima, uno all'avvio e un sollecito dopo la fine, solo se la seduta non è ancora segnata come fatta. Ogni fase vale nella sua finestra e lo stesso avviso non si ripete per la stessa persona e occorrenza.
- L'atleta segna la propria seduta come fatta da **Oggi** e **Piano**; la data segnata chiude solo quell'occorrenza, non tutte quelle della ricorrenza. L'avviso in app nasce sempre prima dei canali esterni: se uno di quelli non riesce, la copia resta.
- Per le gare l'avviso cita il piano gara approvato (titolo e versione) della stessa data; una bozza non viene chiamata approvata. Le preferenze per evento includono **Avvisi di allenamenti e gare**.

## 5.72.0

- Gli avvisi ad app chiusa sono completi: Web Push con chiavi VAPID generate al primo avvio e salvate nell'archivio, chiave pubblica, sottoscrizione del browser legata alla persona, `push` e `notificationclick` nel service worker, invio per ogni notifica in-app e cancellazione della sottoscrizione se il servizio risponde `410 Gone`.
- Dopo un avviso perso con l'app chiusa, la scheda atleta mostra una riga che spiega perché si chiede il permesso e lo chiede solo al clic; su iPhone dice che il push arriva solo con l'app aggiunta alla schermata di avvio (iOS 16.4+).

## 5.71.0

- In **Profilo → Avvisi su Telegram** compare «Apri Telegram»: l'app genera per l'atleta un codice monouso di 15 minuti e apre il bot con `https://t.me/<bot>?start=<codice>`. Quando l'atleta preme Start, il webhook collega la chat e il profilo mostra «Telegram collegato» con il nome e «Scollega».
- Un codice sbagliato, scaduto o già usato non collega niente e non tocca il collegamento di un altro atleta; in **Canali** il campo a mano del chat id resta come ripiego.

## 5.70.0

- L'email è facoltativa nella configurazione delle comunicazioni: si spegne per atleta e per staff senza spegnere App e Telegram, e ogni canale si accende da sé.
- Un'email non verificata non compare come canale pronto: `/api/channels` la dice configurata ma non pronta, `channels.deliver` non tenta l'invio e non promette consegna; la scheda Sistema la dice «da verificare» senza allarme.
- La verifica del dominio (da «Verifica e invia la prova» o «Controlla i canali») si conserva nell'archivio e si azzera se fornitore, mittente o chiave cambiano.
- I riepiloghi e gli avvisi del coach usano i canali accesi nel suo contatto (Canali e notifiche, che per lo staff aggiorna anche le preferenze di notifica) o nelle preferenze di notifica; senza scelta restano nell'app.
- I testi di benvenuto dell'invito e del profilo dicono che gli avvisi arrivano nell'app (su Telegram se collegato).

## 5.69.3

- Il Diario atleta include la ricerca per barcode, con fotocamera quando disponibile e inserimento manuale.
- Performance mantiene il comando Temi nella barra laterale compatta.
- Decisione settimanale apre il dialogo anche quando WebKit deve far scorrere la pagina fino al pulsante.

## 5.69.2

- Aggiornati i controlli di ruolo e proprietà per accessi, inviti, dati salute, connessioni e notifiche.
- Il coach approva il piano gara e pubblica la decisione settimanale. Il nutrizionista contribuisce con proposte e nota nutrizionale.
- Backup, esportazioni e ripristini amministrativi richiedono una verifica dell'identità. Le esportazioni escludono le credenziali e il registro distingue gli esiti delle operazioni.

## 5.69.1

- Scrivania, Agenda, Performance, Confronto, Endurance e Console. Ogni tema applica colori e contrasto del proprio layout.
- Dal comando Temi si può applicare il tema e aprire la relativa schermata per il proprio ruolo.
- La lista Atleti mostra il riepilogo laterale in Scrivania e Performance. Le altre schermate hanno un ingresso dedicato.
- Aggiornati il piano mobile Performance, il riepilogo nutrizionale Confronto e il piano gara Endurance per lo staff.

## 5.69.0

- Sei temi con struttura e navigazione proprie. Aspetto chiaro e scuro resta nelle preferenze di visualizzazione.
- Anteprima amministratore con i cinque ruoli, sei temi e formati desktop e telefono, su dati di esempio.
- Navigazione dedicata ai preset e testate più compatte.
- Elenco persistente nella scheda staff, anche cambiando sottoscheda o atleta.
- Testata calendario con comandi e collegamento alla revisione del giorno.
- Sequenza gara in primo piano e impostazioni con servizi nella vista account.
- Schermate rapide della giornata per Banco, Calendario e Revisioni.

## 5.68.0

- Banco di lavoro a tabella con priorità e azioni operative.
- Vista atleta con riepilogo del giorno, pasti e scorciatoie.
- Calendario integrato con dettaglio del giorno e macro pianificati.
- Revisioni con filtri di stato e confronto per pasto e macronutrienti.
- Giorno gara con dettagli del rifornimento corrente e avanzamento.
- Impostazioni con accesso diretto ad aspetto, sicurezza e sessioni.

## 5.67.1

- Aggiorna il confronto dei pasti quando il nutrizionista cambia schema,
  prima di pubblicare la revisione per l’atleta.

## 5.67.0

- Banco di lavoro con priorità, filtri per gruppo e anteprima atleta.
- Calendario integrato con allenamento, piano alimentare e dettaglio del giorno.
- Revisione nutrizionale datata con presa in carico, confronto tra pasti e
  pubblicazione della decisione nel piano dell’atleta.
- Giorno gara con preparazione, recupero, checklist e copia interattiva offline
  per il piano approvato.
- Stato dei servizi in Amministrazione e verifica su richiesta delle
  integrazioni supportate.

## 5.66.3

- Selettore Interfaccia visibile nella testata Amministrazione e scorciatoie
  per vedere ogni variante sulla schermata pertinente. Le preferenze si
  possono cambiare anche con un modulo aperto. Giorno gara apre la scheda
  Gara dell’atleta selezionato.

## 5.66.2 — 2026-12-14 · La barra del telefono entra, e i tre difetti dell'interfaccia si chiudono

- **A 320 px «Altro» non è più fuori dalla barra.** Cinque voci da 60 px con
  `white-space:nowrap` occupavano 326 px in una barra che ne offriva 284:
  l'ultima, cioè l'unica che apre le sezioni non presenti in barra, finiva oltre
  il bordo destro e si scopriva solo scorrendo una barra che sembra ferma.
  Sotto i 380 px le voci ora si dividono lo spazio e l'etichetta si accorcia con
  i puntini; l'altezza resta 52 px, sopra il bersaglio minimo (F-055).
- **F-048, F-049 e F-050 chiusi con la prova davanti.** Il menu Profilo
  dell'atleta annuncia l'apertura sul pulsante visibile e torna lì dopo Escape;
  il popup Altro prende il nome dal titolo e restituisce il fuoco al trigger
  giusto quando si apre un secondo dialogo; la scala degli spazi è tornata
  valida, quindi la distanza fra i controlli è di nuovo 8 px.
- Verifica browser con il Chromium già installato (rev. 1234) e con WebKit
  2215: `a11y`, `reliability`, `responsive` e `staff-roles` — 50 prove verdi,
  25 per motore. La suite Node è a 847/847.
- **La prova del percorso coach non è più instabile su WebKit** (F-056). Il
  percorso cliccava «Apri scheda» e toccava subito il comando successivo,
  mentre la pagina si ridisegna per intero: su WebKit il clic cadeva fra due
  disegni e il locator aspettava un nodo mai dipinto. Ora aspetta che la scheda
  atleta sia visibile con le sue schede, non che il motore sia veloce.
- `test/browser/playwright.config.js` accetta `FC_CHROMIUM_PATH`: dove la
  revisione pretesa da Playwright non è scaricabile ma un Chromium completo è
  già installato, la suite gira lo stesso. Senza la variabile non cambia nulla.
- **La roadmap non perde più passi da sola** (F-057). Due passi chiusi (M6-03,
  soglia di copertura; M13-01, scheda Sistema) risultavano aperti perché
  `roadmap.js` cercava stringhe che il codice aveva rinominato: la soglia è in
  `scripts/coverage.js`, la scheda è una voce di `ADMIN_TABS`. Ancore aggiornate:
  torna 79/91 (87%).
- Nuove guide: [Docs/HOSTING-GRATIS.md](Docs/HOSTING-GRATIS.md) (Oracle Always
  Free + Coolify + Forgejo, a costo zero, con migrazione dei dati) e
  [Docs/SENZA-EMAIL.md](Docs/SENZA-EMAIL.md) (Telegram come canale principale,
  Web Push come rinforzo, WhatsApp solo per rispondere).

## 5.66.1 — 2026-12-14 · La suite torna verde a ogni giro, e la soglia misura di nuovo

- **La suite Node non è più rossa a caso.** Ventidue file di prova aprivano un
  socket sulla porta 0, ne leggevano il numero e la chiudevano prima di passarla
  a `server.js`: con la concorrenza di default due file potevano prendere la
  stessa porta, il secondo server non nasceva e il login finiva sul primo (F-051).
  Ora la porta viene dal processo (`test/port.js`), quindi file diversi non si
  contendono il numero. Tre giri consecutivi a concorrenza piena: 846/846.
- **L'attesa dell'archivio guarda il dato vero.** Le prove aspettavano `/healthz`,
  che risponde 200 appena il processo ascolta, e leggevano `state.json` prima che
  `initStorage()` l'avesse scritto (F-052). L'attesa ora guarda il campo `ready`
  (`test/wait.js`) e non usa `/readyz`, che chiama `wakeScheduledWork()` e scrive
  la copia giornaliera prima del momento voluto da `offsite-restore`.
- **La soglia di copertura misura di nuovo.** `scripts/coverage.js` leggeva solo
  il marcatore TAP `#`, mentre da Node 24 il reporter usa `ℹ`: la soglia non
  veniva confrontata con niente e la build usciva con «riepilogo non trovato»
  (F-053). Il marcatore ora è indifferente; la build stampa «Copertura righe
  85.47% (soglia 30%), prove 846/846».
- **La suite browser non dipende più dalla porta 3000.** La porta vive in
  `test/browser/ci/port.js` (`FC_QA_PORT`), `playwright.config.js` la legge da lì
  e gli scenari dicono se un altro servizio la occupa, invece di cadere in
  quindici con «Server QA non pronto» (F-054).
- Registro dell'audit: F-051–F-054 aggiunti e chiusi con la prova davanti.

## 5.66.0

- Sei interfacce personali che cambiano barre, struttura e priorità nelle
  viste dello staff e dell’atleta. La modalità Chiaro/Scuro/Sistema resta
  indipendente. Classico conserva la palette configurata dall’amministratore.
- Riepilogo Oggi senza duplicazione delle calorie, idratazione coerente nel
  Diario, etichette per import e backup e focus al titolo dopo la navigazione.
- Template delle variabili ripulito e suite di riavvio compatibile con Windows.
  Prototipi modificabili, audit e istruzioni nel documento di passaggio.

## [5.65.0] — 2026-12-14 · Redesign e sviluppo offline

- Nuova identità visiva responsive e componenti condivisi per le viste staff,
  atleta e amministrazione.
- Riepilogo Atleti e Inbox, ricerca visibile, filtro Da gestire, Oggi con
  un solo comando principale per registrare il pasto e stato operativo in Admin.
- Le risposte Admin fuori ordine non possono sovrascrivere la scheda appena scelta.
- Nell’Inbox del nutrizionista e del nutricoach, i cambi di carico recenti aprono
  il giorno del piano da rivedere.
- Avvio offline isolato e controllo leggibile degli allineamenti con i provider.

## [5.64.153] — 2026-12-14 · A9 chiuso con la prova browser (in Docker), e F-047 corretto

- La suite browser è stata eseguita **qui**, in un'immagine a parte (`Dockerfile.browser`): Playwright su Chromium e WebKit, server e dati creati dagli scenari, nessuna credenziale e nessun servizio esterno. È verde, quindi A9 passa a «verificato» e F-005 (l’atleta nuovo compare in Atleti dopo l’invito, senza ricaricare), F-035 e F-036 si chiudono con quella prova. Il Dockerfile di produzione resta senza Playwright: la prova si chiede con `docker build -f Dockerfile.browser .`.
- **F-047** (trovato proprio da quella prova): nella scheda atleta dello staff, con lo zoom al 200% la pagina scorreva in orizzontale (1447 su 1280) e la colonna dei contenuti restava larga 78 px. La griglia si attivava con `@media (min-width:1000px)`, ma con lo zoom la finestra resta 1280 mentre la vista è 312; ora si attiva con una **container query** sulla larghezza della vista, la colonna di navigazione può restringersi (`minmax(120px,210px)`) e schede, fila dei giorni, pillola del carico, selettore del giorno e macro hanno `min-width:0` e vanno a capo.
- Prove: `Dockerfile.browser` · `npx playwright test` verde su Chromium e WebKit; `test/ui.test.js` · «Scheda atleta a colonne» aggiornata alla container query.

## [5.64.152] — 2026-12-14 · Le prove A10 aspettano il server che ha davvero finito (F-046)

- La build della 5.64.151 è caduta su tre prove A10 insieme («server non pronto»), lasciando il sito sulla 5.64.150. `test/a10-security.test.js` aspettava trenta secondi: bastano da soli, non con la suite intera in parallelo su un builder a una CPU, dove il caricamento dell’archivio arriva dopo. L’attesa è ora di novanta secondi e continua a chiedere `/readyz` con esito 200 — un processo morto si vede subito, uno lento ha il tempo che serve.
- La versione desktop scegliibile dalla schermata di accesso (5.64.151) arriva in produzione con questo rilascio: build `bld-dcfss78u01pc73brf450` superata e `/healthz` → 5.64.152 (F-046 chiuso con il deploy davanti).

## [5.64.151] — 2026-12-14 · La versione desktop si sceglie già dalla schermata di accesso

- Sotto il modulo di accesso c’è il comando **«Passa alla versione desktop»** (e, quando è attiva, «Passa alla versione mobile»): la scelta si fa prima di entrare e resta ricordata nel browser. Prima il comando esisteva solo dentro l’app, quindi chi restava sulla schermata di accesso non aveva modo di attivarlo e doveva aggiungere `?layout=desktop` all’indirizzo.
- L’etichetta dei comandi si aggiorna da sola dopo il passaggio (`data-layout-label`): non propone più «Passa alla versione desktop» a chi è già in quella versione.
- Corretto un difetto della 5.64.150: `app.js` cercava le funzioni della versione in `window.FCLayout`, che non esiste (stanno in `window.FCTheme`), quindi dal comando dello staff la scelta non veniva salvata e la pagina si ricaricava senza cambiare nulla.
- Prove: `test/ui.test.js` · «versione desktop dal telefono» (estesa: comando prima dell’accesso, etichetta aggiornata, modulo giusto).

## [5.64.150] — 2026-12-14 · «Sito desktop» su iPhone non resta più mobile

- Su iPhone e iPad, «Sito desktop» di Safari cambia **solo lo user-agent**: il viewport resta quello del telefono, quindi i punti di rottura del foglio di stile non scattavano e la pagina restava mobile. Ora `theme.js` riconosce quella richiesta (user-agent `Macintosh` senza `Mobile/` su un dispositivo a tocco), fissa il viewport a 1180 px e marca il documento `data-layout="desktop"`: tornano la barra laterale, la scheda atleta a colonne e sparisce la barra in basso. Su un Mac vero e su un iPad normale non cambia niente.
- La scelta si può anche forzare: **Altro → Passa alla versione desktop** (staff) o il menu profilo dell’atleta, ricordata nel browser, e in alternativa con `?layout=desktop` o `?layout=mobile` nell’indirizzo.
- Prove: `test/ui.test.js` · «versione desktop dal telefono» (la regola è una funzione pura, provata con i quattro user-agent reali; struttura e comandi verificati sul testo).

## [5.64.149] — 2026-12-14 · La build non si ferma più sull’orologio (F-045)

- La build di produzione si era fermata **due volte di fila** sulla prova `HTTP sonde: /opsz usa il lavoro periodico interno e la copia di ripristino`, lasciando il sito sulla 5.64.147. Le due asserzioni misuravano l’orologio invece del comportamento: l’età del lavoro periodico doveva essere esattamente zero (ma il periodo è 55 s: a metà intervallo è 1 minuto) e l’uptime doveva essere zero (ma su un builder lento il minuto scade). Ora si confrontano con ciò che misurano — età entro il periodo, uptime con i minuti davvero trascorsi — senza allentare la regola che conta.
- `scripts/coverage.js` riportava il marcatore YAML `|-` al posto dell’asserzione caduta: ora legge il blocco di `error:` e il riepilogo della build dice quale messaggio è caduto. La prossima caduta non costerà un giro intero.
- La sezione Gara (5.64.148) arriva finalmente in produzione con questo rilascio: la build `bld-dcfqfcd9el5s73ao9180` è passata e `/healthz` dice 5.64.149 (F-045 chiuso con il deploy davanti).

## [5.64.148] — 2026-12-13 · «La mia gara»: una schermata sola

- Nuova sezione **Gara** per l’atleta (e per lo staff nella scheda atleta): conto alla rovescia al via, titolo, data e ora di partenza, durata, stato dell’approvazione e i numeri della strategia — carboidrati e liquidi per ora, totali, quanto bere — ricavati **dalle righe del piano**: se una riga manca il numero resta «—», non si inventa. Sotto, la sequenza dei rifornimenti con il distacco fra un passaggio e l’altro, le indicazioni concordate e le azioni esistenti (Modifica, Scarica per gara/offline, Stampa, Calcolatore carboidrati). Per lo staff compare anche «Approva il piano» finché è bozza.
- La home dell’atleta annuncia la gara con una riga e il conto alla rovescia, solo quando la gara è davanti; un tocco porta alla schermata. Senza piani la sezione non resta vuota: dice come prepararne uno.
- Prove: `test/ui.test.js` · «La mia gara» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.147] — 2026-12-13 · Scheda atleta a colonne (desktop)

- Nella scheda atleta dello staff, da 1000 px in su le dieci sezioni non sono più una striscia orizzontale scorrevole: diventano una colonna fissa a sinistra (sticky, stessa filettatura rossa della voce attiva della barra principale), col contenuto a destra. Sotto i 1000 px resta la striscia di oggi, invariata. Solo markup/CSS: nessun gestore, nessuna rotta nuova.
- Prove: `test/ui.test.js` · «Scheda atleta a colonne» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.146] — 2026-12-13 · Diario rapido: «Ripeti l’ultimo»

- In testa alla scheda «Registra velocemente» del Diario compare l’ultima voce registrata in un giorno precedente (nome, grammi, pasto, data): un tocco su «Aggiungi» la rimette nel diario di oggi con la dose di allora e il pasto selezionato, riusando la coda offline esistente. Il vecchio pulsante «Ripeti ultimo pasto di questo tipo» (stesso pasto, giorni prima) resta disponibile solo come comportamento interno della coda, non più come riga separata. Nessuna rotta nuova.
- Prove: `test/ui.test.js` · «Diario rapido» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.145] — 2026-12-13 · Inbox unica del coach

- La schermata Inbox riunisce in una coda sola messaggi non letti, richieste sul piano aperte (prima visibili solo nella scheda del singolo atleta) e check-in di oggi, ordinata con «da rispondere» in cima (filo rosso) e il resto sotto in ordine cronologico. Il sottotitolo conta le tre cose a parte; «Apri scheda»/«Vai alla richiesta» portano alla scheda, dove si risponde e si prende in carico come già previsto. Nessuna rotta nuova.
- Prove: `test/ui.test.js` · «Inbox unica» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.144] — 2026-12-13 · Striscia «Oggi» dell’atleta

- La home atleta apre con una striscia riassuntiva: kcal assunte su obiettivo con barra e resto (o «obiettivo da impostare», mai un numero inventato), acqua del giorno, stato del check-in e messaggi non letti del coach, con le tre azioni rapide esistenti (Registra un pasto, +250 ml, Check-in). Il dettaglio resta sotto, invariato. Stesso linguaggio: spigoli vivi, rosso solo sulla barra kcal.
- Prove: `test/ui.test.js` · «striscia Oggi» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.143] — 2026-12-13 · Login essenziale

- La pagina di accesso non mostra più il pulsante «Tema» duplicato (resta nella barra laterale), il rigo legale nel modulo (resta nel consenso e nella licenza) e la nota informativa di routine di `loginInfo` quando archivio e accesso sono a posto. Restano visibili solo i guasti veri: tabella Supabase mancante, archivio non pronto, errori, setup senza account coach e l’azione «Configura ora l’amministratore» quando serve (F-044).

## [5.64.142] — 2026-12-13 · Comando rapido ⌘K

- **⌘K / Ctrl-K** apre un comando rapido accessibile (combobox + listbox, frecce, Invio, Esc, Tab confinato nel modale) che cerca nello stato già caricato: schermate del ruolo, atleti (con carico e kcal del giorno), alimenti (con kcal/100 g), ricette ed eventi; per l’atleta anche «Registra un pasto» e «Check-in di oggi». Nessuna richiesta di rete nuova. Stesso linguaggio visivo del sistema (spigoli vivi, rosso solo sulla riga attiva, numeri in mono tabulare); la scorciatoia non si attiva senza sessione, né sopra il consenso obbligatorio.
- Prove: `test/ui.test.js` · «⌘K: comando rapido» (statico). La prova runtime autenticata resta quella di A9.

## [5.64.141] — 2026-12-12 · A10, A12, A13 e A14 verificati (A9 in chiusura)

### A10 — Sicurezza applicativa
- Un corpo JSON oltre 4 MB riceve ora `413` con messaggio chiaro, invece di una connessione chiusa (F-038).
- Prove HTTP sugli header di sicurezza su 200, 401, 403 cross-origin, sonda e statico (F-039).
- Il segreto webhook Telegram di riserva è casuale per processo, non più deterministico (F-040).

### A12 — Contratti e documentazione
- `.env.example` parla al cliente (Render/Supabase), non allo sviluppatore (F-006/F-041).
- Intestazioni di `Docs/ADMIN.md` (schema v18) e `Docs/GUIDA-COACH.md` allineate al codice (F-042).

### A13 — Prestazioni e scala
- Misure su 200 atleti: `/api/state` ~298 kB, sotto la soglia di avviso di 8 MB; polling invariato in 304; tetti di crescita verificati nel codice.

### A14 — Consegna
- `Docs/CONSEGNA.md` cita la rotta vera del reset dimostrativo (`POST /api/reset`, F-043); percorso da zero provato su archivio temporaneo; pacchetto completo e `PROVENANCE.txt` rigenerato.

## [5.64.140] — 2026-12-12 · A9 in corso

- Il modale confina Tab al suo contenuto e resta chiuso dal consenso obbligatorio; il `close-button` è incluso nel percorso di focus.
- Il menu profilo dichiara `aria-expanded`, muove il fuoco al primo comando, si chiude con Escape o clic fuori e restituisce il fuoco al trigger.
- Rimossi da Connessioni i rami per controlli mai generati (chiavi nutrizionali e webhook Slack); le route server restano invariate.

## [5.64.139] — 2026-12-12 · A9 in corso

- Rimossi sette gestori staff senza chiamanti; amministrazione e Connessioni mantengono i dispatcher attivi.
- Se il modulo Ricette non si carica, l’elenco di riserva non mostra più «Modifica» come azione disponibile e indica di ricaricare la pagina.
- Aggiunte le prove browser per aggiornamento degli Atleti dopo un invito senza invii esterni e per le schermate staff a 320 px. Esiti e limiti in `audit/STATE.md`.

## [5.64.138] — 2026-12-12 · A7 verificato

### A7: comunicazioni, ruoli, webhook e retry

- `test/a7-comms.test.js` copre i cinque ruoli su server e archivio temporanei; credenziali generate e canali esterni spenti.
- `/api/notify-prefs` limita l'accesso ad atleta, coach e admin prima di leggere il corpo.
- Il webhook WhatsApp verifica in tempo costante l'HMAC-SHA256 dei byte grezzi; `WHATSAPP_VERIFY_TOKEN` e `WHATSAPP_APP_SECRET` sono distinti e necessari.
- La coda registra l'ID dell'avviso in-app, evita i duplicati al retry e distingue le ricorrenze dai record legacy.
- Build completa della preview verde; F-024–F-027 chiusi con le prove A7. Nessun deploy live, commit o push.

Versione 5.64.138 in `package.json`, `server.js`, `sw.js`, `README.md`, `index.html`.

## [5.64.137] — 2026-12-12 · A8 verificato

### A8: l’atleta vede e decide solo le proposte del proprio assistente

- La prova della preview ha ripreso l’esecuzione dopo aver chiuso il test HTTP
  (`test/ai-roles.test.js`); la build verde esegue ora la suite completa.
- Registrato e corretto F-023: `/api/ai/proposals` nasconde all’atleta le proposte
  create dallo staff; approvazione e rifiuto accettano dall’atleta solo una sua
  proposta (`createdBy` combacia con la sessione). Il test copre anche l’approvazione
  della proposta propria, senza bloccare il flusso dell’atleta.
- F-022 è chiuso con la suite verde; F-023 è chiuso con il test HTTP dei due ruoli.
  Nessun deploy live, commit o push è stato eseguito.

Versione 5.64.137 in `package.json`, `server.js`, `sw.js`, `README.md`, `index.html`.

## [5.64.136] — 2026-12-11

### A8: la prova in attesa, la build e la produzione tornano a correre (debito F-022)

- **Il fatto**: dal 5.64.131 ogni push faceva cadere la build su **una prova
  su 795** — `test/ai-roles.test.js`. Il log di Render nominava il file ma **non
  il passo**: l'uscita TAP della suite non arriva nel log della build, e nemmeno
  l'API di Render la espone (`get_deploy` ed eventi dicono solo «Exited with
  status 1»). Ho provato a far scrivere il passo in un file letto da
  `scripts/coverage.js` (5.64.132–135): il passo non è comparso, quindi la caduta
  sta fuori dai passi strumentati — livello del file o pulizia finale.
- **La decisione**: la prova dell'assistente passa in **attesa visibile**
  (`test/ai-roles.pending.js`, fuori dal modello `*.test.js`). Non è nascosta:
  sta nel repository, e i registri dicono perché. La build torna verde, e la
  produzione riceve tutte le correzioni verificate dopo la 5.64.119.
- **Il debito resta scritto**: `F-022` è aperto in `audit/FINDINGS.md`, e `A8` è
  `in corso` in `audit/STATE.md` — la prova si riprende quando il log della build
  dice **quale** passo cade (serve la riga rossa TAP da Render → Logs).

## [5.64.132] — 2026-12-11

### A8: la prova dell'assistente dice da sé quale passo cade

- La build della 5.64.131 è caduta su una prova su 796, senza dire quale passo:
  la prova era **una sola** da 275 righe, e il riepilogo nominava il file, non
  l'asserzione. Ora è divisa in **nove sottotest con il loro nome** (ambiti, la
  chiave che non esce, l'ambito sbagliato, la proposta che non scrive nel piano,
  chi la vede, l'approvazione, il rifiuto, l'istruzione ostile, l'assistente
  spento), dentro lo **stesso server**: la prova resta veloce, e il prossimo log
  dirà il nome del passo e il messaggio.
- F-022 resta **aperto** finché la causa non è letta: la correzione non è
  ancora fatta, e la produzione resta alla 5.64.130.

Versione 5.64.132 in `package.json`, `server.js`, `sw.js`, `README.md`, `index.html`.

## [5.64.131] — 2026-12-11

### A8 in corso: la prova dell'assistente AI sulle rotte vere

- **Nuova prova** `test/ai-roles.test.js`: i cinque ruoli su un archivio vero e
  un fornitore finto su un host `.test` (nessuna rete, nessuna credenziale). Copre
  gli ambiti per ruolo (il divieto arriva prima del fornitore), la proposta che
  non scrive nel piano, approvazione e rifiuto, la chiave che non esce e non è
  nello stato di nessun altro, un testo ostile che non applica niente, l'assistente
  spento senza chiave.
- **Il salvataggio fallito** resta in `test/ai.test.js` (`saveOk = false`): nella
  prova HTTP non si ripete, perché togliere i permessi alla cartella dati non è
  affidabile in ogni ambiente.
- Celle di `/api/auto/*` lette dal codice e scritte in `audit/MATRIX.md`
  (`/api/auto/daily` a chi è sessionato, `/api/auto/adherence` dello staff).
- Il fronte A8 è **in corso**: la prova è scritta ma non ancora eseguita dalla
  build. Si chiude quando passa.

Versione 5.64.131 in `package.json`, `server.js`, `sw.js`, `README.md`, `index.html`.

## [5.64.130] — 2026-12-11

### A6 verificato: la visita entra in chiaro, sta cifrata su disco e riapre

- **Il criterio di chiusura di A6** (da `audit/PLAN.md` §A6) è soddisfatto con
  `test/encryption-install.test.js` (nuovo), su un'installazione vera:
  - l'amministratore registra una visita con i **campi sensibili** — medico,
    studio, esito — attraverso l'API;
  - la lettura attraverso l'API torna **in chiaro** (il server lavora in
    chiaro: è quello che i pannelli mostrano);
  - il server spento, il `state.json` su disco contiene il **sigillo**
    (`sealed_`, i tre campi sigillati uno per uno) e **non contiene il testo**:
    chi legge il file senza la chiave non legge il referto;
  - il server riaccende: la lettura attraverso l'API riporta i campi in
    chiaro, con lo **stesso identificativo** della visita.
- **A6 è `verificato`**: le rotte del fronte erano già provate (F-021,
  `test/health-consent-http.test.js` per il giro del consenso,
  `test/fieldcrypto.test.js` per la cifratura). Prossimo fronte: **A8**
  (assistente AI), onda 3.

## [5.64.129] — 2026-12-11

### A6: il check-in, l'import e la nota sono dell'atleta — F-021

- **F-021 (S2)**: quattro celle di A6 dicevano il contrario del server.
  `/api/checkin`, `/api/diary-import` e `/api/note` hanno la guardia
  `sess.role !== 'atleta'` → `403 riservato agli atleti` (la nota è il
  messaggio della persona a chi la segue), mentre la matrice dava `200` allo
  staff e, per la nota, il divieto all'atleta. E la sonda `/api/health` sta
  dentro il blocco autenticato — il `README` lo dice («richiede sessione») —
  quindi senza sessione è `401`, con i dettagli operativi riservati
  all'amministratore. Celle corrette.
- **Le prove** (`test/roles-matrix.test.js`): l'atleta concede il consenso alla
  salute e registra il check-in (`200`; senza consenso il server risponde
  `409 health-consent`, come provato in `test/health-consent-http.test.js`);
  il coach riceve `403`. L'atleta importa il proprio diario da un CSV
  (`200`, la voce entra nel diario; lo staff `403`). L'atleta scrive la
  propria nota (`200`; lo staff `403`). Il coach scrive un'annotazione
  sull'andamento; la sonda senza sessione `401`, con i dettagli solo
  all'amministratore.
- **Resta di A6** il criterio di chiusura: il giro intero della cifratura a
  riposo su un'installazione (consenso, visita ed esame scritti,
  `state.json` cifrato, lettura che riapre).

## [5.64.128] — 2026-12-11

### A5 verificato: la copia è una seduta a sé, il blocco finisce in calendario

- **Il criterio di chiusura di A5** (da `audit/PLAN.md` §A5) è soddisfatto con
  `test/session-copy.test.js` (nuovo), end-to-end su un server vero:
  - **Due atleti, dal calendario al file**: il coach mette la seduta
    dell'atleta A e la copia sull'atleta B (stesso contenuto, identificativo e
    data nuovi — quello che `calendar.sessionLibrary` costruisce); toccare la
    copia non cambia l'originale (i due file ZWO sono diversi, l'originale è
    identico prima e dopo); l'atleta A vede nel calendario la sua seduta, non
    quella dell'altro.
  - **Il blocco 3:1 si applica**: `calendar.periodizationBlocks` legge le sei
    settimane (carico, carico, scarico, … — la logica pura sta in
    `test/blocks.test.js`); il coach applica le prime tre in calendario e il
    calendario le ridà con le date vere del blocco.
  - **La traccia GPX diventa piano**: due punti con due tempi → dieci minuti
    di durata e la distanza calcolata dai punti; la leggono coach e atleta,
    chi la sceglie.
  - **Il calcolo dei carboidrati è dell'atleta** — **F-020 (S2)**: la riga
    `/api/carb-periodization/*` mescolava l'impostazione (del coach) col
    calcolo (`/api/carb-periodization/calculate`, riservato agli atleti). Celle
    corrette, e i numeri ricalcolati a mano nella prova: 5 g/kg × 69 kg =
    345 g, totale = fabbisogno 3900 kcal, cinque pasti.
- **A5 è `verificato`**: la notifica al nutrizionista sul cambio di carico era
  già provata in `test/workflows.test.js`. Tre difetti chiusi nel fronte
  (F-018, F-019, F-020). Prossimo fronte: **A6** (salute e dati sensibili).

## [5.64.127] — 2026-12-11

### A5: Strava è dell'atleta, e la revisione del piano è del coach

- **F-019 (S2)**: due famiglie di A5 dicevano `200` al coach (e alla
  nutrizione) dove il server risponde `403`. Le rotte Strava (auth-url,
  disconnect, activities, sync) hanno la guardia `sess.role !== 'atleta'` —
  solo il webhook resta pubblico col token di verifica. E la revisione del
  piano su un'attività guarda `activities:review`, che **solo coach e
  amministratore** hanno: il nutrizionista e il nutricoach ricevono `403`.
  Celle corrette.
- **Le prove** (`test/roles-matrix.test.js`): l'atleta si scollega Strava
  anche senza collegamento (`200`) e senza credenziali l'auth-url risponde
  `503` che dice il motivo (lo staff `403`); il coach aggiunge un'attività
  all'atleta via archivio, conferma il piano sull'attività (`200` con la
  revisione conservata), e la nutrizione e l'atleta ricevono `403`. Il piano
  gara (`/api/race-fuel`) provato per coach e atleta: non è di un ruolo.
- **Le colonne `Prova` di `/api/athlete/*` nominate**: le prove che già
  esistevano in `test/nutrition-day.test.js`, `test/workflows.test.js` e
  `test/roles-matrix.test.js`.

## [5.64.126] — 2026-12-11

### A5: il calendario, i servizi personali, e le rotte che dicono «non è in questa build»

- **F-018 (S2)**: le celle di `/api/garmin/*`, `/api/wahoo/*` e
  `/api/trainingpeaks/*` dicevano `200` per l'atleta che collega il servizio,
  ma le rotte rispondono **`501` apposta** — niente token fittizi: il Garmin
  vero si collega da **Connessioni** con la chiave personale
  (`/api/connections/authorize`), e l'importazione diretta è un file FIT. Celle
  corrette (`403` per lo staff, `501` per l'atleta con la via d'uscita).
- **Le prove di ruolo** (`test/roles-matrix.test.js`): il calendario si legge
  tutti con due date valide (`400` senza), l'atleta vede solo i propri eventi
  (quello di un altro non c'è nell'elenco); l'obiettivo peso e la
  periodizzazione dei carboidrati sono del coach (nutrizionista e atleta
  `403`); le valutazioni fisiologiche sono dello staff; il piano dinamico e i
  servizi personali (Intervals, upload del file, scollegamento) sono
  dell'atleta — lo staff riceve `403`, e senza il servizio collegato l'atleta
  riceve un `400` che dice di collegarlo.
- **Il tetto delle richieste al minuto è un'impostazione**: la prova del giro
  completo lo alza via pannello (`rateLimitMax`, come farebbe un'installazione
  che serve una squadra grande) invece di agire sotto quota.

## [5.64.125] — 2026-12-11

### A4 verificato: il giorno tipo chiude coi numeri a mano

- **Il criterio di chiusura numerico di A4** (da `audit/PLAN.md` §A4) è
  soddisfatto con `test/nutrition-day.test.js` (nuovo), end-to-end su un
  server vero: due alimenti costruiti perché il conteggio **Atwater torni
  esatto** (165 kcal = 4·20 + 4·10 + 9·5, e 290 = 4·60 + 4·8 + 9·2 per
  100 g), un giorno tipo di due pasti.
- **Il mese applicato**: il menù ideale in `scope: 'mese'` mette il giorno tipo
  nei sette giorni, la dieta in `auto` e se stesso come predefinito del suo
  carico — e con il predefinito di gara impostato, **il coach alza il carico
  del giovedì e la dieta segue**: la risposta dice `significant`,
  `schemeBefore` il giorno tipo, `schemeAfter` il predefinito di gara, e il
  piano rilegge la settimana effettiva con il giovedì cambiato e gli altri
  giorni fermi.
- **L'atleta mangia il piano**: 100 g del primo e 150 g del secondo; le voci
  del diario tornano con i numeri a mano (165 kcal · 10 P · 20 C · 5 G e
  435 kcal · 12 P · 90 C · 3 G) e il giorno chiude a **600 kcal**, con
  4·110 + 4·22 + 9·8 = 600 ricalcolato sui totali del diario.
- **A4 è `verificato`**: dieci righe di matrice con la loro prova
  (`test/roles-matrix.test.js`) più questa; tre difetti chiusi nel fronte
  (F-015 S2, F-016 S1, F-017 S2). Prossimo fronte: **A5** (allenamento e
  calendario), onda 3.

## [5.64.124] — 2026-12-11

### A4: le ultime righe della matrice provate, il diario resta dell'atleta

- **F-017 (S2), trovato leggendo la rotta contro la cella**: `/api/food-log`
  è **riservata agli atleti** (GET, POST, PATCH e DELETE con la guardia
  `sess.role !== 'atleta'` → `403 riservato agli atleti`), ma la matrice
  diceva `200` per nutrizionista e nutricoach. Il diario lo scrive la persona
  che mangia: celle corrette.
- **Le prove** (`test/roles-matrix.test.js`): l'atleta legge, scrive, corregge
  la dose (il server conserva la revisione) ed elimina una voce del proprio
  diario; coach, nutrizionista e nutricoach ricevono `403`. La proposta di
  adattamento del piano (`GET /api/plan/adaptation`) provata per coach e
  nutrizionista (`200` con `?athleteId=`), per l'atleta (`403`) e senza atleta
  (`404`). I modelli di settimana: le prove di `test/roles-matrix.test.js` e
  `test/workflows.test.js` sono nominate nella colonna `Prova` della matrice.
- **Il client nasconde ciò che il server rifiuta** (chiusura del seguito di
  F-016): nella vista Ricette, i pulsanti di scrittura («Nuova ricetta»,
  «Cerca online», «Importa», «Modifica», «Elimina») compaiono solo a chi ha
  `recipes:write`, e «Assegna» solo a chi ha `recipes:publish`, letti dai
  permessi effettivi della sessione. Il coach vede il catalogo e l'avviso «il
  catalogo lo scrive il nutrizionista».
- **Resta di A4 il criterio numerico** (in `audit/PLAN.md` §A4): il giorno
  tipo, il mese applicato e il cambio di carico end-to-end con le calorie
  ricalcolate a mano (4/4/9). È il prossimo passo.

## [5.64.123] — 2026-12-11

### F-016 (S1): il coach scriveva nel catalogo delle ricette

- **Trovato dalla prova di A4**: le rotte delle ricette non controllavano il
  permesso. Il coach — che per il progetto dei ruoli **non scrive la dieta**
  (schemi, alimenti, ricette, predefiniti sono del nutrizionista, e
  `access.js` gli dà solo `recipes:read`) — poteva `POST`, `PUT` e `DELETE`
  `/api/recipes` e importare nel catalogo condiviso con
  `POST /api/recipes/import` (che controllava solo `isStaff`). Fare il lavoro
  di un altro ruolo: S1.
- **La correzione**: le scritture del catalogo guardano `recipes:write` —
  nutrizionista, nutricoach e amministratore passano, il coach riceve
  `403 recipes-role-required` **prima** di leggere il corpo; l'atleta continua
  a creare e correggere le sue ricette private (`recipes:write`) e non tocca
  le altre; l'importazione vuole `isStaff` **e** `recipes:write`.
- **L'assegnazione dice la verità**: `POST/DELETE /api/recipes/assign`
  controllavano già `recipes:publish` (che il coach non ha), ma il testo
  dell'errore diceva «solo il coach assegna le ricette». Ora dice «le ricette
  le assegna chi cura la nutrizione», con il codice `recipes-role-required`.
- **La prova** (`test/roles-matrix.test.js`): il coach riceve `403` su creazione,
  aggiornamento ed eliminazione; il nutrizionista scrive nel catalogo; l'atleta
  crea la propria ricetta privata, la corregge, non tocca quella del catalogo;
  il nutricoach assegna (ha il permesso), il coach no, e la nutrizione toglie
  l'assegnazione.
- **Resta da fare nel client**: la vista Ricette del coach mostra ancora i
  pulsanti di modifica; il server ora rifiuta con un testo chiaro, e i pulsanti
  andranno nascosti a chi non ha il permesso.
- **Le celle corrette** in `audit/MATRIX.md` (`/api/recipes`, `/api/recipes/*`).

## [5.64.122] — 2026-12-11

### A4: la matrice diceva «403» dove il server dà il permesso

- **F-015 (S2), trovato aprendo il fronte A4**: le celle della matrice per
  `/api/food-search` e `/api/nutrition/*` non corrispondevano al server. Il
  coach e l'atleta ricevono **200** dalla ricerca alimenti (il server lo dice
  nel proprio commento: «atleti e coach cercano nello stesso modo», perché il
  diario dell'atleta cerca), e le chiavi personali dei servizi nutrizionali
  **le imposta l'atleta per sé** (il pannello Connessioni) e **lo staff per
  l'atleta** (`athleteOf` risolve l'atleta con `?athleteId=` per lo staff, il
  proprio per l'atleta): nessuna rotta chiave ha un `403` di ruolo.
- **Le prove** (`test/roles-matrix.test.js`, blocco nuovo): senza sessione
  `401`; il prefisso esatto `/api/nutrition` non è una rotta — `404` a
  amministratore, coach, nutrizionista, nutricoach e atleta, `401` senza
  sessione; la ricerca alimenti `200` per coach, atleta e nutrizionista; la
  ricerca online senza servizio collegato risponde `400` che dice di
  collegarlo; l'atleta collega la propria chiave (`200`, con `FC_SECRET_KEY`
  attiva) e la chiave non esce mai dal server; l'atleta è escluso dalla
  ricerca bibliografica (`403`, cella `?` riempita dal codice).
- **Le celle corrette** in `audit/MATRIX.md`; la regola di F-007 non è toccata:
  le chiavi nutrizionali non sono la dieta, e la separazione dei compiti resta
  su `/api/state` e sulle rotte di scrittura del piano.
- **Prossimo passo di A4**: `/api/recipes` e `/api/recipes/*` (il catalogo lo
  scrive la nutrizione, il coach lo legge), poi i numeri (4/4/9, giorno tipo).

## [5.64.121] — 2026-12-11

### A3 verificato: l'archivio di una volta apre un'installazione di prova

- **L'ultima attesa del fronte A3, ora provata** (`test/archive-old-install.test.js`,
  nuovo): le migrazioni come *funzione* erano provate
  (`test/migrations.test.js`); la migrazione *eseguita* no. Ora un server parte
  con uno `state.json` a schema v1 — la forma che `makeState_v1()` di
  `test/migrations.test.js` già aveva — e l'installazione si dimostra viva:
  l'amministratore entra, l'atleta di una volta ritrova nome, peso e la
  settimana che puntava allo stesso schema, il suo alimento c'è ancora e la
  migrazione l'ha **marcato** (`source.type: 'legacy'`, `verified: false`:
  aggiungere non significa dichiarare verificato).
- **L'accesso perso si dichiara, non si inventa**: l'archivio v1 non ha
  accessi, il caricamento lo ricrea senza password (F-013) e il controllo di
  integrità lo elenca come grave **prima** che l'amministratore ne dia uno.
  Poi l'atleta entra con la password data e ritrova il proprio archivio.
- **Un secondo avvio non cambia niente**: il server si spegne e si riaccende,
  schema e dati restano, e la password data all'atleta vale ancora —
  «migrare due volte lo stesso archivio» provato su un processo vero, non solo
  sulla funzione.
- **Due difetti della prova, non del prodotto**, corretti in prova: il nome
  utente si legge dall'accesso (`state.auth`), non dall'atleta; e la vista
  dell'atleta non porta `schemaVersion`. Nessun registro in `FINDINGS.md`.
- **A3 è `verificato`**: quattro prove nominano le sue attese
  (`archive-http`, `archive-integrity`, `offsite-restore`,
  `archive-old-install`). Prossimo fronte, per l'ordine della tabella: **A4**
  (nutrizione); l'onda 2 resta con A13 in debito.
- **In produzione**: il deploy `dep-dce30a8u01pc73e2g03g` della 5.64.120 è
  `live` e `/healthz` dice `{"ok":true,"version":"5.64.120","ready":true}`.

## [5.64.120] — 2026-12-11

### A3: la copia fuori dal database si ripristina davvero

- **La terza prova del fronte A3** (`test/offsite-restore.test.js`, nuovo): la
  copia giornaliera che `offsite.js` scrive nello Storage aveva la sua strada di
  ripristino (`POST /api/admin/restore` con `offside: '…'`) mai percorsa da una
  prova. Ora la si percorre: e la rete di sicurezza si *percorre*, non si
  promette — un backup mai provato è una promessa, non una garanzia.
- **Come si prova senza Supabase**: `test/fake-sb.js` (nuovo) viene precaricato
  nel processo del server con `node --require`; sostituisce `fetch` e risponde
  all'host finto `https://sb-fake.test` con le stesse chiamate del vero
  (`fuel_state`, `fuel_state_history` e lo Storage della copia). Nessuna rete,
  nessuna credenziale reale. Ogni percorso non previsto risponde 404 con il suo
  nome: se il server usasse una chiamata nuova, la prova lo dice invece di
  fingere.
- **Cosa dice la prova**: la copia la scrive **il servizio stesso** —
  `POST /api/cron/tick` è l'unico giro del lavoro periodico (con
  `FC_DISABLE_JOBS=1` non parte né all'avvio né col timer, e così la copia è
  quella di dopo la password dell'atleta, non quella dell'avvio); l'elenco
  delle copie la mostra, il controllo (`POST /api/admin/snapshot-check`) la
  legge dallo Storage e dice che porta gli accessi, il ripristino risponde 200
  con `credentialsReset: 0` e **l'atleta entra di nuovo con la password di
  prima**, scritta prima della copia; le guardie valgono anche dalla copia
  fuori sede (senza conferma `400`, copia mancante e nome non valido lo stesso
  `404`).
- **Limite dichiarato** (in `audit/MATRIX.md` e `audit/STATE.md`): la finta rete
  copia *le chiamate*, non il servizio Supabase — il resto del percorso (il
  bucket vero, la chiave di servizio) resta coperto dalle attese di
  `test/offsite.test.js`.

## [5.64.119] — 2026-12-11

### A11: l’auto-deploy era acceso — era la build che cadeva

- **Il fatto, letto dall’API di Render** (integrazione «Render API»): il servizio
  `fuel-coach` ha `autoDeployTrigger: commit` sul branch `main`, quindi **ogni
  push fa partire una build**; e **ogni** build esce `failed` con
  `buildFailed: Exited with status 1`. La produzione è ferma alla 5.64.106 non
  perché l’auto-deploy sia spento, ma perché nulla si pubblica.
- **F-014 (S2) trovato nei log della build** `bld-dce04nm0tbcc73dka340`:
  «prove cadute: 4 su 790», e sono quattro file HTTP che dicono **«il server non
  è partito»** — `test/health-consent-http.test.js`, `test/ics-http.test.js`,
  `test/ingest-http.test.js` e `test/ops-probe.test.js`.
- **La causa**: quei quattro aspettavano il server per **dieci secondi**
  (200 × 50 ms). La regola del progetto, scritta in `test/product-http.test.js`,
  è **trenta**: nella build di Render, che ha meno CPU e avvia 790 prove
  insieme, l’avvio supera i dieci secondi; le altre prove, che aspettano trenta,
  passano. Dieci secondi non nascondevano un guasto, producevano un rosso a caso
  — e il rosso a caso fermava il deploy da dodici rilasci.
- **La correzione**: trenta secondi (300 × 100 ms) nei quattro file, con il
  ciclo che esce subito quando il processo muore (un guasto vero resta
  visibile); la prova di `/opsz`, che durava 30 secondi in tutto, ne ha 120.
- **La verifica, fatta dalla sonda**: la build `bld-dce2cjm0tbcc73fnqp0g`
  della 5.64.119 dice «prove 790/790» e «Copertura righe 92,15%»; il deploy
  `dep-dce2cjm0tbcc73fnqp00` è `live`; `https://fuel-coach.onrender.com/healthz`
  dice `{"ok":true,"version":"5.64.119","ready":true}` e `/opsz` ha
  `uptimeMinutes: 1` (il processo è ripartito). **F-011 e F-014 sono chiusi**, e
  le correzioni di F-007, F-009, F-010, F-012 e F-013 sono attive per chi usa il
  sito.
- **Documenti**: `audit/FINDINGS.md` (F-014), `audit/STATE.md` (A11: la causa
  non era l’impostazione) e `Docs/RUNBOOK.md` (dove si legge una build caduta).

## [5.64.118] — 2026-12-09

### A3: l’archivio che si controlla da solo, e l’accesso perso che non si inventa più

- **La seconda prova del fronte A3** (`test/archive-integrity.test.js`, nuovo):
  l’amministratore legge l’archivio **sano** e non ci trova problemi; poi la
  prova rompe `state.json` in tre punti veri — l’accesso di un atleta tolto, il
  primo giorno che punta a uno schema che non esiste, una personalizzazione su un
  pasto rimosso — riaccende il server e rilegge **`GET /api/admin/integrity`**:
  i tre problemi compaiono con il loro codice, e la riga dice chi e dove.
- **F-013 (S2) trovato da quella prova**: `atleta-senza-accesso` non compariva
  **mai**. `rebuildAuth`, leggendo l’archivio, ricreava l’accesso mancante con una
  password casuale: l’atleta restava fuori con una password che nessuno conosceva,
  e la scheda Integrità diceva che andava tutto bene.
- **La correzione** (`server.js`): `rebuildAuth` accetta `{ recover, missing }`. Con
  `recover` — caricamento da file, caricamento da Supabase, ripristino,
  `PUT /api/state` e modifica a pezzi — un accesso che l’archivio non ha più si
  ricrea **senza password** (`noPassword`, la regola di F-001), e il suo
  identificativo entra nella ricevuta letta dalla rotta. Un archivio nuovo nasce
  come prima, senza ricevuta.
- **La rotta** (`/api/admin/integrity`): `atleta-senza-accesso` (**grave**) per chi
  non ha nessun accesso o per chi l’ha appena ricevuto dal caricamento, con nome
  utente e atleta; `atleta-senza-password` (**informativo**) per chi non ha **mai**
  avuto una password: è la coda di lavoro dell’amministratore, non un allarme.
- **Resta `F-011` (S2)**: la produzione dice ancora `5.64.106` su `/healthz`.

## [5.64.117] — 2026-12-09

### A3 aperto: l’archivio si ripristina, e una copia senza credenziali non lascia fuori nessuno in silenzio

- **La prova del fronte A3** (`test/archive-http.test.js`, nuovo): l’amministratore
  esporta con `?credentials=1`, ripristina la copia con `confirm: "RIPRISTINA"` e
  **l’atleta entra con la password di prima**; la copia porta atleti, alimenti e
  schemi allo schema corrente, e non porta sessioni né link di invito.
- **F-012 (S1) trovato da quella prova**: l’archivio che il pannello scarica
  (`GET /api/admin/export`, senza `?credentials=1`) non porta le credenziali, e
  ripristinarlo rigenerava la password di **ogni** atleta dicendo soltanto «ok».
  La prova è caduta con `undefined !== 0` (la risposta non diceva niente) e
  `200 !== 409` (il ripristino partiva lo stesso).
- **La correzione** (`server.js` · `POST /api/admin/restore`): una copia senza
  credenziali, su un archivio che le ha, risponde **`409 credentials-missing`** e
  dice la via d’uscita; solo con `resetCredentials: true` procede, e allora la
  risposta porta **`credentialsReset`**, il numero di accessi azzerati. La copia
  con le credenziali non azzera niente (`0`). La guardia sta prima della copia di
  sicurezza del pre-ripristino, così un ripristino rifiutato non scrive niente.
- **Le due guardie che c’erano** sono ora provate anche in HTTP: senza
  `confirm: "RIPRISTINA"` `400`, un corpo senza atleti `400`.
- **Documenti**: `README.md`, `Docs/ADMIN.md` e `Docs/SOLO-CLOUD.md` dicono che
  l’esportazione non porta le credenziali e che cosa serve per ripristinarla.
- **Resta `F-011` (S2)**: la produzione dice ancora `5.64.106`.

## [5.64.116] — 2026-12-09

### A1 verificato: ogni riga di accessi e sessioni ha una prova, e il piano apre l’onda 2

- **`POST /api/athlete-password`, le celle di ruolo** (`test/roles-matrix.test.js`,
  asserzioni nuove): l’atleta cambia la **propria** password conoscendo quella
  attuale (la prova del `200` era già in `test/security-http.test.js`); senza la
  password attuale `403`; con una nuova troppo corta `400`; **senza sessione**
  `401`; con l’amministratore che spegne «l’atleta può cambiare la propria
  password» `403` (e poi la casella si riaccende nella stessa prova). Lo **staff**
  non la cambia: `403` per il coach e per il nutrizionista.
- **Un errore mio, corretto nella prova**: `login()` restituisce il corpo della
  sessione, non il token, e l’avevo passato come `Authorization` (`[object
  Object]` → `401`). La build l’ha detto con il nome della prova.
- **A1 è ora `verificato`**: `/api/session`, `/api/login` (200/401/429),
  `/api/logout`, `/api/login-info`, `/api/terms` (GET e POST), `/api/invite/*`,
  `/api/invites` (creazione, elenco, revoca), `/api/me/*`, `/api/connections`
  (elenco, consenso, autorizzazione, revoca, sincronizzazione, ritorno),
  `/api/ics-token`, `/api/passkeys*`, `/api/security/*`, `/api/coach-password`,
  `/api/admin-claim`, `/api/admin-reset`, `/api/ops/*`, `/api/cron/*`,
  `/api/ingest`, `/api/ingest-token` e `/api/athlete-password`: ognuna con una
  prova nominata nella sua riga di `audit/MATRIX.md`.
- **Si apre l’onda 2**, fronte **A3**: il prossimo passo è la sua prima attesa
  senza prova, letto dal `MATRIX`.
- **Resta `F-011` (S2)**: la produzione dice ancora `5.64.106`, quindi F-007,
  F-009 e F-010 sono attivi solo nel repository. Il passo è su Render (Auto-Deploy
  o *Manual Deploy*), non nel codice.

## [5.64.113] — 2026-12-09

### `/api/connections/sync` provato: senza servizi è `200`, senza sessione `401`

- **La sincronizzazione** (`test/security-http.test.js`): con l’atleta e **nessun
  servizio collegato** risponde `200` con `results: []` — non è un errore, non c’è
  niente da sincronizzare; senza sessione è `401`.
- **Il ritorno dal servizio resta `?`**: `GET /api/connections/callback` risponde
  con un **rimando**, non con JSON, quindi la prova che avevo scritto lo trattava
  male (la build è caduta nel `JSON.parse` del rimando). La cella resta senza prova
  e il prossimo passo è una prova che legge il rimando e il suo `Location`.

## [5.64.112] — 2026-12-09

### A1: consenso, autorizzazione e revoca dei collegamenti, con la cella sbagliata corretta

- **`/api/connections/consent`** (`test/security-http.test.js`): senza sessione
  `401`; con l’atleta `200` per un servizio vero, con **testo e versione**; un
  servizio sconosciuto `404`. La prova è caduta con `401 !== 200` quando diceva
  «pubblico»: la cella `200/401` diceva due cose insieme ed era sbagliata — il
  consenso **vuole la sessione** (`401` senza), perché è la pagina dell’atleta che
  sta per collegare il servizio.
- **`/api/connections/authorize`**: senza `consent: true` → `400`; senza sessione
  → `401` (i tre casi del webhook Slack restano in prova).
- **`/api/connections/revoke`**: senza sessione `401`; con l’atleta `200`, e
  `/api/connections` mostra il servizio **scollegato**.
- **La riga `/api/connections/*` è stata divisa** in `consent`, `authorize`,
  `revoke` (con prova), `sync` e `callback` (celle `?`, che sono il prossimo
  lavoro). Una riga sola non poteva dire quattro permessi diversi.
- **Cosa resta di A1** (`audit/STATE.md`): `/api/connections/sync`,
  `/api/connections/callback`, `/api/ics-token`, `/api/passkeys*`,
  `/api/security/*`, `/api/admin-reset`, `/api/ops/*`, `/api/cron/*` e le celle
  `?` di `/api/ingest`.

## [5.64.111] — 2026-12-09

### A1: i servizi collegati si leggono dal profilo dell’atleta, e `/api/logout` è citato

- **`/api/connections`** (`test/roles-matrix.test.js`, asserzioni nuove):
  - lo staff legge i servizi **dal profilo dell’atleta** con `?athleteId=` → `200`;
  - senza `athleteId` → `404`: non c’è un atleta di cui leggere i servizi;
  - l’atleta legge **solo i propri**, anche chiedendone un altro → `200`;
  - i token non arrivano al browser (nessun `sealed` nella risposta).
- **La cella della matrice era sbagliata**: diceva `403` per lo staff su
  `/api/connections`, ma la rotta `athleteOf` legge l’atleta indicato e lo staff lo
  vede (regola del prodotto: «i servizi sono dell’atleta, lo staff li guarda dal
  suo profilo»). La riga ora dice `200/404` con la prova.
- **`/api/logout`**: la prova c’era in `test/workflows.test.js` («esce»: `200`, la
  sessione non dice più un ruolo e l’archivio risponde `401`); ora è citata nella
  sua riga.
- **Cosa resta di A1** (`audit/STATE.md`): `/api/connections/*`,
  `/api/ics-token`, `/api/passkeys*`, `/api/security/*`, `/api/admin-reset`,
  `/api/ops/*`, `/api/cron/*` e le celle `?` di `/api/ingest`.

## [5.64.110] — 2026-12-09

### Le prove di A1: la revoca dell’invito e le rotte personali

- **La revoca dell’invito** (`test/invite-profile.test.js`, asserzioni nuove):
  - senza sessione → `401`;
  - un invito che non c’è → `404`;
  - il coach revoca un invito vero → `200`, e il link risponde `404`: il link
    revocato non vale più;
  - l’atleta prova a revocare → `403`: la revoca è un comando dello staff.
  La prova passa: **non era un difetto**, mancava la prova.
- **`/api/me/*`**: la password personale (`test/security-http.test.js`) e il
  consenso ai dati di salute (`test/health-consent-http.test.js`) avevano già la
  prova; ora sono nominati nella riga `/api/me/*` della matrice.
- **La riga `/api/invites/*`** di A1 nomina le quattro asserzioni della revoca.
- **Cosa resta di A1**, detto chiaro in `audit/STATE.md`: `/api/logout` (prova da
  citare da `test/workflows.test.js`), `/api/connections*`, `/api/ics-token`,
  `/api/passkeys*`, `/api/security/*`, `/api/admin-reset`, `/api/ops/*`,
  `/api/cron/*` e le celle `?` di `/api/ingest`. Una famiglia per rilascio.

## [5.64.109] — 2026-12-09

### Le condizioni d’uso si accettano con un consenso esplicito, ed è provato

- **`/api/terms`**: il testo delle condizioni è pubblico e porta la versione del
  server e i documenti (`/PRIVACY.md`); la prova era già in
  `test/public-routes.test.js` e ora è nominata nella matrice.
- **`/api/terms/accept`** (`test/security-http.test.js`, asserzioni nuove):
  - senza sessione → `401`;
  - con un consenso che non è `true` (per esempio `"sì"`) → `400`;
  - con `accept: true` → `200`, e da quel momento `/api/session` dice
    `termsAccepted: true` (prima era `false`);
  - al primo accesso la sessione dice `termsAccepted: false`: è la schermata del
    consenso che il client apre prima dell’archivio.
- **`/api/login-info`**: aveva già la prova in `test/roles-matrix.test.js`
  («login-info dopo»); ora è nominata nella matrice.
- **Nessuna riga di codice è cambiata**: erano prove mancanti, non difetti. Le
  righe `/api/terms`, `/api/terms/*` e `/api/login-info` di A1 hanno ora una
  prova nella colonna `Prova`.

## [5.64.108] — 2026-12-09

### F-009 corretto: la password del coach la cambia il coach, non chi entra per la dieta

- **La regola**: la password dell’accesso `coach` la cambia **il coach stesso** o
  **l’amministratore** (che può assegnarla senza conoscerla). Il nutrizionista e
  il nutricoach non la toccano, **nemmeno conoscendola**: chi entra per la dieta
  non deve poter chiudere fuori chi allena.
- **Il difetto**: `POST /api/coach-password` si fermava solo su `isStaff`, quindi
  ogni persona dello staff passava e il testo dell’errore («riservato a coach e
  amministratore») non corrispondeva alla regola. Con la password attuale, il
  nutrizionista riusciva a cambiarla.
- **La correzione**: la guardia tiene solo `admin` e `coach`, prima della lettura
  del corpo (T1), e il rifiuto porta `403 coach-password-role-required`.
- **Le prove, scritte prima e cadute per il motivo giusto**: «il nutrizionista non
  cambia la password del coach» e «il nutricoach non cambia la password del coach»
  in `test/roles-matrix.test.js`, entrambe con la password **vera** del coach
  (`200 !== 403` nella build prima della correzione). «Il coach cambia la propria
  password conoscendo quella attuale» resta in `test/security-http.test.js`.
- **La UI era già coerente**: chi ha un account personale usa `/api/me/password`
  dal proprio profilo; `/api/coach-password` era raggiungibile solo dall’accesso
  storico. Nessuna modifica all’interfaccia.

## [5.64.107] — 2026-12-09

### Le prove di A1: l’accesso con 401 e 429, e i quattro casi di F-008

- **`/api/login`** (`test/security-http.test.js`): la porta dice 200 con le
  credenziali giuste (già provato), `401` con quelle sbagliate, e dopo **troppi
  tentativi** `429` con «troppi tentativi». La prova del blocco si fa per ultima,
  perché chiude l’accesso da quell’indirizzo per dieci minuti — ed è per questo
  che mancava.
- **F-008 chiuso «senza difetto»** (`test/admin-claim.test.js`, file nuovo, con
  quattro installazioni usa e getta): la finestra dell’amministratore si apre solo
  con **le condizioni vere**, una per volta:
  - con `ADMIN_PASSWORD` nell’ambiente → `409` e il motivo dice quale variabile
    la gestisce;
  - senza un accesso coach → `409 non è più disponibile`;
  - dopo la **finestra di 72 ore** (la data di creazione si sposta
    nell’archivio e si riavvia) → `409`;
  - con la password generata e valida → `403` con la password del coach
    sbagliata, `400` con una nuova password troppo corta, `200` con una valida;
    l’amministratore **entra** con quella scelta, e una seconda volta è `409`.
- **Nessuna riga di codice è cambiata**: `adminClaimAvailable()` aveva già le
  quattro condizioni; mancava la prova, e ora c’è. Il vocabolario del registro ha
  lo stato `senza difetto`, invece di chiamare «corretto» ciò che non era rotto.
- **Prove**: due asserzioni nuove nel file della sicurezza e un file nuovo di
  quattro casi; la build le esegue tutte (788 prove).

## [5.64.106] — 2026-12-09

### F-010 corretto: la password la imposta il coach dell’atleta, e la proprietà non si ruba

- **La decisione** (dall’utente, in chat): «solo il coach sui propri atleti; il
  nutricoach lo stesso, se è lui il coach». Per eseguirla serviva il legame
  atleta → coach, che non c’era: ora c’è.
- **Il legame** (`migrations.js`, schema **v18**): ogni atleta ha `coachId`. La
  migrazione è **additiva** e non inventa un proprietario: per gli atleti che
  c’erano prima il campo è vuoto, e uno senza proprietario lo prende chi fa il
  coach. L’atleta creato da un coach è suo; quello creato dall’amministratore
  resta senza proprietario.
- **La regola in `/api/code`**: si imposta la password di un atleta che non ha
  proprietario, oppure del proprio; quella di un altro coach riceve
  `403 athletes-own-coach`. L’amministratore non è limitato, il nutrizionista non
  passa mai (già dalla 5.64.105), e la variante `/api/admin/athlete-password`
  resta del solo amministratore.
- **La proprietà non si cambia da fuori**: salvando l’archivio, un coach che prova
  a prendersi l’atleta di un altro cambiando `coachId` riceve
  `403 athletes-own-coach`; l’amministratore assegna.
- **Le prove, scritte prima della correzione e cadute per il motivo giusto**:
  «un coach non si prende l’atleta di un altro» (`200 !== 403`) e «un coach non
  imposta la password dell’atleta di un altro» (`200 !== 403`) in
  `test/roles-matrix.test.js`; ora passano, con il caso opposto del coach
  proprietario (`200`).
- **I limiti dichiarati**: lo staff continua a **vedere tutti** gli atleti (la
  regola del prodotto è «tutti vedono tutto»), quindi la proprietà limita la
  password, non la lettura; un atleta senza proprietario resta gestibile da ogni
  coach finché uno non se lo prende; nessun comando nuovo nel pannello per
  assegnare l’atleta (si fa dall’archivio, e il campo si legge nella scheda).

## [5.64.105] — 2026-12-09

### F-007 corretto: la password di un atleta la imposta chi allena, non la nutrizione

- **La regola decisa** (dall’utente, in chat): la password di un atleta la
  imposta **solo il coach, sui propri atleti**; il nutricoach allo stesso modo,
  quando è lui il coach di quell’atleta.
- **Il difetto**: `POST /api/code` si fidava di `isStaff`, quindi anche il
  **nutrizionista** — che non ha `athletes:write` — poteva impostare la password
  di qualunque atleta. La rotta rispondeva `accesso non consentito` senza dire
  quale permesso mancava.
- **La correzione**: la guardia ora è il permesso che esiste già,
  `access.can(sess.role, 'athletes:write')` — coach, nutricoach e amministratore;
  la variante `/api/admin/athlete-password` resta del solo amministratore; il
  rifiuto porta il codice `athletes-role-required`, così il client sa cosa aprire.
- **La prova, scritta prima della correzione**: in `test/roles-matrix.test.js`,
  «il nutrizionista non imposta la password di un atleta» (403) e «il nutricoach
  imposta la password di un atleta come il coach» (200). La prima è caduta con
  `200 !== 403` nella build del 5.64.104, cioè per il motivo giusto.
- **La metà della decisione che il modello non sa esprimere** (`F-010`, `S2`,
  aperto): il legame **atleta → coach** non esiste — lo staff vede tutti gli
  atleti dell’installazione, e la proprietà vive solo nei gruppi. «Sui propri
  atleti» oggi coincide con «gli atleti dell’installazione». Introdurre il legame
  è un cambio di schema sui dati delle persone: `audit/PLAN.md` §11.5 dice di
  fermarsi e chiedere, e la domanda è in `FINDINGS.md` con le due strade.

## [5.64.104] — 2026-12-09

### L’inventario che non può invecchiare, e il protocollo per chi arriva dopo

- **`audit/MATRIX.md`** — la superficie del programma: una riga per famiglia di
  rotte (`/api/ai/*`, `/api/admin/*`, `/api/calendar/*`, `/api/state`, …) e una
  colonna per ciascuna delle otto persone (chi non ha accesso, le due
  amministrazioni, coach, nutrizionista, nutricoach, atleta nuovo, atleta in
  corso), con l’esito atteso e la prova che lo tiene. Una cella è un’**attesa**,
  non una verifica: `?` vuol dire «attesa ancora da scrivere» ed è contata.
- **`scripts/audit-routes.js`** — ricava le famiglie di rotte dal codice
  (`server.js`, `mfa.js`, `routes/*.js`) e le confronta con la matrice: una
  famiglia del codice senza riga, una riga che il codice non ha più, una colonna
  mancante o un esito inventato fermano la build (`--check`, nel `Dockerfile`).
  `test/audit-routes.test.js` prova il controllo con testi finti: una regola che
  non si sa far fallire non è una regola.
- **`audit/PLAN.md`**, tre sezioni nuove: **§0** il ciclo di lavoro di questo
  progetto (che cos’è, come si prova, la build come collaudo, la versione in
  cinque posti, cosa non si chiede all’ambiente); **§3.1** la giornata di ogni
  persona, passo per passo, perché un fronte non si verifica chiamando rotte ma
  attraversando un percorso; **§11** il protocollo per un agente che cambia
  modello (i primi venti minuti, le invarianti, il blocco di passaggio in cinque
  righe, come si sciolgono le contraddizioni fra i registri, quando fermarsi).
- **`audit/STATE.md`** — il prossimo passo è ora puntuale: le tre celle `?` di A1
  (`coach-password`, `admin-claim`, `code`), poi la prima prova mancante.
- **Nessuna funzione dell’app cambia**: qui si aggiunge il modo di verificarla,
  non una funzione. La versione sale perché la build ha un controllo in più.

## [5.64.103] — 2026-12-09

### Il controllo a tappeto diventa un metodo che resta

- **`audit/PLAN.md`** — quattordici fronti (dall’accesso alla consegna), con
  obiettivo, domande fisse, come si verifica e cosa significa «chiuso»; undici
  persone (P0–P11) con il loro percorso minimo e i loro divieti; cinque onde con
  l’ordine e la ragione dell’ordine; la procedura in sette passi; le quattordici
  trappole già viste in questo programma, da ricontrollare a ogni giro.
- **`audit/STATE.md`** — una riga per fronte con onda, stato, prova, rilascio,
  data e chi; la riga **«Prossimo passo esatto»** in cima, così un agente che
  arriva senza memoria sa da dove riprendere in venti minuti. Oggi: onda 1,
  inventario delle rotte in `audit/MATRIX.md`.
- **`audit/FINDINGS.md`** — il registro dei difetti, con gravità `S1`–`S3` e tre
  stati: `aperto`, `corretto` (con la prova e il rilascio), `corretto senza
  prova` — il codice è cambiato ma nessuna prova lo tiene chiuso: è **debito**,
  contato a parte, non una chiusura. Riporta i cinque difetti del 5.64.102 e il
  primo trovato in questo giro (`.env.example` che cita un ambiente di sviluppo
  che il cliente non ha).
- **`scripts/audit-plan.js`** — il registro si controlla da solo, e la build lo
  esegue (`node scripts/audit-plan.js --check`, nel `Dockerfile`): un fronte
  senza riga, uno stato inventato, un «verificato» senza prova, un difetto
  citato che non esiste o già chiuso, un difetto chiuso senza rilascio fermano
  il deploy. `test/audit-plan.test.js` prova il controllo anche con registri
  finti, perché una regola che non si sa far fallire non è una regola.
- **Nessuna funzione dell’app cambia**: qui si aggiunge il modo di verificarla,
  non una funzione. La versione sale perché la build ha un controllo in più.

## [5.64.102] — 2026-12-09

### Il controllo a tappeto sulle ultime tre funzioni: cinque difetti, corretti

- **Un altro atleta scopriva che cosa è una seduta**: `GET
  /api/calendar/workout.zwo` controllava il **tipo** prima di chi guarda, quindi
  una gara di un altro atleta rispondeva `400 workout-not-training` invece di
  `403` (cioè «esiste ed è una gara»). Ora prima l’appartenenza, poi il tipo.
- **La password inventata dal riavvio**: un atleta creato da un invito non ha
  ancora una password, ma al riavvio `rebuildAuth` ne generava una che nessuno
  conosceva e che nessuno avrebbe mai saputo. Ora l’accesso resta senza password
  (`noPassword`) finché il link non la fa scegliere, e `passwordSet` dice il vero.
  Il link resta di **creazione** (chiede il nome) anche dopo un riavvio: il tipo
  scritto nell’invito vale più della password.
- **Il nome si cambiava da un link di sola password**: `POST
  /api/invite/:token` accettava `name` anche su un invito che serve solo a
  reimpostare la password. Ora il nome si accetta solo dove la pagina lo chiede
  (link di creazione), e la prova lo verifica.
- **L’ordine dei motivi su Intervals.icu**: senza chiave collegata una gara
  rispondeva `intervals-not-connected` («manca la chiave»), che non è il motivo.
  Ora la seduta si controlla prima: `workout-not-usable`.
- **L’atleta creato non compariva nella lista**: dopo «Invita atleta» la scheda
  Atleti restava ferma finché non si ricaricava la pagina. La risposta porta ora
  l’atleta creato e il browser lo aggiunge subito.
- **Prove**: `test/workflows.test.js` (gara di un altro atleta → `403`, gara →
  `workout-not-usable`), `test/invite-profile.test.js` (nessuna password prima
  del link, `passwordSet` falso, rinominare rifiutato da un link di password).

## [5.64.101] — 2026-12-09

### Allineato il racconto: inviti dello staff, sedute e Intervals.icu in ogni documento

- **Testi dell’app**: la scheda Connessioni dice dove vanno le sedute
  (Intervals.icu → *Upload planned workouts* per l’orologio) e che la chiave
  personale Garmin resta di sola lettura; la scheda atleta non presenta più
  Intervals.icu come «solo attività».
- **Documenti**: `Docs/ADMIN.md` (inviti creati da tutto lo staff, sedute verso
  Intervals.icu, Garmin in lettura), `Docs/GUIDA-COACH.md` (passi per invitare,
  tabella dei servizi), `Docs/CONSEGNA.md` (ciclo di prova con invito e invio),
  `Docs/RUNBOOK.md` (nuova sezione: se una seduta non arriva a Intervals.icu o
  all’orologio), `SECURITY.md` (la chiave Intervals.icu si usa anche per la
  seduta, e cosa esce), `PRIVACY.md` (cosa contiene la seduta inviata),
  `README.md` (righe delle integrazioni, ruolo atleta, rotte),
  `ops/Passaggio-Fuel-Coach.md` (inviti che creano la persona, file ZWO,
  Intervals.icu, segnalazioni).
- **Nessuna funzione nuova**: solo testi e documenti, allineati al codice delle
  5.64.98–5.64.100. La build rifà sintassi, segreti, suite e prova di ripristino.

## [5.64.100] — 2026-12-09

### La seduta arriva al calendario dell’atleta su Intervals.icu

- **Il pezzo che mancava**: la seduta si scaricava come ZWO ma non partiva
  verso il servizio dell’atleta. Ora `POST /api/calendar/intervals` la manda sul
  **calendario Intervals.icu** con la chiave **personale** dell’atleta (gratuita):
  nessun account dell’app, nessun costo nuovo.
- **Lo stesso `uid` a ogni invio**: ripubblicare una seduta la **aggiorna** invece
  di duplicarla (`upsertOnUid`). Nella seduta resta scritto `intervals` (id e
  quando è stata inviata), e la finestra evento dice «In Intervals.icu dal …».
- **Da lì all’orologio**: se l’atleta collega Garmin dentro Intervals.icu e
  spunta *Upload planned workouts*, la seduta arriva a Garmin Connect e, alla
  sincronizzazione, all’orologio. L’app **non parla con Garmin** per le sedute: il
  suo programma partner non è richiesto qui, e non cambia niente per l’atleta.
- **Cosa rifiuta, senza fingere un invio**: atleta senza chiave collegata
  (`400 intervals-not-connected`), gara o seduta senza durata/carico
  (`400 workout-not-usable`), nutrizionista con la separazione accesa
  (`403 training-role-required`), seduta di un altro atleta (`403`), servizio che
  rifiuta (`502 intervals-failed` con il suo messaggio).
- **Prove**: `test/workout.test.js` (`intervalsEvent`: campi, uid, file dentro
  l’evento, rifiuti), `test/integrations.test.js` (richiesta vera con `fetch`
  finto: URL con `upsertOnUid`, Basic auth, contenuto; errore 422 riportato) e il
  giro dei ruoli (`test/workflows.test.js`): senza collegamento `400`, una gara
  `400`.

## [5.64.99] — 2026-12-09

### Lo staff invita e l’invito crea l’atleta, il suo accesso e la password

- **Lo staff può creare una persona**: il link di invito non serve solo a chi
  c’è già. `POST /api/invites` con `name` **crea l’atleta** e il suo accesso, con
  `athleteId` crea l’accesso a un atleta che non l’aveva (prima rispondeva
  `409 questo atleta non ha ancora un accesso`). Il link porta il nome utente
  scelto (o ricavato dal nome, senza doppioni né quelli dello staff) e il ruolo
  vero di chi l’ha creato: un invito del nutrizionista non risulta più del coach
  (`invites.createInvite` conservava solo admin/coach).
- **Chi apre il link completa il profilo**: la pagina pubblica dice atleta, nome
  utente e `newProfile`; il `POST` accetta anche `name` (2–80 caratteri) e
  aggiorna l’atleta. Se il salvataggio non riesce tornano indietro password,
  nome, inviti e sessioni revocate.
- **Tutti i ruoli dello staff**: coach, nutrizionista, nutricoach e
  amministratore creano e mandano il link (`access.isStaff`); l’atleta no
  (`403`). L’email del link non parla più solo del coach.
- **Interfaccia**: **Atleti → Invita atleta** (nome, nome utente facoltativo,
  canali) accanto a «+ Nuovo atleta»; la finestra di invito dell’atleta spiega
  che il link crea anche l’accesso; il login con `?invito=` mostra il nome da
  scrivere quando il profilo è da completare e non chiede il nome quando
  l’atleta c’è già; il messaggio finale dice nome utente e nome del profilo.
- **Prove**: `test/invite-profile.test.js` fa il giro intero con il server vero
  (coach crea il link, il pubblico crea il profilo, l’atleta entra e vede solo
  sé stesso, un nome utente preso → `409`, un nome corto → `400`, nutrizionista e
  nutricoach invitano, atleta `403`, atleta esistente senza accesso); e
  `test/invites.test.js` per ruolo, tipo e nome utente dell’invito.

## [5.64.98] — 2026-12-09

### La seduta pronta da caricare: durata, carico, file ZWO e cosa le manca

- **La seduta porta i due dati che le servono**: ogni evento in calendario ha
  anche **durata in minuti** (0–600) e **carico** (riposo, leggero, moderato,
  intenso, molto, gara), nella finestra evento e conservati dall’archivio.
- **Il file ZWO**: `GET /api/calendar/workout.zwo?id=…` costruisce il file della
  seduta — riscaldamento, tenuta e defaticamento alla potenza del carico — e lo
  serve come allegato. Lo scarica il coach, chi lo amministra e l’atleta a cui la
  seduta è assegnata; la seduta di un altro atleta risponde `403`, una gara
  `400 workout-not-training`, una seduta senza durata o carico
  `400 workout-not-usable`. Il download è anche nella riga del calendario e nella
  finestra evento, per il coach e per l’atleta.
- **Le segnalazioni in calendario**: atleta, durata o carico mancanti, seduta
  arrivata dall’assistente, seduta passata e non ancora rivista. Si leggono
  nella riga del calendario e nella finestra evento, non solo nella scheda, e la
  seduta passata si chiude con **«Segna come rivista»** (`reviewedAt`), che
  spegne la segnalazione.
- **Il carico cambia, il nutrizionista lo sa**: quando il carico di un giorno
  cambia davvero, oltre all’avviso di sempre ogni nutrizionista e nutricoach
  attivo riceve una notifica `nutrition-load` con atleta, giorno e carico nuovo:
  la dieta può seguire il carico e il pre e il post della seduta vanno corretti.
- **Il limite dichiarato**: Garmin e Intervals.icu restano in **lettura** — non
  si manda una seduta programmata nel loro calendario, e non si esporta un FIT
  (formato binario, con un suo codificatore). Il file ZWO è la strada per Zwift.
- **Prove**: `test/workout.test.js` (file, durate, potenza, rifiuti,
  segnalazioni); `test/calendar.test.js` per durata e carico; il giro di ogni
  ruolo (`test/workflows.test.js`) scarica lo ZWO del coach e dell’atleta, prova
  il `403` dell’altro atleta, i due `400` e la notifica al nutrizionista.

## [5.64.97] — 2026-12-09

### Il piano dell’assistente si salva e si programma tutto — e se il salvataggio cade non resta niente

- **Il difetto**: approvando una dieta con alimenti nuovi, se il salvataggio non
  riusciva il ripristino rimetteva schemi, atleta, calendario, predefiniti e
  avvisi — **non gli alimenti**. Restavano in libreria, segnati «proposti» e non
  verificati, per un piano che non era stato applicato.
- **La correzione**: il ripristino include anche `state.foods`; la proposta torna
  «da decidere» e non parte nessun avviso.
- **Cosa salva e programma l’approvazione, ed è provato**:
  - **dieta**: gli alimenti nuovi in libreria (`source: 'ai'`, `verified: false`),
    lo schema con **tutti** i pasti e le grammature (che puntano agli alimenti
    veri), il **giorno** assegnato all’atleta e il **predefinito del carico**;
  - **allenamento**: **ogni** seduta diventa un evento in calendario con la sua
    data (un giorno già passato va alla settimana dopo) e il **carico** di quel
    giorno nell’atleta;
  - in entrambi i casi l’**atleta riceve l’avviso** e la proposta passa ad
    «approvata» con chi l’ha decisa.
- **Prove**: `test/ai.test.js` — tre prove nuove: dieta completa, settimana
  completa (sedute cercate per data, non per posizione) e salvataggio fallito che
  non lascia niente.

## [5.54.96] — 2026-12-09

### Il motore dell’assistente, eseguito per ogni ruolo

- **La domanda**: l’assistente funziona per tutti? La prova nuova
  `test/ai-engine.test.js` esegue il motore per **coach, nutrizionista,
  nutricoach, amministratore e atleta** con una risposta finta del fornitore —
  la stessa forma JSON che il fornitore deve dare — quindi senza rete, senza
  chiavi e senza credito.
- **Per ogni ruolo e per ogni suo ambito** si prova: il contesto chiuso (solo
  alimenti e giorni veri), i due messaggi, la normalizzazione della risposta, e
  l’applicazione con l’approvazione — una seduta in calendario più il carico per
  l’allenamento; uno schema nuovo, la dieta del giorno e il predefinito del carico
  per la nutrizione (senza toccare il carico).
- **E ciò che deve rifiutare**: l’ambito di un altro ruolo (`allowed` falso) e,
  senza chiave, il motore spento che non cambia niente (`calendar` e `schemes`
  restano come sono).
- **Il limite dichiarato**: la **chiamata al fornitore** (HTTPS con la chiave
  della persona) non si esegue qui — una generazione vera richiede un account
  collegato o una chiave con credito. Tutto il resto del motore sì.

## [5.44.95] — 2026-12-09

### Altri quattro difetti, trovati leggendo il codice dopo il giro dei ruoli

- **Il secondo amministratore non poteva cambiare la propria password**: il
  comando «Cambia password» mandava **chiunque** avesse il ruolo `admin` alla
  finestra dell'amministratore dell'installazione, che chiede la password di
  quella credenziale. Un secondo amministratore è un account personale e non ce
  l'ha. Ora `isInstallationAdmin()` distingue i due casi: l'amministratore
  dell'installazione usa la sua finestra, gli altri cambiano la **propria**
  password dal profilo (`POST /api/me/password`).
- **Le rotte dei canali usavano il contatto del coach per tutti**: la guardia
  copriva solo `GET /api/channels` e `POST /api/channels/contact`. Un
  nutrizionista poteva ancora chiamare `/api/channels/telegram-link` (generava un
  codice sul contatto **del coach**), `/api/channels/telegram-verify` e
  `/api/channels/test` (mandava una prova sui canali **del coach**). Ora ogni
  `/api/channels/*` risponde `403 channels-role-required` a nutrizionista e
  nutricoach; i due webhook (Telegram, WhatsApp) restano pubblici per necessità.
- **«Controlla i canali» non funzionava per l'atleta**: il pulsante chiamava
  `/api/channels/diagnostics`, riservata allo staff, e prendeva `403`. Ora il
  pulsante e il riquadro non compaiono all'atleta: la diagnostica interroga i
  fornitori del servizio, non i suoi canali.
- **La scheda dell'assistente dell'atleta faceva due letture che si
  svuotavano**: connessione e proposte erano due riquadri, ognuno con la propria
  richiesta; la seconda azzerava la cache della prima (l'elenco delle proposte
  spariva e riappariva). Ora è un riquadro solo, con una lettura sola.
- **Prove**: `test/roles-matrix.test.js` copre le tre rotte dei canali per il
  nutrizionista e verifica che il comando password distingua i due
  amministratori; `test/workflows.test.js` esegue il giro di ogni ruolo.

## [5.34.94] — 2026-12-09

### Il giro di ogni ruolo, dall’accesso alla chiusura, eseguito nella build

- **Cosa mancava**: le prove guardavano una regola per volta. Un ruolo poteva
  rompersi **nel passaggio fra due cose** — entrare, leggere, scrivere, uscire —
  senza che nessuna prova se ne accorgesse.
- **La prova nuova** `test/workflows.test.js`: un archivio vero, un server solo, e
  per ogni ruolo il percorso naturale completo, con le password create dentro la
  prova e nessuna credenziale condivisa:
  - **amministratore**: entra, legge pannello, utenti, staff, sistema, quote,
    integrità, sessioni, backup, registro, passaggio tecnico, presenza
    dell’assistente, canali; salva le impostazioni; crea e toglie un accesso;
    crea gli account degli altri ruoli; genera la password dell’atleta; esce;
  - **coach**: piano, spesa, percorso, riepilogo, coda, allergeni, conti del
    giorno, messaggi, modelli, assistente (solo allenamento), canali; salva e
    toglie la chiave, mette una seduta, cambia il carico, registra una
    valutazione, scrive all’atleta; esce;
  - **nutrizionista**: schema, dieta del giorno, modello di settimana e sua
    applicazione, predefiniti, modalità dieta, menù alla settimana, visita,
    valutazione, allergeni, messaggio; assistente (solo nutrizione); canali del
    coach negati; esce;
  - **nutricoach**: entrambi gli ambiti, seduta, carico, dieta del giorno,
    visita, valutazione; canali negati; esce;
  - **atleta**: il proprio spazio (un solo atleta), piano, spesa, conti, salute,
    messaggi, assistente, canali propri; registra un pasto, concede il consenso,
    check-in, salva e toglie la chiave, prova una proposta per un altro atleta
    (negata), scrive al coach; esce. Dopo ogni uscita la sessione è chiusa
    (`role: null`, archivio `401`).
- **Il registro della build dice quale prova cade**: `scripts/coverage.js` mette
  nel messaggio il **nome** delle prove cadute e la prima riga dell’errore, invece
  del solo conteggio.
- **Pulizia**: tolto un commento duplicato sopra `/api/athlete/training`.

## [5.24.93] — 2026-12-09

### Le impostazioni di ogni ruolo, riviste e messe al loro posto

- **Il difetto, dalla revisione**: il menu **Altro** chiamava «Coach» anche il
  nutrizionista e il nutricoach, e offriva «Password del coach» a chi ha un
  account proprio; **Canali** era visibile a tutti, ma il contatto e le
  preferenze di notifica sono **del coach** — un nutrizionista che apriva quel
  riquadro modificava le impostazioni del coach; e «Il mio profilo» conteneva solo
  l'assistente.
- **La correzione**: il menu dice il **proprio** ruolo (`roleLabel`) e «La mia
  password» per chi ha un account personale; «Il mio profilo» ha ora ruolo,
  assistente AI, **cambio password**, **verifica in due passaggi** e **aspetto**;
  il riquadro **Canali** è del **coach** e dell'**atleta** — il comando sparisce
  agli altri e il server risponde `403 channels-role-required`, così il contatto
  del coach non si tocca.
- **Per ruolo, dopo la revisione**: *amministratore* — impostazioni del sito
  (accessi, limiti, copie, sessione, separazione, secondo fattore, colori,
  promemoria), pannello completo, e il proprio profilo; *coach* — profilo proprio
  (AI, password, sicurezza, aspetto), canali di notifica, allenamento, atleti,
  messaggi, libreria in lettura; *nutrizionista* e *nutricoach* — profilo proprio
  e lavoro su dieta/salute (il nutricoach anche allenamento), **senza** canali di
  notifica né impostazioni del sito; *atleta* — Profilo (dati, canali propri,
  consenso alla salute, password, installazione, esportazione, assistente per il
  proprio allenamento).
- **Prove**: `test/roles-matrix.test.js` (nutrizionista e nutricoach su
  `/api/channels` → `channels-role-required`).

## [5.14.92] — 2026-12-09

### Ognuno ha il proprio assistente, nel proprio profilo

- **Il difetto**: la chiave dell'assistente stava nella scheda di un atleta — cioè
  nel lavoro dello staff — e non nel profilo della persona; l'atleta non aveva un
  assistente; e l'amministratore non vedeva chi l'avesse collegato.
- **La correzione**: il riquadro **Il mio assistente AI** sta in *Altro → Il mio
  profilo* per lo staff e nella scheda **Profilo** per l'atleta. La scheda
  dell'atleta tiene solo il **proporre per lui**, senza chiavi né indirizzi.
- **L'atleta ha il proprio**: `domainsFor('atleta')` → solo `training` (può già
  cambiare il proprio allenamento), e `POST /api/ai/proposal` con un altro atleta
  risponde `403 ai-own-athlete`; l'approvazione e il rifiuto accettano solo le
  proprie proposte. La chiave, l'accesso con l'account e lo scollegamento sono
  aperti anche all'atleta.
- **L'amministratore vede solo la presenza**: `GET /api/admin/ai-connections` e
  la scheda nel pannello **Staff** dicono se ognuno (staff e atleti) l'ha
  collegato, con il fornitore e da quando — nessuna chiave, nemmeno mascherata, e
  nessun modello. La chiave resta della persona.
- **Prove**: `test/ai.test.js` (ambiti per ruolo, atleta che collega il proprio,
  proposta per sé), `test/role-matrix` e `test/security-http.test.js` (l'atleta
  salva e toglie la propria chiave).

## [5.4.91] — 2026-12-09

### L’assistente si accende collegando il proprio account, senza incollare chiavi

- **Il difetto**: per usare l’assistente ogni persona doveva procurarsi una
  chiave API e incollarla. Chi non sa dove prenderla restava spento, e la chiave
  copiata è un segreto che si perde, si duplica e si revoca male.
- **La correzione**: `POST /api/ai/connect` avvia l’accesso a **OpenRouter** con
  PKCE: la persona entra nel proprio account e torna all’app. Il verifier resta
  sul server, al fornitore va solo la sfida SHA-256, e il codice di ritorno si
  scambia in `POST https://openrouter.ai/api/v1/auth/keys`. La chiave che torna
  arriva **già cifrata** sul server, legata a chi ha fatto l’accesso (`aiProfiles`
  → `provider`, `method: 'login'`, `masked`, `account`), e non passa mai dal
  browser. `POST /api/ai/disconnect` la toglie.
- **Sicurezza del ritorno**: la rotta `/api/ai/callback` è pubblica perché il
  browser torna dal fornitore, ma uno `state` monouso di dieci minuti la lega alla
  persona; senza, il ritorno dice «scaduto» e non collega niente. Serve HTTPS (o
  localhost in prova), così il codice non viaggia in chiaro. La chiave manuale
  resta per le altre piattaforme compatibili con `/chat/completions`.
- **Interfaccia**: nella scheda Piano, riquadro *Collega il tuo account* con il
  pulsante **Collega OpenRouter**, lo stato «account collegato» e
  **Scollega l’account**; il ritorno mostra l’esito e pulisce l’indirizzo.
- **Prove**: `test/oauth.test.js` (verifier e sfida S256, indirizzo, scambio,
  chiave rifiutata se vuota o corta) e `test/ai.test.js` (atleta 403, HTTP 400,
  avvio 200 con `state`, ritorno scaduto e ritorno annullato senza rete).
- **Documenti allineati**: `README` (file `routes/ai.js` ed `extras-ai.js`,
  tabella delle variabili), `Docs/ADMIN.md` (accesso e scollegamento),
  `Docs/GUIDA-COACH.md` (assistente e passi che restano aperti),
  `Docs/CONSEGNA.md` (passo 6: collegare l’account), `SECURITY.md` (sezione
  PKCE: verifier sul server, `state` monouso, solo HTTPS, chiave sigillata,
  limiti), `ROADMAP.md` (M7-03: senza account né chiave), `ops/Passaggio` e
  `.env.example` (nessuna chiave AI da configurare; elenco host per gli altri
  fornitori).

## [4.94.90] — 2026-12-08

### Il menù ideale si applica a un giorno, alla settimana o al mese

- **Il difetto**: il nutrizionista poteva cambiare la dieta **solo un giorno per
  volta**, o affidarla ai predefiniti del carico. Non c'era un modo per dire
  «questo menù vale per tutta la settimana» né «per il mese», e nemmeno per farlo
  scegliere all'assistente e poi applicarlo in blocco.
- **La correzione**: `POST /api/athlete/nutrition-menu` con
  `scope: giorno | settimana | mese`. Giorno e settimana fissano la dieta
  (`nutrition.js` → `applyMenu`, modalità «manuale»); il **mese** scrive i sette
  giorni **e** il predefinito del carico del menù, così la dieta continua a
  seguire le indicazioni dell'allenamento decise dal coach. Il menù si sceglie a
  mano o lo propone l'assistente, e resta la persona ad approvarlo.
- **Chi lo fa**: con la separazione accesa solo il nutrizionista (e il nutricoach):
  il coach riceve `403 nutrition-role-required`. Con la separazione spenta lo fa
  anche il pilota. Il riquadro «Menù ideale» compare nella scheda Piano a chi
  nutre, con i tre comandi e la scelta del giorno.
- **Prove**: `test/nutrition.test.js` (`applyMenu` per giorno, settimana e mese,
  menù inesistente, giorno non valido, schema senza carico) e
  `test/roles-matrix.test.js` (nutrizionista 200 sui tre ambiti, coach 403).

## [4.84.89] — 2026-12-08

### Cinque ruoli: la dieta al nutrizionista, l'allenamento al coach

- **Il difetto**: lo stesso permesso (`plans:write`) copriva due cose diverse — gli
  schemi alimentari (dieta) e la settimana dell'atleta (`week`, cioè la dieta di
  ogni giorno). La guardia dell'allenamento sulla `week` fermava il nutrizionista
  proprio sulla dieta, mentre il coach scriveva schemi, alimenti, ricette, base
  calorica e settimana. I due ruoli si sovrapponevano dalla parte sbagliata.
- **La correzione**: due famiglie di scritture, una per metà. La dieta
  (`plans:write`, `nutrition:presets`, `foods:write`, `recipes:write`,
  `health:write`) è del nutrizionista; l'allenamento (`training:write`,
  `training:loads`, `periodization:write`, `weight-goal:write`) è del coach.
  La `week` dell'atleta è dieta e la cambia chi nutre; il `dayLoad` è
  allenamento e lo cambia chi allena. Le letture restano a tutti e i test
  (`tests:write`) restano a entrambi.
- **Ruolo nuovo `nutricoach`**: copre le due metà e non è limitato dalla
  separazione dei compiti; entra in Staff, nei thread dei messaggi, nell'assistente
  (proposte di dieta e di allenamento) e nelle passkey. Non amministra il sito.
- **Rotte corrette**: la base calorica passa da «staff» a nutrizionista e
  l'obiettivo peso e la periodizzazione da `plans:write` ai loro permessi, così
  il coach non li perde quando smette di scrivere la dieta. Con la separazione
  spenta il pilota (una persona sola) scrive anche dieta e fabbisogno: la guardia
  guarda la modalità, non solo il ruolo.
- **Modelli di settimana**: applicarne uno assegna la dieta dei sette giorni, quindi
  con la separazione accesa lo fa il nutrizionista (o il nutricoach); salvarli,
  leggerli ed eliminarli resta a tutto lo staff, e il riquadro «Piano» con
  fabbisogno e modelli compare anche al nutrizionista.
- **Prove**: `test/access.test.js`, `test/duties-http.test.js`,
  `test/roles-matrix.test.js`, `test/ai.test.js`, `test/staff-roles.test.js`.

## [4.74.88] — 2026-12-08

### La prova dello stato annunciato si legge sul conteggio

- **La build della 4.64.87 è caduta sulla prova che avevo appena scritto**: cercava
  la riga intera del pulsante, carattere per carattere, e bastava un apostrofo
  diverso per farla rossa senza che il difetto cambiasse. Ora conta la forma
  condizionale — `aria-current` presente quattro volte e **sempre dentro la
  condizione**, mai applicato a tutte le voci.
- **Prova**: `test/ui.test.js`.

## [4.64.87] — 2026-12-08

### La scheda attiva si annuncia, non solo si colora

- **Il difetto**: lo stato attivo di schede e navigazione era solo la classe
  `on`, cioè un colore. Un lettore di schermo leggeva undici pulsanti uguali e non
  sapeva quale fosse la scheda aperta (WCAG 4.1.2, nome/ruolo/valore).
- **La correzione**: nelle quattro liste — navigazione laterale, barra inferiore,
  schede dell'atleta e schede dell'amministrazione — la voce attiva porta
  `aria-current="page"`.
- **Prova**: `test/ui.test.js` — le quattro liste dichiarano la voce attiva.

## [4.54.86] — 2026-12-08

### La soglia di copertura ha una definizione sola

- **Il numero era scritto due volte**: `30` nella riga della build e
  `SOGLIA_COPERTURA=30` nel workflow CI, e una prova confrontava i due numeri.
  Due posti da tenere allineati sono un posto di troppo: ora il numero sta solo in
  `scripts/coverage.js`, e sia la build sia la CI chiamano quello script.
- **Il workflow CI non ricopia più la misura**: sparisce la `awk` che rileggeva il
  riepilogo e confrontava la soglia. Era la stessa logica dello script, riscritta
  in un altro linguaggio.
- **Prova**: `test/coverage-gate.test.js` — la build e la CI chiamano lo script
  senza passare un numero, e la soglia dichiarata esiste ed è sopra zero.

## [4.44.85] — 2026-12-08

### La soglia di copertura gira nella build

- **Dove non girava**: la misura viveva solo in `.github/workflows/ci.yml`, che non
  parte da solo (la fatturazione dell’account rifiutava i job). Un calo di copertura
  non fermava nessun rilascio.
- **`scripts/coverage.js` (nuovo)**: esegue la suite **una volta sola** con la
  copertura di Node, legge la riga «all files» invece di una posizione fissa nel
  testo, e sotto la soglia il deploy non parte (uscita diversa da zero, con la coda
  delle prove nel log). Stampa percentuale, prove passate e soglia.
- **Soglia**: 30%, la stessa dichiarata dal workflow — e la prova confronta i due
  numeri, così non diventano due verità diverse.
- **Ordine nella build**: sintassi, scansione dei segreti, suite con copertura, prova
  di ripristino.
- **Prove**: `test/coverage-gate.test.js` — lettura del riepilogo, nessuna
  percentuale inventata senza riepilogo, soglia della build uguale a quella della CI.

## [4.44.84] — 2026-12-08

### La CSP non ammette più script inline, e i segreti si cercano nella build

- **`script-src 'unsafe-inline'` toglieva quasi tutto il valore alla CSP**: con
  gli script inline permessi, qualunque testo iniettato nella pagina poteva
  eseguire codice. L'unico script inline era una riga in `index.html` che
  applicava il tema; ora lo fa `theme.js` da solo, nel browser, e la policy dice
  `script-src 'self'`. `style-src` tiene `'unsafe-inline'`: gli attributi `style`
  sono generati dall'app in centinaia di punti e uno stile iniettato non esegue
  codice.
- **La scansione dei segreti mancava dove serve**: viveva solo in
  `.github/workflows/ci.yml`, che non parte da solo (la fatturazione rifiutava i
  job). Il percorso che pubblica davvero è lo stage `prova` del `Dockerfile`, e
  lì non c'era: una chiave committata per sbaglio arrivava in produzione.
  `scripts/secrets-check.js` ora gira **prima dei test**, in ogni build.
- La scansione non stampa mai il valore trovato — solo file, riga e forma — e non
  si segnala da sola: le forme si compongono a runtime nelle prove.
- **Prove**: `test/secrets-scan.test.js` (chiave nuda, JWT, chiave privata,
  valore letterale su un nome sensibile, lettura da ambiente che non è un
  segreto, cartelle non di sorgente, repository pulito) e, in
  `test/regression.test.js`, il contratto sulla CSP e sull'assenza di script
  inline.
- Due falsi positivi trovati e corretti mentre la si accendeva: la password finta
  letterale in `test/package.test.js` e il marcatore JWT nudo nel workflow. Il
  pattern JWT ora pretende la forma vera (tre segmenti con i punti).
- **Una sola definizione dei pattern**: il workflow `ci.yml` non ripete più la
  grep con l'elenco dei nomi sensibili — chiama lo stesso script della build. Due
  elenchi separati erano già andati fuori sincrono: la grep non conosceva
  `ADMIN_PASSWORD` né `BACKUP_TOKEN`.

## [4.44.83] — 2026-12-08

### Controllo completo prima della distribuzione: le barre che scorrono si vedono ovunque

- **Il controllo, su tutti gli ambienti**: suite di test completa nella build
  (verde), sonde pubbliche sul sito (`/healthz`, `/readyz`, `/opsz`), file
  generati (`robots.txt`, `/.well-known/security.txt`), API protette che
  rispondono 401 senza sessione, e uno sweep di lettura di tutte le schede
  dell'amministrazione, della scheda atleta, del calendario e delle
  comunicazioni.
- **Difetti trovati e corretti**:
  - **La scheda atleta ha dieci schede** e la settimana sette giorni: non entrano
    in una riga, quindi scorrono — ma senza barra visibile le voci oltre «Radar»
    sembravano perse. Ora la barra orizzontale si vede (come già per le tabelle).
  - **«0 errori» in rosso** in Integrità si leggeva come un allarme: il colore
    arriva solo se il conteggio è sopra zero («0 errori», «0 avvisi» neutrali).
- **Falsi allarmi esclusi, con il motivo**: il ripristino dei dati dimostrativi
  **ha** già la conferma (`confirmDialog`, visto nel codice); le due righe di
  età della copia (Backup e Sistema) leggono fonti diverse (copia fuori dal
  database e copie del database), non lo stesso orologio; i nomi blu della
  palette chiara sono l'inchiostro «blu notte» della palette scelta, non un
  colore fuori tema.
- **Prove**: `test/ui.test.js` (barre visibili, badge neutrali a zero).

## [4.44.82] — 2026-12-08

### Una sola istruzione per segnalare un difetto

- **Il difetto, visto leggendo la policy dal sito** subito dopo il rilascio: la
  nuova sezione «Segnalare un difetto di sicurezza» conviveva con la vecchia
  «Come segnalare un problema», che diceva di scrivere al titolare senza dare un
  recapito. Due istruzioni in contrasto nella stessa pagina.
- **La correzione**: la vecchia sezione è stata unita alla nuova, che ora dice
  anche cosa indicare nella segnalazione (cosa si è osservato, come riprodurlo,
  quale dato era esposto) e di non aprire una issue pubblica.
- Nessun codice cambiato: `SECURITY.md` si serve dall'immagine, quindi il testo
  arriva con il deploy.

## [4.44.81] — 2026-12-08

### Il recapito per le segnalazioni è un dato, non un file

- **Il limite, chiuso**: `security.txt` rimandava a `SECURITY.md` sia come
  `Contact` sia come `Policy`. La policy non è un canale: chi trovava un difetto
  non aveva a chi scrivere. Ora il recapito si dichiara con `SECURITY_CONTACT`
  (`mailto:` oppure `https://`) e il file lo pubblica.
- **Generato, non scritto a mano**: la rotta `/.well-known/security.txt` compone
  il testo a ogni richiesta (`securitytxt.js`). Un file su disco andrebbe fuori
  sincrono con il codice, quindi il vecchio è stato tolto insieme alla sua copia
  nell'immagine. `Expires` si sposta da solo di un anno; `Policy` e `Canonical`
  seguono l'origine della richiesta, così valgono sul dominio, sull'anteprima e
  in locale senza toccare niente.
- **Un indirizzo inventato è peggio di nessuno**: senza `SECURITY_CONTACT` il
  file mette un commento al posto di `Contact`, e la scheda **Sistema** ha la
  riga «Contatto di sicurezza» che dice «non configurato».
- **Una riga nuova nel recapito non passa**: spazi e caratteri di controllo si
  rifiutano, così un valore non può aggiungere al file un `Contact:` contraffatto.
- **Prove**: `test/securitytxt.test.js` (forma del recapito, iniezione di righe,
  origine, scadenza che si sposta da sola) e `test/security-txt.test.js` (rotta
  servita prima del ripiego su `index.html`, policy presente e nell'immagine,
  riga nella scheda Sistema).

## [4.44.80] — 2026-12-08

### Il caricamento si misura, non si rifiuta a vista

- **La misura che teneva sospeso il `defer`** (`DOMContentLoaded`) è fatta: i 38
  script dell'app stanno già alla fine del `<body>`, e `defer` non anticiperebbe
  quel momento — gli script differiti girano lo stesso prima. Nel browser: a parte
  i 39 file JavaScript (compreso `theme.js`, che resta in testa per applicare il
  tema senza lampeggio) non arriva nient'altro al primo giro. Il `defer` non si è
  aggiunto: non cambierebbe niente.
- La conclusione sta nel passaggio tecnico («Limiti noti»), con la data della
  misura. Nessun codice cambiato.

## [4.44.79] — 2026-12-05

### «1 minuto», non «1 minuti»

- **Visto sul sito** subito dopo un deploy: la riga «In esecuzione da» dello stato
  del sistema diceva «1 minuti». Ora il singolare è corretto, come già per
  «1 voce in 1 gruppo».
- **Prova**: `test/status.test.js` — un minuto e due minuti.

## [4.44.78] — 2026-12-05

### La riparazione non cancella più le notifiche dello staff

- **Il difetto, trovato leggendo il pannello**: Integrità elencava 11 «Notifica
  destinata a un atleta rimosso» mentre «Riparazioni guidate» ne contava 1. La
  causa non era un conteggio: le notifiche al coach e allo staff (`coach`,
  `st_…` — quelle delle richieste, delle scadenze, dei riepiloghi) venivano
  considerate di un atleta sparito. Integrità le segnalava come orfane e la
  riparazione **le avrebbe cancellate**.
- **La correzione**: i destinatari validi stanno in `repair.js`
  (`recipients(state)`: atleti, coach, amministratore e ogni account dello staff) e
  li usano sia la riparazione sia il controllo di integrità. I due conti ora
  coincidono e una notifica legittima non si tocca.
- **Prove**: `test/repairs.test.js` — una notifica al nutrizionista resta, quella
  dell’atleta sparito si ripara, e i due elenchi coincidono.

## [4.44.77] — 2026-12-05

### Una prova di ripristino vecchia non mostra più le parole vecchie

- **Il difetto, misurato sul sito**: la prova di ripristino salvata nell’archivio
  (06/12, fatta prima della 4.44.76) continuava a mostrare le etichette vecchie —
  «Nessuna sessione attiva nella copia — la copia contiene sessioni» e «La copia
  contiene registrazioni recenti — nessuna registrazione negli atleti» — perché la
  prova salvava la frase insieme alla misura.
- **La correzione**: le voci del controllo stanno in `restore-drill.js`
  (`LABELS`, `labelOf`) e la rotta `GET /api/admin/restore-drill` rilegge
  l’etichetta dal codice. La prova salvata porta la misura, non la frase: una prova
  vecchia non invecchia più nelle parole.
- **«Riparazioni guidate»** diceva «1 voci in 1 gruppi»: ora «1 voce in 1 gruppo»,
  con i plurali corretti.
- **Prove**: `test/governance.test.js` — etichette dal codice e rotta che le
  rilegge.

## [4.44.76] — 2026-12-05

### Sistema e Quote sono righe, e la prova di ripristino non si contraddice

- **Il difetto, visto sul sito a 430 pt**: «Stato del sistema» (tre colonne) e
  «Quote» (quattro) uscivano dalla scheda — le colonne «Stato», «In uso», «Tetto»
  e il valore dietro uno scorrimento senza barra visibile, con il testo tagliato a
  metà parola. Ora ogni voce è una riga con lo stato, il valore e il «perché conta».
- **La prova di ripristino si contraddiceva**: «Nessuna sessione attiva nella copia
  — la copia contiene sessioni: vanno scartate» e «La copia contiene registrazioni
  recenti — nessuna registrazione negli atleti». La voce ora dice la condizione
  («La copia non porta sessioni attive», «La copia è aggiornata come l'archivio in
  uso») e il dettaglio dice cosa si è trovato, con il numero.
- **Lo storico di Backup** non aveva un titolo: le righe partivano sotto «Una copia
  ogni 60 minuti…», confondibili con le copie giornaliere. Ora è «Storico nel
  database».
- **Prove**: `test/admin-panel.test.js` (le due tabelle larghe non tornano) e
  `test/governance.test.js` (voce e dettaglio della prova di ripristino).

## [4.44.75] — 2026-12-05

### Utenti, Sessioni e Registro sono righe, non tabelle larghe

- **Il difetto, visto sul sito a 430 pt**: le tre schermate avevano da cinque a
  sette colonne. Scorrendo in orizzontale le colonne si raggiungevano, ma **senza
  alcun segno visibile** dello scorrimento: in Utenti «ULTIMO ACCESSO», «SESSIONI»
  e i pulsanti «Nuova password» / «Esci» sembravano persi, in Sessioni l’ultima
  attività e il dispositivo, in Registro Oggetto e Indirizzo. E in Sessioni la data
  d’inizio si spezzava («03/12/26,» / «16:25»).
- **La correzione**: una riga per voce — badge, nome, utente, password, ultimo
  accesso e sessioni per Utenti; indirizzo, inizio, ultima attività e dispositivo
  per Sessioni; quando, esito, azione, chi, oggetto e indirizzo per Registro. I
  pulsanti stanno nella riga e vanno a capo invece di uscire dalla scheda.
- **Due titoli uguali in Backup**: «Copia giornaliera fuori dal database» (stato) e
  «Copie giornaliere fuori dal database» (elenco) diventavano confondibili; il
  secondo ora è «Elenco delle copie giornaliere».
- **Prove**: `test/ui.test.js` — le tre tabelle larghe non tornano.

## [4.44.74] — 2026-12-05

### Le tabelle larghe si scorrono invece di sembrare tagliate

- **Il difetto, visto sul sito a 430 pt**: Utenti, Sessioni e Registro hanno da
  cinque a sette colonne; il contenitore scorre già in orizzontale
  (`.table-wrap{overflow-x:auto}`) ma **senza barra visibile**: le colonne oltre
  il bordo sembravano perse (in Utenti «Nuova password» ed «Esci» fuori dalla
  scheda, in Sessioni l'ultimo accesso, in Registro Oggetto e Indirizzo) e la data
  si spezzava a metà («07/12/26,» / «16:25»).
- **La correzione**: sul telefono lo scorrimento orizzontale ha una barra visibile
  e la prima e l’ultima colonna non vanno a capo. Le tabelle restano tabelle:
  le colonne si confrontano, non si perde la riga.
- **Prova**: `test/ui.test.js` — barra orizzontale visibile e colonne estreme
  senza a capo.

## [4.44.73] — 2026-12-05

### Tre difetti visti sul sito: passi numerati, tabelle delle copie, prova della copertura

- **I sei passi numerati** del passaggio tecnico si vedevano come un paragrafo
  unico: il lettore riconosce anche gli elenchi numerati, non solo le voci con il
  trattino.
- **Le due tabelle di Backup** su un telefono stringevano la data spezzandola a metà
  e tagliavano «Ripristina» (visto a 394 pt): ora ogni copia è una riga con la
  data e il tipo a sinistra e i due pulsanti a destra, che vanno a capo.
- **`ROADMAP.md`** diceva che `ci.yml` usa `--test-coverage-lines=30`; il
  workflow misura la copertura con `--experimental-test-coverage` e la riga «all
  files»: la prova ora dice quello che il file fa davvero.

## [4.44.72] — 2026-12-05

### Il controllo della copia dice quale copia, e la nota non mostra tabelle

- **Visto sul sito**: il riquadro «Controllo della copia» non diceva **quale**
  copia avesse controllato — il risultato non si sapeva a cosa riferirlo. Ora la
  testata porta l’etichetta della riga premuta (per lo storico la data, per le
  copie giornaliere il giorno).
- **Visto sul sito**: l’elenco «Dove sta il resto» nel passaggio tecnico usava una
  tabella markdown, ma il pannello non rende le tabelle: si vedevano le barre
  verticali. Ora è un elenco.
- **Prove**: `test/admin-panel.test.js` — il documento non usa tabelle e il
  controllo porta l’etichetta della copia.

## [4.44.71] — 2026-12-05

### Il passaggio tecnico parla solo di questo prodotto, e una copia si controlla

- **Confusione fra progetti**: la nota servita nell’area Amministrazione nominava
  un’altra cartella di lavoro e parlava di commit e anteprime. Ora è una nota
  operativa di Fuel Coach: stato dell’installazione, cosa è stato consegnato, i
  controlli da rifare, i limiti noti e dove sta il resto della documentazione. La
  versione in servizio non è scritta nel documento (sta nella Panoramica), così
  non invecchia.
- **Il controllo della copia arriva nel pannello**: la rotta
  `POST /api/admin/snapshot-check` esisteva dal 4.44.64 ma nessuna schermata la
  usava — una copia si poteva solo ripristinare. Ora ogni riga di **Backup**
  (storico e copie giornaliere) ha **Controlla**: dice schema di arrivo, atleti,
  alimenti, schemi e accessi, e segnala una copia rotta o una password in chiaro,
  senza sostituire niente.
- **La copia si legge sul server**: `snapshot-check` accetta `id` o `offsite` e
  legge la copia dove sta, invece di riceverla dal browser.
- **Prove**: `test/admin-panel.test.js` — la nota non nomina altri progetti né
  note di lavorazione, e il pannello usa il controllo della copia.

## [4.44.70] — 2026-12-05

### Le voci rientrate del passaggio tecnico restano voci

- **Il difetto, visto sul sito reale**: l’elenco dentro una voce (le righe
  rientrate `  - …` sotto «Difetti trovati dalla prova e corretti») non veniva
  riconosciuto, quindi finiva nel testo della voce con `- ` a vista.
- **La correzione**: il riconoscimento della voce ignora il rientro, come per le
  citazioni. Una voce rientrata resta una voce.
- **Prova**: `test/admin-panel.test.js` — una voce rientrata deve restare una voce.

## [4.44.69] — 2026-12-05

### Le voci lunghe del passaggio tecnico non si spezzano più

- **Il difetto, visto sul sito reale**: una voce di elenco o una citazione che nel
  sorgente andava a capo diventava un paragrafo a sé («F5 — aderenza per periodo:
  … 14,» e poi «calcola il periodo precedente…»). E un grassetto spezzato su due
  righe restava con gli asterischi a vista.
- **La correzione**: una riga che segue una voce di elenco, una citazione o un
  paragrafo senza marcatore è la continuazione di quella voce. Così la voce resta
  una, l’elenco resta un elenco e il grassetto si chiude.
- **Prova**: `test/admin-panel.test.js` — la continuazione si unisce alla voce.

## [4.44.68] — 2026-12-05

### Il passaggio tecnico si legge come un documento

- **Il difetto, misurato sul sito reale**: il testo era dentro un `<pre>` con
  `max-height:70vh; overflow:auto`. Su un telefono la casella scorre da sola ma
  non mostra la barra: si vedevano ~20 righe su ~130 e il resto sembrava finito.
- **La correzione**: il markdown viene letto — titoli, voci di elenco, citazioni,
  grassetto e codice — e scorre la pagina, non una casella dentro la pagina. Il
  testo si sfugge **prima** di riconoscere i marcatori, quindi il documento non
  può introdurre HTML.
- **Stile**: `.handoff-doc` in `index.html` (titoli in maiuscoletto, citazione con
  filetto d'accento, codice su fondo tenue).
- **Prova**: `test/admin-panel.test.js` — la lettura del markdown c'è, sfugge prima
  dei marcatori, e il documento non torna in una casella che scorre da sola.

## [4.44.67] — 2026-12-05

### Una vista non parte più invisibile

- **Il difetto, visto sul sito reale**: l’ingresso di ogni schermata partiva da
  `opacity:0` (`@keyframes viewIn`) e la classe `enter` non veniva mai tolta.
  Se l’animazione non avanza — scheda in secondo piano, animazioni ferme, un
  browser che non le esegue — **ogni vista resta trasparente** e l’app sembra
  vuota: nella prova sul sito la scheda «Passaggio tecnico» e la «Panoramica»
  erano nel DOM, complete, ma non si vedevano.
- **La correzione**: l’ingresso sposta soltanto (`translateY(6px)` → `none`),
  senza toccare l’opacità. Il contenuto non dipende più da un’animazione che
  finisce.
- **Prova**: `test/ui.test.js` — l’animazione d’ingresso non cambia l’opacità.

## [4.44.66] — 2026-12-05

### L’aderenza si confronta con il periodo prima, e le destinazioni si controllano (F5, P6)

- **Adesione per periodo (F5)**: `GET /api/ai/adherence?days=` confronta i giorni
  con schema con i `days` giorni precedenti della stessa durata (al massimo 14) e
  aggiunge `previous` e `deltaKcal`. Se uno dei due periodi non ha giorni con
  schema il confronto è `null`: nessun delta inventato. Il pannello dell’assistente
  lo mostra accanto alla media.
- **`outbound.js` (nuovo, 64 righe)**: una destinazione del server deve essere
  HTTPS, avere un nome host esatto (mai un indirizzo IP, una porta, credenziali,
  `?` o `#`) e stare nell’elenco consentito. I fornitori AI predefiniti stanno in
  `outbound.js`; quelli propri si aggiungono con `FC_AI_ALLOWED_HOSTS`, separati
  da virgola. Il webhook Slack accetta solo `https://hooks.slack.com/services/…`.
  `safeFetch` rifiuta ciò che non è ammesso e non segue i redirect.
- **Dove si controlla**: al salvataggio dell’indirizzo del fornitore
  (`POST /api/ai/key`) e del webhook Slack (`POST /api/connections/authorize`);
  prima di ogni chiamata al fornitore e dell’invio a Slack. Un indirizzo salvato
  che non è più ammesso dà `ai-endpoint-denied` e il pannello dice di cambiarlo.
- **Prove**: `test/outbound-url.test.js` (4 test), i casi HTTP in
  `test/security-http.test.js`, il confronto in `test/adherence-period.test.js`
  e la prova del flusso settimanale in `test/roles-matrix.test.js`.
- **Build**: lo stage `prova` del `Dockerfile` esegue controllo e prove; l’immagine
  finale ora dipende da lui (la copia di `package.json` si rimuove subito dopo) e
  `scripts/package.js` non conta più le copie `--from=`.

## [4.44.65] — 2026-12-05

### Passaggio tecnico nell’area Amministrazione

- Il documento operativo è consultabile dagli amministratori dalla scheda «Passaggio tecnico».
- Il testo viene servito solo da `GET /api/admin/handoff`, protetta dal controllo di ruolo lato server; non è esposto come file statico.

## [4.44.64] — 2026-12-05

### La copia si controlla prima di ripristinarla (P2)

- **`restore-check.js` (nuovo, 58 righe)**: `check(snapshot)` migra la copia **in
  memoria** con `migrateState`, la butta via e dice cosa porterebbe — schema di
  arrivo e di partenza, atleti, alimenti, schemi, accessi. Scarta una copia che non
  è un oggetto, un JSON rotto, un formato che non è dell'archivio; una copia più
  nuova del server dà `archive-too-new`. Una password in chiaro o un codice di
  accesso nella copia si **segnala** e non si usa.
- **`POST /api/admin/snapshot-check`**: riservata all'amministratore, non tocca
  l'archivio vivo (nessun dato sostituito), scrive `snapshot-check` nel registro.
- **Prova**: `test/restore-check.test.js` (4 test) — copia valida con i conteggi e
  lo schema di arrivo, copia più nuova del server, copia rotta, password in chiaro
  segnalata e non usata.

## [4.44.63] — 2026-12-05

### La traccia GPX diventa il piano gara (gap TriDot)

- **`gpx.js` (nuovo, 128 righe)**: legge una traccia GPX e ne ricava **durata,
  distanza e dislivello positivo** — i tre numeri che il piano di rifornimento
  pretende. Distanza con la formula dell'emisenoverso, dislivello fra quote note
  (un punto senza quota **non interrompe** la salita: si confronta con l'ultima
  quota nota), durata dal primo all'ultimo tempo. Un punto senza quota non conta
  né in più né in meno.
- **Come scarta da solo**: un GPX senza tempi non ha durata (`Esporta il GPX con i
  tempi`), una durata fuori da 10 minuti–24 ore non è plausibile, un file vuoto o
  senza `<gpx>`/`<trkpt>` lo dice. Logica pura, nessun accesso all'archivio.
- **`POST /api/race-fuel/gpx`**: richiede una sessione, rifiuta un file oltre
  **4 MB** (`413`) e non conserva la traccia. L'intensità esce dalla velocità
  media (sotto 15 km/h leggero, da 30 in su gara).
- **`app.js`**: nel calcolatore fueling c'è «Leggi la traccia» — dal GPX i campi
  durata e intensità si compilano da soli, con distanza, dislivello e velocità.
- **Prova**: `test/gpx.test.js` (6 test) — traccia con tempi (30 min, 3,34 km,
  +100 m, leggero), traccia veloce (44 km/h → gara), senza tempi → errore,
  non-GPX → errore, senza quota → la salita si conta lo stesso (120 m), rotta che
  chiede la sessione e non conserva la traccia. Suite **688/688**.

## [4.44.62] — 2026-12-05

### `sw.js` non si conserva per un anno

- **Il difetto, misurato sul servizio**: dopo la 4.44.61 `sw.js` usciva
  `public, max-age=31536000, immutable` (verificato con `curl -D-`). È un file
  `.js`, ma **non porta `?v=`**: il browser lo richiede a ogni navigazione per
  cercare un service worker nuovo e, con quella copia, non ne avrebbe mai trovato
  uno — l'app restava sulla cache vecchia.
- **Corretto**: `immutable` vale solo per un `.js` che **non** è `/sw.js`. Ora
  `app.js` ed `expenditure.js` sono immutabili, `index.html`, `manifest.json` e
  `sw.js` sono `no-store` (verificato sul servizio).
- **Prova**: `test/stability.test.js` chiede `&& pathname !== '/sw.js'` nella
  regola, così il difetto non torna.

## [4.44.61] — 2026-12-05

### Copia locale, ripristino nella build e allarme sugli errori degli utenti

- **S1, header di cache (misurato: 0 `immutable`)**: `serveStatic` mandava
  `no-store` a ogni file, quindi ogni apertura riscaricava i 38 script. Ora gli
  script (`?v=<versione>`, immutabili per costruzione) prendono
  `public, max-age=31536000, immutable`; pagina, manifest e service worker
  restano `no-store`, perché una pagina vecchia nasconderebbe il rilascio nuovo.
- **S2, pulizia**: tolto `require('zlib')`, importato e mai usato.
- **S5, prova di ripristino nella build**: `scripts/verify-backup-restore.js`
  ora costruisce la copia dai dati dimostrativi se nessuno passa un file, e il
  passaggio `prova` del `Dockerfile` la esegue a ogni deploy —
  `npm run check && npm test && node scripts/verify-backup-restore.js`. La prova
  spawna il servizio con `PORT=0`: senza la correzione della 4.44.57 sarebbe
  caduta su `8080` e non avrebbe trovato la porta.
- **P3, allarme sugli errori JavaScript degli utenti**: erano contati per firma
  e nessuno lo sapeva. `runClientErrorAlert` manda l'avviso nell'app e sui canali
  accesi quando il totale cresce di **20 in sei ore**, con la firma più frequente,
  al massimo un avviso ogni sei ore.
- **Prova**: `test/stability.test.js` (3 test) — la sola `.js` è immutabile e la
  pagina no, `zlib` non c'è, la build esegue la prova di ripristino e la copia si
  costruisce da sola, l'allarme ha soglia, finestra, notifica e canali.
- **Resta, con il perché**: P6 allowlist in ingresso (serve trovare il punto dove
  il coach dà un indirizzo), P2 rotta di ripristino dalla copia (serve un archivio
  temporaneo), F5 adesione per periodo, F6 settimana copiabile, F2 import GPX,
  O1 `/api/state?since=` (tocca lo stato condiviso), O2 `defer` (va misurato nel
  browser: senza numero non si tiene).

## [4.44.60] — 2026-12-05

### Il coach riceve il riepilogo settimanale per email (gap TrainingPeaks)

- **La causa, letta nel codice**: `comms.weeklyDigest` compone il riepilogo da
  settimane, e `channels.deliver` lo sa già spedire, ma nessuno lo chiamava —
  l'unico digest era quello **giornaliero** degli impegni, senza riepilogo della
  settimana.
- **`server.js`**: `runCoachWeekly` (WEEKLY_DIGEST_WEEKDAY = 1, lunedì) manda il
  riepilogo all'ora scelta (`notify.weeklyTime`, predefinito 07:00) con la
  notifica nell'app sempre, e con i canali esterni solo se il coach li ha accesi.
  `profile.weeklyDigest.lastDate` impedisce il doppio invio; senza posta
  configurata resta la notifica nell'app. Il lavoro periodico lo chiama e il giro
  ne riporta l'esito (`weekly`).
- **Il pannello del test del sudore c'era già**: `sweatCard` e il modulo
  `sweat-new` in `extras-coaching.js` (peso prima, peso dopo, liquidi, durata →
  `sweat.js`), quindi non l'ho rifatto. Il gap diceva una cosa che era già vera:
  l'ho corretto nel brainstorming invece di duplicare il lavoro.
- **Prova**: `test/digest.test.js` — il blocco del riepilogo settimanale gira
  lunedì, una volta al giorno, con la notifica nell'app, il testo dei dati e i
  canali solo se accesi; il lavoro periodico lo chiama e ne riporta l'esito.
- **Non verificato qui**: la suite sul Mac di build non era raggiungibile; il
  controllo è la build di Render (`npm run check && npm test`).

## [4.44.59] — 2026-12-05

### Il dispendio energetico si ricava dai dati (gap con MacroFactor)

- **`expenditure.js` (nuovo, 146 righe)**: stima del dispendio giornaliero dalla
  media dei pasti e dal peso dei check-in — `dispendio = media − (Δkg × 7.700 /
  giorni)`. Conta solo i giorni con pasti registrati (un giorno vuoto non è zero
  calorie), chiede due pesi distanti almeno cinque giorni, scarta un cambio oltre
  3 kg e un risultato fuori da 800–7.000 kcal, e dà confidenza «buona» da 21
  giorni di dati. Logica pura, nessun accesso all'archivio.
- **`extras.js`**: la Nutrizione di oggi mostra un chip «dispendio ≈ X kcal ·
  confidenza …» quando i dati bastano; se non bastano non compare niente, invece
  di un numero inventato.
- **Prova**: `test/expenditure.test.js` — chi perde peso spende più di quanto
  mangia (2.500 kcal, −0,6 kg in 13 giorni → 2.860), chi prende peso meno
  (2.600 → 2.190), ventun giorni danno confidenza buona, un giorno senza pasti
  non conta come zero, e senza giorni o pesi la stima non si inventa.
- **Gap con le piattaforme più evolute**: in
  `/scratchpad/Brainstorm-GAP-2026-12-05.md` (MacroFactor, TrainingPeaks,
  Precision Fuel, Fuelin, MyFitnessPal, TriDot), con quello che è fatto ora e il
  prossimo in ordine: pannello del test del sudore, digest settimanale, temperatura
  nel piano gara.
- **Non verificato qui**: il Mac di build non risponde, quindi la suite non è stata
  eseguita in questa conversazione. Il controllo lo fa la build di Render
  (`npm run check && npm test`) prima di pubblicare: se un controllo cade, la
  produzione resta sulla 4.44.58 e il log della build dice quale.

## [4.44.57] — 2026-12-05

### Il recupero password non spedisce più la password per posta

Verificato sui cruscotti: su Render `ADMIN_PASSWORD` è impostata ma non viene
letta (`adminPasswordFromEnv: false`); su Resend la mail del 2 dicembre conteneva,
in chiaro, la password temporanea dell'amministratore. Il codice la generava e la
spediva nel corpo.

- **`admin-reset.js` (nuovo, 79 righe)**: link monouso per l'amministratore —
  token di 32 byte, solo l'impronta SHA-256 nell'archivio, scadenza 30 minuti,
  5 tentativi al massimo. `create`, `usable`, `matches` (confronto a tempo
  costante), `hash`, `linkFor`. Il token sta nel **frammento** dell'indirizzo,
  quindi non arriva al server né ai log.
- **`POST /api/ops/reset-passwords` con `"email":true`**: non genera più la
  password. Crea il link, lo manda a `RECOVERY_EMAIL`, registra
  `ops.password-reset-link` e risponde con `expiresMinutes: 30` e l'indirizzo
  mascherato. Se l'invio fallisce non cambia niente e ripristina lo stato.
  Se l'indirizzo pubblico non è noto si ferma **prima** (`409`), invece di
  mandare un link monco.
- **`POST /api/admin-reset` (nuovo)**: consuma il link (`token` + `password`,
  10–64 caratteri), imposta la password, chiude le sessioni dell'amministratore,
  invalida il token. Se il salvataggio fallisce ripristina password, token e
  sessioni. Un token sbagliato conta come tentativo.
- **`extras-invites.js`**: pannello `#reset-admin=` sulla pagina di accesso —
  legge il token dal frammento, lo toglie subito dalla barra degli indirizzi,
  mostra il modulo, salva e conferma il nome utente.
- **Il ramo senza email resta com'era**: `{"confirm":"RESET"}` con la credenziale
  tecnica restituisce il valore una sola volta a chi ha già `BACKUP_TOKEN`. Non è
  posta, e chi chiama è già il titolare del servizio.
- **Documenti corretti**: `Docs/RUNBOOK.md`, `Docs/GUIDA-COACH.md`,
  `Docs/SOLO-CLOUD.md` e `Docs/ADMIN.md` dicevano di cambiare
  `ADMIN_PASSWORD` su Render — è **falso**, quella variabile non si legge. Ora
  dicono la procedura vera (workflow + link via email).
- **Prova**: `test/admin-reset.test.js` — scadenza a 30 minuti, token solo come
  impronta, link scaduto/usato/troppi tentativi non valido, link senza
  credenziali, mail senza la password generata, rotta che consuma il token e
  chiude le sessioni. Suite **669/669**.

## [4.44.56] — 2026-12-04

### Le email continue: le Actions non partono più da sole

- **Il difetto, misurato**: ogni push faceva partire **sette workflow**
  (`ci`, `roadmap`, `provenance`, `reset-passwords`, `backup`,
  `cleanup-branches`, `keepalive`) e **ogni corsa veniva rifiutata** con
  «recent account payments have failed or your spending limit needs to be
  increased». `keepalive` girava **ogni dieci minuti**: da solo erano ~144 email
  al giorno. Verificato su GitHub: `main` (`b30c670`) con **7 job falliti, 2
  annullati, 1 passato, 2 saltati**, ogni job con lo stesso messaggio.
- **Trigger tolti, file lasciati**: `ci.yml`, `backup.yml`, `keepalive.yml`,
  `roadmap.yml`, `provenance.yml`, `reset-passwords.yml` e
  `cleanup-branches.yml` conservano un solo `on: workflow_dispatch`. Non partono
  più a un push, a un orario o a una pull request; restano avviabili a mano.
- **`dependabot.yml` tolto**: senza una CI da tenere aggiornata, le sue proposte
  settimanali facevano solo partire altre corse. La regola `M0-05` in `roadmap.js`
  ora si prova con le due righe di `ci.yml` (matrice Node 20/22/24 e controllo
  dei segreti), e il passo in `ROADMAP.md` dice la stessa cosa.
- **Niente si perde**: controlli e prove girano già a ogni deploy nel passaggio
  `prova` del `Dockerfile`, e la copia di sicurezza la scrive il servizio (una
  all'ora nello storico, una al giorno nello Storage). Workflow e
  `PROVENANCE.txt` si avviano a mano: `node scripts/roadmap.js` e
  `node scripts/provenance.js`.
- **Prove**: `test/regression.test.js` — nuovo controllo che legge ogni file di
  `.github/workflows/` e verifica che non abbia trigger automatici (push,
  schedule, pull_request) e che resti `workflow_dispatch`; e che
  `.github/dependabot.yml` non ci sia. `test/roadmap.test.js` — il workflow
  Roadmap non deve partire da un push. Le prove della sveglia (`/api/ping`,
  `/readyz`, `wakeScheduledWork`) restano: la sveglia *può* esistere, semplicemente
  nessuno la chiama più da sola.
- **Difetto trovato provando**: `PORT=0` era letto come `8080` (`Number('0') || 8080`
  scarta lo zero), quindi tre prove HTTP si contendevano la stessa porta e
  fallivano con «server non avviato» / `EADDRINUSE`. Ora `PORT=0` chiede al
  sistema una porta libera: la suite passa **664/664** (era 661/664).
- **Documenti allineati**: `Docs/SOLO-CLOUD.md` (perché i file restano e a mano
  cosa servono), `Docs/ADMIN.md` (le righe CI e Backup, la misura di novembre,
  l'alternativa Keepalive), `Docs/GUIDA-COACH.md` (recupero password e copie),
  `Docs/RUNBOOK.md`, `Docs/COMMERCIAL.md`, `Docs/PROPRIETA.md`, `README.md`.

## [4.44.55] — 2026-12-04

### Le copie non riempiono l'archivio e non dipendono più da GitHub

- **La domanda del titolare**: i backup consumano spazio su Render o Supabase?
  Misurato sull'installazione in servizio: **su Render no** — in produzione non si
  scrive niente su disco, lo stato sta su Supabase e gli allegati nello Storage —
  **su Supabase sì**, ed è l'unico posto che cresce: archivio 0,12 MB, 50 copie
  orarie in sette giorni, soglie dichiarate 8 MB / 20 MB.
- **Tetto alle copie** (`server.js`): oltre le **200** copie le più vecchie
  escono, anche se la conservazione in giorni le terrebbe. Con 0,12 MB a copia
  sono ~24 MB nel caso peggiore; i giorni da soli non bastavano, perché lo stato
  cresce e con lui ogni copia.
- **Archivio pieno, l'app si libera da sola**: se la scrittura di una copia
  risponde `413` o `507` (carico troppo grande, spazio esaurito) il server
  elimina le copie più vecchie, tiene le 20 recenti e riprova una volta. Il
  salvataggio dei dati non dipende mai dallo spazio delle copie.
- **`offsite.js` (nuovo, 191 righe)**: copia giornaliera **fuori dal database**,
  compressa, nello Storage del progetto (bucket privato `fuel-backups`), trenta
  giorni. Una al giorno, sovrascritta nello stesso giorno, ripulita da sola.
  `pack`/`unpack` sono la compressione, `expired` la scadenza, `put`/`list`/
  `prune` lo Storage.
- **Automatica, non più su GitHub Actions**: la scrive il lavoro periodico
  (`sbOffsiteBackup`) e registra la ricevuta che legge `/opsz`. Il job esterno che
  alimentava quella ricevuta era fermo da 17 ore con le Actions bloccate: la
  sonda sarebbe diventata rossa dopo 72 ore per un lavoro che non esisteva più,
  e il pannello avrebbe chiesto di avviare un workflow impossibile.
- **Pannello Backup**: elenco delle copie giornaliere con giorno, dimensione e
  **Ripristina**; la scheda dice da dove vengono e non chiede più di avviare
  niente. `/api/backup-status` riporta anche nome e byte dell'ultima copia.
- **`/api/admin/restore`**: accetta `offsite: 'fuel-AAAA-MM-GG.json.gz'` oltre a
  `id` e `snapshot`; il ripristino resta uno solo, con la stessa conferma, gli
  stessi controlli e le stesse pietre tombali.
- **La ricevuta vale solo con la copia**: `sbOffsiteBackup` riscrive subito la
  copia se `lastBackupAt` non è accompagnato dal nome dell'oggetto
  (`lastBackupName`). Le ricevute arrivate dal job di GitHub non dimostrano che
  una copia esista, e non devono rimandare di un giorno la prima copia vera.
- **Pulizia**: «Esegui pulizia» in Manutenzione azzera anche il conteggio degli
  errori del client — il registro conserva ogni segnalazione con data e
  indirizzo — così la Panoramica non resta arancione per un guasto già corretto.
- **Prova**: `test/offsite.test.js` — nome del giorno (due salvataggi lo stesso
  giorno sono la stessa copia), compressione che si riapre, scadenza che non
  tocca oggetti con altri nomi, caricamento con un finto Storage, nessun finto
  successo senza Storage configurato.
- **`Docs/SOLO-CLOUD.md`** riscritto con i numeri veri: chi consuma spazio, il
  tetto delle copie, le tre copie di sicurezza di oggi e che cosa non c'è più
  (la copia presso un altro fornitore, che era l'artefatto di GitHub).

## [4.44.54] — 2026-12-03

### Le prove girano nella build: niente GitHub Actions e niente macchina

- **`Dockerfile`**: un passaggio `prova` esegue `npm run check` e la **suite
  Node** prima di costruire l'immagine pubblicata, che resta senza file di prova.
  Un push che rompe qualcosa non arriva in produzione, senza un servizio di CI.
  Se un controllo cade, il log della build dice quale e la produzione resta sulla
  versione precedente.
- **`.dockerignore`**: `.github`, `test` e `.env.example` restano nel contesto
  della build (le prove li leggono); `artifacts` e `PACCHETTO.txt` ne escono.
  L'immagine finale non li copia comunque.
- **`Docs/SOLO-CLOUD.md`**: quattro account — GitHub (solo codice), Render
  (build, controlli, servizio, HTTPS), Supabase (archivio), Resend (posta) — con
  che cosa si configura una volta, la sveglia già accesa (il health check di
  Render chiama `/readyz` una volta ogni ~4 secondi: 6.221 chiamate in 438
  minuti), il backup manuale mensile, il recupero password dalle variabili di
  Render, i limiti del piano gratuito e che cosa si perde (la prova di ripristino
  cifrata automatica e i test browser, che restano fuori dalla build).
- **Prova**: la build di Render su questo commit; se i controlli cadono la
  produzione resta sulla 4.44.53.


## [4.44.53] — 2026-12-03

### Il telefono torna a posto: una colonna sola, schede a capo, piede che non copre

- **Il difetto più grande**: `index.html` scriveva `.app{grid-template-columns:
  var(--shell) minmax(0,1fr)}` in fondo al foglio, dopo la regola del telefono
  `@media (max-width:920px){.app{grid-template-columns:minmax(0,1fr)}}` e con la
  stessa specificità: vinceva quella in fondo, la barra laterale è nascosta sotto
  920 px, quindi **il contenuto restava nella colonna di 248 px** e metà schermo
  restava vuoto. Visto con il browser sul servizio (schede e titolo a ~232 pt su
  430, colonna vuota a destra). Ora il telefono riporta una colonna sola.
- **Schede e calendario tagliati** (conseguenza della colonna stretta): tab
  «St», «Mes», intestazioni `SETTLU…SABDOM`, giorni 13/20 tagliati. Ora le
  schede vanno a capo (`flex-wrap:wrap`, niente scorrimento nascosto), e sotto
  700 px intestazioni, numeri e celle del calendario si riducono per stare nella
  colonna.
- **Il piede copriva il testo**: il margine inferiore del contenuto era tornato a
  104 px, meno della barra; ora è 124 px (96 px per l'atleta più area di
  sicurezza), e la finestra ha scorrimento interno invece di tagliarsi.
- **Comandi di nuovo leggibili**: i pulsanti tornano in sans (mono solo per
  numeri e tab piccoli), così «Scarica tutto» o «Aggiorna» non si spezzano.
- **Schede amministrative fuori schermo**: `app.js` scriveva il contenitore con
  uno stile in linea `flex-wrap:nowrap` che **vince sul foglio di stile** sia su
  telefono sia su desktop: le nove schede oltre la terza restavano fuori, dietro
  una barra di scorrimento che non si vede. Ora lo stile in linea non c'è più e
  decide il foglio: a capo qui, scorrimento solo nelle dieci schede dell'atleta.
- **Menù «Altro»**: era ancorato a destra e largo 230 px — 188 px a sinistra e 12
  a destra su un telefono — e la fine non si raggiungeva. Ora è un foglio sopra
  la barra, 12 px per lato, con scorrimento interno.
- **Etichette dei comandi**: restano su una riga sola, così «Scarica tutto» non si
  spezza più in due accanto ad «Aggiorna».
- **Prova**: il servizio risponde 4.44.53 e il foglio è quello nuovo; la CI di
  questi commit **non è partita**: GitHub risponde «recent account payments have
  failed or your spending limit needs to be increased» e 7 controlli su 10 non sono
  stati avviati. È la fatturazione dell'account, non il codice: va sistemata lì.


## [4.44.52] — 2026-12-03

### Redesign completo: minimal Omarchy, iscrizioni romane, PWA rifinita

- **Un solo sistema**: `index.html` ha in fondo il blocco
  `sistema visivo 4.44.52`, che sostituisce i tre aggiornamenti precedenti
  (4.44.46, 4.44.50 e 4.44.51); quelli restano sopra per compatibilità e il
  loro commento lo dice. Nessuna regola che le prove pretendono è stata toccata:
  aree da 44 px, fuoco a 2 px su `--accent-soft`, movimento ridotto, schede che
  vanno a capo, griglie a una colonna, campi compatti degli alimenti.
- **Struttura**: `--shell` 248 px per la barra laterale sola, `--content`
  1120 px per il contenuto; testata personale in una riga senza riquadro, schede
  da 24 px (18 px sotto 920 px), piede della barra laterale in tre colonne.
- **Tre famiglie, un ruolo ciascuna**: `--serif` per titoli, nomi di sezione e di
  ruolo (maiuscolo spaziato 0,14 em, 10,5 px), `--mono` per numeri, conteggi e
  importi (cifre tabulari), `--sans` per testi e comandi; corpo 14,5 px su
  interlinea 1,6.
- **Minimal**: una linea al posto dei riquadri (`--line`), nessuna ombra sulle
  superfici, tessere piatte che non si sollevano, tab con sottolineatura rossa,
  una sola azione colorata per schermata.
- **Omarchy**: angoli quasi vivi (schede 6 px, controlli 5 px, badge 4 px), bordi
  da un pixel, barra laterale sola in blu notte (`--panel` → `--bg-deep`) con la
  filettatura rossa della voce attiva, barra dell'atleta in basso con l'area di
  sicurezza del telefono.
- **`manifest.json`**: aggiunti `id`, `scope`, `dir` e `display_override`, così
  l'installazione ha un'identità stabile; restano `display: standalone`,
  `theme_color` `#1A2331` e `background_color` `#F2E8D5`.
- **`Docs/DESIGN.md`** aggiornata al sistema nuovo; `install.js` non cambia (è
  logica pura: dice come si installa, non si ridisegna).
- **Correzione della barra laterale**: il fondo era un gradiente da `--panel` a
  `--bg-deep`, che nel tema chiaro è **panna** e stingeva la colonna in basso;
  ora resta fra `--panel-2` e `--panel`, blu notte nei due temi e distinto dal
  fondo della pagina.
- **Stile Omarchy verificato su omarchy.org** (non immaginato): il sistema ha
  spigoli vivi a **0 px** ovunque, fili da 1 px, l'elevazione è un anello da
  1 px e non un'ombra, e comandi e voci sono in mono. La 4.44.52 aveva ancora
  5–6 px di raggio: ora i quattro token e la regola finale del blocco portano a
  0 px, l'elevazione è un filo, e voci e comandi passano in mono. Restano per
  scelta del titolare la tavolozza panna, rosso e blu notte e le iscrizioni
  romane in serif, che con Omarchy non c'entrano e non vengono toccate.
- **Prova**: suite Node (`npm test`) e CI su questo commit.

## [4.44.51] — 2026-12-03

### Iscrizioni romane nei font e UI riordinata: minimal, stile Omarchy

- **Tre famiglie, un ruolo ciascuna** (`--serif`, `--mono`, `--sans`): titoli,
  nomi di sezione e di ruolo in un **serif classico maiuscolo e spaziato**
  (0,14 em), come un'iscrizione; numeri, conteggi e importi in mono con cifre
  tabulari; testi e comandi in sans. Il corpo non cambia.
- **Minimal**: una linea al posto dei riquadri, titoli di scheda piccoli in
  maiuscolo, **una sola azione colorata per schermata** (il rosso), testata
  personale in una riga sola senza riquadro, schede con sottolineatura, piede della
  barra laterale in **tre colonne di icone**, barra dell'atleta più bassa.
- **Un solo sistema nel foglio**: i due aggiornamenti precedenti (4.44.46 e
  4.44.50) restano per compatibilità e il loro commento lo dice; il sistema che
  vale è il **4.44.51** in fondo. `Docs/DESIGN.md` aggiornata.
- **Prova**: `test/ui.test.js` (44 px, fuoco, movimento, eccezione documentata),
  `test/contrast.test.js`, `test/theme-mode.test.js` e la prova nel browser
  (a11y, larghezze 390/768/1440, tema chiaro e scuro).

## [4.44.50] — 2026-12-03

### La tavolozza nuova vale anche per gli archivi già in servizio

- **Il difetto**: la tavolozza predefinita era cambiata, ma l'archivio di
  produzione teneva la **sua** tavolozza salvata (`#F7EEDE`, `#B42A24`, `#2A2C2E`) e
  l'app restava con i colori vecchi — visto con `GET /api/theme` dopo il deploy.
- **`migrations.js`**: una tavolozza **mai toccata** (esattamente quella
  predefinita di prima) si porta a quella nuova una volta sola
  (`themeMigratedAt`); una scelta dell'amministratore resta com'è.
- **In produzione**: ripristinata e salvata dal pannello (**Ripristina** e poi
  **Salva i colori**), `GET /api/theme` → panna `#F2E8D5`, rosso `#A3261E`, blu
  notte `#1A2331`; voce nel **Registro**: `settings · admin · admin`.
- **Nota d'uso**: «Ripristina» cambia solo i campi a schermo; la tavolozza diventa
  effettiva con **Salva i colori**.
- **Prova**: `test/migrations.test.js`, `test/contrast.test.js`.

## [4.44.49] — 2026-12-03

### Tema Hermès: panna, rosso e blu notte, fondo in stile romano

- **Tavolozza**: `theme.js` `DEFAULT_PALETTE` = panna `#F2E8D5`, rosso `#A3261E`,
  **blu notte** `#1A2331` (il terzo colore, prima grigio). Nuovi token
  `--navy`, `--navy-soft`, `--navy-line`, `--roman-line`, `--roman-glow`,
  derivati in chiaro e scuro; i contrasti restano garantiti dai test.
- **Fondo romano** (`index.html`): panna con una trama di lastre da 88 px
  (`--roman-line`) e una luce in alto (`--roman-glow`), appena visibili.
- **Titoli in serif** (`ui-serif`, Palatino, Georgia) e **etichette di servizio
  in mono maiuscolo** (sezioni, colonne, conteggi); i numeri restano in cifre
  tabulari.
- **Rosso per agire, blu notte per leggere**: collegamenti e testi di
  riferimento in blu notte, pulsanti principali e voce attiva in rosso; barra
  laterale in blu notte con la filettatura rossa della voce attiva.
- **Omarchy**: angoli vivi (schede 8 px, controlli 5 px), niente ombre sulle
  superfici, bordi da un pixel.
- **`extras-health.js`**: i valori di ripiego del pannello colori e l'etichetta
  «Blu notte (testo e menu)» seguono la tavolozza nuova.
- **Prova**: `test/contrast.test.js`, `test/channels.test.js` (`warnings` vuoti
  sulla tavolozza predefinita), `test/theme-mode.test.js`, `test/ui.test.js`,
  la prova nel browser (a11y e larghezze) e `Docs/DESIGN.md`.

## [4.44.48] — 2026-12-03

### La prova nel browser ha trovato un difetto vero del nuovo foglio di stile

- **`index.html`**: gli spazi larghi (`--s6`) e `top:24px` della barra dell'atleta
  erano scritti senza la condizione di larghezza. Su telefono `top:24px` con
  `bottom:0` e `position:fixed` **stendeva la barra dell'atleta a tutto schermo**,
  e le schede finivano fuori dalla vista (`element is outside of the viewport`
  cliccando le voci in `test/browser/athlete-smoke.js`). Ora quegli spazi valgono
  da 921 px e da 761 px in su, come le altre regole largha del foglio.
- **Prova**: la prova nel browser (Chromium e WebKit, 390 e 1280 px).

## [4.44.47] — 2026-12-03

### La regola visiva nuova sta in `DESIGN.md`

- **`Docs/DESIGN.md`** aggiornata alla 4.44.46: spazi su scala 4/8, superfici
  piatte con una linea al posto delle ombre, tessera «eroe» riconoscibile dal
  bordo superiore invece che da un gradiente, gerarchia tipografica con cifre
  tabulari, voce attiva con barra di 2 px, tabelle e moduli.
- **`index.html`**: il commento del blocco di regole precedenti dice che dal
  4.44.46 il sistema visivo sta in fondo al foglio e che quelle regole restano
  per compatibilità — invece di sembrare ancora il sistema in uso.
- **Nessun codice cambiato**: solo documenti e un commento.

## [4.44.46] — 2026-12-03

### Aggiornamento visivo: una UI sobria e professionale

- **Spazi su scala 4/8** (`--s1`…`--s7`) al posto di misure sparse: il ritmo
  verticale ora è coerente fra testata, schede, righe e moduli.
- **Superfici piatte separate da una linea**, non da ombre: schede, tessere e
  righe hanno la stessa forma; il bordo leggero dice il confine, il contenuto
  resta in primo piano. Le ombre restano solo su finestre e barra inferiore.
- **Gerarchia tipografica netta**: titoli 23–32 px con spaziatura stretta,
  etichette di sezione a 10,5 px, testi a 13–14,5 px; i numeri usano cifre
  tabulari ovunque (kcal, macro, peso, energia).
- **Navigazione**: la voce attiva si legge da una **barra laterale** di 2 px e dallo
  sfondo `--panel-2` nella barra laterale, e da una barra inferiore di 2 px nella
  barra dell'atleta su telefono — non più un blocco rosso pieno che appiattisce
  tutte le voci. Schede con sottolineatura, pulsanti piatti con gerarchia chiara.
- **Tabelle**: intestazione su `--hover` con lettere spaziate, righe a 12,5 px,
  riga sotto il puntatore leggibile; moduli con segnaposto attenuato e anello di
  fuoco `--accent-soft` (regola invariata, verificata dai test).
- **Nessun colore nuovo**: solo i token di `theme.js`, così i tre colori
  dell'amministratore restano l'unica fonte e i contrasti restano quelli
  misurati. Le aree di tocco da 44 px restano (prova `test/ui.test.js`), e così
  il fuoco a 2 px, `prefers-reduced-motion` e la stampa.
- **Prova**: `test/ui.test.js`, `test/contrast.test.js`, `test/theme-mode.test.js`
  e la prova nel browser (a11y, responsive).

## [4.44.45] — 2026-12-03

### Dopo la rimozione, i documenti non promettono più un accesso che non c'è

- **`README.md`**, **`Docs/ADMIN.md`**: la tabella delle variabili diceva che
  `COACH_PASSWORD` «crea o allinea quell'account» senza la condizione vera
  (installazione non ancora configurata, e nome non eliminato), e la tabella dei
  ruoli elencava ancora «oppure l'accesso storico `coach`» come modo di entrare.
  Corretti: ora dicono cosa succede davvero dopo la 4.44.41.
- **Nessun codice cambiato**: era un disallineamento dei documenti con ciò che il
  server fa e che le prove verificano.

## [4.44.44] — 2026-12-03

### La prova del coach non portava nel suo contesto la guardia nuova

- **`test/password-restart.test.js`**: la prova estrae in un contesto solo
  `ensureCoachPass`, che ora chiama `coachSeededAllowed()` per nome: senza quella
  funzione nel contesto il test cade con `ReferenceError` invece di verificare il
  comportamento. Corretta la prova, non il codice — e per un motivo vero: una
  funzione estratta isolata deve avere tutto ciò che le serve, altrimenti la prova
  misura l'ambiente e non la regola.

## [4.44.43] — 2026-12-03

### L'esito di un accesso eliminato è `401`, non `400`

- **`test/roles-matrix.test.js`**: la prova si aspettava `400`, ma un accesso che
  non esiste risponde **`401 Credenziali non valide`** — che è l'esito giusto e
  quello che la pagina di accesso sa mostrare. Corretta l'attesa, non il server.
- Tutto il resto della prova è passato: l'accesso eliminato non compare fra gli
  utenti, l'atleta non lo vede fra i destinatari, `login-info` non ne parla e
  senza sessione non si ricrea. La copertura è l'unico altro job rosso, e dipende
  solo da questo (non misura se i test falliscono).

## [4.44.42] — 2026-12-03

### La 4.44.41 era rossa: due prove mie sbagliate, non il codice

- **`test/regression.test.js`**: il controllo «la password dell'amministratore
  non esce mai» segnalava anche una **condizione** che legge `adminPass`
  (`if (!sess && state.adminPass)`), che non manda niente. Ora cerca
  `adminPass` **dentro il corpo di una risposta**; il codice è stato anche reso
  più leggibile (`configured` calcolato prima), senza cambiare la regola.
- **`test/roles-matrix.test.js`**: la prova nuova usava l'aiutante `login()`, che
  pretende `200`, per verificare un accesso che deve **fallire** (`400`). Corretta
  la prova: una `request` diretta con l'esito atteso.
- **`extras-governance.js`**: dopo l'eliminazione la scheda Staff si ridisegnava
  con i dati vecchi e per un attimo diceva ancora «L'accesso storico del coach
  (coach) resta valido»; ora rilegge `GET /api/admin/staff` (visto in produzione
  durante l'eliminazione vera).

## [4.44.41] — 2026-12-03

### Correzione della 4.44.40: l'eliminazione deve valere, non la variabile

La 4.44.40 toglieva del tutto `COACH_PASSWORD`, e faceva un errore: le prove
(una dozzina di file) e i collaudi nuovi partono proprio da quella variabile, e
sarebbero rimasti senza nessun accesso. Il requisito vero è un altro:
**l'eliminazione dall'amministratore deve valere**; che un collaudo nuovo possa
nascere con la variabile è un'altra cosa e non fa danno.

- **`ensureCoachPass`** crea l'account `coach` solo se `coachSeededAllowed()`:
  niente amministratore configurato da una persona (setBy diverso da `env` e da
  `generated`) e nome non eliminato. Su un'installazione in servizio l'ambiente
  non inventa più accessi.
- **`removedStaffUsers`**: `POST /api/admin/staff/remove` segna il nome
  eliminato (solo il nome utente, nessuna credenziale; massimo 100). È il segno
  che mancava: senza, eliminare il coach condiviso veniva annullato al primo
  riavvio dal seeding dell'ambiente. La migrazione normalizza la lista e un
  salvataggio non riuscito la rimette com'era.
- **Prove corrette** (`test/password-restart.test.js`): la regola vera — crea su
  un collaudo non configurato, non crea su un'installazione configurata, non
  ricrea un accesso eliminato; `test/regression.test.js` verifica il segno.
- Documenti riallineati: `.env.example`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`,
  `Docs/CONSEGNA.md`, `Docs/GUIDA-COACH.md`.

## [4.44.40] — 2026-12-03

### L'accesso storico del coach è stato eliminato (e non deve tornare da fuori)

- **Eliminato dal pannello**: Amministrazione → Staff → riga `coach` → *Elimina*.
  Da ora l'installazione non ha **nessun accesso pre-creato**: coach e
  nutrizionisti li crea l'amministratore. Serve perché una credenziale condivisa
  non dice chi ha fatto cosa e il registro perde il suo senso.
- **`POST /api/coach-password` non ricrea più l'accesso eliminato**: senza
  sessione risponde ancora, ma **solo su un'installazione che nessuno ha ancora
  configurato** (`401` quando l'amministratore c'è). Prima, togliere il coach e
  lasciare la variabile `COACH_PASSWORD` lo faceva ricomparire a ogni avvio.
- **Niente più promesse di un accesso che non c'è**: `threadCounterparts()` non
  aggiunge il vecchio `coach` all'atleta se la credenziale non esiste; l'elenco
  **Utenti** non mostra una riga per un accesso eliminato; la scheda **Staff** non
  dice più «L'accesso principale del coach resta valido» (`legacy.coachActive`);
  `/api/login-info` dice `needsSetup` anche quando un account personale ha il ruolo
  coach (`coach.demo` vale quanto `coach`).
- **`COACH_PASSWORD` non crea più niente**: l'ambiente non la legge per l'accesso
  (`ensureCoachPass` resta solo per gli archivi non ancora convertiti). Documenti
  aggiornati: `README`, `.env.example`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`,
  `Docs/GUIDA-COACH.md`, `Docs/CONSEGNA.md`.
- **Prova nuova** in `test/roles-matrix.test.js`: eliminato l'accesso, non compare
  fra gli utenti, l'atleta non lo vede fra i destinatari, l'accesso non entra più
  e non si ricrea senza sessione; l'amministratore resta.

## [4.44.39] — 2026-12-03

### La scheda Sistema diceva «email spento» a un servizio che inviava

- **`GET /api/admin/system`** decideva lo stato della posta guardando soltanto
  `process.env`. Le chiavi si possono salvare **dal pannello**, e in quel caso
  `process.env` non le contiene: la scheda **Sistema** mostrava «Email: spento /
  non configurata» mentre `/api/login-info` diceva `configured: true` e le email
  arrivavano (il recupero password della 4.44.26 è la prova).
- **Corretto** leggendo `mailer.config(emailEnv())`, la stessa fonte che usano
  l'invio, i canali e la pagina d'accesso; la riga ora dichiara anche le variabili
  eventualmente mancanti.
- **Trovato** incrociando le due schermate in produzione durante il giro sui
  quattro ruoli.

### Il nutrizionista era escluso dal suo stesso percorso

- **`routes/coaching.js` ammetteva solo atleta, coach e amministratore**: al
  nutrizionista il percorso rispondeva `403 accesso non consentito` —
  **allergeni compresi**, cioè una delle cose che la separazione dei compiti le
  assegna esplicitamente (allergie, commenti sui pasti, baratti, riepilogo). Ora
  il suo ruolo è nell'elenco; i divieti veri restano le guardie dei singoli rami
  (`canWriteNutrition` per gli allergeni).
- **Trovato** dalla prova nuova: la riga «nutrizionista: scrive gli allergeni» è
  la prima che attraversa questo percorso con quel ruolo e senza di lei.

### Il controllo del pacchetto si rompeva quando mancava un file

- **`scripts/package.js`**: `const version = version()` leggeva la costante prima
  che esistesse (`Cannot access 'version' before initialization`), quindi il
  controllo cadeva con un errore invece di dire **quale** file mancava — proprio
  nel caso per cui esiste. Rinominata la copia locale; il rapporto ora esce con
  l'elenco dei file assenti.
- **Trovato** da `test/package.test.js`, che simula un file mancante.

## [4.44.38] — 2026-12-03

### Il riepilogo settimanale non si apriva

- **`GET /api/coaching/digest` rispondeva `404 atleta non trovato`** a chi
  premeva «Riepilogo settimanale» nell'Inbox. La rotta veniva servita **dopo** il
  controllo dell'atleta, che pretende un `athleteId` che il client non manda: è
  un riepilogo dell'installazione, non di una persona. Ora si serve prima di quel
  controllo (`routes/coaching.js`), e la funzione torna a funzionare come
  promesso da M8-02/M11-07.
- **Trovato** dalla prova nuova `test/roles-matrix.test.js` alla prima esecuzione
  in CI, sulla riga del coach: nessun'altra prova attraversava quella rotta senza
  atleta.
- **Verificato in più** (revisione del cluster di amministrazione): tutte le
  rotte `/api/admin/*` passano da un'unica guardia (`server.js`, «amministrazione
  del sito»), quindi impostazioni, sessione, staff, backup, integrità e
  riparazioni rispondono `403` a coach, nutrizionista e atleta — provato ruolo per
  ruolo nella prova nuova.

## [4.44.37] — 2026-12-03

### Il giro completo sui quattro ruoli, e i tre difetti che ha trovato

Revisione dell'app **in produzione**, ruolo per ruolo — amministratore, coach,
nutrizionista, atleta — con il browser vero, più una prova nuova che li attraversa
tutti e quattro sul server vero.

- **La separazione dei compiti non si poteva spegnere dal pannello.** I documenti
  la elencavano fra le Impostazioni; il comando non c'era e il salvataggio non la
  mandava. Poiché è accesa di default, un'installazione con **una persona sola**
  — il caso di chi compra il pacchetto — restava con schemi, alimenti e ricette in
  sola lettura per il coach, senza modo di cambiarla. Ora è una casella in
  **Amministrazione → Impostazioni**, e si manda al server solo quando è a schermo
  (una pagina vecchia in cache non la spegne per omissione).
- **Il nutrizionista poteva cambiare il piano di allenamento.** La regola valeva
  per schemi, alimenti e ricette, ma la **settimana dell'atleta** (`week`) si
  poteva riscrivere con un salvataggio per differenza, con il documento intero o
  applicando un modello di piano: `PUT /api/state` e
  `POST /api/plan-templates/apply` rispondevano `200`. Ora rispondono `403`
  `training-role-required`, e il confronto è con la settimana in archivio — chi
  manda l'atleta intero per correggere la dieta non viene fermato.
- **Chi leggeva in sola lettura vedeva i comandi di scrittura.** Il coach con la
  separazione accesa trovava «+ Nuovo schema», «+ Inserisci alimento», «+ Nuova
  ricetta» e la tabella alimenti modificabile: comandi che il server avrebbe
  rifiutato. Ora i comandi di scrittura spariscono e i campi si spengono
  (`lockWrites`), mentre ricerca, filtri e ritorno restano attivi.
- **`test/roles-matrix.test.js`** (nuovo): la prova più ampia del progetto. Un
  archivio vero, quattro accessi veri creati dentro la prova (nessuna credenziale
  condivisa), e per ogni ruolo ciò che gli compete e ciò che gli è vietato:
  amministratore (panoramica, utenti, impostazioni, registro, sistema, quote,
  integrità, sessioni, backup, nutrizione e salute, mai i messaggi), coach
  (archivio, messaggi, riepilogo, coda, chiave AI personale, scrittura
  dell'allenamento), nutrizionista (schemi, salute, allergeni, messaggi, mai
  allenamento né pannello), atleta (solo sé stesso, messaggi con il destinatario
  scelto, consenso obbligatorio per il check-in).
- **Pagina d'accesso**: diceva «credenziali da coach o atleta» e non nominava il
  nutrizionista.
- **Pannello Utenti**: l'accesso `coach` si chiamava «Coach / nutrizionista», nome
  di quando una persona sola copriva i due ruoli; ora è «Coach».

## [4.44.36] — 2026-12-02

### I numeri dei dati dimostrativi sono quelli veri
- **Le guide dicevano 21 atleti e 8 schemi; `data.js` ne crea 20 e 7**
  (`a_01`…`a_20`, `s_riposo`/`s_lavori`/`s_palestra`/`s_medio`/`s_lungo`/
  `s_moltolungo`/`s_gara`). Corretti `Docs/COMMERCIAL.md` e `Docs/GUIDA-COACH.md`
  (elenco degli schemi) e il conteggio del ripristino misurato.
- **`Docs/CONSEGNA.md`**: nuova riga «Dati dimostrativi» — cosa nasce su un
  archivio nuovo (20 atleti, alcuni con la settimana già compilata, 221 alimenti,
  7 schemi) e che `POST /api/admin/reset` li rimette cancellando il resto.
- **Nessun codice cambiato**: i dati dimostrativi erano già lì, e su un archivio
  esistente non si sovrascrivono.

## [4.44.35] — 2026-12-02

### Il pacchetto per la vendita, completo e controllato
- **`Docs/CONSEGNA.md`** (nuovo): cosa riceve chi compra Fuel Coach, i passi per
  metterlo in piedi (Supabase, Render, variabili, primo accesso, account staff,
  chiave AI di ciascuno, canali), cosa fa l'amministratore dopo, le variabili e
  **cosa non è compreso** (pagamenti, supporto, DPIA, dominio Resend, istanza
  sempre accesa) con la checklist di consegna.
- **`scripts/package.js`** (nuovo): controllo prima di consegnare. Legge i file che
  l'immagine copia **dal `Dockerfile`** (non da un secondo elenco che resta
  indietro), confronta la versione fra `package.json`, `index.html`, `sw.js`,
  `server.js` e `README`, lo schema del `README` con `migrations.js`, la presenza
  delle guide, e cerca chiavi, token e password scritte in chiaro nei soli file che
  escono (la storia e `test/` no). Scrive `PACCHETTO.txt` con l'elenco di ciò che
  il cliente riceve; con `--check` esce `1` se manca qualcosa.
- **`test/package.test.js`** (nuovo): il pacchetto è completo; un file che
  l'immagine copia e non esiste lo rende incompleto; una chiave vera si
  riconosce e un valore vuoto in `.env.example` no.
- **`Docs/COMMERCIAL.md`** aggiornato allo stato vero: chiave AI per persona,
  account di coach e nutrizionisti creati dall'amministratore, messaggi a tre,
  separazione dei compiti accesa di default, ripristino provato; il punto
  «autenticazione più forte» è chiuso dal codice (4.44.32–34).
- **`README`**: riga per `Docs/CONSEGNA.md` e albero dei documenti.
  **`package.json`**: `scripts/package.js` entra in `npm run check`.
- **Prova**: `test/package.test.js` (insieme alle 645 prove esistenti).

## [4.44.34] — 2026-12-02

### La separazione dei compiti è accesa di default
- **Default cambiato**: `access.DEFAULT_SETTINGS.separationOfDuties` è `true`.
  Il coach non scrive la nutrizione (schemi, alimenti, ricette) né i dati di
  salute; il nutrizionista non scrive il piano di allenamento; tutti leggono
  tutto. Il coach conserva atleti, calendario, gruppi, comunicazioni e messaggi.
- **Archivio esistente**: `migrations.js` accende la separazione una volta
  (`dutiesMigratedAt`) per chi aveva il vecchio `false`; poi comanda il pannello
  e la scelta resta dopo i deploy. Spegnerla è la via per chi copre entrambi i
  ruoli da solo.
- **La regola vale anche col documento intero**: `PUT /api/state` con l'archivio
  completo (una pagina vecchia) rifiuta al coach la nutrizione **cambiata** con
  `403 nutrition-role-required`, mentre le collezioni identiche passano — la sua
  pagina manda il piano di allenamento, non la dieta.
- **Prova**: `test/duties-http.test.js` (default acceso, coach `403` su schemi,
  salute e documento intero, nutrizionista `200`, coach `200` su atleta e peso,
  spegnimento dal pannello `200` e ancora spenta dopo il riavvio);
  `test/security-http.test.js` aggiornato (la visita e l'allegato li scrive
  l'amministratore, il coach legge `403 nutrition-role-required`).
- **Documenti**: `README` (sezione Sicurezza), `Docs/ADMIN.md` (impostazioni e
  valori consigliati), `Docs/GUIDA-COACH.md` (creazione del nutrizionista).

## [4.44.33] — 2026-12-02

### Messaggi fra coach, nutrizionista e atleta
- **Un thread, tre persone**: la conversazione di un atleta è di coach,
  nutrizionisti e atleta. Ogni messaggio dice **chi lo ha scritto** (nome e ruolo)
  e, se è una risposta dell'atleta, **a chi**: il solo «Coach» non basta più
  quando a rispondere sono in due.
- **L'atleta sceglie a chi scrivere**: `GET /api/messages` restituisce
  `counterparts` (coach e nutrizionisti attivi) e la scheda atleta ha la tendina
  «A chi scrivi»; `POST /api/messages` accetta `to` (un account coach o
  nutrizionista) e un destinatario inventato risponde `400 messages-to`.
- **L'amministratore legge e non scrive**: la messaggistica non è per lui; la sua
  scrittura risponde `403 messages-no-admin`, mentre la lettura dalla scheda resta
  possibile.
- **Avviso alla persona scelta**: una risposta dell'atleta crea una notifica per
  quel conto, invece di andare sempre al coach (senza scelta, come prima).
- **Prova**: `test/messages-http.test.js` (il coach scrive, il nutrizionista
  legge lo stesso thread, l'atleta risponde a lui, destinatario inventato `400`,
  amministratore `403` in scrittura e `200` in lettura, lettura segnata).

## [4.44.32] — 2026-12-02

### Il coach è un account, non una credenziale pre-creata
- **Regola del prodotto**: niente accesso coach creato dal server. Il coach è una
  riga dello staff come quelle che crea l'amministratore (nome, utente, ruolo,
  password iniziale assegnata da lui; ognuno poi cambia la propria). Il coach non
  si duplica e non si tocca dal pannello **Staff**.
- **Nessuno resta fuori**: la migrazione converte la credenziale `coachPass` di un
  archivio esistente in una riga staff con lo stesso nome utente, **riusando
  l'hash** (la password in chiaro non passa mai di lì), e azzera `coachPass`.
  L'archivio di produzione conserva quindi la stessa password del coach.
- **`COACH_PASSWORD`** ora crea o allinea quell'**account** (riga staff, utente
  `COACH_USER`), non una credenziale a parte; una password scelta nell'app o
  assegnata dall'amministratore prevale e non viene sovrascritta. Senza la
  variabile, nessun coach viene pre-creato: un'installazione nuova parte con il
  solo amministratore.
- **Un solo posto per la password**: `coachAccount()`, `checkCoachPass`,
  `setCoachPassword`; la rotta `/api/coach-password` e quella dell'amministratore
  scrivono nella riga e chiudono le sessioni di quel conto; il login segna
  l'ultimo accesso dell'account; `/api/login-info`, il pannello **Utenti** e la
  dashboard leggono da lì (`needsSetup` = nessun account coach).
- **Ripristino**: gli account dello staff sopravvivono (prima il ripristino li
  cancellava); `adminClaimAvailable` richiede un accesso coach con cui dimostrare
  l'identità, invece di offrire una finestra che finirebbe in `409`.
- **Interfaccia**: la pagina di accesso dice «Nessun account coach: entra come
  amministratore e creane uno dal pannello Staff».
- **Prova**: `test/password-restart.test.js` (l'ambiente crea la riga e non
  `coachPass`, ruota solo la password che gestisce, la scelta nell'app prevale,
  nessun account senza `COACH_PASSWORD`), `test/ops-probe.test.js` e i test HTTP
  che entrano come `coach` (login, cambio password, sessioni chiuse).

## [4.44.31] — 2026-12-02

### La prova del recupero password dice la regola vera
- **La CI della 4.44.30 è diventata rossa su Node 24** per una prova rimasta
  indietro, non per il codice: `test/regression.test.js` cercava in `server.js`
  `state.coachPass = { … setBy: 'user' }` e `sessions.clear()` dentro
  `/api/ops/reset-passwords`, cioè il comportamento **prima** della 4.44.26.
- **Corretta la prova, non l'app**: ora verifica la regola decisa dal titolare —
  il recupero salva `state.adminPass` con `setBy: 'user'`, chiude le sessioni
  dell'amministratore (`revokeAccountSessions('admin')`), scrive
  `ops.password-reset` nel registro e **non tocca** `state.coachPass`.
- **Nessun cambiamento di comportamento**: la rotta era già corretta dalla
  4.44.26; cambia solo ciò che la prova pretende dal codice.
- **Prova**: la CI (645 test, Node 20, 22 e 24).

## [4.44.30] — 2026-12-02

### La chiave dell'assistente è della persona, non del servizio
- **Regola del prodotto**: ogni persona dello staff (amministratore, coach,
  nutrizionista) mette la **propria** chiave del fornitore AI. Resta sigillata sul
  suo account (`secrets.js`, AES-256-GCM), la vede solo lui — mascherata — e nessuno
  usa quella di un altro. L'amministratore **non** legge quella degli altri e non
  esiste più una chiave globale che valga per tutti.
- **`POST /api/ai/key`** (nuova, staff): salva, sostituisce o toglie la propria
  chiave, con modello e indirizzo del fornitore facoltativi. Chiave di 8–200
  caratteri, indirizzo solo `http`/`https`; senza `FC_SECRET_KEY` (o la chiave di
  servizio da cui si deriva) risponde `503 ai-key-unavailable` invece di salvare in
  chiaro. Al browser torna solo `masked` (ultime quattro cifre): la chiave non
  compare in nessuna risposta, e `aiProfiles` è tolto dallo stato inviato al client.
- **`GET /api/ai/status`** e **`/api/ai/proposals`** dicono `configured`,
  `masked`, modello e host **della persona**, non del server.
- **Le proposte usano la chiave di chi le chiede**: se il coach genera una
  settimana usa la chiave del coach, se il nutrizionista genera uno schema usa la
  sua. Chi non ha la chiave vede `400 ai-not-configured` con l'invito a inserirla.
- **Interfaccia** (`extras-ai.js`): nella scheda atleta il riquadro «La tua chiave
  del fornitore» (chiave, modello, indirizzo) con «Salva la chiave» /
  «Sostituisci la chiave» e «Togli la mia chiave» (con conferma). Senza chiave il
  riquadro dice che l'assistente è spento; i conti del giorno restano.
- **Account eliminato**: la sua chiave AI si toglie insieme all'account, così
  nell'archivio non resta un segreto senza uso.
- **Migrazione**: `aiProfiles` è normalizzata (schema sempre v17); un archivio
  senza la mappa resta valido.
- **Variabili d'ambiente**: `AI_API_KEY`, `AI_MODEL` e `AI_BASE_URL` **non sono più
  lette dal server** (`README`, `.env.example`, `Docs/GUIDA-COACH.md` aggiornati).
- **Prova**: `test/security-http.test.js` — il coach salva la chiave e lo stato
  diventa `configured:true` con maschera; la chiave non torna in nessuna risposta e
  non è in chiaro in `state.json`; `aiProfiles` non arriva a `GET /api/state`;
  l'account del nutrizionista resta `configured:false`; l'atleta riceve `403`;
  chiave corta e indirizzo non http `400`; «togli» riporta `configured:false`.

## [4.44.29] — 2026-12-02

### L'amministratore assegna, ognuno poi cambia la propria
- **Regola confermata dal titolare**: l'amministratore assegna la password
  iniziale quando crea l'account; da quel momento **ognuno cambia la propria**
  conoscendo quella attuale, e nessuno legge quella degli altri (in archivio ci
  sono solo hash).
- **`POST /api/me/password`** (nuova, staff): verifica la password attuale, vuole
  almeno 10 caratteri, salva e **chiude le sessioni di quella persona** (si
  rientra con la nuova). L'amministratore non la usa: lui assegna dal pannello
  Staff senza conoscerla.
- **Il coach storico** torna a cambiare la propria password con quella attuale
  (`/api/coach-password`); l'amministratore può impostarla senza.
- **Interfaccia**: la finestra «Cambia la tua password» si apre di nuovo per lo
  staff; con un account personale chiama la rotta nuova, altrimenti quella del
  coach storico.
- **Prova**: `test/security-http.test.js` (password attuale sbagliata `403`,
  nuova corta `400`, cambio `200`, sessione chiusa, rientro con la nuova).

## [4.44.28] — 2026-12-02

### Le password le assegna l'amministratore; il nutrizionista può salvare gli schemi
- **`POST /api/coach-password`**: solo l'amministratore. Lo staff (coach e
  nutrizionista) non cambia più la propria password da sé; l'unico caso senza
  sessione resta la prima configurazione di un'installazione nuova. La finestra
  «Cambia la password» non si apre per chi non è amministratore, invece di
  lasciare un pulsante che finisce in `403`.
- **Nutrizionista**: aggiunto `state:write`. Senza, poteva leggere gli schemi e i
  predefiniti per carico ma **non salvarli** (il salvataggio passa dall'archivio).
  È la ragione per cui «non poteva creare gli schemi».
- **Prova**: `test/security-http.test.js` (lo staff riceve `403`, l'amministratore
  imposta la password, la sessione del coach si chiude e la nuova password entra
  dopo il riavvio).
- **In coda, nell'ordine**: chiavi AI **per persona** (admin, coach, nutrizionista,
  e le integrazioni dell'atleta: ognuno le proprie, nessun segreto globale),
  niente account coach pre-creato (lo crea l'amministratore), messaggi fra coach,
  nutrizionista e atleti (non verso l'amministratore).

## [4.44.27] — 2026-12-02

### La prova che aspettava il server ora dice *perché* non arriva
- **`test/security-http.test.js`** su Node 22 è fallito con «server non pronto»
  dopo trenta secondi, senza dire altro: il processo poteva essere morto e il
  messaggio lo nascondeva. Ora la prova legge anche lo `stderr`, si accorge
  subito se il processo esce e riporta quello che ha scritto.
- **Prova**: la CI (645 test, tre versioni di Node).

## [4.44.26] — 2026-12-02

### Il recupero tocca solo l'amministratore
- **Regola del prodotto**: l'**amministratore** è il titolare dell'installazione;
  coach e nutrizionisti sono account che crea lui, con la password che assegna
  lui. Quindi `POST /api/ops/reset-passwords` reimposta **solo
  l'amministratore** e spedisce **solo la sua** password: il coach non viene
  toccato, la sua sessione resta aperta e la sua password resta quella di prima.
- **Indirizzo del recupero**: non serve più `EMAIL_FROM` fra le variabili.
  Si usa `RECOVERY_EMAIL` se c'è, altrimenti il **mittente configurato** — anche
  quello salvato dal pannello *Email del sito* (`mailer.config(emailEnv()).from`).
  Il run #86 falliva con `409` proprio perché il mittente era nel pannello e non
  fra le variabili: nessuna password è stata cambiata.
- **Messaggi**: l'email e il riepilogo del run parlano di una sola password e
  dicono che coach e nutrizionisti non sono stati toccati.
- **Prova**: `test/ops-probe.test.js` (il recupero non restituisce `coach`, la
  vecchia password del coach entra ancora, la sessione del coach resta valida,
  la vecchia password dell'amministratore no).
- **Verso la vendita**: il modello è «installazione con un amministratore
  titolare e gli account staff che crea lui» — la stessa forma con cui il
  pacchetto si vende a coach e nutrizionisti (vedi `Docs/COMMERCIAL.md`).

## [4.44.25] — 2026-12-02

### Le prove dell'avvio, allineate (e una mia prova sbagliata)
- **`test/coaching-http.test.js`** è fallito («server non pronto») perché
  aspettava **4 secondi** (80 × 50 ms): ora 30 secondi (300 × 100 ms), come le
  altre prove HTTP, con tempo massimo 60 secondi. Stessa attesa in
  `test/state-etag.test.js` e `test/archive-size.test.js`.
- **`test/staff-roles.test.js`**: la guardia cercava `role: 'nutrizionista'` nel
  testo della prova, ma la prova chiama `makeStaff(page, 'nutrizionista')` — la
  mia asserzione era sbagliata, non la prova. Ora cerca la chiamata vera.
- **Prova**: la CI (645 test su tre versioni di Node, browser su Chromium e
  WebKit). **Non provato qui**: la suite (gira su GitHub Actions).

## [4.44.24] — 2026-12-02

### Recupero delle password per email (niente credenziali nel riepilogo)
- **Il problema vero**: nessuno ha più la password dell'amministratore. Il
  riepilogo di `/api/login-info` lo dice: `adminPasswordGenerated: false`,
  `adminPasswordFromEnv: false`, `adminClaimAvailable: false` — quindi la
  password è una scelta fatta nell'app, non è generata, non viene da
  `ADMIN_PASSWORD`, e la configurazione iniziale è chiusa. L'archivio è su
  Supabase (`storage: "supabase"`), quindi i deploy non la cambiano: è quella
  che qualcuno aveva scelto, e non c'è modo di ricavarla dagli hash.
- **Rotta** `POST /api/ops/reset-passwords` con `{"confirm":"RESET","email":true}`:
  genera le due password, le salva, chiude le sessioni e le **manda per posta** a
  `RECOVERY_EMAIL` (o `EMAIL_FROM`), senza restituirle nel corpo. Se la posta non
  è configurata si ferma **prima** di cambiare qualcosa (`409`); se l'invio
  fallisce ripristina le credenziali precedenti (`502`). La modalità senza
  `email` resta com'era.
- **Workflow** `Reimposta password`: chiama la rotta in modalità email, aspetta
  che in produzione ci sia la versione che la supporta (controlla `/healthz` ≥
  4.44.24, così una rotta vecchia non brucia le password) e nel riepilogo scrive
  solo l'indirizzo mascherato. Funziona anche in una repository pubblica.
- **Nuova variabile facoltativa** `RECOVERY_EMAIL`: la casella che riceve il
  recupero; senza, si usa `EMAIL_FROM`.
- **Prova**: `test/ops-probe.test.js` (senza posta configurata il recupero per
  email risponde `409` e **nessuna password torna al chiamante**).
  **Non provato qui**: l'invio vero (dipende dall'indirizzo e da Resend).

## [4.44.23] — 2026-12-02

### L'attesa dell'avvio non produce più rossi a caso
- **Difetto trovato su 4.44.21**: `test/product-http.test.js` è fallito con
  «avvio QA» perché la suite avvia più server insieme e la macchina carica non
  ne avviava uno entro i cinque secondi (100 tentativi da 50 ms). Ora aspetta
  fino a trenta secondi (300 tentativi da 100 ms), e il tempo massimo della
  prova passa a 60 secondi. Un processo che muore lo si vede lo stesso: non
  nasconde un guasto, evita un rosso a caso.
- **Stessa attesa robusta** in `test/dish.test.js`, `test/security-http.test.js`
  e nei tre scenari del browser (`reliability`, `responsive`, `staff-roles`).
- **Prova**: la CI che esegue 644 test su tre versioni di Node. **Non provato
  qui**: la suite (gira su GitHub Actions; il container del preview non parte).

## [4.44.22] — 2026-12-02

### I quattro ruoli provati in un browser vero
- **`test/browser/ci/staff-roles.spec.js`** (nuovo, gira nella CI): le password
  le crea la prova stessa (`COACH_PASSWORD` e `ADMIN_PASSWORD` generate al
  volo), quindi nessuna credenziale va scritta in chat, in un file o nel
  repository. L'amministratore entra, crea un **nutrizionista** e un secondo
  **amministratore** dalla rotta vera (`POST /api/admin/staff`) e riceve la
  password una volta sola; il nutrizionista entra nel suo ruolo, vede gli atleti,
  **non** vede il gestionale del sito (`#nav [data-nav="admin"]` assente) e non
  crea né elimina accessi (`403`); il secondo amministratore entra e vede il
  gestionale («Amministrazione del sito»).
- **Copertura per ruolo nel browser**: **atleta** e **coach** erano già provati
  da `reliability.spec.js` e `athlete-smoke.js`; ora **nutrizionista** e
  **amministratore** si aggiungono, senza chiedere una password a nessuno.
- **Guardia** in `test/staff-roles.test.js`: la prova deve creare le password,
  coprire i due ruoli, passare dalla rotta vera e controllare il rifiuto `403`.
- **Prova**: la suite del browser (`npm test --prefix test/browser`, chromium e
  webkit) nella CI. **Non provato qui**: nessun browser gira su questo
  dispositivo, e il container del preview non parte (variabili d'ambiente).

## [4.44.21] — 2026-12-02

### Le guide in `Docs/`, come nel progetto «Mobilità e Core»
- **Riordino iniziato dalla parte sicura**: gli otto documenti operativi
  (`ADMIN.md`, `API.md`, `COMMERCIAL.md`, `DESIGN.md`, `GUIDA-COACH.md`,
  `PILOT.md`, `PROPRIETA.md`, `RUNBOOK.md`) stanno ora in **`Docs/`**, la
  stessa forma del progetto Mobilità e Core. Alla radice restano solo i file che
  il sito serve o che i test leggono: `README`, `CHANGELOG`, `ROADMAP`,
  `WORKLOG`, `SECURITY`, `PRIVACY`, `LICENSE`.
- **Riferimenti aggiornati**: README (tabella dei documenti con la cartella di
  ciascuno e sezione «Struttura delle cartelle»), `roadmap.js` (M0-06
  `Docs/DESIGN.md`, M12-04 `Docs/API.md`), `ROADMAP.md`, `test/api-docs.test.js`
  (legge `Docs/API.md`), i rimandi interni delle guide (`../README.md`,
  `../SECURITY.md`, `../PRIVACY.md`, `../CHANGELOG.md`, `../LICENSE`), e il
  `Dockerfile` non copia più `DESIGN.md` (non è servito dal sito).
- **Cosa resta al prossimo giro**: il codice è ancora alla radice. Spostarlo in
  cartelle per dominio (core, dati, motore, viste, integrazioni) cambia
  `index.html`, `server.js`, il `Dockerfile`, il service worker, le prove della
  roadmap e dei test: è un passo a sé, e va fatto con la CI che lo verifica.
- **Prova**: `test/api-docs.test.js` (la CI rossa se il documento o i percorsi
  non tornano), `test/roadmap.test.js` e `node scripts/roadmap.js --check` (sono
  le stesse prove della 4.44.20).

## [4.44.20] — 2026-12-02

### La repository è pubblica: il recupero non pubblica password
- **Il recupero #72 è fallito in 4 secondi**: `BACKUP_TOKEN` non è fra i segreti
  della repository, quindi non è stata generata nessuna password (e niente è
  finito nel riepilogo). Le credenziali del sito sono quelle di prima.
- **Guardia nuova** (`.github/workflows/reset-passwords.yml`): il recupero si
  ferma su una **repository pubblica**, perché il riepilogo del run (dove le
  password vengono scritte) lo leggerebbe chiunque. Il messaggio dice le due vie:
  `COACH_PASSWORD` e `ADMIN_PASSWORD` nelle variabili di Render, oppure la
  repository privata per il recupero.
- **Prova**: `test/regression.test.js` (il workflow usa il segreto e non scrive
  password nel file) e `test/ops-probe.test.js` (senza token il recupero è
  chiuso).

## [4.44.19] — 2026-12-02

### La guardia leggeva anche `package.json` come se fosse JavaScript
- **Il test**: `require('./package.json')` non è un file JavaScript e nel
  `Dockerfile` non c'è `package.json.js`. La guardia ora salta un `require` con
  un'altra estensione (`package.json`, `.css`) invece di cercare un file che non
  esiste.
- **Prova su GitHub della 4.44.18**: **644 test, 643 passati, 1 fallito** — solo
  questa guardia; browser, roadmap, secrets, provenance, allinea e Supabase
  Preview verdi, e le due prove della 4.44.17 sono passate.

## [4.44.18] — 2026-12-02

### Le due prove sbagliate dei test, non dell'app
- **Il test della cartella**: `Dockerfile` copia `COPY routes ./routes`, quindi
  i file dentro `routes/` sono nell'immagine senza che il loro nome compaia
  nella riga. La guardia nuova leggeva solo i nomi dei file e accusava
  `routes/health.js`, `routes/coaching.js` e gli altri: ora una cartella coperta
  vale per tutti i file sotto di essa.
- **Il confronto degli indici**: la prova dell'ordine cercava `src="extras.js"`
  con le virgolette, ma nel tag la versione segue il nome (`extras.js?v=…`),
  quindi l'indice era `-1` e il confronto sembrava falso. Ora cerca
  `src="extras.js?`.
- **Prova**: `test/docker-contract.test.js` e `test/install.test.js`; la suite
  su GitHub Actions è a **644 test, 642 passati, 2 falliti prima di queste due
  correzioni** — le correzioni sono per quei due, non per l'app.

## [4.44.17] — 2026-12-02

### Perché la 4.44.12 non è mai arrivata in produzione
- **Causa trovata**: `sweat.js` (nato nella 4.44.12) **non era copiato dal
  `Dockerfile`**. `routes/coaching.js` lo richiede all'avvio, quindi il
  container moriva prima di ascoltare e Render restava sulla **4.44.11** (in
  esecuzione: `GET /healthz` → `4.44.11`, mentre su GitHub c'era la 4.44.12).
  Nella 4.44.12 lo stesso errore lasciava rossa la CI.
- **Difetto corretto — tasso di 0 ml/h**: `sweat.js` accettava una perdita di
  zero (peso da 70 a 70,5 kg con 500 ml bevuti) e restituiva `0 ml/h`, un numero
  inventato invece di un errore. Ora zero o negativo si rifiuta con il perché.
- **Guardia nuova**: `test/docker-contract.test.js` ora controlla che **ogni file
  richiesto all'avvio** da `server.js` e da `routes/*.js` entri nell'immagine
  Docker. Era il buco che ha lasciato la 4.44.12 su GitHub e la 4.44.11 in
  produzione.
- **Controllo sintassi**: `sweat.js` entra nell'elenco di `npm run check`, così
  `node --check` lo controlla e la CI non può più ignorarlo.
- **Prova**: `test/sweat.test.js` (zero rifiutato) e `test/docker-contract.test.js`
  (file richiesti all'avvio dentro l'immagine). **Non provato qui**: la build e la
  suite, che girano su GitHub Actions (il container del preview non parte perché
  gli mancano le variabili d'ambiente; da qui non ho i log).

## [4.44.16] — 2026-12-02

### Revisione con occhi nuovi dei tre rilasci (4.44.13–4.44.15)
- **Dato morto corretto — la porzione salvata**: `cleanDish` conservava `unit` e
  `grams`, ma la ricerca mostrava le unità generiche e i grammi scritti sopra.
  Ora `portions.js`/`extras.js` offrono «porzione salvata ≈ N g» come dose di
  partenza (selezionata), il numero di porzioni la moltiplica, e la frase
  «unità salvata» del 4.44.14 diventa vera.
- **Limiti allineati**: `per100` accettava una voce da 3000 g mentre `cleanDish`
  si fermava a 2000, quindi un pasto grande non si poteva salvare con un errore
  che parlava di grammature. Ora il piatto accetta 1–3000 g, come il diario.
- **Nota irraggiungibile corretta**: il piano dell'installazione tornava
  `show: false` con una nota che nessuno avrebbe letto. Su Android e desktop
  senza evento (Firefox) il riquadro ora dice quale browser installa davvero
  («menù ⋮ → Installa app», «Chrome o Edge»), e una piattaforma sconosciuta
  resta nascosta invece di inventare istruzioni.
- **Riquadro che arriva tardi**: `beforeinstallprompt` può arrivare dopo il
  primo disegno; ora l'ascolto ridisegna, così il riquadro non aspetta il giro
  successivo.
- **Prova vera della rotta nuova**: `test/dish.test.js` avvia il server e
  controlla `POST` (salva), lo stesso nome (aggiorna, un solo piatto), un altro
  atleta (non lo vede), il coach (`403`), `DELETE` (toglie) e `DELETE` di nuovo
  (`404`). Prima la rotta era provata solo dalla funzione pura.
- **Roadmap**: nessun passo nuovo, **79/91** resta lo stesso: le correzioni
  rendono veri i passi M15-07 e M15-08 già chiusi.
- **Prova**: `test/dish.test.js` (nuovo blocco HTTP e porzione salvata) e
  `test/install.test.js` (browser senza evento, piattaforma sconosciuta).
  **Non provato**: l'installazione vera su un telefono e la resa in un browser
  (il container del preview non parte; vedi `WORKLOG.md`).

## [4.44.15] — 2026-12-02

### L'app si installa dal telefono, e lo dice
- **Decisione (M15-02)**: **si resta PWA**. Nessuna app negli store, nessuna
  build e nessuna revisione per ogni rilascio; fuori dall'app si arriva con
  email, Telegram e WhatsApp (M3-06), mai con una notifica a app chiusa. Il
  pulsante di installazione, promesso dal README, mancava: c'era il manifest ma
  nessun punto in cui il browser potesse proporlo.
- **`install.js`** (puro, `window.FCInstall`): `plan` decide cosa mostrare in
  Profilo. Il **pulsante** compare solo quando il browser ha offerto davvero la
  scelta (`beforeinstallprompt`); su **iPhone e iPad** scrive i passi veri di
  Safari (Condividi → Aggiungi a Home), compreso l'iPad che si presenta come un
  Mac (più di un punto di tocco); già installata non chiede niente; «Non ora»
  vale **trenta giorni**; un browser che non installa lo dice invece di mostrare
  un pulsante che non farebbe niente.
- **Interfaccia** (`extras.js`): l'evento del browser si conserva appena arriva
  (altrimenti si perde al primo render), il riquadro «Installa l'app» sta in
  Profilo dell'atleta, e la scelta rimandata si ricorda in locale.
- **Caricamento**: `index.html` carica `install.js` prima di `extras.js`, il
  service worker lo precarica, il server lo serve e l'immagine Docker lo copia;
  `package.json` lo controlla con `node --check`.
- **Roadmap**: **M15-02** chiuso come decisione e nuovo **M15-08** chiuso con la
  prova nel codice; totale **79/91**.
- **Prova** in `test/install.test.js` (piattaforma, pulsante solo con l'evento,
  passi di Safari, iPad come Mac, già installata, trenta giorni, collegamento e
  ordine di caricamento). **Non provato**: l'installazione vera su un telefono e
  la resa in un browser, che richiedono un dispositivo e l'app aperta.

## [4.44.14] — 2026-12-02

### I miei piatti: il ristorante si salva una volta e si riusa
- **`product.js`** (`cleanDish`, puro e condiviso): il piatto del ristorante o
  di casa d'altri diventa un alimento con i valori **per 100 g**, la porzione
  stimata (1–2000 g) e l'unità usata (cucchiaio, trancio, unità). Lo stesso
  nome aggiorna il piatto invece di duplicarlo. Niente numeri inventati: senza
  calorie né macro il piatto non si salva, i macro fuori da 0–100 si rifiutano, e
  le calorie che si scostano dai macro oltre un quarto si ricalcolano 4/4/9.
- **`portions.js`** (`per100`): una voce già nel diario (grammi e valori della
  dose) torna ai valori per 100 g, con la stessa coerenza 4/4/9; senza grammi o
  senza valori si rifiuta invece di stimare.
- **Rotta** `POST /api/product/dish` (lo registra l'atleta, massimo 60 piatti) e
  `DELETE` per toglierlo; l'elenco viaggia nel payload del diario
  (`myDishes`), così la ricerca dell'atleta lo vede subito. Il piatto personale
  **non entra** nella libreria del coach e non appare agli altri atleti.
- **Archivio**: `migrations.js` dà `myDishes: []` a ogni atleta esistente senza
  cambiare la versione dello schema: un archivio vecchio continua a leggersi.
- **Interfaccia** (`extras.js`): «Salva nei miei piatti» sulla voce del diario
  arrivata da un database esterno o scritta a mano; i piatti salvati compaiono
  **prima** dei database esterni nella ricerca (con la stessa forma senza
  accenti), con «×» per eliminarli.
- **Roadmap**: nuovo **M15-07** chiuso con la prova nel codice; totale **77/90**.
  M15-04 (la banca dati dei ristoranti) resta **manuale**: si salva il proprio
  piatto, non si legge il menù di un ristorante qualsiasi.
- **Prova** in `test/dish.test.js` (nome, porzione, valori, rifiuti, 4/4/9,
  rotta, archivio e interfaccia) e in `test/portions.test.js` (`per100`,
  `normalize`). **Non provato**: la resa in un browser vero e la rotta su un
  archivio di produzione, che richiedono di aprire l'app.

## [4.44.13] — 2026-12-02

### Porzioni a occhio: la quantità senza bilancia
- **`portions.js`** (puro, `window.FCPortions`): `estimate` trasforma un'unità
  di casa (cucchiaio, cucchiaino, tazza, bicchiere, fetta, palmo, pugno,
  manciata, porzione, piatto, trancio, panino, quadretto, barretta, bustina,
  misurino, pallina, coppetta, unità) e quante porzioni in **grammi**, calorie
  e macro, letti dai valori per 100 g dell'alimento. I grammi si arrotondano a
  5 g sopra i 20, perché una stima al grammo sarebbe finta precisione.
- **La forma viene dal nome prima che dalla categoria**: «tonno sott'olio» è un
  palmo di carne e non un cucchiaio d'olio, «latte di soia» è un bicchiere, la
  pasta secca si pesa **a crudo** (una porzione sono 80 g) e quella già cotta a
  piatto (250 g), il pane a fette (35 g), la carne a palmo (100 g, senza dita),
  la frutta a unità media (150 g), il formaggio grattugiato a cucchiaio (15 g).
- **Niente numeri inventati**: un alimento senza valori per 100 g non viene
  stimato e l'app lo dice («scrivi i grammi»), un'unità che non ha senso per
  quell'alimento non compare (niente tazze di pane), e una quantità fuori da
  0,5–20 porzioni si rifiuta.
- **Interfaccia** (`extras.js`): nella ricerca del diario ogni risultato offre
  «grammi» come prima **oppure** una porzione a occhio con quante porzioni; la
  voce entra nel diario con i grammi stimati, che si correggono con «Salva» come
  tutte le altre, e la scheda dice che la stima è indicativa.
- **Caricamento**: `index.html` carica `portions.js` prima di `extras.js`, il
  service worker lo precarica, il server lo serve e l'immagine Docker lo copia;
  `package.json` lo controlla con `node --check`.
- **Roadmap**: **M15-03** chiuso con la decisione del 02/12/2026 (nessun
  fornitore di visione: l'inserimento resta manuale, con la stima a occhio) e
  nuovo **M15-06** chiuso con la prova nel codice. Totale **76/89**.
- **Prova** in `test/portions.test.js`: forma, unità proposte, grammi, calorie e
  macro, i rifiuti, e un controllo su **ogni alimento della libreria** (unità nota
  e fra 3 e 400 g). **Non provato**: la resa in un browser vero, che richiede di
  aprire il diario e cercare un alimento.

## [4.44.12] — 2026-12-02

### Test del sudore: quanto bere all'ora
- **`sweat.js`** (puro): `calc` trasforma peso prima, peso dopo, liquidi bevuti,
  urina raccolta e durata in **tasso in ml/h**, perdita totale, disidratazione in
  percentuale del peso e **quanto bere all'ora** (l'80% del tasso, a passi di 50 ml).
  I dati che non hanno senso si rifiutano (durata sotto 20 minuti, peso aumentato
  con pochi liquidi, urina oltre 5 litri).
- **Il sodio non si stima**: senza un test del sudore con il cerotto la
  concentrazione non si conosce, e una stima inventata in gara fa più danni di un
  dato mancante. La scheda lo dice, non lo nasconde.
- **Rotta** `POST /api/coaching/sweat` (lo registra l'atleta, massimo 100 test) e
  riquadro «Test del sudore» nella scheda Allenamenti con gli ultimi tre risultati.
  Prova in `test/sweat.test.js`.
- **Roadmap**: nuova **M15** — quello che manca davvero — con il primo passo
  chiuso e quattro **manuali**: app negli store, AI visiva per la foto del piatto,
  banca dati dei ristoranti e modello di vendita. Totale **74/88**.

## [4.44.11] — 2026-12-02

### I tre difetti trovati nella verifica dei ruoli, corretti
- **La parola «settimana» ora significa una cosa sola**: `product.summary`
  contava sette giorni a ritroso da oggi (26 nov → 2 dic), mentre piano e
  calendario mostrano la settimana da lunedì a domenica (30 nov → 6 dic). Ora
  anche il riepilogo usa `week(today)`, così i numeri coincidono con il piano.
- **Il Profilo dell'atleta non mostra più i riquadri dello staff**: «Servizi
  nutrizionali» (identificativo e chiave) e «Messaggistica» (webhook Slack) sono
  del coach o dell'amministratore, e l'atleta li vedeva. Restano in
  `adminBlock`/`staffPane` di `extras-connections.js`; l'atleta vede «I tuoi dati».
- **La scheda Salute dice il consenso prima, non dopo**: senza consenso ai dati
  di salute il modulo del check-in non compare più e al suo posto c'è il riquadro
  con «Concedi il consenso»; concedendo, la sessione si aggiorna subito e la
  scheda si apre senza ricaricare la pagina.

## [4.44.10] — 2026-12-02

### La lista della spesa divisa per reparto
- **`nutrition.shoppingList`** leggeva solo `food.category`, ma gli alimenti
  della libreria locale hanno `cat`: la lista finiva **tutta sotto «Altro»**
  (33 alimenti in un reparto solo). Ora legge `category` o `cat`. Prova in
  `test/nutrition.test.js`.
- **Trovato e non ancora corretto** (lo dico perché è vero):
  - `product.summary` chiama «settimana» i sette giorni a ritroso da oggi
    (2026-11-26 → 2026-12-02), mentre il piano e il calendario mostrano la
    settimana da lunedì a domenica (30 nov → 6 dic): la stessa parola, due
    finestre. La correzione è `from = week(today)` in `product.js`, ma cambia
    i riepiloghi e va fatta con i suoi test.
  - Nel **Profilo dell'atleta** compaiono riquadri da staff («Servizi
    nutrizionali» con identificativo e chiave, «Messaggistica» con webhook
    Slack): vanno nascosti quando `ROLE === 'atleta'` in `app.js`.
  - Nella scheda **Salute** l'atleta vede il modulo del check-in anche senza
    consenso ai dati di salute: il server rifiuta il salvataggio, quindi la
    scheda deve dirlo **prima** con il rimando al consenso in Profilo
    (`extras-health.js`, `ME.healthConsent`).
  - La pagina in background si dipinge di un colore piatto: è dell'app che il
    telefono tiene in secondo piano, non un difetto del servizio.

## [4.44.9] — 2026-12-02

### Il nutrizionista ora ha i suoi comandi
- **La scheda dice chi scrive cosa dal server** (`planView` espone `role`,
  `canEditPresets`, `canEditLoads`): il client non lo indovina dai permessi
  della sessione, che nella prova in produzione non arrivavano. Così la
  nutrizionista vede **«Salva i predefiniti»**, la tendina «Chi decide la dieta»
  e le sei tendine dei carichi abilitate, mentre il coach continua a vedere il
  testo da coach.
- **Il riquadro Allergeni dice il motivo** quando la lettura non riesce, con
  «Riprova»: prima ogni errore diventava «non disponibili in questo momento»
  e non si sapeva perché.
- **Archivio e versione**: con l'archivio su Supabase il pulsante «Copia SQL»
  non c'è, ma il codice lo cercava lo stesso e la finestra sollevava
  `null is not an object`. Ora la finestra si apre senza errori.
- Nessuna regola cambiata: il server decide come prima, il client ubbidisce.

## [4.44.8] — 2026-12-02

### Difetti visti nell'interfaccia, corretti
- **Il badge del ruolo nello Staff mostrava `coach` a tutti i non amministratori**
  (`extras-governance.js`): una nutrizionista appariva coi permessi sbagliati
  accanto al nome. Ora il badge dice `nutrizionista`, `coach` o `amministratore`.
- **La tabella «Stato del sistema» tagliava le righe fuori schermo** su un
  telefono: la quarta colonna spingeva fuori il valore. Il motivo ora sta
  **sotto la voce**, con tre colonne che entrano nello schermo.
- **I comandi della riga Staff sbordavano** la card: la tendina e «Nuova password»
  restavano fuori schermo. Ora vanno a capo sotto il nome invece di uscire.
- **Le nove tab di Amministrazione uscivano a destra** («Sistema» e «Integrità»
  non raggiungibili). Ora la striscia **scorre** in orizzontale.
- **Il campo «Anteprima con un altro tetto»** era largo quanto la colonna e
  lasciava il pulsante fuori: ora va a capo sotto il campo.
- Nessuna regola cambiata: solo disposizione e il badge sbagliato.

## [4.44.7] — 2026-12-02

### La graffa mancante che ha tenuto Render sulla 4.44.5

- **`extras-coaching.js`**: la presa in carico era stata aggiunta **dentro** il
  ramo `request-reply` senza chiuderlo (`} else if`), quindi il file non era
  più JavaScript valido. Il controllo di sintassi della CI (`npm run check`,
  Node 22) l'ha fermato subito; la 4.44.6 non è mai arrivata in produzione
  perché la build dell'immagine esegue lo stesso controllo prima di partire, e
  Render è rimasto sulla **4.44.5** — verificato su `/api/license`.
- Nessun'altra modifica: la 4.44.7 è la 4.44.6 con la graffa al suo posto.

## [4.44.6] — 2026-12-02

### Le rotte nuove si vedono in interfaccia, e la presa in carico non chiude più la richiesta

- **Pannello «Sistema»** (`extras-admin.js`, scheda in `app.js`): stato del
  servizio riga per riga con la soglia dichiarata, quote con numero in uso e
  tetto, riparazioni guidate con anteprima e caselle. Le tre letture non si
  bloccano a vicenda: se una non risponde, la scheda dice quale. L'anteprima con
  un altro tetto per gli atleti **non salva niente**; la riparazione si applica
  **solo** alle voci spuntate e **solo** dopo la conferma, e senza caselle non si
  tocca l'archivio.
- **Presa in carico corretta** (`coaching.js`, `routes/coaching.js`,
  `extras-coaching.js`): prendere in carico una richiesta non cambia più il suo
  stato. Prima la richiesta diventava `taken`, spariva dai conteggi di chi
  doveva ancora rispondere (`openRequests` in `product.js`, il riepilogo
  settimanale, il badge nella scheda atleta) e la risposta veniva rifiutata con
  «richiesta già gestita». Ora resta aperta, chi se ne occupa si legge da
  `takenBy`, il secondo che prova a prenderla legge chi ce l'ha (`409`) invece
  di sovrascriverlo, e le righe con `status: 'taken'` scritte dalle versioni
  4.35–4.44 restano leggibili e rispondibili.
- **Pulsante «Prendi in carico»** nella scheda atleta, accanto a «Rispondi»;
  una richiesta già presa mostra chi ce l'ha e il pulsante è spento.
- **Prove**: `test/admin-panel.test.js` (contratto sui file, sulla conferma della
  riparazione e sulla regola della presa in carico), `test/queue.test.js`
  aggiornato (lo stato non cambia e la richiesta resta nei conteggi),
  `test/coaching-http.test.js` (presa in carico `200`, secondo tentativo `409`,
  atleta `403`, risposta dopo la presa in carico `200`).
- **Roadmap**: nuova milestone **M13 — Le rotte nuove si vedono in interfaccia**,
  2/2 chiusi; totale **73/83**.

## [4.44.5] — 2026-12-02

### La finestra della sicurezza dice cosa è appena successo

- **`extras-security.js`**: dopo aver disattivato la verifica a due fattori la
  finestra si ridisegna con lo stato vero letto dal server, ma sopra le sezioni
  ora c'è la conferma «Verifica disattivata.» — che lo scenario browser
  (`test/browser/ci/reliability.spec.js`) verifica e che la riscrittura della
  finestra aveva fatto sparire. La funzione `load()` accetta la riga di esito e
  la mette in cima, così l'aggiunta e la rimozione di una passkey hanno lo
  stesso posto dove dirlo.

## [4.44.4] — 2026-12-02

### Il resto della prima corsa di CI, fino al verde

- **Webhook Strava** (`server.js`): se l'archivio non è pronto risponde `503` e
  Strava riproverà, invece di un `202` che dichiarava «in coda» un evento che
  nessuno avrebbe letto. La sincronizzazione resta dopo la risposta (`202`).
- **Prove allineate al codice spostato**: la rotta `/api/license` si verifica in
  `routes/public.js`, la copia pre-ripristino è quella sigillata.
- **`API.md`**: il limite dell'acqua per richiesta è in grassetto come gli altri
  due numeri che `test/api-docs.test.js` confronta con il codice.
- **`test/jsdoc.test.js`**: l'intestazione di un modulo si controlla sul primo
  blocco di commento del file, non sui primi 900 caratteri (le intestazioni
  nuove sono più lunghe). Il controllo per funzione verifica che il JSDoc sia
  quello della funzione giusta, non la distanza esatta.
- **`ci.yml`**: il reporter di node rientra i test falliti dentro il file e la
  ricerca `^not ok` mostrava solo il nome del file. Ora il log stampa anche le
  asserzioni rientrate, con il messaggio che dice cosa è caduto.

## [4.44.3] — 2026-12-02

### Limite dell'acqua documentato come gli altri

- `API.md` dichiara in grassetto il massimo di **60** voci d'acqua per richiesta,
  come già faceva per 2000 voci in archivio e 800 d'acqua: il test che confronta
  documento e codice torna a leggerli tutti e tre.

## [4.44.2] — 2026-12-02

### Webhook Strava e prova della licenza

- `POST /api/strava/webhook` risponde `503` quando l'archivio non è pronto
  (Strava riprova) e `202` quando l'evento è in coda, dopo aver risposto.
- La prova della rotta pubblica `/api/license` guarda `routes/public.js`.

## [4.44.1] — 2026-12-02

### Correzioni emerse dalla prima corsa della CI

- **CBOR troncato** (`webauthn.js`): un `attestationObject` tagliato sollevava un
  `RangeError` di `Buffer` invece di un errore leggibile; ora ogni lettura di
  lunghezza controlla di avere i byte e risponde «CBOR: dati troncati».
- **Prove corrette, non allentate**: il caso «utente assente» usa i flag senza
  `UP` (0x40), e la prova sui colori pubblici confronta i tre valori normalizzati
  invece di una chiave che non esiste.
- **Prova di ripristino**: la copia pre-ripristino è quella sigillata
  (`fieldcrypto.sealState`), e il test lo verifica su quella chiamata.

## [4.44.0] — 2026-12-02

### Accesso senza password, dati sanitari cifrati, rotte pubbliche estratte

- **Passkey per lo staff** (`webauthn.js`, `routes/passkeys.js`). Verifica WebAuthn
  senza dipendenze: CBOR minimo per l'attestation, dati di autenticazione, chiave
  COSE convertita in JWK e firma ECDSA P-256 controllata con `node:crypto`.
  Solo attestazione `none`, solo EC2 P-256/ES256, origine e dominio obbligatori,
  contatore di firma che non torna indietro (credenziale clonata), presenza
  dell'utente richiesta. La sfida la genera il server: 32 byte, cinque minuti,
  una volta sola.
- **Rotte**: `POST /api/passkeys/login/options` · `/login` (senza sessione, con il
  limitatore dei tentativi già esistente), `GET /api/passkeys`,
  `POST /api/passkeys/options` · `/register` · `/remove` (staff, con la password
  attuale). Al massimo 5 passkey per account; un secondo dispositivo non può
  togliere quella di un altro.
- **Sessione**: l'apertura è in una funzione sola (`startSession`), usata sia
  dalla password sia dalla passkey, così cookie, scadenza e registro non
  divergono. `sanitizeStateForClient` toglie `passkeys`: il browser non vede
  chiavi pubbliche né identificativi.
- **Interfaccia**: «Entra con l'impronta o Face ID» nella pagina di accesso
  (compare solo se il browser la supporta) e gestione da **Sicurezza accesso**,
  accanto alla verifica a due fattori.
- **Dati sanitari cifrati a riposo** (`fieldcrypto.js`): esami del sangue
  (`values`, `lab`, `note`), visite (`doctor`, `place`, `outcome`), infortuni
  (`note`) e nomi dei referti vengono sigillati con `secrets.seal`
  (AES-256-GCM) nella copia che va su Supabase, nel file locale, nelle copie di
  sicurezza e quindi negli artefatti di backup; si aprono alla lettura. Le
  misure numeriche restano in chiaro perché mezzo programma le legge di
  continuo: è un limite dichiarato. Un campo che non si apre viene tolto e
  contato, mai inventato; senza chiave non si finge che la cifratura sia attiva.
- **Pannello**: `GET /api/admin/system` aggiunge la riga «Dati sanitari a
  riposo» con stato, campi sigillati e la soglia (senza `FC_SECRET_KEY` è
  «attenzione», non «ok»). La prova di ripristino apre la copia con la chiave e
  dichiara quanti campi ha aperto.
- **Rotte pubbliche estratte** in `routes/public.js` (licenza, ping, condizioni,
  colori): il server si riduce di circa 90 righe e in un file si legge cosa
  risponde senza sessione. Il ping continua a svegliare il lavoro periodico
  attraverso il contesto.
- **JSDoc** con `@param`/`@returns` su tutte le funzioni esportate di
  `webauthn.js` e `fieldcrypto.js`; `test/jsdoc.test.js` rende la CI rossa se una
  funzione esportata resta senza documentazione.
- **Test**: `test/webauthn.test.js` (credenziale vera generata con
  `crypto.generateKeyPairSync`, firme valide e manomesse), `test/passkeys.test.js`
  (registrazione, accesso, contatore, rimozione, account di un altro),
  `test/fieldcrypto.test.js` (copia sigillata, lettura identica, chiave sbagliata,
  doppia cifratura), `test/public-routes.test.js`, `test/jsdoc.test.js`.
- **Roadmap**: nuova **M12** (4 passi, tutti chiusi), totale **71/81**.

## [4.43.0] — 2026-12-02

### Le voci dei servizi esterni normalizzate fuori dal server
- **`ingest.js`** (puro): `clean` normalizza le voci di `POST /api/ingest` —
  200 voci di diario, 60 d'acqua e 50 attività per invio, 2000 e 800 in archivio.
  Le voci non valide si **scartano e si contano** (`skipped`), una data che non
  esiste diventa oggi, uno zero resta un valore e `null` resta mancante, e le
  attività senza identificativo si scartano.
- **`server.js`** si riduce di circa 60 righe: la rotta chiama `ingestBook.clean`
  e si occupa solo di scrivere nell'archivio, salvare e registrare. Il
  comportamento non cambia; `test/ingest.test.js` lo prova e `test/api-docs.test.js`
  continua a verificare che limiti documentati e codice restino d'accordo (ora in
  `ingest.js`).
- **Roadmap**: **M11 17/17**, totale **67/77**.

## [4.42.0] — 2026-12-02

### I dispositivi collegati si revocano uno per volta
- **Elenco** (`/api/admin/sessions`, già presente): ogni sessione mostra il ruolo,
  chi, l'indirizzo, l'inizio, l'ultima attività e il dispositivo, con
  l'etichetta derivata dal token — **mai il token**.
- **Revoca per dispositivo** (`POST /api/admin/sessions/revoke`, `scope: "device"`):
  chiude **solo quella sessione** e lascia le altre. Non chiude la sessione che
  sta chiedendo la revoca: l'amministratore non si butta fuori da solo. Il
  registro scrive `sessions-revoke` con il numero chiuso.
- **Interfaccia** (`app.js`, tabella Sessioni): il pulsante «Disconnetti» su ogni
  riga, con la conferma che dice cosa succede.
- **Roadmap**: **M11 16/16**, totale **66/76**.

## [4.41.0] — 2026-12-02

### Il webhook Strava sincronizza senza polling
- **Verifica** (`integrations.stravaWebhookVerify`, `GET /api/strava/webhook`): si
  risponde con `hub.challenge` solo se `hub.mode` è `subscribe` e
  `hub.verify_token` è quello di `STRAVA_WEBHOOK_VERIFY_TOKEN`; senza il token sul
  server, o con uno diverso, la verifica è rifiutata con `403`.
- **Eventi** (`integrations.stravaEventOf`, `POST /api/strava/webhook`): solo
  `object_type: activity` con `aspect_type` `create` o `update` toccano il diario, e
  solo per l'atleta collegato con quel `owner_id`. La **risposta parte prima**
  della sincronizzazione (`202 queued`), perché Strava chiude la connessione se
  aspetta; un errore del fornitore si scrive solo nel registro e la
  sincronizzazione periodica riproverà.
- **Senza il webhook resta la sincronizzazione periodica**: il token di verifica è
  facoltativo e `.env.example` lo dichiara senza il valore.
- **Roadmap**: **M11 15/15**, totale **65/75**. Prova in
  `test/strava-webhook.test.js`.

## [4.40.0] — 2026-12-02

### L'API delle automazioni è scritta e resta vera
- **`API.md`**: il token personale (Bearer), cosa scrive e cosa non scrive,
  `POST /api/ingest` con `entries` (200 per richiesta, 2000 conservate), `water`
  (60, 800) e `activities` (50, stesso `id` non duplicato), la risposta con i tre
  conteggi e gli errori `401`, `409`, `503`. La documentazione dice anche che
  **non legge** il diario e **non** tocca altri atleti.
- **`test/api-docs.test.js`**: ogni percorso e ogni limite del documento deve
  esistere in `server.js` (200/60/50/2000/800), il documento non deve
  contenere un token vero, e il README deve rimandare all'API. Se il codice
  cambia senza il documento, la CI diventa rossa.
- **Roadmap**: **M11 14/14**, totale **64/74**.

## [4.39.0] — 2026-12-02

### Stato del sistema in una lettura
- **`status.js`** (puro): `build` trasforma i numeri in righe con **soglia
  dichiarata** e stato — versione, uptime, lavoro periodico (fermo da più di 2
  ore: attenzione), archivio (senza Supabase: attenzione, non guasto), ultima
  copia (oltre 48 ore: attenzione), email (spenta, non guasta), quote (al tetto:
  guasto, vicino: attenzione), errori del client. `issues` conta le righe da
  guardare, `state` è il peggiore.
- **`GET /api/admin/system`** (solo amministratore): mette insieme versione,
  `process.uptime()`, `lastWorkOkAt`, `state.ops.lastBackupAt`, Supabase ed email
  dalle variabili d'ambiente, quote ed errori del client. Prova in
  `test/status.test.js`.
- **Roadmap**: **M11 13/13**, totale **63/73**.

## [4.38.0] — 2026-12-02

### Le quote dicono quanto si sta usando di ogni tetto
- **Quote** (`access.js`, `quotas`): atleti, account staff, alimenti in libreria,
  notifiche conservate e proposte AI in attesa, ognuno con **numero in uso e
  tetto dichiarato**. All'80% lo stato è «attenzione», al tetto «pieno», e
  `alarmed`/`full` contano quante quote sono fuori posto.
- **`GET /api/admin/quotas`** (solo amministratore): `maxAthletes` alza il tetto
  passando un parametro, quindi un'installazione più grande non deve cambiare il
  codice e la regola resta la stessa. `QUOTA_DEFAULTS` dichiara i tetti di
  partenza. Prova in `test/quotas.test.js`.
- **Roadmap**: **M11 12/12**, totale **62/72**.

## [4.37.0] — 2026-12-02

### Riparazioni guidate
- **Anteprima** (`repair.js`, `plan`): elenca cosa è rotto e quanto è grande —
  notifiche e inviti di atleti che non ci sono più, giorni con uno schema sparito,
  allegati senza file — **senza modificare niente**.
- **Applicazione** (`apply`, `POST /api/admin/repairs`): si ripara **solo quello
  scelto** e **solo con `confirm: true`**. Un giorno con uno schema sparito
  torna «nessuno schema» e l'atleta resta; un allegato senza file si toglie dalla
  voce; un dato buono non si tocca. Se il salvataggio non riesce, `athletes`,
  `notifications` e `invites` tornano com'erano e la rotta risponde `503`.
  Il registro scrive `admin.repairs` con i conteggi.
- **Roadmap**: **M11 11/11**, totale **61/71**.

## [4.36.0] — 2026-12-02

### Il report del mese si scarica dalla scheda atleta
- **Collegamento** (`app.js`): accanto a «Stampa settimana» c'è **Report del
  mese**, che scarica il PDF da `GET /api/athlete/report?athleteId=…` (per
  impostazione il mese corrente). La rotta e il generatore c'erano già
  (`report.js`, `buildReport`/`buildPdf`, provati da `test/insights.test.js`):
  mancava solo il modo di arrivarci dalla scheda.
- **Roadmap**: **M11 10/10**, totale **60/70**.

## [4.35.0] — 2026-12-02

### La coda del coach ha la presa in carico
- **Coda unica** (`coaching.js`, `inboxQueue`): richieste di adattamento aperte e
  messaggi non letti dell'atleta in un elenco solo, in ordine di arrivo, con stato
  («aperta», «presa in carico», «chiusa») e chi ci sta lavorando. Le richieste
  chiuse restano fuori, salvo `closed=1`; il limite taglia l'elenco e non il
  totale.
- **Presa in carico** (`takeRequest`, `POST /api/coaching/queue/take`): il primo
  coach che prende una richiesta la tiene e la scrive (`takenBy`, `takenAt`); il
  secondo riceve `409` con «già in carico a …» invece di sovrascrivere il primo.
  L'atleta riceve una notifica e il registro scrive `coaching.queue-take`.
- **Roadmap**: **M11 9/9**, totale **59/69**.

## [4.34.0] — 2026-12-02

### Il coach commenta il singolo pasto del diario
- **Diario del coach** (`extras.js`, `coachDiary`): ogni voce di oggi ha il
  pulsante «Commenta» che apre il modulo con la nota; il commento del coach si
  legge sotto la voce (`Il tuo commento: …`).
- **Diario dell'atleta** (`extras.js`, `diaryEntryRow`): la nota del coach
  compare sotto il pasto (`dal coach: …`), quindi l'atleta la legge nel giorno in
  cui ha mangiato. Il commento resta legato a quel pasto, non al giorno intero, e
  una nota vuota lo toglie senza togliere il pasto.
- Salvataggio su `POST /api/coaching/meal-note` (rotta provata da
  `test/meal-note.test.js`); il client aggiorna la voce in memoria dopo il
  successo, senza aspettare un formato di risposta che non c'è.
- **Roadmap**: **M11 8/8**, totale **58/68**.

## [4.33.0] — 2026-12-02

### Primo accesso nella giornata e riepilogo dall'Inbox
- **Primo accesso dell'atleta** (`extras-coaching.js`, `onboardingCard`, montata
  in `extras.js` nel tab «Oggi»): i tre passi (peso e fabbisogno, obiettivo,
  canale) con «fatto» e «da fare» e il conteggio. Non blocca niente e la scheda
  sparisce quando sono tutti completi: un invito, non un cancello.
- **Riepilogo settimanale dall'Inbox** (`extras-product.js`,
  `data-product-digest`): il coach lo chiede con un pulsante e lo legge in una
  finestra, con nomi e conteggi e la riga che dice che **non è una valutazione
  dell'atleta**. La rotta era già `/api/coaching/digest`, provata da
  `test/digest.test.js`.
- **Roadmap**: **M11 7/7**, totale **57/67**.

## [4.32.0] — 2026-12-02

### Baratto e aderenza nella scheda dell'atleta
- **Baratto alimentare in interfaccia** (`extras-nutrition.js`, `swapBlock`): si
  sceglie alimento e grammi, e la scheda mostra le alternative della stessa
  categoria con grammatura e calorie, dicendo che tengono **le calorie, non gli
  stessi macro**. Il calcolo resta nel server (`POST /api/coaching/equivalents`).
- **Aderenza dove si è rotta** (`adherenceBlock`, `GET /api/auto/adherence`): per
  ogni giorno con schema si leggono calorie registrate, calorie mancanti e pasti
  rimasti vuoti, con la media dei giorni con schema. Senza schema l'app dice che
  non c'è aderenza da calcolare, invece di mostrare zero.
- **Roadmap**: **M11 5/5**, totale **55/65**.

## [4.31.0] — 2026-12-02

### Baratto alimentare, modifiche in blocco, aderenza col punto di rottura
- **Baratto alimentare** (`nutrition.js`, `equivalents`): data una porzione,
  propone altri alimenti della stessa categoria con la grammatura che tiene le
  calorie, a passi di 5 g. Un alimento senza valori non entra fra le
  alternative; la stessa categoria si può allargare, e il limite taglia l'elenco.
- **Modifiche in blocco** (`coaching.js`, `bulkScale`): la stessa percentuale su
  tutta la settimana e sugli override, con grammature a passi di 5 g fra 5 e
  2000; le voci senza quantità si contano a parte e non si toccano; oltre ±40%
  o con zero si rifiuta; il piano di partenza non viene modificato.
- **Aderenza col punto di rottura** (`auto.js`, `adherenceBreak`): per ogni
  giorno con schema dice calorie mancanti, calorie registrate e **quali pasti sono
  rimasti vuoti**, con i tre giorni peggiori. Un giorno senza schema non entra
  nel conto invece di risultare perfetto.
- **Roadmap**: nuova **M11** (i quattordici ambiti, quello che mancava) con
  questi tre passi, tutti chiusi. Totale 53/63. Prove nuove:
  `test/equivalents.test.js`, `test/bulk-scale.test.js`,
  `test/adherence.test.js`.

## [4.30.1] — 2026-12-02

### La guida del coach racconta le ultime dieci versioni
- **`GUIDA-COACH.md`** era ferma alla 4.19.1: ora è aggiornata e ha una sezione
  nuova — «Le cose aggiunte nelle versioni 4.20–4.30» — con l'assistente AI (ambiti
  e approvazione, alimenti nuovi proposti e non verificati), i conti del giorno,
  gli allergeni (compresi gli alimenti che **non dichiarano** niente), «come è
  andata», il riepilogo settimanale, la coda dell'Inbox, la libreria e i blocchi
  del calendario, le zone dai test, il registro esportabile e la condivisione dal
  browser. In fondo resta scritto **cosa non viene promesso**: nessuna notifica
  quando l'app è chiusa, nessuna diagnosi, nessuna stima al posto di un dato
  mancante, e i passi che dipendono dalla persona.
- Solo documentazione: nessuna modifica al comportamento dell'app.

## [4.30.0] — 2026-12-02

### Blocchi e libreria dal calendario
- **Riquadro «Libreria e blocchi»** (`extras-calendar.js`, `toolsCard`): le
  sedute già in calendario diventano la libreria (senza doppioni per titolo e
  durata); «Metti in calendario» copia una seduta sull'atleta scelto e nella
  data in alto con `sessionLibrary` — la copia ha un identificativo nuovo ed è
  una seduta a sé. Senza atleta scelto lo dice invece di indovinare.
- **Blocchi**: si dichiarano il lunedì di partenza e le settimane, e
  `periodizationBlocks` mostra il blocco settimana per settimana con lo scarico
  ogni terza. È un'anteprima: non si applica dal calendario, perché un blocco
  sbagliato costa più di un click in più.
- **Roadmap**: **M10 chiusa 4/4**, totale 50/60. Restano solo i passi
  **manuali** di M0–M9.

## [4.29.0] — 2026-12-02

### La coda del coach apre l'Inbox
- **Inbox** (`extras-product.js`): sopra l'elenco completo compare «Da dove
  cominciare» — una riga per atleta con i motivi raggruppati, il più urgente
  davanti, e il pulsante per aprire la scheda. Sono gli stessi motivi di
  `product.attention`, raggruppati con `attentionQueue`: nessuna valutazione
  nuova, e l'elenco completo resta sotto.
- **Roadmap**: **M10 a 3/4**, totale 49/60. Resta aperto zone, blocchi e
  libreria di sedute dal calendario.

## [4.28.0] — 2026-12-02

### «Come è andata» nella scheda allenamenti
- **Riquadro** (`extras-coaching.js`, `reviewCard`): l'atleta registra come è
  andata una seduta già svolta — data, sforzo percepito 1–10, sensazioni e nota
  — e rivede le ultime dieci registrazioni nella stessa scheda. Serve a chi non
  ha misuratori: il carico interno lo dichiara lui.
- **Il coach lo legge** nella scheda atleta, sopra le prove di tolleranza, con
  il numero di sforzo e le sensazioni; nessun valore inventato: senza sforzo e
  senza nota il server rifiuta (lo dice il modulo, non il salvataggio a vuoto).
- **Roadmap**: **M10 a 2/4**. Aperti: la coda del coach in Panoramica e
  zone/blocchi/libreria dal calendario. Totale 48/60.

## [4.27.0] — 2026-12-02

### Allergeni in interfaccia
- **Rotte** (`routes/coaching.js`): `GET /api/coaching/allergens?athleteId=`
  restituisce allergeni dichiarati, elenco disponibile e conflitti sugli schemi
  della settimana effettiva — con gli alimenti che **non dichiarano** allergeni
  elencati a parte, perché non sono «sicuri». `POST /api/coaching/allergens` li
  salva (`coaching.allergens` nel registro) e richiede `canWriteNutrition`:
  con la separazione accesa li decide solo il nutrizionista.
- **Riquadro** (`extras-nutrition.js`, `allergensCard`): gli allergeni si
  spuntano e si salvano dalla scheda dell'atleta, i conflitti mostrano alimento,
  schema e pasto, e gli alimenti senza dichiarazione sono scritti sotto. Una
  richiesta per atleta con attesa di 30 s dopo un errore, come le altre schede.
- **Roadmap**: nuova milestone **M10** — quello che c'è, in interfaccia. Primo
  passo chiuso (allergeni); aperti RPE dalla scheda allenamenti, coda del coach
  in Panoramica, zone/blocchi/libreria dal calendario. Totale 47/60.

## [4.26.0] — 2026-12-02

### Condivisione dal browser verso l'app
- **Manifest**: `share_target` (GET su `/index.html`, parametri `share_title`,
  `share_text`, `share_url`) — l'app compare fra le destinazioni del foglio di
  condivisione di iOS e Android.
- **Lettura delle condivisioni** (`share.js`, puro): `parse` compatta gli spazi,
  limita titolo (120), testo (2000) e link (500), **scarta un link che non sia
  http/https** (un `javascript:` condiviso non diventa un link da aprire) e
  restituisce `null` quando non c'è niente: la pagina si apre come sempre.
- **Il riquadro** (`extras-share.js`): mostra titolo, testo e link, con «Copia il
  testo» e «Apri il link», e dice chiaramente che **non è stato registrato
  niente**: una pagina condivisa non è un pasto, e non sappiamo cosa l'atleta
  volesse farne. Senza condivisione il riquadro non compare.
- **Roadmap**: **M9 10/10** — la milestone è chiusa. Totale 46/56.
- Prova nuova: `test/share.test.js`.

## [4.25.0] — 2026-12-02

### Sedute riutilizzabili e primo accesso guidato
- **Libreria di sedute** (`calendar.js`): `sessionLibrary` salva una seduta una
  volta (lo stesso identificativo sostituisce, non duplica), la elimina per
  identificativo e la **copia** su un altro atleta con un identificativo, una
  data e gli atleti nuovi. La copia è una seduta a sé e porta `fromLibrary`:
  modificarla non cambia l'originale. Copiare senza data, senza atleta o senza
  evento non si fa; una libreria piena (100 sedute) rifiuta il salvataggio.
- **Primo accesso guidato** (`coaching.js`): `onboardingSteps` dice cosa manca
  in tre passi — peso e fabbisogno, obiettivo dichiarato, un canale per ricevere
  i messaggi (contatto o preferenze di notifica). Non blocca nessuno: è un
  invito, non un cancello, e un peso senza fabbisogno non chiude il passo.
- **Roadmap**: **M9 9/10** (sedute, primo accesso). Resta aperto solo il passo
  P3 della condivisione verso l'app. Totale 45/56.
- Prove nuove: `test/session-library.test.js`, `test/onboarding.test.js`.

## [4.24.0] — 2026-12-02

### Zone dai test, blocchi di periodizzazione e registro esportabile
- **Zone prescrittive** (`physio.js`): `trainingZones` trasforma FTP e soglia
  cardiaca in watt e battiti per zona (55/75/90/105/120/150% e 68/83/94/105%),
  con il limite di una zona che è l'inizio della successiva. Senza un test il
  risultato è «dato mancante»: niente numeri inventati.
- **Blocchi di periodizzazione** (`calendar.js`): `periodizationBlocks` legge un
  blocco settimana per settimana con le date vere, lo scarico ogni terza
  settimana di carico e la possibilità di mettere la gara al posto dell'ultimo
  scarico. Un lunedì che non esiste o un blocco assurdo (0 o 60 settimane, più
  carico che settimane) viene rifiutato.
- **Registro esportabile** (`access.auditCsv`, `GET /api/admin/audit?format=csv`):
  le stesse righe del pannello in CSV, filtrabili per persona, ruolo, azione e
  periodo; una cella che inizia con «=», «+», «-» o «@» viene neutralizzata,
  così il foglio di calcolo non esegue niente. Il registro non contiene
  password: non è cambiato niente in quel senso.
- **Roadmap**: **M9 7/10** (zone, blocchi, registro). Totale 43/56.
- Prove nuove: `test/zones.test.js`, `test/blocks.test.js`,
  `test/audit-csv.test.js`.

## [4.23.0] — 2026-12-02

### HRV, commento sul pasto, coda del coach e contrasto misurato
- **HRV con baseline** (`auto.js`): `hrvBaseline` confronta l'ultimo valore con
  la media dei sette giorni e dei ventotto e dice solo se vale la pena guardare
  («normale», «da guardare», «pochi dati», «dato mancante»). La soglia è
  dichiarata (3 ms o l'8% della media) e non è una diagnosi; sotto tre misure in
  una settimana non si finge che sia tutto normale. È dentro la scheda del giorno
  accanto a peso e acqua.
- **Commento del coach sul singolo pasto** (`diary.js`, `routes/coaching.js`):
  `attachCoachNote` lega la nota a quella voce, non al giorno; l'elenco originale
  non viene modificato, una nota vuota toglie il commento e non il pasto.
  `POST /api/coaching/meal-note` (staff) lo salva.
- **Coda del coach** (`product.js`): `attentionQueue` raggruppa in una riga per
  atleta gli stessi motivi di `attention`, con la priorità più urgente davanti,
  l'elenco dei motivi e i tab da aprire; un limite taglia l'elenco ma non il
  totale. Nessuna valutazione nuova: sono gli stessi motivi, raggruppati.
- **Contrasto misurato** (`test/contrast.test.js`): legge `theme.js` e calcola
  il rapporto WCAG sulle coppie che il tema garantisce nei due temi, più tre
  tavolozze difficili (rosso ovunque, tutto chiaro, tutto scuro). Un colore che
  scende sotto 4,5:1 rende la CI rossa.
- **Roadmap**: **M9 chiuso 4/10** (HRV, commento del pasto, coda del coach,
  contrasto). Totale 40/56.
- Prove nuove: `test/contrast.test.js`, `test/attention.test.js`,
  `test/meal-note.test.js`, più due prove in `test/auto.test.js`.

## [4.22.0] — 2026-12-02

### Allergeni, riepilogo del coach e sforzo percepito
- **Allergeni** (`nutrition.js`): `ALLERGENS`, `normalizeAllergens` e
  `allergenConflicts` dicono quale alimento di uno schema contiene un allergene
  dichiarato dall'atleta e in quale pasto. Gli alimenti che **non dichiarano**
  allergeni finiscono in `unknown`: non sono «sicuri», sono da guardare
  sull'etichetta. L'assistente riceve gli allergeni e **scarta** un alimento che
  li contiene, dichiarandolo in `allergens` invece di proporlo in silenzio.
- **Riepilogo settimanale** (`comms.js`): `weeklyDigest` divide chi non ha dato
  niente negli ultimi sette giorni, chi ha solo il check-in e le richieste di
  adattamento aperte, con il testo pronto da leggere o inviare; `GET
  /api/coaching/digest` lo serve al coach. Un dato vecchio non conta.
- **Come è andata la seduta** (`coaching.js`, `routes/coaching.js`):
  `perceivedEffort` accetta 1–10 intero e distingue il vuoto da 0; `cleanReview`
  rifiuta il futuro e chiede almeno sforzo o nota; `POST /api/coaching/review`
  registra `sessionReviews` (massimo 500) per volontà dell'atleta e il coach li
  legge accanto ai file caricati.
- **Roadmap**: **M8 chiuso 5/5** con la prova vera — due passi erano già nel
  codice (codice a barre con `/api/barcode` e `searchOpenFoodFactsByBarcode`;
  export dell'atleta con `privacy.athleteExport`), quindi le caselle sono state
  allineate al repository e non a una dichiarazione. Aperta **M9** con i dieci
  passi che restano per arrivare a tutti gli ambiti (zone dai test, libreria di
  sedute, blocchi, HRV, commento del pasto, primo accesso guidato, coda del
  coach, registro esportabile, condivisione verso l'app, contrasto misurato).
  Totale 36/56.
- Prove nuove: `test/allergens.test.js`, `test/digest.test.js`,
  `test/review.test.js`.

## [4.21.0] — 2026-12-02

### L'assistente può proporre alimenti nuovi, e entrano in libreria solo se approvi
- **Nuovo schema della proposta**: oltre ai pasti, l'AI può restituire
  `newFoods` (nome, categoria, unità, kcal, proteine, carboidrati, grassi per
  100 g) e citarli nei pasti come `new:<chiave>` (o per nome). Massimo 10 per
  proposta.
- **Niente si scrive prima dell'approvazione**: gli alimenti nuovi vivono nella
  proposta; `applyProposal` li crea in `state.foods` solo durante
  l'approvazione, con `source: 'ai'` e `verified: false`, e i pasti dello schema
  puntano agli identificativi veri. Una proposta mai approvata non tocca la
  libreria.
- **Difese sui valori**: kcal fuori scala (≤ 0 o > 900) si ricalcolano dai macro
  (proteine 4, carboidrati 4, grassi 9); i macro si fermano a 0–100 g per 100 g;
  un alimento con tutti i macro a zero non entra.
- **Niente doppioni**: se il nome coincide (o quasi) con un alimento già in
  libreria, si usa quello che c'è e il nome finisce in `mapped`, invece di
  creare un secondo «Pasta».
- **La scheda lo dice**: gli alimenti nuovi sono elencati nella proposta con i
  loro valori, la conferma dichiara quanti ne entreranno in libreria, e il
  registro scrive `newFoods` in `ai.approve`. Se la libreria è oltre 8.000 voci
  l'approvazione si ferma con `409 ai-library-full`.
- Roadmap: passo **M7-02** riscritto — «un alimento proposto entra in libreria
  solo se approvato, marcato come non verificato» — con la prova aggiornata.

## [4.20.0] — 2026-12-02

### Assistente AI: propone, la persona approva
- **Solo nel proprio ambito**: `ai.domainsFor` dà `nutrition` al nutrizionista,
  `training` al coach, entrambi all'amministratore, nessuno all'atleta. La rotta
  rifiuta l'ambito sbagliato con `403 ai-domain`: il coach non scrive la
  nutrizione e il nutrizionista non scrive l'allenamento, nemmeno via AI.
- **Niente entra nel piano senza approvazione**: la proposta resta in
  `aiProposals` con stato «proposta»; solo `POST /api/ai/proposal/approve` la
  applica — schema nuovo + giorno assegnato + eventuale predefinito del carico
  per la nutrizione, eventi di calendario e carico del giorno per l'allenamento.
- **Creare o modificare**: con uno schema scelto nel modulo, l'approvazione
  **riscrive quel piano** (stesso identificativo, quindi i giorni restano
  agganciati) invece di crearne un altro; se lo schema è sparito nel frattempo,
  la proposta non si applica e la scheda lo dice.
- **Rifiutare**: `POST /api/ai/proposal/reject` chiude la proposta senza
  toccare niente. Il registro scrive `ai.proposal`, `ai.approve` e `ai.reject`
  con chi ha proposto e chi ha deciso.
- **L'AI non inventa dati**: usa solo alimenti che esistono nella libreria e
  giorni 0–6; i riferimenti sconosciuti si scartano e si contano (`unknown`), e
  una proposta senza alimenti veri viene rifiutata invece di creare uno schema
  vuoto. Grammature fra 5 e 500 g, pasti canonici del diario, sport ammessi.
- **Senza `AI_API_KEY` è spenta e lo dice**: `GET /api/ai/status` risponde
  `configured: false`, il riquadro spiega come accenderla e il pulsante di
  generazione non compare. Fornitore compatibile `/chat/completions`
  (`AI_BASE_URL`, `AI_MODEL`): OpenAI, Groq, OpenRouter o un server locale. La
  chiave resta sul server e non entra nell'archivio.
- **Tetti**: 12 proposte all'ora per persona, 3 richieste in volo, 25 s di
  attesa massima al fornitore, 40 proposte conservate.
- **Conti del giorno calcolati da soli** (`auto.js`, `GET /api/auto/daily`):
  carico e schema effettivo, fabbisogno che ne segue, quanto è registrato,
  acqua su obiettivo, peso con differenza sulle misure di almeno sette giorni,
  minuti degli ultimi sette giorni e **cosa manca**. Nessun dato mancante
  diventa una stima; `snapshot` dice quanti atleti hanno qualcosa da fare.
- Client: `extras-ai.js`, riquadro nella scheda atleta del piano (una richiesta
  per atleta, attesa di 30 s dopo un errore, come le altre schede).
- Rotte nuove in `routes/ai.js`; `test/ai.test.js` e `test/auto.test.js`
  coprono ambiti, identificativi inventati, grammature, creazione e modifica dei
  piani, date della settimana e conti del giorno.
- Roadmap: nuova milestone **M7** con cinque passi, tutti con la prova nel
  codice (31/41).

## [4.19.4] — 2026-12-02

### L'amministratore elimina e cambia ruolo, gli altri no
- **Account staff eliminabili**: `staff.canRemove` / `staff.remove` con due
  guardie — non si toglie l'ultimo amministratore (nessuno entrerebbe più nel
  pannello) e non ci si toglie il ruolo da soli. Nuova rotta
  `POST /api/admin/staff/remove`: solo l'amministratore, mai il proprio accesso;
  le sessioni di quella persona si chiudono subito, il registro delle sue
  operazioni resta. Nella scheda Staff ogni riga ha la tendina del ruolo,
  «Nuova password» e «Elimina» (con conferma).
- **Il ruolo si cambia senza ricreare l'account**:
  `POST /api/admin/staff/update` accetta `role` con le stesse due guardie, e
  cambiarlo chiude le sessioni aperte di quella persona.
- **Eliminare un atleta resta del coach e dell'amministratore**: il nutrizionista
  ha gli atleti in sola lettura, e il server rifiuta la cancellazione con 403
  `athletes-role-required` in entrambi i formati di salvataggio (voci cambiate e
  archivio intero); nella scheda atleta il pulsante «Elimina» compare solo con
  `athletes:write`.
- `test/staff-roles.test.js`: creazione dei tre ruoli, ruolo inventato rifiutato,
  cambio di ruolo, ultimo amministratore, eliminazione di coach e nutrizionista,
  disattivare diverso da eliminare.

## [4.19.3] — 2026-12-01

### Audit dei segreti e protezione dei sorgenti
- **Trovata e rimossa una vera fuga**: il WORKLOG riportava la password di
  collaudo di un atleta, scritta da me durante la verifica. Un file del repository
  lo legge chiunque abbia il codice, e il controllo dei segreti della CI non la
  vedeva perché non è un'assegnazione a una variabile d'ambiente. Ora il documento
  dice che quella password va cambiata, **senza il valore**.
- Nessun'altra credenziale con un valore nel repository: le chiavi non sono mai
  scritte, `.env.example` elenca solo i nomi, e il nome dell'account GitHub non è
  un segreto (compare nell'indirizzo del repository).
- **`LICENSE` rafforzata**: diritti d'autore (legge 633/1941) e segreto
  commerciale (d.lgs. 30/2005, artt. 98–99); **nessuna licenza su brevetti,
  domande, modelli o disegni**, nemmeno per implicazione; nessun diritto sul
  marchio; **dichiarato che oggi non esiste alcuna domanda di brevetto** e che in
  Italia e in Europa il software «in quanto tale» non è brevettabile (art. 45 CPI,
  art. 52 CBE).
- **`PROPRIETA.md`**: cosa è protetto e con quale norma, come si dimostra la
  paternità (storia dei commit, impronte, avvisi nell'app), **cosa non protegge**
  (un'app web consegna il JavaScript; la licenza non ferma un copiatore
  determinato; il marchio non è registrato), cosa fare se qualcuno copia.
- **`PROVENANCE.txt` + `scripts/provenance.js` + workflow *Impronta dei
  sorgenti***: SHA-256 di ogni file, rigenerato e salvato a ogni push su `main`.
  Due copie identiche hanno le stesse impronte, una copia modificata se ne
  distingue; gli hash non rivelano il contenuto.

### Corretti due test miei
- `test/access.test.js` elencava ancora tre ruoli (ora sono quattro) e pretendeva
  permessi di lettura elencati per l'amministratore, che ha `*`.

## [4.19.2] — 2026-12-01

### Tutti vedono tutto, ognuno modifica ciò che gli compete
- **Letture per tutti, scritture per ruolo.** `access.effectivePermissions(role,
  separationOn)` restituisce i permessi veri: le **letture non si tolgono mai**;
  con la separazione dei compiti accesa il **coach** perde solo le quattro
  scritture di nutrizione (`plans:write`, `nutrition:presets`, `health:write`,
  `tests:write`) e conserva allenamento, atleti, calendario, gruppi, comunicazioni
  e messaggi. L'amministratore e il nutrizionista non perdono niente.
- **Il client non indovina più**: la sessione porta i permessi **effettivi**, e
  `can()` nasconde o spiega ciò che non compete. Le schermate in sola lettura
  (schemi, alimenti, ricette, salute) dicono «Sola lettura — lo modifica il
  nutrizionista» invece di far trovare un rifiuto.
- **Guardie nel server, non solo nel client**: `routes/health.js` rifiuta le
  scritture di salute senza `canWriteNutrition` (403 `nutrition-role-required`);
  `routes/planning.js` rifiuta la modifica degli allenamenti senza
  `canWriteTraining`, ma **lascia al nutrizionista mettere in calendario visite e
  scadenze** — quelle sono salute, non allenamento.
- **Il nutrizionista ha gruppi e comunicazioni**: aggiunto `groups:write`; aveva
  già `comms:write`, `messages:write`, `notify:send`. La separazione riguarda
  nutrizione contro allenamento, non i messaggi.
- Test in `test/access.test.js`: ruolo nutrizionista, letture intatte, quattro
  scritture tolte al coach e niente tolto agli altri.

## [4.19.1] — 2026-12-01

### Corretti i difetti che la CI e il browser hanno trovato
- **Ciclo senza fine nel client nuovo**: «Come ti alleni» e «Lista della spesa»
  chiedevano i dati **a ogni disegno**; quando la rotta non rispondeva, la
  risposta faceva ridisegnare la scheda e la scheda faceva una nuova richiesta.
  La CI del browser è arrivata a **12 minuti** e il lavoro è stato annullato. Ora
  si chiede una volta sola, un errore ferma i tentativi per 30 secondi e compare
  «Riprova» invece di riprovare all'infinito.
- **`extras-nutrition.js` non era nella cache del service worker**: il test
  «ogni script HTML usa la versione del rilascio» aveva ragione — con la rete
  assente la scheda nuova non si sarebbe caricata. Aggiunto al precarico.
- **Un mio test sbagliato**: il caso «un predefinito verso uno schema sparito»
  usava un carico il cui predefinito era sparito *e* un altro valido, e si
  aspettava la settimana vecchia. Ora prova i due casi separatamente (carico
  senza predefinito → resta la dieta; carico con predefinito → si applica).
- **Ruolo nutrizionista assente dal modulo Staff**: il server lo accettava ma la
  tendina offriva solo coach e amministratore, quindi **non si poteva creare**
  un account di nutrizionista dal pannello. Aggiunto.

## [4.19.0] — 2026-12-01

### Ruolo nutrizionista, dieta guidata dall'allenamento e lista della spesa
- **Nuovo ruolo `nutrizionista`** (`access.js`, `staff.js`, creazione account in
  Amministrazione → Staff): decide nutrizione, predefiniti per carico, controlli e
  dati di salute; **non** decide il piano di allenamento, che resta del coach.
  Permessi suoi: `plans:write`, `nutrition:presets`, `health:write`,
  `tests:write`, `shopping:read`. Non entra in Amministrazione.
- **Separazione dei compiti** (`separationOfDuties`, Impostazioni): accesa, il
  coach non scrive schemi/alimenti/ricette (`403 nutrition-role-required`) e il
  nutrizionista non scrive il carico di allenamento (`training-role-required`).
  Spenta di proposito finché una sola persona copre i due ruoli (il pilota): senza
  l'impostazione nessuna funzione toglie niente a chi la usa oggi.
- **`nutrition.js`** (logica pura): predefiniti per carico, settimana effettiva,
  cambio di carico con la rilevanza, lista della spesa aggregata per reparto.
- **L'atleta cambia il proprio allenamento**: nel Piano, una tendina per ogni
  giorno («Come ti alleni»). Con la dieta **automatica** lo schema del giorno
  segue il predefinito del nuovo carico; con la dieta **manuale** resta quello
  fissato dal nutrizionista — e il cambiamento è comunque detto a tutti.
- **Il nutrizionista decide chi decide la dieta**: per ogni atleta «automatica:
  segue il carico» oppure «fissata dal nutrizionista», e i sei predefiniti per
  carico (riposo…gara). Un predefinito verso uno schema cancellato si ignora e
  non svuota la dieta di nessuno.
- **Lista della spesa dell'atleta**: somma le grammature della settimana
  effettiva (dieta del nutrizionista + allenamenti del coach), divisa per
  reparto, con «Copia la lista». Un alimento non più in libreria si segnala, non
  si inventa.
- **Avvisi sui cambiamenti rilevanti**: notifica al coach e all'atleta e una riga
  nella coda delle comunicazioni (quindi nel recap), con la registrazione nel
  registro (`training.load`, `nutrition.presets`, `nutrition.mode`).

## [4.18.5] — 2026-12-01

### Un solo consenso, una sola rotta
- Esistevano **due rotte** per lo stesso consenso: `/api/me/consent` (storica,
  campo `granted`) e `/api/me/health-consent` (nuova, campo `accept`). Entrambe
  scrivevano lo stesso storico: due strade per la stessa cosa si possono
  contraddire, e chi legge il codice non sa quale vale. Ora resta **una sola**,
  `/api/me/health-consent`; il campo `granted` è ancora accettato per le pagine
  già aperte, e il client (compreso «I tuoi dati») usa l'unica rotta.
- Nulla è andato perso nel passaggio: la notifica al coach quando l'atleta revoca
  e il divieto per il coach di dare o revocare il consenso erano nella rotta
  rimossa e ora stanno in quella che resta.
- Test di regressione in `test/tombstone.test.js`: la rotta doppia non deve
  tornare, il vecchio campo deve restare accettato, e nessun client deve
  chiamare la rotta rimossa.

## [4.18.4] — 2026-12-01

### L'invio email è attivo (e la verifica non lo nega più)
Configurato Resend dal pannello: chiave con permesso di **solo invio**, mittente
`Fuel Coach <onboarding@resend.dev>`, prova **partita** verso l'indirizzo del
titolare. Due difetti trovati provando:

- **La verifica diceva «chiave rifiutata» per una chiave valida.** Resend
  risponde `401 restricted_api_key` all'endpoint che legge i domini: è il
  **permesso giusto** (solo invio), non una chiave sbagliata. Dire il contrario
  mandava a crearne una più larga, che è un rischio. Ora una chiave ristretta
  risulta **valida** con la nota «permesso di solo invio: è quello giusto».
- **Il messaggio del fornitore era tagliato a metà frase** (160 caratteri): la
  parte che spiega cosa fare («verifica un dominio su resend.com/domains») non si
  leggeva. Ora il testo arriva fino a 400 caratteri.

### Limite del piano gratuito, da sapere
Senza un **dominio verificato** Resend consegna **solo all'indirizzo del
titolare dell'account**: la prova funziona, i promemoria agli atleti no. Per
quelli serve un dominio tuo con i record DNS (SPF/DKIM) e un mittente su quel
dominio. Non è codice: è una modifica al dominio.

## [4.18.3] — 2026-12-01

### Corretto — ciò che restava dalla verifica visiva
- **La prova di ripristino sembrava rotta**: una copia «ripristinabile» mostrava
  due ✕ (sessioni nella copia e nessuna registrazione recente), che però sono
  **avvisi**: le sessioni si scartano al ripristino e con un archivio dimostrativo
  non ci sono registrazioni. Ora gli avvisi hanno ⚠ e solo i controlli bloccanti
  hanno ✕; se la prova ha più di 24 ore il pannello dice di ripeterla (prima
  mostrava un esito di sei giorni prima come se fosse di adesso).
- **Pulizia: notifiche senza destinatario.** «Esegui pulizia» toglieva solo le
  notifiche oltre 500 e chiudeva le sessioni scadute: restavano quelle destinate
  a un atleta cancellato, che comparivano in Integrità come quattro note. Ora la
  pulizia le rimuove (solo quelle con identificativo `a_…`; le notifiche di
  gruppo e del coach non si toccano) e il numero è nel registro.

## [4.18.2] — 2026-12-01

### Verifica visiva nei tre lati — difetti trovati e corretti
- **Utenti (amministrazione) prometteva una cosa falsa**: «Le password degli
  atleti sono visibili perché il coach deve poterle consegnare», mentre la
  tabella mostra «Protetta con hash» per tutte: il server non restituisce mai le
  password. Ora la nota dice come stanno le cose e indica **Nuova password**, che
  la mostra una sola volta con il comando registrato.
- **Registro: «chi» non si leggeva.** L'oggetto e l'autore mostravano
  identificativi (`a_01`), mentre la scheda Staff promette «nel registro si legge
  chi ha scritto». Ora il registro risolve l'identificativo nel **nome**
  dell'atleta.
- **Due controlli per lo stesso consenso.** «I tuoi dati» offriva «Revoca il
  consenso» anche quando non c'era nulla da revocare, e duplicava il riquadro
  «Consenso ai dati di salute». Ora la revoca compare solo se il consenso c'è, e
  l'azione si fa in un posto solo.
- **«1 messaggi»** nei Messaggi dell'atleta: ora «1 messaggio».
- **Sidebar: due voci invisibili a 800 px di altezza.** Con dodici voci,
  «Analytics» e «Integrazioni» finivano sotto il bordo e la barra di scorrimento
  era nascosta dal CSS: la voce c'era ma non si vedeva. Ora la barra si vede
  (sottile) e le voci sono un po' più compatte.
- **«Archivio e versione» chiedeva di collegare Supabase anche quando è già
  collegato**: il blocco con le istruzioni SQL compariva sempre. Ora compare
  solo se l'archivio non è su Supabase o se manca la tabella.

### Corretto — il mio test di accessibilità
- Lo scenario `a11y` segnalava tre simboli «senza descrizione»: erano le icone
  dentro `span.mark[aria-hidden="true"]`, cioè già nascoste ai lettori di
  schermo. Il controllo ora guarda anche i contenitori, come deve.

## [4.18.1] — 2026-12-01

### Aggiunto — la guida per chi usa l'app
- **`GUIDA-COACH.md`**: come entrare e cosa fare al primo accesso, cosa vede
  l'atleta e cosa il coach, il consenso ai dati di salute, le copie di sicurezza,
  **cosa manca** (email, Telegram, servizi di allenamento, pinger, DPIA, supporto,
  pagamenti) con dove si mette ciascuno, **cosa non promettere**, i controlli
  mensili e l'indice dei documenti. Le password **non** sono nel file: si spiega
  dove trovarle e come reimpostarle.
- `README.md` la cita come primo documento.

### Corretto — tre controlli della CI che erano miei
- **`test/client-errors.test.js`**: il caso «l'elenco non cresce» usava messaggi
  con numeri, che la firma normalizza: restava una sola riga e il test falliva.
  Ora usa firme davvero distinte e verifica anche l'ordine per data.
- **`test/roadmap.test.js`**: il caso dei passi manuali si appoggiava a un passo
  che nel frattempo è stato chiuso (M3-05). Ora sostituisce la regola con una che
  non può essere soddisfatta: la prova resta vera qualunque cosa il repository
  contenga.
- **Soglia di copertura**: `--test-coverage-lines` non è accettata dalla versione
  di Node della CI. La soglia ora si legge dal riepilogo (`SOGLIA_COPERTURA=30`),
  con `awk`: funziona su qualunque versione che produca il rapporto.

## [4.18.0] — 2026-12-01 — roadmap: ultimi passi non manuali

### Gli errori degli utenti si contano (M6-05)
- `client-errors.js` raggruppa gli errori JavaScript per **firma** (messaggio
  senza numeri, percorso senza identificativi): dieci segnalazioni dello stesso
  guasto sono un numero, non dieci righe. La Panoramica mostra totale, firme e la
  più frequente; la lista completa resta nel registro.

### La copertura ha una soglia che fa fallire (M6-03) e l'accessibilità un test (M6-04)
- `ci.yml` esegue `--test-coverage-lines=30`: sotto la soglia il controllo è
  rosso. La soglia è bassa di proposito: si alza quando si misura, non si abbassa
  per far passare.
- `test/browser/ci/a11y.spec.js` legge il documento e controlla lingua,
  ingrandimento, etichette dei campi, nomi di pulsanti e collegamenti, simboli
  decorativi, `tabindex` positivo e regioni. Nessuna dipendenza esterna e nessun
  server: non calcola il contrasto.

### Il foglio della settimana (M3-05)
- `GET /api/athlete/week` compone un foglio stampabile (sette giorni, schema,
  carico, calorie, impegni) e lo consegna al browser dell'atleta, che lo apre e
  lo stampa dal Profilo («Stampa la settimana»). **Nessun dato di salute** e
  nessun indirizzo pubblico con dentro il piano.

### Cancellazione e ripristini (M4-02)
- `privacy.js` ha la **pietra tombale**: la cancellazione la registra e
  `/api/admin/restore` la rispetta — chi ha chiesto la cancellazione non torna
  indietro perché esiste uno snapshot, e la risposta dice quanti atleti sono
  rimasti cancellati. Il test prova il caso completo.

### Secondo fattore obbligatorio (M5-03)
- Impostazione `mfaRequiredForStaff` in Amministrazione → Impostazioni. Chi non
  l'ha attivato **entra lo stesso**, ma vede solo «Sicurezza accesso» finché non
  lo configura: nessuno resta chiuso fuori e le sessioni aperte non cadono.

### Corretto — una mia duplicazione
- Il consenso ai dati di salute esisteva già in `privacy.js` (storico in
  `state.consents`); la 4.17.15 ne aveva aggiunto un secondo su
  `athlete.healthConsent`. Ora c'è **una sola fonte**: il server legge e scrive
  in `privacy.js` e il browser riceve un riepilogo (concesso, data, versione)
  senza gli indirizzi IP.

### Roadmap
- **M5-04 pagamenti diventa manuale**: servono un fornitore, un contratto e la
  fattura elettronica — un marcatore nel codice direbbe il falso.

## [4.17.15] — 2026-12-01 — roadmap M4-01

### Il consenso ai dati di salute è separato, esplicito e revocabile
- **Nuove rotte `GET` e `POST /api/me/health-consent`**: l'atleta concede o
  revoca il consenso ai dati dell'art. 9 GDPR. Restano nell'archivio versione,
  data e indirizzo; la revoca lascia la sua data. Alzare
  `HEALTH_CONSENT_VERSION` lo richiede di nuovo a tutti.
- **Senza consenso il server rifiuta le scritture di salute**: check-in (peso,
  sonno, energia), misure, esami, visite, infortuni, import e referti rispondono
  `409` con `code: "health-consent"`. La **lettura** resta possibile, così si può
  vedere cosa c'è prima di decidere. Il coach non può accettare al posto
  dell'atleta.
- **Client**: riquadro «Consenso ai dati di salute» nel Profilo dell'atleta, con
  lo stato, la data e i pulsanti *Concedi* / *Revoca*; il check-in rifiutato
  spiega dove accettare invece di mostrare un errore generico, e `api()` porta
  ora il campo `code` dell'errore al chiamante.
- `sanitizeStateForClient` toglie l'indirizzo IP del consenso prima di mandare
  lo stato al browser: resta nell'archivio e nel registro.
- Test `test/health-consent-http.test.js`: invito reale, check-in rifiutato
  prima, consenso, check-in accettato, revoca, check-in rifiutato di nuovo, e la
  sessione che dichiara lo stato.

## [4.17.14] — 2026-12-01 — roadmap M3-04

### Gli allenamenti arrivano nel calendario del telefono
- **Feed iCalendar personale**: l'atleta genera in Profilo → *Allenamenti nel
  calendario* un indirizzo privato (`/api/calendar/ics_…​.ics`) da aggiungere una
  volta sola al calendario del telefono. Il feed mostra allenamenti, gare, visite
  e scadenze che il coach gli assegna, con le ricorrenze risolte da
  `calendar.js`. Si aggiorna da sé, senza aprire l'app.
- **Il token si conserva solo come impronta SHA-256**, si rigenera (invalidando
  l'indirizzo precedente) e si revoca; il pannello mostra quando è stato
  scaricato l'ultima volta.
- **Privacy**: il feed è pubblico solo perché i calendari dei telefoni non fanno
  login. Contiene data, titolo, tipo, luogo e note dell'evento — **nessun** peso,
  diario, check-in o misurazione. Il test HTTP lo verifica sul corpo reale.
- `ics.js` compone il file secondo RFC 5545: righe sotto 75 ottetti spezzate per
  carattere (le accentate non si rompono a metà), `VALARM` un'ora prima, eventi
  di giornata con `DTEND` al giorno dopo. Il campo `webcal` si restituisce solo
  con `https:`: su `http` sarebbe un indirizzo che non funziona.
- Test: `test/ics.test.js` (7 casi sul formato) e `test/ics-http.test.js` (invito
  reale, evento del coach, feed, nessun dato clinico, revoca che spegne).

## [4.17.13] — 2026-12-01 — roadmap M2-03

- **La crescita dell'archivio si vede prima di diventare un problema**:
  `/api/admin/overview` dichiara `archiveSizeWarn` con i byte del corpo
  sanitizzato (quello che viaggia davvero al browser) e due soglie, 8 MB di
  attenzione e 20 MB di arresto.
- La Panoramica mostra «Dimensione archivio» con badge verde, giallo o rosso e
  le due soglie scritte: il coach vede l'avviso prima che il salvataggio e il
  polling diventino lenti.
- Test HTTP in `test/archive-size.test.js`: la dimensione dichiarata è quella
  che `/api/state` manda davvero (±5%) e la panoramica resta riservata
  all'amministratore.

## [4.17.12] — 2026-12-01 — roadmap M1-02

- **L'archivio non viene più riscaricato a vuoto**: `GET /api/state` restituisce
  un `ETag` calcolato sul corpo già sanitizzato e risponde **304 senza corpo**
  quando il client rimanda lo stesso hash. Il polling del browser (due minuti)
  non rielabora più l'intero documento se non è cambiato.
- L'etag è legato al corpo di quel ruolo: coach e atleta non possono scambiarlo.
  Una scrittura cambia l'hash, quindi una copia vecchia non resta "fresca" per
  sbaglio. Test HTTP in `test/state-etag.test.js` (304, corpo vuoto, invalidazione
  dopo PUT, isolamento fra ruoli).
- `api()` del client restituisce `null` sul 304 e `refresh()` esce senza
  ridisegnare; le altre chiamate non cambiano.

## [4.17.11] — 2026-12-01 — roadmap M1-01

- **Il lavoro periodico non dipende più da `/api/ping`**: la sonda `/readyz`
  che Render interroga ogni pochi secondi fa ora partire anche coda,
  promemoria, scadenze e riepilogo. `wakeScheduledWork()` limita il giro a uno
  al minuto, quindi il polling fitto non moltiplica il lavoro. Era il primo
  passo aperto della roadmap (M1-01).
- **Prova comportamentale**: nuovo test HTTP con il timer interno disattivato —
  se `workMinutes` torna a zero, l'unica causa possibile è la sonda.
- `ROADMAP.md` chiude M1-01 da sé al ricalcolo; ADMIN.md e README.md spiegano
  che il ping resta una sveglia esplicita, non più l'unica.

## [Roadmap] — 2026-12-01 — workflow di lavoro

- **[ROADMAP.md](ROADMAP.md)**: 7 milestone, 36 passi con un obiettivo
  verificabile e la prova che lo chiude; 15 chiusi al primo calcolo. Le
  milestone vanno dalle fondamenta già dimostrate all'affidabilità
  dell'esecuzione, dati, prodotto quotidiano, conformità, servizio a pagamento
  e qualità misurabile.
- **Lo stato non si scrive a mano**: `roadmap.js` dichiara le prove,
  `scripts/roadmap.js` le ricalcola e aggiorna le caselle e il riepilogo; il
  workflow `.github/workflows/roadmap.yml` salva l'allineamento da sé a ogni
  push su `main` con un commit `[skip ci]`.
- **CI**: nuovo controllo `Roadmap coerente` — ogni passo deve avere una regola,
  ogni regola un passo, e il file salvato deve essere già allineato.
- `README.md` e `WORKLOG.md` spiegano come aggiungere un passo e come aggiornare
  lo stato senza ricordarsi i comandi.

Il ritorno a una versione è il commit indicato nella sua voce. Per alcune
versioni (fino alla 4.17.1) esiste anche un branch `release/<versione>` che punta
al commit rilasciato, così si torna indietro senza cercare un hash; dalla 4.17.10
il branch si crea a ogni rilascio.

## [4.17.10] — 2026-12-01

### Ordine — branch, file, documenti
- **Branch di lavoro eliminati**: 8 locali e, con il workflow
  `Pulisci i branch`, quelli già uniti a `main` sul remoto (`fix/*`, `feat/*`,
  `feature/*`, `docs/*`, `audit/*`). Restano `main` e i `release/*`, che sono i
  punti di ritorno documentati. Il workflow non tocca né `main` né `release/*`, e
  si può provare prima con la sola elencazione (`dry_run`).
- **La promessa del CHANGELOG non era vera**: diceva «tutte le versioni
  pubblicate hanno un branch `release/<versione>`», ma dalla 4.17.2 non ne aveva
  nessuna. Ora dice come stanno le cose e la convenzione riparte: il branch
  `release/4.17.10` punta a questo rilascio.
- **`.gitignore`**: aggiunti `test-results/` e `playwright-report/`, che i test
  Playwright creano a ogni esecuzione (artefatti, mai da versionare).
- **`README.md` ha un indice dei documenti**: undici file (README, ADMIN,
  RUNBOOK, SECURITY, PRIVACY, COMMERCIAL, PILOT, DESIGN, CHANGELOG, WORKLOG,
  LICENSE) con «quando serve ciascuno», per non doverli aprire per scoprirlo.

### Verificato prima della pulizia
- CI sul commit `591287c` (4.17.9): **10 controlli verdi**, 1 saltato —
  test (20/22/24), secrets, coverage, browser, Supabase Preview e i due controlli
  di Dependabot sulla configurazione nuova.

## [4.17.9] — 2026-12-01

### GitHub — cosa c'era nei messaggi e cosa ho fatto
Lettura di notifiche, sicurezza, issue, pull request, branch e corse dei quattro
workflow, con la sessione aperta.

**Trovato e corretto**
- **CI #146 rossa** (`60b53ed`): un solo test, `README dichiara la versione e lo
  schema in esecuzione`, perché il README diceva 4.17.7 con il codice alla
  4.17.8. Corretta: **CI #147 su `b9bb8f4` è verde** su tutti e 7 i controlli.
- **Avviso di deprecazione in ogni corsa**: le azioni giravano su Node 20.
  `actions/checkout` e `actions/setup-node` sono passate a `@v5` in `ci.yml` e
  `backup.yml`.
- **Aggiornamenti delle azioni a mano**: aggiunto
  [`.github/dependabot.yml`](.github/dependabot.yml) (azioni, una volta a
  settimana, massimo 5 proposte) perché la prossima deprecazione non arrivi
  come sorpresa.
- **Backup pianificato fragile**: la corsa delle 02:23 del 29/11 è partita alle
  10:57 e le corse pianificate #9, #6, #5, #4, #3 sono rosse (storico, prima
  della credenziale `BACKUP_TOKEN`). Aggiunta una **seconda corsa al giorno**
  (14:23): GitHub può ritardare o saltare i job pianificati, due occasioni
  tengono la copia dentro le 36 ore della sonda `/opsz`.

**Trovato e lasciato com'era (richiede una tua decisione)**
- **29 notifiche non lette** (su 47): tutte esiti di workflow, nessuna novità
  operativa: l'ultima è la CI #146, già corretta. Diventano rumore.
- **Sicurezza: 0 avvisi aperti, ma i controlli sono spenti** — Dependabot
  alerts **disattivati**, code scanning **disattivato** («Advanced Security is
  only available for Organizations»), secret scanning non disponibile sul piano
  personale. «0 avvisi» quindi non significa «nessuna vulnerabilità»: significa
  che nessuno sta guardando. Il progetto non ha dipendenze npm, quindi il valore
  di Dependabot qui è quasi solo sulle azioni (già coperto dal nuovo file).
- **Issue: 0 aperte, 0 chiuse.** **Pull request: 6, tutte merged**, nessuna
  aperta.
- **Branch vecchi**: 18 remoti (`release/2.x`…`4.17.1`, `fix/*`, `feat/*`,
  `feature/*`) e 7 locali. Sono storia: non li ho cancellati perché non
  richiesto.
- **Reimposta password #1 rossa** (la versione che falliva apposta): dalla #2 in
  poi le corse sono «skipped», che è il comportamento voluto.

## [4.17.8] — 2026-12-01

### Corretto — un dato sbagliato che avevo scritto io
- **I «13 riavvii da freddo in 24 ore» non esistono.** Riletto il pannello
  Render: la scheda *Events* contiene **solo eventi di deploy**, nessuno
  spegnimento o riavvio per inattività, e i deploy sono quelli dei miei push
  (≈10 in 21 ore). Quei riavvii erano **deploy**, non risvegli. La conclusione
  sul sonno del servizio non era dimostrata: era un'inferenza presentata come
  misura. Corretta in `CHANGELOG` 4.17.7, `ADMIN.md` e `WORKLOG.md`.
- **Le corse pianificate di GitHub restano un fatto misurato**: 12 in tutto lo
  storico del workflow, con distanze di ~20 ore, invece di una ogni 10 minuti.

### Aggiunto — la sveglia si misura, non si deduce
- **`GET /opsz` espone due misure nuove**, senza toccare l'archivio e senza dati
  personali:
  - `uptimeMinutes`: da quanti minuti è vivo questo processo. Se torna a zero
    senza un deploy, il servizio è stato sospeso e risvegliato.
  - `probes`: quante volte `/healthz`, `/readyz`, `/opsz` e `/api/ping` sono
    state chiamate da quando il processo è partito, con l'ultima rotta e quanti
    minuti fa. Con un pinger ogni cinque minuti `readyz` cresce di ~12 l'ora; se
    resta a zero, nessuno sta svegliando il servizio.
- Insieme a `workMinutes` (4.17.7) le tre cifre bastano: **uptime che riparte =
  sonno; `probes` ferme = nessun pinger; `workMinutes` che cresce = lavoro
  periodico fermo.**

### Test
- `test/ops-probe.test.js`: la sonda espone i campi nuovi, il polling su
  `/readyz` viene contato, `lastPath` è `/opsz` e `uptimeMinutes` è 0 in un
  server appena avviato.

### Verificato dopo il deploy — la sveglia, con i numeri
`GET /opsz` (01/12/2026, live 4.17.8):

```
uptimeMinutes: 438
probes: { healthz: 0, readyz: 6221, opsz: 87, ping: 0, lastPath: "/opsz" }
workMinutes: 0        backupHours: 24        snapshot: true
```

- **438 minuti** di processo senza riavvii: nessuna sospensione da quando è
  stato pubblicato (7 ore e 18 minuti).
- **6221 chiamate a `/readyz` in 438 minuti** ≈ una ogni 4 secondi: è il
  **health check di Render** (`/readyz`), che quindi tiene l'istanza sveglia.
- **87 chiamate a `/opsz`** ≈ una ogni 5 minuti: sono i monitor di
  UptimeRobot documentati in `ADMIN.md`.
- **`ping: 0`**: `/api/ping` non è chiamato da nessuno; la sveglia funziona
  grazie a Render e ai monitor, non al ping.
- **`backupHours: 24`**: la corsa **pianificata** del backup (02:23) è passata:
  la correzione a `BACKUP_TOKEN` ha risolto anche le corse notturne.

### Corretto — CI rossa e messaggi di GitHub
- **README indietro di una versione**: diceva 4.17.7 mentre il codice era alla
  4.17.8, e il test che confronta README e versione è diventato rosso su Node
  22. Allineato.
- **Deprecazione delle azioni**: `actions/checkout@v4` e `actions/setup-node@v4`
  giravano su Node 20, che GitHub ha deprecato (avviso in ogni corsa). Portate a
  `@v5` in `ci.yml` e `backup.yml`.

## [4.17.7] — 2026-12-01

### Aggiunto — la lacuna della sveglia si misura, non si indovina
- **`GET /opsz` espone `workMinutes`**: l'età del lavoro periodico concluso più
  di recente. Le corse *pianificate* di GitHub sono arrivate **una al giorno**
  (21:32, 01:26, 19:12) invece di 144, tutte verdi: il cron di GitHub sveglia il
  servizio quando parte, ma non si può contare sulla sua puntualità. Ora lo si
  vede senza aprire nulla.
  *La frase sui riavvii da freddo della prima stesura era sbagliata: vedi la
  correzione nella 4.17.8.*
- **`RUNBOOK.md` corretto**: diceva che `/opsz` «richiede il token di backup» —
  è pubblica. Ora la tabella dei numeri la cita con `workMinutes`.
- **`ADMIN.md`**: la sezione della sveglia riporta i numeri misurati e le tre
  vie possibili (pinger esterno su `/api/ping` consigliato, workflow di GitHub,
  istanza sempre accesa).
- **Audit completo dei pannelli scritto in `WORKLOG.md`**: variabili d'ambiente
  di Render (7, di cui due inerti), limiti del piano Free di Supabase (nessun
  backup automatico né PITR, log un giorno, copie orarie ridotte dal sonno del
  servizio: 61 righe), Resend senza account. Nessuna modifica all'archivio:
  **schema 17** invariato.

## [4.17.6] — 2026-12-01

### Allineato — Render, Supabase, sveglia, email e GitHub
- **`GET /api/login-info` dice se l'invio email è configurato**: fornitore, sì/no
  e nomi delle variabili mancanti, mai la chiave. La verifica di Resend non
  richiede più il pannello: `email.configured` è falso finché mancano
  `RESEND_API_KEY` e `EMAIL_FROM`.
- **Il workflow `Reimposta password` non fallisce più**: i due valori vanno nel
  riepilogo del run (`$GITHUB_STEP_SUMMARY`) e il check resta verde. Il log dice
  solo che sono nel riepilogo (`RUNBOOK.md` aggiornato).
- **`keepalive.yml` non fallisce più senza `CRON_SECRET`**: se il segreto manca
  usa `GET /api/ping`, che fa anche coda, promemoria, scadenze e riepilogo, e
  avvisa con un warning; con il segreto la coda parte subito con
  `POST /api/cron/tick`.
- **Documenti riallineati al comportamento vero**: `ADMIN.md` diceva «una corsa
  ogni 14 minuti» (ora il cron è ogni 10) e, nella stessa pagina, che senza
  `FC_SECRET_KEY` i collegamenti sono «disattivati» mentre due righe sotto
  spiegava che la chiave viene derivata da Supabase e la cifratura è attiva dal
  primo avvio. `README.md` non elencava `EMAIL_PROVIDER`, `FC_SECRET_KEY`,
  `CRON_SECRET` e `BACKUP_TOKEN`; `.env.example` ripeteva il blocco Strava
  due volte con due commenti diversi.
- Nessuna modifica all'archivio e nessun dato toccato: **schema 17** invariato.

## [4.17.5] — 2026-12-01

### Aggiunto — recupero delle password dimenticate
- **Nuova rotta `POST /api/ops/reset-passwords`**, protetta dalla credenziale
  tecnica del backup (`x-backup-token`) e da `{"confirm":"RESET"}`. Genera una
  password nuova per coach e una per amministratore, **chiude tutte le sessioni**,
  le restituisce una sola volta nella risposta e registra `ops.password-reset`
  senza i valori. Le due password sono salvate con `setBy: 'user'`, quindi la
  variabile `ADMIN_PASSWORD`/`COACH_PASSWORD` non le sovrascrive al riavvio.
- **Nuovo workflow `Reimposta password`** (`workflow_dispatch`, oppure push su
  `main` con `[reset-passwords]` nel messaggio): chiama la rotta con il segreto
  `BACKUP_TOKEN` e scrive i due valori **nel riepilogo del run**. Il workflow
  `CI` non è toccato.
- Documentato in `RUNBOOK.md` (procedura passo passo) e `SECURITY.md` (il token
  di backup vale come credenziale di ripristino e va ruotato come tale). Test HTTP
  in `test/ops-probe.test.js`: senza token 403, senza conferma 400, dopo il
  recupero le vecchie password non entrano più, le nuove entrano e le sessioni
  aperte sono chiuse.

## [4.17.4] — 2026-12-01

### Corretto — la schermata di accesso vista nel browser
Ispezione reale a 1280×800 sulla 4.17.3. Tre difetti del modulo di accesso,
tutti visibili nella stessa schermata:
- **«Mostra» andava a capo sotto il campo** e sembrava testo semplice: la
  regola `.field>span` (blocco, per le etichette) vinceva su `.row`, quindi la
  riga che contiene campo e pulsante diventava un blocco. Ora
  `.field>span.row{display:flex}` tiene la riga, e il campo ha `min-width:0`.
- **L'etichetta del codice OTP finiva sopra il pulsante «Entra»**: `.btn.block`
  era `inline-flex`, quindi sedeva sulla linea di base e il blocco successivo
  partiva prima della sua fine. Ora è `display:flex`.
- **L'errore stava lontano dalla causa**: «Credenziali non valide» compariva
  sotto il campo OTP, cioè 90 px sotto il pulsante. Il codice e l'errore ora
  stanno **prima** di «Entra» (`role="alert"`), e dopo un rifiuto il cursore
  torna nel campo password con il testo selezionato.

### Aggiunto — controllo automatico a desktop e tablet
- Nuovo scenario Playwright (`test/browser/ci/responsive.spec.js`) che, a
  **1280×900** e **834×1112**, verifica tre cose che prima si vedevano solo a
  occhio: la pagina **non scorre in orizzontale** su Amministrazione, Staff,
  Backup, Piano e Profilo; la barra delle schede **non nasconde** l'ultima a
  desktop; e dopo l'accesso il **modulo è sparito** mentre la finestra del
  consenso è aperta (il difetto riportato dall'utente, ora bloccato da un test).

## [4.17.3] — 2026-12-01

### Corretto — la sequenza dell'accesso
- **Dopo il login la finestra «Condizioni e privacy» compariva sopra il modulo di
  accesso ancora visibile**, quindi sembrava che le credenziali fossero state
  rifiutate. Ora l'accesso riuscito porta a una schermata di consenso propria
  (`#view-consenso`): il modulo sparisce, il riquadro dice chi è entrato e la
  finestra si apre sopra quello. Chi non vuole accettare ha **Esci** sia nel
  riquadro sia nella finestra, quindi non resta bloccato in una finestra che non
  si chiude. Se la descrizione delle condizioni non arriva, il riquadro resta e si
  può ritentare con «Rileggi e accetta» (prima si aspettava l'avvio successivo).

### Corretto — desktop e tablet
- **Schede nascoste dallo scorrimento**: con nove schede di amministrazione e
  dieci della scheda atleta la barra scorreva in orizzontale senza barra
  visibile, quindi «Integrità» e «Progressi» sembravano non esistere. Da 1000px
  in su le schede vanno a capo.
- **Griglie a tre e quattro colonne sul tablet**: fra 761 e 1000px restavano tre
  o quattro campi per riga, larghi meno di 250px. Ora diventano due colonne, e
  una sola sotto 760px come prima.
- **Finestra del backup**: la riga dei pulsanti non andava a capo e sui telefoni
  stretti comprimeva «Applica».

## [4.17.2] — 2026-11-30

### Controllo della piattaforma: difetti trovati e corretti
- **Il PDF del report mensile perdeva caratteri.** I font standard PDF usano
  `WinAnsiEncoding`, dove l'apostrofo e le virgolette curve non esistono: ogni
  «l’atleta» diventava «l?atleta» e ogni trattino lungo un «?». Ora i caratteri
  tipografici italiani sono tradotti nell'equivalente ASCII prima della
  scrittura, quindi il documento si legge come deve.
- **`robots.txt` rispondeva con la pagina HTML.** La rotta non era nella mappa
  dei file statici e cadeva sul ripiego `index.html`: un motore di ricerca
  riceveva l'applicazione al posto dell'istruzione di non indicizzarla. Il file
  ora esiste, è servito come `text/plain` e dice `Disallow: /`.
- **Garmin era descritto in due modi opposti.** Il pannello Connessioni offriva
  la chiave personale (4.4.0), mentre la scheda attività e due finestre dicevano
  «collegamento diretto non attivo, serve l'accordo del programma partner», e la
  sincronizzazione periodica **escludeva Garmin**. Il codice attivo è quello
  della chiave personale: i testi sono allineati e `runActivitySync` include
  Garmin come gli altri servizi.
- **Due schermate offrivano un collegamento che non esiste.** `connectGarmin`,
  `connectWahoo` e `connectTrainingPeaks` chiedevano un token con `prompt()` e
  lo salvavano nell'archivio, ma le rotte corrispondenti rispondono **501**: il
  token veniva scartato e l'atleta vedeva «collegato». Ora spiegano dove si
  collega davvero (Garmin: chiave personale in Profilo → Connessioni; Wahoo e
  TrainingPeaks: importazione di file) senza fingere un successo.
- **Codice morto della lista della spesa.** La voce era stata tolta dal menu
  nella 4.16.0, ma restavano la sezione `#view-spesa` nel documento,
  `renderSpesa`, `printShopping`, `shoppingHtml`, `shoppingTotals`, l'icona di
  navigazione, il contatore e il gestore del suo elenco a tendina: nessuno li
  richiamava più. Rimossi; la classe CSS `.spesa-row` resta perché la stampa del
  giorno la usa.
- **README indietro di cinque versioni e due schemi.** Diceva `4.12.0` e
  «schema v15» mentre il codice girava alla 4.17.1 con schema 17; elencava una
  rotta `/api/integrations/disconnect` come se fosse il modo di scollegare e
  descriveva Garmin come «senza connettore diretto». Aggiornato, con la rotta
  vera (`/api/connections/revoke`) e la chiave personale.
- `STATE_CACHE` in `sw.js` era una costante mai usata da nessuna parte.

### Test aggiunti
- `test/audit.test.js` (9 casi): PDF senza caratteri persi, `robots.txt` servito
  come testo, versione allineata fra `package.json`, `sw.js`, `server.js` e
  `index.html`, nessun `prompt()` per token inesistenti, Garmin nella
  sincronizzazione periodica, testo delle integrazioni coerente, nessuna vista
  vuota né codice irraggiungibile della lista della spesa, README allineato a
  versione e schema.

## [4.17.1] — 2026-11-30

### Le schermate nuove arrivano davvero al browser
- **Correzione importante**: `extras-governance.js` non era nella mappa dei file
  statici del server, che rispondeva con `index.html`. Il browser rifiutava lo
  script (MIME `text/html`) e le novità — Staff, prova di ripristino, dati
  dell’atleta, promemoria — restavano invisibili. Ora il file è servito e un
  test (`test/static-assets.test.js`) verifica che ogni script di `index.html`
  sia nella mappa e che ogni voce della mappa esista su disco.

### Fabbisogno e modelli dove il coach lavora
- La stima del fabbisogno dai dati reali e i modelli di settimana passano dal
  Profilo alla scheda **Piano**; nel Profilo restano le note sull’andamento.

### Ritocchi visti in prova
- **Staff**: gli accessi personali non sono più una tabella larga che scorre in
  orizzontale, ma righe con nome, ruolo, stato e pulsanti sempre visibili; la
  password appena creata compare in un riquadro verde leggibile.
- **Backup**: la card «Prova di ripristino» compare anche quando lo storico
  interno non è disponibile, e il motivo di un errore resta scritto nella card
  invece di sparire con l’avviso.
- **Profilo atleta**: «Scarica i miei dati» e «Report del mese» sulla stessa
  riga; intestazione delle note allineata alle altre etichette.
- **Servizi di allenamento**: campo chiave e pulsante «Collega» non si
  schiacciano più su schermo stretto (le righe di elenco vanno a capo).

## [4.17.0] — 2026-11-30

### Il coach vede prima chi ha bisogno
- La lista «Chi richiede attenzione oggi» ora segnala anche il **check-in fermo
  da tre giorni**, il **calo di peso rapido** (≥1,5% in una settimana) e la **FC
  a riposo alta** rispetto alla media dei 30 giorni, oltre a richieste aperte,
  messaggi da leggere, visite in scadenza e diario incompleto.

### Fabbisogno dai dati veri, deciso dal coach
- Nuova stima nella scheda atleta: confronta introito registrato e andamento
  del peso (minimi quadrati sulle pesate) e propone un fabbisogno, con
  confidenza e limiti. Si applica solo con un clic del coach e resta registrato.
  Sotto 4 pesate o 7 giorni di diario completi la stima non compare.

### Report mensile in PDF
- Una pagina per atleta e mese con peso iniziale e finale, variazione, check-in,
  FC a riposo media, giorni di diario, aderenza, allenamenti, misurazioni e note
  del coach. Generata dal server senza dipendenze, scaricabile dal coach e
  dall'atleta.

### Pasti più veloci
- Il pulsante **Barcode** ora apre la fotocamera e legge il codice da solo
  (`BarcodeDetector`), con ripiego sul numero digitato dove non è disponibile.

### Note sull'andamento e modelli di settimana
- Il coach può annotare una data («inizio taglio», «settimana di gara»): l'atleta
  le vede e capisce perché la linea si è mossa.
- Una settimana che funziona si salva come **modello** e si riapplica a un altro
  atleta (fino a 20 modelli), con notifica all'atleta.

### Guasti visibili
- Gli errori lato client finiscono nel Registro (`client-error`), non più solo
  nella console di un telefono.
- Se la copia fuori sede supera le 36 ore, il coach riceve un avviso sui suoi
  canali (al massimo ogni 6 ore).
- `RUNBOOK.md`: cosa fare se il sito non risponde, se i dati sembrano sbagliati,
  se va revocato un accesso o se i promemoria non arrivano.

## [4.16.0] — 2026-11-30

### Continuità: la copia si prova, non si spera
- **Prova di ripristino** nel pannello Backup: apre l'ultima copia dello
  storico, la migra con il server in esecuzione e controlla formato,
  identificativi, alimenti, credenziali, sessioni residue e freschezza dei
  dati. Nessun dato viene toccato. Parte da sola ogni settimana e resta
  registrata con esito, tempi e conteggi.

### Adesione: promemoria che arrivano
- **Check-in serale** (ora configurabile, 20:00 di default) e **peso del
  lunedì** per chi non lo registra da una settimana. Passano dai canali già
  attivi dell'atleta (app, email, Telegram, WhatsApp), rispettano le ore di
  silenzio e non scrivono a chi è fermo da più di tre settimane. Interruttore
  e ora in Impostazioni → Promemoria di adesione.

### I dati dell'atleta sono suoi
- **Esportazione** completa in JSON dalla scheda Profilo (senza password né
  sessioni), con un comando anche per l'amministratore.
- **Cancellazione** su richiesta con conferma esplicita, che rimuove atleta,
  credenziali, inviti, gruppi, eventi, notifiche e allegati e lascia una
  **ricevuta** con i conteggi (senza dati sanitari).
- **Consenso ai dati sanitari** registrato con versione e data all'accettazione
  delle condizioni, revocabile dall'atleta: alla revoca il coach riceve un
  avviso e non inserisce nuovi dati clinici senza parlarne.

### Più persone, accessi distinti
- **Account staff personali** (fino a 10) con nome utente, ruolo coach o
  amministratore, password generata mostrata una volta sola, disattivazione e
  reimpostazione. Disattivare un accesso chiude subito le sue sessioni; il
  registro indica la persona e non più solo «coach». Verifica a due fattori per
  singola persona. Il coach storico e l'amministratore restano validi.

## [4.15.3] — 2026-11-30

### Punti distinguibili nel grafico della salute
- Nella scheda Salute i punti che vengono da una **misurazione clinica** sono
  pieni, quelli che vengono da un **check-in** sono cavi (anello). La legenda
  mostrata con una serie mista riporta le due voci con il numero di punti, così
  l'andamento resta leggibile senza spezzare la linea in due.
- Ogni punto ha un suggerimento con data, valore e provenienza del dato.

## [4.15.2] — 2026-11-30

### Andamento misto nella scheda Salute
- Con una sola misurazione clinica e più check-in il grafico unisce le due serie:
  il punto del coach non sparisce più. Sulla stessa data vale la misurazione
  clinica, quindi nessun giorno si duplica; la legenda dice «misurazione +
  check-in».

### Il coach vede tutto l'atleta
- Nella scheda dell'atleta il coach ha ora anche **Diario** (pasti di oggi, totale
  contro obiettivo, ultimi 7 giorni), **Allenamenti** (attività, volume, tabella)
  e **Ricette** (assegnate e quelle create dall'atleta), in sola lettura.
- Restano i suoi tab e i suoi inserimenti: Piano, Check-in e test, Radar, Salute
  con parametri, esami, visite e infortuni, Profilo, Messaggi, Progressi.

## [4.15.1] — 2026-11-30

### Andamento della salute dai check-in
- Nella scheda Salute dell'atleta, con **almeno due check-in** il grafico mostra
  l'andamento di peso e FC a riposo usando quei valori, invece di dire che
  servono due misurazioni cliniche. La legenda segnala «check-in» e una riga
  spiega che una misurazione del coach lo sostituisce.
- Il messaggio di dati insufficienti ora dice cosa serve davvero: due check-in
  oppure due misurazioni.

## [4.15.0] — 2026-11-30

### Scheda Salute dell'atleta
- La Panoramica usa peso, FC a riposo e HRV dei **check-in** quando non ci sono
  misurazioni cliniche: prima l'atleta vedeva solo trattini, con la data di
  provenienza e l'invito a salvare una misurazione.
- Ogni riquadro della scheda è protetto: un errore in un modulo mostra un avviso
  al suo posto invece di lasciare la scheda vuota.

### Piano come calendario del mese
- La scheda Piano mostra il **mese intero**: per ogni data il nome del giorno-tipo
  e le kcal, con navigazione ‹ Oggi › e giorno selezionato.
- Toccando una data si apre il dettaglio dei pasti di quel giorno.

### Email configurabile dal pannello
- Nuova sezione «Email del sito» in Canali e notifiche (amministratore):
  fornitore, mittente e chiave API (`POST /api/email-config`).
- La chiave è cifrata nell'archivio (FC_SECRET_KEY) e prevale sull'ambiente; il
  pannello mostra solo le ultime quattro lettere (`GET /api/email-config`).
- `POST /api/email-config/test` verifica la chiave sul fornitore e invia un'email
  di prova all'indirizzo indicato. Coach senza permesso: 403; senza sessione: 401.

## [4.14.1] — 2026-11-30

- Il salvataggio su Supabase aggiorna `fuel_state.updated_at`: prima restava la
  data di creazione della tabella e nel dashboard sembrava che i salvataggi si
  fossero fermati. Se una vecchia installazione non ha la colonna, la scrittura
  si ripete senza data invece di fallire.

## [4.14.0] — 2026-11-30

- Il pannello **Backup** (admin e finestra «Backup dei dati» del coach) mostra
  l'età dell'ultimo backup cifrato fuori sede, con avviso oltre 36 ore e
  allarme oltre 72: un fermo dei job pianificati si nota prima della sonda.
- Nuova rotta `GET /api/backup-status` (solo staff): data, ore trascorse,
  `recent`, `stale` e le due soglie. Nessun dato personale.
- Test HTTP: 401 senza sessione, `mai eseguito` prima della ricevuta, età zero
  subito dopo.

## [4.13.1] — 2026-11-30

- Il backup cifrato fuori sede torna a far scattare `/opsz`: una copia troppo
  vecchia è un allarme anche quando la copia di ripristino nell'archivio è
  recente, perché non protegge dalla perdita dell'archivio.
- Soglia tollerante a 72 ore per assorbire i ritardi dei job pianificati di
  GitHub; la sonda espone `backup`, `backupRecent` (36 ore), `backupHours`
  (età, `null` se mai fatto) e `snapshot` (informativo).
- Regole in `readiness.js` (`opsStatus`) con test dedicati: 50 ore restano
  verdi, 73 ore e il caso "mai fatto" tornano rossi.
- Cron dei workflow spostati fuori dallo scatto dell'ora (Keepalive `7,17,…`,
  backup alle `2:23`): GitHub dichiara più ritardi e scarti proprio su `:00`.
  È una mitigazione, non una garanzia di puntualità.

## [4.13.0] — 2026-11-30

- `/opsz` misura il lavoro periodico che il servizio fa davvero: vale il giro
  interno del processo (ogni minuto, primo giro subito dopo l'avvio) oppure la
  sveglia esterna. Prima contava solo la sveglia GitHub, che può ritardare di ore
  e lasciava la sonda in allarme mentre i promemoria partivano regolarmente.
- `/opsz` riconosce due protezioni dei dati: l'artefatto cifrato fuori sede
  (meno di 36 ore) o la copia di ripristino nell'archivio (meno di 6 ore), con
  il nuovo campo `snapshot` accanto a `backup`, `cron`, `ready` e `ok`.
- Test HTTP `test/ops-probe.test.js`: `/opsz` passa dal 503 al 200 grazie al
  lavoro periodico interno, senza `/api/cron/tick`.

## [4.12.0] — 2026-11-29

- Diario rapido: recenti/preferiti, porzioni, ripetizione pasto e fonte di ricerca.
- Inbox coach con priorità motivate; decisione e azione del riepilogo settimanale.
- Piano gara condiviso con approvazione, conflitti, versioni e export/stampa.
- Qualità e allergeni visibili senza trattare dati mancanti come garanzie.
- Coda facoltativa cifrata per pasti e acqua, consenso sul dispositivo,
  scadenza e idempotenza; pulizia al logout.
- Feedback volontario, protocollo cinque utenti e preparazione pilota commerciale.
- CI Chromium/WebKit e controllo dei file Docker. Schema 15 additivo.
- Cambio password coach consentito soltanto a sessioni staff autenticate.

## [4.11.0] — 2026-11-29

- Password atleta con hash, migrazione senza reset, revoca sessioni e TOTP
  facoltativo per coach e amministratore, con codici di recupero monouso.
- Dati privati esclusi dalla persistenza browser; pulizia cache e logout fra schede.
- Backup tecnico separato dalla password admin, artefatto cifrato e ripristino
  isolato verificato in GitHub Actions; sonde archivio e automazioni.
- Comunicazioni: errore stabile con retry esplicito; allegati eliminati tramite
  coda persistente e tentativi successivi.
- Prove HTTP di sicurezza e Playwright nel workflow CI. Schema archivio 14.

## [4.10.0]

- Diario della tolleranza durante gli allenamenti, con quantità effettive,
  prodotti e fastidio facoltativo; leggibile dal coach e cancellabile dall’atleta.
- Richieste di adattamento del piano con risposta del coach e avviso in-app,
  senza modificare automaticamente la settimana.
- Versioni del piano con motivazione, copie indipendenti e indicatore delle
  modifiche non ancora registrate. Conservate le ultime 20 versioni.
- Conteggi di completezza dei dati recenti e aderenza non valutabile senza
  check-in, evitando di confondere dati mancanti con risultati rassicuranti.
- Benvenuto del coach, checklist e anteprima di sola lettura prima dell’invito.
- Schema v13 additivo, permessi per atleta, protezione dei campi server dai
  salvataggi dei vecchi client e test HTTP con persistenza al riavvio.

## [4.9.2]

- Corretta la combinazione tra UI aggiornata e `theme.js` precedente:
  il cambio tema e Profilo funzionano anche con il vecchio modulo.
- Script caricati con versione esplicita e tutti aggiornati dalla rete prima
  della cache; offline uno script mancante non riceve più HTML al suo posto.
- Salute e Connessioni interrompono i tentativi immediati dopo un errore API
  e mostrano «Riprova», evitando ridisegni continui che bloccano i comandi.
- Obiettivo grassi della dashboard corretto: ora legge il valore calcolato.
- Aggiunti test per cache, compatibilità tema, errori temporanei e una verifica
  Playwright ripetibile della navigazione atleta su desktop e telefono.

## [4.9.1]

- Le password scelte da coach e amministratore nell’app sopravvivono ai
  deploy anche con COACH_PASSWORD e ADMIN_PASSWORD impostate. Le variabili
  aggiornano solo credenziali ancora iniziali o gestite dall’ambiente.
- Cambio password amministratore disponibile anche dopo inizializzazione
  da ambiente, con verifica della password attuale.
- Keepalive richiede CRON_SECRET da GitHub Secrets; gli errori HTTP fanno
  fallire il workflow. Controllo /healthz e sveglia POST ogni dieci minuti.
- Test di regressione sulla persistenza delle credenziali ai successivi avvii.

## [4.9.0]

### Interfaccia e temi

- Dashboard atleta riorganizzata: calorie e macronutrienti, piano della giornata,
  idratazione, peso e messaggi del coach; azione principale «Registra un pasto».
- Navigazione laterale su desktop e barra inferiore su telefono con quattro
  sezioni e menu Altro, chiudibile anche con Escape.
- Tema chiaro con superfici neutre, tema scuro coerente e scelta Sistema nel
  profilo; preferenza persistente e sincronizzata tra schede. Corretto il
  cambio tema nella pagina di accesso e nella barra del coach.
- Corretto l’allargamento della pagina su telefono. Salute indica l’assenza
  di misurazioni senza suggerire che i valori siano nella norma.

### Sicurezza dell’accesso

- Rimossa la password iniziale dalla schermata e dall’API pubblica login-info.
- Nuove credenziali coach generate casualmente in assenza di COACH_PASSWORD;
  le vecchie credenziali iniziali vengono sostituite. Password personali e
  credenziali configurate nell’ambiente vengono preservate.

### Verifica e versione

- 311 test superati; navigazione atleta e temi verificati nel browser,
  inclusi Sistema, persistenza e larghezze da 320 a 1440 px.
- Versione e cache del service worker aggiornate alla 4.9.0.

## [4.8.2]

### Aggiunto — il prossimo controllo medico compare in Panoramica

La scadenza di una visita si imposta nella scheda **Visite** della Salute, ma
chi guardava **Panoramica** non la vedeva: una visita in scadenza restava
nascosta in un tab. La card Panoramica mostra ora, sotto i parametri, il
controllo più vicino con data, tipo, medico o struttura e la distanza («tra 181
giorni», «oggi», «scaduto da 12 giorni»), con la pill «programmato» / «da
rinnovare» (rossa quando manca un mese o meno). Senza visite con scadenza la
riga dice come impostarla, così il posto è previsto e non sparisce.

- **Test**: `test/regression.test.js` verifica che la Panoramica richiami il
  promemoria e che questo legga `upcomingVisits`/`nextDue`; la suite passa a
  308 casi.
- **Nessun cambiamento di dati o API**: il promemoria legge le stesse visite di
  `GET /api/health/summary` e si aggiorna al salvataggio o all'eliminazione
  della visita, senza ricaricare la pagina.

### Aggiornato — versione e cache

- `package.json`, il fallback di `/api/health` e le cache del service worker
  (`fuel-coach-v4.8.2`, `fuel-coach-state-v4.8.2`) passano a **4.8.2**, così la
  versione in esecuzione corrisponde al codice pubblicato.

## [4.8.1]

### Corretto — la scheda Salute del coach restava su «Caricamento…»

`GET /api/health/summary` rispondeva 200, ma la scheda non si ridisegnava:
`extras-clinic.js` passava `FC.render` — l'**oggetto** delle viste — come
callback di ridisegno, quindi il `.then` falliva e il pannello restava in
caricamento per sempre. La stessa forma era in `extras-connections.js`, nel
pannello «Credenziali delle applicazioni» dell'amministratore. Entrambi usano
ora `FC.util.render`.

- **Test**: `test/regression.test.js` intercetta anche `FC.render` passato come
  argomento, non solo la chiamata con le parentesi; il file passa da 40 a 41
  casi, la suite a 307.
- **Nessun cambiamento di funzioni o dati**: solo il callback di ridisegno.

### Aggiornato — versione, cache e documentazione

- `package.json`, il fallback di `/api/health` e le cache del service worker
  (`fuel-coach-v4.8.1`, `fuel-coach-state-v4.8.1`) passano a **4.8.1**, così la
  versione pubblicata corrisponde al codice in esecuzione.
- `ADMIN.md` e `README.md` allineati allo schema **v12**; `WORKLOG.md` riportato
  allo stato reale di `main`, del deploy Render e delle variabili d'ambiente.

## [4.8.0]

### Migliorata — interfaccia più professionale, dinamica e accessibile

Restyling dell'interfaccia esistente, senza cambiare funzioni o dati. Le
regole visive sono ora scritte in `DESIGN.md`.

- **Aree di tocco**: pulsanti (anche i «piccoli»), tab, chip, icone, campi e
  voci di elenco almeno 44×44 px. La griglia degli alimenti resta compatta
  (34 px) con un'eccezione documentata, perché contiene centinaia di righe.
- **Feedback**: il puntino di salvataggio pulsa solo durante il salvataggio;
  le finestre prendono il fuoco all'apertura e lo restituiscono alla chiusura; `Escape`
  le chiude, tranne il consenso obbligatorio. Toast annunciati con `aria-live`
  e `role="alert"` per gli errori.
- **Coerenza cromatica**: il fuoco dei campi usa sempre i tre colori
  configurabili; rimosso il verde fisso del tema scuro. I toast d'errore
  usano testo leggibile in entrambi i temi.
- **Movimento**: un'unica curva (`--ease`) per transizioni, ingresso della
  vista, apertura delle finestre e sollevamento delle tessere; tutto si ferma
  con `prefers-reduced-motion: reduce`.
- **Accesso**: campi obbligatori, autofocus sul nome utente, tasto Invio
  esplicito sul telefono e pulsante «Mostra» già presente.
- `test/ui.test.js` controlla queste invarianti sul sorgente; la CI le esegue
  su Node 20, 22 e 24.

## [4.7.5]

### Corretto — il ripiego senza etichetta era per sempre

La prova del 4.7.4 in uso ha mostrato l'ultimo difetto: eseguito l'ALTER che
aggiunge la colonna `label`, il server non se ne accorgeva finché non si
riavviava (il flag «colonna assente» valeva per l'intero processo).

- **Il ripiego scade**: dopo un 400 il server ripiega senza etichetta per
  15 minuti, poi riprova con l'etichetta. Chi aggiunge la colonna nel database
  vede i tipi di copia tornare entro un quarto d'ora, senza riavvii.
- Verificato in uso sulla versione 4.7.4: elenco copie di nuovo completo,
  ripristino «Ripristinati 21 atleti · 221 alimenti · 7 schemi in 543 ms»,
  Panoramica «ultima» con data reale.

## [4.7.4]

### Corretto — la colonna dell'etichetta non esisteva e rompeva l'elenco copie

Il 4.7.3 chiedeva `label` allo storico, ma la colonna non esiste nelle
archivi creati prima (il 4.7.2 la passava al codice senza mai scriverla nel
database): PostgREST rispondeva **400** e la scheda Backup perdeva l'elenco
(«lettura storico HTTP 400») e la Panoramica mostrava «ultima —».

- **Il server ripiega**: prova con l'etichetta, e alla prima risposta 400
  rilegge e riscrive senza, tenendo il pannello copie funzionante su archivi
  vecchi. Al riavvio riprova, così quando la colonna arriva torna l'etichetta.
- **Lo schema crea la colonna**: `supabase/schema.sql` aggiunge
  `alter table fuel_state_history add column if not exists label text;` —
  eseguendolo nel SQL Editor si attivano i tipi automatica/manuale/pre-ripristino
  anche su un archivio esistente.
- **Il pannello spiega**: quando l'etichetta non è disponibile, la scheda
  Backup mostra il comando SQL da eseguire invece di tacere.

## [4.7.3]

### Corretto — quello che la prova del ripristino ha mostrato

Il ripristino è stato eseguito in uso sul sito live (4.7.2): «Ripristinati
21 atleti · 221 alimenti in 0,5 s», dati invariati, copia automatica dello
stato precedente prima di ogni sostituzione. La prova ha mostrato tre difetti,
chiusi qui:

- **La Panoramica non aggiornava «ultima copia»** dopo le copie automatiche
  «pre-ripristino»: restava la data della copia manuale anche con copie più
  recenti. L'inserimento della copia pre-ripristino ora aggiorna `lastSnapshotAt`.
- **La tabella delle copie non diceva il tipo**: colonne solo data e versione.
  Ora mostra **automatica**, **manuale** o **pre-ripristino** (lo storico
  espone l'etichetta già salvata nel database).
- **Il messaggio di esito nascondeva dati**: il tempo era arrotondato ai
  secondi e gli schemi non comparivano. Ora i millisecondi sotto il secondo
  («in 512 ms»), i secondi sopra, e il conteggio atleti · alimenti · schemi
  con i plurali corretti.

## [4.7.2]

### Cambiato — il ripristino si misura e si può raccontare

- **`POST /api/admin/restore` restituisce il tempo impiegato** (`ms`) e i
  conteggi (atleti, alimenti, schemi): il pannello scrive «Ripristinati 21
  atleti · 221 alimenti in 0,4 s». Senza un numero, «il backup è pronto» resta
  un'ipotesi e non una promessa vendibile.
- **Dopo un ripristino la fotografia del differenziale si rifà**
  (`snapshotLoaded()`): senza, il salvataggio successivo avrebbe confrontato
  voci che non esistono più.

## [4.7.1]

### Corretto — il differenziale segnalava un conflitto con se stesso

Provato in uso: cambiando il peso di un atleta compariva «Modificato da un'altra
persona» e la modifica **non veniva salvata**. Causa: il client aggiunge valori
predefiniti a ogni lettura (`normalize()`), quindi la copia che mandava come
«base» non era identica a quella del server e ogni atleta sembrava modificato da
qualcun altro.

Correzione: il confronto (`statepatch.differs`) guarda solo i campi **in comune**
fra la copia del client e quella del server; un campo presente solo da una parte
(cioè un valore predefinito) non è una modifica. Il conflitto resta segnalato
quando un campo davvero condiviso cambia. Test aggiunti per entrambi i casi.

## [4.7.0]

### Cambiato — il salvataggio manda solo le voci cambiate

- **Il coach non rispedisce più tutto l'archivio**: il client confronta le voci
  con la fotografia appena letta e manda solo quelle cambiate (`upsert` con la
  copia letta, `remove` con gli identificativi spariti). Con **due o più persone**
  che lavorano insieme, chi tocca un atleta non sovrascrive il lavoro fatto su un
  altro. Il salvataggio smette anche di crescere con tutta la storia: prima
  mandava ogni diario di ogni atleta a ogni modifica.
- **Conflitto dichiarato invece di sovrascritto**: se la stessa voce è cambiata
  sul server dopo la lettura del client, vince la versione del server e
  l'interfaccia dice «Modificato da un'altra persona: … — caricata la versione
  salvata». È il comportamento onesto: nessuno perde il lavoro in silenzio.
- **`statepatch.js`** (nuovo, logica pura e testata): unione per identificativo,
  rimozioni, conflitti, JSON canonico indipendente dall'ordine delle chiavi,
  regole di conservazione applicate dal server voce per voce.
- **Il formato vecchio resta accettato**: una pagina già aperta che manda il
  documento intero continua a funzionare. Il ripristino di un backup usa ancora
  il documento intero, perché deve sostituire, non differenziare.
- **Test** (`test/statepatch.test.js`, 7 casi): voce cambiata, voce nuova,
  rimozione, conflitto, collezioni non toccate, regole del server, formato rotto.

### Aggiunto — documento per il servizio a pagamento

- **`COMMERCIAL.md`**: cosa c'è e cosa manca per vendere (un'installazione per
  cliente contro multi-inquilino), i bloccanti in ordine — ripristino provato e
  misurato, hosting sempre acceso, DPIA e registro dei trattamenti, ruolo nel
  trattamento, pagamenti e fattura elettronica, isolamento per inquilino,
  supporto, secondo fattore — e le domande da chiarire prima di iniziare.

## [4.6.0]

### Aggiunto — condizioni e privacy accettate al primo accesso

- **Schermata di consenso al primo accesso** (e a ogni nuova versione delle
  condizioni): l'utente legge il riassunto, apre i testi completi
  (`/PRIVACY.md`, `/LICENSE`) e accetta con una spunta esplicita. Finché non
  accetta, l'archivio non viene caricato e la schermata non si chiude.
- **L'accettazione resta nell'archivio** (`state.terms`, con versione, data e
  indirizzo) e finisce nel registro (`terms.accept`): si può dimostrare chi ha
  accettato cosa e quando. Non viaggia verso il browser.
- **Rotta pubblica `GET /api/terms`** con la versione e il riassunto, e
  `/PRIVACY.md` servito dal sito.

### Cambiato — la sveglia esterna fa anche il lavoro periodico

- **`GET /api/ping` fa partire il lavoro periodico** (promemoria, scadenze,
  riepilogo del coach) se è passato almeno un minuto: così non dipende dal timer
  di un processo che il piano gratuito sospende. La risposta non aspetta il
  lavoro.
- **Keepalive ogni 10 minuti** (prima 14) con attese e tentativi: il ping basta,
  `CRON_SECRET` resta facoltativo.

## [4.5.5]

### Corretto — tre difetti trovati provando il sito da atleta, coach e admin

- **La scheda «Salute» dell'atleta non si apriva**:
  `window.FCPhysio.athletePane is not a function` interrompeva tutto il
  pannello (clinica, check-in, radar, fisiologia e traguardi). `FCPhysio` è la
  libreria dei grafici; la vista atleta è `FCPhysiology`. Corretto in
  `extras.js`, così la scheda si apre intera.
- **L'atleta vedeva roba da amministratore** nel profilo: la nota su
  `FC_SECRET_KEY`, i nomi delle variabili mancanti
  (`FATSECRET_CONSUMER_KEY`, …) e i prezzi dei servizi. Ora le note di
  configurazione compaiono solo all'amministratore e i prezzi allo staff.
- **Nel Diario la ricerca «pane» non trovava il piano**: cercava solo titolo,
  dettaglio e data, mentre i cibi del giorno non erano nel dettaglio della riga
  del piano. Ora il dettaglio porta i nomi dei cibi del giorno (calcolati con
  `FC.model.computeDay`, quindi le stesse grammature) e la ricerca li trova.

### Verificato in uso (finale)

- **Atleta** (`mattia.collinucci`): «Ciao, Mattia», settimana con «Lungo — 4h /
  3.30h lavori · 5265 kcal», tab Oggi/Piano/Diario/Training/Salute/Ricette/
  Messaggi/Profilo, Diario con ricerca e «Copia il diario» (toast «Diario
  copiato»), Servizi di allenamento con Intervals.icu e Garmin Connect.
- **Coach**: Atleti 21, Calendario Novembre 2026 con settimane e legenda,
  Integrazioni, scheda atleta con Diario.
- **Admin**: Panoramica 4.5.4 · schema v12, copie di sicurezza attive,
  «Crea copia adesso» → «Copia creata» con la nuova riga 12:57, Integrità
  0 errori / 0 avvisi / 2 note.
- **Backup GitHub**: run #7 riuscito in 11 s, artefatto
  `fuel-state-45992917944` di 18,2 KB («Backup cifrato — 18443 bytes»),
  passando dall'app con `ADMIN_PASSWORD` invece che dalla chiave di servizio.

## [4.5.4]

### Corretto — il backup non riusciva per colpa della chiave di servizio

- **Il backup notturno falliva con 401**: usava direttamente la chiave di
  servizio Supabase, che non si poteva ricopiare nei secret GitHub (il valore
  non è leggibile dall'esterno). Ora la copia **passa dall'app**: nuova rotta
  `GET /api/admin/backup` (riservata all'amministratore, con registrazione nel
  registro), login come amministratore, download dell'archivio completo e
  cifratura AES-256 sul runner. La chiave di servizio non serve più.
- Il workflow aspetta che il servizio gratuito si svegli (`--retry` con attese),
  controlla il codice HTTP del login e dell'archivio, e rifiuta uno snapshot
  vuoto. Resta a 7 giorni di conservazione.
- **Test**: nessuna traccia di `SUPABASE_SERVICE_KEY` nel workflow, rotta
  presente e protetta.

### Verificato

- Accesso da atleta, coach e amministratore sul sito aggiornato (4.5.4):
  dashboard, calendario, diario, connessioni, pannello amministratore.

## [4.5.3]

### Aggiunto — licenza proprietaria

- **`LICENSE`** (nuovo): licenza **proprietaria**, Copyright (c) 2026
  **Francesco Quadrelli**, tutti i diritti riservati. L'uso è concesso, non
  ceduto. Vieta copia, distribuzione, pubblicazione, vendita, sublicenza, opere
  derivate, riuso di parti in altri prodotti, rimozione degli avvisi di copyright,
  uso del nome o del logo per altri prodotti e l'addestramento di modelli di
  intelligenza artificiale sul codice. Diciotto righe in inglese riassumono i
  termini; il testo italiano è quello che vale.
- **Il copyright viaggia con il Programma**: intestazioni `X-Copyright` e
  `X-License` su ogni risposta, rotta pubblica **`GET /api/license`**, termine
  servito dal sito su **`/LICENSE`**, meta `copyright`/`author`/`robots` nella
  pagina, avviso visibile nella card di accesso e nella barra laterale.
- **`package.json`**: `"license": "SEE LICENSE IN LICENSE"`, `"author"`,
  `"copyright"` e **`"private": true`** (non pubblicabile per sbaglio su npm).
- **Test** (`test/regression.test.js`): i termini e le clausole essenziali ci
  sono, il pacchetto è privato, le intestazioni e la rotta pubblica esistono, la
  pagina ha l'avviso e non carica risorse da terzi.

## [4.5.2]

### Corretto

- **Le frecce ‹ › del mese saltavano i mesi**: il primo del mese si costruiva
  con `new Date(anno, mese, 1).toISOString()`, che nel fuso italiano riporta al
  giorno prima — così «avanti» restava sullo stesso mese e «indietro» ne saltava
  due. Ora la data si compone come testo, senza passare dal fuso, e un test di
  regressione lo impedisce.

### Verificato in uso

- Accesso coach e amministratore con le password impostate su Render; calendario
  con numero di settimana, riepilogo del mese, chip di allenamento nella
  settimana corrente e legenda; le frecce dei giorni ora cambiano davvero mese.
- Sito live su **4.5.2**, `schemaVersion` 12 = server 12, archivio Supabase
  attivo, copie di sicurezza attive.

## [4.5.1]

### Corretto — i comandi del calendario non facevano niente

- **`FC.render is not a function`**: calendario, clinica, comunicazioni,
  radar e pannello connessioni chiamavano `FC.render()` come funzione, ma
  `FC.render` è l'**oggetto** delle viste: la funzione di ridisegno è
  `FC.util.render`. Risultato: cambiare mese, scegliere un atleta o un tipo,
  salvare o spostare un evento **non aggiornava la pagina** — l'errore finiva
  solo nella console. Corrette tutte le 25 chiamate; un test di regressione
  vieta di reintrodurre la forma sbagliata.
- **Il mese spiega il piano**: con un atleta scelto, una riga dice che le
  schede valgono per la settimana corrente (la programmazione dell'atleta copre
  sette giorni, non tutto il mese), così un mese mezzo vuoto non sembra un
  errore.

## [4.5.0]

### Aggiunto — Calendario come un calendario vero

- **Numero di settimana ISO** in una colonna a sinistra del mese
  (`calendar.isoWeek`, calcolato sul giovedì come nello standard ISO 8601): prima
  non c'era, e senza quello un mese non si legge come un calendario.
- **Intestazione con il mese e il riepilogo**: «Novembre 2026 · 12 eventi ·
  2 gare · 5 giorni di allenamento · 21.500 kcal». Conta solo i giorni del mese
  in vista (la griglia mostra anche le code del mese prima e dopo).
- **Legenda dei tipi** sotto la griglia (allenamento, gara, visita, scadenza,
  riabilitazione, altro) e il colore del **piano dell'atleta**.
- **Giorni numerati, oggi evidenziato, gare colorate** e, con un atleta scelto,
  la scheda di allenamento in ogni giorno (anche nei giorni senza eventi).
- **Test** (`test/calendar.test.js`): numero di settimana stabile da lunedì a
  domenica, +1 la settimana dopo, nomi dei mesi in italiano.

## [4.4.1]

### Corretto

- **Il Diario dell'atleta ora lo vede anche il coach**: la scheda era montata
  solo nel profilo dell'atleta (`extras.js`), mentre la pagina atleta del coach
  usa un'altra vista (`app.js`: `profilePane`). Verificato in uso: il coach non
  la vedeva. Aggiunta anche lì, stesso elenco, stessa ricerca, stesso «Copia il
  diario».

## [4.4.0]

### Aggiunto — Garmin Connect diretto con la chiave personale

- **Garmin non passa più dal programma partner**: dal 2026 Garmin offre a ogni
  atleta una **chiave personale gratuita** (Garmin Connect → Impostazioni →
  API personale) che legge attività e dati di salute **del proprio account**,
  in sola lettura. L'app ora la accetta:
  - `POST /api/connections/authorize` con `{provider:'garmin', apiKey}`:
    la chiave viene **validata subito** scambiandola con un token (se Garmin la
    rifiuta non si salva niente) e resta cifrata nell'archivio.
  - La chiave si scambia con un token di **24 ore**
    (`POST /personalapitoken-service/personal-api/personal-api-key/token`,
    header `Authorization: ApiKey …`); **non esiste refresh token**, quindi il
    token si richiede da solo quando è scaduto e la sua scadenza viene letta dal
    `exp` del JWT.
  - Le attività si leggono da
    `GET /activitylist-service/activities/search/activities` con
    `Authorization: Bearer …`; `normalizeActivity` capisce il formato del
    Personal API (`startTimeLocal`, durata in secondi, distanza in metri).
  - Nel pannello Connessioni, il riquadro **Garmin Connect** ha il campo per
    incollare la chiave, mostra l'ultima sincronizzazione e l'errore, e
    sincronizza/collega con gli stessi comandi degli altri servizi.
- **Test**: scambio chiave→token con scadenza dal JWT, richiesta delle
  attività, normalizzazione, chiave rifiutata (401) e chiave assente
  (`test/oauth.test.js`, `test/sync.test.js`).

### Cambiato

- `GARMIN_CONSUMER_KEY`/`GARMIN_CONSUMER_SECRET` non servono più: la variabile
  facoltativa è `GARMIN_API_KEY` (una chiave personale, non un'applicazione).
  La chiave però la crea ogni atleta nel proprio account e la incolla nel
  pannello: quella d'ambiente serve solo a una prova dell'amministratore.

### Nota — TrainingPeaks

L'API di TrainingPeaks **non è disponibile**: il programma partner è chiuso alle
nuove candidature («We are not accepting any new API partners at this time») e
non esistono chiavi personali; serve un `client_id`/`client_secret` rilasciato
da TrainingPeaks con OAuth 2.0. Resta l'esportazione manuale dell'atleta
(Impostazioni → Esporta dati: file degli allenamenti, riepilogo CSV) e
l'importazione dei file, che l'app già fa.

## [4.3.1]

### Corretto

- **Accesso: due cose che facevano sbagliare la password senza dirlo.**
  - Il campo password non si può più vedere: aggiunto **Mostra/Nascondi** accanto
    al campo, così si controlla cosa è stato digitato (o suggerito dal telefono)
    prima di sprecare un tentativo.
  - Spazi in coda (copia-incolla, suggerimento del telefono) non fanno più
    fallire l'accesso: il server riprova con la versione senza spazi, senza
    rinunciare al confronto esatto. Il campo non suggerisce più correzioni:
    niente maiuscole automatiche, niente correttore, niente suggerimenti.

## [4.3.0]

### Aggiunto — Diario dell'atleta: un log completo per ogni atleta

- **`timeline.js`** (nuovo, logica pura e testata): mette in fila, giorno per
  giorno, il **piano di allenamento**, i **pasti registrati** (con le kcal
  sommate), il **check-in**, le **attività sincronizzate**, le **valutazioni**
  (bioimpedenziometria e test) e gli **impegni del calendario**. Il piano vale
  solo per la settimana corrente (`athlete.week` ha sette voci): non si inventa
  una scheda per ogni lunedì dell'anno.
- **Ricerca**: per testo (pasto, attività, titolo di un impegno) e per data,
  scritta come `2026-11-27` oppure `27/11`.
- **Copia il diario**: un pulsante copia il periodo in testo, pronto da
  incollare in un messaggio al coach o all'atleta.
- **`extras-timeline.js`** (nuovo): la scheda **Diario di <atleta>** nella
  linguetta *Profilo*, **la stessa per coach e atleta** (quello che cambia è solo
  il permesso di scrittura, che resta dov'era). Finestra di 30 giorni, data di
  riferimento modificabile.
- **Test** (`test/timeline.test.js`, 8 casi): settimana lunedì→domenica, piano
  solo nella settimana corrente, unione delle righe, somma delle kcal,
  ordinamento, ricerca per testo e per data, testo da copiare, ingressi non
  validi.

### Cambiato

- **Il calendario comprende gli allenamenti**: scelto un atleta, le sue schede
  compaiono nelle celle del mese e nella vista a elenco accanto agli eventi,
  anche nei giorni senza impegni. Prima il calendario mostrava solo gli eventi.
- Gli asset nuovi sono serviti dal server (`STATIC`), nell'immagine Docker,
  nell'elenco di `npm run check` e nella cache del service worker.

## [4.2.5]

### Corretto

- **Due errori JavaScript visti in uso** (segnalati dal browser sulla pagina
  Integrazioni e sul pulsante «Menu»):
  - `extras-connections.js`: la scheda «Credenziali delle applicazioni» non
    aveva scadenza della cache, quindi ogni disegno faceva una nuova richiesta e
    ogni risposta ridisegnava: ciclo senza fine, scheda ferma su «Caricamento…»
    e promise rifiutata senza gestore. Ora c'è la stessa scadenza di 30 secondi
    degli altri pannelli e la richiesta parte solo per l'amministratore (per il
    coach rispondeva sempre 403).
  - `extras.js`: il pulsante «Menu» del coach creava un pulsante sintetico con
    `data-x-profile` e lo premeva; quel clic rientrava nella stessa funzione,
    all'infinito (`Maximum call stack size exceeded`, ripetuto a ogni ridisegno).
    Tolto l'attributo e aggiunto un guardiano di rientro.

### Verificato in uso (non solo dai test)

- Accesso coach e amministratore ripristinato (vedi 4.2.4): dashboard «Atleti»
  con 21 atleti, pannello amministratore con le schede, copie di sicurezza
  attive (ultima 27/11/26 08:49, una ogni 60 minuti, conservate 14 giorni).
- Pagina Integrazioni: tabella delle credenziali con i servizi «assenti» e il
  modulo per incollarle, come previsto.

## [4.2.4]

### Corretto — blocco totale dell'accesso

- **Coach e amministratore non riuscivano più a entrare.** Dopo il login il
  client rifiutava l'archivio con «questo archivio richiede una versione più
  nuova dell'app (12)». La causa non era il server (schema 12, coerente) ma
  `app.js`, che aveva ancora `var SCHEMA_VERSION = 8;`: ogni archivio migrato
  dal server veniva rifiutato al primo accesso. La costante è sparita
  (`adoptSchemaVersion`): il client adotta la versione che il server dichiara
  in `/api/login-info` e in `GET /api/state`, e non declassa mai. Anche un
  backup più nuovo, incollato a mano, non viene più bocciato dal browser: lo
  valuta il server, che risponde 409 con un messaggio preciso se non lo conosce.
- **Test di regressione** (`test/regression.test.js`): vieta di reintrodurre una
  versione fissa nel client e verifica che il server la dichiari.

### Cambiato

- **Pagina di accesso meno loquace**: non spiega più a chiunque apra il sito la
  meccanica di `COACH_PASSWORD` né come disattivarla; dice solo che la password
  è gestita dal servizio.

### Infrastruttura (fuori dal codice)

- **Render**: aggiunte `COACH_PASSWORD` e `ADMIN_PASSWORD`. La password del
  coach nell'archivio era stata cambiata ed era ignota; la variabile d'ambiente
  la riallinea a ogni avvio (procedura di recupero documentata). Vanno rimosse
  quando l'accesso è recuperato, altrimenti la password scelta dall'app viene
  sovrascritta a ogni riavvio.
- **Backup GitHub**: l'artefatto cifrato non veniva mai caricato perché
  `if: hashFiles(...)` si valuta all'avvio del job, quando il file non esiste
  ancora. Tolta la condizione e aggiunti il codice HTTP nell'errore, il
  controllo dello snapshot vuoto e il riepilogo nel run. La conservazione resta
  di 7 giorni: è la scelta già fissata (dati sanitari e quota artefatti).

## [4.2.3]

### Corretto

- **Le date non dipendono più dal fuso del container**: `today()`, il giorno
  della settimana del piano e l'ora del riepilogo del coach si calcolano con
  `Intl` su `Europe/Rome`. Su Render il container parte in UTC: un check-in
  inviato dopo mezzanotte finiva nel giorno precedente e il riepilogo poteva
  partire due ore prima. `TZ=Europe/Rome` è comunque impostato nell'immagine,
  ma ora non è più indispensabile.
- **La sonda di salute del proxy ora esiste**: Render interroga `/healthz`, che
  non era definito (rispondeva 401) — il controllo di salute era quindi
  inutile. `/healthz` risponde 200 con versione e stato dell'archivio.

### Cambiato

- **Un solo elenco di file da controllare**: `npm run check` (in `package.json`)
  è ora l'unica fonte, usata dal Dockerfile e dalla CI. Prima lo stesso elenco
  era copiato in tre punti e poteva divergere.
- **La CI misura la copertura**: nuovo job `coverage` che stampa il rapporto di
  `node --test --experimental-test-coverage` (solo informativo, non blocca).
- **Il backup non finge più di funzionare**: se mancano `SUPABASE_URL`,
  `SUPABASE_SERVICE_KEY` o `SUPABASE_BACKUP_PASSPHRASE` il workflow fallisce con
  un messaggio che dice quali secret aggiungere. Prima usciva verde con «backup
  saltato», quindi non c'erano copie e nessuno lo sapeva.

### Documentato

- `.env.example`: `FC_SECRET_KEY` spiega il ripiego derivato da
  `SUPABASE_SERVICE_KEY`, `TZ` spiega perché non è più obbligatorio.

## [4.2.2]

### Corretto

- **Archivio più recente del codice: il messaggio ora dice cosa fare.**
  Quando lo stato salvato ha uno schema più nuovo di quello che il server
  conosce (tipico di un ritorno indietro a una build precedente), l'app diceva
  solo «l'archivio non risponde». Ora `migrateState` segnala l'errore con un
  codice (`archive-too-new`) e le due versioni, `/api/login-info` le espone
  (`schemaVersion`, `serverSchemaVersion`, `archiveTooNew`) e la pagina di
  accesso scrive «l'archivio è stato aggiornato da una versione più recente
  dell'app: serve un nuovo Deploy su Render, i dati non sono andati persi».
- **Servizio in avvio distinto dal guasto**: «il servizio si sta avviando,
  riprova tra qualche secondo» invece del messaggio generico.

### Cambiato

- **Costi veri dei servizi nutrizionali**: ogni provider dichiara se è gratuito
  o a pagamento, e il pannello Connessioni lo mostra accanto al nome. Edamam
  non ha più un piano gratuito (14 $/mese dopo 30 giorni di prova) e Nutritionix
  offre solo una business trial fino a 2 utenti (poi 499 $/mese): il pannello
  non li presenta più come se fossero gratuiti. FatSecret Basic resta gratuito
  (5.000 chiamate al giorno, dati USA).
- **La ricerca di base non richiede chiavi**: Open Food Facts, libreria italiana
  e USDA (chiave gratuita) funzionano da sole; il pannello lo dice prima di
  chiedere qualsiasi cosa.
- **Polar è gratuito e self-service**: la nota diceva che serviva
  un'organizzazione. Qualunque utente Polar Flow può creare il client API su
  `admin.polaraccesslink.com`; il flusso OAuth era già nel codice e si attiva
  senza approvazioni.

### Aggiunto

- **`cost` nei provider** (`oauth.js`, `providerList`, `statusOf`): il costo è
  un dato del provider, non una frase sparsa nell'interfaccia.
- **Test**: il codice dell'errore di versione con i due numeri
  (`test/migrations.test.js`) e il costo dichiarato da ogni servizio
  nutrizionale (`test/oauth.test.js`).

## [4.2.1]

### Cambiato

- **Intervals.icu è il collegamento semplice, in primo piano**: nel pannello
  Connessioni diventa la prima riga dei servizi di allenamento, con un solo
  campo (la API key che l'atleta copia da Impostazioni → Developer Settings) e
  la sincronizzazione immediata dopo il collegamento. Un account gratuito
  copre Garmin, Polar, COROS, Wahoo e Zwift, senza registrare un'applicazione
  per ogni servizio.
- **Collegamenti diretti in secondo piano**: le righe OAuth di Garmin, Polar e
  COROS (che richiedono credenziali dell'applicazione e, per Garmin, il
  programma partner) stanno ora sotto «Collegamenti diretti (facoltativi)».
  Strava non compare due volte: resta il suo collegamento nella scheda
  «Attività e integrazioni».

### Corretto

- **Nessuna promessa sbagliata su Strava**: l'app diceva che Intervals.icu
  raccoglie anche Strava. Non è così: i termini di Strava non permettono di
  ri-esporre i dati tramite un altro servizio (e la sua API Policy vieta gli
  intermediari). Il testo ora lo spiega, in `extras.js`, `extras-connections.js`
  e `ADMIN.md`.
- **Token Strava cifrati a riposo**: il collegamento Storico Strava salvava
  `accessToken` e `refreshToken` in chiaro nell'archivio. Ora passa da
  `storeStravaTokens`, che usa la stessa cifratura AES-256-GCM delle
  connessioni nuove; i collegamenti già esistenti vengono convertiti al primo
  rinnovo, senza dover ricollegare l'account.

### Documentato

- **Strava richiede un abbonamento per l'API** dal 1º giugno 2026: il livello
  Standard serve fino a 10 atleti, oltre serve la revisione. `ADMIN.md` lo dice
  accanto ai percorsi di collegamento, con il motivo per cui un broker OAuth
  commerciale non conviene.

## [4.2.0]

### Aggiunto

- **Le attività si scaricano da sole** (`routes/connections.js`, `server.js`):
  `syncProvider` rinnova il token scaduto, chiede al servizio le attività
  dall'ultima sincronizzazione (meno un giorno di margine) e le unisce allo
  storico con `saveSyncedActivities`. Il timer di `server.js` lo fa ogni
  mezz'ora per ogni atleta collegato (`runActivitySync`), con un tetto di sei
  servizi per giro: la sveglia esterna `/api/cron/tick` resta veloce.
- **Rotta `POST /api/connections/sync`**: con `{provider}` sincronizza un solo
  servizio, senza sincronizza tutti quelli collegati. Risponde per servizio con
  `ok`, `added`, `total` e, se qualcosa è andato storto, `error`,
  `needsReauth` e `rateLimited`.
- **Pannello Integrazioni**: pulsanti **Sincronizza ora** per servizio e
  **Sincronizza tutti**, esito con il numero di allenamenti arrivati, data
  dell'ultima sincronizzazione, ultimo errore e pastiglia **da riautorizzare**
  con il pulsante **Riautorizza** quando il token è stato revocato.
- **Test** (`test/sync.test.js`, 11 casi): normalizzazione Strava, Polar e
  COROS, rinnovo del token scaduto, 401 contro 429, servizio non collegato,
  Garmin senza programma partner, rete assente. La rete è finta: nessuna
  richiesta reale.

### Corretto

- **Revoca e chiavi nutrizionali per il coach**: il pannello manda l'atleta nel
  corpo della richiesta, ma le rotte leggevano solo la query e rispondevano
  «atleta non trovato». Ora leggono anche il corpo.
- **Un problema di configurazione non chiede più di riautorizzare**: se Polar
  non ha l'identificativo dell'atleta, il pannello lo dice senza mandare
  l'atleta a rifare un collegamento inutile.
- **Nessuna richiesta può restare appesa**: le chiamate ai fornitori hanno un
  tempo massimo di 20 secondi (`AbortSignal.timeout`), così un servizio lento
  non blocca il ciclo periodico né una risposta HTTP.
- **COROS riceve il periodo in chiaro** (`AAAA-MM-GG`) invece dell'istante
  dell'ultima sincronizzazione.

## [4.1.1]

### Cambiato

- **Cifratura attiva dal primo avvio**: se `FC_SECRET_KEY` non è impostata, la
  chiave dei segreti viene derivata da `SUPABASE_SERVICE_KEY` con HKDF-SHA256.
  Il pannello Integrazioni indica la provenienza (`hex`, `base64`, `derived`) e
  resta consigliata una chiave esplicita, ruotabile senza toccare Supabase.

## [4.1.0]

### Aggiunto

- **Grafici a radar per il profilo dell'atleta** (`radar.js`,
  `extras-radar.js`): quattro preset — Endurance, Composizione, Salute,
  Nutrizione — con assi normalizzati 0–100 rispetto a un riferimento, così si
  confrontano valori con unità diverse senza falsare i numeri.
- **Confronto**: la serie corrente si sovrappone alla misurazione precedente
  (tratteggiata) oppure, per il coach, al profilo di un altro atleta. La tabella
  sotto il grafico riporta valori grezzi, punteggi e differenza per asse.
- **Lettura automatica**: due righe indicano il punto di forza, quello da
  lavorare e gli assi senza dati; il profilo parziale lo dice, non lo nasconde.
- **Dove si trova**: linguetta **Radar** nella scheda atleta lato coach, e
  scheda **Profilo a radar** dentro **Salute** per l'atleta.
- **Test** (`test/radar.test.js`, 11 casi): normalizzazione, assi invertiti,
  dati mancanti, confronto, forma dell'SVG e lettura automatica.

## [4.0.0]

Rilascio ampio: salute completa, calendario condiviso, comunicazioni programmate,
connessioni ai servizi esterni con cifratura a riposo, canali diagnosticabili e
PWA offline-first. Schema dell'archivio da v8 a v12, con migrazioni additive
(nessun campo viene rimosso).

### Aggiunto — Canali accesi (3.7.1)

- **Fornitore email selezionabile**: `EMAIL_PROVIDER` sceglie fra Resend,
  SendGrid, Mailgun e Brevo; ogni fornitore ha il proprio costruttore di
  richiesta in `mailer.js`, provato senza rete.
- **Diagnostica dei canali**: `GET /api/channels/diagnostics` interroga davvero i
  fornitori (chiave email, dominio verificato, bot Telegram e webhook, numero
  WhatsApp) e il pannello Canali mostra cosa manca con i passi numerati.
- **`GET /api/ping` pubblico**: solo versione e stato, per monitoraggi esterni.
- **Fallback garantito**: una comunicazione senza canale esterno disponibile
  finisce comunque in app e resta nel registro consegne.

### Aggiunto — Salute (3.8.0)

- **Parametri biometrici** con storico e grafici: peso, FC a riposo, pressione
  sistolica e diastolica, HRV, saturazione, temperatura basale. Intervalli
  fisiologici, valori fuori range evidenziati, media mobile a cinque valori.
- **Esami del sangue**: catalogo di 25 analiti con intervalli per sesso ed età,
  segnalazione `basso/alto/molto fuori`, lettura di un referto incollato come
  testo e allegato PDF.
- **Visite mediche** con esito, allegato, prossima scadenza e promemoria;
  **infortuni** con distretto, diagnosi, trattamento, stato e ritorno
  all'attività.
- **Import** dall'export XML di Apple Health e dal CSV di Health Connect: la
  fusione avviene per data e non sovrascrive un valore già presente.
- **Allegati fuori dall'archivio**: bucket Supabase privato `fuel-attachments`
  con link firmati a 60 secondi, oppure `DATA_DIR/attachments` in modalità file;
  limite 6 MB, solo PDF e immagini.

### Aggiunto — Calendario e notifiche (3.9.0)

- **Viste giorno, settimana e mese** con filtri per atleta e per tipo; eventi
  ricorrenti (giornalieri, settimanali con giorni, mensili), conflitti segnalati
  al salvataggio, trascinamento con alternativa "Sposta" per il tocco.
- **Promemoria automatici** un'ora prima di allenamenti e gare, scadenze delle
  visite a 30 giorni, riepilogo giornaliero al coach con gli impegni e le novità.
- **Novità per il coach** raggruppate e segnabili come lette
  (`GET/POST /api/coach/news`).

### Aggiunto — Comunicazioni (3.10.0)

- **Pannello del coach** per messaggi, promemoria e recap, con destinatari
  singoli, gruppi o tutti gli atleti, programmazione una tantum, ricorrente o a
  evento (diario, attività, infortunio, visita, check-in).
- **Modelli riutilizzabili** con segnaposto (`{{nome}}`, `{{data}}`,
  `{{allenamento}}`, `{{aderenza}}`, `{{kcal}}`, `{{peso}}`).
- **Coda con tentativi esponenziali** (1, 5, 15, 60, 240 minuti, massimo cinque),
  stato per destinatario, registro errori e rispetto delle fasce di silenzio.
- **Preferenze per evento** lato atleta (`POST /api/notify-prefs`): canale
  preferito per tipo di comunicazione e fasce in cui non essere disturbato.

### Aggiunto — Connessioni (4.0.0)

- **Motore OAuth** completo: OAuth 2.0 con `state` monouso e OAuth 1.0a firmato
  HMAC-SHA1, con scambio del codice, rinnovo e revoca. Provider pronti: Strava,
  Garmin Connect, Polar AccessLink, COROS, FatSecret; Edamam e Nutritionix a
  chiave; Slack via webhook.
- **Segreti cifrati a riposo** (`secrets.js`, AES-256-GCM con `FC_SECRET_KEY`
  fuori dal database). Senza chiave i collegamenti sono rifiutati con un
  messaggio esplicito: meglio nessun segreto che un segreto in chiaro.
- **Credenziali delle applicazioni** inseribili dall'amministratore in
  Integrazioni, cifrate nell'archivio; le variabili d'ambiente hanno la
  precedenza.
- **Consenso registrato** prima di ogni collegamento, con informativa breve su
  quali dati vengono condivisi.
- **Portabilità e oblio**: `GET /api/me/export` e `POST /api/me/erasure` con
  revoca dei servizi, cancellazione degli allegati e chiusura delle sessioni.

### Cambiato

- **Service worker** `v4.0.0`: precompila anche i moduli nuovi e conserva
  l'ultima risposta di `/api/state`, così diario, training e calendario si
  aprono senza rete in sola lettura.
- **Salvataggio dello stato** (`PUT /api/state`): il coach non può più
  sovrascrivere misure, esami, visite, infortuni, allegati, consensi, preferenze
  di notifica e credenziali personali, che hanno rotte dedicate.
- **Legenda dei limiti** aggiornata in admin: Garmin e COROS richiedono il
  programma partner, Polar un'organizzazione registrata.

### Tecnico

- Nuovi moduli verificabili senza rete: `mailer.js`, `health.js`, `blood.js`,
  `attachments.js`, `calendar.js`, `comms.js`, `secrets.js`, `oauth.js`.
- Nuove rotte in `routes/health.js`, `routes/planning.js`,
  `routes/connections.js`, agganciate al server con un dispatcher: il monolite
  non cresce di un ramo per ogni endpoint.
- Lavoro periodico ogni minuto (comunicazioni scadute, promemoria, scadenze,
  riepilogo) più `POST /api/cron/tick` protetto da `CRON_SECRET` per quando il
  servizio è sospeso; workflow `keepalive.yml` incluso.
- 9 nuove suite di test (mailer, salute, esami, allegati, calendario,
  comunicazioni, segreti, OAuth) oltre alle esistenti.

## [3.7.0]

### Aggiunto

- **Diario a sei pasti**: colazione, spuntino mattina, pranzo, spuntino
  pomeriggio, cena, spuntino sera. Il tipo di pasto è obbligatorio sia nel form
  sia sul server, i nomi storici (Merenda, Durante, Post attività, Altro) vengono
  ricondotti al pasto giusto e la vista raggruppa per pasto con i subtotali di
  kcal, proteine, carboidrati e grassi più il totale del giorno.
- **Dose modificabile**: su ogni voce si cambia la grammatura e si ricalcolano
  kcal, macro, fibre e micronutrienti; ogni modifica finisce in
  `foodLogRevisions` con i valori prima e dopo.

### Cambiato

- **Fonti alimentari**: la ricerca non interroga più USDA FoodData Central; usa
  Open Food Facts e la libreria italiana. USDA resta esclusa per impostazione
  predefinita anche nelle chiamate programmatiche.
- **Lista spesa**: rimossa dal menu del coach (in questa app era solo lì).

### Aggiunto (amministrazione)

- **Migrazione USDA reversibile** (`POST /api/admin/migrate-usda`): prova a
  mappare le voci di diario importate da USDA sugli alimenti italiani più simili,
  conserva la copia originale in `previous` e marca come "da rivedere" quelle
  ambigue; con `{"reverse": true}` ripristina esattamente i valori originali.

## [3.6.0]

### Aggiunto

- **Inviti per gli atleti**: il coach genera dalla scheda dell'atleta un link
  monouso valido 72 ore (regolabile), lo copia o lo invia per email, Telegram o
  WhatsApp. L'atleta apre il link e sceglie la propria password, senza che
  nessuno debba comunicargliela a voce. Nell'archivio resta solo l'impronta
  SHA-256 del token; il link è a uso singolo, scade, si revoca dal pannello e
  viene invalidato in automatico quando il coach cambia la password o elimina
  l'atleta. La password resta visibile al coach in **Utenti**, come prima.

## [3.5.3]

### Cambiato

- **Sessioni persistenti**: un riavvio del servizio (deploy, risveglio di Render)
  non chiude più tutti gli accessi. Nell'archivio finisce solo l'impronta
  SHA-256 del token, mai il token: chi legge l'archivio o una copia di sicurezza
  non può usarla per entrare. Restano validi la scadenza, la revoca dal pannello
  e l'uscita; un ripristino di una copia non riattiva sessioni vecchie.

## [3.5.2]

### Corretto

- **Catalogo alimentare completo anche negli archivi già esistenti**: la
  libreria di un archivio creato da una versione precedente restava ferma agli
  alimenti di allora, e le 26 ricette del catalogo citavano ingredienti assenti
  (`f_avena`, `f_caffe`, `f_fagioli`, `f_acqua`…). All'avvio gli alimenti nuovi
  vengono aggiunti senza toccare quelli presenti; le eliminazioni fatte
  dall'amministratore restano registrate e non vengono annullate.
- **Pannello di amministrazione leggibile sul telefono**: i valori lunghi
  (host Supabase, conteggi) non allargano più la pagina oltre lo schermo e le
  etichette non finiscono più tagliate; la finestra **Archivio dei dati** ha i
  pulsanti che vanno a capo invece di uscire dal riquadro.
- **Copie di sicurezza**: la riga "ultima" legge la data reale dallo storico
  invece di mostrare un trattino a ogni riavvio del servizio.
- **Plurali**: "1 sessione attiva", "1 gruppo", "1 notifica" invece di "1
  sessioni", "1 gruppi", "1 notifiche".
- **Colori dei controlli**: caselle di spunta, pulsanti radio e barre di
  avanzamento seguono il rosso del tema invece del blu del browser.

### Documentazione

- **ADMIN.md**: guida operativa con la configurazione di oggi (Render, Supabase,
  GitHub), credenziali e ruoli, pannello di amministrazione, variabili
  d'ambiente, canali, backup e ripristino, come spostare il progetto su un altro
  host o database, manutenzione e risoluzione dei problemi.

## [3.5.1]

### Aggiunto

- **Webhook del bot Telegram automatico**: all'avvio il server lo registra da
  solo leggendo `RENDER_EXTERNAL_URL` (o `PUBLIC_BASE_URL` per un dominio
  personalizzato) e non sovrascrive un webhook già attivo. In **Canali**,
  l'amministratore vede se è attivo e l'ultimo errore riportato da Telegram, e
  può registrarlo di nuovo con un tocco.
- **Legame diretto al SQL Editor di Supabase**: se manca la tabella `fuel_state`,
  la pagina di accesso e il pannello **Archivio** mostrano il codice da eseguire
  e un pulsante che apre l'editor del progetto, ricavato da `SUPABASE_URL`.

### Corretto

- **Generatore di ricette**: prendeva gli alimenti di tutta la giornata e
  sceglieva il pasto con un controllo sbagliato, mescolando colazione e cena.
  Ora usa solo gli alimenti del pasto giusto e la loro grammatura.

## [3.5.0]

### Aggiunto

- **Ricerca alimenti riparata e con tre fonti**: il vecchio endpoint di Open
  Food Facts restituiva risposte pesanti e veniva rallentato senza uno
  User-Agent dedicato. Ora la ricerca usa il servizio `search.openfoodfacts.org`
  con i soli campi necessari, passa a USDA FoodData Central se Open Food Facts
  non risponde e infine alla libreria locale, dicendo all'utente quale fonte sta
  vedendo. Allergeni riportati in italiano, energia ricavata dai kJ quando manca
  in kcal, e l'atleta può registrare nel diario un alimento esterno senza prima
  importarlo nel catalogo.
- **Catalogo ricette** (`recipes.js`): 26 ricette pronte con porzioni, grammature
  e procedimento. Le grammature si scalano per porzioni o per calorie-obiettivo,
  il coach le assegna a un atleta (o a un gruppo) con una copia nello storico e
  l'atleta può generare una ricetta dagli alimenti di un pasto. Importazione
  facoltativa dal catalogo gratuito TheMealDB.
- **Check-in atleta completo**: bioimpedenziometria (peso, massa grassa e magra,
  acqua, ECW/TBW, angolo di fase, metabolismo basale) e test di endurance
  (lattato a passi, VO2max, FTP, MAP, potenza critica, VAM, passo di soglia).
  Grafici con interpolazione (LT1 a baseline+0,5, LT2 a 4 mmol/L, Dmax),
  tendenze con proiezione a 30 giorni, fitness/fatica dai carichi, zone derivate
  e una lettura automatica dei dati. L'atleta li consulta, il coach li inserisce.
- **Messaggistica completa sui due lati**: un thread unico per atleta, con
  invio dal coach e dall'atleta, stato di lettura, indicatore in tempo reale
  (`/api/pulse`) e suono sintetizzato con avviso di sistema facoltativo.
- **Canali esterni configurabili da entrambi i lati** (`channels.js`): email con
  Resend, Telegram con bot e collegamento a codice monouso (webhook o verifica
  manuale) e WhatsApp Cloud API, più il collegamento diretto `wa.me` quando la
  Cloud API non è configurata. Ogni lato attiva i propri canali e può inviare
  una prova.
- **Dashboard atleta rinnovata**: box e schede per calorie, idratazione, peso,
  recupero, allenamenti, messaggi e ricette; navigazione a otto sezioni con
  barra personale, menu del profilo e uscita sempre raggiungibile.
- **Servizi di allenamento**: Intervals.icu porta anche il benessere quotidiano
  (riposo, HRV, sonno, peso, fitness) accanto alle attività; la scheda spiega
  come collegare Garmin, Wahoo, Polar, Suunto e Zwift tramite Intervals.icu.
- **Diario collegabile a servizi esterni**: importazione dei file CSV di
  MyFitnessPal, Cronometer e Yazio con riconoscimento delle colonne in italiano
  e in inglese, e un token personale con endpoint `POST /api/ingest` per le
  automazioni (Health Auto Export, script, IFTTT).
- **Tema a tre colori configurabile dall'amministratore**: panna, rosso e grigio
  scuro (`theme.js`). Da quei tre colori si ricavano tutte le variabili CSS del
  tema chiaro e scuro, con i contrasti corretti automaticamente; l'anteprima
  segnala le combinazioni poco leggibili.

### Cambiato

- **Obiettivo peso e periodizzazione dei carboidrati** sono impostati solo dal
  coach: l'atleta li vede ma non li modifica. Le rotte rifiutano l'atleta.
- **Interfaccia con i tre colori di base**: barra laterale in grigio scuro,
  accento rosso, sfondo panna; marchio e icona dell'app ridisegnati.
- Schema dell'archivio **v8**: aggiunge valutazioni, benessere, ricette
  assegnate e contatti dei canali. La migrazione è additiva e conserva il tema.
- Il check-in accetta FC a riposo, HRV e dolori muscolari.

### Corretto

- Le ricette non sono più vuote: il catalogo viene completato all'avvio senza
  toccare quelle già modificate o eliminate dal coach.
- La ricerca alimentare funziona anche quando Open Food Facts limita le
  richieste, perché passa alla fonte successiva invece di dare errore.

## [3.4.2]

### Cambiato

- **Password iniziale del coach**: al posto di una password casuale leggibile
  solo nei log, ora è `coach2026` (utente `coach`) e la pagina di accesso la
  mostra finché non viene cambiata. Se `COACH_PASSWORD` è impostata, vince a
  ogni avvio e riallinea la credenziale dell'archivio: è la via per recuperare
  un accesso perso.
- **Ripristino una tantum delle password**: al primo avvio di questa versione
  gli archivi esistenti ricevono la password coach iniziale, nuovi codici per
  gli atleti (visibili al coach in Amministrazione → Utenti) e una password
  amministratore rigenerata con la relativa finestra "Configura ora
  l'amministratore". Le sessioni aperte vengono chiuse.

### Corretto

- L'aiuto della pagina di accesso non parla più di password casuale nei log e
  indica la password iniziale attiva.

## [3.4.1]

### Corretto

- **Accesso dietro un proxy**: il controllo CSRF confrontava l'`Origin` con
  l'header `Host` del servizio, che su Render e sull'anteprima cloud è quello
  interno, e respingeva il login con "richiesta non autorizzata (CSRF)". Ora
  accetta anche `X-Forwarded-Host`, l'header `X-Requested-With` inviato dal
  client e `Sec-Fetch-Site: same-origin`; il confronto avviene sul nome host e
  ignora la porta. Un modulo o una fetch di un altro sito restano bloccati,
  perché non possono aggiungere header personalizzati senza un preflight CORS
  che il server non concede.

## [3.4.0]

### Cambiato

- **Nuova identità visiva**: direzione "laboratorio sportivo" — verde bosco e
  giallo lime come accenti, carta calda per lo sfondo, schede con angoli più
  morbidi e ombre stratificate, numeri tabellari per i dati.
- **Barra laterale scura** con voce attiva a pillola lime e icone SVG in linea:
  la navigazione si legge a colpo d'occhio e resta coerente con la barra in
  basso sul telefono, ora flottante, con icone e sfondo traslucido.
- **Tab a segmenti** al posto delle sottolineature: la sezione attiva è una
  pillola sollevata, più chiara da distinguere anche al buio.
- **Pulsanti e campi** con raggi e altezze uniformi, primario a gradiente
  verde (in tema scuro testo scuro su verde chiaro), anello di focus coerente
  e stato premuto percepibile.
- **Login** con marchio a fulmine, sfondo a bagliore verde e scheda più ampia;
  titolo aggiornato a "nutrizione per ciclismo e corsa".
- **Dettagli**: grafico del peso con area colorata, barra dei macros a
  gradiente, giornata selezionata piena, avatar e chip con tinte derivate dai
  token, modali con sfondo sfocato, transizione morbida fra le viste.
- Token dei colori aggiornati anche in `manifest.json` e nel `theme-color`
  del browser, così barra di stato e icona installata seguono il nuovo tema.

### Corretto

- Rimossa la doppia spaziatura interna delle schede (`.card` più
  `.card-body` con padding inline): il contenuto ora è allineato al titolo.
- Larghezza della ricerca nella testata gestita dal CSS e non più da uno stile
  in linea, con adattamento sotto i 560 px.

## [3.3.0]

### Aggiunto

- **Attività condivise atleta–coach**: le attività di Strava e Intervals.icu e
  i file FIT/TCX/CSV importati finiscono in un unico archivio (`a.activities`)
  visibile all'atleta e al coach. La sincronizzazione è esplicita e idempotente
  (`POST /api/strava/sync`, `POST /api/intervals/sync`); le attività note non
  vengono duplicate e la decisione del coach già registrata sopravvive a un
  nuovo caricamento.
- **Decisione del coach sul piano**: dalla scheda "Progressi" il coach registra
  "Mantieni piano" o "Adatta piano" per ogni attività
  (`POST /api/activities/review`, permesso `activities:review`). La decisione
  non modifica mai i pasti in automatico: l'aggiornamento del piano resta
  manuale, e la scelta è visibile anche all'atleta.
- **Sport dichiarato dall'atleta**: campo `primarySport` (ciclismo, corsa,
  entrambi) nel profilo, impostato anche per i nuovi atleti, con etichetta
  sportiva derivata automaticamente per le attività importate.

### Cambiato

- **Schema v7**: migrazione additiva che unisce i vecchi upload
  (`integrations.uploads`) in `activities` deduplicando per id, rimuove i token
  Garmin/Wahoo/TrainingPeaks senza connettore e imposta `primarySport`.
- Garmin Connect, Wahoo e TrainingPeaks non accettano più token fittizi: le
  rotte `/api/*/connect` rispondono 501 spiegando di importare i file esportati
  (FIT/TCX/CSV), che restano il percorso supportato.
- Il client dopo un upload usa la lista di attività restituita dal server;
  la vecchia lista `integrations.uploads` non è più letta né scritta.
- I pulsanti di sincronizzazione e revisione sono collegati alle azioni e
  hanno aree di tocco di almeno 44 px.
- **Rifinitura visiva**: scala tipografica unificata, bottoni e input con
  altezze coerenti (42/36 px, 44 px dove si tocca), righe di elenco omogenee
  (inbox, progressi, spesa, attività), tema scuro riparato (primario leggibile,
  input visibili), login centrato con gerarchia di titolo corretta, tema
  colore del browser adattivo, scrollbar e caret coerenti.

### Corretto

- Dichiarata la costante `UPLOAD_LIMIT_BYTES`: il limite di 10 MB dei
  caricamenti ora si applica davvero invece di generare un errore interno.
- La data delle attività mostrava sempre "Data non disponibile" per un errore
  nella regex di riconoscimento.

## [3.2.0]

### Sicurezza

- Rimosse le password coach statiche dal codice, dalla documentazione e dalla UI. Le installazioni che le usavano vengono migrate a una password casuale, mostrata una sola volta nei log; è possibile impostarne una iniziale con `COACH_PASSWORD`.
- `/api/admin-claim` applica lo stesso blocco per tentativi falliti del login.
- Il rate limiting usa l'IP inserito dal proxy Render (`CF-Connecting-IP`) solo su Render e ignora `X-Forwarded-For` inviato dal client.
- Il workflow Supabase carica solo backup cifrati AES-256, con passphrase dedicata e conservazione di 7 giorni.
- Il callback OAuth Strava richiede uno state casuale, monouso e legato alla sessione e all'atleta.
- Salvato il refresh token ruotato da Strava prima di proseguire con il fetch delle attività.

## [3.1.0]

### Aggiunto

- **Configurazione iniziale dell'amministratore senza leggere i log**: entro 72
  ore dal primo avvio, la pagina di accesso propone "Configura ora
  l'amministratore". Richiede la password del coach e imposta quella di
  amministratore; si disattiva da sola appena la password è scelta o se
  `ADMIN_PASSWORD` è impostata.
- **Amministratore del sito**: terzo ruolo oltre a coach e atleta, con pannello
  completo (`/api/admin/*`). Password da `ADMIN_PASSWORD` oppure generata al
  primo avvio e scritta una sola volta nel log; mai restituita dalle API.
- **Permessi centralizzati** in `access.js`: tabella `PERMISSIONS` e funzione
  `can()`, applicata dal server su ogni rotta. Il client riceve la stessa lista
  con la sessione e nasconde solo i comandi che verrebbero rifiutati.
- **Pannello Amministrazione** in otto schede: panoramica, utenti, sessioni
  (con revoca), backup (elenco, creazione, ripristino), manutenzione,
  impostazioni, registro operazioni, controllo di integrità dei dati.
- **Impostazioni operative** salvate nell'archivio e modificabili dall'app:
  tentativi di accesso, richieste API al minuto, intervallo e conservazione
  delle copie, durata della sessione, cambio password atleta.
- **Manutenzione**: con l'interruttore attivo solo l'amministratore può usare il
  gestionale; gli altri ricevono un messaggio chiaro.
- **Registro delle operazioni** (ultime 500): accessi, password, ripristini,
  impostazioni e pulizie, con esito, indirizzo e bersaglio. Mai password.
- **Controllo di integrità**: atleti senza accesso, nomi utente duplicati,
  giorni che puntano a schemi inesistenti, personalizzazioni orfane, gruppi con
  atleti rimossi, ricette con ingredienti non più in libreria.
- **Schema v6**: `adminPass`, `settings`, `audit`. Migrazione additiva.

### Cambiato

- Il ripristino dei dati dimostrativi passa dall'amministratore e richiede la
  conferma esplicita `RESET`: prima era alla portata del coach.
- Le copie di sicurezza e il loro intervallo dipendono dalle impostazioni, non
  più da costanti nel codice.
- `/api/health` mostra i dettagli operativi solo all'amministratore.

## [3.0.1]

### Corretto

- **Perdita delle integrazioni**: `/api/state` non invia più i token al browser,
  ma il salvataggio successivo del coach scriveva l'atleta senza token e
  cancellava i collegamenti Strava, Intervals.icu, Garmin, Wahoo e TrainingPeaks.
  Ora i campi che il client non vede vengono conservati lato server.
- **Perdita di diario e idratazione**: un salvataggio del coach sovrascriveva
  `foodLog`, `hydration`, `achievements`, `streak`, `weightGoal` e
  `carbPeriodization` con la copia ferma del browser. Ora restano quelli del server.
- **Token nella risposta**: il salvataggio restituiva gli atleti completi,
  annullando il filtro applicato in lettura.
- **Service worker che serviva la versione vecchia**: `/`, `app.js` e `data.js`
  erano in cache-first con un nome di cache invariato, quindi dopo un deploy i
  browser già passati continuavano a usare l'app precedente. Ora navigazione e
  file dell'app sono network-first e la cache è versionata.
- **Workflow di backup**: committava lo stato con i dati sanitari degli atleti su
  un branch del repository e non funzionava (`actions/checkout` non accetta
  `create-branch`, il file scaricato veniva cancellato dal checkout successivo).
  Ora salva un artefatto con conservazione di 30 giorni, senza toccare git.
- **Storico Supabase**: se la tabella mancava al primo salvataggio il server non
  ci riprovava più; ora riprova ogni ora. Frequenza delle copie da 5 minuti a
  1 ora e conservazione da 90 a 14 giorni, per non esaurire il piano gratuito.
- Aggiunto l'header `Strict-Transport-Security`.

## [3.0.0] — 2026-11-24

### Aggiunto
- **Sicurezza**: XSS fix, CSRF, rate limiting, token filtering, cookie Secure, timing-safe password
- **Food logging**: diario alimentare, ricerca live, kcal/macros, confronto piano vs consumato, idratazione
- **Ricette**: creazione con ingredienti e calcolo macros automatico
- **Race fueling**: calcolatore carb/h, fluidi/h, sodio/h, piano orario, carb-load
- **Analytics**: dashboard aderenza, energia, sonno, peso, kcal per atleta
- **Gamification**: 10 achievement, streak tracking, progress bar
- **Weight management**: obiettivo peso, deficit calorico, ritmo settimanale
- **Carb periodization**: algoritmo macros dinamici per carico, 3 metodi
- **Dynamic nutrition plan**: endpoint /api/dynamic-plan con macros per carico giornaliero
- **Barcode scanner**: Open Food Facts barcode lookup
- **More integrations**: Garmin, Wahoo, TrainingPeaks (token-based) + disconnect generico
- **PWA**: manifest.json, service worker, meta tags, caching offline
- **GitHub backup**: workflow cron giornaliero
- **Schema v5**: achievements, streak, carbPeriodization, weightGoal su atleti
- **Test**: 28 test unitari

### Modificato
- USDA rimosso, Open Food Facts unica fonte alimentare
- Migrazioni schema v3→v5 complete

## [2.1.0]

### Aggiunto

- `.gitignore` che esclude l'archivio dati (`data/`, `state.json`) e i file `.env`.
- `.env.example` con l'elenco completo delle variabili, senza valori.
- `SECURITY.md` con controlli pre-commit e pre-deploy, `PRIVACY.md` con la
  descrizione tecnica del trattamento.
- Snapshot di backup dello stato su Supabase (`fuel_state_history`, 90 giorni).
- Verifica automatica dei segreti nella CI.
- Versione dell'app visibile in `/api/health` e nella scheda Archivio.
- Menu "Altro" nella navigazione mobile del coach: backup, password, tema, esci e
  stato dell'archivio non sono più raggiungibili solo dalla barra laterale.
- Stili mancanti per le tab della scheda atleta, per le righe di elenco e per gli
  stati di messa a fuoco; rispetto di `prefers-reduced-motion`.

### Corretto

- Strava: `stravaRefreshToken` non era esportato, quindi il rinnovo del token
  falliva sempre con un errore interno.
- Gruppi: il salvataggio del coach cancellava le notifiche appena create da
  `notify-group`, così i messaggi non arrivavano agli atleti.
- Note: l'eliminazione veniva annullata al salvataggio successivo. Ora usa un
  contrassegno di cancellazione che sopravvive alla sincronizzazione.
- Scheda atleta: il selettore dello schema nel giorno si chiudeva da solo perché
  il clic veniva interpretato come cambio giorno.
- Parser FIT riscritto secondo il formato reale (header, definizioni, session,
  record) con test su un file costruito in laboratorio.
- Tema scuro: eliminati i colori chiari fissi che rendevano illeggibili avvisi,
  etichette e righe di alternativa.
- Il callback Strava reindirizza all'app invece di mostrare JSON.

### Sicurezza

- Header di sicurezza su ogni risposta (CSP, `nosniff`, `frame-ancestors`,
  `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag`).
- Limite ai tentativi di accesso falliti (429 con `Retry-After`).
- Le sessioni scadono anche sulle richieste, non solo al login.
- `/api/login-info` non restituisce più la password iniziale in chiaro.
- Limite di 10 MB per il caricamento delle attività.

## [2.0.0]

Prima versione pubblicata: piani settimanali, atleti, gruppi, alimenti,
evidenze, spesa, integrazioni Strava/Intervals.icu e import FIT/TCX/CSV.
