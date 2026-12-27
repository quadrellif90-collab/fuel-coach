/* Fuel Coach — comunicazioni del coach: modelli, pianificazione, coda con
   retry, scelta dei canali e riepiloghi. Logica pura e condivisa fra server e
   browser: il server esegue, l'interfaccia mostra lo stesso stato. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory(require('./calendar.js'));
  else root.FCComms = factory(root.FCCalendar);
})(typeof self !== 'undefined' ? self : this, function (calendarBook) {
  'use strict';

  var KINDS = [
    { key: 'messaggio', label: 'Messaggio', hint: 'Testo libero, con eventuale link o allegato' },
    { key: 'promemoria', label: 'Promemoria', hint: 'Prima o dopo un allenamento, oppure follow-up' },
    { key: 'recap', label: 'Recap', hint: 'Riepilogo dei dati dell’atleta' }
  ];

  var SCHEDULES = [
    { key: 'una-tantum', label: 'Una volta', hint: 'Data e ora scelte' },
    { key: 'ricorrente', label: 'Ricorrente', hint: 'Ogni giorno, ogni settimana o ogni mese' },
    { key: 'evento', label: 'A evento', hint: 'Quando l’atleta fa qualcosa' }
  ];

  var TRIGGERS = [
    { key: 'diario', label: 'Diario alimentare aggiornato' },
    { key: 'attivita', label: 'Attività importata' },
    { key: 'infortunio', label: 'Infortunio segnalato' },
    { key: 'visita', label: 'Visita medica caricata' },
    { key: 'checkin', label: 'Check-in compilato' }
  ];

  /* Preferenze per evento: oltre ai trigger delle comunicazioni c'è «Allenamenti
     e gare», che riguarda i promemoria del calendario. */
  var NOTIFY_EVENTS = [
    { key: 'calendar', label: 'Avvisi di allenamenti e gare' },
    { key: 'recap', label: 'Recap periodico' }
  ].concat(TRIGGERS.map(function (t) { return { key: t.key, label: t.label }; }));

  var STATUS = {
    queued: 'in coda',
    sent: 'inviata',
    delivered: 'consegnata',
    failed: 'fallita',
    read: 'letta'
  };

  var CHANNELS = ['app', 'email', 'telegram', 'whatsapp', 'slack'];
  var CHANNEL_LABELS = { app: 'App', email: 'Email', telegram: 'Telegram', whatsapp: 'WhatsApp', slack: 'Slack' };

  var MAX_ATTEMPTS = 5;
  var BACKOFF_MINUTES = [1, 5, 15, 60, 240];

  var RECAP_PERIODS = [
    { key: 'giornaliero', label: 'Giornaliero' },
    { key: 'settimanale', label: 'Settimanale' },
    { key: 'mensile', label: 'Mensile' }
  ];

  var PLACEHOLDERS = [
    { key: 'nome', label: 'Nome atleta', sample: 'Giulia' },
    { key: 'cognome', label: 'Cognome', sample: 'Rossi' },
    { key: 'data', label: 'Data di oggi', sample: '12/05/2026' },
    { key: 'allenamento', label: 'Allenamento di oggi', sample: '2h in bici, medio' },
    { key: 'aderenza', label: 'Aderenza al piano', sample: 'alta' },
    { key: 'kcal', label: 'Calorie target', sample: '2800' },
    { key: 'peso', label: 'Peso attuale', sample: '68,4' },
    { key: 'coach', label: 'Nome del coach', sample: 'Luca' }
  ];

  function isDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')); }
  function isTime(value) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '')); }

  function dayNumber(date) {
    if (!isDate(date)) return null;
    var ms = Date.parse(String(date) + 'T00:00:00Z');
    return isFinite(ms) ? Math.round(ms / 86400000) : null;
  }
  function dateFromDay(day) {
    var d = new Date(Number(day) * 86400000);
    return isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
  function addDays(date, days) {
    var day = dayNumber(date);
    return day === null ? '' : dateFromDay(day + Number(days || 0));
  }
  function weekday(date) {
    var day = dayNumber(date);
    return day === null ? null : (((day + 3) % 7) + 7) % 7;
  }
  /* Il fuso del prodotto: le date dell'app sono italiane, non quelle del
     processo (il container può partire in UTC). Senza dati di fuso si ripiega
     sull'ora locale, come prima. */
  var PRODUCT_TIMEZONE = 'Europe/Rome';
  var zoneFormat = null;

  /* Spostamento del fuso (in ms) nell'istante dato: `ora locale − ora UTC`. */
  function zoneOffset(at) {
    try {
      if (!zoneFormat) {
        zoneFormat = new Intl.DateTimeFormat('en-US', {
          timeZone: PRODUCT_TIMEZONE, hour12: false,
          year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit'
        });
      }
      var parts = zoneFormat.formatToParts(new Date(at));
      var map = {};
      parts.forEach(function (part) {
        if (part && part.type && part.type !== 'literal') map[part.type] = part.value;
      });
      var hour = Number(map.hour);
      if (hour === 24) hour = 0;
      var asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hour, Number(map.minute), Number(map.second));
      return isFinite(asUtc) ? asUtc - at : null;
    } catch (e) { return null; }
  }

  /* L'ora di Roma di un istante: `{ date, hour, minute }`. */
  function zoneParts(at) {
    var offset = zoneOffset(at);
    if (offset === null) {
      var local = new Date(at);
      return {
        date: local.getFullYear() + '-' + pad(local.getMonth() + 1) + '-' + pad(local.getDate()),
        hour: local.getHours(), minute: local.getMinutes(), offset: null
      };
    }
    var shifted = new Date(at + offset);
    return {
      date: shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate()),
      hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes(), offset: offset
    };
  }

  /* L'istante di un'ora italiana: `date` + `time` letti a Roma, non nel fuso
     del processo. Un'ora che a Roma non esiste (cambio d'ora) vale 0. */
  function stamp(date, time) {
    if (!isDate(date)) return 0;
    var hhmm = isTime(time) ? time : '08:00';
    var wall = Date.parse(String(date) + 'T' + hhmm + ':00Z');
    if (!isFinite(wall)) return 0;
    var first = zoneOffset(wall);
    if (first === null) {
      var local = new Date(String(date) + 'T' + hhmm + ':00');
      return isNaN(local.getTime()) ? 0 : local.getTime();
    }
    /* Il primo tentativo può cadere nell'altra metà dell'anno (ora legale):
       si ripete una volta con lo spostamento dell'istante appena trovato. */
    var at = wall - first;
    var offset = zoneOffset(at);
    if (offset === null) return 0;
    if (offset !== first) at = wall - offset;
    var back = zoneParts(at);
    if (back.date !== String(date) || back.hour !== Number(hhmm.slice(0, 2)) || back.minute !== Number(hhmm.slice(3, 5))) return 0;
    return at;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function todayStamp(now) {
    var d = new Date(Number(now) || Date.now());
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* ---------------- modelli ---------------- */
  function render(text, vars) {
    var source = String(text || '');
    var values = vars && typeof vars === 'object' ? vars : {};
    var missing = [];
    var out = source.replace(/\{\{\s*([a-z]+)\s*\}\}|\[\s*([a-z]+)\s*\]/gi, function (all, a, b) {
      var key = String(a || b || '').toLowerCase();
      if (values[key] === undefined || values[key] === null || values[key] === '') {
        if (missing.indexOf(key) < 0) missing.push(key);
        return all;
      }
      return String(values[key]);
    });
    return { text: out, missing: missing };
  }

  function cleanTemplate(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var name = String(raw.name || '').trim().slice(0, 120);
    var text = String(raw.text || '').trim().slice(0, 4000);
    if (name.length < 2) return { error: 'nome del modello troppo corto' };
    if (text.length < 2) return { error: 'testo del modello vuoto' };
    return {
      template: {
        name: name,
        kind: KINDS.some(function (k) { return k.key === raw.kind; }) ? raw.kind : 'messaggio',
        subject: String(raw.subject || '').slice(0, 160),
        text: text,
        placeholders: detectPlaceholders(text)
      }
    };
  }

  function detectPlaceholders(text) {
    var found = [];
    String(text || '').replace(/\{\{\s*([a-z]+)\s*\}\}|\[\s*([a-z]+)\s*\]/gi, function (all, a, b) {
      var key = String(a || b || '').toLowerCase();
      if (found.indexOf(key) < 0) found.push(key);
      return all;
    });
    return found;
  }

  function cleanItem(input, today) {
    var raw = input && typeof input === 'object' ? input : {};
    var text = String(raw.text || '').trim().slice(0, 4000);
    if (text.length < 2) return { error: 'scrivi il testo della comunicazione' };
    var kind = KINDS.some(function (k) { return k.key === raw.kind; }) ? raw.kind : 'messaggio';
    var schedule = raw.schedule && typeof raw.schedule === 'object' ? raw.schedule : {};
    var kindOfSchedule = SCHEDULES.some(function (s) { return s.key === schedule.kind; }) ? schedule.kind : 'una-tantum';
    var targets = raw.targets && typeof raw.targets === 'object' ? raw.targets : {};
    var mode = ['atleta', 'gruppo', 'tutti'].indexOf(String(targets.mode || '')) >= 0 ? targets.mode : 'tutti';
    var recipients = Array.isArray(targets.ids) ? targets.ids.map(function (id) { return String(id).slice(0, 40); }).filter(Boolean).slice(0, 500) : [];
    if (mode === 'atleta' && !recipients.length) return { error: 'scegli l’atleta destinatario' };
    if (mode === 'gruppo' && !targets.groupId) return { error: 'scegli il gruppo destinatario' };
    var channels = Array.isArray(raw.channels)
      ? raw.channels.filter(function (c) { return CHANNELS.indexOf(c) >= 0; })
      : ['app'];
    if (channels.indexOf('app') < 0) channels.unshift('app');
    var base = {
      kind: kind,
      text: text,
      subject: String(raw.subject || '').slice(0, 160),
      channels: channels,
      targets: { mode: mode, ids: recipients, groupId: String(targets.groupId || '').slice(0, 40) },
      quiet: raw.quiet && typeof raw.quiet === 'object' ? {
        from: isTime(raw.quiet.from) ? raw.quiet.from : '',
        to: isTime(raw.quiet.to) ? raw.quiet.to : ''
      } : null
    };
    base.schedule = { kind: kindOfSchedule, at: 0, date: '', time: '', freq: 'giornaliero', days: [], dayOfMonth: 1, until: '', trigger: '' };
    if (kindOfSchedule === 'una-tantum') {
      var date = isDate(schedule.date) ? String(schedule.date) : (isDate(today) ? today : '');
      if (!date) return { error: 'data di invio non valida' };
      var time = isTime(schedule.time) ? String(schedule.time) : '09:00';
      base.schedule.date = date;
      base.schedule.time = time;
      base.schedule.at = stamp(date, time);
    } else if (kindOfSchedule === 'ricorrente') {
      var freq = ['giornaliero', 'settimanale', 'mensile'].indexOf(schedule.freq) >= 0 ? schedule.freq : 'giornaliero';
      base.schedule.freq = freq;
      base.schedule.time = isTime(schedule.time) ? String(schedule.time) : '09:00';
      base.schedule.days = Array.isArray(schedule.days)
        ? schedule.days.map(Number).filter(function (d) { return d >= 0 && d <= 6; }).slice(0, 7)
        : [];
      if (freq === 'settimanale' && !base.schedule.days.length) base.schedule.days = [weekday(today || todayStamp())];
      base.schedule.dayOfMonth = Math.max(1, Math.min(28, Number(schedule.dayOfMonth) || 1));
      base.schedule.until = isDate(schedule.until) ? String(schedule.until) : '';
    } else {
      var trigger = TRIGGERS.some(function (t) { return t.key === schedule.trigger; }) ? schedule.trigger : 'diario';
      base.schedule.trigger = trigger;
      base.schedule.delayMinutes = Math.max(0, Math.min(1440, Number(schedule.delayMinutes) || 0));
    }
    return { item: base };
  }

  /* ---------------- pianificazione ---------------- */
  /* Prossimo invio dopo `from` (ms). 0 = nessun invio futuro. */
  function nextRun(item, from) {
    if (!item || !item.schedule) return 0;
    var schedule = item.schedule;
    var now = Number(from) || Date.now();
    if (schedule.kind === 'evento') return 0;
    if (schedule.kind === 'una-tantum') {
      if (item.sentAt) return 0;
      var at = Number(schedule.at) || stamp(schedule.date, schedule.time);
      return at > now ? at : (item.createdAt && now - Number(item.createdAt) < 300000 ? at : 0);
    }
    var time = isTime(schedule.time) ? schedule.time : '09:00';
    var minutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    var cursor = new Date(now);
    var today = todayStamp(now);
    for (var i = 0; i < 400; i += 1) {
      var date = addDays(today, i);
      if (schedule.until && date > schedule.until) return 0;
      if (schedule.freq === 'settimanale' && (schedule.days || []).indexOf(weekday(date)) < 0) continue;
      if (schedule.freq === 'mensile' && Number(date.slice(8, 10)) !== Number(schedule.dayOfMonth || 1)) continue;
      var candidate = new Date(date + 'T' + time + ':00');
      if (isNaN(candidate.getTime())) continue;
      var startOfDay = new Date(date + 'T00:00:00').getTime();
      var atMs = startOfDay + minutes * 60000;
      if (atMs <= now) continue;
      return atMs;
    }
    return 0;
  }

  /* Le comunicazioni che devono partire adesso: una per esecuzione dovuta. */
  function dueItems(items, now) {
    var at = Number(now) || Date.now();
    return (Array.isArray(items) ? items : []).filter(function (item) {
      if (!item || item.paused) return false;
      var next = Number(item.nextRunAt) || nextRun(item, at - 1000);
      return next && next <= at;
    });
  }

  function backoffMinutes(attempt) {
    var index = Math.max(0, Math.min(BACKOFF_MINUTES.length - 1, Number(attempt || 1) - 1));
    return BACKOFF_MINUTES[index];
  }

  function retryAt(attempt, now) {
    return (Number(now) || Date.now()) + backoffMinutes(attempt) * 60000;
  }

  /* ---------------- canali ---------------- */
  /* Ordine di consegna: prima i canali chiesti e attivi sul contatto, poi il
     ripiego. L'app c'è sempre, così nulla si perde in silenzio. */
  function resolveChannels(prefs, requested, available) {
    var pref = prefs && typeof prefs === 'object' ? prefs : {};
    var conf = available && typeof available === 'object' ? available : {};
    var wanted = (Array.isArray(requested) ? requested : []).filter(function (c) { return CHANNELS.indexOf(c) >= 0; });
    var out = [];
    wanted.forEach(function (channel) {
      if (channel === 'app') { if (out.indexOf('app') < 0) out.push('app'); return; }
      if (conf[channel] === false) return;
      if (pref[channel] === false) return;
      if (out.indexOf(channel) < 0) out.push(channel);
    });
    if (out.indexOf('app') < 0) out.push('app');
    return out;
  }

  /* Canali esterni di un invio a un gruppo: la richiesta del coach vale solo
     dove la persona non ha spento quel canale in «Canali e notifiche»
     (`pref.email === false`). L'app c'è sempre e si crea a parte. */
  function groupChannels(contact, requested, available) {
    var pref = (contact && contact.pref && typeof contact.pref === 'object') ? contact.pref : {};
    var reach = {
      email: pref.email !== false,
      telegram: pref.telegram !== false,
      whatsapp: pref.whatsapp !== false
    };
    return resolveChannels(reach, requested, available).filter(function (channel) {
      return channel !== 'app' && channel !== 'slack';
    });
  }

  /* Fascia di silenzio: da `from` a `to`, anche a cavallo della mezzanotte. */
  function inQuietHours(quiet, now) {
    if (!quiet || !isTime(quiet.from) || !isTime(quiet.to)) return false;
    var d = new Date(Number(now) || Date.now());
    var minutes = d.getHours() * 60 + d.getMinutes();
    var from = Number(quiet.from.slice(0, 2)) * 60 + Number(quiet.from.slice(3, 5));
    var to = Number(quiet.to.slice(0, 2)) * 60 + Number(quiet.to.slice(3, 5));
    if (from === to) return false;
    if (from < to) return minutes >= from && minutes < to;
    return minutes >= from || minutes < to;
  }

  /* Sposta l'invio alla fine della fascia di silenzio. */
  function afterQuietHours(quiet, now) {
    if (!inQuietHours(quiet, now)) return Number(now) || Date.now();
    var d = new Date(Number(now) || Date.now());
    var to = Number(quiet.to.slice(0, 2));
    var target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), to, Number(quiet.to.slice(3, 5)), 0, 0);
    if (target.getTime() <= d.getTime()) target.setDate(target.getDate() + 1);
    return target.getTime();
  }

  /* ---------------- riepiloghi ---------------- */
  function formatNumber(value, digits) {
    var n = Number(value);
    if (!isFinite(n)) return '—';
    var rounded = Math.round(n * Math.pow(10, digits || 0)) / Math.pow(10, digits || 0);
    return String(rounded).replace('.', ',');
  }

  /* Riepilogo leggibile dei dati dell'atleta per il periodo richiesto. */
  function digestText(kind, data) {
    var info = data && typeof data === 'object' ? data : {};
    var period = RECAP_PERIODS.some(function (p) { return p.key === kind; }) ? kind : 'giornaliero';
    var name = String(info.name || 'atleta').split(' ')[0];
    var lines = [];
    lines.push('Riepilogo ' + period + ' · ' + name + (info.date ? ' · ' + info.date : ''));
    if (info.training) lines.push('Allenamenti: ' + info.training);
    else if (info.activities !== undefined) lines.push('Allenamenti registrati: ' + formatNumber(info.activities, 0));
    if (info.kcal !== undefined) lines.push('Calorie registrate: ' + formatNumber(info.kcal, 0) + ' kcal' + (info.target ? ' su ' + formatNumber(info.target, 0) : ''));
    if (info.protein !== undefined) lines.push('Proteine: ' + formatNumber(info.protein, 0) + ' g');
    if (info.hydration !== undefined) lines.push('Acqua: ' + formatNumber(info.hydration / 1000, 1) + ' L');
    if (info.weight !== undefined) lines.push('Peso: ' + formatNumber(info.weight, 1) + ' kg');
    if (info.rhr !== undefined) lines.push('FC a riposo: ' + formatNumber(info.rhr, 0) + ' bpm');
    if (info.hrv !== undefined) lines.push('HRV: ' + formatNumber(info.hrv, 0) + ' ms');
    if (info.note) lines.push('Note: ' + String(info.note).slice(0, 300));
    if (info.adherence) lines.push('Aderenza al piano: ' + info.adherence);
    if (info.coach) lines.push('— ' + info.coach);
    return lines.join('\n');
  }

  /* Riepilogo settimanale per il coach: la settimana appena conclusa (gli
     ultimi sette giorni fino a ieri), con chi non ha fatto il check-in da
     sette giorni, l'aderenza media al piano, le richieste ancora aperte e le
     visite in scadenza nei prossimi trenta giorni. È un elenco di nomi e
     conteggi, non una pagella: nessuna valutazione dell'atleta. Senza niente
     da segnalare dica che la settimana è in ordine. */
  var WEEKLY_VISIT_DAYS = 30;
  function nameList(names, none) {
    if (!names.length) return none;
    if (names.length <= 12) return names.join(', ');
    return names.slice(0, 12).join(', ') + ' e altri ' + (names.length - 12);
  }
  function weeklyDigest(state, options) {
    var opts = options || {};
    var today = isDate(opts.today) ? String(opts.today) : todayStamp(opts.now);
    var to = addDays(today, -1);
    var from = addDays(to, -6);
    var athletes = Array.isArray(state && state.athletes) ? state.athletes : [];
    var missing = [];
    var quiet = [];
    var noCheckin = [];
    var open = [];
    var visitsDue = [];
    var adherence = { high: 0, medium: 0, low: 0, count: 0, average: null };
    var adherenceSum = 0;
    athletes.forEach(function (a) {
      if (!a || !a.id) return;
      var name = String(a.name || a.id);
      var diary = (a.foodLog || []).filter(function (r) { return r && r.date >= from && r.date <= to; }).length;
      var checkins = (a.log || []).filter(function (r) { return r && r.date >= from && r.date <= to; });
      var checkin = checkins.length;
      if (!diary && !checkin) missing.push(name);
      else if (!diary) quiet.push(name);
      if (!checkin) noCheckin.push(name);
      checkins.forEach(function (row) {
        var level = row && row.adherence;
        if (level === 'high' || level === 'medium' || level === 'low') {
          adherence[level] += 1;
          adherence.count += 1;
          adherenceSum += level === 'high' ? 3 : (level === 'medium' ? 2 : 1);
        }
      });
      (a.planRequests || []).forEach(function (r) { if (r && r.status === 'open' && open.indexOf(name) < 0) open.push(name); });
      (a.visits || []).forEach(function (v) {
        if (!v || !isDate(v.nextDue)) return;
        var days = dayNumber(v.nextDue) - dayNumber(today);
        if (days === null || days < 0 || days > WEEKLY_VISIT_DAYS) return;
        visitsDue.push({ athlete: name, type: String(v.type || 'Visita medica'), date: v.nextDue, days: days });
      });
    });
    adherence.average = adherence.count ? Math.round(adherenceSum / (adherence.count * 3) * 100) : null;
    visitsDue.sort(function (x, y) { return x.days - y.days; });
    /* Le gare del calendario: quelle priorità A si mettono in evidenza, le
       altre restano di contorno. Nessun piano viene toccato. */
    var racesA = [];
    var racesOther = 0;
    var byId = {};
    athletes.forEach(function (a) { if (a && a.id) byId[a.id] = a; });
    var raceEvents = Array.isArray(state && state.calendar && state.calendar.events) ? state.calendar.events : [];
    raceEvents.forEach(function (event) {
      if (!event || event.cancelled || event.type !== 'gara') return;
      var date = String(event.startDate || '').slice(0, 10);
      if (!isDate(date)) return;
      var days = dayNumber(date) - dayNumber(today);
      if (days === null || days < 0 || days > WEEKLY_VISIT_DAYS) return;
      var key = String(event.priority == null ? '' : event.priority).trim().toUpperCase();
      if (key !== 'A' && key !== 'B' && key !== 'C') key = 'B';
      if (key !== 'A') { racesOther += 1; return; }
      var ids = Array.isArray(event.athleteIds) ? event.athleteIds : [];
      var names = ids.map(function (id) { return (byId[id] && byId[id].name) || id; }).filter(Boolean);
      racesA.push({
        title: String(event.title || 'Gara'), date: date, days: days,
        athletes: names, scope: names.length ? names.join(', ') : 'tutti gli atleti'
      });
    });
    racesA.sort(function (x, y) { return x.days - y.days; });
    /* Pianificato e svolto della settimana: sedute di allenamento del
       calendario con il carico stimato, quelle segnate come fatte, quelle
       saltate e quelle rimaste da segnare. Nessun piano viene toccato. */
    var training = calendarBook && typeof calendarBook.trainingComparison === 'function'
      ? calendarBook.trainingComparison(raceEvents, from, to, { today: today })
      : null;
    var visitsText = visitsDue.map(function (row) {
      return row.athlete + ' · ' + row.type + ' · ' + row.date +
        (row.days === 0 ? ' (oggi)' : ' (tra ' + row.days + (row.days === 1 ? ' giorno)' : ' giorni)'));
    }).join('; ');
    var racesText = racesA.map(function (row) {
      return row.title + ' · ' + row.date +
        (row.days === 0 ? ' (oggi)' : ' (tra ' + row.days + (row.days === 1 ? ' giorno)' : ' giorni)')) +
        ' · ' + row.scope;
    }).join('; ');
    var ok = !noCheckin.length && !open.length && !visitsDue.length;
    var lines = ['Riepilogo settimanale · ' + from + ' → ' + to, ''];
    lines.push('Atleti seguiti: ' + athletes.length);
    lines.push('Nessun dato negli ultimi sette giorni: ' + nameList(missing, 'nessuno'));
    lines.push('Solo check-in, nessun pasto: ' + nameList(quiet, 'nessuno'));
    lines.push('Atleti senza check-in da sette giorni: ' + nameList(noCheckin, 'nessuno'));
    lines.push('Aderenza media al piano: ' + (adherence.average === null
      ? 'nessun check-in con aderenza'
      : adherence.average + '% (alta ' + adherence.high + ', media ' + adherence.medium + ', bassa ' + adherence.low + ')'));
    lines.push('Richieste del piano ancora aperte: ' + nameList(open, 'nessuna'));
    lines.push('Visite in scadenza nei prossimi ' + WEEKLY_VISIT_DAYS + ' giorni: ' + (visitsDue.length ? visitsText : 'nessuna'));
    lines.push('Gare priorità A in arrivo nei prossimi ' + WEEKLY_VISIT_DAYS + ' giorni: ' + (racesA.length ? racesText : 'nessuna'));
    lines.push('Gare di contorno (priorità B o C) in arrivo: ' + (racesOther ? racesOther + (racesOther === 1 ? ' gara' : ' gare') : 'nessuna'));
    if (training && training.planned.sessions) {
      lines.push('Pianificato e svolto: ' + training.planned.sessions + (training.planned.sessions === 1 ? ' seduta' : ' sedute') +
        ' pianificate (carico ' + training.planned.load + ') · ' + training.done.sessions + ' svolte (carico ' + training.done.load + ') · ' +
        training.skipped.sessions + ' saltate (carico ' + training.skipped.load + ') · ' + training.missed.sessions + ' da segnare');
      if (training.done.sessions === training.due.sessions && !training.skipped.sessions && !training.missed.sessions) {
        lines.push('Scostamento: in linea, ' + training.done.sessions + ' su ' + training.due.sessions +
          ' sedute svolte, carico ' + training.done.load + ' su ' + training.due.load + '.');
      } else {
        var gapLoad = training.done.load - training.due.load;
        lines.push('Scostamento: ' + training.done.sessions + ' su ' + training.due.sessions + ' sedute svolte' +
          (training.deviation.pct !== null ? ' (' + training.deviation.pct + '%)' : '') +
          ', carico ' + training.done.load + ' su ' + training.due.load +
          (gapLoad ? ' (' + (gapLoad > 0 ? '+' : '-') + Math.abs(gapLoad) + ')' : '') +
          ' · saltate ' + training.skipped.sessions + ' · da segnare ' + training.missed.sessions + '.');
      }
    }
    if (ok) lines.push('La settimana è in ordine: nessun atleta senza check-in, nessuna richiesta aperta, nessuna visita in scadenza.');
    return {
      from: from, to: to, today: today, total: athletes.length, missing: missing, quiet: quiet,
      noCheckins: noCheckin, adherence: adherence, adherenceAverage: adherence.average,
      openRequests: open, visitsDue: visitsDue, racesA: racesA, racesOther: racesOther,
      training: training,
      ok: ok, text: lines.join('\n')
    };
  }

  function statusLabel(status) {
    return STATUS[status] || 'in coda';
  }

  function channelLabel(channel) {
    return CHANNEL_LABELS[channel] || channel;
  }

  function triggerLabel(key) {
    var found = TRIGGERS.find(function (t) { return t.key === key; });
    return found ? found.label : key;
  }

  return {
    KINDS: KINDS,
    SCHEDULES: SCHEDULES,
    TRIGGERS: TRIGGERS,
    NOTIFY_EVENTS: NOTIFY_EVENTS,
    STATUS: STATUS,
    CHANNELS: CHANNELS,
    CHANNEL_LABELS: CHANNEL_LABELS,
    MAX_ATTEMPTS: MAX_ATTEMPTS,
    BACKOFF_MINUTES: BACKOFF_MINUTES,
    RECAP_PERIODS: RECAP_PERIODS,
    PLACEHOLDERS: PLACEHOLDERS,
    isDate: isDate,
    isTime: isTime,
    dayNumber: dayNumber,
    addDays: addDays,
    weekday: weekday,
    stamp: stamp,
    todayStamp: todayStamp,
    render: render,
    detectPlaceholders: detectPlaceholders,
    cleanTemplate: cleanTemplate,
    cleanItem: cleanItem,
    nextRun: nextRun,
    dueItems: dueItems,
    backoffMinutes: backoffMinutes,
    retryAt: retryAt,
    resolveChannels: resolveChannels,
    groupChannels: groupChannels,
    inQuietHours: inQuietHours,
    afterQuietHours: afterQuietHours,
    digestText: digestText,
    weeklyDigest: weeklyDigest,
    statusLabel: statusLabel,
    channelLabel: channelLabel,
    triggerLabel: triggerLabel
  };
});
