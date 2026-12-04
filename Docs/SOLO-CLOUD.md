# Solo cloud, a costo zero, senza workstation

Come è impostato tutto con **quattro account** e nessuna macchina da tenere accesa
o da amministrare. Aggiornato con la versione 4.44.54.

| Account | Cosa fa | Cosa configuri (una volta) |
|---|---|---|
| **GitHub** | solo il codice: repository privato | niente; si pusha dall'app |
| **Render** | costruisce l'immagine, esegue i controlli e le prove, tiene il servizio, l'HTTPS e il health check | le variabili d'ambiente |
| **Supabase** | archivio (stato dell'app) | URL e chiave di servizio |
| **Resend** | email di password e recupero | chiave e mittente |

Nessun altro servizio: niente GitHub Actions, niente pinger, niente runner,
niente macchina di chi sviluppa.

## Perché GitHub Actions non serve più

Il `Dockerfile` ha un passaggio `prova`: la build esegue `npm run check` e la
suite Node **prima** di costruire l'immagine pubblicata. Un push che rompe
qualcosa non arriva in produzione, e Render mostra il nome del controllo caduto.
Le prove browser (`test/browser/ci/`) restano fuori: sarebbero un altro paio di
minuti di build e non servono a ogni deploy.

Quindi:

- **push** → build (controlli e prove, ~2 minuti) → deploy → `/healthz`;
- se un controllo cade, la produzione resta sulla versione precedente (nessun
  disservizio) e il log della build dice quale;
- i workflow in `.github/workflows/` diventano facoltativi: `keepalive.yml`,
  `backup.yml` e `reset-passwords.yml` si possono togliere quando hai fatto i
  passi qui sotto.

## La sveglia: già accesa

Il health check di Render interroga `/readyz` **ogni pochi secondi** (misurato:
6.221 chiamate in 438 minuti, una ogni ~4 secondi). Quella chiamata sveglia il
lavoro periodico (`wakeScheduledWork`), quindi il servizio non si sospende e i
promemoria partono puntuali. Non serve un pinger e `keepalive.yml` è solo una
seconda sveglia: si può togliere senza perdere niente.

## Il backup senza macchina

- **Nell'archivio** (Supabase): lo storico delle copie resta e si vede in
  Amministrazione → Backup, con la data dell'ultima copia.
- **Fuori sede**: il workflow `backup.yml` cifra la copia e la mette in un
  artefatto di GitHub, ma gira su Actions. Senza Actions quella copia non c'è più.
- **Al suo posto**: Amministrazione → *Scarica tutto* una volta al mese, e il file
  si conserva dove vuoi (iCloud, una chiavetta, un'altra casella). È manuale, ma
  non richiede nessuna macchina.

## Il recupero password senza Actions

Se la password dell'amministratore si perde, il workflow `reset-passwords.yml`
non può girare. La via senza macchina:

1. Render → il servizio → **Environment**;
2. cambia `ADMIN_PASSWORD` (o `COACH_PASSWORD`) con una password nuova;
3. **Save changes**: Render ricostruisce e riparte;
4. entra con la password nuova e cambiala dal pannello.

I dati non vengono toccati: cambia solo la credenziale con cui si entra.

## Cosa resta da fare, e quanto spesso

| Quando | Cosa | Dove |
|---|---|---|
| alla consegna | gli account dello staff si creano dal pannello **Staff**, ognuno con la sua password; ognuno mette la propria chiave AI | app, Integrazioni |
| ogni deploy | niente: il push basta | app |
| una volta al mese | *Scarica tutto* e conserva il file | Amministrazione → Backup |
| se serve | password dimenticata: variabile su Render e redeploy | Render → Environment |

## Limiti del piano gratuito (verificati)

- **Render free**: il servizio si sospende dopo ~15 minuti di inattività, ma il
  suo health check lo risveglia; il primo accesso dopo la pausa può attendere
  10–60 secondi. Le build sono gratuite.
- **Supabase free**: il progetto si sospende dopo un periodo di inattività; le
  scritture dell'app e le sonde lo tengono sveglio.
- **Resend free**: 100 email al giorno, 3.000 al mese.
- **GitHub free**: repository privati illimitati; le Actions non si usano più.

## Cosa si perde, detto chiaro

- La **prova di ripristino cifrata automatica** del workflow di backup: senza
  Actions non c'è. Resta lo storico nell'archivio e la copia manuale mensile.
- I **test browser** non girano nella build: la resa visiva va guardata con Run
  sull'app in primo piano, o aggiungendo Playwright al passaggio `prova` (circa
  +2 minuti di build, +400 MB nel passaggio, non nell'immagine).
- Le **Actions** come rete di sicurezza: sostituite dal passaggio `prova`, che
  però non copre i test browser e non conserva artefatti.
