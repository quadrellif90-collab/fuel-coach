# FOOD-01 — Barcode primario nel diario moderno (Binario B)

Stato: **disegno + analisi codice esistente** (2026-12-15). Implementazione
**non** inclusa in questa tranche: vedi §5 per il motivo e il residuo esatto.
Non dichiarare FOOD-01 fatto finché il percorso moderno non è provato in QA
mobile (prova di accettazione del piano §9).

## 1. Cosa esiste già (verificato nel codice, base `492f093`)

| Pezzo | Dove | Comportamento attuale |
|---|---|---|
| Endpoint lookup | `server.js` `GET /api/barcode?code=` | Richiede sessione (401 senza); codice < 3 caratteri → 400; non trovato → 404; errore provider → 502. Nessun controllo ruolo oltre la sessione. |
| Provider | `integrations.js` `searchOpenFoodFactsByBarcode` | Open Food Facts v2; restituisce id, nome (IT preferito), categoria, kcal/P/C/G/fibre/zuccheri/sodio per 100 g (null se mancanti), `sourceUrl`, `barcode`. **Nessun allergene** nel risultato. Errori di rete ingoiati → `null` (indistinguibile da "non trovato"). |
| UI barcode | `app.js` legacy: `foodLogCard` + azione `scanBarcode` | Campo manuale + pulsante "Barcode": campo vuoto → scansione fotocamera con `BarcodeDetector` (ean_13/ean_8/upc_a/upc_e/code_128) e `getUserMedia` environment, fallback toast "digita il codice"; campo pieno → lookup, aggiunge a `S.foods` con `source.verified:false` se assente, precompila ricerca. Non aggiunge direttamente al diario: l'atleta deve poi cercare/registrare. |
| Diario moderno | `extras.js` `tabDiario` (+ `extras-product.js` recenti/preferiti) | Sei pasti canonici, ricerca libreria+online, porzioni a occhio, modifica grammi, elimina voce. **Nessun barcode**: né scansione né inserimento manuale. |
| Offline | `offline.js` (`FCOffline.send`) | Code per registrazioni diario (usato da recenti/ripeti in `extras-product.js`); il lookup barcode legacy è solo online e senza coda. |

Conclusione: il barcode esiste ma è **legacy e secondario** (FOOD-08 lo segnala:
"barcode non legacy"). Il diario che l'atleta usa davvero non lo espone.

## 2. Gap rispetto alla prova di accettazione FOOD-01

"Atleta aggiunge prodotto barcode in QA mobile; fallback manuale" — oggi:
1. Nel diario moderno non c'è ingresso barcode (primario assente).
2. Dopo il lookup legacy servono altri passi (ricerca per nome, scelta, grammi,
   pasto) — attrito contrario all'obiettivo diario <30s (FOOD-02).
3. "Non trovato" e "provider irraggiungibile" sono confusi (502 vs 404 lato
   server, ma `integrations.js` converte gli errori in `null` → 404 anche per
   rete giù; la UI legacy mostra solo un toast).
4. Prodotto non verificato: marcato `verified:false` in libreria, ma nessuna
   etichetta visibile nel flusso di aggiunta; allergeni assenti dal payload →
   rischio di falsa sicurezza (collegamento DAY-01 §6).
5. Macro mancanti (null) non gestiti in UI: possibile voce con valori vuoti.
6. Nessun annulla/undo specifico post-aggiunta (esiste elimina voce), nessun
   dedup se lo stesso codice viene aggiunto due volte di fila.
7. Accessibilità: input senza label associata nel legacy; modale scansione
   senza gestione focus/Escape dedicata oltre la chiusura click.

## 3. Disegno proposto (implementazione successiva, piccola e isolata)

Principio: riusare endpoint e scansione esistenti, portare il flusso nel
diario moderno (`extras.js` `tabDiario`), **non toccare `server.js`** salvo il
punto 3.4 se approvato.

### 3.1 Ingresso primario
Nella card "Aggiungi un alimento" del diario moderno, accanto a ricerca:
pulsante **"Scansiona barcode"** (primario su mobile) + campo manuale
"Codice a barre" con label, `inputmode="numeric"`, pulsante "Cerca codice".
Pasto e grammi restano quelli già presenti nella card (nessun secondo form).

### 3.2 Flussi
- **Scansione**: riuso logica legacy `BarcodeDetector`+`getUserMedia`,
  estratta in helper condiviso (niente doppia implementazione legacy/moderna);
  modale con video, pulsante Chiudi, Escape, focus iniziale su Chiudi e
  ritorno focus al pulsante di apertura; stream sempre fermato a
  chiusura/errore/successo; timeout scansione con messaggio e passaggio a
  manuale. Se API assente/permesso negato: messaggio chiaro, focus al campo
  manuale (fallback sempre disponibile, anche da tastiera).
- **Manuale**: validazione client (solo cifre, 8–14; accetta anche codici
  interni più corti se già in libreria), invio con Enter, stato caricamento
  disabilitato anti-doppio-invio.
- **Trovato**: scheda prodotto inline (non toast): nome, kcal/P/C/G per 100 g
  e per grammi scelti, fonte "Open Food Facts", badge **"Non verificato"**,
  avviso "Allergeni non dichiarati dalla fonte: controlla l'etichetta"
  (finché il payload non porta allergeni). Azioni: "Aggiungi al diario"
  (pasto+grammi correnti), "Modifica grammi", "Annulla". Aggiunta via stesso
  percorso delle altre voci diario (offline queue + dedup), poi conferma con
  **"Annulla"** (undo) per alcuni secondi e voce visibile in "Pasti di oggi".
  Il prodotto entra in libreria solo come non verificato, come oggi.
- **Già in libreria**: se codice noto (verificato o no), mostra quello con il
  suo stato; niente duplicati in `S.foods`.
- **Non trovato (404)**: stato inline con codice mostrato, azioni "Riprova",
  "Cerca per nome" (sposta il focus sulla ricerca), "Inserisci a mano"
  (piatto/alimento manuale esistente). Mai vicolo cieco.
- **Errore rete/provider (502/offline)**: messaggio distinto da non-trovato,
  "Riprova"; offline: lookup non accodato (serve la fonte), ma l'aggiunta di
  un prodotto già noto resta possibile offline come le altre voci.
- **Macro mancanti**: se kcal o macro essenziali sono null, aggiunta bloccata
  con spiegazione e percorso manuale; mai zeri inventati.

### 3.3 Ruoli e permessi
Diario moderno atleta: flusso completo sul proprio diario. Staff in sola
lettura sul diario atleta (`extras.js` vista staff): nessun pulsante barcode
(il diario lo compila l'atleta). Endpoint: sessione già richiesta; valutare
in SEC se limitare a ruoli che possono usare il diario — decisione Binario A,
qui solo segnalata, nessuna modifica permessi dal Binario B (§4.1 piano).

### 3.4 Modifica server minima (solo se approvata)
`integrations.js`: distinguere errore provider da non-trovato (propagare
l'errore invece di `null`) così `/api/barcode` restituisce davvero 502 vs 404;
opzionalmente includere `allergens_tags` OFF nel payload, marcati come
dichiarazione fonte non verificata. Nessun cambio di schema/stato.

### 3.5 UI/accessibilità da provare
320/390/1440 px senza scroll orizzontale; tastiera completa (apertura,
manuale, aggiunta, annulla); focus visibile e ritorno focus post-modale;
stati vuoto/caricamento/errore/non-trovato; testi errore associati al campo
(`aria-describedby`), badge non-verificato non solo colore.

## 4. Test di contratto proposti (da scrivere con l'implementazione)

Server/integrazione (offline, provider mockato):
1. `GET /api/barcode` senza sessione → 401; codice corto → 400.
2. Codice noto mock OFF → 200 con campi attesi, macro null preservati.
3. Codice sconosciuto → 404; provider in errore → 502 (dopo §3.4).
UI (offline, fixture):
4. Diario moderno atleta: pulsante scansione e campo manuale presenti;
   vista staff sola lettura: assenti.
5. Manuale trovato → scheda con badge non verificato + avviso allergeni →
   aggiungi con pasto/grammi → voce in diario → annulla rimuove la voce.
6. Non trovato → stato inline con riprova/cerca-per-nome/manuale.
7. Scansione non supportata/permesso negato → fallback manuale con focus.
8. Macro mancanti → aggiunta bloccata, nessun valore inventato.
9. Doppio invio rapido → una sola voce (dedup/idempotenza esistente).
10. 320/390/1440 + tastiera/focus secondo §3.5.

## 5. Perché non implementato in questa tranche

L'implementazione tocca `extras.js` (diario moderno, file condiviso con altri
flussi) e richiede prove UI offline per ruolo/larghezza e test mirati eseguiti
sulla copia isolata. In questa sessione: (a) l'approvazione GitHub per creare
il branch è scaduta prima di qualsiasi pubblicazione; (b) la copia isolata ha
attivato un controllo di rischio esecuzione, quindi codice/test della copia
non sono stati eseguiti in attesa di conferma esplicita di Filippo.
Implementare UI senza poterla provare violerebbe la definizione di "fatto"
del piano (§0) e `AGENTS.md` punto 4. Residuo esatto: §3 + §4, stimabile come
tranche piccola appena branch e prove locali sono sbloccati. FOOD-01 resta
**non fatto**: disegno pronto, codice da scrivere e provare.
