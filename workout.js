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
  /* I servizi a cui la seduta può essere inviata direttamente, oltre al file
     ZWO e a Intervals.icu. Ogni servizio compare solo se il collegamento
     dell'atleta lo consente. */
  var DELIVERY_PROVIDERS = [
    { key: 'garmin', label: 'Garmin Connect' },
    { key: 'coros', label: 'COROS' },
    { key: 'suunto', label: 'Suunto' }
  ];
  var LOAD_ZONES = { riposo: 1, leggero: 2, moderato: 3, intenso: 4, molto: 5, gara: 6 };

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

  /* Le parti comuni della seduta strutturata: riscaldamento, tenuta e
     defaticamento agli stessi minuti e alla stessa potenza del file ZWO. */
  function structuredPlan(event) {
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
    return {
      title: title,
      minutes: minutes,
      load: load,
      power: power,
      total: total,
      warm: warm,
      steady: steady,
      cool: cool,
      date: date,
      description: 'Carico ' + load + ' · ' + minutes + ' minuti' + (date ? ' · ' + date : '')
    };
  }

  /* Il file ZWO di una seduta: riscaldamento, tenuta e defaticamento, con la
     potenza del carico. Un evento che non è un allenamento non ha un file. */
  function zwo(event) {
    var plan = structuredPlan(event);
    if (plan.error) return { error: plan.error };
    var title = plan.title;
    var power = plan.power;
    var warm = plan.warm;
    var cool = plan.cool;
    var steady = plan.steady;
    var date = plan.date;
    var description = plan.description;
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
      minutes: plan.minutes,
      load: plan.load,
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

  /* Identificativo numerico stabile della seduta per i servizi che vogliono un
     numero: la stessa seduta ripubblicata aggiorna la stessa voce. */
  function stableNumber(value) {
    var text = String(value || 'seduta');
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return String((hash >>> 0) % 2147483000 + 1);
  }

  /* La stessa seduta nel formato strutturato di COROS (piano di allenamento):
     passi di riscaldamento, tenuta e defaticamento con la percentuale della
     FTP. L'identificativo numerico stabile evita di creare un doppione. */
  function corosWorkout(event) {
    var plan = structuredPlan(event);
    if (plan.error) return { error: plan.error };
    var percent = Math.round(plan.power * 100);
    var id = stableNumber(event.id);
    var body = {
      Id: id,
      Title: plan.title,
      Description: 'Fuel Coach · ' + plan.description,
      TotalTime: String(plan.total),
      WorkoutType: 'bike',
      LastModifiedDate: new Date(Number(event.updatedAt) || Number(event.createdAt) || Date.now()).toISOString(),
      Structure: [
        {
          Type: 'Step', Name: 'Riscaldamento', IntensityClass: 'WarmUp',
          Length: { Unit: 'Second', Value: plan.warm },
          IntensityTarget: { Unit: 'RangeOfFtp', MinValue: 40, MaxValue: percent }
        },
        {
          Type: 'Step', Name: 'Tenuta', IntensityClass: 'Active',
          Length: { Unit: 'Second', Value: plan.steady },
          IntensityTarget: { Unit: 'PercentOfFtp', Value: percent }
        },
        {
          Type: 'Step', Name: 'Defaticamento', IntensityClass: 'CoolDown',
          Length: { Unit: 'Second', Value: plan.cool },
          IntensityTarget: { Unit: 'RangeOfFtp', MinValue: 40, MaxValue: percent }
        }
      ]
    };
    return { id: id, body: body };
  }

  /* La seduta strutturata per Garmin Connect (Training API): un segmento con
     i tre passi e il bersaglio in zona di potenza. La data serve per metterla
     nel calendario dell'atleta. */
  function garminWorkout(event) {
    var plan = structuredPlan(event);
    if (plan.error) return { error: plan.error };
    var zone = LOAD_ZONES[plan.load] || 3;
    var sport = { sportTypeId: 2, sportTypeKey: 'cycling', displayOrder: 2 };
    var step = function (order, typeId, typeKey, typeOrder, seconds, targetZone) {
      return {
        type: 'ExecutableStepDTO',
        stepOrder: order,
        stepType: { stepTypeId: typeId, stepTypeKey: typeKey, displayOrder: typeOrder },
        endCondition: { conditionTypeId: 2, conditionTypeKey: 'time', displayOrder: 2 },
        endConditionValue: seconds,
        targetType: { workoutTargetTypeId: 2, workoutTargetTypeKey: 'power.zone', displayOrder: 2 },
        targetValueOne: targetZone,
        targetValueTwo: targetZone
      };
    };
    var body = {
      workoutName: plan.title,
      description: 'Fuel Coach · ' + plan.description,
      sportType: sport,
      workoutSegments: [{
        segmentOrder: 1,
        sportType: sport,
        workoutSteps: [
          step(1, 1, 'warmup', 1, plan.warm, Math.max(1, zone - 1)),
          step(2, 3, 'interval', 3, plan.steady, zone),
          step(3, 2, 'cooldown', 2, plan.cool, 1)
        ]
      }]
    };
    return { body: body, date: plan.date };
  }

  /* La seduta come guida SuuntoPlus: i tre passi con durata e testo, legati
     allo stesso identificativo della seduta. */
  function suuntoGuide(event) {
    var plan = structuredPlan(event);
    if (plan.error) return { error: plan.error };
    var externalId = ('fuel-coach-' + String(event.id || '')).slice(0, 64);
    var step = function (id, title, seconds, note) {
      return {
        id: id,
        type: 'fields',
        title: title.slice(0, 13),
        fields: [
          { type: 'stepDurationCountdown', value: seconds, title: 'Tempo' },
          { type: 'text', value: note.slice(0, 54) }
        ]
      };
    };
    var steps = [
      step('warmup', 'Riscaldamento', plan.warm, 'Carico ' + plan.load + ' · ' + Math.round(plan.power * 100) + '% FTP'),
      step('active', 'Tenuta', plan.steady, 'Mantieni il carico indicato'),
      step('cool', 'Defaticamento', plan.cool, 'Rilassa e chiudi la seduta')
    ];
    steps[0].transitions = [{ condition: { type: 'stepDuration', value: plan.warm }, stepId: 'active' }];
    steps[1].transitions = [{ condition: { type: 'stepDuration', value: plan.steady }, stepId: 'cool' }];
    var body = {
      type: 'sequence',
      name: plan.title.slice(0, 60),
      description: ('Fuel Coach · ' + plan.description).slice(0, 256),
      shortDescription: ('Carico ' + plan.load).slice(0, 23),
      owner: 'Fuel Coach',
      url: 'https://fuel-coach.onrender.com',
      usage: 'workout',
      externalId: externalId,
      steps: steps
    };
    if (plan.date) body.localDate = plan.date;
    return { body: body, externalId: externalId };
  }

  function deliveryProvider(key) {
    var wanted = String(key || '').toLowerCase();
    for (var i = 0; i < DELIVERY_PROVIDERS.length; i += 1) {
      if (DELIVERY_PROVIDERS[i].key === wanted) return DELIVERY_PROVIDERS[i];
    }
    return null;
  }

  /* Se il collegamento del provider consente l'invio diretto della seduta:
     serve un collegamento attivo, non da riautorizzare e non in sola lettura;
     per COROS serve anche l'openId dell'atleta. */
  function deliveryAvailability(providerKey, slot) {
    var info = deliveryProvider(providerKey);
    if (!info) {
      return { provider: String(providerKey || ''), label: String(providerKey || ''), connected: false, ready: false, reason: 'servizio sconosciuto', lastSync: 0 };
    }
    var connected = !!(slot && slot.connected);
    var row = {
      provider: info.key,
      label: info.label,
      connected: connected,
      ready: false,
      reason: '',
      lastSync: Number(slot && (slot.lastSync || slot.lastSyncedAt)) || 0
    };
    if (!connected) { row.reason = 'non collegato'; return row; }
    if (slot.needsReauth) { row.reason = 'da riautorizzare'; return row; }
    if (slot.workoutWrite === false || slot.workoutWrite === 'readonly') { row.reason = 'collegamento in sola lettura'; return row; }
    if (info.key === 'coros' && !(slot.userId || slot.openId)) {
      row.reason = 'openId COROS mancante: ricollega il servizio';
      return row;
    }
    row.ready = true;
    return row;
  }

  function providerWorkout(providerKey, event) {
    var key = String(providerKey || '').toLowerCase();
    if (key === 'garmin') return garminWorkout(event);
    if (key === 'coros') return corosWorkout(event);
    if (key === 'suunto') return suuntoGuide(event);
    return { error: 'servizio di invio sconosciuto' };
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
    DELIVERY_PROVIDERS: DELIVERY_PROVIDERS,
    powerOf: powerOf,
    zwo: zwo,
    intervalsEvent: intervalsEvent,
    deliveryProvider: deliveryProvider,
    deliveryAvailability: deliveryAvailability,
    providerWorkout: providerWorkout,
    sessionFlags: sessionFlags,
    flagsText: flagsText
  };
});
