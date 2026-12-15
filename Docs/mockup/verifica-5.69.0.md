# Verifica visiva di Fuel Coach 5.69.0

Le catture provengono dall’app eseguita in Chrome con un archivio locale e dati
sintetici. I riferimenti sono i [sei mockup approvati](README.md). Le catture
mostrano il desktop a 1440 px e il telefono a 390 px. A 320 px la verifica
controlla che la pagina mobile e la barra inferiore entrino nello schermo.

| Interfaccia | Schermate dell’app | Scostamenti dal mockup |
| --- | --- | --- |
| Banco di lavoro | [Desktop](verifica-5.69.0/desk-desktop.png) · [Telefono](verifica-5.69.0/desk-mobile.png) | La tabella usa le azioni disponibili per ciascun atleta. Il confronto kcal usa gli schemi reali. Mancano ancora il confronto prima e dopo della seduta e la sua motivazione nel dettaglio laterale. |
| Calendario integrato | [Desktop](verifica-5.69.0/calendar-desktop.png) · [Telefono](verifica-5.69.0/calendar-mobile.png) | La griglia mostra le due corsie e il dettaglio del giorno. Manca una corsia visuale con le variazioni di minuti e kcal come nel PNG. La seduta mostra l’ora salvata e i pasti mostrano il nome e le kcal. |
| Vista atleta | [Desktop](verifica-5.69.0/athlete-desktop.png) · [Telefono](verifica-5.69.0/athlete-mobile.png) | Anello, cambio del carico e lista persistente sono operativi. I carichi usano le sei categorie dell’app in un selettore. Mancano la registrazione per singolo pasto dalla vista staff e il riquadro di nutrizione durante la seduta nel piano mobile. |
| Revisioni | [Desktop](verifica-5.69.0/review-desktop.png) · [Telefono](verifica-5.69.0/review-mobile.png) | Il comando segue il passaggio corrente del flusso. Il telefono mostra la nota approvata e i pasti. Restano da riprodurre le icone e l’impaginazione dettagliata delle quantità nella lista mobile. |
| Giorno gara | [Desktop](verifica-5.69.0/race-desktop.png) · [Telefono](verifica-5.69.0/race-mobile.png) | La prossima azione usa l’orario del piano e consente di segnare l’assunzione. Il conto alla rovescia, gli indicatori di fase e l'interruttore offline del mockup richiedono ancora un lavoro dedicato. |
| Impostazioni | [Desktop](verifica-5.69.0/settings-desktop.png) · [Telefono](verifica-5.69.0/settings-mobile.png) | Il controllo Aspetto è a pulsanti. Nel candidato più recente il selettore dei sei layout si chiama Tema e la testata amministratore include Anteprima per ruolo. I servizi mostrano lo stato dell’ambiente di prova. Dimensione testo e interruttori delle notifiche nel primo riquadro mobile restano da riprodurre. |

Per ripetere il confronto, aprire **Amministrazione → Anteprima per ruolo**,
selezionare il tema e scegliere il ruolo e il formato della schermata. Con
l’aspetto predefinito, Vista atleta adotta il fondo scuro dei mockup.
