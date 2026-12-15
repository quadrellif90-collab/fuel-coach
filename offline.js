/* Coda facoltativa: cifrata, legata all'account e alla sessione della scheda. */
(function(){'use strict';
 if(document.body.hasAttribute('data-role-preview'))return;
 var Q='fuelcoach.pending.v1',K='fuelcoach.pending.key',O='fuelcoach.pending.optin',TTL=24*3600000,busy=false;
 function owner(){var m=window.FC&&FC.getMe();return m&&m.role==='atleta'?m.athleteId:'';}
 function b64(a){return btoa(String.fromCharCode.apply(null,new Uint8Array(a)));}
 function bytes(s){return Uint8Array.from(atob(s),function(c){return c.charCodeAt(0);});}
 function rows(){try{var raw=JSON.parse(localStorage.getItem(Q)||'[]');if(!Array.isArray(raw))raw=[];var valid=raw.filter(function(r){return r.at>Date.now()-TTL;});if(valid.length!==raw.length)localStorage.setItem(Q,JSON.stringify(valid));return valid;}catch(_){return [];}}
 async function key(){var raw=sessionStorage.getItem(K);if(!raw){raw=b64(crypto.getRandomValues(new Uint8Array(32)));sessionStorage.setItem(K,raw);}return crypto.subtle.importKey('raw',bytes(raw),'AES-GCM',false,['encrypt','decrypt']);}
 function clear(){localStorage.removeItem(Q);sessionStorage.removeItem(K);sessionStorage.removeItem(O);}
 if(!sessionStorage.getItem(K))localStorage.removeItem(Q);
 function enabled(){return !!owner()&&sessionStorage.getItem(O)===owner();}
 async function send(payload){
  if(!payload.clientId)payload.clientId=crypto.randomUUID();
  try{return await FC.util.api('POST','/api/product/diary',payload);}catch(e){
   if((e.status&&e.status!==503)||!enabled())throw e;
   var a=owner(),pending=rows();if(pending.length>=100)throw Error('Coda piena: sincronizza prima di aggiungere altre voci');
   var iv=crypto.getRandomValues(new Uint8Array(12)),cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv,additionalData:new TextEncoder().encode(a)},await key(),new TextEncoder().encode(JSON.stringify(payload)));
   pending.push({owner:a,at:Date.now(),iv:b64(iv),data:b64(cipher)});localStorage.setItem(Q,JSON.stringify(pending));return {queued:true};
  }
 }
 async function sync(){
  if(busy||!owner())return;busy=true;
  try{var current=owner();for(var r of rows()){
   if(r.owner!==current)continue;
   var plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(r.iv),additionalData:new TextEncoder().encode(current)},await key(),bytes(r.data));
   var body=JSON.parse(new TextDecoder().decode(plain));var result=await FC.util.api('POST','/api/product/diary',body);
   if(current!==owner())break;
   localStorage.setItem(Q,JSON.stringify(rows().filter(function(x){return x.data!==r.data;})));if(FC.acceptProduct)FC.acceptProduct(result);
  }}finally{busy=false;}
 }
 window.FCOffline={send:send,sync:sync,enabled:enabled,enable:function(){if(!owner())throw Error('Accedi come atleta');sessionStorage.setItem(O,owner());},clear:clear,count:function(){return rows().filter(function(r){return r.owner===owner();}).length;}};
 window.addEventListener('online',function(){sync().then(function(){if(window.FCX)FCX.render();}).catch(function(){});});
 window.addEventListener('storage',function(e){if(e.key==='fuelcoach.logout')clear();});
})();
