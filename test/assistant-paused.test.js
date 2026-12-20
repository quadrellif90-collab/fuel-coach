'use strict';

/* Avviso di sospensione lunga: quando un accesso per assistenti resta
   sospeso da quattordici giorni, l'atleta riceve un avviso in app (e Web Push
   se attivo) con il nome dell'accesso. Lo stesso accesso non lo ripete finché
   resta sospeso; un accesso riattivato, revocato o ruotato non manda altri
   avvisi, e il tocco apre il riquadro «Accessi per assistenti». */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

const DAY = 24 * 60 * 60 * 1000;

function fresh() {
  return {
    athletes: [{ id: 'a1', name: 'Anna' }, { id: 'a2', name: 'Bruno' }],
    assistantAccesses: [], assistantRequests: [], notifications: [], audit: []
  };
}

function noticeCtx(state) {
  return {
    state: state,
    notify: function (to, text, meta) {
      const item = {
        id: 'n_' + (state.notifications.length + 1),
        kind: (meta && meta.kind) || 'message',
        to: to, text: text, meta: meta || {}, created: Date.now(), read: false
      };
      state.notifications.push(item);
      return item;
    }
  };
}

test('un accesso sospeso da quattordici giorni entra in avviso, non prima', function () {
  const state = fresh();
  const t0 = Date.now();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  const pausedAt = t0 + 1000;
  assert.equal(A.PAUSED_NOTICE_DAYS, 14);
  assert.equal(A.pauseAccess(state, 'a1', made.access.id, pausedAt).ok, true);
  assert.equal(A.pausedAccesses(state, pausedAt + 14 * DAY - 1).length, 0, 'un millisecondo prima di quattordici giorni non c’è');
  const due = A.pausedAccesses(state, pausedAt + 14 * DAY);
  assert.equal(due.length, 1, 'dopo quattordici giorni il accesso sospeso è in avviso');
  assert.equal(due[0].id, made.access.id);
  assert.equal(due[0].athleteId, 'a1');
  assert.equal(due[0].label, 'Claude');

  A.resumeAccess(state, 'a1', made.access.id, pausedAt + 15 * DAY);
  assert.equal(A.pausedAccesses(state, pausedAt + 16 * DAY).length, 0, 'un accesso riattivato non è più in avviso');

  const againAt = pausedAt + 20 * DAY;
  assert.equal(A.pauseAccess(state, 'a1', made.access.id, againAt).ok, true);
  assert.equal(A.pausedAccesses(state, againAt + 14 * DAY - 1).length, 0, 'una nuova sospensione ricomincia a contare');
  assert.equal(A.pausedAccesses(state, againAt + 14 * DAY).length, 1, 'una nuova sospensione dopo quattordici giorni è in avviso');
});

test('un accesso revocato, ruotato o scaduto non entra in avviso', function () {
  const t0 = Date.now();
  const t = t0 + 1000;

  const revokedState = fresh();
  const revoked = A.createAccess(revokedState, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(revokedState, 'a1', revoked.access.id, t);
  A.revokeAccess(revokedState, 'a1', revoked.access.id, t + DAY);
  assert.equal(A.pausedAccesses(revokedState, t + 14 * DAY).length, 0, 'un accesso revocato non manda l’avviso');

  const rotatedState = fresh();
  const rotated = A.createAccess(rotatedState, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(rotatedState, 'a1', rotated.access.id, t);
  const turned = A.rotateAccess(rotatedState, 'a1', rotated.access.id, t + DAY);
  assert.equal(turned.ok, true);
  assert.equal(A.pausedAccesses(rotatedState, t + 14 * DAY).length, 0, 'un accesso ruotato non manda l’avviso e il nuovo non è sospeso');

  const expiredState = fresh();
  const expired = A.createAccess(expiredState, 'a1', { label: 'Scaduto', scopes: ['diary:read'], expiresInDays: 30 }, t0 - 40 * DAY);
  A.pauseAccess(expiredState, 'a1', expired.access.id, t0 - 20 * DAY);
  assert.equal(A.pausedAccesses(expiredState, t0).length, 0, 'un accesso scaduto non manda l’avviso');
});

test('runPausedReminders avvisa una volta per sospensione e non ripete finché resta sospeso', function () {
  const state = fresh();
  const t0 = Date.now();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  const pausedAt = t0 + 1000;
  A.pauseAccess(state, 'a1', made.access.id, pausedAt);
  const ctx = noticeCtx(state);

  const early = routes.runPausedReminders(ctx, pausedAt + 14 * DAY - 1);
  assert.equal(early.sent, 0, 'prima di quattordici giorni non nasce l’avviso');
  assert.equal(state.notifications.length, 0);

  const first = routes.runPausedReminders(ctx, pausedAt + 14 * DAY);
  assert.equal(first.sent, 1, 'a quattordici giorni nasce un avviso');
  assert.equal(state.notifications.length, 1);
  const notice = state.notifications[0];
  assert.equal(notice.kind, 'assistant-paused');
  assert.equal(notice.to, 'a1');
  assert.equal(notice.meta.accessId, made.access.id);
  assert.equal(notice.meta.requester, 'Claude');
  assert.equal(notice.meta.pausedAt, pausedAt);
  assert.match(notice.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(notice.text, /sospeso da 14 giorni/);
  assert.match(notice.text, /Apri Diario → Accessi per assistenti/, 'l’avviso dice dove aprire il riquadro');
  assert.match(routes.pausedNoticeText({ label: 'Claude' }, pausedAt, pausedAt + 16 * DAY), /sospeso da 16 giorni/);

  const second = routes.runPausedReminders(ctx, pausedAt + 15 * DAY);
  assert.equal(second.sent, 0, 'lo stesso accesso non lo ripete mentre resta sospeso');
  assert.equal(state.notifications.length, 1);

  A.resumeAccess(state, 'a1', made.access.id, pausedAt + 16 * DAY);
  const afterResume = routes.runPausedReminders(ctx, pausedAt + 20 * DAY);
  assert.equal(afterResume.sent, 0, 'un accesso riattivato non manda altri avvisi');
  assert.equal(state.notifications.length, 1);

  const againAt = pausedAt + 21 * DAY;
  A.pauseAccess(state, 'a1', made.access.id, againAt);
  const again = routes.runPausedReminders(ctx, againAt + 14 * DAY);
  assert.equal(again.sent, 1, 'una nuova sospensione dopo quattordici giorni avvisa di nuovo');
  assert.equal(state.notifications.length, 2);
  assert.equal(state.notifications[1].meta.pausedAt, againAt);
});

test('runPausedReminders non avvisa revocati o ruotati e manda ciascun avviso al proprio atleta', function () {
  const state = fresh();
  const t0 = Date.now();
  const revoked = A.createAccess(state, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(state, 'a1', revoked.access.id, t0 + 1000);
  A.revokeAccess(state, 'a1', revoked.access.id, t0 + 2 * DAY);
  const rotated = A.createAccess(state, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(state, 'a1', rotated.access.id, t0 + 1000);
  A.rotateAccess(state, 'a1', rotated.access.id, t0 + 2 * DAY);
  const other = A.createAccess(state, 'a2', { label: 'Bruno', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(state, 'a2', other.access.id, t0 + 1000);
  const ctx = noticeCtx(state);
  const result = routes.runPausedReminders(ctx, t0 + 1000 + 14 * DAY);
  assert.equal(result.sent, 1, 'solo l’accesso ancora sospeso fa nascere l’avviso');
  assert.equal(state.notifications.length, 1);
  assert.equal(state.notifications[0].to, 'a2', 'l’avviso va all’atleta dell’accesso');
  assert.match(state.notifications[0].text, /Bruno/);
});

test('l’avviso di sospensione lunga apre il riquadro «Accessi per assistenti»', function () {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(app, /'assistant-paused': 'diario'/, 'il clic sul push non apre il Diario');
  assert.match(app, /kind === 'assistant-expiry' \|\| kind === 'assistant-daily' \|\| kind === 'assistant-paused'/, 'il clic sul push non apre il riquadro degli accessi');
  assert.match(ui, /assistant-paused/, 'il tocco sull’avviso di sospensione non apre il riquadro');
  assert.match(channels, /assistant-paused/, 'l’avviso di sospensione in app non si può toccare');
  assert.match(routes, /kind: 'assistant-paused'/, 'l’avviso di sospensione non porta il tipo giusto');
  assert.match(routes, /pausedNoticeText\(/, 'manca il testo dell’avviso di sospensione');
  assert.match(routes, /runPausedReminders\(/, 'manca il giro degli avvisi di sospensione');
  assert.match(server, /assistantRoutes\.runPausedReminders\(/, 'il lavoro periodico non cerca gli accessi sospesi da troppo');
  assert.match(server, /assistantPaused: assistantPaused\.sent/, 'il giro non riporta gli avvisi di sospensione');
  assert.match(server, /assistantPaused\.sent \|\| assistantPaused\.swept/, 'gli avvisi di sospensione non si salvano');
  assert.match(server, /pushNotificationTo\(\(meta && meta\.kind\) \|\| 'message', to, text, meta\)/, 'l’avviso in app non diventa anche Web Push');
});
