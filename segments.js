/* Fuel Coach — segmenti personali e record sui percorsi.
   Logica pura condivisa server/browser: da un tratto di una traccia GPS si crea
   un segmento dell’atleta; ogni attività con coordinate viene confrontata con
   lo stesso percorso per ricavare il tempo, il miglior tempo e lo storico, e
   una heatmap schematica delle uscite. I segmenti restano dell’atleta e
   visibili allo staff, senza classifiche pubbliche. Non tocca il piano
   alimentare. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCSegments = factory();
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var TOLERANCE_M = 40;
  var MAX_SEGMENTS = 50;
  var MAX_ROUTE_POINTS = 12;
  var MAX_NAME = 60;
  var HEAT_COLS = 8;
  var HEAT_ROWS = 8;
  var HEAT_LEVELS = ['segments-heat-0', 'segments-heat-1', 'segments-heat-2', 'segments-heat-3', 'segments-heat-4'];

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function isNum(value) { return value != null && value !== '' && isFinite(Number(value)); }
  function num(value) { return isNum(value) ? Number(value) : null; }
  function round(value, digits) {
    var f = Math.pow(10, digits == null ? 1 : digits);
    return Math.round(value * f) / f;
  }
  function cleanPoint(latValue, lonValue) {
    var lat = Number(latValue);
    var lon = Number(lonValue);
    if (latValue == null || latValue === '' || lonValue == null || lonValue === '') return null;
    if (!isFinite(lat) || !isFinite(lon)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { lat: round(lat, 6), lon: round(lon, 6) };
  }
  function haversine(a, b) {
    var rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad;
    var dLon = (b.lon - a.lon) * rad;
    var lat1 = a.lat * rad;
    var lat2 = b.lat * rad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * 6371000 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
  }

  /* ---------------- lettura delle tracce ---------------- */
  function readTrack(activity) {
    var raw = activity && activity.samples;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.t) ||
        !Array.isArray(raw.lat) || !Array.isArray(raw.lon)) return [];
    var length = Math.min(raw.t.length, raw.lat.length, raw.lon.length);
    var rows = [];
    for (var i = 0; i < length; i += 1) {
      var t = num(raw.t[i]);
      if (t == null || t < 0) continue;
      var point = cleanPoint(raw.lat[i], raw.lon[i]);
      if (!point) continue;
      rows.push({
        t: t,
        lat: point.lat,
        lon: point.lon,
        distance: Array.isArray(raw.distance) ? num(raw.distance[i]) : null
      });
    }
    rows.sort(function (a, b) { return a.t - b.t; });
    var clean = [];
    rows.forEach(function (row) {
      if (clean.length && row.t <= clean[clean.length - 1].t) return;
      clean.push(row);
    });
    return clean;
  }
  function selectionUnit(activity) {
    var track = readTrack(activity);
    if (track.length < 2) return 'min';
    for (var i = 0; i < track.length; i += 1) {
      if (track[i].distance == null) return 'min';
      if (i > 0 && track[i].distance < track[i - 1].distance - 1e-9) return 'min';
    }
    return track[track.length - 1].distance > track[0].distance ? 'km' : 'min';
  }
  function rangeFor(activity) {
    var track = readTrack(activity);
    if (track.length < 2) return null;
    var unit = selectionUnit(activity);
    var last = track[track.length - 1];
    var max = unit === 'km' ? last.distance : last.t / 60;
    if (!(max > 0)) return null;
    return { unit: unit, max: round(max, 2) };
  }
  function eligibleActivities(activities) {
    return (Array.isArray(activities) ? activities : []).filter(function (activity) {
      return activity && activity.id != null && rangeFor(activity) != null;
    });
  }
  function valueOf(row, unit) {
    return unit === 'km' ? row.distance : row.t / 60;
  }
  function positionAt(track, unit, target) {
    if (!track.length) return null;
    var first = track[0];
    var firstValue = valueOf(first, unit);
    if (firstValue == null) return null;
    if (target <= firstValue + 1e-9) return { lat: first.lat, lon: first.lon, t: first.t };
    for (var i = 1; i < track.length; i += 1) {
      var a = track[i - 1];
      var b = track[i];
      var va = valueOf(a, unit);
      var vb = valueOf(b, unit);
      if (va == null || vb == null) continue;
      if (target <= vb + 1e-9) {
        if (!(vb > va)) return { lat: b.lat, lon: b.lon, t: b.t };
        var u = (target - va) / (vb - va);
        if (u < 0) u = 0;
        if (u > 1) u = 1;
        return {
          lat: round(a.lat + (b.lat - a.lat) * u, 6),
          lon: round(a.lon + (b.lon - a.lon) * u, 6),
          t: a.t + (b.t - a.t) * u
        };
      }
    }
    var last = track[track.length - 1];
    return { lat: last.lat, lon: last.lon, t: last.t };
  }
  function routePoints(segment) {
    var raw = segment && Array.isArray(segment.points) ? segment.points : [];
    var out = [];
    raw.forEach(function (row) {
      var point = cleanPoint(row && row.lat, row && row.lon);
      if (point) out.push(point);
    });
    return out;
  }
  function cleanName(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  }
  function activityName(activity) {
    return String(activity && (activity.name || activity.sport || activity.type) || 'Attività');
  }
  function activityDate(activity) {
    return String(activity && activity.date || '');
  }

  /* Un segmento nasce da un tratto dell’attività scelta: i punti del percorso
     sono presi dalla traccia fra i due valori indicati (chilometri
     dell’attività o minuti se la traccia non porta la distanza). */
  function cleanSegment(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var activity = raw.activity && typeof raw.activity === 'object' ? raw.activity : null;
    var track = readTrack(activity);
    if (track.length < 2) return { error: 'l’attività non ha una traccia GPS utilizzabile' };
    var name = cleanName(raw.name);
    if (!name) return { error: 'nome del segmento obbligatorio' };
    var range = rangeFor(activity);
    if (!range) return { error: 'l’attività non ha una traccia GPS utilizzabile' };
    var from = num(raw.from);
    var to = num(raw.to);
    if (from == null || to == null) return { error: 'indica dove inizia e dove finisce il segmento' };
    if (from < 0) return { error: 'il punto di partenza non può venire prima dell’inizio dell’attività' };
    if (!(to > from)) return { error: 'il punto di arrivo deve venire dopo quello di partenza' };
    if (to > range.max + 0.02) return { error: 'il tratto scelto esce dalla traccia dell’attività (massimo ' + range.max + ' ' + range.unit + ')' };
    if (to > range.max) to = range.max;
    var points = [];
    for (var i = 0; i < MAX_ROUTE_POINTS; i += 1) {
      var target = from + (to - from) * (i / (MAX_ROUTE_POINTS - 1));
      var pos = positionAt(track, range.unit, target);
      if (!pos) continue;
      var point = cleanPoint(pos.lat, pos.lon);
      if (!point) continue;
      var prev = points[points.length - 1];
      if (prev && Math.abs(prev.lat - point.lat) < 1e-9 && Math.abs(prev.lon - point.lon) < 1e-9) continue;
      points.push(point);
    }
    if (points.length < 2) return { error: 'il tratto scelto è troppo corto per un segmento' };
    var distanceM = 0;
    if (range.unit === 'km') {
      distanceM = (to - from) * 1000;
    } else {
      var steps = 40;
      var lastPoint = null;
      for (var k = 0; k <= steps; k += 1) {
        var at = positionAt(track, range.unit, from + (to - from) * (k / steps));
        if (!at) continue;
        var sample = { lat: at.lat, lon: at.lon };
        if (lastPoint) distanceM += haversine(lastPoint, sample);
        lastPoint = sample;
      }
    }
    distanceM = Math.round(distanceM);
    if (!(distanceM > 0)) return { error: 'il tratto scelto è troppo corto per un segmento' };
    return {
      segment: {
        name: name,
        activityId: String(activity.id != null ? activity.id : ''),
        activityName: activityName(activity).slice(0, 80),
        activityDate: activityDate(activity).slice(0, 20),
        distanceM: distanceM,
        points: points,
        toleranceM: TOLERANCE_M
      }
    };
  }

  /* ---------------- confronto dei tempi sullo stesso percorso ---------------- */
  /* Ogni punto del percorso del segmento deve trovare una posizione vicina
     (entro la tolleranza) sulla traccia dell’attività, in ordine: così una
     traccia che tocca solo gli estremi o va al contrario non entra. Il tempo
     del passaggio è la differenza fra la posizione d’arrivo e quella di
     partenza, interpolate lungo la traccia. */
  function matchTrack(segment, activity) {
    var points = routePoints(segment);
    if (points.length < 2) return null;
    var track = readTrack(activity);
    if (track.length < 2) return null;
    var tolerance = isNum(segment && segment.toleranceM) ? Math.max(10, Number(segment.toleranceM)) : TOLERANCE_M;
    var ref = points[0];
    var cosLat = Math.max(0.1, Math.cos(ref.lat * Math.PI / 180));
    function planar(point) {
      return {
        x: (point.lon - ref.lon) * 111320 * cosLat,
        y: (point.lat - ref.lat) * 110540
      };
    }
    var route = points.map(planar);
    var line = track.map(function (row) {
      var spot = planar(row);
      return { x: spot.x, y: spot.y, t: row.t };
    });
    var cursor = 0;
    var lastTime = -Infinity;
    var matched = [];
    for (var i = 0; i < route.length; i += 1) {
      var target = route[i];
      var found = null;
      for (var j = cursor; j < line.length - 1; j += 1) {
        var a = line[j];
        var b = line[j + 1];
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var len2 = dx * dx + dy * dy;
        var u = len2 > 0 ? ((target.x - a.x) * dx + (target.y - a.y) * dy) / len2 : 0;
        if (u < 0) u = 0;
        if (u > 1) u = 1;
        var px = a.x + dx * u;
        var py = a.y + dy * u;
        var dist = Math.sqrt((target.x - px) * (target.x - px) + (target.y - py) * (target.y - py));
        if (dist > tolerance) continue;
        var time = a.t + (b.t - a.t) * u;
        if (time < lastTime - 1e-6) continue;
        found = { index: j, time: time };
        break;
      }
      if (!found) return null;
      matched.push(found.time);
      lastTime = found.time;
      cursor = found.index;
    }
    var seconds = matched[matched.length - 1] - matched[0];
    if (!(seconds > 0)) return null;
    return { seconds: seconds, startT: matched[0], endT: matched[matched.length - 1] };
  }
  function attemptOf(segment, activity) {
    var match = matchTrack(segment, activity);
    if (!match) return null;
    var distanceM = isNum(segment && segment.distanceM) ? Math.max(0, Number(segment.distanceM)) : 0;
    var speed = match.seconds > 0 && distanceM > 0 ? (distanceM / 1000) / (match.seconds / 3600) : null;
    return {
      activityId: String(activity && activity.id != null ? activity.id : ''),
      activityName: activityName(activity),
      activityDate: activityDate(activity),
      date: activityDate(activity),
      seconds: round(match.seconds, 1),
      startT: round(match.startT, 1),
      endT: round(match.endT, 1),
      speedKmh: speed == null ? null : round(speed, 1)
    };
  }
  function compute(athlete) {
    var source = athlete && typeof athlete === 'object' ? athlete : {};
    var segments = Array.isArray(source.segments) ? source.segments : [];
    var activities = Array.isArray(source.activities) ? source.activities : [];
    var report = { readOnly: true, count: 0, segments: [], missing: [] };
    var gpsActivities = [];
    activities.forEach(function (activity) {
      if (!activity || activity.id == null) return;
      if (readTrack(activity).length >= 2) gpsActivities.push(activity);
    });
    if (!gpsActivities.length) {
      report.missing.push({
        key: 'trace',
        text: 'Le attività non hanno una traccia GPS: segmenti e tempi compaiono quando arriva un’attività con coordinate.'
      });
    }
    segments.forEach(function (segment) {
      if (!segment || typeof segment !== 'object' || !segment.id) return;
      var history = [];
      gpsActivities.forEach(function (activity) {
        var attempt = attemptOf(segment, activity);
        if (attempt) history.push(attempt);
      });
      history.sort(function (a, b) {
        var byDate = String(b.date || '').localeCompare(String(a.date || ''));
        if (byDate !== 0) return byDate;
        return a.seconds - b.seconds;
      });
      var best = null;
      history.forEach(function (attempt) {
        if (!best || attempt.seconds < best.seconds - 1e-9 ||
            (Math.abs(attempt.seconds - best.seconds) <= 1e-9 && String(attempt.date || '') > String(best.date || ''))) {
          best = attempt;
        }
      });
      report.segments.push({
        id: String(segment.id),
        name: String(segment.name || 'Segmento'),
        distanceM: isNum(segment.distanceM) ? Number(segment.distanceM) : 0,
        points: routePoints(segment),
        createdAt: Number(segment.createdAt) || 0,
        activityId: String(segment.activityId || ''),
        activityName: String(segment.activityName || ''),
        activityDate: String(segment.activityDate || ''),
        count: history.length,
        history: history,
        best: best
      });
    });
    report.count = report.segments.length;
    return report;
  }

  /* ---------------- heatmap schematica delle uscite ---------------- */
  function heatmapModel(segment, activities) {
    var points = routePoints(segment);
    if (points.length < 2) {
      return { available: false, reason: 'no-route', message: 'Il segmento non ha un percorso utilizzabile.' };
    }
    var latMin = Infinity, latMax = -Infinity, lonMin = Infinity, lonMax = -Infinity;
    points.forEach(function (point) {
      if (point.lat < latMin) latMin = point.lat;
      if (point.lat > latMax) latMax = point.lat;
      if (point.lon < lonMin) lonMin = point.lon;
      if (point.lon > lonMax) lonMax = point.lon;
    });
    var latPad = Math.max((latMax - latMin) * 0.12, 0.0006);
    var lonPad = Math.max((lonMax - lonMin) * 0.12, 0.0006);
    latMin -= latPad; latMax += latPad; lonMin -= lonPad; lonMax += lonPad;
    var counts = [];
    var totalCells = HEAT_ROWS * HEAT_COLS;
    for (var i = 0; i < totalCells; i += 1) counts.push(0);
    var outings = 0;
    (Array.isArray(activities) ? activities : []).forEach(function (activity) {
      var track = readTrack(activity);
      if (track.length < 2) return;
      var seen = {};
      var hit = false;
      track.forEach(function (row) {
        if (row.lat < latMin || row.lat > latMax || row.lon < lonMin || row.lon > lonMax) return;
        var col = Math.min(HEAT_COLS - 1, Math.floor((row.lon - lonMin) / (lonMax - lonMin) * HEAT_COLS));
        var line = Math.min(HEAT_ROWS - 1, Math.floor((latMax - row.lat) / (latMax - latMin) * HEAT_ROWS));
        var key = line * HEAT_COLS + col;
        if (seen[key]) return;
        seen[key] = true;
        hit = true;
      });
      if (!hit) return;
      outings += 1;
      Object.keys(seen).forEach(function (key) { counts[Number(key)] += 1; });
    });
    var max = 0;
    counts.forEach(function (count) { if (count > max) max = count; });
    var cells = [];
    for (var line = 0; line < HEAT_ROWS; line += 1) {
      for (var col = 0; col < HEAT_COLS; col += 1) {
        var count = counts[line * HEAT_COLS + col];
        var level = count > 0 && max > 0 ? Math.min(4, Math.max(1, Math.ceil((count / max) * 4))) : 0;
        cells.push({ x: col, y: line, count: count, level: level });
      }
    }
    return { available: true, cols: HEAT_COLS, rows: HEAT_ROWS, max: max, outings: outings, cells: cells };
  }
  function heatmapHtml(segment, activities, options) {
    var model = heatmapModel(segment, activities);
    if (!model.available) return '<div class="empty-box">' + esc(model.message) + '</div>';
    var opts = options && typeof options === 'object' ? options : {};
    var label = String(opts.label || 'Heatmap delle uscite sul riquadro del segmento');
    var size = 100 / model.cols;
    var rects = model.cells.map(function (cell) {
      var cls = HEAT_LEVELS[cell.level] || HEAT_LEVELS[0];
      return '<rect class="segments-heat-cell ' + cls + '" x="' + round(cell.x * size, 2) +
        '" y="' + round(cell.y * size, 2) + '" width="' + round(size, 2) + '" height="' + round(size, 2) + '"/>';
    }).join('');
    var note = model.max > 0
      ? 'Uscite nel riquadro: ' + model.outings + ' · massimo ' + model.max + (model.max === 1 ? ' uscita' : ' uscite') + ' in una cella.'
      : 'Nessuna uscita registrata in questo riquadro.';
    return '<div class="segments-heat">' +
      '<svg class="segments-heat-svg" viewBox="0 0 100 100" role="img" aria-label="' + esc(label) + '">' +
        rects +
      '</svg>' +
      '<p class="hint segments-heat-note">' + esc(note) + '</p>' +
    '</div>';
  }
  function segmentMapHtml(segment, options) {
    var points = routePoints(segment);
    if (points.length < 2) return '';
    var opts = options && typeof options === 'object' ? options : {};
    var label = String(opts.label || 'Percorso del segmento');
    var latMin = Infinity, latMax = -Infinity, lonMin = Infinity, lonMax = -Infinity;
    points.forEach(function (point) {
      if (point.lat < latMin) latMin = point.lat;
      if (point.lat > latMax) latMax = point.lat;
      if (point.lon < lonMin) lonMin = point.lon;
      if (point.lon > lonMax) lonMax = point.lon;
    });
    var latMid = (latMin + latMax) / 2;
    var lonMid = (lonMin + lonMax) / 2;
    var cosLat = Math.max(0.1, Math.cos(latMid * Math.PI / 180));
    function rawXY(point) {
      return { x: (point.lon - lonMid) * cosLat, y: point.lat - latMid };
    }
    var maxX = 0, maxY = 0;
    points.forEach(function (point) {
      var rel = rawXY(point);
      if (Math.abs(rel.x) > maxX) maxX = Math.abs(rel.x);
      if (Math.abs(rel.y) > maxY) maxY = Math.abs(rel.y);
    });
    var scale = 42 / Math.max(maxX, maxY, 0.00001);
    var projected = points.map(function (point) {
      var rel = rawXY(point);
      return {
        x: Math.round((50 + rel.x * scale) * 100) / 100,
        y: Math.round((50 - rel.y * scale) * 100) / 100
      };
    });
    var start = projected[0];
    var end = projected[projected.length - 1];
    return '<div class="segments-route">' +
      '<svg class="segments-route-svg" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" role="img" aria-label="' + esc(label) + '">' +
        '<path class="activity-map-grid" d="M25 0V100 M50 0V100 M75 0V100 M0 25H100 M0 50H100 M0 75H100"/>' +
        '<polyline class="segments-route-line" points="' + projected.map(function (point) { return point.x + ',' + point.y; }).join(' ') + '"/>' +
        '<circle class="segments-route-start" cx="' + start.x + '" cy="' + start.y + '" r="3"/>' +
        '<circle class="segments-route-end" cx="' + end.x + '" cy="' + end.y + '" r="3"/>' +
      '</svg>' +
    '</div>';
  }

  /* ---------------- riquadro da leggere ---------------- */
  function formatDuration(seconds) {
    if (!isNum(seconds) || seconds < 0) return '—';
    var value = Number(seconds);
    if (value < 60) return String(round(value, 1)) + ' s';
    var total = Math.round(value);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }
  function formatDistance(meters) {
    if (!isNum(meters) || Number(meters) <= 0) return '—';
    var value = Number(meters);
    if (value < 1000) return Math.round(value) + ' m';
    return String(Math.round((value / 1000) * 100) / 100) + ' km';
  }
  function speedText(kmh) {
    if (!isNum(kmh) || Number(kmh) <= 0) return '';
    return String(round(kmh, 1)) + ' km/h';
  }
  function segmentsHtml(report, options) {
    if (!report || typeof report !== 'object') return '';
    var opts = options && typeof options === 'object' ? options : {};
    var athleteId = opts.athleteId != null ? String(opts.athleteId) : '';
    var canDelete = opts.canDelete === true;
    var dateLabel = typeof opts.dateLabel === 'function'
      ? opts.dateLabel
      : function (value) { return String(value || ''); };
    var activities = Array.isArray(opts.activities) ? opts.activities : [];
    var list = Array.isArray(report.segments) ? report.segments : [];
    if (!list.length) {
      var reason = Array.isArray(report.missing) && report.missing[0] ? report.missing[0].text : '';
      var empty = opts.emptyText || (canDelete
        ? 'Nessun segmento personale: scegli un tratto di un’attività con traccia GPS qui sopra e crealo.'
        : 'L’atleta non ha ancora creato segmenti personali.');
      return '<div class="empty-box">' + esc(empty + (reason ? ' ' + reason : '')) + '</div>';
    }
    return list.map(function (row) {
      var sourceBits = [];
      if (row.activityName) sourceBits.push(row.activityName);
      if (row.activityDate) sourceBits.push(dateLabel(row.activityDate));
      var metaBits = [formatDistance(row.distanceM)];
      if (sourceBits.length) metaBits.push('traccia di ' + sourceBits.join(' del '));
      var best = row.best;
      var bestLine = '';
      if (best) {
        var bestBits = [];
        var bestSpeed = speedText(best.speedKmh);
        if (best.activityName) bestBits.push(best.activityName);
        if (best.date) bestBits.push(dateLabel(best.date));
        if (bestSpeed) bestBits.push(bestSpeed);
        bestLine = '<p class="activity-analysis-lead"><b>Miglior tempo ' + esc(formatDuration(best.seconds)) + '</b>' +
          (bestBits.length ? ' · ' + esc(bestBits.join(' · ')) : '') + '</p>';
      } else {
        bestLine = '<p class="activity-analysis-lead"><b>Nessun passaggio registrato</b> su questo percorso fra le attività con traccia GPS.</p>';
      }
      var historyHtml = '';
      if (Array.isArray(row.history) && row.history.length) {
        historyHtml = '<h4 class="segments-history-title">Storico dei passaggi</h4>' +
          '<div class="activity-analysis-list segments-history">' + row.history.map(function (attempt) {
            var isBest = !!best && attempt.activityId === best.activityId &&
              attempt.date === best.date && attempt.seconds === best.seconds;
            var bits = [];
            if (attempt.activityName) bits.push(attempt.activityName);
            if (attempt.date) bits.push(dateLabel(attempt.date));
            var speed = speedText(attempt.speedKmh);
            if (speed) bits.push(speed);
            return '<div class="activity-analysis-item segments-attempt' + (isBest ? ' segments-attempt-best' : '') + '">' +
              '<b>' + esc(formatDuration(attempt.seconds)) + '</b>' +
              '<span>' + esc(bits.join(' · ')) + (isBest ? ' · miglior tempo' : '') + '</span>' +
            '</div>';
          }).join('') + '</div>';
      } else {
        historyHtml = '<p class="hint">Lo storico dei tempi compare quando un’attività dell’atleta passa dal percorso del segmento.</p>';
      }
      var maps = '<div class="segments-maps">' +
        segmentMapHtml(row, { label: 'Percorso del segmento ' + row.name }) +
        heatmapHtml(row, activities, { label: 'Heatmap delle uscite per il segmento ' + row.name }) +
      '</div>';
      var remove = canDelete
        ? '<div class="row wrap"><button type="button" class="btn sm ghost danger" data-x-segment-del="' + esc(row.id) +
            '" data-x-segment-athlete="' + esc(athleteId) + '" aria-label="Elimina il segmento ' + esc(row.name) + '">Elimina segmento</button></div>'
        : '';
      return '<section class="activity-analysis-section segments-item" aria-label="Segmento ' + esc(row.name) + '">' +
        '<h3 class="activity-analysis-title">' + esc(row.name) + '</h3>' +
        '<p class="hint">' + esc(metaBits.join(' · ')) + '</p>' +
        bestLine +
        maps +
        historyHtml +
        remove +
      '</section>';
    }).join('');
  }

  return {
    TOLERANCE_M: TOLERANCE_M,
    MAX_SEGMENTS: MAX_SEGMENTS,
    MAX_ROUTE_POINTS: MAX_ROUTE_POINTS,
    MAX_NAME: MAX_NAME,
    HEAT_COLS: HEAT_COLS,
    HEAT_ROWS: HEAT_ROWS,
    cleanSegment: cleanSegment,
    eligibleActivities: eligibleActivities,
    rangeFor: rangeFor,
    compute: compute,
    matchTrack: matchTrack,
    heatmapModel: heatmapModel,
    heatmapHtml: heatmapHtml,
    segmentMapHtml: segmentMapHtml,
    segmentsHtml: segmentsHtml,
    formatDuration: formatDuration,
    formatDistance: formatDistance
  };
});
