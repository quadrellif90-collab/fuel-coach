# Prova in ambiente reale — 23/12/2026

Serie completa di prove su **produzione** (`https://fuel-coach.onrender.com`,
5.135.0, build `bld-dclol38ae00c73adu5qg`, deploy `dep-dclol38ae00c73adu5q0` del
23/12 08:48), su **Render**, su **Supabase** e sull’**interfaccia vera** nel
browser di questa chat. Nessun dato personale è riportato qui: solo conteggi.

## 1. Sonde del servizio — tutte verdi

| Prova | Esito |
|---|---|
| `GET /healthz` | `{"ok":true,"version":"5.135.0","ready":true}` |
| `GET /opsz` | `cron`, `backup`, `backupRecent`, `snapshot` verdi; `backupHours` 14; `workMinutes` 0; `uptimeMinutes` 11 |
| `GET /api/ping` | 200, versione 5.135.0 |
| `GET /api/license` | 200, licenza proprietà e condizioni |
| `GET /api/terms` | 200, versione termini `2026-11` |
| `GET /api/theme` | 200, tavolozza |
| `GET /api/state` senza sessione | 401 «Accesso richiesto» |
| `GET /api/health` senza sessione | 401 «Accesso richiesto» (rotta dello staff) |
| `GET /manifest.json` | 200, JSON; `no-store` |
| `GET /sw.js` | 200, JavaScript; `no-store` (aggiornamenti del service worker arrivano) |
| `GET /`, `/index.html` | 200; `Cache-Control: no-store` |
| `GET /app.js`, `/theme.js` | 200; `cache` lungo e immutabile, caricati con `?v=5.135.0` |
| `GET /.well-known/security.txt` | 200, RFC 9116; scadenza a un anno; `Policy` resolve a `SECURITY.md` (25 kB, `text/markdown`) |
| `GET /security.txt` | non esiste: ricade sulla pagina di accesso (normale per una PWA) |

Header verificati su `/`: `Content-Security-Policy` senza `unsafe-inline` negli
script (`script-src 'self'`), `style-src 'self' 'unsafe-inline'`,
`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: same-origin`, `Permissions-Policy geolocation=(), microphone=(),
camera=()`. Corrispondono a quelli dichiarati.

**Anomalia operativa (non un difetto del codice)**: `SECURITY_CONTACT` non è
impostata sul servizio Render, quindi `/.well-known/security.txt` pubblica
`# Contact non configurato: imposta SECURITY_CONTACT sul server` al posto di un
contatto. È il comportamento dichiarato in `SECURITY.md`; manca il valore
nell’ambiente. Va impostata sul pannello Render (es. `mailto:…`) e poi la scheda
Sistema la mostra.

## 2. Render: eventi, metriche e registri

- Eventi dal 22/12 al 23/12: tutte le build e i deploy `succeeded`; ultimo
  deploy `dep-dclol38ae00c73adu5q0` `live` alle 08:48.
- **Nessuna risposta 4xx/5xx** nei registri delle richieste (finestra 16/12 →
  23/12).
- **Nessun log di errore** dell’applicazione negli ultimi sette giorni.
- I registri di avvio dicono «utente coach: coach — archivio: Supabase» e
  «Archivio: Supabase, 21 atleti caricati» a ogni avvio.
- `GET /opsz` conta `readyz: 150` su 11 minuti: è il controllo di salute di
  Render, che punta a `/readyz` (ogni ~4 s). `/readyz` chiama
  `wakeScheduledWork()` (comportamento dichiarato); è assorbito dal limite di
  una volta al minuto. Nessun effetto indesiderato.
- **Memoria da tenere d’occhio**: l’istanza nuova è partita a 53,9 MB (08:50) e
  in 17 minuti è salita a 70,5 MB, con due salti (57,3 → 68,6 MB alle 09:05 e
  70,3 MB alle 09:06). L’istanza precedente era cresciuta da 131 a 143 MB in 45
  minuti prima del deploy. Il piano gratuito ha 512 MB: non è un guasto, ma una
  crescita lenta da profilare sul PC (heap V8) prima che diventi un allarme.

## 3. Supabase (dati veri, sola lettura)

| Tabella | Righe | Note |
|---|---|---|
| `public.fuel_state` | 1 | 52,9 kB; schema v18; 21 atleti, 48 notifiche, 1 gruppo, 3 sessioni, 0 inviti, 0 programmazioni |
| `public.fuel_state_history` | 42 | copie di sicurezza |

Coerente con lo stato atteso; nessun invito o programmazione orfana.

## 4. Interfaccia vera (browser di questa chat, viewport telefono 430×932)

- Pagina di accesso: resa corretta; 430 px di contenuto su 430 px di
  finestra (`scrollWidth === innerWidth`, nessun scorrimento orizzontale);
  riquadro di accesso 402 px con margini di 14 px.
- Bersagli tattili visibili: tutti ≥ 44 px (Mostra 63×44, Accedi 360×48,
  passkey 360×44, «Passa alla versione desktop» 177×44).
- «Hai un codice di verifica?» si espande e mostra «Codice di verifica» con
  suggerimento; «Mostra» cambia in «Nascondi» con `aria-pressed` e mantiene il
  fuoco sul comando.
- «Passa alla versione desktop»: `data-layout="desktop"`, `viewport` a
  `width=1180px`, `innerWidth` 1180, `scrollWidth` 1180, preferenza ricordata;
  il pulsante diventa «Passa alla versione mobile», che riporta a
  `width=device-width` e 932 px di pagina.
- Credenziali sbagliate: risposta 401 in pagina, messaggio «Credenziali non
  valide» in `#loginErr` con `role="alert"`; il modulo resta visibile.
- Contrasto (calcolato sui token veri, WCAG 2.1): tema chiaro — testo 15,1,
  secondario 5,4, accento su fondo 6,8, oro 6,4, pericolo 7,9, esito ok 5,9;
  tema scuro — testo 17,5, secondario 6,2, accento su fondo 5,4, oro 8,0,
  pericolo 7,7, esito ok 8,6, avvisi 13,7. Tutti sopra 4,5:1.
- Il browser di questa chat non espone `navigator.serviceWorker`: la prova del
  service worker e della coda offline non si può fare qui (serve il PC/Docker).

**Anomalia nuova — F-075 (S3, A9, P6)**: nel campo «Password» e nei due campi
«Nuova password»/«Ripeti la password» il comando «Mostra» sta **dentro** il
`<label>` del campo (`index.html` righe 1629–1634 e 1655–1666). Il nome
accessibile del campo diventa «Password Mostra» e, dopo il tocco, «Password
Nascondi» (visto nell’albero di accessibilità del browser). Chi usa il lettore di
schermo sente un nome che cambia col pulsante; la correzione è dare un `id` allo
`<span>` del nome e `aria-labelledby` sul campo (che prevale sul `<label>`).

## 5. GitHub — CI sul commit `6614a25`

- Verdi: test (20, 22, 24), copertura, segreti, roadmap, Supabase Preview.
- **Rosso: `browser`** — job 158439288031, 6m 11s: **F-074** confermato sul
  commit di `main`. `ci/reliability.spec.js:121` «percorso prodotto», due prove
  cadute su 58:
  - Chromium: attesa di `[data-product="sync"]` con «1 in attesa» dopo il tocco
    su «water» (`test/browser/product-flow.js` riga 13);
  - WebKit: attesa di `[data-product="offline"]` con «Disattiva» dopo il tocco
    su «Attiva» (riga 11).
- **Causa probabile (da confermare sul PC)**: nella prova il filtro
  `filter({hasText:'Attiva'})` trova anche «**Disattiva** offline», perché è una
  sottostringa. Con la coda già accesa (di serie per l’atleta), il tocco la
  **spegne**, la pagina si ridisegna e l’attesa di «Disattiva» cade; l’invio
  «water» allora parte in linea, riceve il 503 dalla rotta finta, non entra in
  coda e l’attesa di «1 in attesa» cade. Su Chromium il ridisegno arriva dopo,
  su WebKit prima: per questo i due motori cadono in punti diversi. Correzione
  della prova: guardare lo stato esatto (testo che comincia per «Attiva» oppure
  `aria-pressed`) invece della sottostringa.
- I numeri di riga del registro (35 e 47) non corrispondono al file (11 e 13):
  Playwright trasforma i moduli richiesti e le righe riportate non sono quelle
  del sorgente. Serve tenerne conto quando si riproduce.
- La build di Render **non esegue** Playwright: la produzione è avanzata lo
  stesso e la copertura dell’interfaccia resta cieca (F-074).

## 6. Cosa resta

1. **F-074** — riprodurre con Docker sul PC (`docker build -f Dockerfile.browser .`),
   correggere il filtro della prova in `test/browser/product-flow.js` riga 11 e
   verificare a occhio e con `FC.getMe()…` in pagina; chiudere con prova e
   rilascio.
2. **F-075** — nome accessibile dei campi password: `id` sullo `<span>` del
   nome e `aria-labelledby` sul campo, in accesso e in configurazione; prova
   statica in `test/ui.test.js` e prova browser (ruolo textbox con nome
   «Password» esatto prima e dopo il tocco su «Mostra»).
3. **Operativo**: impostare `SECURITY_CONTACT` su Render; profilare la memoria
   dell’istanza sul PC (heap V8, salti di 11 MB).
4. I lavori di prodotto restano quelli delle onde P0–P3 della
   [`MASTER-ROADMAP`](MASTER-ROADMAP.md).
