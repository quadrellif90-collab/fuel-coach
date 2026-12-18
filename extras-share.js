/* Fuel Coach — condivisione verso l'app (Web Share Target, UX-10).
   Una pagina condivisa dal browser diventa una bozza da verificare: nota,
   ricetta o alimento. La condivisione non registra niente da sola — niente
   pasto, ricetta o alimento nuove — e la persona che l'ha condivisa la
   conferma o la scarta. Le bozze restano sul server e si ritrovano qui. */
(function () {
  'use strict';
  var FC = window.FC;
  if (!FC) return;
  var book = window.FCShareBook;
  if (!book) return;
  var esc = FC.util.esc;
  var api = FC.util.api;
  function toast(text, bad) { if (FC.util.toast) FC.util.toast(text, bad); }

  var payload = book.parse(window.location.search);
  var drafts = [];
  var kind = 'note';
  var created = false;
  var busy = false;
  var closed = false;
  var box = null;

  function session() { return !!(FC.getRole && FC.getRole()); }

  function loadDrafts() {
    if (!session()) return;
    api('GET', '/api/share-drafts').then(function (data) {
      drafts = data && Array.isArray(data.drafts) ? data.drafts : [];
      render();
    }).catch(function () { /* senza archivio restano le voci già lette */ });
  }

  /* L'accesso arriva dopo il caricamento della pagina (boot chiede la
     sessione al server): si aspetta che il ruolo ci sia, poi si leggono le
     bozze e si disegna il riquadro con la scelta del tipo. */
  var waits = 0;
  function waitSession() {
    if (session()) { render(); loadDrafts(); return; }
    if (waits >= 20) return;
    waits += 1;
    setTimeout(waitSession, 300);
  }

  function draftHtml(draft, index) {
    var status = draft.status === 'confirmed'
      ? '<span class="chip ok">Confermata</span>'
      : '<span class="chip warn">Da verificare</span>';
    return '<div class="saved-study"><div class="grow">' +
        '<div class="row wrap" style="gap:6px;margin-bottom:4px">' +
          '<span class="chip">' + esc(book.kindLabel(draft.kind)) + '</span>' + status +
          (draft.date ? '<span class="hint" style="margin:0">' + esc(draft.date) + '</span>' : '') +
        '</div>' +
        (draft.title ? '<b style="overflow-wrap:anywhere">' + esc(draft.title) + '</b>' : '') +
        (draft.text ? '<p class="hint" style="margin:6px 0">' + esc(draft.text) + '</p>' : '') +
        (draft.url ? '<p class="hint" style="margin:6px 0;word-break:break-all">' + esc(draft.url) + '</p>' : '') +
      '</div>' +
      '<div class="row wrap" style="gap:6px">' +
        (draft.status === 'draft'
          ? '<button class="btn sm primary" data-share="confirm" data-share-id="' + esc(draft.id) + '">Conferma</button>'
          : '') +
        '<button class="btn sm ghost danger" data-share="discard" data-share-id="' + esc(draft.id) + '">Scarta</button>' +
        '<button class="btn sm ghost" data-share="copy-draft" data-share-index="' + index + '">Copia il testo</button>' +
      '</div></div>';
  }

  function render() {
    if (closed) return;
    var showPayload = payload && !created;
    if (!showPayload && !drafts.length) {
      if (box) { box.remove(); box = null; }
      return;
    }
    if (!box) {
      box = document.createElement('div');
      box.setAttribute('data-share-box', '1');
      /* Sotto la finestra dei modali (80), i popover (70) e gli avvisi (90),
         sopra le barre fisse (40–45): il consenso ai termini resta davanti e
         cliccabile anche col riquadro acceso. */
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:60;max-width:520px;margin:0 auto';
      if (document.body) document.body.appendChild(box);
      else document.addEventListener('DOMContentLoaded', function () { if (document.body) document.body.appendChild(box); });
    }
    var kinds = book.KINDS.map(function (key) {
      return '<button class="btn sm' + (kind === key ? ' primary' : '') + '" data-share-kind="' + esc(key) + '">' +
        esc(book.kindLabel(key)) + '</button>';
    }).join('');
    var body = '';
    if (showPayload) {
      body += '<div data-share-payload="1">' +
        (payload.title ? '<b style="overflow-wrap:anywhere">' + esc(payload.title) + '</b>' : '') +
        (payload.text ? '<p class="hint" style="margin:6px 0">' + esc(payload.text) + '</p>' : '') +
        (payload.url ? '<p class="hint" style="margin:6px 0;word-break:break-all">' + esc(payload.url) + '</p>' : '') +
        (session()
          ? '<div class="row wrap" style="gap:6px;margin:8px 0">' + kinds + '</div>' +
            '<div class="row wrap" style="gap:6px">' +
              '<button class="btn sm primary" data-share="create">Crea bozza da verificare</button>' +
              '<button class="btn sm" data-share="copy">Copia il testo</button>' +
            '</div>'
          : '<div class="row wrap" style="gap:6px"><button class="btn sm" data-share="copy">Copia il testo</button></div>' +
            '<p class="hint" style="margin:8px 0 0">Accedi per salvarla come bozza da verificare.</p>') +
        (session()
          ? '<p class="hint" style="margin:8px 0 0">La condivisione crea una bozza da verificare: non registra niente da sola. Controlla il testo, poi confermala e copialo dove ti serve.</p>'
          : '') +
      '</div>';
    }
    if (session() && drafts.length) {
      body += '<h3 style="margin:12px 0 0;font-size:14px">Bozze da verificare</h3>' +
        drafts.map(draftHtml).join('');
    }
    box.innerHTML = '<div class="card" style="margin:0">' +
        '<div class="card-head"><h2 style="font-size:15px">' +
          (showPayload ? 'Condivisione ricevuta' : 'Bozze da verificare') + '</h2>' +
          '<button class="btn sm ghost" data-share="close">Chiudi</button></div>' +
        body +
      '</div>';
  }

  function copyText(text) {
    var write = navigator.clipboard && navigator.clipboard.writeText
      ? navigator.clipboard.writeText(String(text || ''))
      : Promise.reject(new Error('copia non disponibile'));
    write.then(function () { toast('Testo copiato'); })
      .catch(function () { toast('Copia non consentita: seleziona il testo', true); });
  }

  function act(action, el) {
    if (action === 'close') { closed = true; if (box) { box.remove(); box = null; } return; }
    if (action === 'copy') { copyText(payload ? payload.note : ''); return; }
    if (action === 'copy-draft') {
      var picked = drafts[+el.getAttribute('data-share-index')];
      if (picked) copyText(picked.note);
      return;
    }
    if (action === 'create') {
      if (busy || !payload) return;
      busy = true;
      api('POST', '/api/share-drafts', {
        kind: kind, title: payload.title, text: payload.text, url: payload.url
      }).then(function (data) {
        busy = false;
        drafts = data && Array.isArray(data.drafts) ? data.drafts : drafts;
        created = true;
        toast('Bozza creata: da verificare');
        render();
      }).catch(function (error) {
        busy = false;
        toast((error && error.message) || 'Bozza non salvata', true);
      });
      return;
    }
    if (action === 'confirm' || action === 'discard') {
      if (busy) return;
      busy = true;
      api('POST', '/api/share-drafts/' + action, { id: el.getAttribute('data-share-id') }).then(function (data) {
        busy = false;
        drafts = data && Array.isArray(data.drafts) ? data.drafts : drafts;
        toast(action === 'confirm' ? 'Bozza confermata' : 'Bozza scartata');
        render();
      }).catch(function (error) {
        busy = false;
        toast((error && error.message) || (action === 'confirm' ? 'Conferma non riuscita' : 'Scarto non riuscito'), true);
      });
    }
  }

  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-share]') : null;
    if (el) {
      event.preventDefault();
      act(el.getAttribute('data-share'), el);
      return;
    }
    var pick = event.target && event.target.closest ? event.target.closest('[data-share-kind]') : null;
    if (pick) {
      event.preventDefault();
      kind = book.kindOf(pick.getAttribute('data-share-kind'));
      render();
      return;
    }
    var dismiss = event.target && event.target.closest ? event.target.closest('[data-share-dismiss]') : null;
    if (dismiss) {
      event.preventDefault();
      created = true;
      render();
    }
  });

  render();
  waitSession();
})();
