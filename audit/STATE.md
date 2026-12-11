# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 11/12/2026 — rilascio **5.64.129**: **F-021 (S2)** —
quattro celle di A6 dicevano il contrario del server: check-in, import del
diario e nota sono **dell'atleta** (lo staff `403`, e il check-in senza
consenso alla salute è `409 health-consent`), e la sonda `/api/health` sta
dentro il blocco autenticato (`401` senza sessione). Le prove sono in
`test/roles-matrix.test.js`.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 3 · A6 · il criterio di chiusura: i dati sanitari cifrati e il
consenso, end-to-end.**

1. Il criterio di `audit/PLAN.md` §A6: i dati sanitari **cifrati a riposo**
   (`fieldcrypto`) e leggibili solo dal server, il consenso che regola le
   scritture, il registro senza contenuti sanitari. `test/fieldcrypto.test.js`
   e `test/health-consent-http.test.js` provano le due metà; resta da provare
   il giro intero su un'installazione: il consenso concesso, una visita e un
   esame scritti, l'archivio su disco **cifrato** (il `state.json` non contiene
   il testo del referto), la lettura che riapre.
2. Le rotte del fronte sono tutte provate con F-021; la sezione A6 della
   matrice è completa.
3. Se un numero o una cifra non tornano, è un difetto: prima `FINDINGS.md`,
   poi la correzione. Poi A6 va a `verificato` e si apre A8 (assistente AI).

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  A6 · onda 3 · il giro intero del consenso: concesso,
                        visita ed esame scritti, state.json cifrato a riposo,
                        la lettura che riapre
Fronte e passo:         A6 · onda 3 · passo 2 (criterio di chiusura)
Cosa ho verificato:     F-021 (S2) corretto con la prova: check-in, import del
                        diario e nota dell'atleta (lo staff 403), il check-in
                        dietro consenso (409 senza, 200 con), la sonda /api/
                        health dietro sessione (401 senza, dettagli solo all'
                        amministratore) · annotazioni del coach provate ·
                        A5 verificato (calendario al file, blocco, GPX,
                        carboidrati) · F-018 · F-019 · F-020 ·
                        A4 verificato · A3 · A11 · A1 · A2
Cosa NON ho verificato: il giro intero della cifratura su disco; A13 (onda 2);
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
| A4 | 3 | verificato | test/roles-matrix.test.js · le dieci righe del MATRIX A4 con la loro prova (prefisso `/api/nutrition`, chiavi personali, ricerca alimenti, letteratura, ricette con F-016, modelli di settimana, adattamento, diario con F-017) · test/nutrition-day.test.js (5.64.125) · «il giorno tipo chiude coi numeri a mano»: due alimenti con l'Atwater esatto (165 e 290 kcal/100 g), il mese applicato (sette giorni + predefinito `riposo`, mode `auto`), il coach alza il carico del giovedì a gara e la dieta segue (`schemeAfter` `s_qa_gara`), l'atleta mangia 100 g e 150 g e il diario chiude a 600 kcal con 4·110 + 4·22 + 9·8 | 5.64.125 | 11/12/2026 | — |
| A5 | 3 | verificato | test/session-copy.test.js (5.64.128) · «la copia è una seduta a sé»: due atleti, la copia che non tocca l'originale (i due file ZWO sono diversi, l'originale identico prima e dopo), il blocco 3:1 letto con `periodizationBlocks` e applicato in calendario con le sue date, la traccia GPX che diventa piano (10 min, distanza dai punti), il calcolo carboidrati dell'atleta a mano (F-020); le celle di ruolo in test/roles-matrix.test.js (calendario, obiettivo peso, periodizzazione, valutazioni, servizi personali, Strava con F-019, revisione); la notifica al nutrizionista in test/workflows.test.js · «nutrizionista: gli avvisi dello staff» | 5.64.128 | 11/12/2026 | — |
| A6 | 3 | in corso | test/roles-matrix.test.js (5.64.129) · le sei righe del MATRIX A6 con la loro prova (F-021: check-in, import, nota e sonda); le rotte salute vere in test/health-consent-http.test.js (il giro del consenso) e la cifratura in test/fieldcrypto.test.js; resta il criterio di chiusura: il giro intero su un'installazione (consenso, visita ed esame scritti, state.json cifrato a riposo, lettura che riapre) | 5.64.129 | 11/12/2026 | — |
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
| 3 | 5.64.122–5.64.128 | 11/12/2026 | in corso: A4 verificato (rotte e numeri; F-015, F-016, F-017 chiusi) e A5 verificato (calendario al file, copia, blocco 3:1, GPX, carboidrati; F-018, F-019, F-020 chiusi); resta A6 |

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
