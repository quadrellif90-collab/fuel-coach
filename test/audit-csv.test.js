'use strict';
/* Il registro esportabile: le stesse righe del pannello in CSV, filtrate per
   persona e azione. Niente formule nel foglio di calcolo e niente segreti. */

const test = require('node:test');
const assert = require('node:assert/strict');
const access = require('../access.js');

const rows = [
  { id: '1', at: Date.parse('2026-11-30T08:00:00Z'), role: 'coach', user: 'coach', action: 'state.patch', target: 'a1', ok: true, meta: { rows: 2 } },
  { id: '2', at: Date.parse('2026-12-01T09:00:00Z'), role: 'admin', user: 'staff:luca', action: 'staff-remove', target: 'st_9', ok: true, meta: { role: 'coach' } },
  { id: '3', at: Date.parse('2026-12-02T10:00:00Z'), role: 'atleta', user: 'a1', action: 'checkin', target: 'a1', ok: false, meta: null }
];

test('l’intestazione è quella attesa e ogni riga è fra virgolette', function () {
  const out = access.auditCsv(rows, {});
  const lines = out.csv.trim().split('\n');
  assert.equal(lines[0], 'data,ruolo,persona,azione,bersaglio,esito,dettagli');
  assert.equal(lines.length, 4);
  assert.equal(out.count, 3);
  assert.equal(out.total, 3);
  assert.match(lines[2], /"staff-remove"/);
  assert.match(lines[3], /"no"/, 'un\'operazione fallita si vede');
});

test('si filtra per persona, per ruolo e per azione', function () {
  assert.equal(access.auditCsv(rows, { who: 'luca' }).count, 1);
  assert.equal(access.auditCsv(rows, { who: 'atleta' }).count, 1, 'anche per ruolo');
  assert.equal(access.auditCsv(rows, { action: 'checkin' }).count, 1);
  assert.equal(access.auditCsv(rows, { from: Date.parse('2026-12-01T00:00:00Z') }).count, 2);
  assert.equal(access.auditCsv(rows, { to: Date.parse('2026-11-30T23:59:59Z') }).count, 1);
});

test('una cella che inizia con «=» non diventa una formula', function () {
  const out = access.auditCsv([{ at: 1, role: 'coach', user: '=HYPERLINK("x")', action: 'login', target: '' }], {});
  const line = out.csv.trim().split('\n')[1];
  assert.match(line, /"'=HYPERLINK\(""x""\)"/, 'il foglio di calcolo non deve eseguirla');
});

test('un registro vuoto produce solo l’intestazione', function () {
  const out = access.auditCsv([], {});
  assert.equal(out.count, 0);
  assert.equal(out.csv.trim(), 'data,ruolo,persona,azione,bersaglio,esito,dettagli');
  assert.equal(access.auditCsv(null, {}).count, 0);
});
