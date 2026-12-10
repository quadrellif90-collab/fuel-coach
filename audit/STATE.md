# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.107** (prove di A1: `/api/login`
con 401 e 429, e i quattro casi di F-008, chiuso «senza difetto»; resta aperto F-009).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**F-009 (`/api/coach-password`): la prova prima, poi la correzione.**

1. Scrivere in `test/security-http.test.js` la prova che **deve cadere**: il
   nutrizionista e il nutricoach chiamano `POST /api/coach-password` e devono
   ricevere `403` («riservato al coach o all’amministratore»); oggi la guardia è
   `isStaff`, quindi passano.
2. Correggere la guardia della rotta con il permesso che esiste già o con
   `access.isCoachRole` più l’amministratore, senza inventare permessi; il rifiuto
   porta un codice che il client sa aprire.
3. Poi tornare alle attese di A1 ancora senza prova: `/api/logout`,
   `/api/login-info`, `/api/terms` (GET e POST), la revoca degli inviti e
   `/api/me/*` che non hanno una prova nominata nella matrice.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  prova che fallisce per F-009: nutrizionista e nutricoach
                        su POST /api/coach-password devono ricevere 403
Fronte e passo:         A1 e A2 · onda 1 · passo 3 (F-008 chiuso) e passo 5 di §6
Cosa ho verificato:     F-008 chiuso «senza difetto» con la prova vera
                        (test/admin-claim.test.js: env, senza coach, 72 ore,
                        password valida) e /api/login con 401 e 429
                        (test/security-http.test.js); build verde
Cosa NON ho verificato: il deploy della 5.64.107 su Render; F-009 aperto; le
                        altre attese di A1 senza prova nominata
Rischio lasciato:       F-009 (S2): /api/coach-password accetta ogni staff, e un
                        nutrizionista può cambiare la password del coach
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
| A2 | 1 | difetti aperti | audit/MATRIX.md · inventario completo, attese parziali; F-009 | 5.64.107 | 09/12/2026 | — |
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

Fuori dalla tabella, ma da sapere: sono **aperti** `F-009` (fronte A2, `/api/coach-password`
accetta ogni staff) e `F-006` (fronte A12, `S3`); e resta **un difetto chiuso senza prova**
(`F-005`, fronte A9). I chiusi con prova sono `F-001`–`F-004`, `F-007` e `F-010`; `F-008`
è chiuso «senza difetto», perché mancava la prova e non il codice.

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
