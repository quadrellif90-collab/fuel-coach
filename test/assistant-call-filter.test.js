'use strict';

/* Filtro delle chiamate MCP per esito: nel riquadro «Accessi per assistenti»
   l'elenco delle ultime chiamate di ogni accesso si filtra per esito (tutte,
   riuscite, rifiutate per il tetto o in errore). Il filtro lavora sulle
   ultime venti chiamate, si azzera ricaricando l'app e non cambia l'archivio;
   senza chiamate per l'esito scelto si dice «Nessuna chiamata con questo
   esito». */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.join(__dirname, '..', 'extras-assistants.js'), 'utf8');

async function settle() {
  for (let i = 0; i < 30; i += 1) {
    await new Promise(function (resolve) { setImmediate(resolve); });
  }
}

function shownLines(html) {
  return html.split('</div>').filter(function (part) {
    return part.indexOf('quando ') >= 0 && part.indexOf(' · ') >= 0;
  });
}

function makeUi(accesses) {
  const listeners = { click: [], change: [] };
  const apiCalls = [];
  const modals = [];
  const hosts = {};
  const FC = {
    util: {
      api: function (method, url, payload) {
        apiCalls.push({ method: method, url: url, payload: payload });
        if (method === 'GET' && url === '/api/assistant/access') {
          return Promise.resolve({
            scopes: [], accesses: accesses, requests: [], endpoint: '/api/mcp', consentText: ''
          });
        }
        return Promise.resolve({});
      },
      openModal: function (html, title) { modals.push({ html: html, title: title }); }
    },
    getRole: function () { return 'atleta'; },
    getMe: function () { return { athleteId: 'a1' }; },
    LOADS: {},
    DAYS_FULL: []
  };
  const X = {
    esc: function (value) { return String(value == null ? '' : value); },
    toast: function () {},
    render: function () {},
    state: function () { return { recipes: [], athletes: [{ id: 'a1' }], calendar: { events: [] } }; },
    athleteById: function () { return null; },
    when: function (at) { return 'quando ' + at; },
    r0: function (n) { return String(n); },
    byId: function () { return null; }
  };
  const document = {
    addEventListener: function (name, fn) { if (listeners[name]) listeners[name].push(fn); },
    querySelector: function (selector) {
      const match = /^\[data-assistant-calls="(.+)"\]$/.exec(selector);
      if (!match) return null;
      if (!hosts[match[1]]) hosts[match[1]] = { innerHTML: '' };
      return hosts[match[1]];
    },
    querySelectorAll: function () { return []; }
  };
  const window = { FC: FC, FCX: X };
  vm.runInNewContext(source, {
    window: window,
    document: document,
    location: { origin: 'https://fuel-coach.example' },
    Promise: Promise,
    Date: Date,
    console: console
  });
  return { listeners: listeners, apiCalls: apiCalls, modals: modals, hosts: hosts, window: window };
}

async function openPanel(ui) {
  ui.window.FCAssistants.manageModal();
  await settle();
  assert.ok(ui.modals.length >= 1, 'il riquadro degli accessi non si apre');
  return ui.modals[ui.modals.length - 1].html;
}

function choose(ui, accessId, value) {
  const target = {
    value: value,
    getAttribute: function (name) {
      return name === 'data-assistant-call-filter' ? accessId : null;
    }
  };
  ui.listeners.change.forEach(function (fn) { fn({ target: target }); });
}

function fixtureAccesses() {
  const mixed = [];
  for (let i = 0; i < 25; i += 1) {
    mixed.push({
      at: 1000 + i,
      tool: 'strumento ' + i,
      outcome: i % 3 === 0 ? 'cap' : (i % 3 === 1 ? 'error' : 'ok')
    });
  }
  return [
    {
      id: 'aa1', label: 'Claude', scopes: ['plan:read'], createdAt: 900, expiresAt: 0,
      dailyLimit: 500, pendingLimit: 20, calls: mixed
    },
    {
      id: 'aa2', label: 'Partner', scopes: ['diary:read'], createdAt: 901, expiresAt: 0,
      dailyLimit: 500, pendingLimit: 20,
      calls: [
        { at: 2001, tool: 'Bruno lettura', outcome: 'ok' },
        { at: 2002, tool: 'Bruno errore', outcome: 'error' }
      ]
    },
    {
      id: 'aa3', label: 'Senza chiamate', scopes: ['diary:read'], createdAt: 902, expiresAt: 0,
      dailyLimit: 500, pendingLimit: 20, calls: []
    }
  ];
}

test('il riquadro filtra le chiamate di ogni accesso per esito e tiene solo le ultime venti', async function () {
  const accesses = fixtureAccesses();
  const before = JSON.stringify(accesses);
  const ui = makeUi(accesses);
  const html = await openPanel(ui);
  assert.match(html, /Filtra per esito/, 'manca la tendina del filtro');
  assert.match(html, /data-assistant-call-filter="aa1"/, 'il filtro non è legato al suo accesso');
  assert.match(html, /data-assistant-call-filter="aa2"/, 'ogni accesso ha il suo filtro');
  assert.match(html, /<option value="tutte" selected>Tutte<\/option>/, 'il filtro nasce su tutte');
  assert.match(html, />Riuscite</, 'manca l’esito riuscite');
  assert.match(html, />Rifiutate per il tetto</, 'manca l’esito rifiutate per il tetto');
  assert.match(html, />In errore</, 'manca l’esito in errore');
  assert.match(html, /Ultime chiamate MCP \(20\)/, 'senza filtro si vedono le ultime venti chiamate');
  assert.equal(html.includes('strumento 24 ·'), true, 'la chiamata più recente si vede');
  assert.equal(html.includes('strumento 2 ·'), false, 'oltre venti la chiamata più vecchia non si vede');
  assert.equal(html.includes('strumento 0 ·'), false, 'solo le ultime venti chiamate sono tenute');
  assert.equal((html.match(/ · strumento \d+ · /g) || []).length, 20, 'il riquadro mostra al massimo venti chiamate per accesso');
  assert.equal(ui.apiCalls.length, 1, 'il riquadro legge l’archivio una volta sola');

  choose(ui, 'aa1', 'cap');
  const caps = ui.hosts.aa1.innerHTML;
  assert.match(caps, /Ultime chiamate MCP \(7\)/, 'il filtro rifiutate per il tetto mostra solo le sue chiamate');
  assert.equal(caps.includes('strumento 24 ·'), true, 'la più recente rifiutata per il tetto si vede');
  assert.equal(caps.includes('strumento 23 ·'), false, 'una riuscita resta fuori dal filtro');
  assert.equal(caps.includes('strumento 7 ·'), false, 'una in errore resta fuori dal filtro');
  assert.equal(caps.includes('strumento 0 ·'), false, 'il filtro lavora sulle ultime venti, non su tutte');
  assert.equal((caps.match(/rifiutata per il tetto/g) || []).length, 7, 'ogni chiamata mostrata è rifiutata per il tetto');
  assert.equal(shownLines(caps).length, 7, 'le righe mostrate sono solo quelle del filtro');
  assert.equal(shownLines(caps).every(function (line) { return line.indexOf('rifiutata per il tetto') >= 0; }), true);
  assert.equal(ui.apiCalls.length, 1, 'cambiare filtro non manda niente all’archivio');

  choose(ui, 'aa1', 'error');
  const errors = ui.hosts.aa1.innerHTML;
  assert.match(errors, /Ultime chiamate MCP \(6\)/, 'il filtro in errore mostra solo le sue chiamate');
  assert.equal(errors.includes('strumento 22 ·'), true, 'l’ultima in errore si vede');
  assert.equal(errors.includes('strumento 24 ·'), false, 'una rifiutata per il tetto resta fuori');
  assert.equal((errors.match(/in errore/g) || []).length, 6);
  assert.equal(shownLines(errors).length, 6, 'le righe in errore sono sei');
  assert.equal(shownLines(errors).every(function (line) { return line.indexOf('in errore') >= 0; }), true);

  choose(ui, 'aa1', 'ok');
  const oks = ui.hosts.aa1.innerHTML;
  assert.match(oks, /Ultime chiamate MCP \(7\)/, 'il filtro riuscite mostra solo le sue chiamate');
  assert.equal(oks.includes('strumento 23 ·'), true, 'la più recente riuscita si vede');
  assert.equal(oks.includes('strumento 24 ·'), false, 'una rifiutata per il tetto resta fuori');
  assert.equal((oks.match(/riuscita/g) || []).length, 7);
  assert.equal(shownLines(oks).length, 7, 'le righe riuscite sono sette');
  assert.equal(shownLines(oks).every(function (line) { return line.indexOf('riuscita') >= 0; }), true);

  choose(ui, 'aa1', 'tutte');
  const all = ui.hosts.aa1.innerHTML;
  assert.match(all, /Ultime chiamate MCP \(20\)/, 'tutte fa tornare le ultime venti chiamate');
  assert.equal(all.includes('strumento 24 ·'), true);
  assert.equal(all.includes('strumento 5 ·'), true, 'la più vecchia delle ultime venti torna');

  assert.equal(ui.hosts.aa2, undefined, 'il filtro di un accesso non tocca gli altri');
  choose(ui, 'aa2', 'ok');
  const other = ui.hosts.aa2.innerHTML;
  assert.match(other, /Ultime chiamate MCP \(1\)/, 'il filtro dell’altro accesso lavora solo sulle sue chiamate');
  assert.equal(other.includes('Bruno lettura'), true);
  assert.equal(other.includes('Bruno errore'), false);
  assert.equal(ui.apiCalls.length, 1, 'i filtri non toccano l’archivio');
  assert.equal(JSON.stringify(accesses), before, 'il filtro non cambia le chiamate né l’archivio');
});

test('senza chiamate per l’esito scelto si dice «Nessuna chiamata con questo esito»', async function () {
  const ui = makeUi(fixtureAccesses());
  const html = await openPanel(ui);
  assert.equal(html.includes('Nessuna chiamata.</div>'), true, 'un accesso senza chiamate lo dice');

  choose(ui, 'aa2', 'cap');
  const none = ui.hosts.aa2.innerHTML;
  assert.match(none, /Nessuna chiamata con questo esito/, 'senza chiamate per l’esito scelto lo dice');
  assert.equal(none.includes('Bruno lettura'), false);
  assert.equal(none.includes('Bruno errore'), false);
  assert.match(none, /Ultime chiamate MCP<\/div>/, 'senza chiamate non si conta niente');

  choose(ui, 'aa3', 'error');
  assert.match(ui.hosts.aa3.innerHTML, /Nessuna chiamata con questo esito/, 'anche un accesso senza chiamate lo dice per l’esito scelto');
  choose(ui, 'aa3', 'tutte');
  assert.match(ui.hosts.aa3.innerHTML, /Nessuna chiamata\.<\/div>/, 'su tutte torna «Nessuna chiamata.»');

  choose(ui, 'aa2', 'tutte');
  assert.equal(ui.hosts.aa2.innerHTML.includes('Bruno errore'), true, 'su tutte le chiamate tornano');
});

test('il filtro resta sul riquadro finché l’app è aperta e si azzera ricaricando', async function () {
  const accesses = fixtureAccesses();
  const first = makeUi(accesses);
  await openPanel(first);
  choose(first, 'aa1', 'cap');
  assert.match(first.hosts.aa1.innerHTML, /Ultime chiamate MCP \(7\)/);
  const again = await openPanel(first);
  assert.match(again, /<option value="cap" selected>Rifiutate per il tetto<\/option>/, 'ridisegnando il riquadro il filtro resta scelto');
  assert.match(again, /Ultime chiamate MCP \(7\)/, 'ridisegnando il riquadro resta l’elenco filtrato');

  const reloaded = makeUi(accesses);
  const fresh = await openPanel(reloaded);
  assert.match(fresh, /<option value="tutte" selected>Tutte<\/option>/, 'ricaricando l’app il filtro si azzera');
  assert.match(fresh, /Ultime chiamate MCP \(20\)/, 'ricaricando l’app tornano le ultime venti chiamate');
});

test('il filtro vive solo in memoria e non manda niente all’archivio', function () {
  assert.match(source, /var callFilters = \{\};/, 'manca il filtro in memoria');
  assert.match(source, /callFilters\[a\.id\]/, 'il filtro non è per accesso');
  assert.match(source, /data-assistant-call-filter=/, 'manca la tendina del filtro');
  assert.match(source, /data-assistant-calls=/, 'manca il contenitore dell’elenco filtrato');
  assert.match(source, /Nessuna chiamata con questo esito/, 'manca il messaggio senza chiamate per l’esito scelto');
  assert.doesNotMatch(source, /localStorage/, 'il filtro non si conserva nel browser');
  assert.doesNotMatch(source, /sessionStorage/, 'il filtro non si conserva nel browser');
  const changeAt = source.indexOf("document.addEventListener('change', function (event) {");
  assert.ok(changeAt >= 0, 'manca il gestore del cambio del filtro');
  const clickAt = source.indexOf("document.addEventListener('click', function (event) {", changeAt);
  assert.ok(clickAt > changeAt, 'il cambio del filtro non è separato dai click');
  const handler = source.slice(changeAt, clickAt);
  assert.match(handler, /data-assistant-call-filter/, 'il cambio non legge la tendina del filtro');
  assert.match(handler, /callFilters\[id\]/, 'il cambio non aggiorna il filtro');
  assert.match(handler, /data-assistant-calls/, 'il cambio non aggiorna solo l’elenco dell’accesso');
  assert.doesNotMatch(handler, /\bapi\(/, 'cambiare filtro non manda niente all’archivio');
  const callsAt = source.indexOf('function callsHtml(a) {');
  assert.ok(callsAt >= 0, 'manca l’elenco delle chiamate filtrato');
  const callsBody = source.slice(callsAt, source.indexOf('\n  }', callsAt));
  assert.ok(callsBody.indexOf('slice(-20).reverse()') > 0, 'il filtro non parte dalle ultime venti chiamate');
  assert.ok(callsBody.indexOf('slice(-20).reverse()') < callsBody.indexOf('callFilters[a.id] ||'), 'il filtro deve lavorare dopo le ultime venti chiamate');
});
