# Fuel Coach

Piattaforma web per organizzare piani settimanali di nutrizione per il ciclismo e la corsa, gestire gli atleti, monitorare l'alimentazione e consultare fonti nutrizionali e bibliografiche. Include cinque ruoli: amministratore del sito, coach, nutrizionista, nutricoach e atleta.

Versione corrente: **5.211.0** (vedi `CHANGELOG.md`).

Per amministrare il sito (credenziali, backup, canali, colori, altri host e
database) vedi la guida [Docs/ADMIN.md](Docs/ADMIN.md).

| Documento | Dove | Quando serve |
|---|---|---|
| `README.md` | radice | avvio, configurazione, rotte, architettura |
| `CHANGELOG.md` | radice | cosa è cambiato, versione per versione |
| `ROADMAP.md` | radice | **l'unica roadmap operativa**: milestone, obiettivi e prossimo passo; lo stato si calcola dal codice |
| `Docs/BACKLOG-COMPLETAMENTO.md` | `Docs/` | registro delle attività 01–42, delle evidenze e del lavoro manuale o esterno |
| `Docs/RICONCILIAZIONE-ROADMAP.md` | `Docs/` | classificazione di roadmap, piano e backlog, mappa ID, doppioni e limiti della verifica |
| `Docs/PIANO-COMPLETAMENTO.md` | `Docs/` | piano storico archiviato della base 5.69.1 (non più operativo) |
| `Docs/ARCHIVIO-BACKLOG-COMPLETAMENTO.md` | `Docs/` | testo originale delle 42 attività del 15/12/2026, conservato integralmente |
| `WORKLOG.md` | radice | stato e ripresa del lavoro da un altro modello o computer |
| `audit/PLAN.md` | `audit/` | il controllo a tappeto: metodo, fronti, persone, ciclo di lavoro del progetto e protocollo per chi riprende; il prossimo passo sta in `audit/STATE.md`, la superficie in `audit/MATRIX.md` |
| `SECURITY.md` | radice | modello di sicurezza, cifratura, ruoli, token di ripristino |
| `PRIVACY.md` | radice | informativa privacy e diritti dell'atleta (servita dal sito) |
| `LICENSE` | radice | condizioni d'uso proprietarie |
| `Docs/GUIDA-COACH.md` | `Docs/` | **per chi usa l'app**: come entrare, cosa fare, cosa manca, cosa non promettere |
| `Docs/ADMIN.md` | `Docs/` | pannello, credenziali, backup, canali, colori, altri host |
| `Docs/RUNBOOK.md` | `Docs/` | qualcosa non va: guasti, ripristino, accessi, password dimenticate |
| `Docs/SOLO-CLOUD.md` | `Docs/` | tutto nel cloud a costo zero con quattro account, senza macchina: prove nella build, sveglia, backup, recupero password |
| `Docs/HOSTING-GRATIS.md` | `Docs/` | **l'alternativa a costo zero**: Oracle Always Free + Coolify + Forgejo, macchina tua, nessun limite di ore, migrazione dei dati |
| `Docs/SENZA-EMAIL.md` | `Docs/` | **il prodotto senza email**: cosa c'è già, Telegram come canale principale, Web Push, WhatsApp solo per rispondere |
| `Docs/API.md` | `Docs/` | le automazioni: token personale, `POST /api/ingest`, idempotenza, limiti, errori |
| `Docs/BACKUP-INDIPENDENTE.md` | `Docs/` | backup indipendenti cifrati: strategia, destinazioni, chiavi, RPO/RTO, ripristino QA isolato e rollback |
| `Docs/MONITORAGGIO-ESTERNO.md` | `Docs/` | monitoraggio esterno: configurazione, avvisi, soglie, deduplica, proposta per lo scheduler, prove e limiti |
| `Docs/PROVA-MEMORIA.md` | `Docs/` | prova di memoria e CI: falso allarme RSS riprodotto, componenti misurate, soglie, referto e limiti |
| `Docs/PROTEZIONE-DATI.md` | `Docs/` | matrice dei dati e dei flussi: finalità, dove vivono, ruoli, cifratura, destinatari, log, backup, AI, RLS e verifica |
| `Docs/DPIA-REGISTRO-TRATTAMENTI.md` | `Docs/` | bozza tecnica di registro dei trattamenti, rischi, TOM, retention, diritti, incidenti e valutazione di necessità della DPIA (non è una DPIA) |
| `Docs/RAPPORTO-VISIBILITA.md` | `Docs/` | rapporto decisionale su repository pubblico/privato, licenza proprietaria, proprietà e provenienza |
| `openapi.json` | radice | la specifica OpenAPI 3.1 di rotte pubbliche, ingest, MCP e OAuth, servita a `/openapi.json` |
| `Docs/COMMERCIAL.md` | `Docs/` | servizio a pagamento: cosa c'è, cosa manca, in ordine |
| `Docs/CONSEGNA.md` | `Docs/` | pacchetto per la vendita: passo per passo al cliente, variabili, cosa non è compreso, checklist |
| `Docs/PILOT.md` | `Docs/` | prova con atleti reali e criteri per fermarsi |
| `Docs/MODELLO-DISTRIBUZIONE.md` | `Docs/` | documento decisionale sul modello di distribuzione (dedicato, SaaS multi-tenant, licenza), con impatti, costi, rischi e decisioni richieste |
| `Docs/FORMULE-E-SOGLIE.md` | `Docs/` | registro di validazione di formule e soglie, fonti o razionali, unità, limiti, astensioni e contraddizioni |
| `Docs/DESIGN.md` | `Docs/` | regole visive: colori, spazi, movimento, accessibilità |
| `Docs/PROPRIETA.md` | `Docs/` | cosa è protetto (diritto d'autore, segreto, marchio, brevetti), come si dimostra la paternità, cosa fare se qualcuno copia |
| `supabase/schema.sql` | `supabase/` | le due tabelle e l'indice dello storico |

## Roadmap

[ROADMAP.md](ROADMAP.md) è **l'unica roadmap operativa** e ha 15 milestone e 90 passi
con un obiettivo verificabile ciascuno. Lo stato non è scritto a mano: `roadmap.js`
dichiara per ogni passo la prova nel codice, `scripts/roadmap.js` la ricalcola e
aggiorna le caselle e il riepilogo; il workflow **Roadmap** lo salva quando lo si
avvia a mano (Actions → Run workflow) o in locale con `node scripts/roadmap.js`.
La CI controlla che ogni passo abbia una regola e ogni regola abbia un passo, così
una roadmap non può restare indietro rispetto al lavoro fatto.

Il registro delle attività, delle evidenze e del lavoro manuale è
[Docs/BACKLOG-COMPLETAMENTO.md](Docs/BACKLOG-COMPLETAMENTO.md); la classificazione
di ogni voce, la mappa degli ID e i doppioni sono in
[Docs/RICONCILIAZIONE-ROADMAP.md](Docs/RICONCILIAZIONE-ROADMAP.md). Il piano del
15/12/2026 ([Docs/PIANO-COMPLETAMENTO.md](Docs/PIANO-COMPLETAMENTO.md)) è archiviato;
[CHANGELOG.md](CHANGELOG.md) e la storia raccontano i rilasci, non sono una seconda
roadmap.

## Struttura delle cartelle

```
fuel-coach/
├── README.md · CHANGELOG.md · ROADMAP.md · WORKLOG.md   stato e storia
├── SECURITY.md · PRIVACY.md · LICENSE                   condizioni e dati
├── Docs/                                                guide operative
│   ├── ADMIN.md · RUNBOOK.md                            pannello, guasti
│   ├── GUIDA-COACH.md · PILOT.md                         per chi usa l'app
│   ├── API.md · COMMERCIAL.md · CONSEGNA.md · PROPRIETA.md automazioni, vendita, consegna
│   └── DESIGN.md                                         regole visive
├── audit/                                       il controllo a tappeto: metodo (PLAN), superficie (MATRIX), stato (STATE), difetti (FINDINGS)
├── index.html · app.js · extras*.js                       interfaccia
├── server.js · routes/                                    server e rotte
├── *.js (state, coaching, diary, nutrition, …)             logica pura condivisa
├── scripts/                                              roadmap, provenienza, backup, monitor
├── supabase/                                             tabelle dell'archivio
└── test/                                                 prove, con browser/ per Playwright
```

I documenti stanno in `Docs/`; alla radice restano solo i file che il sito serve o
che i test leggono (`README`, `CHANGELOG`, `ROADMAP`, `WORKLOG`, `SECURITY`,
`PRIVACY`, `LICENSE`).

## Struttura

- `index.html` — struttura dell'interfaccia, senza blocchi `<style>` né attributi `style` di struttura
- `app.css` — foglio di stile unico: token in cima (colori, spazi, raggi, ombre, caratteri), scala di spazi e di caratteri, blocchi struttura, componenti, schede e la libreria dei comandi sola (pulsanti, campi, schede, pillole, card, tabelle, finestre, avvisi e stati vuoti) e libreria dei comandi (una forma sola per pulsanti, campi, schede, pillole, card, tabelle, finestre, avvisi e stati vuoti)
- `app.js` — nucleo dell'interfaccia: piani, schemi, alimenti, analytics, amministrazione
- `extras.js` — dashboard atleta, diario, generatore di ricette, profilo, suoni
- `extras-health.js` — bioimpedenziometria, test di endurance, grafici e colori del sito
- `extras-channels.js` — messaggeria, canali esterni, token per automazioni
- `extras-recipes.js` — catalogo ricette, assegnazione, generazione, importazione da link, ricetta da foto con l’AI con controllo prima di salvare e valori stimati marcati da verificare, e modalità cucina passo per passo
- `cooking.js` — modalità cucina: divide il procedimento in passi, riconosce il tempo scritto in un passo per proporre il timer (senza inventare durate), prepara ingredienti porzionati e avanzamento; funzioni pure che non modificano la ricetta
- `recipe-import.js` — importazione di una ricetta da un link: lettura di una pagina pubblica in https (niente reti private, tetto di tempo e di peso), estrazione da schema.org ld+json o microdata di nome, porzioni, ingredienti, procedimento e immagine, grammature stimate quando la fonte non le dichiara, allergeni segnalati come possibile indicazione e mai come dichiarazione di sicurezza; non scrive nell'archivio
- `theme.js` — la tavolozza sola dai tre colori di base (panna, verde, blu notte)
- `physio.js` — fisiologia (lattato, tendenze, carichi) e grafici SVG
- `activity-analysis.js` — analisi dell’attività importata: giri e intervalli ripetuti, tempo in zone, salite e decoupling aerobico, con i dati che mancano dichiarati e nessun valore inventato
- `best-efforts.js` — migliori sforzi per durata (da 5 secondi a 60 minuti) e distanza (da 400 metri alla maratona) per sport, calcolati dalle tracce compatte con data e attività e collegati all’attività originale
- `activity-fixes.js` — picchi impossibili di frequenza cardiaca e GPS nella traccia: punti sospetti, esclusione dai calcoli con prima/dopo e annulla che ripristina i valori originali
- `activity-weather.js` — meteo e vento dell’attività con traccia GPS da Open-Meteo (fonte pubblica): coordinate arrotondate a due decimali, data e ora di inizio, nessun dato di salute inviato; se mancano traccia o data lo dice senza inventare valori
- `equipment.js` — attrezzatura e manutenzione: bici, scarpe e parti che si consumano con distanza o ore, uso dalle attività associate dopo l’ultimo intervento, parti che ereditano dal genitore, intervallo e scadenza, stato e avvisi `due`/`soon`; funzioni pure che non modificano gli ingressi
- `cycle.js` — diario del ciclo: mestruazioni, sintomi e temperatura basale facoltativi, fase e previsione indicative calcolate dalle sole registrazioni (nessuna diagnosi, nessun metodo contraccettivo, nessuna modifica al piano); funzioni pure che non modificano gli ingressi
- `recipes.js` — catalogo ricette, macro, scalatura e generatore
- `shopping.js` — lista della spesa per reparto del supermercato: dalla settimana del piano o dalle ricette scelte somma le quantità, unisce le voci e le divide nei reparti (ciò che non si riconosce resta in «Altro»), con testo in sola lettura da copiare, condividere o stampare e spunta «comprato» solo sullo schermo; non modifica l'archivio del piano
- `extras-clinic.js` — scheda Salute: parametri, esami, visite, infortuni, **foto dei progressi** con data, nota, timeline e confronto di due foto e **diario del ciclo** (mestruazioni, sintomi e temperatura basale facoltativi, fase e previsione senza diagnosi); le foto sono allegati protetti visibili solo all'atleta e al suo staff
- `portions.js` — porzioni a occhio (cucchiaio, tazza, palmo, manciata): grammi e macro stimati senza bilancia, con la dose correggibile
- `install.js` — installazione sul telefono: pulsante quando il browser lo offre, passi di Safari su iPhone e iPad, «Non ora» per trenta giorni
- `push-prompt.js` — dopo un avviso perso, quando mostrare la riga del permesso Web Push e il limite di iPhone
- `channels.js` — invio su email, Telegram e WhatsApp, contatti e preferenze
- `delivery-log.js` — registro delle consegne notifiche: email, Telegram, WhatsApp e Web Push con data, esito, motivo dell'errore e destinatario breve (email mascherata, ultime cifre di numero o chat, identificativo breve del push), senza testo del messaggio né dati di salute; al massimo 300 voci conservate, 100 mostrate, filtri per canale ed esito e lettura in sola lettura
- `ops-report.js` — rapporto operativo mensile del cliente: solo aggregati d'uso (atleti attivi, pasti e check-in registrati, proposte accettate e rifiutate, consegne notifiche per esito, incidenti dal registro operazioni, accessi di supporto), aderenza media al piano come aggregato di salute separato, stato di backup e ripristino; nessun valore individuale di peso, sonno o referti, nessun destinatario; senza dati nel mese elenca cosa manca e non inventa numeri; lettura pura senza modifiche all'archivio; rende il rapporto in file di testo o in PDF (con il generatore di `report.js`)
- `delivery-checklist.js` — checklist di consegna di una nuova installazione: otto controlli puri in sola lettura (chiavi Supabase, chiave di cifratura, amministratore e account staff, backup o ripristino recente, monitoraggio con ultima ricevuta, email verificata o facoltativa, canali scelti, versione e schema allineati) con passo da fare per ogni voce mancante
- `openhealthsync.js` — Open Health Sync: istanza condivisa configurata dal servizio (`OPENHEALTHSYNC_BASE_URL`, `OPENHEALTHSYNC_API_KEY` o dall’amministratore) oppure propria dell’atleta, chiave API, webhook firmato Standard Webhooks, consenso per sorgente e normalizzazione di sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti
- `server.js` — server Node, API, autenticazione, header di sicurezza e persistenza
- `access.js` — ruoli, permessi, password e impostazioni operative
- `integrations.js` — ricerca alimenti (Open Food Facts, USDA, libreria locale), PubMed, TheMealDB, Strava e Intervals.icu, invio delle sedute strutturate a Garmin, COROS e Suunto, parser FIT/TCX/CSV, import del diario
- `ai.js` — assistente AI: ambiti per ruolo, messaggi per il fornitore, proposta normalizzata (niente alimenti inventati), conflitti della proposta con memoria del coach, allergeni, gara approvata, malattia o infortunio e giornate speciali (`proposalConflicts`), applicazione **solo dopo approvazione**, stima di un pasto da foto o descrizione (`buildMealMessages`, `parseMealEstimate`: voci con alimento, grammi, macro e confidenza, valori assenti scartati), bozza di ricetta da una foto (`buildRecipeMessages`, `parseRecipeProposal`: nome, porzioni, ingredienti con grammature, procedimento e stima nutrizionale, valori mancanti contati e mai inventati) e lettura della seduta con tre domande su come è andata (`buildSessionContext`, `buildSessionMessages`, `parseSessionReading`: contesto compatto e solo numerico, tre domande legate ai campi del check-in, nessuna modifica a piano o carichi)
- `routes/ai.js` — rotte dell'assistente e dei conti del giorno: stato, chiave personale (`/api/ai/key`), accesso con l'account (`/api/ai/connect`, ritorno pubblico `/api/ai/callback`, `/api/ai/disconnect`), proposte, approvazione (con conferma esplicita se ci sono conflitti), rifiuto, stima di un pasto (`/api/ai/meal`, solo atleta, senza salvare niente), bozza di ricetta da foto (`/api/ai/recipe`, atleta e chi scrive il ricettario, con la chiave personale, senza salvare niente e senza conservare la foto), lettura della seduta (`/api/ai/session-reading`, con la chiave personale di chi guarda, senza salvare niente e senza cambiare piano o carichi), `/api/auto/daily`
- `auto.js` — conti del giorno per ogni atleta: carico, schema, fabbisogno, registrato, acqua, peso, minuti degli ultimi sette giorni, cosa manca
- `extras-ai.js` — l'assistente nel proprio profilo (collega l'account o la chiave personale), nella scheda atleta (proponi, approva o rifiuta, oggi calcolato) e nel Diario dell'atleta (`mealCard`: pasto da foto, etichetta o voce con revisione e conferma)
- `extras-governance.js` — governo dell'app: account staff e, per l'amministratore, **se** ognuno ha collegato il proprio assistente (senza chiavi né modelli)
- `share.js` — condivisione verso l'app: legge titolo, testo e link dai parametri, li limita e scarta i link non http/https; bozze da verificare (nota, ricetta, alimento) con la chiave della persona (`ownerKeyOf`), `draftOf`, `visibleDrafts` e `confirmDraft`
- `extras-share.js` — il riquadro di ciò che è stato condiviso dal browser: «Copia il testo», tipo di bozza e «Crea bozza da verificare»; l'elenco «Bozze da verificare» con «Conferma» e «Scarta»; la condivisione non registra niente da sola (UX-10)
- `support.js` — centro assistenza: categorie (accesso, diario, notifiche, backup, privacy), FAQ brevi filtrate per ruolo e ricerca, contatti scelti dall'amministratore con validazione, richieste con categoria, descrizione e consenso facoltativo ai soli dati tecnici (versione app, browser, schermo e sezione; mai peso, sonno, HRV o altri dati di salute), stato aperta/chiusa, visibilità per mittente e staff e rimozione con l'atleta cancellato
- `routes/support.js` — rotte del centro assistenza: `GET /api/support` (FAQ del ruolo, contatti e richieste visibili), `PUT /api/support/contacts` (solo amministratore), `POST /api/support/requests` (qualsiasi sessione), `PATCH /api/support/requests` (solo staff autorizzato); registro `support.*` senza descrizione né contenuti sanitari
- `extras-support.js` — schermata «Assistenza» raggiungibile dal Profilo dell'atleta e dal menu dello staff: ricerca e FAQ richiudibili, contatti configurati, modulo della richiesta con consenso ai soli dati tecnici, elenco delle richieste con stato e modulo dei contatti per l'amministratore
- `migrations.js` — migrazioni additive e versionate dello stato (schema v18)
- `data.js` — alimenti, schemi e atleti dimostrativi (dati fittizi)
- `supabase/schema.sql` — tabelle dell'archivio persistente e dello storico
- `Dockerfile` — immagine del server (Node 22-slim)
- `manifest.json` — manifest PWA per installazione su dispositivo
- `sw.js` — service worker per caching offline
- `.github/workflows/backup.yml` — copia cifrata su GitHub, solo a mano (i workflow non partono più da soli); `keepalive.yml` ha il job spento (`if: false`) finché Render resta sospeso, per riaccenderlo basta togliere quella riga
- `.github/workflows/monitor.yml` — monitoraggio esterno indipendente da Render e Supabase: legge solo `/healthz`, `/readyz`, `/opsz` e l'ultima esecuzione del workflow di backup, manda avvisi sui canali configurati, conserva lo stato nella cache e parte a mano (pianificazione pronta ma commentata; dettagli in `Docs/MONITORAGGIO-ESTERNO.md`)
- `SECURITY.md` — controlli prima di ogni commit e deploy
- `PRIVACY.md` — come l'applicazione tratta i dati

## Funzionalità principali

### Viste coach
- **Archivio e versione**: stato archivio, versione in esecuzione, migrazioni
- **Atleti**: anagrafica, peso, composizione corporea, accessi
- **Check-in e test**: bioimpedenziometria, test del lattato con LT1/LT2/Dmax, VO2max, soglie, grafici con interpolazione, lettura automatica, obiettivo peso e periodizzazione dei carboidrati (solo coach)
- **Seduta e riepilogo**: «come è andata» si compila dalla scheda allenamenti dell'atleta (data, sforzo 1–10, sensazioni, nota) e il coach la legge accanto alle prove di tolleranza; il riepilogo settimanale del coach (`GET /api/coaching/digest`, e in notifica ogni lunedì) dice atleti senza check-in da sette giorni, aderenza media al piano, richieste del piano ancora aperte e visite in scadenza, e senza dati da segnalare dice che la settimana è in ordine
- **Zone, blocchi e sedute**: `physio.trainingZones` trasforma FTP e soglia cardiaca in watt e battiti per zona (senza test: «dato mancante», non numeri inventati); `calendar.periodizationBlocks` legge un blocco 3:1 settimana per settimana, con lo scarico ogni terza e la gara al posto dell'ultimo scarico; `calendar.sessionLibrary` salva una seduta una volta e la copia su un altro atleta con identificativo e data nuovi, senza toccare l'originale
- **Priorità delle gare**: ogni gara ha priorità **A** (obiettivo), **B** (allenamento) o **C** (partecipazione), scelta nel calendario (campo `priority` dell'evento gara, `calendar.cleanEvent`) e nella scheda gara (campo `priority` del piano gara, `product.cleanRace`, mostrato anche nel confronto fra versioni); senza scelta vale B e gli altri tipi di evento non ne hanno. Calendario (celle, elenco e totale del mese), scheda gara, banner dell'atleta e riepiloghi del coach (giornaliero `calendar.coachDigest` e settimanale `comms.weeklyDigest`) mettono in evidenza le gare A con ★ e distinguono quelle di contorno (B o C); il piano di allenamento non cambia
- **Pianificato e svolto**: `calendar.trainingComparison` e `comparisonHtml` confrontano le sedute di allenamento del calendario e il carico stimato (minuti × intensità, come nella fatica) pianificati con quelli segnati come fatti, saltati e ancora da segnare, con lo scostamento rispetto alle sedute attese finora; il riquadro «Pianificato e svolto» compare nel calendario dello staff per il periodo in vista (giorno, settimana o mese, per l'atleta scelto o per tutti) e nella scheda «Settimana» dell'atleta in sola lettura, e il riepilogo settimanale del coach aggiunge «Pianificato e svolto» e «Scostamento»; leggere non cambia il piano
- **Analisi dell’attività**: `activity-analysis.js` (`analyze`, `analysisHtml`, `compressSamples`) legge l’attività importata e ne ricava giri (quelli del file FIT/TCX o, se mancano, uno per chilometro dalla distanza della traccia) e intervalli ripetuti (dai giri o dalla traccia, sopra la soglia della zona Soglia del test: 90% della FTP o 94% della FC di soglia), tempo in zone (potenza con la FTP o FC con la FC di soglia), salite dalla quota altimetrica (almeno 30 m in un minuto) e decoupling aerobico fra prima e seconda metà (potenza/FC o velocità/FC, almeno 20 minuti); se i dati non bastano dice cosa manca e non inventa valori. La scheda Allenamenti dell’atleta e del coach mostra il riquadro «Analisi dell’attività» in sola lettura, con la scelta dell’attività; l’import FIT e TCX conserva giri e traccia compatta (al massimo 300 punti) proprio per questa analisi, mentre CSV e sorgenti di solo riepilogo dichiarano cosa manca
- **Migliori sforzi**: `best-efforts.js` (`compute`, `bestEffortsHtml`) calcola dalle tracce compatte i migliori sforzi per sport: a tempo da 5 secondi a 60 minuti (potenza media per il ciclismo, distanza percorsa per la corsa, con l’altro dato come ripiego quando quello preferito manca) e sulla distanza da 400 metri a 42,2 km (tempo più rapido, con la potenza media quando la traccia ce l’ha). Ogni record porta data e attività che lo hanno prodotto e si vede solo quando la traccia copre quella durata o distanza; il comando «Apri attività» sceglie quell’attività nell’analisi. Nessun dato viene inventato e la lettura non modifica le attività
- **Picchi impossibili di FC e GPS**: `activity-fixes.js` (`detect`, `excludeSpikes`, `undoFix`) segnala nella traccia una FC oltre 230 bpm o un picco isolato di almeno 40 bpm (con FC ≥ 160), un salto di distanza oltre la velocità plausibile dello sport (50 km/h corsa, 120 ciclismo, 160 altro), una distanza tornata indietro oltre 20 m e una velocità GPS fuori scala o negativa. Nella scheda Allenamenti, sotto l’analisi, l’elenco dei picchi sospetti ha «Escludi dai calcoli»: la FC o la velocità sospetta viene azzerata e il punto GPS fuori traccia interpolato fra i vicini (o l’eccesso tolto dal punto in poi), con «Prima … · dopo …» e «Annulla correzione» che ripristina i valori originali identici; la sincronizzazione non riporta indietro la traccia corretta. La correzione la fa l’atleta sulle proprie attività o il coach (`activities:review`) su quelle dell’atleta
- **Meteo e vento sull’attività**: per le attività con traccia GPS la scheda Allenamenti mostra, sotto l’analisi, meteo, temperatura, vento e direzione al momento dell’attività (`activity-weather.js`, fonte pubblica Open-Meteo senza chiave). La richiesta porta solo coordinate arrotondate a due decimali, data e ora UTC: nessun dato di salute, nome o identificativo dell’atleta. Se mancano traccia GPS o data (o ora di inizio) il riquadro dice cosa manca e non inventa valori; l’import FIT/TCX e i servizi collegati conservano posizione e istante di inizio quando li dichiarano. `GET /api/activities/weather?athleteId=&activityId=` risponde con i valori orari o con il motivo per cui non ci sono, senza salvare nulla e con una copia in memoria per sei ore.
- **Segmenti personali e record sui percorsi**: `segments.js` (`cleanSegment`, `eligibleActivities`, `rangeFor`, `compute`, `matchTrack`, `heatmapModel`, `heatmapHtml`, `segmentMapHtml`, `segmentsHtml`, `formatDuration`, `formatDistance`) crea un segmento da un tratto di un’attività con traccia GPS (chilometri dell’attività o minuti se la traccia non porta la distanza) e confronta i tempi su tutte le proprie attività che passano da quello stesso percorso: ogni punto del percorso del segmento deve trovare una posizione vicina sulla traccia, in ordine, entro la tolleranza di 40 metri (così un passaggio al contrario o lontano non entra). Per ogni segmento il riquadro mostra il **miglior tempo** con data e attività, lo **storico dei passaggi** e una **heatmap delle uscite** schematica (griglia 8×8 senza servizi esterni) che conta le attività distinte per cella nel riquadro del segmento; il percorso del segmento è disegnato in SVG e il nome e il percorso restano sigillati a riposo. I segmenti sono personali: li crea ed elimina solo l’atleta sulle proprie attività, li vede lo staff, nessun altro atleta li vede e non esistono classifiche pubbliche; piano alimentare e diario non cambiano
- **Segmenti personali e rotta `/api/segments`**: `GET /api/segments` legge i segmenti dell’atleta (per l’atleta solo i propri, `403` su un altro; per lo staff con `athleteId`, `400` senza), `POST /api/segments` crea un segmento dalla propria attività (`400` per nome, tratto o traccia non validi o limite di 50 segmenti, `403` allo staff e su un altro atleta, `404` attività mancante, `409` archivio in caricamento, `503` con ripristino, registro `segment.create`) e `DELETE /api/segments` elimina un proprio segmento (`404` se non è suo, `403` allo staff, registro `segment.delete`); i segmenti stanno nell’atleta (`athlete.segments`) e sono visibili allo staff nello stato
- **Lettura della seduta con l’assistente e tre domande**: nel dettaglio attività (scheda Allenamenti di atleta e staff, `extras.js`: `activitySessionBox`) «Fai leggere la seduta all’assistente» chiama `POST /api/ai/session-reading` con la **chiave personale di chi guarda**: l’assistente legge solo i numeri della seduta (sport, data, durata, distanza, dislivello, FC, potenza, calorie, giri e sintesi della traccia) e produce una lettura breve e tre domande su come è andata, ognuna legata a un campo del check-in (`energy`, `sleepHours`, `adherence`, `soreness`, `restingHr`, `hrv`, `note`). La lettura non salva niente e **non cambia piano o carichi**. L’atleta scrive le risposte e «Porta le risposte nel check-in» chiede conferma: solo dopo la conferma compilano il check-in di oggi, che resta da inviare a mano; lo staff vede lettura e domande in sola lettura. L’atleta legge solo le proprie attività (`403 ai-own-athlete` su un altro), tetto di 40 letture l’ora, registro `ai.session-reading` con soli conteggi.
- **Chi ha bisogno di me**: nell'Inbox `product.attentionQueue` mette una riga per atleta con gli stessi motivi di `product.attention` (richieste aperte, messaggi da leggere, check-in fermi, peso in calo, FC a riposo, diario incompleto, controlli medici), il più urgente davanti, con i tab da aprire; sotto resta l'elenco completo
- **Commento sul pasto**: `diary.attachCoachNote` e `POST /api/coaching/meal-note` legano il commento del coach a quel singolo pasto (nota vuota = toglierlo)
- **Nota settimanale del coach**: `coaching.cleanWeekNote` e `POST /api/coaching/week-note` conservano una nota per atleta e settimana (lunedì–domenica, massimo 500 caratteri; vuota = tolta), scrivibile solo dal coach, nutricoach o amministratore e leggibile dal solo atleta e dallo staff; non modifica piano, diario o check-in. Nella scheda dell'atleta il riquadro «Nota settimanale del coach» sceglie la settimana con frecce precedente/successiva e mostra il testo della settimana scelta
- **Piani alimentari**: schemi nutrizionali settimanali con macros
- **Ricette**: catalogo di 26 ricette pronte scalabili, ricette degli atleti, importazione TheMealDB, assegnazione con copia adattata; ogni ricetta ha la **modalità cucina** passo per passo con ingredienti porzionati, timer e avanzamento, in copia locale per l’uso senza rete e senza modificare la ricetta
- **Race fueling**: calcolatore carb/h, fluidi/h, sodio/h, piano orario, carb-load
- **Evidenze**: ricerca PubMed/NCBI e libreria salvata; ogni citazione si collega a uno schema, un alimento, una ricetta, un protocollo gara o una nota sull'andamento e dal contesto decisionale si ritrova («Evidenze collegate»); il salvataggio per differenza la riconosce dal PMID (F-064)
- **Analytics**: aderenza, energia, sonno, peso, kcal per atleta
- **Integrazioni**: attività Strava/Intervals.icu con sincronizzazione idempotente, benessere quotidiano, decisione mantieni/adatta il piano, upload FIT/TCX/CSV; **sedute pianificate** sul calendario Intervals.icu dell'atleta (stesso `uid`: ripubblicarle le aggiorna) e invio diretto delle sedute strutturate a Garmin, COROS o Suunto quando il collegamento del provider lo consente, con esito e ultima sincronizzazione sulla seduta e senza cambiare la seduta originale; da Intervals.icu all'orologio Garmin; Garmin Connect con chiave personale per attività e dati di recupero (Body Battery, stress, SpO2, idratazione, ciclo mestruale quando presente) e collegamento a **Open Health Sync** (un’unica istanza configurata dal servizio o dall’amministratore, così l’atleta preme solo «Collega»; resta possibile un’istanza propria con URL e chiave) per sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti; la pagina Integrazioni dello staff mostra il catalogo delle integrazioni disponibili con stato sul server e istruzioni
- **Messaggi e gruppi**: thread per atleta fra coach, nutrizionisti e atleta (ogni messaggio dice chi lo ha scritto, l'atleta sceglie a chi rispondere; l'amministratore legge e non scrive), invio di gruppo, canali esterni per i due lati
- **Registro consegne notifiche**: nella scheda Canali dello staff un riquadro in sola lettura mostra le ultime consegne su email, Telegram, WhatsApp e Web Push con data e ora, canale, esito, motivo dell'errore e destinatario breve, senza testo del messaggio né dati di salute; filtri per canale ed esito, stato vuoto esplicito e nessuna modifica ad archivio, preferenze o code di invio
- **Rapporto operativo mensile**: in Amministrazione → Panoramica si sceglie il mese e si scarica un file di testo con atleti attivi, pasti e check-in registrati, aderenza media al piano, proposte accettate e rifiutate, consegne notifiche per esito, stato di backup e ripristino, incidenti registrati dal registro operazioni e conteggio degli accessi di supporto. I dati d'uso restano separati dagli aggregati di salute e non compaiono valori individuali di peso, sonno o referti né destinatari; senza dati nel mese il rapporto dice cosa manca e non inventa numeri. La generazione è in sola lettura: non cambia l'archivio e non invia nulla
- **Sfide di gruppo**: il coach crea nella scheda Gruppi una sfida a tempo su un'abitudine misurabile (idratazione, proteine, check-in o costanza) con titolo, periodo e regola dichiarata; la classifica mostra solo nome e punteggio, con pari merito allo stesso posto, e per il check-in serve il consenso ai dati di salute; l'atleta vede solo le sfide dei propri gruppi nel Profilo e nessun valore di salute compare in classifica
- **Backup indipendenti cifrati**: `backup-kit.js` e `scripts/independent-backup.js` preparano un artefatto cifrato unico con tre sezioni separate — archivio (`database`), file degli allegati (`files`) e configurazione di ripristino (`config`) — con AES-256-GCM, chiave derivata da passphrase con scrypt e HKDF, impronte SHA-256 e verifica di coerenza database ↔ file. La destinazione già autorizzata è GitHub (workflow `.github/workflows/backup.yml`, artifact con conservazione 30 giorni, avvio manuale finché le Actions sono spente); altre destinazioni sono opzioni con requisiti in `Docs/BACKUP-INDIPENDENTE.md`, senza creare account. Il ripristino in una cartella QA isolata rifiuta la produzione, salva una copia pre-ripristino per il rollback e avvia l'istanza con gli allegati su disco; RPO 24 ore e RTO 60 minuti (QA) / 2 ore (produzione) sono proposti da approvare
- **Monitoraggio esterno**: `monitor.js` e `scripts/monitor-external.js` (workflow `.github/workflows/monitor.yml`, avvio manuale finché la pianificazione è commentata) leggono solo le rotte pubbliche `/healthz`, `/readyz` e `/opsz` e, se richiesto, l'ultima esecuzione del workflow di backup. Rilevano servizio non raggiungibile o non pronto, lavoro periodico fermo o non eseguito, backup mancante o troppo vecchio, deploy non allineato alla versione attesa e riavvio inatteso; mandano avvisi su webhook o Telegram se configurati (altrimenti il job fallito e il riepilogo sono il segnale), con deduplica, promemoria e recupero. Nessun dato personale né segreto nei messaggi; nessun account nuovo né servizio a pagamento attivato. Configurazione, soglie, proposta per lo scheduler e limiti in `Docs/MONITORAGGIO-ESTERNO.md`
- **Backup**: esportazione/importazione stato JSON
- **Consegna nuova installazione**: nella scheda **Sistema** dell'amministrazione un riquadro controlla e mostra con esito chiaro chiavi Supabase e chiave di cifratura, amministratore e account staff, backup o ripristino recente, monitoraggio con ultima ricevuta, email verificata oppure dichiarata facoltativa, canali scelti e allineamento di versione e schema; ogni voce mancante dice il passo da fare. Il controllo è in sola lettura: non configura servizi esterni, non invia messaggi e non modifica l'archivio
- **Centro assistenza**: schermata «Assistenza» dal Profilo dell'atleta e dal menu dello staff, con FAQ per ruolo nelle cinque categorie (accesso, diario, notifiche, backup, privacy) ricercabili e richiudibili, contatti configurati dall'amministratore, modulo di richiesta con categoria, descrizione e consenso facoltativo ai soli dati tecnici (versione app, browser, schermo e sezione; mai peso, sonno, HRV o altri dati di salute) ed elenco delle richieste visibili a chi le invia e allo staff autorizzato con stato aperta/chiusa. Se FAQ o contatti mancano la schermata dice cosa manca; le richieste stanno nell'archivio (`state.support`) e spariscono con l'atleta cancellato

### Viste atleta
- **Oggi**: box per calorie, idratazione, peso, recupero, allenamenti, messaggi e ricette
- **Piano**: settimana e giornata con grammature calcolate
- **Lista della spesa per reparto**: dalla settimana del piano o dalle ricette scelte, con quantità e unità, divisa nei reparti del supermercato (ciò che non si riconosce resta in «Altro»); la spunta «comprato» vale solo su quello schermo e la lista si copia, si condivide o si stampa in sola lettura senza cambiare l'archivio del piano
- **Settimana**: sola lettura, settimana scelta con frecce precedente/successiva, peso medio, sonno medio e aderenza al piano dai check-in, pasti registrati giorno per giorno, attività della settimana e idratazione media; il comando «Confronta con la settimana prima» accosta ai valori la differenza rispetto ai sette giorni prima, con una nota quando mancano dati in una delle due settimane; «Esporta settimana CSV» scarica i sette giorni con data, pasti registrati, peso, sonno, aderenza e idratazione (valori mancanti vuoti, intestazione anche senza dati); la nota settimanale del coach compare in sola lettura per la settimana scelta; quando c'è un periodo registrato, la fase del ciclo compare accanto ai carichi settimanali
- **Diario**: ricerca in tre fonti, registrazione pasti, **pasto da foto, etichetta o menu o da voce** (l'assistente propone alimento, grammi, macro e confidenza, l'atleta corregge e conferma; la voce salvata riporta «stimata, non automatica» e la chiave AI è personale), **porzioni a occhio** (cucchiaio, tazza, palmo, manciata: grammi stimati senza bilancia e correggibili), **i miei piatti** (il piatto del ristorante si salva una volta e torna nella ricerca), idratazione, importazione da MyFitnessPal/Cronometer/Yazio, token per automazioni
- **Training**: volume per sport, forma e fatica, servizi collegati, storico attività, **foto e video dell’attività** allegati come file protetti e mostrati sulla mappa nei punti in cui sono stati scattati (solo l’atleta li aggiunge; li vedono l’atleta e il suo staff, non entrano nel piano alimentare), **segmenti personali sui percorsi** creati da un tratto di un’attività con traccia GPS con miglior tempo, storico dei passaggi e heatmap delle uscite (visibili solo all’atleta e al suo staff, senza classifiche pubbliche); quando c'è un periodo registrato, la fase del ciclo compare accanto a forma e fatica
- **Attrezzatura e manutenzione**: bici, scarpe e parti che si consumano con distanza o ore, con intervallo e scadenza facoltativi; l’uso conta le attività associate dopo l’ultimo intervento (una parte eredita le attività della bici o delle scarpe a cui appartiene), l’avviso compare quando una parte è da controllare o vicina alla soglia, «Registra intervento» salva data, nota e prossima scadenza, e ogni attività può essere associata all’attrezzatura. Le scritture sono dell’atleta, lo staff legge
- **Salute**: check-in (peso, energia, sonno, FC a riposo, HRV, dolori), **prontezza** sulla baseline personale (HRV, FC a riposo, sonno e check-in confrontati con gli ultimi 30 giorni, con i singoli componenti e i dati mancanti dichiarati, in Salute e in Oggi; non è una diagnosi e non modifica piano né diario), **foto dei progressi** con data e nota (timeline e confronto di due foto; dati di salute con consenso, allegati protetti visibili solo all’atleta e al suo staff), **misure corporee personalizzate** (circonferenze come vita, fianchi, torace, braccio, coscia e polpaccio o voce libera, con unità cm/in e data, trend e differenza in cm senza interpretazioni cliniche automatiche), **diario del ciclo** facoltativo (mestruazioni, sintomi e temperatura basale con consenso ai dati di salute; fase, prossimo periodo e finestra fertile indicativa come stime dichiarate, senza diagnosi e senza modifiche automatiche al piano), BIA e test in sola lettura, traguardi
- **Ricette**: assegnate dal coach, catalogo e personali, con generatore dal pasto e modalità cucina passo per passo (ingredienti porzionati, timer, avanzamento; funziona senza rete dopo la prima apertura)
- **Messaggi**: thread con il coach e il nutrizionista, scelta del destinatario, notifiche, canali e suoni
- **Profilo**: dati, canali, **Avvisi su Telegram**, **centro assistenza** (FAQ per ruolo, contatti e richieste), **sfide del gruppo** con regola e classifica (solo proprie sfide e soli nomi e punteggi), **progressi condivisi** (link o codice a scadenza con le categorie scelte — peso, diario o costanza — in sola lettura e revoca immediata), password, uscita
- **Primo accesso guidato**: `coaching.onboardingSteps` dice cosa manca in tre passi (peso e fabbisogno, obiettivo, avvisi nell’app con Telegram se collegato) senza bloccare nessuno

### Assistente AI e conti del giorno
- **Ognuno ha il proprio**: lo staff (coach, nutrizionista, nutricoach, amministratore) e l'**atleta** hanno la propria chiave o il proprio account collegato, impostati nel **proprio profilo** (staff: menu Altro → «Il mio profilo»; atleta: scheda Profilo). Nessuno vede quello di un altro; l'amministratore vede solo **se** una persona l'ha collegato (`GET /api/admin/ai-connections`: nessuna chiave, nemmeno mascherata, e nessun modello).
- **Chi propone cosa**: il nutrizionista la nutrizione, il coach l'allenamento, il nutricoach entrambi; l'amministratore del sito entrambi; l'atleta **solo il proprio allenamento** (che può già cambiare da sé), e solo per sé. Il server rifiuta l'ambito sbagliato con `403 ai-domain` e un altro atleta con `403 ai-own-athlete`.
- **Niente entra nel piano senza approvazione**: una proposta vive in `aiProposals` con stato «proposta»; la rotta `POST /api/ai/proposal/approve` è l'unico punto in cui diventa piano — uno schema nuovo (o la riscrittura di uno schema scelto dalla persona, che tiene il suo identificativo), il giorno assegnato e l'eventuale predefinito del carico per la nutrizione; eventi di calendario e carico del giorno per l'allenamento. Il registro dice chi ha proposto e chi ha approvato.
- **L'AI propone anche alimenti nuovi, ma non li inventa in silenzio**: usa gli alimenti della libreria e i giorni 0–6; può proporre alimenti nuovi con i valori per 100 g (le calorie incoerenti si ricalcolano dai macro 4/4/9, i valori fuori scala si fermano ai limiti). Restano nella proposta e entrano in libreria solo con l'approvazione, segnati `source: 'ai'` e `verified: false`; un nome che esiste già non si duplica, un alimento senza valori utilizzabili non entra, e i riferimenti sconosciuti si scartano e si contano (`unknown`).
- **Allergeni** in interfaccia: nella scheda dell'atleta il nutrizionista spunta gli allergeni (`GET`/`POST /api/coaching/allergens`), salva, e vede quali alimenti degli schemi della settimana li contengono e quali non dichiarano niente (da controllare sull'etichetta); l'assistente scarta un alimento che contiene un allergene invece di proporlo.
- **La chiave è della persona**: `GET /api/ai/status` dice `configured`, `masked`, `provider` e `method` di chi guarda; `POST /api/ai/key` salva, sostituisce o toglie la propria chiave (sigillata con `secrets.js`, mai restituita in chiaro, `503 ai-key-unavailable` se manca `FC_SECRET_KEY`). Senza chiave l'assistente è spento e il riquadro spiega come accenderlo: la generazione non compare.
- **Si collega il proprio account, senza incollare chiavi**: `POST /api/ai/connect` avvia l'accesso a OpenRouter con PKCE (`https://openrouter.ai/auth` → `callback_url` con `code_challenge` S256); il ritorno è pubblico ma legato alla persona da uno `state` monouso di dieci minuti, e il codice si scambia in `POST https://openrouter.ai/api/v1/auth/keys` → la chiave arriva già cifrata sul server. Il verifier non esce mai dal server, la chiave non torna al browser, e `POST /api/ai/disconnect` la toglie. Il ritorno richiede HTTPS (o localhost in prova), così il codice non viaggia in chiaro.
- **Conflitti nelle proposte AI**: quando una proposta viene generata o approvata, `proposalConflicts` (`ai.js`) cerca i conflitti con la memoria del coach (alimenti da evitare, preferenze, vincoli, decisioni e infortuni), gli allergeni dichiarati, una gara con piano approvato (seduta nello stesso giorno o carico diverso da «gara»), malattia o infortunio (infortuni attivi e periodi segnati) e giornate speciali (viaggio, ferie, riposo, nota, malattia o infortunio in `athlete.specialDays`, `state.specialDays` o eventi del calendario). Ogni conflitto dice che cosa cambia (alimento, pasto, grammi, data, seduta o carico). I conflitti restano sulla proposta e il riquadro li mostra; l'approvazione resta manuale e una proposta in conflitto non entra senza conferma: senza `confirm: true` l'approvazione risponde `409 ai-conflicts-confirm` con i conflitti e non applica niente; l'interfaccia chiede «Approva comunque» e mostra anche l'esito dopo l'approvazione.
- **Memoria del coach per atleta**: nella scheda dell'atleta (scheda Piano, accanto all'assistente) lo staff autorizzato annota **preferenze, vincoli, alimenti da evitare, infortuni e decisioni passate** (`POST`/`DELETE /api/coaching/coach-memory`, conservata in `athlete.coachMemory` con `updatedAt` e `updatedBy`, restituita in `publicSummary` e preservata dai salvataggi dello stato). È modificabile e cancellabile; l'atleta la legge ma non la modifica (`403 coach-memory-staff-only`). `coaching.js` aggiunge `MEMORY_FIELDS`, `cleanCoachMemory`, `memoryOf` e `memoryLines`; `ai.js` la mette nel contesto e nei messaggi delle proposte AI (`buildContext`, `buildMessages`) e in nient'altro: piano, diario e check-in non cambiano.
- **Pasto da foto, etichetta o voce, con revisione**: nel Diario l'atleta sceglie la foto del piatto, dell'etichetta o del menu oppure scrive o detta la descrizione; `POST /api/ai/meal` (solo atleta, con la **propria** chiave o il proprio account, tetto di 40 stime l'ora) manda al fornitore il testo e l'immagine (ridotta nel browser; non si conserva sul server) e risponde con voci `name`, `grams`, `kcal`, `p`, `c`, `fat`, `confidence` e la base per 100 g; i valori assenti o fuori scala si scartano e si contano, senza inventarli. La rotta non salva nessun pasto: l'atleta corregge alimento, grammi e macro (i macro si riscalano dai grammi), toglie o annulla le voci e solo «Conferma e salva nel diario» le registra con `POST /api/food-log` (`estimated: true`, `confidence`, fonte `stima AI`); la voce salvata mostra «stimata, non automatica». Nessun pasto entra senza conferma.
- **Ricetta da foto con l'assistente AI, con revisione**: nella scheda Ricette (atleta e chi scrive il ricettario, con la **propria** chiave o il proprio account) «Da foto con l'AI» sceglie la foto di una ricetta o di un piatto (ridotta nel browser; non si conserva sul server) e chiama `POST /api/ai/recipe` (tetto di 40 proposte l'ora, `403 ai-recipe-role` al coach): la risposta propone `name`, `servings`, `ingredients` con grammi, macro dell'intera quantità, confidenza e base per 100 g, `instructions` e `note`, più il totale e la stima per porzione; gli ingredienti senza macro restano con i valori vuoti e si contano in `unknown`. Nulla entra nel ricettario da sola: nella finestra di revisione si correggono nome, pasto, porzioni, ingredienti (grammi e valori, con ricalcolo dai grammi), procedimento, e solo «Salva ricetta» chiama `POST /api/recipes` con `estimated: true` e fonte `ai-foto`; le schede (anche assegnate) mostrano «Valori nutrizionali stimati dall'assistente AI: da verificare», e il segno resta dopo una modifica.
- **Conti del giorno calcolati da soli** (`auto.js`, `GET /api/auto/daily`): carico del giorno, schema effettivo, fabbisogno che ne segue, quanto è registrato, acqua, peso con la differenza sulle misure di almeno sette giorni, minuti degli ultimi sette giorni e **cosa manca**. Nessun dato mancante viene trasformato in una stima.

### Sicurezza
- XSS: sanitizzazione input, escaping output
- CSRF: richieste riconosciute da `Origin`/`X-Forwarded-Host`, dall'header del client o da `Sec-Fetch-Site: same-origin`
- Rate limiting: login (max 8 tentativi per 10 minuti per IP)
- Ruoli e separazione dei compiti: **accesa di default** dal 4.44.34; il coach scrive l'allenamento (sedute, carichi, periodizzazione, obiettivo peso, test) e non la dieta, il nutrizionista scrive la dieta (schemi, alimenti, ricette, base, predefiniti, salute, test) e applica il menù ideale a un giorno, alla settimana o al mese, il nutricoach fa entrambi, tutti leggono tutto. Si spegne da Impostazioni e la scelta resta dopo i deploy (`access.effectivePermissions`, `settings().separationOfDuties`; col documento intero la regola vale lo stesso)
- Password: timing-safe comparison, password atleta modificabile dall'atleta e dal coach
- Token: filtraggio da risposte client, cookie Secure; il token delle automazioni è salvato solo come impronta SHA-256
- Webhook Telegram verificato con `X-Telegram-Bot-Api-Secret-Token`; WhatsApp con il token di verifica
- Header di sicurezza: CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy

### PWA
- Manifest con icone e metadata per installazione su dispositivo
- Service worker: rete prima per pagina e file dell'app, cache usata solo come ripiego fuori linea; le API non vengono mai servite dalla cache
- Installabile su dispositivo mobile e desktop: in **Profilo** il riquadro «Installa l'app» mostra il pulsante quando il browser lo offre e i passi di Safari su iPhone e iPad; già installata non chiede più niente
- Riceve ciò che si condivide dal browser: `share_target` nel manifest, `share.js` legge titolo, testo e link (scartando un link «javascript:»), `extras-share.js` li mostra con «Copia il testo» e la condivisione **non registra niente da sola**: può crearne una bozza da verificare (nota, ricetta o alimento) che la persona conferma o scarta, e le bozze restano sul server (`GET/POST /api/share-drafts`, `POST /api/share-drafts/confirm` e `/discard`; solo le proprie, l'amministratore tutte)
- Avvisi ad app chiusa con **Web Push**: chiavi VAPID generate al primo avvio e salvate nell'archivio, sottoscrizione del browser legata alla persona, service worker con `push` e `notificationclick`, invio per ogni notifica in-app e cancellazione automatica su `410 Gone`; il permesso si chiede solo dopo un avviso perso, con una riga che spiega perché (su iPhone serve l'app nella schermata di avvio, iOS 16.4+)

### Backup e persistenza
- Supabase (piano Free) per stato condiviso persistente
- Fallback file locale (`data/state.json`) quando Supabase non è configurato
- Storico su Supabase (`fuel_state_history`, conservazione configurabile: 14 giorni in partenza)
- Backup manuale esporta/importa alimenti, schemi, atleti, note (senza credenziali)
- Copia giornaliera fuori dal database nello Storage del progetto (`fuel-backups`, compressa, 30 giorni), scritta dal servizio e ripristinabile dal pannello; il workflow GitHub resta come extra facoltativo se le Actions tornano
- Migrazioni schema v1→v18 automatiche

## Percorso atleta e coach (4.10.0)

- **Allenamenti → Tolleranza**: l’atleta registra durata, sport, prodotti,
  carboidrati e liquidi effettivi e fastidio gastrointestinale facoltativo
  (0 è una valutazione valida, distinto da dato mancante). Massimo 200 prove.
- **Oggi / Piano → Chiedi un adattamento**: motivo e giorno, risposta del
  coach e stato della richiesta. Nessuna modifica automatica del piano.
- **Coach → Atleta → Piano**: richieste aperte e registrazione di una versione
  con motivazione. Le ultime 20 copie comprendono settimana, alimenti,
  alternative e override; eventuali modifiche successive restano distinte
  dalla versione archiviata. Sono copie consultabili, non ripristini automatici.
- **Salute / Allenamenti → Quanto sono completi i dati**: conteggi recenti
  con soglie dichiarate, senza trasformare dati mancanti in esiti rassicuranti.
- **Coach → Atleta → Piano → Primo accesso**: istruzioni di benvenuto e
  anteprima di sola lettura del piano salvato. Disponibile anche da Invito:
  verifica nome, peso/fabbisogno, giorni, alimenti e benvenuto senza creare
  un invito o una sessione atleta.

Lo schema v13 aggiunge campi per atleta senza eliminare i dati esistenti.
Le scritture dei nuovi endpoint sono riservate al proprietario o al coach
secondo l’operazione e restano protette dai salvataggi dei client precedenti.
Le prove e le note entrano nel normale backup/export e si eliminano con
l’account. I conteggi di completezza non sono una valutazione clinica.

## Avvio e configurazione

Il server ascolta su `PORT` (predefinita 8080) e serve l'app su `/`. Non sono necessarie dipendenze Node esterne.

| Variabile | Uso | Predefinito |
|---|---|---|
| `PORT` | porta di ascolto | `8080` |
| `COACH_USER` | nome utente dell'accesso storico del coach | `coach` |
| `COACH_PASSWORD` | password dell'accesso storico del coach: su un'installazione **non ancora configurata** crea o allinea quell'account (utente `COACH_USER`); un accesso eliminato dal pannello non viene ricreato (il nome resta in `removedStaffUsers`) | vuoto |
| `ADMIN_USER` | utente amministratore del sito | `admin` |
| `ADMIN_PASSWORD` | password dell'amministratore; se vuota viene generata e scritta nel log | vuoto |
| `SUPABASE_URL` | URL del progetto Supabase | vuoto |
| `SUPABASE_SERVICE_KEY` | chiave segreta Supabase, solo server | vuoto |
| `DATA_DIR` | archivio JSON quando Supabase non è configurato | `./data` |
| `TZ` | fuso orario delle date dei check-in | fuso del server |
| `RESEND_API_KEY`, `EMAIL_FROM` | invio email facoltativo | vuoto |
| `RECOVERY_EMAIL` | casella che riceve le password del recupero (senza, `EMAIL_FROM`) | vuoto |
| `AI_API_KEY`, `AI_MODEL`, `AI_BASE_URL` | **non più usate**: l'assistente si accende con il proprio account (scheda atleta → «Collega il tuo account») oppure con la chiave della persona («La tua chiave del fornitore»), sigillata sul suo account; serve `FC_SECRET_KEY` per sigillarla | — |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | bot Telegram per notifiche e messaggi in ingresso | vuoto |
| `TELEGRAM_WEBHOOK_SECRET` | segreto condiviso con Telegram per il webhook | derivato dal server |
| `PUBLIC_BASE_URL` | indirizzo pubblico per registrare da solo il webhook del bot; su Render vale `RENDER_EXTERNAL_URL` | vuoto |
| `VAPID_SUBJECT` | contatto (`mailto:` o `https://`) nel JWT degli avvisi Web Push; le chiavi VAPID si generano da sole e stanno nell'archivio | indirizzo pubblico del sito |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | invio WhatsApp Cloud API facoltativo | vuoto |
| `WHATSAPP_VERIFY_TOKEN` | verifica della challenge GET Meta | vuoto |
| `WHATSAPP_APP_SECRET` | firma HMAC-SHA256 dei POST del webhook WhatsApp | vuoto; senza, il webhook risponde 503 |
| `USDA_API_KEY` | chiave gratuita FoodData Central; senza si usa `DEMO_KEY` | `DEMO_KEY` |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | collegamento Strava facoltativo | vuoto |
| `STRAVA_WEBHOOK_VERIFY_TOKEN` | token di verifica del webhook Strava (facoltativo: senza, resta la sincronizzazione periodica) | vuoto |
| `SECURITY_CONTACT` | recapito delle segnalazioni (`mailto:` o `https://`) pubblicato in `/.well-known/security.txt`; si sceglie anche dal pannello Sistema e il valore dell'archivio prevale; senza, il file non dichiara un contatto e la scheda Sistema lo segnala | vuoto |
| `EMAIL_PROVIDER` | fornitore delle email: `resend` (predefinito), `sendgrid`, `mailgun`, `brevo` | `resend` |
| `FC_SECRET_KEY` | chiave di cifratura dei token; senza, è derivata dalla chiave di servizio | derivata |
| `OPENHEALTHSYNC_BASE_URL`, `OPENHEALTHSYNC_API_KEY` | istanza Open Health Sync condivisa dal servizio: gli atleti la collegano con un tocco, senza indirizzo né chiave; si può salvare anche da Integrazioni (amministratore) | vuoto |
| `CRON_SECRET` | sveglia esterna: `POST /api/cron/tick` con `x-cron-secret` | vuoto |
| `BACKUP_TOKEN` | credenziale tecnica del backup (`/api/ops/backup`) e del recupero password | vuoto |

Le chiavi vanno registrate nelle impostazioni del servizio (Render), **mai** nel repository: `.env` è escluso da `.gitignore` e `.env.example` elenca solo i nomi delle variabili. La ricerca di PubMed, Open Food Facts, TheMealDB e Intervals.icu non richiede chiavi.

### Ricerca degli alimenti

La ricerca procede a cascata e dice sempre all'utente quale fonte sta vedendo:

1. **Open Food Facts** — servizio `search.openfoodfacts.org`, solo i campi necessari (nome, marca, categoria, macro, allergeni), con User-Agent dedicato;
2. **USDA FoodData Central** — usata quando Open Food Facts non risponde o non trova nulla;
3. **libreria locale** — il dataset incluso nell'app, sempre disponibile anche offline.

Un alimento trovato online può essere registrato nel diario senza importarlo nella libreria: i dati viaggiano con la voce del diario e restano tracciabili con la loro fonte.

### Ricette

Il catalogo contiene 26 ricette pronte con porzioni, grammature e procedimento. Le grammature si scalano per numero di porzioni o per calorie-obiettivo; il coach le assegna a un atleta o a un gruppo e l'app ne salva una copia adattata nello storico. L'atleta può creare una ricetta partendo dagli alimenti di un pasto del diario: il generatore compone nome, ingredienti e procedimento con le grammature reali. Le ricette del catalogo vengono completate all'avvio senza toccare quelle modificate o eliminate dal coach.

### Messaggi e canali

Il thread di un atleta è **uno solo** e ci stanno il coach, i nutrizionisti e l'atleta: ogni messaggio dice chi lo ha scritto (nome e ruolo), l'atleta sceglie a chi rispondere fra le persone che seguono il suo piano, e chi legge lo trova letto per tutti (la conversazione è condivisa). L'amministratore **legge** la conversazione dalla scheda e dal registro e **non vi scrive**: i messaggi non sono per lui. I canali esterni sono facoltativi e si configurano **da entrambi i lati**:

- **Email**, facoltativa, con Resend (piano gratuito: consegna solo all'indirizzo del titolare finché il dominio non è verificato): si spegne per atleta e per staff senza toccare App e Telegram, e senza verifica del dominio non compare come canale pronto né promette consegna;
- **Telegram** con un bot creato su BotFather: da **Profilo → Avvisi su Telegram → Apri Telegram** l'app genera un codice monouso e apre il bot, dove l'utente preme Start; il profilo mostra «Telegram collegato» con il nome e «Scollega», e il campo a mano del chat id resta in **Canali** come ripiego. Funziona sia con webhook sia con verifica manuale; all'avvio il server registra da solo il webhook usando `RENDER_EXTERNAL_URL` (o `PUBLIC_BASE_URL`) e lo stato si vede in **Canali**, dove l'amministratore può registrarlo di nuovo;
- **WhatsApp**: Cloud API con template approvato per i messaggi oltre le 24 ore; senza Cloud API resta il collegamento diretto `wa.me`.

Nella scheda **Canali** dello staff (coach, amministratore e staff senza canali personali) il riquadro **Consegne recenti** mostra in sola lettura le ultime consegne su email, Telegram, WhatsApp e Web Push: data e ora, canale, esito riuscita/non riuscita, motivo dell'errore e destinatario in forma breve (email mascherata, ultime quattro cifre di numero o chat, identificativo breve del push), senza il testo del messaggio né dati di salute. I filtri per canale ed esito restringono l'elenco; senza consegne registrate compare uno stato vuoto esplicito. La lettura non modifica archivio, preferenze o code di invio e il registro non è visibile all'atleta.

Suono e avvisi di sistema si scelgono per utente. Il suono è sintetizzato nel browser, quindi funziona anche offline e non richiede file da scaricare; su iOS parte solo dopo un gesto dell'utente, come imposto dal browser.

### Diario da altre app

MyFitnessPal, Cronometer e Yazio non hanno un'API pubblica per i dati personali: l'atleta importa l'export CSV (MyFitnessPal → Impostazioni → Esporta dati) e il server riconosce le colonne in italiano e in inglese. Per le automazioni c'è un **token personale** (salvato solo come impronta SHA-256) con l'endpoint `POST /api/ingest`, adatto a Health Auto Export, script o IFTTT:

```bash
curl -X POST https://tuo-sito/api/ingest \
  -H "Authorization: Bearer fc_…" \
  -H "Idempotency-Key: diario-2026-03-05-1" \
  -H "Content-Type: application/json" \
  -d '{"entries":[{"date":"2026-03-05","meal":"Pranzo","foodName":"Pasta al pomodoro","kcal":620,"p":20,"c":100,"fat":12}],"water":[{"amount":500}]}'
```

Un ritentativo con la stessa `Idempotency-Key` e lo stesso corpo non duplica le
voci; la stessa chiave con un corpo diverso risponde `409 idempotency-conflict`.
La stessa regola vale per gli strumenti MCP di scrittura (`idempotencyKey`
oppure header `Idempotency-Key`). La specifica completa, con esempi e limiti, è
in [`openapi.json`](openapi.json) e a `/openapi.json`.

### Valutazioni fisiologiche

Il coach inserisce bioimpedenziometrie (peso, massa grassa e magra, acqua totale, ECW/TBW, angolo di fase, metabolismo basale) e test di endurance (passi del lattato con FC, VO2max, FTP, MAP, potenza critica, VAM, passo di soglia). L'app calcola LT1 (baseline + 0,5 mmol/L), LT2 (4,0 mmol/L) e Dmax, disegna la curva con le soglie, costruisce le zone, misura tendenze con proiezione e stima fitness e fatica dai carichi. La lettura automatica segnala variazioni di peso, massa magra, sonno, FC a riposo e volume di allenamento. L'atleta li consulta dalla scheda **Salute**; le valutazioni restano di sola competenza del coach.

Il coach **non è più una credenziale pre-creata**: dal 4.44.32 è un account dello staff, come quelli che l'amministratore crea dal pannello **Staff** (il nome utente e la password iniziale li assegna lui, poi ognuno cambia la propria). Nessun archivio resta fuori: la credenziale storica `coach` viene convertita in una riga dello staff riusando l'hash — la password in chiaro non passa mai di lì — e con `COACH_PASSWORD` impostata l'ambiente crea o allinea quell'account. Nessuna password compare nella pagina di accesso né nelle API pubbliche, e cambiarla chiude le sessioni di quella persona.

La versione 3.4.2 ripristina una volta gli archivi già esistenti: password coach iniziale, nuovi codici per gli atleti (visibili al coach in **Amministrazione → Utenti**) e password amministratore rigenerata, con la consueta finestra **Configura ora l'amministratore**. Le sessioni aperte vengono chiuse e occorre accedere di nuovo. La 3.5.0 non ripete quel ripristino: la migrazione allo schema v8 è additiva e conserva credenziali e tema.

Gli atleti possono cambiare la propria password dal profilo; il coach (o il nutricoach, quando allena lui) reimposta la password **dei propri atleti** dalla scheda atleta, e il nutrizionista no. La proprietà (`coachId`) la assegna l'amministratore; un atleta senza proprietario lo prende chi fa il coach, e nessuno se lo prende da solo.

La migrazione **v17 → v18** è additiva: aggiunge `coachId` vuoto e **non inventa un proprietario** per gli atleti che c'erano prima. Un archivio vecchio resta valido e ogni atleta senza coach si legge come «in carico» da prendere.

### Amministratore del sito

Il ruolo `admin` non è un super-coach: è il titolare dell'installazione. Entra con l'utente `ADMIN_USER` (predefinito `admin`) e la password `ADMIN_PASSWORD`.

- `ADMIN_PASSWORD` inizializza la password: si può poi cambiarla dall’app, indicando quella attuale.
- Se è vuota, al primo avvio il server genera una password casuale e la scrive **una sola volta** nel log del servizio (`[Fuel Coach] Password amministratore generata: …`). Su Render si legge in **Logs**.
- Alternativa senza log: entro 72 ore dal primo avvio, la pagina di accesso mostra **Configura ora l'amministratore**. Chiede la password del coach (a prova che sei il titolare) e la nuova password di amministratore. Disponibile solo finché la password generata non è stata sostituita.
- Le variabili aggiornano solo credenziali ancora iniziali o da ambiente; non sovrascrivono password scelte dall’app.
- La password non viene mai restituita da nessuna API e non compare in nessuna pagina.

Il pannello **Amministrazione** contiene: panoramica dell'archivio, **rapporto operativo mensile** scaricabile per il mese scelto, **consegna nuova installazione** nella scheda Sistema, utenti e password degli atleti, sessioni attive con revoca, copie di sicurezza con ripristino, manutenzione (servizio chiuso ai non amministratori, pulizia, ripristino dati dimostrativi), impostazioni operative, **colori del sito**, registro delle operazioni (con filtri per azione e per utente solo a schermo, «Azzera filtri» per toglierli) e controllo di integrità dei dati.

I colori del sito sono tre (panna, verde e blu notte) e si cambiano in **Impostazioni**: da quei tre si ricava una tavolozza sola — il fondo panna, il pannello blu notte, l'accento e l'oro del banco di lavoro — con sfondi, bordi e testi secondari e i contrasti corretti automaticamente. L'anteprima segnala le combinazioni poco leggibili; la tavolozza vale anche per la pagina di accesso e per tutte le schermate, senza scelta chiaro/scuro né tema di ogni scheda.

#### Chi può fare cosa

| Azione | Amministratore | Coach | Atleta |
|---|---|---|---|
| Piani, atleti, gruppi, messaggi | sì | sì | no |
| Ricerca alimenti e letteratura | sì | sì | sola ricerca alimenti |
| Propria settimana, check-in, diario, idratazione | — | — | sì |
| Valutazioni (BIA, test di endurance) | sì | sì | sola lettura |
| Ricette del catalogo | sì | crea e assegna | crea le proprie e genera |
| Obiettivo peso e periodizzazione carboidrati | sì | sì | no, solo lettura |
| Canali di notifica personali | sì | sì | sì |
| Token per automazioni (diario) | — | — | sì |
| Password degli atleti | sì | sì | solo la propria |
| Password del coach | sì | solo la propria | no |
| Password dell'amministratore | sì (se non da ambiente) | no | no |
| Colori del sito | sì | no | no |
| Sessioni, revoca accessi | sì | no | no |
| Backup e ripristino da storico | sì | esportazione manuale | no |
| Impostazioni, manutenzione | sì | no | no |
| Ripristino dati dimostrativi | sì | no | no |
| Registro operazioni e integrità | sì | no | no |

L'elenco macchina è in `access.js` (`PERMISSIONS`) ed è applicato dal server su ogni rotta; il client riceve gli stessi permessi con la sessione e nasconde solo i comandi che il server rifiuterebbe comunque.

Se il coach dimentica la password, l’amministratore può reimpostarla dal pannello. Se non è disponibile alcun account amministratore, usa un altro account amministratore disponibile oppure il ripristino dell’archivio solo come ultima risorsa: esporta prima un backup, svuota lo stato e reimporta i dati. Quando lo stato viene ricreato, la password coach è generata casualmente e compare una sola volta nei log; non esiste più una password iniziale pubblica.

## Persistenza, backup e ritorno indietro

Con `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` configurate, lo stato condiviso è salvato nella tabella `fuel_state`. Senza Supabase viene usato `DATA_DIR/state.json`; in un container cloud quel file può essere temporaneo e andare perso a un riavvio.

Le copie di sicurezza vivono su quattro livelli:

1. **Storico su Supabase** — `fuel_state_history` riceve una copia dello stato una volta all'ora; le copie più vecchie di 14 giorni vengono eliminate dal server. Se la tabella non esiste l'app funziona lo stesso e riprova una volta all'ora: `/api/health` riporta `history: false` finché non è disponibile.
2. **Backup manuale** — il pulsante **Backup** esporta e reimporta alimenti, schemi, atleti, note e riferimenti salvati (senza credenziali).
3. **Copia giornaliera fuori dal database** — il servizio scrive ogni giorno una copia compressa nello Storage del progetto (bucket privato `fuel-backups`), senza le sessioni, e la elimina dopo 30 giorni. Si ripristina dal pannello Backup come le altre; non dipende da GitHub né da un job esterno. Se l'archivio è pieno, il server elimina prima le copie più vecchie: il salvataggio dei dati non si ferma mai per colpa delle copie.
4. **Codice** — ogni rilascio è un commit su `main`, con la voce in `CHANGELOG.md`; i vecchi branch `release/<versione>` sono stati eliminati perché il loro contenuto è già tutto dentro `main`.

Gli artefatti non cifrati creati prima di questa modifica restano nella cronologia di GitHub finché non vengono eliminati manualmente dalla pagina Actions.

La versione in esecuzione è visibile in `GET /api/login-info` (`version`) e nella scheda **Archivio e versione** del menu.

Se Supabase è configurato ma non utilizzabile (tabella assente, chiave rifiutata, host errato, servizio irraggiungibile) l'app **non** lavora su dati dimostrativi: la pagina di accesso sospende l'ingresso, spiega la causa e, quando manca la tabella, mostra il codice SQL da eseguire. Il server rivaluta l'archivio ogni 30 secondi e a ogni richiesta della pagina di accesso. `SUPABASE_URL` accetta sia l'indirizzo completo `https://xxxx.supabase.co` sia il solo riferimento del progetto.

Per Supabase:

1. Crea un progetto sul piano Free.
2. Esegui `supabase/schema.sql` nel SQL Editor (crea `fuel_state` e `fuel_state_history`); quando manca la tabella, la pagina di accesso e il pannello **Archivio** mostrano il codice e il pulsante che apre direttamente l'editor del progetto.
3. Registra `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` nelle variabili del servizio, quindi pubblica di nuovo.
4. Conserva la service key esclusivamente sul server; lascia RLS attiva sulle tabelle.

Il piano gratuito Supabase può mettere in pausa i progetti inattivi e non include backup automatici.

Lo stato JSON include `schemaVersion`. `migrations.js` applica aggiornamenti additivi, conserva i campi sconosciuti e rifiuta una versione futura invece di sovrascriverla. Il JSON continua a stare nella colonna `data`, quindi la migrazione non richiede di ricreare le tabelle SQL.

## Deploy

Il repository è collegato a Render, che ricostruisce il servizio a ogni push su `main` usando il `Dockerfile`. La build esegue `npm run check`, la scansione dei segreti, la suite Node con la **soglia di copertura** e la prova di ripristino: se un controllo fallisce, la produzione resta sulla versione precedente e il log della build dice quale. I workflow in `.github/workflows/` non partono più da soli (le Actions sono bloccate da un problema di fatturazione): si avviano a mano.

L'anteprima dell'app (`<slug>--preview.freemilk.app`) costruisce lo stesso `Dockerfile` su Cloud Run ed è privata: non riceve le variabili di Render, quindi senza `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` usa un archivio temporaneo che si azzera al riavvio. Le chiavi si registrano nelle impostazioni API del progetto FreeMilk e arrivano al server dalla pubblicazione successiva. Con lo stesso progetto Supabase del sito pubblicato, anteprima e sito condividono dati e credenziali.

Procedura di rilascio:

1. Modifiche su un branch, pull request e CI verde.
2. Merge su `main`: Render pubblica la nuova build.
3. Verifica la pagina di accesso e `GET /api/login-info`: deve riportare la `version` attesa e `canWrite: true`. `GET /api/health` richiede una sessione e in più riporta `history` e il numero di atleti.
4. Branch `release/<versione>` sullo stesso commit e voce nel `CHANGELOG.md`.

Ritorno indietro: su Render dashboard si può eseguire "Revert" alla build precedente in pochi secondi. I dati Supabase restano intatti.

## Sicurezza

Ogni risposta porta `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy` e `X-Robots-Tag: noindex`. La policy non ammette **script inline** (`script-src 'self'`): l'unica cosa che stava dentro l'HTML — l'applicazione del tema — è passata in `theme.js`; gli stili inline restano ammessi, perché non eseguono codice. Le richieste che modificano lo stato sono protette da CSRF: il server accetta solo richieste della pagina dell'app, riconosciute da `X-Forwarded-Host`/`Host`, dall'header `X-Requested-With` o da `Sec-Fetch-Site: same-origin` (necessario dietro i proxy di Render e dell'anteprima). I tentativi di accesso sono limitati e le sessioni scadono dopo 30 giorni anche sulle singole richieste. Il caricamento delle attività è limitato a 10 MB. I dettagli operativi sono in `SECURITY.md`.

**Passkey** (`routes/passkeys.js`, verifica in `webauthn.js`): lo staff entra con
l'impronta o Face ID. La sfida la genera il server (32 byte, cinque minuti, una
sola volta), la firma ECDSA P-256 si verifica su origine, dominio, contatore e
presenza dell'utente, e una credenziale con il contatore indietro viene rifiutata
come possibile clone. La password resta valida: una passkey persa non deve
chiudere nessuno fuori. Le credenziali si gestiscono da **Sicurezza accesso**.

**Dati sanitari cifrati a riposo** (`fieldcrypto.js`): esami, visite, infortuni,
referti, foto dei progressi, diario del ciclo, **parametri biometrici e check-in**,
**misure corporee**, **valutazioni BIA e test di endurance** e **ciclo mestruale
importato da Garmin** escono dal processo solo sigillati con AES-256-GCM (chiave
`FC_SECRET_KEY`, o derivata dalla chiave di servizio Supabase; per la rotazione
`FC_SECRET_KEY_PREVIOUS`). Il server lavora in chiaro in memoria, quindi
fabbisogni, radar e referti funzionano come prima. Un campo che non si apre con la
chiave corrente viene tolto e contato: meglio assente che sbagliato. Senza chiave
la cifratura non è attiva e il pannello **Stato del sistema** lo dice invece di
lasciarlo credere. La matrice di dati e flussi è in
[Docs/PROTEZIONE-DATI.md](Docs/PROTEZIONE-DATI.md).

## Ricerca alimenti e studi

- La ricerca alimentare usa **Open Food Facts (Italia)**, disponibile senza chiave. I risultati importati conservano identificativo e collegamento alla fonte. Nel diario e nella libreria si possono escludere allergeni o tracce e filtrare calorie, proteine, carboidrati e grassi per 100 g; da due o più risultati selezionati si apre un confronto affiancato di calorie, macro, allergeni e punteggi. Ricerca e confronto non modificano l’archivio.
- La ricerca bibliografica usa **PubMed/NCBI E-utilities** e mostra citazioni identificabili (PMID, rivista, anno, DOI quando disponibile). I riferimenti possono essere salvati nella libreria interna.
- **CREA AlimentiNUTrizione** resta la fonte italiana di riferimento da consultare; i dati non vengono copiati in blocco perché le condizioni di riproduzione richiedono chiara attribuzione.
- I risultati importati e gli alimenti manuali sono marcati come da verificare. I dati dimostrativi non sono certificati né attribuiti a CREA/BDA. Verificare sempre forma cruda/cotta, unità, parte edibile e fonte prima di comporre un piano.

## API endpoint

### Autenticazione
- `POST /api/login` — login coach/atleta
- `POST /api/logout` — logout
- `GET /api/login-info` — info login (versione, stato archivio)
- `POST /api/passkeys/login/options` · `POST /api/passkeys/login` — accesso con passkey (senza sessione); la sfida la emette il server e vale una volta sola
- `GET /api/passkeys` · `POST /api/passkeys/options` · `/register` · `/remove` — gestione delle proprie passkey (staff; serve la password attuale)
- `GET /api/license` · `/api/ping` · `/api/terms` · `/api/theme` — rotte pubbliche, in `routes/public.js`: nessuna legge l'archivio

### Stato e atleti
- `GET /api/state` — stato completo (richiede sessione); con `If-None-Match` risponde 304 se non è cambiato
- `POST /api/athlete` — crea/modifica atleta
- `POST /api/athlete/delete` — elimina atleta
- `POST /api/athlete/password` — modifica password atleta

### Alimentazione
- `GET /api/foods/search` — ricerca alimenti (Open Food Facts)
- `GET /api/barcode?code=...` — lookup barcode (Open Food Facts; tracce, additivi, ingredienti, Nutri-Score, NOVA e Green-Score quando presenti, con fonte e link al prodotto)
- `POST /api/food-log` — registra pasto
- `GET /api/food-log` — diario alimentare
- `GET /api/diary-export?month=AAAA-MM` — esporta il diario del mese in CSV (atleta)
- `GET /api/weights-export?from=AAAA-MM-GG&to=AAAA-MM-GG` — esporta i check-in del periodo in CSV (atleta)
- `GET /api/athletes-export` — esporta l’elenco atleti in CSV (coach e amministrazione): utente, nome, gruppo, peso, ultimo check-in e aderenza degli ultimi sette giorni; senza atleti `404` («niente da esportare»)
- `POST /api/hydration` — registra idratazione

### Condivisione (bozze da verificare)
- `GET /api/share-drafts` — le proprie bozze da verificare (l'amministratore tutte)
- `POST /api/share-drafts` — crea una bozza da verificare (nota, ricetta o alimento) dal testo condiviso
- `POST /api/share-drafts/confirm` — conferma la propria bozza (già confermata: `409`)
- `POST /api/share-drafts/discard` — scarta la propria bozza

### Ricette
- `GET /api/recipes` — lista ricette
- `POST /api/recipes` — crea ricetta
- `PUT /api/recipes/:id` — modifica ricetta
- `DELETE /api/recipes/:id` — elimina ricetta
- `POST /api/recipes/import-link` — legge l'indirizzo https di una pagina di ricetta e restituisce una bozza (nome, porzioni, ingredienti con grammature stimate, procedimento, immagine, possibili allergeni) senza salvare: la ricetta entra solo dopo la conferma con `POST /api/recipes`. Solo siti pubblici in https, niente indirizzi IP o reti private, redirect seguiti a mano, tetto di 2 MB e 10 secondi; errori `400` indirizzo, `403` per il coach, `413` troppo grande, `422` senza ricetta strutturata, `502` pagina non raggiungibile
- `POST /api/ai/recipe` — da una foto di una ricetta o di un piatto propone una bozza di ricetta (nome, porzioni, ingredienti con grammature, procedimento e stima nutrizionale) usando la chiave personale di chi la chiede: atleta o chi ha la nutrizione (`403 ai-recipe-role` al coach), tetto di 40 proposte l'ora, foto non conservata sul server e nessuna ricetta salvata; solo «Salva ricetta» scrive nel ricettario con `estimated: true`, e i valori stimati restano marcati da verificare

### Race fueling
- `POST /api/race-fuel` — calcolatore race fueling

### Analytics
- `GET /api/analytics` — dashboard analytics per atleta

### Obiettivo peso
- `GET /api/weight-goal` — obiettivo peso attuale
- `POST /api/weight-goal` — imposta obiettivo peso

### Periodizzazione carboidrati
- `GET /api/carb-periodization` — stato periodizzazione
- `POST /api/carb-periodization` — imposta periodizzazione
- `POST /api/carb-periodization/calculate` — calcola macros dinamici per carico

### Piano dinamico
- `GET /api/dynamic-plan` — piano giornaliero con macros dinamici

### Gamification
- `GET /api/achievements` — lista achievement
- `GET /api/streak` — streak attuale

### Integrazioni
- `GET /api/strava/auth-url` + `GET /api/strava/callback` — collegamento Strava (OAuth)
- `POST /api/strava/sync` — sincronizza le attività Strava nell'archivio condiviso (atleta)
- `GET /api/strava/activities` — attività recenti Strava, senza importarle
- `POST /api/strava/disconnect` — disconnetti Strava
- `POST /api/intervals/connect` / `POST /api/intervals/disconnect` — collega/disconnetti Intervals.icu
- `POST /api/intervals/sync` — sincronizza le attività Intervals.icu nell'archivio condiviso (atleta)
- `POST /api/activities/review` — decisione del coach su un'attività (`keep` o `adapt`)
- `POST /api/activities/fix` — esclude dai calcoli i picchi sospetti di FC o GPS di un'attività (`action: 'exclude'`) o annulla la correzione ripristinando i valori originali (`action: 'undo'`): atleta sulle proprie attività, coach o amministratore su quelle dell'atleta
- `GET /api/activities/weather` — meteo e vento al momento dell'attività con traccia GPS (fonte pubblica Open-Meteo): coordinate arrotondate, data e ora di inizio, nessun dato di salute inviato; `available: false` con il motivo se mancano traccia o data
- `POST /api/upload-activity` — upload file FIT/TCX/CSV (atleta)
- `POST /api/integrations/disconnect` — disconnetti provider
- `POST /api/connections/authorize` · `POST /api/connections/sync` · `POST /api/connections/revoke` — collegamento, sincronizzazione e revoca dei servizi di allenamento (Strava, Garmin, Polar, COROS, WHOOP, Open Health Sync); con l’istanza Open Health Sync condivisa basta il consenso, senza URL né chiave
- `GET /api/connections/catalog` — catalogo delle integrazioni disponibili per lo staff: quali sono pronte sul server, quali vivono sull’istanza condivisa e quali chiedono la chiave personale dell’atleta, senza segreti
- `POST /api/connections/openhealthsync/webhook` · `POST /api/connections/openhealthsync/hook` — salva il segreto o registra il webhook su Open Health Sync; l’endpoint pubblico verifica la firma Standard Webhooks, deduplica su `webhook-id` e avvia la sincronizzazione
- `POST /api/mcp` — server MCP per assistenti e partner: ogni accesso ha solo gli scope scelti dall'atleta (letture di piano, diario, check-in, attività, test, calendario, ricette, piano gara approvato e recupero con prontezza e ciclo con il consenso ai dati di salute; richieste di scrittura), si revoca subito e il token si vede una sola volta. Le scritture entrano solo dopo la conferma dell'atleta e il registro dice chi l'ha chiesta; gli strumenti di scrittura accettano `idempotencyKey` o `Idempotency-Key` per non duplicare un ritentativo; dettagli in `Docs/API.md` e `openapi.json`
- `GET /.well-known/oauth-protected-resource`, `GET /.well-known/oauth-authorization-server`, `POST /oauth/register`, `GET /oauth/authorize`, `POST /oauth/authorize/consent`, `POST /oauth/token`, `POST /oauth/revoke` — **OAuth 2.1** per il server MCP: registrazione dinamica del client, PKCE S256 obbligatorio, consenso esplicito dell’atleta con gli stessi scope, scadenza di 30, 90 o 365 giorni e revoca; l’accesso OAuth entra nell’elenco degli accessi con gli stessi tetti di chiamate e lo stesso registro, e nessun token, codice o verifier finisce nei log né nello stato leggibile dal browser. Sul `401` di `/api/mcp` la risposta indica `WWW-Authenticate: Bearer resource_metadata="…/.well-known/oauth-protected-resource"`
- Garmin si collega con la **chiave personale dell'atleta** (Garmin Connect → Impostazioni → API personale, valida 30–365 giorni); Wahoo e TrainingPeaks non hanno un connettore aperto e si importano come file FIT/TCX/CSV

### Accessi e inviti
- `POST /api/invites` — lo staff (coach, nutrizionista, nutricoach, amministratore) crea il link: con `athleteId` per un atleta che c'è, con `name` per un atleta **nuovo**; l'invito porta anche il suo nome utente e il ruolo vero di chi l'ha creato
- `GET /api/invite/:token` · `POST /api/invite/:token` — pagina pubblica del link: dice atleta, nome utente e se il profilo è da completare (`newProfile`); il POST con `password` (e `name` alla creazione) imposta la password, crea l'accesso se mancava, chiude gli altri inviti aperti e le sessioni vecchie. Il link è monouso e nell'archivio resta solo l'impronta del token
- `GET /api/invites?athleteId=` · `POST /api/invites/revoke` — gli inviti di un atleta e la revoca

### Centro assistenza
- `GET /api/support` — FAQ filtrate per ruolo, contatti di assistenza e richieste visibili (le proprie per l'atleta, tutte per lo staff autorizzato); `409` se l'archivio non è pronto
- `PUT /api/support/contacts` — contatti di assistenza (email, telefono, link, orari, nota) impostati dal solo amministratore, con validazione
- `POST /api/support/requests` — richiesta di atleta o staff con categoria, descrizione e consenso facoltativo ai soli dati tecnici; `400` su dati non validi, `409` al limite o archivio non pronto
- `PATCH /api/support/requests` — stato `open`/`closed` cambiato dal solo staff autorizzato (`403` all'atleta, `404` se la richiesta non c'è)

### Backup
- `POST /api/backup/export` — esporta stato
- `POST /api/backup/import` — importa stato

### Health
- `GET /api/health` — stato server (versione, storage, ready, richiede sessione); per l'amministratore include anche impostazioni, sessioni, memoria e dettagli archivio

### Amministrazione (solo ruolo admin)
- `GET /api/admin/overview` — stato completo dell'installazione
- `GET /api/admin/ops-report?month=AAAA-MM` — rapporto operativo mensile in file di testo (`?format=pdf` lo rende in PDF, `application/pdf` con lo stesso contenuto e lo stesso nome file; un formato diverso da `txt` o `pdf` risponde `400`) (solo aggregati d'uso e stato di servizi, aderenza media come aggregato di salute separato, senza valori individuali né destinatari; senza dati nel mese elenca cosa manca; sola lettura, non scrive nell'archivio e non invia nulla)
- `GET /api/admin/users` — amministratore, coach e atleti con accessi e sessioni
- `GET /api/admin/sessions` · `POST /api/admin/sessions/revoke` — sessioni attive e revoca
- `GET /api/admin/settings` · `POST /api/admin/settings` — impostazioni operative
- `GET /api/admin/backups` · `POST /api/admin/backups/create` · `GET /api/admin/backups/get?id=` · `POST /api/admin/restore` — copie e ripristino (una copia **senza credenziali** si ripristina solo con `resetCredentials: true`, e la risposta dice quanti accessi ha azzerato: `409 credentials-missing` senza)
- `GET /api/admin/audit` — registro delle operazioni (`?format=csv` con `who`, `action`, `from`, `to`: file scaricabile, senza formule)
- `GET /api/admin/repairs` · `POST /api/admin/repairs` — riparazioni guidate: prima l'anteprima di cosa è rotto, poi solo quello scelto e solo con `confirm: true`; se il salvataggio non riesce l'archivio torna indietro
- `GET /api/admin/quotas` — quanto si sta usando di ogni tetto (atleti, staff, alimenti, notifiche, proposte AI), con «attenzione» all'80% e «pieno» al tetto; `maxAthletes` alza il tetto senza toccare la regola
- `GET /api/admin/system` — stato del sistema in una lettura: versione, uptime, lavoro periodico, archivio, ultima copia, email, quote, errori del client, ognuno con soglia e stato («ok», «attenzione», «guasto», «spento»), più `deliveryChecklist` (le otto voci della consegna nuova installazione, lette da ambiente e archivio senza modifiche). Le tre rotte di stato, quote e riparazioni si leggono insieme nella scheda **Sistema** del pannello, dove «Scarica riepilogo» compone al clic un file di testo con versione, data, righe dello stato (etichetta, esito, valore, soglia), quote e contatto di sicurezza, senza dati personali né segreti
- `GET /api/admin/integrity` — controllo coerenza dati: i problemi veri con il loro codice e la riga (atleta, schema, pasto). `atleta-senza-accesso` è **grave**: chi non ha accesso, o chi l'ha ricevuto dal caricamento dell'archivio **senza password** (una password inventata non la conosce nessuno: dagli un codice); `atleta-senza-password` è informativo, e dice chi non è ancora entrato
- `POST /api/admin/cleanup` — pulizia sessioni e notifiche
- `POST /api/admin/coach-password` · `POST /api/admin/admin-password` · `POST /api/admin/athlete-password`
- `POST /api/ops/reset-passwords` — recupero con `x-backup-token` e `{"confirm":"RESET"}`: password nuova, sessioni chiuse, valore restituito una sola volta; con `"email":true` manda un **link monouso** di 30 minuti (nessuna password nella posta)
- `POST /api/admin-reset` — consuma il link del recupero (`token` + `password`, almeno 10 caratteri): imposta la password nuova e chiude le sessioni
- `GET /api/admin/export` — archivio completo in JSON (senza credenziali salvo `?credentials=1`)
- `POST /api/reset` — ripristino dati dimostrativi (richiede `confirm: "RESET"`)

## Test

```bash
npm test
```

Dataset alimentare, migrazioni dello schema (v1→v18), parser di attività (TCX, CSV, FIT), unione delle attività, permessi e impostazioni, regressioni di sicurezza, salvataggio per differenza, PDF del report mensile, prodotti ed engagement.

## Ruoli e funzionalità

- **Amministratore**: pannello completo descritto sopra; può anche usare tutte le viste del coach, del nutrizionista e del nutricoach.
- **Coach**: decide il **piano di allenamento** — calendario e sedute, carico di ogni giorno, periodizzazione, obiettivo peso — con la propria scelta o con l'assistente; registra test e valutazioni; dashboard e analytics, schede atleta, attività sincronizzate con decisione "mantieni" o "adatta" il piano (senza modifiche automatiche ai pasti), gruppi con notifiche, inbox di messaggi/check-in, ricerca e libreria degli studi, esportazione backup, **inviti** (crea l'atleta nuovo, manda il link, sceglie il nome utente) e **la password dei propri atleti**. Vede tutti gli atleti dell'installazione (è una sola squadra), ma la password la imposta solo sui suoi: l'amministratore assegna l'atleta a un coach salvando `coachId`; un atleta senza coach lo prende chi fa il coach. Legge dieta e alimenti, che non decide.
- **Nutrizionista**: decide **la dieta e i dati di salute**: schemi, alimenti, ricette, base calorica, predefiniti per carico, allergeni, misure, esami, visite, infortuni e referti, test e valutazioni; applica il **menù ideale** a un giorno, alla settimana o al mese, scelto da lui o proposto dall'assistente; sceglie se la dieta segue l'allenamento o resta fissata; **invita** un atleta nuovo esattamente come il coach. Non decide il piano di allenamento e non entra in Amministrazione.
- **Nutricoach**: le due metà insieme — allenamento e dieta, test e valutazioni — senza essere limitato dalla separazione dei compiti; **invita** come gli altri ruoli dello staff; non entra in Amministrazione.
- **Separazione dei compiti** (`separationOfDuties` in Impostazioni): accesa, il coach non scrive la dieta (schemi/alimenti/ricette/base/salute) e il nutrizionista non scrive il carico di allenamento; il nutricoach, che copre i due ruoli, non è limitato. Spenta finché una sola persona copre i due ruoli.
- **Atleta**: piano personale e macros dinamici per carico, pasti e alternative, diario alimentare e idratazione, check-in strutturati (peso, energia, sonno, aderenza, note) con traguardi e progressi, messaggi con coach e nutrizionista, sport dichiarato, collegamenti Strava/Intervals.icu con sincronizzazione delle attività, import di file FIT/TCX/CSV, decisioni del coach visibili sulle proprie attività, **scarica la seduta come ZWO**, con la sua chiave Intervals.icu la manda al proprio calendario (e da lì all'orologio) e, quando il collegamento lo consente, la invia direttamente a Garmin, COROS o Suunto con esito e ultima sincronizzazione sulla seduta. Ha il **proprio assistente** (account o chiave nel suo Profilo) e propone solo il proprio allenamento.
- L'inbox e la scheda progressi mostrano i dati dei check-in senza sostituire la valutazione professionale.
- Le password atleta sono generate dal server e possono essere modificate dall'atleta o rigenerate dal coach dalla scheda atleta.

Su telefono la barra laterale è sostituita dalla navigazione in basso e dal menu **Altro**, che contiene centro assistenza, archivio e versione, backup, password ed esci.

## Limiti e responsabilità

Questo progetto è un gestionale, non un dispositivo medico né un sistema di diagnosi o prescrizione automatica. Le stime e i valori demo devono essere verificati dal professionista. Il trattamento di dati relativi alla salute richiede una valutazione privacy e basi giuridiche adeguate (inclusi informativa, consenso quando richiesto, accessi e conservazione); questo repository da solo non costituisce una certificazione GDPR.

---

## Novità 4.0.0

La piattaforma cresce in quattro direzioni, senza cambiare impianto: un processo
Node, un archivio JSON su Supabase, nessuna dipendenza npm.

| Area | Cosa c'è |
|---|---|
| **Salute** | parametri biometrici con grafici e intervalli, prontezza sulla baseline personale (HRV, FC a riposo, sonno e check-in sugli ultimi 30 giorni, componenti e dati mancanti dichiarati), esami del sangue con soglie per sesso ed età, visite con allegati e scadenze, infortuni con stato e ritorno all'attività |
| **Calendario** | viste giorno/settimana/mese, ricorrenze, conflitti, promemoria un'ora prima, avvio e sollecito per sedute lunghe e gare (solo se non segnate come fatte), riferimento al piano gara approvato, riepilogo giornaliero al coach; ogni seduta porta durata e carico, si scarica come **file ZWO** per Zwift e il rullo, ed è segnalata quando le manca qualcosa; **priorità delle gare** A (obiettivo), B (allenamento) o C (partecipazione), con le gare A in evidenza e le altre di contorno; **pianificato e svolto** (sedute e carico stimato, con scostamenti in evidenza, anche in sola lettura per l’atleta); **giornate speciali** (malattia, infortunio, ferie, viaggio, riposo o nota) che spostano dopo il periodo o sospendono le sedute coperte, con annullamento dell’operazione: l’atleta le vede in sola lettura e pasti e piano non cambiano; **invio diretto della seduta** a Garmin, COROS o Suunto quando il collegamento lo consente, con provider, esito e ultima sincronizzazione sulla seduta e senza cambiarne i dati |
| **Comunicazioni** | messaggi, promemoria e recap programmati per singolo, gruppo o tutti; coda con tentativi, stato per destinatario, registro errori, fasce di silenzio |
| **Connessioni** | OAuth 2.0 e 1.0a per Strava, Garmin, Polar, COROS, Suunto, WHOOP, FatSecret; chiavi per Edamam e Nutritionix; Slack; Open Health Sync (URL, chiave API e webhook firmato); OAuth 2.1 del server MCP per assistenti esterni; segreti cifrati AES-256-GCM |

### File nuovi

| File | Ruolo |
|---|---|
| `health.js` | parametri, infortuni, visite, import |
| `evidence.js` | evidenze PubMed legate a schemi, alimenti, ricette, protocolli gara e note |
| `blood.js` | analiti, intervalli per sesso ed età, lettura dei referti |
| `attachments.js` | allegati su Supabase Storage o su disco |
| `calendar.js` | eventi, ricorrenze, conflitti, promemoria e fasi di sedute lunghe/gare |
| `workout.js` | file ZWO di una seduta, segnalazioni e formati strutturati per Garmin, COROS e Suunto |
| `challenges.js` | sfide di gruppo: regole dichiarate, punteggio delle abitudini e classifica di soli nomi e punteggi |
| `activity-media.js` | foto e video delle attività: formati ammessi, posizione EXIF/ISO 6709, metadati pubblici e mappa schematica con traccia e punti |
| `segments.js` | segmenti personali e record sui percorsi: tratto dalla traccia GPS, confronto dei tempi sullo stesso percorso con miglior tempo, storico e heatmap delle uscite |
| `backup-kit.js` | backup indipendenti cifrati: artefatto unico con archivio, file degli allegati e configurazione di ripristino, integrità, chiavi, rotazione e ripristino QA isolato |
| `scripts/independent-backup.js` | riga di comando per creare, verificare, ruotare e ripristinare gli artefatti di `backup-kit.js` |
| `monitor.js` | monitoraggio esterno: valutazione delle sonde pubbliche e dell'esito del workflow di backup, avvisi, deduplica, messaggi senza dati personali |
| `scripts/monitor-external.js` | riga di comando del monitor esterno: controlli, notifica, stato e riepilogo del job |
| `progress-share.js` | condivisione in sola lettura dei progressi: categorie scelte, scadenza, impronta del token e sezioni filtrate |
| `progress-share-page.js`, `progress.html` | pagina pubblica della condivisione: legge il codice o il link e mostra solo le categorie scelte, senza modifiche |
| `ics.js` | feed iCalendar (RFC 5545) del calendario di un atleta |
| `client-errors.js` | errori JavaScript degli utenti, contati per firma |
| `roadmap.js` | i passi di lavoro e la prova che li chiude |
| `comms.js` | modelli, programmazione, coda, riepiloghi |
| `mailer.js` | Resend, SendGrid, Mailgun, Brevo |
| `secrets.js` | cifratura a riposo delle credenziali |
| `oauth.js` | flussi OAuth e normalizzazione delle attività |
| `mcp-oauth.js`, `oauth-login.js` | OAuth 2.1 del server MCP: registrazione client, PKCE, consenso e pagina di accesso |
| `routes/health.js`, `routes/equipment.js`, `routes/planning.js`, `routes/connections.js` | rotte raggruppate per area |
| `routes/passkeys.js`, `webauthn.js` | accesso con passkey: rotte e verifica della firma |
| `routes/public.js` | licenza, ping, condizioni, colori: le rotte senza sessione |
| `fieldcrypto.js` | cifratura dei dati sanitari a riposo |
| `extras-clinic.js`, `extras-calendar.js`, `extras-comms.js`, `extras-connections.js` | interfacce corrispondenti |

### Rotte principali aggiunte

| Metodo e percorso | A cosa serve |
|---|---|
| `GET /api/ping` | stato pubblico per i monitoraggi; fa partire il lavoro periodico come `/readyz` |
| `GET /api/challenges` · `POST /api/challenges` · `DELETE /api/challenges` | sfide di gruppo: lettura per staff e atleta (solo le sfide dei propri gruppi), creazione ed eliminazione per lo staff, regola dichiarata e classifica di soli nomi e punteggi (check-in solo con consenso ai dati di salute) |
| `GET /api/progress-shares` · `POST /api/progress-shares` · `DELETE /api/progress-shares` | condivisione in sola lettura dei progressi: solo l'atleta crea (categorie peso, diario o costanza; durata 1, 7 o 30 giorni), elenca e revoca subito; token mostrato una sola volta, in archivio solo l'impronta |
| `GET /api/progress-share/`**`<token>`** | lettura pubblica senza sessione della condivisione: solo le categorie scelte, peso solo con consenso ai dati di salute, `404` se scaduta o revocata, `405` per una scrittura |
| `POST /api/activities/media` | foto e video allegati dall’atleta a una propria attività: allegati protetti con posizione letta dal file (EXIF o metadati video), visibili solo all’atleta e al suo staff, mostrati sulla mappa e fuori dal piano alimentare |
| `GET /api/segments` · `POST /api/segments` · `DELETE /api/segments` | segmenti personali sui percorsi GPS: l’atleta crea un segmento da un tratto di una propria attività, lo elimina e confronta i tempi sullo stesso percorso (miglior tempo, storico e heatmap delle uscite); lo staff legge quelli dell’atleta, nessun altro atleta li vede e non ci sono classifiche pubbliche |
| `GET /api/ops/backup-bundle` | bundle per il backup indipendente cifrato (archivio, file degli allegati e configurazione): protetto da `x-backup-token`, usato dal workflow GitHub |
| `POST /api/ics-token` · `GET /api/ics-token` | genera, revoca o legge lo stato del feed iCalendar personale dell'atleta |
| `GET /api/me/health-consent` · `POST /api/me/health-consent` | consenso esplicito ai dati di salute (art. 9): senza, le rotte della salute rifiutano le scritture |
| `GET /api/me/hydration-reminder` · `POST /api/me/hydration-reminder` | promemoria di idratazione la sera: ora scelta e acceso/spento (solo atleta), mandato una volta al giorno se all’ora scelta l’atleta è sotto l’obiettivo |
| `GET /api/athlete/week` | foglio stampabile della settimana dell'atleta, senza dati di salute |
| `GET /api/calendar/<token>.ics` | feed iCalendar del calendario di un atleta (pubblico, protetto dal token) |
| `GET /api/channels/diagnostics` | verifica reale di email, Telegram e WhatsApp |
| `GET /api/channels/deliveries` | registro consegne notifiche in sola lettura per lo staff: ultime consegne per email, Telegram, WhatsApp e Web Push con data, esito, motivo e destinatario breve, filtri `channel` e `outcome` (`all`, `ok`, `failed`), senza testo né dati di salute |
| `GET /api/push/key` · `POST /api/push/subscribe` · `POST /api/push/unsubscribe` | avvisi ad app chiusa (Web Push): chiave pubblica VAPID, sottoscrizione del browser e revoca, legate alla persona della sessione |
| `GET /api/health/summary` | misure, misure corporee, diario del ciclo con fase e previsione, esami, visite, infortuni e foto dei progressi dell'atleta |
| `POST /api/health/metrics`, `/blood`, `/visits`, `/injuries` | inserimento e modifica |
| `POST /api/health/body-measures` · `DELETE /api/health/body-measures` | circonferenze corporee personalizzate con data, valore e unità (cm o in), con consenso ai dati di salute; trend e differenza in cm senza interpretazioni cliniche |
| `POST /api/health/cycle` · `DELETE /api/health/cycle` | diario del ciclo (mestruazioni, sintomi noti e temperatura basale 34–42 °C), una voce per data aggiornata dalla stessa data; con consenso ai dati di salute (`409 health-consent` senza, `403 health-own-athlete` su un altro atleta, `400` per dati non validi, `404` voce assente, tetto 730 voci); fase e previsione indicative senza diagnosi e senza modifiche al piano |
| `POST /api/health/attachment`, `GET /api/attachments/:id` | allegati con link firmato |
| `POST /api/health/progress-photo` | foto dei progressi con data e nota, con consenso ai dati di salute; allegato protetto visibile solo all'atleta e al suo staff |
| `GET /api/equipment` · `POST`/`PUT`/`DELETE /api/equipment` · `POST /api/equipment/service` · `POST /api/equipment/assign` | attrezzatura dell’atleta (bici, scarpe e parti con intervallo e scadenza), registro degli interventi e associazione alle attività; lo staff legge con `?athleteId=` e non scrive |
| `GET /api/calendar`, `POST/PUT/DELETE /api/calendar/events` | eventi e ricorrenze |
| `POST /api/calendar/events/done` | segna come fatta una occorrenza della seduta (l'atleta per le proprie, lo staff per conto dell'atleta) |
| `POST /api/calendar/events/skip` | salta o toglie «saltata» una sola occorrenza (l'atleta per le proprie, lo staff per conto dell'atleta) |
| `POST /api/calendar/special-days` · `POST /api/calendar/special-days/undo` | giornate speciali dello staff (malattia, infortunio, ferie, viaggio, riposo, nota): le sedute coperte si spostano dopo il periodo o si sospendono come saltate secondo la scelta, e l'operazione si annulla rimettendo le sedute com'erano; l'atleta le vede in sola lettura |
| `GET /api/calendar/workout.zwo?id=` | file ZWO della seduta, per Zwift e il rullo |
| `POST /api/calendar/intervals` | la seduta sul calendario Intervals.icu dell'atleta (stesso `uid`: ripubblicarla la aggiorna), e da lì all'orologio quando l'atleta collega il Garmin |
| `POST /api/calendar/workout/send` | invia la seduta strutturata a Garmin, COROS o Suunto quando il collegamento lo consente: registra provider, esito e ultima sincronizzazione sulla seduta senza cambiarne durata, carico o orario |
| `GET /api/coach/news` | novità degli atleti per il coach |
| `GET/POST /api/comms`, `/comms/templates`, `/comms/items`, `/comms/run` | comunicazioni e coda |
| `POST /api/comms/queue/retry` | rimette in coda un invio fallito (tentativi azzerati) e lo consegna subito |
| `GET/POST /api/notify-prefs` | canali per evento e fasce di silenzio |
| `GET /api/connections`, `POST /api/connections/authorize` | stato e avvio dei collegamenti |
| `POST /api/nutrition/keys`, `GET /api/nutrition/search` | chiavi personali e ricerca online |
| `GET /api/me/export`, `POST /api/me/erasure` | portabilità e cancellazione |

### Variabili d'ambiente nuove

`EMAIL_PROVIDER`, `SENDGRID_API_KEY`, `MAILGUN_API_KEY`, `MAILGUN_DOMAIN`,
`BREVO_API_KEY`, `FC_SECRET_KEY`, `CRON_SECRET`, `BACKUP_TOKEN`,
`STRAVA_CLIENT_ID` e `STRAVA_CLIENT_SECRET` (già presenti), `GARMIN_API_KEY`
(solo per una prova da amministratore: gli atleti usano la propria chiave),
`POLAR_CLIENT_ID`, `POLAR_CLIENT_SECRET`,
`COROS_CLIENT_ID`, `COROS_CLIENT_SECRET`, `SUUNTO_CLIENT_ID`,
`SUUNTO_CLIENT_SECRET`, `SUUNTO_SUBSCRIPTION_KEY`, `WHOOP_CLIENT_ID`,
`WHOOP_CLIENT_SECRET`, `FATSECRET_CONSUMER_KEY`,
`FATSECRET_CONSUMER_SECRET`, `EDAMAM_APP_ID`, `EDAMAM_APP_KEY`,
`NUTRITIONIX_APP_ID`, `NUTRITIONIX_APP_KEY`. Il dettaglio è in `Docs/ADMIN.md`.

### Come provarlo

1. `npm run check` e `npm test` (le suite nuove coprono salute, esami, allegati,
   calendario, comunicazioni, segreti, OAuth e i quattro fornitori email).
2. Nell'app: **Salute** → inserisci una misurazione e un referto; **Calendario**
   → crea un evento per un atleta; **Comunicazioni** → programma un messaggio e
   premi *Esegui ora*; **Canali** → *Controlla i canali*.
3. Senza `FC_SECRET_KEY` la cifratura usa una chiave derivata dalla chiave di
   servizio Supabase: i collegamenti funzionano, ma una chiave esplicita si ruota
   senza toccare il database.


### Radar dei profili (4.1.0)

`radar.js` disegna un profilo a radar con quattro preset (Endurance,
Composizione, Salute, Nutrizione). Ogni asse è normalizzato 0–100 su un
intervallo di riferimento e gli assi "invertiti" (FC a riposo, massa grassa)
premiano il valore più basso; due serie si sovrappongono per il confronto
(misurazione precedente, oppure un altro atleta per il coach) e la tabella
sotto il grafico mostra valori grezzi, punteggi e differenza.

`extras-radar.js` raccoglie i dati dell'atleta da misure, test, attività,
diario, check-in, benessere e referti, e offre la vista in **Radar** (coach) e in
**Salute** (atleta). Gli assi senza dati restano dichiarati, non inventati.


### Attività sincronizzate (4.2.0)

`routes/connections.js` contiene `syncProvider`: rinnova il token se è scaduto,
chiede al servizio le attività dall'ultima sincronizzazione (la prima volta gli
ultimi 30 giorni, poi dall'ultima meno un giorno di margine per i fusi) e le
unisce allo storico con la stessa funzione degli import manuali
(`saveSyncedActivities`). La rotta `POST /api/connections/sync` accetta
`{provider}` per un solo servizio e senza nulla sincronizza tutti quelli
collegati; risponde servizio per servizio con `ok`, `added`, `total`, `error`,
`needsReauth` e `rateLimited`.

Il timer di `server.js` chiama `runActivitySync` ogni mezz'ora (massimo sei
servizi per giro, tentativi contati in memoria perché un servizio che continua
a fallire non venga ritentato a ogni minuto). Sono inclusi tutti i servizi
collegati, **Garmin compreso**: la sua chiave personale scade, e quando il
fornitore la rifiuta il pannello chiede di ricrearla invece di ritentare.
`/api/cron/tick?sync=1` fa lo stesso lavoro per chi non può contare sul timer.
Dalla chiave personale Garmin arrivano anche Body Battery, stress, SpO2,
idratazione e, quando l’atleta lo tiene tracciato in Garmin, i dati del ciclo
mestruale: le misure giornaliere entrano nella scheda Salute con fonte `Garmin`
e data dell’ultima sincronizzazione senza sovrascrivere i valori inseriti a
mano, il ciclo compare con fonte e data quando c’è e resta vuoto quando manca,
e la revoca della chiave ferma la sincronizzazione.

WHOOP (OAuth 2.0, scope `read:recovery read:cycles read:sleep read:workout read:profile offline`)
richiede anche il **consenso ai dati di salute**: recupero, HRV, FC a riposo,
sonno, strain e allenamenti entrano nelle Misure salute con fonte `WHOOP` e la
data dell'ultima sincronizzazione, senza sovrascrivere i valori inseriti a mano;
la revoca del collegamento o del consenso ferma l'importazione e il pannello
mostra errori e stato.

Open Health Sync si collega dal Profilo → Connessioni con l’indirizzo della
propria istanza, una chiave API dell’istanza (`ohs_sk_…`) e l’eventuale utente
OHS (`external_ref` o id); il webhook firmato è facoltativo e si registra da lì
o si configura incollando il segreto `whsec_…`. Ogni mezz’ora e su richiesta
importa sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e
allenamenti con fonte `Open Health Sync`, data e data di sincronizzazione,
rispettando il consenso per sorgente e categoria di OHS e senza sovrascrivere i
valori inseriti a mano; se l’istanza non risponde il pannello lo dice e il
tentativo successivo non duplica nulla.


## Licenza

Il Programma è **proprietario**: Copyright (c) 2026 **Francesco Quadrelli**, tutti
i diritti riservati. L'uso è concesso, **non ceduto**.

- I termini completi sono in [LICENSE](LICENSE) e si leggono anche dal sito
  (`/LICENSE`) e dall'API (`GET /api/license`).
- Non è permesso copiare, distribuire, pubblicare, vendere, sublicenziare,
  creare opere derivate, riutilizzare parti in altri prodotti, rimuovere gli
  avvisi di copyright o addestrare modelli di intelligenza artificiale sul
  codice senza un accordo scritto.
- Il repository GitHub è **privato** e `package.json` ha `"private": true`: non
  può essere pubblicato per sbaglio su npm.
- Ogni risposta del server porta `X-Copyright` e `X-License`; l'interfaccia ha
  il meta `copyright` e la riga visibile «© 2026 Francesco Quadrelli».
- I **dati** degli atleti restano del titolare dell'archivio (vedi
  `PRIVACY.md`); i servizi esterni restano soggetti alle proprie condizioni.

Per un uso diverso (un altro titolare, un'azienda, un uso commerciale) serve un
accordo scritto con l'autore.


## Salvataggio e lavoro in due

Il salvataggio del coach manda **solo le voci cambiate**: il client confronta
quello che ha con la fotografia appena letta dal server (`DIFF_COLLECTIONS` in
`app.js`) e invia `collections.upsert` con la copia letta e `collections.remove`
con gli identificativi spariti. `statepatch.js` unisce per identificativo; se la
stessa voce è cambiata nel frattempo, vince il server e l'interfaccia lo dice.
Il documento intero resta accettato (una pagina vecchia, il ripristino di un
backup) e le regole di conservazione del server si applicano voce per voce.

Per vendere il servizio, cosa manca e in che ordine è in
[Docs/COMMERCIAL.md](Docs/COMMERCIAL.md).


## Affidabilità e accessi (4.11.0)

Password atleta migrate a hash senza cambiarle; reset visibile una sola volta,
revoca delle sessioni dopo cambio password, TOTP facoltativo per coach/admin.
I dati privati non sono conservati offline. Backup tecnico con `BACKUP_TOKEN`,
cifratura e prova di ripristino automatica; sonde `/readyz` e `/opsz`.
Playwright in CI copre navigazione, ruoli, pulizia del dispositivo ed errori API.
Dettagli operativi in `Docs/ADMIN.md`.

`/opsz` (4.13.0) non dipende più solo dai job pianificati di GitHub: vale il
lavoro periodico del processo oppure la sveglia esterna. Dalla 4.13.1 il backup
cifrato fuori sede è obbligatorio: entro 72 ore la sonda resta verde (soglia
tollerante per i ritardi di GitHub), oltre torna rossa anche se la copia di
ripristino nell'archivio è recente.


## Uso quotidiano (4.12.0)

Diario rapido con recenti, preferiti, porzioni e ripetizione del pasto. Inbox
coach con priorità motivate, riepilogo settimanale con decisione e prossima
azione. Piano gara condiviso con bozza/approvazione, protezione dai conflitti,
versioni e file stampabile/scaricabile. Fonti, unità e allergeni più visibili.

La copia offline è attiva da sola (si disattiva dal Diario, per account): cifrata,
tiene piano, diario, check-in, gara e profilo limitato, e sopravvive a riapertura
e sessione scaduta. La coda di scrittura tiene al massimo 100 righe per 30 giorni,
le invia una volta sola con la chiave del dispositivo e si svuota al logout. Le API
non vanno in cache del service worker.

Protocollo con cinque atleti, un coach osservatore, quattro settimane, metriche volontarie e pilota in `Docs/PILOT.md`; registro formule e fixture solo sintetiche in `Docs/FORMULE-E-SOGLIE.md` e `Docs/pilota/fixture-sintetiche-formule.json`; modello di distribuzione e decisioni richieste in `Docs/MODELLO-DISTRIBUZIONE.md`.
I risultati di persone reali e le consegne email non vengono simulati come successi.
