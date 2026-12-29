/* Fuel Coach — modalità cucina di una ricetta.
   Funzioni pure condivise server (require) e browser (window.FCCooking):
   dividono il procedimento in passi, riconoscono il tempo indicato in un passo
   per proporre il timer, preparano gli ingredienti porzionati e calcolano
   l'avanzamento. Non modificano la ricetta e non toccano l'archivio. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.FCCooking = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SNAPSHOT_KEY = 'fuel-coach-cooking-v1';

  function clean(value) {
    return String(value == null ? '' : value).replace(/\r\n?/g, '\n');
  }

  function stripMarker(line) {
    return String(line || '')
      .replace(/^\s*(?:[-–—•*]+|\d+[\.\)])\s+/, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* Il procedimento è fatto di righe (una per passo) o, se sta in un solo
     paragrafo, di frasi: ogni passo resta separato e nell'ordine scritto. */
  function splitSteps(instructions) {
    var lines = clean(instructions).split('\n').map(stripMarker).filter(Boolean);
    if (lines.length > 1) return lines;
    if (!lines.length) return [];
    var sentences = lines[0]
      .replace(/([.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9])/g, '$1\n')
      .split('\n')
      .map(function (sentence) { return sentence.trim(); })
      .filter(Boolean);
    return sentences.length > 1 ? sentences : lines;
  }

  function numberValue(raw) {
    return Number(String(raw || '').replace(',', '.'));
  }

  /* Tempo indicato nel testo del passo (minuti, ore, secondi): per un
     intervallo come «4-5 minuti» vale il valore più alto. Senza tempo
     indicato restituisce 0, così non si inventa una durata. */
  function durationSeconds(text) {
    var value = clean(text).toLowerCase();
    var total = 0;
    var hours = /(\d+(?:[.,]\d+)?)\s*(?:ore|ora|h)\b/.exec(value);
    if (hours) total += numberValue(hours[1]) * 3600;
    var minutes = /(\d+(?:[.,]\d+)?)\s*(?:[-–—]\s*(\d+(?:[.,]\d+)?)\s*)?(?:minuti|minuto|min)\b/.exec(value);
    if (minutes) total += Math.max(numberValue(minutes[1]), minutes[2] ? numberValue(minutes[2]) : 0) * 60;
    var seconds = /(\d+)\s*(?:secondi|secondo|sec)\b/.exec(value);
    if (seconds) total += Number(seconds[1]);
    if (!total) return 0;
    return Math.max(5, Math.min(7200, Math.round(total)));
  }

  function formatClock(totalSeconds) {
    var value = Math.max(0, Math.round(Number(totalSeconds) || 0));
    var minutes = Math.floor(value / 60);
    var seconds = value % 60;
    return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
  }

  /* Fotografia autonoma della ricetta per la modalità cucina: ingredienti
     già porzionati (grammi scalati), passi e timer proposto. Nessun dato
     dell'archivio viene modificato. */
  function buildSession(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var ingredients = [];
    (Array.isArray(raw.ingredients) ? raw.ingredients : []).forEach(function (ing) {
      if (!ing) return;
      var grams = Number(ing.grams);
      var name = String(ing.name || '').trim().slice(0, 120);
      if (!name || !isFinite(grams) || grams <= 0) return;
      ingredients.push({ name: name, grams: Math.round(grams * 10) / 10 });
    });
    var steps = splitSteps(raw.instructions).map(function (text, index) {
      return { number: index + 1, text: text.slice(0, 600), timerSeconds: durationSeconds(text) };
    });
    var servings = Number(raw.servings);
    var factor = Number(raw.factor);
    return {
      id: String(raw.id || ''),
      kind: raw.kind === 'assigned' ? 'assigned' : 'recipe',
      name: String(raw.name || 'Ricetta').trim().slice(0, 120) || 'Ricetta',
      meal: String(raw.meal || '').trim().slice(0, 60),
      servings: isFinite(servings) && servings > 0 ? Math.round(servings * 10) / 10 : 1,
      factor: isFinite(factor) && factor > 0 ? Math.round(factor * 100) / 100 : 1,
      ingredients: ingredients,
      steps: steps,
      stepCount: steps.length,
      savedAt: Date.now()
    };
  }

  function stepAt(session, index) {
    var steps = session && Array.isArray(session.steps) ? session.steps : [];
    if (!steps.length) return null;
    var n = Number(index) || 0;
    if (n < 0) n = 0;
    if (n > steps.length - 1) n = steps.length - 1;
    return steps[n];
  }

  function progressOf(session, index) {
    var steps = session && Array.isArray(session.steps) ? session.steps : [];
    var total = steps.length;
    if (!total) return { step: 0, total: 0, percent: 0 };
    var n = Math.max(0, Math.min(total - 1, Number(index) || 0));
    return { step: n + 1, total: total, percent: Math.round(((n + 1) / total) * 100) };
  }

  return {
    SNAPSHOT_KEY: SNAPSHOT_KEY,
    splitSteps: splitSteps,
    durationSeconds: durationSeconds,
    formatClock: formatClock,
    buildSession: buildSession,
    stepAt: stepAt,
    progressOf: progressOf
  };
});
