# Fuel Coach

Piattaforma web per organizzare piani settimanali di nutrizione per il ciclismo, gestire gli atleti e consultare fonti nutrizionali e bibliografiche. Include due ruoli: coach/nutrizionista e atleta.

Versione corrente: **3.0.1** (vedi `CHANGELOG.md`).

## Struttura

- `index.html` — struttura e stile dell'interfaccia
- `app.js` — viste coach/atleta, diario alimentare, idratazione, ricette, analytics
- `server.js` — server Node, API, autenticazione, header di sicurezza e persistenza
- `integrations.js` — connettori per Open Food Facts (anche barcode), PubMed/NCBI, Strava, Intervals.icu, Garmin, Wahoo, TrainingPeaks e parser FIT/TCX/CSV
- `sw.js`, `manifest.json` — installazione come app e ripiego offline
- `migrations.js` — migrazioni additive e versionate dello stato (fino a v5)
- `data.js` — alimenti, schemi e atleti dimostrativi (dati fittizi)
- `supabase/schema.sql` — tabelle dell'archivio persistente e dello storico
- `Dockerfile` — immagine del server
- `SECURITY.md` — controlli prima di ogni commit e deploy
- `PRIVACY.md` — come l'applicazione tratta i dati

## Avvio e configurazione

Il server ascolta su `PORT` (predefinita 8080) e serve l'app su `/`. Non sono necessarie dipendenze Node esterne.

| Variabile | Uso | Predefinito |
|---|---|---|
| `PORT` | porta di ascolto | `8080` |
| `COACH_USER` | utente coach | `coach` |
| `COACH_PASSWORD` | password accettata finché non ne scegli una tua | `cosch2026` |
| `SUPABASE_URL` | URL del progetto Supabase | vuoto |
| `SUPABASE_SERVICE_KEY` | chiave segreta Supabase, solo server | vuoto |
| `DATA_DIR` | archivio JSON quando Supabase non è configurato | `./data` |
| `TZ` | fuso orario delle date dei check-in | fuso del server |
| `RESEND_API_KEY`, `EMAIL_FROM` | invio email facoltativo | vuoto |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | collegamento Strava facoltativo | vuoto |

Le chiavi vanno registrate nelle impostazioni del servizio (FreeMilk o Render), **mai** nel repository: `.env` è escluso da `.gitignore` e `.env.example` elenca solo i nomi delle variabili. La ricerca PubMed e Open Food Facts non richiedono chiavi.

La prima volta si entra come utente `coach` con la password iniziale indicata qui sopra (è accettato anche `coach2026`; se è impostata `COACH_PASSWORD` vale anche quella). La password salvata nell'archivio è quella che conta: si cambia dal pulsante **Password**, e da quel momento vale solo quella scelta. La pagina di accesso non mostra più la password iniziale: la conosce solo chi legge questa documentazione.

Se la password viene dimenticata: esporta un **Backup**, elimina lo stato dell'archivio (la riga `fuel_state` su Supabase, oppure `DATA_DIR/state.json`), ricarica la pagina per ricreare i dati di esempio e riapplica il backup dal pulsante **Backup**. I dati tornano e la password ridiventa quella iniziale, perché le copie di sicurezza non contengono le credenziali.

## Persistenza, backup e ritorno indietro

Con `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` configurate, lo stato condiviso è salvato nella tabella `fuel_state`. Senza Supabase viene usato `DATA_DIR/state.json`; in un container cloud quel file può essere temporaneo e andare perso a un riavvio.

Le copie di sicurezza vivono su tre livelli:

1. **Storico su Supabase** — `fuel_state_history` riceve una copia dello stato una volta all'ora; le copie più vecchie di 14 giorni vengono eliminate dal server. Se la tabella non esiste l'app funziona lo stesso e riprova una volta all'ora: `/api/health` riporta `history: false` finché non è disponibile.
2. **Backup manuale** — il pulsante **Backup** esporta e reimporta alimenti, schemi, atleti, note e riferimenti salvati (senza credenziali).
3. **Codice** — ogni rilascio ha un branch `release/<versione>` che punta al commit pubblicato, oltre alla voce in `CHANGELOG.md`.

La versione in esecuzione è visibile in `GET /api/health` (`version`) e nella scheda **Archivio e versione** del menu.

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

Procedura di rilascio:

1. Modifiche su un branch, pull request e CI verde.
2. Merge su `main`: Render pubblica la nuova build.
3. Verifica la pagina di accesso e `GET /api/login-info`: deve riportare la `version` attesa e `canWrite: true`. `GET /api/health` richiede una sessione e in più riporta `history` e il numero di atleti.
4. Branch `release/<versione>` sullo stesso commit e voce nel `CHANGELOG.md`.

## Sicurezza

Ogni risposta porta `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy` e `X-Robots-Tag: noindex`. Le modifiche richiedono lo stesso origin, i tentativi di accesso sono limitati e le sessioni scadono dopo 30 giorni anche sulle singole richieste. Il caricamento delle attività è limitato a 10 MB. I dettagli operativi sono in `SECURITY.md`.

## Ricerca alimenti e studi

- La ricerca alimentare usa **Open Food Facts (Italia)**, disponibile senza chiave. I risultati importati conservano identificativo e collegamento alla fonte.
- La ricerca bibliografica usa **PubMed/NCBI E-utilities** e mostra citazioni identificabili (PMID, rivista, anno, DOI quando disponibile). I riferimenti possono essere salvati nella libreria interna.
- **CREA AlimentiNUTrizione** resta la fonte italiana di riferimento da consultare; i dati non vengono copiati in blocco perché le condizioni di riproduzione richiedono chiara attribuzione.
- I risultati importati e gli alimenti manuali sono marcati come da verificare. I dati dimostrativi non sono certificati né attribuiti a CREA/BDA. Verificare sempre forma cruda/cotta, unità, parte edibile e fonte prima di comporre un piano.

## Ruoli e funzionalità

- **Coach**: dashboard e analytics, schede atleta, assegnazione settimanale di schemi condivisi, ricette con macros automatici, fueling di gara, grammature adattate al fabbisogno individuale, gruppi con notifiche, gestione alimenti (anche via barcode), spesa aggregata, inbox di messaggi/check-in, ricerca e libreria degli studi, backup, accessi atleta.
- **Atleta**: piano personale e macros dinamici per carico, pasti e alternative, diario alimentare e idratazione, check-in strutturati (peso, energia, sonno, aderenza, note) con traguardi e progressi, messaggi con il coach, collegamenti Strava/Intervals.icu/Garmin/Wahoo/TrainingPeaks e caricamento attività.
- L'inbox e la scheda progressi mostrano i dati dei check-in senza sostituire la valutazione professionale.
- Le password atleta sono generate dal server e possono essere rigenerate dalla scheda atleta.

Su telefono la barra laterale è sostituita dalla navigazione in basso e dal menu **Altro**, che contiene archivio e versione, tema, backup, password ed esci.

## Limiti e responsabilità

Questo progetto è un gestionale, non un dispositivo medico né un sistema di diagnosi o prescrizione automatica. Le stime e i valori demo devono essere verificati dal professionista. Il trattamento di dati relativi alla salute richiede una valutazione privacy e basi giuridiche adeguate (inclusi informativa, consenso quando richiesto, accessi e conservazione); questo repository da solo non costituisce una certificazione GDPR.
