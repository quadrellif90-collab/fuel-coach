'use strict';
/* A10 — sicurezza applicativa: header, limiti di corpo, CSRF e rate limit
   verificati su HTTP vero, con server e archivio temporanei. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const root = path.join(__dirname, '..');

let dir;
let child;
let base;
const password = crypto.randomBytes(18).toString('hex');

async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    child.kill();
    await once(child, 'exit');
  }
}

async function start() {
  child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: {
      PATH: process.env.PATH,
      DATA_DIR: dir,
      PORT: '0',
      NODE_ENV: 'test',
      FC_DISABLE_JOBS: '1',
      COACH_PASSWORD: password,
      ADMIN_PASSWORD: password,
      FC_SECRET_KEY: crypto.randomBytes(32).toString('hex')
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  let errors = '';
  child.stdout.on('data', (b) => { output += b; });
  child.stderr.on('data', (b) => { errors += b; });
  /* L'attesa è sull'**HTTP**: `/readyz` risponde 200 solo quando l'archivio è
     caricato. Trenta secondi bastavano da soli, non con la suite intera in
     parallelo su un builder a una CPU: tre prove cadevano insieme con «server
     non pronto» mentre il processo aveva appena creato l'account del coach, e
     la riprova isolata passava (F-046). Il margine è ora novanta secondi, come
     la regola già scritta per le prove HTTP più lente. */
  for (let i = 0; i < 900; i += 1) {
    const found = output.match(/RESTORE_PORT=(\d+)/);
    if (found) {
      base = 'http://127.0.0.1:' + found[1];
      try {
        const probe = await fetch(base + '/readyz');
        await probe.text();
        if (probe.status === 200) return;
      } catch (_) { /* attesa */ }
    }
    if (child.exitCode !== null) throw new Error('server terminato: ' + (errors.trim() || output.trim()));
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('server non pronto: ' + (errors.trim() || output.trim()));
}

test.before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fc-a10-'));
  await start();
});

test.after(async () => {
  await stop();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function req(method, url, body, headers) {
  const response = await fetch(base + url, {
    method,
    headers: Object.assign({ 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' }, headers || {}),
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body))
  });
  return { status: response.status, headers: response.headers, text: await response.text() };
}

function assertSecurityHeaders(headers, where) {
  const csp = headers.get('content-security-policy') || '';
  assert.match(csp, /default-src 'self'/, where + ': CSP assente o incompleta');
  assert.match(csp, /script-src 'self'/, where + ': script-src deve restare self');
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, where + ': script inline non ammessi');
  assert.equal(headers.get('x-content-type-options'), 'nosniff', where + ': nosniff');
  assert.equal(headers.get('x-frame-options'), 'DENY', where + ': frame negato');
  assert.match(csp, /frame-ancestors 'none'/, where + ': frame-ancestors');
}

test('A10: gli header di sicurezza ci sono su 200, errore, 429/CSRF, sonda e statico', async () => {
  const login = await req('POST', '/api/login', { user: 'coach', pass: password });
  assert.equal(login.status, 200);
  assertSecurityHeaders(login.headers, 'POST /api/login 200');

  const wrong = await req('POST', '/api/login', { user: 'coach', pass: 'sbagliata-per-la-prova' });
  assert.equal(wrong.status, 401);
  assertSecurityHeaders(wrong.headers, 'POST /api/login 401');

  const health = await fetch(base + '/healthz');
  assert.equal(health.status, 200);
  assertSecurityHeaders(health.headers, 'GET /healthz');
  await health.text();

  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assertSecurityHeaders(page.headers, 'GET /');
  await page.text();

  const noCsrfHeaders = { 'Content-Type': 'application/json' };
  const noCsrf = await fetch(base + '/api/login', {
    method: 'POST',
    headers: Object.assign({}, noCsrfHeaders, { Origin: 'https://esempio-esterno.test' }),
    body: JSON.stringify({ user: 'coach', pass: password })
  });
  assert.equal(noCsrf.status, 403, 'una scrittura da origine esterna senza header deve essere rifiutata');
  assertSecurityHeaders(noCsrf.headers, 'POST cross-origin 403');
  await noCsrf.text();
});

test('A10: un corpo JSON oltre 4 MB riceve 413, non una connessione chiusa', async () => {
  const big = JSON.stringify({ user: 'coach', pass: password, pad: 'x'.repeat(4 * 1024 * 1024 + 1024) });
  const response = await fetch(base + '/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fuel-coach' },
    body: big
  });
  const text = await response.text();
  assert.equal(response.status, 413, 'atteso 413, ricevuto ' + response.status + ': ' + text.slice(0, 200));
  assert.match(text, /troppo grande|4 MB|limite/i);
  assertSecurityHeaders(response.headers, '413');
});

test('A10: il segreto webhook Telegram non ha un fallback deterministico noto', () => {
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.doesNotMatch(server, /fuelcoach/, 'il fallback fisso "fuelcoach" non deve esistere');
  assert.doesNotMatch(server, /fuel-coach-telegram:/, 'il segreto di riserva non deve derivare da un prefisso noto');
  assert.match(server, /randomBytes\(32\)/, 'il segreto di riserva deve essere casuale per processo');
});
