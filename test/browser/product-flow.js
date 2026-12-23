'use strict';
module.exports=async function productFlow(page){
 if(!/^https?:\/\/(fuel-coach-qa\.test|localhost|127\.0\.0\.1)([:/]|$)/.test(page.url()))throw Error('Solo archivio QA');
 const checks=[];function check(ok,name){if(!ok)throw Error(name);checks.push(name);}
 async function tab(id){const b=page.locator('.athlete-nav [data-x-tab="'+id+'"]');if(!await b.isVisible())await page.locator('[data-x-more]').click();await b.click();}
 await tab('diario');await page.locator('#quickFood').waitFor();const started=Date.now();
 await page.locator('#quickMeal').selectOption('Pranzo');await page.locator('[data-product="portion"][data-grams="50"]').click();check(await page.locator('#quickGrams').inputValue()==='50','Porzione rapida');
 const before=await page.evaluate(()=>FC.getState().athletes.find(function(a){return a.id===FC.getMe().athleteId;}).foodLog.length);
 await page.locator('[data-product="quick-add"]').click();await page.waitForFunction(n=>FC.getState().athletes.find(function(a){return a.id===FC.getMe().athleteId;}).foodLog.length===n+1,before);
 check(Date.now()-started<30000,'Registrazione QA sotto trenta secondi');
 const offlineToggle=page.locator('[data-product="offline"]');if(await offlineToggle.filter({hasText:/^Attiva offline$/}).count())await offlineToggle.click();await offlineToggle.filter({hasText:/^Disattiva offline$/}).waitFor();
 let offline=true;await page.route('**/api/product/diary',async route=>{if(offline)await route.fulfill({status:503,contentType:'application/json',body:'{"error":"rete di prova non disponibile"}'});else await route.fallback();});
 await page.locator('[data-product="water"]').click();await page.locator('[data-product="sync"]').filter({hasText:'1 in attesa'}).waitFor();
 const stored=await page.evaluate(async()=>{
  const rows=JSON.parse(localStorage.getItem('fuelcoach.pending.v1')),r=rows[0];
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const key=await crypto.subtle.importKey('raw',bytes(sessionStorage.getItem('fuelcoach.pending.key')),'AES-GCM',false,['decrypt']);
  const plain=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(r.iv),additionalData:new TextEncoder().encode(r.owner)},key,bytes(r.data))));
  return {count:FCOffline.count(),keys:Object.keys(r).sort().join(','),amount:plain.amount};
 });check(stored.count===1&&stored.keys==='at,data,iv,owner'&&stored.amount===250,'Coda AES-GCM verificata senza payload leggibile');
 offline=false;await page.locator('[data-product="sync"]').click();await page.locator('[data-product="sync"]').filter({hasText:'0 in attesa'}).waitFor();check(true,'Retry offline riuscito');
 await tab('allenamenti');await page.locator('[data-product="race-new"]').click();await page.locator('#raceTitle').fill('Piano gara QA '+Date.now());await page.locator('#raceRows').fill('20 | Gel provato | 25 | 250 | tasca\n50 | Borraccia | 30 | 500 | ristoro');await page.locator('[data-product="race-save"]').click();await page.locator('#modal.on').waitFor({state:'hidden'});check(await page.locator('.athlete-content').innerText().then(s=>s.includes('Bozza')),'Gara atleta resta bozza');
 await tab('ricette');check((await page.locator('.athlete-content').innerText()).includes('contaminazioni'),'Allergeni senza falsa garanzia');
 await page.evaluate(()=>FCDevice.logout());check(await page.evaluate(()=>localStorage.getItem('fuelcoach.pending.v1'))===null,'Logout rimuove coda cifrata');
 return {passed:checks.length,checks};
};
