/* Fuel Coach — scheda «Diario» dell'atleta: piano, pasti, check-in, attività,
   valutazioni e impegni in un unico elenco per giorno, con ricerca e testo da
   copiare. È la stessa scheda per il coach e per l'atleta: quello che cambia è
   solo il permesso di scrittura, che resta dov'era (piano e diario).
   Legge lo stato già presente nel browser: nessuna richiesta in più. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  var C = window.FCCalendar;
  var T = window.FCTimelineBook;
  if (!FC || !X || !C || !T) return;

  var esc = X.esc;
  var query = '';
  var anchor = '';
  var copied = '';

  function state() { return X.state() || {}; }
  function schemes() { return Array.isArray(state().schemes) ? state().schemes : []; }
  function events() {
    var s = state();
    return s && s.calendar && Array.isArray(s.calendar.events) ? s.calendar.events : [];
  }

  function range() {
    var to = anchor || X.today();
    return { from: C.addDays(to, -29), to: to };
  }

  /* Il fabbisogno del giorno viene dal modello di app.js: qui non si ricalcola
     nulla, così piano e diario mostrano sempre gli stessi numeri. */
  function planKcal(athlete, date) {
    try {
      var index = C.weekday(date);
      var schemeId = athlete && Array.isArray(athlete.week) ? athlete.week[index] : '';
      var scheme = schemes().filter(function (s) { return s && s.id === schemeId; })[0];
      if (!scheme) return 0;
      var day = FC.model.computeDay(athlete, scheme);
      return day && day.target ? Math.round(day.target) : 0;
    } catch (e) { return 0; }
  }

  /* I cibi del piano del giorno: servono perché la ricerca trovi «pane» anche
     quando non è ancora stato registrato nessun pasto. Il calcolo è quello di
     app.js (FC.model.computeDay), così le grammature sono le stesse. */
  function planDetail(athlete, date) {
    try {
      var index = C.weekday(date);
      var schemeId = athlete && Array.isArray(athlete.week) ? athlete.week[index] : '';
      var scheme = schemes().filter(function (s) { return s && s.id === schemeId; })[0];
      if (!scheme) return '';
      var day = FC.model.computeDay(athlete, scheme);
      var names = [];
      (day.meals || []).forEach(function (meal) {
        (meal.items || []).forEach(function (item) {
          var name = item.food ? item.food.name : '';
          if (name && names.indexOf(name) < 0) names.push(name);
        });
      });
      return names.join(' · ');
    } catch (e) { return ''; }
  }

  function rowsFor(athlete) {
    var bounds = range();
    var occurrences = C.occurrencesIn(events(), bounds.from, bounds.to, { athleteId: athlete.id });
    return T.rows({
      athlete: athlete,
      schemes: schemes(),
      events: occurrences,
      from: bounds.from,
      to: bounds.to,
      today: X.today(),
      planKcal: planKcal,
      planDetail: planDetail
    });
  }

  function dayBlock(group) {
    return '<div class="timeline-day"><div class="timeline-date">' + esc(group.label) + '</div>' +
      group.rows.map(function (item) {
        return '<div class="timeline-row">' +
          '<span class="timeline-kind">' + esc(item.kindLabel) + '</span>' +
          '<div><b>' + esc(item.title) + '</b>' +
            (item.detail ? '<div class="health-meta">' + esc(item.detail) + '</div>' : '') +
            (item.kcal ? '<div class="health-meta">' + item.kcal + ' kcal</div>' : '') +
          '</div>' +
          (item.link ? '<a class="btn sm ghost" href="' + esc(FC.util.safeHref(item.link)) + '" target="_blank" rel="noopener noreferrer">Apri</a>' : '') +
        '</div>';
      }).join('') +
    '</div>';
  }

  function copy(athlete, list) {
    var bounds = range();
    var text = T.toText(list, {
      title: 'Diario di ' + (athlete.name || 'atleta'),
      from: bounds.from,
      to: bounds.to
    });
    function done() {
      copied = String(Date.now());
      X.toast('Diario copiato');
      X.render();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { X.toast('Copia non riuscita: seleziona il testo', true); });
      return;
    }
    FC.util.openModal(
      '<div class="row between"><h2>Copia il diario</h2><button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<textarea class="input" rows="14" style="font-family:ui-monospace,Menlo,monospace;font-size:12px">' + esc(text) + '</textarea>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Chiudi</button></div>'
    );
  }

  function listHtml(athlete) {
    var all = rowsFor(athlete);
    var list = T.search(all, query);
    var groups = T.groupByDate(list).reverse();
    var totals = list.reduce(function (acc, item) {
      if (item.kind === 'pasto') acc.kcal += item.kcal;
      if (item.kind === 'piano') acc.days += 1;
      return acc;
    }, { kcal: 0, days: 0 });
    return '<p class="hint" id="tlCount">' + list.length + ' voci · ' + totals.days + ' giorni di piano · ' + totals.kcal + ' kcal dal diario alimentare' +
        (query ? ' · filtro: ' + esc(query) : '') + '</p>' +
      (groups.length
        ? '<div class="timeline" id="tlList">' + groups.map(dayBlock).join('') + '</div>'
        : '<div class="timeline" id="tlList"><div class="empty-box">Nessuna voce nel periodo scelto.</div></div>');
  }

  /* Scheda visibile a tutti: il coach vede l'atleta scelto, l'atleta vede sé. */
  function card(athlete) {
    if (!athlete) return '';
    var bounds = range();
    return '<section class="card profile-card timeline-card"><div class="card-head"><div><h2>Diario di ' + esc(athlete.name || 'atleta') + '</h2>' +
        '<div class="hint">' + esc(bounds.from) + ' → ' + esc(bounds.to) + '</div></div></div>' +
      '<div class="profile-form-row">' +
        '<label class="field"><span>Cerca nel diario</span>' +
          '<input class="input" id="tlQuery" placeholder="Cerca: pasto, attività, 27/11, 2026-11-27…" value="' + esc(query) + '"></label>' +
        '<label class="field"><span>Giorno di riferimento</span>' +
          '<input class="input" id="tlAnchor" type="date" value="' + esc(anchor || X.today()) + '"></label>' +
        '<button class="btn" data-tl-copy="1">Copia il diario</button>' +
      '</div>' +
      listHtml(athlete) +
    '</section>';
  }

  /* La ricerca ridisegna solo l'elenco: il campo resta a fuoco mentre si
     scrive (ridisegnare tutta la pagina lo farebbe saltare). */
  function repaintList() {
    var host = X.byId('tlList');
    var athlete = FC.model && FC.model.athlete ? FC.model.athlete() : null;
    if (!host || !athlete) return;
    var wrap = host.parentNode;
    if (!wrap) return;
    var holder = document.createElement('div');
    holder.innerHTML = listHtml(athlete);
    var count = X.byId('tlCount');
    var freshCount = holder.querySelector('#tlCount');
    if (count && freshCount) count.innerHTML = freshCount.innerHTML;
    var freshList = holder.querySelector('#tlList');
    if (freshList) host.innerHTML = freshList.innerHTML;
  }

  document.addEventListener('input', function (event) {
    var t = event.target;
    if (!t || !t.id) return;
    if (t.id === 'tlQuery') { query = String(t.value || ''); repaintList(); }
    if (t.id === 'tlAnchor') { anchor = String(t.value || ''); copied = ''; X.render(); }
  });

  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;
    var copyBtn = t.closest('[data-tl-copy]');
    if (!copyBtn) return;
    var athlete = FC.model && FC.model.athlete ? FC.model.athlete() : null;
    if (!athlete) return;
    var list = T.search(rowsFor(athlete), query);
    copy(athlete, list);
  });

  window.FCTimeline = {
    card: card,
    reset: function () { query = ''; anchor = ''; copied = ''; }
  };
})();
