'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const access = require('../access');
const staff = require('../staff');
const source = fs.readFileSync(require.resolve('../server'), 'utf8').replace(/\r\n/g, '\n');

/* Dal 4.44.32 il coach è un account dello staff: la sua password vive in
   `state.staff`, non più in una credenziale `state.coachPass`. Le funzioni si
   estraggono dal server (la prova misura il codice che gira) con i moduli veri. */
function extract(name, context) {
  const start = source.indexOf('function ' + name + '()');
  assert.ok(start > 0, 'manca ' + name + ' in server.js');
  const end = source.indexOf('\n}\n', start) + 2;
  vm.runInContext(source.slice(start, end), context);
  vm.runInContext(name + '()', context);
}

function boot(state, envPassword, fromEnv) {
  const context = vm.createContext({
    state: state,
    staffBook: staff,
    COACH_USER: 'coach',
    COACH_PASSWORD: envPassword,
    PASSWORD_FROM_ENV: fromEnv !== false,
    makePass: access.makePassword,
    verifyPass: access.verifyPassword,
    revokeAccountSessions: function () { return []; },
    revokeStaffSessions: function () {},
    revokePasskeysFor: function (targets) {
      state.passkeys = (state.passkeys || []).filter(function (row) { return targets.indexOf(row.target) < 0; });
    },
    console: { log: function () {} },
    coachAccount: function () { return staff.find(state, 'coach'); }
  });
  /* `ensureCoachPass` legge la guardia `coachSeededAllowed`: la prova porta nel
     suo contesto le due funzioni, o la guardia non esiste e il test si rompe. */
  extract('coachSeededAllowed', context);
  extract('ensureCoachPass', context);
  return state;
}

/* DAL 4.44.41 `COACH_PASSWORD` crea l'account coach solo su un'installazione
   non ancora configurata, e non lo risuscita se l'amministratore l'ha eliminato.
   La prova verifica la regola vera: quella di prima (sempre) e quella del 4.44.40
   (mai) erano entrambe sbagliate — la prima annullava l'eliminazione, la seconda
   lasciava senza accesso un collaudo nuovo. */
test('COACH_PASSWORD crea l’account coach su un collaudo non configurato', function () {
  const state = boot({}, 'prima-password');
  const row = staff.find(state, 'coach');
  assert.ok(row, 'l’account coach nasce dalla variabile d’ambiente');
  assert.equal(row.role, 'coach');
  assert.equal(row.passwordSetBy, 'env');
  assert.ok(access.verifyPassword('prima-password', row.password));
  assert.equal(state.coachPass, undefined, 'la credenziale a parte non viene più creata');
});

test('su un’installazione configurata l’ambiente non crea account coach', function () {
  const state = { adminPass: Object.assign({}, access.makePassword('scelta-dall-amministratore'), { setBy: 'user' }) };
  boot(state, 'prima-password');
  assert.equal(staff.list(state).length, 0, 'gli accessi li crea l’amministratore, non l’ambiente');
});

test('un accesso eliminato dal pannello non viene ricreato al riavvio', function () {
  const state = { staff: [], removedStaffUsers: ['coach'] };
  boot(state, 'prima-password');
  assert.equal(staff.list(state).length, 0, 'l’eliminazione vale anche dopo il riavvio');
});

test('l’ambiente ruota la password che gestisce, non quella scelta nell’app', function () {
  const state = boot({}, 'prima-password');
  state.passkeys = [{ target: 'coach' }, { target: 'staff:' + staff.find(state, 'coach').id }, { target: 'admin' }];
  boot(state, 'password-ruotata');
  assert.deepEqual(state.passkeys.map(function (row) { return row.target; }), ['admin'],
    'SEC-01: la rotazione da ambiente revoca le passkey del coach');
  let row = staff.find(state, 'coach');
  assert.ok(access.verifyPassword('password-ruotata', row.password), 'l’ambiente allinea la password che gestisce lui');
  row.password = access.makePassword('scelta-nell-app');
  row.passwordSetBy = 'user';
  boot(state, 'altra-password');
  row = staff.find(state, 'coach');
  assert.ok(access.verifyPassword('scelta-nell-app', row.password), 'la scelta nell’app vince sull’ambiente');
});

test('un account coach esistente non viene duplicato al riavvio', function () {
  const state = boot({}, 'prima-password');
  boot(state, 'prima-password');
  assert.equal(staff.list(state).length, 1, 'un solo account coach');
});

test('senza COACH_PASSWORD non si crea nessun account coach', function () {
  /* Installazione nuova: gli account di coach e nutrizionisti li crea
     l'amministratore dal pannello Staff, non il server al primo avvio. */
  const state = boot({ staff: [] }, '', false);
  assert.equal(staff.list(state).length, 0, 'nessun coach pre-creato');
  assert.equal(state.coachPass, undefined);
});

/* L'amministratore resta una credenziale a sé: l'ambiente la inizializza e la
   ruota, mentre una password scelta nell'app resiste al riavvio. */
function bootAdmin(state, envPassword) {
  const context = vm.createContext({
    state: state,
    ADMIN_PASSWORD_ENV: envPassword,
    makePass: access.makePassword,
    verifyPass: access.verifyPassword,
    revokeAccountSessions: function () { return []; },
    revokePasskeysFor: function (targets) {
      state.passkeys = (state.passkeys || []).filter(function (row) { return targets.indexOf(row.target) < 0; });
    },
    console: { log: function () {} }
  });
  extract('ensureAdminPass', context);
  return state;
}

for (const setBy of ['user', 'admin']) {
  test('password dell’amministratore scelta da ' + setBy + ' resiste al riavvio', function () {
    const password = 'password-scelta';
    const state = { adminPass: Object.assign({}, access.makePassword(password), { setBy: setBy }) };
    const result = bootAdmin(state, 'altra-password');
    assert.ok(access.verifyPassword(password, result.adminPass));
    assert.equal(access.verifyPassword('altra-password', result.adminPass), false);
    assert.equal(result.adminPass.setBy, setBy);
  });
}

test('ambiente inizializza archivi nuovi e ruota la password dell’amministratore ancora da ambiente', function () {
  const state = bootAdmin({}, 'prima-password');
  state.passkeys = [{ target: 'admin' }, { target: 'coach' }];
  bootAdmin(state, 'password-ruotata');
  assert.deepEqual(state.passkeys.map(function (row) { return row.target; }), ['coach'],
    'SEC-01: la rotazione da ambiente revoca le passkey admin');
  assert.ok(access.verifyPassword('password-ruotata', state.adminPass));
  assert.equal(state.adminPass.setBy, 'env');
});
