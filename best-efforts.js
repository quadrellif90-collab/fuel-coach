/* Fuel Coach — migliori sforzi per durata e distanza dalle tracce importate.
   Funzioni pure e in sola lettura: raggruppano le attività per sport e
   ricavano i migliori sforzi a tempo (potenza media o distanza percorsa) e
   sulla distanza (tempo più rapido), con l’attività e la data che li hanno
   prodotti. I record compaiono solo quando la traccia copre la durata o la
   distanza richiesta e il dato è confrontabile nello stesso sport; quando i
   dati non bastano si dice cosa manca, senza inventare valori.
   I campioni (`activity.samples`) sono le serie compatte di activity-analysis:
   `t` in secondi, `power` in watt e `distance` in chilometri. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCBestEfforts = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_GAP_SECONDS = 300;

  var DURATIONS = [
    { key: '5s', label: '5 s', seconds: 5 },
    { key: '15s', label: '15 s', seconds: 15 },
    { key: '30s', label: '30 s', seconds: 30 },
    { key: '1m', label: '1 min', seconds: 60 },
    { key: '2m', label: '2 min', seconds: 120 },
    { key: '5m', label: '5 min', seconds: 300 },
    { key: '10m', label: '10 min', seconds: 600 },
    { key: '20m', label: '20 min', seconds: 1200 },
    { key: '30m', label: '30 min', seconds: 1800 },
    { key: '60m', label: '60 min', seconds: 3600 }
  ];

  var DISTANCES = [
    { key: '400m', label: '400 m', meters: 400 },
    { key: '1km', label: '1 km', meters: 1000 },
    { key: '5km', label: '5 km', meters: 5000 },
    { key: '10km', label: '10 km', meters: 10000 },
    { key: '21km', label: '21,1 km', meters: 21097.5 },
    { key: '42km', label: '42,2 km', meters: 42195 }
  ];

  var SPORTS = [
    { key: 'ciclismo', label: 'Ciclismo' },
    { key: 'corsa', label: 'Corsa' },
    { key: 'altro', label: 'Altro' }
  ];

  function isNum(value) { return value != null && value !== '' && isFinite(Number(value)); }
  function num(value) { return isNum(value) ? Number(value) : null; }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function readSamples(activity) {
    var raw = activity && activity.samples;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.t)) return [];
    var out = [];
    for (var i = 0; i < raw.t.length; i += 1) {
      var t = num(raw.t[i]);
      if (t == null || t < 0) continue;
      out.push({
        t: t,
        power: Array.isArray(raw.power) ? num(raw.power[i]) : null,
        distance: Array.isArray(raw.distance) ? num(raw.distance[i]) : null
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

  /* Una serie continua non attraversa una pausa o un salto di registrazione
     più lungo di MAX_GAP_SECONDS; la distanza deve anche non tornare indietro,
     così un tratto nuovo non eredita chilometri di un altro tratto. */
  function pointsFor(samples, key, monotonic) {
    var pts = [];
    samples.forEach(function (s) {
      if (s[key] != null && isFinite(s[key]) && s[key] >= 0) pts.push({ t: s.t, v: s[key] });
    });
    var segments = [];
    var current = [];
    pts.forEach(function (p) {
      if (current.length) {
        var prev = current[current.length - 1];
        var gap = p.t - prev.t;
        if (gap > MAX_GAP_SECONDS || (monotonic && p.v + 1e-9 < prev.v)) {
          if (current.length >= 2) segments.push(current);
          current = [];
        }
      }
      current.push(p);
    });
    if (current.length >= 2) segments.push(current);
    return segments;
  }

  function spanOf(segments) {
    var max = 0;
    (segments || []).forEach(function (seg) {
      if (seg.length < 2) return;
      var span = seg[seg.length - 1].t - seg[0].t;
      if (span > max) max = span;
    });
    return max;
  }

  function rangeOf(segments) {
    var max = 0;
    (segments || []).forEach(function (seg) {
      if (seg.length < 2) return;
      var range = seg[seg.length - 1].v - seg[0].v;
      if (range > max) max = range;
    });
    return max;
  }

  function lowerBound(seg, target) {
    var lo = 0;
    var hi = seg.length - 1;
    var ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (seg[mid].v >= target - 1e-9) { ans = mid; hi = mid - 1; }
      else lo = mid + 1;
    }
    return ans;
  }

  /* Valore di una serie (distanza cumulativa o altro) al tempo t, con
     interpolazione lineare fra i due campioni che lo contengono. */
  function valueAtTime(seg, t) {
    if (t <= seg[0].t) return seg[0].v;
    var last = seg[seg.length - 1];
    if (t >= last.t) return last.v;
    var lo = 0;
    var hi = seg.length - 1;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (seg[mid].t <= t) lo = mid; else hi = mid;
    }
    var a = seg[lo];
    var b = seg[lo + 1];
    var span = b.t - a.t;
    if (!(span > 0)) return a.v;
    return a.v + (b.v - a.v) * ((t - a.t) / span);
  }

  function timeAtDistance(seg, targetV) {
    var first = seg[0];
    var last = seg[seg.length - 1];
    if (targetV < first.v - 1e-9 || targetV > last.v + 1e-9) return null;
    if (targetV <= first.v + 1e-9) return first.t;
    if (targetV >= last.v - 1e-9) return last.t;
    var idx = lowerBound(seg, targetV);
    if (idx < 1) return null;
    var a = seg[idx - 1];
    var b = seg[idx];
    var span = b.v - a.v;
    if (!(span > 0)) return null;
    return a.t + (b.t - a.t) * ((targetV - a.v) / span);
  }

  function cumulativePower(seg) {
    var cum = [0];
    for (var i = 1; i < seg.length; i += 1) {
      var dt = seg[i].t - seg[i - 1].t;
      cum.push(cum[i - 1] + (seg[i].v + seg[i - 1].v) / 2 * dt);
    }
    return cum;
  }

  function powerIntegralAt(seg, cum, t) {
    if (t <= seg[0].t) return 0;
    var last = seg[seg.length - 1];
    if (t >= last.t) return cum[cum.length - 1];
    var lo = 0;
    var hi = seg.length - 1;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (seg[mid].t <= t) lo = mid; else hi = mid;
    }
    var a = seg[lo];
    var b = seg[lo + 1];
    var dt = t - a.t;
    var span = b.t - a.t;
    if (!(span > 0)) return cum[lo];
    var value = a.v + (b.v - a.v) * (dt / span);
    return cum[lo] + (a.v + value) / 2 * dt;
  }

  function powerAverage(seg, cum, startT, endT) {
    if (!(endT > startT)) return null;
    var energy = powerIntegralAt(seg, cum, endT) - powerIntegralAt(seg, cum, startT);
    var avg = energy / (endT - startT);
    return isFinite(avg) ? avg : null;
  }

  /* Le finestre migliori partono da un campione o finiscono su un campione:
     con una serie lineare a tratti il massimo di una finestra fissa si trova
     in uno di questi due punti. */
  function candidateStarts(seg, duration) {
    var t0 = seg[0].t;
    var last = seg[seg.length - 1].t;
    var out = [];
    var seen = {};
    function push(t) {
      if (!isFinite(t)) return;
      if (t < t0) t = t0;
      if (t + duration > last + 1e-9) return;
      var key = Math.round(t * 1000);
      if (seen[key]) return;
      seen[key] = true;
      out.push(t);
    }
    seg.forEach(function (point) {
      push(point.t);
      push(point.t - duration);
    });
    return out;
  }

  function bestDuration(segments, metric, duration) {
    var best = null;
    (segments || []).forEach(function (seg) {
      if (seg.length < 2) return;
      if (seg[seg.length - 1].t - seg[0].t + 1e-9 < duration) return;
      var cum = metric === 'power' ? cumulativePower(seg) : null;
      candidateStarts(seg, duration).forEach(function (startT) {
        var endT = startT + duration;
        var value = metric === 'power'
          ? powerAverage(seg, cum, startT, endT)
          : valueAtTime(seg, endT) - valueAtTime(seg, startT);
        if (value == null || !isFinite(value)) return;
        if (metric === 'distance' && !(value > 0)) return;
        if (!best || value > best.value + 1e-9) best = { value: value, startT: startT, endT: endT };
      });
    });
    return best;
  }

  function averagePowerAcross(segments, startT, endT) {
    if (!Array.isArray(segments) || !(endT > startT)) return null;
    for (var i = 0; i < segments.length; i += 1) {
      var seg = segments[i];
      if (seg.length < 2) continue;
      if (seg[0].t <= startT + 1e-9 && seg[seg.length - 1].t >= endT - 1e-9) {
        var cum = cumulativePower(seg);
        return powerAverage(seg, cum, startT, endT);
      }
    }
    return null;
  }

  function bestDistanceTime(segments, targetKm, powerSegments) {
    var best = null;
    (segments || []).forEach(function (seg) {
      if (seg.length < 2) return;
      var n = seg.length;
      if (seg[n - 1].v - seg[0].v + 1e-9 < targetKm) return;
      function consider(startT, endT) {
        if (startT == null || endT == null) return;
        var seconds = endT - startT;
        if (!(seconds > 0)) return;
        if (!best || seconds < best.seconds - 1e-9) best = { seconds: seconds, startT: startT, endT: endT };
      }
      for (var i = 0; i < n; i += 1) {
        var endT = timeAtDistance(seg, seg[i].v + targetKm);
        if (endT != null) consider(seg[i].t, endT);
      }
      for (var j = 1; j < n; j += 1) {
        var startT = timeAtDistance(seg, seg[j].v - targetKm);
        if (startT != null) consider(startT, seg[j].t);
      }
    });
    if (best) {
      var avg = averagePowerAcross(powerSegments, best.startT, best.endT);
      if (avg != null) best.avgPower = avg;
    }
    return best;
  }

  function sportKey(activity) {
    var value = String(activity && (activity.sport || activity.type) || '')
      .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
    if (/ciclismo|cycling|ride|bike|biking|gravel/.test(value)) return 'ciclismo';
    if (/corsa|run|running|trail|jog/.test(value)) return 'corsa';
    return 'altro';
  }

  function activityName(activity) {
    return String(activity && (activity.name || activity.sport || activity.type) || 'Attività');
  }

  function activityDate(activity) {
    return String(activity && activity.date || '');
  }

  /* Per la corsa il miglior sforzo a tempo è la distanza percorsa; per il
     ciclismo è la potenza media quando la traccia ce l’ha. Se il dato
     preferito manca si usa l’altro, senza mescolare watt e chilometri nella
     stessa classifica. */
  function durationMetricFor(sport, rows) {
    var hasPower = rows.some(function (row) { return row.powerSpan >= DURATIONS[0].seconds; });
    var hasDistance = rows.some(function (row) { return row.distanceSpan >= DURATIONS[0].seconds && row.distanceRange > 0; });
    if (sport === 'corsa') {
      if (hasDistance) return 'distance';
      if (hasPower) return 'power';
    } else {
      if (hasPower) return 'power';
      if (hasDistance) return 'distance';
    }
    return null;
  }

  function formatDistanceKm(km) {
    if (!isNum(km)) return '—';
    var value = Number(km);
    if (value < 1) return Math.round(value * 1000) + ' m';
    return String(Math.round(value * 100) / 100) + ' km';
  }

  function formatSeconds(seconds) {
    if (!isNum(seconds) || seconds < 0) return '—';
    var value = Number(seconds);
    if (value < 60) return String(Math.round(value * 10) / 10) + ' s';
    var total = Math.round(value);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  /* Calcola i migliori sforzi per ogni atleta (le attività passate sono quelle
     di un solo atleta) senza modificare nulla. A parità di valore resta
     l’attività più recente; ogni record porta l’identificativo dell’attività
     che lo ha prodotto. */
  function compute(activities) {
    var result = { readOnly: true, count: 0, sports: [], missing: [] };
    var source = Array.isArray(activities) ? activities.filter(function (activity) {
      return activity && activity.id != null && String(activity.id) !== '';
    }) : [];
    if (!source.length) {
      result.missing.push({ key: 'activities', text: 'Nessuna attività importata: i migliori sforzi compaiono quando arriva la prima.' });
      return result;
    }
    var sorted = source.slice().sort(function (a, b) {
      return String(b.date || '').localeCompare(String(a.date || ''));
    });
    var prepared = [];
    sorted.forEach(function (activity) {
      var samples = readSamples(activity);
      if (!samples.length) return;
      var power = pointsFor(samples, 'power', false);
      var distance = pointsFor(samples, 'distance', true);
      if (!power.length && !distance.length) return;
      prepared.push({
        activity: activity,
        sport: sportKey(activity),
        power: power,
        distance: distance,
        powerSpan: spanOf(power),
        distanceSpan: spanOf(distance),
        distanceRange: rangeOf(distance)
      });
    });
    if (!prepared.length) {
      result.missing.push({
        key: 'trace',
        text: 'Le attività importate non hanno una traccia con tempi e potenza o distanza: nessun dato confrontabile per i migliori sforzi.'
      });
      return result;
    }
    var bySport = {};
    prepared.forEach(function (row) {
      if (!bySport[row.sport]) bySport[row.sport] = [];
      bySport[row.sport].push(row);
    });
    SPORTS.forEach(function (sportInfo) {
      var rows = bySport[sportInfo.key];
      if (!rows || !rows.length) return;
      var metric = durationMetricFor(sportInfo.key, rows);
      var durationRows = [];
      var distanceRows = [];
      if (metric) {
        DURATIONS.forEach(function (target) {
          var best = null;
          rows.forEach(function (row) {
            var segments = metric === 'power' ? row.power : row.distance;
            if (!segments.length) return;
            var found = bestDuration(segments, metric, target.seconds);
            if (!found) return;
            if (!best || found.value > best.value + 1e-9) best = { value: found.value, activity: row.activity };
          });
          if (!best) return;
          durationRows.push({
            key: target.key,
            label: target.label,
            seconds: target.seconds,
            metric: metric,
            value: Math.round(best.value * 1000) / 1000,
            display: metric === 'power' ? Math.round(best.value) + ' W' : formatDistanceKm(best.value),
            unit: metric === 'power' ? 'W' : 'km',
            activityId: String(best.activity.id),
            activityName: activityName(best.activity),
            activityDate: activityDate(best.activity)
          });
        });
      }
      DISTANCES.forEach(function (target) {
        var best = null;
        rows.forEach(function (row) {
          if (!row.distance.length) return;
          var found = bestDistanceTime(row.distance, target.meters / 1000, row.power);
          if (!found) return;
          if (!best || found.seconds < best.seconds - 1e-9) {
            best = {
              seconds: found.seconds,
              avgPower: found.avgPower,
              activity: row.activity
            };
          }
        });
        if (!best) return;
        distanceRows.push({
          key: target.key,
          label: target.label,
          meters: target.meters,
          seconds: Math.round(best.seconds * 10) / 10,
          display: formatSeconds(best.seconds),
          avgPower: best.avgPower == null ? null : Math.round(best.avgPower),
          activityId: String(best.activity.id),
          activityName: activityName(best.activity),
          activityDate: activityDate(best.activity)
        });
      });
      if (!durationRows.length && !distanceRows.length) return;
      result.sports.push({
        sport: sportInfo.key,
        label: sportInfo.label,
        durationMetric: durationRows.length ? metric : null,
        durationLabel: metric === 'power' ? 'Potenza media' : 'Distanza percorsa',
        durationRows: durationRows,
        distanceRows: distanceRows,
        traceCount: rows.length
      });
      result.count += durationRows.length + distanceRows.length;
    });
    if (!result.count) {
      result.sports = [];
      result.missing.push({
        key: 'short',
        text: 'Le tracce importate sono troppo corte o senza distanza per un miglior sforzo a tempo o su distanza.'
      });
    }
    return result;
  }

  function dateText(iso, options) {
    if (!iso) return '';
    var fn = options && options.dateLabel;
    if (typeof fn === 'function') {
      try {
        var label = fn(iso);
        if (label) return String(label);
      } catch (e) { /* si ripiega sulla data ISO */ }
    }
    return String(iso);
  }

  function recordMeta(row, options) {
    var parts = [];
    var date = dateText(row.activityDate, options);
    if (date) parts.push(date);
    if (row.activityName) parts.push(row.activityName);
    return parts.join(' · ');
  }

  function openActivityButton(row, options) {
    var athleteId = options && options.athleteId != null ? String(options.athleteId) : '';
    var label = 'Apri l’attività ' + (row.activityName || 'originale') +
      (row.activityDate ? ' del ' + dateText(row.activityDate, options) : '');
    return '<button type="button" class="btn ghost sm" data-x-best-open="' + esc(row.activityId) +
      '" data-x-best-athlete="' + esc(athleteId) + '" aria-label="' + esc(label) + '">Apri attività</button>';
  }

  /* Il riquadro da leggere: per ogni sport i migliori sforzi a tempo e sulla
     distanza, con data, attività e il comando che apre l’attività originale
     nell’analisi. Nessuna tabella, nessuno stile scritto a mano. */
  function bestEffortsHtml(result, options) {
    if (!result || typeof result !== 'object') return '';
    var sports = Array.isArray(result.sports) ? result.sports : [];
    if (!sports.length) {
      var reason = (Array.isArray(result.missing) && result.missing[0] && result.missing[0].text) ||
        'Nessun dato confrontabile per i migliori sforzi.';
      return '<div class="empty-box">' + esc(reason) + '</div>';
    }
    var html = '';
    sports.forEach(function (sport) {
      html += '<section class="activity-analysis-section" aria-label="Migliori sforzi · ' + esc(sport.label) + '">' +
        '<h3 class="activity-analysis-title">' + esc(sport.label) + '</h3>';
      if (sport.durationRows && sport.durationRows.length) {
        html += '<p class="activity-analysis-lead"><b>Migliori sforzi a tempo</b> · ' +
          esc(sport.durationLabel || 'valore') + ', il valore più alto fra le attività con traccia.</p>' +
          '<div class="activity-analysis-list">' + sport.durationRows.map(function (row) {
            return '<div class="activity-analysis-item">' +
              '<b>' + esc(row.label) + ' · ' + esc(row.display) + '</b>' +
              '<span>' + esc(recordMeta(row, options)) + '</span>' +
              openActivityButton(row, options) +
              '</div>';
          }).join('') + '</div>';
      }
      if (sport.distanceRows && sport.distanceRows.length) {
        html += '<p class="activity-analysis-lead"><b>Migliori sforzi sulla distanza</b> · tempo più rapido fra le attività con traccia.</p>' +
          '<div class="activity-analysis-list">' + sport.distanceRows.map(function (row) {
            var meta = recordMeta(row, options);
            if (row.avgPower != null) meta += (meta ? ' · ' : '') + 'media ' + row.avgPower + ' W';
            return '<div class="activity-analysis-item">' +
              '<b>' + esc(row.label) + ' · ' + esc(row.display) + '</b>' +
              '<span>' + esc(meta) + '</span>' +
              openActivityButton(row, options) +
              '</div>';
          }).join('') + '</div>';
      }
      html += '</section>';
    });
    if (result.missing && result.missing.length) {
      html += '<p class="hint activity-analysis-missing">' + esc(result.missing[0].text) + '</p>';
    }
    return html;
  }

  return {
    MAX_GAP_SECONDS: MAX_GAP_SECONDS,
    DURATIONS: DURATIONS,
    DISTANCES: DISTANCES,
    compute: compute,
    bestEffortsHtml: bestEffortsHtml,
    formatSeconds: formatSeconds,
    formatDistanceKm: formatDistanceKm
  };
});
