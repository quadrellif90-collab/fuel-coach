# Privacy — nota tecnica

Questo documento descrive **come l'applicazione tratta i dati**, non sostituisce
l'informativa che il titolare del trattamento deve fornire agli atleti.

## Dati trattati

| Categoria | Esempi | Dove vive |
|---|---|---|
| Identificativi | nome, nome utente, hash della password | tabella `fuel_state` (Supabase) o `data/state.json` |
| Dati fisici | peso, altezza, anno di nascita, massa grassa | stesso archivio |
| Dati di benessere | ore di sonno, energia percepita, aderenza al piano, FC a riposo, HRV, dolori muscolari | stesso archivio |
| Valutazioni fisiologiche | bioimpedenziometria (massa magra e grassa, acqua, ECW/TBW, angolo di fase, metabolismo basale) e test di endurance (lattato, VO2max, soglie, FTP) | stesso archivio |
| Note e messaggi | testo libero scritto da atleta o coach, anche arrivato da Telegram o WhatsApp | stesso archivio |
| Attività sportive | dati importati da Strava, Intervals.icu o file FIT/TCX/CSV; decisione del coach sul piano (mantieni/adatta) | stesso archivio |
| Attrezzatura e manutenzione | bici, scarpe e parti (nome, tipo, unità, intervallo, scadenza, note), registro degli interventi e associazioni alle attività | stesso archivio |
| Diario del ciclo | mestruazioni, sintomi e temperatura basale per data, con fase e previsione indicative | stesso archivio (campi sigillati) |
| Diario alimentare | pasti registrati, kcal/macros, confronto piano vs consumato, voci importate da CSV o dal token personale | stesso archivio |
| Idratazione | ml assunti al giorno con barra progresso | stesso archivio |
| Obiettivo peso | target, deficit calorico, ritmo settimanale, progress bar | stesso archivio |
| Periodizzazione carboidrati | metodo (conservativo/moderato/aggressivo), macros dinamici | stesso archivio |
| Ricette | ricette personali dell'atleta e ricette assegnate dal coach | stesso archivio |
| Contatti dei canali | email, numero WhatsApp, identificativo della chat Telegram e preferenze di notifica | stesso archivio |
| Gamification | achievement ottenuti, streak consecutivi | stesso archivio |
| Backup | esportazione JSON manuale, storico nel database e copia giornaliera nello Storage | file scaricato, tabella `fuel_state_history`, bucket privato `fuel-backups` |
| Registro operazioni | chi ha fatto cosa e quando (accessi, password, ripristini, impostazioni) | stesso archivio, visibile solo all'amministratore |
| Richieste di assistenza | categoria, descrizione libera, stato aperta/chiusa, autore e, solo con consenso, dati tecnici (versione app, browser, schermo e sezione) | stesso archivio (`state.support`), visibile a chi invia e allo staff autorizzato; nessun dato di salute viene aggiunto d'ufficio |

Alcune categorie rientrano nei **dati particolari** dell'art. 9 GDPR: il
trattamento richiede base giuridica adeguata e consenso esplicito quando previsto.

## Dove non finiscono i dati

- I dati degli atleti non vengono inviati a servizi terzi dall'app, salvo:
  Strava, WHOOP, Intervals.icu e Open Health Sync (solo se l'atleta collega l'account o l'istanza), PubMed, Open Food
  Facts e USDA (solo il testo della ricerca alimentare o bibliografica, nessun
  dato personale), TheMealDB (solo la parola cercata), Resend, Telegram e
  WhatsApp (solo se il canale è configurato e l'utente lo attiva). Quando si
  importa una ricetta da un link, il server legge la pagina e l'immagine
  pubbliche all'indirizzo scelto dall'utente (nessun dato personale inviato).
  Garmin
  Connect si collega con la **chiave personale dell'atleta** (solo i suoi dati;
  comprende attività, Body Battery, stress, saturazione, idratazione e, se
  tracciati, i dati del ciclo mestruale);
  Wahoo e TrainingPeaks non hanno connettore diretto: le attività si importano
  come file FIT/TCX/CSV o arrivano tramite Intervals.icu.
- Le **sedute pianificate** partono solo se l'atleta lo chiede, con la sua chiave
  personale di Intervals.icu o con il collegamento del provider scelto (Garmin,
  COROS o Suunto): al servizio vanno titolo, data, durata, carico e i passi
  della seduta (nessun dato di salute, nessun diario, nessun messaggio).
  L'esito e l'ultima sincronizzazione restano sulla seduta, che non cambia.
  Da Intervals.icu arrivano a Garmin Connect solo se l'atleta lo collega lì e
  spunta *Upload planned workouts*; l'app non ha un account Garmin suo.
- Il **link di invito** non contiene dati: porta solo il nome dell'atleta, il nome
  utente e la scadenza, e chi lo crea è lo staff dell'installazione.
- Il token di ogni integrazione è conservato nello stato dell'atleta ma **non
  viene mai inviato al client**: viene filtrato da tutte le risposte del server.
  La chiave personale Garmin è sigillata con AES-256-GCM. I token dei provider
  senza connettore (Wahoo, TrainingPeaks) vengono rimossi dall'archivio dalla
  migrazione allo schema v7.
- Il **token personale per le automazioni** viene mostrato una sola volta e
  conservato solo come impronta SHA-256: chi legge l'archivio non può ricavarne
  il valore.
- Il **token dell'accesso per assistenti esterni** (MCP) segue la stessa regola:
  si mostra una sola volta, in archivio resta l'impronta SHA-256, e ogni accesso
  porta solo gli scope scelti. Le richieste di scrittura in attesa non leggono né
  modificano altri atleti; la cancellazione dell'account toglie accessi e
  richieste, e la revoca dell'accesso chiude quelle ancora in attesa.
- L’**accesso OAuth 2.1 dell’MCP** segue le stesse regole: dei client registrati
  si conservano nome, indirizzi di ritorno e, per i client riservati, solo
  l’impronta del segreto; le richieste di autorizzazione in attesa valgono dieci
  minuti ed è legata all’atleta che le ha aperte, i codici di autorizzazione
  valgono cinque minuti, sono monouso e in archivio resta solo l’impronta; anche
  del token resta solo l’impronta SHA-256 e il valore pieno compare soltanto
  nella risposta del token, mai nel registro. Revoca, scadenza e cancellazione
  dell’account tolgono richieste, codici e accessi.
- Lo scope **`recovery:read`** dell’MCP legge sonno, HRV, frequenza a riposo,
  prontezza e dati del ciclo dell’atleta (diario, fase e previsione indicative)
  solo se l’atleta ha concesso il consenso ai dati di salute nella versione
  corrente: senza consenso risponde con un errore chiaro senza mostrare dati, e
  la revoca del consenso ferma la lettura. Restano fuori gli altri atleti, le
  note, gli esami del sangue e le visite; l’accesso legge e non scrive.
- L’**idempotenza delle scritture esterne** conserva per 24 ore, nell’archivio,
  la chiave scelta dal client, l’impronta del contenuto e la risposta già data
  (per ingest e strumenti MCP di scrittura), così un ritentativo non duplica la
  scrittura. I record sono nascosti allo stato letto dal browser e vengono
  rimossi con la cancellazione dell’atleta.
- Il codice monouso per collegare Telegram scade dopo 15 minuti e viene
  cancellato appena usato.
- Il **link di invito** per scegliere la password vale 72 ore, si usa una sola
  volta e nell'archivio ne resta solo l'impronta SHA-256: un backup non permette
  di ricostruirlo.
- Il dataset dimostrativo in `data.js` è fittizio e non contiene persone reali.
- Le copie di sicurezza esportate dal pulsante Backup **non** contengono credenziali.
- Il service worker PWA non cache dati sensibili: le richieste API passano sempre
  per la rete. Per l'atleta l'app conserva però in locale un'ultima copia cifrata
  dello stato (piano, diario, check-in e gara) e una coda cifrata delle voci non
  ancora inviate; la chiave AES-GCM sta in IndexedDB come chiave non estraibile,
  con ripiego locale dove IndexedDB non è disponibile. Le copie private delle
  versioni precedenti vengono eliminate all’avvio e al logout; le preferenze del
  tema restano.

## Conservazione e cancellazione

- Lo stato resta finché il titolare non lo elimina.
- Eliminare un atleta dall'app rimuove i suoi dati dallo stato condiviso; le
  copie di sicurezza già esportate restano dove sono state salvate.
- Le richieste di assistenza inviate da un atleta vengono rimosse con lui
  (`privacy.js`, `cleanupRemovedAthletes`, `/api/me/erasure`) e il registro
  `support.*` non conserva il testo della richiesta. Il testo libero scritto
  dal mittente può contenere dati di salute scelti da lui: i dati tecnici
  allegati sono facoltativi e non includono peso, sonno o HRV.
- I contatti di assistenza configurati dall'amministratore (email, telefono,
  link, orari, nota) stanno in `state.support.contacts` e non sono segreti.
- Gli snapshot di backup su Supabase (`fuel_state_history`) si conservano per il
  periodo configurato (14 giorni in partenza, con un tetto di 200 copie), poi
  vengono rimossi automaticamente dal server.
- La copia giornaliera vive nello Storage dello stesso progetto (`fuel-backups`),
  compressa e senza le sessioni, e viene eliminata dopo 30 giorni dal server
  stesso. Non viene mai scritta nel repository né in un servizio di terze parti.
- Il registro delle operazioni conserva le ultime 500 azioni: ruolo, azione,
  bersaglio, indirizzo IP e ora. Non contiene password, token né il contenuto di
  messaggi o note.
- Il registro delle consegne notifiche (`state.deliveryLog`) conserva le ultime
  300 consegne su email, Telegram, WhatsApp e Web Push con data, canale, esito,
  motivo dell'errore e destinatario in forma breve (email mascherata, ultime
  quattro cifre di numero o chat, identificativo breve del push): nessun testo
  del messaggio e nessun dato di salute. Lo vede solo lo staff.

## Diritti degli interessati

Accesso, rettifica, cancellazione, limitazione e portabilità si esercitano oggi
tramite il coach o l'amministratore dell'installazione: esportazione dal pannello
Amministrazione o dal pulsante Backup e cancellazione della scheda atleta. Non
esiste ancora un flusso automatico di autoservizio.

## Prima di usare dati reali

1. Nominare il titolare e il responsabile del trattamento.
2. Redigere informativa e raccogliere il consenso dove richiesto.
3. Definire tempi di conservazione e chi accede agli archivi.
4. Verificare la configurazione Supabase (RLS attiva, chiave service solo server)
   e l'accesso al servizio di hosting.
5. Conservare copie di sicurezza verificate: le migrazioni non sostituiscono i backup.
6. Verificare che le variabili d'ambiente (SUPABASE_URL, SUPABASE_SERVICE_KEY)
   siano impostate solo sul server di hosting (Render), mai nel repository.

---

## Dati sanitari e comunicazioni (4.0.0)

### Nuove categorie di dati

| Dato | Base | Dove sta | Per quanto |
|---|---|---|---|
| Misure biometriche (peso, FC, pressione, HRV, saturazione, temperatura) e check-in | consenso dell'atleta, finalità di coaching | archivio dell'atleta, campi sigillati | fino alla cancellazione o alla potatura del tetto (3000 misure) |
| Esami del sangue (valori e referto PDF) | consenso, finalità sanitaria | archivio + bucket privato, campi sigillati | referto finché l'atleta non lo elimina |
| Visite mediche e allegati | consenso | archivio + bucket privato, campi sigillati | come sopra |
| Foto dei progressi (immagine, data e nota) | consenso, finalità di coaching | archivio + bucket privato, campi sigillati | finché l’atleta non le elimina con il profilo |
| Misure corporee personalizzate (circonferenze, data e unità) | consenso, finalità di coaching | archivio dell’atleta, campi sigillati | fino alla cancellazione o alla potatura del tetto (2000 misure) |
| Diario del ciclo (data, mestruazioni, sintomi e temperatura basale) | consenso, finalità di coaching | archivio dell’atleta, campi sigillati | fino alla cancellazione o alla potatura del tetto (730 voci) |
| Valutazioni BIA e test di endurance | consenso, finalità di coaching | archivio dell’atleta, campi sigillati | fino alla cancellazione o alla potatura del tetto (200 valutazioni) |
| Ciclo mestruale importato da Garmin | consenso ai dati di salute, finalità di coaching | archivio dell’atleta, sigillato come blocco unico | fino alla cancellazione o alla nuova sincronizzazione |
| Infortuni | consenso | archivio, campi sigillati | come sopra |
| Messaggi e comunicazioni programmate | esecuzione del rapporto di coaching | archivio | ultime 2000 righe di coda e 2000 di registro |
| Preferenze di notifica e fasce di silenzio | consenso | archivio | fino a modifica |
| Token OAuth e chiavi personali | consenso esplicito registrato | archivio **cifrato**, chiave fuori dal database | fino alla revoca |

### Consensi

Prima di ogni collegamento l'atleta vede quali dati saranno condivisi e la
versione dell'informativa; il consenso viene registrato con data e versione
(`consents`). La revoca cancella token e consenso e interrompe la
sincronizzazione.

### Servizi esterni aggiunti

| Servizio | Dati inviati | Dati ricevuti |
|---|---|---|
| Strava / Garmin (chiave personale) / Polar / COROS / Suunto / WHOOP / Open Health Sync | solo la richiesta di autorizzazione (per Open Health Sync: lettura dei dati dell’utente dell’istanza indicata); per l’invio diretto della seduta: titolo, data, durata, carico e passi della seduta | attività e, dove previsto, Body Battery, stress, saturazione, idratazione, ciclo mestruale, HRV, FC a riposo, sonno, recupero, strain, peso, composizione corporea e glicemia |
| Edamam / Nutritionix / FatSecret | il testo cercato | valori nutrizionali |
| Fornitore AI scelto dalla persona (chiave personale o account collegato) | la richiesta scritta e, per la stima di un pasto o la ricetta da foto, la foto scelta o la descrizione dettata; la chiave resta nell'intestazione e non entra nel corpo inviato | proposta di piano, voci stimate (alimento, grammi, macro, confidenza) o bozza di ricetta da verificare |
| Open-Meteo (meteo dell’attività) | solo coordinate arrotondate a due decimali e data/ora di inizio dell’attività, quando l’attività ha una traccia GPS; nessun dato di salute, nome o identificativo | temperatura, condizioni, vento e direzione |
| Monitoraggio esterno (workflow GitHub Actions, webhook o Telegram configurati dal titolare) | solo richieste HTTP pubbliche a `/healthz`, `/readyz` e `/opsz` e, se attivato, lo stato dell’ultimo workflow di backup su GitHub; nessun dato personale, di salute o segreto | stato del servizio, versione, conteggi operativi (uptime, età del lavoro periodico e del backup) e avvisi con codici e azioni: nessun dato personale |
| Slack | il testo della comunicazione scelta | nessuno |
| Apple Health / Health Connect (import manuale) | nulla: il file viene letto nel browser | misure del file |

### Consenso ai dati di salute (art. 9 GDPR)

- Oltre alle condizioni generali, peso, sonno, bioimpedenza, esami del sangue,
  visite, infortuni, referti, **foto dei progressi**, **misure corporee personalizzate**
  e **diario del ciclo** richiedono un **consenso esplicito e separato**:
  non è una casella dentro l'accettazione dei termini.
- Il consenso si dà dal Profilo dell'atleta (`POST /api/me/health-consent`) e
  resta nell'archivio con **versione, data e indirizzo**; la revoca resta scritta
  con la sua data. Alzare `HEALTH_CONSENT_VERSION` lo richiede di nuovo a tutti.
- **Senza consenso il server rifiuta di registrare** dati di salute (check-in,
  misure, esami, visite, infortuni, referti): risponde `409` con il codice
  `health-consent`. La lettura resta possibile, così si può vedere cosa c'è prima
  di decidere. Revocarlo non cancella i dati già registrati: per quelli c'è
  l'esportazione e la cancellazione dal Profilo.
- **WHOOP** richiede il consenso ai dati di salute oltre a quello del
  collegamento: senza, non si collega e la sincronizzazione si ferma; i dati
  importati restano con fonte `WHOOP` e data dell'ultima sincronizzazione e non
  sovrascrivono i valori inseriti a mano.
- **Garmin Connect** con la chiave personale importa anche Body Battery, stress,
  saturazione, idratazione e, se tracciati, i dati del ciclo mestruale: per
  questi dati di salute serve lo stesso **consenso esplicito** dell'atleta
  (`409 health-consent` senza, sia al collegamento sia alla sincronizzazione;
  senza consenso si importano solo le attività). I dati restano con fonte
  `Garmin` e data dell'ultima sincronizzazione, i valori inseriti a mano non
  vengono sovrascritti e la revoca della chiave ferma la sincronizzazione. Lo
  stesso token serve all'invio diretto di una seduta strutturata, solo quando
  l'atleta lo chiede dal calendario; **COROS** e **Suunto** ricevono la seduta
  con lo stesso principio e il loro token resta cifrato nell'archivio.
- **Open Health Sync** richiede lo stesso consenso ai dati di salute e rispetta
  il consenso per sorgente e categoria configurato nell’istanza; i dati
  importati restano con fonte `Open Health Sync`, data e data di
  sincronizzazione e non sovrascrivono i valori inseriti a mano.
- **Memoria del coach per atleta**: preferenze, vincoli, alimenti da evitare,
  infortuni e decisioni passate sono note dello staff salvate nel record
  dell'atleta; le legge e le modifica solo lo staff autorizzato (l'atleta non le
  modifica), si usano solo come contesto delle proposte AI e si cancellano con
  «Cancella memoria» o con l'eliminazione dell'account.
- **Pasto da foto o voce**: la foto scelta nel Diario si riduce nel browser e
  si invia al fornitore AI configurato dall'atleta solo per la stima; il server
  non la conserva e il registro tiene solo conteggi, senza testo né immagine.
  Le voci proposte non entrano nel diario finché l'atleta non le corregge e
  conferma; la voce salvata porta `estimated: true`, la confidenza proposta e la
  fonte `stima AI`, e si può correggere o eliminare come le altre voci.
- **Ricetta da foto**: nella scheda Ricette la foto scelta si riduce nel browser
  e si invia al fornitore AI con la chiave personale di chi la chiede, solo per
  proporre la bozza (nome, ingredienti, procedimento e stima nutrizionale); il
  server non conserva la foto e il registro `ai.recipe` tiene solo conteggi.
  Nulla entra nel ricettario senza revisione: la ricetta salvata porta
  `estimated: true` e resta marcata «da verificare», anche dopo una modifica.
- **Foto dei progressi**: nella scheda Salute l’atleta carica una foto con data
  e nota; la foto si riduce nel browser e si conserva come allegato protetto
  (bucket privato o disco del server), con il nome, la data e la nota cifrati
  nell’archivio. La vedono solo l’atleta e il suo staff; non entra in piano,
  diario o check-in e la timeline e il confronto di due foto non cambiano
  l’archivio.
- **Misure corporee personalizzate**: nella scheda Salute si registrano
  circonferenze (vita, fianchi, torace, braccio, coscia, polpaccio o voce
  libera) con data, valore e unità (cm o in); trend e differenza sono calcolati
  in cm nel browser e non producono interpretazioni cliniche automatiche. Dalla
  5.202.0 data, sede, etichetta, valore, unità e cm sono sigillati nell’archivio
  con AES-256-GCM, come le altre misure biometriche; restano in chiaro solo
  l’identificativo e i metadati di servizio del record.
- **Diario del ciclo**: nella scheda Salute l’atleta registra in modo facoltativo
  mestruazioni, sintomi e temperatura basale per data; una voce per data e al
  massimo 730 voci. Fase, prossimo periodo e finestra fertile indicativa sono
  stime calcolate nel browser dalle sole registrazioni, senza diagnosi e senza
  modifiche automatiche a piano, carichi o diario. I campi data, mestruazioni,
  sintomi e temperatura sono sigillati nell’archivio con AES-256-GCM; la
  scrittura richiede il consenso ai dati di salute, la lettura resta possibile
  e l’eliminazione di una voce o dell’account la rimuove.
- **Attrezzatura e manutenzione**: nella scheda Allenamenti l’atleta registra
  bici, scarpe e parti che si consumano con distanza o ore, con intervallo e
  scadenza facoltativi, il registro degli interventi e l’associazione alle
  attività; l’uso e gli avvisi sono calcolati nel browser e nell’archivio
  restano i dati dell’atleta. La lettura è dell’atleta e del suo staff; non è
  un dato di salute e non richiede il consenso dell’art. 9.
- **Garmin** con la chiave personale importa anche Body Battery, stress,
  saturazione, idratazione e, se tracciati, i dati del ciclo mestruale: per
  questi serve il consenso esplicito ai dati di salute (famiglia art. 9), senza
  il quale si importano solo le attività. I dati restano con fonte `Garmin` e
  data dell’ultima sincronizzazione, i valori inseriti a mano non vengono
  sovrascritti e la revoca della chiave ferma la sincronizzazione. Lo stesso
  token serve all’invio diretto di una seduta strutturata, solo quando l’atleta
  lo chiede dal calendario; **COROS** e **Suunto** ricevono la seduta con lo
  stesso principio e il loro token resta cifrato nell’archivio.
- **Sfide di gruppo**: la classifica mostra solo nome e punteggio dei membri del
  gruppo, con pari merito allo stesso posto; non espone peso, sonno, frequenza
  cardiaca, HRV, energia o altri valori di salute. Per l’abitudine **check-in**
  il punteggio conta i check-in solo se l’atleta ha il consenso ai dati di
  salute nella versione corrente: senza consenso, o dopo la revoca, quel
  check-in non entra in classifica e la sfida mostra solo il punteggio. Le
  definizioni delle sfide restano nell’archivio e si eliminano con la sfida o
  con il gruppo; l’atleta vede solo le sfide dei propri gruppi.
- **Condivisione in sola lettura dei progressi**: l’atleta genera un link o
  codice a scadenza (24 ore, 7 o 30 giorni) scegliendo le categorie fra **peso**,
  **diario alimentare** e **costanza**, e lo revoca quando vuole. La pagina
  pubblica (`progress.html`) mostra solo le categorie scelte e non si può
  modificare; il peso esce solo con il consenso ai dati di salute nella versione
  corrente (senza consenso, o dopo la revoca, il peso sparisce dal link). Il
  **diario** comprende solo gli ultimi 14 giorni (data, pasto, alimento,
  grammi, calorie e macro, senza note né commenti); la **costanza** dà soli
  conteggi di giorni degli ultimi 30 e 7 giorni; check-in e idratazione senza
  altri valori. Nell’archivio resta solo l’**impronta SHA-256** del token; il
  link scade, smette subito di valere alla revoca e la cancellazione
  dell’atleta toglie le sue condivisioni. Un ripristino dell’archivio azzera i
  link attivi.
- **Foto e video delle attività**: l’atleta allega foto (JPG, PNG o HEIC) e
  video (MP4, MOV o WEBM, fino a 6 MB) a una propria attività come **allegati
  protetti** nello stesso archivio dei referti (`kind: 'activity-media'`): li
  vedono solo l’atleta e il suo staff, con link temporaneo a scadenza, e non
  entrano nel piano alimentare. La posizione si legge dal file (EXIF nelle foto
  JPEG, metadati ISO 6709 con `xyz` nei video) e resta nell’archivio con nome
  del file e coordinate sigillati; sulla mappa schematica dell’attività i file
  compaiono nei punti in cui sono stati scattati. La cancellazione dell’atleta
  toglie anche questi allegati.
- **Segmenti personali sui percorsi**: l’atleta crea segmenti personali da un
  tratto delle proprie tracce GPS; il segmento conserva nome, attività di
  origine, percorso e lunghezza nel record dell’atleta, con nome e punti del
  percorso sigillati a riposo. I tempi, il miglior tempo, lo storico e la
  heatmap delle uscite si calcolano solo dalle attività dell’atleta e restano
  visibili all’atleta e al suo staff; nessun altro atleta li vede e non ci sono
  classifiche pubbliche. Segmenti e heatmap non toccano il piano alimentare né
  il diario e si cancellano con l’atleta.
- **Backup indipendenti cifrati**: l’archivio, i file degli allegati (referti,
  foto dei progressi, foto e video delle attività) e la configurazione di
  ripristino possono essere copiati in un artefatto unico cifrato con
  AES-256-GCM e passphrase custodita fuori dal repository, su una destinazione
  già autorizzata (GitHub Actions) fuori dal progetto Supabase primario.
  L’artefatto si apre solo con una chiave autorizzata, contiene anche i campi
  sanitari sigillati e segue la stessa conservazione e cancellazione dei dati.
- Il consenso è **personale dell'atleta**: il coach non può darlo al suo posto.

### Feed del calendario (iCalendar)

- L'atleta può generare un **indirizzo privato** (`/api/calendar/ics_….ics`) da
  aggiungere al calendario del proprio telefono. Quell'indirizzo è raggiungibile
  **senza login** (i calendari dei telefoni non fanno accesso), quindi va trattato
  come una password: chi lo possiede vede gli impegni di quell'atleta.
- Il feed contiene solo **data, ora, titolo, tipo, luogo e note** dell'evento.
  Non contiene peso, diario alimentare, check-in, misurazioni, esami o referti.
- Nell'archivio si conserva solo l'**impronta SHA-256** del token: da un backup
  non si ricava l'indirizzo. Rigenerarlo invalida il precedente; revocarlo lo
  spegne subito (`404`). Il pannello mostra l'ultimo scaricamento.
- La cancellazione dell'account rimuove anche questo token.

### Conservazione e cancellazione

- Gli allegati non entrano né nell'archivio JSON né nei backup: si conservano nel
  bucket privato (o su disco) e si eliminano con il referto o con la
  cancellazione dell'account.
- L'esportazione (`GET /api/me/export`) non contiene token né chiavi.
- La cancellazione dell'account rimuove tutti i dati dell'atleta e revoca i
  collegamenti; i dati già consegnati ai fornitori di attività vanno gestiti nei
  loro account.
- Le comunicazioni già inviate restano nel registro del coach senza contenuto
  sanitario: solo testo, canale ed esito.


## Percorso condiviso (4.10.0)

Le prove di alimentazione in allenamento (compresi eventuali fastidi), le
richieste di adattamento, le risposte del coach, le istruzioni di benvenuto e
le copie storiche del piano sono conservate nel record dell’atleta. Sono
visibili solo all’atleta interessato e al personale autorizzato della stessa
installazione. Non sono inviate automaticamente a canali esterni.

Si conservano al massimo 200 prove, 200 richieste e le ultime 20 versioni del
piano. Le prove si possono eliminare singolarmente. Tutti questi dati sono
inclusi nell’esportazione personale e rimossi insieme all’account; le copie
nei backup seguono la conservazione già descritta. La verifica del primo
accesso è di sola lettura e non crea sessioni né nuovi inviti.


## Funzioni facoltative dalla 4.12.0

Il feedback di utilizzo è volontario e visibile al proprio coach: attività,
tempo dichiarato, facilità, esito e nota. Non inserire dati sanitari nella
nota. Sono conservate le ultime 20 prove per atleta, cancellate con il profilo.

Di default i dati privati richiedono la rete. Per l'atleta l'app conserva in
locale, cifrata con AES-GCM, l'ultima copia dello stato (piano di oggi, diario,
check-in e gara) e le voci non ancora inviate (pasti, acqua, check-in e gare):
massimo 100 voci e 30 giorni, legate all'account. La chiave casuale sta in
IndexedDB come chiave non estraibile (con ripiego locale se IndexedDB non è
disponibile), mentre copia e coda cifrate stanno in localStorage. Il logout le
elimina; una sessione scaduta non le perde. La coda può essere disattivata
esplicitamente dal Diario. I file per la gara scaricati volontariamente restano
sotto il controllo dell'utente.

Le voci scadute non vengono inviate; il residuo cifrato viene eliminato al
successivo accesso alla coda o avvio dell’app. Chi cancella i dati del sito
perde copia e coda; un dispositivo già compromesso resta fuori dalla garanzia.



## Cifratura dei dati sanitari nell'archivio (4.44.0, ampliata nella 5.202.0)

I dati dell'art. 9 sono conservati **cifrati** nel documento d'archivio e nelle
copie di sicurezza, con AES-256-GCM e chiave custodita nell'ambiente del
servizio (non nel database). Si aprono solo nella memoria del server, per il
tempo necessario a mostrarli a chi ha diritto di vederli; l'esportazione
dell'atleta e il referto stampabile contengono gli stessi dati in chiaro, perché
sono richiesti dall'interessato.

**Cosa è cifrato a riposo** (campo per campo, sostituito da `sealed_<campo>`):
esami del sangue (`lab`, `note`, `values`); visite (`doctor`, `place`, `outcome`);
infortuni (`note`); nomi, date, note, coordinate e punti degli allegati, delle foto
dei progressi, dei video delle attività e dei segmenti; diario del ciclo (`date`,
`period`, `symptoms`, `temperature`); **parametri biometrici e check-in** (`date`,
`note`, `weight`, `rhr`, `hrv`, `spo2`, `temp`, `bpSys`, `bpDia`, `sleep`,
`recovery`, `strain`, `bodyFat`, `leanMass`, `glucose`, `bodyBattery`, `stress`,
`hydration`, `sleepHours`, `restingHr`, `energy`, `soreness`, `adherence`);
**misure corporee personalizzate** (`date`, `site`, `label`, `value`, `unit`,
`cm`); **valutazioni BIA e test di endurance** (`kind`, `date`, `note`, tutte le
misure e i passi del test); **ciclo mestruale importato da Garmin**
(`menstrualCycle`, come blocco unico). Restano in chiaro soltanto gli
identificativi e i metadati di servizio dei record (`id`, `at`, `by`, `source`,
`syncedAt`, `author`, `createdAt`, `createdBy`) e i conteggi, perché servono a
collegare i record e a contare la cancellazione.

**Cosa resta in chiaro (limite dichiarato)**: il peso e la composizione corporea
del profilo (`athlete.weight`, `height`, `bodyFat`, `sex`, `age`), il diario
alimentare, l'idratazione, le attività, le note e i messaggi, la memoria del
coach e gli altri dati non sanitari: le misure e i dati non elencati sopra
restano in chiaro nell'archivio. La cifratura è
campo per campo, non dell'intero documento: chi legge l'archivio vede comunque
quali record esistono, la loro data e la loro struttura.

**Chiave e rotazione**: `FC_SECRET_KEY` (32 byte esadecimali o base64) resta
nell'ambiente. Senza, la chiave si deriva con HKDF-SHA256 da
`SUPABASE_SERVICE_KEY`. Per ruotare senza perdere i campi già sigillati si
imposta la nuova chiave in `FC_SECRET_KEY` e la vecchia in
`FC_SECRET_KEY_PREVIOUS` (anche più di una, separate da virgola): i campi nuovi
si sigillano con la corrente, quelli vecchi si aprono con la precedente finché
non vengono riscritti. Senza vecchia chiave i campi sigillati non si aprono più:
vengono tolti e contati (`failed`) nelle statistiche, non inventati.

Se la chiave di cifratura viene persa, i campi cifrati non sono più leggibili: il
titolare deve conservarla insieme alle copie di sicurezza. La perdita della
chiave non compromette l'archivio, ma rende illeggibili i dati clinici
precedenti — motivo per cui la chiave va trattata come parte del backup.

La matrice completa dei dati, dei flussi, dei ruoli, dei log, dei backup e degli
strumenti AI è in [Docs/PROTEZIONE-DATI.md](Docs/PROTEZIONE-DATI.md).
