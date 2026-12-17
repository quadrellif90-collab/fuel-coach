# Verifica della Tranche U — parità con i sei mockup (ramo `agent/uix-port`)

Collaudo eseguito il 16 dicembre 2026 sulla preview del ramo `agent/uix-port`
(FreeMilk), istanza vergine con i dati dimostrativi (20 atleti, 221 alimenti,
7 schemi), accesso amministratore con credenziali di prova create per l'occasione.
Larghezze del browser di collaudo: **telefono 430 px** e **desktop 1280 px** —
non i 390/1440 della regola del README, che questo browser non offre; il
collaudo a 320 px e 1440 px esatto resta da fare in un browser che li consenta.
Le catture sono nella cartella di artefatti della chat che ha prodotto il ramo
(`screenshots/…`, elencate qui sotto con il loro nome); non sono copiate nel
repository per non appesantirlo.

## Cosa è stato verificato, per tema

### UIX-01 — Scrivania
- Desktop: pannello «Da gestire oggi» con contatori (Prioritari / In linea /
  In attesa), tabella atleti con colonna «Azione» e **riepilogo atleta
  laterale** con «Piano di oggi» e i tre box macro. Il riquadro «Sessione di
  oggi» e «Motivazione» non compare: in un archivio vergine non ci sono né
  sedute in calendario per il giorno, né revisioni in sospeso, né motivi
  registrati — la regola è «solo se registrati, mai inventati». Da riverificare
  con una revisione reale in sospeso.
- Telefono: elenco atleti con schede compatte. Cattura:
  `scrivania-telefono-430px…jpg`, `scrivania-desktop-1280px…-2.jpg`.
- **Residuo:** la prova con una revisione in sospeso (prima/dopo e motivazione).

### UIX-02 — Agenda
- Desktop e telefono: griglia della settimana con l'atleta scelto; sotto ogni
  giorno con uno schema compaiono i kcal e **le tre barre dei macronutrienti**
  proporzionate al fabbisogno. Senza atleta scelto la griglia resta con «—»
  (comportamento voluto). Catture: `agenda-…-barre-macr*.jpg` (desktop e telefono).
- **Chiuso dopo il collaudo:** la **durata della seduta** nel chip del
  calendario e il **carico settimanale** nella riga Allenamenti
  («Allenamenti · 6 h 30′»), presi dai minuti degli eventi. La correzione è
  passata anche da un difetto trovato durante il lavoro: le occorrenze di
  `occurrencesIn` non trasportavano `minutes` né `load`, quindi né la durata
  né il «Sessione di oggi» di Scrivania potevano mai mostrarli.
- **Residuo:** il chip «↑ +15′» del mockup (confronto con il piano
  precedente) non ha una fonte dati — la revisione confronta schemi, non
  durate delle sedute: finché non c'è, non si inventa.

### UIX-03 — Performance
- Desktop e telefono: tema scuro applicato a elenco e scheda atleta, con
  «Piano di oggi», cambio carico, macro e pasti. Il riquadro «Nutrizione in
  allenamento» non compare: nessuna prova di tolleranza registrata nei dati
  dimostrativi (la sezione è condizionata alla prova, mai inventata).
  Catture: `performance-…tema-scuro…jpg` (desktop e telefono).
- **Residuo:** la prova del riquadro con una prova di tolleranza reale
  (`fuelTrials` con `carbsPerHour` e una seduta con durata).

### UIX-04 — Confronto
- Telefono e desktop: vista revisioni con filtri e stati vuoti coerenti; la
  tabella per pasto con **icona davanti al nome** richiede una revisione reale
  da mostrare: in archivio vergine la tabella non ha righe. Catture:
  `confronto-…jpg` (desktop e telefono).
- **Residuo:** la cattura della tabella con righe reali e icone (creare una
  revisione in QA).

### UIX-05 — Endurance
- Telefono e desktop: schermata gara dedicata con piano creato in collaudo
  («Gara collaudo», oggi, partenza 15:00): **fasi Pre-partenza / In gara /
  Recupero** con la corrente in evidenza e **conto alla rovescia**
  («tra 49 min · Gel collaudo alle 15:20», poi «tra 44 min» al secondo
  rilevamento), riga di rifornimento con grammi e liquidi. Con chip
  «Bozza: in attesa del coach» e il comando «Approva il piano» del coach (D-01).
  Senza piani, lo stato vuoto «Nessuna gara in programma» con il comando di
  creazione. Catture: `endurance-…fasi…jpg` (desktop e telefono).
- **Nessuno scostamento residuo osservato** per questo tema.

### UIX-06 — Console
- Desktop e telefono: nell'intestazione compaiono **Tema** e **Dimensione
  testo** affiancati; la scelta «Molto grande» applica `125%` alla radice,
  resta in `fc_font` e **non provoca scorrimento orizzontale**
  (`scrollWidth` 430 = larghezza vista 430). Catture:
  `console-…jpg`, `console-…molto-grande…jpg` (telefono), `console-desktop…jpg`.
- **Nessuno scostamento residuo osservato** per questo tema.

## Comportamento del cambio tema osservato in collaudo
- Il comando **Temi** è visibile nella barra compatta sia in desktop sia a
  telefono (F-059, implementazione della #29).
- Il dialogo Temi non applica la scelta al solo cambio del selettore: serve
  «Applica e apri», che applica e porta nella vista del tema. È
  comportamento voluto, registrato qui perché il collaudo lo confermi anche
  in futuro (durante il collaudo ha fatto credere a un difetto: non lo è).

## Prossimi passi del collaudo
1. F-062 chiuso il 17/12/2026 con la CI verde del merge `0880727`: la suite
   browser condivideva un solo server e il tetto API (180 richieste al minuto)
   si esauriva; ora `raiseApiLimit()` lo alza a 2000 con l'accesso admin prima
   di cominciare. La parte atleta del test gara resta in un contesto browser a sé.
2. Catture a 320 px e 1440 px esatti in un browser che le offre.
3. Catture con dati reali per Scrivania (revisione in sospeso), Performance
   (prova di tolleranza) e Confronto (tabella per pasto con icone).
