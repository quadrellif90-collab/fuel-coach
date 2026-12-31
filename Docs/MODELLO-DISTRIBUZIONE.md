# Modello di distribuzione — documento decisionale

**Stato: bozza decisionale per il proprietario. Nessuna decisione è ancora
registrata in [DECISIONI.md](DECISIONI.md).** Data: 31/12/2026 · versione
5.206.0. Il documento confronta l'installazione dedicata per cliente/organizzazione
e il servizio SaaS multi-tenant (con la licenza d'uso come terza opzione),
verifica e sintetizza i passi collegati `M2-04`, `M3-06`, `M4-04`, `M5-01`,
`M5-02`, `M5-04`, `M5-05`, `M15-04`/`M15-05` senza duplicati, e consegna
opzioni, impatti, costi infrastrutturali, rischi e decisioni richieste.

Perimetro di questo giro: **solo documento, test e versione**. Non viene
riscritto il database, non vengono implementati pagamenti, fatturazione, SLA o
supporto, non viene registrata una decisione al posto del proprietario e non
vengono inviate comunicazioni reali. Le verifiche in ambiente di test usano
fornitori simulati e nessuna credenziale reale.

---

## 1. Decisione richiesta in una pagina

**Raccomandazione del documento, da confermare:** per il pilota e i primi
clienti scegliere **A — installazione dedicata per cliente/organizzazione**,
con **account e infrastruttura del cliente (A1)** come default contrattuale;
tenere il database attuale a riga JSON unica senza riscrittura; rivalutare
**B — SaaS multi-tenant** solo dopo aver misurato costi e carico reali e di
norma oltre i primi 3–4 clienti paganti; considerare **C — licenza d'uso**
come variante per clienti tecnici che vogliono installare da sé. La
raccomandazione non è una decisione: le voci sotto restano da scegliere e
firmare.

| ID decisione | Domanda al proprietario | Opzioni | Default raccomandato | Conseguenza se non decisa |
|---|---|---|---|---|
| D-DIST-01 | Quale modello di distribuzione si vende? | A installazione dedicata · B SaaS multi-tenant · C licenza d'uso | A per il primo periodo | Restano bloccati `M5-01`, `M2-04`, `M5-04`, `M5-05` e il contratto |
| D-DIST-02 | Se A: chi possiede account e infrastruttura? | A1 cliente titolare di Supabase/Render/dominio · A2 Fuel Coach gestisce e rivende/fattura | A1 | Cambiano ruoli GDPR, costi, supporto e DPA |
| D-DIST-03 | Che cos'è un «cliente» e chi vede quali atleti? | Una installazione per studio/coach · più coach nella stessa installazione con lettura di tutti gli atleti · separazione in lettura per coach | Una installazione = un confine di cliente; dentro, lo staff legge tutti gli atleti come oggi, dichiarato | `M2-04` non ha un confine verificabile e il rischio di fuga tra clienti/team resta |
| D-DIST-04 | Se B: quale modello dati e isolamento? | B1 inquilino nel documento JSON attuale · B2 righe/tabelle per inquilino con isolamento applicativo e test tra inquilini | Non prima della scelta B; B2 se B | Riscrittura del database e dei test rimandata, nessun lavoro eseguito ora |
| D-DIST-05 | Come si attribuisce ciò che scrive l'atleta? (`M4-04`) | Togliere al coach la possibilità di impostare la password dell'atleta · accettare l'attribuzione più debole e dichiararla | Decidere prima di vendere un servizio con audit per persona | Il registro continua a poter dire «atleta» per un accesso fatto dal coach |
| D-DIST-06 | Hosting sempre acceso e monitoraggio (`M5-02`) | Piano Render a pagamento · pinger esterno ogni 5 minuti · Oracle Always Free + Coolify con gestione propria | Scegliere una delle tre e attivare il monitor prima di un SLA | Servizio attuale sospeso dal billing (`503`), monitor manuale non attivo |
| D-DIST-07 | Pagamenti, ricevute e fattura elettronica (`M5-04`) | Fattura annuale manuale per cliente · fornitore di pagamenti/abbonamento con portale e ricevute · altro | Fattura annuale manuale in A1; gateway solo se si va in B o su richiesta | Nessun incasso ricorrente automatizzato; resta lavoro manuale da concordare |
| D-DIST-08 | Canale, persona e tempi di risposta del supporto (`M5-05`) | Email con risposta entro un giorno lavorativo · orari di ufficio · servizio con stato e SLA più forte | Email, orari dichiarati, risposta entro il giorno lavorativo successivo (da scrivere nel contratto) | Nessuna promessa di supporto e nessun indirizzo pubblico |
| D-DIST-09 | Consegna reale delle notifiche (`M3-06`) | Email con dominio verificato · Telegram · Web Push · WhatsApp | Un canale configurato e autorizzato prima del pilota | Il test prova il codice, non la casella o il dispositivo reale |
| D-DIST-10 | Ruoli GDPR, DPIA, DPA e retention per il modello scelto | Titolare cliente + Fuel Coach responsabile (A1) · Fuel Coach titolare (B/alcuni casi A2) · contitolarità | Modello A di PRIV-01 da far approvare al consulente | Privacy e contratto restano bozze |
| D-DIST-11 | Banca dati dei menù ristorante (`M15-04`) | Comprarla o costruirla con diritto d'uso · dichiarare il limite | Decisione separata, non bloccante per la distribuzione | Ristorante resta al salvataggio manuale (`M15-07`) già disponibile |
| D-DIST-12 | Prezzo, unità di fatturazione e uscita | Per coach/studio · per atleta · per organizzazione; export e cancellazione alla chiusura | Prezzo e contratto da definire dopo D-DIST-01 | Nessun prezzo inventato qui; il pilota resta senza corrispettivo |

---

## 2. Base verificata oggi

### 2.1 Architettura e archivio

- Applicazione Node ≥20 senza dipendenze runtime, immagine Docker, un processo
  server; l'archivio può stare su **Supabase** (`SUPABASE_URL` +
  `SUPABASE_SERVICE_KEY`) o in un file locale `DATA_DIR/state.json`.
- **Schema attuale:** `supabase/schema.sql` crea `fuel_state (id integer primary
  key, data jsonb not null, updated_at timestamptz)`. L'app legge e scrive
  **una sola riga `id = 1`** con tutto lo stato dell'installazione (alimenti,
  schemi, atleti, diario, salute, messaggi, auth, registro, ecc.).
  `fuel_state_history` conserva copie orarie (14 giorni, tetto 200 copie). RLS è
  attiva su entrambe le tabelle ma **senza policy**: legge e scrive solo il
  server con la chiave `service_role`; il browser non parla direttamente con
  Supabase. Bucket privati `fuel-attachments` e `fuel-backups`.
- **Un solo inquilino per installazione:** non esiste alcun `tenantId` nello
  stato né nelle rotte. Un'amministrazione crea account staff (`admin`, `coach`,
  `nutrizionista`, `nutricoach`) e atleti; **tutto lo staff legge lo stato di
  tutti gli atleti dell'installazione** (incluse `/api/health/*` e
  `/api/analytics`), mentre l'atleta vede solo sé stesso. `coachId` limita
  scritture, connessioni e password dell'atleta, **non** la lettura.
  `test/isolation-proof.test.js` prova l'isolamento tra atleti della stessa
  installazione, non tra installazioni/clienti.
- **Autenticazione e autorizzazioni:** password scrypt, sessioni con impronta
  SHA-256 (30 giorni), inviti monouso, MFA TOTP/passkey per lo staff con
  obbligo configurabile (`mfaRequiredForStaff`), ruoli e separazione dei compiti
  in `access.js`. Gli account staff sono personali e il registro riporta ruolo,
  utente, azione, bersaglio e IP; il coach può impostare o rigenerare la
  password dell'atleta (`/api/code`, `/api/admin/athlete-password`) e in quel
  caso conosce la credenziale temporanea: è il punto aperto `M4-04`.
- **Backup e ripristino attuali:** storico orario nel database (14 giorni, 200
  copie), copia giornaliera compressa nello Storage `fuel-backups` (30 giorni),
  export amministrativo JSON, bundle `/api/ops/backup-bundle` e workflow
  `backup.yml` per l'artefatto cifrato indipendente su GitHub (30 giorni, avvio
  manuale). La prova sintetica di ripristino passa; il ripristino di uno
  snapshot vecchio su un secondo ambiente reale con tempo misurato (`M1-04`) non
  è stato eseguito e il workflow esterno non parte da solo. Retention, RPO/RTO
  sono proposte, non policy approvata (vedi
  [PRIV-01](pilota/PRIV-01-gap-pre-pilota.md) e
  [DPIA-REGISTRO-TRATTAMENTI.md](DPIA-REGISTRO-TRATTAMENTI.md)).
- **Misure verificate il 04/12/2026** in [SOLO-CLOUD.md](SOLO-CLOUD.md):
  archivio circa **0,12 MB** con 20 atleti dimostrativi; 50 copie in sette
  giorni; caso peggiore 200 copie circa **24 MB**; 30 copie giornaliere circa
  **0,6 MB**; memoria del servizio **94–97 MB** (limite dichiarato `/opsz`
  256 MB, container 512 MB), disco quasi irrilevante con Supabase. Sono misure
  di un'installazione dimostrativa, non un collaudo di carico commerciale.
- **Stato dei servizi al 31/12/2026:** Render produzione `fuel-coach.onrender.com`
  **sospeso dal billing** (`/healthz`, `/api/ping`, `/opsz` → `503` «This
  service has been suspended»); piano Render Free: 750 ore/mese per **un**
  servizio, sospensione dopo circa 15 minuti di inattività; Supabase Free:
  500 MB database, 1 GB Storage, pausa dopo una settimana di inattività, nessun
  backup automatico del fornitore; Resend Free: 100 email/giorno, 3.000/mese, e
  senza dominio verificato consegna solo all'indirizzo del titolare. Il monitor
  esterno (`monitor.js`, workflow `monitor.yml`) esiste ma lo scheduler è ad
  avvio manuale e la decisione `M5-02` è aperta. Non sono stati fatti deploy.

### 2.2 Sintesi dei passi collegati, senza duplicazioni

| ID | Cosa chiede | Evidenza o limite oggi | Come entra in questo documento |
|---|---|---|---|
| `M2-04` | Isolamento per cliente | Oggi confine = installazione; staff legge tutti gli atleti; `isolation-proof.test.js` copre gli atleti nella stessa installazione | D-DIST-01/D-DIST-03; in A l'isolamento è infrastrutturale, in B va costruito e provato tra inquilini |
| `M3-06` | Notifiche reali fuori dall'app | Email facoltativa, Telegram, Web Push e WhatsApp hanno codice e test; il test di questo giro prova la consegna con fornitori simulati; manca una consegna reale a un destinatario autorizzato e su dispositivo | D-DIST-09; non blocca la scelta del modello, ma il pilota e la vendita non possono promettere consegne non provate |
| `M4-04` | Attribuzione di ciò che scrive l'atleta | Account staff personali e registro per persona presenti; il coach può impostare la password dell'atleta e quindi impersonarlo | D-DIST-05; decisione indipendente dal modello, obbligatoria prima di dichiarare l'attribuzione «forte» |
| `M5-01` | Modello di vendita scelto e scritto | `COMMERCIAL.md` e `CONSEGNA.md` sono bozze; nessun contratto, pagamento o decisione registrata. **Assorbe `M15-05`**, ritirato come duplicato | Questo documento prepara la scelta A/B/C e D-DIST-01; la decisione del proprietario resta da registrare |
| `M5-02` | Istanza sempre accesa con monitoraggio | Monitor e workflow presenti; Render sospeso dal billing; scheduler manuale; `M5-02` aperto | D-DIST-06; costo e responsabilità di hosting dipendono da A1/A2/B/C |
| `M5-04` | Pagamenti, ricevute, fattura elettronica | Nessun codice di incasso né modello «cliente/abbonamento» nel repository | D-DIST-07; in A1 può bastare fattura annuale manuale; in B serve integrazione o portale |
| `M5-05` | Supporto con tempo di risposta dichiarato | Nessun indirizzo né tempo pubblicato; attività 30 aperta | D-DIST-08; matrice responsabilità operativa al §4.8 |
| `M15-04` | Menù ristorante e diritto d'uso della banca dati | Salvataggio manuale del piatto (`M15-07`) presente; manca banca dati o fornitore | D-DIST-11; filone separato, non confonderlo con M5-01/M15-05 |
| `M15-05` | «Modello di vendita scelto prima di pagamenti e ricevute» | Duplicato ritirato il 31/12/2026; requisito unico su `M5-01` | Non si aggiunge una seconda decisione: D-DIST-01 e D-DIST-07 coprono il requisito |

---

## 3. I tre modelli a confronto

### A. Installazione dedicata per cliente/organizzazione

Ogni cliente (studio, coach o organizzazione) ha una installazione separata:
un proprio progetto Supabase, un proprio servizio/dominio, proprie chiavi e
propri backup. Due varianti:

- **A1 — infrastruttura del cliente:** il cliente crea Supabase, Render (o
  altro host Docker) e il dominio; Fuel Coach consegna il pacchetto, imposta o
  guida l'installazione e aggiorna il codice. È il percorso descritto in
  [CONSEGNA.md](CONSEGNA.md) e il più semplice dal punto di vista dei ruoli
  GDPR (cliente titolare, Fuel Coach responsabile ex art. 28 con DPA).
- **A2 — infrastruttura gestita da Fuel Coach:** Fuel Coach tiene gli account
  per conto del cliente e rivende/fattura il servizio. Più comodo per il
  cliente, ma moltiplica i costi e gli obblighi operativi e può spostare su
  Fuel Coach il ruolo di titolare o responsabile a seconda del contratto.

**Cosa non cambia:** schema a riga JSON unica, rotte, ruoli, backup e
ripristino attuali. **Cosa cambia:** ogni cliente è un confine verificabile
per infrastruttura; la lettura di tutto lo staff vale solo dentro la sua
installazione; ogni aggiornamento va distribuito cliente per cliente; la
consegna richiede una checklist e un contratto/DPA per cliente.

### B. Servizio SaaS multi-tenant

Un solo servizio, un solo archivio logico, più organizzazioni/clienti con un
identificativo di inquilino. Due sotto-opzioni da decidere solo se si sceglie
B:

- **B1 — inquilino nel documento JSON attuale:** si aggiunge un identificativo
  e si separano le collezioni per inquilino nella stessa riga o in righe
  distinte dello stesso schema. Rapido da abbozzare, ma la lettura/scrittura
  resta un documento intero, i backup sono globali e l'isolamento dipende da
  ogni rotta, job, export, ricerca e messaggio; il rischio di fuga è alto se
  non si copre ogni percorso con test tra due inquilini.
- **B2 — modello a entità per inquilino:** tabelle/righe per inquilino (o
  schema per inquilino), `tenant_id` in ogni risorsa, autorizzazioni legate
  all'appartenenza, backup/ripristino per inquilino, migrazioni e test di
  isolamento. È la strada corretta per un SaaS vero, ma è una **riscrittura
  del modello dei dati** che il documento non esegue e che va autorizzata dopo
  la decisione.

**Cosa serve in più rispetto a oggi:** confine di inquilino in autenticazione
e autorizzazioni (un utente può appartenere a più organizzazioni? chi è admin
di cosa?), isolamento in lettura e scrittura su tutte le rotte e i job,
`tenant_id` in storage/allegati, export e cancellazione per inquilino,
backup/ripristino selettivi, pagamenti e stato dell'abbonamento, supporto e
monitoraggio multi-cliente. **Cosa si guadagna:** un solo deploy e una sola
correzione per tutti, iscrizione e pagamento ricorrente possibili, costo
marginale per cliente basso, catalogo e aggiornamenti condivisi. **Cosa si
rischia:** fuga di dati tra inquilini, un bug che ferma tutti, migrazione
complicata, DPIA e ruoli più complessi.

### C. Licenza d'uso / self-hosting del cliente

Il cliente installa da sé (Supabase/Render o macchina propria) e paga una
licenza; Fuel Coach non ospita e non tratta dati per lui. È la variante più
economica da costruire e la più leggera come infrastruttura, ma rende più
difficile la vendita a un coach non tecnico, frammenta versioni e supporto e
non crea un ricavo ricorrente di servizio. In pratica è A1 con un rapporto
commerciale diverso (licenza invece di canone di servizio) e va scelta solo se
il cliente accetta di essere anche responsabile di infrastruttura, backup e
aggiornamenti.

---

## 4. Confronto per dimensione richiesta

| Dimensione | A — dedicata | B — SaaS multi-tenant | C — licenza/self-hosting |
|---|---|---|---|
| **Isolamento dati** | Forte per infrastruttura: un progetto/servizio per cliente; nessun altro cliente nello stesso archivio. Dentro l'installazione lo staff legge tutti gli atleti: se ci sono più coach nello stesso studio è un confine di studio, da dichiarare | Da costruire: `tenant_id` e autorizzazione per ogni lettura/scrittura; RLS attuale non basta (service_role bypassa le policy); servono test tra due inquilini su stato, salute, allegati, messaggi, export, backup, job, AI/MCP e notifiche | Come A, ma il confine è gestito dal cliente; Fuel Coach può non vedere i dati. Isolamento contrattuale, non tecnico da parte del fornitore |
| **Autenticazione/autorizzazioni** | Invariati: ruoli `admin`, `coach`, `nutrizionista`, `nutricoach`, `atleta`, account personali, MFA facoltativa, separazione compiti; `coachId` limita scritture/connessioni ma non lettura; `M4-04` resta da decidere | Serve appartenenza utente→inquilino, ruoli validi solo nell'inquilino, admin di organizzazione, sessioni legate all'inquilino, inviti e recupero password per inquilino; `M4-04` va deciso comunque | Il cliente amministra account e accessi; Fuel Coach fornisce solo codice e aggiornamenti |
| **Schema/database** | Nessuna riscrittura: `fuel_state` riga unica `id=1` JSONB, `fuel_state_history`, bucket privati; archivio misurato 0,12 MB con 20 atleti | Riscrittura: B1 minimale ma fragile; B2 consigliata con `tenant_id`, entità/righe per inquilino, migrazioni additive e rollback; oggi non esiste alcun `tenantId` | Come A, ma su progetto/macchina del cliente; versioni diverse possono divergere |
| **Backup/ripristino** | Per installazione: storico 14 giorni/200 copie, copia giornaliera 30 giorni, export, bundle e artefatto cifrato; ripristino semplice e blast radius limitato; manca prova M1-04 su ambiente reale e scheduler automatico | Serve backup e ripristino per singolo inquilino, senza riportare in vita dati cancellati (tombstone) e senza esporre altri; storage prefix per inquilino, export per inquilino, prova di restore selettivo; molto più complesso | Responsabilità del cliente; rischio che non provi mai il ripristino; il pacchetto/documentazione può guidarlo |
| **Aggiornamenti e supporto** | Un aggiornamento per cliente, version drift possibile; supporto one-to-one; il cliente A1 gestisce l'hosting; A2 gestisce Fuel Coach | Un solo deploy per tutti, correzioni più rapide; un bug può fermare tutti; serve compatibilità delle migrazioni e un piano di rollback; supporto multi-cliente con stato e priorità | Cliente aggiorna e si supporta; Fuel Coach vende licenza e, se previsto, supporto a parte; frammentazione alta |
| **Costi infrastrutturali** | A1: il cliente paga i propri account (spesso $0 con i piani gratuiti, con limiti e sospensioni); A2: Fuel Coach paga e fattura ogni stack. Costo dominante: tempo di consegna (~30 min documentati in `COMMERCIAL.md`), aggiornamenti, backup e supporto per cliente | Un solo stack condiviso: Supabase Pro da $25/mese (listino consultato il 31/12/2026), Render a pagamento da verificare, Resend Pro $20/mese se serve volume/dominio; costo marginale per cliente basso ma costo una tantum di riscrittura e test multi-tenant da stimare | Infrastruttura a carico del cliente; costo per Fuel Coach quasi nullo, ma minor ricavo e più tempo di supporto/versioni |
| **Pagamenti/fatturazione** | A1: contratto e fattura annuale per cliente, fattura elettronica tramite commercialista/software; nessun gateway necessario all'inizio. A2: come A1 più addebito del servizio | Serve fornitore di pagamenti/abbonamento, portale, ricevute, gestione mancato pagamento/disdetta e fattura elettronica; commissioni da verificare dopo la scelta | Licenza una tantum o canone; stessa fatturazione elettronica, nessun pagamento applicativo |
| **SLA e responsabilità operative** | A1: cliente titolare e responsabile hosting/dati, Fuel Coach responsabile tecnico secondo DPA; disponibilità dipende dal fornitore scelto e dal monitor; nessuno SLA finché M5-02 non è risolto. A2: Fuel Coach presidia hosting e backup | Fuel Coach presidia servizio, monitoraggio, backup, incidenti e supporto per tutti; serve SLA scritto, stato del servizio, on-call e procedura breach; rischio concentrato | Cliente responsabile di hosting, backup e disponibilità; Fuel Coach fornisce licenza e aggiornamenti, senza SLA operativo salvo accordo separato |
| **Privacy e ruoli GDPR** | A1: cliente titolare, Fuel Coach responsabile (art. 28) con DPA per cliente; A2: ruolo da definire nel contratto; restano da approvare DPIA, registro, DPA fornitori, retention (PRIV-01/M4-03) | Fuel Coach titolare per clienti diretti oppure responsabile per ogni studio con DPA e istruzioni; multi-tenant aumenta i rischi R-01, R-05, R-08, R-10 della bozza DPIA | Cliente titolare e responsabile dell'installazione; Fuel Coach licenziante non tratta i dati salvo supporto |
| **Uscita e portabilità** | Export e cancellazione per installazione; il cliente porta via il proprio progetto/archivio; cambio fornitore più semplice | Export/cancellazione per singolo inquilino, tempi e backup da dichiarare; migrazione da/verso installazione dedicata da progettare | Il cliente ha già i propri dati e l'installazione; uscita semplice ma nessun servizio gestito |

### 4.1 Isolamento e confini: cosa manca oggi per B

Oggi il confine è l'installazione: tutte le rotte usano lo stato dell'unica
installazione e lo staff legge l'intero archivio. `RLS` è attiva ma senza
policy e il server usa `service_role`, quindi **non** è un isolamento per
inquilino. Per B servono, come minimo, test che dimostrino che un inquilino non
legge né scrive dati, allegati, messaggi, notifiche, export, backup, accessi
MCP/AI e ricerche di un altro; servono inoltre job periodici e code di invio
separati per inquilino. In A questo lavoro non serve, ma va dichiarato che lo
staff di una installazione con più coach vede tutti gli atleti della stessa
installazione: il confine è lo studio/organizzazione, non il singolo coach.

### 4.2 Schema e database

Non si riscrive il database in questo giro. La scelta A conserva
`fuel_state` a riga unica e lo storico; la scelta B richiede una decisione
esplicita su B1/B2 e un progetto di migrazione (migrazioni additive,
compatibilità con lo schema v18, export/ripristino, rollback e prova di
carico). Il documento segnala anche il limite attuale: l'archivio misurato è
piccolo, ma la scrittura è un documento JSON intero e la memoria del servizio
è già a 94–97 MB su 512 MB con 20 atleti dimostrativi; prima di vendere un
SaaS a molti clienti serve una prova di carico e una strategia di scrittura,
non solo una stima.

### 4.3 Costi infrastrutturali: dati verificati e formule

I prezzi sotto sono **listini pubblici consultati il 31/12/2026**, in USD e
tasse escluse; vanno riverificati prima di firmare e non sono prezzi di
vendita. Per Render il listino a pagamento non è stato quantificato qui: il
piano gratuito e i suoi limiti sono quelli verificati nei documenti del
repository; il piano a pagamento va scelto e prezzato sul sito ufficiale.

| Componente | Listino/limite verificato | Nota per il modello |
|---|---|---|
| Supabase Free | $0/mese; 500 MB database, 1 GB Storage, pausa dopo 1 settimana di inattività, nessun backup automatico | Sufficiente per una installazione dedicata di piccole dimensioni, con i backup dell'app e i limiti dichiarati; non per un SaaS multi-cliente senza piano |
| Supabase Pro | da $25/mese; 8 GB disco, 100 GB Storage, backup automatici 7 giorni, nessuna pausa; $10 di crediti compute inclusi (Micro) | Opzione naturale per A2 o B; il listino ufficiale è `https://supabase.com/pricing` |
| Render Free | $0; 750 ore/mese per un servizio; sospensione dopo ~15 minuti di inattività (documenti interni, verificato il 04/12/2026) | La produzione attuale è sospesa dal billing; un secondo servizio nello stesso workspace esce dal piano gratuito |
| Render a pagamento | Prezzo da verificare su `https://render.com/pricing` | Necessario per A2/B con istanza sempre accesa; da includere nel costo per cliente |
| Resend Free | $0; 100 email/giorno, 3.000/mese; senza dominio verificato solo indirizzo del titolare | Email facoltativa; non basta per notifiche a più atleti |
| Resend Pro | $20/mese; 50.000 email/mese, nessun limite giornaliero; overage $0,90/1.000 oltre soglia | Da valutare solo se il volume o il dominio verificato lo richiedono (`https://resend.com/pricing`) |
| Dominio/DNS | Dominio: costo da verificare; Cloudflare DNS/Email Routing free secondo [HOSTING-GRATIS.md](HOSTING-GRATIS.md) | Un dominio per A1/A2; in B un dominio con sottodomini o percorsi per inquilino |
| Oracle Always Free + Coolify/Forgejo | 0 €/mese secondo [HOSTING-GRATIS.md](HOSTING-GRATIS.md); 2 OCPU/12 GB/200 GB/10 TB, con gestione propria (stime documento: ~1,5 h iniziali, ~2 min/mese, ~5 min per ripristino) | Alternativa a costo zero ma con onere operativo e nessuna alta disponibilità |
| Pagamenti/fatturazione | Fornitore non scelto: commissioni, ricevute e fattura elettronica da verificare | In A1 fattura annuale manuale; in B costo variabile per transazione + integrazione |
| Supporto | Persona e tempo non stimati in denaro in questo documento | Costo reale è tempo ricorrente; va dichiarato in contratto (M5-05) |

**Formule di costo da usare per il preventivo (non inventate come prezzi):**

- **A1:** costo mensile per cliente = Supabase scelto + Render scelto + Resend
  scelto + dominio/eventuali servizi; per il piano gratuito è vicino a 0 € di
  cash, ma esistono i vincoli di sospensione/pausa e il costo di consegna
  (~30 minuti tecnici documentati), aggiornamenti, supporto e verifica backup.
- **A2:** come A1 moltiplicato per i clienti, più il tempo di Operations di
  Fuel Coach e l'eventuale margine; il rischio è che ogni cliente aggiunga un
  servizio da aggiornare e monitorare.
- **B:** un solo Supabase Pro ($25/mese di listino) + Render a pagamento +
  Resend Pro ($20/mese se necessario) + fornitore pagamenti + supporto; costo
  marginale per cliente basso, ma costo una tantum di riscrittura, migrazione,
  test di isolamento e DPIA multi-inquilino. La soglia «oltre 3–4 clienti»
  citata in `COMMERCIAL.md` §5 è un'ipotesi da verificare con i costi reali,
  non un risultato misurato.
- **C:** costo infrastrutturale a carico del cliente; per Fuel Coach restano
  sviluppo/licenza, supporto e aggiornamenti; il ricavo non è un canone
  ricorrente.

### 4.4 Pagamenti, ricevute e fattura elettronica (`M5-04`)

Non esiste oggi alcun codice di incasso né un'entità «cliente/abbonamento» nel
modello. In A1 il percorso più corto è un contratto annuale per cliente con
fattura elettronica gestita dal commercialista o da un software di
fatturazione, senza gateway applicativo; in A2 si aggiunge l'addebito del
servizio; in B servono fornitore di pagamenti, portale, ricevute, gestione di
mancato pagamento e disdetta, e integrazione o processo di fattura elettronica.
La scelta del fornitore, delle commissioni e del modello di fatturazione
(per coach, atleta o organizzazione) resta D-DIST-07/D-DIST-12; **nessun
pagamento, ricevuta o fattura è stato implementato o inviato in questo giro**.

### 4.5 Hosting sempre acceso e monitoraggio (`M5-02`)

Oggi il servizio gratuito dorme dopo circa 15 minuti e la produzione è
sospesa dal billing; il monitor esterno c'è ma non ha scheduler automatico e
non è stato ricevuto alcun avviso reale. Le opzioni sono: (a) piano Render a
pagamento (costo da verificare, responsabilità di chi lo paga), (b) pinger
esterno ogni cinque minuti (GitHub Actions pianificato o servizio dedicato,
con avviso reale da provare), (c) Oracle Always Free + Coolify (costo cash
zero, più lavoro di gestione e nessuna alta disponibilità). In A1 la scelta
può essere del cliente; in A2/B è di Fuel Coach e va inclusa nel prezzo.
Finché non è risolta, non si promette disponibilità continua né SLA.

### 4.6 Supporto, SLA e responsabilità operative (`M5-05`)

Non esiste un indirizzo di supporto pubblico né un tempo di risposta scritto;
l'attività 30 (guida e passaggio a supporto umano) è aperta. Matrice minima da
contrattualizzare:

| Attività | A1 — dedicata cliente | A2 — dedicata gestita | B — SaaS |
|---|---|---|---|
| Hosting e infrastruttura | Cliente | Fuel Coach | Fuel Coach |
| Backup e ripristino | Cliente, con guida; verifica di propria responsabilità | Fuel Coach, con evidenza della prova | Fuel Coach, per singolo inquilino |
| Aggiornamenti codice | Cliente o Fuel Coach su richiesta | Fuel Coach | Fuel Coach, un deploy per tutti |
| Supporto utenti | Fuel Coach (orari e tempi da contratto) o cliente | Fuel Coach | Fuel Coach con stato servizio e priorità |
| Incidenti e breach | Cliente titolare; Fuel Coach assiste e notifica tempestivamente | Fuel Coach referente tecnico | Fuel Coach presidia e comunica |
| Stato del servizio e SLA | Da scrivere; legato all'hosting e al monitor | Da scrivere | Da scrivere, con monitoraggio e on-call |
| Diritti degli interessati/export | Cliente titolare; Fuel Coach fornisce strumenti | Fuel Coach supporta il titolare | Fuel Coach gestisce per contratto |

Senza M5-02, backup/restore verificato e un monitor con avviso reale, una
promessa di SLA sarebbe una promessa non verificata. La decisione D-DIST-08
riguarda canale, persona responsabile, orari e tempi di prima risposta; non è
stata scritta né implementata.

### 4.7 Rischi principali e mitigazioni

| Rischio | Modello più esposto | Impatto | Mitigazione / decisione |
|---|---|---|---|
| Fuga o scrittura tra inquilini/clienti | B | Alto | Test multi-inquilino su tutte le rotte, export, allegati, job, backup; in A confine per installazione; decidere D-DIST-03 |
| Archivio unico JSON corrotto o lento con più clienti | B, A con molti atleti | Alto | Non riscrivere ora; in B progetto B2 e test di carico; in A backup e restore provati; misurare prima della vendita |
| Servizio dorme o è sospeso (billing) | A/B | Alto per promemoria e gara | D-DIST-06: piano a pagamento/pinger/hosting, monitor attivo e avviso reale |
| Account provider gratuiti sospesi o limiti superati | A1/A2 | Medio | Documentare i limiti, scegliere chi paga, monitorare spazio e backup |
| Ruoli GDPR, DPIA, DPA e retention non approvati | Tutti | Alto | D-DIST-10, PRIV-01/M4-03 con consulente; A1 richiede DPA per cliente; B richiede DPIA multi-inquilino |
| Attribuzione delle scritture dell'atleta | Tutti | Medio | D-DIST-05/M4-04: togliere la password impostabile dal coach o accettare l'attribuzione debole dichiarata |
| Notifiche promesse ma non consegnate | Tutti | Medio | D-DIST-09/M3-06: canale verificato e destinatario autorizzato; il test con finto provider non è una prova reale |
| Pagamenti/fattura elettronica mancanti | B, A2 | Medio | D-DIST-07/M5-04: partire da fattura manuale in A1, poi fornitore in B |
| Supporto non sostenibile o versioni divergenti | A, C | Medio | Limiti di perimetro, canale e tempi scritti; in A1 pacchetto e checklist; in B un solo deploy |
| Dati del ristorante o licenze di terzi | Tutti, in particolare B | Basso/Medio | M15-04 separato; dichiarare assenza di database finché non acquistato |

---

## 5. Verifica di email e notifiche in ambiente di test

Richiesta del punto: verificare in ambiente di test la consegna di email e
notifiche **senza inviare comunicazioni reali senza autorizzazione**. In
questo giro non è stata inviata alcuna email, notifica Telegram, WhatsApp o
Web Push reale e non è stata usata alcuna credenziale.

- Nuovo `test/distribution-delivery.test.js` (solo ambiente di test, alcuna
  rete reale):
  - `mailer.send` con `fetch` iniettato verifica la richiesta Resend, il
    destinatario e l'esito positivo senza chiamare Internet;
  - `channels.deliver` con `fetch` globale sostituito da un finto trasporto
    verifica i tre percorsi email verificata, Telegram e WhatsApp, controlla
    URL e corpi delle richieste e ripristina il `fetch` reale;
  - un'email configurata ma **non verificata** non chiama alcun trasporto;
  - `push.send` con `fetcher` iniettato verifica la cifratura e l'invio a una
    sottoscrizione senza rete reale.
- Prove già presenti che coprono lo stesso confine: `test/mailer.test.js`,
  `test/channels.test.js`, `test/email-optional.test.js`,
  `test/a7-comms.test.js`, `test/binario-c-telegram-contract.test.js`,
  `test/push.test.js`, `test/push-http.test.js`. Dimostrano che senza chiave o
  senza dominio verificato il canale dice cosa manca e non promette consegna,
  che i webhook rifiutano firme errate e che un retry non duplica l'avviso.
- **Limite dichiarato:** il test con trasporto finto prova il codice e i
  payload, non la consegna reale nella casella, su Telegram/WhatsApp o sul
  dispositivo iOS/Android. L'accettazione di `M3-06` resta manuale: serve un
  canale configurato e autorizzato che consegni un promemoria reale a un
  destinatario autorizzato. Le credenziali non sono state chieste né usate in
  questo giro.

L'esito della prova nella build di anteprima è **superato**: il test è verde
insieme alla suite Node e alla build Docker; l'esito è registrato anche in
[CHANGELOG.md](../CHANGELOG.md) e [WORKLOG.md](../WORKLOG.md). Resta fermo il
limite dichiarato sopra: nessuna consegna reale è stata fatta.

---

## 6. Impatto della scelta, in pratica

### Se si sceglie A1 (raccomandato per il primo periodo)

1. Registrare in `DECISIONI.md` modello A1, confine = installazione (D-DIST-03)
   e il percorso di uscita/export.
2. Non toccare lo schema; preparare per ogni cliente una checklist di consegna
   (account Supabase/Render/dominio, `FC_SECRET_KEY`, backup, prova di
   ripristino, monitor, canale email verificato) e un DPA.
3. Scegliere hosting sempre acceso (D-DIST-06) e supporto (D-DIST-08); solo
   dopo attivare il monitor e verificare un avviso reale.
4. Fatturazione annuale manuale e fattura elettronica secondo il commercialista;
   nessun gateway applicativo finché non serve.
5. Decidere `M4-04` (attribuzione/password atleta) e `M3-06` reale prima di
   dichiarare il servizio pronto.
6. Rivalutare B dopo i primi clienti misurando tempo di consegna, supporto,
   costi e richieste di self-service; non riscrivere il database prima.

### Se si sceglie B

Prima di implementare: decidere B1/B2, modello di appartenenza e ruoli,
tenantizzazione di export/allegati/backup/notifiche/AI/MCP, fornitore pagamenti
e fatturazione, DPA/DPIA e supporto; scrivere test tra due inquilini per ogni
percorso critico e una prova di carico. La scelta autorizza un progetto di
riscrittura **dopo** questo documento, non in questo giro.

### Se si sceglie C

Definire contratto di licenza, canale di supporto e responsabilità privacy
(licenziante senza accesso ai dati salvo supporto), checklist di installazione
e aggiornamento; dichiarare che il cliente gestisce hosting, backup e
sicurezza operativa.

---

## 7. Cosa non è stato fatto in questo giro

- Nessuna riscrittura dello schema `fuel_state` né migrazione dei dati.
- Nessun pagamento, abbonamento, ricevuta, fattura elettronica, SLA o sistema
  di supporto implementato.
- Nessuna decisione registrata in `DECISIONI.md`: il documento è input per il
  proprietario e per il consulente; le voci D-DIST sono da confermare.
- Nessun dato reale letto o modificato; nessun contatto, email, Telegram,
  WhatsApp, Web Push o deploy eseguito; Render resta sospeso dal billing
  (`/healthz`, `/api/ping`, `/opsz` → `503` al 31/12/2026).
- `M3-06` resta manuale finché non c'è una consegna reale autorizzata;
  `M15-04` resta una decisione separata sulla banca dati dei ristoranti.

## Collegamenti

- [COMMERCIAL.md](COMMERCIAL.md) · [CONSEGNA.md](CONSEGNA.md) ·
  [PRIV-01](pilota/PRIV-01-gap-pre-pilota.md) ·
  [DPIA-REGISTRO-TRATTAMENTI.md](DPIA-REGISTRO-TRATTAMENTI.md) ·
  [PROTEZIONE-DATI.md](PROTEZIONE-DATI.md) ·
  [SOLO-CLOUD.md](SOLO-CLOUD.md) · [HOSTING-GRATIS.md](HOSTING-GRATIS.md) ·
  [MONITORAGGIO-ESTERNO.md](MONITORAGGIO-ESTERNO.md) ·
  [BACKUP-INDIPENDENTE.md](BACKUP-INDIPENDENTE.md) ·
  [PILOT.md](PILOT.md) · [BACKLOG-COMPLETAMENTO.md](BACKLOG-COMPLETAMENTO.md)
- Codice verificato: `server.js`, `access.js`, `supabase/schema.sql`,
  `mailer.js`, `channels.js`, `push.js`, `test/distribution-delivery.test.js`,
  `test/isolation-proof.test.js`, `test/roles-matrix.test.js`,
  `test/audit-csv.test.js`, `test/monitor.test.js`,
  `test/independent-backup.test.js`, `Dockerfile`, `Docs/DECISIONI.md`.
