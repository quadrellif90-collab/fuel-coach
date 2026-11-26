/* Fuel Coach — grafici a radar per confrontare profili di atleta.
   Un radar serve quando i valori hanno unità diverse ma raccontano la stessa
   storia ("com'è messo questo atleta?"): ogni asse è normalizzato 0–100 rispetto
   a un riferimento, così un VO2max di 65 e una ferritina di 45 stanno sullo
   stesso disegno senza mentire sui numeri.
   Modulo puro e condiviso fra server e browser (come physio.js). */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCRadar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(String(value).replace(',', '.'));
    return isFinite(n) ? n : null;
  }

  function round(value, digits) {
    var factor = Math.pow(10, digits || 0);
    return Math.round(Number(value) * factor) / factor;
  }

  /* ---------------- assi ---------------- */
  /* Ogni asse ha un minimo e un massimo di riferimento: sotto il minimo è 0,
     sopra il massimo è 100. `invert` serve ai valori in cui più basso è meglio
     (FC a riposo, massa grassa). */
  var AXES = {
    endurance: [
      { key: 'vo2max', label: 'VO2max', unit: 'ml/kg/min', min: 35, max: 80, source: 'test' },
      { key: 'threshold', label: 'Soglia', unit: 'W/kg', min: 2.5, max: 6, source: 'test' },
      { key: 'efficiency', label: 'Efficienza', unit: '%', min: 40, max: 75, source: 'test' },
      { key: 'recovery', label: 'Recupero', unit: 'bpm', min: 40, max: 90, invert: true, source: 'metric' },
      { key: 'load', label: 'Carico', unit: 'min/sett', min: 120, max: 900, source: 'activities' },
      { key: 'consistency', label: 'Costanza', unit: 'giorni', min: 0, max: 7, source: 'activities' }
    ],
    body: [
      { key: 'weight', label: 'Peso', unit: 'kg', min: 45, max: 110, source: 'metric' },
      { key: 'fatPct', label: 'Massa grassa', unit: '%', min: 5, max: 30, invert: true, source: 'test' },
      { key: 'leanMass', label: 'Massa magra', unit: 'kg', min: 30, max: 80, source: 'test' },
      { key: 'hydration', label: 'Idratazione', unit: 'L/giorno', min: 1, max: 4, source: 'diary' },
      { key: 'ffmi', label: 'FFMI', unit: '', min: 15, max: 25, source: 'test' },
      { key: 'phase', label: 'Angolo di fase', unit: '°', min: 4, max: 9, source: 'test' }
    ],
    health: [
      { key: 'spo2', label: 'Saturazione', unit: '%', min: 90, max: 100, source: 'metric' },
      { key: 'rhr', label: 'FC a riposo', unit: 'bpm', min: 40, max: 90, invert: true, source: 'metric' },
      { key: 'hrv', label: 'HRV', unit: 'ms', min: 20, max: 120, source: 'metric' },
      { key: 'sleep', label: 'Sonno', unit: 'h', min: 5, max: 9, source: 'wellness' },
      { key: 'ferritin', label: 'Ferritina', unit: 'ng/mL', min: 15, max: 150, source: 'blood' },
      { key: 'vitaminD', label: 'Vitamina D', unit: 'ng/mL', min: 15, max: 60, source: 'blood' }
    ],
    nutrition: [
      { key: 'adherence', label: 'Aderenza', unit: '%', min: 0, max: 100, source: 'checkin' },
      { key: 'protein', label: 'Proteine', unit: 'g/kg', min: 0.8, max: 2.5, source: 'diary' },
      { key: 'carbs', label: 'Carboidrati', unit: 'g/kg', min: 2, max: 8, source: 'diary' },
      { key: 'hydration', label: 'Acqua', unit: 'L', min: 1, max: 4, source: 'diary' },
      { key: 'energy', label: 'Energia', unit: '/5', min: 1, max: 5, source: 'checkin' }
    ]
  };

  var PRESETS = [
    { key: 'endurance', label: 'Endurance', hint: 'Vo2max, soglia, recupero, carico' },
    { key: 'body', label: 'Composizione', hint: 'Peso, massa grassa e magra, FFMI' },
    { key: 'health', label: 'Salute', hint: 'Saturazione, FC a riposo, HRV, sonno, esami' },
    { key: 'nutrition', label: 'Nutrizione', hint: 'Aderenza, macro, acqua, energia' }
  ];

  /* Valore 0–100 per un asse. `invert` ribalta la scala. */
  function score(axis, value) {
    var n = num(value);
    if (!axis || n === null) return null;
    var min = Number(axis.min);
    var max = Number(axis.max);
    if (!(max > min)) return null;
    var ratio = (n - min) / (max - min);
    if (axis.invert) ratio = 1 - ratio;
    return Math.max(0, Math.min(100, Math.round(ratio * 100)));
  }

  /* Serie pronta per il disegno: `values` sono i valori grezzi per chiave. */
  function seriesFor(name, presetKey, values, options) {
    var opts = options || {};
    var axes = AXES[presetKey] || AXES.endurance;
    var points = axes.map(function (axis) {
      var raw = values ? values[axis.key] : null;
      return {
        key: axis.key,
        label: axis.label,
        unit: axis.unit,
        value: num(raw),
        score: score(axis, raw)
      };
    });
    var filled = points.filter(function (p) { return p.score !== null; });
    return {
      name: String(name || ''),
      color: opts.color || 'var(--accent)',
      dashed: !!opts.dashed,
      points: points,
      average: filled.length ? Math.round(filled.reduce(function (s, p) { return s + p.score; }, 0) / filled.length) : null,
      filled: filled.length
    };
  }

  /* Differenza fra due serie sullo stesso preset: utile per "prima/dopo". */
  function compare(base, other) {
    if (!base || !other) return [];
    return (base.points || []).map(function (point, index) {
      var target = (other.points || [])[index] || {};
      var delta = point.score !== null && target.score !== null ? target.score - point.score : null;
      return {
        key: point.key,
        label: point.label,
        from: point.score,
        to: target.score,
        delta: delta
      };
    });
  }

  /* ---------------- disegno ---------------- */
  var SIZE = 340;
  var CENTER = SIZE / 2;
  var RADIUS = 118;

  function pointAt(index, count, ratio) {
    /* Si parte dall'alto e si gira in senso orario: è la convenzione dei radar. */
    var angle = (-Math.PI / 2) + (index / count) * Math.PI * 2;
    var r = RADIUS * (ratio == null ? 1 : ratio);
    return {
      x: CENTER + Math.cos(angle) * r,
      y: CENTER + Math.sin(angle) * r
    };
  }

  function polygonRatio(count, ratio) {
    var pts = [];
    for (var i = 0; i < count; i += 1) {
      var p = pointAt(i, count, ratio);
      pts.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
    }
    return pts.join(' ');
  }

  /* `series` è un elenco di serieFor(); il primo è la serie principale. */
  function radarChart(options) {
    var o = options || {};
    var list = (o.series || []).filter(function (s) { return s && Array.isArray(s.points) && s.points.length; });
    if (!list.length) return '<div class="chart-empty">Servono dati per disegnare il radar.</div>';
    var axes = list[0].points;
    var count = axes.length;
    if (count < 3) return '<div class="chart-empty">Il radar ha bisogno di almeno tre assi.</div>';
    /* Se nessuna serie ha almeno un valore, un radar vuoto sarebbe una bugia
       visiva: meglio dirlo. */
    var hasData = list.some(function (series) {
      return series.points.some(function (point) { return point.score !== null; });
    });
    if (!hasData) return '<div class="chart-empty">Nessun dato per questo profilo: registra almeno una misurazione.</div>';
    var size = Math.max(260, Math.min(420, Number(o.size) || SIZE));
    var scaleFactor = RADIUS / CENTER;
    var parts = [];

    parts.push('<svg class="chart radar" viewBox="0 0 ' + SIZE + ' ' + SIZE + '" role="img" aria-label="' + esc(o.label || 'Profilo a radar') + '" preserveAspectRatio="xMidYMid meet">');
    [0.25, 0.5, 0.75, 1].forEach(function (ratio) {
      parts.push('<polygon points="' + polygonRatio(count, ratio) + '" class="radar-grid"></polygon>');
    });
    axes.forEach(function (axis, index) {
      var edge = pointAt(index, count, 1);
      parts.push('<line x1="' + CENTER + '" y1="' + CENTER + '" x2="' + edge.x.toFixed(1) + '" y2="' + edge.y.toFixed(1) + '" class="radar-axis"></line>');
      var label = pointAt(index, count, 1.19);
      var anchor = Math.abs(label.x - CENTER) < 12 ? 'middle' : (label.x > CENTER ? 'start' : 'end');
      parts.push('<text x="' + label.x.toFixed(1) + '" y="' + (label.y + 3.5).toFixed(1) + '" class="chart-label" text-anchor="' + anchor + '">' + esc(axis.label) + '</text>');
    });

    list.forEach(function (series) {
      var pts = [];
      var hasAny = false;
      series.points.forEach(function (point, index) {
        /* Un valore mancante non azzera il profilo: l'asse resta al centro e si
           vede dall'etichetta "n/d" nel riepilogo. */
        var ratio = point.score === null ? 0 : point.score / 100;
        if (point.score !== null) hasAny = true;
        var p = pointAt(index, count, ratio);
        pts.push(p.x.toFixed(1) + ',' + p.y.toFixed(1));
      });
      if (!hasAny) return;
      parts.push('<polygon points="' + pts.join(' ') + '" class="radar-area" style="stroke:' + esc(series.color) + ';fill:' + esc(series.color) + '"' +
        (series.dashed ? ' stroke-dasharray="5 4"' : '') + '></polygon>');
      series.points.forEach(function (point, index) {
        if (point.score === null) return;
        var p = pointAt(index, count, point.score / 100);
        parts.push('<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="2.8" style="fill:' + esc(series.color) + '"></circle>');
      });
    });
    parts.push('</svg>');
    void size;
    void scaleFactor;

    var legend = list.map(function (series) {
      return '<span><i style="background:' + esc(series.color) + '"></i>' + esc(series.name) +
        (series.average !== null ? ' · ' + series.average + '/100' : '') + '</span>';
    }).join('');

    var table = '<div class="table-wrap"><table class="table"><thead><tr><th>Asse</th>' +
      list.map(function (series) { return '<th>' + esc(series.name) + '</th>'; }).join('') + '<th>Differenza</th></tr></thead><tbody>' +
      axes.map(function (axis, index) {
        var cells = list.map(function (series) {
          var point = series.points[index] || {};
          if (point.score === null) return '<td class="hint">n/d</td>';
          return '<td>' + esc(String(point.value).replace('.', ',')) + ' ' + esc(point.unit || '') +
            '<div class="hint" style="margin:0">' + point.score + '/100</div></td>';
        }).join('');
        var deltaCell = '<td class="hint">—</td>';
        if (list.length === 2) {
          var delta = compare(list[0], list[1])[index];
          if (delta && delta.delta !== null) {
            deltaCell = '<td>' + (delta.delta > 0 ? '+' : '') + delta.delta + '</td>';
          }
        }
        return '<tr><td>' + esc(axis.label) + '</td>' + cells + deltaCell + '</tr>';
      }).join('') +
      '</tbody></table></div>';

    return '<div class="radar-wrap">' + parts.join('') + '</div>' +
      '<div class="chart-legend">' + legend + '</div>' + table;
  }

  /* ---------------- lettura automatica ---------------- */
  /* Due righe che dicono dove l'atleta è forte e dove conviene lavorare: il
     radar è bello, ma da solo non dice cosa fare. */
  function reading(series) {
    if (!series || !Array.isArray(series.points)) return [];
    var filled = series.points.filter(function (p) { return p.score !== null; });
    if (!filled.length) return ['Nessun dato sufficiente per una lettura.'];
    var sorted = filled.slice().sort(function (a, b) { return b.score - a.score; });
    var best = sorted[0];
    var worst = sorted[sorted.length - 1];
    var out = [];
    if (best.score >= 70) out.push('Punto di forza: ' + best.label + ' (' + best.score + '/100).');
    else if (best.score >= 45) out.push('Il valore migliore è ' + best.label + ' (' + best.score + '/100): nella media.');
    else out.push('Tutti gli assi sono sotto la media: c’è margine su ogni fronte.');
    if (worst.score <= 35 && worst.key !== best.key) {
      out.push('Da lavorare: ' + worst.label + ' (' + worst.score + '/100).');
    } else if (worst.score < 60 && worst.key !== best.key) {
      out.push('Il punto più basso è ' + worst.label + ' (' + worst.score + '/100).');
    }
    var missing = series.points.length - filled.length;
    if (missing > 0) out.push(missing + (missing === 1 ? ' asse senza dati' : ' assi senza dati') + ': il profilo è parziale.');
    return out;
  }

  function axesOf(presetKey) {
    return (AXES[presetKey] || AXES.endurance).map(function (axis) {
      return { key: axis.key, label: axis.label, unit: axis.unit, min: axis.min, max: axis.max, invert: !!axis.invert, source: axis.source };
    });
  }

  return {
    AXES: AXES,
    PRESETS: PRESETS,
    score: score,
    seriesFor: seriesFor,
    compare: compare,
    radarChart: radarChart,
    reading: reading,
    axesOf: axesOf,
    round: round
  };
});
