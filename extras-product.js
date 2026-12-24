(function(){'use strict';
 var FC=window.FC,X=window.FCX,P=window.FCProductBook;if(!FC||!X||!P)return;
 var esc=X.esc,api=FC.util.api,list=function(v){return Array.isArray(v)?v:[];};
 /* D-01: approva e decide il coach (nutricoach e amministratore coprono il
    ruolo); il nutrizionista propone in bozza e scrive la nota nutrizionale.
    La UI non mostra l'azione vietata: decide il server, qui si allinea. */
 function role(){return FC.getRole?FC.getRole():'';}
 function canApprove(){return ['coach','nutricoach','admin'].includes(role());}
 function isNutritionist(){return role()==='nutrizionista';}
 function v(id){return (document.getElementById(id)||{}).value||'';}
 function button(act,label,a,extra){return '<button class="btn sm" data-product="'+act+'" data-product-athlete="'+esc(a.id)+'" '+(extra||'')+'>'+esc(label)+'</button>';}
 function card(title,body){return '<section class="card"><div class="card-head"><h2>'+title+'</h2></div>'+body+'</section>';}
 /* Le evidenze PubMed legate al protocollo gara: lo staff le ritrova qui,
    accanto al piano che approva o rivede (HEALTH-04). */
 function evidence(a,kind,athleteId,id,note){return FC.evidence&&FC.evidence.block&&window.FCEvidence?FC.evidence.block(kind,window.FCEvidence.targetKey(kind,athleteId,id),note,{flat:true}):'';}
 function input(label,id,value,type){return '<label class="field"><span>'+esc(label)+'</span><input class="input" id="'+id+'" type="'+(type||'text')+'" value="'+esc(value||'')+'"></label>';}
 function area(label,id,value){return '<label class="field"><span>'+esc(label)+'</span><textarea class="input" rows="3" maxlength="1500" id="'+id+'">'+esc(value||'')+'</textarea></label>';}
 function open(title,body,act,a){FC.util.openModal('<h2>'+esc(title)+'</h2>'+body+'<p class="err" id="productError" role="alert"></p><div class="row wrap" style="gap:8px;margin-top:12px">'+(act?button(act,'Salva',a):'')+'<button class="btn" data-close>Chiudi</button></div>');}
 function error(e){var el=document.getElementById('productError');if(el)el.textContent=e.message;else X.toast(e.message,true);}
 function foods(){return list(FC.getState().foods);}
 function accept(r){if(r.athleteId)FC.acceptProduct(r);}
 function save(path,body,el){if(el.disabled)return;el.disabled=true;api('POST','/api/product/'+path,body).then(function(r){accept(r);FC.util.closeModal();X.render();X.toast('Salvato');}).catch(function(e){el.disabled=false;error(e);});}
 function saveRace(a,body,el){
  if(el.disabled)return;
  if(!window.FCOffline||!FCOffline.sendRace){save('race',body,el);return;}
  el.disabled=true;
  FCOffline.sendRace(Object.assign({athleteId:a.id},body)).then(function(r){
   if(r&&r.queued){FC.util.closeModal();X.render();X.toast('Piano gara in attesa di sincronizzazione');return;}
   accept(r);FC.util.closeModal();X.render();X.toast('Salvato');
  }).catch(function(e){el.disabled=false;error(e);});
 }
 function quality(f,a){a=a||{};var q=P.quality(f,a.restrictions);return '<p class="hint">'+esc(q.source)+' · '+q.unit+' · '+esc(q.state)+' · '+(q.verified?'Fonte verificata':'Da verificare')+(q.verifiedAt?' · '+esc(q.verifiedAt):' · data di verifica non indicata')+(q.missing.length?' · valori mancanti: '+esc(q.missing.join(', ')):'')+'</p><p class="hint">Allergeni: '+esc(q.allergens)+(q.restrictionMatch?' · Possibile corrispondenza con le restrizioni: controlla con il coach.':'')+'</p>';}
 function diary(a){var recent=[],seen={};list(a.foodLog).slice().reverse().forEach(function(r){if(r.foodId&&!seen[r.foodId]){seen[r.foodId]=true;recent.push(r);}});var ids=list(a.foodFavorites);var pool=foods().filter(function(f){return ids.includes(f.id)||recent.slice(0,8).some(function(r){return r.foodId===f.id;});});pool.sort(function(a,b){function rank(f){return ids.includes(f.id)?-1:recent.findIndex(function(r){return r.foodId===f.id;});}return rank(a)-rank(b);});if(!pool.length)pool=foods().slice(0,8);
  /* «Ripeti l’ultimo»: l’ultima voce di qualsiasi giorno precedente, con la
     sua dose. Un tocco la rimette nel diario di oggi col pasto corrente —
     è il gesto più frequente dopo pranzo, e va in testa alla scheda. */
  var lastEntry=null;list(a.foodLog).slice().reverse().forEach(function(r){if(!lastEntry&&r.foodId&&r.date<X.today())lastEntry=r;});
  var repeatBox=lastEntry?'<div class="quick-repeat"><div><div class="quick-repeat-label">Ripeti l’ultimo</div><div class="quick-repeat-name">'+esc(lastEntry.foodName||lastEntry.name||'Alimento')+' · '+(lastEntry.grams||100)+' g <span class="hint">· '+esc(lastEntry.meal||'pasto')+' · '+esc(X.dateLabel(lastEntry.date))+'</span></div></div>'+button('repeat-last','Aggiungi',a,'data-repeat-date="'+esc(lastEntry.date)+'"')+'</div>':'';
  var mealNow=P.mealForHour(new Date().getHours());
  var chips=P.quickChips(a,foods()).map(function(c){return button('quick-chip',(c.favorite?'★ ':'')+c.name+' · '+c.grams+' g',a,'data-food-id="'+esc(c.foodId)+'" data-grams="'+c.grams+'"');}).join('');
  var chipsBox=chips?'<div class="quick-chips-label">Un tocco e va nel diario come <b>'+esc(mealNow)+'</b>:</div><div class="quick-chips">'+chips+'</div>':'';
  var yMeal=P.yesterdayMeal(a,X.today(),mealNow);
  var yesterdayBox=yMeal?'<div class="quick-repeat"><div><div class="quick-repeat-label">Come ieri</div><div class="quick-repeat-name">'+esc(mealNow)+' di ieri · '+yMeal.entries+' voci · '+yMeal.kcal+' kcal</div></div>'+button('come-ieri','Ripeti tutto',a)+'</div>':'';
  var form='<div class="quick-form">'+
   input('Cerca nella libreria','quickQuery','')+
   '<label class="field"><span>Alimento</span><select class="input" id="quickFood">'+pool.map(function(f){return '<option value="'+esc(f.id)+'">'+(ids.includes(f.id)?'★ ':'')+esc(f.name)+'</option>';}).join('')+'</select></label>'+
   input('Grammi','quickGrams',100,'number')+
   '<label class="field"><span>Pasto</span><select class="input" id="quickMeal">'+['Colazione','Spuntino mattina','Pranzo','Spuntino pomeriggio','Cena','Spuntino sera'].map(function(m){return '<option'+(m===mealNow?' selected':'')+'>'+m+'</option>';}).join('')+'</select></label>'+
  '</div>';
  var actions='<div class="quick-actions">'+[30,50,100,150,200].map(function(n){return button('portion',n+' g',a,'data-grams="'+n+'"');}).join('')+button('quick-add','Aggiungi',a)+button('favorite','Aggiungi/togli preferito',a)+'</div>';
  return card('Registra velocemente',chipsBox+yesterdayBox+repeatBox+form+actions+'<div id="quickQuality" class="quick-quality">'+(pool[0]?quality(pool[0],a):'')+'</div>'+cardOffline(a))+focusCard(a);
 }

 function focusCard(a){
  var f=P.focusProgress(a,X.today());
  var rows=f.options.map(function(o){
   var chosen=f.chosen===o.key;
   var progress=o.available?o.value+'/'+o.target+' '+o.unit+' · '+o.pct+'%':'peso mancante: aggiungi il peso per misurarlo';
   return '<div class="list-row"><div class="grow"><b>'+esc(o.label)+'</b>'+(chosen?' <span class="chip ok">focus della settimana</span>':'')+
    '<div class="hint">'+esc(o.desc)+' · '+esc(progress)+(o.done?' · completato':'')+'</div>'+
    (o.available?'<div class="bar" style="margin-top:6px"><i style="width:'+o.pct+'%"></i></div>':'')+'</div>'+
    (chosen?'':button('focus','Scegli',a,'data-focus-key="'+esc(o.key)+'"'))+'</div>';
  }).join('');
  var medalRows=P.medals(a).map(function(m){
   var next=m.tier==='oro'?'livello massimo':('prossimo livello a '+m.next[m.tier==='argento'?2:m.tier==='bronzo'?1:0]+' '+m.unit);
   return '<div class="list-row"><div class="grow"><b>'+esc(m.label)+'</b><div class="hint">'+m.value+' '+m.unit+' · '+next+'</div></div>'+
    '<span class="chip'+(m.tier?' ok':'')+'">'+(m.tier?esc(m.tier):'da sbloccare')+'</span></div>';
  }).join('');
  return card('Focus e medaglie','<p class="hint">Scegli un focus per questa settimana: il progresso viene dai tuoi dati veri, senza valori stimati.</p>'+rows+
   '<h3 style="margin:14px 0 6px">Medaglie</h3>'+medalRows);
 }
 function cardOffline(a){return '<p class="hint">Recenti e preferiti restano nel tuo profilo. Le registrazioni non ancora inviate e l’ultima copia di piano, diario, check-in e gara restano cifrate in questo dispositivo, anche dopo la riapertura dell’app e con la sessione scaduta. Il logout le elimina.</p><div class="quick-actions">'+button('offline',FCOffline.enabled()?'Disattiva offline':'Attiva offline',a)+button('sync','Sincronizza '+FCOffline.count()+' in attesa',a)+button('water','+250 ml',a)+'</div>';}
 function weekly(a,staff){var s=P.summary(a,X.today()),r=s.review;var body=(r&&r.decision?'<p style="white-space:pre-wrap"><b>Osservazioni:</b> '+esc(r.note)+'</p><p style="white-space:pre-wrap"><b>Decisione del coach:</b> '+esc(r.decision)+'</p><p style="white-space:pre-wrap"><b>Prossima azione:</b> '+esc(r.next)+'</p>':'<p>Nessuna decisione settimanale registrata dal coach.</p>')+(r&&r.nutritionNote?'<p style="white-space:pre-wrap"><b>Nota nutrizionale:</b> '+esc(r.nutritionNote)+'</p>':'');var action=staff&&canApprove()?button('review','Scrivi la decisione settimanale',a):(staff&&isNutritionist()?button('review','Aggiungi la nota nutrizionale',a):'');return card('La settimana e il prossimo passo','<p>'+esc(s.from)+' → '+esc(s.to)+' · Diario '+s.diaryDays+'/7 giorni · Check-in '+s.checkinDays+'/7 · Allenamenti '+s.activities+'</p><p class="hint">Sono conteggi delle registrazioni disponibili, non una valutazione clinica o una misura certa dell’aderenza. La decisione è del coach; il nutrizionista aggiunge la nota nutrizionale.</p>'+body+action);}
 function races(a,staff){return card('Piano gara condiviso','<p class="hint">Usa prodotti e dosi già provati. Il coach approva il piano; il nutrizionista propone e commenta in bozza. Una modifica successiva richiede una nuova approvazione.</p>'+button('race-new','Prepara un piano gara',a)+list(a.raceStrategies).slice().reverse().map(function(r){return '<details style="margin:12px 0"><summary>'+esc(r.date)+' · '+esc(r.title)+' · v'+r.version+' · '+(r.status==='approved'?'Approvato':'Bozza')+'</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(P.raceText(r))+'</pre><div class="row wrap" style="gap:8px">'+button('race-edit','Modifica',a,'data-race="'+r.id+'"')+button('race-download','Scarica per gara/offline',a,'data-race="'+r.id+'"')+button('race-print','Stampa',a,'data-race="'+r.id+'"')+(staff&&canApprove()&&r.status!=='approved'?button('race-approve','Approva',a,'data-race="'+r.id+'"'):'')+'</div>'+(staff?evidence(a,'protocols',a.id,r.id,'Le evidenze collegate a questo protocollo gara si ritrovano qui.'):'')+'</details>';}).join(''));}
 function feedback(a){return card('Aiutaci a rendere l’app più semplice','<p>Se partecipi alla prova con il coach, misura una sola attività e condividi volontariamente il risultato. Evita dati sanitari nelle note.</p>'+button('feedback','Registra una prova di utilizzo',a));}
 function attention(state){var metrics=P.pilot(state.athletes,X.today());var report='<p class="hint">Pilota: '+metrics.activeLast7Days+'/'+metrics.athletes+' atleti con registrazioni negli ultimi 7 giorni. '+metrics.participants+' partecipanti con autovalutazioni volontarie; non sono osservazioni di sessioni assistite.</p>';var queue=P.attentionQueue(state.athletes,X.today(),{limit:12});var urgent=queue.rows.length?card('Da dove cominciare','<p class="hint">Una riga per atleta, il motivo più urgente davanti. Sono gli stessi motivi dell’elenco qui sotto, raggruppati: nessuna valutazione dell’atleta.</p>'+queue.rows.map(function(q){return '<div class="list-row"><div class="grow"><b>'+esc(q.name)+'</b><div class="hint">'+esc(q.reasons.join(' · '))+'</div></div><button class="btn sm" data-product-open="'+esc(q.athleteId)+'">Apri scheda</button></div>';}).join('')+(queue.total>queue.rows.length?'<p class="hint">Altri '+esc(queue.total-queue.rows.length)+' atleti con segnalazioni.</p>':'')):'';var rows=P.attention(state.athletes,X.today());return report+urgent+card('Chi richiede attenzione oggi','<div class="row wrap" style="gap:8px;margin:0 0 8px"><button class="btn sm ghost" data-product-digest="1">Riepilogo settimanale</button></div>'+(rows.length?rows.slice(0,60).map(function(r){return '<div class="list-row"><div class="grow"><b>'+esc(r.name)+'</b><div class="hint">'+esc(r.label)+'</div></div><button class="btn sm" data-product-open="'+esc(r.athleteId)+'">Apri scheda</button></div>';}).join(''):'<p>Nessuna segnalazione nelle registrazioni disponibili.</p>'));}
 function raceModal(a,r){r=r||{title:'',date:X.today(),start:'08:00',rows:[]};open('Piano gara',input('Titolo','raceTitle',r.title)+input('Data gara','raceDate',r.date,'date')+input('Ora di partenza','raceStart',r.start,'time')+area('Un rifornimento per riga: minuti dal via | prodotto | g carboidrati | ml liquidi | luogo','raceRows',r.rows.map(function(x){return [x.minute,x.product,x.carbs,x.fluid,x.place].join(' | ');}).join('\n'))+area('Prima della partenza','raceBefore',r.before)+area('Recupero','raceRecovery',r.recovery)+area('Indicazioni concordate','raceNote',r.note)+area('Nota nutrizionale (proposta del nutrizionista)','raceNutritionNote',r.nutritionNote)+'<input type="hidden" id="raceId" value="'+esc(r.id||'')+'"><input type="hidden" id="raceVersion" value="'+esc(r.version||0)+'">','race-save',a);}
 function download(text,name,mime){var u=URL.createObjectURL(new Blob([text],{type:mime||'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=u;link.download=name;link.click();setTimeout(function(){URL.revokeObjectURL(u);},1000);}
 document.addEventListener('input',function(e){if(e.target.id!=='quickQuery')return;var q=e.target.value.toLowerCase(),selected=document.getElementById('quickFood');selected.innerHTML=foods().filter(function(f){return f.name.toLowerCase().includes(q);}).slice(0,50).map(function(f){return '<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>';}).join('');updateQuality();});
 function updateQuality(){var a=FC.getState().athletes.find(function(a){return a.id===FC.getMe().athleteId;}),f=foods().find(function(f){return f.id===v('quickFood');});if(document.getElementById('quickQuality'))document.getElementById('quickQuality').innerHTML=quality(f,a);}
 var raceSelection=Object.create(null);
 document.addEventListener('change',function(e){
  if(e.target.id==='quickFood')updateQuality();
  if(e.target.id==='raceSelection'){
   raceSelection[e.target.dataset.athlete]=e.target.value;
   X.render();
   var selection=document.getElementById('raceSelection');
   if(selection)selection.focus();
  }
 });
 document.addEventListener('click',function(e){var digest=e.target.closest('[data-product-digest]');if(digest){digest.disabled=true;api('GET','/api/coaching/digest').then(function(data){open('Riepilogo settimanale','<pre style="white-space:pre-wrap;overflow-wrap:anywhere">'+esc(data.text||'Nessun dato.')+'</pre><p class="hint">Sono nomi e conteggi degli ultimi sette giorni, non una valutazione dell’atleta.</p>');}).catch(function(err){X.toast(err.message||'Riepilogo non disponibile',true);}).then(function(){digest.disabled=false;});return;}var nav=e.target.closest('[data-product-open]');if(nav){FC.openProductAthlete(nav.getAttribute('data-product-open'));return;}var el=e.target.closest('[data-product]');if(!el)return;var a=list(FC.getState().athletes).find(function(a){return a.id===el.getAttribute('data-product-athlete');});if(!a)return;var act=el.getAttribute('data-product'),r=list(a.raceStrategies).find(function(r){return r.id===el.getAttribute('data-race');});
  if(act==='portion')document.getElementById('quickGrams').value=el.getAttribute('data-grams');
  if(act==='repeat-last'){var last=list(a.foodLog).slice().reverse().find(function(r){return r.foodId&&r.date<X.today();});if(!last){X.toast('Nessuna voce precedente da ripetere',true);return;}var rbody={date:X.today(),kind:'food',amount:250,foodId:last.foodId,grams:Number(last.grams)||100,meal:v('quickMeal')||last.meal||'Pranzo'};el.disabled=true;FCOffline.send(rbody).then(function(result){accept(result);X.render();X.toast(result.queued?'In attesa di sincronizzazione':'Registrato');}).catch(function(err){el.disabled=false;error(err);});return;}
  if(act==='quick-chip'){var cbody={date:X.today(),kind:'food',amount:250,foodId:el.getAttribute('data-food-id'),grams:Number(el.getAttribute('data-grams'))||100,meal:v('quickMeal')||P.mealForHour(new Date().getHours())};el.disabled=true;FCOffline.send(cbody).then(function(result){accept(result);X.render();X.toast(result.queued?'In attesa di sincronizzazione':'Registrato');}).catch(function(err){el.disabled=false;error(err);});return;}
  if(act==='come-ieri'){var ym=P.yesterdayMeal(a,X.today(),v('quickMeal')||P.mealForHour(new Date().getHours()));if(!ym){X.toast('Ieri nessun pasto in questo slot',true);return;}var ybody={date:X.today(),kind:'food',amount:250,meal:ym.meal,repeatDate:ym.date};el.disabled=true;FCOffline.send(ybody).then(function(result){accept(result);X.render();X.toast(result.queued?'In attesa di sincronizzazione':'Pasto di ieri ripetuto');}).catch(function(err){el.disabled=false;error(err);});return;}
  if(act==='focus')save('focus',{key:el.getAttribute('data-focus-key')},el);
  if(act==='favorite')save('favorites',{foodId:v('quickFood'),favorite:!list(a.foodFavorites).includes(v('quickFood'))},el);
  if(act==='offline'){if(FCOffline.enabled()){if(FCOffline.count()&&!confirm('Eliminare le registrazioni ancora in attesa?'))return;FCOffline.disable().then(function(){X.render();});}else{FCOffline.enable();X.render();}}
  if(act==='sync')FCOffline.sync().then(function(){X.render();X.toast('Sincronizzazione completata');}).catch(error);
  if(['quick-add','repeat','water'].includes(act)){
   var body={date:X.today(),kind:act==='water'?'water':'food',amount:250,foodId:v('quickFood'),grams:Number(v('quickGrams')),meal:v('quickMeal')};
   if(act==='repeat'){var old=list(a.foodLog).filter(function(r){return r.date<X.today()&&r.meal===body.meal;}).sort(function(x,y){return y.date.localeCompare(x.date);})[0];if(!old){X.toast('Nessun pasto precedente di questo tipo',true);return;}body.repeatDate=old.date;}
   el.disabled=true;FCOffline.send(body).then(function(result){accept(result);X.render();X.toast(result.queued?'In attesa di sincronizzazione':'Registrato');}).catch(function(err){el.disabled=false;error(err);});
  }
  if(act==='feedback')open('Prova volontaria di utilizzo','<label class="field">Attività<select class="input" id="uxTask"><option value="diary">Registrare un alimento</option><option value="plan">Trovare il piano</option><option value="message">Inviare un messaggio</option><option value="error">Capire un errore</option></select></label>'+input('Tempo misurato (secondi)','uxSeconds',30,'number')+'<label class="field">Esito<select class="input" id="uxSuccess"><option value="yes">Completata</option><option value="no">Non completata</option></select></label>'+input('Facilità da 1 (difficile) a 5 (facile)','uxRating',3,'number')+area('Dove hai avuto difficoltà? Evita dati sanitari','uxNote','')+'<label><input id="uxConsent" type="checkbox"> Voglio condividere questa prova con il mio coach.</label>','feedback-save',a);
  if(act==='feedback-save')save('feedback',{task:v('uxTask'),seconds:Number(v('uxSeconds')),rating:Number(v('uxRating')),success:v('uxSuccess')==='yes',note:v('uxNote'),consent:!!document.getElementById('uxConsent').checked},el);
  if(act==='review'){var rev=P.summary(a,X.today()).review||{};if(isNutritionist())open('Nota nutrizionale',area('Nota nutrizionale per la decisione del coach','reviewNutritionNote',rev.nutritionNote),'review-save',a);else open('Riepilogo settimanale',area('Cosa è successo','reviewNote',rev.note)+area('Decisione del coach','reviewDecision',rev.decision)+area('Prossima azione concordata','reviewNext',rev.next)+(rev.nutritionNote?'<p style="white-space:pre-wrap"><b>Nota nutrizionale:</b> '+esc(rev.nutritionNote)+'</p>':''),'review-save',a);}
  if(act==='review-save')save('review',isNutritionist()?{athleteId:a.id,nutritionNote:v('reviewNutritionNote')}:{athleteId:a.id,note:v('reviewNote'),decision:v('reviewDecision'),next:v('reviewNext')},el);
  if(act==='race-new'||act==='race-edit')raceModal(a,r);
  if(act==='race-save'){var rows=v('raceRows').split('\n').filter(function(s){return s.trim();}).map(function(line){var x=line.split('|').map(function(s){return s.trim();});return {minute:Number(x[0]),product:x[1],carbs:Number(x[2]),fluid:Number(x[3]),place:x[4]||''};});saveRace(a,{athleteId:a.id,id:v('raceId'),version:Number(v('raceVersion')),title:v('raceTitle'),date:v('raceDate'),start:v('raceStart'),rows:rows,before:v('raceBefore'),recovery:v('raceRecovery'),note:v('raceNote'),nutritionNote:v('raceNutritionNote')},el);}
  if(act==='race-approve'&&r)save('race',Object.assign({},r,{athleteId:a.id,status:'approved'}),el);
  if(act==='race-download'&&r)download(P.raceText(r),'fuel-coach-gara-'+r.date+'-v'+r.version+'.txt');
  if(act==='race-offline-copy'&&r&&r.status==='approved'){
   download(raceOfflinePage(r),'fuel-coach-gara-'+r.date+'-v'+r.version+'.html','text/html;charset=utf-8');
   X.toast('Copia interattiva scaricata. Aprila dal dispositivo.');
  }
  if(act==='race-print'&&r){document.getElementById('printArea').textContent=P.raceText(r);document.getElementById('printArea').style.whiteSpace='pre-wrap';window.print();}
 });
 /* «La mia gara»: la gara non è un modulo fra gli altri, è il giorno per cui
    si allena. Una schermata sola con il conto alla rovescia, la strategia
    oraria e — per il coach — un pulsante per approvare. I numeri si ricavano
    dalle righe del piano: se una riga manca non si inventa niente. */
 function raceRows(r){return list(r&&r.rows).filter(function(x){return x&&typeof x==='object';}).sort(function(x,y){return (Number(x.minute)||0)-(Number(y.minute)||0);});}
 function raceMetrics(r){
  var rows=raceRows(r);
  var duration=rows.length?(Number(rows[rows.length-1].minute)||0):0;
  var carbs=0,fluid=0;
  rows.forEach(function(x){carbs+=Number(x.carbs)||0;fluid+=Number(x.fluid)||0;});
  var hours=duration/60;
  return {rows:rows,duration:duration,carbs:carbs,fluid:fluid,
   carbPerHour:hours>0?Math.round(carbs/hours):null,
   fluidPerHour:hours>0?Math.round(fluid/hours):null};
 }
 function raceDayDiff(date,today){
  var a=Date.parse(String(date||'').slice(0,10)+'T00:00:00Z'),b=Date.parse(String(today||'').slice(0,10)+'T00:00:00Z');
  if(isNaN(a)||isNaN(b))return null;
  return Math.round((a-b)/86400000);
 }
 /* Conto alla rovescia al prossimo rifornimento e fase della gara (UIX-05):
    l’ora si legge nel fuso del prodotto, come le date; senza ora di partenza o
    fuori dal giorno della gara non si inventa un conto alla rovescia. */
 function nowMinutes(){
  var parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date()).split(':').map(Number);
  return parts.length===2&&parts.every(Number.isFinite)?parts[0]*60+parts[1]:null;
 }
 function raceStartMinutes(r){
  var start=String(r&&r.start||'').split(':').map(Number);
  return start.length===2&&start.every(Number.isFinite)?start[0]*60+start[1]:null;
 }
 function refillCountdown(r){
  var now=nowMinutes(),begin=raceStartMinutes(r);
  if(now===null||begin===null||r.date!==X.today())return '';
  var nextItem=raceRows(r).find(function(row){return begin+(Number(row.minute)||0)>=now;});
  if(!nextItem)return '<p class="race-next-timer">Nessun altro rifornimento in programma.</p>';
  var left=begin+(Number(nextItem.minute)||0)-now;
  var label=left<=0?'adesso':left<60?'tra '+left+' min':'tra '+Math.floor(left/60)+' h '+left%60+' min';
  return '<p class="race-next-timer"><b>'+esc(label)+'</b> · '+esc(nextItem.product||'Rifornimento')+' alle '+esc(raceTime(r,Number(nextItem.minute)||0))+'</p>';
 }
 function racePhases(r){
  var now=nowMinutes(),begin=raceStartMinutes(r),duration=raceMetrics(r).duration;
  var known=now!==null&&begin!==null&&r.date===X.today();
  var phase=!known?'':now<begin?'prima':duration&&now>begin+duration?'dopo':'gara';
  return '<ol class="race-phases" aria-label="Fasi della gara">'+[['prima','Pre-partenza'],['gara','In gara'],['dopo','Recupero']].map(function(row){
   return '<li'+(phase===row[0]?' aria-current="step"':'')+'>'+row[1]+'</li>';
  }).join('')+'</ol>';
 }
 /* La gara da guardare: la prossima in calendario, altrimenti l'ultima corsa.
    Senza piani non si mostra una schermata vuota ma come crearne uno. */
 function racePick(a,today){
  var all=list(a&&a.raceStrategies).filter(function(r){return r&&r.date;});
  var next=all.filter(function(r){return String(r.date).slice(0,10)>=today;}).sort(function(x,y){
   return String(x.date).localeCompare(String(y.date)) || Number(y.status==='approved')-Number(x.status==='approved');
  })[0];
  if(next)return {race:next,upcoming:true,days:raceDayDiff(next.date,today)};
  var past=all.slice().sort(function(x,y){return String(y.date).localeCompare(String(x.date));})[0];
  return past?{race:past,upcoming:false,days:raceDayDiff(past.date,today)}:null;
 }
 function raceChip(r){return r.status==='approved'?'<span class="chip ok">Approvato dal coach</span>':'<span class="chip warn">Bozza: in attesa del coach</span>';}
 function raceCountdown(days){
  if(days===null)return '<div class="race-count"><b>—</b><span>data da definire</span></div>';
  if(days>1)return '<div class="race-count"><b>'+days+'</b><span>giorni al via</span></div>';
  if(days===1)return '<div class="race-count"><b>1</b><span>giorno al via</span></div>';
  if(days===0)return '<div class="race-count"><b>oggi</b><span>è il giorno della gara</span></div>';
  return '<div class="race-count"><b>'+Math.abs(days)+'</b><span>'+(Math.abs(days)===1?'giorno fa':'giorni fa')+'</span></div>';
 }
 function raceTime(r, minute) {
  var start=String(r.start||'').split(':').map(Number);
  if(start.length!==2||!start.every(Number.isFinite))return '+'+minute+' min';
  var total=start[0]*60+start[1]+minute;
  total=Math.floor(total);
  var days=Math.floor(total/1440);
  return String(Math.floor(total/60)%24).padStart(2,'0')+':'+String(total%60).padStart(2,'0')+(days?' (+'+days+' g)':'');
 }
 function raceItems(r) {
  return raceRows(r).map(function(row){
   return {when:raceTime(r,Number(row.minute)||0),label:row.product||'Rifornimento',
    details:[row.carbs?row.carbs+' g di carboidrati':'',row.fluid?row.fluid+' ml':'',row.place||''].filter(Boolean).join(' · ')};
  });
 }
 function checklistRows(items) {
  return items.map(function(item,i){
   return '<label class="fuel-step"><input type="checkbox" data-fuel-step="'+i+'"><span><time>'+esc(item.when)+
    '</time> <strong data-fuel-name>'+esc(item.label)+'</strong><small>'+esc(item.details)+'</small></span></label>';
  }).join('');
 }
 function raceKey(r) { return 'fc-race-'+r.id+'-'+r.version; }
 function racePhase(title,note) {
  return note?'<section class="race-phase"><h3>'+esc(title)+'</h3><p>'+esc(note)+'</p></section>':'';
 }
 function bindChecklist(root, storage) {
  var key=root.getAttribute('data-fuel-checklist');
  var next=root.querySelector('[data-fuel-next]');
  var detail=root.querySelector('[data-fuel-next-detail]');
  var progress=root.querySelector('[data-fuel-progress]');
  var advance=root.querySelector('[data-fuel-advance]');
  var boxes=Array.from(root.querySelectorAll('input[type="checkbox"][data-fuel-step]'));
  var allBoxes=Array.from(root.querySelectorAll('input[type="checkbox"]'));
  var done=[];
  try { done=JSON.parse(storage().getItem(key)||'[]'); } catch(e) { /* Il file funziona anche senza storage. */ }
  if(!Array.isArray(done))done=[];
  allBoxes.forEach(function(box,i){box.checked=done.indexOf(i)>=0;});
  function update(){
   var first=boxes.find(function(box){return !box.checked;});
   next.textContent=first?first.parentElement.querySelector('time').textContent+' · '+first.parentElement.querySelector('[data-fuel-name]').textContent:'Sequenza completata';
   if(detail)detail.textContent=first?first.parentElement.querySelector('small').textContent:'';
   if(progress)progress.textContent=boxes.filter(function(box){return box.checked;}).length+' di '+boxes.length+' completati';
   advance.disabled=!first;
   boxes.forEach(function(box){box.parentElement.classList.toggle('is-next',box===first);});
  }
  function record(){
   try { storage().setItem(key,JSON.stringify(allBoxes.reduce(function(all,box,i){if(box.checked)all.push(i);return all;},[]))); } catch(e) { /* Progresso nella pagina corrente. */ }
   update();
  }
  root.addEventListener('change',record);
  advance.addEventListener('click',function(){
   var first=boxes.find(function(box){return !box.checked;});
   if(first){first.checked=true;record();}
  });
  update();
 }
 function raceChecklist(r,copy){
  var products=Array.from(new Set(raceRows(r).filter(function(row){return !row.place;}).map(function(row){return row.product;}).filter(Boolean)));
  var kit=products.length?'<section class="race-kit"><h3>Materiale gara</h3>'+products.map(function(product){
   return '<label class="fuel-step"><input type="checkbox"><span>'+esc(product)+'</span></label>';
  }).join('')+'</section>':'';
  var timeline='<div class="race-timeline">'+racePhase('Prima della partenza',r.before)+
   '<section class="race-phase race-phase-active"><div class="race-stage-heading"><h3>In gara</h3><span data-fuel-progress></span></div>'+checklistRows(raceItems(r))+'</section>'+
   racePhase('Recupero',r.recovery)+'</div>';
  return '<section class="fuel-checklist" aria-label="Sequenza in gara" data-fuel-checklist="'+esc(raceKey(r))+'">'+
   '<header><div><h3>Prossima azione</h3><p data-fuel-next aria-live="polite"></p><small data-fuel-next-detail></small></div>'+
   '<button class="btn primary" type="button" data-fuel-advance>Segna come fatto</button></header>'+
   '<div class="race-checklist-layout">'+timeline+
   (kit||copy?'<div class="race-checklist-side">'+(copy||'')+kit+'</div>':'')+'</div></section>';
 }
 function raceOfflinePage(r){
  return '<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
   '<title>Piano gara offline</title><style>body{margin:0 auto;padding:24px;max-width:680px;background:#FDFBF7;color:#13253A;font:17px/1.5 system-ui}h1{line-height:1.1}header{background:#0D1826;color:#FDFBF7;padding:16px;border-radius:12px}button{background:#4C6427;color:#FFFFFF;border:0;border-radius:8px;font:inherit;font-weight:700;padding:12px;min-height:48px}button:disabled{opacity:.6}.fuel-step{display:flex;gap:12px;padding:14px 0;border-bottom:1px solid #E1E1E0}.fuel-step input{width:24px;height:24px;accent-color:#4C6427}small{display:block}button:focus-visible,input:focus-visible{outline:3px solid #855200;outline-offset:3px}</style>'+
   '<h1>'+esc(r.title)+'</h1><p>'+esc(r.date)+' · Partenza '+esc(r.start)+' · Piano approvato v'+esc(r.version)+'</p>'+
   '<p>Copia offline salvata sul dispositivo. Verifica la versione prima della partenza.</p>'+raceChecklist(r)+
   (r.note?'<h2>Indicazioni concordate</h2><p>'+esc(r.note)+'</p>':'')+
   '<script>('+bindChecklist.toString()+')(document.querySelector("[data-fuel-checklist]"),function(){return localStorage;});</script></html>';
 }
 function bindRacePage(host){
  var checklist=host.querySelector('[data-fuel-checklist]');
  if(checklist)bindChecklist(checklist,function(){return sessionStorage;});
 }
 function racePlanList(m){
  if(!m.rows.length)return '<p class="hint">Il piano non ha ancora righe di rifornimento: aggiungile con «Modifica» e ogni riga diventa un passaggio della giornata.</p>';
  return '<ol class="race-plan">'+m.rows.map(function(x,i){
   var prev=i?(Number(m.rows[i-1].minute)||0):0,at=Number(x.minute)||0;
   return '<li><span class="race-at">'+at+'′</span><div class="grow"><b>'+esc(x.product||'Rifornimento')+'</b>'+
    '<div class="hint">'+(Number(x.carbs)?Number(x.carbs)+' g carboidrati':'(carboidrati da definire)')+' · '+(Number(x.fluid)?Number(x.fluid)+' ml':'(liquidi da definire)')+(x.place?' · '+esc(x.place):'')+'</div></div>'+
    (i?'<span class="race-gap">+'+(at-prev)+'′</span>':'')+'</li>';
  }).join('')+'</ol>';
 }
 /* Confronto delle versioni del piano gara approvato: ogni versione si
    confronta con quella prima. I campi cambiati si vedono prima → dopo e i
    rifornimenti aggiunti, tolti o cambiati sono segnati uno per uno con la
    versione in cui sono entrati; una versione uguale si dice senza novità.
    Legge solo il piano di questo atleta e non modifica niente. */
 function raceVersionList(r){
  if(!r||r.status!=='approved')return '';
  var diffs=P.raceVersionDiffs?list(P.raceVersionDiffs(r)):[];
  if(!diffs.length)return '';
  return '<details class="race-versions"><summary>Versioni del piano · confronto con quella prima</summary>'+
   diffs.map(function(d){
    var head='<div class="race-version"><b>Versione '+esc(String(d.version))+'</b>'+
     '<span class="hint" style="margin:0"> · confronto con v'+esc(String(d.previousVersion))+'</span>';
    if(d.same)return head+'<div class="hint">Senza novità: stessi campi e stessi rifornimenti.</div></div>';
    var fields=list(d.changes).map(function(c){
     return '<li>'+esc(String(c.label||c.field||''))+': '+esc(String(c.from))+' → '+esc(String(c.to))+'</li>';
    }).join('');
    var supplies=list(d.supplies).map(function(s){
     var verb=s.action==='added'?'Aggiunto':(s.action==='removed'?'Tolto':'Cambiato');
     var body=s.action==='added'?P.raceRowText(s.after):(s.action==='removed'?P.raceRowText(s.before):P.raceRowText(s.before)+' → '+P.raceRowText(s.after));
     return '<li>'+esc(verb+' in v'+String(s.version))+': '+esc(body)+'</li>';
    }).join('');
    return head+
     (fields?'<div class="hint">Campi cambiati</div><ul style="margin:4px 0 0;padding-left:18px">'+fields+'</ul>':'')+
     (supplies?'<div class="hint">Rifornimenti</div><ul style="margin:4px 0 0;padding-left:18px">'+supplies+'</ul>':'')+
     '</div>';
   }).join('')+'</details>';
 }
 function raceScreen(a,staff){
  var pick=racePick(a,X.today());
  var dedicated=FC.workspace()==='race';
  var title=staff?'<h2 class="race-page-title">Piano gara</h2>':'<h1 class="race-page-title">Piano gara</h1>';
  if(!pick){
   return (dedicated?title:'')+card('La mia gara','<p class="hint">Nessuna gara in programma. Il piano gara si prepara prima: prodotti e dosi già provati in allenamento, poi il coach lo approva.</p>'+
    '<div class="row wrap" style="gap:8px">'+button('race-new','Prepara un piano gara',a)+'<button class="btn sm ghost" data-act="raceFuel">Calcolatore carboidrati</button></div>');
  }
  var races=list(a.raceStrategies).filter(function(r){return r&&r.date;}).sort(function(x,y){return x.date.localeCompare(y.date);});
  var r=races.find(function(r){return r.id===raceSelection[a.id];})||pick.race,m=raceMetrics(r);
  var selection=races.length>1?'<div class="field"><label for="raceSelection">Piano gara</label><select class="input" id="raceSelection" data-athlete="'+esc(a.id)+'">'+
   races.map(function(race){
    return '<option value="'+esc(race.id)+'"'+(race.id===r.id?' selected':'')+'>'+esc(X.dateLabel(race.date)+' · '+race.title)+'</option>';
   }).join('')+'</select></div>':'';
  var hero='<div class="race-hero'+(dedicated?' race-hero-compact':'')+'">'+
   (dedicated?title:raceCountdown(raceDayDiff(r.date,X.today())))+
   '<h2>'+esc(r.title||'Gara')+'</h2>'+
   '<p class="race-when">'+esc(X.dateLabel(r.date))+(r.start?' · partenza '+esc(r.start):'')+(m.duration?' · '+m.duration+' min':'')+'</p>'+
   '<div class="race-chips">'+raceChip(r)+'<span class="chip">versione '+esc(String(r.version||1))+'</span></div>'+
  '</div>';
  var metrics='<div class="race-metrics">'+
   '<div><span>Carboidrati</span><b>'+(m.carbPerHour===null?'—':X.r0(m.carbPerHour))+' <small>g/h</small></b></div>'+
   '<div><span>Liquidi</span><b>'+(m.fluidPerHour===null?'—':X.r0(m.fluidPerHour))+' <small>ml/h</small></b></div>'+
   '<div><span>Totale</span><b>'+(m.carbs?X.r0(m.carbs)+' <small>g</small>':'—')+'</b></div>'+
   '<div><span>Da bere</span><b>'+(m.fluid?X.r0(m.fluid)+' <small>ml</small>':'—')+'</b></div>'+
  '</div>'+
  '<p class="hint" style="margin:-6px 0 12px">Sono i numeri del piano: carboidrati e liquidi divisi per la durata. Nessuna stima aggiunta da qui.</p>';
  var actions='<div class="row wrap" style="gap:8px">'+
   (staff&&canApprove()&&r.status!=='approved'?button('race-approve','Approva il piano',a,'data-race="'+esc(r.id)+'"'):'')+
   button('race-edit','Modifica',a,'data-race="'+esc(r.id)+'"')+
   button('race-download','Scarica per gara/offline',a,'data-race="'+esc(r.id)+'"')+
   button('race-print','Stampa',a,'data-race="'+esc(r.id)+'"')+
   '<button class="btn sm ghost" data-act="raceFuel">Calcolatore carboidrati</button>'+
  '</div>';
  var copy = !staff && r.status === 'approved' && m.rows.length
   ? '<section class="race-copy"><h3>Copia offline</h3><p>Apri il file scaricato durante la gara per seguire il piano senza connessione.</p>'+
      button('race-offline-copy','Scarica copia interattiva',a,'data-race="'+esc(r.id)+'"')+'</section>' : '';
  var checklist = copy ? raceChecklist(r,copy) :
   racePhase('Prima della partenza',r.before)+racePlanList(m)+racePhase('Recupero',r.recovery);
  var linked = staff?evidence(a,'protocols',a.id,r.id,'Le evidenze collegate a questo protocollo gara si ritrovano qui.'):'';
  if(dedicated){
   if(staff && r.status==='approved' && m.rows.length){
    var first=raceItems(r)[0];
    checklist='<section class="fuel-checklist" aria-label="Sequenza in gara"><header><div><h3>Primo rifornimento</h3>'+
     '<p>'+esc(first.when)+' · '+esc(first.label)+'</p><small>'+esc(first.details)+'</small></div></header>'+
     '<div class="race-checklist-layout"><div class="race-timeline">'+racePhase('Prima della partenza',r.before)+
     '<section class="race-phase race-phase-active"><h3>In gara</h3>'+racePlanList(m)+'</section>'+
     racePhase('Recupero',r.recovery)+'</div></div></section>';
   }
   return '<div class="race-page">'+hero+racePhases(r)+refillCountdown(r)+checklist+linked+raceVersionList(r)+
    '<details class="race-options"><summary>Dettagli e altri piani gara</summary>'+
    selection+metrics+(r.note?racePhase('Indicazioni concordate',r.note):'')+actions+'</details></div>';
  }
  return card('Piano di rifornimento',selection+hero+checklist+metrics+(r.note?'<div class="race-note"><span class="eyebrow">Indicazioni concordate</span><p>'+esc(r.note)+'</p></div>':'')+linked+raceVersionList(r)+actions);
 }
 /* Sulla home dell'atleta: la gara si annuncia con il conto alla rovescia e un
    tocco porta alla schermata. Compare solo se la gara è davanti, non dopo. */
 function raceBanner(a){
  var pick=racePick(a,X.today());
  if(!pick||!pick.upcoming)return '';
  var m=raceMetrics(pick.race);
  var when=(pick.days===0?'oggi':pick.days===1?'domani':pick.days+' giorni')+' · '+X.dateLabel(pick.race.date);
  return '<button class="race-banner" data-x-tab="gara" aria-label="Apri la mia gara: '+esc(pick.race.title||'Gara')+', '+esc(when)+'">'+
   '<span class="race-banner-count">'+(pick.days===0?'oggi':pick.days)+'</span>'+
   '<span class="grow"><b>'+esc(pick.race.title||'Gara')+'</b>'+
    '<span class="hint" style="display:block;margin:0">'+esc(X.dateLabel(pick.race.date))+(m.carbPerHour!==null?' · '+X.r0(m.carbPerHour)+' g/h di carboidrati':'')+
    (pick.race.status==='approved'?' · approvato':' · da approvare')+'</span></span>'+
   '<span class="race-banner-go" aria-hidden="true">→</span></button>';
 }
 window.FCProductView={diary:diary,weekly:weekly,races:races,attention:attention,quality:quality,feedback:feedback,
  race:raceScreen,bindRacePage:bindRacePage,raceBanner:raceBanner,racePick:racePick,raceMetrics:raceMetrics};
})();
