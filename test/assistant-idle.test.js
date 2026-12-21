'use strict';

/* Avviso di accesso rimasto senza uso: quando un accesso per assistenti
   attivo non viene usato da trenta giorni, l'atleta riceve un avviso in app
   (e Web Push se lo ha attivato) con il nome dell'accesso e l'ultimo uso.
   Lo stesso accesso non lo ripete per la stessa attesa; un accesso usato di
   nuovo, revocato, ruotato o scaduto non ne manda altri, e il tocco apre il
   riquadro «Accessi per assistenti». */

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

function romeDay(at) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(at));
}

function romeTime(at) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(new Date(at));
}

test('un accesso attivo senza uso da trenta giorni entra in avviso, non prima', function () {
  assert.equal(A.IDLE_NOTICE_DAYS, 30);
  const state = fresh();
  const t0 = Date.now();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  assert.equal(made.ok, true);
  assert.equal(A.idleAccesses(state, t0 + 30 * DAY - 1).length, 0, 'un millisecondo prima di trenta giorni non c’è');
  const due = A.idleAccesses(state, t0 + 30 * DAY);
  assert.equal(due.length, 1, 'dopo trenta giorni senza uso l’accesso è in avviso');
  assert.equal(due[0].id, made.access.id);
  assert.equal(due[0].athleteId, 'a1');
  assert.equal(due[0].label, 'Claude');
  assert.equal(due[0].lastUsedAt, 0, 'un accesso mai usato porta l’ultimo uso a zero');

  /* Usarlo di nuovo fa ripartire l’attesa dall’ultimo uso, non dalla creazione. */
  const usedAt = t0 + 10 * DAY;
  const row = A.findAccess(state, made.token, usedAt);
  assert.equal(A.touchAccess(row, usedAt), true);
  assert.equal(A.idleAccesses(state, t0 + 30 * DAY).length, 0, 'usato dieci giorni fa, l’accesso non è ancora in avviso');
  assert.equal(A.idleAccesses(state, usedAt + 30 * DAY - 1).length, 0, 'l’attesa conta dall’ultimo uso');
  const again = A.idleAccesses(state, usedAt + 30 * DAY);
  assert.equal(again.length, 1, 'dopo trenta giorni dall’ultimo uso torna in avviso');
  assert.equal(again[0].lastUsedAt, usedAt, 'l’avviso porta l’ultimo uso');
});

test('un accesso sospeso, revocato, ruotato o scaduto non entra in avviso', function () {
  const t0 = Date.now();
  const t = t0 + 1000;

  const pausedState = fresh();
  const paused = A.createAccess(pausedState, 'a1', { label: 'Sospeso', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(pausedState, 'a1', paused.access.id, t);
  assert.equal(A.idleAccesses(pausedState, t0 + 35 * DAY).length, 0, 'un accesso sospeso non è attivo');

  const revokedState = fresh();
  const revoked = A.createAccess(revokedState, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.revokeAccess(revokedState, 'a1', revoked.access.id, t0 + DAY);
  assert.equal(A.idleAccesses(revokedState, t0 + 35 * DAY).length, 0, 'un accesso revocato non manda l’avviso');

  const rotatedState = fresh();
  const rotated = A.createAccess(rotatedState, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  const turned = A.rotateAccess(rotatedState, 'a1', rotated.access.id, t0 + 2 * DAY);
  assert.equal(turned.ok, true);
  const afterRotation = A.idleAccesses(rotatedState, t0 + 2 * DAY + 29 * DAY);
  assert.equal(afterRotation.length, 0, 'il nuovo accesso nato dalla rotazione aspetta i suoi trenta giorni');
  assert.equal(A.idleAccesses(rotatedState, t0 + 35 * DAY).length, 1, 'solo il nuovo accesso entra in avviso');
  assert.equal(A.idleAccesses(rotatedState, t0 + 35 * DAY)[0].id, turned.access.id, 'il vecchio accesso ruotato resta fuori');

  const expiredState = fresh();
  const expired = A.createAccess(expiredState, 'a1', { label: 'Scaduto', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  assert.equal(expired.ok, true);
  A.touchAccess(A.findAccess(expiredState, expired.token, t0 + 5000), t0 + 5000);
  assert.equal(A.idleAccesses(expiredState, t0 + 35 * DAY).length, 0, 'un accesso scaduto non manda l’avviso');
});

test('runIdleReminders avvisa una volta per attesa e non ripete finché resta senza uso', function () {
  const state = fresh();
  const t0 = Date.now();
  const made = A.createAccess(state, 'a1', { label: 'Claude', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  const ctx = noticeCtx(state);

  const early = routes.runIdleReminders(ctx, t0 + 30 * DAY - 1);
  assert.equal(early.sent, 0, 'prima di trenta giorni non nasce l’avviso');
  assert.equal(state.notifications.length, 0);

  const first = routes.runIdleReminders(ctx, t0 + 30 * DAY);
  assert.equal(first.sent, 1, 'a trenta giorni senza uso nasce un avviso');
  assert.equal(state.notifications.length, 1);
  const notice = state.notifications[0];
  assert.equal(notice.kind, 'assistant-idle');
  assert.equal(notice.to, 'a1');
  assert.equal(notice.meta.accessId, made.access.id);
  assert.equal(notice.meta.requester, 'Claude');
  assert.equal(notice.meta.lastUsedAt, 0);
  assert.equal(notice.meta.idleSince, t0, 'l’attesa di un accesso mai usato parte dalla creazione');
  assert.equal(notice.meta.days, 30);
  assert.match(notice.text, /Claude/, 'l’avviso porta il nome dell’accesso');
  assert.match(notice.text, /è attivo da 30 giorni e non è mai stato usato/);
  assert.match(notice.text, /Apri Diario → Accessi per assistenti/, 'l’avviso dice dove aprire il riquadro');

  const second = routes.runIdleReminders(ctx, t0 + 31 * DAY);
  assert.equal(second.sent, 0, 'lo stesso accesso non lo ripete per la stessa attesa');
  assert.equal(state.notifications.length, 1);

  /* Usarlo di nuovo chiude l’attesa: nessun altro avviso finché non ne
     passano altri trenta dall’uso. */
  const usedAt = t0 + 32 * DAY;
  A.touchAccess(A.findAccess(state, made.token, usedAt), usedAt);
  const afterUse = routes.runIdleReminders(ctx, usedAt + 29 * DAY);
  assert.equal(afterUse.sent, 0, 'un accesso usato di nuovo non manda altri avvisi');
  assert.equal(state.notifications.length, 1);

  const nextIdle = routes.runIdleReminders(ctx, usedAt + 30 * DAY);
  assert.equal(nextIdle.sent, 1, 'una nuova attesa di trenta giorni avvisa di nuovo');
  assert.equal(state.notifications.length, 2);
  const next = state.notifications[1];
  assert.equal(next.kind, 'assistant-idle');
  assert.equal(next.meta.accessId, made.access.id);
  assert.equal(next.meta.lastUsedAt, usedAt);
  assert.equal(next.meta.idleSince, usedAt, 'la nuova attesa parte dall’ultimo uso');
  assert.match(next.text, /non viene usato da 30 giorni/);
  assert.match(next.text, /l’ultimo uso è del \d{4}-\d{2}-\d{2} alle \d{2}:\d{2}/, 'l’avviso porta l’ultimo uso');
  assert.ok(next.text.includes(romeDay(usedAt) + ' alle ' + romeTime(usedAt)), 'la data dell’ultimo uso è quella italiana');
  assert.match(routes.idleNoticeText({ label: 'Claude' }, usedAt, usedAt + 45 * DAY), /non viene usato da 45 giorni/);
  assert.match(routes.idleNoticeText({ label: 'Claude', createdAt: t0 }, 0, t0 + 31 * DAY), /è attivo da 31 giorni e non è mai stato usato/);
});

test('runIdleReminders non avvisa revocati, ruotati, scaduti o sospesi e manda ciascun avviso al proprio atleta', function () {
  const state = fresh();
  const t0 = Date.now();
  const revoked = A.createAccess(state, 'a1', { label: 'Revocato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.revokeAccess(state, 'a1', revoked.access.id, t0 + DAY);
  const paused = A.createAccess(state, 'a1', { label: 'Sospeso', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.pauseAccess(state, 'a1', paused.access.id, t0 + DAY);
  const expired = A.createAccess(state, 'a1', { label: 'Scaduto', scopes: ['diary:read'], expiresInDays: 30 }, t0);
  assert.equal(expired.ok, true);
  const rotated = A.createAccess(state, 'a1', { label: 'Ruotato', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  A.rotateAccess(state, 'a1', rotated.access.id, t0 + DAY);
  const other = A.createAccess(state, 'a2', { label: 'Bruno', scopes: ['diary:read'], expiresInDays: 365 }, t0);
  const ctx = noticeCtx(state);
  const result = routes.runIdleReminders(ctx, t0 + 30 * DAY + 12 * 60 * 60 * 1000);
  assert.equal(result.sent, 1, 'solo l’accesso attivo e senza uso da trenta giorni fa nascere l’avviso');
  assert.equal(state.notifications.length, 1);
  assert.equal(state.notifications[0].to, 'a2', 'l’avviso va all’atleta dell’accesso');
  assert.equal(state.notifications[0].meta.accessId, other.access.id);
  assert.match(state.notifications[0].text, /Bruno/);
});

test('l’avviso di accesso senza uso apre il riquadro «Accessi per assistenti»', function () {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const channels = fs.readFileSync(path.join(__dirname, '..', 'extras-channels.js'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '..', 'routes', 'assistant.js'), 'utf8');
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(app, /'assistant-idle': 'diario'/, 'il clic sul push non apre il Diario');
  assert.match(app, /kind === 'assistant-idle'/, 'il clic sul push non apre il riquadro degli accessi');
  assert.match(ui, /assistant-idle/, 'il tocco sull’avviso non apre il riquadro');
  assert.match(channels, /assistant-idle/, 'l’avviso in app non si può toccare');
  assert.match(routes, /kind: 'assistant-idle'/, 'l’avviso non porta il tipo giusto');
  assert.match(routes, /idleNoticeText\(/, 'manca il testo dell’avviso di accesso senza uso');
  assert.match(routes, /runIdleReminders\(/, 'manca il giro degli avvisi di accesso senza uso');
  assert.match(server, /assistantRoutes\.runIdleReminders\(/, 'il lavoro periodico non cerca gli accessi senza uso da trenta giorni');
  assert.match(server, /assistantIdle: assistantIdle\.sent/, 'il giro non riporta gli avvisi di accesso senza uso');
  assert.match(server, /assistantIdle\.sent \|\| assistantIdle\.swept/, 'gli avvisi di accesso senza uso non si salvano');
  assert.match(server, /pushNotificationTo\(\(meta && meta\.kind\) \|\| 'message', to, text, meta\)/, 'l’avviso in app non diventa anche Web Push');
});
