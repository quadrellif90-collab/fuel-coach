/* Le stesse schermate a larghezza desktop, tablet e telefono.
   Non guarda l'estetica: verifica due cose che si rompono davvero e che a occhio
   si notano solo quando l'utente le trova — la pagina che scorre in orizzontale e
   il modulo di accesso che resta sotto la finestra del consenso. */
const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../../..');
const directory = path.join(root, 'artifacts', 'responsive-' + process.pid);
const password = crypto.randomBytes(18).toString('hex');
/* Porta diversa da 3000: l'altro scenario ha il suo server e i file girano
   uno alla volta, ma due server sulla stessa porta si scontrerebbero. */
const port = 3400 + (process.pid % 200);
const base = 'http://127.0.0.1:' + port;
let server;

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
    try { if ((await fetch(base + '/readyz')).ok) return; } catch (_) { /* riprova */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server non pronto');
});

test.afterAll(async () => {
  if (server && server.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, 'exit');
  }
  fs.rmSync(directory, { recursive: true, force: true });
});

/* Accede e, se il consenso non è ancora stato dato, lo accetta: il consenso
   si chiede una volta per account, e il primo scenario lo dà per tutti. */
async function login(page) {
  await page.goto(base + '/');
  await page.locator('#loginUser').fill('admin');
  await page.locator('#loginPass').fill(password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('#loginPass').press('Enter')
  ]);
  await page.waitForFunction(() => window.FC && window.FC.getRole());
  /* La schermata del consenso arriva dopo la sessione: le si dà il tempo di
     comparire prima di decidere se c'è. */
  await page.waitForTimeout(400);
  if (await page.locator('#termsOk').isVisible()) {
    await page.locator('#termsOk').check();
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'networkidle' }),
      page.locator('#termsGo').click()
    ]);
    await page.waitForFunction(() => window.FC && window.FC.getRole());
  }
}

async function noOverflow(page, where) {
  const m = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth
  }));
  expect(m.scroll, where + ' scorre in orizzontale (' + m.scroll + ' > ' + m.client + ')')
    .toBeLessThanOrEqual(m.client + 1);
}

test('dopo l’accesso il modulo sparisce e resta il consenso', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(base + '/');
  await page.locator('#loginUser').fill('admin');
  await page.locator('#loginPass').fill(password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('#loginPass').press('Enter')
  ]);
  await page.locator('#termsOk').waitFor();
  /* Il difetto che l'utente ha visto: la finestra sopra il modulo ancora
     visibile, che sembrava un accesso fallito. */
  await expect(page.locator('#view-login')).toBeHidden();
  await expect(page.locator('#loginForm')).toBeHidden();
  await expect(page.locator('#view-consenso')).toBeVisible();
  await expect(page.locator('#termsExit')).toBeVisible();
  await page.locator('#termsOk').check();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle' }),
    page.locator('#termsGo').click()
  ]);
  await page.waitForFunction(() => window.FC && window.FC.getRole());
  await expect(page.locator('#view-consenso')).toBeHidden();
});

for (const size of [
  { width: 1280, height: 900, name: 'desktop' },
  { width: 834, height: 1112, name: 'tablet' },
  { width: 320, height: 640, name: 'telefono (320 px)' }
]) {
  test('schermate di coach e amministratore a ' + size.name + ' senza scorrimento orizzontale', async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await login(page);

    /* Amministrazione: panoramica, Staff, Backup. */
    await page.locator('[data-nav="admin"]:visible').first().click();
    await page.locator('#view-admin .kv').first().waitFor();
    await noOverflow(page, size.name + ' · Amministrazione');

    await page.locator('[data-admin-tab="staff"]').click();
    await page.locator('#adminBody .card').first().waitFor();
    await noOverflow(page, size.name + ' · Staff');

    await page.locator('[data-admin-tab="backup"]').click();
    await page.locator('#adminBody .table-wrap, #adminBody .notice').first().waitFor();
    await noOverflow(page, size.name + ' · Backup');

    /* Scheda atleta: Piano e Profilo. */
    await page.locator('[data-nav="atleti"]:visible').first().click();
    await page.locator('.ath-card[data-athlete]').first().click();
    await page.locator('#view-atleta .tabs').waitFor();
    await noOverflow(page, size.name + ' · Piano');

    await page.locator('[data-tab="profilo"]').click();
    await noOverflow(page, size.name + ' · Profilo');

    /* Su schermo largo le schede vanno a capo: l'ultima (Progressi) non deve
       restare fuori dalla barra. Sul tablet la barra scorre ancora, ed è
       voluto: dieci schede non entrano in 834px. */
    if (size.name === 'desktop') {
      const clipped = await page.evaluate(() => {
        const bar = document.querySelector('#view-atleta .tabs');
        return bar ? bar.scrollWidth - bar.clientWidth : 0;
      });
      expect(clipped, 'desktop: la barra delle schede nasconde ' + clipped + 'px')
        .toBeLessThanOrEqual(1);
    }
  });
}

test('sei interfacce staff cambiano layout e mantengono le viste utilizzabili', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.locator('#nav [data-nav="atleti"]').click();
  const themes = [
    ['desk', 'Da gestire'],
    ['calendar', 'Calendario e piani'],
    ['athlete', 'Scheda atleta'],
    ['review', 'Revisioni da gestire'],
    ['race', 'Pianifica una gara'],
    ['settings', 'Preferenze di lavoro']
  ];
  for (const [id, label] of themes) {
    await page.locator('.side [data-act="moreMenu"]').click();
    await page.getByRole('combobox', { name: 'Interfaccia', exact: true }).selectOption(id);
    await expect(page.locator('html')).toHaveAttribute('data-workspace', id);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('complementary', { name: label, exact: true })).toBeVisible();
    await noOverflow(page, id + ' · desktop');
    await page.setViewportSize({ width: 320, height: 720 });
    await noOverflow(page, id + ' · telefono');
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.locator('#nav [data-nav="admin"]').click();
  await expect(page.getByRole('heading', { name: 'Amministrazione del sito' })).toBeVisible();
  await noOverflow(page, 'Impostazioni · configurazione');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-workspace', 'settings');
});
