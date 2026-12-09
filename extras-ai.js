/* Fuel Coach — l'assistente AI nella scheda dell'atleta, per chi ha quell'ambito.
   Tre cose, in un riquadro solo:
   - **accendi**: collega il tuo account del fornitore (OpenRouter, con PKCE) o
     incolla la tua chiave; la chiave resta cifrata sul server, legata a te;
   - **proponi**: una richiesta scritta in italiano, l'ambito che spetta al ruolo
     (il nutrizionista la nutrizione, il coach l'allenamento) e la proposta che
     torna indietro con gli alimenti o i giorni veri;
   - **decidi**: approva o rifiuta. Finché non approvi, niente è cambiato;
   - **oggi, calcolato**: i conti del giorno per quell'atleta, senza AI, che si
     aggiornano da soli (fabbisogno dallo schema, registrato dal diario, acqua,
     peso, minuti degli ultimi sette giorni e cosa manca).
   Una richiesta sola per atleta e un'attesa di mezzo minuto dopo un errore: con
   il disegno che richiede a ogni passaggio, una rotta che non risponde faceva
   ripartire le richieste senza fine. */
(function () {
  'use strict';
  var FC = window.FC;
  if (!FC) return;
  var esc = FC.util.esc;
  var api = FC.util.api;

  var RETRY_MS = 30000;
  var cache = { key: '', status: null, proposals: [], brief: null, loaded: false, loading: false, failedAt: 0, busy: false };

  var LOADS = ['riposo', 'leggero', 'moderato', 'intenso', 'molto', 'gara'];
  var DAYS = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica'];

  function toast(text, bad) { if (FC.util.toast) FC.util.toast(text, bad); }
  function role() { return FC.getRole ? FC.getRole() : ''; }

  function reset(athleteId) {
    if (athleteId && cache.key === athleteId) return;
    cache.key = String(athleteId || '');
    cache.status = null;
    cache.proposals = [];
    cache.brief = null;
    cache.loaded = false;
    cache.failedAt = 0;
  }

  /* Con un atleta si leggono proposte e conti; senza atleta (il proprio profilo)
     basta lo stato personale: la chiave è di chi guarda, non di un atleta. */
  function load(athleteId) {
    if (cache.loading) return;
    cache.loading = true;
    var wanted = String(athleteId || '');
    var proposalsTask = wanted
      ? api('GET', '/api/ai/proposals?athleteId=' + encodeURIComponent(wanted)).catch(function () { return null; })
      : api('GET', '/api/ai/status').then(function (status) { return { status: status, proposals: [] }; }).catch(function () { return null; });
    var briefTask = wanted
      ? api('GET', '/api/auto/daily?athleteId=' + encodeURIComponent(wanted)).catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([proposalsTask, briefTask]).then(function (results) {
      var proposals = results[0];
      var brief = results[1];
      if (!proposals && !brief) {
        cache.failedAt = Date.now();
        return;
      }
      if (proposals) {
        cache.status = proposals.status || null;
        cache.proposals = proposals.proposals || [];
      }
      if (brief) cache.brief = brief;
      cache.loaded = true;
      cache.failedAt = 0;
    }).catch(function () {
      cache.failedAt = Date.now();
    }).then(function () {
      cache.loading = false;
      refreshSelf();
      if (FC.util.render) FC.util.render();
    });
  }

  /* ---------------- oggi, calcolato ---------------- */
  function briefBlock() {
    var brief = cache.brief;
    if (!brief || brief.error) {
      return '<div class="hint">' + (cache.failedAt ? 'Conti del giorno non disponibili in questo momento.' : 'Calcolo i conti del giorno…') + '</div>';
    }
    var targets = brief.targets || {};
    var logged = brief.logged || {};
    var hydration = brief.hydration || {};
    var weight = brief.weight || {};
    var rows = [
      ['Carico di oggi', esc(brief.load) + (brief.schemeName ? ' · ' + esc(brief.schemeName) : ' · nessuno schema')],
      ['Fabbisogno dello schema', esc(targets.kcal) + ' kcal · P ' + esc(targets.p) + ' · C ' + esc(targets.c) + ' · G ' + esc(targets.fat)],
      ['Registrato oggi', esc(logged.entries) + ' voci · ' + esc(logged.kcal) + ' kcal · P ' + esc(logged.p) + ' · C ' + esc(logged.c) + ' · G ' + esc(logged.fat)],
      ['Acqua', esc(hydration.ml) + ' ml su ' + esc(hydration.targetMl) + ' ml'],
      ['Peso', weight.last ? esc(weight.last) + ' kg' + (weight.delta === null || weight.delta === undefined ? '' : ' · ' + (weight.delta > 0 ? '+' : '') + esc(weight.delta) + ' kg') : 'nessuna misura'],
      ['Allenamento (7 giorni)', esc(brief.trainingMinutes7) + ' minuti']
    ].map(function (row) {
      return '<div class="list-row"><div class="hint" style="margin:0">' + row[0] + '</div><div>' + row[1] + '</div></div>';
    }).join('');
    var missing = (brief.missing || []).length
      ? '<div class="hint" style="margin-top:8px">Manca: ' + esc(brief.missing.join(' · ')) + '</div>'
      : '<div class="hint" style="margin-top:8px">Nessun dato mancante per oggi.</div>';
    return rows + missing;
  }

  /* ---------------- proposte ---------------- */
  function proposalRow(row) {
    var title = row.payload && row.payload.title ? row.payload.title : 'Proposta';
    var note = row.note ? '<div class="hint" style="margin:4px 0 0">' + esc(row.note) + '</div>' : '';
    var unknown = row.unknown ? '<span class="chip">' + esc(row.unknown) + ' voci scartate</span>' : '';
    var day = row.payload && row.payload.assignDay !== null && row.payload.assignDay !== undefined
      ? '<span class="chip">' + esc(DAYS[row.payload.assignDay] || '') + '</span>' : '';
    /* Alimenti nuovi: restano nella proposta finché non si approva. I valori
       sono proposti, non verificati: la scheda lo dice, non lo nasconde. */
    var newFoods = row.payload && Array.isArray(row.payload.foods) ? row.payload.foods : [];
    var foods = newFoods.length
      ? '<div class="hint" style="margin:4px 0 0">Alimenti nuovi, in libreria solo se approvi: ' +
        newFoods.map(function (food) {
          return esc(food.name) + ' (' + esc(food.kcal) + ' kcal · P ' + esc(food.p) + ' · C ' + esc(food.c) + ' · G ' + esc(food.fat) + ')';
        }).join(' · ') + '. Valori proposti: controllali.</div>'
      : '';
    return '<div class="list-row" style="align-items:flex-start">' +
        '<div class="grow"><b>' + esc(title) + '</b>' +
          '<div class="hint" style="margin:0">' + esc(row.summary) + '</div>' + note + foods + '</div>' +
        '<div class="row wrap" style="gap:6px;justify-content:flex-end;flex:0 0 auto">' + day + unknown +
          '<button class="btn sm" data-ai="approve" data-id="' + esc(row.id) + '">Approva</button>' +
          '<button class="btn sm ghost" data-ai="reject" data-id="' + esc(row.id) + '">Rifiuta</button>' +
        '</div></div>';
  }

  function proposalsBlock() {
    if (!cache.proposals.length) return '<div class="hint">Nessuna proposta in attesa: quello che l’assistente scrive resta qui finché non lo approvi.</div>';
    return cache.proposals.map(proposalRow).join('');
  }

  /* La chiave del fornitore è della persona, non del servizio: ognuno mette la
     propria, la vede mascherata e può toglierla. Senza, l'assistente è spento —
     ma i conti del giorno funzionano lo stesso. */
  function keyBlock(status) {
    if (!status) return '';
    var masked = status.masked || '';
    return '<div class="section-title" style="margin:0 0 6px">La tua chiave del fornitore</div>' +
      '<p class="hint" style="margin:0 0 8px">La chiave è <b>tua</b>: resta sigillata sul tuo account e la vedi solo tu, mascherata. Nessun altro la legge.' +
        (masked
          ? ' In uso ora: <b>' + esc(masked) + '</b>' + (status.model ? ' · ' + esc(status.model) : '') + '.'
          : ' Nessuna chiave salvata: senza, l’assistente resta spento.') + '</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Chiave API</span><input class="input" type="password" autocomplete="off" spellcheck="false" data-ai-key placeholder="' +
          (masked ? 'lascia vuoto per non cambiarla' : 'incolla qui la chiave del fornitore') + '"></label>' +
        '<label class="field"><span>Modello</span><input class="input" data-ai-model placeholder="gpt-4o-mini" value="' + esc(status.model || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>Indirizzo del fornitore (facoltativo)</span><input class="input" data-ai-base placeholder="https://api.openai.com/v1"></label>' +
      '<div class="row wrap" style="gap:8px">' +
        '<button class="btn sm" data-ai="save-key">' + (masked ? 'Sostituisci la chiave' : 'Salva la chiave') + '</button>' +
        (masked ? '<button class="btn sm ghost" data-ai="clear-key">Togli la mia chiave</button>' : '') +
      '</div>';
  }

  /* Accesso con il proprio account alla piattaforma dell'assistente: niente
     chiave da incollare. La chiave che il fornitore restituisce resta cifrata
     sul server, legata a chi ha fatto l'accesso. */
  function loginBlock(status) {
    if (!status || !Array.isArray(status.login) || !status.login.length) return '';
    if (!Array.isArray(status.domains) || !status.domains.length) return '';
    var connected = status.configured && status.method === 'login';
    var rows = status.login.map(function (row) {
      return '<div class="list-row">' +
        '<div class="grow"><b>' + esc(row.label) + '</b>' +
        '<div class="hint" style="margin:0">' + esc(row.note || '') +
        (row.cost ? ' · ' + esc(row.cost) : '') + '</div></div>' +
        (connected
          ? '<span class="chip">collegato' + (status.masked ? ' · ' + esc(status.masked) : '') + '</span>'
          : '<button class="btn sm primary" data-ai="connect" data-provider="' + esc(row.key) + '">Collega ' + esc(row.label) + '</button>') +
        '</div>';
    }).join('');
    return '<div class="section-title" style="margin:0 0 6px">Collega il tuo account</div>' +
      '<p class="hint" style="margin:0 0 8px">Entra nel tuo account ' + esc(status.login[0].label) +
        ': la chiave la crea la piattaforma per questa app e non passa dal browser. ' +
        (connected ? 'Puoi scollegarla quando vuoi.' : 'Se preferisci, incolla la chiave qui sotto.') + '</p>' +
      rows +
      (connected ? '<div class="row wrap" style="gap:8px;margin-top:8px">' +
        '<button class="btn sm ghost" data-ai="disconnect">Scollega l’account</button></div>' : '');
  }

  function formBlock(status) {
    if (!status) return '<div class="hint">Carico lo stato dell’assistente…</div>';
    var domains = status && Array.isArray(status.domains) ? status.domains : [];
    if (!domains.length) {
      return '<div class="hint">Il tuo ruolo non propone piani: la nutrizione spetta al nutrizionista, l’allenamento al coach.</div>';
    }
    if (status.configured && status.endpointAllowed === false) {
      return '<p class="hint" style="margin:0">L’indirizzo del fornitore salvato non è più ammesso dal server: cambialo nel riquadro «La tua chiave del fornitore» o togli la chiave. Finché non lo cambi, l’assistente non propone.</p>';
    }
    if (!status || !status.configured) {
      return '<p class="hint" style="margin:0">Assistente spento: collega il tuo account qui sotto, oppure incolla la tua chiave del fornitore. I conti del giorno qui sotto funzionano lo stesso.</p>';
    }
    var kindOptions = domains.map(function (domain) {
      return '<option value="' + domain + '">' + (domain === 'nutrition' ? 'Nutrizione (schema)' : 'Allenamento (settimana)') + '</option>';
    }).join('');
    var dayOptions = '<option value="">— nessun giorno</option>' + DAYS.map(function (name, index) {
      return '<option value="' + index + '">' + name + '</option>';
    }).join('');
    /* Modificare uno schema che esiste è diverso dal crearne uno: la scelta è
       della persona, e senza approvazione non cambia niente. */
    var state = FC.getState ? FC.getState() : null;
    var schemes = state && Array.isArray(state.schemes) ? state.schemes.slice(-60) : [];
    var schemeOptions = '<option value="">— crea uno schema nuovo —</option>' + schemes.map(function (scheme) {
      return '<option value="' + esc(scheme.id) + '">' + esc(scheme.name || scheme.id) + (scheme.load ? ' · ' + esc(scheme.load) : '') + '</option>';
    }).join('');
    return '<p class="hint" style="margin:0 0 8px">Scrivi cosa ti serve. L’assistente usa gli alimenti e i giorni che esistono e può <b>proporre alimenti nuovi</b> con i valori per 100 g: quelli entrano in libreria solo se approvi, segnati come non verificati. Quello che propone senza valori viene scartato. <b>Niente entra nel piano finché non approvi</b>, e ad applicarlo sei tu.</p>' +
      '<div class="grid g2">' +
        '<label class="field"><span>Ambito</span><select class="input" data-ai-kind>' + kindOptions + '</select></label>' +
        '<label class="field"><span>Giorno da assegnare</span><select class="input" data-ai-day>' + dayOptions + '</select></label>' +
      '</div>' +
      '<label class="field"><span>Piano da modificare (nutrizione)</span><select class="input" data-ai-scheme>' + schemeOptions + '</select></label>' +
      '<label class="field"><span>Cosa deve proporre</span><textarea class="input" rows="2" data-ai-brief placeholder="Esempio: una giornata di carico intenso con colazione, pranzo e cena, 60 g di carboidrati all’ora"></textarea></label>' +
      '<label class="field" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" data-ai-preset><span style="margin:0">Usa come predefinito del carico (solo nutrizione)</span></label>' +
      '<button class="btn" data-ai="generate"' + (cache.busy ? ' disabled' : '') + '>' + (cache.busy ? 'L’assistente sta scrivendo…' : 'Genera proposta') + '</button>';
  }

  /* La connessione è **della persona**: sta nel proprio profilo, e nessuno vede
     quella di un altro. Lo staff la trova in «Il mio profilo» (menu Altro),
     l'atleta nella scheda Profilo del suo spazio. */
  function connectionCard() {
    if (!cache.loaded && !cache.loading && (!cache.failedAt || Date.now() - cache.failedAt >= RETRY_MS)) load('');
    return '<div class="card"><div class="card-head"><h2>Il mio assistente AI</h2>' +
        '<span class="chip">' + (cache.status && cache.status.configured ? 'acceso' : 'spento') + '</span></div>' +
      '<div id="aiSelfHost">' + selfBody() + '</div></div>';
  }

  function selfBody() {
    var status = cache.status;
    if (!status) return '<div class="hint">Carico lo stato dell’assistente…</div>';
    return '<p class="hint" style="margin:0 0 10px">La chiave è <b>tua</b>: resta sigillata sul tuo account e la vedi solo tu. Nessuno legge quella degli altri, nemmeno l’amministratore, che vede soltanto se l’hai collegata.</p>' +
      loginBlock(status) + keyBlock(status) +
      (cache.failedAt ? '<button class="btn sm ghost" style="margin-top:8px" data-ai="retry">Riprova</button>' : '');
  }

  /* Il riquadro del proprio profilo si ridisegna da solo dopo un'azione: in una
     finestra modale `FC.util.render()` non lo raggiunge. */
  function refreshSelf() {
    var node = document.getElementById('aiSelfHost');
    if (node) node.innerHTML = selfBody();
  }

  /* Proporre per un atleta: sta nella scheda dell'atleta, dove si lavora. Qui
     non ci sono chiavi né indirizzi: quelli stanno nel profilo della persona. */
  function proposalCard(a) {
    if (!a) return '';
    if (cache.key !== a.id) reset(a.id);
    if (!cache.loaded && !cache.loading && (!cache.failedAt || Date.now() - cache.failedAt >= RETRY_MS)) load(a.id);
    var status = cache.status;
    var ambito = status && Array.isArray(status.domains) && status.domains.length
      ? status.domains.map(function (domain) { return domain === 'nutrition' ? 'nutrizione' : 'allenamento'; }).join(' e ')
      : 'nessun ambito';
    return '<div class="card"><div class="card-head"><h2>Assistente AI</h2>' +
        '<span class="chip">' + esc(ambito) + (status && status.configured ? ' · acceso' : ' · spento') + '</span></div>' +
        '<p class="hint" style="margin:0 0 10px">L’assistente è tuo: la chiave o l’account collegato si impostano in <b>Il mio profilo</b>. Qui si propone per questo atleta, e niente entra nel piano senza il tuo «Approva».</p>' +
      formBlock(status) +
      '<div class="section-title" style="margin:14px 0 6px">Proposte in attesa</div>' +
      proposalsBlock() +
      '<div class="section-title" style="margin:14px 0 6px">Oggi, calcolato</div>' +
      '<p class="hint" style="margin:0 0 6px">Conti del giorno senza AI: dallo schema assegnato e da quello che l’atleta ha registrato. Se un dato manca, lo dice invece di stimarlo.</p>' +
      briefBlock() +
      (cache.failedAt ? '<button class="btn sm ghost" style="margin-top:8px" data-ai="retry">Riprova</button>' : '') +
      '</div>';
  }

  /* L'atleta: nel proprio Profilo trova la sua connessione e le proposte per sé,
     in un riquadro solo — due riquadri facevano partire due letture che si
     svuotavano a vicenda. */
  function ownCard(a) {
    if (!a) return connectionCard();
    if (cache.key !== a.id) reset(a.id);
    if (!cache.loaded && !cache.loading && (!cache.failedAt || Date.now() - cache.failedAt >= RETRY_MS)) load(a.id);
    var status = cache.status;
    var ambito = status && Array.isArray(status.domains) && status.domains.length
      ? status.domains.map(function (domain) { return domain === 'nutrition' ? 'nutrizione' : 'allenamento'; }).join(' e ')
      : 'nessun ambito';
    return '<div class="card"><div class="card-head"><h2>Il mio assistente AI</h2>' +
        '<span class="chip">' + esc(ambito) + (status && status.configured ? ' · acceso' : ' · spento') + '</span></div>' +
        '<div id="aiSelfHost">' + selfBody() + '</div>' +
      formBlock(status) +
      '<div class="section-title" style="margin:14px 0 6px">Proposte in attesa</div>' +
      proposalsBlock() +
      '<div class="section-title" style="margin:14px 0 6px">Oggi, calcolato</div>' +
      '<p class="hint" style="margin:0 0 6px">Conti del giorno senza AI: dallo schema assegnato e da quello che hai registrato. Se un dato manca, lo dice invece di stimarlo.</p>' +
      briefBlock() +
      (cache.failedAt ? '<button class="btn sm ghost" style="margin-top:8px" data-ai="retry">Riprova</button>' : '') +
      '</div>';
  }

  /* Nome storico: la scheda dell'atleta non porta più le chiavi. */
  function staffCard(a) {
    return proposalCard(a);
  }

  function valueOf(selector) {
    var el = document.querySelector(selector);
    return el ? el.value : '';
  }

  function generate() {
    if (cache.busy) return;
    var athleteId = cache.key;
    var kind = valueOf('[data-ai-kind]') || 'training';
    var brief = String(valueOf('[data-ai-brief]') || '').trim();
    var presetEl = document.querySelector('[data-ai-preset]');
    var dayEl = document.querySelector('[data-ai-day]');
    var schemeEl = document.querySelector('[data-ai-scheme]');
    var payload = {
      athleteId: athleteId,
      kind: kind,
      brief: brief,
      asPreset: !!(presetEl && presetEl.checked),
      assignDay: dayEl && dayEl.value !== '' ? Number(dayEl.value) : null,
      replaceSchemeId: schemeEl && schemeEl.value ? schemeEl.value : ''
    };
    cache.busy = true;
    if (FC.util.render) FC.util.render();
    api('POST', '/api/ai/proposal', payload).then(function (res) {
      cache.busy = false;
      cache.loaded = false;
      if (res && res.proposal) {
        cache.proposals = [res.proposal].concat(cache.proposals || []);
      }
      toast('Proposta pronta: leggila e decide tu');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) {
      cache.busy = false;
      toast((error && (error.message || error.error)) || 'Proposta non generata', true);
      if (FC.util.render) FC.util.render();
    });
  }

  function decide(kind, proposalId) {
    var row = (cache.proposals || []).filter(function (item) { return item.id === proposalId; })[0] || null;
    var fresh = row && row.payload && Array.isArray(row.payload.foods) ? row.payload.foods.length : 0;
    var ask = kind === 'approve'
      ? 'Approvare la proposta? Da questo momento entra nel piano dell’atleta.' +
        (fresh ? ' Verranno aggiunti ' + fresh + ' alimenti alla libreria, con i valori proposti: controllali.' : '')
      : 'Rifiutare la proposta? Nessun piano e nessun alimento cambia.';
    var go = function () {
      api('POST', '/api/ai/proposal/' + kind, { id: proposalId }).then(function () {
        cache.proposals = (cache.proposals || []).filter(function (row) { return row.id !== proposalId; });
        toast(kind === 'approve' ? 'Approvata: il piano è aggiornato' : 'Rifiutata: niente è cambiato');
        cache.loaded = false;
        if (FC.util.render) FC.util.render();
      }).catch(function (error) {
        toast((error && (error.message || error.error)) || 'Decisione non salvata', true);
      });
    };
    if (FC.util.confirmDialog) FC.util.confirmDialog(kind === 'approve' ? 'Approvare la proposta' : 'Rifiutare la proposta', ask, kind === 'approve' ? 'Approva' : 'Rifiuta', go);
  }

  function saveKey() {
    var apiKey = String(valueOf('[data-ai-key]') || '').trim();
    var model = String(valueOf('[data-ai-model]') || '').trim();
    var baseUrl = String(valueOf('[data-ai-base]') || '').trim();
    api('POST', '/api/ai/key', { apiKey: apiKey, model: model, baseUrl: baseUrl }).then(function (res) {
      if (res && res.status) cache.status = res.status;
      var field = document.querySelector('[data-ai-key]');
      if (field) field.value = '';
      refreshSelf();
      toast('Chiave salvata: l’assistente è acceso');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) {
      toast((error && (error.message || error.error)) || 'Chiave non salvata', true);
    });
  }

  function clearKey() {
    var go = function () {
      api('POST', '/api/ai/key', { clear: true }).then(function (res) {
        if (res && res.status) cache.status = res.status;
        refreshSelf();
        toast('Chiave rimossa: l’assistente è spento');
        if (FC.util.render) FC.util.render();
      }).catch(function (error) {
        toast((error && (error.message || error.error)) || 'Chiave non rimossa', true);
      });
    };
    if (FC.util.confirmDialog) {
      FC.util.confirmDialog('Togliere la chiave', 'L’assistente smette di generare proposte finché non ne metti un’altra. I piani già approvati non cambiano.', 'Togli', go);
    } else {
      go();
    }
  }

  /* Collegare e scollegare l'account della piattaforma: la chiave arriva al
     server dall'accesso, sigillata, e non passa dal browser. */
  function connectAccount(provider) {
    api('POST', '/api/ai/connect', { provider: provider }).then(function (res) {
      if (res && res.url) { location.href = res.url; return; }
      toast('Accesso non avviato', true);
    }).catch(function (error) {
      toast((error && (error.message || error.error)) || 'Accesso non avviato', true);
    });
  }

  function disconnectAccount() {
    var go = function () {
      api('POST', '/api/ai/disconnect', {}).then(function (res) {
        if (res && res.status) cache.status = res.status;
        cache.loaded = false;
        refreshSelf();
        toast('Account scollegato: l’assistente è spento');
        if (FC.util.render) FC.util.render();
      }).catch(function (error) {
        toast((error && (error.message || error.error)) || 'Scollegamento non riuscito', true);
      });
    };
    if (FC.util.confirmDialog) {
      FC.util.confirmDialog('Scollegare l’account', 'L’assistente smette di generare proposte finché non colleghi di nuovo o incolli una chiave. I piani già approvati non cambiano.', 'Scollega', go);
    } else {
      go();
    }
  }

  /* Ritorno dall'accesso: il fornitore rimanda qui con l'esito. Il messaggio si
     legge una volta sola, poi l'indirizzo si pulisce. */
  function readReturn() {
    if (typeof location === 'undefined' || !location.search) return;
    var match = /[?&]ai=([^&]+)/.exec(location.search);
    if (!match) return;
    var result = '';
    var detail = '';
    try { result = decodeURIComponent(match[1]); } catch (e) { result = ''; }
    var note = /[?&]messaggio=([^&]+)/.exec(location.search);
    if (note) { try { detail = decodeURIComponent(note[1]); } catch (e) { detail = ''; } }
    var text = result === 'ok'
      ? 'Account collegato: l’assistente è acceso'
      : result === 'annullato'
        ? 'Accesso annullato: niente è cambiato'
        : 'Accesso non riuscito' + (detail ? ': ' + detail : '');
    toast(text, result !== 'ok' && result !== 'annullato');
    try { history.replaceState({}, '', location.pathname + (location.hash || '')); } catch (e) { /* indirizzo non modificabile */ }
    cache.loaded = false;
    refreshSelf();
  }
  readReturn();

  document.addEventListener('click', function (event) {
    var el = event.target && event.target.closest ? event.target.closest('[data-ai]') : null;
    if (!el) return;
    var action = el.getAttribute('data-ai');
    if (action === 'connect') { event.preventDefault(); connectAccount(el.getAttribute('data-provider') || 'openrouter'); return; }
    if (action === 'disconnect') { event.preventDefault(); disconnectAccount(); return; }
    if (action === 'save-key') { event.preventDefault(); saveKey(); return; }
    if (action === 'clear-key') { event.preventDefault(); clearKey(); return; }
    if (action === 'generate') { event.preventDefault(); generate(); return; }
    if (action === 'retry') {
      event.preventDefault();
      cache.failedAt = 0;
      cache.loaded = false;
      if (FC.util.render) FC.util.render();
      return;
    }
    if (action === 'approve' || action === 'reject') {
      event.preventDefault();
      decide(action, el.getAttribute('data-id'));
    }
  });

  window.FCAi = {
    /* Il proprio profilo: connessione e chiave personale. */
    personalCard: connectionCard,
    /* La scheda dell'atleta: proporre per lui, senza chiavi. */
    proposalCard: proposalCard,
    staffCard: staffCard,
    /* Lo spazio dell'atleta: la propria connessione e le proprie proposte. */
    ownCard: ownCard,
    reset: reset,
    LOADS: LOADS
  };
  void role;
})();
