# Roadmap — Fuel Coach

<!-- riepilogo: 80/102 chiusi · 78% -->

Questa è **l'unica roadmap operativa** del progetto. **Non è un elenco di desideri**: lo
stato di ogni passo si calcola dal repository. `roadmap.js` dice, per ogni
passo, quale prova lo chiude — un file che deve esistere, una riga che deve
comparire nel codice, una riga che non deve più comparire — e
`scripts/roadmap.js` rilegge le prove, riallinea le caselle e il riepilogo. Il
workflow **Roadmap** salva l'allineamento quando lo si avvia a mano (Actions →
Run workflow) o in locale (`node scripts/roadmap.js`); la CI
controlla che ogni passo abbia una regola e ogni regola abbia un passo.

Il registro delle attività, delle evidenze e del lavoro manuale o esterno è
[`Docs/BACKLOG-COMPLETAMENTO.md`](Docs/BACKLOG-COMPLETAMENTO.md); la
classificazione di ogni voce, la mappa degli ID e i doppioni sono in
[`Docs/RICONCILIAZIONE-ROADMAP.md`](Docs/RICONCILIAZIONE-ROADMAP.md). Il
piano del 15/12/2026 ([`Docs/PIANO-COMPLETAMENTO.md`](Docs/PIANO-COMPLETAMENTO.md))
è archiviato; [`CHANGELOG.md`](CHANGELOG.md) e la storia raccontano i rilasci,
non sono una seconda roadmap.

Chiudere un passo significa **scrivere il codice**, non barrare una casella.

- `[x]` — chiuso, con la prova nel repository.
- `[ ]` — aperto; sotto ogni passo aperto c'è la prova che manca.
- **manuale** — nessun file può dimostrarlo (un account, un documento firmato,
  un piano a pagamento): la spunta la mette la persona che lo fa.
- **P0** blocca un uso reale, **P1** serve al pilota, **P2** serve a vendere.

Per aggiungere un passo: una riga `- [ ] **Mx-yy** …` qui e una voce `RULES` in
`roadmap.js`. Se le due cose non tornano, la CI diventa rossa. Se implementi un
passo con un marcatore diverso da quello dichiarato nella regola, aggiorna la
regola insieme al codice: così la casella non si accende per caso.

---

## M0 — Fondamenta già verificate

<!-- stato: 7/7 chiusi -->

Senza queste, ogni passo dopo si appoggia sul vuoto. Sono già dimostrate nel
repository, non promesse.

- [x] **M0-01** Salvataggio per differenza: il coach manda solo le voci cambiate
  - *Prova*: `statepatch.js` esiste, `server.js` lo importa, test dedicato.
  - *Accetta quando*: due persone toccano atleti diversi e nessuna sovrascrive l'altra.
- [x] **M0-02** Ogni copia fuori sede viene riscaricata e ripristinata in isolamento
  - *Prova*: `scripts/verify-backup-restore.js` e la sua chiamata nel workflow Backup.
  - *Accetta quando*: una corsa di backup finisce con un ripristino riuscito, non solo con un file caricato.
- [x] **M0-03** Licenza proprietaria e copyright su ogni risposta
  - *Prova*: `LICENSE`, intestazione `X-Copyright` e rotta `/api/license` in `routes/public.js`.
- [x] **M0-04** Condizioni e privacy accettate al primo accesso, con versione e data
  - *Prova*: `TERMS_VERSION` nel server, `privacy.js`, registro `terms.accept`.
- [x] **M0-05** CI su tre versioni di Node e controllo dei segreti
  - *Prova*: matrice 20/22/24 e controllo segreti in `ci.yml`.
- [x] **M0-06** Regole visive scritte e verificate
  - *Prova*: `Docs/DESIGN.md`, `test/ui.test.js`.
- [x] **M0-07** Le sonde misurano lavoro, uptime e chiamate ricevute
  - *Prova*: `workMinutes`, `probesSnapshot` e `uptimeMinutes`.

## M1 — Affidabilità dell'esecuzione

<!-- stato: 2/4 chiusi -->

Quello che deve funzionare anche quando nessuno guarda: promemoria, copie,
sveglia. Oggi il lavoro periodico parte perché il health check di Render tiene
il processo sveglio, non perché qualcuno l'abbia garantito.

- [x] **M1-01** La sonda di prontezza fa ripartire il lavoro periodico (P0)
  - *Prova*: `server.js` contiene `wakeScheduledWork` in definizione, `/api/ping` e `/readyz`; test HTTP con timer disattivato.
  - *Accetta quando*: con il solo health check di Render, promemoria, scadenze e riepilogo girano lo stesso.
- [x] **M1-02** L'archivio non viene riscaricato se non è cambiato (P1)
  - *Prova*: `server.js` definisce e usa `sendStateJson`, `app.js` manda l'header `If-None-Match`, test HTTP dedicato.
  - *Accetta quando*: `/api/state` risponde 304 su una richiesta condizionale e il client non rielabora 256 kB ogni due minuti.
- [ ] **M1-03** Una sosta del servizio non passa inosservata (P0) — **manuale**
  - *Prova*: `monitor.js`, `scripts/monitor-external.js`, `.github/workflows/monitor.yml`, `Docs/MONITORAGGIO-ESTERNO.md` e `test/monitor.test.js` sono nel repository.
  - *Accetta quando*: un monitor esterno avvisa se `workMinutes` cresce o `uptimeMinutes` riparte senza un deploy, e un avviso reale viene ricevuto.
- [ ] **M1-04** Ripristino di una copia vecchia su un'installazione di prova (P0) — **manuale**
  - *Prova*: `backup-kit.js`, `scripts/independent-backup.js` e `test/independent-backup.test.js` provano il ripristino sintetico in QA.
  - *Accetta quando*: un secondo ambiente Supabase/Render viene ricreato da uno snapshot vecchio, con il tempo misurato. È il bloccante numero uno di `COMMERCIAL.md`.

## M2 — Dati e archivio

<!-- stato: 3/4 chiusi -->

Il modello attuale è un documento JSON unico. Funziona per il pilota; le
critiche qui sono quelle che compaiono quando cresce la storia o il numero di
persone che scrivono.

- [x] **M2-01** Nessuna vista orfana: il codice tolto non resta nel DOM
  - *Prova*: `index.html` non contiene più `view-spesa`, `app.js` non contiene più `function renderSpesa`.
- [x] **M2-02** Un conflitto si dice, non si sovrascrive in silenzio
  - *Prova*: `statepatch.js` e `app.js` gestiscono `conflicts`.
  - *Accetta quando*: se due persone toccano la stessa voce, vince la versione del server e l'utente lo legge.
- [x] **M2-03** Avviso quando l'archivio cresce oltre una soglia (P1)
  - *Prova*: `server.js` calcola `archiveSizeWarn` su `/api/admin/overview`, la Panoramica mostra badge verde/giallo/rosso, test HTTP dedicato.
  - *Accetta quando*: superata la soglia, la Panoramica mostra un avviso prima che il salvataggio diventi lento.
- [ ] **M2-04** Isolamento per cliente (P2) — **manuale**
  - *Accetta quando*: scelto il modello — installazione dedicata per cliente o archivio con identificativo di inquilino.

## M3 — Prodotto quotidiano

<!-- stato: 5/6 chiusi -->

Le cose che un atleta usa ogni giorno. Le prime tre sono chiuse e dimostrate;
le altre tre sono i buchi reali rispetto a un servizio che si vende.

- [x] **M3-01** Diario a sei pasti, con grammature modificabili
  - *Prova*: `diary.js` e test dedicato.
- [x] **M3-02** Diario unificato, ricercabile e copiabile
  - *Prova*: `timeline.js` e `extras-timeline.js`.
- [x] **M3-03** Radar dei profili con confronto fra serie
  - *Prova*: `radar.js` e `extras-radar.js`.
- [x] **M3-04** Il piano arriva nel calendario del telefono (P1)
  - *Prova*: `server.js` serve `text/calendar` e le rotte `/api/ics-token`, `ics.js` compone il feed, test del formato e HTTP con invito, evento e revoca.
  - *Accetta quando*: ogni atleta ha un feed ICS personale, con un token revocabile.
- [x] **M3-05** Il foglio della settimana è stampabile per l'atleta (P1)
  - *Prova*: `server.js` contiene `foglioSettimana` e la rotta `GET /api/athlete/week`, il Profilo dell'atleta ha «Stampa la settimana».
  - *Accetta quando*: l'atleta scarica la settimana corrente in un foglio leggibile, senza aprire l'app. Il foglio non contiene dati di salute.
- [ ] **M3-06** Le notifiche arrivano fuori dall'app (P0) — **manuale**
  - *Prova*: email facoltativa, Telegram, Web Push e WhatsApp hanno codice e test (`mailer.js`, `channels.js`, `push.js`, `test/push-http.test.js`, `test/email-optional.test.js`, `test/telegram-*.test.js`).
  - *Accetta quando*: un canale configurato e autorizzato (email con dominio verificato, Telegram o Web Push) consegna un promemoria reale; senza canale, l'app lo dice.

## M4 — Conformità

<!-- stato: 2/4 chiusi -->

Qui il codice non basta: per i dati sanitari servono prova e documenti.

- [x] **M4-01** Consenso separato ed esplicito per i dati sanitari (P0)
  - *Prova*: `HEALTH_CONSENT_VERSION` e le rotte `/api/me/health-consent`, il rifiuto in `server.js` e in `routes/health.js`, test HTTP dedicato.
  - *Accetta quando*: oltre alle condizioni generali, l'atleta accetta un consenso distinto per i dati dell'art. 9, con data, versione, revoca e ricevuta.
- [x] **M4-02** La cancellazione vale anche per le copie (P1)
  - *Prova*: `privacy.js` ha `recordTombstone`/`applyTombstones`, la cancellazione la registra e il ripristino la rispetta (con il numero di atleti rimasti cancellati), test dedicato.
  - *Accetta quando*: una «pietra tombale» impedisce che un ripristino di snapshot riporti indietro un atleta cancellato.
- [ ] **M4-03** DPIA e registro dei trattamenti (P0) — **manuale**
  - *Prova*: bozze tecniche in `Docs/DPIA-REGISTRO-TRATTAMENTI.md` e `Docs/PROTEZIONE-DATI.md`; non sono DPIA formale né registro approvato.
  - *Accetta quando*: valutazione d'impatto, elenco dei trattamenti e dei responsabili (Supabase, Render, GitHub, fornitori di attività, posta), registro delle violazioni.
- [ ] **M4-04** Il registro dice chi ha scritto, non solo il ruolo (P2) — **manuale**
  - *Prova*: account staff personali e registro per persona già presenti (`access.auditCsv`, `test/audit-csv.test.js`); la password dell'atleta resta leggibile al coach finché non si decide.
  - *Accetta quando*: scelta la posizione su una domanda concreta — «questo check-in non l'ho scritto io» — togliendo la password leggibile al coach o accettando un'attribuzione più debole.

## M5 — Servizio a pagamento

<!-- stato: 1/5 chiusi -->

Non è codice, nella maggior parte dei casi. Sono le condizioni per incassare
senza promettere una cosa che il servizio non regge.

- [ ] **M5-01** Modello di vendita scelto e scritto (P2) — **manuale**
  - *Accetta quando*: scelto fra installazione dedicata, servizio unico multi-inquilino e licenza d'uso, con contratto e fattura elettronica. Assorbe il ritirato `M15-05`.
- [ ] **M5-02** Istanza sempre accesa con monitoraggio (P2) — **manuale**
  - *Prova*: monitor esterno, workflow e test presenti (`monitor.js`, `test/monitor.test.js`).
  - *Accetta quando*: piano Render a pagamento o pinger esterno ogni cinque minuti, con avviso se il servizio si ferma.
- [x] **M5-03** Secondo fattore obbligatorio per amministratore e coach (P2)
  - *Prova*: impostazione `mfaRequiredForStaff`, `mfaEnforcedBlocked` in `server.js`, casella in Amministrazione → Impostazioni.
  - *Accetta quando*: TOTP è richiesto per lo staff e i codici di recupero sono monouso. Chi non l'ha attivato entra ma può solo attivarlo: nessuno resta chiuso fuori e le sessioni aperte non cadono.
- [ ] **M5-04** Pagamenti, ricevute e fattura elettronica (P2) — **manuale**
  - *Perché manuale*: servono un fornitore di pagamenti, un contratto e la fattura elettronica: nessun file del repository può dimostrarlo.
  - *Accetta quando*: un abbonamento genera un pagamento, una ricevuta e un "cliente" nel modello.
- [ ] **M5-05** Supporto con tempo di risposta dichiarato (P2) — **manuale**
  - *Accetta quando*: esiste un indirizzo di supporto e un tempo di risposta scritto nel contratto.

## M6 — Qualità misurabile

<!-- stato: 6/6 chiusi -->

La CI oggi controlla la logica pura e la sintassi; quasi tutti i difetti visti
in uso sono arrivati dopo il rilascio. Questi passi rendono visibili le
regressioni invece di trovarle a mano.

- [x] **M6-01** Test HTTP sulle rotte reali
  - *Prova*: `test/coaching-http.test.js`, `test/security-http.test.js`, `test/ops-probe.test.js`.
- [x] **M6-02** Test in browser su due misure (telefono e desktop)
  - *Prova*: `test/browser/ci/responsive.spec.js` e `reliability.spec.js`.
- [x] **M6-03** Soglia di copertura che fa fallire la CI (P1)
  - *Prova*: `ci.yml` misura la copertura con `--experimental-test-coverage` e legge la riga «all files»; sotto la soglia la corsa è rossa.
  - *Accetta quando*: un calo di copertura sotto la soglia diventa un controllo rosso, non un numero informativo.
- [x] **M6-04** Controllo di accessibilità automatico (P1)
  - *Prova*: `test/browser/ci/a11y.spec.js` controlla lingua, etichette dei campi, nomi dei pulsanti, simboli decorativi, `tabindex` e regioni; gira con gli altri scenari browser.
  - *Accetta quando*: un errore di accessibilità blocca il rilascio. Il controllo non usa dipendenze esterne: legge il documento, non calcola il contrasto.
- [x] **M6-05** Errori del client aggregati e visibili (P1)
  - *Prova*: `client-errors.js` conta per firma, `server.js` espone `clientErrorCount` in `/api/admin/overview`, la Panoramica mostra totale, firme e più frequente; test dedicato.
  - *Accetta quando*: gli errori JavaScript degli utenti sono contati per tipo e visibili in Amministrazione.
- [x] **M6-06** La roadmap si calcola dal codice e la CI verifica le regole
  - *Prova*: `roadmap.js`, `scripts/roadmap.js`, questo file, il test, il workflow e la voce nella CI.


## M7 — Assistente AI e conti automatici

<!-- stato: 5/5 chiusi -->

L'AI serve a scrivere più in fretta, non a decidere. Qui il vincolo è il
contrario di quello che si legge di solito: meno autonomia, più tracce. Ogni
proposta ha un autore, un ambito e un'approvazione; quello che l'AI non può
dimostrare (un alimento, un giorno, un atleta) non entra.

- [x] **M7-01** L'AI propone solo nel proprio ambito e solo l'approvazione la applica (P1)
  - *Prova*: `ai.js` (`applyProposal`), `routes/ai.js` (`/api/ai/proposal/approve`), `test/ai.test.js`.
  - *Accetta quando*: il nutrizionista non può proporre allenamento, il coach non può proporre nutrizione, e finché non si approva nessun piano cambia.
- [x] **M7-02** Un alimento proposto dall'AI entra in libreria solo se approvato, marcato come non verificato (P1)
  - *Prova*: `ai.js` (`source: 'ai'`, `verified: false`) e `test/ai.test.js` con `new:quinoa`, un nome che esiste già e un alimento senza valori.
  - *Accetta quando*: un alimento nuovo resta nella proposta finché la persona non l'approva, non duplica un nome già in libreria, non entra senza valori utilizzabili, e una volta approvato si sa che è proposto e non verificato.
- [x] **M7-03** Senza account né chiave l'assistente è spento e lo dice (P1)
  - *Prova*: `routes/ai.js` (`ai-not-configured`, `ai-key-unavailable`), `extras-ai.js` («Assistente spento» e il riquadro «La tua chiave del fornitore»).
  - *Accetta quando*: senza il proprio account collegato né la propria chiave la generazione non compare e il riquadro spiega come accenderla; i conti del giorno funzionano lo stesso.
- [x] **M7-04** I conti del giorno si calcolano per ogni atleta e dicono cosa manca (P1)
  - *Prova*: `auto.js` (`brief`), `routes/ai.js` (`/api/auto/daily`), `test/auto.test.js`.
  - *Accetta quando*: carico, schema, fabbisogno, registrato, acqua, peso e minuti degli ultimi sette giorni sono calcolati senza AI, e ogni dato mancante è elencato invece di essere stimato.
- [x] **M7-05** Approvare e rifiutare lasciano una traccia (P2)
  - *Prova*: `routes/ai.js` (`ai.approve`, `/api/ai/proposal/reject`), `extras-ai.js` (i due pulsanti).
  - *Accetta quando*: il registro dice chi ha proposto e chi ha approvato o rifiutato, con data, e una proposta rifiutata non cambia nulla.


## M8 — Il prossimo giro

<!-- stato: 5/5 chiusi -->

Cinque cose che servivano davvero e che ora hanno il codice: allergeni,
riepilogo settimanale, sforzo percepito, codice a barre ed export dei dati.
Quelle che c'erano già sono state chiuse con la prova vera, non con una
dichiarazione.

- [x] **M8-01** Gli allergeni dell'atleta fermano uno schema che li contiene (P1)
  - *Prova*: `nutrition.js` (`allergenConflicts`) e `test/allergens.test.js`; l'assistente scarta un alimento con un allergene dichiarato (`ai.js`).
  - *Accetta quando*: un alimento dello schema contiene un allergene dichiarato dall'atleta e l'app lo dice prima di assegnarlo, e un alimento che non dichiara niente è elencato a parte invece di passare per sicuro.
- [x] **M8-02** Il coach riceve un riepilogo settimanale di chi non ha compilato (P1)
  - *Prova*: `comms.js` (`weeklyDigest`), `GET /api/coaching/digest`, `test/digest.test.js`.
  - *Accetta quando*: il riepilogo divide chi non ha dato niente, chi ha solo il check-in e le richieste aperte, e un dato vecchio non conta.
- [x] **M8-03** La seduta si chiude con RPE e sensazioni, non solo con i file caricati (P1)
  - *Prova*: `coaching.js` (`perceivedEffort`, `cleanReview`), `POST /api/coaching/review`, `test/review.test.js`.
  - *Accetta quando*: chi non ha misuratori ha un carico interno dichiarato e il valore 0 resta distinto dal dato mancante.
- [x] **M8-04** Il codice a barre porta un alimento dentro l'app (P2)
  - *Prova*: `server.js` (`/api/barcode`), `integrations.js` (`searchOpenFoodFactsByBarcode`).
  - *Accetta quando*: un codice letto porta nome, macro e allergeni da Open Food Facts, e un codice sconosciuto risponde «prodotto non trovato» invece di un alimento inventato.
- [x] **M8-05** L'atleta esporta i propri dati da solo (P1)
  - *Prova*: `privacy.js` (`athleteExport`), la rotta che serve il file come allegato, `test/governance.test.js`.
  - *Accetta quando*: dal profilo si scarica un file leggibile con i propri dati, senza credenziali e senza i dati di altre persone.

## M9 — Il resto degli ambiti

<!-- stato: 10/10 chiusi -->

I dieci passi che restano per arrivare a tutti gli ambiti. Sono chiusi: la
prova è un marcatore che c'è e la suite la verifica, così nessuno li spunta a memoria.

- [x] **M9-01** Le zone si prescrivono dai test, non a mano (P1)
  - *Prova*: `physio.js` (`trainingZones`) e `test/zones.test.js`.
  - *Accetta quando*: FTP e soglia cardiaca diventano watt e battiti per zona, le zone sono in ordine, e senza un test il risultato è «dato mancante» invece di numeri inventati.
- [x] **M9-02** Una seduta si riusa invece di essere riscritta (P2)
  - *Prova*: `calendar.js` (`sessionLibrary`), `test/session-library.test.js`.
  - *Accetta quando*: una seduta si salva in libreria una volta, si copia su un altro atleta con un identificativo e una data nuovi, e la copia è una seduta a sé: modificarla non cambia l'originale.
- [x] **M9-03** Il blocco di periodizzazione si legge prima di applicarlo (P2)
  - *Prova*: `calendar.js` (`periodizationBlocks`) e `test/blocks.test.js`.
  - *Accetta quando*: un blocco 3:1, con la settimana di gara al posto dello scarico, si legge settimana per settimana con le date vere, e un blocco assurdo viene rifiutato.
- [x] **M9-04** L'HRV dice qualcosa di utile, non solo un numero (P1)
  - *Prova*: `auto.js` (`hrvBaseline`), dentro la scheda del giorno, e `test/auto.test.js`.
  - *Accetta quando*: la baseline a 7 e 28 giorni distingue una variazione normale da una da guardare, sotto tre misure in una settimana il dato è «pochi dati», e non è una diagnosi.
- [x] **M9-05** Il coach commenta il singolo pasto (P2)
  - *Prova*: `diary.js` (`attachCoachNote`), `POST /api/coaching/meal-note`, `test/meal-note.test.js`.
  - *Accetta quando*: il commento resta attaccato a quel pasto, l'atleta lo legge nel diario di quel giorno, e una nota vuota lo toglie senza togliere il pasto.
- [x] **M9-06** Il primo accesso dell'atleta è guidato (P1)
  - *Prova*: `coaching.js` (`onboardingSteps`), `test/onboarding.test.js`.
  - *Accetta quando*: i tre passi (dati, obiettivo, canale) si accendono ognuno con il proprio dato, l'app dice cosa manca, e nessuno viene bloccato: il primo accesso resta un invito, non un cancello.
- [x] **M9-07** Il coach vede chi ha bisogno di lui, non un elenco di atleti (P1)
  - *Prova*: `product.js` (`attentionQueue`), che raggruppa gli stessi motivi di `attention`, e `test/attention.test.js`.
  - *Accetta quando*: una sola lista ordina per urgenza richieste, check-in mancanti e dati da rivedere, con il motivo accanto a ogni nome e i motivi dello stesso atleta in una riga sola.
- [x] **M9-08** Il registro si esporta e si filtra per persona (P2)
  - *Prova*: `access.auditCsv`, `GET /api/admin/audit?format=csv`, `test/audit-csv.test.js`.
  - *Accetta quando*: l'amministratore scarica le operazioni di una persona in un file leggibile, con filtro per ruolo, azione e periodo, e una cella che inizia con «=» non diventa una formula.
- [x] **M9-09** Dall'app si condivide una pagina verso l'app (P3)
  - *Prova*: `manifest.json` (`share_target`), `share.js` (lettura e limiti), `extras-share.js` (il riquadro), `test/share.test.js`.
  - *Accetta quando*: condividendo una pagina dal browser l'app mostra titolo, testo e link con il pulsante per copiarli, un link «javascript:» viene scartato, e l'app non registra niente da sola.
- [x] **M9-10** Il contrasto dei tre temi si misura (P1)
  - *Prova*: `test/contrast.test.js`, che legge `theme.js` e calcola il rapporto WCAG sulle coppie garantite dai due temi.
  - *Accetta quando*: ogni coppia testo/sfondo che il tema garantisce supera il rapporto 4,5:1 anche con una tavolozza difficile, e un colore che scende sotto la soglia rende la CI rossa.


## M10 — Quello che c'è, in interfaccia

<!-- stato: 4/4 chiusi -->

I moduli costruiti finora hanno la prova e i test, ma metà non ha ancora un
riquadro: il codice c'è e nessuno lo vede. Qui si porta davanti alle persone,
senza aggiungere funzioni nuove.

- [x] **M10-01** Gli allergeni si dichiarano e i conflitti si vedono (P1)
  - *Prova*: `extras-nutrition.js` (`allergensCard`), `GET`/`POST /api/coaching/allergens`, `test/allergens.test.js`.
  - *Accetta quando*: nella scheda dell'atleta il nutrizionista spunta gli allergeni, salva, e vede quali alimenti degli schemi della settimana li contengono e quali non dichiarano niente.
- [x] **M10-02** «Come è andata» si compila dalla scheda allenamenti (P1)
  - *Prova*: `extras-coaching.js` (`reviewCard`, il modulo con data, sforzo 1–10, sensazioni e nota), `POST /api/coaching/review`, `test/review.test.js`.
  - *Accetta quando*: l'atleta registra sforzo e sensazioni dalla sua scheda allenamenti, li rivede lì e il coach li legge accanto alle prove di tolleranza.
- [x] **M10-03** La coda del coach è la prima cosa che vede (P1)
  - *Prova*: `extras-product.js` che disegna `attentionQueue`, richiamato da `app.js` (`FCProductView.attention`), `test/attention.test.js`.
  - *Accetta quando*: aprendo l'Inbox il coach vede una riga per atleta con i motivi raggruppati e il più urgente davanti, e l'elenco completo resta sotto con gli stessi motivi.
- [x] **M10-04** Blocchi e libreria si usano dal calendario (P2)
  - *Prova*: `extras-calendar.js` (`toolsCard` con `sessionLibrary` e `periodizationBlocks`), `test/session-library.test.js`, `test/blocks.test.js`.
  - *Accetta quando*: una seduta già in calendario si copia con un click su un altro atleta e una data nuova (e la copia è una seduta a sé), e un blocco 3:1 si legge settimana per settimana prima di applicarlo.


## M11 — I quattordici ambiti, quello che mancava

<!-- stato: 17/17 chiusi -->

Dei quattordici ambiti del brainstorming, queste sono le tre cose che mancavano
**e che un file può dimostrare**. Le altre o non sono codice (listino, DPIA,
pagamenti, pinger esterno) o sono interfaccia sopra moduli che ci sono già.

- [x] **M11-01** Baratto alimentare: la stessa energia con un altro alimento (P1)
  - *Prova*: `nutrition.js` (`equivalents`), `test/equivalents.test.js`.
  - *Accetta quando*: la grammatura dell'alternativa tiene le calorie della porzione (a passi di 5 g), l'alimento senza valori non viene proposto, e la stessa categoria si può allargare.
- [x] **M11-02** Modifica in blocco della settimana, con i limiti (P1)
  - *Prova*: `coaching.js` (`bulkScale`), `test/bulk-scale.test.js`.
  - *Accetta quando*: la percentuale si applica a tutta la settimana e agli override, il piano di partenza non cambia, e oltre ±40% o con zero si rifiuta.
- [x] **M11-03** L'aderenza dice dove si è rotta, non solo quanto (P1)
  - *Prova*: `auto.js` (`adherenceBreak`), `test/adherence.test.js`.
  - *Accetta quando*: per ogni giorno con schema si legge quanto manca e quali pasti sono rimasti vuoti, e un giorno senza schema non entra nel conto invece di risultare perfetto.

- [x] **M11-04** Il baratto alimentare si usa dalla scheda dell'atleta (P1)
  - *Prova*: `extras-nutrition.js` (`swapBlock`), `POST /api/coaching/equivalents`.
  - *Accetta quando*: si sceglie alimento e grammi, e si legge l'elenco delle alternative con grammatura e calorie; la scheda dice che tiene le calorie, non gli stessi macro.
- [x] **M11-05** L'aderenza si legge dove si è rotta (P1)
  - *Prova*: `extras-nutrition.js` (`adherenceBlock`), `GET /api/auto/adherence`.
  - *Accetta quando*: per ogni giorno con schema si leggono calorie registrate, calorie mancanti e pasti vuoti, e senza schema l'app dice che non c'è aderenza da calcolare invece di mostrare zero.

- [x] **M11-06** Il primo accesso si vede nella giornata dell'atleta (P1)
  - *Prova*: `extras-coaching.js` (`onboardingCard`), montata in `extras.js` nel tab «Oggi».
  - *Accetta quando*: i tre passi compaiono come elenco con «fatto» e «da fare», non bloccano niente e la scheda sparisce quando sono tutti completi.
- [x] **M11-07** Il riepilogo settimanale si chiede dall'Inbox (P1)
  - *Prova*: `extras-product.js` (`data-product-digest`), `GET /api/coaching/digest`, `test/digest.test.js`.
  - *Accetta quando*: il coach legge il riepilogo in una finestra, con nomi e conteggi, e una riga dice che non è una valutazione dell'atleta.

- [x] **M11-08** Il coach commenta il singolo pasto dal diario dell'atleta (P2)
  - *Prova*: `extras.js` (`data-coach-note-save`, il modulo con la nota), `POST /api/coaching/meal-note`, `test/meal-note.test.js`.
  - *Accetta quando*: il commento resta attaccato a quel pasto e l'atleta lo legge nel diario di quel giorno; una nota vuota toglie il commento e non il pasto.

- [x] **M11-09** La coda del coach ha la presa in carico (P1)
  - *Prova*: `coaching.js` (`inboxQueue`, `takeRequest`), `GET /api/coaching/queue`, `POST /api/coaching/queue/take`, `test/queue.test.js`.
  - *Accetta quando*: richieste aperte e messaggi non letti stanno in un elenco solo in ordine di arrivo, la presa in carico scrive chi ci sta lavorando, e un secondo coach legge «già in carico» invece di sovrascrivere.

- [x] **M11-10** Il report del mese si scarica dalla scheda atleta (P1)
  - *Prova*: `app.js` (collegamento a `/api/athlete/report?athleteId=…`), `report.js` (`buildReport`/`buildPdf`), `test/insights.test.js`.
  - *Accetta quando*: dalla scheda atleta si scarica il PDF del mese (per impostazione il mese corrente) senza passare da un altro pannello, e senza credenziali nel file.

- [x] **M11-11** Le riparazioni guidate si vedono prima e si confermano (P2)
  - *Prova*: `repair.js` (`plan`, `apply`), `GET`/`POST /api/admin/repairs`, `test/repairs.test.js`.
  - *Accetta quando*: l'anteprima elenca cosa è rotto e quanto, non modifica niente, si ripara solo quello scelto e solo con `confirm: true`, e nessun dato buono viene toccato; se il salvataggio non riesce, l'archivio torna indietro.

- [x] **M11-12** Le quote dicono quanto si sta usando di ogni tetto (P2)
  - *Prova*: `access.quotas`, `GET /api/admin/quotas`, `test/quotas.test.js`.
  - *Accetta quando*: atleti, staff, alimenti, notifiche e proposte in attesa si leggono con il tetto dichiarato; all'80% lo stato è «attenzione», al tetto «pieno», e un tetto più alto si può dare da fuori senza toccare la regola.

- [x] **M11-13** Lo stato del sistema si legge in una riga per cosa (P1)
  - *Prova*: `status.js` (`build`), `GET /api/admin/system`, `test/status.test.js`.
  - *Accetta quando*: versione, uptime, lavoro periodico, archivio, ultima copia, email, quote ed errori del client hanno ognuno stato e soglia dichiarata; un servizio facoltativo spento è «spento», non «guasto».

- [x] **M11-14** L'API delle automazioni è scritta e resta vera (P2)
  - *Prova*: `Docs/API.md`, `test/api-docs.test.js` (ogni percorso e ogni limite del documento esiste nel codice), il rimando nel README.
  - *Accetta quando*: token personale e `POST /api/ingest` sono documentati con payload, limiti ed errori, nessun token vero sta nel documento, e se il codice cambia senza il documento la CI diventa rossa.

- [x] **M11-15** Il webhook Strava sincronizza senza polling (P2)
  - *Prova*: `integrations.js` (`stravaWebhookVerify`, `stravaEventOf`), `GET`/`POST /api/strava/webhook` in `server.js`, `test/strava-webhook.test.js`.
  - *Accetta quando*: la verifica risponde con la sfida solo con il token del server, solo le attività create o aggiornate dell'atleta collegato toccano il diario, la risposta a Strava parte **prima** della sincronizzazione (`202`), e gli altri eventi si ignorano invece di sbagliare.

- [x] **M11-16** I dispositivi collegati si vedono e si revocano uno per volta (P1)
  - *Prova*: `GET /api/admin/sessions` (elenco con l'etichetta del dispositivo, mai il token), `POST /api/admin/sessions/revoke` con `scope: "device"`, il pulsante «Disconnetti» nella tabella Sessioni di `app.js`.
  - *Accetta quando*: l'amministratore vede i dispositivi attivi e chiude una sola sessione senza toccare le altre, e **non** chiude quella con cui sta chiedendo la revoca (non si butta fuori da solo); nella riga non compare mai il token.

- [x] **M11-17** Le voci dei servizi esterni si normalizzano fuori dal server (P2)
  - *Prova*: `ingest.js` (`clean`, puro), `server.js` che lo chiama (`ingestBook.clean`), `test/ingest.test.js`.
  - *Accetta quando*: le voci non valide si scartano e si contano, una data che non esiste diventa oggi, uno zero resta un valore, e il server si riduce di circa 60 righe senza cambiare comportamento.



## M12 — Accesso senza password, dati protetti, rotte estratte

<!-- stato: 4/4 chiusi -->

Quattro passi che chiudono i quattordici ambiti dove serviva codice: entrare
senza digitare la password, non lasciare i referti in chiaro nell'archivio,
togliere dal server ciò che non gli appartiene e documentare le regole che si
usano da fuori.

- [x] **M12-01** Lo staff entra con una passkey, non solo con la password (P1)
  - *Prova*: `webauthn.js` (`verifyRegistration`, `verifyAssertion`), `routes/passkeys.js`, `GET /api/passkeys`, `POST /api/passkeys/options` · `/register` · `/remove`, `POST /api/passkeys/login/options` · `/login`, `test/webauthn.test.js`, `test/passkeys.test.js`.
  - *Accetta quando*: la sfida la genera il server e vale una volta sola (cinque minuti), la firma si verifica su origine, dominio, contatore e presenza dell'utente, e una credenziale di un altro sito o con il contatore indietro viene rifiutata; la password resta valida come via di recupero.
- [x] **M12-02** I dati sanitari sono cifrati nell'archivio, non in memoria (P1)
  - *Prova*: `fieldcrypto.js` (`sealState`, `openState`, `count`), le chiamate in `server.js` (salvataggio Supabase, file locale, copie di sicurezza, ripristino), `test/fieldcrypto.test.js`.
  - *Accetta quando*: esami, visite, infortuni e nomi dei referti escono dal processo solo cifrati (AES-256-GCM con la chiave dell'ambiente) e rientrano in chiaro alla lettura; un campo che non si apre viene tolto e contato, non inventato; senza chiave non si finge che sia attivo e il pannello lo dice.
- [x] **M12-03** Le rotte pubbliche stanno in un file, non sparse nel server (P2)
  - *Prova*: `routes/public.js` (licenza, ping, condizioni, colori), il richiamo in `server.js` (`publicRoutes.handle`), `test/public-routes.test.js`.
  - *Accetta quando*: si legge in un file cosa risponde senza sessione, nessuna di quelle rotte tocca l'archivio, e il ping continua a svegliare il lavoro periodico attraverso il contesto.
- [x] **M12-04** Le funzioni dei moduli puri dichiarano cosa ricevono e cosa tornano (P2)
  - *Prova*: JSDoc con `@returns` in `webauthn.js` e `fieldcrypto.js`, `test/jsdoc.test.js` (una funzione esportata senza blocco rende la CI rossa).
  - *Accetta quando*: ogni funzione esportata dei due moduli nuovi ha davanti un blocco JSDoc con `@returns`, e il test fallisce se se ne aggiunge una senza documentarla.



## M13 — Le rotte nuove si vedono in interfaccia

<!-- stato: 2/2 chiusi -->

Nelle versioni 4.35–4.44 sono nate rotte che nessuna schermata usava: quote,
stato del sistema, riparazioni guidate, presa in carico. Una rotta senza
schermata è lavoro fatto a metà, perché nessuno può usarla. Questi due passi
chiudono il giro, e il secondo corregge un difetto trovato proprio aprendolo:
una richiesta «presa in carico» spariva dai conteggi di chi doveva ancora
rispondere.

- [x] **M13-01** Stato, quote e riparazioni si leggono e si usano dal pannello (P1)
  - *Prova*: `extras-admin.js` (`pane`, `load`), la scheda «Sistema» in `app.js`, le rotte `GET /api/admin/system` · `/quotas` · `/repairs` (e `POST /api/admin/repairs`), `test/admin-panel.test.js`.
  - *Accetta quando*: l'amministratore vede in una schermata le righe di stato con la soglia, il numero in uso e il tetto di ogni quota, e l'anteprima di cosa è rotto; la riparazione si applica **solo** alle voci spuntate e **solo** dopo una conferma, e senza caselle non si tocca niente.
- [x] **M13-02** Una richiesta presa in carico resta aperta e si prende dal piano (P1)
  - *Prova*: `coaching.js` (`takeRequest` che non cambia più `status`, `inboxQueue` che legge `takenBy`), il pulsante «Prendi in carico» in `extras-coaching.js`, `POST /api/coaching/queue/take` con la risposta ammessa anche su una richiesta presa, `test/queue.test.js`, `test/coaching-http.test.js`.
  - *Accetta quando*: prendere in carico una richiesta dice chi se ne occupa ma non la toglie dai conteggi di chi deve rispondere; il secondo che prova a prenderla legge chi ce l'ha (`409`) invece di sovrascriverlo; chi l'ha presa può rispondere; le righe scritte dalle versioni 4.35–4.44 con `status: 'taken'` restano leggibili.


## M15 — Quello che manca davvero

<!-- stato: 6/7 chiusi -->

Qui ci sono i buchi rispetto alle piattaforme della categoria. Quattro sono
codice; gli altri richiedono una decisione di prodotto o un fornitore. Il
02/12/2026 tre decisioni sono state prese: niente fornitore di visione (la
porzione si stima dalle misure di casa), niente app negli store (si resta PWA, e
l'installazione si spiega dall'app) e il piatto del ristorante si salva una volta.
Due note sono state riconciliate il 31/12/2026: il Web Push ora avvisa anche ad
app chiusa (la decisione PWA resta) e le stime AI da foto con chiave personale
(5.170.0/5.183.0) affiancano le porzioni a occhio senza un fornitore di visione
dedicato. `M15-05` era duplicato di `M5-01` ed è stato ritirato.

- [x] **M15-01** Il test del sudore dice quanto bere all'ora (P1)
  - *Prova*: `sweat.js` (`calc`), `POST /api/coaching/sweat`, `test/sweat.test.js`.
  - *Accetta quando*: peso prima e dopo, liquidi e durata danno il tasso in ml/h e quanto bere all'ora, e il sodio **non** viene inventato: serve un test con il cerotto.
- [x] **M15-02** L'app è negli store, oppure si resta PWA (P2) — **manuale**
  - *Prova*: decisione del 02/12/2026 — **si resta PWA**: nessuna build e nessuna revisione per gli store; l'installazione è spiegata dall'app (`install.js`, `test/install.test.js`). La frase storica «mai con una notifica a app chiusa» è superata dal Web Push (`push.js`, `sw.js`, test push).
  - *Accetta quando*: deciso — due build e due revisioni per ogni rilascio, oppure nessuna build e l'app si installa dalla schermata di avvio; gli avvisi ad app chiusa passano dal Web Push.
- [x] **M15-03** La foto del piatto diventa una stima delle porzioni (P2) — **manuale**
  - *Prova*: decisione del 02/12/2026 — **nessun fornitore di visione dedicato**: le porzioni a occhio sono in `portions.js` (`estimate`, M15-06) e `test/portions.test.js`. Dalla 5.170.0/5.183.0 esistono anche stime AI di pasti e ricette da foto con la chiave personale, da confermare; non è un fornitore di visione della piattaforma.
  - *Accetta quando*: deciso — nessun fornitore di visione dedicato e le stime restano da confermare; nessun costo per foto a carico del servizio.
- [ ] **M15-04** Si legge il menù di un ristorante (P3) — **manuale**
  - *Prova*: il piatto del ristorante si salva una volta (`M15-07`, `test/dish.test.js`); manca la banca dati o il fornitore dei menù.
  - *Accetta quando*: comprata o costruita la banca dati dei ristoranti, con il diritto d'uso dei dati.
- [x] **M15-06** La porzione si stima senza bilancia, e i grammi si correggono (P2)
  - *Prova*: `portions.js` (`estimate`), la scelta «porzione a occhio» in `extras.js`, `test/portions.test.js`.
  - *Accetta quando*: cucchiaio, tazza, palmo e manciata danno grammi e macro coerenti con i valori per 100 g dell'alimento; un'unità che non ha senso per l'alimento non viene proposta (niente tazze di pane, niente cucchiai di tonno sott'olio); la pasta e il riso si pesano a crudo; e la dose stimata resta correggibile nel diario.
- [x] **M15-07** Il piatto del ristorante si salva una volta e si riusa (P2)
  - *Prova*: `product.js` (`cleanDish`), `POST` · `DELETE /api/product/dish`, i pulsanti «Salva nei miei piatti» e «×» in `extras.js`, `test/dish.test.js`.
  - *Accetta quando*: la voce del diario (piatto del ristorante, casa d'altri) diventa un alimento con i valori per 100 g, lo stesso nome lo aggiorna invece di duplicarlo, torna nella ricerca dell'atleta **prima** dei database esterni senza toccare la libreria del coach, si elimina, e le calorie incoerenti con i macro si ricalcolano 4/4/9 invece di essere copiate.
- [x] **M15-08** L'app si installa dal telefono, e lo dice quando il browser non offre il pulsante (P1)
  - *Prova*: `install.js` (`plan`), il riquadro «Installa l'app» in `extras.js`, `test/install.test.js`.
  - *Accetta quando*: su Android e desktop il pulsante compare solo quando il browser offre la scelta; su iPhone e iPad si leggono i passi di Safari (Condividi → Aggiungi a Home), compreso l'iPad che si presenta come un Mac; già installata non si chiede più niente; e «Non ora» vale trenta giorni invece di tornare a ogni giro.

> **Archivio:** `M15-05` («Il modello di vendita è scelto prima di pagamenti e ricevute») duplicava `M5-01` ed è stato ritirato il 31/12/2026; mappa e verifica in [`Docs/RICONCILIAZIONE-ROADMAP.md`](Docs/RICONCILIAZIONE-ROADMAP.md).

## M16 — Brainstorming verificato 01/01/2027

<!-- stato: 1/12 chiusi -->

Dal test umano per ruolo e dai brainstorming admin/notifiche/integrazioni: solo voci verificate e mancanti, non già in roadmap.

- [x] **M16-01** Kcal unica: obiettivo e pasti pianificati uguali ovunque (P0)
  - *Prova*: `dayKcal` in `operational-day.js` (target base×mult×(1+adj), clamp 0,6–1,6 dichiarato, etichette), delega in `app.js` dayTarget/computeDay, superfici etichettate, `test/day-kcal.test.js` regressione stesso atleta/giorno.
  - *Accetta quando*: stesso obiettivo su dayKcal/giorno operativo/pasti pianificati e superfici con etichetta obiettivo/pianificato.
- [ ] **M16-02** Salute staff verificata in sessione reale nutrizionista/coach (P0) — **manuale**
  - *Prova*: console staff, FCClinic carica.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-03** Admin backend completo: sessioni, registro IT, utenti, Sistema unico (P1) — **manuale**
  - *Prova*: badge corrente, scadenza, filtri, cruscotto canali/backup.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-04** Menu per ruolo deciso: coach/nutrizionista/nutricoach differenziati (P1) — **manuale**
  - *Prova*: decisione Filippo, backup:export, grammature/BIA coach.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-05** Dati pilota puliti: duplicati, Nuovo atleta 23, password ruotate (P0) — **manuale**
  - *Prova*: pulizia produzione verificata.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-06** Backup affidabile: trigger esterno, alert >36h, drill rieseguito (P0) — **manuale**
  - *Prova*: copia giornaliera senza buchi.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-07** Integrazioni provate reali: Intervals, Strava, Garmin (P1) — **manuale**
  - *Prova*: QA account veri, non mock.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-08** Ricette collassate, Evidenze pertinenti, OFF dedup/barcode (P2) — **manuale**
  - *Prova*: UX verificata telefono.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-09** Testi e lista spesa corretti: spazi, plurali, ©, quantità piano (P2) — **manuale**
  - *Prova*: revisione superfici.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-10** Non promettere Wahoo/TrainingPeaks/JOIN diretti; demo rimossa (P1) — **manuale**
  - *Prova*: testi e dati produzione puliti.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-11** Formule validate: D-07 professionale, D-12 BMR, D-08 AI costi (P0) — **manuale**
  - *Prova*: firma professionale e provider reale.
  - *Accetta quando*: verificato in produzione/ruolo reale.
- [ ] **M16-12** Canali nutrizionista/nutricoach rivisti SEC-07 (P1) — **manuale**
  - *Prova*: decisione e prova Telegram/email ruoli.
  - *Accetta quando*: verificato in produzione/ruolo reale.
