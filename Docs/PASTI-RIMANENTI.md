# Proposta per i pasti rimanenti · DAY-01

L’atleta vede il piano valido per oggi e, quando ci sono dati sufficienti,
una proposta per il resto della giornata. Il caso iniziale è un atleta
endurance seguito da uno staff, con un piano già valido per la data.

## Input e pasti modificabili

- Usare la data dell’atleta secondo il fuso del prodotto e lo schema
  effettivo per quella data, compresa l’eventuale revisione approvata. Il
  carico ancora in revisione è contesto per lo staff.
- I sei pasti seguono l’ordine di `diary.js`. L’atleta conferma l’ultimo
  pasto concluso e indica quali pasti ha saltato. Una voce di diario in
  un pasto lo rende indisponibile per modifiche, anche se il pasto non è
  stato marcato come concluso. Un pasto vuoto da solo è un dato mancante.
- La proposta può variare porzioni già previste per il resto del giorno.
  La prima versione usa gli stessi alimenti e ricette, con limiti di
  variazione impostati e approvati dal professionista. Un alimento con
  allergene dichiarato o informazioni insufficienti per una restrizione
  dell’atleta va escluso dalla proposta. Se restano dati insufficienti
  per un suggerimento coerente, chiedere una revisione dello staff.
- Dieta fissata, piano gara e cambi fuori dai limiti richiedono revisione
  professionale. Il piano della giornata resta leggibile durante la
  revisione. Nessun recupero automatico spostato al giorno successivo.

## Permessi e stato

| Attore | Azioni |
|---|---|
| Atleta proprietario | Chiedere, vedere e ritirare la proposta. Dopo la decisione dello staff può leggere il piano operativo e segnare se intende seguirlo. |
| Coach assegnato | Leggere la proposta, segnalare un cambio di carico e decidere sul carico o sul piano gara nei limiti D-01. |
| Nutrizionista assegnato | Rivedere, modificare e approvare le porzioni secondo i permessi nutrizionali correnti. |
| Nutricoach e amministratore | Usare i permessi effettivi della configurazione e dell’assegnazione. Le stesse azioni ereditano i controlli lato server. |
| Altro atleta o staff fuori ambito | Accesso escluso. |

La proposta attraversa `pending`, `approved`, `rejected`, `withdrawn` o
`stale`. Usare una versione confrontabile lato server e collegare ogni
proposta alla versione del piano, del diario e del carico che l’ha
originata. Se uno dei riferimenti cambia nel frattempo, conservare il
piano valido e richiedere un nuovo calcolo. Approvazione e ripristino
creano una versione tracciabile e devono poter essere ripetuti senza
duplicare effetti o notifiche. Le quantità cliniche e i limiti
nutrizionali richiedono convalida professionale prima del pilota.

## Criteri di accettazione

| Scenario | Risultato atteso |
|---|---|
| Pasto concluso più abbondante o più piccolo del previsto | La differenza entra nella proposta. I pasti conclusi e le voci di diario restano identici. Le variazioni future rispettano i limiti del professionista. |
| Pasto dichiarato saltato | Rimane saltato. Il riepilogo indica lo scostamento residuo e lo staff decide se intervenire. |
| Pasto senza righe e senza conferma | Il sistema chiede se è stato consumato, saltato o ancora da fare prima di usarlo nel ricalcolo. |
| Cambio carico in attesa di approvazione | Lo staff vede il contesto. La schermata dell’atleta conserva il piano valido. |
| Cambio carico approvato mentre la proposta è aperta | La vecchia proposta diventa obsoleta. Serve un nuovo calcolo. |
| Dati del piano, delle porzioni o degli allergeni insufficienti | La schermata spiega il motivo e consente di chiedere una revisione. Il piano operativo resta leggibile. |
| Tutti i pasti già completati o nessuna differenza da gestire | Il sistema lo indica e termina senza aprire una richiesta. |
| Due richieste o approvazioni concorrenti | Una sola modifica alla versione in uso. L’altra richiesta riceve lo stato corrente e il comando per ricaricare. |
| Dieta fissa, gara o sincronizzazione offline in ritardo | Revisione o ricalcolo esplicito, con stato chiaro e piano operativo distinguibile su Oggi, Piano e Diario. |

## Quello che devono costruire le tranche successive

1. **DAY-02** riusa `diary.js` per identificare i pasti e calcolare i
   totali e `nutrition.js` per il piano datato e la verifica degli
   allergeni. Collaudare e far validare i limiti prima di proporre
   quantità. `adaptation.js` stima il fabbisogno su più settimane e
   serve un flusso distinto.
2. **DAY-03** applica i controlli di proprietario, ruolo e versione
   lato server. Conserva piano operativo, bozza e decisione con le
   relative motivazioni, usando le convenzioni delle revisioni datate.
3. **DAY-04 e DAY-05** usano lo stesso stato su Oggi, Diario, Piano e
   Inbox. Coprire i sei temi e le anteprime di ruolo a 320, 390 e
   1440 px, tastiera, focus, stato vuoto ed errore.
4. **DAY-06** usa preferenze, orari di silenzio e deduplicazione.
   Verificare la consegna su recapiti QA autorizzati.
