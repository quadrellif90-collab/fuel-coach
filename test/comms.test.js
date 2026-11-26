'use strict';

const test = require('node:test');
const assert = require('node:assert');
const comms = require('../comms.js');

test('render compila i segnaposto e segnala quelli senza valore', function () {
  const out = comms.render('Ciao {{nome}}, oggi {{data}} — {{allenamento}}', { nome: 'Giulia' });
  assert.strictEqual(out.text, 'Ciao Giulia, oggi {{data}} — {{allenamento}}');
  assert.deepStrictEqual(out.missing.sort(), ['allenamento', 'data']);
  assert.deepStrictEqual(comms.detectPlaceholders('{{nome}} [data] {{nome}}'), ['nome', 'data']);
});

test('cleanTemplate rifiuta modelli senza nome o senza testo', function () {
  assert.ok(comms.cleanTemplate({ name: 'x', text: 'ciao' }).error);
  assert.ok(comms.cleanTemplate({ name: 'Benvenuto', text: '' }).error);
  const ok = comms.cleanTemplate({ name: 'Benvenuto', text: 'Ciao {{nome}}', kind: 'promemoria' });
  assert.strictEqual(ok.template.kind, 'promemoria');
  assert.deepStrictEqual(ok.template.placeholders, ['nome']);
});

test('cleanItem richiede destinatari coerenti e aggiunge sempre l’app', function () {
  const missingRecipient = comms.cleanItem({
    text: 'Ciao', targets: { mode: 'atleta', ids: [] }, schedule: { kind: 'una-tantum', date: '2026-05-10' }
  }, '2026-05-10');
  assert.ok(missingRecipient.error);

  const ok = comms.cleanItem({
    text: 'Ciao',
    channels: ['email'],
    targets: { mode: 'tutti' },
    schedule: { kind: 'una-tantum', date: '2026-05-10', time: '09:30' }
  }, '2026-05-01');
  assert.deepStrictEqual(ok.item.channels, ['app', 'email']);
  assert.strictEqual(ok.item.schedule.date, '2026-05-10');
  assert.strictEqual(ok.item.schedule.at, comms.stamp('2026-05-10', '09:30'));
});

test('una comunicazione ricorrente settimanale senza giorni usa oggi', function () {
  const cleaned = comms.cleanItem({
    text: 'Promemoria', targets: { mode: 'tutti' },
    schedule: { kind: 'ricorrente', freq: 'settimanale', time: '08:00' }
  }, '2026-05-06');
  assert.deepStrictEqual(cleaned.item.schedule.days, [comms.weekday('2026-05-06')]);
});

test('nextRun calcola il prossimo invio giornaliero', function () {
  const now = new Date(2026, 4, 10, 10, 0, 0).getTime();
  const item = { schedule: { kind: 'ricorrente', freq: 'giornaliero', time: '09:00' } };
  assert.strictEqual(comms.nextRun(item, now), new Date(2026, 4, 11, 9, 0, 0).getTime());
});

test('nextRun rispetta i giorni della settimana e la data di fine', function () {
  const monday = '2026-05-04';
  const weekday = comms.weekday(monday);
  const item = { schedule: { kind: 'ricorrente', freq: 'settimanale', days: [weekday], time: '07:30' } };
  const now = new Date(2026, 4, 4, 9, 0, 0).getTime();
  const next = comms.nextRun(item, now);
  assert.strictEqual(new Date(next).getDay(), (weekday + 1) % 7, 'il prossimo giro cade la settimana dopo');

  const ended = { schedule: { kind: 'ricorrente', freq: 'giornaliero', time: '09:00', until: '2026-05-09' } };
  assert.strictEqual(comms.nextRun(ended, new Date(2026, 4, 10, 10, 0, 0).getTime()), 0);
});

test('nextRun di una comunicazione una tantum passata non riparte', function () {
  const past = { schedule: { kind: 'una-tantum', at: comms.stamp('2026-05-01', '09:00'), date: '2026-05-01', time: '09:00' } };
  assert.strictEqual(comms.nextRun(past, new Date(2026, 4, 10, 10, 0, 0).getTime()), 0);
  const sent = { schedule: { kind: 'una-tantum', at: comms.stamp('2026-06-01', '09:00') }, sentAt: Date.now() };
  assert.strictEqual(comms.nextRun(sent, Date.now()), 0);
});

test('dueItems seleziona solo ciò che è scaduto e non sospeso', function () {
  const now = Date.now();
  const items = [
    { id: 'a', nextRunAt: now - 1000 },
    { id: 'b', nextRunAt: now + 60000 },
    { id: 'c', nextRunAt: now - 1000, paused: true }
  ];
  const due = comms.dueItems(items, now);
  assert.strictEqual(due.length, 1);
  assert.strictEqual(due[0].id, 'a');
});

test('i tentativi crescono secondo la scala esponenziale', function () {
  assert.strictEqual(comms.backoffMinutes(1), 1);
  assert.strictEqual(comms.backoffMinutes(2), 5);
  assert.strictEqual(comms.backoffMinutes(3), 15);
  assert.strictEqual(comms.backoffMinutes(4), 60);
  assert.strictEqual(comms.backoffMinutes(5), 240);
  assert.strictEqual(comms.backoffMinutes(9), 240, 'oltre il massimo si resta all’ultimo gradino');
  assert.strictEqual(comms.MAX_ATTEMPTS, 5);
});

test('resolveChannels scarta i canali spenti e tiene sempre l’app', function () {
  const resolved = comms.resolveChannels(
    { email: true, telegram: false, whatsapp: true },
    ['email', 'telegram', 'whatsapp'],
    { email: true, telegram: true, whatsapp: false }
  );
  assert.ok(resolved.indexOf('email') >= 0);
  assert.strictEqual(resolved.indexOf('telegram'), -1, 'preferenza spenta');
  assert.strictEqual(resolved.indexOf('whatsapp'), -1, 'canale non configurato');
  assert.ok(resolved.indexOf('app') >= 0);
});

test('la fascia di silenzio funziona anche a cavallo della mezzanotte', function () {
  const quiet = { from: '22:00', to: '07:00' };
  assert.strictEqual(comms.inQuietHours(quiet, new Date(2026, 4, 10, 23, 0, 0).getTime()), true);
  assert.strictEqual(comms.inQuietHours(quiet, new Date(2026, 4, 10, 6, 30, 0).getTime()), true);
  assert.strictEqual(comms.inQuietHours(quiet, new Date(2026, 4, 10, 12, 0, 0).getTime()), false);
  assert.strictEqual(comms.afterQuietHours(quiet, new Date(2026, 4, 10, 23, 0, 0).getTime()), new Date(2026, 4, 11, 7, 0, 0).getTime());
});

test('il recap contiene i numeri del periodo', function () {
  const text = comms.digestText('settimanale', {
    name: 'Giulia Rossi', date: '2026-05-10', kcal: 2400, target: 2800, protein: 150,
    hydration: 2500, activities: 3, weight: 68.4, rhr: 47, hrv: 72, note: 'Bene'
  });
  assert.ok(/Riepilogo settimanale · Giulia/.test(text));
  assert.ok(/2400 kcal su 2800/.test(text));
  assert.ok(/2,5 L/.test(text));
  assert.ok(/68,4 kg/.test(text));
  assert.ok(/47 bpm/.test(text));
});

test('le etichette di stato e canale sono leggibili', function () {
  assert.strictEqual(comms.statusLabel('queued'), 'in coda');
  assert.strictEqual(comms.statusLabel('sent'), 'inviata');
  assert.strictEqual(comms.statusLabel('failed'), 'fallita');
  assert.strictEqual(comms.channelLabel('whatsapp'), 'WhatsApp');
  assert.strictEqual(comms.triggerLabel('diario'), 'Diario alimentare aggiornato');
});
