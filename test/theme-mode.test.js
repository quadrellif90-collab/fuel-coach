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
    addEventListener: (name, fn) => { listeners[name] = fn; }
  };
  const context = { document, localStorage: { getItem: key => storage.get(key) || null, setItem: (key, value) => storage.set(key, value) }, window: { matchMedia: () => media, addEventListener: (name, fn) => { listeners[name] = fn; } } };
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
