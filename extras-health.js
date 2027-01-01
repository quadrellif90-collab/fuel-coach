/* Fuel Coach — valutazioni fisiologiche e grafici.
   Bioimpedenziometria (BIA) e test di endurance (lattato, VO2max, soglie)
   accanto ai dati di check-in e alle attività sincronizzate: panoramica,
   grafici con interpolazione e lettura pratica dei risultati.
   Serve al coach (può inserire le valutazioni) e all'atleta (le consulta). */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var P = window.FCPhysio;
  if (!FC || !X || !P) return;

  var esc = X.esc;
  var api = FC.util.api;
  var state = X.state;
  var athleteById = FC.model.athleteById;
  var range = { days: 180 };

  /* ---------------- dati ---------------- */

  function checkinsOf(a) {
    return (a.log || []).filter(function (l) { return l && l.date; })
      .slice()
      .sort(function (x, y) { return String(x.date).localeCompare(String(y.date)); });
  }

  function recent(points, days) {
    if (!points || !points.length) return points || [];
    var last = points[points.length - 1].x;
    return points.filter(function (p) { return p.x >= last - (days || range.days); });
  }

  function deltaText(current, previous, unit, digits) {
    if (current == null || previous == null) return '';
    var diff = Number(current) - Number(previous);
    if (!isFinite(diff) || Math.abs(diff) < 0.05) return '';
    var rounded = Math.round(diff * Math.pow(10, digits == null ? 1 : digits)) / Math.pow(10, digits == null ? 1 : digits);
    var sign = rounded > 0 ? '+' : '';
    return (sign + String(rounded).replace('.', ',')) + (unit || '');
  }

  function kpi(label, value, unit, note) {
    return '<div class="kpi"><span>' + esc(label) + '</span><b>' + esc(value == null || value === '' ? '—' : value) +
      (unit && value != null && value !== '' ? ' <em>' + esc(unit) + '</em>' : '') + '</b>' +
      (note ? '<em>' + esc(note) + '</em>' : '') + '</div>';
  }

  function latestLactateTest(tests) {
    var list = (tests || []).filter(function (t) { return t && t.steps && t.steps.length >= 2; });
    return list.length ? list[list.length - 1] : null;
  }

  /* ---------------- grafici ---------------- */

  function weightChart(a) {
    var series = P.panelSeries(a, checkinsOf(a));
    var weight = recent(series.weight);
    var fat = recent(series.fat);
    var list = [];
    if (weight.length) {
      list.push({ name: 'Peso', color: 'var(--accent)', points: weight, area: true, trend: true, project: 30 });
    }
    if (fat.length >= 2) {
      list.push({ name: 'Massa grassa', color: 'var(--gold)', points: fat });
    }
    if (!list.length) return '<div class="chart-empty">Servono almeno due pesate (check-in o BIA) per disegnare l’andamento.</div>';
    var trend = P.trend(weight);
    var now = weight.length ? weight[weight.length - 1].y : null;
    var projected = trend && weight.length >= 2 ? Math.round(trend.at(weight[weight.length - 1].x + 30) * 10) / 10 : null;
    return P.lineChart({ series: list, height: 210, label: 'Andamento di peso e massa grassa' }) +
      '<div class="chart-legend">' +
        '<span><i class="legend-accent"></i>Peso (kg)</span>' +
        (fat.length ? '<span><i class="legend-gold"></i>Massa grassa (BIA, %)</span>' : '') +
        (trend ? '<span>linea tratteggiata: tendenza' + (projected != null ? ' (tra 30 giorni ≈ ' + String(projected).replace('.', ',') + ' kg)' : '') + '</span>' : '') +
      '</div>' +
      (now != null ? '' : '');
  }

  function compositionChart(a) {
    var tests = P.bodyComposition(a);
    if (tests.length < 1) return '<div class="chart-empty">Nessuna bioimpedenziometria registrata.</div>';
    var rows = tests.slice(-6);
    var parts = rows.map(function (t) {
      var fat = Number(t.fatMass) || (t.weight && t.fatPct ? t.weight * t.fatPct / 100 : 0);
      var lean = Number(t.leanMass) || (t.weight && fat ? t.weight - fat : 0);
      return { date: t.date, fat: Math.round(fat * 10) / 10, lean: Math.round(lean * 10) / 10 };
    });
    var max = Math.max.apply(null, parts.map(function (r) { return r.fat + r.lean; }).concat([1]));
    var width = 640;
    var height = 150;
    var pad = { l: 40, r: 10, t: 10, b: 22 };
    var slot = (width - pad.l - pad.r) / parts.length;
    var barW = Math.min(46, slot * 0.55);
    var out = ['<svg class="chart" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="xMidYMid meet">'];
    parts.forEach(function (row, i) {
      var x = pad.l + slot * i + (slot - barW) / 2;
      var leanH = (row.lean / max) * (height - pad.t - pad.b);
      var fatH = (row.fat / max) * (height - pad.t - pad.b);
      var base = height - pad.b;
      out.push('<rect x="' + x.toFixed(1) + '" y="' + (base - leanH).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + leanH.toFixed(1) + '" rx="3" class="chart-bar-lean"></rect>');
      out.push('<rect x="' + x.toFixed(1) + '" y="' + (base - leanH - fatH).toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + fatH.toFixed(1) + '" rx="3" class="chart-bar-fat"></rect>');
      out.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (height - 7) + '" class="chart-label" text-anchor="middle">' + esc(String(row.date).slice(5).replace('-', '/')) + '</text>');
      out.push('<text x="' + (x + barW / 2).toFixed(1) + '" y="' + (base - leanH - fatH - 4).toFixed(1) + '" class="chart-label" text-anchor="middle">' + String(Math.round(row.fat + row.lean)).replace('.', ',') + ' kg</text>');
    });
    out.push('</svg>');
    return out.join('') + '<div class="chart-legend"><span><i class="legend-accent"></i>Massa magra</span>' +
      '<span><i class="legend-gold"></i>Massa grassa</span></div>';
  }

  function performanceChart(a) {
    var tests = P.enduranceTests(a);
    var vo2 = recent(P.series(tests, 'date', 'vo2max'));
    var threshold = recent(P.series(tests, 'date', 'ftp'));
    var mapSeries = recent(P.series(tests, 'date', 'map'));
    var list = [];
    if (vo2.length) list.push({ name: 'VO2max', color: 'var(--accent)', points: vo2, trend: true });
    if (threshold.length) list.push({ name: 'FTP', color: 'var(--gold)', points: threshold });
    if (mapSeries.length) list.push({ name: 'MAP', color: 'var(--muted)', points: mapSeries, dashed: true });
    if (!list.length) return '<div class="chart-empty">Nessun test di endurance con VO2max o soglia.</div>';
    return P.lineChart({ series: list, height: 190, label: 'Profilo fisiologico' }) +
      '<div class="chart-legend">' + (vo2.length ? '<span><i class="legend-accent"></i>VO2max (ml/kg/min)</span>' : '') +
      (threshold.length ? '<span><i class="legend-gold"></i>FTP (W)</span>' : '') +
      (mapSeries.length ? '<span><i class="legend-muted"></i>MAP (W)</span>' : '') + '</div>';
  }

  function wellnessChart(a) {
    var logs = checkinsOf(a);
    var rhr = recent(P.series(logs.filter(function (l) { return l.restingHr; }), 'date', 'restingHr'));
    var hrv = recent(P.series(logs.filter(function (l) { return l.hrv; }), 'date', 'hrv'));
    var sleep = recent(P.series(logs.filter(function (l) { return l.sleepHours; }), 'date', 'sleepHours'));
    var list = [];
    if (rhr.length) list.push({ name: 'FC riposo', color: 'var(--accent)', points: rhr, trend: true });
    if (hrv.length) list.push({ name: 'HRV', color: 'var(--ok)', points: hrv });
    if (!list.length && sleep.length) list.push({ name: 'Sonno', color: 'var(--gold)', points: sleep });
    if (!list.length) return '<div class="chart-empty">Nessun dato di recupero: i check-in con FC a riposo e HRV li alimentano.</div>';
    return P.lineChart({ series: list, height: 170, label: 'Recupero' }) +
      '<div class="chart-legend">' +
      (rhr.length ? '<span><i class="legend-accent"></i>FC a riposo (bpm)</span>' : '') +
      (hrv.length ? '<span><i class="legend-ok"></i>HRV (ms)</span>' : '') +
      (!rhr.length && !hrv.length ? '<span><i class="legend-gold"></i>Sonno (h)</span>' : '') + '</div>';
  }

  /* ---------------- lettura dei risultati ---------------- */

  function insights(a) {
    var notes = [];
    var logs = checkinsOf(a);
    var series = P.panelSeries(a, logs);
    var weight = series.weight;
    var goal = a.weightGoal;

    if (weight.length >= 4) {
      var trend = P.trend(weight.slice(-28));
      if (trend) {
        var weekly = Math.round(trend.slope * 7 * 100) / 100;
        if (Math.abs(weekly) >= 0.1) {
          notes.push('Peso: ' + (weekly > 0 ? '+' : '') + String(weekly).replace('.', ',') + ' kg a settimana nelle ultime quattro settimane' +
            (goal ? ' (obiettivo ' + goal.target + ' kg)' : '') + '.');
        }
        if (goal && goal.target) {
          var lastWeight = weight[weight.length - 1].y;
          var weeks = Math.abs(weekly) > 0.05 ? Math.abs((lastWeight - goal.target) / weekly) : null;
          if (weeks && weeks < 60) notes.push('Al ritmo attuale l’obiettivo sarebbe a circa ' + Math.round(weeks) + ' settimane.');
        }
      }
    }

    var bia = P.bodyComposition(a);
    if (bia.length >= 2) {
      var first = bia[0];
      var last = bia[bia.length - 1];
      if (first.leanMass && last.leanMass) {
        var leanDiff = Math.round((last.leanMass - first.leanMass) * 10) / 10;
        if (Math.abs(leanDiff) >= 0.3) {
          notes.push('Massa magra ' + (leanDiff > 0 ? 'in aumento di ' : 'in calo di ') + String(Math.abs(leanDiff)).replace('.', ',') + ' kg dalla prima BIA del ' + String(first.date).slice(0, 10) + '.');
        }
      }
      if (last.phaseAngle && Number(last.phaseAngle) < 5) {
        notes.push('Angolo di fase ' + String(last.phaseAngle).replace('.', ',') + '°: valore basso, utile controllare idratazione e stato nutrizionale.');
      }
      if (last.ecwTbw && Number(last.ecwTbw) > 0.4) {
        notes.push('Rapporto ECW/TBW ' + String(last.ecwTbw).replace('.', ',') + ': possibile ritenzione idrica, verifica con il contesto.');
      }
    }

    var lastTests = P.enduranceTests(a);
    var lactate = latestLactateTest(lastTests);
    if (lactate) {
      var analysis = P.lactateAnalysis(lactate.steps);
      if (analysis.lt1) notes.push('LT1 a ' + analysis.lt1.load + ' ' + (analysis.lt1.unit || '') + (analysis.lt1.hr ? ' (' + analysis.lt1.hr + ' bpm)' : '') + ': limite del lavoro aerobico.');
      if (analysis.lt2) notes.push('LT2 a ' + analysis.lt2.load + ' ' + (analysis.lt2.unit || '') + (analysis.lt2.hr ? ' (' + analysis.lt2.hr + ' bpm)' : '') + ': soglia anaerobica, base per le zone.');
      var span = analysis.lt2 && analysis.lt1 && analysis.lt1.load ? Math.round((analysis.lt2.load / analysis.lt1.load) * 100 - 100) : null;
      if (span != null && span < 8) notes.push('Divario LT1-LT2 stretto (' + span + '%): soglia poco elastica, utile lavorare sulla resistenza in zona 2.');
    }

    var recentLogs = logs.slice(-7);
    var withSleep = recentLogs.filter(function (l) { return Number(l.sleepHours); });
    if (withSleep.length >= 3) {
      var avg = withSleep.reduce(function (s, l) { return s + Number(l.sleepHours); }, 0) / withSleep.length;
      if (avg < 6.5) notes.push('Sonno medio ' + String(Math.round(avg * 10) / 10).replace('.', ',') + ' h negli ultimi check-in: sotto la soglia utile al recupero.');
    }

    var rhrSeries = series.restingHr;
    if (rhrSeries.length >= 6) {
      var baseline = rhrSeries.slice(0, rhrSeries.length - 3).reduce(function (s, p) { return s + p.y; }, 0) / Math.max(1, rhrSeries.length - 3);
      var latestValue = rhrSeries[rhrSeries.length - 1].y;
      if (latestValue - baseline >= 5) {
        notes.push('FC a riposo ' + Math.round(latestValue - baseline) + ' bpm sopra la tua media: possibile stanchezza o inizio di infezione.');
      }
    }

    var activities = (a.activities || []).filter(function (act) { return act && act.date; });
    var volume = P.weeklyVolume(activities, 8);
    if (volume.length >= 3) {
      var lastWeek = volume[volume.length - 1].totalMinutes;
      var previous = volume.slice(0, -1).reduce(function (s, w) { return s + w.totalMinutes; }, 0) / Math.max(1, volume.length - 1);
      if (previous > 0 && lastWeek > previous * 1.5) {
        notes.push('Volume in crescita del ' + Math.round((lastWeek / previous - 1) * 100) + '% rispetto alla media: attenzione ai segnali di sovraccarico.');
      }
      if (previous > 0 && lastWeek < previous * 0.4) {
        notes.push('Settimana di scarico o interruzione: verifica con l’atleta prima di aumentare i carboidrati.');
      }
    }

    var fitness = P.fitnessFatigue(a.wellness, activities, 30); /* indicatori di carico, non diagnosi (D-11) */
    if (fitness.length) {
      var lastForm = fitness[fitness.length - 1];
      if (lastForm.form < -20) notes.push('Forma (fitness − fatica) a ' + lastForm.form + ': carico acuto alto, meglio non aggiungere intensità.');
      else if (lastForm.form > 15) notes.push('Forma a +' + lastForm.form + ': atleta fresco, buon momento per una gara o un test.');
    }

    notes.push('Indicatori di carico e recupero (forma, HRV, prontezza): non sono una diagnosi.');
    if (!notes.length) notes.push('Dati sufficienti non ancora raccolti: registra check-in, una BIA o un test per vedere la lettura automatica.');
    return notes;
  }

  /* ---------------- pannello consultabile ---------------- */

  function summaryKpis(a) {
    var bia = P.bodyComposition(a);
    var lastBia = P.latest(bia);
    var beforeBia = bia.length >= 2 ? bia[bia.length - 2] : null;
    var tests = P.enduranceTests(a);
    var lastTest = P.latest(tests);
    var logs = checkinsOf(a);
    var weightSeries = P.series(logs.filter(function (l) { return l.weight; }), 'date', 'weight');
    var currentWeight = a.weight || (weightSeries.length ? weightSeries[weightSeries.length - 1].y : null);

    var heightCm = Number(a.height) || null;
    var bmiValue = currentWeight && heightCm ? P.bmi(currentWeight, heightCm) : null;
    var leanMass = lastBia ? lastBia.leanMass : null;
    var ffmiValue = leanMass && heightCm ? P.ffmi(leanMass, heightCm) : null;
    var ftp = lastTest ? (lastTest.ftp || lastTest.thresholdPower) : null;
    var wattsKg = ftp && currentWeight ? P.wattsPerKg(ftp, currentWeight) : null;

    var top = '<div class="kpipanel">' +
      kpi('Peso', currentWeight, 'kg', deltaText(currentWeight, weightSeries.length >= 2 ? weightSeries[0].y : null, ' kg')) +
      kpi('Massa grassa', lastBia && lastBia.fatPct, '%', deltaText(lastBia && lastBia.fatPct, beforeBia && beforeBia.fatPct, ' pt')) +
      kpi('Massa magra', leanMass, 'kg', deltaText(leanMass, beforeBia && beforeBia.leanMass, ' kg')) +
      kpi('BMI', bmiValue, '', 'calcolato da peso e altezza') +
      kpi('FFMI', ffmiValue, '', 'massa magra su altezza²') +
      kpi('VO2max', lastTest && (lastTest.vo2maxRel || lastTest.vo2max), 'ml/kg/min', lastTest ? String(lastTest.date).slice(0, 10) : '') +
      kpi('FTP', ftp, 'W', wattsKg ? String(wattsKg).replace('.', ',') + ' W/kg' : '') +
      kpi('FC soglia', lastTest && lastTest.thresholdHr, 'bpm', '') +
    '</div>';
    return top;
  }

  function tables(a) {
    var bia = P.bodyComposition(a).slice().reverse();
    var tests = P.enduranceTests(a).slice().reverse();
    var biaRows = bia.length ? '<div class="health-list">' + bia.slice(0, 12).map(function (t) {
      var values = [
        t.weight ? 'peso ' + t.weight + ' kg' : '',
        t.fatPct ? 'grassa ' + t.fatPct + '%' : '',
        t.leanMass ? 'magra ' + t.leanMass + ' kg' : '',
        t.bodyWater ? 'acqua ' + t.bodyWater + '%' : '',
        t.ecwTbw ? 'ECW/TBW ' + t.ecwTbw : '',
        t.phaseAngle ? 'angolo ' + t.phaseAngle + '°' : '',
        t.basalMetabolicRate ? 'MB ' + t.basalMetabolicRate : ''
      ].filter(Boolean).join(' · ');
      return '<div class="health-row"><div class="health-main"><b>' + esc(t.date) + '</b>' +
        '<div class="health-meta">' + esc(values || '—') + '</div></div></div>';
    }).join('') + '</div>' : '<div class="empty-box">Nessuna BIA registrata.</div>';

    var testRows = tests.length ? '<div class="health-list">' + tests.slice(0, 10).map(function (t) {
      var analysis = t.steps && t.steps.length >= 2 ? P.lactateAnalysis(t.steps) : null;
      var zones = analysis ? P.zones(analysis) : [];
      return '<div class="health-row"><div class="health-main"><b>' + esc(t.protocol || 'test') + ' · ' + esc(t.sport) + '</b>' +
        '<div class="health-meta">' + esc(t.date) + '</div>' +
        '<div class="health-meta">' +
          (t.vo2maxRel || t.vo2max ? 'VO2max ' + (t.vo2maxRel || t.vo2max) + ' ml/kg/min · ' : '') +
          (t.ftp ? 'FTP ' + t.ftp + ' W · ' : '') + (t.map ? 'MAP ' + t.map + ' W · ' : '') +
          (t.thresholdHr ? 'soglia ' + t.thresholdHr + ' bpm · ' : '') +
          (t.thresholdPace ? 'passo soglia ' + t.thresholdPace + ' · ' : '') +
          (t.vam ? 'VAM ' + t.vam + ' m/h · ' : '') + (t.note || '') + '</div>' +
        (analysis && analysis.lt1 ? '<div class="health-meta">LT1 ' + analysis.lt1.load + ' ' + (analysis.lt1.unit || '') +
          ' · LT2 ' + (analysis.lt2 ? analysis.lt2.load + ' ' + (analysis.lt2.unit || '') : 'n/d') +
          (analysis.dmax ? ' · Dmax ' + analysis.dmax.load : '') + '</div>' : '') +
        (zones.length ? '<div class="chan-pills">' + zones.map(function (z) {
          return '<span class="chan-pill">Z' + z.zone + ' ' + esc(z.label) + (z.upTo ? ' ≤ ' + z.upTo + ' ' + esc(z.unit || '') : '') + '</span>';
        }).join('') + '</div>' : '') +
        (analysis ? '<div class="chart-body health-test-chart">' + P.lactateChart(analysis) + '</div>' : '') +
      '</div></div>';
    }).join('') + '</div>' : '<div class="empty-box">Nessun test di endurance registrato.</div>';

    return '<section class="card health-card"><div class="card-head"><h2>Bioimpedenziometria</h2><span class="hint">' + bia.length + ' misurazioni</span></div>' + biaRows + '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Test di endurance</h2><span class="hint">' + tests.length + ' test</span></div>' + testRows + '</section>';
  }

  function checkinTable(a) {
    var logs = checkinsOf(a).slice().reverse().slice(0, 20);
    if (!logs.length) return '<div class="empty-box">Nessun check-in registrato.</div>';
    return '<div class="health-list">' + logs.map(function (l) {
      var values = [
        l.weight ? 'peso ' + l.weight + ' kg' : '',
        l.energy ? 'energia ' + l.energy + '/5' : '',
        l.sleepHours != null ? 'sonno ' + l.sleepHours + ' h' : '',
        l.restingHr ? 'FC ' + l.restingHr : '',
        l.hrv ? 'HRV ' + l.hrv : '',
        l.adherence ? 'aderenza ' + l.adherence : '',
        l.note || ''
      ].filter(Boolean).join(' · ');
      return '<div class="health-row"><div class="health-main"><b>' + esc(l.date) +
        (l.author === 'atleta' ? '' : ' <span class="tag">coach</span>') + '</b>' +
        '<div class="health-meta">' + esc(values || '—') + '</div></div></div>';
    }).join('') + '</div>';
  }

  /* Vista comune: la usa il coach e la legge l'atleta. */
  function pane(a, canEdit) {
    var lastWeek = (a.activities || []).slice(0, 1)[0];
    var volume = P.weeklyVolume(a.activities, 4);
    return summaryKpis(a) +
      '<section class="card health-card"><div class="card-head"><h2>Peso e composizione</h2>' +
        (canEdit ? '<button class="btn sm" data-act="x-add-bia" data-id="' + esc(a.id) + '">+ BIA</button>' : '') + '</div>' +
        '<div class="chart-body">' + weightChart(a) + '</div>' +
        '<div class="chart-body health-chart">' + compositionChart(a) + '</div>' +
      '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Profilo fisiologico</h2>' +
        (canEdit ? '<div class="health-actions"><button class="btn sm" data-act="x-add-endurance" data-id="' + esc(a.id) + '">+ Test</button>' +
          '<button class="btn sm ghost" data-act="x-export-tests" data-id="' + esc(a.id) + '">Esporta</button></div>' : '') + '</div>' +
        '<div class="chart-body">' + performanceChart(a) + '</div>' +
        '<div class="chart-body health-chart">' + wellnessChart(a) + '</div>' +
        (volume.length ? '<p class="hint health-note">Volume ultima settimana: ' +
          (volume[volume.length - 1].totalMinutes || 0) + ' minuti · ' + (volume[volume.length - 1].totalKm || 0) + ' km' +
          (lastWeek ? ' · ultima attività ' + esc(String(lastWeek.date || '').slice(0, 10)) : '') + '</p>' : '') +
      '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Lettura dei dati</h2><span class="chip">automatica</span></div>' +
        '<ul class="hint health-points">' +
          insights(a).map(function (line) { return '<li>' + esc(line) + '</li>'; }).join('') +
        '</ul>' +
        '<p class="hint health-note">Le interpolazioni (LT1, LT2, Dmax, tendenze) sono calcolate sui dati inseriti: vanno lette accanto al contesto e non sostituiscono la valutazione clinica.</p>' +
      '</section>' +
      (canEdit ? tables(a) : '') +
      (canEdit ? '<section class="card health-card"><div class="card-head"><h2>Check-in</h2><span class="hint">' + checkinsOf(a).length + '</span></div>' +
        checkinTable(a) + '</section>' : '');
  }

  /* ---------------- controlli del coach ---------------- */

  function coachControls(a) {
    var role = FC.getRole ? FC.getRole() : '';
    var coachOnly = role === 'coach' || role === 'nutricoach' || role === 'admin';
    var dis = coachOnly ? '' : ' disabled';
    var wg = a.weightGoal;
    var cp = a.carbPeriodization || { enabled: false, method: 'moderate' };
    return '<div class="card"><div class="card-head"><h2>Obiettivo peso</h2>' +
        '<span class="hint" style="margin:0">solo il coach lo modifica</span></div>' +
      (wg ? '<div class="hint" style="margin-bottom:10px">Target <b>' + wg.target + ' kg</b>' +
        (wg.deadline ? ' entro il ' + esc(wg.deadline) : '') +
        (wg.dailyDeficit ? ' · deficit stimato ' + wg.dailyDeficit + ' kcal/giorno' : '') + '</div>' : '') +
      '<div class="row wrap" style="gap:8px">' +
        '<input class="input num"' + dis + ' id="wgTarget" type="number" min="30" max="150" step="0.1" placeholder="Peso target (kg)" style="max-width:150px" value="' + (wg ? wg.target : '') + '">' +
        '<input class="input"' + dis + ' id="wgDeadline" type="date" style="max-width:170px" value="' + (wg && wg.deadline ? esc(wg.deadline) : '') + '">' +
        '<button class="btn primary sm"' + dis + ' data-act="setWeightGoal" data-id="' + esc(a.id) + '">Salva</button>' +
        (wg ? '<button class="btn ghost sm danger" data-act="x-clear-weight-goal" data-id="' + esc(a.id) + '">Rimuovi</button>' : '') +
      '</div></div>' +

      '<div class="card"><div class="card-head"><h2>Periodizzazione carboidrati</h2>' +
        '<span class="hint" style="margin:0">' + (cp.enabled ? 'attiva' : 'disattivata') + '</span></div>' +
      '<div class="row wrap" style="gap:10px">' +
        '<label class="row" style="gap:6px"><input type="checkbox" id="cpEnabled"' + (cp.enabled ? ' checked' : '') + '> Attiva</label>' +
        '<select class="input" id="cpMethod" style="max-width:180px">' +
          '<option value="conservative"' + (cp.method === 'conservative' ? ' selected' : '') + '>Conservativo (3-4 g/kg)</option>' +
          '<option value="moderate"' + (cp.method === 'moderate' ? ' selected' : '') + '>Moderato (5-6 g/kg)</option>' +
          '<option value="aggressive"' + (cp.method === 'aggressive' ? ' selected' : '') + '>Aggressivo (7-8 g/kg)</option>' +
        '</select>' +
        '<button class="btn primary sm" data-act="setCarbPeriodization" data-id="' + esc(a.id) + '">Salva</button>' +
      '</div>' +
      '<p class="hint" style="margin-top:8px">Il fabbisogno di carboidrati cambia con il carico del giorno: la periodizzazione adatta le grammature giornaliere al tipo di allenamento.</p></div>';
  }

  /* ---------------- modali di inserimento ---------------- */

  function numberField(id, label, value, unit, step) {
    return '<label class="field"><span>' + esc(label) + (unit ? ' (' + esc(unit) + ')' : '') + '</span>' +
      '<input class="input num" id="' + id + '" type="number" step="' + (step || '0.1') + '" value="' + (value == null ? '' : esc(value)) + '"></label>';
  }

  function addBiaModal(athleteId) {
    var a = athleteById(athleteId);
    if (!a) return;
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">BIA</span><h2 style="margin-top:8px">Nuova bioimpedenziometria</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Inserisci i valori della bilancia, oppure incolla il testo del referto BIA (anche copiato dal PDF o da Drive) e premi «Leggi valori»: compila solo ciò che riconosce, controlla prima di salvare.</p>' +
      '<label class="field"><span>Testo referto BIA (facoltativo)</span><textarea class="input" id="biaPaste" rows="4" placeholder="Peso 73,2 kg · Massa grassa 12,5 % · Massa magra 64,1 kg · Acqua 58 %"></textarea></label>' +
      '<div class="row" style="justify-content:flex-end;margin:6px 0"><button class="btn sm" data-act="x-parse-bia">Leggi valori</button></div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Data</span><input class="input" id="biaDate" type="date" value="' + X.today() + '"></label>' +
        numberField('biaWeight', 'Peso', a.weight || '', 'kg') +
        numberField('biaFat', 'Massa grassa', a.bodyFat || '', '%') +
        numberField('biaLean', 'Massa magra', '', 'kg') +
        numberField('biaFatMass', 'Massa grassa assoluta', '', 'kg') +
        numberField('biaMuscle', 'Massa muscolare', '', 'kg') +
        numberField('biaWater', 'Acqua corporea', '', '%') +
        numberField('biaEcw', 'ECW/TBW', '', '', '0.01') +
        numberField('biaPhase', 'Angolo di fase', '', '°', '0.1') +
        numberField('biaBmr', 'Metabolismo basale', '', 'kcal', '1') +
      '</div>' +
      '<label class="field"><span>Nota</span><input class="input" id="biaNote" placeholder="digiuno, dopo allenamento, idratazione…"></label>' +
      '<div class="row" style="justify-content:flex-end;gap:8px;margin-top:6px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-save-bia" data-id="' + esc(athleteId) + '">Salva BIA</button></div>'
    );
  }

  function stepRow(index, step) {
    var value = step || {};
    return '<div class="row wrap" data-endurance-step="' + index + '" style="gap:6px">' +
      '<input class="input num" data-step-load type="number" step="5" placeholder="Carico" value="' + (value.load_fixed_speed == null ? '' : esc(value.load_fixed_speed)) + '" style="max-width:110px">' +
      '<input class="input num" data-step-hr type="number" placeholder="bpm" value="' + (value.hr == null ? '' : esc(value.hr)) + '" style="max-width:90px">' +
      '<input class="input num" data-step-lactate type="number" step="0.1" placeholder="mmol/L" value="' + (value.lactate == null ? '' : esc(value.lactate)) + '" style="max-width:100px">' +
      '<button class="btn ghost sm" data-act="x-remove-step">×</button>' +
    '</div>';
  }

  function addEnduranceModal(athleteId) {
    var a = athleteById(athleteId);
    if (!a) return;
    var sport = a.primarySport === 'corsa' ? 'corsa' : 'ciclismo';
    var steps = [1, 2, 3, 4, 5].map(function (i) { return stepRow(i); }).join('');
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Test</span><h2 style="margin-top:8px">Test di endurance</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Data</span><input class="input" id="endDate" type="date" value="' + X.today() + '"></label>' +
        '<label class="field"><span>Sport</span><select class="input" id="endSport">' +
          '<option value="ciclismo"' + (sport === 'ciclismo' ? ' selected' : '') + '>Ciclismo (W)</option>' +
          '<option value="corsa"' + (sport === 'corsa' ? ' selected' : '') + '>Corsa (km/h)</option>' +
          '<option value="altro"' + (sport === 'altro' ? ' selected' : '') + '>Altro</option></select></label>' +
        '<label class="field"><span>Tipo</span><select class="input" id="endProtocol">' +
          '<option value="lattato">Test del lattato</option><option value="vo2max">VO2max</option>' +
          '<option value="soglia">Soglia / FTP</option><option value="ftp">FTP / MAP</option><option value="altro">Altro</option></select></label>' +
        numberField('endVo2', 'VO2max assoluto', '', 'ml/min', '1') +
        numberField('endVo2Rel', 'VO2max relativo', '', 'ml/kg/min') +
        numberField('endMaxHr', 'FC massima', '', 'bpm', '1') +
        numberField('endThresholdHr', 'FC di soglia', '', 'bpm', '1') +
        numberField('endFtp', 'FTP', '', 'W', '1') +
        numberField('endMap', 'MAP', '', 'W', '1') +
        numberField('endThresholdPower', 'Potenza di soglia', '', 'W', '1') +
        numberField('endCp', 'Potenza critica', '', 'W', '1') +
        numberField('endVam', 'VAM', '', 'm/h', '10') +
        '<label class="field"><span>Passo di soglia</span><input class="input" id="endPace" placeholder="es. 4:10 /km"></label>' +
      '</div>' +
      '<h3 style="margin-top:6px">Passi del test (carico, FC, lattato)</h3>' +
      '<p class="hint">Servono almeno due passi con il lattato per calcolare LT1, LT2 e Dmax.</p>' +
      '<div id="endSteps" class="grid" style="gap:6px">' + steps + '</div>' +
      '<button class="btn ghost sm" data-act="x-add-step" style="margin-top:6px">+ passo</button>' +
      '<label class="field" style="margin-top:10px"><span>Nota</span><input class="input" id="endNote" placeholder="protocollo, condizioni, temperatura…"></label>' +
      '<div class="row" style="justify-content:flex-end;gap:8px">' +
        '<button class="btn" data-close>Annulla</button>' +
        '<button class="btn primary" data-act="x-save-endurance" data-id="' + esc(athleteId) + '">Salva test</button></div>'
    );
  }

  /* ---------------- azioni ---------------- */

  function readNumber(id) {
    var el = X.byId(id);
    if (!el || el.value === '') return null;
    var value = Number(el.value);
    return isFinite(value) ? value : null;
  }

  function saveBia(athleteId) {
    var payload = {
      kind: 'bia',
      athleteId: athleteId,
      date: (X.byId('biaDate') || {}).value || X.today(),
      weight: readNumber('biaWeight'),
      fatPct: readNumber('biaFat'),
      leanMass: readNumber('biaLean'),
      fatMass: readNumber('biaFatMass'),
      muscleMass: readNumber('biaMuscle'),
      bodyWater: readNumber('biaWater'),
      ecwTbw: readNumber('biaEcw'),
      phaseAngle: readNumber('biaPhase'),
      basalMetabolicRate: readNumber('biaBmr'),
      note: (X.byId('biaNote') || {}).value || ''
    };
    api('POST', '/api/athlete-tests', payload).then(function (r) {
      var a = athleteById(athleteId);
      if (a && Array.isArray(r.tests)) a.tests = r.tests;
      if (a && r.test && r.test.weight) a.weight = r.test.weight;
      FC.util.closeModal();
      X.render();
      X.toast('BIA registrata');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function saveEndurance(athleteId) {
    var steps = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-endurance-step]'), function (row) {
      var load = row.querySelector('[data-step-load]');
      var hr = row.querySelector('[data-step-hr]');
      var lactate = row.querySelector('[data-step-lactate]');
      if (!load || load.value === '' || !lactate || lactate.value === '') return;
      steps.push({
        load_fixed_speed: Number(load.value),
        hr: hr && hr.value !== '' ? Number(hr.value) : null,
        lactate: Number(lactate.value)
      });
    });
    var sport = (X.byId('endSport') || {}).value || 'ciclismo';
    var payload = {
      kind: 'endurance',
      athleteId: athleteId,
      date: (X.byId('endDate') || {}).value || X.today(),
      sport: sport,
      protocol: (X.byId('endProtocol') || {}).value || 'lattato',
      vo2max: readNumber('endVo2'),
      vo2maxRel: readNumber('endVo2Rel'),
      maxHr: readNumber('endMaxHr'),
      thresholdHr: readNumber('endThresholdHr'),
      ftp: readNumber('endFtp'),
      map: readNumber('endMap'),
      thresholdPower: readNumber('endThresholdPower'),
      cp: readNumber('endCp'),
      vam: readNumber('endVam'),
      thresholdPace: (X.byId('endPace') || {}).value || '',
      note: (X.byId('endNote') || {}).value || '',
      steps: steps
    };
    api('POST', '/api/athlete-tests', payload).then(function (r) {
      var a = athleteById(athleteId);
      if (a && Array.isArray(r.tests)) a.tests = r.tests;
      FC.util.closeModal();
      X.render();
      X.toast('Test registrato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  function clearWeightGoal(el) {
    var id = el.getAttribute('data-id');
    api('POST', '/api/weight-goal', { athleteId: id, clear: true }).then(function () {
      var a = athleteById(id);
      if (a) a.weightGoal = null;
      X.render();
      X.toast('Obiettivo rimosso');
    }).catch(function (error) { X.toast((error && error.message) || 'Non rimosso', true); });
  }

  function exportTests(el) {
    var a = athleteById(el.getAttribute('data-id'));
    if (!a) return;
    var payload = JSON.stringify({ athlete: a.name, exportedAt: new Date().toISOString(), tests: a.tests || [], checkins: checkinsOf(a) }, null, 1);
    var blob = new Blob([payload], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'valutazioni-' + String(a.name || 'atleta').toLowerCase().replace(/\s+/g, '-') + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    X.toast('Valutazioni esportate');
  }

  /* Legge i valori BIA da testo incollato (referto PDF/Drive): compila solo
     ciò che riconosce, l'utente controlla prima di salvare. */
  function parseBiaPaste() {
    var text = String((X.byId('biaPaste') || {}).value || '');
    if (!text.trim()) { X.toast('Incolla prima il testo del referto', true); return; }
    var fields = [
      ['biaWeight', /(?:peso|weight)\D{0,12}(\d+[.,]?\d*)/i],
      ['biaFat', /(?:massa grassa|grasso corporeo|body fat|fat %)\D{0,12}(\d+[.,]?\d*)\s*%/i],
      ['biaLean', /(?:massa magra|lean mass|ffm)\D{0,12}(\d+[.,]?\d*)/i],
      ['biaMuscle', /(?:massa muscolare|muscle mass|smm)\D{0,12}(\d+[.,]?\d*)/i],
      ['biaWater', /(?:acqua corporea|acqua totale|acqua|tbw)\D{0,12}(\d+[.,]?\d*)\s*%/i],
      ['biaPhase', /(?:angolo di fase|phase angle)\D{0,12}(\d+[.,]?\d*)/i],
      ['biaBmr', /(?:metabolismo basale|bmr)\D{0,12}(\d+[.,]?\d*)/i]
    ];
    var found = 0;
    fields.forEach(function (pair) {
      var m = text.match(pair[1]);
      var input = X.byId(pair[0]);
      if (m && input) { input.value = m[1].replace(',', '.'); found += 1; }
    });
    X.toast(found ? 'Letti ' + found + ' valori: controllali prima di salvare' : 'Nessun valore riconosciuto nel testo', !found);
  }

  function onAct(name, el) {
    if (name === 'x-add-bia') { addBiaModal(el.getAttribute('data-id')); return true; }
    if (name === 'x-add-endurance') { addEnduranceModal(el.getAttribute('data-id')); return true; }
    if (name === 'x-parse-bia') { parseBiaPaste(); return true; }
    if (name === 'x-save-bia') { saveBia(el.getAttribute('data-id')); return true; }
    if (name === 'x-save-endurance') { saveEndurance(el.getAttribute('data-id')); return true; }
    if (name === 'x-clear-weight-goal') { clearWeightGoal(el); return true; }
    if (name === 'x-export-tests') { exportTests(el); return true; }
    if (name === 'x-add-step') {
      var host = X.byId('endSteps');
      if (host) {
        var index = host.querySelectorAll('[data-endurance-step]').length + 1;
        host.insertAdjacentHTML('beforeend', stepRow(index));
      }
      return true;
    }
    if (name === 'x-remove-step') {
      var row = el.closest('[data-endurance-step]');
      if (row) row.remove();
      return true;
    }
    return false;
  }

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-act]');
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (String(name).indexOf('x-') !== 0) return;
    if (onAct(name, el)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  window.FCPhysiology = {
    coachPane: function (a) { return pane(a, true); },
    athletePane: function (a) { return pane(a, false); },
    coachControls: coachControls,
    insights: insights,
    addBiaModal: addBiaModal,
    addEnduranceModal: addEnduranceModal
  };

  window.FCThemeAdmin = {
    /* Riquadro dei tre colori nelle impostazioni dell'amministratore. */
    panel: function (theme, defaults) {
      var current = theme || (defaults || { cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' });
      var rows = [['cream', 'Fondo (carta)'], ['red', 'Blu PB (accento)'], ['charcoal', 'Nero PB (testo e pannello)']];
      return '<div class="card staff-subcard"><div class="card-head"><div><h2>Colori del sito</h2>' +
          '<div class="hint">Tre colori di base: tutte le altre tinte (sfondi, bordi, testi secondari, oro, avvisi) si ricavano da questi.</div></div>' +
          '<button class="btn sm ghost" data-act="x-theme-reset">Ripristina</button></div>' +
        '<div class="grid g3">' + rows.map(function (row) {
          return '<label class="field theme-field"><span>' + esc(row[1]) + '</span>' +
            '<input class="input" type="color" data-palette-key="' + row[0] + '" value="' + esc(current[row[0]] || '#000000') + '">' +
            '<input class="input" data-palette-hex="' + row[0] + '" value="' + esc(current[row[0]] || '') + '">' +
            '</label>';
        }).join('') + '</div>' +
        '<div class="swatches" id="themePreview">' +
          '<span class="swatch theme-swatch-bg">sfondo</span>' +
          '<span class="swatch theme-swatch-card">carta</span>' +
          '<span class="swatch theme-swatch-accent">accento</span>' +
          '<span class="swatch theme-swatch-panel">menu</span>' +
        '</div>' +
        '<div id="themeWarnings" class="hint theme-warnings"></div>' +
        '<div class="theme-actions">' +
          '<button class="btn primary" data-act="x-theme-save">Salva i colori</button>' +
          '<button class="btn ghost" data-act="x-theme-preview">Anteprima</button>' +
        '</div></div>';
    }
  };

  window.FCThemeAdmin.save = function (el) {
    void el;
    var theme = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-palette-key]'), function (input) {
      theme[input.getAttribute('data-palette-key')] = input.value;
    });
    api('POST', '/api/admin/settings', { settings: { theme: theme } }).then(function (r) {
      var s = state();
      if (s && r && r.settings) s.settings = { theme: r.settings.theme };
      if (s && s.settings && s.settings.theme && window.FCTheme) window.FCTheme.setPalette(s.settings.theme);
      X.render();
      X.toast('Colori aggiornati');
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvati', true); });
  };

  window.FCThemeAdmin.preview = function () {
    var theme = {};
    Array.prototype.forEach.call(document.querySelectorAll('[data-palette-key]'), function (input) {
      theme[input.getAttribute('data-palette-key')] = input.value;
    });
    if (window.FCTheme) {
      window.FCTheme.setPalette(theme);
      var warnings = window.FCTheme.warnings(theme);
      var host = X.byId('themeWarnings');
      if (host) host.innerHTML = warnings.length ? warnings.map(esc).join('<br>') : 'Contrasto ok.';
    }
  };

  window.FCThemeAdmin.reset = function () {
    var defaults = window.FCTheme ? window.FCTheme.DEFAULT_PALETTE : { cream: '#EEF3F5', red: '#0066B3', charcoal: '#001319' };
    Array.prototype.forEach.call(document.querySelectorAll('[data-palette-key]'), function (input) {
      var key = input.getAttribute('data-palette-key');
      input.value = defaults[key] || '#000000';
      var hex = document.querySelector('[data-palette-hex="' + key + '"]');
      if (hex) hex.value = defaults[key] || '';
    });
    window.FCThemeAdmin.preview();
  };

  document.addEventListener('change', function (e) {
    var input = e.target;
    if (!input || !input.hasAttribute) return;
    if (input.hasAttribute('data-palette-key') || input.hasAttribute('data-palette-hex')) {
      var key = input.getAttribute('data-palette-key') || input.getAttribute('data-palette-hex');
      var value = input.value;
      var color = document.querySelector('[data-palette-key="' + key + '"]');
      var text = document.querySelector('[data-palette-hex="' + key + '"]');
      if (input.hasAttribute('data-palette-hex')) {
        if (!/^#[0-9a-f]{6}$/i.test(value)) return;
        if (color) color.value = value;
      } else if (text) {
        text.value = value;
      }
      window.FCThemeAdmin.preview();
    }
  });

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-act]');
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (name === 'x-theme-save') { e.preventDefault(); window.FCThemeAdmin.save(); }
    else if (name === 'x-theme-preview') { e.preventDefault(); window.FCThemeAdmin.preview(); }
    else if (name === 'x-theme-reset') { e.preventDefault(); window.FCThemeAdmin.reset(); }
  }, true);
})();
