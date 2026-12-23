# Mockup approvati di Fuel Coach

Questi sei PNG originali sono il riferimento visivo del redesign. Ogni immagine
mostra il desktop a sinistra e il telefono a destra. Aprirla a dimensione intera
prima di implementare la vista corrispondente.

| Interfaccia | Schermate da confrontare | Elementi da riprodurre |
| --- | --- | --- |
| [Banco di lavoro](banco-di-lavoro.png) | Staff → Atleti. Atleta → Oggi | Desktop con navigazione corta in testata, tre contatori orizzontali, tabella e dettaglio persistente affiancati. Telefono con prossima sessione, prossimo pasto, azioni rapide e progresso della giornata. |
| [Calendario integrato](calendario-integrato.png) | Staff → Calendario. Atleta → Calendario o Oggi | Periodo e azioni sulla stessa riga, sette colonne con due corsie allineate e dettaglio orizzontale sotto la griglia. Su telefono riprendere la cronologia della giornata con orari, pasti e sessione. |
| [Vista atleta](vista-atleta.png) | Staff → Atleti → dettaglio. Atleta → Piano | Rail di navigazione, elenco compatto persistente e dettaglio centrale in tema scuro. Il cambio di sottoscheda conserva l’elenco, la persona selezionata e il contesto. Su telefono vengono prima il prossimo allenamento e le azioni rapide. |
| [Revisioni](revisioni.png) | Staff → Inbox / Revisioni. Atleta → Oggi con piano approvato | Sidebar compatta, coda filtrabile con conteggi a sinistra e confronto affiancato a destra. Riprodurre il tracciato degli stati, le colonne per pasto e il totale. Su telefono mettere in evidenza lo stato approvato e la lista dei pasti aggiornati. |
| [Giorno gara](giorno-gara.png) | Atleta → Gara con un piano approvato | Dopo il riepilogo, dare precedenza alla prossima azione. Timeline di pre-partenza, gara e recupero; materiale e copia offline a destra su desktop. Su telefono ordinare prossima azione, fasi e copia offline come nel riferimento. |
| [Impostazioni](impostazioni.png) | Amministrazione → Impostazioni. Atleta → Profilo | Tre ingressi evidenti in un’unica testata, aspetto, accesso e servizi con righe compatte. Su telefono raggruppare aspetto, notifiche e sicurezza; ogni controllo mantiene le autorizzazioni del ruolo. |

## Tavolozza sola (5.141.0)

Le sei schermate sono rifatte con la tavolozza sola, in [`tavolozza-sola/`](tavolozza-sola/):
fondo panna `#FDFBF7`, pannello blu notte `#0D1826`, accento del tema atleta
`#4C6427` e oro del banco di lavoro `#855200`. Non c’è più la scelta
chiaro/scuro né un tema per scheda; i tre colori di base si cambiano ancora dal
pannello «Colori del sito» e il contrasto di testo, etichette e avvisi resta
sopra 4,5:1. I sei PNG originali sotto restano il riferimento storico di
composizione.

| Interfaccia | Schermata rifatta |
| --- | --- |
| Banco di lavoro | [banco-di-lavoro.svg](tavolozza-sola/banco-di-lavoro.svg) |
| Calendario integrato | [calendario-integrato.svg](tavolozza-sola/calendario-integrato.svg) |
| Vista atleta | [vista-atleta.svg](tavolozza-sola/vista-atleta.svg) |
| Revisioni | [revisioni.svg](tavolozza-sola/revisioni.svg) |
| Giorno gara | [giorno-gara.svg](tavolozza-sola/giorno-gara.svg) |
| Impostazioni | [impostazioni.svg](tavolozza-sola/impostazioni.svg) |

## Consegna e verifica

[Catture dell’app e scostamenti nella 5.69.1](verifica-5.69.1.md) ·
[Verifica storica 5.69.0](verifica-5.69.0.md) ·
[Contratto dei sei temi e prova di copertura](../PIANO-COMPLETAMENTO.md#contratto-dei-sei-temi)

1. Rilevare dal PNG gerarchia, griglia, allineamenti, densità, dimensioni dei controlli, tipografia e colori. Riprodurre anche la navigazione e la posizione delle azioni. Ogni tema incorpora la luminosità del riferimento, incluso il fondo scuro di Performance. Nel mockup Impostazioni applicare la richiesta successiva di un solo selettore dei temi.
2. Costruire la schermata nell’app e collegare ogni comando a dati e operazioni reali con i permessi esistenti. Nomi, date, misure e valori disegnati nei PNG sono esempi. Usare fixture sintetiche equivalenti nel collaudo, così il confronto dipende dal layout e dalla funzione.
3. Aprire ogni vista in un browser reale almeno a larghezze di 1440, 390 e 320 px. Catturare desktop e telefono al medesimo stato del mockup. Confrontare le catture fianco a fianco. Provare anche scorrimento, tastiera, focus, stati vuoti e le azioni principali del ruolo.
4. Collegare nella PR le catture dell’app, indicare per ciascuna vista le differenze ancora visibili e aggiornare l’[Agent Handoff](../AGENT-HANDOFF.md). La sola presenza del tema nel selettore verifica la selezione, mentre le catture e i percorsi interattivi verificano il risultato visivo e funzionale.
