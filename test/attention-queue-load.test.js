'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const product = require('../product.js');

test('coda staff: 200 atleti sintetici, motivi spiegati e ordine stabile', () => {
  const today = '2026-12-22';
  const athletes = Array.from({ length: 200 }, (_, i) => ({
    id: 'a' + i,
    name: 'Atleta ' + String(i).padStart(3, '0'),
    foodLog: i % 3 ? [{ date: today, meal: 'Colazione', kcal: 500 }] : [],
    checkins: i % 4 ? [{ date: today, weight: 70 }] : [],
    notes: i % 10 === 0 ? [{ author: 'atleta', text: 'ciao' }] : [],
    planRequests: i % 25 === 0 ? [{ status: 'open' }] : [],
    sessionChanges: i % 20 === 0 ? [{ date: today, from: 'intenso', to: 'riposo' }] : [],
    remainingAdjustments: i % 20 === 5 ? [{ date: today, status: 'rejected', deviation: 320 }] : [],
    integrations: i % 30 === 0 ? { strava: { lastError: 'revocato' } } : {}
  }));
  const started = Date.now();
  const queue = product.attentionQueue(athletes, today, { limit: 50 });
  const elapsed = Date.now() - started;
  assert.equal(queue.athletes, 200);
  assert.equal(queue.rows.length, 50);
  assert.ok(queue.total > 50);
  assert.ok(elapsed < 1000, 'coda troppo lenta: ' + elapsed + 'ms');
  for (let i = 1; i < queue.rows.length; i++) {
    assert.ok(queue.rows[i].priority >= queue.rows[i - 1].priority, 'priorità crescente');
  }
  assert.ok(queue.rows.every(r => r.reasons.length >= 1 && r.reasons.every(x => x.length > 8)));
  assert.ok(queue.rows.some(r => r.reasons.some(x => /Seduta di oggi cambiata/.test(x))));
  assert.ok(queue.rows.some(r => r.reasons.some(x => /rifiutata oggi/.test(x))));
  const again = product.attentionQueue(athletes, today, { limit: 50 });
  assert.deepEqual(again.rows.map(r => r.athleteId), queue.rows.map(r => r.athleteId));
});
