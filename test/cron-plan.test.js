'use strict';

/* Il giro periodico gira una volta al minuto: il timer del processo fa il
   lavoro e scarica le attività; la sveglia esterna di Render (/readyz) parte
   solo se il timer non ha fatto il giro da sessantacinque secondi, così non
   raddoppia il lavoro; e un giro alla volta vale per timer, sveglia e
   /api/cron/tick. */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');

const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');

test('la sveglia di Render non ripete il giro del timer', function () {
  assert.match(server, /const WORK_TICK_MS = 60 \* 1000;/, 'il timer non gira ogni minuto');
  assert.match(server, /const WAKE_MIN_INTERVAL_MS = 65 \* 1000;/, 'la sveglia parte prima che il timer abbia finito il minuto');
  assert.match(server, /now - lastWorkAt < WAKE_MIN_INTERVAL_MS/, 'la sveglia non guarda l’ultimo giro');
  assert.match(server, /wakeScheduledWork\(\)/, '/readyz deve ancora svegliare il lavoro periodico');
});

test('un giro alla volta fra timer, sveglia e /api/cron/tick', function () {
  assert.match(server, /let workRun = null;/, 'manca la guardia del giro in corso');
  assert.match(server, /if \(workRun\) return workRun;/, 'un secondo giro non aspetta quello in corso');
  assert.match(server, /workRun = scheduledWorkOnce\(options\);/, 'la guardia non avvolge il lavoro');
  assert.match(server, /try \{ return await workRun; \} finally \{ workRun = null; \}/, 'la guardia non si libera alla fine');
  assert.match(server, /async function scheduledWorkOnce\(options\) \{/, 'manca il giro solo');
});
