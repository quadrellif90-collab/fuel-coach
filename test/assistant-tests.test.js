'use strict';

/* Test dell’atleta per gli assistenti: lo scope tests:read e lo strumento
   get_tests leggono i test dell’atleta (bioimpedenziometria e test di
   endurance) nell’intervallo scelto (gli ultimi centottanta giorni se manca),
   con data, tipo e valori principali. Restano fuori i test di altri atleti,
   referti, allegati e note; non si scrive niente. */

const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../assistant.js');
const routes = require('../routes/assistant.js');

function mcpBox(state, token, payload, today) {
  const capture = { code: 0, body: null, saved: 0, headers: {} };
  const res = {
    setHeader: function (name, value) { capture.headers[String(name)] = String(value); },
    writeHead: function (code) { capture.code = code; },
    end: function () { /* risposta vuota */ }
  };
  return {
    capture,
    ctx: {
      pathname: '/api/mcp',
      req: { method: 'POST', headers: token ? { authorization: 'Bearer ' + token } : {} },
      res: res,
      ready: true,
      state: state,
      today: today || '2026-12-15',
      body: async function () { return payload; },
      json: function (target, code, body) { capture.code = code; capture.body = body; return true; },
      save: async function () { capture.saved += 1; return true; },
      notify: function (to, text, meta) {
        if (!Array.isArray(state.notifications)) state.notifications = [];
        const item = {
          id: 'n_' + (state.notifications.length + 1),
          kind: (meta && meta.kind) || 'message',
          to: to, text: text, meta: meta || {}, created: Date.now(), read: false
        };
        state.notifications.push(item);
        return item;
      }
    }
  };
}

async function callMcp(state, token, payload, today) {
  const box = mcpBox(state, token, payload, today);
  assert.equal(await routes.publicHandle(box.ctx), true);
  return box.capture;
}

async function callTool(state, token, name, args, today) {
  return await callMcp(state, token, {
    jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: name, arguments: args || {} }
  }, today);
}

async function toolList(state, token, today) {
  return await callMcp(state, token, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, today);
}

function payloadOf(capture) {
  assert.ok(capture.body && capture.body.result && capture.body.result.content, 'risposta senza contenuto');
  return JSON.parse(capture.body.result.content[0].text);
}

function errorOf(capture) {
  assert.ok(capture.body && capture.body.result, 'risposta senza result');
  return JSON.parse(capture.body.result.content[0].text).error;
}

function bia(date, extra) {
  return Object.assign({
    id: 't_bia_' + date, kind: 'bia', date: date, weight: 70, fatPct: 15, leanMass: 59.5,
    fatMass: 10.5, muscleMass: 34, bodyWater: 55, ecwTbw: 0.38, basalMetabolicRate: 1600,
    phaseAngle: 6.5, bmi: 22, note: 'Nota riservata BIA', referto: 'Referto riservato BIA',
    attachmentId: 'att_bia', createdAt: 1, createdBy: 'coach'
  }, extra || {});
}

function endurance(date, extra) {
  return Object.assign({
    id: 't_end_' + date, kind: 'endurance', date: date, sport: 'ciclismo', protocol: 'lattato',
    vo2max: 62, vo2maxRel: 60, maxHr: 185, restingHr: 48, thresholdHr: 172,
    thresholdPower: 320, ftp: 310, map: 400, cp: 300, wPrime: 20000, thresholdPace: '',
    vam: 1500, economy: 22,
    steps: [
      { load_fixed_speed: 200, unit: 'W', hr: 130, lactate: 1.2 },
      { load_fixed_speed: 320, unit: 'W', hr: 170, lactate: 4.0 }
    ],
    note: 'Nota riservata endurance', referto: 'Referto riservato endurance',
    attachmentId: 'att_end', createdAt: 1, createdBy: 'coach'
  }, extra || {});
}

test('get_tests legge i test dell’atleta nell’intervallo e non quelli di altri, senza referti, allegati o note', async function () {
  const state = {
    athletes: [
      {
        id: 'a1', name: 'Anna',
        tests: [
          bia('2026-06-18', { weight: 71.2 }),
          bia('2026-06-19', { weight: 70.6, fatPct: 15.5 }),
          endurance('2026-12-10'),
          bia('2026-12-15', { weight: 70.1, fatPct: 14.8, note: 'Nota riservata di oggi' }),
          bia('2026-12-16', { weight: 69.9 }),
          { id: 't_other_kind', kind: 'altro', date: '2026-12-15', weight: 70 },
          { id: 't_bad', kind: 'bia', date: 'non-data', weight: 70 }
        ],
        attachments: [{ id: 'att_file', name: 'referto-riservato.pdf' }],
        bloodPanels: [{ id: 'bp1', date: '2026-12-10', note: 'Esame del sangue riservato' }],
        visits: [{ id: 'vs1', date: '2026-12-10', doctor: 'Dottor riservato' }]
      },
      { id: 'a2', name: 'Bruno', tests: [bia('2026-12-15', { weight: 82.5, fatPct: 20 })] }
    ],
    assistantAccesses: [], assistantRequests: [], audit: [], notifications: []
  };
  const one = A.createAccess(state, 'a1', { label: 'Test', scopes: ['tests:read'], expiresInDays: 30 });
  assert.equal(one.ok, true);
  const two = A.createAccess(state, 'a2', { label: 'Test di Bruno', scopes: ['tests:read'], expiresInDays: 30 });
  assert.equal(two.ok, true);

  const list = await toolList(state, one.token, '2026-12-15');
  assert.deepEqual(list.body.result.tools.map((tool) => tool.name), ['get_tests', 'list_requests'], 'solo lo strumento dei test e le richieste');

  const read = await callTool(state, one.token, 'get_tests', {}, '2026-12-15');
  assert.equal(read.code, 200);
  const payload = payloadOf(read);
  assert.equal(payload.athleteId, 'a1');
  assert.equal(payload.from, '2026-06-19', 'senza intervallo si parte centosettantanove giorni prima di oggi');
  assert.equal(payload.to, '2026-12-15', 'senza intervallo si arriva a oggi');
  const rows = payload.tests || [];
  assert.equal(rows.some((row) => row.date === '2026-06-18'), false, 'un test di centottanta giorni prima resta fuori dal predefinito');
  assert.equal(rows.some((row) => row.date === '2026-12-16'), false, 'un test dopo oggi resta fuori dal predefinito');
  assert.equal(rows.some((row) => row.date === '2026-12-15' && row.weight === 82.5), false, 'i test di un altro atleta restano fuori');
  assert.equal(payload.count, rows.length);
  assert.equal(payload.count, 3);

  const boundary = rows.find((row) => row.date === '2026-06-19');
  assert.ok(boundary, 'il primo giorno degli ultimi centottanta è incluso');
  assert.equal(boundary.kind, 'bia');
  assert.equal(boundary.weight, 70.6);
  const end = rows.find((row) => row.kind === 'endurance');
  assert.ok(end, 'il test di endurance è nella lettura');
  assert.equal(end.date, '2026-12-10');
  assert.equal(end.sport, 'ciclismo');
  assert.equal(end.protocol, 'lattato');
  assert.equal(end.vo2max, 62);
  assert.equal(end.vo2maxRel, 60);
  assert.equal(end.ftp, 310);
  assert.equal(end.thresholdPower, 320);
  assert.equal(end.thresholdHr, 172);
  assert.equal(end.maxHr, 185);
  assert.equal(end.steps.length, 2);
  assert.deepEqual(end.steps[1], { load_fixed_speed: 320, unit: 'W', hr: 170, lactate: 4 });
  assert.deepEqual(Object.keys(end).sort(), ['cp', 'date', 'economy', 'ftp', 'kind', 'map', 'maxHr', 'protocol', 'restingHr', 'sport', 'steps', 'thresholdHr', 'thresholdPace', 'thresholdPower', 'vam', 'vo2max', 'vo2maxRel', 'wPrime'], 'il test di endurance porta data, tipo e valori principali');
  const todayBia = rows.find((row) => row.date === '2026-12-15' && row.kind === 'bia');
  assert.ok(todayBia, 'la bioimpedenziometria di oggi è nella lettura');
  assert.equal(todayBia.weight, 70.1);
  assert.equal(todayBia.fatPct, 14.8);
  assert.equal(todayBia.leanMass, 59.5);
  assert.equal(todayBia.bodyWater, 55);
  assert.equal(todayBia.ecwTbw, 0.38);
  assert.equal(todayBia.phaseAngle, 6.5);
  assert.equal(todayBia.basalMetabolicRate, 1600);
  assert.deepEqual(Object.keys(todayBia).sort(), ['basalMetabolicRate', 'bmi', 'bodyWater', 'date', 'ecwTbw', 'fatMass', 'fatPct', 'kind', 'leanMass', 'muscleMass', 'phaseAngle', 'weight'], 'la bioimpedenziometria porta data, tipo e valori principali');
  const text = JSON.stringify(payload);
  assert.equal(text.includes('Nota riservata'), false, 'le note dei test non escono');
  assert.equal(text.includes('Referto riservato'), false, 'i referti non escono');
  assert.equal(text.includes('referto-riservato'), false, 'gli allegati non escono');
  assert.equal(text.includes('att_bia'), false, 'gli identificativi degli allegati non escono');
  assert.equal(text.includes('Esame del sangue'), false, 'gli esami del sangue non escono');
  assert.equal(text.includes('Dottor riservato'), false, 'le visite non escono');
  assert.equal(text.includes('82.5'), false, 'i test di un altro atleta non escono');

  const chosen = payloadOf(await callTool(state, one.token, 'get_tests', { from: '2026-12-10', to: '2026-12-10' }, '2026-12-15'));
  assert.equal(chosen.from, '2026-12-10');
  assert.equal(chosen.to, '2026-12-10');
  assert.equal(chosen.tests.length, 1, 'l’intervallo scelto legge solo quel giorno');
  assert.equal(chosen.tests[0].kind, 'endurance');
  const fromOnly = payloadOf(await callTool(state, one.token, 'get_tests', { from: '2026-12-14' }, '2026-12-15'));
  assert.equal(fromOnly.to, '2027-06-11', 'con la sola data iniziale si leggono centottanta giorni dopo');
  const toOnly = payloadOf(await callTool(state, one.token, 'get_tests', { to: '2026-12-14' }, '2026-12-15'));
  assert.equal(toOnly.from, '2026-06-18', 'con la sola data finale si parte centosettantanove giorni prima');

  const badFrom = await callTool(state, one.token, 'get_tests', { from: '2026-02-30' }, '2026-12-15');
  assert.match(errorOf(badFrom), /data iniziale/, 'una data iniziale non valida si rifiuta');
  const badTo = await callTool(state, one.token, 'get_tests', { to: 'domani' }, '2026-12-15');
  assert.match(errorOf(badTo), /data finale/, 'una data finale non valida si rifiuta');
  const badRange = await callTool(state, one.token, 'get_tests', { from: '2026-12-20', to: '2026-12-19' }, '2026-12-15');
  assert.match(errorOf(badRange), /intervallo/, 'un intervallo rovesciato si rifiuta');

  const other = payloadOf(await callTool(state, two.token, 'get_tests', {}, '2026-12-15'));
  assert.equal(other.athleteId, 'a2');
  assert.equal(other.tests.length, 1, 'l’altro atleta legge solo i propri test');
  assert.equal(other.tests[0].weight, 82.5, 'l’altro atleta vede il proprio test');
  assert.equal(JSON.stringify(other).includes('70.6'), false, 'l’altro atleta non vede i test di questo atleta');

  const write = await callTool(state, one.token, 'request_diary_entry', { foodName: 'Avena', kcal: 300 }, '2026-12-15');
  assert.equal(write.body.error.code, -32003, 'con il solo tests:read non si chiede nel diario');
  assert.equal((state.assistantRequests || []).length, 0, 'la lettura dei test non crea richieste');
});
