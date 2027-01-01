/* Fuel Coach — fisiologia e grafici.
   Funzioni pure (interpolazione, soglie del lattato, zone, tendenze, carico) e
   disegno di grafici SVG senza dipendenze. Serve al browser (window.FCPhysio)
   e ai test (require). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCPhysio = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function round(v, digits) {
    var f = Math.pow(10, digits == null ? 1 : digits);
    return Math.round(v * f) / f;
  }
  function isNum(v) { return v != null && v !== '' && isFinite(Number(v)); }
  function dayNumber(date) {
    var t = Date.parse(String(date || '').slice(0, 10) + 'T00:00:00Z');
    return isNaN(t) ? null : Math.round(t / 86400000);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------------- statistiche ---------------- */

  /* Regressione lineare su punti {x, y}: x e y sono numeri. */
  function trend(points) {
    var pts = (Array.isArray(points) ? points : []).reduce(function (out, p) {
      if (!p || !isNum(p.x) || !isNum(p.y)) return out;
      out.push({ x: Number(p.x), y: Number(p.y) });
      return out;
    }, []);
    if (pts.length < 2) return null;
    var n = pts.length;
    var sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    pts.forEach(function (p) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; syy += p.y * p.y; });
    var denom = n * sxx - sx * sx;
    if (!denom) return null;
    var slope = (n * sxy - sx * sy) / denom;
    var intercept = (sy - slope * sx) / n;
    var meanY = sy / n;
    var ssTot = syy - n * meanY * meanY;
    var ssRes = 0;
    pts.forEach(function (p) { var d = p.y - (intercept + slope * p.x); ssRes += d * d; });
    return {
      slope: slope,
      intercept: intercept,
      r2: ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0,
      n: n,
      first: pts[0],
      last: pts[n - 1],
      at: function (x) { return intercept + slope * x; }
    };
  }

  /* Serie per data: tiene un valore per giorno, il più recente. */
  function series(records, dateKey, valueKey) {
    var byDate = {};
    (Array.isArray(records) ? records : []).forEach(function (r) {
      if (!r) return;
      var date = String(r[dateKey] || '').slice(0, 10);
      var value = r[valueKey];
      if (!isDate(date) || !isNum(value) || value === null || value === '') return;
      byDate[date] = Number(value);
    });
    return Object.keys(byDate).sort().map(function (date) {
      return { date: date, x: dayNumber(date), y: byDate[date] };
    });
  }
  function isDate(value) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')); }

  /* Interpolazione lineare di una serie a una data (o a un istante). */
  function valueAt(points, target) {
    var pts = (points || []).slice().sort(function (a, b) { return a.x - b.x; });
    if (!pts.length) return null;
    var x = typeof target === 'number' ? target : dayNumber(target);
    if (x == null) return null;
    if (x <= pts[0].x) return pts[0].y;
    if (x >= pts[pts.length - 1].x) return pts[pts.length - 1].y;
    for (var i = 1; i < pts.length; i += 1) {
      if (x <= pts[i].x) {
        var a = pts[i - 1];
        var b = pts[i];
        var span = b.x - a.x;
        return span ? a.y + (b.y - a.y) * (x - a.x) / span : b.y;
      }
    }
    return pts[pts.length - 1].y;
  }

  /* ---------------- lattato ---------------- */

  /* Interpola il carico a cui il lattato raggiunge `level`.
     I passi arrivano già ordinati per carico crescente: se il lattato scende
     invece di salire (dati inseriti al contrario) si percorre l'altra
     direzione. */
  function lactateAt(steps, level) {
    if (!steps.length) return null;
    var i;
    if (steps[0].lactate <= level) {
      for (i = 1; i < steps.length; i += 1) {
        if (steps[i].lactate >= level) return interpolateCopy(steps[i - 1], steps[i], level);
      }
      return null;
    }
    for (i = 1; i < steps.length; i += 1) {
      if (steps[i].lactate <= level) return interpolateCopy(steps[i - 1], steps[i], level);
    }
    return null;
  }
  function interpolateCopy(a, b, level) {
    var span = b.lactate - a.lactate;
    var t = span ? (level - a.lactate) / span : 0;
    var out = { level: level, hr: null };
    ['load', 'speed', 'hr'].forEach(function (key) {
      if (isNum(a[key]) && isNum(b[key])) out[key] = round(Number(a[key]) + (Number(b[key]) - Number(a[key])) * t, 1);
    });
    if (a.unit && !out.unit) out.unit = a.unit;
    return out;
  }

  /* Analisi di un test del lattato: baseline, LT1, LT2 e Dmax.
     LT1 = primo punto a +0,5 mmol/L sopra la baseline (o al valore assoluto 2,0).
     LT2 = carico a 4,0 mmol/L (soglia anaerobica convenzionale).
     Dmax = carico nel punto più distante dalla retta tra il primo e l'ultimo passo. */
  function lactateAnalysis(raw) {
    var steps = (Array.isArray(raw) ? raw : []).filter(function (s) {
      return s && isNum(s.lactate) && (isNum(s.load_fixed_speed) || isNum(s.load));
    }).map(function (s, index) {
      var loadValue = isNum(s.load_fixed_speed) ? s.load_fixed_speed : s.load;
      return {
        index: index,
        load: round(Number(loadValue), 2),
        unit: s.unit || '',
        hr: isNum(s.hr) ? Math.round(Number(s.hr)) : null,
        lactate: round(Number(s.lactate), 2)
      };
    }).filter(function (s) { return s.load > 0; });

    if (!steps.length) return { steps: [], baseline: null, lt1: null, lt2: null, dmax: null };
    /* I passi si ordinano sempre per carico crescente, qualunque sia l'ordine
       in cui sono stati inseriti. */
    steps.sort(function (a, b) { return a.load - b.load; });

    var baseSlice = steps.slice(0, Math.min(2, steps.length));
    var baseline = round(baseSlice.reduce(function (sum, s) { return sum + s.lactate; }, 0) / baseSlice.length, 2);

    var lt1 = lactateAt(steps, round(baseline + 0.5, 2)) || lactateAt(steps, 2);
    var lt2 = lactateAt(steps, 4);
    var dmax = null;
    if (steps.length >= 3) {
      var first = steps[0];
      var last = steps[steps.length - 1];
      var span = last.load - first.load;
      if (span) {
        var best = null;
        steps.forEach(function (s) {
          var expected = first.lactate + (last.lactate - first.lactate) * (s.load - first.load) / span;
          var distance = Math.abs(s.lactate - expected);
          if (!best || distance > best.distance) best = { distance: distance, step: s };
        });
        dmax = { load: best.step.load, hr: best.step.hr, lactate: best.step.lactate, unit: best.step.unit };
      }
    }
    return { steps: steps, baseline: baseline, lt1: lt1, lt2: lt2, dmax: dmax };
  }

  /* Zone di intensità derivate: sotto LT1, tra LT1 e LT2, sopra LT2. */
  function zones(analysis) {
    var lt1 = analysis && analysis.lt1;
    var lt2 = analysis && analysis.lt2;
    if (!lt1 || !lt1.load) return [];
    var unit = lt1.unit || '';
    var out = [
      { zone: 1, label: 'Sotto soglia', upTo: lt1.load, unit: unit },
      { zone: 2, label: 'Soglia', upTo: (lt2 && lt2.load) || null, unit: unit },
      { zone: 3, label: 'Sopra soglia', upTo: null, unit: unit }
    ];
    return out;
  }

  /* ---------------- volume e carico settimanale ---------------- */

  /* Inizio (lunedì) della settimana ISO della data indicata. */
  function weekStart(date) {
    var d = new Date(String(date || '').slice(0, 10) + 'T00:00:00Z');
    if (isNaN(d.getTime())) return null;
    var dow = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - dow);
    return d.toISOString().slice(0, 10);
  }

  /* Volume per settimana: minuti e chilometri per sport. */
  function weeklyVolume(activities, weeks) {
    var buckets = {};
    var order = [];
    (Array.isArray(activities) ? activities : []).forEach(function (a) {
      if (!a || !isDate(String(a.date || '').slice(0, 10))) return;
      var start = weekStart(a.date);
      if (!start) return;
      if (!buckets[start]) {
        buckets[start] = { week: start, totalMinutes: 0, totalKm: 0, sessions: 0, ciclismo: 0, corsa: 0, altro: 0 };
        order.push(start);
      }
      var b = buckets[start];
      var minutes = isNum(a.duration) ? Number(a.duration) : 0;
      var km = isNum(a.distance) ? Number(a.distance) : 0;
      var sport = a.sport === 'corsa' ? 'corsa' : (a.sport === 'ciclismo' ? 'ciclismo' : 'altro');
      b.totalMinutes += minutes;
      b.totalKm += km;
      b.sessions += 1;
      b[sport] += minutes;
    });
    order.sort();
    var list = order.map(function (k) { var b = buckets[k]; b.totalMinutes = Math.round(b.totalMinutes); b.totalKm = round(b.totalKm, 1); return b; });
    var take = Math.max(1, Math.min(52, Number(weeks) || 8));
    return list.slice(-take);
  }

  /* Carico giornaliero stimato: usa il valore del provider (load/TSS) quando
     c'è, altrimenti minuti × intensità. Alimenta fitness e fatica. */
  var INTENSITY = { riposo: 0.5, leggero: 0.65, moderato: 0.8, intenso: 0.95, molto: 1.05, gara: 1.2 };

  function dailyLoad(activities) {
    var byDate = {};
    (Array.isArray(activities) ? activities : []).forEach(function (a) {
      var date = String(a && a.date || '').slice(0, 10);
      if (!isDate(date)) return;
      var load = isNum(a.load) ? Number(a.load) : Math.round((isNum(a.duration) ? Number(a.duration) : 0) * (INTENSITY[a.intensity] || 0.8));
      byDate[date] = (byDate[date] || 0) + Math.max(0, load);
    });
    return byDate;
  }

  /* Fitness (CTL, media 42 giorni) e fatica (ATL, media 7 giorni) giorno per
     giorno; forma = fitness − fatica. */
  /* Oggi nel fuso del prodotto (Europe/Rome), non UTC (D-10, 5.209.0). */
  function todayRome(now) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now || new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function fitnessFatigue(wellness, activities, days, today) {
    var count = Math.max(7, Math.min(180, Number(days) || 60));
    var wByDate = {};
    (Array.isArray(wellness) ? wellness : []).forEach(function (w) {
      if (w && isDate(String(w.date || '').slice(0, 10))) wByDate[String(w.date).slice(0, 10)] = w;
    });
    var activitiesByDate = dailyLoad(activities);
    var todayKey = isDate(String(today || '').slice(0, 10)) ? String(today).slice(0, 10) : todayRome();
    var start = new Date(todayKey + 'T00:00:00Z');
    start.setUTCDate(start.getUTCDate() - (count - 1));
    var ctl = 0, atl = 0;
    var out = [];
    for (var i = 0; i < count; i += 1) {
      var day = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
      var w = wByDate[day] || {};
      var load = isNum(w.ctl)
        ? { ctl: Number(w.ctl), atl: isNum(w.atl) ? Number(w.atl) : 0 }
        : null;
      if (load) {
        ctl = load.ctl;
        atl = load.atl;
      } else {
        var daily = activitiesByDate[day] || 0;
        ctl = ctl + (daily - ctl) / 42;
        atl = atl + (daily - atl) / 7;
      }
      out.push({ date: day, x: dayNumber(day), ctl: round(ctl, 1), atl: round(atl, 1), form: round(ctl - atl, 1) });
    }
    return out;
  }

  /* ---------------- grafici ---------------- */

  function scale(domain, range) {
    var d0 = domain[0], d1 = domain[1];
    var r0 = range[0], r1 = range[1];
    return function (v) {
      if (d1 === d0) return (r0 + r1) / 2;
      return r0 + (v - d0) * (r1 - r0) / (d1 - d0);
    };
  }
  function ticks(min, max, count) {
    if (min === max) return [min];
    var raw = (max - min) / Math.max(1, count);
    var mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var norm = raw / mag;
    var stepSize = (norm >= 5 ? 10 : norm >= 2 ? 5 : norm >= 1 ? 2 : 1) * mag;
    var out = [];
    for (var v = Math.ceil(min / stepSize) * stepSize; v <= max + stepSize * 0.001; v += stepSize) {
      out.push(round(v, 4));
    }
    return out;
  }
  function shortDate(date) {
    var d = new Date(String(date || '').slice(0, 10) + 'T00:00:00Z');
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  /* Grafico a linee.
     options: { series: [{ name, color, points, dashed, trend, project }], height, yUnit, showToday } */
  function lineChart(options) {
    var o = options || {};
    var width = 640;
    var height = Math.max(120, Math.min(320, Number(o.height) || 200));
    var pad = { l: 42, r: 12, t: 14, b: 26 };
    var seriesList = (o.series || []).filter(function (s) { return s && Array.isArray(s.points) && s.points.length; });
    if (!seriesList.length) {
      return '<div class="chart-empty">Dati insufficienti per il grafico.</div>';
    }
    var all = [];
    seriesList.forEach(function (s) { all = all.concat(s.points); });
    var xs = all.map(function (p) { return p.x; });
    var ys = all.map(function (p) { return p.y; });
    var xMin = Math.min.apply(null, xs);
    var xMax = Math.max.apply(null, xs);
    if (xMax === xMin) { xMax = xMin + 1; }
    var yMin = Math.min.apply(null, ys);
    var yMax = Math.max.apply(null, ys);
    if (yMax === yMin) { yMin = yMin - 1; yMax = yMax + 1; }
    var padY = (yMax - yMin) * 0.12;
    yMin -= padY;
    yMax += padY;
    var sx = scale([xMin, xMax], [pad.l, width - pad.r]);
    var sy = scale([yMin, yMax], [height - pad.b, pad.t]);

    var parts = [];
    parts.push('<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(o.label || 'Grafico') + '" preserveAspectRatio="xMidYMid meet">');
    ticks(yMin, yMax, 4).forEach(function (v) {
      var y = sy(v);
      parts.push('<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (width - pad.r) + '" y2="' + y.toFixed(1) + '" class="chart-grid"></line>');
      parts.push('<text x="' + (pad.l - 6) + '" y="' + (y + 3.5).toFixed(1) + '" class="chart-label" text-anchor="end">' + esc(round(v, 1)) + '</text>');
    });
    var xTicks = ticks(xMin, xMax, 4);
    xTicks.forEach(function (v) {
      var x = sx(v);
      var day = new Date(v * 86400000).toISOString().slice(0, 10);
      parts.push('<text x="' + x.toFixed(1) + '" y="' + (height - 8) + '" class="chart-label" text-anchor="middle">' + esc(shortDate(day)) + '</text>');
    });

    seriesList.forEach(function (s) {
      var pts = s.points.slice().sort(function (a, b) { return a.x - b.x; });
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + sx(p.x).toFixed(1) + ' ' + sy(p.y).toFixed(1); }).join(' ');
      if (s.area) {
        var area = d + 'L' + sx(pts[pts.length - 1].x).toFixed(1) + ' ' + (height - pad.b) + 'L' + sx(pts[0].x).toFixed(1) + ' ' + (height - pad.b) + 'Z';
        parts.push('<path d="' + area + '" class="chart-area" style="fill:' + esc(s.color || 'var(--accent)') + ';opacity:.14"></path>');
      }
      parts.push('<path d="' + d + '" class="chart-line" style="stroke:' + esc(s.color || 'var(--accent)') + '"' + (s.dashed ? ' stroke-dasharray="5 4"' : '') + '></path>');
      /* Un punto può chiedere di essere disegnato cavo (`hollow`) e portare una
         descrizione (`title`): serve a distinguere serie di fonti diverse unite
         in un solo grafico senza spezzare la linea. */
      pts.forEach(function (p) {
        var cx = sx(p.x).toFixed(1);
        var cy = sy(p.y).toFixed(1);
        var colour = esc(p.color || s.color || 'var(--accent)');
        var inner = p.title ? '<title>' + esc(p.title) + '</title>' : '';
        parts.push(p.hollow
          ? '<circle cx="' + cx + '" cy="' + cy + '" r="3.1" class="chart-dot hollow" style="fill:var(--card);stroke:' + colour + ';stroke-width:1.8">' + inner + '</circle>'
          : '<circle cx="' + cx + '" cy="' + cy + '" r="2.6" class="chart-dot" style="fill:' + colour + '">' + inner + '</circle>');
      });
      if (s.trend && pts.length >= 2) {
        var t = trend(pts);
        if (t) {
          var lastX = pts[pts.length - 1].x;
          var endX = s.project ? lastX + Number(s.project) : lastX;
          parts.push('<path d="M' + sx(pts[0].x).toFixed(1) + ' ' + sy(t.at(pts[0].x)).toFixed(1) +
            'L' + sx(endX).toFixed(1) + ' ' + sy(t.at(endX)).toFixed(1) + '" class="chart-trend" style="stroke:' + esc(s.color || 'var(--accent)') + '"></path>');
          if (s.project) {
            parts.push('<text x="' + sx(endX).toFixed(1) + '" y="' + (sy(t.at(endX)) - 5).toFixed(1) + '" class="chart-label" text-anchor="end">proiezione ' + esc(round(t.at(endX), 1)) + '</text>');
          }
        }
      }
    });
    parts.push('</svg>');
    return parts.join('');
  }

  /* Grafico a colonne impilate per settimana, con etichetta dei minuti. */
  function barChart(options) {
    var o = options || {};
    var width = 640;
    var height = Math.max(120, Math.min(280, Number(o.height) || 170));
    var pad = { l: 36, r: 10, t: 14, b: 24 };
    var rows = o.rows || [];
    if (!rows.length) return '<div class="chart-empty">Nessuna attività sincronizzata.</div>';
    var keys = o.keys || ['ciclismo', 'corsa', 'altro'];
    var colors = o.colors || { ciclismo: 'var(--accent)', corsa: 'var(--gold)', altro: 'var(--line-strong)' };
    var totals = rows.map(function (r) { return keys.reduce(function (s, k) { return s + (Number(r[k]) || 0); }, 0); });
    var max = Math.max.apply(null, totals);
    if (!max) max = 1;
    var slot = (width - pad.l - pad.r) / rows.length;
    var barW = Math.max(6, Math.min(40, slot * 0.58));
    var parts = ['<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(o.label || 'Volume settimanale') + '" preserveAspectRatio="xMidYMid meet">'];
    ticks(0, max, 3).forEach(function (v) {
      var y = scale([0, max], [height - pad.b, pad.t])(v);
      parts.push('<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (width - pad.r) + '" y2="' + y.toFixed(1) + '" class="chart-grid"></line>');
      parts.push('<text x="' + (pad.l - 6) + '" y="' + (y + 3.5).toFixed(1) + '" class="chart-label" text-anchor="end">' + esc(Math.round(v)) + '</text>');
    });
    rows.forEach(function (row, i) {
      var x = pad.l + slot * i + (slot - barW) / 2;
      var base = height - pad.b;
      keys.forEach(function (k) {
        var value = Number(row[k]) || 0;
        if (!value) return;
        var h = (value / max) * (height - pad.b - pad.t);
        base -= h;
        parts.push('<rect x="' + x.toFixed(1) + '" y="' + base.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="3" style="fill:' + esc(colors[k] || 'var(--accent)') + '"></rect>');
      });
      parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 8) + '" class="chart-label" text-anchor="middle">' + esc(shortDate(row.week)) + '</text>');
      if (totals[i]) {
        parts.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (base - 4).toFixed(1) + '" class="chart-label" text-anchor="middle">' + esc(Math.round(totals[i])) + '′</text>');
      }
    });
    parts.push('</svg>');
    return parts.join('');
  }

  /* Curva del lattato con i punti delle soglie evidenziati. */
  function lactateChart(analysis) {
    var steps = (analysis && analysis.steps) || [];
    if (steps.length < 2) return '<div class="chart-empty">Servono almeno due passi del test per disegnare la curva.</div>';
    var width = 640;
    var height = 210;
    var pad = { l: 40, r: 12, t: 14, b: 28 };
    var loads = steps.map(function (s) { return s.load; });
    var lacs = steps.map(function (s) { return s.lactate; });
    var xMin = Math.min.apply(null, loads);
    var xMax = Math.max.apply(null, loads);
    if (xMax === xMin) xMax = xMin + 1;
    var yMax = Math.max(6, Math.ceil(Math.max.apply(null, lacs) + 1));
    var sx = scale([xMin, xMax], [pad.l, width - pad.r]);
    var sy = scale([0, yMax], [height - pad.b, pad.t]);
    var parts = ['<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="Curva del lattato" preserveAspectRatio="xMidYMid meet">'];
    ticks(0, yMax, 4).forEach(function (v) {
      var y = sy(v);
      parts.push('<line x1="' + pad.l + '" y1="' + y.toFixed(1) + '" x2="' + (width - pad.r) + '" y2="' + y.toFixed(1) + '" class="chart-grid"></line>');
      parts.push('<text x="' + (pad.l - 6) + '" y="' + (y + 3.5).toFixed(1) + '" class="chart-label" text-anchor="end">' + esc(round(v, 1)) + '</text>');
    });
    [1, 2, 4].forEach(function (level) {
      if (level > yMax) return;
      parts.push('<line x1="' + pad.l + '" y1="' + sy(level).toFixed(1) + '" x2="' + (width - pad.r) + '" y2="' + sy(level).toFixed(1) + '" stroke-dasharray="3 4" style="stroke:var(--line-strong)"></line>');
    });
    steps.forEach(function (s) {
      parts.push('<text x="' + sx(s.load).toFixed(1) + '" y="' + (height - 8) + '" class="chart-label" text-anchor="middle">' + esc(s.load) + '</text>');
    });
    var d = steps.map(function (s, i) { return (i ? 'L' : 'M') + sx(s.load).toFixed(1) + ' ' + sy(s.lactate).toFixed(1); }).join(' ');
    parts.push('<path d="' + d + '" style="fill:none;stroke:var(--accent);stroke-width:2.4;stroke-linejoin:round"></path>');
    steps.forEach(function (s) {
      parts.push('<circle cx="' + sx(s.load).toFixed(1) + '" cy="' + sy(s.lactate).toFixed(1) + '" r="3.2" style="fill:var(--accent);stroke:var(--card);stroke-width:1.5"></circle>');
    });
    [{ key: 'lt1', label: 'LT1', color: 'var(--gold)' }, { key: 'lt2', label: 'LT2', color: 'var(--accent)' }, { key: 'dmax', label: 'Dmax', color: 'var(--muted)' }].forEach(function (mark) {
      var point = analysis[mark.key];
      if (!point || !isNum(point.load) || !isNum(point.level)) return;
      var x = sx(Number(point.load));
      var y = sy(Number(point.level));
      parts.push('<line x1="' + x.toFixed(1) + '" y1="' + pad.t + '" x2="' + x.toFixed(1) + '" y2="' + (height - pad.b) + '" stroke-dasharray="2 3" style="stroke:' + mark.color + ';opacity:.7"></line>');
      parts.push('<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="4" style="fill:' + mark.color + ';stroke:var(--card);stroke-width:1.5"></circle>');
      parts.push('<text x="' + (x + 5).toFixed(1) + '" y="' + (y - 6).toFixed(1) + '" class="chart-label">' + mark.label + '</text>');
    });
    parts.push('<text x="' + (width - pad.r) + '" y="' + (pad.t - 3) + '" class="chart-label" text-anchor="end">mmol/L</text>');
    parts.push('</svg>');
    return parts.join('');
  }

  /* ---------------- metriche derivate ---------------- */

  function bmi(weightKg, heightCm) {
    if (!isNum(weightKg) || !isNum(heightCm) || heightCm < 100) return null;
    var m = Number(heightCm) / 100;
    return round(Number(weightKg) / (m * m), 1);
  }
  function ffmi(leanKg, heightCm) {
    if (!isNum(leanKg) || !isNum(heightCm) || heightCm < 100) return null;
    var m = Number(heightCm) / 100;
    return round(Number(leanKg) / (m * m), 1);
  }
  function wattsPerKg(watts, weightKg) {
    if (!isNum(watts) || !isNum(weightKg) || Number(weightKg) <= 0) return null;
    return round(Number(watts) / Number(weightKg), 2);
  }
  function speedMetersPerSecond(distanceKm, minutes) {
    if (!isNum(distanceKm) || !isNum(minutes) || Number(minutes) <= 0) return null;
    return round(Number(distanceKm) * 1000 / (Number(minutes) * 60), 2);
  }
  /* Passo in minuti:secondi al chilometro. */
  function pacePerKm(distanceKm, minutes) {
    if (!isNum(distanceKm) || !isNum(minutes) || Number(distanceKm) <= 0) return null;
    var pace = Number(minutes) / Number(distanceKm);
    var mm = Math.floor(pace);
    var ss = Math.round((pace - mm) * 60);
    if (ss === 60) { mm += 1; ss = 0; }
    return mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  /* ---------------- lettura dei dati ---------------- */

  function bodyComposition(athlete) {
    var list = (athlete && athlete.tests) || [];
    return list.filter(function (t) { return t && t.kind === 'bia'; }).slice().sort(function (a, b) {
      return String(a.date || '').localeCompare(String(b.date || ''));
    });
  }
  function enduranceTests(athlete) {
    var list = (athlete && athlete.tests) || [];
    return list.filter(function (t) { return t && t.kind === 'endurance'; }).slice().sort(function (a, b) {
      return String(a.date || '').localeCompare(String(b.date || ''));
    });
  }
  function latest(list) { return list && list.length ? list[list.length - 1] : null; }

  /* Serie disponibili per il pannello: peso, massa grassa, massa magra, VO2max. */
  function panelSeries(athlete, checkins) {
    var logs = Array.isArray(checkins) ? checkins : ((athlete && athlete.log) || []);
    var bia = bodyComposition(athlete);
    var tests = enduranceTests(athlete);

    var weight = series(logs.filter(function (l) { return l && l.weight; }), 'date', 'weight');
    var fat = series(bia, 'date', 'fatPct');
    var lean = series(bia, 'date', 'leanMass');
    var vo2 = series(tests.map(function (t) { return { date: t.date, vo2max: t.vo2max, kind: t.kind }; }), 'date', 'vo2max');
    var rhr = series(logs.filter(function (l) { return l && l.restingHr; }), 'date', 'restingHr');
    var hrv = series(logs.filter(function (l) { return l && l.hrv; }), 'date', 'hrv');
    var sleep = series(logs.filter(function (l) { return l && l.sleepHours; }), 'date', 'sleepHours');
    return { weight: weight, fat: fat, lean: lean, vo2max: vo2, restingHr: rhr, hrv: hrv, sleep: sleep };
  }

  /* Zone prescrittive dai test: il FTP e la soglia cardiaca diventano watt e
     battiti per zona, così il piano dice «3×10' a 240–260 W» invece di «Z4».
     Senza un test non si inventano: il risultato è «dato mancante». */
  function trainingZones(input) {
    var raw = input && typeof input === 'object' ? input : {};
    var ftp = Number(raw.ftp) > 0 ? Number(raw.ftp) : 0;
    var lthr = Number(raw.lthr) > 0 ? Number(raw.lthr) : 0;
    var power = [];
    var heart = [];
    if (ftp) {
      var bounds = [0.55, 0.75, 0.9, 1.05, 1.2, 1.5];
      var names = ['Recupero', 'Endurance', 'Tempo', 'Soglia', 'VO2max', 'Anaerobico'];
      var before = 0;
      bounds.forEach(function (share, index) {
        power.push({
          zone: index + 1,
          name: names[index],
          fromW: Math.round(ftp * before),
          toW: Math.round(ftp * share),
          share: Math.round(before * 100) + '–' + Math.round(share * 100) + '%'
        });
        before = share;
      });
    }
    if (lthr) {
      var hrBounds = [0.68, 0.83, 0.94, 1.05];
      var hrNames = ['Recupero', 'Aerobico', 'Tempo', 'Soglia'];
      var hrBefore = 0;
      hrBounds.forEach(function (share, index) {
        heart.push({
          zone: index + 1,
          name: hrNames[index],
          fromBpm: Math.round(lthr * hrBefore),
          toBpm: Math.round(lthr * share)
        });
        hrBefore = share;
      });
    }
    return {
      ftp: ftp || null,
      lthr: lthr || null,
      power: power,
      heart: heart,
      state: ftp || lthr ? 'calcolate' : 'dato mancante',
      source: String(raw.source || '').slice(0, 120)
    };
  }

  return {
    trend: trend,
    series: series,
    valueAt: valueAt,
    dayNumber: dayNumber,
    lactateAnalysis: lactateAnalysis,
    zones: zones,
    trainingZones: trainingZones,
    weeklyVolume: weeklyVolume,
    weekStart: weekStart,
    dailyLoad: dailyLoad,
    fitnessFatigue: fitnessFatigue,
    lineChart: lineChart,
    barChart: barChart,
    lactateChart: lactateChart,
    bmi: bmi,
    ffmi: ffmi,
    wattsPerKg: wattsPerKg,
    speedMetersPerSecond: speedMetersPerSecond,
    pacePerKm: pacePerKm,
    bodyComposition: bodyComposition,
    enduranceTests: enduranceTests,
    latest: latest,
    panelSeries: panelSeries,
    round: round,
    isNum: isNum
  };
});
