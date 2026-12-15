'use strict';

// Eseguire con Playwright su una sessione atleta già autenticata.
// Navigazione e preferenze locali: non scrive dati sanitari o di produzione.
module.exports = async function athleteSmoke(page) {
  page.setDefaultTimeout(5000);
  const checks = [];
  function check(ok, label) {
    if (!ok) throw new Error(label);
    checks.push(label);
  }
  async function tab(id) {
    const button = page.locator('.athlete-nav [data-x-tab="' + id + '"]');
    if (!await button.isVisible()) await page.locator('[data-x-more]').click();
    await button.press('Enter');
    await page.locator('.athlete-nav [data-x-tab="' + id + '"][aria-current="page"]').waitFor({ state: 'attached' });
    checks.push('Scheda ' + id);
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const id of ['oggi', 'piano', 'diario', 'salute', 'allenamenti', 'ricette', 'messaggi', 'profilo']) {
      await tab(id);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Nessun overflow ' + id + ' a ' + width);
    }
    await tab('oggi');
    const strip = page.getByRole('region', { name: 'Oggi in breve' });
    check(await strip.getByText('kcal assunte', { exact: false }).count() === 0, 'Oggi: calorie indicate una volta');
    const water = await strip.locator('.today-strip-meta span').first().locator('b').innerText();
    await tab('diario');
    const diaryWater = page.locator('.card').filter({ has: page.getByRole('heading', { name: 'Idratazione', exact: true }) });
    check((await diaryWater.locator('.chip').innerText()) === water, 'Oggi e Diario: stesso obiettivo idrico');
    check(await page.getByRole('combobox', { name: 'App di origine', exact: true }).count() === 1, 'Import: origine etichettata');
    check(await page.getByRole('button', { name: 'File del diario', exact: true }).count() === 1, 'Import: file etichettato');
    await tab('salute');
    for (const id of ['parametri', 'esami', 'visite', 'infortuni']) {
      await page.locator('[data-clinic-tab="' + id + '"]').click();
      check(await page.locator('[data-clinic-tab="' + id + '"]').getAttribute('class') === 'on', 'Salute: ' + id);
    }
    for (const id of ['endurance', 'body', 'health', 'nutrition']) {
      await page.locator('[data-radar-preset="' + id + '"]').click();
      check((await page.locator('[data-radar-preset="' + id + '"]').getAttribute('class')).includes('on'), 'Radar: ' + id);
    }
    await tab('ricette');
    for (const id of ['assegnate', 'catalogo', 'mie']) {
      await page.locator('[data-act="x-recipes-tab"][data-tab="' + id + '"]').click();
      check((await page.locator('[data-act="x-recipes-tab"][data-tab="' + id + '"]').getAttribute('class')).includes('on'), 'Ricette: ' + id);
    }
    await tab('piano');
    /* Il piano è un calendario del mese: ogni data è una cella selezionabile. */
    check(await page.locator('.athlete-content .cal-week').isVisible(), 'Piano: calendario del mese');
    const planCells = page.locator('.athlete-content [data-x-pday]');
    check(await planCells.count() >= 28, 'Piano: tutte le date del mese');
    await planCells.nth(9).click();
    check(await page.locator('.athlete-content [data-x-pday][aria-current="date"]').count() === 1, 'Piano: giorno selezionato');
    await page.locator('.athlete-content [data-x-pmonth="1"]').click();
    check(await page.locator('.athlete-content .cal-week').isVisible(), 'Piano: mese successivo');
    await page.locator('.athlete-content [data-x-pmonth="0"]').click();
    check(await page.locator('.athlete-content .cal-week').isVisible(), 'Piano: torna a oggi');
    await tab('profilo');
    await page.locator('[data-theme-preference]').selectOption('light');
    const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.locator('#view-mio [data-x-toggle-theme] svg').click();
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'Tema: pulsante');
    check(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) !== light, 'Tema: colori applicati');
    const profile = page.locator('#view-mio [data-x-profile]');
    await profile.click();
    check(await profile.getAttribute('aria-expanded') === 'true', 'Profilo: il pulsante visibile annuncia il menu aperto');
    await page.keyboard.press('Escape');
    check(await profile.getAttribute('aria-expanded') === 'false', 'Profilo: Escape chiude il menu');
    check(await profile.evaluate(button => button === document.activeElement), 'Profilo: il fuoco torna al pulsante');
    await profile.click();
    await page.locator('#profileMenu [data-x-toggle-theme]').click();
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'light'), 'Tema: menu profilo');
    await page.locator('[data-theme-preference]').selectOption('dark');
    await page.reload();
    await page.locator('.athlete-nav').waitFor();
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'dark'), 'Tema: persistenza dopo reload');
    await tab('profilo');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.locator('[data-theme-preference]').selectOption('system');
    check(await page.evaluate(() => document.documentElement.dataset.theme === 'light'), 'Tema Sistema: chiaro');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    checks.push('Tema Sistema: cambio del dispositivo');
    await page.emulateMedia({ colorScheme: null });
    await page.locator('[data-theme-preference]').selectOption('light');
    if (width === 390) {
      await page.locator('[data-x-more]').click();
      await page.keyboard.press('Escape');
      check(await page.locator('[data-x-more]').getAttribute('aria-expanded') === 'false', 'Altro: chiusura con Escape');
    }
  }
  await tab('profilo');
  await page.getByRole('combobox', { name: 'Tema', exact: true }).selectOption('calendar');
  check(await page.locator('html').getAttribute('data-workspace') === 'calendar', 'Interfaccia: calendario');
  const mode = await page.locator('html').getAttribute('data-theme');
  await tab('oggi');
  check(await page.getByRole('heading', { name: 'Progressi di oggi', exact: true }).isVisible(), 'Calendario: progresso del giorno in primo piano');
  const extraDay = page.getByText('Riepilogo e monitoraggio', { exact: true });
  await extraDay.press('Enter');
  check(await page.locator('.guided-day .today-week').isVisible(), 'Calendario: settimana disponibile nel riepilogo');
  await tab('profilo');
  await page.getByRole('combobox', { name: 'Tema', exact: true }).selectOption('race');
  check(await page.locator('.athlete-nav .nav-primary [data-x-tab="gara"]').count() === 1, 'Giorno gara: ingresso principale');
  await page.reload();
  await page.locator('.athlete-nav').waitFor();
  check(await page.locator('html').getAttribute('data-workspace') === 'race', 'Interfaccia: persistenza dopo reload');
  check(await page.locator('html').getAttribute('data-theme') === mode, 'Interfaccia e chiaro/scuro indipendenti');
  return { passed: checks.length, checks };
};
