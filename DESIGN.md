# DESIGN.md — Fuel Coach

Stato: interfaccia **Operate** (il coach e l'atleta completano un compito, non
vengono persuasi). Aggiornata con la versione 4.8.0.

## Sistema visivo

La tavolozza nasce da tre soli colori configurabili dall'amministratore —
panna, rosso, grigio scuro — e da `theme.js`, che deriva tutti i token chiari
e scuri e corregge automaticamente i contrasti. Nessun colore nuovo viene
scritto nei componenti: si usano sempre le variabili CSS.

| Ruolo | Token | Uso |
|---|---|---|
| Fondo / superficie | `--bg`, `--card`, `--field` | pagina, schede, campi |
| Testo | `--ink`, `--muted` | titoli e testi secondari |
| Azione | `--accent`, `--accent-soft`, `--accent-ink` | pulsanti, stato attivo, focus |
| Esito | `--ok`, `--gold`, `--danger` e i relativi `-soft` | badge, avvisi, errori |
| Struttura | `--line`, `--line-strong`, `--shadow` | separatori e profondità |
| Movimento | `--ease` = `cubic-bezier(.2,.7,.2,1)` | unica curva per transizioni |

Il tema scuro non ha colori speciali: ricalcola gli stessi token. Per questo
il vecchio verde del focus nel tema scuro è stato rimosso.

## Regole di interazione

- **Aree di tocco**: almeno 44×44 px per pulsanti, campi, tab, chip e voci
  di elenco. Unica eccezione: la griglia compatta degli alimenti (34 px),
  documentata nel foglio di stile perché contiene centinaia di righe.
- **Fuoco**: sempre visibile (`outline: 2px solid var(--accent)`). Le finestre
  ricevono il fuoco all'apertura e lo restituiscono alla chiusura. `Escape`
  chiude la finestra, tranne la schermata di consenso obbligatorio.
- **Feedback**: lo stato del salvataggio è testo (`salvataggio…`, `salvato`,
  `non salvato`) più un puntino che pulsa solo durante il salvataggio. I toast
  sono annunciati con `aria-live`; gli errori hanno `role="alert"`.
- **Movimento**: ingresso della vista, apertura della finestra, sollevamento
  delle tessere. Tutto discontinuo sotto `prefers-reduced-motion: reduce`.
- **Testi**: etichette sempre visibili sopra i campi; aiuti sotto; errori vicino
  al campo. Nessun pulsante solo icona senza `aria-label`.
- **Densità**: schede e righe fitte restano leggibili su telefono; il menu
  inferiore ha cinque voci al massimo e le altre stanno in «Altro».

## Cosa non cambiare senza una ragione

- I tre colori di base e i nomi dei token: `theme.js`, `index.html` e i test
  li danno per stabili.
- La struttura dei ruoli: coach e amministratore usano la barra laterale,
  l'atleta un'interfaccia propria in `extras.js`.
- I messaggi di stato del salvataggio: sono usati come segnale anche nei test.
- Il consenso al primo avvio non è chiudibile.

## Verifica

`npm test` include `test/ui.test.js`, che controlla sul sorgente le regole
sopra (44 px, focus, aria, Escape, movimento, eccezione documentata). La CI
esegue i test su Node 20, 22 e 24. Il comportamento visivo va verificato in un
browser a larghezza telefono e desktop: i test sul sorgente non sostituiscono
la vista reale.
