# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 11/12/2026 — rilascio **5.64.124**: **A4 è verificato**.
Tutte le righe della sezione A4 della matrice hanno la loro prova, le ultime
quattro scritte in `test/roles-matrix.test.js` (modelli di settimana, proposta
di adattamento, diario alimentare con la dose corretta ed eliminata). La
richiesta del client che mostra al coach i pulsanti di scrittura delle ricette
è soddisfatta: ora compaiono solo a chi ha `recipes:write`/`recipes:publish`,
letti dai permessi della sessione. Difetti chiusi in questo fronte: F-015 (S2,
celle della matrice), F-016 (S1, il coach scriveva nel catalogo), F-017 (S2,
il diario non è dello staff).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 3 · A4 · l'ultima attesa, quella numerica: il giorno tipo con i numeri
rifatti a mano.**

1. Il criterio di chiusura di A4 sta in `audit/PLAN.md` §A4: «un giorno tipo, un
   mese applicato e un cambio di carico sono provati end-to-end, con i numeri
   ricalcolati a mano una volta». Le rotte sono tutte provate; i numeri no.
2. La prova segue l'impianto di `test/archive-http.test.js` (server in
   processo): il nutrizionista applica il menù al mese con la libreria della
   prova, il coach cambia il carico di un giorno, l'atleta mangia, e i conteggi
   del diario confrontano le calorie **ricalcolate a mano nella prova**
   (4 kcal/g per carboidrati e proteine, 9 per i grassi) con quelle che il
   server scrive.
3. Se un numero non torna, è un difetto: prima `FINDINGS.md`, poi la correzione.
   Poi A4 va a `verificato` e si apre A5.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  A4 · onda 3 · il giorno tipo end-to-end con le calorie
                        ricalcolate a mano nella prova, poi il cambio di carico
Fronte e passo:         A4 · onda 3 · passo 4 (criterio di chiusura)
Cosa ho verificato:     A4 · tutte le rotte del MATRIX con la loro prova; gli
                        ultimi casi in test/roles-matrix.test.js (modelli di
                        settimana, proposta di adattamento, diario dell'atleta
                        con dose corretta ed eliminata) · il client nasconde i
                        pulsanti di scrittura delle ricette a chi non ha il
                        permesso (F-016) ·
                        F-017 (S2) corretto con la prova: il diario non è dello
                        staff · F-015 (S2) · F-016 (S1) ·
                        A3 verificato (quattro prove) · A11 · A1 · A2 verificati
Cosa NON ho verificato: i numeri di A4 (giorno tipo, mese, cambio di carico,
                        4/4/9); A13 (onda 2, resta da fare); F-005 (debito,
                        onda 4); F-006 (A12, aperto)
Rischio lasciato:       la finta rete della prova offsite copia le chiamate, non
                        il servizio Supabase; il limite è dichiarato nel MATRIX
```

Nota sulla matrice: `/api/me/password` (la password personale di ogni staff, con
la vecchia) è una rotta diversa da `/api/coach-password` e non è stata toccata.

## I fronti

Una riga per fronte. `Prova` vuota (`—`) finché il fronte non è verificato; per
`difetti aperti` contiene i numeri `F-…` ancora aperti. La data e il «chi»
servono a un altro agente per sapere quanto è vecchia la verifica: una verifica
di dieci rilasci fa vale meno.

| Fronte | Onda | Stato | Prova | Rilascio | Data | Chi |
|---|---|---|---|---|---|---|
| A1 | 1 | verificato | una prova nominata per ogni riga: `test/roles-matrix.test.js` (/api/session, /api/connections, /api/logout, /api/athlete-password), `test/security-http.test.js` (/api/login 200/401/429, /api/terms/*, /api/me/password, /api/connections/*, /api/security/*, /api/ops/*, /api/cron/*), `test/admin-claim.test.js` (i quattro casi di F-008), `test/invite-profile.test.js` (/api/invites in tutti i suoi esiti e la revoca), `test/ics-http.test.js` (/api/ics-token), `test/passkeys.test.js`, `test/admin-reset.test.js`, `test/ingest-http.test.js` e `test/workflows.test.js` (/api/logout) | 5.64.116 | 09/12/2026 | — |
| A2 | 1 | verificato | test/roles-matrix.test.js · F-007 (`/api/code` con la proprietà), F-009 (`/api/coach-password`) e F-010 (`coachId`, la proprietà non si ruba), chiusi con la prova davanti | 5.64.108 | 09/12/2026 | — |
| A3 | 2 | verificato | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice» (F-012 chiuso); test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi» (F-013 chiuso, 5.64.118); test/offsite-restore.test.js (5.64.120) · «la copia fuori dal database si ripristina dalla rotta»: copia scritta dal servizio con il tick su un finto Supabase, controllo della copia dallo Storage, ripristino che riporta la password di prima, tre guardie; test/archive-old-install.test.js (5.64.121) · «l’archivio di una versione precedente si apre su un’installazione di prova»: schema v1, dati e password conservati, accesso ricreato senza password che si elenca in Integrità, secondo avvio che non cambia niente; le migrazioni come funzione in `test/migrations.test.js` | 5.64.121 | 11/12/2026 | — |
| A4 | 3 | in corso | test/roles-matrix.test.js · le dieci righe del MATRIX A4 con la loro prova: prefisso `/api/nutrition`, chiavi personali, ricerca alimenti, letteratura, ricette (F-016: il coach non scrive), modelli di settimana, adattamento, diario dell'atleta (F-017: non è dello staff); resta il criterio di chiusura numerico: il giorno tipo, il mese applicato e il cambio di carico con le calorie ricalcolate a mano (4/4/9) | 5.64.124 | 11/12/2026 | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | in corso | F-005 corretto senza prova: la lista atleti dopo l'invito (debito, si paga in onda 4) | 5.64.102 | 09/12/2026 | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | verificato | F-011 chiuso, con la causa (F-014): l'auto-deploy su Render era **acceso** (`autoDeployTrigger: commit` su `main`) e ogni build cadeva su quattro prove HTTP che aspettavano il server dieci secondi invece di trenta; corretta l'attesa a trenta, la build `bld-dce2cjm0tbcc73fnqp0g` della 5.64.119 dice «prove 790/790», il deploy `dep-dce2cjm0tbcc73fnqp00` è `live`, `/healthz` dice `5.64.119` e `/opsz` riparte (`uptimeMinutes: 1`) | 5.64.119 | 11/12/2026 | — |
| A12 | 4 | difetti aperti | F-006 | — | 09/12/2026 | — |
| A13 | 2 | da fare | — | — | — | — |
| A14 | 5 | da fare | — | — | — | — |

Fuori dalla tabella, ma da sapere: fra i difetti resta aperto `F-006` (A12, `S3`).
I chiusi con prova sono `F-001`–`F-004`, `F-007`, `F-009`, `F-010`, `F-011`, `F-012`,
`F-013` e `F-014`; `F-008` è chiuso «senza difetto»; `F-005` è debito.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105–5.64.116 | 09/12/2026 | chiusa: A2 senza difetti aperti (F-007, F-009 e F-010 chiusi) e A1 verificato con una prova nominata per ogni riga |
| 2 | 5.64.117–5.64.121 | 11/12/2026 | A3 verificato con quattro prove (F-012 e F-013 chiusi con la prova davanti) e A11 verificato con la produzione davanti; resta **A13** dell'onda 2, che l'ordine della tabella porta dopo A4 |

## Come si aggiorna questo file

- Una riga per fronte, **sette colonne**, sempre nello stesso ordine. Il
  controllo automatico legge solo le righe fatte così: una riga scritta diversa
  sparisce dal conteggio e il rilascio si ferma.
- Uno stato fra `da fare`, `in corso`, `verificato`, `difetti aperti`. Per dire
  «verificato» serve una prova nella sua colonna (formato in `PLAN.md` §10).
- Il **blocco di passaggio** si riscrive ogni volta che ci si ferma: cinque righe,
  nessuna facoltativa (`PLAN.md` §11.3).
- Quando un'onda si chiude, la riga si aggiunge alla tabella delle onde e
  l'«Ultimo aggiornamento» in cima cambia.
- Il «Prossimo passo esatto» si riscrive **sempre**: è la prima riga che un altro
  agente legge, e una riga vaga costa mezz'ora di ricerche.
