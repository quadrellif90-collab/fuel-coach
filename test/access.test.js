/* Test dei ruoli, dei permessi e delle impostazioni operative.
   Run: node --test test/access.test.js */
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const access = require('../access.js');

test('ruoli previsti: amministratore, coach, nutrizionista, atleta', function () {
  assert.deepStrictEqual(access.ROLES, ['admin', 'coach', 'nutrizionista', 'atleta']);
});

test('l\'amministratore può tutto', function () {
  ['state:write', 'admin:restore', 'admin:settings', 'admin:export', 'qualsiasi:cosa'].forEach(function (action) {
    assert.strictEqual(access.can('admin', action), true, 'admin deve poter ' + action);
  });
});

test('il coach gestisce piani e atleti ma non l\'amministrazione', function () {
  assert.strictEqual(access.can('coach', 'state:write'), true);
  assert.strictEqual(access.can('coach', 'athletes:write'), true);
  assert.strictEqual(access.can('coach', 'groups:write'), true);
  assert.strictEqual(access.can('coach', 'activities:review'), true);
  assert.strictEqual(access.can('coach', 'admin:settings'), false);
  assert.strictEqual(access.can('coach', 'admin:restore'), false);
  assert.strictEqual(access.can('coach', 'admin:sessions'), false);
  assert.strictEqual(access.can('coach', 'data:reset'), false);
  assert.strictEqual(access.can('coach', 'admin:read'), false);
});

test('l\'atleta non può toccare piani, atleti o amministrazione', function () {
  assert.strictEqual(access.can('atleta', 'state:self'), true);
  assert.strictEqual(access.can('atleta', 'checkin:write'), true);
  assert.strictEqual(access.can('atleta', 'state:write'), false);
  assert.strictEqual(access.can('atleta', 'plans:write'), false);
  assert.strictEqual(access.can('atleta', 'athletes:write'), false);
  assert.strictEqual(access.can('atleta', 'groups:write'), false);
  assert.strictEqual(access.can('atleta', 'activities:review'), false);
  assert.strictEqual(access.can('atleta', 'activities:upload'), true);
  assert.strictEqual(access.can('atleta', 'admin:read'), false);
  assert.strictEqual(access.can('atleta', 'data:reset'), false);
});

test('ruolo sconosciuto non ha permessi', function () {
  assert.strictEqual(access.can('ospite', 'state:read'), false);
  assert.deepStrictEqual(access.permissionsFor('ospite'), []);
});

test('isStaff riconosce coach e amministratore', function () {
  assert.strictEqual(access.isStaff('admin'), true);
  assert.strictEqual(access.isStaff('coach'), true);
  assert.strictEqual(access.isStaff('atleta'), false);
  assert.strictEqual(access.isStaff(null), false);
});

test('permissionsFor restituisce una copia, non la tabella condivisa', function () {
  const list = access.permissionsFor('coach');
  list.push('admin:read');
  assert.strictEqual(access.can('coach', 'admin:read'), false);
});

test('hash e verifica password funzionano e sono salate', function () {
  const a = access.makePassword('password-di-prova');
  const b = access.makePassword('password-di-prova');
  assert.notStrictEqual(a.hash, b.hash, 'due hash della stessa password devono differire');
  assert.strictEqual(access.verifyPassword('password-di-prova', a), true);
  assert.strictEqual(access.verifyPassword('password-sbagliata', a), false);
  assert.strictEqual(access.verifyPassword('', a), false);
  assert.strictEqual(access.verifyPassword('x', null), false);
  assert.strictEqual(access.verifyPassword('x', {}), false);
});

test('generatePassword produce password lunghe e diverse', function () {
  const a = access.generatePassword(16);
  const b = access.generatePassword(16);
  assert.strictEqual(a.length, 16);
  assert.strictEqual(b.length, 16);
  assert.notStrictEqual(a, b);
  assert.match(a, /^[A-Za-z2-9]+$/);
});

test('normalizeSettings applica i valori predefiniti', function () {
  const s = access.normalizeSettings(null);
  assert.strictEqual(s.maintenance, false);
  assert.strictEqual(s.loginMaxFailures, access.DEFAULT_SETTINGS.loginMaxFailures);
  assert.strictEqual(s.allowAthleteSelfPassword, true);
  assert.strictEqual(s.sessionTtlDays, 30);
});

test('normalizeSettings riporta nei limiti i valori fuori scala', function () {
  const s = access.normalizeSettings({ rateLimitMax: 999999, loginMaxFailures: 0, sessionTtlDays: -5 });
  assert.strictEqual(s.rateLimitMax, access.SETTINGS_BOUNDS.rateLimitMax[1]);
  assert.strictEqual(s.loginMaxFailures, access.SETTINGS_BOUNDS.loginMaxFailures[0]);
  assert.strictEqual(s.sessionTtlDays, access.SETTINGS_BOUNDS.sessionTtlDays[0]);
});

test('applySettingsPatch rifiuta i valori fuori limite', function () {
  const res = access.applySettingsPatch(access.DEFAULT_SETTINGS, { rateLimitMax: 5000 });
  assert.strictEqual(res.errors.length, 1);
  assert.strictEqual(res.settings.rateLimitMax, access.DEFAULT_SETTINGS.rateLimitMax);
});

test('applySettingsPatch accetta una modifica legittima', function () {
  const res = access.applySettingsPatch(access.DEFAULT_SETTINGS, { maintenance: true, snapshotIntervalMinutes: 120 });
  assert.deepStrictEqual(res.errors, []);
  assert.strictEqual(res.settings.maintenance, true);
  assert.strictEqual(res.settings.snapshotIntervalMinutes, 120);
});

test('appendAudit aggiunge una voce con i campi attesi e limita la dimensione', function () {
  const state = { audit: [] };
  access.appendAudit(state, { role: 'admin', user: 'admin', action: 'login', ok: true, meta: { qualsiasi: 1 } });
  assert.strictEqual(state.audit.length, 1);
  const entry = state.audit[0];
  assert.strictEqual(entry.role, 'admin');
  assert.strictEqual(entry.action, 'login');
  assert.strictEqual(entry.ok, true);
  assert.ok(entry.at && entry.id);

  for (let i = 0; i < access.AUDIT_CAP + 20; i += 1) {
    access.appendAudit(state, { action: 'prova' });
  }
  assert.strictEqual(state.audit.length, access.AUDIT_CAP);
});

test('appendAudit non conserva i campi non previsti', function () {
  const state = { audit: [] };
  access.appendAudit(state, { action: 'login', password: 'segreta', meta: { password: 'segreta' } });
  const raw = JSON.stringify(state.audit[0]);
  assert.strictEqual(raw.indexOf('segreta'), -1, 'la password non deve finire nel registro');
});


test('il nutrizionista è un ruolo con nutrizione, salute, gruppi e comunicazioni', function () {
  const list = access.permissionsFor('nutrizionista');
  ['plans:write', 'nutrition:presets', 'health:read', 'health:write', 'tests:write', 'shopping:read'].forEach(function (action) {
    assert.ok(list.indexOf(action) >= 0, 'manca ' + action);
  });
  /* Ha anche gruppi e comunicazioni: la separazione riguarda nutrizione contro
     allenamento, non i messaggi. */
  ['groups:read', 'groups:write', 'comms:read', 'comms:write', 'messages:write', 'notify:send'].forEach(function (action) {
    assert.ok(list.indexOf(action) >= 0, 'manca ' + action);
  });
  assert.ok(access.isStaff('nutrizionista'), 'entra nel gestionale');
  assert.ok(!access.isAdmin('nutrizionista'), 'non amministra il sito');
  assert.ok(access.isNutritionist('nutrizionista'), 'decide la nutrizione');
  assert.ok(!access.isCoachRole('nutrizionista'), 'non decide l’allenamento');
});

test('tutti vedono tutto: i permessi di lettura non si tolgono a nessuno', function () {
  const reads = function (list) {
    return list.filter(function (action) { return /:read$/.test(action); });
  };
  ['coach', 'nutrizionista'].forEach(function (role) {
    assert.ok(reads(access.permissionsFor(role)).length > 0, role + ': deve avere letture');
    assert.deepEqual(
      reads(access.effectivePermissions(role, true)),
      reads(access.permissionsFor(role)),
      role + ': le letture non devono cambiare'
    );
  });
  /* L'amministratore ha `*`, che comprende ogni lettura: non si elencano. */
  assert.deepEqual(access.effectivePermissions('admin', true), access.permissionsFor('admin'));
  assert.ok(access.effectivePermissions('admin', true).indexOf('*') >= 0, 'admin conserva il permesso pieno');
});

test('con la separazione accesa il coach non scrive nutrizione né salute, e il resto resta', function () {
  const before = access.permissionsFor('coach');
  const after = access.effectivePermissions('coach', true);
  assert.ok(before.indexOf('plans:write') >= 0, 'senza separazione il coach scrive i piani');
  ['plans:write', 'health:write', 'tests:write'].forEach(function (action) {
    assert.ok(before.indexOf(action) >= 0, 'il coach oggi ha ' + action);
    assert.ok(after.indexOf(action) < 0, 'con la separazione non deve più avere ' + action);
  });
  /* Quello che non riguarda la nutrizione resta: allenamento, atleti, gruppi,
     messaggi, comunicazioni. */
  ['state:write', 'athletes:write', 'activities:review', 'calendar:write', 'groups:write', 'comms:write', 'messages:write'].forEach(function (action) {
    assert.ok(after.indexOf(action) >= 0, 'deve conservare ' + action);
  });
  /* Si toglie solo ciò che il coach aveva davvero fra le scritture di nutrizione. */
  const removed = before.filter(function (action) { return access.NUTRITION_WRITES.indexOf(action) >= 0; });
  assert.equal(after.length, before.length - removed.length, 'si tolgono solo le scritture di nutrizione presenti');
  assert.equal(removed.length, 3, 'coach: piani, salute e test');
});

test('la separazione non toglie niente al nutrizionista e all’amministratore', function () {
  assert.deepStrictEqual(access.effectivePermissions('nutrizionista', true), access.permissionsFor('nutrizionista'));
  assert.deepStrictEqual(access.effectivePermissions('admin', true), access.permissionsFor('admin'));
  assert.deepStrictEqual(access.effectivePermissions('coach', false), access.permissionsFor('coach'));
});
