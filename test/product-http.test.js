'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),{once}=require('node:events');
test('HTTP prodotto: idempotenza, isolamento, approvazione gara, decisione e riavvio', {timeout:60000},async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fc-product-')),pass=crypto.randomBytes(18).toString('hex');let child,base;
 async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){child.kill();await once(child,'exit');}}
 async function start(){let out='';child=spawn(process.execPath,['server.js'],{env:{PATH:process.env.PATH,PORT:'0',NODE_ENV:'test',FC_DISABLE_JOBS:'1',DATA_DIR:dir,COACH_PASSWORD:pass,ADMIN_PASSWORD:pass},stdio:['ignore','pipe','ignore']});child.stdout.on('data',b=>out+=b);/* La suite avvia più server insieme: con la macchina carica l'avvio può
   superare i cinque secondi. Trenta secondi non nascondono un guasto (il
   processo che muore lo si vede subito), evitano solo un rosso a caso. */for(let i=0;i<300;i++){const m=out.match(/RESTORE_PORT=(\d+)/);if(m){base='http://127.0.0.1:'+m[1];if((await fetch(base+'/readyz')).ok)return;}await new Promise(r=>setTimeout(r,100));}throw Error('avvio QA');}
 t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
 async function req(method,url,token,body){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Requested-With':'fuel-coach',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};}
 async function login(user){const r=await req('POST','/api/login','',{user,pass});assert.equal(r.status,200);return r.body.token;}
 await start();let coach=await login('coach');const state=(await req('GET','/api/state',coach)).body,a=state.athletes[0],b=state.athletes[1],food=state.foods[0];
 await req('POST','/api/code',coach,{id:a.id,code:pass});await req('POST','/api/code',coach,{id:b.id,code:pass});let athlete=await login(state.auth[a.id].user),second=await login(state.auth[b.id].user);
 assert.equal((await req('GET','/api/product?athleteId='+a.id,second)).status,403);assert.equal((await req('GET','/api/product/attention',coach)).status,200);
 assert.equal((await req('POST','/api/product/favorites',athlete,{foodId:food.id})).status,200);
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const entry={clientId:'qa_operation_00001',date:day,foodId:food.id,grams:100,meal:'Pranzo'};
 fs.mkdirSync(path.join(dir,'state.json.tmp'));assert.equal((await req('POST','/api/product/diary',athlete,entry)).status,503);fs.rmdirSync(path.join(dir,'state.json.tmp'));
 let r=await req('POST','/api/product/diary',athlete,entry);assert.equal(r.status,200);const count=r.body.foodLog.length;
 r=await req('POST','/api/product/diary',athlete,entry);assert.equal(r.body.duplicate,true);assert.equal(r.body.foodLog.length,count);
 const concurrent=await Promise.all([req('POST','/api/product/diary',athlete,{...entry,clientId:'qa_operation_parallel'}),req('POST','/api/product/diary',athlete,{...entry,clientId:'qa_operation_parallel'})]);
 assert.ok(concurrent.every(r=>r.status===200));assert.equal(concurrent[1].body.foodLog.length,count+1);
 const plan={title:'Gara QA',date:day,start:'08:00',rows:[{minute:20,product:'Gel provato',carbs:25,fluid:250}]};
 assert.equal((await req('POST','/api/product/race',athlete,{...plan,status:'approved'})).status,403);
 r=await req('POST','/api/product/race',athlete,plan);assert.equal(r.status,200);let race=r.body.raceStrategies[0];assert.equal(race.status,'draft');
 r=await req('POST','/api/product/race',coach,{...race,athleteId:a.id,status:'approved'});race=r.body.raceStrategies[0];assert.equal(race.status,'approved');assert.equal(race.version,2);
 assert.equal((await req('POST','/api/product/race',athlete,{...race,version:1})).status,409);
 /* D-01: un altro atleta non approva la gara di un altro (403 senza il codice
    dedicato: qui la guardia è quella di proprietà). */
 r=await req('POST','/api/product/race',second,{...race,athleteId:a.id,status:'approved'});
 assert.equal(r.status,403,'un altro atleta non approva');
 r=await req('POST','/api/product/race',athlete,{...race,status:'draft',note:'Modifica da verificare'});race=r.body.raceStrategies[0];assert.equal(race.status,'draft');assert.equal(race.history.length,2);
 assert.equal((await req('POST','/api/product/review',athlete,{note:'forged'})).status,403);
 r=await req('POST','/api/product/review',coach,{athleteId:a.id,note:'Dati limitati',decision:'Concordare il piano',next:'Registrare il pranzo'});assert.equal(r.status,200);
 assert.equal((await req('PUT','/api/state',coach,state)).status,200);r=await req('GET','/api/product',athlete);assert.equal(r.body.foodFavorites[0],food.id);assert.equal(r.body.raceStrategies[0].version,3);assert.equal(r.body.weeklyReviews.length,1);
 assert.equal((await req('POST','/api/product/feedback',athlete,{task:'diary',seconds:20,rating:4,success:true})).status,400);
 assert.equal((await req('POST','/api/product/feedback',athlete,{task:'diary',seconds:20,rating:4,success:true,consent:true})).status,200);
 assert.equal((await req('GET','/api/product/pilot',coach)).body.participants,1);
 await stop();await start();athlete=await login(state.auth[a.id].user);r=await req('POST','/api/product/diary',athlete,entry);assert.equal(r.body.duplicate,true);assert.equal(r.body.weeklyReviews[0].decision,'Concordare il piano');
 /* La coda offline ritenta check-in, diario esterno e gara con lo stesso
    identificativo: dopo il riavvio la voce resta una sola. */
 assert.equal((await req('POST','/api/me/health-consent',athlete,{accept:true})).status,200);
 const checkin={clientId:'qa_checkin_restart_01',weight:70,energy:4};
 r=await req('POST','/api/checkin',athlete,checkin);assert.equal(r.status,200);const checkinCount=r.body.log.length;
 r=await req('POST','/api/checkin',athlete,checkin);assert.equal(r.body.duplicate,true);assert.equal(r.body.log.length,checkinCount);
 const foodLog={clientId:'qa_foodlog_restart_01',date:day,foodId:food.id,grams:100,meal:'Pranzo'};
 r=await req('POST','/api/food-log',athlete,foodLog);assert.equal(r.status,200);const foodLogCount=r.body.foodLog.length;
 r=await req('POST','/api/food-log',athlete,foodLog);assert.equal(r.body.duplicate,true);assert.equal(r.body.foodLog.length,foodLogCount);
 const raceId='race_qa_race_offline_01';
 const offlineRace={clientId:'qa_race_offline_01',id:raceId,title:'Gara offline',date:day,start:'08:00',rows:[{minute:20,product:'Gel provato',carbs:25,fluid:250}]};
 r=await req('POST','/api/product/race',athlete,offlineRace);assert.equal(r.status,200);let offlinePlan=r.body.raceStrategies.find(x=>x.id===raceId);assert.ok(offlinePlan);assert.equal(offlinePlan.version,1);
 r=await req('POST','/api/product/race',athlete,offlineRace);assert.equal(r.body.duplicate,true);offlinePlan=r.body.raceStrategies.find(x=>x.id===raceId);assert.equal(offlinePlan.version,1);
});
