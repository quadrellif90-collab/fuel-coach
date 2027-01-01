/* Fuel Coach — scheda Salute: parametri biometrici con grafici, esami del
   sangue con intervalli di riferimento, visite mediche con allegati e
   infortuni. La stessa vista serve all'atleta (i suoi dati) e al coach (quelli
   dell'atleta aperto). */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var H = window.FCHealth;
  var B = window.FCBlood;
  var P = window.FCPhysio;
  var CY = window.FCCycle;
  if (!FC || !X || !H) { if (window.console) console.error('FCClinic non avviato: dipendenza mancante', { FC: !!FC, X: !!X, H: !!H }); return; }

  var esc = X.esc;
  var api = FC.util.api;
  var view = { tab: 'parametri', metric: 'weight', bodySite: 'waist', photoPick: [], clinicAthleteId: '' };
  var cache = { athleteId: '', data: null, at: 0, loading: false };
  var staff = { athleteId: '', data: null, at: 0, loading: false };
  var photoDraft = emptyPhotoDraft();
  var photoUrls = {};

  function emptyPhotoDraft() {
    return { athleteId: '', name: '', mime: '', data: '', busy: false };
  }

  function currentAthlete() {
    var me = FC.getMe ? FC.getMe() : null;
    if (FC.getRole && FC.getRole() === 'atleta') {
      var mine = FC.model.athleteById(me && me.athleteId);
      return mine || null;
    }
    return null;
  }

  function bucket(forStaff) { return forStaff ? staff : cache; }

  /* Carica una volta ogni mezzo minuto: le schede si ridisegnano spesso. */
  function ensureLoad(athleteId, forStaff, rerender) {
    var slot = bucket(forStaff);
    if (!athleteId) return;
    if (slot.loading) return;
    if (slot.athleteId === athleteId && (slot.data || slot.error) && Date.now() - slot.at < 30000) return;
    if (slot.athleteId !== athleteId) slot.data = null;
    slot.athleteId = athleteId;
    slot.error = '';
    slot.loading = true;
    api('GET', '/api/health/summary?athleteId=' + encodeURIComponent(athleteId)).then(function (data) {
      slot.athleteId = athleteId;
      slot.data = data;
      slot.at = Date.now();
      slot.loading = false;
      if (rerender) rerender();
    }).catch(function (error) {
      slot.loading = false;
      slot.error = (error && error.message) || 'dati non disponibili';
      slot.at = Date.now();
      if (rerender) rerender();
    });
  }

  function dataOf(athleteId, forStaff) {
    var slot = bucket(forStaff);
    return slot.athleteId === athleteId ? slot.data : null;
  }

  function flagChip(flag) {
    if (!flag || flag === 'ok') return '<span class="chan-pill on">nella norma</span>';
    var label = flag === 'critical' ? 'molto fuori' : (flag === 'high' ? 'alto' : 'basso');
    return '<span class="chan-pill flag-' + esc(flag) + '">' + esc(label) + '</span>';
  }

  /* ---------------- parametri ---------------- */
  /* La scadenza della visita si imposta nella scheda Visite: ripeterla in
     Panoramica evita che un controllo in scadenza resti nascosto in un tab. */
  function nextVisitRow(data) {
    var next = H.upcomingVisits(data.visits || [], X.today())[0];
    if (!next) {
      return '<p class="hint health-note">Nessun controllo medico programmato: si imposta dalla scheda Visite.</p>';
    }
    var v = next.visit || {};
    var days = Math.abs(next.days);
    var when = next.days > 0 ? 'tra ' + days + (days === 1 ? ' giorno' : ' giorni')
      : (next.days === 0 ? 'oggi' : 'scaduto da ' + days + (days === 1 ? ' giorno' : ' giorni'));
    return '<div class="health-row"><div class="health-main"><b>Prossimo controllo: ' + esc(v.nextDue) + ' · ' + esc(v.type || 'visita medica') + '</b>' +
      (v.doctor || v.place ? '<div class="health-meta">' + esc([v.doctor, v.place].filter(Boolean).join(' · ')) + '</div>' : '') +
      '<div class="health-meta">' + esc(when) + '</div></div>' +
      '<div class="health-chips"><span class="chan-pill ' + (next.days <= 30 ? 'flag-high' : 'on') + '">' +
        (next.days < 0 ? 'da rinnovare' : 'programmato') + '</span></div></div>';
  }

  function sourceMeta(metric) {
    if (!metric || !metric.source || metric.source === 'manuale') return '';
    var text = 'importato da ' + metric.source;
    var at = Number(metric.syncedAt) || 0;
    if (at > 0) {
      var when = new Date(at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
      text += ' · sincronizzato il ' + when;
    }
    return text;
  }

  function metricTile(key, row) {
    var metric = H.BY_KEY[key];
    if (!metric) return '';
    if (!row) {
      return '<div class="kpi"><span>' + esc(metric.label) + '</span><b>—</b><em>nessun dato</em></div>';
    }
    return '<div class="kpi"><span>' + esc(metric.label) + '</span><b>' +
      esc(String(row.value).replace('.', ',')) + (metric.unit ? ' <em>' + esc(metric.unit) + '</em>' : '') + '</b>' +
      '<em>' + esc(row.date) + (row.flag !== 'ok' ? ' · ' + esc(row.flag === 'critical' ? 'da controllare' : (row.flag === 'high' ? 'sopra il range' : 'sotto il range')) : '') + '</em></div>';
  }

  /* Prontezza sulla baseline personale: HRV, FC a riposo, sonno e check-in
     confrontati con gli ultimi 30 giorni dell'atleta. Ogni componente dice
     valore, media e giorni; i dati mancanti sono dichiarati e nessun valore
     viene inventato. Non è una diagnosi e non tocca piano né diario. */
  function readinessDetail(component) {
    if (!component) return '';
    if (component.status !== 'ok') return component.reason || '';
    if (component.key === 'checkin') {
      var bits = [];
      if (component.energy !== null) bits.push('energia ' + component.energy + '/5');
      if (component.soreness !== null) bits.push('dolori ' + component.soreness + '/5');
      return bits.join(' · ') + ' del ' + component.date;
    }
    var sign = component.deltaPct > 0 ? '+' : '';
    return 'valore ' + String(component.value).replace('.', ',') + ' ' + component.unit + ' del ' + component.date +
      ' · media ' + component.baselineDays + ' giorni ' + String(component.baseline).replace('.', ',') + ' ' + component.unit +
      ' · ' + sign + component.deltaPct + '%';
  }

  function readinessCard(a, metrics) {
    if (!H || typeof H.readiness !== 'function') return '';
    var result = H.readiness(metrics || [], (a && a.log) || [], { today: X.today() });
    var rows = result.components.map(function (c) {
      var pill = c.status === 'ok'
        ? '<span class="chan-pill ' + (c.score >= 65 ? 'on' : (c.score < 45 ? 'flag-high' : '')) + '">' + c.score + ' / 100</span>'
        : '<span class="chan-pill">manca</span>';
      return '<div class="health-row"><div class="health-main"><b>' + esc(c.label) + '</b>' +
        '<div class="health-meta">' + esc(readinessDetail(c)) + '</div></div>' +
        '<div class="health-chips">' + pill + '</div></div>';
    }).join('');
    return '<section class="card health-card" id="healthReadiness"><div class="card-head"><div><h2>Prontezza</h2>' +
        '<div class="hint">HRV, FC a riposo, sonno e check-in confrontati con gli ultimi ' + result.windowDays + ' giorni.</div></div>' +
        '<span class="chip">' + esc(result.ok ? result.band : 'dati insufficienti') + '</span></div>' +
      '<div class="health-row"><div class="health-main"><b>' + (result.ok ? result.score + ' / 100' : '—') + '</b>' +
        '<div class="health-meta">' + (result.ok ? 'indice di prontezza sulla tua media personale' : 'servono più dati per un indice') + '</div></div></div>' +
      '<div class="health-list">' + rows + '</div>' +
      '<p class="hint health-note">Indicatore di riferimento sul tuo storico: non è una diagnosi e non modifica piano né diario.</p></section>';
  }

  /* I check-in dell'atleta contengono già peso, FC a riposo e HRV: con almeno
     due giorni si può disegnare una tendenza senza aspettare le misurazioni
     cliniche del coach. `restingHr` è il nome usato dal check-in per la FC. */
  function checkinPoints(a, key) {
    var out = [];
    ((a && a.log) || []).forEach(function (entry) {
      if (!entry || !H.isDate(entry.date)) return;
      var raw = entry[key];
      if ((raw === undefined || raw === null || raw === '') && key === 'rhr') raw = entry.restingHr;
      if (raw === undefined || raw === null || raw === '') return;
      var value = Number(String(raw).replace(',', '.'));
      var ms = Date.parse(String(entry.date) + 'T00:00:00Z');
      if (!isFinite(value) || !isFinite(ms)) return;
      out.push({ x: Math.round(ms / 86400000), y: value, date: entry.date });
    });
    out.sort(function (p, q) { return p.x - q.x; });
    return out;
  }

  function metricChart(metrics, a) {
    var metric = H.BY_KEY[view.metric] || H.BY_KEY.weight;
    if (!P) return '<div class="chart-empty">Grafici non disponibili in questa versione.</div>';
    var clinical = H.series(metrics, metric.key);
    var checkins = checkinPoints(a, metric.key);
    /* Le due fonti si uniscono sempre, per data: la misurazione clinica prevale
       sulla stessa data, quindi nessun punto sparisce e nessun giorno si
       duplica (vale anche con una sola misurazione e più check-in). */
    var merged = H.mergeSeries(clinical, checkins);
    /* Ogni punto dice da dove viene: pieno = misurazione clinica del coach,
       cavo = check-in dell'atleta. Così anche una serie mista si legge a colpo
       d'occhio, senza spezzare l'andamento in due linee. */
    var points = merged.map(function (p) {
      var fromCheckin = p.source === 'check-in';
      return {
        x: p.x, y: p.y, date: p.date,
        hollow: fromCheckin,
        title: (p.date || '') + ' · ' + String(p.y).replace('.', ',') + ' ' + metric.unit +
          ' · ' + (fromCheckin ? 'check-in' : 'misurazione clinica')
      };
    });
    var clinicalCount = points.length - points.filter(function (p) { return p.hollow; }).length;
    var checkinCount = points.length - clinicalCount;
    var source = clinicalCount && checkinCount ? 'misto' : (checkinCount ? 'check-in' : 'clinico');
    var fromCheckins = source === 'check-in';
    if (points.length < 2) {
      return '<div class="chart-empty">Servono almeno due valori di ' + esc(metric.label.toLowerCase()) +
        ': due check-in o due misurazioni.</div>';
    }
    var average = H.movingAverage(points, 5);
    var series = [{ name: metric.label, color: 'var(--accent)', points: points, area: true, trend: true }];
    if (points.length >= 5) series.push({ name: 'Media 5', color: 'var(--gold)', points: average });
    var filled = '<i class="legend-accent"></i>';
    var ring = '<i class="legend-ring"></i>';
    return P.lineChart({ series: series, height: 220, label: 'Andamento di ' + metric.label }) +
      '<div class="chart-legend">' +
        '<span>' + (fromCheckins ? ring : filled) + esc(metric.label) + ' (' + esc(metric.unit) + ')' +
          (source === 'misto' ? ' · misurazione + check-in' : (fromCheckins ? ' · check-in' : '')) + '</span>' +
        (source === 'misto' ? '<span>' + filled + 'misurazione clinica (' + clinicalCount + ')</span>' : '') +
        (source === 'misto' ? '<span>' + ring + 'check-in (' + checkinCount + ')</span>' : '') +
        (points.length >= 5 ? '<span><i class="legend-gold"></i>media mobile a 5 valori</span>' : '') +
        (metric.low !== null ? '<span>range ' + metric.low + '–' + metric.high + ' ' + esc(metric.unit) + '</span>' : '') +
      '</div>' +
      (fromCheckins ? '<p class="hint health-note">Andamento dai check-in dell’atleta; una misurazione clinica lo sostituisce.</p>' : '') +
      (source === 'misto' ? '<p class="hint health-note">Punti pieni: misurazioni del coach. Punti cavi: check-in dell’atleta. Dove la data coincide vale la misurazione clinica.</p>' : '');
  }

  function fieldRow(label, name, options) {
    var opts = options || {};
    return '<label class="field"><span>' + esc(label) + '</span>' +
      '<input class="input' + (opts.num ? ' num' : '') + '" id="' + name + '" type="' + (opts.type || (opts.num ? 'number' : 'text')) + '"' +
      (opts.step ? ' step="' + opts.step + '"' : '') + (opts.value !== undefined ? ' value="' + esc(opts.value) + '"' : '') +
      (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '></label>';
  }

  /* Un elenco solo per misure, esami, visite e infortuni: una riga per voce,
     dalla più recente, con la data, il tipo e il dato che conta. Le azioni
     restano quelle di sempre (apri il referto, scarica l'allegato). */
  function healthHistoryCard(a, data) {
    var rows = [];
    (data.metrics || []).forEach(function (m) {
      var values = H.METRICS.map(function (metric) {
        var value = m[metric.key];
        if (value === undefined || value === null) return '';
        return metric.label.split(' ')[0] + ' ' + String(value).replace('.', ',');
      }).filter(Boolean).join(' · ');
      rows.push({
        date: m.date || '', kind: 'Misurazione', text: values || '—',
        meta: sourceMeta(m),
        action: '<button class="btn sm ghost danger" data-clinic-metric-del="' + esc(m.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>'
      });
    });
    (data.panels || []).forEach(function (p) {
      rows.push({
        date: p.date || '', kind: 'Esami',
        text: (p.values || []).length + (p.values && p.values.length === 1 ? ' esame' : ' esami') + (p.lab ? ' · ' + p.lab : ''),
        meta: '', action: '<button class="btn sm ghost" data-clinic-panel="' + esc(p.id) + '">Apri</button>'
      });
    });
    (data.visits || []).forEach(function (v) {
      rows.push({
        date: v.date || '', kind: 'Visita',
        text: v.type || 'visita medica',
        meta: [
          [v.doctor, v.place].filter(Boolean).join(' · '),
          v.nextDue ? 'prossimo controllo ' + v.nextDue : '',
          v.outcome ? v.outcome.slice(0, 140) : ''
        ].filter(Boolean).join(' · '),
        action: v.attachmentId ? '<button class="btn sm ghost" data-clinic-attachment="' + esc(v.attachmentId) + '">Allegato</button>' : ''
      });
    });
    (data.injuries || []).forEach(function (inj) {
      rows.push({
        date: inj.startDate || '', kind: 'Infortunio',
        text: [inj.region, inj.diagnosis].filter(Boolean).join(' · ') || 'infortunio',
        meta: [inj.returnDate ? 'ritorno ' + inj.returnDate : '', inj.treatment ? inj.treatment.slice(0, 140) : ''].filter(Boolean).join(' · '),
        action: ''
      });
    });
    (data.bodyMeasures || []).forEach(function (m) {
      rows.push({
        date: m.date || '', kind: 'Circonferenza',
        text: (m.label || m.site || 'circonferenza') + ' ' + formatBodyNumber(m.value) + ' ' + (m.unit || 'cm'),
        meta: '',
        action: '<button class="btn sm ghost danger" data-clinic-body-del="' + esc(m.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>'
      });
    });
    rows.sort(function (x, y) { return String(y.date || '').localeCompare(String(x.date || '')); });
    rows = rows.slice(0, 24);
    var body = rows.length ? '<div class="health-list">' + rows.map(function (row) {
      return '<div class="health-row"><div class="health-main"><b>' + esc(row.date) + ' · ' + esc(row.kind) + '</b>' +
        '<div class="health-meta">' + esc(row.text) + '</div>' +
        (row.meta ? '<div class="health-meta">' + esc(row.meta) + '</div>' : '') + '</div>' +
        (row.action ? '<div class="health-chips">' + row.action + '</div>' : '') + '</div>';
    }).join('') + '</div>' : '<div class="empty-box">Nessun dato di salute registrato: aggiungi una misurazione, un referto o una visita.</div>';
    return '<section class="card health-history"><div class="card-head"><div><h2>Elenco salute</h2>' +
      '<div class="hint">Misure, esami e visite in un elenco solo, dalla più recente.</div></div>' +
      '<span class="chip">' + rows.length + '</span></div>' + body + '</section>';
  }

  /* ---------------- circonferenze corporee ---------------- */
  /* Vita, fianchi, torace, braccio, coscia, polpaccio o una voce libera: si
     registrano valore, unità e data; trend e differenze sono solo numeri in
     cm, senza interpretazioni cliniche automatiche. */
  function formatBodyNumber(value) {
    var n = Number(value);
    if (!isFinite(n)) return '—';
    return String(Math.round(n * 10) / 10).replace('.', ',');
  }

  function formatBodyDiff(value) {
    if (value === null || value === undefined || !isFinite(Number(value))) return '—';
    var rounded = Math.round(Number(value) * 10) / 10;
    var text = String(Math.abs(rounded)).replace('.', ',');
    if (rounded > 0) return '+' + text;
    if (rounded < 0) return '−' + text;
    return '0';
  }

  function bodySiteList(measures) {
    var list = H.BODY_SITES.map(function (site) { return { key: site.key, label: site.label }; });
    (measures || []).forEach(function (m) {
      if (!m || !m.site) return;
      var known = list.some(function (site) { return site.key === m.site; });
      if (!known) list.push({ key: m.site, label: m.label || m.site });
    });
    return list;
  }

  function bodyTrendChart(trend) {
    if (!P) return '<div class="chart-empty">Grafici non disponibili in questa versione.</div>';
    if (!trend || trend.points.length < 2) return '';
    var points = trend.points.map(function (p) {
      return {
        x: H.dayNumber(p.date),
        y: p.cm,
        date: p.date,
        title: p.date + ' · ' + formatBodyNumber(p.value) + ' ' + p.unit + ' (' + formatBodyNumber(p.cm) + ' cm)'
      };
    }).filter(function (p) { return isFinite(p.x) && isFinite(p.y); });
    if (points.length < 2) return '';
    var series = [{ name: trend.label, color: 'var(--accent)', points: points, area: true, trend: true }];
    return '<div class="body-measure-chart">' +
      P.lineChart({ series: series, height: 200, label: 'Andamento di ' + trend.label }) +
      '<div class="chart-legend"><span><i class="legend-accent"></i>' + esc(trend.label) + ' (cm)</span></div>' +
    '</div>';
  }

  function bodyMeasuresSection(a, data) {
    var measures = H.sortedBodyMeasures(data.bodyMeasures || []);
    var sites = bodySiteList(measures);
    var chosen = view.bodySite;
    if (!sites.some(function (site) { return site.key === chosen; })) {
      chosen = measures.length ? measures[measures.length - 1].site : 'waist';
    }
    view.bodySite = chosen;
    var trend = H.bodyTrend(measures, chosen);
    var siteOptions = H.BODY_SITES.map(function (site) {
      return '<option value="' + esc(site.key) + '">' + esc(site.label) + '</option>';
    }).join('') + '<option value="custom">Altra circonferenza…</option>';
    var unitOptions = H.BODY_UNITS.map(function (unit) {
      return '<option value="' + esc(unit) + '">' + esc(unit) + '</option>';
    }).join('');
    var trendOptions = sites.map(function (site) {
      return '<option value="' + esc(site.key) + '"' + (site.key === chosen ? ' selected' : '') + '>' + esc(site.label) + '</option>';
    }).join('');
    var summary = '';
    if (!trend.points.length) {
      summary = '<div class="empty-box">Nessuna misura per ' + esc(trend.label || 'questa circonferenza') + ': registra la prima con data, valore e unità.</div>';
    } else if (trend.points.length === 1) {
      summary = '<p class="body-measure-summary"><b>' + esc(trend.label) + '</b> · ultima ' +
        esc(formatBodyNumber(trend.latest.value)) + ' ' + esc(trend.latest.unit) + ' del ' + esc(trend.latest.date) +
        ' · una sola misura: il trend e la differenza compaiono con almeno due misure.</p>';
    } else {
      summary = '<p class="body-measure-summary"><b>' + esc(trend.label) + '</b> · ultima ' +
        esc(formatBodyNumber(trend.latest.value)) + ' ' + esc(trend.latest.unit) + ' del ' + esc(trend.latest.date) +
        ' · <span class="body-measure-diff">differenza ' + esc(formatBodyDiff(trend.difference)) + ' cm</span> rispetto al ' + esc(trend.previous.date) +
        (trend.points.length > 2 ? ' · dalla prima ' + esc(formatBodyDiff(trend.change)) + ' cm' : '') + '</p>';
    }
    var rows = measures.slice().reverse().slice(0, 24).map(function (m) {
      var cmLine = (m.unit === 'in' && m.cm !== undefined && m.cm !== null) ? ' · ' + formatBodyNumber(m.cm) + ' cm' : '';
      return '<div class="health-row"><div class="health-main"><b>' + esc(m.date) + ' · ' + esc(m.label || m.site) + '</b>' +
        '<div class="health-meta">' + esc(formatBodyNumber(m.value)) + ' ' + esc(m.unit || 'cm') + esc(cmLine) + '</div></div>' +
        '<div class="health-chips"><button class="btn sm ghost danger" data-clinic-body-del="' + esc(m.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button></div></div>';
    }).join('');
    return '<section class="card health-card" id="clinicBodyMeasures"><div class="card-head"><div><h2>Misure corporee</h2>' +
        '<div class="hint">Circonferenze con data e unità (cm o in). Trend e differenza sono solo numeri in cm: nessuna interpretazione clinica automatica.</div></div>' +
        '<span class="chip">' + measures.length + ' in archivio</span></div>' +
      '<div class="health-form-grid">' +
        fieldRow('Data', 'clinicBodyDate', { type: 'date', value: X.today() }) +
        '<label class="field"><span>Circonferenza</span><select class="input" id="clinicBodySite">' + siteOptions + '</select></label>' +
        fieldRow('Valore', 'clinicBodyValue', { num: true, step: '0.1', placeholder: 'es. 82,0' }) +
        '<label class="field"><span>Unità</span><select class="input" id="clinicBodyUnit">' + unitOptions + '</select></label>' +
        fieldRow('Nome (se Altra circonferenza)', 'clinicBodyOther', { placeholder: 'es. Collo' }) +
      '</div>' +
      '<div class="health-actions-row"><button class="btn primary" data-clinic-body-save="1" data-athlete="' + esc(a.id) + '">Salva circonferenza</button></div>' +
      '<div class="health-form-row"><label class="field"><span>Circonferenza da vedere</span>' +
        '<select class="input" id="clinicBodyTrendSite" data-clinic-body-trend="1" aria-label="Circonferenza da mostrare">' + trendOptions + '</select></label></div>' +
      summary + bodyTrendChart(trend) +
      (rows ? '<div class="health-list">' + rows + '</div>' : '') +
    '</section>';
  }

  function saveBodyMeasure(element) {
    var site = readValue('clinicBodySite');
    var other = readValue('clinicBodyOther').trim();
    var payload = {
      athleteId: targetAthlete(element),
      date: readValue('clinicBodyDate'),
      site: site === 'custom' ? 'custom' : site,
      label: site === 'custom' ? other : '',
      value: readNumber('clinicBodyValue'),
      unit: readValue('clinicBodyUnit')
    };
    if (payload.value === null) { X.toast('Indica il valore della circonferenza', true); return; }
    api('POST', '/api/health/body-measures', payload).then(function (r) {
      if (r && r.measure && r.measure.site) view.bodySite = r.measure.site;
      X.toast('Circonferenza salvata');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function parametriSection(a, data, forStaff) {
    var summary = data.summary || {};
    var latest = summary.latest || {};
    var metrics = data.metrics || [];
    /* Un atleta che fa i check-in ha già peso, FC a riposo e HRV: mostrarli
       evita una Panoramica di soli trattini quando il coach non li ha
       ricopiati qui. Le due fonti restano separate e riconoscibili. */
    var lastCheckin = (!metrics.length && (a.log || []).filter(function (l) { return l && l.date; }).slice(-1)[0]) || null;
    var metricOptions = H.METRICS.map(function (m) {
      return '<option value="' + m.key + '"' + (view.metric === m.key ? ' selected' : '') + '>' + esc(m.label) + '</option>';
    }).join('');
    var rows = metrics.slice().reverse().slice(0, 12).map(function (m) {
      var values = H.METRICS.map(function (metric) {
        var value = m[metric.key];
        if (value === undefined || value === null) return '';
        return esc(metric.label.split(' ')[0]) + ' ' + String(value).replace('.', ',');
      }).filter(Boolean).join(' · ');
      var sourceLine = sourceMeta(m);
      return '<div class="health-row"><div class="health-main"><b>' + esc(m.date) + '</b>' +
        '<div class="health-meta">' + esc(values || '—') + '</div>' +
        (sourceLine ? '<div class="health-meta">' + esc(sourceLine) + '</div>' : '') +
        '</div><div class="health-chips"><button class="btn sm ghost danger" data-clinic-metric-del="' + esc(m.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button></div></div>';
    }).join('') || '<div class="empty-box">Nessuna misurazione registrata.</div>';

    var whoop = (data.sources && data.sources.whoop) || null;
    var whoopLine = '';
    if (whoop) {
      var whoopWhen = whoop.lastSync ? new Date(whoop.lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
      whoopLine = '<p class="hint health-note">WHOOP · ' + (whoop.connected ? 'collegato' : 'non collegato') +
        (whoopWhen ? ' · ultima sincronizzazione ' + esc(whoopWhen) : '') +
        (whoop.needsReauth ? ' · da riautorizzare' : '') +
        (whoop.error ? ' · ' + esc(whoop.error) : '') + '</p>';
    }
    var ohs = (data.sources && data.sources.openhealthsync) || null;
    var ohsLine = '';
    if (ohs) {
      var ohsWhen = ohs.lastSync ? new Date(ohs.lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
      ohsLine = '<p class="hint health-note">Open Health Sync · ' + (ohs.connected ? 'collegato' : 'non collegato') +
        (ohsWhen ? ' · ultima sincronizzazione ' + esc(ohsWhen) : '') +
        (ohs.error ? ' · ' + esc(ohs.error) : '') + '</p>';
    }
    var garmin = (data.sources && data.sources.garmin) || null;
    var garminLine = '';
    if (garmin) {
      var garminWhen = garmin.lastSync ? new Date(garmin.lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
      garminLine = '<p class="hint health-note">Garmin Connect · ' + (garmin.connected ? 'collegato' : 'non collegato') +
        (garminWhen ? ' · ultima sincronizzazione ' + esc(garminWhen) : '') +
        (garmin.needsReauth ? ' · da ricollegare' : '') +
        (garmin.error ? ' · ' + esc(garmin.error) : '') + '</p>';
    }
    var cycle = data.menstrualCycle || null;
    var hasCycle = !!(cycle && (cycle.lastPeriodStart || cycle.phase ||
      (cycle.cycleDay !== null && cycle.cycleDay !== undefined) ||
      (Array.isArray(cycle.cycles) && cycle.cycles.length)));
    var cycleLine = '<p class="hint health-note">Ciclo mestruale · nessun dato</p>';
    if (hasCycle) {
      var cycleBits = [];
      if (cycle.lastPeriodStart) cycleBits.push('ultimo inizio ' + cycle.lastPeriodStart);
      if (cycle.periodLength) cycleBits.push('mestruazioni ' + cycle.periodLength + ' giorni');
      if (cycle.cycleLength) cycleBits.push('ciclo ' + cycle.cycleLength + ' giorni');
      if (cycle.cycleDay !== null && cycle.cycleDay !== undefined) cycleBits.push('giorno ' + cycle.cycleDay);
      if (cycle.phase) cycleBits.push(cycle.phase);
      var cycleWhen = Number(cycle.syncedAt) ? new Date(Number(cycle.syncedAt)).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
      cycleLine = '<p class="hint health-note">Ciclo mestruale · ' + esc(cycleBits.join(' · ')) +
        (cycle.source ? ' · fonte ' + esc(cycle.source) : '') +
        (cycleWhen ? ' · sincronizzato il ' + esc(cycleWhen) : '') + '</p>';
    }
    var diaryCycle = data.cycleSummary || null;
    if (diaryCycle && diaryCycle.phase) {
      var diaryPred = diaryCycle.prediction || {};
      cycleLine = '<p class="hint health-note">Diario del ciclo · ' + esc(diaryCycle.phaseLabel) +
        ' · giorno ' + esc(String(diaryCycle.cycleDay)) +
        (diaryPred.nextPeriod ? ' · prossimo periodo ' + esc(diaryPred.nextPeriod) : '') + '</p>' +
        (hasCycle ? cycleLine : '');
    }

    return '<section class="card health-card"><div class="card-head"><h2>Panoramica</h2>' +
        ((summary.alerts || []).length ? '<span class="chan-pill flag-high">' + summary.alerts.length + ' valori da guardare</span>' : '<span class="chip">' + (metrics.length ? 'nessun valore fuori intervallo' : (lastCheckin ? 'dal check-in del ' + esc(lastCheckin.date) : 'nessuna misurazione')) + '</span>') +
      '</div>' +
      '<div class="health-kpis">' + H.METRICS.map(function (m) {
        if (latest[m.key]) return metricTile(m.key, latest[m.key]);
        /* Il check-in chiama la FC a riposo `restingHr`; le misurazioni `rhr`. */
        var fromCheckin = lastCheckin ? (lastCheckin[m.key] != null ? lastCheckin[m.key] : (m.key === 'rhr' ? lastCheckin.restingHr : null)) : null;
        if (fromCheckin === undefined || fromCheckin === null || fromCheckin === '') return metricTile(m.key, null);
        return '<div class="kpi"><span>' + esc(m.label) + '</span><b>' +
          esc(String(fromCheckin).replace('.', ',')) + ' <em>' + esc(m.unit) + '</em></b>' +
          '<em>check-in del ' + esc(lastCheckin.date) + '</em></div>';
      }).join('') + '</div>' +
      (lastCheckin && !metrics.length ? '<p class="hint health-note">Questi valori arrivano dai check-in dell’atleta. Una misurazione salvata qui li sostituisce nella panoramica e nell’andamento.</p>' : '') +
      ((summary.alerts || []).length ? '<p class="hint health-note">' + summary.alerts.map(function (x) {
        return esc(x.label) + ': ' + esc(String(x.value).replace('.', ',')) + ' (' + esc(x.date) + ')';
      }).join(' · ') + '</p>' : '') +
      whoopLine +
      ohsLine +
      garminLine +
      cycleLine +
      '<div class="health-next">' + nextVisitRow(data) + '</div>' +
    '</section>' +

    readinessCard(a, metrics) +

    healthHistoryCard(a, data) +

    bodyMeasuresSection(a, data) +

    '<section class="card health-card"><div class="card-head"><div><h2>Andamento</h2>' +
      '<div class="hint">Misure cliniche e check-in insieme, per data.</div></div>' +
      '<select class="input health-select" id="clinicMetric" data-clinic-metric="1" aria-label="Valore da mostrare">' + metricOptions + '</select>' +
    '</div>' + metricChart(metrics, a) + '</section>' +

    '<section class="card health-card"><div class="card-head"><h2>Nuova misurazione</h2></div>' +
      '<div class="health-form-grid">' +
        fieldRow('Data', 'clinicDate', { type: 'date', value: X.today() }) +
        fieldRow('Peso (kg)', 'clinicWeight', { num: true, step: '0.1', placeholder: 'es. 68,4' }) +
        fieldRow('FC a riposo (bpm)', 'clinicRhr', { num: true, placeholder: 'es. 48' }) +
        fieldRow('HRV (ms)', 'clinicHrv', { num: true, placeholder: 'es. 72' }) +
        fieldRow('Saturazione (%)', 'clinicSpo2', { num: true, placeholder: 'es. 98' }) +
        fieldRow('Temperatura (°C)', 'clinicTemp', { num: true, step: '0.1', placeholder: 'es. 36,4' }) +
        fieldRow('Pressione sistolica', 'clinicBpSys', { num: true, placeholder: 'es. 120' }) +
        fieldRow('Pressione diastolica', 'clinicBpDia', { num: true, placeholder: 'es. 80' }) +
        fieldRow('Sonno (ore)', 'clinicSleep', { num: true, step: '0.1', placeholder: 'es. 7,5' }) +
        fieldRow('Recupero (%)', 'clinicRecovery', { num: true, placeholder: 'es. 65' }) +
        fieldRow('Strain', 'clinicStrain', { num: true, step: '0.1', placeholder: 'es. 12,4' }) +
        fieldRow('Grasso corporeo (%)', 'clinicBodyFat', { num: true, step: '0.1', placeholder: 'es. 18,5' }) +
        fieldRow('Massa magra (kg)', 'clinicLeanMass', { num: true, step: '0.1', placeholder: 'es. 55,0' }) +
        fieldRow('Glicemia (mg/dL)', 'clinicGlucose', { num: true, placeholder: 'es. 92' }) +
        fieldRow('Body Battery', 'clinicBodyBattery', { num: true, placeholder: 'es. 72' }) +
        fieldRow('Stress', 'clinicStress', { num: true, placeholder: 'es. 35' }) +
        fieldRow('Idratazione (L)', 'clinicHydration', { num: true, step: '0.1', placeholder: 'es. 2,0' }) +
      '</div>' +
      '<div class="health-actions-row">' +
        '<button class="btn primary" data-clinic-metric-save="1" data-athlete="' + esc(a.id) + '">Salva misurazione</button>' +
        '<label class="btn ghost health-file">Importa da Apple Health / Health Connect' +
          '<input type="file" id="clinicImport" class="sr-only" accept=".xml,.csv,.txt" data-clinic-import="' + esc(a.id) + '">' +
        '</label>' +
      '</div>' +
      '<p class="hint health-note">Apple Health: Salute → icona profilo → Esporta tutti i dati sanitari, poi scegli il file <code>export.xml</code>. Health Connect / Google Fit: esporta in CSV con colonne tipo, data, valore. La PWA non può leggere HealthKit direttamente: è iOS a non consentirlo.</p>' +
      '<div id="clinicImportResult" class="hint" role="status"></div>' +
    '</section>' +

    '<section class="card health-card"><div class="card-head"><h2>Ultime misurazioni</h2><span class="hint">' + metrics.length + ' in archivio</span></div>' +
      (metrics.length ? '<div class="health-list">' + rows + '</div>' : rows) + '</section>';
  }

  /* ---------------- esami ---------------- */
  function esamiSection(a, data) {
    var panels = (data.panels || []).slice().reverse();
    var latest = data.latestPanel;
    var selectedId = view.panelId || (latest && latest.id);
    var selected = panels.find(function (p) { return p.id === selectedId; }) || latest;
    var valuesList = '';
    if (selected) {
      var evaluated = B.evaluate(selected, a.sex, a.age);
      valuesList = '<div class="health-list">' +
        evaluated.rows.map(function (row) {
          return '<div class="health-row"><div class="health-main"><b>' + esc(row.label) + '</b>' +
            '<div class="health-meta">' + esc(String(row.value).replace('.', ',')) + ' ' + esc(row.unit) +
            (row.low !== null ? ' · intervallo ' + esc(row.low + ' – ' + row.high) : '') + '</div></div>' +
            '<div class="health-chips">' + flagChip(row.flag) + '</div></div>';
        }).join('') + '</div>' +
        (selected.attachmentId ? '<div class="health-actions-row"><button class="btn sm ghost" data-clinic-attachment="' + esc(selected.attachmentId) + '">Apri il PDF</button></div>' : '');
    } else {
      valuesList = '<div class="empty-box">Nessun esame registrato: incolla i valori del referto qui sotto.</div>';
    }
    var history = panels.slice(0, 12).map(function (p) {
      return '<div class="health-row"><div class="health-main"><b>' + esc(p.date) + '</b>' +
        '<div class="health-meta">' + esc((p.values || []).length + ' esami') + (p.lab ? ' · ' + esc(p.lab) : '') + '</div></div>' +
        '<div class="health-actions">' +
          '<button class="btn sm ghost" data-clinic-panel="' + esc(p.id) + '">Apri</button>' +
          '<label class="btn sm ghost health-file">PDF<input type="file" accept="application/pdf" class="sr-only" data-clinic-upload="' + esc(p.id) + '" data-athlete="' + esc(a.id) + '"></label>' +
          '<button class="btn sm ghost danger" data-clinic-panel-del="' + esc(p.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>' +
        '</div></div>';
    }).join('') || '<div class="empty-box">Nessun referto.</div>';

    return '<section class="card health-card"><div class="card-head"><h2>Esami del sangue</h2>' +
        (selected ? '<span class="chip">' + esc(selected.date) + '</span>' : '') + '</div>' +
      valuesList + '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Nuovo referto</h2></div>' +
        '<div class="health-form-grid">' +
          fieldRow('Data del prelievo', 'clinicPanelDate', { type: 'date', value: X.today() }) +
          fieldRow('Laboratorio', 'clinicPanelLab', { placeholder: 'facoltativo' }) +
        '</div>' +
        '<label class="field health-field"><span>Incolla il referto (una riga per esame)</span>' +
          '<textarea class="input" id="clinicPanelText" rows="6" placeholder="Emoglobina 14,2 g/dL&#10;Ferritina 45 ng/mL"></textarea></label>' +
        '<div class="health-actions-row">' +
          '<button class="btn" data-clinic-parse="1">Leggi e mostra</button>' +
          '<button class="btn primary" data-clinic-panel-save="1" data-athlete="' + esc(a.id) + '">Salva referto</button>' +
        '</div>' +
        '<div id="clinicParsed" class="hint" role="status"></div>' +
        '<p class="hint health-note">Gli intervalli sono indicativi per un adulto che si allena; il referto del laboratorio resta il riferimento.</p>' +
      '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Storico referti</h2></div>' +
        (panels.length ? '<div class="health-list">' + history + '</div>' : history) + '</section>';
  }

  /* ---------------- visite ---------------- */
  function visiteSection(a, data) {
    var visits = (data.visits || []).slice().sort(function (x, y) { return String(y.date).localeCompare(String(x.date)); });
    var upcoming = H.upcomingVisits(visits, X.today());
    var rows = visits.map(function (v) {
      var days = v.nextDue ? H.daysUntil(v.nextDue, X.today()) : null;
      return '<div class="health-row"><div class="health-main"><b>' + esc(v.date) + ' · ' + esc(v.type) + '</b>' +
        (v.doctor || v.place ? '<div class="health-meta">' + esc([v.doctor, v.place].filter(Boolean).join(' · ')) + '</div>' : '') +
        (v.outcome ? '<div class="health-meta">' + esc(v.outcome.slice(0, 200)) + '</div>' : '') +
        (v.nextDue ? '<div class="health-meta">controllo entro ' + esc(v.nextDue) +
          (days !== null ? ' (' + (days >= 0 ? 'tra ' + days + ' giorni' : 'scaduto da ' + Math.abs(days) + ' giorni') + ')' : '') + '</div>' : '') +
        '</div><div class="health-actions">' +
          (v.attachmentId ? '<button class="btn sm ghost" data-clinic-attachment="' + esc(v.attachmentId) + '">Allegato</button>' : '<label class="btn sm ghost health-file">Allega<input type="file" accept="application/pdf,image/*" class="sr-only" data-clinic-upload="' + esc(v.id) + '" data-athlete="' + esc(a.id) + '"></label>') +
          '<button class="btn sm ghost danger" data-clinic-visit-del="' + esc(v.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>' +
        '</div></div>';
    }).join('') || '<div class="empty-box">Nessuna visita registrata.</div>';

    return '<section class="card health-card"><div class="card-head"><h2>Visite mediche</h2>' +
        (upcoming.length ? '<span class="chan-pill ' + (upcoming[0].days <= 30 ? 'flag-high' : 'on') + '">prossimo controllo tra ' + upcoming[0].days + ' giorni</span>' : '') +
      '</div>' + (visits.length ? '<div class="health-list">' + rows + '</div>' : rows) + '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Registra una visita</h2></div>' +
        '<div class="health-form-grid">' +
          fieldRow('Data', 'clinicVisitDate', { type: 'date', value: X.today() }) +
          fieldRow('Tipo di visita', 'clinicVisitType', { placeholder: 'es. Visita medico-sportiva' }) +
          fieldRow('Medico o struttura', 'clinicVisitDoctor', { placeholder: 'facoltativo' }) +
          fieldRow('Prossimo controllo', 'clinicVisitNext', { type: 'date' }) +
        '</div>' +
        '<label class="field health-field"><span>Esito</span><textarea class="input" id="clinicVisitOutcome" rows="3"></textarea></label>' +
        '<div class="health-actions-row"><button class="btn primary" data-clinic-visit-save="1" data-athlete="' + esc(a.id) + '">Salva visita</button></div>' +
      '</section>';
  }

  /* ---------------- infortuni ---------------- */
  function infortuniSection(a, data) {
    var injuries = (data.injuries || []).slice().reverse();
    var rows = injuries.map(function (inj) {
      var days = H.injuryDays(inj, X.today());
      return '<div class="health-row"><div class="health-main"><b>' + esc(inj.region) + ' · ' + esc(inj.diagnosis || 'infortunio') + '</b>' +
        '<div class="health-meta">dal ' + esc(inj.startDate) + (days !== null ? ' · ' + days + ' giorni' : '') +
        (inj.returnDate ? ' · ritorno ' + esc(inj.returnDate) : '') + '</div>' +
        (inj.treatment ? '<div class="health-meta">' + esc(inj.treatment.slice(0, 200)) + '</div>' : '') +
        '</div><div class="health-actions">' +
          '<select class="input health-select" data-clinic-injury-status="' + esc(inj.id) + '" data-athlete="' + esc(a.id) + '" aria-label="Stato dell’infortunio">' +
            H.INJURY_STATUS.map(function (s) { return '<option value="' + s + '"' + (inj.status === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') +
          '</select>' +
          '<button class="btn sm ghost danger" data-clinic-injury-del="' + esc(inj.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>' +
        '</div></div>';
    }).join('') || '<div class="empty-box">Nessun infortunio registrato.</div>';

    return '<section class="card health-card"><div class="card-head"><h2>Infortuni e riabilitazione</h2>' +
        '<span class="chip">' + H.activeInjuries(injuries).length + ' attivi</span></div>' +
        (injuries.length ? '<div class="health-list">' + rows + '</div>' : rows) + '</section>' +
      '<section class="card health-card"><div class="card-head"><h2>Segnala un infortunio</h2></div>' +
        '<div class="health-form-grid">' +
          fieldRow('Data di insorgenza', 'clinicInjDate', { type: 'date', value: X.today() }) +
          '<label class="field"><span>Distretto</span><select class="input" id="clinicInjRegion">' +
            H.REGIONS.map(function (r) { return '<option>' + esc(r) + '</option>'; }).join('') + '</select></label>' +
          fieldRow('Diagnosi', 'clinicInjDiagnosis', { placeholder: 'es. tendinopatia rotulea' }) +
          fieldRow('Ritorno all’attività', 'clinicInjReturn', { type: 'date' }) +
        '</div>' +
        '<label class="field health-field"><span>Trattamento</span><textarea class="input" id="clinicInjTreatment" rows="3"></textarea></label>' +
        '<div class="health-actions-row"><button class="btn primary" data-clinic-injury-save="1" data-athlete="' + esc(a.id) + '">Salva infortunio</button></div>' +
      '</section>';
  }

  /* ---------------- diario del ciclo ---------------- */
  /* Facoltativo, con consenso ai dati di salute: mestruazioni, sintomi e
     temperatura basale. Fase e previsione sono stime dichiarate dalle sole
     registrazioni; nessuna diagnosi e nessuna modifica automatica al piano. */
  function cycleEntryForm(a) {
    if (!CY) return '';
    var me = FC.getMe ? FC.getMe() : null;
    var needConsent = !!(me && me.healthConsent === false);
    var boxes = CY.SYMPTOMS.map(function (s) {
      return '<label class="food-compare-pick"><input type="checkbox" id="clinicCycleSymptom_' + esc(s.key) + '" data-clinic-cycle-symptom="' + esc(s.key) + '"><span>' + esc(s.label) + '</span></label>';
    }).join('');
    return '<section class="card health-card" id="clinicCycleForm"><div class="card-head"><div><h2>Registra una voce</h2>' +
        '<div class="hint">Facoltativo: mestruazioni, sintomi e temperatura basale. Nessuna diagnosi e nessuna modifica automatica al piano.</div></div></div>' +
      (needConsent ? '<div class="notice" role="status">Per registrare il diario del ciclo serve il consenso ai dati di salute. <button type="button" class="btn sm ghost" data-x-tab="profilo">Apri il Profilo</button></div>' : '') +
      '<div class="health-form-grid">' +
        fieldRow('Data', 'clinicCycleDate', { type: 'date', value: X.today() }) +
        fieldRow('Temperatura basale (°C)', 'clinicCycleTemp', { num: true, step: '0.1', placeholder: 'facoltativa, es. 36,6' }) +
      '</div>' +
      '<div class="health-actions-row"><label class="food-compare-pick"><input type="checkbox" id="clinicCyclePeriod"><span>Giorno di mestruazioni</span></label></div>' +
      '<div class="health-chips">' + boxes + '</div>' +
      '<div class="health-actions-row"><button type="button" class="btn primary" data-clinic-cycle-save="1" data-athlete="' + esc(a.id) + '">Salva voce</button></div>' +
      '<p class="hint health-note">Le voci si salvano per data: registrare di nuovo la stessa data la aggiorna. Dati sanitari con consenso dedicato, visibili a te e al tuo staff.</p>' +
    '</section>';
  }

  function cycleSection(a, data, forStaff) {
    if (!CY) return '<div class="empty-box">Diario del ciclo non disponibile.</div>';
    var diary = Array.isArray(data.cycleDiary) ? data.cycleDiary : [];
    var summary = data.cycleSummary || null;
    var forecast = '<p class="hint health-note">' + esc((summary && summary.disclaimer) || CY.DISCLAIMER) + '</p>';
    var phaseCard = '';
    if (!summary || !summary.hasPeriod) {
      phaseCard = '<section class="card health-card"><div class="card-head"><div><h2>Fase e previsione</h2>' +
          '<div class="hint">La fase e la previsione compaiono dopo aver registrato almeno un giorno di mestruazioni.</div></div></div>' +
        '<div class="empty-box">' + (summary && summary.hasData
          ? 'Nessun giorno di mestruazioni registrato: la fase non si può stimare.'
          : 'Nessuna voce nel diario del ciclo.') + '</div>' +
        '<p class="hint health-note">La fase non modifica il piano: allenamenti, carichi e diario restano quelli che hai impostato.</p>' +
        forecast + '</section>';
    } else {
      var pred = summary.prediction || {};
      var cycleNote = summary.cycleLengthEstimated
        ? 'durata del ciclo non ancora misurabile: stima predefinita di ' + summary.cycleLength + ' giorni'
        : 'durata media del ciclo ' + summary.cycleLength + ' giorni';
      var periodNote = summary.periodLengthEstimated
        ? 'durata delle mestruazioni non ancora misurabile: stima predefinita di ' + summary.periodLength + ' giorni'
        : 'durata media delle mestruazioni ' + summary.periodLength + ' giorni';
      var daysText = pred.daysToNextPeriod === 0 ? 'oggi' : (pred.daysToNextPeriod === 1 ? 'domani' : 'tra ' + pred.daysToNextPeriod + ' giorni');
      phaseCard = '<section class="card health-card"><div class="card-head"><div><h2>Fase e previsione</h2>' +
          '<div class="hint">Stima indicativa dalle registrazioni: nessuna diagnosi e nessun metodo contraccettivo.</div></div>' +
          '<span class="chip">' + esc(summary.phaseLabel) + '</span></div>' +
        '<div class="chart-summary">' +
          '<div class="kpi"><span>Fase</span><b>' + esc(summary.phaseLabel) + '</b><em>giorno ' + esc(String(summary.cycleDay)) + ' del ciclo</em></div>' +
          '<div class="kpi"><span>Prossimo periodo</span><b>' + esc(pred.nextPeriod || '—') + '</b><em>' + esc(daysText) + '</em></div>' +
          '<div class="kpi"><span>Finestra fertile indicativa</span><b>' + esc((pred.fertileFrom || '—') + ' – ' + (pred.fertileTo || '—')) + '</b><em>stima indicativa</em></div>' +
        '</div>' +
        '<p class="hint health-note">Ultimo inizio registrato: ' + esc(summary.lastPeriodStart || '—') + ' · ' + esc(cycleNote) + ' · ' + esc(periodNote) + '.</p>' +
        '<p class="hint health-note">La fase non modifica il piano: allenamenti, carichi e diario restano quelli che hai impostato.</p>' +
        forecast + '</section>';
    }

    var rows = diary.slice().reverse().map(function (row) {
      if (!row) return '';
      var symptoms = (Array.isArray(row.symptoms) ? row.symptoms : []).map(function (key) {
        return CY.symptomLabel(key) || key;
      }).filter(Boolean);
      var meta = [];
      if (symptoms.length) meta.push('<div class="health-meta">Sintomi: ' + esc(symptoms.join(', ')) + '</div>');
      if (row.temperature !== null && row.temperature !== undefined && row.temperature !== '') {
        meta.push('<div class="health-meta">Temperatura basale: ' + esc(String(row.temperature).replace('.', ',')) + ' °C</div>');
      }
      if (!row.period && !meta.length) meta.push('<div class="health-meta">Voce senza altri dati</div>');
      var chips = row.period ? '<span class="chan-pill on">Mestruazioni</span>' : '';
      if (!forStaff) {
        chips += '<button type="button" class="btn sm ghost danger" data-clinic-cycle-del="' + esc(row.id) + '" data-athlete="' + esc(a.id) + '">Elimina</button>';
      }
      return '<div class="health-row"><div class="health-main"><b>' + esc(row.date) + '</b>' +
        meta.join('') + '</div><div class="health-chips">' + chips + '</div></div>';
    }).join('');
    var entriesCard = '<section class="card health-card"><div class="card-head"><div><h2>Diario del ciclo</h2>' +
        '<div class="hint">' + (forStaff
          ? 'Sola lettura: il diario del ciclo lo registra l’atleta.'
          : 'Le tue registrazioni, dalla più recente. Puoi eliminare una voce in qualsiasi momento.') + '</div></div>' +
        '<span class="chip">' + diary.length + ' in archivio</span></div>' +
      (diary.length ? '<div class="health-list">' + rows + '</div>' : '<div class="empty-box">Nessuna voce nel diario del ciclo.</div>') +
    '</section>';

    return phaseCard + (forStaff ? '' : cycleEntryForm(a)) + entriesCard;
  }

  function cycleSymptomKeys() {
    if (!CY) return [];
    return CY.SYMPTOMS.map(function (s) { return s.key; }).filter(function (key) {
      var field = X.byId('clinicCycleSymptom_' + key);
      return !!(field && field.checked);
    });
  }

  function applyCycleDiary(response, athleteId) {
    if (!response || !Array.isArray(response.cycleDiary)) return;
    [cache, staff].forEach(function (slot) {
      if (slot && slot.athleteId === athleteId && slot.data) {
        slot.data.cycleDiary = response.cycleDiary;
        if (response.cycleSummary) slot.data.cycleSummary = response.cycleSummary;
        slot.at = Date.now();
      }
    });
    var athlete = null;
    try {
      athlete = FC.model && FC.model.athleteById ? FC.model.athleteById(athleteId) : null;
    } catch (e) { athlete = null; }
    if (athlete) {
      if (response.cycleDiary.length) athlete.cycleLog = response.cycleDiary;
      else delete athlete.cycleLog;
    }
  }

  function saveCycleEntry(element) {
    if (!CY) { X.toast('Diario del ciclo non disponibile', true); return; }
    var periodField = X.byId('clinicCyclePeriod');
    var rawTemp = readValue('clinicCycleTemp').trim();
    var payload = {
      athleteId: targetAthlete(element),
      date: readValue('clinicCycleDate'),
      period: !!(periodField && periodField.checked),
      symptoms: cycleSymptomKeys(),
      temperature: rawTemp === '' ? null : rawTemp
    };
    var cleaned = CY.cleanEntry(payload, X.today());
    if (cleaned.error) { X.toast(cleaned.error, true); return; }
    api('POST', '/api/health/cycle', {
      athleteId: payload.athleteId,
      date: cleaned.entry.date,
      period: cleaned.entry.period,
      symptoms: cleaned.entry.symptoms,
      temperature: cleaned.entry.temperature
    }).then(function (r) {
      applyCycleDiary(r, payload.athleteId);
      X.toast('Diario del ciclo salvato');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  function deleteCycleEntry(element) {
    var entryId = element && element.getAttribute ? element.getAttribute('data-clinic-cycle-del') : '';
    var athleteId = targetAthlete(element);
    if (!entryId || !athleteId) return;
    api('DELETE', '/api/health/cycle', { id: entryId, athleteId: athleteId }).then(function (r) {
      applyCycleDiary(r, athleteId);
      X.toast('Voce eliminata');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
  }

  /* ---------------- foto dei progressi ---------------- */
  /* Le foto sono allegati protetti con kind `progress-photo`, data e nota:
     il server le tiene nel bucket privato (o su disco) e le mostra solo
     all'atleta e al suo staff. Qui si disegna la timeline, il caricamento
     (solo atleta) e il confronto di due foto; niente modifica piano o diario. */
  function progressPhotoUploadCard(a) {
    var me = FC.getMe ? FC.getMe() : null;
    var needConsent = !!(me && me.healthConsent === false);
    return '<section class="card health-card" id="clinicPhotoUpload"><div class="card-head"><div><h2>Carica una foto dei progressi</h2>' +
        '<div class="hint">La foto è un dato di salute con consenso e un allegato protetto: la vedi tu e il tuo staff. La foto si riduce nel browser prima di partire.</div></div></div>' +
      (needConsent ? '<div class="notice" role="status">Per caricare una foto serve il consenso ai dati di salute. <button type="button" class="btn sm ghost" data-x-tab="profilo">Apri il Profilo</button></div>' : '') +
      '<div class="health-form-grid">' +
        fieldRow('Data della foto', 'clinicPhotoDate', { type: 'date', value: X.today() }) +
        '<label class="field"><span>Nota</span><input class="input" id="clinicPhotoNote" type="text" maxlength="240" placeholder="es. dopo la settimana di carico"></label>' +
      '</div>' +
      '<div class="health-actions-row">' +
        '<label class="btn ghost health-file">Scegli foto<input type="file" accept="image/jpeg,image/png,image/heic" class="sr-only" id="clinicPhotoFile" data-clinic-photo-file="' + esc(a.id) + '"></label>' +
        '<button type="button" class="btn primary" data-clinic-photo-save="1" data-athlete="' + esc(a.id) + '">Carica foto</button>' +
      '</div>' +
      '<div id="clinicPhotoState" class="hint" role="status">Nessuna foto scelta.</div>' +
      '<img class="ai-meal-photo" id="clinicPhotoPreview" alt="Foto dei progressi scelta" hidden>' +
      '<p class="hint health-note">Formati JPG, PNG o HEIC; la data e la nota restano con la foto. Solo l’atleta e il suo staff possono aprirla.</p>' +
    '</section>';
  }

  function progressPhotoFigure(photo, label) {
    return '<figure class="progress-photo-compare-item">' +
      '<button type="button" class="progress-photo-open" data-clinic-photo-open="' + esc(photo.id) + '" aria-label="Apri ' + esc(label.toLowerCase()) + ' del ' + esc(photo.date) + '">' +
        '<img class="progress-photo-thumb" data-clinic-photo-img="' + esc(photo.id) + '" alt="' + esc(label) + ' · foto dei progressi del ' + esc(photo.date) + '" loading="lazy">' +
      '</button>' +
      '<figcaption><b>' + esc(label) + ' · ' + esc(photo.date) + '</b>' +
        (photo.note ? ' · ' + esc(photo.note) : '') + '</figcaption>' +
    '</figure>';
  }

  function progressPhotoCompareCard(first, second) {
    var result = H.compareProgressPhotos(first, second);
    if (!result.ok) return '';
    return '<section class="card health-card" id="clinicPhotoCompare"><div class="card-head"><div><h2>Confronto foto</h2>' +
        '<div class="hint">' +
          (result.days !== null ? 'Distanza fra le due foto: ' + result.days + (result.days === 1 ? ' giorno' : ' giorni') + '.' : 'Confronto in sola lettura.') +
        '</div></div>' +
        '<button type="button" class="btn sm ghost" data-clinic-photo-clear="1">Chiudi confronto</button></div>' +
      '<div class="progress-photo-compare">' + progressPhotoFigure(first, 'Foto A') + progressPhotoFigure(second, 'Foto B') + '</div>' +
      '<p class="hint health-note">Le due foto restano dove sono: il confronto non cambia l’archivio.</p>' +
    '</section>';
  }

  function progressPhotoTimelineCard(a, photos, forStaff) {
    var visibility = forStaff
      ? 'Allegato protetto · visibile solo all’atleta e al suo staff'
      : 'Allegato protetto · visibile solo a te e al tuo staff';
    var rows = photos.map(function (photo) {
      var picked = (view.photoPick || []).indexOf(photo.id) >= 0;
      return '<div class="health-row progress-photo-row">' +
        '<button type="button" class="progress-photo-open" data-clinic-photo-open="' + esc(photo.id) + '" aria-label="Apri la foto del ' + esc(photo.date) + '">' +
          '<img class="progress-photo-thumb" data-clinic-photo-img="' + esc(photo.id) + '" alt="Foto dei progressi del ' + esc(photo.date) + '" loading="lazy">' +
        '</button>' +
        '<div class="health-main"><b>' + esc(photo.date) + '</b>' +
          (photo.note ? '<div class="health-meta">' + esc(photo.note) + '</div>' : '') +
          '<div class="health-meta">' + esc(visibility) + '</div></div>' +
        '<div class="health-chips"><label class="food-compare-pick"><input type="checkbox" data-clinic-photo-pick="' + esc(photo.id) + '"' + (picked ? ' checked' : '') + '><span>Confronta</span></label></div>' +
      '</div>';
    }).join('');
    return '<section class="card health-card" id="clinicPhotoTimeline"><div class="card-head"><div><h2>Foto dei progressi</h2>' +
        '<div class="hint">Timeline delle foto con data e nota. Selezionane due per confrontarle.</div></div>' +
        '<span class="chip">' + photos.length + '</span></div>' +
      (photos.length ? '<div class="health-list progress-photo-timeline">' + rows + '</div>'
        : '<div class="empty-box">' + (forStaff ? 'Nessuna foto dei progressi caricata dall’atleta.' : 'Nessuna foto dei progressi: carica la prima con data e nota.') + '</div>') +
    '</section>';
  }

  function progressPhotosSection(a, data, forStaff) {
    var photos = H.sortedProgressPhotos((data && data.progressPhotos) || []);
    var byId = {};
    photos.forEach(function (photo) { byId[photo.id] = photo; });
    view.photoPick = (view.photoPick || []).filter(function (id) { return !!byId[id]; }).slice(0, 2);
    var compare = view.photoPick.length === 2 ? [byId[view.photoPick[0]], byId[view.photoPick[1]]] : null;
    var html = (forStaff ? '' : progressPhotoUploadCard(a)) + progressPhotoTimelineCard(a, photos, forStaff);
    if (compare) html += progressPhotoCompareCard(compare[0], compare[1]);
    schedulePhotoLoad();
    return html;
  }

  function schedulePhotoLoad() {
    if (typeof setTimeout === 'function') setTimeout(loadProgressPhotos, 0);
  }

  /* Le foto stanno in un bucket privato: il browser non riceve un indirizzo
     pubblico, ma chiede un link temporaneo alla rotta autenticata. */
  function photoUrl(id, done) {
    var cached = photoUrls[id];
    if (cached && Date.now() - cached.at < 45000) { done(cached.url); return; }
    api('GET', '/api/attachments/' + encodeURIComponent(id)).then(function (r) {
      if (!r || !r.url) return;
      photoUrls[id] = { url: r.url, at: Date.now() };
      done(r.url);
    }).catch(function () { /* l'immagine resta senza sorgente finché non si riprova */ });
  }

  function loadProgressPhotos() {
    if (!document || typeof document.querySelectorAll !== 'function') return;
    var nodes = document.querySelectorAll('[data-clinic-photo-img]');
    for (var i = 0; i < nodes.length; i += 1) {
      (function (node) {
        var id = node && node.getAttribute ? node.getAttribute('data-clinic-photo-img') : '';
        if (!id) return;
        if (node.getAttribute('src')) return;
        photoUrl(id, function (url) {
          if (node.setAttribute) node.setAttribute('src', url);
          else node.src = url;
        });
      })(nodes[i]);
    }
  }

  function openProgressPhoto(id) {
    api('GET', '/api/attachments/' + encodeURIComponent(id)).then(function (r) {
      if (r && r.url) window.open(r.url, '_blank', 'noopener');
    }).catch(function (error) { X.toast((error && error.message) || 'Foto non disponibile', true); });
  }

  function toggleProgressPhotoPick(id) {
    if (!id) return;
    var list = (view.photoPick || []).slice();
    var at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
    else {
      if (list.length >= 2) {
        list.shift();
        X.toast('Puoi confrontare due foto alla volta');
      }
      list.push(id);
    }
    view.photoPick = list.slice(0, 2);
    X.render();
    FC.util.render();
  }

  /* La foto si riduce nel browser prima di partire: il server accetta fino a
     6 MB e una foto intera del telefono non passerebbe nel corpo JSON. */
  function fitProgressPhoto(dataUrl, done) {
    var image = new Image();
    image.onload = function () {
      try {
        var max = 1280;
        var w = image.naturalWidth || image.width || 1;
        var h = image.naturalHeight || image.height || 1;
        var scale = Math.min(1, max / Math.max(w, h));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        var ctx = canvas.getContext('2d');
        if (!ctx) { done(dataUrl); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        var jpeg = canvas.toDataURL('image/jpeg', 0.82);
        done(jpeg && /^data:image\/jpeg/.test(jpeg) && jpeg.length < dataUrl.length ? jpeg : dataUrl);
      } catch (e) { done(dataUrl); }
    };
    image.onerror = function () { done(dataUrl); };
    image.src = dataUrl;
  }

  function readProgressPhotoFile(input, athleteId) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    if (!/^image\//.test(String(file.type || ''))) {
      X.toast('Scegli una foto (JPG, PNG o HEIC)', true);
      input.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      X.toast('Foto troppo grande: il limite è 15 MB', true);
      input.value = '';
      return;
    }
    var reader = new FileReader();
    reader.onload = function (event) {
      var dataUrl = String((event && event.target && event.target.result) || '');
      fitProgressPhoto(dataUrl, function (ready) {
        if (ready.length > 2800000) {
          X.toast('Foto troppo grande: scegline una più piccola', true);
          return;
        }
        var mime = 'image/jpeg';
        var match = /^data:([^;]+);/.exec(ready);
        if (match && /^image\//.test(match[1])) mime = match[1];
        photoDraft = {
          athleteId: athleteId || '',
          name: String(file.name || 'foto').slice(0, 120),
          mime: mime,
          data: ready,
          busy: false
        };
        var stateEl = X.byId('clinicPhotoState');
        if (stateEl) {
          stateEl.textContent = 'Foto pronta: ' + photoDraft.name + ' · ' +
            Math.max(1, Math.round(ready.length * 0.75 / 1024)) + ' KB';
        }
        var preview = X.byId('clinicPhotoPreview');
        if (preview) {
          preview.src = ready;
          preview.hidden = false;
        }
      });
    };
    reader.onerror = function () { X.toast('Foto non leggibile: riprova', true); };
    reader.readAsDataURL(file);
    input.value = '';
  }

  function saveProgressPhoto(element) {
    if (photoDraft.busy) return;
    var athleteId = targetAthlete(element);
    if (!photoDraft.data || photoDraft.athleteId !== athleteId) {
      X.toast('Scegli una foto', true);
      return;
    }
    var date = readValue('clinicPhotoDate');
    if (!H.isDate(date)) {
      X.toast('Scegli la data della foto', true);
      return;
    }
    var note = readValue('clinicPhotoNote').trim().slice(0, 240);
    photoDraft.busy = true;
    api('POST', '/api/health/progress-photo', {
      athleteId: athleteId,
      date: date,
      note: note,
      name: photoDraft.name,
      mime: photoDraft.mime,
      data: photoDraft.data
    }).then(function () {
      photoDraft = emptyPhotoDraft();
      view.photoPick = [];
      X.toast('Foto caricata');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) {
      photoDraft.busy = false;
      X.toast((error && error.message) || 'Caricamento non riuscito', true);
    });
  }

  function pane(a, forStaff) {
    if (!a) return '<div class="empty-box">Nessun atleta selezionato.</div>';
    if (view.clinicAthleteId !== a.id) {
      view.clinicAthleteId = a.id;
      view.photoPick = [];
      photoDraft = emptyPhotoDraft();
      photoUrls = {};
    }
    ensureLoad(a.id, forStaff, forStaff ? FC.util.render : X.render);
    var data = dataOf(a.id, forStaff);
    var slot = bucket(forStaff);
    var warning = slot.error ? '<div class="notice" role="status">' + esc(slot.error) +
      ' <button class="btn sm" data-clinic-retry="' + (forStaff ? 'staff' : 'athlete') + '">Riprova</button></div>' : '';
    if (!data) {
      return '<section class="card health-card"><div class="card-head"><h2>Salute</h2></div><div class="empty-box">' +
        (warning || 'Caricamento dei dati sanitari…') + '</div></section>';
    }
    var tabs = [['parametri', 'Parametri'], ['esami', 'Esami'], ['visite', 'Visite'], ['infortuni', 'Infortuni'], ['foto', 'Foto'], ['ciclo', 'Ciclo']];
    var body = '';
    if (view.tab === 'esami') body = esamiSection(a, data);
    else if (view.tab === 'visite') body = visiteSection(a, data);
    else if (view.tab === 'infortuni') body = infortuniSection(a, data);
    else if (view.tab === 'foto') body = progressPhotosSection(a, data, forStaff);
    else if (view.tab === 'ciclo') body = cycleSection(a, data, forStaff);
    else body = parametriSection(a, data, forStaff);
    return warning + '<div class="tabs health-tabs" role="tablist" aria-label="Salute">' + tabs.map(function (t) {
      return '<button type="button" role="tab" aria-selected="' + (view.tab === t[0] ? 'true' : 'false') + '" data-clinic-tab="' + t[0] + '" class="' + (view.tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>';
    }).join('') + '</div>' + body;
  }

  /* ---------------- import ---------------- */

  function parseAppleHealth(text) {
    var rows = [];
    var types = {
      HKQuantityTypeIdentifierBodyMass: { key: 'weight', factor: 1, digits: 1 },
      HKQuantityTypeIdentifierRestingHeartRate: { key: 'rhr', factor: 1, digits: 0 },
      HKQuantityTypeIdentifierHeartRateVariabilitySDNN: { key: 'hrv', factor: 1, digits: 0 },
      HKQuantityTypeIdentifierOxygenSaturation: { key: 'spo2', factor: 100, digits: 0 },
      HKQuantityTypeIdentifierBodyTemperature: { key: 'temp', factor: 1, digits: 1 }
    };
    var byDate = {};
    try {
      var doc = new DOMParser().parseFromString(text, 'text/xml');
      var records = doc.getElementsByTagName('Record');
      var count = Math.min(records.length, 20000);
      for (var i = 0; i < count; i += 1) {
        var record = records[i];
        var type = record.getAttribute('type');
        var rule = types[type];
        if (!rule) continue;
        var date = String(record.getAttribute('startDate') || '').slice(0, 10);
        var value = Number(String(record.getAttribute('value') || '').replace(',', '.'));
        if (!H.isDate(date) || !isFinite(value)) continue;
        var slot = byDate[date] || (byDate[date] = { date: date, samples: {} });
        var bucket = slot.samples[rule.key] || (slot.samples[rule.key] = []);
        bucket.push(value * rule.factor);
      }
    } catch (e) {
      return { error: 'File non leggibile: serve l’export XML di Apple Health' };
    }
    Object.keys(byDate).forEach(function (date) {
      var row = { date: date };
      var samples = byDate[date].samples;
      Object.keys(samples).forEach(function (key) {
        var values = samples[key];
        if (!values.length) return;
        var sum = values.reduce(function (s, v) { return s + v; }, 0);
        row[key] = Math.round((sum / values.length) * 10) / 10;
      });
      if (Object.keys(row).length > 1) rows.push(row);
    });
    return { rows: rows.slice(-1200) };
  }

  function parseHealthConnectCsv(text) {
    var labels = {
      'peso': 'weight', 'weight': 'weight', 'body mass': 'weight',
      'fc a riposo': 'rhr', 'resting heart rate': 'rhr', 'rhr': 'rhr',
      'hrv': 'hrv', 'saturazione': 'spo2', 'spo2': 'spo2', 'oxygen saturation': 'spo2',
      'temperatura': 'temp', 'temperature': 'temp', 'body temperature': 'temp'
    };
    var rows = [];
    var byDate = {};
    String(text || '').split(/[\r\n]+/).slice(0, 6000).forEach(function (line) {
      var parts = line.split(/[;,\t]/).map(function (p) { return p.trim(); });
      if (parts.length < 3) return;
      var key = labels[parts[0].toLowerCase()];
      if (!key) return;
      var date = /^\d{4}-\d{2}-\d{2}/.test(parts[1]) ? parts[1].slice(0, 10) : '';
      if (!date && /^\d{4}-\d{2}-\d{2}/.test(parts[2])) date = parts[2].slice(0, 10);
      var value = Number(String(parts[2]).replace(',', '.'));
      if (!date || !isFinite(value)) return;
      var row = byDate[date] || (byDate[date] = { date: date });
      if (row[key] === undefined) row[key] = value;
    });
    Object.keys(byDate).forEach(function (date) { rows.push(byDate[date]); });
    return { rows: rows.slice(-1200) };
  }

  /* ---------------- azioni ---------------- */
  function readNumber(id) {
    var field = X.byId(id);
    if (!field || field.value === '') return null;
    var value = Number(String(field.value).replace(',', '.'));
    return isFinite(value) ? value : null;
  }
  function readValue(id) { var field = X.byId(id); return field ? field.value : ''; }

  function targetAthlete(element) {
    var id = element && element.getAttribute ? element.getAttribute('data-athlete') : '';
    return id || (currentAthlete() && currentAthlete().id) || '';
  }

  function afterChange(forStaff) {
    bucket(forStaff).at = 0;
    if (forStaff) FC.util.render(); else X.render();
  }

  function saveMetric(element) {
    var body = {
      athleteId: targetAthlete(element),
      date: readValue('clinicDate'),
      weight: readNumber('clinicWeight'),
      rhr: readNumber('clinicRhr'),
      hrv: readNumber('clinicHrv'),
      spo2: readNumber('clinicSpo2'),
      temp: readNumber('clinicTemp'),
      bpSys: readNumber('clinicBpSys'),
      bpDia: readNumber('clinicBpDia'),
      sleep: readNumber('clinicSleep'),
      recovery: readNumber('clinicRecovery'),
      strain: readNumber('clinicStrain'),
      bodyFat: readNumber('clinicBodyFat'),
      leanMass: readNumber('clinicLeanMass'),
      glucose: readNumber('clinicGlucose'),
      bodyBattery: readNumber('clinicBodyBattery'),
      stress: readNumber('clinicStress'),
      hydration: readNumber('clinicHydration')
    };
    var filled = ['weight', 'rhr', 'hrv', 'spo2', 'temp', 'bpSys', 'bpDia', 'sleep', 'recovery', 'strain', 'bodyFat', 'leanMass', 'glucose', 'bodyBattery', 'stress', 'hydration'].some(function (key) { return body[key] !== null; });
    if (!filled) { X.toast('Inserisci almeno un valore', true); return; }
    api('POST', '/api/health/metrics', body).then(function () {
      X.toast('Misurazione salvata');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function parsePanel() {
    var host = X.byId('clinicParsed');
    var parsed = B.parseReport(readValue('clinicPanelText'));
    window.__clinicParsed = parsed.values;
    if (!host) return;
    if (!parsed.values.length) {
      host.innerHTML = '<div class="notice">Nessun esame riconosciuto. Controlla i nomi: ' +
        esc(B.ANALYTES.slice(0, 8).map(function (a) { return a.label; }).join(', ')) + '…</div>';
      return;
    }
    host.innerHTML = '<div class="notice"><b>' + parsed.values.length + ' esami letti</b></div>' +
      '<div class="health-list">' +
      parsed.values.map(function (v) {
        return '<div class="health-row"><div class="health-main"><b>' + esc(v.label) + '</b>' +
          '<div class="health-meta">' + esc(String(v.value).replace('.', ',')) + ' ' + esc(v.unit) + '</div></div></div>';
      }).join('') + '</div>' +
      (parsed.unknown.length ? '<p class="hint">Righe non riconosciute: ' + esc(parsed.unknown.slice(0, 6).join(' · ')) + '</p>' : '');
  }

  function savePanel(element) {
    var values = window.__clinicParsed || [];
    if (!values.length) { X.toast('Prima leggi il referto con “Leggi e mostra”', true); return; }
    api('POST', '/api/health/blood', {
      athleteId: targetAthlete(element),
      date: readValue('clinicPanelDate'),
      lab: readValue('clinicPanelLab'),
      values: values
    }).then(function (r) {
      X.toast('Referto salvato');
      if (r && r.panel) view.panelId = r.panel.id;
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  function saveVisit(element) {
    api('POST', '/api/health/visits', {
      athleteId: targetAthlete(element),
      date: readValue('clinicVisitDate'),
      type: readValue('clinicVisitType'),
      doctor: readValue('clinicVisitDoctor'),
      nextDue: readValue('clinicVisitNext'),
      outcome: readValue('clinicVisitOutcome')
    }).then(function () {
      X.toast('Visita salvata');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
  }

  function saveInjury(element) {
    api('POST', '/api/health/injuries', {
      athleteId: targetAthlete(element),
      startDate: readValue('clinicInjDate'),
      region: readValue('clinicInjRegion'),
      diagnosis: readValue('clinicInjDiagnosis'),
      treatment: readValue('clinicInjTreatment'),
      returnDate: readValue('clinicInjReturn'),
      status: 'attivo'
    }).then(function () {
      X.toast('Infortunio registrato');
      afterChange(true);
      afterChange(false);
    }).catch(function (error) { X.toast((error && error.message) || 'Non salvato', true); });
  }

  function upload(element, id, panelOrVisit) {
    var file = element.files && element.files[0];
    var athleteId = element.getAttribute('data-athlete') || '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) { X.toast('File troppo grande: il limite è 6 MB', true); return; }
    var reader = new FileReader();
    reader.onload = function (event) {
      var payload = {
        athleteId: athleteId,
        name: file.name,
        mime: file.type || 'application/pdf',
        data: String(event.target.result || ''),
        kind: 'referto'
      };
      if (panelOrVisit === 'panel') payload.panelId = id;
      if (panelOrVisit === 'visit') payload.visitId = id;
      api('POST', '/api/health/attachment', payload).then(function () {
        X.toast('Allegato caricato');
        afterChange(true);
        afterChange(false);
      }).catch(function (error) { X.toast((error && error.message) || 'Caricamento non riuscito', true); });
    };
    reader.readAsDataURL(file);
  }

  function importFile(element) {
    var file = element.files && element.files[0];
    var athleteId = element.getAttribute('data-clinic-import') || '';
    var host = X.byId('clinicImportResult');
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (event) {
      var text = String(event.target.result || '');
      var parsed = /\.xml$/i.test(file.name) || text.indexOf('<HealthData') >= 0 ? parseAppleHealth(text) : parseHealthConnectCsv(text);
      if (parsed.error) { if (host) host.textContent = parsed.error; return; }
      if (!parsed.rows.length) { if (host) host.textContent = 'Nessun dato riconosciuto nel file.'; return; }
      api('POST', '/api/health/import', {
        athleteId: athleteId,
        source: /\.xml$/i.test(file.name) ? 'apple-health' : 'health-connect',
        rows: parsed.rows
      }).then(function (r) {
        if (host) {
          host.innerHTML = 'Importate <b>' + (r.report.imported || 0) + '</b> giornate' +
            (r.report.merged ? ' · ' + r.report.merged + ' già presenti' : '') +
            (r.report.skipped ? ' · ' + r.report.skipped + ' righe non valide' : '');
        }
        afterChange(true);
        afterChange(false);
      }).catch(function (error) { if (host) host.textContent = (error && error.message) || 'Importazione non riuscita'; });
    };
    reader.readAsText(file);
  }

  function onClick(event) {
    var t = event.target;
    if (!t || !t.closest) return;

    var retry = t.closest('[data-clinic-retry]');
    if (retry) {
      var slot = bucket(retry.getAttribute('data-clinic-retry') === 'staff');
      slot.at = 0;
      slot.error = '';
      FC.util.render();
      return;
    }

    var tab = t.closest('[data-clinic-tab]');
    if (tab) { view.tab = tab.getAttribute('data-clinic-tab'); X.render(); FC.util.render(); return; }

    var panelOpen = t.closest('[data-clinic-panel]');
    if (panelOpen) { view.panelId = panelOpen.getAttribute('data-clinic-panel'); view.tab = 'esami'; X.render(); FC.util.render(); return; }

    var save = t.closest('[data-clinic-metric-save]');
    if (save) { saveMetric(save); return; }

    var metricDel = t.closest('[data-clinic-metric-del]');
    if (metricDel) {
      api('DELETE', '/api/health/metrics', { id: metricDel.getAttribute('data-clinic-metric-del'), athleteId: targetAthlete(metricDel) })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
      return;
    }

    var bodySave = t.closest('[data-clinic-body-save]');
    if (bodySave) { saveBodyMeasure(bodySave); return; }

    var bodyDel = t.closest('[data-clinic-body-del]');
    if (bodyDel) {
      api('DELETE', '/api/health/body-measures', { id: bodyDel.getAttribute('data-clinic-body-del'), athleteId: targetAthlete(bodyDel) })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
      return;
    }

    var cycleSave = t.closest('[data-clinic-cycle-save]');
    if (cycleSave) { saveCycleEntry(cycleSave); return; }

    var cycleDel = t.closest('[data-clinic-cycle-del]');
    if (cycleDel) { deleteCycleEntry(cycleDel); return; }

    var parse = t.closest('[data-clinic-parse]');
    if (parse) { parsePanel(); return; }

    var panelSave = t.closest('[data-clinic-panel-save]');
    if (panelSave) { savePanel(panelSave); return; }

    var panelDel = t.closest('[data-clinic-panel-del]');
    if (panelDel) {
      api('DELETE', '/api/health/blood', { id: panelDel.getAttribute('data-clinic-panel-del'), athleteId: targetAthlete(panelDel) })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }

    var visitSave = t.closest('[data-clinic-visit-save]');
    if (visitSave) { saveVisit(visitSave); return; }

    var visitDel = t.closest('[data-clinic-visit-del]');
    if (visitDel) {
      api('DELETE', '/api/health/visits', { id: visitDel.getAttribute('data-clinic-visit-del'), athleteId: targetAthlete(visitDel) })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminata', true); });
      return;
    }

    var injurySave = t.closest('[data-clinic-injury-save]');
    if (injurySave) { saveInjury(injurySave); return; }

    var injuryDel = t.closest('[data-clinic-injury-del]');
    if (injuryDel) {
      api('DELETE', '/api/health/injuries', { id: injuryDel.getAttribute('data-clinic-injury-del'), athleteId: targetAthlete(injuryDel) })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non eliminato', true); });
      return;
    }

    var attachment = t.closest('[data-clinic-attachment]');
    if (attachment) {
      api('GET', '/api/attachments/' + encodeURIComponent(attachment.getAttribute('data-clinic-attachment')))
        .then(function (r) { if (r && r.url) window.open(r.url, '_blank', 'noopener'); })
        .catch(function (error) { X.toast((error && error.message) || 'Allegato non disponibile', true); });
      return;
    }

    var photoSave = t.closest('[data-clinic-photo-save]');
    if (photoSave) { saveProgressPhoto(photoSave); return; }

    var photoOpen = t.closest('[data-clinic-photo-open]');
    if (photoOpen) { openProgressPhoto(photoOpen.getAttribute('data-clinic-photo-open')); return; }

    var photoClear = t.closest('[data-clinic-photo-clear]');
    if (photoClear) { view.photoPick = []; X.render(); FC.util.render(); return; }
  }

  function onChange(event) {
    var t = event.target;
    if (!t) return;
    if (t.getAttribute && t.getAttribute('data-clinic-metric') === '1') {
      view.metric = t.value;
      X.render();
      FC.util.render();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-clinic-body-trend')) {
      view.bodySite = t.value;
      X.render();
      FC.util.render();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-clinic-photo-file')) {
      readProgressPhotoFile(t, t.getAttribute('data-clinic-photo-file'));
      return;
    }
    if (t.getAttribute && t.getAttribute('data-clinic-photo-pick')) {
      toggleProgressPhotoPick(t.getAttribute('data-clinic-photo-pick'));
      return;
    }
    if (t.getAttribute && t.getAttribute('data-clinic-import')) { importFile(t); return; }
    if (t.getAttribute && t.getAttribute('data-clinic-upload')) {
      var id = t.getAttribute('data-clinic-upload');
      var isPanel = !!(X.byId('clinicPanelText') && (cache.data || staff.data) && ((cache.data || staff.data).panels || []).some(function (p) { return p.id === id; }));
      upload(t, id, isPanel ? 'panel' : 'visit');
      return;
    }
    var status = t.getAttribute && t.getAttribute('data-clinic-injury-status');
    if (status) {
      api('PATCH', '/api/health/injuries', { id: status, athleteId: t.getAttribute('data-athlete') || '', status: t.value })
        .then(function () { afterChange(true); afterChange(false); })
        .catch(function (error) { X.toast((error && error.message) || 'Non aggiornato', true); });
    }
  }

  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);

  window.FCClinic = {
    athletePane: function (a) { return pane(a, false); },
    coachPane: function (a) { return pane(a, true); },
    reset: function (athleteId) {
      staff.athleteId = athleteId || '';
      staff.data = null;
      staff.at = 0;
      view.photoPick = [];
      view.clinicAthleteId = '';
      photoDraft = emptyPhotoDraft();
      photoUrls = {};
    }
  };
})();
