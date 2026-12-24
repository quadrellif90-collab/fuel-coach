# DESIGN.md — Fuel Coach

Per il redesign usare i [mockup originali approvati](mockup/README.md) e i
criteri di collaudo riportati nell’indice. Il
[contratto dei sei temi](PIANO-COMPLETAMENTO.md#contratto-dei-sei-temi)
descrive la copertura richiesta per i prossimi rilasci.

## Prossimo collaudo visivo

Usare [gli scostamenti già rilevati](mockup/verifica-5.69.1.md) per
scegliere il primo intervento e raccogliere nuove schermate del candidato.
Per staff, ripetere su tutti i temi il passaggio da elenco atleta a Piano
e Inbox, con le azioni previste dal ruolo. Per l'atleta, ripetere il
passaggio da Oggi a Piano e Diario e registrare un alimento sintetico.

Verificare 320, 390 e 1440 px, tastiera e ritorno del focus, stati vuoti
e di errore. Conservare il contesto dell'atleta e le azioni autorizzate
quando si cambia tema. Per l'anteprima admin usare gli stessi dati di
prova e indicare nella PR le differenze ancora visibili rispetto al
mockup, con una cattura desktop e una mobile per la schermata modificata.

## Sistema 5.65 · riferimento storico

La superficie di lavoro privilegia la prossima azione. Sul desktop la
navigazione scura separa il cambio di area dal contenuto. Su mobile la
barra conserva le destinazioni principali e Altro raccoglie le restanti.
Le metriche di Atleti, Inbox e Amministrazione espongono valori effettivi.
Il tema chiaro e quello scuro usano gli stessi componenti. Tipografia sans,
accento verde acqua, pannelli neutri e raggi coerenti definiscono il nuovo
stile; la tavolozza configurata dall’amministratore resta disponibile.
I token e la scala attività precedenti restano utili per comprendere i
rilasci storici descritti sotto.

Stato: interfaccia **Operate** (il coach e l'atleta completano un compito, non
vengono persuasi). Aggiornata con la versione 4.44.53.

## Sistema visivo

### Navigazione per ruolo

- Staff. Le prime quattro destinazioni riflettono il lavoro del ruolo. Su
  desktop il menu distingue priorità, libreria e altre sezioni. Su telefono
  Altro apre le destinazioni secondarie e gli strumenti dell’account.
- Amministrazione. Tre gruppi raccolgono le undici schede. L’esportazione
  completa si trova in Backup. Le viste in sola lettura restano accessibili
  secondo i permessi esistenti.
- Atleta. La ricerca rapida apre le viste dell’atleta. Il pulsante Profilo
  annuncia lo stato del menu e riceve di nuovo il fuoco dopo Escape.
- Dialoghi. Il titolo dà il nome alla finestra. Se un dialogo ne sostituisce un
  altro, la chiusura torna al pulsante che aveva aperto il primo.

Un solo sistema, **minimal e sobrio**. La tavolozza è quella di **Pedale
Bellariese**: nasce da tre colori configurabili dall'amministratore — **fondo
carta** (`#EEF3F5`) per lo sfondo, **blu PB** (`#0066B3`, il cyano scuro del
club) per l'accento e **nero PB** (`#001319`, la scritta del club) per pannello
e testo — e da `theme.js`, che deriva tutti i token (superfici in vetro chiaro,
avvisi ambra, rosso del club, ombre e barra laterale) e corregge automaticamente
i contrasti. Il turchese (`#1DBECF`) e il verde (`#00FABC`) di Pedale sono gli
accenti di marca (`--cyan`, `--verde`). Non c'è più la scelta chiaro/scuro né un
tema per scheda: `data-theme`, il comando «Temi» e il selettore dei temi sono
tolti. Dal 5.153.0 il sito usa anche i caratteri e il layout del club: Manrope
per i testi e Barlow Condensed maiuscolo per i titoli, serviti da casa senza
CDN (`fonts/`), barra laterale nera da 252 px con la voce attiva turchese,
testata dell'atleta scura, schede e comandi a pillola, superfici in vetro con
luce in alto (`--glass`, `--glass-strong`, `--glass-hi`) e intestazioni di
pagina con occhiello e titolo condensato. Dal 5.148.0 il manifesto dell’app
installata e le icone portano la stessa tavolozza (sfondo e tema `#EEF3F5`,
icone nero `#001319` e verde `#00FABC`) e gli script del corpo della pagina
sono differiti (`defer`), con `theme.js` lasciato nella testata perché la
tavolozza si applichi prima del primo disegno. Dal 5.149.0 anche le schede Piano,
Diario e Allenamenti seguono la grafica sola: calendario e piano della settimana
in righe che vanno a capo, diario con il modulo rapido e le voci una per riga,
allenamenti con i grafici del foglio (griglia, etichette e token: Fitness
`--accent`, Fatica `--gold`, Forma `--navy`) e le attività in righe al posto
delle tabelle. Dal 5.150.0 anche Salute, Ricette, Messaggi e Profilo seguono la
stessa grafica: un solo elenco salute per misure, esami e visite, ricette con
ricerca e ingredienti in righe, thread e avvisi a capo, profilo con canali,
Telegram, calendario e consenso, senza comandi doppi né stili propri delle
schede. Dal 5.151.0 anche il pannello dello staff (banco di lavoro, revisione,
calendario condiviso, impostazioni e amministrazione) usa la stessa grafica:
barra laterale scura con le voci del ruolo, riepiloghi, elenchi, tabelle, moduli
e finestre della stessa forma, senza riquadri, colori o stili in linea propri
delle viste. Dal 5.152.0 il foglio tiene solo le regole vive: classi, id e token
senza uso sono tolti, con un controllo statico che ferma la build se rientrano
(`scripts/audit-unused.js`).

| Ruolo | Token | Uso |
|---|---|---|
| Fondo / superficie | `--bg`, `--card`, `--field` | pagina, schede, campi |
| Testo | `--ink`, `--muted` | titoli e testi secondari |
| Azione | `--accent`, `--accent-soft`, `--accent-ink` | pulsanti, stato attivo, focus |
| Marca Pedale | `--cyan`, `--verde` | turchese e verde del club, accenti e voce attiva |
| Riferimento | `--navy` | collegamenti, testi di riferimento (blu cyano del club) |
| Esito | `--ok`, `--gold`, `--danger` e i relativi `-soft` | badge, avvisi, errori |
| Struttura | `--line`, `--line-strong`, `--shadow`, `--shadow-lg` | separatori e profondità (ombre dal nero della scritta) |
| Barra laterale | `--studio-rail`… | segue `--panel`, `--panel-ink`, `--panel-muted`, `--panel-line`, `--panel-2` |
| Movimento | `--ease` = `cubic-bezier(.2,.8,.2,1)` | unica curva per transizioni |
| Caratteri | `--sans`, `--display`, `--mono` | Manrope, Barlow Condensed, cifre tabulari |

Il blu cyano è l'unico colore in più della tavolozza, come ambra e rosso degli
esiti: **non è un quarto colore di base configurabile**. L'ambra degli avvisi
(`#92400E`) e il rosso del club (`#A62C21`) restano fissi; turchese e verde
sono i due accenti di marca di Pedale Bellariese.

### Redesign completo 4.44.52 — un solo blocco in fondo al foglio

- **Un solo sistema**: il blocco `sistema visivo 4.44.52` in fondo a `index.html`
  sostituisce i tre aggiornamenti precedenti (4.44.46, 4.44.50 e 4.44.51), che
  restano sopra solo per compatibilità e il loro commento lo dice. Nessuna regola
  che le prove pretendono è stata toccata: aree da 44 px, fuoco a 2 px con
  `--accent-soft`, movimento ridotto, schede che vanno a capo, griglie a una
  colonna, campi compatti degli alimenti.
- **Struttura**: `--shell` 248 px per la barra laterale sola, `--content` 1120 px
  per il contenuto; testata personale in una riga senza riquadro, schede da 24 px
  (18 px su tavoletta), piede della barra laterale in tre colonne.
- **Tipografia**: `--serif` per titoli, nomi di sezione e di ruolo (maiuscolo
  spaziato 0,14 em, 10,5 px); `--mono` per numeri, conteggi e importi (cifre
  tabulari); `--sans` per testi e comandi. Corpo 14,5 px su interlinea 1,6.
- **Superfici**: nessuna ombra, **spigoli vivi a 0 px** (come il sistema: schede,
  controlli, badge, campi), bordi da un pixel `--line` / `--line-strong`, e
  l'elevazione è un **filo da un pixel** sotto il puntatore, non un'ombra; la
  profondità resta solo su finestre, toast e scheda di accesso. Una sola azione
  colorata per schermata.
- **Voce attiva**: filettatura rossa di 2 px a sinistra nella barra laterale,
  sottolineatura rossa nelle schede, bordo superiore rosso nella barra dell'atleta,
  fondo `rgba(255,255,255,.04)` — mai un blocco rosso pieno.
- **Telefono**: sotto 920 px il contenuto sta in una colonna sola — prima
  restava nella colonna di 248 px della barra laterale, che lì è nascosta, e metà
  schermo restava vuota; il piede non copre più l'ultima riga (124 px di margine,
  96 px per l'atleta), le schede vanno a capo invece di tagliarsi a metà parola,
  e il calendario riduce intestazioni, numeri e celle per stare nella colonna.
- **Telefono**: sotto 920 px il contenuto respira in 20/16 px, sotto 760 px la
  barra dell'atleta resta in basso con l'area di sicurezza del telefono.

### Che stile ha Omarchy, verificato su omarchy.org (4.6)

Letto dalla pagina vera, non immaginato; serve a non chiamare «Omarchy» una cosa
che non lo è.

- **Tavolozza Tokyo Night**: fondo `#1a1b26`, sezioni alternate `#13141c`,
  superfici `#1f2230` / `#24283b`, testo `#c0caf5` / `#a9b1d6` / `#8b93b8`,
  verde d'accento `#9ece6a` con inchiostro `#0c0e10`, fili `#24283b` / `#414868`.
  Il tema è scuro per intero, con 22 tavolozze alternative sostituibili.
- **Spigoli vivi**: ogni raggio del sistema è **0 px** — pulsanti, schede,
  pillole, immagini, blocchi di codice. Niente è arrotondato.
- **Fili, non ombre**: bordi da 1 px e, sotto il puntatore, un anello da 1 px;
  nessuna ombra sfocata sulle superfici.
- **Font**: JetBrains Mono per navigazione, etichette, testi piccoli e comandi;
  Geist per i titoli; corpo 15 px su interlinea 1,65.
- **Contenuto** largo 1152 px (72 rem) con 24 px ai lati; testata alta 56 px
  trasparente sopra la copertina.

Cosa teniamo della richiesta del titolare invece di Omarchy: la tavolozza
**panna, rosso e blu notte** (i tre colori dell'amministratore) al posto del
Tokyo Night, e le **iscrizioni romane** in serif al posto di Geist; spigoli
vivi, fili e comandi in mono sono invece allineati al sistema.

### Iscrizioni romane e minimal Omarchy (4.44.51)

- **Tre famiglie, un ruolo ciascuna**: `--serif` (Iowan Old Style, Palatino,
  Georgia) per titoli, nomi di sezione e di ruolo; `--mono` (SF Mono, Menlo) per
  numeri, conteggi e importi; `--sans` (system UI) per testi e comandi. Le
  etichette di sezione sono serif **maiuscolo spaziato** (0,14 em), come
  un'iscrizione: dicono un ruolo, non un titolo.
- **Minimal**: una linea al posto dei riquadri, molto spazio, **una sola azione
  colorata per schermata** (il rosso); il resto è testo e superficie. La testata
  personale è una riga sola senza riquadro, le schede hanno la sottolineatura e il
  piede della barra laterale sta in tre colonne di icone.
- **Omarchy**: angoli quasi vivi (schede 8 px, controlli 5 px), bordi da un pixel,
  **nessuna ombra sulle superfici**, barra laterale sola in blu notte con la
  filettatura rossa della voce attiva.
- **Gli aggiornamenti precedenti** (4.44.46, 4.44.49, 4.44.50 e 4.44.51) restano
  nel foglio solo per compatibilità: il sistema che vale è il **4.44.52** in fondo,
  e il loro commento lo dice.

### Aggiornamento 4.44.46 — sobrietà e gerarchia

- **Spazi su scala 4/8** (`--s1` = 4 px … `--s6` = 32 px): testata, schede,
  righe e moduli seguono lo stesso ritmo verticale.
- **Superfici piatte** separate da `1px var(--line)`, non da ombre: la profondità
  resta solo su finestre e barra inferiore (`--shadow`, `--shadow-lg`). La tessera
  «eroe» si riconosce dal bordo superiore di 2 px `--accent`, non da un gradiente.
- **Gerarchia tipografica**: titoli 23–32 px con spaziatura −0,03 em e peso 700;
  etichette di sezione 10,5 px maiuscole con `letter-spacing` 0,1 em; testi
  13–14,5 px. Ogni numero (kcal, macro, peso, energia) usa cifre tabulari.
- **Voce attiva**: barra di 2 px `--accent` sul lato sinistro nella barra
  laterale e sul bordo superiore nella barra dell'atleta su telefono, con fondo
  `--panel-2` o `--accent-soft` — non più un blocco rosso pieno che appiattisce
  tutte le voci. Le schede usano la sottolineatura `--accent`.
- **Tabelle**: intestazione su `--hover`, lettere spaziate, riga sotto il puntatore
  su `--hover`; moduli con segnaposto attenuato e anello di fuoco
  `--accent-soft`.

## Regole di interazione

- **Aree di tocco**: almeno 44×44 px per pulsanti, campi, tab, chip e voci
  di elenco. Unica eccezione: la griglia compatta degli alimenti (34 px),
  documentata nel foglio di stile perché contiene centinaia di righe.
- **Fuoco**: sempre visibile (`outline: 2px solid var(--accent)`). Le finestre
  ricevono il fuoco all'apertura e lo restituiscono alla chiusura. `Escape`
  chiude la finestra, tranne la schermata di consenso obbligatorio.
- **Feedback**: lo stato del salvataggio è testo (`salvataggio…`, `salvato`,
  `non salvato`) più un puntino che pulsa solo durante il salvataggio. I toast
  sono annunciati con `aria-live`; gli errori hanno `role="alert"`.
- **Movimento**: ingresso della vista, apertura della finestra, sollevamento
  delle tessere. Tutto discontinuo sotto `prefers-reduced-motion: reduce`.
- **Testi**: etichette sempre visibili sopra i campi; aiuti sotto; errori vicino
  al campo. Nessun pulsante solo icona senza `aria-label`.
- **Densità**: schede e righe fitte restano leggibili su telefono; il menu
  inferiore ha cinque voci al massimo e le altre stanno in «Altro».

## Cosa non cambiare senza una ragione

- I tre colori di base e i nomi dei token: `theme.js`, `index.html` e i test
  li danno per stabili.
- La struttura dei ruoli: coach e amministratore usano la barra laterale,
  l'atleta un'interfaccia propria in `extras.js`.
- I messaggi di stato del salvataggio: sono usati come segnale anche nei test.
- Il consenso al primo avvio non è chiudibile.

## Verifica

`npm test` include `test/ui.test.js`, che controlla sul sorgente le regole
sopra (44 px, focus, aria, Escape, movimento, eccezione documentata). La CI
esegue i test su Node 20, 22 e 24. Il comportamento visivo va verificato in un
browser a larghezza telefono e desktop: i test sul sorgente non sostituiscono
la vista reale.

## Revisione UI/UX in anteprima — spazio di lavoro

- La modalità chiara/scura passa da `FCTheme.setMode`: ricalcola tutti i token,
  aggiorna il colore del browser e ricorda la scelta. Il profilo atleta offre
  anche Sistema; in questa modalità segue i cambi del dispositivo. Le schede
  aperte sincronizzano modalità e tavolozza tramite l’evento storage.
- Navigazione atleta: barra laterale su desktop; quattro azioni e Altro in basso
  su telefono, stato corrente annunciato con aria-current. La testata non copre i tab.
- Il contenitore principale può restringersi nella griglia: le schede non
  allargano più la pagina oltre lo schermo. Le tabelle e i calendari mantengono
  i loro scorrimenti locali.
- Titoli e brevi indicazioni contestuali guidano piano, diario e salute;
  superfici e ombre sono più sobrie e i dati numerici restano in primo piano.
- Senza misurazioni la Panoramica Salute lo dichiara, evitando un giudizio
  rassicurante su dati non presenti.

Verifiche: suite Node, test comportamentali del tema, browser locale come
atleta e coach, larghezze 390/768/1440 px, tema chiaro/scuro e ricaricamento.

La dashboard Oggi separa il riepilogo nutrizionale (energia e tre macro),
il piano della giornata e le azioni quotidiane. Non modifica il calcolo dei
target: i valori vengono dal piano assegnato e dalle registrazioni reali.
Il tema chiaro schiarisce la base configurabile per distinguere fondo e
superfici; anche la barra laterale usa superfici chiare. Rosso riservato alle
azioni principali e al contesto attivo, verde e ambra agli indicatori semantici.
Il tema scuro ricalcola gli stessi token. Il menu Altro su telefono è
chiudibile con Escape o con un clic fuori e non nasconde la pagina corrente.
