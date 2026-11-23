# Fuel Coach

Piattaforma web per organizzare piani settimanali di nutrizione per il ciclismo, gestire gli atleti e consultare fonti nutrizionali e bibliografiche. Include due ruoli: coach/nutrizionista e atleta.

## Struttura

- `index.html` — struttura e stile dell'interfaccia
- `app.js` — viste coach/atleta, interazioni e calcoli
- `server.js` — server Node, API, autenticazione e persistenza
- `integrations.js` — connettori isolati per USDA FoodData Central e PubMed/NCBI
- `migrations.js` — migrazioni additive e versionate dello stato
- `data.js` — alimenti, schemi e atleti dimostrativi
- `supabase/schema.sql` — tabella per l'archivio persistente
- `Dockerfile` — immagine del server

## Avvio e configurazione

Il server ascolta su `PORT` (predefinita 8080) e serve l'app su `/`. Non sono necessarie dipendenze Node esterne.

| Variabile | Uso | Predefinito |
|---|---|---|
| `COACH_USER` | utente coach | `coach` |
| `COACH_PASSWORD` | password accettata finché non ne scegli una tua | `cosch2026` |
| `SUPABASE_URL` | URL del progetto Supabase | vuoto |
| `SUPABASE_SERVICE_KEY` | chiave segreta Supabase, solo server | vuoto |
| `USDA_API_KEY` | ricerca FoodData Central, solo server | vuoto |
| `DATA_DIR` | archivio JSON quando Supabase non è configurato | `./data` |

Le chiavi vanno configurate nelle impostazioni API del progetto FreeMilk, mai incollate nel sito o salvate nei file. La ricerca PubMed non richiede una chiave. Senza `USDA_API_KEY` resta attiva la libreria locale, mentre la ricerca USDA mostra un messaggio di configurazione.

La prima volta si entra come utente `coach` con la password **cosch2026** (è accettato anche `coach2026`; se è impostata `COACH_PASSWORD` vale anche quella). La password salvata nell'archivio è quella che conta: si cambia dal pulsante **Password** nella barra laterale, una volta collegati come coach, e da quel momento vale solo quella scelta. `COACH_PASSWORD` serve quindi al primo accesso, non sostituisce una password già personalizzata.

Se la password viene dimenticata: esporta un **Backup**, elimina lo stato dell'archivio (la riga `fuel_state` su Supabase, oppure `DATA_DIR/state.json`), ricarica la pagina per ricreare i dati di esempio e riapplica il backup dal pulsante **Backup**. I dati tornano e la password ridiventa quella iniziale, perché le copie di sicurezza non contengono le credenziali.

## Persistenza e aggiornamenti del database

Con `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` configurate, lo stato condiviso è salvato nella tabella `fuel_state`. Senza Supabase viene usato `DATA_DIR/state.json`; in un container cloud questo file può essere temporaneo e andare perso a un riavvio. Esporta backup regolari finché non è configurato un archivio persistente.

Se Supabase è configurato ma non utilizzabile (tabella `fuel_state` assente, chiave rifiutata, host errato o servizio irraggiungibile) l'app **non** lavora su dati dimostrativi: la pagina di accesso sospende l'ingresso, spiega la causa e, quando manca la tabella, mostra il codice SQL da eseguire con un pulsante per copiarlo. Il server rivaluta l'archivio ogni 30 secondi e a ogni richiesta della pagina di accesso, quindi l'accesso torna disponibile poco dopo aver creato la tabella. `SUPABASE_URL` accetta sia l'indirizzo completo `https://xxxx.supabase.co` sia il solo riferimento del progetto.

Lo stato JSON include `schemaVersion`. `migrations.js` applica aggiornamenti additivi, conserva i campi sconosciuti e rifiuta una versione futura invece di sovrascriverla. Il JSON continua a stare nella colonna `data`, quindi la migrazione dello schema applicativo non richiede di ricreare la tabella SQL. Il pulsante **Backup** esporta e reimporta alimenti, schemi, atleti e riferimenti bibliografici salvati. Le migrazioni non sostituiscono backup verificati.

Per Supabase:

1. Crea un progetto sul piano Free.
2. Esegui `supabase/schema.sql` nel SQL Editor.
3. Registra `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` nelle chiavi del progetto FreeMilk, quindi pubblica di nuovo.
4. Conserva la service key esclusivamente sul server; abilita RLS sulla tabella come nello schema.

Il piano gratuito Supabase può mettere in pausa i progetti inattivi e non include backup automatici.

## Ricerca alimenti e studi

- La ricerca estesa consulta **USDA FoodData Central** (Foundation Foods, SR Legacy e FNDDS). La chiave API gratuita si ottiene su <https://api.data.gov/signup/>. Le richieste passano dal server; i risultati importati conservano identificativo, dataset e collegamento alla fonte.
- La ricerca bibliografica usa **PubMed/NCBI E-utilities** e mostra citazioni identificabili (PMID, rivista, anno, DOI quando disponibile). I riferimenti possono essere salvati nella libreria interna.
- **CREA AlimentiNUTrizione** è collegato come fonte italiana da consultare; non viene copiato in blocco perché le relative condizioni di riproduzione richiedono chiara attribuzione e non è stata individuata un'API pubblica per download massivo.
- I risultati importati e gli alimenti manuali sono marcati come da verificare. I dati dimostrativi non sono certificati né attribuiti a CREA/BDA. Verificare sempre forma cruda/cotta, unità, parte edibile e fonte prima di comporre un piano.

## Ruoli e funzionalità

- **Coach**: dashboard e schede atleta, assegnazione settimanale di schemi condivisi, grammature adattate al fabbisogno individuale, gestione alimenti, spesa aggregata, inbox di messaggi/check-in, ricerca e libreria degli studi, backup e accessi atleta.
- **Atleta**: piano personale, pasti e alternative, check-in strutturati (peso facoltativo, energia, sonno, aderenza e note) e messaggi con il coach.
- **Coach**: l’inbox e la scheda progressi mostrano i dati dei check-in senza sostituire la valutazione professionale.
- Le password atleta sono generate dal server e possono essere rigenerate dalla scheda atleta.

## Limiti e responsabilità

Questo progetto è un gestionale, non un dispositivo medico né un sistema di diagnosi o prescrizione automatica. Le stime e i valori demo devono essere verificati dal professionista. Il trattamento di dati relativi alla salute richiede una valutazione privacy e basi giuridiche adeguate (inclusi informativa, consenso quando richiesto, accessi e conservazione); questo repository da solo non costituisce una certificazione GDPR.
