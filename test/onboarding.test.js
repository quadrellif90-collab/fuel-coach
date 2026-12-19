'use strict';
/* Primo accesso dell'atleta: tre passi con la loro prova nei dati. Non blocca
   nessuno e non è una valutazione: dice solo cosa manca. */

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../coaching.js');

test('i tre passi si accendono ognuno con il suo dato', function () {
  const full = C.onboardingSteps({ weight: 68, base: 2600, goal: 'gara', contact: { telegramChatId: '12345' } });
  assert.equal(full.done, 3);
  assert.equal(full.ready, true);
  assert.deepEqual(full.steps.map(function (step) { return step.key; }), ['dati', 'obiettivo', 'canali']);
  assert.match(full.steps[2].label, /app/, 'il passo dice che gli avvisi arrivano nell’app');
});

test('senza dati si vede cosa manca, passo per passo', function () {
  const empty = C.onboardingSteps({});
  assert.equal(empty.done, 0);
  assert.equal(empty.ready, false);
  assert.deepEqual(empty.steps.filter(function (step) { return !step.done; }).map(function (step) { return step.key; }), ['dati', 'obiettivo', 'canali']);
});

test('un canale vale anche se è nelle preferenze di notifica, e l’email non verificata non basta', function () {
  const notify = C.onboardingSteps({ weight: 68, base: 2600, goal: 'dimagrimento', notify: { channels: ['telegram'] } });
  assert.equal(notify.steps[2].done, true, 'il canale nelle preferenze conta');
  const emailOnly = C.onboardingSteps({ weight: 68, base: 2600, goal: 'gara', contact: { email: 'anna@example.test' } });
  assert.equal(emailOnly.steps[2].done, false, 'un’email non verificata non è un canale pronto');
  const half = C.onboardingSteps({ weight: 68 });
  assert.equal(half.steps[0].done, false, 'peso senza fabbisogno non chiude il passo');
  assert.equal(C.onboardingSteps(null).done, 0);
});
