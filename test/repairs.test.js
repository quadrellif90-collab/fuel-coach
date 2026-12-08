'use strict';
/* Riparazioni guidate: si vede cosa si può sistemare, si sceglie e si conferma.
   Non si tocca niente senza conferma, e nessun dato buono viene toccato. */

const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../repair.js');

function archive() {
  return {
    athletes: [
      {
        id: 'a1',
        week: ['s1', 's_sparito', null, null, null, null, null],
        attachments: [{ id: 'att1', file: 'referto.pdf' }, { id: 'att2' }]
      },
      { id: 'a2', week: [null, null, null, null, null, null, null], attachments: [] }
    ],
    schemes: [{ id: 's1', name: 'Base', meals: [] }],
    notifications: [
      { id: 'n1', to: 'a1' },
      { id: 'n2', to: 'a_sparito' },
      { id: 'n3', to: 'coach' },
      { id: 'n4', to: 'st_nutri' }
    ],
    staff: [{ id: 'st_nutri', user: 'nutrizione.demo', role: 'nutrizionista' }],
    invites: [{ athleteId: 'a1' }, { athleteId: 'a_sparito' }]
  };
}

test('le notifiche allo staff e al coach non sono orfane', function () {
  /* Una notifica al nutrizionista è legittima: senza l’elenco dei destinatari
     validi la riparazione la cancellava e l’integrità la segnalava come orfana. */
  const s = archive();
  const found = R.plan(s);
  const notifiche = found.findings.filter(function (f) { return f.id === 'notifiche'; })[0];
  assert.equal(notifiche.count, 1, 'solo quella dell’atleta sparito si ripara');
  assert.ok(R.recipients(s).has('st_nutri'));
  assert.ok(R.recipients(s).has('coach'));
  const cleaned = R.apply(s, { ids: ['notifiche'], confirm: true });
  assert.equal(cleaned.counts.notifiche, 1);
  assert.deepEqual(s.notifications.map(function (n) { return n.id; }), ['n1', 'n3', 'n4'],
    'le notifiche di coach e staff restano');
});

test('il piano elenca cosa è rotto e quanto, senza toccare niente', function () {
  const s = archive();
  const before = JSON.stringify(s);
  const found = R.plan(s);
  assert.equal(JSON.stringify(s), before, 'l’anteprima non modifica l’archivio');
  assert.deepEqual(found.findings.map(function (f) { return f.id; }), ['notifiche', 'inviti', 'settimane', 'allegati']);
  assert.deepEqual(found.findings.map(function (f) { return f.count; }), [1, 1, 1, 1]);
  assert.equal(found.total, 4);
  assert.equal(found.fixable, 4);
});

test('si ripara solo quello scelto, e solo con la conferma', function () {
  const s = archive();
  assert.ok(R.apply(s, { ids: ['notifiche'] }).error, 'senza conferma non si fa niente');
  assert.equal(s.notifications.length, 4, 'niente è cambiato');
  const found = R.apply(s, { ids: ['notifiche', 'inviti'], confirm: true });
  assert.deepEqual(found.fixed, ['notifiche', 'inviti']);
  assert.deepEqual(found.counts, { notifiche: 1, inviti: 1 });
  assert.deepEqual(s.notifications.map(function (n) { return n.id; }), ['n1', 'n3', 'n4'],
    'le notifiche del coach e dello staff restano');
  assert.deepEqual(s.invites.map(function (i) { return i.athleteId; }), ['a1']);
  assert.equal(s.athletes[0].week[1], 's_sparito', 'la settimana non scelta resta com’era');
  assert.equal(s.athletes[0].attachments.length, 2, 'gli allegati non scelti restano');
});

test('liberare un giorno non cancella l’atleta e non inventa uno schema', function () {
  const s = archive();
  const found = R.apply(s, { ids: ['settimane', 'allegati'], confirm: true });
  assert.deepEqual(found.counts, { settimane: 1, allegati: 1 });
  assert.equal(s.athletes[0].week[0], 's1', 'lo schema che esiste resta');
  assert.equal(s.athletes[0].week[1], null, 'il giorno resta libero');
  assert.equal(s.athletes[0].attachments.length, 1);
  assert.equal(s.athletes[0].attachments[0].file, 'referto.pdf');
  assert.equal(s.athletes.length, 2, 'nessun atleta viene eliminato');
});

test('senza niente da riparare lo dice invece di fingere', function () {
  const clean = { athletes: [{ id: 'a1', week: [null], attachments: [] }], schemes: [], notifications: [{ id: 'n', to: 'a1' }], invites: [] };
  const empty = R.plan(clean);
  assert.equal(empty.total, 0);
  assert.deepEqual(empty.findings, []);
  assert.ok(R.apply(clean, { ids: ['notifiche'], confirm: true }).error);
  assert.ok(R.apply(archive(), { ids: [], confirm: true }).error);
});
