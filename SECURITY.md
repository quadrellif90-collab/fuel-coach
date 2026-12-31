# Sicurezza

Fuel Coach tratta dati relativi alla salute (peso, composizione corporea, sonno,
energia, aderenza al piano). Vanno protetti come dati particolari.

## Segnalare un difetto di sicurezza

Il recapito si sceglie dal pannello **Sistema → Contatto di sicurezza** — lo
salva solo l'amministratore, nell'archivio — oppure con `SECURITY_CONTACT` fra
le variabili del servizio (la variabile resta il ripiego quando nell'archivio
non c'è): `mailto:qualcuno@dominio.it` oppure un indirizzo `https://`. Il server
lo pubblica in `/.well-known/security.txt`, nel formato di RFC 9116: chi trova
un difetto sa a chi scrivere senza doverlo cercare. Finché non c'è un recapito
il file **non inventa** un indirizzo: al posto di `Contact` mette un commento, e
la scheda **Sistema** dice «Contatto di sicurezza: non configurato». La scadenza
(`Expires`) si sposta da sola di un anno a ogni richiesta, quindi non va
aggiornata a mano.

Nessuna issue pubblica con i dettagli del difetto: si scrive al recapito qui
sopra. Indica cosa hai osservato, come riprodurlo e quale dato era esposto.
Nessuna credenziale reale in una segnalazione: bastano i passi per riprodurre il
problema.

## Ruoli e permessi

Cinque ruoli, definiti in `access.js` e verificati dal server su ogni richiesta:

- `admin` — titolare dell'installazione: utenti, sessioni, backup, ripristino,
  impostazioni, manutenzione, registro. Unico ruolo che può ripristinare i dati
  dimostrativi e leggere il registro delle operazioni.
- `coach` — **allenamento**: calendario e sedute, carico di ogni giorno
  (`training:write`, `training:loads`), periodizzazione e obiettivo peso
  (`periodization:write`, `weight-goal:write`), valutazioni fisiologiche e test
  (`tests:write`), attività sincronizzate con la decisione sul piano
  (`activities:review`), atleti, gruppi e messaggi. Non scrive la dieta: schemi,
  alimenti, ricette, base calorica, allergeni, dati di salute e dieta del giorno
  sono del nutrizionista. Non può accedere a `/api/admin/*` né cambiare la
  password dell'amministratore.
- `nutrizionista` — **dieta e salute**: schemi, alimenti, ricette, base calorica,
  predefiniti per carico, allergeni, dieta del giorno, menù ideale (a un giorno,
  alla settimana o al mese), dati di salute, test e report. Non assegna le sedute
  né decide i carichi, e non entra in Amministrazione.
- `nutricoach` — le due metà insieme, senza essere limitato dalla separazione dei
  compiti; non entra in Amministrazione.
- `atleta` — solo i propri dati: settimana, check-in, diario, idratazione,
  messaggi, ricette personali, canali di notifica e integrazioni personali.
  Può cercare nel database alimentare per registrare un pasto, ma non modificare
  la libreria del nutrizionista né leggere le valutazioni inserite dallo staff
  (solo consultarle).

La verifica avviene sempre lato server. Il client riceve i permessi solo per
nascondere ciò che non compete: non è una difesa.

## Password di coach e amministratore

Le password iniziali provengono dalle variabili COACH_PASSWORD e ADMIN_PASSWORD,
oppure sono generate casualmente e mostrate solo nei log privati. Non sono
pubbliche. Sono salvate come hash scrypt con salt casuale.

**Recupero.** Se entrambe sono dimenticate, `POST /api/ops/reset-passwords` con
l'intestazione `x-backup-token` e il corpo `{"confirm":"RESET"}` rigenera la
password dell'amministratore (e allinea la credenziale storica `coach`), chiude le
sessioni e la restituisce **una sola volta** nella risposta, registrando
`ops.password-reset` senza il valore. Con `"email":true` invece **non genera la
password**: crea un link monouso di trenta minuti (`#reset-admin=…`, solo
l'impronta SHA-256 nell'archivio) e lo manda a `RECOVERY_EMAIL`; il link si
consuma una volta con `POST /api/admin-reset` e chi apre la pagina sceglie la
password nuova. Nessuna password passa per la posta. Il token di backup è quindi
una credenziale di ripristino: vale come quella dell'amministratore e va ruotata se
esce, tenuta solo su Render e nei segreti di GitHub. La procedura operativa è in
`RUNBOOK.md`; il workflow `Reimposta password` la esegue e lascia l'indirizzo
mascherato (mai la password) nel riepilogo del proprio run.

Il cambio dall’app (o il reset coach eseguito dall’amministratore) prevale
sulle variabili anche dopo un deploy. Le variabili continuano ad aggiornare
solo credenziali ancora iniziali o da ambiente. Dopo un cambio dall’app,
ruotare una variabile non recupera un accesso perso: usare un amministratore
ancora autorizzato o una procedura controllata di ripristino dell’archivio.
Il cambio amministratore richiede sempre la password attuale.

## Protezione CSRF

Le richieste che modificano lo stato devono arrivare dalla pagina dell'app. Il
server le accetta quando una di queste condizioni è vera:

- è presente `X-Requested-With` (lo imposta il nostro client; un modulo di un
  altro sito non può aggiungere header personalizzati senza un preflight CORS,
  che il server non concede);
- il browser dichiara `Sec-Fetch-Site: same-origin`;
- l'host dell'`Origin` coincide con `Host` oppure con `X-Forwarded-Host`,
  confrontato sul nome host, senza distinzione fra maiuscole e minuscole e
  ignorando la porta. Serve perché dietro un proxy (Render, Cloud Run,
  l'anteprima) l'header `Host` può essere quello interno al servizio.

Le richieste `GET`, `HEAD` e `OPTIONS` non sono soggette al controllo. Quando
una richiesta viene rifiutata, il server scrive nei log l'origine ricevuta e
gli host confrontati, senza dati personali.

## Canali esterni e webhook

- **Telegram**: l'endpoint `/api/channels/telegram/webhook` accetta solo richieste
  con `X-Telegram-Bot-Api-Secret-Token` uguale al segreto del server; senza
  corrispondenza risponde 403 e non tocca l'archivio. Se `TELEGRAM_WEBHOOK_SECRET`
  non è impostata, il server ne genera una casuale per processo (mai un valore
  deterministico ricavabile dal codice). Il codice di collegamento
  è casuale, scade in 15 minuti e viene cancellato al primo uso. La
  registrazione del webhook (`POST /api/admin/channels/telegram-webhook`) è
  riservata all'amministratore, accetta solo indirizzi `https` e ricava
  l'indirizzo pubblico dalle intestazioni del proxy, non da un valore inviato
  dall'utente.
- **WhatsApp**: la challenge GET usa `WHATSAPP_VERIFY_TOKEN`; ogni POST verifica
  `X-Hub-Signature-256` con HMAC-SHA256 sul corpo grezzo usando il distinto
  `WHATSAPP_APP_SECRET`, con confronto a tempo costante prima del parsing JSON o
  di qualsiasi modifica all'archivio. Se manca uno dei due segreti risponde 503;
  firma assente o non valida risponde 403 senza mutare lo stato.
- **Invio**: le chiavi vivono solo nelle variabili d'ambiente. Il browser vede
  soltanto quali canali sono configurati, mai i valori.
- **Dati dei contatti**: email, numero WhatsApp e identificativo della chat
  Telegram sono trattati come dati personali (vedi `PRIVACY.md`) e non escono
  dalle risposte destinate al legittimo proprietario.
- **Token per automazioni**: `/api/ingest` autentica con un Bearer personale,
  salvato come impronta SHA-256. Il token in chiaro non è recuperabile
  dall'archivio; revocarlo è immediato dalla schermata dedicata.
- **Accessi per assistenti (MCP)**: `/api/mcp` autentica con un Bearer
  dell'accesso, salvato come impronta SHA-256; ogni accesso ha solo gli scope
  scelti, sceglie una scadenza (30, 90 o 365 giorni), si revoca o si ruota
  subito (`401`) e vede solo i dati dell'atleta a cui appartiene. Le scritture
  sono richieste e si applicano solo dopo la conferma dell'atleta; ogni richiesta
  e ogni scrittura confermata porta nel registro il nome dell'accesso che l'ha
  chiesta. Il token in chiaro si vede una sola volta e non esce con `/api/state`.
- **Inviti agli atleti**: il link contiene un token casuale di 32 byte; nello
  stato è conservata solo l'impronta SHA-256, quindi un archivio o un backup
  rubato non permette di risalire al link. Il token scade dopo 72 ore, si usa
  una sola volta, tollera al massimo 10 tentativi di password e viene revocato
  dal coach, da un cambio password o dall'eliminazione dell'atleta. Il link è
  restituito solo a chi lo ha generato, mai all'atleta nella pagina pubblica.

## Colori del sito

La tavolozza è configurabile solo dall'amministratore e solo con colori
esadecimali validi (`/^\s*#[0-9a-f]{6}\s*$/i`). Il tema viene ricalcolato lato
client con contrasti verificati, quindi una scelta infelice non rende il testo
illeggibile. Nessun valore del tema viene interpolato in HTML senza escaping.

## Regole per i segreti

- Le chiavi non vanno mai nei file del repository, né nei messaggi, né nel sito.
- `SUPABASE_SERVICE_KEY` esiste solo come variabile d'ambiente del server.
- `RESEND_API_KEY`, `EMAIL_FROM`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`,
  `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`,
  `WHATSAPP_APP_SECRET`,
  `USDA_API_KEY`, `STRAVA_CLIENT_SECRET`, `STRAVA_CLIENT_ID`,
  `STRAVA_REDIRECT_URI` e le altre chiavi seguono la stessa regola.
- I token delle integrazioni (Strava, Intervals.icu, Garmin, Polar, COROS) sono
  conservati nello stato dell'atleta, sigillati con AES-256-GCM, e filtrati da
  ogni risposta al client; i token dei provider senza connettore (Wahoo,
  TrainingPeaks) non vengono più accettati né conservati. La chiave personale di
  Intervals.icu si usa anche per pubblicare una seduta pianificata sul calendario
  dell'atleta (`POST /api/calendar/intervals`): l'evento porta solo titolo, data,
  durata, carico e i passi della seduta, e la chiave non esce dal server.
- `.env` è escluso da `.gitignore`; `.env.example` contiene solo nomi di variabili.
- Se una chiave viene esposta, va ruotata subito dal provider: rimuoverla dal
  commit non basta, resta nella storia di git.

## Controlli prima di ogni commit e deploy

1. `git diff` letto per intero: nessun file di dati (`data/`, `state.json`), nessun `.env`.
2. Scansione dei segreti (la esegue la build di Render, vedi `Dockerfile`, e il workflow `.github/workflows/ci.yml` quando lo si avvia a mano).
3. Nessun dato personale reale nei dataset dimostrativi.
4. Endpoint modificati rivisti per ruolo, validazione dell'input ed escaping dell'output.
5. `SUPABASE_SERVICE_KEY` usata solo lato server; RLS attiva sulle tabelle.
6. CI verde su tutte le versioni di Node previste.
7. Nessuna rotta `/api/admin/*` raggiungibile senza ruolo `admin`: il controllo è
   in testa al blocco, prima di ogni singolo endpoint.
8. Il registro delle operazioni non contiene password, token o dati sanitari.
9. I backup destinati agli artefatti GitHub sono cifrati prima dell'upload; la
   passphrase è un secret separato e non viene registrata nel repository.
10. Il rate limiting protegge sia il login sia la configurazione iniziale admin;
    su Render l'indirizzo si ricava da `CF-Connecting-IP`, non da X-Forwarded-For.
11. Il service worker non conserva risposte API o dati sensibili in cache.
12. Le rotte che scrivono dati sanitari (`/api/checkin`, `/api/athlete-tests`,
    `/api/messages`, `/api/channels/*`, `/api/ingest`) verificano ruolo e
    proprietà dell'atleta prima di toccare l'archivio.
13. Le valutazioni fisiologiche si inseriscono solo con `tests:write` (coach,
    nutrizionista, nutricoach o amministratore); obiettivo peso e periodizzazione
    richiedono `weight-goal:write` e `periodization:write` (coach, nutricoach o
    amministratore), la dieta `plans:write` (nutrizionista, nutricoach o
    amministratore).
14. I webhook verificano il segreto prima di leggere il corpo della richiesta.

## Registro delle operazioni

Le ultime 500 azioni (accessi, password, ripristini, impostazioni, pulizie) sono
conservate nell'archivio con esito, ruolo, indirizzo IP e bersaglio. Le voci sono
visibili solo all'amministratore. Il registro non contiene password né contenuti
di messaggi: solo l'azione e il suo oggetto.

## Punto di ritorno

Prima di ogni rilascio: commit su `main`, branch `release/<versione>` puntato allo
stesso commit e pushato, voce in `CHANGELOG.md`. Le versioni precedenti restano
recuperabili da quel branch.

## Cosa questo repository non garantisce

Non è una certificazione GDPR né una valutazione d'impatto. Titolare del
trattamento, basi giuridiche, informativa e consenso restano a carico di chi
gestisce i dati degli atleti.

---

## Credenziali dei servizi esterni (4.0.0)

### Cifratura a riposo

Token OAuth, chiavi personali dei servizi nutrizionali, webhook Slack e
credenziali delle applicazioni si salvano **solo cifrati**: AES-256-GCM, IV
casuale per ogni valore, tag di autenticazione incluso (`secrets.js`). Il
formato è autodescrittivo (`fc1:iv:tag:dati`), quindi i valori vecchi restano
leggibili durante una rotazione.

- La chiave sta in `FC_SECRET_KEY`, **fuori dal database**: chi legge un backup
  non può leggere i segreti.
- Se la chiave manca, il collegamento viene **rifiutato** con un messaggio
  esplicito. Non esiste un percorso che salvi un token in chiaro.
- Cambiare la chiave invalida i token esistenti: gli atleti devono ricollegare i
  servizi. `secrets.status()` dice sempre se la chiave è configurata.

### Cosa non lascia mai il server

| Dato | Nel browser |
|---|---|
| token di accesso e refresh OAuth | assenti |
| segreto dei token OAuth 1.0a | assenti |
| chiavi Edamam, Nutritionix, FatSecret | solo maschera (`••••abcd`) |
| credenziali delle applicazioni | assenti (`providers` rimosso dallo stato) |
| imprinting dei token personali (`ingest`) | assenti |
| imprinting degli accessi per assistenti (`assistantAccesses`) | assenti |
| byte degli allegati | solo link firmati a 60 secondi |

`sanitizeStateForClient()` rimuove ogni campo che comincia per `sealed` o che
contiene `token`, `secret`, `hash`, `key`, `password`; l'esportazione
dell'atleta fa la stessa pulizia.

### Scope OAuth e minimo privilegio

| Provider | Scope richiesto | Note |
|---|---|---|
| Strava | `activity:read` | sola lettura delle attività |
| Polar AccessLink | `accesslink.read_all` | unica opzione prevista dall'API |
| COROS | `read` | accesso partner |
| Garmin Connect | chiave personale (Personal API) | sola lettura dei propri dati, valida 30–365 giorni |
| FatSecret | OAuth 1.0a | accesso al proprio account |

Nessun servizio riceve scope di scrittura. La revoca cancella il token
dall'archivio e, dove il fornitore lo espone (Strava), chiama anche l'endpoint di
revoca.

### Registro degli accessi sanitari

Ogni lettura o scrittura di dati sanitari passa da `appendAudit` con azione
`health.*` (lettura del riepilogo, misurazione, referto, visita, infortunio,
allegato, esportazione). Il registro contiene azione, ruolo, bersaglio, IP e un
riassunto: **mai** i valori clinici.

### Diritto all'oblio

`POST /api/me/erasure` (con conferma scritta `CANCELLA`) cancella profilo,
diario, misure, esami, visite, infortuni, allegati e notifiche, revoca i
collegamenti dove tecnicamente possibile, chiude le sessioni dell'atleta e
rimuove i suoi eventi dal calendario. Per i dati già consegnati a Garmin o
Strava la cancellazione va chiesta nei loro account: è indicato nella risposta.

### Superficie di attacco aggiunta

- Il callback OAuth (`GET /api/connections/callback`) è pubblico per necessità:
  è protetto da uno `state` monouso di 10 minuti legato all'atleta, e non accetta
  altro che codici e token del fornitore.
- `/api/attachments/:id` verifica ruolo e appartenenza prima di firmare il link.
- `/api/cron/tick` richiede `CRON_SECRET` nell'header `x-cron-secret`.
- I formati degli allegati sono un elenco chiuso (PDF, JPG, PNG) con limite 6 MB.
- Il rate limit globale (180 richieste al minuto per IP) copre anche le rotte
  nuove.
- `GET /api/calendar/<token>.ics` è pubblico per necessità (i calendari dei
  telefoni non fanno login): è protetto da un token personale di 36 caratteri
  esadecimali, conservato solo come impronta SHA-256, rigenerabile e revocabile.
  Un token malformato e uno sconosciuto rispondono **lo stesso 404**, così non si
  può distinguere un feed esistente da uno revocato. Il corpo contiene solo
  impegni del calendario: nessun dato clinico, e un test HTTP lo verifica.


## TOTP, dispositivo e operazioni

Coach e admin possono attivare TOTP: segreto cifrato, codice non riutilizzabile,
otto codici di recupero conservati solo come hash. Setup e disattivazione
richiedono la password attuale; l'attivazione revoca le altre sessioni.
La cifratura deve restare disponibile anche durante un ripristino.

Lo stato clinico non viene salvato in chiaro in localStorage o Cache Storage. Il
logout rimuove i residui privati e notifica le altre schede. Il service worker
non mette in cache le API; l'atleta può però avere in locale l'ultima copia
cifrata dello stato e la coda cifrata descritte sotto. Solo i file statici sono
consultabili offline. Un dispositivo già compromesso resta fuori da questa garanzia.

Il backup usa `BACKUP_TOKEN`, separato dall'accesso admin e limitato alle due
rotte operative. Gli snapshot cifrati conservano hash e segreti cifrati necessari
al ripristino, ma non sessioni attive; non sono esportazioni pubbliche.


Tutte le password atleta usano scrypt con salt casuale. Lo schema 14 migra i
codici esistenti conservando l'accesso e rimuove i valori leggibili. Coach e
admin possono soltanto impostare una nuova password o vedere una sola volta
quella appena generata; nessuna API pubblica espone hash o vecchie password.


## Copia e coda offline durevoli

Unica eccezione alla politica predefinita senza persistenza privata: per
l'atleta l'app conserva in localStorage l'ultima copia dello stato (piano di
oggi, diario, check-in, gara) e la coda delle voci non inviate, entrambe cifrate
con AES-GCM, IV casuale e account come dati autenticati. La chiave casuale sta in
IndexedDB come `CryptoKey` non estraibile; dove IndexedDB non è disponibile
resta un ripiego locale. Massimo 100 invii e 30 giorni, eliminazione al logout.
Una sessione scaduta non cancella copia, coda o chiave; il successivo ingresso le
ritrova. La coda è attiva di serie per l'atleta e si può disattivare dal Diario.
Un lock fra schede e il `clientId` per operazione evitano duplicati; il server
verifica sempre account, dati e chiave idempotente (fino a 1000 operazioni/7
giorni) per diario, diario esterno, check-in e gara. Non protegge da XSS o
dispositivo compromesso. Le modifiche al piano gara azzerano l'approvazione e
verificano la versione.

Il cambio password coach richiede sempre una sessione staff autenticata: la
sola password non consente un reset da una sessione atleta o senza sessione.
Questo preserva anche il requisito MFA di accesso quando è attivo.



## Accesso al fornitore AI con PKCE (5.4.91)

**Perché**: ogni persona dello staff accende il proprio assistente **entrando nel
proprio account** del fornitore (OpenRouter), invece di incollare una chiave che
si copia, si perde e si revoca male. Il sito salva le impostazioni della persona
e non paga il consumo: la spesa è del suo account.

**Come è protetto** (`oauth.js`, `routes/ai.js`):

- **PKCE**: per ogni accesso si genera un `code_verifier` casuale che **resta sul
  server**; al fornitore va solo la sfida `code_challenge` (SHA-256, base64url,
  `code_challenge_method=S256`). Chi intercetta il codice di ritorno dal browser
  non può scambiarlo senza il verifier.
- **`state` monouso**: il ritorno `/api/ai/callback` è pubblico perché ci torna
  il browser, ma uno `state` casuale di dieci minuti lo lega all'identità che ha
  iniziato l'accesso. Senza, o dopo la scadenza, la rotta non collega niente e
  risponde con «scaduto». Lo `state` si consuma al primo uso.
- **Solo HTTPS**: l'avvio rifiuta un'origine non HTTPS (localhost ammesso in
  prova), perché su HTTP il codice viaggia in chiaro e PKCE da solo non basta.
- **La chiave non torna al browser**: lo scambio avviene sul server
  (`POST https://openrouter.ai/api/v1/auth/keys`), la chiave si sigilla subito
  (`secrets.seal`, AES-256-GCM) e al client arriva solo `masked`, `provider`,
  `method` e `account`. La chiave non si scrive nei log né nell'indirizzo.
- **Chi può**: ogni persona con un ambito dell'assistente — coach, nutrizionista,
  nutricoach, amministratore — e l'**atleta**, che ha il proprio e propone solo
  il proprio allenamento. Nessuno vede la chiave di un altro; l'amministratore
  vede soltanto **se** una persona l'ha collegata (`GET
  /api/admin/ai-connections`: nessuna chiave, nemmeno mascherata, e nessun
  modello).
- **Scollegamento**: `POST /api/ai/disconnect` toglie la chiave e le
  impostazioni; la revoca definitiva resta anche nell'account OpenRouter.

**Limiti dichiarati**: un browser compromesso può avviare un accesso che la
persona approva; la chiave ottenuta spende il credito del suo account finché non
la revoca. Il collegamento non dà accesso ad altri dati del fornitore e non
sostituisce la verifica a due fattori dell'account OpenRouter.

## Passkey e cifratura a riposo (4.44.0)

**Passkey** (`webauthn.js`, `routes/passkeys.js`). Solo per lo staff: un atleta
che perde il telefono non avrebbe un canale di recupero verificato, e chiudere
fuori una persona è peggio che chiederle una password. La verifica è scritta a
mano con `node:crypto` e accetta una sola forma di credenziale: attestazione
`none`, EC2 su P-256 con ES256. Rifiuta, elencando il motivo, un `clientDataJSON`
con un'altra sfida, un'altra origine o un altro tipo di operazione, un
`rpIdHash` che non è il dominio del servizio, un contatore di firma che non
cresce (credenziale clonata), un utente non presente e una firma che non torna.
La sfida (32 byte, cinque minuti, monouso) resta in memoria: dopo un riavvio si
ricomincia, che è il comportamento giusto per un dato che vale una volta sola.
La passkey **non sostituisce** la password, la affianca: la password resta la via
di recupero, e la rimozione di una passkey chiede la password attuale. Un
secondo dispositivo non può togliere la passkey di un altro: la riga appartiene
all'account, non alla sessione.

**Cifratura dei dati sanitari a riposo** (`fieldcrypto.js`). Quando lo stato esce
dal processo — scrittura su Supabase, file locale, copia oraria, copia
pre-ripristino, ripristino da snapshot — i campi clinici vengono sigillati con
AES-256-GCM (`secrets.seal`) e sostituiti da `sealed_<campo>`; alla lettura si
aprono in memoria. Campi protetti (dalla 5.202.0): `values`, `lab`, `note` degli
esami; `doctor`, `place`, `outcome` delle visite; `note` degli infortuni; `name`,
`date`, `note`, `lat`, `lon` degli allegati; `name`, `points` dei segmenti;
`date`, `period`, `symptoms`, `temperature` del diario del ciclo; `date`, `note`
e tutte le misure numeriche di `metrics` e `log` (peso, FC, pressione, HRV,
saturazione, temperatura, sonno, recupero, strain, composizione corporea,
glicemia, Body Battery, stress, idratazione, energia, dolori, aderenza); `date`,
`site`, `label`, `value`, `unit`, `cm` delle misure corporee; `kind`, `date`,
`note` e tutte le misure e i passi di `tests` (BIA e test di endurance); l'oggetto
`menstrualCycle` importato da Garmin (blocco unico `sealed_menstrualCycle`).
Restano in chiaro gli identificativi e i metadati di servizio (`id`, `at`, `by`,
`source`, `syncedAt`, `author`, `createdAt`, `createdBy`), i conteggi, il peso e
la composizione corporea del profilo (`athlete.weight`, `height`, `bodyFat`), il
diario alimentare, le attività, le note, i messaggi e la memoria del coach.
**Limite dichiarato**: la cifratura è campo per campo, non dell'intero documento;
chi legge l'archivio vede comunque quali record esistono, le date e la struttura.

Conseguenze operative, da non scoprire dopo:

- **La chiave va conservata con il backup.** Se `FC_SECRET_KEY` cambia o si
  perde, i campi sigillati non si aprono più: vengono tolti e contati (`failed`),
  non inventati. Il pannello **Stato del sistema** dice se la cifratura è attiva
  e quanti campi risultano protetti.
- **Rotazione**: `FC_SECRET_KEY` è la chiave corrente (con cui si sigilla);
  `FC_SECRET_KEY_PREVIOUS` accetta una o più chiavi vecchie separate da virgola,
  provate in apertura dopo la corrente. I campi sigillati con le vecchie si
  leggono durante la rotazione e si riscrivono con la nuova al salvataggio
  successivo; i segreti (token, chiavi, password hash) seguono la stessa regola
  perché condividono `secrets.open`.
- **Un backup contiene i campi cifrati**: è il motivo per cui esiste. Ripristinare
  su un'altra installazione richiede la stessa chiave (o una di
  `FC_SECRET_KEY_PREVIOUS`).
- Senza chiave il programma funziona lo stesso, ma i campi restano in chiaro:
  la riga «Dati sanitari a riposo» diventa «attenzione», non «ok».
- La matrice completa di dati, flussi, ruoli, log, backup e strumenti AI è in
  `Docs/PROTEZIONE-DATI.md`.

## Tranche SEC-01..SEC-12 (15 dicembre 2026)

- Passkey staff: la sessione usa ruolo e utente correnti; demozione,
  disattivazione, rimozione e cambio/reset password revocano le passkey.
- Inviti per atleta esistente: solo amministratore o coach/nutricoach
  proprietario (o atleta senza proprietario); il link non reimposta la
  password di un atleta altrui. Token monouso con scadenza.
- Manutenzione e MFA obbligatoria bloccano le scritture protette prima del
  dispatcher, con eccezioni documentate per login, termini, setup MFA e
  rotte tecniche con segreto proprio.
- Preset e nutrizione globale non sono mai scrivibili dall'atleta, nemmeno
  con separazione dei compiti spenta. L'atleta proprietario scrive la
  propria salute con consenso; un altro atleta riceve `403`.
- D-01 applicato come default da confermare: coach approva gara e decide la
  settimana; nutrizionista propone/commenta con nota nutrizionale.
- Canali personali: coach, amministratore e atleta, ciascuno con contatto
  proprio. Nutrizionista e nutricoach non hanno canale personale.
- Connessioni: consenso e chiavi personali solo dell'atleta; sincronizzazione
  e revoca ad amministratore o coach proprietario. Il consenso registra
  attore, ruolo, metodo, data e versione.
- Email staff: solo destinatari presenti nei contatti Fuel Coach, un
  destinatario, limiti di dimensione e frequenza, audit di successi e
  fallimenti. Niente relay arbitrario.
- Backup/export admin interattivi: riautenticazione con password attuale,
  copia minimizzata senza sessioni, inviti, MFA, passkey, provider/AI o
  segreti integrazioni; credenziali solo nella variante esplicita
  `?credentials=1`. La copia porta un'impronta SHA-256 verificata al
  ripristino. Il backup tecnico con `BACKUP_TOKEN` resta cifrato dal
  workflow e non porta sessioni, inviti, MFA o passkey.
- Chiavi integrazioni: Intervals.icu e Strava si salvano solo sigillate;
  valori legacy in chiaro vengono migrati alla sigillatura o rifiutati.
  Export atleta/admin non contengono chiavi o token integrazioni.
- Registro: esito successo/fallimento esplicito, attore attribuibile,
  eventi critici persistiti subito, massimo 5000 righe e retention 365
  giorni. Non è ancora un registro append-only esterno.
