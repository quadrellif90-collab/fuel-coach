# Passaggio di consegne — Fuel Coach

> Snapshot aggiornato alla versione 4.44.70. Descrive lo stato **verificato dalla
> build**: lo stage `prova` del `Dockerfile` esegue `npm run check`, `npm test` e
> `node scripts/verify-backup-restore.js`, e la preview è stata pubblicata con
> esito positivo. Se leggi questo documento dopo nuove modifiche, non fidarti:
> rileggi `git status` e `git diff` prima di intervenire.

## Stato

- Lavoro completato, committato e pubblicato: `feat(4.44.66)` e i `fix` dalla
  4.44.67 alla 4.44.70 su `main`, con la build della preview verde prima di ogni
  push.
- Sito reale: `https://fuel-coach.onrender.com`. Il deploy della 4.44.69 è
  arrivato e **verificato**: `/healthz` risponde
  `{"ok":true,"version":"4.44.69","ready":true}` e la scheda Amministrazione
  mostra «4.44.69 · schema v17».
- Prova sul sito reale (browser dell’app, viewport 430×932): `/SECURITY.md`,
  `/PRIVACY.md`, `/robots.txt`, `/.well-known/security.txt` e `/manifest.json`
  rispondono con il tipo giusto e il contenuto atteso; `/api/health` e
  `/api/admin/handoff` senza sessione rispondono `401 Accesso richiesto`; una
  pagina inesistente ricade sulla shell senza `500`.
- **Difetti trovati dalla prova e corretti**:
  - l’ingresso di ogni vista partiva da `opacity:0`, quindi con l’animazione ferma
    tutte le viste restavano trasparenti (contenuto nel DOM, app che sembrava
    vuota) — corretto nella 4.44.67, e sul sito le schede ora si vedono;
  - il documento del passaggio era in una casella `70vh` che scorre da sola senza
    barra visibile: ~20 righe su ~130, il resto irraggiungibile a occhio —
    corretto nella 4.44.68, ora scorre la pagina e il markdown si legge;
  - una voce di elenco o una citazione che nel sorgente andava a capo diventava un
    paragrafo a sé, e un grassetto spezzato restava con gli asterischi a vista —
    corretto nella 4.44.69;
  - una voce rientrata (l’elenco dentro una voce) finiva nel testo con `- ` a
    vista — corretto nella 4.44.70.
- Misurato sul sito: la barra inferiore non copre l’ultima riga della scheda
  (47 px di spazio fra il chip e la barra a fine pagina); `.main` ha 124 px di
  margine inferiore.
- Non verificato sul sito: console ed elenco delle richieste fallite (il browser
  dell’app non li espone) e il comportamento con l’app in primo piano (le prove
  sono girate con l’app in secondo piano).
- `../Mobilità e Core` non è stato toccato (pulito all’ultimo controllo).

## Cosa è stato fatto

- **F5 — aderenza per periodo**: `GET /api/ai/adherence?days=` limita `days` a 14,
  calcola il periodo precedente della stessa durata e aggiunge `previous` e
  `deltaKcal`; il confronto è `null` se uno dei due periodi non ha giorni con
  schema. `extras-nutrition.js` mostra il confronto accanto alla media.
- **F6 — modelli settimanali**: il flusso salva → rimuove lo schema sorgente →
  applica a un altro atleta, e il modello riporta sia i giorni sia gli schemi; la
  prova HTTP è in `test/roles-matrix.test.js`.
- **P6 — destinazioni in uscita**: `outbound.js` (nuovo) impone HTTPS, nome host
  esatto, nessun IP/porta/credenziale, e un elenco consentito. I fornitori AI
  predefiniti stanno nel modulo; quelli propri si aggiungono con
  `FC_AI_ALLOWED_HOSTS`. `safeFetch` rifiuta ciò che non è ammesso e non segue i
  redirect. Il controllo è usato al salvataggio (fornitore AI e webhook Slack),
  prima di ogni chiamata al fornitore e dell’invio a Slack.
- **Messaggio nell’app**: se l’indirizzo salvato non è più ammesso, il pannello
  dell’assistente lo dice e le proposte restano ferme (`ai-endpoint-denied`).
- **Documentazione**: `FC_AI_ALLOWED_HOSTS` in `.env.example` e in
  `Docs/ADMIN.md`; `outbound.js` nell’elenco `npm run check`; `CHANGELOG.md` con
  le voci dalla 4.44.66 alla 4.44.70.
- **Build**: lo stage finale dipende dallo stage `prova` (copia e rimozione di
  `package.json`); `scripts/package.js` non conta le copie `--from=`.
- **Passaggio tecnico**: questo documento si legge dall’area Amministrazione,
  scheda «Passaggio tecnico», servito da `GET /api/admin/handoff` (solo
  amministratore). La rotta lo legge dal file: non è un file statico. Il markdown
  viene reso leggibile (titoli, elenchi, citazioni, codice) e scorre con la
  pagina.

## Prove

- `test/outbound-url.test.js`: elenco esatto, IP, HTTPS, redirect.
- `test/security-http.test.js`: fornitore e webhook Slack rifiutati al salvataggio,
  indirizzo salvato non più ammesso, `endpointAllowed` nello stato.
- `test/adherence-period.test.js`: confronto con il periodo precedente e caso
  senza giorni con schema.
- `test/docker-contract.test.js`: dipendenza effettiva dello stage finale.
- `test/roles-matrix.test.js`: passaggio tecnico riservato all’amministratore e
  flusso completo dei modelli settimanali.
- `test/ui.test.js`: l’ingresso di una vista non deve cambiare l’opacità.
- `test/admin-panel.test.js`: il passaggio tecnico si legge come un documento, il
  testo si sfugge prima dei marcatori, una riga di continuazione resta nella voce
  e il documento non torna in una casella che scorre da sola.

## Limiti noti

- Il contesto della build **non** porta `.env.example` (i file che cominciano con
  un punto non vengono caricati): la prova che controlla il nome della variabile
  nell’esempio si salta nella build e gira in locale e in CI, dove il file c’è.
  Nell’immagine resta la prova che il token di verifica del webhook Strava arriva
  dalla configurazione del server.
- `GET /api/state?since=` (O1) resta sospeso: `statepatch.js` non conserva una
  cronologia per singola voce, e un delta ricavato dal solo `updatedAt` sarebbe
  falso.
- `defer` (O2) resta sospeso finché non c’è una misura browser ripetibile
  prima/dopo su `DOMContentLoaded`: senza numero non si tiene.
- `.well-known/security.txt` non ha un canale concreto per le segnalazioni:
  `Contact` punta alla policy, che non è un canale. Serve una decisione del
  titolare su quale indirizzo indicare; non inventarlo.

## Regole di lavoro

- Non modificare `../Mobilità e Core`.
- Non committare né fare push senza richiesta esplicita (in questa tornata il
  titolare li ha chiesti: commit, push, deploy e prova sul sito reale).
- Non dichiarare esiti di prove o build senza l’output effettivo: qui la verifica
  disponibile è la build della preview e il sito reale (non c’è una shell).
