# Fuel Coach — guida dell'amministratore

Documento operativo: cosa c'è oggi in produzione, come si amministra il sito,
come si sposta su un altro host o su un altro database, e cosa controllare
quando qualcosa non va.

Versione dell'app descritta: quella **in esecuzione** (`GET /healthz` → `version`, e
Panoramica) — schema dell'archivio **v18**.

---

## 1. Com'è fatto il sistema

| Pezzo | Cosa fa | Dove vive |
|---|---|---|
| `server.js` | unico processo Node, nessuna dipendenza esterna: API, pagine, sessioni, accessi | container Docker |
| `app.js` + `extras*.js` | interfaccia (coach, atleta, amministratore) | servita dal server |
| `data.js` | catalogo alimentare di partenza (oltre 200 voci) e dati dimostrativi | nel repository |
| `recipes.js`, `recipe-import.js`, `physio.js`, `theme.js`, `channels.js` | ricette, importazione di una ricetta da un link (solo siti pubblici in https, niente reti private, allergeni come segnalazione), fisiologia, colori, canali esterni | nel repository |
| `access.js` | ruoli, permessi e impostazioni operative | nel repository |
| `integrations.js` | ricerca alimenti (Open Food Facts, USDA), PubMed, TheMealDB, Strava, Intervals.icu | nel repository |
| Supabase (Postgres + PostgREST) | archivio condiviso: un'unica riga JSON con tutto lo stato | progetto Supabase |
| GitHub | codice | repository `quadrellif90-collab/fuel-coach` |

Lo stato dell'applicazione è **un solo documento JSON** dentro `fuel_state`
(`id = 1`, colonna `data`). Non ci sono tabelle per atleta, pasto o ricetta: la
migrazione dello schema (`migrations.js`) lavora su quel documento. Lo storico
delle copie è in `fuel_state_history` (uno snapshot per riga).

### I ruoli

| Ruolo | Utente | Cosa può fare |
|---|---|---|
| **Amministratore** | `admin` | tutto: utenti, sessioni, backup, manutenzione, impostazioni, colori, canali; è il titolare dell'installazione |
| **Coach** | account personale creato dall'amministratore (nessun accesso condiviso in servizio) | allenamento: sedute, carichi, periodizzazione, obiettivo peso, valutazioni; messaggi |
| **Nutrizionista** | account personale creato dall'amministratore | dieta: schemi, alimenti, ricette, base calorica, predefiniti del carico, allergeni, salute dell'atleta, valutazioni; applica il menù ideale a un giorno, alla settimana o al mese, scelto da lui o proposto dall'assistente |
| **Nutricoach** | account personale creato dall'amministratore | entrambi: allenamento e dieta, senza essere limitato dalla separazione dei compiti |
| **Atleta** | codice personale | il proprio piano, diario, idratazione, check-in, messaggi, ricette assegnate, **il proprio assistente AI** (solo il proprio allenamento) |

Gli account di coach, nutrizionisti e nutricoach li crea **l'amministratore** dal pannello
**Staff** (capitolo 4): nome utente e password iniziale li assegna lui, poi ognuno
cambia la propria. **Nessun accesso condiviso**: l'accesso storico `coach`
(`COACH_PASSWORD`) esiste solo su un'installazione non ancora configurata, e
**un'installazione in servizio non ce l'ha**. Un accesso eliminato dal pannello
resta eliminato: l'ambiente non lo ricrea a ogni avvio.

L'atleta **non** può modificare obiettivo peso né periodizzazione dei
carboidrati (sono del coach) e non può inserire valutazioni fisiologiche.

---

## 2. La produzione di oggi

### Render

| Voce | Valore |
|---|---|
| Servizio | `https://fuel-coach.onrender.com` |
| Piano | Free (si sospende dopo circa 15 minuti di inattività: la prima richiesta dopo la pausa impiega 10–60 secondi) |
| Runtime | Docker, `Dockerfile` alla radice del repository |
| Deploy | automatico a ogni push su `main` |
| Porta | `8080`, in ascolto su `0.0.0.0` |

### Supabase

| Voce | Valore |
|---|---|
| Progetto | `yfevncleekmwuxxfvjja` |
| URL | `https://yfevncleekmwuxxfvjja.supabase.co` |
| Regione e piano | West Europe (London) `eu-west-2`, piano Free, compute Nano |
| Tabelle | `fuel_state` (1 riga), `fuel_state_history` (copie orarie) |
| RLS | **attiva** su entrambe, nessuna policy: l'accesso passa solo dalla chiave `service_role` del server |
| Advisor | 0 errori, 0 avvisi, 2 suggerimenti informativi (tabelle con RLS e senza policy) |
| Backup | il piano Free non ne prevede: il backup lo fanno l'app e GitHub Actions |

### GitHub

| Voce | Valore |
|---|---|
| Repository | `quadrellif90-collab/fuel-coach` (privato) |
| CI | `.github/workflows/ci.yml`: sintassi, prove, segreti, file di dati tracciati, copertura, anteprima Supabase. Non parte da sola (fatturazione GitHub) — sintassi, prove, scansione dei segreti e soglia di copertura girano comunque nella build di Render (`Dockerfile`, stage `prova`) |
| Backup | `.github/workflows/backup.yml`: scarica il bundle dal servizio, crea un artefatto cifrato indipendente con archivio, file e configurazione (`Docs/BACKUP-INDIPENDENTE.md`), lo verifica, lo conserva come artifact 30 giorni e lo ripristina in QA isolata. Non parte da solo: la copia automatica giornaliera la scrive il servizio nello Storage Supabase |

### Anteprima FreeMilk

`https://fuel-coach-cm1j--preview.freemilk.app` — privata, ricostruita dal
pulsante **Run**. Utile per provare una modifica prima del deploy, non è la
produzione.

---

## 3. Credenziali e accessi

- **Amministratore**: utente `admin`. La password è quella scelta dall'utente ed
  è salvata nell'archivio (`adminPass`, con salt e hash). Se impostata la
  variabile `ADMIN_PASSWORD` **non** la reimposta: quella variabile non viene letta.
  La password si cambia dal pannello, oppure con il link monouso che il servizio
  manda per email (`POST /api/ops/reset-passwords` con `{"confirm":"RESET","email":true}`,
  che richiede `BACKUP_TOKEN`): la mail contiene solo il link, mai la password.
  prevale anche dopo un deploy.
- **Coach**: due modi, che convivono. **Account personale** creato
  dall'amministratore dal pannello **Staff**: nome utente e password iniziale li
  assegna lui, e da quel momento ognuno cambia la propria da **Password**
  conoscendo quella attuale (`POST /api/me/password`); in archivio ci sono solo
  hash, nessuno legge quella di un altro, e il cambio chiude le sessioni di
  quella persona. **Nessun accesso coach condiviso** in servizio: l'account lo
  crea l'amministratore da **Staff**, e un accesso eliminato resta eliminato.
- **Atleti**: password personali salvate con salt e hash scrypt. La migrazione
  conserva l'accesso esistente. Coach e admin possono impostare una nuova
  password o generare un reset mostrato una sola volta; non leggono quella attuale.
- **Chiave dell'assistente AI**: è **della persona**, non del servizio. Ognuno —
  staff e **atleti** — la inserisce nel **proprio profilo** (staff: menu Altro →
  *Il mio profilo*; atleta: scheda *Profilo*), riquadro **Il mio assistente AI**:
  resta sigillata nell'archivio (AES-256-GCM, `FC_SECRET_KEY`) e si rivede solo
  mascherata. Nessuno vede quella di un altro, nemmeno l'amministratore: dal
  pannello **Staff** vede soltanto **se** ognuno l'ha collegata e da quando
  (`GET /api/admin/ai-connections`, senza chiave, senza maschera e senza modello).
  Le variabili `AI_API_KEY`, `AI_MODEL` e `AI_BASE_URL` non sono più lette dal
  server; senza `FC_SECRET_KEY` la chiave non si salva e la rotta risponde `503`.
- **Conflitti nelle proposte AI**: alla generazione e all'approvazione
  `proposalConflicts` (`ai.js`) cerca e spiega i conflitti con memoria del coach,
  allergeni dichiarati, gara con piano approvato, malattia o infortunio (anche in
  `athlete.specialDays`/`state.specialDays` o eventi del calendario) e giornate
  speciali. I conflitti stanno sulla proposta (`aiProposals[].conflicts`) e si
  vedono nel riquadro; l'approvazione resta manuale e in conflitto risponde
  `409 ai-conflicts-confirm` senza `confirm: true`, senza applicare niente.
- **Memoria del coach per atleta**: nella scheda dell'atleta (scheda Piano)
  lo staff (coach, nutrizionista, nutricoach, amministratore) annota preferenze,
  vincoli, alimenti da evitare, infortuni e decisioni passate
  (`POST`/`DELETE /api/coaching/coach-memory`). Resta nel record dell'atleta
  (`coachMemory`, con `updatedAt` e `updatedBy`), si modifica e si cancella,
  l'atleta non la modifica (`403 coach-memory-staff-only`) e serve solo come
  contesto delle proposte AI: piano, diario e check-in non cambiano. Un
  salvataggio dello stato del client non la sovrascrive (`preserveAthlete`).
- **Pasto da foto, etichetta o voce**: dal Diario l'atleta chiede la stima con
  la **propria** chiave o il proprio account (`POST /api/ai/meal`, tetto di 40
  stime l'ora, solo atleta): il testo e l'eventuale foto (ridotta nel browser,
  `data:image/...`, fino a 3 milioni di caratteri) vanno al fornitore e la
  risposta propone voci con alimento, grammi, macro e confidenza, senza salvare
  niente. La foto non si conserva sul server e il registro `ai.meal` tiene solo
  conteggi. Solo «Conferma e salva nel diario» scrive le voci con
  `POST /api/food-log` (`estimated: true`, `confidence`, fonte `stima AI`), che
  restano modificabili ed eliminabili come le altre.
- **Ricetta da foto con l'assistente AI**: nella scheda Ricette (atleta e chi
  scrive il ricettario: nutrizionista, nutricoach, amministratore; `403
  ai-recipe-role` al coach) «Da foto con l'AI» manda la foto ridotta nel browser
  a `POST /api/ai/recipe` con la **propria** chiave o il proprio account (tetto
  di 40 proposte l'ora): la risposta propone nome, porzioni, ingredienti con
  grammature, procedimento e una stima nutrizionale, senza salvare nulla. La foto
  non si conserva sul server e il registro `ai.recipe` tiene solo conteggi.
  Nella finestra di revisione si correggono nome, pasto, porzioni, ingredienti
  (grammi e valori, con ricalcolo dai grammi), procedimento; solo «Salva
  ricetta» chiama `POST /api/recipes` con `estimated: true` e fonte `ai-foto`, e
  la ricetta resta marcata «Valori nutrizionali stimati: da verificare» anche
  dopo una modifica. Le proposte dell'assistente non entrano da sole nel
  ricettario.
- **Collegare il proprio account (OpenRouter)**: nel **proprio profilo**, riquadro
  **Il mio assistente AI**, il pulsante *Collega OpenRouter* porta la persona
  nel proprio account OpenRouter e torna all'app: la chiave la crea la piattaforma
  e arriva già cifrata sul server, senza incollare niente. Serve un indirizzo
  **HTTPS** (o `localhost` in prova), perché su HTTP il codice di ritorno
  viaggerebbe in chiaro. Lo `state` del ritorno è monouso e scade in dieci
  minuti; *Scollega l'account* toglie la chiave. Le altre piattaforme
  compatibili (`/chat/completions`) si collegano con la chiave, come prima.
  L'indirizzo del fornitore deve essere HTTPS e avere un nome ammesso: quelli
  predefiniti più quelli in `FC_AI_ALLOWED_HOSTS` (separati da virgola). Un
  indirizzo salvato che non è più ammesso blocca le proposte finché la persona
  non lo cambia; lo stato lo segnala. Lo stesso controllo vale per il webhook Slack.
- **Canali di notifica**: email, WhatsApp e Telegram sono **del coach** (la copia
  dei messaggi degli atleti) e **dell'atleta** (i propri). Il nutrizionista e il
  nutricoach non ne hanno uno: il comando non compare e il server risponde `403
  channels-role-required`, così non si modificano le impostazioni del coach.
- **Il proprio profilo**: lo staff lo apre da *Altro → Il mio profilo* (ruolo,
  assistente AI, password, verifica in due passaggi, aspetto); l'atleta dalla
  scheda **Profilo**. Le impostazioni del **sito** restano dell'amministratore.
- **Password dimenticata**: il workflow **Reimposta password** tocca **solo
  l'amministratore** e manda la nuova solo a `RECOVERY_EMAIL` (o al mittente
  configurato). Coach e nutrizionisti non vengono toccati: le loro password le
  assegna l'amministratore dal pannello **Staff**.
- **Verifica in due passaggi**: ogni account staff (amministratore, coach,
  nutrizionista, nutricoach) può attivarla da **Sicurezza accesso**, usando un autenticatore
  TOTP e conservando gli otto codici monouso. Richiede la cifratura dei segreti.
  Non viene attivata automaticamente.
- Cambiare o resettare una password revoca le sessioni di quell'account.

Ogni azione amministrativa (accessi, password, ripristini, impostazioni,
pulizie) finisce nel **Registro** (ultime 500 voci).

---

## 4. Il pannello di amministrazione

Si apre dalla barra in basso con **Admin**, oppure da **Altro → Amministrazione**.

| Scheda | A cosa serve |
|---|---|
| **Panoramica** | versione e schema, archivio (Supabase/scrittura), copie di sicurezza e ultima, memoria e uptime, conteggi, manutenzione, errori; **Rapporto operativo mensile** con mese scelto e file di testo o PDF scaricabile |
| **Utenti** | chi può entrare, ruolo, ultimo accesso, cambio password, chiusura sessioni |
| **Staff** | gli account personali di coach, nutrizionisti e altri amministratori: creazione (nome, utente, ruolo), cambio di ruolo, disattivazione, nuova password e eliminazione — l'ultimo amministratore non si può togliere; e **se** ognuno (staff e atleti) ha collegato il proprio assistente AI, senza chiavi né modelli |
| **Sessioni** | sessioni attive con dispositivo e indirizzo, revoca singola o totale |
| **Backup** | elenco degli snapshot, creazione manuale, **controllo di una copia senza ripristinarla**, ripristino |
| **Manutenzione** | attiva l'accesso riservato al solo amministratore |
| **Impostazioni** | tentativi di login, richieste API al minuto, intervallo e conservazione delle copie, durata sessione, password atleta, **separazione dei compiti**, **colori del sito** |
| **Registro** | le ultime azioni con esito, indirizzo IP e bersaglio, con filtri per azione e per utente che restringono solo ciò che si vede («Azzera filtri» li toglie) senza cancellare voci né toccare l'archivio |
| **Sistema** | stato del servizio con la sua soglia (lavoro periodico, copie, email, cifratura, memoria dell’istanza con RSS e heap in MB e soglia dichiarata di 256 MB, avviso oltre), **Consegna nuova installazione** (checklist in sola lettura con esito e passo per ogni voce mancante), contatto di sicurezza (recapito `mailto:` o `https://` salvato nell’archivio e pubblicato in `/.well-known/security.txt`), quote con numero in uso e tetto, riepilogo in testo scaricabile con «Scarica riepilogo» (versione, data, righe dello stato con etichetta, esito, valore e soglia, quote e contatto di sicurezza; senza dati personali né segreti e senza toccare l’archivio), riparazioni guidate: prima l'anteprima, poi solo le voci spuntate e solo dopo la conferma |
| **Integrità** | controlli sui dati: atleti senza credenziali, giorni che puntano a schemi inesistenti, ricette con ingredienti assenti, notifiche orfane |

### Rapporto operativo mensile

In **Panoramica** si sceglie il mese nel campo «Mese del rapporto» e si preme
**Scarica rapporto operativo** (`GET /api/admin/ops-report?month=AAAA-MM`): arriva
un file di testo con atleti attivi (almeno una voce tra diario, check-in o
attività nel mese), pasti e check-in registrati, aderenza media al piano come
aggregato di salute separato, proposte accettate e rifiutate, consegne notifiche
per esito, stato di backup e ripristino, incidenti registrati dal registro
operazioni (operazioni fallite ed errori del client) e conteggio degli accessi di
supporto (richieste di assistenza ricevute nel mese). **Scarica PDF**
(`GET /api/admin/ops-report?month=AAAA-MM&format=pdf`) produce un PDF con lo
stesso contenuto: titolo, mese, data di generazione, le stesse sezioni e voci,
l'elenco «Cosa manca nel mese» e le note. Non compaiono valori
individuali di peso, sonno o referti, né nomi o destinatari; senza dati nel mese
il rapporto elenca cosa manca e non inventa numeri. La generazione è in sola
lettura: non modifica l'archivio, non scrive nel registro e non invia nulla.

### Consegna nuova installazione

Nella scheda **Sistema** il riquadro **Consegna nuova installazione** elenca otto
controlli con esito chiaro (`ok` oppure `da fare`) e, per ogni voce mancante, il
passo da fare:

1. **Chiavi Supabase**: `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` presenti e
   archivio Supabase attivo.
2. **Chiave di cifratura**: `FC_SECRET_KEY` presente (oppure derivata dalla
   chiave di servizio Supabase; una chiave dedicata è segnalata come preferibile).
3. **Amministratore e account staff**: password dell'amministratore presente e
   almeno un account staff attivo (account personale o coach iniziale).
4. **Backup o ripristino recente**: copia di sicurezza entro 36 ore oppure prova
   di ripristino riuscita entro 40 ore.
5. **Monitoraggio con ultima ricevuta**: almeno un controllo su `/opsz`,
   `/readyz` o `/api/ping` ricevuto negli ultimi 120 minuti (la ricevuta si
   azzera al riavvio dell'istanza; `/healthz` da solo può essere la sonda
   dell'hosting e non basta).
6. **Email verificata o facoltativa**: dominio verificato oppure email
   dichiarata facoltativa (non configurata o non verificata: il prodotto
   funziona senza).
7. **Canali scelti**: almeno un canale configurato sul server o scelto dalle
   persone (email, Telegram, WhatsApp, Web Push; l'app resta sempre attiva).
8. **Versione e schema allineati**: versione in esecuzione uguale a
   `package.json`, schema dell'archivio uguale a quello atteso e archivio non
   più nuovo del codice.

Il controllo è in sola lettura: legge ambiente e archivio senza configurare
servizi esterni, senza inviare messaggi e senza modificare l'archivio. I dati
arrivano nella risposta di `GET /api/admin/system` (`deliveryChecklist`).

### Inviti per gli atleti

Invece di consegnare una password già scelta, lo staff fa scegliere all'atleta
la propria. Il link lo possono creare **coach, nutrizionista, nutricoach e
amministratore**; l'invito ricorda il ruolo vero di chi l'ha creato.

1. **Atleti → Invita atleta**, oppure apri l'atleta e premi **Invito** in alto a
   destra;
2. scrivi il nome (e, se vuoi, il nome utente: lo ricava il server dal nome), poi
   scegli se inviarlo per email, Telegram o WhatsApp (facoltativo) e premi
   **Genera il link**;
3. copia il link e consegnalo come preferisci. Il link vale **72 ore** e una
   sola volta.

Con un atleta nuovo il link crea **l'atleta e il suo accesso**: chi lo apre
scrive il proprio nome e sceglie la password, quindi entra. Lo stesso vale per un
atleta che c'era già ma non aveva un accesso: il link lo crea, senza passare dal
pannello Utenti. Il link si invalida da solo se qualcuno cambia la password, se
l'atleta viene eliminato o se ne viene generato un altro per lo stesso atleta. In
**Invito** vedi gli inviti aperti con il pulsante **Revoca**, e
`POST /api/invites` risponde `409` per un nome utente già in uso.

**Di chi è l'atleta.** La password di un atleta la imposta **il coach che lo
allena** (o il nutricoach, quando è lui il coach), non il nutrizionista e non un
altro coach. L'atleta creato dal coach è suo (`coachId` scritto da solo); quello
creato dall'amministratore resta senza proprietario e lo prende chi fa il coach
non appena gli imposta la password. La proprietà si cambia solo
dall'amministratore, salvando l'atleta con l'archivio: un coach che prova a
prendersi l'atleta di un altro riceve `403 athletes-own-coach`. La migrazione
v17 → v18 aggiunge il campo vuoto: per un atleta vecchio la proprietà non si
inventa.

### Valori consigliati per le impostazioni

| Impostazione | Predefinito | Quando cambiarlo |
|---|---|---|
| Tentativi prima del blocco | 8 | abbassare a 5 su un sito pubblico molto esposto |
| Richieste API al minuto | 180 | alzare se molti atleti usano l'app insieme |
| Copia di sicurezza ogni (minuti) | 60 | 30 se i dati cambiano molto |
| Conservazione copie (giorni) | 14 | 30 se vuoi più storia (occupa poco: ~180 kB per copia) |
| Durata sessione (giorni) | 30 | 7 su computer condivisi |
| Separazione dei compiti | accesa | spegnere solo se una sola persona copre nutrizione e allenamento: accesa, il coach non scrive la dieta (schemi, alimenti, ricette, base, salute, dieta del giorno, applicare un modello di settimana), il nutrizionista non scrive il carico (né il carico del giorno, né periodizzazione e obiettivo peso); il nutricoach fa entrambi |
| Atleta può cambiare la password | attiva | disattivare se consegni codici che non devono cambiare |

### Colori del sito

Tre soli colori di base — **fondo carta** (sfondo freddo), **blu PB** (accento)
e **nero PB** (testo e menu). Tutte le altre tinte (bordi, testi secondari,
superfici in vetro, avvisi) si ricavano da questi e i contrasti vengono corretti
in automatico; il turchese e il verde di Pedale Bellariese restano gli accenti
di marca. Si cambiano in **Impostazioni → Colori del sito**; "Ripristina" torna
ai valori di fabbrica `#EEF3F5`, `#0066B3`, `#001319`.

---

## 5. Variabili d'ambiente

Tutte si impostano **solo** nel pannello dell'host (Render → Environment) o nel
file `.env` in locale. Mai nel repository: `.env` è in `.gitignore`.

| Variabile | A cosa serve | Obbligatoria |
|---|---|---|
| `PORT` | porta di ascolto | no (8080) |
| `COACH_USER`, `COACH_PASSWORD` | crea l'accesso `coach` **solo** su un'installazione non ancora configurata (collaudo); in servizio non serve | no |
| `ADMIN_USER`, `ADMIN_PASSWORD` | accesso amministratore; senza, la password si sceglie al primo avvio | no |
| `SUPABASE_URL` | indirizzo del progetto (o solo il riferimento) | **sì** per l'archivio condiviso |
| `SUPABASE_SERVICE_KEY` | chiave `service_role`, solo lato server | **sì** per l'archivio condiviso |
| `DATA_DIR` | cartella dell'archivio a file quando Supabase non c'è | no (`./data`) |
| `TZ` | fuso orario delle date | consigliata `Europe/Rome` |
| `RESEND_API_KEY`, `EMAIL_FROM` | invio email | no |
| `RECOVERY_EMAIL` | casella che riceve le password recuperate (senza, `EMAIL_FROM`) | no |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | bot Telegram | no |
| `TELEGRAM_WEBHOOK_SECRET` | segreto del webhook (se manca, è derivato) | no |
| `PUBLIC_BASE_URL` | indirizzo pubblico per la registrazione automatica del webhook; su Render vale `RENDER_EXTERNAL_URL` | no |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | invio WhatsApp Cloud API | no |
| `WHATSAPP_VERIFY_TOKEN` | token separato per la challenge GET di verifica Meta | no |
| `WHATSAPP_APP_SECRET` | segreto dell'app Meta per convalidare la firma HMAC-SHA256 dei POST | necessario per il webhook in ingresso |
| `USDA_API_KEY` | chiave gratuita FoodData Central | no (`DEMO_KEY`) |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | collegamento Strava | no |
| `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` | collegamento WHOOP (redirect `https://<dominio>/api/connections/callback?provider=whoop`) | no |
| `SECURITY_CONTACT` | recapito delle segnalazioni (`mailto:` o `https://`), ripiego quando nell’archivio non ne è stato scelto uno dal pannello Sistema; il recapito salvato nel pannello prevale. Senza, il file non dichiara un contatto e la scheda Sistema lo segnala | no |

Stato al momento del controllo in produzione: **email, Telegram e WhatsApp non
configurati** (il pannello Canali lo segnala in ambra). La messaggistica
funziona comunque dentro l'app.

Il recapito per le segnalazioni di sicurezza si sceglie in **Sistema →
Contatto di sicurezza**: lo salva solo l'amministratore, resta nell'archivio e
`/.well-known/security.txt` lo pubblica come `Contact` con la scadenza; un
recapito non valido non entra e lasciando il campo vuoto si toglie. La
variabile `SECURITY_CONTACT` resta il ripiego per chi non lo imposta dal
pannello.

---

## 6. Canali di notifica

Si configurano da entrambi i lati, in **Canali**. Ognuno sceglie su quali canali
ricevere una copia dei messaggi.

Nella stessa scheda **Canali** lo staff (coach, amministratore, nutrizionista e
nutricoach) vede il riquadro **Consegne recenti** in sola lettura: data e ora,
canale (email, Telegram, WhatsApp o Web Push), esito, motivo dell'errore e
destinatario in forma breve (email mascherata, ultime quattro cifre di numero o
chat, identificativo breve del push). Il registro conserva al massimo 300 voci
e ne mostra 100, filtrabili per canale ed esito; non contiene il testo del
messaggio né dati di salute, non è visibile all'atleta e non modifica archivio,
preferenze o code di invio. La rotta è `GET /api/channels/deliveries`.

### Email (Resend)

1. Crea l'account su resend.com e la API key.
2. Nell'app, come **amministratore**: Canali e notifiche → **Email del sito**.
   Scegli il fornitore, scrivi il mittente (dominio verificato; senza dominio
   verificato il piano gratuito consegna solo all'indirizzo del titolare) e
   incolla la chiave API. Salva: la chiave resta cifrata nell'archivio e non
   viene più mostrata (solo le ultime quattro lettere).
3. Nello stesso riquadro scrivi un indirizzo in «Invia la prova a» e premi
   **Verifica e invia la prova**: il server interroga il fornitore e manda
   l'email, così la configurazione si vede funzionare davvero.

L'email è **facoltativa**: si può spegnere per atleta e per staff senza
toccare App e Telegram. Senza dominio verificato non compare come canale pronto
e non promette consegna — `channels.deliver` non tenta l'invio, e la scheda
Sistema la dice «da verificare» senza colorare di rosso. La verifica si fa dal
riquadro stesso o da «Controlla i canali», resta nell'archivio e si azzera se
fornitore, mittente o chiave cambiano. I riepiloghi e gli avvisi del coach
usano i canali accesi nel suo contatto (Canali e notifiche, che per lo staff
aggiorna anche le preferenze di notifica) o nelle preferenze di notifica.

Le variabili `RESEND_API_KEY` e `EMAIL_FROM` su Render restano un'alternativa:
servono quando l'archivio non è ancora accessibile (primo avvio). La chiave
salvata nel pannello ha la precedenza su quella dell'ambiente.

### Telegram

1. Crea il bot con **@BotFather** → `/newbot` → ottieni il token.
2. Su Render: `TELEGRAM_BOT_TOKEN` e `TELEGRAM_BOT_USERNAME` (es. `FuelCoachBot`).
3. Al riavvio il server **registra da solo** il webhook usando
   `RENDER_EXTERNAL_URL`; con un dominio personalizzato imposta
   `PUBLIC_BASE_URL=https://tuo-dominio`.
4. In **Canali** compare lo stato del webhook. Se dice "non registrato", premi
   *Registra il webhook* (rotta `POST /api/admin/channels/telegram-webhook`).
5. Ogni utente collega il proprio Telegram da **Profilo → Avvisi su Telegram →
   Apri Telegram**: l'app genera un codice monouso di 15 minuti e apre il bot, dove
   si preme Start. In **Canali** restano *Genera codice* e il campo a mano del
   chat id come ripiego.

### Web Push (avvisi ad app chiusa)

Le chiavi VAPID nascono al primo avvio e restano nell'archivio
(`state.pushKeys`), non in una variabile d'ambiente; la chiave privata non esce
verso il browser. In **Canali e notifiche** ogni persona attiva «Avvisi sul
telefono» su quel browser: la sottoscrizione si lega alla persona della
sessione (`GET /api/push/key`, `POST /api/push/subscribe`,
`POST /api/push/unsubscribe`) e il contenuto cifrato arriva al service worker
(`sw.js`, `push` e `notificationclick`). Il permesso del browser si chiede solo
dopo un avviso perso con l'app chiusa, con la riga che spiega perché; su iPhone
il push arriva solo con l'app aggiunta alla schermata Home (iOS 16.4+). Se il
servizio push risponde `410 Gone` (o `404`), la sottoscrizione si cancella da
sola. La prova reale ad app chiusa su un browser supportato resta da fare.

### WhatsApp

Cloud API di Meta: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_VERIFY_TOKEN` e `WHATSAPP_APP_SECRET`. Il verify token serve solo alla
challenge GET; il segreto dell'app, distinto, verifica `X-Hub-Signature-256` sui
POST prima che il corpo venga analizzato. Nell'app di Meta punta il webhook a
`https://tuo-sito/api/channels/whatsapp/webhook` con il verify token e configura
entrambi i segreti nell'ambiente del server. Se manca uno dei due il webhook
risponde 503; firma assente o non valida risponde 403. Senza Cloud API resta il
collegamento diretto `wa.me`.

### Suoni e avvisi

Per utente: suono sintetizzato (nessun file da scaricare), vibrazione e avviso
di sistema del browser. L'avviso di sistema funziona **solo con l'app aperta**:
a app chiusa le notifiche arrivano per email, Telegram, WhatsApp o Web Push,
se il destinatario li ha attivati. Su iPhone il Web Push arriva solo con l'app
nella schermata Home (iOS 16.4+).

---

## 7. Archivio, backup e ripristino

### Come funziona il salvataggio

1. Il browser del coach/atleta invia `PUT /api/state`.
2. Il server fonde i dati scritti dagli endpoint dedicati (diario, valutazioni,
   messaggi, contatti, attività sincronizzate) con la copia del browser, così un
   browser con dati vecchi non cancella nulla.
3. Lo stato viene scritto in `fuel_state` (riga unica) e, al massimo ogni ora,
   copiato in `fuel_state_history`.

### Le tre copie di sicurezza

| Copia | Dove | Frequenza | Come si ripristina |
|---|---|---|---|
| Snapshot in `fuel_state_history` | Supabase | ogni ora, tenuti 14 giorni (tetto 200 copie) | **Backup** nel pannello → *Ripristina* |
| Copia giornaliera fuori dal database | Storage del progetto, bucket privato `fuel-backups` | una al giorno, tenuta 30 giorni | **Backup** → *Ripristina* sulla riga del giorno |
| Export JSON | il tuo computer | quando vuoi | **Amministrazione → Esporta** |

L'export non porta le credenziali degli atleti: ripristinarlo rigenera la
password di ognuno, quindi `POST /api/admin/restore` lo rifiuta con `409
credentials-missing` finché non si invia `resetCredentials: true` — e in quel caso
la risposta dice quanti accessi ha azzerato. Chi vuole una copia che si ripristina
senza toccare nessuno la esporta con `?credentials=1`, oppure usa lo storico o la
copia giornaliera, che le credenziali le portano dentro sigillate.

La copia giornaliera la scrive il servizio e non richiede secret. Il workflow
GitHub resta facoltativo: se lo si usa serve il secret
**`SUPABASE_BACKUP_PASSPHRASE`**, e senza quello il workflow si ferma prima di
scaricare dati in chiaro (comportamento voluto).
Per decifrare:

```bash
gpg --decrypt --output stato.json backup.json.gpg
```

Le copie contengono anche le impronte delle sessioni attive (dalla 3.5.3): non
sono token e non permettono di entrare, ma se preferisci non conservarle,
disconnetti tutti gli utenti prima di un export.

### Backup indipendenti cifrati

La procedura completa (strategia, destinazioni, chiavi e rotazione, RPO/RTO
proposti, separazione database/file/configurazione, ripristino QA isolato e
rollback, limiti e rischi residui) sta in
[BACKUP-INDIPENDENTE.md](BACKUP-INDIPENDENTE.md). In sintesi: `backup-kit.js` e
`scripts/independent-backup.js` creano un artefatto cifrato AES-256-GCM con
passphrase indipendente da Supabase e da `FC_SECRET_KEY`, tre sezioni verificate
singolarmente e controllo di coerenza fra allegati dell'archivio e file. La
destinazione già autorizzata è GitHub: il workflow `backup.yml` usa
`GET /api/ops/backup-bundle` (protetto da `BACKUP_TOKEN`) e i secret esistenti
`BACKUP_TOKEN` e `SUPABASE_BACKUP_PASSPHRASE`; conserva l'artifact 30 giorni, lo
verifica e lo ripristina in una cartella QA isolata. Nessun account nuovo è
stato creato; altre destinazioni sono opzioni con requisiti nel documento.
Nessun deploy in produzione è stato eseguito per questo giro: Render è sospeso.

### Snapshot manuale e ripristino

- **Backup → Crea copia adesso**: snapshot immediato con etichetta manuale.
- **Backup → Ripristina**: richiede la conferma `RIPRISTINA`; dopo il ripristino
  controlla sempre **Integrità** e la data in **Panoramica**.

---

## 8. Portare il progetto su un altro host

L'app è un container Docker che ascolta su `0.0.0.0:8080` e non ha dipendenze:
funziona identica su qualunque host che esegua un'immagine.

### Requisiti di qualunque host

- Container Docker con almeno **512 MB** di RAM (bastano ~80 MB in uso).
- HTTPS pubblico (serve per cookie `Secure`, webhook e service worker).
- Le variabili d'ambiente del capitolo 5.
- **Disco persistente** se non usi Supabase (`DATA_DIR`), altrimenti i dati
  spariscono a ogni riavvio.

### Docker su un VPS (Hetzner, Aruba, DigitalOcean…)

```bash
git clone https://github.com/quadrellif90-collab/fuel-coach.git
cd fuel-coach
cp .env.example .env      # compila le variabili
docker build -t fuel-coach .
docker run -d --name fuel-coach --restart unless-stopped \
  -p 127.0.0.1:8080:8080 --env-file .env fuel-coach
```

Davanti al container metti un reverse proxy con HTTPS (Caddy è il più breve):

```
fuel.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Imposta `PUBLIC_BASE_URL=https://fuel.example.com` perché il webhook Telegram
si registri da solo.

### Fly.io

```bash
fly launch --no-deploy --dockerfile Dockerfile   # crea fly.toml
fly secrets set SUPABASE_URL=... SUPABASE_SERVICE_KEY=... TZ=Europe/Rome
fly deploy
```

Nel `fly.toml` lascia la porta interna `8080` e aggiungi
`[env] PUBLIC_BASE_URL = "https://tuo-nome.fly.dev"`.

### Railway, Koyeb, Coolify

Collega il repository GitHub: riconoscono il `Dockerfile`, chiedi loro la porta
`8080` e inserisci le variabili d'ambiente. Su Railway aggiungi un **volume**
montato su `/app/data` se vuoi l'archivio a file.

### Render (quello di oggi), passo per passo

1. New → Web Service → repository GitHub → runtime **Docker**.
2. Porta `8080`, piano Free.
3. Environment: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `TZ=Europe/Rome`, più i
   canali che vuoi usare.
4. Deploy: a ogni push su `main` Render ricostruisce.
5. Dominio personalizzato: Settings → Custom Domain, poi imposta
   `PUBLIC_BASE_URL` con quell'indirizzo.

---

## 9. Cambiare database

Il codice parla con **PostgREST**, l'API REST che Supabase mette davanti a
Postgres. Ci sono tre strade, in ordine di semplicità.

### 1. Restare su Supabase (anche self-hosted)

Se cambi progetto Supabase basta sostituire `SUPABASE_URL` e
`SUPABASE_SERVICE_KEY` ed eseguire `supabase/schema.sql` nel nuovo progetto:
l'app crea da sola la riga iniziale con i dati dimostrativi. Nessuna modifica al
codice. Anche Supabase self-hosted (Docker Compose ufficiale) espone lo stesso
PostgREST: funziona identico, con `SUPABASE_URL` che punta al tuo Kong.

### 2. Postgres qualsiasi dietro PostgREST

Se hai già Postgres e vuoi tenerti l'app così com'è, metti davanti al database
un'istanza di PostgREST con la stessa struttura di due tabelle. Servono:

```sql
create table fuel_state (
  id integer primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table fuel_state_history (
  id bigserial primary key,
  snapshot jsonb not null,
  schema_version integer not null default 1,
  created_at timestamptz not null default now()
);
create index fuel_state_history_created_at_idx on fuel_state_history (created_at desc);
```

e un ruolo con permessi di lettura/scrittura sulle due tabelle. Poi
`SUPABASE_URL` diventa l'indirizzo di PostgREST e `SUPABASE_SERVICE_KEY` il suo
token. RLS non serve più (PostgREST non è esposto al browser), ma tieni la
porta chiusa: solo il server deve raggiungerla.

### 3. Postgres diretto (richiede una modifica al codice)

Se non vuoi PostgREST si sostituiscono le quattro funzioni che parlano con
Supabase, in `server.js`:

| Funzione | Cosa fa | Da riscrivere con |
|---|---|---|
| `sbLoad()` | legge la riga `id = 1` | `select data from fuel_state where id = 1` |
| `sbSave()` | scrive lo stato (upsert) | `insert ... on conflict (id) do update` |
| `sbSnapshot()` | inserisce e pota le copie | `insert` + `delete where created_at < ...` |
| `sbHistoryList()`, `sbHistoryGet()`, `sbHistoryInsert()` | storico dal pannello | query equivalenti |

In questo caso va aggiunta la dipendenza `pg` a `package.json` (oggi il
progetto non ne ha nessuna) e `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` diventano
`DATABASE_URL`. È l'unica modifica che tocca il codice: il resto è invariato.

### Archivio a file (solo prove)

Senza le due variabili Supabase lo stato vive in `DATA_DIR/state.json`. Va bene
in locale o su un host con disco persistente, **mai** su un container effimero:
a ogni riavvio si torna ai dati dimostrativi.

---

## 10. Sicurezza e dati personali

- Dati trattati: nomi, contatti, peso, composizione corporea, diario alimentare,
  idratazione, allenamenti, valutazioni fisiologiche, messaggi. Sono **dati
  sanitari**: trattali come tali (vedi `../PRIVACY.md` e la matrice
  [PROTEZIONE-DATI.md](PROTEZIONE-DATI.md)).
- Le tabelle Supabase hanno RLS attiva e **nessuna policy**: nessuno può leggere
  via Data API con la chiave anon (che il progetto non usa). L'unica chiave che
  circola è la `service_role`, solo nelle variabili del server.
- I token OAuth (Strava, Intervals.icu) e il token delle automazioni non
  arrivano mai al browser; il token delle automazioni è salvato come impronta
  SHA-256.
1. **Sessioni**: il token viaggia nel cookie `HttpOnly` e, per i browser che li
   bloccano, in un header `Authorization: Bearer`. Nell'archivio se ne conserva
   solo l'impronta SHA-256 (dalla 3.5.3), così i riavvii non chiudono gli
   accessi e le copie di sicurezza non contengono nulla di riutilizzabile.
- CSRF: controllo su `Origin`/`X-Forwarded-Host`/`Sec-Fetch-Site`.
- Rate limit: login (8 tentativi per 10 minuti per IP) e API (180 richieste al
  minuto).
- Webhook Telegram: firma `X-Telegram-Bot-Api-Secret-Token` obbligatoria.

### Cosa fare su Supabase (facoltativo ma consigliato)

1. Il trigger **"Automatically enable RLS on new tables"** è già attivo
   (`ensure_rls`, verificato): ogni nuova tabella nasce con RLS. Se un giorno
   ricrei il progetto, attivalo di nuovo da Database → Tables.
2. Settings → Network: valuta la restrizione degli indirizzi IP al server.
3. Valuta l'aggiornamento a **Postgres 17.12** proposto dalla dashboard (fermo
   il sito per qualche minuto: fallo in una finestra tranquilla).

---

## 11. Manutenzione periodica

| Quando | Cosa |
|---|---|
| A ogni deploy | apri **Panoramica**: versione attesa, archivio Supabase, errori "nessuno"; poi **Integrità** |
| Ogni settimana | controlla **Sessioni** (chi è collegato), **Registro** (azioni strane) |
| Ogni mese | esporta un JSON da **Amministrazione → Esporta**, verifica che il backup GitHub produca artefatti, svuota le sessioni vecchie |
| Ogni 3 mesi | cambia la password amministratore, verifica i secret su GitHub, controlla lo spazio Supabase (25 MB su 500 MB disponibili) |

---

## 12. Quando qualcosa non va

| Sintomo | Causa probabile | Rimedio |
|---|---|---|
| Pagina bianca o "Application loading" per 30–60 s | il servizio Render dorme | attendere; per evitarlo serve un piano a pagamento o un ping periodico |
| Tutti gli utenti sloggati dopo un deploy o una pausa | dalla 3.5.3 non accade più: le sessioni sono conservate come impronte nell'archivio | se capita, controlla che l'archivio sia scrivibile: con Supabase in errore le sessioni nuove non si salvano |
| Accesso bloccato, "archivio Supabase non pronto" | credenziali errate o tabella assente | **Panoramica** e pagina di accesso mostrano la causa; il pulsante apre il SQL Editor |
| "richiesta non autorizzata (CSRF)" | proxy con host diverso o cookies di terze parti | accedi dall'indirizzo pubblico, non da IP |
| Canali in ambra | mancano le variabili d'ambiente | vedi capitolo 6 |
| Il link di invito dice "non valido" | è scaduto, già usato o revocato (anche da un cambio password) | generane uno nuovo dalla scheda dell'atleta |
| Webhook Telegram "non registrato" | token assente o indirizzo pubblico sconosciuto | imposta `PUBLIC_BASE_URL` e premi *Registra il webhook* |
| Ricette con ingredienti "non in libreria" | archivio vecchio (risolto dalla 3.5.2 all'avvio) | riavvia il servizio; se resta, guarda **Integrità** |
| "troppe richieste: riprova tra poco" | rate limit API | alza il valore in **Impostazioni** |
| Errore 404 su `fuel_state` | tabella mai creata | esegui `supabase/schema.sql` |
| Molti errori Postgres `relation "supabase_migrations.schema_migrations" does not exist` | la dashboard interroga la tabella delle migrazioni della CLI, che il progetto non aveva | risolto: lo schema è stato creato e `supabase/schema.sql` ora lo include, così un nuovo progetto non lo ripete |

---

## 13. Limiti noti (da sapere, non sono guasti)

1. **Le sessioni sopravvivono ai riavvii** (dalla 3.5.3): nell'archivio c'è
   soltanto l'impronta SHA-256 del token, quindi un deploy o il risveglio di
   Render non chiudono più gli accessi e chi legge l'archivio non può usarle per
   entrare. Un ripristino di una copia di sicurezza non riattiva sessioni vecchie.
2. **Notifiche a app chiusa**: Web Push è pronto (VAPID nell'archivio, rotte
   `/api/push/*`, `sw.js`), insieme a email, Telegram e WhatsApp se attivati.
   La prova reale ad app chiusa su un browser supportato resta da fare; su
   iPhone il push arriva solo con l'app nella schermata Home (iOS 16.4+).
3. **Render Free**: 15 minuti di inattività → sospensione; primo accesso lento.
4. **Piano Supabase Free**: nessun backup automatico e progetto sospeso dopo
   lunghi periodi di inattività; i dati però sono anche nei backup dell'app.
5. **Strava**: richiede chiavi proprie e un dominio HTTPS; dal 1º giugno 2026
   creare l'applicazione richiede un abbonamento Strava attivo. Senza chiavi si
   importano file FIT/TCX/CSV.
6. **Garmin** ha un collegamento diretto con la **chiave personale** dell'atleta
   (Garmin Connect → Impostazioni → API personale, gratuita, valida 30–365
   giorni): l'atleta la incolla in Profilo → Connessioni e le attività arrivano
   ogni mezz'ora. Per i dati di salute (Body Battery, stress, SpO2, idratazione
   e, se presenti, ciclo mestruale) serve il consenso esplicito ai dati di salute:
   senza, si importano solo le attività. **Polar, COROS, Wahoo, Suunto e Zwift** si collegano tramite
   Intervals.icu, che non inoltra però le attività Strava. La chiave personale
   Garmin è di **sola lettura** per attività e salute: la seduta strutturata del
   calendario può partire direttamente verso Garmin, COROS o Suunto quando il
   collegamento lo consente (`POST /api/calendar/workout/send`), con l'esito e
   l'ultima sincronizzazione sulla seduta e senza cambiare la seduta originale;
   se il servizio rifiuta l'invio (per esempio una chiave Garmin in sola
   lettura) l'esito resta «non riuscita» con il motivo. Restano la via di
   Intervals.icu (calendario dell'atleta e, con *Upload planned workouts*,
   all'orologio Garmin) e il file ZWO. Per Suunto servono anche
   `SUUNTO_CLIENT_ID`, `SUUNTO_CLIENT_SECRET` e `SUUNTO_SUBSCRIPTION_KEY`
   (oppure le credenziali salvate dall'amministratore in Integrazioni, con la
   chiave di sottoscrizione APIZone).
7. **MyFitnessPal, Cronometer, Yazio**: nessuna API pubblica per i dati
   personali; si importa il CSV o si usa il token `POST /api/ingest`.

---

## 14. Salute, calendario e comunicazioni

### 14.1 Scheda Salute

L'atleta trova in **Salute** quattro sezioni; il coach le vede e le modifica
nella scheda atleta, linguetta **Salute**.

| Sezione | Chi scrive | Cosa contiene |
|---|---|---|
| Parametri | atleta e coach | peso, FC a riposo, pressione, HRV, saturazione, temperatura: storico, grafico, intervalli di riferimento |
| Esami | atleta e coach | referti con 25 analiti, intervalli per sesso ed età, segnalazione dei valori fuori range, PDF allegato |
| Visite | atleta e coach | data, tipo, medico, esito, allegato, prossimo controllo con promemoria |
| Infortuni | atleta e coach | distretto, diagnosi, trattamento, stato (attivo / in recupero / risolto), ritorno all'attività |

**Allegati**: vanno in un bucket Supabase privato (`fuel-attachments`, creato dal
server la prima volta che serve) e si leggono con un link firmato che scade dopo
60 secondi. Senza Supabase restano in `DATA_DIR/attachments` sul server. Limite
6 MB, solo PDF, JPG o PNG. I file **non** entrano nell'archivio JSON né
nell'esportazione dei dati: di loro si conservano solo i metadati.

**Import**: da Apple Health si esporta il file (Salute → profilo → *Esporta tutti
i dati sanitari*) e si sceglie `export.xml`; da Android si usa un CSV di Health
Connect con colonne tipo, data, valore. I valori importati si fondono per data e
non sovrascrivono quelli già inseriti a mano. Con **WHOOP** collegato (OAuth e
consenso ai dati di salute) arrivano recupero, HRV, FC a riposo, sonno, strain e
allenamenti con fonte `WHOOP` e data dell'ultima sincronizzazione; la revoca
ferma l'importazione. Con **Open Health Sync** collegato (indirizzo dell’istanza,
chiave API `ohs_sk_…` e, se serve, utente OHS) arrivano sonno, HRV, FC a riposo,
peso, composizione corporea, glicemia e allenamenti con fonte `Open Health
Sync`, data e data di sincronizzazione, rispettando il consenso per sorgente di
OHS e senza sovrascrivere i valori manuali; il webhook firmato è facoltativo e
non servono variabili d’ambiente. Con **Garmin Connect** collegato con la chiave
personale arrivano anche Body Battery, stress, SpO2, idratazione e, quando
presenti, i dati del ciclo mestruale con fonte `Garmin` e data dell’ultima
sincronizzazione, senza sovrascrivere i valori manuali; i dati mancanti restano
vuoti e la revoca della chiave ferma l’importazione.

### 14.2 Calendario

Il coach crea eventi (allenamento, gara, visita, scadenza, riabilitazione) per
uno, più atleti o tutti. Le ricorrenze sono giornaliera, settimanale con scelta
dei giorni e mensile con giorno del mese. Gli eventi compaiono all'atleta in
**Oggi** e **Piano** con il promemoria sul canale preferito.

| Promemoria | Quando parte | A chi |
|---|---|---|
| Allenamento o gara | un'ora prima | atleti dell'evento |
| Seduta lunga o gara | un avviso all'avvio; un sollecito dopo la fine solo se la seduta non è ancora segnata come fatta | atleti dell'evento |
| Scadenza visita o certificato | 30 giorni prima, poi ogni giorno fino alla data | coach |
| Riepilogo giornaliero | all'ora impostata (predefinito 07:30) | canali del coach |

Le fasi di seduta lunga e gara valgono nella loro finestra e non si ripetono per
la stessa persona e occorrenza. L'atleta segna come fatta una seduta da **Oggi** o
**Piano** (`POST /api/calendar/events/done`): la data chiusa è solo quella
dell'occorrenza, non tutta la ricorrenza. L'avviso in app nasce sempre prima dei
canali esterni: se uno di quelli non riesce, la copia resta. Per una gara l'avviso
cita il piano gara approvato della stessa data (titolo e versione), mai una bozza.

Lo staff può segnare una **giornata speciale** (malattia, infortunio, ferie,
viaggio, riposo o nota) per uno, più atleti o tutti (`POST
/api/calendar/special-days`): le sedute di allenamento coperte e ancora da fare
si spostano della durata del periodo dopo il periodo o si sospendono come
saltate, secondo la scelta; gare, sedute già fatte o saltate e atleti fuori
restano come sono, e pasti e piano non cambiano. `POST
/api/calendar/special-days/undo` annulla l’operazione rimettendo le sedute
com’erano; se nel frattempo il calendario è cambiato risponde `409
calendar-special-changed` senza toccare niente. L’atleta vede le giornate in
sola lettura in **Oggi** e **Piano**; chi non scrive gli allenamenti
(nutrizionista con la separazione dei compiti) riceve `403
training-role-required`.

Ogni **gara** ha una priorità: **A** (obiettivo), **B** (allenamento) o **C**
(partecipazione); senza scelta vale B. Si sceglie nell’evento gara del
calendario e nel piano gara della scheda gara; calendario, scheda gara, banner
dell’atleta e riepiloghi del coach (giornaliero e settimanale) mettono in
evidenza le gare A con ★ e distinguono quelle di contorno, senza cambiare il
piano di allenamento né la dieta.

Nel **calendario dello staff** il riquadro «Pianificato e svolto» confronta, per
il periodo in vista (giorno, settimana o mese) e per l’atleta scelto o per
tutti, le sedute di allenamento e il carico stimato (minuti × intensità del
carico, come nella fatica) pianificati con quelli segnati come fatti, saltati e
ancora da segnare, con lo scostamento rispetto alle sedute attese finora; lo
stesso confronto compare in sola lettura nella scheda «Settimana» dell’atleta e
nel riepilogo settimanale del coach (righe «Pianificato e svolto» e
«Scostamento»). Leggere il confronto non cambia il piano.

Nella scheda **Allenamenti** dell’atleta e del coach il riquadro «Analisi
dell’attività» legge un’attività importata e mostra giri e intervalli ripetuti,
tempo in zone, salite e decoupling aerobico (`activity-analysis.js`). I giri e
la traccia compatta (al massimo 300 punti) arrivano dai file FIT e TCX
conservati nell’attività; le sorgenti di solo riepilogo (CSV, sincronizzazioni
senza traccia) dichiarano cosa manca. Le zone vengono dai test dell’atleta
(FTP e FC di soglia); senza test o senza i canali necessari il valore resta
vuoto con la spiegazione. L’analisi è in sola lettura e non modifica
l’attività.

Lo stesso riquadro Allenamenti mostra i **migliori sforzi** (`best-efforts.js`):
per ogni sport e solo quando la traccia copre la durata o la distanza, i record
a tempo (da 5 secondi a 60 minuti: potenza media per il ciclismo, distanza
percorsa per la corsa, con l’altro dato come ripiego) e sulla distanza (da 400
metri a 42,2 km, tempo più rapido con la potenza media se presente), con data e
attività che li hanno prodotti. Ogni record porta all’attività originale
nell’analisi; senza traccia o con tracce troppo corte si dice cosa manca e
nessun valore viene inventato. Anche questa lettura non modifica le attività.

Sotto l’analisi, lo stesso riquadro segnala i **picchi impossibili di FC o GPS**
(`activity-fixes.js`): FC oltre 230 bpm o picco isolato fra i vicini, salto di
distanza oltre la velocità plausibile dello sport (50 km/h corsa, 120 ciclismo,
160 altro), distanza tornata indietro o velocità fuori scala. Il comando
«Escludi dai calcoli» azzera la FC o la velocità sospetta, riallinea il punto
GPS fuori traccia interpolandolo fra i vicini (o toglie l’eccesso dal punto in
poi se il salto resta) e mostra prima e dopo; «Annulla correzione» ripristina i
valori originali identici. La correzione la fanno l’atleta sulle proprie
attività e il coach o l’amministratore (`POST /api/activities/fix`, azione
`exclude` o `undo`, registro `activity.fix`); la sincronizzazione successiva non
riporta indietro la traccia corretta.

Lo stesso riquadro Allenamenti ha la **lettura della seduta con l’assistente**
(`POST /api/ai/session-reading`): con la chiave personale di chi guarda
(l’atleta sulle proprie attività, `403 ai-own-athlete` su quelle di un altro; lo
staff su quelle dell’atleta scelto) l’assistente produce una lettura breve della
seduta e tre domande su come è andata, ognuna legata a un campo del check-in
(`energy`, `sleepHours`, `adherence`, `soreness`, `restingHr`, `hrv`, `note`).
La lettura non salva niente, non tocca piano o carichi e il registro
`ai.session-reading` tiene solo conteggi. Le risposte scritte dall’atleta
compilano il check-in di oggi solo dopo la conferma (`confirmDialog`) e il
check-in si invia sempre a mano; lo staff vede lettura e domande in sola lettura.

Lo stesso riquadro mostra **meteo e vento** per le attività con traccia GPS
(`activity-weather.js`, `GET /api/activities/weather?athleteId=&activityId=`):
fonte pubblica Open-Meteo senza chiave, temperatura, condizioni, velocità e
direzione del vento all’ora di inizio. La richiesta esce con sole coordinate
arrotondate a due decimali, data e ora UTC (nessun dato di salute, nome o
identificativo) e la risposta resta in memoria sei ore senza salvare nulla.
L’import FIT/TCX e i servizi collegati (Strava, Garmin, Intervals.icu)
conservano posizione e istante di inizio quando il file o il servizio li
dichiarano; se mancano traccia GPS o data (o ora di inizio) il riquadro dice
cosa manca e non inventa valori.

### 14.3 Comunicazioni

Tre tipi (messaggio, promemoria, recap) e tre programmazioni: una volta,
ricorrente, a evento. I recap usano i dati reali dell'atleta (allenamenti,
calorie, acqua, peso, FC a riposo, HRV).

- **Coda**: ogni destinatario è una riga con stato (in coda, inviata, fallita),
  numero di tentativi ed errore. I tentativi distanziati sono 1, 5, 15, 60 e 240
  minuti, al massimo cinque.
- **Fasce di silenzio**: se l'invio cade nella fascia indicata dall'atleta, slitta
  alla fine della fascia.
- **Fallback**: l'app riceve sempre; se un canale esterno non è collegato, il
  messaggio resta in app e il motivo compare nel registro.
- **Trigger**: dopo un aggiornamento del diario, un'attività importata, un
  infortunio, una visita o un check-in.

### 14.3-bis Sfide di gruppo

Nella scheda **Gruppi** lo staff crea una sfida a tempo per un gruppo su
un’abitudine misurabile — idratazione, proteine, check-in o costanza — con
titolo, data di inizio e fine (massimo 90 giorni). La regola è dichiarata nella
sfida e la classifica si ricalcola leggendo l’archivio: per l’idratazione conta
i giorni in cui l’acqua raggiunge l’obiettivo dell’atleta, per le proteine i
giorni in cui il diario raggiunge l’obiettivo giornaliero, per la costanza i
giorni con almeno un pasto registrato e per il check-in i check-in registrati.
Conta solo il periodo della sfida fino a oggi. La classifica mostra solo nome e
punteggio (mai peso, sonno o frequenza cardiaca); per il check-in senza consenso
ai dati di salute il punteggio resta zero. L’atleta vede solo le sfide dei
propri gruppi nel Profilo; eliminare un gruppo elimina anche le sue sfide.
Rotte: `GET /api/challenges` (staff e atleta), `POST` e `DELETE` (solo staff).

### 14.3-ter Condivisione in sola lettura dei progressi

Dal Profilo dell'atleta si genera un link (o codice) a scadenza — 24 ore, 7 o 30
giorni — con le categorie scelte fra **peso**, **diario alimentare** e
**costanza**. La pagina pubblica è `progress.html` e legge
`/api/progress-share/<token>` senza sessione: mostra solo le categorie scelte,
non ha comandi di modifica (le scritture rispondono `405`) e smette subito di
valere alla revoca (`404`). Il peso esce solo con il consenso ai dati di salute
nella versione corrente; il diario comprende gli ultimi 14 giorni e la costanza
soli conteggi di giorni. Nell'archivio resta solo l'impronta SHA-256 del token;
al massimo 20 condivisioni attive per atleta, le scadute o revocate si potano
dopo 30 giorni. Rotte: `GET /api/progress-shares`, `POST /api/progress-shares` e
`DELETE /api/progress-shares` (solo atleta; lo staff riceve `403`). Un
ripristino dell'archivio azzera i link attivi, come per gli inviti.

### 14.3-quater Foto e video delle attività

Nella scheda **Allenamenti** (vista atleta e vista staff dell'atleta) l'atleta
allega foto (JPG, PNG o HEIC) e video (MP4, MOV o WEBM, fino a 6 MB) a una
propria attività con la rotta `POST /api/activities/media` (solo atleta; lo
staff riceve `403`). I file sono allegati protetti con `kind: 'activity-media'`
nello stesso archivio dei referti, visibili solo all'atleta e al suo staff con
link temporaneo; nome e coordinate sono sigillati a riposo. La posizione si
legge dal file (EXIF nelle foto JPEG, metadati ISO 6709 con `xyz` nei video) e
i file compaiono sulla mappa schematica dell'attività nei punti in cui sono
stati scattati; la traccia disegnata viene dalle coordinate dei file TCX/FIT.
L'archivio delle attività non cambia e il piano alimentare non viene toccato.
I video si leggono a pezzi (`Range`, `206`) dalla rotta protetta degli allegati.

### 14.3-quinquies Segmenti personali sui percorsi

Nella scheda **Allenamenti** (vista atleta e vista staff dell'atleta) l'atleta
crea segmenti personali da un tratto di una propria attività con traccia GPS con
`POST /api/segments` (solo atleta; lo staff riceve `403`), li legge con
`GET /api/segments` (per l'atleta solo i propri; lo staff con `athleteId`) e li
elimina con `DELETE /api/segments`. Il segmento conserva nome, attività di
origine, percorso e lunghezza nell'archivio dell'atleta (`athlete.segments`),
con nome e punti sigillati a riposo; i tempi sullo stesso percorso richiedono
ogni punto del percorso entro 40 metri dalla traccia dell'attività, in ordine.
Per ogni segmento il riquadro mostra miglior tempo, storico dei passaggi e una
heatmap schematica 8×8 delle uscite (attività distinte per cella, nessun
servizio esterno). I segmenti restano dell'atleta e visibili al suo staff,
senza classifiche pubbliche; non toccano piano alimentare né diario. Errori:
`400` per nome, tratto o traccia non validi o limite di 50 segmenti, `403` per
ruolo o proprietà, `404` per attività o segmento assenti, `409` archivio in
caricamento, `503` con ripristino; registro `segment.create`/`segment.delete`.

### 14.4 Lavoro periodico e sveglia

Il server elabora coda, promemoria, scadenze e riepilogo ogni minuto, purché sia
sveglio. Con Render Free il servizio dorme dopo 15 minuti di inattività.

**Misurato il 01/12/2026** (storia dei run di GitHub e scheda *Events* di Render):
le corse *pianificate* di `keepalive.yml` sono arrivate **una al giorno**
(21:32, 01:26, 19:12) invece di 144. Il cron di GitHub sveglia il servizio quando
parte, ma **non si può contare sulla sua puntualità**: GitHub dichiara che i job
pianificati vengono ritardati o scartati nei periodi di carico.

**Dal 04/12/2026 i trigger automatici sono stati tolti da tutti i workflow**: le
Actions sono bloccate da un problema di fatturazione e ogni corsa rifiutata mandava
un'email (la sveglia ogni dieci minuti erano ~144 email al giorno, più otto job a
ogni push). I file restano, si avviano a mano da Actions → Run workflow.

Sul sonno del servizio: la scheda *Events* di Render contiene **solo eventi di
deploy** (una decina nelle ultime 21 ore, tutti da push su `main`), nessuno
spegnimento registrato. I riavvii attribuiti all'inattività in una prima stesura
di questo documento erano quindi **deploy**, non risvegli: il sonno non è
dimostrato dai pannelli, e per misurarlo servono le tre cifre di `/opsz` qui
sotto.

- **già attivo**: il health check di Render interroga `/readyz` ogni pochi
  secondi. Da 4.17.11 anche quella sonda fa partire coda, promemoria, scadenze
  e riepilogo (al massimo un giro al minuto): il lavoro periodico non dipende
  più da chi chiama `/api/ping`;
- **consigliato**: un pinger esterno gratuito (cron-job.org, UptimeRobot) su
  `https://tuo-sito/api/ping` ogni 5 minuti, se vuoi una sveglia esplicita e
  indipendente dal health check di Render;
- **in alternativa**: il workflow `keepalive.yml` incluso, che chiama `/readyz`
  e, con `CRON_SECRET` su Render e nei secret GitHub, anche
  `POST /api/cron/tick` — si avvia **a mano** (Actions → Run workflow): non
  parte più da solo, perché ogni corsa rifiutata mandava un'email; il job è
  spento (`if: false`) finché il servizio Render resta sospeso, per riaccenderlo
  basta togliere quella riga;
- **unica garanzia**: istanza sempre accesa (piano a pagamento di Render).

La lacuna si vede da sola, con i campi in `GET /opsz` (pubblica):

| Campo | Cosa dice | Come si legge |
|---|---|---|
| `uptimeMinutes` | da quanti minuti è vivo il processo | se torna a zero **senza un deploy**, il servizio è stato sospeso e risvegliato |
| `probes` | quante chiamate a `/healthz`, `/readyz`, `/opsz`, `/api/ping` da quando è partito | con un pinger ogni 5 minuti `readyz` cresce di ~12 l'ora; se resta a zero, nessuno sveglia il servizio |
| `workMinutes` | età dell'ultimo giro di coda, promemoria e riepilogo concluso | se cresce oltre 25 minuti, il lavoro periodico non gira |
| `memory` | memoria dell'istanza: `rssMb` e `heapUsedMb` in MB, `thresholdMb` 256, `over` e `warning` | oltre la soglia dichiarata di 256 MB l'avviso dice quanto pesa il processo: riavviare o profilare prima che il contenitore finisca la memoria |

La prova automatica della memoria (`test/memory.test.js`, con il referto di
`test/memory-probe.js`) separa heap usato dopo GC, memoria esterna, memoria
nativa e capacità `heapTotal`; soglie, ragioni, riproduzione del falso allarme
RSS e limiti della misura sono in [PROVA-MEMORIA.md](PROVA-MEMORIA.md).

## 15. Integrazioni e cifratura

### 15.1 La chiave dei segreti

`FC_SECRET_KEY` su Render è **consigliata, non obbligatoria**: senza, la chiave
si ricava dalla chiave di servizio Supabase (vedi sotto) e la cifratura è attiva
dal primo avvio. Per impostarla una volta sola:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

La chiave sta fuori dal database, quindi un backup non basta a leggere le
credenziali. Cambiarla invalida i token esistenti: gli atleti devono ricollegare
i servizi. **Per ruotarla senza perdere i campi già cifrati** si imposta la
chiave nuova in `FC_SECRET_KEY` e la vecchia in `FC_SECRET_KEY_PREVIOUS` (anche
più di una, separate da virgola): il server sigilla con la corrente e apre con la
corrente o con le precedenti; i campi si riscrivono con la chiave nuova al
salvataggio successivo. La vecchia si toglie solo dopo aver verificato che
«Stato del sistema» non segnali campi non aperti. Vale per i dati sanitari
(`fieldcrypto.js`) e per i segreti (`secrets.js`): stessa chiave, stessa
rotazione.

**Ripiego automatico**: se `FC_SECRET_KEY` manca ma `SUPABASE_SERVICE_KEY` è
presente, la chiave viene derivata da quella (HKDF-SHA256, salt `fuel-coach`,
info `fc-secrets-v1`). La cifratura è quindi attiva dal primo avvio, senza un
passo manuale; `GET /api/connections` riporta `encryption.source = "derived"` e
`previousKeys`. Attenzione: ruotare la chiave di servizio Supabase invalida i
token salvati. Impostare `FC_SECRET_KEY` esplicita resta la scelta consigliata.

La matrice completa di dati, flussi, ruoli, cifratura, log, backup e strumenti AI
è in [PROTEZIONE-DATI.md](PROTEZIONE-DATI.md).

### 15.2 Chi configura cosa

| Operazione | Chi | Dove |
|---|---|---|
| Credenziali dell'applicazione (client id e secret) | amministratore | Integrazioni, oppure variabili d'ambiente |
| Autorizzazione del proprio account | atleta | Profilo → Connessioni |
| Istanza Open Health Sync (URL, chiave API, utente e webhook) | amministratore (istanza condivisa) oppure atleta (propria istanza) | Integrazioni, oppure `OPENHEALTHSYNC_BASE_URL` + `OPENHEALTHSYNC_API_KEY`; Profilo → Connessioni per l’istanza propria |
| Chiavi personali Edamam / Nutritionix | atleta | Profilo → Connessioni |
| Webhook Slack | atleta | Profilo → Connessioni |

Le variabili d'ambiente vincono sui valori salvati nell'archivio. I token non
lasciano mai il server: al browser arrivano solo stato e maschera della chiave.

### 15.3 Percorsi più semplici, in ordine

1. **Intervals.icu** — nessuna registrazione di app: l'atleta crea un account
   gratuito, copia la propria API key (Impostazioni → Developer Settings) e
   collega una volta sola. Intervals aggrega **Polar, COROS, Wahoo e Zwift**
   (Garmin oggi va collegato direttamente: vedi il punto 4) e restituisce anche
   HRV, FC a riposo e sonno. **Non** consegna le
   attività Strava tramite l'API: i termini di Strava non lo permettono (e la
   sua API Policy vieta gli intermediari). Resta il percorso più semplice per
   tutto il resto.
2. **Strava diretto** — `<https://www.strava.com/settings/api>`, scope minimo
   `activity:read`. Dal 1º giugno 2026 **creare un'applicazione Strava richiede
   un abbonamento Strava attivo**: il livello Standard serve fino a 10 atleti,
   oltre serve la revisione (Extended Access). Chi non ha l'abbonamento può
   importare i file FIT/TCX/CSV.
3. **Polar AccessLink** — gratuita e self-service: qualunque utente Polar Flow
   può creare il client API su `admin.polaraccesslink.com`; l'autorizzazione è
   per singolo atleta e i flussi sono già nel codice.
4. **Garmin Connect** — l'atleta usa la **chiave personale** del proprio account
   (livello «Personal», gratuito): si incolla in Profilo → Connessioni, viene
   validata subito e resta cifrata; legge solo i dati di quell'account (attività
   e dati di recupero: Body Battery, stress, SpO2, idratazione e, se presenti,
   ciclo mestruale) e scade dopo 30–365 giorni. **COROS** resta un programma partner con approvazione: il
   flusso è pronto nel codice e si attiva con le credenziali.
5. **WHOOP** — app di sviluppo gratuita sul WHOOP Developer Dashboard (fino a 10
   atleti senza approvazione), redirect registrato su
   `https://<dominio>/api/connections/callback?provider=whoop`; l'atleta collega
   il proprio account da Profilo → Connessioni e concede anche il consenso ai
   dati di salute. Recupero, HRV, FC a riposo, sonno, strain e allenamenti
   entrano nelle Misure salute con fonte `WHOOP` e data dell'ultima
   sincronizzazione, senza sovrascrivere i valori manuali.
6. **Open Health Sync** — l’amministratore configura **una volta** l’istanza
   condivisa da Integrazioni (indirizzo e chiave API `ohs_sk_…`) oppure con
   `OPENHEALTHSYNC_BASE_URL` e `OPENHEALTHSYNC_API_KEY`: ogni atleta preme
   «Collega», concede il consenso e non deve costruire né indicare un server.
   L’utente OHS si riconosce dall’`external_ref` uguale all’identificativo
   dell’atleta (o dall’unico utente dell’istanza). Resta possibile indicare una
   propria istanza con indirizzo, chiave API e utente, e registrare il webhook
   firmato (permesso `webhooks:write`) o incollare il segreto `whsec_…`.
   La pagina Integrazioni dello staff elenca le integrazioni disponibili con lo
   stato sul server (`pronta`, `istanza condivisa pronta`, `da configurare` o
   `chiave personale dell’atleta`).
7. **Nutrizione online** — facoltativa: Open Food Facts, libreria italiana e
   USDA (chiave gratuita) funzionano senza chiavi e sono il percorso normale.
   Dei servizi aggiuntivi, **FatSecret Basic è gratuito** (5.000 chiamate al
   giorno, dati USA, richiede l'approvazione del caso d'uso), mentre **Edamam**
   (14 $/mese dopo 30 giorni) e **Nutritionix** (prova fino a 2 utenti, poi
   499 $/mese) sono a pagamento: il pannello Connessioni lo dichiara accanto a
   ciascuno.

**Perché non un servizio che fa OAuth al posto nostro**: gli aggregatori
commerciali (Terra, Rook, Junction, Spike) tolgono le registrazioni per-provider,
ma costano per atleta collegato, aggiungono un altro responsabile del
trattamento da dichiarare (`../PRIVACY.md`) e non risolvono Strava, che vieta
esplicitamente di ri-esporre i propri dati tramite intermediari.

### 15.4 Cosa non è possibile, e perché

- **HealthKit** nativo: una PWA non può chiamarlo. Si usa l'export XML.
- **Google Fit / Health Connect** diretti: si usa un export CSV.
- **Garmin ufficiale senza programma partner**: le librerie non ufficiali non
  vanno usate in produzione.
- **Push notification a app chiusa**: richiedono un server push (VAPID). Qui le
  notifiche sono in-app; per l'app chiusa si usano email, Telegram e WhatsApp.

---

## 16. Riferimenti

- `../README.md` — struttura, funzioni, API
- `../SECURITY.md` — ruoli, permessi, segreti, checklist
- `../PRIVACY.md` — dati trattati e servizi esterni
- `PROTEZIONE-DATI.md` — matrice dei dati e dei flussi, ruoli, cifratura, log, backup, AI
- `../CHANGELOG.md` — cosa è cambiato in ogni versione
- `supabase/schema.sql` — le due tabelle e l'indice dello storico


### 14.5 Radar dei profili

Nella scheda atleta del coach c'è la linguetta **Radar**; l'atleta lo trova in
**Salute**. Quattro viste:

| Preset | Assi | Da dove arrivano i dati |
|---|---|---|
| Endurance | VO2max, soglia W/kg, efficienza, recupero, carico settimanale, costanza | test di endurance, FC a riposo, attività sincronizzate |
| Composizione | peso, massa grassa, massa magra, idratazione, FFMI, angolo di fase | misurazioni e bioimpedenziometria |
| Salute | saturazione, FC a riposo, HRV, sonno, ferritina, vitamina D | parametri, benessere dalle integrazioni, esami del sangue |
| Nutrizione | aderenza, proteine e carboidrati per kg, acqua, energia | diario degli ultimi 7 giorni e check-in |

Ogni asse è normalizzato 0–100 su un intervallo di riferimento: un VO2max di 65
e una ferritina di 45 stanno sullo stesso disegno senza mentire. Gli assi
"invertiti" (FC a riposo, massa grassa) premiano il valore più basso.

**Confronto**: con *Misurazione precedente* si sovrappone l'ultima rilevazione
precedente; il coach può scegliere anche *Un altro atleta*. La tabella riporta i
valori grezzi, il punteggio e la differenza per asse.

**Assi senza dati**: il radar non inventa. L'asse resta al centro, il profilo è
dichiarato parziale e il suggerimento dice quale dato manca (per esempio "servono
un test di endurance e la FC a riposo").


## Rilascio 4.10.0: copie dei piani e schema v13

Le versioni del piano si registrano da Atleta → Piano, con una motivazione.
Fotografano lo stato salvato: una bozza non ancora salvata viene rifiutata.
La registrazione non ripristina né modifica automaticamente la settimana.
Il primo accesso si verifica da Piano oppure dal pannello Invito, senza
creare link o sessioni. Le istruzioni di benvenuto si modificano da Piano.

La migrazione v12 → v13 è additiva. Per tornare a un server precedente che
non conosce lo schema 13 serve prima un ripristino controllato della copia
pre-rilascio; non forzare la versione dello schema nel JSON. La copia 45,
creata prima del rilascio, conserva l’archivio nello schema 12.


## Rilascio 4.11.0: affidabilità e dati sul dispositivo

`BACKUP_TOKEN` è una credenziale tecnica distinta dalle password personali,
configurata sia su Render sia nei GitHub Repository Secrets. Autorizza soltanto
il download dello snapshot e la ricevuta dell'esito; proteggerla come un backup.
Il workflow cifra AES-256, carica e riscarica l'artefatto, lo decifra in un runner
e avvia un ripristino locale senza collegamenti esterni. Solo dopo registra la
ricevuta. Conservazione: sette giorni; nessun dato in chiaro negli artefatti.

Sonde: `/healthz` controlla il processo; `/readyz` risponde 503 se l'archivio
non è utilizzabile; `/opsz` richiede anche un lavoro periodico concluso da meno
di 25 minuti e almeno una protezione recente dei dati. Nessuna sonda pubblica
contiene dati personali.
Dalla 4.13.0 il lavoro periodico vale se è girato **nel processo** (ogni minuto,
con il primo giro subito dopo l'avvio) oppure se è arrivata la sveglia esterna:
i job pianificati di GitHub possono ritardare di ore, quindi non sono più
l'unica prova.
Dalla 4.13.1 il **backup cifrato fuori sede è obbligatorio**: la copia di
ripristino nell'archivio non protegge dalla perdita dell'archivio e non tiene
più verde la sonda. La soglia è tollerante — 72 ore — per assorbire i ritardi
dei job pianificati e un fine settimana senza manutenzione: entro 72 ore `ok`
resta vero, oltre `ok` diventa falso anche se cron e archivio sono sani. La
sonda pubblica `backup` (entro 72 ore), `backupRecent` (entro 36 ore),
`backupHours` (età in ore, `null` se non è mai stato fatto), `snapshot`
(informativo, copia nell'archivio meno di 6 ore), `cron`, `ready` e `ok`.
Un backup mai fatto (`backupHours: null`) è un allarme, non un valore neutro.

I job pianificati di GitHub sono **best-effort**: possono ritardare sotto carico
e, se il carico è alto, i run in coda possono essere scartati senza lasciare
traccia né email. Dal 04/12/2026 i workflow **non partono più da soli** (ogni
corsa rifiutata per la fatturazione mandava un'email): si avviano a mano da
Actions → Run workflow. Per una sveglia garantita serve uno scheduler esterno
gratuito (cron-job.org, UptimeRobot) su `/api/ping` ogni cinque minuti.
Il monitor del servizio deve usare `/readyz`; un secondo monitor usa `/opsz`.

Dal 5.200.0 il monitoraggio esterno è nel repository: `monitor.js`,
`scripts/monitor-external.js` e `.github/workflows/monitor.yml` (avvio a mano)
leggono solo `/healthz`, `/readyz` e `/opsz`, rilevano disponibilità, lavoro
periodico fermo, backup mancante o vecchio, deploy non allineato, riavvio
inatteso e, se richiesto, l'esito del workflow di backup, e mandano avvisi
senza dati personali né segreti. Configurazione, codici di avviso, soglie,
deduplica, proposta per lo scheduler (in attesa di approvazione) e limiti sono
in [MONITORAGGIO-ESTERNO.md](MONITORAGGIO-ESTERNO.md). I monitor UptimeRobot
storici qui sotto non sono stati modificati né verificati in questo giro; nulla
è stato attivato in produzione.

Nel browser persistono interfaccia, preferenze e, per l'atleta, l'ultima copia
cifrata dello stato con la coda offline cifrata. Le API non vanno in Cache
Storage; il logout pulisce copia, coda e chiave e avvisa le altre schede. Il
bearer di ripiego dura nella sessione della scheda; il cookie rimane HttpOnly.

Eliminazioni e sostituzioni di allegati registrano prima una coda persistente,
poi cancellano i byte. Un fallimento dello storage rimane in coda e viene
ritentato dal lavoro periodico. Link firmati già emessi scadono entro 60 secondi.
I backup mantengono i dati per il periodo di conservazione previsto.


Stato verificato il 29/11/2026: monitor UptimeRobot 804845827 su `/readyz`
e 804847878 su `/opsz`, entrambi UP, cinque minuti e contatto email attivo.
Backup e Keepalive GitHub verificati sulla fonte `c491260` (ricevute nel WORKLOG).
La copia pre-schema14 è la **47**, schema13, 29/11/2026 14:41:55 UTC. Per un
ritorno a codice precedente serve un ripristino controllato: non abbassare
manualmente il numero dello schema. Le chiavi di cifratura esterne restano
necessarie per recuperare token e segreti TOTP, anche quando il JSON è integro.


## Centro assistenza: contatti e richieste

Il **centro assistenza** si apre dal menu dello staff (voce **Assistenza**) e, per
l'atleta, dal Profilo. Contiene le FAQ brevi divise per ruolo nelle cinque
categorie (accesso, diario, notifiche, backup, privacy), ricercabili e
richiudibili; se non ce ne sono per il ruolo la schermata lo dice.

L'**amministratore** imposta i contatti di assistenza dallo stesso centro
assistenza: email, telefono, link (`https://` o `http://`), orari e nota. I
campi vuoti si tolgono lasciandoli vuoti; un'email, un telefono o un link non
valido non entra. I contatti sono visibili a tutto lo staff e agli atleti; se
mancano, la schermata dice che nessun contatto è configurato. Li salva solo
l'amministratore (`PUT /api/support/contacts`).

Le **richieste** le invia l'atleta o lo staff con categoria, descrizione e un
consenso facoltativo ai soli dati tecnici (versione dell'app, browser schermo
e sezione; mai peso, sonno, HRV o altri dati di salute). Le vedono chi le
invia e lo staff autorizzato (coach, nutrizionista, nutricoach,
amministratore); l'atleta vede solo le proprie. Lo staff autorizzato le segna
come **Chiuse** o le riapre (`PATCH /api/support/requests`), mentre il mittente
ne vede lo stato. Le richieste stanno in `state.support` e vengono rimosse
quando l'atleta viene cancellato; il registro annota `support.request-create`,
`support.request-status` e `support.contacts` senza il testo della richiesta.
Il canale umano, la persona responsabile e il tempo di risposta promesso
restano decisioni del titolare (attività 30 del backlog): il centro assistenza
li rende visibili quando configurati nei contatti, non li inventa.

## 4.12.0: diario, gara e pilota

Inbox riunisce richieste aperte, messaggi, controlli in scadenza, errori noti
nelle connessioni e dati mancanti. Sono segnalazioni operative, non diagnosi.
Apri la scheda per decisione settimanale e approvazione del piano gara.
Ogni modifica a un piano gara richiede una nuova approvazione; la versione
attesa impedisce di sovrascrivere una modifica concorrente. Storico: dieci copie.

Preferiti, piani gara, revisioni e feedback volontari sono campi del server:
un vecchio client non li cancella salvando la sua copia. I nuovi invii del
diario usano una chiave di operazione per evitare duplicati dopo errori di rete.

La copia e la coda offline sono attive di serie per l'atleta e si possono
disattivare dal Diario. Senza rete, piano di oggi, diario, check-in e gara si
aprono dall'ultima copia cifrata e si compilano; al ritorno della rete le voci
partono una volta sola. Limite 100 invii e 30 giorni, cifratura AES-GCM, chiave
in IndexedDB come `CryptoKey` non estraibile (ripiego locale se IndexedDB non è
disponibile) e vincolo all'account. Il lock fra schede e il `clientId` per
operazione evitano doppioni; il server riconosce anche check-in, diario esterno
e gara già registrati. Una sessione scaduta non perde copia o coda. Non protegge
da un dispositivo o browser già compromesso. Se un invio è rifiutato, resta
visibile come in attesa: correggere il problema oppure eliminare
consapevolmente la coda. Il logout elimina copia, coda e chiave.

Il piano scaricato per gara è un file in chiaro richiesto dall'utente: va
conservato e cancellato da lui. Per il pilota vedere `PILOT.md`; non ci sono
pagamenti, utenti reclutati o promesse commerciali attivati automaticamente.


Ricevute 4.12.0: fonte `3cae4ec`, CI Chromium/WebKit verde e backup con ripristino
verificato. Render ora usa **`/readyz`** come health check di avvio; `/healthz`
resta disponibile come liveness. La vecchia mail di build fallita sul commit
`94c08c9` riguarda lo script mancante nel Dockerfile della prima 4.11.0, già
corretto: non descrive lo stato corrente. Il test `docker-contract.test.js`
impedisce di dimenticare i file del controllo sintassi e dell'HTML nell'immagine.
Copia pre-schema15: **50**, schema14, 29/11/2026 15:21:29 UTC.
