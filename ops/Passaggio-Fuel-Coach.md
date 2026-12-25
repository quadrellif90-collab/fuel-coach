# Passaggio di consegne — Fuel Coach

> Nota operativa per chi amministra questa installazione: cosa è stato consegnato,
> come si controlla che funzioni e cosa resta aperto. Non sostituisce la guida
> completa, che è in `Docs/ADMIN.md`; la versione in servizio non è scritta qui,
> ma nella scheda **Panoramica**, così questo documento non invecchia.

## Stato dell’installazione

- **Versione**: si legge in **Amministrazione → Panoramica** («Versione»), oppure
  da `/healthz`, che risponde `ok`, `version` e `ready`.
- **Archivio**: su Supabase quando `SUPABASE_URL` e `SUPABASE_SERVICE_KEY` sono
  impostate; altrimenti nel file `data/state.json` del servizio. La Panoramica
  dice quale dei due è in uso e se la scrittura è attiva.
- **Copie di sicurezza**: la data dell’ultima copia è nella Panoramica. Prima di
  ripristinare, una copia si controlla: **Amministrazione → Backup**, poi
  «Controlla» nella riga della copia. Dice cosa porterebbe (schema, atleti,
  alimenti, schemi, accessi) e segnala una copia rotta; non sostituisce niente.
- **Errori**: «Errori archivio» ed «Errori del client» nella Panoramica devono
  restare a «nessuno». Se compaiono, la scheda **Sistema** dice cosa riparare.

## Cosa è stato consegnato

- **Aderenza per periodo**: il confronto dice se le calorie mancanti al giorno
  crescono o calano rispetto ai giorni precedenti della stessa durata (al massimo
  quattordici). Se uno dei due periodi non ha giorni con schema il confronto non
  compare: non si inventa una differenza che i dati non sostengono.
- **Modelli di settimana**: una settimana che funziona si salva come modello e si
  riapplica a un altro atleta. Il modello porta con sé i giorni e gli schemi, quindi
  resta valido anche se lo schema di partenza viene poi modificato o eliminato. Lo
  salva e lo legge lo staff; **applicarlo assegna la dieta dei sette giorni**, quindi
  con la separazione dei compiti accesa lo fa il nutrizionista (o il nutricoach).
- **Destinazioni in uscita controllate**: le chiamate che il server fa verso
  l’esterno (il fornitore dell’assistente, il webhook di Slack) accettano solo
  HTTPS e nomi host in un elenco. I fornitori predefiniti sono già ammessi; altri
  si aggiungono con `FC_AI_ALLOWED_HOSTS`, separati da virgola, mai indirizzi IP.
  Un indirizzo salvato che non è più ammesso blocca le proposte dell’assistente
  finché la persona non lo cambia, e il pannello lo spiega.
- **Inviti che creano la persona**: `POST /api/invites` con `name` crea atleta,
  accesso e invito; il link è monouso, porta il nome utente e il ruolo vero di
  chi l'ha creato, e chi lo apre scrive il proprio nome e sceglie la password.
  Lo creano coach, nutrizionista, nutricoach e amministratore (`isStaff`); un
  atleta riceve `403`. La password non si legge: solo reimpostarla.
- **Seduta pronta da caricare**: ogni evento porta durata e carico; `GET
  /api/calendar/workout.zwo?id=` scarica il file ZWO, e `POST
  /api/calendar/intervals` manda la stessa seduta al calendario Intervals.icu
  dell'atleta con la sua chiave personale (stesso `uid`, quindi ripubblicarla la
  aggiorna). Da lì arriva a Garmin solo se l'atleta in Intervals.icu spunta
  *Upload planned workouts*: l'app non manda sedute a Garmin, e non cambia nulla
  per la chiave personale Garmin, che resta di sola lettura.
- **Segnalazioni delle sedute**: atleta, durata o carico mancanti, proposta
  dall'assistente, e «da rivedere» dopo la seduta (si chiude con «Segna come
  rivista»). Il cambio di carico avvisa i nutrizionisti (`nutrition-load`).
- **Questa nota**: si legge da **Amministrazione → Passaggio tecnico**. La serve
  solo l’amministratore (`GET /api/admin/handoff`); non è un file statico, quindi
  non è raggiungibile senza sessione.

## Controlli che si possono rifare in due minuti

1. `/healthz` risponde `ok: true` e `ready: true`.
2. **Panoramica**: versione, archivio e scrittura attiva, data dell’ultima copia,
   errori a «nessuno».
3. **Sistema**: nessuna riga «guasto»; le quote sotto il tetto.
4. **Integrità**: nessun dato orfano da riparare.
5. **Backup**: la copia più recente si controlla senza ripristinarla.
6. **Assistente** (nel proprio profilo): lo stato dice se l’account è collegato o
   la chiave è configurata, da dove arriva e se l’indirizzo del fornitore è ancora
   ammesso. L’amministratore vede solo se ognuno l’ha collegato, senza chiavi.
7. **Configurazione iniziale dell’amministratore**: `POST /api/admin-claim`
   risponde `409` quando la finestra è chiusa (con `ADMIN_PASSWORD`, senza coach,
   o dopo 72 ore) e `200` una volta sola con la password del coach e una nuova
   password di almeno dieci caratteri. Dopo la prima volta è di nuovo `409`: la
   password dell’amministratore si cambia dall’app.

## Limiti noti

- **Lettura incrementale dello stato**: non c’è. Ogni client riceve lo stato
  completo; una richiesta «solo ciò che è cambiato» richiederebbe una cronologia
  per singola voce, che l’archivio non tiene. Non si simula con la data
  dell’ultima modifica: direbbe il falso.
- **Tempo di caricamento**: i 38 script dell’app stanno alla fine del
  `<body>` di proposito, così il documento si disegna prima. `DOMContentLoaded`
  attende tutti e 38, e `defer` non lo anticiperebbe: gli script differiti girano
  lo stesso prima di quel momento. Misurato nel browser l’08/12/2026: a parte i
  39 file (compreso `theme.js`, che resta in testa per applicare il tema senza
  lampeggio) non arriva nient’altro, quindi `defer` non è stato aggiunto.
- **`security.txt`**: il file si genera dal server e pubblica il recapito
  scelto dal pannello **Sistema → Contatto di sicurezza** (salvato
  nell’archivio) oppure, in mancanza, in `SECURITY_CONTACT` (`mailto:` o
  `https://`). Finché non c’è un recapito non dichiara un contatto — non se ne
  inventa uno — e la scheda **Sistema** lo dice con la riga «Contatto di
  sicurezza». La scadenza si sposta da sola di un anno.
- **Prove del browser**: la suite Node gira nella build (`Dockerfile`, stage
  `prova`). Gli scenari Playwright in `test/browser/ci/` si avviano a mano.

## Dove sta il resto

- `Docs/ADMIN.md` — amministrazione, variabili, backup, canali.
- `Docs/GUIDA-COACH.md` — l’uso quotidiano del coach.
- `Docs/RUNBOOK.md` — manutenzione e guasti.
- `Docs/API.md` — l’API per le automazioni.
- `Docs/DESIGN.md` — le regole visive.
- `SECURITY.md` e `PRIVACY.md` — sicurezza e dati.
- `CHANGELOG.md` — cosa è cambiato, versione per versione.
