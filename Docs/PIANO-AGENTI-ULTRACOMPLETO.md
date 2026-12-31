# Fuel Coach — piano ultracompleto per agenti futuri

> **Riconciliazione 5.204.0 (31/12/2026):** la roadmap operativa unica è
> [`ROADMAP.md`](../ROADMAP.md); il registro delle attività, delle evidenze e del
> lavoro manuale è [`BACKLOG-COMPLETAMENTO.md`](BACKLOG-COMPLETAMENTO.md); la
> classificazione di ogni voce, la mappa degli ID e i doppioni sono in
> [`RICONCILIAZIONE-ROADMAP.md`](RICONCILIAZIONE-ROADMAP.md). Questo documento
> resta il contratto storico degli epic; `GOV-02` è `FATTO`.

Per lo stato corrente e gli ambienti seguire l'[Agent Handoff](AGENT-HANDOFF.md)
e la [guida operativa](SVILUPPO-E-ALLINEAMENTO.md#ambienti-e-quando-usarli).
Dal 16 dicembre 2026 il flusso ordinario usa locale e CI. Le righe di piano
che prevedono staging descrivono l'intento della prova. Pianificare e
registrare l'ambiente adeguato alla modifica in corso.

> **Scopo.** Questo documento è il contratto operativo per completare Fuel Coach e renderlo concorrente diretto di The Athlete's FoodCoach con servizi migliori e più funzioni utili. Non è una lista di idee: ogni attività ha priorità, dipendenze, punti di ingresso probabili, prove di accettazione e condizioni di stop.
>
> **Base di partenza verificata:** 15 dicembre 2026, `main` 5.69.1, commit `a61efa3af2f6f78028bd17ea2ec15df25e0156b7`, produzione `https://fuel-coach.onrender.com` pronta, schema archivio v18 su Supabase, Resend configurata secondo `/api/login-info`, repository GitHub pubblico, PR #22 in bozza con piano/backlog/collaudo temi.
>
> **Periodo operativo consigliato:** 16 dicembre 2026–15 marzo 2027. Le date sono una sequenza di lavoro, non una promessa commerciale. Se una prova fallisce, si corregge la causa prima di avanzare.

## 0. Istruzioni vincolanti per l'agente che riprende

1. Leggere, in ordine: `AGENTS.md`, questo file, `Docs/AGENT-HANDOFF.md`, `Docs/PIANO-COMPLETAMENTO.md`, `Docs/BACKLOG-COMPLETAMENTO.md`, `audit/STATE.md`, `ROADMAP.md`. Se un documento contraddice codice o produzione, registrare la contraddizione e usare codice/produzione come evidenza primaria.
2. Distinguere sempre: commit del ramo, commit di `main`, versione live, ambiente staging, produzione. Non dedurre uno dall'altro.
3. Lavorare su ramo dedicato. Il merge su `main` avvia deploy Render: non mergeare senza autorizzazione del proprietario e prove sullo SHA candidato.
4. Non mettere in Git: segreti, token, password, dati personali/sanitari reali, log con PII, export produzione, credenziali locali, fixture con persone reali.
5. Non eseguire operazioni distruttive su produzione, Supabase, Render, GitHub o provider senza autorizzazione esplicita e piano di rollback.
6. Ogni tranche deve pubblicare insieme: codice, test, aggiornamento handoff/stato, eventuali documenti utente/operativi. Una funzione senza prova e senza handoff non è chiusa.
7. Per permessi verificare almeno: ruolo che può scrivere, ruolo che può solo leggere, ruolo che deve essere escluso, atleta proprietario, atleta altrui, staff di altro coach quando rilevante.
8. Per UI verificare almeno: 1440 px, 390 px, 320 px, tastiera, focus visibile e ritorno focus, stati vuoti, errori, caricamento, offline/503 quando rilevante, temi interessati.
9. Non dichiarare integrazione, notifica, backup, AI o superiorità competitiva finché non esiste prova con account/servizio reale o ambiente QA equivalente dichiarato.
10. Se una dipendenza esterna blocca il lavoro, completare tutto il resto possibile, registrare blocco, evidenza, responsabile e prossima azione; non fingere chiusura.
11. Preferire correzioni piccole e reversibili. Evitare riscritture ampie mentre il percorso quotidiano e il pilota non sono validati.
12. Aggiornare la tabella di stato in §18 a ogni tranche: attività, stato, ramo, SHA, PR, prove, blocco, prossima azione.

### Definizione di “fatto”

Un'attività è **fatta** solo se:

- comportamento implementato o decisione registrata;
- test automatici pertinenti aggiunti/aggiornati e risultati riportati con comando e SHA;
- verifica manuale/browser quando UI, provider, notifiche, backup o permessi sono coinvolti;
- documenti e testi UI allineati;
- handoff aggiornato con cosa resta da verificare;
- nessun segreto o dato reale introdotto;
- rollback o mitigazione descritti se tocca dati, auth, migrazioni, deploy o provider.

Stati ammessi: `TODO`, `IN CORSO`, `BLOCCATO`, `IN REVISIONE`, `FATTO`, `RIMANDATO CON DECISIONE`. Non usare “quasi fatto”.

## 1. Visione, wedge e promessa

### 1.1 Problema

Coach, nutrizionista e atleta endurance lavorano spesso con strumenti separati: calendario allenamenti, fogli dieta, chat, diario, file gara, esami e messaggi. Quando carico, pasto o gara cambiano, nessuno sa con certezza quale piano sia operativo, chi lo abbia approvato e cosa debba fare oggi l'atleta.

### 1.2 Segmento iniziale

Coppie coach+nutrizionista, nutricoach e piccoli studi endurance italiani con circa 10–40 atleti attivi, soprattutto ciclismo, corsa e triathlon. L'atleta entra principalmente su invito del professionista.

Non partire dall'atleta consumer autonomo: acquisizione costosa, app native e brand FoodCoach/Hexis/Fuelin sono già forti.

### 1.3 Promessa

> Dal cambio di carico al piatto di oggi, con una sola versione operativa del piano e responsabilità professionali chiare.

### 1.4 Differenziazione da difendere

- responsabilità separate e visibili di coach e nutrizionista;
- approvazione umana, provenienza e cronologia delle modifiche;
- contesto operativo quando cambia carico, pasto o gara;
- alimenti, ricette, porzioni e abitudini italiane;
- diario rapido e piano gara eseguibile;
- salute/clinica/test/radar collegati al lavoro professionale;
- AI governata: propone, non decide da sola;
- onboarding, migrazione e supporto in italiano.

### 1.5 Cosa non promettere finché non provato

- superiorità clinica o prestativa;
- alert nutrizionali su Garmin/Wahoo/dispositivi;
- integrazione TrainingPeaks/Garmin commerciale prima di approvazione;
- automazione AI autonoma su salute/dieta;
- team professionistico/chef/buffet;
- database più grande dei competitor globali;
- backup/notifiche/sync affidabili senza prove reali.

## 2. Stato attuale da non dimenticare

### 2.1 Prodotto già presente nel codice

- Cinque ruoli: amministratore, coach, nutrizionista, nutricoach, atleta.
- Separazione compiti training/nutrizione attiva di default; dieta automatica segue carico, dieta fissata resta scelta nutrizionista.
- Temi Scrivania, Agenda, Performance, Confronto, Endurance, Console, più Classico legacy.
- Staff: Atleti, Calendario, Comunicazioni, Gruppi, Inbox, Schemi, Alimenti, Ricette, Evidenze, Analytics, Integrazioni, Amministrazione.
- Atleta: Oggi, Piano, Gara, Diario, Allenamenti, Salute, Ricette, Messaggi, Profilo.
- Diario sei pasti, porzioni a occhio, piatti salvati, preferiti/recenti, import CSV, idratazione, coda offline cifrata limitata.
- Calendario, ricorrenze, conflitti, libreria sedute, blocchi, ZWO, ICS, Intervals.icu.
- Gara versionata, checklist, stampa, copia offline, GPX, prodotti provati.
- Salute: check-in, BIA, test/lattato, zone, esami, visite, infortuni, allegati, radar, timeline.
- Ricette catalogo/assegnate/personali, scalatura, generatore, TheMealDB.
- Messaggi thread, gruppi, comunicazioni programmate, email/Telegram/WhatsApp/Slack parziali.
- AI personale per ruolo con approvazione umana; conti giornalieri deterministici.
- Admin: utenti, staff, sessioni, registro, backup, integrità, manutenzione, anteprima ruoli.

### 2.2 Architettura e ambienti

- Node senza framework/dipendenze runtime; PWA vanilla; Docker Node 22; porta `PORT` default 8080.
- Frontend: `app.js` circa 5.983 righe, `index.html` 1.747, `extras.js` 1.724, molti `extras*.js`; rendering stringhe/`innerHTML`, globali e ordine script come contratto implicito.
- Backend: `server.js` circa 8.086 righe più `routes/`; stato globale mutabile in memoria.
- Dati: unico JSON schema v18 su Supabase `fuel_state`, storico `fuel_state_history`, allegati bucket privato, backup giornaliero stesso progetto. Nessun tenantId.
- Produzione dichiarata: GitHub → Render Free Docker → Supabase Free eu-west-2 → Resend. Preview FreeMilk manuale, non staging completo. Locale offline separato.
- Deploy: merge main → build Render → stage prova con check, segreti, audit, matrice, restore drill, suite Node/copertura. Playwright fuori build produzione. GitHub Actions tutti manuali.
- Test dichiarati 5.66.2: 847/847 Node, 50 browser, copertura righe 85,48%; soglia formale 30%. PR #22: 983 verifiche navigazione, WebKit intermittente dialogo Decisione settimanale.

### 2.3 Gap critici noti

- Niente proposta pasti rimanenti dopo diario/cambio carico.
- Web Push assente; notifiche app chiusa da provare.
- Barcode presente ma poco scopribile/legacy nel diario moderno.
- Integrazioni parziali: TrainingPeaks/Wahoo/JOIN assenti; Polar/COROS/Garmin incompleti; USDA irraggiungibile; FatSecret non cablato.
- Sicurezza/autorizzazioni: vedi Epic 1.
- Niente staging vero, backup esterno automatico, CI pre-merge, pagamenti, multi-tenant, pilota reale completato.
- Documentazione stratificata e contraddizioni: repository pubblico vs privato, Telegram guidato presente, `FC_SECRET_KEY` derivabile, password recovery doppia modalità, Render sonno, guida hosting porta errata, privacy autoservizio presente, password atleta non leggibile.

### 2.4 Competitor diretto

The Athlete's FoodCoach, `theathletesfoodcoach.com`:

- Premium atleta €15/mese o €70/anno; Coach Led beta settembre 2026 €50/mese coach+10 atleti, listino barrato €150; enterprise da 15.000/anno.
- Piano adattivo con ricalcolo pasti rimanenti, app native, 1.500+ ricette e 3M+ alimenti dichiarati, Focus/sfide/medaglie, 400+ task coach, AI 50+ lingue dichiarata.
- Integrazioni dichiarate Strava, Garmin, Wahoo, TrainingPeaks, JOIN, Intervals.icu.
- Brand Visma Lease a Bike, PSV, Red Bull APC.
- Debolezze pubbliche: rating modesti, lamentele database/barcode/sync/supporto, UI iOS inglese, algoritmo/cockpit/free tier opachi, privacy GenAI/training da chiarire, cockpit coach definito MVP in vacancy.

Competitor adiacenti: Hexis Coach Hub, Fuelin AI/MCP/Teams, Saturday precision fueling, EatMyRide Garmin execution, JOIN training, Trainerize/Cronometer/MyFitnessPal generici, Precision Fuel & Hydration/Maurten planner gara.

## 3. Decisioni proprietario e default

Registrare ogni decisione in `Docs/DECISIONI.md` o sezione equivalente con data, decisore, alternative, conseguenze, attività sbloccate. Se il proprietario non decide entro la data, usare il default e segnalarlo nella PR.

| ID | Entro | Decisione | Default consigliato | Sblocca |
|---|---:|---|---|---|
| D-01 | 18/12/2026 | Chi approva gara/decisione settimanale | Coach approva gara; nutrizionista propone/commenta; decisione settimanale coach con nota nutrizionale | SEC-06, RACE-01 |
| D-02 | 18/12/2026 | Repository pubblico/privato | Privato se segreto commerciale; altrimenti pubblico consapevole con documenti allineati | OPS-08, DOC-01 |
| D-03 | 20/12/2026 | Canale app chiusa principale | Telegram provato subito + Web Push prodotto; email recupero/report; WhatsApp solo template | NOT-01..05 |
| D-04 | 20/12/2026 | Hosting pilota | Render/Supabase con staging separato, backup esterno, monitoraggio; piano pagato se limiti disturbano | OPS-01..06 |
| D-05 | 23/12/2026 | Segmento iniziale | Studi/coppie endurance italiane 10–40 atleti | PIL-01, COM-01 |
| D-06 | 10/01/2027 | Modello commerciale iniziale | Installazione dedicata/tenant manuale founding; prezzo studio/atleta attivo | COM-02..05 |
| D-07 | 17/01/2027 | AI inclusa o chiave personale | Account organizzazione con quote founding, approvazione umana | AI-03 |
| D-08 | 24/01/2027 | Integrazioni commerciali | Strava/Intervals/Garmin provati; TP/Wahoo/JOIN solo accesso reale | INT-01..09 |
| D-09 | 31/01/2027 | Servizi umani diretti | Onboarding/migrazione/supporto sì; consigli nutrizionali individuali solo professionisti qualificati | COM-06 |
| D-10 | 15/03/2027 | Architettura successiva | Decidere da evidenze: multi-tenant, native, partnership o correzione wedge | SCALE-01 |

## 4. Sequenza 90 giorni

| Fase | Date | Obiettivo | Uscita |
|---|---|---|---|
| 1 | 16–22/12/2026 | Fermare rischi sicurezza/permessi | Matrice permessi e test P0 |
| 2 | 23/12/2026–05/01/2027 | Staging, backup, monitoraggio, specifica daily loop | Restore misurato, avviso ricevuto, specifica approvata |
| 3 | 06–26/01/2027 | Pasti rimanenti, diario, notifiche, integrazioni oneste, prep pilota | Percorso quotidiano in staging/produzione controllata |
| 4 | 27/01–23/02/2027 | Pilota 4 settimane | Rapporto metriche/interviste, continue/correct/stop |
| 5 | 24/02–15/03/2027 | Offerta, vendita founding, decisione successiva | Packaging, pipeline, impegni o motivi mancata chiusura |

Natale/Capodanno: carico ridotto, niente lancio pilota. Ogni venerdì: demo/prova, metriche, blocchi, una priorità settimana successiva.

### 4.1 Esecuzione parallela dentro i 90 giorni

Decisione proprietario del 15/12/2026: mantenere l'orizzonte di 90 giorni, ma parallelizzare le tranche per usare il tempo come margine di qualità, non come attesa sequenziale. Le date finali non cambiano; cambia l'ordine di avvio.

Quattro binari possono lavorare in parallelo, con un coordinatore che integra e protegge `main`:

| Binario | Responsabilità | Attività iniziali | Non deve toccare senza coordinamento |
|---|---|---|---|
| A — Sicurezza/Ops | Auth, permessi, backup, staging, monitoraggio, CI | SEC-01..12, OPS-01..05, OPS-08 | Schema dati, deploy produzione, segreti/provider |
| B — Percorso quotidiano | Pasti rimanenti, diario/barcode, gara mobile, UX atleta/staff | DAY-01..06, FOOD-01..04, RACE-01..03, UX-01..03 | Permessi server, notifiche provider |
| C — Integrazioni/Notifiche | Servizi collegati, sync, Telegram/email/push, coda | INT-01..04, INT-09..11, NOT-01..03, NOT-05 | Modello dati atleta, consensi, chiavi |
| D — Pilota/Commerciale | Reclutamento, benchmark, privacy/legale, packaging, vendita | PIL-01..03, BENCH-01, PRIV-01..04, COM-01..03 | Claim pubblici, contratti, dati reali |

Regole di parallelizzazione:

1. **WIP limit:** massimo una tranche attiva per binario e massimo quattro PR aperte di lavoro, oltre PR #22 documentale. Se una PR aspetta revisione da più di due giorni lavorativi, il binario aiuta a chiuderla prima di aprirne un'altra.
2. **Branch per binario/tranche:** nomi espliciti, per esempio `agent/sec-permessi`, `agent/day-pasti-rimanenti`, `agent/int-strava-intervals`, `agent/pilot-prep`. Nessun binario scrive direttamente su `main`.
3. **Contratti prima del codice condiviso:** permessi, API proposta pasti, stato sync, eventi notifiche e schema dati vanno concordati in issue/PR documentale prima che due binari li implementino in modi diversi.
4. **Integrazione frequente:** ogni binario aggiorna il ramo con `main` almeno due volte a settimana; conflitti su `server.js`, `app.js`, `access.js`, `Docs/AGENT-HANDOFF.md` vanno risolti dal coordinatore, non con merge cieco.
5. **Prove indipendenti:** ogni binario porta test e prove proprie; il coordinatore esegue smoke integrato su staging prima di proporre merge su `main`.
6. **Decisioni entro 24 ore:** D-01..D-05 sono il percorso critico iniziale. Se manca decisione, applicare default e registrarlo.
7. **Pilota non aspetta P1:** reclutamento, baseline, benchmark e documenti legali partono mentre A/B/C costruiscono; il pilota con dati reali parte solo dopo gate sicurezza/privacy/backup.
8. **Vendita non aspetta perfezione:** packaging, prezzo e conversazioni founding partono durante il pilota; claim e contratti usano solo prove disponibili.
9. **Margine protetto:** il tempo guadagnato dal parallelismo va a prove reali, correzioni pilota, documentazione e supporto, non ad aggiungere P2 non richiesti.

Sequenza parallela consigliata:

| Periodo | Binario A | Binario B | Binario C | Binario D | Integrazione |
|---|---|---|---|---|---|
| 16–22/12/2026 | SEC-01..12 | DAY-01 specifica, FOOD-01 disegno | INT-01 matrice, NOT-01 prova Telegram | D-01..05, PIL-01 lista contatti | Gate permessi/decisioni |
| 23/12/2026–05/01/2027 | OPS-01..05, OPS-08 | DAY-02 motore, FOOD-02 diario | INT-02/03, NOT-03 email | PIL-02 baseline, PRIV-01, BENCH-01 | Staging + restore + smoke |
| 06–26/01/2027 | SEC-13..21, OPS-06/09/10 | DAY-03..06, RACE-01..03, UX-01..03 | INT-04/09..11, NOT-02/05 | PIL-03, COM-01..03, DOC-03 | Percorso quotidiano end-to-end |
| 27/01–23/02/2027 | Supporto pilota, incidenti, backup | Correzioni attriti pilota | Sync/notifiche reali | PIL-04..06, COM-08 pipeline | Rapporto pilota settimanale |
| 24/02–15/03/2027 | Hardening da evidenze | P1 richiesti da clienti | Integrazioni richieste | COM-04..09, BENCH-02 | Decisione scala/architettura |

Gate non parallelizzabili:

- merge su `main` e deploy produzione;
- migrazioni schema e restore;
- cambi permessi/auth;
- attivazione provider con credenziali reali;
- avvio pilota con dati reali;
- claim pubblici e contratti.

Questi gate richiedono coordinatore, prove sullo SHA candidato e autorizzazione proprietario quando previsto da `AGENTS.md`.


## 5. Epic 0 — Governance, verità e coordinamento agenti

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| GOV-01 | P0 | — | Creare registro decisioni e stato attività; collegarlo da AGENTS/HANDOFF | `AGENTS.md`, `Docs/AGENT-HANDOFF.md`, questo file | Agente nuovo trova piano, stato, prossima attività senza chat |
| GOV-02 | P0 | GOV-01 | Riconciliare PR #22, backlog 42 attività, ROADMAP 12 voci aperte e questo piano senza duplicare ID | PR #22, `ROADMAP.md`, `Docs/BACKLOG-COMPLETAMENTO.md` | Mappa ID vecchio→nuovo o nota esplicita di sostituzione |
| GOV-03 | P0 | D-01..D-05 | Registrare decisioni iniziali e default applicati | `Docs/DECISIONI.md` | Decisioni datate con conseguenze |
| GOV-04 | P1 | GOV-01 | Template PR: obiettivo, ID, rischio, prove, screenshot, rollback, handoff | `.github/pull_request_template.md` se approvato | PR successive usano template |
| GOV-05 | P1 | GOV-01 | Cruscotto settimanale metriche/blocchi | `Docs/CRUSCOTTO.md` o issue settimanale | Aggiornato ogni venerdì durante piano |

## 6. Epic 1 — Sicurezza, autorizzazioni, privacy tecnica

**Regola:** nessuna vendita/pilota con dati reali finché SEC-01..SEC-12 non sono chiuse o mitigate con decisione scritta.

| ID | Pri | Dipende | Attività | Punti di ingresso probabili | Prova di accettazione |
|---|---|---|---|---|---|
| SEC-01 | P0 | — | Passkey: ruolo corrente da staff, revoca su demozione/rimozione/cambio password secondo policy | `routes/passkeys.js`, `server.js`, `access.js` | Test demozione/rimozione: vecchia passkey non emette vecchio ruolo |
| SEC-02 | P0 | — | Inviti: solo ruoli autorizzati, proprietà atleta, niente reset password altrui via invito | `server.js` inviti, `extras-invites.js` | Staff non proprietario 403; proprietario/admin ok; token monouso/scadenza |
| SEC-03 | P0 | — | Gate MFA obbligatoria e manutenzione prima di ogni scrittura protetta | `server.js` dispatcher | Matrice rotte scrittura con MFA mancante/manutenzione: tutte bloccate salvo eccezioni documentate |
| SEC-04 | P0 | D-01 | Preset nutrizionali globali: atleta mai scrittore; ruoli nutrizionali secondo separazione | `server.js`, `nutrition.js`, `access.js` | Atleta 403 con separazione on/off; nutrizionista/nutricoach ok; coach secondo regola |
| SEC-05 | P0 | — | Salute atleta: atleta proprietario può scrivere propri check-in/dati con consenso anche con separazione attiva | `routes/health.js`, `server.js`, `extras-clinic.js` | Atleta proprio ok con consenso, senza consenso bloccato, altro atleta 403 |
| SEC-06 | P0 | D-01 | Approvazione gara e decisione settimanale coerenti server/UI/testi/audit | `routes/product.js`, `extras-product.js`, `access.js` | Solo ruolo deciso approva; altri staff 403 o proposta; UI non mostra azione vietata |
| SEC-07 | P0 | — | Canali personali coerenti: permessi, UI, contatto admin/coach separato o scelta esplicita | `access.js`, `server.js`, `app.js`, `extras-channels.js` | Nutrizionista/nutricoach comportamento uguale in permessi/UI/server; admin non modifica coach per sorpresa |
| SEC-08 | P0 | — | Connessioni per conto atleta: consenso, proprietà, audit, revoca; staff non dichiara consenso atleta senza base | `routes/connections.js`, `extras-connections.js` | Staff non autorizzato 403; consenso registrato con attore/data; revoca effettiva |
| SEC-09 | P0 | — | Email staff: destinatari validati, limiti, audit, niente relay arbitrario | `server.js`, `mailer.js`, `extras-channels.js` | Destinatario non valido/esterno non autorizzato bloccato o limitato; invio legittimo provato |
| SEC-10 | P0 | — | Backup/export admin sicuri: reautenticazione, minimizzazione, sigillatura, niente hash/sessioni/MFA/passkey non necessari | `server.js`, `offsite.js`, `fieldcrypto.js`, `secrets.js` | Export ispezionato: nessun segreto/hash/campo clinico in chiaro non necessario; restore ancora possibile |
| SEC-11 | P0 | — | Chiavi integrazioni cifrate, inclusa Intervals.icu; esclusione export; rotazione se esposte | `server.js`, `routes/connections.js`, `secrets.js` | Stato/export non contengono chiave in chiaro; sync ancora funzionante in QA |
| SEC-12 | P0 | — | Audit durevole e attribuibile: login fallito, persona, export/inviti/stato, persistenza evento, cap/retention | `access.js`, `server.js`, rotte | Eventi critici presenti dopo restart QA; attore corretto; fallimenti marcati falliti |
| SEC-13 | P1 | SEC-12 | Sessioni: idle expiration, revoca su cambio ruolo/password, cap sessioni, bearer policy | `server.js`, `access.js` | Sessione vecchia/demossa non resta valida oltre policy |
| SEC-14 | P1 | — | Rate limit login per account+IP, dummy hash, password policy coerente | `access.js`, `server.js` | Enumerazione/timing e brute force mitigati nei test |
| SEC-15 | P1 | — | CSRF/header proxy: fiducia forwarded solo da proxy noto, token o controllo equivalente | `server.js`, docs deploy | Richieste cross-site/forwarded falsi respinte in QA |
| SEC-16 | P1 | INT-02 | Webhook Strava/Telegram/WhatsApp: firma/segreto, dedup update, replay | `server.js`, `channels.js`, integrazioni | Replay/duplicato non crea doppioni; firma errata respinta |
| SEC-17 | P1 | — | Token ingest/ICS: scadenza, scope, revoca, idempotency-key | `ingest.js`, `ics.js`, `server.js` | Retry ingest non duplica diario/acqua; token revocato 401 |
| SEC-18 | P1 | — | Cifratura: fail-closed campi clinici, blocco salvataggio se apertura fallisce, rotazione chiavi/keyring | `secrets.js`, `fieldcrypto.js`, `server.js` | Chiave errata non cancella campi; rotazione QA riuscita |
| SEC-19 | P1 | — | Allegati: magic bytes, limiti, antivirus/sanitizzazione o mitigazione, path traversal, backup byte | `attachments.js`, `repair.js` | File falso/traversal respinti; restore allegati provato |
| SEC-20 | P1 | SEC-10 | Cancellazioni uniformi, tombstone, retention, restore non resurrecta | `routes/connections.js`, `server.js`, backup | Atleta cancellato non ricompare dopo restore QA; ricevuta/retention documentate |
| SEC-21 | P1 | — | `/api/login-info` minimizzata: niente host/errori/provider/variabili non necessari a pubblico | `server.js` | Risposta pubblica contiene solo ciò che login richiede |
| SEC-22 | P2 | SEC-12 | Audit append-only/esterno, firma o invio a log immutabile | architettura ops | Alterazione stato non riscrive storia senza rilevazione |

## 7. Epic 2 — Operatività, staging, backup, monitoraggio, CI

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| OPS-01 | P0 | D-04 | Staging QA isolato: DB separato, account sintetici, job controllati, banner ambiente | Render/Supabase/FreeMilk, `Docs/SVILUPPO-E-ALLINEAMENTO.md` | Login ruoli QA, scritture non toccano produzione, reset procedura documentata |
| OPS-02 | P0 | OPS-01 | Backup esterno automatico fuori Supabase, inclusi allegati o procedura coerente | `offsite.js`, workflow backup, storage esterno | Copia fuori progetto presente, checksum, retention, accesso limitato |
| OPS-03 | P0 | OPS-01, OPS-02 | Restore isolato copia vecchia su staging, tempo misurato, allegati/code/sessioni verificati | runbook, admin backup | RPO/RTO scritti, app QA funzionante, dati sintetici coerenti |
| OPS-04 | P0 | D-04 | Monitoraggio esterno health/ready/ops, avvisi fermo/backup/lavoro periodico | UptimeRobot o equivalente, `/opsz` | Avviso di prova ricevuto; soglie e destinatari documentati |
| OPS-05 | P0 | — | CI pre-merge o equivalente su SHA candidato: check, test mirati, segreti, browser smoke P0 | `.github/workflows/ci.yml`, Dockerfile | PR mostra prove prima merge; fallimento blocca o richiede eccezione scritta |
| OPS-06 | P1 | OPS-05 | Stabilizzare WebKit dialogo Decisione settimanale e focus/ridisegni | `extras-product.js`, test browser | Suite browser ripetuta senza intermittenza nota o causa documentata |
| OPS-07 | P1 | D-04 | Decidere piano hosting pagato/alternativa in base a sonno, ore, memoria, supporto | Render/Supabase docs, metriche | Decisione con costi/limiti e trigger migrazione |
| OPS-08 | P0 | D-02 | Repository pubblico/privato, licenza, provenance, documenti proprietà allineati | GitHub, `LICENSE`, `Docs/PROPRIETA.md`, workflow provenance | Stato GitHub e documenti coincidono; `PROVENANCE.txt` presente se promesso |
| OPS-09 | P1 | OPS-01 | Runbook incidenti: deploy fallito, DB, backup, provider, credenziali, rollback schema | `Docs/RUNBOOK.md`, `Docs/ADMIN.md` | Simulazione tabletop completata, contatti/tempi chiari |
| OPS-10 | P1 | — | Versionamento coerente package/server/sw/index/README e cache JS non stale | `package.json`, `server.js`, `sw.js`, `index.html` | Controllo automatico versioni; asset aggiornati dopo deploy QA |
| OPS-11 | P2 | OPS-03 | Backup immutabile/PITR/checksum firmato secondo rischio cliente | provider backup | Restore da copia immutabile provato |

## 8. Epic 3 — Percorso quotidiano adattivo

### 8.1 Specifica minima pasti rimanenti

Trigger: pasto registrato diverso dal piano, pasto saltato, cambio carico, seduta saltata/aggiunta, obiettivo giornaliero cambiato da professionista.

Input: piano operativo, schema/carico, pasti già registrati, pasti rimanenti, fabbisogno/macro, allergeni/preferenze, ricette/alimenti disponibili, regole professionista, orario/fuso Europe/Rome o fuso atleta se introdotto.

Output: proposta con prima/dopo per pasto rimanente, delta kcal/proteine/carboidrati/grassi, alternative equivalenti, motivo leggibile, limiti applicati, stato `proposta`, attore richiesto per conferma.

Regole:

- nessuna modifica silenziosa se il nutrizionista richiede approvazione;
- allergeni e alimenti senza dichiarazione mai presentati come sicuri;
- limiti min/max per pasto e giornata, niente compensazioni estreme automatiche;
- approva/modifica/rifiuta/rollback con versione e audit;
- se dati insufficienti, dire cosa manca invece di inventare;
- proposta scaduta se piano/carico/diario cambiano di nuovo.

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| DAY-01 | P0 | D-01 | Specifica regole pasti rimanenti e approvazioni | `nutrition.js`, `diary.js`, `coaching.js`, `product.js` | Casi: pasto maggiore/minore/saltato, cambio carico, allergene, dati mancanti |
| DAY-02 | P0 | DAY-01 | Motore deterministico proposta con limiti, alternative, spiegazione | nuovo modulo dominio o `nutrition.js`/`product.js` | Test unitari casi limite; nessuna proposta allergenica nota |
| DAY-03 | P0 | DAY-02, SEC-06 | API proposta/stati/versioni/rollback/audit | `routes/product.js`, `routes/coaching.js`, `server.js` | Concorrenza/versione stale respinta; rollback ripristina piano precedente |
| DAY-04 | P0 | DAY-03 | UI atleta Oggi/Diario/Piano: proposta, prima/dopo, approva/modifica/rifiuta | `extras.js`, `extras-product.js`, `extras-nutrition.js` | 1440/390/320, tastiera/focus, atleta capisce piano operativo |
| DAY-05 | P0 | DAY-03 | UI staff inbox/scheda: richiesta, presa in carico, chiusura, eccezioni | `app.js`, `extras-coaching.js`, `extras-governance.js` | Staff vede chi aspetta, da quando, perché; chiusura auditata |
| DAY-06 | P0 | DAY-04, NOT-01 | Notifica proposta/decisione senza duplicati, quiet hours | `comms.js`, `channels.js`, `extras-comms.js` | Consegna reale QA, dedup, preferenze rispettate |
| DAY-07 | P1 | DAY-02 | Contesto cambio carico completo: prima/dopo, data, motivo, piano operativo | calendario, nutrition revision | Cambio carico non lascia due versioni ambigue |
| DAY-08 | P1 | DAY-04 | Misurazione tempi: diario, proposta, decisione, piano operativo | analytics/eventi privacy-safe | Cruscotto pilota con mediana/percentili |
| DAY-09 | P2 | DAY-02 | Apprendimento preferenze/accettazione ricette con consenso e spiegabilità | diario/ricette | Nessuna personalizzazione opaca su salute |

## 9. Epic 4 — Diario, catalogo alimenti, ricette

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| FOOD-01 | P0 | — | Barcode primario nel diario moderno: scansione, manuale, non trovato, non verificato | `extras.js`, `app.js` legacy barcode, `/api/barcode` | Atleta aggiunge prodotto barcode in QA mobile; fallback manuale |
| FOOD-02 | P0 | FOOD-01 | Diario <30s: ripeti, preferiti/recenti, piatti, porzioni, undo/retry/dedup offline | `extras.js`, `extras-product.js`, `offline.js`, `diary.js` | Misura cronometrata mediana <30s pasto ripetuto/salvato |
| FOOD-03 | P0 | — | Catalogo fidato: provenienza, unità, crudo/cotto, porzione, allergeni, verificato | `app.js` alimenti, `data.js`, import OFF | Ogni alimento mostra fonte/stato; import non verificato dichiarato |
| FOOD-04 | P0 | INT-10 | USDA riparato o promessa rimossa; FatSecret cablato o rimosso | `server.js` food search, docs | Ricerca QA mostra fonti reali; UI/docs coincidono |
| FOOD-05 | P1 | FOOD-03 | Ricette italiane curate: quotidiane/regionali, scalabili, allergeni, budget, vegetariano/vegano | `recipes.js`, `extras-recipes.js` | Set iniziale approvato da professionista, accettazione pilota misurata |
| FOOD-06 | P1 | FOOD-05 | Lista spesa e sostituzioni atleta: “non ho questo alimento” | `nutrition.js`, `extras-nutrition.js` | Sostituzione equivalente aggiorna diario/piano secondo regola |
| FOOD-07 | P1 | FOOD-02 | Foto/voce diario solo con revisione alimento/quantità e privacy chiara | diario, AI/provider | Nessuna registrazione automatica non confermata |
| FOOD-08 | P1 | — | Unificare implementazione ricette e rimuovere legacy atleta/ricette o isolarlo | `app.js`, `extras.js`, `extras-recipes.js` | Una sola strada modifica ricette; barcode non legacy |
| FOOD-09 | P2 | FOOD-03 | Riconciliazione fonti senza duplicare/alterare dati validati | import alimenti | Duplicati proposti, non fusi automaticamente |

## 10. Epic 5 — Gara, calendario, allenamento

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| RACE-01 | P0 | SEC-06 | Piano gara bozza/approvato/modifica con ruoli corretti e audit | `extras-product.js`, `routes/product.js` | Solo approvatore deciso approva; modifica richiede nuova approvazione |
| RACE-02 | P0 | RACE-01 | Esecuzione mobile: prossima azione, countdown/fase, prodotti, grammi, fluidi, sodio, timing, checklist | `extras-product.js`, tema Endurance | QA telefono/offline, atleta trova prossima azione in pochi secondi |
| RACE-03 | P0 | RACE-02 | Copia offline approvata con versione/data e stato assunzione | copia HTML offline, `sw.js` | Offline reale, versione visibile, sync/riconciliazione dichiarata |
| RACE-04 | P1 | RACE-02 | Post-gara pianificato vs consumato, sintomi GI, tolleranza, piano B | fuel trials, salute, diario | Revisione completata in pilota/seduta lunga |
| RACE-05 | P1 | — | Fueling avanzato: sweat rate/sodio, meteo/caldo, gut training, caffeina, carb-loading | `sweat.js`, `physio.js`, gara | Input/margini mostrati, niente precisione illusoria |
| CAL-01 | P1 | DAY-07 | Calendario integrato senza densità eccessiva: carico, dieta, variazioni minuti/kcal | `extras-calendar.js`, `calendar.js` | QA 1440/390/320, conflitti e cambi chiari |
| CAL-02 | P1 | — | Blocchi periodizzazione applicabili con anteprima/conflitti/annullamento o scelta esplicita non applicare | calendario, template | Applicazione sicura o UI non promette applicazione |
| CAL-03 | P1 | INT-03 | Sedute pianificate verso Intervals/Garmin con stato/errori/duplicati | `workout.js`, calendario, connections | Seduta QA arriva una volta, errore recuperabile |


## 11. Epic 6 — Integrazioni e servizi collegati

### 11.1 Matrice verità obbligatoria

Per ogni servizio mantenere in UI/docs: stato `diretto`, `tramite bridge`, `file`, `beta`, `non attivo`; direzione dati; credenziali richieste; ultima sync; errore; duplicati; pulsante ripresa; limiti provider; data ultima prova reale.

Servizi da censire: Supabase, Render, Resend/SendGrid/Mailgun/Brevo, Telegram, WhatsApp, Slack, Open Food Facts, USDA, PubMed, TheMealDB, CREA, FatSecret, Edamam, Nutritionix, Strava, Intervals.icu, Garmin, Polar, COROS, TrainingPeaks, Wahoo, JOIN, Zwift, Apple Health, Health Connect, AI provider/OpenRouter, ICS, ingest, FIT/TCX/CSV/GPX/ZWO.

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| INT-01 | P0 | SEC-08, SEC-11 | Matrice servizi verità in UI/docs e stato sync per atleta/provider | `extras-connections.js`, `routes/connections.js`, docs | Nessun servizio parziale presentato come completo |
| INT-02 | P0 | SEC-16 | Strava coerente: OAuth, athleteId, subscription, webhook firmato/verificato, dedup, cancellazioni | `integrations.js`, `routes/connections.js`, `server.js` | Attività reale QA entra una volta; webhook duplicato ignorato |
| INT-03 | P0 | SEC-11 | Intervals.icu: chiave cifrata, validazione, polling/sync chiaro, sedute out, errori | connections, calendario | Sync reale QA, chiave non in chiaro/export, duplicati zero |
| INT-04 | P0 | D-08 | Garmin: chiarire chiave personale/app, attività/salute, pianificate via bridge, limiti | connections, docs | UI dice esattamente cosa serve e cosa arriva; prova account reale o beta dichiarata |
| INT-05 | P1 | D-08 | Polar completo o non attivo dichiarato | `integrations.js`, connections | Sync reale o rimozione promessa |
| INT-06 | P1 | D-08 | COROS partner-only: accesso, endpoint, scope, prova o non attivo | connections | Prova partner o stato non attivo |
| INT-07 | P1 | D-08 | TrainingPeaks: richiesta accesso commerciale o import file eccellente | import TCX/CSV, docs | Accesso approvato o import misurato con limiti chiari |
| INT-08 | P1 | D-08 | Wahoo/JOIN: API/partnership o bridge/file dichiarato | connections, docs | Nessuna promessa senza accesso; percorso alternativo funzionante |
| INT-09 | P1 | INT-02..04 | Sync affidabile: retry/backoff, rate limit, timezone, cancellazioni, merge review coach | sync generica | Test duplicati, 401/403/429, attività cancellata/modificata |
| INT-10 | P0 | FOOD-04 | Fonti alimenti/ricette/letteratura: OFF, USDA, PubMed, TheMealDB, CREA, FatSecret, Edamam, Nutritionix | food search, recipes, evidenze | Ogni fonte funziona o è etichettata correttamente |
| INT-11 | P1 | SEC-17 | Import/export file: FIT/TCX/CSV diario/attività, GPX, ZWO, ICS, Apple Health/Health Connect | parser/import | File campione reali/sintetici, errori leggibili, dedup/idempotenza |
| INT-12 | P2 | COM-01 | API/MCP governata per assistenti/partner: scope, revoca, audit, conferma scrittura | nuova API, AI governance | Scrittura esterna solo con permesso e approvazione richiesta |

## 12. Epic 7 — Notifiche e comunicazioni

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| NOT-01 | P0 | D-03, SEC-07 | Telegram end-to-end: bot, webhook segreto stabile, collegamento guidato, scollegamento, dedup | `channels.js`, `extras-channels.js`, `server.js` | Messaggio reale consegnato, `/start CODICE`, scollegamento effettivo |
| NOT-02 | P0 | D-03 | Web Push v1: VAPID, subscription, handler push/click, preferenze, revoca | `sw.js`, server, profilo atleta/staff | Notifica app chiusa QA su browser supportato; opt-in chiaro |
| NOT-03 | P0 | — | Email dominio verificato, consegna terzi, errori/bounce minimi, provider cambio chiave sicuro | `mailer.js`, email settings | Email reale a terzo consegnata; cambio provider non riusa chiave sbagliata |
| NOT-04 | P1 | D-03 | WhatsApp template, finestra 24h, status delivered/read/failed, dedup | `channels.js`, webhook | Promemoria business-initiated conforme o WhatsApp solo manuale dichiarato |
| NOT-05 | P0 | NOT-01..03 | Coda comunicazioni affidabile: lock/idempotenza, retry per canale, quiet hours coerenti, log ricevute | `comms.js`, `server.js` job | Crash/retry QA non duplica; canale fallito ritentato; preferenze rispettate |
| NOT-06 | P1 | NOT-05 | Centro comunicazioni unificato: thread, gruppi, programmate, coda, errori, canali | `extras-channels.js`, `extras-comms.js`, `app.js` gruppi | Staff trova invio fallito e causa in un luogo |
| NOT-07 | P1 | — | Slack completo o limitato dichiarato: UI, test collegamento, timeout | channels/comms | Stato UI e comportamento coincidono |
| NOT-08 | P2 | NOT-02 | Notifiche gara/seduta con fasce, escalation e piano B | gara, calendario, comms | Prova seduta lunga senza spam/duplicati |

## 13. Epic 8 — UX, temi, accessibilità, scopribilità

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| UX-01 | P0 | OPS-06 | Navigazione stabile: temi preset/aspetto, nomi/posizioni base coerenti per ruolo | `theme.js`, `app.js`, `extras.js` | Utente ritrova Diario/Piano/Messaggi/Temi dopo cambio tema |
| UX-02 | P0 | DAY-04 | Oggi atleta: una prossima azione, densità ridotta, piano operativo evidente | `extras.js`, `extras-product.js` | Test moderato: atleta dice cosa fare ora e perché |
| UX-03 | P0 | — | Onboarding per ruolo: consenso salute, connessioni, canali, primo piano/diario/check-in, installazione | invites, coaching, profilo | Primo pasto/check-in senza assistenza ≥4/5 pilota |
| UX-04 | P1 | UX-01 | Ricerca rapida/command palette azioni e funzioni nascoste | `app.js` quick search | Azioni chiave raggiungibili da ricerca con tastiera |
| UX-05 | P1 | FOOD-08 | Rimuovere duplicazioni legacy atleta/ricette/connessioni o isolarle con test | `app.js`, extras | Una strada per funzione; fallback non diverge |
| UX-06 | P1 | — | Profilo atleta riorganizzato: privacy, servizi, notifiche, sicurezza, aspetto | `extras.js`, connections, governance | Consenso/export/connessioni trovabili in test |
| UX-07 | P1 | — | Accessibilità: focus, screen reader alternative tabelle/radar/calendario, contrasto, motion | index/CSS/extras | Checklist a11y e browser reali 1440/390/320 |
| UX-08 | P1 | — | Achievement completati o rimossi; copy sensibile corretta | `app.js`, salute | Nessun achievement irraggiungibile; consenso senza errori |
| UX-09 | P2 | NOT-02 | PWA offline durevole: piano oggi, diario, check-in, gara senza sessione fragile | `sw.js`, `offline.js`, manifest | Offline/riapertura QA senza perdite/duplicati |
| UX-10 | P2 | FOOD-07 | Share target azionabile: bozza ricetta/nota/alimento da verificare | `share.js`, `extras-share.js` | Condivisione crea bozza confermabile, non registrazione automatica |

## 14. Epic 9 — Salute, clinica, AI, privacy documentale

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| HEALTH-01 | P0 | SEC-05 | Consenso salute operativo: concessione/revoca, effetti lettura/scrittura, onboarding | profilo, clinic, server | Revoca blocca nuove scritture secondo policy; staff non accetta per atleta |
| HEALTH-02 | P1 | — | Flag clinici non diagnostici: linguaggio, intervalli, escalation, limiti | `blood.js`, `extras-clinic.js`, radar | UI non diagnostica; casi critici rimandano a professionista |
| HEALTH-03 | P1 | SEC-19 | Allegati sanitari: tipi, dimensione, accesso, retention, export/restore | attachments, clinic | Solo ruoli autorizzati; restore allegati provato |
| HEALTH-04 | P1 | — | Collegare evidenze PubMed a schemi/protocolli/alimenti/note | evidenze, schemi, ricette | Evidenza salvata è ritrovabile dal contesto decisionale |
| AI-01 | P0 | — | Allergeni alimenti nuovi AI e matching sinonimi/tracce/non dichiarato | `ai.js`, `routes/ai.js`, `extras-ai.js` | Alimento nuovo allergenico segnalato prima approvazione |
| AI-02 | P0 | — | Privacy AI: dati inviati, provider, retention/training, consenso, brief libero | AI UI, PRIVACY | Utente vede cosa esce; provider non elencato non usato |
| AI-03 | P1 | D-07 | Account organizzazione/quote/budget/token/alert, modello allowlist, scollegamento provider | AI profiles/routes | Costo per studio misurato; tetto blocca senza rompere conti deterministici |
| AI-04 | P1 | DAY-03 | Proposte AI diff/modifica/undo/scadenza/approvatore ambito | AI proposals | Approvazione reversibile o snapshot recuperabile |
| AI-05 | P2 | INT-12 | MCP/API AI governata con permessi e conferma | API esterna | Assistente esterno non scrive senza scope/conferma |
| PRIV-01 | P0 | SEC-20 | DPIA, registro trattamenti, ruoli titolare/responsabile, DPA fornitori | PRIVACY, SECURITY, contratti | Documenti approvati proprietario/consulente prima clienti |
| PRIV-02 | P0 | PRIV-01 | Retention/cancellazione per categoria inclusi snapshot, Storage, log, fornitori | backup, deletions, audit | Cancellazione QA verificabile e limiti dichiarati |
| PRIV-03 | P1 | PRIV-01 | Procedura incidenti/data breach e contatti | runbook | Simulazione completata |
| PRIV-04 | P1 | AI-02, INT-01 | Informativa aggiornata: AI, canali, integrazioni, trasferimenti, diritti autoservizio | `PRIVACY.md`, UI consensi | Testi coincidono con comportamento reale |


## 15. Epic 10 — Pilota, benchmark, evidenza

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| PIL-01 | P0 | D-05, SEC-01..12 | Reclutare coach, nutrizionista/nutricoach, almeno 5 atleti; criteri inclusione/esclusione | `Docs/PILOT.md`, contatti proprietario | Partecipanti confermati, consensi, ruoli, canali |
| PIL-02 | P0 | PIL-01, OPS-01 | Baseline settimana 0: strumenti, minuti staff, diario, dolori, aspettative | interviste, cruscotto | Baseline scritta prima uso |
| PIL-03 | P0 | UX-03, DAY-04 | Sessioni usabilità 20–30 min e correzioni blocchi | account pilota/QA | Primo pasto/check-in ≥4/5 senza assistenza |
| PIL-04 | P0 | PIL-03, NOT-01 | Pilota 4 settimane con cadenza lunedì/mercoledì/venerdì | produzione controllata o installazione pilota | Dati settimanali completi, abbandoni registrati |
| PIL-05 | P0 | PIL-04, RACE-02 | Seduta lunga/gara con piano, esecuzione, revisione post | gara, diario, salute | Pianificato vs consumato, sintomi GI, lezioni |
| PIL-06 | P0 | PIL-04 | Rapporto pilota continue/correct/stop con limiti e citazioni consensuali | metriche/interviste | Decisione proprietario registrata |
| BENCH-01 | P1 | DAY-08 | Benchmark compiti Fuel vs FoodCoach/Hexis/Fuelin con stessi scenari | account competitor leciti, protocollo | Tempi/errori/limiti, nessuna claim oltre campione |
| BENCH-02 | P1 | PIL-06 | Caso studio pubblico solo con consenso e metodologia | marketing/docs | Numeri tracciabili a rapporto pilota |
| BENCH-03 | P2 | PIL-06 | Studio più ampio/crossover/coorti se serve claim outcome | protocollo scientifico | Approvazione etica/professionale quando necessaria |

Metriche pilota obbligatorie: atleti attivi ≥4/5 almeno 3 settimane su 4; diario mediano <30s; tempo cambio carico→piano operativo; minuti staff/atleta/settimana vs baseline; proposte accettate/modificate/rifiutate; sync/notifiche/duplicati; chiarezza piano ≥90%; gara pianificato vs consumato; soddisfazione e intenzione pagamento.

## 16. Epic 11 — Commerciale, legale, supporto, servizi

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| COM-01 | P0 | D-05, PIL-01 | Packaging founding: per chi, include/esclude, onboarding, supporto, limiti | `Docs/COMMERCIAL.md` | Offerta una pagina comprensibile a studio |
| COM-02 | P0 | D-06, PIL-06 | Prezzo testato: ipotesi €79/mese 15 atleti, €129/mese 30, o €6–9/atleta attivo minimo | interviste/proposte | Almeno 5 studi espongono obiezioni/prezzo accettabile |
| COM-03 | P0 | PRIV-01 | Contratto, DPA, termini, privacy, responsabilità professionale, export/cancellazione cliente | documenti legali | Pronti per firma founding con revisione competente |
| COM-04 | P1 | COM-01 | Pagamenti/fatture o processo manuale founding dichiarato | provider pagamenti/contabilità | Primo pagamento o impegno scritto tracciabile |
| COM-05 | P1 | D-06 | Installazioni dedicate vs multi-tenant: costi, isolamento, backup cliente, supporto | architettura/ops | Decisione con trigger revisione |
| COM-06 | P1 | D-09 | Servizi: onboarding concierge, migrazione, audit dati, formazione, race readiness, SLA | playbook servizi | Checklist e tempi per studio, margine stimato |
| COM-07 | P1 | BENCH-01 | Pagina comparativa onesta vs FoodCoach con prove e limiti | sito/docs vendita | Nessun claim non provato; differenze verificabili |
| COM-08 | P0 | PIL-06 | Vendita assistita: 20 contatti, 10 conversazioni, 5 demo, 3 proposte | pipeline proprietario | Pipeline tracciata, obiezioni classificate |
| COM-09 | P1 | COM-08 | Supporto: canale, orari, SLA, stato servizio, escalation gara | runbook/supporto | Ticket prova gestito entro SLA dichiarato |
| COM-10 | P2 | COM-05 | Marketplace professionisti/white-label/API partner | strategia | Solo dopo domanda pagante ripetuta |

## 17. Epic 12 — Scala, architettura, P2

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| SCALE-01 | P1 | D-10, COM-05 | Decisione architettura da evidenze clienti/carico | stato JSON, ops | ADR con costi, rischi, migrazione |
| SCALE-02 | P1 | SCALE-01 | Concorrenza dati: CAS/versionamento, validazione schema, conflitti campo, niente PUT intero pericoloso | `statepatch.js`, `migrations.js`, server | Test concorrenza senza perdita silenziosa |
| SCALE-03 | P1 | SCALE-01 | Multi-tenant vero se scelto: tenant isolation, backup selettivo, audit tenant, code lease | architettura dati | Test isolamento tenant A/B completo |
| SCALE-04 | P2 | UX-09, NOT-02 | App native o wrapper solo se PWA/distribuzione non bastano | mobile strategy | Decisione da metriche installazione/retention/push |
| SCALE-05 | P2 | PIL-06 | Team/chef/buffet, multisport, sensori/CGM, menù ristorante | ricerca utenti | Solo con cliente pilota dedicato |
| SCALE-06 | P2 | INT-12 | Partnership JOIN/TrainingPeaks/Garmin/Wahoo e distribuzione | business development | Accordo o accesso tecnico scritto |

## 18. Epic 13 — Documentazione, rilascio, handoff

| ID | Pri | Dipende | Attività | Punti di ingresso | Prova di accettazione |
|---|---|---|---|---|---|
| DOC-01 | P0 | D-02, INT-01 | Allineare README, SENZA-EMAIL, PRIVACY, GUIDA-COACH, ADMIN, SOLO-CLOUD, HOSTING, API, SECURITY | Docs/* | Nessuna promessa contraddetta da codice/produzione nota |
| DOC-02 | P0 | GOV-02 | Aggiornare AGENT-HANDOFF, audit STATE, ROADMAP a ogni tranche | handoff/audit/roadmap | Agente nuovo capisce stato senza chat |
| DOC-03 | P1 | UX-03 | Guida onboarding ruoli e troubleshooting integrazioni/notifiche | guida coach/atleta | Utente pilota completa setup con guida |
| DOC-04 | P1 | COM-01 | Materiali vendita/demo/FAQ sicurezza-privacy-integrazioni | commerciale | Demo 15 min ripetibile |
| REL-01 | P0 | OPS-05 | Procedura rilascio: ramo, SHA, CI manuale/pre-merge, deploy, smoke, rollback | sviluppo/allineamento | Rilascio QA/produzione tracciato end-to-end |
| REL-02 | P1 | OPS-10 | Changelog/worklog sintetici ma aggiornati, niente storia che nasconde stato corrente | CHANGELOG/WORKLOG | Versione corrente e cambi rilevanti trovabili |

## 19. Matrice prove minima per tipo di modifica

| Modifica | Prove minime |
|---|---|
| Permessi/ruoli | Unit/API per ruolo consentito, sola lettura, escluso, proprietario, altro atleta/coach; UI azioni nascoste/disabilitate |
| Dati/migrazioni | Fixture versione precedente, migrazione, rollback/compatibilità, backup/restore QA, campi sconosciuti conservati |
| Diario/piano | Casi pasto maggiore/minore/saltato, allergeni, cambio carico, versione stale, rollback, offline/retry |
| UI/temi | Browser 1440/390/320, tastiera/focus, temi interessati, ruoli interessati, screenshot PR, stati vuoti/errori |
| Integrazioni | Account QA/reale, sync, duplicati, 401/403/429, revoca, timezone, cancellazioni, stato UI |
| Notifiche | Consegna reale, preferenze, quiet hours, dedup, retry, scollegamento/revoca |
| Backup/restore | Copia fuori progetto, checksum, restore isolato, allegati, tempo RPO/RTO, code/sessioni |
| AI | Prompt/casi allergeni, dati inviati, approvazione, rifiuto, undo, budget, provider errore |
| Privacy | Consenso/revoca, export, cancellazione, retention, audit, testi informativa |
| Commerciale | Prezzo/offerta testati con prospect, contratto/DPA, supporto/SLA, obiezioni registrate |

Comandi e suite vanno scoperti da `package.json`, `Docs/SVILUPPO-E-ALLINEAMENTO.md`, workflow e handoff correnti. Riportare sempre comando, SHA, ambiente, esito. Non inventare esiti.

## 20. Ordine di esecuzione consigliato per tranche

1. **Tranche A — Sicurezza:** SEC-01..SEC-12, DOC-01 parziale, GOV-01..03.
2. **Tranche B — Operatività:** OPS-01..05, OPS-08, REL-01.
3. **Tranche C — Daily loop:** DAY-01..06, FOOD-01..04, NOT-01..03, NOT-05.
4. **Tranche D — Integrazioni oneste:** INT-01..04, INT-09..11, NOT-04/06/07.
5. **Tranche E — UX pilota:** UX-01..03, UX-06..08, RACE-01..03, HEALTH-01, AI-01/02, PRIV-01/02/04.
6. **Tranche F — Pilota:** PIL-01..06, BENCH-01.
7. **Tranche G — Commerciale:** COM-01..09, DOC-04, BENCH-02.
8. **Tranche H — Scala/P1:** DAY-07/08, FOOD-05..09, RACE-04/05, CAL-01..03, AI-03/04, SCALE-01/02.
9. **Tranche I — P2 solo con evidenza:** INT-12, NOT-08, UX-09/10, HEALTH-04, AI-05, COM-10, SCALE-03..06.

Non iniziare Tranche F con dati reali se A/B e privacy minima non sono chiuse. Non iniziare vendita ampia se pilota e supporto non sono pronti.

## 21. Registro stato attività

Aggiornare questa tabella o collegare registro equivalente. Non cancellare righe storiche: cambiare stato e aggiungere evidenza.

| ID | Stato | Ramo/PR | SHA | Prove | Blocco/prossima azione |
|---|---|---|---|---|---|
| GOV-01 | IN CORSO | PR #22 / piano agenti | da aggiornare | Questo documento | Collegare da AGENTS/HANDOFF e verificare su GitHub |
| GOV-02 | FATTO | riconciliazione 5.204.0 | 5.204.0 | `Docs/RICONCILIAZIONE-ROADMAP.md` (classificazione 90 passi e 42 attività, mappa ID, doppioni, registro aperto) e `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md`; `ROADMAP.md` unica roadmap operativa | Prossima riconciliazione solo con nuova evidenza esterna o chiusura di un passo |
| SEC-01..12 | IN REVISIONE | agent/sec-01-12 / PR #23 draft stacked | SHA finale in PR #23 | test/sec-01-03, sec-04-07, sec08-12, sec-review-fixes; equivalente CI locale e UI offline riportati in PR; D-01 confermata dal proprietario il 15/12/2026 | CI GitHub manuale sullo SHA, staging/provider/restore isolato prima di FATTO/merge |
| OPS-01..05 | TODO | — | — | — | Staging/backup/monitoraggio/CI |
| DAY-01..06 | TODO | — | — | — | Specifica pasti rimanenti |
| PIL-01..06 | TODO | — | — | — | Reclutamento dopo sicurezza |
| COM-01..09 | TODO | — | — | — | Dopo pilota o in parallelo leggero |

## 22. Template handoff fine tranche

```markdown
## Tranche <nome> · <data>

- Attività ID:
- Ramo:
- SHA candidato:
- PR:
- Versione live prima/dopo:
- Ambiente provato: locale/offline/staging/produzione controllata
- Modifiche:
- Prove eseguite: comando, esito, screenshot/account QA
- Dati/migrazioni/rollback:
- Provider/notifiche/backup provati:
- Documenti aggiornati:
- Rischi residui:
- Blocchi e responsabile:
- Prossima attività consigliata:
```

## 23. Criteri finali di completamento

Il progetto è “completato” per la fase competitiva iniziale quando:

- sicurezza P0 chiusa e matrice permessi provata;
- staging, backup esterno, restore e monitoraggio provati;
- percorso quotidiano pasti rimanenti/diario/notifiche misurato;
- integrazioni presentate onestamente e quelle chiave provate;
- pilota 4 settimane completato con rapporto e decisione;
- offerta commerciale, privacy/contratti/supporto pronti;
- primi studi founding impegnati o motivi mancata chiusura documentati;
- documenti/handoff permettono a un agente nuovo di continuare senza chat;
- claim pubblici coincidono con prove.

Oltre quel punto, completare P1/P2 solo in base a clienti, metriche e rischi reali, non per conteggio funzioni.
