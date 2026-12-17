'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

function browser(saved, dark) {
  const storage = new Map(saved ? [['fc_theme', saved]] : []);
  const attrs = {};
  const vars = {};
  const listeners = {};
  const media = { matches: dark, addEventListener: (name, fn) => { listeners.media = fn; } };
  const meta = { setAttribute: (key, value) => { meta[key] = value; } };
  const document = {
    documentElement: { getAttribute: key => attrs[key], setAttribute: (key, value) => { attrs[key] = value; }, style: { setProperty: (key, value) => { vars[key] = value; } } },
    querySelectorAll: selector => selector.startsWith('meta') ? [meta] : [],
    addEventListener: (name, fn) => { listeners[name] = fn; },
    dispatchEvent: event => { if (listeners[event.type]) listeners[event.type](event); }
  };
  const context = { document, Event, localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, window: { matchMedia: () => media, addEventListener: (name, fn) => { listeners[name] = fn; } } };
  context.self = context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../theme.js'), 'utf8'), context);
  context.FCTheme.boot();
  return { theme: context.FCTheme, attrs, vars, storage, media, listeners, meta };
}

test('il cambio tema ricalcola colori e barra del browser e persiste la scelta', () => {
  const b = browser('light', false);
  const light = b.vars['--bg'];
  b.theme.setMode('dark');
  assert.equal(b.attrs['data-theme'], 'dark');
  assert.notEqual(b.vars['--bg'], light);
  assert.equal(b.meta.content, b.vars['--bg']);
  assert.equal(b.storage.get('fc_theme'), 'dark');
  assert.equal(browser(b.storage.get('fc_theme'), false).attrs['data-theme'], 'dark');
  b.theme.setMode('light');
  assert.equal(b.vars['--bg'], light);
});

test('Sistema segue il dispositivo e rispetta una scelta esplicita', () => {
  const b = browser(null, false);
  assert.equal(b.theme.preference(), 'system');
  b.media.matches = true;
  b.listeners.media();
  assert.equal(b.attrs['data-theme'], 'dark');
  b.theme.setMode('light');
  b.listeners.media();
  assert.equal(b.attrs['data-theme'], 'light');
  b.theme.setMode('system');
  assert.equal(b.attrs['data-theme'], 'dark');
});

test('le altre schede applicano modalità e tavolozza aggiornate', () => {
  const b = browser('light', false);
  b.storage.set('fc_theme', 'dark');
  b.listeners.storage({ key: 'fc_theme' });
  assert.equal(b.attrs['data-theme'], 'dark');
  const before = b.vars['--accent'];
  b.storage.set('fc_palette', JSON.stringify({ cream: '#F4ECDD', red: '#305899', charcoal: '#2A2C2E' }));
  b.listeners.storage({ key: 'fc_palette' });
  assert.notEqual(b.vars['--accent'], before);
});

test('ogni tema applica palette e luminosità proprie, anche con una preferenza precedente', () => {
  const b = browser('dark', false);
  let changes = 0;
  b.listeners['fc-workspace-change'] = () => { changes += 1; };
  const accent = b.vars['--accent'];
  for (const id of ['desk', 'calendar', 'athlete', 'review', 'race', 'settings']) {
    assert.equal(b.theme.setWorkspace(id), id);
    assert.equal(b.attrs['data-workspace'], id);
    assert.equal(b.attrs['data-theme'], id === 'athlete' ? 'dark' : 'light');
    assert.equal(b.storage.get('fc_workspace'), id);
  }
  assert.notEqual(b.vars['--accent'], accent);
  assert.equal(changes, 6);
  b.storage.set('fc_workspace', 'sconosciuto');
  b.listeners.storage({ key: 'fc_workspace' });
  assert.equal(b.attrs['data-workspace'], 'classic');
  assert.equal(b.vars['--accent'], accent);
});

test('un theme.js precedente non blocca preferenze e cambio tema', () => {
  const b = browser('dark', false);
  // Riproduce le API del modulo precedente al rilascio della nuova UI.
  const legacy = { refreshMode() { b.vars['--bg'] = b.attrs['data-theme'] === 'dark' ? '#111111' : '#ffffff'; } };
  const context = {
    FC: {}, window: { FCTheme: legacy, matchMedia: () => b.media },
    localStorage: { getItem: key => b.storage.get(key), setItem: (key, value) => b.storage.set(key, value) },
    document: { documentElement: { setAttribute: (key, value) => { b.attrs[key] = value; }, style: {} }, querySelectorAll: () => [] }
  };
  const source = fs.readFileSync(require.resolve('../app'), 'utf8');
  vm.runInNewContext(source.slice(source.indexOf('  FC.themePreference ='), source.indexOf('  /* Il giorno scelto vive in app.js')), context);
  assert.equal(context.FC.themePreference(), 'dark');
  context.FC.setThemeMode('dark');
  assert.equal(b.attrs['data-theme'], 'dark');
  assert.equal(b.vars['--bg'], '#111111');
  context.FC.setThemeMode('light');
  assert.equal(b.attrs['data-theme'], 'light');
  assert.equal(context.FC.themePreference(), 'light');
  assert.equal(b.vars['--bg'], '#ffffff');
  b.media.matches = true;
  context.FC.setThemeMode('system');
  assert.equal(b.attrs['data-theme'], 'dark');
});

test('dimensione del testo: tre misure, ricordata per dispositivo e applicata alla radice', function () {
  const b = browser('light', false);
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
