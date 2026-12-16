# COM-01 — Bozza packaging e posizionamento founding

> Binario D · Piano Epic 11 (COM-01, dipende da D-05 e PIL-01; prezzo
> COM-02 da testare; contratto/DPA COM-03 dopo PRIV-01).
> Stato: **bozza interna, nessuna offerta inviata, nessun prezzo promesso,
> nessun cliente.** Le cifre sono ipotesi da testare, non listino.
> Riferimenti: [COMMERCIAL.md](../COMMERCIAL.md),
> [PIL-01/02](PIL-01-02-reclutamento-baseline.md),
> [BENCH-01](BENCH-01-protocollo-benchmark.md).

## 1. Segmento (ipotesi D-05, da decidere)

Ipotesi di lavoro del piano: coppie coach+nutrizionista, nutricoach e
piccoli studi endurance italiani con circa 10–40 atleti attivi
(ciclismo/corsa/triathlon); l'atleta entra su invito del professionista.
Non atleta consumer autonomo in questa fase (acquisizione costosa, app
native e brand competitor già forti).

Da validare in PIL-01/COM-02: dimensione studio reale disposta a pagare,
chi firma e chi paga (coach, nutrizionista, studio), quanti atleti attivi
contano davvero (non anagrafica totale).

## 2. Promessa e posizionamento

> Dal cambio di carico al piatto di oggi, con una sola versione operativa
> del piano e responsabilità professionali chiare.

Differenziazione da difendere (solo con prove disponibili):
- responsabilità separate e visibili coach/nutrizionista (D-01: coach
  approva gara e decisione settimanale; nutrizionista propone/commenta e
  scrive la nota nutrizionale);
- approvazione umana, provenienza e cronologia delle modifiche; AI che
  propone e non decide da sola;
- alimenti, ricette, porzioni e abitudini italiane; diario rapido;
- piano gara eseguibile e revisione post-gara;
- onboarding, migrazione e supporto in italiano, da persone reali.

Non promettere finché non provato: superiorità clinica/prestativa, alert
su Garmin/Wahoo/device, integrazioni commerciali TrainingPeaks/Garmin,
automazione AI autonoma su salute/dieta, database più grande dei globali,
backup/notifiche/sync "affidabili" senza prove reali, app native.

## 3. Offerta founding (bozza una pagina)

**Per chi:** studio/coppia endurance italiana 10–40 atleti che oggi
coordina allenamento, dieta e gara tra chat, fogli e strumenti separati.

**Include (ipotesi da confermare con capacità reale):**
- installazione dedicata allo studio (isolamento per cliente finché non
  esiste multi-tenant provato), ruoli coach/nutrizionista/nutricoach/atleta;
- onboarding concierge: setup ruoli, import/migrazione assistita,
  formazione staff 1 sessione, onboarding atleti osservato;
- percorso quotidiano, diario, piano gara con approvazioni D-01, messaggi
  in app, integrazioni solo quelle dichiarate provate nella matrice verità;
- supporto in italiano con canale/orari/tempi dichiarati (da definire,
  COM-09) ed escalation giorno gara concordata;
- export dati ed uscita ordinata a fine rapporto; DPA e informativa
  coerenti con PRIV-01.

**Esclude / limiti dichiarati:** consigli nutrizionali individuali da parte
di Fuel Coach (restano dei professionisti dello studio), diagnosi, app
native, integrazioni non elencate, personalizzazioni codice fuori roadmap,
SLA enterprise.

**Pilota → founding:** pilota gratuito 4 settimane secondo PIL-01/02,
senza conversione automatica; al termine rapporto con metriche e proposta
founding scritta con prezzo, durata, condizioni di uscita. Prezzo founding
bloccato per il periodo dichiarato solo se scritto nella proposta.

## 4. Prezzo da testare (ipotesi, non listino)

Ipotesi del piano (COM-02), da sottoporre ad almeno 5 studi raccogliendo
obiezioni e prezzo accettabile:
- **€79/mese** fino a 15 atleti attivi, oppure
- **€129/mese** fino a 30 atleti attivi, oppure
- **€6–9/atleta attivo/mese** con minimo mensile da definire.

Contesto pubblico da riverificare al momento del test: FoodCoach Premium
atleta €15/mese o €70/anno; Coach Led beta €50/mese per coach+10 atleti
(listino dichiarato €150). Il confronto non è like-for-like (atleta
autonomo vs studio con responsabilità separate) e va presentato così.

Test prezzo: presentare le tre strutture a rotazione, chiedere quale è
comprensibile, a quale livello si ferma la conversazione, cosa deve
includere per valere quella cifra, chi approva la spesa. Registrare
obiezioni testuali; nessun prezzo è "validato" da complimenti senza
impegno o proposta accettata/rifiutata.

Costi da non dimenticare nel margine: hosting sempre acceso, database/
storage, email/canali, AI se account organizzazione (D-07), supporto e
onboarding concierge, consulenza privacy/legale, fatturazione.

## 5. Obiezioni attese e risposte oneste

| Obiezione | Risposta (senza claim non provati) |
|---|---|
| "FoodCoach/Hexis hanno app native e integrazioni" | Vero per parti dichiarate; Fuel Coach compete su responsabilità separate, italiano e supporto diretto. Benchmark trasparente in BENCH-01, limiti inclusi |
| "I miei atleti non compileranno il diario" | È la metrica del pilota: diario mediano <30 s e atleti attivi ≥4/5; se non succede, rapporto stop/correct, nessuna conversione forzata |
| "Chi è responsabile dei dati sanitari?" | Ruoli GDPR e DPA definiti prima del via (PRIV-01); niente dati reali prima di informativa e consensi |
| "E se il servizio è giù il giorno della gara?" | Piano gara esportabile/offline, canale di supporto ed escalation dichiarati in proposta; SLA solo se sostenibile |
| "Quanto lavoro mi costa cambiare?" | Onboarding concierge e migrazione assistita nel founding; baseline minuti staff prima/dopo per verificarlo |
| "L'AI decide la dieta?" | No: propone, professionista approva; consenso AI separato e dati in uscita dichiarati |
| "Prezzo alto rispetto a €15/atleta" | Confronto diverso: pagate lo studio e le responsabilità separate, non 15 abbonamenti consumer; testiamo strutture per atleta attivo |

## 6. Demo 15 minuti (script)

Prerequisiti: dati sintetici, installazione demo, nessuna funzione non
provata presentata come disponibile; dichiarare cosa è pilota/beta.

1. **0–2' Problema:** cambio carico del martedì sera, tre chat e due fogli;
   domanda: "chi approva cosa, e cosa vede l'atleta domattina?"
2. **2–5' Vista atleta:** oggi, indicazioni, diario rapido (cronometro
   visibile), pasto registrato e proposta pasti rimanenti da accettare/
   rifiutare (solo se DAY provato; altrimenti dichiarare roadmap).
3. **5–9' Separazione D-01:** nutrizionista propone modifica e nota;
   coach approva gara/decisione; mostrare che il nutrizionista non può
   approvare e che cronologia/provenienza restano visibili.
4. **9–12' Gara:** piano 4 h, checklist, vista atleta offline, post-gara
   pianificato vs consumato.
5. **12–14' Staff:** eccezioni del giorno, atleti da rivedere, messaggi,
   export/uscita dati.
6. **14–15' Pilota e prezzo ipotesi:** 4 settimane, baseline, metriche,
   nessuna conversione automatica; struttura prezzo da testare e domanda
   esplicita: "a queste condizioni, cosa vi fermerebbe?"

Chiusura demo: prossimo passo unico (call qualificazione PIL-01 o scheda
sintesi), mai urgenza artificiale o sconto non approvato.

## 7. Decisioni da chiedere a Filippo (D-02..D-05)

I default del piano sono consigli, **non decisioni prese**. Finché Filippo
non decide, i documenti li trattano come ipotesi e il gate resta aperto.

### D-02 — Repository pubblico o privato (piano: entro 18/12/2026)
- Opzioni: (a) privato; (b) pubblico consapevole con documenti allineati;
  (c) pubblico ora, privato prima del pilota/commerciale.
- Default consigliato dal piano: privato se segreto commerciale, altrimenti
  pubblico consapevole.
- Conseguenze: visibilità codice/documenti/roadmap ai competitor, coerenza
  licenza/proprietà, gestione segreti storici, fiducia clienti. Sblocca
  OPS-08, DOC-01. Nota: al 15/12/2026 il repository risultava pubblico
  mentre parte dei documenti lo dichiarava privato: allineare comunque.

### D-03 — Canale app chiusa principale (entro 20/12/2026)
- Opzioni: (a) Telegram provato + Web Push prodotto, email per recupero/
  report, WhatsApp solo template; (b) solo email nel pilota; (c) WhatsApp
  principale; (d) push nativa anticipata.
- Default consigliato: (a).
- Conseguenze: consensi e contenuti notifiche, costi/template WhatsApp,
  affidabilità iOS PWA, lavoro binario C (NOT-01..05), promesse in demo.

### D-04 — Hosting pilota (entro 20/12/2026)
- Opzioni: (a) Render/Supabase con staging separato, backup esterno,
  monitoraggio, piano pagato se i limiti disturbano; (b) migrazione
  hosting alternativa già disegnata nei documenti; (c) installazioni
  dedicate per studio fin dal pilota.
- Default consigliato: (a).
- Conseguenze: costi fissi, sonno/cold start, DPA/subfornitori e sedi dati,
  tempi restore, margine founding. Sblocca OPS-01..06.

### D-05 — Segmento iniziale (entro 23/12/2026)
- Opzioni: (a) studi/coppie endurance italiane 10–40 atleti; (b)
  nutricoach singoli; (c) coach singoli senza nutrizionista; (d) atleta
  consumer.
- Default consigliato: (a).
- Conseguenze: criteri reclutamento PIL-01, packaging/prezzo COM-01/02,
  priorità funzioni, canale vendita. Cambiare segmento dopo il pilota
  invalida parte delle evidenze raccolte.

Decisioni collegate ma successive: D-06 modello commerciale, D-07 AI
inclusa/chiave personale, D-09 servizi umani diretti.

## Collegamenti
- [STATO.md](STATO.md) · [PIL-01/02](PIL-01-02-reclutamento-baseline.md) ·
  [PRIV-01](PRIV-01-gap-pre-pilota.md) ·
  [BENCH-01](BENCH-01-protocollo-benchmark.md) ·
  [COMMERCIAL.md](../COMMERCIAL.md) · [DECISIONI.md](../DECISIONI.md)
