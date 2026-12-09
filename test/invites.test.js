'use strict';

const test = require('node:test');
const assert = require('node:assert');
const invites = require('../invites.js');

const NOW = Date.UTC(2026, 0, 15, 10, 0, 0);

test('generateToken produce token diversi e adatti a un URL', function () {
  const a = invites.generateToken();
  const b = invites.generateToken();
  assert.notStrictEqual(a, b);
  assert.ok(a.length >= 40);
  assert.match(a, /^[A-Za-z0-9_-]+$/);
});

test('hashToken è stabile, non reversibile e legata al prefisso', function () {
  const token = 'abc123';
  const h1 = invites.hashToken(token);
  const h2 = invites.hashToken(token);
  assert.strictEqual(h1, h2);
  assert.strictEqual(h1.length, 64);
  assert.notStrictEqual(h1, invites.hashToken('abc124'));
  assert.notStrictEqual(h1, invites.hashToken(''));
  assert.ok(h1.indexOf(token) === -1);
});

test('createInvite restituisce l\'impronta, non il token', function () {
  const made = invites.createInvite({ athleteId: 'a_1', createdBy: 'coach', now: NOW });
  assert.ok(made.token);
  assert.strictEqual(made.invite.athleteId, 'a_1');
  assert.strictEqual(made.invite.tokenHash, invites.hashToken(made.token));
  assert.strictEqual(made.invite.usedAt, 0);
  assert.strictEqual(made.invite.revokedAt, 0);
  assert.strictEqual(made.invite.expiresAt, NOW + 72 * 3600 * 1000);
  assert.strictEqual(made.invite.createdBy, 'coach');
});

test('createInvite limita la durata e riconosce l\'amministratore', function () {
  const longOne = invites.createInvite({ athleteId: 'a_1', hours: 10000, now: NOW });
  assert.strictEqual(longOne.invite.expiresAt, NOW + invites.MAX_TTL_HOURS * 3600 * 1000);
  const zero = invites.createInvite({ athleteId: 'a_1', hours: 0, now: NOW });
  assert.ok(zero.invite.expiresAt > NOW);
  const byAdmin = invites.createInvite({ athleteId: 'a_1', createdBy: 'admin', now: NOW });
  assert.strictEqual(byAdmin.invite.createdBy, 'admin');
});

test('statusOf segue il ciclo di vita', function () {
  const made = invites.createInvite({ athleteId: 'a_1', now: NOW });
  const invite = made.invite;
  assert.strictEqual(invites.statusOf(invite, NOW), 'valid');
  assert.strictEqual(invites.statusOf(invite, invite.expiresAt + 1), 'expired');
  assert.strictEqual(invites.statusOf(null, NOW), 'not-found');

  const used = Object.assign({}, invite, { usedAt: NOW + 1000 });
  assert.strictEqual(invites.statusOf(used, NOW + 2000), 'used');

  const revoked = Object.assign({}, invite, { revokedAt: NOW + 1000 });
  assert.strictEqual(invites.statusOf(revoked, NOW + 2000), 'revoked');
});

test('findByToken trova solo inviti validi e ignora impronte diverse', function () {
  const made = invites.createInvite({ athleteId: 'a_1', now: NOW });
  const list = [made.invite];
  assert.strictEqual(invites.findByToken(list, made.token, NOW), made.invite);
  assert.strictEqual(invites.findByToken(list, 'altro-token', NOW), null);
  assert.strictEqual(invites.findByToken(list, made.token, made.invite.expiresAt + 1), null);
  assert.strictEqual(invites.findByToken([], made.token, NOW), null);
});

test('prune elimina gli inviti vecchi e conserva i recenti', function () {
  const oldOne = invites.createInvite({ athleteId: 'a_1', now: NOW - 40 * 24 * 3600 * 1000 }).invite;
  const fresh = invites.createInvite({ athleteId: 'a_2', now: NOW }).invite;
  const kept = invites.prune([oldOne, fresh, null], NOW, 30);
  assert.strictEqual(kept.length, 1);
  assert.strictEqual(kept[0].athleteId, 'a_2');
  assert.deepStrictEqual(invites.prune(null, NOW), []);
});

test('publicView non espone l\'impronta', function () {
  const made = invites.createInvite({ athleteId: 'a_1', now: NOW });
  const view = invites.publicView(made.invite, NOW);
  assert.strictEqual(view.athleteId, 'a_1');
  assert.strictEqual(view.status, 'valid');
  assert.strictEqual(view.tokenHash, undefined);
  assert.strictEqual(JSON.stringify(view).indexOf(made.invite.tokenHash), -1);
});


test('l’invito ricorda il ruolo vero di chi l’ha creato e cosa deve completare', function () {
  ['coach', 'nutrizionista', 'nutricoach', 'admin'].forEach(function (role) {
    const made = invites.createInvite({ athleteId: 'a_1', createdBy: role, createdByRole: role, now: NOW });
    assert.strictEqual(made.invite.createdBy, role, 'un invito del ' + role + ' resta suo');
  });

  const create = invites.createInvite({ athleteId: 'a_1', createdBy: 'nutrizionista', kind: 'create', user: 'giulia.rossi', now: NOW });
  assert.strictEqual(create.invite.kind, 'create');
  assert.strictEqual(create.invite.user, 'giulia.rossi');
  const password = invites.createInvite({ athleteId: 'a_1', kind: 'password', now: NOW });
  assert.strictEqual(password.invite.kind, 'password', 'un invito senza tipo resta sulla password');
  const legacy = invites.createInvite({ athleteId: 'a_1', now: NOW });
  assert.strictEqual(legacy.invite.kind, 'password');

  const view = invites.publicView(create.invite, NOW);
  assert.strictEqual(view.kind, 'create');
  assert.strictEqual(view.user, 'giulia.rossi');
  assert.strictEqual(view.createdBy, 'nutrizionista');
  assert.strictEqual(view.tokenHash, undefined, 'l’impronta non esce dal server');
});
