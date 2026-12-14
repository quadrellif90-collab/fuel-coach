# Fuel Coach · audit competitivo e piano di prodotto

**14 dicembre 2026 · candidato 5.65.0.** Confronto su pagine ufficiali e schede pubbliche. Le capacità dei concorrenti sono dichiarazioni documentate dai rispettivi fornitori. Le funzioni dietro abbonamento, i dati di qualità del catalogo, le licenze e le integrazioni su dispositivi fisici richiedono prove separate. Il concept visuale di Fuel Coach è originale.

## Dove è utile competere

| Prodotto | Funzioni pubblicamente documentate | Implicazione per Fuel Coach |
| --- | --- | --- |
| The Athlete’s FoodCoach | Piano quotidiano adattivo a carico, recupero, preferenze e cibo registrato. Libreria ampia, collegamenti a TrainingPeaks, Garmin, Wahoo, Strava e JOIN. Il pacchetto Team include pianificazione collettiva, chef e buffet. | Il confronto principale è sul passaggio dal lavoro dello staff al piatto di oggi. La modalità Team è un segmento distinto da validare. [Atleti](https://www.theathletesfoodcoach.com/) · [Coach e team](https://www.theathletesfoodcoach.com/coaches) |
| Fuelin | Aggiorna i target dopo variazioni dell’allenamento e ridistribuisce i pasti successivi. Inserimento rapido, testo/voce, barcode e pasti salvati. L’integrazione con assistenti include foto e conferma prima delle modifiche. | La velocità del diario dipende da riuso, correzione e conferma. L’AI ha senso quando riduce i passaggi in modo misurabile. [FAQ Fuelin](https://fuelin.com/faq) · [Fuelin per assistenti](https://fuelin.com/mcp) |
| Hexis | Periodizzazione per seduta con indicazioni per pasto, un Coach Hub con report e connessioni fra cui Garmin, TrainingPeaks, Intervals.icu, WHOOP e Apple Health. | In Fuel Coach ogni raccomandazione dovrebbe avere una motivazione breve e un’origine del carico visibile anche senza il colore. [Hexis](https://hexis.live/) |
| EatMyRide | Pianificazione da seduta o percorso, prodotti selezionabili e avvisi durante l’attività su Garmin. Confronto fra ravitaillement pianificato e consuntivo. | Il piano gara di Fuel Coach ha bisogno di continuità fra preparazione, modalità gara e revisione. L’invio a dispositivi richiede accesso del fornitore e prova fisica. [EatMyRide App Store](https://apps.apple.com/us/app/eatmyride-sports-nutrition/id1503689418) |
| Saturday | Piano carburante e idratazione per sessione; sincronizzazione con piattaforme di allenamento e, in casi previsti, inserimento del piano di alimentazione nel calendario Garmin. | Conviene ridurre a una decisione per seduta e offrire una modalità di lettura chiara prima e durante la gara. [Supporto Saturday](https://saturday.fit/support/) |

Fuel Coach ha già ruoli distinti, schemi collegati al carico, un pannello per lo staff, diario, ricette, gara, GPX, ZWO, import file, Strava e Intervals.icu, proposte AI con approvazione, export e archivio locale per sviluppo. La prima opportunità è far funzionare bene questi elementi nello stesso percorso. L'integrazione diretta con TrainingPeaks e Wahoo e gli avvisi Garmin in tempo reale restano gap. Un export o un import manuale costituiscono percorsi separati da misurare.

## Gap e chiusure previste

| Priorità | Gap | Stato Fuel Coach e azione | Accettazione end-to-end |
| --- | --- | --- | --- |
| P0 | Il nutrizionista perde il contesto dopo il cambio del carico | **Primo collegamento 5.65.0.** Gli avvisi indirizzati a nutrizionista o nutricoach appaiono in Inbox e aprono il giorno della settimana. Completare presa in carico, data precisa e stato chiuso. | Coach cambia il carico due volte, nutrizionista trova una sola richiesta attiva e vede prima/dopo, apre il giorno, conferma. L’altro atleta e i ruoli non destinatari restano fuori dal percorso. |
| P0 | L’atleta fatica a capire quale piano è operativo | Oggi e Piano già esistono. Esporre versione e provenienza della modifica, preservando il motore automatico opt-in e il flusso manuale. | Automatico mostra lo schema applicato e il motivo. Manuale mantiene il piano corrente durante la revisione e mostra l’esito dopo conferma. Giorno senza piano, errore e ripresa hanno un percorso definito. |
| P0 | App usabile con una mano e continuità nella registrazione | 5.65.0 riduce il doppio ingresso in Oggi. Unificare pasto ricorrente, preferiti, scansione, quantità e salvati nel Diario. | Almeno 4 su 5 completano il primo pasto senza assistenza entro 5 minuti. Ripetizione entro 30 secondi come obiettivo del pilota. Undo e retry senza duplicati. |
| P1 | Integrazione allenamenti frammentata | Consolidare Strava, Intervals.icu e import con ultimo aggiornamento, credenziali scadute e pulsante di ripresa. Per TrainingPeaks, Wahoo e Garmin verificare API, accesso commerciale e consenso prima di sviluppo. | Sedute pianificate e attività svolte non si duplicano. Doppi eventi, cancellazioni, fuso e perdita di collegamento hanno test. Pubblicare una matrice “diretto / file / non attivo”. |
| P1 | Gara leggibile in movimento | Conservare piano approvato, prodotti, GPX e stampa. Disegnare una vista gara essenziale con sequenza, quantità e progressione. Misurare il comportamento offline e rimandare l’integrazione con Garmin al via libera del fornitore. | Simulazione mobile con rete interrotta e fallback deliberato alla copia approvata. Verificare su telefono reale. L’atleta distingue versione approvata e bozza. |
| P1 | Catalogo e ricette con fiducia e riuso | Mettere in evidenza provenienza e versione di alimenti, porzioni da verificare, allergeni e ricette approvate. Curare un set iniziale locale. | Due fonti con unità diverse vengono riconciliate senza duplicare o alterare una creazione convalidata. Una ricetta assegnata si ritrova da Piano e Diario. |
| P1 | Dashboard coach e nutrizionista ancora dense | Riepilogo 5.65.0 già usabile. Aggiungere priorità selezionabili su scadenza, aderenza, richiesta e cambio seduta. | Verificare nomi lunghi, 200 atleti, ricerca a tastiera, filtro vuoto, stati 503 e ruolo senza diritto di scrittura. |
| P2 | Inserimento via voce o foto | Prototipo solo su dati di test, con alternativa manuale e segnalazione delle stime. Decidere dalla misurazione del tempo e degli errori. | Almeno stessa accuratezza percepita dell’inserimento manuale; revisione di alimento e porzione prima del salvataggio. |
| P2 | Team, bulk, chef e buffet | Studiare prima team-pilot. Separare le esigenze di gruppo, preparazione pasti, menu e preferenze. | Un cambio collettivo mostra impatto e conflitti, consente eccezioni individuali e si può annullare. Chef usa una vista con dati minimi. |
| P2 | Assistenti AI e automazione | Evolvere proposte con origine e versione, controllo umano e scope esplicito. Solo dopo un pilota del ciclo base valutare connettori per agenti esterni. | Le azioni cambiano solo dopo conferma, il rifiuto non modifica il piano e un ruolo esterno non vede dati oltre lo scope assegnato. |

## Brainstorming da provare con utenti

1. **Principale. Il giorno giusto.** Uno staff piccolo vive in Calendario, Inbox e scheda atleta. Il prototipo migliore è quello che apre sempre il giorno corretto con una sola azione. Osservare una modifica di carico e una di dieta, includendo il caso nutricoach.
2. **Per la gara. Sequenza da leggere.** Un campo visivo con la prossima azione e il riepilogo orario, disponibile anche da copia approvata locale. Confrontare il percorso con il PDF esistente e con un orologio soltanto quando il collegamento è disponibile.
3. **Per il diario. Aggiungi e correggi.** Ricerca, ultimo pasto, preferiti e scansione nello stesso flusso. Confrontare durata, errori di unità e ritorno dopo chiusura del browser.
4. **Per i team. Eccezioni prima del bulk.** Una vista per capire a chi manca qualcosa. Solo dopo una settimana reale, decidere se servono applicazione collettiva, export interno o vista chef.

La 5.65.0 adotta pannelli con gerarchia per compito, stato selezionato riconoscibile e azione primaria chiara. Le metriche hanno un’etichetta e un valore effettivo. Il contrasto, il focus e la leggibilità su schermo stretto sono criteri di collaudo, insieme alla coerenza delle icone. [Tendenze dashboard 2026](https://www.thisisuntapped.com/insights/dashboard-and-digital-product-trends-for-2026) · [Navigazione USWDS](https://designsystem.digital.gov/components/side-navigation/) · [WCAG 2.2](https://www.w3.org/TR/WCAG22/)

## Piano di verifica e rollout

| Area | Prove disponibili | Prove da completare |
| --- | --- | --- |
| Account e ruoli | Suite API e browser per login, consenso, invito, logout, medesima installazione, 2FA, separazione compiti, permessi negativi | Safari fisico, sessioni già esistenti, assistenza al primo accesso in QA online |
| Staff e atleta | Atleti, Inbox, recupero dal 503, diario, coda offline, gara, ricette, Salute e schede Admin. Nuova prova cambio carico → Inbox → giorno del Piano | Chiusura revisione e piano operativo visibile in Oggi dopo conferma, QA reale per tutte le sottoschede e controlli |
| Responsive e accessibilità | Chrome e WebKit, desktop/tablet/320 px, zoom simulato 200%, popup, focus e test di struttura | VoiceOver e Android fisico, zoom nativo, PWA installata e tema personalizzato dopo upgrade |
| Dati e servizi | Ripristino fixture, Node, readiness locale, regressioni dei connettori con servizi finti | Restore su progetto separato, OAuth con account di prova, notifica autorizzata, domini e stato dei collegamenti effettivi |
| Rilascio | CI sul commit candidato, pacchetto e guardie versioni | Confrontare SHA GitHub e deploy live, salute 5.65.0, smoke senza scritture, ripristino dell’immagine precedente se necessario |

Sequenza proposta: P0 e QA isolata, poi P1 in base a utilizzo reale, poi esperimenti P2. Per ogni tranche collegare PR, prove, decisione di prodotto e aggiornamento di `AGENT-HANDOFF.md`. Sviluppo e sincronizzazione sono descritti in [SVILUPPO-E-ALLINEAMENTO.md](SVILUPPO-E-ALLINEAMENTO.md).
