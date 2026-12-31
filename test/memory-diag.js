'use strict';

/* Diagnostica temporanea della prova di memoria: stampa i campioni separati
   (RSS, heap totale/usato, esterna, arrayBuffer) prima e dopo la raccolta dei
   rifiuti, per più giri di lettura e con due impostazioni dell'allocatore. */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');
const MB = 1048576;

function mbMap(usage) {
  const out = {
    rss: usage.rss,
    heapTotal: usage.heapTotal,
    heapUsed: usage.heapUsed,
    external: usage.external,
    arrayBuffers: usage.arrayBuffers
  };
  Object.keys(out).forEach(function (key) { out[key] = Math.round(out[key] / MB * 100) / 100; });
  return out;
}

async function runScenario(label, extraEnv) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-memdiag-'));
  const port = portPick();
  const password = crypto.randomBytes(18).toString('hex');
  let child;
  try {
    child = spawn(process.execPath, ['--jitless', '--expose-gc', '--require', path.join(__dirname, 'gc-hook.js'), 'server.js'], {
      cwd: root,
      env: Object.assign({
        PATH: process.env.PATH, HOME: process.env.HOME, DATA_DIR: dir, PORT: String(port), NODE_ENV: 'test',
        FC_DISABLE_JOBS: '1', COACH_PASSWORD: password, ADMIN_PASSWORD: password,
        FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
        SUPABASE_URL: '', SUPABASE_SERVICE_KEY: ''
      }, extraEnv || {}),
      stdio: ['ignore', 'ignore', 'ignore', 'ipc']
    });
    async function collect() {
      const done = once(child, 'message');
      child.send({ type: 'gc' });
      const [reply] = await done;
      if (!reply || reply.collected !== true) throw new Error('gc non disponibile');
      return { before: mbMap(reply.before), after: mbMap(reply.after) };
    }
    const base = 'http://127.0.0.1:' + port;
    let ready = false;
    for (let i = 0; i < 300; i += 1) {
      try { if (await waitReady(base)) { ready = true; break; } } catch (_) { /* attesa */ }
      if (child.exitCode !== null) break;
      await new Promise(function (resolve) { setTimeout(resolve, 100); });
    }
    if (!ready) throw new Error('server non pronto');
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
      return { status: response.status, body: parsed };
    }
    async function login(user) {
      const r = await request('POST', '/api/login', '', { user: user, pass: password });
      if (r.status !== 200) throw new Error('login ' + user + ' ' + r.status);
      return r.body.token;
    }
    const coach = await login('coach');
    const admin = await login('admin');
    await request('POST', '/api/admin/settings', admin, { rateLimitMax: 2000 });
    const seed = await request('GET', '/api/state', coach);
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
    if (put.status !== 200) throw new Error('PUT ' + put.status);
    let bytes = 0;
    async function readState() {
      const response = await fetch(base + '/api/state', { headers: { Authorization: 'Bearer ' + coach } });
      if (response.status !== 200) throw new Error('state ' + response.status);
      const text = await response.text();
      bytes += Buffer.byteLength(text);
    }
    for (let i = 0; i < 60; i += 1) await readState();
    const baseSample = await collect();
    console.log(JSON.stringify({
      label: label, node: process.version, phase: 'baseline', reads: 0, bytes: bytes,
      before: baseSample.before, after: baseSample.after
    }));
    for (let block = 1; block <= 3; block += 1) {
      for (let i = 0; i < 100; i += 1) {
        await readState();
        if ((i + 1) % 5 === 0) await collect();
      }
      const sample = await collect();
      console.log(JSON.stringify({
        label: label, node: process.version, phase: 'block' + block, reads: block * 100, bytes: bytes,
        before: sample.before, after: sample.after
      }));
    }
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

(async function () {
  await runScenario('default', {});
  await runScenario('malloc_arena_max_2', { MALLOC_ARENA_MAX: '2' });
})().catch(function (error) {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
