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
    const stripText = await strip.innerText();
    check(/Calorie/.test(stripText) && /Acqua/.test(stripText) && /Check-in/.test(stripText) && /Messaggi/.test(stripText), 'Oggi: striscia con calorie, acqua, check-in e messaggi');
    check(await page.locator('#oggiLive').getAttribute('aria-live') === 'polite', 'Oggi: i numeri si annunciano');
    const oggiTiles = await page.evaluate(() => Array.from(document.querySelectorAll('#view-mio .today-support .tile-label')).map(el => el.textContent));
    check(oggiTiles.indexOf('Idratazione') < 0 && oggiTiles.indexOf('Peso') < 0, 'Oggi: idratazione e peso stanno nella striscia, non nei riquadri');
    check(await page.locator('#view-mio .nutrition-summary').count() === 1, 'Oggi: riepilogo nutrizionale');
    check(await page.locator('#view-mio .day-plan').evaluate(el => el.textContent.indexOf('Giornata senza piano') >= 0 || el.textContent.indexOf('Prossimo pasto') >= 0), 'Oggi: piano del giorno con il prossimo pasto');
    if (width === 390) {
      await page.setViewportSize({ width: 320, height: 720 });
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
        Array.from(document.querySelectorAll('#view-mio .today-strip-meta > span')).every(el => el.getBoundingClientRect().right <= innerWidth + 1));
      check(fits, 'Oggi: righe a capo e nessuno scorrimento a 320 px');
      await page.setViewportSize({ width, height: 900 });
    }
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
    const profile = page.locator('#view-mio [data-x-profile]');
    await profile.click();
    check(await profile.getAttribute('aria-expanded') === 'true', 'Profilo: il pulsante visibile annuncia il menu aperto');
    await page.keyboard.press('Escape');
    check(await profile.getAttribute('aria-expanded') === 'false', 'Profilo: Escape chiude il menu');
    check(await profile.evaluate(button => button === document.activeElement), 'Profilo: il fuoco torna al pulsante');
    if (width === 390) {
      await page.locator('[data-x-more]').click();
      await page.keyboard.press('Escape');
      check(await page.locator('[data-x-more]').getAttribute('aria-expanded') === 'false', 'Altro: chiusura con Escape');
    }
  }
  /* La tavolozza è una sola: nessun comando «Temi», nessun selettore per
     scheda e nessun data-theme; il fondo resta il panna, il pannello blu
     notte e l'accento del tema atleta. */
  check(await page.locator('#view-mio [data-act="chooseTheme"], #themeBtnSide').count() === 0, 'Nessun comando Temi');
  check(await page.locator('html').getAttribute('data-theme') === null, 'Niente data-theme');
  check(await page.locator('html').getAttribute('data-workspace') === null, 'Nessun tema di ogni scheda');
  await tab('profilo');
  check(await page.getByRole('combobox', { name: 'Tema', exact: true }).count() === 0, 'Nessun selettore dei temi nel Profilo');
  check(await page.getByRole('combobox', { name: 'Dimensione testo', exact: true }).count() === 1, 'La dimensione testo resta');
  await tab('oggi');
  const palette = await page.evaluate(() => ({
    bg: getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(),
    panel: getComputedStyle(document.documentElement).getPropertyValue('--panel').trim(),
    accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    gold: getComputedStyle(document.documentElement).getPropertyValue('--gold').trim()
  }));
  check(palette.bg === '#FDFBF7', 'Fondo panna della tavolozza sola');
  check(palette.panel === '#0D1826', 'Pannello blu notte della tavolozza sola');
  check(palette.accent === '#4C6427', 'Accento del tema atleta');
  check(palette.gold === '#855200', 'Oro del banco di lavoro');
  await page.reload();
  await page.locator('.athlete-nav').waitFor();
  check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()) === palette.bg, 'La tavolozza resta dopo reload');
  return { passed: checks.length, checks };
};
