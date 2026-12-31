# Monitoraggio esterno — configurazione, avvisi, soglie e limiti

Documento operativo del monitor esterno di Fuel Coach (voce **M1-03** della
roadmap). Il monitoraggio gira fuori dall'infrastruttura primaria, legge solo
le rotte pubbliche del servizio e non usa dati personali né segreti nei
messaggi.

## 1. Verifica di M1-03 e degli strumenti presenti

Verificato il 31/12/2026:

- **M1-03** in `ROADMAP.md` è un passo **manuale** (`ROADMAP.md`,
  `roadmap.js`): «un monitor esterno su /opsz con un avviso». Finora il codice
  del monitor non era nel repository; con questa versione `monitor.js`,
  `scripts/monitor-external.js` e il workflow `Monitor esterno` sono nel
  repository, ma l'attivazione dello scheduler e la prova di un avviso reale
  restano da fare. M1-03 resta quindi manuale e non barrato.
- **Render**: il servizio di produzione `srv-dc277jmk1f9s73cbot80` è
  **sospeso dal billing** (`suspenders: ["billing"]`). Il 31/12/2026 `/healthz`,
  `/api/ping` e `/opsz` rispondono `503` «This service has been suspended»; la
  produzione resta 5.187.0 e i rilasci di 5.188.0–5.200.0 sono in attesa. Non è
  stato fatto alcun deploy in produzione.
- **UptimeRobot**: in `Docs/ADMIN.md` risultano due monitor storici configurati
  il 29/11/2026 — `804845827` su `/readyz` e `804847878` su `/opsz` — con
  intervallo di cinque minuti e contatto email. Oggi non sono stati riaperti né
  modificati (serve l'accesso all'account del titolare) e non sono collegati a
  questo codice: restano una configurazione manuale da verificare.
- **GitHub Actions**: il repository è pubblico e i workflow girano sui push (sul
  commit `3b682dc` la CI ha eseguito test, copertura, browser, segreti e
  roadmap; il solo job Node 20 è caduto su una prova di memoria non legata a
  questo lavoro). I workflow pianificati del progetto restano ad avvio manuale
  (`backup.yml`, `keepalive.yml`); il nuovo `monitor.yml` nasce con
  `workflow_dispatch` e la pianificazione pronta ma commentata.
- **`scripts/sync-status.js`**: esiste per l'allineamento desktop/GitHub/Render,
  ma richiede `RENDER_API_KEY`, `SUPABASE_ACCESS_TOKEN` e `RESEND_API_KEY`,
  non configurate in questa sessione: non è stato usato come monitor e non è
  stato modificato.
- **Dipendenze**: nessuna dipendenza npm nuova, nessun account nuovo, nessun
  servizio a pagamento attivato, nessuna modifica all'archivio dell'app.

## 2. Come funziona e perché è indipendente

Componenti aggiunti in questo giro:

- `monitor.js`: logica pura, senza dipendenze npm. Legge solo le rotte
  pubbliche `/healthz`, `/readyz`, `/opsz` (GET, senza cookie, tempo massimo
  10 secondi, risposta limitata a 32 KB, redirect non seguiti) e, solo se
  richiesto, l'ultima esecuzione del workflow di backup su GitHub tramite
  `GET https://api.github.com/repos/<owner>/<repo>/actions/workflows/<file>/runs?per_page=1`
  con il token GitHub già disponibile (`GITHUB_TOKEN`, permesso
  `actions: read`). Non scrive nulla nell'archivio e non chiama rotte private.
- `scripts/monitor-external.js`: riga di comando che raccoglie le risposte,
  valuta gli avvisi, decide la notifica, la consegna, salva lo stato in un file
  JSON (modalità `0600`, solo metadati operativi) e scrive il riepilogo del job
  in `GITHUB_STEP_SUMMARY`. Uscita: `0` nessun avviso, `2` avvisi presenti o
  notifica non consegnata, `1` configurazione o errore interno.
- `.github/workflows/monitor.yml`: workflow GitHub Actions **indipendente da
  Render e Supabase** (runner `ubuntu-latest`, Node 22). Avvio a mano
  (`workflow_dispatch`); lo stato fra un giro e l'altro passa da
  `actions/cache/restore` / `actions/cache/save` sul file `monitor-state.json`
  (cache effimera, non un database). Include l'ultimo commit (`--expected-since`)
  e controlla il workflow di backup (`--check-backup-workflow`).
- `test/monitor.test.js`: prove sugli scenari di guasto, sulla deduplica, sul
  contenuto dei messaggi e sulla riga di comando con un server HTTP locale.
- `Docs/MONITORAGGIO-ESTERNO.md`: questo documento.

Il monitor rileva disponibilità, lavoro periodico/cron fermo o non eseguito,
backup mancante o vecchio, deploy non allineato alla versione attesa, riavvio
inatteso senza deploy e — se richiesto — il fallimento o la mancanza del
workflow di backup indipendente. Un servizio spento o sospeso risponde `503` e
viene segnalato come disponibilità giù: il monitor non dipende dal servizio
per funzionare.

## 3. Configurazione

Variabili del workflow GitHub (Settings → Secrets and variables → Actions) o
opzioni della riga di comando; nessun segreto va scritto nel repository o in un
file di configurazione.

| Variabile | Opzione CLI | Predefinito | A cosa serve |
| --- | --- | --- | --- |
| `MONITOR_SITE_URL` (o `SITE_URL`) | `--site` | `https://fuel-coach.onrender.com` | indirizzo pubblico da controllare; solo `https://` (eccezione: `http://` su `127.0.0.1`/`localhost` per le prove); credenziali nell'URL rifiutate |
| `MONITOR_EXPECTED_VERSION` | `--expected-version` | versione di `package.json` | versione che `/healthz` deve dichiarare per considerare riuscito il deploy |
| `MONITOR_EXPECTED_SINCE` | `--expected-since` | nessuno (nel workflow: data del commit `HEAD`) | istante del commit atteso; entro la tolleranza il disallineamento di versione non è un avviso |
| `MONITOR_WORK_STALE_MINUTES` | `--work-stale-minutes` | `25` | minuti oltre i quali il lavoro periodico è fermo (stessa soglia di `readiness.js`) |
| `MONITOR_BACKUP_WARN_HOURS` | `--backup-warn-hours` | `36` | ore oltre le quali il backup non è recente (attenzione) |
| `MONITOR_BACKUP_MAX_HOURS` | `--backup-max-hours` | `72` | ore oltre le quali il backup è troppo vecchio (critico) |
| `MONITOR_TIMEOUT_MS` | `--timeout-ms` | `10000` | tempo massimo per ogni richiesta |
| `MONITOR_RESTART_WINDOW_HOURS` | `--restart-window-hours` | `6` | finestra in cui un riavvio senza deploy viene segnalato |
| `MONITOR_REPEAT_ALERT_HOURS` | `--repeat-alert-hours` | `12` | silenzio fra due promemoria dello stesso avviso |
| `MONITOR_DEPLOY_GRACE_MINUTES` | `--deploy-grace-minutes` | `15` | tolleranza dopo il commit prima di segnalare il deploy mancato |
| `MONITOR_BACKUP_WORKFLOW_LOOKBACK_HOURS` | `--backup-workflow-lookback-hours` | `36` | ore entro cui un fallimento del workflow di backup conta |
| `MONITOR_CHECK_BACKUP_WORKFLOW` | `--check-backup-workflow` | spento | legge l'ultima esecuzione del workflow di backup su GitHub |
| `MONITOR_REQUIRE_BACKUP_WORKFLOW` | `--require-fresh-backup-workflow` | spento (`0`) | richiede un successo recente del workflow di backup, non solo l'assenza di fallimenti |
| `MONITOR_BACKUP_WORKFLOW` | `--backup-workflow` | `backup.yml` | file del workflow di backup da interrogare |
| `MONITOR_STATE_FILE` | `--state-file` | nessuno (nel workflow: `monitor-state.json`) | file JSON di stato per deduplica e recupero; senza, ogni giro riparte da zero |
| `GITHUB_REPOSITORY` | `--github-repo` | variabile del runner | repository di cui leggere il workflow di backup |
| `GITHUB_TOKEN` (o il nome dato a `--github-token-env`) | `--github-token-env` | `GITHUB_TOKEN` | token per la lettura del workflow; serve il permesso `actions: read` |
| `MONITOR_WEBHOOK_URL` | — | nessuno | webhook HTTPS che riceve un POST JSON quando c'è una notifica da mandare |
| `MONITOR_TELEGRAM_TOKEN`, `MONITOR_TELEGRAM_CHAT_ID` | — | nessuno | canale Telegram facoltativo (servono entrambi); il token resta in un secret e non compare nei messaggi |
| `GITHUB_STEP_SUMMARY` | — | fornita da Actions | file del riepilogo del job |

Altre opzioni: `--no-notify` (calcola e stampa gli avvisi senza mandare
notifiche), `--json` (risultato in JSON), `--help`.

Esempi:

```bash
# controllo a mano senza inviare notifiche
node scripts/monitor-external.js --no-notify --json

# controllo completo con stato e workflow di backup
node scripts/monitor-external.js \
  --state-file monitor-state.json \
  --expected-since "$(git show -s --format=%cI HEAD)" \
  --check-backup-workflow
```

Nel workflow GitHub: **Actions → Monitor esterno → Run workflow**. Per
accendere il controllo periodico (ogni mezz'ora, minuti 17 e 47) togliere il
commento alle righe `schedule:` / `- cron: '17,47 * * * *'` in
`.github/workflows/monitor.yml`. La pianificazione è deliberatamente
commentata: finché Render è sospeso ogni giro fallirebbe con un avviso, e
l'attivazione richiede la decisione del titolare (vedi §6).

## 4. Avvisi, soglie e deduplica

Ogni avviso ha `codice`, `gravità` (`critical` o `warning`), `titolo`,
`dettaglio` (al massimo 400 caratteri) e `azione` suggerita (al massimo 400
caratteri). I valori predefiniti vengono da `readiness.js` (`OPS_WINDOWS`: 25
minuti per il lavoro periodico, 36 ore di attenzione e 72 ore di stop per il
backup).

| Codice | Gravità | Condizione | Soglia predefinita | Azione suggerita |
| --- | --- | --- | --- | --- |
| `availability-down` | critico | `/healthz` non risponde `200` con `ok: true` e JSON valido (errore di rete, timeout, HTTP 503, risposta non JSON) | tempo massimo 10 s | verificare il servizio su Render e i log; riavviare o ripetere il deploy |
| `not-ready` | critico | `/healthz` è vivo ma `/readyz` non è `ready: true`, oppure `/opsz` dichiara `ready: false` | — | controllare archivio e collegamento Supabase, poi i log di avvio |
| `opsz-unavailable` | critico | `/healthz` è vivo ma `/opsz` non dà JSON valido (nemmeno con `503`) | — | controllare la rotta `/opsz` e i log del servizio |
| `service-unhealthy` | critico | `/opsz` risponde con `ok` falso o stato diverso da `200`, senza altri avvisi già aperti | — | aprire `/opsz` e controllare cron, backup e archivio |
| `cron-stuck` | critico | `cron` non è attivo, oppure `workMinutes` manca o supera la soglia | 25 minuti | controllare il lavoro periodico e i log; verificare che `/readyz` o `/api/ping` vengano interrogati |
| `backup-missing` | critico | `/opsz` non riporta alcuna ricevuta di backup (`backupHours: null`) | — | eseguire il backup e controllare il workflow Backup dati |
| `backup-too-old` | critico | `backup` falso oppure `backupHours` oltre il limite massimo | 72 ore | controllare il backup giornaliero e registrare una nuova ricevuta |
| `backup-old` | attenzione | `backupRecent` falso oppure `backupHours` oltre la soglia di attenzione | 36 ore | controllare il workflow Backup dati e la ricevuta dell'ultima copia |
| `deploy-failed` | critico | `/healthz` dichiara una versione diversa da quella attesa, fuori dalla finestra di tolleranza dal commit | tolleranza 15 minuti | controllare il deploy su Render e i log della build |
| `restart-unexpected` | attenzione | `uptimeMinutes` è sceso rispetto al giro precedente con la stessa versione, senza un avviso di disponibilità precedente e dopo almeno 10 minuti di uptime | finestra 6 ore | controllare un riavvio o una sospensione Render |
| `backup-workflow-failed` | critico | l'ultima esecuzione del workflow di backup è fallita (failure, timed_out, cancelled, startup_failure, action_required) entro la finestra | 36 ore | aprire Actions → Backup dati, rileggere il log e rilanciare il backup |
| `backup-workflow-old` | critico | `--require-fresh-backup-workflow` attivo e l'ultimo successo del workflow manca o è più vecchio della finestra | 36 ore | avviare Actions → Backup dati o riattivare la pianificazione |
| `backup-workflow-missing` | critico | `--require-fresh-backup-workflow` attivo e il workflow non ha esecuzioni | — | avviare Actions → Backup dati e controllare il workflow |
| `backup-workflow-unchecked` | attenzione | il controllo del workflow è richiesto ma la lettura GitHub non riesce (token o permesso `actions: read`, rete) | — | controllare il token del workflow e il permesso `actions: read` |

Deduplica e recupero (`planNotification` e `nextState` in `monitor.js`):

- un avviso nuovo parte subito; lo stesso insieme di codici non viene ripetuto
  prima di `MONITOR_REPEAT_ALERT_HOURS` (predefinito 12 ore), poi arriva un
  promemoria;
- se l'insieme dei codici cambia (avviso nuovo o risolto) parte una notifica
  aggiornata;
- quando tutti gli avvisi rientrano parte una sola notifica di recupero;
- se l'invio fallisce, lo stato non segna la notifica come consegnata e il giro
  successivo riprova;
- lo stato contiene solo `checkedAt`, `ok`, `alertCodes`, `lastNotifiedAt`,
  `lastNotifiedCodes`, `lastKind`, `uptimeMinutes` e `versionSeen`: nessun dato
  personale e nessun segreto.

## 5. Contenuto delle notifiche

Il messaggio testuale (webhook e Telegram) e il payload JSON del webhook non
contengono nomi, email, identificativi di atleti, contenuti dell'archivio,
token né chiavi: nessun dato personale e nessun segreto esce dal monitor.
Contengono solo l'indirizzo pubblico del sito, l'ora del controllo, la
versione live e attesa, i conteggi operativi (uptime, età del lavoro periodico,
età del backup, stato del workflow) e gli avvisi con codice, titolo, dettaglio
e azione. Esempio:

```text
Fuel Coach · monitor esterno
Sito: https://fuel-coach.onrender.com
Controllo: 2026-12-31T10:00:00.000Z
Stato: 1 avviso (1 critici, 0 attenzione)
[CRITICO] availability-down — Servizio non raggiungibile
Dettaglio: /healthz: HTTP 503
Azione: Verifica il servizio su Render e i log; riavvia il servizio o ripeti il deploy se necessario.
```

Payload JSON del webhook (`POST`, `Content-Type: application/json`):

```json
{
  "kind": "alert",
  "site": "https://fuel-coach.onrender.com",
  "checkedAt": "2026-12-31T10:00:00.000Z",
  "ok": false,
  "alerts": [
    {
      "code": "availability-down",
      "severity": "critical",
      "title": "Servizio non raggiungibile",
      "detail": "/healthz: HTTP 503",
      "action": "Verifica il servizio su Render e i log; riavvia il servizio o ripeti il deploy se necessario."
    }
  ],
  "facts": {
    "version": "5.187.0",
    "expectedVersion": "5.200.0",
    "uptimeMinutes": null,
    "workMinutes": null,
    "backupHours": null,
    "backup": false,
    "backupRecent": false,
    "cron": false,
    "ready": false,
    "workflow": null
  }
}
```

Se non è configurato alcun canale, il monitor esce comunque con codice `2` in
presenza di avvisi: il job fallito e il riepilogo di Actions sono il segnale di
ripiego. Se il webhook o Telegram non rispondono `2xx`, l'uscita è `2` e il
giro successivo ritenta.

## 6. Proposta per lo scheduler esterno e requisiti (in attesa di approvazione)

Nessuno scheduler nuovo è stato attivato: niente account, niente chiavi, niente
piani a pagamento, `schedule` ancora commentato. Le opzioni, con i requisiti,
sono le seguenti e attendono l'approvazione del titolare.

**Opzione A — GitHub Actions pianificato su questo repository (costo zero sul
repository pubblico).** Requisiti: togliere il commento a `schedule` in
`.github/workflows/monitor.yml` (o autorizzare un altro intervallo, per
esempio ogni ora); configurare `MONITOR_WEBHOOK_URL` oppure
`MONITOR_TELEGRAM_TOKEN` + `MONITOR_TELEGRAM_CHAT_ID` nei secret del
repository; decidere se attivare `MONITOR_REQUIRE_BACKUP_WORKFLOW`; accettare
che, finché Render è sospeso, ogni giro fallisca con l'avviso di disponibilità.
Costo: incluso nelle Actions del repository pubblico; stato deduplica nella
cache GitHub (effimera, può essere svuotata).

**Opzione B — sonda HTTP su un servizio esterno già autorizzato (UptimeRobot o
cron-job.org).** Requisiti: accesso all'account esistente del titolare (i
monitor UptimeRobot storici sono in `Docs/ADMIN.md`), destinatario dell'avviso
(email o webhook), verifica di un avviso di prova. Controlla `/readyz` e `/opsz`
ogni cinque minuti; `/opsz` risponde `503` quando `ok` è falso, quindi copre
disponibilità, lavoro periodico fermo e backup oltre 72 ore. Non copre da solo
`deploy-failed` né `restart-unexpected` (servono il confronto con la versione
attesa e lo stato del giro precedente, cioè `scripts/monitor-external.js`).
Nessun account nuovo; nessun costo se si resta nel piano gratuito esistente.

**Opzione C — servizio di monitoraggio a pagamento (per esempio UptimeRobot a
pagamento, Better Stack, Healthchecks.io).** Requisiti: scegliere il fornitore
e il piano, creare l'account, approvare il costo (da verificare col fornitore:
non è stato chiesto né attivato nulla), configurare destinatario e webhook,
provare un avviso reale. Utile solo se servono controlli più frequenti,
escalation o contatti multipli; il codice del monitor resta lo stesso.

Requisiti comuni a tutte le opzioni: un destinatario e un canale (webhook,
Telegram o email), i segreti solo nei secret di GitHub o del fornitore, la
prova di un avviso reale ricevuto, la conferma delle soglie (lavoro 25 minuti,
backup 36/72 ore, tolleranza deploy 15 minuti, promemoria 12 ore) e la
decisione su chi interviene. La pianificazione automatica si attiva solo dopo
l'approvazione; l'eventuale deploy in produzione resta un'autorizzazione
separata.

## 7. Limiti e rischi residui

- **Nessuno scheduler attivo**: il monitor è nel repository ma parte solo a
  mano; senza una corsa periodica non arriva nessun avviso automatico. M1-03
  resta manuale finché lo scheduler non è attivo e non è stato ricevuto un
  avviso di prova.
- **Render sospeso**: il 31/12/2026 le sonde rispondono `503` «This service has
  been suspended». Il monitor lo segnala correttamente, ma non è possibile
  dimostrare ora il rilevamento su un servizio sano né il recupero; la
  produzione resta 5.187.0 finché il servizio non viene riattivato.
- **GitHub Actions**: la pianificazione di `monitor.yml` è commentata; i
  workflow pianificati del progetto non partono da soli. Lo stato di deduplica
  vive in una cache GitHub (può essere eliminata o non trovata: in quel caso
  il giro riparte da zero e può ripetere un avviso). Il job esce con codice `2`
  quando ci sono avvisi: senza canale di notifica il fallimento del job e il
  riepilogo sono l'unico segnale.
- **Canali di notifica**: richiedono i secret configurati dal titolare; il
  monitor fa un solo tentativo per canale e non ritenta nella stessa corsa.
  Webhook e Telegram sono servizi terzi già disponibili, non provati end-to-end
  in questo giro. Il token Telegram viaggia solo nell'URL chiamato e non entra
  in messaggi, payload o stato.
- **Deploy**: il confronto è fra la versione di `/healthz` e quella attesa
  (di norma `package.json`). Una build lenta oltre 15 minuti può dare un falso
  allarme; un rebuild con la stessa versione non viene distinto da un deploy
  riuscito; un `/healthz` senza versione non apre `deploy-failed`. La finestra
  si misura dalla data del commit (`--expected-since`).
- **Riavvio**: `restart-unexpected` usa `uptimeMinutes` e lo stato del giro
  precedente; senza stato o dopo un'assenza segnalata non scatta. Un riavvio
  legittimo (piano gratuito, manutenzione, riavvio manuale) può produrre un
  avviso di attenzione, non un critico.
- **Backup**: il controllo si basa sulle ricevute di `/opsz` e, se richiesto,
  sulla conclusione dell'ultimo workflow GitHub; non verifica il contenuto
  dell'artefatto cifrato (per quello c'è `Docs/BACKUP-INDIPENDENTE.md`). Il
  controllo del workflow richiede `actions: read`; se manca, l'avviso
  `backup-workflow-unchecked` lo dice invece di fingere un successo.
- **Sonde pubbliche**: il monitor non supera l'autenticazione e non controlla
  code, invii email, tempi del database o code private: quelle restano nelle
  prove del progetto e nel pannello. `/opsz` e le altre sonde non contengono
  dati personali; il monitor non ne legge altre.
- **Privacy e segreti**: i messaggi e il file di stato non contengono dati
  personali né segreti. I segreti stanno solo nelle variabili d'ambiente
  (secret GitHub o del runner). L'URL del sito deve essere `https://`
  (eccezione `http://` su loopback per le prove), i redirect non vengono
  seguiti e le risposte sono limitate a 32 KB.
- **Servizi esterni**: nessun account nuovo e nessun servizio a pagamento
  attivato. UptimeRobot non è stato modificato né verificato oggi. La proposta
  al §6 attende l'approvazione.

## 8. Prove ed evidenze

`test/monitor.test.js` copre, con rete finta e un server HTTP locale:

- normalizzazione dell'indirizzo (solo https, eccezione loopback, credenziali
  rifiutate);
- disponibilità giù (HTTP 503, timeout, errore di rete, risposta non JSON),
  servizio vivo ma non pronto, `/opsz` non disponibile o in allarme;
- lavoro periodico fermo (`cron` falso, `workMinutes` oltre soglia o assente)
  e soglia configurabile;
- backup mancante, troppo vecchio e non recente; `backupRecent` e `backup`;
- deploy non riuscito (versione diversa), tolleranza dalla data del commit,
  versione allineata;
- riavvio inatteso con la stessa versione, cambio di versione, riavvio dopo
  un'assenza e finestra superata;
- workflow di backup fallito, vecchio, mancante, non verificabile e richiesta
  di un successo recente;
- deduplica, promemoria dopo la finestra, avviso cambiato, recupero, stato
  aggiornato solo a notifica consegnata;
- messaggio e payload senza segreti né dati personali; invio webhook e
  Telegram con rete finta ed errore di consegna;
- riga di comando con un server locale: avviso con notifica reale su webhook
  locale, deduplica al secondo giro, recupero al ritorno sano, file di stato in
  modalità `0600`, riepilogo del job, uscita `0`/`2`, errore di configurazione
  con uscita `1`, `--no-notify`, `--json`, `--help`;
- collegamenti statici: modulo, script, workflow, Dockerfile, documenti,
  versione e nota manuale di M1-03.

Esito di questo giro: anteprima pubblicata, suite Node e build Docker verdi (la
build esegue sintassi, scansione dei segreti, registri, prova di ripristino e
suite con soglia di copertura); commit `ab47c13` su `main`; verificato il
31/12/2026 che Render ha il servizio sospeso dal billing (`suspenders:
["billing"]`, aggiornato `2026-12-29T16:51:24.895201Z`) e che `/healthz`,
`/api/ping` e `/opsz` rispondono `503` «This service has been suspended»;
produzione non raggiungibile (resta 5.187.0) e rilascio di 5.188.0–5.200.0 in
attesa. Nessun deploy in produzione, nessun account nuovo, nessun servizio a
pagamento attivato, nessuna notifica reale inviata fuori dalle prove locali.

## 9. Decisioni richieste

1. Scegliere lo scheduler: opzione A (GitHub Actions pianificato), opzione B
   (UptimeRobot/cron-job.org esistente) o opzione C (servizio a pagamento, con
   approvazione del costo).
2. Configurare il canale di notifica (webhook o Telegram) nei secret di GitHub
   e indicare il destinatario dell'avviso.
3. Confermare le soglie proposte (lavoro 25 minuti, backup 36/72 ore, deploy
   15 minuti, promemoria 12 ore) e se richiedere il successo fresco del
   workflow di backup.
4. Autorizzare l'attivazione della pianificazione e la prova di un avviso
   reale; solo allora M1-03 potrà essere barrato. L'eventuale deploy in
   produzione richiede un'autorizzazione separata.
