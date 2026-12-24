'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
function copyFiles(){return fs.readFileSync('Dockerfile','utf8').split('\n').filter(s=>s.startsWith('COPY ')).flatMap(s=>s.trim().split(/\s+/).slice(1,-1));}
/* Una riga COPY può copiare la cartella intera (`COPY routes ./routes`): il
   file è nell'immagine anche se il nome del file non compare nella riga. */
function covered(copy,file){
 if(copy.includes(file))return true;
 return copy.some(function(dir){
  const clean=dir.replace(/^\.\//,'').replace(/\/$/,'');
  return !!clean&&file.startsWith(clean+'/');
 });
}
test('ogni file del controllo sintassi entra nell’immagine Docker',()=>{
 const copy=copyFiles();
 const command=require('../package.json').scripts.check;
 const checked=command.slice(command.indexOf(' in ')+4,command.indexOf('; do')).split(/\s+/);
 for(const file of checked)assert.ok(covered(copy,file),file+' escluso dal Dockerfile');
 const scripts=[...fs.readFileSync('index.html','utf8').matchAll(/<script[^>]*\ssrc="([^?]+)\?/g)].map(x=>x[1]);
 for(const file of scripts)assert.ok(covered(copy,file),file+' statico escluso dal Dockerfile');
});
test('ogni file richiesto all’avvio entra nell’immagine Docker',()=>{
 /* Il server si ferma all'avvio se require('./x.js') non trova il file nel
    container: la 4.44.12 non è mai andata in produzione perché `sweat.js`
    mancava dal Dockerfile, quindi il servizio moriva prima di ascoltare. */
 const copy=copyFiles();
 const sources=['server.js'].concat(fs.readdirSync('routes').filter(n=>n.endsWith('.js')).map(n=>'routes/'+n));
 const missing=[];
 for(const file of sources){
  const lines=fs.readFileSync(file,'utf8').split('\n');
  for(const line of lines){
   const text=line.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
   if(/^\s*\*/.test(text))continue;
   for(const found of text.matchAll(/require\('(\.\.?\/[^']+)'\)/g)){
    let target=path.posix.normalize(path.posix.join(path.posix.dirname(file),found[1]));
    /* `require('./package.json')` non è un file JavaScript: si salta, invece di
       cercare `package.json.js` che non esiste. */
    if(/\.[a-z0-9]+$/i.test(target)&&!/\.js$/i.test(target))continue;
    if(!/\.js$/.test(target))target+='.js';
    if(!covered(copy,target))missing.push(target+' (richiesto da '+file+')');
   }
  }
 }
 assert.deepEqual([...new Set(missing)], [], 'file richiesti all’avvio esclusi dal Dockerfile');
});


test('la build finale dipende dallo stage di verifica',()=>{
 const docker=fs.readFileSync('Dockerfile','utf8');
 assert.match(docker,/COPY --from=prova \/app\/package\.json \/tmp\/fuel-coach-verification-package\.json/);
 assert.match(docker,/RUN rm \/tmp\/fuel-coach-verification-package\.json/);
});
