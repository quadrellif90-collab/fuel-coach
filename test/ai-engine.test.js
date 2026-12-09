'use strict';
/* Il motore dell'assistente, ruolo per ruolo: la proposta nasce dal testo che il
   fornitore restituisce, si normalizza sugli alimenti e sui giorni veri, e si
   applica **solo** con l'approvazione. Si prova con una risposta finta — la
   stessa forma JSON che il fornitore deve dare — così il motore si esegue per
   tutti senza rete, senza chiavi e senza credito.

   La chiamata al fornitore (HTTPS, chiave della persona) resta in
   `routes/ai.js` e non si esegue da qui: quello che si prova è ciò che il
   motore fa con la risposta, cioè tutto il resto. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../ai.js');

function archive() {
  return {
    foods: [
      { id: 'f1', name: 'Pasta', category: 'Cereali', kcal: 350, p: 12, c: 70, fat: 2 },
      { id: 'f2', name: 'Petto di pollo', category: 'Carne', kcal: 165, p: 31, c: 0, fat: 3.6 }
    ],
    schemes: [{ id: 's1', name: 'Base', load: 'moderato', meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 100 }] }] }],
    athletes: [{ id: 'a1', name: 'Anna', week: [null, null, null, null, null, null, null], dayLoad: ['moderato', 'moderato', 'moderato', 'moderato', 'moderato', 'moderato', 'moderato'] }],
    nutritionPresets: {},
    calendar: { events: [] }
  };
}

const TRAINING_ANSWER = JSON.stringify({
  title: 'Settimana del motore',
  sessions: [{ day: 1, title: 'Rulli', sport: 'ciclismo', minutes: 60, load: 'intenso', note: '' }]
});
const NUTRITION_ANSWER = JSON.stringify({
  title: 'Giorno del motore',
  load: 'intenso',
  meals: [{ name: 'Pranzo', items: [{ foodId: 'f1', grams: 120 }] }],
  assignDay: 1,
  asPreset: true
});

const ROLES = [
  { role: 'coach', domains: ['training'], answers: { training: TRAINING_ANSWER } },
  { role: 'nutrizionista', domains: ['nutrition'], answers: { nutrition: NUTRITION_ANSWER } },
  { role: 'nutricoach', domains: ['nutrition', 'training'], answers: { nutrition: NUTRITION_ANSWER, training: TRAINING_ANSWER } },
  { role: 'admin', domains: ['nutrition', 'training'], answers: { nutrition: NUTRITION_ANSWER, training: TRAINING_ANSWER } },
  { role: 'atleta', domains: ['training'], answers: { training: TRAINING_ANSWER } }
];

test('il motore propone e applica per ogni ruolo, senza rete', function () {
  ROLES.forEach(function (entry) {
    assert.deepEqual(A.domainsFor(entry.role).slice().sort(), entry.domains.slice().sort(), entry.role + ': ambiti');

    entry.domains.forEach(function (domain) {
      /* 1. Il contesto chiuso e i messaggi: solo alimenti e giorni veri. */
      const context = A.buildContext(archive(), { id: 'a1', name: 'Anna', goal: 'gara' }, domain);
      const messages = A.buildMessages({ domain: domain, brief: 'brief di prova', context: context });
      assert.equal(messages.length, 2, entry.role + '/' + domain + ': due messaggi');
      assert.ok(context.foodIds.indexOf('f1') >= 0, entry.role + '/' + domain + ': gli alimenti veri sono nel contesto');

      /* 2. La risposta del fornitore si normalizza: niente entra se non è
         previsto, e ciò che resta è un piano con i riferimenti veri. */
      const parsed = A.parseProposal(entry.answers[domain], { domain: domain, context: context });
      assert.equal(parsed.error, undefined, entry.role + '/' + domain + ': ' + (parsed.error || ''));
      assert.equal(parsed.value.kind, domain);

      /* 3. Applicare è l'unico punto che scrive, e lo fa con l'approvazione. */
      const state = archive();
      let step = 0;
      const applied = A.applyProposal(state, parsed.value, {
        athleteId: 'a1',
        today: '2026-12-02',
        by: entry.role,
        at: 7,
        idFor: function (prefix) { step += 1; return prefix + '_' + step; }
      });
      assert.equal(applied.error, undefined, entry.role + '/' + domain + ': ' + (applied.error || ''));
      assert.equal(applied.kind, domain, entry.role + ': il piano applicato è quello dell’ambito');

      if (domain === 'training') {
        assert.equal(state.calendar.events.length, 1, entry.role + ': una seduta in calendario');
        assert.equal(state.calendar.events[0].type, 'allenamento');
        assert.deepEqual(state.calendar.events[0].athleteIds, ['a1']);
        assert.equal(state.athletes[0].dayLoad[1], 'intenso', entry.role + ': il carico del giorno');
      } else {
        assert.equal(state.schemes.length, 2, entry.role + ': lo schema nuovo si aggiunge');
        assert.equal(state.athletes[0].week[1], state.schemes[1].id, entry.role + ': la dieta del giorno');
        assert.equal(state.nutritionPresets.intenso, state.schemes[1].id, entry.role + ': il predefinito del carico');
        /* La dieta è nutrizione: applicarla non tocca il carico del giorno. */
        assert.notEqual(state.athletes[0].dayLoad[1], 'intenso', entry.role + ': il carico non segue la dieta');
      }
    });
  });
});

test('il motore rifiuta l’ambito di un altro ruolo, per ognuno', function () {
  ROLES.forEach(function (entry) {
    ['nutrition', 'training'].forEach(function (domain) {
      if (entry.domains.indexOf(domain) >= 0) return;
      assert.equal(A.allowed(entry.role, domain), false, entry.role + ' non propone ' + domain);
      const parsed = A.parseProposal(domain === 'training' ? TRAINING_ANSWER : NUTRITION_ANSWER, {
        domain: domain,
        context: A.buildContext(archive(), { id: 'a1', name: 'Anna' }, domain)
      });
      assert.equal(parsed.value.kind, domain, 'la risposta resta dell’ambito chiesto');
    });
  });
});

test('senza la chiave il motore resta spento e non espone niente', function () {
  const off = A.config({});
  assert.equal(off.configured, false, 'senza chiave non è configurato');
  ROLES.forEach(function (entry) {
    const state = archive();
    const context = A.buildContext(state, { id: 'a1', name: 'Anna' }, entry.domains[0]);
    const messages = A.buildMessages({ domain: entry.domains[0], brief: 'x', context: context });
    assert.equal(messages.length, 2, entry.role + ': i messaggi si compongono lo stesso');
    assert.equal(state.calendar.events.length, 0, entry.role + ': nessun piano cambia da sé');
    assert.equal(state.schemes.length, 1, entry.role + ': nessuno schema nasce da sé');
  });
});
