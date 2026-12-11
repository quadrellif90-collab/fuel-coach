# Difetti trovati — il registro

Ogni difetto che il controllo a tappeto trova entra qui **prima** di essere
corretto: un sospetto che resta in chat è un sospetto perso. Il metodo e le
persone che li hanno incontrati stanno in [`audit/PLAN.md`](PLAN.md), lo stato
dei fronti in [`audit/STATE.md`](STATE.md).

## Gravità

| Gravità | Cosa significa |
|---|---|
| `S1` | blocca un uso reale, perde dati, espone dati sanitari o segreti, o permette di fare il lavoro di un altro ruolo |
| `S2` | un esito sbagliato (un numero, un divieto, un codice d'errore) che l'utente crede giusto |
| `S3` | attrito, testo, documento, etichetta |

## Stato

| Stato | Cosa significa |
|---|---|
| `aperto` | il difetto c'è ancora, oppure la correzione non è stata fatta |
| `corretto` | corretto **e** tenuto chiuso da una prova: il rilascio è scritto |
| `corretto senza prova` | il codice è cambiato ma nessuna prova lo tiene chiuso: è debito, e si paga |
| `senza difetto` | non era un difetto del codice: mancava la prova, e ora c'è. Si chiude con prova, rilascio e data |

## I difetti

Quattro funzioni, dieci colonne. `Prova` si scrive `file · «il caso»` (formato in
`PLAN.md` §10); per una verifica a mano, `manuale · P10 · …` con la data.

| ID | Gravità | Fronte | Persona | Sintomo | Causa | Correzione | Prova | Rilascio | Stato |
|---|---|---|---|---|---|---|---|---|---|
| F-001 | S1 | A1 | P6 | Dopo un riavvio l’accesso di un atleta creato da un invito aveva una password che nessuno conosceva | `rebuildAuth` generava una password per un accesso che nessuno aveva ancora impostato | L’accesso resta senza password finché il link non la fa scegliere; il tipo dell’invito vale più della password | test/invite-profile.test.js · «nessuna password prima del link» | 5.64.102 | corretto |
| F-002 | S2 | A5 | P7 | Un altro atleta scopriva che una seduta esistente è una gara | Il file ZWO controllava il tipo prima di chi lo chiede, e l’errore rivelava l’esistenza del dato | Prima la proprietà, poi il tipo: `403` prima di `400` | test/workflows.test.js · «la gara di un altro atleta non si scarica: nemmeno il suo tipo si legge» | 5.64.102 | corretto |
| F-003 | S2 | A1 | P6 | Un link di sola password accettava `name` e rinominava la persona | La rotta leggeva il nome senza guardare il tipo di invito | Il nome si accetta solo dove la pagina lo chiede, cioè nel link di creazione | test/invite-profile.test.js · «il nome resta quello che l’atleta aveva» | 5.64.102 | corretto |
| F-004 | S3 | A5 | P3 | Senza la chiave Intervals.icu una gara rispondeva «manca la chiave» | La chiave si controllava prima della seduta | La seduta si controlla prima: `workout-not-usable` | test/workflows.test.js · «il motivo è la seduta, non la chiave» | 5.64.102 | corretto |
| F-005 | S3 | A9 | P3 | Dopo «Invita atleta» la lista Atleti restava ferma finché non si ricaricava la pagina | La risposta non portava l’atleta creato e il client non lo aggiungeva | La risposta porta l’atleta creato con il suo nome; il client lo aggiunge subito | — | 5.64.102 | corretto senza prova |
| F-006 | S3 | A12 | P10 | `.env.example` cita un ambiente di sviluppo che chi compra non ha | Testo di sviluppo rimasto in un file che finisce nella consegna | Togliere il riferimento e lasciare solo Render e il file locale | — | — | aperto |
| F-007 | S1 | A2 | P4 | Il nutrizionista e il nutricoach potevano impostare la password di qualunque atleta, pur non avendo `athletes:write` | `server.js` · `/api/code`: la guardia era `isStaff`, e la rotta chiama «accesso non consentito» senza dire quale permesso manca | La password di un atleta la imposta chi ha `athletes:write` (coach, nutricoach, amministratore); la variante `/api/admin/athlete-password` resta del solo amministratore; il rifiuto porta il codice `athletes-role-required` | test/roles-matrix.test.js · «il nutrizionista non imposta la password di un atleta» e «il nutricoach imposta la password di un atleta come il coach» | 5.64.105 | corretto |
| F-010 | S2 | A2 | P3 | «sui propri atleti» non era esprimibile: l'atleta non aveva nessun legame con un coach, e lo staff vede tutti gli atleti | `migrations.js` (schema v18) e `server.js` (`/api/code`, `applyStatePatch`): mancavano il campo `coachId` e la guardia sulla proprietà | Il legame atleta → coach esiste (`coachId`, migrazione **additiva** che non inventa proprietari); `/api/code` tocca l'atleta senza proprietario o il proprio, e un altro coach riceve `403 athletes-own-coach`; la proprietà non si cambia da fuori (stesso `403`); l'amministratore assegna; l'atleta creato dal coach è suo | test/roles-matrix.test.js · «un coach non si prende l'atleta di un altro» e «un coach non imposta la password dell'atleta di un altro», cadute `200 !== 403` prima della correzione · test/migrations.test.js · «v17 → v18 aggiunge la proprietà senza inventarla» | 5.64.106 | corretto |
| F-008 | S2 | A1 | P1 | La matrice A1 dice `/api/admin-claim` senza sessione, ma la prova che la chiude controllava solo il blocco per tentativi: i quattro casi di disponibilità non erano coperti | Non era un difetto del codice: `adminClaimAvailable()` ha già le quattro condizioni (variabile, coach, 72 ore, password generata); mancava la prova | Nessuna al codice. La prova ora copre: con `ADMIN_PASSWORD` → 409, senza coach → 409, finestra di 72 ore scaduta → 409, password generata e valida → 403 con il coach sbagliato, 400 con una nuova password corta, 200 con una valida, il primo accesso dell'amministratore e la finestra chiusa dopo | test/admin-claim.test.js · «la finestra dell’amministratore si apre una volta, solo nelle condizioni vere» | 5.64.107 | senza difetto |
| F-009 | S2 | A2 | P4 | `/api/coach-password` dichiara «riservato a coach e amministratore», ma il nutrizionista e il nutricoach passano la guardia: conoscendo la password del coach la cambiano, e chi entra per la dieta può chiudere fuori chi allena | `server.js` · `/api/coach-password`: il controllo era `!access.isStaff(sess.role)`, quindi ogni staff passava; il messaggio non corrispondeva alla regola | La password dell'accesso `coach` la cambia il coach stesso o l'amministratore; il nutrizionista e il nutricoach ricevono `403 coach-password-role-required`, prima della lettura del corpo (T1) | test/roles-matrix.test.js · «il nutrizionista non cambia la password del coach» e «il nutricoach non cambia la password del coach», cadute `200 !== 403` prima della correzione · test/security-http.test.js · «il coach cambia la propria password» | 5.64.108 | corretto |
| F-014 | S2 | A11 | P1 | In produzione la build si ferma da 5.64.107, e nessuna correzione arriva: l'auto-deploy è acceso e ogni push la fa partire, ma **ogni** build cade su quattro prove HTTP che dicono «il server non è partito» | Quattro file (`test/health-consent-http.test.js`, `test/ics-http.test.js`, `test/ingest-http.test.js`, `test/ops-probe.test.js`) aspettavano il server per **dieci secondi** (200 × 50 ms), mentre la regola del progetto — scritta in `test/product-http.test.js` — è trenta. Nella build di Render, che ha meno CPU e avvia 790 prove insieme, l'avvio supera i dieci secondi e le quattro cadono: la build si ferma, il deploy non arriva, e la produzione resta alla 5.64.106 | L'attesa è **trenta secondi** (300 × 100 ms) nei quattro file, con il ciclo che esce subito quando il processo muore (un guasto vero resta visibile). La prova di `/opsz`, che durava 30 secondi in tutto, ora ne ha 120 | sonda: i log della build `bld-dce04nm0tbcc73dka340` su Render nominano i quattro file; `test/product-http.test.js` documenta già la regola dei trenta secondi · la build `bld-dce2cjm0tbcc73fnqp0g` della 5.64.119 dice «prove 790/790» e il deploy è `live` | 5.64.119 | corretto |
| F-013 | S2 | A3 | P1 | L’archivio controlla sé stesso, ma un atleta che perde l’accesso non compare mai nell’elenco: il riavvio gliene inventa uno con una password che nessuno conosce, e la scheda Integrità dice che va tutto bene | `server.js` · `rebuildAuth`: chi nell’archivio non ha più un accesso riceveva una password casuale (`migrateCredential({ code })`), quindi la regola `atleta-senza-accesso` di `/api/admin/integrity` non poteva scattare: l’accesso c’era, la password no | Un accesso che l’archivio non ha più si ricrea **senza password** (`noPassword`) e il suo identificativo entra nella ricevuta del caricamento, che `/api/admin/integrity` legge come `atleta-senza-accesso` (grave); chi non ha **mai** avuto una password compare come `atleta-senza-password` (informativo: è la coda di lavoro dell’amministratore). La stessa regola vale per il ripristino, per il salvataggio dell’archivio e per la modifica a pezzi | test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi», caduta `atleta-senza-accesso` assente prima della correzione | 5.64.118 | corretto |
| F-012 | S1 | A3 | P1 | L'amministratore ripristina l'archivio che ha scaricato dal pannello e tutti gli atleti restano fuori: la risposta dice «ok», e la password che avevano non vale più | `/api/admin/export` senza `?credentials=1` toglie `state.auth`; il ripristino ricostruisce gli accessi con `rebuildAuth`, che per chi non ha più credenziali ne genera una nuova, e la risposta non dice quante | Una copia **senza credenziali** non si ripristina da sola: il ripristino risponde `409 credentials-missing` e nomina la via d'uscita, e solo con `resetCredentials: true` procede e dice quanti accessi ha azzerato. Una copia con le credenziali non azzera niente | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice», caduta `undefined !== 0` (la risposta non diceva niente) e `200 !== 409` (il ripristino silenzioso partiva) | 5.64.117 | corretto |


## Come si aggiunge un difetto

1. **Prima di correggerlo**: la riga si scrive con sintomo, causa probabile e
   gravità provvisoria, stato `aperto`. Se il fronte non era in lavorazione, si
   corregge la gravità quando si capisce meglio — non si cancella.
2. **Sintomo prima della causa**: chi lo legge deve poterlo riconoscere
   dall’esterno («il pulsante non fa niente»), non dalla riga di codice.
3. **La correzione si scrive come una regola**, non come un elenco di modifiche:
   «prima la proprietà, poi il tipo» è una regola che vale anche altrove.
4. **Chiusura**: stato `corretto`, prova e rilascio. Se la prova non c’è, è
   `corretto senza prova` e resta visibile nel conteggio: è la prima cosa da
   pagare, e non si finge.
5. Un difetto che non è di questo programma (un limite del piano gratuito di
   Render, per esempio) non entra qui: sta in `Docs/ADMIN.md`, § limiti noti.

| F-011 | S2 | A11 | P1 | La produzione resta sulla 5.64.106 da molte ore mentre il repository è alla 5.64.114: i rilasci 107–114 non sono in produzione, e le correzioni F-007, F-009 e F-010 non sono attive per le persone che usano il sito | `/opsz` dice `uptimeMinutes: 957`: il processo non è stato riavviato da un deploy; i commit sono su `main` ma Render non ha costruito o pubblicato dopo il 106. La build del preview passa, quindi il codice è buono: manca il deploy | La causa vera è **F-014**: l'auto-deploy era acceso (`autoDeployTrigger: commit` su `main`) e ogni build cadeva nella fase di prova | sonda: Render API · `GET /services/{id}/deploys` dice `dep-dce2cjm0tbcc73fnqp00` `live` · `/healthz` 5.64.119 · `/opsz` `uptimeMinutes: 1` | 5.64.119 | corretto |
