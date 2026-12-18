'use strict';
/* HEALTH-04 — evidenze PubMed legate ai contesti decisionali: schemi,
   alimenti, ricette, protocolli gara e note sull'andamento. Un'evidenza
   salvata si ritrova dal contesto a cui è legata; e la citazione senza `id`
   ora arriva al server col salvataggio per differenza (F-064). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const evidence = require('../evidence.js');
const patch = require('../statepatch.js');

test('evidenza: identificativo dal PMID, indirizzo PubMed e collegamenti puliti', function () {
  assert.equal(evidence.studyId({ pmid: '39012345' }), 'pmid_39012345');
  assert.equal(evidence.studyId({ id: 'pmid_1', pmid: '1' }), 'pmid_1');
  assert.equal(evidence.studyId({ pmid: 'abc' }), '', 'un PMID non numerico non è un identificativo');
  assert.equal(evidence.pubmedUrl({ pmid: '39012345' }), 'https://pubmed.ncbi.nlm.nih.gov/39012345/');
  assert.equal(evidence.pubmedUrl({ url: 'javascript:alert(1)' }), '', 'l’indirizzo si costruisce dal PMID, non dal link salvato');

  const links = evidence.cleanLinks({
    schemes: [' s1 ', 's1', 7, { x: 1 }, null, 's2'],
    foods: 'f1',
    unknown: ['x']
  });
  assert.deepEqual(links.schemes, ['s1', '7', 's2'], 'solo testi, senza doppioni');
  assert.deepEqual(links.foods, [], 'una lista non è un elenco');
  assert.deepEqual(links.recipes, []);
  assert.deepEqual(links.protocols, []);
  assert.deepEqual(links.notes, []);
  assert.ok(!('unknown' in links), 'i contesti sono quelli noti');

  const study = evidence.cleanStudy({
    pmid: '39012345', title: '  Carboidrati   in gara ', year: '2024', journal: 'Sports',
    authors: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'], doi: '10.1/x',
    url: 'javascript:alert(1)', links: { schemes: ['s1'] }, extra: 'conservato'
  });
  assert.equal(study.id, 'pmid_39012345');
  assert.equal(study.title, 'Carboidrati in gara');
  assert.equal(study.url, 'https://pubmed.ncbi.nlm.nih.gov/39012345/', 'il link salvato non si usa');
  assert.equal(study.authors.length, 8, 'al massimo otto autori');
  assert.deepEqual(study.links.schemes, ['s1']);
  assert.equal(study.extra, 'conservato', 'un campo che non si conosce resta');
  assert.equal(evidence.cleanStudy({}), null, 'senza PMID né id non è un’evidenza');
  assert.equal(evidence.cleanStudy({ id: 'x', url: 'javascript:alert(1)' }).url, '', 'un link non https si scarta');
});

test('collegare e togliere: copia nuova, nessun doppione, atleta davanti a protocolli e note', function () {
  const study = { pmid: '42', title: 'Prova', links: { schemes: [] } };
  const linked = evidence.link(study, 'schemes', 's1');
  assert.deepEqual(linked.links.schemes, ['s1']);
  assert.deepEqual(study.links.schemes, [], 'l’evidenza di partenza non si tocca');
  assert.deepEqual(evidence.link(linked, 'schemes', 's1').links.schemes, ['s1'], 'un collegamento doppio non si ripete');
  assert.equal(evidence.targetKey('protocols', 'a1', 'race_9'), 'a1:race_9');
  assert.equal(evidence.targetKey('notes', 'a1', 'an_9'), 'a1:an_9');
  assert.equal(evidence.targetKey('schemes', 'a1', 's1'), 's1');
  const withProtocol = evidence.link(linked, 'protocols', 'a1:race_9');
  assert.deepEqual(evidence.linksOf(withProtocol).protocols, ['a1:race_9']);
  const removed = evidence.unlink(withProtocol, 'schemes', 's1');
  assert.deepEqual(removed.links.schemes, []);
  assert.deepEqual(removed.links.protocols, ['a1:race_9'], 'togliere uno non tocca gli altri');
  assert.equal(evidence.link(study, 'sconosciuto', 'x'), null);
  assert.equal(evidence.unlink(study, 'schemes', ''), null);
});

test('dal contesto si ritrova l’evidenza, e dalla libreria si vede a cosa è legata', function () {
  const state = {
    schemes: [{ id: 's1', name: 'Giorno gara' }],
    foods: [{ id: 'f1', name: 'Maltodestrine' }],
    recipes: [{ id: 'r1', name: 'Riso e pollo' }],
    athletes: [{
      id: 'a1', name: 'Anna',
      raceStrategies: [{ id: 'race_1', title: 'Gran Fondo', date: '2027-01-10' }],
      annotations: [{ id: 'an_1', date: '2026-12-01', text: 'Taglio settimana' }],
      notes: []
    }, { id: 'a2', name: 'Bruno', raceStrategies: [], annotations: [] }],
    savedStudies: []
  };
  let study = evidence.cleanStudy({ pmid: '101', title: 'Carboidrati in gara', year: '2024', journal: 'J Sports' });
  study = evidence.link(study, 'schemes', 's1');
  study = evidence.link(study, 'foods', 'f1');
  study = evidence.link(study, 'recipes', 'r1');
  study = evidence.link(study, 'protocols', 'a1:race_1');
  study = evidence.link(study, 'notes', 'a1:an_1');
  study = evidence.link(study, 'schemes', 's_sparito');
  state.savedStudies = [study, evidence.cleanStudy({ pmid: '202', title: 'Altro' })];

  assert.equal(evidence.linkedStudies(state, 'schemes', 's1').total, 1);
  assert.equal(evidence.linkedStudies(state, 'schemes', 's1').studies[0].title, 'Carboidrati in gara');
  assert.equal(evidence.linkedStudies(state, 'foods', 'f1').total, 1);
  assert.equal(evidence.linkedStudies(state, 'recipes', 'r1').total, 1);
  assert.equal(evidence.linkedStudies(state, 'protocols', 'a1:race_1').total, 1);
  assert.equal(evidence.linkedStudies(state, 'notes', 'a1:an_1').total, 1);
  assert.equal(evidence.linkedStudies(state, 'schemes', 's2').total, 0);
  assert.equal(evidence.linkedStudies(state, 'protocols', 'a2:race_1').total, 0, 'il protocollo di un altro atleta non c’entra');
  assert.deepEqual(evidence.linkedStudies(state, 'sconosciuto', 's1'), { total: 0, studies: [] });

  const protocol = evidence.resolve(state, 'protocols', 'a1:race_1');
  assert.equal(protocol.name, 'Anna · Gran Fondo');
  assert.equal(protocol.missing, false);
  const note = evidence.resolve(state, 'notes', 'a1:an_1');
  assert.match(note.name, /Anna · 2026-12-01 · Taglio settimana/);
  const missing = evidence.resolve(state, 'schemes', 's_sparito');
  assert.equal(missing.missing, true, 'un contesto eliminato si vede come mancante');
  const targets = evidence.studyTargets(state, state.savedStudies[0]);
  assert.equal(targets.length, 6);
  assert.ok(targets.some(function (t) { return t.kind === 'schemes' && t.targetId === 's_sparito' && t.missing; }));
  assert.equal(evidence.studyTargets(state, state.savedStudies[1]).length, 0);
});

test('salvataggio per differenza: un’evidenza senza id si unisce per PMID (F-064)', function () {
  const legacy = { pmid: '777', title: 'Vecchia citazione', year: '2020' };
  const state = { athletes: [], schemes: [], foods: [], savedStudies: [legacy], groups: [], recipes: [], racePlans: [] };
  /* Prima della correzione la voce senza `id` restava fuori dal salvataggio:
     ora la chiave è il PMID, come nel client (`diffKey`). */
  assert.equal(patch.keyOf(legacy), 'pmid_777');
  const withLinks = Object.assign({}, legacy, { links: { schemes: ['s1'], foods: [], recipes: [], protocols: [], notes: [] } });
  const merged = patch.merge(state, { savedStudies: { upsert: [{ item: withLinks, base: legacy }], remove: [] } });
  assert.equal(merged.applied, 1);
  assert.deepEqual(merged.conflicts, []);
  assert.deepEqual(merged.collections.savedStudies[0].links.schemes, ['s1'], 'il collegamento arriva al server');
  assert.equal(merged.collections.savedStudies.length, 1, 'nessun doppione');

  const added = patch.merge(state, { savedStudies: { upsert: [{ item: { pmid: '888', title: 'Nuova' } }], remove: [] } });
  assert.equal(added.collections.savedStudies.length, 2, 'una citazione nuova si aggiunge');
  const removed = patch.merge(state, { savedStudies: { upsert: [], remove: ['pmid_777'] } });
  assert.equal(removed.collections.savedStudies.length, 0, 'si toglie per PMID');

  const changedServer = Object.assign({}, legacy, { title: 'Titolo cambiato da altri' });
  const conflict = patch.merge(
    Object.assign({}, state, { savedStudies: [changedServer] }),
    { savedStudies: { upsert: [{ item: withLinks, base: legacy }], remove: [] } }
  );
  assert.equal(conflict.applied, 0);
  assert.equal(conflict.conflicts.length, 1, 'la voce cambiata da un altro non si sovrascrive');
  assert.equal(conflict.conflicts[0].id, '777');
  assert.equal(conflict.conflicts[0].name, 'Vecchia citazione');
});

test('interfaccia: il contesto mostra e collega le evidenze, la libreria dice dove sono legate', function () {
  const root = path.join(__dirname, '..');
  const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };
  const app = read('app.js');
  assert.match(app, /function evidenceBlock\(kind, targetId, note, options\)/, 'il riquadro delle evidenze collegate');
  assert.match(app, /data-evidence-pick="/, 'il menù per collegare un’evidenza salvata');
  assert.match(app, /data-evidence-unlink="/, 'il comando per togliere il collegamento');
  assert.match(app, /evidenceBlock\('schemes', sc\.id/, 'lo schema mostra le evidenze collegate');
  assert.match(app, /evidenceBlock\('foods', food\.id/, 'la scheda alimento mostra le evidenze collegate');
  assert.match(app, /FC\.evidence = \{/, 'le viste aggiuntive disegnano lo stesso riquadro');
  assert.match(app, /function diffKey\(item\)/, 'la chiave del salvataggio per differenza con il PMID');
  assert.match(app, /window\.FCEvidence\.cleanStudy\(foundStudy\)/, 'la citazione salvata prende l’id dal PMID');
  assert.match(app, /book\.studyTargets\(S, study\)/, 'la libreria dice a quali contesti è legata');
  assert.match(app, /Array\.isArray\(d\.savedStudies\)/, 'in conflitto si adotta la versione del server della citazione');
  const recipes = read('extras-recipes.js');
  assert.match(recipes, /FC\.evidence\.block\('recipes', recipe\.id/, 'la ricetta ritrova le sue evidenze');
  const product = read('extras-product.js');
  assert.match(product, /evidence\(a,'protocols',a\.id,r\.id/, 'il protocollo gara ritrova le sue evidenze');
  const governance = read('extras-governance.js');
  assert.match(governance, /annotationRows\(a\.annotations, a\.id\)/, 'la nota sull’andamento porta le sue evidenze');
  assert.match(governance, /FC\.evidence\.block\(\s*'notes'/, 'le evidenze della nota');
  const html = read('index.html');
  assert.ok(html.indexOf('evidence.js') > 0 && html.indexOf('evidence.js') < html.indexOf('app.js'), 'evidence.js si carica prima di app.js');
  assert.match(read('sw.js'), /'\/evidence\.js'/, 'evidence.js è fra i file offline');
});

test('HTTP: l’evidenza legata a schema, alimento, ricetta, protocollo e nota si ritrova dal contesto', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'evidence-links-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, NODE_ENV: 'test', FC_DISABLE_JOBS: '1', COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  /* Il server si spegne senza lasciare la prova appesa: se è già uscito (anche
     per un segnale) non si aspetta un evento che non arriva più, e tre secondi
     sono il tetto all'attesa. */
  async function stop() {
    if (!child || child.exitCode != null || child.signalCode != null) return;
    const done = once(child, 'exit');
    child.kill('SIGTERM');
    await Promise.race([done, new Promise(resolve => setTimeout(resolve, 3000))]);
  }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null || child.signalCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    return { status: response.status, body: await response.json() };
  }
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token; }

  await start();
  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  assert.ok(admin, 'l’amministratore entra');
  const initial = (await request('GET', '/api/state', coach)).body;
  const athlete = initial.athletes[0];
  const schemeId = initial.schemes[0].id;
  const foodId = initial.foods[0].id;
  const recipeId = (initial.recipes || [])[0].id;
  assert.ok(recipeId, 'il catalogo ricette c’è');

  /* La nota sull'andamento e il protocollo gara nascono dai loro endpoint:
     così i bersagli sono quelli veri, non inventati dalla prova. */
  const note = await request('POST', '/api/annotations', coach, { athleteId: athlete.id, date: '2026-12-01', text: 'Taglio settimana prima della gara' });
  assert.equal(note.status, 200, JSON.stringify(note.body));
  const noteId = note.body.annotation.id;
  const raceDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const race = await request('POST', '/api/product/race', coach, {
    athleteId: athlete.id, title: 'Gran Fondo QA', date: raceDate, start: '08:00',
    rows: [{ minute: 20, product: 'Gel provato', carbs: 25, fluid: 250, place: 'tasca' }]
  });
  assert.equal(race.status, 200, JSON.stringify(race.body));
  const raceId = race.body.raceStrategies[race.body.raceStrategies.length - 1].id;
  const protocolKey = athlete.id + ':' + raceId;
  const noteKey = athlete.id + ':' + noteId;

  /* La citazione si salva per differenza (il percorso del client): lo studio
     non ha `id`, solo il PMID, e arriva al server con i suoi collegamenti. */
  const study = {
    pmid: '39012345', title: 'Carboidrati in gara: una prova', year: '2024',
    journal: 'Journal of Sports Nutrition', authors: ['Anna Rossi'], doi: '10.1000/qa',
    url: 'javascript:alert(1)',
    links: { schemes: [schemeId], foods: [foodId], recipes: [recipeId], protocols: [protocolKey], notes: [noteKey] }
  };
  const saved = await request('PUT', '/api/state', coach, {
    collections: { savedStudies: { upsert: [{ item: study }], remove: [] } }
  });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.equal(saved.body.applied, 1, 'la citazione senza id entra nel salvataggio per differenza');
  assert.deepEqual(saved.body.conflicts, []);

  const after = (await request('GET', '/api/state', coach)).body;
  const stored = after.savedStudies.find(function (row) { return row.pmid === '39012345'; });
  assert.ok(stored, 'la citazione salvata è nell’archivio');
  assert.equal(stored.id, 'pmid_39012345', 'il server le dà l’identificativo dal PMID');
  assert.equal(stored.url, 'https://pubmed.ncbi.nlm.nih.gov/39012345/', 'l’indirizzo si costruisce dal PMID');
  assert.deepEqual(stored.links.schemes, [schemeId]);
  assert.deepEqual(stored.links.foods, [foodId]);
  assert.deepEqual(stored.links.recipes, [recipeId]);
  assert.deepEqual(stored.links.protocols, [protocolKey]);
  assert.deepEqual(stored.links.notes, [noteKey]);

  /* Il contesto la ritrova: la stessa regola pura dell'interfaccia. */
  assert.equal(evidence.linkedStudies(after, 'schemes', schemeId).total, 1);
  assert.equal(evidence.linkedStudies(after, 'foods', foodId).total, 1);
  assert.equal(evidence.linkedStudies(after, 'recipes', recipeId).total, 1);
  assert.equal(evidence.linkedStudies(after, 'protocols', protocolKey).total, 1);
  assert.equal(evidence.linkedStudies(after, 'notes', noteKey).total, 1);
  assert.ok(evidence.resolve(after, 'protocols', protocolKey).name.indexOf('Gran Fondo QA') >= 0, 'il protocollo risolve il nome');
  assert.equal(evidence.studyTargets(after, stored).length, 5);

  /* Una voce con collegamenti sporchi si ripulisce: niente doppioni, niente
     contesti sconosciuti, niente testi vuoti. */
  const cleaned = await request('PUT', '/api/state', coach, {
    collections: { savedStudies: { upsert: [{ item: { pmid: '500', title: 'Con collegamenti sporchi', links: { schemes: [schemeId, schemeId, 's_altro'], soups: ['x'], notes: ['', 5] } } }], remove: [] } }
  });
  assert.equal(cleaned.status, 200);
  const stateWithJunk = (await request('GET', '/api/state', coach)).body;
  const junk = stateWithJunk.savedStudies.find(function (row) { return row.pmid === '500'; });
  assert.deepEqual(junk.links.schemes, [schemeId, 's_altro']);
  assert.deepEqual(junk.links.notes, ['5']);
  assert.ok(!('soups' in junk.links), 'un contesto sconosciuto non resta');

  /* Togliere un collegamento non tocca gli altri, e l'evidenza resta. */
  const unlinked = evidence.unlink(stored, 'schemes', schemeId);
  const savedAgain = await request('PUT', '/api/state', coach, {
    collections: { savedStudies: { upsert: [{ item: unlinked, base: stored }], remove: [] } }
  });
  assert.equal(savedAgain.status, 200, JSON.stringify(savedAgain.body));
  const later = (await request('GET', '/api/state', coach)).body;
  const changed = later.savedStudies.find(function (row) { return row.pmid === '39012345'; });
  assert.deepEqual(changed.links.schemes, [], 'il collegamento tolto non c’è più');
  assert.deepEqual(changed.links.protocols, [protocolKey], 'gli altri collegamenti restano');
  assert.equal(evidence.linkedStudies(later, 'protocols', protocolKey).total, 1);

  /* Due persone cambiano la stessa citazione: chi arriva secondo riceve il
     conflitto e la versione del server nella risposta (`savedStudies`), così
     l'interfaccia adotta quella e non tiene un collegamento che non c'è più. */
  const secondCoach = await login('coach', coachPass);
  const firstEdit = evidence.unlink(changed, 'notes', noteKey);
  const firstSave = await request('PUT', '/api/state', coach, {
    collections: { savedStudies: { upsert: [{ item: firstEdit, base: changed }], remove: [] } }
  });
  assert.equal(firstSave.status, 200, JSON.stringify(firstSave.body));
  assert.equal(firstSave.body.applied, 1);
  const secondEdit = evidence.unlink(changed, 'foods', foodId);
  const secondSave = await request('PUT', '/api/state', secondCoach, {
    collections: { savedStudies: { upsert: [{ item: secondEdit, base: changed }], remove: [] } }
  });
  assert.equal(secondSave.status, 200, JSON.stringify(secondSave.body));
  assert.equal(secondSave.body.applied, 0, 'la voce cambiata da un altro non si sovrascrive');
  assert.equal(secondSave.body.conflicts.length, 1);
  assert.equal(secondSave.body.conflicts[0].collection, 'savedStudies');
  assert.ok(Array.isArray(secondSave.body.savedStudies), 'la risposta porta le citazioni del server');
  const winner = secondSave.body.savedStudies.find(function (row) { return row.pmid === '39012345'; });
  assert.deepEqual(winner.links.notes, [], 'vince la versione del server');
  assert.deepEqual(winner.links.foods, [foodId], 'la modifica perdente non resta salvata');

  /* Rimuovere l'evidenza la toglie anche dal contesto. */
  const removed = await request('PUT', '/api/state', coach, {
    collections: { savedStudies: { upsert: [], remove: ['pmid_39012345'] } }
  });
  assert.equal(removed.status, 200);
  const gone = (await request('GET', '/api/state', coach)).body;
  assert.ok(!gone.savedStudies.some(function (row) { return row.pmid === '39012345'; }));
  assert.equal(evidence.linkedStudies(gone, 'protocols', protocolKey).total, 0);

  /* La separazione dei compiti resta: il coach collega l'evidenza agli schemi
     senza poterli scrivere; l'atleta non riscrive l'archivio. */
  const coachScheme = await request('PUT', '/api/state', coach, {
    collections: { schemes: { upsert: [{ item: { id: 's_qa', name: 'QA', load: 'moderato', meals: [] } }], remove: [] } }
  });
  assert.equal(coachScheme.status, 403);
  assert.equal(coachScheme.body.code, 'nutrition-role-required');
  const athletePass = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athlete.id, code: athletePass })).status, 200);
  const athleteToken = await login(initial.auth[athlete.id].user, athletePass);
  const athleteSave = await request('PUT', '/api/state', athleteToken, { collections: { savedStudies: { upsert: [], remove: [] } } });
  assert.equal(athleteSave.status, 403);
  assert.equal((await request('PUT', '/api/state', '', { collections: { savedStudies: { upsert: [], remove: [] } } })).status, 401);
});
