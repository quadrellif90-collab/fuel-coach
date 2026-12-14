# Hosting a costo zero, tutto tuo

Questa guida risponde a una domanda sola: **dove far girare Fuel Coach senza
pagare niente e senza dipendere da un fornitore che decide per te.**

Oggi il sito sta su Render free + Supabase free + Resend free
([`SOLO-CLOUD.md`](SOLO-CLOUD.md)). Funziona, ma ha tre vincoli che prima o poi
si sentono:

| Vincolo di oggi | Perché pesa |
|---|---|
| Render free: 750 ore al mese per **un** servizio | un secondo ambiente (prova, staging) esce dal piano; nessun servizio di appoggio (database, coda) |
| Supabase free: il progetto si sospende per inattività | l'archivio è la cosa che non deve mai essere lenta al primo accesso |
| Resend free: solo l'indirizzo del titolare finché il dominio non è verificato | le email agli atleti non partono davvero (vedi [`SENZA-EMAIL.md`](SENZA-EMAIL.md)) |

La strada descritta qui li toglie tutti e tre, resta gratuita, e mette il codice
su un repository che è tuo. Non serve una workstation accesa: si amministra da
browser.

---

## 1. La scelta, in una tabella

| Pezzo | Cosa | Costo | Perché questo |
|---|---|---|---|
| Macchina | **Oracle Cloud Always Free · Ampere A1** | 0 €, per sempre | 4 OCPU e 24 GB di RAM distribuiti su più istanze (qui: **2 OCPU / 12 GB** su una sola, più che basta), 200 GB di disco, 10 TB di traffico al mese. È l'unico "always free" che non è una prova scaduta |
| Deploy | **Coolify** (self-hosted) | 0 € | costruisce il `Dockerfile` che il progetto ha già, fa i deploy da Git, gestisce TLS, variabili, log, backup. Un pannello solo invece di tre |
| Codice | **Forgejo** (self-hosted) | 0 € | repository Git tuo, su una macchina tua: nessun limite di collaboratori, nessun costo per i minuti di build, e niente email obbligatoria per gli account (vedi §6) |
| TLS | **Let's Encrypt** via Coolify/Traefik | 0 € | certificati automatici, rinnovo automatico |
| DNS | **Cloudflare free** | 0 € | DNS, proxy, e — importante — **Email Routing** gratuito per il dominio (§6) |
| Copie | **rclone** verso lo stesso Oracle Object Storage (10 GB free) | 0 € | la copia giornaliera esce dal server, come oggi fa Supabase Storage |
| Totale | | **0 €/mese** | |

Perché **non** le alternative che sembrano equivalenti:

- **Render free**: 750 ore/mese, un servizio, e i servizi free dormono se non
  c'è traffico. Va bene per la produzione attuale, non per due ambienti.
- **Fly.io / Railway / Koyeb free**: o sono crediti che finiscono, o richiedono
  una carta, o hanno già chiuso il piano gratuito.
- **Vercel / Netlify**: sono per siti statici e funzioni; qui c'è un processo
  Node con archivio, job periodici e file su disco. Ci starebbe solo
  riscrivendo l'archivio su un database esterno — cioè pagando quel database.
- **Supabase free da solo**: 500 MB, si sospende per inattività, e i backup
  automatici non ci sono. Sull'A1 l'archivio può restare su file come in locale,
  che è la modalità che il progetto già supporta e prova.

---

## 2. Cosa si crea, in ordine

Tempo stimato: **un'ora e mezza**, di cui venti minuti di attese.

### 2.1 L'istanza Oracle (20 minuti, di cui 15 di attesa)

1. Account su <https://cloud.oracle.com> nella region più vicina (per l'Italia:
   *Milan* o *Frankfurt*). Serve una carta per la verifica: l'**Always Free**
   non addebita, ma la carta serve a Oracle per identificarti.
2. **Compute → Instances → Create instance**:
   - *Image*: **Ubuntu 24.04** (aarch64).
   - *Shape*: **VM.Standard.A1.Flex**, **2 OCPU**, **12 GB** di memoria.
   - *Boot volume*: 100 GB (del 200 disponibili).
   - *Networking*: crea una VCN se non c'è; spunta **Assign a public IPv4 address**.
   - *SSH keys*: carica la tua chiave pubblica (o fai generare e **scarica la
     privata**: senza quella non entri più).
3. Attendi lo stato *Running*, annota l'**IP pubblico**.
4. **Networking → VCN → Security List → Add Ingress Rules**:
   - TCP **22** da `0.0.0.0/0` (o dal tuo IP, meglio)
   - TCP **80** e **443** da `0.0.0.0/0`

   Oracle ha due firewall: questa regola (rete) e `ufw`/`iptables` sulla
   macchina. Vanno aperte **entrambe**, altrimenti il sito non risponde e sembra
   un problema di Coolify.

> **Se l'A1 risulta esaurita** ("out of host capacity": succede, è la shape più
> richiesta): riprova in un'altra region, oppure in un'altra *availability
> domain*, oppure tenta più volte al giorno — la capacità si libera. In
> alternativa l'**Always Free AMD** (1/8 OCPU, 1 GB) basta per un sito come
> questo ma è lenta a costruire l'immagine: usala solo come ripiego.

### 2.2 La macchina pronta (15 minuti)

Da qui in poi, tutto via SSH:

```bash
ssh ubuntu@<IP>

# Aggiornamenti e strumenti base
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl git ufw fail2ban

# Firewall della macchina: solo SSH, HTTP, HTTPS
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

# Swap: 4 GB, così una build non porta via memoria al sito
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 2.3 Coolify (10 minuti)

```bash
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | sudo bash
```

Al termine stampa l'indirizzo del pannello (`http://<IP>:8000`). Aprilo, crea
l'account amministratore **subito** (chi arriva prima lo prende), poi:

1. **Settings → Instance domain**: metti `https://coolify.tuodominio.it` (vedi
   §2.5 per il DNS). Da quel momento il pannello ha TLS.
2. **Settings → Registration**: disattiva la registrazione.
3. **Servers → localhost → Validate**: deve dire *reachable*.

### 2.4 Forgejo (10 minuti)

Due strade; la prima è quella che consiglio.

**A. Dal catalogo di Coolify.** *Projects → + New → Docker Compose* vuoto, e
incolla:

```yaml
services:
  forgejo:
    image: codeberg.org/forgejo/forgejo:9
    restart: unless-stopped
    environment:
      - USER_UID=1000
      - USER_GID=1000
      - FORGEJO__server__ROOT_URL=https://git.tuodominio.it/
      - FORGEJO__server__SSH_DOMAIN=git.tuodominio.it
      - FORGEJO__service__DISABLE_REGISTRATION=true
      - FORGEJO__mailer__ENABLED=false
    volumes:
      - forgejo-data:/data
    ports:
      - "3001:3000"
      - "2222:22"
volumes:
  forgejo-data:
```

Poi in Coolify assegna al servizio il dominio `git.tuodominio.it` sulla porta
`3000`. Al primo avvio apri l'indirizzo e crea l'account amministratore.

**B. Con `docker compose` a mano**, se preferisci non far gestire il repository
a Coolify: stesso compose, in `/opt/forgejo/docker-compose.yml`, più un reverse
proxy. La strada A è meno lavoro.

Dentro Forgejo:

1. **+ → New migration → GitHub**, incolla
   `https://github.com/quadrellif90-collab/fuel-coach`. La migrazione porta
   storia, rami e tag, senza need di credenziali perché il repository è
   raggiungibile in lettura.
2. **Settings → Actions**: le Actions di Forgejo sono compatibili con i workflow
   GitHub, ma qui non servono (le prove girano nella build, vedi
   [`SOLO-CLOUD.md`](SOLO-CLOUD.md) §"Perché GitHub Actions non serve più").
3. Crea un **token di accesso** (*Settings → Applications*) con permesso di
   lettura del repository: servirà a Coolify per clonare.

### 2.5 DNS (5 minuti)

Su Cloudflare, per il dominio (es. `fuelcoach.it`):

| Nome | Tipo | Valore | Proxy |
|---|---|---|---|
| `@` | A | `<IP Oracle>` | **DNS only** (grigio) |
| `www` | CNAME | `fuelcoach.it` | DNS only |
| `coolify` | A | `<IP Oracle>` | DNS only |
| `git` | A | `<IP Oracle>` | DNS only |

Il proxy arancione di Cloudflare va **spento** su questi nomi: Coolify gestisce
lui i certificati con Let's Encrypt, e il proxy li complica (o li rompe). Lo
accenderai semmai dopo, con *Full (strict)*.

### 2.6 L'app (15 minuti)

In Coolify: **Projects → + New → Public Repository** (o *Private* con il token
Forgejo), repository `fuel-coach`, branch `main`, **Build pack: Dockerfile**.

Variabili d'ambiente, minime per partire:

```
NODE_ENV=production
DATA_DIR=/data
FC_SECRET_KEY=<64 caratteri casuali>
BACKUP_TOKEN=<32 caratteri casuali>
COACH_PASSWORD=<password iniziale del coach>
ADMIN_PASSWORD=<password iniziale dell'amministratore>
```

Genera i segreti **sulla macchina**, non a mano:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Poi:

- **Persistent Storage**: volume su `/data` (l'archivio). Senza questo, ogni
  deploy azzera l'archivio — è l'errore numero uno.
- **Domain**: `https://fuelcoach.it`, porta `3000`, *HTTPS* attivo.
- **Health check**: path `/healthz`, intervallo 30 s.
- **Deploy**.

### 2.7 Le copie fuori dal server (5 minuti)

L'archivio dentro un volume sullo stesso server protegge da un errore
dell'applicazione, non dalla perdita della macchina. Serve una copia fuori:

```bash
# rclone verso Oracle Object Storage (10 GB Always Free)
curl https://rclone.org/install.sh | sudo bash
rclone config   # nuovo remote "oracle", tipo "s3", provider "Other"
```

Poi un cron giornaliero alle 03:20 che chiama la rotta di copia già esistente e
porta il file su Object Storage:

```bash
# /etc/cron.d/fuel-coach-backup
20 3 * * * root curl -fsS -H "x-backup-token: $BACKUP_TOKEN" \
  https://fuelcoach.it/api/ops/backup -o /tmp/fc-backup.json && \
  rclone copy /tmp/fc-backup.json oracle:fuel-coach-backups/ && \
  rm -f /tmp/fc-backup.json
```

Il token va letto da un file con permessi `600`, non scritto nel cron.

---

## 3. Cosa cambia per chi usa l'app

Niente. Lo stesso archivio su file, le stesse rotte, lo stesso `Dockerfile`. Le
uniche differenze sono fuori dal codice:

| Prima (Render + Supabase) | Dopo (Oracle + Coolify) |
|---|---|
| archivio su Supabase | archivio su file nel volume `/data` (`DATA_DIR`) |
| copia giornaliera su Supabase Storage | copia giornaliera su Oracle Object Storage via rclone |
| deploy: push su GitHub | deploy: push su Forgejo (webhook a Coolify) |
| 750 ore/mese, un servizio | nessun limite di ore, più servizi possibili |

**La migrazione dei dati** è una sola operazione, già prevista dal prodotto:

1. sul sito vecchio: **Amministrazione → Backup → Esporta** *con* le credenziali
   (`?credentials=1`);
2. sul sito nuovo: **Amministrazione → Backup → Ripristina**, caricando il file.

Il ripristino di una copia con credenziali non azzera nessuna password
(F-012). Le sessioni aperte si chiudono: è normale, si rientra.

---

## 4. Manutenzione: quanto costa in tempo

| Quando | Cosa | Tempo |
|---|---|---|
| una volta | `sudo apt upgrade` sulla macchina | 5 min |
| una volta al mese | guardare lo spazio (`df -h`): l'archivio è 0,11 MB, i log crescono | 2 min |
| quando esce una versione | push su Forgejo → Coolify costruisce e pubblica da sola | 0 |
| se serve | ripristinare la copia: rotta di ripristino dal pannello | 5 min |
| ogni 90 giorni | Let's Encrypt rinnova da solo; controllare che il rinnovo sia verde in Coolify | 1 min |

Aggiornamenti di sicurezza automatici (facoltativo ma consigliato):

```bash
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

---

## 5. Se qualcosa non funziona

| Sintomo | Causa quasi sempre | Rimedio |
|---|---|---|
| Coolify non raggiungibile su `:8000` | firewall Oracle (Security List) chiuso | apri TCP 8000 temporaneamente, o usa solo l'IP con la regola giusta |
| Il sito dà *502* | il container non è partito: manca `DATA_DIR` o il volume | *Logs* del servizio in Coolify |
| Il sito perde i dati a ogni deploy | manca il volume persistente su `/data` | aggiungilo e rilancia; poi ripristina l'ultima copia |
| Il certificato non arriva | DNS ancora in propagazione, o proxy Cloudflare acceso | attendi 5 minuti, metti il nome in *DNS only* |
| `out of host capacity` alla creazione | A1 esaurita in quella region | altra region, altro dominio di disponibilità, o riprova più tardi |
| Build lentissima | 2 OCPU con swap: la build Node è single-thread | è lenta ma passa; in alternativa costruisci in locale e carica l'immagine |

---

## 6. Perché questo regge anche senza email

È il punto che rende la scelta diversa dalle altre: **niente, in questa pila,
obbliga ad avere un servizio email.**

- **Forgejo** non manda email se `FORGEJO__mailer__ENABLED=false`: gli account
  si creano dall'amministratore, non da un link di conferma.
- **Coolify** manda notifiche *se* configuri un canale (Telegram, Discord,
  Slack): nessuno è obbligatorio.
- **L'app** non usa l'email per entrare: le credenziali sono nell'archivio, e il
  recupero dell'amministratore passa da `BACKUP_TOKEN` (`x-backup-token`), non
  da un link.

Il piano per togliere l'email anche dalle comunicazioni agli atleti sta in
[`SENZA-EMAIL.md`](SENZA-EMAIL.md).

---

## 7. Quello che questa guida non promette

- **Non è "zero manutenzione".** Una macchina tua la aggiorni tu. In cambio non
  hai limiti di ore, di servizi, di collaboratori e di minuti di build.
- **Non è alta disponibilità.** Una macchina sola vuol dire un guasto solo. Le
  copie giornaliere su Object Storage sono la rete di sicurezza; un secondo nodo
  Oracle A1 (avanzano 2 OCPU e 12 GB) può fare da standby, ma non è automatico.
- **Non è più semplice di Render.** Render è un push e basta; qui c'è un pannello
  da imparare una volta. Il vantaggio si vede dal secondo ambiente in poi.
- **La build è più lenta** di quella di Render (macchina condivisa, 2 OCPU).
  Circa 4–6 minuti contro 2. Se diventa un fastidio, si costruisce l'immagine in
  locale e si carica nel registry di Coolify.
