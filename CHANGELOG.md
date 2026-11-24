# Changelog

Tutte le versioni pubblicate hanno un branch `release/<versione>` che punta al
commit rilasciato, così è possibile tornare indietro senza cercare un hash.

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
