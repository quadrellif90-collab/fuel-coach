# BENCH-01 — Protocollo benchmark compiti vs FoodCoach / Hexis / Fuelin

> Binario D · Piano Epic 10 (BENCH-01, dipende da DAY-08 per il percorso
> quotidiano completo) e Epic 11 (COM-07 pagina comparativa onesta).
> Stato: **protocollo pronto, nessuna sessione eseguita, nessun account
> competitor creato, nessun risultato.** I prezzi/funzioni competitor citati
> nel piano sono da fonti pubbliche del 15/12/2026 e vanno riverificati il
> giorno del benchmark.

## 1. Domanda e perimetro

Quanto tempo, quanti errori e quanta assistenza richiedono gli stessi
compiti quotidiani di coach/nutrizionista/atleta endurance su Fuel Coach e
sui competitor diretti/adiacenti, a parità di scenario e dati sintetici?

- Prodotti: Fuel Coach (build candidata dichiarata), The Athlete's
  FoodCoach, Hexis, Fuelin. Saturday/EatMyRide solo se il compito gara lo
  richiede e con protocollo separato.
- Non è uno studio di efficacia clinica/prestativa né un test di
  "superiorità": misura esecuzione di compiti e limiti osservati.
- Ogni compito è classificato: completato / completato con workaround /
  non supportato / bloccato da paywall o accesso.

## 2. Regole di liceità e correttezza

1. **Account leciti:** solo account propri, trial o piani acquistati
   regolarmente; rispetto termini d'uso; niente account condivisi,
   scraping, aggiramento paywall, automazioni non consentite o dati di
   terzi. Se un piano coach richiede vendita assistita/enterprise, si
   registra "non accessibile in self-service" senza forzare l'accesso.
2. **Dati sintetici identici:** stesso atleta fittizio, stessi alimenti,
   porzioni, allenamenti e gara su tutti i prodotti; nessun dato reale o
   sanitario. Nomi/brand alimenti italiani reali solo come testo di ricerca.
3. **Nessun contatto commerciale ingannevole:** eventuali richieste demo
   dichiarano lo scopo di valutazione.
4. **Evidenze:** screenshot/video solo delle proprie sessioni e secondo
   termini del prodotto; se vietati, note cronometrate. Le evidenze grezze
   restano fuori da Git se contengono dati account; in repo solo sintesi.
5. **Trasparenza:** rapporto con data, versioni/piani, dispositivo,
   lingua, limiti; risultati negativi per Fuel Coach inclusi.

## 3. Setup identico

- Atleta sintetico: ciclista, 70 kg, FTP e soglie dichiarate uguali,
  allergia dichiarata (per test allergeni/AI), settimana tipo con
  2 sedute qualità, 1 lunga, 1 riposo, gara obiettivo domenica.
- Staff sintetico: coach e nutrizionista separati dove il prodotto lo
  prevede; se prevede un solo ruolo, registrarlo come differenza
  strutturale, non come errore.
- Dispositivi: stesso smartphone per le app/PWA, stesso browser desktop
  per le console; rete registrata; lingua italiano se disponibile,
  altrimenti dichiarata.
- Ordine prodotti ruotato tra partecipanti per ridurre apprendimento;
  compito di riscaldamento non misurato su ciascun prodotto.
- Partecipanti: minimo esplorativo 3 atleti + 2 staff (coach/nutrizionista
  o nutricoach); dichiarare esperienza pregressa con ciascun prodotto
  (novizio/utente abituale) e non mescolare i gruppi senza dirlo.

## 4. Scenari e compiti (script identico, wording neutro)

Per ogni compito: consegna letta verbatim, avvio cronometro a consegna
compresa, stop a risultato verificato o rinuncia dichiarata (cap 5 minuti
salvo gara/staff 10 minuti).

### A. Diario e barcode (atleta)
A1. Registra colazione: 80 g avena, 150 g yogurt greco, banana.
A2. Registra un prodotto confezionato tramite barcode (stesso prodotto
    fisico per tutti) e correggi la porzione a metà confezione.
A3. Ripeti il pranzo di ieri cambiando solo la porzione di pasta.
A4. Trova un alimento italiano non banale (es. piadina, bresaola,
    stracciatella) e valuta fonte/porzione proposta.
Misure extra: qualità match barcode, alimenti mancanti, correzioni.

### B. Pasti rimanenti / cambio carico (atleta + staff)
B1. A pranzo registra un pasto più abbondante del piano; mostra cosa
    cambia per merenda/cena e accetta/modifica/rifiuta la proposta.
B2. Il coach sposta la seduta qualità da oggi a domani e raddoppia la
    lunga di sabato; l'atleta deve vedere le indicazioni aggiornate.
B3. Staff: verifica chi ha proposto/approvato la modifica e annulla
    (rollback) tornando al piano precedente.
Misure extra: tempo cambio carico → piano operativo, coerenza macro,
tracciabilità approvatore, reversibilità. Se la funzione non esiste:
"non supportato" + workaround osservato, senza penalità inventate.

### C. Gara (staff + atleta)
C1. Crea piano per gara 4 h: colazione, CHO/h in gara, prodotti provati,
    idratazione, checklist.
C2. Nutrizionista propone una modifica; coach approva (o registra che il
    prodotto non distingue i ruoli).
C3. Atleta trova il piano gara offline/in modalità aereo e dichiara cosa
    fare alla prima ora.
C4. Post-gara: registra consumato vs pianificato e sintomi GI.

### D. Staff / cockpit (coach + nutrizionista)
D1. Individua tra 10 atleti sintetici chi ha saltato diario/check-in o ha
    segnali da rivedere; apri il caso peggiore.
D2. Scrivi decisione settimanale (coach) e nota nutrizionale
    (nutrizionista) per lo stesso atleta; verifica cosa vede l'atleta.
D3. Invia un messaggio all'atleta e imposta un promemoria; verifica
    canale, anteprima e disiscrizione.
D4. Esporta i dati di un atleta e simula la sua uscita dal servizio.

### E. Integrazioni e notifiche (osservazione, non forzatura)
E1. Collega (se lecito e con account sintetico) Strava/Intervals.icu o
    registra assenza/paywall; verifica cosa si sincronizza e i duplicati.
E2. Chiudi l'app, genera un cambio piano, misura se/quando arriva una
    notifica e con quale contenuto.

## 5. Misure e scheda di registrazione

Per compito e partecipante:
| Campo | Valori |
|---|---|
| Prodotto/piano/versione/dispositivo/lingua | testo |
| Esito | completato / workaround / non supportato / bloccato / rinuncia |
| Tempo (s) | cronometro, cap dichiarato |
| Errori | conteggio + tipo (navigazione, dato, interpretazione) |
| Assistenza | 0 nessuna, 1 indizio, 2 guida passo-passo |
| Facilità (1–5) e fiducia nel risultato (1–5) | auto-valutazione |
| Parole esatte / attrito principale | citazione breve |
| Evidenza | riferimento nota/screenshot consentito |

Aggregazione: mediana e intervallo per compito (non solo media), tasso
completamento senza assistenza, errori mediani; confronti appaiati per
partecipante quando possibile. Tempi dei "non supportato" non entrano nelle
mediane: si riportano a parte.

## 6. Limiti statistici e claim consentiti

- Campione piccolo e non rappresentativo: risultati **esplorativi**,
  nessuna significatività statistica dichiarata senza analisi adeguata;
  niente percentuali senza denominatore.
- Effetti apprendimento, familiarità pregressa, lingua, piano a pagamento
  e differenze di ruolo (coach-led vs atleta autonomo) sono confondenti da
  dichiarare in ogni tabella.
- Claim consentiti (COM-07): solo frasi tracciabili del tipo "in questo
  protocollo, con N partecipanti e dati sintetici, il compito X ha
  richiesto mediana T su A e T' su B; funzione Y non era disponibile nel
  piano provato il [data]".
- Claim vietati: "più veloce/migliore" in generale, superiorità clinica o
  prestativa, confronti su funzioni non provate, prezzi competitor non
  riverificati, citazioni di partecipanti senza consenso.
- Caso studio pubblico (BENCH-02) solo dopo PIL-06, con consenso e
  metodologia allegata; studio più ampio (BENCH-03) se servono claim di
  outcome.

## 7. Sequenza operativa

1. Riverifica pubblica piani/prezzi/funzioni e condizioni d'uso (data e
   fonti nel rapporto).
2. Acquisto/trial lecito account; preparazione dati sintetici identici.
3. Sessioni pilota interne (1 persona, non conteggiate) per tarare script.
4. Sessioni misurate, ordine ruotato, facilitatore neutro che non aiuta
   oltre la scala di assistenza.
5. Analisi, rapporto con tabelle/limiti, revisione claim prima di
   qualsiasi uso commerciale.
6. Input a roadmap: attriti Fuel Coach classificati P0/P1 con compito e
   evidenza, non come impressioni.

## Collegamenti
- [STATO.md](STATO.md) · [PIL-01/02](PIL-01-02-reclutamento-baseline.md) ·
  [COM-01](COM-01-packaging-founding.md) ·
  [AUDIT-COMPETITIVO.md](../AUDIT-COMPETITIVO.md)
