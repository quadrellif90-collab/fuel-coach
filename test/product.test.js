'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),P=require('../product');
test('riepilogo: dati mancanti distinti da aderenza; attenzione spiega ogni motivo',()=>{
 const a={id:'a',name:'Atleta',foodLog:[{date:'2026-11-28'},{date:'2026-11-28'}],log:[],planRequests:[{status:'open'}],visits:[{nextDue:'2026-12-01'}]};
 const s=P.summary(a,'2026-11-29');assert.equal(s.diaryDays,1);assert.equal(s.checkinDays,0);assert.equal(s.review,null);
 const rows=P.attention([a],'2026-11-29');assert.equal(rows[0].priority,1);assert.ok(rows.some(r=>r.label.includes('Controllo medico')));assert.ok(rows.every(r=>r.athleteId==='a'));
});
test('qualità: zero misurato, valore mancante, fonte e allergeni non diventano garanzie',()=>{
 const q=P.quality({name:'Pasta cotta',kcal:100,p:0,c:null,fat:0,allergens:'glutine',source:{label:'Etichetta',verified:false}},'senza glutine');
 assert.deepEqual(q.missing,['c']);assert.equal(q.state,'cotto');assert.equal(q.verified,false);assert.equal(q.restrictionMatch,true);
 assert.ok(P.quality({}).allergens.includes('controllare'));
});
test('piano gara: validazione date, orari, righe ordinate e testo operativo',()=>{
 const body={title:'Gara',date:'2026-11-30',start:'08:00',rows:[{minute:20,product:'Gel provato',carbs:25,fluid:250,place:'tasca'}]};
 const r=P.cleanRace(body);assert.ok(r.value);assert.ok(P.raceText({...r.value,status:'approved'}).includes('+20 min'));
 assert.ok(P.cleanRace({...body,date:'2026-02-30'}).error);assert.ok(P.cleanRace({...body,start:'25:90'}).error);
 assert.ok(P.cleanRace({...body,rows:[body.rows[0],{...body.rows[0],minute:10}]}).error);
 assert.equal(P.week('2026-11-29'),'2026-11-23');
});
test('metriche pilota non inventano partecipanti o risultati',()=>{
 const empty=P.pilot([{id:'a',foodLog:[],log:[]}],'2026-11-29');assert.equal(empty.participants,0);assert.equal(empty.tasks.diary.medianSeconds,null);
 const withFeedback=P.pilot([{id:'a',userFeedback:[{task:'diary',seconds:20,success:true},{task:'diary',seconds:40,success:false}]}],'2026-11-29');assert.equal(withFeedback.participants,1);assert.equal(withFeedback.tasks.diary.reports,2);assert.equal(withFeedback.tasks.diary.successful,1);assert.equal(withFeedback.tasks.diary.medianSeconds,30);
});
