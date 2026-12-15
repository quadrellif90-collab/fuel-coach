'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process'), { once } = require('node:events');
const S = require('../security');
test('HTTP sicurezza: MFA, reset, revoca, riavvio, backup tecnico e sonde', {timeout:60000}, async t => {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fc-security-'));
 const pass=crypto.randomBytes(18).toString('hex'), fresh=crypto.randomBytes(18).toString('hex'), token=crypto.randomBytes(20).toString('hex');
 const env={PATH:process.env.PATH,NODE_ENV:'test',FC_DISABLE_JOBS:'1',PORT:'0',DATA_DIR:dir,COACH_PASSWORD:pass,ADMIN_PASSWORD:pass,FC_SECRET_KEY:crypto.randomBytes(32).toString('hex'),BACKUP_TOKEN:token,CRON_SECRET:token,FC_AI_ALLOWED_HOSTS:'api.example.com'};
 let child,base;
 async function stop(){if(child?.exitCode===null){child.kill();await once(child,'exit');}}
 async function start(){let output='',errors='';child=spawn(process.execPath,['server.js'],{env,stdio:['ignore','pipe','pipe']});child.stdout.on('data',b=>output+=b);child.stderr.on('data',b=>errors+=b);
 /* Se il processo muore lo si dice subito, con quello che ha scritto: aspettare
    trenta secondi per «server non pronto» nasconde la causa vera. */
 for(let i=0;i<300;i++){const m=output.match(/RESTORE_PORT=(\d+)/);if(m){base='http://127.0.0.1:'+m[1];if((await fetch(base+'/readyz')).ok)return;}if(child.exitCode!==null)throw Error('server terminato durante l’avvio: '+(errors.trim()||output.trim()||'nessun messaggio'));await new Promise(r=>setTimeout(r,100));}throw Error('server non pronto: '+(errors.trim()||'nessun messaggio'));}
 t.after(async()=>{await stop();fs.rmSync(dir,{recursive:true,force:true});});
 async function req(method,url,bearer,body,headers={}){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Requested-With':'fuel-coach',...(bearer?{Authorization:'Bearer '+bearer}:{}),...headers},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.json()};}
 async function login(user,password,otp){return req('POST','/api/login','',{user,pass:password,otp});}
 await start();assert.equal((await req('POST','/api/coach-password','',{oldPass:pass,newPass:pass})).status,401);const coach=(await login('coach',pass)).body.token;const other=(await login('coach',pass)).body.token;
 const state=(await req('GET','/api/state',coach)).body;const id=state.athletes[0].id;
 assert.ok(!JSON.stringify(state.auth).includes('hash'));assert.ok(!state.mfa);
 assert.equal((await req('POST','/api/code',coach,{id,code:fresh})).status,200);
 const athlete=(await login(state.auth[id].user,fresh)).body.token;
 /* Le condizioni d'uso si accettano al primo accesso, con un consenso esplicito:
    senza sessione non si accetta, un consenso che non è `true` è 400, e dopo
    l'accettazione la sessione lo dice. */
 assert.equal((await req('GET','/api/session',athlete)).body.termsAccepted,false,'al primo accesso le condizioni non sono accettate');
 assert.equal((await req('POST','/api/terms/accept','',{accept:true})).status,401,'senza sessione non si accetta');
 assert.equal((await req('POST','/api/terms/accept',athlete,{accept:'sì'})).status,400,'serve un consenso esplicito');
 assert.equal((await req('POST','/api/terms/accept',athlete,{accept:true})).status,200,'con il consenso si accetta');
 assert.equal((await req('GET','/api/session',athlete)).body.termsAccepted,true,'l’accettazione si legge dalla sessione');
 assert.equal((await req('POST','/api/coach-password',athlete,{oldPass:pass,newPass:pass})).status,403);
 fs.mkdirSync(path.join(dir,'state.json.tmp'));
 const denied=await req('POST','/api/code',coach,{id,regenerate:true});assert.equal(denied.status,503);
 assert.equal((await req('GET','/api/state',athlete)).status,200,'reset non salvato conserva sessione');
 fs.rmdirSync(path.join(dir,'state.json.tmp'));
 assert.equal((await login(state.auth[id].user,fresh)).status,200,'reset non salvato conserva password');

 assert.equal((await req('POST','/api/code',coach,{id,regenerate:true})).status,200);
 assert.equal((await req('GET','/api/state',athlete)).status,401);
 /* Con la separazione dei compiti accesa (default dal 4.44.34) i dati di salute
    li scrive il nutrizionista o l'amministratore, non il coach. */
 const admin=(await login('admin',pass)).body.token;
 assert.equal((await req('POST','/api/health/visits',coach,{athleteId:id,date:'2026-11-29',type:'QA'})).status,403,'il coach non scrive i dati di salute');
 const visit=await req('POST','/api/health/visits',admin,{athleteId:id,date:'2026-11-29',type:'QA'});assert.equal(visit.status,200);
 const file=await req('POST','/api/health/attachment',admin,{athleteId:id,visitId:visit.body.visit.id,name:'qa.pdf',mime:'application/pdf',data:Buffer.from('%PDF-1.4 QA').toString('base64')});assert.equal(file.status,200);
 const disk=JSON.parse(fs.readFileSync(path.join(dir,'state.json')));const meta=disk.athletes.find(a=>a.id===id).attachments.find(a=>a.id===file.body.attachment.id);
 assert.ok(fs.existsSync(path.join(dir,'attachments',meta.ref)));
 assert.equal((await req('DELETE','/api/health/visits',admin,{athleteId:id,id:visit.body.visit.id})).status,200);
 assert.equal(fs.existsSync(path.join(dir,'attachments',meta.ref)),false);
 assert.equal((await req('GET','/api/attachments/'+meta.id,coach)).status,404);
 const setup=await req('POST','/api/security/mfa/setup',coach,{password:pass});assert.equal(setup.status,200);
 const code=S.totp(setup.body.secret,Math.floor(Date.now()/30000));
 const enabled=await req('POST','/api/security/mfa/enable',coach,{code});assert.equal(enabled.status,200);assert.equal(enabled.body.recoveryCodes.length,8);
 assert.equal((await req('GET','/api/state',other)).status,401);
 assert.equal((await login('coach',pass)).status,401);assert.equal((await login('coach',pass,code)).status,401);
 const recovery=enabled.body.recoveryCodes[0];assert.equal((await login('coach',pass,recovery)).status,200);assert.equal((await login('coach',pass,recovery)).status,401);
 assert.equal((await req('GET','/api/ops/backup')).status,403);
 const backup=await req('GET','/api/ops/backup','',null,{'x-backup-token':token});assert.equal(backup.status,200);assert.equal(backup.body.sessions,undefined);assert.equal(backup.body.invites,undefined);assert.equal(backup.body.mfa,undefined);assert.equal(backup.body.passkeys,undefined);
 assert.equal((await req('GET','/opsz')).status,503);
 assert.equal((await req('POST','/api/cron/tick','',{}, {'x-cron-secret':token})).status,200);
 assert.equal((await req('POST','/api/ops/backup-receipt','',{}, {'x-backup-token':token})).status,200);
 assert.equal((await req('GET','/opsz')).status,200);
 assert.equal((await req('POST','/api/security/mfa/disable',coach,{password:pass,code:enabled.body.recoveryCodes[1]})).status,200);
 assert.equal((await req('POST','/api/coach-password',coach,{oldPass:pass,newPass:fresh})).status,200,'il coach cambia la propria password conoscendo quella attuale');
 assert.equal((await req('GET','/api/state',coach)).status,401,'il cambio chiude la sessione del coach');
 await stop();await start();assert.equal((await login('coach',fresh)).status,200);assert.equal((await login('coach',pass)).status,401);
 /* Ogni persona dello staff cambia la propria password conoscendo quella
    attuale; l'amministratore la assegna senza conoscerla. */
 const adminTok=(await login('admin',pass)).body.token;
 const made=await req('POST','/api/admin/staff',adminTok,{name:'QA Staff',user:'qa.staff.'+String(Date.now()).slice(-6),role:'nutrizionista'});
 assert.equal(made.status,200,'l’amministratore crea l’account dello staff');
 const staffUser=made.body.staff.user, staffPass=made.body.password;
 const staffTok=(await login(staffUser,staffPass)).body.token;
 assert.equal((await req('POST','/api/me/password',staffTok,{oldPass:'sbagliata',newPass:'nuova-password-lunga'})).status,403,'senza la password attuale non si cambia');
 assert.equal((await req('POST','/api/me/password',staffTok,{oldPass:staffPass,newPass:'corta'})).status,400,'la nuova password ha un minimo');
 assert.equal((await req('POST','/api/me/password',staffTok,{oldPass:staffPass,newPass:'nuova-password-lunga'})).status,200,'con la password attuale si cambia');
 assert.equal((await req('GET','/api/state',staffTok)).status,401,'il cambio chiude le sessioni di quella persona');
 assert.equal((await login(staffUser,'nuova-password-lunga')).status,200,'si rientra con la password nuova');
 /* La chiave AI è della persona, non del servizio: ognuno mette la propria,
    sigillata sul proprio account, la vede mascherata e nessuno usa quella di un
    altro. L'atleta non ne ha una. */
 const coach2=(await login('coach',fresh)).body.token;
 const before=await req('GET','/api/ai/status',coach2);
 assert.equal(before.status,200);assert.equal(before.body.configured,false,'senza chiave l’assistente è spento per quella persona');
 assert.equal((await req('POST','/api/ai/key',coach2,{apiKey:'corta'})).status,400,'una chiave troppo corta si rifiuta');
 assert.equal((await req('POST','/api/ai/key',coach2,{apiKey:'sk-qa-'+crypto.randomBytes(8).toString('hex'),baseUrl:'ftp://no.example'})).status,400,'l’indirizzo del fornitore deve essere HTTPS');
 assert.equal((await req('POST','/api/ai/key',coach2,{apiKey:'sk-qa-'+crypto.randomBytes(8).toString('hex'),baseUrl:'https://api.example.com.evil.test/v1'})).status,400,'il nome host deve corrispondere esattamente');
  assert.equal((await req('POST','/api/ai/key',coach2,{apiKey:'sk-qa-'+crypto.randomBytes(8).toString('hex'),baseUrl:'https://127.0.0.1/v1'})).status,400,'un indirizzo IP interno non è ammesso');
  const newKey='sk-qa-'+crypto.randomBytes(8).toString('hex');
 const saved=await req('POST','/api/ai/key',coach2,{apiKey:newKey,model:'qa-model',baseUrl:'https://api.example.com/v1'});
 assert.equal(saved.status,200,'il coach salva la propria chiave');assert.equal(saved.body.status.configured,true);assert.ok(saved.body.status.masked,'la maschera c’è');
 const after=await req('GET','/api/ai/status',coach2);
 assert.equal(after.body.configured,true);assert.equal(after.body.model,'qa-model');assert.equal(after.body.host,'api.example.com');assert.equal(after.body.endpointAllowed,true);
 assert.ok(!JSON.stringify(after.body).includes(newKey),'la chiave non torna mai in chiaro');
 const onDisk=fs.readFileSync(path.join(dir,'state.json'),'utf8');
 assert.ok(!onDisk.includes(newKey),'la chiave non è scritta in chiaro nell’archivio');
 assert.ok(!('aiProfiles' in (await req('GET','/api/state',coach2)).body),'le chiavi sigillate non arrivano al browser');
 const qaStatus=await req('GET','/api/ai/status',(await login(staffUser,'nuova-password-lunga')).body.token);
 assert.equal(qaStatus.status,200);assert.equal(qaStatus.body.configured,false,'la chiave del coach non vale per un’altra persona');assert.equal(qaStatus.body.masked,'');
 assert.equal((await req('POST','/api/code',coach2,{id,code:fresh})).status,200,'al nuovo codice l’atleta rientra');
 const athleteTok=(await login(state.auth[id].user,fresh)).body.token;
 /* L'atleta ha il **proprio** assistente: la chiave è sua, sigillata sul suo
    account, e non vede quella di nessun altro. */
 const athleteKey='sk-qa-atleta-'+crypto.randomBytes(8).toString('hex');
 assert.equal((await req('POST','/api/ai/key',athleteTok,{apiKey:athleteKey})).status,200,'l’atleta ha il proprio assistente');
 const athleteStatus=await req('GET','/api/ai/status',athleteTok);
 assert.equal(athleteStatus.body.configured,true);assert.ok(athleteStatus.body.masked,'la maschera c’è');
 assert.ok(!JSON.stringify(athleteStatus.body).includes(athleteKey),'la chiave dell’atleta non torna in chiaro');
 assert.equal((await req('POST','/api/ai/key',athleteTok,{clear:true})).status,200,'l’atleta toglie la propria');
 assert.equal((await req('POST','/api/connections/authorize',athleteTok,{provider:'slack',athleteId:id,consent:true,webhookUrl:'https://hooks.slack.com.evil.test/services/T/B/X'})).status,400,'il webhook non può usare un host simile a Slack');
  assert.equal((await req('POST','/api/connections/authorize',athleteTok,{provider:'slack',athleteId:id,consent:true,webhookUrl:'http://hooks.slack.com/services/T/B/X'})).status,400,'il webhook Slack richiede HTTPS');
  assert.equal((await req('POST','/api/connections/authorize',athleteTok,{provider:'slack',athleteId:id,consent:true,webhookUrl:'https://hooks.slack.com/services/T/B/X'})).status,200,'il webhook Slack ufficiale resta collegabile');
  /* Il consenso si legge dall'atleta dentro, con la sua versione; senza un
     consenso esplicito non si collega; il collegamento si revoca e resta
     scollegato. */
  assert.equal((await req('GET','/api/connections/consent?provider=polar')).status,401,'senza sessione il consenso non si legge');
  const consent=await req('GET','/api/connections/consent?provider=polar',athleteTok);
  assert.equal(consent.status,200,'dall’atleta il consenso si legge');
  assert.ok(consent.body.text,'il consenso porta il testo');
  assert.ok(consent.body.version,'il consenso porta la versione');
  assert.equal((await req('GET','/api/connections/consent?provider=inventato',athleteTok)).status,404,'un servizio sconosciuto non ha un consenso');
  assert.equal((await req('POST','/api/connections/authorize',athleteTok,{provider:'polar',athleteId:id})).status,400,'senza un consenso esplicito non si collega');
  assert.equal((await req('POST','/api/connections/revoke','',{provider:'slack'})).status,401,'senza sessione non si revoca');
  assert.equal((await req('POST','/api/connections/revoke',athleteTok,{provider:'slack',athleteId:id})).status,200,'il collegamento si revoca');
  const afterRevoke=await req('GET','/api/connections',athleteTok);
  const slackSlot=(afterRevoke.body.providers||[]).find(function (row) { return row.key==='slack'; });
  assert.ok(slackSlot,'la risposta elenca il servizio');
  assert.equal(slackSlot.connected,false,'dopo la revoca il servizio è scollegato');
  /* La sincronizzazione: senza un servizio collegato non è un errore, è 200 con
     l'elenco vuoto; e il ritorno dal servizio è pubblico ma legato dallo state
     monouso: uno state che non esiste è 403. */
  const sync=await req('POST','/api/connections/sync',athleteTok,{});
  assert.equal(sync.status,200,'senza servizi collegati la sincronizzazione non fallisce');
  assert.deepEqual(sync.body.results,[],'non c’è niente da sincronizzare');
  assert.equal((await req('POST','/api/connections/sync','',{})).status,401,'senza sessione non si sincronizza');
  /* Il ritorno dal servizio è un rimando, non JSON: uno state che non esiste
     rimanda all'app dicendo che il collegamento è scaduto. */
  const callback=await fetch(base+'/api/connections/callback?provider=polar&state=inventato',{redirect:'manual'});
  assert.equal(callback.status,302,'il ritorno dal servizio è un rimando');
  assert.match(callback.headers.get('location')||'',/connessione=scaduta/,'uno state che non esiste dice che è scaduto');
  const cleared=await req('POST','/api/ai/key',coach2,{clear:true});
 assert.equal(cleared.status,200);assert.equal(cleared.body.status.configured,false,'tolta la chiave, l’assistente torna spento');
 assert.equal((await req('GET','/api/ai/status',coach2)).body.masked,'');
 assert.equal((await req('GET','/opsz')).status,200);
 /* La porta dell'accesso: con le credenziali giuste 200 (usato sopra), sbagliate
    401, e dopo troppi tentativi 429. Si prova per ultima: il blocco chiude
    l'accesso da quell'indirizzo per dieci minuti. */
 const wrong=await login('coach','password-sbagliata');
 assert.equal(wrong.status,401,'credenziali sbagliate: 401');
 let blocked=null;
 for(let i=0;i<12&&!blocked;i+=1){
   const answer=await login('coach','password-sbagliata-'+i);
   if(answer.status===429)blocked=answer;
   else assert.equal(answer.status,401,'ogni tentativo sbagliato risponde 401: '+JSON.stringify(answer.body));
 }
 assert.ok(blocked,'dopo troppi tentativi il server risponde 429');
 assert.match(blocked.body.error,/troppi tentativi/,'il 429 dice che si è tentato troppo');
});
