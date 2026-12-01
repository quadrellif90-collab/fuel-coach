'use strict';
/* Il contrasto dei tre temi si misura, non si guarda a occhio. Le coppie
   scelte sono quelle che il tema garantisce per costruzione: se un colore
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

test('i colori di base predefiniti garantiscono il testo leggibile nei due temi', function () {
  const pairs = {
    dark: [['muted', 'bg'], ['accent', 'bg'], ['panel-muted', 'panel']],
    light: [['ink', 'bg'], ['muted', 'bg'], ['accent', 'bg']]
  };
  ['dark', 'light'].forEach(function (mode) {
    const tokens = theme.tokens(theme.DEFAULT_PALETTE, mode);
    pairs[mode].forEach(function (pair) {
      const value = ratio(tokens, pair[0], pair[1]);
      assert.ok(value >= 4.5, mode + ': ' + pair[0] + ' su ' + pair[1] + ' = ' + value.toFixed(2) + ':1');
    });
  });
});

test('con una tavolozza difficile i colori restano validi e il tema regge', function () {
  const palettes = [
    ['rosso ovunque', { cream: '#B42A24', red: '#B42A24', charcoal: '#B42A24' }],
    ['tutto chiaro', { cream: '#FAFAF0', red: '#F4ECDD', charcoal: '#F4ECDD' }],
    ['tutto scuro', { cream: '#2A2C2E', red: '#1A1A1A', charcoal: '#101010' }]
  ];
  palettes.forEach(function (row) {
    ['dark', 'light'].forEach(function (mode) {
      const tokens = theme.tokens(row[1], mode);
      assert.ok(theme.isHex(tokens['bg']), row[0] + ' ' + mode + ': sfondo non valido');
      assert.ok(theme.isHex(tokens['ink']), row[0] + ' ' + mode + ': testo non valido');
      assert.ok(theme.contrast(tokens['ink'], tokens['bg']) > 1, 'testo e sfondo non sono lo stesso colore');
    });
  });
});

test('i tre temi usano solo colori esadecimali validi', function () {
  ['dark', 'light'].forEach(function (mode) {
    const tokens = theme.tokens(theme.DEFAULT_PALETTE, mode);
    ['bg', 'card', 'ink', 'muted', 'line', 'accent', 'field'].forEach(function (key) {
      assert.ok(theme.isHex(tokens[key]), mode + ': ' + key + ' non è un colore valido');
    });
  });
});
