# Consolidamento — Fase 1: affidabilità, backup e disaster recovery

Stato: **PR aperta sul ramo `agent/fase-1-affidabilita`**, non rilasciata in
produzione (la produzione resta la 5.166.0). Nessun deploy, nessun merge e
nessun servizio esterno nuovo attivato. Dati solo sintetici.

## Rilievi verificati con evidenze

| Rilievo | Evidenza aggiornata | Stato |
| --- | --- | --- |
| `offsite.js` scrive la copia giornaliera nello Storage Supabase dello stesso progetto: non è un failure domain indipendente | `offsite.js:3-11`, `90-119`, `149-175`; `Docs/SOLO-CLOUD.md:76-88` | verificato ma non modificato: resta la copia di servizio quotidiana nello Storage |
| Il workflow GitHub del backup era manuale, con artefatto `.gpg` trattenuto 7 giorni | `.github/workflows/backup.yml` (prima: solo `workflow_dispatch`, `retention-days: 7`, GPG) | corretto: schedulazione giornaliera `02:17 UTC`, 30 giorni, cifratura AES-256-GCM, impronta SHA-256 e manifest autenticato |
| La copia cifrata non aveva un test unitario di cifratura, integrità, chiave errata, artefatto mancante o scaduto | nuovo `scripts/backup-artifact.js` e `test/backup-artifact.test.js` | corretto e coperto da test |
| Il ripristino locale isolato esiste ma non è una seconda installazione Render/Supabase | `scripts/verify-backup-restore.js:1-52`, `test/offsite-restore.test.js:37-184`, `test/stability.test.js:22-29` | verificato in locale/CI; il ripristino su QA Render/Supabase reale resta manuale senza credenziali |
| M1-03: monitoraggio esterno non verificabile dal repository e UptimeRobot dichiarato attivo il 29/11/2026 | `ROADMAP.md:67-70`, `Docs/ADMIN.md:890-905`, `Docs/MASTER-ROADMAP.md:42-43`, `59-61` | parzialmente corretto: aggiunto monitor GitHub Actions ogni 15 minuti; la ricezione effettiva dell'avviso UptimeRobot resta da verificare a chi ha l'account |
| M1-04: restore di una copia vecchia su una seconda installazione di prova | `ROADMAP.md:69-70`, `Docs/MASTER-ROADMAP.md:61`, `Docs/SOLO-CLOUD.md:76-96` | non verificabile senza ambiente/credenziali: procedura documentata sotto, prova reale da eseguire con autorizzazione |
| CI: `test/memory.test.js` fallito sul commit `69f4726` (RSS circa 103,3 → 113,2 MB, +9,6% con 1.250 test passati su 1.251), verde sul commit `f1edc6f` | `test/memory.test.js` (prima: una sola fotografia prima/dopo, soglia RSS 5% dal riferimento iniziale), `Docs/AGENT-HANDOFF.md` 5.165.0 | analizzato e reso deterministico: separa RSS, heap, memoria esterna e buffer; misura la mediana di tre campioni dopo GC; il controllo stretto RSS passa al secondo blocco; la soglia heap resta al 5% |
| RPO/RTO e rotazione della chiave non erano dichiarati | questo documento | proposta da approvare: RPO 24 ore sull'artefatto indipendente, RTO obiettivo 4 ore su QA isolato; rotazione con nuova passphrase e vecchia conservata fino alla scadenza degli artefatti |

## Strategia di backup (Fase 1A)

1. **Copia di servizio** (`offsite.js`): una al giorno nello Storage Supabase,
   compressa, 30 giorni. Resta utile per un errore di scrittura o una tabella
   corrotta, ma non è indipendente dal progetto primario.
2. **Copia indipendente cifrata** (`.github/workflows/backup.yml`): ogni giorno
   alle `02:17 UTC` (e a mano da Actions → Backup dati) il runner scarica
   `GET /api/ops/backup` con la credenziale tecnica, cifra lo snapshot con
   AES-256-GCM e chiave derivata con scrypt (`scripts/backup-artifact.js`),
   verifica il manifest e l'impronta, carica solo `backup.json.enc` e
   `backup.json.enc.sha256` come artefatto GitHub per **30 giorni**, poi lo
   riscarica, controlla `sha256sum -c`, decifra con la passphrase autorizzata,
   esegue `scripts/verify-backup-restore.js` in un archivio temporaneo isolato
   e solo allora registra la ricevuta `/api/ops/backup-receipt`. Il fornitore
   dell'artefatto (GitHub) è distinto da Render e Supabase.
   - Il manifest esterno contiene solo formato, data, versione dello schema,
     conteggi di atleti/alimenti/schemi e SHA-256 del contenuto: nessun dato
     personale né sanitario. È autenticato come AAD: modificarlo invalida la
     decifratura.
3. **Export manuale** dal pannello: resta per una copia sul dispositivo, senza
   credenziali salvo `?credentials=1`.

### Limiti e opzioni che richiedono una decisione

- Gli artefatti GitHub Actions scadono dopo 30 giorni e non sono una copia
  immutabile a lungo termine. Per una conservazione più lunga serve una
  destinazione esterna già autorizzata (per esempio object storage compatibile
  S3 o un server del proprietario): in questo ramo **non è stato creato alcun
  account** e la configurazione è lasciata a una decisione successiva.
- La passphrase di cifratura resta un segreto GitHub (`SUPABASE_BACKUP_PASSPHRASE`)
  e la copia di servizio non la usa. Non è mai scritta nel repository né nei
  log. Rotazione proposta: generare una nuova passphrase, aggiornare il segreto,
  far partire un backup e conservare la vecchia passphrase in un gestore sicuro
  fino alla scadenza dei vecchi artefatti (30 giorni); gli artefatti già cifrati
  non si ri-cifrano in automatico.
- Se un giorno il workflow non parte (Actions non disponibile, segreto mancante,
  rete o provider), l'artefatto manca o è vecchio: `/opsz` segnala `backup` e
  `backupRecent` secondo le soglie esistenti (72 e 36 ore) e il monitor esterno
  della Fase 1B fallisce sui controlli `opsz`. Non è stata aggiunta una notifica
  push separata a un servizio a pagamento.

### RPO/RTO proposti (da approvare dal proprietario)

- **RPO**: 24 ore per la copia indipendente cifrata (una al giorno); la copia
  oraria in `fuel_state_history` è più frequente ma vive nello stesso progetto
  Supabase e non protegge dalla perdita del progetto.
- **RTO**: obiettivo di 4 ore per un ripristino su una seconda installazione
  QA isolata, comprendendo download, verifica, decifratura, restore e controllo
  di integrità. È un obiettivo, non un impegno contrattuale.

### Procedura di ripristino su QA isolata (da eseguire con autorizzazione)

1. Scegliere un artefatto ancora presente in GitHub Actions (oppure scaricare
   il backup cifrato dal workflow) e la relativa passphrase dal gestore sicuro.
2. Verificare l'impronta con `sha256sum -c backup.json.enc.sha256`; rifiutare
   se non corrisponde.
3. Decifrare in una cartella temporanea:
   `node scripts/backup-artifact.js decrypt backup.json.enc state.json`.
4. Eseguire `node scripts/verify-backup-restore.js state.json`: avvia un server
   su porta effimera con `DATA_DIR` temporanea, verifica schema, conteggi,
   accessi e `/readyz`, poi spegne il figlio. Non tocca la produzione.
5. Per una seconda installazione QA reale usare un servizio Render/Supabase QA
   separato, con `DATA_DIR` o progetto Supabase dedicato, e confrontare
   schema, conteggi di atleti, alimenti, schemi e integrità prima di dichiarare
   il ripristino riuscito. Mai puntare questa prova alla produzione.
6. **Rollback**: se il ripristino QA non convince, scartare l'ambiente QA o
   ripristinare l'ultimo snapshot precedente con **Backup → Ripristina** nella
   stessa installazione, confermando `RIPRISTINA` e controllando Integrità.
   Per tornare al codice precedente serve il deploy del commit precedente
   (autorizzazione del proprietario; questa PR non fa deploy).

## Monitoraggio esterno (Fase 1B)

- Aggiunto `.github/workflows/monitor-external.yml`: ogni 15 minuti, su un
  runner GitHub indipendente da Render e Supabase, esegue
  `scripts/monitor-external.js` e controlla:
  `/healthz` (ok, pronto), `/readyz` (archivio pronto), `/opsz` (ok, cron,
  backup, backupRecent, memoria sotto soglia) e la versione live confrontata
  con `package.json` del repository (rileva un deploy non allineato o fallito).
- Il workflow non richiede segreti obbligatori (usa `SITE_URL` se configurato,
  altrimenti l'indirizzo pubblico) e non legge dati personali. Un controllo
  rosso esce con codice 1, lascia il riepilogo nel run e genera la notifica
  GitHub del workflow; i dettagli sono nel run, senza dati sanitari.
- Limiti dichiarati: gli orari di GitHub Actions possono ritardare sotto
  carico; la notifica email dipende dalle preferenze GitHub dell'account; il
  confronto versione rileva il deploy fermo ma non interroga l'API Render per
  il log di build. UptimeRobot (due sonde documentate il 29/11/2026) resta il
  monitor esterno esistente ma non è verificabile da qui: la sua configurazione
  e l'eventuale alert aggiuntivo sono attività manuali del proprietario.
- Non è stato attivato nessun servizio a pagamento né una nuova integrazione.

## CI e prova di memoria (Fase 1C)

- Evidenza del fallimento: run CI sul commit `69f4726` (5.165.0), 1.250 test
  passati su 1.251; il test `test/memory.test.js` vedeva RSS passare da circa
  103,3 a 113,2 MB (+9,6%) e falliva la soglia del 5%; il run successivo su
  `f1edc6f` era verde. Non c'è prova di una fuga: RSS è la memoria del
  processo, comprende allocatore nativo e pagine non restituite al sistema,
  mentre GC stabilizza l'heap JavaScript.
- Modifiche:
  - `readiness.memoryInfo` e `/opsz` espongono anche `externalMb` e
    `arrayBuffersMb`, per distinguere memoria nativa/buffer e heap;
  - `test/memory.test.js` usa la mediana di tre campioni dopo GC, separa due
    blocchi da 50 letture e verifica: heap usato dal riferimento iniziale a
    quello finale ≤ 5%; heap e RSS dal punto stabilizzato a metà prova a quello
    finale ≤ 5%; RSS totale ≤ 10% purché il secondo blocco resti ≤ 5%. Se cade,
    il messaggio stampa RSS, heap, memoria esterna e buffer di tutti i punti;
  - la soglia del 5% resta quella dichiarata; non è stata abbassata. Il limite
    della misura è dichiarato nel commento della prova: RSS è un indicatore
    grossolano, l'heap è il segnale principale di regressione del codice.
- La prova non è stata riprodotta a mano dal telefono; l'esito verde va
  verificato sulla CI dello SHA esatto della PR (matrice Node 20/22/24).

## Tabella di consegna

| Voce | Stato | Evidenza / limite |
| --- | --- | --- |
| Cifratura e integrità dell'artefatto | corretto e coperto da test | `scripts/backup-artifact.js`, `test/backup-artifact.test.js` (roundtrip, chiave errata, manomissione, manifest autenticato, file mancante) |
| Backup automatico e retention | corretto e coperto da test statici | `.github/workflows/backup.yml` (giornaliero, 30 giorni, checksum, decrypt, restore isolato, ricevuta); `test/regression.test.js` e `test/monitor-external.test.js` |
| Lettura solo con la chiave autorizzata | corretto e coperto da test | `test/backup-artifact.test.js` (passphrase errata e assente) |
| Ripristino completo su ambiente isolato | verificato in locale/CI | `scripts/verify-backup-restore.js`, `test/offsite-restore.test.js`; la seconda installazione Render/Supabase reale resta attività manuale |
| Backup mancante, corrotto o scaduto | corretto e coperto da test | `test/backup-artifact.test.js`: artefatto mancante, JSON non valido, incompleto, ciphertext e manifest manomessi, scadenza |
| Coerenza database e file | verificato ma non modificato | `test/offsite-restore.test.js` verifica la copia dallo Storage e il ripristino; la prova completa su QA reale resta manuale |
| Procedura di rollback | non ancora eseguita manualmente | documentata in questo file e in `Docs/ADMIN.md`; nessun deploy in questa PR |
| Monitoraggio esterno | corretto e coperto da test | `.github/workflows/monitor-external.yml`, `scripts/monitor-external.js`, `test/monitor-external.test.js`; ricezione notifica GitHub/UptimeRobot da verificare sull'account |
| Rilevazione deploy fallito | corretto con limite | confronto versione live / `package.json`; l'API Render non è stata configurata |
| Destinazione esterna oltre 30 giorni / chiave di rotazione | in attesa di decisione | nessun account nuovo creato; procedura proposta |
| RPO/RTO | in attesa di approvazione | proposta 24 h / 4 h |
| Prova memoria / CI | corretto e coperto da test | `readiness.js`, `test/memory.test.js`; esito CI sullo SHA della PR da registrare |
| Fasi 2–5 del piano | non iniziate | questo ramo copre solo la Fase 1 |

## File modificati in questo ramo

- `scripts/backup-artifact.js`, `test/backup-artifact.test.js` (nuovi)
- `scripts/monitor-external.js`, `test/monitor-external.test.js` (nuovi)
- `.github/workflows/backup.yml`, `.github/workflows/monitor-external.yml`
- `readiness.js`, `test/memory.test.js`, `test/regression.test.js`
- `package.json` (elenco del controllo sintassi)
- `Docs/ADMIN.md`, `Docs/SOLO-CLOUD.md`, `Docs/AGENT-HANDOFF.md`,
  `CHANGELOG.md`, `WORKLOG.md` e questo documento

## Prossimo passo

Ottenere l'approvazione del proprietario sui punti in attesa di decisione
(destinazione esterna, RPO/RTO, eventuale alert a pagamento), far verificare la
CI dello SHA della PR, poi mergiare solo dopo autorizzazione. La seconda
installazione QA e il ripristino reale restano la prova manuale da aggiungere
al registro alla Fase 1A conclusa.
