/* Fuel Coach — analisi di un’attività importata: giri e intervalli ripetuti,
   tempo in zone, salite e decoupling aerobico. Funzioni pure e in sola
   lettura: non modificano l’attività e, quando i dati non bastano, dicono
   cosa manca senza inventare valori.
   I campioni (`activity.samples`) sono serie compatte con gli stessi indici:
   `t` in secondi dall’inizio, `hr` in bpm, `power` in watt, `altitude` in
   metri, `distance` in chilometri e `speed` in km/h; un canale assente non
   compare. I giri (`activity.laps`) portano minuti, chilometri, FC, potenza e
   dislivello quando il file li dichiara. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCActivityAnalysis = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_SAMPLES = 300;
  var MAX_GAP_SECONDS = 300;
  var CLIMB_MIN_GAIN_M = 30;
  var CLIMB_MIN_SECONDS = 60;
  var INTERVAL_MIN_SECONDS = 60;
  var INTERVAL_RECOVERY_GAP_SECONDS = 30;
  var DECOUPLING_MIN_SECONDS = 1200;
  var DECOUPLING_HALF_MIN_SECONDS = 300;

  function isNum(value) { return value != null && value !== '' && isFinite(Number(value)); }
  function num(value) { return isNum(value) ? Number(value) : null; }
  function round(value, digits) {
    var f = Math.pow(10, digits == null ? 1 : digits);
    return Math.round(value * f) / f;
  }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function mean(values) {
    var list = (Array.isArray(values) ? values : []).filter(function (v) { return isNum(v); });
    if (!list.length) return null;
    return list.reduce(function (sum, v) { return sum + Number(v); }, 0) / list.length;
  }
  function median(values) {
    var list = (Array.isArray(values) ? values : []).filter(function (v) { return isNum(v); })
      .map(Number).sort(function (a, b) { return a - b; });
    if (!list.length) return null;
    var mid = Math.floor(list.length / 2);
    return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
  }

  /* ---------------- campioni ---------------- */

  function averageChannel(rows, key) {
    var sum = 0;
    var count = 0;
    rows.forEach(function (row) {
      if (row[key] != null) { sum += row[key]; count += 1; }
    });
    return count ? sum / count : null;
  }
  function maxChannel(rows, key) {
    var max = null;
    rows.forEach(function (row) {
      if (row[key] != null && (max == null || row[key] > max)) max = row[key];
    });
    return max;
  }

  /* Riduce una serie di campioni a non più di MAX_SAMPLES punti, mediando i
     valori in ogni intervallo di tempo. Restituisce solo i canali presenti. */
  function compressSamples(points) {
    var list = [];
    (Array.isArray(points) ? points : []).forEach(function (point) {
      if (!point || !isNum(point.t)) return;
      var t = Number(point.t);
      if (!(t >= 0) || !isFinite(t)) return;
      list.push({
        t: t,
        hr: num(point.hr),
        power: num(point.power),
        altitude: num(point.altitude),
        distance: num(point.distance),
        speed: num(point.speed),
        lat: num(point.lat),
        lon: num(point.lon)
      });
    });
    list.sort(function (a, b) { return a.t - b.t; });
    var clean = [];
    list.forEach(function (row) {
      if (clean.length && row.t <= clean[clean.length - 1].t) return;
      clean.push(row);
    });
    if (clean.length < 2) return null;
    var first = clean[0].t;
    var last = clean[clean.length - 1].t;
    var span = last - first;
    if (!(span > 0)) return null;
    var groups = [];
    if (clean.length <= MAX_SAMPLES) {
      clean.forEach(function (row) { groups.push([row]); });
    } else {
      var i;
      for (i = 0; i < MAX_SAMPLES; i += 1) groups.push([]);
      clean.forEach(function (row) {
        var index = Math.floor((row.t - first) / span * MAX_SAMPLES);
        if (index < 0) index = 0;
        if (index >= MAX_SAMPLES) index = MAX_SAMPLES - 1;
        groups[index].push(row);
      });
    }
    var keys = ['hr', 'power', 'altitude', 'distance', 'speed', 'lat', 'lon'];
    var out = { t: [] };
    keys.forEach(function (key) { out[key] = []; });
    groups.forEach(function (group) {
      if (!group.length) return;
      out.t.push(Math.round(averageChannel(group, 't')));
      keys.forEach(function (key) {
        var raw = key === 'distance' ? maxChannel(group, key) : averageChannel(group, key);
        if (raw == null) { out[key].push(null); return; }
        var digits = key === 'hr' || key === 'power' ? 0 : (key === 'distance' ? 2 : (key === 'lat' || key === 'lon' ? 6 : 1));
        out[key].push(round(raw, digits));
      });
    });
    if (out.t.length < 2) return null;
    keys.forEach(function (key) {
      var any = out[key].some(function (value) { return value != null; });
      if (!any) delete out[key];
    });
    return out;
  }

  function sampleValue(array, index) {
    if (!Array.isArray(array)) return null;
    return num(array[index]);
  }

  /* Legge i campioni dell’attività in punti ordinati per tempo; una serie
     vuota o troppo corta non permette alcuna analisi. */
  function readSamples(activity) {
    var raw = activity && activity.samples;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.t)) return [];
    var out = [];
    for (var i = 0; i < raw.t.length; i += 1) {
      var t = num(raw.t[i]);
      if (t == null || t < 0) continue;
      out.push({
        t: t,
        hr: sampleValue(raw.hr, i),
        power: sampleValue(raw.power, i),
        altitude: sampleValue(raw.altitude, i),
        distance: sampleValue(raw.distance, i),
        speed: sampleValue(raw.speed, i)
      });
    }
    out.sort(function (a, b) { return a.t - b.t; });
    var clean = [];
    out.forEach(function (row) {
      if (clean.length && row.t <= clean[clean.length - 1].t) return;
      clean.push(row);
    });
    return clean.length >= 2 ? clean : [];
  }

  /* ---------------- giri ---------------- */

  function readLaps(activity) {
    if (!activity || !Array.isArray(activity.laps)) return [];
    var rows = [];
    activity.laps.forEach(function (lap, index) {
      if (!lap || typeof lap !== 'object') return;
      var minutes = num(lap.minutes);
      if (minutes == null || minutes <= 0) return;
      rows.push({
        index: index + 1,
        minutes: minutes,
        distanceKm: num(lap.distanceKm),
        avgHr: num(lap.avgHr),
        avgPower: num(lap.avgPower),
        ascentM: num(lap.ascentM)
      });
    });
    return rows;
  }

  /* Giri da chilometro quando il file non porta i giri ma la traccia ha la
     distanza: ogni chilometro percorso diventa un giro con i valori medi. */
  function kmLaps(samples) {
    if (!samples || samples.length < 2) return [];
    var buckets = {};
    var order = [];
    for (var i = 0; i < samples.length - 1; i += 1) {
      var from = samples[i];
      var to = samples[i + 1];
      if (from.distance == null || to.distance == null) continue;
      var delta = to.distance - from.distance;
      if (!(delta >= 0)) continue;
      var dt = to.t - from.t;
      if (!(dt > 0) || dt > MAX_GAP_SECONDS) continue;
      var mid = (from.distance + to.distance) / 2;
      var index = Math.floor(mid);
      var bucket = buckets[index];
      if (!bucket) {
        bucket = buckets[index] = {
          index: index, startT: from.t, endT: to.t,
          minDistance: from.distance, maxDistance: to.distance,
          hrSum: 0, hrSec: 0, powerSum: 0, powerSec: 0, ascent: 0, lastAlt: from.altitude
        };
        order.push(index);
      }
      bucket.endT = Math.max(bucket.endT, to.t);
      bucket.startT = Math.min(bucket.startT, from.t);
      bucket.minDistance = Math.min(bucket.minDistance, from.distance);
      bucket.maxDistance = Math.max(bucket.maxDistance, to.distance);
      if (from.hr != null) { bucket.hrSum += from.hr * dt; bucket.hrSec += dt; }
      if (from.power != null) { bucket.powerSum += from.power * dt; bucket.powerSec += dt; }
      if (to.altitude != null) {
        if (bucket.lastAlt != null && to.altitude > bucket.lastAlt) bucket.ascent += to.altitude - bucket.lastAlt;
        bucket.lastAlt = to.altitude;
      } else if (from.altitude != null) {
        bucket.lastAlt = from.altitude;
      }
    }
    order.sort(function (a, b) { return a - b; });
    return order.map(function (key, position) {
      var bucket = buckets[key];
      var minutes = (bucket.endT - bucket.startT) / 60;
      var distanceKm = bucket.maxDistance - bucket.minDistance;
      return {
        index: position + 1,
        minutes: round(minutes, 1),
        distanceKm: round(distanceKm, 2),
        avgHr: bucket.hrSec ? Math.round(bucket.hrSum / bucket.hrSec) : null,
        avgPower: bucket.powerSec ? Math.round(bucket.powerSum / bucket.powerSec) : null,
        ascentM: Math.round(bucket.ascent) || null
      };
    }).filter(function (lap) { return lap.minutes > 0 && lap.distanceKm > 0; });
  }

  /* ---------------- intervalli ripetuti ---------------- */

  function zoneList(zones, basis) {
    if (!zones || typeof zones !== 'object') return [];
    var list = basis === 'power' ? zones.power : zones.heart;
    return Array.isArray(list) ? list.filter(function (zone) { return zone && typeof zone === 'object'; }) : [];
  }
  function hasZones(zones) {
    return zoneList(zones, 'power').length > 0 || zoneList(zones, 'heart').length > 0;
  }
  function zoneThreshold(zones, metric) {
    var list = zoneList(zones, metric === 'power' ? 'power' : 'heart');
    if (list.length < 4) return null;
    var threshold = num(metric === 'power' ? list[3].fromW : list[3].fromBpm);
    return threshold != null && threshold > 0 ? threshold : null;
  }
  function intervalMetric(zones, hasPower, hasHr) {
    var powerThreshold = zoneThreshold(zones, 'power');
    if (hasPower && powerThreshold != null) return { metric: 'power', threshold: powerThreshold, unit: 'W' };
    var heartThreshold = zoneThreshold(zones, 'heart');
    if (hasHr && heartThreshold != null) return { metric: 'heart', threshold: heartThreshold, unit: 'bpm' };
    return null;
  }

  /* Intervalli ripetuti dai giri: almeno due giri di lavoro sopra la soglia
     (inizio della zona Soglia del test: 90% della FTP o 94% della FC di
     soglia) di durata simile e separati da almeno un giro di recupero. */
  function intervalsFromLaps(laps, zones) {
    var usable = (Array.isArray(laps) ? laps : []).filter(function (lap) { return lap && lap.minutes > 0; });
    if (usable.length < 2) return null;
    var hasPower = usable.some(function (lap) { return lap.avgPower != null; });
    var hasHr = usable.some(function (lap) { return lap.avgHr != null; });
    var pick = intervalMetric(zones, hasPower, hasHr);
    if (!pick) return null;
    var key = pick.metric === 'power' ? 'avgPower' : 'avgHr';
    var rows = [];
    usable.forEach(function (lap, position) {
      var value = num(lap[key]);
      if (value == null) return;
      rows.push({ pos: position, minutes: lap.minutes, value: value });
    });
    if (rows.length < 2) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'laps' };
    var work = rows.filter(function (row) { return row.value >= pick.threshold; });
    if (work.length < 2) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'laps' };
    var best = [];
    work.forEach(function (base) {
      var cluster = work.filter(function (row) {
        return row.minutes >= base.minutes * 0.75 && row.minutes <= base.minutes * 1.33;
      });
      if (cluster.length > best.length) best = cluster;
    });
    best.sort(function (a, b) { return a.pos - b.pos; });
    var spaced = true;
    for (var i = 1; i < best.length; i += 1) {
      if (best[i].pos - best[i - 1].pos < 2) spaced = false;
    }
    if (!spaced) {
      var picked = [];
      best.forEach(function (row) {
        if (!picked.length || row.pos - picked[picked.length - 1].pos >= 2) picked.push(row);
      });
      best = picked;
    }
    if (best.length < 2) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'laps' };
    var workSeconds = median(best.map(function (row) { return row.minutes * 60; }));
    var workAvg = mean(best.map(function (row) { return row.value; }));
    var recoveries = [];
    var selectedPositions = {};
    best.forEach(function (row) { selectedPositions[row.pos] = true; });
    var firstPos = best[0].pos;
    var lastPos = best[best.length - 1].pos;
    rows.forEach(function (row) {
      if (row.pos > firstPos && row.pos < lastPos && !selectedPositions[row.pos]) recoveries.push(row);
    });
    return {
      reps: best.length,
      workSeconds: Math.round(workSeconds),
      workMinutes: round(workSeconds / 60, 1),
      recoverySeconds: recoveries.length ? Math.round(mean(recoveries.map(function (row) { return row.minutes * 60; }))) : null,
      avgWork: workAvg == null ? null : Math.round(workAvg),
      avgRecovery: recoveries.length ? Math.round(mean(recoveries.map(function (row) { return row.value; }))) : null,
      metric: pick.metric,
      unit: pick.unit,
      source: 'laps'
    };
  }

  /* Intervalli ripetuti dalla traccia: periodi sopra la soglia di almeno un
     minuto, separati da almeno trenta secondi sotto soglia e con durata simile
     fra loro (almeno due ripetizioni). La serie si media su ±15 secondi prima
     di leggere la soglia, così un singolo campione fuori posto non crea un
     intervallo. */
  function intervalsFromSamples(samples, zones) {
    if (!samples || samples.length < 3) return null;
    var hasPower = samples.some(function (p) { return p.power != null; });
    var hasHr = samples.some(function (p) { return p.hr != null; });
    var pick = intervalMetric(zones, hasPower, hasHr);
    if (!pick) return null;
    var key = pick.metric === 'power' ? 'power' : 'hr';
    var pts = [];
    samples.forEach(function (p) {
      if (p[key] != null) pts.push({ t: p.t, v: p[key] });
    });
    if (pts.length < 3) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'samples' };
    var smooth = pts.map(function (p) {
      var sum = 0;
      var count = 0;
      pts.forEach(function (q) {
        if (Math.abs(q.t - p.t) <= 15) { sum += q.v; count += 1; }
      });
      return { t: p.t, v: count ? sum / count : p.v };
    });
    var bouts = [];
    var current = null;
    smooth.forEach(function (p) {
      if (p.v >= pick.threshold) {
        if (!current) current = { start: p.t, last: p.t };
        else current.last = p.t;
      } else if (current && p.t - current.last > INTERVAL_RECOVERY_GAP_SECONDS) {
        bouts.push({ start: current.start, end: current.last });
        current = null;
      }
    });
    if (current) bouts.push({ start: current.start, end: current.last });
    var workBouts = bouts.map(function (bout) {
      return { start: bout.start, end: bout.end, seconds: bout.end - bout.start };
    }).filter(function (bout) { return bout.seconds >= INTERVAL_MIN_SECONDS; });
    if (workBouts.length < 2) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'samples' };
    var best = [];
    workBouts.forEach(function (base) {
      var cluster = workBouts.filter(function (row) {
        return row.seconds >= base.seconds * 0.75 && row.seconds <= base.seconds * 1.33;
      });
      if (cluster.length > best.length) best = cluster;
    });
    if (best.length < 2) return { reps: 0, metric: pick.metric, unit: pick.unit, source: 'samples' };
    best.sort(function (a, b) { return a.start - b.start; });
    function averageBetween(start, end) {
      var sum = 0;
      var count = 0;
      pts.forEach(function (p) {
        if (p.t >= start && p.t <= end) { sum += p.v; count += 1; }
      });
      return count ? sum / count : null;
    }
    var workSeconds = median(best.map(function (bout) { return bout.seconds; }));
    var workAvg = mean(best.map(function (bout) { return averageBetween(bout.start, bout.end); }));
    var gaps = [];
    var recoveryValues = [];
    for (var i = 1; i < best.length; i += 1) {
      var gap = best[i].start - best[i - 1].end;
      if (gap > 0) {
        gaps.push(gap);
        var recovery = averageBetween(best[i - 1].end + 1, best[i].start - 1);
        if (recovery != null) recoveryValues.push(recovery);
      }
    }
    return {
      reps: best.length,
      workSeconds: Math.round(workSeconds),
      workMinutes: round(workSeconds / 60, 1),
      recoverySeconds: gaps.length ? Math.round(mean(gaps)) : null,
      avgWork: workAvg == null ? null : Math.round(workAvg),
      avgRecovery: recoveryValues.length ? Math.round(mean(recoveryValues)) : null,
      metric: pick.metric,
      unit: pick.unit,
      source: 'samples'
    };
  }

  /* ---------------- tempo in zone ---------------- */

  function zoneIndex(list, value, fromKey, toKey) {
    for (var i = 0; i < list.length; i += 1) {
      var from = Number(list[i][fromKey]);
      var to = list[i][toKey] == null ? null : Number(list[i][toKey]);
      if (i === 0 && value < from) return 0;
      if (value >= from && (to == null || value < to)) return i;
    }
    return list.length - 1;
  }

  /* Tempo passato in ogni zona del test: usa la potenza con le zone della FTP
     e, se la traccia non ha la potenza, la frequenza cardiaca con le zone
     della FC di soglia. Senza test o senza il canale corrispondente non
     restituisce nulla. */
  function computeZones(samples, zones) {
    if (!samples || samples.length < 2) return null;
    var power = zoneList(zones, 'power');
    var heart = zoneList(zones, 'heart');
    var hasPower = samples.some(function (p) { return p.power != null; });
    var hasHr = samples.some(function (p) { return p.hr != null; });
    var basis = null;
    var list = [];
    if (power.length && hasPower) { basis = 'power'; list = power; }
    else if (heart.length && hasHr) { basis = 'heart'; list = heart; }
    if (!basis) return null;
    var fromKey = basis === 'power' ? 'fromW' : 'fromBpm';
    var toKey = basis === 'power' ? 'toW' : 'toBpm';
    var seconds = list.map(function () { return 0; });
    var total = 0;
    for (var i = 0; i < samples.length - 1; i += 1) {
      var value = basis === 'power' ? samples[i].power : samples[i].hr;
      if (value == null) continue;
      var dt = samples[i + 1].t - samples[i].t;
      if (!(dt > 0)) continue;
      if (dt > MAX_GAP_SECONDS) dt = MAX_GAP_SECONDS;
      var index = zoneIndex(list, value, fromKey, toKey);
      if (index < 0) continue;
      seconds[index] += dt;
      total += dt;
    }
    if (!(total > 0)) return null;
    var rows = list.map(function (zone, i) {
      return {
        zone: Number(zone.zone) || i + 1,
        name: String(zone.name || ''),
        from: num(zone[fromKey]),
        to: num(zone[toKey]),
        minutes: round(seconds[i] / 60, 1),
        pct: Math.round(seconds[i] / total * 100)
      };
    });
    return {
      basis: basis,
      unit: basis === 'power' ? 'W' : 'bpm',
      totalMinutes: round(total / 60, 1),
      rows: rows
    };
  }

  function zonesMissingText(samples, zones) {
    if (!samples || !samples.length) {
      return 'manca la traccia campione (tempi, FC o potenza): il tempo in zone non si calcola.';
    }
    if (!hasZones(zones)) return 'manca un test con FTP o FC di soglia: il tempo in zone non si calcola.';
    var powerZones = zoneList(zones, 'power').length > 0;
    var heartZones = zoneList(zones, 'heart').length > 0;
    var hasPower = samples.some(function (p) { return p.power != null; });
    var hasHr = samples.some(function (p) { return p.hr != null; });
    if ((powerZones && hasPower) || (heartZones && hasHr)) {
      return 'la traccia non ha abbastanza tempo con potenza o frequenza cardiaca: il tempo in zone non si calcola.';
    }
    var missing = [];
    if (powerZones) missing.push('la potenza');
    if (heartZones) missing.push('la frequenza cardiaca');
    return 'la traccia non ha ' + missing.join(' né ') + ': il tempo in zone non si calcola.';
  }

  /* ---------------- salite ---------------- */

  /* Salite dalla quota altimetrica della traccia: un tratto in salita di
     almeno 30 m e un minuto, che si chiude quando la quota scende di almeno
     un quarto del dislivello (e almeno 10 m). */
  function detectClimbs(samples) {
    var pts = (samples || []).filter(function (p) { return p.altitude != null; });
    if (pts.length < 2) return null;
    var climbs = [];
    var start = pts[0];
    var peak = pts[0];
    function recordClimb() {
      var gain = peak.altitude - start.altitude;
      if (!(gain >= CLIMB_MIN_GAIN_M) || !(peak.t - start.t >= CLIMB_MIN_SECONDS)) return;
      var distanceKm = start.distance != null && peak.distance != null && peak.distance > start.distance
        ? peak.distance - start.distance : null;
      var grade = distanceKm != null && distanceKm > 0.05 ? gain / (distanceKm * 1000) * 100 : null;
      climbs.push({
        minutes: round((peak.t - start.t) / 60, 1),
        ascentM: Math.round(gain),
        distanceKm: distanceKm == null ? null : round(distanceKm, 2),
        avgGradePct: grade == null ? null : round(grade, 1)
      });
    }
    for (var i = 1; i < pts.length; i += 1) {
      var point = pts[i];
      if (point.altitude > peak.altitude) { peak = point; continue; }
      var gainNow = peak.altitude - start.altitude;
      var drop = peak.altitude - point.altitude;
      if (gainNow >= CLIMB_MIN_GAIN_M && drop >= Math.max(10, gainNow * 0.25)) {
        recordClimb();
        start = point;
        peak = point;
        continue;
      }
      if (point.altitude < start.altitude) { start = point; peak = point; }
    }
    recordClimb();
    climbs.sort(function (a, b) { return b.ascentM - a.ascentM; });
    return {
      count: climbs.length,
      totalAscentM: climbs.reduce(function (sum, climb) { return sum + climb.ascentM; }, 0),
      rows: climbs
    };
  }

  /* ---------------- decoupling aerobico ---------------- */

  function speedSeries(samples) {
    var out = [];
    for (var i = 0; i < samples.length - 1; i += 1) {
      var speed = samples[i].speed;
      if (speed == null && samples[i].distance != null && samples[i + 1].distance != null) {
        var dt = samples[i + 1].t - samples[i].t;
        var deltaKm = samples[i + 1].distance - samples[i].distance;
        if (dt > 0 && dt <= MAX_GAP_SECONDS && deltaKm >= 0) speed = deltaKm / (dt / 3600);
      }
      out.push(speed == null ? null : speed);
    }
    return out;
  }

  /* Decoupling aerobico: confronto fra l’efficienza (potenza/FC o velocità/FC)
     della prima e della seconda metà dell’attività. Serve una traccia di
     almeno 20 minuti con FC e potenza o velocità in entrambe le metà. */
  function computeDecoupling(samples) {
    if (!samples || samples.length < 3) return { error: 'no-samples' };
    var start = samples[0].t;
    var end = samples[samples.length - 1].t;
    var span = end - start;
    if (span < DECOUPLING_MIN_SECONDS) return { error: 'short', minutes: Math.round(span / 60) };
    if (!samples.some(function (p) { return p.hr != null; })) return { error: 'no-hr' };
    var hasPower = samples.some(function (p) { return p.power != null; });
    var speeds = hasPower ? null : speedSeries(samples);
    var hasSpeed = speeds ? speeds.some(function (v) { return v != null; }) : false;
    if (!hasPower && !hasSpeed) return { error: 'no-value' };
    var mid = start + span / 2;
    var acc = [
      { value: 0, hr: 0, seconds: 0 },
      { value: 0, hr: 0, seconds: 0 }
    ];
    for (var i = 0; i < samples.length - 1; i += 1) {
      var dt = samples[i + 1].t - samples[i].t;
      if (!(dt > 0) || dt > MAX_GAP_SECONDS) continue;
      var hr = samples[i].hr;
      var value = hasPower ? samples[i].power : speeds[i];
      if (hr == null || value == null || !(hr > 0)) continue;
      var half = samples[i].t < mid ? 0 : 1;
      acc[half].value += value * dt;
      acc[half].hr += hr * dt;
      acc[half].seconds += dt;
    }
    if (acc[0].seconds < DECOUPLING_HALF_MIN_SECONDS || acc[1].seconds < DECOUPLING_HALF_MIN_SECONDS) {
      return {
        error: 'short-halves',
        firstMinutes: round(acc[0].seconds / 60, 1),
        secondMinutes: round(acc[1].seconds / 60, 1)
      };
    }
    var firstEff = acc[0].value / acc[0].hr;
    var secondEff = acc[1].value / acc[1].hr;
    if (!(firstEff > 0) || !isFinite(firstEff) || !isFinite(secondEff)) return { error: 'no-value' };
    return {
      pct: round((firstEff - secondEff) / firstEff * 100, 1),
      basis: hasPower ? 'power' : 'speed',
      firstEff: round(firstEff, 2),
      secondEff: round(secondEff, 2),
      firstMinutes: round(acc[0].seconds / 60, 1),
      secondMinutes: round(acc[1].seconds / 60, 1)
    };
  }

  function decouplingMissingText(result) {
    if (!result || !result.error) return '';
    if (result.error === 'no-samples') return 'manca la traccia campione (tempi, FC e potenza o velocità): il decoupling aerobico non si calcola.';
    if (result.error === 'short') {
      return 'la traccia dura ' + result.minutes + ' minuti: servono almeno 20 minuti per il decoupling aerobico.';
    }
    if (result.error === 'no-hr') return 'manca la frequenza cardiaca nella traccia: il decoupling aerobico non si calcola.';
    if (result.error === 'no-value') return 'manca la potenza o la velocità nella traccia: il decoupling aerobico non si calcola.';
    if (result.error === 'short-halves') {
      return 'servono almeno 5 minuti con FC e potenza (o velocità) in ciascuna metà: il decoupling aerobico non si calcola.';
    }
    return 'dati insufficienti per il decoupling aerobico.';
  }

  /* ---------------- analisi completa ---------------- */

  /* Analizza un’attività senza modificarla. `options.zones` sono le zone del
     test dell’atleta (`physio.trainingZones`): senza, il tempo in zone e gli
     intervalli da traccia restano non calcolabili e lo si dice. */
  function analyze(activity, options) {
    var act = activity && typeof activity === 'object' ? activity : null;
    var opts = options && typeof options === 'object' ? options : {};
    var zones = opts.zones && typeof opts.zones === 'object' ? opts.zones : null;
    var out = {
      readOnly: true,
      activity: act ? {
        id: act.id == null ? '' : String(act.id),
        name: String(act.name || ''),
        date: String(act.date || ''),
        durationMinutes: num(act.duration)
      } : null,
      laps: null,
      intervals: null,
      zones: null,
      climbs: null,
      decoupling: null,
      missing: []
    };
    if (!act) {
      out.missing.push({ key: 'activity', text: 'Nessuna attività da analizzare.' });
      return out;
    }

    var samples = readSamples(act);
    var fileLaps = readLaps(act);
    var lapsObj = null;
    if (fileLaps.length) lapsObj = { source: 'file', count: fileLaps.length, rows: fileLaps };
    else {
      var auto = kmLaps(samples);
      if (auto.length) lapsObj = { source: 'distance', count: auto.length, rows: auto };
    }
    out.laps = lapsObj;
    if (!lapsObj) out.missing.push({ key: 'laps', text: 'mancano i giri del file (FIT o TCX) e la distanza della traccia: i giri non si riconoscono.' });

    var zonesObj = computeZones(samples, zones);
    out.zones = zonesObj;
    if (!zonesObj) out.missing.push({ key: 'zones', text: zonesMissingText(samples, zones) });

    var lapIntervals = lapsObj && lapsObj.source === 'file' ? intervalsFromLaps(lapsObj.rows, zones) : intervalsFromLaps([], zones);
    var sampleIntervals = intervalsFromSamples(samples, zones);
    var intervals = null;
    if (lapIntervals && lapIntervals.reps >= 2) intervals = lapIntervals;
    else if (sampleIntervals && sampleIntervals.reps >= 2) intervals = sampleIntervals;
    else if (lapIntervals) intervals = lapIntervals;
    else if (sampleIntervals) intervals = sampleIntervals;
    out.intervals = intervals;
    if (!intervals) {
      var intervalsText;
      if (!lapsObj && !samples.length) intervalsText = 'mancano i giri e la traccia campione: gli intervalli ripetuti non si riconoscono.';
      else if (!hasZones(zones)) intervalsText = 'manca un test con FTP o FC di soglia: gli intervalli ripetuti non si riconoscono.';
      else intervalsText = 'mancano giri o campioni con potenza o frequenza cardiaca: gli intervalli ripetuti non si riconoscono.';
      out.missing.push({ key: 'intervals', text: intervalsText });
    }

    var climbsObj = detectClimbs(samples);
    out.climbs = climbsObj;
    if (!climbsObj) {
      var totalAscent = num(act.elevation);
      out.missing.push({
        key: 'climbs',
        text: 'manca la quota altimetrica della traccia: le salite non si riconoscono' +
          (totalAscent != null && totalAscent > 0 ? ' (dislivello totale dalla fonte: ' + Math.round(totalAscent) + ' m).' : '.')
      });
    }

    var decoupling = computeDecoupling(samples);
    if (decoupling && !decoupling.error) out.decoupling = decoupling;
    else out.missing.push({ key: 'decoupling', text: decouplingMissingText(decoupling) });

    return out;
  }

  /* ---------------- lettura a schermo ---------------- */

  function numberText(value, digits) {
    if (!isNum(value)) return '—';
    var f = Math.pow(10, digits == null ? 1 : digits);
    return String(Math.round(Number(value) * f) / f);
  }
  function minutesText(minutes) {
    if (!isNum(minutes)) return '—';
    var value = Math.round(Number(minutes) * 10) / 10;
    return value === Math.round(value) ? String(Math.round(value)) + ' min' : String(value) + ' min';
  }
  function metricLabel(metric) {
    return metric === 'power' ? 'potenza' : (metric === 'heart' || metric === 'hr' ? 'FC' : 'valore');
  }
  function decouplingBasisLabel(basis) {
    return basis === 'power' ? 'potenza/FC' : 'velocità/FC';
  }
  function intervalSourceLabel(source) {
    return source === 'laps' ? 'dai giri' : 'dalla traccia';
  }
  function zoneRangeText(row, unit) {
    if (row.from == null && row.to == null) return '';
    if (row.to == null) return 'oltre ' + row.from + ' ' + unit;
    return row.from + '–' + row.to + ' ' + unit;
  }

  /* Il riquadro da leggere: i numeri in cima, poi giri, intervalli ripetuti,
     tempo in zone, salite e decoupling. Quando un dato manca lo dice al posto
     del valore. È in sola lettura: nessun comando, nessun modulo. */
  function analysisHtml(analysis) {
    if (!analysis || typeof analysis !== 'object') return '';
    var laps = analysis.laps || null;
    var intervals = analysis.intervals || null;
    var zones = analysis.zones || null;
    var climbs = analysis.climbs || null;
    var decoupling = analysis.decoupling || null;
    var missing = {};
    (Array.isArray(analysis.missing) ? analysis.missing : []).forEach(function (row) {
      if (row && row.key && !missing[row.key]) missing[row.key] = String(row.text || '');
    });
    function missingHtml(key) {
      return missing[key] ? '<p class="hint activity-analysis-missing">' + esc(missing[key]) + '</p>' : '';
    }
    var intervalsValue = intervals && intervals.reps
      ? intervals.reps + ' × ' + minutesText(intervals.workMinutes)
      : (intervals ? 'nessuno' : '—');
    var intervalsNote = intervals && intervals.reps
      ? metricLabel(intervals.metric) + ' · ' + intervalSourceLabel(intervals.source)
      : 'mancano dati';
    var html = '<div class="chart-summary">' +
      '<div class="kpi"><span>Giri</span><b>' + (laps ? laps.count : '—') + '</b><em>' +
        (laps ? (laps.source === 'file' ? 'dal file' : 'da chilometri') : 'mancano dati') + '</em></div>' +
      '<div class="kpi"><span>Intervalli</span><b>' + esc(intervalsValue) + '</b><em>' + esc(intervalsNote) + '</em></div>' +
      '<div class="kpi"><span>Zone</span><b>' + (zones ? esc(minutesText(zones.totalMinutes)) : '—') + '</b><em>' +
        (zones ? (zones.basis === 'power' ? 'potenza' : 'FC') : 'mancano dati') + '</em></div>' +
      '<div class="kpi"><span>Salite</span><b>' + (climbs ? climbs.count + (climbs.count === 1 ? ' salita' : ' salite') : '—') + '</b><em>' +
        (climbs ? '+' + climbs.totalAscentM + ' m' : 'mancano dati') + '</em></div>' +
      '<div class="kpi"><span>Decoupling</span><b>' + (decoupling ? esc(numberText(decoupling.pct, 1)) + '%' : '—') + '</b><em>' +
        (decoupling ? decouplingBasisLabel(decoupling.basis) : 'mancano dati') + '</em></div>' +
    '</div>';

    html += '<div class="activity-analysis-section"><h3 class="activity-analysis-title">Giri</h3>';
    if (laps) {
      if (laps.source === 'distance') {
        html += '<p class="hint">Giri ricavati dalla distanza della traccia, uno per chilometro.</p>';
      }
      html += '<div class="activity-analysis-list">' + laps.rows.slice(0, 12).map(function (lap) {
        var parts = [minutesText(lap.minutes)];
        if (lap.distanceKm != null) parts.push(numberText(lap.distanceKm, 1) + ' km');
        if (lap.avgPower != null) parts.push(lap.avgPower + ' W');
        if (lap.avgHr != null) parts.push('FC ' + lap.avgHr);
        if (lap.ascentM) parts.push('+' + lap.ascentM + ' m');
        return '<div class="activity-analysis-item"><b>Giro ' + lap.index + '</b><span>' + esc(parts.join(' · ')) + '</span></div>';
      }).join('') + '</div>';
    } else html += missingHtml('laps');
    html += '</div>';

    html += '<div class="activity-analysis-section"><h3 class="activity-analysis-title">Intervalli ripetuti</h3>';
    if (intervals && intervals.reps) {
      var intervalParts = [metricLabel(intervals.metric) + ' media ' + (intervals.avgWork == null ? '—' : intervals.avgWork + ' ' + (intervals.unit || ''))];
      if (intervals.recoverySeconds != null) intervalParts.push('recupero ' + minutesText(intervals.recoverySeconds / 60));
      if (intervals.avgRecovery != null) intervalParts.push(metricLabel(intervals.metric) + ' recupero ' + intervals.avgRecovery + ' ' + (intervals.unit || ''));
      html += '<p class="activity-analysis-lead"><b>' + intervals.reps + ' × ' + esc(minutesText(intervals.workMinutes)) + '</b> · ' +
        esc(intervalParts.join(' · ')) + ' (' + esc(intervalSourceLabel(intervals.source)) + ').</p>';
    } else if (intervals) {
      html += '<p class="hint">Nessun intervallo ripetuto riconosciuto ' + esc(intervalSourceLabel(intervals.source)) + '.</p>';
    } else html += missingHtml('intervals');
    html += '</div>';

    html += '<div class="activity-analysis-section"><h3 class="activity-analysis-title">Tempo in zone' +
      (zones ? ' (' + (zones.basis === 'power' ? 'potenza' : 'FC') + ')' : '') + '</h3>';
    if (zones) {
      html += '<div class="activity-analysis-list">' + zones.rows.map(function (row) {
        var range = zoneRangeText(row, zones.unit);
        var parts = [];
        if (range) parts.push(range);
        parts.push(minutesText(row.minutes));
        parts.push(row.pct + '%');
        return '<div class="activity-analysis-item"><b>Z' + row.zone + ' ' + esc(row.name) + '</b><span>' +
          esc(parts.join(' · ')) + '</span></div>';
      }).join('') + '</div>';
    } else html += missingHtml('zones');
    html += '</div>';

    html += '<div class="activity-analysis-section"><h3 class="activity-analysis-title">Salite</h3>';
    if (climbs && climbs.count) {
      html += '<div class="activity-analysis-list">' + climbs.rows.slice(0, 8).map(function (climb, index) {
        var parts = ['+' + climb.ascentM + ' m', minutesText(climb.minutes)];
        if (climb.distanceKm != null) parts.push(numberText(climb.distanceKm, 1) + ' km');
        if (climb.avgGradePct != null) parts.push(numberText(climb.avgGradePct, 1) + '%');
        return '<div class="activity-analysis-item"><b>Salita ' + (index + 1) + '</b><span>' + esc(parts.join(' · ')) + '</span></div>';
      }).join('') + '</div>';
    } else if (climbs) {
      html += '<p class="hint">Nessuna salita riconosciuta (almeno 30 m di dislivello in un minuto).</p>';
    } else html += missingHtml('climbs');
    html += '</div>';

    html += '<div class="activity-analysis-section"><h3 class="activity-analysis-title">Decoupling aerobico</h3>';
    if (decoupling) {
      html += '<p class="activity-analysis-lead"><b>' + esc(numberText(decoupling.pct, 1)) + '%</b> · ' +
        esc(decouplingBasisLabel(decoupling.basis)) + ' fra prima e seconda metà (' +
        esc(numberText(decoupling.firstMinutes, 1)) + ' min e ' + esc(numberText(decoupling.secondMinutes, 1)) + ' min).</p>';
    } else html += missingHtml('decoupling');
    html += '</div>';

    if (!laps && !intervals && !zones && !climbs && !decoupling) {
      html += missingHtml('activity');
    }
    return html;
  }

  return {
    MAX_SAMPLES: MAX_SAMPLES,
    compressSamples: compressSamples,
    analyze: analyze,
    analysisHtml: analysisHtml
  };
});
