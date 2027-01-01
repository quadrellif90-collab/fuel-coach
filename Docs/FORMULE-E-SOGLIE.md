# Fuel Coach — validazione delle formule e delle soglie

Registro di validazione delle formule, soglie e regole di sicurezza che guidano
fabbisogno, macronutrienti, timing dei pasti, carboidrati, idratazione, sodio,
fueling, carichi, soglie fisiologiche e suggerimenti AI. Stato: **registro
pronto e verificato sul codice con fixture sintetiche; validazione scientifica e
professionale non ancora eseguita**. Nessuna fonte scientifica è inventata e
nessuna approvazione professionale è dichiarata.

Data di riferimento: 31/12/2026 · versione 5.205.0. Le fixture sono in
[`Docs/pilota/fixture-sintetiche-formule.json`](pilota/fixture-sintetiche-formule.json)
e i controlli automatici in `test/formula-validation.test.js`. Le fixture sono
**esclusivamente sintetiche**: nessun partecipante, nessun dato sanitario reale,
nessun dato personale.

## 1. Stato dei blocchi e regola di lettura

| Ambito | Verificato adesso | Bloccato / da validare |
|---|---|---|
| Codice e soglie | Lettura diretta dei moduli, test esistenti e nuove fixture sintetiche | — |
| Fonti scientifiche | Solo razionali dichiarati nei commenti del codice; nessuna bibliografia incorporata | Revisione da responsabile scientifico/nutrizionale: **bloccata**, non eseguita |
| Validazione professionale | Casi sintetici e gestione dell'astensione documentati | Revisione registrata del responsabile nutrizionale e, dove serve, del medico: **bloccata** |
| Pilota con persone | Protocollo, consensi bozza, baseline e registro pronti | Reclutamento, consensi firmati, sessioni reali e dati reali: **non eseguiti** |
| Provider AI | Contratti, limiti e modalità di conferma verificati nel codice | Prova con provider reale, costi, lingua e consenso registrato: **non eseguita** |
| Dispositivi e integrazioni | Parser e test sintetici | Prova su dispositivi, account e fornitori reali: **non eseguita** |

**Regole di lettura.**
- «Verificato nel codice» significa che la formula o la soglia è quella scritta
  nei sorgenti e nei test del repository, non che sia valida clinicamente.
- «Bloccato» significa che manca un'evidenza esterna o una firma competente; il
  software non la dichiara e non la sostituisce.
- Le convenzioni comuni (per esempio 7700 kcal/kg, LT2 a 4,0 mmol/L, 8 g/kg di
  carboidrati nel carico gara) sono usate come razionale di prodotto e vanno
  confermate dal professionista: il codice non cita una fonte primaria.
- I valori mancanti non vengono riempiti con numeri inventati quando il modulo
  prevede un'astensione; dove un default o una stima esistono, sono indicati in
  questo documento e nelle fixture.

## 2. Fabbisogno energetico e adattamento

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Fabbisogno base `athlete.base` | Scelta manuale del coach/nutrizionista; **non** esiste una formula BMR (Mifflin, Harris-Benedict o altre) nel codice | kcal/giorno; input: `base` impostata sull'atleta | È il punto di partenza di tutti i calcoli; nessuna stima automatica da età, sesso, statura o composizione. Range non vincolato nel codice | `base` assente o 0: obiettivo 0, adattamento e dispendio si astengono | Impostazione e revisione sono del professionista; validazione scientifica da fare |
| Obiettivo del giorno `base × LOAD_MULT[load] × (1 + adj/100)` (`app.js` `dayTarget`, `operational-day.js` `plannedMeals`, `server.js` schemi) | Moltiplicatori di prodotto per il carico giornaliero; nessuna fonte citata | kcal/giorno; input: `base`, carico `riposo`/`leggero`/`moderato`/`intenso`/`molto`/`gara`, aggiustamento `adj` in % | Moltiplicatori: 0,85 / 0,95 / 1,08 / 1,22 / 1,35 / 1,45. `adj` non ha limiti nel codice; valori estremi producono obiettivi estremi | Carico sconosciuto: nel calcolo dello schema ricade su `moderato`; senza schema il giorno operativo ha `targetKcal: 0` e `missing` lo dichiara | Il coach decide carico e `adj`; verifica del professionista bloccata |
| Scalatura dei pasti pianificati (`plannedMeals`, `computeDay`) | Proporzione sulle grammature degli alimenti scalabili per avvicinare l'obiettivo | grammi; input: pasto, alimento, grammatura, `scale`, pasti fissi | Fattore limitato a **0,6–1,6**; grammi arrotondati a 5 g (a 1 g sotto 20 g); alimenti non scalabili restano fissi; sostituzioni atleta rispettate | Alimento mancante ignorato; alimento senza `scale` non compensa; se non restano alimenti scalabili il fattore è 1 e l'obiettivo può divergere dal piano | Il nutrizionista rivede lo schema; nessuna approvazione automatica |
| Adattamento del fabbisogno (`adaptation.js` `propose`) | Bilancio energetico con pendenza del peso: introito medio meno energia trattenuta/persa | kcal/giorno e kg/settimana; input: `base`, pesate degli ultimi 28 giorni, diario degli ultimi 14 giorni | `KCAL_PER_KG = 7700`; servono **≥4 pesate** in **≥10 giorni** e **≥7 giorni completi** con ≥900 kcal; stima arrotondata a 10 kcal; variazione proposta limitata a **±300 kcal**; confidenza «buona» con ≥10 giorni di diario e ≥6 pesate, altrimenti «discreta» | Meno dati: `available:false` con motivo e controlli mancanti; dati anomali (peso ≤0, date non valide, diario parziale <900 kcal) esclusi; è sempre una **proposta** | Decisione e responsabilità restano del coach; validazione nutrizionale bloccata |
| Dispendio energetico (`expenditure.js` `estimate`) | Media dei pasti nei giorni registrati corretta per la variazione di peso | kcal/giorno; input: diario e pesate nel periodo | Periodo **7–120 giorni**; ≥7 giorni con pasti; media introito plausibile **800–7000 kcal**; due pesi tra 20 e 250 kg distanti **≥5 giorni**; variazione peso ≤**3 kg**; `KCAL_PER_KG = 7700`; confidenza «buona» con ≥21 giorni, altrimenti «media» | Restituisce `error` esplicito per periodo, giorni, media, pesi o variazione anomali; non inventa valori | Lettura e decisione del professionista; validazione bloccata |

## 3. Macronutrienti e carboidrati

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Ripartizione energetica `GOALS` (`app.js`) | Quote di prodotto per obiettivo: performance, gara, mantenimento, dimagrimento; nessuna fonte citata | % di energia e grammi; input: obiettivo, kcal del giorno | Performance p 20% / c 55% / f 25%; gara 18/60/22; mantenimento 22/52/26; dimagrimento 30/40/30. Grammi: `round(kcal × quota / 4)` per proteine e carboidrati, `/9` per grassi | Obiettivo sconosciuto: usa `performance`; kcal 0: target 0 | Scelta obiettivo e quote da validare con professionista |
| Modalità manuale dei macro (`macroTargets`) | Mancanza esplicita del calcolo automatico: prevalgono i valori inseriti | grammi; input: `macroMode: 'manuale'` e `macroP`/`macroC`/`macroF` | Se uno dei tre valori manca, si ricade sul calcolo a quote; nessun controllo di plausibilità | Valori negativi o enormi non vengono fermati dal codice; fixture estreme da rivedere | Inserimento e revisione del nutrizionista |
| Periodizzazione carboidrati (`/api/carb-periodization/calculate`, `/api/dynamic-plan`) | Grammi per kg di peso per carico: riposo 3, leggero 4, moderato 5, intenso 6, molto 7, gara 8; metodi `conservative` ×0,85, `moderate` ×1, `aggressive` ×1,15 (arrotondati) | g/kg e kcal; input: carico, `weight`, `base`, metodo | Proteine = 20% del `base`; grassi = kcal rimanenti dopo carboidrati e proteine; distribuzione pasti 25/10/30/10/25. **Limite rilevato**: se carboidrati + proteine superano `base`, i grassi diventano negativi; default `weight || 70` e `base || 2500`; grassi e pasti possono risultare implausibili | Peso o base mancanti: default 70 kg / 2500 kcal senza avviso; carico sconosciuto: `|| 5`; input estremi (peso in grammi, base bassa, gara) producono valori negativi o fuori scala | Il nutrizionista deve rivedere i piani con fabbisogno basso o peso mancante; validazione bloccata |
| Codici carboidrati per pasto (`carb-codes.js` `mealCode`) | Regola «fuel for the work required»: cena che guarda domani, colazione alta nei giorni duri | codice `basso`/`medio`/`alto`/`carico`; input: carico oggi, domani, pasto | Carichi con rango 0–5; giorno gara: cena `alto`, altri pasti `carico`; cena `carico` se domani è gara; livello 0–2 per gli altri; nessun calcolo di grammi | Carico sconosciuto = rango 0; carichi mancanti = `riposo`; nessun avviso su codici estremi | Il professionista rivede i codici; nessuna prescrizione clinica |
| Disponibilità energetica (`carb-codes.js` `energyAvailability`) | `(introito − dispendio esercizio) / massa` | kcal/kg; input: introito, dispendio, massa magra o peso | Con massa magra: fasce <30 bassa, <45 ridotta, ≥45 adeguata; senza massa magra: valore per kg di peso, **banda `null`** e nota che le fasce cliniche richiedono BIA; non stima la massa magra | Introito ≤0: `available:false`; massa assente: `available:false`; valori estremi accettati e possibile valore negativo | Lettura clinica e decisione del professionista; nessuna diagnosi |
| Modifica in blocco (`coaching.js` `bulkScale`) | Stessa percentuale su tutta la settimana, con limiti dichiarati | % e grammi; input: piano, percentuale | Percentuale diversa da zero e tra **−40% e +40%**; grammi arrotondati a 5 g; valori risultanti tra **5 e 2000 g**; voci non valide contate come `skipped`, non toccate | Percentuale fuori range o piano senza quantità: `error`; voci non positive o fuori limite saltate e conteggiate | Controllo del nutrizionista prima di applicare |
| Focus proteine e idratazione (`product.js` `focusProgress`) | Obiettivi di abitudine, non prescrizione clinica | g/kg/giorno e litri; input: diario, peso, acqua, check-in | Proteine ≥**1,6 g/kg/giorno** per 5 giorni su 7; idratazione ≥**2 L/giorno** per 5 giorni su 7; diario e check-in su 7 giorni | Peso mancante: focus proteine `available:false`; nessun dato inventato | Scelta del focus e lettura del coach; validazione bloccata |

## 4. Timing dei pasti e pasti rimanenti

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Pasto per ora (`product.js` `mealForHour`) | Euristica di prodotto per la registrazione rapida; **non** è un modello di crononutrizione o circadiano | ora del giorno; input: numero ore | <10 Colazione; <12 Spuntino mattina; <15 Pranzo; <18 Spuntino pomeriggio; <22 Cena; altrimenti Spuntino sera. Nessuna validazione dell'ora | Ora mancante o fuori range ricade su Colazione (es. −5); l'utente può correggere il pasto | Scelta manuale del pasto; nessuna prescrizione di timing |
| Fasce canoniche (`operational-day.js` `SLOT_ALIASES`) | Normalizzazione dei nomi storici e dello schema | testo pasto | Sei fasce canoniche: Colazione, Spuntino mattina, Pranzo, Spuntino pomeriggio, Cena, Spuntino sera; alias storici mappati | Nomi sconosciuti: pasto fuori dalle fasce (`unslotted`), non perso | Revisione dei nomi pasto da parte dello staff |
| Registrazione rapida (`product.js` `quickChips`, `yesterdayMeal`) | Preferiti e recenti per ridurre i tocchi; «come ieri» ripete lo stesso pasto | alimento, grammi, data; input: diario, preferiti, alimenti | Massimo 8 chip; grammi dell'ultima registrazione se >0, altrimenti 100 g; «come ieri» solo stesso giorno precedente e stesso pasto | Alimento mancante in libreria: chip non mostrato; nessuna stima dei grammi oltre il fallback dichiarato | Controllo dell'atleta prima di salvare |
| Soglia pasti rimanenti (`operational-day.js` `RULES`) | Scarto sotto il rumore del diario non genera proposta | kcal; input: obiettivo giornaliero | Soglia = `max(100 kcal, round(4% × targetKcal))`; arrotondamento della proposta a 10 kcal; residuo `partial` solo se `abs(residual) > 20` kcal | Senza diario e senza cambio seduta: `available:false` se lo scostamento del piano è sotto soglia; motivo «registra prima un pasto» | Il nutrizionista valida la proposta; l'atleta conferma o rifiuta |
| Tetti, pavimenti e soffitti dei pasti rimanenti | Proteggere il carburante della seduta e non stravolgere un pasto | kcal; input: pasti rimanenti, tipo pasto | Tetti sul piano: principali 25%, spuntini 35%, pre/post/durante 15%; pavimento principali `max(300, 50% del pianificato)`, spuntini 120 kcal; soffitto principali 150%, spuntini 175% | Nessun pasto rimanente: `available:false` con residuo esplicito; residuo oltre 20 kcal dichiarato `partial` e `note`; proposta mai silenziosa | Conferma esplicita del coach/atleta; validazione nutrizionale bloccata |
| Timing pre/post gara (`fueling-plan.js`) | Indicazioni generali di prodotto; nessuna fonte citata | g e ore; input: peso | Pre: 1–2 g/kg di carboidrati 1–4 ore prima (testo); post: circa 0,3 g/kg di proteine e 1 g/kg di carboidrati entro 2 ore | Peso mancante: `pre:null`, `post:null` | Il professionista adatta tempi e porzioni; validazione bloccata |

## 5. Idratazione, sudore e sodio

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Obiettivo idratazione giorno operativo (`operational-day.js` `hydrationGoal`) | 33 ml/kg arrotondati a 50 ml, più 100 ml ogni 100 kcal oltre il base | ml/giorno; input: peso, base, target kcal | Intervallo **2000–4500 ml**; senza peso parte da **2500 ml**; l'extra allenamento è `round((target − base)/100) × 100` | Peso mancante: fallback 2500 ml; peso in unità sbagliate (es. grammi) **non viene rifiutato**, satura a 4500 ml: serve controllo umano | Verifica del professionista; nessuna prescrizione individuale |
| Obiettivo idratazione conti del giorno (`auto.js` `fluidTarget`) | 35 ml/kg arrotondati a 50 ml, più 500 ml con carico intenso/molto/gara | ml/giorno; input: peso, carico | Intervallo **1500–5000 ml**; senza peso fallback **2000 ml** | Peso mancante: 2000 ml; carichi non duri: nessun extra; **formula diversa** da quella del giorno operativo (vedi D-01) | Allineamento da decidere col professionista; validazione bloccata |
| Test del sudore (`sweat.js` `calc`) | Perdita di peso + liquidi bevuti − urina; **il sodio non si ricava** senza test con cerotto o analisi del sudore | ml/h, ml, % peso; input: peso prima/dopo, liquidi, durata, urina facoltativa | Pesi **20–250 kg** (strettamente), durata **20–720 min**, liquidi **0–20.000 ml**, urina **0–5000 ml**; perdita ≤0 = errore; tasso arrotondato; reintegro = 80% del tasso, a passi di 50 ml, tra 200 e 1500 ml/h; soglie guida <500 bassa, >1500 alta | Peso mancante/fuori range: errore; perdita nulla o negativa: errore con spiegazione; unità sbagliate (litri scambiati per ml) accettate senza errore e sottostimano il tasso (fixture dedicata) | Interpretazione e test del sodio da parte del professionista; validazione bloccata |
| Sodio nel piano fueling (`fueling-plan.js`) | Stima prudente 500 mg/h oppure 800 mg/h se gara o sudore ≥1000 ml/h, solo per durata ≥90 min | mg/h; input: durata, gara, sudore | Durata <90 min: `null`; nessun calcolo da concentrazione del sudore | Sudore mancante: usa comunque 500 mg/h se durata ≥90 min, nonostante `sweat.js` dica che il sodio non si calcola (D-02) | Revisione del professionista per atleti con sudorazione alta o problemi clinici |
| Sodio nel vecchio `/api/race-fuel` | Stima da temperatura: 400 mg/h, 600 mg/h oltre 25 °C, 800 mg/h oltre 30 °C | mg/h; input: temperatura | Stessa contraddizione di D-02; la temperatura mancante diventa 20 °C per default | `Number(...) || valore` accetta input mancanti o non numerici come default; nessuna validazione di range | Endpoint legacy da confrontare o dismettere; decisione del titolare |

## 6. Fueling, carboidrati in allenamento e gara

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Carboidrati base all'ora (`fueling-plan.js` `baseCarbsPerHour`) | Durata e intensità: più lunga è la seduta, più carboidrati; in gara fascia alta | g/h; input: minuti, carico, gara | <60 min: 30 se duro, altrimenti 0; <90: 60/45; <150: 75/60; <240: 90/75; ≥240: 100/90. Durata accettata **20–900 min** | Durata fuori range: `error`; carico sconosciuto: `moderato`; gara = carico `gara` o flag `race` | Scelta del piano e prova in allenamento; validazione bloccata |
| Tolleranza gastrointestinale (`toleratedCarbsPerHour`) | Non superare quanto già tollerato in allenamento | g/h; input: prove `fuelTrials` con `symptoms`, `duration`, `carbsPerHour` | Considera solo prove con sintomi **≤3/10** e durata **≥45 min**; prende il massimo; se inferiore alla base, limita il piano e aggiunge nota | Nessuna prova: nota «parti da questa fascia in allenamento…»; nessun valore inventato | Registrazione delle prove e interpretazione del nutrizionista |
| Scaletta e prodotti (`fueling-plan.js` `plan`) | Passi ogni 20 minuti dal minuto 20; unità dei prodotti dell'atleta | g/min e unità; input: minuti, prodotti (nome, carboidrati cadauno) | Carboidrati totali `round(g/h × minuti/60)`; ogni passaggio `round(g/h ÷ 3)`; massimo 6 prodotti; unità `ceil(totali / carboidrati prodotto)`; nessun limite al numero di unità | Prodotto senza nome o carboidrati ≤0 scartato; prodotti oltre 6 ignorati; durata fuori range: errore | L'atleta prova i prodotti in allenamento; il nutrizionista approva |
| Liquidi nel piano fueling | 80% del tasso di sudore se noto, altrimenti fascia generica | ml/h; input: sudore ml/h | Con sudore: `round(80% / 50) × 50` limitato a **400–1000 ml/h**; senza: fascia **500–750 ml/h** e nota | Sudore ≤0 o mancante: fascia generica; nessuna stima dal peso | Test del sudore e indicazioni del professionista |
| Pre e post seduta (`fueling-plan.js`) | 1–2 g/kg prima e 0,3 g/kg proteine + 1 g/kg carboidrati dopo | g; input: peso | Testo e valori solo se peso >0 | Peso mancante: `pre` e `post` nulli | Personalizzazione del professionista |
| Vecchio calcolatore `/api/race-fuel` | Intensità 40/60/80/90 g/h; tolleranza bassa ×0,7, alta ×1,15; liquidi 500/750/1000 ml/h e sodio 400/600/800 mg/h per temperatura; carico 8 g/kg per 3 giorni | g/h, ml/h, mg/h, g/giorno; input: durata, intensità, peso, temperatura, tolleranza | Default peso 70 kg, temperatura 20 °C; durata 0 o mancante ammessa; suggerimenti includono «Non superare mai 90 g di carboidrati/ora», in conflitto con i 100 g/h del piano nuovo (D-03); nessun limite di età o condizione clinica | Input mancanti o non numerici diventano default; nessuna validazione di durata, peso o temperatura | Endpoint legacy da allineare o dismettere; decisione del titolare |
| GPX per il piano gara (`gpx.js`) | Distanza con formula dell'emisenoverso; dislivello positivo; intensità dalla velocità media | km, min, m, km/h; input: file GPX con punti e tempi | Massimo **20.000 punti**; durata **10–1440 min**; intensità: <15 km/h leggero, ≥24 intenso, ≥30 gara, altrimenti moderato; il file non viene conservato | GPX vuoto, senza `<trkpt>`, senza tempi o durata implausibile: errore esplicito; quota mancante ignorata | Il coach può cambiare l'intensità; nessuna validazione del percorso |
| Gara multi-ora e esempi | Fixture sintetiche per verificare cap tolleranza, liquidi, sodio, scaletta e unità | — | La fixture `SYN-RACE-01` copre 300 min di gara con 90 g/h tollerati, sudore 1300 ml/h, sodio 800 mg/h, 14 passaggi e prodotti sintetici | — | Prova reale in gara da registrare nel pilota; nessun dato reale qui |

## 7. Carichi, FTP, soglie e metriche fisiologiche

| Formula / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Analisi del lattato (`physio.js` `lactateAnalysis`) | Baseline media dei due passi a carico più basso; LT1 a +0,5 mmol/L (fallback 2,0); LT2 a 4,0 mmol/L; Dmax con ≥3 passi | mmol/L, carico, FC; input: passi con lattato e carico | Passi ordinati per carico crescente; carichi ≤0 scartati; Dmax solo con ≥3 passi; nessuna correzione per condizioni ambientali | Nessun passo valido: baseline/LT1/LT2/Dmax nulli; dati non numerici scartati | Interpretazione del fisiologo/coach; validazione bloccata |
| Zone di intensità (`physio.js` `zones`, `trainingZones`) | Zone derivate da LT1/LT2 e percentuali di FTP/LTHR | W, bpm, %; input: FTP, LTHR, soglie del test | FTP: 6 zone (Recupero, Endurance, Tempo, Soglia, VO2max, Anaerobico) con confini 55/75/90/105/120/150%; LTHR: 4 zone (Recupero, Aerobico, Tempo, Soglia) con 68/83/94/105%; senza FTP/LTHR `state: 'dato mancante'` | FTP o LTHR mancanti: nessuna zona inventata; valori ≤0 trattati come mancanti | Il coach imposta e commenta le zone; validazione bloccata |
| Carico giornaliero (`physio.js` `dailyLoad`) | Usa `load`/TSS del provider quando presente, altrimenti minuti × intensità | unità di carico; input: attività, durata, intensità | Pesi: riposo 0,5 · leggero 0,65 · moderato 0,8 · intenso 0,95 · molto 1,05 · gara 1,2 | Attività senza data valida ignorata; carico negativo azzerato; intensità sconosciuta = 0,8 | Lettura del coach; nessuna diagnosi |
| Fitness, fatica e forma (`physio.js` `fitnessFatigue`) | CTL media esponenziale 42 giorni, ATL 7 giorni, forma = CTL − ATL; `ctl`/`atl` del wellness sovrascrivono | unità di carico; input: attività e wellness | Giorni richiesti 7–180 (predefinito 60); usa la data UTC corrente; nessuna compensazione del fuso atleta | Wellness assente: calcolo dalle attività; dati non validi ignorati | Interpretazione del coach; validazione bloccata |
| Classificazione automatica del carico (`activity-load.js`) | Somma durata e TSS; gara dichiarata nel nome/tipo vale `gara`; calorie/min ≥13 alzano di un livello | minuti, TSS, kcal; input: attività del giorno | Soglie: ≥180 `molto`, ≥105 `intenso`, ≥55 `moderato`, ≥20 `leggero`; sotto 20 `riposo`; gara per regex `gara|race|competition`; `autoLoadDecision` **alza soltanto**, non abbassa | Nessuna attività: `null`; attività senza durata >0 ignorate; nome con «gara» può classificare gara anche se non è una gara ufficiale | Controllo del coach; possibilità di correggere il carico |
| Struttura della seduta (`workout.js`) | Potenza in frazione della FTP per carico; riscaldamento e defaticamento ciascuno al 20% (max 600 s), tenuta minima 60 s | % FTP, minuti, W; input: evento allenamento | `POWER`: riposo 0,4 · leggero 0,55 · moderato 0,75 · intenso 0,9 · molto 1,0 · gara 1,05; durata **5–600 min**; carico obbligatorio | Evento non allenamento o durata/carico mancante: errore; carico sconosciuto in `powerOf` ricade su moderato | Il coach rivede la seduta e le zone |
| Altre metriche (`physio.js` `bmi`, `ffmi`, `wattsPerKg`, `speedMetersPerSecond`, `pacePerKm`) | Metriche derivate standard | kg, cm, W, km, min; input: valori misurati | BMI/FFMI richiedono altezza ≥100 cm; W/kg richiede peso >0; velocità/passo richiedono durata >0; nessuna stima della composizione | Valori mancanti o non plausibili: `null`; non viene inventato un valore | Lettura del professionista; nessuna diagnosi |
| Baseline HRV (`auto.js` `hrvBaseline`) | Ultimo valore contro media 7 e 28 giorni; soglia dichiarata | ms; input: serie HRV | Servono **≥3 misure in 7 giorni**; `normale` se `abs(delta) ≤ max(3 ms, 8% × media 7)`, altrimenti `da guardare`; sotto 3 misure `pochi dati`; nessuna diagnosi | Serie vuota: `dato mancante`; date non valide o ≤0 ignorate | Lettura del coach; nessuna diagnosi |
| Prontezza (`health.js` `readiness`) | Confronto con baseline personale di 30 giorni per HRV, FC a riposo, sonno e check-in | 0–100 e percentuali; input: misure, check-in, data | Finestra **30 giorni**, baseline minima **3 giorni**, dato recente entro **1 giorno** (oggi/ieri); punteggio componente `clamp(50 + pct × 50/15, 0, 100)` invertito per FC; check-in energia `(energia−1)×25`, dolori `(5−dolori)×25`; fasce ≥65 sopra, ≥45 in linea, <45 sotto | Componente mancante: motivo dichiarato (`nessun dato negli ultimi 2 giorni`, `servono almeno 3 giorni…`); nessun punteggio se nessun componente | Il coach legge e decide; non è diagnosi né decisione automatica |
| Soglie informative della scheda salute (`extras-health.js`) | Euristiche di visualizzazione per attirare l'attenzione, non diagnosi | kg/settimana, %, h, bpm, unità di carico; input: serie dell'atleta | Pendenza peso ±0,1 kg/settimana; settimane obiettivo <60; differenza massa magra ≥0,3 kg; angolo di fase <5; ECW/TBW >0,4; span LT1–LT2 <8%; sonno medio <6,5 h con ≥3 dati recenti; FC a riposo ultima−baseline ≥5 bpm con ≥6 serie; volume ultima settimana >1,5× o <0,4× media precedente; forma <−20 o >+15; senza note = dati insufficienti | Dati insufficienti dichiarati; nessuna soglia trasforma un valore mancante in allarme | Il professionista interpreta; validazione bloccata |

## 8. Suggerimenti AI

| Regola / soglia | Fonte o razionale | Unità e input | Ipotesi, limiti e range | Input mancanti o anomali | Intervento umano e stato |
|---|---|---|---|---|---|
| Solo proposta, mai applicazione automatica (`ai.js` `applyProposal`) | Responsabilità umana: la proposta entra nel piano solo dopo approvazione | JSON proposta; input: proposta, archivio, atleta, conferma | Unico punto di scrittura è `applyProposal`; alimenti nuovi nascono `source:'ai'`, `verified:false`; conflitti richiedono conferma esplicita `confirm:true` altrimenti `409 ai-conflicts-confirm` | Proposta non valida o senza alimenti applicabili: `error`, archivio intatto; l'approvazione è necessaria | Approvazione del coach/nutrizionista; nessuna approvazione professionale delle formule AI |
| Ambiti e contesto (`ai.js`) | Nessun dato oltre il necessario; limiti espliciti | JSON; input: nome, obiettivo, peso, allergeni, memoria coach, schemi, carichi, sport, pasti | `PROMPT_VERSION='ai-1'`; massimo 6 pasti, 12 voci, 10 alimenti nuovi, 7 sedute, 40 proposte salvate; contesto alimenti massimo 120; grammi proposti **5–500 g** a passi di 5 g; minuti allenamento **10–600**; carico sconosciuto `moderato`; macro nuovi 0–100, kcal ricalcolate 4/4/9 e limitate 0–900 | Proposta fuori limiti: valori scartati o normalizzati; alimenti con allergene dichiarato esclusi da `cleanNutrition`; nessun id o alimento inventato | Revisione umana obbligatoria; validazione del professionista bloccata |
| Conflitti (`proposalConflicts`) | Controllo con memoria coach, allergeni, gara approvata, malattia/infortunio, giornate speciali | elenco conflitti tipizzati; input: proposta, stato, atleta, data | Restituisce conflitti con titolo e dettaglio; massimo `CONFLICT_LIMIT`; non corregge da solo la proposta | Nessun conflitto: elenco vuoto; conflitto senza conferma: `409`, nessuna scrittura | Decide la persona con conferma esplicita |
| Stima pasto da foto/descrizione (`ai.js` `parseMealEstimate`, `/api/ai/meal`) | Stima dichiarata, non automatica; nessun pasto salvato senza conferma | JSON; input: foto (`data:image/...`) o testo, tipo pasto | `MEAL_PROMPT_VERSION='meal-1'`; massimo 12 voci, grammi **1–2000** (arrotondati), kcal 0–5000, p/c/f 0–500, confidenza 0–1; foto massimo 3.000.000 caratteri, non conservata sul server | Voci senza alimento/grammi/macro scartate e contate in `unknown`; risposta non valida: `422`; nessun salvataggio | Conferma dell'atleta; valori stimati marcati da verificare |
| Ricetta da foto (`ai.js` `parseRecipeProposal`, `/api/ai/recipe`) | Bozza da rivedere, non ricetta certificata | JSON; input: foto | `RECIPE_PROMPT_VERSION='recipe-1'`; massimo 20 ingredienti, 30 passi, 300 caratteri per passo, porzioni 1–20; valori `estimated:true`, `incomplete` se manca una voce; macro e ingredienti mancanti restano null | Ingredienti/porzioni non validi scartati; nessun valore inventato; nessuna scrittura senza «Salva ricetta» | Revisione dell'utente/nutrizionista; allergeni non modificati automaticamente |
| Lettura della seduta (`ai.js` `parseSessionReading`, `/api/ai/session-reading`) | Contesto compatto e solo numerico; tre domande per il check-in | JSON; input: attività, giri fino a 20, sintesi traccia, data/sport | `SESSION_PROMPT_VERSION='session-1'`; lettura massimo 800 caratteri; esattamente 3 domande da massimo 200 caratteri; campi ammessi `energy, sleepHours, adherence, soreness, restingHr, hrv, note`; nessuna modifica a piano o carichi | Campo sconosciuto ricade su `note`; risposta non valida `422`; il check-in si compila solo dopo conferma | L'atleta conferma le risposte; nessuna diagnosi |
| Provider, limiti e privacy (`routes/ai.js`, `ai.js`) | Chiave personale o account; consenso separato; nessun dato sanitario senza consenso | HTTP/JSON; input: chiave, endpoint, consenso | Provider OpenAI-compatibile predefinito `https://api.openai.com/v1`, modello `gpt-4o-mini`; tetti orari: 12 proposte, 40 pasti/sedute/ricette per identità; errori `ai-not-configured`, `ai-key-invalid`, `ai-quota`, `ai-provider-error`, `ai-unreachable`, `ai-key-unavailable`; chiave sigillata, mai in chiaro | Fornitore non configurato o errore: risposta esplicita, nessuna scrittura; senza consenso salute l'AI è disattivata per l'atleta | Prova con provider reale, costi e consenso: **bloccata/non eseguita**; nessuna diagnosi o integrazione farmacologica nel prompt |

## 9. Contraddizioni e limiti aperti

Le voci seguenti sono **rilevate e dichiarate**, non nascoste e non corrette in
questo lavoro documentale. Richiedono una decisione del titolare e/o del
professionista prima del pilota con dati reali.

| ID | Rilievo | Comportamento attuale | Impatto | Decisione richiesta |
|---|---|---|---|---|
| D-01 | Due obiettivi di idratazione diversi | `operational-day.hydrationGoal`: 33 ml/kg + extra allenamento, 2000–4500 ml, fallback 2500; `auto.fluidTarget`: 35 ml/kg + 500 ml se carico alto, 1500–5000 ml, fallback 2000 | Lo stesso atleta vede due numeri diversi | **Risolta 5.208.0**: formula unica `operational-day.hydrationGoal` ovunque; validazione professionale resta bloccata (D-07) |
| D-02 | Sodio stimato contro sodio «non calcolabile» | `sweat.js` dichiara che il sodio non si calcola senza cerotto; `fueling-plan.js` stima 500/800 mg/h e `/api/race-fuel` 400/600/800 mg/h per temperatura | Possibile stima presentata come dato | **Risolta 5.208.0**: fascia prudente etichettata nel piano, test cerotto richiesto per il dato vero |
| D-03 | Due calcolatori di fueling | `fueling-plan.js` usa durata, tolleranza, sudore e prodotti; `/api/race-fuel` usa intensità, temperatura, tolleranza e carico carboidrati; il vecchio testo dice «mai oltre 90 g/h» mentre il nuovo arriva a 100 g/h | Piano gara e piano seduta possono divergere | **Risolta 5.207.0**: endpoint legacy dismesso, unico motore `fueling-plan.js` (modale GPX inclusa) |
| D-04 | Grassi negativi nella periodizzazione carboidrati | Se carboidrati + 20% proteine superano `base`, `fat = round((base − carboidrati×4 − base×0,20)/9)` diventa negativo (esempio sintetico: 90 kg, base 2500, gara → carboidrati 720 g, proteine 125 g, grassi −98 g) | Pasti con grassi negativi e kcal non coerenti | **Risolta 5.206.0**: `nutrition.carbPeriodizationMacros` limita i carboidrati con pavimento grassi 0,5 g/kg e dichiara il limite |
| D-05 | Default silenziosi in periodizzazione | `weight = cpa.weight || 70`, `baseKcal = cpa.base || 2500`, carico sconosciuto `|| 5` | Dati mancanti trattati come atleta di 70 kg/2500 kcal | **Risolta 5.206.0**: peso/fabbisogno mancanti dichiarati (409/`available:false`), carico non valido 400, nessun default |
| D-06 | Validazione debole nel vecchio `/api/race-fuel` | `Number(...) || default`; durata 0 ammessa; nessun range su peso/temperatura; unità sbagliate non rifiutate | Risposte plausibili ma sbagliate su input errati | **Risolta 5.207.0**: endpoint dismesso, validazione in `fueling-plan.js` (durata 20–900) |
| D-07 | Nessuna fonte scientifica primaria né approvazione professionale | Solo razionali nei commenti e test sul codice | Le formule non sono validate clinicamente | Revisione firmata del professionista: **bloccata** |
| D-08 | Provider AI predefinito e costi non verificati con provider reale | Endpoint OpenAI-compatibile e modello predefiniti; chiave personale sigillata; test con fornitore finto | Costi, lingua, retention e qualità reali non misurati | Consenso AI separato e prova con provider reale |
| D-09 | Nessun dato reale né pilota eseguito | Fixture solo sintetiche; protocollo pronto | Nessuna evidenza di efficacia o usabilità reale | Reclutamento e pilota: **non eseguiti** |
| D-10 | Data UTC nei conti di forma | `fitnessFatigue` usa la data UTC corrente | Possibile offset di un giorno rispetto al fuso atleta | Decidere fuso di riferimento nel pilota |
| D-11 | Euristiche non diagnostiche | Prontezza, HRV, soglie della scheda salute e codici carboidrati sono indicatori di prodotto | Rischio di lettura clinica impropria | Etichettare come indicatori e validare col professionista |
| D-12 | Nessuna equazione BMR | `base` è impostata manualmente; nessuna stima da età/sesso/statura | Il fabbisogno dipende dalla qualità del dato inserito | Confermare il metodo con il professionista |

## 10. Fixture sintetiche e copertura

File: [`Docs/pilota/fixture-sintetiche-formule.json`](pilota/fixture-sintetiche-formule.json).
Ogni caso ha `synthetic: true`, identificativo `SYN-…`, descrizione, categoria,
bisogno di revisione umana e una o più prove (`probes`) eseguite contro i moduli
puri del repository. Nessun nome, data di nascita, contatto o misura appartiene
a una persona reale; nomi come «Atleta Sintetico Completo» sono etichette di
laboratorio.

| Categoria richiesta | Casi sintetici | Cosa verificano |
|---|---|---|
| Dati atleta completi | `SYN-COMPLETE-01` | Obiettivi, macro, piano fueling, zone FTP/LTHR, prontezza, adattamento, dispendio, focus proteine e idratazione |
| Dati atleta incompleti | `SYN-INCOMPLETE-01` | Giorno senza schema né diario, astensione di adattamento/dispendio/disponibilità energetica, peso mancante, zone «dato mancante», prontezza senza componenti |
| Unità sbagliate | `SYN-UNITS-01` | Peso in grammi rifiutato dal test del sudore, pesate fuori range ignorate, minuti scambiati per secondi, ml scambiati per litri, statura in metri rifiutata, saturazione silenziosa dell'idratazione |
| Valori estremi o impossibili | `SYN-EXTREME-01` | Peso 300 kg, perdita nulla, introito/dispendio estremi, durata 901 min, metriche senza denominatore, lattato vuoto, modifica in blocco fuori range |
| Allenamenti brevi | `SYN-SHORT-01` | 45 min leggeri (0 g/h) e intensi (30 g/h), nessun sodio sotto 90 min, scaletta minima, carico automatico sotto soglia |
| Allenamenti lunghi | `SYN-LONG-01` | 240 min moderati (90 g/h), tolleranza 100 g/h, scaletta di 11 passaggi, carico `molto` e decisione automatica solo in aumento |
| Allenamenti intensi | `SYN-INTENSE-01` | 75 min molto intensi (60 g/h), calorie/min ≥13 alzano il carico, carico giornaliero con e senza TSS fornitore, struttura ZWO |
| Gara endurance multi-ora | `SYN-RACE-01` | 300 min di gara con tolleranza 90 g/h, sudore 1300 ml/h, sodio 800 mg/h, 14 passaggi, 3 prodotti, pre/post, codici gara, GPX sintetico |
| Allergeni e preferenze | `SYN-ALLERGENS-01` | Riconoscimento allergeni e tracce, filtro alimenti, conflitti AI con allergene dichiarato e memoria del coach |
| Casi di astensione | `SYN-ABSTAIN-01` | Senza piano, senza baseline HRV, senza FTP/LTHR, perdita di sudore ≤0, GPX senza tempi, risposta AI non valida, nessuna prova di tolleranza: il sistema dichiara il motivo e non inventa |
| Timing dei pasti | `SYN-TIMING-01` | Confini di `mealForHour`, alias delle fasce, chip rapidi e «come ieri» |
| Pasti rimanenti | `SYN-PASTI-01` | Soglia del 4% (minimo 100 kcal), tetti 15/25%, pavimento, residuo parziale dichiarato, astensioni senza diario o senza pasti rimanenti |

La fixture `SYN-COMPLETE-01` usa valori tondi e dichiarati (per esempio 68 kg,
2400 kcal, FTP 280 W, LTHR 170 bpm) solo per rendere riproducibili i conti; non
sono raccomandazioni né dati reali. Le fixture non sostituiscono la validazione
del responsabile nutrizionale: la rendono ripetibile e tracciabile.

## 11. Cosa resta bloccato prima del pilota reale

1. **Validazione scientifica e professionale delle formule e delle soglie**
   (D-07, D-11, D-12): serve una revisione scritta del responsabile
   nutrizionale e, per le parti cliniche, del professionista competente. Il
   documento non la dichiara.
2. **Decisioni sulle contraddizioni D-01–D-06 e D-10**: idratazione unica,
   sodio, fueling legacy, grassi negativi, default, validazione input, fuso.
3. **Privacy e consensi** (vedi [`Docs/pilota/PRIV-01-gap-pre-pilota.md`](pilota/PRIV-01-gap-pre-pilota.md)):
   ruoli GDPR, informativa, consensi, DPA, DPIA e retention non sono approvati.
4. **Pilota con persone**: 5 atleti, 1 coach osservatore, 4 settimane, 4/5
   attivi, mediana registrazione pasto <30 s e riduzione del tempo operativo del
   coach restano obiettivi da misurare con persone reali; nessun partecipante è
   stato reclutato e nessuna sessione è stata eseguita.
5. **Provider AI reale, dispositivi reali, backup/restore esterno e monitor
   live**: prove esterne non eseguite.

## Collegamenti
- [PILOT.md](PILOT.md) · [PIL-01/02](pilota/PIL-01-02-reclutamento-baseline.md) ·
  [PRIV-01](pilota/PRIV-01-gap-pre-pilota.md) ·
  [fixture sintetiche](pilota/fixture-sintetiche-formule.json) ·
  [BACKLOG-COMPLETAMENTO.md](BACKLOG-COMPLETAMENTO.md)
