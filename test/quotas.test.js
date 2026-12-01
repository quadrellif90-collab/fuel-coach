'use strict';
/* Quote: numero in uso e tetto, con il confine dichiarato — «attenzione»
   all'80%, «pieno» al tetto. I tetti si possono alzare dai parametri. */

const test = require('node:test');
const assert = require('node:assert/strict');
const access = require('../access.js');

function archive(counts) {
  const make = function (n, prefix) {
    return Array.from({ length: n || 0 }, function (_, index) { return { id: prefix + index }; });
  };
  return {
    athletes: make(counts.athletes, 'a_'),
    staff: make(counts.staff, 'st_'),
    foods: make(counts.foods, 'f_'),
    notifications: make(counts.notifications, 'n_'),
    aiProposals: make(counts.proposals, 'ai_').map(function (row) { return Object.assign({ status: 'proposta' }, row); })
  };
}

test('le quote dicono quanto si sta usando di ogni tetto', function () {
  const found = access.quotas(archive({ athletes: 40, staff: 2, foods: 100, notifications: 10, proposals: 1 }), { max: { athletes: 50 } });
  const athletes = found.rows.filter(function (row) { return row.key === 'athletes'; })[0];
  assert.equal(athletes.used, 40);
  assert.equal(athletes.max, 50);
  assert.equal(athletes.percent, 80);
  assert.equal(athletes.state, 'attenzione', 'l’80% è il confine dichiarato');
  assert.equal(found.alarmed, 1);
  assert.equal(found.full, 0);
});

test('al tetto la quota è piena, e un tetto più alto la riporta a posto', function () {
  const atLimit = access.quotas(archive({ athletes: 50 }), { max: { athletes: 50 } });
  const row = atLimit.rows.filter(function (r) { return r.key === 'athletes'; })[0];
  assert.equal(row.state, 'pieno');
  assert.equal(row.percent, 100);
  assert.equal(atLimit.full, 1);
  const raised = access.quotas(archive({ athletes: 50 }), { max: { athletes: 200 } });
  assert.equal(raised.rows.filter(function (r) { return r.key === 'athletes'; })[0].state, 'ok');
  assert.equal(raised.full, 0);
});

test('i tetti hanno un valore dichiarato e le proposte in attesa sono solo quelle aperte', function () {
  const empty = access.quotas({});
  assert.equal(empty.rows.length, 5);
  empty.rows.forEach(function (row) {
    assert.equal(row.max, access.QUOTA_DEFAULTS[row.key]);
    assert.equal(row.used, 0);
    assert.equal(row.state, 'ok');
  });
  const proposals = access.quotas({ aiProposals: [{ status: 'proposta' }, { status: 'approvata' }, { status: 'rifiutata' }] });
  assert.equal(proposals.rows.filter(function (r) { return r.key === 'proposals'; })[0].used, 1, 'le proposte decise non occupano la coda');
});

test('sotto il confine non c’è niente da segnalare, anche con un archivio incompleto', function () {
  const quiet = access.quotas({ athletes: [{ id: 'a1' }], staff: 'niente', foods: null, notifications: undefined });
  assert.equal(quiet.alarmed, 0);
  assert.equal(quiet.rows.filter(function (r) { return r.key === 'staff'; })[0].used, 0);
  assert.equal(access.quotas(null).rows.length, 5);
});
