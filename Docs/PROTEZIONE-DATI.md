# Matrice dei dati, dei flussi e della protezione

Versione dell'app esaminata: **5.202.0** (schema archivio v18). Documento di
controllo redatto il 31/12/2026 sui sorgenti del repository: `PRIVACY.md`,
`SECURITY.md`, `fieldcrypto.js`, `secrets.js`, `privacy.js`, `access.js`,
`supabase/schema.sql`, `server.js`, `routes/health.js`,
`routes/connections.js`, `routes/ai.js`, `routes/assistant.js`, `ai.js`, `push.js`,
`attachments.js`, `offsite.js`, `backup-kit.js`, `Docs/ADMIN.md` e i test citati.

**Perimetro e limiti di questa verifica**

- Verifica **statica** dei sorgenti e prove **sintetiche** nel repository
  (`test/fieldcrypto.test.js`, `test/encryption-install.test.js`,
  `test/secrets.test.js`, `test/garmin-health.test.js`, `test/roles-matrix.test.js`,
  `test/sec-04-07.test.js`, `test/isolation-proof.test.js`,
  `test/health-consent-http.test.js`, `test/assistant-*.test.js`, `test/mcp-oauth.test.js`,
  `test/privacy*.test.js`). Nessun dato reale è stato letto, migrato o modificato.
- Il progetto Supabase in produzione (`yfevncleekmwuxxfvjja`, dichiarato in
  `Docs/ADMIN.md`) **non è stato interrogato**: lo stato di RLS e dei bucket è
  quello dichiarato da `supabase/schema.sql` e dal codice, non ricontrollato dal vivo.
- **Nessuna migrazione sui dati reali e nessun deploy** sono stati eseguiti.
- Le prestazioni / la tenuta della cifratura a riposo di Supabase e dello Storage
  sono responsabilità del fornitore e non sono state misurate qui: di seguito si
  dichiara solo ciò che il programma fa.

---

## 1. Cosa è cifrato esattamente a riposo

La cifratura a riposo è **campo per campo**, con AES-256-GCM (`secrets.seal`,
prefisso del valore cifrato `fc1:`), applicata da `fieldcrypto.js` alla **copia**
dello stato che esce dal processo: Supabase `fuel_state` (riga unica `id = 1`,
colonna JSONB `data`), file locale `DATA_DIR/state.json`, copie
`fuel_state_history`, copia giornaliera nello Storage `fuel-backups`, snapshot
pre-ripristino, bundle `/api/ops/backup-bundle` e artefatto di backup indipendente.
In memoria il server lavora sempre in chiaro; `openState` riapre i campi alla
lettura (avvio, ripristino, `PUT /api/state`).

### 1.1 Campi sigillati (5.202.0)

| Collezione / oggetto dell'atleta | Campi sigillati (`sealed_<campo>`) | Campi lasciati in chiaro |
|---|---|---|
| `bloodPanels` | `lab`, `note`, `values` | `id`, `date`, `at`, tipo, `attachmentId` |
| `visits` | `doctor`, `place`, `outcome` | `id`, `date`, `type`, `nextDue`, `reminderDays`, `attachmentId` |
| `injuries` | `note` | `id`, `date`, `region`, `status`, date di ritorno, `at` |
| `attachments` (referti, foto progressi, foto/video attività) | `name`, `date`, `note`, `lat`, `lon` | `id`, `mime`, `bytes`, `sha256`, `kind`, `ext`, `store`, `ref`, `createdAt`, `activityId`, `width`, `height`, `durationS` |
| `segments` | `name`, `points` | `id`, `activityId`, `date`, `distanceKm`, `lengthM`, `at` |
| `cycleLog` | `date`, `period`, `symptoms`, `temperature` | `id`, `at`, `updatedAt` |
| **`metrics`** (parametri biometrici e salute; alias legacy `biometrics`) | `date`, `note`, `weight`, `rhr`, `hrv`, `spo2`, `temp`, `bpSys`, `bpDia`, `sleep`, `recovery`, `strain`, `bodyFat`, `leanMass`, `glucose`, `bodyBattery`, `stress`, `hydration`, `sleepHours`, `restingHr`, `energy`, `soreness`, `adherence` | `id`, `at`, `by`, `source`, `syncedAt` |
| **`log`** (check-in dell'atleta) | gli stessi campi biometrici e `date`, `note` | `id`, `at`, `author` |
| **`bodyMeasures`** (circonferenze) | `date`, `site`, `label`, `value`, `unit`, `cm` | `id`, `at`, `by` |
| **`tests`** (BIA e test di endurance) | `kind`, `date`, `note`, `weight`, `fatPct`, `leanMass`, `fatMass`, `muscleMass`, `bodyWater`, `ecwTbw`, `basalMetabolicRate`, `phaseAngle`, `bmi`, `sport`, `protocol`, `vo2max`, `vo2maxRel`, `maxHr`, `restingHr`, `thresholdHr`, `thresholdPower`, `ftp`, `map`, `cp`, `wPrime`, `thresholdPace`, `vam`, `economy`, `steps` | `id`, `createdAt`, `createdBy` |
| **`menstrualCycle`** (ciclo importato da Garmin) | tutto l'oggetto come blocco unico (`sealed_menstrualCycle`: `cycles`, `lastPeriodStart`, `periodLength`, `cycleLength`, `cycleDay`, `phase`, `source`, `syncedAt`) | — (è sostituito in blocco) |

Prima della 5.202.0 erano già sigillati solo i campi di `bloodPanels`, `visits`,
`injuries`, `attachments`, `segments`, `cycleLog`; `metrics`, `log`,
`bodyMeasures`, `tests` e `menstrualCycle` erano **in chiaro**. Anche l'alias
legacy `biometrics`, finché non viene migrato in `metrics`, viene sigillato con
gli stessi campi delle misure.

### 1.2 Cosa resta in chiaro a riposo (limite dichiarato)

- **Profilo dell'atleta**: `id`, `name`, `sex`, `age`, `height`, **`weight`**,
  **`bodyFat`**, `goal`, `primarySport`, `allergens`, `restrictions`,
  `supplements`, `coachId`, `base`, `week`, `overrides`, `weightGoal`,
  `carbPeriodization`, `macro*`, `contact` (email, telefono, Telegram,
  WhatsApp), `consents` (data, versione, IP), `notify`, `integrations` (solo
  metadati; i segreti sono sigillati da `secrets.js`), `nutrition` (maschere;
  `sealed` sigillato).
- **Altri dati dell'atleta**: `foodLog` (diario alimentare), `hydration`,
  `activities` (inclusi nome, traccia GPS, battito, potenza), `calendar` /
  eventi, `recipes`, `equipment`, `notes` (messaggi e thread), `annotations`,
  `weeklyCoachNotes`, `coachingIntro`, `coachMemory` (preferenze, vincoli,
  alimenti da evitare, infortuni, decisioni), `fuelTrials`, `planHistory`,
  `racePlans` e strategie gara approvate, `assignedRecipes`, `progressShares`
  (impronte), `tombstones`, `diaryOps`, `specialDays`, `weeklyReviews`.
- **Altri dati dell'installazione**: catalogo `foods` e `schemes`, `recipes`,
  `groups`, `challenges`, `comms`, `notifications`, `audit`, `deletions`,
  `clientErrors`, `ops`, `settings`, `adminProfile`, `coachProfile`, `staff`,
  `auth` (utenti; password scrypt con salt), `coachPass`/`adminPass` (scrypt),
  `sessions` (impronte SHA-256 dei token), `mfa` (segreti TOTP sigillati),
  `passkeys` (chiave pubblica), `invites` (impronta del token), `pushKeys`
  (chiave pubblica e **privata VAPID in chiaro** nell'archivio), `pushSubscriptions`
  (endpoint e chiavi del browser), `emailSettings` (`keySealed` sigillato),
  `providers` (segreto sigillato), `aiProfiles` (`keySealed` sigillato),
  `aiProposals` (contenuto delle proposte, senza chiavi), `assistantAccesses`
  (impronte dei token), `assistantRequests`, `mcpClients`, `mcpAuthRequests`,
  `mcpAuthCodes`, `idempotency` (fino a 24 ore).
- **Allegati**: i **byte** di referti, foto dei progressi, foto e video delle
  attività stanno in un bucket privato Supabase (`fuel-attachments`,
  `public: false`, link firmati di 60 secondi) o in `DATA_DIR/attachments` con
  permessi `0700`/`0600`: **non** sono cifrati campo per campo, solo il bucket è
  privato e i metadati (nome, data, nota, coordinate) sono sigillati.
- La cifratura non nasconde la **struttura**: chi legge l'archivio senza chiave
  vede che esistono record `metrics`, `log`, `tests`, `bodyMeasures`, quanti
  sono, gli identificativi e i metadati di servizio (per esempio `source:
  "Garmin"`, `syncedAt`, `author: "atleta"`).

### 1.3 Chiave, rotazione, limiti

- Chiave: `FC_SECRET_KEY` (64 caratteri esadecimali o base64 di 32 byte),
  validata da `secrets.js`; senza, viene derivata con HKDF-SHA256 da
  `SUPABASE_SERVICE_KEY` (salt `fuel-coach`, info `fc-secrets-v1`). La stessa
  chiave cifra dati sanitari e segreti (`integrations`, `nutrition`, `aiProfiles`,
  `emailSettings`, `providers`, `mfa`).
- **Rotazione (5.202.0)**: `FC_SECRET_KEY_PREVIOUS` accetta una o più chiavi
  precedenti separate da virgola. `secrets.open` prova la chiave corrente e poi
  le precedenti (apertura); `secrets.seal` usa solo la corrente. Dopo il
  salvataggio successivo i campi si riscrivono con la nuova chiave; la vecchia
  si toglie quando il pannello non segnala più campi non aperti. Procedura in
  `Docs/ADMIN.md` §15.1.
- **Senza chiave** (`FC_SECRET_KEY` mancante e `SUPABASE_SERVICE_KEY` corta): il
  server funziona, i campi restano in chiaro e `GET /api/admin/system` /
  «Stato del sistema» segnala «non cifrati».
- **Chiave persa o sbagliata**: `openState` non inventa valori; i campi che non
  si aprono vengono tolti dalla copia in memoria e contati in `failed`
  (`restore-drill.js` li dichiara nella prova di ripristino). Un salvataggio
  successivo scriverebbe lo stato senza quei campi: **la chiave va conservata
  con i backup**, e in una rotazione si usa `FC_SECRET_KEY_PREVIOUS`. Non c'è
  ancora un blocco automatico dei salvataggi quando `failed > 0` (punto SEC-18
  del piano agenti, non chiuso in questo giro).
- La rotazione della chiave di servizio Supabase invalida la chiave derivata;
  per questo è consigliata `FC_SECRET_KEY` esplicita.

### 1.4 Record legacy, migrazione reversibile, rollback

- **Nessuna migrazione di schema o di dati**: i record scritti prima della
  5.202.0 restano in chiaro e si leggono come sempre (`openState` lascia intatti
  i campi non sigillati). Al salvataggio successivo anche i record legacy
  vengono sigillati campo per campo (prova: «un record legacy in chiaro e uno
  nuovo sigillato convivono e si rileggono» in `test/fieldcrypto.test.js`).
- **Nessuna migrazione sui dati reali eseguita**; le prove usano un archivio
  temporaneo sintetico (`test/encryption-install.test.js`).
- **Rollback del codice**: tornare alla 5.201.0 è sicuro finché non sono stati
  scritti record nuovi sigillati; dopo, la versione vecchia non conosce i nuovi
  campi (`metrics`, `log`, `bodyMeasures`, `tests`, `menstrualCycle`) e li
  lascia come proprietà `sealed_*` non decifrate (o li mostra vuoti): i valori
  restano cifrati nel documento finché si torna alla 5.202.0 con la stessa
  chiave, ma non sono leggibili dalla versione vecchia. Per un rollback pulito
  con scritture già avvenute: ripristinare lo snapshot precedente al rilascio
  (conservato in `fuel_state_history` o `fuel-backups`) e poi tornare al codice
  precedente.
- La cifratura è reversibile in apertura con la chiave corretta; un backup
  sigillato con una chiave e ripristinato con un'altra perde i campi non
  apribili (contati in `failed`), non li corrompe.

---

## 2. Matrice dei dati e dei flussi

Legenda: *transito* = HTTPS/TLS verso il server e Supabase; *riposo* = cifratura
del campo nel documento `fuel_state` e nelle copie (vedi §1); i campi non
elencati in §1.1 sono in chiaro. *Soggetto*: atleta, staff, installazione.
*Destinatari esterni*: solo quelli indicati, per le funzioni che li usano.

| Dato / categoria | Finalità e base | Soggetto | Origine | Dove vive | Chi legge / modifica | Transito / riposo | Destinatari esterni | Retention | Export / cancellazione | Log / audit | Backup | Strumenti AI |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Identità e accesso (nome, utente, hash scrypt, sessioni SHA-256, MFA, passkey, inviti) | autenticazione e sicurezza (contratto) | atleta, staff | atleta/staff/admin | `state.auth`, `staff`, `sessions`, `mfa`, `passkeys`, `invites`, `coachPass`, `adminPass` in `fuel_state`; cookie/header di sessione | admin; titolare per la propria password; nessuno legge la password in chiaro | HTTPS/TLS; a riposo hash scrypt/SHA-256, segreto TOTP sigillato, chiave pubblica passkey | nessuno (solo servizi di posta per reset admin, se configurati) | fino a revoca/cancellazione; sessioni 30 giorni; inviti 72 ore | `/api/me/export` senza hash/password; cancellazione con atleta | registro `login`, `passkey`, `mfa`, `staff-*`; **password generate stampate una volta nella console al primo avvio/reset se manca la variabile** | snapshot e copie contengono hash e `auth` (per il ripristino), segreti integrazioni rimossi | no |
| Profilo e contatti atleta (nome, sesso, età, altezza, peso, massa grassa, obiettivo, allergeni, restrizioni, integrazioni, contatto, consensi con IP) | coaching e nutrizione (consenso/contratto) | atleta | atleta, staff, import | record atleta in `fuel_state`; copia offline cifrata del proprio stato nel browser | atleta (proprio), staff (tutti gli atleti dell'installazione), admin | HTTPS/TLS; **in chiaro** a riposo (peso e composizione del profilo restano in chiaro; consensi con IP) | fornitori collegati dall'atleta (vedi sotto); servizi di notifica se attivi | fino a modifica/cancellazione | export atleta/admin; cancellazione atleta | `me.export`, `health-consent.grant/revoke`, `connections.*`; nei log applicativi solo metadati | sì, nelle copie | contesto AI: nome, obiettivo, peso, allergeni (non sesso/età/altezza) |
| Diario alimentare, idratazione, spesa, ricette assegnate | coaching nutrizionale (contratto/consenso) | atleta | atleta, import, integrative | `foodLog`, `hydration`, `shopping` in `fuel_state` | atleta (proprio), staff (tutti), admin | HTTPS/TLS; in chiaro a riposo | fornitori di ricerca alimenti (solo testo cercato); canali di notifica | tetti interni (diario 1500 voci, idratazione 200, ecc.) e cancellazione | export atleta/admin; cancellazione atleta | `diary.*`, `ingest.*` con conteggi | copie | sì, come catalogo alimenti e schemi nel contesto proposte; le voci del diario non vengono inviate salvo richiesta esplicita |
| Piano, schemi, settimana, carichi, obiettivi, periodizzazione | coaching (contratto) | atleta | staff/atleta | `week`, `dayLoad`, `weightGoal`, `carbPeriodization`, `schemes`, `planHistory` in `fuel_state` | staff e atleta (le letture sono dello staff; modifiche per ruolo e separazione compiti) | HTTPS/TLS; in chiaro | nessuno | fino a modifica; storico 20 versioni piano | export atleta/admin; cancellazione atleta | `coach.*`, `plan-template.*`, `weight-goal` | copie | sì (schemi e carichi nel contesto proposte) |
| Attività sportive, tracce GPS, analisi, meteo | coaching e analisi attività (contratto) | atleta | atleta (upload FIT/TCX/CSV), Strava/Garmin/Polar/COROS/Suunto/Intervals.icu, Open Health Sync | `activities` in `fuel_state` (incluse tracce compatte); file originali non conservati salvo estrazione; meteo in memoria 6 ore | atleta (proprie), staff (tutte), admin | HTTPS/TLS; in chiaro a riposo; meteo inviato con coordinate arrotondate a 2 decimali, data/ora | fornitori di attività (se collegati); Open-Meteo (coordinate arrotondate); Intervals/Garmin/COROS/Suunto per l'invio di sedute pianificate | fino a potatura interna (max 40.000) o cancellazione | export atleta/admin; cancellazione atleta | `activity.*`, `workout.send`, `connections.sync` con conteggi | copie | lettura seduta con AI: dati numerici dell'attività selezionata e domande (nessun nome/nota) |
| Misure biometriche e salute e check-in (`metrics`, `log`) | coaching e monitoraggio (consenso art. 9) | atleta | atleta, staff, import Apple Health/CSV, Garmin/WHOOP/Open Health Sync | `metrics`, `log` in `fuel_state` | atleta (proprie), staff (tutte), admin | HTTPS/TLS; **campi sigillati** (`sealed_*`) | fornitori di attività (se collegati); AI per lettura seduta (dati numerici); nessun altro | tetti 3000 misure; potatura; cancellazione atleta | `/api/me/export`, `/api/health/export` in chiaro per richiesta; cancellazione atleta | `health.metric*`, `health.read`, `health.export`, `health.import` con soli conteggi/chiavi; `health-consent.*`; **nessun valore** | copie sigillate | lettura seduta (`/api/ai/session-reading`), proposta AI non invia le misure; il check-in non viene inviato salvo ai minimali della seduta (campi numerici selezionati) |
| Misure corporee personalizzate (`bodyMeasures`) | coaching (consenso art. 9) | atleta | atleta, staff | `bodyMeasures` in `fuel_state` | atleta (proprie), staff (tutte), admin | HTTPS/TLS; **campi sigillati** | nessuno | tetto 2000; cancellazione atleta | export atleta e `/api/health/export`; cancellazione atleta | `health.body-measure*` con `site`/`unit` (metadato, non il valore) | copie sigillate | no |
| Valutazioni BIA e test di endurance (`tests`) | coaching (consenso art. 9) | atleta | staff (coach/nutrizionista/nutricoach/admin) | `tests` in `fuel_state` | atleta (proprie, in lettura), staff (tutte), admin | HTTPS/TLS; **campi sigillati** | nessuno | tetto 200; cancellazione atleta | export atleta/admin; `/api/me/export`; cancellazione atleta | `athlete-test` con `kind` e scrittura del valore di profilo peso/bodyFat in chiaro; `health-consent` | copie sigillate | `get_tests` MCP (scope `tests:read`) restituisce solo data, tipo e valori principali, senza note |
| Esami del sangue, visite, infortuni, referti e foto (`bloodPanels`, `visits`, `injuries`, `attachments`) | finalità sanitarie/coaching (consenso art. 9) | atleta | atleta, staff, allegati | `fuel_state` (metadati e campi sigillati); byte degli allegati in bucket privato `fuel-attachments` o `DATA_DIR/attachments` | atleta (propri), staff (tutti), admin; allegati letti con link firmato 60 s o rotta autenticata `/api/attachments/:id/raw` | HTTPS/TLS; campi sigillati; byte non cifrati campo per campo, bucket privato/permessi 0600 | nessuno | fino a eliminazione o cancellazione atleta; tetti 200/200/100/200 | export atleta e `/api/health/export`; cancellazione atleta con coda di cancellazione allegati (`attachmentDeletes`) | `health.visit`, `health.injury`, `health.blood`, `health.attachment*` con tipo/regione/categoria e byte, **senza esiti, referti, diagnosi o note** | copie sigillate; allegati inclusi nei backup indipendenti | no |
| Diario del ciclo (`cycleLog`) e ciclo importato (`menstrualCycle`) | coaching (consenso art. 9) | atleta | atleta; Garmin | `cycleLog` e `menstrualCycle` in `fuel_state` | atleta (propri), staff (tutti), admin | HTTPS/TLS; **campi sigillati** e oggetto `menstrualCycle` sigillato in blocco | Garmin (solo se collegato); `recovery:read` MCP per assistenti autorizzati (con consenso) | tetto 730 voci; cancellazione atleta | export atleta e `/api/health/export`; cancellazione atleta | `health.cycle*` con conteggi (`hasPeriod`, numero sintomi, `hasTemperature`), **senza sintomi né temperatura**; `health.read` | copie sigillate | `get_recovery` MCP (scope `recovery:read`, richiede consenso) |
| Messaggi, note, annotazioni, memoria del coach, note settimanali | comunicazione e coaching (contratto/consenso) | atleta e staff | atleta, staff | `notes`, `annotations`, `coachMemory`, `weeklyCoachNotes`, `coachingIntro` in `fuel_state` | atleta (propri messaggi), staff (tutti i thread e tutte le schede), admin (legge, non scrive) | HTTPS/TLS; **in chiaro a riposo** | canali esterni scelti (email/Telegram/WhatsApp/Push), fornitori AI per la memoria del coach nel contesto | ultime 2000 righe per thread; 200 annotazioni; cancellazione atleta | export atleta (`messages` = proprie note; `profile` include il resto); cancellazione atleta | `message.*`, `annotation.create`, `coach-memory.*` con soli metadati; il testo non entra nel registro | copie (in chiaro) | la memoria del coach (preferenze, vincoli, alimenti da evitare, infortuni, decisioni) entra nel contesto delle proposte AI |
| Notifiche, comunicazioni programmate, coda invii, preferenze | funzionamento del servizio | atleta/staff | server | `notifications`, `scheduledNotifs`, `comms`, `notify` in `fuel_state` | destinatario (proprie), staff, admin | HTTPS/TLS; in chiaro | canali scelti (Resend, Telegram, WhatsApp, Web Push) | 2000 righe coda/registro; notifiche potate | cancellazione atleta rimuove le proprie | `comms.*`, `notify.*` con stato | copie | no |
| Web Push (chiavi VAPID, sottoscrizioni) | avvisi a app chiusa (consenso del browser) | persona | browser | `pushKeys` (pubblica + **privata**), `pushSubscriptions` in `fuel_state`; chiave privata mai inviata al browser | server; admin (stato) | HTTPS/TLS; **VAPID privata in chiaro** nell'archivio, endpoint/chiavi browser in chiaro | servizi push del browser (FCM/Mozilla/Apple/WNS) solo per l'invio; carico cifrato aes128gcm | fino a revoca/cancellazione | `/api/state` non espone né chiavi né sottoscrizioni; `POST /api/push/unsubscribe` | nessun contenuto nei log | copie | no |
| Token e chiavi delle integrazioni, credenziali app, chiavi nutrizionali, chiave AI personale | collegamento ai servizi scelti (consenso esplicito dell'atleta) | atleta, staff | atleta/staff/admin | `integrations[*].sealed*`, `nutrition[*].sealed`, `aiProfiles[*].keySealed`, `providers[*].sealed`, `emailSettings.keySealed` in `fuel_state` | server; browser solo maschera/stato (`GET /api/connections`, `/api/ai/status`) | HTTPS/TLS; **sigillati AES-256-GCM** con `secrets.js` | il servizio collegato riceve i dati necessari alla richiesta; AI: chiave nell'intestazione, non nel corpo; Slack webhook, Resend, Telegram, WhatsApp, OpenRouter | fino a revoca/disconnessione; token OAuth in scadenza | `/api/me/export` e admin export rimuovono `sealed*`, token, segreti, hash, chiavi; revoca/cancellazione | `connections.*`, `ai.key.*`, `admin.providers` con provider/modello/host, mai la chiave | copie: `stripExportSecrets` rimuove i segreti/sealed prima dei backup; i segreti delle integrazioni non finiscono nelle copie | solo la chiave personale dell'AI, mai condivisa tra persone |
| Accessi per assistenti esterni (MCP/OAuth 2.1), richieste in attesa, idempotenza | automazione autorizzata dall'atleta | atleta | atleta/assistenti | `assistantAccesses` (impronta SHA-256), `assistantRequests` (scritture proposte), `mcpClients`, `mcpAuthRequests`, `mcpAuthCodes`, `idempotency` | atleta, assistente con lo scope concesso, admin | HTTPS/TLS; impronte in chiaro, token visibili una sola volta | assistente esterno scelto dall'atleta; webhook/servizi configurati | accessi 30/90/365 giorni, richieste 7 giorni, codici 5 minuti, idempotenza 24 ore | cancellazione atleta rimuove accessi, richieste, codici; `POST /api/assistant/access` revoca | `assistant.*`, `assistant.oauth-*`, `assistant.write` con scope/tipo, senza token né contenuti | copie | l'assistente legge direttamente lo stato dell'atleta secondo gli scope (`plan/diary/checkin/activities/tests/calendar/recipes/race/recovery`); `recovery:read` richiede consenso |
| Proposte AI e conflitti | assistente (proposta, approvazione manuale) | atleta | atleta/staff/AI | `aiProposals` in `fuel_state`; registro `ai.*` | autore della proposta, staff di competenza, admin | HTTPS/TLS; in chiaro | fornitore AI scelto dalla persona (chiave personale/OpenRouter) | fino ad approvazione/rifiuto | export/cancellazione atleta | `ai.proposal`, `ai.approve`, `ai.reject` con tipo, conteggi, conflitti; **nessun prompt né risposta** | copie | no (è il risultato) |
| Registro audit e contatori errori client | sicurezza e diagnosi (interesse legittimo) | chi agisce nell'installazione | server, browser | `audit` (max 5000, 365 giorni), `clientErrors` (firme) in `fuel_state` | admin (`GET /api/admin/audit`), nessuno degli atleti | HTTPS/TLS; in chiaro | nessuno | 365 giorni / 5000 righe; firme errori 40 | ricostruito con l'archivio; non esportato nel `/api/me/export` dell'atleta | `cleanMeta` rimuove chiavi che contengono pass/secret/token/code/key/cookie/authorization/credential/url/message/from/email/name/subject/text, max 8 voci, stringhe 120 caratteri; `target` e `ip` restano (IP troncato 80) | copie | no |
| Backup, snapshot, copie giornaliere, bundle, export | continuità e portabilità | installazione | server | `fuel_state_history` (≤200 copie, 14 giorni), bucket privato `fuel-backups` (gzip giornaliero, 30 giorni), `/api/admin/backup` ed export (JSON, riautenticazione), `/api/ops/backup-bundle` (token), artefatto GitHub cifrato 30 giorni | admin per pannello/export; workflow con token per bundle; nessun atleta | HTTPS/TLS; history/offsite/bundle sigillati da `fieldcrypto`; export admin minimizzato **in chiaro** (riautenticazione) | GitHub (artefatto del workflow di backup, cifrato AES-256-GCM con passphrase separata); Supabase Storage | 14 giorni history, 30 giorni copia giornaliera, 30 giorni artefatto GitHub | la cancellazione dell'atleta non riscrive le copie già fatte; tombstone impedisce il ritorno dell'atleta al ripristino; la copia pre-ripristino resta | `admin.backup`, `admin.restore`, `ops.backup*`, `restore-drill` | — | no |
| Dati locali del browser | uso offline dell'app (consenso/contratto) | atleta | browser | `localStorage`: copia cifrata dello stato dell'atleta e coda cifrata (AES-GCM, massimo 100 voci/30 giorni); chiave in IndexedDB non estraibile (ripiego locale) | browser dell'atleta; nessun altro | dopo il login: HTTPS/TLS; a riposo nel browser: AES-GCM per copia e coda; preferenze tema in chiaro; service worker non mette in cache le API | nessuno | coda 30 giorni, 100 voci; logout cancella copia, coda, chiave | logout/cancellazione locale; `POST /api/me/erasure` chiude la sessione | nessuno | — | no |
| Rotte pubbliche: invito, condivisione progressi, feed ICS, security.txt, licenza/termini | funzionamento del servizio (contratto) | atleta/installazione | server | token/impronte in `fuel_state`; pagine pubbliche | chiunque abbia il link (portatore); nessun login per invito, condivisione, ICS, licenza, termini | HTTPS/TLS; **il token di invito/condivisione/ICS è un portatore**: va trattato come una password | browser di chi apre il link | invito 72 ore; condivisione 1-30 giorni; ICS fino a revoca | condivisione revocata; invito monouso; ICS revocato | `invite.*`, `progress-share.*`, `ics-token.*` senza token | copie | no |

### 2.1 Cosa esce verso i fornitori esterni

| Destinatario | Dati inviati | Dati ricevuti | Quando |
|---|---|---|---|
| Fornitore AI scelto (chiave personale o OpenRouter) | **proposte**: catalogo alimenti/schemi, nome atleta, obiettivo, peso, allergeni, memoria del coach, carichi, tipo di dominio; **stima pasto**: nome, obiettivo, peso, allergeni, pasti ammessi, testo descritto e/o foto; **ricetta da foto**: foto + schema JSON richiesto; **lettura seduta**: dati numerici dell'attività, durata, carico, battito/potenza, domande. La chiave viaggia nell'intestazione, mai nel corpo | proposta JSON, voci stimate, bozza ricetta, lettura e domande | solo su azione della persona; l'host è verificato con allowlist `outbound.js` |
| Strava, Garmin, Polar, COROS, Suunto, WHOOP, Intervals.icu, Open Health Sync | richieste di autorizzazione, codice OAuth, chiave personale, richiesta attività; per l'invio seduta: titolo, data, durata, carico, passi | attività; per Garmin/WHOOP/Open Health Sync anche parametri biometrici e ciclo (solo con consenso salute per Garmin/WHOOP/Open Health Sync) | collegamento e sincronizzazione periodica (ogni mezz'ora se il servizio è sveglio) |
| Open-Meteo | coordinate arrotondate a 2 decimali, data/ora UTC di inizio attività | temperatura, condizioni, vento | meteo di un'attività con traccia GPS |
| PubMed, Open Food Facts, USDA, TheMealDB, Edamam, Nutritionix, FatSecret | testo cercato (e chiave personale per i servizi a chiave) | citazioni / valori nutrizionali | ricerca su richiesta |
| Resend/SendGrid/Mailgun/Brevo | destinatario, oggetto, testo dell'email scelta | esito invio | invio email (opt-in) |
| Telegram, WhatsApp, Slack | testo del messaggio/notifica e identificativo del destinatario; Slack: solo webhook configurato | esito | invio messaggio (opt-in) |
| Servizi push del browser (FCM, Mozilla, Apple, WNS) | endpoint e chiavi della sottoscrizione del browser; carico cifrato aes128gcm | esito/410 | notifica push (opt-in) |
| Render, GitHub, Supabase | hosting, repository, database/Storage: dati dell'archivio, log applicativi, artefatti di backup cifrati | — | continuo / su evento |
| Monitoraggio esterno (workflow GitHub, webhook/Telegram del titolare) | solo `/healthz`, `/readyz`, `/opsz` (conteggi) e stato workflow di backup; **nessun dato personale** | stato del servizio | monitoraggio |

---

## 3. RLS e autorizzazioni per ruolo e risorsa

### 3.1 Supabase (RLS)

- `supabase/schema.sql` crea `fuel_state` e `fuel_state_history` ed esegue
  `alter table ... enable row level security` su entrambe; **non definisce
  nessuna policy**. Con RLS attiva e nessuna policy, i ruoli `anon` e
  `authenticated` non leggono né scrivono: l'accesso passa solo dalla chiave
  `service_role`, usata esclusivamente dal server (`SUPABASE_SERVICE_KEY`).
  L'app **non usa la chiave `anon`**: non c'è accesso diretto dal browser a
  Supabase.
- Lo Storage usa bucket privati creati dal server (`public: false`):
  `fuel-attachments` (allegati) e `fuel-backups` (copie giornaliere); gli allegati
  si leggono con link firmati di 60 secondi o rotta autenticata.
- `supabase_migrations.schema_migrations` è l'unica terza tabella creata dallo
  schema ed è usata dalla dashboard/CLI, non dall'app.
- **Verifica**: fatta su `supabase/schema.sql` e sul codice che parla con
  Supabase in questo repository. **Non verificata** contro il progetto live in
  questo giro (nessun accesso al pannello Supabase da questo ambiente).

### 3.2 Ruoli e permessi

Fonte unica: `access.js` (`ROLES`, `PERMISSIONS`, `effectivePermissions`).
`admin` ha `*`; `state:read` è di tutto lo staff; l'atleta ha `state:self` e
legge solo il proprio stato.

| Risorsa / rotta | admin | coach | nutrizionista | nutricoach | atleta | Prova |
|---|---|---|---|---|---|---|
| `/api/state` | tutti gli atleti (sanitizzati) | tutti gli atleti | tutti gli atleti | tutti gli atleti | solo sé stesso | `test/isolation-proof.test.js`, `test/roles-matrix.test.js` |
| Piano e schemi (`PUT /api/state`, `/api/athlete/training`, `/api/athlete/nutrition-menu`, `/api/plan-templates`) | sì | allenamento; nutrizione no con separazione | nutrizione; allenamento no con separazione | entrambi | piano proprio; mai scrittore nutrizione/all. | `test/roles-matrix.test.js`, `test/sec-04-07.test.js` |
| Dati di salute (`/api/health/*`) | scrive e legge | legge; **non scrive con separazione**, scrive con separazione spenta | scrive e legge | scrive e legge | scrive solo i propri con consenso; legge i propri | `test/roles-matrix.test.js`, `test/sec-04-07.test.js`, `test/health-consent-http.test.js` |
| Valutazioni `tests` (`/api/athlete-tests`) | scrive e legge | scrive e legge (`tests:write`) | scrive e legge (`tests:write`) | scrive e legge | legge le proprie; non scrive (`403`) | `test/roles-matrix.test.js`, `test/workflows.test.js` |
| Visite, esami, infortuni, allegati, diario ciclo, misure, check-in | tutti | lettura; scrittura come sopra | scrittura e lettura | scrittura e lettura | solo i propri; consenso richiesto per scrivere | `test/health-consent-http.test.js`, `test/cycle.test.js`, `test/body-measures.test.js`, `test/progress-photos.test.js` |
| Connessioni ai servizi | collega? No: la chiave e il consenso sono dell'atleta; sincronizza/revoca admin o coach/nutricoach proprietario | proprietario (o senza coachId) | **non** opera (403) | proprietario | collega, revoca, sincronizza le proprie (non un altro atleta) | `test/sec-08` in `test/sec-review-fixes.test.js` / `test/roles-matrix.test.js`, `test/isolation-proof.test.js` |
| Messaggi | legge (non scrive) | legge tutto, scrive ai propri atleti | legge tutto, scrive | legge tutto, scrive | proprie conversazioni | `test/messages-http.test.js`, `test/roles-matrix.test.js` |
| Canali personali | proprio | proprio | nessuno (403) | nessuno (403) | proprio | `test/roles-matrix.test.js`, `test/sec-04-07.test.js` |
| Analytics | tutti | tutti | tutti | tutti | — | `test/roles-matrix.test.js` |
| Amministrazione (`/api/admin/*`, audit, sessioni, backup, ripristino, impostazioni) | sì | no (403), salvo `/api/admin/backup`? solo admin | no | no | no | `test/roles-matrix.test.js`, `test/workflows.test.js` |
| `/api/me/export` | atleta scelto | — | — | — | solo proprio | `test/sec-review-fixes.test.js` |
| `/api/me/delete` | qualsiasi atleta | — | — | — | proprio (con password) | codice `server.js`; `privacy.removeAthlete` |
| `/api/me/erasure` | — | — | — | — | proprio (conferma CANCELLA) | `routes/connections.js`; `test/cycle.test.js` (cancellazione) |
| Assistente AI personale (`/api/ai/*`) | propria chiave, entrambi i domini | propria chiave, solo allenamento | propria chiave, solo nutrizione | propria chiave, entrambi | propria chiave, solo allenamento e solo per sé | `test/ai*.test.js`, `test/meal-estimate.test.js`, `test/recipe-photo-ai.test.js` |
| MCP/OAuth assistenti esterni | — | — | — | — | crea accessi e scope, conferma le scritture, legge il registro | `test/assistant-http.test.js`, `test/assistant-recovery.test.js`, `test/mcp-oauth.test.js` |

Verifiche chiave: un atleta non legge dati di un altro atleta (stato, piano,
salute, allegati, messaggi, segmenti, connessioni, export) in
`test/isolation-proof.test.js`, `test/roles-matrix.test.js`,
`test/sec-04-07.test.js`, `test/health-consent-http.test.js`,
`test/progress-share.test.js`; coach e nutrizionista non escono dagli ambiti
autorizzati (allenamento/nutrizione, separazione compiti, salute, gare,
connessioni, canali, chiavi personali) negli stessi test e in
`test/sec-review-fixes.test.js`.

**Limiti dichiarati dell'autorizzazione**: lo staff dell'installazione (admin,
coach, nutrizionista, nutricoach) legge lo stato di **tutti** gli atleti, e in
particolare `/api/health/summary` e `/api/health/export` sono aperti a tutto lo
staff (letture registrate come `health.read`/`health.export`), per progetto non
c'è separazione per singolo atleta nella lettura; `coachId` limita scritture e
connessioni, non la lettura. `/api/analytics` è dello staff e mostra valori
aggregati di salute (peso attuale, andamento, sonno, energia, aderenza) di tutti
gli atleti. Il registro `audit` non è append-only esterno. `/api/messages` è
leggibile da tutto lo staff (l'admin non scrive).

### 3.3 Correzioni di questo giro

- **Garmin e consenso salute**: `routes/connections.js` ora richiede il consenso
  ai dati di salute (nello stesso modo di WHOOP e Open Health Sync) sia al
  collegamento (`409 health-consent`) sia alla sincronizzazione; senza consenso
  si importano solo le attività e non `metrics`/`menstrualCycle`. Chiave e dati
  restano dell'atleta; `test/garmin-health.test.js` prova il rifiuto senza
  consenso e il consenso dichiarato da `/api/connections/consent`.
- **Valutazioni**: `/api/athlete-tests` richiede il consenso ai dati di salute
  per **tutte** le valutazioni (BIA e endurance), non più solo per la BIA.
- **Cancellazione**: `privacy.collectDeletion` contava `athlete.athleteTests`
  (campo inesistente) invece di `athlete.tests`: ora la ricevuta di
  cancellazione conta davvero le valutazioni.
- **Cifratura**: campi di §1.1 sigillati; `FC_SECRET_KEY_PREVIOUS` per la
  rotazione senza perdita; `privacy.collectDeletion` e `get_recovery` restano
  coerenti (vedi test).

---

## 4. Log, errori, analytics, prompt AI

- **Registro (`audit`)**: `access.appendAudit` conserva `at`, `role`, `user`,
  `action`, `target` (160 caratteri), `ip` (80), `ok` e `meta`. `cleanMeta`
  accetta al massimo 8 voci scalari; **scarta** le chiavi che contengono
  `pass`, `secret`, `token`, `code`, `key`, `cookie`, `authorization`,
  `credential`, `url`, `message`, `from`, `email`, `name`, `subject`, `text`
  (case-insensitive), tronca i valori a 120 caratteri e ignora oggetti annidati.
  Nei meta delle rotte salute restano metadati come `site`/`unit` della
  circonferenza, `region`/`status` dell'infortunio, `type` della visita, numero
  di sintomi/temperatura del ciclo come booleani/conteggi, nomi delle chiavi di
  misura (`key` viene scartata perché contiene "key"); **i valori sanitari non
  vengono registrati**. Tetto: 5000 voci, retention 365 giorni, priorità agli
  eventi critici (`SEC-12`). Non è un registro append-only esterno.
- **Log applicativi (console)**: nessun valore sanitario; tracciano porta,
  archivio, errori Supabase/HTTP, avvisi CSRF (host di origine + URL), esiti di
  lavoro periodico, Telegram, OAuth MCP. **Al primo avvio o dopo un reset, se
  mancano `ADMIN_PASSWORD`/`COACH_PASSWORD`, la password generata viene stampata
  una sola volta nella console** (visibile a chi legge i log dell'host): è un
  comportamento dichiarato, da considerare nel trattamento dei log. `IP` degli
  accessi e `user` finiscono nel registro.
- **Errori client**: `/api/client-error` conserva una **firma** (messaggio senza
  cifre, URL senza query/frammento e senza identificativi esadecimali lunghi,
  troncata a 120/80) e la conta in `clientErrors`; il testo completo resta nel
  `meta.message` dell'audit? No: `message` è tra le chiavi scartate da
  `cleanMeta`, quindi il registro non lo conserva; la firma non contiene numeri
  né identificativi.
- **Analytics** (`GET /api/analytics`): solo staff; per ogni atleta restituisce
  `id`, `name`, `checkinCount`, `lastCheckin`, `avgEnergy`, `avgSleep`,
  `weightTrend`, `currentWeight`, `todayKcal`, `adherenceCounts`, `groupIds`.
  Nessuna nota né contenuto libero; i valori sono aggregati di salute visibili a
  tutto lo staff (limite dichiarato).
- **Prompt AI**: `ai.js` costruisce il contesto con **solo** ciò che serve alla
  proposta: catalogo alimenti (nome, categoria, macro, allergeni), schemi
  (nome, carico), carichi, nome/obiettivo/peso dell'atleta, allergeni, memoria
  del coach, tipo di dominio. Stima pasto: nome, obiettivo, peso, allergeni,
  pasti ammessi, testo e/o foto. Ricetta da foto: foto e schema JSON. Lettura
  seduta: dati numerici dell'attività (durata, distanza, battito, potenza,
  carico) e campi del check-in selezionati. **Non inviano** esami del sangue,
  visite, infortuni, diario del ciclo, messaggi o note (la memoria del coach può
  contenere infortuni scritti dallo staff). I prompt e le risposte non sono
  conservati sul server; i registri `ai.*` riportano solo tipo, conteggi, esito
  e conflitti; la foto non viene conservata. Le chiamate usano la chiave
  personale della persona, con host verificato (`outbound.js`, HTTPS, allowlist
  `FC_AI_ALLOWED_HOSTS`), e restano spese di chi la usa.
- **MCP** (`routes/assistant.js`): l'assistente vede solo lo stato dell'atleta
  che ha creato l'accesso e solo gli scope concessi; `get_checkins` e `get_tests`
  restituiscono campi di salute (sonno, HRV, FC, energia, dolori; peso, grassa,
  massa magra, VO2max, soglie) entro ±14/±180 giorni, senza note; `get_recovery`
  richiede anche il consenso salute corrente e include prontezza e ciclo senza
  esami/visite/note; le scritture sono proposte in attesa e si applicano solo
  dopo la conferma dell'atleta; il registro delle chiamate tiene gli ultimi 20
  esiti (nome strumento, esito), i token esistono solo come impronta SHA-256.

---

## 5. Esito sintetico

- **Cifrato a riposo** (AES-256-GCM, campo per campo): esami, visite, infortuni,
  metadati/allegati (nome, data, nota, coordinate), segmenti, diario del ciclo,
  parametri biometrici e check-in, misure corporee, valutazioni BIA/test,
  oggetto `menstrualCycle`; in più tutti i segreti (token integrazioni, chiavi
  nutrizionali e AI, TOTP, credenziali app).
- **Non cifrato a riposo** (dichiarato): profilo (inclusi peso/massa grassa
  correnti), diario, attività, messaggi/note, memoria coach, proposte AI,
  chiave privata VAPID, byte degli allegati (bucket privato/permessi), registri,
  copie JSON `admin/export` e `admin/backup`; le copie storiche e i bundle sono
  sigillati.
- **Autorizzazioni**: ruoli e separazione compiti verificati dai test citati;
  due correzioni di privacy (consenso Garmin e consenso per tutte le
  valutazioni) e una di conteggio cancellazione in questo giro.
- **RLS**: attiva senza policy su entrambe le tabelle; accesso solo con
  `service_role` lato server; bucket privati. Non verificato dal vivo.
- **Chiavi**: `FC_SECRET_KEY` o derivata da `SUPABASE_SERVICE_KEY`;
  `FC_SECRET_KEY_PREVIOUS` per la rotazione; senza chiave tutto resta in chiaro
  e il pannello lo dice; chiave persa → campi non aperti tolti e contati, non
  inventati; nessun blocco automatico dei salvataggi con `failed > 0`.
- **Nessuna migrazione reale, nessun deploy**: le prove sono su archivi
  temporanei sintetici.

---

## Documenti collegati

- [DPIA-REGISTRO-TRATTAMENTI.md](DPIA-REGISTRO-TRATTAMENTI.md) — bozza
  tecnica del registro dei trattamenti, mappa dei flussi, analisi dei rischi,
  misure tecniche e organizzative, retention e cancellazione, richieste degli
  interessati, incident response/data breach e valutazione di necessità della
  DPIA. Non è una DPIA né una dichiarazione di conformità GDPR.
- [RAPPORTO-VISIBILITA.md](RAPPORTO-VISIBILITA.md) — rapporto decisionale su
  repository pubblico/privato, `LICENSE`, proprietà, provenienza e diritti;
  nessuna modifica a visibilità, licenza, copyright o accessi.
