'use strict';

/* Rotte pubbliche: cosa rispondono senza sessione e cosa non devono contenere.
   Il test le chiama davvero, invece di leggere il file. */

const test = require('node:test');
const assert = require('node:assert');
const publicRoutes = require('../routes/public.js');

function harness(pathname, overrides) {
  const capture = { code: 0, body: null, probes: [], wakes: 0 };
  const ctx = Object.assign({
    req: { method: 'GET', headers: {} },
    res: {},
    pathname: pathname,
    state: { athletes: [{ id: 'a_1', name: 'Mattia' }] },
    ready: true,
    version: '4.44.0',
    termsVersion: '2026-01',
    settings: { theme: null },
    noteProbe: function (name, path) { capture.probes.push([name, path]); },
    wakeWork: function () { capture.wakes += 1; },
    json: function (res, code, payload) { capture.code = code; capture.body = payload; return true; }
  }, overrides || {});
  return { ctx: ctx, capture: capture };
}

test('la licenza è pubblica e non contiene dati', async function () {
  const box = harness('/api/license');
  assert.equal(await publicRoutes.handle(box.ctx), true);
  assert.equal(box.capture.code, 200);
  assert.equal(box.capture.body.software, 'Fuel Coach');
  assert.equal(box.capture.body.version, '4.44.0');
  assert.equal(box.capture.body.license, 'Proprietary');
  assert.equal(box.capture.body.athletes, undefined);
});

test('il ping sveglia il lavoro periodico e non espone l’archivio', async function () {
  const box = harness('/api/ping');
  assert.equal(await publicRoutes.handle(box.ctx), true);
  assert.equal(box.capture.code, 200);
  assert.equal(box.capture.body.ok, true);
  assert.equal(box.capture.wakes, 1);
  assert.deepEqual(box.capture.probes, [['ping', '/api/ping']]);
  assert.equal(box.capture.body.athletes, undefined);

  const offline = harness('/api/ping', { ready: false });
  await publicRoutes.handle(offline.ctx);
  assert.equal(offline.capture.wakes, 0, 'senza archivio non si sveglia niente');
});

test('le condizioni d’uso portano la versione del server', async function () {
  const box = harness('/api/terms');
  await publicRoutes.handle(box.ctx);
  assert.equal(box.capture.body.version, '2026-01');
  assert.equal(box.capture.body.documents.privacy, '/PRIVACY.md');
});

test('i colori sono pubblici e normalizzati', async function () {
  const box = harness('/api/theme', { settings: { theme: { cream: '#f4ecdd' } } });
  await publicRoutes.handle(box.ctx);
  assert.equal(box.capture.code, 200);
  /* Il server restituisce i tre colori normalizzati, non il valore grezzo. */
  assert.match(box.capture.body.theme.cream, /^#[0-9A-F]{6}$/);
  assert.match(box.capture.body.theme.red, /^#[0-9A-F]{6}$/);
  assert.match(box.capture.body.theme.charcoal, /^#[0-9A-F]{6}$/);
});

test('una rotta pubblica inesistente non viene presa in carico', async function () {
  const box = harness('/api/athlete/plan');
  assert.equal(await publicRoutes.handle(box.ctx), false);
  assert.equal(box.capture.code, 0);
});
