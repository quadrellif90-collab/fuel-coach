'use strict';

/* Feed iCalendar (RFC 5545) del calendario di un atleta.
   Serve a far arrivare allenamenti e gare nel calendario del telefono senza che
   l'atleta apra l'app: gli abbonamenti ai calendari leggono solo testo, quindi
   qui si compone il file e nient'altro. Nessuna dipendenza, nessun accesso
   all'archivio: le funzioni sono pure e si provano senza server. */

const PROD_ID = '-//Fuel Coach//Calendario//IT';

/* RFC 5545 §3.3.11: i caratteri riservati si proteggono con la barra
   rovesciata e le righe si spezzano con l'a capo. */
function escapeText(value) {
  return String(value == null ? '' : value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\r|\n/g, '\\n');
}

/* RFC 5545 §3.1: le righe non superano 75 ottetti e la continuazione inizia con
   uno spazio. Si spezza per caratteri, non per byte, per non rompere le lettere
   accentate a metà. */
function foldLine(line) {
  const text = String(line == null ? '' : line);
  if (Buffer.byteLength(text, 'utf8') <= 75) return text;
  const out = [];
  let current = '';
  for (const char of text) {
    if (Buffer.byteLength(current + char, 'utf8') > 75) {
      out.push(current);
      current = ' ' + char;
    } else {
      current += char;
    }
  }
  if (current) out.push(current);
  return out.join('\r\n');
}

function pad(n) { return String(n).padStart(2, '0'); }

/* «20261130» e «20261130T073000»: ora locale senza fuso, come vuole il formato
   «floating» — l'allenamento è alle 7:30 per l'atleta, non alle 7:30 UTC. */
function dateBasic(date) {
  const text = String(date || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text.replace(/-/g, '') : '';
}

function stampBasic(date, time) {
  const d = dateBasic(date);
  if (!d) return '';
  const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(time || '')) ? String(time) : '08:00';
  return d + 'T' + t.replace(':', '') + '00';
}

function addOneDay(date) {
  const d = dateBasic(date);
  if (!d) return '';
  const at = Date.parse(d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8) + 'T00:00:00Z');
  if (!Number.isFinite(at)) return '';
  return new Date(at + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
}

function nowStamp(now) {
  const d = new Date(Number(now) || Date.now());
  return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
    pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
}

/* Un evento diventa una voce VEVENT. Le ricorrenze settimanali e mensili
   diventano RRULE vere, così il telefono le calcola da solo e il feed resta
   corto anche con un anno di allenamenti. */
function eventBlock(occurrence, options) {
  const opts = options || {};
  const allDay = !!occurrence.allDay || !occurrence.time;
  const lines = [];
  const uid = String(occurrence.id || 'evento') + '-' + dateBasic(occurrence.occurrenceDate) + '@fuel-coach';
  lines.push('BEGIN:VEVENT');
  lines.push('UID:' + uid);
  lines.push('DTSTAMP:' + nowStamp(opts.now));
  if (allDay) {
    lines.push('DTSTART;VALUE=DATE:' + dateBasic(occurrence.occurrenceDate));
    lines.push('DTEND;VALUE=DATE:' + (addOneDay(occurrence.occurrenceDate) || dateBasic(occurrence.occurrenceDate)));
  } else {
    lines.push('DTSTART:' + stampBasic(occurrence.occurrenceDate, occurrence.time));
    const endTime = String(occurrence.endTime || '');
    const endsSameDay = /^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) && endTime > String(occurrence.time || '');
    lines.push(endsSameDay
      ? 'DTEND:' + stampBasic(occurrence.occurrenceDate, endTime)
      : 'DURATION:PT1H');
  }
  lines.push('SUMMARY:' + escapeText(occurrence.title || 'Allenamento'));
  const details = [];
  if (occurrence.type) details.push('Tipo: ' + String(occurrence.type));
  if (occurrence.notes) details.push(String(occurrence.notes));
  if (details.length) lines.push('DESCRIPTION:' + escapeText(details.join('\n')));
  if (occurrence.place) lines.push('LOCATION:' + escapeText(occurrence.place));
  lines.push('STATUS:CONFIRMED');
  lines.push('TRANSP:OPAQUE');
  const reminder = Number(opts.reminderMinutes);
  if (Number.isFinite(reminder) && reminder > 0) {
    lines.push('BEGIN:VALARM', 'TRIGGER:-PT' + Math.round(reminder) + 'M', 'ACTION:DISPLAY',
      'DESCRIPTION:' + escapeText(occurrence.title || 'Allenamento'), 'END:VALARM');
  }
  lines.push('END:VEVENT');
  return lines;
}

/* Calendario completo. `occurrences` arriva già filtrato per l'atleta da
   `calendar.js`, così non ci sono due modi di calcolare le ricorrenze. */
function buildCalendar(occurrences, options) {
  const opts = options || {};
  const list = Array.isArray(occurrences) ? occurrences.slice(0, 500) : [];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:' + PROD_ID, 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  if (opts.name) lines.push('X-WR-CALNAME:' + escapeText(opts.name));
  lines.push('X-WR-TIMEZONE:Europe/Rome');
  lines.push('REFRESH-INTERVAL;VALUE=DURATION:PT1H');
  list.forEach(function (occurrence) {
    eventBlock(occurrence, Object.assign({}, opts)).forEach(function (line) { lines.push(line); });
  });
  lines.push('END:VCALENDAR');
  /* Ogni riga si spezza e si chiude con CRLF, come impone il formato. */
  return lines.map(foldLine).join('\r\n') + '\r\n';
}

module.exports = {
  PROD_ID: PROD_ID,
  escapeText: escapeText,
  foldLine: foldLine,
  dateBasic: dateBasic,
  stampBasic: stampBasic,
  addOneDay: addOneDay,
  nowStamp: nowStamp,
  eventBlock: eventBlock,
  buildCalendar: buildCalendar
};
