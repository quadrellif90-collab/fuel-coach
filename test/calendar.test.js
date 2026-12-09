'use strict';

const test = require('node:test');
const assert = require('node:assert');
const calendar = require('../calendar.js');

test('cleanEvent applica i valori predefiniti e valida la data', function () {
  assert.ok(calendar.cleanEvent({ title: 'x', startDate: 'ieri' }).error);

  const cleaned = calendar.cleanEvent({ title: 'Lungo', startDate: '2026-05-10', type: 'gara' }, '2026-05-01');
  assert.strictEqual(cleaned.event.type, 'gara');
  assert.strictEqual(cleaned.event.time, '08:00');
  assert.strictEqual(cleaned.event.recurrence.freq, 'nessuna');
  assert.strictEqual(cleaned.event.reminder, true);
});

test('una ricorrenza settimanale senza giorni usa il giorno di partenza', function () {
  const cleaned = calendar.cleanEvent({
    title: 'Sessione', startDate: '2026-05-06',
    recurrence: { freq: 'settimanale' }
  });
  assert.deepStrictEqual(cleaned.event.recurrence.days, [calendar.weekday('2026-05-06')]);
});

test('un tipo sconosciuto ricade su “altro”', function () {
  const cleaned = calendar.cleanEvent({ title: 'x', startDate: '2026-05-10', type: 'boh' });
  assert.strictEqual(cleaned.event.type, 'altro');
  assert.strictEqual(calendar.typeLabel('boh'), 'Evento');
});

test('occursOn gestisce giornaliera, settimanale e mensile', function () {
  const daily = { startDate: '2026-05-01', endDate: '2026-05-01', recurrence: { freq: 'giornaliera', until: '2026-05-03' } };
  assert.strictEqual(calendar.occursOn(daily, '2026-05-01'), true);
  assert.strictEqual(calendar.occursOn(daily, '2026-05-03'), true);
  assert.strictEqual(calendar.occursOn(daily, '2026-05-04'), false);

  const weekly = { startDate: '2026-05-04', recurrence: { freq: 'settimanale', days: [calendar.weekday('2026-05-04')] } };
  assert.strictEqual(calendar.occursOn(weekly, '2026-05-11'), true);
  assert.strictEqual(calendar.occursOn(weekly, '2026-05-12'), false);

  const monthly = { startDate: '2026-05-15', recurrence: { freq: 'mensile', dayOfMonth: 15 } };
  assert.strictEqual(calendar.occursOn(monthly, '2026-06-15'), true);
  assert.strictEqual(calendar.occursOn(monthly, '2026-06-16'), false);
});

test('occurrencesIn espande la finestra e ignora il futuro oltre la scadenza', function () {
  const events = [
    { id: 'e1', title: 'Giornaliero', type: 'allenamento', startDate: '2026-05-01', time: '07:00', athleteIds: ['a1'], recurrence: { freq: 'giornaliera', until: '2026-05-05' } }
  ];
  const occurrences = calendar.occurrencesIn(events, '2026-05-01', '2026-05-10');
  assert.strictEqual(occurrences.length, 5);
  assert.strictEqual(occurrences[0].occurrenceDate, '2026-05-01');
  assert.strictEqual(calendar.occurrencesIn(events, '2026-05-06', '2026-05-10').length, 0);
});

test('occurrencesIn filtra per atleta e per tipo', function () {
  const events = [
    { id: 'e1', title: 'Solo Giulia', type: 'allenamento', startDate: '2026-05-10', time: '07:00', athleteIds: ['a1'], recurrence: { freq: 'nessuna' } },
    { id: 'e2', title: 'Per tutti', type: 'gara', startDate: '2026-05-10', time: '09:00', athleteIds: [], recurrence: { freq: 'nessuna' } }
  ];
  assert.strictEqual(calendar.occurrencesIn(events, '2026-05-10', '2026-05-10', { athleteId: 'a1' }).length, 2);
  assert.strictEqual(calendar.occurrencesIn(events, '2026-05-10', '2026-05-10', { athleteId: 'a2' }).length, 1);
  assert.strictEqual(calendar.occurrencesIn(events, '2026-05-10', '2026-05-10', { type: 'gara' }).length, 1);
});

test('i conflitti riguardano lo stesso atleta e la stessa fascia', function () {
  const existing = [{ id: 'e1', startDate: '2026-05-10', time: '09:00', endTime: '10:30', athleteIds: ['a1'], title: 'Bici' }];
  const overlapping = calendar.conflicts({ startDate: '2026-05-10', time: '10:00', endTime: '11:00', athleteIds: ['a1'] }, existing);
  assert.strictEqual(overlapping.length, 1);

  const later = calendar.conflicts({ startDate: '2026-05-10', time: '11:00', endTime: '12:00', athleteIds: ['a1'] }, existing);
  assert.strictEqual(later.length, 0);

  const otherAthlete = calendar.conflicts({ startDate: '2026-05-10', time: '10:00', endTime: '11:00', athleteIds: ['a2'] }, existing);
  assert.strictEqual(otherAthlete.length, 0);
});

test('i promemoria partono un’ora prima e rispettano la finestra', function () {
  const events = [{ id: 'e1', title: 'Allenamento', type: 'allenamento', startDate: '2026-05-10', time: '18:00', athleteIds: ['a1'], recurrence: { freq: 'nessuna' } }];
  const reminders = calendar.remindersBetween(events, '2026-05-10', '2026-05-10');
  assert.strictEqual(reminders.length, 1);
  assert.strictEqual(reminders[0].at, calendar.stamp('2026-05-10', '18:00') - calendar.REMINDER_BEFORE_MIN * 60000);
  assert.ok(/Promemoria/.test(reminders[0].text));

  const withoutReminder = [{ id: 'e2', title: 'x', type: 'allenamento', startDate: '2026-05-10', time: '18:00', reminder: false, recurrence: { freq: 'nessuna' } }];
  assert.strictEqual(calendar.remindersBetween(withoutReminder, '2026-05-10', '2026-05-10').length, 0);
});

test('il riepilogo del coach elenca impegni e novità', function () {
  const events = [{ id: 'e1', title: 'Palestra', type: 'allenamento', startDate: '2026-05-10', time: '07:00', athleteIds: ['a1'], recurrence: { freq: 'nessuna' } }];
  const text = calendar.coachDigest(events, '2026-05-10', ['Giulia ha aggiornato il diario']);
  assert.ok(/Impegni di oggi/.test(text));
  assert.ok(/Palestra/.test(text));
  assert.ok(/Giulia/.test(text));
});

test('monthMatrix produce sei settimane da sette giorni', function () {
  const weeks = calendar.monthMatrix('2026-05-10');
  assert.strictEqual(weeks.length, 6);
  weeks.forEach(function (week) { assert.strictEqual(week.length, 7); });
  assert.strictEqual(weeks[0][0], calendar.startOfWeek('2026-05-01'), 'la matrice parte dal lunedì della prima settimana del mese');
  weeks.forEach(function (week) {
    assert.strictEqual(calendar.weekday(week[0]), 0, 'ogni riga deve cominciare di lunedì');
  });
});


test('isoWeek numera le settimane ISO come un calendario vero', function () {
  const monday = calendar.startOfWeek('2026-06-15');
  const sunday = calendar.addDays(monday, 6);
  assert.strictEqual(calendar.isoWeek(monday), calendar.isoWeek(sunday), 'lun-dom della stessa settimana hanno lo stesso numero');
  assert.strictEqual(calendar.isoWeek(calendar.addDays(monday, 7)), calendar.isoWeek(monday) + 1, 'la settimana dopo è +1');
  const week = calendar.isoWeek('2026-11-27');
  assert.ok(week >= 1 && week <= 53, 'numero di settimana fuori intervallo: ' + week);
  assert.strictEqual(calendar.isoWeek('ieri'), null);
});

test('monthName scrive il mese in italiano', function () {
  assert.strictEqual(calendar.monthName('2026-01-05'), 'Gennaio 2026');
  assert.strictEqual(calendar.monthName('2026-11-27'), 'Novembre 2026');
  assert.strictEqual(calendar.monthName(''), '');
  assert.strictEqual(calendar.MONTHS.length, 12);
});


test('la seduta porta durata e carico, e una durata impossibile si ferma', function () {
  const cleaned = calendar.cleanEvent({
    title: 'Seduta', startDate: '2026-05-10', type: 'allenamento',
    minutes: '95', load: 'intenso'
  });
  assert.strictEqual(cleaned.event.minutes, 95);
  assert.strictEqual(cleaned.event.load, 'intenso');

  const capped = calendar.cleanEvent({ title: 'x', startDate: '2026-05-10', minutes: 900 });
  assert.strictEqual(capped.event.minutes, 600, 'la durata resta nei limiti del calendario');
  assert.strictEqual(capped.event.load, '', 'un evento senza carico non ne inventa uno');
});


test('una seduta rivista conserva quando è stata guardata', function () {
  const cleaned = calendar.cleanEvent({ title: 'x', startDate: '2026-05-10', reviewedAt: 1730000000000 });
  assert.strictEqual(cleaned.event.reviewedAt, 1730000000000);
  const fresh = calendar.cleanEvent({ title: 'x', startDate: '2026-05-10' });
  assert.strictEqual(fresh.event.reviewedAt, 0, 'una seduta nuova non è ancora stata rivista');
});
