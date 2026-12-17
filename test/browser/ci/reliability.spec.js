const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pathToFileURL } = require('node:url');
const crypto = require('node:crypto');
const net = require('node:net');
const { base, port } = require('./port.js');
const root = path.resolve(__dirname, '../../..');
const directory = path.join(root, 'artifacts', 'browser-ci-' + process.pid);
const password = crypto.randomBytes(18).toString('hex');
const athletePassword = crypto.randomBytes(18).toString('hex');
let server;
function portFree(value){return new Promise(resolve=>{const probe=net.createServer();probe.once('error',()=>resolve(false));probe.listen(value,'127.0.0.1',()=>probe.close(()=>resolve(true)));});}
/* La suite condivide un solo server e l'indirizzo locale: il tetto delle API al
   minuto è per persona, e le prove lo esauriscono da sole (429 su login-info).
   Si alza come fa l'amministratore nelle Impostazioni, prima di cominciare. */
async function raiseApiLimit(){
 const headers={'Content-Type':'application/json','X-Requested-With':'fuel-coach'};
 const login=await fetch(base + '/api/login',{method:'POST',headers,body:JSON.stringify({user:'admin',pass:password})});
 const admin=(await login.json()).token;
 await fetch(base + '/api/admin/settings',{method:'POST',headers:{...headers,Authorization:'Bearer '+admin},body:JSON.stringify({rateLimitMax:2000})});
}
test.beforeAll(async () => {
 fs.mkdirSync(directory, { recursive: true });
 if(!(await portFree(port))) throw new Error('la porta '+port+' è occupata: ferma il servizio o lancia con FC_QA_PORT=<porta libera>');
 server = spawn(process.execPath, ['server.js'], { cwd: root, env: { PATH: process.env.PATH, DATA_DIR: directory, PORT: String(port), NODE_ENV: 'test', FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password, FC_SECRET_KEY: crypto.randomBytes(32).toString('hex') }, stdio: 'ignore' });
 for(let i=0;i<300;i++){if(server.exitCode!==null)throw new Error('Server QA terminato durante l’avvio');try{if((await fetch(base + '/readyz')).ok){await raiseApiLimit();return;}}catch(_){}await new Promise(r=>setTimeout(r,100));}
 throw new Error('Server QA non pronto');
});
test.afterAll(async () => { if(server && server.exitCode === null && server.signalCode === null){server.kill();await once(server,'exit');} fs.rmSync(directory,{recursive:true,force:true}); });
async function login(page,user,pass){
 const visti=[];
 const onErr=function(m){visti.push('console: '+String(m.text()).slice(0,110));};
 const onPg=function(e){visti.push('pageerror: '+String(e&&e.message||e).slice(0,140));};
 page.on('pageerror',onPg);page.on('console',onErr);
 try{
 await page.goto('/'); await page.locator('#loginUser').fill(user);await page.locator('#loginPass').fill(pass);
 await Promise.all([
  page.waitForNavigation({ waitUntil: 'networkidle' }).catch(async function (e) {
   /* La navigazione manca perché il POST /api/login è stato rifiutato o non
      è mai risposto. Il messaggio porta: l'errore in pagina (#loginErr), una
      sonda parallela a una rotta pubblica (se risponde, l'event loop del
      server è vivo ed è solo quella richiesta a restare sospesa; se non
      risponde, il server è bloccato) e gli errori JavaScript visti (F-062). */
   var why = '';
   try { why = (await page.locator('#loginErr').textContent()).trim(); } catch (_) {}
   var sonda = '';
   try {
    const t0=Date.now();
    const r = await Promise.race([
     page.request.get(base + '/api/login-info'),
     new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),8000))
    ]);
    sonda = 'sonda /api/login-info: HTTP ' + r.status() + ' in ' + (Date.now()-t0) + ' ms';
   } catch (_) { sonda = 'sonda /api/login-info: nessuna risposta (event loop bloccato?)'; }
   throw new Error('login di "' + user + '": nessuna navigazione dopo il POST /api/login — ' +
    (why || 'nessun messaggio di errore in pagina') + ' · ' + sonda +
    (visti.length ? ' · ' + visti.slice(0,4).join(' | ') : ''));
  }),
  page.locator('#loginPass').press('Enter')
 ]);
 }finally{page.off('pageerror',onPg);page.off('console',onErr);}
 await page.waitForFunction(()=>window.FC?.getRole());
 await page.locator('#termsOk:visible, .ath-card:visible, .athlete-nav:visible').first().waitFor();
 if(await page.locator('#termsOk').isVisible()){await page.locator('#termsOk').check();await Promise.all([page.waitForNavigation({waitUntil:'networkidle'}),page.locator('#termsGo').click()]);await page.waitForFunction(()=>window.FC?.getRole());}
}
test('navigazione atleta, temi, API503 e logout eliminano dati privati',async({page})=>{
 await login(page,'coach',password);
 const result=await page.evaluate(async pass=>{
 const state=await(await fetch('/api/state')).json();const athlete=state.athletes[0];
 const r=await fetch('/api/code',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fuel-coach'},body:JSON.stringify({id:athlete.id,code:pass})});
 if(!r.ok)throw Error('reset QA fallito');await fetch('/api/logout',{method:'POST',headers:{'X-Requested-With':'fuel-coach'}});
 return {user:state.auth[athlete.id].user};},athletePassword);
 await login(page,result.user,athletePassword);
 const smoke=require('../athlete-smoke');await smoke(page);
 await page.evaluate(()=>{localStorage.setItem('fuelcoach.cache.v1','private');localStorage.setItem('fuelcoach.token','private');});
 await page.reload();expect(await page.evaluate(()=>localStorage.getItem('fuelcoach.cache.v1'))).toBeNull();
 await page.evaluate(async()=>{const c=await caches.open('fuel-coach-state-legacy');await c.put('/api/state',new Response('private'));await window.FCDevice.logout();});
 expect(await page.evaluate(()=>sessionStorage.getItem('fuelcoach.token'))).toBeNull();
 expect(await page.evaluate(async()=>(await caches.keys()).some(k=>k.startsWith('fuel-coach-state-')))).toBe(false);
});
test('comunicazioni 503: una richiesta, poi retry esplicito riuscito',async({page})=>{
 await login(page,'coach',password);let calls=0;let fail=true;
 await page.route('**/api/comms',async route=>{calls++;if(fail)await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Prova indisponibilità'})});else await route.continue();});
 await page.locator('[data-nav="comunicazioni"]:visible').first().click();
 await expect(page.locator('[data-cm-retry]')).toBeVisible();await page.waitForTimeout(800);expect(calls).toBe(1);
 fail=false;await page.locator('[data-cm-retry]').click();await expect(page.locator('#cmText')).toBeVisible();expect(calls).toBe(2);
});
test('autenticatore: setup, conferma e recupero dalla UI',async({page})=>{
 await login(page,'coach',password);
 await page.setViewportSize({width:390,height:844});
 await page.locator('#bottomnav [data-act="moreMenu"]').click();await page.locator('[data-mfa="open"]').click();
 await page.locator('#mfaPassword').fill(password);await page.locator('[data-mfa="setup"]').click();
 const secret=await page.locator('#modal code').innerText();const S=require('../../../security');
 await page.locator('#mfaCode').fill(S.totp(secret,Math.floor(Date.now()/30000)));await page.locator('[data-mfa="enable"]').click();
 await expect(page.locator('#modal')).toContainText('Verifica attiva.');const recovery=(await page.locator('#modal pre').innerText()).split('\n');expect(recovery.length).toBe(8);
 await page.locator('#modal [data-close]').click();await page.locator('#bottomnav [data-act="moreMenu"]').click();await page.locator('[data-mfa="open"]').click();
 await page.locator('#mfaPassword').fill(password);await page.locator('#mfaCode').fill(recovery[0]);await page.locator('[data-mfa="disable"]').click();await expect(page.locator('#modal')).toContainText('Verifica disattivata.');
});

test('F-049: Altro ha un nome e il dialogo successivo restituisce il fuoco', async ({page}) => {
 await login(page,'coach',password);
 await page.setViewportSize({width:390,height:844});
 const more=page.locator('#bottomnav [data-act="moreMenu"]');
 await more.focus();
 await page.keyboard.press('Enter');
 const menu=page.getByRole('dialog',{name:'Altro',exact:true});
 await expect(menu).toBeVisible();
 await expect(menu.locator('.staff-menu-grid').first()).toHaveCSS('gap','8px');
 const security=page.locator('#modal [data-mfa="open"]');
 await security.focus();
 await page.keyboard.press('Enter');
 await expect(page.locator('#mfaPassword')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('#modal')).toBeHidden();
 await expect(more).toBeFocused();
});

test('percorso prodotto: diario veloce, coda cifrata e piano gara',async({page})=>{
 await login(page,'coach',password);
 const response=await page.request.get('/api/state');const state=await response.json();const a=state.athletes[0];
 await page.request.post('/api/code',{headers:{'X-Requested-With':'fuel-coach'},data:{id:a.id,code:athletePassword}});
 await page.request.post('/api/logout',{headers:{'X-Requested-With':'fuel-coach'}});
 await login(page,state.auth[a.id].user,athletePassword);
 const flow=require('../product-flow');await flow(page);
});

test('barcode nel diario: fallback manuale, dati incompleti e registrazione', async ({page}) => {
 const headers = {'X-Requested-With':'fuel-coach'};
 await page.addInitScript(() => { window.BarcodeDetector = undefined; });
 await login(page, 'coach', password);
 const state = await (await page.request.get('/api/state')).json();
 const athlete = state.athletes[0];
 expect((await page.request.post('/api/code', {headers, data:{id:athlete.id, code:athletePassword}})).ok()).toBe(true);
 await page.request.post('/api/logout', {headers});
 await login(page, state.auth[athlete.id].user, athletePassword);
 const routePattern = '**/api/barcode?code=*';
 let status = 200;
 let incomplete = true;
 const product = {name:'Alimento barcode QA', kcal:230, p:12, c:25, fat:9, allergens:''};
 await page.route(routePattern, route => route.fulfill({
  status, json: status === 200 ? {product:{...product, p:incomplete ? null : product.p}} : {error:'Fonte QA'}
 }));
 const diary = page.locator('.athlete-nav [data-x-tab="diario"]');
 if (!await diary.isVisible()) await page.locator('[data-x-more]').click();
 await diary.click();
 const code = page.getByLabel('Codice a barre', {exact:true});
 for (const width of [320, 390, 1440]) {
  await page.setViewportSize({width, height:850});
  await expect(code).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 }
 await page.setViewportSize({width:390, height:850});
 await page.getByRole('button', {name:'Scansiona barcode'}).click();
 await expect(code).toBeFocused();
 await expect(page.locator('#xBarcodeStatus')).toContainText('Fotocamera non disponibile');
 await code.fill('8012345678912');
 await code.press('Enter');
 await expect(page.locator('#xBarcodeResult')).toContainText('Valori nutrizionali incompleti');
 await expect(page.locator('[data-barcode-add]')).toHaveCount(0);
 status = 404;
 await code.press('Enter');
 await expect(page.locator('#xBarcodeStatus')).toContainText('Codice non trovato');
 status = 502;
 await code.press('Enter');
 await expect(page.locator('#xBarcodeStatus')).toContainText('Ricerca del codice non disponibile');
 status = 200;
 incomplete = false;
 await code.press('Enter');
 await expect(page.locator('#xBarcodeResult')).toContainText('Non verificato');
 await expect(page.locator('#xBarcodeResult')).toContainText('Controlla l’etichetta');
 await page.getByLabel('Tipo pasto', {exact:true}).selectOption('Pranzo');
 await page.locator('#xFoodGrams').fill('75');
 await page.locator('[data-barcode-add]').click();
 await expect(page.getByText('Alimento barcode QA', {exact:true})).toBeVisible();
 const diaryState = await (await page.request.get('/api/food-log')).json();
 expect(JSON.stringify(diaryState)).toContain('Alimento barcode QA');
});

test('F-058: un aggiornamento in secondo piano durante la pressione non perde il dialogo', async ({page})=>{
 await login(page,'coach',password);
 const state=await(await page.request.get('/api/state')).json(),a=state.athletes[0];
 const headers={'X-Requested-With':'fuel-coach'};
 await page.locator('[data-nav="inbox"]:visible').first().click();
 await page.getByRole('heading',{name:'Chi richiede attenzione oggi',exact:true}).waitFor();
 await page.locator('[data-product-open="'+a.id+'"]').first().click();
 const panel=page.locator('#view-atleta');
 await panel.waitFor({state:'visible',timeout:20000});
 await panel.locator('.tabs button').first().waitFor({state:'visible',timeout:20000});
 const review=panel.locator('[data-product="review"]');
 await review.waitFor({state:'visible',timeout:20000});
 /* Il server cambia mentre il tasto è premuto: refresh() chiama render() e la
    vista verrebbe rifatta fra giù e su. Con la pressione in corso il disegno
    aspetta, il nodo premuto resta quello e il clic arriva ancora a lui (F-058). */
 await review.hover();
 await page.evaluate(()=>{window.__pressedReview=document.querySelector('#view-atleta [data-product="review"]');});
 await page.mouse.down();
 /* Scrittura leggera per il cambio di stato: i preferiti, non un piano gara
    (F-062: la prova precedente lasciava una gara sul server e il test
    successivo restava sospeso sul login dell'atleta). */
 await page.request.post('/api/product/favorites',{headers,data:{foodId:state.foods[0].id}});
 await page.evaluate(()=>window.FC.render.refresh());
 expect(await page.evaluate(()=>document.querySelector('#view-atleta [data-product="review"]')===window.__pressedReview),'il pulsante premuto è stato sostituito durante la pressione').toBe(true);
 await page.mouse.up();
 await expect(page.locator('#reviewNote')).toBeVisible({timeout:20000});
 await page.locator('#modal [data-close]').click();
 await expect(page.locator('#modal')).toBeHidden();
});

test('coach e atleta: gara approvata, zoom e checklist nel file offline',async({page,browser})=>{
 await login(page,'coach',password);
 const state=await(await page.request.get('/api/state')).json(),a=state.athletes[0];
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date());
 const title='Piano gara QA staff';
 const headers={'X-Requested-With':'fuel-coach'};
 expect((await page.request.post('/api/product/race',{headers,data:{athleteId:a.id,title,date,start:'08:00',before:'Preparazione QA',recovery:'Recupero QA',rows:[{minute:20,product:'Gel QA',carbs:25,fluid:250},{minute:50,product:'Borraccia QA',carbs:5,fluid:300}]}})).ok()).toBe(true);
 const flow=require('../product-staff-flow');await flow(page,title);
 expect((await page.request.post('/api/code',{headers,data:{id:a.id,code:athletePassword}})).ok()).toBe(true);
 await page.request.post('/api/logout',{headers});
 /* L'atleta è un altro dispositivo: entra in un contesto browser a sé, non
    nella pagina del coach. F-062: con la pagina condivisa il POST /api/login
    dell'atleta restava sospeso (il server risponde, lo dice la sonda del
    preview: 401 in ~1,3 s per lo stesso account). */
 const aCtx=await browser.newContext();
 const aPage=await aCtx.newPage();
 await login(aPage,state.auth[a.id].user,athletePassword);
 await aPage.locator('.race-banner').click();
 const select=aPage.getByRole('combobox',{name:'Piano gara',exact:true});
 if(await select.isVisible()){
  const draft=select.locator('option').filter({hasNotText:title}).first();
  await select.selectOption(await draft.getAttribute('value'));
  await expect(aPage.getByText('Bozza: in attesa del coach',{exact:true})).toBeVisible();
  await select.selectOption(await select.locator('option').filter({hasText:title}).getAttribute('value'));
 }
 const checklist=aPage.getByRole('region',{name:'Sequenza in gara'});
 await expect(checklist.locator('[data-fuel-next]')).toHaveText('08:20 · Gel QA');
 const downloaded=aPage.waitForEvent('download');
 await aPage.getByRole('button',{name:'Scarica copia interattiva'}).click();
 const file=path.join(directory,'race-offline-test.html');
 await (await downloaded).saveAs(file);
 /* La chiusura del contesto va dopo il file offline e fuori da un finally:
    un errore di chiusura non deve mascherare quello della prova (F-062). */
 const offline=await browser.newContext({offline:true});
 try{
  const copy=await offline.newPage();
  if(browser.browserType().name()==='webkit'){
   // Il driver WebKit può rifiutare la navigazione file: in un contesto offline.
   await copy.setContent(fs.readFileSync(file,'utf8'));
  }else{
   await copy.goto(pathToFileURL(file).href);
  }
  await expect(copy.getByText('Preparazione QA')).toBeVisible();
  await expect(copy.getByText('Recupero QA')).toBeVisible();
  await copy.getByRole('checkbox',{name:'Gel QA',exact:true}).check();
  await expect(copy.locator('[data-fuel-next]')).toHaveText('08:20 · Gel QA');
  await copy.getByRole('button',{name:'Segna come fatto'}).click();
  await expect(copy.locator('[data-fuel-next]')).toHaveText('08:50 · Borraccia QA');
  await copy.getByRole('button',{name:'Segna come fatto'}).click();
  await expect(copy.locator('[data-fuel-next]')).toHaveText('Sequenza completata');
 }finally{await offline.close();}
 try{ await aCtx.close(); }catch(_){}
});

test('PWA: nuova attivazione rimuove cache private e offline rifiuta API', async ({ browser }) => {
 const ctx=await browser.newContext({serviceWorkers:'allow'});const p=await ctx.newPage();
 try {
  await p.goto(base + '/');
  await p.evaluate(async()=>{await navigator.serviceWorker.ready;const cache=await caches.open('fuel-coach-state-obsolete');await cache.put('/api/state',new Response('private'));await FCDevice.purge();});
  await p.reload();await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  // Spegne il solo server sintetico: anche il fetch del worker perde la rete.
  if(server.exitCode===null && server.signalCode===null){server.kill();await once(server,'exit');}
  const result=await p.evaluate(async()=>{const r=await fetch('/api/state');return {status:r.status,text:await r.text(),keys:await caches.keys()};});
  expect(result.status).toBe(503);expect(result.text).not.toContain('private');expect(result.keys.some(k=>k.startsWith('fuel-coach-state-'))).toBe(false);
 } finally {await ctx.close();}
});
