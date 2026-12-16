# DAY-01 — Specifica pasti rimanenti (Binario B)

Stato: **specifica pronta per revisione** (2026-12-15). Nessun motore implementato:
DAY-02 (motore deterministico) e DAY-03 (API/stati) partono da questo contratto.
Base: branch previsto `agent/day-pasti-rimanenti` sopra `agent/sec-01-12`
@ `492f093c0b56ee24471dc950d8b823f8d5418247` (PR #23 draft, SEC in revisione).
D-01 confermata: il **coach** approva piano gara e scrive la decisione
settimanale; il **nutrizionista** propone/commenta e scrive la nota
nutrizionale. Questa specifica applica la stessa separazione ai pasti rimanenti.

## 1. Obiettivo e non-obiettivi

Quando la giornata reale diverge dal piano, Fuel Coach propone come
ridistribuire kcal/macro sui **pasti non ancora consumati**, con prima/dopo,
motivo leggibile e conferma umana. Mai modifica silenziosa del piano operativo.

Non-obiettivi DAY-01/02: diagnosi o prescrizione clinica autonoma, compensazioni
estreme, apprendimento opaco delle preferenze (DAY-09), notifiche (DAY-06).

## 2. Trigger

| # | Trigger | Sorgente | Soglia proposta (configurabile da professionista) |
|---|---|---|---|
| T1 | Pasto registrato maggiore del piano | diario (`foodLog`) vs pasto pianificato | scarto ≥ max(100 kcal, 10% del pasto) |
| T2 | Pasto registrato minore del piano | diario vs piano | scarto ≤ −max(100 kcal, 10%) |
| T3 | Pasto saltato | atleta marca "saltato" o pasto passato senza registrazione e conferma atleta | esplicito; mai dedotto in silenzio |
| T4 | Cambio carico | seduta aggiunta/saltata/ridimensionata, schema giorno cambiato | variazione fabbisogno ≥ 150 kcal |
| T5 | Obiettivo giornaliero cambiato | professionista modifica target/macro | sempre, con attore registrato |
| T6 | Richiesta manuale | atleta/staff "ricalcola i pasti rimanenti" | sempre |

Sotto soglia: nessun avviso, solo indicatore passivo "in linea col piano".
Anti-rumore: massimo una proposta attiva per atleta/giorno; un nuovo trigger
sostituisce (scade) la precedente, non si accumula.

## 3. Input (snapshot immutabile della proposta)

Ogni proposta nasce da uno snapshot con versione, così è riproducibile e
scadibile in modo deterministico:

- `athleteId`, `date` (giorno locale atleta; default Europe/Rome finché il
  fuso per-atleta non esiste), `generatedAt`, `trigger` (tipo + riferimento).
- Piano operativo vigente: pasti con nome canonico (sei pasti del diario
  moderno), alimenti/ricette, grammi, kcal/P/C/G per pasto e totali;
  `planVersion` (versione/contatore del piano giorno).
- Diario del giorno: voci registrate con pasto, grammi, kcal/macro, fonte;
  `diaryVersion` (contatore o hash delle voci rilevanti).
- Carico: schema giorno, sedute pianificate/fatte, fabbisogno stimato e
  metodo; `loadVersion`.
- Target: kcal e macro giornalieri, range ammessi, regole professionista
  (vedi §6), `targetVersion`.
- Vincoli atleta: allergeni dichiarati (`nutrition.js` `ALLERGENS` /
  `normalizeAllergens`), preferenze/esclusioni, alimenti non disponibili.
- Catalogo candidato: alimenti/ricette con fonte e stato di verifica;
  allergeni dichiarati o **sconosciuti** (mai trattati come assenti).

Se un input essenziale manca (niente piano, niente target, macro incomplete
oltre tolleranza, allergeni atleta non dichiarati quando richiesti dalla
policy), la proposta **non viene inventata**: output `dati_insufficienti` con
elenco esplicito di cosa manca e chi può fornirlo (§9, caso C8).

## 4. Output

```json
{
  "id": "prop_…", "athleteId": "…", "date": "2026-12-16",
  "state": "proposta",
  "trigger": {"type": "pasto_maggiore", "meal": "Pranzo", "deltaKcal": 320},
  "baseVersions": {"plan": 7, "diary": 12, "load": 3, "target": 2},
  "reason": "Pranzo +320 kcal sul piano: riduco cena e spuntino sera entro i limiti.",
  "meals": [
    {"meal": "Cena",
     "before": {"kcal": 800, "p": 45, "c": 90, "fat": 25},
     "after":  {"kcal": 620, "p": 44, "c": 62, "fat": 20},
     "changes": [{"foodId": "…", "name": "…", "gramsBefore": 200, "gramsAfter": 150}],
     "alternatives": [{"label": "Equivalente B", "kcal": 630, "p": 43, "c": 64, "fat": 19, "changes": []}]}
  ],
  "dayTotals": {"before": {"kcal": 2800}, "after": {"kcal": 2790}, "target": {"kcal": 2800}},
  "limitsApplied": ["pasto_min_400kcal", "proteine_giornata_min"],
  "warnings": ["alimento_senza_dichiarazione_allergeni:…"],
  "requiresApprovalFrom": "nutrizionista|coach|atleta",
  "expiresAt": "…", "createdBy": "sistema|atleta|staff", "auditRef": "…"
}
```

Regole output: delta kcal/P/C/G per pasto e giornata; almeno una alternativa
equivalente quando esiste senza violare vincoli (altrimenti dichiararlo);
motivo in linguaggio semplice, niente gergo clinico; limiti applicati elencati;
avvisi allergeni/verifica sempre visibili, mai nascosti in tooltip.

## 5. Stati, versioni, scadenza, rollback

Stati: `proposta` → `approvata` | `modificata_e_approvata` | `rifiutata` |
`scaduta` | `annullata` (rollback di una approvata). Solo `proposta` è
azionabile. Ogni transizione registra attore, ruolo, timestamp, versione base.

- **Scadenza**: la proposta scade se cambia una qualunque `baseVersions`
  (piano, diario rilevante, carico, target), se passa il primo pasto rimanente
  interessato, o a fine giornata locale. Scaduta ≠ rifiutata: UI dice perché
  ("il diario è cambiato") e offre "ricalcola".
- **Versione stale**: approvazione con `baseVersions` non più correnti →
  rifiuto server `409 proposta_scaduta`, nessuna scrittura parziale.
- **Approvazione**: applica il piano operativo nuovo come **nuova versione**
  del piano giorno; la versione precedente resta conservata.
- **Rollback**: entro la giornata (o finché nessun pasto interessato è stato
  registrato come consumato) chi ha approvato — o ruolo superiore secondo
  policy — può annullare: si ripristina la versione piano precedente come
  nuova versione (mai riscrittura storia), proposta → `annullata`, audit.
  Se un pasto interessato è già stato consumato, rollback non disponibile:
  si genera una nuova proposta dai dati reali.
- **Idempotenza**: `Idempotency-Key` su creazione/approvazione; retry con
  stessa chiave restituisce lo stesso esito, niente doppie versioni.

## 6. Regole: allergeni, preferenze, limiti

### Allergeni e sicurezza alimentare
- Alimento con allergene dichiarato in conflitto con gli allergeni atleta:
  **escluso** da proposta e alternative, senza eccezioni automatiche.
- Alimento **senza dichiarazione** allergeni: mai presentato come sicuro;
  ammesso solo se la policy professionista lo consente, con avviso esplicito
  "allergeni non dichiarati" e mai come unica alternativa.
- Prodotto non verificato (es. barcode Open Food Facts, vedi FOOD-01):
  etichetta "non verificato" nella proposta; valori macro mancanti = alimento
  non usabile per compensazioni quantitative.
- Le regole valgono anche per alimenti proposti da AI (gap noto: il controllo
  allergeni AI va chiuso prima di usare AI in questo flusso).

### Preferenze
- Esclusioni atleta (vegetariano, alimenti rifiutati, non disponibili oggi):
  vincoli duri come gli allergeni, ma distinguibili in UI/audit.
- Preferenze morbide: ordinano le alternative, non forzano scelte.
- "Non ho questo alimento" (FOOD-06) genera sostituzione equivalente dentro
  gli stessi limiti, non una nuova proposta giornaliera completa.

### Limiti kcal/macro (default proposti, configurabili dal professionista)
- Per pasto rimanente: variazione massima ±35% delle kcal pianificate del
  pasto e comunque pasto risultante ≥ 300 kcal (spuntini ≥ 100 kcal), salvo
  pasto esplicitamente saltato dall'atleta.
- Per giornata: totale proposto entro ±5% del target o ±150 kcal (il maggiore);
  se impossibile entro i limiti per-pasto, la proposta dichiara lo scarto
  residuo invece di forzare ("restano +180 kcal sopra target: nessuna
  compensazione estrema proposta").
- Proteine: mai sotto il minimo giornaliero impostato (default: target −10%);
  la compensazione taglia prima carboidrati/grassi secondo schema carico.
- Giorni di carico alto/gara: limiti più stretti sul taglio carboidrati
  pre-seduta; nessuna riduzione del pasto pre-allenamento sotto il minimo
  impostato dal professionista.
- Niente proposte che spostano kcal su pasti già passati/consumati.
- Valori arrotondati a grammi interi e kcal intere; scarto di arrotondamento
  dichiarato se > 20 kcal/giorno.

Questi default sono **proposta da validare con Filippo/professionisti** prima
di DAY-02; il motore li riceve come configurazione, non costanti nascoste.

## 7. Approvazioni e ruoli (coerente con D-01)

Separazione: il contenuto nutrizionale è responsabilità nutrizionale; la
decisione sportiva/settimanale e il piano gara sono del coach. La proposta
pasti rimanenti è contenuto nutrizionale operativo:

| Azione | Atleta | Nutrizionista | Nutricoach | Coach | Admin |
|---|---|---|---|---|---|
| Vedere proposta propria/dell'atleta assegnato | sì (propria) | sì | sì | sì | sì |
| Richiedere ricalcolo (T6) | sì | sì | sì | sì | no |
| Approvare proposta entro limiti e policy "auto-atleta" attiva | sì | sì | sì | no* | no |
| Approvare fuori limiti / policy con approvazione professionale | no | **sì** | sì se abilitato | no* | no |
| Modificare e approvare | proporre modifica | sì | sì se abilitato | commento | no |
| Rifiutare | sì (propria) | sì | sì | commento | no |
| Rollback | se ha approvato lui | sì | sì se abilitato | no* | no |
| Cambiare target/limiti/policy | no | sì | secondo separazione | propone | no |

\* Il coach non approva il contenuto nutrizionale (D-01); può commentare e, se
il cambio deriva da carico/gara, la sua decisione sportiva resta nel canale
decisione settimanale/piano gara. Se in un'installazione coach e nutrizionista
sono la stessa persona con doppio ruolo, l'audit registra il ruolo usato.
Policy per atleta: `auto_atleta_entro_limiti` | `approvazione_professionale`
(default consigliato per pilota: approvazione professionale finché non ci sono
evidenze, poi scelta professionista). Nessuna approvazione silenziosa: anche
l'auto-approvazione atleta è un'azione esplicita con prima/dopo visibile.
Permessi verificati lato server (SEC-06), UI non mostra azioni vietate.

## 8. Audit, offline, retry

- Audit append-only per: generazione (trigger, snapshot versioni, limiti),
  visualizzazione professionale, approvazione/modifica/rifiuto/scadenza/
  rollback, con attore/ruolo/timestamp e delta totali. Niente dati clinici
  oltre il necessario nell'evento.
- Offline atleta: proposta già scaricata resta leggibile con versione e ora;
  approvazione offline **non** applicata localmente come definitiva: viene
  accodata (`offline.js`) con idempotency-key e baseVersions; alla
  riconnessione il server accetta solo se le versioni sono ancora correnti,
  altrimenti `409` e UI spiega la scadenza. Mai merge silenzioso.
- Retry creazione: dedup per (atleta, giorno, baseVersions, trigger) —
  stessa richiesta non crea due proposte.
- Notifiche fuori scope DAY-01 (DAY-06/Binario C): qui solo evento di dominio
  `proposta_creata/decisa/scaduta` senza duplicati.

## 9. Contratto API proposto (DAY-03, non implementato qui)

```
POST /api/athletes/:id/day-proposals            {trigger, idempotencyKey}
  -> 201 proposta | 200 {state:"dati_insufficienti", missing:[...]}
  -> 409 se esiste proposta attiva identica (restituisce quella)
GET  /api/athletes/:id/day-proposals?date=YYYY-MM-DD
GET  /api/day-proposals/:id
POST /api/day-proposals/:id/approve   {baseVersions, idempotencyKey} -> 200 | 409 scaduta | 403 ruolo
POST /api/day-proposals/:id/modify    {meals:[...]}  (solo ruoli nutrizionali) -> nuova versione proposta
POST /api/day-proposals/:id/reject    {reason?}
POST /api/day-proposals/:id/rollback  {idempotencyKey} -> 200 | 409 pasto già consumato
```

Errori con codice macchina stabile (`proposta_scaduta`, `dati_insufficienti`,
`ruolo_non_autorizzato`, `limite_superato`) + messaggio italiano per UI.
Nessun endpoint scrive il piano senza passare da approve/rollback.

## 10. Casi di test dettagliati (accettazione DAY-02/03/04)

| ID | Caso | Atteso |
|---|---|---|
| C1 | Pasto maggiore: pranzo +320 kcal, restano spuntino+cena | Proposta riduce solo pasti rimanenti entro ±35%/minimi; totale giorno entro ±5%/±150; motivo e delta corretti |
| C2 | Pasto minore: colazione −250 kcal | Proposta aggiunge ai rimanenti senza superare massimi pasto; proteine ≥ minimo |
| C3 | Pasto saltato esplicito (spuntino) | Ridistribuzione o scarto dichiarato; nessun pasto sotto minimo; trigger `pasto_saltato` in audit |
| C4 | Cambio carico: seduta aggiunta +600 kcal fabbisogno | Target aggiornato da professionista/regola; proposta aumenta rimanenti, pasto pre-seduta protetto |
| C5 | Seduta saltata | Riduzione proposta entro limiti; se scarto residuo resta, dichiarato, niente taglio estremo |
| C6 | Allergene: unica alternativa contiene allergene dichiarato atleta | Alternativa esclusa; se nessuna alternativa sicura, proposta senza quel pasto modificato + avviso, mai alimento allergenico |
| C7 | Alimento senza dichiarazione allergeni / non verificato | Mai "sicuro"; avviso visibile; escluso se policy lo vieta; macro mancanti → non usato quantitativamente |
| C8 | Dati mancanti: niente target o piano assente | `dati_insufficienti` con elenco; nessuna proposta numerica inventata |
| C9 | Versione stale: diario cambia dopo generazione, poi approve | `409 proposta_scaduta`, piano invariato, UI offre ricalcolo |
| C10 | Ruoli: coach tenta approve nutrizionale; atleta altro atleta; admin | `403` server per tutti; UI senza azione; nutrizionista approva; atleta approva solo se policy auto e entro limiti |
| C11 | Fuori limiti: scarto +900 kcal, un solo pasto rimanente | Proposta parziale entro limiti + scarto residuo dichiarato; approvazione professionale richiesta |
| C12 | Rollback dopo approve, nessun pasto consumato | Piano precedente ripristinato come nuova versione; audit completo |
| C13 | Rollback dopo pasto consumato | `409`; suggerita nuova proposta dai dati reali |
| C14 | Offline: approve accodata, nel frattempo diario cambia | Alla sync `409`, nessuna applicazione silenziosa, messaggio chiaro |
| C15 | Retry/idempotenza: doppio invio approve stessa chiave | Una sola versione piano, stesso esito |
| C16 | Sotto soglia: scarto +40 kcal | Nessuna proposta/avviso; indicatore passivo |
| C17 | Fine giornata / primo pasto rimanente passato | Proposta scaduta con motivo; nessuna modifica retroattiva |
| C18 | Preferenza/esclusione atleta nelle alternative | Esclusioni rispettate; preferenze ordinano solo |
| C19 | Doppio trigger ravvicinato | Una sola proposta attiva; precedente scaduta con motivo |
| C20 | UI 320/390/1440, tastiera/focus, stati errore/vuoto | Prima/dopo leggibile senza scroll orizzontale; azioni raggiungibili da tastiera; focus visibile |

## 11. Decisioni aperte per Filippo/professionisti

1. Default limiti §6 (soglie trigger, ±35% pasto, minimi, tolleranza giorno).
2. Policy pilota: approvazione professionale obbligatoria o auto-atleta entro limiti.
3. Nutricoach: potere di approvazione nutrizionale pieno o solo proposta.
4. Fuso orario per-atleta ora o dopo il pilota (default Europe/Rome dichiarato).
