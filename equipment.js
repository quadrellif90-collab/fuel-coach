/* Fuel Coach — attrezzatura e manutenzione: bici, scarpe e parti che si
   consumano con distanza o ore. Logica pura condivisa fra server e browser:
   il server valida e salva, l'interfaccia calcola uso e scadenze con le stesse
   regole. Nessuna funzione modifica gli oggetti ricevuti. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCEquipment = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KINDS = [
    { key: 'bike', label: 'Bici' },
    { key: 'shoes', label: 'Scarpe' },
    { key: 'part', label: 'Parte' }
  ];
  var UNITS = [
    { key: 'km', label: 'km' },
    { key: 'h', label: 'ore' }
  ];

  function entry(list, key) {
    for (var i = 0; i < list.length; i += 1) {
      if (list[i].key === key) return list[i];
    }
    return null;
  }

  function kindLabel(kind) {
    var found = entry(KINDS, kind);
    return found ? found.label : '';
  }

  function unitLabel(unit) {
    var found = entry(UNITS, unit);
    return found ? found.label : '';
  }

  function isDate(value) {
    var text = String(value == null ? '' : value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    var ms = Date.parse(text + 'T00:00:00Z');
    if (!isFinite(ms)) return false;
    return new Date(ms).toISOString().slice(0, 10) === text;
  }

  function dayNumber(date) {
    if (!isDate(date)) return null;
    var ms = Date.parse(String(date) + 'T00:00:00Z');
    return isFinite(ms) ? Math.round(ms / 86400000) : null;
  }

  function round1(value) {
    return Math.round(Number(value || 0) * 10) / 10;
  }

  /* Valida una voce di attrezzatura: nome, tipo, unità di consumo, intervallo
     facoltativo (0,1–100000, una cifra decimale), scadenza facoltativa e
     note brevi. Una parte può indicare la bici o le scarpe a cui appartiene. */
  function cleanEquipment(input) {
    var data = input && typeof input === 'object' ? input : {};
    var name = String(data.name == null ? '' : data.name).trim();
    if (!name) return { error: 'indica il nome dell’attrezzatura' };
    if (name.length > 80) return { error: 'il nome può avere al massimo 80 caratteri' };
    var kind = String(data.kind == null ? '' : data.kind).trim();
    if (!entry(KINDS, kind)) return { error: 'scegli il tipo: bici, scarpe o parte' };
    var unit = String(data.unit == null || data.unit === '' ? 'km' : data.unit).trim();
    if (!entry(UNITS, unit)) return { error: 'scegli l’unità di consumo: km o ore' };
    var interval = null;
    if (data.interval !== undefined && data.interval !== null && String(data.interval).trim() !== '') {
      var n = Number(String(data.interval).trim().replace(',', '.'));
      if (!isFinite(n) || n < 0.1 || n > 100000) return { error: 'l’intervallo deve stare fra 0,1 e 100000' };
      interval = Math.max(0.1, round1(n));
    }
    var dueDate = String(data.dueDate == null ? '' : data.dueDate).trim();
    if (dueDate && !isDate(dueDate)) return { error: 'la scadenza deve essere una data valida (AAAA-MM-GG)' };
    var parentId = kind === 'part' ? String(data.parentId == null ? '' : data.parentId).trim().slice(0, 80) : '';
    return {
      equipment: {
        name: name,
        kind: kind,
        parentId: parentId,
        unit: unit,
        interval: interval,
        dueDate: dueDate,
        notes: String(data.notes == null ? '' : data.notes).trim().slice(0, 300)
      }
    };
  }

  /* Valida un intervento: data (oggi se assente), nota obbligatoria e
     prossima scadenza facoltativa. */
  function cleanService(input, defaultDate) {
    var data = input && typeof input === 'object' ? input : {};
    var rawDate = data.date === null || data.date === undefined ? '' : String(data.date).trim();
    if (rawDate && !isDate(rawDate)) return { error: 'la data dell’intervento non è valida' };
    var date = rawDate || (isDate(defaultDate) ? String(defaultDate) : '');
    if (!date) return { error: 'la data dell’intervento non è valida' };
    var note = String(data.note == null ? '' : data.note).trim().slice(0, 300);
    if (!note) return { error: 'scrivi cosa è stato fatto' };
    var rawNext = data.nextDue === null || data.nextDue === undefined ? '' : String(data.nextDue).trim();
    if (rawNext && !isDate(rawNext)) return { error: 'la prossima scadenza deve essere una data valida (AAAA-MM-GG)' };
    return {
      service: {
        date: date,
        note: note,
        nextDue: rawNext || ''
      }
    };
  }

  function servicesOf(item) {
    if (!item || !Array.isArray(item.services)) return [];
    return item.services.filter(function (row) { return row && isDate(row.date); });
  }

  function lastServiceOf(item) {
    var rows = servicesOf(item).slice().sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) || Number(a.at || 0) - Number(b.at || 0);
    });
    return rows.length ? rows[rows.length - 1] : null;
  }

  /* Un'attività conta per la voce se le è associata direttamente oppure se è
     associata alla bici o alle scarpe di cui la voce è parte. */
  function activityMatches(activity, item, assignments) {
    if (!activity || activity.id == null || !item) return false;
    var assigned = String(assignments[String(activity.id)] || '');
    if (!assigned) return false;
    if (assigned === String(item.id || '')) return true;
    return !!(item.kind === 'part' && item.parentId && assigned === String(item.parentId));
  }

  /* Uso dall'ultimo intervento: somma distanza (km) o durata convertita in ore
     delle attività associate con data successiva all'intervento più recente.
     Senza interventi conta tutte le attività associate. */
  function usageOf(item, activities, assignments) {
    var map = assignments && typeof assignments === 'object' ? assignments : {};
    var last = lastServiceOf(item);
    var cutoff = last ? String(last.date) : '';
    var total = 0;
    (Array.isArray(activities) ? activities : []).forEach(function (activity) {
      if (!activityMatches(activity, item, map)) return;
      var date = String(activity.date || '');
      if (cutoff && !(date > cutoff)) return;
      if (item.unit === 'h') total += (Number(activity.duration) || 0) / 60;
      else total += Number(activity.distance) || 0;
    });
    return round1(total);
  }

  /* Stato di una voce: uso, intervallo, quanto manca, scadenza e giorni alla
     scadenza, con il livello `due`, `soon` o `ok` e i motivi. La voce è da
     controllare quando l'intervallo è raggiunto o la scadenza è oggi o passata;
     è vicina alla soglia al 90% dell'intervallo o entro sette giorni. */
  function statusOf(item, activities, assignments, today) {
    var it = item && typeof item === 'object' ? item : {};
    var unit = entry(UNITS, it.unit) ? it.unit : 'km';
    var rawInterval = it.interval === null || it.interval === undefined || it.interval === '' ? null : Number(it.interval);
    var interval = rawInterval !== null && isFinite(rawInterval) && rawInterval >= 0.1 && rawInterval <= 100000 ? round1(rawInterval) : null;
    var used = usageOf({ id: it.id, kind: it.kind, parentId: it.parentId, unit: unit, services: it.services }, activities, assignments);
    var lastService = lastServiceOf(it);
    var dueDate = isDate(it.dueDate) ? String(it.dueDate) : '';
    var todayDate = isDate(today) ? String(today) : '';
    var daysToDue = dueDate && todayDate ? dayNumber(dueDate) - dayNumber(todayDate) : null;
    var dueReasons = [];
    var soonReasons = [];
    if (interval !== null) {
      if (used >= interval) dueReasons.push('interval');
      else if (used >= interval * 0.9) soonReasons.push('interval');
    }
    if (daysToDue !== null) {
      if (daysToDue <= 0) dueReasons.push('date');
      else if (daysToDue <= 7) soonReasons.push('date');
    }
    var level = dueReasons.length ? 'due' : (soonReasons.length ? 'soon' : 'ok');
    return {
      used: used,
      remaining: interval !== null ? round1(Math.max(0, interval - used)) : null,
      interval: interval,
      dueDate: dueDate,
      daysToDue: daysToDue,
      due: level === 'due',
      soon: level === 'soon',
      level: level,
      reasons: dueReasons.concat(soonReasons),
      dueReasons: dueReasons,
      soonReasons: soonReasons,
      lastService: lastService ? {
        id: String(lastService.id || ''),
        date: String(lastService.date),
        note: String(lastService.note || ''),
        nextDue: String(lastService.nextDue || '')
      } : null,
      serviceCount: Array.isArray(it.services) ? it.services.length : 0
    };
  }

  /* Riepilogo dell'attrezzatura con lo stato di ogni voce: elenco delle voci
     arricchite, conteggi e avvisi (prima quelle da controllare, poi quelle in
     scadenza). Non modifica né le voci né le attività. */
  function summary(items, activities, assignments, today) {
    var rows = (Array.isArray(items) ? items : []).map(function (item) {
      var it = item && typeof item === 'object' ? item : {};
      var status = statusOf(it, activities, assignments, today);
      var services = Array.isArray(it.services) ? it.services.slice().sort(function (a, b) {
        return String(b && b.date || '').localeCompare(String(a && a.date || '')) ||
          Number(b && b.at || 0) - Number(a && a.at || 0);
      }) : [];
      return {
        id: String(it.id || ''),
        name: String(it.name || ''),
        kind: String(it.kind || ''),
        parentId: String(it.parentId || ''),
        unit: entry(UNITS, it.unit) ? it.unit : 'km',
        interval: status.interval,
        dueDate: status.dueDate,
        notes: String(it.notes || ''),
        services: services,
        at: Number(it.at || 0),
        used: status.used,
        remaining: status.remaining,
        daysToDue: status.daysToDue,
        due: status.due,
        soon: status.soon,
        level: status.level,
        reasons: status.reasons,
        lastService: status.lastService,
        serviceCount: status.serviceCount
      };
    });
    var due = rows.filter(function (row) { return row.level === 'due'; });
    var soon = rows.filter(function (row) { return row.level === 'soon'; });
    return {
      total: rows.length,
      due: due.length,
      soon: soon.length,
      ok: rows.length - due.length - soon.length,
      alerts: due.concat(soon),
      rows: rows
    };
  }

  /* Le sole voci da controllare adesso (intervallo raggiunto o scadenza
     arrivata), per l'avviso in evidenza. */
  function dueItems(items, activities, assignments, today) {
    return summary(items, activities, assignments, today).alerts.filter(function (row) { return row.due; });
  }

  return {
    KINDS: KINDS,
    UNITS: UNITS,
    kindLabel: kindLabel,
    unitLabel: unitLabel,
    cleanEquipment: cleanEquipment,
    cleanService: cleanService,
    statusOf: statusOf,
    summary: summary,
    dueItems: dueItems
  };
});
