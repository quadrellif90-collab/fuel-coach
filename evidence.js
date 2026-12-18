/* Fuel Coach — evidenze PubMed legate ai contesti decisionali: schemi,
   alimenti, ricette, protocolli gara e note sull'andamento.
   Logica pura e condivisa fra server e browser (come health.js): il server
   valida e conserva, l'interfaccia disegna con le stesse regole.
   Un'evidenza salvata si ritrova dal contesto a cui è legata. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.FCEvidence = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var KINDS = ['schemes', 'foods', 'recipes', 'protocols', 'notes'];
  var LABELS = {
    schemes: 'Schema',
    foods: 'Alimento',
    recipes: 'Ricetta',
    protocols: 'Protocollo gara',
    notes: 'Nota'
  };
  var MAX_LINKS = 40;
  var MAX_STUDIES = 12;
  var MAX_TITLE = 400;

  function text(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max || 200);
  }

  function pmidOf(study) {
    var pmid = study && study.pmid != null ? String(study.pmid).trim() : '';
    return /^\d{1,12}$/.test(pmid) ? pmid : '';
  }

  /* L'identificativo stabile di un'evidenza: `id` se c'è, altrimenti il PMID
     con prefisso. Lo stesso calcolo sta in `statepatch.js` (`keyOf`), così il
     salvataggio per differenza riconosce anche le evidenze salvate prima. */
  function studyId(study) {
    if (!study || typeof study !== 'object') return '';
    if (study.id != null && String(study.id)) return String(study.id);
    var pmid = pmidOf(study);
    return pmid ? 'pmid_' + pmid : '';
  }

  /* L'indirizzo della scheda PubMed si costruisce dal PMID: un link salvato
     non può puntare altrove (né a `javascript:`). */
  function pubmedUrl(study) {
    var pmid = pmidOf(study);
    return pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/' : '';
  }

  function cleanLinks(raw) {
    var out = {};
    KINDS.forEach(function (kind) { out[kind] = []; });
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    KINDS.forEach(function (kind) {
      var rows = Array.isArray(raw[kind]) ? raw[kind] : [];
      for (var i = 0; i < rows.length && out[kind].length < MAX_LINKS; i += 1) {
        if (typeof rows[i] !== 'string' && typeof rows[i] !== 'number') continue;
        var id = text(rows[i], 120);
        if (id && out[kind].indexOf(id) < 0) out[kind].push(id);
      }
    });
    return out;
  }

  function linksOf(study) {
    return cleanLinks(study && typeof study === 'object' ? study.links : null);
  }

  /* Collega e toglie restituiscono una copia dell'evidenza: lo stato vecchio
     non si tocca, e un collegamento doppio non si ripete. */
  function link(study, kind, targetId) {
    if (!study || typeof study !== 'object' || KINDS.indexOf(kind) < 0) return null;
    var id = text(targetId, 120);
    if (!id) return null;
    var links = linksOf(study);
    if (links[kind].indexOf(id) < 0 && links[kind].length < MAX_LINKS) links[kind].push(id);
    return Object.assign({}, study, { links: links });
  }

  function unlink(study, kind, targetId) {
    if (!study || typeof study !== 'object' || KINDS.indexOf(kind) < 0) return null;
    var id = text(targetId, 120);
    if (!id) return null;
    var links = linksOf(study);
    links[kind] = links[kind].filter(function (row) { return row !== id; });
    return Object.assign({}, study, { links: links });
  }

  /* Lo schema, l'alimento e la ricetta si trovano nel loro elenco. Il
     protocollo gara e la nota stanno sull'atleta: il loro bersaglio porta
     l'atleta davanti (`a_1:race_2`, `a_1:an_3`), perché un id da solo non
     basta a ritrovarli. */
  function targetKey(kind, athleteId, id) {
    if (kind === 'protocols' || kind === 'notes') return text(athleteId, 80) + ':' + text(id, 80);
    return text(id, 120);
  }

  /* Una citazione salvata si ripulisce prima di entrare nell'archivio: PMID
     numerico, titolo e rivista limitati, autori fino a otto, collegamenti
     noti e niente campi che non si conoscono persi. */
  function cleanStudy(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    var pmid = pmidOf(raw);
    var id = raw.id != null ? text(raw.id, 80) : '';
    if (!pmid && !id) return null;
    var study = Object.assign({}, raw);
    if (pmid) {
      study.pmid = pmid;
      study.id = 'pmid_' + pmid;
      study.url = 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/';
    } else {
      study.id = id;
      study.url = /^https:\/\//i.test(String(raw.url || '')) ? text(raw.url, 300) : '';
    }
    study.title = text(raw.title, MAX_TITLE) || 'Titolo non disponibile';
    study.year = /^\d{4}$/.test(String(raw.year || '').trim()) ? String(raw.year).trim() : '';
    study.journal = text(raw.journal, 200);
    study.doi = text(raw.doi, 200);
    study.authors = (Array.isArray(raw.authors) ? raw.authors : [])
      .filter(function (author) { return typeof author === 'string' || typeof author === 'number'; })
      .map(function (author) { return text(author, 120); }).filter(Boolean).slice(0, 8);
    study.links = cleanLinks(raw.links);
    return study;
  }

  function rowsOf(rows) { return Array.isArray(rows) ? rows : []; }

  function byId(rows, id) {
    var wanted = String(id == null ? '' : id);
    return rowsOf(rows).find(function (row) { return row && String(row.id) === wanted; }) || null;
  }

  /* Un collegamento si mostra con il nome del contesto; uno che non c'è più
     resta visibile come mancante, così si può togliere. */
  function resolve(state, kind, targetId) {
    var id = text(targetId, 120);
    if (!id || KINDS.indexOf(kind) < 0) return null;
    var source = state && typeof state === 'object' ? state : {};
    if (kind === 'schemes' || kind === 'foods' || kind === 'recipes') {
      var row = byId(source[kind], id);
      return { kind: kind, targetId: id, label: LABELS[kind], name: row ? text(row.name, 120) : '', missing: !row };
    }
    var cut = id.indexOf(':');
    var athleteId = cut < 0 ? '' : id.slice(0, cut);
    var rowId = cut < 0 ? '' : id.slice(cut + 1);
    var athlete = byId(source.athletes, athleteId);
    var who = athlete ? text(athlete.name, 80) : '';
    if (kind === 'protocols') {
      var race = athlete ? byId(athlete.raceStrategies, rowId) : null;
      return {
        kind: kind, targetId: id, label: LABELS[kind],
        name: who + (race ? ' · ' + text(race.title || race.date, 100) : ''),
        missing: !race
      };
    }
    var note = athlete ? byId(athlete.annotations, rowId) : null;
    var message = athlete && !note ? byId(athlete.notes, rowId) : null;
    var detail = note ? text(note.date, 10) + ' · ' + text(note.text, 80)
      : (message ? text(message.date, 10) + ' · ' + text(message.text, 80) : '');
    return {
      kind: kind, targetId: id, label: LABELS[kind],
      name: who + (detail ? ' · ' + detail : ''),
      missing: !note && !message
    };
  }

  /* Le evidenze legate a un contesto, nell'ordine in cui sono state salvate. */
  function linkedStudies(state, kind, targetId) {
    var id = text(targetId, 120);
    var rows = state && Array.isArray(state.savedStudies) ? state.savedStudies : [];
    if (!id || KINDS.indexOf(kind) < 0) return { total: 0, studies: [] };
    var hits = rows.filter(function (study) {
      return study && typeof study === 'object' && linksOf(study)[kind].indexOf(id) >= 0;
    });
    return { total: hits.length, studies: hits.slice(0, MAX_STUDIES) };
  }

  /* I contesti a cui un'evidenza è legata, per ritrovarli dalla libreria. */
  function studyTargets(state, study) {
    var links = linksOf(study);
    var out = [];
    KINDS.forEach(function (kind) {
      links[kind].forEach(function (id) {
        var row = resolve(state, kind, id);
        if (row) out.push(row);
      });
    });
    return out;
  }

  return {
    KINDS: KINDS,
    LABELS: LABELS,
    MAX_LINKS: MAX_LINKS,
    MAX_STUDIES: MAX_STUDIES,
    pmidOf: pmidOf,
    studyId: studyId,
    pubmedUrl: pubmedUrl,
    cleanLinks: cleanLinks,
    linksOf: linksOf,
    link: link,
    unlink: unlink,
    targetKey: targetKey,
    cleanStudy: cleanStudy,
    resolve: resolve,
    linkedStudies: linkedStudies,
    studyTargets: studyTargets
  };
});
