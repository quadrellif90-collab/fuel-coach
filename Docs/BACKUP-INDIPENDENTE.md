# Backup indipendenti cifrati con ripristino verificato

Strategia, strumenti e procedura operativa per copiare **archivio**, **file degli
allegati** e **configurazione di ripristino** fuori dal progetto Supabase
primario, in un artefatto unico cifrato, e per ripristinarlo in un'istanza QA
isolata senza toccare la produzione. Nessun account o servizio nuovo è stato
creato in questo giro: la destinazione usata è quella già autorizzata (GitHub);
le altre opzioni sono elencate con i requisiti per una decisione del titolare.

## 1. Cosa copre

| Componente dell'artefatto | Contenuto | Separazione |
|---|---|---|
| `database` | archivio dello stato (`fuel_state`) in copia minimizzata e con i campi sanitari sigillati da `FC_SECRET_KEY` come nell'archivio | sezione cifrata a sé, con propria chiave derivata e propria impronta SHA-256 |
| `files` | byte di tutti gli allegati referenziati nell'archivio (referti, foto dei progressi, foto e video delle attività), con percorso, MIME, dimensione e SHA-256 | sezione cifrata a sé, verificata contro i metadati degli allegati |
| `config` | configurazione di ripristino: formato e versione, schema, versione app, conteggi, impronte, manifest dei file, ambiente richiesto per il QA, nota di rollback | sezione cifrata a sé; **nessun segreto** e nessuna passphrase |

Ogni artefatto ha un'intestazione leggibile (formato `fuel-backup` v1,
identificativo della chiave `keyId`, data di creazione, parametri scrypt e salt)
e tre sezioni cifrate indipendenti (`database`, `files`, `config`) con
AES-256-GCM, AAD legata all'intestazione e alla sezione. La cifratura è
indipendente dal progetto Supabase primario e da `FC_SECRET_KEY`: anche chi
legge l'archivio o il bucket Supabase non apre il backup senza la passphrase del
backup. I campi clinici sigillati nell'archivio restano tali dentro l'artefatto
(doppia protezione: `FC_SECRET_KEY` per i campi, passphrase di backup per
l'artefatto).

## 2. Destinazione: cosa è già autorizzato e cosa resta da decidere

### Destinazione già autorizzata (in uso)

- **GitHub** — repository privato già collegato e `.github/workflows/backup.yml`
  con i secret già configurati `BACKUP_TOKEN` e `SUPABASE_BACKUP_PASSPHRASE`
  (variabile facoltativa `BACKUP_KEY_ID`, predefinita `v1`). Il workflow scarica
  il bundle da `GET /api/ops/backup-bundle`, crea l'artefatto cifrato, lo
  verifica, lo carica come **artifact GitHub** con conservazione di 30 giorni,
  lo riscarica, lo decifra e lo ripristina in una cartella QA temporanea;
  registra l'esito con `/api/ops/backup-receipt`.
- **GitHub è fuori dal progetto Supabase primario** (provider e credenziali
  diversi), quindi la copia indipendente sopravvive alla perdita del progetto
  Supabase. È però anch'essa soggetta alle regole e alla fatturazione GitHub:
  oggi le Actions sono spente per fatturazione e il workflow si avvia solo a mano
  (`Actions → Backup dati → Run workflow`). La pianificazione giornaliera è
  pronta nel commento del workflow (`schedule: cron 25 2 * * *`) e va riaccesa
  dal titolare quando la fatturazione Actions lo consente.

### Opzioni per una seconda destinazione (nessun account creato)

Da attivare solo dopo approvazione del titolare e senza creare account in questo
giro. Requisiti minimi comuni: accesso in scrittura tramite credenziale tecnica
già autorizzata o da autorizzare, cifratura dell'artefatto **prima** del
caricamento (già fatta da `independent-backup.js`), conservazione ≥ 30 giorni,
lettura di verifica possibile, nessun dato sanitario in chiaro.

| Opzione | Requisiti | Pro | Contro / nota |
|---|---|---|---|
| Bucket S3-compatibile (Backblaze B2, Cloudflare R2, Scaleway, MinIO) | endpoint, bucket, chiave con soli permessi di scrittura/lettura oggetti; regola di lifecycle ≥ 30 giorni | copia immutabile/fuori provider, retention e versionamento gestiti dal bucket; economico | serve un account nuovo o una chiave già esistente; da decidere in `Docs/DECISIONI.md` |
| Google Drive / cartella condivisa | un account già autorizzato e un'app/cartella condivisa; upload manuale o via API | accessibile anche senza terminale | credenziali OAuth da gestire; niente retention automatica garantita |
| Disco esterno o NAS offline | supporto fisico e custodia; copia periodica manuale | indipendente da rete e provider, verificabile a mano | non automatico; va ricordato e custodito fuori sede |
| Secondo progetto Supabase dedicato solo ai backup | progetto e chiavi nuovi, budget/limiti | API già note | non completamente indipendente dal fornitore; serve approvazione e creazione account |

In assenza di una seconda destinazione approvata, l'artefatto GitHub con
conservazione 30 giorni resta la copia indipendente attiva; le copie giornaliere
esistenti nello Storage Supabase e lo storico orario restano la prima linea ma
non sono indipendenti dal progetto primario.

## 3. Frequenza, conservazione, integrità

- **Frequenza**: una copia indipendente al giorno (workflow `backup.yml`); in
  più il servizio continua a scrivere la copia giornaliera nello Storage del
  progetto e gli snapshot orari in `fuel_state_history`. Quando le Actions
  saranno riaccese, la pianificazione giornaliera del workflow si riattiva con
  la riga commentata; fino ad allora la copia indipendente si avvia a mano.
- **Conservazione**: 30 giorni per l'artefatto indipendente
  (`backup-kit.RETENTION_DAYS`, `retention-days: 30` nel workflow); 30 giorni
  per la copia giornaliera Supabase; 14 giorni (tetto 200 copie) per lo storico
  orario. Allungare la conservazione oltre 30 giorni (per esempio 90 giorni o
  copia mensile) richiede una decisione del titolare e, su GitHub, la retention
  dell'artifact o una seconda destinazione.
- **Integrità**: ogni sezione ha AAD e tag GCM; l'archivio e i file hanno
  impronte SHA-256 nel manifest e nella configurazione; il ripristino rifiuta
  un artefatto con sezione mancante, chiave sbagliata, impronte diverse,
  allegati mancanti o file estranei. La verifica è automatica in tre punti:
  dopo la creazione (`pack` verifica prima di scrivere), dopo il caricamento e
  riscaricamento nel workflow (`verify`), e durante il ripristino (`restore`
  ricontrolla e scrive `restore-report.json` solo se coerente). Il controllo
  `assessBackups` distingue backup mancante, corrotto, scaduto e fermo oltre la
  soglia di freschezza.
- **Stato e allerta**: `/api/ops/backup-receipt` aggiorna `lastBackupAt` solo a
  verifica riuscita; le soglie esistenti restano 36 ore di avviso e 72 ore di
  fermo nella sonda `/opsz` e in `/api/backup-status` (con avviso al coach oltre
  36 ore).

## 4. Chiavi: gestione e rotazione

- **Chiave del backup** = passphrase (≥ 8 caratteri, consigliati ≥ 24 casuali)
  associata a un identificativo (`keyId`, per esempio `v1`, `v2`). Non è la
  chiave di servizio Supabase né `FC_SECRET_KEY`: va conservata in un gestore di
  password o nei secret GitHub, **mai** nel repository.
- **Derivazione**: scrypt (`N=16384, r=8, p=1`, salt casuale di 16 byte) e HKDF
  per sezione. La passphrase non entra nell'artefatto né nei log.
- **Lettura autorizzata**: `openArtifact` accetta un portachiavi
  `{ keyId: passphrase }` oppure una passphrase con `keyId`; un `keyId` assente
  dal portachiavi risponde `key-unknown`, una passphrase sbagliata o un
  artefatto manomesso risponde `key-or-integrity`. Per il QA e la riga di
  comando il portachiavi è un file JSON fuori dal repository, con permessi 600.
- **Rotazione** (procedura):
  1. generare una nuova passphrase e scegliere un nuovo `keyId` (per esempio
     `v2`);
  2. conservare la vecchia passphrase per tutto il tempo in cui esistono
     artefatti cifrati con il vecchio `keyId` (almeno la conservazione di 30
     giorni; meglio più a lungo);
  3. ri-cifrare gli artefatti che si vogliono tenere con
     `node scripts/independent-backup.js rotate --in vecchio.fuelbackup --out nuovo.fuelbackup --keys-file chiavi.json --new-key-id v2 --new-passphrase-env NUOVA_PASSPHRASE`:
     contenuto e data restano quelli dell'artefatto originale, cambia solo la
     chiave; il vecchio artefatto resta leggibile con la vecchia chiave;
  4. verificare il nuovo artefatto con la nuova chiave (`verify`), aggiornare il
     secret `SUPABASE_BACKUP_PASSPHRASE` (e la variabile `BACKUP_KEY_ID`) nel
     repository GitHub, e tenere un giro di sovrapposizione in cui la vecchia
     chiave è ancora disponibile per leggere gli artefatti precedenti;
  5. non riutilizzare un `keyId` già usato con una passphrase nuova senza
     ri-cifrare: il portachiavi associa un solo segreto per `keyId`.
- **Perdita della chiave**: senza passphrase e senza una copia del portachiavi
  l'artefatto non si apre. La copia del portachiavi va custodita separatamente
  dall'artefatto (per esempio password manager del titolare e busta sigillata).

## 5. RPO e RTO proposti (da approvare)

| Voce | Proposta | Base e limite attuale |
|---|---|---|
| RPO | **24 ore** | una copia indipendente al giorno; allarme oltre 36 ore (`backup-kit.MAX_AGE_HOURS`, `/opsz` `backupRecent`), fermo oltre 72 ore (`backupMaxAgeMs`) |
| RTO QA isolato | **60 minuti** | misurato in prova con artefatto sintetico: decifratura, verifica, ripristino e avvio istanza QA locale; il workflow impiega pochi minuti con dati piccoli |
| RTO produzione | **2 ore** | proposta da approvare: richiede un ambiente di destinazione o lo sblocco del servizio Render, quindi non è ancora misurato in produzione |
| Frequenza | giornaliera | copia del servizio giornaliera; artefatto indipendente giornaliero (manuale finché Actions è spenta) |
| Conservazione | 30 giorni | artefatto GitHub e copia Supabase; estensione da approvare |

RPO e RTO sono **proposti** e non ancora approvati dal titolare; nessun
ripristino in produzione è stato eseguito in questo giro.

## 6. Separazione database, file e configurazione

Le tre sezioni sono cifrate e verificate separatamente: si può controllare
l'integrità di ognuna senza le altre e ripristinare solo dentro una cartella
dedicata. Il ripristino scrive:

- `state.json` — archivio pronto per un server con `DATA_DIR` puntato alla
  cartella QA; i metadati degli allegati vengono commutati su `store: "file"`
  così i file si leggono da `attachments/` senza Supabase; i campi sigillati
  restano sigillati e richiedono la stessa `FC_SECRET_KEY` per essere letti;
- `attachments/<percorso>` — un file per ogni allegato, con gli stessi byte e la
  stessa impronta SHA-256 del manifest; percorsi non sicuri (`..`, assoluti)
  sono rifiutati;
- `restore-report.json` — esito, conteggi, impronte e riferimento della copia
  pre-ripristino (nessun dato personale, nessuna passphrase);
- `pre-restore/pre-restore-<data>.fuelbackup` — presente solo quando la cartella
  conteneva già un archivio e il ripristino è stato autorizzato con
  `--allow-existing`: è l'artefatto cifrato per il rollback.

## 7. Procedura ripetibile di ripristino su QA isolata e rollback

Requisiti: Node 20+, l'artefatto `.fuelbackup`, il portachiavi (o la passphrase
in ambiente), una cartella QA **nuova** e diversa dalla cartella della
produzione, una porta libera. Nessuna scrittura avviene fuori dalla cartella QA.

```bash
# 1. Verifica dell'artefatto (prima di toccare qualunque cartella)
node scripts/independent-backup.js verify --in backup.fuelbackup \
  --keys-file /percorso/chiavi-backup.json --key-id v1

# 2. Ripristino in una cartella QA nuova; --forbidden rifiuta la produzione
mkdir -p /tmp/fuel-qa-ripristino
node scripts/independent-backup.js restore --in backup.fuelbackup \
  --target /tmp/fuel-qa-ripristino \
  --forbidden /percorso/dati-produzione \
  --keys-file /percorso/chiavi-backup.json --key-id v1

# 3. Avvio dell'istanza QA isolata: dati locali, nessun job, nessuna notifica
DATA_DIR=/tmp/fuel-qa-ripristino \
FC_SECRET_KEY=<stessa chiave dell'archivio> \
FC_DISABLE_JOBS=1 FC_LOCAL_ONLY=1 \
SUPABASE_URL= SUPABASE_SERVICE_KEY= \
PORT=8090 ADMIN_PASSWORD=<password QA> \
node server.js
# In un'altra finestra: curl -fsS http://127.0.0.1:8090/readyz

# 4. Rollback alla copia pre-ripristino (se il ripristino aveva sostituito un archivio)
node scripts/independent-backup.js restore \
  --in /tmp/fuel-qa-ripristino/pre-restore/pre-restore-<data>.fuelbackup \
  --target /tmp/fuel-qa-ripristino --allow-existing \
  --forbidden /percorso/dati-produzione \
  --keys-file /percorso/chiavi-backup.json --key-id v1
```

Il ripristino rifiuta con `target-not-isolated` una destinazione uguale alla
produzione, dentro la produzione o che contiene la produzione; rifiuta con
`target-not-empty` una cartella già occupata se non si passa
`--allow-existing`; con `--allow-existing` salva prima la copia pre-ripristino e
solo dopo sostituisce `state.json` e `attachments/`. Se l'archivio attuale della
cartella è incompleto (mancano file) si ferma con `pre-restore-incomplete` senza
modificare niente. La stessa sequenza è quella del workflow GitHub
(`restore` su `restore-check/qa`, poi `scripts/verify-backup-restore.js`).

**Stato degli ambienti**: il QA Render e il Supabase QA sono sospesi su scelta
del proprietario (`Docs/SVILUPPO-E-ALLINEAMENTO.md`); la prova ripetibile qui
sopra usa un'istanza QA locale isolata con archivi su disco. Riattivare un QA
remoto o eseguire un ripristino in produzione richiede autorizzazione del
titolare.

## 8. Evidenze e prove

- `test/independent-backup.test.js` copre, con soli dati sintetici e nessun dato sanitario reale nei test:
  - cifratura e integrità dell'artefatto: contenuto non leggibile, tre sezioni
    cifrate, manomissione di corpo o intestazione, troncamento;
  - lettura solo con le chiavi autorizzate: chiave assente, chiave sconosciuta,
    passphrase sbagliata, portachiavi; rotazione con vecchio e nuovo `keyId`;
  - backup mancante, corrotto, scaduto (oltre la conservazione) o fermo oltre
    l'RPO proposto;
  - coerenza database ↔ file: allegato mancante, impronta diversa, file
    estraneo, percorso non sicuro, schema futuro; raccolta file da disco e dallo
    Storage con fetch finto, file mancante;
  - ripristino completo in una cartella QA nuova, guardia `--forbidden`,
    cartella occupata, avvio del server QA ripristinato su `/readyz`, lettura
    degli allegati da `DATA_DIR/attachments`, rollback alla copia
    pre-ripristino con archivio e file identici a prima e produzione invariata;
  - riga di comando (`pack`, `verify`, `restore`, `rotate`, artefatto mancante)
    e rotta `GET /api/ops/backup-bundle` (403 senza token o con token sbagliato,
    200 con archivio e file);
  - collegamenti statici: modulo, rotta, script, workflow, Dockerfile,
    documenti e versione.
- `node scripts/verify-backup-restore.js` resta la prova di ripristino del
  servizio già usata nella build Docker e dal workflow.
- **Esito del giro**: anteprima pubblicata, suite Node e build Docker verdi;
  commit `c52f0d3` su `main`; Render è sospeso dal billing
  (`suspenders: ["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e
  l’elenco dei deploy si ferma al commit `48a34276` (`dep-dcpsn08m7kps73bcm6tg`,
  `build_failed`, minuti di build esauriti): `/healthz`, `/api/ping` e `/opsz`
  → `503` «This service has been suspended», produzione non raggiungibile (resta
  5.187.0) e rilascio di 5.188.0–5.199.0 in attesa. GitHub Actions è spenta per
  fatturazione: il workflow resta ad avvio manuale. Nessun deploy in produzione
  e nessun account nuovo creato in questo giro.

## 9. Limiti e rischi residui

- **Nessun secondo fornitore attivo**: la copia indipendente vive come artifact
  GitHub per 30 giorni; non c'è ancora un bucket o supporto offline approvato.
  Se GitHub o l'account vengono persi o sospesi, resta solo la copia Supabase
  (non indipendente).
- **Actions spente per fatturazione**: il workflow non parte da solo; finché il
  titolare non riattiva la fatturazione o autorizza un'altra destinazione, la
  copia indipendente giornaliera automatica non è garantita. La copia automatica
  del servizio nello Storage Supabase continua a funzionare, ma è nello stesso
  progetto.
- **Render sospeso**: la produzione è ferma alla 5.187.0 e non è stata toccata;
  il nuovo endpoint `/api/ops/backup-bundle` e il workflow andranno in funzione
  solo dopo un rilascio autorizzato. Nessun deploy in produzione è stato fatto
  per questo giro.
- **QA remoto sospeso**: il ripristino ripetibile è provato in locale su disco;
  il QA Render/Supabase resta da riattivare se si vuole un QA remoto.
- **Chiave unica del backup**: la passphrase è custodita in un secret GitHub e
  nel portachiavi del titolare; non c'è un KMS/HSM né una doppia custodia
  automatica. Se la passphrase si perde, gli artefatti non si aprono; se viene
  compromessa, chi la legge può aprire gli artefatti a cui ha accesso. La
  rotazione è manuale (procedura al §4).
- **Dati in transito nel runner**: il bundle arriva al runner GitHub in chiaro
  su HTTPS con il token tecnico, viene cifrato prima di lasciare il runner e i
  file temporanei sono rimossi a fine job (`umask 077`). Il runner è effimero,
  ma i log non contengono il contenuto del backup.
- **Dimensione del bundle**: il bundle JSON con i file in base64 sta in memoria
  nel server e nel runner; con molti allegati grandi (fino a 6 MB ciascuno)
  può avvicinarsi ai limiti di memoria o dell'artifact GitHub. Non è previsto
  ancora un caricamento a pezzi o un limite massimo esplicito.
- **Ripristino dati sanitari**: i campi sigillati nell'archivio richiedono la
  stessa `FC_SECRET_KEY` della produzione; senza di essa l'archivio si apre ma
  quei campi restano illeggibili. La chiave non è dentro l'artefatto per
  scelta.
- **Nessuna prova su dati reali in produzione**: come richiesto non sono stati
  usati dati sanitari reali nei test e non è stato eseguito un ripristino in
  produzione; la prova usa dati sintetici e un'istanza QA locale.

## 10. Decisioni richieste al titolare

1. Approvare RPO 24 ore, RTO 60 minuti per il QA e 2 ore per la produzione, e la
   conservazione di 30 giorni (o indicare valori diversi).
2. Decidere se attivare una seconda destinazione fra quelle del §2 (senza
   creare account finché non è deciso) o riaccendere la pianificazione GitHub
   Actions quando la fatturazione lo consente.
3. Autorizzare, quando si vorrà, la rotazione della passphrase del backup e un
   eventuale ripristino in produzione.
