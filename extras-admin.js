/* Pannello «Sistema» dell'amministrazione: stato del servizio, quote e
   riparazioni guidate in una schermata sola.

   Qui non si calcola niente e non si decide niente: il server espone già
   `GET /api/admin/system`, `GET /api/admin/quotas` e `GET`/`POST
   /api/admin/repairs`, e questa scheda li mostra. Le riparazioni si applicano
   solo a quello che si è spuntato e solo dopo una conferma: senza caselle non
   si tocca niente, e una riparazione non cancella dati buoni. */
(function () {
  'use strict';
  var FC = window.FC, X = window.FCX;
  if (!FC || !X) return;
  var esc = X.esc, api = FC.util.api;
  var data = { system: null, quotas: null, repairs: null, handoff: null, errors: {}, chosen: {}, limit: 0 };

  /* Gli stati non sono tutti uguali: «spento» è un servizio facoltativo che non
     è configurato e non va colorato come un guasto. */
  var BADGE = { ok: 'ok', attenzione: 'warn', guasto: 'bad', spento: '', pieno: 'bad' };

  function list(value) { return Array.isArray(value) ? value : []; }
  function badge(state) {
    var name = String(state == null ? '' : state);
    return '<span class="badge ' + (BADGE[name] || '') + '">' + esc(name || 'ok') + '</span>';
  }
  function card(title, body, hint) {
    return '<section class="card"><div class="card-head"><h2>' + esc(title) + '</h2></div>' +
      (hint ? '<p class="hint">' + hint + '</p>' : '') + body + '</section>';
  }
  function failure(key) {
    var text = data.errors[key];
    return text ? '<p class="err" role="alert">' + esc(text) + '</p>' : '';
  }
  function read(path, key) {
    return api('GET', path).then(function (found) {
      data[key] = found;
      data.errors[key] = '';
    }).catch(function (error) {
      /* Una lettura che non riesce non porta via le altre due: la scheda dice
         quale parte non è disponibile. */
      data[key] = null;
      data.errors[key] = (error && (error.message || error.error)) || 'lettura non riuscita';
    });
  }
  /* `limit` è solo un'anteprima: il tetto vero resta quello del codice, e il
     server accetta `maxAthletes` come parametro di lettura. */
  function load(maxAthletes) {
    var wanted = Number(maxAthletes) > 0 ? Number(maxAthletes) : 0;
    data.limit = wanted;
    var scope = wanted > 0 ? '?maxAthletes=' + encodeURIComponent(wanted) : '';
    return Promise.all([
      read('/api/admin/system', 'system'),
      read('/api/admin/quotas' + scope, 'quotas'),
      read('/api/admin/repairs', 'repairs')
    ]);
  }

  function statusCard() {
    var d = data.system;
    if (!d) return card('Stato del sistema', failure('system') || '<p class="hint">Lettura in corso…</p>');
    /* Una riga per voce invece di tre colonne: sul telefono la colonna «Stato» e
       il valore finivano fuori dalla scheda. */
    var rows = list(d.rows).map(function (row) {
      return '<div class="list-row admin-row"><div class="grow"><b>' + esc(row.label) + '</b>' +
        (row.hint ? '<div class="hint">' + esc(row.hint) + '</div>' : '') + '</div>' +
        '<div class="admin-row-actions">' + badge(row.state) +
        '<span class="chip">' + esc(row.value) + '</span></div></div>';
    }).join('');
    return card('Stato del sistema', '<div class="staff-list">' + rows + '</div>',
      'Ogni riga ha la sua soglia dichiarata. «Spento» è un servizio facoltativo non configurato, non un guasto; «guasto» è qualcosa che non funziona.');
  }

  /* Il recapito per le segnalazioni di sicurezza si sceglie qui: lo salva solo
     l'amministratore e finisce nell'archivio, da dove /.well-known/security.txt
     lo pubblica. Senza recapito il file continua a dire che non è configurato. */
  function contactCard() {
    var system = data.system;
    if (!system) return '';
    var contact = system.securityContact && typeof system.securityContact === 'object' ? system.securityContact : {};
    var source = String(contact.source || 'none');
    var value = source === 'archive' || source === 'env' ? String(contact.contact || '') : '';
    var stateText = source === 'archive'
      ? 'Salvato nell’archivio: è il recapito pubblicato in /.well-known/security.txt.'
      : (source === 'env'
        ? 'Viene da SECURITY_CONTACT del servizio: salvandolo qui passa all’archivio.'
        : 'Nessun recapito configurato: /.well-known/security.txt dice che non lo è.');
    return card('Contatto di sicurezza',
      '<p class="hint">' + esc(stateText) + '</p>' +
      '<div class="admin-inline-form">' +
        '<label class="field"><span>Recapito per le segnalazioni (mailto: o https://)</span>' +
        '<input class="input" id="securityContactInput" type="text" maxlength="300" autocomplete="off" placeholder="mailto:sicurezza@esempio.it" value="' + esc(value) + '"></label>' +
        '<button class="btn sm" data-admin-system="security-contact-save">Salva il recapito</button>' +
      '</div>',
      esc('Lo salva solo l’amministratore; un recapito non valido non entra. Lascia vuoto e salva per togliere il recapito.'));
  }

  function quotasCard() {
    var d = data.quotas;
    if (!d) return card('Quote', failure('quotas') || '<p class="hint">Lettura in corso…</p>');
    var rows = list(d.rows).map(function (row) {
      return '<div class="list-row admin-row"><div class="grow"><b>' + esc(row.label) + '</b>' +
        '<div class="hint">' + esc(row.used) + ' di ' + esc(row.max) + '</div></div>' +
        '<div class="admin-row-actions">' +
        '<span class="chip">' + esc(row.percent) + '%</span>' + badge(row.state) + '</div></div>';
    }).join('');
    return card('Quote', '<div class="staff-list">' + rows + '</div>' +
      '<div class="admin-inline-form">' +
        '<label class="field"><span>Anteprima con un altro tetto per gli atleti</span>' +
        '<input class="input" id="quotaAthletes" type="number" min="1" max="10000" value="' + esc(data.limit || '') + '"></label>' +
        '<button class="btn sm" data-admin-system="quota-preview">Vedi con questo tetto</button>' +
        '<button class="btn sm ghost" data-admin-system="reset">Torna ai tetti dichiarati</button>' +
      '</div>',
      'All’80% la riga diventa «attenzione», al tetto «pieno». L’anteprima non salva niente: il tetto vero resta quello del codice.');
  }

  function repairsCard() {
    var d = data.repairs;
    if (!d) return card('Riparazioni guidate', failure('repairs') || '<p class="hint">Lettura in corso…</p>');
    var findings = list(d.findings);
    if (!findings.length) return card('Riparazioni guidate', '<p>Nessun problema trovato: non c’è niente da riparare.</p>');
    var rows = findings.map(function (f) {
      var id = String(f.id);
      return '<label class="list-row admin-check admin-check-row">' +
        '<input type="checkbox" data-admin-repair="' + esc(id) + '"' + (data.chosen[id] ? ' checked' : '') + '>' +
        '<div class="grow"><b>' + esc(f.label) + '</b> <span class="chip">' + esc(f.count) + '</span>' +
        '<div class="hint">' + esc(f.hint) + '</div></div></label>';
    }).join('');
    return card('Riparazioni guidate', '<div class="staff-list">' + rows + '</div>' +
      '<div class="staff-actions">' +
        '<button class="btn sm primary" data-admin-system="repair">Ripara quello che ho scelto</button>' +
        '<button class="btn sm ghost" data-admin-system="reload">Aggiorna l’anteprima</button>' +
      '</div>',
      'Prima l’anteprima, poi solo le voci spuntate e solo dopo la conferma. Una riparazione non tocca i dati buoni: ' +
      esc(Number(d.total) === 1 ? '1 voce' : d.total + ' voci') + ' in ' +
      esc(Number(d.fixable) === 1 ? '1 gruppo' : d.fixable + ' gruppi') + '.');
  }

  function providersCard() {
    var system = data.system;
    if (!system || !Array.isArray(system.providers)) return '';
    return card('Servizi collegati', '<div class="provider-list">' + system.providers.map(function (row) {
      return '<details><summary><strong>' + esc(row.label) + '</strong><span class="badge ' + (BADGE[row.state] || '') +
        '">' + esc(row.value) + '</span></summary><p>' + esc(row.hint) + '</p></details>';
    }).join('') + '</div><button type="button" class="btn" data-admin-system="verify-providers">Verifica GitHub e dominio Resend</button>');
  }

  /* Riepilogo del Sistema in testo: solo stato, quote e contatto di sicurezza,
     senza dati personali né segreti. Si compone al clic dal contenuto già letto
     dal pannello e non tocca l'archivio. */
  function summaryText(system, quotas, now) {
    var s = system && typeof system === 'object' ? system : {};
    var q = quotas && typeof quotas === 'object' ? quotas : {};
    var rows = list(s.rows);
    var quotaRows = list(q.rows);
    var versionRow = rows.filter(function (row) { return row && row.key === 'versione'; })[0];
    var version = String(s.version || (versionRow && versionRow.value) || 'non dichiarata');
    var stamp = new Date(Number(now) || Date.now()).toISOString();
    function field(value) {
      return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    }
    var lines = [
      'Fuel Coach — Riepilogo del Sistema',
      'Versione: ' + field(version),
      'Data: ' + stamp,
      '',
      'Stato del sistema'
    ];
    if (rows.length) {
      rows.forEach(function (row) {
        if (!row) return;
        lines.push('- Etichetta: ' + field(row.label || row.key || 'Voce') +
          ' · Esito: ' + field(row.state || 'non dichiarato') +
          ' · Valore: ' + field(row.value) +
          ' · Soglia: ' + field(row.hint || '—'));
      });
    } else {
      lines.push('- Stato del sistema non letto');
    }
    lines.push('', 'Quote');
    if (quotaRows.length) {
      quotaRows.forEach(function (row) {
        if (!row) return;
        lines.push('- ' + field(row.label || row.key || 'Quota') + ': ' +
          field(row.used == null ? 0 : row.used) + ' di ' + field(row.max == null ? '—' : row.max) +
          ' (' + field(row.percent == null ? 0 : row.percent) + '%)' +
          ' · Esito: ' + field(row.state || 'non dichiarato'));
      });
    } else {
      lines.push('- Quote non lette');
    }
    lines.push('', 'Contatto di sicurezza');
    var contact = s.securityContact && typeof s.securityContact === 'object' ? s.securityContact : {};
    var source = field(contact.source || 'none');
    var sourceLabel = source === 'archive' ? 'archivio' : (source === 'env' ? 'ambiente' : 'nessuno');
    if (contact.configured) {
      lines.push('Stato: configurato');
      lines.push('Origine: ' + sourceLabel);
      lines.push('Recapito: ' + field(contact.contact || ''));
    } else {
      lines.push('Stato: non configurato');
      lines.push('Origine: ' + sourceLabel);
      lines.push('Recapito: —');
    }
    return lines.join('\n') + '\n';
  }

  function summaryCard() {
    var ready = !!data.system;
    return card('Riepilogo del Sistema',
      '<p class="hint" id="systemSummaryHint">' + (ready
        ? 'Scarica un file di testo con versione, data, righe dello stato (etichetta, esito, valore, soglia), quote e contatto di sicurezza. Nessun dato personale né segreto.'
        : 'Stato del sistema non ancora letto: riprova appena la lettura è pronta.') + '</p>' +
      '<div class="staff-actions"><button type="button" class="btn sm" data-admin-system="summary-download" aria-describedby="systemSummaryHint">Scarica riepilogo</button></div>');
  }

  /* Checklist di consegna di una nuova installazione: ogni voce dice esito e,
     se manca, il passo da fare. I dati sono già nella lettura di Sistema e il
     riquadro non configura niente, non invia messaggi e non tocca l'archivio. */
  function deliveryChecklistCard() {
    var system = data.system;
    if (!system) return card('Consegna nuova installazione', failure('system') || '<p class="hint">Lettura in corso…</p>');
    var checklist = system.deliveryChecklist && typeof system.deliveryChecklist === 'object' ? system.deliveryChecklist : null;
    var items = checklist && Array.isArray(checklist.items) ? checklist.items : [];
    if (!items.length) {
      return card('Consegna nuova installazione', '<p class="hint">Elenco non disponibile: riprova appena la lettura è pronta.</p>');
    }
    var rows = items.map(function (item) {
      var ok = !!(item && item.status === 'ok');
      var step = !ok && item && item.step
        ? '<div class="hint"><b>Passo:</b> ' + esc(item.step) + '</div>' : '';
      return '<div class="list-row admin-row"><div class="grow"><b>' + esc(item && item.label) + '</b> ' +
        '<span class="badge ' + (ok ? 'ok' : 'warn') + '">' + (ok ? 'ok' : 'da fare') + '</span>' +
        '<div class="hint">' + esc(item && item.value) + '</div>' +
        (item && item.detail ? '<div class="hint">' + esc(item.detail) + '</div>' : '') + step +
        '</div></div>';
    }).join('');
    var summary = String(checklist.summary || (checklist.ready
      ? 'Tutte le voci sono in ordine: installazione pronta per la consegna.'
      : 'Completa le voci mancanti prima della consegna.'));
    return card('Consegna nuova installazione', '<div class="staff-list">' + rows + '</div>',
      esc(summary) + ' Controllo in sola lettura: non configura servizi esterni, non invia messaggi e non modifica l’archivio.');
  }

  function pane() { return providersCard() + statusCard() + deliveryChecklistCard() + summaryCard() + contactCard() + quotasCard() + repairsCard(); }

  /* Il documento arriva in markdown: si legge come un documento, non con i
     marcatori a vista. Prima si sfugge tutto il testo — il documento non può
     introdurre HTML — poi si riconoscono solo le forme che servono qui: titoli,
     voci di elenco, citazioni, grassetto e codice.
     Una riga che segue una voce di elenco o una citazione senza marcatore è la
     continuazione di quella voce: andava a capo come paragrafo a sé, e una voce
     lunga si spezzava in due (visto sul sito). Un grassetto che finiva sulla riga
     dopo restava con gli asterischi a vista. */
  function handoffHtml(text) {
    function inline(s) {
      return esc(s)
        .replace(/`([^`]{1,160})`/g, '<code>$1</code>')
        .replace(/\*\*([^*]{1,200})\*\*/g, '<b>$1</b>');
    }
    var out = [], buf = [], block = '';
    function flush() {
      if (!buf.length) { block = ''; return; }
      if (block === 'ul') {
        out.push('<ul>' + buf.map(function (line) { return '<li>' + inline(line) + '</li>'; }).join('') + '</ul>');
      } else if (block === 'ol') {
        out.push('<ol>' + buf.map(function (line) { return '<li>' + inline(line) + '</li>'; }).join('') + '</ol>');
      } else if (block === 'bq') {
        out.push('<blockquote><p>' + inline(buf.filter(Boolean).join(' ')) + '</p></blockquote>');
      } else {
        out.push('<p>' + inline(buf.join(' ')) + '</p>');
      }
      buf = [];
      block = '';
    }
    function continued() { return block === 'ul' || block === 'ol' || block === 'bq' || block === 'p'; }
    String(text || '').replace(/\r\n/g, '\n').split('\n').forEach(function (raw) {
      var line = raw.replace(/\s+$/, ''), m;
      if (!line) { flush(); return; }
      if ((m = /^#{1,6}\s+(.+)$/.exec(line))) { flush(); out.push('<h3>' + inline(m[1]) + '</h3>'); return; }
      /* Una voce rientrata (`  - …`, l'elenco dentro una voce) resta una voce:
         ancorata alla colonna zero finiva nel testo della voce con `- ` a vista. */
      if ((m = /^\s*[-*]\s+(.+)$/.exec(line))) { if (block !== 'ul') { flush(); block = 'ul'; } buf.push(m[1]); return; }
      if ((m = /^\s*\d+[.)]\s+(.+)$/.exec(line))) { if (block !== 'ol') { flush(); block = 'ol'; } buf.push(m[1]); return; }
      if ((m = /^\s*>\s?(.*)$/.exec(line))) { if (block !== 'bq') { flush(); block = 'bq'; } buf.push(m[1]); return; }
      if (continued()) { buf[buf.length - 1] = (buf[buf.length - 1] + ' ' + line).trim(); return; }
      block = 'p';
      buf.push(line);
    });
    flush();
    return out.join('');
  }

  function handoffPane() {
    var body = data.handoff && typeof data.handoff.markdown === 'string'
      ? '<div class="handoff-doc">' + handoffHtml(data.handoff.markdown) + '</div>'
      : failure('handoff') || '<p class="hint">Caricamento…</p>';
    return card('Passaggio tecnico', body,
      'Nota operativa interna, visibile solo nell’area Amministrazione. Premi Aggiorna per rileggere il documento.');
  }

  function loadHandoff() {
    data.handoff = null;
    data.errors.handoff = '';
    return read('/api/admin/handoff', 'handoff');
  }

  document.addEventListener('change', function (event) {
    var box = event.target.closest && event.target.closest('[data-admin-repair]');
    if (!box) return;
    var id = box.getAttribute('data-admin-repair');
    if (box.checked) data.chosen[id] = true;
    else delete data.chosen[id];
    /* Nessun ridisegno: la casella appena toccata resterebbe senza spunta. */
  });

  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-admin-system]');
    if (!el || el.disabled) return;
    event.preventDefault();
    var action = el.getAttribute('data-admin-system');
    if (action === 'verify-providers') {
      el.disabled = true;
      read('/api/admin/system?verifyProviders=1', 'system').then(function () { X.render(); });
      return;
    }
    if (action === 'reload' || action === 'reset') {
      el.disabled = true;
      load(action === 'reset' ? 0 : data.limit).then(function () { X.render(); });
      return;
    }
    if (action === 'security-contact-save') {
      var contactInput = document.getElementById('securityContactInput');
      var contactValue = contactInput ? contactInput.value : '';
      el.disabled = true;
      api('POST', '/api/admin/security-contact', { contact: contactValue }).then(function () {
        X.toast(contactValue.trim() ? 'Recapito di sicurezza salvato' : 'Recapito di sicurezza tolto');
        return load(data.limit).then(function () { X.render(); });
      }).catch(function (error) {
        el.disabled = false;
        X.toast((error && (error.message || error.error)) || 'Recapito non salvato', true);
      });
      return;
    }
    if (action === 'summary-download') {
      if (!data.system) {
        X.toast('Stato del sistema non ancora letto: riprova tra poco', true);
        return;
      }
      var text = summaryText(data.system, data.quotas);
      var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'fuel-coach-riepilogo-sistema.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      X.toast('Riepilogo del Sistema scaricato');
      return;
    }
    if (action === 'quota-preview') {
      var input = document.getElementById('quotaAthletes');
      var wanted = Number(input && input.value);
      if (!(wanted > 0)) { X.toast('Scrivi un tetto maggiore di zero', true); return; }
      el.disabled = true;
      load(wanted).then(function () { X.render(); });
      return;
    }
    if (action === 'repair') {
      var ids = Object.keys(data.chosen).filter(function (id) { return data.chosen[id]; });
      if (!ids.length) { X.toast('Spunta cosa riparare: senza scelta non si tocca niente', true); return; }
      FC.util.confirmDialog('Ripara quello che ho scelto',
        'Vengono sistemate solo le voci spuntate (' + ids.join(', ') + '). Una riparazione non tocca i dati buoni e non cancella niente che non sia già rotto.',
        'Ripara', function () {
          el.disabled = true;
          api('POST', '/api/admin/repairs', { ids: ids, confirm: true }).then(function (result) {
            data.repairs = result.plan || data.repairs;
            data.chosen = {};
            X.toast('Riparato: ' + ids.join(', '));
            return load(data.limit).then(function () { X.render(); });
          }).catch(function (error) {
            el.disabled = false;
            X.toast((error && (error.message || error.error)) || 'Riparazione non eseguita', true);
          });
        });
    }
  });

  window.FCAdmin = {
    pane: pane,
    providersCard: function () { return providersCard() || card('Servizi collegati', failure('system') || '<p class="hint">Lettura in corso…</p>'); },
    loadProviders: function () { return read('/api/admin/system', 'system'); },
    load: load,
    handoffPane: handoffPane,
    loadHandoff: loadHandoff,
    summaryText: summaryText,
    /* Si riparte da zero quando si apre di nuovo il pannello: una casella
       spuntata in una visita precedente non deve restare spuntata. */
    reset: function () { data = { system: null, quotas: null, repairs: null, handoff: null, errors: {}, chosen: {}, limit: 0 }; }
  };
})();
