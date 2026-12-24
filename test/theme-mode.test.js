'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function browser(saved) {
  const storage = new Map(saved ? [['fc_palette', saved]] : []);
  const attrs = {};
  const vars = {};
  const listeners = {};
  const meta = { setAttribute: (key, value) => { meta[key] = value; } };
  const document = {
    documentElement: { getAttribute: key => attrs[key], setAttribute: (key, value) => { attrs[key] = value; }, style: { setProperty: (key, value) => { vars[key] = value; } } },
    querySelector: () => null,
    querySelectorAll: selector => selector.indexOf('theme-color') >= 0 ? [meta] : [],
    addEventListener: (name, fn) => { listeners[name] = fn; },
    dispatchEvent: event => { if (listeners[event.type]) listeners[event.type](event); }
  };
  const context = { document, Event, localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, window: { addEventListener: (name, fn) => { listeners[name] = fn; } } };
  context.self = context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../theme.js'), 'utf8'), context);
  context.FCTheme.boot();
  return { theme: context.FCTheme, attrs, vars, storage, listeners, meta };
}

test('all’avvio si applica la tavolozza sola, senza data-theme né modalità da scegliere', () => {
  const b = browser('');
  assert.equal(b.attrs['data-theme'], undefined, 'data-theme non si scrive più');
  assert.equal(b.attrs['data-workspace'], undefined, 'non c’è il tema della scheda');
  assert.equal(b.storage.has('fc_theme'), false, 'la vecchia preferenza chiaro/scuro non si scrive');
  assert.equal(typeof b.theme.workspace, 'undefined', 'il vecchio nome della tavolozza non c’è più');
  assert.equal(typeof b.theme.setMode, 'undefined', 'la scelta chiaro/scuro/automatico non c’è più');
  assert.equal(typeof b.theme.preference, 'undefined', 'la preferenza chiaro/scuro/automatico non c’è più');
  assert.equal(typeof b.theme.setWorkspace, 'undefined', 'il tema di ogni scheda non c’è più');
  assert.equal(typeof b.theme.workspacePicker, 'undefined', 'il selettore dei temi non c’è più');
  const tokens = b.theme.tokens(b.theme.DEFAULT_PALETTE);
  assert.equal(tokens['bg'], b.vars['--bg'], 'lo sfondo panna non arriva alla radice');
  assert.equal(tokens['panel'], b.vars['--panel'], 'il pannello blu notte non arriva alla radice');
  assert.equal(b.meta.content, b.vars['--bg'], 'la barra del browser segue lo sfondo');
  assert.ok(tokens['bg'] && tokens['panel'] && tokens['accent'] && tokens['gold']);
});

test('la tavolozza si ricorda in fc_palette e le altre schede la seguono', () => {
  const b = browser('');
  const before = b.vars['--accent'];
  b.storage.set('fc_palette', JSON.stringify({ cream: '#F4ECDD', red: '#305899', charcoal: '#2A2C2E' }));
  b.listeners.storage({ key: 'fc_palette' });
  assert.notEqual(b.vars['--accent'], before, 'la tavolozza nuova non arriva alla radice');
  assert.equal(b.meta.content, b.vars['--bg'], 'la barra del browser segue la tavolozza nuova');
  const again = browser(b.storage.get('fc_palette'));
  assert.equal(again.vars['--accent'], b.vars['--accent'], 'la tavolozza salvata si rilegge all’avvio');
  assert.equal(again.attrs['data-theme'], undefined, 'la tavolozza non riporta data-theme');
});

test('le vecchie tavolozze di casa si leggono come la tavolozza sola', () => {
  const b = browser(JSON.stringify({ cream: '#F2E8D5', red: '#A3261E', charcoal: '#1A2331' }));
  assert.equal(b.vars['--accent'], b.theme.tokens(b.theme.DEFAULT_PALETTE)['accent'], 'la vecchia tavolozza resta la vecchia');
  const old = browser(JSON.stringify({ cream: '#E8F0F6', red: '#00675F', charcoal: '#13253A' }));
  assert.equal(old.vars['--bg'], b.vars['--bg'], 'la prima tavolozza di casa si legge come la tavolozza sola');
});

test('dimensione del testo: tre misure, ricordata per dispositivo e applicata alla radice', function () {
  const b = browser('');
  assert.equal(b.theme.readFont(), 'normale');
  assert.match(b.theme.fontPicker(), /data-font-preference/);
  assert.equal(b.theme.applyFont('grande'), 'grande');
  assert.equal(b.storage.get('fc_font'), 'grande');
  assert.equal(b.theme.readFont(), 'grande');
  /* Un valore sconosciuto non lascia il foglio ingrandito: torna «normale». */
  assert.equal(b.theme.applyFont('enorme'), 'normale');
  assert.equal(b.storage.get('fc_font'), 'normale');
  assert.equal(b.theme.readFont(), 'normale');
});
