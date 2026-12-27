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
  var cache = { key: '', status: null, proposals: [], brief: null, loaded: false, loading: false, failedAt: 0, busy: false, approvedConflicts: null };
  /* La stima del pasto vive nella scheda Diario: la proposta, la foto scelta e
     la dettatura restano qui finché l'atleta corregge e conferma (o annulla). */
  var meal = { items: null, note: '', error: '', busy: false, photo: '', photoName: '', text: '', mealName: '', speaking: false, rec: null };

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
    cache.approvedConflicts = null;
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
      return '<div class="health-row"><div class="health-meta">' + row[0] + '</div><div class="health-main">' + row[1] + '</div></div>';
    }).join('');
    var missing = (brief.missing || []).length
      ? '<p class="hint health-note">Manca: ' + esc(brief.missing.join(' · ')) + '</p>'
      : '<p class="hint health-note">Nessun dato mancante per oggi.</p>';
    return rows + missing;
  }

  /* ---------------- proposte ---------------- */
  /* Conflitti di una proposta: si mostrano nel riquadro, con quello che la
     proposta cambia, senza applicare niente da soli. */
  function conflictListHtml(conflicts) {
    return '<ul>' + (Array.isArray(conflicts) ? conflicts : []).map(function (item) {
      return '<li><b>' + esc(item.title || item.type || 'Conflitto') + ':</b> ' + esc(item.detail || '') + '</li>';
    }).join('') + '</ul>';
  }

  function conflictText(conflicts) {
    return (Array.isArray(conflicts) ? conflicts : []).map(function (item) {
      return (item.title || item.type || 'Conflitto') + ': ' + (item.detail || '');
    }).join(' · ');
  }

  function conflictNotice(conflicts) {
    if (!Array.isArray(conflicts) || !conflicts.length) return '';
    return '<div class="notice notice-bad" role="status"><b>Conflitti da guardare</b>' +
      conflictListHtml(conflicts) +
      '<div class="hint">L’approvazione resta manuale: la proposta non entra senza il tuo «Approva».</div></div>';
  }

  function proposalRow(row) {
    var title = row.payload && row.payload.title ? row.payload.title : 'Proposta';
    var note = row.note ? '<div class="health-meta">' + esc(row.note) + '</div>' : '';
    var unknown = row.unknown ? '<span class="chip">' + esc(row.unknown) + ' voci scartate</span>' : '';
    var conflicts = Array.isArray(row.conflicts) ? row.conflicts : [];
    var conflictChip = conflicts.length ? '<span class="chan-pill flag-high">' + conflicts.length + (conflicts.length === 1 ? ' conflitto' : ' conflitti') + '</span>' : '';
    var day = row.payload && row.payload.assignDay !== null && row.payload.assignDay !== undefined
      ? '<span class="chip">' + esc(DAYS[row.payload.assignDay] || '') + '</span>' : '';
    /* Alimenti nuovi: restano nella proposta finché non si approva. I valori
       sono proposti, non verificati: la scheda lo dice, non lo nasconde. */
    var newFoods = row.payload && Array.isArray(row.payload.foods) ? row.payload.foods : [];
    var foods = newFoods.length
      ? '<div class="health-meta">Alimenti nuovi, in libreria solo se approvi: ' +
        newFoods.map(function (food) {
          return esc(food.name) + ' (' + esc(food.kcal) + ' kcal · P ' + esc(food.p) + ' · C ' + esc(food.c) + ' · G ' + esc(food.fat) + ')';
        }).join(' · ') + '. Valori proposti: controllali.</div>'
      : '';
    return '<div class="health-row"><div class="health-main"><b>' + esc(title) + '</b>' +
        '<div class="health-meta">' + esc(row.summary) + '</div>' + note + foods +
        conflictNotice(conflicts) + '</div>' +
        '<div class="health-chips">' + conflictChip + day + unknown +
          '<button class="btn sm" data-ai="approve" data-id="' + esc(row.id) + '">Approva</button>' +
          '<button class="btn sm ghost" data-ai="reject" data-id="' + esc(row.id) + '">Rifiuta</button>' +
        '</div></div>';
  }

  function approvedConflictsBlock() {
    var info = cache.approvedConflicts;
    if (!info || !Array.isArray(info.conflicts) || !info.conflicts.length) return '';
    return '<div class="notice notice-bad" role="status"><b>Approvata con conflitti: «' + esc(info.title || 'Proposta') + '»</b>' +
      conflictListHtml(info.conflicts) +
      '<div class="hint">L’approvazione è stata manuale: la proposta è entrata nel piano solo dopo la tua conferma.</div></div>';
  }

  function proposalsBlock() {
    var approved = approvedConflictsBlock();
    if (!cache.proposals.length) return approved + '<div class="hint">Nessuna proposta in attesa: quello che l’assistente scrive resta qui finché non lo approvi.</div>';
    return approved + cache.proposals.map(proposalRow).join('');
  }

  /* La chiave del fornitore è della persona, non del servizio: ognuno mette la
     propria, la vede mascherata e può toglierla. Senza, l'assistente è spento —
     ma i conti del giorno funzionano lo stesso. */
  function keyBlock(status) {
    if (!status) return '';
    var masked = status.masked || '';
    return '<div class="section-title ai-section">La tua chiave del fornitore</div>' +
      '<p class="hint">La chiave è <b>tua</b>: resta sigillata sul tuo account e la vedi solo tu, mascherata. Nessun altro la legge.' +
        (masked
          ? ' In uso ora: <b>' + esc(masked) + '</b>' + (status.model ? ' · ' + esc(status.model) : '') + '.'
          : ' Nessuna chiave salvata: senza, l’assistente resta spento.') + '</p>' +
      '<div class="health-form-grid">' +
        '<label class="field"><span>Chiave API</span><input class="input" type="password" autocomplete="off" spellcheck="false" data-ai-key placeholder="' +
          (masked ? 'lascia vuoto per non cambiarla' : 'incolla qui la chiave del fornitore') + '"></label>' +
        '<label class="field"><span>Modello</span><input class="input" data-ai-model placeholder="gpt-4o-mini" value="' + esc(status.model || '') + '"></label>' +
      '</div>' +
      '<label class="field"><span>Indirizzo del fornitore (facoltativo)</span><input class="input" data-ai-base placeholder="https://api.openai.com/v1"></label>' +
      '<div class="profile-actions">' +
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
      return '<div class="health-row">' +
        '<div class="health-main"><b>' + esc(row.label) + '</b>' +
        '<div class="health-meta">' + esc(row.note || '') +
        (row.cost ? ' · ' + esc(row.cost) : '') + '</div></div>' +
        (connected
          ? '<span class="chip">collegato' + (status.masked ? ' · ' + esc(status.masked) : '') + '</span>'
          : '<button class="btn sm primary" data-ai="connect" data-provider="' + esc(row.key) + '">Collega ' + esc(row.label) + '</button>') +
        '</div>';
    }).join('');
    return '<div class="section-title ai-section">Collega il tuo account</div>' +
      '<p class="hint">Entra nel tuo account ' + esc(status.login[0].label) +
        ': la chiave la crea la piattaforma per questa app e non passa dal browser. ' +
        (connected ? 'Puoi scollegarla quando vuoi.' : 'Se preferisci, incolla la chiave qui sotto.') + '</p>' +
      rows +
      (connected ? '<div class="profile-actions">' +
        '<button class="btn sm ghost" data-ai="disconnect">Scollega l’account</button></div>' : '');
  }

  function formBlock(status) {
    if (!status) return '<div class="hint">Carico lo stato dell’assistente…</div>';
    var domains = status && Array.isArray(status.domains) ? status.domains : [];
    if (!domains.length) {
      return '<div class="hint">Il tuo ruolo non propone piani: la nutrizione spetta al nutrizionista, l’allenamento al coach.</div>';
    }
    if (status.configured && status.endpointAllowed === false) {
      return '<p class="hint">L’indirizzo del fornitore salvato non è più ammesso dal server: cambialo nel riquadro «La tua chiave del fornitore» o togli la chiave. Finché non lo cambi, l’assistente non propone.</p>';
    }
    if (!status || !status.configured) {
      return '<p class="hint">Assistente spento: collega il tuo account qui sotto, oppure incolla la tua chiave del fornitore. I conti del giorno qui sotto funzionano lo stesso.</p>';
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
    return '<p class="hint">Scrivi cosa ti serve. L’assistente usa gli alimenti e i giorni che esistono e può <b>proporre alimenti nuovi</b> con i valori per 100 g: quelli entrano in libreria solo se approvi, segnati come non verificati. Quello che propone senza valori viene scartato. <b>Niente entra nel piano finché non approvi</b>, e ad applicarlo sei tu.</p>' +
      '<div class="health-form-grid">' +
        '<label class="field"><span>Ambito</span><select class="input" data-ai-kind>' + kindOptions + '</select></label>' +
        '<label class="field"><span>Giorno da assegnare</span><select class="input" data-ai-day>' + dayOptions + '</select></label>' +
      '</div>' +
      '<label class="field"><span>Piano da modificare (nutrizione)</span><select class="input" data-ai-scheme>' + schemeOptions + '</select></label>' +
      '<label class="field"><span>Cosa deve proporre</span><textarea class="input" rows="2" data-ai-brief placeholder="Esempio: una giornata di carico intenso con colazione, pranzo e cena, 60 g di carboidrati all’ora"></textarea></label>' +
      '<label class="profile-check"><input type="checkbox" data-ai-preset> <span>Usa come predefinito del carico (solo nutrizione)</span></label>' +
      '<div class="profile-actions"><button class="btn" data-ai="generate"' + (cache.busy ? ' disabled' : '') + '>' + (cache.busy ? 'L’assistente sta scrivendo…' : 'Genera proposta') + '</button></div>';
  }

  /* La connessione è **della persona**: sta nel proprio profilo, e nessuno vede
     quella di un altro. Lo staff la trova in «Il mio profilo» (menu Altro),
     l'atleta nella scheda Profilo del suo spazio. */
  function connectionCard() {
    if (!cache.loaded && !cache.loading && (!cache.failedAt || Date.now() - cache.failedAt >= RETRY_MS)) load('');
    return '<section class="card profile-card"><div class="card-head"><h2>Il mio assistente AI</h2>' +
        '<span class="chip">' + (cache.status && cache.status.configured ? 'acceso' : 'spento') + '</span></div>' +
      '<div id="aiSelfHost">' + selfBody() + '</div></section>';
  }

  function selfBody() {
    var status = cache.status;
    if (!status) return '<div class="hint">Carico lo stato dell’assistente…</div>';
    return '<p class="hint">La chiave è <b>tua</b>: resta sigillata sul tuo account e la vedi solo tu. Nessuno legge quella degli altri, nemmeno l’amministratore, che vede soltanto se l’hai collegata.</p>' +
      loginBlock(status) + keyBlock(status) +
      (cache.failedAt ? '<div class="profile-actions"><button class="btn sm ghost" data-ai="retry">Riprova</button></div>' : '');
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
    return '<section class="card profile-card ai-card"><div class="card-head"><h2>Il mio assistente AI</h2>' +
        '<span class="chip">' + esc(ambito) + (status && status.configured ? ' · acceso' : ' · spento') + '</span></div>' +
        '<div id="aiSelfHost">' + selfBody() + '</div>' +
      formBlock(status) +
      '<div class="section-title ai-section">Proposte in attesa</div>' +
      proposalsBlock() +
      '<div class="section-title ai-section">Oggi, calcolato</div>' +
      '<p class="hint">Conti del giorno senza AI: dallo schema assegnato e da quello che hai registrato. Se un dato manca, lo dice invece di stimarlo.</p>' +
      briefBlock() +
      (cache.failedAt ? '<div class="profile-actions"><button class="btn sm ghost" data-ai="retry">Riprova</button></div>' : '') +
      '</section>';
  }

  /* Nome storico: la scheda dell'atleta non porta più le chiavi. */
  function staffCard(a) {
    return proposalCard(a);
  }

  /* ---------------- memoria del coach per atleta ---------------- */
  var MEMORY_FIELDS = [
    { key: 'preferences', label: 'Preferenze', placeholder: 'es. preferisce la colazione salata, cena presto' },
    { key: 'constraints', label: 'Vincoli', placeholder: 'es. lavoro a turni, poco tempo per cucinare' },
    { key: 'avoidFoods', label: 'Alimenti da evitare', placeholder: 'es. latticini, cibi fritti' },
    { key: 'injuries', label: 'Infortuni', placeholder: 'es. tendinopatia rotulea in recupero' },
    { key: 'decisions', label: 'Decisioni passate', placeholder: 'es. carico ridotto nella settimana di scarico' }
  ];

  function memoryCard(a) {
    if (!a || role() === 'atleta') return '';
    var mem = a.coachMemory && typeof a.coachMemory === 'object' ? a.coachMemory : {};
    var hasAny = MEMORY_FIELDS.some(function (field) { return String(mem[field.key] || '').trim(); });
    var fields = MEMORY_FIELDS.map(function (field) {
      return '<label class="field"><span>' + esc(field.label) + '</span>' +
        '<textarea class="input" rows="2" maxlength="1000" data-memory-field="' + esc(field.key) + '" placeholder="' + esc(field.placeholder) + '">' +
        esc(mem[field.key] || '') + '</textarea></label>';
    }).join('');
    var updated = Number(mem.updatedAt) > 0
      ? 'Ultimo aggiornamento: ' + new Date(Number(mem.updatedAt)).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
      : '';
    return '<section class="card" id="aiCoachMemoryCard"><div class="card-head"><div><h2>Memoria del coach per atleta</h2>' +
        '<div class="hint">Preferenze, vincoli, alimenti da evitare, infortuni e decisioni passate: li legge solo l’assistente AI quando propone per questo atleta. Modificabile e cancellabile; non cambia piano, diario o check-in e l’atleta non la modifica.</div></div>' +
        '<span class="chip">' + (hasAny ? 'compilata' : 'vuota') + '</span></div>' +
      '<div class="health-form-grid">' + fields + '</div>' +
      '<div class="health-actions-row">' +
        '<button type="button" class="btn primary" data-ai="memory-save" data-id="' + esc(a.id) + '">Salva memoria</button>' +
        '<button type="button" class="btn ghost danger" data-ai="memory-clear" data-id="' + esc(a.id) + '">Cancella memoria</button>' +
      '</div>' +
      '<div id="aiMemoryStatus" class="hint" role="status">' + esc(updated) + '</div>' +
    '</section>';
  }

  function memoryValues() {
    var out = {};
    MEMORY_FIELDS.forEach(function (field) {
      out[field.key] = String(valueOf('[data-memory-field="' + field.key + '"]') || '').trim();
    });
    return out;
  }

  function rememberMemory(res, athleteId) {
    if (res && res.athleteId && FC.acceptCoaching) { FC.acceptCoaching(res); return; }
    if (!res || !res.coachMemory) return;
    var st = FC.getState ? FC.getState() : null;
    var found = st && Array.isArray(st.athletes)
      ? st.athletes.find(function (x) { return x && x.id === athleteId; }) : null;
    if (found) found.coachMemory = res.coachMemory;
  }

  function memorySave(athleteId) {
    var payload = Object.assign({ athleteId: athleteId }, memoryValues());
    api('POST', '/api/coaching/coach-memory', payload).then(function (res) {
      rememberMemory(res, athleteId);
      toast('Memoria salvata');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) {
      toast((error && (error.message || error.error)) || 'Memoria non salvata', true);
    });
  }

  function memoryClear(athleteId) {
    var go = function () {
      api('DELETE', '/api/coaching/coach-memory', { athleteId: athleteId }).then(function (res) {
        rememberMemory(res, athleteId);
        toast('Memoria cancellata');
        if (FC.util.render) FC.util.render();
      }).catch(function (error) {
        toast((error && (error.message || error.error)) || 'Memoria non cancellata', true);
      });
    };
    if (FC.util.confirmDialog) {
      FC.util.confirmDialog('Cancellare la memoria', 'La memoria del coach per questo atleta viene svuotata: l’assistente non la userà più nelle proposte. Piano, diario e check-in non cambiano.', 'Cancella', go);
    } else {
      go();
    }
  }

  /* ---------------- pasto da foto, etichetta o voce ---------------- */
  var MEAL_NAMES = ['Colazione', 'Spuntino mattina', 'Pranzo', 'Spuntino pomeriggio', 'Cena', 'Spuntino sera'];

  function mealRound1(value) {
    return Math.round((Number(value) || 0) * 10) / 10;
  }

  function mealNumberField(label, attr, value, step) {
    return '<label class="field"><span>' + esc(label) + '</span>' +
      '<input class="input num" ' + attr + ' type="number" min="0" step="' + step + '" value="' +
      esc(value === null || value === undefined ? '' : String(value)) + '"></label>';
  }

  function mealResultHtml() {
    var parts = '';
    if (meal.error) parts += '<p class="err" role="alert">' + esc(meal.error) + '</p>';
    if (meal.items && meal.items.length) {
      var rows = meal.items.map(function (item, index) {
        var conf = item.confidence === null || item.confidence === undefined
          ? 'confidenza non dichiarata'
          : 'confidenza ' + Math.round(Number(item.confidence) * 100) + '%';
        return '<div class="ai-meal-row" data-meal-row="' + index + '">' +
          '<div class="health-row"><div class="health-main"><b>Voce ' + (index + 1) + '</b>' +
            '<div class="health-meta">' + esc(conf) + '</div></div>' +
            '<div class="health-chips"><button type="button" class="btn sm ghost danger" data-ai="meal-remove" data-meal-index="' + index + '" aria-label="Togli la voce ' + (index + 1) + '">Togli</button></div></div>' +
          '<div class="health-form-grid">' +
            '<label class="field"><span>Alimento</span><input class="input" data-meal-name type="text" maxlength="80" value="' + esc(item.name || '') + '"></label>' +
            mealNumberField('Grammi', 'data-meal-grams', item.grams, '1') +
            mealNumberField('kcal', 'data-meal-kcal', item.kcal, '1') +
            mealNumberField('Proteine (g)', 'data-meal-p', item.p, '0.1') +
            mealNumberField('Carboidrati (g)', 'data-meal-c', item.c, '0.1') +
            mealNumberField('Grassi (g)', 'data-meal-fat', item.fat, '0.1') +
          '</div></div>';
      }).join('');
      parts += '<div class="section-title">Voci proposte: correggi e conferma</div>' + rows +
        '<p class="hint" id="aiMealTotal"></p>' +
        (meal.note ? '<p class="hint">' + esc(meal.note) + '</p>' : '') +
        '<div class="health-actions-row">' +
          '<button type="button" class="btn primary" data-ai="meal-confirm"' + (meal.busy ? ' disabled' : '') + '>Conferma e salva nel diario</button>' +
          '<button type="button" class="btn ghost" data-ai="meal-cancel">Annulla</button>' +
        '</div>' +
        '<p class="hint">La voce salvata porta «stimata, non automatica»: i valori sono una stima dell’assistente e puoi correggerli o eliminarli dal diario.</p>';
    }
    return parts;
  }

  function renderMealResult() {
    var host = document.getElementById('aiMealResult');
    if (!host) return;
    host.innerHTML = mealResultHtml();
    updateMealTotals();
  }

  function mealVal(row, attr) {
    var el = row.querySelector('[' + attr + ']');
    return el ? String(el.value || '').trim() : '';
  }

  function collectMealRows() {
    var host = document.getElementById('aiMealResult');
    if (!host) return [];
    var found = host.querySelectorAll('[data-meal-row]');
    var out = [];
    Array.prototype.forEach.call(found, function (row, position) {
      var base = meal.items && meal.items[position] ? meal.items[position] : {};
      var number = function (attr) { return Number(mealVal(row, attr).replace(',', '.')); };
      out.push({
        name: mealVal(row, 'data-meal-name').slice(0, 80),
        grams: number('data-meal-grams'),
        kcal: number('data-meal-kcal'),
        p: number('data-meal-p'),
        c: number('data-meal-c'),
        fat: number('data-meal-fat'),
        confidence: base.confidence === undefined ? null : base.confidence,
        per100: base.per100 || null
      });
    });
    return out;
  }

  function updateMealTotals() {
    var host = document.getElementById('aiMealTotal');
    if (!host) return;
    var rows = collectMealRows();
    var sum = rows.reduce(function (s, r) {
      s.kcal += Number(r.kcal) || 0; s.p += Number(r.p) || 0; s.c += Number(r.c) || 0; s.fat += Number(r.fat) || 0;
      return s;
    }, { kcal: 0, p: 0, c: 0, fat: 0 });
    host.textContent = rows.length
      ? 'Totale proposto: ' + Math.round(sum.kcal) + ' kcal · P ' + mealRound1(sum.p) + ' g · C ' + mealRound1(sum.c) + ' g · G ' + mealRound1(sum.fat) + ' g'
      : '';
  }

  function setMealBusy(on) {
    meal.busy = !!on;
    Array.prototype.forEach.call(document.querySelectorAll('#aiMealCard [data-ai="meal-estimate"], #aiMealCard [data-ai="meal-confirm"]'), function (button) {
      button.disabled = !!on;
    });
    var main = document.querySelector('#aiMealCard [data-ai="meal-estimate"]');
    if (main) main.textContent = on ? 'L’assistente sta stimando…' : 'Proponi le voci';
  }

  function fallbackPer100(item) {
    var grams = Number(item && item.grams) || 0;
    if (!(grams > 0)) return { kcal: 0, p: 0, c: 0, fat: 0 };
    return {
      kcal: mealRound1((Number(item.kcal) || 0) / grams * 100),
      p: mealRound1((Number(item.p) || 0) / grams * 100),
      c: mealRound1((Number(item.c) || 0) / grams * 100),
      fat: mealRound1((Number(item.fat) || 0) / grams * 100)
    };
  }

  function mealEstimate() {
    if (meal.busy) return;
    var textEl = document.getElementById('aiMealText');
    var typeEl = document.getElementById('aiMealType');
    var brief = String((textEl && textEl.value) || '').trim().slice(0, 600);
    meal.text = brief;
    var mealName = typeEl && MEAL_NAMES.indexOf(typeEl.value) >= 0 ? typeEl.value : '';
    if (mealName) meal.mealName = mealName;
    if (!brief && !meal.photo) { toast('Scegli una foto o scrivi cosa hai mangiato', true); return; }
    if (!mealName) { toast('Scegli il tipo di pasto', true); return; }
    meal.error = '';
    setMealBusy(true);
    var payload = { text: brief };
    if (meal.photo) payload.image = meal.photo;
    api('POST', '/api/ai/meal', payload).then(function (res) {
      setMealBusy(false);
      var items = res && Array.isArray(res.items) ? res.items : [];
      meal.items = items.map(function (item) {
        return {
          name: String(item.name || ''),
          grams: Number(item.grams) || 0,
          kcal: Number(item.kcal) || 0,
          p: Number(item.p) || 0,
          c: Number(item.c) || 0,
          fat: Number(item.fat) || 0,
          confidence: item.confidence === undefined ? null : item.confidence,
          per100: item.per100 && typeof item.per100 === 'object' ? item.per100 : fallbackPer100(item)
        };
      });
      meal.note = res && res.note ? String(res.note) : '';
      if (!meal.items.length) meal.error = 'L’assistente non ha proposto voci utilizzabili: riprova o scrivi più dettagli.';
      renderMealResult();
      if (meal.items.length) toast('Voci proposte: correggile e conferma tu');
    }).catch(function (error) {
      setMealBusy(false);
      meal.error = (error && (error.message || error.error)) || 'Stima non riuscita';
      renderMealResult();
      toast(meal.error, true);
    });
  }

  function mealRemove(index) {
    var rows = collectMealRows();
    if (!rows.length) return;
    rows.splice(index, 1);
    meal.items = rows.length ? rows : null;
    if (!meal.items) meal.note = '';
    renderMealResult();
  }

  function mealCancel() {
    meal.items = null;
    meal.note = '';
    meal.error = '';
    renderMealResult();
  }

  /* Correggere i grammi riscala i macro dalla base per 100 g della proposta:
     i valori mostrati seguono sempre la dose, e l'atleta può cambiarli a mano. */
  function mealScaleRow(target) {
    var row = target.closest ? target.closest('[data-meal-row]') : null;
    var index = row ? Number(row.getAttribute('data-meal-row')) : -1;
    var base = meal.items && index >= 0 && meal.items[index] ? meal.items[index].per100 : null;
    var grams = Number(String(target.value || '').replace(',', '.'));
    if (!base || !row || !isFinite(grams) || grams <= 0) return;
    var set = function (attr, value) {
      var el = row.querySelector('[' + attr + ']');
      if (el) el.value = String(value);
    };
    set('data-meal-kcal', Math.round((Number(base.kcal) || 0) * grams / 100));
    set('data-meal-p', mealRound1((Number(base.p) || 0) * grams / 100));
    set('data-meal-c', mealRound1((Number(base.c) || 0) * grams / 100));
    set('data-meal-fat', mealRound1((Number(base.fat) || 0) * grams / 100));
  }

  function mealConfirm() {
    if (meal.busy) return;
    var typeEl = document.getElementById('aiMealType');
    var mealName = typeEl && MEAL_NAMES.indexOf(typeEl.value) >= 0 ? typeEl.value : '';
    if (!mealName) { toast('Scegli il tipo di pasto', true); return; }
    var rows = collectMealRows();
    meal.items = rows;
    if (!rows.length) { toast('Nessuna voce da salvare', true); return; }
    for (var i = 0; i < rows.length; i += 1) {
      var row = rows[i];
      var okRow = row.name && row.name.length >= 2 && isFinite(row.grams) && row.grams > 0 && row.grams <= 2000 &&
        isFinite(row.kcal) && row.kcal >= 0 && row.kcal <= 5000 &&
        isFinite(row.p) && row.p >= 0 && row.p <= 500 &&
        isFinite(row.c) && row.c >= 0 && row.c <= 500 &&
        isFinite(row.fat) && row.fat >= 0 && row.fat <= 500;
      if (!okRow) { toast('Controlla alimento, grammi e valori della voce ' + (i + 1), true); return; }
    }
    meal.error = '';
    setMealBusy(true);
    var saved = 0;
    var chain = Promise.resolve();
    rows.forEach(function (row) {
      chain = chain.then(function () {
        /* Il diario vuole i valori dell'alimento per 100 g (come per i
           database esterni): dalla porzione corretta si ricava la base. */
        var grams = Number(row.grams) || 0;
        var per100 = {
          kcal: mealRound1(row.kcal / grams * 100),
          p: mealRound1(row.p / grams * 100),
          c: mealRound1(row.c / grams * 100),
          fat: mealRound1(row.fat / grams * 100)
        };
        return api('POST', '/api/food-log', {
          foodId: '',
          grams: row.grams,
          meal: mealName,
          date: FC.util.today(),
          estimated: true,
          confidence: row.confidence,
          external: { name: row.name, kcal: per100.kcal, p: per100.p, c: per100.c, fat: per100.fat, source: 'stima AI' }
        }).then(function (res) {
          saved += 1;
          if (res && res.athleteId && FC.acceptProduct) FC.acceptProduct(res);
        });
      });
    });
    chain.then(function () {
      setMealBusy(false);
      meal.items = null; meal.note = ''; meal.photo = ''; meal.photoName = ''; meal.text = '';
      renderMealResult();
      var textEl = document.getElementById('aiMealText');
      if (textEl) textEl.value = '';
      var preview = document.getElementById('aiMealPhotoPreview');
      if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
      var photoState = document.getElementById('aiMealPhotoState');
      if (photoState) photoState.textContent = 'Nessuna foto scelta (facoltativa).';
      var clear = document.getElementById('aiMealPhotoClear');
      if (clear) clear.hidden = true;
      toast(saved + (saved === 1 ? ' voce salvata nel diario' : ' voci salvate nel diario') + ' · stima AI, valori stimati non automatici');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) {
      setMealBusy(false);
      meal.error = (error && (error.message || error.error)) || 'Salvataggio non riuscito: riprova';
      renderMealResult();
      toast(meal.error, true);
      if (saved && FC.util.render) FC.util.render();
    });
  }

  function mealDictate() {
    var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) { toast('Dettatura non disponibile in questo browser: scrivi la descrizione', true); return; }
    var button = document.getElementById('aiMealDictate');
    if (meal.speaking && meal.rec) {
      try { meal.rec.stop(); } catch (e) { /* già ferma */ }
      return;
    }
    try {
      var rec = new Recognition();
      rec.lang = 'it-IT';
      rec.interimResults = false;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      meal.rec = rec;
      meal.speaking = true;
      if (button) { button.setAttribute('aria-pressed', 'true'); button.textContent = 'Ferma dettatura'; }
      rec.onresult = function (event) {
        var said = '';
        try { said = String(event.results[0][0].transcript || '').trim(); } catch (e) { said = ''; }
        if (!said) return;
        var field = document.getElementById('aiMealText');
        if (!field) return;
        var current = String(field.value || '').trim();
        field.value = (current ? current + ' ' : '') + said;
        meal.text = field.value.slice(0, 600);
      };
      rec.onerror = function () { toast('Dettatura non riuscita: scrivi la descrizione', true); };
      rec.onend = function () {
        meal.speaking = false;
        meal.rec = null;
        var current = document.getElementById('aiMealDictate');
        if (current) { current.setAttribute('aria-pressed', 'false'); current.textContent = 'Detta la descrizione'; }
      };
      rec.start();
    } catch (error) {
      meal.speaking = false;
      meal.rec = null;
      toast('Dettatura non disponibile in questo browser: scrivi la descrizione', true);
    }
  }

  function clearMealPhoto() {
    meal.photo = '';
    meal.photoName = '';
    var preview = document.getElementById('aiMealPhotoPreview');
    if (preview) { preview.hidden = true; preview.removeAttribute('src'); }
    var stateEl = document.getElementById('aiMealPhotoState');
    if (stateEl) stateEl.textContent = 'Nessuna foto scelta (facoltativa).';
    var clear = document.getElementById('aiMealPhotoClear');
    if (clear) clear.hidden = true;
  }

  /* La foto si riduce nel browser prima di partire: il server accetta fino a
     4 MB e una foto intera del telefono non passerebbe. */
  function fitMealPhoto(dataUrl, done) {
    var image = new Image();
    image.onload = function () {
      try {
        var max = 1280;
        var w = image.naturalWidth || image.width || 1;
        var h = image.naturalHeight || image.height || 1;
        var scale = Math.min(1, max / Math.max(w, h));
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        var ctx = canvas.getContext('2d');
        if (!ctx) { done(dataUrl); return; }
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        var jpeg = canvas.toDataURL('image/jpeg', 0.82);
        done(jpeg && /^data:image\/jpeg/.test(jpeg) && jpeg.length < dataUrl.length ? jpeg : dataUrl);
      } catch (e) { done(dataUrl); }
    };
    image.onerror = function () { done(dataUrl); };
    image.src = dataUrl;
  }

  function readMealPhoto(input) {
    var file = input && input.files && input.files[0];
    if (!file) return;
    if (!/^image\//.test(String(file.type || ''))) { toast('Scegli una foto (JPEG, PNG o WebP)', true); input.value = ''; return; }
    if (file.size > 15 * 1024 * 1024) { toast('Foto troppo grande: il limite è 15 MB', true); input.value = ''; return; }
    var reader = new FileReader();
    reader.onload = function (event) {
      var dataUrl = String(event.target.result || '');
      fitMealPhoto(dataUrl, function (ready) {
        if (ready.length > 2800000) { toast('Foto troppo grande: scegline una più piccola', true); return; }
        meal.photo = ready;
        meal.photoName = String(file.name || 'foto').slice(0, 80);
        var stateEl = document.getElementById('aiMealPhotoState');
        if (stateEl) stateEl.textContent = 'Foto pronta: ' + meal.photoName + ' · ' + Math.max(1, Math.round(ready.length * 0.75 / 1024)) + ' KB';
        var preview = document.getElementById('aiMealPhotoPreview');
        if (preview) { preview.src = ready; preview.hidden = false; }
        var clear = document.getElementById('aiMealPhotoClear');
        if (clear) clear.hidden = false;
      });
    };
    reader.onerror = function () { toast('Foto non leggibile: riprova', true); };
    reader.readAsDataURL(file);
    input.value = '';
  }

  function mealCard(a) {
    if (!a) return '';
    if (cache.key !== a.id) reset(a.id);
    if (!cache.loaded && !cache.loading && (!cache.failedAt || Date.now() - cache.failedAt >= RETRY_MS)) load(a.id);
    var status = cache.status;
    var configured = !!(status && status.configured);
    var suggested = (window.FCProductBook && typeof window.FCProductBook.mealForHour === 'function')
      ? window.FCProductBook.mealForHour(new Date().getHours()) : 'Pranzo';
    var chosen = MEAL_NAMES.indexOf(meal.mealName) >= 0 ? meal.mealName : suggested;
    var canDictate = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
    var options = MEAL_NAMES.map(function (name) {
      return '<option value="' + esc(name) + '"' + (name === chosen ? ' selected' : '') + '>' + esc(name) + '</option>';
    }).join('');
    return '<section class="card diary-add ai-meal-card" id="aiMealCard" aria-labelledby="aiMealTitle">' +
        '<div class="card-head"><div><h2 id="aiMealTitle">Pasto da foto, etichetta o voce</h2>' +
          '<div class="hint">Foto del piatto, dell’etichetta o del menu, oppure una descrizione dettata o scritta: l’assistente propone le voci con alimento, grammi, macro e confidenza. Le correggi e confermi tu prima di salvare: nessun pasto entra senza conferma e i valori sono stimati, non automatici. La chiave AI è la tua, impostata nel Profilo.</div></div>' +
          '<span class="chip">' + (status ? (configured ? 'assistente acceso' : 'assistente spento') : 'verifico l’assistente…') + '</span></div>' +
        '<div class="health-form-grid">' +
          '<label class="field"><span>Tipo pasto</span><select class="input" id="aiMealType">' + options + '</select></label>' +
        '</div>' +
        '<div class="health-actions-row">' +
          '<label class="btn ghost health-file">Scegli foto<input type="file" accept="image/jpeg,image/png,image/webp" class="sr-only" id="aiMealPhoto" data-ai-meal-photo></label>' +
          (canDictate ? '<button type="button" class="btn ghost" id="aiMealDictate" data-ai="meal-dictate" aria-pressed="' + (meal.speaking ? 'true' : 'false') + '">' + (meal.speaking ? 'Ferma dettatura' : 'Detta la descrizione') + '</button>' : '') +
          '<button type="button" class="btn sm ghost" id="aiMealPhotoClear" data-ai="meal-photo-clear"' + (meal.photo ? '' : ' hidden') + '>Togli foto</button>' +
        '</div>' +
        '<div id="aiMealPhotoState" class="hint" role="status">' + esc(meal.photoName ? 'Foto pronta: ' + meal.photoName : 'Nessuna foto scelta (facoltativa).') + '</div>' +
        '<img class="ai-meal-photo" id="aiMealPhotoPreview" alt="Foto del pasto scelta"' + (meal.photo ? ' src="' + esc(meal.photo) + '"' : ' hidden') + '>' +
        '<label class="field"><span>Descrizione del pasto</span><textarea class="input" rows="2" maxlength="600" id="aiMealText" data-ai-meal-text placeholder="es. due fette di pane, 100 g di prosciutto crudo, un’arancia">' + esc(meal.text || '') + '</textarea></label>' +
        (canDictate ? '' : '<p class="hint">Dettatura non disponibile in questo browser: scrivi la descrizione.</p>') +
        (configured ? '' : '<p class="hint">Assistente spento: senza la chiave non propone voci. <button type="button" class="btn sm ghost" data-x-tab="profilo">Apri il profilo</button></p>') +
        '<div class="health-actions-row">' +
          '<button type="button" class="btn primary" data-ai="meal-estimate"' + (meal.busy ? ' disabled' : '') + '>' + (meal.busy ? 'L’assistente sta stimando…' : 'Proponi le voci') + '</button>' +
        '</div>' +
        '<div id="aiMealResult" aria-live="polite">' + mealResultHtml() + '</div>' +
      '</section>';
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
      cache.approvedConflicts = null;
      if (res && res.proposal) {
        cache.proposals = [res.proposal].concat(cache.proposals || []);
      }
      var count = res && res.proposal && Array.isArray(res.proposal.conflicts) ? res.proposal.conflicts.length : 0;
      toast(count ? 'Proposta pronta con ' + count + (count === 1 ? ' conflitto' : ' conflitti') + ': leggili e decide tu' : 'Proposta pronta: leggila e decide tu');
      if (FC.util.render) FC.util.render();
    }).catch(function (error) {
      cache.busy = false;
      toast((error && (error.message || error.error)) || 'Proposta non generata', true);
      if (FC.util.render) FC.util.render();
    });
  }

  function decide(kind, proposalId, extraConflicts) {
    var row = (cache.proposals || []).filter(function (item) { return item.id === proposalId; })[0] || null;
    var conflicts = Array.isArray(extraConflicts) && extraConflicts.length
      ? extraConflicts
      : (row && Array.isArray(row.conflicts) ? row.conflicts : []);
    var fresh = row && row.payload && Array.isArray(row.payload.foods) ? row.payload.foods.length : 0;
    var ask = kind === 'approve'
      ? (conflicts.length
          ? 'La proposta ha conflitti da guardare — ' + conflictText(conflicts) + '. Approvare comunque? Da questo momento entra nel piano dell’atleta; l’approvazione resta manuale.'
          : 'Approvare la proposta? Da questo momento entra nel piano dell’atleta.') +
        (fresh ? ' Verranno aggiunti ' + fresh + ' alimenti alla libreria, con i valori proposti: controllali.' : '')
      : 'Rifiutare la proposta? Nessun piano e nessun alimento cambia.';
    var go = function (confirmed) {
      var payload = kind === 'approve' && (confirmed || conflicts.length) ? { id: proposalId, confirm: true } : { id: proposalId };
      api('POST', '/api/ai/proposal/' + kind, payload).then(function (res) {
        cache.proposals = (cache.proposals || []).filter(function (row) { return row.id !== proposalId; });
        if (kind === 'approve') {
          var latest = res && Array.isArray(res.conflicts) ? res.conflicts : conflicts;
          cache.approvedConflicts = latest.length
            ? { title: row && row.payload && row.payload.title ? row.payload.title : 'Proposta', conflicts: latest }
            : null;
        } else {
          cache.approvedConflicts = null;
        }
        var latestCount = kind === 'approve' && cache.approvedConflicts ? cache.approvedConflicts.conflicts.length : 0;
        toast(kind === 'approve'
          ? (latestCount ? 'Approvata nonostante ' + latestCount + (latestCount === 1 ? ' conflitto' : ' conflitti') + ': il piano è aggiornato' : 'Approvata: il piano è aggiornato')
          : 'Rifiutata: niente è cambiato');
        cache.loaded = false;
        if (FC.util.render) FC.util.render();
      }).catch(function (error) {
        if (kind === 'approve' && error && error.code === 'ai-conflicts-confirm') {
          var latestConflicts = Array.isArray(error.conflicts) && error.conflicts.length ? error.conflicts : conflicts;
          if (latestConflicts.length && FC.util.confirmDialog) {
            decide('approve', proposalId, latestConflicts);
            return;
          }
        }
        toast((error && (error.message || error.error)) || 'Decisione non salvata', true);
      });
    };
    if (FC.util.confirmDialog) FC.util.confirmDialog(
      kind === 'approve' ? (conflicts.length ? 'Approvare nonostante i conflitti' : 'Approvare la proposta') : 'Rifiutare la proposta',
      ask,
      kind === 'approve' ? (conflicts.length ? 'Approva comunque' : 'Approva') : 'Rifiuta',
      function () { go(false); }
    );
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
      return;
    }
    if (action === 'meal-estimate') { event.preventDefault(); mealEstimate(); return; }
    if (action === 'memory-save') { event.preventDefault(); memorySave(el.getAttribute('data-id')); return; }
    if (action === 'memory-clear') { event.preventDefault(); memoryClear(el.getAttribute('data-id')); return; }
    if (action === 'meal-confirm') { event.preventDefault(); mealConfirm(); return; }
    if (action === 'meal-cancel') { event.preventDefault(); mealCancel(); return; }
    if (action === 'meal-remove') { event.preventDefault(); mealRemove(Number(el.getAttribute('data-meal-index'))); return; }
    if (action === 'meal-dictate') { event.preventDefault(); mealDictate(); return; }
    if (action === 'meal-photo-clear') { event.preventDefault(); clearMealPhoto(); return; }
  });

  document.addEventListener('input', function (event) {
    var target = event.target;
    if (!target) return;
    if (target.id === 'aiMealText') {
      meal.text = String(target.value || '').slice(0, 600);
      return;
    }
    if (!target.closest || !target.closest('#aiMealResult')) return;
    if (target.getAttribute && target.getAttribute('data-meal-grams') !== null) mealScaleRow(target);
    updateMealTotals();
  });

  document.addEventListener('change', function (event) {
    var target = event.target;
    if (!target) return;
    if (target.id === 'aiMealType') {
      if (MEAL_NAMES.indexOf(target.value) >= 0) meal.mealName = target.value;
      return;
    }
    if (target.id === 'aiMealPhoto') readMealPhoto(target);
  });

  window.FCAi = {
    /* Il proprio profilo: connessione e chiave personale. */
    personalCard: connectionCard,
    /* La scheda dell'atleta: proporre per lui, senza chiavi. */
    proposalCard: proposalCard,
    staffCard: staffCard,
    /* Lo spazio dell'atleta: la propria connessione e le proprie proposte. */
    ownCard: ownCard,
    /* Il pasto da foto, etichetta o voce nel Diario dell'atleta. */
    mealCard: mealCard,
    /* La memoria del coach per atleta, nella scheda dell'atleta. */
    memoryCard: memoryCard,
    reset: reset,
    LOADS: LOADS
  };
  void role;
})();
