'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('ogni file del controllo sintassi entra nell’immagine Docker',()=>{
 const copy=fs.readFileSync('Dockerfile','utf8').split('\n').filter(s=>s.startsWith('COPY ')).flatMap(s=>s.trim().split(/\s+/).slice(1,-1));
 const command=require('../package.json').scripts.check;
 const checked=command.slice(command.indexOf(' in ')+4,command.indexOf('; do')).split(/\s+/);
 for(const file of checked)assert.ok(copy.includes(file)||copy.some(dir=>file.startsWith(dir+'/')),file+' escluso dal Dockerfile');
 const scripts=[...fs.readFileSync('index.html','utf8').matchAll(/<script src="([^?]+)\?/g)].map(x=>x[1]);
 for(const file of scripts)assert.ok(copy.includes(file),file+' statico escluso dal Dockerfile');
});
