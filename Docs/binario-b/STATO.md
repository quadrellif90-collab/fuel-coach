# Binario B — Stato (Percorso quotidiano)

## Stato corrente · 16 dicembre 2026

- Il lavoro della [PR #24](https://github.com/quadrellif90-collab/fuel-coach/pull/24)
  è recuperato in [PR #29](https://github.com/quadrellif90-collab/fuel-coach/pull/29)
  insieme alla sicurezza. Per commit e flusso di collaudo vedere
  l'[handoff](../AGENT-HANDOFF.md).
- FOOD-01 ha una prima implementazione nel Diario atleta. Riusa la
  fotocamera e la registrazione esistenti, distingue codice sconosciuto e
  fonte indisponibile e blocca l'aggiunta se mancano i macronutrienti.
  Prove locali su Chromium e WebKit con provider simulato a 320, 390 e
  1440 px, salvataggio reale nell'archivio locale e fallback alla
  tastiera. L'esito sul commit candidato è nella CI della PR.
- Restano la prova con fotocamera fisica, la verifica con Open Food Facts
  in QA e il comando di annullamento immediato. La riga in Diario mantiene
  il comando Elimina. Per DAY-02 serve la validazione dei limiti e dei
  ruoli di approvazione da parte del professionista.
- Una ricerca dal candidato verso Open Food Facts ha restituito un prodotto
  con macronutrienti e dichiarazione allergeni. Il browser è stato
  collaudato con la risposta simulata. Performance mostra di nuovo
  **Temi** nella barra compatta. La prova desktop apre il dialogo da
  tastiera, lo chiude con Escape e verifica il ritorno del focus.
- Il clic intermittente su **Decisione settimanale** è stato riprodotto
  su WebKit. Il puntatore iniziava sul pulsante e, durante lo scorrimento,
  terminava sul paragrafo vicino. Tolto lo scorrimento animato globale,
  il percorso completo gara/decisione è passato 7 volte su 7 in locale.

## Registro storico · 15 dicembre 2026

Base prevista: `agent/day-pasti-rimanenti` sopra
`agent/sec-01-12` @ `492f093c0b56ee24471dc950d8b823f8d5418247` (PR #23 draft
verso `codex/fuel-coach-audit-5691`, PR #22 draft). SEC in revisione.
Nessun merge, nessun deploy, nessun provider reale toccato.

## Stato onesto

| ID | Stato | Evidenza |
|---|---|---|
| DAY-01 specifica pasti rimanenti | **Pronta per revisione** (documento) | `Docs/binario-b/DAY-01-pasti-rimanenti.md`: trigger, input/output, stati/versioni, allergeni/preferenze, limiti, approvazioni D-01, scadenza, rollback, audit, offline/retry, contratto API proposto, 20 casi di test. Motore DAY-02 non implementato, come da compito. |
| FOOD-01 barcode diario moderno | **Disegno pronto, implementazione NON fatta** | `Docs/binario-b/FOOD-01-barcode-diario.md`: analisi codice esistente (endpoint, OFF, scansione legacy, diario moderno senza barcode), gap, disegno, test di contratto. Codice e prove UI restano da fare: vedi blocchi. |
| Branch/PR Binario B | **Non pubblicati** | Approvazione GitHub scaduta alla creazione branch; remoto riverificato: branch assente, nessuna duplicazione. Documenti pronti in locale nella copia isolata. |

## Prove eseguite in questa tranche

- Lettura: `~/memory/topics/fuel-coach.md`, `AGENTS.md` repo, piano §4.1/§8/§9,
  connettore GitHub + procedura snapshot-push.
- Remoto (sola lettura): head `agent/sec-01-12` =
  `492f093c0b56ee24471dc950d8b823f8d5418247` confermato via `list_commits`;
  `agent/day-pasti-rimanenti` assente (404) prima e dopo il tentativo.
- Schema `create_branch` ispezionato da `list-tools`: `branch`, `from_branch`
  opzionale; il tentativo usava `from_branch: agent/sec-01-12` (head = base
  richiesta). Approvazione scaduta (`approval_expired`): azione non eseguita.
- Analisi statica barcode: `server.js` `/api/barcode`, `integrations.js`
  `searchOpenFoodFactsByBarcode`, `app.js` `scanBarcode`/`foodLogCard`,
  `extras.js` `tabDiario`, `nutrition.js` allergeni.
- Copia isolata preparata in `~/workspace/fuel-coach-day/repo` dalla copia SEC.

## Prove NON eseguite (dichiarate)

- Nessun test locale/offline, check, secrets check o prova UI 320/390/1440:
  la copia isolata ha attivato un controllo di rischio esecuzione e il codice
  della copia non è stato eseguito in attesa di conferma esplicita di Filippo
  a procedere nonostante l'avviso. I documenti di questa tranche sono solo
  Markdown nuovo sotto `Docs/binario-b/`; nessun file di codice modificato.
- Corrispondenza byte-per-byte copia locale ↔ `492f093` non riverificata
  eseguendo git nella copia (stesso blocco); la base remota è confermata,
  la pubblicazione avverrà comunque solo con i 3 documenti nuovi sopra il
  branch creato da `agent/sec-01-12`, con controllo divergenze snapshot-push.

## Blocchi e decisioni necessarie

1. **Approvazione GitHub**: Filippo presente per le card di creazione branch,
   push snapshot e apertura PR draft stacked verso `agent/sec-01-12`
   (batch unico, senza riprovare a vuoto).
2. **Conferma esecuzione copia isolata** nonostante il controllo di rischio,
   per test/check/UI locali (scope già confermato in passato: copia isolata,
   offline, niente credenziali/produzione).
3. Decisioni DAY-01 §11: default limiti/soglie, policy approvazione pilota,
   potere nutricoach, fuso per-atleta.
4. FOOD-01 §3.4: modifica minima `integrations.js` (502 vs 404, allergeni
   OFF) approvata o rimandata; permessi endpoint restano Binario A.

## Prossima azione

Con Filippo presente: creare `agent/day-pasti-rimanenti` da
`agent/sec-01-12`, pubblicare i 3 documenti `Docs/binario-b/` via
snapshot-push (manifest NUL fuori sorgente, esclusione sync, verifica
divergenze, sync record solo dopo SHA confermato), aprire PR draft stacked
verso `agent/sec-01-12` con obiettivo/prove/residui/gate, verificare
PR/head/files. Poi, sbloccata l'esecuzione locale: implementare FOOD-01 §3
con test §4 e prove UI; DAY-02 solo dopo revisione/decisioni DAY-01.
