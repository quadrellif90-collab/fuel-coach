# Dove siamo — il registro del controllo a tappeto

**Revisione UI successiva alla 5.64.153.** Sul ramo di lavoro sono registrati
F-048–F-050 e i relativi scenari Playwright. La correzione è nella copia di
lavoro, in attesa di un rilascio verificato. L'esito storico A9 della
5.64.153 qui sotto resta il riferimento per quella versione.

Ultimo aggiornamento: 14/12/2026 — **5.64.153 in produzione**: commit `150fe7f`
pushato su `main`, build `bld-dcfss78u01pc73brf450` `succeeded`, sonda
`/healthz` → `5.64.152` e `/opsz` con `cron`, `backup` e `snapshot` verdi.
**A9 è verificato**: la suite browser è stata eseguita qui, in Docker
(`Dockerfile.browser`), su Chromium e WebKit, ed è verde — invito senza
ricaricare (F-005), 1280/834/320 px, modale, menu profilo, zoom al 200%
(F-047 corretto in questa ripresa) e controlli di accessibilità. A1–A8 e A10–A14
verificati con le prove Node e HTTP. Della preview privata è stata aperta soltanto la schermata di login, senza credenziali, accesso o verifiche autenticate: la prova autenticata è quella in Docker, non quella ispezione.

Il metodo sta in [`audit/PLAN.md`](PLAN.md); i difetti in
[`audit/FINDINGS.md`](FINDINGS.md); la superficie in
[`audit/MATRIX.md`](MATRIX.md). Questo file dice **una cosa sola**: a che punto è
il lavoro, e da dove riprende chi arriva adesso.

## Prossimo passo esatto

**A9 · Interfaccia, accessibilità e stati vuoti (onda 4) — chiusura browser:**
distinguere il dispatch centrale di `data-act`, le azioni `x-*` dei moduli
extras e i listener per altri attributi come `data-admin-tab`. Su QA Linux:
prove Playwright `test/browser/ci/a11y.spec.js`,
`test/browser/ci/responsive.spec.js` (1280, 834 e 320 px),
`test/browser/ci/staff-roles.spec.js` (compreso F-005) e
`test/browser/ci/reliability.spec.js`; poi la suite completa. Correggere solo
ciò che la prova smentisce, registrando prima il finding.

## Riscontro statico A9

- `index.html`, `app.js` e 19 moduli extras caricati: 125 valori letterali
  di `data-act` prima della pulizia, 56 con prefisso `x-*`. `dayScheme` è un
  `change`, non un `case` di `act`; `extras-channels.js` compone dinamicamente
  l'azione di invio e `extras.js` assegna `moreMenu` via `setAttribute`.
- `data-admin-tab`, `data-nav`, `data-tab` e `data-athlete` sono gestiti in
  `app.js`; le famiglie `data-ai`, `data-gov`, `data-coaching`, `data-cal-*`,
  `data-conn-*`, `data-cm-*`, `data-clinic-*`, `data-mfa` e `data-passkey`
  hanno listener nei moduli. Resta da verificare in browser cosa fanno i
  controlli, compresi gli stati vuoti e i listener diretti di form e tastiera.
- Rimossi i sette `case` senza produttore (F-032); `setupPass` è rimasto fuori
  dalla pulizia, dato il controllo esistente sul dispatch prima dell'accesso.
  Nel solo fallback Ricette è sparito il pulsante non operativo (F-033).
- Tab è confinato nel modale (F-034); il menu profilo dichiara lo stato,
  sposta il fuoco e si chiude con Escape (F-035). Rimossi i rami Connessioni
  per controlli mai generati (F-037). Le prove runtime in browser restano
  da eseguire; F-036 resta aperto.
- A10 verificato (F-038–F-040), A12 verificato (F-006, F-041, F-042),
  A13 verificato con misure a 200 atleti, A14 verificato con installazione
  da zero su archivio temporaneo (F-043).
- Inventario statico completato: tutti i `data-act` con gestore; namespace
  dinamici (`data-coaching`, `data-gov`, `data-ai`, `data-share`,
  `data-admin-system`, clinica in `change`) coperti, incluso `staff-role`
  gestito in `change`.
  Prova anonima sulla preview privata (login, desktop 1280 e telefono 430 px,
  in un browser vero): nessun overflow orizzontale (misurato su
  `getBoundingClientRect`: card entro 416/430 px), campi etichettati, pulsanti
  nominati, toggle password con `aria-pressed`, nessun tabindex positivo,
  bersagli ≥24 px; anche con caratteri a 20 px nessun overflow. Lo screenshot
  a piena larghezza appariva tagliato solo per la scala di rendering
  (`devicePixelRatio` 3): le misure lo smentiscono, e uno screenshot in primo
  piano a 430 px conferma la card interamente visibile. Chromium sul Mac remoto
  va in SIGSEGV (headless shell) o SIGABRT (build completa: Crashpad non può
  registrarsi su Mach per `Permission denied` nella sandbox; provati anche
  `CRASHPAD_DISABLE=1`, `--disable-dev-shm-usage`, `--headless=new` e
  `--disable-crash-reporter`: stesso abort in bootstrap Mach) in ogni
  configurazione e WebKit abortisce: la prova autenticata Playwright (F-005,
  320 px esatti, Tab/menu a runtime) resta da eseguire su Linux; il workflow
  GitHub `browser` è pronto ma solo manuale (`workflow_dispatch`, billing) e
  il Dockerfile non esegue Playwright. Run-book chiuso: su Linux
  `npm test --prefix test/browser` (tutta la suite) oppure, se si vuole prima
  il sottoinsieme, `-- -g 'F-005|320 px|F-034|F-035'`; poi, se verde, A9 si
  chiude e F-005/F-036 si segnano corretti con quella prova.

## Blocco di passaggio (§11.3 del piano)

```
Prossimo passo esatto:  nessuno sul codice. La suite browser si esegue qui, con
                        `docker build -f Dockerfile.browser -t fuel-coach-browser .`
                        (Chromium e WebKit, dati e password generati al volo).
Fronte e passo:         A9 · onda 4 · chiuso con la prova browser in Docker;
                        restano aperti solo i difetti che la prova smentisce.
Cosa ho verificato:     A9 con la suite browser in Docker, Chromium e WebKit
                        verdi: F-005 (invito senza ricaricare), 1280/834/320 px,
                        modale e menu profilo, zoom 200% (F-047, corretto in
                        questa ripresa) e controlli di accessibilità. A10/A12/A13/
                        A14 chiusi con prove HTTP/Node; A11 chiuso due volte con
                        il deploy davanti (F-045 in 5.64.149, F-046 in 5.64.152).
Cosa NON ho verificato: nessuna prova su un iPhone o un iPad fisico («Sito desktop»
                        compreso): il meccanismo è coperto da una funzione pura con
                        quattro user-agent reali, non da un dispositivo.
Rischio lasciato:       nessun difetto aperto. Produzione, repository e preview
                        restano allineati alla 5.64.153, da verificare a ogni rilascio.
```

Nota sulla matrice: `/api/me/password` (la password personale di ogni staff, con
la vecchia) è una rotta diversa da `/api/coach-password` e non è stata toccata.

## I fronti

Una riga per fronte. `Prova` vuota (`—`) finché il fronte non è verificato; per
`difetti aperti` contiene i numeri `F-…` ancora aperti. La data e il «chi»
servono a un altro agente per sapere quanto è vecchia la verifica: una verifica
di dieci rilasci fa vale meno.

| Fronte | Onda | Stato | Prova | Rilascio | Data | Chi |
|---|---|---|---|---|---|---|
| A1 | 1 | verificato | una prova nominata per ogni riga: `test/roles-matrix.test.js` (/api/session, /api/connections, /api/logout, /api/athlete-password), `test/security-http.test.js` (/api/login 200/401/429, /api/terms/*, /api/me/password, /api/connections/*, /api/security/*, /api/ops/*, /api/cron/*), `test/admin-claim.test.js` (i quattro casi di F-008), `test/invite-profile.test.js` (/api/invites in tutti i suoi esiti e la revoca), `test/ics-http.test.js` (/api/ics-token), `test/passkeys.test.js`, `test/admin-reset.test.js`, `test/ingest-http.test.js` e `test/workflows.test.js` (/api/logout) | 5.64.116 | 09/12/2026 | — |
| A2 | 1 | verificato | test/roles-matrix.test.js · F-007 (`/api/code` con la proprietà), F-009 (`/api/coach-password`) e F-010 (`coachId`, la proprietà non si ruba), chiusi con la prova davanti | 5.64.108 | 09/12/2026 | — |
| A3 | 2 | verificato | test/archive-http.test.js · «l’archivio esportato si ripristina, e senza credenziali lo dice» (F-012 chiuso); test/archive-integrity.test.js · «un archivio rotto apposta si elenca, e uno sano non inventa problemi» (F-013 chiuso, 5.64.118); test/offsite-restore.test.js (5.64.120) · «la copia fuori dal database si ripristina dalla rotta»: copia scritta dal servizio con il tick su un finto Supabase, controllo della copia dallo Storage, ripristino che riporta la password di prima, tre guardie; test/archive-old-install.test.js (5.64.121) · «l’archivio di una versione precedente si apre su un’installazione di prova»: schema v1, dati e password conservati, accesso ricreato senza password che si elenca in Integrità, secondo avvio che non cambia niente; le migrazioni come funzione in `test/migrations.test.js` | 5.64.121 | 11/12/2026 | — |
| A4 | 3 | verificato | test/roles-matrix.test.js · le dieci righe del MATRIX A4 con la loro prova (prefisso `/api/nutrition`, chiavi personali, ricerca alimenti, letteratura, ricette con F-016, modelli di settimana, adattamento, diario con F-017) · test/nutrition-day.test.js (5.64.125) · «il giorno tipo chiude coi numeri a mano»: due alimenti con l'Atwater esatto (165 e 290 kcal/100 g), il mese applicato (sette giorni + predefinito `riposo`, mode `auto`), il coach alza il carico del giovedì a gara e la dieta segue (`schemeAfter` `s_qa_gara`), l'atleta mangia 100 g e 150 g e il diario chiude a 600 kcal con 4·110 + 4·22 + 9·8 | 5.64.125 | 11/12/2026 | — |
| A5 | 3 | verificato | test/session-copy.test.js (5.64.128) · «la copia è una seduta a sé»: due atleti, la copia che non tocca l'originale (i due file ZWO sono diversi, l'originale identico prima e dopo), il blocco 3:1 letto con `periodizationBlocks` e applicato in calendario con le sue date, la traccia GPX che diventa piano (10 min, distanza dai punti), il calcolo carboidrati dell'atleta a mano (F-020); le celle di ruolo in test/roles-matrix.test.js (calendario, obiettivo peso, periodizzazione, valutazioni, servizi personali, Strava con F-019, revisione); la notifica al nutrizionista in test/workflows.test.js · «nutrizionista: gli avvisi dello staff» | 5.64.128 | 11/12/2026 | — |
| A6 | 3 | verificato | test/roles-matrix.test.js (5.64.129) · le sei righe del MATRIX A6 con la loro prova (F-021: check-in, import, nota e sonda); il giro del consenso in test/health-consent-http.test.js · test/encryption-install.test.js (5.64.130) · «la visita entra in chiaro via API, sta cifrata su disco e riapre al riavvio»: medico, studio ed esito sigillati uno per uno su disco (`sealed_`), nessun testo sensibile in chiaro nel `state.json`, la lettura API che riapre con lo stesso identificativo · la cifratura in test/fieldcrypto.test.js | 5.64.130 | 11/12/2026 | — |
| A7 | 4 | verificato | test/a7-comms.test.js · preview 5.64.138, build completa verde: cinque ruoli e metodi, preferenze prima del body, Telegram, WhatsApp HMAC e segreti mancanti, coda dopo riavvio e ricorrenza successiva | 5.64.138 | 12/12/2026 | — |
| A8 | 3 | verificato | test/ai-roles.test.js · preview 5.64.137: coach/nutrizionista/nutricoach/atleta, chiavi personali, proposta non applicata prima dell’approvazione, atleta isolato dal coach, rifiuto, istruzione ostile, assistente spento; build completa verde · test/ai.test.js (`saveOk = false`) | 5.64.137 | 12/12/2026 | — |
| A9 | 4 | verificato | Prova browser in Docker (`Dockerfile.browser`, Chromium e WebKit, verdi): `staff-roles.spec.js` (F-005: invito senza canali, card in Atleti senza ricaricare), `reliability.spec.js` (priorità, decisione e approvazione gara, zoom 200% e tastiera — F-047 corretto), `responsive.spec.js` (1280, 834 e 320 px), `a11y.spec.js` (lingua, etichette, nomi, simboli, ordine di tabulazione, regioni). F-035 e F-036 chiusi con quella prova; F-034 chiuso dal modale | 5.64.153 | 14/12/2026 | — |
| A10 | 4 | verificato | F-046 chiuso con la build davanti: `bld-dcfss78u01pc73brf450` `succeeded` e `/healthz` → 5.64.152. Le prove restano quelle esistenti: header su 200/401/403/sonda/statico, corpo oltre 4 MB = 413, segreto Telegram casuale (F-038–F-040), con l'attesa del server portata a novanta secondi | 5.64.152 | 14/12/2026 | — |
| A11 | 2 | verificato | F-045 chiuso con la build davanti: `bld-dcfqfcd9el5s73ao9180` (commit `112d25b`) ha superato il passo delle prove e il deploy `dep-dcfqfcd9el5s73ao917g` è `live`; `/healthz` → 5.64.149 e `/opsz` → `cron`/`backup` verdi, `workMinutes: 0`, `uptimeMinutes: 0`. Resta la causa storica F-011/F-014 (attesa a trenta secondi) | 5.64.149 | 14/12/2026 | — |
| A12 | 4 | verificato | test/api-docs.test.js · «A12: .env.example parla al cliente, non allo sviluppatore» e «A12: le intestazioni delle guide dichiarano le versioni del codice» (F-006, F-041, F-042 chiusi); roadmap e package verdi | 5.64.141 | 12/12/2026 | — |
| A13 | 2 | verificato | test/a13-scale.test.js · 200 atleti: /api/state ~298 kB sotto la soglia 8 MB, 304 senza corpo, soglie 8/20 MB in Panoramica; tetti di diario/acqua/notifiche/audit/coda nel codice | 5.64.141 | 12/12/2026 | — |
| A14 | 5 | verificato | test/a14-delivery.test.js · installazione da zero su archivio temporaneo (admin, staff dal pannello, invito senza canali, reset demo), pacchetto completo, PROVENANCE rigenerato (F-043 chiuso) | 5.64.141 | 12/12/2026 | — |

Fuori dalla tabella, ma da sapere: **nessun difetto è aperto**. F-005 e F-036
si chiudono in 5.64.153 con la prova browser in Docker; F-045, F-046 e F-047 sono
chiusi con il deploy e la prova davanti.
I chiusi con prova sono `F-001`–`F-005`, `F-006`, `F-007`, `F-009`–`F-047`
(47 difetti); `F-008` è chiuso «senza difetto». `F-005`, `F-036` e `F-034`/`F-035`
sono passati da «corretto senza prova»/statico a «corretto» con la prova browser.

## Onde

| Onda | Rilascio | Data | Esito |
|---|---|---|---|
| 0 | 5.64.103–5.64.104 | 09/12/2026 | impianto: metodo, registro, protocollo dell'agente, inventario della superficie con `scripts/audit-routes.js` |
| 1 | 5.64.105–5.64.116 | 09/12/2026 | chiusa: A2 senza difetti aperti (F-007, F-009 e F-010 chiusi) e A1 verificato con una prova nominata per ogni riga |
| 2 | 5.64.117–5.64.141 | 12/12/2026 | A3 verificato con quattro prove (F-012 e F-013 chiusi con la prova davanti) e A11 verificato con la produzione davanti; **A13 verificato in 5.64.141** (misure a 200 atleti) |
| 3 | 5.64.122–5.64.137 | 12/12/2026 | A4 verificato (F-015–F-017), A5 verificato (F-018–F-020), A6 verificato (F-021), A8 verificato in preview (F-022 e F-023 corretti con prova) |
| 4 | 5.64.138–5.64.153 | 14/12/2026 | A7, A10, A12 e A13 verificati; **A9 verificato in 5.64.153** con la prova browser in Docker (Chromium e WebKit) e F-047 corretto |
| 5 | 5.64.141–5.64.153 | 14/12/2026 | A14 verificato con installazione da zero su archivio temporaneo; ripassata finale dentro 5.64.152–5.64.153 |

## Come si aggiorna questo file

- Una riga per fronte, **sette colonne**, sempre nello stesso ordine. Il
  controllo automatico legge solo le righe fatte così: una riga scritta diversa
  sparisce dal conteggio e il rilascio si ferma.
- Uno stato fra `da fare`, `in corso`, `verificato`, `difetti aperti`. Per dire
  «verificato» serve una prova nella sua colonna (formato in `PLAN.md` §10).
- Il **blocco di passaggio** si riscrive ogni volta che ci si ferma: cinque righe,
  nessuna facoltativa (`PLAN.md` §11.3).
- Quando un'onda si chiude, la riga si aggiunge alla tabella delle onde e
  l'«Ultimo aggiornamento» in cima cambia.
- Il «Prossimo passo esatto» si riscrive **sempre**: è la prima riga che un altro
  agente legge, e una riga vaga costa mezz'ora di ricerche.
