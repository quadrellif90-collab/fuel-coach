'use strict';

/* La memoria dell'istanza: numero in MB in /opsz e nel pannello Sistema, con
   una soglia dichiarata e l'avviso quando la supera. La prova con 200 atleti
   legge /api/state molte volte e controlla che fra inizio e fine la memoria viva
   non cresca oltre il 5%: heap usato dopo GC, memoria esterna e memoria nativa
   sono misurati e valutati separatamente dal solo RSS, che include la capacità
   heapTotal che V8 può espandere senza trattenere oggetti (falso allarme visto
   sui runner Node 20 il 26 e il 31/12/2026: RSS 103,3→113,2 MB e 88,8→95,2 MB
   con heapUsed stabile). Le ragioni delle soglie e i limiti della misura sono
   in Docs/PROVA-MEMORIA.md; il verdetto e il referto sono in test/memory-probe.js. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');
const readiness = require('../readiness.js');
const S = require('../status.js');
const probe = require('./memory-probe.js');

const root = path.join(__dirname, '..');

function sampleMb(parts) {
  const raw = {};
  ['rss', 'heapTotal', 'heapUsed', 'external', 'arrayBuffers'].forEach(function (key) {
    raw[key] = Math.round((Number(parts[key]) || 0) * probe.MB);
  });
  return raw;
}
function series(parts, count) {
  const out = [];
  for (let i = 0; i < (count || 3); i += 1) out.push(sampleMb(parts));
  return out;
}

test('memoryInfo: RSS e heap in MB, soglia dichiarata e avviso quando la supera', function () {
  const mb = 1048576;
  const under = readiness.memoryInfo({ rss: 80 * mb, heapUsed: 24 * mb });
  assert.equal(under.rssMb, 80);
  assert.equal(under.heapUsedMb, 24);
  assert.equal(under.thresholdMb, readiness.MEMORY_THRESHOLD_MB);
  assert.ok(under.thresholdMb > 0, 'la soglia deve essere dichiarata');
  assert.equal(under.over, false);
  assert.equal(under.warning, '');

  const overRss = readiness.memoryInfo({ rss: (under.thresholdMb + 40) * mb, heapUsed: 30 * mb });
  assert.equal(overRss.over, true);
  assert.match(overRss.warning, /oltre la soglia dichiarata/);
  assert.match(overRss.warning, new RegExp(String(under.thresholdMb) + ' MB'));

  const overHeap = readiness.memoryInfo({ rss: 120 * mb, heapUsed: (under.thresholdMb + 10) * mb });
  assert.equal(overHeap.over, true, 'anche l’heap usato oltre soglia fa scattare l’avviso');

  const row = S.build({ version: 'x', quotas: {}, memory: overRss }, { now: Date.now() })
    .rows.filter(function (item) { return item.key === 'memoria'; })[0];
  assert.equal(row.state, 'attenzione');
  assert.match(row.value, /RSS/);
  assert.match(row.value, /heap/);
  assert.match(row.hint, /oltre la soglia dichiarata/);
});

test('memory-probe separa RSS, heap, memoria esterna e nativa e usa la mediana', function () {
  assert.equal(probe.LIMITS.heapUsedGrowth, 0.05, 'la soglia dello heap resta il 5%');
  assert.equal(probe.LIMITS.externalGrowth, 0.05);
  assert.equal(probe.LIMITS.nativeGrowth, 0.05);
  assert.equal(probe.LIMITS.rssThresholdMb, readiness.MEMORY_THRESHOLD_MB);

  const summary = probe.summarize([
    sampleMb({ rss: 90, heapTotal: 30, heapUsed: 10, external: 2, arrayBuffers: 0.1 }),
    sampleMb({ rss: 130, heapTotal: 30, heapUsed: 10, external: 2, arrayBuffers: 0.1 }),
    sampleMb({ rss: 92, heapTotal: 30, heapUsed: 11, external: 2, arrayBuffers: 0.1 })
  ]);
  assert.equal(summary.count, 3);
  assert.equal(summary.fields.rss.median, Math.round(92 * probe.MB));
  assert.equal(summary.fields.rss.min, Math.round(90 * probe.MB));
  assert.equal(summary.fields.rss.max, Math.round(130 * probe.MB));
  assert.equal(probe.toMb(summary.fields.rss.spread), 40);
  assert.equal(summary.fields.heapUsed.median, Math.round(10 * probe.MB));
  assert.equal(summary.fields.native.median, Math.round((92 - 30 - 2) * probe.MB));
  assert.equal(probe.toMb(summary.maxSpread), 40);
  assert.throws(function () { probe.summarize([]); }, /almeno un campione/);
  assert.throws(function () { probe.normalizeSample({ rss: 1 }); }, /incompleto/);
});

test('riproduce il falso allarme RSS del 26 e 31/12/2026: heapTotal cresce, heapUsed no', function () {
  /* Valori reali del runner Node 20 (log CI): dopo 60 letture di riscaldamento
     e la raccolta dei rifiuti, 100 letture portano heapTotal da 27,89 a 44,14
     MB e il RSS da 88,75 a 94,34 MB (+6,30%): la vecchia regola sul solo RSS
     al 5% falliva, mentre heapUsed ed external erano fermi. */
  const observed = probe.evaluate(
    series({ rss: 88.75, heapTotal: 27.89, heapUsed: 10.5, external: 1.79, arrayBuffers: 0.02 }),
    series({ rss: 94.34, heapTotal: 44.14, heapUsed: 10.52, external: 1.79, arrayBuffers: 0.02 })
  );
  assert.equal(observed.ok, true, probe.formatVerdict(observed));
  assert.equal(observed.failed.length, 0);
  assert.ok(observed.growth.rss > 0.05, 'con la vecchia regola sul solo RSS il campione falliva');
  assert.ok(observed.delta.heapTotal > observed.delta.rss, 'la crescita del RSS è coperta dalla capacità heapTotal');
  assert.match(observed.explanation, /heapTotal/);
  assert.match(probe.formatVerdict(observed), /RSS 88\.75→94\.34 MB/);
  assert.match(probe.formatVerdict(observed), /heapUsed 10\.50→10\.52 MB/);
  assert.match(probe.formatVerdict(observed), /nativo/);

  /* Secondo caso visto in CI (commit 69f4726): RSS 103,3→113,2 MB (+9,58%)
     con heapUsed stabile; anche qui la capacità heapTotal spiega il salto. */
  const second = probe.evaluate(
    series({ rss: 103.3, heapTotal: 29.2, heapUsed: 11.2, external: 1.9, arrayBuffers: 0.05 }),
    series({ rss: 113.2, heapTotal: 45.1, heapUsed: 11.22, external: 1.9, arrayBuffers: 0.05 })
  );
  assert.equal(second.ok, true, probe.formatVerdict(second));
  assert.ok(second.growth.rss > 0.05);
  assert.match(second.explanation, /heapTotal/);
});

test('una regressione vera di heap, memoria esterna o nativa fallisce ancora', function () {
  const base = series({ rss: 95, heapTotal: 30, heapUsed: 11, external: 2, arrayBuffers: 0.1 });
  const heapLeak = probe.evaluate(base, series({ rss: 95.2, heapTotal: 30.2, heapUsed: 12.5, external: 2, arrayBuffers: 0.1 }));
  assert.equal(heapLeak.ok, false);
  assert.deepEqual(heapLeak.failed, ['heapUsed']);
  assert.match(probe.formatVerdict(heapLeak), /FALLITO/);

  const externalLeak = probe.evaluate(base, series({ rss: 101, heapTotal: 30, heapUsed: 11, external: 6, arrayBuffers: 4 }));
  assert.equal(externalLeak.ok, false);
  assert.ok(externalLeak.failed.indexOf('external') >= 0);
  assert.equal(externalLeak.failed.indexOf('heapUsed'), -1);

  const nativeLeak = probe.evaluate(base, series({ rss: 106, heapTotal: 30, heapUsed: 11, external: 2, arrayBuffers: 0.1 }));
  assert.equal(nativeLeak.ok, false);
  assert.deepEqual(nativeLeak.failed, ['native']);

  const overThreshold = probe.evaluate(
    series({ rss: 260, heapTotal: 30, heapUsed: 11, external: 2, arrayBuffers: 0.1 }),
    series({ rss: 260, heapTotal: 30, heapUsed: 11, external: 2, arrayBuffers: 0.1 })
  );
  assert.equal(overThreshold.ok, false);
  assert.deepEqual(overThreshold.failed, ['rssThreshold']);
});

test('la mediana assorbe la variabilità tra esecuzioni; un aumento costante resta un guasto', function () {
  const noisyBase = [
    sampleMb({ rss: 88, heapTotal: 28, heapUsed: 10.5, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 118, heapTotal: 58, heapUsed: 10.7, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 89, heapTotal: 29, heapUsed: 10.5, external: 1.8, arrayBuffers: 0.05 })
  ];
  const noisyAfter = [
    sampleMb({ rss: 90, heapTotal: 29, heapUsed: 10.6, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 121, heapTotal: 61, heapUsed: 10.8, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 91, heapTotal: 30, heapUsed: 10.6, external: 1.8, arrayBuffers: 0.05 })
  ];
  const noisy = probe.evaluate(noisyBase, noisyAfter);
  assert.equal(noisy.ok, true, probe.formatVerdict(noisy));
  assert.ok(probe.toMb(noisy.baseline.maxSpread) > 20, 'la dispersione resta visibile nel referto');

  const leakAfter = [
    sampleMb({ rss: 90, heapTotal: 29, heapUsed: 13.5, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 121, heapTotal: 61, heapUsed: 13.7, external: 1.8, arrayBuffers: 0.05 }),
    sampleMb({ rss: 91, heapTotal: 30, heapUsed: 13.5, external: 1.8, arrayBuffers: 0.05 })
  ];
  const leak = probe.evaluate(noisyBase, leakAfter);
  assert.equal(leak.ok, false);
  assert.ok(leak.failed.indexOf('heapUsed') >= 0);
});

test('200 atleti e molti giri di /api/state: la memoria viva non cresce oltre il 5%', { timeout: 120000 }, async function (t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-memory-'));
  const port = portPick();
  const password = crypto.randomBytes(18).toString('hex');
  let child;
  t.after(async function () {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  /* Il server di prova parte senza JIT e con --expose-gc: il codice compilato
     al volo e i rifiuti delle risposte non sono memoria trattenuta dal
     servizio, e la misura deve dire proprio se il server cresce. Il gancio
     gc-hook.js restituisce la fotografia completa prima e dopo la raccolta. */
  child = spawn(process.execPath, ['--jitless', '--expose-gc', '--require', path.join(__dirname, 'gc-hook.js'), 'server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
      SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
    },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc']
  });
  async function collect() {
    const done = once(child, 'message');
    child.send({ type: 'gc' });
    const [reply] = await done;
    assert.equal(reply && reply.type, 'gc-done', 'il gancio GC deve rispondere');
    assert.equal(reply.collected, true, 'la raccolta dei rifiuti deve essere disponibile');
    assert.ok(reply.before && reply.after, 'il gancio GC deve restituire i campioni prima e dopo');
    assert.ok(reply.after.heapUsed <= reply.before.heapUsed + 0.25 * probe.MB,
      'la raccolta dei rifiuti non deve aumentare l’heap usato oltre il rumore');
    return reply;
  }
  async function settled(count) {
    const samples = [];
    const drops = [];
    for (let i = 0; i < count; i += 1) {
      const reply = await collect();
      samples.push(reply.after);
      drops.push({ before: reply.before.heapUsed, after: reply.after.heapUsed });
    }
    return { samples: samples, drops: drops };
  }
  const base = 'http://127.0.0.1:' + port;
  let ready = false;
  for (let i = 0; i < 300; i += 1) {
    try { if (await waitReady(base)) { ready = true; break; } } catch (_) { /* attesa */ }
    if (child.exitCode !== null) break;
    await new Promise(function (resolve) { setTimeout(resolve, 100); });
  }
  assert.ok(ready, 'server non pronto');

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method: method,
      headers: {
        'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    let parsed = {};
    try { parsed = text ? JSON.parse(text) : {}; } catch (_) { parsed = {}; }
    return { status: response.status, headers: response.headers, body: parsed };
  }
  async function login(user) {
    const r = await request('POST', '/api/login', '', { user: user, pass: password });
    assert.equal(r.status, 200, 'login ' + user);
    return r.body.token;
  }
  const coach = await login('coach');
  const admin = await login('admin');
  /* Molti giri di lettura in pochi secondi: il tetto API si alza per la prova
     (resta dentro i limiti ammessi dal pannello). */
  const limits = await request('POST', '/api/admin/settings', admin, { rateLimitMax: 2000 });
  assert.equal(limits.status, 200, 'tetto API alzato per la prova');

  /* 200 atleti: clona il primo atleta del seed con id e nome propri. */
  const seed = await request('GET', '/api/state', coach);
  assert.equal(seed.status, 200);
  const many = JSON.parse(JSON.stringify(seed.body));
  const template = many.athletes[0];
  many.athletes = [];
  for (let i = 0; i < 200; i += 1) {
    const copy = JSON.parse(JSON.stringify(template));
    copy.id = 'a_mem_' + i;
    copy.name = 'Memoria ' + i;
    many.athletes.push(copy);
  }
  const put = await request('PUT', '/api/state', coach, many);
  assert.equal(put.status, 200, 'PUT con 200 atleti');
  assert.equal(put.body.athletes.length, 200, 'l’archivio ha i 200 atleti');

  /* Giri di riscaldamento: il primo giro alloca heap e buffer, e i primi giri
     fanno compilare al motore i percorsi caldi. Sono costi una volta sola, non
     crescita del servizio: la misura parte quando il ritmo è quello vero. */
  const WARM_ROUNDS = 60;
  for (let i = 0; i < WARM_ROUNDS; i += 1) {
    const warm = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coach } });
    assert.equal(warm.status, 200);
    await warm.text();
  }

  const system = await request('GET', '/api/admin/system', admin);
  assert.equal(system.status, 200);
  const memoryRow = system.body.rows.filter(function (row) { return row.key === 'memoria'; })[0];
  assert.ok(memoryRow, 'il pannello Sistema deve avere la riga della memoria');
  assert.match(memoryRow.value, /RSS \d+(?:\.\d+)? MB · heap \d+(?:\.\d+)? MB/);
  assert.match(memoryRow.hint, /256 MB/);
  assert.equal(system.body.memory.thresholdMb, readiness.MEMORY_THRESHOLD_MB);

  const opsBefore = (await request('GET', '/opsz', '')).body.memory;
  assert.ok(opsBefore && Number.isFinite(opsBefore.rssMb) && Number.isFinite(opsBefore.heapUsedMb), '/opsz mostra la memoria');
  assert.ok(opsBefore.rssMb >= opsBefore.heapUsedMb, 'RSS e heap sono misure distinte');
  assert.equal(opsBefore.thresholdMb, readiness.MEMORY_THRESHOLD_MB);
  assert.equal(opsBefore.over, false);
  assert.equal(opsBefore.warning, '');

  /* Basale: tre campioni dopo la raccolta completa dei rifiuti; la mediana
     assorbe la variabilità dell'allocatore e del GC fra un campione e l'altro. */
  const baseline = await settled(3);

  const READ_ROUNDS = 100;
  const checkpoints = [];
  let lastBody = '';
  for (let i = 0; i < READ_ROUNDS; i += 1) {
    const response = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coach } });
    assert.equal(response.status, 200);
    lastBody = await response.text();
    /* La raccolta periodica misura la memoria viva: i rifiuti delle risposte
       appena inviate non sono una crescita del servizio. */
    if ((i + 1) % 5 === 0) {
      const reply = await collect();
      if ((i + 1) % 25 === 0) checkpoints.push({ reads: i + 1, sample: reply.after });
    }
  }
  assert.equal(JSON.parse(lastBody).athletes.length, 200, 'ogni lettura restituisce i 200 atleti');

  const after = await settled(3);
  const verdict = probe.evaluate(baseline.samples, after.samples);
  const opsAfter = (await request('GET', '/opsz', '')).body.memory;
  assert.ok(opsAfter && Number.isFinite(opsAfter.heapUsedMb) && Number.isFinite(opsAfter.rssMb), '/opsz risponde ancora con la memoria');
  assert.ok(opsAfter.rssMb >= opsAfter.heapUsedMb, 'RSS e heap restano misure distinte');
  assert.equal(opsAfter.thresholdMb, readiness.MEMORY_THRESHOLD_MB);
  assert.equal(opsAfter.over, false);

  const gcDrop = baseline.drops[0];
  const gcText = 'GC iniziale: heapUsed ' + probe.toMb(gcDrop.before) + '→' + probe.toMb(gcDrop.after) + ' MB';
  const checkpointText = checkpoints.map(function (row) {
    return 'tappa ' + row.reads + ': heapUsed ' + probe.toMb(row.sample.heapUsed) +
      ' MB, RSS ' + probe.toMb(row.sample.rss) + ' MB, heapTotal ' + probe.toMb(row.sample.heapTotal) + ' MB';
  }).join('; ');
  const report = probe.formatVerdict(verdict) + ' · ' + gcText + ' · ' + checkpointText;
  t.diagnostic(report);
  assert.ok(verdict.ok, report);
});
