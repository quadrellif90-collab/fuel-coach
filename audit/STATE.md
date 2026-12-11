# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 11/12/2026 — rilascio **5.64.121**: **A3 è verificato**.
Con la prova dell'archivio vecchio su un'installazione di prova
(`test/archive-old-install.test.js`) tutte le attese del fronte hanno la loro
prova: l'archivio si esporta, si ripristina (anche senza credenziali, con la
guardia), si controlla da solo, la copia fuori sede si ripristina dalla rotta e
un archivio a schema v1 apre un'installazione vera conservando dati, accessi
dichiarati e password. Onda 2: A3 e A11 verificati; resta A13.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 3 · A4 · la prima attesa senza prova: i ruoli della nutrizione nella
matrice.**

1. Aprire `audit/MATRIX.md`, sezione `A4`: le celle di ruolo sono scritte, la
   colonna `Prova` è vuota. La prima riga da chiudere è `/api/nutrition`
   (solo prefisso di guardia: `404` a tutti, le rotte vere stanno in
   `/api/nutrition/*`) e poi `/api/food-search`, dove la separazione dei
   compiti fa la differenza (coach `403`, nutrizione `200`).
2. La prova segue il metodo di `test/roles-matrix.test.js`: otto persone, una
   rotta, un'attesa per cella. Se una cella del MATRIX è sbagliata rispetto a
   quello che il server fa, è un difetto: prima `FINDINGS.md`, poi la correzione.
3. Le attese numeriche di A4 (calorie 4/4/9, giorno tipo rifatto a mano) stanno
   dopo: prima chi può chiamare cosa, poi i numeri.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  A4 · onda 3 · le attese di ruolo di /api/nutrition e
                        /api/food-search, dalla matrice (colonna Prova vuota)
Fronte e passo:         A4 · onda 3 · inizio del fronte
Cosa ho verificato:     A3 · verificato con quattro prove: l'export e il
                        ripristino con e senza credenziali (test/archive-http,
                        F-012), l'archivio che si controlla da solo
                        (test/archive-integrity, F-013), la copia fuori sede che
                        si ripristina dalla rotta con un finto Supabase
                        (test/offsite-restore) e l'archivio a schema v1 che apre
                        un'installazione di prova conservando dati, accessi
                        dichiarati e password (test/archive-old-install) ·
                        A11 verificato · A1 verificato · A2 verificato
Cosa NON ho verificato: A13 (onda 2, resta da fare: prestazioni e scala);
                        F-005 (debito, onda 4); F-006 (A12, aperto)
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
| A4 | 3 | da fare | — | — | — | — |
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
