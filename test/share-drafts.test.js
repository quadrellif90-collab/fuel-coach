'use strict';
/* UX-10 — condivisione verso l'app: una pagina condivisa diventa una bozza da
   verificare (nota, ricetta o alimento) che la persona conferma o scarta. La
   condivisione non registra niente da sola: niente pasto, ricetta o alimento
   nuovi finché non si conferma la bozza. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const share = require('../share.js');

test('bozza: dalla condivisione nasce una bozza da verificare, non una registrazione', function () {
  const payload = share.payloadOf({ title: '  Pasta   del sabato ', text: 'Guarda qui', url: 'https://esempio.test/a' });
  assert.equal(payload.title, 'Pasta del sabato');
  assert.equal(payload.note, 'Pasta del sabato\nGuarda qui\nhttps://esempio.test/a');

  const draft = share.draftOf(payload, {
    id: 'sd_1', kind: 'recipe', role: 'atleta', author: 'atleta', athleteId: 'a1', staffId: '', date: '2026-12-18', now: 5
  });
  assert.ok(draft);
  assert.equal(draft.id, 'sd_1');
  assert.equal(draft.kind, 'recipe');
  assert.equal(draft.status, 'draft', 'nasce da verificare');
  assert.equal(draft.ownerKey, 'a:a1');
  assert.equal(draft.author, 'atleta');
  assert.equal(draft.athleteId, 'a1');
  assert.equal(draft.confirmedAt, 0);
  assert.equal(draft.note, payload.note);

  assert.equal(share.draftOf(payload, { id: 'sd_2', kind: 'boh', role: 'coach', staffId: '' }).kind, 'note', 'un tipo sconosciuto è una nota');
  assert.equal(share.draftOf(payload, { id: 'sd_3', kind: 'food', role: 'coach', staffId: '' }).ownerKey, 's:coach');
  assert.equal(share.draftOf(payload, { id: 'sd_4', kind: 'food', role: 'nutrizionista', staffId: 'st_9' }).ownerKey, 's:st_9');
  assert.equal(share.draftOf(payload, { id: 'sd_5', kind: 'note', role: 'atleta', athleteId: '' }), null, 'l’atleta senza identificativo non ha una bozza');
  assert.equal(share.draftOf(payload, { kind: 'note', role: 'atleta', athleteId: 'a1' }), null, 'senza identificativo della bozza non si salva');
  assert.equal(share.draftOf({}, { id: 'sd_6', kind: 'note', role: 'atleta', athleteId: 'a1' }), null, 'niente di condiviso, niente bozza');
  assert.equal(share.draftOf({ url: 'javascript:alert(1)' }, { id: 'sd_7', kind: 'note', role: 'atleta', athleteId: 'a1' }), null, 'un link non http non è testo da salvare');
});

test('conferma, scarto e visibilità: ognuno vede le proprie bozze, l’amministratore tutte', function () {
  const payload = share.payloadOf({ title: 'Barretta', text: 'Da verificare', url: '' });
  const a = share.draftOf(payload, { id: 'sd_a', kind: 'food', role: 'atleta', athleteId: 'a1', now: 1 });
  const b = share.draftOf(payload, { id: 'sd_b', kind: 'note', role: 'coach', staffId: '', now: 2 });
  const list = [a, b];

  assert.deepEqual(share.visibleDrafts(list, { role: 'atleta', athleteId: 'a1' }).map(d => d.id), ['sd_a']);
  assert.deepEqual(share.visibleDrafts(list, { role: 'atleta', athleteId: 'a2' }), []);
  assert.deepEqual(share.visibleDrafts(list, { role: 'coach', athleteId: '', staffId: '' }).map(d => d.id), ['sd_b']);
  assert.deepEqual(share.visibleDrafts(list, { role: 'admin', athleteId: '', staffId: '' }).map(d => d.id), ['sd_a', 'sd_b']);

  const confirmed = share.confirmDraft(a, { now: 7, by: 'atleta' });
  assert.equal(confirmed.status, 'confirmed');
  assert.equal(confirmed.confirmedAt, 7);
  assert.equal(confirmed.confirmedBy, 'atleta');
  assert.equal(a.status, 'draft', 'la bozza di partenza non si tocca');
  assert.equal(share.confirmDraft(confirmed, { now: 8, by: 'atleta' }), null, 'una bozza già confermata non si conferma due volte');
  assert.equal(share.cleanDraft({ id: 'x' }), null, 'senza proprietario non è una bozza');
  assert.equal(share.cleanDraft({ id: 'sd_x', ownerKey: 'a:a1', status: 'strano' }).status, 'draft');

  const many = [];
  for (let i = 0; i < share.MAX_DRAFTS + 5; i += 1) {
    many.push(share.cleanDraft({ id: 'sd_' + i, ownerKey: 'a:a1', title: 'Bozza ' + i }));
  }
  assert.equal(share.visibleDrafts(many, { role: 'atleta', athleteId: 'a1' }).length, share.MAX_DRAFTS);
  assert.equal(share.visibleDrafts(many.concat([b]), { role: 'admin', athleteId: '', staffId: '' }).length, many.length + 1,
    'l’amministratore le vede tutte, oltre il limite per persona');
});

test('interfaccia: il riquadro crea la bozza, mostra Conferma, Scarta e Copia', function () {
  const root = path.join(__dirname, '..');
  const read = function (name) { return fs.readFileSync(path.join(root, name), 'utf8'); };
  const ui = read('extras-share.js');
  assert.match(ui, /data-share="create"/, 'il comando «Crea bozza da verificare»');
  assert.match(ui, /data-share="confirm"/, 'il comando «Conferma»');
  assert.match(ui, /data-share="discard"/, 'il comando «Scarta»');
  assert.match(ui, /data-share-kind="/, 'la scelta del tipo di bozza');
  assert.match(ui, /Crea bozza da verificare/);
  assert.match(ui, /'\/api\/share-drafts'/, 'il comando crea la bozza sul server');
  assert.match(ui, /'\/api\/share-drafts\/' \+ action/, 'conferma e scarto vanno alle loro rotte');
  assert.match(ui, /La condivisione crea una bozza da verificare: non registra niente da sola\. Controlla il testo, poi confermala e copialo dove ti serve/);
  assert.match(ui, /Bozze da verificare/);

  const app = read('app.js');
  assert.match(app, /if \(!Array\.isArray\(S\.shareDrafts\)\) S\.shareDrafts = \[\];/, 'la pagina legge le bozze all’avvio');
  assert.match(app, /shareDrafts: S\.shareDrafts \|\| \[\]/, 'il backup porta le bozze');
  assert.match(app, /Array\.isArray\(data\.shareDrafts\)/, 'il ripristino riporta le bozze');
  const server = read('server.js');
  assert.match(server, /pathname === '\/api\/share-drafts' && req\.method === 'POST'/);
  assert.match(server, /pathname === '\/api\/share-drafts\/confirm'/);
  assert.match(server, /pathname === '\/api\/share-drafts\/discard'/);
  assert.match(read('migrations.js'), /if \(!Array\.isArray\(state\.shareDrafts\)\) state\.shareDrafts = \[\];/);
});

test('HTTP: la bozza condivisa resta dell’atleta, non registra niente e si conferma o scarta', { timeout: 90000 }, async t => {
  const root = path.join(__dirname, '..');
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'share-drafts-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = { ...process.env, PORT: String(port), TZ: 'Europe/Rome', DATA_DIR: directory, NODE_ENV: 'test', FC_DISABLE_JOBS: '1', COACH_PASSWORD: coachPass, ADMIN_PASSWORD: adminPass, SUPABASE_URL: '', SUPABASE_SERVICE_KEY: '' };
  const base = 'http://127.0.0.1:' + port;
  let child;
  async function stop() { if (child && child.exitCode == null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; } }
  t.after(async () => { await stop(); fs.rmSync(directory, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }
  async function request(method, url, token, body) {
    const response = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body == null ? undefined : JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  async function login(user, pass) { const r = await request('POST', '/api/login', '', { user, pass }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.token; }

  await start();
  const coach = await login('coach', coachPass);
  const admin = await login('admin', adminPass);
  const state = (await request('GET', '/api/state', coach)).body;
  const athleteA = state.athletes[0];
  const athleteB = state.athletes[1];
  assert.ok(athleteB, 'servono due atleti per la prova di proprietà');
  const passA = crypto.randomBytes(18).toString('hex');
  const passB = crypto.randomBytes(18).toString('hex');
  assert.equal((await request('POST', '/api/code', coach, { id: athleteA.id, code: passA })).status, 200);
  assert.equal((await request('POST', '/api/code', coach, { id: athleteB.id, code: passB })).status, 200);
  const tokenA = await login(state.auth[athleteA.id].user, passA);
  const tokenB = await login(state.auth[athleteB.id].user, passB);

  /* Prima della bozza l'atleta non ha bozze; senza sessione non si salva. */
  const empty = await request('GET', '/api/share-drafts', tokenA);
  assert.equal(empty.status, 200);
  assert.deepEqual(empty.body.drafts, []);
  assert.equal((await request('POST', '/api/share-drafts', '', { title: 'Senza sessione', text: 'x' })).status, 401);
  assert.equal((await request('POST', '/api/share-drafts', tokenA, {})).status, 400, 'senza testo condiviso non c’è bozza');

  const beforeState = (await request('GET', '/api/state', tokenA)).body;
  const beforeRecipes = (await request('GET', '/api/recipes', tokenA)).body.recipes.length;
  const beforeLog = beforeState.athletes[0].foodLog.length;
  const beforeNotes = beforeState.athletes[0].notes.length;

  const created = await request('POST', '/api/share-drafts', tokenA, {
    kind: 'recipe', title: 'Pasta del sabato', text: 'Guarda questa ricetta', url: 'https://esempio.test/ricetta'
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  const draft = created.body.draft;
  assert.match(draft.id, /^sd_/);
  assert.equal(draft.status, 'draft', 'nasce da verificare');
  assert.equal(draft.kind, 'recipe');
  assert.equal(draft.author, 'atleta');
  assert.equal(created.body.drafts.length, 1);

  /* La condivisione non registra niente da sola: niente pasto, ricetta o nota. */
  const afterState = (await request('GET', '/api/state', tokenA)).body;
  assert.equal(afterState.athletes[0].foodLog.length, beforeLog, 'nessun pasto registrato da solo');
  assert.equal(afterState.athletes[0].notes.length, beforeNotes, 'nessuna nota registrata da sola');
  assert.equal((await request('GET', '/api/recipes', tokenA)).body.recipes.length, beforeRecipes, 'nessuna ricetta registrata da sola');
  assert.equal(afterState.shareDrafts.length, 1, 'la bozza arriva nella pagina dell’atleta');

  /* Un altro atleta non la vede, non la conferma e non la scarta. */
  assert.deepEqual((await request('GET', '/api/share-drafts', tokenB)).body.drafts, []);
  assert.equal((await request('POST', '/api/share-drafts/confirm', tokenB, { id: draft.id })).status, 403);
  assert.equal((await request('POST', '/api/share-drafts/discard', tokenB, { id: draft.id })).status, 403);
  assert.deepEqual((await request('GET', '/api/state', tokenB)).body.shareDrafts, [], 'l’altro atleta non vede la bozza');
  assert.deepEqual((await request('GET', '/api/share-drafts', coach)).body.drafts, [], 'il coach non vede le bozze degli atleti');
  assert.equal((await request('GET', '/api/share-drafts', admin)).body.drafts.length, 1, 'l’amministratore le vede tutte');
  assert.deepEqual((await request('GET', '/api/state', coach)).body.shareDrafts, [], 'la lettura intera del coach non porta le bozze degli atleti');
  assert.deepEqual((await request('GET', '/api/state', admin)).body.shareDrafts.map(d => d.id), [draft.id], 'l’amministratore le riceve tutte');

  /* Conferma: la bozza diventa confermata; una seconda volta è 409. */
  const confirmed = await request('POST', '/api/share-drafts/confirm', tokenA, { id: draft.id });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  assert.equal(confirmed.body.draft.status, 'confirmed');
  assert.ok(confirmed.body.draft.confirmedAt > 0);
  assert.equal(confirmed.body.draft.confirmedBy, 'atleta');
  assert.equal((await request('POST', '/api/share-drafts/confirm', tokenA, { id: draft.id })).status, 409);
  assert.equal((await request('POST', '/api/share-drafts/confirm', tokenA, { id: 'sd_inventato' })).status, 404);

  /* Un tipo sconosciuto è una nota; un link non http si scarta. */
  const plain = await request('POST', '/api/share-drafts', tokenA, {
    kind: 'boh', title: 'Solo testo', text: 'Da leggere', url: 'javascript:alert(1)'
  });
  assert.equal(plain.status, 200);
  assert.equal(plain.body.draft.kind, 'note');
  assert.equal(plain.body.draft.url, '');
  assert.equal(plain.body.drafts.length, 2);

  /* Scarto: la bozza sparisce; una seconda volta è 404. */
  const discarded = await request('POST', '/api/share-drafts/discard', tokenA, { id: plain.body.draft.id });
  assert.equal(discarded.status, 200, JSON.stringify(discarded.body));
  assert.equal(discarded.body.drafts.length, 1);
  assert.equal((await request('POST', '/api/share-drafts/discard', tokenA, { id: plain.body.draft.id })).status, 404);
  assert.equal((await request('POST', '/api/share-drafts/discard', '', { id: draft.id })).status, 401);

  /* La bozza dello staff è sua: l'atleta non la vede; l'amministratore sì. */
  const staffDraft = await request('POST', '/api/share-drafts', coach, {
    kind: 'food', title: 'Barretta da verificare', text: 'Valori da controllare', url: ''
  });
  assert.equal(staffDraft.status, 200, JSON.stringify(staffDraft.body));
  assert.equal(staffDraft.body.draft.kind, 'food');
  assert.equal((await request('GET', '/api/share-drafts', coach)).body.drafts.length, 1);
  assert.deepEqual((await request('GET', '/api/share-drafts', tokenA)).body.drafts.map(d => d.id), [draft.id]);
  assert.equal((await request('POST', '/api/share-drafts/confirm', tokenA, { id: staffDraft.body.draft.id })).status, 403, 'la bozza dello staff non è dell’atleta');
  assert.equal((await request('POST', '/api/share-drafts/confirm', admin, { id: staffDraft.body.draft.id })).status, 200, 'l’amministratore può confermarla');
  assert.equal((await request('GET', '/api/share-drafts', coach)).body.drafts[0].status, 'confirmed');

  /* Un archivio intero mandato dallo staff non tocca le bozze altrui: le sue
     si riportano, quelle degli altri restano come sono, anche se il corpo ne
     porta una contraffatta con la chiave di un altro. */
  const coachState = (await request('GET', '/api/state', coach)).body;
  const forged = Object.assign({}, staffDraft.body.draft, {
    id: 'sd_forgiata', title: 'Titolo manomesso', ownerKey: 'a:' + athleteA.id
  });
  const restored = await request('PUT', '/api/state', coach, Object.assign({}, coachState, { shareDrafts: [forged] }));
  assert.equal(restored.status, 200, JSON.stringify(restored.body));
  const athleteDrafts = (await request('GET', '/api/share-drafts', tokenA)).body.drafts;
  assert.deepEqual(athleteDrafts.map(d => d.id), [draft.id], 'la bozza dell’atleta resta sua');
  assert.equal(athleteDrafts[0].status, 'confirmed', 'lo stato confermato non si perde');
  assert.equal(athleteDrafts[0].title, draft.title, 'il titolo non è stato manomesso');
  assert.deepEqual((await request('GET', '/api/share-drafts', coach)).body.drafts, [], 'l’archivio intero toglie solo le bozze di chi lo manda');
  assert.equal((await request('GET', '/api/share-drafts', admin)).body.drafts.length, 1, 'resta solo la bozza dell’atleta');
});
