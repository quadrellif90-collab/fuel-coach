# Binario D — Stato Pilota/Commerciale

**Stato corrente.** I documenti della PR #27 sono recuperati nella
[PR #29](https://github.com/quadrellif90-collab/fuel-coach/pull/29).
Il pilota resta in preparazione. Il registro di validazione delle formule
([FORMULE-E-SOGLIE.md](../FORMULE-E-SOGLIE.md)) e le fixture **solo
sintetiche** ([fixture-sintetiche-formule.json](fixture-sintetiche-formule.json))
sono pronti e verificati dal test; la revisione scientifica/professionale e il
consenso informato alla revisione restano bozze/bloccati, e nessun
partecipante, consenso o dato reale è stato raccolto. Seguire l'[handoff](../AGENT-HANDOFF.md)
per la ripresa e registrare privacy, backup e autorizzazioni prima degli inviti.

## Registro storico · 15 dicembre 2026

> Aggiornato: 15/12/2026 · Piano §4.1 binario D, Epic 9–11.
> Base: `agent/sec-01-12` @ `492f093c0b56ee24471dc950d8b823f8d5418247`
> (PR #23 draft, SEC-01..12 **in revisione**, D-01 confermata).
> Copia isolata locale: `~/workspace/fuel-coach-pilot/repo`, derivata dalla
> copia SEC; solo documenti nuovi in `Docs/pilota/`, nessun codice, piano,
> handoff o file di altri binari modificati.
> **Nessun contatto reale, nessun invio, nessun dato reale, nessuna
> credenziale, nessuna produzione/provider toccati.**

## Pubblicazione

- Branch previsto: `agent/pilot-prep` da `agent/sec-01-12` (@492f093),
  PR draft stacked verso `agent/sec-01-12`.
- Stato remoto verificato in sola lettura il 15/12/2026: head
  `agent/sec-01-12` = `492f093c0b56ee24471dc950d8b823f8d5418247`;
  `agent/pilot-prep` **assente** (404 su list_commits).
- La creazione del branch ha richiesto approvazione GitHub e la carta è
  scaduta senza risposta: **nessuna scrittura remota effettuata, nessun
  retry**. I documenti sono pronti in locale per snapshot-push e PR draft
  appena il proprietario è presente per approvare.

## Attività

| ID | Stato | Prova documentale | Residuo / gate |
|---|---|---|---|
| PIL-01 | Preparata, non avviata | [PIL-01-02-reclutamento-baseline.md](PIL-01-02-reclutamento-baseline.md): criteri inclusione/esclusione coach+nutrizionista/nutricoach+≥5 atleti, ruoli, script outreach breve/lungo/follow-up, scheda qualificazione, consensi | D-05 segmento, gate SEC/PRIV/backup, approvazione proprietario prima di qualsiasi contatto; partecipanti da reclutare |
| PIL-02 | Preparata, non avviata | Stesso documento: baseline settimana 0, cadenza 4 settimane lun/mer/ven, metriche e soglie continue/correct/stop, rischi/abbandono; [template-registro-pilota.md](template-registro-pilota.md) senza dati reali | Baseline reale da misurare prima dell'uso; soglie da confermare col proprietario in settimana 0 |
| PRIV-01 | Gap analysis pronta, non approvata | [PRIV-01-gap-pre-pilota.md](PRIV-01-gap-pre-pilota.md): ruoli GDPR, informativa, consensi salute/AI/notifiche/integrazioni, DPA/subfornitori, registro, DPIA, retention/cancellazione/export, breach, allegati, backup/staging, checklist owner/legale | Decisione ruoli GDPR, revisione consulente competente, DPA raccolti, prove tecniche cancellazione/restore; non è consulenza legale definitiva |
| BENCH-01 | Protocollo pronto, non eseguito | [BENCH-01-protocollo-benchmark.md](BENCH-01-protocollo-benchmark.md): scenari identici vs FoodCoach/Hexis/Fuelin, account leciti, tempi/errori/assistenza, diario/barcode/pasti rimanenti/cambio carico/gara/staff, evidenze, limiti statistici e claim consentiti | DAY-08 percorso quotidiano, account competitor leciti, riverifica piani/prezzi il giorno del test |
| COM-01 | Bozza pronta, non presentata | [COM-01-packaging-founding.md](COM-01-packaging-founding.md): segmento ipotesi, promessa, offerta pilota/founding, prezzi ipotesi da testare, obiezioni, demo 15 minuti, decisioni D-02..D-05 con opzioni/default/conseguenze | Decisioni Filippo D-02..D-05 (default ≠ decisioni), test prezzo COM-02 con ≥5 studi, contratto/DPA COM-03 dopo PRIV-01 |
| Validazione formule | Registro e fixture sintetiche pronti; validazione professionale non approvata | [FORMULE-E-SOGLIE.md](../FORMULE-E-SOGLIE.md): formule, soglie, input e unità, limiti, astensioni, contraddizioni D-01–D-12; [fixture-sintetiche-formule.json](fixture-sintetiche-formule.json): casi solo sintetici per dati completi/incompleti, unità sbagliate, estremi, allenamenti brevi/lunghi/intensi, gara multi-ora, allergeni/preferenze e astensioni | Revisione registrata del responsabile nutrizionale/scientifico, decisione sulle contraddizioni D-01–D-06 e D-10, consenso alla revisione; nessun dato reale |

## Verifiche eseguite

- Coerenza con piano §4.1/Epic 9–11, D-01 confermata, PILOT.md e
  COMMERCIAL.md esistenti (integrati, non sostituiti).
- Link interni relativi verificati sui file nuovi (script locale).
- Secrets check del repository eseguito sui file presenti in copia locale.
- Nessun test codice eseguito: modifica esclusivamente documentale, come
  da perimetro binario D; dichiararlo in PR.

## Blocchi e decisioni del proprietario

1. **Approvazione GitHub** per creare `agent/pilot-prep`, snapshot-push dei
   soli file `Docs/pilota/` e apertura PR draft stacked verso
   `agent/sec-01-12` (nessun merge/deploy).
2. **D-02** repository pubblico/privato, **D-03** canale app chiusa,
   **D-04** hosting pilota, **D-05** segmento iniziale: opzioni, default
   consigliati e conseguenze in
   [COM-01 §7](COM-01-packaging-founding.md). I default non sono decisioni.
3. Gate pilota reale: SEC-01..12 chiusa in revisione, PRIV-01 approvata da
   proprietario/consulente, staging/backup esterno/restore isolato provati.

## Prossima azione

Con Filippo presente: approvare la scrittura GitHub per branch
`agent/pilot-prep` + snapshot-push + PR draft stacked; in parallelo
decidere D-02..D-05. Solo dopo gate verdi e approvazione esplicita:
primo contatto di reclutamento PIL-01.
