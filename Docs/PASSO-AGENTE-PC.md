# Passaggio all’agente sul PC — 22/12/2026

> **Eseguito.** Il 22/12/2026 l’agente sul PC ha portato il progetto dalla
> 5.116.0 alla **5.135.0** seguendo questo file: i quattro lavori della §3.1 e la
> passata UI/UX della §3.2 sono in produzione, e il registro esecuzione è in
> [`Docs/MASTER-ROADMAP.md`](MASTER-ROADMAP.md). Resta aperto un solo punto della
> §3.3, la suite browser: il job è rosso dal 5.109.0 (**F-074**). Per lo stato
> corrente valgono `main`, `/healthz` e
> [`audit/STATE.md`](../audit/STATE.md), non questo documento.

Questo file è il punto di ripresa per chi continua il lavoro da un computer con
shell. Dice **dov’è il progetto**, **cosa resta da fare**, **come è stato
pensato** e **come si porta avanti** senza rompere niente. Le regole del
repository restano [`AGENTS.md`](../AGENTS.md); qui c’è solo il raccordo.

## 1. Dove siamo

- Repository `fuel-coach`, ramo `main`, ultimo commit `d6508cb` —
  **versione 5.116.0** (deploy Render `dep-dcl4qmbbc2fs73aq4oi0` sul servizio
  `srv-dc277jmk1f9s73cbot80`, `https://fuel-coach.onrender.com/healthz`
  deve rispondere `{"ok":true,"version":"5.116.0","ready":true}`).
- La pubblicazione di anteprima (`publish_preview`) passa: `npm run check`,
  `secrets-check`, `audit-plan --check`, `audit-routes --check`,
  `verify-backup-restore` e l’intera suite (1073 prove) sono verdi.
- La roadmap è a **46 di 50**: i quattro lavori ancora aperti sono elencati in
  coda alla chat e nella roadmap del progetto (filtro per gruppo nelle notifiche
  recenti, conteggio dei non lettori sull’ultimo invio, reinvio dello stesso
  messaggio, avviso al coach quando tutti hanno letto). Nessuno è iniziato.
- I difetti F-069–F-073 (sotto) sono **corretti** con prova e rilascio 5.116.0.

## 2. Cosa è stato corretto in questo giro (5.116.0)

Registro completo in [`audit/FINDINGS.md`](audit/FINDINGS.md); in breve:

1. **F-069** — un invio a un gruppo mandava la copia email/Telegram/WhatsApp
   anche a chi aveva spento quel canale in «Canali e notifiche». Ora la regola
   è pura in `comms.js` · `groupChannels(contact, requested, available)` (usa
   `contact.pref`), il server la applica destinatario per destinatario
   (`groupExternalChannels` + `channels.deliverMany({ channelsFor })`).
   Prova: `test/group-channel-prefs.test.js`.
2. **F-070** — un messaggio programmato per un’ora già passata partiva
   subito, zitto. Ora `POST /api/notify-group` rifiuta con
   `400 l’ora scelta è già passata` oltre i due minuti di tolleranza; entro i
   due minuti parte subito (il giro periodico non è più fine del minuto).
   Prova: caso nuovo in `test/group-message-schedule.test.js`.
3. **F-071** — un salvataggio fallito poteva duplicare un messaggio
   programmato (notifiche in app + copie esterne già uscite, programmazione
   ancora su disco). Ora `runScheduledGroupMessages` crea le notifiche in app,
   toglie la programmazione e **salva** (`await persist()`) prima di chiamare
   `deliverGroupChannels`; se il salvataggio fallisce rimette programmazione
   e notifiche com’erano e non esce niente.
   Prova: `test/group-schedule-persist.test.js`.
4. **F-072** — eliminare un gruppo lasciava le sue programmazioni
   nell’archivio, invisibili e da non poter annullare. Ora
   `pruneScheduledNotifs()` le toglie appena i gruppi cambiano (rotta
   `DELETE /api/groups`, salvataggio per differenza, salvataggio intero e giro
   periodico); la rotta di eliminazione dice `cancelled`.
   Prova: caso nuovo in `test/group-message-schedule.test.js`.
5. **F-073** — l’ora scelta per un messaggio programmato era letta nel fuso
   del processo (`TZ`), non in `Europe/Rome`. Ora `comms.js` · `stamp` risolve
   l’ora nel fuso del prodotto (e rifiuta un’ora che a Roma non esiste, cioè il
   salto dell’ora legale). Prova: `test/group-schedule-timezone.test.js`
   (server di prova avviato con `TZ=UTC`).

## 3. Cosa resta da fare

### 3.1 I quattro lavori della roadmap (nessuno iniziato)

Fare **un lavoro per volta**, solo su richiesta, con la regola del registro:
un difetto che si trova entra in `audit/FINDINGS.md` **prima** della
correzione, e si chiude con prova e rilascio. Titoli e descrizioni completi
stanno in coda alla chat e nella roadmap del progetto:

1. filtrare «Notifiche recenti» per gruppo (selettore Tutti/gruppo, al massimo
   venti invii, non cancella niente);
2. mostrare sull’ultimo invio di un gruppo chi non ha ancora letto («2 da
   leggere» / «tutto letto», tocco → elenco «Chi ha letto l’invio»);
3. reinviare lo stesso messaggio al gruppo (testo e canali già scelti; il
   vecchio invio e i suoi esiti restano);
4. avviso al coach quando l’ultimo atleta legge un invio (una volta per invio,
   niente per gli invii programmati non partiti né per i ritirati; il tocco apre
   «Chi ha letto l’invio»).

### 3.2 Passata di UI, UX e design (nuovi lavori in roadmap)

Giro di controllo su interfaccia, accessibilità e resa visiva; i punti concreti
da affrontare ci sono già nella roadmap (icona accanto al titolo):

- **bersagli tattili**: portare a 44 px i comandi secondari (`.btn.sm`,
  schede, pillole dei canali), oggi più bassi del minimo comodo col dito;
- **annunci ai lettori di schermo**: i numeri che cambiano (conteggio non
  lette nella barra, «N di M letti», «Richiesta inviata», esiti dei ritiri)
  vanno in una regione `aria-live="polite"`; i modali devono confinare il
  fuoco già fatto in F-034, da ricontrollare su quelli nuovi;
- **contrasto del tema scuro**: calcolare il contrasto dei token derivati e dei
  colori di avviso (`--gold`, `--danger`) e aggiungere il controllo a
  `FCThemeAdmin.warnings`;
- **righe dentro i 320 px**: ogni riga nuova (invii recenti con «Ritira non
  lette», schede dei gruppi con i pulsanti) deve andare a capo e non allargare
  la pagina; verificare con `scrollWidth === clientWidth` a 320 px;
- **stati vuoti e di errore**: ogni elenco nuovo deve dire cosa manca e cosa
  fare (es. «Nessuna notifica inviata di recente», «Nessuna programmazione»),
  senza lasciare il vuoto muto.

### 3.3 Verifiche da rifare sul PC

- suite Node: `npm test` (o `npm run check` per sintassi e registri prima);
- soglia di copertura: `node scripts/coverage.js`;
- registri: `node scripts/audit-plan.js --check` e
  `node scripts/audit-routes.js --check`;
- prova di ripristino: `node scripts/verify-backup-restore.js`;
- **suite browser** (serve Docker, sul telefono non gira):
  `Dockerfile.browser` costruisce Chromium e WebKit e lancia Playwright sopra
  `test/browser/ci/` (`reliability.spec.js`, `responsive.spec.js`,
  `staff-roles.spec.js`, `share-drafts.spec.js`). È la prima cosa da rilanciare
  sul PC dopo ogni modifica di interfaccia.

## 4. Come è stato pensato (le regole che non si cambiano)

- **L’app resta la via che arriva sempre**: una notifica nell’app si crea per
  ogni messaggio e per ogni atleta; email, Telegram e WhatsApp sono copie
  facoltative, spente da chi non le ha accese in «Canali e notifiche»
  (`contact.pref`), e non promettono consegna se non sono pronte.
- **I testi dicono la verità**: se una copia non parte lo si dice («canale non
  configurato», «email non verificata», «Telegram non collegato»); nessuna
  schermata promette un invio che il server non farà.
- **Il server decide, il client mostra**: i permessi, i ruoli, i limiti e gli
  esiti si controllano nel server (`server.js`), letti dal codice e dalle
  prove HTTP; il client non offre un’azione che il server rifiuterebbe.
- **La persona prima dello staff**: i dati di un atleta li vedono il suo coach e
  lo staff solo per i ruoli previsti; il nutrizionista e il nutricoach non
  toccano quello che non è loro.
- **Niente dipendenze dal fuso del processo**: le date del prodotto si
  calcolano in `Europe/Rome` con `Intl` (`PRODUCT_TIMEZONE`), mai con
  l’orologio del container.
- **Ogni lista ha i suoi stati**: vuoto (cosa manca), caricamento, errore
  (con «Riprova»), e a 320 px non esce dal bordo.
- **Le prove tengono chiuso il difetto**: ogni correzione porta la sua prova
  (pura se è logica, HTTP se è una rotta, statica se è una regola, browser se
  è interfaccia) e si annota in `audit/FINDINGS.md` con gravità, causa,
  correzione, prova, rilascio.

## 5. Come portarlo avanti

1. Allineare: `git fetch origin && git switch main && git pull --ff-only`.
   Verificare che `main` sia uguale a `origin/main` e che la produzione
   risponda con la versione giusta (`/healthz`).
2. Per ogni modifica: ramo breve o direttamente su `main` come si è fatto
   finora; prima di toccare un’area, leggere `Docs/AGENT-HANDOFF.md` e
   `audit/STATE.md`; per il lavoro in corso consultare `audit/FINDINGS.md`.
3. Sviluppare: `npm run offline` avvia il server in locale con archivio e
   credenziali proprie (niente Internet). Le prove: `npm test`.
4. **Non cambiare mai** i file generati né le credenziali: le chiavi vivono
   nelle variabili d’ambiente del servizio o nell’archivio, non nel codice.
5. Chiudere ogni giro di modifica:
   - registrare i difetti trovati **prima** di correggerli;
   - `npm run check && node scripts/secrets-check.js && node scripts/audit-plan.js --check && node scripts/audit-routes.js --check && node scripts/verify-backup-restore.js && node scripts/coverage.js`
     (è la stessa sequenza della build: se è verde qui, è verde lì);
   - alzare la versione in `package.json`, `sw.js` (`CACHE_NAME`),
     `server.js` (`APP_VERSION`), `README.md` e `index.html` (`?v=` in tutte le
     righe — sono 44);
   - scrivere la voce in `CHANGELOG.md` e aggiornare
     `Docs/AGENT-HANDOFF.md` (cosa cambia e come si prova);
   - pubblicare l’anteprima (`publish_preview` in chat, qui sul PC la build
     Docker di `Dockerfile` fa la stessa sequenza);
   - committare e spingere su `main`: il push avvia da solo il deploy Render;
     verificare `/healthz` con la versione nuova e `/opsz` per cron e copie.
6. Se si tocca l’interfaccia: rilanciare anche la suite browser
   (`Dockerfile.browser`, Chromium e WebKit) e provare a 320 px e 1280 px, con
   tastiera (Tab, Escape, fuoco che torna) e a zoom 200%.
7. Aggiornare la roadmap: segnare il lavoro come fatto solo quando tutto
   quello che descrive è implementato; quando resta un solo lavoro, prima di
   chiudere il giro aggiungerne altri tre o cinque che vengono dopo.

## 6. Limiti conosciuti dell’ambiente telefono

- Nessuna shell: le prove girano solo nella build dell’anteprima; le prove
  browser richiedono Docker e non girano dal telefono.
- La preview è privata: `https://fuel-coach-1y6j--preview.freemilk.app`
  risponde 404 se non si è dentro la sessione dell’app; è normale.
- I segreti non si chiedono né si scrivono in chat: vivono nelle variabili
  d’ambiente di Render e Supabase.
