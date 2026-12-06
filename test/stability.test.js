'use strict';
/* I controlli che fanno stare in piedi il servizio: la copia locale, il
   ripristino nella build e l'allarme sugli errori degli utenti. Sono controlli
   sul testo dei sorgenti, così una modifica futura non li toglie per sbaglio. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');

test('gli script versionati si conservano, pagina, manifest e service worker no', function () {
  const server = read('server.js');
  assert.match(server, /const immutable = \/\\\.js\$\/i\.test\(entry\[0\]\) && pathname !== '\/sw\.js'/,
    'solo gli script (con ?v=) possono essere immutabili, ma sw.js è un .js senza ?v=');
  assert.match(server, /'Cache-Control': immutable \? 'public, max-age=31536000, immutable' : 'no-store'/,
    'la pagina e il service worker devono restare no-store');
  assert.doesNotMatch(server, /require\('zlib'\)/, 'zlib non si usa: va tolto, non importato');
});

test('la prova di ripristino gira nella build senza un file passato a mano', function () {
  const dockerfile = read('Dockerfile');
  assert.match(dockerfile, /node scripts\/verify-backup-restore\.js/, 'la build deve eseguire la prova di ripristino');
  const script = read('scripts/verify-backup-restore.js');
  assert.match(script, /seed\.buildDefaultAthletes\(\)/, 'senza file la copia si costruisce dai dati dimostrativi');
  assert.match(script, /RESTORE_PORT=/, 'la prova aspetta la porta che il server stampa');
  assert.match(script, /\/readyz/, 'la prova deve aspettare che l\'archivio sia pronto');
});

test('l’allarme sugli errori degli utenti parte solo quando crescono', function () {
  const server = read('server.js');
  const start = server.indexOf('function runClientErrorAlert(now) {');
  const end = server.indexOf('/* ---------------- sincronizzazione periodica', start);
  const block = server.slice(start, end > start ? end : start + 3000);
  assert.ok(block.length > 200, 'blocco dell’allarme non trovato');
  assert.match(block, /CLIENT_ALERT_STEP = 20/, 'la soglia è di venti errori nuovi');
  assert.match(block, /CLIENT_ALERT_WINDOW_MS = 6 \* 3600 \* 1000/, 'al massimo un avviso ogni sei ore');
  assert.match(block, /clientErrorsBook\.summary\(state\.clientErrors\)/, 'i conteggi sono quelli del pannello');
  assert.match(block, /pushNotificationTo\('client-errors'/, 'l’avviso arriva nell’app');
  assert.match(block, /channels\.deliver\(coachContact\(\)/, 'i canali esterni arrivano solo se accesi');
  assert.match(server, /const clientAlert = runClientErrorAlert\(now\);/, 'il lavoro periodico deve chiamarlo');
  assert.match(server, /clientAlert: clientAlert/, 'il giro deve dire l’esito');
});
