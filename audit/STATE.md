# Dove siamo — il registro del controllo a tappeto

Ultimo aggiornamento: 09/12/2026 — rilascio **5.64.104** (impianto del metodo,
inventario della superficie, protocollo per un agente che cambia modello).

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**Onda 1 · passo 1 — le tre attese ancora `?` di A1.** Il resto della matrice A1
ha un'attesa scritta; queste tre no, e senza di loro il fronte A1 non si chiude.

1. `search_files`, `file_glob: server.js`, pattern
   `coach-password|admin-claim|pathname === '/api/code'` — sono i tre blocchi da
   leggere (`server.js:3324`, `server.js:3171`, `server.js:5201`).
2. Per ognuno, scrivere nella riga corrispondente di `audit/MATRIX.md` cosa
   succede davvero alle otto persone. Se l'attesa e il codice non coincidono, il
   difetto entra **prima** in `FINDINGS.md`, con gravità provvisoria.
3. Aprire `test/roles-matrix.test.js` e segnare, riga per riga, quali famiglie di
   A1 hanno già una prova e quali no. La prima attesa senza prova diventa la
   prima prova da scrivere (passo 5 del §6 del piano).

Poi il passo 2 (lettura difensiva di A1 sulle sette domande fisse) e il passo 3
(la prima prova che fallisce).

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  le tre celle `?` di A1 in audit/MATRIX.md (coach-password,
                        admin-claim, code), poi la prima prova mancante di A1
Fronte e passo:         A1 · onda 1 · passo 1 di §6
Cosa ho verificato:     niente ancora: questo rilascio è l'impianto
Cosa NON ho verificato: nessuno dei quattordici fronti; le celle con uno stato
                        HTTP sono attese scritte dal codice letto, non prove
Rischio lasciato:       una cella di matrice sbagliata (gravità S2) — il codice
                        dice altro e nessuno se ne accorge finché non si prova
```

## I fronti

Una riga per fronte. `Prova` vuota (`—`) finché il fronte non è verificato; per
`difetti aperti` contiene i numeri `F-…` ancora aperti. La data e il «chi»
servono a un altro agente per sapere quanto è vecchia la verifica: una verifica
di dieci rilasci fa vale meno.

| Fronte | Onda | Stato | Prova | Rilascio | Data | Chi |
|---|---|---|---|---|---|---|
| A1 | 1 | in corso | — | — | — | — |
| A2 | 1 | in corso | audit/MATRIX.md · inventario completo, attese parziali | 5.64.104 | 09/12/2026 | — |
| A3 | 2 | da fare | — | — | — | — |
| A4 | 3 | da fare | — | — | — | — |
| A5 | 3 | da fare | — | — | — | — |
| A6 | 3 | da fare | — | — | — | — |
| A7 | 4 | da fare | — | — | — | — |
| A8 | 3 | da fare | — | — | — | — |
| A9 | 4 | da fare | — | — | — | — |
| A10 | 4 | da fare | — | — | — | — |
| A11 | 2 | da fare | — | — | — | — |
| A12 | 4 | da fare | — | — | — | — |
| A13 | 2 | da fare | — | — | — | — |
| A14 | 5 | da fare | — | — | — | — |

Fuori dalla tabella, ma da sapere: c'è **un difetto aperto** (`F-006`, fronte
A12, `S3`, `.env.example` che cita un ambiente di sviluppo che il cliente non ha)
e **un difetto chiuso senza prova** (`F-005`, fronte A9, la lista atleti che
restava ferma dopo l'invito). Nessuno dei due blocca niente; il secondo è debito
di prova, e si paga in onda 4.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |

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
