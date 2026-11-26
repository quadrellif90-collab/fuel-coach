# Registro di lavoro — inviti per gli atleti (3.6.0)

Ultimo aggiornamento: sessione di sviluppo della feature "inviti".
Questo file serve a **riprendere il lavoro da un altro modello o da un altro
computer**: contiene lo stato, le decisioni prese e i comandi per continuare.

---

## Stato attuale (3.7.0)

- `feature/inviti-atleti` è stato unito in `main` e pubblicato: gli inviti sono
  in produzione (3.6.0).
- Su `main` è partito il primo sprint della revisione del diario (3.7.0):
  sei pasti canonici, dose modificabile con revisione, USDA fuori dalla ricerca,
  migrazione reversibile delle voci USDA, lista spesa fuori dal menu coach.
- Il resto del programma (training OAuth, salute, comunicazioni, calendario,
  PWA offline, push) **non è ancora iniziato**: richiede credenziali dei
  provider, un backend push e una revisione del modello dati.

---

## Dove siamo

| Voce | Valore |
|---|---|
| Branch di lavoro | `feature/inviti-atleti` |
| Base | `main` a `37df470` (3.5.3), CI verde |
| Versione in sviluppo | **3.6.0** |
| Stato | implementazione completa, da pubblicare e unire in `main` |

Il branch **non** è ancora unito a `main`: prima si controlla il preview e la
CI sul branch, poi si fa il merge e il deploy (che su Render parte da solo con
il push su `main`).

## Come riprendere su un altro computer

```bash
git clone https://github.com/quadrellif90-collab/fuel-coach.git
cd fuel-coach
git switch feature/inviti-atleti      # se il branch esiste già sul remoto
npm test                              # Node 20+
npm run check                         # controllo sintassi di tutti i file
```

Per provarlo in locale senza Supabase:

```bash
DATA_DIR=./data-dev PORT=8080 node server.js
# poi apri http://localhost:8080
```

Il primo avvio crea un archivio dimostrativo con 21 atleti, schemi e ricette.
L'utente `coach` ha la password iniziale `coach2026`; per l'amministratore la
password si sceglie al primo accesso.

---

## Cosa è stato fatto in questa sessione

### Decisioni prese con l'utente

- Gli **atleti dimostrativi restano** (nessuna modalità archivio vuoto).
- Le **password degli atleti restano visibili al coach** in Utenti: l'invito non
  le nasconde, evita solo che il coach debba inventarle e comunicarle.
- La feature va sviluppata **su un branch separato**, provata, e solo dopo unita
  e pubblicata su Render.

### File nuovi

| File | Cosa contiene |
|---|---|
| `invites.js` | token casuale (32 byte), impronta SHA-256, creazione, stato (`valid`/`used`/`expired`/`revoked`), ricerca per token, pulizia, vista pubblica senza impronta. Nessuna dipendenza. |
| `test/invites.test.js` | 8 test sul modulo: unicità del token, hash non reversibile, limiti di durata, ciclo di vita, ricerca, pulizia, vista pubblica. |
| `extras-invites.js` | lato coach: pulsante **Invito**, modale con invio per email/Telegram/WhatsApp, link con copia, elenco inviti e revoca. Lato pubblico: schermata a cui arriva il link `?invito=…` per scegliere la password. |
| `WORKLOG.md` | questo file. |

### File modificati

| File | Modifica |
|---|---|
| `server.js` | `invites: []` nello stato; rotta pubblica `GET`/`POST /api/invite/:token` **prima** del controllo di sessione; rotte staff `POST /api/invites`, `GET /api/invites`, `POST /api/invites/revoke`; `revokeInvitesFor()` richiamata al cambio password (coach, admin, atleta); gli inviti vengono filtrati quando un atleta viene eliminato, azzerati dopo un ripristino e rimossi da `sanitizeStateForClient` e dall'export; rotta statica per `extras-invites.js`; versione 3.6.0. |
| `migrations.js` | normalizzazione additiva: `state.invites = []` se manca (nessun cambio di versione dello schema). |
| `index.html` | `div#invitePanel` nella schermata di accesso e `<script src="extras-invites.js">`. |
| `app.js` | pulsante **Invito** nella testata dell'atleta. |
| `Dockerfile`, `.github/workflows/ci.yml`, `package.json` | i nuovi file entrano nell'immagine, nel controllo sintassi e in `npm run check`. |
| `sw.js` | cache `v3.6.0`, `extras-invites.js` tra gli asset. |
| `README.md`, `ADMIN.md`, `SECURITY.md`, `PRIVACY.md`, `CHANGELOG.md` | documentazione della feature. |

---

## Come funziona (per chi riprende)

1. Il coach apre l'atleta → **Invito** → eventualmente spunta i canali → **Genera il link**.
2. Il server crea un invito con token casuale, salva **solo** `tokenHash`, e
   restituisce l'URL `https://<sito>/?invito=<token>` (e lo invia, se richiesto,
   con `channels.deliver`).
3. L'atleta apre il link: la pagina pubblica chiama `GET /api/invite/<token>`,
   riceve nome, nome utente e scadenza, e mostra il modulo password.
4. `POST /api/invite/<token>` imposta `state.auth[athleteId].code`, marca
   l'invito come usato, revoca gli altri inviti dello stesso atleta e registra
   l'azione nel registro.
5. Se il coach cambia la password o elimina l'atleta, gli inviti aperti vengono
   revocati.

Regole: 72 ore di validità (min 1, max 168), password 8–64 caratteri, massimo
10 tentativi per invito, un solo uso.

---

## Cosa resta da fare (in ordine)

- [ ] `publish_preview` (controllo di build) — se fallisce, leggere l'errore e correggere.
- [ ] Commit e push del branch `feature/inviti-atleti`.
- [ ] Attendere la CI sul branch (sintassi, test, segreti).
- [ ] Verifica manuale nel preview: generare un invito, aprire il link, scegliere la password, entrare.
- [ ] Merge in `main` e push (Render ricostruisce da solo).
- [ ] Controllare `https://fuel-coach.onrender.com/api/login-info` → `"version":"3.6.0"`.
- [ ] Prova reale sul sito: invito per un atleta vero e accesso.

### Idee rimaste dal documento di revisione (non implementate)

In ordine di valore: endpoint pubblico `/api/ping` per il monitoraggio,
revoca sessioni all'eliminazione dell'atleta (in parte coperta dagli inviti),
tetto ai messaggi, `revoke` dei grant anon/authenticated su Supabase, test HTTP
delle rotte, split di `server.js`/`app.js`, barcode dalla fotocamera, Web Push,
2FA per l'admin.

---

## Note tecniche e trappole

- Le rotte `/api/invite/...` devono stare **prima** di `if (!sess) return 401`
  in `server.js`, altrimenti il link pubblico non funziona.
- `/api/invites...` (plurale) è riservato a coach/amministratore e sta **dopo**
  il controllo di sessione; il test `!/^\/api\/invites/` separa i due prefissi.
- `state.invites` non viene mai inviato al browser né esportato; il client lo
  legge solo dall'endpoint dedicato.
- Non usare `Object.assign` con il token dentro lo stato: il token vive solo
  nella risposta HTTP della creazione.
- Il servizio su Render Free dorme dopo 15 minuti: la prima apertura del link
  può richiedere 10–60 secondi.

## Comandi utili

```bash
npm test                                   # tutti i test
npm run check                              # sintassi di tutti i file
node --test test/invites.test.js           # solo gli inviti
git push -u origin feature/inviti-atleti   # se il branch non è ancora sul remoto
```
