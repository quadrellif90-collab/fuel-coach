# API per le automazioni — Fuel Coach

Le automazioni che non passano dal browser (Health Auto Export, IFTTT, uno script
personale) scrivono nel diario con un **token personale**, senza accedere come
l'atleta.

## Autenticazione

1. L'atleta apre **Diario → Token per automazioni → Genera**.
2. Il token completo si vede **una volta sola**, subito dopo averlo generato.
   Nell'archivio ne resta solo l'impronta SHA-256: chi legge l'archivio non può
   ricavarlo. «Rigenera» revoca il precedente.
3. Ogni richiesta porta il token nell'header:

```
Authorization: Bearer <token>
```

Non si usa il cookie di sessione, e il token non si scrive mai in un file del
repository.

I token di questo tipo si possono revocare subito dal riquadro «Token per
automazioni»: da quel momento la richiesta risponde `401`.

## `POST /api/ingest`

Corpo JSON. Tutti i campi sono facoltativi; una voce non valida si scarta e non
ferma le altre.

### Voci del diario — `entries` (massimo 200 per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `kcal` | sì | un numero ≥ 0; senza, la voce si scarta |
| `date` | no | `AAAA-MM-GG`; se manca o non è valida si usa oggi |
| `meal` | no | nome del pasto; quello che non è canonico resta com'è, al massimo 40 caratteri |
| `foodName` oppure `name` | no | al massimo 120 caratteri, «Voce esterna» se manca |
| `grams` | no | numero o assente |
| `p`, `c`, `fat` | no | grammi, arrotondati a 0,1 |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |

Le voci conservate sono al massimo **2000**: oltre, le più vecchie escono.

### Acqua — `water` (massimo **60** per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `amount` | sì | millilitri > 0; senza, la voce si scarta |
| `date` | no | `AAAA-MM-GG`; oggi se manca o non è valida |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |

Le voci conservate sono al massimo **800**.

### Attività — `activities` (massimo 50 per richiesta)

| Campo | Obbligatorio | Note |
|---|---|---|
| `id` | sì | l'identificativo del servizio; senza, la voce si scarta. Uno stesso `id` **non viene aggiunto due volte** |
| `source` | no | al massimo 30 caratteri, `ingest` se manca |
| `sport` oppure `type` | no | `sport` normalizzato da `type` |
| altri campi | no | arrivano come li manda il servizio |

### Risposta

```json
{ "ok": true, "entries": 0, "water": 0, "activities": 0 }
```

I tre numeri sono le voci **aggiunte adesso**, non il totale del diario: le voci
già presenti non si contano due volte.

## Errori

| Stato | Significato | Cosa fare |
|---|---|---|
| `401` | manca il token, oppure non è valido | generane uno nuovo dall'app |
| `409` | archivio in caricamento | riprova tra poco |
| `503` | dati ricevuti ma salvataggio non riuscito | **le voci non sono conservate**: rimandale |

Il registro scrive `ingest` con i tre conteggi, e il riquadro mostra `ultimo uso`
da `integrations.ingest.lastUsedAt`.

## Cosa questa API non fa

- **Non legge** il diario: per leggere ci vuole l'accesso dell'atleta o del coach.
- **Non modifica** piani, schemi o altri atleti: scrive solo nel diario di chi
  possiede il token.
- **Non accetta** un token di un altro atleta: ogni token è legato a un atleta.

## Traccia GPX — `POST /api/race-fuel/gpx`

Serve una sessione (coach o atleta). Il corpo è `{ "gpx": "<contenuto del file>" }`,
al massimo **4 MB**. Risponde `durataMin`, `distanceKm`, `ascentM`, `speedKmh` e
`intensity` (`leggero`, `moderato`, `intenso`, `gara`), gli stessi numeri che
servono a `/api/race-fuel`.

| Stato | Significato |
|---|---|
| `401` | manca la sessione |
| `413` | il file supera 4 MB: esporta solo la traccia |
| `400` | non è un GPX, non ha punti, oppure è senza tempi (senza durata non si calcola il rifornimento) |

La traccia **non si conserva**: si leggono durata, distanza e dislivello e si
scarta il file.


## Seduta pronta per Zwift — `GET /api/calendar/workout.zwo?id=<seduta>`

Serve una sessione (coach o staff, oppure l'atleta a cui la seduta è
assegnata). Risponde al file `application/xml` come allegato: il file ZWO della
seduta, con riscaldamento, tenuta e defaticamento alla potenza del carico.

| Stato | Significato |
|---|---|
| `403` | la seduta è di un altro atleta (si controlla prima del tipo: un altro atleta non scopre nemmeno se è una gara), oppure il ruolo non ne ha diritto |
| `404` | la seduta non esiste |
| `400` | non è un allenamento (`workout-not-training`), oppure le manca una durata fra 5 e 600 minuti o il carico (`workout-not-usable`) |

Il file si costruisce al momento dal titolo, dai minuti e dal carico: non si
conserva, e ogni download scrive una riga `workout.zwo` nel registro.


## Seduta sul calendario Intervals.icu — `POST /api/calendar/intervals`

Corpo `{ "id": "<seduta>" }` (facoltativo `athleteId` quando la seduta è di più
atleti). Serve una sessione: il coach (o il nutricoach) per una seduta, l'atleta
per la propria. La chiave personale Intervals.icu dell'atleta deve essere
collegata (Profilo → Connessioni).

Manda un evento `WORKOUT` sul calendario dell'atleta con il file ZWO come
contenuto e lo stesso `uid` a ogni invio: ripubblicare la stessa seduta la
**aggiorna**, non ne crea una seconda. Intervals la manda all'orologio Garmin se
l'atleta ha collegato Garmin e spuntato *Upload planned workouts*.

| Stato | Significato |
|---|---|
| `400 workout-not-usable` | non è una seduta, oppure le manca durata o carico (si controlla **prima** della chiave) |
| `400 intervals-not-connected` | l'atleta non ha collegato la chiave personale |
| `403 training-role-required` | la separazione dei compiti è accesa e il ruolo non scrive l'allenamento |
| `403` | la seduta è di un altro atleta |
| `502 intervals-failed` | Intervals.icu ha rifiutato o non risponde: il messaggio dice cosa |

La risposta riporta `uid`, `athleteId` e `intervals` (id dell'evento e quando è
stato inviato), che resta scritto nella seduta.
