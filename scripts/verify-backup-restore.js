'use strict';
// Prova una copia realmente scaricata, senza connessioni o timer esterni.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const assert = require('node:assert/strict');
(async function () {
  const snapshot = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
  assert.ok(snapshot.schemaVersion && snapshot.athletes.length && snapshot.foods.length, 'snapshot incompleto');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-restore-'));
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify(snapshot), { mode: 0o600 });
  const password = crypto.randomBytes(32).toString('hex');
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { PATH: process.env.PATH, NODE_ENV: 'test', FC_DISABLE_JOBS: '1', PORT: '0', DATA_DIR: dir, COACH_PASSWORD: password, ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = ''; child.stdout.on('data', b => { output += b; }); child.stderr.resume();
  try {
    let port;
    for (let i = 0; i < 100; i++) {
      const m = output.match(/RESTORE_PORT=(\d+)/); if (m) { port = m[1]; break; }
      if (child.exitCode !== null) throw new Error('avvio ripristino fallito');
      await new Promise(r => setTimeout(r, 100));
    }
    assert.ok(port, 'porta ripristino non disponibile');
    const url = 'http://127.0.0.1:' + port;
    for (let i = 0; i < 50; i++) { if ((await fetch(url + '/readyz')).ok) break; await new Promise(r => setTimeout(r, 100)); }
    assert.equal((await fetch(url + '/readyz')).status, 200);
    const local = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8'));
    assert.equal(local.athletes.length, snapshot.athletes.length);
    assert.equal(local.foods.length, snapshot.foods.length);
    assert.ok(Object.values(local.auth).every(row => !row.code && row.password.hash));
    console.log('Ripristino isolato verificato: schema e conteggi conservati, archivio pronto.');
  } finally {
    if (child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(() => { console.error('Verifica ripristino fallita (nessun dato stampato).'); process.exitCode = 1; });
