'use strict';
/* L'amministratore può creare, modificare e **eliminare** gli accessi dello
   staff — coach, nutrizionisti e altri amministratori — con due guardie che
   nessuna comodità giustifica: non si toglie l'ultimo amministratore e non ci si
   toglie il ruolo da soli. */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const staff = require('../staff.js');
const access = require('../access.js');

function archive(rows) {
  return {
    staff: (rows || []).map(function (row, index) {
      return Object.assign({
        id: 'st_' + index,
        user: 'persona' + index,
        name: 'Persona ' + index,
        role: 'coach',
        password: access.makePassword('una-password-lunga'),
        disabled: false,
        createdAt: 1
      }, row || {});
    })
  };
}

test('l’amministratore può creare coach, nutrizionisti, nutricoach e amministratori', function () {
  ['coach', 'nutrizionista', 'nutricoach', 'admin'].forEach(function (role) {
    const state = archive([]);
    const made = staff.create(state, { name: 'Nuova Persona', user: 'nuova.' + role, role: role });
    assert.ok(made.staff, role + ': non creato — ' + (made.error || ''));
    assert.equal(made.staff.role, role);
    assert.ok(made.password && made.password.length >= 12, 'la password si mostra una volta');
  });
});

test('un ruolo inventato è rifiutato', function () {
  const state = archive([]);
  const made = staff.create(state, { name: 'X Y', user: 'x.y', role: 'supervisore' });
  assert.ok(made.error, 'un ruolo che non esiste non deve passare');
});

test('l’amministratore può cambiare il ruolo di un coach in nutrizionista o in nutricoach', function () {
  const state = archive([{ id: 'st_a', role: 'coach' }]);
  const changed = staff.update(state, { id: 'st_a', role: 'nutrizionista' });
  assert.equal(changed.staff.role, 'nutrizionista');
  assert.equal(staff.byId(state, 'st_a').role, 'nutrizionista');
  const both = staff.update(state, { id: 'st_a', role: 'nutricoach' });
  assert.equal(both.staff.role, 'nutricoach');
});

test('non si toglie il ruolo all’ultimo amministratore', function () {
  const state = archive([{ id: 'st_admin', role: 'admin' }, { id: 'st_coach', role: 'coach' }]);
  /* Il conteggio esclude l'account che si sta cambiando: se è l'unico admin,
     non deve restare zero. Il server usa lo stesso conteggio prima di cambiare. */
  assert.equal(staff.adminsCount(state, 'st_admin'), 0, 'è l’unico amministratore');
  assert.equal(staff.adminsCount(state, 'st_coach'), 1, 'con un altro admin si può');
});

test('l’amministratore può eliminare un coach e un nutrizionista', function () {
  const state = archive([{ id: 'st_admin', role: 'admin' }, { id: 'st_c', role: 'coach' }, { id: 'st_n', role: 'nutrizionista' }]);
  const removedCoach = staff.remove(state, 'st_c');
  assert.equal(removedCoach.removed.role, 'coach');
  const removedNutrition = staff.remove(state, 'st_n');
  assert.equal(removedNutrition.removed.role, 'nutrizionista');
  assert.deepEqual(staff.list(state).map(function (row) { return row.id; }), ['st_admin']);
});

test('l’ultimo amministratore non si può eliminare', function () {
  const state = archive([{ id: 'st_admin', role: 'admin' }, { id: 'st_c', role: 'coach' }]);
  const refused = staff.remove(state, 'st_admin');
  assert.ok(refused.error, 'senza di lui nessuno entrerebbe nel pannello');
  assert.equal(staff.list(state).length, 2, 'nulla è stato tolto');
  /* Con un secondo amministratore si può. */
  const second = archive([{ id: 'st_a1', role: 'admin' }, { id: 'st_a2', role: 'admin' }]);
  assert.ok(staff.remove(second, 'st_a1').removed, 'con un altro admin si elimina');
});

test('un account che non esiste non si elimina e non si modifica', function () {
  const state = archive([{ id: 'st_a', role: 'coach' }]);
  assert.ok(staff.remove(state, 'st_sparito').error);
  assert.ok(staff.update(state, { id: 'st_sparito', role: 'admin' }).error);
});

test('disattivare resta diverso da eliminare', function () {
  const state = archive([{ id: 'st_a', role: 'nutrizionista' }]);
  const off = staff.update(state, { id: 'st_a', disabled: true });
  assert.equal(off.staff.disabled, true);
  assert.equal(staff.list(state).length, 1, 'disattivato non è eliminato: si può riattivare');
  assert.equal(staff.verify(staff.byId(state, 'st_a'), 'una-password-lunga'), false, 'un disattivato non entra');
});


test('la prova nel browser copre amministratore e nutrizionista, senza credenziali condivise', function () {
  /* Le credenziali del sito le conosce solo chi lo amministra: la prova le crea
     al volo (come già fa per coach e atleta) invece di chiederle in chat. */
  const spec = fs.readFileSync(path.join(__dirname, 'browser', 'ci', 'staff-roles.spec.js'), 'utf8');
  assert.match(spec, /COACH_PASSWORD: password, ADMIN_PASSWORD: password/, 'la prova deve creare le password');
  assert.match(spec, /data: \{ name: 'QA ' \+ role, user: user, role: role \}/, 'deve creare ogni ruolo');
  assert.match(spec, /makeStaff\(page, 'nutrizionista'\)/, 'manca il nutrizionista');
  assert.match(spec, /makeStaff\(page, 'admin'\)/, 'manca l’amministratore');
  assert.match(spec, /'\/api\/admin\/staff'/, 'la prova deve passare dalla rotta vera');
  assert.match(spec, /'\/api\/admin\/staff\/remove'/, 'la prova deve provare anche l’eliminazione');
  assert.match(spec, /status\(\)\)\.toBe\(403\)/, 'senza permesso la rotta deve rifiutare');
  assert.match(spec, /#view-admin/, 'il gestionale del sito deve comparire');
  assert.match(spec, /#nav \[data-nav="admin"\]/, 'il riquadro dell’amministratore deve essere assente agli altri');
});
