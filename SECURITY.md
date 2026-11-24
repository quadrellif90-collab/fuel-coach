# Sicurezza

Fuel Coach tratta dati relativi alla salute (peso, composizione corporea, sonno,
energia, aderenza al piano). Vanno protetti come dati particolari.

## Ruoli e permessi

Tre ruoli, definiti in `access.js` e verificati dal server su ogni richiesta:

- `admin` — titolare dell'installazione: utenti, sessioni, backup, ripristino,
  impostazioni, manutenzione, registro. Unico ruolo che può ripristinare i dati
  dimostrativi e leggere il registro delle operazioni.
- `coach` — gestisce piani, atleti, gruppi, messaggi, alimenti, ricerche e
  l'esportazione manuale. Non può accedere a `/api/admin/*` né cambiare la
  password dell'amministratore.
- `atleta` — solo i propri dati: settimana, check-in, diario, idratazione,
  messaggi e integrazioni personali.

La verifica avviene sempre lato server. Il client riceve i permessi solo per
nascondere ciò che non compete: non è una difesa.

## Password dell'amministratore

- `ADMIN_PASSWORD` è la fonte preferita; se impostata, comanda su tutto e la
  password si cambia solo da Render.
- Se la variabile è vuota, il server genera una password casuale al primo avvio
  e la scrive **una sola volta** nel log: va letta, cambiata e il log trattato
  come materiale sensibile.
- In alternativa, entro 72 ore dal primo avvio, la pagina di accesso permette di
  impostarla richiedendo la password del coach. La finestra si chiude da sola
  quando la password viene scelta o quando `ADMIN_PASSWORD` è presente: oltre
  quel termine l'unico percorso è la variabile d'ambiente.
- La password non è mai restituita da un'API, non compare in `/api/health` né
  nel registro, ed è salvata come hash scrypt con salt casuale.

## Come segnalare un problema

Scrivi al titolare del progetto, senza aprire una issue pubblica con dettagli
sensibili. Indica: cosa hai osservato, come riprodurlo, quale dato era esposto.

## Regole per i segreti

- Le chiavi non vanno mai nei file del repository, né nei messaggi, né nel sito.
- `SUPABASE_SERVICE_KEY` esiste solo come variabile d'ambiente del server.
- `RESEND_API_KEY`, `STRAVA_CLIENT_SECRET`, `STRAVA_CLIENT_ID`,
  `STRAVA_REDIRECT_URI` e le altre chiavi seguono la stessa regola.
- I token delle integrazioni (Garmin Connect, Wahoo, TrainingPeaks) sono
  conservati nello stato dell'atleta e filtrati da ogni risposta al client.
- `.env` è escluso da `.gitignore`; `.env.example` contiene solo nomi di variabili.
- Se una chiave viene esposta, va ruotata subito dal provider: rimuoverla dal
  commit non basta, resta nella storia di git.

## Controlli prima di ogni commit e deploy

1. `git diff` letto per intero: nessun file di dati (`data/`, `state.json`), nessun `.env`.
2. Scansione dei segreti (la CI la esegue a ogni push, vedi `.github/workflows/ci.yml`).
3. Nessun dato personale reale nei dataset dimostrativi.
4. Endpoint modificati rivisti per ruolo, validazione dell'input ed escaping dell'output.
5. `SUPABASE_SERVICE_KEY` usata solo lato server; RLS attiva sulle tabelle.
6. CI verde su tutte le versioni di Node previste.
7. Nessuna rotta `/api/admin/*` raggiungibile senza ruolo `admin`: il controllo è
   in testa al blocco, prima di ogni singolo endpoint.
8. Il registro delle operazioni non contiene password, token o dati sanitari.

## Registro delle operazioni

Le ultime 500 azioni (accessi, password, ripristini, impostazioni, pulizie) sono
conservate nell'archivio con esito, ruolo, indirizzo IP e bersaglio. Le voci sono
visibili solo all'amministratore. Il registro non contiene password né contenuti
di messaggi: solo l'azione e il suo oggetto.
7. Sanitizzazione token attiva: nessuna credenziale integra le risposte JSON al client.
8. Rate limiting login attivo (max 8 tentativi per 10 minuti per indirizzo IP).
9. PWA: service worker non cache dati sensibili (network-first per le API).

## Punto di ritorno

Prima di ogni rilascio: commit su `main`, branch `release/<versione>` puntato allo
stesso commit e pushato, voce in `CHANGELOG.md`. Le versioni precedenti restano
recuperabili da quel branch.

## Cosa questo repository non garantisce

Non è una certificazione GDPR né una valutazione d'impatto. Titolare del
trattamento, basi giuridiche, informativa e consenso restano a carico di chi
gestisce i dati degli atleti.