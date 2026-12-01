'use strict';
/* Il calendario del telefono è testo: se il file è malformato l'atleta non vede
   nulla e non sa perché. Qui si prova il formato, non l'intenzione. */
const test = require('node:test');
const assert = require('node:assert/strict');
const ics = require('../ics.js');
const calendar = require('../calendar.js');

function occurrence(overrides) {
  return Object.assign({
    id: 'ev1',
    occurrenceDate: '2026-12-01',
    title: 'Lungo',
    type: 'allenamento',
    time: '08:00',
    endTime: '11:00',
    allDay: false,
    place: 'Pista',
    notes: 'Z2 costante',
    athleteIds: ['a1']
  }, overrides || {});
}

test('il calendario ha intestazione, fuso e chiusura', function () {
  const text = ics.buildCalendar([occurrence()], { name: 'Fuel Coach · Anna' });
  assert.match(text, /^BEGIN:VCALENDAR\r\n/);
  assert.match(text, /VERSION:2\.0\r\n/);
  assert.match(text, /PRODID:-\/\/Fuel Coach\/\/Calendario\/\/IT\r\n/);
  assert.match(text, /X-WR-TIMEZONE:Europe\/Rome/);
  assert.match(text, /END:VCALENDAR\r\n$/);
  /* Ogni riga finisce con CRLF: un file con soli LF è rifiutato da alcuni client. */
  assert.ok(text.split('\n').slice(0, -1).every((line) => line.endsWith('\r')), 'ogni riga deve chiudersi con CRLF');
});

test('descrizione e titolo proteggono i caratteri riservati', function () {
  const text = ics.buildCalendar([occurrence({ title: 'Gara; staffetta, 2ª prova' })], {});
  assert.match(text, /SUMMARY:Gara\\; staffetta\\, 2ª prova/);
  assert.match(text, /DESCRIPTION:/);
});

test('un evento con orario ha inizio e fine coerenti; uno senza orario è di giornata', function () {
  const timed = ics.buildCalendar([occurrence()], {});
  assert.match(timed, /DTSTART:20261201T080000/);
  assert.match(timed, /DTEND:20261201T110000/);
  const allDay = ics.buildCalendar([occurrence({ allDay: true })], {});
  assert.match(allDay, /DTSTART;VALUE=DATE:20261201/);
  /* Un evento di giornata finisce il giorno dopo: senza DTEND alcuni client
     lo mostrano su due giorni. */
  assert.match(allDay, /DTEND;VALUE=DATE:20261202/);
});

test('senza ora di fine la durata predefinita non produce un evento di zero minuti', function () {
  const text = ics.buildCalendar([occurrence({ endTime: '' })], {});
  assert.match(text, /DURATION:PT1H/);
  assert.doesNotMatch(text, /DTEND:20261201T080000/);
});

test('il promemoria è un VALARM con l’anticipo richiesto', function () {
  const withAlarm = ics.buildCalendar([occurrence()], { reminderMinutes: 60 });
  assert.match(withAlarm, /BEGIN:VALARM\r\nTRIGGER:-PT60M/);
  assert.match(withAlarm, /ACTION:DISPLAY/);
  const without = ics.buildCalendar([occurrence()], { reminderMinutes: 0 });
  assert.doesNotMatch(without, /BEGIN:VALARM/);
});

test('le righe lunghe si spezzano sotto i 75 ottetti senza rompere le lettere accentate', function () {
  const long = occurrence({ title: 'Allenamento molto lungo con parole accentate è à è ì ò ù '.repeat(4) });
  const text = ics.buildCalendar([long], {});
  text.split('\r\n').forEach((line) => {
    assert.ok(Buffer.byteLength(line, 'utf8') <= 75, 'riga troppo lunga: ' + line.slice(0, 40));
    assert.doesNotMatch(line, /Ã|â€/, 'una lettera accentata spezzata produce caratteri corrotti');
  });
});

test('l’UID è stabile fra due generazioni e distinto fra date diverse', function () {
  const first = ics.buildCalendar([occurrence()], {});
  const again = ics.buildCalendar([occurrence()], {});
  const uid = /UID:([^\r\n]+)/.exec(first)[1];
  assert.equal(/UID:([^\r\n]+)/.exec(again)[1], uid, 'lo stesso evento deve conservare l’UID');
  assert.match(uid, /^ev1-20261201@fuel-coach$/);
  const other = /UID:([^\r\n]+)/.exec(ics.buildCalendar([occurrence({ occurrenceDate: '2026-12-02' })], {}))[1];
  assert.notEqual(other, uid);
});

test('un evento ricorrente compare su ogni occorrenza, non una volta sola', function () {
  const events = [{
    id: 'rec1', title: 'Ripetute', type: 'allenamento', startDate: '2026-12-01', endDate: '2026-12-01',
    time: '18:00', endTime: '19:30', athleteIds: ['a1'],
    recurrence: { freq: 'settimanale', days: [1], until: '2026-12-31' }
  }];
  const occurrences = calendar.occurrencesIn(events, '2026-12-01', '2026-12-31', { athleteId: 'a1' });
  assert.equal(occurrences.length, 5, 'cinque martedì di dicembre');
  const text = ics.buildCalendar(occurrences, {});
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, 5);
});

test('un calendario vuoto resta un calendario valido', function () {
  const text = ics.buildCalendar([], { name: 'Fuel Coach' });
  assert.match(text, /^BEGIN:VCALENDAR/);
  assert.match(text, /END:VCALENDAR\r\n$/);
  assert.doesNotMatch(text, /BEGIN:VEVENT/);
});
