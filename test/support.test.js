'use strict';

/* Centro assistenza: funzioni pure. FAQ per ruolo e ricerca, contatti scelti
   dall'amministratore, richieste con dati tecnici facoltativi senza dati di
   salute, visibilità per mittente e staff, stato aperta/chiusa, migrazione e
   cancellazione con l'atleta. */

const test = require('node:test');
const assert = require('node:assert/strict');
const support = require('../support.js');
const migrations = require('../migrations.js');
const privacy = require('../privacy.js');

test('le categorie del centro assistenza sono le cinque richieste e ogni FAQ è completa', function () {
  assert.deepEqual(support.CATEGORY_KEYS, ['accesso', 'diario', 'notifiche', 'backup', 'privacy']);
  assert.equal(support.CATEGORIES.length, 5);
  const ids = new Set();
  support.FAQ.forEach(function (row) {
    assert.ok(row.id && !ids.has(row.id), 'id FAQ mancante o duplicato: ' + row.id);
    ids.add(row.id);
    assert.ok(support.CATEGORY_KEYS.indexOf(row.category) >= 0, 'categoria sconosciuta: ' + row.category);
    assert.ok(Array.isArray(row.roles) && row.roles.length > 0);
    assert.ok(row.question && row.answer && row.question.length >= 8 && row.answer.length >= 20);
    assert.ok(row.answer.length <= 420, 'risposta troppo lunga: ' + row.id);
  });
});

test('le FAQ sono filtrate per ruolo, categoria e ricerca senza distinzione di accenti', function () {
  const athlete = support.faqFor('atleta');
  const staff = support.faqFor('coach');
  assert.ok(athlete.length >= 5 && staff.length >= 5);
  assert.ok(athlete.some(function (row) { return row.id === 'faq-accesso-password-atleta'; }));
  assert.ok(!athlete.some(function (row) { return row.id === 'faq-accesso-password-staff'; }));
  assert.ok(staff.some(function (row) { return row.id === 'faq-accesso-password-staff'; }));
  assert.ok(!staff.some(function (row) { return row.id === 'faq-diario-pasto'; }));
  assert.deepEqual(support.faqFor('ospite'), [], 'un ruolo sconosciuto non riceve FAQ');
  const shared = support.faqFor('nuts', {});
  assert.deepEqual(shared, [], 'un ruolo inesistente non inventa FAQ');
  assert.ok(support.faqFor('nutrizionista').some(function (row) { return row.category === 'privacy'; }));
  const onlyBackup = support.faqFor('admin', { category: 'backup' });
  assert.ok(onlyBackup.length > 0 && onlyBackup.every(function (row) { return row.category === 'backup'; }));
  const found = support.faqFor('atleta', { query: 'password' });
  assert.ok(found.length > 0 && found.every(function (row) {
    return support.normalizeText(row.question + ' ' + row.answer).indexOf('password') >= 0;
  }));
  assert.ok(support.faqFor('atleta', { query: 'cancellazione' }).some(function (row) { return row.category === 'privacy'; }));
  assert.deepEqual(support.faqFor('atleta', { query: 'parola-che-non-esiste-xyz' }), []);
  assert.equal(support.faqFor('atleta', { category: 'backup' }).length, 1);
});

test('i contatti di assistenza si validano, si normalizzano e dicono quando mancano', function () {
  const empty = support.normalizeContacts(null);
  assert.deepEqual(empty, { email: '', phone: '', url: '', hours: '', note: '' });
  assert.equal(support.hasContacts(empty), false);
  assert.equal(support.hasContacts({ email: '  ' }), false);
  const good = support.cleanContacts({
    email: ' assistenza@esempio.it ',
    phone: '+39 06 1234567',
    url: 'https://esempio.it/assistenza',
    hours: 'Lun–Ven 9–18',
    note: 'Rispondiamo entro un giorno lavorativo'
  });
  assert.ok(good.contacts);
  assert.equal(good.contacts.email, 'assistenza@esempio.it');
  assert.equal(good.contacts.phone, '+39 06 1234567');
  assert.equal(support.hasContacts(good.contacts), true);
  assert.match(support.cleanContacts({ email: 'non-valida' }).error, /email/);
  assert.match(support.cleanContacts({ url: 'ftp://esempio.it' }).error, /https/);
  assert.match(support.cleanContacts({ phone: 'abc' }).error, /telefono/);
  assert.match(support.cleanContacts({ email: 'a'.repeat(121) + '@x.it' }).error, /troppo lungo/);
  assert.match(support.cleanContacts(null).error, /contatti non validi/);
  assert.equal(support.cleanContacts({}).contacts.email, '');
  assert.deepEqual(support.publicContacts({ email: 'x@y.it', unknown: 'segreto' }).note, '');
  assert.deepEqual(Object.keys(support.publicContacts({ email: 'x@y.it' })).sort(), ['email', 'hours', 'note', 'phone', 'url']);
});

test('la richiesta valida categoria, descrizione e consenso tecnico facoltativo', function () {
  assert.match(support.cleanRequestInput({ category: 'altro', description: 'testo' }).error, /categoria/);
  assert.match(support.cleanRequestInput({ category: 'diario', description: '   ' }).error, /descrivi/);
  assert.match(support.cleanRequestInput({ category: 'diario', description: 'x'.repeat(2001) }).error, /troppo lunga/);
  assert.match(support.cleanRequestInput({ category: 'diario', description: 'testo', includeTechnical: 'sì' }).error, /consenso/);
  const plain = support.cleanRequestInput({ category: 'diario', description: '  Non vedo il pasto di ieri.  ' });
  assert.deepEqual(plain.value, { category: 'diario', description: 'Non vedo il pasto di ieri.', includeTechnical: false });
  const withTech = support.cleanRequestInput({ category: 'notifiche', description: 'Nessun avviso.', includeTechnical: true });
  assert.equal(withTech.value.includeTechnical, true);
  assert.equal(support.cleanTechnical({ screen: '390x844', route: 'assistenza' }, { appVersion: '1.2.3', userAgent: 'Browser di prova' }).screen, '390x844');
  assert.equal(support.cleanScreen('390x844'), '390x844');
  assert.equal(support.cleanScreen('schermo'), '');
  assert.equal(support.cleanRoute(' \n assistenza '), 'assistenza');
});

test('i dati tecnici contengono solo i quattro campi dichiarati e mai dati di salute', function () {
  const row = support.buildRequest({
    id: 'sup_1',
    at: 1000,
    input: { category: 'diario', description: 'Il diario non si apre.', includeTechnical: true },
    technical: {
      appVersion: '5.207.0',
      userAgent: 'Browser di prova',
      screen: '390x844',
      route: 'assistenza',
      weight: 71,
      sleepHours: 8,
      hrv: 55,
      foodLog: [{ kcal: 2000 }],
      note: 'dato di salute'
    },
    requester: { role: 'atleta', athleteId: 'a1', staffId: '', name: 'Anna' }
  });
  assert.deepEqual(Object.keys(row.technical).sort(), ['appVersion', 'route', 'screen', 'userAgent']);
  assert.equal(row.technical.appVersion, '5.207.0');
  assert.equal(row.technical.screen, '390x844');
  assert.ok(!JSON.stringify(row.technical).includes('sleepHours'));
  assert.ok(!JSON.stringify(row.technical).includes('hrv'));
  assert.equal(row.requesterKey, 'athlete:a1');
  assert.equal(row.status, 'open');
  const noTech = support.buildRequest({
    id: 'sup_2',
    at: 2000,
    input: { category: 'backup', description: 'Manca la copia.', includeTechnical: false },
    technical: { weight: 71 },
    requester: { role: 'coach', athleteId: '', staffId: 'st_1', name: 'Coach Uno' }
  });
  assert.equal(noTech.includeTechnical, false);
  assert.equal(Object.prototype.hasOwnProperty.call(noTech, 'technical'), false);
  assert.equal(noTech.requesterKey, 'staff:st_1');
  const pub = support.publicRequest(row);
  assert.equal(pub.statusLabel, 'Aperta');
  assert.equal(pub.technical.appVersion, '5.207.0');
  assert.equal(Object.prototype.hasOwnProperty.call(pub, 'requesterKey'), false);
});

test('le richieste sono visibili al mittente e allo staff, con stato aperta e chiusa', function () {
  const requests = [
    { id: 'r1', athleteId: 'a1', requesterRole: 'atleta', requesterName: 'Anna', category: 'diario', description: 'uno', status: 'open', createdAt: 10, updatedAt: 10, includeTechnical: false },
    { id: 'r2', athleteId: 'a2', requesterRole: 'atleta', requesterName: 'Bruno', category: 'privacy', description: 'due', status: 'closed', createdAt: 20, updatedAt: 30, closedAt: 30, closedBy: 'Admin', includeTechnical: false },
    { id: 'r3', athleteId: '', requesterRole: 'coach', requesterName: 'Coach', category: 'accesso', description: 'tre', status: 'open', createdAt: 40, updatedAt: 40, includeTechnical: false }
  ];
  assert.deepEqual(support.visibleRequests(requests, { role: 'atleta', athleteId: 'a1' }).map(function (r) { return r.id; }), ['r1']);
  assert.deepEqual(support.visibleRequests(requests, { role: 'atleta', athleteId: 'a2' }).map(function (r) { return r.id; }), ['r2']);
  assert.deepEqual(support.visibleRequests(requests, { role: 'atleta', athleteId: 'a3' }), []);
  assert.deepEqual(support.visibleRequests(requests, { role: 'coach', isStaff: true }).map(function (r) { return r.id; }), ['r1', 'r2', 'r3']);
  assert.deepEqual(support.visibleRequests(requests, { role: 'ospite' }), []);
  const closed = support.applyStatus(requests[0], 'closed', { at: 99, by: 'Coach' });
  assert.equal(closed.status, 'closed');
  assert.equal(closed.closedAt, 99);
  assert.equal(closed.closedBy, 'Coach');
  const reopened = support.applyStatus(closed, 'open', { at: 120, by: 'Coach' });
  assert.equal(reopened.status, 'open');
  assert.equal(reopened.closedAt, 0);
  assert.equal(reopened.closedBy, '');
  assert.equal(support.applyStatus(requests[0], 'boh', {}), null);
  assert.equal(support.publicRequest(requests[1]).statusLabel, 'Chiusa');
});

test('normalizzazione, migrazione additiva e cancellazione con l’atleta', function () {
  const raw = {
    contacts: { email: 'assistenza@esempio.it', url: 'javascript:alert(1)' },
    requests: [
      { id: 'ok', category: 'privacy', description: 'testo', status: 'open', createdAt: 5, includeTechnical: true, technical: { appVersion: '1', userAgent: 'u', screen: '390x844', route: 'assistenza', weight: 70 } },
      { id: 'rotto', category: 'sconosciuta', description: 'x' },
      null
    ]
  };
  const normalized = support.normalizeSupport(raw);
  assert.equal(normalized.contacts.email, 'assistenza@esempio.it');
  assert.equal(normalized.requests.length, 1);
  assert.deepEqual(Object.keys(normalized.requests[0].technical).sort(), ['appVersion', 'route', 'screen', 'userAgent']);
  const again = support.normalizeSupport(JSON.parse(JSON.stringify(normalized)));
  assert.deepEqual(again, normalized);
  assert.equal(support.normalizeStored({ id: 'x' }), null);
  assert.equal(support.normalizeStored(null), null);

  const state = { schemaVersion: 18, foods: [], schemes: [], athletes: [] };
  const migrated = migrations.migrateState(state);
  assert.deepEqual(migrated.support, { contacts: { email: '', phone: '', url: '', hours: '', note: '' }, requests: [] });
  assert.equal(JSON.stringify(migrations.migrateState(JSON.parse(JSON.stringify(migrated)))), JSON.stringify(migrated));

  const removalState = {
    athletes: [{ id: 'a1', log: [] }],
    auth: { a1: {} },
    support: {
      contacts: { email: '', phone: '', url: '', hours: '', note: '' },
      requests: [
        { id: 'r1', athleteId: 'a1', category: 'diario', description: 'mia', status: 'open', createdAt: 1, updatedAt: 1, includeTechnical: false },
        { id: 'r2', athleteId: 'a2', category: 'diario', description: 'altra', status: 'open', createdAt: 2, updatedAt: 2, includeTechnical: false }
      ]
    }
  };
  const found = privacy.collectDeletion(removalState, 'a1');
  assert.equal(found.counts.supportRequests, 1);
  const removed = privacy.removeAthlete(removalState, 'a1', { by: 'atleta', at: 5000 });
  assert.equal(removed.receipt.counts.supportRequests, 1);
  assert.deepEqual(removalState.support.requests.map(function (row) { return row.id; }), ['r2']);
  assert.equal(support.removeForAthlete(removalState, 'a2'), 1);
  assert.deepEqual(removalState.support.requests, []);
});
