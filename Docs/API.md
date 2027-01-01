# API per le automazioni — Fuel Coach

Le automazioni che non passano dal browser (Health Auto Export, IFTTT, uno script
personale) scrivono nel diario con un **token personale**, senza accedere come
l'atleta.

La specifica **OpenAPI 3.1** delle rotte pubbliche, dell’ingest, del server MCP
e di OAuth 2.1 è nel file `openapi.json` della radice ed è servita a
`/openapi.json`: contiene schemi, esempi, codici di errore e i limiti del
codice, compresi quelli di idempotenza. Il documento è pubblico e senza sessione.

## Autenticazione

1. L'atleta apre **Diario → Token per automazioni → Genera**.
2. Il token completo si vede **una volta sola**, subito dopo averlo generato.
   Nell'archivio ne resta solo l'impronta SHA-256: chi legge l'archivio non può
   ricavarlo. «Rigenera» revoca il precedente.
3. Ogni richiesta porta il token nell'header:

```
Authorization: Bearer <token>
```

Non si usa il cookie di sessione, e il token non si scrive mai in un file del
repository.

I token di questo tipo si possono revocare subito dal riquadro «Token per
automazioni»: da quel momento la richiesta risponde `401`.

## `POST /api/ingest`

Corpo JSON. Tutti i campi sono facoltativi; una voce non valida si scarta e non
ferma le altre.

### Voci del diario — `entries` (massimo 200 per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `kcal` | sì | un numero ≥ 0; senza, la voce si scarta |
| `date` | no | `AAAA-MM-GG`; se manca o non è valida si usa oggi |
| `meal` | no | nome del pasto; quello che non è canonico resta com'è, al massimo 40 caratteri |
| `foodName` oppure `name` | no | al massimo 120 caratteri, «Voce esterna» se manca |
| `grams` | no | numero o assente |
| `p`, `c`, `fat` | no | grammi, arrotondati a 0,1 |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |

Le voci conservate sono al massimo **2000**: oltre, le più vecchie escono.

### Acqua — `water` (massimo **60** per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `amount` | sì | millilitri > 0; senza, la voce si scarta |
| `date` | no | `AAAA-MM-GG`; oggi se manca o non è valida |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |

Le voci conservate sono al massimo **800**.

### Attività — `activities` (massimo 50 per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `id` | sì | l'identificativo del servizio; senza, la voce si scarta. Uno stesso `id` **non viene aggiunto due volte** |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |
| `sport` oppure `type` | no | `sport` normalizzato da `type` |
| altri campi | no | arrivano come li manda il servizio |

### Risposta

```json
{ "ok": true, "entries": 0, "water": 0, "activities": 0 }
```

I tre numeri sono le voci **aggiunte adesso**, non il totale del diario: le voci
già presenti non si contano due volte.

### Idempotenza

`POST /api/ingest` accetta l’header `Idempotency-Key` (oppure `idempotencyKey`
o `idempotency_key` nel corpo): da 1 a 80 caratteri senza caratteri di
controllo, valido 24 ore. Un ritentativo con la stessa chiave e lo stesso
contenuto restituisce la stessa risposta senza aggiungere di nuovo voci; la
stessa chiave con un contenuto diverso risponde `409` con codice
`idempotency-conflict`, una chiave non valida `400` con
`idempotency-key-invalid`. Il registro delle operazioni riporta la chiave
(`idempotency`) e l’esito (`outcome`: `ok`, `replayed` o `conflict`). I record
di idempotenza non escono nello stato letto dal browser e spariscono con la
cancellazione dell’atleta.

## Errori

| Stato | Significato | Cosa fare |
|---|---|---|
| `401` | manca il token, oppure non è valido | generane uno nuovo dall'app |
| `409` | archivio in caricamento | riprova tra poco |
| `503` | dati ricevuti ma salvataggio non riuscito | **le voci non sono conservate**: rimandale |

Il registro scrive `ingest` con i tre conteggi, e il riquadro mostra `ultimo uso`
da `integrations.ingest.lastUsedAt`.

## Cosa questa API non fa

- **Non legge** il diario: per leggere ci vuole l'accesso dell'atleta o del coach.
- **Non modifica** piani, schemi o altri atleti: scrive solo nel diario di chi
  possiede il token.
- **Non accetta** un token di un altro atleta: ogni token è legato a un atleta.

## Assistente esterno — MCP (`POST /api/mcp`)

Un assistente o un partner esterno si collega con un **accesso** creato
dall'atleta in **Diario → Assistenti esterni → Accessi per assistenti**. Ogni
accesso ha un nome (per esempio «Claude» o «Partner X»), riceve **solo gli scope
scelti** e si può revocare quando vuoi. Ogni accesso sceglie anche una scadenza
(30, 90 o 365 giorni): scaduto, il token risponde `401` e le richieste in attesa
si chiudono come alla revoca. L’atleta può anche ruotarlo: nasce un token nuovo
con gli stessi scope e quello vecchio si revoca. Il token completo si vede **una
sola volta**; nell'archivio resta la sua impronta SHA-256.

| Scope | Cosa permette |
|---|---|
| `plan:read` | leggere il piano di oggi e della settimana |
| `diary:read` | leggere diario e idratazione |
| `checkin:read` | leggere i check-in dell'atleta (peso, sonno, energia, frequenza a riposo, HRV e dolori) |
| `activities:read` | leggere le attività dell'atleta (data, tipo, durata in minuti, carico e fonte) |
| `tests:read` | leggere i test dell'atleta (bioimpedenziometria e test di endurance) |
| `shopping:read` | leggere la lista della spesa dell'atleta (nome, quantità, unità, reparto e se è già comprato) |
| `calendar:read` | leggere gli eventi del calendario degli allenamenti dell'atleta |
| `recipes:read` | leggere il catalogo condiviso e le proprie ricette |
| `race:read` | leggere il piano gara approvato dell'atleta |
| `recovery:read` | leggere sonno, HRV, frequenza a riposo, prontezza e dati del ciclo dell'atleta, solo con il consenso ai dati di salute |
| `plan:write` | chiedere un cambio di carico |
| `diary:write` | chiedere una voce nel diario |
| `recipes:write` | chiedere una ricetta personale |
| `race:write` | chiedere un cambio al piano gara approvato |
| `calendar:write` | chiedere di aggiungere una seduta o un impegno al calendario dell'atleta, oppure di segnare come fatta una seduta |

Il server MCP risponde a `POST /api/mcp` in JSON-RPC 2.0 (metodi `initialize`,
`tools/list`, `tools/call`) con l'header `Authorization: Bearer <token>`. Non usa
il cookie di sessione; un token sbagliato o revocato risponde `401`. Ogni
strumento legge o chiede solo dentro lo scope e solo per l'atleta dell'accesso:
non vede altri atleti né le ricette private di altri.

Gli strumenti di scrittura (`request_diary_entry`, `request_recipe`,
`request_plan_change`, `request_race_change`, `request_calendar_event`,
`request_calendar_done`) accettano l’argomento `idempotencyKey` (alias
`idempotency_key`) oppure l’header `Idempotency-Key` con le stesse regole
dell’ingest: stessa chiave e stesso contenuto non creano una seconda richiesta
e restituiscono la prima, contenuto diverso dà l’errore
`idempotency-conflict`, chiave non valida `idempotency-key-invalid`. Il registro
`assistant.request` riporta `idempotency` e `outcome` (`ok`, `replayed` o
`conflict`); la chiave vale 24 ore per quell’accesso e i record sono rimossi con
l’atleta.

Con `initialize` il client MCP può dichiarare nome e versione (`clientInfo`): il
server li salva accorciati sull'accesso (nome fino a 60 caratteri, versione fino
a 40, senza contenuti delle chiamate). Il riquadro «Accessi per assistenti»
mostra «Client: nome versione», oppure «Client: non dichiarato» se il client non
si è ancora presentato; ruotando l'accesso, quello nuovo nasce senza client
dichiarato.

Nel riquadro «Accessi per assistenti», accanto a Ruota e Revoca, c'è «Sospendi»
(rotta `/api/assistant/access/pause`): il token sospeso risponde `401` dicendo
che l'accesso è sospeso, le richieste già in attesa restano da confermare e
scope, scadenza, tetto e client restano quelli. «Riattiva»
(rotta `/api/assistant/access/resume`) lo fa tornare valido; Revoca e Ruota
funzionano anche su un accesso sospeso, e il nuovo accesso nato dalla rotazione
non è sospeso.

Gli strumenti sono `get_plan`, `get_diary`, `get_checkins` (legge i check-in
dell'atleta in un intervallo di date), `get_activities` (legge le ultime
attività dell'atleta in un intervallo di date), `get_tests` (legge i test
dell'atleta in un intervallo di date), `get_shopping_list` (legge la lista della
spesa dell'atleta in una settimana), `get_calendar` (legge gli
eventi del calendario dell'atleta in un intervallo di date), `list_recipes`,
`get_race_plan` (legge il piano gara approvato, senza bozze né piani di altri
atleti), `get_recovery` (legge sonno, HRV, frequenza a riposo, prontezza e dati
del ciclo in un intervallo di date, solo con il consenso ai dati di salute
dell'atleta), e le richieste `request_diary_entry`, `request_recipe`,
`request_plan_change`, `request_race_change`, `request_calendar_event`,
`request_calendar_done`;
`list_requests` dice l'esito delle richieste fatte con quell'accesso.

Con `get_calendar` l'assistente legge gli eventi del calendario dell'atleta in un
intervallo (`from` e `to`, AAAA-MM-GG): senza intervallo legge oggi e i prossimi
sette giorni; con la sola data iniziale o finale completa sette giorni
dall'altra parte. Restituisce titolo, tipo, data, ora, durata in minuti e se la
seduta è segnata come fatta; restano fuori le note, il luogo, il carico, gli
eventi di altri atleti e gli allenamenti sincronizzati di altre persone, e non
scrive niente.

Con `get_checkins` l'assistente legge i check-in dell'atleta in un intervallo
(`from` e `to`, AAAA-MM-GG): senza intervallo legge gli ultimi quattordici
giorni; con la sola data iniziale o finale completa quattordici giorni
dall'altra parte. Restituisce data, peso, sonno, energia, frequenza a riposo,
HRV e dolori; restano fuori le note, gli esami del sangue, le visite e i
check-in di altri atleti, e non scrive niente. Con il solo `checkin:read` non si
chiedono voci nel diario.

Con `get_activities` l'assistente legge le ultime attività dell'atleta in un
intervallo (`from` e `to`, AAAA-MM-GG): senza intervallo legge gli ultimi
trenta giorni; con la sola data iniziale o finale completa trenta giorni
dall'altra parte. Restituisce data, tipo, durata in minuti, carico e fonte;
restano fuori le attività di altri atleti, i file GPX, gli allegati, le note e
gli altri campi, e non scrive niente. Con il solo `activities:read` non si
chiedono voci nel diario.

Con `get_tests` l'assistente legge i test dell'atleta (bioimpedenziometria e
test di endurance) in un intervallo (`from` e `to`, AAAA-MM-GG): senza
intervallo legge gli ultimi centottanta giorni; con la sola data iniziale o
finale completa centottanta giorni dall'altra parte. Restituisce data, tipo e
valori principali di ogni test; restano fuori i test di altri atleti, i referti,
gli allegati, le note, gli esami del sangue e le visite, e non scrive niente.
Con il solo `tests:read` non si chiedono voci nel diario.

Con `get_recovery` l'assistente legge sonno, HRV, frequenza a riposo, prontezza
e dati del ciclo dell'atleta in un intervallo (`from` e `to`, AAAA-MM-GG): senza
intervallo legge gli ultimi trenta giorni; con la sola data iniziale o finale
completa trenta giorni dall'altra parte. Richiede lo scope `recovery:read` e il
consenso ai dati di salute dell'atleta nella versione corrente: senza consenso
risponde con un errore dello strumento (`isError`, codice `health-consent`), e
senza scope con `-32003`. Restituisce per ogni data con sonno, HRV o frequenza a
riposo quei tre valori (la misurazione clinica dello stesso giorno prevale sul
check-in), la prontezza calcolata alla data finale dell'intervallo (o a oggi se
l'intervallo è futuro) con valore, fascia, componenti e dati mancanti, e il
diario del ciclo filtrato all'intervallo (data, mestruazioni, sintomi e
temperatura basale) con il riepilogo di fase e previsione alla stessa data.
Restano fuori gli atleti diversi da quello dell'accesso, le note, gli esami del
sangue, le visite e gli altri campi, e non scrive niente; con il solo
`recovery:read` non si chiedono voci nel diario.

Con `get_shopping_list` l'assistente legge la lista della spesa dell'atleta in
una settimana (`week`, AAAA-MM-GG: un giorno della settimana) — senza, quella
corrente, dal lunedì alla domenica. Restituisce nome, quantità, unità, reparto e
se è già comprato; già comprato vuol dire che l'alimento è nel diario
dell'atleta in un giorno della settimana richiesta fino a oggi. Restano fuori la
lista di altri atleti, le note, i prezzi e i dati di salute, e non scrive niente;
con il solo `shopping:read` non si chiedono voci nel diario.

Le scritture non entrano subito: `request_diary_entry`, `request_recipe`,
`request_plan_change`, `request_race_change`, `request_calendar_event` e
`request_calendar_done`
creano una **richiesta in attesa**. L'atleta la conferma o la rifiuta dall'app;
solo la conferma scrive nel diario, nelle ricette, nel piano, nel piano gara o
nel calendario. Senza conferma non cambia niente. Per il piano gara la richiesta
porta l'identificativo, la versione e i valori proposti: se nel frattempo il
piano è cambiato o non è più approvato, la conferma risponde `409` e non applica
niente; alla conferma la versione sale di uno e l'approvazione del coach resta.
`request_calendar_event` chiede di aggiungere al calendario dell'atleta una
seduta o un impegno per quell'atleta (titolo, tipo, data, ora e durata in
minuti; tipo allenamento, ora 08:00 e durata 0 se mancano): l'anteprima nel
riquadro «Assistenti esterni» mostra titolo, data, ora, tipo e durata, senza
conferma il calendario non cambia, un altro atleta resta fuori e alla conferma
l'evento entra solo per l'atleta dell'accesso, con chi l'ha chiesta nel
registro.
`request_calendar_done` chiede di segnare come fatta una seduta del calendario
dell'atleta, per identificativo e data oppure per data, ora e titolo: la seduta
deve essere dell'atleta e cadere in quella data, e una già segnata come fatta
si rifiuta. L'anteprima nel riquadro «Assistenti esterni» mostra l'evento e la
data; senza conferma la seduta resta da fare, un altro atleta resta fuori e
alla conferma la seduta si segna come fatta solo per quell'occorrenza (una
ricorrenza resta aperta sulle altre date), con chi l'ha chiesta nel registro;
se l'evento non c'è più o non cade più in quella data la conferma risponde
`409` (`assistant-calendar-changed`).

Ogni richiesta in attesa scade dopo sette giorni: passa a «ritirata» come alla
revoca, sparisce dall'elenco del riquadro «Assistenti esterni» e la conferma
risponde `409`; le richieste già confermate o rifiutate restano e una richiesta
scaduta non consuma più il tetto.

Dal riquadro «Assistenti esterni» più richieste segnate si confermano o si
rifiutano insieme con «Conferma scelte» e «Rifiuta scelte»: ognuna passa dalla
sua rotta (`/api/assistant/request/confirm` o `/api/assistant/request/reject`)
con la sua anteprima e la sua voce nel registro. Una richiesta già decisa o
scaduta risponde `409` senza fermare le altre, e le richieste non segnate
restano in attesa.

Nel riquadro «Accessi per assistenti» ogni accesso mostra le ultime venti
chiamate MCP con ora, nome dello strumento ed esito: riuscita, rifiutata per il
tetto o in errore. Sono lette dall’archivio dell’accesso e non portano gli
argomenti né i dati letti; oltre venti si tengono le più recenti, una chiamata
respinta per il tetto non nasconde le altre e la revoca chiude anche il
registro.

Ogni richiesta e ogni scrittura confermata finisce nel registro con il nome
dell'accesso che l'ha chiesta (`role: assistente`, `user: <nome>`). Revocare
l'accesso chiude anche le richieste ancora in attesa. Creare un accesso vuole il
consenso esplicito dell'atleta (`consent: true`).

Ogni accesso ha un tetto di chiamate MCP al minuto (30) e al giorno (100, 500 o
2000, scelto creando l'accesso con `dailyLimit`; predefinito 500, e un accesso
creato prima mantiene 500) e di richieste di scrittura in attesa (10, 20 o 50,
scelto creando l'accesso con `pendingLimit`; predefinito 20, e un accesso creato
prima mantiene 20): oltre il tetto il server risponde `429` con `Retry-After`,
senza toccare l'archivio; una chiamata o una richiesta respinta non consuma il
tetto. Il tetto giornaliero si rinnova alla mezzanotte italiana e oltre il tetto
il `Retry-After` dice quanto manca alla mezzanotte. Il riquadro «Accessi per
assistenti» mostra per ogni accesso il tetto al minuto, quello giornaliero
scelto, il tetto delle richieste in attesa scelto e quanto resta.

Quando le chiamate del giorno arrivano al 90% del tetto (90 su 100, 450 su 500,
1800 su 2000), l'atleta riceve un avviso in app (e Web Push se lo ha attivato)
con il nome dell'accesso e quante chiamate restano; lo stesso accesso non lo
ripete nello stesso giorno e oltre il tetto non nasce un altro avviso. Il tocco
apre il riquadro «Accessi per assistenti».

Quando un accesso somma tre chiamate MCP in errore nello stesso giorno, l'atleta
riceve un avviso in app (e Web Push se lo ha attivato) con il nome dell'accesso e
lo strumento dell'ultimo errore; lo stesso accesso non lo ripete nello stesso
giorno. Una chiamata respinta per il tetto non è un errore e non conta. Il tocco
apre il riquadro «Accessi per assistenti».

Un accesso sospeso da quattordici giorni fa nascere un avviso in app (e Web
Push se lo ha attivato) con il nome dell'accesso; lo stesso accesso non lo
ripete finché resta sospeso, e un accesso riattivato, revocato o ruotato non
manda altri avvisi. Il tocco apre il riquadro «Accessi per assistenti».

Il riquadro mostra anche, per ogni accesso, gli esiti delle sue richieste di
scrittura come soli conteggi: confermate, rifiutate, ritirate e ancora in attesa,
letti dall'archivio per quell'accesso e senza il contenuto delle richieste. Il
numero delle richieste in attesa resta quello del tetto.

| Stato | Significato |
|---|---|
| `401` | manca il token, non è valido, è stato revocato oppure è sospeso |
| `400` | richiesta MCP o consenso non valido |
| `405` | metodo diverso da POST |
| `409` | archivio in caricamento, oppure richiesta già decisa o scaduta, o accesso revocato |
| `503` | dati ricevuti ma salvataggio non riuscito: rimanda la richiesta |

## Accesso OAuth 2.1 per l’MCP

Oltre al token Bearer creato dall’atleta, un assistente remoto può autorizzarsi
con **OAuth 2.1** e **PKCE S256** chiedendo il consenso dell’atleta. Il flusso
usa gli stessi scope, la stessa scadenza (30, 90 o 365 giorni), gli stessi tetti
di chiamate e lo stesso registro degli accessi manuali.

| Rotta | Cosa fa |
|---|---|
| `GET /.well-known/oauth-protected-resource` (anche `/api/mcp`) | metadati della risorsa protetta: `resource` è l’origine più `/api/mcp`, `authorization_servers` è l’origine dell’installazione, `scopes_supported` sono tutti gli scope dell’MCP e `bearer_methods_supported` è `header` |
| `GET /.well-known/oauth-authorization-server` | metadati del server di autorizzazione: endpoint di autorizzazione, token, registrazione e revoca, `response_types_supported: ["code"]`, `grant_types_supported: ["authorization_code"]`, PKCE solo `S256` e metodi `none`, `client_secret_post`, `client_secret_basic` |
| `POST /oauth/register` | registrazione dinamica del client: `client_name`, da 1 a 5 `redirect_uris` (https, oppure http solo su `localhost` o `127.0.0.1`, senza frammento né credenziali) e `token_endpoint_auth_method`; risponde `201` con `client_id` e, solo per un client riservato, `client_secret` una volta sola (in archivio resta l’impronta) |
| `GET /oauth/authorize` | pagina del server: se manca la sessione chiede l’accesso dell’atleta, se la sessione è dello staff chiede di uscire e accedere come atleta; con l’atleta aperto mostra il consenso con gli scope richiesti come caselle, la scadenza e il consenso esplicito. Parametri: `client_id`, `redirect_uri`, `response_type=code`, `code_challenge`, `code_challenge_method=S256`, `scope`, `state` e, se presente, `resource` uguale all’indirizzo di `/api/mcp`. Senza `scope` si chiedono le sole letture |
| `POST /oauth/authorize/consent` | invio del modulo di consenso: `request_id`, `decision` (`allow` o `deny`), `consent=1`, gli `scope` scelti (un sottoinsieme di quelli richiesti) e `expiresInDays` (30, 90 o 365). Con `allow` rimanda al client con `code` e `state`; con `deny` rimanda con `error=access_denied`. Una richiesta in attesa vale dieci minuti ed è legata all’atleta che l’ha aperta |
| `POST /oauth/token` | scambio del codice: `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id` (con `client_secret` o autenticazione Basic per i client riservati) e `code_verifier`. Il codice vale cinque minuti, è monouso e legato a client, redirect, atleta e PKCE. Risponde `access_token`, `token_type: Bearer`, `expires_in` e `scope`; non emette refresh token, alla scadenza si riautorizza |
| `POST /oauth/revoke` | revoca il token OAuth del client richiedente (stessa autenticazione del token endpoint) e risponde `{}`; un token già scaduto, revocato o sconosciuto dà la stessa risposta |

Le risposte JSON portano `Access-Control-Allow-Origin: *` e accettano il
preflight `OPTIONS`; le risposte del token portano `Cache-Control: no-store` e
`Pragma: no-cache`. Sul `401` di `/api/mcp` l’header `WWW-Authenticate` indica
`Bearer resource_metadata="<origine>/.well-known/oauth-protected-resource"`.

Il token OAuth diventa un normale accesso dell’atleta: compare in **Diario →
Assistenti esterni → Accessi per assistenti**, si può sospendere, ruotare o
revocare da lì, e ha lo stesso tetto di chiamate al minuto (30), quello
giornaliero predefinito (500) e quello delle richieste in attesa (20). Gli errori
seguono OAuth: `invalid_request`, `invalid_client`, `invalid_grant`,
`invalid_scope`, `invalid_target`, `unsupported_response_type`,
`access_denied` e `temporarily_unavailable` (`503` se il salvataggio non riesce,
con ripristino dello stato precedente).

Il registro annota `assistant.oauth-register`, `assistant.oauth-authorize`,
`assistant.oauth-deny`, `assistant.oauth-token` e `assistant.oauth-revoke` con
soli identificativi e conteggi: token, codice, `code_verifier`, `code_challenge`
e segreti non compaiono nel registro né nei log, e nello stato restano solo le
loro impronte. Client, richieste in attesa e codici sono nascosti dallo stato
letto dal browser; la cancellazione dell’account toglie richieste e codici
dell’atleta.

## Traccia GPX — `POST /api/race-fuel/gpx`

Serve una sessione (coach o atleta). Il corpo è `{ "gpx": "<contenuto del file>" }`,
al massimo **4 MB**. Risponde `durataMin`, `distanceKm`, `ascentM`, `speedKmh` e
`intensity` (`leggero`, `moderato`, `intenso`, `gara`), gli stessi numeri che
servono al piano fueling (`fueling-plan.js`; il calcolatore legacy
`/api/race-fuel` è stato dismesso in 5.207.0).

| Stato | Significato |
|---|---|
| `401` | manca la sessione |
| `413` | il file supera 4 MB: esporta solo la traccia |
| `400` | non è un GPX, non ha punti, oppure è senza tempi (senza durata non si calcola il rifornimento) |

La traccia **non si conserva**: si leggono durata, distanza e dislivello e si
scarta il file.


## Seduta pronta per Zwift — `GET /api/calendar/workout.zwo?id=<seduta>`

Serve una sessione (coach o staff, oppure l'atleta a cui la seduta è
assegnata). Risponde al file `application/xml` come allegato: il file ZWO della
seduta, con riscaldamento, tenuta e defaticamento alla potenza del carico.

| Stato | Significato |
|---|---|
| `403` | la seduta è di un altro atleta (si controlla prima del tipo: un altro atleta non scopre nemmeno se è una gara), oppure il ruolo non ne ha diritto |
| `404` | la seduta non esiste |
| `400` | non è un allenamento (`workout-not-training`), oppure le manca una durata fra 5 e 600 minuti o il carico (`workout-not-usable`) |

Il file si costruisce al momento dal titolo, dai minuti e dal carico: non si
conserva, e ogni download scrive una riga `workout.zwo` nel registro.


## Seduta sul calendario Intervals.icu — `POST /api/calendar/intervals`

Corpo `{ "id": "<seduta>" }` (facoltativo `athleteId` quando la seduta è di più
atleti). Serve una sessione: il coach (o il nutricoach) per una seduta, l'atleta
per la propria. La chiave personale Intervals.icu dell'atleta deve essere
collegata (Profilo → Connessioni).

Manda un evento `WORKOUT` sul calendario dell'atleta con il file ZWO come
contenuto e lo stesso `uid` a ogni invio: ripubblicare la stessa seduta la
**aggiorna**, non ne crea una seconda. Intervals la manda all'orologio Garmin se
l'atleta ha collegato Garmin e spuntato *Upload planned workouts*.

| Stato | Significato |
|---|---|
| `400 workout-not-usable` | non è una seduta, oppure le manca durata o carico (si controlla **prima** della chiave) |
| `400 intervals-not-connected` | l'atleta non ha collegato la chiave personale |
| `403 training-role-required` | la separazione dei compiti è accesa e il ruolo non scrive l'allenamento |
| `403` | la seduta è di un altro atleta |
| `502 intervals-failed` | Intervals.icu ha rifiutato o non risponde: il messaggio dice cosa |

La risposta riporta `uid`, `athleteId` e `intervals` (id dell'evento e quando è
stato inviato), che resta scritto nella seduta.


## Seduta strutturata verso Garmin, COROS o Suunto — `POST /api/calendar/workout/send`

Corpo `{ "id": "<seduta>", "provider": "garmin" | "coros" | "suunto" }`
(facoltativo `athleteId` quando la seduta è di più atleti). Serve una sessione:
il coach (o il nutricoach) per una seduta, l'atleta per la propria; la
separazione dei compiti vale come per l'invio a Intervals.icu (`403
training-role-required` al nutrizionista). Il collegamento del provider
dell'atleta deve essere attivo, non da riautorizzare e non in sola lettura; per
COROS serve l'`openId` salvato al collegamento, per Suunto anche la chiave di
sottoscrizione (`SUUNTO_SUBSCRIPTION_KEY` o quella salvata dall'amministratore).

La seduta viene convertita nel formato del servizio (`workout.providerWorkout`:
piano COROS, segmenti Garmin con la data per il calendario, guida SuuntoPlus
come ZIP con `guide.json` e icona) e inviata con il token dell'atleta. La
risposta riporta `ok`, `provider`, `label`, `outcome` (`sent` o `failed`),
`error`, `at`, `lastSync`, `send` ed `event`: l'esito resta in
`event.workoutSends[provider]` con `provider`, `ok`, `outcome`, `error`, `at`,
`lastSync` ed `externalId`, senza modificare titolo, data, minuti, carico o
altri campi della seduta. Un errore del servizio risponde `200` con `ok: false`
e conserva l'ultima sincronizzazione riuscita.

| Stato | Significato |
|---|---|
| `400 workout-provider-unknown` | il provider non è Garmin, COROS o Suunto |
| `400 workout-not-usable` | non è una seduta, oppure le manca durata o carico |
| `400 <provider>-not-connected` / `-not-ready` | il collegamento non c'è, va riautorizzato o manca un dato (per esempio l'`openId` COROS o la chiave Suunto) |
| `403 training-role-required` | la separazione dei compiti è accesa e il ruolo non scrive l'allenamento |
| `403` | la seduta è di un altro atleta, oppure il collegamento non è del proprio atleta |
| `404` | la seduta o l'atleta non esiste |
| `409` | archivio in caricamento, riprova |
| `503 workout-send-not-saved` | invio non salvato: la seduta resta com'era |

Ogni tentativo scrive una riga `workout.send` nel registro con atleta,
provider ed esito. La seduta originale non cambia: l'invio diretto aggiunge solo
l'esito sulla seduta.


## Sfide di gruppo — `/api/challenges`

Serve una sessione. `GET /api/challenges` risponde a staff e atleta con
`challenges`, `metrics` (le abitudini `idratazione`, `proteine`, `check-in`,
`costanza` con etichetta, unità e regola), `privacyNote` e `today`. L'atleta
riceve solo le sfide dei propri gruppi (anche in `GET /api/state`); ogni sfida
porta gruppo, titolo, abitudine, regola, periodo, giorni, stato e classifica di
soli nomi e punteggi, con pari merito allo stesso posto.

`POST /api/challenges` (solo staff) crea una sfida con `groupId`, `title`
(2–80 caratteri), `metric`, `startDate` e `endDate` (AAAA-MM-GG, fine non prima
dell'inizio, massimo 90 giorni); errori `400` per dati non validi, `403`
all'atleta, `404` se il gruppo manca, `409` archivio in caricamento, `503` con
ripristino; registro `challenge.create`. `DELETE /api/challenges` con
`{ "id": "<sfida>" }` la elimina (`404` se non c'è, registro
`challenge.delete`); eliminare un gruppo elimina anche le sue sfide.

Le regole dichiarate: un punto per ogni giorno in cui l'acqua registrata
raggiunge l'obiettivo di idratazione dell'atleta; un punto per ogni giorno in cui
le proteine del diario raggiungono l'obiettivo giornaliero; un punto per ogni
check-in registrato dall'atleta; un punto per ogni giorno con almeno un pasto
nel diario. Conta solo il periodo della sfida fino a oggi. Per `check-in` senza
consenso ai dati di salute il punteggio è `0`; in classifica compaiono solo nome
e punteggio, mai peso, sonno, frequenza cardiaca o altri valori di salute.


## Progressi condivisi in sola lettura — `/api/progress-shares`

Serve una sessione dell'atleta (`403` allo staff). `GET /api/progress-shares`
elenca le proprie condivisioni con `categoryLabels`, stato (`active`,
`expired`, `revoked`), scadenza e date; il token non viene mai restituito una
seconda volta (in archivio resta solo l'impronta SHA-256). `POST
/api/progress-shares` con `{ "categories": ["peso", "diario"], "days": 7 }`
accetta le categorie `peso`, `diario` e `costanza`, almeno una, e le durate
`1`, `7` o `30` giorni; risponde con `share`, `token` (uguale a `code`) e
`url` verso `progress.html`, da copiare subito. Errori: `400` per categorie o
durata non valide, `403` allo staff, `409` al limite di 20 condivisioni attive
o ad archivio in caricamento, `503` con ripristino; registro
`progress-share.create`. `DELETE /api/progress-shares` con `{ "id": "<id>" }`
revoca subito la propria condivisione (`404` se non è sua); registro
`progress-share.revoke`.

La lettura pubblica è `GET /api/progress-share/`**`<token>`** (senza sessione):
con un token valido risponde con nome, categorie, scadenza e le sole sezioni
scelte; token inventato, scaduto o revocato dà `404`; una richiesta diversa da
`GET` dà `405` (sola lettura). Il **peso** esce solo con il consenso ai dati di
salute nella versione corrente (senza consenso la sezione dice
`available: false` e non contiene valori); il **diario** comprende gli ultimi
14 giorni con data, pasto, alimento, grammi, calorie e macro; **costanza**
riporta i giorni con pasti, idratazione e check-in degli ultimi 30 e 7 giorni,
senza valori di salute. Nessun'altra sezione, nota o altro atleta esce.


## Foto e video delle attività — `/api/activities/media`

Solo l'atleta, per una propria attività (`403` allo staff, `403` su un altro
atleta, `404` se l'attività non esiste). `POST /api/activities/media` accetta
`activityId`, `name`, `mime`, `data` (base64 o data URL) e, facoltativamente,
`lat` e `lon` (latitudine fra -90 e 90, longitudine fra -180 e 180, entrambe o
nessuna). I formati ammessi sono foto JPG, PNG o HEIC e video MP4, MOV o WEBM,
fino a 6 MB; il corpo JSON di questa rotta arriva fino a 10 MB. Il file diventa
un **allegato protetto** con `kind: 'activity-media'` e `activityId`; nome e
coordinate sono sigillati nell'archivio. Risponde con `media` (id, nome, tipo,
`mediaKind` `photo`/`video`, `activityId`, `lat`, `lon`, byte, data; nessun
riferimento interno allo storage) e `mediaList` dell'attività. Errori: `400`
per formato, dati o posizione non validi o limite di allegati raggiunto, `401`
senza sessione, `403` per ruolo o proprietà, `404` per attività mancante, `409`
ad archivio in caricamento, `503` con ripristino; registro `activity.media` con
solo attività, tipo, byte e se c'è un punto, senza coordinate.

Gli allegati si leggono con le stesse rotte protette degli altri file:
`GET` su `/api/attachments/<id>` firma un link temporaneo (atleta proprietario o
staff; un altro atleta riceve `404`) e `/api/attachments/<id>/raw` serve il
contenuto, anche a pezzi con `Range` (`206`) per i video. La mappa dell'attività
disegna la traccia (coordinate dai file TCX/FIT) e i punti dei file con
posizione; il piano alimentare e il diario non cambiano.


## Segmenti personali sui percorsi — `/api/segments`

I segmenti restano dell’atleta e sono visibili al suo staff; non esistono
classifiche pubbliche né lettura senza sessione. `GET /api/segments` legge i
segmenti con i tempi calcolati dalle attività dell’atleta: l’atleta vede solo i
propri (`403 segments-own-athlete` su un altro), lo staff indica `athleteId`
(`400` se manca, `404` se l’atleta non esiste). La risposta porta `segments`,
uno per segmento con `id`, `name`, `distanceM`, `points`, `count`, `best` e
`history` (tempi, data e attività).

`POST /api/segments` è dell’atleta sulle proprie attività (`403` allo staff e su
un altro atleta, `404` se l’attività manca). Il corpo è `{ "activityId": "<id>",
"name": "<nome>", "from": <numero>, "to": <numero> }`: `from` e `to` sono i
chilometri dell’attività (oppure i minuti se la traccia non porta la distanza) e
il percorso del segmento viene preso dalla traccia GPS fra quei due valori;
`400` per nome mancante, tratto non valido o fuori traccia, attività senza
traccia GPS o limite di 50 segmenti, `409` ad archivio in caricamento, `503`
con ripristino; registro `segment.create`. Nome, punti del percorso e lunghezza
sono conservati nell’atleta.

`DELETE /api/segments` con `{ "id": "<id>" }` elimina un proprio segmento
(`403` allo staff, `404` se il segmento non è dell’atleta, `503` con
ripristino); registro `segment.delete`. Il confronto dei tempi richiede che
ogni punto del percorso del segmento trovi una posizione vicina sulla traccia
dell’attività, in ordine, entro 40 metri: il passaggio al contrario o lontano
non entra. La heatmap è una griglia schematica 8×8 senza servizi esterni che
conta le attività distinte per cella nel riquadro del segmento; il piano
alimentare e il diario non cambiano.


## Backup indipendente — `GET /api/ops/backup-bundle`

Serve la credenziale tecnica nell’header `x-backup-token` (stessa di
`/api/ops/backup`; senza o sbagliata `403`, archivio non pronto `503`). Risponde
con `{ ok, state, files }`: `state` è la copia minimizzata e sigillata
dell’archivio, `files` è l’elenco degli allegati referenziati nell’archivio,
ognuno con `ref`, `mime` e `data` in base64 (letti da `DATA_DIR/attachments` o
dallo Storage Supabase). È il bundle usato dal workflow GitHub per creare e
verificare l’artefatto cifrato indipendente descritto in
`Docs/BACKUP-INDIPENDENTE.md`; se un file allegato manca risponde `502` con
`code: files-missing` e il conteggio dei file mancanti. Il registro annota
`ops.backup-bundle` con il solo numero di file; nessun dato sanitario in chiaro
esce oltre al bundle protetto dal token tecnico.
