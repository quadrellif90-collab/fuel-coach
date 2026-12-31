/* Fuel Coach — centro assistenza.
   FAQ del ruolo ricercabili e richiudibili, contatti scelti dall'amministratore,
   richiesta con categoria e dati tecnici facoltativi (mai dati di salute),
   elenco delle richieste visibili al mittente o allo staff autorizzato. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  if (!FC || !X) return;
  var esc = X.esc;
  var api = FC.util.api;

  var state = {
    data: null,
    loadedRole: '',
    requestedRole: '',
    loading: false,
    error: '',
    query: '',
    notice: ''
  };

  function role() { return FC.getRole ? FC.getRole() : ''; }

  function currentData() {
    var who = role();
    return state.data && state.loadedRole === who ? state.data : null;
  }

  function categoriesOf(data) {
    return Array.isArray(data && data.categories) ? data.categories : [];
  }

  function categoryLabelOf(data, key) {
    var found = categoriesOf(data).find(function (row) { return row && row.key === key; });
    return found ? found.label : String(key || '');
  }

  function normalizeText(value) {
    var text = String(value == null ? '' : value).toLowerCase();
    try { text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* niente normalizzazione */ }
    return text.replace(/\s+/g, ' ').trim();
  }

  function filteredFaqs(data, query) {
    var list = Array.isArray(data && data.faq) ? data.faq : [];
    var needle = normalizeText(query);
    if (!needle) return list;
    return list.filter(function (row) {
      if (!row) return false;
      var haystack = normalizeText([
        row.question,
        row.answer,
        row.categoryLabel,
        categoryLabelOf(data, row.category)
      ].join(' '));
      return haystack.indexOf(needle) >= 0;
    });
  }

  function faqCountLabel(data, query) {
    var total = Array.isArray(data && data.faq) ? data.faq.length : 0;
    if (!total) return 'Nessuna FAQ';
    return filteredFaqs(data, query).length + ' di ' + total;
  }

  function faqListHtml(data, query) {
    var faqs = Array.isArray(data && data.faq) ? data.faq : [];
    if (!faqs.length) {
      return '<div class="empty-box" data-support-missing="faq">Il centro assistenza non ha ancora FAQ per il tuo ruolo.</div>';
    }
    var rows = filteredFaqs(data, query);
    if (!rows.length) {
      return '<div class="empty-box" data-support-missing="faq-search">Nessuna FAQ corrisponde alla ricerca «' +
        esc(String(query || '').trim()) + '».</div>';
    }
    var order = categoriesOf(data).map(function (row) { return row.key; });
    rows.forEach(function (row) {
      if (row && row.category && order.indexOf(row.category) < 0) order.push(row.category);
    });
    return order.map(function (key) {
      var items = rows.filter(function (row) { return row && row.category === key; });
      if (!items.length) return '';
      var label = categoryLabelOf(data, key);
      return '<div class="support-faq-group"><h3>' + esc(label) + '</h3>' + items.map(function (row) {
        return '<details class="support-faq" data-support-faq="' + esc(row.id) + '">' +
          '<summary>' + esc(row.question) + '</summary>' +
          '<div class="support-faq-answer"><p>' + esc(row.answer) + '</p></div>' +
          '</details>';
      }).join('') + '</div>';
    }).join('');
  }

  function faqCard(data) {
    return '<section class="card support-card" id="supportFaqCard" aria-labelledby="supportFaqTitle">' +
      '<div class="card-head"><div><h2 id="supportFaqTitle">Domande frequenti</h2>' +
      '<div class="hint">Risposte brevi per il tuo ruolo. Apri una domanda per leggere la risposta.</div></div>' +
      '<span class="chip" id="supportFaqCount">' + esc(faqCountLabel(data, state.query)) + '</span></div>' +
      '<label class="field support-search"><span>Cerca nelle FAQ</span>' +
      '<input class="input" type="search" id="supportSearch" data-support-search placeholder="Cerca: password, diario, notifiche…" autocomplete="off" value="' +
      esc(state.query) + '"></label>' +
      '<div id="supportFaqList" class="support-faq-list" aria-live="polite">' + faqListHtml(data, state.query) + '</div>' +
      '</section>';
  }

  function contactRows(contacts) {
    var c = contacts && typeof contacts === 'object' ? contacts : {};
    var rows = [];
    if (c.email) rows.push(['Email', '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a>']);
    if (c.phone) {
      rows.push(['Telefono', '<a href="tel:' + esc(String(c.phone).replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a>']);
    }
    if (c.url) {
      rows.push(['Link', '<a href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.url) + '</a>']);
    }
    if (c.hours) rows.push(['Orari', esc(c.hours)]);
    if (c.note) rows.push(['Nota', esc(c.note)]);
    return rows;
  }

  function contactsForm(contacts) {
    var c = contacts && typeof contacts === 'object' ? contacts : {};
    return '<form class="support-admin-form" data-support-contacts-form novalidate>' +
      '<h3>Contatti configurati dall’amministrazione</h3>' +
      '<div class="support-admin-grid">' +
        '<label class="field"><span>Email di assistenza</span>' +
        '<input class="input" id="supportContactEmail" type="email" maxlength="120" autocomplete="off" placeholder="assistenza@esempio.it" value="' + esc(c.email || '') + '"></label>' +
        '<label class="field"><span>Telefono</span>' +
        '<input class="input" id="supportContactPhone" type="tel" maxlength="60" autocomplete="off" placeholder="+39 …" value="' + esc(c.phone || '') + '"></label>' +
        '<label class="field"><span>Link (https://)</span>' +
        '<input class="input" id="supportContactUrl" type="url" maxlength="300" autocomplete="off" placeholder="https://esempio.it/assistenza" value="' + esc(c.url || '') + '"></label>' +
        '<label class="field"><span>Orari</span>' +
        '<input class="input" id="supportContactHours" type="text" maxlength="120" autocomplete="off" placeholder="Lun–Ven 9–18" value="' + esc(c.hours || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>Nota</span>' +
      '<textarea class="input" id="supportContactNote" rows="2" maxlength="500">' + esc(c.note || '') + '</textarea></label>' +
      '<p class="err" id="supportContactsError" role="alert"></p>' +
      '<div class="profile-actions"><button class="btn primary" type="submit">Salva i contatti</button></div>' +
      '<p class="hint">Lascia vuoto un campo per toglierlo. Il link deve iniziare con https:// o http://.</p>' +
      '</form>';
  }

  function contactsCard(data) {
    var rows = contactRows(data.contacts);
    var list = rows.length
      ? '<div class="support-contacts">' + rows.map(function (row) {
        return '<div class="support-contact-row"><b>' + esc(row[0]) + '</b><span>' + row[1] + '</span></div>';
      }).join('') + '</div>'
      : '<div class="empty-box" data-support-missing="contacts">Nessun contatto di assistenza configurato: ' +
        (data.canManageContacts ? 'compila i campi qui sotto e salva.' : 'l’amministratore dell’installazione può aggiungerlo.') +
        '</div>';
    return '<section class="card support-card" id="supportContactsCard" aria-labelledby="supportContactsTitle">' +
      '<div class="card-head"><div><h2 id="supportContactsTitle">Contatti di assistenza</h2>' +
      '<div class="hint">I recapiti scelti dall’amministratore dell’installazione.</div></div></div>' +
      list + (data.canManageContacts ? contactsForm(data.contacts) : '') +
      '</section>';
  }

  function requestForm(data) {
    var options = categoriesOf(data).map(function (row) {
      return '<option value="' + esc(row.key) + '">' + esc(row.label) + '</option>';
    }).join('');
    return '<section class="card support-card" id="supportRequestCard" aria-labelledby="supportRequestTitle">' +
      '<div class="card-head"><div><h2 id="supportRequestTitle">Scrivi allo staff</h2>' +
      '<div class="hint">La richiesta la vedono chi la invia e lo staff autorizzato.</div></div></div>' +
      '<form data-support-request-form novalidate>' +
        '<label class="field"><span>Categoria</span>' +
        '<select class="input" id="supportCategory" name="category" required>' + options + '</select></label>' +
        '<label class="field"><span>Descrizione</span>' +
        '<textarea class="input" id="supportDescription" name="description" rows="4" maxlength="2000" required placeholder="Descrivi il problema o cosa ti serve."></textarea></label>' +
        '<label class="profile-check support-check"><input type="checkbox" id="supportTechnical" name="includeTechnical"> ' +
        '<span><b>Allega dati tecnici</b> · versione dell’app, browser, schermata e sezione. Nessun dato di salute (peso, sonno, frequenza cardiaca o altro).</span></label>' +
        '<p class="err" id="supportRequestError" role="alert"></p>' +
        '<div class="profile-actions"><button class="btn primary" type="submit">Invia richiesta</button></div>' +
      '</form></section>';
  }

  function requestRow(row, data) {
    var status = row && row.status === 'closed' ? 'closed' : 'open';
    var technical = '';
    if (row && row.includeTechnical && row.technical) {
      var t = row.technical || {};
      var pairs = [];
      if (t.appVersion) pairs.push('<dt>Versione app</dt><dd>' + esc(t.appVersion) + '</dd>');
      if (t.userAgent) pairs.push('<dt>Browser</dt><dd>' + esc(t.userAgent) + '</dd>');
      if (t.screen) pairs.push('<dt>Schermo</dt><dd>' + esc(t.screen) + '</dd>');
      if (t.route) pairs.push('<dt>Sezione</dt><dd>' + esc(t.route) + '</dd>');
      technical = '<details class="profile-details support-technical"><summary>Dati tecnici allegati</summary>' +
        (pairs.length ? '<dl class="kv">' + pairs.join('') + '</dl>' : '<p class="hint">Nessun dato tecnico disponibile.</p>') +
        '</details>';
    }
    var actions = '';
    if (data.canManageRequests) {
      var next = status === 'open' ? 'closed' : 'open';
      actions = '<div class="profile-actions"><button class="btn sm" type="button" data-sup-action="status" data-id="' +
        esc(row.id) + '" data-status="' + next + '">' + (status === 'open' ? 'Segna chiusa' : 'Riapri') + '</button></div>';
    }
    var requester = '';
    if (data.isStaff) {
      requester = ' da ' + esc(row.requesterName || (row.requesterRole === 'atleta' ? 'Atleta' : 'Staff')) +
        (row.requesterRole ? ' · ' + esc(row.requesterRole) : '');
    }
    return '<article class="support-request" data-support-request="' + esc(row.id) + '">' +
      '<div class="support-request-head"><b class="support-request-cat">' + esc(row.categoryLabel || row.category || '') + '</b>' +
      '<span class="chip' + (status === 'closed' ? ' ok' : '') + '">' + esc(row.statusLabel || (status === 'closed' ? 'Chiusa' : 'Aperta')) + '</span></div>' +
      '<p class="support-request-text">' + esc(row.description || '') + '</p>' +
      '<div class="hint">Inviata ' + esc(X.when(row.createdAt)) + requester +
      (row.closedAt ? ' · chiusa ' + esc(X.when(row.closedAt)) + (row.closedBy ? ' da ' + esc(row.closedBy) : '') : '') + '</div>' +
      technical + actions + '</article>';
  }

  function requestsCard(data) {
    var rows = Array.isArray(data.requests) ? data.requests.slice().sort(function (a, b) {
      return Number(b && b.createdAt || 0) - Number(a && a.createdAt || 0);
    }) : [];
    var openCount = rows.filter(function (row) { return row && row.status === 'open'; }).length;
    var body = rows.length
      ? rows.map(function (row) { return requestRow(row, data); }).join('')
      : '<div class="empty-box">' + (data.isStaff ? 'Nessuna richiesta di assistenza ricevuta.' : 'Non hai ancora inviato richieste di assistenza.') + '</div>';
    return '<section class="card support-card" id="supportRequestsCard" aria-labelledby="supportRequestsTitle">' +
      '<div class="card-head"><div><h2 id="supportRequestsTitle">' + (data.isStaff ? 'Richieste di assistenza' : 'Le tue richieste') + '</h2>' +
      '<div class="hint">' + openCount + ' aperte · ' + rows.length + ' totali</div></div>' +
      '<span class="chip">' + openCount + ' aperte</span></div>' + body + '</section>';
  }

  function screenHtml(data) {
    var notice = state.notice ? '<p class="notice support-notice" role="status">' + esc(state.notice) + '</p>' : '';
    if (!data) {
      if (state.error) {
        return '<div class="support-screen">' + notice +
          '<div class="notice notice-bad" role="alert"><p>' + esc(state.error) + '</p>' +
          '<button class="btn sm" type="button" data-sup-action="retry">Riprova</button></div></div>';
      }
      return '<div class="support-screen">' + notice + '<div class="empty-box">Caricamento del centro assistenza…</div></div>';
    }
    if (state.error) {
      notice += '<div class="notice notice-bad" role="alert"><p>' + esc(state.error) + '</p>' +
        '<button class="btn sm" type="button" data-sup-action="retry">Riprova</button></div>';
    }
    return '<div class="support-screen">' + notice +
      faqCard(data) + contactsCard(data) + requestForm(data) + requestsCard(data) + '</div>';
  }

  function load(force) {
    var who = role();
    if (!who || state.loading) return;
    if (!force && state.data && state.loadedRole === who) return;
    if (!force && state.requestedRole === who && state.error) return;
    state.loading = true;
    state.requestedRole = who;
    state.error = '';
    api('GET', '/api/support').then(function (data) {
      state.loading = false;
      state.data = data;
      state.loadedRole = who;
      state.requestedRole = '';
      if (X.render) X.render();
    }).catch(function (error) {
      state.loading = false;
      state.requestedRole = who;
      state.error = (error && (error.message || error.error)) || 'centro assistenza non disponibile';
      if (X.render) X.render();
    });
  }

  function currentRoute() {
    var tab = document.querySelector('.athlete-nav [aria-current="page"]');
    if (tab && tab.getAttribute('data-x-tab')) return String(tab.getAttribute('data-x-tab')).slice(0, 80);
    var view = document.querySelector('.main .view.on');
    return view && view.id ? String(view.id).replace(/^view-/, '').slice(0, 80) : 'assistenza';
  }

  function screenSize() {
    var w = Number(window.screen && window.screen.width) || 0;
    var h = Number(window.screen && window.screen.height) || 0;
    return w >= 10 && h >= 10 ? Math.round(w) + 'x' + Math.round(h) : '';
  }

  function fieldValue(form, id) {
    var el = form.querySelector('#' + id);
    return el ? String(el.value || '').trim() : '';
  }

  function submitRequest(form) {
    var err = form.querySelector('#supportRequestError');
    if (err) err.textContent = '';
    var category = fieldValue(form, 'supportCategory');
    var description = fieldValue(form, 'supportDescription');
    var techBox = form.querySelector('#supportTechnical');
    var includeTechnical = !!(techBox && techBox.checked);
    if (!description) {
      if (err) err.textContent = 'Descrivi la richiesta prima di inviarla.';
      return;
    }
    if (description.length > 2000) {
      if (err) err.textContent = 'La descrizione è troppo lunga (massimo 2000 caratteri).';
      return;
    }
    var payload = {
      category: category,
      description: description,
      includeTechnical: includeTechnical
    };
    if (includeTechnical) payload.technical = { screen: screenSize(), route: currentRoute() };
    api('POST', '/api/support/requests', payload).then(function (res) {
      if (state.data && Array.isArray(res.requests)) state.data.requests = res.requests;
      state.notice = 'Richiesta inviata allo staff.';
      state.error = '';
      if (X.render) X.render();
      if (X.toast) X.toast('Richiesta inviata');
    }).catch(function (error) {
      var message = (error && (error.message || error.error)) || 'Richiesta non inviata';
      if (err) err.textContent = message;
      if (X.toast) X.toast(message, true);
    });
  }

  function saveContacts(form) {
    var err = form.querySelector('#supportContactsError');
    if (err) err.textContent = '';
    var contacts = {
      email: fieldValue(form, 'supportContactEmail'),
      phone: fieldValue(form, 'supportContactPhone'),
      url: fieldValue(form, 'supportContactUrl'),
      hours: fieldValue(form, 'supportContactHours'),
      note: fieldValue(form, 'supportContactNote')
    };
    api('PUT', '/api/support/contacts', { contacts: contacts }).then(function (res) {
      if (state.data) {
        state.data.contacts = res.contacts || contacts;
        state.data.hasContacts = !!res.hasContacts;
      }
      state.notice = 'Contatti di assistenza salvati.';
      state.error = '';
      if (X.render) X.render();
      if (X.toast) X.toast('Contatti salvati');
    }).catch(function (error) {
      var message = (error && (error.message || error.error)) || 'Contatti non salvati';
      if (err) err.textContent = message;
      if (X.toast) X.toast(message, true);
    });
  }

  function updateStatus(button) {
    if (!state.data || !button) return;
    var id = button.getAttribute('data-id');
    var status = button.getAttribute('data-status');
    button.disabled = true;
    api('PATCH', '/api/support/requests', { id: id, status: status }).then(function (res) {
      if (state.data && Array.isArray(res.requests)) state.data.requests = res.requests;
      state.notice = status === 'closed' ? 'Richiesta segnata come chiusa.' : 'Richiesta riaperta.';
      state.error = '';
      if (X.render) X.render();
      if (X.toast) X.toast(state.notice);
    }).catch(function (error) {
      button.disabled = false;
      var message = (error && (error.message || error.error)) || 'Stato non aggiornato';
      if (X.toast) X.toast(message, true);
    });
  }

  function updateFaqList() {
    var data = currentData();
    if (!data) return;
    var box = document.getElementById('supportFaqList');
    if (box) box.innerHTML = faqListHtml(data, state.query);
    var count = document.getElementById('supportFaqCount');
    if (count) count.textContent = faqCountLabel(data, state.query);
  }

  document.addEventListener('input', function (event) {
    var input = event.target && event.target.closest ? event.target.closest('[data-support-search]') : null;
    if (!input) return;
    state.query = String(input.value || '');
    updateFaqList();
  });

  document.addEventListener('click', function (event) {
    var button = event.target && event.target.closest ? event.target.closest('[data-sup-action]') : null;
    if (!button) return;
    var action = button.getAttribute('data-sup-action');
    if (action === 'retry') {
      state.notice = '';
      load(true);
      return;
    }
    if (action === 'status') {
      event.preventDefault();
      updateStatus(button);
    }
  });

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (!form || !form.matches) return;
    if (form.matches('[data-support-request-form]')) {
      event.preventDefault();
      submitRequest(form);
      return;
    }
    if (form.matches('[data-support-contacts-form]')) {
      event.preventDefault();
      saveContacts(form);
    }
  });

  function athleteScreen() {
    load(false);
    return screenHtml(currentData());
  }

  function staffScreen() {
    load(false);
    return screenHtml(currentData());
  }

  window.FCSupport = {
    athleteScreen: athleteScreen,
    staffScreen: staffScreen,
    load: load
  };
})();
