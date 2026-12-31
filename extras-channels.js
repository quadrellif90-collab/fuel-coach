/* Fuel Coach — messaggeria e canali esterni.
   Thread condiviso fra coach e atleta (con lo stesso registro di messaggi),
   consegna su email, Telegram e WhatsApp, preferenze di suono e avvisi di
   sistema, token per far arrivare diario e attività da automazioni esterne. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  if (!FC || !X) return;

  var esc = X.esc;
  var api = FC.util.api;
  var statusCache = null;
  var statusLoading = false;
  /* Registro consegne nel riquadro Canali dello staff: si legge e si filtra
     soltanto, senza toccare archivio, preferenze o code di invio. */
  var deliveryState = { channel: 'all', outcome: 'all', data: null, loading: false, error: '' };
  /* Lo stato del Web Push di questa persona su questo browser (chiave e
     sottoscrizione): si legge quando servono le impostazioni, non all'avvio. */
  var pushCache = null;
  /* Il thread viene marcato letto una volta per atleta: senza questo, ogni
     ridisegno della scheda invierebbe una nuova richiesta. */
  var readSent = {};
  /* Chi c'è nel thread (coach e nutrizionisti): serve all'atleta per scegliere
     a chi scrivere, e si chiede al server una volta per atleta. */
  var counterpartCache = { athleteId: '', rows: [] };
  /* Quando la scheda dell'atleta è stata aperta e le fasce in cui non era in
     primo piano: un avviso non letto creato lì è un avviso perso. */
  var PUSH_OPENED_AT = 0;
  var pushAway = [];
  var pushHiddenAt = 0;
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { pushHiddenAt = Date.now(); return; }
    if (document.visibilityState === 'visible' && pushHiddenAt) {
      pushAway.push({ from: pushHiddenAt, to: Date.now() });
      if (pushAway.length > 20) pushAway.shift();
      pushHiddenAt = 0;
    }
  });

  function loadCounterparts(athleteId) {
    if (!athleteId || counterpartCache.athleteId === athleteId) return;
    counterpartCache.athleteId = athleteId;
    api('GET', '/api/messages?athleteId=' + encodeURIComponent(athleteId)).then(function (data) {
      counterpartCache.rows = Array.isArray(data && data.counterparts) ? data.counterparts : [];
      X.render();
    }).catch(function () { counterpartCache.athleteId = ''; });
  }

  function state() { return X.state(); }

  /* SEC-07: i canali personali sono di coach, amministratore e atleta.
     Nutrizionista e nutricoach non vedono il comando: permessi, UI e server
     dicono la stessa cosa. */
  function canChannels() {
    var who = FC.getRole ? FC.getRole() : '';
    return who === 'coach' || who === 'admin' || who === 'atleta';
  }
  function channelsButton(cls) {
    return canChannels() ? '<button class="' + cls + '" data-act="x-channels">Canali</button>' : '';
  }

  /* ---------------- thread ---------------- */

  function threadOf(a) {
    return (a.notes || []).filter(function (n) { return n && n.vis !== false && !n._deleted; })
      .slice()
      .sort(function (x, y) {
        var ax = Number(x.at) || Date.parse(x.date || '') || 0;
        var ay = Number(y.at) || Date.parse(y.date || '') || 0;
        return ax - ay;
      });
  }

  function bubbles(a, perspective) {
    var list = threadOf(a);
    if (!list.length) return '<div class="empty">Nessun messaggio: scrivi il primo.</div>';
    return list.slice(-60).map(function (n) {
      var mine = perspective === 'coach' ? n.author === 'coach' : n.author === 'atleta';
      /* Chi ha scritto, per nome: nel thread ci sono coach, nutrizionisti e
         atleta, quindi il solo «Coach» non direbbe più chi parla. */
      var who;
      if (n.author === 'coach') {
        who = (n.authorName || 'Coach') + (n.authorRole && n.authorRole !== 'coach' ? ' · ' + n.authorRole : '');
      } else {
        who = (n.author === 'atleta' && perspective === 'atleta') ? 'Tu' : (n.authorName || a.name || 'Atleta');
      }
      var to = n.toName ? ' → ' + n.toName : '';
      var via = n.via ? ' · ' + n.via : '';
      var delivery = n.delivery && Object.keys(n.delivery).length
        ? ' · ' + Object.keys(n.delivery).map(function (channel) {
          return channel + (n.delivery[channel] && n.delivery[channel].ok ? ' ✓' : ' ✕');
        }).join(' ')
        : '';
      return '<div class="bubble' + (mine ? ' me' : '') + '">' + esc(n.text) +
        '<time>' + esc(who) + esc(to) + ' · ' + esc(X.when(n.at || n.date)) + esc(via) + esc(delivery) + '</time></div>';
    }).join('');
  }

  function channelPills(contact) {
    if (!statusCache) return '';
    var pref = (contact && contact.pref) || {};
    var email = statusCache.email || {};
    var rows = [
      /* L'email è facoltativa e pronta solo se verificata: senza verifica si
         legge «da verificare», mai come canale pronto. */
      ['email', 'Email', !!email.ready, contact && contact.email,
        email.configured ? 'da verificare' : 'facoltativa', 'Email facoltativa: si attiva dal pannello Canali'],
      ['telegram', 'Telegram', statusCache.telegram.configured, contact && contact.telegramChatId, 'da configurare', 'Chiave non impostata sul server'],
      ['whatsapp', 'WhatsApp', statusCache.whatsapp.configured, contact && contact.whatsapp, 'da configurare', 'Chiave non impostata sul server']
    ];
    return '<div class="chan-pills">' + rows.map(function (row) {
      var active = !!pref[row[0]] && row[3];
      var label = row[1] + (row[2] ? '' : ' (' + row[4] + ')') + (row[3] ? '' : ' (senza recapito)');
      return '<span class="chan-pill' + (active ? ' on' : '') + '"' + (row[2] ? '' : ' title="' + esc(row[5]) + '"') + '>' +
        esc(label) + '</span>';
    }).join('') + '</div>';
  }

  function composer(athleteId, perspective) {
    var action = perspective === 'coach' ? 'x-send-message' : 'x-send-message';
    var rows = perspective === 'coach' ? [] : (counterpartCache.rows || []);
    var to = rows.length
      ? '<label class="field msg-to"><span>A chi scrivi</span><select class="input" id="xMsgTo">' +
        rows.map(function (row, index) {
          return '<option value="' + esc(row.id) + '"' + (index === 0 ? ' selected' : '') + '>' +
            esc(row.name || 'Staff') + (row.role === 'nutrizionista' ? ' · nutrizionista' : (row.role === 'nutricoach' ? ' · nutricoach' : '')) + '</option>';
        }).join('') + '</select></label>'
      : '';
    return '<div class="composer msg-composer">' +
        to +
        '<label class="field msg-text"><span>Messaggio</span>' +
          '<textarea class="input" id="xMsgText" rows="2" placeholder="' + (perspective === 'coach' ? 'Scrivi all’atleta…' : 'Scrivi al coach o al nutrizionista…') + '"></textarea></label>' +
        '<button class="btn primary" data-act="' + action + '" data-id="' + esc(athleteId) + '">Invia</button>' +
      '</div>' +
      '<div class="msg-channels">' +
        '<span class="hint">Invia anche su</span>' +
        '<label class="chan-pill"><input type="checkbox" data-msg-channel="email"> Email</label>' +
        '<label class="chan-pill"><input type="checkbox" data-msg-channel="telegram"> Telegram</label>' +
        '<label class="chan-pill"><input type="checkbox" data-msg-channel="whatsapp"> WhatsApp</label>' +
        channelsButton('btn ghost sm') +
      '</div>' +
      '<p class="hint msg-hint">Il messaggio resta qui nell’app; i canali spuntati ricevono una copia, se attivi per il destinatario.</p>';
  }

  /* ---- lato coach ---- */
  function staffPane(a) {
    if (!a) return '';
    if (canChannels()) loadStatus();
    var contact = a.contact || {};
    var unread = (a.notes || []).filter(function (n) { return n && n.author === 'atleta' && !n.readAt && !n._deleted; }).length;
    var wa = contact.whatsapp && statusCache ? ('https://wa.me/' + contact.whatsapp) : '';
    return '<div class="card"><div class="card-head"><div><h2>Conversazione</h2>' +
        '<div class="hint">' + (unread ? unread + ' messaggi nuovi' : 'tutto letto') + '</div></div>' +
        '<div class="row" style="gap:6px">' +
          (unread ? '<button class="btn sm" data-act="x-mark-read" data-id="' + esc(a.id) + '">Segna letti</button>' : '') +
          channelsButton('btn sm ghost') +
        '</div></div>' +
      '<div class="thread">' + bubbles(a, 'coach') + '</div>' +
      channelPills(contact) +
      composer(a.id, 'coach') +
      (wa ? '<p class="hint" style="margin-top:8px">Apri WhatsApp con <a href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">questo collegamento</a> se preferisci scrivere dal telefono.</p>' : '') +
    '</div>';
  }

  /* ---- lato atleta ---- */
  function athletePane(a) {
    if (!a) return '';
    loadStatus();
    loadCounterparts(a.id);
    var messages = threadOf(a);
    var unread = messages.filter(function (n) { return n.author === 'coach' && !n.readAt; }).length;
    if (unread) {
      markRead(a.id);
      /* il thread è stato aperto: il contatore si azzera subito, non al
         prossimo ridisegno */
      unread = 0;
    }
    var notifications = (state().notifications || []).filter(function (n) { return n.to === a.id; });
    return '<section class="card messages-card" data-msg-card="1"><div class="card-head"><div><h2>Messaggi con il coach e il nutrizionista</h2>' +
        '<div class="hint">' + (unread ? unread + ' nuovi' : (messages.length === 1 ? '1 messaggio' : messages.length + ' messaggi')) + '</div></div></div>' +
      '<div class="thread msg-thread" tabindex="-1">' + bubbles(a, 'atleta') + '</div>' +
      composer(a.id, 'atleta') +
      notesAboutNotifications(notifications) +
    '</section>';
  }

  function notesAboutNotifications(list) {
    if (!list.length) return '';
    var unread = list.filter(function (n) { return !n.read; }).length;
    /* «Solo da leggere» mostra soltanto le non lette: il filtro vive solo a
       schermo, non cancella niente, non tocca le notifiche degli altri e si
       azzera ricaricando l'app. */
    var onlyUnread = !!(FC.getNotifUnreadOnly && FC.getNotifUnreadOnly());
    var visible = (onlyUnread ? list.filter(function (n) { return !n.read; }) : list).slice(-8).reverse();
    var hint = onlyUnread
      ? (unread ? unread + (unread === 1 ? ' notifica da leggere' : ' notifiche da leggere') : 'Nessuna notifica da leggere')
      : (unread ? unread + ' da leggere' : 'Nessuna notifica da leggere');
    var rows = visible.map(function (n) {
      /* Gli avvisi degli assistenti si aprono come prima; anche un avviso di
         messaggio si tocca e porta alla scheda «Messaggi» sul thread. */
      var fullText = n.kind === 'assistant' || n.kind === 'assistant-expiry' || n.kind === 'assistant-daily' || n.kind === 'assistant-paused' || n.kind === 'assistant-errors' || n.kind === 'assistant-idle' || n.kind === 'checkin-missing' || n.kind === 'hydration';
      var openable = fullText || n.kind === 'message';
      var text = fullText
        ? String(n.text || '')
        : String(n.text || '').slice(0, 120) + (String(n.text || '').length > 120 ? '…' : '');
      var body = '<b>' + esc(text) + '</b>' +
        '<div class="health-meta">' + esc(X.when(n.created)) + (n.read ? ' · letto' : ' · nuovo') + '</div>';
      return '<div class="list-row"><div class="grow">' +
        (openable
          ? '<button type="button" class="notif-open" data-notif-open="' + esc(n.id) + '">' + body + '</button>'
          : body) +
        '</div>' +
        (!n.read ? '<button class="btn ghost sm" data-notif-read="' + esc(n.id) + '">Letto</button>' : '') + '</div>';
    }).join('') || '<div class="empty-box msg-notif-empty">Nessuna notifica da leggere</div>';
    return '<div class="msg-notifs"><div class="msg-notifs-head">' +
      '<h3>Avvisi</h3>' +
      '<div class="msg-notifs-tools">' +
      '<label class="msg-notifs-toggle"><input type="checkbox" data-notif-unread="1"' + (onlyUnread ? ' checked' : '') + '> Solo da leggere</label>' +
      '<button type="button" class="btn ghost sm" data-notif-remove-read="1">Elimina lette</button>' +
      '<button type="button" class="btn ghost sm" data-notif-read-all="1">Segna tutte come lette</button></div></div>' +
      '<div class="health-meta msg-notif-hint">' + hint + '</div>' +
      '<div class="msg-notif-list">' + rows + '</div></div>';
  }

  /* ---- impostazioni dei canali nel profilo dell'atleta ---- */
  function settingsCard(a) {
    var contact = (a && a.contact) || {};
    var pref = contact.pref || {};
    return '<section class="card profile-card channels-card"><div class="card-head"><h2>Canali e notifiche</h2>' +
      '<span class="chip">app sempre</span></div>' +
      '<div class="chan-pills">' +
        '<span class="chan-pill on">App</span>' +
        '<span class="chan-pill' + (pref.email && contact.email ? ' on' : '') + '">Email' + (contact.email ? ' · ' + esc(contact.email) : '') + '</span>' +
        '<span class="chan-pill' + (pref.telegram && contact.telegramChatId ? ' on' : '') + '">Telegram</span>' +
        '<span class="chan-pill' + (pref.whatsapp && contact.whatsapp ? ' on' : '') + '">WhatsApp</span>' +
      '</div>' +
      '<p class="hint">Gli avvisi arrivano nell’app (su Telegram se collegato). Gli altri canali ricevono una copia quando li attivi: l’email è facoltativa.</p>' +
      '<div class="profile-actions">' +
        '<button class="btn" data-act="x-channels">Configura</button>' +
        '<button class="btn ghost" data-act="x-notify-settings">Suono e avvisi</button>' +
      '</div></section>';
  }

  function loadStatus() {
    if (statusCache || statusLoading) return;
    statusLoading = true;
    api('GET', '/api/channels').then(function (data) {
      statusCache = data.status || null;
      statusLoading = false;
      X.render();
    }).catch(function () {
      statusLoading = false;
    });
  }

  function markRead(athleteId) {
    if (!athleteId || readSent[athleteId]) return;
    readSent[athleteId] = true;
    var a = X.athleteById(athleteId);
    /* Segna subito in locale: la UI si aggiorna senza aspettare il server. */
    (a && a.notes ? a.notes : []).forEach(function (note) {
      if (note && note.author === 'coach' && !note.readAt) note.readAt = X.today();
    });
    api('POST', '/api/messages/read', { athleteId: athleteId }).catch(function () {
      readSent[athleteId] = false;
    });
  }

  function sendMessage(athleteId) {
    var text = (X.byId('xMsgText') || {}).value || '';
    if (!text.trim()) { X.toast('Scrivi un messaggio', true); return; }
    var channels = Array.prototype.map.call(document.querySelectorAll('[data-msg-channel]:checked'), function (input) {
      return input.getAttribute('data-msg-channel');
    });
    /* A chi scrive: la scelta dell'atleta (coach o nutrizionista); per lo
       staff resta il destinatario del thread, cioè l'atleta. */
    var toEl = X.byId('xMsgTo');
    var payload = { athleteId: athleteId, text: text.trim(), channels: channels };
    if (toEl) payload.to = toEl.value;
    api('POST', '/api/messages', payload).then(function (r) {
      var target = X.athleteById(athleteId);
      if (target && r.message) {
        target.notes = target.notes || [];
        target.notes.push(r.message);
      }
      var delivery = r.delivery || {};
      var failed = Object.keys(delivery).filter(function (c) { return delivery[c] && !delivery[c].ok; });
      X.render();
      X.toast(failed.length ? 'Inviato nell’app · ' + failed.length + ' canale/i non raggiunto/i' : 'Messaggio inviato');
    }).catch(function (error) { X.toast((error && error.message) || 'Invio non riuscito', true); });
  }

  /* ---------------- Web Push: avvisi ad app chiusa ---------------- */

  function pushSupported() {
    return typeof navigator !== 'undefined' && !!navigator.serviceWorker &&
      typeof window !== 'undefined' && 'PushManager' in window &&
      typeof Notification !== 'undefined';
  }

  /* La chiave pubblica arriva in base64url: il browser la vuole in byte. */
  function pushKeyBytes(value) {
    var text = String(value || '').replace(/-/g, '+').replace(/_/g, '/');
    while (text.length % 4) text += '=';
    var raw = atob(text);
    var bytes = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    return bytes;
  }

  /* La sottoscrizione di questo browser: è quella che conta per il pulsante
     (una persona può averla su un altro telefono). `ready` non risolve se il
     service worker non è registrato: dopo due secondi si dice «no». */
  function localPush() {
    if (!pushSupported()) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var done = false;
      function finish(value) { if (done) return; done = true; resolve(value || null); }
      var timer = setTimeout(function () { finish(null); }, 2000);
      try {
        navigator.serviceWorker.ready.then(function (registration) {
          return registration.pushManager.getSubscription();
        }).then(function (subscription) { clearTimeout(timer); finish(subscription); })
          .catch(function () { clearTimeout(timer); finish(null); });
      } catch (e) { clearTimeout(timer); finish(null); }
    });
  }

  function loadPush() {
    return Promise.all([
      api('GET', '/api/push/key').catch(function () { return null; }),
      localPush()
    ]).then(function (out) {
      var data = out[0] && typeof out[0] === 'object' ? out[0] : null;
      pushCache = data ? Object.assign({}, data, { local: !!out[1] }) : null;
      return pushCache;
    });
  }

  /* Il pulsante parla di questo browser, non dell'account: la sottoscrizione
     si legge da `pushManager.getSubscription`. La riga dice cosa cambia e il
     limite di iPhone (servono la schermata Home e iOS 16.4). */
  /* Dopo un avviso perso con l'app chiusa, una riga spiega perché si chiede
     il permesso e offre di attivarlo. Il permesso del browser non si chiede
     all'ingresso: lo si chiede solo quando la persona preme «Attiva avvisi». */
  function pushLostCard(a) {
    if (!a || !window.FCPushPrompt) return '';
    if (!PUSH_OPENED_AT) PUSH_OPENED_AT = Date.now();
    var notifications = (state() && Array.isArray(state().notifications) ? state().notifications : [])
      .filter(function (n) { return n && n.to === a.id; });
    var missed = window.FCPushPrompt.hasMissed(notifications, { openedAt: PUSH_OPENED_AT, away: pushAway });
    if (!missed) return '';
    var supported = pushSupported();
    var permission = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    var standalone = false;
    try {
      standalone = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
        (navigator && navigator.standalone === true);
    } catch (e) { standalone = false; }
    var plan = window.FCPushPrompt.plan({
      missed: true,
      supported: supported,
      permission: permission,
      subscribed: pushCache ? !!pushCache.local : undefined,
      platform: String((navigator && navigator.userAgent) || '') + ' ' + String((navigator && navigator.platform) || ''),
      touch: Number((navigator && navigator.maxTouchPoints) || 0),
      standalone: standalone
    });
    if (!plan || !plan.show) return '';
    return '<div class="notice" data-push-lost="1" style="margin:0 0 12px"><b>Avviso perso</b><br>' + esc(plan.text) +
      (plan.action === 'ask' ? ' <button class="btn sm" data-act="x-push-lost-enable">' + esc(plan.label) + '</button>' : '') +
      (plan.action === 'profile' ? ' <button class="btn sm ghost" data-x-tab="profilo">' + esc(plan.label) + '</button>' : '') +
      '</div>';
  }

  function pushFields() {
    var data = pushCache || {};
    var supported = pushSupported();
    var local = !!data.local;
    var other = !local && !!data.subscribed;
    var mode = !supported ? 'Non disponibili su questo browser'
      : (local ? 'Attivi su questo browser' : 'Non attivi su questo browser');
    return '<div class="list-row"><div style="flex:1"><b>Avvisi sul telefono</b> <span class="hint" style="margin:0">· ' + esc(mode) + '</span>' +
      '<div class="hint" style="margin:0">' + (!supported
        ? 'Questo browser non offre gli avvisi ad app chiusa: gli avvisi restano nell’app.'
        : (local
          ? 'Ricevi gli avvisi anche con l’app chiusa. Disattivali qui se non li vuoi più su questo browser.'
          : 'Con l’app aperta gli avvisi restano nell’app. Attivali qui per riceverli anche ad app chiusa: il browser chiederà il permesso. Su iPhone serve l’app aggiunta alla schermata Home (iOS 16.4).' +
            (other ? ' Sono già attivi su un altro browser.' : ''))) + '</div></div>' +
      (supported && data.key
        ? '<button class="btn sm' + (local ? ' ghost' : '') + '" data-act="x-push-toggle">' + (local ? 'Disattiva' : 'Attiva') + '</button>' +
          (local ? ' <button class="btn sm" data-act="x-push-test">Avviso di prova tra 15 s</button>' : '')
        : '') +
      '</div>';
  }

  function refreshPushBox() {
    var host = X.byId('chanPush');
    if (host) host.innerHTML = pushFields();
  }

  function enablePush() {
    if (!pushSupported()) { X.toast('Avvisi ad app chiusa non disponibili su questo browser', true); return; }
    loadPush().then(function (data) {
      if (!data || !data.key) { X.toast('Chiave degli avvisi non disponibile: riprova più tardi', true); return; }
      return Notification.requestPermission().then(function (permission) {
        if (permission !== 'granted') { X.toast('Avvisi non consentiti dal browser', true); X.render(); return; }
        return navigator.serviceWorker.ready.then(function (registration) {
          return registration.pushManager.getSubscription().then(function (current) {
            if (current) return current;
            return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pushKeyBytes(data.key) });
          }).then(function (subscription) {
            var payload = subscription && subscription.toJSON ? subscription.toJSON() : subscription;
            return api('POST', '/api/push/subscribe', { subscription: payload }).then(function () {
              pushCache = Object.assign({}, pushCache, { subscribed: true, local: true });
              refreshPushBox();
              X.render();
              X.toast('Avvisi ad app chiusa attivi');
            });
          });
        });
      });
    }).catch(function (error) { X.toast((error && error.message) || 'Avvisi non attivati', true); });
  }

  function disablePush() {
    if (!pushSupported()) return Promise.resolve();
    return localPush().then(function (subscription) {
      if (!subscription) {
        /* Nessuna sottoscrizione in questo browser: non si tocca il server
           (senza indirizzo si toglierebbero quelle degli altri browser). */
        return loadPush().then(refreshPushBox);
      }
      var endpoint = subscription.endpoint || '';
      return subscription.unsubscribe().then(function () {
        return api('POST', '/api/push/unsubscribe', endpoint ? { endpoint: endpoint } : {});
      }).then(function (r) {
        pushCache = Object.assign({}, pushCache, { local: false, subscribed: !!(r && r.subscribed) });
        refreshPushBox();
        X.toast('Avvisi ad app chiusa disattivati');
      });
    }).catch(function (error) { X.toast((error && error.message) || 'Non disattivati', true); });
  }

  /* ---------------- registro delle consegne ---------------- */

  function deliveryWhen(at) {
    if (!at) return '—';
    try {
      return new Date(Number(at)).toLocaleString('it-IT', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit'
      });
    } catch (e) { return String(at); }
  }

  function deliveryRowHtml(row) {
    if (!row) return '';
    var ok = row.ok === true;
    return '<div class="list-row chan-delivery-row">' +
      '<div class="grow"><b>' + esc(row.channelLabel || row.channel || '') + '</b> ' +
      '<span class="chip ' + (ok ? 'ok' : 'bad') + '">' + esc(row.outcomeLabel || (ok ? 'Riuscita' : 'Non riuscita')) + '</span>' +
      '<div class="hint">' + esc(deliveryWhen(row.at)) + ' · Destinatario: ' + esc(row.recipient || '—') + '</div>' +
      (ok ? '' : '<div class="hint">Motivo: ' + esc(row.error || 'motivo non indicato') + '</div>') +
      '</div></div>';
  }

  function deliveriesHtml() {
    if (deliveryState.loading) {
      return '<div class="empty-box" data-chan-delivery="loading">Caricamento delle consegne…</div>';
    }
    if (deliveryState.error) {
      return '<div class="notice notice-bad" role="alert"><p>Registro consegne non disponibile: ' +
        esc(deliveryState.error) + '</p>' +
        '<button type="button" class="btn sm" data-act="x-deliveries-retry">Riprova</button></div>';
    }
    var data = deliveryState.data;
    if (!data) return '<div class="empty-box" data-chan-delivery="loading">Caricamento delle consegne…</div>';
    var channels = [{ key: 'all', label: 'Tutti i canali' }].concat(Array.isArray(data.channels) ? data.channels : []);
    var outcomes = Array.isArray(data.outcomes) && data.outcomes.length
      ? data.outcomes
      : [{ key: 'all', label: 'Tutti gli esiti' }, { key: 'ok', label: 'Riuscite' }, { key: 'failed', label: 'Non riuscite' }];
    var currentChannel = data.filters && data.filters.channel ? data.filters.channel : deliveryState.channel;
    var currentOutcome = data.filters && data.filters.outcome ? data.filters.outcome : deliveryState.outcome;
    var filters = '<div class="grid chan-delivery-filters">' +
      '<label class="field"><span>Canale</span><select class="input" id="chanDeliveryChannel">' +
        channels.map(function (row) {
          return '<option value="' + esc(row.key) + '"' + (row.key === currentChannel ? ' selected' : '') + '>' + esc(row.label) + '</option>';
        }).join('') + '</select></label>' +
      '<label class="field"><span>Esito</span><select class="input" id="chanDeliveryOutcome">' +
        outcomes.map(function (row) {
          return '<option value="' + esc(row.key) + '"' + (row.key === currentOutcome ? ' selected' : '') + '>' + esc(row.label) + '</option>';
        }).join('') + '</select></label>' +
      '</div>';
    var entries = Array.isArray(data.entries) ? data.entries : [];
    var body;
    if (!entries.length) {
      body = data.total > 0
        ? '<div class="empty-box" data-chan-delivery="empty-filtered">Nessuna consegna con questi filtri.</div>'
        : '<div class="empty-box" data-chan-delivery="empty">Nessuna consegna registrata: le consegne su email, Telegram, WhatsApp e Web Push compariranno qui.</div>';
    } else {
      body = entries.map(deliveryRowHtml).join('');
    }
    return '<div class="card chan-deliveries-card"><div class="card-head"><div>' +
      '<h3>Consegne recenti</h3>' +
      '<div class="hint">Sola lettura: data, canale, esito, motivo dell’errore e destinatario in forma breve. Nessun testo del messaggio né dato di salute.</div>' +
      '</div><span class="chip">' + esc(String(data.shown || entries.length)) + ' di ' + esc(String(data.matched || 0)) + '</span></div>' +
      filters + body + '</div>';
  }

  function renderDeliveries() {
    var host = X.byId('chanDeliveries');
    if (host) host.innerHTML = deliveriesHtml();
  }

  function loadDeliveries() {
    if (deliveryState.loading) return;
    deliveryState.loading = true;
    deliveryState.data = null;
    deliveryState.error = '';
    renderDeliveries();
    var query = '?channel=' + encodeURIComponent(deliveryState.channel || 'all') +
      '&outcome=' + encodeURIComponent(deliveryState.outcome || 'all');
    api('GET', '/api/channels/deliveries' + query).then(function (data) {
      deliveryState.loading = false;
      deliveryState.data = data;
      deliveryState.error = '';
      renderDeliveries();
    }).catch(function (error) {
      deliveryState.loading = false;
      deliveryState.data = null;
      deliveryState.error = (error && (error.message || error.error)) || 'registro non disponibile';
      renderDeliveries();
    });
  }

  /* ---------------- riquadro canali ---------------- */

  function modal() {
    /* I canali di notifica sono del coach e dell'atleta: per gli altri il
       riquadro lo dice, invece di mostrare le impostazioni del coach. */
    var who = FC.getRole ? FC.getRole() : '';
    if (who !== 'coach' && who !== 'admin' && who !== 'atleta') {
      deliveryState.channel = 'all';
      deliveryState.outcome = 'all';
      deliveryState.data = null;
      deliveryState.error = '';
      deliveryState.loading = false;
      FC.util.openModal('<h2>Canali e notifiche</h2>' +
        '<p class="hint">I canali personali sono del coach, dell’amministratore e dell’atleta, ciascuno con il proprio contatto. Il tuo ruolo non ne ha uno, e le impostazioni del coach non si modificano da qui.</p>' +
        '<div class="section-title">Registro consegne</div>' +
        '<div id="chanDeliveries" aria-live="polite">' + deliveriesHtml() + '</div>' +
        '<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Chiudi</button></div>');
      loadDeliveries();
      return;
    }
    var isStaffViewer = who === 'coach' || who === 'admin';
    if (isStaffViewer) {
      deliveryState.channel = 'all';
      deliveryState.outcome = 'all';
      deliveryState.data = null;
      deliveryState.error = '';
      deliveryState.loading = false;
    }
    FC.util.openModal('<h2>Canali e notifiche</h2><p class="hint">Caricamento…</p>');
    /* Lo stato del webhook del bot è una informazione di servizio: la vede
       solo l'amministratore, che è l'unico a poter chiamare /api/admin. */
    var isAdmin = FC.getRole && FC.getRole() === 'admin';
    var webhookData = isAdmin
      ? api('GET', '/api/admin/channels').catch(function () { return null; })
      : Promise.resolve(null);
    var mailData = isAdmin
      ? api('GET', '/api/email-config').catch(function () { return null; })
      : Promise.resolve(null);
    Promise.all([api('GET', '/api/channels'), webhookData, mailData, loadPush()]).then(function (out) {
      var data = out[0] || {};
      var adminData = out[1];
      var mailCfg = out[2];
      statusCache = data.status || null;
      var contact = data.contact || {};
      var pref = contact.pref || {};
      var status = data.status || { email: {}, telegram: {}, whatsapp: {} };
      var botUsername = data.botUsername || (status.telegram && status.telegram.username) || '';
      FC.util.openModal(
        '<div class="row between"><div><span class="chip">Notifiche</span><h2 style="margin-top:8px">Canali e notifiche</h2></div>' +
        '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
        '<p class="hint">L’app è sempre attiva. Aggiungi i canali su cui ricevere una copia dei messaggi del coach (o, se sei il coach, di ciò che riguarda gli atleti).</p>' +

        '<div class="grid" style="gap:10px">' +
          '<label class="field"><span>Email (facoltativa)</span><input class="input" id="chanEmail" type="email" value="' + esc(contact.email || '') + '" placeholder="nome@dominio.it" autocomplete="email">' +
            (status.email && status.email.ready
              ? '<small class="hint">Invio da ' + esc(status.email.from || '') + ' · verificata</small>'
              : (status.email && status.email.configured
                ? '<small class="hint" style="color:var(--gold)">Da verificare: il dominio non è verificato (facoltativa)</small>'
                : '<small class="hint" style="color:var(--gold)">Facoltativa: invio non configurato (l’amministratore può attivarlo dal pannello Canali)</small>')) + '</label>' +
          '<label class="field"><span>WhatsApp</span><input class="input" id="chanWhatsapp" value="' + esc(contact.whatsapp || '') + '" placeholder="+39 333 1234567" inputmode="tel">' +
            (status.whatsapp && status.whatsapp.configured ? '<small class="hint">WhatsApp Cloud API attiva</small>' : '<small class="hint" style="color:var(--gold)">Cloud API non configurata: resta il collegamento diretto wa.me</small>') + '</label>' +
          '<div class="field"><span>Telegram</span>' +
            (contact.telegramChatId
              ? '<div class="input readonly"><b>Collegato</b>' + (contact.telegramName ? ' · ' + esc(contact.telegramName) : '') + '</div>' +
                '<div class="row wrap" style="gap:8px;margin-top:6px"><button class="btn sm ghost danger" data-act="x-telegram-unlink">Scollega</button></div>'
              : '<div class="row wrap" style="gap:8px"><button class="btn" data-act="x-telegram-link">Genera codice</button>' +
                (botUsername ? '<a class="btn ghost" href="https://t.me/' + esc(botUsername) + '" target="_blank" rel="noopener noreferrer">Apri il bot</a>' : '') + '</div>' +
                '<input class="input" id="chanTelegramId" placeholder="Chat id a mano (ripiego)" inputmode="numeric" aria-label="Chat id Telegram a mano" style="margin-top:8px">') +
            (status.telegram && status.telegram.configured ? '<small class="hint">Bot pronto: nessun costo.</small>' : '<small class="hint" style="color:var(--gold)">Serve TELEGRAM_BOT_TOKEN nelle chiavi del progetto</small>') +
          '</div>' +
        '</div>' +

        setupBox(status) +
        (isAdmin ? emailConfigBox(mailCfg) : '') +

        '<div class="section-title">Verifica</div>' +
        /* La diagnostica interroga i fornitori del servizio: è del coach e
           dell'amministratore, non dell'atleta — il suo pulsante rispondeva 403. */
        (FC.getRole() === 'atleta' ? '' :
          '<div class="row wrap" style="gap:8px">' +
            '<button class="btn sm" data-act="x-channels-diagnose">Controlla i canali</button>' +
            '<span class="hint" style="margin:0">Interroga i fornitori e dice cosa manca davvero</span>' +
          '</div>' +
          '<div id="chanDiagnostics" class="hint" style="margin-top:8px"></div>') +

        '<div class="section-title">Attiva i canali</div>' +
        '<div class="chan-pills">' +
          '<label class="chan-pill on"><input type="checkbox" checked disabled> App</label>' +
          '<label class="chan-pill"><input type="checkbox" id="prefEmail"' + (pref.email ? ' checked' : '') + '> Email (facoltativa)</label>' +
          '<label class="chan-pill"><input type="checkbox" id="prefTelegram"' + (pref.telegram ? ' checked' : '') + '> Telegram</label>' +
          '<label class="chan-pill"><input type="checkbox" id="prefWhatsapp"' + (pref.whatsapp ? ' checked' : '') + '> WhatsApp</label>' +
        '</div>' +
        '<p class="hint" style="margin-top:6px">L’app c’è sempre. Si può spegnere l’email senza spegnere App e Telegram: ogni canale si accende da sé.</p>' +

        '<div class="section-title">Suono e avvisi</div>' +
        soundFields() +

        '<div class="section-title">Avvisi ad app chiusa</div>' +
        '<div id="chanPush">' + pushFields() + '</div>' +

        (isAdmin ? webhookBox(adminData) : '') +

        (isStaffViewer
          ? '<div class="section-title">Registro consegne</div>' +
            '<div id="chanDeliveries" aria-live="polite">' + deliveriesHtml() + '</div>'
          : '') +

        '<div id="chanResult" class="hint" style="margin-top:10px"></div>' +
        '<div class="row wrap" style="justify-content:flex-end;gap:8px;margin-top:14px">' +
          '<button class="btn" data-act="x-channels-test">Invia una prova</button>' +
          '<button class="btn primary" data-act="x-channels-save">Salva</button>' +
        '</div>'
      );
      if (isStaffViewer) loadDeliveries();
    }).catch(function (error) {
      FC.util.openModal('<h2>Canali</h2><p class="hint">' + esc(error.message || 'Non disponibili') + '</p>' +
        '<div class="row" style="justify-content:flex-end"><button class="btn" data-close>Chiudi</button></div>');
    });
  }

  /* Email configurabile dal pannello: fornitore, mittente e chiave cifrata
     nell'archivio. Chi amministra non deve passare dalle variabili di Render. */
  function emailConfigBox(cfg) {
    if (!cfg) return '';
    var saved = cfg.saved || {};
    var providers = cfg.providers || [];
    var badge = cfg.configured && cfg.verified
      ? '<span class="chan-pill on">attiva e verificata</span>'
      : (cfg.configured ? '<span class="chan-pill flag-high">da verificare</span>' : '<span class="chan-pill">facoltativa</span>');
    return '<div class="section-title">Email del sito · facoltativa</div>' +
      '<div class="list-row"><div style="flex:1"><b>Invio delle email</b> ' + badge +
        '<div class="hint" style="margin:0">' + (cfg.configured
          ? (cfg.verified ? 'Invio da ' + esc(cfg.emailFrom || '') + ' con ' + esc(cfg.providerLabel || cfg.provider || '')
            : 'Da verificare: la chiave c’è, ma il dominio non è verificato. Con Resend il piano gratuito consegna solo all’indirizzo del titolare.')
          : 'Mancano: ' + esc((cfg.missing || []).join(', '))) + '</div>' +
        (saved.keySet ? '<div class="hint" style="margin:0">Chiave ' + esc(saved.keyMasked) +
          (saved.keySource === 'pannello' ? ' salvata nel pannello' : ' presa dall’ambiente del servizio') + '</div>' : '') +
      '</div></div>' +
      '<div class="grid" style="gap:8px">' +
        '<label class="field"><span>Fornitore</span><select class="input" id="mailProvider">' +
          providers.map(function (p) {
            var current = saved.provider || cfg.provider;
            return '<option value="' + esc(p.name) + '"' + (p.name === current ? ' selected' : '') + '>' + esc(p.label) + '</option>';
          }).join('') + '</select></label>' +
        '<label class="field"><span>Mittente</span>' +
          '<input class="input" id="mailFrom" value="' + esc(saved.from || '') + '" placeholder="Fuel Coach &lt;ciao@tuodominio.it&gt;" autocomplete="off">' +
          '<small class="hint">Con Resend, finché il dominio non è verificato, il piano gratuito consegna solo all’indirizzo del titolare.</small></label>' +
        '<label class="field"><span>Chiave API</span>' +
          '<input class="input" id="mailKey" type="password" autocomplete="off" placeholder="' +
            (saved.keySet ? 'lascia vuoto per non cambiarla' : 'incolla la chiave del fornitore') + '">' +
          '<small class="hint">Si salva cifrata nell’archivio: dopo il salvataggio si vedono solo le ultime quattro lettere.</small></label>' +
        '<label class="field"><span>Invia la prova a</span>' +
          '<input class="input" id="mailTestTo" type="email" placeholder="tuo@indirizzo.it" autocomplete="email"></label>' +
      '</div>' +
      '<div class="row wrap" style="gap:8px;margin-top:8px">' +
        '<button class="btn primary" data-act="x-mail-save">Salva l’email</button>' +
        '<button class="btn" data-act="x-mail-test">Verifica e invia la prova</button>' +
        (saved.keySet ? '<button class="btn sm ghost danger" data-act="x-mail-clear">Rimuovi la chiave</button>' : '') +
      '</div>' +
      '<div id="mailResult" class="hint" style="margin-top:8px"></div>';
  }

  function mailSave(clear) {
    var providerField = X.byId('mailProvider');
    var fromField = X.byId('mailFrom');
    var keyField = X.byId('mailKey');
    var host = X.byId('mailResult');
    if (host) host.textContent = 'Salvataggio…';
    api('POST', '/api/email-config', {
      provider: providerField ? providerField.value : 'resend',
      from: fromField ? fromField.value : '',
      key: keyField ? keyField.value : '',
      clearKey: !!clear
    }).then(function (r) {
      if (keyField) keyField.value = '';
      if (host) {
        host.innerHTML = r && r.configured
          ? '<span class="chan-pill on">configurata</span> invio da ' + esc(r.emailFrom || '')
          : 'Salvata, ma mancano: ' + esc(((r && r.missing) || []).join(', '));
      }
      statusCache = null;
      X.toast(clear ? 'Chiave rimossa' : 'Email aggiornata');
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Non salvata';
      X.toast((error && error.message) || 'Non salvata', true);
    });
  }

  function mailTest() {
    var field = X.byId('mailTestTo');
    var host = X.byId('mailResult');
    if (host) host.textContent = 'Verifica in corso…';
    api('POST', '/api/email-config/test', { to: field ? field.value : '' }).then(function (r) {
      var check = (r && r.verify) || {};
      var lines = [];
      lines.push(check.ok
        ? 'Chiave valida' + (check.detail ? ' · ' + esc(check.detail) : '')
        : 'Verifica: ' + esc(check.error || 'non riuscita'));
      if (r && r.sent) {
        lines.push(r.sent.ok ? 'Email di prova inviata' : 'Prova non inviata: ' + esc(r.sent.error || ''));
      }
      if (host) host.innerHTML = lines.map(function (line) { return '<div>' + line + '</div>'; }).join('');
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Verifica non riuscita';
    });
  }

  function soundFields() {
    var prefs = X.prefs();
    var options = [['chime', 'Campanella'], ['ping', 'Ping'], ['basso', 'Tonfo'], ['trillo', 'Trillo'], ['silenzio', 'Silenzioso']];
    return '<div class="grid" style="gap:8px">' +
      '<label class="field"><span>Suono</span><select class="input" id="prefSound">' + options.map(function (o) {
        return '<option value="' + o[0] + '"' + (prefs.sound === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select></label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="prefSoundOn"' + (prefs.soundOn ? ' checked' : '') + '> Riproduci un suono quando arriva un messaggio</label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="prefVibrate"' + (prefs.vibrate ? ' checked' : '') + '> Vibra sul telefono</label>' +
      '<label class="row" style="gap:8px;align-items:center"><input type="checkbox" id="prefDesktop"' + (prefs.desktop ? ' checked' : '') + '> Avviso di sistema del browser (con l’app aperta)</label>' +
      '<div class="row wrap" style="gap:8px"><button class="btn sm" data-act="x-sound-test">Prova il suono</button>' +
      '<button class="btn sm ghost" data-act="x-desktop-ask">Attiva gli avvisi di sistema</button></div>' +
    '</div>';
  }

  /* Webhook del bot: senza registrazione Telegram consegna solo a chi interroga
     getUpdates, e un servizio che dorme non lo fa mai. */
  function webhookBox(data) {
    var expected = (data && data.expectedWebhookUrl) || (location.origin + '/api/channels/telegram/webhook');
    var info = (data && data.webhook) || null;
    var ready = !!(data && data.status && data.status.telegram && data.status.telegram.configured);
    var registered = !!(info && info.url);
    var parts = [];
    parts.push('<div class="section-title">Bot Telegram del sito</div>');
    parts.push('<div class="field"><span>Webhook</span>');
    if (!ready) {
      parts.push('<div class="input readonly">Bot non configurato</div>' +
        '<small class="hint" style="color:var(--gold)">Serve TELEGRAM_BOT_TOKEN nelle chiavi del progetto</small>');
    } else if (registered) {
      parts.push('<div class="input readonly"><b>Webhook attivo</b>' +
        (info.url === expected ? '' : ' · indirizzo diverso da quello atteso') + '</div>' +
        '<small class="hint">' + esc(info.url) + '</small>');
    } else {
      parts.push('<div class="input readonly">Webhook non registrato</div>');
    }
    if (info && info.lastError) {
      parts.push('<small class="hint" style="color:var(--gold)">Ultimo errore: ' + esc(info.lastError) + '</small>');
    }
    if (ready) {
      parts.push('<small class="hint">Indirizzo: ' + esc(expected) + '</small>');
      parts.push('<div class="row wrap" style="gap:8px;margin-top:8px">' +
        '<button class="btn" data-act="x-telegram-webhook">' + (registered ? 'Registra di nuovo' : 'Registra il webhook') + '</button>' +
        '</div>');
    }
    parts.push('<p class="hint">Con il webhook registrato il bot riceve i messaggi anche quando il servizio è fermo o inattivo.</p>');
    parts.push('</div>');
    return parts.join('');
  }

  function registerWebhook() {
    api('POST', '/api/admin/channels/telegram-webhook', {}).then(function () {
      X.toast('Webhook registrato');
      statusCache = null;
      modal();
    }).catch(function (error) {
      X.toast((error && error.message) || 'Webhook non registrato', true);
    });
  }

  /* Passi di configurazione: compaiono solo per i canali che il server non ha
     ancora attivato, con l'ordine di difficoltà reale (Telegram è il più rapido). */
  function setupBox(status) {
    var email = status.email || {};
    var telegram = status.telegram || {};
    var whatsapp = status.whatsapp || {};
    var steps = [];
    if (!telegram.configured) {
      steps.push('<div class="list-row"><div><b>Telegram · 5 minuti, gratis</b>' +
        '<div class="hint" style="margin:0">1. Su Telegram apri <b>@BotFather</b>, invia <code>/newbot</code> e scegli un nome.</div>' +
        '<div class="hint" style="margin:0">2. Copia il token che ti dà.</div>' +
        '<div class="hint" style="margin:0">3. Su Render → Environment aggiungi <code>TELEGRAM_BOT_TOKEN</code> e <code>TELEGRAM_BOT_USERNAME</code>, poi salva.</div>' +
        '<div class="hint" style="margin:0">4. Torna qui e premi “Genera codice”: al riavvio il webhook si registra da solo.</div></div>' +
        '<a class="btn sm ghost" href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer">Apri BotFather</a></div>');
    }
    if (!email.configured || !email.verified) {
      steps.push(email.configured
        ? '<div class="list-row"><div><b>Email · facoltativa</b>' +
          '<div class="hint" style="margin:0">La chiave c’è, ma il dominio non è verificato: Resend consegna solo all’indirizzo del titolare. Per gli atleti restano l’app e Telegram.</div>' +
          '<div class="hint" style="margin:0">Verifica il dominio su <code>resend.com/domains</code>, poi premi «Controlla i canali».</div>' +
          '</div><a class="btn sm ghost" href="https://resend.com/domains" target="_blank" rel="noopener noreferrer">Verifica il dominio</a></div>'
        : '<div class="list-row"><div><b>Email · facoltativa</b>' +
          '<div class="hint" style="margin:0">Solo se vuoi ricevere email: crea una API key su <code>resend.com</code> (o SendGrid, Mailgun, Brevo), poi impostala dal pannello Canali (o su Render con <code>' +
          esc(email.provider === 'sendgrid' ? 'SENDGRID_API_KEY' : (email.provider === 'mailgun' ? 'MAILGUN_API_KEY' : (email.provider === 'brevo' ? 'BREVO_API_KEY' : 'RESEND_API_KEY'))) +
          '</code> e <code>EMAIL_FROM</code>).</div>' +
          '<div class="hint" style="margin:0">Senza email gli avvisi arrivano nell’app (su Telegram se collegato). Finché il dominio non è verificato il piano gratuito consegna solo al tuo indirizzo.</div>' +
          (email.missing && email.missing.length ? '<div class="hint" style="margin:0">Mancano: ' + esc(email.missing.join(', ')) + '</div>' : '') +
          '</div><a class="btn sm ghost" href="https://resend.com/api-keys" target="_blank" rel="noopener noreferrer">Crea la chiave</a></div>');
    }
    if (!whatsapp.configured) {
      steps.push('<div class="list-row"><div><b>WhatsApp · facoltativo</b>' +
        '<div class="hint" style="margin:0">Richiede Meta Business e un numero dedicato: 1-2 ore e approvazione. Nel frattempo il collegamento diretto wa.me funziona sempre.</div></div>' +
        '<a class="btn sm ghost" href="https://developers.facebook.com/docs/whatsapp/cloud-api/get-started" target="_blank" rel="noopener noreferrer">Guida</a></div>');
    }
    if (!steps.length) return '';
    return '<div class="section-title">Canali facoltativi da attivare</div>' +
      '<p class="hint" style="margin:0 0 6px">L’app c’è sempre e gli avvisi arrivano lì. In ordine di difficoltà: Telegram è il più rapido e non ha costi; l’email è un passo a parte, solo se la vuoi.</p>' +
      steps.join('');
  }

  function diagnose() {
    var host = X.byId('chanDiagnostics');
    if (host) host.textContent = 'Controllo in corso…';
    api('GET', '/api/channels/diagnostics').then(function (data) {
      var diag = data.diagnostics || {};
      var lines = [];
      var email = diag.email || {};
      lines.push(email.ok
        ? 'Email (' + esc(email.label || '') + '): chiave valida' + (email.detail ? ' · ' + esc(email.detail) : '')
        : 'Email: ' + esc(email.error || 'non configurata'));
      var telegram = diag.telegram || {};
      lines.push(telegram.ok
        ? 'Telegram: bot @' + esc(telegram.bot || '') + (telegram.webhook ? ' · webhook attivo' : ' · webhook non registrato') +
          (telegram.lastError ? ' · ultimo errore: ' + esc(telegram.lastError) : '')
        : 'Telegram: ' + esc(telegram.error || 'non configurato'));
      var whatsapp = diag.whatsapp || {};
      lines.push(whatsapp.ok
        ? 'WhatsApp: ' + esc(whatsapp.number || '') + (whatsapp.quality ? ' · qualità ' + esc(whatsapp.quality) : '')
        : 'WhatsApp: ' + esc(whatsapp.error || 'non configurato') + (whatsapp.fallback ? ' · ' + esc(whatsapp.fallback) : ''));
      if (host) host.innerHTML = lines.map(function (line) { return '<div>' + line + '</div>'; }).join('');
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Controllo non riuscito';
    });
  }

  function soundModal() {
    FC.util.openModal('<div class="row between"><div><span class="chip">Audio</span><h2 style="margin-top:8px">Suono e avvisi</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      soundFields() +
      '<div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn primary" data-act="x-sound-save">Salva</button></div>');
  }

  function readSoundPrefs() {
    return {
      sound: (X.byId('prefSound') || {}).value || 'chime',
      soundOn: !!(X.byId('prefSoundOn') || {}).checked,
      vibrate: !!(X.byId('prefVibrate') || {}).checked,
      desktop: !!(X.byId('prefDesktop') || {}).checked
    };
  }

  function saveContact() {
    var payload = {
      email: (X.byId('chanEmail') || {}).value || '',
      whatsapp: (X.byId('chanWhatsapp') || {}).value || '',
      pref: {
        email: !!(X.byId('prefEmail') || {}).checked,
        telegram: !!(X.byId('prefTelegram') || {}).checked,
        whatsapp: !!(X.byId('prefWhatsapp') || {}).checked,
        app: true
      }
    };
    /* Il chat id a mano resta come ripiego: se il campo c'è e ha un valore si
       salva con il resto del contatto; se manca, la chat collegata non cambia. */
    var manualChat = X.byId('chanTelegramId');
    var manualChatId = manualChat ? String(manualChat.value || '').replace(/[^0-9-]/g, '').slice(0, 24) : '';
    if (manualChatId) {
      payload.telegramChatId = manualChatId;
      payload.telegramName = '';
    }
    X.savePrefs(readSoundPrefs());
    var host = X.byId('chanResult');
    api('POST', '/api/channels/contact', payload).then(function (r) {
      var a = X.athleteById((FC.getMe() || {}).athleteId);
      if (a && r.contact) a.contact = r.contact;
      if (host) host.innerHTML = 'Canali salvati.';
      X.toast('Canali aggiornati');
      X.render();
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Salvataggio non riuscito';
      X.toast((error && error.message) || 'Salvataggio non riuscito', true);
    });
  }

  function testChannels() {
    var host = X.byId('chanResult');
    var wanted = [];
    if ((X.byId('prefEmail') || {}).checked) wanted.push('email');
    if ((X.byId('prefTelegram') || {}).checked) wanted.push('telegram');
    if ((X.byId('prefWhatsapp') || {}).checked) wanted.push('whatsapp');
    if (!wanted.length) { X.toast('Attiva almeno un canale', true); return; }
    if (host) host.textContent = 'Invio della prova…';
    api('POST', '/api/channels/test', { channels: wanted }).then(function (r) {
      var results = r.results || {};
      var lines = Object.keys(results).map(function (channel) {
        var ok = results[channel] && results[channel].ok;
        return channel + ': ' + (ok ? 'consegnato' : (results[channel].error || 'non riuscito'));
      });
      if (host) host.innerHTML = lines.map(esc).join('<br>');
    }).catch(function (error) {
      if (host) host.textContent = (error && error.message) || 'Prova non riuscita';
    });
  }

  function telegramCodeModal(r) {
    var html = '<div class="notice"><b>Collega Telegram</b><br>1. Apri il bot e premi Start, in chat privata.<br>2. Invia il codice <b>' + esc(r.code) + '</b>.' +
      (r.deepLink ? '<br><a href="' + esc(r.deepLink) + '" target="_blank" rel="noopener noreferrer">Apri il bot con il codice già pronto</a>' : '') +
      '<br>Il codice scade fra ' + esc(r.expiresInMinutes || 15) + ' minuti.</div>' +
      '<p class="hint">Con il webhook del bot attivo il collegamento arriva da solo; senza webhook, dopo aver scritto al bot premi «Ho inviato il codice».</p>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn primary" data-act="x-telegram-verify">Ho inviato il codice</button></div>';
    FC.util.openModal(html);
  }

  function telegramLink() {
    api('POST', '/api/channels/telegram-link', {}).then(telegramCodeModal)
      .catch(function (error) { X.toast((error && error.message) || 'Telegram non disponibile', true); });
  }

  /* «Apri Telegram» dal profilo: genera il codice monouso e apre il bot con il
     collegamento pronto. La scheda si apre subito, prima della risposta, così
     il browser non la blocca; se non si apre, resta la finestra con il codice. */
  function telegramOpen() {
    var win = null;
    try { win = window.open('', '_blank'); } catch (e) { win = null; }
    api('POST', '/api/channels/telegram-link', {}).then(function (r) {
      if (!r || !r.deepLink) {
        if (win) { try { win.close(); } catch (e) { /* nulla */ } }
        telegramCodeModal(r || {});
        return;
      }
      if (win) {
        win.opener = null;
        win.location.href = r.deepLink;
      } else {
        var opened = window.open(r.deepLink, '_blank', 'noopener');
        if (!opened) { telegramCodeModal(r); return; }
      }
      X.toast('Premi Start nel bot: appena torni il profilo si aggiorna');
    }).catch(function (error) {
      if (win) { try { win.close(); } catch (e) { /* nulla */ } }
      X.toast((error && error.message) || 'Telegram non disponibile', true);
    });
  }

  function telegramVerify() {
    api('POST', '/api/channels/telegram-verify', {}).then(function (r) {
      var a = X.athleteById((FC.getMe() || {}).athleteId);
      if (a && a.contact) {
        a.contact.telegramChatId = r.telegramChatId;
        if (r.telegramName) a.contact.telegramName = r.telegramName;
        a.contact.pref = Object.assign({}, a.contact.pref, { telegram: true });
      }
      FC.util.closeModal();
      X.toast('Telegram collegato');
      X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Codice non ancora ricevuto', true); });
  }

  /* Scollegare Telegram: si azzera la chat del contatto e la preferenza si
     spegne, con il resto del contatto com'è. Nessuna rotta nuova: si usa
     `/api/channels/contact`, la stessa che salva i canali. */
  function telegramUnlink() {
    api('GET', '/api/channels').then(function (data) {
      var contact = (data && data.contact) || {};
      var pref = Object.assign({}, contact.pref || {}, { telegram: false });
      return api('POST', '/api/channels/contact', {
        email: contact.email || '',
        whatsapp: contact.whatsapp || '',
        telegramChatId: '',
        telegramName: '',
        pref: pref
      });
    }).then(function (r) {
      var a = X.athleteById((FC.getMe() || {}).athleteId);
      if (a && r && r.contact) a.contact = r.contact;
      statusCache = null;
      X.toast('Telegram scollegato');
      /* Dalla finestra Canali si riapre la finestra; dal profilo basta il
         ridisegno, che mostra di nuovo «Apri Telegram». */
      if (X.byId('chanResult')) modal(); else X.render();
    }).catch(function (error) { X.toast((error && error.message) || 'Non scollegato', true); });
  }

  /* ---------------- token per le automazioni ---------------- */
  function ingestModal() {
    var a = X.athleteById((FC.getMe() || {}).athleteId) || X.state().athletes[0];
    var hasToken = !!(a && a.integrations && a.integrations.ingest);
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Automazioni</span><h2 style="margin-top:8px">Token personale</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Con questo token un’automazione può inviare al tuo diario pasti, acqua e attività senza il login. Si usa una volta sola: il token completo si vede solo subito dopo averlo generato.</p>' +
      (hasToken ? '<div class="notice">Esiste già un token attivo' + (a.integrations.ingest.lastUsedAt ? ' · ultimo uso ' + esc(X.when(a.integrations.ingest.lastUsedAt)) : '') + '.</div>' : '') +
      '<div class="row wrap" style="gap:8px;margin-top:10px">' +
        '<button class="btn primary" data-act="x-ingest-generate">' + (hasToken ? 'Rigenera' : 'Genera') + '</button>' +
        (hasToken ? '<button class="btn ghost danger" data-act="x-ingest-revoke">Revoca</button>' : '') +
      '</div>' +
      '<div id="xIngestResult" class="hint" style="margin-top:12px"></div>' +
      '<p class="hint" style="margin-top:12px">Esempio di chiamata:<br>' +
      '<code>POST /api/ingest</code> con header <code>Authorization: Bearer &lt;token&gt;</code> e corpo:<br>' +
      '<code>{"entries":[{"date":"2026-03-05","meal":"Pranzo","foodName":"Pasta al pomodoro","kcal":620,"p":20,"c":100,"fat":12}],"water":[{"amount":500}],"activities":[{"id":"garmin_1","date":"2026-03-05","name":"Giro","duration":90,"distance":45}]}</code></p>'
    );
  }

  function ingestGenerate() {
    api('POST', '/api/ingest-token', { action: 'generate' }).then(function (r) {
      var host = X.byId('xIngestResult');
      if (host) {
        host.innerHTML = '<div class="notice"><b>Copia ora il token</b><br><code style="word-break:break-all">' + esc(r.token) + '</code>' +
          '<br>Indirizzo: <code>' + esc(location.origin + r.endpoint) + '</code></div>';
      }
      X.toast('Token generato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non generato', true); });
  }

  function ingestRevoke() {
    api('POST', '/api/ingest-token', { action: 'revoke' }).then(function () {
      FC.util.closeModal();
      X.toast('Token revocato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non revocato', true); });
  }

  /* ---------------- feed del calendario ---------------- */
  function icsModal() {
    var a = X.athleteById((FC.getMe() || {}).athleteId) || X.state().athletes[0];
    var slot = a && a.integrations && a.integrations.ics;
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Calendario</span><h2 style="margin-top:8px">Allenamenti nel telefono</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p class="hint">Con questo indirizzo il calendario del telefono mostra allenamenti e gare che il coach ti assegna, e si aggiorna da solo. Non contiene peso, diario o dati di salute.</p>' +
      (slot ? '<div class="notice">Feed attivo' + (slot.lastUsedAt ? ' · ultimo scaricamento ' + esc(X.when(slot.lastUsedAt)) : ' · mai scaricato') + '.</div>' : '') +
      '<div class="row wrap" style="gap:8px;margin-top:10px">' +
        '<button class="btn primary" data-act="x-ics-generate">' + (slot ? 'Rigenera indirizzo' : 'Genera indirizzo') + '</button>' +
        (slot ? '<button class="btn ghost danger" data-act="x-ics-revoke">Revoca</button>' : '') +
      '</div>' +
      '<div id="xIcsResult" class="hint" style="margin-top:12px"></div>' +
      '<p class="hint" style="margin-top:12px">Sul telefono: <b>Calendario</b> → <b>Aggiungi calendario</b> → <b>Aggiungi abbonamento</b> e incolla l’indirizzo. Trattalo come una password: chi lo ha vede i tuoi impegni.</p>'
    );
  }

  function icsGenerate() {
    api('POST', '/api/ics-token', { action: 'generate' }).then(function (r) {
      var host = X.byId('xIcsResult');
      if (host) {
        host.innerHTML = '<div class="notice"><b>Copia ora l’indirizzo</b><br>' +
          '<code style="word-break:break-all">' + esc(r.url) + '</code>' +
          (r.webcal ? '<br>Abilità «webcal» per il calendario di iPhone: <code style="word-break:break-all">' + esc(r.webcal) + '</code>' : '') +
          '</div>';
      }
      X.toast('Indirizzo del calendario generato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non generato', true); });
  }

  function icsRevoke() {
    api('POST', '/api/ics-token', { action: 'revoke' }).then(function () {
      FC.util.closeModal();
      X.toast('Feed del calendario revocato');
    }).catch(function (error) { X.toast((error && error.message) || 'Non revocato', true); });
  }

  /* ---------------- eventi ---------------- */

  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var el = t.closest('[data-act]');
    if (!el) return;
    var name = el.getAttribute('data-act');
    if (String(name).indexOf('x-') !== 0) return;
    var handled = true;
    if (name === 'x-channels') modal();
    else if (name === 'x-channels-save') saveContact();
    else if (name === 'x-channels-test') testChannels();
    else if (name === 'x-channels-diagnose') diagnose();
    else if (name === 'x-deliveries-retry') loadDeliveries();
    else if (name === 'x-mail-save') mailSave(false);
    else if (name === 'x-mail-clear') mailSave(true);
    else if (name === 'x-mail-test') mailTest();
    else if (name === 'x-telegram-webhook') registerWebhook();
    else if (name === 'x-send-message') sendMessage(el.getAttribute('data-id'));
    else if (name === 'x-mark-read') { readSent[el.getAttribute('data-id')] = false; markRead(el.getAttribute('data-id')); X.render(); }
    else if (name === 'x-telegram-link') telegramLink();
    else if (name === 'x-telegram-open') telegramOpen();
    else if (name === 'x-telegram-verify') telegramVerify();
    else if (name === 'x-telegram-unlink') telegramUnlink();
    else if (name === 'x-notify-settings') soundModal();
    else if (name === 'x-push-toggle') { if ((pushCache || {}).local) disablePush(); else enablePush(); }
    else if (name === 'x-push-test') {
      api('POST', '/api/push/test', { delaySeconds: 15 }).then(function (r) {
        X.toast('Avviso di prova tra ' + r.delaySeconds + ' secondi: chiudi l’app e aspetta');
      }).catch(function (e) { X.toast(e.message || 'Prova non riuscita', true); });
    }
    else if (name === 'x-push-lost-enable') enablePush();
    else if (name === 'x-sound-save') { X.savePrefs(readSoundPrefs()); FC.util.closeModal(); X.toast('Preferenze salvate'); }
    else if (name === 'x-sound-test') { X.savePrefs(readSoundPrefs()); X.playSound(); }
    else if (name === 'x-desktop-ask') {
      X.askDesktop().then(function (result) {
        X.toast(result === 'granted' ? 'Avvisi di sistema attivi' : 'Avvisi di sistema non consentiti dal browser', result !== 'granted');
      });
    }
    else if (name === 'x-ingest-token') ingestModal();
    else if (name === 'x-ingest-generate') ingestGenerate();
    else if (name === 'x-ingest-revoke') ingestRevoke();
    else if (name === 'x-ics-token') icsModal();
    else if (name === 'x-ics-generate') icsGenerate();
    else if (name === 'x-ics-revoke') icsRevoke();
    else handled = false;
    if (handled) { e.preventDefault(); e.stopPropagation(); }
  }, true);

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'chanDeliveryChannel') {
      deliveryState.channel = String(t.value || 'all');
      loadDeliveries();
    } else if (t.id === 'chanDeliveryOutcome') {
      deliveryState.outcome = String(t.value || 'all');
      loadDeliveries();
    }
  });

  window.FCMessages = {
    athletePane: athletePane,
    staffPane: staffPane,
    settingsCard: settingsCard,
    threadOf: threadOf,
    sendMessage: sendMessage,
    modal: modal,
    soundModal: soundModal,
    ingestModal: ingestModal,
    icsModal: icsModal
  };
  window.FCChannels = {
    modal: modal,
    soundModal: soundModal,
    ingestModal: ingestModal,
    icsModal: icsModal,
    pushLostCard: pushLostCard,
    refreshStatus: function () { statusCache = null; loadStatus(); }
  };
})();
