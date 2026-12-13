'use strict';
// Scrive SOLO su un archivio QA: il controllo dell'origine impedisce l'uso in produzione.
module.exports = async function coachingFlow(page, credentials) {
  if (!/^https?:\/\/(fuel-coach-qa\.test|localhost|127\.0\.0\.1)([:/]|$)/.test(page.url())) throw new Error('Questo test richiede un archivio QA isolato');
  page.setDefaultTimeout(7000);
  const checks = [];
  const stamp = 'Prova browser ' + Date.now();
  function check(ok, name) { if (!ok) throw new Error(name); checks.push(name); }
  async function tab(id) {
    const el = page.locator('.athlete-nav [data-x-tab="' + id + '"]');
    if (!await el.isVisible()) await page.locator('[data-x-more]').click();
    await el.click();
  }
  async function save(action) { await page.locator('[data-coaching="' + action + '"]').click(); await page.locator('#modal.on').waitFor({ state: 'hidden' }); }
  async function login(user, pass) {
    await page.locator('#loginUser').fill(user);
    await page.locator('#loginPass').fill(pass);
    await page.getByRole('button', { name: 'Accedi', exact: true }).click();
    await page.waitForFunction(() => window.FC.getRole() != null || document.querySelector('#termsOk'));
    await page.locator('#termsOk:visible, .ath-card:visible, .athlete-nav:visible').first().waitFor();
    if (await page.locator('#termsOk').isVisible()) { await page.locator('#termsOk').check(); await page.locator('#termsGo').click(); }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  if (!await page.locator('.athlete-nav').isVisible()) await login(credentials.athleteUser, credentials.athletePass);
  await page.locator('.athlete-nav').waitFor();
  await tab('piano');
  await page.locator('[data-coaching=request-new]').click();
  await page.locator('#coachingReason').selectOption('altro');
  await page.locator('[data-coaching=request-save]').click();
  await page.locator('#coachingError').filter({ hasText: 'descrivi' }).waitFor();
  checks.push('Richiesta vuota rifiutata');
  await page.locator('#coachingNote').fill(stamp);
  await save('request-save');
  check(await page.locator('.athlete-content details').filter({ hasText: stamp }).count() > 0, 'Richiesta visibile all’atleta');
  await tab('allenamenti');
  await page.locator('[data-coaching=fuel-new]').click();
  await page.locator('#coachingDuration').fill('90');
  await page.locator('#coachingCarbs').fill('65');
  await page.locator('#coachingFluid').fill('600');
  await page.locator('#coachingSymptoms').fill('0');
  await page.locator('#coachingProducts').fill(stamp);
  await save('fuel-save');
  check((await page.locator('.athlete-content').innerText()).includes('fastidio 0/10'), 'Zero fastidi conservato');
  check((await page.locator('.athlete-content').innerText()).includes('Dati limitati'), 'Poche prove non danno falsa certezza');
  await tab('profilo'); await page.locator('[data-x-logout]').click();
  await page.locator('#loginUser:visible').waitFor();
  await login(credentials.coachUser, credentials.coachPass);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('.ath-card').first().waitFor();
  check((await page.locator('.ath-card').first().innerText()).includes('Richiesta sul piano'), 'Coach avvisato nella lista atleti');
  await page.locator('.ath-card').first().click();
  const request = page.locator('details').filter({ has: page.locator('p', { hasText: stamp }) }).filter({ has: page.locator('[data-coaching=request-reply]') }).first();
  await request.locator('summary').click(); await request.locator('[data-coaching=request-reply]').click();
  await page.locator('#coachingReply').fill('Risposta ' + stamp); await save('reply-save');
  check((await page.locator('#view-atleta').innerText()).includes('Gestita'), 'Coach risponde e gestisce la richiesta');
  await page.getByText('Primo accesso e prove dell’atleta', { exact: true }).click();
  await page.locator('[data-coaching=intro-edit]').click();
  await page.locator('#coachingIntro').fill('Benvenuto ' + stamp); await save('intro-save');
  await page.locator('[data-coaching=plan-new]').click();
  await page.locator('#coachingPlanReason').fill('Prima versione ' + stamp); await save('plan-save');
  checks.push('Coach registra una versione motivata');
  await page.locator('#view-atleta [data-tab=profilo]').click();
  /* Il peso è allenamento e resta del coach; il fabbisogno è nutrizione e con la
     separazione dei compiti accesa lo scrive il nutrizionista, non il coach. */
  const weight = page.locator('[data-ath=weight]');
  const originalBase = Number(await page.locator('[data-ath=base]').inputValue());
  const original = Number(await weight.inputValue());
  const saved = page.waitForResponse(r => r.url().includes('/api/state') && r.request().method() === 'PUT');
  await weight.fill(String(original + 1)); await weight.press('Tab');
  const savedResponse = await saved;
  const savedBody = await savedResponse.json();
  check(savedResponse.status() === 200 && !(savedBody.conflicts || []).length, 'Salvataggio ordinario preserva i nuovi dati senza conflitti');
  await page.locator('#view-atleta [data-tab=piano]').click();
  check((await page.locator('#view-atleta').innerText()).includes('modifiche non ancora registrate'), 'Bozza distinta dalla versione archiviata');
  await page.locator('[data-coaching=plan-new]').click();
  await page.locator('#coachingPlanReason').fill('Adattamento ' + stamp); await save('plan-save');
  const archive = await page.evaluate(() => { const a = window.FC.model.athlete(); return a.planHistory.slice(-2).map(p => ({ base: p.plan.base, reason: p.reason })); });
  check(archive[0].base === originalBase && archive[1].base === originalBase, 'La nuova versione non altera la vecchia');
  await page.locator('[data-act=x-invite]').click();
  const invitesBefore = await page.evaluate(async () => (await window.FC.util.api('GET', '/api/invites?athleteId=' + window.FC.model.athlete().id)).invites.length);
  await page.locator('#modalBox [data-coaching=preview]').click();
  await page.locator('#modalBox').filter({ hasText: 'Anteprima di sola lettura' }).waitFor();
  check((await page.locator('#modalBox').innerText()).includes('Benvenuto ' + stamp), 'Anteprima mostra il benvenuto salvato');
  check(await page.locator('#modalBox [data-act=x-invite-create]').count() === 0, 'Anteprima senza generazione inviti');
  check(invitesBefore === await page.evaluate(async () => (await window.FC.util.api('GET', '/api/invites?athleteId=' + window.FC.model.athlete().id)).invites.length), 'Anteprima non crea inviti');
  await page.locator('#modalBox [data-close]').click();
  await page.locator('#logoutBtn').click(); await page.locator('#loginUser:visible').waitFor();
  await login(credentials.athleteUser, credentials.athletePass);
  await page.locator('.athlete-nav').waitFor();
  check((await page.locator('.athlete-content').innerText()).includes('Benvenuto ' + stamp), 'Benvenuto nel primo pannello atleta');
  await tab('piano');
  check((await page.locator('.athlete-content').innerText()).includes('Adattamento ' + stamp) || await page.locator('details').filter({ hasText: 'Adattamento ' + stamp }).count() > 0, 'Atleta vede motivo e storico');
  check(await page.locator('details').filter({ hasText: 'Risposta ' + stamp }).count() > 0, 'Atleta vede la risposta del coach');
  check(await page.locator('[data-coaching=plan-new]').count() === 0, 'Atleta non può creare versioni');
  await page.reload(); await page.locator('.athlete-nav').waitFor();
  await tab('allenamenti');
  check(await page.locator('details').filter({ hasText: stamp }).count() > 0, 'Prova di tolleranza persiste dopo reload');
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Nessun overflow nei nuovi pannelli');
  return { passed: checks.length, checks };
};
