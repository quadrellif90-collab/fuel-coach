# Consegna al cliente — il pacchetto per la vendita

> Confronto fra installazione dedicata, SaaS multi-tenant e licenza, e
> decisioni da prendere prima di vendere:
> [MODELLO-DISTRIBUZIONE.md](MODELLO-DISTRIBUZIONE.md).

Cosa riceve chi compra Fuel Coach, in che ordine lo mette in piedi, cosa deve fare
lui e cosa **non** è compreso. Prima di consegnare, il controllo del pacchetto:

```
node scripts/package.js
```

Legge il [Dockerfile](../Dockerfile) per sapere quali file entrano nell'immagine,
confronta versione e schema, guarda le guide e cerca chiavi scritte in chiaro; se
qualcosa manca esce con `1` e dice che cosa, invece di lasciare consegnare un
pacchetto incompleto. Scrive `PACCHETTO.txt` con l'elenco di ciò che il cliente
riceve: quello è il foglio da allegare alla consegna.

---

## 1. Cosa riceve

| Voce | Cosa è |
|---|---|
| Programma | il repository completo: `server.js`, l'interfaccia, i moduli, le prove, l'immagine Docker |
| Dati dimostrativi | **20 atleti** (alcuni con la settimana già compilata), **221 alimenti**, **7 schemi**; nascono da soli su un archivio nuovo (`data.js`), e `POST /api/reset` li rimette cancellando il resto |
| Archivio | un progetto **Supabase suo** (piano Free: un documento JSON, 500 MB); lo schema è `supabase/schema.sql` |
| Servizio | un servizio **Render suo** (o un altro host con Docker), con il suo indirizzo |
| Guide | `README`, `Docs/GUIDA-COACH.md`, `Docs/ADMIN.md`, `Docs/RUNBOOK.md`, `Docs/API.md` |
| Licenza | `LICENSE` proprietaria: il cliente usa il programma, non lo rivende né lo distribuisce |
| Aggiornamenti | i deploy arrivano dal repository: `git push` sul suo `main` |

Il programma non ha dipendenze esterne: bastano Node 20 o successivo e l'immagine
(`Dockerfile`) che contiene già la sintassi controllata (`npm run check`).

## 2. Cosa fa il cliente, in ordine (mezz'ora)

1. **Crea il progetto Supabase** e apre *SQL Editor*: incolla `supabase/schema.sql` e
   premi *Run*. Servono le due tabelle `fuel_state` e `fuel_state_history`.
2. **Crea il servizio** dallo stesso repository, con il `Dockerfile`. L'indirizzo
   pubblico serve alla posta e ai bot (Telegram, WhatsApp) e alla sveglia.
3. **Imposta le variabili** del servizio (tabella al capitolo 4). Il minimo per
   partire: `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `FC_SECRET_KEY` (64 caratteri
   esadecimali) e `ADMIN_PASSWORD`.
4. **Registra il primo accesso**: l'amministratore entra con `ADMIN_USER` e la password
   scelta. Se non l'ha impostata, l'ha generata il server al primo avvio e si legge una
   sola volta nei log del servizio.
5. **Crea gli account dello staff** dal pannello **Staff**: coach, nutrizionisti e
   nutricoach, con nome, utente e ruolo. La password iniziale si legge una volta e si
   consegna a voce.
6. **Ogni persona accende il proprio assistente** nel **proprio profilo**
   (staff: *Altro → Il mio profilo*; atleta: scheda *Profilo*): *Collega il tuo
   account* → **Collega OpenRouter** (si entra nel proprio account e si torna
   all'app, senza incollare chiavi), oppure «La tua chiave del fornitore» (OpenAI o
   un servizio compatibile con `/chat/completions`). In entrambi i casi la chiave
   resta sigillata sul suo account: nessuno legge quella di un altro, e
   l'amministratore vede soltanto se è stata collegata.
7. **Prova il ciclo**: lo staff invita un atleta nuovo (**Atleti → Invita atleta**),
   lui apre il link, scrive il nome e sceglie la password; poi registra un pasto e
   un check-in, il coach legge i conti del giorno e approva una proposta
   dell'assistente, e manda una seduta del calendario a Intervals.icu (se
   l'atleta ha collegato la chiave personale).
8. **Accende i canali che servono**: posta (Resend), Telegram (bot), WhatsApp — sono
   facoltativi e si configurano da **Canali**.

## 3. Cosa fa l'amministratore dopo, ogni tanto

| Quando | Cosa |
|---|---|
| A ogni deploy | **Panoramica**: versione attesa, archivio Supabase, nessun errore; poi **Integrità** |
| Ogni settimana | **Sessioni** (chi è collegato), **Registro** (azioni strane) |
| Ogni mese | esporta un JSON, verifica che il backup GitHub produca l'artefatto, svuota le sessioni vecchie |
| Ogni 3 mesi | cambia la password dell'amministratore, ruota `FC_SECRET_KEY`, controlla lo spazio Supabase |

Dettagli in [ADMIN.md](ADMIN.md) e [RUNBOOK.md](RUNBOOK.md).

## 4. Variabili del servizio

| Variabile | A cosa serve | Obbligatoria |
|---|---|---|
| `SUPABASE_URL` | indirizzo del progetto Supabase | **sì**, per l'archivio condiviso |
| `SUPABASE_SERVICE_KEY` | chiave `service_role`, solo lato server | **sì**, per l'archivio condiviso |
| `FC_SECRET_KEY` | cifratura dei segreti a riposo (64 esadecimali) | **sì**: senza, le chiavi non si salvano |
| `ADMIN_USER`, `ADMIN_PASSWORD` | primo accesso dell'amministratore | consigliata |
| `PUBLIC_BASE_URL` | indirizzo pubblico per la posta e i bot | consigliata per l'invio |
| `RESEND_API_KEY`, `EMAIL_FROM` | invio email facoltativo | no |
| `BACKUP_TOKEN`, `CRON_SECRET` | copia di sicurezza e sveglia | consigliata |
| `COACH_USER`, `COACH_PASSWORD` | solo collaudo: l'accesso coach lo crea l'amministratore dal pannello Staff | no |
| `TELEGRAM_*`, `WHATSAPP_*` | canali esterni facoltativi | no |
| `STRAVA_*`, `POLAR_*`, `COROS_*`, `GARMIN_API_KEY` | servizi di allenamento dell'atleta | no |
| `USDA_API_KEY` | ricerca alimenti (senza, si usa `DEMO_KEY`) | no |

La chiave AI **non sta qui**: è della persona e si inserisce dall'app. `DATA_DIR` vale
solo senza Supabase, per un archivio a file che si perde al riavvio.

## 5. Cosa non è compreso

- **Pagamenti, fatture e ricevute**: nel programma non c'è nessun abbonamento.
- **Supporto**: indirizzo e tempo di risposta vanno concordati per iscritto.
- **DPIA e registro dei trattamenti**: sono del titolare (il cliente) e restano suoi.
  Bozza tecnica di input in [DPIA-REGISTRO-TRATTAMENTI.md](DPIA-REGISTRO-TRATTAMENTI.md):
  non è una DPIA né una certificazione di conformità. Vedi [PRIVACY.md](../PRIVACY.md)
  e [COMMERCIAL.md](COMMERCIAL.md).
- **Dominio verificato su Resend**: senza, l'invio arriva solo all'indirizzo del titolare.
- **Istanza sempre accesa e monitoraggio**: il piano gratuito di Render dorme dopo 15
  minuti di inattività; per promemoria e gara serve un'istanza sempre accesa.

## 6. Checklist di consegna

- [ ] `node scripts/package.js` esce con `0` e `PACCHETTO.txt` dice «completo»
- [ ] `PROVENANCE.txt` rigenerato (`node scripts/provenance.js`) e incluso
- [ ] nessuna chiave o password scritta nel repository (il controllo lo dice)
- [ ] `LICENSE`, `PRIVACY.md` e `SECURITY.md` consegnati e letti dal cliente
- [ ] data di consegna e nome del responsabile della messa in servizio scritti nel
      [WORKLOG](../WORKLOG.md)
