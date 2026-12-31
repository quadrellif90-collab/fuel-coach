# Fuel Coach — cosa fare quando qualcosa non va

Documento per chi gestisce l'app, oggi o dopo il passaggio di consegne. Non
contiene credenziali: quelle stanno nei secret di Render e nel pannello.

## Numeri utili

| Cosa | Dove |
| --- | --- |
| Applicazione | `https://fuel-coach.onrender.com` |
| Versione in esecuzione | `GET /healthz` → `version`, e Amministrazione → Panoramica |
| Stato del lavoro periodico | `GET /opsz` — pubblica: `workMinutes` (età dell'ultimo giro concluso), `uptimeMinutes` (da quando è vivo il processo), `probes` (quante chiamate hanno ricevuto le sonde) e `memory` (RSS `rssMb` e heap usato `heapUsedMb` in MB, `thresholdMb` 256, `over` e `warning` oltre la soglia). Se `uptimeMinutes` riparte senza un deploy il servizio è stato sospeso; se `probes` resta fermo nessuno lo sta svegliando |
| Copie di sicurezza | Amministrazione → Backup: storico nel database e copie giornaliere nello Storage (+ prova di ripristino); copia indipendente cifrata su GitHub con `Docs/BACKUP-INDIPENDENTE.md` (archivio, file e configurazione; avvio manuale finché Actions è spenta) |
| Monitoraggio esterno | workflow GitHub «Monitor esterno» (avvio a mano, `workflow_dispatch`): legge `/healthz`, `/readyz`, `/opsz` e l'ultima esecuzione del workflow di backup, manda avvisi su webhook o Telegram se configurati e scrive il riepilogo del job; configurazione, avvisi, soglie, proposta per lo scheduler e limiti in [Docs/MONITORAGGIO-ESTERNO.md](MONITORAGGIO-ESTERNO.md) |
| Database | Supabase, tabella `fuel_state` (stato), `fuel_state_history` (copie orarie) e bucket `fuel-backups` (copie giornaliere) |
| Log del servizio | Render → il servizio → Logs |

## Pubblicare una nuova versione

1. **Auto-deploy acceso**: un push su `main` pubblica da solo. Render costruisce
   il `Dockerfile`, la cui prima fase esegue sintassi, scansione dei segreti,
   suite con soglia di copertura e prova di ripristino. Se una prova cade il
   deploy si ferma e il sito resta sulla versione **precedente**: nessun
   disservizio e nessuna pubblicazione a metà.
2. **Come si verifica**: `GET /healthz` → `version` dice la versione pubblicata, e
   `GET /opsz` → `uptimeMinutes` riparte da zero dopo ogni deploy (serve anche per
   una modifica ai soli documenti, dove la versione non cambia).
3. **Se il sito resta sulla versione precedente**: Render → il servizio →
   *Logs* mostra se la build è caduta; Render → *Settings* → **Build & Deploy** →
   *Auto-Deploy* deve essere **Yes** per il branch `main`. In alternativa
   *Manual Deploy* → *Deploy latest commit* pubblica l'ultimo commit a mano.
4. **Dopo il deploy**: nessun dato viene toccato. Migrazioni dello schema,
   sessioni e copie di sicurezza restano quelle salvate in Supabase; se il
   deploy è caduto la versione vecchia continua a girare con i suoi dati.

## Se il sito non risponde

1. Apri `https://fuel-coach.onrender.com/healthz`. Se risponde, è su: il problema
   è nel browser o nella rete di chi lo usa.
2. Se non risponde, guarda Render → Logs: un deploy fallito o un riavvio in corso
   si vedono subito. Su piano gratuito il primo accesso dopo l'inattività può
   richiedere ~30 secondi: è normale, non è un guasto.
3. Se il servizio è vivo ma l'app dice «archivio non pronto», Supabase non
   risponde o la chiave di servizio è stata ruotata: controlla
   `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` nei secret di Render e i limiti del
   progetto Supabase.
4. Solo l'amministratore entra anche con l'archivio in errore: serve a vedere e
   correggere la causa.

## Se i dati sembrano sbagliati o mancano

| Per il backup indipendente cifrato (archivio, file e configurazione) e il
ripristino in QA isolata con rollback seguire
[Docs/BACKUP-INDIPENDENTE.md](BACKUP-INDIPENDENTE.md): `verify`, `restore` in una
cartella QA nuova con `--forbidden`, avvio con `FC_DISABLE_JOBS=1` e
`SUPABASE_URL` vuoto, rollback dalla copia `pre-restore` con `--allow-existing`.

1. **Non ripristinare subito.** Amministrazione → Backup → *Prova di ripristino*:
   dice se l'ultima copia si apre, quanti atleti contiene e quale è la
   registrazione più recente.
2. Confronta con la Panoramica: numero di atleti e alimenti attesi.
3. Se la copia è valida e i dati in uso sono corrotti, ripristina da Backup
   scegliendo la copia giusta. Il ripristino salva prima una copia
   «pre-ripristino», quindi si può tornare indietro.
4. Se la copia non è valida, il problema è nello storico: non cancellare nulla,
   scarica l'archivio con **Scarica tutto** e conservalo.

## Se un atleta chiede la cancellazione dei dati

1. L'atleta stesso può farlo da Profilo → *Eliminare i miei dati*: serve la sua
   password e la parola `ELIMINA`. Riceve una ricevuta.
2. La ricevuta resta in Amministrazione → Registro (`me.delete`) con i conteggi,
   senza dati sanitari.
3. Se la richiesta arriva via email, l'amministratore può eseguirla dallo stesso
   comando indicando l'atleta. Vale la stessa regola: prima esporta, poi elimina.

## Se un accesso va revocato

1. Amministrazione → Staff: *Disattiva*. Le sessioni di quella persona si
   chiudono subito. Il coach è una riga come le altre (dal 4.44.32): si disattiva
   da lì, e l'amministratore resta l'accesso principale dell'installazione.
2. L'accesso storico `coach` **non c'è più** (eliminato nella 4.44.40): se
   compare ancora, si toglie da **Staff → Elimina**. `COACH_PASSWORD` lo crea solo
   su un'installazione non ancora configurata — su quella in servizio, dopo averlo
   eliminato, il nome resta in `removedStaffUsers` e l'ambiente non lo ricrea.
3. Ruota anche `BACKUP_TOKEN` e `CRON_SECRET` se sospetti che siano usciti.

## Se una seduta non arriva a Intervals.icu o all'orologio

1. **Nella finestra evento manca il pulsante** «Invia a Intervals.icu»: l'atleta
   non ha collegato la chiave personale (Profilo → Connessioni). Senza chiave il
   server risponde `400 intervals-not-connected`: non è un guasto.
2. **Il pulsante risponde `400 workout-not-usable`**: alla seduta mancano durata
   o carico (o non è un allenamento). Si completano nell'evento.
3. **`502 intervals-failed`**: il servizio ha rifiutato o non risponde; il
   messaggio riporta il motivo. Con `401`/`403` la chiave personale è scaduta o
   revocata: l'atleta la ricrea in Intervals.icu → Impostazioni → *Developer
   Settings* e la incolla di nuovo.
4. **Arriva in Intervals.icu ma non sull'orologio**: non è un guasto dell'app.
   L'atleta deve, in Intervals.icu → *Settings*, spuntare **Upload planned
   workouts** e autorizzare Garmin Connect; poi sincronizzare l'orologio. Valgono
   solo i prossimi **7 giorni** e la casella a volte si toglie da sola.
5. Ripubblicare la stessa seduta non duplica niente: lo stesso `uid` aggiorna
   l'evento già inviato.

## Se la password dell'amministratore è dimenticata

Nessuna password si può leggere: in archivio ci sono solo hash. Il recupero
riguarda **solo l'amministratore**, perché coach e nutrizionisti sono account che
crea lui e a cui assegna la password dal pannello. Si reimposta con la credenziale
tecnica del backup, quindi **senza aprire il pannello di Render**:

1. La posta deve essere configurata: la chiave del fornitore (`RESEND_API_KEY` o
   l'equivalente) e un mittente, nelle variabili di Render **oppure** in
   *Amministrazione → Canali → Email*. L'indirizzo che riceve il recupero è
   `RECOVERY_EMAIL` se impostata; altrimenti è il mittente configurato (se il
   mittente è un «no-reply», imposta `RECOVERY_EMAIL` con la tua casella).
   Senza posta il recupero si ferma **prima** di cambiare la password.
2. GitHub → Actions → **Reimposta password** → *Run workflow* (si avvia a mano:
   i workflow non partono più da soli). Serve il secret `BACKUP_TOKEN`, che c'è.
   `ADMIN_PASSWORD` su Render **non** reimposta niente: la variabile non viene
   letta, perché la password dell'amministratore è un hash nell'archivio e si
   cambia solo dall'app o con questo recupero.
3. Il servizio genera un **link monouso** di trenta minuti e lo manda per email
   a `RECOVERY_EMAIL` (o al mittente configurato). La mail **non contiene la
   password**: solo il link. Nel riepilogo del run compare l'indirizzo mascherato
   (`u***@dominio`) e il link per aprirlo.
4. Apri il link, scegli la password nuova e salva: le sessioni dell'amministratore
   si chiudono, il link si consuma e non vale più.
5. Entra come `admin` con la password scelta.
6. **Coach e nutrizionisti non sono toccati**: la loro password resta quella che
   l'amministratore ha assegnato (la imposta da *Amministrazione → Staff* o con
   «Nuova password del coach»).
6. Se l'email non parte il servizio **rimette la password di prima** e il run
   diventa rosso con il motivo (per esempio «posta non configurata»): niente
   resta bloccato a metà.

## Se i promemoria non arrivano

1. Impostazioni → Promemoria di adesione: interruttore acceso e ora giusta.
2. Canali: l'atleta deve avere almeno un canale attivo oltre l'app (email,
   Telegram, WhatsApp) e non deve essere in ore di silenzio.
3. Email: serve la chiave del fornitore salvata dal pannello *Email del sito*;
   senza chiave l'invio email resta spento e gli altri canali continuano.
4. Chi non registra da più di tre settimane non riceve solleciti automatici: è
   previsto, va contattato dal coach.

## Prove periodiche (una volta al mese, dieci minuti)

- Backup → *Prova di ripristino*: deve risultare ripristinabile.
- `GET /healthz`: la versione deve essere quella appena pubblicata.
- Registro: nessun `login` fallito a raffica, nessun `client-error` nuovo.
- Staff: nessun accesso attivo che non serva più.

## Chiave di cifratura persa o da ruotare

- **Ruotare**: imposta la nuova chiave in `FC_SECRET_KEY` e la vecchia in
  `FC_SECRET_KEY_PREVIOUS` (anche più di una, separate da virgola). Riavvia:
  il server apre con corrente e precedenti e riscrive con la corrente al
  salvataggio successivo. Controlla **Stato del sistema** → «Dati sanitari a
  riposo» e `GET /api/admin/system` (`crypto.sealed`); poi togli la precedente.
- **Chiave persa o sbagliata**: senza la vecchia chiave i campi sigillati non
  si aprono e `openState` li toglie dalla copia in memoria contandoli in
  `failed` (la prova di ripristino li mostra). Un salvataggio successivo
  scriverebbe lo stato senza quei campi: prima di fare scritture ripristina la
  chiave giusta o una copia di sicurezza; non salvare con `failed > 0`.
- **Senza chiave**: `FC_SECRET_KEY` mancante e `SUPABASE_SERVICE_KEY` corta
  significano dati in chiaro; il pannello lo dice («non cifrati»).
- Dettagli, elenco esatto dei campi cifrati e matrice dei flussi in
  [PROTEZIONE-DATI.md](PROTEZIONE-DATI.md).

## Ambiente di prova

Non esiste uno staging pubblico: si prova in locale con un archivio separato.

```bash
DATA_DIR=/tmp/fc-staging PORT=3000 COACH_PASSWORD='...' ADMIN_PASSWORD='...' npm start
```

L'archivio di prova è un file in `/tmp`: nessun dato reale, nessun effetto sulla
produzione. Per una prova con Supabase usare un progetto separato e una chiave
diversa, mai quella di produzione.
