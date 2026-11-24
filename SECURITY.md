# Sicurezza

Fuel Coach tratta dati relativi alla salute (peso, composizione corporea, sonno,
energia, aderenza al piano). Vanno protetti come dati particolari.

## Come segnalare un problema

Scrivi al titolare del progetto, senza aprire una issue pubblica con dettagli
sensibili. Indica: cosa hai osservato, come riprodurlo, quale dato era esposto.

## Regole per i segreti

- Le chiavi non vanno mai nei file del repository, né nei messaggi, né nel sito.
- `SUPABASE_SERVICE_KEY` esiste solo come variabile d'ambiente del server.
- `RESEND_API_KEY`, `STRAVA_CLIENT_SECRET` e le altre chiavi seguono la stessa regola.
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

## Punto di ritorno

Prima di ogni rilascio: commit su `main`, branch `release/<versione>` puntato allo
stesso commit e pushato, voce in `CHANGELOG.md`. Le versioni precedenti restano
recuperabili da quel branch.

## Cosa questo repository non garantisce

Non è una certificazione GDPR né una valutazione d'impatto. Titolare del
trattamento, basi giuridiche, informativa e consenso restano a carico di chi
gestisce i dati degli atleti.
