# Servizio a pagamento — cosa serve davvero prima del primo cliente

> Confronto completo fra installazione dedicata, SaaS multi-tenant e licenza,
> con sintesi di M2-04, M3-06, M4-04, M5-01, M5-02, M5-04, M5-05 e
> M15-04/M15-05, costi verificati, rischi e decisioni richieste:
> [MODELLO-DISTRIBUZIONE.md](MODELLO-DISTRIBUZIONE.md). Le decisioni restano
> del proprietario e non sono ancora registrate in [DECISIONI.md](DECISIONI.md).

> Aggiornamento 22/12/2026 (5.132.0): chiusi in codice pasti rimanenti
> adattivi, carico automatico da seduta sincronizzata, registrazione lampo,
> libreria ricette performance (62), focus/medaglie e prova di isolamento
> atleta (`test/isolation-proof.test.js`). Restano decisioni e gate di
> Filippo: modello commerciale tra i tre sotto, hosting sempre acceso e
> monitoraggio esterno, DPIA/registro, pagamenti e fatturazione, supporto
> dichiarato, reclutamento pilota. Nessun prezzo è stato inventato qui.

Questo file non è un piano di marketing: è l'elenco di ciò che **manca nel
codice e nell'infrastruttura** per vendere Fuel Coach, con quello che oggi c'è e
quello che non c'è. Le cifre di costo sono da verificare: qui non sono prezzi.

## 1. Cosa c'è oggi

| Voce | Stato |
|---|---|
| Applicazione | funzionante, **20 atleti dimostrativi**, 221 alimenti, 7 schemi, diario, calendario, salute, connessioni, radar |
| Archivio | **un solo documento JSON** per l'intera installazione (Supabase Free, 25 MB su 500 MB) |
| Inquilini | **uno solo**: un amministratore titolare, che crea dal pannello **Staff** gli account di coach, nutrizionisti, nutricoach (e altri amministratori) |
| Accesso | password; condizioni e privacy accettate al primo accesso (con data e indirizzo); recupero **solo dell'amministratore**, per email |
| Chiave AI | **della persona**: ognuno mette la propria, sigillata sul suo account; nessun segreto globale |
| Messaggi | thread per atleta fra coach, nutrizionisti, nutricoach e atleta; l'amministratore legge e non vi scrive |
| Separazione dei compiti | **accesa di default**: il coach non scrive la dieta e la salute, il nutrizionista non scrive l'allenamento; il nutricoach fa entrambi; si spegne dal pannello |
| Backup | storico orario nel database (14 giorni, tetto 200 copie) + copia giornaliera nello Storage del progetto (30 giorni) |
| Ripristino | esiste, dal pannello Backup: storico e copie giornaliere; prova automatica di ripristino isolato nel lavoro periodico (4.11.0) e ripristino eseguito in produzione (4.19.0) |
| Consegna | [CONSEGNA.md](CONSEGNA.md): passo per il cliente, variabili, checklist; `node scripts/package.js` dice se il pacchetto è completo |
| Hosting | Render Free: sospensione dopo 15 minuti di inattività |
| Pagamenti | **nessuno**: non c'è abbonamento, non c'è fattura, non c'è un "cliente" nel modello |
| Supporto | nessun canale, nessun tempo di risposta dichiarato |
| Conformità | ../PRIVACY.md, consenso per servizio, cifratura a riposo; **manca** DPIA e registro dei trattamenti |

## 2. I tre modi di "a pagamento" (non sono equivalenti)

1. **Un'installazione per cliente.** Ogni coach ha il suo progetto Supabase, il
   suo servizio Render, il suo dominio; si fattura un canone annuo. Il codice non
   cambia quasi nulla; cambia il lavoro di messa in servizio (mezz'ora per
   cliente) e la manutenzione (un aggiornamento per cliente).
2. **Servizio unico multi-inquilino.** Un solo servizio, un solo database, un
   identificativo di inquilino per coach; iscrizione autonoma e pagamento
   ricorrente. È il modello che rende, e richiede la riscrittura del modello dei
   dati (tabelle per entità, isolamento per inquilino) e l'integrazione dei
   pagamenti.
3. **Licenza d'uso.** Il cliente installa da sé e paga la licenza; tu vendi il
   software, non il servizio. Il più economico da costruire, il più difficile da
   vendere a un coach.

## 3. Bloccanti, in ordine, prima di incassare il primo euro

1. ~~**Ripristino provato e misurato.**~~ **Chiuso (27/11/2026):** ripristino
   della copia più recente eseguito in uso sul sito live — «Ripristinati
   20 atleti · 221 alimenti in 0,5 s», dati invariati, copia dello stato
   precedente creata prima di ogni sostituzione. Resta da provare: una copia
   vecchia su un'installazione di prova (recupero di istanza, non solo di dati).
2. **Hosting sempre acceso.** Un servizio che dorme 15 minuti non è vendibile per
   promemoria e gara. Serve un'istanza sempre accesa (piano a pagamento) e un
   servizio di monitoraggio con avviso.
3. **DPIA e registro dei trattamenti.** Dati sanitari (art. 9 GDPR): serve la
   valutazione d'impatto, l'elenco dei trattamenti, i responsabili (Supabase,
   Render, GitHub, fornitori di attività, posta), il registro delle violazioni e
   la conservazione per atleta che smette.
4. **Ruolo chiaro nel trattamento.** Se ospiti l'app per un coach, **lui** è il
   titolare e **tu** il responsabile: cambiano ../PRIVACY.md, i consensi e il
   registro. Se vendi a più coach, serve un accordo scritto per ciascuno.
5. **Pagamenti.** Abbonamento, fattura, ricevuta, gestione del mancato pagamento
   e della disdetta. In Italia, per un cliente con partita IVA, la fattura
   elettronica è un passaggio a sé.
6. **Isolamento per inquilino** (solo per il modello 2): un inquilino non deve
   poter leggere né sovrascrivere i dati di un altro. Oggi il documento unico lo
   rende impossibile senza riscrittura.
7. **Supporto.** Un indirizzo, un tempo di risposta dichiarato, una pagina di
   stato. Anche solo "risposta entro un giorno lavorativo" è una promessa che va
   rispettata.
8. ~~**Autenticazione più forte.**~~ **Chiuso dal codice (4.44.32–34):** password
   con hash, secondo fattore facoltativo per ogni account staff, account personali
   creati dall'amministratore con la password iniziale che assegna lui, e la
   possibilità di togliere l'accesso a una persona dal pannello **Staff**. Resta
   aperta solo la decisione sul ruolo (punto 4) e il supporto (punto 7).

## 4. Cosa non serve prima del primo cliente

- La riscrittura multi-inquilino, se il primo cliente è un'installazione
  dedicata (modello 1).
- Un sito di marketing, un carrello, una pagina prezzi: il primo cliente si
  vende a voce.
- Altre funzioni: il prodotto è già più ampio di ciò che serve per una prova
  pagata.

## 5. La via più corta a un cliente pagante (senza decidere per te)

**Installazione dedicata + canone annuo**, con: ripristino provato, istanza
sempre accesa, DPIA e accordo di responsabile, un indirizzo di supporto. Richiede
poco codice e molto lavoro legale/documentale. Il multi-inquilino conviene quando
i clienti sono più di tre o quattro, non prima.

## 6. Domande da avere chiare prima di iniziare

1. Il primo cliente è un coach che conosci, o un cliente che arriva dal sito?
2. Il canone è per coach o per atleta? (Cambia il modello di fatturazione e il
   messaggio.)
3. Se il servizio è giù il giorno della gara, cosa prometti? (Oggi: niente di
   scritto.)
4. Chi risponde al supporto, e in quanto tempo?
5. Vuoi essere tu il titolare del trattamento (servizio tuo) o il responsabile
   (servizio del coach)?


## Pilota preparato (4.12.0)

Protocollo e criteri operativi in `PILOT.md`; metriche di attività e feedback
volontario nel pannello del coach. Questi strumenti non equivalgono ad aver
reclutato cinque utenti, eseguito sessioni o venduto il servizio. Prima del via
servono persone disponibili, contatto di supporto, accordi e verifica privacy.
