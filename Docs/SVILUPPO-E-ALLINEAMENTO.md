# Sviluppo offline e allineamento

## Ambienti e quando usarli

Fuel Coach ha un solo repository ufficiale e un solo sito di produzione.
Il clone ufficiale sul PC è `Desktop/fuel-coach-pubblicato`. I rami Git
servono per sviluppare e rivedere il codice. Un ramo diventa un ambiente
online quando un servizio viene configurato per distribuirne il commit.

| Dove | A cosa serve | Archivio |
| --- | --- | --- |
| [Produzione](https://fuel-coach.onrender.com) | Sito degli utenti. Render distribuisce i rilasci di `main`. | Supabase di produzione. |
| QA storico | Render QA sospeso e Supabase QA in pausa su scelta del proprietario. Le prove precedenti restano nella [PR #23](https://github.com/quadrellif90-collab/fuel-coach/pull/23). | L'app usava file temporanei. In Supabase QA erano presenti le tabelle con zero archivi, snapshot e oggetti. |
| Locale | Sviluppo, prove offline, test unitari, browser e fixture per ruolo. | File di prova nella copia di lavoro. |
| [FreeMilk](https://fuel-coach-cm1j--preview.freemilk.app) | Preview di sviluppo. Verificare il commit ed esportare il diff in una PR quando contiene lavoro da integrare. | Verificare dall'app o dal servizio. |

**Il flusso ordinario usa il clone, i rami Git e la CI.** Per
documentazione, CSS e UI verificare il candidato e, quando il comportamento
è visivo, coprire i ruoli e le larghezze interessati. Per accessi, archivi,
migrazioni e servizi usare fixture, test di integrazione e ripristino
isolato in locale o in CI. Se una prova essenziale richiede un provider
reale, descrivere nella PR il caso e l'accesso ancora necessario.

La prova di memoria con 200 atleti (`test/memory.test.js`) separa heap usato
dopo GC, memoria esterna e nativa dal solo RSS; soglie, ragioni e limiti sono
in [PROVA-MEMORIA.md](PROVA-MEMORIA.md). Per ogni rilascio registrare il commit,
l'ambiente, gli esiti e i limiti.
Dopo il deploy autorizzato, confrontare lo SHA live con `main` e verificare
salute, versione e flussi già autorizzati. Usare account di prova e recapiti
autorizzati per i test con fornitori. Le prove distruttive e i ripristini
usano copie isolate con dati sintetici.

### Riferimenti del collaudo storico

I rami `qa/fuel-coach-5.69.2` e `codex/fuel-coach-qa-backup`
identificano il deploy già collaudato e la
[prova di ripristino cifrato](https://github.com/quadrellif90-collab/fuel-coach/actions/runs/49753606886).
Sono riferimenti storici. Per le prove correnti usare il ramo di ripresa e
`node scripts/verify-backup-restore.js`.

## Avvio dal PC con dati di prova

Serve Node.js 20 o superiore, con Node 22 come riferimento del Dockerfile.
Dal checkout eseguire `npm run offline` e aprire http://127.0.0.1:18650.
Il comando stampa il percorso di `data/offline-dev/accessi-locali.json`, con
gli account locali `admin` e `coach`. Il server usa un archivio di prova
persistente sul PC, ascolta su loopback, disabilita i job periodici e parte
con un ambiente esplicito senza le credenziali dei servizi collegati.
Cambiare porta passando `FC_OFFLINE_PORT` alla sessione locale. L’app,
le fixture e la suite Node non richiedono un’installazione npm aggiuntiva.
Chromium e WebKit per Playwright vanno scaricati prima di scollegarsi.
Senza rete, le funzioni che dipendono da un provider (OAuth, ricerca
esterna, AI o consegna di messaggi) richiedono fixture o la riconnessione.

## GitHub, FreeMilk e rilascio

| Cambio | Percorso verso gli altri sistemi | Prova |
| --- | --- | --- |
| Codex o modifica offline | Commit sul ramo di lavoro, handoff nello stesso ramo, fetch quando torna Internet. Riconciliare eventuali divergenze prima del push. PR verso il ramo di destinazione | SHA locale e remoto uguali. CI sullo SHA candidato |
| FreeMilk | Recuperare il diff della preview o del commit esportato e verificarlo su un ramo di lavoro; chiarire ambiente e archivio effettivi dall’interno dell’app | SHA o snapshot identificabile, prove e handoff ripetibili |
| Render | La promozione autorizzata del commit di `main` avvia la build del servizio collegato. Per cambi da dashboard, registrare il valore pubblicabile o il nome della variabile e il riferimento alla modifica | Commit live Render, `/healthz`, esito build e verifica di ritorno alla release precedente |
| Supabase | Versionare lo schema e le migrazioni del repository. Per cambi avvenuti da dashboard, acquisire il diff autorizzato verso Git, verificarlo su una base separata e promuovere la migrazione approvata | Diff schema, cronologia migrazioni, verifica backup/restore su QA |
| Resend | Registrare stato del dominio mittente, ambiente, indirizzo autorizzato per i test e riferimenti ai segreti. Una modifica del provider torna nel registro operativo dopo verifica | Dominio verificato e prova di consegna su recapito autorizzato quando praticabile |
| Cambio di agente | Leggere `AGENTS.md` e il relativo handoff del ramo. Chi chiude una tranche registra SHA alla PR, esiti, limiti, stato dei servizi e prossimo passo | Un altro agente ripete la prova indicata con lo stesso checkout |

Il repository conserva codice, configurazioni dichiarative pubblicabili e
stato delle verifiche. Gli archivi di produzione, le sessioni e i valori
delle credenziali rimangono nel rispettivo sistema. I dati demo creati
offline restano in `data/offline-dev`. Un eventuale trasferimento di dati
reali richiede un flusso di import/export esplicito e un ambiente autorizzato.

`npm run sync:status` confronta HEAD con `main`, legge la versione
dalla sonda pubblica e, quando disponibili nell’ambiente, consulta
metadati Render, Supabase e Resend. Usa `RENDER_API_KEY`,
`SUPABASE_ACCESS_TOKEN` e `RESEND_API_KEY` solo verso il rispettivo
provider e mostra stato o conteggi. Un accesso assente o rifiutato resta
visibile nell’esito. Il comando evita deploy, migrazioni, invii, export e
modifiche ai servizi.

Il controllo Codex orario fa avanzare il clone Desktop su `main` solo
in fast-forward quando è pulito. Se emergono modifiche parallele o
scostamenti di deploy e handoff, il controllo li segnala. Il ramo di
sviluppo resta separato dal checkout `main` usato per il monitor.

Riferimenti dei fornitori.
[Render Deploys](https://render.com/docs/deploys) ·
[Supabase Branching](https://supabase.com/docs/guides/deployment/branching) ·
[Resend webhooks](https://resend.com/features/webhooks) ·
[GitHub workflow manuali](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
