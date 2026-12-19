# INT-01 — Matrice verità dei servizi (binario C)

Data: 15/12/2026. Base: PR #23 `agent/sec-01-12` @ `492f093` (SEC in revisione, non
merged). Metodo: lettura statica del codice nella copia isolata
`~/workspace/fuel-coach-int/repo` + test locali offline/mock. Nessuna credenziale,
nessun provider reale, nessuna produzione toccata in questo binario.

## Scala di stato (da usare ovunque: UI, docs, claim)

| Codice | Significato |
|---|---|
| **A** | Assente: nessuna implementazione; al massimo menzione testuale o rifiuto esplicito. |
| **P** | Presente non cablato: codice esiste ma nessun percorso utente lo raggiunge, o lo raggiunge con parametri che lo fanno sempre fallire. |
| **C** | Cablato: percorso completo UI → rotta → provider (o file), attivabile con la configurazione dichiarata. |
| **O** | Provato offline: test locali/mock verdi sul percorso o sulle sue parti pure. |
| **R** | Provato reale: prova con account/bot/provider veri, registrata con data ed esito. |

Regola claim: si può promettere solo ciò che è **C+O** dichiarando i limiti, e
«funziona con X» in senso commerciale solo dopo **R**. Un servizio **P** o **A**
non va mostrato come disponibile; se la UI lo elenca deve dire «non attivo».

Stato sintetico al 15/12/2026: **nessun servizio è R in questo binario.**
L'unica evidenza reale nota da lavori precedenti è la configurazione email
(Resend) in produzione; la consegna a terzi non è provata (NOT-03).

---

## 1. Allenamento / dispositivi

### Strava — C+O, non R
- **Codice/entry point:** OAuth dedicato in `server.js` (`/api/strava/auth-url`
  con nonce monouso legato alla sessione, callback, refresh), token cifrati
  (`storeStravaTokens`), attività in `integrations.js`
  (`stravaExchangeToken/RefreshToken/FetchActivities`, `normalizeActivity` in
  `oauth.js`), webhook `GET/POST /api/strava/webhook` con verify token
  (`stravaWebhookVerify`, `stravaEventOf`: `create`/`update` → sync, `delete` →
  l'attività esce dal diario locale, accesso tolto dall'atleta → integrazione
  chiusa e token buttati), sync periodico 30 min
  (`ACTIVITY_SYNC_INTERVAL_MS`), UI in `extras-connections.js`.
- **Prova esistente:** `test/strava-webhook.test.js`,
  `test/strava-events.test.js` (cancellazione, accesso tolto, evento ripetuto),
  `test/oauth.test.js`, `test/sync.test.js`, `test/integrations.test.js`
  (mock). Webhook: risposta immediata e lavoro asincrono; dedup attività per id
  stabile (`mergeActivities`).
- **Claim consentito:** «Collegamento Strava predisposto: OAuth, import attività,
  webhook (anche cancellazioni e accesso tolto); in attesa di prova con account
  reale». **Non consentito:** «sincronizzazione Strava» senza qualifica; sedute
  pianificate verso Strava (assenti).
- **Blocchi:** app Strava da registrare (client id/secret), subscription webhook
  da creare lato Strava, limiti API e termini d'uso Strava (display, attribuzione,
  divieto di mostrare dati di un atleta ad altri senza consenso).
- **Privacy/segreti:** token cifrati a riposo dopo SEC; scope da minimizzare;
  attività = dati salute indiretti, consenso per atleta già previsto
  (`/api/connections/consent`).
- **Prossima prova:** INT-02 — account QA reale: collega, attività nuova entra
  una volta sola, webhook duplicato ignorato, token scaduto rinnovato, revoca,
  attività cancellata su Strava tolta dal diario.
- **Chiusura INT-01 per Strava:** matrice + claim allineati; chiusura piena solo
  con INT-02 (R).

### Intervals.icu — C+O, non R
- **Codice:** chiave personale atleta (`POST /api/intervals/connect`, cifrata
  `sealedApiKey` dopo SEC-08; legacy in chiaro migrata da
  `sweepLegacyIntegrationSecrets`), attività/wellness/sedute in uscita in
  `integrations.js` (`intervalsFetchActivities`, `fetchIntervalsWellness`,
  `intervalsPushEvent` con ZWO da `workout.js`), rotte `/api/intervals/*` e
  `/api/calendar/intervals`, UI `extras-connections.js` (bridge dichiarato per
  Polar/COROS/Wahoo/Zwift e sedute verso Garmin).
- **Prova:** `test/integrations.test.js`, `test/workout.test.js`,
  `test/sec08-12.test.js` (chiave non in chiaro/export).
- **Claim consentito:** «Intervals.icu con chiave personale: attività, wellness
  e sedute pianificate in uscita (bridge verso l'orologio se attivato in
  Intervals)». **Non consentito:** sync bidirezionale completo, cancellazioni
  propagate, «Garmin/Wahoo/Polar via Intervals» come integrazione diretta.
- **Blocchi:** account Intervals dell'atleta e sua chiave; nessuna partnership
  necessaria per la chiave personale. Termini Intervals da rispettare.
- **Privacy/segreti:** chiave cifrata, uso limitato ad atleta/admin/coach
  proprietario (`connection-owner-required`); wellness = dati salute.
- **Prossima prova:** INT-03 — account QA: sync reale, seduta arriva una volta,
  errore 401/429 leggibile, chiave assente da export/backup.
- **Chiusura:** come Strava, piena solo con R (INT-03).

### Garmin — C+O parziale, non R
- **Codice:** chiave personale Garmin Connect (`oauth.js` provider `garmin`,
  scambio chiave→token 24h `garminTokenRequest/garminTokenExpiry`, attività in
  `activityRequest/normalizeActivity`), collegamento e sync in
  `routes/connections.js` (`garminAccessToken`, `syncProvider`), UI dedicata.
  Sedute pianificate **non** dirette: solo via Intervals. Salute: dichiarata in
  UI («attività e dati di salute») ma il percorso attività è quello provato;
  la parte salute va riverificata prima di prometterla.
- **Prova:** `test/sync.test.js` (chiave→token, normalizzazione, chiave
  rifiutata), `test/oauth.test.js`.
- **Claim consentito:** «Garmin Connect con chiave personale dell'atleta per le
  attività; sedute pianificate via Intervals.icu». **Non consentito:**
  «integrazione Garmin» partner, notifiche nutrizionali sull'orologio, salute
  sincronizzata, sedute dirette.
- **Blocchi:** chiave personale creata dall'atleta (scade 30–365 giorni, non
  rivisibile); API partner Garmin separata e non richiesta. La vecchia rotta
  `/api/garmin/connect` risponde 501 (legacy): non è il percorso attivo.
- **Privacy/segreti:** chiave cifrata, token breve; scadenza chiave = nuovo
  collegamento manuale.
- **Prossima prova:** INT-04 — account Garmin reale QA: collega, attività,
  scadenza/rifiuto chiave, verifica esatta di cosa arriva (attività vs salute).
- **Chiusura:** UI dice esattamente cosa serve/arriva + R o «beta dichiarata».

### Polar — C+O con dubbio strutturale, non R
- **Codice:** OAuth AccessLink (`oauth.js` provider `polar`, basic auth token),
  attività via `POST /users/<id>/exercise-transactions` in `activityRequest`,
  normalizzazione presente, sync in `routes/connections.js`.
- **Dubbio:** AccessLink prevede transazione in tre passi (crea, leggi lista,
  commit). Il codice fa solo la POST e si aspetta `exercises` nella risposta:
  **da provare contro l'API vera prima di qualsiasi claim**; i mock in
  `test/sync.test.js` assumono la risposta già piena.
- **Claim consentito:** «Polar predisposto (OAuth AccessLink), in verifica».
  **Non consentito:** «sincronizzazione Polar» finché la transazione non è
  provata reale. Alternativa onesta già in UI: Polar via Intervals.icu.
- **Blocchi:** client AccessLink self-service gratuito; userId Polar richiesto
  (se manca, errore dedicato senza riautorizzazione).
- **Privacy/segreti:** token cifrati; refresh gestito in `syncProvider`.
- **Prossima prova:** INT-05 — account Polar QA end-to-end o dichiarazione
  «non attivo» in UI.
- **Chiusura:** sync reale oppure promessa rimossa.

### COROS — C+O, bloccato partner, non R
- **Codice:** OAuth e attività (`oauth.js` provider `coros`, date in chiaro,
  `data`/`activities`), sync generico. Nota UI già onesta: «accesso riservato
  ai partner COROS: il flusso è pronto, si attiva con le credenziali».
- **Prova:** `test/sync.test.js`, `test/oauth.test.js` (mock; forma risposta
  assunta, non verificata contro API vera).
- **Claim consentito:** «COROS predisposto, in attesa di accesso partner; via
  Intervals.icu già oggi». **Non consentito:** «collega COROS» come funzione
  disponibile.
- **Blocchi:** approvazione partner COROS (D-08); endpoint/scope da confermare.
- **Privacy/segreti:** credenziali app cifrate (admin providers), token atleta
  cifrati.
- **Prossima prova:** INT-06 — richiesta accesso; con credenziali, prova QA.
- **Chiusura:** prova partner o stato «non attivo» esplicito.

### TrainingPeaks — A (solo import file)
- **Codice:** nessuna API. `/api/trainingpeaks/connect` risponde 501 con
  messaggio onesto; UI dice di esportare FIT/TCX/CSV e importare; migrazione
  rimuove slot legacy.
- **Claim consentito:** «Import file da TrainingPeaks (FIT/TCX/CSV)».
  **Non consentito:** qualsiasi sync/collegamento TrainingPeaks.
- **Blocchi:** accesso commerciale TrainingPeaks (D-08, SCALE-06).
- **Prossima prova:** INT-07 — richiesta accesso o import file misurato con
  file campione reali/sintetici e limiti chiari.
- **Chiusura:** accesso approvato oppure import eccellente e dichiarato.

### Wahoo — A diretto, bridge dichiarato
- **Codice:** nessuna API diretta; `/api/wahoo/connect` 501; UI: attività via
  Intervals.icu. Nessun provider in `oauth.js`.
- **Claim consentito:** «Wahoo via Intervals.icu». **Non consentito:**
  «integrazione Wahoo».
- **Blocchi:** API/partnership Wahoo (D-08).
- **Prossima prova:** INT-08 — accesso reale o percorso bridge provato QA.
- **Chiusura:** nessuna promessa senza accesso; alternativa funzionante.

### JOIN — A
- **Codice:** nessuna menzione funzionale (solo parola inglese «join» nel
  codice). Nessun provider, rotta o UI.
- **Claim consentito:** nessuno. **Non consentito:** citarlo tra le integrazioni.
- **Blocchi:** partnership/API JOIN (D-08).
- **Prossima prova:** INT-08/SCALE-06 — solo con accesso scritto.
- **Chiusura:** accesso reale o assenza dichiarata.

---

## 2. Alimenti / ricette / letteratura

### Open Food Facts — C+O, non R in questo binario
- **Codice:** ricerca v2 con ripiego legacy, barcode, cascata con libreria
  locale (`integrations.js`: `openFoodFactsSearchOnce`, `searchFoods`,
  `searchOpenFoodFactsByBarcode`), rotte `/api/food-search` (fonti forzate
  `['off']`) e `/api/barcode`. User-Agent applicativo presente.
- **Prova:** nessuna suite dedicata OFF (grep test: vuoto); copertura indiretta
  via diario/regressione. **Gap:** aggiungere test mock OFF (risposta v2,
  legacy, barcode, guasto→locale con notice).
- **Claim consentito:** «Ricerca alimenti e barcode da Open Food Facts, con
  ripiego sulla libreria locale». **Non consentito:** valori «verificati»
  (database collaborativo), copertura completa italiana.
- **Blocchi:** nessuno (API pubblica); rispettare termini/attribuzione ODbL e
  rate limit.
- **Privacy:** query alimenti inviate a OFF (nessun dato personale nel payload;
  IP del server esposto al provider).
- **Prossima prova:** INT-10/FOOD-04 — ricerca QA reale + test mock.
- **Chiusura:** fonte funziona o è etichettata; provenienza visibile (FOOD-03).

### USDA FoodData Central — P (presente, non raggiunto)
- **Codice:** `searchUsdaFoods` completo in `integrations.js`, ma il server
  chiama `searchFoods(..., { sources: ['off'] })`: USDA non è mai interrogata.
  La UI (`app.js`) ha ancora un selettore fonte con default `usda` e testo
  «Ricerca USDA…»: **contraddizione UI/comportamento da correggere** (binario B
  o coordinatore: `app.js`/`server.js` non toccati da C).
- **Claim consentito:** nessuno finché non cablata. **Non consentito:** citare
  USDA tra le fonti attive.
- **Blocchi:** chiave API USDA (DEMO_KEY limitata) se si decide di attivarla.
- **Prossima prova:** FOOD-04/INT-10 — riparare (cablare con chiave) o rimuovere
  promessa e selettore.
- **Chiusura:** UI e comportamento coincidono.

### FatSecret — P (sempre in errore dal percorso utente)
- **Codice:** provider OAuth1 e `nutritionSearch` in `oauth.js`, ma la rotta
  `/api/nutrition/search` chiama `nutritionSearch` solo con `appId/appKey`,
  senza `consumerKey/consumerSecret/accessToken`: per FatSecret restituisce
  sempre «richiede il collegamento dell'account». Nessun flusso di collegamento
  account FatSecret completo.
- **Claim consentito:** nessuno. **Non consentito:** elencarlo tra le fonti.
- **Blocchi:** approvazione caso d'uso FatSecret + OAuth utente da costruire.
- **Prossima prova:** FOOD-04/INT-10 — cablare davvero o rimuovere da UI/docs.
- **Chiusura:** ricerca QA reale o rimozione.

### Edamam / Nutritionix — C+O con chiave personale (extra rispetto al compito)
- **Codice:** `nutritionSearch` + `/api/nutrition/keys` (chiavi personali
  cifrate), `/api/nutrition/search`; uso limitato ad atleta/admin/coach
  proprietario.
- **Claim consentito:** «ricerca con la tua chiave Edamam/Nutritionix».
  **Non consentito:** database incluso nel prodotto.
- **Blocchi:** account/chiavi dell'utente, termini dei provider.
- **Prossima prova:** INT-10 — QA con chiave di prova.

### PubMed — C, O debole, non R
- **Codice:** `searchPubMed` (esearch+esummary NCBI) in `integrations.js`,
  rotta staff `/api/research-search`.
- **Prova:** nessuna suite dedicata. Aggiungere mock (ids vuoti, DOI, cache).
- **Claim consentito:** «Ricerca letteratura su PubMed per lo staff».
  **Non consentito:** evidenze validate/curate dal prodotto.
- **Blocchi:** nessuno; rispettare policy NCBI (rate, tool/email se richiesti).
- **Privacy:** query staff inviate a NCBI.
- **Prossima prova:** INT-10 — QA reale + mock.

### TheMealDB — C, O debole, non R
- **Codice:** `searchRecipes/fetchRecipe` in `integrations.js`, uso in
  `server.js` e `recipes.js` (fonte dichiarata `themealdb` con URL).
- **Prova:** nessuna suite dedicata.
- **Claim consentito:** «Ricette da TheMealDB come spunto, fonte dichiarata».
  **Non consentito:** ricette italiane curate/verificate nutrizionalmente.
- **Blocchi:** API gratuita con limiti; chiave supporter per uso serio.
- **Prossima prova:** INT-10/FOOD-05 — QA + provenienza/allergeni.

---

## 3. Comunicazione / notifiche

### Email provider — C+O, configurato in produzione, consegna a terzi non R
- **Codice:** `mailer.js` multi-provider (Resend, SendGrid, Mailgun, Brevo;
  SMTP dichiarato nelle note ma verificare il percorso prima di prometterlo),
  chiavi da ambiente o pannello admin cifrate (`emailEnv` in `server.js`),
  invio via `channels.deliver`, diagnostica `channels.diagnose`.
- **Prova:** `test/mailer.test.js`, `test/channels.test.js`, `test/a7-comms.test.js`.
- **Claim consentito:** «Email transazionali con provider configurabile
  (Resend e altri)». **Non consentito:** consegna garantita a terzi finché
  dominio non verificato e prova NOT-03 non fatta; Resend free consegna solo
  al titolare senza dominio verificato (nota già in codice).
- **Blocchi:** dominio verificato (SPF/DKIM/DMARC), provider scelto (D-03).
- **Privacy/segreti:** chiave cifrata; contenuti salute in email da minimizzare.
- **Prossima prova:** NOT-03 — email reale a terzo, bounce/errori, cambio
  provider senza riuso chiave sbagliata.
- **Chiusura:** consegna reale registrata.

### Telegram — C+O, non R → dettaglio in `NOT-01-telegram-qa.md`
- **Codice:** bot via `TELEGRAM_BOT_TOKEN/USERNAME`, collegamento guidato
  coach/admin/atleta con codice monouso 15 min + deep link, webhook con secret
  token, dedup per `update_id` (`state.telegramSeen`, ultimi 500), solo chat
  private per collegamento e messaggi, conferma dopo il salvataggio, polling di
  ripiego (`telegram-verify`), invio `sendMessage`, messaggi atleta in ingresso
  nel thread coach, pulsante «Scollega», preferenze/quiet hours/coda con retry
  (`comms.js`, `server.js`). Nutrizionista/nutricoach esclusi dopo SEC-07.
- **Prova:** `test/channels.test.js`, `test/comms.test.js`,
  `test/a7-comms.test.js` (webhook con secret errato respinto),
  `test/binario-c-telegram-contract.test.js`,
  `test/telegram-webhook.test.js` (dedup, chat di gruppo, conferma dopo il
  salvataggio).
- **Claim consentito:** «Notifiche Telegram predisposte con collegamento
  guidato, dedup degli aggiornamenti e solo chat private; prova reale in
  corso». **Non consentito:** «notifiche a app chiusa garantite» prima di
  NOT-01 R.
- **Blocchi:** bot BotFather + webhook stabile (D-03); segreto webhook da
  fissare in ambiente (se manca, casuale per processo: a ogni riavvio il
  webhook registrato smette di autenticarsi finché non si ri-registra).
- **Privacy:** chat id e testi passano da Telegram; minimizzare dati salute.
- **Prossima prova:** NOT-01 checklist QA reale.
- **Chiusura:** messaggio reale consegnato, `/start CODICE`, scollegamento
  effettivo, dedup e chat privata provati, rischio accettato e documentato.

### WhatsApp — C+O parziale (testo libero), template assenti, non R
- **Codice:** Cloud API invio testo (`channels.sendWhatsApp`), webhook ingresso
  con verifica firma (`WHATSAPP_APP_SECRET`, SEC), link `wa.me` sempre
  disponibile. **Assenti:** template approvati, gestione finestra 24h, status
  delivered/read/failed.
- **Prova:** `test/channels.test.js`, `test/a7-comms.test.js`, SEC test firma.
- **Claim consentito:** «WhatsApp manuale via link; Cloud API predisposta per
  risposte entro 24h». **Non consentito:** promemoria business-initiated
  automatici.
- **Blocchi:** account Meta/numero verificato, template approvati (D-03:
  WhatsApp solo template).
- **Privacy/segreti:** token ambiente; numero atleta = dato personale.
- **Prossima prova:** NOT-04.
- **Chiusura:** template conforme o «solo manuale» dichiarato.

### Slack — C+O in sola uscita
- **Codice:** webhook personale atleta cifrato, validazione host
  (`outbound.isAllowedSlackWebhookUrl`, `safeFetch` con allowlist), invio dalla
  coda comunicazioni; provider in `oauth.js` come messaging.
- **Prova:** `test/oauth.test.js`, `test/outbound-url.test.js`.
- **Claim consentito:** «Avvisi in uscita verso un webhook Slack personale».
  **Non consentito:** integrazione Slack bidirezionale/app Slack.
- **Blocchi:** webhook creato dall'utente nel suo workspace.
- **Privacy:** testo notifiche verso workspace terzo scelto dall'atleta.
- **Prossima prova:** NOT-07 — test collegamento UI, timeout, stato coerente.
- **Chiusura:** UI e comportamento coincidono.

### Web Push — C+O, prova reale ad app chiusa non fatta (NOT-02)
- **Codice:** `push.js` (chiavi VAPID generate una volta e salvate
  nell'archivio; cifratura aes128gcm RFC 8291 provata con l'esempio del
  RFC; firma ES256 RFC 8292; invio solo verso i servizi push noti; `404` e
  `410` tolgono la sottoscrizione), rotte `GET /api/push/key`,
  `POST /api/push/subscribe`, `POST /api/push/unsubscribe` (legate alla
  persona della sessione), `sw.js` con `push` e `notificationclick`
  (`?push=…` apre la schermata dell'ambito), invio per ogni notifica in-app,
  pulsante «Avvisi sul telefono» in Canali e notifiche (il permesso si chiede
  al clic, con il limite di iPhone scritto lì) e riga «Avviso perso» in cima
  alla scheda atleta dopo un avviso non letto con l'app chiusa (il permesso si
  chiede solo al clic, con il limite di iPhone lì).
- **Prova:** `test/push.test.js` (RFC 8291, VAPID, sottoscrizione, 410, riga
  dopo avviso perso), `test/push-http.test.js` (chiave, sottoscrizione, revoca,
  sopravvivenza al riavvio, chiave privata mai in `/api/state`),
  `test/service-worker.test.js` (push e clic).
- **Claim consentito:** «Avvisi ad app chiusa predisposti (Web Push), con
  attivazione dalle impostazioni; prova reale in corso». **Non consentito:**
  «notifiche push garantite su iPhone senza installare l’app» (su iOS serve
  l’app nella schermata Home, iOS 16.4+).
- **Blocchi:** prova reale con un browser supportato e un servizio push
  raggiungibile (QA ad app chiusa, computer e telefono); su iOS serve la PWA
  installata.
- **Privacy:** l’indirizzo push e le chiavi del browser restano sul server;
  il testo della notifica passa dal servizio push del browser (minimizzare i
  dati sanitari).
- **Prossima prova:** QA reale ad app chiusa (Chromium e Firefox; iPhone con
  PWA installata), `404`/`410` che toglie la sottoscrizione, clic che apre
  `?push=…`.
- **Chiusura:** notifica reale app chiusa su browser supportato.

---

## 4. AI e file/feed

### AI provider — C+O con chiave personale, non R in questo binario
- **Codice:** endpoint OpenAI-compatibile configurabile (`ai.js`,
  `routes/ai.js`, default OpenAI; OpenRouter/Groq/locale via base URL), chiave
  personale per ruolo cifrata (`/api/ai/key`), proposte con approvazione umana.
- **Prova:** `test/ai.test.js`, `test/ai-roles.test.js`, `test/ai-engine.test.js`,
  `test/outbound-url.test.js`.
- **Claim consentito:** «Assistente AI con chiave personale del professionista,
  proposte da approvare». **Non consentito:** AI inclusa nel prezzo, consenso
  atleta/retention provider verificati (aperti, PRIV/AI), allergeni garantiti
  sulle proposte.
- **Blocchi:** D-07 (chiave personale vs account organizzazione), termini
  provider, consenso atleta specifico.
- **Privacy:** nome/peso/allergeni/brief inviati al provider scelto: da
  minimizzare e dichiarare.
- **Prossima prova:** AI-02/03 + QA con chiave di prova.
- **Chiusura:** consenso, retention e claim allineati.

### File import/export — C+O
- **Codice:** parser FIT/TCX/CSV attività e CSV diario in `integrations.js`
  (`parseFitSummary`, `parseTcx`, `parseCsv`, `diaryParse`), import diario
  atleta, dedup per id stabile.
- **Prova:** `test/integrations.test.js`, `test/diary.test.js`, workflow test.
- **Claim consentito:** «Import FIT/TCX/CSV». **Non consentito:** tutti i formati
  dispositivi senza campioni provati.
- **Prossima prova:** INT-11 — file campione reali/sintetici per formato,
  errori leggibili, idempotenza.

### Feed/ICS — C+O (solo calendario in uscita)
- **Codice:** feed iCalendar per atleta con token personale revocabile
  (`ics.js`, `/api/calendar/<token>.ics`, token hashato), generazione eventi.
  Nessun feed RSS/Atom, nessuna importazione ICS in ingresso dichiarata.
- **Prova:** `test/ics.test.js`, `test/ics-http.test.js`.
- **Claim consentito:** «Calendario atleta sottoscrivibile via ICS».
- **Privacy:** URL con token = segreto; revoca prevista; contenuti calendario
  visibili a chi ha il link.
- **Prossima prova:** INT-11 — sottoscrizione reale in un client calendario QA.

### Ingest API — C+O
- **Codice:** `POST /api/ingest` con token personale atleta (hash salvato,
  revoca), normalizzazione/limiti in `ingest.js` (diario, acqua, attività;
  voci invalide scartate e contate).
- **Prova:** `test/ingest.test.js`, `test/ingest-http.test.js`.
- **Claim consentito:** «Ingest personale via token per automazioni/script».
  **Non consentito:** API pubblica/partner (INT-12 futuro).
- **Privacy/segreti:** token mostrato una volta; scope = solo quell'atleta.
- **Prossima prova:** INT-11/12 — idempotenza invii duplicati, rate limit.

### ZWO — C+O
- **Codice:** generazione file ZWO seduta (`workout.js`), download e invio a
  Intervals come contenuto evento.
- **Prova:** `test/workout.test.js`, `test/session-copy.test.js`.
- **Claim consentito:** «Sedute esportabili ZWO e inviate a Intervals.icu».
  **Non consentito:** invio diretto a Garmin/Wahoo.
- **Prossima prova:** CAL-03/INT-03 — seduta QA arriva una volta.

### Share target — C+O
- **Codice:** `manifest.json` share_target GET + parsing sicuro in `share.js`
  (limiti, solo http/https), uso in UI come nota da copiare; non registra nulla
  da solo.
- **Prova:** `test/share.test.js`.
- **Claim consentito:** «Condividi verso Fuel Coach da altre app (PWA
  installata, browser supportati)». **Non consentito:** su iOS Safari senza
  verifica reale.
- **Prossima prova:** QA reale Android/Chrome installata.

---

## Contraddizioni trovate (da correggere fuori da questo binario o con coordinatore)

1. **USDA in UI ma non interrogata** (`app.js` selettore/default vs
   `server.js` fonti `['off']`): claim da rimuovere o cablaggio da fare (FOOD-04).
2. **FatSecret elencabile ma sempre in errore** dal percorso utente (FOOD-04).
3. **Garmin «dati di salute» in UI** senza percorso salute provato: verificare
   o restringere il testo (INT-04).
4. **Polar transazione AccessLink** potenzialmente incompleta rispetto all'API
   vera: mock non bastano (INT-05).
5. **«Si sincronizzano da soli ogni mezz'ora»**: vero per i provider collegati
   con sync periodico, ma dipende da processo attivo/hosting che non dorme;
   da qualificare finché OPS non chiude monitoraggio/hosting (D-04).
6. **Segreto webhook Telegram** casuale per processo se non in ambiente:
   riavvio = webhook da ri-registrare (NOT-01).

## Criterio di chiusura INT-01

INT-01 si chiude quando: questa matrice è in repo e referenziata da handoff/UI,
ogni servizio parziale è etichettato «predisposto/in verifica/non attivo» dove
l'utente lo vede, le contraddizioni 1–3 sono corrette o assegnate con data, e
D-08 registra quali integrazioni commerciali si perseguono. La prova reale (R)
resta dei task INT-02..11/NOT-01..05: INT-01 da sola non autorizza claim
commerciali «funziona con X».
