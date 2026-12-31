# Rapporto decisionale — repository pubblico, licenza e proprietà

**Bozza tecnica per la decisione del proprietario — non è un parere legale.**
Versione esaminata: **5.203.0**. Data della verifica: 31/12/2026. Il rapporto
mette a confronto lo stato reale del repository con quanto dichiarano `LICENSE`,
`Docs/PROPRIETA.md` e gli altri documenti, elenca le incoerenze e propone
opzioni con le loro conseguenze su visibilità, licenza, titolarità e diritti.
**Nessuna modifica è stata fatta a visibilità del repository, `LICENSE`,
copyright, intestazioni o accessi**: la decisione spetta al proprietario.

## 1. Sintesi

Lo stato verificato il 31/12/2026 è il seguente:

- il repository GitHub `quadrellif90-collab/fuel-coach` risulta **pubblico**
  (verifica in sola lettura dall'app GitHub; branch predefinito `main`);
- `LICENSE` e `Docs/PROPRIETA.md` lo descrivono invece come **privato** e
  fondano sul carattere «non pubblico» del codice sorgente la tutela del
  **segreto commerciale** (d.lgs. 30/2005, artt. 98–99), oltre al diritto
  d'autore;
- `README.md` conferma che il repository è privato; altri documenti
  (`Docs/SOLO-CLOUD.md`, `Docs/BACKUP-INDIPENDENTE.md`) dicono lo stesso,
  mentre commenti di workflow e altri documenti (`ci.yml`, `monitor.yml`,
  `MONITORAGGIO-ESTERNO.md`, `AGENT-HANDOFF.md`, `COM-01`) lo danno per
  pubblico e il piano piloti tiene ancora aperta la decisione **D-02**
  («repository pubblico o privato»);
- il file `PROVENANCE.txt` promesso da `LICENSE` §10b e da `Docs/PROPRIETA.md`
  **non è presente nel checkout esaminato**; lo script e il workflow esistono,
  ma il workflow è ad avvio manuale (`workflow_dispatch`) e il file viene
  committato solo quando qualcuno lo esegue;
- `package.json` dichiara `"private": true` (impedisce la pubblicazione
  accidentale su npm) e `"license": "SEE LICENSE IN LICENSE"`;
- copyright e avvisi sono presenti e coerenti: `LICENSE`, `README.md`,
  `package.json`, intestazioni `X-Copyright`/`X-License`, rotta `/api/license`
  e `/LICENSE` servita dal sito.

**Raccomandazione preliminare (tecnica, da confermare con il consulente):** non
lasciare le dichiarazioni contraddittorie. Se il proprietario vuole mantenere
la tutela di segreto commerciale, l'opzione coerente è rendere il repository
**privato** e verificare che nulla possa essere considerato divulgato; se vuole
mantenere il repository pubblico, l'opzione coerente è un **pubblico
consapevole** con licenza e `Docs/PROPRIETA.md` riscritti per dire che il
sorgente è leggibile pubblicamente e che la protezione si basa su diritto
d'autore e licenza (non sul segreto), oppure una licenza source-available
redatta da un legale. La scelta su «cosa protegge davvero il prodotto» viene
prima della scelta tecnica.

---

## 2. Evidenze raccolte

| Elemento verificato | Esito | Evidenza |
|---|---|---|
| Visibilità del repository GitHub | **pubblico**, admin, branch predefinito `main`, ultimo push 31/12/2026 | risposta dell'integrazione GitHub in sola lettura del 31/12/2026; nessuna modifica effettuata |
| Licenza | proprietaria, «tutti i diritti riservati»; vieta copia, distribuzione, pubblicazione, opere derivate, uso commerciale senza accordo e addestramento AI; §9 richiama il segreto commerciale; §10a afferma che il repository è privato; §10b promette `PROVENANCE.txt` | `LICENSE` righe 1–119, in particolare 15–30, 39–43, 65–101, 103–105 |
| Proprietà | tabella: «Codice sorgente non pubblico, con il repository privato» = segreto commerciale; testo: «perché il repository è privato», «protezione reale è l'accesso riservato (repository privato, password, ruoli)» | `Docs/PROPRIETA.md` righe 12–13, 26–49, 53–69 |
| README | «Il repository GitHub è **privato**»; riepilogo dei divieti della licenza; `LICENSE` servita a `/LICENSE` e `/api/license`; intestazioni `X-Copyright`/`X-License` | `README.md` righe 737–756 (in particolare 748), 742–751 |
| Altri documenti che dicono «privato» | `Docs/SOLO-CLOUD.md` riga 16; `Docs/BACKUP-INDIPENDENTE.md` riga 32 | file citati |
| Documenti/commenti che dicono «pubblico» | `.github/workflows/ci.yml` righe 3–5 («Dal 16 dicembre 2026 il repository è pubblico…»); `.github/workflows/monitor.yml` riga 9; `Docs/MONITORAGGIO-ESTERNO.md` righe 229 e 235; `Docs/AGENT-HANDOFF.md` riga 654 | file citati |
| Decisione ancora aperta | D-02 «Repository pubblico/privato decisa e documenti allineati»; `COM-01 §7` offre privato / pubblico consapevole / pubblico ora e privato dopo; al 15/12/2026 il repository risultava già pubblico mentre parte dei documenti lo diceva privato | `Docs/pilota/PRIV-01-gap-pre-pilota.md` riga 171; `Docs/pilota/COM-01-packaging-founding.md` righe 129–142; `Docs/pilota/STATO.md` righe 55–58 |
| Copyright e intestazioni | `package.json`: author e copyright Francesco Quadrelli, `private: true`, license «SEE LICENSE IN LICENSE»; server: `X-Copyright`, `X-License`, `/LICENSE`; rotta pubblica `/api/license`; avviso in interfaccia | `package.json` righe 16–19; `server.js` righe 10624, 10710–10711; `routes/public.js` riga 21; `README.md` righe 742–751 |
| Provenienza | `scripts/provenance.js` scrive `PROVENANCE.txt`; il workflow `provenance.yml` è `workflow_dispatch` e committa il file con `[skip ci]`; **nel checkout del ramo esaminato `PROVENANCE.txt` non c'è** | `scripts/provenance.js`; `.github/workflows/provenance.yml` righe 3–10, 27–39; elenco dei file della radice |
| `.gitignore` | ignora `PACCHETTO.txt`; il commento dice che `PROVENANCE.txt` lo scrive il workflow delle impronte (non è tra i file ignorati) | `.gitignore` righe 25–27 |
| Storia e contributi | i commit recenti esaminati sono dell'account `quadrellif90-collab`; non risultano file `CLA`, `CONTRIBUTING` o accordi di contribuzione nel repository | `git log`; elenco dei file; nessuna verifica legale dell'intera storia |
| Dati degli atleti nel repository | `.gitignore` esclude `data/`, `state.json`, `.env`; scansione segreti in build/CI; nessun dato reale è stato trovato durante questa verifica, ma **la storia dei commit non è stata scansionata** | `.gitignore` righe 1–5, 13–16; `Dockerfile`, `scripts/secrets-check.js`, `.github/workflows/ci.yml` |
| Consegna al cliente | `Docs/CONSEGNA.md` prevede la consegna del «repository completo» e della licenza proprietaria; il cliente usa il programma ma non lo rivende né distribuisce | `Docs/CONSEGNA.md` righe 22, 27, 93–110 |

**Nota sulla verifica GitHub**: il controllo è stato fatto in sola lettura
tramite l'integrazione GitHub dell'app; non sono stati ispezionati i fork, i
watch, le impostazioni di sicurezza del repository, la cronologia completa né
i log di eventuali consultazioni esterne. Se il repository è pubblico da
dicembre 2026, copie o fork possono già esistere anche se il repository
diventasse privato dopo.

---

## 3. Incoerenze puntuali e conseguenze tecniche

1. **«Repository privato» vs stato pubblico.** `LICENSE` §10a, `PROPRIETA.md`,
   `README.md`, `SOLO-CLOUD.md` e `BACKUP-INDIPENDENTE.md` dicono «privato»;
   GitHub lo mostra pubblico e `ci.yml`/`monitor.yml`/`MONITORAGGIO-ESTERNO.md`/
   `AGENT-HANDOFF.md`/`COM-01` dicono pubblico. Un lettore o un cliente trova
   affermazioni incompatibili nello stesso repository. Inoltre le istruzioni
   operative su dove stanno i backup e sul piano di hosting («repository
   privato») possono indurre in errore chi configura il servizio.
2. **Segreto commerciale e «non pubblico».** La tabella di `PROPRIETA.md` lega
   il segreto commerciale al codice «non pubblico» con repository privato. Un
   repository pubblico rende il codice accessibile a chiunque e non è più
   riservato nel senso usuale richiesto dalla disciplina del segreto (segretezza
   effettiva, valore economico, misure idonee a mantenerlo). **Non è una
   conclusione legale**: l'effetto preciso va valutato da un avvocato, anche in
   relazione a ciò che è già stato divulgato, a eventuali fork e alla data di
   pubblicazione. Il diritto d'autore resta invece anche su opera pubblicata;
   le intestazioni e la paternità non dipendono dal segreto.
3. **Licenza e funzioni di GitHub per i repository pubblici.** Un repository
   pubblico su GitHub è visibile e, tramite le funzioni della piattaforma,
   consultabile e forkabile dagli utenti GitHub secondo i Termini di servizio
   di GitHub. La `LICENSE` vieta copiare, riprodurre, distribuire, pubblicare,
   creare opere derivate, riutilizzare parti e addestrare modelli AI senza
   permesso scritto. Le due cose possono entrare in tensione: un fork o una
   copia su GitHub può essere percepito come consentito dalla piattaforma ma
   vietato dalla licenza; la clausola sull'addestramento AI è difficile da
   verificare su indicizzazione/crawler esterni. Va chiarito con il legale e
   verificando i Termini GitHub vigenti.
4. **Consegna del programma e divieto di distribuzione.** `CONSEGNA.md` dice che
   il cliente riceve il «repository completo» e lo usa per `git push` e deploy
   sul proprio host; la licenza consente l'uso dell'applicazione pubblicata ma
   vieta distribuzione/pubblicazione senza accordo scritto. Il rapporto con il
   cliente va chiarito nel contratto: cosa può fare del repository, dei fork,
   della documentazione e del marchio. Non è una modifica da fare qui.
5. **`PROVENANCE.txt` promesso ma assente nel checkout; workflow manuale.**
   `LICENSE` §10b e `PROPRIETA.md` §2 lo indicano come prova di paternità
   (SHA-256 di ogni file, rigenerata a ogni pubblicazione), ma il file non è
   nel checkout esaminato e il workflow che lo produce richiede avvio manuale
   (`provenance.yml` righe 3–10). Il commento di `.gitignore` è ambiguo: dice
   che il file «lo scrive il workflow delle impronte» ma non lo ignora. La
   promessa va allineata: o il file è generato e committato a ogni rilascio
   (o prima della consegna), o il documento dice che è generato su richiesta.
6. **`package.json` e licenza.** `private: true` impedisce la pubblicazione
   accidentale del pacchetto su npm (vero e utile), ma non impedisce la
   visibilità del repository né l'uso del codice; `license: "SEE LICENSE IN
   LICENSE"` non è un identificativo SPDX standard e alcuni strumenti non lo
   riconoscono. Non è un problema di sicurezza; è un punto di coerenza se il
   repository resta pubblico e altri leggono i metadati.
7. **Segreti e storia pubblica.** La scansione segreti attuale controlla i file
   presenti (e gira in build/CI), non l'intera storia di git. Con un repository
   pubblico la storia è leggibile: prima di consolidare l'opzione «pubblico» va
   fatta una scansione della storia (chiavi, password, token, `.env` passati),
   e va verificato che i secret di GitHub/Render/Supabase siano distinti e
   ruotabili. Non sono state trovate prove di segreti nei file correnti in
   questa verifica, ma la storia non è stata controllata.
8. **Titolarità e contributi.** Il titolare indicato è Francesco Quadrelli;
   non risultano accordi di contribuzione o CLA. Finché il repository è
   pubblico, contributi esterni (issue, pull request, patch) vanno accettati
   solo con una regola scritta su titolarità/licenza; la licenza vieta opere
   derivate e non prevede un meccanismo di contribuzione. Anche i dati degli
   atleti sono esclusi dalla licenza e restano del titolare dell'archivio e
   degli atleti (`LICENSE` §4; `PRIVACY.md`).
9. **Marchi e brevetti.** «Fuel Coach» è usato come marchio di fatto, non
   risulta registrato (`PROPRIETA.md` §1 e §3; `LICENSE` §9c); non risultano
   domande di brevetto (dichiarato in `LICENSE` §9d e `PROPRIETA.md` §1). Il
   repository pubblico non cambia questi fatti, ma la visibilità del nome può
   rendere più urgente una decisione sul marchio.
10. **Licenze di terze parti e asset.** L'app non ha dipendenze npm runtime
    (`package.json`), ma possono esserci asset (font, icone, documenti) con
    licenze proprie: non sono stati verificati in questo rapporto e vanno
    controllati se si pubblica o si distribuisce il programma.

---

## 4. Opzioni per il proprietario (D-02)

Le opzioni sono alternative; nessuna è stata applicata. Le valutazioni su
segreto, licenza e diritti sono tecniche e preliminari: la scelta finale e la
formulazione legale spettano al titolare con il consulente.

| Opzione | Cosa cambiare | Visibilità | Licenza e coerenza | Segreto commerciale e diritti | Conseguenze pratiche e commerciali |
|---|---|---|---|---|---|
| **A. Repository privato** | Riportare GitHub a privato; aggiornare i documenti già allineati (già dicono privato); verificare `PROVENANCE.txt`; aggiornare eventuali riferimenti pubblici | Sorgente non più leggibile dal pubblico; bisogna verificare fork/copie già create prima del cambio | `LICENSE`/`PROPRIETA` tornano coerenti con «codice non pubblico»; restano da chiarire i punti 2–5 | La tesi del segreto commerciale è più solida per il futuro, ma **non cancella** ciò che è già stato pubblico: verificare con il legale l'effetto della divulgazione già avvenuta | Meno visibilità commerciale/portfolio e meno fork; costi/piano GitHub da verificare; il cliente riceve il repository via accordo; GitHub Actions su repo privato secondo il piano |
| **B. Pubblico consapevole (allineare i documenti)** | Lasciare il repository pubblico; riscrivere `LICENSE` §9–§10, `PROPRIETA.md`, `README.md`, `SOLO-CLOUD.md`, `BACKUP-INDIPENDENTE.md` e gli altri riferimenti: dire che il repository è pubblico, che il codice è leggibile, che la licenza è proprietaria/source-available e che la tutela si basa sul diritto d'autore e sulla licenza, non sul segreto; chiarire copia/fork/AI training | Pubblico e dichiarato tale; coerenza documentale | La licenza resta proprietaria ma va verificata con il legale la compatibilità con la lettura/fork pubblici e i Termini GitHub; `package.json` può adottare un identificativo chiaro o restare «SEE LICENSE» con nota | Diritto d'autore e paternità restano; il segreto commerciale non va più rivendicato (o va riformulato come know-how non segreto); restano da verificare marchi, contributi e storia segreti | Maggiore trasparenza e credibilità, costo zero di cambio visibilità; espone roadmap, prezzi e scelte tecniche ai concorrenti; fork e copie sono già possibili oggi; serve una revisione legale della licenza |
| **C. Ibrido: pubblico ora, privato prima del pilota/commerciale** | Applicare B finché è pubblico, poi A prima del pilota; registrare la data del passaggio e conservare le prove | Pubblico in una finestra limitata, poi privato | Documenti da aggiornare in due tempi; nessuna incoerenza durante la finestra | Il segreto commerciale sulle versioni già pubbliche resta condizionato dalla divulgazione; la finestra pubblica va messa nel calendario e nella comunicazione | Richiede due giri documentali e un controllo di fork/storia; adatto se serve visibilità ora ma si vuole chiudere prima del commerciale |
| **D. Licenza open source** | Scegliere una licenza open source (permissiva o copyleft), aggiornare `LICENSE`, `package.json`, `PROPRIETA.md`, `README.md`, `CONSEGNA.md`; se si accettano contributi esterni servono regole/CLA | Pubblico e riutilizzabile secondo la licenza scelta | Coerente per pubblico; cambia radicalmente il modello di ricavo e i diritti concessi (copie, opere derivate, uso commerciale a seconda della licenza) | Il diritto d'autore resta dell'autore ma i diritti di sfruttamento passano in parte al pubblico; il segreto commerciale non è più il fondamento; marchio e brevetti restano separati | Aumenta adozione e contributi, riduce controllo e possibilità di licenza esclusiva; da decidere con il consulente e con il modello commerciale (non è compatibile con la licenza proprietaria attuale senza cambiarla) |
| **E. Pubblico con licenza source-available su misura** | Redigere una licenza source-available (o dual licensing) che permetta lettura e valutazione ma vieti usi commerciali/servizi concorrenti/AI training con termini chiari; allineare i documenti | Pubblico ma con regole d'uso scritte e visibili | Coerente se redatta da un legale; più chiara di una licenza proprietaria generica applicata a codice pubblico | Diritto d'autore + licenza; il segreto commerciale non è il fondamento per il codice pubblico; distinguere licenza community e licenza commerciale | Più lavoro legale iniziale; può sostenere un modelo commerciale (dual licensing) mantenendo visibilità e controllo; la clausola AI training va resa verificabile |

**Costi e vincoli operativi comuni**: cambiare la visibilità GitHub può
influire su costi/piani, GitHub Actions e sul workflow dei backup (che usa
GitHub Actions e artifact); la cronologia pubblica già esistente non
scompare automaticamente rendendo il repository privato; i link a GitHub in
documenti o nel sito vanno aggiornati; eventuali URL `raw.githubusercontent.com`
pubblici cessano di funzionare se il repo diventa privato. Prima di qualsiasi
cambio vanno verificati: fork, issue/PR pubbliche, cronologia segreti,
permessi dei collaboratori, branch protection e backup.

---

## 5. Titolarità, diritti e prova della paternità

- **Diritto d'autore**: `LICENSE` e `package.json` indicano Francesco
  Quadrelli come autore e titolare; l'opera è software e documentazione. La
  paternità si prova con la storia dei commit e gli avvisi di copyright; se il
  repository resta pubblico, la storia è visibile a tutti (ma resta la prova
  documentale). Non sono stati modificati né verificati legalmente i diritti
  su contributi di terzi: non risultano CLA/CONTRIBUTING nel repository.
- **Segreto commerciale**: oggi affermato in `LICENSE` §9a e
  `PROPRIETA.md` §1–§3, ma condizionato al repository privato e al codice non
  pubblico. La scelta tra A/B/C/E va fatta anche in base a questo.
- **Marchio «Fuel Coach»**: marchio di fatto, non registrato; la licenza vieta
  usi del nome/logo da parte di altri. Eventuale registrazione è una decisione
  separata (costo, ricerca preventiva, classe).
- **Brevetti**: nessuna domanda depositata; dichiarato in `LICENSE` e
  `PROPRIETA.md`; non c'è nulla da cambiare.
- **Dati degli atleti**: appartengono al titolare dell'archivio e agli atleti
  (`LICENSE` §4); la licenza sul Programma non li riguarda. Il trattamento dati
  è regolato da `PRIVACY.md` e dalla bozza `Docs/DPIA-REGISTRO-TRATTAMENTI.md`,
  non da questo rapporto.
- **Servizi e asset esterni**: i servizi collegati seguono le proprie
  condizioni (`LICENSE` §5); eventuali font, immagini o librerie di terze parti
  vanno verificati a parte (nessuna dipendenza npm runtime dichiarata in
  `package.json`). Il repository GitHub è governato anche dai Termini di
  servizio GitHub, da verificare con il consulente per l'opzione pubblica.
- **Provenienza**: con l'opzione pubblica `PROVENANCE.txt` va o generato e
  committato a ogni rilascio, o la promessa va riformulata. Con l'opzione
  privata la storia dei commit e gli avvisi restano la prova principale; il
  workflow di provenienza va comunque verificato e usato prima della consegna.

---

## 6. Limiti di questo rapporto

- Verifica statica dei file del repository e una lettura in sola lettura dello
  stato GitHub; nessuna modifica a visibilità, `LICENSE`, copyright, accessi o
  file di licenza è stata eseguita.
- Non è stato verificato l'elenco completo di fork, cloni, citazioni o
  indicizzazioni del repository; non è stata eseguita una scansione della
  storia di git per segreti o dati personali; non sono stati verificati i
  Termini GitHub vigenti né lo stato di account/organizzazioni, pagamenti o
  piani.
- Non sono stati verificati contributi di terzi, accordi con clienti, marchi,
  brevetti, licenze di asset di terze parti né la qualifica legale delle
  affermazioni di `LICENSE`/`PROPRIETA.md`.
- Il rapporto non è un parere legale e non sostituisce la decisione del
  proprietario né la revisione di un avvocato.

---

## 7. Decisioni richieste e passi successivi

Il proprietario deve decidere, prima di qualsiasi modifica:

1. **Opzione scelta** tra A (privato), B (pubblico allineato), C (ibrido), D
   (open source), E (source-available su misura) — o un'altra indicazione.
2. **Segreto commerciale**: mantenerlo come tutela (e su quali parti/versioni)
   o rinunciarvi per il codice già pubblico, accettando di basarsi su diritto
   d'autore e licenza.
3. **Testi**: chi redige/approva l'eventuale nuova versione di `LICENSE`,
   `Docs/PROPRIETA.md`, `README.md`, `Docs/SOLO-CLOUD.md`,
   `Docs/BACKUP-INDIPENDENTE.md` e degli altri riferimenti; se serve un
   consulente legale, chi lo incarica.
4. **Provenienza**: se `PROVENANCE.txt` va generato e committato a ogni
   rilascio (e chi lo fa) oppure se il workflow manuale resta la regola e i
   documenti vanno corretti.
5. **Storia e sicurezza**: prima di consolidare il pubblico, eseguire scansione
   della storia git per segreti/dati, verificare fork e copie, e decidere se
   ruotare chiavi eventualmente esposte.
6. **Contributi e clienti**: definire regole per contributi esterni e per la
   consegna del repository al cliente (contratto/licenza), in coerenza con
   l'opzione scelta.
7. **Registrazione della decisione**: annotare la decisione (con data e
   motivazione) in `Docs/DECISIONI.md` o altro registro del titolare; dopo la
   decisione si potranno aggiornare i documenti e, solo se approvato, la
   visibilità o la licenza.

Fino a quella decisione restano validi i divieti della `LICENSE` attuale e
resta l'incoerenza documentale descritta: nessuna modifica di visibilità,
licenza, copyright o accessi è stata fatta con questo rapporto.
