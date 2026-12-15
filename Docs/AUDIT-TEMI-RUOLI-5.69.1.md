# Fuel Coach 5.69.1 · collaudo temi e ruoli

Collaudo del 15 dicembre 2026 sul commit `a61efa3`. La sonda pubblica
riportava la 5.69.1 pronta. Le prove con account e scritture usano un archivio
QA separato con soli dati sintetici e job periodici disattivati. Chrome e
WebKit hanno eseguito l’app effettiva. Per il concorrente sono state
consultate le funzioni dichiarate dal produttore sulle pagine pubbliche.

## Come funzionano i temi

Scrivania, Agenda, Performance, Confronto, Endurance e Console sono sei
presentazioni dello stesso prodotto. Il tema sceglie palette, ordine di voci,
layout di parti dell’app e schermata iniziale quando si usa **Applica e apri**.
Ad esempio, un atleta che sceglie Endurance entra in Gara, e può raggiungere
Piano, Diario, Allenamenti, Salute e il resto della sua navigazione. Per
uno staff, Performance apre una scheda atleta e Console apre le impostazioni
coerenti con l’account. I permessi dipendono dal ruolo e dalla configurazione
della separazione dei compiti. La barra inferiore dello staff a 390 px mantiene
le priorità del ruolo, anche quando il tema cambia l’ordine sul desktop.

## Prove

| Ruolo | Verifiche di navigazione | Percorsi coperti |
| --- | ---: | --- |
| Amministratore | 233 | Ingressi dei temi, viste staff, scheda atleta e 11 schede amministrative |
| Coach | 210 | Ingressi, viste staff e 11 sottoschede atleta su telefono |
| Nutrizionista | 210 | Ingressi, viste staff e 11 sottoschede atleta su telefono |
| Nutricoach | 210 | Ingressi, viste staff e 11 sottoschede atleta su telefono |
| Atleta | 120 | Ingressi e tutte le nove schede della navigazione atleta |
| **Totale** | **983** | 60 ingressi, 648 destinazioni principali, 264 sottoschede atleta e 11 schede amministrative |

Tutte le destinazioni attese si sono aperte a 1440 e 390 px impiegando anche i
menu secondari, senza scorrimento orizzontale osservato nella matrice. È
una prova di raggiungibilità e visualizzazione, distinta dalle prove di
scrittura. La suite del repository include 320 px, zoom, accessibilità,
consenso, inviti, 2FA, cambio del carico, approvazione nutrizionale,
registrazione, recupero dal 503, logout e gara offline.

La suite locale ha dato **51/52**. Il caso WebKit «coach e atleta: gara
approvata, zoom e checklist nel file offline» è caduto prima della parte
gara, all’apertura di **Decisione settimanale**. Tre ripetizioni isolate
hanno dato due passaggi e un nuovo errore nello stesso punto. La CI
pubblicata dello stesso commit aveva dato 52/52. È una riproduzione
intermittente, con la causa ancora da isolare.
[CI del commit](https://github.com/quadrellif90-collab/fuel-coach/actions/runs/49559660997)

## Problemi riprodotti

| Priorità | Evidenza | Criterio di chiusura |
| --- | --- | --- |
| Alta | Su WebKit il clic su **Decisione settimanale** può lasciare la scheda atleta aperta senza mostrare il dialogo. Il test scade in attesa di `#reviewNote`. | Aprire il dialogo con mouse e tastiera mentre arriva un aggiornamento in background. Verificare che focus e testo inserito sopravvivano al ridisegno. Ripetere il percorso più volte su WebKit. |
| Alta | In **Performance** a 1440 px il comando **Temi** scompare dalla barra laterale compatta. L’uscita passa da **Menu → Temi**. | Offrire un ingresso stabile ai temi, raggiungibile con una sola azione anche quando la barra mostra soltanto icone. Provare tutte le transizioni in andata e ritorno. |
| Da definire | La copia della gara assegna l’approvazione al coach. In QA, con un account Nutrizionista e separazione dei compiti predefinita, **Approva il piano** era visibile e l’approvazione della bozza di prova ha restituito HTTP 200. | Definire chi approva un piano gara e applicare la stessa regola a testo, UI e server. Verificare anche console, nutricoach e atleta. |
| Media | I ruoli staff trovano un ordine delle voci dettato dal tema sul desktop e dal ruolo sul telefono. Due layout possono quindi richiedere percorsi diversi verso la stessa pagina. | Mantenere un riferimento visivo comune e dare un nome coerente alle destinazioni. Misurare i passaggi verso Piano, Diario, Inbox e Impostazioni nelle due larghezze. |

## Divari rispetto a The Athlete’s FoodCoach

| Priorità | Funzione pubblicamente dichiarata | Fuel Coach e prossimo incremento |
| --- | --- | --- |
| P0 | Il concorrente dichiara di ricalcolare i pasti rimanenti dopo ciò che l’atleta mangia, salta o registra e dopo variazioni dell’allenamento. [Come funziona](https://www.theathletesfoodcoach.com/how-does-it-work) · [FAQ](https://www.theathletesfoodcoach.com/frequently-asked-questions) | Il flusso di cambio carico e revisione è già esercitato dalla suite. Nel Diario di Agenda, un pasto sintetico ha portato il progresso da 0 a 177 kcal, mantenendo il totale pianificato a 3.705 kcal e le voci dei pasti visibili uguali. Priorità a una proposta per i pasti ancora da consumare, con motivazione, confronto prima/dopo, conferma e conservazione dei pasti già registrati. Provare una variazione della seduta e un pasto differente nello stesso giorno. |
| P1 | Il concorrente dichiara TrainingPeaks, Wahoo, Strava, Garmin e JOIN come sincronizzazioni. [Integrazioni dichiarate](https://www.theathletesfoodcoach.com/pricing) | Il codice corrente espone Strava, Intervals.icu, Garmin Personal e import FIT/TCX/CSV. Garmin Personal è un percorso distinto dalla vecchia rotta Garmin che restituisce 501. TrainingPeaks e Wahoo richiedono un canale diretto e JOIN non risulta nel catalogo controllato. Prima consolidare origine, ultimo aggiornamento, duplicati e riconnessione per i connettori già implementati. Verificare gli accessi dei fornitori per gli altri. |
| P1 | Il concorrente pubblicizza un catalogo di oltre 3 milioni di prodotti e 1.500 piatti professionali. [Catalogo dichiarato](https://www.theathletesfoodcoach.com/) | Nel seed QA ci sono 221 alimenti e 26 ricette. L’app dispone anche di ricerca esterna, codice a barre, piatti personali, preferiti, ripetizione del pasto e coda offline. Il divario verificabile riguarda il catalogo curato iniziale e il percorso dal piano alla registrazione. Provare un pasto partendo da Piano e da Diario, misurare passaggi e correggere unità o sostituzioni senza perdere l’origine del dato. |
| P2 | Nel piano Team il concorrente dichiara pianificazione collettiva, modalità chef e buffet. [Coach e Team](https://www.theathletesfoodcoach.com/coaches) | Fuel Coach ha gruppi, calendario e gestione individuale dei piani. Il prossimo incremento Team sarebbe una proposta su un gruppo con eccezioni individuali e conferma delle modifiche, seguita, se utile, da una vista operativa a dati minimi per la cucina. |
| P2 | Il concorrente dichiara percorsi di focus, progressione e medaglie, oltre all’assistenza nutrizionale in app. [Scheda Google Play](https://play.google.com/store/apps/details?id=com.blanco.foodcoach) · [FoodCoach AI](https://www.theathletesfoodcoach.com/foodcoach-ai/) | Fuel Coach ha traguardi, check-in e proposte AI con approvazione. La differenza da provare è il percorso guidato fra obiettivo, attività quotidiana e risultato visibile, oltre al carico di configurazione. Il collaudo locale non misura la qualità delle risposte dei servizi AI. |

La checklist di gara e la copia interattiva offline sono funzionalità
convalidate quando il flusso di prova completa il passaggio staff. Il
conto alla rovescia manca ancora rispetto al mockup Fuel Coach, da tenere
distinto dal confronto con il concorrente.
[Scostamenti dei sei mockup](mockup/verifica-5.69.1.md)

## Limiti

La matrice prova l’apertura delle sezioni e delle sottoschede, con esempi
distinti di operazioni reali nella suite. Restano da provare su account QA
online le integrazioni con credenziali e dispositivi fisici. Le funzioni del
concorrente derivano dalla sua documentazione pubblica; il cockpit in
abbonamento e le app installate non sono stati usati.
