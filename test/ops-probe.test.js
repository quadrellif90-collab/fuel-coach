'use strict';
/* `/opsz` non deve dipendere dalla sveglia esterna di GitHub: il lavoro
   periodico gira nel processo, e la copia di ripristino nell'archivio è una
   seconda protezione accanto all'artefatto cifrato fuori sede. */
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto'), net = require('node:net');
const { spawn } = require('node:child_process'), { once } = require('node:events');

function freePort() {
  return new Promise(function (resolve, reject) {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', function () {
      const port = probe.address().port;
      probe.close(function () { resolve(port); });
    });
  });
}

test('HTTP sonde: /opsz usa il lavoro periodico interno e la copia di ripristino', { timeout: 30000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-ops-'));
  const pass = crypto.randomBytes(18).toString('hex');
  const token = crypto.randomBytes(20).toString('hex');
  const port = await freePort();
  const env = {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    PORT: String(port),
    DATA_DIR: dir,
    COACH_PASSWORD: pass,
    ADMIN_PASSWORD: pass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    BACKUP_TOKEN: token,
    CRON_SECRET: token
  };
  let child;
  t.after(async () => {
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let output = '';
  child = spawn(process.execPath, ['server.js'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (b) => { output += b; });
  child.stderr.on('data', (b) => { output += b; });

  const base = 'http://127.0.0.1:' + port;
  const get = async (url) => {
    const r = await fetch(base + url);
    return { status: r.status, body: await r.json() };
  };
  let ready = null;
  for (let i = 0; i < 200; i += 1) {
    try {
      const r = await get('/readyz');
      if (r.status === 200) { ready = r; break; }
    } catch (e) { /* il server sta ancora ascoltando */ }
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.ok(ready, 'il server non è diventato pronto: ' + output.slice(-500));
  assert.equal(ready.body.ready, true);

  /* Nessuna chiamata a /api/cron/tick: il cron deve risultare fresco grazie al
     lavoro periodico del processo. */
  const first = await get('/opsz');
  assert.equal(first.body.cron, true, 'il lavoro periodico interno deve soddisfare il cron');
  assert.equal(first.body.backup, false, 'nessuna ricevuta di backup ancora');
  assert.equal(first.body.snapshot, false, 'archivio su file: nessuna copia remota');
  assert.equal(first.status, 503, 'senza alcuna copia recente la sonda resta in allarme');

  const receipt = await fetch(base + '/api/ops/backup-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach', 'x-backup-token': token },
    body: '{}'
  });
  assert.equal(receipt.status, 200);

  const after = await get('/opsz');
  assert.equal(after.status, 200);
  assert.deepEqual(Object.keys(after.body).sort(), ['backup', 'cron', 'ok', 'ready', 'snapshot']);
  assert.equal(after.body.ok, true);
  assert.equal(after.body.backup, true);
  assert.equal(after.body.cron, true);
});
