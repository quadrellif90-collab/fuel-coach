# Riconciliazione di roadmap, piano, backlog e storia

Verifica eseguita il 31/12/2026 sulla versione **5.203.0** (schema archivio v18) e registrata con la versione **5.204.0**. Le fonti primarie sono i sorgenti e le prove del repository; il confronto è stato fatto con `ROADMAP.md`, `roadmap.js`, `Docs/PIANO-COMPLETAMENTO.md`, `Docs/BACKLOG-COMPLETAMENTO.md`, `CHANGELOG.md`, `Docs/MASTER-ROADMAP.md`, `WORKLOG.md`, `audit/STATE.md`, `Docs/AGENT-HANDOFF.md`, `Docs/DECISIONI.md`, `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` e i documenti di privacy e visibilità. Nessun dato reale è stato letto o modificato; nessun servizio o deploy è stato eseguito.

**Stato della verifica.** La classificazione si basa sulle prove nominate nel repository e sulle regole di `roadmap.js`; l'esito della suite e della build di questa versione è registrato in `CHANGELOG.md` e `WORKLOG.md`. Le voci che richiedono un'evidenza esterna (account, dispositivi, documenti firmati, pilota, pagamenti, SLA) restano distinte e non vengono dichiarate completate.

---

## 1. Esito in una pagina

- **Roadmap operativa unica:** `ROADMAP.md`, 16 milestone e **102 passi** dopo il ritiro del duplicato `M15-05`. **79/102 chiusi (77%)**: 77 passi di codice verificati dalla regola `roadmap.js` e 2 decisioni manuali storiche chiuse (`M15-02`, `M15-03`). **23 passi aperti**, tutti manuali: 3 implementati ma non verificati (`M1-03`, `M1-04`, `M3-06`), 1 aperto documentale/legale (`M4-03`) e 7 bloccati da decisione (`M2-04`, `M4-04`, `M5-01`, `M5-02`, `M5-04`, `M5-05`, `M15-04`).
- **Backlog 01–42:** 8 completati e verificati, 15 implementati ma non verificati, 9 aperti, 5 obsoleti (i cinque residui del contratto dei sei temi), 5 bloccati da decisione.
- **Duplicati verificati e rimossi:** `M15-05` («Il modello di vendita è scelto prima di pagamenti e ricevute») duplicava `M5-01`; il requisito resta su `M5-01` e il passo è stato ritirato da `ROADMAP.md`, `roadmap.js` e `test/roadmap.test.js`. I sei temi del piano 5.69.1 sono obsoleti dopo la tavolozza sola della 5.141.0; il testo storico resta in archivio.
- **Stale corretti in `ROADMAP.md`:** l'intro di M9 («Sono aperti» mentre è 10/10), le decisioni M15-02 e M15-03 (superate rispettivamente da Web Push e dalle stime AI da foto con chiave personale), le note manuali di M1-03, M1-04, M3-06, M4-03, M4-04, M5-01, M5-02 e M15-04.
- **Documenti:** `Docs/PIANO-COMPLETAMENTO.md` è archiviato come base 5.69.1; il testo originale del backlog è conservato in `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md`; `Docs/BACKLOG-COMPLETAMENTO.md` è diventato il registro riconciliato di attività, evidenze e lavoro manuale; `CHANGELOG.md` e la storia restano il racconto dei rilasci, non una lista di cose da fare.
- **Evidenza esterna non dichiarata:** DPIA formale, registro approvato, ruoli GDPR e DPA non sono fatti (esistono solo bozze tecniche); nessun pilota eseguito; nessuna consegna reale di notifiche o prova su account/provider o dispositivi reali; nessun pagamento, contratto o SLA; Render è sospeso dal billing (`/healthz`, `/api/ping`, `/opsz` → `503`); la CI GitHub del candidato non è dichiarata verde senza averla vista.

## 2. Una sola roadmap operativa e il rapporto fra i documenti

| Documento | Ruolo | Regola di uso |
|---|---|---|
| `ROADMAP.md`, `roadmap.js`, `scripts/roadmap.js`, `test/roadmap.test.js` | **L'unica roadmap operativa** | 15 milestone e 90 passi. Lo stato dei passi di codice si calcola dal repository; i passi manuali restano quelli scritti dalla persona e sono marcati **manuale**. |
| `Docs/BACKLOG-COMPLETAMENTO.md` | Registro delle attività 01–42, delle evidenze e del lavoro manuale/esterno | Non è una seconda roadmap: non aggiunge passi di codice senza una regola in `ROADMAP.md`; tiene priorità, responsabile, accettazione, dipendenze e distinzione fra codice verificabile e lavoro manuale. |
| `Docs/RICONCILIAZIONE-ROADMAP.md` (questo documento) | Verbale di riconciliazione, classificazione, mappa ID, doppioni e archivio | Si aggiorna quando si riconcilia una voce o si chiude un duplicato; non sostituisce la roadmap. |
| `Docs/PIANO-COMPLETAMENTO.md` | **Archivio storico** della base 15/12/2026 (produzione 5.69.1, commit `a61efa3`) | Conserva il piano, la matrice competitiva e il contratto dei sei temi; non è più operativo. Le sezioni sono classificate qui sotto e nel banner del file. |
| `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md` | Testo originale delle 42 attività (15/12/2026) | Conservazione storica integrale; nessuna casella aggiornata qui. |
| `CHANGELOG.md` | Storia dei rilasci, versione per versione | Dice cosa è stato rilasciato, non cosa resta aperto. Le versioni e le prove si verificano contro il repository. |
| `Docs/MASTER-ROADMAP.md`, `WORKLOG.md`, `Docs/AGENT-HANDOFF.md`, `audit/STATE.md` | Storia operativa, passaggio di consegne e registro del controllo | Si aggiornano nello stesso commit del lavoro; non sono elenchi di lavoro aperto alternativi. |
| `Docs/DECISIONI.md`, `Docs/DPIA-REGISTRO-TRATTAMENTI.md`, `Docs/PROTEZIONE-DATI.md`, `Docs/RAPPORTO-VISIBILITA.md` | Decisioni confermate, bozze tecniche ed evidenze | `DECISIONI.md` registra solo decisioni confermate (D-01). DPIA, registro e rapporto visibilità sono bozze tecniche, non conformità né pareri legali. |
| `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` | Contratto storico degli epic per agenti | Non è una roadmap operativa concorrente; GOV-02 è soddisfatto da questo documento e lo stato è annotato nel piano stesso. |

**Regola per il futuro:** un passo nuovo di codice nasce in `ROADMAP.md` con la sua regola in `roadmap.js` e la prova in un test; un lavoro manuale o esterno nasce nel registro di `Docs/BACKLOG-COMPLETAMENTO.md` con responsabile, accettazione e dipendenze, e resta aperto finché non esiste l'evidenza esterna. Un rilascio si annota in `CHANGELOG.md` e nella storia (`WORKLOG`, handoff, `audit/STATE`, `MASTER-ROADMAP`).

## 3. Classificazione di tutti i passi di `ROADMAP.md` (90 passi)

Legenda degli esiti: **completato e verificato** = la regola in `roadmap.js` trova la prova nel repository e la suite/build verifica il repository, oppure decisione manuale chiusa e dichiarata; **implementato ma non verificato** = codice e test ci sono ma manca l'evidenza esterna dichiarata; **aperto** = manca il lavoro dichiarato; **obsoleto** = voce storica superata o duplicata; **bloccato da decisione** = serve una scelta del titolare o di un responsabile prima di procedere. Per i 77 passi di codice chiusi la prova completa e l'accettazione sono nella riga omonima di `ROADMAP.md`; qui si riportano il marcatore e il riferimento breve.

### M0 — Fondamenta già verificate (7/7)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M0-01 | completato e verificato | codice | `statepatch.js`, `test/statepatch.test.js`; regola `roadmap.js` soddisfatta |
| M0-02 | completato e verificato | codice | `scripts/verify-backup-restore.js`, workflow `backup.yml`; regola soddisfatta |
| M0-03 | completato e verificato | codice | `LICENSE`, intestazione `X-Copyright`, `/api/license` in `routes/public.js` |
| M0-04 | completato e verificato | codice | `privacy.js`, `TERMS_VERSION`, registro `terms.accept` |
| M0-05 | completato e verificato | codice | `ci.yml` matrice Node 20/22/24 e controllo segreti |
| M0-06 | completato e verificato | codice | `Docs/DESIGN.md`, `test/ui.test.js` |
| M0-07 | completato e verificato | codice | `readiness.js` (`workMinutes`), `probesSnapshot`, `uptimeMinutes` |

### M1 — Affidabilità dell'esecuzione (2/4)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M1-01 | completato e verificato | codice | `wakeScheduledWork` in `/api/ping` e `/readyz`; test HTTP |
| M1-02 | completato e verificato | codice | `sendStateJson`, `If-None-Match`, `test/state-etag.test.js` |
| M1-03 | implementato ma non verificato | manuale | `monitor.js`, `scripts/monitor-external.js`, workflow `monitor.yml`, `Docs/MONITORAGGIO-ESTERNO.md` e `test/monitor.test.js` ci sono; manca attivare lo scheduler e ricevere un avviso reale |
| M1-04 | implementato ma non verificato | manuale | `backup-kit.js`, `scripts/independent-backup.js`, `test/independent-backup.test.js` provano il ripristino sintetico; manca ricreare un secondo ambiente Supabase/Render da uno snapshot vecchio e misurarne il tempo |

### M2 — Dati e archivio (3/4)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M2-01 | completato e verificato | codice | `index.html` senza `view-spesa`, `app.js` senza `renderSpesa` |
| M2-02 | completato e verificato | codice | `statepatch.js` e `app.js` gestiscono `conflicts` |
| M2-03 | completato e verificato | codice | `archiveSizeWarn`, `test/archive-size.test.js` |
| M2-04 | bloccato da decisione | manuale | scelta fra installazione dedicata e archivio con inquilino; dipende dalla decisione sul modello di vendita `M5-01` |

### M3 — Prodotto quotidiano (5/6)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M3-01 | completato e verificato | codice | `diary.js`, `test/diary.test.js` |
| M3-02 | completato e verificato | codice | `timeline.js`, `extras-timeline.js` |
| M3-03 | completato e verificato | codice | `radar.js`, `extras-radar.js` |
| M3-04 | completato e verificato | codice | `server.js` `text/calendar`, `ics.js`, `test/ics.test.js` |
| M3-05 | completato e verificato | codice | `server.js` `foglioSettimana`, `GET /api/athlete/week` |
| M3-06 | implementato ma non verificato | manuale | email, Telegram, Web Push e WhatsApp hanno codice e test; manca una consegna reale su un canale configurato e autorizzato. `RESEND_API_KEY`/`EMAIL_FROM` non sono più l'unico canale, l'email è facoltativa |

### M4 — Conformità (2/4)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M4-01 | completato e verificato | codice | `HEALTH_CONSENT_VERSION`, `/api/me/health-consent`, `test/health-consent-http.test.js` |
| M4-02 | completato e verificato | codice | `privacy.js` `recordTombstone`/`applyTombstones`, test dedicato |
| M4-03 | aperto | manuale | bozze tecniche pronte (`Docs/DPIA-REGISTRO-TRATTAMENTI.md`, `Docs/PROTEZIONE-DATI.md`), ma mancano DPIA formale, registro approvato, ruoli e responsabili, DPA e registro delle violazioni |
| M4-04 | bloccato da decisione | manuale | gli account staff personali e il registro per persona esistono; resta la scelta sulla domanda concreta «questo check-in non l'ho scritto io» (togliere la password leggibile dell'atleta al coach o accettare un'attribuzione più debole) |

### M5 — Servizio a pagamento (1/5)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M5-01 | bloccato da decisione | manuale | modello di vendita da scegliere fra installazione dedicata, servizio multi-inquilino e licenza d'uso; assorbe il ritirato `M15-05` |
| M5-02 | bloccato da decisione | manuale | il monitor esterno ha codice e test; manca la decisione su piano Render a pagamento o pinger esterno ogni cinque minuti e il servizio attivo |
| M5-03 | completato e verificato | codice | `mfaRequiredForStaff`, `mfaEnforcedBlocked`, TOTP e codici di recupero |
| M5-04 | bloccato da decisione | manuale | pagamenti, ricevute e fattura elettronica: servono fornitore, contratto e modello cliente, dopo `M5-01` |
| M5-05 | bloccato da decisione | manuale | indirizzo di supporto e tempo di risposta dichiarato nel contratto |

### M6 — Qualità misurabile (6/6)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M6-01 | completato e verificato | codice | `test/coaching-http.test.js`, `test/security-http.test.js`, `test/ops-probe.test.js` |
| M6-02 | completato e verificato | codice | `test/browser/ci/responsive.spec.js`, `reliability.spec.js` |
| M6-03 | completato e verificato | codice | `scripts/coverage.js` `DEFAULT_THRESHOLD = 30`, CI |
| M6-04 | completato e verificato | codice | `test/browser/ci/a11y.spec.js`, CI |
| M6-05 | completato e verificato | codice | `client-errors.js`, `clientErrorCount` in `/api/admin/overview` |
| M6-06 | completato e verificato | codice | `roadmap.js`, `scripts/roadmap.js`, test, workflow e CI |

### M7 — Assistente AI e conti automatici (5/5)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M7-01 | completato e verificato | codice | `ai.js` `applyProposal`, `routes/ai.js`, `test/ai.test.js` |
| M7-02 | completato e verificato | codice | `ai.js` `source: 'ai'`, `verified: false`, `test/ai.test.js` |
| M7-03 | completato e verificato | codice | `routes/ai.js` `ai-not-configured`, `extras-ai.js` «Assistente spento» |
| M7-04 | completato e verificato | codice | `auto.js` `brief`, `/api/auto/daily`, `test/auto.test.js` |
| M7-05 | completato e verificato | codice | `ai.approve`, `/api/ai/proposal/reject`, `extras-ai.js` |

### M8 — Il prossimo giro (5/5)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M8-01 | completato e verificato | codice | `nutrition.js` `allergenConflicts`, `test/allergens.test.js` |
| M8-02 | completato e verificato | codice | `comms.js` `weeklyDigest`, `GET /api/coaching/digest`, `test/digest.test.js` |
| M8-03 | completato e verificato | codice | `coaching.js` `perceivedEffort`, `POST /api/coaching/review`, `test/review.test.js` |
| M8-04 | completato e verificato | codice | `/api/barcode`, `searchOpenFoodFactsByBarcode` |
| M8-05 | completato e verificato | codice | `privacy.js` `athleteExport`, rotta di download, `test/governance.test.js` |

### M9 — Il resto degli ambiti (10/10)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M9-01 | completato e verificato | codice | `physio.js` `trainingZones`, `test/zones.test.js` |
| M9-02 | completato e verificato | codice | `calendar.js` `sessionLibrary`, `test/session-library.test.js` |
| M9-03 | completato e verificato | codice | `calendar.js` `periodizationBlocks`, `test/blocks.test.js` |
| M9-04 | completato e verificato | codice | `auto.js` `hrvBaseline`, `test/auto.test.js` |
| M9-05 | completato e verificato | codice | `diary.js` `attachCoachNote`, `test/meal-note.test.js` |
| M9-06 | completato e verificato | codice | `coaching.js` `onboardingSteps`, `test/onboarding.test.js` |
| M9-07 | completato e verificato | codice | `product.js` `attentionQueue`, `test/attention.test.js` |
| M9-08 | completato e verificato | codice | `access.auditCsv`, `GET /api/admin/audit?format=csv`, `test/audit-csv.test.js` |
| M9-09 | completato e verificato | codice | `manifest.json` `share_target`, `share.js`, `test/share.test.js` |
| M9-10 | completato e verificato | codice | `test/contrast.test.js` |

### M10 — Quello che c'è, in interfaccia (4/4)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M10-01 | completato e verificato | codice | `extras-nutrition.js` `allergensCard`, rotta allergeni, `test/allergens.test.js` |
| M10-02 | completato e verificato | codice | `extras-coaching.js` `reviewCard`, `POST /api/coaching/review` |
| M10-03 | completato e verificato | codice | `extras-product.js`, `app.js` `FCProductView.attention`, `test/attention.test.js` |
| M10-04 | completato e verificato | codice | `extras-calendar.js` `toolsCard`, test libreria e blocchi |

### M11 — I quattordici ambiti, quello che mancava (17/17)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M11-01 | completato e verificato | codice | `nutrition.js` `equivalents`, `test/equivalents.test.js` |
| M11-02 | completato e verificato | codice | `coaching.js` `bulkScale`, `test/bulk-scale.test.js` |
| M11-03 | completato e verificato | codice | `auto.js` `adherenceBreak`, `test/adherence.test.js` |
| M11-04 | completato e verificato | codice | `extras-nutrition.js` `swapBlock`, rotta equivalenze |
| M11-05 | completato e verificato | codice | `extras-nutrition.js` `adherenceBlock`, `/api/auto/adherence` |
| M11-06 | completato e verificato | codice | `extras-coaching.js` `onboardingCard`, montata in `extras.js` |
| M11-07 | completato e verificato | codice | `extras-product.js` `data-product-digest`, `/api/coaching/digest` |
| M11-08 | completato e verificato | codice | `extras.js` `data-coach-note-save`, `/api/coaching/meal-note` |
| M11-09 | completato e verificato | codice | `coaching.js` `inboxQueue`, `/api/coaching/queue/take`, `test/queue.test.js` |
| M11-10 | completato e verificato | codice | `app.js` report, `report.js`, `test/insights.test.js` |
| M11-11 | completato e verificato | codice | `repair.js`, `/api/admin/repairs`, `test/repairs.test.js` |
| M11-12 | completato e verificato | codice | `access.quotas`, `/api/admin/quotas`, `test/quotas.test.js` |
| M11-13 | completato e verificato | codice | `status.js`, `/api/admin/system`, `test/status.test.js` |
| M11-14 | completato e verificato | codice | `Docs/API.md`, `test/api-docs.test.js` |
| M11-15 | completato e verificato | codice | `integrations.js` webhook Strava, `/api/strava/webhook`, `test/strava-webhook.test.js` |
| M11-16 | completato e verificato | codice | `/api/admin/sessions`, revoca per dispositivo, `app.js` |
| M11-17 | completato e verificato | codice | `ingest.js` `clean`, `ingestBook.clean`, `test/ingest.test.js` |

### M12 — Accesso senza password, dati protetti, rotte estratte (4/4)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M12-01 | completato e verificato | codice | `webauthn.js`, `routes/passkeys.js`, `test/webauthn.test.js`, `test/passkeys.test.js` |
| M12-02 | completato e verificato | codice | `fieldcrypto.js`, `server.js`, `test/fieldcrypto.test.js` |
| M12-03 | completato e verificato | codice | `routes/public.js`, `server.js`, `test/public-routes.test.js` |
| M12-04 | completato e verificato | codice | JSDoc con `@returns`, `test/jsdoc.test.js` |

### M13 — Le rotte nuove si vedono in interfaccia (2/2)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M13-01 | completato e verificato | codice | `extras-admin.js`, scheda Sistema, `/api/admin/system` e riparazioni, `test/admin-panel.test.js` |
| M13-02 | completato e verificato | codice | `coaching.js` `takenBy`, `extras-coaching.js`, `/api/coaching/queue/take`, `test/queue.test.js` e `test/coaching-http.test.js` |

### M15 — Quello che manca davvero (6/7; `M15-05` ritirato)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M15-01 | completato e verificato | codice | `sweat.js` `calc`, `/api/coaching/sweat`, `test/sweat.test.js` |
| M15-02 | completato e verificato | manuale (decisione storica) | decisione 02/12/2026: si resta PWA, nessuna app negli store; `install.js` e `test/install.test.js` verificano l'installazione. La frase «mai con una notifica a app chiusa» è superata dal Web Push (`push.js`, `sw.js`, test push): resta la decisione PWA |
| M15-03 | completato e verificato | manuale (decisione storica) | decisione 02/12/2026: nessun fornitore di visione dedicato; `portions.js` e `test/portions.test.js` verificano le porzioni a occhio. Dalla 5.170.0/5.183.0 esistono anche stime AI da foto con la chiave personale, sempre da confermare: la decisione sul fornitore dedicato resta |
| M15-04 | bloccato da decisione | manuale | serve la banca dati dei ristoranti o un fornitore che la venda, con diritto d'uso dei dati |
| M15-05 | obsoleto (duplicato ritirato) | ritirato | duplicava `M5-01`; rimosso da `ROADMAP.md`, `roadmap.js` e `test/roadmap.test.js` (91 → 90 passi). Mappa: `M15-05 → M5-01` |
| M15-06 | completato e verificato | codice | `portions.js` `estimate`, `extras.js`, `test/portions.test.js` |
| M15-07 | completato e verificato | codice | `product.js` `cleanDish`, `/api/product/dish`, `test/dish.test.js` |
| M15-08 | completato e verificato | codice | `install.js` `plan`, riquadro «Installa l'app», `test/install.test.js` |


### M16 — Brainstorming verificato 01/01/2027 (0/12)

| ID | Esito | Classificazione | Evidenza / nota |
|---|---|---|---|
| M16-01 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-02 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-03 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-04 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-05 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-06 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-07 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-08 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-09 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-10 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-11 | aperto | manuale | brainstorming verificato, vedi ROADMAP |
| M16-12 | aperto | manuale | brainstorming verificato, vedi ROADMAP |

## 4. Passi aperti di `ROADMAP.md`: registro operativo

| ID | Esito | Priorità | Responsabile/ruolo | Accettazione | Dipendenze | Codice verificabile / lavoro manuale |
|---|---|---|---|---|---|---|
| M1-03 | implementato ma non verificato | P0 | Titolare con Operations (scheduler e destinatario dell'avviso) | Un monitor esterno avvisa se `workMinutes` cresce o `uptimeMinutes` riparte senza un deploy; un avviso reale è ricevuto | Scheduler esterno attivo (workflow pianificato o servizio), servizio Render raggiungibile, canale avviso configurato | Codice: `monitor.js`, `scripts/monitor-external.js`, `.github/workflows/monitor.yml`, `test/monitor.test.js`. Manuale: attivare lo scheduler e ricevere l'avviso |
| M1-04 | implementato ma non verificato | P0 | Titolare con Operations (ambiente QA e credenziali) | Un secondo ambiente Supabase/Render viene ricreato da uno snapshot vecchio con tempo misurato | Secondo progetto Supabase e servizio Render, copia vecchia, passphrase/chiave del backup | Codice: `backup-kit.js`, `scripts/independent-backup.js`, `test/independent-backup.test.js`. Manuale: ricreare l'ambiente isolato e misurare |
| M2-04 | bloccato da decisione | P2 | Titolare (decisione di prodotto) | Scelto il modello: installazione dedicata per cliente oppure archivio con identificativo di inquilino | Decisione sul modello di vendita `M5-01`; confine team dell'attività 26 | Codice esistente: gruppi, `isolation-proof.test.js`; decisione e prova tra clienti mancanti |
| M3-06 | implementato ma non verificato | P0 | Titolare con Operations (account/canale) e QA | Un promemoria arriva fuori dall'app su un canale configurato (email con dominio verificato, Telegram o Web Push) a un destinatario autorizzato; senza canale l'app lo dice | Canale configurato su Render o dispositivo, servizio attivo, destinatario autorizzato | Codice: `mailer.js`, `channels.js`, `push.js`, `test/push-http.test.js`, `test/email-optional.test.js`, `test/telegram-*.test.js`. Manuale: consegna reale e comportamento iOS/Android |
| M4-03 | aperto | P0 | Titolare con consulente privacy/DPO | DPIA, elenco dei trattamenti e dei responsabili (Supabase, Render, GitHub, fornitori di attività, posta) e registro delle violazioni approvati | Bozze tecniche (`DPIA-REGISTRO-TRATTAMENTI.md`, `PROTEZIONE-DATI.md`), decisioni D-PR-01–D-PR-11, DPA fornitori, ruolo titolare/responsabile, revisione qualificata | Codice e bozze: `privacy.js`, `fieldcrypto.js`, `test/health-consent-http.test.js`, `test/fieldcrypto.test.js`; documenti e responsabilità sono lavoro manuale/legale |
| M4-04 | bloccato da decisione | P2 | Titolare (decisione su attribuzione e password atleta) | Scelta la posizione sulla domanda concreta «questo check-in non l'ho scritto io»: togliere la password leggibile dell'atleta al coach oppure accettare un'attribuzione più debole | Account staff personali e registro per persona già presenti; decisione da registrare in `Docs/DECISIONI.md` | Codice: `access.auditCsv`, `staff` in `server.js`, `test/audit-csv.test.js`, `test/roles-matrix.test.js`. Manuale/decisione: politica di attribuzione |
| M5-01 | bloccato da decisione | P2 | Titolare | Modello di vendita scelto e scritto fra installazione dedicata, servizio unico multi-inquilino e licenza d'uso, con contratto e fattura elettronica | Assorbe `M15-05`; decisioni collegate `M2-04`, `M5-02`, `M5-04`, `M5-05`, attività 40 | Decisione manuale; il registro è in `Docs/COMMERCIAL.md` e `Docs/CONSEGNA.md` |
| M5-02 | bloccato da decisione | P2 | Titolare con Operations | Piano Render a pagamento o pinger esterno ogni cinque minuti, con avviso se il servizio si ferma | Decisione di spesa/hosting; servizio Render riattivato; monitor `M1-03` attivo | Codice: `monitor.js`, `readiness.js`, `test/monitor.test.js`. Manuale: piano/pinger e avviso reale |
| M5-04 | bloccato da decisione | P2 | Titolare | Un abbonamento genera un pagamento, una ricevuta e un «cliente» nel modello | `M5-01`; fornitore di pagamenti, contratto, fattura elettronica | Nessun codice di incasso nel repository; lavoro manuale e implementazione successiva |
| M5-05 | bloccato da decisione | P2 | Titolare | Esiste un indirizzo di supporto e un tempo di risposta scritto nel contratto | `M5-01`; canale, persona responsabile e SLA scelti dal titolare | Lavoro manuale/organizzativo; rimanda all'attività 30 |
| M16-01 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-02 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-03 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-04 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-05 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-06 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-07 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-08 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-09 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-10 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-11 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M16-12 | aperto | P1 | Titolare | Brainstorming verificato 01/01/2027 | — | Vedi ROADMAP M16 |
| M15-04 | bloccato da decisione | P3 | Titolare con Responsabile nutrizionale | Comprata o costruita la banca dati dei ristoranti con diritto d'uso dei dati, oppure dichiarata l'assenza e il limite | Fornitore o banca dati, licenza, valore del salvataggio manuale (attività 41) | Codice esistente: piatto salvato `M15-07`, `test/dish.test.js`; database e lettura del menù mancano |

## 5. Classificazione delle 42 attività del backlog

| ID | Attività | Esito | Evidenza / residuo |
|---|---|---|---|
| 01 | Stabilizzare Decisione settimanale su WebKit | implementato ma non verificato | guardia del clic sotto aggiornamento in `app.js` (F-058), `test/ui.test.js`, `test/browser/product-staff-flow.js`, fixture browser; manca la ripetizione sul candidato e su Safari/iPhone reale |
| 02 | Unificare l'autorizzazione di approvazione gara | completato e verificato | D-01 confermata il 15/12/2026 (`Docs/DECISIONI.md`), `access.canWeeklyDecision`, `routes/product.js`, `test/sec-04-07.test.js`, `test/product-http.test.js`, `test/race-priorities.test.js` |
| 03 | Censire schermate, azioni, menu e popup | aperto | `audit/MATRIX.md` copre le famiglie di rotte e ruoli; `audit/STATE.md` §Riscontro statico A9 inventaria i `data-act`; manca la matrice di schermate, azioni, menu e popup con percorso, ruolo, breakpoint, stato e test |
| 04 | Creare il selettore globale e il contratto di composizione | obsoleto | contratto dei sei temi superato dalla tavolozza sola 5.141.0; `theme.js` senza `data-theme` né `fc_theme`, prove `test/theme.test.js`, `test/contrast.test.js`; la UI corrente è unica |
| 05 | Realizzare i primi flussi in Scrivania e Performance | obsoleto | i due temi sono stati sostituiti dalla grafica sola e dalle passate UI 5.143–5.151/5.177; le schermate e i flussi esistono nella UI unica (`test/schede-atleta.test.js`, `test/pannello-staff.test.js`) |
| 06 | Completare Agenda e Confronto | obsoleto | temi soppressi; calendario e revisione vivono nella UI unica (`extras-calendar.js`, `extras-product.js`, `test/calendar.test.js`, `test/review.test.js`); le prove di regressione restano utili |
| 07 | Completare Endurance e Console | obsoleto | temi soppressi; gara e pannello amministrativo vivono nella UI unica (`extras-product.js`, `extras-admin.js`, `test/pannello-staff.test.js`); le prove di regressione restano utili |
| 08 | Estendere e chiudere la copertura di tutte le viste | obsoleto | la copertura dei sei temi non esiste più; la pulizia della UI unica è in 5.152.0 e `scripts/audit-unused.js`; restano da fare l'inventario 03 e le prove reali 39 |
| 09 | Rendere affidabile il giorno operativo | completato e verificato | `operational-day.js`, `test/remaining-meals.test.js` (data, fuso, carico, pasti, annullamento, ritentativo) |
| 10 | Generare una proposta per i pasti rimanenti | implementato ma non verificato | `operational-day.js` `remainingMealsProposal`, `adaptation.js`, `test/remaining-meals.test.js`; manca la validazione registrata delle fixture e delle soglie da parte del responsabile nutrizionale |
| 11 | Confermare e rendere visibile il nuovo piano | completato e verificato | `routes/coaching.js`, `coaching.js`, `extras-coaching.js`, `test/remaining-meals.test.js`, `test/coaching-http.test.js`; conferma, rifiuto e versioni coperte dai test |
| 12 | Guidare il profilo atleta e gli obiettivi | aperto | esistono `primarySport`, `goal`, `onboardingSteps` (`test/onboarding.test.js`); mancano raccolta di disponibilità e preferenze per sport, metodo di calcolo esplicito e revisione qualificata |
| 13 | Offrire modelli riusabili di piano | completato e verificato | `/api/plan-templates`, `/api/plan-templates/apply`, `/api/plan-templates/delete`, UI in `extras-governance.js`, `test/roles-matrix.test.js`, `test/workflows.test.js` |
| 14 | Unificare il percorso di registrazione | implementato ma non verificato | diario rapido, barcode, preferiti, recenti, ricette, alimenti personali, porzioni e coda offline (`quick-log.test.js`, `barcode-arricchito.test.js`, `portions.test.js`, `offline-durable.test.js`, `queue.test.js`); manca la misura one-handed nel pilota |
| 15 | Curare e rendere misurabile il catalogo | implementato ma non verificato | Open Food Facts, USDA, libreria locale, filtri e confronto (`test/data.test.js`, `test/food-filter-compare.test.js`, `test/portions.test.js`); mancano lista di prodotti reali, copertura e tempo misurati, verifica delle licenze e barcode su telefono fisico |
| 16 | Portare le ricette dalla libreria al pasto | implementato ma non verificato | `recipes.js`, `extras-recipes.js`, scala porzioni, allergeni, spesa e stampa (`test/recipes.test.js`, `test/recipe-search.test.js`, `test/shopping-departments.test.js`); manca il catalogo curato con fonti autorizzate e la prova di stampa nel pilota |
| 17 | Riconciliare calendario, attività e import | implementato ma non verificato | `calendar.js`, `integrations.js`, import FIT/TCX/CSV, unione attività (`test/calendar.test.js`, `test/integrations.test.js`, `test/sync.test.js`, `test/activity-*`); mancano prove su fonti reali con API in ritardo e correzioni da provider |
| 18 | Collaudare e consolidare i connettori presenti | implementato ma non verificato | Strava, Intervals.icu e Garmin con chiave personale hanno codice, revoca e stato (`test/oauth.test.js`, `test/sync.test.js`, `test/garmin-health.test.js`); mancano account autorizzati reali per sync, refresh e revoca |
| 19 | Verificare e integrare TrainingPeaks | bloccato da decisione | import file disponibile; connettore diretto assente perché mancano accesso e condizioni del fornitore. Bloccato da decisione del titolare |
| 20 | Verificare e integrare Wahoo e JOIN | bloccato da decisione | import file disponibile; connettori diretti assenti perché servono accessi distinti e verifica delle condizioni. Bloccato da decisione del titolare |
| 21 | Preparare la gara collegandola al percorso | completato e verificato | `product.js` `cleanRace`, `gpx.js`, `routes/product.js`, UI gara, `test/product.test.js`, `test/product-http.test.js`, `test/race-versions.test.js`, `test/gpx.test.js` |
| 22 | Mostrare la prossima azione durante la gara | implementato ma non verificato | `extras-product.js` countdown, fasi, checklist e copia offline interattiva; `sw.js`; manca la prova in modalità aereo su iOS e Android reali |
| 23 | Fare il consuntivo della gara | aperto | esistono piano gara, diario, attività sincronizzate e report; manca il consuntivo gara esplicito previsto/registrato con modifica, duplicato, interruzione e versione diversa |
| 24 | Offrire una coda staff con motivazioni | completato e verificato | `product.attentionQueue`, `coaching.inboxQueue`, UI Inbox, `test/attention.test.js`, `test/attention-queue-load.test.js`, `test/queue.test.js`, `test/coaching-http.test.js` |
| 25 | Collegare note e report alle decisioni | completato e verificato | nota settimanale, commento al pasto, memoria coach, messaggi e report (`test/week-note.test.js`, `test/meal-note.test.js`, `test/coach-memory.test.js`, `test/insights.test.js`); l'attribuzione piena dipende da `M4-04` |
| 26 | Definire e provare i confini dei team | bloccato da decisione | gruppi e isolamento atleta esistono (`test/isolation-proof.test.js`); il confine tra installazione e cliente dipende dalla decisione sul modello di vendita `M5-01`/`M2-04` |
| 27 | Applicare un piano collettivo con eccezioni | completato e verificato | `/api/groups/plan`, anteprima, eccezioni, conferma e notifica; `test/group-plan.test.js` |
| 28 | Consegnare flussi chef e buffet | aperto | lista spesa aggregata gruppo/chef con allergeni fatta (`nutrition.groupShoppingList`, `app.js`, `test/group-shopping.test.js`, 5.126.0); mancano vista chef con quantità, ricette e varianti e flusso buffet con ritorno al Diario |
| 29 | Rendere il percorso guidato misurabile | implementato ma non verificato | `product.FOCUS`/`focusProgress`/`medals`, rotta focus e scheda «Focus e medaglie», `test/focus-medals.test.js`; manca la prova di completamento, ripresa e cambio focus nel pilota |
| 30 | Offrire guida e passaggio a supporto umano | aperto | esistono guide (`GUIDA-COACH.md`, `RUNBOOK.md`, `SENZA-EMAIL.md`); mancano aiuto contestuale/FAQ in app, canale di supporto, persona responsabile e tempo di risposta concordato |
| 31 | Evolvere l'assistente AI con contesto autorizzato | implementato ma non verificato | ambiti, proposte, conferma, conflitti, memoria coach, pasti e ricette da foto, lettura seduta (`test/ai*.test.js`, `test/meal-estimate.test.js`, `test/recipe-photo-ai.test.js`, `test/ai-session-reading.test.js`); mancano prova con provider reale, due atleti, costi e lingua concordati |
| 32 | Collaudare notifiche, inviti e recupero account | implementato ma non verificato | `mailer.js`, `channels.js`, `push.js`, inviti, passkey e recupero hanno codice e test (`test/mailer.test.js`, `test/push-http.test.js`, `test/invites.test.js`, `test/password-restart.test.js`, `test/telegram-*.test.js`); manca la consegna reale su destinatario QA autorizzato e la prova iOS/Android |
| 33 | Rendere verificabile l'allineamento dei servizi | aperto | `scripts/sync-status.js` esiste ma non ha chiavi configurate né un registro live; mancano commit desktop/GitHub, Render, schema Supabase, domini, Resend e FreeMilk confrontati con prova e drill di divergenza |
| 34 | Ripristinare uno snapshot storico su QA | implementato ma non verificato | `backup-kit.js`, `scripts/independent-backup.js`, workflow `backup.yml` e `test/independent-backup.test.js` provano il ripristino sintetico; manca un ambiente Supabase/Render isolato ricreato da una copia vecchia con tempo e dati misurati |
| 35 | Verificare disponibilità, cron e capacità | implementato ma non verificato | `monitor.js`, `readiness.js`, backup e workflow monitor hanno codice e test (`test/monitor.test.js`, `test/ops-probe.test.js`, `test/status.test.js`, `test/cron-plan.test.js`); mancano prova live, avvio a freddo, carico e capacità commerciale, anche perché Render è sospeso dal billing |
| 36 | Chiudere privacy, consensi, esportazione e cancellazione | aperto | codice verificato: consenso salute, export, cancellazione, cifratura a riposo (`test/health-consent-http.test.js`, `test/governance.test.js`, `test/tombstone.test.js`, `test/fieldcrypto.test.js`); bozze `PROTEZIONE-DATI.md`, `DPIA-REGISTRO-TRATTAMENTI.md`, `RAPPORTO-VISIBILITA.md`; mancano DPIA formale, registro approvato, ruoli GDPR, DPA e registro violazioni |
| 37 | Consolidare permessi e audit per persona | implementato ma non verificato | account staff personali, permessi, registro, CSV e revoca sessioni (`test/roles-matrix.test.js`, `test/audit-csv.test.js`, `test/duties-http.test.js`, `test/security-http.test.js`); resta la decisione `M4-04` sull'attribuzione piena e la prova QA di ruoli combinati e recupero |
| 38 | Condurre il pilota osservato | bloccato da decisione | protocollo e template pronti (`Docs/PILOT.md`, `Docs/pilota/`, `test/usability-template.csv`); non eseguito: mancano reclutamento, consenso, decisioni D-02–D-05, DPIA/accordi e disponibilità delle persone |
| 39 | Collaudare accessibilità, prestazioni e aggiornamento | implementato ma non verificato | test browser automatici (`test/browser/ci/a11y.spec.js`, `responsive.spec.js`, `reliability.spec.js`, `staff-roles.spec.js`) e statici (`test/ui.test.js`, `test/contrast.test.js`, `test/avvio-leggero.test.js`); mancano dispositivi reali, lettori di schermo, zoom, testo ingrandito, upgrade e cache |
| 40 | Definire la consegna commerciale, se prevista | bloccato da decisione | `COMMERCIAL.md` e `CONSEGNA.md` pronti come bozze; servono scelta del modello, contratto, pagamenti, supporto, uscita e continuità. Dipende da 26, 34–38 e M5-* |
| 41 | Validare l'uso al ristorante | aperto | piatto salvato una volta verificato (`test/dish.test.js`, M15-07); mancano menu campione, revisione alimento/porzione, prova di alternative accessibili e la banca dati/fornitore di M15-04 |
| 42 | Chiudere parità, rilascio e handoff | aperto | attività composite: dipendono dall'esito di 01–41, dalle decisioni del titolare e dalla verifica live; le prove del repository e lo stato corrente sono in `ROADMAP.md`, `CHANGELOG.md` e `audit/STATE.md` |

## 6. Attività aperte o non verificate: priorità, responsabile, accettazione e dipendenze

| ID | Esito | Priorità | Responsabile/ruolo | Codice verificabile / criteri di accettazione | Lavoro manuale / evidenza esterna | Dipendenze |
|---|---|---|---|---|---|---|
| 01 | implementato ma non verificato | P1 | QA/Operations con Dev | Fix F-058 in `app.js`, prova statica in `test/ui.test.js`, flusso in `test/browser/product-staff-flow.js`; il clic apre il modulo, non perde bozza e salva una decisione | Ripetere a freddo e sotto aggiornamento su WebKit/Safari e dispositivo reale; registrare esito | Suite browser sul candidato, `M3-06` per i canali non necessari qui |
| 03 | aperto | P2 | Dev con QA | Matrice di schermate, azioni, menu e popup con accesso, percorso, ruolo, breakpoint, stato e test; etichettare duplicati e destinazione sostitutiva | Revisione con il titolare delle voci da rimuovere | UI unica stabilizzata (5.141–5.177); `audit/MATRIX.md` come base |
| 10 | implementato ma non verificato | P1 | Responsabile nutrizionale con Dev | `remainingMealsProposal` e casi limite coperti da `test/remaining-meals.test.js`; proposta motivata, parziale dichiarata, dati mancanti elencati | Fixture e soglie validate dal responsabile nutrizionale, comprese proposte impossibili | 09; D-01; verifica del professionista |
| 12 | aperto | P1 | Titolare e Responsabile nutrizionale con Dev | Dati di sport, disponibilità e preferenze; obiettivi e metodo espliciti; onboarding e profilo incompleto senza azzerare il diario | Revisione qualificata di metodo e vincoli; prova con le tipologie di atleta indicate | 09; pilota 38 |
| 14 | implementato ma non verificato | P1 | UX/Titolare con Dev | Flusso unico da Piano e Diario con ricerca, barcode, preferiti, recenti, ricetta, alimento personale, porzione e offline; test `quick-log`, `queue`, `offline-durable`, `barcode-arricchito`, `portions` | Misurare passaggi e tempo in una prova con una mano nel pilota | 09; 15; 16; 39 |
| 15 | implementato ma non verificato | P1 | Responsabile nutrizionale e QA con Dev | Fonti Open Food Facts, USDA e locale; filtri, confronto, porzioni e fallback coperti da test | Lista di prodotti reali del mercato, copertura e tempo misurati, verifica licenze, barcode su telefono fisico | 14; 16 |
| 16 | implementato ma non verificato | P1 | Responsabile nutrizionale con Dev | Ricette, scala, allergeni, unità, spesa e stampa coperte dai test | Catalogo curato con fonti autorizzate e prova di stampa nel pilota | 13; 14; 15 |
| 17 | implementato ma non verificato | P1 | Dev con QA/Operations | Unione pianificato/svolto e import FIT/TCX/CSV, unità, fuso, duplicati e correzioni coperti dai test | Prova con fonti reali autorizzate, API in ritardo e rettifiche locali | 09; 18 |
| 18 | implementato ma non verificato | P1 | Titolare e QA/Operations | Strava, Intervals.icu e Garmin con chiave personale: autorizzazione, sync, refresh, revoca, stato e ultima riuscita coperti da test | Account reali autorizzati per ciascun fornitore; aggiornare istruzioni e matrice | 17; accessi provider |
| 19 | bloccato da decisione | P2 | Titolare con fornitore | Import file resta il percorso disponibile e provato | Ottenere accesso, condizioni, sandbox e consenso di TrainingPeaks; poi provare QA | 17; decisione fornitore |
| 20 | bloccato da decisione | P2 | Titolare con i fornitori | Import file resta il percorso disponibile e provato | Accessi distinti Wahoo e JOIN, verifica condizioni e prova QA | 17; decisioni fornitori |
| 22 | implementato ma non verificato | P1 | QA/Operations con Dev | Countdown, fasi, checklist accessibile, copia offline e versione coperti da codice e test | Modalità aereo su iOS e Android reali, prima/durante/dopo gara, fuso e orario passato | 21; 39 |
| 23 | aperto | P2 | Dev con Responsabile prodotto | Consuntivo gara previsto/registrato, distinzione tra spunte, Diario e attività sincronizzata, gestione modifica/duplicato/interruzione | Prova con gara reale o fixture concordate e passaggio al coach | 21; 22; 17 |
| 26 | bloccato da decisione | P2 | Titolare | Gruppi, assegnazioni e isolamento atleta esistono; confine team da dichiarare e provare | Scegliere se il confine è l'installazione o il cliente; per SaaS dimostrare isolamento e sostituzione membro | `M2-04`; `M5-01`; 02; 37 |
| 28 | aperto | P2 | Titolare con Responsabile nutrizionale e Dev | Lista spesa aggregata gruppo/chef con allergeni già coperta (`test/group-shopping.test.js`) | Vista chef con quantità, ricette, varianti e allergeni; flusso buffet con scelta, quantità e ritorno al Diario; prova da telefono | 16; 27 |
| 29 | implementato ma non verificato | P1 | Titolare con Dev | Focus, progresso, medaglie e dati mancanti coperti da `test/focus-medals.test.js` | Prova di completamento, ripresa dopo pausa e cambio focus nel pilota; indicatori osservati | 12; 14; 38 |
| 30 | aperto | P1 | Titolare (canale/SLA) con Dev | Guide e help contestuale/FAQ da completare | Definire canale, persona responsabile e tempo di risposta; provare richiesta, risposta e chiusura | 24; 29; 38 |
| 31 | implementato ma non verificato | P1 | Dev con Titolare (provider e costi) | Ambiti, proposte, conferma, rifiuto, conflitti, memoria e lettura seduta coperti dai test | Prova con provider reale e due atleti/ruoli; lingua, costi, fallback e consenso registrati | 11; 12; 30; 36 |
| 32 | implementato ma non verificato | P0 | Titolare con Operations e QA | Inviti, logout, recupero, revoca, preferenze, quiet hours, deduplica e Web Push coperti da test | Consegna reale su destinatario QA autorizzato per i canali approvati; comportamento iOS/Android e canale mancante | 02; 36; `M3-06` |
| 33 | aperto | P1 | Operations con Titolare (chiavi) | `scripts/sync-status.js` come base | Registro unico con commit desktop/GitHub, Render, schema Supabase, domini, Resend e FreeMilk; prova di divergenza e notifica | 34; chiavi di lettura |
| 34 | implementato ma non verificato | P0 | Titolare con Operations | `backup-kit.js`, script di ripristino, workflow e test coprono artefatto cifrato, integrità e QA isolato | Ricreare uno snapshot storico in un ambiente Supabase/Render isolato; misurare ultimo dato, tempo e assenza di notifiche reali | 33; 35; `M1-04` |
| 35 | implementato ma non verificato | P0 per disponibilità e monitor; P2 per capacità commerciale | Titolare con Operations | Monitor, sonde, backup, cron e soglie coperti da test | Avviso reale per fermo, job mancante, backup scaduto, errore invii e deploy incompleto; riavvio a freddo, carico e tempi misurati | 33; 34; servizio Render attivo e decisione `M5-02` |
| 36 | aperto | P0 | Titolare con consulente privacy/DPO | Consenso, revoca, export, cancellazione e cifratura coperti da test e documenti tecnici | DPIA formale, registro approvato, ruoli, DPA, registro violazioni e parere competente; prove su account sintetico | 26; 38; decisioni D-PR-01–D-PR-11 |
| 37 | implementato ma non verificato | P2 | Titolare con Dev | Permessi, audit per persona, CSV, sessioni e recupero coperti da test | QA di ruoli combinati, permessi negati, sessioni revocate e cambi ruolo; decisione `M4-04` sull'attribuzione | 02; 33; `M4-04` |
| 38 | bloccato da decisione | P1 | Titolare | Protocollo, metriche aggregate e template sono pronti (`Docs/PILOT.md`, `test/usability-template.csv`) | Reclutare, raccogliere consenso, eseguire sessioni, misurare 4/5 atleti attivi e mediana pasto; decidere continuazione | 08; 11; 14; 18; 22; 24; 32; 34–37; D-02–D-05; privacy |
| 39 | implementato ma non verificato | P1 | QA/Operations | Scenari browser automatici e test statici coprono accessibilità, responsive, affidabilità e ruoli | Dispositivi reali, lettori di schermo, zoom/testo ingrandito, upgrade, cache, logout e offline; un mobile per piattaforma | 08; 32; flussi in rollout |
| 40 | bloccato da decisione | P2 | Titolare | Consegna e pacchetto descritti in `CONSEGNA.md` e `COMMERCIAL.md` | Scegliere modello, supporto, uscita, continuità, contratti, fatturazione e accessi; provare acquisto, disdetta e pagamento fallito se si vende | 26; 34–38; `M5-01`, `M5-02`, `M5-04`, `M5-05` |
| 41 | aperto | P3 | Titolare con Responsabile nutrizionale | Salvataggio piatto una volta coperto da `test/dish.test.js` e `product.cleanDish` | Menu campione, revisione alimento/porzione, salvataggio volontario e alternativa accessibile; eventuale lettura automatica resta stima da confermare | 14; 15; 16; 31; `M15-04` |
| 42 | aperto | P1 | Titolare con Dev | Prove del commit, CI, rollout, verifica live e handoff ripetibile | Decisione sui bloccanti o equivalente approvato con prova; consegna a un altro agente | 01–41 secondo il perimetro concordato |

## 7. Classificazione del piano storico `Docs/PIANO-COMPLETAMENTO.md`

Il documento resta integralmente conservato come archivio della base 5.69.1 (15/12/2026, commit `a61efa3`) con un banner di archiviazione; le sue sezioni hanno questo esito:

| Sezione del piano | Classificazione | Nota |
|---|---|---|
| Intestazione e base 5.69.1 / PR #22 | obsoleto come stato corrente | Conserva data, commit e provenienza; la versione corrente è in `README.md` e `CHANGELOG.md` |
| «Dove partire» (collaudo 5.69.1, suite 51/52, sei temi) | obsoleto come istruzione operativa | Il difetto WebKit e l'approvazione gara sono stati affrontati (01–02); il percorso quotidiano è stato consegnato in 5.122–5.123; i sei temi sono superati dalla tavolozza sola 5.141.0 |
| «Cosa significa completato al 100%» | criterio ancora valido | Le condizioni su flusso quotidiano, parità, operatività e consegna restano un metro di verifica; la riga «Temi» va letta come UI unica |
| «Contratto dei sei temi» (comportamento, direzione visiva, prova di trasformazione) | obsoleto | Sostituito dalla tavolozza sola 5.141.0 e dalla UI unica 5.142–5.152/5.177; restano utili i criteri di accessibilità, tastiera, 320 px e mappatura delle azioni |
| «Matrice competitiva e ordine di realizzazione» | storico, non prova di parità | Fotografia dei concorrenti al 15/12/2026; le attività 09–16, 17–20, 21–23, 24–28, 29–31 sono nel backlog riconciliato; nessuna parità è dichiarata senza prova |
| «Scelte di implementazione da custodire» | principi ancora validi, esempi storici | Restano validi piano proposto/effettivo, provider verificabili, dati e ruoli, metriche; i riferimenti ai temi e alle tranche sono storici |
| «Rilasci e passaggio di consegne» | storico | La sequenza è stata in parte superata dai rilasci 5.122–5.203; resta il riferimento ai passaggi di consegne e alle prove |
| «Decisioni da assegnare durante il lavoro» | misto: alcune chiuse, altre aperte | Approvazione gara chiusa con D-01; prototipo due temi obsoleto; applicazione automatica e provider/team e lancio commerciale restano decisioni del titolare (vedi registro del backlog e `Docs/DECISIONI.md`) |

## 8. Verifica di `CHANGELOG.md`, storia e documenti

- **Versione esaminata:** 5.203.0 in `package.json`, `sw.js`, `server.js`, `index.html`, `README.md`, `openapi.json`, `CHANGELOG.md`, handoff, stato e worklog: coerente. DPIA e rapporto visibilità dichiarano di aver esaminato la 5.203.0, quindi restano datati a quella versione.
- **Rilasci incrociati:** le voci 5.122.0–5.203.0 citate da piano, backlog e documenti trovano riscontro nei moduli e nei test del repository (giorno operativo e pasti rimanenti 5.122–5.123, piano collettivo 5.125, spesa gruppo/chef 5.126, coda staff 5.127, focus e medaglie 5.131, tavolozza sola 5.141, pulizia UI 5.152, pasti da foto 5.170, ricetta da foto 5.183, invio sedute 5.194, backup indipendenti 5.199, monitor 5.200, prova memoria 5.201, protezione dati 5.202, DPIA/visibilità 5.203). Nessuna contraddizione trovata nel `CHANGELOG.md`.
- **Storia non riscritta:** le voci storiche di `CHANGELOG.md`, `WORKLOG.md`, `audit/STATE.md` e `MASTER-ROADMAP.md` che citano 79/91 o i sei temi restano storia. Da 5.204.0 la roadmap corrente è 79/90 e il riferimento operativo è `ROADMAP.md`.
- **Contraddizioni corrette:** `ROADMAP.md` (M9 «Sono aperti», M15-02/M15-03 superati, note manuali ferme a RESEND/DPIA, duplicato M15-05), `Docs/BACKLOG-COMPLETAMENTO.md` (tutte le caselle ancora `- [ ]` alla base 5.69.1), `Docs/PIANO-COMPLETAMENTO.md` (istruzioni del 15/12 ancora presentate come attuali), `Docs/MASTER-ROADMAP.md` (conteggio 79/91 e backlog descritto come corrente), `README.md` (conteggio 91 passi), `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` (GOV-02 non annotato).
- **Limiti della verifica:** la CI GitHub non è stata dichiarata verde senza leggerne l'esito; Render è sospeso dal billing e risponde `503`; non sono stati letti dati reali, account, Supabase o Resend; non sono stati eseguiti deploy né invii.

## 9. Doppioni, superamenti e decisioni

| Voce | Esito | Sostituzione o decisione |
|---|---|---|
| `M15-05` vs `M5-01` | duplicato verificato e rimosso | Requisito unico su `M5-01` («modello di vendita scelto e scritto»); `M15-05` ritirato da `ROADMAP.md`, `roadmap.js` e test. Mappa `M15-05 → M5-01` |
| Attività 04–08 (sei temi) | obsolete | Sostituite dalla tavolozza sola 5.141.0, dal foglio unico 5.142.0, dalla libreria comandi 5.143.0, dalla grafica sola 5.147–5.152 e dalla UI unica 5.177.0; il testo storico è in `ARCHIVIO-BACKLOG-COMPLETAMENTO.md` |
| `M15-02` «mai notifica a app chiusa» | decisione storica superata in parte | Resta PWA senza store; Web Push (5.133+ e successive) aggiunge avvisi ad app chiusa. La decisione PWA è verificata da `install.js` e test |
| `M15-03` «nessun fornitore di visione» | decisione storica estesa | Resta l'inserimento manuale e le porzioni a occhio; dalla 5.170/5.183 esistono stime AI da foto con chiave personale, dichiarate da confermare. Nessun fornitore di visione dedicato |
| M3-06 «RESEND_API_KEY + EMAIL_FROM» | nota superata | Email facoltativa (`email-optional.test.js`), Telegram guidato, Web Push e WhatsApp; l'accettazione ora chiede un canale configurato che consegni davvero |
| M4-03 «DPIA e registro» | nota aggiornata | Esistono bozze tecniche, non DPIA né registro approvato; resta aperto il lavoro manuale/legale |
| M4-04 «togliere password leggibile» | decisione ancora aperta | Account staff personali e audit per persona ci sono; resta la scelta sull'attribuzione dell'atleta |
| `Docs/PIANO-COMPLETAMENTO.md` «Avviare 01 e 02» | istruzione storica | Archiviato con banner; il lavoro corrente è in `ROADMAP.md` e nel registro del backlog |
| Visibilità/licenza (`RAPPORTO-VISIBILITA.md`) | rapporto, non decisione | Repository GitHub pubblico e documenti che lo dichiarano privato: decisione del proprietario ancora aperta, nessuna modifica fatta |

## 10. Mappa degli identificativi

- **ROADMAP:** tutti gli ID `M0-01`…`M15-08` restano invariati, salvo `M15-05` ritirato e sostituito da `M5-01`. I 12 aperti storici diventano 11: `M1-03`, `M1-04`, `M2-04`, `M3-06`, `M4-03`, `M4-04`, `M5-01`, `M5-02`, `M5-04`, `M5-05`, `M15-04`; `M15-05` è nella riga di `M5-01`. I numeri 12/11 non sono un nuovo ID.
- **Backlog:** gli ID `01`–`42` restano stabili e non vengono rinumerati. Le attività obsolete restano 04–08 con esito `obsoleto`; le attività aperte restano gli stessi ID nel registro del backlog.
- **PIANO-AGENTI (storico) → dove vive oggi:** `GOV-02` → questo documento; `SEC-06` e `RACE-01` → D-01 e attività 02; `OPS-01..05`/`OPS-08` → attività 33–35 e `M1-03`; `DAY-01..06` → attività 09–11; `FOOD-01..04` → attività 14–16; `INT-01..04`/`INT-09..11` → attività 17–20; `NOT-01..` → attività 32; `UX-*`/`RACE-*`/`HEALTH-*`/`AI-*`/`PRIV-*` → attività 21–23, 26, 29, 31, 36, 37, 39; `PIL-*`/`BENCH-*`/`COM-*`/`SCALE-*` → attività 38, 40–42. Nessun ID nuovo viene inventato: si usa il registro 01–42 e i passi `Mx-yy`.
- **PIANO-COMPLETAMENTO:** le sue voci non hanno ID numerici propri oltre ai richiami 01–42 e alle sezioni archiviate; il testo originale resta in `Docs/PIANO-COMPLETAMENTO.md`.

## 11. Archivio e manutenzione

- Il testo originale delle 42 attività è conservato integralmente in `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md`; il nuovo `Docs/BACKLOG-COMPLETAMENTO.md` è il registro corrente e rimanda all'archivio.
- `Docs/PIANO-COMPLETAMENTO.md` conserva il proprio testo con banner di archiviazione e la tabella di classificazione di questo documento.
- `Docs/PIANO-AGENTI-ULTRACOMPLETO.md` conserva il contratto storico e annota `GOV-02` come fatto con il rimando a questo documento.
- `ROADMAP.md` resta l'unica roadmap operativa; le voci storiche e i duplicati non vanno rimessi in `ROADMAP.md` senza una regola in `roadmap.js` e una prova.
- Aggiornare questo documento quando si chiude un passo manuale, si prende una decisione del titolare o si aggiunge un'evidenza esterna: l'esito va cambiato solo con la prova esterna allegata.

## 12. Cosa non è stato dichiarato completato

- **DPIA e registro dei trattamenti:** bozze tecniche, non documenti approvati; nessun DPA, nessun parere legale, nessun registro violazioni.
- **Visibilità, licenza e proprietà:** il rapporto evidenzia la contraddizione tra repository pubblico e documenti che lo dicono privato; la decisione del proprietario è ancora aperta.
- **Pilota:** protocollo pronto, nessun partecipante reclutato, nessuna sessione, nessuna metrica reale.
- **Notifiche e integrazioni:** prove sintetiche nei test; nessuna consegna reale, nessun account/provider autorizzato provato in questo giro.
- **Backup e ripristino:** ripristino sintetico e test; secondo ambiente Supabase/Render non ricreato e tempi non misurati.
- **Hosting, monitoraggio e capacità:** Render sospeso dal billing (`503`); scheduler, avviso reale, avvio a freddo e carico non verificati.
- **Pagamenti, contratti e SLA:** nessun fornitore, contratto, fattura, supporto o tempo di risposta dichiarato.
- **CI GitHub, anteprima e build:** l'esito di questa versione è quello riportato in `CHANGELOG.md` e `WORKLOG.md`; nessun deploy è stato eseguito.
