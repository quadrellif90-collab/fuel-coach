'use strict';

/* UX-10: la pagina condivisa verso l'app diventa una bozza da verificare.
   Il riquadro arriva con i parametri dell'indirizzo (`share_title`,
   `share_text`, `share_url`) come li manda `share_target`: senza accesso si
   può solo copiare; con l'accesso si sceglie il tipo e si crea la bozza, che
   resta sul server, si conferma o si scarta. Su un telefono il riquadro non
   copre la finestra del consenso: il consenso sta davanti. */

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const crypto = require('node:crypto');
const { sibling } = require('./port.js');

const root = path.resolve(__dirname, '../../..');
const directory = path.join(root, 'artifacts', 'share-drafts-' + process.pid);
const password = crypto.randomBytes(18).toString('hex');
/* Porta sua, come `responsive.spec.js`: gli scenari girano uno alla volta ma
   ognuno ha il proprio server. */
const port = sibling(2);
const base = 'http://127.0.0.1:' + port;
let server;

/* La suite condivide un solo server e l'indirizzo locale: il tetto delle API al
   minuto è per persona, e le prove lo esauriscono da sole (429 sul login).
   Si alza come fa l'amministratore nelle Impostazioni, prima di cominciare. */
async function raiseApiLimit() {
  const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' };
  const login = await fetch(base + '/api/login', { method: 'POST', headers, body: JSON.stringify({ user: 'admin', pass: password }) });
  const admin = (await login.json()).token;
  await fetch(base + '/api/admin/settings', { method: 'POST', headers: { ...headers, Authorization: 'Bearer ' + admin }, body: JSON.stringify({ rateLimitMax: 2000 }) });
}

test.beforeAll(async () => {
  fs.mkdirSync(directory, { recursive: true });
  server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      DATA_DIR: directory,
      PORT: String(port),
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: password,
      ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex')
    },
    stdio: 'ignore'
  });
  for (let i = 0; i < 300; i++) {
    if (server.exitCode !== null) throw new Error('Server QA terminato durante l’avvio');
    try { if ((await fetch(base + '/readyz')).ok) { await raiseApiLimit(); return; } } catch (_) { /* riprova */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error('Server QA non pronto');
});

test.afterAll(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  fs.rmSync(directory, { recursive: true, force: true });
});

async function enter(page) {
  await page.locator('#loginUser').fill('admin');
  await page.locator('#loginPass').fill(password);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.locator('#loginPass').press('Enter')]);
  await page.waitForFunction(() => window.FC?.getRole());
  await page.locator('#termsOk:visible, #view-admin:visible').first().waitFor();
  if (await page.locator('#termsOk').isVisible()) {
    await page.locator('#termsOk').check();
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.locator('#termsGo').click()]);
    await page.waitForFunction(() => window.FC?.getRole());
  }
}

test('condivisione: la pagina diventa una bozza da verificare, che si conferma o si scarta', async ({ page }) => {
  const shared = '/?share_title=' + encodeURIComponent('Pasta del sabato') +
    '&share_text=' + encodeURIComponent('Guarda questa ricetta') +
    '&share_url=' + encodeURIComponent('https://esempio.test/ricetta');

  /* Come sul telefono, dove il consenso si apre sopra il riquadro. La porta è
     quella del nostro server (`base`), non quella comune di `baseURL`. */
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + shared);

  /* Senza accesso il riquadro mostra la condivisione e permette solo la copia. */
  const first = page.locator('[data-share-box]');
  await expect(first).toBeVisible();
  await expect(first).toContainText('Pasta del sabato');
  await expect(first).toContainText('https://esempio.test/ricetta');
  await expect(first.locator('[data-share="create"]')).toHaveCount(0);
  await expect(first).toContainText('Accedi per salvarla come bozza da verificare.');
  await first.locator('[data-share="close"]').click();
  await expect(page.locator('[data-share-box]')).toHaveCount(0);

  /* Con l'accesso il riquadro torna dal ricaricamento, e il consenso si dà
     anche con il riquadro acceso: la finestra gli sta davanti e si clicca. */
  await enter(page);
  await expect(page.locator('[data-share-box] [data-share-kind="recipe"]')).toBeVisible();

  /* La bozza nasce da verificare e resta sul server; niente altro si registra. */
  await page.locator('[data-share-kind="recipe"]').click();
  await page.locator('[data-share="create"]').click();
  const box = page.locator('[data-share-box]');
  await expect(box).toContainText('Bozze da verificare', { timeout: 15000 });
  await expect(box).toContainText('Ricetta');
  await expect(box).toContainText('Da verificare');
  await expect(page.locator('[data-share-payload]')).toHaveCount(0);
  const saved = await (await page.request.get(base + '/api/share-drafts')).json();
  expect(saved.drafts).toHaveLength(1);
  expect(saved.drafts[0]).toMatchObject({ kind: 'recipe', title: 'Pasta del sabato', status: 'draft' });

  /* Dopo il ricaricamento la bozza si ritrova dal server e si conferma. */
  await page.goto(base + '/');
  const again = page.locator('[data-share-box]');
  await expect(again).toContainText('Bozze da verificare', { timeout: 15000 });
  await expect(again).toContainText('Pasta del sabato');
  await expect(again).toContainText('Da verificare');
  await again.locator('[data-share="confirm"]').click();
  await expect(again).toContainText('Confermata', { timeout: 15000 });
  await expect(again.locator('[data-share="confirm"]')).toHaveCount(0);
  expect((await (await page.request.get(base + '/api/share-drafts')).json()).drafts[0].status).toBe('confirmed');

  /* Una ricarica in più: la conferma è rimasta; lo scarto toglie la bozza. */
  await page.goto(base + '/');
  await expect(page.locator('[data-share-box]')).toContainText('Confermata', { timeout: 15000 });
  await page.locator('[data-share-box] [data-share="discard"]').click();
  await expect(page.locator('[data-share-box]')).toHaveCount(0, { timeout: 15000 });
  expect((await (await page.request.get(base + '/api/share-drafts')).json()).drafts).toEqual([]);
});
