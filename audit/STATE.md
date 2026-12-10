# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.109** (A1: `/api/terms` e
`/api/terms/accept` provati; `/api/login-info` citato dalla prova dei ruoli).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 1 · passo 3 di A1: la revoca di un invito, che non ha una prova.**

1. Scrivere in `test/invite-profile.test.js` (che ha già l'impianto e gli inviti
   veri) la prova di `POST /api/invites/revoke`: il coach crea un invito, lo
   revoca (`200`), e il link risponde `404`; senza sessione `401`, e l'atleta
   non revoca (`403`). Il percorso dell'invito è quello di `state.invites`, e la
   colonna `Prova` della riga `/api/invites/*` va riempita con questa prova.
2. Poi le attese di `/api/me/*` che non hanno una prova nominata
   (`/api/me/export` e la cancellazione dei propri dati), e infine `/api/logout`,
   che ha già la prova in `test/workflows.test.js` e va solo citata nella matrice.
3. A1 è finito quando ogni sua riga nomina una prova: solo allora si apre `A3`
   (onda 2).

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  prova della revoca dell'invito in test/invite-profile.test.js
Fronte e passo:         A1 · onda 1 · passo 3 di §6 (dopo F-008 e F-009 chiusi)
Cosa ho verificato:     /api/terms (test/public-routes.test.js) e /api/terms/accept
                        (test/security-http.test.js: 401 senza sessione, 400 con
                        un consenso che non è vero, 200 e la sessione lo dice);
                        /api/login-info è citato da test/roles-matrix.test.js;
                        build verde
Cosa NON ho verificato: il deploy della 5.64.109 su Render; la revoca degli
                        inviti e /api/me/* senza prova nominata; F-006 (A12) aperto
Rischio lasciato:       F-005 è ancora un difetto chiuso senza prova (debito, onda 4)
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
| A1 | 1 | in corso | test/security-http.test.js · /api/login 200/401/429 · test/admin-claim.test.js · i quattro casi di F-008 | 5.64.107 | 09/12/2026 | — |
| A2 | 1 | in corso | test/roles-matrix.test.js · F-007, F-009 e F-010 chiusi con la prova davanti | 5.64.108 | 09/12/2026 | — |
| A3 | 2 | da fare | — | — | — | — |
| A4 | 3 | da fare | — | — | — | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | in corso | F-005 corretto senza prova: la lista atleti dopo l'invito (debito, si paga in onda 4) | 5.64.102 | 09/12/2026 | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | da fare | — | — | — | — |
| A12 | 4 | difetti aperti | F-006 | — | 09/12/2026 | — |
| A13 | 2 | da fare | — | — | — | — |
| A14 | 5 | da fare | — | — | — | — |

Fuori dalla tabella, ma da sapere: fra i difetti resta aperto solo `F-006` (fronte A12,
`S3`); i chiusi con prova sono `F-001`–`F-004`, `F-007`, `F-009` e `F-010`; `F-008` è
chiuso «senza difetto» (mancava la prova, non la correzione); `F-005` è debito.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105– | 09/12/2026 | in corso: A1 e A2, primo difetto chiuso con la prova davanti (F-007) |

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
