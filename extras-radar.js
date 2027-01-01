/* Fuel Coach — radar dei profili: endurance, composizione, salute, nutrizione.
   Raccoglie i dati dell'atleta (misure, test, attività, diario, check-in,
   esami), li normalizza con radar.js e permette il confronto fra due momenti
   o fra due atleti. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var R = window.FCRadar;
  var P = window.FCPhysio;
  if (!FC || !X || !R) return;

  var esc = X.esc;
  var view = { preset: 'endurance', compare: 'precedente', otherId: '' };

  function today() { return X.today(); }

  function daysAgo(date, days) {
    var d = new Date(String(date) + 'T00:00:00');
    if (isNaN(d.getTime())) return '';
    d.setDate(d.getDate() - days);
    return d.toISOString().slice(0, 10);
  }

  function num(value) {
    if (value === null || value === undefined || value === '') return null;
    var n = Number(value);
    return isFinite(n) ? n : null;
  }

  function average(list) {
    var values = list.map(num).filter(function (v) { return v !== null; });
    if (!values.length) return null;
    return Math.round(values.reduce(function (s, v) { return s + v; }, 0) / values.length * 10) / 10;
  }

  /* Gli ultimi due valori di una serie di misure: servono al confronto. */
  function metricPair(metrics, key) {
    var rows = (metrics || [])
      .filter(function (m) { return m && m[key] !== undefined && m[key] !== null && num(m[key]) !== null; })
      .slice()
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    if (!rows.length) return { current: null, previous: null };
    return {
      current: num(rows[rows.length - 1][key]),
      previous: rows.length > 1 ? num(rows[rows.length - 2][key]) : null
    };
  }

  function testsOf(athlete) {
    return (athlete.tests || []).filter(function (t) { return t && t.date; }).slice()
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  }

  function latestTest(athlete, kind) {
    var rows = testsOf(athlete).filter(function (t) { return t.kind === kind; });
    return rows.length ? rows[rows.length - 1] : null;
  }

  function previousTest(athlete, kind) {
    var rows = testsOf(athlete).filter(function (t) { return t.kind === kind; });
    return rows.length > 1 ? rows[rows.length - 2] : null;
  }

  /* Soglia in W/kg: dal test di soglia se c'è, altrimenti da LT2 del lattato. */
  function thresholdOf(test, lactate) {
    if (!test) return null;
    if (num(test.threshold) && num(test.weight)) return Math.round(num(test.threshold) / num(test.weight) * 10) / 10;
    if (num(test.ftp) && num(test.weight)) return Math.round(num(test.ftp) / num(test.weight) * 10) / 10;
    if (lactate && lactate.lt2 && num(lactate.lt2.load) && num(test.weight)) {
      return Math.round(num(lactate.lt2.load) / num(test.weight) * 10) / 10;
    }
    return null;
  }

  function consistencyOf(activities) {
    var week = new Set();
    var from = daysAgo(today(), 6);
    (activities || []).forEach(function (a) {
      var date = String(a && a.date || '').slice(0, 10);
      if (date && date >= from) week.add(date);
    });
    return week.size;
  }

  function loadOf(activities) {
    var from = daysAgo(today(), 6);
    var minutes = (activities || []).reduce(function (sum, a) {
      var date = String(a && a.date || '').slice(0, 10);
      if (!date || date < from) return sum;
      return sum + (num(a.duration) || 0);
    }, 0);
    return minutes ? Math.round(minutes) : null;
  }

  function diaryAverages(athlete, days) {
    var from = daysAgo(today(), (days || 7) - 1);
    var logs = (athlete.foodLog || []).filter(function (l) { return l && l.date >= from; });
    var byDay = {};
    logs.forEach(function (l) {
      var day = byDay[l.date] || (byDay[l.date] = { kcal: 0, p: 0, c: 0 });
      day.kcal += num(l.kcal) || 0;
      day.p += num(l.p) || 0;
      day.c += num(l.c) || 0;
    });
    var rows = Object.keys(byDay).map(function (day) { return byDay[day]; });
    var weight = num(athlete.weight);
    var proteinAvg = average(rows.map(function (r) { return r.p; }));
    var carbsAvg = average(rows.map(function (r) { return r.c; }));
    var water = (athlete.hydration || []).filter(function (h) { return h && h.date >= from; })
      .reduce(function (s, h) { return s + (num(h.amount) || 0); }, 0);
    return {
      protein: proteinAvg && weight ? Math.round(proteinAvg / weight * 10) / 10 : null,
      carbs: carbsAvg && weight ? Math.round(carbsAvg / weight * 10) / 10 : null,
      hydration: rows.length ? Math.round(water / Math.max(1, rows.length) / 1000 * 10) / 10 : null,
      days: rows.length
    };
  }

  function checkinStats(athlete, days) {
    var from = daysAgo(today(), (days || 14) - 1);
    var rows = (athlete.log || []).filter(function (l) { return l && l.author === 'atleta' && l.date >= from; });
    var energy = average(rows.map(function (l) { return l.energy; }));
    var adherence = rows.length
      ? Math.round(rows.filter(function (l) { return l.adherence === 'alta' || l.adherence === 'high'; }).length / rows.length * 100)
      : null;
    return { energy: energy, adherence: adherence, count: rows.length };
  }

  function wellnessAverage(athlete, key, days) {
    var from = daysAgo(today(), (days || 14) - 1);
    var rows = (athlete.wellness || []).filter(function (w) { return w && w.date >= from && num(w[key]) !== null; });
    return average(rows.map(function (w) { return w[key]; }));
  }

  function bloodValue(athlete, key) {
    var panels = (athlete.bloodPanels || []).slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    for (var i = panels.length - 1; i >= 0; i -= 1) {
      var found = (panels[i].values || []).find(function (v) { return v && v.key === key; });
      if (found) return num(found.value);
    }
    return null;
  }

  /* Tutti i valori grezzi, per il preset richiesto. `offset` = 0 prende
     l'ultimo dato, 1 il precedente dove ha senso (misure e test). */
  function valuesFor(athlete, preset, offset) {
    var step = offset ? 1 : 0;
    var metrics = athlete.metrics || [];
    var metric = function (key) {
      var pair = metricPair(metrics, key);
      return step ? pair.previous : pair.current;
    };
    var bia = step ? previousTest(athlete, 'bia') : latestTest(athlete, 'bia');
    var endurance = step ? previousTest(athlete, 'endurance') : latestTest(athlete, 'endurance');
    var lactate = null;
    if (endurance && window.FCPhysio && P.lactateAnalysis && Array.isArray(endurance.steps)) {
      try { lactate = P.lactateAnalysis(endurance.steps); } catch (e) { lactate = null; }
    }
    var diary = diaryAverages(athlete, 7);
    var checkin = checkinStats(athlete, 14);
    var weight = metric('weight') || num(athlete.weight);
    var leanMass = num(bia && bia.leanMass) || num(bia && bia.lean);
    var fatPct = num(bia && bia.fatPct) || num(athlete.bodyFat);

    if (preset === 'body') {
      return {
        weight: weight,
        fatPct: fatPct,
        leanMass: leanMass,
        hydration: diary.hydration,
        ffmi: leanMass && num(athlete.height) ? Math.round(leanMass / Math.pow(num(athlete.height) / 100, 2) * 10) / 10 : null,
        phase: num(bia && bia.phaseAngle) || num(bia && bia.phase)
      };
    }
    if (preset === 'health') {
      return {
        spo2: metric('spo2'),
        rhr: metric('rhr'),
        hrv: metric('hrv'),
        sleep: metric('sleep') || wellnessAverage(athlete, 'sleepHours', 14) || wellnessAverage(athlete, 'sleep', 14),
        ferritin: bloodValue(athlete, 'ferritin'),
        vitaminD: bloodValue(athlete, 'vitaminD')
      };
    }
    if (preset === 'nutrition') {
      return {
        adherence: checkin.adherence,
        protein: diary.protein,
        carbs: diary.carbs,
        hydration: diary.hydration,
        energy: checkin.energy
      };
    }
    return {
      vo2max: num(endurance && (endurance.vo2maxRel || endurance.vo2max)),
      threshold: thresholdOf(endurance, lactate),
      efficiency: num(endurance && endurance.efficiency),
      recovery: metric('rhr'),
      load: loadOf(athlete.activities),
      consistency: consistencyOf(athlete.activities)
    };
  }

  function athleteById(id) {
    return FC.model && FC.model.athleteById ? FC.model.athleteById(id) : null;
  }

  function availableOthers(currentId) {
    var s = X.state();
    return ((s && s.athletes) || []).filter(function (a) { return a && a.id !== currentId; });
  }

  function renderPane(athlete, options) {
    var opts = options || {};
    if (!athlete) return '<div class="empty-box">Nessun atleta selezionato.</div>';
    var presets = R.PRESETS.map(function (p) {
      return '<button class="tab-mini' + (view.preset === p.key ? ' on' : '') + '" data-radar-preset="' + p.key + '">' + esc(p.label) + '</button>';
    }).join('');
    var current = R.seriesFor(athlete.name, view.preset, valuesFor(athlete, view.preset, 0));

    var series = [current];
    var comparisonLabel = '';
    if (view.compare === 'precedente') {
      var previous = R.seriesFor('Precedente', view.preset, valuesFor(athlete, view.preset, 1), { color: 'var(--gold)', dashed: true });
      if (previous.filled) {
        series.push(previous);
        comparisonLabel = 'confronto con la misurazione precedente';
      }
    } else if (view.compare === 'atleta' && view.otherId) {
      var other = athleteById(view.otherId);
      if (other) {
        series.push(R.seriesFor(other.name, view.preset, valuesFor(other, view.preset, 0), { color: 'var(--gold)', dashed: true }));
        comparisonLabel = 'confronto con ' + other.name;
      }
    }

    var compareOptions = '<option value="nessuno"' + (view.compare === 'nessuno' ? ' selected' : '') + '>Nessun confronto</option>' +
      '<option value="precedente"' + (view.compare === 'precedente' ? ' selected' : '') + '>Misurazione precedente</option>' +
      (opts.canCompareAthletes
        ? '<option value="atleta"' + (view.compare === 'atleta' ? ' selected' : '') + '>Un altro atleta</option>'
        : '');
    var others = opts.canCompareAthletes
      ? '<label class="field radar-other" id="radarOtherRow"' + (view.compare === 'atleta' ? '' : ' hidden') + '><span>Altro atleta</span>' +
        '<select class="input" id="radarOther">' +
        '<option value="">Scegli atleta…</option>' +
        availableOthers(athlete.id).map(function (a) {
          return '<option value="' + esc(a.id) + '"' + (view.otherId === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>';
        }).join('') + '</select></label>'
      : '';

    var reading = R.reading(current).map(function (line) {
      return '<div class="health-meta">' + esc(line) + '</div>';
    }).join('');

    var missing = current.points.filter(function (p) { return p.score === null; });
    var sources = missing.length
      ? '<p class="hint health-note">Senza dati: ' + esc(missing.map(function (p) { return p.label; }).join(', ')) +
        '. ' + esc(hintFor(view.preset)) + '</p>'
      : '';

    return '<section class="card health-card radar-card"><div class="card-head"><div><h2>Profilo a radar</h2>' +
        '<div class="hint">' + esc(R.PRESETS.filter(function (p) { return p.key === view.preset; }).map(function (p) { return p.hint; })[0] || '') +
        (comparisonLabel ? ' · ' + esc(comparisonLabel) : '') + '</div></div>' +
        '<span class="chip">' + (current.average === null ? 'dati parziali' : current.average + '/100') + '</span>' +
      '</div>' +
      '<div class="tabs radar-tabs">' + presets + '</div>' +
      '<div class="health-form-grid radar-tools">' +
        '<label class="field"><span>Confronto</span>' +
          '<select class="input" id="radarCompare">' + compareOptions + '</select></label>' +
        others +
      '</div>' +
      '<div class="chart-body">' + R.radarChart({ series: series, label: 'Profilo di ' + athlete.name }) + '</div>' +
      (reading ? '<div class="health-list radar-reading">' + reading + '</div>' : '') +
      sources +
    '</section>';
  }

  function hintFor(preset) {
    if (preset === 'health') return 'Servono misure biometriche, sonno dalle integrazioni o esami del sangue.';
    if (preset === 'body') return 'Servono misurazioni di peso e una bioimpedenziometria.';
    if (preset === 'nutrition') return 'Servono diario alimentare e check-in degli ultimi giorni.';
    return 'Servono un test di endurance, la FC a riposo e qualche attività sincronizzata.';
  }

  /* ---------------- integrazione con le viste esistenti ---------------- */

  /* Coach: una linguetta dedicata nella scheda atleta. */
  function coachPane(athlete) {
    return renderPane(athlete, { canCompareAthletes: true });
  }

  /* Atleta: una scheda dentro Salute, senza confronto con altri atleti. */
  function athleteCard(athlete) {
    return renderPane(athlete, { canCompareAthletes: false });
  }

  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;
    var preset = t.closest('[data-radar-preset]');
    if (preset) {
      view.preset = preset.getAttribute('data-radar-preset');
      X.render();
      FC.util.render();
    }
  });

  document.addEventListener('change', function (event) {
    var t = event.target;
    if (!t || !t.id) return;
    if (t.id === 'radarCompare') {
      view.compare = t.value;
      X.render();
      FC.util.render();
      return;
    }
    if (t.id === 'radarOther') {
      view.otherId = t.value;
      X.render();
      FC.util.render();
    }
  });

  window.FCRadarView = {
    coachPane: coachPane,
    athleteCard: athleteCard,
    valuesFor: valuesFor,
    render: renderPane
  };
})();
