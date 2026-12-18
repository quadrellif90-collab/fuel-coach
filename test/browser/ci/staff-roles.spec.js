'use strict';

/* I quattro ruoli in un browser vero: amministratore e nutrizionista si creano
   qui con password generate al volo (nessuna credenziale condivisa in chat), e
   ognuno entra nel **suo** gestionale. Coach e atleta sono già provati da
   `reliability.spec.js` (percorso prodotto) e `athlete-smoke.js`. */

const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const crypto = require('node:crypto');
const net = require('node:net');
const { base, port } = require('./port.js');

const root = path.resolve(__dirname, '../../..');
const directory = path.join(root, 'artifacts', 'browser-roles-' + process.pid);
const password = crypto.randomBytes(18).toString('hex');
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

/* La porta è quella di `playwright.config.js` (`FC_QA_PORT`, 3000 di norma):
   se un altro servizio la occupa la suite non parte a metà. */
function portFree(value) {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once('error', () => resolve(false));
    probe.listen(value, '127.0.0.1', () => probe.close(() => resolve(true)));
  });
}

test.beforeAll(async () => {
  fs.mkdirSync(directory, { recursive: true });
  if (!(await portFree(port))) {
    throw new Error('la porta ' + port + ' è occupata: ferma il servizio o lancia con FC_QA_PORT=<porta libera>');
  }
  server = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: directory, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex')
    },
    stdio: 'ignore'
  });
  for (let i = 0; i < 300; i++) {
    if (server.exitCode !== null) throw new Error('Server QA terminato durante l’avvio');
    try { if ((await fetch(base + '/readyz')).ok) { await raiseApiLimit(); return; } } catch (_) { /* attesa */ }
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

async function login(page, user, pass) {
  await page.goto('/');
  await page.locator('#loginUser').fill(user);
  await page.locator('#loginPass').fill(pass);
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.locator('#loginPass').press('Enter')]);
  await page.waitForFunction(() => window.FC?.getRole());
  await page.locator('#termsOk:visible, .ath-card:visible, #nav:visible').first().waitFor();
  if (await page.locator('#termsOk').isVisible()) {
    await page.locator('#termsOk').check();
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle' }), page.locator('#termsGo').click()]);
    await page.waitForFunction(() => window.FC?.getRole());
  }
}

/* L'amministratore crea un accesso staff e riceve la password una volta sola:
   la prova la usa qui, senza scriverla in nessun file. */
async function makeStaff(page, role) {
  const user = 'qa.' + role + '.' + crypto.randomBytes(3).toString('hex');
  const response = await page.request.post('/api/admin/staff', {
    headers: { 'X-Requested-With': 'fuel-coach' },
    data: { name: 'QA ' + role, user: user, role: role }
  });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.staff.role).toBe(role);
  expect(typeof body.password).toBe('string');
  expect(body.password.length).toBeGreaterThanOrEqual(12);
  return { user: user, password: body.password };
}

async function logout(page) {
  await page.request.post('/api/logout', { headers: { 'X-Requested-With': 'fuel-coach' } });
}

test('amministratore: crea nutrizionista e amministratore, e ognuno entra nel suo ruolo', async ({ page }) => {
  await login(page, 'admin', password);
  expect(await page.evaluate(() => window.FC.getRole())).toBe('admin');

  /* Il gestionale del sito è solo dell'amministratore. */
  await page.locator('#nav [data-nav="admin"]').first().click();
  await expect(page.locator('#view-admin')).toBeVisible();
  await expect(page.locator('#view-admin')).toContainText('Amministrazione del sito');

  const nutritionist = await makeStaff(page, 'nutrizionista');
  const second = await makeStaff(page, 'admin');

  /* Il nutrizionista entra, ma non nel gestionale del sito e non crea accessi. */
  await logout(page);
  await login(page, nutritionist.user, nutritionist.password);
  expect(await page.evaluate(() => window.FC.getRole())).toBe('nutrizionista');
  await expect(page.locator('.ath-card').first()).toBeVisible();
  expect(await page.locator('[data-nav="admin"]').count()).toBe(0);
  expect((await page.request.post('/api/admin/staff', {
    headers: { 'X-Requested-With': 'fuel-coach' },
    data: { name: 'Non permesso', user: 'qa.non.permesso', role: 'coach' }
  })).status()).toBe(403);
  expect((await page.request.post('/api/admin/staff/remove', {
    headers: { 'X-Requested-With': 'fuel-coach' },
    data: { id: 'qualsiasi' }
  })).status()).toBe(403);

  /* Il secondo amministratore entra nel gestionale: il ruolo è davvero suo. */
  await logout(page);
  await login(page, second.user, second.password);
  expect(await page.evaluate(() => window.FC.getRole())).toBe('admin');
  await page.locator('#nav [data-nav="admin"]').first().click();
  await expect(page.locator('#view-admin')).toBeVisible();
  await expect(page.locator('#view-admin')).toContainText('Amministrazione del sito');
});

test('F-005: il nuovo atleta compare in Atleti dopo l’invito senza ricaricare', async ({ page }) => {
  const name = 'QA Invito ' + crypto.randomBytes(5).toString('hex');
  await login(page, 'admin', password);
  expect(await page.evaluate(() => window.FC.getRole())).toBe('admin');
  await page.locator('[data-nav="atleti"]:visible').first().click();

  const athletes = page.locator('#view-atleti');
  const card = athletes.locator('.ath-card[data-athlete]').filter({ hasText: name });
  await expect(athletes).toBeVisible();
  await expect(card).toHaveCount(0);
  await athletes.getByRole('button', { name: 'Invita atleta', exact: true }).click();

  const dialog = page.getByRole('dialog');
  await dialog.locator('#xInviteName').fill(name);
  for (const id of ['xInviteEmail', 'xInviteTelegram', 'xInviteWhatsapp']) {
    await expect(dialog.locator('#' + id)).not.toBeChecked();
  }

  const navigations = [];
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  });
  const [response] = await Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === '/api/invites' && r.request().method() === 'POST'),
    dialog.getByRole('button', { name: 'Genera il link' }).click()
  ]);
  expect(response.ok()).toBe(true);
  expect(response.request().postDataJSON().channels).toEqual([]);
  await expect(dialog.getByText('Link pronto', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Chiudi', exact: true }).click();
  await expect(card).toBeVisible();
  expect(navigations).toEqual([]);
});

test('navigazione staff: priorità per ruolo, schede amministrative e invito dalla ricerca', async ({ page }) => {
  await login(page, 'admin', password);
  const nutritionist = await makeStaff(page, 'nutrizionista');
  const both = await makeStaff(page, 'nutricoach');
  await expect(page.getByRole('navigation', { name: 'Sezioni di amministrazione' })).toBeVisible();
  await expect(page.locator('[data-admin-tab]')).toHaveCount(11);
  await expect(page.getByRole('button', { name: 'Scarica archivio completo' })).toHaveCount(0);
  await page.locator('[data-admin-tab="backup"]').click();
  await expect(page.getByRole('button', { name: 'Scarica archivio completo' })).toBeVisible();

  const roles = [
    {user: 'coach', password, priorities: ['Atleti', 'Calendario', 'Inbox', 'Gruppi']},
    {...nutritionist, priorities: ['Atleti', 'Schemi', 'Inbox', 'Ricette']},
    {...both, priorities: ['Atleti', 'Calendario', 'Schemi', 'Inbox']}
  ];
  for (const person of roles) {
    await page.setViewportSize({width:1280,height:900});
    await logout(page);
    await login(page, person.user, person.password);
    const priority = page.locator('#nav').getByRole('group', {name:'Priorità'});
    await expect(priority.locator('button > span')).toHaveText(person.priorities);
    await page.setViewportSize({width:390,height:844});
    await expect(page.locator('#bottomnav [data-nav] > span')).toHaveText(person.priorities);
    await page.locator('#bottomnav [data-act="moreMenu"]').click();
    const more = page.getByRole('dialog',{name:'Altro',exact:true});
    await expect(more.locator('[data-nav="atleti"]')).toHaveCount(0);
    await expect(more.locator('[data-nav="integrazioni"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+k');
    const search = page.getByRole('dialog',{name:'Cerca in Fuel Coach'});
    await search.getByRole('combobox').fill('Invita atleta');
    await page.keyboard.press('Enter');
    await expect(page.locator('#modalBox')).toContainText('Genera il link');
    await page.keyboard.press('Escape');
  }
});

test('ridisegno staff: ricerca visibile, riepilogo atleti e filtro Inbox', async ({ page }) => {
  await login(page, 'coach', password);
  await expect(page.getByRole('region', {name:'Riepilogo atleti'})).toBeVisible();
  await expect(page.getByRole('searchbox', {name:'Cerca atleta'})).toBeVisible();
  await page.locator('.side [data-act="workspaceSearch"]').click();
  const search = page.getByRole('dialog',{name:'Cerca in Fuel Coach'});
  await expect(search.getByRole('combobox')).toBeFocused();
  await page.keyboard.press('Escape');
  const inboxNav = page.locator('#nav [data-nav="inbox"]');
  await inboxNav.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeFocused();
  await expect(page.getByRole('region',{name:'Riepilogo inbox'})).toBeVisible();
  await page.getByRole('button',{name:'Da gestire',exact:true}).click();
  await expect(page.getByRole('button',{name:'Da gestire',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(page.getByRole('button',{name:'Da gestire',exact:true})).toBeFocused();
});

test('amministrazione ignora un errore in ritardo quando si cambia scheda', async ({ page }) => {
  await login(page, 'admin', password);
  const users = page.locator('[data-admin-tab="utenti"]');
  const sessions = page.locator('[data-admin-tab="sessioni"]');
  let release;
  const hold = new Promise(resolve => { release = resolve; });
  let reached;
  const requestStarted = new Promise(resolve => { reached = resolve; });
  await page.route('**/api/admin/users', async route => {
    reached();
    await hold;
    await route.fulfill({ status:503, json:{error:'Risposta Utenti non disponibile'} });
  });
  try {
    await users.click();
    await requestStarted;
    await sessions.click();
    await expect(sessions).toHaveAttribute('aria-current','page');
    await expect(page.locator('#adminBody')).not.toContainText('Caricamento…');
    const lateResponse = page.waitForResponse(response => response.url().endsWith('/api/admin/users'));
    release();
    await lateResponse;
    await expect(page.locator('#adminBody')).not.toContainText('Risposta Utenti non disponibile');
    await expect(sessions).toHaveAttribute('aria-current','page');
  } finally { release(); }
});

test('cambio carico: l’Inbox del nutrizionista apre e approva il piano del giorno', async ({ page }) => {
  await login(page, 'admin', password);
  const nutritionist = await makeStaff(page, 'nutrizionista');
  await logout(page);
  await login(page, 'coach', password);
  const archive = await (await page.request.get('/api/state')).json();
  const athlete = archive.athletes[0];
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Rome' }).format(new Date());
  expect(await page.evaluate(() => FC.util.today())).toBe(date);
  const day = (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const athletePassword = crypto.randomBytes(18).toString('hex');
  const headers = {'X-Requested-With':'fuel-coach'};
  expect((await page.request.post('/api/code', {
    headers, data: { id: athlete.id, code: athletePassword }
  })).ok()).toBe(true);
  const before = await (await page.request.get('/api/athlete/plan?athleteId=' + athlete.id)).json();
  const current = before.loads && before.loads[day];
  const response = await page.request.post('/api/athlete/training', {
    headers: {'X-Requested-With':'fuel-coach'},
    data: {athleteId:athlete.id,index:day,load:current === 'intenso' ? 'gara' : 'intenso'}
  });
  expect(response.ok()).toBe(true);
  expect((await response.json()).changed).toBe(true);
  const revision = { athleteId: athlete.id, date, version: 1, action: 'take' };
  expect((await page.request.post('/api/coaching/nutrition-revision', { headers, data: revision })).status()).toBe(403);
  await page.locator('#nav [data-nav="inbox"]').click();
  await expect(page.getByRole('region',{name:'Cambi di carico recenti'})).toHaveCount(0);
  await logout(page);
  await login(page, nutritionist.user, nutritionist.password);
  await page.locator('#nav [data-nav="inbox"]').click();
  const updates = page.getByRole('region',{name:'Cambi di carico recenti'});
  await expect(updates).toContainText(athlete.name);
  await updates.getByRole('button',{name:'Rivedi il piano',exact:true}).press('Enter');
  await expect(page.locator('#view-atleta')).toBeVisible();
  const dayButton = page.locator('#view-atleta button[data-day="' + day + '"]');
  await expect(dayButton).toHaveClass(/\bon\b/);
  await expect(dayButton).toBeFocused();
  await page.locator('#nav [data-nav="inbox"]').click();
  const board = page.getByRole('region', {name:'Revisioni del piano'});
  await board.getByRole('button', {name:/Prendi in carico/}).press('Enter');
  await expect(board.getByRole('button', {name:'Approva revisione'})).toBeVisible();
  expect((await page.request.post('/api/coaching/nutrition-revision', { headers, data: revision })).status()).toBe(409);
  const scheme = archive.schemes[1];
  await board.getByLabel('Schema da approvare').selectOption(scheme.id);
  await expect(board.locator('[data-review-preview]')).toContainText(scheme.name);
  await board.getByLabel('Nota per l’atleta').fill('Piano datato verificato in QA');
  await board.getByRole('button', {name:'Approva revisione'}).press('Enter');
  await expect(board.locator('[aria-current="step"]')).toHaveText('Approvato');
  await logout(page);
  await login(page, archive.auth[athlete.id].user, athletePassword);
  await expect(page.getByText('Piano datato verificato in QA')).toBeVisible();
  const visible = await (await page.request.get('/api/state')).json();
  expect(visible.nutritionReviews).toEqual([
    expect.objectContaining({ athleteId: athlete.id, date, schemeId: scheme.id, status: 'approved', note: 'Piano datato verificato in QA' })
  ]);
  expect(visible.nutritionReviews[0]).not.toHaveProperty('before');
});
