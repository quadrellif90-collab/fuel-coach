# NOT-01 — Telegram: preparazione e checklist QA reale (binario C)

Data: 15/12/2026. Base: PR #23 `agent/sec-01-12` @ `492f093` (SEC in revisione).
Stato onesto: **C+O, non R** — collegamento guidato cablato e provato
offline/mock; nessuna prova con bot/account Telegram veri in questo binario,
nessuna credenziale usata. Questo documento prepara la prova reale senza
eseguirla.

## 1. Flusso implementato (verificato nel codice)

### Configurazione server
- `TELEGRAM_BOT_TOKEN` e `TELEGRAM_BOT_USERNAME` da ambiente (`channels.config`).
  Senza token: stato «non configurato», collegamento rifiutato con 503 e
  messaggio esplicito, nessun invio tentato.
- Segreto webhook: `TELEGRAM_WEBHOOK_SECRET` da ambiente; **se assente viene
  generato casuale a ogni avvio del processo** (`server.js`). Conseguenza: dopo
  un riavvio/redeploy il webhook già registrato su Telegram presenta il vecchio
  segreto e riceve 403 finché un admin non ri-registra il webhook. Per la QA e
  per produzione il segreto va **fissato in ambiente** prima di registrare.
- Registrazione webhook: pannello admin (`extras-channels.js`,
  `POST /api/admin/channels/telegram-webhook` → `channels.setTelegramWebhook`
  con `secret_token`, `allowed_updates: ['message']`); diagnostica con
  `getMe`/`getWebhookInfo` (URL, pending, ultimo errore).

### Collegamento guidato (coach / admin / atleta)
1. Utente autenticato apre i propri canali e preme «Genera codice» oppure, se
   atleta, **Profilo → Avvisi su Telegram → «Apri Telegram»**
   (`POST /api/channels/telegram-link`): codice monouso esadecimale 8 caratteri,
   scadenza **15 minuti**, salvato sul contatto del proprietario; risposta con
   codice, username bot e **deep link** `https://t.me/<bot>?start=<CODICE>`.
   Dal profilo la scheda del bot si apre subito con il deep link; in Canali
   resta anche il campo a mano del chat id come ripiego.
2. L'utente apre il bot (deep link o manuale) e invia `/start CODICE`.
3. Consegna via **webhook** `POST /api/channels/telegram/webhook`: verifica
   header `X-Telegram-Bot-Api-Secret-Token` (403 se errato), parsing
   `channels.parseTelegramUpdate`, **dedup per `update_id`** (gli ultimi 500 in
   `state.telegramSeen`: un aggiornamento ritentato si scarta), ricerca codice
   non scaduto tra coach, admin e atleti (`findContactByLinkCode`), salvataggio
   `telegramChatId`, preferenza Telegram attivata, codice azzerato (monouso),
   audit `channels.telegram-link`, messaggio di conferma al bot **dopo** il
   salvataggio (se `persist()` non riesce: 503, contatto com'era e codice
   ancora valido). **Solo chat privata**: `/start CODICE` da un gruppo non
   collega (risposta «scrivi al bot in chat privata», codice non consumato) e
   un messaggio da un gruppo non entra nel thread.
4. **Ripiego polling**: «Ho inviato il codice» (`POST /api/channels/telegram-verify`)
   legge `getUpdates` (ultimi 30) e cerca lo stesso codice. Utile senza webhook;
   **con webhook registrato `getUpdates` non riceve gli update** (Telegram li
   consegna solo al webhook): i due percorsi sono alternativi, non cumulabili.
5. Codice errato/scaduto via webhook: risposta al mittente «Codice non valido o
   scaduto» e nessun collegamento. Via polling: 409 se scaduto, 404 se non visto.

### Ruoli dopo SEC-07
- Canali personali solo per **coach, amministratore (contatto separato) e
  atleta** (`access.canUsePersonalChannels`, gate in `server.js` su
  `/api/channels*` esclusi i webhook). **Nutrizionista e nutricoach: 403
  `channels-role-required`**, non modificano il contatto del coach.
- Coerente con D-01: il nutrizionista propone/commenta in app; le notifiche
  esterne personali restano coach/atleta finché una decisione diversa non
  crea un contatto personale anche per gli altri staff.
- I messaggi Telegram in ingresso di un atleta collegato entrano nel thread
  col coach (nota `via: 'telegram'`) e avvisano il coach secondo le sue
  preferenze. Coach/admin collegati ricevono avvisi; i loro messaggi al bot
  senza codice non creano note (solo atleti riconosciuti da `chatId`).

### Preferenze, quiet hours, coda, retry
- Preferenze per contatto (`pref.email/telegram/whatsapp/app`); attivare
  Telegram senza chat collegata è rifiutato (400).
- Comunicazioni pianificate: coda con `resolveChannels` (preferenze + canali
  disponibili, app sempre), **quiet hours** atleta (`notify.quiet`, anche a
  cavallo di mezzanotte, invio spostato a fine fascia), retry con backoff
  1/5/15/60/240 minuti, massimo 5 tentativi (`comms.js`), dedup notifica in app
  per `queueId`.
- Avvisi immediati (messaggio atleta → coach, prova canale) **non** passano da
  quiet hours/coda: consegna diretta secondo preferenze. Da dichiarare in QA:
  quiet hours coprono le comunicazioni pianificate, non ogni avviso.
- Errori invio: esito per canale `{ ok, error }`, mai eccezione verso l'API;
  timeout 12 s; testo troncato a 4000 caratteri.

### Revoca / scollegamento
- In Canali e notifiche e nel Profilo dell'atleta (accanto a «Telegram
  collegato») c'è il pulsante **«Scollega»** (`x-telegram-unlink`): legge il
  contatto, azzera `telegramChatId` e `telegramName` e spegne la preferenza
  Telegram con `POST /api/channels/contact` (il resto del contatto resta com'è).
  Lo stesso si può fare a mano dal contatto o sostituendo il collegamento con un
  nuovo codice.
- Dopo lo scollegamento: nessun invio Telegram (errore «Telegram non
  collegato»), messaggi in ingresso da quella chat ignorati (atleta non
  riconosciuto). Il bot resta avviato lato Telegram: l'utente può anche
  bloccarlo dal client.

## 2. Gap noti prima della prova reale

1. **Dedup update — corretto (17/12/2026)**: `state.telegramSeen` tiene gli
   ultimi 500 `update_id`: un webhook ritentato da Telegram (o un replay) si
   scarta (`duplicate: true`) e non crea note né avvisi doppi; anche il
   collegamento ritentato non si rifà. Prova: `test/telegram-webhook.test.js`.
2. **Chat di gruppo — corretto (17/12/2026)**: `/start CODICE` da un gruppo non
   collega (risposta «scrivi al bot in chat privata», codice non consumato) e un
   messaggio da un gruppo non entra nel thread. Prova:
   `test/telegram-webhook.test.js`.
3. **Segreto webhook non fissato** = rottura a ogni riavvio (vedi sopra):
   resta operativo — impostare `TELEGRAM_WEBHOOK_SECRET` in ambiente prima di
   registrare il webhook.
4. **Polling vs webhook — guida aggiunta**: la finestra del codice dice «Con il
   webhook del bot attivo il collegamento arriva da solo; senza webhook, dopo
   aver scritto al bot premi «Ho inviato il codice»». Resta da provare in QA.
5. **Codice in deep link**: chiunque abbia il link entro 15 minuti può collegare
   la propria chat all'account: trattarlo come segreto breve, non condividerlo.
6. **Conferma persistenza — corretto (17/12/2026)**: il webhook salva prima di
   confermare; se `persist()` fallisce risponde 503, rimette il contatto com'era
   (codice ancora valido) e avvisa la chat «Collegamento non salvato». La QA
   include comunque riavvio e riverifica.
7. Contenuti: i testi possono contenere dati salute (check-in, messaggi).
   Minimizzare e dichiarare in informativa (PRIV-04) che passano da Telegram.

## 3. Prove offline già esistenti (15/12/2026)

- `test/channels.test.js`: parsing update, preferenze, canali non configurati.
- `test/comms.test.js`: quiet hours, backoff, resolveChannels.
- `test/a7-comms.test.js`: webhook con secret errato respinto (server locale).
- `test/binario-c-telegram-contract.test.js` (nuovo, binario C): `/start@bot`
  con codice minuscolo normalizzato, chat di gruppo marcata non privata,
  messaggio senza codice, quiet hours/after, preferenza spenta esclusa,
  consegna Telegram non configurato senza rete.
- `test/telegram-webhook.test.js` (17/12/2026): dedup `update_id` (replay
  scartato, nota una volta), `/start CODICE` da un gruppo rifiutato (codice non
  consumato), messaggi da gruppi ignorati, collegamento da chat privata,
  conferma dopo il salvataggio (segreto di prova, nessun bot vero); un codice
  sbagliato, scaduto o già usato non tocca il collegamento di un altro atleta.
- `test/telegram-link.test.js` (5.71.0): rotta del profilo con codice monouso,
  scadenza breve e deep link `https://t.me/<bot>?start=<codice>`.
- Esito mirato binario C: vedi `STATO.md` (comandi e conteggi).

## 4. Checklist prova reale bot QA (da eseguire con autorizzazione proprietario)

Prerequisiti: ambiente QA/staging separato (non produzione), dati sintetici
(coach QA, atleta QA, nutrizionista QA), bot QA dedicato creato con BotFather
(nome con «QA», mai il bot di produzione), token e segreto webhook inseriti
solo nelle variabili dell'ambiente QA da chi lo gestisce — **mai in chat, repo
o documenti**. Registrare data, SHA candidato, esiti pass/fail per passo.

| # | Passo | Atteso (pass) |
|---|---|---|
| 1 | Impostare `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` fissi in QA; riavviare | Diagnostica canali: bot riconosciuto, webhook non ancora registrato |
| 2 | Admin registra webhook dal pannello | `getWebhookInfo`: URL QA, pending 0, nessun ultimo errore |
| 3 | Coach QA genera codice, apre deep link, `/start` | Messaggio «Telegram collegato…», UI mostra Collegato + nome |
| 4 | Ripetere `/start` con lo stesso codice | «Codice non valido o scaduto», nessun cambio chat |
| 5 | Atleta QA collega con codice digitato a mano (senza deep link) | Collegato; preferenza Telegram attiva |
| 6 | Codice scaduto (attendere 15 min o generare e sostituire) | Rifiuto esplicito, nessun collegamento |
| 7 | Nutrizionista QA apre canali personali | 403 / UI senza canali personali; contatto coach invariato |
| 8 | Nutricoach QA idem | Come sopra |
| 9 | Admin collega il proprio contatto | Separato dal coach: avvisi admin ≠ avvisi coach |
| 10 | Prova consegna coach e atleta (`/api/channels/test`) | Messaggio ricevuto su entrambi; esito ok per canale |
| 11 | Atleta scrive al bot un messaggio normale | Nota nel thread coach una sola volta; coach avvisato secondo preferenze |
| 12 | Reinviare lo stesso update al webhook (replay controllato) | `duplicate: true`; nessuna nota in più nel thread né avviso doppio (dedup `state.telegramSeen`) |
| 13 | `/start CODICE` in chat di gruppo QA | Rifiuto: risposta «scrivi al bot in chat privata», nessun collegamento, codice non consumato |
| 14 | Comunicazione pianificata con quiet hours attive | Invio spostato a fine fascia; app riceve comunque |
| 15 | Preferenza Telegram spenta, comunicazione pianificata | Nessun messaggio Telegram; app/email secondo preferenze |
| 16 | Bot bloccato dall'atleta, poi invio | Errore registrato in coda/esito, retry secondo backoff, nessun crash |
| 17 | Scollegamento atleta (azzera chat/preferenza) | Invii successivi: «Telegram non collegato»; messaggi in ingresso ignorati |
| 18 | Riavvio servizio QA, poi nuovo messaggio atleta collegato | Webhook ancora valido (segreto fisso), collegamento persistito |
| 19 | Webhook con secret errato (curl QA) | 403, nessun effetto |
| 20 | Polling: disattivare webhook, collegare secondo atleta QA via «Ho inviato il codice» | Collegamento riuscito; poi ri-registrare webhook e riverificare passo 11 |

Criteri di chiusura NOT-01: passi 1–11, 14–20 pass; passi 12–13 pass oppure
correzione mergiata e riprovata; evidenza registrata (data, SHA, bot QA,
screenshot/log senza segreti) e claim aggiornato da «predisposto» a «provato».

## 5. Rollback

- Disattivare: rimuovere `TELEGRAM_BOT_TOKEN` dall'ambiente QA/produzione e
  riavviare → canale «non configurato», nessun invio, app/email continuano.
- Webhook: `deleteWebhook` lato Telegram o registrazione su URL nullo; il
  polling di ripiego resta disponibile solo con token presente.
- Dati: `telegramChatId` restano nei contatti ma inerti senza token; per
  rimuoverli, azzeramento contatti o procedura di cancellazione atleta.
- Nessun rollback di schema necessario: campi già esistenti nello stato.
