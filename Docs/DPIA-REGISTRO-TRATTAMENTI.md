# Registro dei trattamenti, rischi e valutazione di necessità della DPIA

**Bozza tecnica di input — non è una DPIA e non dichiara la conformità al GDPR.**
Versione dell'app esaminata: **5.203.0** (schema archivio v18). Redatta il
31/12/2026 sui sorgenti e sui documenti del repository (in particolare
[PROTEZIONE-DATI.md](PROTEZIONE-DATI.md), [PRIVACY.md](../PRIVACY.md),
[SECURITY.md](../SECURITY.md), `privacy.js`, `fieldcrypto.js`, `secrets.js`,
`access.js`, `server.js`, `routes/health.js`, `routes/connections.js`,
`routes/public.js`, `push.js`, `offsite.js`, `Docs/ADMIN.md`,
`Docs/RUNBOOK.md`).

La qualificazione dei ruoli (titolare, responsabile, contitolare, DPO), le basi
giuridiche, i testi dell'informativa, i contratti con i fornitori e la decisione
sulla DPIA spettano al titolare e a un consulente competente. Questo documento
mette in fila fatti tecnici, limiti ed evidenze perché quella revisione parta da
dati verificabili e non da affermazioni di conformità.

**Perimetro e limiti di questa bozza**

- Esame **statico** dei sorgenti e delle prove sintetiche già presenti
  (`test/fieldcrypto.test.js`, `test/encryption-install.test.js`,
  `test/secrets.test.js`, `test/roles-matrix.test.js`,
  `test/isolation-proof.test.js`, `test/health-consent-http.test.js`,
  `test/sec-04-07.test.js`, `test/assistant-*.test.js`, `test/mcp-oauth.test.js`,
  `test/privacy*.test.js`, `test/garmin-health.test.js`, `test/backup*`,
  `test/independent-backup.test.js`). Nessun dato reale è stato letto o
  modificato.
- Il progetto Supabase live, il pannello Render, il repository GitHub e i
  fornitori esterni **non sono stati interrogati** per dati o configurazione:
  RLS, bucket, piani, sedi e DPA sono quelli dichiarati nei documenti e nel
  codice, non ricontrollati dal vivo in questo giro.
- Non sono stati verificati: volumi reali di atleti/dati, contratti e DPA dei
  fornitori, trasferimenti extra-SEE, configurazione dei log del provider,
  tempi di conservazione lato provider, esistenza di un DPO, età degli atleti.
- **Nessuna modifica a codice, dati reali, visibilità, licenza, copyright o
  accessi** è stata fatta per questo documento. Le azioni tecniche proposte qui
  sotto sono decisioni da prendere, non modifiche già eseguite.

---

## 1. Ruoli e presupposti da decidere prima del registro definitivo

La bozza di gap [PRIV-01](pilota/PRIV-01-gap-pre-pilota.md) elenca tre
modelli:

| Modello | Titolare | Responsabile | Conseguenza per registro e informativa |
|---|---|---|---|
| A. Studio titolare | coach/studio | Fuel Coach (proprietario) ex art. 28 | DPA per ogni studio, informativa dello studio, istruzioni documentate |
| B. Fuel Coach titolare | proprietario Fuel Coach | fornitori come sub-responsabili | informativa e consensi Fuel Coach verso gli atleti, oneri diretti su diritti e breach |
| C. Contitolarità | studio + Fuel Coach | accordo art. 26 | ripartizione trasparente, più complessa |

Il default di lavoro indicato in PRIV-01 è il modello A per il pilota dedicato,
**ma non è una decisione registrata**. Finché il titolare non decide:

- le caselle «titolare» e «responsabile» del registro restano da completare;
- non si può stabilire chi risponde alle richieste degli interessati, chi
  notifica una violazione e chi firma l'informativa;
- i fornitori (Render, Supabase, GitHub, posta, canali, fornitori AI, servizi
  di attività) vanno censiti come **sub-responsabili da verificare**, non come
  soggetti già contrattualizzati.

Altre caselle da completare con il titolare/consulente: identità e recapito del
titolare, eventuale DPO, eventuale rappresentante, base giuridica definitiva di
ogni trattamento, valutazione dell'età degli atleti e consenso dei genitori se
si trattano minori. Questa bozza non nomina nessuno di questi soggetti.

---

## 2. Registro dei trattamenti (art. 30 GDPR) — bozza tecnica

**Avvertenza**: è una bozza di lavoro tecnica, non il registro approvato. Le
basi giuridiche sono proposte da validare con il consulente; la colonna
«Retention» rimanda alla §6, dove stanno i valori implementati e le proposte da
approvare; le misure rimandano alla §5. La matrice completa di campi, schermate
e destinatari è in [PROTEZIONE-DATI.md](PROTEZIONE-DATI.md).

| ID | Trattamento e finalità | Base giuridica proposta (da validare) | Interessati e categorie di dati | Origine | Destinatari e trasferimenti | Retention | Misure e prove |
|---|---|---|---|---|---|---|---|
| RT-01 | **Account, autenticazione, autorizzazione e sicurezza** — accesso ruoli, sessioni, MFA/passkey, inviti, controllo accessi, registro operazioni | contratto/precontratto; legittimo interesse per sicurezza e log (proposta) | atleti, staff, amministratore; nome, username, hash scrypt password, impronte SHA-256 sessioni/token, segreto TOTP sigillato, passkey pubblica, ruoli, inviti (impronta), IP e azione nel registro | atleta/staff/admin; server | server, host, Supabase; fornitori di posta solo per reset amministratore; trasferimenti da verificare | fino a revoca/cancellazione; sessioni 30 giorni di default; inviti 72 ore; audit 365 giorni/5.000 voci; vedi §6 | scrypt, hash sessioni, CSRF, rate limit, MFA/passkey staff, cifratura segreti; `test/roles-matrix.test.js`, `test/security*.test.js` |
| RT-02 | **Profilo atleta, piano alimentare/allenamento, obiettivi e periodizzazione** — gestione del rapporto di coaching | contratto/precontratto | atleta; nome, sesso, età, altezza, peso e massa grassa correnti, obiettivo, allergeni, restrizioni, settimana/schemi, carichi, obiettivo peso, storico piano | atleta, staff, import | staff dell'installazione (lettura di tutti gli atleti), admin; fornitori solo se collegati; nessun AI di default salvo invio esplicito | durata del rapporto; storico piano 20 versioni; vedi §6 | ruoli server-side, separazione compiti, cifratura parziale dei campi sanitari; `test/isolation-proof.test.js`, `test/roles-matrix.test.js` |
| RT-03 | **Diario alimentare, idratazione, lista della spesa, ricette personali/assegnate** — coaching nutrizionale | contratto | atleta; voci diario, macro, acqua, preferenze, ricette, note | atleta, import CSV/MyFitnessPal, ingest | staff, admin; ricerca alimenti esterna solo con il testo cercato | tetti interni (diario 1500 voci, idratazione 200, ecc.); durata rapporto; vedi §6 | separazione ruoli, rifiuto salvataggi non validi; `test/product-http.test.js`, `test/roles-matrix.test.js` |
| RT-04 | **Dati sanitari e di benessere** — check-in, parametri biometrici, circonferenze, BIA/test di endurance, esami del sangue, visite, infortuni, diario del ciclo, ciclo importato da Garmin | **consenso esplicito art. 9** per i dati sanitari (proposta); contratto per la parte di coaching | atleta; peso, sonno, energia, FC, HRV, SpO2, pressione, temperatura, glicemia, Body Battery, stress, idratazione, composizione corporea, circonferenze, referti e valori ematici, visite, infortuni, sintomi e temperatura basale, ciclo | atleta, staff, Garmin/WHOOP/Open Health Sync, import CSV/Apple Health, dispositivo | staff (letture di tutti gli atleti), admin; Garmin/WHOOP/Open Health Sync solo se collegati; AI solo per dati numerici selezionati; nessun altro | tetti 3000 misure, 2000 misure corporee, 730 voci ciclo, 200 valutazioni, 200 esami, 200 visite, 100 infortuni; cancellazione atleta; vedi §6 | cifratura campo per campo AES-256-GCM (`fieldcrypto.js`), consenso bloccante per scritture, ruoli e proprietà; `test/encryption-install.test.js`, `test/health-consent-http.test.js`, `test/fieldcrypto.test.js`, `test/cycle.test.js`, `test/body-measures.test.js` |
| RT-05 | **Allegati e contenuti multimediali** — referti, foto dei progressi, foto/video attività e mappe dei punti | consenso art. 9 per i dati sanitari; contratto per i contenuti dell'attività | atleta; nome file, data, nota, coordinate GPS, MIME, dimensione, impronta; byte del file in bucket privato o su disco | atleta, staff | atleta, staff, admin; Supabase Storage o host; link temporanei di 60 s | finché il referto/foto non è eliminato o l'atleta cancellato; coda di cancellazione allegati; backup indipendenti includono i byte; vedi §6 | metadati sigillati; bucket privato; accesso autenticato o firmato; limite 6 MB/formati chiusi; `test/activity-media.test.js`, `test/progress-photos.test.js`, `test/security-http.test.js` |
| RT-06 | **Attività sportive, tracce GPS e integrazioni** — analisi allenamenti, meteo, invio sedute, sincronizzazione salute/attività | contratto; consenso esplicito dell'atleta per il collegamento al servizio (proposta) | atleta; attività, tracce GPS, battito, potenza, giri, nome attività, decisioni coach, token OAuth/chiavi personali sigillati | upload FIT/TCX/CSV, Strava, Garmin, Polar, COROS, Suunto, Intervals.icu, Open Health Sync | servizi collegati scelti dall'atleta; Open-Meteo (coordinate arrotondate); Intervals/Garmin/COROS/Suunto per l'invio sedute; staff, admin | attività fino a potatura interna (max 40.000) o cancellazione; token fino a revoca; vedi §6 | token sigillati, scope minimo dove previsto, consenso Garmin/WHOOP/OHS, HTTPS; `test/garmin-health.test.js`, `test/sync.test.js`, `test/sec-08` in `test/sec-review-fixes.test.js` |
| RT-07 | **Messaggi, note, annotazioni, memoria del coach, note settimanali** — comunicazione e coaching | contratto/consenso; legittimo interesse solo per la sicurezza del servizio (proposta) | atleta e staff; testo libero, autore, data, stato di lettura, preferenze e memoria coach (può contenere infortuni/preferenze), note settimanali | atleta, staff, canali Telegram/WhatsApp | thread visibile ad atleta e staff; admin legge; canali esterni scelti; fornitori AI per la memoria coach nel contesto delle proposte | ultime 2000 righe per thread; 200 annotazioni; cancellazione atleta; in chiaro a riposo; vedi §6 | ruoli e proprietà; registro senza testo; `test/messages-http.test.js`, `test/coach-memory.test.js`, `test/roles-matrix.test.js` |
| RT-08 | **Notifiche, promemoria e comunicazioni** — avvisi in app, email, Telegram, WhatsApp, Web Push | contratto; consenso/preferenze per i canali (proposta) | atleta/staff; destinatario, testo, contatto (email, telefono, chat id), endpoint e chiavi push, preferenze e fasce di silenzio | server, atleta/staff | Resend/SendGrid/Mailgun/Brevo, Telegram, WhatsApp, Slack, servizi push del browser (FCM/Mozilla/Apple/WNS) | coda e registro 2000 righe ciascuno; notifiche potate; push finché sottoscrizione attiva; vedi §6 | opt-in per canale, token/segreti sigillati, webhook firmati; contenuti con possibili dati di salute: vedi rischi R-06; `test/notifications*.test.js`, `test/telegram-webhook.test.js` |
| RT-09 | **Assistente AI personale** — proposte piano/dieta, stima pasto da foto/voce, ricetta da foto, lettura seduta, conflitti | contratto/consenso; chiave e account personale della persona (proposta di base da validare) | atleta e staff che usano l'assistente; nome, obiettivo, peso, allergeni, memoria coach, carichi, catalogo alimenti/schemi; testo/foto del pasto o della ricetta; numeri della seduta e campi check-in selezionati; chiave AI sigillata | atleta/staff; risposta AI; dati già in archivio | fornitore AI scelto dalla persona (OpenRouter o endpoint compatibile; chiave personale, spesa della persona); nessun server AI condiviso | prompt e risposte non conservati sul server; foto non conservata; proposte in `aiProposals` fino a decisione; chiave fino a scollegamento | host verificato con allowlist HTTPS, chiave sigillata, approvazione umana, registri senza prompt; `test/ai*.test.js`, `test/meal-estimate.test.js`, `test/recipe-photo-ai.test.js` |
| RT-10 | **Assistenti esterni (MCP/OAuth 2.1) e automazioni** — accesso autorizzato con scope, proposte di scrittura, ingest esterno | autorizzazione/consenso dell'atleta; contratto per il servizio (proposta) | atleta; scope concessi, impronte SHA-256 di token/codici, richieste in attesa, registro chiamate (ultime 20), chiave di idempotenza e risposta 24 ore | atleta e assistenti esterni | assistente scelto dall'atleta; fornitori configurati; OAuth 2.1 con PKCE | accessi 30/90/365 giorni; richieste 7 giorni; codici 5 minuti; idempotenza 24 ore; cancellazione atleta; vedi §6 | scope minimi, token solo impronta, conferma umana per le scritture, tetti per accesso; `test/assistant-*.test.js`, `test/mcp-oauth.test.js`, `test/idempotency*.test.js` |
| RT-11 | **Condivisione progressi, feed ICS e inviti** — link di sola lettura, calendario, primo accesso | contratto; consenso per il peso condiviso (proposta) | atleta; categorie scelte, dati di peso/diario/costanza per il link, eventi del calendario per ICS, token/ impronte, nome e username nell'invito | atleta, server | chiunque possieda il link o il feed (portatore); browser del destinatario | link 1-30 giorni + 30 giorni di conservazione dopo la fine; ICS fino a revoca; invito 72 ore; vedi §6 | token solo impronta, scadenza e revoca, testo ICS solo calendario; `test/progress-share.test.js`, `test/ics*.test.js`, `test/invites*.test.js` |
| RT-12 | **Backup, snapshot, export e ripristino** — continuità, sicurezza, portabilità | contratto/legittimo interesse per sicurezza e continuità (proposta) | installazione; copia dell'archivio, cronologia, allegati, credenziali sigillate nei backup | server | admin (export/backup con riautenticazione); workflow GitHub con token per bundle; Supabase Storage; nessun atleta | storico 14 giorni/200 copie, copia giornaliera 30 giorni, artefatto GitHub 30 giorni; export manuali finché conservati; vedi §6 | cifratura campi e artefatto, RLS/service role, permessi, prova di ripristino; `test/independent-backup.test.js`, `test/verify-backup-restore` |
| RT-13 | **Registro audit, errori client e monitoraggio** — sicurezza, diagnosi e continuità | legittimo interesse (sicurezza/diagnosi) (proposta) | staff e atleti che agiscono; azione, ruolo, utente/bersaglio, IP, ora, esito, meta minimizzati; firma errori client; contatori | server e browser | admin; host (log console); workflow di monitoraggio esterno se configurato | audit 5.000 voci/365 giorni; 40 firme errori; log piattaforma secondo piano host (da verificare); vedi §6 | `cleanMeta`, niente valori sanitari, tetto e priorità eventi critici; `test/audit*.test.js`, `test/client-errors.test.js` |
| RT-14 | **Dati locali del browser e uso offline** — piano, diario, check-in e coda non inviata | contratto | atleta; copia locale dello stato e coda, preferenze tema, chiave AES-GCM in IndexedDB | browser dell'atleta | browser dell'atleta; nessun altro | copia e coda cifrate, massimo 100 voci/30 giorni; logout cancella copia e coda; vedi §6 | AES-GCM, chiave non estraibile dove IndexedDB disponibile, service worker senza cache API; `test/offline-durable.test.js` |
| RT-15 | **Analytics dello staff e metriche aggregate del pilota** (se attivate) | legittimo interesse/contratto di coaching (proposta) | atleti dell'installazione; aggregati di aderenza, sonno, energia, peso, giorni di attività; eventuali metriche pilota aggregate, senza note e senza contenuto libero | server | staff; per il pilota, solo report aggregati se definiti | durata del rapporto; nessuna conservazione aggiuntiva dedicata nel codice per il pilota; vedi §6 | accesso staff, nessun dato di contatto o nota; `GET /api/analytics` (codice); da validare per il pilota |
| RT-16 | **Consensi, revoche e accettazioni** — prova del consenso e degli obblighi | obbligo di prova/consenso (proposta) | atleta; riga di consenso (tipo, versione, data, esito, IP), storico health-data, accettazione condizioni | atleta, amministratore | server; admin per il registro | 50 righe per atleta e 2000 in `state.consents`; nessuna scadenza automatica; **limite**: la copia in `state.consents` non viene rimossa dalla cancellazione dell'atleta; vedi §6 | storico versionato, consenso personalissimo dell'atleta, versione corrente `2026-11`; `test/health-consent-http.test.js`, `privacy.js` |

**Completamento del registro**: per ottenere un registro art. 30 definitivo
mancano identità/recapiti di titolare e responsabile, DPO (se nominato), basi
giuridiche approvate, elenco dei sub-responsabili con DPA e sedi, tempi di
conservazione approvati e descrizione delle misure organizzative. Questa bozza
non colma quei vuoti.

---

## 3. Mappa dei flussi

```text
                      HTTPS (TLS del fornitore/host)
 Browser atleta/staff  ───────────────────────────────►  Server Node (host)
   │  localStorage cifrato (copia + coda)                         │
   │  IndexedDB: chiave AES-GCM                                   │
   │                                                              ├─► Supabase: fuel_state (riga JSONB id=1)
   │                                                              │   fuel_state_history (snapshot)
   │                                                              │   Storage privato fuel-attachments / fuel-backups
   │                                                              │   accesso solo con service_role
   │                                                              ├─► fornitori collegati (Strava, Garmin, WHOOP,
   │                                                              │   Intervals, COROS, Suunto, Open Health Sync, …)
   │                                                              ├─► notifiche (Resend, Telegram, WhatsApp, push)
   │                                                              ├─► fornitori AI scelti dalla persona
   │                                                              └─► Open-Meteo / ricerca alimenti e PubMed (query)
   │
   └─ link pubblici portatili: /api/progress-share/<token>, /api/calendar/<token>.ics,
      /invite/…, /LICENSE, /api/license, /healthz, /readyz, /opsz, /.well-known/security.txt
 GitHub: repository pubblico (solo sorgenti e documenti), Actions/CI,
         artefatto di backup cifrato (30 giorni)
 Backup indipendenti: bundle firmato via token → artefatto cifrato su GitHub
 Amministrazione: export JSON e backup scaricati con riautenticazione → dispositivo locale
```

| Flusso | Dati e direzione | Transito / a riposo | Destinazione e conservazione | Evidenza / limite |
|---|---|---|---|---|
| F-01 Accesso e sessione | credenziali, token di sessione, cookie `fc_sid` | HTTPS; hash SHA-256 del token in archivio; cookie `HttpOnly`/`SameSite`/`Secure` in produzione | server/Supabase; scadenza default 30 giorni, 2000 sessioni | `server.js`, `access.js`; il cookie non è cifrato nel browser ma contiene un token casuale |
| F-02 Archivio condiviso | intero stato letto/scritto dal server (tranne segreti filtrati al browser) | HTTPS verso Supabase; JSONB con campi sanitari sigillati e altri in chiaro | Supabase `fuel_state` (id=1), `fuel_state_history` | RLS senza policy, `service_role` solo server; non verificato dal vivo |
| F-03 Salute e check-in | misure, documenti, visite, infortuni, ciclo, misure corporee, BIA/test | HTTPS; campi sigillati AES-256-GCM a riposo; letture in memoria chiare | Supabase; copie e backup ereditano il sigillo | `fieldcrypto.js` 5.202.0; peso/composizione del profilo restano in chiaro (limite) |
| F-04 Allegati | byte dei referti/foto/video + metadati | HTTPS; byte nel bucket privato o su disco, metadati sigillati; link firmato 60 s | Supabase Storage `fuel-attachments` o `DATA_DIR/attachments`; backup indipendenti includono i byte | byte non cifrati campo per campo; cancellazione tramite coda `attachmentDeletes` |
| F-05 Integrazioni attività/salute | token OAuth/chiave personale, attività, parametri biometrici/ciclo | HTTPS verso il fornitore; token sigillati nell'archivio; dati importati in chiaro o sigillati secondo il campo | fornitori scelti dall'atleta; dati anche in `fuel_state` | Garmin/WHOOP/Open Health Sync richiedono consenso salute; copie presso il fornitore restano fuori dal controllo dell'app |
| F-06 Assistente AI | contesto numerico/selezionato, testo/foto, memoria coach, chiave personale | HTTPS verso l'host verificato; chiave nell'intestazione; nessun prompt/risposta conservato sul server | fornitore AI scelto dalla persona; proposte in `aiProposals` | foto pasto non conservata; il fornitore può conservare/loggare secondo i propri termini: da verificare |
| F-07 Notifiche e messaggi | testo, contatti, token di canale, endpoint push; possono includere riepiloghi di check-in | HTTPS verso fornitori; token/segreti sigillati; testo in chiaro nell'archivio | canali scelti e relativi fornitori; copia in-app in `notifications`/`messages` | contenuto potenzialmente sensibile su dispositivi/log del fornitore: vedi R-07 |
| F-08 Assistenti MCP/OAuth e ingest | token Bearer (impronta), scope, richieste, scritture confermate | HTTPS; token in chiaro solo alla creazione, impronta SHA-256 nell'archivio | server; assistente esterno; registro `assistant.*`/`idempotency` | consenso e conferma umana; scadenze e tetti; test dedicati |
| F-09 Link pubblici | token portatore, dati scelti (progressi/calendario), nome/username nell'invito | HTTPS; token solo come impronta in archivio; nessuna autenticazione sul link | browser di chi apre il link; scadenza o revoca | token = password; screenshot/inoltro fuori controllo; ICS fino a revoca |
| F-10 Backup e ripristino | copia dell'archivio, cronologia, allegati, credenziali sigillate | HTTPS; campi/artefatti cifrati; export admin/backup in chiaro dopo riautenticazione | Supabase history/Storage, GitHub artifact cifrato (30 giorni), file scaricati dall'admin | backup indipendente cifrato con passphrase separata; Render sospeso al 31/12: freschezza da verificare |
| F-11 Log e diagnostica | azione, utente/bersaglio, IP, esito, firma errore; password generata in console se manca variabile | HTTPS verso host; registro nell'archivio in chiaro; log host | `fuel_state.audit`, `clientErrors`; log del fornitore host | retention host non verificata; password generata una volta in console (comportamento dichiarato) |
| F-12 Browser offline | piano, diario, check-in, coda | AES-GCM in `localStorage`, chiave in IndexedDB (ripiego locale) | dispositivo dell'atleta | dispositivo compromesso o XSS resta fuori garanzia; logout pulisce |

---

## 4. Analisi dei rischi (stima tecnica preliminare)

Metodo: analisi qualitativa tecnica, non una DPIA formale né una valutazione
legale. Probabilità e impatto sono stime dichiarate come preliminari; il
titolare/consulente dovrà confermarle o sostituirle con la propria metodologia.
I riferimenti a `PRIVACY.md`/`SECURITY.md` sono evidenti anche dove quei
documenti riportano valori diversi dal codice (vedi §10).

| ID | Rischio | Cause / evidenze tecniche | Impatto | Probabilità stimata | Misure esistenti | Rischio residuo / azione proposta |
|---|---|---|---|---|---|---|
| R-01 | **Accesso non autorizzato tra ruoli o a dati di altri atleti** | Tutto lo staff legge tutti gli atleti, compresi `/api/health/summary` e `/api/health/export`; l'atleta è isolato (test) ma lo staff no. `coachId` limita scritture/connessioni, non la lettura | Alto | Media | ruoli e permessi server-side, separazione compiti, isolamento atleta, audit `health.*`; `test/isolation-proof.test.js`, `test/roles-matrix.test.js` | limite dichiarato in `PROTEZIONE-DATI.md`; decidere se introdurre letture per singolo atleta/studio e limitare l'export salute a chi assiste |
| R-02 | **Account staff o amministratore compromesso** | L'admin legge l'archivio, esporta, ripristina, gestisce sessioni/staff; un account staff legge tutti gli atleti; MFA TOTP/passkey disponibile ma `mfaRequiredForStaff: false` di default; sessione 30 giorni | Alto | Media | scrypt, CSRF, rate limit, sessioni hashed, TOTP/passkey, riautenticazione su export/backup/ripristino, revoca sessioni, audit | abilitare MFA obbligatoria per lo staff nella configurazione dell'installazione; rivedere ruoli/accessi periodicamente; definire procedura di revoca d'emergenza |
| R-03 | **Perdita, errore o uso della chiave di cifratura** | `FC_SECRET_KEY` (o derivata da `SUPABASE_SERVICE_KEY`) apre campi sanitari e segreti; senza chiave i campi non si aprono; `openState` li toglie e conta `failed`; nessun blocco automatico dei salvataggi con `failed > 0` (SEC-18); rotazione con `FC_SECRET_KEY_PREVIOUS` | Alto (integrità/disponibilità) | Media | cifratura campo per campo, chiave fuori dal DB, rotazione, test di chiave sbagliata/assente, prova di ripristino | definire custodia/backup della chiave, allarme su `failed > 0`, blocco salvataggi in errore; verificare chi accede all'host e ai suoi secret |
| R-04 | **Dati personali e sanitari in chiaro a riposo o in copie** | Restano in chiaro profilo (`weight`, `height`, `bodyFat`, `sex`, `age`, contatto), diario alimentare, attività/GPS, note/messaggi, memoria coach, proposte AI, chiave VAPID privata, byte degli allegati, export/backup admin JSON; cifratura campo per campo non è cifratura del documento né del disco | Medio-Alto | Media | RLS/service_role, bucket privati, cifratura selettiva AES-256-GCM, permessi file/DB, backup indipendenti cifrati | verificare cifratura disco/Storage del fornitore e DPA; valutare ampliamento dei campi sigillati o minimizzazione; non dichiarare «tutto cifrato» |
| R-05 | **Fornitori senza DPA censiti, trasferimenti extra-SEE o sub-responsabili ignoti** | Render, Supabase, GitHub, posta, Telegram/WhatsApp/Slack, push, fornitori AI, servizi attività, Open-Meteo, ricerca alimenti/PubMed; nessun DPA raccolto in questo repository; sedi e trasferimenti non verificati; repository pubblico | Alto (conformità/contratti) | Media-Alta | elenco dati in `PROTEZIONE-DATI.md` §2.1; HTTPS; chiavi personali dove possibile | censire fornitori effettivi, DPA, sedi/trasferimenti, retention e sub-responsabili; decidere se il repository pubblico resta tale (vedi `RAPPORTO-VISIBILITA.md`) |
| R-06 | **Dati inviati al fornitore AI oltre il necessario o conservati dal fornitore** | Contesto con nome, obiettivo, peso, allergeni, memoria coach (può contenere infortuni), catalogo/schemi; foto/testo del pasto o ricetta; numeri attività e campi check-in; provider scelto dalla persona; nessun prompt/risposta sul server | Medio-Alto | Media | chiave personale, host allowlist HTTPS, consenso/attivazione esplicita, proposte approvate da persona, nessuna conservazione server di foto/prompt | accordo/consenso informato sui dati in uscita, verifica termini del fornitore (retention, addestramento, trasferimenti), minimizzazione del contesto; decisione su DPA e informativa |
| R-07 | **Dati di salute in notifiche e canali esterni** | `notifyCoachOfAthlete` per il check-in costruisce un riepilogo con peso, energia, sonno e FC a riposo e lo invia al coach (notifica in-app e, se attivo, canali/push); messaggi/note/digest possono contenere testo libero; notifiche visibili su lock screen/log del fornitore | Medio | Media | preferenze e fasce orarie, opt-in canale, HTTPS, carico push cifrato aes128gcm | minimizzare i contenuti salute nelle notifiche o renderli scegliibili; verificare informativa e consenso; considerare rischi di dispositivo condiviso |
| R-08 | **Cancellazione incompleta o incoerente** | Due rotte diverse: `/api/me/delete` (`privacy.removeAthlete`, nessuna pietra tombale, ricevuta in `deletions`) e `/api/me/erasure` (rimozione manuale, pietra tombale, revoca OAuth solo con `sealedAccess`, non chiama `cleanupRemovedAthletes`); restano possibili copie: `state.consents`, `audit`, `pushSubscriptions`, progress shares/shareDrafts/idempotenza in base al percorso; backup e export non riscritti; copie presso fornitori | Alto (diritto all'oblio) | Media-Alta | entrambe le rotte chiudono sessioni, eliminano atleta e allegati in coda; tombstone su restore per `/api/me/erasure`; audit e ricevute; test cycle/security | unificare il percorso di cancellazione, rimuovere `state.consents`/push/progress shares e applicare tombstones a ogni cancellazione; documentare i limiti dei backup e dei fornitori; prova end-to-end su archivio sintetico + ripristino |
| R-09 | **Export incompleto o non corrispondente al formato documentato** | `/api/me/export` è intercettata da `routes/connections.js` (copia del solo oggetto `athlete`, formato `fuel-coach-v1`); la funzione `privacy.athleteExport` (formato `fuel-coach-export`) e la rotta in `server.js` restano dietro; non include byte allegati né record globali collegati (calendario, notifiche, condivisioni, accessi assistenti, registro) | Medio | Media | export JSON senza segreti/hash/password, `/api/health/export`, export admin minimizzato, test privacy/security | decidere il formato unico di portabilità, includere tutti i dati dell'atleta (o dire cosa manca), rimuovere/chiarire la rotta duplicata |
| R-10 | **Perdita o corruzione dell'archivio unico; ripristino non tempestivo** | Un solo documento JSON `fuel_state` id=1 per l'intera installazione; snapshot orari (14 giorni/200 copie), copia giornaliera (30 giorni), backup indipendente su GitHub (30 giorni, avvio manuale); Render sospeso dal billing al 31/12/2026; RPO/RTO proposti non approvati | Alto | Media | salvataggio con rollback su errore, storico, copia Storage, backup indipendente cifrato, prova di ripristino, tombstone | verificare freschezza dei backup in produzione, attivare scheduler/monitoraggio, provare ripristino indipendente e tempi reali; decidere RPO/RTO |
| R-11 | **Log host, console e registro espongono dati o credenziali** | Se `ADMIN_PASSWORD`/`COACH_PASSWORD` mancano, la password generata è stampata una volta in console; `audit` conserva IP e utente; log host (Render) con errori HTTP/URL e avvisi CSRF; retention log del fornitore non nota | Medio | Media | `cleanMeta` senza valori sanitari, password solo una volta, accesso ristretto all'host, security.txt | configurare password via secret/change; definire retention e accesso ai log del fornitore; evitare dati personali nei messaggi di log; documentare il residuo |
| R-12 | **Dispositivo o browser dell'atleta compromesso** | Copia offline e coda in localStorage (cifrate, chiave in IndexedDB), sessione nel browser, link pubblici portatili; XSS/estensione/dispositivo condiviso aggirano la cifratura locale | Medio | Media | AES-GCM offline, CSP senza script inline, logout pulisce copia/coda, token solo impronte lato server | dichiarare il limite in informativa; formazione/igiene dispositivo; nessuna promessa di sicurezza su dispositivo compromesso |
| R-13 | **Link portatori condivisi o conservati** | `progress-share` (token nell'URL, scadenza 1-30 giorni), ICS (token nell'URL, senza scadenza finché non revocato), invito (72 ore, monouso); chi riceve il link vede i dati fino a scadenza/revoca | Medio | Media | token casuali, solo impronta SHA-256 in archivio, revoca immediata, categorie scelte e peso solo con consenso | informativa sul fatto che il link è una password; scadenza di default per ICS o promemoria; consenso per condivisione |
| R-14 | **Visibilità del repository e incoerenza su licenza/segreto** | Repository GitHub pubblico verificato il 31/12/2026, mentre `LICENSE` §10a, `Docs/PROPRIETA.md`, `README.md` e altri dicono «repository privato» e rivendicano segreto commerciale; `PROVENANCE.txt` non presente nel checkout; licenza vieta copia/AI training | Medio (legale/IP) | Media | diritto d'autore, licenza proprietaria, intestazioni `X-Copyright`/`X-License`, `PROVENANCE` script/workflow, secret scan in build | relazione `RAPPORTO-VISIBILITA.md`; decisione del proprietario entro D-02; non modificare visibilità/licenza/copyright senza decisione |
| R-15 | **Minori, categorie particolari e consenso** | Dati sanitari art. 9 (peso, ciclo, referti, BIA, foto); età è un campo del profilo ma non c'è verifica dell'età né flusso di consenso genitoriale; il consenso salute è dell'atleta e lo staff può scrivere dati sanitari; l'informativa completa non è ancora approvata | Alto (se minori/consenso non válido) | Da verificare | consenso salute separato con versione e revoca, consenso personale dell'atleta, staff non può accettare per l'atleta; `test/health-consent-http.test.js` | decidere se si trattano minori e con quale base/consenso; far approvare informativa e testi dei consensi; verificare il consenso per ogni finalità (AI, notifiche, integrazioni) |
| R-16 | **Decisioni automatizzate o uso improprio dell'AI** | L'AI propone ma la persona approva; calcoli automatici di fabbisogno, prontezza, adattamento e conflitti possono orientare decisioni di coaching; non risulta una decisione unicamente automatizzata con effetti giuridici | Medio | Bassa-Media | approvazione umana obbligatoria, conflitti segnalati, nessun invio automatico di piani, registri senza prompt | dichiarare logica e ruolo umano in informativa; verificare con il consulente se la DPIA deve coprire anche il profiling e i criteri di prontezza/allergeni |

---

## 5. Misure tecniche e organizzative (TOM) — stato al 31/12/2026

Le misure sotto sono quella parte dei fatti tecnici che il registro e la DPIA
potranno usare come base. La colonna «Stato» distingue ciò che è **nel codice**
da ciò che è **parziale** o **da fare**; non è un'attestazione di conformità.

### 5.1 Misure tecniche

| Area | Misura e evidenza | Stato / limite |
|---|---|---|
| Autenticazione e password | Hash scrypt con salt casuale (`access.js`, `security.js`); password atleta mai in chiaro; reset admin con link monouso 30 minuti; invito monouso 72 ore con token solo come impronta | implementato; il recupero è solo per l'amministratore; password generata una volta in console se manca la variabile (§R-11) |
| Sessioni e token | Cookie `fc_sid` `HttpOnly`/`SameSite=Lax`/`Secure` in produzione; impronte SHA-256 delle sessioni in archivio; TTL predefinito 30 giorni (configurabile 1–90); logout chiude la sessione; revoca per persona e per sessione | implementato; 2000 sessioni massime; token Bearer dei clienti/API e MCP salvati come impronta |
| Secondo fattore | TOTP cifrato con codici di recupero hashati e passkey per lo staff; setup/disattivazione richiedono password attuale; attivazione revoca altre sessioni | disponibile per lo staff; `mfaRequiredForStaff` è **falso** di default e va acceso nella configurazione per renderlo obbligatorio |
| Autorizzazioni | Ruoli `admin`, `coach`, `nutrizionista`, `nutricoach`, `atleta` verificati sul server (`access.js`); separazione compiti accesa di default; atleta proprietario delle proprie rotte (test di isolamento); staff legge tutti gli atleti | implementato con il limite dichiarato R-01; proprietà e ruoli verificati nei test |
| CSRF, rate limit e input | `X-Requested-With` / `Sec-Fetch-Site` / Origin-Host (`SECURITY.md`); rate limit globale 180/min e blocco login; corpi JSON limitati; rotta admin protetta da ruolo | implementato; test e documentazione SECURITY/SECURITY.md |
| Cifratura in transito | HTTPS/TLS del provider/host; HSTS `max-age=31536000`; `Secure` cookie in produzione; HTTPS verso Supabase/GitHub/fornitori; webhook firmati dove previsto | implementato lato applicazione; configurazione TLS del singolo host non verificata dal vivo |
| Cifratura a riposo | AES-256-GCM campo per campo su campi sanitari (`fieldcrypto.js`), segreti, TOTP, chiavi AI e token (`secrets.js`); chiave `FC_SECRET_KEY` fuori dal DB o derivata via HKDF; rotazione con `FC_SECRET_KEY_PREVIOUS`; `failed` conteggiato | **parziale**: non cifra l'intero documento né disco/Storage del fornitore; byte allegati, profilo, diario, attività, note, VAPID privata ed export admin in chiaro; nessun fail-closed (§R-03) |
| Integrità e ripristino | Storico orario in `fuel_state_history` (default 14 giorni, max 200 copie, tiene 20 se pieno); copia giornaliera bucket `fuel-backups` (30 giorni); backup indipendente cifrato con passphrase separata e workflow GitHub (30 giorni, avvio manuale); prova di ripristino e copia pre-ripristino; tombstone rispettate dal ripristino | implementato, ma freschezza produzione e scheduler non verificati (Render sospeso); RPO/RTO proposti; tombstone solo per `/api/me/erasure` (§R-08) |
| Log, audit e diagnosi | `audit` max 5000 voci e 365 giorni (`access.js`), `cleanMeta` scarta chiavi sensibili, priorità a eventi critici; `clientErrors` fino a 40 firme; `security.txt` con contatto configurabile; monitoraggio esterno (workflow manuale) | parziale: PRIVACY/SECURITY dicono ancora «ultime 500 azioni»; log host non controllati dall'app; monitoraggio non sempre attivo; nessun registro violazioni esterno |
| Superficie applicativa | CSP `script-src 'self'`, `frame-ancestors 'none'`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`; escaping client; service worker senza cache API; zero dipendenze npm runtime; scansione segreti in build/CI | implementato; controlli automatici non sostituiscono un penetration test |
| Segreti e fornitori | Variabili d'ambiente per chiavi server; secret GitHub per backup; chiavi personali degli atleti/staff sigillate; token MCP e share solo impronte; chiavi AI mai restituite al browser | parziale: secret in Render/GitHub e chiave di cifratura dipendono dall'accesso all'host; DPA e sedi non raccolti |
| Dati locali | Copia e coda offline cifrate AES-GCM, chiave non estraibile dove possibile, logout cancella; service worker non cache API | implementato; dispositivo compromesso fuori garanzia |

### 5.2 Misure organizzative (da completare con il titolare)

| Misura | Stato / evidenza | Azione proposta |
|---|---|---|
| Ruoli e responsabilità privacy | ruoli tecnici definiti (`access.js`, `SECURITY.md`); titolare/responsabile/DPO non formalizzati | decidere modello GDPR (PRIV-01 §1) e nominare referenti per sicurezza, diritti e incidenti |
| Accessi e revisione account | account personali dello staff creati dall'admin, disattivazione dal pannello, sessioni revocabili, MFA/passkey disponibili | attivare MFA obbligatoria per lo staff in produzione, revisione periodica di staff e sessioni (`RUNBOOK.md` prove mensili) |
| Informativa e consensi | `PRIVACY.md` è nota tecnica, non informativa approvata; consenso salute versionato e separato; consensi canali/AI/integrazioni da uniformare | far redigere e approvare informativa atleta/staff e testi di consenso; mappare revoche e conseguenze (lettura dati già presenti) |
| Retention e cancellazione | tetti e scadenze tecniche in §6; nessuna policy approvata; due percorsi di cancellazione | approvare tabella di conservazione, unificare cancellazione e verificare backup/fornitori |
| Diritti degli interessati | export, cancellazione, consenso e modifica dati esistono in parte; manca un registro richieste e un flusso unico | definire canale, registro, verifica identità, termini e modello di risposta (§7) |
| Incidenti e violazioni | `security.txt` configurabile; nessuna procedura o simulazione registrata; monitoraggio manuale | approvare procedura §8, nominare responsabili e sostituti, configurare contatto, eseguire prova su tavolo |
| Fornitori e trasferimenti | elenco tecnico in `PROTEZIONE-DATI.md`, nessun fascicolo DPA | raccogliere DPA, inventario sub-responsabili, sedi/trasferimenti e retention; aggiornare registro |
| Formazione e riservatezza | non risultano evidenze documentali | prevedere formazione di staff/coach su dati sanitari, segreti e procedure; dichiarazioni di riservatezza se applicabili |
| DPIA | solo questa bozza tecnica; nessuna DPIA approvata | valutare necessità e redigere/approvare la DPIA prima dell'uso commerciale/pilota (§9) |

---

## 6. Retention e cancellazione

### 6.1 Valori implementati nel codice (evidenza)

| Categoria / oggetto | Comportamento tecnico verificato | Evidenza |
|---|---|---|
| Archivio attivo `fuel_state` | resta finché il titolare/amministratore non elimina l'atleta o lo stato; nessuna scadenza automatica del profilo | `server.js`, `privacy.js`; `PRIVACY.md` |
| Dati sanitari e allegati | tetti per collezione (misure 3000, misure corporee 2000, ciclo 730, test 200, esami 200, visite 200, infortuni 100, allegati 200); eliminazione singola e con l'atleta; byte allegati nella coda di cancellazione | `routes/health.js`, `privacy.js`, `attachments.js`, `attachment-deletes.js` |
| Diario, attività, messaggi, piano | diario 1500 voci, idratazione 200, attività max 40.000, messaggi ultime 2000 righe per thread, annotazioni 200, storico piano 20 versioni | `server.js`, `diario.js`, `product.js`, `PRIVACY.md` |
| Registro `audit` | **max 5.000 voci e 365 giorni** (`AUDIT_CAP = 5000`, `AUDIT_RETENTION_MS = 365 giorni`), con priorità agli eventi critici | `access.js:446-447`, `access.js:492-510` |
| Errori client | fino a **40 firme** (`KEEP = 40`, `CAP = 50`), con prima/ultima data e conteggio; firma senza numeri/identificativi | `client-errors.js:8-9, 27-42` |
| Consensi | `athlete.consents` max 50 righe; `state.consents` max 2.000; righe con IP; nessuna scadenza automatica | `privacy.js:56-77` |
| Ricevute di cancellazione | `state.deletions` max 500 righe, con `athleteId`, nome, data, `by`, conteggi e nota; nessuna scadenza automatica | `privacy.js:154-166` |
| Pietre tombali | `state.tombstones` max 500 righe, con `athleteId`, data, `by`; nessuna scadenza automatica; applicate ai ripristini | `privacy.js:173-208`, `server.js` ripristino |
| Snapshot `fuel_state_history` | ogni ora di default (`snapshotIntervalMinutes` 60), **14 giorni** di default (`snapshotRetentionDays`, configurabile 1–90), tetto **200 copie**, si scende a 20 se pieno | `access.js:312-335`, `server.js:733-809` |
| Copia giornaliera Storage | bucket privato `fuel-backups`, una al giorno, **30 giorni** (`KEEP_DAYS = 30`), nomi `fuel-AAAA-MM-GG.json.gz` | `offsite.js:15-17, 146-169` |
| Backup indipendente | artefatto cifrato `fuel-backup`, workflow GitHub con artifact conservato **30 giorni**, avvio manuale; RPO 24 h/RTO 60 min (QA) o 2 h (produzione) sono **proposti** | `Docs/BACKUP-INDIPENDENTE.md`, `.github/workflows/backup.yml` |
| Sessioni | TTL default **30 giorni** (1–90), massimo 2.000 voci; logout/revoca le tolgono | `access.js:325`, `server.js:136` |
| Inviti e link | invito 72 ore e monouso; link Telegram 15 minuti; reset admin 30 minuti; share 1–30 giorni con 30 giorni di conservazione dopo la fine; ICS fino a revoca | `invites.js`, `progress-share.js`, `server.js`, `Docs/RUNBOOK.md` |
| Accessi MCP/OAuth e idempotenza | accessi 30/90/365 giorni; richieste 7 giorni; codici 5 minuti; idempotenza 24 ore, max 1000; ultime 20 chiamate | `assistant.js`, `idempotency.js`, `mcp-oauth.js`, `PROTEZIONE-DATI.md` |
| Push e browser | sottoscrizioni push max 500; copia offline max 100 voci/30 giorni; chiave in IndexedDB; logout pulisce copia e coda | `server.js:6813`, `offline.js`, `PRIVACY.md` |
| Log host | retention e accesso dipendono dal piano del fornitore (Render o altro host): **non verificati** | `Docs/ADMIN.md`, `Docs/MONITORAGGIO-ESTERNO.md` |

**Incoerenze documentali da correggere dopo approvazione**: `PRIVACY.md`
(lines 113-115) e `SECURITY.md` (lines 193-196) dicono «ultime 500 azioni» per
il registro, mentre il codice usa 5.000 voci/365 giorni (come già riportato in
`PROTEZIONE-DATI.md`). `PRIVACY.md` lines 119-122 dicono inoltre che non esiste
un flusso automatico di autoservizio: oggi esistono `/api/me/export`,
`/api/me/delete`, `/api/me/erasure` e `/api/me/health-consent`, anche se con i
limiti sotto. Queste sono correzioni documentali da fare con il titolare, non
affermazioni di conformità.

### 6.2 Cancellazione: i due percorsi e le differenze rilevate

| Aspetto | `POST /api/me/delete` (+ `privacy.removeAthlete`) | `POST /api/me/erasure` (`routes/connections.js`) |
|---|---|---|
| Interfaccia / ruolo | Profilo → «Elimina i miei dati» (`extras-governance.js`); atleta (password + `ELIMINA`) o amministratore | Connessioni/Profilo → «Cancella il mio account» (`extras-connections.js`); solo atleta (conferma `CANCELLA`, sessione) |
| Rimozione dati | `removeAthlete`: atleta, auth, inviti, accessi/richieste assistenti, codici OAuth, idempotenza, condivisioni progressi, notifiche, appartenenza gruppi, eventi calendario (toglie solo l'id), destinatari comunicazioni; `cleanupRemovedAthletes` aggiunge bozze condivisione, accessi/richieste/codici e idempotenza | rimozione manuale di atleta, auth, inviti, accessi/richieste assistenti, eventi calendario (elimina l'intero evento se contiene l'atleta), notifiche; **non** chiama `cleanupRemovedAthletes` |
| Allegati | coda `attachmentDeletes` + drain; byte rimossi dove possibile | coda `attachmentDeletes` + drain |
| Collegamenti esterni | nessuna chiamata di revoca OAuth esplicita | revoca OAuth solo se esiste `sealedAccess`; Garmin usa `sealedApiKey`/`sealedToken` e non viene revocato da questo ramo |
| Sessioni | revoca sessioni atleta | revoca sessioni atleta |
| Ricevuta / prova | ricevuta in `state.deletions` (max 500, senza dati sanitari ma con nome/id), restituita nella risposta; nessuna pietra tombale | nessuna ricevuta in `state.deletions`; pietra tombale in `state.tombstones`, rispettata dai ripristini |
| Residui possibili | `state.consents` (copia con subject/IP), `audit`, `pushSubscriptions` (non filtrate); copie di backup; nessuna pietra tombale su ripristino | `state.consents`, `audit`, `pushSubscriptions`, `progressShares`/`shareDrafts`/`mcpAuth*`/`idempotency`; `state.consents`; copie di backup; evento calendario condiviso eliminato per intero |
| Ripristino di una copia vecchia | può far ricomparire l'atleta perché manca la pietra tombale | la pietra tombale lo elimina di nuovo |

**Conseguenza tecnica**: due comandi visibili all'utente con nomi diversi
producono esiti diversi in caso di ripristino e lasciano residui diversi. La
scelta di un percorso unico (o l'allineamento dei due) è una decisione di
sviluppo successiva; qui si documenta il comportamento attuale.

**Limiti comuni**: i backup già creati (storico Supabase 14 giorni, copia
giornaliera 30 giorni, artefatto GitHub 30 giorni) e gli export già scaricati
non vengono riscritti dalla cancellazione; i dati già consegnati ai fornitori
(Garmin, Strava, WHOIS/Garmin, WHOOP, Open Health Sync, canali di notifica,
fornitore AI) restano presso di loro finché non si revocano o si esercitano i
diritti presso il fornitore; la cancellazione degli allegati può restare
`pendingDeletes` se il salvataggio non riesce. Questi limiti vanno dichiarati
nell'informativa e trattati nei DPA.

### 6.3 Tabella di conservazione proposta (da approvare; non è policy vigente)

| Categoria | Proposta da validare con il titolare/consulente | Note |
|---|---|---|
| Account, profilo, piano, diario, messaggi | durata del rapporto; per il pilota: fino al rapporto finale + 90 giorni indicati in PRIV-01, poi cancellazione o anonimizzazione aggregata | il codice non applica una scadenza automatica: serve una scadenza operativa o una decisione |
| Dati sanitari e allegati | minimo necessario; allegati finché l'atleta li mantiene o li elimina; cancellazione con l'atleta | verificare backup e copie presso fornitori |
| Consensi, audit, ricevute e pietre tombali | periodo necessario a prova e responsabilità, da definire con il consulente; oggi audit 365 giorni/5.000 voci, ricevute/tombstone senza scadenza | decidere un termine per `deletions`/`tombstones` e rimuovere `state.consents` alla cancellazione |
| Snapshot e copie giornaliere | 14 giorni (configurabile) e 30 giorni già implementati; confermare nell'informativa | cancellazione atleta non riscrive lo storico |
| Artefatto GitHub | 30 giorni già configurato; verificare che il workflow giri con continuità | avvio manuale e Render sospeso al 31/12/2026: stato reale da verificare |
| Export manuali admin e copie locali | solo finché necessari; distruzione documentata dopo l'uso | nessun registro export automatico |
| Token, accessi MCP, idempotenza, link | scadenze tecniche di §6.1; revoca alla cancellazione | verificare i residui dei due percorsi di cancellazione |
| Log host e console | definire con il fornitore dell'host una retention breve e un accesso minimo | oggi non misurata né verificata |
| Dati presso terzi | secondo DPA/termini del fornitore; richiesta di cancellazione a fine rapporto | DPA da raccogliere |

---

## 7. Gestione delle richieste degli interessati

### 7.1 Cosa esiste oggi nel codice

| Diritto / richiesta | Strumento attuale | Evidenza | Limiti e lacune |
|---|---|---|---|
| Accesso e copia | `/api/state` (atleta: proprio stato; staff: stato completo), `/api/me/export` (atleta/proprio o admin), `/api/health/export` (atleta o staff), export admin con riautenticazione | `server.js`, `routes/connections.js:1608-1629`, `routes/health.js:622-641`, `Docs/ADMIN.md` | `/api/me/export` restituisce solo l'oggetto atleta senza byte allegati né record globali collegati; la rotta in `server.js` e `privacy.athleteExport` sono oscurate dalla rotta di `routes/connections.js`; `health/export` è aperto a tutto lo staff; manca un registro delle richieste e un termine tracciato |
| Rettifica | modifica dall'app per profilo, piano, diario, salute e messaggi; lo staff può correggere i dati dell'atleta con le regole dei ruoli | rotte `PUT /api/state`, `/api/health/*`, `/api/food-log`, `/api/me/*` | non esiste una richiesta di rettifica tracciata né una verifica di identità diversa dal login |
| Cancellazione / oblio | `/api/me/delete` (password + `ELIMINA`) e `/api/me/erasure` (conferma `CANCELLA`); admin può eseguire `/api/me/delete` per un atleta | §6.2; `privacy.js`; `routes/connections.js:1631-1687` | due percorsi incoerenti; backup e fornitori non riscritti; residui `state.consents`/push/condivisioni; nessuna ricevuta su `erasure` |
| Limitazione | nessun interruttore per-atleta nel codice; la manutenzione è globale (`settings.maintenance`) e l'archivio può essere bloccato solo dall'admin | `access.js` impostazioni | manca un meccanismo di limitazione per singolo interessato; da gestire manualmente/decisione |
| Opposizione / revoca consenso | `/api/me/health-consent` GET/POST (concesso/revocato, versionato); preferenze canali e revoca integrazioni; scollegamento AI; cancellazione account | `server.js:5300, 5568-5598`; `routes/connections.js`; `test/health-consent-http.test.js` | la revoca del consenso salute ferma le nuove scritture ma la lettura dei dati esistenti resta possibile (dichiarato); non esiste un registro unico di tutte le revoche né un effetto automatico su tutti i trattamenti (AI, notifiche) |
| Portabilità | download JSON `fuel-coach-v1` (atleta) e JSON `/api/health/export`; export admin minimizzato; nessun formato strutturato alternativo | `routes/connections.js:1608-1629`, `routes/health.js:622-641` | non è un export completo di tutte le categorie né dei byte allegati; formato non standardizzato/dichiarato; la funzione `privacy.athleteExport` (`fuel-coach-export`) non è quella servita dalla rotta |
| Reclamo all'autorità | nessun riferimento nel testo tecnico `PRIVACY.md` | `PRIVACY.md` | va aggiunto nell'informativa approvata |

### 7.2 Procedura gestionale proposta (da approvare)

1. **Canale unico di ingresso**: indirizzo del titolare (da nominare; oggi può
   essere quello del coach/admin) e registrazione di ogni richiesta in un
   registro dedicato (data, identificativo, tipo di diritto, canale,
   verifiche, esito, data di chiusura). Il registro può essere tenuto anche in
   un foglio separato dall'archivio, senza dati sanitari se non necessari.
2. **Verifica dell'identità**: per l'atleta che usa l'app, sessione autenticata
   e, per la cancellazione, password/parola di conferma; per richieste da email
   o da terzi, verifica concordata con il titolare (non bastano dati sanitari
   nella mail; evitare di chiedere documenti non necessari).
3. **Termini e responsabilità**: art. 12 GDPR (un mese, prorogabile di due
   mesi con comunicazione motivata) — da confermare con il consulente; nominare
   chi risponde, chi autorizza le eccezioni e chi conserva la prova.
4. **Esecuzione tecnica**: accesso → usare `/api/state` + `/api/me/export` +
   `/api/health/export` e verificare le lacune dichiarate; rettifica → modificare
   dall'app e conservare traccia; cancellazione → oggi usare il percorso
   concordato (preferibilmente `/api/me/erasure` solo se si vuole la pietra
   tombale, ma prima risolvere i residui; l'admin può usare `/api/me/delete`),
   verificare allegati e copie, annotare i limiti su backup/fornitori;
   limitazione/opposizione → decidere caso per caso e documentare; consenso →
   `/api/me/health-consent` e revoche canali/integrazioni.
5. **Risposta all'interessato**: dati in formato leggibile, spiegazione delle
   categorie e dei destinatari, eventuale comunicazione dei limiti (backup,
   fornitori, tempi di propagazione); nessuna promessa di cancellazione
   immediata dalle copie di sicurezza se non è verificata.
6. **Chiusura e miglioramento**: registrare l'esito, le eccezioni e le azioni
   correttive; aggiornare il registro e, se necessario, la DPIA.
7. **Decisione preliminare richiesta**: unificare i percorsi di cancellazione e
   completare l'export è un intervento di codice successivo; qui si propone la
   scelta da fare prima del pilota.

---

## 8. Incident response e violazione dei dati personali (bozza di procedura)

Non risulta una procedura di incident response già approvata né una simulazione
eseguita. Questa è una bozza tecnica che il titolare deve approvare, adattare
al modello di ruoli scelto e provare su tavolo prima del pilota. Non è un
parere legale.

### 8.1 Presidi tecnici disponibili

- `/.well-known/security.txt` e pannello Sistema per il contatto di sicurezza
  (configurabile; finché manca, il file dice che non è configurato).
- Registro `audit` (5.000 voci/365 giorni) con azioni, utente, bersaglio, IP e
  esito; `clientErrors` con firme; log console dell'host; monitoraggio esterno
  con workflow `.github/workflows/monitor.yml` (avvio manuale).
- Strumenti amministrativi: manutenzione globale, elenco e revoca sessioni
  (`/api/admin/sessions/revoke`), disattivazione staff, cambio/recupero password
  admin, revoca passkey, elenco/ripristino snapshot, backup ed export con
  riautenticazione, rotazione `FC_SECRET_KEY` con `FC_SECRET_KEY_PREVIOUS`.
- Backup indipendente cifrato su GitHub e copia giornaliera su Storage; prova
  di ripristino e copia pre-ripristino.
- Limiti attuali: Render sospeso dal billing al 31/12/2026, scheduler di
  backup/monitoraggio manuale o da verificare, nessun SIEM esterno, contatto di
  sicurezza da configurare, ruoli incidenti da nominare.

### 8.2 Passi proposti

| Tempo / fase | Azioni | Responsabile proposto (da nominare) |
|---|---|---|
| Rilevazione (subito) | Raccolta della segnalazione dal recapito di sicurezza, monitoraggio, fornitore o staff; apertura di una scheda con data/ora, fonte, fatti osservati, sistemi/servizi coinvolti; **non** pubblicare dettagli su issue pubbliche | Chi riceve la segnalazione |
| Triage (entro poche ore) | Classificare: dati coinvolti (sanitari, contatti, credenziali, pagamenti non presenti), atleti/studi coinvolti, causa sospetta, accesso ancora attivo; nominare un referente tecnico e uno per la comunicazione | Referente privacy/tecnico del titolare/studio |
| Contenimento | Se necessario: attivare manutenzione; revocare sessioni e disattivare staff; ruotare `BACKUP_TOKEN`/`CRON_SECRET`/token integrazioni/chiavi AI; revocare link condivisi e feed ICS; se il segreto è compromesso, ruotare `FC_SECRET_KEY` con `previous` e verificare `crypto.sealed`/`failed`; salvare log e copia dello stato prima di ulteriori scritture; per gli allegati verificare link firmati (60 s) e accessi; se integrità compromessa, ripristinare da copia verificata con reautenticazione e rispettare le pietre tombali | Referente tecnico + admin dell'installazione |
| Valutazione del rischio | Descrivere categorie e numero approssimativo di interessati, natura dei dati, cifratura/ chiave coinvolta, conseguenze probabili (es. violazione della riservatezza di dati sanitari), misure adottate; decidere se c'è rischio per i diritti e le libertà (art. 33) e se il rischio è elevato (art. 34); sentire il consulente per le decisioni legali | Titolare + consulente |
| Notifica e comunicazione | Se dovuta, notifica al Garante entro 72 ore dall'esserne venuto a conoscenza, salvo giustificato ritardo documentato; comunicazione agli interessati senza ingiustificato ritardo se rischio elevato; contenuti chiari, senza minimizzare; conservare copia e ricevute | Titolare (o responsabile come da DPA) |
| Registro violazioni | Anche se non notificata, annotare la violazione nel registro interno con: ID, date/ora, rilevatore, descrizione, cause, categorie e n° interessati, dati, destinatari, misure, valutazione del rischio, decisione e data di notifica/comunicazione, chiusura, evidenze | Referente privacy |
| Ripristino e verifica | Verificare che l'accesso sia chiuso, che i dati ripristinati siano integri, che le sessioni/parole compromesse siano revocate, che i test di accesso passino; monitorare per un periodo | Referente tecnico |
| Post-incidente | Post-mortem entro un tempo concordato, cause radicali, misure correttive con responsabile e scadenza, aggiornamento di registro, DPIA, TOM, `RUNBOOK.md` e test; conservare le evidenze senza dati personali non necessari | Titolare + referente tecnico |

### 8.3 Da preparare prima del pilota

- Nominativi e sostituti del referente incidenti e del referente comunicazione,
  con recapiti fuori app; configurare il contatto di sicurezza in
  `SECURITY_CONTACT` o nel pannello Sistema.
- Modelli di comunicazione (Garante, interessati, studio/cliente) da far
  validare al consulente, con i campi obbligatori e senza dati non necessari.
- Registro violazioni (modello tabellare) e prova su tavolo di un caso
  simulato: credenziale admin esposta, chiave `FC_SECRET_KEY` persa, copia di
  backup rubata, link di condivisione inoltrato.
- Verifica dei contatti e dei tempi di risposta dei fornitori (host, Supabase,
  GitHub, posta, canali) e dei loro obblighi di notifica nel DPA.
- Richiesta di ripristino dei backup dopo un incidente: verificare la presenza
  di copie recenti e della chiave di cifratura, oggi a rischio per la
  sospensione di Render e per l'avvio manuale dei workflow.

---

## 9. Valutazione della necessità della DPIA (art. 35 GDPR) — bozza tecnica

**Non è una DPIA e non conclude che la DPIA sia stata fatta.** È una griglia
tecnica preliminare da sottoporre al titolare e al consulente. La decisione
motivata sulla necessità spetta a loro.

| Criterio (art. 35 e orientamenti applicabili) | Presenza nel progetto | Evidenza / dubbio |
|---|---|---|
| Dati particolari (art. 9) | **Sì, ampia** | peso, sonno, FC/HRV, BIA, esami, visite, infortuni, ciclo, referti, foto; cifratura solo di alcuni campi |
| Dati su larga scala | **Da verificare**; potenzialmente sì per un servizio multi-studio | non ci sono volumi reali misurati; il codice prevede tetti per atleta e un archivio multi-atleta per installazione; il modello commerciale multi-tenant non è deciso |
| Monitoraggio sistematico | **Parziale / sì** | check-in e misure nel tempo, sincronizzazioni periodiche Garmin/WHOOP/Open Health Sync, notifiche, calendario, metriche di prontezza |
| Nuove tecnologie | **Sì** | assistente AI, analisi della seduta, stime da foto, wearable, PWA/Web Push, cifratura campo per campo |
| Decisioni automatizzate o profiling | **Parziale** | l'AI propone e la persona approva; calcoli automatici di fabbisogno, prontezza, adattamento e conflitti possono orientare decisioni; non risulta una decisione unicamente automatizzata con effetti giuridici |
| Persone vulnerabili | **Da verificare** | possibili atleti minorenni o con condizioni di salute; nessuna verifica dell'età né consenso genitoriale nel codice |
| Incrocio o combinazione di dati | **Sì** | salute + diario + attività + calendario + memoria coach + fornitori esterni + AI |
| Trasferimenti fuori SEE o a più fornitori | **Da verificare** | fornitori non censiti con DPA/sedi; GitHub pubblico per il codice; AI scelta dall'utente |
| DPIA o consultazione precedente | **Nessuna** | nessun documento DPIA approvato; PRIV-01 aperto |

**Conclusione tecnica preliminare**: per come è descritto il trattamento
(dati sanitari dell'art. 9, raccolta continuativa e combinazione di fonti,
tecnologie nuove come AI e wearable, potenziale ambito multi-atleta/multi-studio)
la necessità di una DPIA è **probabile**. La valutazione formale — anche
l'eventuale motivazione contraria per un pilota ristretto — spetta al titolare
con il consulente. Se la DPIA viene ritenuta necessaria, questa bozza e
`PROTEZIONE-DATI.md` forniscono la base descrittiva; mancano ancora: descrizione
dettagliata di finalità/necessità/proporzionalità per il contesto concreto,
consultazione del DPO se nominato, valutazione della consultazione preventiva
del Garante in caso di rischio residuo elevato, misure e rischi approvati,
parere e firma del titolare.

**Decisione richiesta**: (a) se la DPIA è necessaria per il pilota e per il
servizio commerciale; (b) chi la redige e chi la approva; (c) con quali dati di
volume e quali DPA/fornitori; (d) se va fatta prima del reclutamento o prima
della vendita.

---

## 10. Evidenze, limiti e decisioni richieste

### 10.1 Evidenze

- Matrice di dati, flussi, ruoli, cifratura, log, backup e AI:
  `Docs/PROTEZIONE-DATI.md` (matrice riferita alla versione 5.202.0, valida
  anche per i sorgenti esaminati); note tecniche `PRIVACY.md` e `SECURITY.md`.
- Cifratura e rotazione: `fieldcrypto.js`, `secrets.js`,
  `test/fieldcrypto.test.js`, `test/encryption-install.test.js`,
  `test/secrets.test.js`.
- Autorizzazioni e isolamento: `access.js`, `test/roles-matrix.test.js`,
  `test/isolation-proof.test.js`, `test/sec-04-07.test.js`,
  `test/health-consent-http.test.js`, `test/sec-review-fixes.test.js`.
- Cancellazione ed export: `privacy.js`, `server.js` (rotte `/api/me/delete`,
  `/api/health/export`), `routes/connections.js` (rotte `/api/me/export` e
  `/api/me/erasure`), `routes/health.js`, `test/cycle.test.js` (cancellazione),
  `test/security-http.test.js`, `test/body-measures.test.js`.
- Backup e ripristino: `server.js` (storico e copie), `offsite.js`,
  `backup-kit.js`, `scripts/independent-backup.js`,
  `Docs/BACKUP-INDIPENDENTE.md`, `test/independent-backup.test.js`.
- Log, privacy tecnica e misure: `access.js`, `client-errors.js`,
  `Docs/ADMIN.md`, `Docs/RUNBOOK.md`, `Docs/MONITORAGGIO-ESTERNO.md`,
  `test/audit*.test.js`, `test/client-errors.test.js`, `test/status.test.js`.
- Rapporto decisionale sulla visibilità: `Docs/RAPPORTO-VISIBILITA.md`.

### 10.2 Limiti di questa bozza

- Non è una DPIA, non è il registro art. 30 approvato e non è un parere legale;
  non dichiara conformità al GDPR né certifica alcun requisito.
- Verifica statica: nessun dato reale, nessun volume, nessun test su Supabase
  live, Render, GitHub o fornitori; RLS e bucket sono quelli di
  `supabase/schema.sql` e del codice; il progetto non è stato aperto dal vivo.
- DPA, sedi, trasferimenti extra-SEE, retention lato fornitore, DPO, età degli
  atleti e testi dell'informativa non sono verificati né approvati.
- Le stime di probabilità/impatto della §4 sono preliminari e non sostituiscono
  la metodologia del titolare/consulente.
- Restano incoerenze documentali (es. audit 500 vs 5.000; autoservizio diritti;
  export duplicato/oscura) e due percorsi di cancellazione: sono fatti da
  correggere in un giro successivo, non modificati qui.
- Il repository è pubblico mentre alcuni documenti lo dichiarano privato:
  vedi `Docs/RAPPORTO-VISIBILITA.md`; nessuna modifica a visibilità, licenza,
  copyright o accessi è stata fatta.
- Al 31/12/2026 Render è sospeso dal billing (`/healthz`, `/api/ping`, `/opsz`
  → 503) e i workflow di backup/monitoraggio sono ad avvio manuale o da
  verificare: freschezza dei backup e continuità non sono misurate qui.

### 10.3 Decisioni richieste (non prese da questo documento)

| ID | Decisione | Chi decide | Perché è necessaria |
|---|---|---|---|
| D-PR-01 | Modello di ruoli GDPR (titolare/responsabile/contitolare), DPO se dovuto, referenti sicurezza/privacy/incidenti | titolare + consulente | senza ruoli il registro, le risposte ai diritti e il breach restano senza titolare |
| D-PR-02 | Approvare registro dei trattamenti, basi giuridiche, informativa e testi dei consensi (salute, AI, canali, integrazioni) | titolare + consulente | `PRIVACY.md` è una nota tecnica, non l'informativa |
| D-PR-03 | Approvare la tabella di retention, inclusi backup, audit, ricevute/tombstone, consensi e log host | titolare + consulente | oggi i tetti tecnici non sono una policy e lascia fuori `state.consents`/backup |
| D-PR-04 | Scegliere un solo percorso di cancellazione e allineare i due esistenti (pietra tombale, ricevute, residui, consensi, push, condivisioni); completare l'export | titolare/team tecnico | R-08/R-09: due rotte danno esiti diversi e l'export non copre tutti i dati |
| D-PR-05 | Definire procedura DSR unica (canale, registro, verifica identità, termini, risposta) | titolare + consulente | oggi manca un registro delle richieste e un termine tracciato |
| D-PR-06 | Configurare contatto di sicurezza, approvare procedura breach e fare una simulazione | titolare/team tecnico | `security.txt` senza contatto non indica dove segnalare; nessun test di incidente |
| D-PR-07 | Valutare formalmente la DPIA e, se necessaria, farla redigere/approvare | titolare + consulente | §9: necessità probabile, ma decisione e documento non esistono |
| D-PR-08 | Censire fornitori/sub-responsabili, DPA, sedi/trasferimenti e retention; verificare configurazione Supabase/Render/GitHub e backup reali | titolare + team tecnico | R-05/R-10; nessun DPA raccolto in questo repository e Render sospeso |
| D-PR-09 | Minimizzare i contenuti di salute nelle notifiche esterne e definire informativa/consenso per i fornitori AI | titolare + team tecnico + consulente | R-06/R-07; oggi il riepilogo check-in può includere peso/sonno/FC in una notifica |
| D-PR-10 | Decidere se si trattano minori e con quale consenso genitoriale | titolare + consulente | R-15; nessun controllo età nel codice |
| D-PR-11 | Allineare i documenti alle evidenze (audit 500 vs 5.000, diritti, export, stato backup) | titolare/team tecnico | evitare che PRIVACY/SECURITY contraddicano codice e registro |

**Nessuna di queste decisioni è stata presa da questo documento.** Il
documento è pronto come input per la revisione del titolare e del consulente;
le modifiche di codice eventualmente conseguenti (percorso unico di
cancellazione, export completo, fail-closed, minimizzazione notifiche) vanno
pianificate a parte.
