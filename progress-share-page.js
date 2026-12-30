/* Fuel Coach — pagina pubblica della condivisione dei progressi.
   Legge il codice/link ricevuto, chiede al server solo quella condivisione e
   disegna le categorie scelte in sola lettura. Nessun comando modifica nulla. */
(function () {
  'use strict';

  var root = document.getElementById('shareRoot');

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function when(ms) {
    var at = Number(ms) || 0;
    if (!at) return '';
    try { return new Date(at).toLocaleString('it-IT', { dateStyle: 'medium', timeStyle: 'short' }); }
    catch (e) { return new Date(at).toLocaleString(); }
  }

  function kg(value) {
    return (Math.round(Number(value) * 10) / 10) + ' kg';
  }

  function weightHtml(section) {
    if (!section || section.available === false) {
      return '<p class="hint">' + esc((section && section.note) || 'Peso non disponibile.') + '</p>';
    }
    if (!section.points || !section.points.length) {
      return '<p class="hint">' + esc(section.note || 'Nessuna misura di peso registrata.') + '</p>';
    }
    var latest = section.latest || section.points[section.points.length - 1];
    var changeText = section.change == null
      ? 'Una sola misura registrata.'
      : 'Variazione dalla prima misura: ' + (Number(section.change) > 0 ? '+' : '') + (Math.round(Number(section.change) * 10) / 10) + ' kg.';
    var rows = section.points.slice().reverse().map(function (point) {
      return '<div class="list-row"><span class="grow">' + esc(point.date) + '</span><span>' + esc(kg(point.weight)) + '</span></div>';
    }).join('');
    return '<div class="list-row"><span class="grow"><b>' + esc(kg(latest.weight)) + '</b></span>' +
      '<span class="chip">' + esc(latest.date) + '</span></div>' +
      '<p class="hint">' + esc(changeText) + '</p>' + rows;
  }

  function macroText(entry) {
    return esc(entry.grams) + ' g · ' + esc(entry.kcal) + ' kcal · P ' + esc(entry.p) + ' · C ' + esc(entry.c) + ' · G ' + esc(entry.fat);
  }

  function diaryHtml(section) {
    var entries = (section && section.entries) || [];
    if (!entries.length) {
      return '<p class="hint">Nessun pasto registrato negli ultimi ' + esc((section && section.windowDays) || 14) + ' giorni.</p>';
    }
    var rows = entries.map(function (entry) {
      return '<div class="list-row"><span class="grow">' + esc(entry.date) + ' · ' + esc(entry.meal) + ' · <b>' + esc(entry.name) + '</b></span>' +
        '<span>' + macroText(entry) + '</span></div>';
    }).join('');
    return '<p class="hint">' + esc(section.count) + ' voci in ' + esc(section.daysWithMeals) + ' giorni (ultimi ' + esc(section.windowDays) + ' giorni).</p>' + rows;
  }

  function countLine(label, days, total) {
    return '<div class="list-row"><span class="grow">' + esc(label) + '</span><span class="chip">' + esc(days) + ' di ' + esc(total) + ' giorni</span></div>';
  }

  function costanzaHtml(section) {
    if (!section) return '<p class="hint">Nessun dato di costanza.</p>';
    var last30 = section.last30 || {};
    var last7 = section.last7 || {};
    var checkin = last30.checkinDays == null
      ? '<p class="hint">Check-in non incluso: serve il consenso ai dati di salute dell’atleta.</p>'
      : countLine('Check-in (ultimi 30 giorni)', last30.checkinDays, section.periodDays || 30) +
        countLine('Check-in (ultimi 7 giorni)', last7.checkinDays || 0, 7);
    return countLine('Giorni con pasti (ultimi 30 giorni)', last30.diaryDays || 0, section.periodDays || 30) +
      countLine('Giorni con pasti (ultimi 7 giorni)', last7.diaryDays || 0, 7) +
      countLine('Giorni con idratazione (ultimi 30 giorni)', last30.hydrationDays || 0, section.periodDays || 30) +
      countLine('Giorni con idratazione (ultimi 7 giorni)', last7.hydrationDays || 0, 7) +
      checkin;
  }

  function sectionHtml(key, section) {
    if (key === 'peso') return weightHtml(section);
    if (key === 'diario') return diaryHtml(section);
    if (key === 'costanza') return costanzaHtml(section);
    return '';
  }

  function render(payload) {
    var book = window.FCProgressShare;
    var categories = Array.isArray(payload.categories) ? payload.categories : [];
    var sections = payload.sections && typeof payload.sections === 'object' ? payload.sections : {};
    var cards = categories.map(function (key) {
      var label = (book && book.categoryLabel) ? book.categoryLabel(key) : key;
      return '<section class="card profile-card"><div class="card-head"><h2>' + esc(label) + '</h2>' +
        '<span class="chip">' + esc(key) + '</span></div>' +
        sectionHtml(key, sections[key]) + '</section>';
    }).join('');
    root.innerHTML = '<section class="notice"><b>' + esc(payload.name || 'Atleta') + '</b>' +
      ' · scade il ' + esc(when(payload.expiresAt)) + ' · ' + esc(categories.length) + ' categorie condivise</section>' +
      cards +
      '<p class="hint">' + esc(payload.note || '') + '</p>';
    try { document.title = 'Progressi di ' + (payload.name || 'Atleta') + ' — Fuel Coach'; } catch (e) { /* nulla */ }
  }

  function showForm(message, previous) {
    root.innerHTML = '<section class="card profile-card"><div class="card-head"><h2>Inserisci il codice</h2></div>' +
      (message ? '<p class="err" role="alert">' + esc(message) + '</p>' : '') +
      '<p class="hint">Incolla il codice di condivisione che hai ricevuto dall’atleta. Il link scade e si può revocare.</p>' +
      '<form id="shareForm" class="profile-form-row">' +
      '<label class="field"><span>Codice di condivisione</span>' +
      '<input class="input" id="shareCode" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ps_…" value="' + esc(previous || '') + '"></label>' +
      '<button class="btn primary" type="submit">Apri</button>' +
      '</form></section>';
    var form = document.getElementById('shareForm');
    var field = document.getElementById('shareCode');
    if (form) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        load(field ? field.value : '');
      });
    }
  }

  function load(code) {
    var token = String(code || '').trim();
    if (!token) { showForm('Inserisci il codice di condivisione.', ''); return; }
    root.innerHTML = '<div class="card"><p class="hint">Caricamento…</p></div>';
    fetch('/api/progress-share/' + encodeURIComponent(token), { credentials: 'omit', cache: 'no-store' })
      .then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (data) {
          if (!response.ok) {
            showForm((data && data.error) || 'Condivisione non valida, scaduta o revocata.', token);
            return;
          }
          render(data);
        });
      })
      .catch(function () {
        showForm('Non riesco a leggere la condivisione: controlla la rete e riprova.', token);
      });
  }

  var params = new URLSearchParams(window.location.search || '');
  var fromLink = params.get('t') || params.get('code') || '';
  if (fromLink) load(fromLink);
  else showForm('', '');
})();
