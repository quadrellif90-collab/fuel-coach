# Fuel Coach — documento di passaggio per l'agente successivo

**Ripresa dal telefono (27/12/2026, 5.188.0)**: misure corporee personalizzate nella scheda Salute. `health.js` aggiunge `BODY_SITES` (vita, fianchi, torace, braccio, coscia, polpaccio), `BODY_UNITS` (`cm`, `in`), `cleanBodyMeasure` (siti noti per chiave o etichetta, voce libera ripulita `c:slug`, unità cm/in con conversione in cm, controllo 5–300 cm, data obbligatoria), `bodyValueCm`, `sortedBodyMeasures` e `bodyTrend` (punti in cm, ultimo valore, differenza dalla misura precedente e variazione dalla prima; con una sola misura nessun valore inventato). `routes/health.js` aggiunge `CAPS.bodyMeasures = 2000`, `bodyMeasures` in `ensureArrays`, `POST`/`DELETE /api/health/body-measures` fra le `WRITES` di salute (consenso esplicito, `409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` per data, valore, unità o circonferenza non validi), `bodyMeasures` in `GET /api/health/summary` e `/api/health/export`. `server.js` preserva `bodyMeasures` nei salvataggi dello stato (senza creare elenchi vuoti nella risposta), lo azzera per un atleta nuovo e lo include nella guardia dei dati di salute; `privacy.js` lo conta nella cancellazione. `extras-clinic.js` aggiunge `bodyMeasuresSection`, `bodyTrendChart`, `saveBodyMeasure` e i gestori `data-clinic-body-save`, `data-clinic-body-del`, `data-clinic-body-trend`: modulo con data, circonferenza (anche voce libera), valore e unità, trend con grafico, ultima misura, differenza e variazione in cm, elenco con eliminazione e righe «Circonferenza» nell’elenco salute; nessuna interpretazione clinica automatica. `app.css` aggiunge `.body-measure-summary`, `.body-measure-diff`, `.body-measure-chart`. Prova nuova `test/body-measures.test.js`; `README.md`, `PRIVACY.md` e `Docs/GUIDA-COACH.md` aggiornati. Versione 5.188.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Preview, suite Node e build Docker verdi**. Deploy Render `dep-dcpr5h29lscs73epof40` sul commit `e7c43de` non riuscito prima della build perché il workspace ha esaurito i minuti di build del periodo: la produzione resta 5.187.0 e il rilascio della 5.188.0 va ripetuto quando i minuti tornano disponibili (il codice e le prove del gate sono verdi).

**Ripresa dal telefono (27/12/2026, 5.187.0)**: galleria foto dei progressi nella scheda Salute. `health.js` aggiunge `cleanProgressPhoto` (data obbligatoria e valida, nota 240 caratteri, nessun valore inventato), `sortedProgressPhotos` (timeline per data) e `compareProgressPhotos` (due foto e distanza in giorni); `fieldcrypto.js` sigilla in più `attachments[].date` e `attachments[].note` (nome già sigillato). `routes/health.js` aggiunge `publicProgressPhotos`, `photoFormat`, `safePhotoName` e la rotta `POST /api/health/progress-photo` (fra le `WRITES` di salute: consenso esplicito, `409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` formato o data non validi; allegato protetto con `kind: 'progress-photo'` e nome file ripulito); `GET /api/health/summary` porta `progressPhotos` (id, nome, tipo, byte, data, nota; senza `ref` né `store`) e `GET /api/health/export` allo stesso modo; gli allegati si aprono solo da `GET /api/attachments/:id` (firmato) e `/raw`, per l’atleta proprietario e lo staff, `404` per un altro atleta. `extras-clinic.js` aggiunge il tab «Foto» (`progressPhotosSection`, `progressPhotoUploadCard`, `progressPhotoTimelineCard`, `progressPhotoCompareCard`, `schedulePhotoLoad`, `photoUrl`, `loadProgressPhotos`, `openProgressPhoto`, `toggleProgressPhotoPick`, `fitProgressPhoto`, `readProgressPhotoFile`, `saveProgressPhoto`, `emptyPhotoDraft`): modulo di caricamento solo atleta con avviso se manca il consenso, foto ridotta nel browser (max 1280 px JPEG), timeline con caselle «Confronta» (massimo due), confronto affiancato con distanza in giorni e «Chiudi confronto», anteprime caricate tramite link protetto; lo staff vede timeline e confronto senza modulo di caricamento. `app.css` aggiunge `.progress-photo-row`, `.progress-photo-open`, `.progress-photo-thumb`, `.progress-photo-compare`, `.progress-photo-compare-item`. Prova nuova `test/progress-photos.test.js`; `README.md` e `PRIVACY.md` aggiornati. Versione 5.187.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpo8c6q1p3s73eqo5rg` sul commit `822781a`, `/healthz` → `{"ok":true,"version":"5.187.0","ready":true}`, `/api/ping` → 5.187.0, `/opsz` → ok con memory RSS 100.8 MB e heap 13.4 MB e cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicate.

**Ripresa dal telefono (27/12/2026, 5.186.0)**: modalità cucina passo per passo. Nuovo `cooking.js` (funzioni pure condivise: `splitSteps`, `durationSeconds`, `formatClock`, `buildSession`, `stepAt`, `progressOf`, `SNAPSHOT_KEY = 'fuel-coach-cooking-v1'`): divide il procedimento in passi (righe, elenchi o frasi), riconosce il tempo indicato in un passo (ore, minuti o secondi; per un intervallo il valore più alto; 0 se non c’è, nessuna durata inventata), prepara la sessione con ingredienti porzionati (grammi già scalati) e l’avanzamento, senza modificare la ricetta. `extras-recipes.js` aggiunge in ogni scheda ricetta «Modalità cucina» (`data-act="x-recipe-cook"`) e la finestra passo per passo (`openCooking`, `renderCooking`, `cookTimerToggle`, `cookTimerTick`, `cookTimerReset`, `cookMove`, `closeCooking`, `cookTimerHtml`, `saveCookSnapshot`, `cookStore`, `cookStorage`, `cookKey`, `cookRecipeSource`, `cookStep`, `initCookTimer`, `stopCookTimer`, `updateCookTimerUi`): ingredienti porzionati secondo le porzioni della scheda, passo X di N con barra, Avanti/Indietro e «Fine e chiudi» che torna alla scheda, timer con Avvia/Pausa/Riprendi/Azzera e minuti modificabili quando il passo non indica un tempo; la copia della ricetta sta in `localStorage` (al massimo 20) e dopo la prima apertura la modalità si riapre anche senza rete e senza la ricetta nello stato. Nessuna chiamata al server, ricetta e archivio intatti, timer fermato alla chiusura. `app.css` aggiunge `.cook-progress`, `.cook-bar`, `.cook-step`, `.cook-timer`, `.cook-time`, `.cook-timer-actions`, `.cook-timer-minutes`, `.cook-ingredients`, `.cook-nav`; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prova nuova `test/cooking-mode.test.js`; `README.md` e `Docs/GUIDA-COACH.md` aggiornati. Versione 5.186.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpg8949v7es73esevag` sul commit `503aa7d`, `/healthz` → `{"ok":true,"version":"5.186.0","ready":true}`, `/api/ping` → 5.186.0, `/opsz` → `ok` true con `memory` RSS 97.6 MB e heap 13.2 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicate.

**Ripresa dal telefono (27/12/2026, 5.185.0)**: integrazioni pronte dal backend. `openhealthsync.js` aggiunge `SHARED_ENV` (`OPENHEALTHSYNC_BASE_URL`, `OPENHEALTHSYNC_API_KEY`) e `sharedConfig`; `oauth.js` aggiorna il provider con le due variabili d’ambiente. `routes/connections.js` aggiunge `openHealthSyncShared` (prima ambiente, poi configurazione cifrata dall’amministratore), in `POST /api/connections/authorize` usa l’istanza condivisa quando l’atleta non indica URL e chiave (salvando `slot.shared = true`, senza chiedere server né chiavi) e lascia possibile l’istanza propria; `POST /api/admin/providers` salva l’istanza condivisa cifrata (indirizzo e chiave API). Nuova `GET /api/connections/catalog` per lo staff (403 all’atleta) con ogni integrazione e stato `ready`/`shared`/`requiresKey`; `GET /api/connections` riporta `shared` e `sharedBaseUrl`. `extras-connections.js` aggiunge `catalogCache`, `loadCatalog` e `catalogCard` (riquadro «Integrazioni disponibili» nella pagina Integrazioni con stato, costo e istruzioni), il modulo amministratore «Open Health Sync condiviso» (`data-conn-admin-ohs`) e nel riquadro dell’atleta «pronta» con un solo «Collega» quando l’istanza è condivisa (l’utente OHS resta facoltativo; il payload omette URL e chiave vuoti). Prova nuova `test/integrations-ready.test.js`. `README.md`, `Docs/GUIDA-COACH.md` e `Docs/ADMIN.md` aggiornati. Versione 5.185.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpf99u1egvs73cuj550` sul commit `becebb4`, `/healthz` → `{"ok":true,"version":"5.185.0","ready":true}`, `/api/ping` → 5.185.0, `/opsz` → `ok` true con `memory` RSS 98.5 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicate.

**Ripresa dal telefono (27/12/2026, 5.184.0)**: lista della spesa per reparto del supermercato. Nuovo `shopping.js` (funzioni pure condivise server/browser: `AISLES`, `aisleOf`, `build`, `fromWeekItems`, `fromRecipes`, `toText`): dalla settimana del piano o dalle ricette scelte somma le quantità dello stesso alimento (per identificativo di libreria o per nome libero), le divide nei reparti del supermercato con quantità e unità (`g`/`ml`), ordina reparti e voci e lascia in «Altro» ciò che non si riconosce; gli alimenti collegati a voci sparite si contano in `unknown`. `aisleOf` ricava il reparto da categoria e nome dell’alimento (patate, uova, passata, surgelati, integratori sportivi, bevande, dispensa) senza inventare reparti. `extras-nutrition.js` rifà la scheda della lista (`shoppingCard`, `shoppingListHtml`, `shoppingActionsHtml`, `shoppingRecipeCandidates`, `generateRecipeShopping`, `shoppingTextFor`, `copyShopping`, `shareShopping`, `printShoppingList`, `shoppingBoughtMap`, `shoppingIsBought`, `shoppingCurrentList`): sorgente settimana (via `GET /api/athlete/shopping`, già esistente) o ricette (assegnate all’atleta, catalogo condiviso e personali), spunta «comprato» solo in memoria (`shoppingBought`, chiave `atleta:voce`), nota «Sola lettura: l’archivio del piano non cambia», copia, condivisione con `navigator.share({ title: 'Lista della spesa (sola lettura)', text })` e copia come ripiego, stampa con `#printArea` e `window.print()`. La scheda è anche in `staffCard`. `app.css` aggiunge `.shopping-row .food-check`, `.shopping-qty` e `.shopping-row.done`; `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Nessuna nuova rotta e nessuna scrittura: l’archivio del piano non cambia. Prova nuova `test/shopping-departments.test.js` (reparti, somma e unità, ricette e ingredienti liberi, testo con spunta, immutabilità, scheda in vm con settimana/ricette/spunta/stampa/condivisione e archivio intatto); `README.md`, `Docs/GUIDA-COACH.md` e i documenti aggiornati. Versione 5.184.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpei8lckfvc73bca4pg` sul commit `66e9daf`, `/healthz` → `{"ok":true,"version":"5.184.0","ready":true}`, `/api/ping` → 5.184.0, `/opsz` → `ok` true con `memory` RSS 116.1 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview pubblicate.

**Ripresa dal telefono (27/12/2026, 5.183.0)**: ricetta da foto con l’assistente AI. `ai.js` aggiunge `RECIPE_PROMPT_VERSION = 'recipe-1'`, `RECIPE_MAX_INGREDIENTS = 20`, `RECIPE_MAX_STEPS = 30`, `RECIPE_MAX_STEP_CHARS = 300`, `RECIPE_MAX_SERVINGS = 20`, `buildRecipeMessages` (foto in `image_url`, istruzioni JSON, nessun dato personale) e `parseRecipeProposal` (nome, porzioni solo se dichiarate, ingredienti con grammi 1–2000, macro dell’intera quantità con base per 100 g, confidenza, procedimento in passi, nota; ingredienti senza macro restano con valori null e si contano in `unknown`; totale e stima per porzione, `estimated: true`, `incomplete` se una voce manca). `routes/ai.js` aggiunge `POST /api/ai/recipe`: atleta e nutrizione (`A.allowed(role, 'nutrition')`, `403 ai-recipe-role` al coach), chiave personale, tetto di 40 proposte l’ora, validazione della foto come `/api/ai/meal`, errori `400 ai-recipe-empty`/`ai-recipe-image`/`ai-not-configured`/`ai-endpoint-denied`, `422 ai-invalid-recipe`, `429`, `502`; non salva nulla, non conserva la foto, registro `ai.recipe` con soli conteggi. `server.js` (`cleanRecipeInput`) conserva `estimated` e l’assegnazione lo copia sull’atleta. `extras-recipes.js` aggiunge «Da foto con l’AI» nella scheda Ricette di staff e atleta (`photoRecipeModal`, `fitRecipePhoto`, `readRecipePhoto`, `photoRecipeRun`, `photoRecipeReviewModal`, `photoRowsHtml`, `photoCollectRows`, `photoScaleRow`, `updatePhotoRecipeTotals`, `photoRemoveIngredient`, `photoRecipeSave`, `onPhotoRecipeInput`, `photoNumberField`, `photoRecipeRound1`): foto ridotta nel browser, proposta, revisione di nome/pasto/porzioni/ingredienti (grammi e macro con ricalcolo dai grammi e totale/per porzione)/procedimento, allergeni non toccati, salvataggio solo con «Salva ricetta» in `POST /api/recipes` con `estimated: true` e fonte `ai-foto`; le schede ricetta mostrano «Valori nutrizionali stimati dall’assistente AI: da verificare», anche dopo una modifica. Prova nuova `test/recipe-photo-ai.test.js` (parser e messaggi, rotta con chiave personale e ruoli, nessun salvataggio, interfaccia con foto finta, ricalcolo, server vero con fornitore finto, salvataggio marcato, modifica che conserva il segno); `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati. Versione 5.183.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpd36nb9u1s7389dti0` sul commit `c60985d`, `/healthz` → `{"ok":true,"version":"5.183.0","ready":true}`, `/api/ping` → 5.183.0, `/opsz` → `ok` true con `memory` RSS 116.3 MB e heap 14.1 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview verdi.

**Ripresa dal telefono (27/12/2026, 5.182.0)**: importa ricette da link. Nuovo `recipe-import.js` (logica pura lato server): valida l'indirizzo (solo https, nome host pubblico con almeno un punto, niente credenziali, niente IP letterali o `.local`/`localhost`), risolve il nome in indirizzi tutti pubblici (IPv4 e IPv6, escluse reti private, loopback, link-local, CGNAT e documentazione), segue i redirect a mano rivalidando ogni salto, legge al massimo 2 MB di pagina in 10 secondi e 512 KB di immagine in 8 secondi; estrae la ricetta da schema.org `ld+json` (anche `@graph` o array, tipo Recipe anche in elenco) e in mancanza da microdata (`itemscope`/`itemprop`, passi `HowToStep`/`HowToSection` annidati, `meta content`, `img src`, senza confondere il nome con l'autore). Restituisce nome, porzioni, ingredienti come `{ name, grams }` (unità note convertite, stime dichiarate per pezzi o righe senza quantità), procedimento, immagine https e anteprima come data URL; i campi mancanti restano vuoti. `detectAllergens` segnala i possibili allergeni dai nomi (parole chiave italiane e inglesi, confine di parola) e `allergenNotice` dice che non è una dichiarazione di sicurezza e che l'assenza di segnalazioni non rende la ricetta sicura. `server.js` aggiunge `POST /api/recipes/import-link` (atleta e staff con `recipes:write`, `403 recipes-role-required` al coach; errori `400 recipe-url`, `413 recipe-too-large`, `422 recipe-not-found`/`recipe-not-html`, `502 recipe-fetch`): restituisce solo la bozza, non scrive nell'archivio; `cleanRecipeInput` conserva `image` (solo https) e `source.url` fino a 500 caratteri; la CSP ammette immagini https senza toccare `script-src`. `extras-recipes.js` aggiunge «Importa da link» nella scheda Ricette di staff e atleta (`linkImportModal`, `linkImportFetch`, `linkReviewModal`, `linkImportSave`, `allergenNoticeHtml`): indirizzo, lettura, controllo di nome, pasto, porzioni, immagine, ingredienti e procedimento, allergeni segnalati e salvataggio con `POST /api/recipes` solo dopo «Salva ricetta»; le schede ricetta mostrano `recipe-photo`. `app.css` aggiunge `.recipe-photo`; `package.json` e `Dockerfile` includono `recipe-import.js`. Prova nuova `test/recipe-import-link.test.js` (estrazione, campi mancanti, ingredienti, allergeni, indirizzi e reti private, lettore con redirect e tetto di peso, interfaccia con revisione e archivio intatto prima della conferma, rotta HTTP con pagina finta e ruoli); `audit/MATRIX.md`, `README.md`, `PRIVACY.md` e `Docs/ADMIN.md` aggiornati. Versione 5.182.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpc5695efls73825sng` sul commit `2b1a96e`, `/healthz` → `{"ok":true,"version":"5.182.0","ready":true}`, `/api/ping` → 5.182.0, `/opsz` → `ok` true con `memory` RSS 102.1 MB e heap 13.6 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview verdi.

**Ripresa dal telefono (27/12/2026, 5.181.0)**: mostra meteo e vento sull’attività. Nuovo `activity-weather.js` (funzioni pure condivise server/browser: `target`, `buildUrl`, `parse`, `codeLabel`, `directionLabel`, `SOURCE`, `SOURCE_URL`, `FORECAST_URL`, `ARCHIVE_URL`, `ARCHIVE_AFTER_DAYS`, `WEATHER_CODES`): per le attività con traccia GPS prepara la richiesta a Open-Meteo con coordinate arrotondate a due decimali e data/ora UTC (previsione per le date recenti, archivio oltre 92 giorni) e legge la risposta oraria (temperatura, condizioni, vento in km/h e direzione in gradi e punti cardinali, valori mancanti null). Se mancano traccia GPS, data o ora di inizio, `target` dice cosa manca. `integrations.js` conserva `gps` e `startedAt` da TCX (Position, Time), FIT (semicerchi con segno, `start_time`/timestamp), Strava e Intervals.icu; `oauth.js` da Strava, Garmin, Polar e COROS quando li dichiarano. `server.js` aggiunge `GET /api/activities/weather?athleteId=&activityId=` (atleta sulle proprie attività, `403 activity-own-athlete` su un altro; staff sulle attività dell’atleta scelto; `available: false` con il motivo se mancano traccia o data; chiamata a Open-Meteo con 8 secondi di tempo massimo, copia in memoria 6 ore e massimo 500 voci, nessun salvataggio, registro `activity.weather` con solo attività; errori `502 weather-provider`/`weather-invalid`/`weather-unreachable`). `extras.js` aggiunge `activityWeatherBox` nel dettaglio attività (sotto l’analisi, con «Riprova» ed errore dichiarato) e la nota «Coordinate arrotondate a due decimali: nessun dato di salute viene inviato alla richiesta meteo». `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo; `PRIVACY.md`, `README.md`, `Docs/ADMIN.md` e `audit/MATRIX.md` aggiornati. Prova nuova `test/activity-weather.test.js` (puro, parser TCX/FIT/Strava/Garmin, rotta HTTP con fonte finta, cache, ruoli, attività senza traccia o data, errore fonte, interfaccia). Versione 5.181.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcpb0c5ckfvc73b5vgo0` sul commit `263e337`, `/healthz` → `{"ok":true,"version":"5.181.0","ready":true}`, `/api/ping` → 5.181.0, `/opsz` → `ok` true con `memory` RSS 102.1 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview verdi.

**Ripresa dal telefono (27/12/2026, 5.180.0)**: fai leggere la seduta all’assistente con tre domande. `ai.js` aggiunge `buildSessionContext`, `buildSessionMessages` e `parseSessionReading` (costanti `SESSION_PROMPT_VERSION = 'session-1'`, `SESSION_FIELDS = energy, sleepHours, adherence, soreness, restingHr, hrv, note`, `SESSION_MAX_READING = 800`, `SESSION_MAX_QUESTION = 200`, `SESSION_QUESTION_COUNT = 3`): contesto compatto e solo numerico (sport, data, durata, distanza, dislivello, FC media/massima, potenza, calorie, giri, sintesi della traccia), messaggi che chiedono una lettura breve e tre domande legate ai campi del check-in senza proporre modifiche a piano o carichi, parser che accetta solo tre domande con lettura non vuota (campo sconosciuto ripiega su `note`). `routes/ai.js` aggiunge `POST /api/ai/session-reading`: chiave personale di chi guarda, atleta solo sulle proprie attività (`403 ai-own-athlete` su un altro), staff sulle attività dell’atleta scelto; tetto orario di 40 letture; `400 ai-session-activity`, `400 ai-not-configured`, `400 ai-endpoint-denied`, `404`, `422 ai-invalid-session`, `429`, `502`; registro `ai.session-reading` con soli conteggi; nessun salvataggio, piano e carichi intatti. `extras.js` aggiunge `activitySessionBox` nel dettaglio attività (sotto analisi e picchi, atleta e staff): «Fai leggere la seduta all’assistente», lettura, tre domande con campi del check-in e «Porta le risposte nel check-in»; solo dopo la conferma (`confirmDialog`) `view.checkinPrefill` compila il check-in di oggi, che si invia sempre a mano; lo staff le vede in sola lettura. Prova nuova `test/ai-session-reading.test.js` (logica pura, rotta, server vero con fornitore finto, stato intatto, check-in solo dopo conferma, interfaccia statica); `audit/MATRIX.md`, `README.md` e `Docs/ADMIN.md` aggiornati. Versione 5.180.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcp8lmuq1p3s73e2vkf0` sul commit `192f398`, `/healthz` → `{"ok":true,"version":"5.180.0","ready":true}`, `/api/ping` → 5.180.0, `/opsz` → `ok` true con `memory` RSS 96.4 MB e heap 14.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker, suite Node e preview verdi.

**Ripresa dal telefono (27/12/2026, 5.179.0)**: correggi picchi di FC e GPS con annulla. Nuovo `activity-fixes.js` (`detect`, `excludeSpikes`, `undoFix`, costanti `HR_MAX`, `HR_SPIKE_MIN`, `HR_SPIKE_DELTA`, `GPS_DROP_KM`, `GPS_MAX_KMH`): funzioni pure che non modificano l’attività di partenza e segnalano FC oltre 230 bpm o picco isolato di almeno 40 bpm sopra entrambi i vicini (con FC ≥ 160), salto di distanza oltre la velocità plausibile dello sport (50 km/h corsa, 120 ciclismo, 160 altro), distanza tornata indietro oltre 20 m e velocità GPS fuori scala o negativa. L’esclusione azzera la FC o la velocità sospetta, riallinea il punto GPS fuori traccia interpolandolo fra i vicini (o toglie l’eccesso dal punto in poi) e registra in `activity.sampleFix` prima/dopo e le celle cambiate; l’annulla ripristina i valori originali identici. `integrations.mergeActivities` conserva correzione e traccia corretta alla sincronizzazione. `server.js` aggiunge `POST /api/activities/fix` (`exclude` o `undo`: atleta sulle proprie attività, coach o amministratore con `activities:review` su quelle dell’atleta, nutrizionista e nutricoach `403`; `400`, `404`, `409`, `503` con ripristino, registro `activity.fix`); `extras.js` aggiunge `activityFixesBox` sotto l’analisi (elenco dei picchi con «Escludi dai calcoli», correzione con «Prima … · dopo …» e «Annulla correzione»); `app.js` aggiunge `FC.acceptActivity` per aggiornare copia locale e base del differenziale. `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prove nuove `test/activity-fixes.test.js` (logica pura, casi limite, sincronizzazione, interfaccia e rotta) e `test/activity-fixes-http.test.js` (server vero: ruoli, proprietà, errori, prima/dopo, persistenza, annulla identico). Versione 5.179.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; `README.md`, `Docs/ADMIN.md` e `audit/MATRIX.md` aggiornati. Build Docker, suite Node e preview verdi. **Verificata live**: deploy `dep-dcp4ut0m7kps73a7dbng` sul commit `f7a758e`, `/healthz` → `{"ok":true,"version":"5.179.0","ready":true}`, `/api/ping` → 5.179.0, `/opsz` → `ok` true con `memory` RSS 102.7 MB e heap 13.4 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo non ancora fatto all’avvio); preview pubblicata.

**Ripresa dal telefono (27/12/2026, 5.178.0)**: migliori sforzi per durata e distanza. Nuovo `best-efforts.js` (`compute`, `bestEffortsHtml`, `formatSeconds`, `formatDistanceKm`): funzioni pure in sola lettura che raggruppano le attività con traccia per sport e ricavano i record a tempo (5 s, 15 s, 30 s, 1, 2, 5, 10, 20, 30 e 60 minuti: potenza media per il ciclismo, distanza percorsa per la corsa, con l’altro dato come ripiego) e sulla distanza (400 m, 1, 5, 10, 21,1 e 42,2 km: tempo più rapido, con la potenza media se presente), solo quando la traccia copre la durata o la distanza e senza attraversare pause oltre cinque minuti; i record portano data e attività e a parità di valore resta l’attività più recente. `extras.js` aggiunge `bestEffortsCard(a)` nelle schede Allenamenti di atleta e coach e il gestore `data-x-best-open`: «Apri attività» sceglie l’attività nell’analisi e vi porta il fuoco. `index.html`, `sw.js`, `server.js`, `Dockerfile` e `package.json` caricano e servono il modulo. Prova nuova `test/best-efforts.test.js` (logica pura, casi limite, HTML sicuro e comando verso l’attività originale). Versione 5.178.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; `README.md` e `Docs/ADMIN.md` aggiornati. **Verificata live**: deploy `dep-dcp3etu1egvs73ca4mqg` sul commit `5e13707`, `/healthz` → `{"ok":true,"version":"5.178.0","ready":true}`, `/api/ping` → 5.178.0, `/opsz` → `ok` true con `memory` RSS 79.9 MB e heap 14 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview pubblicata e verificata in browser con attività di esempio (record per sport, «Apri attività» seleziona l’attività nell’analisi e porta il fuoco).

**Ripresa dal telefono (27/12/2026, 5.177.0)**: UI e menu sistemati per telefono e desktop. `app.css` aggiunge in fondo il blocco `Correzione UI 5.177.0`: testata dell’atleta scura e statica (vince sul selettore precedente), barra delle schede a pillole che va a capo su desktop e barra inferiore a cinque colonne uguali (sei nel mese della gara) su telefono con il pannello «Altro» in griglia sopra la barra, barra laterale dello staff più compatta con scorrimento visibile e piede a tre colonne, riga «Mostra altri» per la libreria alimenti e campi da 44 px sul telefono. `extras.js` toglie lo stile in linea dal marchio della testata. `app.js`: `navSections` divide le sezioni in Priorità, Libreria, Coordinamento e Sistema; `renderNav` accende «Altro» quando la vista non è tra le quattro in barra; `render()` e il menu Altro nascondono Backup a chi non ha `backup:export`; la finestra Archivio mostra le istruzioni Supabase solo all’amministratore e ha sempre Chiudi; la libreria alimenti disegna 40 voci alla volta con `UI.foodLimit` e `data-food-more`; `rolePreviewData` risponde a `/api/comms`, `/api/analytics`, `/api/backup-status` e `/api/health/summary`. Prova nuova `test/ui-navigazione.test.js` (statistica). Versione 5.177.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcp28tlckfvc73an1dbg` sul commit `10375b8`, `/healthz` → `{"ok":true,"version":"5.177.0","ready":true}`, `/api/ping` → 5.177.0, `/opsz` → `ok` true con `memory` RSS 96.6 MB e heap 13.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

**Ripresa dal telefono (27/12/2026, 5.176.0)**: analisi dell’attività importata — nuovo `activity-analysis.js` (`compressSamples`, `analyze(activity, { zones })`, `analysisHtml`): legge un’attività senza modificarla e mostra giri (quelli del file FIT/TCX o, se mancano, uno per chilometro dalla distanza della traccia), intervalli ripetuti (dai giri o dalla traccia sopra la soglia della zona Soglia del test, 90% della FTP o 94% della FC di soglia, con recupero), tempo in zone (potenza con la FTP o FC con la FC di soglia), salite dalla quota altimetrica (almeno 30 m in un minuto) e decoupling aerobico fra prima e seconda metà (potenza/FC o velocità/FC, almeno 20 minuti); quando i dati non bastano `missing` dice cosa manca e i valori restano vuoti, nessun valore inventato. `integrations.js` (`parseFitSummary`, `parseTcx`) conserva giri e una traccia compatta (al massimo 300 punti) dai file FIT (messaggi 19 e 20) e TCX (giri e trackpoint; durata e distanza sommano i giri); CSV e sorgenti di solo riepilogo restano senza traccia. `extras.js` aggiunge il riquadro «Analisi dell’attività» (`activityAnalysisCard`, scelta dell’attività, sola lettura) nella scheda Allenamenti dell’atleta e del coach, con le zone dai test dell’atleta (`physio.trainingZones`); `index.html`, `sw.js`, `server.js`, `Dockerfile` e `app.css` caricano, servono e disegnano il nuovo modulo. Prova nuova `test/activity-analysis.test.js`; `test/integrations.test.js` esteso (TCX e FIT con giri e traccia); `test/schede-atleta.test.js` esteso. Versione 5.176.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcooauk9v7es73dpiufg` sul commit `e0f317f`, `/healthz` → `{"ok":true,"version":"5.176.0","ready":true}`, `/api/ping` → 5.176.0, `/opsz` → `ok` true con `memory` RSS 100.3 MB e heap 14.8 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

**Ripresa dal telefono (27/12/2026, 5.175.0)**: confronto pianificato e svolto — `calendar.js` aggiunge `trainingComparison(events, from, to, { athleteId, today })` e `comparisonHtml(cmp)`: per le sedute di allenamento del periodo calcolano sedute e carico stimato (minuti × intensità, gli stessi pesi della fatica) pianificati, dovuti finora, segnati come fatti, saltati, ancora da segnare e in programma dopo oggi, con lo scostamento rispetto alle sedute attese e l’elenco delle sedute da segnare o saltate; non modificano niente. `extras-calendar.js` aggiunge il riquadro «Pianificato e svolto» (`compareRange` per giorno/settimana/mese, `balanceCard`) con i numeri, lo scostamento in evidenza (`.notice notice-bad` o `notice-ok`) e le sedute da segnare; `extras.js` lo mostra nella scheda «Settimana» dell’atleta in sola lettura per la settimana scelta (con le sole sedute dell’atleta, lette da `FC.getState().calendar.events`); `comms.js` riceve `calendar.js` nel wrapper UMD e il riepilogo settimanale del coach aggiunge «Pianificato e svolto» e «Scostamento» (anche «in linea»), senza cambiare l’esito «in ordine». Prova nuova `test/training-compare.test.js`; `test/settimana.test.js` esteso con il confronto in sola lettura. Versione 5.175.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dconpfh5efls73f5862g` sul commit `202d44b`, `/healthz` → `{"ok":true,"version":"5.175.0","ready":true}`, `/api/ping` → 5.175.0, `/opsz` → `ok` true con `memory` RSS 96.8 MB e heap 12.8 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

**Ripresa dal telefono (27/12/2026, 5.174.0)**: priorità delle gare — `calendar.js` aggiunge `RACE_PRIORITIES`, `racePriority`, `racePriorityLabel` e `racePriorityText`; l’evento di tipo gara accetta e conserva `priority` (A obiettivo, B allenamento, C partecipazione; senza scelta B; per gli altri eventi vuota) e l’occorrenza la porta con sé. `product.js` fa lo stesso per il piano gara (`cleanRace` salva `priority`, `raceText` la scrive, `raceVersionDiffs` la mostra come campo «Priorità» normalizzando le versioni vecchie a B); `routes/assistant.js` conserva la priorità quando l’assistente modifica un piano gara approvato. `extras-calendar.js`: scelta della priorità nell’evento (`calPriority`), celle del mese, elenco, legenda e totale con le gare A in evidenza (★) e quelle di contorno contate a parte, prossimi impegni dell’atleta con la priorità in sola lettura. `extras-product.js`: scelta nella scheda gara (`racePriority`), contrassegno «Priorità A · obiettivo» in evidenza (`priorityChip`), elenco dei piani, selettore e banner con la priorità. `calendar.coachDigest` segna le gare A con ★, scrive la priorità di ogni gara e aggiunge «Gare di oggi: N gare priorità A (obiettivo) · M di contorno (B o C)»; `comms.weeklyDigest` aggiunge «Gare priorità A in arrivo nei prossimi 30 giorni» e «Gare di contorno (priorità B o C) in arrivo» senza cambiare l’esito «in ordine»; nessun piano viene modificato. Prova nuova `test/race-priorities.test.js`. Versione 5.174.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcon07c9v7es73dnq750` sul commit `b6c8860`, `/healthz` → `{"ok":true,"version":"5.174.0","ready":true}`, `/api/ping` → 5.174.0, `/opsz` → `ok` true con `memory` RSS 98.8 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

**Ripresa dal telefono (27/12/2026, 5.173.0)**: giornate speciali nel calendario dello staff — `calendar.js` aggiunge `SPECIAL_TYPES` (malattia, infortunio, ferie, viaggio, riposo, nota), `SPECIAL_ACTIONS` (sposta o sospendi), `cleanSpecialDay`, `specialDaysFor`/`specialDaysOn`/`specialDayCovers`, `specialDaySessions`, `applySpecialDay` e `undoSpecialDay`, e gli eventi accettano `movedDates` (la seduta spostata compare nella data nuova con `movedFrom` e non in quella d’origine; `occurrencesIn` e `hasOccurrence` la leggono; promemoria e «Fatta» seguono la data nuova). Le sedute di allenamento coperte e ancora da fare si spostano della durata del periodo o si sospendono come saltate (`skippedDates`), senza toccare gare, sedute già fatte o saltate né atleti fuori; prima e dopo per ogni seduta toccata permettono di annullare. `routes/planning.js` aggiunge `POST /api/calendar/special-days` e `POST /api/calendar/special-days/undo` (solo staff che scrive gli allenamenti: `403` all’atleta, `403 training-role-required` al nutrizionista con la separazione dei compiti; `400` per tipo/date/azione sbagliati; `503` con ripristino se il salvataggio non riesce; `409 calendar-special-changed` se il calendario è cambiato dopo; registro `calendar.special-day` e `.undo`), `GET /api/calendar` porta `specialDays` e `specialTypes`, `done` e `skip` usano `hasOccurrence`. `server.js` porta le giornate in sola lettura nello stato dell’atleta (senza `changes` né `athleteIds`) e porta `calendar.events` e `specialDays` nello stato dello staff (F-078: prima mancavano e la scheda Calendario dello staff restava vuota). `extras-calendar.js` ha il riquadro «Giornate speciali» con elenco e «Annulla» e la scheda in sola lettura dell’atleta; `app.js` adotta calendario e giornate nel polling; `migrations.js` inizializza `specialDays`. Prova nuova `test/calendar-special.test.js` (pure, rotte, conflitti AI e prova HTTP con server vero). Versione 5.173.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcomfm142hec73di6avg` sul commit `de6250b`, `/healthz` → `{"ok":true,"version":"5.173.0","ready":true}`, `/api/ping` → 5.173.0, `/opsz` → `ok` true con `memory` RSS 98.2 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi; preview privata pubblicata.

**Ripresa dal telefono (27/12/2026, 5.172.0)**: conflitti nelle proposte AI — `ai.js` aggiunge `proposalConflicts(proposal, state, athlete, { today })` e `CONFLICT_LIMIT`: cerca e spiega i conflitti con memoria del coach (alimenti da evitare, preferenze, vincoli, decisioni e infortuni), allergeni dichiarati, gara con piano approvato (seduta nello stesso giorno; per la nutrizione carico diverso da «gara» nel giorno gara), malattia o infortunio (infortuni attivi e periodi segnati) e giornate speciali (`athlete.specialDays`, `state.specialDays` o eventi del calendario), dicendo cosa cambia; `publicRow` porta `conflicts`; `routes/ai.js` salva i conflitti alla generazione e li ricalcola all'approvazione: senza `confirm: true` in conflitto risponde `409 ai-conflicts-confirm` con i conflitti senza applicare niente, con conferma applica e li restituisce; `extras-ai.js` mostra i conflitti nel riquadro e dopo l'approvazione, chiede «Approva comunque»; `app.js` porta `conflicts` nell'errore dell'API. Prova nuova `test/ai-conflicts.test.js`. Versione 5.172.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcokuodckfvc73a6tf8g` sul commit `86024a5`, `/healthz` → `{"ok":true,"version":"5.172.0","ready":true}`, `/api/ping` → 5.172.0, `/opsz` → `ok` true con `memory` RSS 97.5 MB e heap 13 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo non ancora fatto all’avvio); build Docker e suite Node verdi.

**Ripresa dal telefono (27/12/2026, 5.171.0)**: memoria del coach per atleta — `coaching.js` aggiunge `MEMORY_FIELDS` (preferenze, vincoli, alimenti da evitare, infortuni, decisioni passate), `MEMORY_MAX = 1000`, `cleanCoachMemory`, `memoryOf` e `memoryLines`; `routes/coaching.js` aggiunge `POST` e `DELETE /api/coaching/coach-memory` (solo staff, `403 coach-memory-staff-only` all'atleta, testi troppo lunghi rifiutati, memoria in `athlete.coachMemory` con `updatedAt` e `updatedBy`, restituita in `publicSummary`, registro `coaching.coach-memory` / `.delete`); `server.js` conserva `coachMemory` nei salvataggi dello stato (`preserveAthlete`) e lo toglie agli atleti nuovi; `ai.js` mette la memoria nel contesto e nei messaggi delle proposte AI (`buildContext`, `buildMessages`) e in nient'altro; `extras-ai.js` aggiunge `memoryCard` nella scheda dell'atleta accanto all'assistente (cinque campi modificabili, «Salva memoria» e «Cancella memoria»); `app.js` la mostra nella scheda Piano e conserva `coachMemory` nei risultati. Prova nuova `test/coach-memory.test.js`; `test/week-note.test.js` aggiornato. Versione 5.171.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcoin795efls73etsa3g` sul commit `ccdbe07`, `/healthz` → `{"ok":true,"version":"5.171.0","ready":true}`, `/api/ping` → 5.171.0, `/opsz` → `ok` true con `memory` RSS 100.8 MB e heap 13.4 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (27/12/2026, 5.170.0)**: pasti da foto, etichetta o voce con revisione — `ai.js` aggiunge `buildMealContext`, `buildMealMessages` (testo e immagine in `image_url`), `parseMealEstimate` (voci con alimento, grammi, macro, base per 100 g e confidenza; valori assenti o fuori scala scartati e contati, nessun valore inventato), `MEAL_PROMPT_VERSION`, `MEAL_MAX_ITEMS`, `MEAL_MAX_GRAMS` e `MEAL_MAX_IMAGE_CHARS`; `routes/ai.js` aggiunge `POST /api/ai/meal` (solo atleta, chiave personale, tetto orario proprio, immagine validata e non conservata, nessun salvataggio, registro `ai.meal` senza testo né foto); `server.js` in `POST /api/food-log` salva `estimated: true` e `confidence` sulla voce esterna confermata (mai su un alimento di libreria); `extras-ai.js` aggiunge `mealCard` nel Diario (foto ridotta nel browser, descrizione scritta o dettata con `SpeechRecognition`, voci proposte modificabili in alimento, grammi e macro con ricalcolo dai grammi, confidenza, togli/annulla/conferma); `extras.js` mostra «stimata, non automatica» sulla voce salvata; `app.css` aggiunge `.ai-meal-row` e `.ai-meal-photo`. Prova nuova `test/meal-estimate.test.js`. Versione 5.170.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcoh15k9v7es73dfbih0` sul commit `f819394`, `/healthz` → `{"ok":true,"version":"5.170.0","ready":true}`, `/api/ping` → 5.170.0, `/opsz` → `ok` true con `memory` RSS 96.7 MB e heap 13.2 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (27/12/2026, 5.169.0)**: prontezza sulla baseline personale — `health.js` aggiunge `readiness(metrics, checkins, { today })` (logica pura condivisa fra server e browser): confronta HRV, FC a riposo, sonno e check-in di oggi o ieri con la media degli ultimi 30 giorni (`READINESS_WINDOW = 30`, almeno 3 giorni per la media), calcola un indice 0–100 con la fascia rispetto alla propria media e, per ogni componente, valore, data, media, giorni e differenza percentuale; i dati mancanti o lo storico insufficiente restano dichiarati con il motivo, nessun valore viene inventato e nulla viene scritto. `extras-clinic.js` aggiunge `readinessCard` nella Panoramica della scheda Salute (la stessa vista serve atleta e staff, così il coach la legge accanto agli altri dati); `extras.js` aggiunge `readinessTile` nella scheda Oggi con indice, componenti e dati mancanti; la nota dice che non è una diagnosi e non modifica piano né diario. Prova nuova `test/readiness.test.js`; `test/oggi-tab.test.js` aggiornato. Versione 5.169.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcofecuq1p3s73d0tccg` sul commit `cc2e088`, `/healthz` → `{"ok":true,"version":"5.169.0","ready":true}`, `/api/ping` → 5.169.0, `/opsz` → `ok` true con `memory` RSS 101.5 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (27/12/2026, 5.168.0)**: dati Garmin di recupero — `oauth.js` aggiunge `garminHealthRequest` e `normalizeGarminHealth` (Body Battery, stress, idratazione e SpO2 per data, ciclo mestruale con calendario a 90 giorni e giorno corrente; valori assenti vuoti, 204/404 come giorni senza dati, ciclo non disponibile ignorato); `routes/connections.js` nella sincronizzazione Garmin scarica anche questi dati, li fonde in `athlete.metrics` con fonte `Garmin` e `syncedAt` senza sovrascrivere i valori manuali, salva il ciclo mestruale in `athlete.menstrualCycle` con fonte e data quando presente e lascia la revoca della chiave; `health.js` aggiunge `bodyBattery`, `stress` e `hydration`; `routes/health.js` espone `sources.garmin` e `menstrualCycle`; `extras-clinic.js` mostra lo stato Garmin, il ciclo mestruale con fonte e data e accetta i nuovi valori a mano; `extras-connections.js` aggiorna il riquadro Garmin. Prova nuova `test/garmin-health.test.js`; `test/sync.test.js` aggiornato. Versione 5.168.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcoegvh42hec73d7mdg0` sul commit `81e2640`, `/healthz` → `{"ok":true,"version":"5.168.0","ready":true}`, `/api/ping` → 5.168.0, `/opsz` → `ok` true con `memory` RSS 101.1 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (27/12/2026, 5.167.0)**: Open Health Sync — nuovo `openhealthsync.js` (validazione di indirizzo, chiave API `ohs_sk_…`, utente e segreto `whsec_…`; indirizzi `/v1/users`, `/daily`, `/sleep`, `/workouts`, `/samples`, `/consents`, `/v1/webhooks`; verifica Standard Webhooks con HMAC-SHA256, finestra di 5 minuti e più firme in rotazione; normalizzazione di sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti con data locale nel fuso dell’utente e filtro del consenso per sorgente e categoria). `oauth.js` aggiunge il provider `openhealthsync`; `routes/connections.js` collega l’istanza con consenso ai dati di salute, risolve l’utente da `external_ref` o id, salva chiave e segreto del webhook cifrati, sincronizza ogni mezz’ora e su richiesta rispettando il consenso per sorgente di OHS, importa in `athlete.metrics` con fonte `Open Health Sync` e `syncedAt` senza sovrascrivere i valori manuali e salva gli allenamenti con `source: 'openhealthsync'`; se OHS non risponde lo dice e ritenta senza duplicati; `POST /api/connections/openhealthsync/webhook` salva il segreto o registra il webhook su OHS, `/api/connections/openhealthsync/hook` pubblico verifica la firma, deduplica su `webhook-id` e avvia la sincronizzazione; `health.js` aggiunge `bodyFat`, `leanMass` e `glucose`; `routes/health.js` espone `sources.openhealthsync`; `extras-connections.js` ha il riquadro Open Health Sync; `extras-clinic.js` mostra la fonte e accetta i nuovi valori a mano. Prova nuova `test/openhealthsync.test.js`; `test/oauth.test.js` aggiornato. Versione 5.167.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcodddgm7kps739a08jg` sul commit `7190134`, `/healthz` → `{"ok":true,"version":"5.167.0","ready":true}`, `/api/ping` → 5.167.0, `/opsz` → `ok` true con `memory` RSS 101.3 MB e heap 12.6 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.166.0)**: WHOOP — `oauth.js` aggiunge il provider `whoop` (OAuth 2.0, scope `read:recovery read:cycles read:sleep read:workout read:profile offline`, rinnovo con `offline`, revoca `DELETE /user/access`, `whoopProfileRequest`, `whoopCollectionRequest`, `normalizeWhoopData`, normalizzazione allenamenti); `routes/connections.js` richiede il consenso ai dati di salute (senza, `409 health-consent`), legge profilo, recupero, sonno, cicli e allenamenti con paginazione, importa recupero, HRV, FC a riposo, sonno e strain in `athlete.metrics` con fonte `WHOOP`, `syncedAt` e senza sovrascrivere i valori manuali, salva gli allenamenti con `source: 'whoop'` e gestisce errori, `needsReauth` e scollegamento; `health.js` aggiunge `sleep`, `recovery` e `strain` e `importRows` accetta `syncedAt`; `routes/health.js` espone `sources.whoop`; `extras-connections.js` ha il riquadro WHOOP con consenso salute, ultima sincronizzazione, errori, riautorizzazione e scollegamento; `extras-clinic.js` mostra fonte e data di sincronizzazione e accetta i valori manuali; `extras-radar.js` usa il sonno dalle misure; `PRIVACY.md`, `Docs/ADMIN.md`, `README.md` e `.env.example` aggiornati. Prova nuova `test/whoop.test.js`; `test/oauth.test.js` aggiornato. Versione 5.166.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dco5kp29lscs73chnnj0` sul commit `3603b80`, `/healthz` → `{"ok":true,"version":"5.166.0","ready":true}`, `/api/ping` → 5.166.0, `/opsz` → `ok` true con `memory` RSS 100 MB e heap 12.9 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.165.0)**: ricerca alimenti senza allergeni e confronto prodotti — `product.js` aggiunge `FOOD_ALLERGENS`, `foodHasAllergen`, `filterFoodResults`, `foodComparisonRows` e `foodComparisonHtml` (esclusione di allergeni/tracce e limiti per kcal, proteine, carboidrati e grassi per 100 g; confronto affiancato di calorie, macro, allergeni, tracce, Nutri-Score, NOVA e Green-Score con valori mancanti vuoti/— e nessun valore inventato); `extras.js` mostra i filtri nella ricerca del diario con gli allergeni dichiarati dell'atleta già proposti, «Azzera filtri», aggiornamento dei risultati senza nuove chiamate e confronto dei risultati selezionati; `app.js` applica gli stessi filtri alla ricerca Open Food Facts e alla libreria locale e apre il confronto dei prodotti selezionati; `app.css` aggiunge `food-filters`, `food-check`, `food-range` e `food-compare-*` con i soli token e comandi da 44 px. Ricerca e confronto non modificano l'archivio. Prova nuova `test/food-filter-compare.test.js`; `README.md` aggiornato. Versione 5.165.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnsbjh5efls73e3p6m0` sul commit `69f4726`, `/healthz` → `{"ok":true,"version":"5.165.0","ready":true}`, `/api/ping` → 5.165.0, `/opsz` → `ok` true con `memory` RSS 101 MB e heap 13.3 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi (snapshot informativo falso: nessuna copia recente nell’archivio); build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.164.0)**: barcode Open Food Facts arricchito — `integrations.js` (`offExtras`, `searchOpenFoodFactsByBarcode`, `offProductToFood`, `searchOpenFoodFacts`) restituisce anche tracce, additivi, elenco ingredienti, Nutri-Score, NOVA e Green-Score quando presenti (valori mancanti vuoti, `nova` `null` se manca, nessun valore inventato), con `sourceUrl` e `barcode`; `extras.js` (`barcodeProductFacts`) mostra nel risultato del barcode del diario i dati presenti, la fonte e il link al prodotto, e il salvataggio nel diario resta solo dopo la conferma con «Aggiungi al diario»; `app.js` (`foodFactsHtml`) mostra gli stessi dati nella ricerca della libreria e nella scheda alimento, `importFoodFromRemote` li conserva e `scanBarcode` salva in libreria fonte e link. Prova nuova `test/barcode-arricchito.test.js`; `README.md` aggiornato. Versione 5.164.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnqvmtckfvc7397m950` sul commit `c68fac5`, `/healthz` → `{"ok":true,"version":"5.164.0","ready":true}`, `/api/ping` → 5.164.0, `/opsz` → `ok` true con `memory` RSS 101.8 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.163.0)**: filtri nel Registro — in Amministrazione → Registro compaiono due tendine, per azione e per utente (le azioni e gli utenti presenti nelle voci caricate, con il nome dell'atleta al posto dell'identificativo e «Senza utente» per le operazioni senza utente), e il comando «Azzera filtri» (`app.js`: `adminAudit`, `auditMatches`, `auditValues`, stato in memoria `UI.adminAuditAction` e `UI.adminAuditUser`, comando `data-act="adminAuditReset"`); i filtri restringono solo le righe mostrate, si combinano, vivono solo a schermo (nessun salvataggio, nessuna chiamata al server) e senza risultati compare «Nessuna operazione con questi filtri», mentre senza filtri resta «Ancora nessuna operazione registrata.»; `app.css` aggiunge `admin-audit-filters` per la barra (soli token, comandi da 44 px). Prova nuova `test/registro-filtri.test.js`; `Docs/ADMIN.md` e `README.md` aggiornati. Versione 5.163.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnqiok9v7es73clml3g` sul commit `19e60fa`, `/healthz` → `{"ok":true,"version":"5.163.0","ready":true}`, `/api/ping` → 5.163.0, `/opsz` → `ok` true con `memory` RSS 100.9 MB e heap 12.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.162.0)**: nota settimanale del coach — `coaching.js` aggiunge `weekStart(date)` e `cleanWeekNote(body, today)` (settimana normalizzata al lunedì, testo ripulito, massimo 500 caratteri, nota vuota = tolta); `routes/coaching.js` aggiunge `POST /api/coaching/week-note` (solo coach, nutricoach o amministratore, `403` agli altri e all'atleta; la nota è salvata sull'atleta in `weeklyCoachNotes` come `{ week, text, by, at }`, una per settimana, restituita in `publicSummary` e visibile solo all'atleta a cui è rivolta e al suo staff; non tocca piano, diario o check-in); `server.js` la preserva in `preserveAthlete` e la inizializza in `sanitizeNewAthlete`, `app.js` la copia negli aggiornamenti locali (`acceptCoaching`, `adoptServerData`, polling atleta, `normalize`). Lato interfaccia `extras.js` mostra nella schermata Settimana la scheda «Nota settimanale del coach» in sola lettura per la settimana scelta (o «Nessuna nota del coach per questa settimana.»), `extras-coaching.js` aggiunge il riquadro «Nota settimanale del coach» nella scheda dell'atleta con frecce precedente/successiva, campo `#coachingWeekNote` da 500 caratteri e salvataggio (lo staff non coach legge senza campo); `app.css` aggiunge `week-coach-note-card` e `week-coach-note-text`. Prove: nuova `test/week-note.test.js`, aggiornati `test/coaching.test.js`, `test/coaching-http.test.js` e `test/settimana.test.js`; `README.md` aggiornato. Versione 5.162.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnp7sdckfvc7395qsq0` sul commit `0d71e91`, `/healthz` → `{"ok":true,"version":"5.162.0","ready":true}`, `/api/ping` → 5.162.0, `/opsz` → `ok` true con `memory` RSS 99.4 MB e heap 13.5 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.161.0)**: esporta la settimana in CSV — nella schermata Settimana compare il pulsante «Esporta settimana CSV» (`extras.js`: `weekCsv(a, monday)`, `exportWeekCsv`, comando `data-x-week-export`): scarica `fuel-coach-settimana-<lunedì>_<domenica>.csv` con intestazione `data,pasti_registrati,peso,sonno,aderenza,idratazione` e una riga per ciascuno dei sette giorni della settimana scelta (pasti registrati, peso, sonno, aderenza dai check-in dell’atleta, idratazione del giorno), con i valori mancanti vuoti. Legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server; senza dati scarica comunque il file con l’intestazione e lo dice. `app.css` aggiunge `week-export-btn` da 44 px. Prova aggiornata `test/settimana.test.js`; `README.md` aggiornato. Versione 5.161.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnomumq1p3s73c6k4dg` sul commit `bc9a014`, `/healthz` → `{"ok":true,"version":"5.161.0","ready":true}`, `/api/ping` → 5.161.0, `/opsz` → `ok` true con `memory` RSS 102.2 MB e heap 14.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.160.0)**: confronto con la settimana prima nella schermata Settimana — `extras.js` aggiunge `weekStats(a, monday)` e `weekDelta(current, previous, format)`, `view.weekCompareOn` e il comando «Confronta con la settimana prima» (`data-x-week-compare`, `aria-pressed`): accanto a peso medio, sonno medio, aderenza al piano, pasti registrati e idratazione media compaiono le differenze rispetto ai sette giorni prima e la nota quando in una delle due settimane mancano dati; il comando premuto di nuovo toglie il confronto. Sola lettura, legge solo l’archivio dell’atleta collegato e non chiama il server; `app.css` aggiunge le regole `week-compare*`, `week-delta*` e `week-hydration-values` con i soli token e il comando da 44 px. Prova aggiornata `test/settimana.test.js`; `README.md` aggiornato. Versione 5.160.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcno9i5ckfvc7394qrdg` sul commit `6c73bb3`, `/healthz` → `{"ok":true,"version":"5.160.0","ready":true}`, `/api/ping` → 5.160.0, `/opsz` → `ok` true con `memory` RSS 98.7 MB e heap 14 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (26/12/2026, 5.159.0)**: il riepilogo del Sistema in testo — la scheda Sistema del pannello (`extras-admin.js`: `summaryCard()`, `summaryText(system, quotas, now)`, comando `data-admin-system="summary-download"`) ha il pulsante «Scarica riepilogo»: compone al clic `fuel-coach-riepilogo-sistema.txt` con versione, data, righe dello stato (etichetta, esito, valore, soglia), quote (usato, tetto, percentuale, esito) e contatto di sicurezza (stato, origine, recapito), senza dati personali né segreti, senza chiamare il server e senza modificare l’archivio; se il pannello non ha ancora letto lo stato lo dice («Stato del sistema non ancora letto: riprova tra poco»). Prova nuova `test/system-summary.test.js`; `Docs/ADMIN.md` e `README.md` aggiornati. Versione 5.159.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnnlnmq1p3s73c5hnh0` sul commit `10f06ad`, `/healthz` → `{"ok":true,"version":"5.159.0","ready":true}`, `/api/ping` → 5.159.0, `/opsz` → `ok` true con `memory` RSS 97.7 MB e heap 12.3 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (25/12/2026, 5.158.0)**: la settimana dell’atleta in sola lettura — `extras.js` aggiunge la scheda «Settimana» alla barra dell’atleta (`X.athleteTabs`) e `tabSettimana(a)` con `view.weekOffset` e il comando `data-x-week`: testata con la settimana scelta dal lunedì alla domenica e frecce precedente/successiva, tre riquadri (peso medio, sonno medio, aderenza al piano dai check-in dell’atleta con alta 3, media 2, bassa 1 su 3), grafico a barre dei pasti registrati giorno per giorno, attività sincronizzate della settimana (`activityRows`) e in fondo l’idratazione media giornaliera sui sette giorni; legge solo l’archivio dell’atleta collegato, non lo modifica e non chiama il server, con stati vuoti «nessun dato» e nessuno scorrimento orizzontale da 320 px. `app.css` aggiunge le regole `week-*` nel blocco delle schede dell’atleta (comandi da 44 px, soli token del tema Pedale). Prova nuova `test/settimana.test.js`; `README.md` aggiornato. Versione 5.158.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnj3861egvs73ahji70` sul commit `20c7405`, `/healthz` → `{"ok":true,"version":"5.158.0","ready":true}`, `/api/ping` → 5.158.0, `/opsz` → `ok` true con `memory` RSS 100.6 MB e heap 13.7 MB sotto la soglia di 256 MB, cron, backup, backupRecent e snapshot verdi; build Docker e suite Node verdi.

**Ripresa dal telefono (25/12/2026, 5.157.0)**: l’elenco Atleti si esporta in CSV — `access.js` aggiunge `ROSTER_CSV_HEADERS` e `athletesCsv(state, { today })`, puro: una riga per atleta con utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni (alta 3, media 2, bassa 1 sui check-in dell’atleta; le voci del coach e le attività sincronizzate non contano come check-in), niente note né dati di salute, celle quotate con formule protette, nessuna modifica all’archivio. `server.js` aggiunge `GET /api/athletes-export`: solo coach e amministrazione (`403` agli altri ruoli, `401` senza sessione), `404` «nessun atleta: niente da esportare» senza atleti, altrimenti `fuel-coach-atleti.csv` con `Content-Type: text/csv` e voce nel registro. `app.js` mostra «Esporta CSV» nell’elenco Atleti per coach e amministrazione (`data-act="exportAthletes"`, `exportAthletesCsv()`), scarica il file e senza atleti dice «Non c’è niente da esportare: nessun atleta.»; nessuna funzione tolta, dati e permessi invariati. Prova nuova `test/athletes-export.test.js` (CSV puro, pulsante, rotta HTTP con ruoli e archivio invariato); `audit/MATRIX.md` e `README.md` aggiornati. Versione 5.157.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcnapmgm7kps73833g00` sul commit `a235ff4`, `/healthz` → `{"ok":true,"version":"5.157.0","ready":true}`, `/api/ping` → 5.157.0, `/opsz` → `ok` true con `memory` RSS 102.5 MB e heap 12.5 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 4m 22s, job 160219213076, Chromium e WebKit).

**Ripresa dal telefono (25/12/2026, 5.156.0)**: il riepilogo settimanale al coach e il banco di lavoro sul telefono — `comms.js` `weeklyDigest(state, { today })` guarda la settimana appena conclusa (i sette giorni fino a ieri): oltre a chi non ha dati e a chi ha solo il check-in, elenca atleti senza check-in da sette giorni, aderenza media al piano dai check-in con aderenza (`high` 3, `medium` 2, `low` 1 su 3 → percentuale), richieste del piano ancora aperte e visite in scadenza nei prossimi trenta giorni; senza niente da segnalare dice «La settimana è in ordine». `server.js` `runCoachWeekly` manda al coach la notifica `digest-weekly` (lunedì all’ora scelta, `profile.weeklyDigest.lastDate` una volta al giorno; `pushNotificationTo` manda anche il Web Push se attivo; i canali esterni restano quelli accesi) con `meta` della finestra e l’esito `ok`; `app.js` `applyPushTarget` apre il banco di lavoro del coach (`UI.view = 'atleti'`) da `?push=digest-weekly`. Corretto anche il layout del telefono per lo staff: il blocco del tema Pedale in `app.css` riportava `.app` a `var(--shell) minmax(0,1fr)` dopo il `@media (max-width:920px)` che lo voleva a una colonna, e con la barra laterale nascosta il contenuto dello staff restava dentro 252 px: ora nel `@media (max-width:920px)` del tema `.app` torna a `minmax(0,1fr)` e `.main` non ha più `max-width` da scrivania. Prove: `test/digest.test.js` aggiornato (finestra, aderenza, visite, settimana in ordine, notifica, Web Push, tocco che apre `atleti`) e `test/pedale-style.test.js` (regola telefono); preview verificata a 430 px con ruolo staff: griglia e `.main` larghi quanto lo schermo, nessuno scorrimento orizzontale. Versione 5.156.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; `README.md` e `Docs/GUIDA-COACH.md` allineati. **Verificata live**: deploy `dep-dcn7m5942hec73bsaj70` sul commit `65490ee`, `/healthz` → `{"ok":true,"version":"5.156.0","ready":true}`, `/api/ping` → 5.156.0, `/opsz` → `ok` true con `memory` RSS 100.5 MB e heap 12.4 MB sotto la soglia di 256 MB, cron, backup e backupRecent verdi; preview e produzione verificate a 430 px con ruolo staff (`.app` e `.main` larghi 430 px, nessuno scorrimento orizzontale); build Docker e suite Node verdi.

**Ripresa dal telefono (25/12/2026, 5.155.0)**: il contatto di sicurezza si sceglie dal pannello Sistema — `securitytxt.js` aggiunge `storedContact`, `contactFor` e `summaryFor`: il recapito salvato nell’archivio (`state.securityContact`) vince su `SECURITY_CONTACT` dell’ambiente, che resta il ripiego; una stringa vuota salvata toglie il recapito. `server.js` ha la rotta `POST /api/admin/security-contact` (solo amministratore, `403` agli altri ruoli, `400` per un recapito non valido o con righe nuove, vuoto per togliere, salvataggio nell’archivio con `persist()` e voce nel registro) e `/.well-known/security.txt` pubblica il recapito con `Contact` e `Expires`; senza recapito resta `# Contact non configurato`. La scheda Sistema (`extras-admin.js`, `status.js`) ha il riquadro «Contatto di sicurezza» con campo e salvataggio e la riga aggiornata. Prove: nuova `test/security-contact.test.js` (modulo, ruoli, recapiti sbagliati, archivio su disco, riavvio, prevalenza sull’ambiente, rimozione) e aggiornate `test/securitytxt.test.js` e `test/security-txt.test.js`. Documenti (`Docs/ADMIN.md`, `README.md`, `SECURITY.md`, `ops/Passaggio-Fuel-Coach.md`, `.env.example`, `audit/MATRIX.md`) aggiornati. Versione 5.155.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcn67l3bc2fs73esppo0` sul commit `6b74392`, `/healthz` → `{"ok":true,"version":"5.155.0","ready":true}`, `/api/ping` → 5.155.0, `/.well-known/security.txt` → `# Contact non configurato: imposta il recapito in Sistema o SECURITY_CONTACT sul server` con `Expires` a un anno e `Policy`/`Canonical` (in produzione nessun recapito è ancora stato scelto dal pannello); build Docker e suite Node verdi (CI: 8 controlli, browser in 3m 52s, job 160097331977, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.154.0)**: la memoria dell’istanza si vede e resta ferma — `readiness.js` aggiunge la soglia dichiarata `MEMORY_THRESHOLD_MB = 256`, `mb()` e `memoryInfo(usage)` (`rssMb`, `heapUsedMb`, `thresholdMb`, `over`, `warning`); `GET /opsz` porta `memory`, `/api/admin/system` lo espone in `metrics.memory` e `summary.memory`, e il pannello Sistema (`status.js`) ha la riga «Memoria dell’istanza» con RSS e heap in MB, stato «attenzione» e avviso oltre la soglia di 256 MB (senza cambiare l’esito di `/opsz`). La crescita fra i giri veniva da `sanitizeStateForClient` in `server.js`, che per ogni `/api/state` clonava e riparsava l’intero archivio con `JSON.parse(JSON.stringify(stateObj))`: ora fa una copia in superficie, copia solo gli atleti e i pezzi toccati (consensi senza IP, `healthConsent`, contatto senza `linkCode`, integrazioni e credenziali nutrizionali senza segreti, `oauth1`, `diaryOps`, `auth` pubblico) e lascia l’archivio intatto. Nuova `test/memory.test.js` (200 atleti, tetto API alzato per la prova, giri di riscaldamento e 100 letture di `/api/state`, server di prova senza JIT con `--jitless` e raccolta dei rifiuti con `--expose-gc` e `test/gc-hook.js` anche durante le letture, crescita di heap usato e RSS ≤ 5% fra inizio e fine, riga del pannello, `/opsz` e avviso oltre soglia); aggiornate `test/status.test.js` e `test/ops-probe.test.js`. `Docs/ADMIN.md` e `Docs/RUNBOOK.md` descrivono la memoria; `audit/STATE.md` non cita più la crescita della memoria fra i rischi aperti. Corretto anche **F-076**: `test/activity-load.test.js` sceglie un atleta senza settimana assegnata (carico di partenza «riposo») invece del primo, che venerdì e sabato ha già «molto» e non alza il carico. Versione 5.154.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcn46n7b9u1s73df9rrg` sul commit `59dd83d`, `/healthz` → `{"ok":true,"version":"5.154.0","ready":true}`, `/api/ping` → 5.154.0, `/opsz` → `memory` con `rssMb` 100.1, `heapUsedMb` 12.5, soglia 256 MB, `over` false, e cron, backup, backupRecent, snapshot verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 3m 59s, job 160043326648, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.153.0)**: il sito passa al tema e al layout di **Pedale Bellariese** — `theme.js` e `app.css` con la palette del club (fondo carta `#EEF3F5`, blu cyano `#0066B3`, nero della scritta `#001319`, turchese `#1DBECF`, verde `#00FABC`, ambra avvisi `#92400E`, rosso `#A62C21`), `access.js` allineato (`DEFAULT_THEME`, vecchie tavolozze rilette come la nuova), `extras-health.js` con etichette e valori nuovi, `manifest.json`/`index.html` con sfondo `#EEF3F5` e icone nere/verdi, piano gara offline in `extras-product.js` con gli stessi colori; caratteri Manrope e Barlow Condensed serviti da casa in `fonts/` (`@font-face`, `STATIC` in `server.js`, `COPY fonts` in `Dockerfile`, precache in `sw.js`, nessuna CDN); blocco `Tema Pedale Bellariese` in fondo ad `app.css`: barra laterale nera da 252 px con voce attiva turchese, testata atleta scura e schede a pillola, titoli condensati maiuscoli, schede in vetro chiaro con luce in alto, comandi e campi a pillola, schede attive nere, tabelle, finestre e avvisi del club, striscia di Oggi scura, riepiloghi numerici condensati, accesso in scheda di vetro, ripieghi per trasparenza ridotta/contrasto alto/stampa. Prove aggiornate (`test/theme.test.js`, `test/tema-sobrio.test.js`, `test/vetro.test.js`, `test/avvio-leggero.test.js`, `test/stylesheet.test.js`, `test/ui.test.js`, `test/browser/`) e nuova `test/pedale-style.test.js`. Versione 5.153.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmkf2u0tbcc73dk5eeg` sul commit `91a5b1a`, `/healthz` → `{"ok":true,"version":"5.153.0","ready":true}`, `/api/ping` → 5.153.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 3m 34s, job 159568153688, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.152.0)**: pulizia di ciò che nessuno usa — `scripts/audit-unused.js` è il controllo statico che ferma la build (`Dockerfile`, prima della suite; anche in `package.json` `check`) su moduli JavaScript che nessun file carica o richiede, classi e id di `app.css` che nessuna vista nomina, token dichiarati e mai richiamati con `var()`, funzioni dichiarate e mai chiamate (le prove contano come uso) e residui del tema sparito (`data-theme`, `fc_theme`, `data-workspace`, `fc_workspace`, `FC.workspace`, `fc-workspace-change`); prova in `test/audit-unused.test.js`. Togliti i rami morti di `FC.workspace()` che valeva sempre `'classic'`: `theme.js` perde `workspace()` e i token e gli alias mai usati (`bg-deep`, `accent-lift`, `hi-soft`, `navy-soft`, `navy-line`, `roman-line`, `roman-glow`, `avatar-bg`, `s7`, `s8`, `fs-base`, `fs-display`, `lime`, `lime-soft`); `app.js` toglie `workspaceOverview`, `detailRoster`, i rami `persistent` della scheda atleta, i rami «Impostazioni» dell’amministrazione e l’ascoltatore `fc-workspace-change`; `extras.js` toglie `plannedDaySummary`, `guidedDay`, i riordini della scheda Oggi e il ramo «Sicurezza accesso» del Profilo; `extras-calendar.js` toglie `integratedWeek`, la barra del calendario integrata, `data-cal-view` e `data-cal-inspect`; `extras-product.js` toglie la gara dedicata (`racePhases`, `refillCountdown`, `nowMinutes`, `raceStartMinutes`); `routes/planning.js` perde `athleteIdsOf`, `extras-governance.js` `consentOf`, `server.js` `hashPass`; `app.css` perde le 76 classi e i 12 token che nessuno nomina più. Aggiornate le prove che nominavano voci tolte (`test/ui.test.js`, `test/pannello-staff.test.js`, `test/oggi-tab.test.js`, `test/theme.test.js`, `test/theme-mode.test.js`, `test/channels.test.js`, `test/stylesheet.test.js`) e `Docs/DESIGN.md`. Versione 5.152.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmjbc3bc2fs73c5vbt0` sul commit `af8e7fb`, `/healthz` → `{"ok":true,"version":"5.152.0","ready":true}`, `/api/ping` → 5.152.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 4m 22s, job 159525210615, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.151.0)**: il pannello dello staff rifatto con la grafica sola — `app.css`: nuovo blocco `Pannello dello staff` dopo le schede dell’atleta e prima della libreria dei comandi, con soli token (nessun colore fisso né gradiente), barra laterale scura (`--panel`, `--panel-ink`, `--panel-muted`, `--panel-line`, `--panel-2`) con le voci del ruolo raggruppate come prima, riepiloghi uguali per tutti (`.workspace-metric` senza riquadro proprio del primo), comandi e righe da 44 px, ripiego sotto i 380 px; `app.js`: riepilogo atleta con barra condivisa (tolto il cerchio `workspace-energy-ring`), carichi dell’elenco con `data-load` al posto dello stile in linea, Inbox e revisione con classi comuni, amministrazione (Panoramica, Utenti, Sessioni, Backup, Manutenzione, Impostazioni, Registro, Integrità) senza stili in linea con `admin-row`, `admin-toolbar`, `admin-stack`, `admin-form`, `admin-check` e `notice notice-bad`, finestre di invito, profilo, backup e controllo copia con `modal-head`, `modal-actions`, `invite-result`; `extras-calendar.js`: barra, mese, elenco, libreria, finestra evento e sposta con le classi del foglio (`calendar-toolbar`, `calendar-filters`, `calendar-legend`, `calendar-event`, `cal-form-grid`, `cal-form-actions`), chip senza colore per tipo (`typeColor` tolto), stessi testi e chiavi `data-cal-*`; `extras-governance.js`: accessi personali e ruoli in `staff-row`, prova di ripristino e promemoria in `staff-fieldset`, senza stili in linea; `extras-admin.js`, `extras-invites.js`, `extras-health.js` (pannello «Colori del sito») e `extras-product.js` (coda delle priorità) senza stili in linea. Ruoli, esclusioni, filtri e comandi restano quelli provati. Prova in `test/pannello-staff.test.js`. Versione 5.151.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmh2pq9lscs73f79mlg` sul commit `9b9f7e4`, `/healthz` → `{"ok":true,"version":"5.151.0","ready":true}`, `/api/ping` → 5.151.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 3m 57s, job 159439745457, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.150.0)**: le schede «Salute», «Ricette», «Messaggi» e «Profilo» dell’atleta rifatte con la grafica sola — `extras-clinic.js`: «Elenco salute» con misure, esami, visite e infortuni in un elenco solo e righe `health-row` al posto delle tabelle, moduli in `health-form-grid`, grafico misto intatto (punti cavi per i check-in); `extras-health.js` e `extras-radar.js`: stesse righe, token del foglio e grafici senza stili in linea, check-in una volta sola nella vista atleta; `extras-recipes.js`: ricerca per nome o ingrediente, ingredienti in righe `recipe-ingredient`, porzioni etichettate e azioni una volta sola; `extras-channels.js`: thread con il coach e il nutrizionista, compositore e avvisi in righe (`notif-open`), un solo comando Canali (tolti i due doppi in testa); `extras.js`: Profilo riordinato con canali (`FCMessages.settingsCard`), Telegram, calendario (`calendarFeedCard`, lo stesso feed del Diario), consenso, promemoria di idratazione, sicurezza, dati e privacy; `extras-comms.js`, `extras-connections.js`, `extras-governance.js`, `extras-timeline.js`, `extras-ai.js` senza stili in linea nelle schede; `app.css`: blocco `Schede dell’atleta: Salute, Ricette, Messaggi, Profilo` dopo quello di Piano, Diario e Allenamenti e prima della libreria, soli token, comandi da 44 px, righe a capo e barra delle schede a 44 px. Prova in `test/schede-atleta-restanti.test.js`. Versione 5.150.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmg8bmi0phs73e3c4og` sul commit `8620264`, `/healthz` → `{"ok":true,"version":"5.150.0","ready":true}`, `/api/ping` → 5.150.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 4m 18s, job 159409566257, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.149.0)**: le schede «Piano», «Diario» e «Allenamenti» dell’atleta rifatte con la grafica sola — `extras.js`: calendario del mese con pasti e totale per data (`planMonth`, una sola data `aria-current="date"`), «Piano della settimana» in sette righe con pasti e totale (`planWeek`, `aria-pressed`) prima del dettaglio del giorno condiviso (`FC.render.roDay`), diario riordinato con «Diario di oggi», «Pasti di oggi» in voci una per riga (grammi, Salva, Salva nei miei piatti, Elimina), «Aggiungi un alimento», «Idratazione» con un solo chip dei litri, importazione, esportazione e calendario, e modulo rapido in testa (`extras-product.js`, `Registra velocemente`); allenamenti con «Volume di allenamento», «Forma e fatica» (serie Fitness `--accent`, Fatica `--gold`, Forma `--navy`), riquadri di sintesi, «Servizi di allenamento» e «Tutte le attività» in righe (`activityRows` al posto di `activityTable`), senza tabelle. `app.css`: blocco `Schede dell’atleta: Piano, Diario, Allenamenti` dopo `Grafica sola` e prima della libreria dei comandi, soli token, comandi da 44 px, righe a capo e ripiego sotto i 380 px. Prova in `test/schede-atleta.test.js`. Versione 5.149.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmfa7bbc2fs73c00qng` sul commit `1f778cd`, `/healthz` → `{"ok":true,"version":"5.149.0","ready":true}`, `/api/ping` → 5.149.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: 8 controlli, browser in 3m 59s, job 159374811078, Chromium e WebKit).

**Ripresa dal telefono (24/12/2026, 5.148.0)**: avvio più leggero e manifesto nella tavolozza sola — `index.html` differisce i 45 script del corpo (`defer`, stesso ordine di prima; `theme.js` resta nella testata perché la tavolozza si applichi prima del primo disegno) e porta `?v=5.148.0` su tutti gli indirizzi; `manifest.json` torna nei colori della tavolozza sola (sfondo e tema `#FDFBF7`, icone verde `#4C6427` e panna `#F2E8D5`, via il verde acqua e l’azzurro del tema sparito); `server.js` tiene in memoria i file dell’interfaccia (`STATIC_CACHE`, `readStaticFile`, al massimo 2 MB per file) invece di rileggerli dal disco a ogni richiesta; prove in `test/avvio-leggero.test.js`, con le due prove statiche che leggono i tag `<script>` adeguate al nuovo attributo (`test/docker-contract.test.js`, `test/service-worker.test.js`). Corretta l’anteprima per ruolo: la regola del nonce ora regge `<script defer src=` (prima cercava `<script src=` esatto e con `defer` nessuno script dell’anteprima partiva), con prova in `test/avvio-leggero.test.js`. Versione 5.148.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcme1u97lnhs73d0c8ug` sul commit `62ef5fd`, `/healthz` → `{"ok":true,"version":"5.148.0","ready":true}`, `/api/ping` → 5.148.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (pubblicazione della preview, nuova prova `test/avvio-leggero.test.js` compresa).

**Ripresa dal telefono (23/12/2026, 5.147.0)**: grafica sola e sobria in tutte le viste — `app.css` non scrive più colori fissi né gradienti su marchio, pulsanti, avatar, barre e tessere: restano i token della tavolozza sola, le barre sono piene (`--accent`, oltre l’obiettivo `--gold`), il punto attivo della gara è dell’accento, la stampa usa i token; una sola famiglia di caratteri per titoli e testi (via i residui serif in accesso, impostazioni e gara), etichette di servizio con la stessa spaziatura, raggi coerenti (`--r` per le schede, `--r-sm` per riquadri e comandi) e fuoco visibile anche su `summary`, in un nuovo blocco `/* ===== Grafica sola ===== */` dopo `Scheda Oggi` e prima della libreria; `theme.js` ricava dalla tavolozza anche le ombre (`shadow`, `shadow-lg`) e smorza i derivati (velo dell’accento, avvisi neutri, bagliori di fondo), i token `--studio-rail*` seguono il pannello e con essi barra laterale, ricerca e menu; `app.js` usa i token nei puntini dei carichi e dello stato dell’archivio; il piano gara offline porta la tavolozza sola. Prova in `test/tema-sobrio.test.js`. Versione 5.147.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmcgb97lnhs73cubb50` sul commit `54e92f3`, `/healthz` → `{"ok":true,"version":"5.147.0","ready":true}`, `/api/ping` → 5.147.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (pubblicazione della preview, nuova prova `test/tema-sobrio.test.js` compresa).

**Ripresa dal telefono (23/12/2026, 5.146.0)**: la scheda «Oggi» dell’atleta rifatta con la grafica sola — `extras.js` (`todayStats`, `nextMealFor`, `syncOggiLive`, `tabOggi`): striscia di oggi in cima (`today-strip`, `aria-label="Oggi in breve"`) con acqua (prima voce, come nel Diario), calorie, peso, check-in e messaggi; riepilogo nutrizionale (`nutrition-summary`) con barra (`energy-progress`) e macro (`macro-grid`/`macro-stat`); piano del giorno (`day-plan`) con «Prossimo pasto» (primo pasto del piano non ancora nel diario, con alimenti e kcal, oppure «Hai registrato tutti i pasti di oggi.»); riquadri senza Idratazione e Peso (ora nella striscia). `app.css` ha il blocco `/* ===== Scheda Oggi ===== */` dopo il Vetro e prima della libreria: superfici con i token, comandi da 44 px, righe che vanno a capo a 320 px, `macro-grid` `auto-fit` e ripiego a una colonna sotto i 380 px. I numeri che cambiano stanno in `#oggiLive` (`role="status" aria-live="polite" aria-atomic="true"`), aggiornata solo quando il riepilogo cambia. Prove in `test/oggi-tab.test.js` (anche esecuzione della vista in un documento minimo) e `test/browser/athlete-smoke.js` (striscia, regione viva, riquadri, 320 px). Versione 5.146.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcmbvuei0phs73dtj0cg` sul commit `c37401a`, `/healthz` → `{"ok":true,"version":"5.146.0","ready":true}`, `/api/ping` → 5.146.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 3m 59s**, job 159252999163, Chromium e WebKit: 60 prove, con la prova del percorso atleta aggiornata).

**Ripresa dal telefono (23/12/2026, 5.145.0)**: la pagina di accesso, il codice di verifica, la passkey e la prima password si rifanno con la grafica sola e a ogni larghezza — una colonna sola da 320 px fino al computer, senza il comando «Passa alla versione desktop» né il viewport fissato a 1180 px. `app.css`: card di accesso con `padding:clamp(20px,5.5vw,34px)` e ripiego sotto i 380 px, riquadro del codice di verifica con bordo `--glass-line`, raggio `--r-sm` e titolo da 44 px, pulsante e nota della passkey con `display:flex`/`block` quando il browser la offre (`app.js`), modulo della prima password con la stessa forma e riquadro dell’invito e del recupero con `display:block` (`extras-invites.js`, perché `display:none` del foglio li nascondeva). Titolo, modulo, errori e nomi accessibili restano quelli provati: il campo «Password» si chiama solo «Password», l’errore è `role="alert"` e il fuoco va al primo campo. Tolto il layout alternativo: `theme.js` non ha più `decideLayout`/`applyLayout`/`setLayout`/`isDesktop`, `?layout=`, `data-layout` né `data-layout-label`; `index.html`, `app.js` (Altro e accesso prima dell’ingresso) ed `extras.js` (menu profilo) non hanno più `toggleLayout`; `app.css` non ha più `html[data-layout="desktop"]`. Prove in `test/ui.test.js`; suite Node e build Docker verdi; preview ispezionata senza login (430, 394, 390, 320 px e 1280 px: nessun errore di console, nessuno scorrimento orizzontale, «Mostra» e «Accedi» dentro il bordo, passkey e nota visibili, codice di verifica dentro la card, contrasto 15,5:1 e 5,6:1). Versione 5.145.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcm191u7bikc73bq2520` sul commit `67fdb97`, `/healthz` → `{"ok":true,"version":"5.145.0","ready":true}`, `/api/ping` → 5.145.0, `/opsz` → `cron`, `backup`, `backupRecent` e `snapshot` verdi; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser verde in 6m 23s**, job 158846050208, Chromium e WebKit: 60 prove); la pagina di accesso in produzione non porta più «Passa alla versione desktop». Il fuoco al primo campo all’avvio non si è visto nella preview (gira in secondo piano); nessuna prova su un iPhone o iPad fisico.

**Ripresa dal telefono (23/12/2026, 5.144.0)**: stile «Vetro» — `app.css` ha un blocco `/* ===== Vetro ===== */` dopo le schede e prima della libreria: schede, finestre, popover, barra laterale, barra inferiore, avvisi e stati vuoti traslucidi con una sfocatura leggera, filo di luce sul bordo alto e raggi morbidi; i comandi (pulsanti, campi, pillole, voci a elenco) portano il velo senza sfocatura; ripieghi per trasparenza ridotta, contrasto alto, assenza di sfocatura e stampa; `box-sizing:border-box` su tutto il foglio (campi e card di accesso non escono più dal bordo). I token del vetro vengono dalla tavolozza sola in `theme.js` (`--glass`, `--glass-strong`, `--glass-panel`, `--glass-line`, `--glass-hi`, sfocatura e raggi `--r:20px`, `--r-sm:12px`); prove in `test/vetro.test.js`. F-074 chiuso con prova in 5.144.0: `test/browser/product-flow.js` riga 11 sceglie il pulsante offline per nome intero (`/^Attiva offline$/`, `/^Disattiva offline$/`) e non con la sottostringa «Attiva» che trovava anche «Disattiva offline»; prova statica in `test/browser-flow-fix.test.js`; la prova browser F-075 accende il modulo di configurazione con `display='block'` come `showSetup()`. Giro periodico: `WAKE_MIN_INTERVAL_MS = 65 * 1000` (la sveglia di Render non raddoppia il timer da 60 s) e guardia `workRun` in `runScheduledWork` (`scheduledWorkOnce`): un giro alla volta fra timer, sveglia e `/api/cron/tick`; prove in `test/cron-plan.test.js`. Versione 5.144.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcm0f567bikc73bod1fg` sul commit `58b29e1`, `/healthz` → `{"ok":true,"version":"5.144.0","ready":true}`, `/api/ping` → 5.144.0, `/opsz` → `cron`, `backup` e `snapshot` verdi; CI verde (8 controlli: test 20, 22, 24, coverage, secrets, roadmap, Supabase Preview e **browser** verde in 4m 21s, job 158806509836, Chromium e WebKit: 60 prove). La preview privata è stata ispezionata senza login: nessun errore di console o richiesta fallita, nessuno scorrimento orizzontale a 430, 394, 390, 320 px e 1280 px, «Mostra» e «Accedi» dentro il bordo, contrasto 15,5:1 del testo e 5,6:1 del secondario; catture in `/scratchpad/screenshots/login-page-at-phone-viewport.jpg` e `login-page-at-desktop-1280-viewport.jpg`. **Non verificato**: nessuna prova su un iPhone o iPad fisico; la suite browser non gira dal telefono (gira nella CI).

**Ripresa dal telefono (23/12/2026, 5.143.0)**: una libreria di comandi sola in `app.css` (`/* ===== Libreria dei comandi ===== */` in fondo al foglio): pulsanti (`.btn` con soli `.primary`, `.ghost`, `.danger`, `.sm`, `.block`), campi, schede, pillole (`.tab-mini`, `.chan-pill`, `.pick-item` non hanno più stili propri fuori dalla libreria), card, tabelle, finestre, avvisi e stati vuoti (`.empty-box`, `.empty`, `.loading`) usano una forma sola; bersagli ≥ 44 px, fuoco visibile 2 px `--accent`, righe e tabelle che non scorrono a 320 px, e stati vuoti, di caricamento e di errore con lo stesso riquadro. Prove in `test/command-library.test.js`. Versione 5.143.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dclv7c0u01pc73ek346g` sul commit `d5a81c0`, `/healthz` → `{"ok":true,"version":"5.143.0","ready":true}`, `/api/ping` → 5.143.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (23/12/2026, 5.142.0)**: un foglio di stile solo. Lo stile in linea di `index.html` (circa 1.540 righe) e `workspaces.css` diventano `app.css`: token in cima (colori della tavolozza sola, scala di spazi `--s1`…`--s8`, scala di caratteri `--fs-*`, raggi, ombre, caratteri, larghezze), poi i blocchi in ordine `Struttura`, `Componenti`, `Schede`; tolti i blocchi `:root` doppi, le regole per scheda del vecchio `data-workspace` e quelle dell’`adminInterfaceGuide`; `index.html` non porta più blocchi `<style>` né attributi `style` di struttura (classi `.login-passkey-btn`, `.login-passkey-note`, `.login-toggle-row`, `.login-setup-form`, `.login-setup-cancel`, `.login-invite-panel`, `.consent-head`, `.consent-open`, `.consent-copy`). Server `/app.css`, anteprima per ruolo con `app.css`, Dockerfile e `sw.js` aggiornati; `workspaces.css` tolto. Controllo statico in `test/stylesheet.test.js` (niente `<style>` né `style=` in `index.html`, token in cima, blocchi in ordine, foglio unico servito e precaricato). Versione 5.142.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dclud9bncjis73bj39r0` sul commit `382d076`, `/healthz` → `{"ok":true,"version":"5.142.0","ready":true}`, `/api/ping` → 5.142.0, la pagina di accesso serve `app.css`; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (23/12/2026, 5.141.0)**: una tavolozza sola al posto della scelta chiaro/scuro e dei sei temi delle schede. `theme.js` deriva un unico insieme di token dai tre colori di base (panna `#F2E8D5`, verde `#4C6427` dell’atleta, blu notte `#13253A`): fondo panna `#FDFBF7`, pannello blu notte `#0D1826`, accento `#4C6427` e oro del banco di lavoro `#855200`; si tolgono `data-theme`, `setMode`/`preference` (`fc_theme`), i sei temi (`WORKSPACES`, `workspacePicker`, `chooseTheme`, «Temi», `openThemeScreen`), `data-workspace` e la scelta del tema nell’anteprima per ruolo (`/api/admin/role-preview` vuole solo il ruolo). I tre colori si cambiano ancora dal pannello «Colori del sito» (`extras-health.js`, `access.js` `DEFAULT_THEME` allineato); il contrasto di testo, etichette e avvisi resta sopra 4,5:1 (`warnings`). Prove in `test/theme.test.js`, `test/theme-mode.test.js`, `test/contrast.test.js`, `test/ui-ux-pass.test.js`, `test/channels.test.js` e nei riquadri browser aggiornati. Le sezioni storiche sotto che citano i sei temi valgono fino alla 5.140.0. Versione 5.141.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dcltk8142hec739deld0` sul commit `8dc4827`, `/healthz` → `{"ok":true,"version":"5.141.0","ready":true}`, `/api/ping` → 5.141.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto). I sei mockup rifatti sono in `Docs/mockup/tavolozza-sola/` (SVG).

**Ripresa dal telefono (23/12/2026, 5.140.0)**: aggiunta la ricerca nella scheda Ricette dell’atleta: un campo di ricerca (`#xRecipeFilter`) filtra le ricette per nome e per nome degli ingredienti (`recipes.js` `filterRecipes`/`recipeMatches`, usati da `extras-recipes.js` `athletePane`/`recipeListHtml`), senza testo tornano tutte, la ricerca vive solo in memoria e non cambia l’archivio, e senza risultati dice «Nessuna ricetta con questo nome»; il campo ridisegna solo l’elenco (`#xRecipeList`), così il fuoco resta nel campo. Versione 5.140.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; prova in `test/recipe-search.test.js`. **Verificata live**: deploy `dep-dcls1jtbedkc73aifh0g` sul commit `88ab3a7`, `/healthz` → `{"ok":true,"version":"5.140.0","ready":true}`, `/api/ping` → 5.140.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (23/12/2026, 5.139.0)**: aggiunto il promemoria di idratazione la sera: nel Profilo si sceglie l’ora e lo si accende o lo si spegne (`GET`/`POST /api/me/hydration-reminder`, `engagement.js` `hydrationReminder`, `operational-day.js` `hydrationGoal`), il giro periodico lo manda una volta al giorno se all’ora scelta l’atleta è ancora sotto l’obiettivo di idratazione del giorno, in app e con Web Push se attivo, e il tocco apre il Diario. Versione 5.139.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`; prova in `test/hydration-reminder.test.js`. **Verificata live**: deploy `dep-dclrkd8ae00c73aijb50` sul commit `670da19`, `/healthz` → `{"ok":true,"version":"5.139.0","ready":true}`, `/api/ping` → 5.139.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (23/12/2026, 5.138.0)**: aggiunto il confronto fra la settimana corrente e una settimana passata del piano alimentare nella scheda Piano (`coaching.js` `pastWeeks(a)` e `weekCompare(current, past)`, riquadro «Confronta con una settimana passata» con tendina «Settimana passata da confrontare» e due colonne in `extras.js`, prova in `test/week-compare.test.js`). Versione 5.138.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dclqqru7bikc73bdja90` sul commit `00cc46f`, `/healthz` → `{"ok":true,"version":"5.138.0","ready":true}`, `/api/ping` → 5.138.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (23/12/2026, 5.137.0)**: aggiunta l’esportazione in CSV dello storico dei pesi nella scheda Salute (`health.js` `exportCsv(log, { from, to })`, `GET /api/weights-export`, riquadro «Esporta pesi» con «Esporta pesi CSV» in `extras.js`, riga in `audit/MATRIX.md`, prova in `test/weights-export.test.js`). Versione 5.137.0 in `package.json`, `sw.js`, `server.js`, `index.html` e `README.md`. **Verificata live**: deploy `dep-dclqg4ijnfac73encht0` sul commit `0ca1328`, `/healthz` → `{"ok":true,"version":"5.137.0","ready":true}`, `/api/ping` → 5.137.0; build Docker e suite Node verdi (CI: test 20, 22, 24, coverage, secrets, roadmap e Supabase Preview), il job `browser` resta rosso (F-074, aperto).

**Ripresa dal telefono (22/12/2026, 5.135.0)**: lo stato vero è sul remoto, non in
questo documento. `main` = `ee38dc3` = produzione (`/healthz` →
`{"ok":true,"version":"5.135.0","ready":true}`); la suite Node e la copertura sono
verdi, mentre il **job `browser` della CI è rosso dal 5.109.0** sulla prova
«percorso prodotto» — è **F-074**, aperto in `audit/FINDINGS.md`, e il fronte A9 è
tornato «difetti aperti» in `audit/STATE.md`. La prima cosa da rifare sul PC è
quella, con Docker. Il passaggio al PC scritto il 22/12/2026 per la 5.116.0 è stato
eseguito: [`Docs/PASSO-AGENTE-PC.md`](PASSO-AGENTE-PC.md) resta come traccia
storica, non come istruzione.

**Prova in ambiente reale (23/12/2026, 5.135.0)**: rapporto in
[`Docs/QA-AMBIENTE-REALE-2026-12-23.md`](QA-AMBIENTE-REALE-2026-12-23.md).
F-074 confermato sul commit di `main` e causa accertata dai registri della CI
(il filtro `hasText:'Attiva'` in `test/browser/product-flow.js` riga 11 trova
anche «Disattiva offline»); nuovo **F-075** (nome accessibile dei campi password
«Password Mostra»). Resta sul PC: correggere la prova con Docker, correggere
impostare `SECURITY_CONTACT` su Render (oggi `security.txt` pubblica un
commento al posto di `Contact`) e profilare la memoria dell’istanza (53,9 → 70,5
MB in 17 minuti). F-075 è chiuso con prova in 5.136.0 (`aria-labelledby` sui
tre campi password, prova statica in `test/ui.test.js` e prova browser in
`test/browser/ci/a11y.spec.js`). Roadmap: 55/55, con cinque nuovi lavori di
prodotto in coda.

**Regola permanente di allineamento** (`AGENTS.md` §8): ogni giro comincia con
`git fetch` e il confronto fra locale, `origin/main` e `/healthz`, e finisce con
changelog, questo handoff, `audit/STATE.md`, `Docs/MASTER-ROADMAP.md` e
`WORKLOG.md` aggiornati nello stesso commit, poi push, deploy e verifica live.
Nessun documento può contraddire il codice.

## Ripresa 19/12 · Accessi per assistenti esterni (MCP) con scope e conferma

- **Cosa c'è**: `assistant.js` (logica pura: token `fc_as_` conservato come impronta SHA-256, scope `plan:read`, `diary:read`, `checkin:read`, `activities:read`, `tests:read`, `calendar:read`, `recipes:read`, `race:read`, `plan:write`, `diary:write`, `recipes:write`, `race:write`, `calendar:write`, richieste in attesa con stato, revoca che chiude anche le richieste, richieste in attesa che scadono dopo sette giorni passando a `ritirata` come alla revoca e smettendo di contare nel tetto). `routes/assistant.js`: `POST /api/mcp` (JSON-RPC 2.0: `initialize`, `tools/list`, `tools/call`; `get_plan`, `get_diary`, `get_checkins`, `get_activities`, `get_tests`, `get_calendar`, `list_recipes`, `get_race_plan`, `request_diary_entry`, `request_recipe`, `request_plan_change`, `request_race_change`, `request_calendar_event`, `request_calendar_done`, `list_requests`), autenticato con `Authorization: Bearer` del token; rotte dell'atleta `/api/assistant/access` (`GET`/`POST` con `consent: true`), `/api/assistant/access/revoke`, `/api/assistant/request/confirm`, `/api/assistant/request/reject`. Le richieste leggono e chiedono solo per l'atleta dell'accesso; le scritture si applicano solo alla conferma e ognuna scrive nel registro `assistant.write` con `role: assistente` e `user` uguale al nome dell'accesso. `get_race_plan` legge solo i piani gara approvati dell'atleta; `request_race_change` propone i valori nuovi con l'anteprima (`kind: race`, campi cambiati prima → dopo e rifornimenti) e alla conferma crea la versione successiva conservando l'approvazione del coach (conflitto `409` se il piano è cambiato o non è più approvato). Le richieste in attesa scadute dopo sette giorni spariscono dall'elenco del riquadro e la conferma risponde `409`; confermate e rifiutate restano. Ogni accesso ha un tetto di chiamate MCP al minuto (30) e al giorno (100, 500 o 2000, scelto creando l'accesso con `dailyLimit`, predefinito 500; un accesso creato prima mantiene 500), tenuto in memoria: oltre il tetto risponde `429` con `Retry-After` (per quello giornaliero fino alla mezzanotte italiana), senza toccare l'archivio né consumare il tetto; il riquadro mostra entrambi i tetti e quanto resta. Con `initialize` il client MCP può dichiarare nome e versione (`clientInfo`): si salvano sull'accesso accorciati (nome 60 caratteri, versione 40, senza contenuti delle chiamate) con `recordClient`, il riquadro mostra «Client: nome versione» o «Client: non dichiarato», e la rotazione lascia il nuovo accesso senza client dichiarato. Quando un accesso arriva al 90% del tetto giornaliero (`dailyNoticeAt`) nasce un avviso `assistant-daily` per l'atleta (in app e Web Push se attivo) con il nome dell'accesso e quante chiamate restano, una volta per accesso al giorno; oltre il tetto non nasce un altro avviso, e il tocco apre il riquadro «Accessi per assistenti». `get_calendar` legge solo gli eventi del calendario dell'atleta (e quelli senza destinatari, per tutti) nell'intervallo scelto (oggi e i prossimi sette giorni se manca), con titolo, tipo, data, ora, durata e fatto, senza note, luogo, carico, eventi di altri atleti o allenamenti sincronizzati di altre persone, e non scrive niente. Sospendere un accesso (`pauseAccess`, `POST /api/assistant/access/pause`) ferma il token: risponde `401` con l'avviso che l'accesso è sospeso, senza toccare l'archivio; le richieste in attesa restano da confermare (e si possono confermare anche con l'accesso sospeso); `resumeAccess` (`POST /api/assistant/access/resume`) lo fa tornare valido con gli stessi scope, scadenza, tetto e client. Revoca e rotazione funzionano anche su un accesso sospeso, e il nuovo accesso nato dalla rotazione non è sospeso. `sanitizeStateForClient` toglie `assistantAccesses` e `assistantRequests`; `migrations.js` li inizializza vuoti; `privacy.js` e `/api/me/erasure` li tolgono con l'atleta; il ripristino conserva i bucket correnti (una copia vecchia non resuscita un token revocato).
- **Check-in**: `get_checkins` (scope `checkin:read`) legge i check-in dell'atleta in un intervallo (gli ultimi quattordici giorni se manca; con la sola data iniziale o finale completa quattordici giorni dall'altra parte) con data, peso, sonno, energia, frequenza a riposo, HRV e dolori, senza note, esami del sangue, visite né check-in di altri atleti, e non scrive niente; con il solo `checkin:read` non si chiede nel diario.
- **Sospensione lunga**: `pausedAccesses` (scope pure) trova gli accessi attivi sospesi da almeno quattordici giorni (`PAUSED_NOTICE_DAYS`); `runPausedReminders` (`routes/assistant.js`) fa nascere un avviso `assistant-paused` per l'atleta, con il nome dell'accesso, una volta per sospensione (il controllo guarda `accessId` e `pausedAt`): un accesso riattivato, revocato, ruotato o scaduto non manda altri avvisi. Il lavoro periodico lo chiama accanto a `runExpiryReminders` e lo notifica con `pushNotificationTo`, quindi l'avviso arriva anche come Web Push se attivo; `app.js`, `extras-assistants.js` ed `extras-channels.js` riconoscono `assistant-paused` e aprono il riquadro «Accessi per assistenti».
- **Test**: `get_tests` (scope `tests:read`) legge i test dell'atleta (bioimpedenziometria e test di endurance) in un intervallo (gli ultimi centottanta giorni se manca; con la sola data iniziale o finale completa centottanta giorni dall'altra parte) con data, tipo e valori principali (peso, grassa, magra, acqua, ECW/TBW, angolo, MB, BMI per la BIA; sport, protocollo, VO2max, soglie, FTP, MAP, CP, W', VAM, economia e passi per l'endurance), senza referti, allegati, note, esami del sangue, visite né test di altri atleti, e non scrive niente; con il solo `tests:read` non si chiede nel diario.
- **Calendario in scrittura**: lo scope `calendar:write` e `request_calendar_event` chiedono di aggiungere al calendario dell'atleta una seduta o un impegno per quell'atleta (titolo, tipo, data, ora e durata in minuti; tipo allenamento, ora 08:00 e durata 0 se mancano); l'anteprima nel riquadro «Assistenti esterni» mostra titolo, data, ora, tipo e durata, senza conferma il calendario non cambia, un altro atleta resta fuori e alla conferma l'evento entra solo per l'atleta dell'accesso con `createdBy: assistente` e la voce `assistant.write` nel registro.
- **Seduta segnata come fatta**: `request_calendar_done` (scope `calendar:write`) chiede di segnare come fatta una seduta del calendario dell’atleta per identificativo e data, oppure per data, ora e titolo (le occorrenze dell’atleta; un altro atleta o un’altra data restano fuori, una seduta già fatta si rifiuta e più sedute uguali chiedono l’identificativo); il tipo di richiesta `calendar-done` usa lo scope `calendar:write` (`requestScope` in `assistant.js`). L’anteprima nel riquadro «Assistenti esterni» mostra l’evento e la data; senza conferma la seduta resta da fare, un altro atleta resta fuori e alla conferma la data entra in `doneDates` solo per quell’occorrenza (una ricorrenza resta aperta sulle altre date), con la voce `assistant.write` nel registro; se l’evento non c’è più o non cade più in quella data la conferma risponde `409` (`assistant-calendar-changed`). Prove in `test/assistant-calendar-done.test.js`.
- **Seduta saltata in una data**: `skippedDates` sull’evento (date vere, senza doppioni, al massimo quattrocento, come `doneDates`, e una data saltata non resta tra le fatte) e `skipped` sull’occorrenza di `occurrencesIn` (con `done` falso); `reminderStages` e `remindersBetween` saltano le occorrenze saltate, quindi niente promemoria, avvio né sollecito. `POST /api/calendar/events/skip` (atleta e staff, `{ id, date, skipped }`, predefinito `skipped: true`) salta o toglie «saltata» solo in quella data senza toccare la ricorrenza né la seduta d’origine, toglie la data dalle fatte, scrive `calendar.skip` nel registro e risponde `503` rimettendo tutto se il salvataggio non riesce; `POST /api/calendar/events/done` risponde `409` (`calendar-skipped`) su una data saltata, e `request_calendar_done` rifiuta una seduta saltata e alla conferma risponde `409` (`assistant-calendar-changed`) se nel frattempo è stata saltata. `extras-calendar.js` segna l’occorrenza come «saltata» nel chip, nell’elenco e nei prossimi impegni, con «Salta» (solo per una seduta che si ripete) e «Togli saltata»; per una seduta saltata «Fatta» non compare e i dati dell’occorrenza restano quelli di prima. Prove in `test/calendar-skip.test.js`.
- **Promemoria di idratazione**: `engagement.js` `hydrationConfig(athlete)` legge `hydrationReminder` dell’atleta (predefinito `{ enabled: true, time: '20:00' }`), `cleanHydration(body)` valida ora `HH:MM` e interruttore booleano, e `hydrationReminder({ athlete, today, hour, minute, goalMl, gotMl, sent })` decide l’avviso `hydration` (`key: 'hydration:<data>'`): arriva all’ora scelta o dopo, una volta al giorno, se l’atleta è sotto l’obiettivo (`gotMl < goalMl`) e non l’ha spento. `operational-day.js` `hydrationGoal({ weight, base, targetKcal })` calcola l’obiettivo (33 ml/kg arrotondati a 50, più 100 ml per 100 kcal di carico, fra 2 e 4,5 L) e `extras.js` lo usa anche nel Diario. `GET`/`POST /api/me/hydration-reminder` (solo atleta; staff `403`, senza sessione `401`, ora o interruttore sbagliati `400`) salva la scelta con `persist` e la conserva in `preserveAthlete` (un salvataggio stato non la inventa, `sanitizeNewAthlete` la toglie). `runHydrationReminders(now)` in `server.js` (chiamato da `runScheduledWork`, riportato in `hydrationNudges`) calcola l’obiettivo del giorno (schema approvato di oggi o della settimana, `hydrationDayTarget`), somma l’acqua registrata oggi e invia con `pushNotificationTo('hydration', …)` (Web Push se attivo), segnando `reminderSent['hydration:<data>']`. Nel Profilo `extras.js` il riquadro «Promemoria di idratazione» ha `#xHydrationTime`, `#xHydrationEnabled` e «Salva promemoria»; l’avviso in app è toccabile (`extras-channels.js` `n.kind === 'hydration'`) e il tocco apre il Diario su `#xHydrationCard` (`extras-assistants.js`, e `app.js` per il Web Push con `hydration: 'diario'`). Prove in `test/hydration-reminder.test.js`.
- **Confronto di due settimane del piano**: `pastWeeks(a)` in `coaching.js` elenca le settimane passate registrate in `planHistory` (le sole voci con `plan.week`, dalla più recente); `weekCompare(current, past)` confronta la settimana corrente (`planSnapshot(state, a)`) con una passata e, per ognuno dei sette giorni e ogni pasto con lo stesso nome, dice gli alimenti aggiunti, tolti o cambiati (`action`, `food`, `before`, `after`), applicando `overrides`; i giorni uguali restano `same` senza pasti, `count` zero senza differenze e nessun piano viene modificato. Nella scheda Piano `extras.js` il riquadro «Confronta con una settimana passata» ha la tendina «Settimana passata da confrontare» (versione, data e motivo) e mostra affiancate, in due colonne, la settimana passata (alimenti tolti o cambiati) e quella corrente (aggiunti o cambiati); senza una settimana passata dice «Nessuna settimana passata registrata: niente da confrontare», una settimana uguale dice «Nessuna differenza», e il cambio della tendina ridisegna solo il risultato (`#xCompareResult`, `aria-live="polite"`), in sola lettura. Prove in `test/week-compare.test.js`.
- **Pesi in CSV**: `exportCsv(log, { from, to })` in `health.js` compone il file del periodo scelto (`AAAA-MM-GG`, estremi compresi) con intestazione `data,peso,sonno,energia,fc_a_riposo` e una riga per check-in ordinata per data, senza cambiare i check-in; celle di testo tra virgolette (formule protette con `'`), valori numerici arrotondati e celle vuote se mancanti, le attività importate (`author` `upload` o `activity`) restano fuori e `count` zero senza check-in. `GET /api/weights-export?from=AAAA-MM-GG&to=AAAA-MM-GG` (solo atleta) risponde `text/csv` con `Content-Disposition` `fuel-coach-pesi-<dal>_<al>.csv`, legge solo i `log` dell’atleta della sessione e non tocca l’archivio; periodo mancante, sbagliato o rovesciato `400`, nessun check-in `404` («nessun check-in nel periodo scelto: niente da esportare»), staff `403`, senza sessione `401`. Nella scheda Salute `extras.js` il riquadro «Esporta pesi» ha le date Dal e Al (predefinite inizio mese e oggi) e il pulsante «Esporta pesi CSV», che chiede il file con il token dell’atleta, lo scarica e dice quanti check-in sono; l’errore del server si mostra come avviso. Prove in `test/weights-export.test.js`.
- **Diario in CSV**: `exportCsv(entries, { month })` in `diary.js` compone il file del mese scelto (`AAAA-MM`) con intestazione `data,pasto,alimento,grammi,calorie,proteine,carboidrati,grassi` e una riga per voce ordinata per data, senza cambiare le voci; celle di testo tra virgolette (virgolette raddoppiate, formule protette con `'`), grammi vuoti se mancanti e `count` zero senza voci. `GET /api/diary-export?month=AAAA-MM` (solo atleta) risponde `text/csv` con `Content-Disposition` `fuel-coach-diario-<mese>.csv`, legge solo il `foodLog` dell’atleta della sessione e non tocca l’archivio; mese mancante o sbagliato `400`, nessuna voce `404` («nessuna voce nel mese scelto: niente da esportare»), staff `403`, senza sessione `401`. Nel Diario `extras.js` il riquadro «Esporta il diario» ha il mese (predefinito quello corrente) e il pulsante «Esporta CSV», che chiede il file con il token dell’atleta, lo scarica e dice quante voci sono; l’errore del server si mostra come avviso. Prove in `test/diary-export.test.js`.
- **Attività**: `get_activities` (scope `activities:read`) legge le ultime attività dell'atleta in un intervallo (gli ultimi trenta giorni se manca; con la sola data iniziale o finale completa trenta giorni dall'altra parte) con data, tipo, durata in minuti, carico e fonte, senza gli altri campi, i file GPX, gli allegati, le note né attività di altri atleti, e non scrive niente; con il solo `activities:read` non si chiede nel diario.
- **Esiti**: `requestOutcomesForAccess` conta dall'archivio le richieste di scrittura di un accesso per stato (confermate, rifiutate, ritirate e in attesa), solo numeri senza il contenuto; `accessWithLimits` le porta su `outcomes` di ogni accesso e il riquadro «Accessi per assistenti» le mostra; il numero di richieste in attesa resta quello del tetto.
- **Interfaccia**: `extras-assistants.js` aggiunge in Diario il riquadro «Assistenti esterni» con le richieste da confermare o rifiutare (anteprima anche del piano gara: campi cambiati e nuovi rifornimenti) e il riquadro «Accessi per assistenti» (nome, scope, consenso, token mostrato una sola volta, scadenza, tetto giornaliero MCP scelto fra 100, 500 e 2000, client MCP dichiarato con `initialize`, Sospendi/Riattiva, revoca); la conferma applica anche `raceStrategies`.
- **Tetto delle richieste in attesa**: creando un accesso si sceglie anche il tetto delle richieste di scrittura in attesa fra 10, 20 e 50 (`pendingLimit`; predefinito 20 e un accesso creato prima mantiene 20); `cleanPendingLimit` lo ripulisce, `createRequest` lo applica a quell'accesso con `429` e `Retry-After` (`assistant-pending-limit`), la rotazione lo conserva e `accessWithLimits` porta `pendingLimit`, `pendingCount` e `pendingRemaining`, che il riquadro «Accessi per assistenti» mostra; l'elenco del riquadro offre la scelta fra 10, 20 e 50 e la creazione manda `pendingLimit`. Prove in `test/assistant.test.js` e `test/assistant-http.test.js`.
- **Conferma a scelte**: nel riquadro «Assistenti esterni» ogni richiesta in attesa ha una casella (`data-assistant-pick`) e due pulsanti, «Conferma scelte» e «Rifiuta scelte», che chiamano una dopo l’altra `/api/assistant/request/confirm` o `/api/assistant/request/reject` per le sole richieste segnate (`decideSelected` in `extras-assistants.js`): ognuna entra con la sua anteprima e la sua voce nel registro, una già decisa o scaduta non ferma le altre e il tocco dice il perché (`richiesta già decisa` oppure `la richiesta è scaduta o si è chiusa con l’accesso`), e senza caselle segnate dice di segnarne almeno una. Prove in `test/assistant-batch.test.js`.
- **Accesso senza uso**: `idleAccesses` (scope pure) trova gli accessi attivi senza uso da almeno trenta giorni (`IDLE_NOTICE_DAYS = 30`), contando dall’ultimo uso o dalla creazione se non è mai stato usato; un accesso sospeso, revocato, ruotato o scaduto non c’è. `runIdleReminders` (`routes/assistant.js`) fa nascere un avviso `assistant-idle` per l’atleta (in app e Web Push se attivo) con il nome dell’accesso e l’ultimo uso (`idleNoticeText`), una volta per attesa (il controllo guarda `accessId` e `idleSince`, cioè ultimo uso o creazione): usarlo di nuovo, revocarlo, ruotarlo o farlo scadere non manda altri avvisi e il tocco apre il riquadro «Accessi per assistenti». Il lavoro periodico lo chiama accanto a `runPausedReminders`. Prove in `test/assistant-idle.test.js`.
- **Avviso delle chiamate in errore**: `ERROR_NOTICE_CALLS = 3` e `errorCallsOn(access, from, to)` in `assistant.js` contano le chiamate in errore dell’accesso in un giorno italiano (una respinta per il tetto, `cap`, non conta); `notifyCallErrors` in `routes/assistant.js` fa nascere un avviso `assistant-errors` per l’atleta quando arriva la terza, con il nome dell’accesso e lo strumento dell’ultimo errore, una volta per accesso al giorno. `extras-channels.js` rende toccabile l’avviso, `extras-assistants.js` e `applyPushTarget` in `app.js` aprono il riquadro «Accessi per assistenti». Prove in `test/assistant-errors.test.js`.
- **Lista della spesa**: lo scope `shopping:read` e lo strumento `get_shopping_list` leggono la lista della spesa dell’atleta in una settimana (`week`, AAAA-MM-GG; senza, quella corrente, dal lunedì alla domenica) con nome, quantità, unità, reparto e `bought`. Già comprato vuol dire che l’alimento (`foodId`) è nel diario dell’atleta (`foodLog`) in un giorno della settimana richiesta fino a oggi; restano fuori la lista di altri atleti, le note, i prezzi e i dati di salute, e non scrive niente. Prove in `test/assistant-shopping.test.js`.
- **Registro delle chiamate**: `recordCall` e `publicCalls` (`CALL_LOG_MAX = 20`) in `assistant.js` segnano sull’accesso le ultime venti chiamate MCP (ora, strumento, esito `ok`/`cap`/`error`, senza argomenti né dati letti), lette dall’archivio; oltre venti restano le più recenti, una respinta per il tetto non nasconde le altre e revoca e rotazione chiudono il registro (`calls = []`). `routes/assistant.js` segna ogni `tools/call` (anche respinta per il tetto al minuto, al giorno o in attesa, senza consumare i tetti) e `extras-assistants.js` le mostra in «Accessi per assistenti» con il filtro per esito (tutte, riuscite, rifiutate per il tetto o in errore, per accesso, in memoria: si azzera ricaricando l’app, non tocca l’archivio, lavora sulle ultime venti chiamate e senza chiamate per l’esito scelto dice «Nessuna chiamata con questo esito»). Prove in `test/assistant-calls.test.js` e `test/assistant-call-filter.test.js`.
- **Confronto delle versioni**: `raceVersionDiffs(plan)` e `raceRowText(row)` in `product.js` confrontano il piano gara approvato con le copie di `history`: campi cambiati prima → dopo e rifornimenti per minuto aggiunti, tolti o cambiati, ognuno con la versione in cui è entrato; una versione uguale dà `same` («Senza novità») e il confronto non scrive niente. `raceVersionList` in `extras-product.js` mostra il riquadro «Versioni del piano · confronto con quella prima» nella schermata del piano gara approvato (non per una bozza). Prove in `test/race-versions.test.js`.
- **Check-in mancante**: `engagement.checkinGap` (`CHECKIN_GAP_DAYS = 7`, con `lastCheckinDay`) decide l’avviso per chi non fa un check-in da sette giorni: serve il consenso ai dati di salute, almeno un check-in passato (le attività importate non contano) e nessun invito negli ultimi sette giorni (`reminderSent['gap:<data>']`); dopo un check-in l’attesa riparte da capo. `runCheckinGapReminders` in `server.js` lo chiama nel lavoro periodico, segna `reminderSent` e invia con `pushNotificationTo` (in app e Web Push se attivo); `extras-channels.js` rende toccabile l’avviso, `extras-assistants.js` e `applyPushTarget` in `app.js` aprono la scheda `salute` sul check-in (`#xCheckinCard`). Prove in `test/checkin-reminder.test.js`.
- **Segna tutte come lette**: `POST /api/notifications` con `{ all: true }` (solo atleta) segna come lette le sole notifiche non lette dell’atleta collegato e risponde `{ ok: true, marked }` con quante ne ha toccate (zero senza salvare se non ce ne sono); le già lette restano, quelle degli altri non si toccano e nessuna si cancella. In `app.js` la scheda «Notifiche dal coach» ha il pulsante «Segna tutte come lette» (`data-notif-read-all`), dice quante da leggere o «tutte lette», e senza non lette il tocco dice «Nessuna notifica da segnare come letta»; lo stesso pulsante è nell’elenco «Avvisi» di `extras-channels.js`. Prove in `test/notifications-read-all.test.js`.
- **Solo da leggere**: nell’elenco delle notifiche dal coach dell’atleta l’interruttore «Solo da leggere» (`data-notif-unread`) vive solo in memoria (`UI.notifUnreadOnly` in `app.js`, letto da `extras-channels.js` con `FC.getNotifUnreadOnly`): mostra soltanto le non lette e dice quante sono («N notifiche da leggere»), spegnendolo tornano tutte, non cancella niente, non tocca le notifiche degli altri e si azzera ricaricando l’app; senza non lette dice «Nessuna notifica da leggere». Prove in `test/notifications-unread-filter.test.js`.
- **Elimina lette**: `POST /api/notifications` con `{ removeRead: true }` (solo atleta) toglie dall’archivio le sole notifiche già lette dell’atleta collegato e risponde `{ ok: true, removed }` con quante ne ha tolte (zero senza salvare se non ce ne sono); le non lette restano, quelle degli altri non si toccano e il thread dei messaggi non cambia. In `app.js` la scheda «Notifiche dal coach» ha il pulsante «Elimina lette» (`data-notif-remove-read`), toglie in locale le proprie lette e senza lette dice «Nessuna notifica letta da eliminare»; lo stesso pulsante è nell’elenco «Avvisi» di `extras-channels.js`. Prove in `test/notifications-remove-read.test.js`.
- **Conteggio non lette nella barra**: nella barra delle schede dell’atleta (`tabbar` in `extras.js`) la scheda «Messaggi» porta accanto il numero delle notifiche dal coach ancora da leggere (`unreadNotifFor`, solo `n.to === atleta && !n.read`): si ricalcola a ogni disegno, si aggiorna quando ne arriva una o quando viene segnata letta e senza non lette sparisce; il numero è `<span class="count">` con lo stile `.athlete-nav button .count` in `index.html`. Prove in `test/notifications-tab-count.test.js`.
- **Esiti di lettura al coach**: nel riquadro «Notifiche recenti» (`renderGruppi` in `app.js`) ogni invio a un gruppo raggruppa le notifiche per invio (`notifBatches`: stessa ora, gruppo e testo) e conta destinatari (`count`) e letti (`read`); `notifReadText` scrive «N di M letti» (al singolare «letto») e si aggiorna quando gli atleti leggono, senza cambiare con le notifiche di altri invii; le notifiche senza gruppo restano «letto» o niente. Prove in `test/group-notif-reads.test.js`.
- **Apri il messaggio dalla notifica**: nell’elenco «Avvisi» (`extras-channels.js`: `n.kind === 'message'` in `openable`, testo ancora accorciato) e nella scheda «Notifiche dal coach» (`notificationsCard` in `app.js`) un avviso di messaggio si tocca (`data-notif-open`); in `extras-assistants.js` il tocco lo segna letto (POST `/api/notifications { id }` solo se non letto: un avviso già letto si apre senza riscrivere niente), apre la scheda «Messaggi» (`setThemeTab('messaggi')`) e porta al thread con il coach (`[data-msg-card]` in `athletePane`); gli avvisi degli assistenti e del check-in restano come sono e il thread dei messaggi non cambia. Prove in `test/notif-open-message.test.js`.
- **Mostra chi ha letto l’invio**: nel riquadro «Notifiche recenti» del coach il tocco su un invio a un gruppo (`data-notif-batch` con la chiave dell’invio in `renderGruppi`) apre l’elenco degli atleti del gruppo (`openNotifBatch` in `app.js`) con «letto» o «non letto» per ciascuno (`notifBatchBody`, `data-notif-batch-count`); il numero in alto resta «N di M letti» (`notifReadCount`) e si aggiorna quando gli atleti leggono (`syncNotifBatch` a ogni disegno, solo a riquadro aperto), l’apertura non cambia il gruppo né le notifiche e un destinatario senza atleta resta «Atleta non più presente». Prove in `test/notif-batch-detail.test.js`.
- **Programma un messaggio al gruppo**: nel riquadro per scrivere al gruppo (`notifyGroupModal` in `app.js`) si scelgono data e ora di invio (`#grpNotifDate`, `#grpNotifTime`); con data e ora il messaggio resta programmato (`scheduledNotifs` in `state`, istante `at` da `comms.js` `stamp` in `Europe/Rome`) e parte da solo nel giro periodico (`runScheduledGroupMessages` in `server.js`), creando le notifiche solo allora e comparendo tra le notifiche recenti; prima dell’invio la scheda del gruppo mostra «Programmati» con «Annulla programmazione» (`data-group-sched-cancel`, `POST /api/notify-group/cancel`), che toglie il messaggio senza lasciare notifiche; senza data il messaggio parte subito come prima; data o ora mancanti o non valide rispondono `400`. Prove in `test/group-message-schedule.test.js`.
- **Ritira le notifiche non lette di un invio**: nel riquadro «Notifiche recenti» del coach ogni invio a un gruppo ha «Ritira non lette» (`data-notif-withdraw` con la chiave dell’invio, `notifBatchKey` in `app.js`); il server (`POST /api/notify-group/withdraw` in `server.js`, solo staff) toglie le sole notifiche non lette di quell’invio — stesso gruppo, stessa ora di creazione e stesso testo (`wOfSend`) — dice quante ne ha tolte (`removed`), quelle già lette restano, gli altri invii non si toccano e il thread dei messaggi non cambia; senza non lette da ritirare risponde `removed: 0` senza salvare e il riquadro dice «Nessuna notifica non letta da ritirare», mentre un invio non indicato risponde `400`. Prove in `test/group-notif-withdraw.test.js`.
- **Filtro «Notifiche recenti» per gruppo (5.117.0)**: nel riquadro del coach (`renderGruppi` in `app.js`) il selettore «Gruppo» (`data-notif-group-filter`, «Tutti i gruppi» più un’opzione per gruppo) filtra gli invii con `notifRecentBatches(notifs, notifGroup)`: prima il gruppo scelto (vuoto = tutti, comprese le notifiche senza gruppo), poi al massimo gli ultimi venti invii dal più recente, così gli invii più vecchi di un gruppo si vedono anche fuori dagli ultimi venti in tutto; senza invii per quel gruppo dice «Nessuna notifica inviata di recente a questo gruppo» e se il gruppo scelto non c’è più si torna a Tutti. Il filtro vive solo in memoria (`UI.notifGroupFilter`), si azzera ricaricando l’app, il fuoco resta sul selettore e non cancella né salva niente. Prove in `test/group-notif-filter.test.js`.
- **Conteggio non lettori sull’ultimo invio (5.118.0)**: sulla scheda di ogni gruppo (`renderGruppi` in `app.js`) la riga «Ultimo invio» (`data-group-last-send`, con testo e data) mostra quanti non l’hanno ancora letto (`notifUnreadText`: «2 da leggere» / «tutto letto», pastiglia `ok` a lettura completa); l’ultimo invio è quello con l’ora di creazione più recente del gruppo (`notifLastGroupBatch`, a pari ora l’ultimo nell’elenco; altri gruppi e notifiche senza gruppo fuori, senza invii nessuna riga, i programmati non ancora partiti non contano) e il tocco riusa `data-notif-batch` per aprire «Chi ha letto l’invio». Prove in `test/group-last-send-unread.test.js`.
- **Reinvio dello stesso messaggio al gruppo (5.119.0)**: in «Notifiche recenti» ogni invio a un gruppo ha «Reinvia» (`data-notif-resend` in `app.js`); la conferma (`resendNotifModal`) mostra testo, membri attuali e canali già scelti (`notifChannelsLabel`), poi `POST /api/notify-group/resend` (solo staff) crea un nuovo invio con testo, tipo e canali letti dall’invio originale in archivio — stesso gruppo, stessa ora, stesso testo, mai dal client — ai membri attuali, salvando le notifiche in app prima delle copie esterne; il vecchio invio e i suoi esiti restano. I canali scelti sono registrati in `meta.channels` a ogni invio, immediato (`deliverGroupMessage`) e programmato (`runScheduledGroupMessages`), con `groupChannelsChosen` (senza scelta esplicita vale l’email degli invii email; elenco esplicito vuoto = solo app); per gli invii vecchi senza `meta.channels` il reinvio usa solo app, o email per gli invii email, e la conferma dice che i canali esterni non sono registrati. Invio non indicato `400`, invio assente o gruppo eliminato `404`. Prove in `test/group-notif-resend.test.js`.
- **Avviso al coach quando tutti hanno letto (5.120.0)**: quando l’ultimo atleta segna letto un invio a un gruppo (singola lettura o «Segna tutte come lette», `POST /api/notifications` in `server.js`), `groupAllReadNotices` crea una sola notifica `group-read` per il coach («Tutti hanno letto «…» · Gruppo», `meta.group/batchCreated/batchText`, copia Web Push dopo il salvataggio riuscito); niente doppioni alla rilettura, niente per gli invii ritirati (il ritiro segna `meta.withdrawn` sulle lette che restano) né per i programmati non partiti (non hanno notifiche). In Gruppi la scheda «Avvisi letture» (`data-group-read-notice` in `app.js`, ultimi dieci) mostra gli avvisi e il tocco apre «Chi ha letto l’invio» con la chiave ricostruita dai `meta`. Prove in `test/group-all-read-notice.test.js`; conteggi aggiornati in `test/notifications-read-all.test.js` e `test/notifications-remove-read.test.js`.
- **Codici carboidrati 72h + EA (5.135.0, gap Hexis)**: `carb-codes.js` puro, card atleta dopo pasti rimanenti; EA fasce solo con leanMass BIA, altrimenti kcal/kg peso etichettato. Prove in `test/carb-codes.test.js`.
- **Piano fueling seduta/gara (5.134.0, gap EatMyRide)**: `fueling-plan.js` puro (durata/carico → g/h, cap tolleranza prove sintomi<=3, liquidi 80% tasso sudore, sodio, scaletta 20 min, unità prodotti, pre/post g/kg); card in Allenamenti (`extras-coaching.js` fuelingPlanCard). Prove in `test/fueling-plan.test.js`. Avvisi durante sul Garmin restano fuori (serve data field).
- **Avviso di prova push (5.133.0, gap FoodCoach 3)**: `POST /api/push/test` solo proprie sottoscrizioni, ritardo 0–60 s, una prova al minuto, notifica in-app kind test; pulsante «Avviso di prova tra 15 s» in `extras-channels.js`. Prove HTTP in `test/push-test.test.js`. Resta la prova reale Filippo su iPhone Home/iOS 16.4+ ad app chiusa.
- **Pilota/isolamento (5.132.0, gap FoodCoach 6)**: prova isolamento atleta su rotte principali + stato senza altri atleti (`test/isolation-proof.test.js`); metriche pilota staff con tasso attività, mediana diario, giorni adattati, focus scelti; `Docs/COMMERCIAL.md` e `Docs/PILOT.md` aggiornati. Restano a Filippo: modello commerciale, hosting sempre acceso/monitoraggio, DPIA, pagamenti, supporto, reclutamento.
- **Focus e medaglie (5.131.0, gap FoodCoach 5)**: `product.js` puro `FOCUS`/`focusProgress`/`medals` da dati veri (proteine 1,6 g/kg solo con peso presente), rotta atleta `POST /api/product/focus`, payload product con focus+medaglie, scheda «Focus e medaglie» in `extras-product.js`. AI coach = assistente esistente con chiavi utente, nessun costo aggiunto. Prove pure e HTTP in `test/focus-medals.test.js`.
- **Contenuti performance (5.130.0, gap FoodCoach 4)**: `recipes.js` `performanceRecipes()` 36 piatti base per contesto (pre/post/recupero/vigilia/carico/leggero) da alimenti catalogo, nomi dagli ingredienti, macro calcolati; catalogo 26→62 ricette, seed idempotente negli impianti esistenti; alimenti 221/221 completi misurati. Prove in `test/content-library.test.js`. Il fossato contenuti FoodCoach (1500+ ricette chef, 3M alimenti) resta un lavoro editoriale, non di codice.
- **Registrazione lampo (5.129.0, gap FoodCoach 2)**: `product.js` puro `mealForHour`/`quickChips` (preferiti+recenti, ultima dose per data)/`yesterdayMeal`; UI in `extras-product.js` chip un tocco, «Come ieri» con voci/kcal, pasto preselezionato dall'ora; handler `quick-chip`/`come-ieri` sulla stessa rotta diary con coda offline. Prove pure e HTTP con mediana misurata in `test/quick-log.test.js`. Foto/voce e mediana reale su telefono restano.
- **Carico automatico da seduta sincronizzata (5.128.0, gap FoodCoach 1)**: `activity-load.js` puro (`classifyDay` durata/TSS/calorie/gara, `autoLoadDecision` solo in salita) applicato in `saveSyncedActivities` per ogni fornitore: cambio carico con `changeLoad`, `sessionChanges` con `by:'sincronizzazione:<provider>'`, notifica atleta, rollback su salvataggio fallito, `autoLoad` nel risultato; interruttore atleta `POST /api/athlete/auto-load` + checkbox in scheda pasti rimanenti. Prove pure e HTTP (upload CSV 200 min → carico molto, proposta sessione) in `test/activity-load.test.js`. Resta la prova su account reali Strava/Intervals/Garmin e i fornitori Wahoo/TrainingPeaks/JOIN.
- **Coda staff su scala (5.127.0, FC-P1-5)**: `product.attention` segnala anche proposta pasti rimanenti rifiutata oggi con scarto; prova sintetica 200 atleti in `test/attention-queue-load.test.js` (motivi spiegati, priorità crescente, ordine deterministico, <1 s).
- **Lista spesa aggregata gruppo (5.126.0, FC-P3-2)**: `nutrition.groupShoppingList` somma i membri (settimana o `index` singolo, allergeni dichiarati per atleta), `GET /api/groups/shopping?groupId=&index=` solo staff con testo copiabile; UI in Gruppi «Lista spesa gruppo» con periodo, allergeni, quantità per reparto e copia. Prove in `test/group-shopping.test.js`.
- **Piano collettivo gruppo con eccezioni (5.125.0, FC-P3-1)**: `POST /api/groups/plan` (staff con `plans:write` effettivo, coach escluso dalla dieta, admin incluso) anteprima senza scrivere (`rows` con schema attuale/modalità/changed) e conferma con `excludeIds`: applica `week[index]=schemeId` + modalità manuale ai soli membri non esclusi, notifica in app ai soli cambiati, rollback completo su salvataggio fallito, audit `groups.plan`. UI in Gruppi: pulsante «Piano collettivo» (solo `plans:write`), modale giorno/schema, anteprima differenze con checkbox eccezioni, conferma. Prove in `test/group-plan.test.js`.
- **Promemoria automatico ai non lettori (5.124.0, FC-P1-1)**: `runGroupUnreadReminders` nel giro periodico (`runScheduledWork`, anche sveglia cron): invii gruppo `message`/`email` più vecchi di 4 ore (`FC_GROUP_REMINDER_MINUTES` per le prove) e più giovani di 7 giorni, non ritirati, senza `meta.remindedAt`; sollecito `group-reminder` una-tantum ai soli non lettori, mai 22–7 Europe/Rome (`FC_GROUP_REMINDER_FORCE=1` solo prove), salvataggio prima di Web Push e copie esterne sui canali registrati dell'invio, rollback completo su salvataggio fallito, esito in `report.groupReminders`; riga «Notifiche recenti» con «promemoria ai non lettori inviato». Prove in `test/group-unread-reminder.test.js`.
- **Pasti rimanenti, seconda fetta (5.123.0)**: cambio seduta di oggi registrato in `athlete.sessionChanges` (ultimi 60, da `POST /api/athlete/training` e dalla rotta assistente piano, con rollback) e trigger della proposta anche senza diario: `operationalDay.targetKcal` segue il carico vero di oggi (`schemeTargetKcal` resta quello dello schema), `planDeviation = plannedTotal - targetKcal` si somma allo scarto diario senza doppioni, proposta con `source:'sessione'`, `diaryDeviation`/`planDeviation` dichiarati. Vista coach in scheda atleta tab Piano (`operationalCoachCard` in `app.js`): obiettivo/pianificate/registrate, cambio seduta, stato proposta, conferma/rifiuto per l'atleta e annullamento dalla stessa rotta (azione con `athleteId`, `by` registrato), storico ultimi 7 adattamenti; `product.attention` segnala seduta cambiata oggi e adattamento confermato. Prove in `test/remaining-meals.test.js` (trigger puro, HTTP cambio carico→proposta→conferma coach→coda, statica vista coach).
- **Pasti rimanenti adattivi, prima fetta (5.122.0, backlog 09–11)**: `operational-day.js` è la logica pura condivisa server/client. `operationalDay` costruisce il giorno operativo (data `Europe/Rome`, carico, schema effettivo manuale/automatico dai predefiniti, obiettivo, pasti pianificati scalati come `computeDay` con sostituzioni, diario per fascia canonica con alias degli schemi, origine dei numeri); `remainingMealsProposal` ridistribuisce lo scarto dei pasti già fatti (soglia tarata su simulazioni 1800–3900 kcal: maggiore tra 100 kcal e 4% dell'obiettivo; pasto saltato conta come scarto) sui pasti rimanenti in proporzione alle kcal, tetti per tipo (principali 25%, spuntini 35%, pre/durante/post attività 15% con `mealKind` fueling protetto), pavimenti principali max(300, 50% pianificato) e spuntini 120 kcal, soffitti 150%/175%, residuo esplicito oltre 20 kcal; regole in `RULES`/`thresholdKcal`. Rotte in `routes/product.js`: `GET /api/product/operational-day` e `POST /api/product/remaining-meals` (`confirm`/`reject`/`undo`, solo oggi o passato); alla conferma il server ricalcola dal diario vero e registra in `athlete.remainingAdjustments` (ultimi 60), diario e piano assegnato intatti. Scheda atleta «Pasti rimanenti di oggi» in `app.js` (`remainingMealsCard`, `data-remaining-meals`), modulo in `index.html`/`sw.js`. Soglie tarate su simulazioni, da confermare col responsabile nutrizionale sui dati reali; trigger cambio seduta e vista coach arrivati in 5.123.0; resta l'approvazione staff preventiva come scelta di prodotto. Prove in `test/remaining-meals.test.js`.
- **Giro UI/UX e design (5.121.0)**: bersagli tattili già a 44 px per `.btn.sm`, schede, pillole canali, `tab-mini`, navigazione e pulsanti icona (verificati, non toccati; resta compatta solo la griglia alimenti). Annunci ai lettori di schermo: regione viva `#navUnreadLive` per il conteggio non lette in Posta (annuncia solo i cambiamenti, etichette di navigazione con il significato del numero), `aria-live` su «Chi ha letto l’invio» con aggiornamento solo se il contenuto cambia, esiti già nei toast `role="status"`. Contrasto: oro chiaro scurito a `#855200` (5,04:1 sul suo sfondo tenue, prima 4,00:1) e `FCTheme.warnings` controlla ora i token derivati e i colori di avviso (oro, rosso, verde, testo secondario, pulsanti, menu) in tema chiaro e scuro sopra 4,5:1; tavolozza di casa senza avvisi. A 320 px: `.list-row>.grow` e titoli scheda con `overflow-wrap:anywhere`, pulsanti nelle righe con `max-width:100%`. Stati vuoti: «Avvisi letture» sempre visibile con spiegazione, «Nessuna programmazione per questo gruppo». Prove in `test/ui-ux-pass.test.js`; suite browser Docker non eseguita in questo ambiente.
- **Messaggi ai gruppi, regole del controllo a tappeto (5.116.0)**: le copie esterne di un invio a un gruppo escono solo verso chi ha acceso quel canale in «Canali e notifiche» (`groupExternalChannels` legge `contact.pref`, come le comunicazioni programmate; `channels.deliverMany` accetta `channelsFor` destinatario per destinatario); un’ora di invio passata da più di due minuti risponde `400 l’ora scelta è già passata`; un messaggio programmato crea le notifiche in app, toglie la programmazione e **salva** prima di mandare le copie esterne (un salvataggio fallito rimette tutto e non esce niente); una programmazione senza il suo gruppo si toglie subito (`pruneScheduledNotifs`, chiamata dalla rotta di eliminazione, dal salvataggio per differenza, da quello intero e dal giro periodico); l’ora scelta si calcola in `Europe/Rome` (`comms.js` · `stamp`), non nel fuso del processo. Difetti F-069–F-073 in `audit/FINDINGS.md`.
- **Prove**: `test/assistant.test.js` (logica pura, esiti delle richieste per accesso, riquadro), `test/assistant-http.test.js` (HTTP/MCP: scope, conferma, registro, revoca, isolamento fra atleti, persistenza, lettura e cambio del piano gara, esiti per accesso), `test/assistant-expiry.test.js` (scadenza di accessi e richieste in attesa, rotazione, avvisi, conferma `409` di una richiesta scaduta) e `test/assistant-daily.test.js` (tetto giornaliero, `Retry-After` fino alla mezzanotte, rinnovo, isolamento fra accessi e avviso al 90% una volta al giorno) e `test/assistant-client.test.js` (nome e versione del client MCP da `initialize`, salvataggio anche a ultimo uso recente, accorciamento, riquadro e rotazione) e `test/assistant-pause.test.js` (sospensione con `401`, archivio intatto, richieste in attesa, riattivazione, revoca e rotazione su un accesso sospeso) e `test/assistant-calendar.test.js` (calendario dell'atleta nell'intervallo, evento per tutti, ricorrenze, altri atleti e altri allenamenti fuori, note/luogo/carico fuori, sole letture) e `test/assistant-checkins.test.js` (check-in dell'atleta nell'intervallo, ultimi quattordici giorni, altri atleti, note/esami/visite fuori, sole letture) e `test/assistant-activities.test.js` (attività dell'atleta nell'intervallo, ultimi trenta giorni, altri atleti, GPX/allegati/note fuori, sole letture) e `test/assistant-calendar-write.test.js` (richiesta di evento, anteprima, senza conferma o con rifiuto il calendario non cambia, altro atleta fuori, registro, errori e scope) e `test/assistant-tests.test.js` (test dell'atleta nell'intervallo, ultimi centottanta giorni, altri atleti, referti/allegati/note/visite fuori, sole letture) e `test/assistant-paused.test.js` (accesso sospeso da quattordici giorni, una volta per sospensione, riattivato/revocato/ruotato esclusi, avviso in app e tocco sul riquadro) e `test/assistant-calendar-done.test.js` (seduta segnata come fatta per identificativo e data o per data, ora e titolo, anteprima, senza conferma resta da fare, solo quell’occorrenza, altro atleta fuori, registro, errori) e `test/assistant-call-filter.test.js` (filtro delle chiamate per esito nel riquadro: ultime venti, in memoria, nessun cambio d’archivio, messaggio senza chiamate per l’esito scelto) e `test/calendar-skip.test.js` (seduta saltata in una data: ricorrenza continua, niente promemoria né solleciti, «Fatta» non la segna, togliendo «saltata» torna da fare) e `test/diary-export.test.js` (diario del mese in CSV: colonne, una riga per voce, solo il mese e l’atleta, archivio intatto, niente da esportare) e `test/assistant-idle.test.js` (accesso attivo senza uso da trenta giorni: avviso con nome e ultimo uso, una volta per attesa, esclusi sospesi/revocati/ruotati/scaduti, tocco sul riquadro) e `test/notifications-read-all.test.js` (notifiche dal coach: «Segna tutte come lette» tocca solo le non lette dell’atleta, dice quante ne ha segnate, le già lette restano e quelle degli altri non si toccano, nessuna si cancella) e `test/notifications-unread-filter.test.js` (notifiche dal coach: «Solo da leggere» mostra solo le non lette e dice quante sono, spegnendolo tornano tutte, il filtro non cancella niente, non tocca gli altri e si azzera ricaricando l’app) e `test/notifications-remove-read.test.js` (notifiche dal coach: «Elimina lette» toglie le sole già lette dell’atleta e dice quante ne ha tolte, le non lette restano, quelle degli altri non si toccano, senza lette lo dice e il thread dei messaggi non cambia) e `test/notifications-tab-count.test.js` (barra delle schede dell’atleta: il numero accanto a «Messaggi» conta solo le non lette dell’atleta, si aggiorna quando arriva o si segna letta e senza non lette sparisce) e `test/group-notif-reads.test.js` (notifiche recenti del coach: ogni invio a un gruppo dice quanti l’hanno letto di quanti destinatari, si aggiorna quando gli atleti leggono e non cambia con le notifiche di altri invii) e `test/notif-open-message.test.js` (notifiche dal coach: il tocco su un avviso di messaggio apre la scheda «Messaggi» sul thread con il coach e lo segna letto; un avviso già letto si apre senza riscrivere niente, gli avvisi degli assistenti restano come sono e il thread dei messaggi non cambia) e `test/notif-batch-detail.test.js` (notifiche recenti del coach: il tocco su un invio a un gruppo apre l’elenco degli atleti del gruppo con «letto» o «non letto», il numero in alto resta «N di M letti» e si aggiorna quando gli atleti leggono, l’apertura non cambia il gruppo né le notifiche) e `test/group-message-schedule.test.js` (messaggio di gruppo programmato: con data e ora resta in attesa e non crea notifiche, il giro periodico lo manda solo all’ora scelta, annullare lo toglie senza notifiche, senza data parte subito, date e ore sbagliate `400`) e `test/group-notif-withdraw.test.js` (ritiro di un invio a un gruppo: toglie le sole notifiche non lette e dice quante, quelle già lette restano, gli altri invii e il thread dei messaggi non si toccano, senza non lette `removed: 0`, solo staff `403` e invio non indicato `400`); del controllo a tappeto 5.116.0: `test/group-channel-prefs.test.js` (la copia esterna va solo a chi ha acceso il canale), `test/group-schedule-persist.test.js` (salvataggio fallito: il messaggio non parte e non si duplica), `test/group-schedule-timezone.test.js` (le 09:00 italiane restano tali su un server in UTC) e i casi nuovi in `test/group-message-schedule.test.js` (ora passata `400`, gruppo eliminato che porta via le programmazioni).
- **Da verificare in QA reale**: un client MCP vero (Claude o altro) collegato a `/api/mcp`, la conferma dall'app e il riavvio del server.

## Ripresa 18/12 · Condivisione verso l'app: bozza da verificare (UX-10 · ramo `agent/ux-10-share-draft`)

- **Cosa c'è**: `share.js` aggiunge `payloadOf`, `kindOf`/`kindLabel` (nota, ricetta, alimento), `draftOf`, `cleanDraft`, `visibleDrafts`, `confirmDraft` e la chiave della persona (`ownerKeyOf`: l'atleta per sé, lo staff per il proprio account, `coach` storico compreso). Rotte `GET`/`POST /api/share-drafts`, `POST /api/share-drafts/confirm` e `POST /api/share-drafts/discard` in `server.js`: ognuno vede le proprie bozze (l'amministratore tutte), conferma o scarta solo le proprie; una bozza già confermata risponde `409`, una che non c'è `404`, quella di un'altra persona `403`, senza sessione `401`; il salvataggio fallito rimette la bozza com'era (503). La bozza resta sul server (`state.shareDrafts`, aggiunta in `migrations.js`), arriva nella pagina dell'atleta (solo le sue, `athleteState`) e nel backup (`app.js` esporta e ripristina `shareDrafts`; il documento intero la riporta). Le bozze di un atleta eliminato si tolgono con l'atleta. `extras-share.js`: il riquadro offre «Crea bozza da verificare» (con la scelta del tipo), l'elenco «Bozze da verificare» con «Conferma», «Scarta» e «Copia il testo». La condivisione **non registra niente da sola**: niente pasto, ricetta o alimento nuovi finché non si conferma la bozza. Anche la lettura intera dello staff (`/api/state`) e il documento intero in scrittura seguono la stessa regola: ognuno riceve e riporta solo le proprie bozze, l'amministratore tutte (e l'elenco dell'amministratore non si taglia alle ultime 40, che è un limite per persona).
- **Prove**: `test/share-drafts.test.js` (modulo puro, visibilità e conferma, elenco dell'amministratore oltre il limite per persona, HTTP con due atleti, coach e amministratore: proprietà `403`, conferma e `409`, scarto e `404`, nessuna registrazione automatica, `401` senza sessione, lettura intera e archivio intero che non toccano le bozze altrui) e `test/browser/ci/share-drafts.spec.js` (il riquadro dalla condivisione, il consenso a 390 px davanti al riquadro, creazione, ricaricamento dal server, conferma e scarto). CI del ramo `e9a5028`: test (20), (22) e (24), coverage, secrets, roadmap, browser verde (3m 50s). CI del ramo `790897c` con la prova browser del riquadro: tutto verde, browser Chromium e WebKit in 3m 30s.
- **Resta**: il resto dei P2 di Tranche I (INT-12, UX-09, AI-05, COM-10, SCALE-03..06).

## Ripresa 17/12 · Evidenze PubMed legate ai contesti decisionali (HEALTH-04 · ramo `agent/health-04-evidence-links`)

- **Cosa c'è**: `evidence.js` (logica pura condivisa server/browser) — un'evidenza salvata ha l'identificativo stabile dal PMID (`pmid_…`), l'indirizzo PubMed si costruisce dal PMID, i collegamenti (`links`) sono `schemes`, `foods`, `recipes`, `protocols` (protocolli gara, `atleta:race_…`) e `notes` (note sull'andamento, `atleta:an_…`); `cleanStudy` ripulisce la citazione, `linkedStudies` la ritrova dal contesto, `studyTargets` dice dalla libreria a cosa è legata. Il server ripulisce `savedStudies` nel salvataggio per differenza (`applyStatePatch`, `prepare`) e nel documento intero; `statepatch.keyOf` riconosce anche le evidenze senza `id` dal PMID. Dopo un conflitto la risposta del salvataggio per differenza porta anche `savedStudies` e il client adotta la versione del server («caricata la versione salvata»), così un collegamento perdente non resta nell'interfaccia. Nell'interfaccia (`app.js`): il riquadro «Evidenze collegate» (`evidenceBlock`) con il menù per collegare un articolo salvato e «Togli», nello schema (`schemeEditor`, `planPane`), nella scheda alimento (`showFoodDetails`), nella ricetta (`extras-recipes.js`), nel protocollo gara (`extras-product.js`, `races` e `raceScreen`) e nella nota sull'andamento (`extras-governance.js`, `annotationsCard`); la libreria Evidenze dice a cosa è legata ogni citazione e permette di togliere il collegamento. La separazione dei compiti resta: il coach collega l'evidenza agli schemi senza scriverli.
- **Prove**: `test/evidence-links.test.js` (modulo puro, unione per PMID `F-064`, collegamenti e rimozione, 401/403, pulizia dei collegamenti, separazione dei compiti, conflitto fra due sessioni, percorsi statici dell'interfaccia). CI del ramo `17081d3`: test (20), (22) e (24), coverage 52s, browser Chromium e WebKit, secrets, roadmap.
- **Resta**: browser/QA reale del riquadro nelle sei schermate; HEALTH-04 è P1 di Tranche I (P2 solo con evidenza) e non tocca i registri `audit/` se non per F-064.

## Ripresa 17/12 · Centro comunicazioni: errori di canale e ripresa (NOT-06 · ramo `agent/not-06-comms-center`)

- **Cosa c'è**: `extras-comms.js` aggiunge la scheda «Errori di invio» (canale, atleta, errore, quando, da `state.comms.log`) e il pulsante «Riprova» sulle consegne fallite; rotta `POST /api/comms/queue/retry` (`routes/planning.js`): solo staff, voce `failed` → tentativi azzerati, consegna subito con `ctx.deliverQueue` (`deliverQueueEntry`), salvataggio prima dell'esito (se fallisce rimette la voce com'era e toglie l'avviso in-app), audit `comms.retry` con esito; una voce non fallita risponde 409, una che non c'è 404, senza sessione 401, l'atleta 403.
- **Prove**: `test/comms-retry.test.js` (errori in `/api/comms`, ripresa di una fallita, avviso in-app una volta, 401/403/404/409, audit). CI sul ramo da eseguire sullo SHA candidato.
- **Resta**: browser/QA reale; NOT-06 per Slack/NOT-07 e team.

## Ripresa 17/12 · Webhook Strava: cancellazioni e accesso tolto (INT-02 · ramo `agent/int-02-strava-events`)

- **Cosa c'è**: `integrations.stravaEventOf` distingue `sync` (create/update), `delete` (attività cancellata su Strava) e `disconnect` (`athlete` update con `authorized: 'false'`). Il webhook `POST /api/strava/webhook`: `delete` toglie l'attività dal diario locale (`removeStravaActivity`, solo `source: 'strava'`, con prefisso `strava_` o id nudo); `disconnect` chiude l'integrazione (`connected: false`, `revokedAt`, token buttati) anche se risulta già chiusa (`removeStravaAccess`); ogni azione salva prima di confermare (persist fallito → archivio com'era). Lo stesso evento ripetuto non cambia niente (idempotente: merge per id, filtro per id, accesso già chiuso).
- **Prove**: `test/strava-events.test.js` (cancellazione, Intervals con lo stesso numero resta, evento ripetuto, atleta non collegato, accesso tolto e token buttati), `test/strava-webhook.test.js` aggiornato (azioni di `stravaEventOf`). CI sul ramo da eseguire sullo SHA candidato.
- **Resta**: prova reale con account Strava QA (INT-02 R), token scaduto/rinnovato e revoca dal pannello; `Docs/binario-c/INT-01-matrice-servizi.md` aggiornato.

## Ripresa 17/12 · Webhook Telegram: dedup, chat privata, conferma (NOT-01 · ramo `agent/not-01-telegram-gaps`)

- **Cosa c'è**: `channels.parseTelegramUpdate` porta `updateId`; il webhook `POST /api/channels/telegram/webhook` scarta un `update_id` già visto (`state.telegramSeen`, ultimi 500), collega solo da chat privata (`/start CODICE` in un gruppo → risposta «scrivi al bot in chat privata», codice non consumato; messaggi da gruppi ignorati), salva prima di confermare (se `persist()` fallisce: 503, contatto com'era, codice ancora valido); pulsante «Scollega» in Canali e notifiche (`x-telegram-unlink` → `POST /api/channels/contact` con `telegramChatId: ''` e preferenza spenta); la finestra del codice dice quale percorso usare (webhook o «Ho inviato il codice»).
- **Prove**: `test/telegram-webhook.test.js` (dedup, gruppo, collegamento privato, persistenza), `test/binario-c-telegram-contract.test.js` (`updateId`, controlli statici di «Scollega» e guida). CI sul ramo da eseguire sullo SHA candidato.
- **Resta**: segreto webhook da fissare in ambiente (`TELEGRAM_WEBHOOK_SECRET`) prima di registrare il webhook; QA reale con bot vero; `Docs/binario-c/NOT-01-telegram-qa.md` aggiornato.

## Ripresa 17/12 · Web Push ad app chiusa (NOT-02 · ramo `agent/not-02-web-push`)

- **Cosa c'è**: `push.js` (chiavi VAPID una volta per installazione, salvate in `state.pushKeys`; cifratura aes128gcm RFC 8291 e firma ES256 RFC 8292; invio verso i soli servizi push noti; `404`/`410` tolgono la sottoscrizione), rotte `GET /api/push/key`, `POST /api/push/subscribe`, `POST /api/push/unsubscribe` in `server.js` (sottoscrizione legata alla persona della sessione; chiave privata e sottoscrizioni non escono in `/api/state`), invio su ogni notifica in-app (`sendPushForNotification`), `sw.js` con `push` e `notificationclick` (`?push=…` apre la schermata dell'ambito via `applyPushTarget` in `app.js`), pulsante «Avvisi sul telefono» in Canali e notifiche (`extras-channels.js`: il permesso si chiede al clic; su iPhone serve la schermata Home, iOS 16.4+).
- **Prove**: `test/push.test.js` (esempio RFC 8291 identico, VAPID, sottoscrizione, 404/410, sendAll), `test/push-http.test.js` (chiave, sottoscrizione, revoca che non tocca gli altri, sopravvivenza al riavvio, chiave privata mai in `/api/state`), `test/service-worker.test.js` (push e clic). CI sul ramo da eseguire sullo SHA candidato prima del merge.
- **Da verificare in QA reale** (non automatizzabile qui): notifica ad app chiusa su Chromium/Firefox e iPhone con PWA installata; `404`/`410` reale che toglie la sottoscrizione; clic che apre `?push=…` sull'ambito giusto. D-03 resta del titolare; aggiornare `Docs/binario-c/INT-01-matrice-servizi.md` quando la prova reale è fatta.

## Chiusura Tranche U · 17 dicembre 2026 (su `main`)

- **Produzione**: 5.69.3 (merge PR #30, `0880727`, deploy `dep-dchptpqvcj2c738ma61g` `live`); `/healthz` → `{"ok":true,"version":"5.69.3","ready":true}`.
- **CI**: verde sul merge (`0880727`): 8 controlli (test 20, 22 e 24, coverage, browser Chromium e WebKit in 3m 28s, secrets, roadmap, Supabase Preview). La suite browser alza il tetto delle API a 2000 con `raiseApiLimit()` (accesso admin in `beforeAll`), così la suite non prende più `429` (F-062).
- **Registri**: F-058 e F-062 chiusi con la prova davanti in `audit/FINDINGS.md`; A9 `verificato` in `audit/STATE.md`: nessun fronte aperto. F-059, F-060 e F-061 sono nell'implementazione di #29 (per ruolo, con la nota nutrizionale) e nel collaudo `Docs/mockup/verifica-tranche-u.md`; il registro dei difetti non ha righe per loro.
- **Da fare adesso**: il lavoro che resta è **prodotto**, non audit: `Docs/SENZA-EMAIL.md` §6 (collegamento Telegram guidato con token monouso, Web Push con VAPID, dominio e Resend solo se serve), poi DAY-01…06 con la validazione del professionista e il pilota. Restano le catture a 320 px e 1440 px esatti in un browser che li offra.

## Ripresa corrente · 16 dicembre 2026

- **Produzione** serve la 5.69.1. Verificare `main` e il commit live
  separatamente prima di decidere un rilascio.
- **Sviluppo** riparte da `codex/fuel-coach-ripresa`. Recuperati sicurezza,
  Diario e temi dalle PR #23 e #24, integrazioni dalla #26 e preparazione
  pilota dalla #27. Le prove sui commit precedenti sono nelle relative PR.
  Usare la CI del ramo di ripresa per verificare il candidato insieme.
- **Ambienti**. Su decisione del proprietario, usare locale e CI. Render QA
  è sospeso e Supabase QA è in pausa. FreeMilk resta una preview di
  sviluppo con commit da verificare. [Guida agli ambienti](SVILUPPO-E-ALLINEAMENTO.md#ambienti-e-quando-usarli)
- **Prossima tranche prodotto**. Chiudere DAY-01 con la matrice di
  approvazione e i limiti confermati dal professionista, poi sviluppare
  la proposta per i pasti rimanenti. In parallelo verificare la fedeltà
  di Oggi, Piano e Diario ai sei mockup con compiti identici per ruolo.
  [Specifiche e stato](binario-b/STATO.md)

## Ripresa 16/12 · porting dei prototipi UIX e del clic WebKit (ramo `agent/uix-port`)

Dopo il merge della PR #29 in `main` (`adb86a2`) e la 5.69.3 in produzione
(sonda `/healthz` verificata), su `agent/uix-port` — pubblicato fino a
`fc03870` — sono riportati dai prototipi del ramo `agent/uix-mockup-parity`
(`cde33ec`): la guardia del clic sotto aggiornamento in secondo piano (F-058,
con prova browser, asserzione statica e caso HTTP «altro atleta non
approva»), UIX-06 Console (dimensione del testo in `fc_font`), UIX-02 Agenda
(barre dei macronutrienti) e UIX-01/03/04/05 (Scrivania, Performance,
Confronto, Endurance). Le parti già corrette dalla candidata non sono state
riportate: F-059, F-060 e F-061 restano nell'implementazione di #29 (per
ruolo, con la nota nutrizionale). Registri aggiornati su questo ramo: F-058
aperto in `audit/FINDINGS.md`, A9 `difetti aperti` in `audit/STATE.md`. Da
fare: eseguire a mano da GitHub Actions i workflow CI, Coverage e Browser su
`agent/uix-port` (non partono da soli), poi la pull request del porting e il
collaudo visivo a 1440/390/320 con catture collegate e aggiornamento di
`Docs/mockup/verifica-5.69.1.md`.

I [sei mockup approvati](mockup/README.md) sono il riferimento per riprodurre il
redesign. L’indice associa ogni PNG alle schermate desktop e telefono, indica
quali elementi devono corrispondere e descrive la verifica nel browser.

## Piano e riferimenti per il lavoro

Partire dal [piano ultracompleto per agenti](PIANO-AGENTI-ULTRACOMPLETO.md),
che integra stato, competitor, sicurezza, operatività, percorso quotidiano,
integrazioni, pilota, commerciale, dipendenze e prove di accettazione. Usare
poi il [piano di completamento](PIANO-COMPLETAMENTO.md) e il
[backlog operativo](BACKLOG-COMPLETAMENTO.md) come dettaglio della tranche
temi/parità già preparata. La [PR #22](https://github.com/quadrellif90-collab/fuel-coach/pull/22)
raccoglie il collaudo iniziale e il piano. Aggiornare stato, SHA, prova
ed eventuale blocco a ogni tranche.

## Tranche A — Sicurezza SEC-01..SEC-12 · 15 dicembre 2026

- Il candidato per l'uscita è numerato 5.69.2. La versione delle risorse
  web e la cache della PWA avanzano insieme. Lo schema archivio resta v18.
- Il 16 dicembre la prova ripetibile `node scripts/verify-backup-restore.js`
  ha confermato il ripristino sintetico sul commit `492f093` in un checkout
  isolato. Restano da verificare la copia fuori progetto e i provider in QA.

- Ramo: `agent/sec-01-12`, stacked su `codex/fuel-coach-audit-5691` (`f795dea`).
  PR in bozza verso quel ramo; nessun merge su `main`, nessun deploy.
- Implementati in locale/offline: passkey con ruolo corrente e revoca;
  inviti con proprietà; gate MFA/manutenzione precoci; preset globali non
  scrivibili dall'atleta; salute atleta proprietario con consenso; D-01
  gara/decisione (vedi `Docs/DECISIONI.md`, D-01 confermata dal
  proprietario il 15 dicembre 2026);
  canali personali coerenti e contatto admin separato; connessioni con
  consenso solo atleta e sync/revoca proprietario/admin; email staff solo a
  destinatari noti con limiti/audit; backup/export admin con
  riautenticazione, minimizzazione e impronta integrità; chiavi
  integrazioni sigillate inclusa Intervals.icu; audit con esito corretto,
  persistenza eventi critici, cap 5000 e retention 365 giorni.
- Revisione indipendente PR #23 (15 dicembre 2026): nessun P0 certo;
  corretti P1 indiretti — campi atleta server-owned in patch/documento
  intero (`coachId`, contatto, consensi, integrazioni/nutrizione/oauth1),
  salute/approvazione gara non aggirabili da salvataggio stato, uso chiavi
  personali solo proprietario/admin/atleta, email con proprietà destinatario
  e limiti persistenti attore/destinatario/globale, prova email solo contatti
  noti, restore con riautenticazione e bucket sicurezza correnti preservati,
  export/backup interni minimizzati ricorsivamente, sweep chiavi legacy,
  audit protetto da flooding e meta sensibili rimossi, UI inviti/connessioni
  senza azioni vietate. Nuovo `test/sec-review-fixes.test.js`.
- Seconda revisione per cluster SEC-01..07: corretti identità storica coach
  collegata a riga staff/ruolo corrente e sessioni riverificate, letture
  chiuse da manutenzione/MFA (setup MFA resta raggiungibile), passkey che
  non salta TOTP attivo e non soddisfa da sola l'obbligo MFA, atleta nuovo
  via stato sanificato (gara/decisione/salute/test/carico-dieta secondo
  ruolo), campi dieta/carico classificati con omissione/null non distruttiva,
  consenso salute dell'atleta destinatario anche per scritture staff/BIA.
- Prove locali revisione: `npm run check` OK, scansione segreti pulita,
  roadmap 9/9 e `--check` allineata, copertura pre-correzioni 85,27%
  (857/857). `npm test` post-correzioni 859/859; SHA finale riportato nella PR.
  CI GitHub manuale non avviabile dal connettore (nessun tool
  workflow_dispatch) e Actions documentata bloccata da fatturazione:
  eseguito equivalente locale dichiarato, non una CI GitHub.
- Verifica UI offline Chromium/Playwright locale, dati sintetici: ruoli
  admin/coach proprietario/coach non proprietario/nutrizionista/nutricoach/
  atleta a 320/390/1440 px senza overflow orizzontale; invito proprietario
  con Genera link, non proprietario/nutrizionista senza Genera link a 320 px;
  Escape chiude modale e focus torna a Invito; Tab con outline visibile;
  backup admin a 320/1440 px. Gara verificata in stato vuoto; connessioni
  staff senza Autorizza/Revoca/Sincronizza/export/cancellazione vietati.
- Residui prima di dichiarare FATTO o mergeare: CI GitHub
  manuale sullo SHA quando fatturazione/tool lo consentono, staging/backup
  esterno/restore isolato, provider reali (email/Telegram/WhatsApp/Strava/
  Intervals/nutrizione), rotazione di eventuali chiavi già esposte,
  integrità snapshot HMAC/firma e audit append-only esterno (SEC-22),
  rivalidazione sessione a ogni richiesta (SEC-13).

## Ripresa 5.69.1 · temi e schermate iniziali

- Scrivania (`desk`), Agenda (`calendar`), Performance (`athlete`),
  Confronto (`review`), Endurance (`race`) e Console (`settings`) sono i nomi
  mostrati nell’app. Gli identificativi conservano le scelte già salvate.
- Ogni tema ha una palette completa. Performance riprende il fondo scuro del
  mockup. La vecchia preferenza `fc_theme` viene ignorata nei sei temi.
- **Temi → Applica e apri** e **Anteprima per ruolo** condividono la scelta
  della schermata iniziale. I ruoli staff vedono la sequenza Endurance come
  consultazione sulle gare approvate. L’atleta ha la propria checklist.
- La pagina Atleti ha il pannello laterale nei soli temi Scrivania e
  Performance. Il tema Confronto mostra macronutrienti per pasto e totale
  sul telefono. Performance mostra seduta, azioni rapide e progresso del
  giorno selezionato.
- La [verifica visiva 5.69.1](mockup/verifica-5.69.1.md) mappa i nuovi nomi ai
  mockup originali, include le catture aggiornate e indica le differenze
  ancora aperte.
- Il [collaudo temi e ruoli 5.69.1](AUDIT-TEMI-RUOLI-5.69.1.md) registra
  983 verifiche di navigazione, il percorso intermittente su WebKit e
  i divari operativi rispetto a The Athlete’s FoodCoach.

## Ripresa 5.69.0 · strutture desktop e telefono

- Il selettore **Tema** presenta i sei design approvati. **Aspetto** è una
  preferenza di visualizzazione. Con l’aspetto predefinito Vista atleta si
  apre scura e gli altri cinque temi si aprono chiari.
- Da **Amministrazione → Anteprima per ruolo** si possono combinare Coach,
  Nutrizionista, Nutricoach, Atleta e Amministratore con tema e formato
  Desktop o Telefono. L’iframe usa i componenti dell’app e i permessi effettivi
  del ruolo selezionato, con dati sintetici. Il server autorizza l’endpoint per
  il solo amministratore. Il documento è isolato dalla sessione e dalle API
  operative. Il livello di separazione dei compiti è l’unica impostazione
  operativa usata per calcolare la visibilità dei comandi.
- I preset espongono le destinazioni principali nella navigazione e le altre
  sotto **Altro**. Il desktop di Banco e Calendario usa una testata orizzontale.
- Vista atleta mantiene elenco selezionabile e sottoscheda nello stesso
  spazio di lavoro. La scheda Oggi usa il piano e il diario della persona,
  con il cambio rapido del carico per i ruoli abilitati.
- Calendario mette il periodo e le azioni nella testata. Apre la revisione
  collegata quando il giorno selezionato ha una richiesta aperta.
- Revisioni apre sulla coda e sul confronto. Messaggi e attività restano
  raggiungibili nel riquadro Inbox.
- Giorno gara porta la prossima azione in alto, con la copia interattiva
  accanto alla sequenza o dopo di essa su telefono.
- Impostazioni riunisce aspetto, accesso e servizi nella vista account;
  Strumenti di amministrazione contiene le sezioni operative.
- Sul telefono i preset Banco, Calendario e Revisioni presentano riepiloghi
  della giornata diversi. Vista atleta aggiunge la seduta e le azioni rapide
  in Piano. Controllare i flussi con fixture sintetiche equivalenti ai mockup.
- Consultare le [catture dell’app e gli scostamenti residui](mockup/verifica-5.69.0.md)
  prima di dichiarare la corrispondenza visiva.
- La [PR #20](https://github.com/quadrellif90-collab/fuel-coach/pull/20) contiene
  il candidato. Per ripetere il collaudo mirato usare gli scenari browser
  «toolbox admin», «sei interfacce staff» e «navigazione atleta, temi».

## Ripresa 5.68.0 · viste operative e riferimenti visivi

- **Banco di lavoro**. La coda usa una tabella con peso, stato, kcal e azione.
  Priorità e contatori nascono da messaggi, richieste e revisioni esistenti.
  Selezionare un atleta aggiorna il dettaglio senza lasciare la coda.
- **Calendario integrato**. Il dettaglio è sotto la settimana e mostra
  allenamenti, target e macro. Il comando apre il giorno del piano settimanale.
- **Vista atleta**. L’elenco mantiene la selezione accanto a diario, target,
  pasti pianificati e scorciatoie operative. I diritti di scrittura restano
  quelli delle viste già collegate.
- **Revisioni**. Filtri per stato, storico delle approvazioni e confronto
  per pasto con grammi di macronutrienti e totale. Il confronto usa gli schemi
  correnti con le quantità calcolate per l’atleta.
- **Giorno gara** mostra i dettagli della prossima azione e le spunte
  completate, anche nella copia HTML scaricata.
- **Impostazioni** porta in primo piano aspetto, sicurezza, sessioni e
  notifiche con controlli già funzionanti per il ruolo corrente.
- Il clone ufficiale sul Desktop è `fuel-coach-pubblicato`. Il precedente
  checkout, con file locali, è in `Documents/Codex/archivi`.
- Usare i sei mockup come riferimento per il collaudo visivo. I dati dei
  mockup sono dimostrativi. Le viste dell’app usano i dati e i permessi reali.
  Per riscontri di produzione e prove eseguite consultare la PR del rilascio.

## Ripresa 5.67.1 · funzioni dei sei mockup

- **Banco di lavoro** ordina per revisioni aperte e messaggi da leggere.
  Banco e **Vista atleta** hanno ricerca, gruppi e anteprima con piano,
  macronutrienti e prossimi eventi. La scheda completa resta raggiungibile.
- **Calendario integrato** affianca allenamenti e piano alimentare nella
  settimana. Scegli un atleta per vedere anche il suo piano. I giorni sono
  selezionabili e il dettaglio usa gli stessi eventi e lo stesso schema della
  settimana.
- **Revisioni** raccoglie in Inbox i cambi di carico significativi per
  atleta e data. Il nutrizionista prende in carico, confronta schemi e pasti
  e approva una versione. Se cambia lo schema selezionato, il confronto
  mostra subito i pasti dello schema che verrà approvato. L’atleta vede solo le proprie approvazioni datate.
  Una nuova modifica richiede una nuova approvazione. I dati sono nell’archivio
  esistente. `nutrition.js`, `routes/coaching.js` ed `extras.js` governano
  il flusso. La chiave è atleta + data, la versione protegge dalle modifiche
  concorrenti e lo schema approvato ha effetto solo nella data indicata.
- **Giorno gara** permette di scegliere un piano, leggere preparazione e
  recupero, spuntare i materiali da portare e seguire i rifornimenti. Il
  file HTML interattivo di un piano approvato funziona senza rete. Le spunte
  del file sono locali al dispositivo e separate da quelle della scheda.
- **Impostazioni → Sistema** mostra Render, Supabase, GitHub, Resend e
  FreeMilk. Il pulsante di verifica confronta il commit Render con `main`
  e legge, ove autorizzato, lo stato del dominio Resend. Il commit della
  preview FreeMilk richiede un riscontro dal servizio.
- La migrazione normalizza la nuova lista opzionale. Nessuna modifica
  allo schema Supabase v18. Lo stato locale entra nel flusso Git a partire
  da un checkout allineato. Configurazioni e credenziali rimangono nel
  rispettivo servizio.
- Controlli mirati in `test/browser/ci/staff-roles.spec.js`,
  `test/browser/ci/reliability.spec.js` e `test/status.test.js`.
  Per stato di pubblicazione ed esiti CI consultare la relativa PR e
  `/healthz` su Render.
- Riferimento per la comparazione visiva e le superfici ancora da uniformare
  in [audit UI](AUDIT-UI-REDESIGN.md) e nei
  [prototipi](prototipi/fuel-coach/index.html).

## Ripresa 5.66.3 · interfacce da Amministrazione

- La base GitHub è la 5.66.2 pubblicata. Prendere come riferimento il branch
  corrente e la relativa PR per esito delle prove e stato di rilascio.
- Il selettore **Interfaccia** è nella testata Amministrazione, accanto ad
  Aggiorna. Il cambio conserva la scheda corrente e le modifiche locali al
  modulo aperto. Il pannello indica dove vedere ciascuna variante nel prodotto.
  Con Giorno gara aprire un atleta porta direttamente alla sua scheda Gara.
- Per modificare i preset partire da `theme.js` e `workspaces.css`;
  `app.js` rende il selettore Admin e i collegamenti alle viste. La preferenza
  resta locale al browser e indipendente da Chiaro/Scuro.
- Collaudo mirato in `test/browser/ci/responsive.spec.js`: accesso admin diretto,
  tutte le scelte, layout a 320/1440 px, Gara, modulo Impostazioni e persistenza.

## Ripresa 5.66.2 · la suite torna verde e la barra del telefono entra

- **Versione 5.66.2**, non ancora in produzione: il deploy parte con il push su
  `main` e va verificato con `/healthz` prima di dichiararlo pubblicato. Se il
  deploy non è ancora avvenuto, la produzione è alla versione precedente.
- **Cosa è cambiato rispetto alla 5.66.1**, in ordine di gravità:
  - **F-055** — sotto i 380 px la barra inferiore perdeva «Altro» oltre il bordo
    destro (332 px su 284 disponibili): l'unica via alle sezioni non in barra si
    scopriva solo scorrendo. Le voci ora si dividono lo spazio, l'etichetta si
    accorcia e l'altezza resta 52 px. Prova:
    `test/browser/ci/responsive.spec.js` · «F-055».
  - **F-056** — la prova del percorso coach cadeva a intervalli su WebKit, in un
    punto diverso ogni volta, mentre la ripetizione subito dopo passava. Il
    percorso toccava il comando della schermata successiva mentre `render()`
    stava sostituendo i nodi. Ora aspetta condizioni vere (scheda atleta
    visibile con le sue schede), non la velocità del motore.
    `test/browser/product-staff-flow.js`.
  - **F-048–F-050** chiusi, non più «aperto»: erano corretti ma la prova non era
    mai stata eseguita qui.
- **`test/browser/playwright.config.js` accetta `FC_CHROMIUM_PATH`.** Dove la
  revisione di Chromium pretesa da `@playwright/test` 1.56.1 non è scaricabile
  ma un Chromium completo è già installato, si indica l'eseguibile e la suite
  gira. Senza la variabile il comportamento è quello di sempre (build e CI).
- **Verifica eseguita:** `npm test` 847/847 a concorrenza piena, copertura
  85,47% (soglia 30%), `node scripts/audit-plan.js --check` e
  `node scripts/audit-routes.js --check` a exit 0; suite browser 50/50 su
  Chromium 1234 e WebKit 2215 (25 per motore: `a11y`, `reliability`,
  `responsive`, `staff-roles`). Nessun Docker su questa macchina:
  `Dockerfile` e `Dockerfile.browser` non sono stati costruiti qui.
- **Nuovi documenti:**
  [HOSTING-GRATIS.md](HOSTING-GRATIS.md) — Oracle Always Free A1 + Coolify +
  Forgejo, tutto a costo zero, con la migrazione dei dati e i limiti dichiarati;
  [SENZA-EMAIL.md](SENZA-EMAIL.md) — cosa il codice sa già fare senza email,
  Telegram come canale principale, Web Push come rinforzo, WhatsApp solo per
  rispondere.
- **Prossimo lavoro sul prodotto**, in ordine: (1) collegamento Telegram guidato
  con token monouso (`/start <token>` sul webhook esistente); (2) Web Push con
  VAPID e handler `push`/`notificationclick` in `sw.js`; (3) se serve l'email,
  dominio + Resend verificato, per ultimo perché è l'unico passo che costa.

## Ripresa 5.66.0 · sei interfacce operative

- L’utente ha approvato tutte le direzioni come interfacce selezionabili. Il
  candidato 5.66.0 è sviluppato in [PR #14](https://github.com/quadrellif90-collab/fuel-coach/pull/14).
  Verificare il commit live Render e `/healthz` prima di dichiarare la pubblicazione.
  La 5.65.0 al commit `609bc8a` è il punto di partenza.
- Staff: Menu o Altro → Interfaccia. Atleta: Profilo → Interfaccia. Le sei
  varianti e Classico sono salvate nel browser in `fc_workspace`; chiaro,
  scuro o sistema restano in `fc_theme`. Classico mostra la palette impostata
  dall’amministratore. Le varianti scelgono la palette personale.
- [app.css](../app.css) contiene griglie, densità, barre e configurazione
  responsive (già [workspaces.css](../workspaces.css), unito al 5.142.0); [theme.js](../theme.js) contiene catalogo e
  preferenze. [app.js](../app.js) prepara i contenuti per lo staff.
  [extras.js](../extras.js) ordina il riepilogo Oggi, le tab e il profilo atleta.
  Al cambio tema si mantiene il percorso operativo e si applicano i permessi
  esistenti. Per una nuova risorsa aggiorna mappa statica, Docker e cache PWA.
- [Audit UI](AUDIT-UI-REDESIGN.md) e [prototipi 4–6](prototipi/fuel-coach/index.html)
  documentano le alternative. I prototipi sono sorgenti HTML/CSS modificabili
  su disco. Gli esempi di approvazione, copia offline e stato servizi
  illustrano il design; i flussi applicativi disponibili sono quelli live.
- Correzioni incluse: obiettivo d’idratazione coerente, riepilogo kcal unico,
  etichette import e backup, focus dopo la navigazione staff, template ambiente
  con una sola dichiarazione per chiave, indicazione corretta dell’archivio su file
  e prove di riavvio compatibili con CRLF.
  Copertura: `node scripts/coverage.js`. Ambiti browser: sei interfacce staff a
  320/1440 px, due motori, ingresso atleta Gara e persistenza delle preferenze.
- Per proseguire: chiudere il ciclo cambio carico → revisione approvata →
  piano visibile in Oggi; poi modalità gara con eventi marcati e copia
  approvata realmente disponibile durante l’attività. Il pannello servizi
  amministrativo può evolvere con indicatori verificati, senza riutilizzare
  gli stati dimostrativi. Configurazioni di provider e procedure offline in
  [SVILUPPO-E-ALLINEAMENTO.md](SVILUPPO-E-ALLINEAMENTO.md).

## Ripresa 5.65.0 · redesign e sviluppo offline

- **Versione 5.65.0.** Il redesign è in `main` tramite [PR #12](https://github.com/quadrellif90-collab/fuel-coach/pull/12).
  La [CI del redesign](https://github.com/quadrellif90-collab/fuel-coach/actions/runs/49331281039)
  ha superato 845 prove Node e 46 prove Chromium/WebKit. Accertare il commit
  live di Render e la versione di `/healthz`. Le note sulla 5.64.153 più avanti
  descrivono lo stato precedente.
- La prima [build Render della 5.65.0](https://dashboard.render.com/web/srv-dc277jmk1f9s73cbot80/deploys/dep-dcg1bk15efls7382kedg)
  ha fermato il deploy per due timeout nell'avvio dei server di prova.
  La riprova isolata risultava verde. La suite di copertura limita ora
  a quattro i file di test concorrenti per ridurre la contesa nel builder.
- Il nuovo stile vive in `index.html`, con tipografia sans, navigazione
  scura e accento verde acqua. La palette di fabbrica precedente passa al
  nuovo default; le altre palette salvate mantengono i propri colori. Il
  campo storico `red` continua a identificare l'accento nel formato dati.
  Le superfici condivise applicano il nuovo stile senza cambiare le rotte.
- Atleti, Inbox, Oggi e Admin hanno una gerarchia di azioni aggiornata.
  La ricerca è visibile nello staff, Inbox filtra gli elementi da gestire,
  Oggi presenta un solo ingresso principale al diario e Admin ignora una
  risposta superata quando la persona cambia scheda. Nell’Inbox del
  nutrizionista e del nutricoach gli avvisi di cambio carico indirizzati alla
  persona aprono il giorno della settimana da rivedere.
- Per lavorare senza Internet: `npm run offline`, archivio temporaneo
  persistente sul PC in `data/offline-dev`, ascolto solo su loopback, account
  demo locali e job spenti. Il comando usa un ambiente separato dai token
  del cloud. `npm run sync:status` legge gli esiti e distingue commit,
  versioni e disponibilità del provider. Procedura e confini sono in
  [SVILUPPO-E-ALLINEAMENTO.md](SVILUPPO-E-ALLINEAMENTO.md).
- Verificare il candidato con test Node, suite browser su entrambi i
  motori, tema chiaro e scuro, zoom 200% e percorsi per i ruoli. Continuare
  con il percorso carico → revisione piano → Oggi e con QA online isolata
  su account di test. Non propagare dati demo, segreti o modifiche manuali
  dei provider verso altri ambienti.
- Confronto con The Athlete’s FoodCoach, Fuelin, Hexis, EatMyRide e Saturday,
  traiettoria di prodotto e prove mancanti in [AUDIT-COMPETITIVO.md](AUDIT-COMPETITIVO.md).

> **Leggi questo prima di toccare il codice.** Dice cos'è il progetto, come è
> fatto, cosa è già stato deciso, provato e pubblicato, dove sono i rischi, e
> cosa resta da fare. È l'unica sintesi che serve: ogni affermazione rimanda al
> file che la prova, così non devi ripercorrere tutto il repository.
>
> Stato della tranche precedente, documentato il **14/12/2026**.
> Questo handoff include la tranche UX di `codex/fuel-coach-ux`, basata su
> `76b7602` di `main`. È un candidato, in attesa di merge e rilascio.
> La preview FreeMilk è privata. Il suo commit e il suo archivio non sono
> stati verificati dall'app in questa ripresa.

---

## 0. In 30 secondi

Fuel Coach è una **PWA vanilla** (nessun framework, nessuna build di frontend)
per un coach di nutrizione sportiva (ciclismo e corsa): piani settimanali,
diario alimentare, check-in, allenamenti sincronizzati, valutazioni
fisiologiche, ricette, messaggistica con canali esterni, salute, calendario,
comunicazioni, un assistente AI che propone e non applica, e un pannello di
amministrazione. Un solo processo Node (`server.js`), stato JSON unico su
Supabase, deploy Docker su Render.

```
Browser (index.html + app.js + extras*.js) ──HTTP/JSON──> server.js ──> Supabase (REST)
                                                              │
                                                              ├─ routes/*.js (moduli)
                                                              ├─ file statici dalla mappa STATIC
                                                              └─ lavoro periodico interno (cron "tick")
```

**Stato della 5.64.153**. L'audit A1–A14 è stato verificato e le evidenze
relative a F-001–F-047 restano nel registro storico. La verifica successiva
ha aggiunto F-048–F-050, corretti e collaudati sul ramo UX. La chiusura nel
registro è legata al rilascio. Il collaudo su iPhone o iPad fisico e una
preview autenticata con archivio isolato restano pendenti (§9).

---

## 1. Dove sta cosa

### Repository e produzione

| Pezzo | Dove |
|---|---|
| Codice | repository pubblico `quadrellif90-collab/fuel-coach`, branch `main` e ramo di lavoro `codex/fuel-coach-ux` |
| Produzione | `https://fuel-coach.onrender.com` (mai toccata senza richiesta esplicita) |
| Preview privata FreeMilk | `https://fuel-coach-cm1j--preview.freemilk.app` (solo per l'utente) |
| Stato | Supabase, progetto `yfevncleekmwuxxfvjja` (piano Free) |
| Deploy | automatico a ogni push su `main`; il Dockerfile esegue la suite intera prima di costruire l'immagine finale |

### Struttura dei file

| File | Ruolo |
|---|---|
| `server.js` | processo unico: API, pagine, sessioni, accessi, lavoro periodico |
| `index.html` | guscio dell’interfaccia, senza blocchi `<style>` né attributi `style` di struttura |
| `app.css` | foglio di stile unico: token in cima, scala di spazi e di caratteri, blocchi struttura, componenti, schede |
| `app.js` | applicazione staff (navigazione, schede, piano, alimenti, login, modali, ⌘K) |
| `extras.js` | interfaccia atleta (schede Oggi/Piano/Diario/…), diario, import CSV |
| `extras-*.js` | moduli per area: `extras-ai`, `extras-calendar`, `extras-channels`, `extras-clinic`, `extras-coaching`, `extras-comms`, `extras-connections`, `extras-governance`, `extras-health`, `extras-invites`, `extras-nutrition`, `extras-product`, `extras-radar`, `extras-recipes`, `extras-security`, `extras-share`, `extras-timeline`, `extras-admin` |
| `access.js` | ruoli, permessi effettivi (separazione dei compiti), registro audit |
| `data.js` | catalogo alimentare dimostrativo e dati di partenza (221 alimenti, 7 schemi, 20 atleti seed) |
| `migrations.js` | schema archivio **v18** (additive, mai distruttive) |
| `routes/*.js` | `ai`, `coaching`, `connections`, `health`, `passkeys`, `planning`, `product`, `public` — ognuno esporta `handle(ctx)` (e `publicHandle` dove serve un callback pubblico) |
| `theme.js` | tavolozza sola configurabile (tre colori di base), token del vetro, dimensione del testo; nessun layout alternativo (fino alla 5.144.0 c’era `data-layout`) |
| `sw.js` | service worker: rete prima per navigazioni e asset; le API non vanno in cache; copia e coda offline vivono cifrate in localStorage |
| `Dockerfile` | stage `prova` (sintassi → segreti → registri → ripristino → suite con soglia) poi immagine finale; **niente Playwright** |
| `Dockerfile.browser` | immagine a parte che esegue la suite browser (vedi §6) |
| `scripts/` | `coverage.js` (suite + soglia), `audit-plan.js`, `audit-routes.js`, `package.js`, `provenance.js`, `secrets-check.js`, `verify-backup-restore.js`, `roadmap.js` |
| `audit/` | `PLAN.md` (metodo), `STATE.md` (stato e blocco di passaggio §11.3), `FINDINGS.md` (registro difetti), `MATRIX.md` (chi può fare cosa, per famiglia di rotte) |
| `WORKLOG.md` | registro di lavoro umano, con riga «Non verificato» in testa |

### Modello dati

Un solo documento JSON in Supabase (`fuel_state`, riga `id=1`, colonna `data`),
più `fuel_state_history` per le copie orarie (§3). Niente tabelle per entità:
la migrazione lavora sul documento. Senza Supabase lo stato vive in
`DATA_DIR/state.json` (temporaneo su un container effimero).

Esempio di atleta (campi che l'agente deve conoscere a memoria):

- `week[7]` → id schema per giorno (carico, `adj`), `overrides`, `base` kcal;
- `foodLog[]` (tetto 1500 da app, 2000 da ingest), `hydration[]` (600 / 800);
- `log[]` check-in (peso, sonno, energia, FC riposo, HRV, dolori, aderenza);
- `notes[]` messaggi (`author`, `readAt`), `planRequests[]` (stato, `takenBy`),
  `raceStrategies`, `fuelTrials`, `sessionReviews`, `activities`, `wellness`;
- `integrations{}` segreti **sigillati** (mai in chiaro nel client);
- `healthConsent` è un **riepilogo** lato client (concesso/data/versione); lo
  storico con IP resta solo sul server.

---

## 2. Identità di prodotto e decisioni che NON si riaprono

Queste sono state decise, provate e scritte nel codice: non rimodificarle senza
una ragione nuova e registrata.

| Decisione | Dove vive |
|---|---|
| **Cinque ruoli**: `admin`, `coach`, `nutrizionista`, `nutricoach`, `atleta`. Permessi di nutrizione e allenamento separati; con la separazione accesa il coach non scrive dieta/salute, il nutrizionista non scrive allenamento, il nutricoach entrambi | `access.js` (`effectivePermissions`) |
| Tutti **vedono** tutto (staff), ognuno modifica solo ciò che gli compete; l'atleta vede solo i propri dati | `access.js`, guardie nelle rotte |
| L'AI **propone**, la persona **approva**: nessun piano si scrive da sé; l'atleta decide solo le proposte create dal proprio assistente (`createdBy.role`+`id`) | `routes/ai.js`, F-023 |
| Chiavi AI e token OAuth restano **sul server, sigillati** (AES-256-GCM); al browser arriva solo la maschera (`••••abcd`) o `connected` | `secrets.js`, `sanitizeStateForClient` in `server.js` |
| Dati sanitari (esami, visite, infortuni) **cifrati a riposo** (`sealed_<campo>`); le misure numeriche restano in chiaro per scelta dichiarata | `fieldcrypto.js`, `SECURITY.md` |
| CSRF: header `X-Requested-With` **oppure** `Sec-Fetch-Site: same-origin` **oppure** Origin/Host coerenti (anche via proxy). GET/HEAD/OPTIONS esenti | `server.js` `checkCsrf` |
| Rate limit globale 180/min per IP sulle API; blocco login separato (10 min) | `server.js` |
| Corpo JSON ≤ **4 MB** → `413` con messaggio; upload attività ≤ **10 MB**; GPX ≤ 4 MB | `readBody`, F-038 |
| Token personali (inviti, ingest, feed `.ics`, sessioni) conservati solo come **impronte SHA-256**; il token in chiaro si mostra una volta sola | `invites.js`, `ingest.js`, `server.js` |
| Service worker: **mai** API o dati sanitari in cache; copia offline cifrata e coda attive da sole (disattivabili per account), 30 giorni/100 righe, chiave in IndexedDB, svuotate al logout (la sessione scaduta conserva la coda) | `sw.js`, `offline.js` |
| Menu profilo e modali: Tab confinato nel modale, focus restituito, Escape chiude (tranne il consenso obbligatorio) | `app.js`, F-034/F-035 |
| Layout desktop su iPhone (fino alla 5.144.0): iOS non cambia il viewport in «Sito desktop», solo lo user-agent; `theme.js` lo rilevava (`Macintosh` senza `Mobile/` con tocco) e portava il viewport a 1180 px, con scelta esplicita (`?layout=`). Dalla 5.145.0 il comando e il viewport fisso spariscono: l’accesso sta in una colonna sola da 320 px al computer | `theme.js` (nessun layout alternativo) |

---

## 3. Archivio, migrazioni, backup

- Schema attuale **v18** (`migrations.js`, `CURRENT_SCHEMA_VERSION`). Le
  migrazioni sono **additive**: un archivio più nuovo del server viene rifiutato
  con `archive-too-new` (dice le due versioni), mai aperto a metà.
- Copie: snapshot orari in `fuel_state_history` (max 200 copie, ~24 MB; se
  Supabase risponde «pieno», il server libera le più vecchie e riprova).
  `GET /api/ops/backup` con `x-backup-token` produce uno snapshot **senza
  sessioni**; il ripristino vuole `confirm: "RIPRISTINA"` e, senza credenziali,
  risponde `409 credentials-missing` (solo con `resetCredentials: true`
  procede, dicendo quanti accessi ha azzerato).
- Copia fuori sede (`offsite.js`): nel bucket Supabase, una al giorno, con
  controllo e ripristino dalla rotta — provati in `test/offsite-restore.test.js`
  con un finto Supabase (`test/fake-sb.js`): la copia la scrive il servizio e il
  ripristino riporta la password di prima.
- Prova di ripristino: `scripts/verify-backup-restore.js` gira a ogni build,
  isolata dai dati veri.
- Pietre tombali (`tombstone`): chi chiede la cancellazione non torna indietro
  con un ripristino.
- Integrità: `GET /api/admin/integrity` elenca i problemi veri (atleta senza
  accesso ricreato **senza** password e segnalato, giorno che punta a uno schema
  assente, personalizzazione su un pasto rimosso).

---

## 4. Servizi collegati e variabili

Variabili in `.env.example` (solo nomi). Le obbligatorie per partire:
`SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `FC_SECRET_KEY` (64 esadecimali —
senza, i collegamenti vengono **rifiutati** con messaggio esplicito, mai salvati
in chiaro), `ADMIN_PASSWORD`. `PUBLIC_BASE_URL` per posta e bot.
`SECURITY_CONTACT` pubblica il recapito in `/.well-known/security.txt`.
`WHATSAPP_APP_SECRET` è distinto da `WHATSAPP_VERIFY_TOKEN` (serve la firma del
POST; senza, il webhook risponde 503 per scelta).

| Servizio | Come | Note |
|---|---|---|
| Strava | OAuth (`activity:read`) | token sigillati; revoca sul fornitore dove esiste |
| Intervals.icu | chiave personale dell'atleta | via più semplice: attività + sedute pianificate |
| Garmin | **chiave personale** (Personal API), sola lettura | nessun connettore diretto: `/api/garmin/*` risponde `501` e dice dove andare (F-018) |
| Polar, COROS | OAuth con credenziali dell'applicazione | `routes/connections.js` |
| WHOOP | OAuth (`read:recovery read:cycles read:sleep read:workout read:profile offline`) | richiede il consenso ai dati di salute; recupero, HRV, FC a riposo, sonno, strain e allenamenti con fonte `WHOOP` e data sync, senza sovrascrivere i valori manuali |
| Wahoo, TrainingPeaks | **nessun connettore** (partnership chiuse) | gli import sono file FIT/TCX/CSV; le rotte rispondono `501` |
| Open Food Facts / USDA | ricerca alimenti (chiave USDA facoltativa, altrimenti `DEMO_KEY`) | la ricerca locale funziona sempre |
| Edamam / Nutritionix / FatSecret | chiavi personali per atleta | maschera al browser, mai il valore |
| PubMed | ricerca bibliografica (solo staff) | nessun dato personale inviato |
| Resend (e SendGrid/Mailgun/Brevo) | email transazionali | `mailer.js`; piano gratuito = solo indirizzo del titolare finché il dominio non è verificato |
| Telegram | bot, webhook con segreto; codice monouso 15 min | registrazione webhook solo admin, solo HTTPS |
| WhatsApp Cloud API | HMAC-SHA256 sui byte grezzi **prima** del parsing | challenge GET con verify token; messaggi liberi solo entro 24 h |
| OpenRouter (AI) | PKCE: verifier sul server, challenge in URL, `state` monouso 10 min | la chiave si scambia sul server e non torna mai al browser |
| Supabase | REST PostgREST, chiave `service_role` solo lato server | RLS attiva, nessuna policy pubblica |

Outbound verso l'esterno: solo HTTPS verso **host esatti in allowlist**
(`outbound.js`: `api.openai.com`, `openrouter.ai`, `api.groq.com`,
`api.deepseek.com`, `api.together.xyz`, `api.mistral.ai`, `api.fireworks.ai`,
`api.cerebras.ai`, più `FC_AI_ALLOWED_HOSTS` opt-in; Slack solo
`hooks.slack.com`). `redirect:'error'`, niente IP, niente credenziali in URL,
niente porta/hostname con suffisso simile. Le chiamate a PubMed, Open Food
Facts, Strava e simili usano URL fissi nel codice con timeout (12 s / 25 s per
l'AI).

---

## 5. Funzionalità, per ruolo

**Staff (coach, nutrizionista, nutricoach, amministratore)**
- Atleti: scheda completa (Piano, Diario in sola lettura, Allenamenti, Check-in
  e test, Radar, Clinica, Ricette, Profilo, Messaggi, Progressi), invito con
  link monouso 72 h (crea atleta + accesso), gruppi, **Inbox unica** (messaggi,
  check-in e richieste sul piano in una coda, 5.64.145), priorità/coach
  (`FCProductView.attention`) con motivi raggruppati per atleta.
- Nutrizione: schemi, alimenti (libreria + ricerca online, import CSV, foto
  codice a barre), ricette e assegnazioni, modelli di settimana, menù ideale
  giornaliero/settimanale/mensile, diario del giorno tipo.
- Allenamento: calendario con eventi, sedute ZWO (copia, GPX→piano),
  periodizzazione carboidrati, spesa energetica, obiettivo peso, valutazioni
  fisiologiche e test, attività sincronizzate con decisione sul piano.
- AI: assistente personale per ambito (coach→allenamento, nutrizionista→dieta,
  nutricoach→entrambi, atleta→proprio allenamento), proposta→approvazione,
  chiave personale sigillata, OpenRouter PKCE.
- Comunicazioni: modelli e voci schedulate, code con retry e deduplica
  (F-027), gruppi, canali personali, preferenze di notifica per ruolo
  (F-026: nutrizionista/nutricoach 403 su `/api/notify-prefs`).
- Amministrazione (solo `admin`): Staff, Utenti, Sessioni, Registro (500 voci,
  solo azioni — mai contenuti), Backup e ripristino, Integrità, Quote e Stato
  del sistema, manutenzione.

**Atleta**
- **«Oggi»** con striscia riassuntiva (kcal, acqua, check-in, messaggi) —
  5.64.144; Piano (settimana/pasti), Diario (registrazione rapida con
  «Ripeti l'ultimo», 5.64.146), Allenamenti, Salute (misure, esami, visite,
  infortuni, allegati — **solo dopo il consenso esplicito**, cifrati a riposo),
  Ricette assegnate e personali, Messaggi, Profilo (canali, feed `.ics`,
  token ingest, esportazione/cancellazione account, **«La mia gara»** con
  countdown, carboidrati/liquidi per ora e approvazione del coach, 5.64.151).
- Check-in quotidiano (peso, sonno, energia, aderenza), idratazione, coda
  offline cifrata (attiva da sola, si disattiva per account), installazione PWA.

**Chiunque** — ⌘K / Ctrl-K (5.64.142): cerca schermate, atleti, alimenti,
ricette ed eventi nello stato già caricato, senza rete.

---

## 6. Come si prova (e come si sviluppa senza consumare token)

Ogni fronte dichiara la sua prova in `audit/STATE.md`; la matrice
`audit/MATRIX.md` dice chi deve poter fare cosa, famiglia per famiglia.

| Cosa | Comando | Nota |
|---|---|---|
| Sintassi | `npm run check` | elenca i file in `package.json`, non duplicarlo |
| Segreti | `node scripts/secrets-check.js` | pattern in `scripts/secrets-check.js` |
| Registro audit | `node scripts/audit-plan.js --check` | **non** chiede che il lavoro sia finito: chiede che il registro non menta |
| Matrice rotte | `node scripts/audit-routes.js --check` | una famiglia senza riga ferma la build |
| Ripristino | `node scripts/verify-backup-restore.js` | isolato, non tocca i dati veri |
| Suite Node + copertura | `node scripts/coverage.js` | soglia in questo script (30%); l'uscita dice il primo test caduto con l'asserzione |
| Pacchetto | `node scripts/package.js` | scrive `PACCHETTO.txt`; `--check` controlla soltanto |
| Impronta | `node scripts/provenance.js` | scrive `PROVENANCE.txt`; `--check` confronta |
| **Suite browser** | `docker build -f Dockerfile.browser -t fuel-coach-browser .` | Chromium e WebKit su Linux; basso sforzo: `--build-arg BROWSERS=chromium`; sottoinsieme: `--build-arg GREP='F-005\|320 px'` |
| CI GitHub | manuale (`workflow_dispatch`) | **non parte da sola** (fatturazione): le prove vere girano nello stage `prova` del Dockerfile a ogni deploy |

**Regole di lavoro che contano (sono nel codice, non opinioni):**

1. **Prima il difetto, poi la correzione.** Ogni finding entra in
   `audit/FINDINGS.md` con stato `aperto` *prima* di toccare il codice; si chiude
   solo con una prova passata (percorso `file · «il caso»` e rilascio). Se la
   prova non c'è: `corretto senza prova` — debito visibile, conta a parte.
2. **La prova si scrive prima.** Se passa subito, il difetto era un altro. Deve
   cadere per il motivo giusto, e la riprova isolata non basta a nascondere un
   fallimento di suite intera (vale la diagnosi «primo passo caduto» di
   `scripts/coverage.js`).
3. **Idioma del repository**: italiano nei testi utente e nei commenti,
   `esc()` ovunque si interpolano dati in HTML, guardie di ruolo *prima* del tipo
   di dato (403 prima di 400, così un altro atleta non scopre nemmeno se il dato
   esiste), nessun colore fuori dai token di `theme.js`, spigoli vivi a 0 px,
   serif per i titoli, mono tabulare per i numeri.
4. **Versione in cinque copie che si muovono insieme**: `package.json`,
   `server.js` (`APP_VERSION`), `sw.js` (`CACHE_NAME`), `index.html` (query
   `?v=` su ogni script) e `README.md`. `scripts/package.js` lo controlla e
   ferma il pacchetto se divergono. `PROVENANCE.txt` e `PACCHETTO.txt` sono
   artefatti rigenerati, non sorgenti.
5. **Niente segreti nei file, mai**: pattern in `scripts/secrets-check.js`;
   le password di prova si generano al volo negli scenari (`crypto.randomBytes`),
   si usano account e dati di prova, mai credenziali condivise in chat, mai
   servizi esterni reali durante le prove (canali spenti, archivio temporaneo).
6. **Allineamento GitHub e handoff a ogni tranche verificata.** L'utente ha
   autorizzato la sincronizzazione del lavoro su rami dedicati. Pubblicare
   codice, prove e aggiornamento di questo file insieme. Prima di pubblicare
   confrontare il ramo con `main` per preservare il lavoro di FreeMilk.
   Merge o push su `main` richiedono l'autorizzazione al rilascio, perché su
   quel ramo Render pubblica automaticamente. Dopo la promozione verificare
   commit live, build, versione e readiness via `/healthz`. Il controllo
   orario mantiene il clone Desktop su `main` con solo avanzamento
   fast-forward e segnala le divergenze osservate.

---

## 7. Trappole già viste (si ripresentano nella stessa forma)

Da `audit/PLAN.md` §7 — ricontrollarle a ogni fronte:

- **Proprietà prima del tipo**: un `403` deve venire prima di un `400` che
  rivela l'esistenza del dato (era F-002).
- **La matrice mente per famiglia**: le celle si scrivono guardando le guardie
  vere (`isStaff`, ruolo atleta, permessi), non per somiglianza di prefisso
  (F-015, F-019, F-020, F-021, F-024).
- **Un file dimenticato nel Dockerfile** è un 404 in produzione e un crash
  all'avvio se è un `require` (successo con `sweat.js` nella 4.44.12): la prova
  `docker-contract` confronta i `COPY` con `npm run check` e con gli script
  caricati.
- **L'attesa del server nelle prove HTTP**: trenta secondi bastano a una prova
  isolata, non alla suite intera su un builder lento (F-014, F-046: ora novanta
  secondi in A10, e `/readyz` con esito 200).
- **Asserzioni sull'orologio** (`workMinutes === 0`, `uptimeMinutes === 0`):
  misurano il tempo, non il comportamento, e cadono solo sul builder lento
  (F-045). Confrontare con il periodo del lavoro e con i minuti trascorsi.
- **Container query, non media query, per i layout dentro una vista**: con lo
  zoom la finestra resta larga e la vista no (F-047).
- **Un gestore senza produttore** è codice morto finché non se ne dimostra il
  chiamante: verificarlo prima di rimuoverlo (`setupPass` è vivo solo nel
  dispatch pre-login; `adminTab` e i connettori legacy non lo erano).
- **Due verità nello stesso script esistevano già due volte** (soglia di
  copertura, elenco segreti): una sola fonte, richiamata ovunque.

---

## 8. Storia essenziale (cosa è stato fatto, in ordine)

- **Fondamenta** (fino a 5.64.103): PWA vanilla, un processo Node, stato JSON su
  Supabase, cinque ruoli, separazione dei compiti, cifratura a riposo, backup e
  ripristino, migrazioni.
- **Impianto dell'audit** (5.64.103–104): metodo, `audit/PLAN.md`/`STATE.md`/
  `FINDINGS.md`/`MATRIX.md`, controlli automatici `audit-plan` e `audit-routes`
  in build.
- **Onda 1 — porta e ruoli** (A1, A2): F-007/F-009/F-010 chiusi, A1 verificato
  riga per riga.
- **Onda 2 — dati ed esercizio** (A3, A13, A11): archivi vecchi che si aprono,
  copia fuori sede che si ripristina, produzione seguita da sonda; A13 chiuso
  con misure a 200 atleti (5.64.141).
- **Onda 3 — reparti, salute, AI** (A4, A5, A6, A8): numeri verificati a mano,
  copia di seduta, cifratura clinica end-to-end, assistente per ruolo con
  isolamento per autore (F-022/F-023).
- **Onda 4 — superficie** (A7, A9, A10, A12): comunicazioni con webhook firmati
  (F-025: WhatsApp HMAC sui byte grezzi; F-026; F-027), interfaccia ripulita
  dai comandi morti e resa accessibile (F-032–F-037, F-044), sicurezza
  applicativa (F-038–F-040), documenti veri (F-006/F-041/F-042).
- **Onda 5 — consegna** (A14): installazione da zero provata seguendo solo
  `Docs/CONSEGNA.md`, pacchetto e impronta rigenerati (F-043).
- **Interfaccia nuova** (5.64.142 → 5.64.153): comando rapido ⌘K, login
  essenziale, striscia «Oggi», Inbox unica del coach, diario rapido
  («Ripeti l’ultimo»), scheda atleta a colonne su desktop, schermata
  «La mia gara», versione desktop dal telefono (5.64.150-152).
- **A9 chiuso** (5.64.153): la suite browser è stata eseguita qui, in Docker,
  Chromium e WebKit; la prova ha trovato e corretto F-047.

Il dettaglio giorno per giorno è in `WORKLOG.md`; le decisioni strutturali sono
registrate come difetti chiusi in `audit/FINDINGS.md` e come regole nelle
intestazioni dei file che le possiedono.

---

## 9. Cosa resta da fare

### 9.1 Tranche UX pronta per revisione

- **Navigazione staff.** Priorità per ruolo su desktop e mobile, voci
  secondarie in Altro e consultazione conservata per le aree staff. Nella
  ricerca «Invita atleta» apre il modulo. «Crea senza accesso» è visibile
  con il permesso di scrittura degli atleti.
- **Scheda atleta e Admin.** Tab staff riordinate per il ruolo. Le undici
  sezioni Admin sono in Stato e configurazione, Accessi e registro, Archivio.
  L'esportazione completa si trova in Backup.
- **F-048–F-050.** Profilo atleta con stato e ritorno del focus, nome
  accessibile e ritorno del focus nei dialoghi, scala CSS degli spazi
  ripristinata. I due problemi del focus e del nome erano riproducibili
  prima della modifica. Gli esiti sono in `audit/FINDINGS.md`.
- **Prove locali.** Node 22 con 845/845 e copertura delle righe 92,39%;
  Playwright con 40/40 su Chrome e WebKit Windows, con archivio sintetico.
  Verificati sintassi, registri, scansione dei segreti, ripristino isolato e
  pacchetto. Il primo giro Node ha avuto un errore intermittente di avvio in
  `state-etag`; la ripetizione completa è passata.
- La verifica CI del ramo va associata al commit candidato su GitHub.
  Conservare F-048–F-050 nel registro fino al rilascio verificato.

### 9.2 Priorità di sviluppo

1. **Completare il ciclo carico → piano → Oggi.** Nel Calendario il coach
   cambia il carico di una seduta. Nell'Inbox il nutrizionista vede atleta,
   giorno e variazione, con collegamento al giorno preciso del Piano. Il
   piano approvato per quel giorno compare in Oggi; la bozza rimane nel
   percorso dello staff che la sta lavorando. Usare le regole attuali di
   proprietà e approvazione, senza aggiungere una seconda Inbox.
2. **Criteri di accettazione.** Provare coach e nutrizionista distinti,
   nutricoach sullo stesso percorso e due atleti isolati. Coprire giorno
   senza piano, cambio ripetuto senza richieste duplicate, approvazione,
   modifica concorrente e rientro dopo aggiornamento. Collaudare a 320,
   390, 834 e 1280 px e a zoom 200%, con dati sintetici.
3. **Proseguire per area.** Dopo il ciclo principale, semplificare Diario,
   Gara e Messaggi/Inbox. In seguito rivedere Salute e Progressi, Libreria,
   Integrazioni, Canali, AI, profilo e recupero. Per ogni controllo registrare
   ruolo, permesso, destinazione e prova prima di spostarlo o ritirarlo.
4. **QA online e pilota.** Identificare un ambiente raggiungibile con
   archivio distinto da produzione e account di prova. Verificare Safari
   fisico, ripristino separato e consegna notifiche a recapiti di test.
   Misurare il tempo al primo pasto e la percentuale di cambi del carico
   completati senza avviso manuale fuori app.

### 9.3 Limiti già noti

1. **Prova su iPhone/iPad fisico** — l'unica riserva dichiarata. Il meccanismo
   desktop/mobile è coperto da una funzione pura con quattro user-agent reali
   (`test/ui.test.js` · «layout»), non da un dispositivo con Safari vero. Se
   qualcosa non si attiva, guardare prima `layoutForRequest` in `theme.js`.
2. **Cose che richiedono l'utente**: `SECURITY_CONTACT` su Render (altrimenti
   `/.well-known/security.txt` non dichiara un recapito — scelta voluta, non un
   guasto); `WHATSAPP_APP_SECRET` se si attiva WhatsApp (senza, il webhook
   risponde 503 per sicurezza, mai in silenzio).
3. **Pilota commerciale** (`Docs/PILOT.md`): protocollo pronto, reclutamento e
   sessioni reali non ancora eseguiti — è lavoro umano, non di codice. Prezzi,
   DPIA, contratti e assistenza sono decisioni del titolare.
4. **Proposte già disegnate, non ancora costruite** (dal brainstorming): la
   schermata Gara è arrivata (5.64.148); la ricerca universale è arrivata come
   ⌘K (5.64.142). Restano eventuali affinamenti, da chiedere all'utente prima
   di costruirli.

Se riprendi il lavoro: leggi `audit/STATE.md` (stato e blocco di passaggio),
poi questo documento, poi il fronte che ti viene chiesto in
`audit/PLAN.md` §4. Se il registro e il codice si contraddicono, **vince il
codice** — ma segnalalo come difetto prima di correggerlo.

---

## 10. Dove sta la verità, in caso di dubbio

| Domanda | Fonte |
|---|---|
| «A che punto siamo?» | `audit/STATE.md` (intestazione + blocco di passaggio) |
| «Questo comportamento è voluto?» | `audit/FINDINGS.md` (regola scritta nella riga del difetto) |
| «Chi può chiamare questa rotta?» | `audit/MATRIX.md` + la guardia nel codice |
| «Come si prova questa cosa?» | la riga del fronte in `STATE.md`, colonna Prova |
| «Cosa è successo l'ultimo giorno?» | `WORKLOG.md`, prime righe (con la nota «Non verificato») |
| «Come si consegna a un cliente?» | `Docs/CONSEGNA.md`; il controllo è `scripts/package.js` |
| «Come si ricostruisce lo stato?» | `Docs/RUNBOOK.md`, `Docs/ADMIN.md` |
| «Com'è fatto il visuale?» | `Docs/DESIGN.md` + i token in `theme.js` |
