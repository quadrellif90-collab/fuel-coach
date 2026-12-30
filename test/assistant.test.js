'use strict';

/* Accessi per assistenti: token con scope, richieste in attesa, revoca.
   Logica pura: nessun server, nessuna rete. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../assistant.js');

function fresh() {
  return { assistantAccesses: [], assistantRequests: [] };
}

test('un accesso ha un nome, solo gli scope validi e il token resta come impronta', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write', 'diary:read', 'inventato'] });
  assert.equal(made.ok, true);
  assert.match(made.token, /^fc_as_[0-9a-f]{36}$/);
  assert.deepEqual(made.access.scopes, ['diary:read', 'diary:write']);
  assert.equal(made.access.label, 'Claude');
  assert.equal(state.assistantAccesses.length, 1);
  const stored = state.assistantAccesses[0];
  assert.equal(stored.tokenHash, A.hashToken(made.token));
  assert.equal(stored.athleteId, 'a1');
  assert.equal(JSON.stringify(made.access).includes(made.token), false, 'il token in chiaro non sta nella riga pubblica');
  assert.equal(A.findAccess(state, made.token).id, made.access.id);
  assert.equal(A.findAccess(state, 'fc_as_' + 'a'.repeat(36)), null);
  assert.equal(A.findAccess(state, made.token).athleteId, 'a1');
});

test('senza nome o senza scope non nasce un accesso, e non si vedono gli accessi altrui', function () {
  const state = fresh();
  assert.ok(A.createAccess(state, 'a1', { label: '', scopes: ['diary:read'] }).error);
  assert.ok(A.createAccess(state, 'a1', { label: 'Claude', scopes: [] }).error);
  assert.ok(A.createAccess(state, 'a1', { label: 'Claude', scopes: ['altro'] }).error);
  const one = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'] });
  const two = A.createAccess(state, 'a2', { label: 'Partner', scopes: ['plan:read'] });
  assert.deepEqual(A.activeAccessesFor(state, 'a1').map(row => row.id), [one.access.id]);
  assert.deepEqual(A.activeAccessesFor(state, 'a2').map(row => row.id), [two.access.id]);
  assert.equal(A.scopeAllows(A.findAccess(state, one.token), 'diary:read'), true);
  assert.equal(A.scopeAllows(A.findAccess(state, one.token), 'plan:read'), false);
  assert.equal(A.scopeAllows(A.findAccess(state, two.token), 'diary:read'), false);
});

test('una richiesta nasce solo con lo scope di scrittura ed è in attesa finché la persona non decide', function () {
  const state = fresh();
  const readonly = A.createAccess(state, 'a1', { label: 'Legge', scopes: ['diary:read'] });
  const writer = A.createAccess(state, 'a1', { label: 'Scrive', scopes: ['diary:write', 'recipes:write', 'plan:write'] });
  const rowRead = A.findAccess(state, readonly.token);
  const rowWrite = A.findAccess(state, writer.token);
  assert.ok(A.createRequest(state, rowRead, 'diary', { foodName: 'Avena', kcal: 300 }).error);
  const made = A.createRequest(state, rowWrite, 'diary', { foodName: 'Avena', kcal: 300, meal: 'Colazione' });
  assert.equal(made.ok, true);
  assert.equal(made.request.status, A.STATUS.pending);
  assert.equal(made.request.requester, 'Scrive');
  assert.equal(made.request.kind, 'diary');
  assert.equal(state.assistantRequests.length, 1);
  assert.equal(A.pendingRequestsFor(state, 'a1').length, 1);
  assert.equal(A.pendingRequestsFor(state, 'a2').length, 0, 'un altro atleta non vede la richiesta');
  assert.equal(A.requestsForAccess(state, rowWrite.id).length, 1);
  assert.equal(A.requestsForAccess(state, rowRead.id).length, 0, 'un altro accesso non vede la richiesta');
  assert.ok(A.createRequest(state, rowWrite, 'sconosciuto', {}).error);
});

test('revocare un accesso spegne il token e chiude le richieste in attesa', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'] });
  const access = A.findAccess(state, made.token);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Pasta', kcal: 600 }, 1000).request;
  const revoked = A.revokeAccess(state, 'a1', access.id, 2000);
  assert.equal(revoked.ok, true);
  assert.equal(revoked.withdrawn, 1);
  assert.equal(A.findAccess(state, made.token), null);
  assert.equal(A.activeAccessesFor(state, 'a1').length, 0);
  const row = A.findRequest(state, 'a1', request.id);
  assert.equal(row.status, A.STATUS.withdrawn);
  assert.equal(row.decidedAt, 2000);
  assert.ok(/non trovato/.test(A.revokeAccess(state, 'a1', access.id, 2001).error));
  assert.ok(/non trovato/.test(A.revokeAccess(state, 'a2', access.id, 2001).error), 'non si revoca l’accesso di un altro atleta');
});

test('l’ultimo uso si aggiorna al massimo una volta al minuto', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'] });
  const access = A.findAccess(state, made.token);
  assert.equal(A.touchAccess(access, 100000), true);
  assert.equal(A.touchAccess(access, 130000), false);
  assert.equal(A.touchAccess(access, 170000), true);
  assert.equal(access.lastUsedAt, 170000);
});

test('il consenso e la versione sono dichiarati una volta sola', function () {
  assert.ok(A.CONSENT_TEXT.length > 80);
  assert.match(A.CONSENT_VERSION, /^\d{4}-\d{2}$/);
  assert.deepEqual(A.SCOPE_KEYS, ['plan:read', 'diary:read', 'checkin:read', 'activities:read', 'tests:read', 'shopping:read', 'calendar:read', 'recipes:read', 'race:read', 'recovery:read', 'plan:write', 'diary:write', 'recipes:write', 'race:write', 'calendar:write']);
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'] });
  assert.equal(made.access.consentVersion, A.CONSENT_VERSION);
  assert.ok(made.access.consentAt > 0);
});

test('il calendario ha il suo scope di lettura e non scrive', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Calendario', scopes: ['calendar:read'] }, 1000);
  assert.equal(made.ok, true);
  assert.deepEqual(made.access.scopes, ['calendar:read'], 'lo scope del calendario è conservato');
  const row = A.findAccess(state, made.token, 2000);
  assert.equal(A.scopeAllows(row, 'calendar:read'), true);
  assert.equal(A.scopeAllows(row, 'plan:read'), false);
  assert.ok(A.createRequest(state, row, 'diary', { foodName: 'Avena', kcal: 300 }, 3000).error, 'con il solo calendar:read non si chiede nel diario');
});

test('i check-in hanno il loro scope di lettura e non scrivono', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Check-in', scopes: ['checkin:read'] }, 1000);
  assert.equal(made.ok, true);
  assert.deepEqual(made.access.scopes, ['checkin:read'], 'lo scope dei check-in è conservato');
  const row = A.findAccess(state, made.token, 2000);
  assert.equal(A.scopeAllows(row, 'checkin:read'), true);
  assert.equal(A.scopeAllows(row, 'diary:read'), false);
  assert.equal(A.scopeAllows(row, 'diary:write'), false);
  assert.ok(A.createRequest(state, row, 'diary', { foodName: 'Avena', kcal: 300 }, 3000).error, 'con il solo checkin:read non si chiede nel diario');
});

test('le attività hanno il loro scope di lettura e non scrivono', function () {
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Attività', scopes: ['activities:read'] }, 1000);
  assert.equal(made.ok, true);
  assert.deepEqual(made.access.scopes, ['activities:read'], 'lo scope delle attività è conservato');
  const row = A.findAccess(state, made.token, 2000);
  assert.equal(A.scopeAllows(row, 'activities:read'), true);
  assert.equal(A.scopeAllows(row, 'checkin:read'), false);
  assert.equal(A.scopeAllows(row, 'diary:write'), false);
  assert.ok(A.createRequest(state, row, 'diary', { foodName: 'Avena', kcal: 300 }, 3000).error, 'con il solo activities:read non si chiede nel diario');
});

test('il piano gara ha i suoi scope: si legge con race:read e si chiede con race:write', function () {
  const state = fresh();
  const readOnly = A.createAccess(state, 'a1', { label: 'Legge gara', scopes: ['race:read'] }, 1000);
  const writer = A.createAccess(state, 'a1', { label: 'Chiede gara', scopes: ['race:write'] }, 1000);
  const rowRead = A.findAccess(state, readOnly.token, 2000);
  const rowWrite = A.findAccess(state, writer.token, 2000);
  assert.equal(A.scopeAllows(rowRead, 'race:read'), true);
  assert.equal(A.scopeAllows(rowRead, 'race:write'), false);
  assert.ok(A.createRequest(state, rowRead, 'race', { raceId: 'race_1' }, 3000).error, 'senza race:write non si chiede');
  const racePlan = {
    title: 'Gran Fondo', date: '2027-05-10', start: '08:00',
    rows: [{ minute: 20, product: 'Gel', carbs: 25, fluid: 250 }]
  };
  const made = A.createRequest(state, rowWrite, 'race', {
    raceId: 'race_1', version: 1, previous: racePlan, plan: racePlan
  }, 4000);
  assert.equal(made.ok, true, 'con race:write la richiesta nasce');
  assert.equal(made.request.kind, 'race');
  assert.equal(made.request.status, A.STATUS.pending);
  assert.match(made.request.summary, /Piano gara «Gran Fondo»/);
  assert.match(made.request.summary, /2027-05-10/);
  assert.match(made.request.summary, /1 rifornimenti/);
  assert.equal(A.pendingRequestsFor(state, 'a1', 5000).some((row) => row.kind === 'race'), true);
  assert.equal(A.pendingRequestsFor(state, 'a2', 5000).some((row) => row.kind === 'race'), false, 'un altro atleta non vede la richiesta');
});

test('il riquadro del Diario mostra l’anteprima di ogni richiesta in attesa', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  assert.match(ui, /function requestPreview\(/, 'manca l’anteprima delle richieste');
  assert.match(ui, /requestPreview\(a, r\)/, 'il riquadro non usa l’anteprima');
  [
    'Voce nel diario', 'Data ', 'Pasto ', 'kcal', 'P ', 'C ', 'G ',
    'Ricetta «', 'ingredienti', 'ingredientList', 'Piano ·', '→',
    'Quello che entrerà nel diario alla conferma',
    'Quello che nascerà come ricetta personale alla conferma',
    'Il carico di ', 'cambierà solo alla conferma'
  ].forEach(function (needle) {
    assert.ok(ui.indexOf(needle) >= 0, 'anteprima incompleta: ' + needle);
  });
});

test('un accesso sceglie la scadenza fra 30, 90 e 365 giorni e il token scaduto non vale più', function () {
  const state = fresh();
  const t0 = 1000000;
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  assert.equal(made.ok, true);
  assert.equal(made.access.expiresInDays, 30);
  assert.equal(made.access.expiresAt, t0 + 30 * 24 * 60 * 60 * 1000);
  assert.equal(made.access.expiredAt, 0);
  for (const days of [90, 365]) {
    const other = A.createAccess(state, 'a2', { label: 'Partner ' + days, scopes: ['plan:read'], expiresInDays: days }, t0);
    assert.equal(other.access.expiresInDays, days);
    assert.equal(other.access.expiresAt, t0 + days * 24 * 60 * 60 * 1000);
  }
  assert.ok(A.createAccess(state, 'a1', { label: 'Corta', scopes: ['diary:read'], expiresInDays: 10 }, t0).error, 'una scadenza diversa da 30, 90 o 365 si rifiuta');
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', {
    date: '2026-12-02', meal: 'Colazione', foodName: 'Avena', kcal: 300
  }, t0 + 2000).request;
  assert.ok(A.findAccess(state, made.token, t0 + 29 * 86400000), 'prima della scadenza il token vale');
  const atExpiry = t0 + 30 * 86400000 + 1;
  assert.equal(A.findAccess(state, made.token, atExpiry), null, 'dopo la scadenza il token non vale');
  const row = A.findRequest(state, 'a1', request.id);
  assert.equal(row.status, A.STATUS.withdrawn, 'le richieste in attesa si chiudono alla scadenza');
  assert.equal(row.decidedBy, 'scadenza');
  assert.equal(A.activeAccessesFor(state, 'a1', atExpiry).length, 0);
  assert.equal(A.pendingRequestsFor(state, 'a1', atExpiry).length, 0);
});

test('il tetto giornaliero si sceglie fra 100, 500 e 2000 e un accesso di prima mantiene 500', function () {
  assert.deepEqual(A.DAILY_LIMITS, [100, 500, 2000]);
  assert.equal(A.DEFAULT_DAILY_LIMIT, 500);
  assert.equal(A.DAILY_NOTICE_SHARE, 90);
  assert.equal(A.dailyNoticeAt(100), 90, 'l’avviso nasce al 90% di 100');
  assert.equal(A.dailyNoticeAt(500), 450, 'l’avviso nasce al 90% di 500');
  assert.equal(A.dailyNoticeAt(2000), 1800, 'l’avviso nasce al 90% di 2000');
  const state = fresh();
  const t0 = 1000000;
  const plain = A.createAccess(state, 'a1', { label: 'Predefinito', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  assert.equal(plain.access.dailyLimit, 500, 'senza scelta il tetto giornaliero è 500');
  for (const limit of A.DAILY_LIMITS) {
    const made = A.createAccess(state, 'a2', { label: 'Tetto ' + limit, scopes: ['diary:read'], expiresInDays: 30, dailyLimit: limit }, t0);
    assert.equal(made.ok, true);
    assert.equal(made.access.dailyLimit, limit, 'si sceglie il tetto giornaliero ' + limit);
    assert.equal(state.assistantAccesses.find((row) => row.id === made.access.id).dailyLimit, limit, 'il tetto scelto resta nell’archivio');
  }
  assert.ok(A.createAccess(state, 'a1', { label: 'Tetto strano', scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 10 }, t0).error, 'un tetto diverso da 100, 500 o 2000 si rifiuta');
  assert.ok(A.createAccess(state, 'a1', { label: 'Tetto testo', scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 'tanto' }, t0).error);
  const old = { id: 'aa_old', athleteId: 'a1', label: 'Vecchio', scopes: ['diary:read'], createdAt: t0, dailyLimit: undefined };
  assert.equal(A.publicAccess(old).dailyLimit, 500, 'un accesso creato prima mostra 500');
  const chosen = A.createAccess(state, 'a2', { label: 'Da ruotare', scopes: ['diary:read'], expiresInDays: 30, dailyLimit: 2000 }, t0);
  const rotated = A.rotateAccess(state, 'a2', chosen.access.id, t0 + 1000);
  assert.equal(rotated.access.dailyLimit, 2000, 'ruotare un accesso conserva il tetto giornaliero scelto');
});

test('il client MCP che si presenta lascia nome e versione sull’accesso, accorciati', function () {
  const state = fresh();
  const t0 = 1000000;
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  assert.equal(made.access.clientName, '');
  assert.equal(made.access.clientVersion, '');
  const row = state.assistantAccesses.find((item) => item.id === made.access.id);
  assert.equal(A.recordClient(row, { name: 'Claude Desktop', version: '1.2.3', calls: [{ text: 'segreta' }] }), true);
  assert.equal(row.clientName, 'Claude Desktop');
  assert.equal(row.clientVersion, '1.2.3');
  assert.equal(JSON.stringify(row).includes('segreta'), false, 'i contenuti delle chiamate non si conservano');
  const shown = A.publicAccess(row);
  assert.equal(shown.clientName, 'Claude Desktop');
  assert.equal(shown.clientVersion, '1.2.3');
  assert.equal(A.recordClient(row, { name: 'Claude Desktop', version: '1.2.3' }), false, 'lo stesso client non cambia la riga');
  assert.equal(A.recordClient(row, { name: 'Altro', version: '9.0' }), true);
  assert.equal(A.publicAccess(row).clientName, 'Altro');
  assert.equal(A.recordClient(row, {}), false, 'senza nome né versione non si tocca');
  assert.equal(A.recordClient(row, 'testo'), false);
  assert.equal(A.publicAccess(row).clientName, 'Altro');
  A.recordClient(row, { name: 'N'.repeat(100), version: 'V'.repeat(100) });
  assert.equal(row.clientName.length, 60, 'il nome si accorcia a 60 caratteri');
  assert.equal(row.clientVersion.length, 40, 'la versione si accorcia a 40 caratteri');
  assert.equal(A.recordClient(row, { name: 'Con\ncontrollo', version: '1\t0' }), true);
  assert.equal(row.clientName, 'Con controllo', 'i caratteri di controllo diventano spazi');
  assert.equal(row.clientVersion, '1 0');
  const rotated = A.rotateAccess(state, 'a1', made.access.id, t0 + 1000);
  assert.equal(rotated.access.clientName, '', 'il nuovo accesso nasce senza client dichiarato');
  assert.equal(rotated.access.clientVersion, '');
  assert.equal(rotated.revoked.clientName, 'Con controllo', 'il client vecchio resta con l’accesso revocato');
  const old = A.publicAccess({ id: 'aa_old', athleteId: 'a1', label: 'Vecchio', scopes: ['diary:read'] });
  assert.equal(old.clientName, '', 'un accesso di prima non ha un client dichiarato');
  assert.equal(old.clientVersion, '');
});

test('sospendere un accesso ferma il token ma non perde le richieste in attesa', function () {
  const state = fresh();
  const t0 = 1000000;
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30, dailyLimit: 100 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Avena', kcal: 300 }, t0 + 2000).request;
  const paused = A.pauseAccess(state, 'a1', access.id, t0 + 3000);
  assert.equal(paused.ok, true);
  assert.equal(paused.changed, true);
  assert.equal(paused.access.pausedAt, t0 + 3000);
  assert.equal(A.isPaused(access), true);
  assert.equal(A.isOpen(access, t0 + 4000), true);
  assert.equal(A.isActive(access, t0 + 4000), false);
  assert.equal(A.findAccess(state, made.token, t0 + 4000), null, 'in pausa il token non vale');
  const shown = A.activeAccessesFor(state, 'a1', t0 + 4000);
  assert.equal(shown.length, 1, 'l’accesso sospeso resta nel riquadro');
  assert.equal(shown[0].pausedAt, t0 + 3000);
  assert.equal(A.pendingRequestsFor(state, 'a1', t0 + 4000).length, 1, 'le richieste in attesa restano');
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.pending);
  const refused = A.createRequest(state, access, 'diary', { foodName: 'Bar', kcal: 200 }, t0 + 5000);
  assert.match(refused.error, /sospeso/, 'un accesso sospeso non crea nuove richieste');
  const again = A.pauseAccess(state, 'a1', access.id, t0 + 6000);
  assert.equal(again.ok, true);
  assert.equal(again.changed, false, 'sospendere due volte non cambia la riga');
  assert.equal(access.pausedAt, t0 + 3000);
  const resumed = A.resumeAccess(state, 'a1', access.id, t0 + 7000);
  assert.equal(resumed.ok, true);
  assert.equal(resumed.changed, true);
  assert.equal(resumed.access.pausedAt, 0);
  assert.equal(access.pausedAt, 0);
  assert.deepEqual(resumed.access.scopes, ['diary:write'], 'la riattivazione tiene gli stessi scope');
  assert.equal(resumed.access.expiresAt, made.access.expiresAt, 'la riattivazione tiene la stessa scadenza');
  assert.equal(resumed.access.dailyLimit, 100, 'la riattivazione tiene lo stesso tetto');
  assert.ok(A.findAccess(state, made.token, t0 + 8000), 'riattivato il token vale di nuovo');
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.pending, 'la richiesta resta da confermare');
  assert.equal(A.resumeAccess(state, 'a1', access.id, t0 + 9000).changed, false, 'riattivare due volte non cambia la riga');
  assert.ok(A.pauseAccess(state, 'a2', access.id, t0 + 10000).error, 'non si sospende l’accesso di un altro atleta');
  assert.ok(A.resumeAccess(state, 'a2', access.id, t0 + 10000).error, 'non si riattiva l’accesso di un altro atleta');
  assert.ok(A.pauseAccess(state, 'a1', 'aa_inventato', t0 + 10000).error);
  const old = A.publicAccess({ id: 'aa_old', athleteId: 'a1', label: 'Vecchio', scopes: ['diary:read'] });
  assert.equal(old.pausedAt, 0, 'un accesso di prima non è sospeso');
});

test('revoca e rotazione funzionano anche su un accesso sospeso', function () {
  const state = fresh();
  const t0 = 1000000;
  const made = A.createAccess(state, 'a1', { label: 'Da revocare', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Pasta', kcal: 500 }, t0 + 2000).request;
  A.pauseAccess(state, 'a1', access.id, t0 + 3000);
  const revoked = A.revokeAccess(state, 'a1', access.id, t0 + 4000);
  assert.equal(revoked.ok, true, 'si revoca un accesso sospeso');
  assert.equal(revoked.withdrawn, 1, 'la revoca chiude le richieste in attesa');
  assert.equal(revoked.access.revokedAt, t0 + 4000);
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.withdrawn);

  const other = A.createAccess(state, 'a1', { label: 'Da ruotare', scopes: ['diary:read', 'diary:write'], expiresInDays: 90, dailyLimit: 2000 }, t0);
  assert.equal(other.ok, true, 'accesso da ruotare creato');
  const otherAccess = A.findAccess(state, other.token, t0 + 1000);
  assert.ok(otherAccess, 'token da ruotare trovato');
  const pendingMade = A.createRequest(state, otherAccess, 'diary', { foodName: 'Bar', kcal: 200 }, t0 + 2000);
  assert.equal(pendingMade.ok, true, 'richiesta da chiudere con la rotazione creata');
  const pending = pendingMade.request;
  A.pauseAccess(state, 'a1', otherAccess.id, t0 + 3000);
  const rotated = A.rotateAccess(state, 'a1', otherAccess.id, t0 + 4000);
  assert.equal(rotated.ok, true, 'si ruota un accesso sospeso');
  assert.equal(rotated.access.pausedAt, 0, 'il nuovo accesso nasce non sospeso');
  assert.deepEqual(rotated.access.scopes, ['diary:read', 'diary:write']);
  assert.equal(rotated.access.expiresInDays, 90);
  assert.equal(rotated.access.dailyLimit, 2000);
  assert.equal(rotated.revoked.pausedAt, t0 + 3000, 'il vecchio accesso resta sospeso e revocato');
  assert.equal(rotated.withdrawn, 1);
  assert.ok(A.findAccess(state, rotated.token, t0 + 5000), 'il nuovo token vale');
  assert.equal(A.findRequest(state, 'a1', pending.id).status, A.STATUS.withdrawn);
});

test('ruotare un accesso crea un token nuovo con gli stessi scope e revoca il vecchio', function () {
  const state = fresh();
  const t0 = 1000000;
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read', 'diary:write'], expiresInDays: 90 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Avena', kcal: 300 }, t0 + 2000).request;
  const rotated = A.rotateAccess(state, 'a1', access.id, t0 + 5000);
  assert.equal(rotated.ok, true);
  assert.notEqual(rotated.token, made.token);
  assert.deepEqual(rotated.access.scopes, ['diary:read', 'diary:write']);
  assert.equal(rotated.access.expiresInDays, 90);
  assert.equal(rotated.access.expiresAt, t0 + 5000 + 90 * 86400000);
  assert.equal(rotated.revoked.id, access.id);
  assert.equal(rotated.withdrawn, 1);
  assert.equal(A.findAccess(state, made.token, t0 + 6000), null, 'il vecchio token non vale più');
  assert.ok(A.findAccess(state, rotated.token, t0 + 6000), 'il nuovo token vale');
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.withdrawn);
  const active = A.activeAccessesFor(state, 'a1', t0 + 6000);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, rotated.access.id);
  assert.ok(A.rotateAccess(state, 'a2', rotated.access.id, t0 + 7000).error, 'non si ruota l’accesso di un altro atleta');
});

test('il pannello degli accessi offre scadenza e rotazione', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  assert.match(ui, /id="assistantExpiry"/, 'manca la scelta della scadenza');
  assert.match(ui, /value="30"[^>]*>30 giorni/, 'manca la scadenza di 30 giorni');
  assert.match(ui, /value="90"[^>]*>90 giorni/, 'manca la scadenza di 90 giorni');
  assert.match(ui, /value="365"[^>]*>365 giorni/, 'manca la scadenza di 365 giorni');
  assert.match(ui, /expiresInDays: expiresInDays/, 'la creazione non manda la scadenza');
  assert.match(ui, /id="assistantDaily"/, 'manca la scelta del tetto giornaliero');
  assert.match(ui, /value="100"[^>]*>100 chiamate/, 'manca il tetto giornaliero di 100');
  assert.match(ui, /value="500"[^>]*>500 chiamate/, 'manca il tetto giornaliero di 500');
  assert.match(ui, /value="2000"[^>]*>2000 chiamate/, 'manca il tetto giornaliero di 2000');
  assert.match(ui, /dailyLimit: dailyLimit/, 'la creazione non manda il tetto giornaliero');
  assert.match(ui, /id="assistantPending"/, 'manca la scelta del tetto delle richieste in attesa');
  assert.match(ui, /value="10"[^>]*>10 richieste/, 'manca il tetto delle richieste in attesa di 10');
  assert.match(ui, /value="20"[^>]*>20 richieste/, 'manca il tetto delle richieste in attesa di 20');
  assert.match(ui, /value="50"[^>]*>50 richieste/, 'manca il tetto delle richieste in attesa di 50');
  assert.match(ui, /pendingLimit: pendingLimit/, 'la creazione non manda il tetto delle richieste in attesa');
  assert.match(ui, /Client: non dichiarato/, 'manca il client non dichiarato nel riquadro');
  assert.match(ui, /a\.clientName/, 'il riquadro non legge il nome del client');
  assert.match(ui, /a\.clientVersion/, 'il riquadro non legge la versione del client');
  assert.match(ui, /data-assistant-rotate=/, 'manca il pulsante Ruota');
  assert.match(ui, />Ruota</, 'il pulsante non si chiama Ruota');
  assert.match(ui, /\/api\/assistant\/access\/rotate/, 'il pulsante Ruota non chiama la rotazione');
});

test('l’avviso del tetto giornaliero quasi finito apre il riquadro degli accessi', function () {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(app, /'assistant-daily': 'diario'/, 'il clic sul push non apre il Diario');
  assert.match(app, /'assistant-expiry' \|\| kind === 'assistant-daily'/, 'il clic sul push non apre il riquadro degli accessi');
  assert.match(ui, /assistant-daily/, 'il tocco sull’avviso non apre il riquadro degli accessi');
  assert.match(channels, /assistant-daily/, 'l’avviso in app non si può toccare');
  assert.match(routes, /kind: 'assistant-daily'/, 'l’avviso non porta il tipo giusto');
  assert.match(routes, /dailyNoticeText\(/, 'manca il testo dell’avviso');
  assert.match(routes, /notifyDailyThreshold\(/, 'manca l’avviso al 90% del tetto');
});

test('il riquadro degli accessi offre Sospendi e Riattiva', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  assert.match(ui, /data-assistant-pause=/, 'manca il pulsante Sospendi');
  assert.match(ui, />Sospendi</, 'il pulsante non si chiama Sospendi');
  assert.match(ui, /\/api\/assistant\/access\/pause/, 'il pulsante Sospendi non chiama la sospensione');
  assert.match(ui, /data-assistant-resume=/, 'manca il pulsante Riattiva');
  assert.match(ui, />Riattiva</, 'il pulsante non si chiama Riattiva');
  assert.match(ui, /\/api\/assistant\/access\/resume/, 'il pulsante Riattiva non chiama la riattivazione');
  assert.match(ui, /a\.pausedAt/, 'il riquadro non guarda lo stato sospeso');
});

test('l’avviso a app chiusa e il tocco in app portano al Diario sul riquadro degli assistenti', function () {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(app, /assistant: 'diario'/, 'il clic sul push non apre il Diario');
  assert.match(app, /FCAssistants\.focusCard/, 'il clic sul push non porta al riquadro');
  assert.match(ui, /focusCard: openAssistantCard/, 'manca l’apertura del riquadro');
  assert.match(ui, /data-assistant-card/, 'manca il riquadro da raggiungere');
  assert.match(channels, /data-notif-open=/, 'l’avviso in app non si può toccare');
  assert.match(ui, /data-notif-open/, 'il tocco sull’avviso non apre il Diario');
  assert.match(routes, /kind: 'assistant'/, 'l’avviso non porta il tipo assistant');
});

test('ogni accesso ha un tetto di richieste in attesa e una richiesta respinta non consuma il tetto', function () {
  assert.equal(A.MCP_PER_MINUTE, 30);
  assert.equal(A.MCP_PER_DAY, 500);
  assert.equal(A.PENDING_PER_ACCESS, 20);
  const state = fresh();
  const t0 = Date.now();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  for (let i = 0; i < A.PENDING_PER_ACCESS; i += 1) {
    assert.equal(A.createRequest(state, access, 'diary', { foodName: 'Voce ' + i, kcal: 100 }, t0 + 2000 + i).ok, true);
  }
  assert.equal(A.pendingCountForAccess(state, access.id), A.PENDING_PER_ACCESS);
  const blocked = A.createRequest(state, access, 'diary', { foodName: 'Oltre', kcal: 100 }, t0 + 3000);
  assert.equal(blocked.status, 429);
  assert.ok(blocked.retryAfter > 0);
  assert.equal(blocked.code, 'assistant-pending-limit');
  assert.equal(A.pendingCountForAccess(state, access.id), A.PENDING_PER_ACCESS, 'una richiesta respinta non consuma il tetto');
  const first = state.assistantRequests.find(function (row) { return row.accessId === access.id; });
  first.status = A.STATUS.rejected;
  const allowed = A.createRequest(state, access, 'diary', { foodName: 'Dopo', kcal: 100 }, t0 + 4000);
  assert.equal(allowed.ok, true);
  assert.equal(A.pendingCountForAccess(state, access.id), A.PENDING_PER_ACCESS);
});

test('il tetto delle richieste in attesa si sceglie fra 10, 20 e 50 e un accesso di prima mantiene 20', function () {
  assert.deepEqual(A.PENDING_LIMITS, [10, 20, 50]);
  assert.equal(A.DEFAULT_PENDING_LIMIT, 20);
  const state = fresh();
  const t0 = 1000000;
  const plain = A.createAccess(state, 'a1', { label: 'Senza scelta', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  assert.equal(plain.access.pendingLimit, 20, 'senza scelta il tetto delle richieste in attesa è 20');
  for (const limit of A.PENDING_LIMITS) {
    const made = A.createAccess(state, 'a2', { label: 'Attesa ' + limit, scopes: ['diary:write'], expiresInDays: 30, pendingLimit: limit }, t0);
    assert.equal(made.access.pendingLimit, limit, 'si sceglie il tetto delle richieste in attesa ' + limit);
    assert.equal(state.assistantAccesses.find((row) => row.id === made.access.id).pendingLimit, limit, 'il tetto scelto resta nell’archivio');
  }
  assert.ok(A.createAccess(state, 'a1', { label: 'Tetto strano', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 30 }, t0).error, 'un tetto diverso da 10, 20 o 50 si rifiuta');
  assert.ok(A.createAccess(state, 'a1', { label: 'Tetto testo', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 'tante' }, t0).error);
  const old = { id: 'aa_old', athleteId: 'a1', label: 'Vecchio', scopes: ['diary:write'], createdAt: t0, pendingLimit: undefined };
  assert.equal(A.publicAccess(old).pendingLimit, 20, 'un accesso creato prima mostra 20');
  const chosen = A.createAccess(state, 'a2', { label: 'Da ruotare', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 50 }, t0);
  const rotated = A.rotateAccess(state, 'a2', chosen.access.id, t0 + 1000);
  assert.equal(rotated.access.pendingLimit, 50, 'ruotare un accesso conserva il tetto delle richieste in attesa scelto');

  const smallState = fresh();
  const small = A.createAccess(smallState, 'a1', { label: 'Dieci', scopes: ['diary:write'], expiresInDays: 30, pendingLimit: 10 }, t0);
  const smallAccess = A.findAccess(smallState, small.token, t0 + 1000);
  for (let i = 0; i < 10; i += 1) {
    assert.equal(A.createRequest(smallState, smallAccess, 'diary', { foodName: 'Voce ' + i, kcal: 100 }, t0 + 2000 + i).ok, true);
  }
  const blocked = A.createRequest(smallState, smallAccess, 'diary', { foodName: 'Oltre', kcal: 100 }, t0 + 3000);
  assert.equal(blocked.status, 429, 'oltre il tetto scelto di 10 la richiesta si rifiuta');
  assert.equal(blocked.code, 'assistant-pending-limit');
  assert.ok(blocked.retryAfter > 0, 'il 429 delle richieste porta Retry-After');
});

test('una richiesta in attesa scade dopo sette giorni senza consumare il tetto', function () {
  assert.equal(A.REQUEST_EXPIRY_DAYS, 7);
  const day = 86400000;
  const t0 = 1000000;
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const request = A.createRequest(state, access, 'diary', { foodName: 'Avena', kcal: 300 }, t0 + 2000).request;
  assert.equal(A.expireRequests(state, t0 + 7 * day + 1999).withdrawn, 0, 'prima dei sette giorni la richiesta resta in attesa');
  assert.equal(A.findRequest(state, 'a1', request.id).status, A.STATUS.pending);
  const swept = A.expireRequests(state, t0 + 7 * day + 2000);
  assert.equal(swept.withdrawn, 1, 'dopo sette giorni la richiesta in attesa scade');
  assert.equal(swept.changed, true, 'la scadenza delle richieste si salva');
  const row = A.findRequest(state, 'a1', request.id);
  assert.equal(row.status, A.STATUS.withdrawn, 'la richiesta scaduta passa a ritirata');
  assert.equal(row.decidedBy, 'scadenza');
  assert.equal(A.pendingRequestsFor(state, 'a1', t0 + 7 * day + 3000).length, 0, 'la richiesta scaduta sparisce dall’elenco in attesa');
  assert.equal(A.pendingCountForAccess(state, access.id), 0, 'la richiesta scaduta non è più in attesa');
  const listed = A.requestsForAccess(state, access.id, 50, t0 + 7 * day + 3000);
  assert.equal(listed.length, 1, 'la richiesta ritirata resta nello storico dell’accesso');
  assert.equal(listed[0].status, A.STATUS.withdrawn);

  const otherState = fresh();
  const madeCap = A.createAccess(otherState, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, 1000000);
  const accessCap = A.findAccess(otherState, madeCap.token, 1001000);
  for (let i = 0; i < A.PENDING_PER_ACCESS; i += 1) {
    assert.equal(A.createRequest(otherState, accessCap, 'diary', { foodName: 'Voce ' + i, kcal: 100 }, 1002000 + i).ok, true);
  }
  const blocked = A.createRequest(otherState, accessCap, 'diary', { foodName: 'Oltre', kcal: 100 }, 1003000);
  assert.equal(blocked.status, 429, 'oltre il tetto la richiesta si rifiuta');
  assert.equal(A.pendingCountForAccess(otherState, accessCap.id), A.PENDING_PER_ACCESS, 'una richiesta respinta non consuma il tetto');
  const later = 1000000 + 7 * day + 5000;
  const afterExpiry = A.createRequest(otherState, accessCap, 'diary', { foodName: 'Dopo la scadenza', kcal: 100 }, later);
  assert.equal(afterExpiry.ok, true, 'le richieste scadute non consumano il tetto');
  assert.equal(A.pendingCountForAccess(otherState, accessCap.id), 1, 'resta solo la nuova richiesta in attesa');
});

test('una richiesta già confermata o rifiutata resta anche dopo sette giorni', function () {
  const day = 86400000;
  const t0 = 1000000;
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const access = A.findAccess(state, made.token, t0 + 1000);
  const confirmed = A.createRequest(state, access, 'diary', { foodName: 'Pasta', kcal: 500 }, t0 + 2000).request;
  const rejected = A.createRequest(state, access, 'diary', { foodName: 'Bar', kcal: 200 }, t0 + 3000).request;
  const confirmedRow = A.findRequest(state, 'a1', confirmed.id);
  confirmedRow.status = A.STATUS.confirmed;
  confirmedRow.decidedAt = t0 + 4000;
  confirmedRow.decidedBy = 'atleta';
  const rejectedRow = A.findRequest(state, 'a1', rejected.id);
  rejectedRow.status = A.STATUS.rejected;
  rejectedRow.decidedAt = t0 + 5000;
  rejectedRow.decidedBy = 'atleta';
  const swept = A.expireRequests(state, t0 + 8 * day);
  assert.equal(swept.withdrawn, 0, 'le richieste già decise non si toccano');
  assert.equal(A.findRequest(state, 'a1', confirmed.id).status, A.STATUS.confirmed, 'una richiesta confermata resta confermata');
  assert.equal(A.findRequest(state, 'a1', rejected.id).status, A.STATUS.rejected, 'una richiesta rifiutata resta rifiutata');
});

test('un accesso che scade entro sette giorni è in scadenza; revocato o ruotato non c’è', function () {
  assert.equal(A.EXPIRY_NOTICE_DAYS, 7);
  const t0 = 1000000;
  const day = 86400000;
  const state = fresh();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  assert.equal(A.expiringAccesses(state, t0 + 22 * day).length, 0, 'a otto giorni dalla scadenza non è ancora in scadenza');
  const due = A.expiringAccesses(state, t0 + 23 * day);
  assert.equal(due.length, 1, 'a sette giorni dalla scadenza l’accesso è in scadenza');
  assert.equal(due[0].id, made.access.id);
  assert.equal(A.expiringAccesses(state, t0 + 30 * day).length, 0, 'scaduto non è più in scadenza');

  const revokedState = fresh();
  const revokedMade = A.createAccess(revokedState, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  const revokedAccess = A.findAccess(revokedState, revokedMade.token, t0 + 1);
  A.revokeAccess(revokedState, 'a1', revokedAccess.id, t0 + 1000);
  assert.equal(A.expiringAccesses(revokedState, t0 + 23 * day).length, 0, 'un accesso revocato non è in scadenza');

  const rotatedState = fresh();
  const rotatedMade = A.createAccess(rotatedState, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  const rotatedAccess = A.findAccess(rotatedState, rotatedMade.token, t0 + 1);
  A.rotateAccess(rotatedState, 'a1', rotatedAccess.id, t0 + 2000);
  assert.equal(A.expiringAccesses(rotatedState, t0 + 23 * day).length, 0, 'il vecchio accesso ruotato non manda l’avviso');
});

test('l’avviso di scadenza apre il riquadro «Accessi per assistenti»', function () {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(app, /'assistant-expiry': 'diario'/, 'il clic sul push non apre il Diario');
  assert.match(app, /FCAssistants\.openPanel/, 'il clic sul push non apre il riquadro degli accessi');
  assert.match(ui, /openPanel: openManagePanel/, 'manca l’apertura del riquadro degli accessi');
  assert.match(ui, /assistant-expiry/, 'il tocco sull’avviso di scadenza non apre il riquadro');
  assert.match(channels, /assistant-expiry/, 'l’avviso di scadenza in app non si può toccare');
  assert.match(routes, /kind: 'assistant-expiry'/, 'l’avviso di scadenza non porta il tipo giusto');
  assert.match(server, /assistantRoutes\.runExpiryReminders\(/, 'il lavoro periodico non cerca gli accessi in scadenza');
  assert.match(server, /assistantExpiry: assistantExpiry\.sent/, 'il giro non riporta gli avvisi di scadenza');
});

test('il riquadro degli accessi mostra il tetto e quanto resta', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  assert.match(ui, /Tetto chiamate MCP:/, 'manca il tetto delle chiamate MCP');
  assert.match(ui, /Tetto chiamate MCP al giorno:/, 'manca il tetto giornaliero delle chiamate MCP');
  assert.match(ui, /Tetto richieste in attesa:/, 'manca il tetto delle richieste in attesa');
  assert.match(ui, /restano /, 'manca quanto resta');
  assert.match(ui, /rateRemaining/, 'manca il calcolo delle chiamate rimaste');
  assert.match(ui, /dailyRemaining/, 'manca il calcolo delle chiamate rimaste oggi');
  assert.match(ui, /callsPerDay/, 'manca il tetto giornaliero dal server');
  assert.match(ui, /pendingRemaining/, 'manca il calcolo delle richieste rimaste');
});

test('gli esiti delle richieste di un accesso sono solo conteggi e non mescolano gli accessi', function () {
  const state = fresh();
  const t0 = 1000000;
  const one = A.createAccess(state, 'a1', { label: 'Scrive', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const two = A.createAccess(state, 'a1', { label: 'Altro', scopes: ['diary:write'], expiresInDays: 30 }, t0);
  const first = A.findAccess(state, one.token, t0 + 1);
  const second = A.findAccess(state, two.token, t0 + 1);
  const confirmed = A.createRequest(state, first, 'diary', { foodName: 'Confermata', kcal: 300 }, t0 + 1000).request;
  const rejected = A.createRequest(state, first, 'diary', { foodName: 'Rifiutata', kcal: 200 }, t0 + 2000).request;
  const withdrawn = A.createRequest(state, first, 'diary', { foodName: 'Ritirata', kcal: 100 }, t0 + 3000).request;
  A.createRequest(state, first, 'diary', { foodName: 'In attesa', kcal: 150 }, t0 + 4000);
  A.createRequest(state, second, 'diary', { foodName: 'Altro accesso', kcal: 250 }, t0 + 5000);
  A.findRequest(state, 'a1', confirmed.id).status = A.STATUS.confirmed;
  A.findRequest(state, 'a1', rejected.id).status = A.STATUS.rejected;
  A.findRequest(state, 'a1', withdrawn.id).status = A.STATUS.withdrawn;
  const outcomes = A.requestOutcomesForAccess(state, first.id);
  assert.deepEqual(outcomes, { confirmed: 1, rejected: 1, withdrawn: 1, pending: 1 }, 'gli esiti contano confermate, rifiutate, ritirate e in attesa');
  assert.ok(Object.values(outcomes).every(function (value) { return typeof value === 'number'; }), 'sono solo conteggi');
  assert.equal(JSON.stringify(outcomes).includes('Confermata'), false, 'senza il contenuto delle richieste');
  assert.deepEqual(A.requestOutcomesForAccess(state, second.id), { confirmed: 0, rejected: 0, withdrawn: 0, pending: 1 }, 'un altro accesso ha i propri conteggi');
  assert.deepEqual(A.requestOutcomesForAccess(state, 'aa_inventato'), { confirmed: 0, rejected: 0, withdrawn: 0, pending: 0 });
  assert.equal(A.pendingCountForAccess(state, first.id), 1, 'il numero di richieste in attesa resta quello del tetto');
});

test('il riquadro degli accessi mostra gli esiti delle richieste per accesso', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(routes, /requestOutcomesForAccess\(/, 'il server non legge gli esiti per accesso');
  assert.match(routes, /outcomes: outcomes/, 'le rotte non portano gli esiti dell’accesso');
  assert.match(ui, /Esiti delle richieste:/, 'il riquadro non mostra gli esiti delle richieste');
  assert.match(ui, /confermate · /, 'manca il conteggio delle richieste confermate');
  assert.match(ui, /rifiutate · /, 'manca il conteggio delle richieste rifiutate');
  assert.match(ui, /ritirate · /, 'manca il conteggio delle richieste ritirate');
  assert.match(ui, /in attesa<\/div>/, 'manca il conteggio delle richieste in attesa');
  assert.match(ui, /a\.outcomes/, 'il riquadro non legge gli esiti dell’accesso');
  assert.match(ui, /outcomePending/, 'il riquadro non legge le richieste in attesa dagli esiti');
});

test('l’assistente legge il piano gara approvato e ne chiede un cambio con anteprima', function () {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  assert.match(routes, /name: 'get_race_plan'/, 'manca lo strumento per leggere il piano gara');
  assert.match(routes, /name: 'request_race_change'/, 'manca lo strumento per chiedere un cambio al piano gara');
  assert.match(routes, /scope: 'race:read'/, 'get_race_plan non chiede lo scope race:read');
  assert.match(routes, /scope: 'race:write'/, 'request_race_change non chiede lo scope race:write');
  assert.match(routes, /status === 'approved'/, 'la lettura e la conferma devono guardare solo i piani approvati');
  assert.match(ui, /Piano gara · «/, 'l’anteprima del piano gara non si mostra nel riquadro');
  assert.match(ui, /Il piano gara cambierà solo alla conferma\./, 'l’anteprima non dice che il piano gara cambia alla conferma');
  assert.match(ui, /raceRowsList\(/, 'l’anteprima non mostra i rifornimenti proposti');
  assert.match(ui, /Array\.isArray\(r\.raceStrategies\)/, 'la conferma non applica i piani gara aggiornati');
});
