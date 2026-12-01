/* Fuel Coach — condivisione verso l'app (Web Share Target).
   Il browser consegna titolo, testo e link come parametri dell'indirizzo: qui
   si leggono, si limitano e si compongono in un testo da copiare. Logica pura,
   la stessa nel browser e nei test: non tocca l'archivio e non registra nulla
   da sola. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCShareBook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_TEXT = 2000;
  var MAX_TITLE = 120;
  var MAX_URL = 500;

  function clean(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
  }

  /* Solo indirizzi http/https: uno «javascript:» condiviso non deve diventare
     un link da aprire. */
  function isHttpUrl(value) {
    return /^https?:\/\/[^\s]{4,500}$/i.test(String(value || ''));
  }

  function paramsOf(search) {
    var out = {};
    var params = new URLSearchParams(String(search == null ? '' : search).replace(/^\?/, ''));
    params.forEach(function (value, key) { out[key] = value; });
    return out;
  }

  function noteText(payload) {
    var p = payload && typeof payload === 'object' ? payload : {};
    var parts = [];
    if (p.title) parts.push(String(p.title).slice(0, MAX_TITLE));
    if (p.text) parts.push(String(p.text).slice(0, MAX_TEXT));
    if (p.url) parts.push(String(p.url).slice(0, MAX_URL));
    return parts.join('\n').slice(0, MAX_TEXT);
  }

  /* Null quando non c'è niente di condiviso: la pagina si apre come sempre. */
  function parse(search) {
    var params = paramsOf(search);
    var title = clean(params.share_title, MAX_TITLE);
    var text = clean(params.share_text, MAX_TEXT);
    var url = clean(params.share_url, MAX_URL);
    if (url && !isHttpUrl(url)) url = '';
    if (!title && !text && !url) return null;
    var payload = { title: title, text: text, url: url };
    payload.note = noteText(payload);
    return payload;
  }

  return {
    MAX_TEXT: MAX_TEXT,
    MAX_TITLE: MAX_TITLE,
    MAX_URL: MAX_URL,
    clean: clean,
    isHttpUrl: isHttpUrl,
    paramsOf: paramsOf,
    noteText: noteText,
    parse: parse
  };
});
