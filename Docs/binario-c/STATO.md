# Binario C — Integrazioni/Notifiche: stato

**Stato corrente.** I file e il test Telegram della PR #26 sono recuperati
nella [PR #29](https://github.com/quadrellif90-collab/fuel-coach/pull/29).
Per proseguire, usare l'[handoff](../AGENT-HANDOFF.md). Le prove con account
di servizi reali restano da fare su recapiti o account autorizzati.

## Registro storico · 15 dicembre 2026

Aggiornato: 15/12/2026. Base: PR #23 `agent/sec-01-12` @ `492f093` (SEC in
revisione, draft, non merged). Copia isolata: `~/workspace/fuel-coach-int/repo`
(da `~/workspace/fuel-coach-sec-01-12/repo`, contenuto equivalente a `492f093`:
33 file SEC + `Docs/DECISIONI.md` con D-01). Nessun file di altri binari
modificato: solo `Docs/binario-c/` e un test contratto separato. Nessuna
credenziale, nessun provider reale, produzione/Supabase/Render non toccati.

## Stato onesto

| Task | Stato | Evidenza |
|---|---|---|
| INT-01 matrice verità | **In revisione** (documento pronto, claim/UI non ancora allineati) | `INT-01-matrice-servizi.md`: 24 voci con stato A/P/C/O/R, entry point, claim consentiti, blocchi, privacy, prossima prova, chiusura |
| NOT-01 preparazione Telegram | **In revisione** (preparazione pronta, prova reale non eseguita) | `NOT-01-telegram-qa.md`: flusso, ruoli post-SEC, gap, checklist QA 20 passi, pass/fail, rollback |
| Pubblicazione branch/PR | **Bloccata su approvazione GitHub** | Creazione `agent/int-notifiche` da `agent/sec-01-12` richiesta il 15/12/2026: carta di approvazione scaduta, azione non eseguita. Verifica remota successiva: branch assente (404). Lavoro locale pronto, nessuna duplicazione. |

Nessun servizio è dichiarato «provato reale» (R). Telegram e integrazioni
principali sono C+O (cablati, provati offline/mock).

## Prove eseguite (locali/offline, 15/12/2026)

- `npm run check` → OK (exit 0).
- `node scripts/secrets-check.js` → «Nessun segreto in 290 file».
- Test mirati esistenti + nuovo contratto:
  `node --test test/binario-c-telegram-contract.test.js test/channels.test.js
  test/comms.test.js test/a7-comms.test.js test/integrations.test.js
  test/oauth.test.js test/strava-webhook.test.js test/sync.test.js
  test/mailer.test.js test/ingest.test.js test/ics.test.js test/share.test.js`
  → **136/136 pass** (129 esistenti + 7 nuovi contratto Telegram).
- Suite completa non rieseguita in questo binario (nessun codice applicativo
  modificato; base SEC già 859/859): da eseguire dal coordinatore sullo SHA
  candidato prima di qualsiasi merge.

## Risultati chiave

- Contraddizioni da correggere: USDA in UI ma mai interrogata; FatSecret
  sempre in errore dal percorso utente; Garmin «salute» in UI senza percorso
  provato; transazione Polar AccessLink potenzialmente incompleta; segreto
  webhook Telegram casuale per processo se non fissato in ambiente.
- Gap Telegram prima del pilota: dedup `update_id` assente (note duplicate su
  replay), `/start` in chat di gruppo non rifiutato, scollegamento senza
  pulsante dedicato, quiet hours solo per comunicazioni pianificate.
- Assenti dichiarati: TrainingPeaks/Wahoo/JOIN diretti, Web Push. Bridge via
  Intervals.icu è il percorso onesto per Wahoo/Polar/COROS e sedute Garmin.

## Blocchi e decisioni proprietario

- **D-03 (canale app chiusa, entro 20/12/2026):** default piano = Telegram
  provato subito + Web Push prodotto, email recupero/report, WhatsApp solo
  template. Sblocca NOT-01..05. In attesa di conferma Filippo.
- **D-08 (integrazioni commerciali, entro 24/01/2027):** default = Strava/
  Intervals/Garmin provati; TrainingPeaks/Wahoo/JOIN solo con accesso reale;
  COROS partner. Sblocca INT-01..09. In attesa di conferma Filippo.
- **Approvazione GitHub:** serve Filippo presente per creare branch
  `agent/int-notifiche`, snapshot-push dei 4 file del binario C e PR draft
  stacked verso `agent/sec-01-12`. Gate merge/deploy invariati: nessuna
  autorizzazione data né richiesta qui.
- SEC resta in revisione: questo binario è stacked sopra PR #23 e ne eredita
  i gate (CI su SHA finale, staging/restore, prove provider reali).

## Prossima azione

1. Filippo presente: approvare creazione branch + push + PR draft (4 file:
   `Docs/binario-c/INT-01-matrice-servizi.md`,
   `Docs/binario-c/NOT-01-telegram-qa.md`, `Docs/binario-c/STATO.md`,
   `test/binario-c-telegram-contract.test.js`).
2. Confermare D-03 (e in prospettiva D-08) o registrare alternativa in
   `Docs/DECISIONI.md` tramite coordinatore.
3. Con staging QA e bot QA: eseguire checklist NOT-01; correggere dedup
   update e rifiuto chat di gruppo prima del pilota (SEC-16/NOT-01).
4. Coordinatore/binario B: allineare UI USDA/FatSecret/Garmin-salute alla
   matrice (FOOD-04/INT-04/INT-10).
