# Proprietà del progetto — cosa è protetto e come si dimostra

Questo documento risponde a tre domande pratiche: **cosa** è protetto, **come** si
dimostra che è tuo, e **cosa** non è protetto (per non raccontarti una garanzia
che non esiste). Non è un parere legale: per una causa o per un contratto serve un
avvocato.

## 1. Cosa è protetto, e da quale norma

| Cosa | Tutela | Norma |
|---|---|---|
| Codice sorgente, interfaccia, struttura dei dati, testi, documentazione, temi, schemi e ricette | **diritto d'autore** (opera dell'ingegno, software) | legge 633/1941, artt. 1–2 e 64-bis |
| Codice sorgente non pubblico, con il repository privato | **segreto commerciale** | d.lgs. 30/2005, artt. 98–99 |
| Nome, marchio e logo «Fuel Coach» | Marchio di fatto; la registrazione è una domanda a sé | d.lgs. 30/2005, artt. 7 e 19 |
| Invenzioni tecniche con effetto ulteriore | **Nessuna domanda depositata** oggi | d.lgs. 30/2005, art. 45; art. 52 CBE |

**Sui brevetti, per correttezza.** In Italia e in Europa il software «in quanto
tale» non è brevettabile: lo sarebbe solo un'invenzione con un effetto tecnico
ulteriore, e solo dopo una domanda e un esame. Oggi **non esiste alcuna domanda di
brevetto** sul progetto, quindi non c'è niente da rivendicare su quel terreno — e
nessuno può dire che questa applicazione violi un brevetto tuo. Se in futuro
nascerà un'invenzione brevettabile (per esempio un metodo di calcolo del
fabbisogno con un effetto tecnico misurabile), la via è una domanda di brevetto
depositata prima di pubblicare i dettagli, non una clausola nella licenza.

## 2. Come si dimostra la paternità

1. **Storia dei commit**: `git log` riporta autore e data di ogni modifica. È la
   prova più semplice e la più solida, perché il repository è privato e la storia
   non si riscrive senza lasciare traccia.
2. **`PROVENANCE.txt`**: lo SHA-256 di **ogni** file, rigenerato con
   `node scripts/provenance.js` (in locale o dal workflow *Impronta dei sorgenti*
   avviato a mano). Due copie identiche hanno le stesse impronte; una copia
   modificata se ne distingue. Non contiene segreti (un hash non rivela il
   contenuto).
3. **Avvisi nell'applicazione**: intestazioni `X-Copyright` e `X-License` su ogni
   risposta, rotta `/api/license`, avviso visibile nella schermata di accesso e
   nella barra laterale.
4. **`../LICENSE`** nel repository e nell'immagine pubblicata, servita su `/LICENSE`.

## 3. Cosa non protegge (e va saputo)

- **Un'applicazione web consegna il proprio JavaScript a chi la usa.** Chi ha
  accesso può leggerlo: nessun offuscamento cambia questo fatto, e non lo
  promettiamo.
- **La licenza non ferma un copiatore determinato**: serve a chi copia per
  distrazione o per lavoro, e dà il diritto di agire contro chi copia. La
  protezione reale è l'accesso riservato (repository privato, password, ruoli),
  insieme alla prova della paternità.
- **Il marchio non è registrato**: «Fuel Coach» è usato come marchio di fatto. La
  registrazione costerebbe una domanda e una tassa, e non è stata fatta.

## 4. Cosa fare se qualcuno copia

1. Conserva la prova: la pagina che mostra la copia, la data, lo screenshot, e
   l'impronta `PROVENANCE.txt` del rilascio che riconosci come tuo.
2. Confronta le impronte: se coincidono file per file, è una copia; se no, è un
   lavoro derivato.
3. Chiedi la rimozione con una diffida scritta; se la copia è ospitata su un
   servizio (GitHub, un hosting), usa la sua procedura di segnalazione.
4. Per un danno economico serve un avvocato: la licenza prevede la revoca
   dell'accesso e il risarcimento, ma è un giudice a deciderlo.

## 5. Come chiedere una licenza

Scrivi all'autore indicando chi sei, per quale uso (personale, azienda, un altro
titolare) e per quanti atleti. Un accordo scritto può concedere l'uso, la
distribuzione a un cliente o la modifica; senza accordo, valgono i divieti della
licenza.
