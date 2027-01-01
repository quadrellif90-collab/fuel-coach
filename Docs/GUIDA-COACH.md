# Fuel Coach — guida per il coach

Questa guida serve a **usare** l'app, non a svilupparla. Dice cosa fare, in che
ordine, cosa manca ancora e cosa non promettere a un atleta. È aggiornata alla
versione corrente del programma (vedi `CHANGELOG.md`).

> **Le password non stanno in questo file.** Un file nel repository lo leggerebbe
> chiunque abbia accesso al codice, e le credenziali si cambiano senza toccarlo.
> Dove trovarle è scritto nella sezione 1.

---

## 1. Entrare

| Cosa | Valore |
|---|---|
| Indirizzo | `https://fuel-coach.onrender.com` |
| Utente coach | **te lo dà l'amministratore** quando crea il tuo accesso (nessun accesso condiviso) |
| Utente amministratore | `admin` |
| Password | **le hai ricevute a parte**; sono state reimpostate il 01/12/2026 e sono gestite dall'app, non più da una variabile di Render |

Al primo accesso compare **Condizioni e privacy**: si legge, si spunta e si
continua. L'accettazione resta sul server con data, versione e indirizzo; alzare
la versione delle condizioni la fa ricomparire a tutti.

**Se la password è dimenticata** (una delle due, o entrambe):

1. GitHub → Actions → *Reimposta password* → **Run workflow** (si avvia a mano:
   i workflow non partono più da soli). Serve il secret `BACKUP_TOKEN`.
   `ADMIN_PASSWORD` su Render **non** reimposta niente: quella variabile non
   viene letta.
2. Il servizio genera un link monouso di trenta minuti e lo manda per email:
   **la mail non contiene la password**, solo il link.
3. Apri il link, scegli la password nuova e salva; le sessioni dell'amministratore
   si chiudono e il link non vale più.
4. Entra e cambiala: coach → Menù → **Password**; amministratore →
   Amministrazione → Manutenzione → **Cambia la mia password**.

---

## 2. I primi dieci minuti

1. **Atleti** (menù a sinistra): ci sono 20 atleti dimostrativi. Apri uno e
   guarda la scheda: Piano, Diario, Allenamenti, Check-in e test, Radar, Salute,
   Ricette, Profilo, Messaggi, Progressi.
2. **Invita una persona vera**: in **Atleti**, pulsante **Invita atleta**
   (oppure, in una scheda, **Invito**). Si scrive il nome e, se vuoi, il nome
   utente (lo ricava il server dal nome); il link monouso crea l'**atleta** e il
   suo **accesso**, e chi lo apre scrive il proprio nome e sceglie la password.
   Lo possono mandare il **coach, il nutrizionista, il nutricoach e
   l'amministratore**: l'invito ricorda il ruolo vero di chi l'ha creato. In
   Amministrazione → **Utenti** restano gli accessi, ma la password non è
   leggibile da nessuno: si può solo reimpostarla.
3. **Schemi**: sono i piani alimentari (7 già presenti: riposo, breve, forza, medio, lungo, molto lungo, gara). Se ne crea uno nuovo e
   si assegna ai giorni della settimana dell'atleta.
4. **Alimenti**: 221 voci con fonti (Open Food Facts, USDA, libreria italiana).
   La ricerca funziona senza nessuna chiave.
5. **Calendario**: allenamenti, gare, visite, scadenze. Un evento assegnato
   all'atleta compare anche nel suo telefono, se ha attivato il feed.

---

## 3. Cosa vede l'atleta

| Schermata | A cosa serve | Da sapere |
|---|---|---|
| Oggi | il piano del giorno, calorie e macro | — |
| Diario | sei pasti, grammature modificabili, ricerca alimenti | importa anche un CSV da MyFitnessPal o simili; senza bilancia si sceglie una **porzione a occhio** (cucchiaio, tazza, palmo) e la dose stimata si corregge dopo; il **piatto del ristorante** si salva una volta con «Salva nei miei piatti» e torna nella ricerca |
| Check-in | peso, sonno, energia, aderenza | **richiede il consenso ai dati di salute** (sezione 4) |
| Allenamenti | attività sincronizzate dai servizi collegati, **foto e video dell'attività** sulla mappa della traccia, **segmenti personali sui percorsi** con miglior tempo, storico e heatmap delle uscite, **attrezzatura e manutenzione** (bici, scarpe, parti, interventi, scadenze, associazione alle attività) | Garmin, Polar, COROS o Intervals.icu; le foto e i video sono allegati protetti visibili all’atleta e al suo staff e non entrano nel piano alimentare; i segmenti restano dell’atleta, li vede lo staff e non ci sono classifiche pubbliche |
| Radar | confronto fra serie fisiologiche | — |
| Salute | misure, esami, visite, infortuni, referti, **foto dei progressi** con data e nota (timeline e confronto di due foto), **misure corporee personalizzate** (vita, fianchi, torace, braccio, coscia, polpaccio o voce libera con unità e data, trend e differenza) e **diario del ciclo** facoltativo (mestruazioni, sintomi e temperatura basale, con fase e previsione indicative) | solo dopo il consenso; le foto sono allegati protetti visibili all’atleta e al suo staff; nessuna interpretazione clinica automatica e nessuna modifica automatica al piano |
| Ricette | ricette con ingredienti e macro, modalità cucina passo per passo | — |
| Messaggi | scrive al coach, al nutrizionista e al nutricoach, riceve le risposte | ogni messaggio dice chi lo ha scritto; le notifiche sono in app |
| Profilo | dati, canali, **Avvisi su Telegram**, **centro assistenza**, consenso, **feed del calendario**, **progressi condivisi**, **stampa la settimana**, password, **installa l'app sul telefono**, esci | «Installa l'app»: su Android e desktop il pulsante quando il browser lo offre (altrimenti dice quale browser lo offre), su iPhone e iPad i passi di Safari; «Non ora» la rimanda di trenta giorni |

**Progressi condivisi**: Profilo → *Progressi condivisi* → si scelgono le
categorie da mostrare (peso, diario alimentare, costanza) e la durata (24 ore,
7 o 30 giorni) e si preme «Crea link di condivisione». Il link e il codice si
vedono una volta sola: copiali subito. Chi apre il link vede solo le categorie
scelte in sola lettura e non può modificare nulla; il peso esce solo con il
consenso ai dati di salute. Ogni condivisione si revoca dal riquadro e il link
smette subito di valere; scaduta la durata, non vale più.

**Foto e video dell’attività**: nella scheda Allenamenti, sotto l’analisi
dell’attività scelta, si allega una foto (JPG, PNG o HEIC) o un video (MP4, MOV
o WEBM, fino a 6 MB) con «Allega all’attività». La posizione si legge dai dati
GPS del file (EXIF nelle foto JPEG, metadati ISO 6709 nei video): il file
compare numerato sulla mappa della traccia nel punto in cui è stato scattato,
oppure resta nell’elenco come «senza posizione». Solo l’atleta aggiunge i file;
li vedono l’atleta e il suo staff e non entrano nel piano alimentare.

**Segmenti personali sui percorsi**: nella scheda Allenamenti si sceglie
un’attività con traccia GPS e il tratto fra due valori (chilometri
dell’attività, oppure minuti se la traccia non porta la distanza), si dà un nome
e si preme «Crea segmento»: il segmento prende il percorso dalla traccia. Per
ogni segmento il riquadro mostra il **miglior tempo**, lo **storico dei
passaggi** e la **heatmap delle uscite**; i tempi si confrontano su tutte le
attività dell’atleta che passano dallo stesso percorso (un passaggio al
contrario o lontano non conta). I segmenti restano dell’atleta, li vede il suo
staff in sola lettura e non esistono classifiche pubbliche; piano alimentare e
diario non cambiano.

**Feed del calendario**: Profilo → *Apri il feed del calendario* → si copia un
indirizzo privato (`/api/calendar/ics_….ics`) e lo si incolla in Calendario →
Aggiungi calendario → Aggiungi abbonamento. Si aggiorna da sé e contiene solo
data, titolo, luogo e note dell'impegno: **nessun** peso, diario o dato di
salute. Chi ha quell'indirizzo vede gli impegni: va trattato come una password e
si revoca dallo stesso riquadro.

**Stampa la settimana**: Profilo → *Stampa la settimana* → si apre un foglio con
i sette giorni, schema, carico, calorie e impegni. È pensato per la borsa o il
frigorifero, non contiene dati di salute.

**Avvisi su Telegram**: Profilo → *Avvisi su Telegram* → *Apri Telegram* → nel
bot si preme Start. Il codice è monouso, scade dopo 15 minuti e il profilo
mostra «Telegram collegato» con il nome; *Scollega* toglie la chat dall'atleta.
Il campo a mano del chat id resta in Canali e notifiche come ripiego.

**Assistenza**: dal Profilo dell'atleta o dal menu dello staff si apre il **centro assistenza** con le FAQ del proprio ruolo (accesso, diario, notifiche, backup, privacy), ricercabili e richiudibili; sotto ci sono i contatti scelti dall'amministratore e il modulo per inviare una richiesta con categoria, descrizione e consenso facoltativo ai soli dati tecnici (versione app, browser, schermo e sezione, mai peso, sonno o altri dati di salute). Le richieste si vedono solo da chi le invia e dallo staff autorizzato, con stato **Aperta** o **Chiusa** (lo staff autorizzato le chiude o riapre). Se non ci sono FAQ per il ruolo o contatti configurati, la schermata dice cosa manca: senza contatti l'amministratore può aggiungerli dallo stesso centro assistenza. Il canale umano, la persona responsabile e il tempo di risposta restano da concordare.

---

## 4. Consenso ai dati di salute (importante)

Peso, sonno, bioimpedenza, esami, visite, infortuni, referti, **foto dei progressi**, **misure corporee personalizzate** e **diario del ciclo** sono **dati
sanitari** (art. 9 GDPR). Per questo c'è un consenso **separato** da quello
generale:

- senza consenso il server **rifiuta** di registrare quei dati (check-in
  compreso) e risponde dicendo dove accettarlo;
- il consenso si dà dal **Profilo** dell'atleta; resta con data e versione, e si
  può **revocare**;
- il **coach non può accettarlo al posto dell'atleta**;
- la lettura dei dati già presenti resta possibile: prima si guarda, poi si
  decide.

Appena inviti una persona vera, la prima cosa da fargli fare è **questo**
consenso, altrimenti il check-in non passa.

---

## 5. Cosa vede il coach

- **Atleti** — elenco, scheda atleta, piano della settimana, invio e stampa.
- **Calendario** — eventi, ricorrenze, conflitti, promemoria un'ora prima; per sedute lunghe e gare anche avvio e sollecito dopo la fine, solo se la seduta non è segnata come fatta. Per la gara l'avviso cita il piano approvato.
- **Comunicazioni** — modelli, programmazione, coda, esito per destinatario.
- **Gruppi** — messaggi a più atleti insieme e **sfide di gruppo** su un’abitudine misurabile (idratazione, proteine, check-in o costanza): si sceglie il gruppo, il titolo, l’abitudine e il periodo (massimo 90 giorni), la regola è dichiarata nella scheda e la classifica mostra solo nome e punteggio. Per il check-in serve il consenso ai dati di salute: senza consenso il check-in non entra in classifica e nessun valore di salute viene mostrato. L’atleta vede solo le sfide dei propri gruppi nel Profilo.
- **Inbox** — messaggi e check-in degli atleti in un unico posto.
- **Schemi** — piani alimentari con correzione calorie e alternative.
- **Alimenti** — libreria con fonti e verifica.
- **Ricette** — ricette condivise con gli atleti.
- **Evidenze** — articoli scientifici salvati, da collegare a schemi, alimenti, ricette, protocolli gara e note sull'andamento; dal contesto si ritrovano le «Evidenze collegate».
- **Analytics** — numeri di utilizzo.
- **Integrazioni** — servizi di allenamento e nutrizionali, con stato e costo.
- **Canali** — email, Telegram, WhatsApp: prove di consegna e diagnostica; il riquadro **Consegne recenti** mostra in sola lettura data e ora, canale, esito, motivo dell'errore e destinatario breve delle ultime consegne (email, Telegram, WhatsApp e Web Push), con filtri per canale ed esito e senza testo del messaggio né dati di salute.
- **Assistenza** — FAQ per ruolo, contatti configurati dall'amministratore e richieste di assistenza (proprie e degli atleti per lo staff autorizzato) con stato aperta/chiusa.

---

## 5-bis. Allenamento, dieta e spesa (chi decide cosa)

| Cosa | Chi lo decide | Dove |
|---|---|---|
| Piano di allenamento (sedute, calendario, carichi, periodizzazione, obiettivo peso) | **Coach**; l'**atleta** può cambiare il proprio carico | Calendario · «Come ti alleni» in Piano |
| Dieta (schemi, grammature) e **predefiniti per carico** | **Nutrizionista** | scheda atleta → Piano → «Nutrizione guidata dall'allenamento» |
| Se la dieta segue l'allenamento («automatica») o resta fissata | **Nutrizionista**, per ogni atleta | stesso riquadro, tendina «Chi decide la dieta» |
| Fabbisogno calorico, allergeni, applicare un **modello di settimana** | **Nutrizionista** | scheda atleta → Piano |
| Menù ideale: a un giorno, alla settimana o al mese (scelto da te o dall'assistente) | **Nutrizionista** | scheda atleta → Piano → «Menù ideale» |
| Dati di salute (misure, esami, visite, infortuni, diario del ciclo) | **Nutrizionista** (il coach legge) | scheda atleta → Salute |
| Test e valutazioni | **Coach** e **Nutrizionista** | scheda atleta → Test |
| Password di un atleta | **Coach** che lo allena (o **nutricoach**, se è lui il coach); **Amministratore** assegna l'atleta a un coach | scheda atleta → Utenti; un atleta senza coach lo prende chi fa il coach |
| Canali di notifica (email, WhatsApp, Telegram) | **Coach** (riceve la copia dei messaggi degli atleti) e **Atleta** (i propri); nutrizionista e nutricoach non ne hanno uno | Altro → Canali, nel proprio profilo |
| Lista della spesa | la **vede l'atleta** (e lo staff) | Piano → «Lista della spesa»: dalla settimana o dalle ricette, divisa per reparto, con spunta «comprato», copia, condivisione e stampa in sola lettura |

**Come funziona in pratica.** Il nutrizionista decide, per ogni carico
(riposo, leggero, moderato, intenso, molto, gara), quale schema vale. Se per un
atleta sceglie «automatica», quando il coach o l'atleta cambiano il carico di un
giorno la dieta di quel giorno segue il predefinito; se sceglie «fissata», la
dieta resta quella assegnata e il carico cambia solo l'allenamento. In entrambi i
casi il cambiamento è **detto a tutti**: notifica al coach e all'atleta e una
riga nella coda delle comunicazioni, quindi nel recap.

Il **menù ideale** si applica con lo stesso riquadro: a un giorno, a tutta la
settimana o al mese. Giorno e settimana fissano la dieta; il mese imposta anche
il predefinito del carico del menù, così da lì la dieta continua a seguire le
indicazioni dell'allenamento decise dal coach. Il menù lo sceglie il nutrizionista
oppure lo fa proporre all'assistente AI, e resta comunque lui ad approvarlo.

La **lista della spesa** somma le grammature dei sette giorni della settimana
effettiva (dieta + allenamenti) oppure quelle delle ricette scelte, e la divide
per reparto del supermercato con quantità e unità. La spunta «comprato» resta
solo su quello schermo e la lista si copia, si condivide o si stampa in sola
lettura: l'archivio del piano non cambia. Se un alimento non è più in libreria
la lista lo dice invece di inventarlo.

**Creare il nutrizionista.** Amministrazione → Staff → *Crea accesso*, ruolo
**Nutrizionista**, poi consegna nome utente e password una volta sola. La
**separazione dei compiti è accesa di default** dal 4.44.34: il coach non
modifica più la dieta (schemi, alimenti, ricette, base, salute), il nutrizionista
non modifica il carico di allenamento, e tutti leggono tutto. Se lavori da solo e
copri entrambi i ruoli hai due strade: spegni la separazione da Impostazioni —
la scelta resta anche dopo i deploy — oppure usa il ruolo **Nutricoach**, che fa
la dieta e l'allenamento senza essere limitato. Accesa senza un nutrizionista, il
coach non può più modificare la dieta finché qualcuno non la riprende in mano.

---

## 5-ter. La seduta: durata, carico, file e cosa manca

Una seduta in calendario porta anche **durata in minuti** e **carico** (riposo,
leggero, moderato, intenso, molto, gara). Sono i due dati che servono al resto.

- **File ZWO**: con «Scarica .zwo» (nella finestra evento o nella riga del
  calendario) l'atleta scarica la seduta pronta per Zwift o per il rullo: il
  file ha riscaldamento, tenuta e defaticamento alla potenza del carico. Lo
  scarica il coach e l'atleta a cui la seduta è assegnata; nessun altro.
- **Segnalazioni in calendario**: la seduta è marcata quando le mancano atleta,
  durata o carico, quando arriva dall'assistente e quando è già passata e non è
  stata rivista. Una seduta passata si chiude con «Segna come rivista» nella
  finestra evento.
- **Il carico parla con la dieta**: cambiando il carico di un giorno, la dieta
  può seguirlo (se il nutrizionista ha scelto «automatica») e il nutrizionista
  riceve un avviso `nutrition-load` per correggere il pre e il post della seduta.

- **Intervals.icu**: se l'atleta ha collegato la sua **chiave personale**
  (gratuita, nel suo Profilo → Connessioni), la finestra evento mostra «Invia a
  Intervals.icu»: la seduta arriva nel suo calendario, con i passi del file.
  «Aggiorna» la riscrive invece di duplicarla (lo stesso `uid`). Da lì
  Intervals la manda all'orologio **Garmin** dell'atleta, se lui in
  Intervals.icu → *Settings* spunta **Upload planned workouts** e autorizza
  Garmin Connect.

- **Garmin, COROS e Suunto direttamente**: se l'atleta ha collegato il servizio
  e il collegamento lo consente (attivo, non da riautorizzare, non in sola
  lettura; per COROS con il suo `openId`, per Suunto anche con la chiave di
  sottoscrizione), la finestra evento mostra «Invia a Garmin Connect», «Invia a
  COROS» o «Invia a Suunto». La seduta prende la forma del servizio — piano
  COROS, segmenti Garmin con la data, guida SuuntoPlus — e l'esito resta sulla
  seduta con provider, esito e ultima sincronizzazione: un invio riuscito
  diventa «Aggiorna», uno non riuscito «Riprova» e il motivo del rifiuto si
  legge accanto. Un errore del servizio non cancella l'ultima sincronizzazione
  riuscita. L'invio non cambia titolo, data, durata, carico né note della
  seduta.

Garmin con la chiave personale resta in **lettura** per attività e salute: se
Garmin rifiuta l'invio diretto (per esempio perché la chiave personale non
permette di scrivere), l'esito resta come «non riuscita» con il motivo e la
seduta originale è intatta; il file ZWO e Intervals.icu restano le altre
strade.

---

## 6. Amministrazione (utente `admin`)

| Scheda | Cosa fa |
|---|---|
| Panoramica | versione, schema, archivio, copie, **dimensione archivio**, **errori del client**, **rapporto operativo mensile** scaricabile in file di testo o PDF per il mese scelto (solo aggregati, sola lettura) |
| Utenti | atleti, password visibili (per consegnarle), sessioni |
| Staff | account personali per altre persone (così il registro dice chi ha scritto) |
| Sessioni | chi è collegato adesso, revoca |
| Backup | copie orarie, copia manuale, **ripristino**, prova di ripristino |
| Manutenzione | modalità manutenzione, pulizia, reimpostazione password |
| Impostazioni | tentativi di accesso, limiti, copie, tema a tre colori, **secondo fattore obbligatorio** |
| Registro | ultime operazioni, senza password e senza dati clinici |
| Sistema | stato del servizio, quote, contatto di sicurezza, riparazioni guidate e checklist **Consegna nuova installazione** in sola lettura |
| Integrità | controllo di coerenza dei dati |

**Secondo fattore**: se lo attivi per lo staff, chi non lo ha ancora configurato
entra lo stesso ma vede solo «Sicurezza accesso» finché non lo attiva: nessuno
resta chiuso fuori e le sessioni già aperte non cadono.

---

## 7. Copie di sicurezza

- **Copie orarie** dentro Supabase, conservate 14 giorni (quando il servizio è
  sveglio; se dorme, le copie si diradano).
- **Copia giornaliera** compressa nello Storage del progetto (bucket privato
  `fuel-backups`), tenuta 30 giorni, senza le sessioni. La scrive il servizio da
  solo e si ripristina dal pannello Backup come le altre.
- **Copia cifrata presso un altro fornitore**: solo se riaccendi a mano il
  workflow `backup.yml` (Actions → Run workflow). Non parte più da solo.
- **Prima di ogni ripristino** il sistema salva una copia «pre-ripristino».
- **Riepilogo settimanale**: ogni **lunedì** alle 07:00 (o all'ora scelta) il
  servizio compone il riepilogo della settimana appena conclusa — atleti senza
  check-in da sette giorni, aderenza media al piano, richieste del piano ancora
  aperte e visite in scadenza — e lo manda nell'app (e Web Push se lo hai
  attivato), con una copia per email se l'hai accesa. Non serve fare niente: il
  riepilogo arriva da solo, una volta a settimana, e il tocco apre il banco di
  lavoro del coach.
- **Una cancellazione non torna indietro**: se un atleta ha chiesto la
  cancellazione, anche ripristinando una copia vecchia non riappare.

Ripristino: Amministrazione → Backup → *Ripristina* su una copia, davanti alla
conferma scritta. Misurato: 20 atleti e 221 alimenti in circa mezzo secondo.

---

## 8. Cosa manca perché sia pienamente utilizzabile

Nessuna di queste cose blocca l'uso quotidiano con i tuoi atleti; tutte
riguardano le notifiche fuori dall'app e la vendita.

| Cosa manca | Dove si mette | Cosa cambia |
|---|---|---|
| **Invio email (Resend)** | Amministrazione → Canali → *Email*, oppure `RESEND_API_KEY` + `EMAIL_FROM` su Render | senza, i promemoria si vedono **solo aprendo l'app**; niente email |
| **Telegram** | `TELEGRAM_BOT_TOKEN` su Render, poi Profilo/Canali → collega il bot | messaggi e promemoria su Telegram |
| **Servizio di allenamento per atleta** | Profilo → Connessioni dell'atleta | Intervals.icu: gratis con la API key personale, e da lì partono le **sedute pianificate** (e all'orologio Garmin con *Upload planned workouts*); Garmin: chiave personale, sola lettura (scade in 30–365 giorni); Open Health Sync: l’istanza condivisa è già pronta (basta «Collega»), l’atleta non costruisce nessun server; Strava: serve un abbonamento attivo per creare l'app |
| **Pinger o istanza sempre accesa** | cron-job.org o UptimeRobot su `/api/ping` ogni 5 minuti, oppure piano Render a pagamento | promemoria puntuali; oggi il servizio è tenuto sveglio dal health check di Render, non da una garanzia |
| **DPIA e registro dei trattamenti** | documento tuo, non nel codice | condizione per gestire dati sanitari di altre persone |
| **Indirizzo di supporto** | contratto | promessa di risposta |
| **Pagamenti e fatturazione** | fornitore + contratto | senza, non c'è modo di incassare |

---

## 9. Cosa non promettere

- **Non è un'app da installare dallo store**: si usa dal browser e si può
  aggiungere alla schermata Home (Safari → Condividi → Aggiungi a Home).
- **Non ci sono notifiche quando l'app è chiusa**, finché non c'è l'invio email:
  quello che si vede è dentro l'app.
- **Non c'è una consegna garantita al secondo**: se il servizio è sospeso, un
  promemoria può arrivare in ritardo. Per una gara, il foglio stampato è più
  affidabile di un promemoria.
- **Non è multi-cliente**: un archivio, un coach. Due coach insieme
  richiederebbero un'installazione separata.
- **Non è un dispositivo medico**: dà stime e suggerimenti, non diagnosi.

---

## 10. Controlli periodici (dieci minuti al mese)

- `GET /healthz`: la versione deve essere quella appena pubblicata.
- `GET /opsz` (pubblica): `cron` e `backup` verdi; `workMinutes` basso (se
  cresce, il lavoro periodico non gira); `uptimeMinutes` che riparte senza deploy
  significa che il servizio è stato sospeso.
- Amministrazione → Backup: *Prova di ripristino* riuscita, ultima copia fuori
  sede sotto le 36 ore.
- Amministrazione → Panoramica: dimensione archivio, errori del client, zero
  errori di archiviazione.
- Amministrazione → Staff: nessun accesso che non serve più.
- Registro: nessun `login` fallito a raffica.

Quando qualcosa non va: `RUNBOOK.md` ha le procedure (sito che non risponde,
dati che sembrano sbagliati, accesso da revocare, password dimenticate).

---

## 11. Dove sono i documenti

| Documento | Quando serve |
|---|---|
| `../README.md` | avvio, configurazione, rotte, architettura |
| `ADMIN.md` | pannello, credenziali, backup, canali, altri host |
| `RUNBOOK.md` | qualcosa non va: guasti, ripristino, accessi |
| `../SECURITY.md` | modello di sicurezza, cifratura, ruoli |
| `../PRIVACY.md` | informativa e diritti dell'atleta |
| `COMMERCIAL.md` | servizio a pagamento: cosa manca davvero |
| `PILOT.md` | prova con atleti reali e criteri per fermarsi |
| `DESIGN.md` | regole visive: colori, spazi, movimento, accessibilità |
| `../ROADMAP.md` | cosa è fatto, cosa è aperto e cosa è manuale (unica roadmap operativa) |
| `BACKLOG-COMPLETAMENTO.md` | registro delle attività, delle evidenze e del lavoro manuale |
| `RICONCILIAZIONE-ROADMAP.md` | classificazione, mappa ID e doppioni fra roadmap, piano e backlog |
| `../WORKLOG.md` | stato e ripresa del lavoro |
| `../LICENSE` | condizioni d'uso proprietarie |


---

## 12. Le cose aggiunte nelle versioni 4.20–4.30

Sono le stesse cose che il registro delle versioni (`../CHANGELOG.md`) racconta una
per una. Qui c'è solo **cosa cambia per te**, e cosa continua a non essere
promesso.

### Assistente AI (scheda atleta → Piano)
- **Propone solo nel proprio ambito**: il nutrizionista la nutrizione, il coach
  l'allenamento, il nutricoach entrambi. Il coach non può generare diete, il
  nutrizionista non può generare allenamenti: il server rifiuta l'ambito sbagliato.
- **Niente entra nel piano senza il tuo «Approva»**: una proposta resta in attesa
  finché non la approvi o la rifiuti. Approvando, la nutrizione diventa uno
  schema (nuovo, oppure la riscrittura di uno schema che scegli tu) e
  l'allenamento diventa eventi in calendario.
- **Può proporre alimenti nuovi**, con i valori per 100 g: entrano in libreria
  **solo se approvi** e restano segnati come proposti, non verificati. Un nome che
  esiste già non viene duplicato; un alimento senza valori viene scartato; le
  calorie incoerenti si ricalcolano dai macro.
- **Si accende nel proprio profilo**: il riquadro «Il mio assistente AI» sta in
  **Altro → Il mio profilo** (staff) e nella scheda **Profilo** dell'atleta. Si
  collega il proprio account OpenRouter — si entra e si torna all'app, senza
  incollare niente — oppure si incolla la propria chiave del fornitore. In
  entrambi i casi resta sigillata sul proprio account, si vede mascherata e
  nessuno legge quella di un altro; l'amministratore vede solo **se** è stata
  collegata. Senza account né chiave l'assistente è spento e lo dice: non è un
  guasto da segnalare. «Scollega l'account» toglie il collegamento.
- **L'atleta ha il suo**, e propone **solo il proprio allenamento**: la dieta
  resta del nutrizionista, e un altro atleta non si tocca.
- **Non è un medico**: niente diagnosi, niente integratori prescritti. I numeri
  restano quelli dei test e delle misurazioni.

### Conti del giorno (senza AI)
- Carico e schema del giorno, fabbisogno che ne segue, quanto è stato registrato,
  acqua su obiettivo, peso con la differenza sulle misure di almeno sette giorni,
  minuti degli ultimi sette giorni e **cosa manca**. Un dato mancante è scritto
  come mancante: non viene stimato.

### Allergeni (scheda atleta → Piano)
- Il nutrizionista spunta ciò che l'atleta dichiara. L'app dice quali alimenti
  degli schemi della settimana li contengono e in quale pasto.
- Gli alimenti che **non dichiarano** allergeni sono elencati a parte: non sono
  «sicuri», sono da controllare sull'etichetta. Non sostituisce l'etichetta né una
  visita.

### «Come è andata» (atleta → Allenamenti; tu la leggi nella scheda atleta)
- Data, sforzo percepito 1–10, sensazioni e nota. Serve a chi non ha misuratori:
  il carico interno lo dichiara l'atleta. Il valore 0 non esiste, e senza sforzo
  e senza nota la registrazione viene rifiutata.

### Attrezzatura e manutenzione (atleta → Allenamenti)
- L’atleta registra bici, scarpe e parti che si consumano con distanza o ore,
  con intervallo e scadenza facoltativi; una parte può appartenere a una bici o
  a delle scarpe e ne eredita le attività. L’uso conta le attività associate
  dopo l’ultimo intervento; l’app avvisa quando una parte è da controllare o
  vicina alla soglia.
- «Registra intervento» salva data, cosa è stato fatto e, se indicata, la
  prossima scadenza; nella scheda Allenamenti ogni attività può essere
  associata all’attrezzatura. La scrittura è dell’atleta, lo staff legge.

### Diario del ciclo (atleta → Salute → Ciclo)
- Facoltativo e con consenso ai dati di salute: l’atleta registra per data
  mestruazioni, sintomi (crampi, mal di testa, gonfiore, stanchezza, sbalzi
  d’umore, mal di schiena, nausea, seno sensibile, appetito, insonnia) e
  temperatura basale (34–42 °C). Una voce per data: salvare di nuovo la stessa
  data la aggiorna.
- La scheda mostra la fase, il giorno del ciclo, il prossimo periodo e la
  finestra fertile indicativa, calcolati dalle sole voci registrate (durata
  28 giorni e periodo 5 giorni come stime dichiarate finché non ci sono due
  inizi registrati): non è una diagnosi né un metodo contraccettivo e non
  modifica piano, carichi o diario.
- Quando c’è un periodo registrato, la fase compare accanto ai carichi
  settimanali (Settimana e Forma e fatica); lo staff legge il diario in sola
  lettura.

### Assistenti esterni con OAuth 2.1 (atleta → Diario → Assistenti esterni)
- Oltre al token che l’atleta crea a mano, un assistente remoto può collegarsi
  con OAuth 2.1: l’assistente apre la pagina di autorizzazione, l’atleta accede
  con il proprio account e vede il consenso con gli scope richiesti. Sceglie
  quali concedere (le stesse letture e richieste di scrittura degli accessi
  manuali), la scadenza (30, 90 o 365 giorni) e spunta il consenso esplicito;
  può anche negare e tornare all’assistente senza creare nulla.
- Lo staff non autorizza al posto dell’atleta: se la sessione è dello staff la
  pagina chiede di uscire e accedere come atleta.
- L’accesso che nasce così compare nello stesso elenco, con lo stesso tetto di
  chiamate, lo stesso registro e la stessa conferma delle scritture; si sospende,
  si ruota o si revoca da lì. Alla scadenza l’assistente deve autorizzarsi di
  nuovo. I token pieni non compaiono nel registro né nei log.

### Riepilogo settimanale del coach
- Atleti senza check-in da sette giorni, aderenza media al piano, richieste del
  piano ancora aperte e visite in scadenza nei prossimi trenta giorni. Sono
  **nomi e conteggi**, non una pagella: nessuna valutazione dell'atleta. Senza
  dati da segnalare dice che la settimana è in ordine.

### Inbox → «Da dove cominciare»
- Una riga per atleta con i motivi raggruppati e il più urgente davanti; sotto
  resta l'elenco completo. Sono gli stessi motivi di prima, riordinati.

### Calendario → «Libreria e blocchi»
- «Metti in calendario» copia una seduta già fatta sull'atleta scelto e nella
  data in alto: la copia è una seduta nuova, modificarla non cambia l'originale.
- Il blocco (lunedì di partenza e settimane) si **legge** settimana per
  settimana, con lo scarico ogni terza: non si applica da lì, perché un blocco
  sbagliato costa più di un click in più.

### Altro
- **Zone dai test** (FTP e soglia cardiaca in watt e battiti): senza un test la
  risposta è «dato mancante», non numeri inventati.
- **Registro esportabile**: Amministrazione → registro, con `?format=csv`,
  filtrabile per persona e periodo. Non contiene password.
- **Condivisione dal browser**: una pagina condivisa verso l'app si apre in un
  riquadro: si può copiare il testo, o salvarla come **bozza da verificare**
  (nota, ricetta o alimento). La condivisione **non registra niente da sola**:
  niente pasto, ricetta o alimento nuovi; la bozza si conferma o si scarta, e il
  testo verificato si copia dove serve.

### Cosa continua a non essere promesso
- Nessuna notifica quando l'app è chiusa, se non per email, Telegram, WhatsApp
  o Web Push configurati; su iPhone il Web Push arriva solo con l'app nella
  schermata Home (iOS 16.4+). Il permesso del browser si chiede solo dopo un
  avviso perso, con la riga che spiega perché.
- Nessuna diagnosi, nessuna prescrizione, nessuna stima al posto di un dato che
  manca.
- I passi che dipendono da te restano aperti: accesso all'assistente (account
  OpenRouter o chiave personale), dominio Resend per scrivere agli atleti, pinger
  esterno, DPIA e indirizzo di supporto.
