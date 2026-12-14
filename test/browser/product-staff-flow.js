'use strict';
/* Il percorso dello staff sul prodotto, riusato dagli scenari Playwright.

   La pagina si ridisegna interamente a ogni aggiornamento (`render()`), anche
   quando arriva da un controllo in secondo piano: fra il clic su «Apri scheda»
   e il disegno della scheda c'è un momento in cui i nodi vecchi sono staccati e
   quelli nuovi non sono ancora dipinti. Su Chromium il clic successivo cade
   quasi sempre dopo; su WebKit, più lento in questa macchina, è caduto dentro
   quel momento e il locator restava in attesa di un nodo mai dipinto. Qui si
   aspetta che la scheda sia davvero l'unica vista visibile prima di toccarla,
   invece di affidarsi alla velocità del motore. */
module.exports=async function staffFlow(page,raceTitle='Piano gara QA'){
 if(!/^https?:\/\/(fuel-coach-qa\.test|localhost|127\.0\.0\.1)([:/]|$)/.test(page.url()))throw Error('Solo QA');
 const checks=[];await page.setViewportSize({width:1280,height:900});
 const id=await page.evaluate(()=>FC.getState().athletes[0].id);
 await page.locator('[data-nav="inbox"]:visible').first().click();await page.getByRole('heading',{name:'Chi richiede attenzione oggi',exact:true}).waitFor();checks.push('Priorità visibili e motivate');
 await page.locator('[data-product-open="'+id+'"]').first().click();
 /* La scheda è pronta quando la vista atleta è visibile e le schede del piano
    ci sono: da lì i comandi del prodotto sono dipinti e stabili. */
 const panel=page.locator('#view-atleta');
 await panel.waitFor({state:'visible',timeout:20000});
 await panel.locator('.tabs button').first().waitFor({state:'visible',timeout:20000});
 const review=panel.locator('[data-product="review"]');
 await review.waitFor({state:'visible',timeout:20000});
 await review.click();
 await page.locator('#reviewNote').waitFor({state:'visible',timeout:20000});
 await page.locator('#reviewNote').fill('Dati incompleti: prova QA');await page.locator('#reviewDecision').fill('Concordare il piano');await page.locator('#reviewNext').fill('Registrare il pranzo');await page.locator('[data-product="review-save"]').click();await page.locator('#modal.on').waitFor({state:'hidden'});checks.push('Decisione settimanale salvata');
 const race=page.locator('#view-atleta details').filter({hasText:raceTitle}).first();
 await race.locator('summary').first().click();
 const approve=race.locator('[data-product="race-approve"]');
 const raceId=await approve.getAttribute('data-race');
 await approve.click();
 await page.waitForFunction(({id,raceId})=>FC.getState().athletes.find(a=>a.id===id).raceStrategies.some(r=>r.id===raceId&&r.status==='approved'),{id,raceId});
 checks.push('Coach approva gara');
 await page.evaluate(()=>{document.documentElement.style.zoom='2';});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2))throw Error('overflow zoom 200%');checks.push('Zoom 200% senza overflow');await page.evaluate(()=>{document.documentElement.style.zoom='';});
 await page.keyboard.press('Tab');if(!(await page.evaluate(()=>document.activeElement&&document.activeElement!==document.body)))throw Error('tastiera');checks.push('Controlli raggiungibili da tastiera');
 return {passed:checks.length,checks};
};
