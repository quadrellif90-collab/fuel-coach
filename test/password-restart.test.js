'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const access = require('../access');
const source = fs.readFileSync(require.resolve('../server'), 'utf8');
function boot(state, envPassword) {
  const context = vm.createContext({ revokeAccountSessions: () => [], state, PASSWORD_FROM_ENV: true,
    COACH_PASSWORD: envPassword, ADMIN_PASSWORD_ENV: envPassword,
    COACH_USER: 'coach', ADMIN_USER: 'admin', console: { log() {} },
    sessions: new Map(), access, makePass: access.makePassword,
    verifyPass: access.verifyPassword,
    initialCoachPass() { return { ...access.makePassword(envPassword), setBy: 'env' }; }
  });
  for (const name of ['ensureCoachPass', 'ensureAdminPass']) {
    const start = source.indexOf('function ' + name + '()');
    const end = source.indexOf('\n}\n', start) + 2;
    vm.runInContext(source.slice(start, end), context);
    vm.runInContext(name + '()', context);
  }
  return context.state;
}
for (const setBy of ['user', 'admin']) {
  test('password scelte da ' + setBy + ' resistono a riavvio e ambiente diverso', () => {
    const password = 'chosen-test-password';
    const state = JSON.parse(JSON.stringify({
      coachPass: { ...access.makePassword(password), setBy },
      adminPass: { ...access.makePassword(password), setBy }
    }));
    const result = boot(state, 'different-env-password');
    for (const record of [result.coachPass, result.adminPass]) {
      assert.ok(access.verifyPassword(password, record));
      assert.equal(access.verifyPassword('different-env-password', record), false);
      assert.equal(record.setBy, setBy);
    }
  });
}
test('ambiente inizializza archivi nuovi e ruota credenziali ancora da ambiente', () => {
  const state = boot({}, 'first-env-password');
  boot(state, 'rotated-env-password');
  for (const record of [state.coachPass, state.adminPass]) {
    assert.ok(access.verifyPassword('rotated-env-password', record));
    assert.equal(record.setBy, 'env');
  }
});
