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

Il **Web Push** c'è dal 17/12/2026 (NOT-02) ed è completo dalla 5.72.0: `push.js` con le chiavi VAPID salvate nell'archivio, le rotte `/api/push/*`, `sw.js` con `push` e `notificationclick`, l'invio per ogni notifica in-app, il pulsante «Avvisi sul telefono» in Canali e notifiche e la riga che chiede il permesso dopo un avviso perso (solo al clic). Resta la prova reale con app chiusa su un browser supportato; su iPhone serve l'app nella schermata Home (iOS 16.4+).

---

## 3. Il piano, in tre passi

### Passo 1 — L'email diventa facoltativa (fatto, 5.70.0)

Cosa c'è nel programma:

1. In **Comunicazioni → Canali**, il canale email si spegne per atleta e per
   staff senza spegnere App e Telegram: ogni canale si accende da sé.
2. I testi di benvenuto dell'invito e del profilo dicono la verità: «gli avvisi
   arrivano nell'app; se vuoi anche su Telegram, apri il collegamento che trovi
   in Profilo».
3. Il recupero dell'amministratore si fa **solo** con `BACKUP_TOKEN` (§2), non
   con il link email.

Un'email non verificata non compare come canale pronto: `/api/channels` la dice
configurata ma non pronta (`ready: false`), `channels.deliver` non tenta
l'invio e non promette consegna. La verifica del dominio si fa dal pannello
(«Verifica e invia la prova» o «Controlla i canali»), si conserva nell'archivio
e si azzera se fornitore, mittente o chiave cambiano. Il recupero
dell'amministratore resta su `BACKUP_TOKEN`.

Effetto: il prodotto funziona per intero senza un solo messaggio email; dominio
e Resend restano un passo facoltativo a parte.

**Costo: zero.**

### Passo 2 — Telegram come canale principale esterno (fatto, 5.71.0)

Telegram è l'unico canale **gratuito e bidirezionale** davvero utilizzabile:

- **Gratis**: Bot API senza quota pratica (30 messaggi/secondo per chat);
- **bidirezionale**: l'atleta scrive al bot e il messaggio entra nel thread
  dell'app, quindi non serve un secondo posto dove leggere;
- **nessun dominio, nessuna verifica, nessun costo per messaggio**;
- **funziona ad app chiusa**, che è più di quanto faccia il Web Push su iOS.

Cosa c'è nel programma:

1. **Il collegamento guidato.** In *Profilo → Avvisi su Telegram → «Apri
   Telegram»* l'app genera per l'atleta un codice monouso, apre il bot con
   `https://t.me/<bot>?start=<codice>` e, quando l'atleta preme **Start**, il
   webhook riceve l'`update` con il suo `chat.id`, associa la chat all'atleta e
   consuma il codice. Il campo a mano del chat id resta in Canali come ripiego.
2. **Il codice monouso** vale una volta e scade dopo 15 minuti; un codice
   sbagliato, scaduto o già usato non collega niente e non tocca il
   collegamento di un altro atleta.
3. **La conferma nell'app**: il profilo mostra «Telegram collegato» con il nome
   e «Scollega», che toglie la chat dall'atleta; lo stesso comando resta in
   Canali e notifiche.

**Costo: zero** in denaro; il lavoro è nella 5.71.0, con le prove HTTP in
`test/telegram-link.test.js` e `test/telegram-webhook.test.js`.

### Passo 3 — Web Push per gli avvisi ad app chiusa (fatto, 5.72.0)

Serve dove Telegram non arriva: chi non vuole installare un'altra app. È
gratuito e non ha quota.

Cosa c'è nel programma:

1. **Chiavi VAPID** una volta per installazione, generate dal server al primo
   avvio con `crypto` e salvate nell'archivio (`state.pushKeys`) — non in una
   variabile d'ambiente, così una reinstallazione non invalida le
   sottoscrizioni. La chiave privata non esce verso il browser.
2. **Rotte**: `GET /api/push/key` (chiave pubblica), `POST /api/push/subscribe`
   (la sottoscrizione del browser, legata alla persona della sessione) e
   `POST /api/push/unsubscribe` (toglie solo le proprie).
3. **`sw.js`**: l'handler `push` mostra la notifica e `notificationclick` apre
   l'app sulla schermata giusta (`?push=…`).
4. **Invio**: quando una notifica entra in coda per un atleta con una
   sottoscrizione, si manda anche il push. Se il servizio risponde `410 Gone`
   (o `404`), la sottoscrizione si cancella da sola e si salva.
5. **Il permesso si chiede quando serve**, non all'ingresso: dopo un avviso
   perso con l'app chiusa, una riga in cima alla scheda spiega perché e chiede
   il permesso solo al clic. Su iPhone dice che serve l'app nella schermata di
   avvio (iOS 16.4+).

**Costo: zero** in denaro; il lavoro è nella 5.72.0, con le prove
`test/push.test.js`, `test/push-http.test.js` e `test/service-worker.test.js`.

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
