'use strict';

/* F-071: un salvataggio fallito non fa partire il messaggio programmato.
   L'ordine è: notifiche in app + programmazione tolta + archivio salvato, poi
   le copie esterne. Se il salvataggio fallisce la programmazione e le notifiche
   tornano com'erano e non esce niente; al giro dopo parte una volta sola.

   Il comportamento si prova sul sorgente del server: la regola è l'ordine delle
   operazioni, non una modifica in più. La prova HTTP del messaggio programmato
   (`group-message-schedule.test.js`) tiene chiuso il percorso che parte. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

function blockOf(name) {
  const start = server.indexOf('async function ' + name + '(');
  assert.ok(start >= 0, 'manca la funzione ' + name);
  const next = server.indexOf('\nasync function ', start + 10);
  const other = server.indexOf('\nfunction ', start + 10);
  const ends = [next, other].filter(function (at) { return at > start; });
  const end = ends.length ? Math.min.apply(null, ends) : server.length;
  return server.slice(start, end);
}

test('il messaggio programmato salva prima le copie esterne e torna indietro se non salva', function () {
  const run = blockOf('runScheduledGroupMessages');
  const saveAt = run.indexOf('await persist()');
  const deleteAt = run.indexOf('state.scheduledNotifs = beforeList');
  const restoreAt = run.indexOf('state.notifications = beforeNotifs');
  const deliverAt = run.indexOf('await deliverGroupChannels(');
  assert.ok(saveAt > 0, 'il giro delle programmazioni salva l’archivio');
  assert.ok(deliverAt > saveAt, 'le copie esterne partono dopo il salvataggio, non prima');
  assert.ok(deleteAt > saveAt && deleteAt < deliverAt, 'un salvataggio fallito rimette la programmazione');
  assert.ok(restoreAt > saveAt && restoreAt < deliverAt, 'un salvataggio fallito rimette le notifiche in app');
  assert.match(run, /if \(!\(await persist\(\)\)\) \{/,
    'il salvataggio fallito ferma il giro prima delle copie esterne');
  assert.match(run, /if \(!pending\.length\) \{[\s\S]*?await persist\(\);[\s\S]*?\n  \}/,
    'le programmazioni di gruppi spariti si tolgono e si salvano');

  /* Le notifiche in app nascono senza toccare la rete: chi chiama decide
     quando partire con le copie. */
  const deliver = blockOf('deliverGroupChannels');
  assert.match(deliver, /const results = await channels\.deliverMany\(/,
    'le copie escono da deliverGroupChannels');
  assert.doesNotMatch(deliver, /sendNotification\(/, 'le notifiche in app stanno fuori dalle copie esterne');
  assert.match(deliver, /channelsFor: function \(target\) \{ return groupExternalChannels\(target\.athlete, channelsWanted\); \}/,
    'le copie rispettano il canale scelto da ogni persona');
});

test('il messaggio immediato crea le notifiche in app e poi manda le copie', function () {
  const immediate = blockOf('deliverGroupMessage');
  const createdAt = immediate.indexOf('const created = sendNotification(');
  const deliverAt = immediate.indexOf('await deliverGroupChannels(');
  assert.ok(createdAt >= 0, 'le notifiche in app si creano sempre');
  assert.ok(deliverAt > createdAt, 'le copie partono dopo la notifica in app');
});
