/* Fuel Coach — picchi impossibili di frequenza cardiaca e GPS nella traccia
   di un’attività. Funzioni pure in sola lettura rispetto all’input: trovano i
   punti sospetti, li escludono dai calcoli correggendo la traccia (FC esclusa,
   distanza GPS riallineata, velocità GPS esclusa) e conservano i valori
   originali per poter annullare la correzione.
   I campioni sono le serie compatte di activity-analysis: `t` in secondi, `hr`
   in bpm, `distance` in chilometri e `speed` in km/h. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCActivityFixes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HR_MAX = 230;
  var HR_SPIKE_MIN = 160;
  var HR_SPIKE_DELTA = 40;
  var GPS_DROP_KM = 0.02;
  var GPS_MAX_KMH = { corsa: 50, ciclismo: 120, altro: 160 };
  var FIX_CHANNELS = ['hr', 'distance', 'speed'];

  function isNum(value) { return value != null && value !== '' && isFinite(Number(value)); }
  function num(value) { return isNum(value) ? Number(value) : null; }
  function round(value, digits) {
    var f = Math.pow(10, digits == null ? 2 : digits);
    return Math.round(Number(value) * f) / f;
  }
  function sameValue(a, b) {
    if (a == null && b == null) return true;
    if (a == null || b == null) return false;
    return Number(a) === Number(b);
  }

  function sportOf(activity) {
    var value = String(activity && (activity.sport || activity.type) || '')
      .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    if (/ciclismo|cycling|ride|bike|biking|gravel/.test(value)) return 'ciclismo';
    if (/corsa|run|running|trail|jog/.test(value)) return 'corsa';
    return 'altro';
  }

  function maxSpeedFor(activity) {
    return GPS_MAX_KMH[sportOf(activity)] || GPS_MAX_KMH.altro;
  }

  function cloneActivity(activity) {
    return JSON.parse(JSON.stringify(activity));
  }

  /* Punti sospetti della traccia: una FC oltre il massimo plausibile o un
     picco isolato rispetto ai punti vicini; un salto di distanza che implica
     una velocità impossibile per lo sport, una distanza tornata indietro o una
     velocità GPS fuori scala. Ogni punto porta il valore e il motivo. */
  function detect(activity) {
    var raw = activity && activity.samples;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.t) || raw.t.length < 2) return [];
    var n = raw.t.length;
    var maxKmh = maxSpeedFor(activity);
    var suspects = [];
    var i;
    if (Array.isArray(raw.hr)) {
      for (i = 0; i < n; i += 1) {
        var hr = num(raw.hr[i]);
        if (hr == null) continue;
        var t = num(raw.t[i]);
        var prevHr = i > 0 ? num(raw.hr[i - 1]) : null;
        var nextHr = i < n - 1 ? num(raw.hr[i + 1]) : null;
        if (hr > HR_MAX) {
          suspects.push({
            kind: 'hr', channel: 'hr', index: i, t: t,
            value: hr, previous: prevHr, next: nextHr,
            limit: HR_MAX, reason: 'hr-ceiling'
          });
        } else if (prevHr != null && nextHr != null && hr >= HR_SPIKE_MIN &&
          hr - prevHr >= HR_SPIKE_DELTA && hr - nextHr >= HR_SPIKE_DELTA) {
          suspects.push({
            kind: 'hr', channel: 'hr', index: i, t: t,
            value: hr, previous: prevHr, next: nextHr,
            limit: HR_MAX, reason: 'hr-spike'
          });
        }
      }
    }
    if (Array.isArray(raw.distance)) {
      i = 1;
      while (i < n) {
        var dPrev = num(raw.distance[i - 1]);
        var dCurr = num(raw.distance[i]);
        var tPrev = num(raw.t[i - 1]);
        var tCurr = num(raw.t[i]);
        if (dPrev == null || dCurr == null || tPrev == null || tCurr == null || !(tCurr > tPrev)) {
          i += 1;
          continue;
        }
        var dt = tCurr - tPrev;
        var delta = dCurr - dPrev;
        var speedKmh = delta / (dt / 3600);
        var badSpeed = speedKmh > maxKmh + 0.01;
        var badDrop = delta < -GPS_DROP_KM;
        if (badSpeed || badDrop) {
          suspects.push({
            kind: 'gps', channel: 'distance', index: i, t: tCurr,
            value: dCurr, previous: dPrev,
            deltaKm: round(delta, 3), dt: round(dt, 1), speedKmh: round(speedKmh, 1),
            limitKmh: maxKmh, reason: badSpeed ? 'gps-speed' : 'gps-drop'
          });
          var dNext = i + 1 < n ? num(raw.distance[i + 1]) : null;
          var tNext = i + 1 < n ? num(raw.t[i + 1]) : null;
          var nextReturn = false;
          if (dNext != null && tNext != null && tNext > tCurr) {
            nextReturn = dNext < dCurr - 1e-9 ||
              (badDrop && dNext > dCurr && ((dNext - dCurr) / ((tNext - tCurr) / 3600)) > maxKmh + 0.01);
          }
          if (nextReturn) i += 2;
          else i += 1;
        } else {
          i += 1;
        }
      }
    }
    if (Array.isArray(raw.speed)) {
      var flaggedDistance = {};
      suspects.forEach(function (row) {
        if (row.channel === 'distance') flaggedDistance[row.index] = true;
      });
      for (i = 0; i < n; i += 1) {
        if (flaggedDistance[i]) continue;
        var sp = num(raw.speed[i]);
        if (sp == null) continue;
        if (sp > maxKmh + 0.01 || sp < -0.01) {
          suspects.push({
            kind: 'gps', channel: 'speed', index: i, t: num(raw.t[i]),
            value: sp, limitKmh: maxKmh,
            reason: sp < 0 ? 'gps-speed-negative' : 'gps-speed-channel'
          });
        }
      }
    }
    suspects.sort(function (a, b) {
      if (a.index !== b.index) return a.index - b.index;
      return a.channel.localeCompare(b.channel);
    });
    return suspects;
  }

  /* Riallinea il punto di distanza sospetto: se il punto dopo torna vicino
     alla traccia normale, il punto è un outlier e si sostituisce con
     l’interpolazione fra i due vicini; se il salto (o la caduta) resta nei
     punti successivi, si toglie l’eccesso dal punto in poi. */
  function repairGpsDistance(samples, index, maxKmh) {
    var dist = samples.distance;
    var times = samples.t;
    if (!Array.isArray(dist) || !isNum(times[index]) || !isNum(dist[index])) return;
    var prev = index - 1;
    while (prev >= 0 && !isNum(dist[prev])) prev -= 1;
    if (prev < 0) {
      dist[index] = null;
      return;
    }
    var tIndex = Number(times[index]);
    var tPrev = Number(times[prev]);
    var prevD = Number(dist[prev]);
    var curr = Number(dist[index]);
    var next = index + 1;
    while (next < dist.length && !isNum(dist[next])) next += 1;
    var prevPrev = prev - 1;
    while (prevPrev >= 0 && !isNum(dist[prevPrev])) prevPrev -= 1;
    var priorSpeed = 0;
    if (prevPrev >= 0 && isNum(times[prevPrev])) {
      var dtPrev = tPrev - Number(times[prevPrev]);
      var dd = prevD - Number(dist[prevPrev]);
      if (dtPrev > 0 && dd >= 0 && (dd / dtPrev * 3600) <= maxKmh + 0.01) priorSpeed = dd / dtPrev;
    }
    var expected = prevD + priorSpeed * Math.max(0, tIndex - tPrev);
    if (next < dist.length) {
      var nextD = Number(dist[next]);
      var tNext = isNum(times[next]) ? Number(times[next]) : tIndex;
      var expectedNext = expected + priorSpeed * Math.max(0, tNext - tIndex);
      if (Math.abs(nextD - expectedNext) < Math.abs(nextD - curr)) {
        var span = tNext - tPrev;
        var corrected = span > 0 ? prevD + (nextD - prevD) * ((tIndex - tPrev) / span) : prevD;
        if (nextD >= prevD) corrected = Math.max(prevD, Math.min(nextD, corrected));
        dist[index] = round(corrected, 4);
        return;
      }
    }
    var excess = curr - expected;
    if (!isFinite(excess)) {
      dist[index] = null;
      return;
    }
    for (var k = index; k < dist.length; k += 1) {
      if (isNum(dist[k])) dist[k] = round(Number(dist[k]) - excess, 4);
    }
  }

  /* Esclude dai calcoli tutti i picchi sospetti della traccia e restituisce
     una copia dell’attività con `sampleFix` (prima/dopo e valori originali).
     L’attività passata non viene modificata. */
  function excludeSpikes(activity, options) {
    if (!activity || typeof activity !== 'object' || !activity.samples || typeof activity.samples !== 'object') {
      return { error: 'attività non valida', code: 'invalid-activity' };
    }
    if (activity.sampleFix && Array.isArray(activity.sampleFix.fixes) && activity.sampleFix.fixes.length) {
      return { error: 'attività già corretta: annulla prima', code: 'already-fixed' };
    }
    var suspects = detect(activity);
    if (!suspects.length) return { error: 'nessun picco sospetto da escludere', code: 'no-spikes' };
    var raw = activity.samples;
    var copy = cloneActivity(activity);
    var samples = copy.samples;
    var original = {};
    FIX_CHANNELS.forEach(function (channel) {
      original[channel] = Array.isArray(raw[channel]) ? raw[channel].slice() : null;
    });
    suspects.forEach(function (row) {
      if (row.channel === 'hr' && Array.isArray(samples.hr)) samples.hr[row.index] = null;
      if (row.channel === 'speed' && Array.isArray(samples.speed)) samples.speed[row.index] = null;
    });
    var maxKmh = maxSpeedFor(activity);
    suspects.forEach(function (row) {
      if (row.channel === 'distance') repairGpsDistance(samples, row.index, maxKmh);
    });
    var changes = [];
    FIX_CHANNELS.forEach(function (channel) {
      if (!Array.isArray(samples[channel])) return;
      var beforeList = original[channel] || [];
      for (var i = 0; i < samples[channel].length; i += 1) {
        var before = i < beforeList.length ? beforeList[i] : null;
        var after = samples[channel][i];
        if (sameValue(before, after)) continue;
        changes.push({
          channel: channel,
          index: i,
          before: before == null ? null : before,
          after: after == null ? null : after
        });
      }
    });
    var fixes = suspects.map(function (row) {
      var before = Array.isArray(original[row.channel]) && row.index < original[row.channel].length
        ? original[row.channel][row.index] : row.value;
      var after = Array.isArray(samples[row.channel]) ? samples[row.channel][row.index] : null;
      return {
        kind: row.kind,
        channel: row.channel,
        index: row.index,
        t: row.t,
        reason: row.reason,
        before: before == null ? null : before,
        after: after == null ? null : after
      };
    });
    var opts = options && typeof options === 'object' ? options : {};
    copy.sampleFix = {
      version: 1,
      appliedAt: isNum(opts.at) ? Number(opts.at) : Date.now(),
      appliedBy: String(opts.by || ''),
      fixes: fixes,
      changes: changes
    };
    return { activity: copy, fixes: fixes, changes: changes.length };
  }

  /* Ripristina i valori originali della traccia e toglie `sampleFix`. */
  function undoFix(activity) {
    if (!activity || typeof activity !== 'object') {
      return { error: 'attività non valida', code: 'invalid-activity' };
    }
    var fix = activity.sampleFix;
    if (!fix || !Array.isArray(fix.changes)) {
      return { error: 'nessuna correzione da annullare', code: 'no-fix' };
    }
    var copy = cloneActivity(activity);
    delete copy.sampleFix;
    if (!copy.samples || typeof copy.samples !== 'object') copy.samples = {};
    fix.changes.forEach(function (change) {
      if (!change || FIX_CHANNELS.indexOf(change.channel) < 0) return;
      if (!Array.isArray(copy.samples[change.channel])) copy.samples[change.channel] = [];
      copy.samples[change.channel][change.index] = change.before === undefined ? null : change.before;
    });
    return { activity: copy };
  }

  return {
    HR_MAX: HR_MAX,
    HR_SPIKE_MIN: HR_SPIKE_MIN,
    HR_SPIKE_DELTA: HR_SPIKE_DELTA,
    GPS_DROP_KM: GPS_DROP_KM,
    GPS_MAX_KMH: GPS_MAX_KMH,
    detect: detect,
    excludeSpikes: excludeSpikes,
    undoFix: undoFix
  };
});
