# Privacy — nota tecnica

Questo documento descrive **come l'applicazione tratta i dati**, non sostituisce
l'informativa che il titolare del trattamento deve fornire agli atleti.

## Dati trattati

| Categoria | Esempi | Dove vive |
|---|---|---|
| Identificativi | nome, nome utente, password di accesso | tabella `fuel_state` (Supabase) o `data/state.json` |
| Dati fisici | peso, altezza, anno di nascita, massa grassa | stesso archivio |
| Dati di benessere | ore di sonno, energia percepita, aderenza al piano | stesso archivio |
| Note e messaggi | testo libero scritto da atleta o coach | stesso archivio |
| Attività sportive | dati importati da Strava, Intervals.icu, Garmin Connect, Wahoo, TrainingPeaks o file FIT/TCX/CSV | stesso archivio |
| Diario alimentare | pasti registrati, kcal/macros, confronto piano vs consumato | stesso archivio |
| Idratazione | ml assunti al giorno con barra progresso | stesso archivio |
| Obiettivo peso | target, deficit calorico, ritmo settimanale, progress bar | stesso archivio |
| Periodizzazione carboidrati | metodo (conservativo/moderato/aggressivo), macros dinamici | stesso archivio |
| Gamification | achievement ottenuti, streak consecutivi | stesso archivio |
| Backup | esportazione JSON manuale + backup automatico GitHub Actions | file scaricato dal coach + branch GitHub |

Alcune categorie rientrano nei **dati particolari** dell'art. 9 GDPR: il
trattamento richiede base giuridica adeguata e consenso esplicito quando previsto.

## Dove non finiscono i dati

- I dati degli atleti non vengono inviati a servizi terzi dall'app, salvo:
  Strava, Intervals.icu, Garmin Connect, Wahoo e TrainingPeaks (solo se l'atleta
  collega l'account), PubMed e Open Food Facts (solo testo della ricerca, nessun
  dato personale), Resend (solo se il coach invia una email).
- Il token di ogni integrazione è conservato nello stato dell'atleta ma **non
  viene mai inviato al client**: viene filtrato da tutte le risposte del server.
- Il dataset dimostrativo in `data.js` è fittizio e non contiene persone reali.
- Le copie di sicurezza esportate dal pulsante Backup **non** contengono credenziali.
- Il service worker PWA non cache dati sensibili: le richieste API passano sempre
  per la rete (network-first).

## Conservazione e cancellazione

- Lo stato resta finché il titolare non lo elimina.
- Eliminare un atleta dall'app rimuove i suoi dati dallo stato condiviso; le
  copie di sicurezza già esportate restano dove sono state salvate.
- Gli snapshot di backup su Supabase (`fuel_state_history`) si conservano per 90
  giorni, poi vengono rimossi automaticamente dal server.
- I backup automatici GitHub Actions vengono conservati sul repository GitHub
  finché non rimossi manualmente.

## Diritti degli interessati

Accesso, rettifica, cancellazione, limitazione e portabilità si esercitano oggi
tramite il coach: esportazione dal pulsante Backup e cancellazione della scheda
atleta. Non esiste ancora un flusso automatico di autoservizio.

## Prima di usare dati reali

1. Nominare il titolare e il responsabile del trattamento.
2. Redigere informativa e raccogliere il consenso dove richiesto.
3. Definire tempi di conservazione e chi accede agli archivi.
4. Verificare la configurazione Supabase (RLS attiva, chiave service solo server)
   e l'accesso al servizio di hosting.
5. Conservare copie di sicurezza verificate: le migrazioni non sostituiscono i backup.
6. Verificare che le variabili d'ambiente (SUPABASE_URL, SUPABASE_SERVICE_KEY)
   siano impostate solo sul server di hosting (Render), mai nel repository.