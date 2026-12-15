'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const access = require('../access.js');
const privacy = require('../privacy.js');
const connections = require('../routes/connections.js');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('SEC-12 audit: fallimento marcato, retention e cap', () => {
  const state = { audit: [{ at: Date.now() - access.AUDIT_RETENTION_MS - 1000, action: 'old' }] };
  const item = access.appendAudit(state, { role: 'sistema', user: 'qa', action: 'login', ok: false, meta: { password: 'x', reason: 'bad' } });
  assert.equal(item.ok, false);
  assert.equal(state.audit.length, 1, 'evento oltre retention rimosso');
  assert.ok(!JSON.stringify(item).includes('"x"'));
  assert.ok(access.AUDIT_CAP >= 5000);
});

test('SEC-08 connessioni: solo proprietario/admin/atleta opera', () => {
  const athlete = { id: 'a1', coachId: 'st_coach' };
  assert.equal(connections.canOperateConnection({ role: 'atleta', selfId: 'a1', sess: {} }, athlete), true);
  assert.equal(connections.canOperateConnection({ role: 'atleta', selfId: 'a2', sess: {} }, athlete), false);
  assert.equal(connections.canOperateConnection({ role: 'coach', sess: { staffId: 'st_coach' } }, athlete), true);
  assert.equal(connections.canOperateConnection({ role: 'coach', sess: { staffId: 'st_altro' } }, athlete), false);
  assert.equal(connections.canOperateConnection({ role: 'nutrizionista', sess: { staffId: 'st_coach' } }, athlete), false);
  assert.equal(connections.canOperateConnection({ role: 'admin', sess: {} }, athlete), true);
  const src = read('routes/connections.js');
  assert.match(src, /athlete-consent-required/);
  assert.match(src, /by: 'atleta:' \+ athlete\.id/);
});

test('SEC-09/10/11 server: email nota, export riauth/minimizzato, Intervals sigillata', () => {
  const server = read('server.js');
  assert.match(server, /recipient-not-known/);
  assert.match(server, /emailSendLog/);
  assert.match(server, /function minimizedAdminCopy/);
  assert.match(server, /adminReauthenticated\(req, sess\)/);
  assert.match(server, /exportIntegrity/);
  assert.match(server, /sealedApiKey: secretsBook\.seal\(apiKey/);
  assert.doesNotMatch(server, /integrations\.intervals = \{ apiKey:/);
  assert.doesNotMatch(server, /integration\.accessToken = accessToken/);
});

test('SEC-10/11 export atleta senza segreti integrazioni', () => {
  const out = privacy.athleteExport({ athletes: [] }, {
    id: 'a1', name: 'QA',
    integrations: { intervals: { apiKey: 'plain', sealedApiKey: 'sealed', connected: true } },
    nutrition: { edamam: { sealed: 'sealed' } },
    contact: { email: 'qa@example.test', linkCode: '123456' },
    oauth1: { x: 'secret' }
  }, { now: Date.now() });
  const raw = JSON.stringify(out);
  assert.ok(!raw.includes('plain'));
  assert.ok(!raw.includes('sealed'));
  assert.ok(!raw.includes('123456'));
  assert.equal(out.profile.integrations.intervals.connected, true);
});
