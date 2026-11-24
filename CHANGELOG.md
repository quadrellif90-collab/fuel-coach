# Changelog

Tutte le versioni pubblicate hanno un branch `release/<versione>` che punta al
commit rilasciato, così è possibile tornare indietro senza cercare un hash.

## [2.1.1]

### Corretto

- Lo storico su Supabase non si arrendeva più per sempre se la tabella
  `fuel_state_history` mancava al primo salvataggio: ora riprova ogni ora.
- Frequenza degli snapshot ridotta da 5 minuti a 1 ora e conservazione da 90 a
  14 giorni: 288 copie al giorno di un intero stato avrebbero potuto esaurire
  lo spazio del piano gratuito Supabase.
- Il riepilogo dei gruppi mostrava una riga identica per ogni atleta: ora
  raggruppa gli invii e indica il numero di destinatari.
- Il contatore della scheda Note includeva le note contrassegnate come eliminate.
- Aggiunto l'header `Strict-Transport-Security`.

## [2.1.0]

### Aggiunto

- `.gitignore` che esclude l'archivio dati (`data/`, `state.json`) e i file `.env`.
- `.env.example` con l'elenco completo delle variabili, senza valori.
- `SECURITY.md` con controlli pre-commit e pre-deploy, `PRIVACY.md` con la
  descrizione tecnica del trattamento.
- Snapshot di backup dello stato su Supabase (`fuel_state_history`, 90 giorni).
- Verifica automatica dei segreti nella CI.
- Versione dell'app visibile in `/api/health` e nella scheda Archivio.
- Menu "Altro" nella navigazione mobile del coach: backup, password, tema, esci e
  stato dell'archivio non sono più raggiungibili solo dalla barra laterale.
- Stili mancanti per le tab della scheda atleta, per le righe di elenco e per gli
  stati di messa a fuoco; rispetto di `prefers-reduced-motion`.

### Corretto

- Strava: `stravaRefreshToken` non era esportato, quindi il rinnovo del token
  falliva sempre con un errore interno.
- Gruppi: il salvataggio del coach cancellava le notifiche appena create da
  `notify-group`, così i messaggi non arrivavano agli atleti.
- Note: l'eliminazione veniva annullata al salvataggio successivo. Ora usa un
  contrassegno di cancellazione che sopravvive alla sincronizzazione.
- Scheda atleta: il selettore dello schema nel giorno si chiudeva da solo perché
  il clic veniva interpretato come cambio giorno.
- Parser FIT riscritto secondo il formato reale (header, definizioni, session,
  record) con test su un file costruito in laboratorio.
- Tema scuro: eliminati i colori chiari fissi che rendevano illeggibili avvisi,
  etichette e righe di alternativa.
- Il callback Strava reindirizza all'app invece di mostrare JSON.

### Sicurezza

- Header di sicurezza su ogni risposta (CSP, `nosniff`, `frame-ancestors`,
  `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag`).
- Limite ai tentativi di accesso falliti (429 con `Retry-After`).
- Le sessioni scadono anche sulle richieste, non solo al login.
- `/api/login-info` non restituisce più la password iniziale in chiaro.
- Limite di 10 MB per il caricamento delle attività.

## [2.0.0]

Prima versione pubblicata: piani settimanali, atleti, gruppi, alimenti,
evidenze, spesa, integrazioni Strava/Intervals.icu e import FIT/TCX/CSV.
