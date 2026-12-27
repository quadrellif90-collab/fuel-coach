'use strict';

/* Rotte del calendario e delle comunicazioni: eventi degli atleti, novità per
   il coach, modelli e comunicazioni schedulate, preferenze di notifica.
   L'invio vero e proprio avviene nella coda gestita dal server (che conosce i
   canali): qui si prepara e si controlla tutto il resto. */

const crypto = require('crypto');
const calendarBook = require('../calendar.js');
const commsBook = require('../comms.js');

const CAPS = {
  events: 5000,
  specialDays: 500,
  templates: 100,
  items: 500,
  queue: 2000,
  log: 2000
};

function id(prefix) {
  return prefix + '_' + crypto.randomBytes(6).toString('hex');
}

function trim(list, cap) {
  return Array.isArray(list) && list.length > cap ? list.slice(-cap) : (Array.isArray(list) ? list : []);
}

function ensureState(state) {
  if (!state.calendar || typeof state.calendar !== 'object') state.calendar = { events: [] };
  if (!Array.isArray(state.calendar.events)) state.calendar.events = [];
  if (!Array.isArray(state.specialDays)) state.specialDays = [];
  if (!state.comms || typeof state.comms !== 'object') state.comms = {};
  ['templates', 'items', 'queue', 'log'].forEach(function (key) {
    if (!Array.isArray(state.comms[key])) state.comms[key] = [];
  });
  if (!state.notifications) state.notifications = [];
  return state;
}

function visibleTo(state, event, athleteId) {
  if (!event) return false;
  if (!athleteId) return true;
  if (!Array.isArray(event.athleteIds) || !event.athleteIds.length) return true;
  return event.athleteIds.indexOf(athleteId) >= 0;
}

function coachNews(state, since) {
  const rows = (state.notifications || []).filter(function (n) {
    return n && n.to === 'coach';
  });
  const filtered = since ? rows.filter(function (n) { return Number(n.created || 0) > Number(since); }) : rows;
  return filtered.slice(-80).reverse();
}

/* I destinatari di una comunicazione, già filtrati sugli atleti del coach. */
function recipientsOf(state, item) {
  const targets = item && item.targets ? item.targets : {};
  const all = state.athletes || [];
  if (targets.mode === 'atleta') {
    return all.filter(function (a) { return targets.ids && targets.ids.indexOf(a.id) >= 0; });
  }
  if (targets.mode === 'gruppo') {
    const group = (state.groups || []).find(function (g) { return g.id === targets.groupId; });
    if (!group) return [];
    return all.filter(function (a) { return (group.ids || []).indexOf(a.id) >= 0; });
  }
  return all.slice();
}

async function handle(ctx) {
  const state = ctx.state;
  const path = ctx.pathname;
  ensureState(state);

  /* Tutti leggono il calendario; a **modificare gli allenamenti** è il coach.
     Con la separazione dei compiti accesa il nutrizionista non cambia le sedute,
     ma può mettere in calendario visite e scadenze: quelle riguardano la salute,
     che è sua. */
  if ((path === '/api/calendar/events' || path === '/api/calendar/events/move') &&
      ctx.req.method !== 'GET' && ctx.canWriteTraining === false) {
    const body = (await ctx.body(ctx.req)) || {};
    /* La modifica di una visita non rimanda il tipo: si guarda anche quello
       che l'evento è già, altrimenti il nutrizionista non riesce a correggerla. */
    const found = Array.isArray(state.calendar.events)
      ? state.calendar.events.find(function (e) { return e && e.id === String(body.id || ''); })
      : null;
    const type = String(body.type || (found && found.type) || '');
    if (['visita', 'scadenza'].indexOf(type) < 0) {
      return ctx.json(ctx.res, 403, {
        error: 'il piano di allenamento è del coach: il nutrizionista mette in calendario visite e scadenze',
        code: 'training-role-required'
      });
    }
  }

  /* ==================== calendario ==================== */
  if (path === '/api/calendar' && ctx.req.method === 'GET') {
    const from = String(ctx.params.get('from') || '');
    const to = String(ctx.params.get('to') || '');
    if (!calendarBook.isDate(from) || !calendarBook.isDate(to)) {
      return ctx.json(ctx.res, 400, { error: 'servono due date valide (from e to, formato AAAA-MM-GG)' });
    }
    const filters = {
      type: String(ctx.params.get('type') || ''),
      athleteId: ctx.role === 'atleta' ? ctx.selfId : String(ctx.params.get('athleteId') || '')
    };
    const events = (state.calendar.events || []).filter(function (event) {
      return visibleTo(state, event, ctx.role === 'atleta' ? ctx.selfId : '');
    });
    const occurrences = calendarBook.occurrencesIn(events, from, to, filters);
    const specialFilter = ctx.role === 'atleta' ? ctx.selfId : String(ctx.params.get('athleteId') || '');
    const specialDays = calendarBook.specialDaysFor(state.specialDays, specialFilter).filter(function (row) {
      return row.from <= to && row.to >= from;
    });
    return ctx.json(ctx.res, 200, {
      from: from,
      to: to,
      types: calendarBook.TYPES,
      occurrences: occurrences,
      specialDays: specialDays,
      specialTypes: calendarBook.SPECIAL_TYPES,
      events: events.length
    });
  }

  if (path === '/api/calendar/events' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach crea gli eventi' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const cleaned = calendarBook.cleanEvent(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const event = Object.assign({ id: id('ev'), createdAt: Date.now(), createdBy: ctx.role }, cleaned.event);
    const clashes = calendarBook.conflicts(event, state.calendar.events);
    state.calendar.events = trim(state.calendar.events.concat([event]), CAPS.events);
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('calendar.create', event.id, { type: event.type });
    if (event.athleteIds.length) {
      event.athleteIds.forEach(function (athleteId) {
        ctx.notify(athleteId, 'Nuovo evento in calendario: ' + event.title + ' il ' + event.startDate + (event.time ? ' alle ' + event.time : ''), { kind: 'calendar', eventId: event.id });
      });
    }
    return ctx.json(ctx.res, 200, { ok: true, event: event, conflicts: clashes.map(function (c) { return { id: c.id, title: c.title, time: c.time }; }) });
  }

  if (path === '/api/calendar/events' && (ctx.req.method === 'PUT' || ctx.req.method === 'PATCH')) {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach modifica gli eventi' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const event = state.calendar.events.find(function (e) { return e.id === String(body.id || ''); });
    if (!event) return ctx.json(ctx.res, 404, { error: 'evento non trovato' });
    const merged = Object.assign({}, event, body);
    const cleaned = calendarBook.cleanEvent(merged, event.startDate);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    Object.assign(event, cleaned.event, { updatedAt: Date.now() });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('calendar.update', event.id, {});
    return ctx.json(ctx.res, 200, { ok: true, event: event });
  }

  /* L'atleta segna come fatta la propria seduta: il sollecito dopo la fine non
     parte più. La data è quella dell'occorrenza, così una ricorrenza resta
     aperta sulle altre date. Lo staff può segnarla per conto dell'atleta. */
  if (path === '/api/calendar/events/done' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    if (!ctx.role) return ctx.json(ctx.res, 403, { error: 'serve una sessione' });
    if (!ctx.isStaff && ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'solo atleta e staff' });
    const body = (await ctx.body(ctx.req)) || {};
    const event = state.calendar.events.find(function (e) { return e && e.id === String(body.id || ''); });
    if (!event) return ctx.json(ctx.res, 404, { error: 'evento non trovato' });
    if (ctx.role === 'atleta' && !visibleTo(state, event, ctx.selfId)) {
      return ctx.json(ctx.res, 403, { error: 'evento di un altro atleta' });
    }
    const date = calendarBook.isDate(body.date) ? String(body.date) : event.startDate;
    if (!calendarBook.hasOccurrence(event, date)) {
      return ctx.json(ctx.res, 400, { error: 'data non in calendario per questo evento' });
    }
    const done = body.done !== false;
    /* Una seduta saltata non si segna come fatta: prima si toglie «saltata». */
    if (done && Array.isArray(event.skippedDates) && event.skippedDates.indexOf(date) >= 0) {
      return ctx.json(ctx.res, 409, {
        error: 'la seduta è saltata: toglila prima «saltata» per segnarla come fatta',
        code: 'calendar-skipped'
      });
    }
    const beforeDates = Array.isArray(event.doneDates) ? event.doneDates.slice() : null;
    const beforeUpdatedAt = event.updatedAt;
    const dates = beforeDates ? beforeDates.slice() : [];
    const index = dates.indexOf(date);
    if (done && index < 0) dates.push(date);
    if (!done && index >= 0) dates.splice(index, 1);
    dates.sort();
    event.doneDates = dates.slice(-400);
    event.updatedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      if (beforeDates) event.doneDates = beforeDates; else delete event.doneDates;
      event.updatedAt = beforeUpdatedAt;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    }
    ctx.audit('calendar.done', event.id, { date: date, done: done });
    return ctx.json(ctx.res, 200, { ok: true, event: event, date: date, done: done });
  }

  /* L'atleta salta una seduta in una data sola: l'occorrenza resta visibile
     come «saltata», la ricorrenza continua sulle altre date e la seduta
     d'origine non cambia. Una seduta saltata non manda promemoria né solleciti
     e non si segna come fatta; togliendo «saltata» torna da fare come prima. */
  if (path === '/api/calendar/events/skip' && ctx.req.method === 'POST') {
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    if (!ctx.role) return ctx.json(ctx.res, 403, { error: 'serve una sessione' });
    if (!ctx.isStaff && ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'solo atleta e staff' });
    const body = (await ctx.body(ctx.req)) || {};
    const event = state.calendar.events.find(function (e) { return e && e.id === String(body.id || ''); });
    if (!event) return ctx.json(ctx.res, 404, { error: 'evento non trovato' });
    if (ctx.role === 'atleta' && !visibleTo(state, event, ctx.selfId)) {
      return ctx.json(ctx.res, 403, { error: 'evento di un altro atleta' });
    }
    const date = calendarBook.isDate(body.date) ? String(body.date) : event.startDate;
    if (!calendarBook.hasOccurrence(event, date)) {
      return ctx.json(ctx.res, 400, { error: 'data non in calendario per questo evento' });
    }
    const skipped = body.skipped !== false;
    const beforeSkipped = Array.isArray(event.skippedDates) ? event.skippedDates.slice() : null;
    const beforeDates = Array.isArray(event.doneDates) ? event.doneDates.slice() : null;
    const beforeUpdatedAt = event.updatedAt;
    const skippedDates = beforeSkipped ? beforeSkipped.slice() : [];
    const doneDates = beforeDates ? beforeDates.slice() : [];
    const skippedAt = skippedDates.indexOf(date);
    const doneAt = doneDates.indexOf(date);
    if (skipped && skippedAt < 0) skippedDates.push(date);
    if (!skipped && skippedAt >= 0) skippedDates.splice(skippedAt, 1);
    /* Saltare una seduta già segnata come fatta la toglie dalle fatte. */
    if (skipped && doneAt >= 0) doneDates.splice(doneAt, 1);
    skippedDates.sort();
    doneDates.sort();
    event.skippedDates = skippedDates.slice(-400);
    event.doneDates = doneDates.slice(-400);
    event.updatedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      if (beforeSkipped) event.skippedDates = beforeSkipped; else delete event.skippedDates;
      if (beforeDates) event.doneDates = beforeDates; else delete event.doneDates;
      event.updatedAt = beforeUpdatedAt;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    }
    ctx.audit('calendar.skip', event.id, { date: date, skipped: skipped });
    return ctx.json(ctx.res, 200, { ok: true, event: event, date: date, skipped: skipped });
  }

  /* Giornate speciali: lo staff segna un periodo (malattia, infortunio, ferie,
     viaggio, riposo o nota). Le sedute coperte si spostano dopo il periodo o
     si sospendono come saltate, secondo la scelta; l'operazione registra prima
     e dopo e si può annullare. Pasti e piano non cambiano. */
  if (path === '/api/calendar/special-days' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo lo staff segna le giornate speciali' });
    if (ctx.canWriteTraining === false) {
      return ctx.json(ctx.res, 403, {
        error: 'le giornate speciali spostano le sedute: il piano di allenamento è del coach',
        code: 'training-role-required'
      });
    }
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const cleaned = calendarBook.cleanSpecialDay(body);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const beforeEvents = state.calendar.events;
    const beforeSpecialDays = state.specialDays;
    const applied = calendarBook.applySpecialDay(beforeEvents, cleaned.specialDay);
    const specialDay = Object.assign({
      id: id('sd'),
      createdAt: Date.now(),
      createdBy: ctx.role
    }, cleaned.specialDay, {
      changes: applied.changes,
      moved: applied.moved,
      suspended: applied.suspended
    });
    state.calendar.events = applied.events;
    state.specialDays = trim(beforeSpecialDays.concat([specialDay]), CAPS.specialDays);
    state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      state.calendar.events = beforeEvents;
      state.specialDays = beforeSpecialDays;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    }
    ctx.audit('calendar.special-day', specialDay.id, {
      type: specialDay.type, from: specialDay.from, to: specialDay.to,
      choice: specialDay.action, moved: applied.moved, suspended: applied.suspended
    });
    const touched = {};
    applied.changes.forEach(function (row) { touched[row.eventId] = true; });
    return ctx.json(ctx.res, 200, {
      ok: true,
      specialDay: specialDay,
      events: state.calendar.events.filter(function (e) { return e && touched[e.id]; }),
      moved: applied.moved,
      suspended: applied.suspended
    });
  }

  /* Annulla una giornata speciale: rimette le sedute com'erano e toglie la
     giornata. Se il calendario è cambiato dopo, non tocca niente e lo dice. */
  if (path === '/api/calendar/special-days/undo' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo lo staff annulla le giornate speciali' });
    if (ctx.canWriteTraining === false) {
      return ctx.json(ctx.res, 403, {
        error: 'le giornate speciali spostano le sedute: il piano di allenamento è del coach',
        code: 'training-role-required'
      });
    }
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const specialDay = state.specialDays.find(function (row) { return row && row.id === String(body.id || ''); });
    if (!specialDay) return ctx.json(ctx.res, 404, { error: 'giornata speciale non trovata' });
    const undone = calendarBook.undoSpecialDay(state.calendar.events, specialDay);
    if (undone.error) return ctx.json(ctx.res, 409, { error: undone.error, code: undone.code });
    const beforeEvents = state.calendar.events;
    const beforeSpecialDays = state.specialDays;
    state.calendar.events = undone.events;
    state.specialDays = beforeSpecialDays.filter(function (row) { return row && row.id !== specialDay.id; });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) {
      state.calendar.events = beforeEvents;
      state.specialDays = beforeSpecialDays;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    }
    ctx.audit('calendar.special-day.undo', specialDay.id, { restored: undone.restored });
    const touched = {};
    (specialDay.changes || []).forEach(function (row) { if (row && row.eventId) touched[row.eventId] = true; });
    return ctx.json(ctx.res, 200, {
      ok: true,
      id: specialDay.id,
      events: state.calendar.events.filter(function (e) { return e && touched[e.id]; }),
      restored: undone.restored
    });
  }

  if (path === '/api/calendar/events/move' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach sposta gli eventi' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const event = state.calendar.events.find(function (e) { return e.id === String(body.id || ''); });
    if (!event) return ctx.json(ctx.res, 404, { error: 'evento non trovato' });
    if (!calendarBook.isDate(body.startDate)) return ctx.json(ctx.res, 400, { error: 'nuova data non valida' });
    event.startDate = String(body.startDate);
    event.endDate = event.endDate && event.endDate < event.startDate ? event.startDate : (event.endDate || event.startDate);
    if (calendarBook.isTime(body.time)) event.time = String(body.time);
    event.updatedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('calendar.move', event.id, { startDate: event.startDate });
    return ctx.json(ctx.res, 200, { ok: true, event: event });
  }

  if (path === '/api/calendar/events' && ctx.req.method === 'DELETE') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach elimina gli eventi' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const before = state.calendar.events.length;
    state.calendar.events = state.calendar.events.filter(function (e) { return e.id !== String(body.id || ''); });
    if (state.calendar.events.length === before) return ctx.json(ctx.res, 404, { error: 'evento non trovato' });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('calendar.delete', String(body.id || ''), {});
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* Novità per il coach: notifiche raggruppabili e segnabili come lette. */
  if (path === '/api/coach/news' && ctx.req.method === 'GET') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    const since = Number(ctx.params.get('since') || 0);
    const rows = coachNews(state, since);
    return ctx.json(ctx.res, 200, {
      news: rows,
      unread: rows.filter(function (n) { return !n.read; }).length
    });
  }

  if (path === '/api/coach/news' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    let changed = 0;
    (state.notifications || []).forEach(function (n) {
      if (!n || n.to !== 'coach') return;
      if (ids.length && ids.indexOf(String(n.id)) < 0) return;
      if (n.read) return;
      n.read = true;
      n.readAt = Date.now();
      changed += 1;
    });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    return ctx.json(ctx.res, 200, { ok: true, changed: changed });
  }

  /* ==================== comunicazioni ==================== */
  if (path === '/api/comms' && ctx.req.method === 'GET') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    return ctx.json(ctx.res, 200, {
      templates: state.comms.templates,
      items: state.comms.items,
      queue: state.comms.queue.slice(-200).reverse(),
      log: state.comms.log.slice(-200).reverse(),
      kinds: commsBook.KINDS,
      schedules: commsBook.SCHEDULES,
      triggers: commsBook.TRIGGERS,
      recapPeriods: commsBook.RECAP_PERIODS,
      placeholders: commsBook.PLACEHOLDERS,
      status: commsBook.STATUS,
      channels: commsBook.CHANNELS,
      groups: state.groups || []
    });
  }

  if (path === '/api/comms/templates' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const cleaned = commsBook.cleanTemplate(body);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const existing = body.id ? state.comms.templates.find(function (t) { return t.id === body.id; }) : null;
    if (existing) {
      Object.assign(existing, cleaned.template, { updatedAt: Date.now() });
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      return ctx.json(ctx.res, 200, { ok: true, template: existing });
    }
    const template = Object.assign({ id: id('tp'), createdAt: Date.now(), by: ctx.role }, cleaned.template);
    state.comms.templates = trim(state.comms.templates.concat([template]), CAPS.templates);
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('comms.template', template.id, {});
    return ctx.json(ctx.res, 200, { ok: true, template: template });
  }

  if (path === '/api/comms/templates' && ctx.req.method === 'DELETE') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    state.comms.templates = state.comms.templates.filter(function (t) { return t.id !== String(body.id || ''); });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    return ctx.json(ctx.res, 200, { ok: true });
  }

  if (path === '/api/comms/items' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const cleaned = commsBook.cleanItem(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const recipients = recipientsOf(state, cleaned.item);
    if (!recipients.length) return ctx.json(ctx.res, 400, { error: 'nessun atleta tra i destinatari scelti' });
    const item = Object.assign({
      id: id('cm'),
      status: 'queued',
      attempts: 0,
      created: Date.now(),
      by: ctx.role
    }, cleaned.item);
    item.nextRunAt = item.schedule.kind === 'evento' ? 0 : commsBook.nextRun(item, Date.now());
    if (item.schedule.kind === 'una-tantum' && item.schedule.at && item.schedule.at <= Date.now()) item.nextRunAt = Date.now();
    state.comms.items = trim(state.comms.items.concat([item]), CAPS.items);
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('comms.schedule', item.id, { kind: item.kind, recipients: recipients.length });
    return ctx.json(ctx.res, 200, { ok: true, item: item, recipients: recipients.map(function (a) { return { id: a.id, name: a.name }; }) });
  }

  if (path === '/api/comms/items' && (ctx.req.method === 'PUT' || ctx.req.method === 'PATCH')) {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const item = state.comms.items.find(function (i) { return i.id === String(body.id || ''); });
    if (!item) return ctx.json(ctx.res, 404, { error: 'comunicazione non trovata' });
    if (body.paused !== undefined) item.paused = !!body.paused;
    if (body.text !== undefined) {
      const merged = Object.assign({}, item, body);
      const cleaned = commsBook.cleanItem(merged, ctx.today);
      if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
      Object.assign(item, cleaned.item);
      item.nextRunAt = item.schedule.kind === 'evento' ? 0 : commsBook.nextRun(item, Date.now());
    }
    item.updatedAt = Date.now();
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('comms.update', item.id, {});
    return ctx.json(ctx.res, 200, { ok: true, item: item });
  }

  if (path === '/api/comms/items' && ctx.req.method === 'DELETE') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    state.comms.items = state.comms.items.filter(function (i) { return i.id !== String(body.id || ''); });
    state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    return ctx.json(ctx.res, 200, { ok: true });
  }

  /* Esecuzione manuale: utile per provare subito una comunicazione. */
  if (path === '/api/comms/run' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova troppo presto' });
    const body = (await ctx.body(ctx.req)) || {};
    const report = await ctx.runComms({ only: String(body.id || '') });
    return ctx.json(ctx.res, 200, { ok: true, report: report });
  }

  /* Riprova di un invio fallito: si rimette in coda azzerando i tentativi
     (al tetto di cinque, senza azzerarli, ogni ripresa cadrebbe al primo
     tentativo) e si consegna subito. L'esito dice se è partita davvero. */
  if (path === '/api/comms/queue/retry' && ctx.req.method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach' });
    if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
    const body = (await ctx.body(ctx.req)) || {};
    const wanted = String(body.id || '');
    const queue = state.comms && Array.isArray(state.comms.queue) ? state.comms.queue : [];
    const entry = queue.find(function (row) { return row && row.id === wanted; });
    if (!entry) return ctx.json(ctx.res, 404, { error: 'invio non trovato' });
    if (entry.status !== 'failed') {
      return ctx.json(ctx.res, 409, { error: 'non è un invio fallito: è «' + commsBook.statusLabel(entry.status) + '»' });
    }
    const previous = JSON.parse(JSON.stringify(entry));
    const beforeNotifs = Array.isArray(state.notifications) ? state.notifications.length : 0;
    entry.status = 'queued';
    entry.attempts = 0;
    entry.error = '';
    entry.nextAttemptAt = Date.now();
    entry.updatedAt = Date.now();
    entry.retriedAt = Date.now();
    state.updatedAt = Date.now();
    const delivered = await ctx.deliverQueue(entry);
    if (!(await ctx.save())) {
      Object.keys(entry).forEach(function (key) { delete entry[key]; });
      Object.assign(entry, previous);
      if (Array.isArray(state.notifications) && state.notifications.length > beforeNotifs) {
        state.notifications = state.notifications.slice(0, beforeNotifs);
      }
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito, riprova' });
    }
    ctx.audit('comms.retry', entry.id, { status: delivered.status });
    return ctx.json(ctx.res, 200, { ok: true, entry: delivered });
  }

  /* Preferenze di notifica dell'atleta (o del coach): canali per evento e
     fasce di silenzio. */
  if (path === '/api/notify-prefs') {
    if (['atleta', 'coach', 'admin'].indexOf(ctx.role) < 0) {
      return ctx.json(ctx.res, 403, { error: 'preferenze di notifica riservate ad atleta, coach e amministratore', code: 'notify-prefs-role-required' });
    }
    const owner = ctx.role === 'atleta' ? ctx.athlete(ctx.selfId) : null;
    if (ctx.req.method === 'GET') {
      const current = ctx.role === 'atleta'
        ? (owner && owner.notify) || {}
        : ((ctx.state.coachProfile && ctx.state.coachProfile.notify) || {});
      return ctx.json(ctx.res, 200, {
        notify: current,
        events: commsBook.NOTIFY_EVENTS,
        channels: commsBook.CHANNELS
      });
    }
    if (ctx.req.method === 'POST') {
      if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
      const body = (await ctx.body(ctx.req)) || {};
      const incoming = body.notify && typeof body.notify === 'object' ? body.notify : {};
      const channels = Array.isArray(incoming.channels)
        ? incoming.channels.filter(function (c) { return commsBook.CHANNELS.indexOf(c) >= 0; })
        : [];
      if (channels.indexOf('app') < 0) channels.unshift('app');
      const events = {};
      if (incoming.events && typeof incoming.events === 'object') {
        Object.keys(incoming.events).slice(0, 12).forEach(function (key) {
          const list = Array.isArray(incoming.events[key])
            ? incoming.events[key].filter(function (c) { return commsBook.CHANNELS.indexOf(c) >= 0; })
            : [];
          events[key.slice(0, 30)] = list;
        });
      }
      const notify = {
        channels: channels,
        events: events,
        quiet: {
          from: commsBook.isTime(incoming.quiet && incoming.quiet.from) ? incoming.quiet.from : '',
          to: commsBook.isTime(incoming.quiet && incoming.quiet.to) ? incoming.quiet.to : ''
        }
      };
      if (ctx.role === 'atleta') {
        if (!owner) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
        owner.notify = notify;
      } else {
        if (!state.coachProfile) state.coachProfile = {};
        state.coachProfile.notify = notify;
      }
      state.updatedAt = Date.now();
      if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
      return ctx.json(ctx.res, 200, { ok: true, notify: notify });
    }
  }

  return false;
}

module.exports = { handle, CAPS, ensureState, recipientsOf, coachNews };
