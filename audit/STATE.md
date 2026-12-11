# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.115** (A1: `POST /api/invites`
provato in tutti i suoi esiti; `/api/ingest` col token provato in HTTP). **La
produzione è ferma alla 5.64.106** (F-011): i rilasci 107–115 non sono in
esecuzione finché Render non pubblica.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 1 · A1 · l'unica cella senza prova nominata: le celle di ruolo di
`POST /api/athlete-password`.** Tutto il resto di A1 ha un nome di prova.

1. In `test/security-http.test.js`: l'atleta cambia la propria password
   conoscendo quella attuale (`200`); con la password attuale sbagliata `403`;
   con l'amministratore che ha spento «l'atleta può cambiare la propria password»
   `403`; lo staff riceve `403`, perché la rotta è per l'atleta.
2. Poi A1 passa a `verificato`.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  prova di POST /api/athlete-password (atleta 200 con la
                        password attuale giusta, 403 con la sbagliata, 403 se
                        spenta, 403 per lo staff), poi A1 a verificato
Fronte e passo:         A1 · onda 1 · passo 3 (ultima prova che manca)
Cosa ho verificato:     POST /api/invites in HTTP: 401 senza sessione (nuova, passata),
                        403 per l'atleta (già in invite-profile), 200 e 409/400 del
                        coach (già in invite-profile); controllo dei deploy: Render
                        ferma alla 5.64.106 (F-011, uptime 957 minuti)
Cosa NON ho verificato: il deploy della 5.64.115 (Render non ha pubblicato); la
                        rotta /api/athlete-password in HTTP
Rischio lasciato:       la produzione serve il codice vecchio: F-007, F-009, F-010 non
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
| A1 | 1 | in corso | test/roles-matrix.test.js · /api/connections e /api/logout · test/security-http.test.js · /api/login, /api/terms/*, /api/me/password, /api/connections/*, /api/ops/*, /api/cron/* e /api/security/* · test/admin-claim.test.js · i quattro casi di F-008 · test/invite-profile.test.js · /api/invites in tutti i suoi esiti e la revoca · test/ics-http.test.js · /api/ics-token · test/passkeys.test.js · /api/passkeys · test/admin-reset.test.js · il link di reset · test/ingest-http.test.js · /api/ingest col token e /api/ingest-token · **resta senza prova nominata: le celle di ruolo di `/api/athlete-password`** | 5.64.115 | 09/12/2026 | — |
| A2 | 1 | in corso | test/roles-matrix.test.js · F-007, F-009 e F-010 chiusi con la prova davanti | 5.64.108 | 09/12/2026 | — |
| A3 | 2 | da fare | — | — | — | — |
| A4 | 3 | da fare | — | — | — | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | in corso | F-005 corretto senza prova: la lista atleti dopo l'invito (debito, si paga in onda 4) | 5.64.102 | 09/12/2026 | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | in corso | F-011: produzione ferma alla 5.64.106 mentre il repository è alla 5.64.115 | 5.64.106 | 09/12/2026 | — |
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
