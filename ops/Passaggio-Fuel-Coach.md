# Passaggio di consegne — Fuel Coach

> Snapshot aggiornato alla versione 4.44.67. Descrive lo stato **verificato dalla
> build**: lo stage `prova` del `Dockerfile` esegue `npm run check`, `npm test` e
> `node scripts/verify-backup-restore.js`, e la preview è stata pubblicata con
> esito positivo. Se leggi questo documento dopo nuove modifiche, non fidarti:
> rileggi `git status` e `git diff` prima di intervenire.

## Stato

- Lavoro completato, committato e pubblicato: `feat(4.44.66)` e `fix(4.44.67)` su
  `main`, con la build della preview verde prima del push.
- Sito reale: `https://fuel-coach.onrender.com`. Il deploy della 4.44.66 è
  arrivato (`/healthz` risponde `{"ok":true,"version":"4.44.66","ready":true}` e la
  scheda Amministrazione mostra «4.44.66 · schema v17»); la 4.44.67 è stata
  pubblicata dopo.
- Prova sul sito reale (browser dell’app, viewport 430×932): `/SECURITY.md`,
  `/PRIVACY.md`, `/robots.txt`, `/.well-known/security.txt` e `/manifest.json`
  rispondono con il tipo giusto e il contenuto atteso; `/api/health` e
  `/api/admin/handoff` senza sessione rispondono `401 Accesso richiesto`; una
  pagina inesistente ricade sulla shell senza `500`. Nella scheda Amministrazione
  la scheda «Passaggio tecnico» ha caricato il documento (titolo, sezioni, nessun
  errore) e «Versione: 4.44.66 · schema v17».
- **Il difetto che la prova ha trovato**: l’ingresso di ogni vista partiva da
  `opacity:0`, quindi con l’animazione ferma tutte le viste restavano
  trasparenti (contenuto nel DOM, app che sembra vuota). Corretto nella 4.44.67:
  l’ingresso sposta soltanto.
- Non verificato sul sito: console ed elenco delle richieste fallite (il browser
  dell’app non li espone) e il pannello **visibile** dopo la correzione (l’app è
  rimasta in secondo piano durante la prova).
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
  le voci 4.44.66 e 4.44.67.
- **Build**: lo stage finale dipende dallo stage `prova` (copia e rimozione di
  `package.json`); `scripts/package.js` non conta le copie `--from=`.
- **Passaggio tecnico**: questo documento si legge dall’area Amministrazione,
  scheda «Passaggio tecnico», servito da `GET /api/admin/handoff` (solo
  amministratore). La rotta lo legge dal file: non è un file statico.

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
