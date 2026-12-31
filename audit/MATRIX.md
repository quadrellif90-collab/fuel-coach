# Matrice delle rotte — chi può fare cosa

L'inventario della superficie del programma, una riga per **famiglia di rotte**.
Il metodo sta in [`audit/PLAN.md`](PLAN.md); qui c'è solo il foglio che si
compila.

La matrice non si scrive a mano libera e non si legge dalla memoria:
`scripts/audit-routes.js` ricava le famiglie dal codice (`server.js`, `mfa.js`,
`routes/*.js`) e la build si ferma se una famiglia del codice non ha la sua riga
o se una riga non corrisponde più a niente. Una rotta nuova non può quindi
entrare senza che qualcuno abbia scritto **chi** deve poterla usare.

## Come si legge una cella

| Segno | Cosa vuol dire |
|---|---|
| `200` | la rotta fa il suo lavoro, con dati validi e dalla persona giusta |
| `400` `401` `403` `404` `409` `422` `429` | la rotta rifiuta: dato sbagliato, sessione assente, ruolo o proprietà sbagliati, cosa che non esiste, archivio non pronto, troppi tentativi |
| `200/403` | due esiti veri nella stessa famiglia, perché le sotto-rotte hanno guardie diverse |
| `?` | **attesa ancora da scrivere**: è lavoro, non un difetto, e il conteggio lo dice |
| `—` | quella persona non ha nessun percorso che ci arrivi |

Le persone sono quelle di `PLAN.md` §3: **P0** chi non ha accesso, **P1**
amministratore dell'installazione, **P2** amministratore dello staff, **P3**
coach, **P4** nutrizionista, **P5** nutricoach, **P6** atleta nuovo, **P7**
atleta in corso.

**La cella è un'attesa, non una verifica.** Una riga è chiusa solo quando la
colonna `Prova` nomina il caso che la tiene (formato in `PLAN.md` §10): finché la
prova non c'è, la cella dice cosa *deve* succedere, e il difetto si registra
quando il codice fa altro.

## A1 — Accessi e sessioni

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/session | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | dice la persona; per chi non ha sessione `role: null`, non `401` | test/roles-matrix.test.js · «dopo l'uscita la sessione è chiusa» |
| /api/login | POST | 200/401/429 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | credenziali giuste 200, sbagliate 401, troppi tentativi 429 (blocco di dieci minuti per indirizzo) | test/security-http.test.js · «credenziali sbagliate: 401» e «dopo troppi tentativi il server risponde 429» |
| /api/logout | — | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | chiude la sessione e il cookie smette di valere | test/workflows.test.js · «esce»: la sessione non dice più un ruolo e l’archivio risponde `401` |
| /api/login-info | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | dice quali accessi esistono e se serve il secondo fattore | test/roles-matrix.test.js · «login-info dopo» |
| /api/terms | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | il testo delle condizioni, pubblico | test/public-routes.test.js · «le condizioni d’uso portano la versione del server» |
| /api/terms/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | consenso esplicito, registrato con versione e data | test/security-http.test.js · «senza sessione non si accetta», «serve un consenso esplicito», «l’accettazione si legge dalla sessione» |
| /api/invite/* | — | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | il link è pubblico; usato o revocato risponde 404 | test/invite-profile.test.js · «il link usato non vale più» |
| /api/invites | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | creare l'invito crea atleta e accesso; l'atleta non invita | — |
| /api/invites/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | revoca dell'invito: lo staff revoca, l'atleta no; il link revocato risponde 404 | test/invite-profile.test.js · «senza sessione non si revoca», «un invito che non c'è non si revoca», «il link revocato non vale più» e «l'atleta non revoca gli inviti» |
| /api/me/* | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | la propria password, il proprio consenso, il proprio promemoria di idratazione, la propria esportazione; il promemoria di idratazione è del solo atleta (`403` allo staff) | test/security-http.test.js · /api/me/password · test/health-consent-http.test.js · /api/me/health-consent · test/hydration-reminder.test.js · «HTTP: il promemoria di idratazione si salva, parte una volta al giorno e non arriva spento o a obiettivo raggiunto» |
| /api/connections | GET | 401 | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | 200 | 200 | i servizi collegati sono dell’atleta: lo staff li legge dal profilo di quello con `?athleteId=` (`200`), senza `404`; l’atleta legge solo i propri anche chiedendone un altro; i token non arrivano al browser | test/roles-matrix.test.js · «coach: i servizi collegati dell’atleta», «senza atleta non si legge nessun servizio» e «atleta: i propri servizi collegati» |
| /api/connections/* | — | 200/401 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | 200 | 200 | il consenso vuole la sessione (401 senza), l'autorizzazione senza un consenso esplicito è 400, la revoca lascia il servizio scollegato, la sincronizzazione senza servizi è 200 con `results: []` (401 senza); il ritorno dal servizio è un rimando (302), con uno `state` sconosciuto porta `connessione=scaduta`; il webhook firmato di Open Health Sync risponde 401 con firma sbagliata, 200 con quella giusta e deduplica su `webhook-id` | test/security-http.test.js · «senza sessione il consenso non si legge», «dall’atleta il consenso si legge», «un servizio sconosciuto non ha un consenso», «senza un consenso esplicito non si collega», «senza sessione non si revoca», «il collegamento si revoca», «dopo la revoca il servizio è scollegato», «senza servizi collegati la sincronizzazione non fallisce», «senza sessione non si sincronizza» e «uno state che non esiste dice che è scaduto» · test/openhealthsync.test.js · «Open Health Sync: il webhook firmato avvia la sincronizzazione una volta sola e rifiuta firme false» |
| /api/ics-token | GET, POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | token personale del calendario `.ics`: lo genera e lo revoca solo l'atleta; il coach riceve `403` | test/ics-http.test.js · «HTTP: feed iCalendar dell’atleta, con token revocabile e senza dati clinici» (il coach `403`, la revoca e il feed vuoto prima di generarlo) |
| /api/passkeys/* | — | 200/401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | l'accesso con la passkey è pubblico, la gestione vuole la sessione | test/passkeys.test.js · «una rotta che non esiste non viene presa in carico» (405 sulle rotte sconosciute) |
| /api/passkeys | GET | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | l'elenco delle proprie passkey, mai di un altro; l'atleta non gestisce passkey | test/passkeys.test.js · «l’elenco mostra solo le proprie e non il materiale della credenziale» e «un atleta non gestisce passkey» |
| /api/security/* | — | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | secondo fattore della propria persona: attivare, confermare con codice, codici di recupero usabili una volta, disattivare con password e codice | test/security-http.test.js · «HTTP sicurezza: MFA, reset, revoca, riavvio, backup tecnico e sonde» (senza codice non si entra, il codice di recupero vale una volta) |
| /api/admin-reset | POST | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | solo con il token di ripristino dell'ambiente; il link di reset vale trenta minuti, una volta sola, senza credenziali nell'indirizzo | test/admin-reset.test.js · «il link di reset vale trenta minuti e si riconosce solo con il suo token» e «scaduto, già usato o con troppi tentativi il link non vale più» |
| /api/ops/* | GET, POST | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | solo con `x-backup-token`: senza token `403`; con il token la copia non porta sessioni, il bundle `/api/ops/backup-bundle` restituisce archivio e file degli allegati per il backup indipendente cifrato (`403` senza o con token sbagliato, `502` se un file manca) e la ricevuta di copia aggiorna la sonda | test/security-http.test.js · «HTTP sicurezza: MFA, reset, revoca, riavvio, backup tecnico e sonde» (`/api/ops/backup` senza e con token) · test/ops-probe.test.js · «HTTP sonde: /opsz usa il lavoro periodico interno e la copia di ripristino» · test/independent-backup.test.js · «HTTP: il bundle per il backup indipendente chiede il token tecnico e restituisce archivio e file» |
| /api/cron/* | POST | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 | solo con il token del cron (`x-cron-secret`) | test/security-http.test.js · «HTTP sicurezza: MFA, reset, revoca, riavvio, backup tecnico e sonde» (`/api/cron/tick` con `x-cron-secret` → `200`) |
| /api/coach-password | POST | 200/401 | 200 | 200 | 200/403 | 403 | 403 | 403 | 403 | senza sessione solo su installazione da configurare; il coach cambia la propria password conoscendo quella attuale (403 se sbagliata); l'amministratore assegna senza; il nutrizionista e il nutricoach non la toccano, nemmeno conoscendola (F-009 corretto) | test/security-http.test.js · «il coach cambia la propria password conoscendo quella attuale» · test/roles-matrix.test.js · «il nutrizionista non cambia la password del coach» e «il nutricoach non cambia la password del coach» |
| /api/admin-claim | POST | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | 200/403/409/429 | nessuna sessione richiesta: la rotta riconosce la password del coach; 403 se è sbagliata, 409 se non è disponibile (con `ADMIN_PASSWORD`, senza coach, o dopo 72 ore), 429 dopo troppi tentativi (F-008: i quattro casi sono in prova) | test/admin-claim.test.js · «la finestra dell’amministratore si apre una volta, solo nelle condizioni vere» · test/regression.test.js · il blocco per tentativi |
| /api/code | POST | 401 | 200/403 | 200/403 | 200 | 403 | 200/403 | 403 | 403 | imposta o rigenera la password di un atleta: chi ha `athletes:write` (coach, nutricoach, amministratore) e tocca l'atleta **senza proprietario o il proprio**; il coach di un altro atleta e il nutrizionista ricevono `403` · la proprietà non si assegna da sé (F-010 corretto) | test/roles-matrix.test.js · «il nutrizionista non imposta la password di un atleta», «un coach non imposta la password dell'atleta di un altro», «un coach non si prende l'atleta di un altro» |

| /api/ingest | POST | 401 | 401 | 401 | 401 | 401 | 401 | 401 | 401 | **non dipende dal ruolo**: il token personale (`Authorization: Bearer`, generato con `/api/ingest-token`) identifica l'atleta; senza token o con un token inventato `401`; con il token valido la voce con calorie va nel diario dell'atleta del token (`200`, `source: ingest`), una senza calorie si scarta; la stessa chiave di idempotenza con lo stesso contenuto non duplica e con contenuto diverso dà `409 idempotency-conflict`, e il registro riporta chiave ed esito | test/ingest-http.test.js · «HTTP: il diario da servizi esterni va all’atleta del token, e il token sbagliato non scrive» · test/idempotency-http.test.js · «HTTP: OpenAPI servita e scritture esterne idempotenti con registro di chiave ed esito» |
| /api/ingest-token | POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | genera il token personale di `POST /api/ingest`; lo genera e lo revoca l'atleta. Il token è mostrato **una sola volta** | test/ingest-http.test.js · «HTTP: il diario da servizi esterni va all’atleta del token, e il token sbagliato non scrive» (il token generato è quello che la rotta accetta) |
| /api/mcp | POST | 401 | 401 | 401 | 401 | 401 | 401 | 401 | 401 | **non dipende dal ruolo**: il token dell’accesso (`Authorization: Bearer`) identifica l’atleta e gli scope concessi; senza token o con uno revocato `401` (con `WWW-Authenticate` verso i metadati OAuth 2.1); ogni strumento legge o chiede solo dentro lo scope, e senza conferma dell’atleta non entra nel diario, nelle ricette, nel piano o nel piano gara; lo strumento `get_recovery` (scope `recovery:read`) legge sonno, HRV, frequenza a riposo, prontezza e ciclo nell’intervallo solo con il consenso ai dati di salute dell’atleta nella versione corrente (`health-consent` senza, nessun dato); gli strumenti di scrittura accettano `idempotencyKey` o `Idempotency-Key` senza duplicare un ritentativo, e il registro riporta chiave ed esito | test/assistant-http.test.js · «HTTP: accessi per assistenti con scope, conferma e revoca» · test/assistant-recovery.test.js · «get_recovery legge sonno, HRV, FC a riposo, prontezza e ciclo nell’intervallo, con il consenso» · test/mcp-oauth.test.js · «HTTP: OAuth 2.1 completo per l’MCP, consenso dell’atleta, tetti e revoca senza token nei log» · test/idempotency-http.test.js · «HTTP: OpenAPI servita e scritture esterne idempotenti con registro di chiave ed esito» |
| /api/assistant/* | GET, POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | gli accessi per assistenti sono dell’atleta: senza sessione `401`, lo staff `403`; l’atleta crea (serve il consenso esplicito e una scadenza di 30, 90 o 365 giorni), revoca, ruota e conferma o rifiuta le richieste; il token si vede una sola volta e ogni scrittura confermata porta nel registro chi l’ha chiesta | test/assistant-http.test.js · «HTTP: accessi per assistenti con scope, conferma e revoca» |
| /api/athlete-password | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200/403 | 200/403 | l'atleta cambia la **propria** password conoscendo quella attuale (`403` se è sbagliata, `400` se la nuova è corta); lo staff non la usa; `403` se l'amministratore ha spento «l'atleta può cambiare la propria password» | test/security-http.test.js · «l'atleta cambia la propria password» · test/roles-matrix.test.js · «il coach non cambia la password dell'atleta», «il nutrizionista non cambia la password dell'atleta», «senza sessione non si cambia la password», «senza la password attuale non si cambia», «la nuova password ha un minimo» e «con la casella spenta l'atleta non cambia la password» |

## A2 — Ruoli, permessi e proprietà dei dati

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/state | GET, PUT | 401 | 200 | 200 | 200 | 200 | 200 | ? | ? | lettura e salvataggio; `week` è della nutrizione, `dayLoad` dell'allenamento | test/duties-http.test.js · «il coach non scrive la dieta» |
| /api/pulse | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | novità e avvisi di chi è dentro | — |
| /api/backup-status | GET | 401 | 200 | 200 | 403 | 403 | 403 | 403 | 403 | stato delle copie | — |
| /api/admin/* | — | 401 | 200 | 200 | 403 | 403 | 403 | 403 | 403 | pannello: staff, copie, ripristino, integrità, quote e contatto di sicurezza (lo salva solo l'amministratore; un recapito non valido non entra) | test/security-contact.test.js · «HTTP: il contatto si salva nell’archivio, lo cambia solo l’amministratore, uno sbagliato non entra» |
| /api/reset | POST | ? | ? | ? | ? | ? | ? | ? | ? | azzeramento dei dati dimostrativi | — |

## A3 — Archivio, migrazioni e ripristino (nessuna rotta propria: si vede su `/api/state` e `/api/admin/*`)

Le attese di questo fronte non sono celle di ruolo: sono cose che si provano sui
**dati**. Ognuna nomina la prova che la tiene; una senza prova è il lavoro da
fare. L'ordine è quello del pericolo: prima si perde un archivio, poi si perde la
fiducia.

- **Un archivio di ogni versione precedente (v1…v17) si apre e conserva i dati**,
  e migrare due volte lo stesso archivio non cambia niente —
  `test/migrations.test.js` (la funzione); **e si apre su un'installazione di
  prova**: il server parte con uno `state.json` a schema v1, l'atleta di una
  volta ritrova nome, peso, settimana e il suo alimento (marcato `legacy`,
  `verified: false` dalla migrazione), l'accesso ricreato senza password si
  elenca in Integrità invece di essere inventato, chi lo usa entra e un secondo
  avvio conserva dati e password — `test/archive-old-install.test.js`.
- **Un archivio più nuovo del server si rifiuta e dice le due versioni**
  (`archive-too-new`), invece di aprirlo a metà — `test/migrations.test.js`.
- **Una copia esportata con `?credentials=1` porta le credenziali, e ripristinarla
  non cambia la password di nessuno**: l'atleta entra con quella di prima —
  `test/archive-http.test.js`.
- **Una copia senza credenziali non si ripristina in silenzio**: il ripristino
  risponde `409` con `credentials-missing`, e solo con `resetCredentials: true`
  procede e dice quanti accessi ha azzerato — `test/archive-http.test.js`.
- **Il ripristino vuole `confirm: "RIPRISTINA"` e un archivio vero**: senza
  conferma `400`, un corpo senza atleti `400` — `test/archive-http.test.js`.
- **Chi ha chiesto la cancellazione non torna indietro con un ripristino**: le
  pietre tombali valgono anche per la copia, e la risposta dice quante —
  `test/tombstone.test.js` · «la cancellazione registra la pietra tombale e il
  ripristino la rispetta» (legge il codice della rotta, non la chiama).
- **L'archivio si controlla da solo**: `GET /api/admin/integrity` elenca i
  problemi veri (atleta senza accesso, giorno che punta a uno schema che non c'è,
  personalizzazione su un pasto rimosso). L'amministratore legge `200` in
  `test/roles-matrix.test.js`; l'elenco su un archivio rotto apposta ha la sua
  prova in `test/archive-integrity.test.js` · «un archivio rotto apposta si
  elenca, e uno sano non inventa problemi»: i tre problemi compaiono con il loro
  codice e la riga dice chi (F-013: l'accesso perso si ricrea **senza** password
  e si elenca, invece di inventarne una che nessuno conosce). Chi non ha mai
  avuto una password compare come `atleta-senza-password`, informativo.
- **La copia fuori sede si nomina, scade e si carica** (una al giorno, conserva
  quello che dichiara, upload con un `fetch` finto) — `test/offsite.test.js`;
  **e si ripristina dalla rotta**: il server parte con un finto Supabase
  (`test/fake-sb.js`, precaricato, nessuna rete), la copia la scrive il
  servizio stesso con `POST /api/cron/tick` e il ripristino da
  `/api/admin/restore` la riporta — l'atleta entra di nuovo con la password di
  prima, scritta prima della copia, e non con quella del dopo (`credentialsReset:
  0`); le guardie valgono anche qui (senza conferma `400`, copia mancante e
  nome non valido rispondono lo stesso `404`) — `test/offsite-restore.test.js`.
  Il limite dichiarato: la finta rete copia *le chiamate*, non il servizio
  Supabase — il resto del percorso (il bucket vero, la chiave di servizio)
  resta coperto solo dalle attese di `test/offsite.test.js`.
- **La prova di ripristino non tocca i dati veri e rilegge le etichette dal
  codice** — `test/governance.test.js` · «prova di ripristino: le voci si leggono
  dal codice, non dalla copia salvata» (legge la rotta `restore-drill`).

## A4 — Nutrizione

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/nutrition | — | 401 | 404 | 404 | 404 | 404 | 404 | 404 | 404 | solo prefisso di guardia: non ha una rotta propria, le rotte vere stanno in `/api/nutrition/*` | test/roles-matrix.test.js · «senza sessione il prefisso /api/nutrition risponde 401» e «il prefisso /api/nutrition non è una rotta» (per amministratore, coach, nutrizionista, nutricoach e atleta) |
| /api/nutrition/* | GET, POST, DELETE | 401 | 200/400 | 200/400 | 200/400 | 200/400 | 200/400 | 200/400 | 200/400 | chiavi personali dei servizi nutrizionali: le imposta l'atleta per sé (il pannello Connessioni) e lo staff per l'atleta; la ricerca online senza chiave collegata risponde `400` che dice di collegarlo, un servizio sconosciuto `404`; la chiave non esce mai dal server | test/roles-matrix.test.js · «collega il proprio servizio nutrizionale», «la ricerca senza il servizio collegato chiede di collegarlo» e «nutrizionista: collega il servizio dell'atleta» |
| /api/food-search | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | la ricerca è di tutti i sessionati: il coach la usa nel diario dell'atleta e l'atleta nel proprio (F-015: le celle dicevano `403`, il server fa altro) | test/roles-matrix.test.js · «coach: cerca un alimento», «atleta: cerca un alimento» e «nutrizionista: cerca un alimento» |
| /api/research-search | GET | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | ricerca bibliografica: solo lo staff (P6/P7 letti dal codice, la prova dell'atleta è scritta) | test/roles-matrix.test.js · «l'atleta non cerca nella letteratura» |
| /api/share-drafts | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | bozze da verificare dalla condivisione: ognuno crea e vede le proprie (l'amministratore le vede tutte); la condivisione non registra niente da sola (UX-10) | test/share-drafts.test.js · «HTTP: la bozza condivisa resta dell'atleta, non registra niente e si conferma o scarta» |
| /api/share-drafts/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | confermare o scartare una bozza: la propria (l'amministratore tutte); quella di un'altra persona `403`, già confermata `409`, che non c'è `404` | test/share-drafts.test.js · «HTTP: la bozza condivisa resta dell'atleta, non registra niente e si conferma o scarta» |
| /api/recipes | GET, POST, PUT, DELETE | 401 | 200 | 200 | 403 | 200 | 200 | 200/403 | 403 | il catalogo lo scrive chi nutre (`recipes:write`), il coach lo legge (F-016: prima il server lo lasciava scrivere); l'atleta crea le sue private e non tocca le altre | test/roles-matrix.test.js · «il coach non scrive nel catalogo delle ricette», «nutrizionista: scrive nel catalogo delle ricette», «atleta: crea la propria ricetta privata» e «l'atleta non tocca le ricette del catalogo» |
| /api/recipes/* | GET, POST, DELETE | 401 | 200/403 | 200/403 | 403 | 200 | 200 | 200/403 | 403 | la ricerca è di tutti i sessionati; l'importazione nel catalogo è della nutrizione e quella da link (`POST /api/recipes/import-link`) restituisce una bozza senza salvare ed è anche dell'atleta; l'assegnazione (`recipes:publish`) non è del coach, che è l'unico dello staff a non averla | test/roles-matrix.test.js · «nutricoach: assegna la ricetta (ha il permesso)», «l'assegnazione non è del coach» e «nutrizionista: toglie l'assegnazione» · test/recipe-import-link.test.js · «HTTP: import-link restituisce la bozza, non salva da sola e rispetta ruoli e errori» |
| /api/plan-templates | — | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | modelli di settimana: si leggono, si creano e si tolgono dallo staff (salvarne uno non assegna niente) | test/roles-matrix.test.js · «coach: salva la settimana tipo», «coach: legge il modello salvato» e «coach: modello del piano (lettura)» · test/workflows.test.js · «nutrizionista: salva il modello di settimana» |
| /api/plan-templates/* | POST | 401 | 200 | 200 | 403 | 200 | 200 | 403 | 403 | applicare un modello assegna la dieta dei sette giorni: con la separazione lo fa chi nutre; l'atleta non lo tocca | test/roles-matrix.test.js · «nutrizionista: copia la settimana su un altro atleta» e «l'assegnazione non è del coach» (apply 403), «spenta la separazione, applica il modello» (404 su un modello che non c'è) · test/workflows.test.js · «nutrizionista: applica il modello alla settimana» |
| /api/plan/* | GET | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | proposta di adattamento del piano: staff, con l'atleta in `?athleteId=` | test/roles-matrix.test.js · «coach: proposta di adattamento del piano» e «l'atleta non legge la proposta di adattamento» |
| /api/food-log | — | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | diario alimentare: lo scrive l'atleta, soltanto lui (F-017: la matrice diceva `200` per la nutrizione, il server no); la dose corretta conserva la revisione | test/roles-matrix.test.js · «atleta: legge il proprio diario alimentare», «il diario non è di coach/nutrizionista/nutricoach», «atleta: scrive una voce del proprio diario», «atleta: corregge la dose della voce» e «atleta: elimina la voce» |

## A5 — Allenamento e calendario

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/calendar | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | tutti leggono; l'atleta solo i propri eventi e le proprie giornate speciali; senza due date `400` | test/roles-matrix.test.js · «senza due date il calendario non si legge», «coach: legge il calendario» e «atleta: legge il proprio calendario» · test/calendar-special.test.js · «GET /api/calendar porta le giornate del periodo e l'atleta vede solo le proprie» |
| /api/calendar/* | — | 200/401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | eventi, spostamento, segna come fatta (l'atleta solo le proprie), giornate speciali (solo lo staff che scrive gli allenamenti: `403` all'atleta, `403 training-role-required` al nutrizionista con la separazione dei compiti) e loro annullamento, seduta `.zwo`, invio a Intervals.icu, invio diretto a Garmin, COROS o Suunto quando il collegamento lo consente con esito e ultima sincronizzazione sulla seduta senza cambiare la seduta originale; il feed `.ics` è pubblico col token | test/workflows.test.js · «la seduta di un altro atleta non si scarica» · test/workout-send.test.js · «la seduta parte verso Garmin, COROS e Suunto e l’esito resta sulla seduta» · test/roles-matrix.test.js · «coach: mette in calendario la seduta dell'atleta» e «atleta: legge il proprio calendario» · test/session-copy.test.js · «toccare la copia non cambia l'originale» · test/calendar-reminders.test.js · «sedute lunghe e gare senza spam, con «Fatta» e piano approvato» · test/calendar-special.test.js · «rotta: solo lo staff segna e annulla, con i ruoli del calendario» |
| /api/athlete/* | — | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | piano, spesa, allenamento, base, modalità e menù: il proprio o quello del proprio atleta | test/nutrition-day.test.js · «il piano rilegge la settimana effettiva» e «il menù ideale si applica al mese» · test/workflows.test.js · «coach: /api/athlete/training» (il carico) e «coach: /api/athlete/shopping» · test/roles-matrix.test.js · «nutrizionista: assegna la dieta del giorno» |
| /api/athlete-tests | POST, DELETE | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | test fisiologici: staff con `tests:write` | test/roles-matrix.test.js · «nutrizionista: registra una valutazione» e «l'atleta non scrive le valutazioni» · test/workflows.test.js · «coach: registra una valutazione» e «nutricoach: registra una valutazione» |
| /api/weight-goal | GET, POST | 401 | 200 | 200 | 200 | 403 | 200 | 403 | 403 | obiettivo di peso: allenamento | test/roles-matrix.test.js · «coach: fissa l'obiettivo peso», «il nutrizionista non fissa l'obiettivo peso» e «l'atleta non fissa l'obiettivo peso» |
| /api/carb-periodization | GET, POST | 401 | 200 | 200 | 200 | 403 | 200 | 403 | 403 | periodizzazione dei carboidrati: l'impostazione è del coach | test/roles-matrix.test.js · «coach: imposta la periodizzazione dei carboidrati» e «il nutrizionista non imposta la periodizzazione» |
| /api/carb-periodization/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | il calcolo è la scheda dell'atleta (F-020: la riga mescolava l'impostazione con il calcolo) | test/session-copy.test.js · «l'atleta calcola la propria periodizzazione» (5 g/kg × 69 kg = 345 g, a mano) e «il calcolo non è dello staff» |
| /api/race-fuel | POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | piano gara dai dati dell'atleta: non è di un ruolo | test/roles-matrix.test.js · «coach: piano gara» e «atleta: piano gara» |
| /api/race-fuel/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | traccia GPX della gara: la leggono coach e atleta, chi la sceglie | test/session-copy.test.js · «il coach legge la traccia GPX» e «l'atleta legge la stessa traccia» (dieci minuti, distanza dai punti) |
| /api/activities/* | GET, POST | 401 | 200 | 200 | 200 | 200/403 | 200/403 | 200/403 | 200/403 | revisione del piano su un'attività (`activities:review`, che solo coach e amministratore hanno: F-019), correzione dei picchi di FC o GPS (`/api/activities/fix`: la fa l'atleta sulle proprie attività, `200`, e `403` su quelle di un altro; lo staff con `activities:review`, nutrizionista e nutricoach `403`), meteo dell'attività con traccia GPS (`GET /api/activities/weather`: atleta sulle proprie attività, `200/403`; staff sulle attività dell'atleta scelto, `200`; nessun dato di salute inviato alla fonte pubblica) e foto e video dell'attività (`POST /api/activities/media`: solo l'atleta sulle proprie attività, `403` allo staff e su un altro atleta, `404` se l'attività manca; allegato protetto con posizione letta dal file, `400` per formato, dati o posizione non validi e `503` con ripristino; visibile all'atleta e allo staff e fuori dal piano alimentare); le guardie stanno prima del dato, quindi i divieti si provano anche senza attività | test/roles-matrix.test.js · «la revisione non è della nutrizione» e «l'atleta non registra la decisione»; il `200` del coach arriva col giro sui dati · test/activity-fixes-http.test.js · «HTTP picchi FC e GPS: l'atleta corregge e annulla, il coach sì, il nutrizionista no» (401, 403 di ruolo e di proprietà, 400, 404, 409, 200 con prima/dopo, persistenza e annulla identico) · test/activity-weather.test.js · «HTTP: meteo dell’attività con GPS, cache, staff, errori e attività senza traccia o data» · test/activity-media.test.js · «HTTP: l’atleta allega foto e video protetti, lo staff li apre e il piano non cambia» |
| /api/segments | GET, POST, DELETE | 401 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | segmenti personali sui percorsi GPS: `GET /api/segments` per l’atleta (solo i propri, `403 segments-own-athlete` su un altro) e per lo staff con `athleteId` (`400` senza, `404` atleta assente); `POST /api/segments` e `DELETE /api/segments` solo atleta proprietario (`403 segments-athlete-only` allo staff, `403 segments-own-athlete` su un altro atleta, `400` per nome, tratto o traccia non validi o limite di 50 segmenti, `404` per attività o segmento assenti, `409` archivio in caricamento, `503` con ripristino); registro `segment.create`/`segment.delete`; nome e punti sigillati a riposo; nessuna classifica pubblica | test/segments.test.js · «HTTP: l’atleta crea e confronta segmenti personali, lo staff li vede e gli altri no» |
| /api/upload-activity | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | il file dell'allenamento lo carica l'atleta | test/roles-matrix.test.js · «il file dell'allenamento lo carica l'atleta» (lo staff `403`) |
| /api/dynamic-plan | GET | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | piano di oggi per l'atleta | test/roles-matrix.test.js · «il piano dinamico è dell'atleta» e «atleta: legge il piano dinamico» |
| /api/intervals/* | — | 401 | 403 | 403 | 403 | 403 | 403 | 200/400 | 200/400 | leggere attività e benessere con la chiave dell'atleta: per lo staff `403`, per l'atleta `200` se collegato, `400` che dice di collegarlo | test/roles-matrix.test.js · «i servizi personali non entrano per lo staff» e «senza il servizio collegato il motivo è chiaro» |
| /api/garmin/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 501 | 501 | il collegamento diretto non è in questa build (F-018): il Garmin vero si collega con la chiave personale da Connessioni (`/api/connections/authorize`, A1), la rotta risponde `501` con la via d'uscita | test/roles-matrix.test.js · «il collegamento diretto risponde 501 e dice dove andare» e «nemmeno il collegamento diretto è per lo staff» · test/audit.test.js · «Garmin è offerto con la chiave personale, non con un token inesistente» |
| /api/wahoo/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 501 | 501 | come `/api/garmin/*`: niente token fittizi, l'importazione è un file FIT | test/roles-matrix.test.js · «il collegamento diretto risponde 501 e dice dove andare» |
| /api/trainingpeaks/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 501 | 501 | come `/api/garmin/*`: niente token fittizi, l'importazione è un file FIT | test/roles-matrix.test.js · «il collegamento diretto risponde 501 e dice dove andare» |
| /api/integrations/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | scollegare un servizio: l'atleta | test/roles-matrix.test.js · «scollegare è dell'atleta» (lo staff `403`) |
| /api/strava/* | — | 200/403 | 403 | 403 | 403 | 403 | 403 | 200/503 | 200/503 | il webhook è pubblico con il token di verifica; il resto è dell'atleta (F-019): auth-url senza credenziali risponde `503` che dice il motivo | test/roles-matrix.test.js · «collegare Strava è dell'atleta», «senza le credenziali si dice il motivo, non si finge un link» e «atleta: si scollega Strava anche senza collegamento» |

| /api/equipment | GET, POST, PUT, DELETE | 401 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | 200 | 200 | attrezzatura dell’atleta: bici, scarpe e parti con intervallo e scadenza, registro degli interventi e associazione alle attività; l’atleta legge e scrive le proprie (parti collegate a una bici o a delle scarpe, `400` per dati o genitore non validi, `404` per voce o attività assente, `409` archivio non pronto, `503` salvataggio non riuscito), lo staff legge con `?athleteId=` e non scrive (`403 equipment-athlete-only`); un altro atleta riceve `403 equipment-own-athlete`; l’attrezzatura non è un dato di salute e non chiede il consenso | test/equipment.test.js · «HTTP: attrezzatura, intervento, scadenza, associazione all’attività e cancellazione» |
| /api/equipment/* | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | registro intervento (`POST /api/equipment/service`, con prossima scadenza che aggiorna la voce) e associazione o rimozione dell’attrezzatura da un’attività (`POST /api/equipment/assign`): solo l’atleta proprietario; lo staff `403 equipment-athlete-only`, un altro atleta `403 equipment-own-athlete`, `400` per dati non validi, `404` per voce o attività assente, `409` archivio non pronto, `503` salvataggio non riuscito | test/equipment.test.js · «HTTP: attrezzatura, intervento, scadenza, associazione all’attività e cancellazione» |

## A6 — Salute e dati sensibili

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/health | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | sonda: versione e stato dell'archivio; senza sessione `401` (F-021), i dettagli operativi solo all'amministratore | test/roles-matrix.test.js · «la sonda dello stato richiede una sessione» e «l'amministratore legge il dettaglio della sonda» |
| /api/health/* | GET/POST/DELETE | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | metriche, esami, visite, infortuni, foto dei progressi, misure corporee e diario del ciclo: con consenso, campi clinici e del diario sigillati a riposo; caricamento di foto, circonferenze e diario dell’atleta (`403 health-own-athlete` su un altro; `POST /api/health/cycle` upsert per data, `DELETE` con `404` se assente, `400` dati non validi); fase e previsione indicative senza diagnosi e senza modifiche al piano | test/health-consent-http.test.js · «senza consenso non si vede niente» · test/progress-photos.test.js · «HTTP: consenso, caricamento, timeline, confronto e visibilità solo atleta e staff» · test/body-measures.test.js · «HTTP: consenso, salvataggio cm/in e voce libera, timeline, trend, export e cancellazione» · test/cycle.test.js · «diario del ciclo: voci facoltative, sintomi noti e temperatura basale validata» e «HTTP: consenso, voci, riepilogo, export, cancellazione e piano intatto» |
| /api/attachments/* | GET | 401 | 200/404 | 200/404 | 200/404 | 200/404 | 200/404 | 200/403 | 200/403 | allegati sanitari: staff o atleta proprietario; altro atleta `403` (SEC-05) | test/sec-04-07.test.js · «HTTP SEC-04..07» |
| /api/checkin | POST | 401 | 403 | 403 | 403 | 403 | 403 | 409/200 | 409/200 | check-in del giorno: dell'atleta (F-021); senza consenso alla salute `409 health-consent`, con il consenso `200` | test/roles-matrix.test.js · «atleta: registra il check-in» (dopo il consenso) e «il check-in non è dello staff» · test/health-consent-http.test.js · il giro del consenso |
| /api/diary-import | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | import del diario: dell'atleta (F-021), con i conteggi nella risposta | test/roles-matrix.test.js · «atleta: importa il proprio diario da CSV» e «l'import del diario non è dello staff» |
| /api/diary-export | GET | 401 | 403 | 403 | 403 | 403 | 403 | 200/404 | 200/404 | esporta il diario del mese in CSV: dell'atleta (F-021), solo le sue voci; senza voci nel mese `404` («niente da esportare»), mese mancante o sbagliato `400` | test/diary-export.test.js · «HTTP: l’atleta esporta solo le proprie voci del mese e l’archivio non cambia» |
| /api/weights-export | GET | 401 | 403 | 403 | 403 | 403 | 403 | 200/404 | 200/404 | esporta i check-in del periodo in CSV: dell'atleta (F-021), solo i suoi check-in; senza check-in nel periodo `404` («niente da esportare»), periodo mancante, sbagliato o rovesciato `400` | test/weights-export.test.js · «HTTP: l’atleta esporta solo i propri check-in del periodo e l’archivio non cambia» |
| /api/athletes-export | GET | 401 | 200/404 | 200/404 | 200/404 | 403 | 403 | 403 | 403 | esporta l'elenco atleti in CSV per il coach e l'amministrazione: una riga per atleta con utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni; niente note né dati di salute, nessuna modifica all'archivio, senza atleti `404` («niente da esportare») | test/athletes-export.test.js · «HTTP: il CSV esce solo per coach e amministrazione, è completo e non tocca l’archivio» |
| /api/note | POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | nota della persona a chi la segue: dell'atleta (F-021) | test/roles-matrix.test.js · «atleta: scrive la propria nota» e «la nota è dell'atleta, non dello staff» |
| /api/annotations | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | annotazioni sull'andamento: le scrive chi le guarda, l'atleta per sé | test/roles-matrix.test.js · «coach: scrive un'annotazione sull'andamento» |

## A7 — Comunicazioni e canali

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/channels | GET | 401 | 200 | 200 | 200 | 403 | 403 | 200 | 200 | canali personali: coach/amministrazione e atleta; nutrizione esclusa | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/channels/* | — | 200/401/403/503 | 200 | 200 | 200 | 200/403 | 200/403 | 200 | 200 | contatto e collegamenti personali; webhook pubblici: firma errata 403, configurazione WhatsApp incompleta 503; registro consegne in sola lettura (`GET /api/channels/deliveries`) per tutto lo staff, atleta 403, filtri non validi 400, metodi diversi da GET 405 | test/a7-comms.test.js · casi Telegram/WhatsApp e contatto atleta temporaneo · test/channels-deliveries.test.js · «HTTP: registro consegne per canale ed esito, senza testo né dati di salute, in sola lettura» |
| /api/comms | GET | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | comunicazioni schedulate: tutto lo staff, non l'atleta | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/comms/* | — | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | modelli, voci ed esecuzione per tutto lo staff | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» e «retry della coda dopo il riavvio: l’avviso in-app esiste una sola volta» |
| /api/coach/* | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | novità per tutto lo staff, non per l'atleta | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/messages | GET, POST | 401 | 200/403 | 200/403 | 200 | 200 | 200 | 200 | 200 | thread leggibile dallo staff; scrittura esclusa all'admin, ammessa a coach/nutrizione/atleta | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/messages/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | segna come letto nei ruoli autenticati | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/notify-group | POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | avviso a un gruppo per tutto lo staff; con data e ora resta programmato e parte da solo (`scheduled: 1`), senza data parte subito; data o ora non valide `400` | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» e test/group-message-schedule.test.js · «HTTP: il messaggio di gruppo programmato parte da solo all’ora scelta e si annulla senza notifiche» |
| /api/notify-group/* | POST | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | annullamento di un messaggio di gruppo programmato (`404` se non c’è) e ritiro delle notifiche non lette di un invio (toglie le sole non lette, dice quante, senza non lette risponde `removed: 0`; invio non indicato `400`), per tutto lo staff | test/group-message-schedule.test.js · «HTTP: il messaggio di gruppo programmato parte da solo all’ora scelta e si annulla senza notifiche» e test/group-notif-withdraw.test.js · «HTTP: ritirare un invio toglie le sole notifiche non lette e lascia lette, altri invii e thread» |
| /api/groups/* | POST | 401 | 200 | 200 | 403 | 200 | 200 | 403 | 403 | piano collettivo del gruppo con eccezioni: chi decide la nutrizione, non il coach né l'atleta; anteprima senza scrivere, conferma con esclusi intatti | test/group-plan.test.js · «HTTP piano collettivo: anteprima, eccezioni, conferma, isolamento» |
| /api/groups | — | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | gruppi di atleti per tutto lo staff | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/challenges | GET, POST, DELETE | 401 | 200 | 200 | 200 | 200 | 200 | 200/403 | 200/403 | sfide di gruppo: GET per staff e atleta (l'atleta solo le sfide dei propri gruppi e lo stato filtrato), POST/DELETE solo staff; validazione titolo/abitudine/date (massimo 90 giorni), classifica di soli nomi e punteggi senza dati di salute (check-in solo con consenso), eliminazione del gruppo che porta via le sue sfide; `404` gruppo o sfida assenti | test/challenges.test.js · «HTTP: il coach crea le sfide, l’atleta vede solo le proprie e la classifica resta senza dati di salute» |
| /api/progress-shares | GET, POST, DELETE | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | solo l’atleta elenca, crea e revoca le proprie condivisioni in sola lettura dei progressi; lo staff riceve `403`; `400` categorie o durata non valide, `409` limite di condivisioni attive o archivio in caricamento, `404` condivisione di un altro atleta; il token si mostra una sola volta e in archivio resta l’impronta | test/progress-share.test.js · «HTTP: l’atleta crea e revoca le condivisioni, il link mostra solo le categorie scelte e nulla si modifica» |
| /api/progress-share/* | GET, POST | 200/404/405 | 200/404/405 | 200/404/405 | 200/404/405 | 200/404/405 | 200/404/405 | 200/404/405 | 200/404/405 | condivisione in sola lettura: senza sessione, con il token valido `200` e solo le categorie scelte (peso solo con consenso ai dati di salute), token inventato, scaduto o revocato `404`, una scrittura non modifica nulla (`405`) | test/progress-share.test.js · «la rotta pubblica legge solo il token valido, senza scrittura e con la scadenza» e «HTTP: l’atleta crea e revoca le condivisioni, il link mostra solo le categorie scelte e nulla si modifica» |
| /api/notifications | GET, POST | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | avvisi personali dell'atleta | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/notify-prefs | GET, POST | 401 | 200 | 200 | 200 | 403 | 403 | 200 | 200 | preferenze dell'atleta, coach e admin; `403 notify-prefs-role-required` alla nutrizione prima del body | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/push/* | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | Web Push: chiave pubblica VAPID e sottoscrizione del browser legata alla persona della sessione (atleta, coach, staff); la chiave privata e le sottoscrizioni restano sul server; indirizzo push non ammesso `400`, revoca solo delle proprie | test/push-http.test.js · «HTTP Web Push: chiave pubblica, sottoscrizione legata alla persona e revoca che non tocca gli altri» |
| /api/email-config | GET, POST | 401 | 200/403 | 200/403 | 200/403 | 200/403 | 200/403 | 403 | 403 | configurazione: GET per lo staff, POST solo admin | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/email-config/* | POST | 401 | 200 | 403 | 403 | 403 | 403 | 403 | 403 | prova di invio solo admin | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |
| /api/send-email | POST | 401 | 200/400 | 200/400 | 200/400 | 200/400 | 200/400 | 403 | 403 | email per lo staff; senza destinatario il dato di prova risponde 400, non invia | test/a7-comms.test.js · «A7: i canali, le comunicazioni e i gruppi rispettano i ruoli reali» |

## A8 — Assistente AI

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/ai/* | GET, POST | 401/302 | 200 | 200 | 200 | 200 | 200 | 200/403 | 200/403 | assistente personale; l'atleta vede e decide solo le proprie proposte di allenamento e legge solo le proprie attività (`/api/ai/session-reading` legge la seduta con la chiave personale di chi guarda senza salvare e senza cambiare piano o carichi; `/api/ai/recipe` propone da una foto una bozza di ricetta per chi scrive il ricettario — atleta e nutrizione, `403 ai-recipe-role` al coach — con la chiave personale, senza salvare e con la foto non conservata) | test/ai-session-reading.test.js · «la lettura usa la chiave personale di chi guarda e non tocca piano, carichi o archivio» · test/recipe-photo-ai.test.js · «la ricetta da foto usa la chiave personale, ammette atleta e nutrizione e non salva nessuna ricetta» e «HTTP: ricetta da foto, bozza non salvata, conferma con valori stimati da verificare» · test/ai-roles.test.js · «l’assistente propone per il proprio ambito, approva e rifiuta, senza toccare il piano da solo» (chiave privata, l'atleta non vede né approva/rifiuta la proposta del coach, approva la propria, calendario, istruzione ostile e assistente spento) · test/roles-matrix.test.js · «l'atleta propone solo per sé» |
| /api/auto/* | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200/403 | 200/403 | conti del giorno di un atleta: `/api/auto/daily` lo legge chi è sessionato (l'atleta solo il suo); `/api/auto/adherence` è dello staff (`403` all'atleta) | — |

## A9 — Interfaccia (nessuna rotta propria: si vede nelle azioni) — A10 sicurezza e A12 contratti stanno nelle rotte qui sopra

| Famiglia | Metodi | P0 | P1 | P2 | P3 | P4 | P5 | P6 | P7 | Esito atteso | Prova |
|---|---|---|---|---|---|---|---|---|---|---|---|
| /api/client-error | POST | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | errore del browser, registrato senza dati personali | — |
| /api/license | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | il testo della licenza | — |
| /api/ping | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | sonda minima | — |
| /api/theme | GET | 200 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | il tema dell'installazione | — |
| /api/product | GET | 401 | 403 | 403 | 403 | 403 | 403 | 200 | 200 | cruscotto del prodotto per l'atleta | — |
| /api/product/* | — | 401 | 200 | 200 | 403 | 403 | 403 | 200 | 200 | diario, piatto, favoriti, gara; `pilot` e `attention` per lo staff | — |
| /api/analytics | GET | 401 | 200 | 200 | 200 | 200 | 200 | 403 | 403 | analisi di uno o più atleti | — |
| /api/hydration | GET, POST | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | acqua bevuta | — |
| /api/barcode | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | lettura di un codice a barre | — |
| /api/coaching | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | riepilogo del rapporto di coaching | — |
| /api/coaching/* | — | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | richieste, carburante, coda, allergeni, equivalenze | — |
| /api/support | GET | 401 | 200 | 200 | 200 | 200 | 200 | 200 | 200 | FAQ filtrate per ruolo, contatti scelti dall’amministratore e richieste visibili al mittente o allo staff; senza sessione `401`, archivio non pronto `409` | test/support-http.test.js · «HTTP: il centro assistenza rispetta ruoli, contatti, richieste, stato e cancellazione» |
| /api/support/* | PUT, POST, PATCH | 401 | 200/400/403/404/503 | 200/400/403/404/503 | 200/400/403/404/503 | 200/400/403/404/503 | 200/400/403/404/503 | 200/400/403/503 | 200/400/403/503 | l’amministratore imposta i contatti (`PUT`, `403` agli altri, `400` se email, telefono o link non validi); qualsiasi persona con sessione invia una richiesta (`POST`, `400` per categoria, descrizione o consenso non validi, `409` al limite o archivio non pronto, `503` con ripristino) con dati tecnici facoltativi senza dati di salute; solo lo staff autorizzato cambia lo stato aperta/chiusa (`PATCH`, `403` all’atleta, `400` stato non valido, `404` richiesta assente); il mittente vede solo le proprie richieste | test/support-http.test.js · «HTTP: il centro assistenza rispetta ruoli, contatti, richieste, stato e cancellazione» |

## Come si aggiorna questa matrice

1. **Una famiglia nuova nel codice**: la build si ferma e dice il nome. Si
   aggiunge la riga con le otto attese **e** l'esito in parole; se l'attesa non si
   sa scrivere, quella rotta è il primo posto dove guardare nel fronte A2.
2. **Una famiglia tolta**: si toglie la riga. Il controllo rifiuta le righe che
   il codice non ha più, perché una documentazione che mente è peggio di nessuna
   documentazione.
3. **Una cella `?` si riempie** quando si è letto il codice o si è scritta la
   prova — non quando si spera. Una cella sbagliata è un difetto (`S2`), e va in
   [`FINDINGS.md`](FINDINGS.md).
4. **La colonna `Prova`** nomina il file e il caso (`PLAN.md` §10). Una riga senza
   prova non chiude il fronte A2: la matrice dice cosa deve succedere, la prova
   dice che succede.
