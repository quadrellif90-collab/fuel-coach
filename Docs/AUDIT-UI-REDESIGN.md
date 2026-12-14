# Fuel Coach · audit UI e direzioni di redesign

Revisione del 14 dicembre 2026. Baseline pubblicata 5.65.0, commit `609bc8a`. Le riproduzioni locali usano account e dati sintetici. Il ramo di lavoro documenta difetti e alternative di design, in attesa della scelta dell’utente.

## Riscontri dalla baseline

| Passo | Superficie | Riscontro | Intervento |
| --- | --- | --- | --- |
| 1 | Atleti, coach a 1366 px | La griglia mostra tutte le schede con lo stesso peso visivo. Per trovare le eccezioni lo staff deve leggere stato e dettagli di ciascuna. Il menu inferiore ripete azioni presenti nel dialogo Altro. | Proporre elenco con stato e azione, oppure elenco e dettaglio persistente. Raggruppare le preferenze personali in un solo ingresso visibile. |
| 2 | Oggi, atleta a 390 px | Il primo pannello ripete calorie, quota residua e avanzamento presenti nel riepilogo subito sotto. La fascia rapida e il Diario usavano un obiettivo idrico senza il contributo del piano, mentre il riquadro di dettaglio di Oggi lo includeva. | Tenere progressione e quantità energetiche nel riepilogo. Usare lo stesso obiettivo idrico con e senza piano in entrambe le viste. |
| 3 | Navigazione staff da tastiera | Il rendering sostituisce il pulsante che riceve il clic. Il titolo prendeva il focus solo quando la navigazione partiva da un dialogo. | Portare il focus al titolo della destinazione dalla barra, dal menu e dalle scorciatoie di pagina che usano lo stesso ingresso. |
| 4 | Diario, import file; Backup, staff | I campi dell’origine, del file e del contenuto di backup non avevano etichette associate. | Mostrare etichette visibili e testare i nomi accessibili dell’import. |
| 5 | Amministrazione, tema scuro a 1366 px | Stato dell’archivio e backup compaiono sia nei riepiloghi sia nell’elenco. Configurazione personale, sito e stato tecnico hanno ingressi concorrenti. | Mantenere i dettagli diagnostici in Sistema. Organizzare la UI per «Il mio account», «Spazio di lavoro» e «Stato servizi», con azioni di manutenzione contestuali e permessi lato server. |
| 6 | Template ambiente | `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` e `FC_AI_ALLOWED_HOSTS` comparivano due volte. Un copia e incolla poteva lasciare vuota la dichiarazione finale. | Un’unica dichiarazione per chiave, con spiegazione nel gruppo pertinente. |
| 7 | Collaudo offline su Windows | Nove prove di riavvio fallivano con checkout CRLF. L’estrazione delle funzioni di bootstrap cercava solo terminatori LF. | Normalizzare i terminatori nella fixture di test; il server usa lo stesso codice di prima. |

### Cosa consolidare al prossimo giro

- **Staff**. Mantenere un ingresso alla comunicazione operativa e distinguere i messaggi alla singola persona dagli invii collettivi. Portare ricerca anagrafica, filtri di gruppo e selezione atleta nello stesso percorso. Scegliere sede e ordine delle voci con il mockup.
- **Atleta**. Oggi deve rispondere a «cosa mi serve adesso». Piano conserva la settimana e le versioni approvate. Diario ospita registrazione e correzione. Collegamenti, import e preferenze personali vanno raggiunti dalla relativa attività o dal profilo.
- **Admin**. Rivedere voce per voce Panoramica, Sistema, Impostazioni, Passaggio tecnico, Utenti, Staff, Sessioni, Registro, Backup, Integrità e Manutenzione. Mantenere operazioni pericolose nella scheda pertinente. Accettare una rimozione visiva dopo un percorso sostitutivo provato per i ruoli interessati.
- **Servizi**. Distinguere configurazione, ultimo riscontro e ambiente. Supabase non necessita di migrazioni per la tranche corrente. Il dominio mittente Resend e il commit della preview privata FreeMilk restano verifiche esterne. Valori delle credenziali, account reali e modifiche ai provider restano estranei ai prototipi.

## Sei direzioni da confrontare

| # | Direzione | Ipotesi da collaudare |
| --- | --- | --- |
| 1 | Banco di lavoro | Una coda con priorità e un dettaglio affiancato accelera la gestione di molti atleti. |
| 2 | Calendario integrato | Allineare allenamento e alimentazione per giorno rende più chiaro il motivo del cambiamento. |
| 3 | Vista atleta | Una persona alla volta riduce il cambio di contesto durante il lavoro sul piano. |
| 4 | Revisioni | Stato e confronto prima/dopo rendono visibile chi deve intervenire e quale piano sarà operativo. |
| 5 | Giorno gara | Sequenza, quantità e conferma con un gesto sono più leggibili durante l’attività. |
| 6 | Impostazioni | La separazione per compito aiuta a trovare preferenze, permessi e stato dei servizi. |

[Prototipi 4–6 in HTML e CSS](prototipi/fuel-coach/index.html). L’HTML contiene
contenuti, markup e fixture dimostrative. Il CSS contiene i token di ogni
direzione e il layout responsive condiviso. I controlli dimostrativi
funzionano in pagina e non chiamano API. Per mostrare l’anteprima aprire
`index.html` da disco. Questo percorso può essere esteso prima di collegare
il design alle route dell’app.

Per il passaggio all’implementazione annotare numero scelto, varianti
approvate, proposta di navigazione per ruolo e criteri di prova. Il mockup
non aggiunge permessi. Verificare anche la coda carico → revisione approvata →
Oggi, che richiede sviluppo applicativo. Restano da provare lettori di
schermo, dispositivi reali, il percorso gare offline completo e i servizi esterni.

Riferimenti di progetto. [Direzione visiva corrente](DESIGN.md) ·
[Audit competitivo](AUDIT-COMPETITIVO.md) ·
[Sviluppo e allineamento](SVILUPPO-E-ALLINEAMENTO.md)
