# Usare Fuel Coach senza email

La domanda vera: **si può fare tutto senza un servizio email?** Sì, e oggi il
codice è già a metà strada. Questo documento dice cosa c'è, cosa manca, e in che
ordine farlo — con il costo di ogni scelta.

Il contesto è [`HOSTING-GRATIS.md`](HOSTING-GRATIS.md): la pila descritta là non
obbliga a nessun servizio email. Qui si chiude l'altra metà, quella delle
comunicazioni dentro il prodotto.

---

## 1. Perché l'email non funziona oggi

| Fatto | Conseguenza |
|---|---|
| Resend free consegna **solo all'indirizzo del titolare** finché il dominio non è verificato | le email agli atleti non partono: la coda le segna come inviate o le lascia in errore, e chi le aspetta non riceve niente |
| Verificare il dominio richiede accesso al DNS e, per alcuni provider, un dominio comprato | è l'unico passo che costa soldi (10–15 €/anno) o un dominio già posseduto |
| Anche verificato, Resend free è 100 email al giorno / 3.000 al mese | con 20 atleti e una notifica al giorno si sta dentro; con 60 no |

Quindi l'email non è "rotta": è **inutile per gli atleti** finché non c'è un
dominio. Va trattata come un canale **facoltativo**, non come la via principale
per entrare o per farsi avvisare.

---

## 2. Cosa il codice sa già fare

Questa non è una lista di desideri: sono cose che ci sono e che le prove
coprono.

| Funzione | Dove | Stato |
|---|---|---|
| **Messaggistica interna** atleta ↔ staff | `server.js` · `/api/messages` (GET, POST), `/api/messages/read` | c'è, con avvisi in-app |
| **Notifiche in-app** | `server.js` · `/api/notifications`; `extras-comms.js` | c'è, con deduplicazione per voce di coda (F-027) |
| **Telegram** bidirezionale | `channels.js` · `sendTelegram`, webhook con segreto casuale (F-040) | c'è: l'atleta scrive al bot, il messaggio entra nel thread. Il webhook si registra da solo all'avvio (`autoRegisterTelegramWebhook`) |
| **WhatsApp** link "clicca e scrivi" | `channels.js` · `whatsappLink` | c'è sempre, anche senza Cloud API |
| **WhatsApp** invio vero | `channels.js` · `sendWhatsApp` | c'è ma è a pagamento fuori dalla finestra di 24 ore (§4) |
| **Email** | `mailer.js`, `channels.js` · `sendEmail` | c'è, ma vedi §1 |
| **Recupero amministratore senza email** | `server.js` · `POST /api/ops/reset-passwords` con `x-backup-token` e `{"confirm":"RESET"}` | c'è: non serve né email né link |
| **Preferenze per canale** | `channels.js` · `pref: {email, telegram, whatsapp, app}` | c'è, con `app` acceso di default |

Il **Web Push** c'è dal 17/12/2026 (NOT-02): `push.js` con le chiavi VAPID
salvate nell'archivio, le rotte `/api/push/*`, `sw.js` con `push` e
`notificationclick`, l'invio per ogni notifica in-app e il pulsante «Avvisi sul
telefono» in Canali e notifiche (il permesso si chiede al clic). Resta la prova
reale con app chiusa su un browser supportato; su iPhone serve l'app nella
schermata Home (iOS 16.4+).

---

## 3. Il piano, in tre passi

### Passo 1 — L'email diventa facoltativa (nessun codice)

Cosa si fa, senza toccare il programma:

1. In **Comunicazioni → Canali**, per ogni atleta si tiene `app: true` e
   `telegram: true`, `email: false` finché il dominio non è verificato.
2. Nel testo di benvenuto dell'invito si dice la verità: «gli avvisi arrivano
   nell'app; se vuoi anche su Telegram, apri il collegamento che trovi in
   Profilo».
3. Il recupero dell'amministratore si fa **solo** con `BACKUP_TOKEN` (§2), non
   con il link email.

Effetto: il prodotto funziona per intero senza un solo messaggio email.

**Costo: zero.** È configurazione, non sviluppo.

### Passo 2 — Telegram come canale principale esterno (mezza giornata)

Telegram è l'unico canale **gratuito e bidirezionale** davvero utilizzabile:

- **Gratis**: Bot API senza quota pratica (30 messaggi/secondo per chat);
- **bidirezionale**: l'atleta scrive al bot e il messaggio entra nel thread
  dell'app, quindi non serve un secondo posto dove leggere;
- **nessun dominio, nessuna verifica, nessun costo per messaggio**;
- **funziona ad app chiusa**, che è più di quanto faccia il Web Push su iOS.

Cosa manca oggi e va aggiunto:

1. **Il collegamento guidato.** Oggi si incolla a mano un `telegramChatId` in
   Comunicazioni. Deve diventare: *Profilo → Avvisi su Telegram → «Apri
   Telegram»* → l'atleta preme **Start** → il webhook riceve l'`update` con il
   suo `chat.id` e l'app lo salva da sola. Il webhook c'è già
   (`/api/channels/telegram/webhook`, con il segreto casuale di F-040 e la
   registrazione automatica già presente); manca il ramo che, per un `update` di
   tipo `message` con `/start <token>`, associa la chat all'atleta invece di
   trattarlo solo come messaggio.
2. **Il token monouso** nel link `https://t.me/<bot>?start=<token>`, generato
   dall'app per quell'atleta e valido una volta. Serve a non far finire la chat
   di un atleta sull'account di un altro: senza token, chiunque conosca il bot
   potrebbe associarsi a un profilo.
3. **La conferma nell'app**: «Telegram collegato», con il nome utente e un
   pulsante per scollegare.

**Costo: zero** in denaro; mezza giornata di lavoro, due test HTTP (uno per
l'associazione, uno per il rifiuto di un token già usato).

### Passo 3 — Web Push per gli avvisi ad app chiusa (un giorno)

Serve dove Telegram non arriva: chi non vuole installare un'altra app. È
gratuito e non ha quota.

Cosa va scritto:

1. **Chiavi VAPID** una volta per installazione, generate dal server al primo
   avvio (`web-push` o `crypto` a mano) e salvate nell'archivio — non in una
   variabile, così una reinstallazione non invalida le sottoscrizioni.
2. **Rotte**: `GET /api/push/key` (chiave pubblica) e
   `POST /api/push/subscribe` (la sottoscrizione del browser, legata
   all'atleta della sessione).
3. **`sw.js`**: un handler `push` che mostra la notifica e un
   `notificationclick` che apre l'app sulla schermata giusta. Oggi mancano
   entrambi.
4. **Invio**: quando una notifica entra in coda per un atleta con una
   sottoscrizione, si manda anche il push. Se il servizio risponde `410 Gone`,
   la sottoscrizione si cancella da sola.
5. **Il permesso si chiede quando serve**, non all'ingresso: dopo il primo
   avviso perso, con una riga che spiega perché.

**Costo: zero** in denaro; un giorno di lavoro e quattro prove (sottoscrizione,
invio, `410` che pulisce, notifica che apre la schermata giusta).

**Il limite da dire subito:** su **iOS** il Web Push funziona solo se l'app è
stata aggiunta alla schermata Home (iOS 16.4+). Fuori da quel caso, su iPhone
non arriva niente. Per questo Telegram resta il canale principale e il Web Push
il rinforzo.

---

## 4. WhatsApp: perché non è la via principale

WhatsApp è quella che gli atleti usano davvero, e va detto chiaramente cosa
permette il piano gratuito:

| Cosa | Gratis? | Note |
|---|---|---|
| Link `wa.me/<numero>?text=…` | **sì, sempre** | apre WhatsApp con il testo pronto; l'atleta preme invio. Funziona già oggi (`whatsappLink`) |
| Messaggi **in entrata** (l'atleta scrive al numero business) | sì | arrivano al webhook |
| Risposte **entro 24 ore** dall'ultimo messaggio dell'atleta | sì | è la *customer service window* |
| Messaggi **iniziati dal business** fuori dalla finestra | **no** | servono template approvati **e si pagano** per conversazione |

Quindi: WhatsApp si usa per **rispondere**, non per **avvisare**. Un promemoria
"domani gara" alle 20:00 è un messaggio iniziato dal business: si paga.

La scelta onesta: **Telegram per gli avvisi, WhatsApp per il link "scrivi
all'allenatore"** che apre la chat con il testo pronto. Zero euro, e nessuna
promessa che il codice non può mantenere.

---

## 5. Cosa resta scoperto

| Caso | Con email | Senza email |
|---|---|---|
| L'atleta dimentica la password | link via email | **staff la reimposta** dal pannello (rotta già esistente, con il permesso giusto) |
| L'amministratore dimentica la password | link via email | `POST /api/ops/reset-passwords` con `x-backup-token` |
| Avviso di un nuovo messaggio, app chiusa | email | Telegram (passo 2), poi Web Push (passo 3) |
| Conferma di un invito | link via email | il link si consegna a voce o con WhatsApp `wa.me`; l'invito è già un link |
| Recupero su un telefono senza Telegram | email | staff reimposta; è il caso raro, e la via esiste |

Nessuno dei cinque casi richiede l'email. Il prezzo è che **due di questi
passano da una persona** (lo staff) invece che da un link automatico: è
accettabile per una squadra di 20–60 atleti, non lo sarebbe per 2.000.

---

## 6. In che ordine, e cosa si guadagna

| Ordine | Cosa | Tempo | Cosa si guadagna |
|---|---|---|---|
| 1 | email facoltativa nella configurazione (§3 passo 1) | 10 min | il prodotto funziona senza il canale rotto, oggi |
| 2 | collegamento Telegram guidato (§3 passo 2) | mezza giornata | avvisi gratuiti, bidirezionali, ad app chiusa |
| 3 | Web Push (§3 passo 3) | un giorno | chi non installa Telegram riceve lo stesso |
| 4 | dominio + Resend verificato, **solo se** serve l'email | 30 min + 10 €/anno | l'email torna disponibile, come canale in più |

Il passo 4 è facoltativo e resta per ultimo: è l'unico che costa soldi, e con i
passi 1–3 non serve a niente di essenziale.

---

## 7. Cosa questo documento non promette

- **Che WhatsApp sia gratis per avvisare.** Non lo è, e nessuna configurazione
  lo rende tale (§4).
- **Che il Web Push arrivi su iPhone senza installare l'app.** Non arriva (§3).
- **Che si possa togliere del tutto il codice email.** Non serve toglierlo:
  basta non dipenderne. Il giorno che c'è un dominio, il canale è già pronto.
