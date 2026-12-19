'use strict';
const crypto=require('node:crypto'), P=require('../product'), D=require('../diary'), C=require('./coaching'), access=require('../access');
const list=v=>Array.isArray(v)?v:[];
function payload(a,today){return {athleteId:a.id,foodLog:list(a.foodLog),hydration:list(a.hydration),foodFavorites:list(a.foodFavorites),raceStrategies:list(a.raceStrategies),weeklyReviews:list(a.weeklyReviews),userFeedback:list(a.userFeedback),myDishes:list(a.myDishes),summary:P.summary(a,today)};}
async function run(ctx){
 if(!/^\/api\/product(?:\/|$)/.test(ctx.pathname))return false;
 const path=ctx.pathname,method=ctx.req.method;
 if(ctx.isStaff&&path==='/api/product/pilot'&&method==='GET')return ctx.json(ctx.res,200,P.pilot(ctx.state.athletes,ctx.today));
 if(ctx.isStaff&&path==='/api/product/attention'&&method==='GET')return ctx.json(ctx.res,200,{rows:P.attention(ctx.state.athletes,ctx.today)});
 const body=method==='GET'?{}:(await ctx.body(ctx.req))||{};
 const wanted=String(method==='GET'?ctx.params.get('athleteId')||'':body.athleteId||'');
 if(ctx.role==='atleta'&&wanted&&wanted!==ctx.selfId)return ctx.json(ctx.res,403,{error:'accesso riservato al proprio profilo'});
 const a=ctx.athlete(ctx.role==='atleta'?ctx.selfId:wanted);if(!a)return ctx.json(ctx.res,404,{error:'atleta non trovato'});
 if(path==='/api/product'&&method==='GET')return ctx.json(ctx.res,200,payload(a,ctx.today));
 if(!ctx.ready)return ctx.json(ctx.res,503,{error:'archivio non pronto'});
 let changes,action,auditMeta={};
 if(path==='/api/product/favorites'&&method==='POST'){
  if(ctx.role!=='atleta')return ctx.json(ctx.res,403,{error:'preferenze personali dell’atleta'});
  if(!ctx.state.foods.some(f=>f.id===body.foodId))return ctx.json(ctx.res,404,{error:'alimento non trovato'});
  let ids=list(a.foodFavorites).filter(id=>id!==body.foodId);if(body.favorite!==false)ids.push(body.foodId);
  changes={foodFavorites:ids.slice(-40)};action='product.favorite';
 }else if(path==='/api/product/diary'&&method==='POST'){
  if(ctx.role!=='atleta')return ctx.json(ctx.res,403,{error:'diario personale dell’atleta'});
  const key=String(body.clientId||'');if(!/^[a-zA-Z0-9_-]{12,80}$/.test(key))return ctx.json(ctx.res,400,{error:'identificativo operazione non valido'});
  if(list(a.diaryOps).some(r=>r.id===key))return ctx.json(ctx.res,200,{ok:true,duplicate:true,...payload(a,ctx.today)});
  if(!P.isDate(body.date)||body.date>P.days(ctx.today,1)||body.date<P.days(ctx.today,-30))return ctx.json(ctx.res,400,{error:'data non valida (ultimi 30 giorni)'});
  const retained=list(a.diaryOps).filter(r=>r.at>Date.now()-7*86400000);
  if(retained.length>=1000)return ctx.json(ctx.res,429,{error:'limite invii settimanale raggiunto: riprova più tardi'});
  changes={diaryOps:retained.concat({id:key,at:Date.now()})};
  if(body.kind==='water'){
   const amount=Number(body.amount);if(!Number.isFinite(amount)||amount<=0||amount>3000)return ctx.json(ctx.res,400,{error:'quantità acqua non valida'});
   changes.hydration=list(a.hydration).concat({id:'h_'+crypto.randomBytes(8).toString('hex'),date:body.date,amount,source:'app',loggedAt:Date.now()}).slice(-3000);
  }else{
   const meal=D.normalizeMeal(body.meal);if(!meal)return ctx.json(ctx.res,400,{error:'scegli il pasto'});
   let entries=[];
   if(body.repeatDate){
    entries=list(a.foodLog).filter(r=>r.date===body.repeatDate&&D.normalizeMeal(r.meal)===meal).map(r=>({...r,id:'fl_'+crypto.randomBytes(8).toString('hex'),date:body.date,at:Date.now()}));
    if(!entries.length||entries.length>30)return ctx.json(ctx.res,400,{error:'pasto precedente non disponibile'});
   }else{
    const f=ctx.state.foods.find(f=>f.id===body.foodId),grams=Number(body.grams);if(!f||!Number.isFinite(grams)||grams<=0||grams>3000)return ctx.json(ctx.res,400,{error:'alimento o porzione non validi'});
    if(P.quality(f).missing.length)return ctx.json(ctx.res,400,{error:'valori nutrizionali incompleti: chiedi al coach di verificare l’alimento'});
    const entry=D.recompute({foodId:f.id,foodName:f.name,meal,date:body.date,source:'libreria',grams:100},f,grams);entry.id='fl_'+crypto.randomBytes(8).toString('hex');entry.at=Date.now();entries=[entry];
   }
   if(list(a.foodLog).length+entries.length>10000)return ctx.json(ctx.res,409,{error:'limite diario raggiunto: contatta il coach'});
   changes.foodLog=list(a.foodLog).concat(entries);
  }action='product.diary';
 }else if(path==='/api/product/dish'&&method==='POST'){
  /* Un piatto del ristorante si salva una volta e si riusa: lo stesso nome
     aggiorna il piatto invece di duplicarlo. */
  if(ctx.role!=='atleta')return ctx.json(ctx.res,403,{error:'i piatti personali sono dell’atleta'});
  const cleaned=P.cleanDish(body);if(cleaned.error)return ctx.json(ctx.res,400,{error:cleaned.error});
  const dishes=list(a.myDishes),same=dishes.find(d=>String(d.name).toLowerCase()===cleaned.value.name.toLowerCase());
  if(!same&&dishes.length>=60)return ctx.json(ctx.res,409,{error:'limite di 60 piatti raggiunto: eliminane uno'});
  changes={myDishes:dishes.filter(d=>!(same&&d.id===same.id)).concat({...cleaned.value,id:same?same.id:'dish_'+crypto.randomBytes(8).toString('hex'),at:Date.now()})};action='product.dish';
 }else if(path==='/api/product/dish'&&method==='DELETE'){
  if(ctx.role!=='atleta')return ctx.json(ctx.res,403,{error:'i piatti personali sono dell’atleta'});
  const dishId=String(body.id||'');
  if(!list(a.myDishes).some(d=>d.id===dishId))return ctx.json(ctx.res,404,{error:'piatto non trovato'});
  changes={myDishes:list(a.myDishes).filter(d=>d.id!==dishId)};action='product.dish.delete';
 }else if(path==='/api/product/race'&&method==='POST'){
  /* La coda offline ritenta la stessa gara con lo stesso identificativo di
     operazione: la prima risposta resta quella valida e non nasce un doppione. */
  const clientId=String(body.clientId||'').trim();
  const opKey=/^[a-zA-Z0-9_-]{12,80}$/.test(clientId)?'race:'+clientId:'';
  if(opKey&&list(a.diaryOps).some(r=>r&&r.id===opKey))return ctx.json(ctx.res,200,{...payload(a,ctx.today),duplicate:true});
  const cleaned=P.cleanRace(body,ctx.today);if(cleaned.error)return ctx.json(ctx.res,400,cleaned);
  const previous=list(a.raceStrategies).find(r=>r.id===body.id);
  /* Una gara creata senza rete porta il proprio identificativo (collegato
     all'operazione): il server lo accetta solo con l'identificativo di
     operazione, così un id sconosciuto resta un 404. */
  const clientNew=!!opKey&&/^race_[a-zA-Z0-9_-]{12,80}$/.test(String(body.id||''));
  if(body.id&&!previous&&!clientNew)return ctx.json(ctx.res,404,{error:'piano non trovato'});
  if(previous&&Number(body.version)!==previous.version)return ctx.json(ctx.res,409,{error:'piano modificato: ricarica prima di salvare'});
  /* D-01 / SEC-06: approva solo il coach (nutricoach e amministratore
     coprono il ruolo). Il nutrizionista propone e commenta in bozza, con la
     nota nutrizionale; l'atleta prepara la propria bozza. */
  if(body.status==='approved'&&!access.canApproveRace(ctx.role))return ctx.json(ctx.res,403,{error:'l’approvazione del piano gara spetta al coach: il nutrizionista propone e commenta in bozza',code:'race-approval-coach-required'});
  if(!previous&&list(a.raceStrategies).length>=30)return ctx.json(ctx.res,409,{error:'limite piani gara raggiunto'});
  const row={...cleaned.value,id:previous?previous.id:(clientNew?String(body.id):'race_'+crypto.randomBytes(8).toString('hex')),version:previous?previous.version+1:1,status:body.status==='approved'?'approved':'draft',updatedAt:Date.now(),author:ctx.role,history:previous?list(previous.history).concat({...previous,history:undefined}).slice(-10):[]};
  if(row.status==='approved'){row.approvedBy=ctx.role;row.approvedAt=Date.now();}
  const retained=list(a.diaryOps).filter(r=>r&&r.at>Date.now()-7*86400000);
  changes={raceStrategies:list(a.raceStrategies).filter(r=>r.id!==row.id).concat(row),diaryOps:opKey?retained.concat({id:opKey,at:Date.now()}).slice(-1000):list(a.diaryOps)};action=row.status==='approved'?'product.race.approve':'product.race.draft';auditMeta={status:row.status,version:row.version};
 }else if(path==='/api/product/feedback'&&method==='POST'){
  if(ctx.role!=='atleta')return ctx.json(ctx.res,403,{error:'feedback personale dell’atleta'});
  const seconds=Number(body.seconds),rating=Number(body.rating);
  if(body.consent!==true||!['diary','plan','message','error'].includes(body.task)||!Number.isFinite(seconds)||seconds<1||seconds>3600||!Number.isInteger(rating)||rating<1||rating>5||typeof body.success!=='boolean')return ctx.json(ctx.res,400,{error:'completa prova, tempo, valutazione e consenso'});
  changes={userFeedback:list(a.userFeedback).concat({id:'ux_'+crypto.randomBytes(8).toString('hex'),consentVersion:'ux-1',task:body.task,seconds,rating,success:body.success,note:String(body.note||'').slice(0,1000),createdAt:Date.now()}).slice(-20)};action='product.feedback';
 }else if(path==='/api/product/review'&&method==='POST'){
  /* D-01 / SEC-06: la decisione settimanale è del coach, con la nota
     nutrizionale del nutrizionista accanto. Il nutrizionista scrive solo
     quella nota (proposta/commento): decisione, osservazioni e prossima
     azione non sono sue. */
  const week=P.week(ctx.today),note=String(body.note||'').trim(),decision=String(body.decision||'').trim(),next=String(body.next||'').trim(),nutritionNote=String(body.nutritionNote||'').trim();
  const current=list(a.weeklyReviews).find(r=>r.week===week)||{};
  if(!access.canWeeklyDecision(ctx.role)){
   if(ctx.role!=='nutrizionista')return ctx.json(ctx.res,403,{error:'la decisione settimanale spetta al coach',code:'weekly-decision-coach-required'});
   if(note||decision||next)return ctx.json(ctx.res,403,{error:'la decisione settimanale spetta al coach: il nutrizionista scrive la nota nutrizionale',code:'weekly-decision-coach-required'});
   if(!nutritionNote||nutritionNote.length>1500)return ctx.json(ctx.res,400,{error:'scrivi la nota nutrizionale (massimo 1500 caratteri)'});
   changes={weeklyReviews:list(a.weeklyReviews).filter(r=>r.week!==week).concat({...current,week,note:current.note||'',decision:current.decision||'',next:current.next||'',nutritionNote,nutritionBy:ctx.role,nutritionAt:Date.now(),updatedAt:Date.now()}).slice(-52)};action='product.review.nutrition-note';auditMeta={week};
  }else{
   if(!note||!decision||!next||[note,decision,next,nutritionNote].some(s=>s.length>1500))return ctx.json(ctx.res,400,{error:'completa osservazioni, decisione e prossima azione (massimo 1500 caratteri)'});
   changes={weeklyReviews:list(a.weeklyReviews).filter(r=>r.week!==week).concat({...current,week,note,decision,next,nutritionNote:nutritionNote||current.nutritionNote||'',decidedBy:ctx.role,updatedAt:Date.now()}).slice(-52)};action='product.review.decision';auditMeta={week};
  }
 }else return ctx.json(ctx.res,405,{error:'operazione non consentita'});
 if(!(await C.commit(ctx,a,changes)))return ctx.json(ctx.res,503,{error:'salvataggio non riuscito: riprova'});
 ctx.audit(action,a.id,auditMeta);return ctx.json(ctx.res,200,{ok:true,...payload(a,ctx.today)});
}
let queue=Promise.resolve(),pending=0;
async function handle(ctx){
 if(!/^\/api\/product(?:\/|$)/.test(ctx.pathname))return false;
 if(ctx.req.method==='GET')return run(ctx);
 if(pending>=100)return ctx.json(ctx.res,429,{error:'troppe operazioni in attesa: riprova'});
 pending++;
 const result=queue.then(()=>run(ctx));
 queue=result.catch(()=>{}).finally(()=>{pending--;});
 return result;
}
module.exports={handle};
