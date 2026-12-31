# Prova di memoria e CI — perché è deterministica, cosa misura e limiti

Documento della prova `test/memory.test.js` (memoria dell'istanza con 200
atleti e molti giri di `/api/state`) e del suo referto `test/memory-probe.js`.
La prova usa il server vero avviato con `--jitless --expose-gc` e il gancio
`test/gc-hook.js`, che restituisce `process.memoryUsage()` prima e dopo la
raccolta dei rifiuti.

## 1. Il falso allarme riprodotto

Lo stesso test è fallito in CI solo sul job Node 20 in due giri:

| Commit | Job | Esito | Valori riportati |
| --- | --- | --- | --- |
| `69f4726` (26/12/2026) | test (20) | rosso | `RSS cresciuto oltre il 5%: 103.3 -> 113.2 MB`, 1.250 prove passate |
| `3b682dc` (31/12/2026) | test (20) | rosso | `RSS cresciuto oltre il 5%: 88.8 -> 95.2 MB` |

I job Node 22 e Node 24 sullo stesso codice erano verdi; lo stesso file poteva
passare o cadere secondo il runner e il momento della misura. La causa non era
una perdita del servizio: erano i valori del solo RSS, che include la capacità
`heapTotal` riservata da V8. Per riprodurlo e separare le componenti è stata
eseguita una diagnostica temporanea sugli stessi runner GitHub (Node 20.20.2,
22.24.0, 24.24.0) con 60 letture di riscaldamento, raccolta completa dei
rifiuti, poi blocchi di 100 letture e raccolta ogni 5:

| Node | Momento | RSS MB | heapTotal MB | heapUsed MB | external MB | arrayBuffers MB |
| --- | --- | --- | --- | --- | --- | --- |
| 20 | base dopo GC | 88,75 | 27,89 | 10,50 | 1,79 | 0,02 |
| 20 | dopo 100 letture | 94,34 | 44,14 | 10,52 | 1,79 | 0,02 |
| 22 | base dopo GC | 93,81 | 29,14 | 11,91 | 1,93 | 0,02 |
| 22 | dopo 100 letture | 93,80 | 29,39 | 11,93 | 1,93 | 0,02 |
| 22 | dopo 300 letture | 95,79 | 45,39 | 11,93 | 1,93 | 0,02 |
| 24 | base dopo GC | 99,69 | 29,07 | 12,33 | 2,42 | 0,20 |
| 24 | dopo 300 letture | 99,85 | 29,07 | 12,34 | 2,42 | 0,20 |

Nel caso Node 20 il RSS cresce di 5,59 MB (+6,30%) mentre `heapUsed` cresce di
0,02 MB e `external` e `arrayBuffers` non cambiano: `heapTotal` passa da 27,89 a
44,14 MB (+16,25 MB) e assorbe tutta la crescita. In Node 22 la stessa
espansione avviene più tardi (dopo 100 letture `heapTotal` è ancora 29,39 MB,
dopo 300 sale a 45,39 MB), in Node 24 non avviene in 300 letture. Anche con
`MALLOC_ARENA_MAX=2` Node 20 espande `heapTotal` (da 27,89 a 43,89 MB al secondo
blocco) e il RSS sale di 5,1 MB: l'allocatore glibc non è la causa principale.
La raccolta dei rifiuti si vede invece nei campioni prima/dopo: in Node 20 la
base prima del GC è `heapUsed` 21,04 MB e `heapTotal` 33,29 MB; dopo il GC è
`heapUsed` 10,50 MB e `heapTotal` 27,89 MB. Senza GC i rifiuti delle risposte
(~0,32 MB l'una) sarebbero contati come crescita.

## 2. Cosa separa la prova

`test/memory-probe.js` (logica pura, provata da `test/memory.test.js`) legge i
campi di `process.memoryUsage()`:

- `heapUsed`: oggetti JavaScript vivi dopo la raccolta completa dei rifiuti;
- `external` e `arrayBuffers`: memoria esterna a V8 (Buffer, TypedArray, oggetti
  C++ legati a JS), dopo la raccolta;
- `heapTotal`: capacità dello heap riservata da V8, non oggetti trattenuti;
- `native = max(0, rss - heapTotal - external)`: stima della memoria che non è
  né heap V8 né memoria esterna tracciata (binario, stack, librerie condivise,
  arene dell'allocatore). È una stima derivata, non una misura esatta del sistema
  operativo;
- `rss`: impronta complessiva del processo, riportata con la sua crescita e con
  quella di `heapTotal` per spiegare eventuali salti di capacità.

La prova fa tre campioni dopo GC prima delle letture e tre dopo le letture
(ogni campione fa due GC complete, un giro dell'event loop e altre due GC nel
gancio `gc-hook.js`), usa la mediana per ciascuna componente e conserva minimo,
massimo e dispersione nel referto. La mediana assorbe un singolo picco
dell'allocatore o un giro di GC più lento; la dispersione resta visibile. Le
letture sono 100, con GC ogni 5 e tappe diagnostiche a 25, 50, 75 e 100; il
corpo di ogni risposta viene letto e verificato (200 atleti).

## 3. Soglie e ragioni

| Controllo | Soglia | Perché |
| --- | --- | --- |
| `heapUsed` | crescita ≤ **5%** del valore iniziale | è la soglia originale, ora applicata agli oggetti JS vivi dopo GC invece che al solo RSS; intercetta il difetto storico di `sanitizeStateForClient` (clonazione dell'intero archivio a ogni lettura) e qualsiasi cache che trattenga oggetti |
| `external` | crescita ≤ **5%** oppure **0,5 MB** (il maggiore) | Buffer e memoria esterna sono una parte piccola (~2 MB in prova) e il 5% sarebbe sotto la risoluzione pratica; 100 risposte trattengono ~32 MB se non liberate, molto oltre 0,5 MB, quindi un leak di Buffer si vede |
| `nativo` | crescita ≤ **5%** oppure **1 MB** (il maggiore), più la compensazione se `heapTotal` si riduce | la stima nativa parte da ~48-68 MB; il limite di 1 MB evita falsi allarmi da arrotondamento e da allocatore, mentre una perdita nativa di alcuni MB (per esempio handle o buffer non chiusi) supera il 5%. Se `heapTotal` si riduce, la memoria resta nel processo e viene compensata |
| `RSS` | valore dopo GC ≤ **256 MB** | è il tetto dichiarato dell'applicazione (`MEMORY_THRESHOLD_MB` in `readiness.js`, visibile in `/opsz` e nel pannello Sistema), non una soglia di crescita; il RSS è riportato con `heapTotal`, `external`, `arrayBuffers` e la spiegazione della crescita |

La crescita del RSS da sola non è più un verdetto: nel caso riprodotto cresce
del 6,30% mentre `heapUsed` cresce dello 0,19%, `external` dello 0% e la stima
nativa diminuisce perché `heapTotal` ha assorbito la capacità; il referto dice
«crescita RSS spiegata dalla capacità heapTotal (V8)». Le soglie non sono state
alzate per far passare il caso: `heapUsed` resta al 5% come prima, `external` e
nativa usano lo stesso 5% con un minimo dichiarato per la risoluzione della
misura, e il tetto RSS resta quello dell'applicazione.

## 4. Esiti e diagnostica

Il verdetto è in `formatVerdict`, una riga sola che finisce nel messaggio
dell'asserzione e quindi nel log della CI: riporta `heapUsed`, `external`,
nativo, RSS, `heapTotal`, `arrayBuffers`, numero di campioni, dispersione
massima, esito e spiegazione; in caso di guasto elenca i controlli falliti. La
prova pura in `test/memory.test.js` include:

- il caso reale 88,75→94,34 MB (Node 20) e il caso 103,3→113,2 MB (commit
  `69f4726`): la nuova regola passa, la vecchia regola sul solo RSS avrebbe
  fallito (`growth.rss > 5%`);
- una perdita di `heapUsed`, una di memoria esterna e una nativa, più il
  superamento della soglia RSS da 256 MB: tutte devono fallire con il controllo
  giusto;
- una serie rumorosa con un picco isolato di 40 MB: la mediana resta stabile e
  il verdetto passa; la stessa serie con `heapUsed` cresciuto in modo costante
  fallisce;
- la prova vera con il server: 200 atleti, 60 letture di riscaldamento, 100
  letture, GC periodica, tre campioni prima e tre dopo, campione GC prima/dopo
  e tappe diagnostiche, più i controlli su `/opsz` e sul pannello Sistema.

## 5. Limiti della misura

- `native` è una **stima derivata** da `process.memoryUsage()`: include
  librerie condivise, stack, binario, arene e cache dell'allocatore. Non è un
  contatore del sistema operativo e non distingue una cache legittima da una
  perdita nativa.
- Il RSS può non scendere dopo una riduzione di `heapTotal` o di `heapUsed`:
  l'allocatore può trattenere pagine; per questo il tetto sul solo RSS non è
  usato come regola di crescita.
- `--jitless` elimina il codice compilato al volo dalla misura, ma cambia anche
  il comportamento di V8 rispetto alla produzione; la prova dice se il servizio
  trattiene memoria nelle condizioni di prova, non sostituisce un profilo su
  Render.
- La prova guarda 100 letture dopo il riscaldamento: una crescita molto lenta
  (sotto il 5% in 100 letture) può sfuggire; la soglia del 5% e il numero di
  letture sono quelli originali, documentati qui. `heapTotal` può espandersi
  senza violare la prova, perché è capacità e non memoria trattenuta; se cresce
  oltre il tetto RSS di 256 MB, il controllo `rssThreshold` lo segnala.
- I risultati variano fra versioni di Node e runner (osservato su Node 20, 22 e
  24); la mediana e la separazione delle componenti riducono la variabilità,
  non la eliminano. Il gancio `gc-hook.js` richiede `--expose-gc` e il server
  deve partire in un processo separato con IPC.
- La prova non cambia il servizio, l'archivio, `/opsz` né il Dockerfile; non
  esegue deploy e non tocca Render.

## 6. CI e verifica

Il workflow CI (`ci.yml`) esegue `test/memory.test.js` nella matrice Node
20/22/24 con `node --test test/*.test.js`; non sono stati aggiunti workflow o
trigger automatici. La verifica di questo giro è la CI verde sullo **SHA esatto
della PR** (tutti i job: test Node 20/22/24, copertura, browser, roadmap,
segreti), non su un commit successivo. Sullo stesso SHA non sono state
modificate configurazioni di deploy; il merge su `main` e l'eventuale
pubblicazione Render restano al proprietario.
