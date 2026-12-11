# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 11/12/2026 — rilascio **5.64.120**: **A3 ha la sua terza
prova** (`test/offsite-restore.test.js`), il ripristino della copia giornaliera
fuori dal database dalla rotta, con un finto Supabase precaricato nel processo
(`test/fake-sb.js`, nessuna rete). La copia la scrive il servizio stesso
(`POST /api/cron/tick`, l'unico giro del lavoro con `FC_DISABLE_JOBS=1`) e il
ripristino riporta l'atleta con la password di prima: la rete di sicurezza si
percorre, non si promette.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 2 · A3 · l'ultima attesa senza prova: una copia vecchia si apre su
un'installazione di prova.**

1. Aprire `audit/MATRIX.md`, sezione `A3`: resta senza prova «un archivio di
   ogni versione precedente (v1…v17) si apre e conserva i dati» su
   **un'installazione di prova**, cioè il ripristino *eseguito* (non letto nel
   codice): `test/migrations.test.js` prova le migrazioni come funzione, non
   l'installazione che si ripristina.
2. La prova si scrive con lo stesso impianto di
   `test/archive-http.test.js` (server in processo, porta effimera): un archivio
   con schema vecchio dentro `state.json`, il server che parte, l'accesso che
   funziona, i dati conservati. Se la migrazione eseguita diverge da quella
   della funzione, è un difetto: si registra in `FINDINGS.md` prima di correggere.
3. Poi si chiude A3: la riga dello STATE va a `verificato` con l'elenco delle
   sue prove, l'onda 2 si chiude nella tabella delle onde.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  A3 · l'ultima attesa: la copia vecchia si ripristina su
                        un'installazione di prova (server che parte con un
                        state.json a schema vecchio e la migra eseguendo)
Fronte e passo:         A3 · onda 2 · passo 5 (fine del fronte)
Cosa ho verificato:     A3 · la copia fuori sede si ripristina dalla rotta con un
                        finto Supabase (test/offsite-restore.test.js): la copia
                        scritta dal servizio con il tick, il controllo che la
                        legge dallo Storage (credentials >= 1), il ripristino che
                        riporta la password di prima (credentialsReset 0) e le
                        tre guardie (400 senza conferma, 404 due volte) ·
                        A11 verificato · A1 verificato · A2 verificato
Cosa NON ho verificato: la copia vecchia su un'installazione di prova; F-005
                        (debito, onda 4); F-006 (A12, aperto)
Rischio lasciato:       la finta rete copia le chiamate, non il servizio
                        Supabase: il resto del percorso resta coperto dalle
                        attese di test/offsite.test.js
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
| A3 | 2 | in corso | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice»: la copia con le credenziali non azzera nessun accesso, quella senza risponde `409` e dice quanti ne azzera (F-012 chiuso); le migrazioni in `test/migrations.test.js`; test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi»: i tre problemi veri compaiono con il loro codice e la loro riga, e chi ha perso l’accesso si elenca invece di ricevere una password inventata (F-013 chiuso, 5.64.118); test/offsite-restore.test.js (5.64.120) · «la copia fuori dal database si ripristina dalla rotta»: copia scritta dal servizio con il tick su un finto Supabase, controllo della copia dallo Storage, ripristino che riporta la password di prima, tre guardie; resta senza prova la copia vecchia su un'installazione di prova | 5.64.120 | 11/12/2026 | — |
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
| 2 | 5.64.117–5.64.120 | 11/12/2026 | in corso: A3 (l’archivio si ripristina, si controlla da solo e la copia fuori sede si ripristina dalla rotta), F-012 e F-013 chiusi con la prova davanti; A11 verificato e F-011 chiuso: la produzione dice 5.64.119; resta l'ultima attesa di A3 |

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
