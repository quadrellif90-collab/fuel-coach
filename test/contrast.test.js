'use strict';
/* Il contrasto della tavolozza sola si misura, non si guarda a occhio. Le coppie
   scelte sono quelle che la tavolozza garantisce per costruzione: se un colore
   scende sotto il rapporto 4,5:1 la CI diventa rossa. */

const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

function ratio(tokens, fg, bg) {
  return theme.contrast(tokens[fg], tokens[bg]);
}

test('il rapporto di contrasto è quello di WCAG', function () {
  assert.equal(Math.round(theme.contrast('#000000', '#FFFFFF')), 21);
  assert.equal(theme.contrast('#FFFFFF', '#FFFFFF'), 1);
});

test('i colori di base predefiniti garantiscono il testo leggibile sulla tavolozza sola', function () {
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  const pairs = [['ink', 'bg'], ['muted', 'bg'], ['accent', 'bg'], ['panel-muted', 'panel'], ['panel-accent', 'panel']];
  pairs.forEach(function (pair) {
    const value = ratio(tokens, pair[0], pair[1]);
    assert.ok(value >= 4.5, pair[0] + ' su ' + pair[1] + ' = ' + value.toFixed(2) + ':1');
  });
});

test('con una tavolozza difficile i colori restano validi e la tavolozza regge', function () {
  const palettes = [
    ['tutto chiaro', { cream: '#FAFAF0', red: '#F4ECDD', charcoal: '#F4ECDD' }],
    ['tutto scuro', { cream: '#2A2C2E', red: '#1A1A1A', charcoal: '#101010' }],
    ['rosso ovunque', { cream: '#B42A24', red: '#B42A24', charcoal: '#B42A24' }]
  ];
  palettes.forEach(function (row) {
    const tokens = theme.tokens(row[1]);
    assert.ok(theme.isHex(tokens['bg']), row[0] + ': sfondo non valido');
    assert.ok(theme.isHex(tokens['ink']), row[0] + ': testo non valido');
    assert.ok(theme.isHex(tokens['accent']), row[0] + ': accento non valido');
    assert.ok(theme.contrast(tokens['ink'], tokens['bg']) > 1, 'testo e sfondo non sono lo stesso colore');
    assert.ok(theme.contrast(tokens['accent'], tokens['bg']) >= 4.5, row[0] + ': l’accento scende sotto 4,5:1');
  });
});

test('la tavolozza sola usa solo colori esadecimali validi', function () {
  const tokens = theme.tokens(theme.DEFAULT_PALETTE);
  ['bg', 'card', 'ink', 'muted', 'line', 'accent', 'field', 'panel', 'gold', 'danger', 'ok'].forEach(function (key) {
    assert.ok(theme.isHex(tokens[key]), key + ' non è un colore valido');
  });
});
