'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const directory = path.join(root, 'data', 'offline-dev');
const credentialsFile = path.join(directory, 'accessi-locali.json');
const port = process.env.FC_OFFLINE_PORT || '18650';
if (!/^\d+$/.test(port) || Number(port) < 1024 || Number(port) > 65535) {
  throw new Error('FC_OFFLINE_PORT deve essere una porta da 1024 a 65535.');
}

fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
try {
  fs.writeFileSync(credentialsFile, JSON.stringify({
    admin: randomBytes(18).toString('base64url'),
    coach: randomBytes(18).toString('base64url'),
    key: randomBytes(32).toString('hex')
  }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const credentials = JSON.parse(fs.readFileSync(credentialsFile, 'utf8'));
if (!credentials.admin || !credentials.coach || !/^[a-f0-9]{64}$/.test(credentials.key || '')) {
  throw new Error('Il file degli accessi locali non è valido: ' + credentialsFile);
}

// L'ambiente parte da zero: chiavi e variabili del cloud non entrano nel server.
const env = {
  NODE_ENV: 'test',
  FC_DISABLE_JOBS: '1',
  FC_LOCAL_ONLY: '1',
  ADMIN_PASSWORD: credentials.admin,
  COACH_PASSWORD: credentials.coach,
  FC_SECRET_KEY: credentials.key,
  DATA_DIR: directory,
  PORT: port
};
for (const name of ['PATH', 'Path', 'SystemRoot', 'ComSpec', 'TEMP', 'TMP', 'PATHEXT', 'TZ']) {
  if (process.env[name]) env[name] = process.env[name];
}

console.log('Fuel Coach locale: http://127.0.0.1:' + port);
console.log('Account admin e coach. Credenziali nel file locale: ' + credentialsFile);
const server = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'inherit' });
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
server.on('exit', code => { process.exitCode = code || 0; });
process.on('SIGINT', () => server.kill());
process.on('SIGTERM', () => server.kill());
