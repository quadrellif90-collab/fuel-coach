# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 11/12/2026 — rilascio **5.64.119**: **A1 è verificato**, e
**A3 ha la sua seconda prova** (`test/archive-integrity.test.js`), che ha trovato e
chiuso **F-013**. **F-011 ha la sua causa vera** (F-014): su Render l'auto-deploy
è **acceso** (`autoDeployTrigger: commit` su `main`) e **ogni build cade** su quattro
prove HTTP che aspettavano il server dieci secondi invece di trenta; la correzione è
nella 5.64.119, in attesa del deploy.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**A11 · il deploy della 5.64.119.**

1. La build parte da sola (auto-deploy acceso): leggerla con l'integrazione Render
   API — `GET /services/{id}/deploys` finché è `live`, oppure `build_failed`.
2. Se è `live`: `GET https://fuel-coach.onrender.com/healthz` deve dire
   `5.64.119`, e `/opsz` deve avere `uptimeMinutes` ripartito da zero. Allora
   `F-011`, `F-014`, `F-007`, `F-009`, `F-010`, `F-012` e `F-013` sono attivi per
   le persone che usano il sito, e si chiudono in `FINDINGS.md`.
3. Se è `build_failed`: i log della build (`GET /logs` con `build`) nominano il
   file e il controllo; il difetto si registra in `FINDINGS.md` **prima** di
   correggerlo.
4. Poi si riprende **A3 · la terza attesa senza prova**: ripristinare la copia
   fuori sede da `/api/admin/restore` (la prova si scrive con un `fetch` finto,
   `test/offsite.test.js` mostra come).

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  leggere il deploy della 5.64.119 (auto-deploy acceso) e
                        /healthz: se è live, F-011 si chiude con la versione nuova
Fronte e passo:         A11 · onda 2 · la causa vera del deploy fermo (F-014)
Cosa ho verificato:     A11 · con l'API di Render: auto-deploy acceso (commit su
                        main); ogni push ha fatto partire una build e ogni build è
                        caduta (buildFailed, Exited with status 1); i log nominano
                        quattro prove HTTP cadute (F-014) · A3 · l'archivio si
                        controlla da solo (test/archive-integrity) · A1 verificato ·
                        suite verde (790 prove) e preview pubblicata
Cosa NON ho verificato: che la build della 5.64.119 passi; il ripristino della copia
                        fuori sede; la copia vecchia su un'installazione di prova
Rischio lasciato:       la produzione serve ancora la 5.64.106: F-007, F-009, F-010,
                        F-012 e F-013 non sono attivi per chi usa il sito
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
| A3 | 2 | in corso | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice»: la copia con le credenziali non azzera nessun accesso, quella senza risponde `409` e dice quanti ne azzera (F-012 chiuso); le migrazioni in `test/migrations.test.js`; test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi»: i tre problemi veri compaiono con il loro codice e la loro riga, e chi ha perso l’accesso si elenca invece di ricevere una password inventata (F-013 chiuso, 5.64.118); restano senza prova il ripristino della copia fuori sede e la copia vecchia su un'installazione di prova | 5.64.118 | 09/12/2026 | — |
| A4 | 3 | da fare | — | — | — | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | in corso | F-005 corretto senza prova: la lista atleti dopo l'invito (debito, si paga in onda 4) | 5.64.102 | 09/12/2026 | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | in corso | F-011 e la sua causa (F-014): su Render l'auto-deploy è **acceso** (`autoDeployTrigger: commit` su `main`) e **ogni build cade** — quattro prove HTTP aspettavano il server dieci secondi invece di trenta, e la build di Render li supera (log della `bld-dce04nm0tbcc73dka340`: 4 su 790). Correzione nella 5.64.119, la prima build della nuova versione è la prova | 5.64.106 | 11/12/2026 | — |
| A12 | 4 | difetti aperti | F-006 | — | 09/12/2026 | — |
| A13 | 2 | da fare | — | — | — | — |
| A14 | 5 | da fare | — | — | — | — |

Fuori dalla tabella, ma da sapere: fra i difetti restano aperti `F-006` (A12, `S3`),
**`F-011` (A11, `S2`: la produzione serve ancora la 5.64.106)** e **`F-014` (A11, `S2`:
la causa — quattro prove aspettavano il server dieci secondi invece di trenta, e la build
di Render cadeva lì)**. I chiusi con prova
sono `F-001`–`F-004`, `F-007`, `F-009`, `F-010`, `F-012` e `F-013`; `F-008` è chiuso «senza difetto»;
`F-005` è debito.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105–5.64.116 | 09/12/2026 | chiusa: A2 senza difetti aperti (F-007, F-009 e F-010 chiusi) e A1 verificato con una prova nominata per ogni riga |
| 2 | 5.64.117–5.64.118 | 09/12/2026 | in corso: A3 (l’archivio si ripristina e si controlla da solo), F-012 e F-013 chiusi con la prova davanti; produzione ferma alla 5.64.106 (F-011) |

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
