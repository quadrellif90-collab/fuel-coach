'use strict';

/* Galleria foto dei progressi: nella scheda Salute l'atleta carica foto con
   data e nota, le vede in timeline e ne confronta due. Le foto sono dati di
   salute con consenso e allegati protetti, visibili solo all'atleta e al suo
   staff; il confronto e la lettura non cambiano l'archivio. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');
const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const health = require('../health.js');
const fieldcrypto = require('../fieldcrypto.js');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex').toString('base64');

test('la foto dei progressi valida data e nota senza inventare valori', function () {
  const bad = health.cleanProgressPhoto({ date: 'ieri', note: 'x' }, '');
  assert.ok(bad.error);
  const ok = health.cleanProgressPhoto({ date: '2026-12-01', note: '  dopo la settimana di carico  ' }, '2026-12-28');
  assert.equal(ok.photo.date, '2026-12-01');
  assert.equal(ok.photo.note, 'dopo la settimana di carico');
  const long = health.cleanProgressPhoto({ date: '2026-12-01', note: 'a'.repeat(500) }, '2026-12-28');
  assert.equal(long.photo.note.length, 240, 'la nota resta breve');
  const fallback = health.cleanProgressPhoto({ note: 'solo nota' }, '2026-12-28');
  assert.equal(fallback.photo.date, '2026-12-28');
  assert.equal(fallback.error, undefined);
});

test('timeline e confronto: ordine per data, distanza in giorni e nessun valore inventato', function () {
  const photos = [
    { id: 'a_1', date: '2026-11-01', note: 'inizio', at: 10 },
    { id: 'a_2', date: '2026-12-01', note: 'dopo un mese', at: 20 },
    { id: 'a_3', date: '2026-11-01', note: 'stessa data', at: 30 },
    { id: 'a_4', date: '', note: 'senza data' }
  ];
  const before = JSON.stringify(photos);
  const sorted = health.sortedProgressPhotos(photos);
  assert.equal(JSON.stringify(photos), before, 'la timeline non modifica le foto');
  assert.deepEqual(sorted.map(function (p) { return p.id; }), ['a_2', 'a_3', 'a_1']);
  const compared = health.compareProgressPhotos(sorted[0], sorted[1]);
  assert.equal(compared.ok, true);
  assert.equal(compared.days, 30, 'novembre → dicembre sono trenta giorni');
  assert.equal(health.compareProgressPhotos(sorted[0], null).ok, false, 'senza due foto non si confronta');
  assert.equal(health.sortedProgressPhotos(null).length, 0);
});

test('nota e data della foto sono sigillate nell’archivio e riaprono con la chiave', function () {
  const state = {
    athletes: [{
      id: 'a1',
      attachments: [{ id: 'a_1', kind: 'progress-photo', name: 'progressi.jpg', date: '2026-12-01', note: 'nota riservata', bytes: 10 }]
    }]
  };
  const sealed = fieldcrypto.sealState(state, { FC_SECRET_KEY: 'a'.repeat(64) });
  const row = sealed.state.athletes[0].attachments[0];
  assert.equal(row.name, undefined);
  assert.equal(row.date, undefined);
  assert.equal(row.note, undefined);
  assert.ok(row.sealed_name && row.sealed_date && row.sealed_note, 'i tre campi della foto sono sigillati');
  const opened = fieldcrypto.openState(JSON.parse(JSON.stringify(sealed.state)), { FC_SECRET_KEY: 'a'.repeat(64) });
  assert.equal(opened.state.athletes[0].attachments[0].note, 'nota riservata');
  assert.equal(opened.state.athletes[0].attachments[0].date, '2026-12-01');
});

test('HTTP: consenso, caricamento, timeline, confronto e visibilità solo atleta e staff', { timeout: 90000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-progress-photos-'));
  const port = portPick();
  const coachPass = crypto.randomBytes(15).toString('hex');
  const adminPass = crypto.randomBytes(15).toString('hex');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: directory,
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: coachPass,
      ADMIN_PASSWORD: adminPass,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '',
      SUPABASE_SERVICE_KEY: ''
    },
    stdio: 'ignore'
  });
  t.after(async () => {
    if (child.exitCode === null) { const done = once(child, 'exit'); child.kill('SIGTERM'); await done; }
    fs.rmSync(directory, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + port;
  let up = false;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    try { if (await waitReady(base)) { up = true; break; } } catch (_) { /* avvio */ }
    if (child.exitCode !== null) break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(up, 'il server non è partito');

  const call = (method, url, token, body) => fetch(base + url, {
    method,
    headers: Object.assign(
      { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
      token ? { Authorization: 'Bearer ' + token } : {}
    ),
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const post = (url, token, body) => call('POST', url, token, body);
  const get = (url, token) => call('GET', url, token);

  const coach = (await (await post('/api/login', '', { user: 'coach', pass: coachPass })).json()).token;
  assert.ok(coach, 'login coach non riuscito');
  const stateBody = await (await get('/api/state', coach)).json();
  const withAuth = (stateBody.athletes || []).filter((a) => stateBody.auth && stateBody.auth[a.id] && stateBody.auth[a.id].user);
  assert.ok(withAuth.length >= 2, 'servono due atleti di esempio con accesso');
  const athlete = withAuth[0];
  const other = withAuth[1];

  async function loginAthlete(entry) {
    const invite = await (await post('/api/invites', coach, { athleteId: entry.id })).json();
    const token = /invito=([A-Za-z0-9_-]+)/.exec(invite.url || '');
    assert.ok(token, 'l’invito non porta il token');
    const pass = 'prova-' + crypto.randomBytes(9).toString('hex');
    assert.equal((await post('/api/invite/' + encodeURIComponent(token[1]), '', { password: pass })).status, 200);
    const session = (await (await post('/api/login', '', { user: stateBody.auth[entry.id].user, pass })).json()).token;
    assert.ok(session, 'login atleta non riuscito');
    return session;
  }
  const mine = await loginAthlete(athlete);
  const theirs = await loginAthlete(other);

  const photoBody = (extra) => Object.assign({
    athleteId: athlete.id,
    date: '2026-12-01',
    note: 'inizio percorso',
    name: 'progressi.png',
    mime: 'image/png',
    data: PNG
  }, extra || {});

  const noConsent = await post('/api/health/progress-photo', mine, photoBody());
  assert.equal(noConsent.status, 409, 'senza consenso ai dati di salute la foto non entra');
  assert.equal((await noConsent.json()).code, 'health-consent');
  assert.equal((await post('/api/me/health-consent', mine, { accept: true })).status, 200);
  assert.equal((await post('/api/me/health-consent', theirs, { accept: true })).status, 200);

  const otherUpload = await post('/api/health/progress-photo', theirs, photoBody({ athleteId: athlete.id }));
  assert.equal(otherUpload.status, 403, 'un altro atleta non carica foto nel profilo di questo');

  const badFormat = await post('/api/health/progress-photo', mine, photoBody({ name: 'nota.txt', mime: 'text/plain', data: Buffer.from('ciao').toString('base64') }));
  assert.equal(badFormat.status, 400);
  assert.match((await badFormat.json()).error, /formato foto/);
  const badDate = await post('/api/health/progress-photo', mine, photoBody({ date: 'ieri' }));
  assert.equal(badDate.status, 400);

  const first = await post('/api/health/progress-photo', mine, photoBody());
  assert.equal(first.status, 200, 'con il consenso la foto entra');
  const firstBody = await first.json();
  assert.ok(firstBody.photo && firstBody.photo.id, 'la risposta porta la foto salvata');
  assert.equal(firstBody.photo.date, '2026-12-01');
  assert.equal(firstBody.photo.note, 'inizio percorso');
  assert.equal(firstBody.photo.kind, 'progress-photo');
  assert.equal(firstBody.photo.ref, undefined, 'il riferimento interno allo storage non esce');
  assert.equal(firstBody.photo.store, undefined);

  const second = await post('/api/health/progress-photo', mine, photoBody({ date: '2026-12-20', note: 'dopo tre settimane', name: 'dopo.png' }));
  assert.equal(second.status, 200);
  const secondBody = await second.json();

  const summaryRes = await get('/api/health/summary?athleteId=' + athlete.id, mine);
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.progressPhotos.length, 2, 'la timeline ha le due foto');
  assert.equal(summary.progressPhotos[0].date, '2026-12-20', 'la più recente viene prima');
  assert.equal(summary.progressPhotos[0].note, 'dopo tre settimane');
  assert.equal(summary.progressPhotos[1].date, '2026-12-01');
  assert.equal(JSON.stringify(summary).includes('ref'), false, 'nessun percorso interno nella timeline');

  const staffSummary = await get('/api/health/summary?athleteId=' + athlete.id, coach);
  assert.equal(staffSummary.status, 200, 'lo staff vede la timeline');
  assert.equal((await staffSummary.json()).progressPhotos.length, 2);
  assert.equal((await get('/api/health/summary?athleteId=' + athlete.id, theirs)).status, 403, 'un altro atleta non vede le foto');

  const signed = await get('/api/attachments/' + encodeURIComponent(firstBody.photo.id), mine);
  assert.equal(signed.status, 200);
  const signedBody = await signed.json();
  assert.equal(signedBody.url, '/api/attachments/' + firstBody.photo.id + '/raw');
  const raw = await get(signedBody.url, mine);
  assert.equal(raw.status, 200);
  assert.equal(raw.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await raw.arrayBuffer()).toString('base64'), PNG, 'l’allegato torna identico');
  assert.equal((await get('/api/attachments/' + encodeURIComponent(firstBody.photo.id), theirs)).status, 404, 'un altro atleta non apre l’allegato protetto');
  assert.equal((await get('/api/attachments/' + encodeURIComponent(firstBody.photo.id), coach)).status, 200, 'lo staff apre l’allegato protetto');

  const disk = readFile(directory, 'state.json');
  assert.equal(disk.includes('inizio percorso'), false, 'la nota resta cifrata nell’archivio');
  assert.equal(disk.includes('progressi.png'), false, 'anche il nome resta cifrato');
  assert.ok(fs.existsSync(path.join(directory, 'attachments', athlete.id, firstBody.photo.id + '.png')), 'i byte stanno nell’allegato protetto, non nell’archivio JSON');

  assert.equal((await post('/api/me/health-consent', mine, { accept: false })).status, 200);
  assert.equal((await post('/api/health/progress-photo', mine, photoBody())).status, 409, 'dopo la revoca la foto torna rifiutata');
});

function readFile(directory, name) {
  try { return fs.readFileSync(path.join(directory, name), 'utf8'); } catch (_) { return ''; }
}

/* ---------------- interfaccia: scheda vera in vm ---------------- */

function makeClinicUi() {
  const athlete = { id: 'a1', name: 'Rita', log: [] };
  const state = { athletes: [athlete], foods: [] };
  const listeners = { click: [], change: [] };
  const apiCalls = [];
  const toasts = [];
  const renderCalls = [];
  const elements = {
    clinicPhotoState: { textContent: '' },
    clinicPhotoPreview: { src: '', hidden: true },
    clinicPhotoDate: { value: '2026-12-01' },
    clinicPhotoNote: { value: 'nota della foto' }
  };
  const timers = [];
  const photoSummary = {
    athleteId: athlete.id,
    metrics: [], panels: [], visits: [], injuries: [], attachments: [],
    progressPhotos: [
      { id: 'a_2', name: 'dopo.png', mime: 'image/png', bytes: 10, kind: 'progress-photo', date: '2026-12-20', note: 'dopo tre settimane', createdAt: 2, at: 2 },
      { id: 'a_1', name: 'inizio.png', mime: 'image/png', bytes: 10, kind: 'progress-photo', date: '2026-12-01', note: 'inizio percorso', createdAt: 1, at: 1 }
    ],
    sources: {}, latestPanel: null, menstrualCycle: null,
    summary: { latest: {}, alerts: [] }
  };
  const FC = {
    util: {
      api: function (method, url, body) {
        apiCalls.push({ method: method, url: url, body: body });
        if (method === 'GET' && url.indexOf('/api/health/summary') === 0) return Promise.resolve(photoSummary);
        if (method === 'GET' && url.indexOf('/api/attachments/') === 0) return Promise.resolve({ url: url + '/raw' });
        if (method === 'POST' && url === '/api/health/progress-photo') return Promise.resolve({ ok: true, photo: Object.assign({ id: 'a_3' }, body) });
        return Promise.resolve({});
      },
      render: function () { renderCalls.push('fc'); },
      openModal: function () {}, closeModal: function () {}, toast: function () {}
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: athlete.id, healthConsent: true }; },
    getState: function () { return state; },
    model: { athleteById: function (id) { return id === athlete.id ? athlete : null; } }
  };
  const X = {
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    byId: function (id) { return elements[id] || null; },
    render: function () { renderCalls.push('x'); },
    toast: function (message, isError) { toasts.push({ message: message, error: !!isError }); },
    today: function () { return '2026-12-28'; },
    r0: function (n) { return String(n); }
  };
  const imageNodes = ['a_2', 'a_1'].map(function (id) {
    const attrs = { 'data-clinic-photo-img': id };
    return {
      attrs: attrs,
      getAttribute: function (name) { return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null; },
      setAttribute: function (name, value) { attrs[name] = value; }
    };
  });
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function (selector) { return selector === '[data-clinic-photo-img]' ? imageNodes : []; },
    createElement: function () {
      return {
        width: 0, height: 0,
        getContext: function () { return { drawImage: function () {} }; },
        toDataURL: function () { return 'data:image/jpeg;base64,AAAA'; }
      };
    }
  };
  function FakeImage() {
    const self = this;
    Object.defineProperty(self, 'src', {
      set: function (value) {
        self.naturalWidth = 120;
        self.naturalHeight = 160;
        if (self.onload) self.onload();
      }
    });
  }
  function FakeFileReader() {
    const self = this;
    self.readAsDataURL = function (file) {
      self.result = (file && file.dataUrl) || 'data:image/jpeg;base64,AAAA';
      if (self.onload) self.onload({ target: self });
    };
  }
  const window = {
    FC: FC,
    FCX: X,
    FCHealth: health,
    FCBlood: null,
    FCPhysio: null,
    print: function () {}
  };
  vm.runInNewContext(read('extras-clinic.js'), {
    window: window, document: document,
    Image: FakeImage, FileReader: FakeFileReader,
    setTimeout: function (fn) { timers.push(fn); return timers.length; },
    Promise: Promise, Date: Date, console: console
  });
  function click(attrs) {
    const target = {
      getAttribute: function (name) { return attrs[name] == null ? null : attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(attrs, name); },
      closest: function (selector) {
        const match = /^\[([^\]]+)\]$/.exec(selector);
        return match && Object.prototype.hasOwnProperty.call(attrs, match[1]) ? target : null;
      }
    };
    for (const fn of listeners.click) fn({ target: target });
  }
  function change(attrs, extra) {
    const target = Object.assign({
      attrs: attrs || {},
      getAttribute: function (name) { return this.attrs[name] == null ? null : this.attrs[name]; },
      hasAttribute: function (name) { return Object.prototype.hasOwnProperty.call(this.attrs, name); },
      value: ''
    }, extra || {});
    for (const fn of listeners.change) fn({ target: target });
  }
  return { athlete: athlete, state: state, window: window, document: document, elements: elements, imageNodes: imageNodes, apiCalls: apiCalls, toasts: toasts, renderCalls: renderCalls, timers: timers, click: click, change: change };
}

test('dalla scheda Salute: caricamento con data e nota, timeline, confronto e sola lettura', async function () {
  const ui = makeClinicUi();
  const before = JSON.stringify(ui.state);
  ui.window.FCClinic.athletePane(ui.athlete);
  await Promise.resolve();
  const pane = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(pane, /data-clinic-tab="foto"/);
  ui.click({ 'data-clinic-tab': 'foto' });
  const photoHtml = ui.window.FCClinic.athletePane(ui.athlete);

  assert.match(photoHtml, /Carica una foto dei progressi/);
  assert.match(photoHtml, /id="clinicPhotoDate" type="date" value="2026-12-28"/);
  assert.match(photoHtml, /id="clinicPhotoNote"/);
  assert.match(photoHtml, /data-clinic-photo-file="a1"/);
  assert.match(photoHtml, /data-clinic-photo-save="1" data-athlete="a1">Carica foto/);
  assert.match(photoHtml, /<h2>Foto dei progressi<\/h2>/);
  assert.match(photoHtml, /2026-12-20/);
  assert.match(photoHtml, /dopo tre settimane/);
  assert.match(photoHtml, /2026-12-01/);
  assert.match(photoHtml, /inizio percorso/);
  assert.match(photoHtml, /data-clinic-photo-pick="a_2"/);
  assert.match(photoHtml, /data-clinic-photo-img="a_1"/);
  assert.match(photoHtml, /Allegato protetto/);
  assert.match(photoHtml, /health-consent|consenso ai dati di salute|La foto è un dato di salute con consenso/i);
  assert.equal(JSON.stringify(ui.state), before, 'disegnare la galleria non cambia l’archivio');

  /* Le immagini chiedono il link protetto alla rotta autenticata. */
  assert.ok(ui.timers.length >= 1, 'dopo il disegno si caricano le immagini');
  ui.timers.shift()();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(ui.apiCalls.some(function (c) { return c.method === 'GET' && c.url === '/api/attachments/a_2'; }), 'la foto chiede il link protetto');
  assert.equal(ui.imageNodes[0].attrs.src, '/api/attachments/a_2/raw', 'l’immagine prende il link protetto');

  /* Scelta della foto: si riduce nel browser e si carica con data e nota. */
  ui.change({ 'data-clinic-photo-file': 'a1' }, {
    files: [{ type: 'image/jpeg', size: 1200, name: 'progressi.jpg', dataUrl: 'data:image/jpeg;base64,AAAA' }]
  });
  assert.match(ui.elements.clinicPhotoState.textContent, /Foto pronta: progressi\.jpg/);
  assert.equal(ui.elements.clinicPhotoPreview.hidden, false);
  ui.elements.clinicPhotoDate.value = '2026-12-01';
  ui.elements.clinicPhotoNote.value = 'inizio percorso';
  ui.click({ 'data-clinic-photo-save': '1', 'data-athlete': 'a1' });
  await Promise.resolve();
  const upload = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/health/progress-photo'; })[0];
  assert.ok(upload, 'la foto parte verso la rotta dedicata');
  assert.equal(upload.body.athleteId, 'a1');
  assert.equal(upload.body.date, '2026-12-01');
  assert.equal(upload.body.note, 'inizio percorso');
  assert.equal(upload.body.name, 'progressi.jpg');
  assert.match(upload.body.mime, /^image\//);
  assert.ok(upload.body.data.indexOf('data:image/') === 0);
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Foto caricata'; }));
  assert.equal(JSON.stringify(ui.state), before, 'caricare una foto non modifica lo stato locale');

  /* Confronto di due foto: si scelgono due caselle e compaiono affiancate. */
  ui.change({ 'data-clinic-photo-pick': 'a_2' });
  const afterPick = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(afterPick, /data-clinic-photo-pick="a_2" checked/);
  assert.doesNotMatch(afterPick, /id="clinicPhotoCompare"/);
  ui.change({ 'data-clinic-photo-pick': 'a_1' });
  const compareHtml = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(compareHtml, /id="clinicPhotoCompare"/);
  assert.match(compareHtml, /Confronto foto/);
  assert.match(compareHtml, /Distanza fra le due foto: 19 giorni/);
  assert.match(compareHtml, /Foto A · 2026-12-20/);
  assert.match(compareHtml, /Foto B · 2026-12-01/);
  assert.match(compareHtml, /dopo tre settimane/);
  assert.match(compareHtml, /inizio percorso/);
  assert.equal(JSON.stringify(ui.state), before, 'confrontare due foto non cambia l’archivio');
  ui.click({ 'data-clinic-photo-clear': '1' });
  const closedHtml = ui.window.FCClinic.athletePane(ui.athlete);
  assert.doesNotMatch(closedHtml, /id="clinicPhotoCompare"/, '«Chiudi confronto» toglie il confronto');
  assert.match(closedHtml, /data-clinic-tab="foto"/);

  /* Staff: vede timeline e confronto, non il modulo di caricamento. */
  ui.window.FCClinic.coachPane(ui.athlete);
  await Promise.resolve();
  const staffHtml = ui.window.FCClinic.coachPane(ui.athlete);
  assert.match(staffHtml, /<h2>Foto dei progressi<\/h2>/);
  assert.match(staffHtml, /2026-12-20/);
  assert.doesNotMatch(staffHtml, /data-clinic-photo-save|Carica una foto dei progressi/, 'lo staff non carica le foto dell’atleta');
  assert.match(staffHtml, /visibile solo all’atleta e al suo staff/);
});

test('statico: rotta, consenso, tabella e stile collegati', function () {
  const route = read('routes/health.js');
  assert.match(route, /'\/api\/health\/progress-photo'/);
  assert.match(route, /progressPhotos: publicProgressPhotos\(athlete\)/);
  assert.match(route, /const WRITES = \[[\s\S]*'\/api\/health\/progress-photo'/);
  assert.match(route, /healthBook\.cleanProgressPhoto/);
  assert.match(route, /kind: 'progress-photo'/);
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /\['foto', 'Foto'\]/);
  assert.match(clinic, /function progressPhotosSection\(/);
  assert.match(clinic, /function progressPhotoTimelineCard\(/);
  assert.match(clinic, /function progressPhotoCompareCard\(/);
  assert.match(clinic, /function readProgressPhotoFile\(/);
  assert.match(clinic, /function saveProgressPhoto\(/);
  assert.match(clinic, /H\.compareProgressPhotos\(/);
  assert.doesNotMatch(clinic, /\sstyle="/, 'la scheda Salute non scrive stili a mano');
  assert.match(read('app.css'), /\.progress-photo-open\{/);
  assert.match(read('app.css'), /\.progress-photo-compare\{/);
  assert.match(read('PRIVACY.md'), /Foto dei progressi|foto dei progressi/i);
  assert.match(read('README.md'), /foto dei progressi|Foto dei progressi/i);
});
