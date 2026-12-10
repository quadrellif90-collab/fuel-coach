# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.108** (F-009 corretto con due
prove cadute prima; l'onda 1 non ha più difetti aperti in A2).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 1 · passo 3 di A1: le attese che non hanno ancora una prova nominata.**

1. Aprire `audit/MATRIX.md`, riga per riga di A1, e segnare quali famiglie hanno
   una prova nella colonna `Prova` e quali no. La prima **senza** prova è il
   prossimo lavoro: oggi sono `/api/logout`, `/api/login-info`, `/api/terms`
   (GET e POST), la revoca degli inviti e `/api/me/*` che non hanno una prova
   nominata.
2. Scrivere quella prova in `test/security-http.test.js` (che ha già l'impianto,
   con il server in processo e la porta effimera), o in un file suo se le
   installazioni servono diverse, e tenerla verde.
3. Poi aprire `A3` (onda 2) solo dopo che A1 ha una prova per ogni attesa.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  la prima attesa di A1 senza prova nominata (elenco
                        sopra) in test/security-http.test.js
Fronte e passo:         A1 · onda 1 · passo 3 di §6 (dopo F-008 e F-009 chiusi)
Cosa ho verificato:     F-009 chiuso: due prove cadute con «200 !== 403» e poi
                        passate · test/roles-matrix.test.js · «il nutrizionista
                        non cambia la password del coach» e «il nutricoach non
                        cambia la password del coach»; build verde
Cosa NON ho verificato: il deploy della 5.64.108 su Render; le attese di A1 senza
                        prova nominata; F-006 (A12) aperto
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
