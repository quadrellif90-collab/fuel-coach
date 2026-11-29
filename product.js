/* Logica condivisa per lavoro quotidiano: nessuna inferenza clinica. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.FCProductBook = factory(); })(typeof window !== 'undefined' ? window : this, function () {
 'use strict';
 var list = function (v) { return Array.isArray(v) ? v : []; };
 function days(date, n) { return new Date(Date.parse(date + 'T12:00:00Z') + n * 86400000).toISOString().slice(0,10); }
 function week(date) { var d=new Date(date+'T12:00:00Z');return days(date,-((d.getUTCDay()+6)%7)); }
 function summary(a,today) {
  var from=days(today,-6), valid=function(r){return r.date>=from&&r.date<=today;};
  var diary=list(a.foodLog).filter(valid), checkins=list(a.log).filter(valid), activity=list(a.activities).filter(function(r){return String(r.date||r.start_date||r.startDate||'').slice(0,10)>=from&&String(r.date||r.start_date||r.startDate||'').slice(0,10)<=today;});
  return {from:from,to:today,diaryDays:new Set(diary.map(function(r){return r.date;})).size,checkinDays:new Set(checkins.map(function(r){return r.date;})).size,activities:activity.length,openRequests:list(a.planRequests).filter(function(r){return r.status==='open';}).length,review:list(a.weeklyReviews).filter(function(r){return r.week===week(today);})[0]||null};
 }
 function attention(athletes,today) {
  var rows=[];list(athletes).forEach(function(a){var s=summary(a,today),reasons=[];
   if(s.openRequests)reasons.push({priority:1,label:s.openRequests+' richieste di adattamento aperte',tab:'percorso'});
   var unread=list(a.notes).filter(function(n){return n.author==='atleta'&&!n.readAt&&!n._deleted;}).length;
   if(unread)reasons.push({priority:1,label:unread+' messaggi da leggere',tab:'messaggi'});
   list(a.visits).forEach(function(v){if(v.nextDue&&v.nextDue<=days(today,30))reasons.push({priority:2,label:'Controllo medico: '+v.nextDue,tab:'salute'});});
   if(s.checkinDays===0)reasons.push({priority:3,label:'Nessun check-in negli ultimi sette giorni',tab:'checkin'});
   if(s.diaryDays<4)reasons.push({priority:4,label:'Diario: '+s.diaryDays+'/7 giorni, dati limitati',tab:'diario'});
   Object.keys(a.integrations||{}).forEach(function(k){var c=a.integrations[k]||{};if(c.lastError||c.error)reasons.push({priority:2,label:'Sincronizzazione '+k+' da verificare',tab:'allenamenti'});});
   reasons.forEach(function(r){rows.push({athleteId:a.id,name:a.name,priority:r.priority,label:r.label,tab:r.tab});});
  });return rows.sort(function(a,b){return a.priority-b.priority||String(a.name).localeCompare(String(b.name));});
 }
 function quality(food,restrictions) {
  var f=food||{},source=typeof f.source==='object'?(f.source.label||f.source.type||'Non indicata'):f.source||'Non indicata';
  var missing=['kcal','p','c','fat'].filter(function(k){return f[k]==null||!Number.isFinite(Number(f[k]));});
  var state=/crud[oaie]/i.test(f.name||'')?'crudo':/cott[oaie]/i.test(f.name||'')?'cotto':'crudo/cotto non specificato';
  var labels=String(f.allergens||'').toLowerCase(), notes=String(restrictions||'').toLowerCase();
  var risk=!!labels&&notes.split(/[ ,;\n]+/).some(function(word){return word.length>2&&labels.indexOf(word)>=0;});
  return {source:String(source),unit:'per 100 g',state:state,missing:missing,verified:!!(f.source&&f.source.verified),verifiedAt:f.source&&f.source.verifiedAt||null,allergens:labels||'Non dichiarati: controllare etichetta',restrictionMatch:risk};
 }
 function pilot(athletes,today){var feedback=[],active=0;list(athletes).forEach(function(a){var s=summary(a,today);if(s.diaryDays||s.checkinDays||s.activities)active++;list(a.userFeedback).forEach(function(f){feedback.push(Object.assign({athleteId:a.id},f));});});var tasks={};['diary','plan','message','error'].forEach(function(k){var rows=feedback.filter(function(f){return f.task===k;}),times=rows.map(function(f){return f.seconds;}).sort(function(a,b){return a-b;});tasks[k]={reports:rows.length,successful:rows.filter(function(f){return f.success;}).length,medianSeconds:times.length?(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2:null};});return {athletes:list(athletes).length,activeLast7Days:active,participants:new Set(feedback.map(function(f){return f.athleteId;})).size,tasks:tasks};}
 function isDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;var d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
 function cleanRace(body,today) {
  var rows=list(body.rows);if(!String(body.title||'').trim()||!isDate(body.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.start||''))return {error:'Indica titolo, data e ora di partenza validi'};
  if(!rows.length||rows.length>48)return {error:'Inserisci da 1 a 48 rifornimenti'};
  var last=-1,result=[];
  for(var r of rows){var minute=Number(r.minute),carbs=Number(r.carbs),fluid=Number(r.fluid);if(!Number.isFinite(minute)||minute<0||minute>2880||minute<last||!String(r.product||'').trim()||!Number.isFinite(carbs)||carbs<0||carbs>300||!Number.isFinite(fluid)||fluid<0||fluid>3000)return {error:'Rifornimenti non validi: ordina i minuti e verifica prodotto, carboidrati e liquidi'};last=minute;result.push({minute:minute,product:String(r.product).trim().slice(0,120),carbs:carbs,fluid:fluid,place:String(r.place||'').slice(0,120)});}
  return {value:{title:String(body.title).trim().slice(0,120),date:body.date,start:body.start,rows:result,note:String(body.note||'').slice(0,1000)}};
 }
 function raceText(plan) {var p=plan||{};return [p.title,p.date+' '+p.start+' · '+(p.status==='approved'?'Approvato dal coach':'Bozza da concordare'),...list(p.rows).map(function(r){return '+'+r.minute+' min · '+r.product+' · '+r.carbs+' g carboidrati · '+r.fluid+' ml · '+(r.place||'con sé');}),p.note||''].join('\n');}
 return {pilot:pilot,isDate:isDate,days:days,week:week,summary:summary,attention:attention,quality:quality,cleanRace:cleanRace,raceText:raceText};
});
