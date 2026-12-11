# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.116**: **A1 è verificato**. Apre
l'**onda 2**, fronte **A3**. **La produzione è ferma alla 5.64.106** (F-011): i
rilasci 107–116 non sono in esecuzione finché Render non pubblica.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 2 · A3 · la prima attesa senza prova.**

1. Aprire `audit/MATRIX.md`, sezione `A3`, e leggerne le attese riga per riga.
2. Scrivere la prova della **prima riga che non ne ha una**, in un file suo o in
   quello del fronte (formato in `PLAN.md` §10), con il server in processo e la
   porta effimera quando l'attesa è di una persona.
3. Se la prova **cade**, registrare il difetto in `FINDINGS.md` prima di correggere,
   come per F-007, F-009 e F-010.
4. **Prima di aprire un altro fronte**, togliere `F-011`: la produzione deve dire
   la versione nuova su `/healthz` (Auto-Deploy su Render, o *Manual Deploy* del
   commit su `main`). Finché non lo dice, il codice nuovo è codice che nessuno usa.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  la prima attesa di A3 senza prova, dal MATRIX; una prova
                        per rilascio, e il difetto registrato prima della correzione
Fronte e passo:         A3 · onda 2 · passo 4 di §6 (inizio del fronte)
Cosa ho verificato:     A1 verificato: una prova nominata per ogni sua riga ·
                        POST /api/athlete-password (staff 403, senza sessione 401,
                        senza la password attuale 403, nuova corta 400, casella
                        spenta 403) · build verde
Cosa NON ho verificato: il deploy della 5.64.116 (Render ferma alla 5.64.106, F-011);
                        nessuna attesa di A3 è ancora stata letta riga per riga
Rischio lasciato:       la produzione serve il codice vecchio: F-007, F-009 e F-010 non
                        sono attivi per le persone che usano il sito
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
| A3 | 2 | in corso | — | — | — | — |
| A4 | 3 | da fare | — | — | — | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | in corso | F-005 corretto senza prova: la lista atleti dopo l'invito (debito, si paga in onda 4) | 5.64.102 | 09/12/2026 | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | in corso | F-011: produzione ferma alla 5.64.106 mentre il repository è alla 5.64.116 | 5.64.106 | 09/12/2026 | — |
| A12 | 4 | difetti aperti | F-006 | — | 09/12/2026 | — |
| A13 | 2 | da fare | — | — | — | — |
| A14 | 5 | da fare | — | — | — | — |

Fuori dalla tabella, ma da sapere: fra i difetti restano aperti `F-006` (A12, `S3`)
e **`F-011` (A11, `S2`: il deploy non è arrivato in produzione)**. I chiusi con prova
sono `F-001`–`F-004`, `F-007`, `F-009` e `F-010`; `F-008` è chiuso «senza difetto»;
`F-005` è debito.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105–5.64.115 | 09/12/2026 | in corso: A2 senza difetti aperti (F-007, F-009 e F-010 chiusi); A1 con tutte le famiglie provate tranne le celle di ruolo di `/api/athlete-password`; produzione ferma alla 5.64.106 (F-011) |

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
