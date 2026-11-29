'use strict';
module.exports=async function staffFlow(page){
 if(!/^https?:\/\/(fuel-coach-qa\.test|localhost|127\.0\.0\.1)([:/]|$)/.test(page.url()))throw Error('Solo QA');
 const checks=[];await page.setViewportSize({width:1280,height:900});
 const id=await page.evaluate(()=>FC.getState().athletes[0].id);
 await page.locator('[data-nav="inbox"]:visible').first().click();await page.getByRole('heading',{name:'Chi richiede attenzione oggi',exact:true}).waitFor();checks.push('Priorità visibili e motivate');
 await page.locator('[data-product-open="'+id+'"]').first().click();await page.locator('[data-product="review"]').waitFor();
 await page.locator('[data-product="review"]').click();await page.locator('#reviewNote').fill('Dati incompleti: prova QA');await page.locator('#reviewDecision').fill('Concordare il piano');await page.locator('#reviewNext').fill('Registrare il pranzo');await page.locator('[data-product="review-save"]').click();await page.locator('#modal.on').waitFor({state:'hidden'});checks.push('Decisione settimanale salvata');
 const race=page.locator('#view-atleta details').filter({hasText:'Piano gara QA'}).last();await race.locator('summary').first().click();await race.locator('[data-product="race-approve"]').click();await page.waitForFunction(id=>FC.getState().athletes.find(a=>a.id===id).raceStrategies.some(r=>r.status==='approved'),id);checks.push('Coach approva gara');
 await page.evaluate(()=>{document.documentElement.style.zoom='2';});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2))throw Error('overflow zoom 200%');checks.push('Zoom 200% senza overflow');await page.evaluate(()=>{document.documentElement.style.zoom='';});
 await page.keyboard.press('Tab');if(!(await page.evaluate(()=>document.activeElement&&document.activeElement!==document.body)))throw Error('tastiera');checks.push('Controlli raggiungibili da tastiera');
 return {passed:checks.length,checks};
};
