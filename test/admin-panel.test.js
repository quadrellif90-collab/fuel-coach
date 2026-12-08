'use strict';
/* Il pannello «Sistema» e la presa in carico dall'interfaccia: rotte che il
   server esponeva già senza che nessuna schermata le usasse. Il test è un
   contratto sui file: se il pannello, lo script servito o la voce del service
   worker spariscono, la CI diventa rossa invece di lasciare una scheda vuota
   in produzione. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const read = rel => fs.readFileSync(rel, 'utf8');

test('il pannello Sistema legge stato, quote e riparazioni e sta in Amministrazione', () => {
  const admin = read('extras-admin.js');
  for (const route of ['/api/admin/system', '/api/admin/quotas', '/api/admin/repairs']) {
    assert.ok(admin.includes(route), 'rotta non usata dal pannello: ' + route);
  }
  assert.match(admin, /confirm:\s*true/, 'la riparazione si conferma prima di toccare l’archivio');
  const app = read('app.js');
  assert.ok(app.includes("{ id: 'sistema', label: 'Sistema' }"), 'tab Sistema assente');
  assert.ok(app.includes('FCAdmin.load()'), 'il pannello non viene caricato');
  assert.ok(app.includes('FCAdmin.pane()'), 'il pannello non viene disegnato');
  assert.ok(app.includes('FCAdmin.reset()'), 'le caselle spuntate resterebbero da una visita all’altra');
  assert.ok(admin.includes('/api/admin/handoff'), 'il passaggio tecnico non usa la rotta riservata');
  assert.ok(app.includes("{ id: 'passaggio', label: 'Passaggio tecnico' }"), 'tab del passaggio assente');
  assert.ok(app.includes('FCAdmin.loadHandoff()'), 'il passaggio non viene caricato');
  assert.ok(app.includes('FCAdmin.handoffPane()'), 'il passaggio non viene mostrato');
});

test('Stato del sistema e Quote sono righe, non tabelle larghe', () => {
  /* Anche queste due tabelle uscivano dalla scheda a 430 pt: la colonna «Stato»
     e il valore finivano fuori e il testo si tagliava a metà parola. */
  const admin = read('extras-admin.js');
  assert.ok(!admin.includes('<th>Cosa</th><th>Stato</th><th>Valore</th>'), 'la tabella «Stato del sistema» è ancora larga');
  assert.ok(!admin.includes('<th>Cosa</th><th>In uso</th><th>Tetto</th><th>Stato</th>'), 'la tabella «Quote» è ancora larga');
  assert.ok(admin.includes('function statusCard') && admin.includes('function quotasCard'), 'le due schede devono restare');
});

test('lo script del pannello è caricato, precaricato, servito e copiato nell’immagine', () => {
  assert.ok(read('index.html').includes('extras-admin.js?v='), 'script non caricato da index.html');
  assert.ok(read('sw.js').includes("'/extras-admin.js'"), 'script non precaricato: senza rete il pannello non c’è');
  assert.ok(read('server.js').includes("'/extras-admin.js':"), 'script non servito dal server');
  assert.ok(read('Dockerfile').includes('extras-admin.js'), 'file non copiato nell’immagine');
  assert.ok(read('Dockerfile').includes('ops/Passaggio-Fuel-Coach.md'), 'il documento del passaggio non entra nell’immagine');
  assert.ok(read('ops/Passaggio-Fuel-Coach.md').startsWith('# Passaggio di consegne'), 'documento operativo assente');
});

test('la copia si controlla dal pannello prima di ripristinarla', () => {
  /* La rotta `/api/admin/snapshot-check` esisteva senza che nessuna schermata la
     usasse: una copia si poteva solo ripristinare, mai controllare. */
  const app = read('app.js');
  assert.ok(app.includes('/api/admin/snapshot-check'), 'il pannello non usa il controllo della copia');
  assert.match(app, /data-act="adminCheckCopy"/, 'manca «Controlla» nella riga della copia');
  assert.match(app, /data-label="copia del /, 'il controllo non dice quale copia ha controllato');
  const server = read('server.js');
  const route = server.slice(server.indexOf("'/api/admin/snapshot-check'"));
  assert.match(route.slice(0, 1200), /sbOffsiteOpen/, 'il controllo non legge una copia dallo Storage');
  assert.match(route.slice(0, 1200), /sbHistoryGet/, 'il controllo non legge una copia dallo storico');
});

test('il passaggio tecnico parla solo di questo prodotto', () => {
  const doc = read('ops/Passaggio-Fuel-Coach.md');
  /* La nota si legge dentro l'app: un rimando a un'altra cartella o a un altro
     progetto (o una nota di lavorazione interna) non c'entra e confonde chi
     amministra. */
  assert.doesNotMatch(doc, /\.\.\//, 'il documento rimanda fuori dal progetto');
  assert.doesNotMatch(doc, /Mobilit[àa]/i, 'il documento nomina un altro progetto');
  assert.doesNotMatch(doc, /scratchpad|--preview|freemilk/i, 'il documento porta note di lavorazione interne');
  assert.doesNotMatch(doc, /\bcommit\b|\bpush\b/i, 'il documento parla di versionamento, non dell’installazione');
  /* Il lettore del markdown non rende le tabelle: una tabella nel documento si
     vedrebbe con le barre verticali a vista. */
  assert.doesNotMatch(doc, /^\|/m, 'il documento usa una tabella, che il pannello non sa rendere');
});

test('il passaggio tecnico si legge come un documento, non come markdown grezzo', () => {
  const admin = read('extras-admin.js');
  assert.match(admin, /function handoffHtml\(/, 'il markdown non viene letto');
  /* L'ordine conta: prima si sfugge il testo, poi si riconoscono i marcatori.
     Al contrario, il documento potrebbe introdurre HTML nella pagina. */
  assert.match(admin, /return esc\(s\)[\s\S]{0,120}replace\(\/`/, 'il testo va sfuggito prima dei marcatori');
  /* Una voce di elenco lunga continua sulla riga dopo: senza questo, ogni a capo
     del sorgente diventava un paragrafo e la voce si spezzava in due. */
  assert.match(admin, /function continued\(\)/, 'manca il riconoscimento della riga di continuazione');
  assert.match(admin, /buf\[buf\.length - 1\] = \(buf\[buf\.length - 1\] \+ ' ' \+ line\)/,
    'la riga che continua una voce va unita alla voce, non aperta come paragrafo');
  assert.match(admin, /\^\\s\*\[-\*\]\\s\+/, 'una voce rientrata deve restare una voce');
  /* I sei passi numerati del documento andavano a capo come un paragrafo solo:
     il lettore ora riconosce anche gli elenchi numerati. */
  assert.match(admin, /\^\\s\*\\d\+\[\.\)\]/, 'manca il riconoscimento degli elenchi numerati');
  assert.doesNotMatch(admin, /max-height:70vh/, 'il documento non va chiuso in una casella che scorre da sola');
  assert.ok(read('index.html').includes('.handoff-doc{'), 'il documento non ha uno stile leggibile');
});

test('la presa in carico non chiude la richiesta e non blocca la risposta', () => {
  const C = require('../coaching.js');
  const athlete = {
    id: 'a1',
    planRequests: [{ id: 'r1', status: 'open', date: '2026-12-01', reason: 'lavoro', createdAt: 1 }]
  };
  const taken = C.takeRequest(athlete, 'r1', { by: 'st_c', at: 5 });
  assert.equal(taken.requests[0].status, 'open', 'la richiesta aspetta ancora una risposta');
  assert.equal(taken.requests[0].takenBy, 'st_c');
  assert.ok(C.takeRequest({ id: 'a1', planRequests: taken.requests }, 'r1', { by: 'st_d' }).error, 'già in carico');
  const P = require('../product.js');
  assert.equal(P.summary({ id: 'a1', planRequests: taken.requests }, '2026-12-01').openRequests, 1,
    'una richiesta presa in carico resta fra quelle aperte');
  assert.match(read('routes/coaching.js'), /request\.status !== 'open' && request\.status !== 'taken'/,
    'la risposta deve funzionare anche su una richiesta presa in carico');
});
