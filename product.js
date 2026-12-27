/* Logica condivisa per lavoro quotidiano: nessuna inferenza clinica. */
(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.FCProductBook = factory(); })(typeof window !== 'undefined' ? window : this, function () {
 'use strict';
 var list = function (v) { return Array.isArray(v) ? v : []; };
 function days(date, n) { return new Date(Date.parse(date + 'T12:00:00Z') + n * 86400000).toISOString().slice(0,10); }
 function week(date) { var d=new Date(date+'T12:00:00Z');return days(date,-((d.getUTCDay()+6)%7)); }
 /* La «settimana» è quella del calendario: da lunedì a domenica, come nel piano
    e nei pasti. Prima contava sette giorni a ritroso da oggi (26 nov → 2 dic): la
    stessa parola indicava due finestre diverse. */
 function summary(a,today) {
  var from=week(today), to=days(from,6), valid=function(r){return r.date>=from&&r.date<=to;};
  var diary=list(a.foodLog).filter(valid), checkins=list(a.log).filter(valid), activity=list(a.activities).filter(function(r){var d=String(r.date||r.start_date||r.startDate||'').slice(0,10);return d>=from&&d<=to;});
  return {from:from,to:to,diaryDays:new Set(diary.map(function(r){return r.date;})).size,checkinDays:new Set(checkins.map(function(r){return r.date;})).size,activities:activity.length,openRequests:list(a.planRequests).filter(function(r){return r.status==='open';}).length,review:list(a.weeklyReviews).filter(function(r){return r.week===week(today);})[0]||null};
 }
 /* Peso: variazione percentuale negli ultimi sette giorni. Un calo rapido
    merita una telefonata del coach, non un promemoria automatico. */
 function weightDrop7(a,today) {
  var from=days(today,-7), rows=list(a.log).filter(function(r){return Number(r.weight)>0&&r.date;}).map(function(r){return {date:String(r.date).slice(0,10),w:Number(r.weight)};}).sort(function(x,y){return x.date.localeCompare(y.date);});
  var recent=rows.filter(function(r){return r.date>=from&&r.date<=today;});
  if(!recent.length)return null;
  var before=rows.filter(function(r){return r.date<recent[0].date;}).slice(-1)[0]||recent[0];
  var last=recent[recent.length-1];
  if(!before||before===last||!before.w)return null;
  return {pct:Math.round((last.w-before.w)/before.w*1000)/10,from:before.date,to:last.date,kg:Math.round((last.w-before.w)*10)/10};
 }
 /* FC a riposo: media degli ultimi cinque check-in contro quella dei 30 giorni. */
 function restingHrJump(a,today) {
  var from30=days(today,-30), rows=list(a.log).filter(function(r){return Number(r.restingHr)>0&&String(r.date||'').slice(0,10)<=today&&String(r.date||'').slice(0,10)>=from30;});
  if(rows.length<8)return null;
  var recent=rows.slice(-5),base=rows.slice(0,-5);
  if(!base.length)return null;
  var mean=function(rs){return rs.reduce(function(s,r){return s+Number(r.restingHr);},0)/rs.length;};
  var now=mean(recent),before=mean(base);
  if(!before)return null;
  var pct=Math.round((now-before)/before*1000)/10;
  return {pct:pct,before:Math.round(before),now:Math.round(now)};
 }
 function checkinGap(a,today) {
  var dates=list(a.log).map(function(r){return String(r.date||'').slice(0,10);}).filter(function(d){return d&&d<=today;}).sort();
  var last=dates[dates.length-1];
  if(!last)return null;
  return Math.round((Date.parse(today+'T12:00:00Z')-Date.parse(last+'T12:00:00Z'))/86400000);
 }
 function attention(athletes,today) {
  var rows=[];list(athletes).forEach(function(a){var s=summary(a,today),reasons=[];
   if(s.openRequests)reasons.push({priority:1,label:s.openRequests+' richieste di adattamento aperte',tab:'percorso'});
   var sessionToday=list(a.sessionChanges).filter(function(r){return r&&r.date===today;}).slice(-1)[0];
   if(sessionToday)reasons.push({priority:2,label:'Seduta di oggi cambiata da '+sessionToday.from+' a '+sessionToday.to,tab:'piano'});
   var adjustmentToday=list(a.remainingAdjustments).filter(function(r){return r&&r.date===today;}).slice(-1)[0];
   if(adjustmentToday&&adjustmentToday.status==='confirmed')reasons.push({priority:3,label:'Pasti rimanenti adattati oggi ('+adjustmentToday.applied+' kcal)',tab:'piano'});
   if(adjustmentToday&&adjustmentToday.status==='rejected')reasons.push({priority:3,label:'Proposta pasti rimanenti rifiutata oggi (scarto '+adjustmentToday.deviation+' kcal)',tab:'piano'});
   var unread=list(a.notes).filter(function(n){return n.author==='atleta'&&!n.readAt&&!n._deleted;}).length;
   if(unread)reasons.push({priority:1,label:unread+' messaggi da leggere',tab:'messaggi'});
   list(a.visits).forEach(function(v){if(v.nextDue&&v.nextDue<=days(today,30))reasons.push({priority:2,label:'Controllo medico: '+v.nextDue,tab:'salute'});});
   var gap=checkinGap(a,today);
   if(gap==null)reasons.push({priority:2,label:'Nessun check-in registrato',tab:'checkin'});
   else if(gap>=3&&gap<7)reasons.push({priority:2,label:'Check-in fermo da '+gap+' giorni',tab:'checkin'});
   else if(gap>=7)reasons.push({priority:3,label:'Nessun check-in negli ultimi sette giorni',tab:'checkin'});
   var drop=weightDrop7(a,today);
   if(drop&&drop.pct<=-1.5)reasons.push({priority:2,label:'Peso in calo del '+Math.abs(drop.pct)+'% in una settimana ('+drop.kg+' kg)',tab:'checkin'});
   var hr=restingHrJump(a,today);
   if(hr&&hr.pct>=7)reasons.push({priority:2,label:'FC a riposo '+hr.now+' bpm contro '+hr.before+' ('+hr.pct+'%)',tab:'checkin'});
   if(s.diaryDays<4)reasons.push({priority:4,label:'Diario: '+s.diaryDays+'/7 giorni, dati limitati',tab:'diario'});
   Object.keys(a.integrations||{}).forEach(function(k){var c=a.integrations[k]||{};if(c.lastError||c.error)reasons.push({priority:2,label:'Sincronizzazione '+k+' da verificare',tab:'allenamenti'});});
   reasons.forEach(function(r){rows.push({athleteId:a.id,name:a.name,priority:r.priority,label:r.label,tab:r.tab});});
  });return rows.sort(function(a,b){return a.priority-b.priority||String(a.name).localeCompare(String(b.name));});
 }
 /* Coda unica del coach: una riga per atleta, il motivo più urgente davanti e
    l'elenco accanto. È l'ordine in cui si apre la giornata, non una pagella:
    i motivi sono gli stessi elenchi di `attention`, solo raggruppati. */
 function attentionQueue(athletes,today,options) {
   var opts=options||{},limit=Number(opts.limit)>0?Math.min(200,Number(opts.limit)):50,grouped={};
   attention(athletes,today).forEach(function(row){
     var key=String(row.athleteId||'');
     if(!key)return;
     if(!grouped[key])grouped[key]={athleteId:key,name:String(row.name||''),priority:row.priority,labels:[],tabs:[]};
     var item=grouped[key];
     if(row.priority<item.priority)item.priority=row.priority;
     if(item.labels.indexOf(row.label)<0)item.labels.push(row.label);
     if(item.tabs.indexOf(row.tab)<0)item.tabs.push(row.tab);
   });
   var rows=Object.keys(grouped).map(function(key){
     var item=grouped[key];
     return {athleteId:item.athleteId,name:item.name,priority:item.priority,reasons:item.labels.slice(0,6),tabs:item.tabs.slice(0,4),count:item.labels.length};
   }).sort(function(a,b){return a.priority-b.priority||String(a.name).localeCompare(String(b.name));});
   return {rows:rows.slice(0,limit),total:rows.length,athletes:list(athletes).length};
 }
 function quality(food,restrictions) {
  var f=food||{},source=typeof f.source==='object'?(f.source.label||f.source.type||'Non indicata'):f.source||'Non indicata';
  var missing=['kcal','p','c','fat'].filter(function(k){return f[k]==null||!Number.isFinite(Number(f[k]));});
  var state=/crud[oaie]/i.test(f.name||'')?'crudo':/cott[oaie]/i.test(f.name||'')?'cotto':'crudo/cotto non specificato';
  var labels=String(f.allergens||'').toLowerCase(), notes=String(restrictions||'').toLowerCase();
  var risk=!!labels&&notes.split(/[ ,;\n]+/).some(function(word){return word.length>2&&labels.indexOf(word)>=0;});
  return {source:String(source),unit:'per 100 g',state:state,missing:missing,verified:!!(f.source&&f.source.verified),verifiedAt:f.source&&f.source.verifiedAt||null,allergens:labels||'Non dichiarati: controllare etichetta',restrictionMatch:risk};
 }
 /* Un piatto del ristorante si salva **una volta** e si riusa: nome, porzione
    stimata a occhio e valori per 100 g. La dose successiva si sceglie con i
    grammi o con l'unità salvata, e il piatto entra nella ricerca dell'atleta
    senza toccare la libreria del coach. Niente valori inventati: le calorie
    incoerenti con i macro si ricalcolano 4/4/9, e senza calorie né macro il
    piatto non si salva. */
 function cleanDish(body) {
  var b = body && typeof body === 'object' ? body : {};
  var name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (name.length < 2) return { error: 'scrivi il nome del piatto (almeno due caratteri)' };
  var grams = Number(b.grams), kcal = Number(b.kcal);
  var p = Number(b.p || 0), c = Number(b.c || 0), fat = Number(b.fat || 0);
  if (!Number.isFinite(grams) || grams < 1 || grams > 3000) return { error: 'la porzione stimata va da 1 a 3000 g' };
  if (![kcal, p, c, fat].every(Number.isFinite)) return { error: 'i valori per 100 g devono essere numeri' };
  if (p < 0 || c < 0 || fat < 0 || p > 100 || c > 100 || fat > 100) return { error: 'i macro per 100 g vanno da 0 a 100' };
  var macro = p * 4 + c * 4 + fat * 9;
  var value = kcal > 0 ? kcal : macro;
  if (!(value > 0)) return { error: 'servono le calorie o i macro per 100 g del piatto' };
  /* Se le calorie dichiarate si scostano dei macro oltre un quarto, vincono i
     macro: un piatto con 90 g di grassi non può avere 200 kcal. */
  if (kcal > 0 && macro > 0 && Math.abs(kcal - macro) > Math.max(25, macro * 0.25)) value = macro;
  value = Math.min(900, Math.max(0, value));
  return { value: {
    name: name,
    cat: 'I miei piatti',
    unit: String(b.unit || '').slice(0, 20),
    grams: Math.round(grams),
    kcal: Math.round(value),
    p: Math.round(p * 10) / 10,
    c: Math.round(c * 10) / 10,
    fat: Math.round(fat * 10) / 10,
    source: 'atleta',
    verified: false
  } };
 }
 function pilot(athletes,today){var feedback=[],active=0;list(athletes).forEach(function(a){var s=summary(a,today);if(s.diaryDays||s.checkinDays||s.activities)active++;list(a.userFeedback).forEach(function(f){feedback.push(Object.assign({athleteId:a.id},f));});});var tasks={};['diary','plan','message','error'].forEach(function(k){var rows=feedback.filter(function(f){return f.task===k;}),times=rows.map(function(f){return f.seconds;}).sort(function(a,b){return a-b;});tasks[k]={reports:rows.length,successful:rows.filter(function(f){return f.success;}).length,medianSeconds:times.length?(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2:null};});var diaryMedian=null;var diaryCounts=list(athletes).map(function(a){return summary(a,today).diaryDays;}).sort(function(x,y){return x-y;});if(diaryCounts.length)diaryMedian=(diaryCounts[Math.floor((diaryCounts.length-1)/2)]+diaryCounts[Math.floor(diaryCounts.length/2)])/2;
 var adapted=list(athletes).reduce(function(s,a){return s+list(a.remainingAdjustments).filter(function(r){return r.status==='confirmed';}).length;},0);
 var focusChosen=list(athletes).filter(function(a){return a.weeklyFocus&&a.weeklyFocus.week===week(today);}).length;
 return {athletes:list(athletes).length,activeLast7Days:active,activeRate:list(athletes).length?Math.round(active/list(athletes).length*100):null,diaryDaysMedian:diaryMedian,adaptedDays:adapted,focusChosen:focusChosen,participants:new Set(feedback.map(function(f){return f.athleteId;})).size,tasks:tasks};}
 function isDate(s){if(!/^\d{4}-\d{2}-\d{2}$/.test(s||''))return false;var d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;}
 /* Priorità di una gara: A obiettivo, B allenamento, C partecipazione. Senza
    scelta vale B, come nel calendario. */
 var RACE_PRIORITY_LABELS={A:'Obiettivo',B:'Allenamento',C:'Partecipazione'};
 function racePriority(value){var key=String(value==null?'':value).trim().toUpperCase();return RACE_PRIORITY_LABELS[key]?key:'B';}
 function racePriorityText(value){var key=racePriority(value);return 'Priorità '+key+' · '+RACE_PRIORITY_LABELS[key].toLowerCase();}
 function cleanRace(body,today) {
  var rows=list(body.rows);if(!String(body.title||'').trim()||!isDate(body.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(body.start||''))return {error:'Indica titolo, data e ora di partenza validi'};
  if(!rows.length||rows.length>48)return {error:'Inserisci da 1 a 48 rifornimenti'};
  var last=-1,result=[];
  for(var r of rows){var minute=Number(r.minute),carbs=Number(r.carbs),fluid=Number(r.fluid);if(!Number.isFinite(minute)||minute<0||minute>2880||minute<last||!String(r.product||'').trim()||!Number.isFinite(carbs)||carbs<0||carbs>300||!Number.isFinite(fluid)||fluid<0||fluid>3000)return {error:'Rifornimenti non validi: ordina i minuti e verifica prodotto, carboidrati e liquidi'};last=minute;result.push({minute:minute,product:String(r.product).trim().slice(0,120),carbs:carbs,fluid:fluid,place:String(r.place||'').slice(0,120)});}
  var value={title:String(body.title).trim().slice(0,120),date:body.date,start:body.start,priority:racePriority(body.priority),rows:result,note:String(body.note||'').slice(0,1000)};
  /* D-01: la nota nutrizionale è del nutrizionista che propone/commenta;
     l'approvazione resta del coach e non la cancella. */
  var nutritionNote=String(body.nutritionNote||'').trim();
  if(nutritionNote)value.nutritionNote=nutritionNote.slice(0,1000);
  ['before','recovery'].forEach(function(phase){
   var note=String(body[phase]||'').trim();
   if(note)value[phase]=note.slice(0,1000);
  });
  return {value:value};
 }
 function raceText(plan) {
  var p=plan||{};
  var lines=[p.title,p.date+' '+p.start+' · '+(p.status==='approved'?'Approvato dal coach':'Bozza da concordare')+' · '+racePriorityText(p.priority)];
  if(p.before)lines.push('Prima della partenza',p.before);
  list(p.rows).forEach(function(r){lines.push('+'+r.minute+' min · '+r.product+' · '+r.carbs+' g carboidrati · '+r.fluid+' ml · '+(r.place||'con sé'));});
  if(p.recovery)lines.push('Recupero',p.recovery);
  if(p.nutritionNote)lines.push('Nota nutrizionale',p.nutritionNote);
  lines.push(p.note||'');
  return lines.join('\n');
 }
 /* Confronto delle versioni del piano gara: il piano in uso e le copie
    precedenti (`history`), dalla prima all'ultima. Non inventa quello che una
    copia vecchia non ha e non modifica niente. */
 var RACE_VERSION_LABELS={title:'Titolo',date:'Data',start:'Partenza',priority:'Priorità',before:'Prima della partenza',recovery:'Recupero',note:'Indicazioni',nutritionNote:'Nota nutrizionale'};
 function raceClip(value,max){var text=String(value==null?'':value);return text.length>max?text.slice(0,max)+'…':text;}
 function raceRow(row){var r=row&&typeof row==='object'?row:{};return {minute:Number(r.minute)||0,product:String(r.product||''),carbs:Number(r.carbs)||0,fluid:Number(r.fluid)||0,place:String(r.place||'')};}
 function raceRowText(row){var r=raceRow(row);return '+' + r.minute+' min · '+(r.product||'Rifornimento')+' · '+r.carbs+' g carboidrati · '+r.fluid+' ml · '+(r.place||'con sé');}
 function sameRaceRow(a,b){return a.minute===b.minute&&a.product===b.product&&a.carbs===b.carbs&&a.fluid===b.fluid&&a.place===b.place;}
 /* Un rifornimento si riconosce dal minuto: lo stesso minuto con valori
    diversi è cambiato, un minuto in più è aggiunto, uno in meno è tolto. Ognuno
    porta la versione in cui è entrato. */
 function supplyChanges(before,after,version){
  var groups=function(rows){var map={};list(rows).forEach(function(row){var r=raceRow(row);if(!map[r.minute])map[r.minute]=[];map[r.minute].push(r);});return map;};
  var oldRows=groups(before),newRows=groups(after),out=[];
  var minutes=Object.keys(oldRows).concat(Object.keys(newRows)).map(Number).filter(function(m,i,all){return all.indexOf(m)===i;}).sort(function(x,y){return x-y;});
  minutes.forEach(function(minute){
   var was=oldRows[minute]||[],now=newRows[minute]||[],usedNow=now.map(function(){return false;}),remainWas=[];
   was.forEach(function(row){
    var match=-1;now.forEach(function(other,i){if(match<0&&!usedNow[i]&&sameRaceRow(row,other))match=i;});
    if(match>=0){usedNow[match]=true;return;}
    remainWas.push(row);
   });
   var remainNow=now.filter(function(row,i){return !usedNow[i];});
   var pairs=Math.min(remainWas.length,remainNow.length);
   for(var k=0;k<pairs;k+=1)out.push({action:'changed',version:version,minute:minute,before:remainWas[k],after:remainNow[k]});
   for(k=pairs;k<remainWas.length;k+=1)out.push({action:'removed',version:version,minute:minute,before:remainWas[k],after:null});
   for(k=pairs;k<remainNow.length;k+=1)out.push({action:'added',version:version,minute:minute,before:null,after:remainNow[k]});
  });
  return out;
 }
 function raceVersions(plan){
  var p=plan&&typeof plan==='object'?plan:{},current=Number(p.version)||0;
  var rows=list(p.history).filter(function(v){var n=Number(v&&v.version)||0;return v&&typeof v==='object'&&n>0&&n!==current;});
  if(current>0)rows.push(p);
  return rows.sort(function(a,b){return Number(a.version)-Number(b.version);});
 }
 function raceVersionDiffs(plan){
  var versions=raceVersions(plan),out=[];
  for(var i=1;i<versions.length;i+=1){
   var before=versions[i-1],after=versions[i],version=Number(after.version)||0,changes=[];
   Object.keys(RACE_VERSION_LABELS).forEach(function(field){
    var from=String(before[field]==null?'':before[field]),to=String(after[field]==null?'':after[field]);
    /* Una versione vecchia senza priorità vale B, come oggi: niente falso cambio. */
    if(field==='priority'){from=racePriority(from);to=racePriority(to);}
    if(from===to)return;
    changes.push({field:field,label:RACE_VERSION_LABELS[field],from:raceClip(from,300)||'—',to:raceClip(to,300)||'—'});
   });
   var supplies=supplyChanges(before.rows,after.rows,version);
   out.push({version:version,previousVersion:Number(before.version)||0,changes:changes,supplies:supplies,same:!changes.length&&!supplies.length});
  }
  return out.reverse();
 }

 /* Registrazione lampo: un tocco per i cibi abituali. Le chip sono i
    preferiti e i recenti con l'ultima dose usata; il pasto si deduce
    dall'ora, così non serve sceglierlo. «Come ieri» ripete l'intero
    pasto di ieri allo stesso slot. */
 function mealForHour(hour){var h=Number(hour);if(h<10)return 'Colazione';if(h<12)return 'Spuntino mattina';if(h<15)return 'Pranzo';if(h<18)return 'Spuntino pomeriggio';if(h<22)return 'Cena';return 'Spuntino sera';}
 function quickChips(a,foods){
  var byId={};list(foods).forEach(function(f){byId[f.id]=f;});
  var lastByFood={};list(a.foodLog).slice().sort(function(x,y){return String(x.date||'').localeCompare(String(y.date||''));}).forEach(function(r){if(r&&r.foodId)lastByFood[r.foodId]=r;});
  var chips=[],seen={};
  function push(foodId,favorite){
   if(!foodId||seen[foodId]||!byId[foodId])return;seen[foodId]=true;
   var last=lastByFood[foodId];
   chips.push({foodId:foodId,name:byId[foodId].name,grams:last&&Number(last.grams)>0?Number(last.grams):100,favorite:!!favorite});
  }
  list(a.foodFavorites).forEach(function(id){push(id,true);});
  list(a.foodLog).slice().reverse().forEach(function(r){if(chips.length<8)push(r&&r.foodId,false);});
  return chips.slice(0,8);
 }
 function yesterdayMeal(a,today,meal){
  var y=days(today,-1);
  var rows=list(a.foodLog).filter(function(r){return r&&r.date===y&&String(r.meal||'')===meal;});
  return rows.length?{date:y,meal:meal,entries:rows.length,kcal:rows.reduce(function(s,r){return s+(Number(r.kcal)||0);},0)}:null;
 }

 /* Focus settimanale e medaglie: scelte dichiarate e progressi dai dati
    veri del diario, mai valori inventati. Le medaglie sono livelli
    bronzo/argento/oro su abitudini misurabili. */
 var FOCUS = [
  {key:'diario',label:'Diario completo',desc:'Registra i pasti ogni giorno della settimana',target:7,unit:'giorni'},
  {key:'proteine',label:'Proteine a target',desc:'Giorni con almeno 1,6 g/kg di proteine registrate',target:5,unit:'giorni'},
  {key:'idratazione',label:'Idratazione',desc:'Giorni con almeno 2 litri registrati',target:5,unit:'giorni'},
  {key:'checkin',label:'Check-in quotidiano',desc:'Check-in registrati nella settimana',target:7,unit:'giorni'}
 ];
 function focusProgress(a,today){
  var from=week(today),to=days(from,6);
  var inWeek=function(r){return r&&r.date>=from&&r.date<=to;};
  var diaryDays=new Set(list(a.foodLog).filter(inWeek).map(function(r){return r.date;}));
  var proteinByDay={};list(a.foodLog).filter(inWeek).forEach(function(r){proteinByDay[r.date]=(proteinByDay[r.date]||0)+(Number(r.p)||0);});
  var weight=Number(a.weight)||0;
  var proteinDays=weight>0?Object.keys(proteinByDay).filter(function(d){return proteinByDay[d]>=1.6*weight;}).length:null;
  var waterByDay={};list(a.hydration).filter(inWeek).forEach(function(r){waterByDay[r.date]=(waterByDay[r.date]||0)+(Number(r.amount)||0);});
  var waterDays=Object.keys(waterByDay).filter(function(d){return waterByDay[d]>=2000;}).length;
  var checkinDays=new Set(list(a.log).filter(function(r){return inWeek(r)&&r.author==='atleta';}).map(function(r){return r.date;}));
  var values={diario:diaryDays.size,proteine:proteinDays,idratazione:waterDays,checkin:checkinDays.size};
  var chosen=a.weeklyFocus&&a.weeklyFocus.week===from?a.weeklyFocus.key:null;
  return {week:from,chosen:chosen,options:FOCUS.map(function(f){
   var value=values[f.key];
   return {key:f.key,label:f.label,desc:f.desc,target:f.target,unit:f.unit,value:value,
    available:value!=null,done:value!=null&&value>=f.target,
    pct:value==null?null:Math.min(100,Math.round(value/f.target*100))};
  })};
 }
 function medals(a){
  var diaryDays=new Set(list(a.foodLog).map(function(r){return r.date;})).size;
  var meals=list(a.foodLog).length;
  var waterDays={};list(a.hydration).forEach(function(r){waterDays[r.date]=(waterDays[r.date]||0)+(Number(r.amount)||0);});
  var hydrated=Object.keys(waterDays).filter(function(d){return waterDays[d]>=2000;}).length;
  var checkins=list(a.log).filter(function(r){return r.author==='atleta';}).length;
  var adapted=list(a.remainingAdjustments).filter(function(r){return r.status==='confirmed';}).length;
  function tier(value,bronze,silver,gold){
   return value>=gold?'oro':value>=silver?'argento':value>=bronze?'bronzo':null;
  }
  return [
   {key:'diario',label:'Costanza diario',value:diaryDays,unit:'giorni',tier:tier(diaryDays,7,30,90),next:[7,30,90]},
   {key:'pasti',label:'Pasti registrati',value:meals,unit:'pasti',tier:tier(meals,50,250,1000),next:[50,250,1000]},
   {key:'idratazione',label:'Idratazione',value:hydrated,unit:'giorni',tier:tier(hydrated,7,30,90),next:[7,30,90]},
   {key:'checkin',label:'Check-in',value:checkins,unit:'check-in',tier:tier(checkins,7,30,100),next:[7,30,100]},
   {key:'adattamento',label:'Giorni adattati',value:adapted,unit:'giorni',tier:tier(adapted,1,10,30),next:[1,10,30]}
  ];
 }
 var FOOD_ALLERGENS=['glutine','lattosio','uova','pesce','crostacei','frutta a guscio','soia','sedano','senape','sesamo'];
 var FOOD_NUTRIENT_KEYS=['kcal','p','c','fat'];
 var ALLERGEN_ALIASES={
  'glutine':['glutine','gluten'],'lattosio':['lattosio','latte','milk','dairy'],'latte':['latte','lattosio','milk','dairy'],
  'uova':['uova','uovo','eggs','egg'],'pesce':['pesce','fish'],'crostacei':['crostacei','crustaceans'],
  'frutta a guscio':['frutta a guscio','frutta secca','nuts','arachidi','mandorle','nocciole'],
  'arachidi':['arachidi','peanuts','frutta a guscio'],'soia':['soia','soy','soybeans'],'sedano':['sedano','celery'],
  'senape':['senape','mustard'],'sesamo':['sesamo','sesame'],'molluschi':['molluschi','molluscs'],
  'solfiti':['solfiti','sulphites','sulfites'],'lupini':['lupini','lupin']
 };
 function foodSearchText(value){return String(value==null?'':value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ').trim();}
 function foodHasAllergen(food,allergen){
  var wanted=foodSearchText(allergen);if(!wanted||!food)return false;
  var hay=foodSearchText([food.allergens,food.traces].filter(Boolean).join(' '));if(!hay)return false;
  var aliases=ALLERGEN_ALIASES[wanted]||[wanted];
  return aliases.some(function(alias){var term=foodSearchText(alias);return term&&hay.indexOf(term)>=0;});
 }
 function foodBoundValue(value){if(value==null||value==='')return null;var number=Number(String(value).replace(',','.'));return Number.isFinite(number)?number:null;}
 /* Filtra i risultati della ricerca senza modificare alimenti né archivio:
    esclude gli allergeni/tracce scelti e applica i limiti per 100 g. Se un
    alimento non dichiara il valore su cui si filtra resta fuori. */
 function filterFoodResults(foods,filters){
  var opts=filters&&typeof filters==='object'?filters:{};
  var exclude=(Array.isArray(opts.exclude)?opts.exclude:[]).map(foodSearchText).filter(Boolean);
  var min=opts.min&&typeof opts.min==='object'?opts.min:{};
  var max=opts.max&&typeof opts.max==='object'?opts.max:{};
  var active=FOOD_NUTRIENT_KEYS.filter(function(key){return foodBoundValue(min[key])!=null||foodBoundValue(max[key])!=null;});
  return list(foods).filter(function(food){
   if(!food)return false;
   if(exclude.length&&exclude.some(function(term){return foodHasAllergen(food,term);}))return false;
   for(var i=0;i<active.length;i+=1){
    var key=active[i],low=foodBoundValue(min[key]),high=foodBoundValue(max[key]);
    var raw=food[key],value=raw==null||raw===''?null:Number(raw);
    if(value==null||!Number.isFinite(value))return false;
    if(low!=null&&value<low)return false;
    if(high!=null&&value>high)return false;
   }
   return true;
  });
 }
 function foodComparisonRows(foods){
  return list(foods).filter(Boolean).map(function(food){
   var source=typeof food.source==='object'&&food.source?String(food.source.label||food.source.type||''):String(food.source||'');
   function numeric(key){var raw=food[key];if(raw==null||raw==='')return null;var value=Number(raw);return Number.isFinite(value)?value:null;}
   return {name:String(food.name||'Alimento'),source:source,kcal:numeric('kcal'),p:numeric('p'),c:numeric('c'),fat:numeric('fat'),
    allergens:String(food.allergens||'').trim(),traces:String(food.traces||'').trim(),
    nutriScore:String(food.nutriScore||'').trim(),nova:numeric('nova'),greenScore:String(food.greenScore||'').trim()};
  });
 }
 function foodComparisonHtml(foods,escape){
  var esc=typeof escape==='function'?escape:function(value){return String(value==null?'':value);};
  var rows=foodComparisonRows(foods);
  if(rows.length<2)return '<p class="hint">Scegli almeno due alimenti da confrontare.</p>';
  var head='<tr><th scope="col">Voce</th>'+rows.map(function(row){return '<th scope="col">'+esc(row.name)+'</th>';}).join('')+'</tr>';
  function line(label,cells){return '<tr><th scope="row">'+esc(label)+'</th>'+cells.join('')+'</tr>';}
  function numberCell(value,decimal){return '<td>'+(value==null?'—':esc(decimal?String(Math.round(value*10)/10):String(Math.round(value))))+'</td>';}
  return '<div class="table-wrap"><table class="table food-compare-table"><thead>'+head+'</thead><tbody>'+
   line('Calorie (kcal/100 g)',rows.map(function(row){return numberCell(row.kcal,false);}))+
   line('Proteine (g/100 g)',rows.map(function(row){return numberCell(row.p,true);}))+
   line('Carboidrati (g/100 g)',rows.map(function(row){return numberCell(row.c,true);}))+
   line('Grassi (g/100 g)',rows.map(function(row){return numberCell(row.fat,true);}))+
   line('Allergeni',rows.map(function(row){return '<td>'+(row.allergens?esc(row.allergens):'non dichiarati')+'</td>';}))+
   line('Tracce',rows.map(function(row){return '<td>'+(row.traces?esc(row.traces):'non dichiarate')+'</td>';}))+
   line('Nutri-Score',rows.map(function(row){return '<td>'+(row.nutriScore?esc(row.nutriScore):'—')+'</td>';}))+
   line('NOVA',rows.map(function(row){return '<td>'+(row.nova==null?'—':esc(row.nova))+'</td>';}))+
   line('Green-Score',rows.map(function(row){return '<td>'+(row.greenScore?esc(row.greenScore):'—')+'</td>';}))+
   '</tbody></table></div>';
 }
 return {FOCUS:FOCUS,focusProgress:focusProgress,medals:medals,mealForHour:mealForHour,quickChips:quickChips,yesterdayMeal:yesterdayMeal,pilot:pilot,isDate:isDate,RACE_PRIORITY_LABELS:RACE_PRIORITY_LABELS,racePriority:racePriority,racePriorityText:racePriorityText,days:days,week:week,summary:summary,attention:attention,attentionQueue:attentionQueue,quality:quality,cleanDish:cleanDish,cleanRace:cleanRace,raceText:raceText,raceRowText:raceRowText,raceVersionDiffs:raceVersionDiffs,weightDrop7:weightDrop7,restingHrJump:restingHrJump,checkinGap:checkinGap,FOOD_ALLERGENS:FOOD_ALLERGENS,foodHasAllergen:foodHasAllergen,filterFoodResults:filterFoodResults,foodComparisonRows:foodComparisonRows,foodComparisonHtml:foodComparisonHtml};
});
