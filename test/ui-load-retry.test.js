'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

for (const panel of ['clinic', 'connections']) {
  test(panel + ': un errore non provoca richieste e ridisegni senza fine', async () => {
    const file = panel === 'clinic' ? 'extras-clinic.js' : 'extras-connections.js';
    const source = fs.readFileSync(require.resolve('../' + file), 'utf8');
    const start = panel === 'clinic' ? '  function bucket(' : '  function loadAthlete(';
    const end = panel === 'clinic' ? '  function dataOf(' : '  function loadAdmin(';
    let requests = 0;
    let now = 100000;
    let fail = true;
    const context = vm.createContext({
      cache: { athleteId: '', data: null, at: 0, loading: false, error: '' },
      staff: { athleteId: '', data: null, at: 0, loading: false },
      Date: { now: () => now },
      api: async () => { requests++; if (fail) throw new Error('offline'); return { providers: [] }; }
    });
    vm.runInContext(source.slice(source.indexOf(start), source.indexOf(end)), context);
    const load = callback => panel === 'clinic'
      ? context.ensureLoad('athlete-test', false, callback)
      : context.loadAthlete('athlete-test', callback);
    let renders = 0;
    const rerender = () => { if (++renders < 5) load(rerender); };
    load(rerender);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 1);
    assert.equal(renders, 1);
    assert.equal(context.cache.error, 'offline');
    load(rerender);
    assert.equal(requests, 1, 'gli altri comandi restano utilizzabili durante il cooldown');
    now += 30001;
    load(rerender);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 2, 'un successivo render può ritentare dopo trenta secondi');
    context.cache.at = 0;
    context.cache.error = '';
    fail = false;
    load(rerender);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests, 3);
    assert.ok(context.cache.data);
    assert.equal(context.cache.error, '');
  });
}


test('comunicazioni: errore stabile fino a Riprova, senza richieste automatiche', async () => {
 const source = fs.readFileSync(require.resolve('../extras-comms'), 'utf8');
 let calls = 0;
 const context = vm.createContext({ cache: {}, Date, api: async () => { calls++; throw new Error('503'); } });
 vm.runInContext(source.slice(source.indexOf('  function load('), source.indexOf('  function athleteOptions(')), context);
 const rerender = () => context.load(rerender);
 context.load(rerender); await new Promise(r => setImmediate(r));
 assert.equal(calls, 1); context.load(rerender); assert.equal(calls, 1);
 context.cache.error = ''; context.load(rerender); await new Promise(r => setImmediate(r)); assert.equal(calls, 2);
});
