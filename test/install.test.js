'use strict';

/* Installazione sul telefono: la decisione è «si resta PWA», quindi il modo per
   installarla deve stare nell'app. Le regole sono quelle pure di `install.js`; il
   collegamento al browser e il riquadro si controllano sul testo. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const I = require('../install.js');

const read = (name) => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const NOW = Date.parse('2026-12-02T10:00:00Z');
const DAY = 86400000;

test('la piattaforma si legge dal browser: iPhone prima di Mac, Android, iPad', function () {
  assert.equal(I.normalizePlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), 'iphone');
  assert.equal(I.normalizePlatform('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)'), 'ipad');
  assert.equal(I.normalizePlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)'), 'android');
  assert.equal(I.normalizePlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'desktop');
  assert.equal(I.normalizePlatform('Mozilla/5.0 (X11; Linux x86_64)'), 'desktop');
  assert.equal(I.normalizePlatform(''), 'altro');
});

test('il pulsante compare solo quando il browser lo offre davvero', function () {
  const withEvent = I.plan({ prompt: true, platform: 'Mozilla/5.0 (Linux; Android 14)' });
  assert.equal(withEvent.show, true);
  assert.equal(withEvent.kind, 'pulsante');
  assert.equal(withEvent.label, 'Installa l’app');
  /* Android senza evento (Firefox): niente pulsante, ma il riquadro dice quale
     browser installa, invece di sparire con una nota che nessuno legge. */
  const withoutEvent = I.plan({ prompt: false, platform: 'Mozilla/5.0 (Linux; Android 14)' });
  assert.equal(withoutEvent.show, true);
  assert.equal(withoutEvent.kind, 'browser');
  assert.match(withoutEvent.note, /Chrome/);
  assert.equal(withoutEvent.label, '', 'senza evento non si mostra un pulsante');
  const desktop = I.plan({ prompt: false, platform: 'Mozilla/5.0 (X11; Linux)' });
  assert.equal(desktop.kind, 'browser');
  assert.match(desktop.note, /Chrome o Edge/);
  /* Una piattaforma che non si riconosce non inventa istruzioni. */
  assert.equal(I.plan({ prompt: false, platform: 'qualcosa' }).show, false);
});

test('su iPhone e iPad si scrivono i passi di Safari', function () {
  const iphone = I.plan({ prompt: false, platform: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' });
  assert.equal(iphone.show, true);
  assert.equal(iphone.kind, 'istruzioni');
  assert.ok(iphone.steps.indexOf('Scegli «Aggiungi a Home»') >= 0, 'manca il passo di Safari');
  assert.ok(iphone.steps.length >= 3);
  const ipad = I.plan({ prompt: false, platform: 'Macintosh; Intel Mac OS X', touch: 5 });
  assert.equal(ipad.kind, 'istruzioni');
  assert.match(ipad.note, /iPad/);
  assert.match(ipad.note, /Safari/);
});

test('installata non si chiede più; «Non ora» vale trenta giorni', function () {
  const installed = I.plan({ standalone: true, prompt: true, platform: 'Mozilla/5.0 (Linux; Android 14)' });
  assert.equal(installed.show, false);
  assert.equal(installed.kind, 'installata');
  const later = I.plan({ prompt: true, platform: 'Mozilla/5.0 (Linux; Android 14)', dismissedAt: NOW - 3 * DAY, now: NOW });
  assert.equal(later.show, false);
  assert.equal(later.kind, 'rimandata');
  const again = I.plan({ prompt: true, platform: 'Mozilla/5.0 (Linux; Android 14)', dismissedAt: NOW - 31 * DAY, now: NOW });
  assert.equal(again.show, true);
});

test('l’interfaccia ascolta l’evento, mostra il riquadro e carica prima di extras.js', function () {
  const extras = read('extras.js');
  assert.match(extras, /addEventListener\('beforeinstallprompt'/, 'manca l’ascolto dell’evento del browser');
  assert.match(extras, /FCInstall\.plan\(/, 'l’interfaccia non usa il piano puro');
  assert.match(extras, /data-x-install="1"/, 'manca il pulsante dell’installazione');
  assert.match(extras, /data-x-install-later/, 'manca «Non ora»');
  assert.match(extras, /installCard\(\)/, 'il riquadro non entra nel Profilo');
  const html = read('index.html');
  assert.ok(html.includes('install.js?v='), 'index.html non carica install.js');
  /* La versione segue il nome nel tag (`extras.js?v=`), quindi il confronto
     usa il punto interrogativo: con `extras.js"` l'indice sarebbe -1. */
  assert.ok(html.indexOf('install.js') < html.indexOf('src="extras.js?'),
    'install.js deve arrivare prima di extras.js');
  assert.ok(read('sw.js').includes("'/install.js'"), 'install.js non è precaricato dal service worker');
  assert.ok(read('server.js').includes("'/install.js':"), 'il server non serve install.js');
});
