'use strict';
/* Fuel Coach — la roadmap si calcola, non si racconta.
   Una roadmap scritta a mano invecchia il giorno dopo: dice "fatto" su cose che
   non ci sono e "da fare" su cose già chiuse. Qui ogni passo di `ROADMAP.md`
   dichiara in `RULES` la prova che lo chiude — un file che deve esistere, una
   riga che deve comparire nel codice, una riga che non deve più comparire — e lo
   stato si ricava leggendo il repository. Chiudere un passo significa scrivere
   il codice, non barrare una casella.

   I passi che nessun file può dimostrare (un account da aprire, un documento
   firmato, un piano a pagamento) sono `manual`: la casella resta quella scritta
   dalla persona, e il calcolo non la tocca.

   Logica pura rispetto al file system: `io` arriva da fuori (`ioFrom` per il
   disco, un oggetto finto nei test). Nessun accesso di rete, nessuna data:
   due esecuzioni sullo stesso repository producono lo stesso testo. */

const fs = require('node:fs');
const path = require('node:path');

/* Formato del file: righe che il calcolo sa leggere, tutto il resto è prosa. */
const HEADING = /^## (M\d+) — (.+?)\s*$/;
const STEP = /^- \[([ xX])\] \*\*([A-Z0-9]+-\d+)\*\*\s+(.+?)\s*$/;
const RIEPILOGO = /^<!-- riepilogo: .*-->\s*$/;
const STATO = /^<!-- stato: .*-->\s*$/;

/* Le regole: `file` deve esistere; `has` deve comparire almeno `min` volte
   (una sola se `min` tace); `lacks` non deve comparire. Un marcatore assente
   dal codice non è un errore: è la prova che il passo è ancora aperto. */
const RULES = [
  /* ---------- M0 — fondamenta già verificate ---------- */
  { id: 'M0-01', evidence: [
    { file: 'statepatch.js' },
    { file: 'server.js', has: "require('./statepatch.js')" },
    { file: 'test/statepatch.test.js' }
  ] },
  { id: 'M0-02', evidence: [
    { file: 'scripts/verify-backup-restore.js' },
    { file: '.github/workflows/backup.yml', has: 'verify-backup-restore' },
    { file: '.github/workflows/backup.yml', has: 'if-no-files-found: error' }
  ] },
  { id: 'M0-03', evidence: [
    { file: 'LICENSE' },
    { file: 'server.js', has: "'X-Copyright':" },
    /* La rotta è pubblica e sta in routes/public.js: il marcatore segue il
       codice, non il file dove stava prima. */
    { file: 'routes/public.js', has: '/api/license' }
  ] },
  { id: 'M0-04', evidence: [
    { file: 'privacy.js' },
    { file: 'server.js', has: 'const TERMS_VERSION = ' }
  ] },
  { id: 'M0-05', evidence: [
    /* Dependabot è stato tolto insieme alle Actions: senza CI da tenere
       aggiornata, le sue proposte settimanali erano solo rumore. */
    { file: '.github/workflows/ci.yml', has: 'node-version: [20, 22, 24]' },
    { file: '.github/workflows/ci.yml', has: 'Nessun segreto nel repository' }
  ] },
  { id: 'M0-06', evidence: [
    { file: 'Docs/DESIGN.md' },
    { file: 'test/ui.test.js' }
  ] },
  { id: 'M0-07', evidence: [
    { file: 'readiness.js', has: 'workMinutes' },
    { file: 'server.js', has: 'probesSnapshot' },
    { file: 'server.js', has: 'uptimeMinutes' }
  ] },

  /* ---------- M1 — affidabilità dell'esecuzione ---------- */
  { id: 'M1-01', evidence: [
    /* definizione, /api/ping e /readyz: tre chiamate. Il commento della sonda
       non è la prova; serve la chiamata vera in entrambe le rotte. */
    { file: 'server.js', has: 'wakeScheduledWork', min: 3 }
  ] },
  { id: 'M1-02', evidence: [
    { file: 'server.js', has: 'sendStateJson', min: 2 },
    { file: 'app.js', has: 'If-None-Match' },
    { file: 'test/state-etag.test.js' }
  ] },
  { id: 'M1-03', manual: 'un monitor esterno su /opsz con un avviso: codice, workflow e repository pronti; manca attivare lo scheduler e ricevere un avviso reale' },
  { id: 'M1-04', manual: 'backup cifrato e ripristino QA provati nei test; manca ricreare un secondo ambiente Supabase e Render da uno snapshot vecchio e misurarne il tempo' },

  /* ---------- M2 — dati e archivio ---------- */
  { id: 'M2-01', evidence: [
    { file: 'index.html', lacks: 'view-spesa' },
    { file: 'app.js', lacks: 'function renderSpesa' }
  ] },
  { id: 'M2-02', evidence: [
    { file: 'statepatch.js', has: 'conflicts' },
    { file: 'app.js', has: 'conflicts' }
  ] },
  { id: 'M2-03', evidence: [
    { file: 'server.js', has: 'archiveSizeWarn' },
    { file: 'app.js', has: 'archiveSizeWarn' },
    { file: 'test/archive-size.test.js' }
  ] },
  { id: 'M2-04', manual: 'decisione di prodotto: un\'installazione per cliente o un archivio con inquilino' },

  /* ---------- M3 — prodotto quotidiano ---------- */
  { id: 'M3-01', evidence: [
    { file: 'diary.js' },
    { file: 'test/diary.test.js' }
  ] },
  { id: 'M3-02', evidence: [
    { file: 'timeline.js' },
    { file: 'extras-timeline.js' }
  ] },
  { id: 'M3-03', evidence: [
    { file: 'radar.js' },
    { file: 'extras-radar.js' }
  ] },
  { id: 'M3-04', evidence: [
    { file: 'server.js', has: 'text/calendar' },
    { file: 'ics.js' },
    { file: 'test/ics.test.js' }
  ] },
  { id: 'M3-05', evidence: [
    { file: 'server.js', has: 'foglioSettimana' }
  ] },
  { id: 'M3-06', manual: 'canali esterni (email facoltativa, Telegram, Web Push, WhatsApp) con codice e test; manca una consegna reale su un canale configurato e autorizzato' },

  /* ---------- M4 — conformità ---------- */
  { id: 'M4-01', evidence: [
    { file: 'server.js', has: 'HEALTH_CONSENT_VERSION' },
    { file: 'server.js', has: '/api/me/health-consent' },
    { file: 'routes/health.js', has: 'health-consent' },
    { file: 'test/health-consent-http.test.js' }
  ] },
  { id: 'M4-02', evidence: [
    { file: 'privacy.js', has: 'tombstone' }
  ] },
  { id: 'M4-03', manual: 'bozze tecniche pronte (DPIA-REGISTRO-TRATTAMENTI.md, PROTEZIONE-DATI.md); mancano DPIA formale, registro approvato, ruoli e responsabili, DPA e registro delle violazioni' },
  { id: 'M4-04', manual: 'account staff personali e registro per persona presenti; resta la scelta su «questo check-in non l\'ho scritto io»: togliere la password leggibile dell\'atleta al coach o accettare un\'attribuzione più debole' },

  /* ---------- M5 — servizio a pagamento ---------- */
  { id: 'M5-01', manual: 'scegliere fra installazione dedicata, servizio unico e licenza d\'uso; assorbe il duplicato M15-05' },
  { id: 'M5-02', manual: 'monitor esterno con codice e test; resta la decisione su piano Render a pagamento o pinger esterno ogni cinque minuti e il servizio attivo' },
  { id: 'M5-03', evidence: [
    /* `mfaRequired` esiste già come campo di risposta: non è la regola. Il
       marcatore è l'obbligo, che oggi non c'è. */
    { file: 'server.js', has: 'mfaEnforced' }
  ] },
  /* I pagamenti non sono codice da scrivere in questo repository: servono un
     fornitore (Stripe o equivalente), un contratto, la fattura elettronica e un
     «cliente» nel modello. Finché quella scelta non è fatta, un marcatore nel
     codice direbbe il falso. */
  { id: 'M5-04', manual: 'fornitore di pagamenti, contratto e fattura elettronica: una decisione dopo M5-01, non codice' },
  { id: 'M5-05', manual: 'un indirizzo di supporto con un tempo di risposta dichiarato nel contratto' },

  /* ---------- M6 — qualità misurabile ---------- */
  { id: 'M6-01', evidence: [
    { file: 'test/coaching-http.test.js' },
    { file: 'test/security-http.test.js' },
    { file: 'test/ops-probe.test.js' }
  ] },
  { id: 'M6-02', evidence: [
    { file: 'test/browser/ci/responsive.spec.js' },
    { file: 'test/browser/ci/reliability.spec.js' }
  ] },
  { id: 'M6-03', evidence: [
    /* La soglia non vive più in `ci.yml`: è in `scripts/coverage.js`
       (`DEFAULT_THRESHOLD`), che il workflow e la build chiamano. Due numeri
       diversi sarebbero due verità, e per un periodo lo sono stati: la soglia
       cieca su Node 24 (F-053) faceva passare una copertura non misurata. */
    { file: 'scripts/coverage.js', has: 'DEFAULT_THRESHOLD = 30' },
    { file: '.github/workflows/ci.yml', has: 'node scripts/coverage.js' }
  ] },
  { id: 'M6-04', evidence: [
    /* Il controllo di accessibilità non usa axe: è uno scenario Playwright senza
       dipendenze, che legge il documento e verifica etichette, nomi, simboli
       decorativi, ordine di tabulazione e regioni. */
    { file: 'test/browser/ci/a11y.spec.js' },
    { file: '.github/workflows/ci.yml', has: 'a11y' }
  ] },
  { id: 'M6-05', evidence: [
    { file: 'server.js', has: 'clientErrorCount' }
  ] },
  { id: 'M6-06', evidence: [
    { file: 'ROADMAP.md' },
    { file: 'roadmap.js' },
    { file: 'scripts/roadmap.js' },
    { file: 'test/roadmap.test.js' },
    { file: '.github/workflows/roadmap.yml' },
    { file: '.github/workflows/ci.yml', has: 'scripts/roadmap.js' }
  ] },

  /* ---------- M7 — assistente AI e conti automatici ---------- */
  { id: 'M7-01', evidence: [
    { file: 'ai.js', has: 'applyProposal' },
    { file: 'routes/ai.js', has: '/api/ai/proposal/approve' },
    { file: 'test/ai.test.js' }
  ] },
  { id: 'M7-02', evidence: [
    /* Un alimento proposto entra in libreria solo dall'approvazione, e si sa
       che è proposto: `source` e `verified` sono la prova nel codice. */
    { file: 'ai.js', has: "source: 'ai'" },
    { file: 'ai.js', has: 'verified: false' },
    { file: 'test/ai.test.js', has: 'new:quinoa' }
  ] },
  { id: 'M7-03', evidence: [
    { file: 'routes/ai.js', has: 'ai-not-configured' },
    { file: 'extras-ai.js', has: 'Assistente spento' }
  ] },
  { id: 'M7-04', evidence: [
    { file: 'auto.js', has: 'function brief' },
    { file: 'routes/ai.js', has: '/api/auto/daily' },
    { file: 'test/auto.test.js', has: 'nessuno schema per oggi' }
  ] },
  { id: 'M7-05', evidence: [
    { file: 'routes/ai.js', has: "ctx.audit('ai.approve'" },
    { file: 'routes/ai.js', has: '/api/ai/proposal/reject' },
    { file: 'extras-ai.js', has: 'data-ai="approve"' }
  ] },

  /* ---------- M8 — il prossimo giro ---------- */
  { id: 'M8-01', evidence: [
    { file: 'nutrition.js', has: 'allergenConflicts' },
    { file: 'test/allergens.test.js' }
  ] },
  { id: 'M8-02', evidence: [
    { file: 'comms.js', has: 'weeklyDigest' },
    { file: 'test/digest.test.js' }
  ] },
  { id: 'M8-03', evidence: [
    { file: 'coaching.js', has: 'perceivedEffort' },
    { file: 'test/review.test.js' }
  ] },
  { id: 'M8-04', evidence: [
    { file: 'integrations.js', has: 'searchOpenFoodFactsByBarcode' },
    { file: 'server.js', has: "'/api/barcode'" }
  ] },
  { id: 'M8-05', evidence: [
    { file: 'privacy.js', has: 'athleteExport' },
    { file: 'test/governance.test.js', has: 'athleteExport' }
  ] },

  /* ---------- M9 — il resto degli ambiti ----------
     Passi aperti: ogni prova è un marcatore che ancora non c'è, così la casella
     si accende quando il codice esiste davvero. */
  { id: 'M9-01', evidence: [{ file: 'physio.js', has: 'trainingZones' }] },
  { id: 'M9-02', evidence: [{ file: 'calendar.js', has: 'sessionLibrary' }] },
  { id: 'M9-03', evidence: [{ file: 'calendar.js', has: 'periodizationBlocks' }] },
  { id: 'M9-04', evidence: [{ file: 'auto.js', has: 'hrvBaseline' }] },
  { id: 'M9-05', evidence: [{ file: 'diary.js', has: 'coachNote' }] },
  { id: 'M9-06', evidence: [
    { file: 'coaching.js', has: 'onboardingSteps' },
    { file: 'test/onboarding.test.js' }
  ] },
  { id: 'M9-07', evidence: [{ file: 'product.js', has: 'attentionQueue' }] },
  { id: 'M9-08', evidence: [{ file: 'server.js', has: 'auditCsv' }] },
  { id: 'M9-09', evidence: [
    { file: 'manifest.json', has: 'share_target' },
    { file: 'test/share.test.js' }
  ] },
  { id: 'M9-10', evidence: [{ file: 'test/contrast.test.js' }] },

  /* ---------- M10 — quello che c'è, in interfaccia ----------
     I moduli sopra hanno la prova e i test, ma metà non ha ancora un riquadro:
     qui si porta quello che esiste davanti alle persone. */
  { id: 'M10-01', evidence: [
    { file: 'extras-nutrition.js', has: 'allergensCard' },
    { file: 'routes/coaching.js', has: '/api/coaching/allergens' },
    { file: 'test/allergens.test.js', has: 'allergenConflicts' }
  ] },
  { id: 'M10-02', evidence: [
    { file: 'extras-coaching.js', has: 'reviewCard' },
    { file: 'routes/coaching.js', has: '/api/coaching/review' }
  ] },
  { id: 'M10-03', evidence: [
    { file: 'extras-product.js', has: 'attentionQueue' },
    { file: 'app.js', has: 'FCProductView.attention' }
  ] },
  { id: 'M10-04', evidence: [
    { file: 'extras-calendar.js', has: 'sessionLibrary' },
    { file: 'extras-calendar.js', has: 'periodizationBlocks' },
    { file: 'test/session-library.test.js' }
  ] },

  /* ---------- M11 — i quattordici ambiti, quello che mancava ---------- */
  { id: 'M11-01', evidence: [
    { file: 'nutrition.js', has: 'equivalents' },
    { file: 'test/equivalents.test.js' }
  ] },
  { id: 'M11-02', evidence: [
    { file: 'coaching.js', has: 'bulkScale' },
    { file: 'test/bulk-scale.test.js' }
  ] },
  { id: 'M11-03', evidence: [
    { file: 'auto.js', has: 'adherenceBreak' },
    { file: 'test/adherence.test.js' }
  ] },
  { id: 'M11-04', evidence: [
    { file: 'extras-nutrition.js', has: 'swapBlock' },
    { file: 'routes/coaching.js', has: '/api/coaching/equivalents' }
  ] },
  { id: 'M11-05', evidence: [
    { file: 'extras-nutrition.js', has: 'adherenceBlock' },
    { file: 'routes/ai.js', has: '/api/auto/adherence' }
  ] },
  { id: 'M11-06', evidence: [
    { file: 'extras-coaching.js', has: 'onboardingCard' },
    { file: 'extras.js', has: 'onboardingCard' }
  ] },
  { id: 'M11-07', evidence: [
    { file: 'extras-product.js', has: 'data-product-digest' },
    { file: 'routes/coaching.js', has: '/api/coaching/digest' }
  ] },
  { id: 'M11-08', evidence: [
    { file: 'extras.js', has: 'data-coach-note-save' },
    { file: 'routes/coaching.js', has: '/api/coaching/meal-note' }
  ] },
  { id: 'M11-09', evidence: [
    { file: 'coaching.js', has: 'inboxQueue' },
    { file: 'routes/coaching.js', has: '/api/coaching/queue/take' },
    { file: 'test/queue.test.js' }
  ] },
  { id: 'M11-10', evidence: [
    { file: 'app.js', has: '/api/athlete/report?athleteId=' },
    { file: 'report.js', has: 'function buildReport' },
    { file: 'test/insights.test.js', has: 'buildReport' }
  ] },
  { id: 'M11-11', evidence: [
    { file: 'repair.js', has: 'function plan' },
    { file: 'server.js', has: "'/api/admin/repairs'" },
    { file: 'test/repairs.test.js' }
  ] },
  { id: 'M11-12', evidence: [
    { file: 'access.js', has: 'function quotas' },
    { file: 'server.js', has: "'/api/admin/quotas'" },
    { file: 'test/quotas.test.js' }
  ] },
  { id: 'M11-13', evidence: [
    { file: 'status.js', has: 'function build' },
    { file: 'server.js', has: "'/api/admin/system'" },
    { file: 'test/status.test.js' }
  ] },
  { id: 'M11-14', evidence: [
    { file: 'Docs/API.md' },
    { file: 'test/api-docs.test.js' }
  ] },
  { id: 'M11-15', evidence: [
    { file: 'integrations.js', has: 'stravaWebhookVerify' },
    { file: 'server.js', has: "'/api/strava/webhook'" },
    { file: 'test/strava-webhook.test.js' }
  ] },
  { id: 'M11-16', evidence: [
    { file: 'server.js', has: "scope === 'device'" },
    { file: 'app.js', has: 'data-act="adminRevokeDevice"' }
  ] },
  { id: 'M11-17', evidence: [
    { file: 'ingest.js', has: 'function clean' },
    { file: 'server.js', has: 'ingestBook.clean' },
    { file: 'test/ingest.test.js' }
  ] },

  /* ---------- M12 — accesso senza password, dati protetti, rotte estratte ---------- */
  { id: 'M12-01', evidence: [
    { file: 'webauthn.js', has: 'function verifyAssertion' },
    { file: 'routes/passkeys.js', has: "'/api/passkeys/login'" },
    { file: 'server.js', has: 'passkeyRoutes.handle' },
    { file: 'test/webauthn.test.js' }
  ] },
  { id: 'M12-02', evidence: [
    { file: 'fieldcrypto.js', has: 'function sealState' },
    { file: 'server.js', has: 'fieldcrypto.sealState' },
    { file: 'test/fieldcrypto.test.js' }
  ] },
  { id: 'M12-03', evidence: [
    { file: 'routes/public.js', has: "'/api/license'" },
    { file: 'server.js', has: 'publicRoutes.handle' },
    { file: 'test/public-routes.test.js' }
  ] },
  { id: 'M12-04', evidence: [
    { file: 'webauthn.js', has: '@returns' },
    { file: 'fieldcrypto.js', has: '@returns' },
    { file: 'test/jsdoc.test.js' }
  ] },

  /* ---------- M13 — le rotte nuove si vedono in interfaccia ---------- */
  { id: 'M13-01', evidence: [
    { file: 'extras-admin.js', has: 'function pane()' },
    /* La scheda «Sistema» si dichiara in `app.js` come parte dell'elenco delle
       schede amministrative, non più come oggetto `{id, label}` isolato. */
    { file: 'app.js', has: "['sistema', 'Sistema']" },
    /* Lettura e applicazione: la riparazione passa dal pannello in due punti. */
    { file: 'extras-admin.js', has: '/api/admin/repairs', min: 2 },
    { file: 'test/admin-panel.test.js' }
  ] },
  { id: 'M13-02', evidence: [
    /* Lo stato non cambia più: la richiesta resta aperta e chi l'ha presa si
       legge da `takenBy`. */
    { file: 'coaching.js', has: 'takenBy: by' },
    { file: 'extras-coaching.js', has: 'request-take' },
    { file: 'routes/coaching.js', has: "'/api/coaching/queue/take'" },
    { file: 'test/coaching-http.test.js', has: '/api/coaching/queue/take' }
  ] },

  /* ---------- M15 — quello che manca davvero ----------
     Quattro passi sono codice; gli altri richiedono una decisione o un fornitore
     (banca dati ristoranti, modello di vendita). M15-05 era duplicato di M5-01
     ed è stato ritirato nella riconciliazione 5.204.0.
     Decisioni prese il 02/12/2026: la foto del piatto non ha fornitore di visione
     (la porzione si stima dalle misure di casa, M15-06), il piatto del ristorante
     si salva una volta (M15-07) e si resta **PWA**, senza app negli store
     (M15-08: l'installazione si spiega dall'app). */
  { id: 'M15-01', evidence: [
    { file: 'sweat.js', has: 'function calc' },
    { file: 'routes/coaching.js', has: '/api/coaching/sweat' },
    { file: 'test/sweat.test.js' }
  ] },
  { id: 'M15-02', manual: 'decisione del 02/12/2026: si resta PWA, nessuna app negli store; install.js e test/install.test.js verificano l\'installazione; Web Push supera la nota «mai notifica a app chiusa»' },
  { id: 'M15-03', manual: 'decisione del 02/12/2026: nessun fornitore di visione dedicato; portions.js e test verificano le porzioni a occhio; dalla 5.170/5.183 esistono stime AI da foto con chiave personale, da confermare' },
  { id: 'M15-04', manual: 'serve la banca dati dei ristoranti o un fornitore che la vende, con diritto d\'uso dei dati' },
  { id: 'M15-06', evidence: [
    { file: 'portions.js', has: 'function estimate' },
    { file: 'extras.js', has: 'data-x-portion-unit' },
    { file: 'index.html', has: 'portions.js?v=' },
    { file: 'test/portions.test.js' }
  ] },
  { id: 'M15-07', evidence: [
    { file: 'product.js', has: 'function cleanDish' },
    { file: 'routes/product.js', has: '/api/product/dish' },
    { file: 'extras.js', has: 'data-x-dish-save' },
    { file: 'test/dish.test.js' }
  ] },
  { id: 'M15-08', evidence: [
    { file: 'install.js', has: 'function plan' },
    { file: 'extras.js', has: 'data-x-install' },
    { file: 'index.html', has: 'install.js?v=' },
    { file: 'test/install.test.js' }
  ] },
  { id: 'M16-01', evidence: [{ file: 'operational-day.js', has: 'function dayKcal' }, { file: 'app.js', has: 'FCOperationalDay.dayKcal' }, { file: 'test/day-kcal.test.js' }] },
  { id: 'M16-02', manual: 'console staff FCClinic' },
  { id: 'M16-03', manual: 'admin backend completo' },
  { id: 'M16-04', manual: 'menu per ruolo decisione' },
  { id: 'M16-05', manual: 'dati pilota puliti' },
  { id: 'M16-06', manual: 'backup trigger esterno' },
  { id: 'M16-07', manual: 'integrazioni QA reali' },
  { id: 'M16-08', manual: 'ricette evidenze OFF' },
  { id: 'M16-09', manual: 'testi lista spesa' },
  { id: 'M16-10', manual: 'non promettere integrazioni assenti' },
  { id: 'M16-11', manual: 'formule validate D07 D12 D08' },
  { id: 'M16-12', manual: 'canali ruoli SEC07' }
];

function ruleOf(id) {
  return RULES.find(function (rule) { return rule.id === id; }) || null;
}

/* Accesso al repository: sola lettura, percorsi relativi alla radice. */
function ioFrom(root) {
  const base = root || __dirname;
  return {
    exists: function (rel) {
      try { return fs.statSync(path.join(base, rel)).isFile(); } catch (_) { return false; }
    },
    read: function (rel) {
      try { return fs.readFileSync(path.join(base, rel), 'utf8'); } catch (_) { return ''; }
    }
  };
}

/* Conteggio letterale: niente espressioni regolari, così un marcatore con
   punti o parentesi non diventa una trappola. */
function count(haystack, needle) {
  if (!needle) return 0;
  let total = 0;
  let at = 0;
  for (;;) {
    const found = haystack.indexOf(needle, at);
    if (found < 0) return total;
    total += 1;
    at = found + needle.length;
  }
}

function checkEvidence(item, io) {
  if (!item || !item.file) return { done: false, note: 'prova senza file' };
  if (!io.exists(item.file)) return { done: false, note: item.file + ' non esiste' };
  const text = io.read(item.file) || '';
  if (item.lacks) {
    const hits = count(text, item.lacks);
    return hits === 0
      ? { done: true, note: '' }
      : { done: false, note: item.file + ' contiene ancora «' + item.lacks + '»' };
  }
  if (item.has) {
    const min = Number(item.min) > 0 ? Number(item.min) : 1;
    const hits = count(text, item.has);
    return hits >= min
      ? { done: true, note: '' }
      : { done: false, note: item.file + ': «' + item.has + '» ' + hits + ' volte su ' + min };
  }
  return { done: true, note: '' };
}

function statusOf(rule, io) {
  if (!rule) return { done: false, manual: false, missing: ['nessuna regola in roadmap.js'] };
  if (rule.manual) return { done: null, manual: true, missing: [rule.manual] };
  const missing = [];
  (rule.evidence || []).forEach(function (item) {
    const result = checkEvidence(item, io);
    if (!result.done) missing.push(result.note);
  });
  return { done: missing.length === 0, manual: false, missing: missing };
}

/* Lettura del file: intestazioni, passi e caselle, con la riga di ciascuno
   (serve per riscrivere il file senza ricostruirlo). */
function parse(markdown) {
  const lines = String(markdown == null ? '' : markdown).split('\n');
  const milestones = [];
  const orphans = [];
  let current = null;
  lines.forEach(function (line, index) {
    const heading = HEADING.exec(line);
    if (heading) {
      current = { id: heading[1], title: heading[2], lineIndex: index, steps: [] };
      milestones.push(current);
      return;
    }
    const step = STEP.exec(line);
    if (!step) return;
    const entry = { id: step[2], title: step[3], done: step[1].toLowerCase() === 'x', lineIndex: index };
    if (current) current.steps.push(entry);
    else orphans.push(entry.id);
  });
  return { lines: lines, milestones: milestones, orphans: orphans };
}

/* Stato calcolato. `manual` conserva la casella scritta; `done` per un passo
   manuale è la casella stessa, per uno dimostrabile è la prova. */
function compute(markdown, io) {
  const parsed = parse(markdown);
  const reader = io || ioFrom(__dirname);
  let done = 0;
  let total = 0;
  let manual = 0;
  const milestones = parsed.milestones.map(function (milestone) {
    let closed = 0;
    const steps = milestone.steps.map(function (step) {
      const state = statusOf(ruleOf(step.id), reader);
      const finished = state.manual ? step.done : !!state.done;
      if (finished) closed += 1;
      if (state.manual) manual += 1;
      total += 1;
      return {
        id: step.id,
        title: step.title,
        done: finished,
        declared: step.done,
        manual: state.manual,
        missing: state.missing,
        lineIndex: step.lineIndex
      };
    });
    done += closed;
    return { id: milestone.id, title: milestone.title, steps: steps, done: closed, total: steps.length };
  });
  return {
    milestones: milestones,
    totals: {
      done: done,
      total: total,
      open: total - done,
      manual: manual,
      percent: total ? Math.round((done / total) * 100) : 0
    }
  };
}

function riepilogoLine(totals) {
  return '<!-- riepilogo: ' + totals.done + '/' + totals.total + ' chiusi · ' + totals.percent + '% -->';
}

function statoLine(milestone) {
  return '<!-- stato: ' + milestone.done + '/' + milestone.total + ' chiusi -->';
}

/* Riscrittura: caselle dei soli passi dimostrabili, righe di riepilogo e di
   stato alle milestone. La prosa non viene toccata. */
function apply(markdown, io) {
  const source = String(markdown == null ? '' : markdown);
  const result = compute(source, io);
  const parsed = parse(source);
  const lines = parsed.lines.slice();
  const replacements = {};
  const inserts = {};
  const changed = [];

  result.milestones.forEach(function (milestone) {
    milestone.steps.forEach(function (step) {
      if (step.manual) return;
      const line = lines[step.lineIndex];
      const wanted = (step.done ? '- [x] ' : '- [ ] ');
      const next = line.replace(/^- \[[ xX]\] /, wanted);
      if (next !== line) {
        lines[step.lineIndex] = next;
        changed.push(step.id);
      }
    });
  });

  let riepilogoAt = -1;
  lines.forEach(function (line, index) {
    if (riepilogoAt < 0 && RIEPILOGO.test(line)) riepilogoAt = index;
  });
  const riepilogo = riepilogoLine(result.totals);
  if (riepilogoAt >= 0) {
    if (lines[riepilogoAt] !== riepilogo) {
      replacements[riepilogoAt] = riepilogo;
      changed.push('riepilogo');
    }
  } else {
    /* Senza riepilogo lo si mette dopo il titolo. */
    let titleAt = lines.findIndex(function (line) { return line.indexOf('# ') === 0; });
    if (titleAt < 0) titleAt = 0;
    inserts[titleAt] = riepilogo;
    changed.push('riepilogo');
  }

  /* Il documento può ricevere righe nuove: lo stato di una milestone va
     sempre subito dopo la sua intestazione, non all'index letto all'inizio. */
  const headings = parse(lines.join('\n')).milestones;
  result.milestones.forEach(function (milestone) {
    const headingAt = headings.find(function (m) { return m.id === milestone.id; });
    if (!headingAt) return;
    const at = headingAt.lineIndex;
    const wanted = statoLine(milestone);
    /* La riga di stato sta fra l'intestazione e il primo passo: si cerca lì,
       saltando le righe vuote, così una riga vuota dopo il titolo non
       produce un secondo «stato». */
    let foundAt = -1;
    for (let i = at + 1; i < lines.length && i <= at + 6; i += 1) {
      if (HEADING.test(lines[i]) || STEP.test(lines[i])) break;
      if (STATO.test(lines[i])) { foundAt = i; break; }
    }
    if (foundAt >= 0) {
      if (lines[foundAt] !== wanted) {
        replacements[foundAt] = wanted;
        changed.push(milestone.id + '-stato');
      }
    } else {
      inserts[at] = wanted;
      changed.push(milestone.id + '-stato');
    }
  });

  const out = [];
  lines.forEach(function (line, index) {
    out.push(Object.prototype.hasOwnProperty.call(replacements, index) ? replacements[index] : line);
    if (Object.prototype.hasOwnProperty.call(inserts, index)) out.push(inserts[index]);
  });

  const next = out.join('\n');
  return { markdown: next, changed: changed, result: result };
}

/* Coerenza della definizione: le cose che il calcolo non può inventarsi. */
function validate(markdown) {
  const problems = [];
  const parsed = parse(markdown);
  const seen = new Set();
  if (!parsed.milestones.length) problems.push('nessuna milestone: il file deve avere intestazioni «## M1 — …»');
  parsed.milestones.forEach(function (milestone) {
    if (!milestone.steps.length) problems.push(milestone.id + ': nessun passo');
    milestone.steps.forEach(function (step) {
      if (seen.has(step.id)) problems.push(step.id + ': identificativo ripetuto');
      seen.add(step.id);
      const rule = ruleOf(step.id);
      if (!rule) problems.push(step.id + ': nessuna regola in roadmap.js');
      else if (!rule.manual && !(rule.evidence || []).length) problems.push(step.id + ': regola senza prove');
    });
  });
  RULES.forEach(function (rule) {
    if (!seen.has(rule.id)) problems.push(rule.id + ': regola senza passo in ROADMAP.md');
  });
  if (parsed.orphans.length) problems.push('passi fuori da una milestone: ' + parsed.orphans.join(', '));
  return problems;
}

/* Tabella compatta per il riepilogo del workflow. */
function summaryTable(result) {
  const rows = ['| Milestone | Chiusi |', '| --- | --- |'];
  result.milestones.forEach(function (milestone) {
    rows.push('| ' + milestone.id + ' — ' + milestone.title + ' | ' + milestone.done + '/' + milestone.total + ' |');
  });
  rows.push('| **Totale** | **' + result.totals.done + '/' + result.totals.total +
    ' (' + result.totals.percent + '%)** |');
  if (result.totals.manual) rows.push('| di cui manuali | ' + result.totals.manual + ' |');
  return rows.join('\n');
}

module.exports = {
  RULES,
  HEADING,
  STEP,
  ruleOf,
  ioFrom,
  count,
  checkEvidence,
  statusOf,
  parse,
  compute,
  apply,
  validate,
  summaryTable,
  riepilogoLine,
  statoLine
};
