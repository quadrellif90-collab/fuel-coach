# Controllo a tappeto — il piano che resta

Questo file è il **metodo**, non il resoconto. Dice come si verifica ogni parte
del programma, in che ordine, e cosa una verifica deve lasciare dietro di sé
perché valga qualcosa. Lo legge qualunque agente riprenda il lavoro, anche se il
modello è cambiato: qui non c'è niente che dipenda dalla memoria di una
conversazione.

Tre file, sempre insieme:

| File | Cosa contiene | Quando si scrive |
|---|---|---|
| `audit/PLAN.md` | il metodo, i fronti, le persone, le onde, le trappole già viste | raramente, e solo con una ragione |
| `audit/STATE.md` | dove siamo: una riga per fronte, con la prova | nello stesso commit della verifica |
| `audit/FINDINGS.md` | ogni difetto trovato, aperto o corretto | appena si trova, **prima** di correggerlo |

Il registro si controlla da solo: `scripts/audit-plan.js` legge i tre file e
ferma il rilascio se non tornano (un fronte senza riga, uno stato inventato, un
«verificato» senza prova, un difetto chiuso senza la prova che lo chiude). Gira
nella build (`Dockerfile`, `node scripts/audit-plan.js --check`) e nella suite
(`test/audit-plan.test.js`). Un registro sciatto non arriva in produzione.

C'è un quarto file, e non è un registro di stato: `audit/MATRIX.md` è
**l'inventario della superficie**, una riga per famiglia di rotte e una colonna
per persona. `scripts/audit-routes.js` ricava le famiglie dal codice (`server.js`,
`mfa.js`, `routes/*.js`) e la build si ferma se una famiglia del codice non ha la
sua riga, o se una riga non corrisponde più a niente. Così una rotta nuova non
può entrare in silenzio: qualcuno deve aver scritto **chi** può usarla.

---

## 0. Il ciclo di lavoro di questo progetto

Prima del metodo, la meccanica: un agente che non sa come questo repository si
costruisce, si prova e si rilascia passa il primo giorno a indovinare.

**Cosa è.** Un server Node senza dipendenze (`node >= 20`, `server.js`), un
client senza framework (`index.html`, `app.js`, `extras*.js`), moduli puri
condivisi alla radice (`nutrition.js`, `calendar.js`, `statepatch.js`, …) e le
rotte dei reparti in `routes/`. Lo stato vive in un archivio JSON con una
versione di schema in `migrations.js`. Non c'è un database da avviare e non ci
sono pacchetti da installare: se una prova ha bisogno di un server, lo avvia in
processo.

**Il ciclo di un cambiamento.**

1. si legge il codice che quella regola possiede, non la memoria che se ne ha;
2. si scrive **prima** la prova che deve cadere (o si verifica che cada già);
3. si cambia il minimo che serve;
4. `npm run check` (la sintassi: l'elenco dei file sta in `package.json`), poi la
   suite;
5. `publish_preview` per il web, la build per tutto il resto: la verifica è la
   build, non la speranza;
6. versione, `CHANGELOG`, `WORKLOG`, documenti e testi dell'app **nello stesso
   rilascio**;
7. commit nello stile della storia (`fix(5.64.x): …`, `feat(…)`, `docs(…)`, in
   italiano e all'imperativo), push su `main`, deploy, sonda in produzione.

**La build è il collaudo.** Nello stadio `prova` del `Dockerfile` girano
`npm run check`, la scansione dei segreti (`scripts/secrets-check.js`), la suite
con la soglia di copertura (`scripts/coverage.js`, 30%), la prova di ripristino
(`scripts/verify-backup-restore.js`) e i due registri (`audit-plan.js --check`,
`audit-routes.js --check`). Se una cosa cade, l'immagine non si costruisce e la
produzione resta sulla versione precedente: non esiste un «dopo sistemo».

**La versione sta in cinque posti** e cambia tutta insieme: `package.json`,
`sw.js` (`fuel-coach-v…`), `server.js` (`APP_VERSION`), `index.html` (`?v=…`),
`README.md` («Versione corrente»). Una sola aggiornata è un cliente che serve
file vecchi dalla cache.

**Come si prova.** Le prove stanno in `test/*.test.js` e girano con
`node --test`. Quelle che toccano il server lo avviano in processo su una porta
effimera con un archivio temporaneo e non toccano mai la rete: `fetch` si
sostituisce con una funzione finta, i fornitori rispondono con testi scritti nel
test, le credenziali se le crea la prova. Una prova che chiama un servizio vero
non è una prova: è un caso.

**Cosa non si chiede all'ambiente.** Nessun pacchetto nuovo, nessun servizio a
pagamento, nessuna chiave vera, nessun dato di persona vera. Se una verifica
richiede per forza una credenziale reale (Intervals.icu, Strava, email, un
telefono), sta in §9 fra le **manuali** e resta dichiarata, non simulata.

**Dove si guarda quando la build cade.** `scripts/coverage.js` stampa le ultime
200 righe e, per ogni prova caduta, il nome e le prime righe dell'asserzione:
quel testo è la diagnosi. Un log che dice soltanto «1 su 767» ha il motivo più in
alto, e va letto tutto.

---

## 1. Le cinque regole

1. **La superficie si ricava dal repository, non dalla memoria.** Le rotte si
   leggono in `server.js`, le azioni dell'interfaccia in `app.js` e `extras*.js`,
   le variabili in `.env.example`, i permessi in `access.js`. Un elenco scritto a
   mano invecchia il giorno dopo; quello letto no.
2. **Nessun difetto si chiude senza una prova che prima falliva.** Se non si può
   provare, si scrive `senza prova` e il motivo — e resta aperto.
3. **Ogni verifica lascia una riga.** Una verifica che non aggiorna
   `audit/STATE.md` non è avvenuta: al prossimo agente risulterà da fare.
4. **Un fronte per volta, un rilascio verde per volta.** Versione, documenti e
   testi dell'app si allineano nello stesso rilascio della correzione.
5. **Niente costi, niente credenziali vere, niente dati di persone vere.** Le
   prove creano da sole i propri account e le proprie password. Gli account veri
   si usano solo per ciò che è dichiarato manuale (§9).

---

## 2. Come si comincia, senza memoria (venti minuti)

1. `WORKLOG.md`, prime 40 righe: l'ultimo rilascio, e soprattutto la riga **«Non
   verificato»** — è lì che si nasconde il lavoro rimasto indietro.
2. `audit/STATE.md`: la riga «Prossimo passo esatto». È vincolante finché non la
   si esegue.
3. Questo file, §7 (**le trappole già viste**). Non sono esempi: sono i difetti
   che questo programma ha avuto davvero, e si ripresentano nella stessa forma.
4. `git_log` (ultimi 5 commit) e `git_status`: cosa è appena entrato, cosa non è
   ancora rilasciato.
5. Si riprende dall'onda indicata in `STATE.md`, con la procedura del §6.

Se `STATE.md` e `WORKLOG.md` si contraddicono, vince `STATE.md` per il *cosa
resta da fare* e `WORKLOG.md` per il *cosa è già stato fatto*: e la
contraddizione è essa stessa un difetto da registrare (fronte A12).

---

## 3. Le persone: chi usa il programma, e come

Ogni fronte si verifica **dentro il percorso di una persona**, non in astratto:
i difetti di questo programma sono sempre stati «un ruolo che non riesce più a
fare il suo lavoro». Le persone sono undici; i ruoli con accesso sono cinque
(`admin`, `coach`, `nutrizionista`, `nutricoach`, `atleta`).

| Persona | Chi è | Percorso minimo (deve funzionare tutto, in fila) | Cosa deve essere impossibile |
|---|---|---|---|
| **P0** | chi non ha accesso | apre `/`, un link d'invito, il ritorno dell'assistente (`/api/ai/callback`), una sonda (`/healthz`), un webhook | vedere un dato, cambiare qualcosa che non sia la propria password o il proprio nome da un link di creazione |
| **P1** | amministratore dell'installazione | primo avvio (password generata), pannello, staff, archivio, backup, ripristino, canali, tema | restare chiuso fuori; perdere dati senza saperlo |
| **P2** | amministratore dello staff | entra, vede il pannello, cambia la **propria** password | cambiare la password dell'installazione, fare il lavoro di un altro ruolo |
| **P3** | coach | entra, atleti, calendario, seduta con durata e carico, file ZWO, invio a Intervals.icu, digest, messaggi | scrivere dieta, alimenti, ricette, base calorica, salute |
| **P4** | nutrizionista | entra, schemi, alimenti, ricette, menù ideale (giorno/settimana/mese), allergeni, salute, notifica del carico | scrivere sedute, carichi, periodizzazione, obiettivo peso |
| **P5** | nutricoach | entrambi i percorsi, senza cambiare account | restare bloccato da una delle due metà |
| **P6** | atleta nuovo (da invito) | apre il link, scrive il nome, sceglie la password, entra, onboarding in tre passi, check-in, un pasto | servirgli una password che nessuno conosce |
| **P7** | atleta in corso | oggi, piano, diario, training, salute, messaggi, profilo, il proprio assistente | leggere o toccare i dati di un altro atleta |
| **P8** | atleta senza accesso o disattivato | non entra; i suoi dati restano coerenti e invisibili agli altri atleti | comparire dove non deve, o sparire portandosi via i dati di altri |
| **P9** | servizi esterni | Telegram, WhatsApp, Strava, cron, token Health Auto Export, Intervals.icu, Garmin | scrivere senza firma; leggere oltre il proprio atleta |
| **P10** | chi compra e installa | `Docs/CONSEGNA.md` passo per passo, su un Supabase vuoto | trovare un passo che non funziona, o un documento che mente |
| **P11** | telefono e browser | installazione PWA, fuori linea, condivisione dal browser, tema, caratteri grandi, schermo stretto | un pulsante che non risponde, una schermata bianca, un testo illeggibile |

**Regola di lettura:** ogni fronte chiude quando **tutte** le persone che tocca
hanno attraversato il loro percorso, e i loro divieti rispondono con il codice
giusto (`401` senza sessione, `403` per il ruolo o la proprietà sbagliata, `400`
per il dato sbagliato) — non con un `200` e una schermata vuota.

### 3.1 Il lavoro di ogni persona, passo per passo

Un fronte non si verifica chiamando rotte: si verifica **attraversando un
percorso**. Questi sono i percorsi veri, nell'ordine in cui una persona li fa.
Se un passo non si riesce a fare, il difetto è lì — anche quando ogni singola
rotta risponde `200`.

**P3 · coach, una giornata.** Entra → *Atleti*: elenco, scheda atleta → carichi
dei giorni (`dayLoad`), periodizzazione, obiettivo di peso → *Calendario*: crea
la seduta con durata e carico → la scarica in `.zwo` o la manda a Intervals.icu
→ guarda le segnalazioni della seduta (senza atleta, senza durata, senza carico,
proposta dall'assistente, da rivedere) e le chiude → digest e messaggi →
l'assistente nel proprio profilo → esce. **Non deve mai poter scrivere** dieta,
alimenti, ricette, base calorica o salute.

**P4 · nutrizionista, una giornata.** Entra → *Atleti* → base calorica, schemi,
alimenti, ricette → *menù ideale*: giorno, settimana o mese, scelto a mano o
lasciato scegliere all'assistente → allergeni e salute → riceve l'avviso quando
il carico cambia e riadatta la dieta → esce. **Non deve mai poter scrivere**
sedute, carichi, periodizzazione o obiettivo di peso, e i canali gli rispondono
`403`.

**P5 · nutricoach.** Le due giornate sopra, nello stesso account, senza cambiare
persona e senza restare bloccato da una delle due metà.

**P6 · atleta nuovo.** Apre il link → scrive il proprio nome → sceglie la
password → entra → condizioni e consenso → onboarding in tre passi → un pasto nel
diario. **Non deve** servirgli una password che nessuno conosce, e il link non
deve poter cambiare altro.

**P7 · atleta in corso.** *Oggi*: piano, allenamento del giorno, spunta → diario:
pasti, acqua, peso, porzioni a occhio → calendario: cosa c'è e la seduta da
scaricare → messaggi con il coach → il proprio assistente → profilo: esporta i
dati, cancella l'account. **Non deve** vedere né toccare un altro atleta.

**P1 · amministratore dell'installazione.** Primo avvio e password generata →
pannello → staff → copie e ripristino → canali → *se* ognuno ha collegato il
proprio assistente (senza vedere le chiavi) → quote e integrità. **Non deve**
restare chiuso fuori, né perdere dati senza accorgersene.

**P2 · amministratore dello staff.** Entra, usa il pannello, cambia la **propria**
password. **Non deve** poter cambiare la password dell'installazione né fare il
lavoro di un altro ruolo.

**P0, P8, P9, P10, P11** restano quelli della tabella: chi non ha accesso, chi è
disattivato, i servizi esterni, chi compra e installa, il telefono.

---

## 4. I fronti

Quattordici. Ognuno ha un obiettivo, le domande fisse da farsi, come si verifica
e cosa significa «chiuso». Il numero di rotte e di azioni lo dà l'inventario del
§6, non questo file.

| Fronte | Nome | Onda |
|---|---|---|
| A1 | Accessi e sessioni | 1 |
| A2 | Ruoli, permessi e proprietà dei dati | 1 |
| A3 | Archivio, migrazioni e ripristino | 2 |
| A4 | Nutrizione | 3 |
| A5 | Allenamento e calendario | 3 |
| A6 | Salute e dati sensibili | 3 |
| A7 | Comunicazioni e canali | 4 |
| A8 | Assistente AI | 3 |
| A9 | Interfaccia, accessibilità e stati vuoti | 4 |
| A10 | Sicurezza applicativa | 4 |
| A11 | Esercizio e produzione | 2 |
| A12 | Contratti e documentazione | 4 |
| A13 | Prestazioni e scala | 2 |
| A14 | Consegna, vendita e pilota | 5 |

### A1 — Accessi e sessioni
*Persone*: P0–P8. **Obiettivo**: si entra, si esce, si torna, e nessuno resta
fuori o dentro per sbaglio.
**Domande fisse**: cosa succede dopo otto tentativi? La sessione si rinnova o si
riusa? Dopo l'uscita il cookie è morto davvero (`/api/session` deve dire
`role: null`, non `401` — è così che il client capisce)? Un riavvio del processo
conserva gli accessi, gli inviti e i loro tipi (`create` / `password`)? Un link
di sola password può cambiare il nome? Una passkey e una password convivono? Il
secondo fattore obbligatorio chiude qualcuno fuori?
**Come si verifica**: `search_files` `pathname === '/api/(login|logout|session|invites|password|code|mfa|passkeys|admin-claim)` con `file_glob: server.js`; poi `test/roles-matrix.test.js`, `test/password-restart.test.js`, `test/passkeys.test.js`, `test/invite-profile.test.js`.
**Chiuso quando**: ogni rotta di accesso ha una prova che la esercita dal ruolo
giusto e una che la rifiuta dal ruolo sbagliato, e il percorso P6 è provato dalla
creazione dell'atleta all'uscita.

### A2 — Ruoli, permessi e proprietà dei dati
*Persone*: P1–P8. **Obiettivo**: ognuno può fare il suo lavoro e solo quello;
tutti leggono, ognuno scrive il suo.
**Domande fisse**: il permesso dichiarato in `access.js` è lo stesso che il
server pretende? La separazione dei compiti vale anche col documento intero e
col salvataggio per differenza (`week` contro `dayLoad`, riferimento `base`)? Il
client nasconde ciò che il server rifiuta — e il server rifiuta anche quando il
client non nasconde niente? Si controlla **prima** la proprietà o **prima** la
validazione (l'ordine è ciò che rivela l'esistenza di un dato altrui)? Una rotta
nuova ha un ruolo scritto a mano invece di `isCoachRole`/`isNutritionist`?
**Come si verifica**: matrice rotte × persone in `audit/MATRIX.md` (colonne:
rotta, metodo, P0…P7, esito atteso, prova); `search_files` `role-required|permission-required|isStaff|isNutritionist|isCoachRole|can\(` su `server.js` e `routes/`; `test/duties-http.test.js`, `test/staff-roles.test.js`, `test/security-http.test.js`.
**Chiuso quando**: la matrice è completa (nessuna rotta senza esito atteso) e
ogni riga che dice `403` ha una prova.

### A3 — Archivio, migrazioni e ripristino
*Persone*: P1, P6–P8, P10. **Obiettivo**: niente si perde, niente si corrompe,
tutto torna indietro.
**Domande fisse**: cosa succede se il salvataggio cade a metà (rollback
completo)? Due persone che scrivono atleti diversi si sovrascrivono? Un vecchio
`state.json` (schema v1) arriva a v17 senza perdere campi? Il client riceve mai
un segreto (`sanitizeStateForClient`)? Cosa fa un archivio vuoto o enorme? Le
migrazioni sono idempotenti (due avvii di fila)? Il ripristino da copia è
provato in isolamento o solo dichiarato?
**Come si verifica**: `search_files` `sanitizeStateForClient|migrateState|statepatch|tombstone|quarantine`; `test/migrations.test.js`, `test/sync.test.js`, `test/statepatch.test.js`, `test/tombstone.test.js`, `test/restore-check.test.js`, `scripts/verify-backup-restore.js`.
**Chiuso quando**: un archivio nuovo, uno vecchio e uno ripristinato da copia
superano lo stesso giro di lettura, e nessuna risposta contiene una chiave.

### A4 — Nutrizione
*Persone*: P3–P7. **Obiettivo**: i numeri sono giusti e tracciabili.
**Domande fisse**: le calorie tornano con i macro (4/4/9)? Un dato mancante
diventa una stima? La grammatura scala con le porzioni senza deriva? Gli
allergeni si vedono e l'assistente li rispetta? Il menù ideale applicato a mese
imposta sette giorni e il predefinito del carico? La dieta segue il carico
quando è «automatico», e chi la scrive viene avvisato quando il carico cambia?
**Come si verifica**: `test/nutrition.test.js`, `test/portions.test.js`, `test/allergens.test.js`, `test/dish.test.js`, `test/equivalents.test.js`, `test/adherence*.test.js`; a mano, un giorno tipo con tre alimenti e il conto rifatto.
**Chiuso quando**: un giorno tipo, un mese applicato e un cambio di carico sono
provati end-to-end, con i numeri ricalcolati a mano una volta.

### A5 — Allenamento e calendario
*Persone*: P3–P7. **Obiettivo**: la seduta nasce, arriva, si carica, e il
calendario dice la verità.
**Domande fisse**: durata e carico si conservano (anche per differenza)? Le
segnalazioni compaiono e si chiudono? Il file ZWO è valido (XML, potenza,
minuti)? L'invio a Intervals.icu aggiorna invece di duplicare (`uid`)? Chi non
scrive l'allenamento riceve `403` **prima** di scoprire se la seduta è di un
altro? I blocchi 3:1 e lo scarico reggono il mese? La copia di una seduta su un
altro atleta non tocca l'originale? La seduta passata non rivista resta
segnalata?
**Come si verifica**: `test/workout.test.js`, `test/calendar.test.js`, `test/blocks.test.js`, `test/session-library.test.js`, il giro dei ruoli in `test/workflows.test.js`, `test/integrations.test.js` (richiesta con `fetch` finto).
**Chiuso quando**: una settimana di sedute di due atleti diversi è provata dal
calendario al file, e la notifica al nutrizionista è provata sul cambio di carico.

### A6 — Salute e dati sensibili
*Persone*: P1, P3–P7. **Obiettivo**: i dati sanitari si vedono da chi deve, si
cifrano a riposo, si cancellano quando si chiede.
**Domande fisse**: senza consenso cosa si vede (deve essere niente)? Il
nutrizionista vede i test ma non li scrive, e il coach il contrario? I campi
sanitari sono cifrati su disco (`fieldcrypto`) e leggibili solo dal server? Cosa
finisce nel registro (niente contenuti sanitari)? La cancellazione di un atleta
porta via anche i suoi allegati?
**Come si verifica**: `test/health-consent-http.test.js`, `test/blood.test.js`, `test/physio.test.js`, `test/fieldcrypto.test.js`, `test/privacy*.test.js`, `attachments.js`/`attachment-deletes.js` letti a mano.
**Chiuso quando**: consenso, cifratura e cancellazione sono provati su un atleta
di prova, e la risposta al client non contiene mai un campo cifrato in chiaro.

### A7 — Comunicazioni e canali
*Persone*: P3, P4, P5, P7, P9. **Obiettivo**: il messaggio arriva a chi deve, e
solo lui.
**Domande fisse**: chi legge un thread (l'amministratore legge e non scrive)? Il
nutrizionista che tocca un canale riceve `403 channels-role-required`? La firma
del webhook Telegram e il token WhatsApp sono verificati? Un promemoria parte
due volte? La coda sopravvive a un riavvio senza duplicare? Il digest settimanale
elenca chi non ha compilato?
**Come si verifica**: `test/channels.test.js`, `test/comms.test.js`, `test/messages-http.test.js`, `test/digest.test.js`, `test/strava-webhook.test.js`, `test/queue.test.js`.
**Chiuso quando**: un messaggio per atleta, un invio di gruppo e un promemoria
sono provati, e ogni canale rifiuta il ruolo sbagliato.

### A8 — Assistente AI
*Persone*: P1–P7. **Obiettivo**: ognuno ha il suo, propone senza decidere, e non
inventa.
**Domande fisse**: la chiave di uno è invisibile all'altro (nemmeno mascherata
all'amministratore: solo `connected`)? L'ambito segue il ruolo (atleta: solo
allenamento, solo per sé)? Approvare è l'unico punto in cui si scrive, e il
salvataggio fallito torna indietro **per intero** (alimenti compresi)? Un
alimento nuovo senza valori utilizzabili entra? Un nome esistente si duplica? Il
fornitore ostile o i dati della ricerca web possono dare istruzioni (injection)?
Cosa dice l'errore quando il fornitore non risponde o la chiave è scaduta?
**Come si verifica**: `test/ai.test.js`, `test/ai-engine.test.js`, `test/oauth.test.js`, `test/security-http.test.js`; `search_files` `ai-own-athlete|ai-domain|domainsFor` .
**Chiuso quando**: i cinque ruoli hanno provato proporre-approvare-rifiutare, e
un salvataggio fallito non lascia residui.

### A9 — Interfaccia, accessibilità e stati vuoti
*Persone*: P3–P7, P11. **Obiettivo**: ogni pulsante fa qualcosa, ogni schermata
regge il dato mancante.
**Domande fisse**: ogni `data-act` ha un gestore e ogni gestore è raggiungibile?
Un elenco vuoto dice cosa fare o resta bianco? Il caricamento fallito si può
riprovare? Il contrasto è sufficiente, i bersagli sono grandi abbastanza, il
focus si vede? Con lo schermo stretto e i caratteri grandi qualcosa si
sovrappone? Il tema scelto resta dopo un ricaricamento? Il service worker non
serve mai una API dalla cache?
**Come si verifica**: partire da `index.html` (compresi i moduli caricati) e
seguire ogni controllo fino al dispatch effettivo, distinguendo:
- Azioni `data-act` ordinarie: `onClick`/`act` di `app.js` e i relativi `case`,
  anche quando il produttore è un altro file.
- Azioni `x-*`: `app.js` le lascia ai listener di `extras*.js`; cercare nel
  modulo che le gestisce, non solo in quello che le genera.
- Altri attributi di azione, ad es. `data-nav`, `data-admin-tab`, `data-ai` e
  `data-gov`, più gestori diretti di moduli e campi: seguire il listener
  dell'evento reale (`click`, `change`, `input`, `submit` o `keydown`). Non
  confondere gli attributi che identificano un dato con quelli che avviano
  un'azione. Prima di rimuovere un gestore apparentemente senza chiamanti,
  controllare anche le azioni costruite a runtime e i rami di fallback.

Prove browser: `test/browser/ci/a11y.spec.js`,
`test/browser/ci/responsive.spec.js` (compresi 320 px),
`test/browser/ci/staff-roles.spec.js` e `test/browser/ci/reliability.spec.js`.
Prove Node: `test/ui.test.js`, `test/ui-load-retry.test.js`,
`test/contrast.test.js`, `test/theme-mode.test.js`, `test/service-worker.test.js`.
La build Docker esegue i controlli Node, non Playwright; il workflow browser
è manuale. Eseguire Playwright su server e archivio temporanei, senza canali
esterni reali.

**Chiuso quando**: nessuna azione dell'interfaccia è senza gestore, le prove
browser di accessibilità, responsive, ruoli e affidabilità passano, e passa
anche il controllo Node del contrasto.

### A10 — Sicurezza applicativa
*Persone*: tutte. **Obiettivo**: le difese dichiarate in `SECURITY.md` esistono
nel codice.
**Domande fisse**: CSRF su ogni scrittura? XSS: ogni `innerHTML` passa da un
escape? La CSP non è stata allargata per far passare qualcosa? Il rate limit
copre login e API? SSRF: gli indirizzi in uscita sono in lista (`outbound.js`,
`FC_AI_ALLOWED_HOSTS`)? Path traversal nella mappa `STATIC`? Limiti di dimensione
sugli upload? I token sono solo impronte SHA-256? Il registro non contiene
segreti né dati sanitari (`cleanMeta`)? Gli header di sicurezza ci sono su tutte
le risposte, errori compresi?
**Come si verifica**: `test/security.test.js`, `test/security-http.test.js`, `test/secrets.test.js`, `test/secrets-scan.test.js`, `test/outbound-url.test.js`, `test/securitytxt.test.js`; `search_files` `innerHTML` per contare i punti da rileggere.
**Chiuso quando**: ogni voce di `SECURITY.md` ha una riga di codice o una prova
che la sostiene — o viene tolta dal documento.

### A11 — Esercizio e produzione
*Persone*: P1, P9, P10. **Obiettivo**: quello che gira da solo gira, e si sa se
si è fermato.
**Domande fisse**: `/healthz`, `/readyz`, `/opsz` dicono il vero (versione,
lavoro, copia, cron)? Il lavoro periodico riparte dopo un risveglio? Le copie
fuori sede ci sono e sono recenti? La versione in esecuzione è quella del
repository (le cinque copie della versione: `package.json`, `sw.js`, `server.js`,
`index.html`, `README.md`)? Il `Dockerfile` copia ogni file che serve (un file
dimenticato è un `404` in produzione, non in locale)? La modalità manutenzione
lascia passare l'amministratore? Le quote avvisano prima di riempirsi?
**Come si verifica**: `test/ops-probe.test.js`, `test/docker-contract.test.js`, `test/install.test.js`, `test/quotas.test.js`, `test/stability.test.js`; poi le sonde vere in produzione dopo il deploy.
**Chiuso quando**: un deploy reale è stato seguito da sonda, e la versione
letta in produzione è quella del commit.

### A12 — Contratti e documentazione
*Persone*: tutte, P10 soprattutto. **Obiettivo**: quello che i documenti
promettono è quello che il codice fa.
**Domande fisse**: ogni rotta citata nei documenti esiste, e ogni rotta pubblica
è citata? I codici di errore dei documenti sono quelli veri? I ruoli descritti
sono cinque e coerenti in `README`, `ADMIN`, `GUIDA-COACH`, `SECURITY`? Il
`CHANGELOG` dice il vero sull'ultimo rilascio? Il `WORKLOG` ha una riga «Non
verificato» onesta? La roadmap si calcola (`node scripts/roadmap.js --check`)?
`scripts/package.js` esce con `0`? C'è un riferimento a un ambiente che il
cliente non ha?
**Come si verifica**: `test/api-docs.test.js`, `test/roadmap.test.js`, `test/package.test.js`, `test/audit-plan.test.js`; lettura incrociata di `Docs/API.md` contro le rotte vere.
**Chiuso quando**: nessuna affermazione dei documenti è smentita dal codice, e i
riferimenti a strumenti interni di sviluppo sono spariti da ciò che si consegna.

### A13 — Prestazioni e scala
*Persone*: P1, P3, P7, P11. **Obiettivo**: con venti atleti va veloce, con molti
di più non si ferma.
**Domande fisse**: quanto pesa `/api/state` e cosa succede a 200 atleti? Il
salvataggio per differenza riduce davvero il traffico? Ci sono letture ripetute
dello stesso archivio in una richiesta? Il tetto delle notifiche e delle voci del
diario taglia o cresce senza fine? Il client rielabora 256 kB ogni due minuti
(ETag/304)? Un atleta con migliaia di voci del diario resta usabile?
**Come si verifica**: `test/bulk-scale.test.js`, `test/archive-size.test.js`, `test/state-etag.test.js`, `test/bubble*`; misura dichiarata (non «sembra veloce»).
**Chiuso quando**: c'è un numero misurato prima e dopo, e una soglia scritta.

### A14 — Consegna, vendita e pilota
*Persone*: P10, P1. **Obiettivo**: un cliente nuovo arriva a usarlo senza
chiamare nessuno.
**Domande fisse**: i sei passi di `Docs/CONSEGNA.md` funzionano su un Supabase
vuoto? Le variabili obbligatorie bastano? Il primo avvio genera la password e la
scrive una volta? I dati dimostrativi nascono e si cancellano? Il pacchetto è
completo e `PROVENANCE.txt` è rigenerato? Cosa non è compreso è detto prima,
non dopo?
**Come si verifica**: `scripts/package.js`, `scripts/provenance.js`, i passi di
`CONSEGNA.md` eseguiti su un'installazione di prova; `Docs/PILOT.md` per i
criteri di fermata.
**Chiuso quando**: un'installazione da zero è stata fatta seguendo solo il
documento, e ogni passo che ha richiesto una telefonata è diventato una riga del
documento.

---

## 5. Le onde

L'ordine non è arbitrario: ogni onda rende vere le successive.

| Onda | Fronti | Perché qui | Rilascio |
|---|---|---|---|
| **0** | — | l'impianto: metodo, registro, controllo automatico, inventario della superficie | 5.64.103–5.64.104 |
| **1** | A1, A2 | la porta e i ruoli: ogni altra verifica è un'affermazione su *chi* può farlo. Se la porta è sbagliata, le prove dei reparti non valgono niente | da 5.64.104 |
| **2** | A3, A13, A11 | i dati e l'esercizio: una scrittura persa invalida ogni prova di reparto | |
| **3** | A4, A5, A6, A8 | i due reparti, la salute, l'assistente: i numeri sbagliati fanno più male delle etichette sbagliate | |
| **4** | A7, A9, A10, A12 | la superficie: comunicazioni, interfaccia, sicurezza, contratti | |
| **5** | A14 e la ripassata | la consegna, e un secondo giro sui fronti toccati dalle correzioni (una correzione è essa stessa un rischio nuovo) | |

Un'onda può durare più rilasci. Non può chiudersi con un `S1` aperto, né con la
versione in produzione diversa da quella del repository. L'onda in corso la dice
`STATE.md`, non questa tabella: qui c'è l'ordine, là il punto.

---

## 6. La procedura di un'onda (sette passi)

1. **Congela.** `git_status` pulito; versione corrente nota; scrivi in `STATE.md`
   la data e il commit di partenza.
2. **Inventario.** La superficie non si scrive a mano: `audit/MATRIX.md` tiene una
   riga per famiglia di rotte e `scripts/audit-routes.js` la confronta col codice
   a ogni build. L'inventario del fronte è quindi **leggere le righe della matrice
   che quel fronte tocca** e riempirne le celle `?` con l'attesa vera, ricavata da
   `access.js` e dalle guardie delle rotte. `?` vuol dire «attesa ancora da
   scrivere» — è lavoro, non un difetto; `—` vuol dire che quella persona non ci
   arriva, e va detto perché; una famiglia senza riga ferma la build.
3. **Matrice attesa.** Per ogni voce scrivi cosa **deve** succedere e da chi.
   Questo è il momento in cui i difetti si vedono: quando l'attesa non si sa
   scrivere, il codice non è chiaro.
4. **Lettura difensiva.** Passa ogni voce sulle domande fisse di §4 e sulle
   trappole di §7. Ogni sospetto diventa subito una riga in `FINDINGS.md` (con
   gravità provvisoria): un sospetto che resta in chat è un sospetto perso.
5. **Prova che fallisce.** Scrivi l'asserzione **prima** della correzione, nel
   file di prove che possiede quella regola; se non ne esiste uno, in
   `test/audit-<fronte>.test.js`. La prova deve cadere per il motivo giusto: se
   passa subito, il difetto era un altro.
6. **Correzione minima.** Solo il necessario; testi e documenti del fronte
   allineati nello stesso rilascio; nessuna dipendenza nuova; nessuna funzione
   che non sia richiesta dal difetto.
7. **Rilascio e registro.** `npm run check`, scansione dei segreti, suite
   intera, `publish_preview`, commit, push, poi la sonda in produzione. Quindi:
   `FINDINGS.md` (stato `corretto`, prova, rilascio), `STATE.md` (stato del
   fronte, prova, data), `CHANGELOG.md`, `WORKLOG.md` con la riga «Non
   verificato». Il registro va **nello stesso commit** della correzione.

---

## 7. Le trappole già viste

Sono difetti veri di questo programma. Si ripresentano nella stessa forma: vanno
ricontrollati a ogni onda, anche se sembrano già risolti.

| # | Forma | La domanda da rifare |
|---|---|---|
| T1 | **Ordine dei motivi**: il tipo di un dato controllato prima di chi lo chiede, e l'errore rivela l'esistenza di un dato altrui | prima la proprietà, poi la validazione — sempre |
| T2 | **Cosa sopravvive a un riavvio**: una password rigenerata che nessuno conosce, il tipo di un invito perso | riavvia e rifai il percorso |
| T3 | **Cosa si può cambiare da un link**: un link di sola password che rinomina la persona | ogni link concede il minimo |
| T4 | **Doppia lettura del corpo**: la guardia legge il corpo, la rotta lo rilegge e trova il vuoto | il corpo si legge una volta sola |
| T5 | **Ruolo scritto a mano**: `createdBy: 'coach'` per chiunque | usa il ruolo vero, mai una costante |
| T6 | **Client non aggiornato**: la scrittura riesce, la lista resta ferma | dopo ogni scrittura, la risposta porta ciò che serve al client |
| T7 | **Ritorno parziale**: il rollback lascia residui (alimenti nuovi rimasti in libreria) | il ritorno indietro è completo o non è |
| T8 | **Il secondo amministratore**: trattato come amministratore dell'installazione | due ruoli distinti: installazione e staff |
| T9 | **Motivi nell'ordine sbagliato**: «manca la chiave» invece di «la seduta non è utilizzabile» | il motivo deve essere la causa vera |
| T10 | **GET con corpo**: il client HTTP rifiuta, la prova sembra rotta altrove | niente corpo nei GET |
| T11 | **`/api/session` con `role: null`**, non `401`: è così che il client sa di essere uscito | non «aggiustare» in `401` |
| T12 | **`Number('0') \|\| 8080`**: lo zero spariva e le prove si contendevano la porta | i valori veri passano, anche `0`, anche stringa vuota |
| T13 | **Date e ordinamento**: gli eventi dell'assistente sono ordinati per giorno | asserisci per data, non per posizione |
| T14 | **Il testo compresso**: due istruzioni su una riga sola dopo una correzione | rileggi il blocco modificato, non solo la riga |

---

## 8. Gravità e quando ci si ferma

| Gravità | Cosa significa | Cosa si fa |
|---|---|---|
| **S1** | blocca un uso reale, perde dati, espone dati sanitari o segreti, o permette di fare il lavoro di un altro ruolo | si ferma l'onda: si corregge, si prova, si rilascia subito |
| **S2** | un esito sbagliato (un numero, un divieto, un codice d'errore) che l'utente crede giusto | si corregge nell'onda, con la prova |
| **S3** | attrito, testo, documento, etichetta | si corregge se costa poco, altrimenti resta in `FINDINGS.md` con la sua onda |

Nessun fronte si chiude con un `S1` o `S2` aperto. Un `S3` può sopravvivere, ma
deve avere un numero di fronte e un'onda.

Un difetto corretto ma senza una prova che lo tenga chiuso si registra come
`corretto senza prova`: non è chiuso, è **debito**. Il conteggio lo tiene
separato apposta, perché è la prima cosa che un altro agente deve poter vedere:
il codice è cambiato e niente impedisce al difetto di tornare.

Un sospetto che si rivela **non** un difetto — mancava la prova, non la
correzione — si registra `senza difetto`: porta la prova e il rilascio come un
`corretto`, ma si conta a parte, perché non ha corretto niente e non deve
gonfiare il numero dei difetti chiusi.

---

## 9. Cosa qui non si può verificare (e resta dichiarato)

Queste voci sono **manuali**: nessun file del repository le dimostra, quindi non
si scrive «fatto» — si scrive chi le ha fatte e quando, oppure restano aperte.

- una chiave vera di un atleta su Intervals.icu, Strava, Garmin (le prove
  verificano la richiesta che parte, non la risposta del servizio);
- un caricamento reale di un file ZWO su Zwift o su un rullo;
- la consegna di un'email vera con un dominio verificato;
- un messaggio Telegram o WhatsApp vero su un numero vero;
- un monitor esterno su `/opsz` che avvisi quando il servizio si ferma;
- un'installazione da zero su un Supabase nuovo seguita riga per riga;
- il comportamento su un telefono vero con l'app installata.

---

## 10. Formato della prova

In `STATE.md` e `FINDINGS.md` una prova si scrive così:

```
test/workout.test.js · «la gara di un altro atleta risponde 403»
```

cioè **file** · **il nome dell'asserzione o del caso**, non il numero di riga
(che si sposta). Per una verifica fatta a mano:

```
manuale · P10 · installazione su Supabase nuovo · 09/12/2026, 25 minuti
```

Per una sonda in produzione:

```
Render · /healthz 5.64.103 · /opsz cron true backupRecent true
```

Una prova senza nome non è una prova: è una speranza.

---

## 11. Se cambia il modello: il protocollo dell'agente

Questo lavoro riprende spesso da un agente diverso, con memoria diversa e a volte
con un modello diverso. Il protocollo esiste perché la qualità non dipenda da chi
arriva.

### 11.1 I primi venti minuti (sempre, nello stesso ordine)

1. `WORKLOG.md`, prime 40 righe: l'ultimo rilascio e la riga **«Non verificato»**.
2. `audit/STATE.md`: «Prossimo passo esatto». È vincolante finché non lo si
   esegue; se è vago, riscriverlo è il primo lavoro.
3. `audit/PLAN.md` §7 (le trappole già viste) e §3.1 (i percorsi delle persone).
4. `git_log` (ultimi 5) e `git_status`: cosa è appena entrato, cosa non è ancora
   rilasciato.
5. `audit/FINDINGS.md`: i difetti aperti **e il debito** (`corretto senza prova`).
6. `audit/MATRIX.md`: le righe del fronte e quante celle `?` restano.

Poi si riprende dall'onda indicata in `STATE.md`, con la procedura del §6.

### 11.2 Le invarianti (non dipendono dal modello)

- Un fronte per rilascio, un rilascio verde per volta.
- Nessun difetto si chiude senza una prova che prima falliva. Se non si può
  provare, si scrive `corretto senza prova` e resta debito.
- La prova si scrive **prima** della correzione. Se passa subito, il difetto era
  un altro.
- Il registro (`FINDINGS`, `STATE`, `CHANGELOG`, `WORKLOG`) va **nello stesso
  commit** della correzione.
- Non si cambia il comportamento per far passare una prova.
- Non si aggiungono dipendenze, servizi o chiavi, e non si usano credenziali vere.
- La versione sono cinque file e si muovono insieme.
- Non si corregge a memoria: prima si legge il codice che possiede la regola.
- Non si dichiara verificato ciò che non è stato eseguito: la build è la prova, la
  sonda in produzione è la conferma.

### 11.3 Il blocco di passaggio (da scrivere prima di fermarsi)

Chiunque si fermi — fine turno, blocco, cambio di modello — lascia in `STATE.md`
queste cinque righe, e nessuna è facoltativa:

```
Prossimo passo esatto:  <il comando o la ricerca, non l'obiettivo>
Fronte e passo:         <A… , passo … di §6>
Cosa ho verificato:     <prova · «il caso»>   (o «niente»)
Cosa NON ho verificato: <e perché>
Rischio lasciato:       <cosa può rompersi se qualcuno riprende da qui>
```

Una riga vaga («continuare con A2») costa mezz'ora a chi arriva; una riga esatta
costa dieci secondi.

### 11.4 Quando le fonti si contraddicono

- `STATE.md` vince su *cosa resta da fare*; `WORKLOG.md` su *cosa è già stato
  fatto*.
- Il codice vince su entrambi per *cosa succede davvero* — e la contraddizione è
  un difetto da registrare (fronte A12).
- `audit/MATRIX.md` vince su ogni elenco di rotte scritto altrove: è l'unico che
  la build confronta col codice.
- Se build e registro dicono cose diverse, si sistema il registro: la build non
  mente.

### 11.5 Quando fermarsi

Ci si ferma, e si scrive, quando: la build non passa e non se ne capisce il
motivo dopo due tentativi onesti; serve una credenziale vera (§9); serve una
decisione che non è dell'agente (prezzi, visibilità, cosa si promette al
cliente); oppure il fronte richiede un cambio di schema che tocca dati di persone.
In quei casi si ferma **il fronte**, non il registro: `STATE.md` dice dove ci si è
fermati e perché.

### 11.6 Cosa non è negoziabile

Nessun `S1` aperto a fine onda. Nessuna versione in produzione diversa da quella
del repository. Nessun documento che promette ciò che il codice non fa. Nessun
«fatto» senza una riga che dica dove.
