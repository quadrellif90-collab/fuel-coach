# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.105** (F-007 corretto con la
prova davanti; F-010 aperto: la proprietà per singolo atleta non esiste).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 1 · passo 3 di A1 (finire le prove di A1) e la decisione su F-010.**

1. Aprire `test/security-http.test.js` e `test/roles-matrix.test.js` e segnare,
   riga per riga della matrice A1, quali famiglie hanno una prova e quali no.
   La prima attesa di A1 **senza** prova è il prossimo lavoro (passo 5 del §6):
   oggi senza prova sono `/api/login` (429 compreso), `/api/logout`,
   `/api/login-info`, `/api/terms`, la revoca degli inviti e `/api/me/*`.
2. Portare a termine la prova di F-008 (`/api/admin-claim`): i quattro casi di
   disponibilità (con `ADMIN_PASSWORD` → 409, senza coach → 409, finestra di 72
   ore scaduta → 409, password generata e valida → 200).
3. **Chiedere all'utente la strada per F-010**: introdurre il legame
   atleta → coach (cambio di schema sui dati delle persone, `PLAN.md` §11.5), o
   tenere la regola attuale e scriverla nei documenti come tale.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  scegliere la prima attesa di A1 senza prova (elenco sopra)
                        e scriverla in test/security-http.test.js; in alternativa
                        i quattro casi di F-008 in test/roles-matrix.test.js
Fronte e passo:         A1 e A2 · onda 1 · passo 3 e 5 di §6
Cosa ho verificato:     F-007 chiuso: la prova è caduta con «200 !== 403» e poi è
                        passata · test/roles-matrix.test.js · «il nutrizionista non
                        imposta la password di un atleta»
Cosa NON ho verificato: il deploy della 5.64.105 su Render; le altre famiglie di
                        A1 senza prova; F-008 e F-009 aperti; F-010 fermo su una
                        decisione che non è dell'agente
Rischio lasciato:       F-009 (S2): /api/coach-password accetta ogni staff anche se
                        il messaggio dice «riservato a coach e amministratore»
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
| A1 | 1 | in corso | test/roles-matrix.test.js · «il nutrizionista non imposta la password di un atleta» (una famiglia su undici) | 5.64.105 | 09/12/2026 | — |
| A2 | 1 | difetti aperti | audit/MATRIX.md · inventario completo, attese parziali; F-009 e F-010 | 5.64.105 | 09/12/2026 | — |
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
accetta ogni staff) e `F-010` (fronte A2, la proprietà atleta → coach non esiste, e la
decisione «solo sui propri atleti» aspetta l'utente), più `F-006` (fronte A12, `S3`); e
resta **un difetto chiuso senza prova** (`F-005`, fronte A9). L'unico chiuso con prova è
`F-007`, e la prova è quella nominata nella riga A1.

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
