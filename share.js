/* Fuel Coach — condivisione verso l'app (Web Share Target).
   Il browser consegna titolo, testo e link come parametri dell'indirizzo: qui
   si leggono, si limitano e si compongono in un testo da copiare, o in una
   bozza da verificare (nota, ricetta o alimento) che la persona conferma.
   Logica pura, la stessa nel browser e nei test: non tocca l'archivio e non
   registra nulla da sola. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCShareBook = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_TEXT = 2000;
  var MAX_TITLE = 120;
  var MAX_URL = 500;
  var KINDS = ['note', 'recipe', 'food'];
  var KIND_LABELS = { note: 'Nota', recipe: 'Ricetta', food: 'Alimento' };
  var MAX_DRAFTS = 40;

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

  function kindOf(value) {
    var kind = String(value == null ? '' : value).trim().toLowerCase();
    return KINDS.indexOf(kind) >= 0 ? kind : 'note';
  }

  function kindLabel(kind) {
    return KIND_LABELS[kindOf(kind)];
  }

  /* Il testo condiviso, ripulito come nell'indirizzo: titolo, testo e link. */
  function payloadOf(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var title = clean(input.title, MAX_TITLE);
    var text = clean(input.text, MAX_TEXT);
    var url = clean(input.url, MAX_URL);
    if (url && !isHttpUrl(url)) url = '';
    if (!title && !text && !url) return null;
    var payload = { title: title, text: text, url: url };
    payload.note = noteText(payload);
    return payload;
  }

  function parse(search) {
    var params = paramsOf(search);
    return payloadOf({ title: params.share_title, text: params.share_text, url: params.share_url });
  }

  /* La chiave della persona a cui appartiene la bozza: l'atleta per sé, lo staff
     per il proprio account (l'accesso storico `coach` compreso). */
  function ownerKeyOf(meta) {
    var m = meta && typeof meta === 'object' ? meta : {};
    var role = String(m.role || '');
    if (role === 'atleta') return m.athleteId ? 'a:' + String(m.athleteId) : '';
    var staffId = String(m.staffId || '');
    return 's:' + (staffId || role);
  }

  /* Una bozza da verificare nasce dalla condivisione: non è una registrazione
     (niente nota, ricetta o alimento) e resta qui finché la persona non la
     conferma o la scarta. `meta` porta identificativo, autore e proprietario. */
  function draftOf(payload, meta) {
    var m = meta && typeof meta === 'object' ? meta : {};
    var p = payloadOf(payload);
    var id = clean(m.id, 40);
    var ownerKey = ownerKeyOf(m);
    if (!p || !id || !ownerKey) return null;
    return {
      id: id,
      kind: kindOf(m.kind),
      title: p.title, text: p.text, url: p.url, note: p.note,
      author: clean(m.author, 20),
      athleteId: clean(m.athleteId, 40),
      staffId: clean(m.staffId, 40),
      ownerKey: ownerKey,
      status: 'draft',
      date: clean(m.date, 10),
      created: Number(m.now) || 0,
      confirmedAt: 0,
      confirmedBy: ''
    };
  }

  function cleanDraft(raw) {
    var input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
    if (!input) return null;
    var id = clean(input.id, 40);
    var ownerKey = clean(input.ownerKey, 60);
    if (!id || !ownerKey) return null;
    var p = payloadOf(input);
    return {
      id: id,
      kind: kindOf(input.kind),
      title: p ? p.title : '',
      text: p ? p.text : '',
      url: p ? p.url : '',
      note: p ? p.note : '',
      author: clean(input.author, 20),
      athleteId: clean(input.athleteId, 40),
      staffId: clean(input.staffId, 40),
      ownerKey: ownerKey,
      status: input.status === 'confirmed' ? 'confirmed' : 'draft',
      date: clean(input.date, 10),
      created: Number(input.created) || 0,
      confirmedAt: Number(input.confirmedAt) || 0,
      confirmedBy: clean(input.confirmedBy, 20)
    };
  }

  /* Le bozze che una persona vede: le proprie; l'amministratore le vede tutte.
     Il limite di MAX_DRAFTS vale per persona: l'amministratore non si taglia
     alle ultime 40 in tutto, altrimenti le più vecchie sparirebbero dalla sua
     lista. */
  function visibleDrafts(list, session) {
    var who = session && typeof session === 'object' ? session : {};
    var rows = (Array.isArray(list) ? list : []).map(cleanDraft).filter(Boolean);
    if (who.role === 'admin') return rows;
    var key = ownerKeyOf(who);
    if (!key) return [];
    return rows.filter(function (row) { return row.ownerKey === key; }).slice(-MAX_DRAFTS);
  }

  function confirmDraft(draft, meta) {
    var row = cleanDraft(draft);
    if (!row || row.status !== 'draft') return null;
    var m = meta && typeof meta === 'object' ? meta : {};
    return Object.assign({}, row, {
      status: 'confirmed',
      confirmedAt: Number(m.now) || Date.now(),
      confirmedBy: clean(m.by, 20)
    });
  }

  return {
    MAX_TEXT: MAX_TEXT,
    MAX_TITLE: MAX_TITLE,
    MAX_URL: MAX_URL,
    KINDS: KINDS,
    KIND_LABELS: KIND_LABELS,
    MAX_DRAFTS: MAX_DRAFTS,
    clean: clean,
    isHttpUrl: isHttpUrl,
    paramsOf: paramsOf,
    noteText: noteText,
    parse: parse,
    kindOf: kindOf,
    kindLabel: kindLabel,
    payloadOf: payloadOf,
    ownerKeyOf: ownerKeyOf,
    draftOf: draftOf,
    cleanDraft: cleanDraft,
    visibleDrafts: visibleDrafts,
    confirmDraft: confirmDraft
  };
});
