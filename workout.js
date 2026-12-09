/* Fuel Coach — la seduta di allenamento pronta da caricare sui servizi
   dell'atleta, e cosa le manca.
   - **ZWO** è il formato di Zwift: un file di testo con durata e potenza in
     frazione della FTP. Si costruisce dalla seduta (titolo, minuti, carico) e si
     scarica: l'atleta lo apre in Zwift, o lo carica sul suo rullo.
   - **FIT** non si costruisce qui: è un formato binario e richiede un
     codificatore suo. Garmin e Intervals leggono i file ZWO/TCX e le attività
     sincronizzate; l'invio di una seduta programmata al loro calendario è una
     chiamata al fornitore, non un file.
   Logica pura: nessuna rete, nessun archivio. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCWorkout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* La potenza, in frazione della FTP, per ogni carico: sono i valori con cui si
     scalda, si tiene e si raffredda. Un carico sconosciuto resta moderato. */
  var POWER = { riposo: 0.4, leggero: 0.55, moderato: 0.75, intenso: 0.9, molto: 1.0, gara: 1.05 };
  var LOADS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
  var MAX_MINUTES = 600;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function isDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')); }

  function powerOf(load) { return POWER[String(load || '')] || POWER.moderato; }

  function slug(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'seduta';
  }

  /* Il file ZWO di una seduta: riscaldamento, tenuta e defaticamento, con la
     potenza del carico. Un evento che non è un allenamento non ha un file. */
  function zwo(event) {
    if (!event || event.type !== 'allenamento') return { error: 'il file ZWO esiste per una seduta di allenamento' };
    var minutes = Number(event.minutes);
    if (!isFinite(minutes) || minutes < 5 || minutes > MAX_MINUTES) {
      return { error: 'la seduta non ha una durata utilizzabile (5–' + MAX_MINUTES + ' minuti)' };
    }
    var load = String(event.load || '');
    if (LOADS.indexOf(load) < 0) return { error: 'la seduta non dice il carico' };
    var title = String(event.title || 'Seduta').trim().slice(0, 80) || 'Seduta';
    var power = powerOf(load);
    var total = Math.round(minutes * 60);
    var warm = Math.min(600, Math.round(total * 0.2));
    var cool = Math.min(600, Math.round(total * 0.2));
    var steady = Math.max(60, total - warm - cool);
    var date = isDate(event.startDate) ? String(event.startDate) : '';
    var description = 'Carico ' + load + ' · ' + minutes + ' minuti' + (date ? ' · ' + date : '');
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<workout_file>\n' +
      '  <author>Fuel Coach</author>\n' +
      '  <name>' + esc(title) + '</name>\n' +
      '  <description>' + esc(description) + '</description>\n' +
      '  <sportType>bike</sportType>\n' +
      '  <tags></tags>\n' +
      '  <workout>\n' +
      '    <Warmup Duration="' + warm + '" PowerLow="0.4" PowerHigh="' + power + '"/>\n' +
      '    <SteadyState Duration="' + steady + '" Power="' + power + '"/>\n' +
      '    <Cooldown Duration="' + cool + '" PowerLow="' + power + '" PowerHigh="0.4"/>\n' +
      '  </workout>\n' +
      '</workout_file>\n';
    return {
      name: (date ? date + '-' : '') + slug(title) + '.zwo',
      xml: xml,
      minutes: minutes,
      load: load,
      power: power
    };
  }

  /* Cosa manca a una seduta e cosa è cambiato: si legge in calendario.
     - senza atleta o senza durata o senza carico: la seduta non è utilizzabile;
     - proposta dall'assistente: si sa da dove arriva;
     - già passata e non ancora rivista: va guardata dopo la seduta. */
  function sessionFlags(event, today) {
    var flags = [];
    if (!event || event.type !== 'allenamento') return flags;
    if (!Array.isArray(event.athleteIds) || !event.athleteIds.length) {
      flags.push({ code: 'no-athlete', label: 'nessun atleta', level: 'bad' });
    }
    var minutes = Number(event.minutes);
    if (!isFinite(minutes) || minutes <= 0) {
      flags.push({ code: 'no-minutes', label: 'manca la durata', level: 'warn' });
    }
    if (LOADS.indexOf(String(event.load || '')) < 0) {
      flags.push({ code: 'no-load', label: 'manca il carico', level: 'warn' });
    }
    if (event.source === 'ai') {
      flags.push({ code: 'from-ai', label: 'proposta dall’assistente', level: '' });
    }
    if (isDate(today) && isDate(event.startDate) && String(event.startDate) < String(today) && !event.reviewedAt && Number(event.minutes) > 0) {
      flags.push({ code: 'to-review', label: 'da rivedere dopo la seduta', level: 'warn' });
    }
    return flags;
  }

  /* La seduta sul calendario di Intervals.icu: il file ZWO viaggia in
     `file_contents` (Intervals lo converte nei suoi passi) e `uid` lega la
     stessa seduta, così ripubblicarla la aggiorna invece di duplicarla. Da lì
     Intervals può mandarla all'orologio Garmin dell'atleta, se lui collega il
     suo account: l'app non parla con Garmin. */
  function intervalsEvent(event) {
    if (!event || event.type !== 'allenamento') return { error: 'solo una seduta va su Intervals.icu' };
    if (!isDate(event.startDate)) return { error: 'la seduta non ha una data' };
    var file = zwo(event);
    if (file.error) return { error: file.error };
    var uid = 'fuel-coach-' + String(event.id || '').slice(0, 60);
    return {
      uid: uid,
      body: {
        category: 'WORKOUT',
        start_date_local: String(event.startDate) + 'T00:00:00',
        type: 'Ride',
        name: String(event.title || 'Seduta').slice(0, 80),
        description: 'Fuel Coach · carico ' + file.load + ' · ' + file.minutes + ' minuti',
        uid: uid,
        external_id: uid,
        file_contents: file.xml
      }
    };
  }

  /* Il riassunto delle segnalazioni: una riga per il calendario. */
  function flagsText(flags) {
    var list = Array.isArray(flags) ? flags : [];
    if (!list.length) return '';
    return list.map(function (flag) { return flag.label; }).join(' · ');
  }

  return {
    LOADS: LOADS,
    POWER: POWER,
    MAX_MINUTES: MAX_MINUTES,
    powerOf: powerOf,
    zwo: zwo,
    intervalsEvent: intervalsEvent,
    sessionFlags: sessionFlags,
    flagsText: flagsText
  };
});
