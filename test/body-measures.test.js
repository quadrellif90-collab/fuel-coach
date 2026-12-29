'use strict';

/* Misure corporee personalizzate: circonferenze (vita, fianchi, torace,
   braccio, coscia, polpaccio o voce libera) con unità e data, trend e
   differenza in cm, senza interpretazioni cliniche automatiche e con il
   consenso ai dati di salute. */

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
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

test('circonferenze: siti, unità, data e voce libera senza valori inventati', function () {
  assert.deepEqual(health.BODY_SITES.map(function (s) { return s.key; }), ['waist', 'hips', 'chest', 'arm', 'thigh', 'calf']);
  assert.deepEqual(health.BODY_UNITS, ['cm', 'in']);
  const waist = health.cleanBodyMeasure({ date: '2026-12-01', site: 'waist', value: 80.44, unit: 'cm' });
  assert.equal(waist.error, undefined);
  assert.equal(waist.measure.site, 'waist');
  assert.equal(waist.measure.label, 'Vita');
  assert.equal(waist.measure.value, 80.4);
  assert.equal(waist.measure.unit, 'cm');
  assert.equal(waist.measure.cm, 80.4);
  const inches = health.cleanBodyMeasure({ date: '2026-12-02', site: 'Fianchi', value: '32,5', unit: 'in' });
  assert.equal(inches.measure.site, 'hips');
  assert.equal(inches.measure.label, 'Fianchi');
  assert.equal(inches.measure.value, 32.5);
  assert.equal(inches.measure.unit, 'in');
  assert.equal(inches.measure.cm, 82.6);
  const custom = health.cleanBodyMeasure({ date: '2026-12-03', site: 'custom', label: 'Collo', value: 38, unit: 'cm' });
  assert.equal(custom.measure.site, 'c:collo');
  assert.equal(custom.measure.label, 'Collo');
  assert.ok(health.cleanBodyMeasure({ date: 'ieri', site: 'waist', value: 80 }).error);
  assert.ok(health.cleanBodyMeasure({ date: '2026-12-01', value: 80 }).error);
  assert.ok(health.cleanBodyMeasure({ date: '2026-12-01', site: 'custom', value: 38 }).error);
  assert.ok(health.cleanBodyMeasure({ date: '2026-12-01', site: 'waist', value: 0 }).error);
  assert.ok(health.cleanBodyMeasure({ date: '2026-12-01', site: 'waist', value: 80, unit: 'mm' }).error);
  assert.ok(health.cleanBodyMeasure({ date: '2026-12-01', site: 'waist', value: 900, unit: 'cm' }).error);
});

test('trend e differenza: ordine per data, conversione in cm e nessun dato inventato', function () {
  const measures = [
    { id: 'm2', date: '2026-12-20', site: 'waist', label: 'Vita', value: 32.5, unit: 'in', cm: 82.6, at: 20 },
    { id: 'm1', date: '2026-12-01', site: 'waist', label: 'Vita', value: 80, unit: 'cm', cm: 80, at: 10 },
    { id: 'm3', date: '2026-12-10', site: 'c:collo', label: 'Collo', value: 38, unit: 'cm', cm: 38, at: 15 }
  ];
  const before = JSON.stringify(measures);
  const sorted = health.sortedBodyMeasures(measures);
  assert.equal(JSON.stringify(measures), before, 'l’ordinamento non modifica le misure');
  assert.deepEqual(sorted.map(function (m) { return m.id; }), ['m1', 'm3', 'm2']);
  const trend = health.bodyTrend(measures, 'waist');
  assert.equal(trend.label, 'Vita');
  assert.deepEqual(trend.points.map(function (p) { return p.date; }), ['2026-12-01', '2026-12-20']);
  assert.equal(trend.points[1].cm, 82.6);
  assert.equal(trend.latest.cm, 82.6);
  assert.equal(trend.difference, 2.6, 'differenza rispetto alla misura precedente in cm');
  assert.equal(trend.change, 2.6, 'variazione dalla prima misura in cm');
  const single = health.bodyTrend([{ date: '2026-12-01', site: 'hips', label: 'Fianchi', value: 90, unit: 'cm', cm: 90 }], 'hips');
  assert.equal(single.points.length, 1);
  assert.equal(single.difference, null, 'con una sola misura non si inventa una differenza');
  assert.equal(single.change, null);
  const empty = health.bodyTrend([], 'waist');
  assert.equal(empty.points.length, 0);
  assert.equal(empty.latest, null);
});

test('HTTP: consenso, salvataggio cm/in e voce libera, timeline, trend, export e cancellazione', { timeout: 90000 }, async function (t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-body-measures-'));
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

  const bodyBase = { athleteId: athlete.id, date: '2026-12-01', site: 'waist', value: 80, unit: 'cm' };
  const noConsent = await post('/api/health/body-measures', mine, bodyBase);
  assert.equal(noConsent.status, 409, 'senza consenso ai dati di salute la circonferenza non entra');
  assert.equal((await noConsent.json()).code, 'health-consent');
  assert.equal((await post('/api/me/health-consent', mine, { accept: true })).status, 200);
  assert.equal((await post('/api/me/health-consent', theirs, { accept: true })).status, 200);

  assert.equal((await post('/api/health/body-measures', theirs, bodyBase)).status, 403, 'un altro atleta non scrive le misure di questo');
  assert.equal((await post('/api/health/body-measures', mine, Object.assign({}, bodyBase, { value: 0 }))).status, 400);
  assert.equal((await post('/api/health/body-measures', mine, Object.assign({}, bodyBase, { unit: 'mm' }))).status, 400);
  assert.equal((await post('/api/health/body-measures', mine, Object.assign({}, bodyBase, { site: 'custom', label: '' }))).status, 400);
  assert.equal((await post('/api/health/body-measures', mine, Object.assign({}, bodyBase, { date: 'ieri' }))).status, 400);

  const first = await post('/api/health/body-measures', mine, bodyBase);
  assert.equal(first.status, 200, 'con il consenso la circonferenza entra');
  const firstBody = await first.json();
  assert.ok(firstBody.measure && firstBody.measure.id, 'la risposta porta la misura salvata');
  assert.equal(firstBody.measure.site, 'waist');
  assert.equal(firstBody.measure.label, 'Vita');
  assert.equal(firstBody.measure.value, 80);
  assert.equal(firstBody.measure.unit, 'cm');
  assert.equal(firstBody.measure.cm, 80);

  const second = await post('/api/health/body-measures', mine, { athleteId: athlete.id, date: '2026-12-20', site: 'waist', value: 32.5, unit: 'in' });
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.measure.unit, 'in');
  assert.equal(secondBody.measure.cm, 82.6);

  const custom = await post('/api/health/body-measures', mine, { athleteId: athlete.id, date: '2026-12-10', site: 'custom', label: 'Collo', value: 38, unit: 'cm' });
  assert.equal(custom.status, 200);
  const customBody = await custom.json();
  assert.equal(customBody.measure.site, 'c:collo');
  assert.equal(customBody.measure.label, 'Collo');

  const summaryRes = await get('/api/health/summary?athleteId=' + athlete.id, mine);
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.bodyMeasures.length, 3, 'la scheda ha le tre circonferenze');
  assert.deepEqual(summary.bodyMeasures.map(function (m) { return m.date; }), ['2026-12-01', '2026-12-10', '2026-12-20']);
  const trend = health.bodyTrend(summary.bodyMeasures, 'waist');
  assert.equal(trend.difference, 2.6);
  assert.equal(trend.latest.unit, 'in');

  const staffSummary = await get('/api/health/summary?athleteId=' + athlete.id, coach);
  assert.equal(staffSummary.status, 200, 'lo staff vede le misure corporee');
  assert.equal((await staffSummary.json()).bodyMeasures.length, 3);
  assert.equal((await get('/api/health/summary?athleteId=' + athlete.id, theirs)).status, 403, 'un altro atleta non vede queste misure');

  const exported = await get('/api/health/export?athleteId=' + athlete.id, mine);
  assert.equal(exported.status, 200);
  const exportBody = await exported.json();
  assert.equal(exportBody.bodyMeasures.length, 3, 'l’esportazione porta le circonferenze');

  assert.equal((await call('DELETE', '/api/health/body-measures', theirs, { id: firstBody.measure.id, athleteId: athlete.id })).status, 403, 'un altro atleta non cancella');
  assert.equal((await call('DELETE', '/api/health/body-measures', mine, { id: firstBody.measure.id, athleteId: athlete.id })).status, 200, 'la misura si cancella');
  assert.equal((await call('DELETE', '/api/health/body-measures', mine, { id: firstBody.measure.id, athleteId: athlete.id })).status, 404);
  const afterDelete = await (await get('/api/health/summary?athleteId=' + athlete.id, mine)).json();
  assert.equal(afterDelete.bodyMeasures.length, 2);

  assert.equal((await post('/api/me/health-consent', mine, { accept: false })).status, 200);
  assert.equal((await post('/api/health/body-measures', mine, bodyBase)).status, 409, 'dopo la revoca la circonferenza torna rifiutata');
});

/* ---------------- interfaccia: scheda vera in vm ---------------- */

function makeBodyUi() {
  const athlete = { id: 'a1', name: 'Rita', log: [] };
  const state = { athletes: [athlete], foods: [] };
  const listeners = { click: [], change: [] };
  const apiCalls = [];
  const toasts = [];
  const renderCalls = [];
  const elements = {
    clinicBodyDate: { value: '2026-12-20' },
    clinicBodySite: { value: 'waist' },
    clinicBodyValue: { value: '80' },
    clinicBodyUnit: { value: 'cm' },
    clinicBodyOther: { value: '' }
  };
  const bodySummary = {
    athleteId: athlete.id,
    metrics: [], panels: [], visits: [], injuries: [], attachments: [], progressPhotos: [],
    bodyMeasures: [
      { id: 'bm_1', date: '2026-12-01', site: 'waist', label: 'Vita', value: 82, unit: 'cm', cm: 82, at: 1 },
      { id: 'bm_2', date: '2026-12-20', site: 'waist', label: 'Vita', value: 80.5, unit: 'cm', cm: 80.5, at: 2 },
      { id: 'bm_3', date: '2026-12-10', site: 'c:collo', label: 'Collo', value: 38, unit: 'cm', cm: 38, at: 3 }
    ],
    sources: {}, latestPanel: null, menstrualCycle: null,
    summary: { latest: {}, alerts: [] }
  };
  const FC = {
    util: {
      api: function (method, url, body) {
        apiCalls.push({ method: method, url: url, body: body });
        if (method === 'GET' && url.indexOf('/api/health/summary') === 0) return Promise.resolve(bodySummary);
        if (method === 'POST' && url === '/api/health/body-measures') return Promise.resolve({ ok: true, measure: Object.assign({ id: 'bm_4', site: body.site === 'custom' ? 'c:test' : body.site }, body) });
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
    today: function () { return '2026-12-20'; },
    r0: function (n) { return String(n); }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    createElement: function () { return {}; }
  };
  const window = {
    FC: FC,
    FCX: X,
    FCHealth: health,
    FCBlood: null,
    FCPhysio: require('../physio.js'),
    print: function () {}
  };
  vm.runInNewContext(read('extras-clinic.js'), {
    window: window, document: document,
    setTimeout: function (fn) { return 1; },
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
  return { athlete: athlete, state: state, window: window, elements: elements, apiCalls: apiCalls, toasts: toasts, renderCalls: renderCalls, click: click, change: change };
}

test('dalla scheda Salute: modulo, unità, trend, differenza e salvataggio senza toccare lo stato', async function () {
  const ui = makeBodyUi();
  const before = JSON.stringify(ui.state);
  ui.window.FCClinic.athletePane(ui.athlete);
  await Promise.resolve();
  const html = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(html, /<h2>Misure corporee<\/h2>/);
  assert.match(html, /Circonferenze con data e unità/);
  assert.match(html, /nessuna interpretazione clinica automatica/);
  assert.match(html, /id="clinicBodyDate" type="date" value="2026-12-20"/);
  assert.match(html, /id="clinicBodySite"/);
  assert.match(html, /value="waist">Vita/);
  assert.match(html, /value="hips">Fianchi/);
  assert.match(html, /value="chest">Torace/);
  assert.match(html, /value="arm">Braccio/);
  assert.match(html, /value="thigh">Coscia/);
  assert.match(html, /value="calf">Polpaccio/);
  assert.match(html, /value="custom">Altra circonferenza/);
  assert.match(html, /id="clinicBodyValue"/);
  assert.match(html, /id="clinicBodyUnit"/);
  assert.match(html, /value="cm">cm/);
  assert.match(html, /value="in">in/);
  assert.match(html, /data-clinic-body-save="1" data-athlete="a1">Salva circonferenza/);
  assert.match(html, /id="clinicBodyTrendSite" data-clinic-body-trend="1"/);
  assert.match(html, /value="c:collo"[^>]*>Collo/);
  assert.match(html, /ultima 80,5 cm del 2026-12-20/);
  assert.match(html, /differenza −1,5 cm/);
  assert.match(html, /rispetto al 2026-12-01/);
  assert.match(html, /data-clinic-body-del="bm_1"/);
  assert.match(html, /data-clinic-body-del="bm_2"/);
  assert.match(html, /data-clinic-body-del="bm_3"/);
  assert.equal(JSON.stringify(ui.state), before, 'disegnare le misure corporee non cambia l’archivio');

  ui.change({ 'data-clinic-body-trend': '1' }, { value: 'c:collo' });
  const customHtml = ui.window.FCClinic.athletePane(ui.athlete);
  assert.match(customHtml, /<b>Collo<\/b> · ultima 38 cm del 2026-12-10/);
  assert.match(customHtml, /una sola misura: il trend e la differenza compaiono con almeno due misure/);

  ui.elements.clinicBodySite.value = 'waist';
  ui.elements.clinicBodyDate.value = '2026-12-20';
  ui.elements.clinicBodyValue.value = '80';
  ui.elements.clinicBodyUnit.value = 'cm';
  ui.click({ 'data-clinic-body-save': '1', 'data-athlete': 'a1' });
  await Promise.resolve();
  const post = ui.apiCalls.filter(function (c) { return c.method === 'POST' && c.url === '/api/health/body-measures'; })[0];
  assert.ok(post, 'la circonferenza parte verso la rotta dedicata');
  assert.equal(post.body.athleteId, 'a1');
  assert.equal(post.body.date, '2026-12-20');
  assert.equal(post.body.site, 'waist');
  assert.equal(post.body.value, 80);
  assert.equal(post.body.unit, 'cm');
  assert.ok(ui.toasts.some(function (t) { return t.message === 'Circonferenza salvata'; }));
  assert.equal(JSON.stringify(ui.state), before, 'salvare una circonferenza non modifica lo stato locale');
});

test('statico: rotta, consenso, stile e documenti collegati', function () {
  const route = read('routes/health.js');
  assert.match(route, /'\/api\/health\/body-measures'/);
  assert.match(route, /bodyMeasures: healthBook\.sortedBodyMeasures\(athlete\.bodyMeasures\)/);
  assert.match(route, /const WRITES = \[[\s\S]*'\/api\/health\/body-measures'/);
  assert.match(route, /healthBook\.cleanBodyMeasure/);
  assert.match(route, /CAPS\.bodyMeasures/);
  const clinic = read('extras-clinic.js');
  assert.match(clinic, /function bodyMeasuresSection\(/);
  assert.match(clinic, /function bodyTrendChart\(/);
  assert.match(clinic, /function saveBodyMeasure\(/);
  assert.match(clinic, /H\.bodyTrend\(measures, chosen\)/);
  assert.match(clinic, /data-clinic-body-save/);
  assert.match(clinic, /data-clinic-body-del/);
  assert.match(clinic, /data-clinic-body-trend/);
  assert.doesNotMatch(clinic, /\sstyle="/, 'la scheda Salute non scrive stili a mano');
  assert.match(read('app.css'), /\.body-measure-summary\{/);
  assert.match(read('app.css'), /\.body-measure-diff\{/);
  assert.match(read('README.md'), /circonferenz|Misure corporee/i);
  assert.match(read('PRIVACY.md'), /circonferenz|misure corporee/i);
});
