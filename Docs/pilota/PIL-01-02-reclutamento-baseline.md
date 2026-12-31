# PIL-01 / PIL-02 — Reclutamento, baseline e protocollo pilota 4 settimane

> Binario D (Pilota/Commerciale) · Piano 90 giorni §4.1, Epic 10
> ([PIANO-AGENTI-ULTRACOMPLETO.md](../PIANO-AGENTI-ULTRACOMPLETO.md))
> Stato: **documento pronto all'uso, nessun contatto effettuato, nessun
> partecipante reclutato, nessun consenso raccolto e nessuna sessione
> eseguita.** Integra, non sostituisce, [PILOT.md](../PILOT.md).
> La validazione delle formule è in [FORMULE-E-SOGLIE.md](../FORMULE-E-SOGLIE.md),
> con fixture **esclusivamente sintetiche** in
> [fixture-sintetiche-formule.json](fixture-sintetiche-formule.json): il codice
> e i casi di astensione sono verificati, mentre la revisione scientifica e
> professionale resta **bloccata** (non eseguita, non approvata). Le fixture non
> contengono dati reali e non valgono come pilota eseguito.
> Gate di avvio con dati reali: SEC-01..12 chiusa in revisione, PRIV-01
> approvata da proprietario/consulente, staging/backup/restore provati
> (vedi [PRIV-01-gap-pre-pilota.md](PRIV-01-gap-pre-pilota.md) e
> [STATO.md](STATO.md)). Finché i gate non sono verdi: solo preparazione,
> nessun invio, nessun dato reale.

## 1. Obiettivo e forma del pilota

Verificare con persone reali, in 4 settimane, se Fuel Coach riduce il lavoro
di coordinamento coach+nutrizionista e rende eseguibile il piano quotidiano
dell'atleta endurance, senza problemi critici di dati/permessi.

- **Composizione del pilota:** **1 coach osservatore** (obbligatorio),
  **5 atleti** (minimo 5 attivi; reclutare 6–7 come riserva per proteggere il
  minimo da un abbandono), **4 settimane**. Per la validazione delle formule e
  del piano è richiesto **1 nutrizionista o nutricoach di riferimento**
  (preferita la coppia coach+nutrizionista separata; il nutricoach singolo è il
  piano B e va dichiarato nel rapporto; il coach osservatore può coincidere col
  nutricoach solo se qualificato come tale e dichiarato). Senza la revisione
  registrata del professionista le formule restano non validate.
- **Installazione:** dedicata al pilota (un solo studio), separata da
  produzione dimostrativa; account creati dallo staff, atleti su invito.
- **Finestra di piano:** 27/01–23/02/2027 (fase 4 del piano), baseline
  settimana 0 nella settimana precedente. Le date slittano se i gate non
  sono verdi: non si comprime la baseline.
- **Responsabilità professionali (D-01, confermata 15/12/2026):** il coach
  approva il piano gara e scrive la decisione settimanale; il nutrizionista
  propone/commenta in bozza e scrive la nota nutrizionale; nutricoach e
  amministratore coprono il ruolo coach. Il pilota deve esercitare proprio
  questa separazione, non aggirarla.

## 2. Criteri di inclusione / esclusione

### Coach (1, obbligatorio)
Inclusione: segue attivamente ≥8 atleti endurance (ciclismo/corsa/triathlon);
usa oggi almeno uno strumento digitale per allenamenti o comunicazione
(TrainingPeaks/Intervals.icu/Strava/fogli/chat); disponibilità dichiarata di
~2 ore/settimana per il pilota; almeno 5 suoi atleti candidabili; accetta
interviste e misurazione dei tempi.
Esclusione: nessun atleta disponibile nelle 4 settimane; chiede funzioni
fuori perimetro come condizione (app nativa, alert su device, integrazioni
non provate); conflitto di interessi dichiarato con un competitor diretto.

### Nutrizionista / nutricoach (1, obbligatorio)
Inclusione: professionista qualificato che già collabora col coach o con
almeno parte degli atleti; lavora su piani alimentari per endurance;
disponibilità ~1,5 ore/settimana; accetta la separazione D-01 (propone,
non approva gara/decisione).
Esclusione: intende usare il pilota per diagnosi/terapia a distanza fuori
dal proprio ambito; non accetta registrazione di proposte/note attribuite.

### Atleti (5, con riserve 6–7)
Inclusione: maggiorenni; seguiti dal coach pilota; ≥3 sedute endurance a
settimana programmate nelle 4 settimane; smartphone personale (iOS o
Android, registrare modello/browser); almeno una seduta lunga o gara/
simulazione nelle 4 settimane per almeno 3 dei 5 (PIL-05); consenso
informato firmato (sezione 6) e consenso informato alla revisione
(sezione 6.1).
Esclusione: minori; incapacità di comprendere l'informativa o di firmare il
consenso; condizioni cliniche che richiedono supervisione medica specifica non
coperta dai professionisti coinvolti (decide il nutrizionista/coach, non il
software); impossibilità di usare lo smartphone quotidianamente;
partecipazione simultanea a un altro studio alimentare che contaminerebbe le
misure (registrare, non escludere automaticamente).

### Regole di composizione
- Reclutare **6–7 atleti** per proteggere il minimo di 5 attivi da un
  abbandono; il rapporto dichiara reclutati/attivi/completanti.
- Mix desiderato: almeno 2 atleti con diario alimentare abituale e 2 senza;
  almeno 1 atleta "difficile" (viaggi, turni, scarsa confidenza digitale).
- Nessun atleta è reclutato direttamente da Fuel Coach: l'invito passa dal
  coach, per non bypassare la relazione professionale.

## 3. Ruoli e responsabilità

| Ruolo | Responsabilità nel pilota | Non fa |
|---|---|---|
| Proprietario (Filippo) | Decisioni D-02..D-05, gate, approvazione documenti privacy, rapporto finale continue/correct/stop | Non contatta atleti al posto del coach |
| Coordinatore pilota (binario D) | Reclutamento, baseline, cadenza, registro, metriche, interviste | Non modifica codice/permessi |
| Coach pilota | Invita atleti, approva gara, decisione settimanale, feedback tempi | Non scrive dieta/salute se separazione attiva |
| Nutrizionista/nutricoach | Proposte, nota nutrizionale, schemi, feedback clinico-organizzativo | Non approva gara/decisione (D-01) |
| Atleta | Diario, check-in, messaggi, feedback usabilità | Non condivide credenziali |
| Supporto tecnico (binari A/C) | Incidenti, backup, sync/notifiche, con tempi dichiarati | Non accede a dati sanitari oltre il necessario |
| Consulente privacy/legale | Revisione PRIV-01 prima del via | — |

Ogni accesso di supporto a dati reali va registrato (chi, quando, perché)
nel registro pilota, sezione incidenti.

## 4. Script di outreach (da usare solo dopo gate e approvazione proprietario)

Regole: nessun invio automatico; messaggi personalizzati dal proprietario o
dal coordinatore; niente claim di superiorità, niente prezzi come promessa,
niente urgenza artificiale; una sola follow-up (sezione 4.3), poi stop.

### 4.1 Breve (chat/DM, ~80 parole)
> Ciao [nome], sto preparando un pilota di 4 settimane di Fuel Coach, uno
> strumento italiano pensato per coppie coach+nutrizionista endurance:
> piano quotidiano, diario rapido, piano gara con approvazioni separate.
> Cerco un coach con almeno 5 atleti disponibili a provarlo e a dirmi con
> franchezza cosa non funziona. Nessun costo, nessun impegno successivo,
> dati trattati con informativa dedicata. Ti va una call di 20 minuti per
> capire se ha senso per te?

### 4.2 Lungo (email)
Oggetto: Pilota 4 settimane Fuel Coach — coach + nutrizionista endurance

> Ciao [nome],
>
> [riga personale: come ci si conosce / perché proprio lui/lei]
>
> Sto costruendo Fuel Coach, piattaforma per coach, nutrizionisti e atleti
> endurance in cui responsabilità e approvazioni restano separate e
> visibili: il coach approva piano gara e decisione settimanale, il
> nutrizionista propone e annota, l'atleta vede una sola versione operativa
> del piano di oggi.
>
> Prima di venderlo voglio provarlo sul campo: **un pilota di 4 settimane**
> con 1 coach, 1 nutrizionista (o nutricoach) e almeno 5 atleti, con
> baseline iniziale, check brevi lunedì/mercoledì/venerdì e intervista
> finale. Misuriamo tempi reali (diario, cambio carico → piano, minuti
> staff/atleta/settimana) e raccogliamo critiche, non testimonianze
> obbligate.
>
> Cosa chiedo: ~2 ore a settimana per te, onboarding osservato degli
> atleti, feedback onesto. Cosa offro: installazione dedicata gratuita per
> il pilota, supporto diretto, rapporto finale condiviso, nessuna
> conversione automatica a pagamento e possibilità di uscire in qualsiasi
> momento con export dei dati.
>
> Dati e privacy: informativa e consensi dedicati prima di qualsiasi dato
> reale; nessun uso commerciale delle tue informazioni senza consenso
> separato.
>
> Se ti interessa, fissiamo 20 minuti di call conoscitiva senza impegno.
> Se non è il momento, nessun problema: dimmelo pure e non insisto.
>
> [firma, contatto]

### 4.3 Follow-up (uno solo, dopo 5–7 giorni)
> Ciao [nome], ti ricontatto una sola volta sul pilota Fuel Coach di
> 4 settimane: se i tempi non tornano o non è una priorità, chiudo qui
> senza problemi. Se invece vuoi capire meglio impegno e misure, ti mando
> una pagina di sintesi o fissiamo 20 minuti.

### 4.4 Risposte tipo a obiezioni in outreach
- "Uso già TrainingPeaks/FoodCoach" → "Il pilota non chiede di sostituire
  tutto: misura se il coordinamento coach-nutrizionista-atleta migliora.
  Le integrazioni promesse sono solo quelle provate; le altre le dichiariamo."
- "Non ho tempo" → "È un criterio di esclusione onesto: senza ~2 ore a
  settimana i dati non varrebbero. Ti ricontatto per la coorte successiva
  solo se vuoi."
- "Quanto costa dopo?" → "Il prezzo founding è in definizione e sarà
  testato apertamente; il pilota è gratuito e senza conversione automatica."

## 5. Scheda di qualificazione (call 20 minuti)

Da compilare per ogni candidato coach/studio; nessun dato sanitario.

1. Nome studio/ruolo, città, anni di attività: ___
2. Atleti attivi endurance: ___ (ciclismo/corsa/triathlon: ___)
3. Collabora con nutrizionista? Chi decide cosa oggi? ___
4. Strumenti attuali (allenamento/dieta/chat/diario): ___
5. Dolore principale di coordinamento (parole sue): ___
6. Minuti/settimana stimati per atleta su dieta/comunicazione: ___
7. Atleti candidabili ≥5? Seduta lunga/gara nel periodo? ___
8. Smartphone/browser prevalenti degli atleti: ___
9. Disponibilità 2 h/settimana + interviste: sì/no
10. Aspettative e condizioni irrinunciabili: ___
11. Esito: idoneo / idoneo con riserva / non idoneo (motivo): ___
12. Prossimo passo concordato e data: ___

Punteggio rapido (0–2 ciascuno): atleti disponibili, coppia professionale,
dolore di coordinamento, disponibilità tempo, finestra gara. Soglia di
proposta pilota: ≥7/10 e nessun criterio di esclusione.

## 6. Consensi e informativa pilota (da approvare con PRIV-01)

Prima di qualsiasi dato reale, ogni partecipante riceve e accetta in modo
registrato (data, versione documento, canale):

1. **Informativa pilota**: chi tratta i dati e con quale ruolo GDPR
   (titolare/responsabile da definire in PRIV-01), finalità limitate al
   pilota, categorie di dati, fornitori coinvolti, conservazione, diritti
   e come esercitarli, contatto di riferimento.
2. **Consenso dati di salute** (art. 9 GDPR, esplicito e separato):
   peso, sonno, HRV/FC, esami/allegati solo se l'atleta li inserisce.
   Revocabile; la revoca blocca nuove scritture sanitarie secondo policy.
3. **Consenso AI** (separato, opzionale): quali dati escono verso il
   provider scelto, con quale chiave, retention/training del provider,
   approvazione umana sempre. Senza consenso: AI disattivata per l'atleta.
4. **Consenso notifiche/canali** (separato per canale: email, Telegram,
   eventuale push/WhatsApp): contenuti minimi, fasce di silenzio,
   disiscrizione. Nessun contenuto clinico nelle notifiche.
5. **Consenso integrazioni** (separato per servizio: Strava, Intervals.icu,
   ecc.): dati letti/scritti, revoca e cancellazione token.
6. **Consenso registrazione/osservazione** sessioni usabilità (separato,
   opzionale): note, eventuale schermo; mai dati sanitari registrati senza
   necessità.
7. **Uso citazioni/rapporto**: anonimo di default; citazioni attribuite o
   caso studio solo con consenso scritto separato a fine pilota.

Modello di registrazione consenso: partecipante (codice, non nome nel
registro condiviso), tipo consenso, versione informativa, data/ora, esito,
revoca (data/effetti). Lo staff non può accettare consensi al posto
dell'atleta.

### 6.1 Consenso informato alla revisione (bozza da approvare)

Oltre ai consensi per i dati, prima di qualsiasi revisione o analisi dei dati
del pilota si raccoglie un **consenso informato alla revisione** con testo
leggibile e verbale/spiegazione orale. Stato: **bozza**, non approvata da
consulente privacy/legale e non ancora raccolta da nessun partecipante.

Contenuti minimi del consenso alla revisione:
- chi revisiona (coach osservatore, professionista di riferimento, supporto
  tecnico) e con quali ruoli; accesso solo ai dati necessari e con codice
  pseudonimo;
- finalità: verificare formule, soglie, piano quotidiano, usabilità e
  coordinamento del pilota; non è una sperimentazione clinica, non produce
  diagnosi né terapia;
- quali dati sono revisionati: dati d'uso separati dai dati di salute;
  eventuali dati di salute solo con consenso art. 9 separato e revocabile;
- possibilità di rivedere le note, correggere errori, ritirare il consenso e
  chiedere la cancellazione secondo la retention concordata;
- che i risultati nel rapporto finale sono aggregati o pseudonimi e che
  citazioni attribuite richiedono consenso scritto separato;
- data, versione del testo, canale di raccolta, firma o accettazione
  registrata; lo staff non accetta al posto dell'atleta. La revoca blocca
  nuove revisioni e si applica secondo PRIV-01.

Nessun consenso è stato firmato o raccolto: il testo va approvato con PRIV-01
prima del via.

## 7. Baseline settimana 0 (PIL-02, prima dell'uso)

Obiettivo: numeri "prima" scritti e firmati dal coach, così il confronto di
settimana 4 non è un ricordo.

### 7.1 Intervista coach + nutrizionista (45 min)
- Strumenti attuali e dove vive ciascuna informazione (allenamento, dieta,
  diario, gara, salute, messaggi).
- Ultimo cambio carico gestito: passi, minuti, chi ha avvisato chi, errori.
- Ultimo piano gara: come è stato preparato, approvato, comunicato, rivisto.
- Minuti staff/atleta/settimana per: piani, aggiustamenti, messaggi,
  inseguimento diario, gara. (Stima dichiarata + una settimana di
  auto-registrazione semplificata se possibile.)
- Dolori ordinati (top 3) e cosa significherebbe "pilota riuscito".
- Aspettative esplicite e timori; disponibilità a pagare a fine pilota
  (solo come ipotesi da ritestare, vedi COM-01).

### 7.2 Intervista atleta (15 min ciascuno, o questionario + call breve)
- Come riceve oggi indicazioni del giorno e piano gara; dove si perde.
- Diario attuale: strumento, frequenza, tempo percepito per registrare.
- Cosa fa quando carico/pasto cambiano all'ultimo momento.
- Smartphone, browser, confidenza digitale (1–5), canali preferiti.

### 7.3 Misure baseline da registrare
| Misura | Come | Valore baseline |
|---|---|---|
| Minuti staff/atleta/settimana | intervista + auto-registro 1 settimana | ___ |
| Tempo cambio carico → indicazioni aggiornate all'atleta | ultimo caso reale ricostruito | ___ |
| Tempo registrazione pasto (strumento attuale) | osservazione o auto-cronometro, 3 pasti | ___ |
| Chiarezza piano del giorno (atleti, 1–5) | questionario | ___ |
| Messaggi di chiarimento/settimana | stima coach + conteggio chat | ___ |
| Errori/duplicati recenti | racconto + esempi | ___ |

### 7.4 Setup settimana 0 (checklist)
- [ ] Gate verdi: SEC in revisione chiusa, PRIV-01 approvata, staging/
      installazione pilota, backup esterno + restore isolato provato,
      monitoraggio con avviso ricevuto.
- [ ] Account staff/atleti creati, ruoli verificati (incluso divieto D-01
      per il nutrizionista), MFA staff attiva.
- [ ] Informativa e consensi raccolti (sezione 6), registro aggiornato.
- [ ] Canale di supporto dichiarato (indirizzo, orari, tempi di risposta
      pilota) e canale incidenti.
- [ ] Dati iniziali inseriti/migrati con verifica a campione col coach.
- [ ] Sessione onboarding osservata pianificata (PIL-03: primo pasto e
      check-in, obiettivo ≥4/5 atleti senza assistenza).

### 7.5 Onboarding osservato dei 5 atleti

Onboarding individuale di 20–30 minuti, con registro per codice (A1..A5) e
senza dati sanitari nel repository. Ordine delle attività:
1. Benvenuto, canale di supporto e tempi di risposta dichiarati; verifica del
   consenso informato e del consenso alla revisione (sezione 6 e 6.1).
2. Profilo, obiettivo, preferenze e allergeni dichiarati; peso e dati
   facoltativi solo con consenso salute; verifica unità (kg, cm, ml, minuti).
3. Lettura delle indicazioni del giorno e spiegazione a voce; primo pasto
   cronometrato (obiettivo mediana sotto 30 s in condizioni reali), ricerca,
   preferiti e «come ieri».
4. Check-in, idratazione, coda offline (attivazione consapevole, registrazione
   senza rete, stato in attesa, sincronizzazione) e messaggio al coach.
5. Piano gara: bozza, approvazione del coach, lettura del piano carboidrati e
   dei prodotti; prova in seduta breve se possibile.
6. Domande, attriti e parole esatte dell'atleta; compilazione della scheda di
   osservazione (tempo, completamento senza aiuto, errori, richieste di aiuto,
   facilità 1–5). Segnare come esito se l'atleta completa primo pasto e
   check-in senza assistenza; l'obiettivo è almeno 4/5.

## 8. Cadenza 4 settimane

| Quando | Attività | Output |
|---|---|---|
| Lunedì | Check 15 min coach+nutrizionista: settimana, carichi, decisioni | Decisione settimanale coach + nota nutrizionale in app |
| Mercoledì | Revisione asincrona metriche/attriti (coordinatore) | Registro aggiornato, problemi classificati |
| Venerdì | Demo/prova 20 min, una priorità per la settimana dopo | Nota settimanale pilota |
| Continuo | Diario/check-in atleti, messaggi in app, incidenti | Dati uso, ticket supporto |
| Settimana 2 | Colloqui brevi atleti (10 min) | Attriti e parole esatte |
| Settimana 3–4 | Seduta lunga/gara per ≥3 atleti (PIL-05) | Pianificato vs consumato, sintomi GI, lezioni |
| Settimana 4 | Interviste finali, confronto baseline, proposta founding | Rapporto PIL-06 continue/correct/stop |

Regole: niente nuove funzioni durante il pilota salvo correzioni di
blocchi/sicurezza (registrate come intervento, perché contaminano le
misure); ogni workaround dello staff va annotato con i minuti spesi.

### 8.1 Raccolta del feedback

Il feedback si raccoglie con più canali, senza obbligare a giudizi positivi e
senza mischiare salute e usabilità:
- registrazione continua delle parole esatte e degli attriti nel registro
  pilota (codice, data, schermata, passaggio osservato, minuti spesi);
- micro-check settimanale di 5 minuti (facilità 1–5, chiarezza del piano 1–5,
  cosa ha bloccato, cosa ha funzionato, richiesta prioritaria);
- colloqui brevi in settimana 2 e interviste finali in settimana 4, con traccia
  comune (vedi sezione 7.2 e domande su tempi, errori, fiducia, proposta);
- autovalutazione volontaria dell'atleta dall'app e ticket di supporto, tenuti
  separati dai dati clinici;
- domanda di disponibilità a pagare solo con proposta concreta e senza
  trasformare il pilota in vendita.

Ogni feedback è classificato (bloccante/critico, alto, medio, basso) e
assegnato a una decisione: correzione di prodotto, spiegazione/onboarding,
workaround annotato, fuori perimetro. I reclami su sicurezza, allergeni o
dati seguono la gestione incidenti (sezione 10.1). Il rapporto finale riporta
anche i feedback negativi e i casi di abbandono.

## 9. Metriche e soglie continue / correct / stop

Metriche obbligatorie del piano (Epic 10) e soglie concordate **prima** del
via, da confermare col proprietario in settimana 0:

| Metrica | Continue | Correct | Stop |
|---|---|---|---|
| Atleti attivi (diario/check-in ≥4 giorni/sett.) | ≥4/5 per ≥3 settimane su 4 | 3/5 o attività in calo | ≤2/5 per 2 settimane |
| Diario mediano | <30 s | 30–60 s | >60 s o abbandono diario |
| Cambio carico → piano operativo | <15 min staff, stesso giorno atleta | 15–60 min | >1 giorno o indicazioni contraddittorie |
| Minuti staff/atleta/settimana vs baseline | −20% o meglio | tra −20% e +10% | >+10% sostenuto |
| Proposte (pasti/AI) accettate/modificate/rifiutate | registrate, rifiuto motivato <50% | rifiuto 50–80% | proposte ignorate o pericolose |
| Sync/notifiche/duplicati | 0 perdite, duplicati <1% | duplicati recuperabili | perdita dati o invii errati |
| Chiarezza piano (atleti) | ≥90% risposte positive | 70–89% | <70% |
| Gara pianificato vs consumato | registrato per ≥3 atleti | parziale | non eseguibile in gara |
| Soddisfazione + intenzione pagamento | coach e ≥3 atleti positivi, prezzo discusso | interesse senza impegno | rifiuto motivato da valore |
| Problemi critici aperti (dati/permessi/isolamento) | 0 | 0 critici, workaround dichiarati | ≥1 critico non risolto |

- **Continue:** soglie Continue sulle metriche chiave e zero critici →
  proposta founding e coorte successiva.
- **Correct:** valore percepito ma attriti misurabili → piano di correzione
  con una priorità, eventuale estensione 2 settimane concordata.
- **Stop:** critico di sicurezza/dati, o valore assente → chiusura ordinata,
  export/cancellazione secondo informativa, rapporto onesto dei motivi.

Le metriche di attività non provano efficacia clinica o prestativa e non
vanno presentate come tali.

### 9.1 Separazione tra dati d'uso e dati di salute

I due insiemi viaggiano separati già nel registro e nel rapporto:
- **Dati d'uso**: codici partecipante, date e orari di accesso, giorni attivi,
  pasti registrati e tempi misurati, passaggi e schermate, errori, richieste
  di aiuto, ticket di supporto, minuti dello staff, esito delle proposte. Non
  contengono valori di peso, sonno, HRV, frequenza cardiaca, referti o
  allergie.
- **Dati di salute**: peso, sonno, HRV/FC a riposo, composizione corporea,
  referti, allergie e condizioni dichiarate. Si raccolgono solo con consenso
  esplicito art. 9, con codice pseudonimo, e si analizzano per metriche
  aggregate (per esempio andamento del peso o aderenza) senza essere copiati
  nel registro d'uso.
- Se un dato d'uso deve essere incrociato con un dato di salute (per esempio
  peso e aderenza), l'incrocio avviene con codice, in un foglio separato,
  minimizzando i campi e senza nomi. Nel rapporto finale non compaiono valori
  sanitari individuali senza consenso; i numeri sono aggregati o pseudonimi.
- Accessi: il supporto tecnico vede i dati d'uso e solo i dati di salute
  necessari, con registrazione di chi/quando/perché; il coach osservatore e il
  professionista di riferimento vedono solo ciò che serve al pilota.

### 9.2 Pseudonimizzazione e cancellazione

- **Codici**: C1 coach osservatore, N1 professionista di riferimento,
  A1..A7 atleti (A1..A5 coorte, A6..A7 riserve), P1 proprietario, S1 supporto.
  La chiave codici→identità resta fuori dal repository, presso il titolare o
  sul canale concordato, con accesso limitato e registrato.
- **Nel repository e nei documenti** entrano solo codici, aggregati e testi
  senza nome, email, telefono, indirizzo, screenshot con dati reali o misure
  riconoscibili. Le fixture in Git sono sintetiche (`SYN-…`), non codici di
  persone reali.
- **Cancellazione**: su richiesta dell'atleta o a fine pilota si eseguono
  export leggibile e cancellazione secondo PRIV-01, includendo allegati,
  token e integrazioni; si verifica l'esito e si annota nel registro
  (data, codice, cosa cancellato, residui dichiarati come backup rotanti).
  La cancellazione non riscrive retroattivamente i backup già esportati: il
  limite va detto in informativa. I dati aggregati già anonimizzati nel
  rapporto restano solo se previsto dall'informativa e dal consenso.

## 10. Rischi e abbandono

| Rischio | Segnale precoce | Mitigazione / risposta |
|---|---|---|
| Atleta abbandona | 3 giorni senza diario | Messaggio del coach (non marketing), intervista uscita 10 min, motivo classificato |
| Coach sovraccarico | Decisioni saltate, check rimandati | Ridurre perimetro (meno atleti attivi), mai chiedere lavoro invisibile non registrato |
| Dati sanitari eccessivi | Allegati non necessari | Promemoria minimizzazione, revisione consensi |
| Notifiche non arrivano | Atleti non vedono cambi | Canale di riserva dichiarato, registrare come difetto prodotto |
| Conflitto ruoli D-01 | Nutrizionista bloccato su approvazioni | Spiegazione onboarding; raccogliere come evidenza, non aggirare i permessi |
| Incidente dati/permessi | Accesso errato, perdita | Stop immediato funzioni interessate, procedura breach PRIV-01, comunicazione trasparente |
| Aspettative competitor | Richieste app nativa/integrazioni non provate | Registro richieste, nessuna promessa in pilota |

Uscita partecipante: in qualsiasi momento, senza penali; export dei propri
dati e cancellazione secondo retention PRIV-01; intervista di uscita
facoltativa; i dati già aggregati anonimi nel rapporto restano solo se
l'informativa lo prevede.

### 10.1 Gestione degli incidenti

Un incidente è un evento che tocca dati, permessi, sicurezza, salute,
allergeni o la continuità del pilota. Procedura minima, scritta nel registro:
1. **Rilevazione e contenimento** immediati: chi lo rileva lo annota con data,
   ora, codice partecipante, gravità e descrizione; per dati/permessi si
   fermano le funzioni interessate e si revocano sessioni/token se serve.
2. **Classificazione**:
   - *critico*: perdita o accesso non autorizzato a dati, isolamento tra
     atleti, consenso mancante, errore allergene o salute con rischio;
   - *alto*: piano o gara non disponibili, sincronizzazione bloccata, invio
     errato, dato clinico mostrato alla persona sbagliata;
   - *medio*: attrito ripetibile con workaround dichiarato;
   - *basso*: difetto cosmetico o richiesta di chiarimento.
3. **Azione e responsabile**: correzione, workaround con minuti spesi, canale
   di comunicazione e tempi di risposta dichiarati; ogni accesso di supporto a
   dati reali è registrato (chi, quando, perché).
4. **Incidenti privacy/sicurezza**: applicare la procedura breach di PRIV-01
   (valutazione del rischio, registro violazioni, notifica Garante entro 72 ore
   se ricorrono i presupposti, comunicazione agli interessati se rischio
   elevato, post-mortem e misure correttive).
5. **Chiusura**: verifica con la persona o con QA, esito nel registro e nel
   rapporto finale; un critico non chiuso è soglia di stop (sezione 9).
Nessun incidente reale è stato registrato: il registro è un template.

## 11. Template registro pilota (senza dati reali in Git)

Il registro operativo vive fuori dal repository (canale concordato col
titolare); in Git resta solo il template:
[template-registro-pilota.md](template-registro-pilota.md). Codici
partecipante (C1, N1, A1..A7), mai nomi, email, dati sanitari o screenshot
con dati reali nel repository.

### 11.1 Modello di rapporto finale (bozza)

Il rapporto finale del pilota si scrive solo con dati reali raccolti e
verificati; finché il pilota non è eseguito resta un modello. Struttura
minima:
1. **Sintesi per il titolare** (max 1 pagina): decisione proposta
   continua/correggi/ferma, numeri chiave, rischi e limiti.
2. **Partecipanti e flusso**: reclutati, attivi, completanti, abbandoni e
   motivi, codici (mai nomi), ruoli e versioni dei consensi; scostamenti dal
   protocollo.
3. **Metriche e baseline**: tabella confronto settimana 0 vs settimana 4 per
   atleti attivi (obiettivo 4/5), mediana registrazione pasto (obiettivo <30 s),
   minuti staff/atleta/settimana e riduzione del tempo operativo del coach,
   cambio carico→piano, proposte accettate/modificate/rifiutate, errori
   sync/notifiche, chiarezza piano, soddisfazione e intenzione pagamento.
   Separare i numeri d'uso da quelli di salute.
4. **Esperienza e feedback**: parole esatte, attriti ricorrenti, casi risolti
   con workaround, feedback negativi e abbandoni; nessuna citazione attribuita
   senza consenso.
5. **Incidenti e sicurezza**: elenco per gravità, esito, tempi, accessi di
   supporto e eventuali violazioni privacy.
6. **Validazione delle formule**: cosa è stato verificato con fixture
   sintetiche, cosa ha richiesto revisione professionale, contraddizioni
   aperte (D-01–D-12) e decisioni prese; nessuna dichiarazione di efficacia
   clinica o prestativa.
7. **Decisione e appendici**: continua/correggi/ferma con motivazione,
   versioni di informativa/consensi, registro pseudonimizzato, piano di
   correzione e conservazione/cancellazione. Firma del titolare e, per le
   parti di competenza, del professionista di riferimento.
Il rapporto non dichiara risultati che non hanno evidenza nel registro; se un
dato manca lo scrive.

### 11.2 Fixture sintetiche e validazione delle formule

La validazione delle formule e delle soglie è in
[FORMULE-E-SOGLIE.md](../FORMULE-E-SOGLIE.md); le fixture **esclusivamente
sintetiche** sono in [fixture-sintetiche-formule.json](fixture-sintetiche-formule.json)
e sono eseguite da `test/formula-validation.test.js`. Coprono dati completi e
incompleti, unità sbagliate, valori estremi o impossibili, allenamenti brevi,
lunghi e intensi, gara endurance multi-ora, allergeni e preferenze, timing dei
pasti, pasti rimanenti e casi di astensione. Nessun dato reale entra nelle
fixture; nessun risultato di pilota è dichiarato.

## Collegamenti
- [STATO.md](STATO.md) · [PRIV-01](PRIV-01-gap-pre-pilota.md) ·
  [BENCH-01](BENCH-01-protocollo-benchmark.md) ·
  [COM-01](COM-01-packaging-founding.md) · [PILOT.md](../PILOT.md) ·
  [DECISIONI.md](../DECISIONI.md)
