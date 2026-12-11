'use strict';
/* La prova del fronte A3: l'archivio si controlla da solo.
   Perché serve: `/api/admin/integrity` è la scheda che dice all'amministratore
   che cosa non torna. Una scheda che elenca sempre zero è una scheda che nessuno
   guarda; una che si porta dietro avvisi inventati è una scheda che si impara a
   ignorare. La prova rompe l'archivio **apposta**, in tre modi veri, e pretende
   che l'elenco li nomini tutti e tre — e che su un archivio sano non ne inventi.

   Nessuna credenziale è condivisa: le password nascono dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

test('HTTP: un archivio rotto apposta si elenca, e uno sano non inventa problemi', { timeout: 90000 }, async t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fuel-integrity-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: crypto.randomBytes(18).toString('hex'),
    ADMIN_PASSWORD: adminPass,
    /* I lavori periodici scriverebbero l'archivio mentre la prova lo rompe, e
       l'archivio della prova resta in chiaro perché la prova lo deve poter
       rompere a mano: nessuna chiave di cifratura nell'ambiente. */
    FC_DISABLE_JOBS: '1',
    FC_SECRET_KEY: '',
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  const file = path.join(directory, 'state.json');
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }

  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 160));
    return answer.body;
  }

  function codesOf(list) {
    return (list.issues || []).map(issue => issue.code);
  }

  await start();
  const admin = is('l’amministratore entra', await request('POST', '/api/login', '', { user: 'admin', pass: adminPass }), 200).token;

  /* ---------------- un archivio sano non inventa problemi ---------------- */
  const healthy = is('l’amministratore legge il controllo', await request('GET', '/api/admin/integrity', admin), 200);
  const none = codesOf(healthy);
  assert.equal(healthy.summary.error, 0,
    'un archivio sano non ha problemi gravi: ' + JSON.stringify(none).slice(0, 300));
  for (const code of ['atleta-senza-accesso', 'giorno-schema-mancante', 'override-pasto-mancante']) {
    assert.ok(!none.includes(code), 'su un archivio sano non compare «' + code + '»');
  }

  /* ---------------- un archivio rotto apposta ---------------- */
  await stop();
  const archive = JSON.parse(fs.readFileSync(file, 'utf8'));
  const withoutAccess = archive.athletes[0];
  const missingScheme = archive.athletes[1];
  const missingMeal = archive.athletes[2];
  assert.ok(archive.auth[withoutAccess.id], 'la prova parte da un accesso che esiste');

  delete archive.auth[withoutAccess.id];
  missingScheme.week[0] = 's_schema_inesistente';
  missingMeal.overrides = Object.assign({}, missingMeal.overrides, {
    [archive.schemes[0].id + '|p_pasto_inesistente']: { items: [] }
  });
  fs.writeFileSync(file, JSON.stringify(archive));

  await start();
  const again = is('l’amministratore rientra sull’archivio riparato all’avvio',
    await request('POST', '/api/login', '', { user: 'admin', pass: adminPass }), 200).token;
  const broken = is('l’amministratore legge il controllo su un archivio rotto',
    await request('GET', '/api/admin/integrity', again), 200);
  const found = codesOf(broken);

  assert.ok(found.includes('atleta-senza-accesso'),
    'l’atleta rimasto senza accesso si elenca: ' + JSON.stringify(found).slice(0, 300));
  assert.ok(found.includes('giorno-schema-mancante'),
    'il giorno che punta a uno schema che non c’è si elenca: ' + JSON.stringify(found).slice(0, 300));
  assert.ok(found.includes('override-pasto-mancante'),
    'la personalizzazione su un pasto rimosso si elenca: ' + JSON.stringify(found).slice(0, 300));
  assert.ok(broken.totalIssues >= 3, 'i tre problemi si contano: ' + broken.totalIssues);
  assert.ok(broken.summary.error >= 2, 'due dei tre sono gravi: ' + JSON.stringify(broken.summary));

  /* La riga non basta: deve dire dove guardare. */
  const day = broken.issues.find(issue => issue.code === 'giorno-schema-mancante');
  assert.equal(day.ref, missingScheme.name + ' → s_schema_inesistente', 'la riga nomina l’atleta e lo schema mancante');
  assert.equal(day.level, 'error', 'un giorno che punta a uno schema che non c’è è un errore');
  const meal = broken.issues.find(issue => issue.code === 'override-pasto-mancante');
  assert.equal(meal.level, 'warn', 'una personalizzazione su un pasto rimosso è un avviso');
});
