'use strict';

/* Report mensile dell’atleta in PDF. Nessuna dipendenza: si scrive un PDF 1.4
   con testo Helvetica, che si apre ovunque e si stampa o si manda al medico.
   Il contenuto si costruisce da dati già presenti nell'archivio. */

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 48;
const BODY = 10;
const LEADING = 14;

function day(v) {
  const text = String(v || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

function num(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : (fallback == null ? null : fallback);
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function monthBounds(month) {
  const text = String(month || '');
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return null;
  const year = Number(match[1]);
  const index = Number(match[2]) - 1;
  if (index < 0 || index > 11 || year < 2000 || year > 2100) return null;
  const start = new Date(Date.UTC(year, index, 1));
  const end = new Date(Date.UTC(year, index + 1, 0));
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10) };
}

function inRange(value, bounds) {
  const d = day(value);
  return !!d && d >= bounds.start && d <= bounds.end;
}

function monthName(month) {
  const bounds = monthBounds(month);
  if (!bounds) return String(month || '');
  const names = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  return names[Number(month.slice(5, 7)) - 1] + ' ' + month.slice(0, 4);
}

/* Riepilogo leggibile di un mese: quello che finisce nel PDF. */
function buildReport(options) {
  const opts = options || {};
  const athlete = opts.athlete || {};
  const month = String(opts.month || '');
  const bounds = monthBounds(month);
  if (!bounds) return null;
  const log = (athlete.log || []).filter(function (row) { return inRange(row && row.date, bounds); });
  const food = (athlete.foodLog || []).filter(function (row) { return inRange(row && row.date, bounds); });
  const activities = (athlete.activities || []).filter(function (row) { return inRange(row && (row.date || row.startDate), bounds); });
  const metrics = (athlete.metrics || []).filter(function (row) { return inRange(row && row.date, bounds); });
  const visits = (athlete.visits || []).filter(function (row) { return inRange(row && row.date, bounds); });

  const weights = log.filter(function (row) { return num(row.weight); })
    .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  const first = weights[0];
  const last = weights[weights.length - 1];
  const delta = first && last && first !== last ? round1(Number(last.weight) - Number(first.weight)) : null;
  const diaryDays = new Set(food.map(function (row) { return day(row.date); })).size;
  const minutes = activities.reduce(function (sum, row) { return sum + (num(row.duration) || num(row.minutes) || 0); }, 0);
  const km = activities.reduce(function (sum, row) { return sum + (num(row.distance) || 0); }, 0);

  const sections = [];
  sections.push({
    heading: 'Peso e check-in',
    rows: [
      ['Peso a inizio mese', first ? round1(Number(first.weight)) + ' kg (' + first.date + ')' : 'nessuna pesata'],
      ['Peso a fine mese', last ? round1(Number(last.weight)) + ' kg (' + last.date + ')' : 'nessuna pesata'],
      ['Variazione', delta == null ? '—' : (delta > 0 ? '+' : '') + delta + ' kg'],
      ['Check-in registrati', String(log.length)],
      ['FC a riposo media', average(log.map(function (row) { return num(row.restingHr); }))]
    ]
  });
  sections.push({
    heading: 'Diario alimentare',
    rows: [
      ['Giorni con pasti registrati', diaryDays + ' su ' + daysInMonth(month)],
      ['Pasti registrati', String(food.length)],
      ['Aderenza indicata', adherence(log)]
    ]
  });
  sections.push({
    heading: 'Allenamenti',
    rows: [
      ['Attività', String(activities.length)],
      ['Tempo totale', minutes ? Math.round(minutes / 6) / 10 + ' ore' : '—'],
      ['Distanza', km ? Math.round(km * 10) / 10 + ' km' : '—']
    ]
  });
  if (metrics.length || visits.length) {
    sections.push({
      heading: 'Salute',
      rows: [
        ['Misurazioni cliniche', String(metrics.length)],
        ['Visite', visits.map(function (row) { return row.type || 'visita'; }).join(', ') || '—']
      ]
    });
  }
  const coachNotes = (athlete.notes || []).filter(function (row) {
    return row && row.author !== 'atleta' && inRange(row.date, bounds);
  }).slice(-3);
  if (coachNotes.length) {
    sections.push({
      heading: 'Note del coach',
      rows: coachNotes.map(function (row) { return [row.date || '', String(row.text || '').slice(0, 160)]; })
    });
  }

  return {
    title: 'Report di ' + (athlete.name || 'atleta'),
    subtitle: monthName(month),
    meta: [
      'Obiettivo: ' + goalLabel(athlete.goal),
      'Fabbisogno base: ' + (num(athlete.base) ? Math.round(Number(athlete.base)) + ' kcal' : 'non impostato')
    ],
    sections: sections,
    footer: 'Fuel Coach · documento generato il ' + new Date(Number(opts.now) || Date.now()).toLocaleDateString('it-IT') +
      ' · dati inseriti dall’atleta e dal coach, non una diagnosi medica.'
  };
}

function daysInMonth(month) {
  const bounds = monthBounds(month);
  if (!bounds) return 0;
  return Number(bounds.end.slice(8, 10));
}

function average(values) {
  const list = values.filter(function (v) { return Number.isFinite(v); });
  if (!list.length) return '—';
  return Math.round(list.reduce(function (s, v) { return s + v; }, 0) / list.length) + ' bpm';
}

function adherence(log) {
  const counts = { low: 0, medium: 0, high: 0 };
  log.forEach(function (row) { if (row && counts[row.adherence] != null) counts[row.adherence] += 1; });
  const total = counts.low + counts.medium + counts.high;
  if (!total) return '—';
  return 'alta ' + Math.round(counts.high / total * 100) + '%, media ' + Math.round(counts.medium / total * 100) + '%, bassa ' + Math.round(counts.low / total * 100) + '%';
}

function goalLabel(goal) {
  return { performance: 'prestazione', gara: 'gara', dimagrimento: 'dimagrimento' }[goal] || 'prestazione';
}

/* ---------------- scrittura del PDF ---------------- */

/* I font standard PDF usano WinAnsiEncoding: i caratteri tipografici italiani
   (apostrofo e virgolette curve) non ci sono e diventerebbero "?" nel
   documento. Si sostituiscono con l'equivalente ASCII. */
const WINANSI_SUBSTITUTE = {
  0x2018: "'", 0x2019: "'", 0x201a: ',', 0x201c: '"', 0x201d: '"', 0x201e: '"',
  0x2013: '-', 0x2014: '-', 0x2212: '-', 0x2026: '...', 0x00a0: ' ',
  0x2022: '-', 0x00b7: '-'
};

function escapeText(value) {
  const text = String(value == null ? '' : value);
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const code = text.charCodeAt(i);
    if (WINANSI_SUBSTITUTE[code]) out += WINANSI_SUBSTITUTE[code];
    else if (ch === '\\' || ch === '(' || ch === ')') out += '\\' + ch;
    else if (code === 10 || code === 13 || code < 32) out += ' ';
    else if (code > 255) out += '?';
    else out += ch;
  }
  return out;
}

/* Larghezza approssimata di Helvetica: basta per andare a capo senza
   dipendere da misure di font. */
function wrap(text, size, width) {
  const max = Math.max(12, Math.floor(width / (size * 0.5)));
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let line = '';
  words.forEach(function (word) {
    if (!word) return;
    if (!line) { line = word; return; }
    if ((line + ' ' + word).length <= max) line += ' ' + word;
    else { lines.push(line); line = word; }
  });
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

function buildPdf(doc) {
  const source = doc || {};
  const width = PAGE_W - MARGIN * 2;
  const blocks = [];
  if (source.title) blocks.push({ text: source.title, font: 'F2', size: 18, leading: 24, space: 0 });
  if (source.subtitle) blocks.push({ text: source.subtitle, font: 'F1', size: 12, leading: 18, space: 4 });
  (source.meta || []).forEach(function (line) {
    blocks.push({ text: line, font: 'F1', size: 9, leading: 12, space: 2 });
  });
  blocks.push({ text: '', font: 'F1', size: BODY, leading: 10, space: 6 });
  (source.sections || []).forEach(function (section) {
    blocks.push({ text: section.heading || '', font: 'F2', size: 12, leading: 18, space: 12 });
    (section.rows || []).forEach(function (row) {
      const label = String(row[0] || '');
      const value = String(row[1] || '');
      wrap(label + ': ' + value, BODY, width).forEach(function (line, index) {
        blocks.push({ text: (index === 0 ? '' : '    ') + line, font: 'F1', size: BODY, leading: LEADING, space: 0 });
      });
    });
  });

  /* Pagine: si spezza quando il testo esce dall'area utile. */
  const pages = [];
  let current = [];
  let y = PAGE_H - MARGIN - 20;
  blocks.forEach(function (block) {
    const needed = block.space + block.leading;
    if (y - needed < MARGIN + 40) {
      pages.push(current);
      current = [];
      y = PAGE_H - MARGIN - 20;
    }
    y -= block.space;
    current.push({ text: block.text, font: block.font, size: block.size, y: y });
    y -= block.leading;
  });
  pages.push(current);

  const pageCount = pages.length;
  const total = 4 + pageCount * 2;
  const parts = {};
  parts[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  parts[2] = '<< /Type /Pages /Kids [' + pages.map(function (_, i) { return (5 + i * 2) + ' 0 R'; }).join(' ') + '] /Count ' + pageCount + ' >>';
  parts[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  parts[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

  pages.forEach(function (lines, index) {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    const ops = [];
    lines.forEach(function (line) {
      if (!line.text) return;
      ops.push('BT /' + line.font + ' ' + line.size + ' Tf 1 0 0 1 ' + MARGIN + ' ' + Math.round(line.y) + ' Tm (' + escapeText(line.text) + ') Tj ET');
    });
    ops.push('BT /F1 8 Tf 1 0 0 1 ' + MARGIN + ' ' + (MARGIN - 18) + ' Tm (' + escapeText('Pagina ' + (index + 1) + ' di ' + pageCount + ' · ' + (source.footer || '')) + ') Tj ET');
    const stream = ops.join('\n');
    parts[pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PAGE_W + ' ' + PAGE_H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + contentId + ' 0 R >>';
    parts[contentId] = '<< /Length ' + Buffer.byteLength(stream, 'latin1') + ' >>\nstream\n' + stream + '\nendstream';
  });

  let out = '%PDF-1.4\n';
  const offsets = [];
  for (let id = 1; id <= total; id += 1) {
    offsets[id] = Buffer.byteLength(out, 'latin1');
    out += id + ' 0 obj\n' + parts[id] + '\nendobj\n';
  }
  const xrefAt = Buffer.byteLength(out, 'latin1');
  out += 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (let id = 1; id <= total; id += 1) {
    out += String(offsets[id]).padStart(10, '0') + ' 00000 n \n';
  }
  out += 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}

module.exports = { buildReport: buildReport, buildPdf: buildPdf, escapeText: escapeText, monthBounds: monthBounds, monthName: monthName, daysInMonth: daysInMonth };
