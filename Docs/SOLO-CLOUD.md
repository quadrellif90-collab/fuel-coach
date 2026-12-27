# Solo cloud, a costo zero, senza workstation

Come è impostato tutto con **quattro account** e nessuna macchina da tenere accesa
o da amministrare. Aggiornato con la versione 5.66.2.

> **Due strade, entrambe a costo zero.** Questa pagina descrive la pila attuale
> (Render + Supabase + Resend): è la più semplice, un push e basta. Se i limiti
> del piano gratuito di Render (750 ore per un solo servizio) o la sospensione
> di Supabase per inattività diventano stretti, la via alternativa è
> [HOSTING-GRATIS.md](HOSTING-GRATIS.md): Oracle Always Free + Coolify + Forgejo,
> una macchina tua, nessun limite di ore e nessun servizio obbligatorio.
> Per togliere la dipendenza dalle email vedi [SENZA-EMAIL.md](SENZA-EMAIL.md).

| Account | Cosa fa | Cosa configuri (una volta) |
|---|---|---|
| **GitHub** | solo il codice: repository privato | niente; si pusha dall'app |
| **Render** | costruisce l'immagine, esegue i controlli e le prove, tiene il servizio, l'HTTPS e il health check | le variabili d'ambiente |
| **Supabase** | archivio (stato dell'app), storico delle copie e Storage (allegati e copie giornaliere) | URL e chiave di servizio |
| **Resend** (facoltativo) | email di password e recupero | chiave e mittente; senza, il prodotto funziona lo stesso |

Nessun altro servizio: niente GitHub Actions, niente pinger, niente runner,
niente macchina di chi sviluppa.

## Lo spazio: chi cresce davvero

Misurato il 04/12/2026 sull'installazione in servizio.

| Dove | Cosa ci sta | Quanto |
|---|---|---|
| **Render** | niente copie: in produzione lo stato sta su Supabase e gli allegati nello Storage. Il file `data/state.json` si usa solo quando Supabase non è configurato | memoria del servizio 94–97 MB di 512 MB; disco irrilevante |
| **Supabase — database** (piano Free, 500 MB) | `fuel_state` (una riga, tutto lo stato) e `fuel_state_history` (le copie orarie) | archivio **0,12 MB**; 50 copie in sette giorni; con il tetto di 200 copie il caso peggiore è **~24 MB** |
| **Supabase — Storage** (piano Free, 1 GB) | `fuel-backups` (copia giornaliera compressa) e `fuel-attachments` (referti, max 6 MB a file) | 30 copie giornaliere da ~20 KB ≈ **0,6 MB** |
| **GitHub** | il repository | nessun artefatto: le Actions non girano |

Quindi: **i backup non consumano niente su Render** e su Supabase occupano pochi
megabyte, non centinaia. A riempire l'archivio sarebbero state due cose, ed
entrambe sono state chiuse: la conservazione in giorni senza tetto (se lo stato
cresce, 90 giorni di copie crescono con lui) e un caricamento che fallisce per
spazio senza liberarne.

## Perché GitHub Actions non serve più

Il `Dockerfile` ha un passaggio `prova`: la build esegue `npm run check`,
la scansione dei segreti, la suite Node con la soglia di copertura e la prova di
ripristino **prima** di costruire l'immagine pubblicata. Un push che rompe
qualcosa non arriva in produzione, e Render mostra il nome del controllo caduto.
Le prove browser (`test/browser/ci/`) restano fuori: sarebbero un altro paio di
minuti di build e non servono a ogni deploy.

Quindi:

- **push** → build (controlli e prove, ~2 minuti) → deploy → `/healthz`;
- se un controllo cade, la produzione resta sulla versione precedente (nessun
  disservizio) e il log della build dice quale;
- la CI gira a ogni push su `main` e sui rami `agent/**`; dal consolidamento
  Fase 1 partono da soli anche `backup.yml` (ogni giorno) e
  `monitor-external.yml` (ogni 15 minuti). Gli altri workflow restano avviabili
  a mano da Actions → Run workflow;
- **Dependabot è stato tolto**: senza una CI da tenere aggiornata, le sue
  proposte settimanali facevano solo partire altre corse.

Restano avviabili a mano: `provenance.yml` per rigenerare `PROVENANCE.txt`,
`roadmap.yml` per allineare le caselle, `reset-passwords.yml` per il recupero
della password dell'amministratore, `cleanup-branches.yml` per i branch vecchi.

## La sveglia: già accesa

Il health check di Render interroga `/readyz` **ogni pochi secondi** (misurato:
102 chiamate in 7 minuti, una ogni ~4 secondi). Quella chiamata sveglia il lavoro
periodico (`wakeScheduledWork`), quindi il servizio non si sospende e i
promemoria partono puntuali. Non serve un pinger e `keepalive.yml` è solo una
seconda sveglia.

## Le copie di sicurezza, oggi

| Copia | Dove | Ogni quanto | Come si ripristina |
|---|---|---|---|
| **Storico nel database** | `fuel_state_history` | al massimo una all'ora, 14 giorni, **tetto 200 copie** | Amministrazione → Backup → *Ripristina* |
| **Copia giornaliera fuori dal database** | Storage del progetto, bucket privato `fuel-backups`, compressa e senza sessioni | una al giorno, 30 giorni | Amministrazione → Backup → *Ripristina* (riga del giorno) |
| **Artefatto cifrato indipendente** | GitHub Actions, artefatto del workflow `Backup dati` (AES-256-GCM) | ogni giorno alle 02:17 UTC, 30 giorni | scaricare e verificare l'artefatto, decifrare con `scripts/backup-artifact.js`, ripristinare in isolamento |
| **Esportazione** | il tuo dispositivo, quando vuoi | a mano | Amministrazione → Esporta |

La copia giornaliera la scrive **il servizio**, nel lavoro periodico: non
dipende da un job esterno che può essere fermo senza che nessuno lo sappia, ed è
quella che alimenta la ricevuta letta da `/opsz`. Se lo spazio finisce, il
server elimina prima le copie più vecchie e riprova: il salvataggio dei dati non
si ferma mai per colpa delle copie.

L'**esportazione** è l'unico file che esce dal servizio, e non porta le
credenziali degli atleti: ripristinarla rigenera la password di ognuno, quindi il
ripristino la rifiuta con `409 credentials-missing` finché non si dice
`resetCredentials: true` — e in quel caso la risposta dice quanti accessi ha
azzerato. Per una copia che si ripristina senza toccare nessuno, si esporta con
`?credentials=1` (o si usa lo storico e la copia giornaliera, che le credenziali
le portano dentro, sigillate).

## Il recupero password

`ADMIN_PASSWORD` su Render **non** reimposta la password: la variabile non viene
letta, perché la password dell'amministratore è un hash nell'archivio. La via vera:

1. GitHub → Actions → *Reimposta password* → **Run workflow** (si avvia a mano);
2. il servizio genera un link monouso di trenta minuti e lo manda per email
   (`RECOVERY_EMAIL`, o il mittente configurato): la mail **non contiene la
   password**, solo il link;
3. apri il link, scegli la password nuova, salva: le sessioni si chiudono.

I dati non vengono toccati: cambia solo la credenziale con cui si entra.
`COACH_PASSWORD` e `ADMIN_PASSWORD` su Render restano **inerti**: si possono
lasciare o togliere senza conseguenze.

## Cosa resta da fare, e quanto spesso

| Quando | Cosa | Dove |
|---|---|---|
| alla consegna | gli account dello staff si creano dal pannello **Staff**, ognuno con la sua password; ognuno mette la propria chiave AI | app, Integrazioni |
| ogni deploy | niente: il push basta, controlli e prove girano nella build | app |
| non serve | storico e copia giornaliera si aggiornano da soli | automatico |
| facoltativo | *Esporta*, per una copia staccata anche da Supabase | Amministrazione |
| se serve | password dimenticata: variabile su Render e redeploy | Render → Environment |

## Limiti del piano gratuito (verificati)

- **Render free**: il servizio è tenuto acceso dal health check di Render, che
  chiama `/readyz` una volta ogni ~4 secondi: non si sospende. Le build sono
  gratuite. **Attenzione alle ore**: sono 750 al mese e un servizio acceso tutto
  il mese ne consuma ~730–744: **un solo servizio**, altrimenti si esce dal
  piano. È il limite più stretto di tutti.
- **Supabase free**: database 500 MB, Storage 1 GB, e il progetto si sospende
  dopo un periodo di inattività; le scritture dell'app e le sonde lo tengono
  sveglio. Nessun backup automatico del fornitore e nessun ripristino a un
  istante: le copie sono quelle dell'app.
- **Resend free**: 100 email al giorno, 3.000 al mese.
- **GitHub free**: repository privati; le Actions sono bloccate da un problema di
  fatturazione e non si usano più.

## Cosa non c'è più, detto chiaro

- La **copia presso un altro fornitore**: era l'artefatto cifrato del workflow di
  GitHub, e senza Actions non esiste. La copia giornaliera nello Storage è
  separata dal database, ma resta nello stesso progetto Supabase: protegge da un
  errore sull'archivio, non dalla perdita del progetto. Per quella serve
  un'esportazione che porti via un file, ogni tanto.
- I **test browser** non girano nella build: la resa visiva va guardata con Run.
- La **prova di ripristino** non è più legata a un artefatto esterno: gira da
  sola ogni sei giorni sullo storico nel database e si può ripetere dal pannello.
