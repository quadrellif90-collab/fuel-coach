# Difetti trovati — il registro

Ogni difetto che il controllo a tappeto trova entra qui **prima** di essere
corretto: un sospetto che resta in chat è un sospetto perso. Il metodo e le
persone che li hanno incontrati stanno in [`audit/PLAN.md`](PLAN.md), lo stato
dei fronti in [`audit/STATE.md`](STATE.md).

## Gravità

| Gravità | Cosa significa |
|---|---|
| `S1` | blocca un uso reale, perde dati, espone dati sanitari o segreti, o permette di fare il lavoro di un altro ruolo |
| `S2` | un esito sbagliato (un numero, un divieto, un codice d'errore) che l'utente crede giusto |
| `S3` | attrito, testo, documento, etichetta |

## Stato

| Stato | Cosa significa |
|---|---|
| `aperto` | il difetto c'è ancora, oppure la correzione non è stata fatta |
| `corretto` | corretto **e** tenuto chiuso da una prova: il rilascio è scritto |
| `corretto senza prova` | il codice è cambiato ma nessuna prova lo tiene chiuso: è debito, e si paga |

## I difetti

Quattro funzioni, dieci colonne. `Prova` si scrive `file · «il caso»` (formato in
`PLAN.md` §10); per una verifica a mano, `manuale · P10 · …` con la data.

| ID | Gravità | Fronte | Persona | Sintomo | Causa | Correzione | Prova | Rilascio | Stato |
|---|---|---|---|---|---|---|---|---|---|
| F-001 | S1 | A1 | P6 | Dopo un riavvio l’accesso di un atleta creato da un invito aveva una password che nessuno conosceva | `rebuildAuth` generava una password per un accesso che nessuno aveva ancora impostato | L’accesso resta senza password finché il link non la fa scegliere; il tipo dell’invito vale più della password | test/invite-profile.test.js · «nessuna password prima del link» | 5.64.102 | corretto |
| F-002 | S2 | A5 | P7 | Un altro atleta scopriva che una seduta esistente è una gara | Il file ZWO controllava il tipo prima di chi lo chiede, e l’errore rivelava l’esistenza del dato | Prima la proprietà, poi il tipo: `403` prima di `400` | test/workflows.test.js · «la gara di un altro atleta non si scarica: nemmeno il suo tipo si legge» | 5.64.102 | corretto |
| F-003 | S2 | A1 | P6 | Un link di sola password accettava `name` e rinominava la persona | La rotta leggeva il nome senza guardare il tipo di invito | Il nome si accetta solo dove la pagina lo chiede, cioè nel link di creazione | test/invite-profile.test.js · «il nome resta quello che l’atleta aveva» | 5.64.102 | corretto |
| F-004 | S3 | A5 | P3 | Senza la chiave Intervals.icu una gara rispondeva «manca la chiave» | La chiave si controllava prima della seduta | La seduta si controlla prima: `workout-not-usable` | test/workflows.test.js · «il motivo è la seduta, non la chiave» | 5.64.102 | corretto |
| F-005 | S3 | A9 | P3 | Dopo «Invita atleta» la lista Atleti restava ferma finché non si ricaricava la pagina | La risposta non portava l’atleta creato e il client non lo aggiungeva | La risposta porta l’atleta creato con il suo nome; il client lo aggiunge subito | — | 5.64.102 | corretto senza prova |
| F-006 | S3 | A12 | P10 | `.env.example` cita un ambiente di sviluppo che chi compra non ha | Testo di sviluppo rimasto in un file che finisce nella consegna | Togliere il riferimento e lasciare solo Render e il file locale | — | — | aperto |

## Come si aggiunge un difetto

1. **Prima di correggerlo**: la riga si scrive con sintomo, causa probabile e
   gravità provvisoria, stato `aperto`. Se il fronte non era in lavorazione, si
   corregge la gravità quando si capisce meglio — non si cancella.
2. **Sintomo prima della causa**: chi lo legge deve poterlo riconoscere
   dall’esterno («il pulsante non fa niente»), non dalla riga di codice.
3. **La correzione si scrive come una regola**, non come un elenco di modifiche:
   «prima la proprietà, poi il tipo» è una regola che vale anche altrove.
4. **Chiusura**: stato `corretto`, prova e rilascio. Se la prova non c’è, è
   `corretto senza prova` e resta visibile nel conteggio: è la prima cosa da
   pagare, e non si finge.
5. Un difetto che non è di questo programma (un limite del piano gratuito di
   Render, per esempio) non entra qui: sta in `Docs/ADMIN.md`, § limiti noti.
