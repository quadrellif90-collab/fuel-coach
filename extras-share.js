/* Fuel Coach — cosa arriva quando si condivide una pagina dal browser.
   Il riquadro mostra quello che il browser ha passato e lo rende copiabile:
   l'app non registra niente da sola, perché una pagina condivisa non è un
   pasto e non sappiamo cosa l'atleta volesse farne. */
(function () {
  'use strict';
  var FC = window.FC;
  if (!FC) return;
  var book = window.FCShareBook;
  if (!book) return;
  var payload = book.parse(window.location.search);
  if (!payload) return;

  var esc = FC.util.esc;
  function toast(text, bad) { if (FC.util.toast) FC.util.toast(text, bad); }

  var box = document.createElement('div');
  box.setAttribute('data-share-box', '1');
  box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:9999;max-width:520px;margin:0 auto';
  box.innerHTML = '<div class="card" style="margin:0">' +
      '<div class="card-head"><h2 style="font-size:15px">Condivisione ricevuta</h2>' +
        '<button class="btn sm ghost" data-share="close">Chiudi</button></div>' +
      (payload.title ? '<b>' + esc(payload.title) + '</b>' : '') +
      (payload.text ? '<p class="hint" style="margin:6px 0">' + esc(payload.text) + '</p>' : '') +
      (payload.url ? '<p class="hint" style="margin:6px 0;word-break:break-all">' + esc(payload.url) + '</p>' : '') +
      '<div class="row wrap" style="gap:8px">' +
        '<button class="btn sm" data-share="copy">Copia il testo</button>' +
        (payload.url ? '<a class="btn sm ghost" href="' + esc(payload.url) + '" target="_blank" rel="noopener noreferrer">Apri il link</a>' : '') +
      '</div>' +
      '<p class="hint" style="margin:8px 0 0">Non è stato registrato niente: il testo resta qui perché tu lo copi dove ti serve.</p>' +
    '</div>';

  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-share]') : null;
    if (!el) return;
    var action = el.getAttribute('data-share');
    if (action === 'close') {
      event.preventDefault();
      box.remove();
      return;
    }
    if (action === 'copy') {
      event.preventDefault();
      var write = navigator.clipboard && navigator.clipboard.writeText
        ? navigator.clipboard.writeText(payload.note)
        : Promise.reject(new Error('copia non disponibile'));
      write.then(function () { toast('Testo copiato'); })
        .catch(function () { toast('Copia non consentita: seleziona il testo', true); });
    }
  });

  if (document.body) document.body.appendChild(box);
  else document.addEventListener('DOMContentLoaded', function () { if (document.body) document.body.appendChild(box); });
})();
