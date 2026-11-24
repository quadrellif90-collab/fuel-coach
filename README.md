# Fuel Coach

Piattaforma web per organizzare piani settimanali di nutrizione per il ciclismo e la corsa, gestire gli atleti, monitorare l'alimentazione e consultare fonti nutrizionali e bibliografiche. Include tre ruoli: amministratore del sito, coach/nutrizionista e atleta.

Versione corrente: **3.4.2** (vedi `CHANGELOG.md`).

## Struttura

- `index.html` — struttura e stile dell'interfaccia
- `app.js` — viste coach/atleta, diario alimentare, idratazione, ricette, analytics, pannello di amministrazione
- `server.js` — server Node, API, autenticazione, header di sicurezza e persistenza
- `access.js` — ruoli, permessi, password e impostazioni operative
- `integrations.js` — connettori per Open Food Facts (anche barcode), PubMed/NCBI, Strava e Intervals.icu, più i parser FIT/TCX/CSV
- `migrations.js` — migrazioni additive e versionate dello stato (schema v7)
- `data.js` — alimenti, schemi e atleti dimostrativi (dati fittizi)
- `supabase/schema.sql` — tabelle dell'archivio persistente e dello storico
- `Dockerfile` — immagine del server (Node 22-slim)
- `manifest.json` — manifest PWA per installazione su dispositivo
- `sw.js` — service worker per caching offline
- `.github/workflows/backup.yml` — backup automatico giornaliero su GitHub Actions
- `SECURITY.md` — controlli prima di ogni commit e deploy
- `PRIVACY.md` — come l'applicazione tratta i dati

## Funzionalità principali

### Viste coach
- **Archivio e versione**: stato archivio, versione in esecuzione, migrazioni
- **Atleti**: gestione anagrafica, peso, composizione corporea, schede, modifica password
- **Piani alimentari**: schemi nutrizionali settimanali con macros
- **Ricette**: creazione ricette con ingredienti e calcolo macros automatico
- **Race fueling**: calcolatore carb/h, fluidi/h, sodio/h, piano orario, carb-load
- **Analytics**: dashboard aderenza, energia, sonno, peso, kcal per atleta
- **Integrazioni**: attività condivise Strava/Intervals.icu con sincronizzazione idempotente, decisione mantieni/adatta il piano, upload FIT/TCX/CSV (Garmin Connect, Wahoo e TrainingPeaks restano importabili solo via file)
- **Messaggi**: comunicazione coach-atleta
- **Backup**: esportazione/importazione stato JSON

### Viste atleta
- **Il mio piano**: schema giornaliero, macros, pasti
- **Diario alimentare**: registrazione pasti, ricerca alimenti, codice a barre Open Food Facts, confronto piano vs consumato
- **Idratazione**: tracking ml/giorno con barra progresso
- **Obiettivo peso**: target, deficit calorico, ritmo settimanale, progress bar
- **Periodizzazione carboidrati**: toggle attiva/disattiva, 3 metodi (conservativo/moderato/aggressivo), macros dinamici per carico
- **Traguardi**: 10 achievement con badge e progress bar
- **Streak**: tracciamento check-in consecutivi (current/best)
- **Piano dinamico**: macros giornalieri basati su carico di allenamento
- **Cambio password personale**

### Sicurezza
- XSS: sanitizzazione input, escaping output
- CSRF: richieste riconosciute da `Origin`/`X-Forwarded-Host`, dall'header del client o da `Sec-Fetch-Site: same-origin`
- Rate limiting: login (max 8 tentativi per 10 minuti per IP)
- Password: timing-safe comparison, password atleta modificabile dall'atleta e dal coach
- Token: filtraggio da risposte client, cookie Secure
- Header di sicurezza: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy

### PWA
- Manifest con icone e metadata per installazione su dispositivo
- Service worker: rete prima per pagina e file dell'app, cache usata solo come ripiego fuori linea; le API non vengono mai servite dalla cache
- Installabile su dispositivo mobile e desktop

### Backup e persistenza
- Supabase (piano Free) per stato condiviso persistente
- Fallback file locale (`data/state.json`) quando Supabase non è configurato
- Storico su Supabase (`fuel_state_history`, conservazione configurabile: 14 giorni in partenza)
- Backup manuale esporta/importa alimenti, schemi, atleti, note (senza credenziali)
- Backup automatico giornaliero su GitHub Actions come artefatto del workflow, cifrato AES-256 e conservato 7 giorni, mai nel repository
- Migrazioni schema v1→v7 automatiche

## Avvio e configurazione

Il server ascolta su `PORT` (predefinita 8080) e serve l'app su `/`. Non sono necessarie dipendenze Node esterne.

| Variabile | Uso | Predefinito |
|---|---|---|
| `PORT` | porta di ascolto | `8080` |
| `COACH_USER` | utente coach | `coach` |
| `COACH_PASSWORD` | password del coach; se impostata vince a ogni avvio, altrimenti vale quella iniziale | `coach2026` |
| `ADMIN_USER` | utente amministratore del sito | `admin` |
| `ADMIN_PASSWORD` | password dell'amministratore; se vuota viene generata e scritta nel log | vuoto |
| `SUPABASE_URL` | URL del progetto Supabase | vuoto |
| `SUPABASE_SERVICE_KEY` | chiave segreta Supabase, solo server | vuoto |
| `DATA_DIR` | archivio JSON quando Supabase non è configurato | `./data` |
| `TZ` | fuso orario delle date dei check-in | fuso del server |
| `RESEND_API_KEY`, `EMAIL_FROM` | invio email facoltativo | vuoto |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | collegamento Strava facoltativo | vuoto |

Le chiavi vanno registrate nelle impostazioni del servizio (Render), **mai** nel repository: `.env` è escluso da `.gitignore` e `.env.example` elenca solo i nomi delle variabili. La ricerca PubMed e Open Food Facts non richiedono chiavi.

La password iniziale del coach è **`coach2026`** (utente `coach`). Compare nella pagina di accesso finché non la cambi dal pulsante **Password**: da quel momento vale solo quella scelta da te. Se `COACH_PASSWORD` è impostata, invece, quella vince a ogni avvio e riallinea la credenziale dell'archivio: è la via per recuperare un accesso perso.

La versione 3.4.2 ripristina una volta gli archivi già esistenti: password coach iniziale, nuovi codici per gli atleti (visibili al coach in **Amministrazione → Utenti**) e password amministratore rigenerata, con la consueta finestra **Configura ora l'amministratore**. Le sessioni aperte vengono chiuse e occorre accedere di nuovo.

Gli atleti possono cambiare la propria password dal profilo; il coach può reimpostare la password di un atleta dalla scheda atleta.

### Amministratore del sito

Il ruolo `admin` non è un super-coach: è il titolare dell'installazione. Entra con l'utente `ADMIN_USER` (predefinito `admin`) e la password `ADMIN_PASSWORD`.

- Se `ADMIN_PASSWORD` è impostata, quella è la password e si cambia solo da Render.
- Se è vuota, al primo avvio il server genera una password casuale e la scrive **una sola volta** nel log del servizio (`[Fuel Coach] Password amministratore generata: …`). Su Render si legge in **Logs**.
- Alternativa senza log: entro 72 ore dal primo avvio, la pagina di accesso mostra **Configura ora l'amministratore**. Chiede la password del coach (a prova che sei il titolare) e la nuova password di amministratore. Disponibile solo finché la password generata non è stata sostituita.
- Se `ADMIN_PASSWORD` viene impostata in un secondo momento, vince lei: si riavvia il servizio e si entra con quella.
- La password non viene mai restituita da nessuna API e non compare in nessuna pagina.

Il pannello **Amministrazione** contiene: panoramica dell'archivio, utenti e password degli atleti, sessioni attive con revoca, copie di sicurezza con ripristino, manutenzione (servizio chiuso ai non amministratori, pulizia, ripristino dati dimostrativi), impostazioni operative, registro delle operazioni e controllo di integrità dei dati.

#### Chi può fare cosa

| Azione | Amministratore | Coach | Atleta |
|---|---|---|---|
| Piani, atleti, gruppi, messaggi | sì | sì | no |
| Ricerca alimenti e letteratura | sì | sì | no |
| Propria settimana, check-in, diario, idratazione | — | — | sì |
| Password degli atleti | sì | sì | solo la propria |
| Password del coach | sì | solo la propria | no |
| Password dell'amministratore | sì (se non da ambiente) | no | no |
| Sessioni, revoca accessi | sì | no | no |
| Backup e ripristino da storico | sì | esportazione manuale | no |
| Impostazioni, manutenzione | sì | no | no |
| Ripristino dati dimostrativi | sì | no | no |
| Registro operazioni e integrità | sì | no | no |

L'elenco macchina è in `access.js` (`PERMISSIONS`) ed è applicato dal server su ogni rotta; il client riceve gli stessi permessi con la sessione e nasconde solo i comandi che il server rifiuterebbe comunque.

Se il coach dimentica la password, l’amministratore può reimpostarla dal pannello. Se non è disponibile alcun account amministratore, configura una nuova `ADMIN_PASSWORD` nelle variabili del servizio oppure usa il ripristino dell’archivio solo come ultima risorsa: esporta prima un backup, svuota lo stato e reimporta i dati. Quando lo stato viene ricreato, la password coach è generata casualmente e compare una sola volta nei log; non esiste più una password iniziale pubblica.

## Persistenza, backup e ritorno indietro

Con `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` configurate, lo stato condiviso è salvato nella tabella `fuel_state`. Senza Supabase viene usato `DATA_DIR/state.json`; in un container cloud quel file può essere temporaneo e andare perso a un riavvio.

Le copie di sicurezza vivono su quattro livelli:

1. **Storico su Supabase** — `fuel_state_history` riceve una copia dello stato una volta all'ora; le copie più vecchie di 14 giorni vengono eliminate dal server. Se la tabella non esiste l'app funziona lo stesso e riprova una volta all'ora: `/api/health` riporta `history: false` finché non è disponibile.
2. **Backup manuale** — il pulsante **Backup** esporta e reimporta alimenti, schemi, atleti, note e riferimenti salvati (senza credenziali).
3. **Backup automatico GitHub** — il workflow `.github/workflows/backup.yml` cifra lo snapshot con AES-256 prima di caricarlo come artefatto, conservato per 7 giorni. Aggiungi `SUPABASE_BACKUP_PASSPHRASE` ai repository secrets di GitHub (Settings → Secrets and variables → Actions); usa una passphrase casuale robusta e conservala separatamente. Senza questo secret il workflow interrompe il backup prima di scaricare dati in chiaro.
4. **Codice** — ogni rilascio ha un branch `release/<versione>` che punta al commit pubblicato, oltre alla voce in `CHANGELOG.md`.

Gli artefatti non cifrati creati prima di questa modifica restano nella cronologia di GitHub finché non vengono eliminati manualmente dalla pagina Actions.

La versione in esecuzione è visibile in `GET /api/login-info` (`version`) e nella scheda **Archivio e versione** del menu.

Se Supabase è configurato ma non utilizzabile (tabella assente, chiave rifiutata, host errato, servizio irraggiungibile) l'app **non** lavora su dati dimostrativi: la pagina di accesso sospende l'ingresso, spiega la causa e, quando manca la tabella, mostra il codice SQL da eseguire. Il server rivaluta l'archivio ogni 30 secondi e a ogni richiesta della pagina di accesso. `SUPABASE_URL` accetta sia l'indirizzo completo `https://xxxx.supabase.co` sia il solo riferimento del progetto.

Per Supabase:

1. Crea un progetto sul piano Free.
2. Esegui `supabase/schema.sql` nel SQL Editor (crea `fuel_state` e `fuel_state_history`).
3. Registra `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` nelle variabili del servizio, quindi pubblica di nuovo.
4. Conserva la service key esclusivamente sul server; lascia RLS attiva sulle tabelle.

Il piano gratuito Supabase può mettere in pausa i progetti inattivi e non include backup automatici.

Lo stato JSON include `schemaVersion`. `migrations.js` applica aggiornamenti additivi, conserva i campi sconosciuti e rifiuta una versione futura invece di sovrascriverla. Il JSON continua a stare nella colonna `data`, quindi la migrazione non richiede di ricreare le tabelle SQL.

## Deploy

Il repository è collegato a Render, che ricostruisce il servizio a ogni push su `main` usando il `Dockerfile`. La pipeline GitHub Actions verifica sintassi, test, assenza di segreti e assenza di file di dati tracciati: se uno di questi controlli fallisce, il commit non va pubblicato.

L'anteprima dell'app (`<slug>--preview.freemilk.app`) costruisce lo stesso `Dockerfile` su Cloud Run ed è privata: non riceve le variabili di Render, quindi senza `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` usa un archivio temporaneo che si azzera al riavvio. Le chiavi si registrano nelle impostazioni API del progetto FreeMilk e arrivano al server dalla pubblicazione successiva. Con lo stesso progetto Supabase del sito pubblicato, anteprima e sito condividono dati e credenziali.

Procedura di rilascio:

1. Modifiche su un branch, pull request e CI verde.
2. Merge su `main`: Render pubblica la nuova build.
3. Verifica la pagina di accesso e `GET /api/login-info`: deve riportare la `version` attesa e `canWrite: true`. `GET /api/health` richiede una sessione e in più riporta `history` e il numero di atleti.
4. Branch `release/<versione>` sullo stesso commit e voce nel `CHANGELOG.md`.

Ritorno indietro: su Render dashboard si può eseguire "Revert" alla build precedente in pochi secondi. I dati Supabase restano intatti.

## Sicurezza

Ogni risposta porta `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy` e `X-Robots-Tag: noindex`. Le richieste che modificano lo stato sono protette da CSRF: il server accetta solo richieste della pagina dell'app, riconosciute da `X-Forwarded-Host`/`Host`, dall'header `X-Requested-With` o da `Sec-Fetch-Site: same-origin` (necessario dietro i proxy di Render e dell'anteprima). I tentativi di accesso sono limitati e le sessioni scadono dopo 30 giorni anche sulle singole richieste. Il caricamento delle attività è limitato a 10 MB. I dettagli operativi sono in `SECURITY.md`.

## Ricerca alimenti e studi

- La ricerca alimentare usa **Open Food Facts (Italia)**, disponibile senza chiave. I risultati importati conservano identificativo e collegamento alla fonte.
- La ricerca bibliografica usa **PubMed/NCBI E-utilities** e mostra citazioni identificabili (PMID, rivista, anno, DOI quando disponibile). I riferimenti possono essere salvati nella libreria interna.
- **CREA AlimentiNUTrizione** resta la fonte italiana di riferimento da consultare; i dati non vengono copiati in blocco perché le condizioni di riproduzione richiedono chiara attribuzione.
- I risultati importati e gli alimenti manuali sono marcati come da verificare. I dati dimostrativi non sono certificati né attribuiti a CREA/BDA. Verificare sempre forma cruda/cotta, unità, parte edibile e fonte prima di comporre un piano.

## API endpoint

### Autenticazione
- `POST /api/login` — login coach/atleta
- `POST /api/logout` — logout
- `GET /api/login-info` — info login (versione, stato archivio)

### Stato e atleti
- `GET /api/state` — stato completo (richiede sessione)
- `POST /api/athlete` — crea/modifica atleta
- `POST /api/athlete/delete` — elimina atleta
- `POST /api/athlete/password` — modifica password atleta

### Alimentazione
- `GET /api/foods/search` — ricerca alimenti (Open Food Facts)
- `GET /api/barcode?code=...` — lookup barcode (Open Food Facts)
- `POST /api/food-log` — registra pasto
- `GET /api/food-log` — diario alimentare
- `POST /api/hydration` — registra idratazione

### Ricette
- `GET /api/recipes` — lista ricette
- `POST /api/recipes` — crea ricetta
- `PUT /api/recipes/:id` — modifica ricetta
- `DELETE /api/recipes/:id` — elimina ricetta

### Race fueling
- `POST /api/race-fuel` — calcolatore race fueling

### Analytics
- `GET /api/analytics` — dashboard analytics per atleta

### Obiettivo peso
- `GET /api/weight-goal` — obiettivo peso attuale
- `POST /api/weight-goal` — imposta obiettivo peso

### Periodizzazione carboidrati
- `GET /api/carb-periodization` — stato periodizzazione
- `POST /api/carb-periodization` — imposta periodizzazione
- `POST /api/carb-periodization/calculate` — calcola macros dinamici per carico

### Piano dinamico
- `GET /api/dynamic-plan` — piano giornaliero con macros dinamici

### Gamification
- `GET /api/achievements` — lista achievement
- `GET /api/streak` — streak attuale

### Integrazioni
- `GET /api/strava/auth-url` + `GET /api/strava/callback` — collegamento Strava (OAuth)
- `POST /api/strava/sync` — sincronizza le attività Strava nell'archivio condiviso (atleta)
- `GET /api/strava/activities` — attività recenti Strava, senza importarle
- `POST /api/strava/disconnect` — disconnetti Strava
- `POST /api/intervals/connect` / `POST /api/intervals/disconnect` — collega/disconnetti Intervals.icu
- `POST /api/intervals/sync` — sincronizza le attività Intervals.icu nell'archivio condiviso (atleta)
- `POST /api/activities/review` — decisione del coach su un'attività (`keep` o `adapt`)
- `POST /api/upload-activity` — upload file FIT/TCX/CSV (atleta)
- `POST /api/integrations/disconnect` — disconnetti provider
- Garmin Connect, Wahoo e TrainingPeaks non hanno connettore diretto: le rotte `connect` rispondono 501 e l'importazione avviene via file FIT/TCX/CSV

### Backup
- `POST /api/backup/export` — esporta stato
- `POST /api/backup/import` — importa stato

### Health
- `GET /api/health` — stato server (versione, storage, ready, richiede sessione); per l'amministratore include anche impostazioni, sessioni, memoria e dettagli archivio

### Amministrazione (solo ruolo admin)
- `GET /api/admin/overview` — stato completo dell'installazione
- `GET /api/admin/users` — amministratore, coach e atleti con accessi e sessioni
- `GET /api/admin/sessions` · `POST /api/admin/sessions/revoke` — sessioni attive e revoca
- `GET /api/admin/settings` · `POST /api/admin/settings` — impostazioni operative
- `GET /api/admin/backups` · `POST /api/admin/backups/create` · `GET /api/admin/backups/get?id=` · `POST /api/admin/restore` — copie e ripristino
- `GET /api/admin/audit` — registro delle operazioni
- `GET /api/admin/integrity` — controllo coerenza dati
- `POST /api/admin/cleanup` — pulizia sessioni e notifiche
- `POST /api/admin/coach-password` · `POST /api/admin/admin-password` · `POST /api/admin/athlete-password`
- `GET /api/admin/export` — archivio completo in JSON (senza credenziali salvo `?credentials=1`)
- `POST /api/reset` — ripristino dati dimostrativi (richiede `confirm: "RESET"`)

## Test

```bash
npm test
```

Dataset alimentare, migrazioni dello schema (v1→v7), parser di attività (TCX, CSV, FIT), unione delle attività, permessi e impostazioni, regressioni di sicurezza.

## Ruoli e funzionalità

- **Amministratore**: pannello completo descritto sopra; può anche usare tutte le viste del coach.
- **Coach**: dashboard e analytics, schede atleta, assegnazione settimanale di schemi condivisi, ricette con macros automatici, fueling di gara, grammature adattate al fabbisogno individuale, attività sincronizzate con decisione "mantieni" o "adatta" il piano (senza modifiche automatiche ai pasti), gruppi con notifiche, gestione alimenti (anche via barcode), spesa aggregata, inbox di messaggi/check-in, ricerca e libreria degli studi, esportazione backup, accessi atleta.
- **Atleta**: piano personale e macros dinamici per carico, pasti e alternative, diario alimentare e idratazione, check-in strutturati (peso, energia, sonno, aderenza, note) con traguardi e progressi, messaggi con il coach, sport dichiarato, collegamenti Strava/Intervals.icu con sincronizzazione delle attività, import di file FIT/TCX/CSV e decisioni del coach visibili sulle proprie attività.
- L'inbox e la scheda progressi mostrano i dati dei check-in senza sostituire la valutazione professionale.
- Le password atleta sono generate dal server e possono essere modificate dall'atleta o rigenerate dal coach dalla scheda atleta.

Su telefono la barra laterale è sostituita dalla navigazione in basso e dal menu **Altro**, che contiene archivio e versione, tema, backup, password ed esci.

## Limiti e responsabilità

Questo progetto è un gestionale, non un dispositivo medico né un sistema di diagnosi o prescrizione automatica. Le stime e i valori demo devono essere verificati dal professionista. Il trattamento di dati relativi alla salute richiede una valutazione privacy e basi giuridiche adeguate (inclusi informativa, consenso quando richiesto, accessi e conservazione); questo repository da solo non costituisce una certificazione GDPR.