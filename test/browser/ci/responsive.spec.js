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
/* Porta diversa da quella della `baseURL` (vedi `port.js`): l'altro scenario ha
   il suo server e i file girano uno alla volta, ma due server sulla stessa porta
   si scontrerebbero. `sibling` sta nello stesso intervallo di `FC_QA_PORT`. */
const { sibling } = require('./port.js');
const port = sibling(1);
const base = 'http://127.0.0.1:' + port;
let server;

/* La suite condivide un solo server e l'indirizzo locale: il tetto delle API al
   minuto è per persona, e le prove lo esauriscono da sole (429 sul pannello).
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
    try { if ((await fetch(base + '/readyz')).ok) { await raiseApiLimit(); return; } } catch (_) { /* riprova */ }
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
async function login(page, user = 'admin') {
  await page.goto(base + '/');
  await page.locator('#loginUser').fill(user);
  await page.locator('#loginPass').fill(password);
  await page.locator('#loginPass').press('Enter');
  const consent = page.locator('#termsOk');
  const admin = page.locator('#view-admin.on h1, #view-atleti.on h1');
  await page.locator('#termsOk:visible, #view-admin.on h1').first().waitFor();
  if (await consent.isVisible()) {
    await consent.check();
    await page.locator('#termsGo').click();
  }
  await expect(admin).toBeVisible();
}

async function noOverflow(page, where) {
  const m = await page.evaluate(() => {
    const { scrollWidth: scroll, clientWidth: client } = document.documentElement;
    const outside = [];
    if (scroll > client + 1) {
      for (const element of document.querySelectorAll('main .view.on *, #modal.on *')) {
        const right = element.getBoundingClientRect().right;
        if (right <= client + 1 || element.closest('.table-wrap')) continue;
        outside.push({ element: element.tagName + (element.id ? '#' + element.id : ''), class: element.getAttribute('class'), right: Math.round(right) });
      }
    }
    return { scroll, client, outside: outside.slice(0, 12) };
  });
  expect(m.scroll, where + ' scorre in orizzontale (' + m.scroll + ' > ' + m.client + ') ' + JSON.stringify(m.outside))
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

test('toolbox admin mostra i cinque ruoli con la larghezza scelta e nessun tema', async ({ page }) => {
  const previewUrl = '/api/admin/role-preview?role=coach';
  expect((await page.request.get(base + previewUrl)).status()).toBe(401);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  const launch = page.getByRole('button', { name: 'Anteprima per ruolo', exact: true });
  await launch.press('Enter');
  const panel = page.getByRole('dialog', { name: 'Anteprima per ruolo', exact: true });
  const role = panel.getByLabel('Ruolo');
  const frame = page.frameLocator('#previewFrame');
  const layouts = [
    ['coach', '#view-atleti'],
    ['nutrizionista', '#view-atleti'],
    ['nutricoach', '#view-atleti'],
    ['atleta', '#view-mio'],
    ['admin', '#view-admin']
  ];
  await expect(panel.getByLabel('Tema dell’anteprima')).toHaveCount(0);
  for (const [actor, view] of layouts) {
    await role.selectOption(actor);
    await panel.getByRole('button', { name: 'Apri anteprima' }).click();
    await expect(frame.locator('body')).toHaveAttribute('data-role', actor);
    await expect(frame.locator(view)).toBeVisible();
    await expect(frame.locator('html')).not.toHaveAttribute('data-theme', /.*/);
    await expect(frame.locator('html')).not.toHaveAttribute('data-workspace', /.*/);
    if (actor !== 'admin') await expect(frame.locator('#nav [data-nav="admin"]')).toHaveCount(0);
  }
  await panel.getByLabel('Formato').selectOption('mobile');
  await expect.poll(async () => (await page.locator('#previewFrame').boundingBox()).width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 320, height: 720 });
  await noOverflow(page, 'Anteprima per ruolo a 320 px');
  await panel.getByRole('button', { name:'Chiudi' }).click();
  await expect(launch).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-role', 'admin');
  await page.request.post(base + '/api/logout', { headers: { 'X-Requested-With':'fuel-coach' } });
  await login(page, 'coach');
  expect((await page.request.get(base + previewUrl)).status()).toBe(403);
  await expect(launch).toHaveCount(0);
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

/* La barra inferiore a 320 px: cinque voci, l'ultima è «Altro», cioè l'unica
   via alle sezioni che non stanno in barra. Se esce dal bordo, chi ha un
   telefono piccolo non la vede, perché la barra sembra ferma. */
test('F-055: a 320 px le cinque voci della barra inferiore restano dentro il bordo', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await login(page);
  const box = await page.evaluate(() => {
    const nav = document.getElementById('bottomnav');
    if (!nav || getComputedStyle(nav).display === 'none') return { hidden: true };
    const area = nav.getBoundingClientRect();
    const items = Array.from(nav.querySelectorAll('button')).map((b) => {
      const r = b.getBoundingClientRect();
      return { label: (b.innerText || '').trim(), left: r.left, right: r.right, height: r.height };
    });
    return {
      hidden: false,
      navLeft: area.left,
      navRight: area.right,
      scroll: nav.scrollWidth,
      client: nav.clientWidth,
      items
    };
  });
  expect(box.hidden, 'a 320 px la barra inferiore deve esserci').toBe(false);
  /* Le quattro voci cambiano con il ruolo; l'ultima è sempre «Altro». */
  expect(box.items.length, 'la barra inferiore ha quattro voci più Altro').toBe(5);
  expect(box.items[box.items.length - 1].label, 'l\'ultima voce è Altro').toBe('Altro');
  for (const item of box.items) {
    expect(item.label.length, 'una voce della barra senza etichetta').toBeGreaterThan(0);
    expect(item.left, item.label + ' esce a sinistra della barra')
      .toBeGreaterThanOrEqual(box.navLeft - 1);
    expect(item.right, item.label + ' esce a destra della barra')
      .toBeLessThanOrEqual(box.navRight + 1);
    expect(item.height, item.label + ' è più basso del bersaglio minimo')
      .toBeGreaterThanOrEqual(44);
  }
  expect(box.scroll, 'la barra inferiore a 320 px deve entrare senza scorrimento')
    .toBeLessThanOrEqual(box.client + 1);
});

test('la tavolozza è una sola e le schermate dello staff restano utilizzabili', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page);
  await page.locator('#view-admin .kv').first().waitFor();
  await expect(page.locator('#themeBtnSide')).toHaveCount(0);
  await expect(page.locator('#view-admin').getByRole('combobox', { name: 'Tema', exact: true })).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/);
  await expect(page.locator('html')).not.toHaveAttribute('data-workspace', /.*/);
  await expect(page.getByRole('heading', { name: 'Amministrazione del sito', exact: true })).toBeVisible();
  const palette = await page.evaluate(() => ({
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    panel: getComputedStyle(document.documentElement).getPropertyValue('--panel').trim(),
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    gold: getComputedStyle(document.documentElement).getPropertyValue('--gold').trim()
  }));
  expect(palette).toEqual({ bg: '#EEF3F5', panel: '#001319', accent: '#0066B3', gold: '#92400E' });

  for (const [id, label] of [['atleti', 'Atleti'], ['calendario', 'Calendario'], ['inbox', 'Inbox']]) {
    await page.locator('#nav [data-nav="' + id + '"]').click();
    await expect(page.locator('#view-' + id)).toBeVisible();
    await noOverflow(page, label + ' · desktop');
    await page.setViewportSize({ width: 320, height: 720 });
    await noOverflow(page, label + ' · telefono');
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.locator('#nav [data-nav="atleti"]').click();
  await page.locator('.ath-card[data-athlete]').first().click();
  await expect(page.locator('#view-atleta .tabs')).toBeVisible();
  await expect(page.locator('#view-atleta [data-tab="piano"]')).toHaveAttribute('aria-current', 'page');
  await page.locator('#view-atleta [data-tab="profilo"]').click();
  await expect(page.locator('#view-atleta [data-tab="profilo"]')).toHaveAttribute('aria-current', 'page');
  await noOverflow(page, 'Profilo atleta · desktop');
  await page.setViewportSize({ width: 320, height: 720 });
  await noOverflow(page, 'Profilo atleta · telefono');
  await page.locator('#bottomnav [data-nav="admin"]').click();
  await expect(page.locator('#view-admin')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Amministrazione del sito', exact: true })).toBeVisible();
  await noOverflow(page, 'Amministrazione · telefono a 320 px');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await page.locator('#view-admin .kv').first().waitFor();
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim());
  expect(after).toBe('#EEF3F5');
});
