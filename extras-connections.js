/* Fuel Coach — connessioni ai servizi esterni.
   L'atleta collega i servizi di allenamento (OAuth) e, se vuole, le proprie
   chiavi dei servizi nutrizionali; l'amministratore inserisce le credenziali
   dell'applicazione. Le chiavi restano sul server, cifrate: qui si vede solo
   lo stato e la maschera. */
(function () {
  'use strict';

  var FC = window.FC;
  var X = window.FCX;
  if (!FC || !X) return;

  var esc = X.esc;
  var api = FC.util.api;
  var cache = { athleteId: '', data: null, at: 0, loading: false, error: '' };
  var adminCache = { data: null, at: 0, loading: false };
  var catalogCache = { data: null, at: 0, loading: false, error: '' };

  function loadAthlete(athleteId, rerender) {
    if (!athleteId || cache.loading) return;
    if (cache.athleteId === athleteId && (cache.data || cache.error) && Date.now() - cache.at < 30000) return;
    if (cache.athleteId !== athleteId) cache.data = null;
    cache.athleteId = athleteId;
    cache.error = '';
    cache.loading = true;
    api('GET', '/api/connections?athleteId=' + encodeURIComponent(athleteId)).then(function (data) {
      cache.athleteId = athleteId;
      cache.data = data;
      cache.at = Date.now();
      cache.loading = false;
      if (rerender) rerender();
    }).catch(function (error) {
      cache.loading = false;
      cache.error = (error && error.message) || 'connessioni non disponibili';
      cache.at = Date.now();
      if (rerender) rerender();
    });
  }

  function loadAdmin(rerender) {
    /* /api/admin/providers è riservata all'amministratore: per il coach non
       parte nessuna richiesta (finirebbe in 403 a ogni disegno). */
    if (!(FC.getRole && FC.getRole() === 'admin')) return;
    if (adminCache.loading) return;
    /* Senza questa scadenza ogni ridisegno faceva una nuova richiesta, che a sua
       volta ridisegnava: ciclo senza fine e scheda ferma su "Caricamento…". */
    if (adminCache.at && Date.now() - adminCache.at < 30000) return;
    adminCache.loading = true;
    api('GET', '/api/admin/providers').then(function (data) {
      adminCache.data = data;
      adminCache.at = Date.now();
      adminCache.loading = false;
      if (rerender) rerender();
    }).catch(function (error) {
      adminCache.loading = false;
      adminCache.error = (error && error.message) || 'credenziali non disponibili';
      adminCache.at = Date.now();
      if (rerender) rerender();
    });
  }

  /* Catalogo delle integrazioni pronte: quali sono già configurate sul server,
     quali vanno configurate una volta e quali chiedono la chiave dell'atleta. */
  function loadCatalog(rerender) {
    if (FC.getRole && FC.getRole() === 'atleta') return;
    if (catalogCache.loading) return;
    if (catalogCache.at && Date.now() - catalogCache.at < 30000) return;
    catalogCache.loading = true;
    api('GET', '/api/connections/catalog').then(function (data) {
      catalogCache.data = data;
      catalogCache.at = Date.now();
      catalogCache.loading = false;
      catalogCache.error = '';
      if (rerender) rerender();
    }).catch(function (error) {
      catalogCache.loading = false;
      catalogCache.error = (error && error.message) || 'catalogo non disponibile';
      catalogCache.at = Date.now();
      if (rerender) rerender();
    });
  }

  /* Chi guarda: le note di configurazione (variabili d'ambiente, prezzi dei
     servizi) riguardano chi amministra, non l'atleta. */
  function isAdmin() { return !!(FC.getRole && FC.getRole() === 'admin'); }
  function isStaff() { return !!(FC.getRole && FC.getRole() !== 'atleta'); }

  function statusPill(provider) {
    if (provider.connected) return '<span class="chan-pill on">collegato</span>';
    if (!provider.configured) return '<span class="chan-pill flag-high">da configurare sul server</span>';
    return '<span class="chan-pill">non collegato</span>';
  }

  /* Sincronizzazione manuale: una o tutte le connessioni di allenamento.
     Il pannello dice quanti allenamenti sono arrivati e, se qualcosa è andato
     storto, il motivo servizio per servizio. */
  function syncNow(provider, button) {
    var athleteId = cache.athleteId;
    if (button) {
      button.disabled = true;
      button.textContent = 'Sincronizzo…';
    }
    var body = { athleteId: athleteId };
    if (provider && provider !== 'all') body.provider = provider;
    api('POST', '/api/connections/sync?athleteId=' + encodeURIComponent(athleteId), body).then(function (r) {
      var rows = (r && r.results) || [];
      var added = rows.reduce(function (sum, row) { return sum + (Number(row.added) || 0); }, 0);
      var metrics = rows.reduce(function (sum, row) { return sum + (Number(row.metrics) || 0); }, 0);
      var failed = rows.filter(function (row) { return !row.ok; });
      var parts = [];
      if (added) parts.push('Nuove attività: ' + added);
      if (metrics) parts.push('Giornate salute: ' + metrics);
      failed.forEach(function (row) {
        parts.push(row.provider + ': ' + (row.error || 'non riuscito'));
      });
      if (!parts.length) parts.push('Nessun nuovo dato');
      X.toast(parts.join(' · ').slice(0, 220), failed.length > 0);
      cache.at = 0;
      X.render();
    }).catch(function (error) {
      if (button) {
        button.disabled = false;
        button.textContent = 'Sincronizza ora';
      }
      X.toast((error && error.message) || 'Sincronizzazione non riuscita', true);
    });
  }

  function canOperate(athlete) {
    var role = FC.getRole ? FC.getRole() : '';
    if (role === 'atleta' || role === 'admin') return true;
    if (role !== 'coach' && role !== 'nutricoach') return false;
    var owner = String((athlete && athlete.coachId) || '');
    var me = FC.getMe ? FC.getMe() : null;
    var staffId = String((me && me.staffId) || '');
    return !owner || (!!staffId && owner === staffId);
  }
  function providerRow(provider, athlete) {
    var when = provider.lastSync ? new Date(provider.lastSync).toLocaleString('it-IT') : '';
    var isTraining = provider.kind === 'training';
    var operate = canOperate(athlete);
    var authorize = !!(FC.getRole && FC.getRole() === 'atleta');
    var canSync = operate && isTraining && provider.connected && !provider.needsReauth &&
      !(provider.key === 'whoop' && provider.healthConsent === false);
    return '<div class="health-row"><div class="health-main"><b>' + esc(provider.label) + '</b> ' + statusPill(provider) +
      (provider.needsReauth ? ' <span class="chan-pill flag-high">da riautorizzare</span>' : '') +
      '<div class="health-meta">' + esc(provider.note || '') + '</div>' +
      (isStaff() && provider.cost ? '<div class="health-meta">' + esc(provider.cost) + '</div>' : '') +
      (provider.account ? '<div class="health-meta">account ' + esc(provider.account) + '</div>' : '') +
      (when ? '<div class="health-meta">ultima sincronizzazione ' + esc(when) + '</div>' : '') +
      (provider.lastError ? '<div class="health-meta connection-error">' + esc(provider.lastError.slice(0, 160)) + '</div>' : '') +
      (provider.needsReauth
        ? '<div class="health-meta">L’autorizzazione è scaduta o è stata revocata: premi Riautorizza per rinnovarla.</div>'
        : '') +
      (provider.key === 'whoop' && provider.healthConsent === false
        ? '<div class="health-meta">Consenso ai dati di salute mancante o revocato: WHOOP non importa nuovi dati.</div>' : '') +
      (isAdmin() && !provider.configured && provider.missing && provider.missing.length
        ? '<div class="health-meta">mancano: ' + esc(provider.missing.join(', ')) + '</div>' : '') +
      '</div><div class="health-actions">' +
        (canSync ? '<button class="btn sm" data-conn-sync="' + esc(provider.key) + '">Sincronizza ora</button>' : '') +
        (provider.connected
          ? (provider.needsReauth && authorize
            ? '<button class="btn sm" data-conn-authorize="' + esc(provider.key) + '">Riautorizza</button>'
            : '') +
            (operate ? '<button class="btn sm ghost danger" data-conn-revoke="' + esc(provider.key) + '">Revoca</button>' : '')
          : (authorize ? '<button class="btn sm" data-conn-authorize="' + esc(provider.key) + '"' + (provider.configured ? '' : ' disabled') + '>Autorizza</button>' : '')) +
        (provider.console ? '<a class="btn sm ghost" href="' + esc(provider.console) + '" target="_blank" rel="noopener noreferrer">Istruzioni</a>' : '') +
      '</div></div>';
  }

  /* Intervals.icu è la via più semplice: un account gratuito, una API key, e
     arrivano le attività di Polar, COROS, Wahoo e Zwift senza registrare
     un'applicazione per ogni servizio. Dalla stessa chiave partono le **sedute
     pianificate** del calendario, e da lì arrivano all'orologio Garmin se
     l'atleta lo collega qui. Garmin ha invece il suo riquadro con la chiave
     personale, qui sotto. Strava resta fuori: i suoi termini non permettono di
     ri-esporre i dati tramite un altro servizio. */
  function intervalsBlock(athlete) {
    if (!athlete) return '';
    if (!(FC.getRole && FC.getRole() === 'atleta')) return '';
    var slot = (athlete.integrations && athlete.integrations.intervals) || null;
    if (slot && slot.connected) {
      var when = (slot.lastSync || slot.lastSyncedAt) ? new Date(slot.lastSync || slot.lastSyncedAt).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : 'mai sincronizzato';
      return '<div class="health-row"><div class="health-main"><b>Intervals.icu</b> <span class="chan-pill on">collegato</span>' +
        '<div class="health-meta">Polar, COROS, Wahoo e Zwift arrivano qui' +
        (slot.athleteId ? ' · atleta ' + esc(slot.athleteId) : '') + ' · ultima ' + esc(when) + '</div>' +
        '<div class="health-meta">Le sedute pianificate partono dal calendario dell’app: verso Garmin, COROS o Suunto quando il loro collegamento lo consente, e verso l’orologio Garmin anche da Intervals.icu se spunti <b>Upload planned workouts</b>.</div>' +
        '</div><div class="health-actions">' +
          '<button class="btn sm" data-act="syncActivities" data-provider="intervals">Sincronizza</button>' +
          '<button class="btn sm ghost danger" data-act="intervalsDisconnect">Scollega</button>' +
        '</div></div>';
    }
    return '<div class="health-row"><div class="health-main"><b>Intervals.icu</b> <span class="chan-pill on">consigliato</span>' +
      '<div class="health-meta">Bastano un account gratuito e la <b>API key</b> che trovi in ' +
        '<a href="https://intervals.icu/settings" target="_blank" rel="noopener noreferrer">Impostazioni → Developer Settings</a>. ' +
        'Raccoglie Polar, COROS, Wahoo e Zwift, riceve le <b>sedute pianificate</b> e le manda ' +
        'all’orologio Garmin se spunti <b>Upload planned workouts</b>. Strava no: ha il suo collegamento diretto.</div>' +
      '</div><div class="health-actions connection-key">' +
        '<input class="input" id="connIntervalsKey" type="password" autocomplete="off" placeholder="API key Intervals.icu">' +
        '<button class="btn sm primary" data-conn-intervals-save="1">Collega</button>' +
      '</div></div>';
  }

  /* Garmin Connect Personal: l'atleta crea una chiave personale nel proprio
     account e la incolla qui. Gratuita, in lettura per attività e salute: le
     sedute strutturate partono dal calendario dell'app verso Garmin quando il
     collegamento lo consente, oppure arrivano all'orologio tramite Intervals.icu
     con «Invia a Intervals.icu» e *Upload planned workouts* acceso lì. */
  function garminBlock(athlete) {
    if (!athlete) return '';
    if (!(FC.getRole && FC.getRole() === 'atleta')) return '';
    var slot = (athlete.integrations && athlete.integrations.garmin) || null;
    var me = FC.getMe ? FC.getMe() : null;
    var consentMissing = !!(me && me.healthConsent === false);
    if (slot && slot.connected) {
      var when = slot.lastSync ? new Date(slot.lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : 'mai sincronizzato';
      return '<div class="health-row"><div class="health-main"><b>Garmin Connect</b> <span class="chan-pill on">collegato</span>' +
        '<div class="health-meta">attività e dati di salute del tuo account (Body Battery, stress, SpO2, idratazione, ciclo mestruale quando presente) con fonte Garmin e data · ultima ' + esc(when) + '</div>' +
        '<div class="health-meta">Le sedute pianificate partono dal calendario dell’app: dirette a Garmin se il collegamento lo consente, altrimenti tramite Intervals.icu.</div>' +
        (consentMissing ? '<div class="health-meta">Serve il consenso ai dati di salute: senza, Garmin importa solo le attività e non i dati di salute.</div>' : '') +
        (slot.error ? '<div class="health-meta connection-error">' + esc(String(slot.error).slice(0, 160)) + '</div>' : '') +
        '</div><div class="health-actions">' +
          (consentMissing ? '<button class="btn sm" data-conn-health-grant="1">Concedi consenso salute</button>'
            : '<button class="btn sm" data-conn-sync="garmin">Sincronizza</button>') +
          '<button class="btn sm ghost danger" data-conn-revoke="garmin">Scollega</button>' +
        '</div></div>';
    }
    return '<div class="health-row"><div class="health-main"><b>Garmin Connect</b> <span class="chan-pill on">chiave personale</span>' +
      '<div class="health-meta">Crea la <b>chiave personale</b> in ' +
        '<a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noopener noreferrer">Garmin Connect → API personale</a> ' +
        '(gratuita, scade dopo 30–365 giorni) e incollala qui.</div>' +
      '<div class="health-meta">Serve alle attività e alla salute del tuo account: Body Battery, stress, SpO2, idratazione e, se tracciato, il ciclo mestruale entrano nella scheda Salute con fonte Garmin e data. Per la salute serve il consenso esplicito ai dati di salute (art. 9): senza, si importano solo le attività. Le <b>sedute pianificate</b> partono dal calendario dell’app: dirette a Garmin se il collegamento lo consente, altrimenti tramite Intervals.icu.</div>' +
      '</div><div class="health-actions connection-key">' +
        '<input class="input" id="connGarminKey" type="password" autocomplete="off" placeholder="chiave personale Garmin">' +
        '<button class="btn sm primary" data-conn-garmin-save="1">Collega</button>' +
      '</div></div>';
  }

  /* WHOOP: recupero, HRV, FC a riposo, sonno, strain e allenamenti entrano
     nelle Misure salute con fonte WHOOP e data dell'ultima sincronizzazione.
     Richiede il consenso ai dati di salute e non sovrascrive i valori manuali. */
  function whoopBlock(athlete, provider) {
    if (!athlete) return '';
    var p = provider || { key: 'whoop', label: 'WHOOP', kind: 'training', connected: false };
    var role = FC.getRole ? FC.getRole() : '';
    var isAthlete = role === 'atleta';
    var me = FC.getMe ? FC.getMe() : null;
    var consentMissing = !!(isAthlete && me && me.healthConsent === false);
    var slot = (athlete.integrations && athlete.integrations.whoop) || null;
    var connected = !!(p.connected || (slot && slot.connected));
    var configured = p.configured !== false;
    var needsReauth = !!p.needsReauth;
    var account = String(p.account || (slot && slot.accountName) || '');
    var lastSync = Number(p.lastSync || (slot && slot.lastSync)) || 0;
    var when = lastSync ? new Date(lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
    var error = String(p.lastError || (slot && slot.error) || '');
    var actions = '';
    if (!connected) {
      if (isAthlete) {
        actions += '<button class="btn sm primary" data-conn-authorize="whoop"' + (configured ? '' : ' disabled') + '>Collega WHOOP</button>';
      }
    } else {
      if (canOperate(athlete) && !needsReauth && !consentMissing) {
        actions += '<button class="btn sm" data-conn-sync="whoop">Sincronizza ora</button>';
      }
      if (needsReauth && isAthlete) {
        actions += '<button class="btn sm" data-conn-authorize="whoop">Riautorizza</button>';
      }
      if (canOperate(athlete)) {
        actions += '<button class="btn sm ghost danger" data-conn-revoke="whoop">Scollega</button>';
      }
    }
    if (consentMissing) actions += '<button class="btn sm" data-conn-health-grant="1">Concedi consenso salute</button>';
    var instructions = p.console ? '<a class="btn sm ghost" href="' + esc(p.console) + '" target="_blank" rel="noopener noreferrer">Istruzioni</a>' : '';
    return '<div class="health-row"><div class="health-main"><b>WHOOP</b> ' +
      statusPill({ connected: connected, configured: configured }) +
      (needsReauth ? ' <span class="chan-pill flag-high">da riautorizzare</span>' : '') +
      '<div class="health-meta">Recupero, HRV, FC a riposo, sonno, strain e allenamenti entrano nelle Misure salute con fonte WHOOP; i valori inseriti a mano restano.</div>' +
      (account ? '<div class="health-meta">account ' + esc(account) + '</div>' : '') +
      (when ? '<div class="health-meta">ultima sincronizzazione ' + esc(when) + '</div>' : '') +
      (error ? '<div class="health-meta connection-error">' + esc(error.slice(0, 160)) + '</div>' : '') +
      (needsReauth ? '<div class="health-meta">L’autorizzazione WHOOP è scaduta o è stata revocata: premi Riautorizza per rinnovarla.</div>' : '') +
      (consentMissing ? '<div class="health-meta">Serve il consenso ai dati di salute: senza, WHOOP non importa nuovi dati. I dati già importati restano.</div>' : '') +
      (isAdmin() && !configured && p.missing && p.missing.length
        ? '<div class="health-meta">mancano: ' + esc(p.missing.join(', ')) + '</div>' : '') +
      '</div><div class="health-actions">' + actions + instructions + '</div></div>';
  }

  /* Open Health Sync: l'atleta collega la propria istanza con URL e chiave API
     dell'istanza (e, se vuole, un webhook firmato). Sonno, HRV, FC a riposo,
     peso, composizione corporea, glicemia e allenamenti entrano con fonte
     Open Health Sync e data; i valori inseriti a mano restano e il consenso
     per sorgente di OHS viene rispettato. */
  function openHealthSyncBlock(athlete, provider) {
    if (!athlete) return '';
    if (!(FC.getRole && FC.getRole() === 'atleta')) return '';
    var p = provider || { key: 'openhealthsync', label: 'Open Health Sync', kind: 'training', connected: false };
    var slot = (athlete.integrations && athlete.integrations.openhealthsync) || null;
    var connected = !!(p.connected || (slot && slot.connected));
    var me = FC.getMe ? FC.getMe() : null;
    var consentMissing = !!(me && me.healthConsent === false);
    var lastSync = Number(p.lastSync || (slot && slot.lastSync)) || 0;
    var when = lastSync ? new Date(lastSync).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '';
    var error = String(p.lastError || (slot && slot.error) || '');
    var canOp = canOperate(athlete);
    if (!connected) {
      var shared = !!(p && p.shared);
      var sharedNote = shared
        ? 'Istanza condivisa configurata dal servizio: premi Collega e concedi il consenso, non serve indirizzo né chiave.'
        : 'Collega la tua istanza Open Health Sync con l’indirizzo e una chiave API dell’istanza (ohs_sk_…).';
      return '<div class="health-row"><div class="health-main"><b>Open Health Sync</b> ' + statusPill({ connected: false, configured: true }) +
        (shared ? ' <span class="chan-pill on">pronta</span>' : '') +
        '<div class="health-meta">' + sharedNote + ' Importa sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti con fonte e data. I valori inseriti a mano restano; serve il consenso ai dati di salute e il consenso per sorgente di Open Health Sync viene rispettato.</div>' +
        '</div><div class="health-actions connection-key">' +
          (shared
            ? '<input class="input" id="connOhsUser" autocomplete="off" placeholder="utente OHS (facoltativo: di solito basta Collega)">'
            : '<input class="input" id="connOhsUrl" type="url" autocomplete="off" placeholder="https://open-health-sync.example">' +
              '<input class="input" id="connOhsKey" type="password" autocomplete="off" placeholder="chiave API ohs_sk_…">' +
              '<input class="input" id="connOhsUser" autocomplete="off" placeholder="utente OHS: id o external_ref (facoltativo)">') +
          '<button class="btn sm primary" data-ohs-connect="1">Collega</button>' +
        '</div></div>';
    }
    var webhookUrl = window.location.origin + '/api/connections/openhealthsync/hook?athlete=' + encodeURIComponent(athlete.id);
    var webhookActive = !!(slot && slot.webhookEnabled);
    var account = String(p.account || (slot && (slot.externalRef || slot.userId)) || '');
    var actions = '';
    if (canOp && !consentMissing) actions += '<button class="btn sm" data-conn-sync="openhealthsync">Sincronizza ora</button>';
    if (canOp) actions += '<button class="btn sm ghost danger" data-conn-revoke="openhealthsync">Scollega</button>';
    if (consentMissing) actions += '<button class="btn sm" data-conn-health-grant="1">Concedi consenso salute</button>';
    if (canOp && !webhookActive) actions += '<button class="btn sm" data-ohs-webhook-register="1">Registra webhook su OHS</button>';
    return '<div class="health-row"><div class="health-main"><b>Open Health Sync</b> ' + statusPill({ connected: true, configured: true }) +
      '<div class="health-meta">Sonno, HRV, FC a riposo, peso, composizione corporea, glicemia e allenamenti con fonte Open Health Sync e data; i valori inseriti a mano restano.</div>' +
      (slot && slot.baseUrl ? '<div class="health-meta">istanza ' + esc(String(slot.baseUrl)) + '</div>' : '') +
      (account ? '<div class="health-meta">utente OHS ' + esc(account) + '</div>' : '') +
      (when ? '<div class="health-meta">ultima sincronizzazione ' + esc(when) + '</div>' : '') +
      (error ? '<div class="health-meta connection-error">' + esc(error.slice(0, 160)) + '</div>' : '') +
      (consentMissing ? '<div class="health-meta">Serve il consenso ai dati di salute: senza, Open Health Sync non importa nuovi dati. I dati già importati restano.</div>' : '') +
      '<div class="health-meta">Webhook firmato: <code>' + esc(webhookUrl) + '</code></div>' +
      (webhookActive
        ? '<div class="health-meta">Webhook attivo: gli eventi di Open Health Sync avviano subito una sincronizzazione.</div>'
        : '<div class="health-meta">Per gli aggiornamenti immediati registra il webhook in Open Health Sync e incolla qui il segreto <code>whsec_…</code>.</div>' +
          '<div class="health-actions connection-key"><input class="input" id="connOhsWebhookSecret" type="password" autocomplete="off" placeholder="segreto webhook whsec_…"><button class="btn sm" data-ohs-webhook-save="1">Salva segreto</button></div>') +
      '</div><div class="health-actions">' + actions + '</div></div>';
  }

  function athleteCard(athlete) {
    if (!athlete) return '';
    loadAthlete(athlete.id, X.render);
    var data = cache.athleteId === athlete.id ? cache.data : null;
    if (!data) {
      return '<section class="card profile-card"><div class="card-head"><h2>Connessioni</h2></div>' +
        '<div class="empty-box" role="status">' + esc(cache.error || 'Caricamento…') +
        (cache.error ? ' <button class="btn sm" data-conn-retry>Riprova</button>' : '') + '</div></section>';
    }
    var providers = data.providers || [];
    var training = providers.filter(function (p) { return p.kind === 'training'; });
    var whoop = training.filter(function (p) { return p.key === 'whoop'; })[0] || null;
    var ohs = training.filter(function (p) { return p.key === 'openhealthsync'; })[0] || null;
    var encryption = data.encryption || {};
    /* Il collegamento diretto a Strava vive nella scheda «Attività e
       integrazioni»: qui si mostra solo se è stato aperto da questo pannello,
       per poterlo revocare. */
    var direct = training.filter(function (p) {
      if (p.key === 'garmin') return false; /* ha il suo riquadro con la chiave */
      if (p.key === 'whoop') return false; /* ha il suo riquadro con il consenso salute */
      if (p.key === 'openhealthsync') return false; /* ha il suo riquadro con URL e chiave */
      return p.key !== 'strava' || p.connected;
    });
    var canSyncAll = canOperate(athlete) && direct.some(function (p) { return p.connected && !p.needsReauth; });
    return '<section class="card profile-card connections-card"><div class="card-head"><h2>Servizi di allenamento</h2>' +
        '<span class="hint">un solo collegamento, nessuna app da registrare</span></div>' +
      (isAdmin() && !encryption.configured
        ? '<div class="notice">La cifratura dei token non è attiva (FC_SECRET_KEY): i collegamenti restano disabilitati finché l’amministratore non la configura.</div>'
        : (isAdmin() && encryption.configured && encryption.derived
          ? '<div class="notice">La cifratura dei token usa una chiave derivata dalla chiave di servizio Supabase: funziona, ma conviene impostare FC_SECRET_KEY per poterla ruotare senza toccare il database.</div>'
          : '')) +
      '<div class="health-list">' + intervalsBlock(athlete) + garminBlock(athlete) + whoopBlock(athlete, whoop) + openHealthSyncBlock(athlete, ohs) + '</div>' +
      '<p class="hint">I servizi collegati si sincronizzano da soli ogni mezz’ora; le sedute pianificate partono dal calendario (Intervals.icu e, quando il collegamento lo consente, Garmin, COROS e Suunto) e i token restano cifrati sul server, mai nel browser.</p>' +
      (direct.length
        ? '<details class="profile-details conn-direct"><summary>Collegamenti diretti (facoltativi)</summary>' +
          '<p class="hint">Servono le credenziali dell’applicazione e, per COROS, l’approvazione del servizio. Polar è gratuita e self-service: il client si crea da soli. Garmin ha la chiave personale qui sopra; senza credenziali, Intervals.icu basta.</p>' +
          (canSyncAll ? '<div class="profile-actions"><button class="btn sm ghost" data-conn-sync="all">Sincronizza tutti</button></div>' : '') +
          direct.map(function (p) { return providerRow(p, athlete); }).join('') +
          '</details>'
        : '') +
    '</section>' +

    /* «Servizi nutrizionali» e «Messaggistica» sono dello staff: l'atleta non le
       vede, perché le chiavi le gestisce il coach o l'amministratore e il webhook
       Slack è il canale del coach. Le vede l'atleta in «Dati, note e privacy». */

    '<section class="card profile-card"><div class="card-head"><h2>Il tuo account</h2></div>' +
      '<p class="hint">Puoi chiedere la cancellazione del tuo account: vengono revocati i collegamenti, rimossi gli allegati e chiusa la sessione.</p>' +
      '<div class="profile-actions">' +
        ((FC.getRole && (FC.getRole() === 'atleta'))
          ? '<button class="btn ghost danger" data-conn-erasure="1">Cancella il mio account</button>' : '') +
      '</div>' +
    '</section>';
  }

  /* ---------------- consenso e autorizzazione ---------------- */
  function consentModal(provider, athleteId) {
    api('GET', '/api/connections/consent?provider=' + encodeURIComponent(provider)).then(function (info) {
      var me = FC.getMe ? FC.getMe() : null;
      var needsHealth = !!(info.healthConsent && me && me.healthConsent === false);
      var healthNote = needsHealth
        ? '<div class="notice">' + esc(info.healthConsentText || 'WHOOP importa dati di salute: serve anche il consenso esplicito ai dati di salute.') + '</div>'
        : '';
      FC.util.openModal(
        '<div class="row between"><div><span class="chip">Consenso</span><h2 style="margin-top:8px">Collega ' + esc(info.label) + '</h2></div>' +
        '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
        '<p class="hint">Dati condivisi: ' + esc(info.scope || 'attività e dati di allenamento') + '.</p>' +
        '<p>' + esc(info.text) + '</p>' +
        healthNote +
        '<p class="hint">Versione dell’informativa: ' + esc(info.version) + '</p>' +
        '<div class="row wrap" style="justify-content:flex-end;gap:8px">' +
          '<button class="btn ghost" data-close>Annulla</button>' +
          '<button class="btn primary" data-conn-consent="' + esc(provider) + '" data-athlete="' + esc(athleteId) + '">' +
            (needsHealth ? 'Acconsento a entrambi e continuo' : 'Acconsento e continuo') + '</button>' +
        '</div>'
      );
    }).catch(function (error) { X.toast((error && error.message) || 'Informativa non disponibile', true); });
  }

  function authorize(provider, athleteId) {
    var me = FC.getMe ? FC.getMe() : null;
    var grant = Promise.resolve();
    if (provider === 'whoop' && me && me.healthConsent === false) {
      grant = api('POST', '/api/me/health-consent', { accept: true }).then(function (r) {
        if (me) me.healthConsent = !!(r && r.consent && r.consent.granted);
      });
    }
    grant.then(function () {
      return api('POST', '/api/connections/authorize', { provider: provider, athleteId: athleteId, consent: true });
    }).then(function (r) {
      if (r && r.url) {
        X.toast('Ti porto al servizio per autorizzare l’accesso…');
        window.location.href = r.url;
        return;
      }
      X.toast('Collegamento completato');
      cache.at = 0;
      X.render();
    }).catch(function (error) {
      X.toast((error && error.message) || 'Collegamento non riuscito', true);
    });
  }

  function connectOpenHealthSync() {
    var urlField = X.byId('connOhsUrl');
    var keyField = X.byId('connOhsKey');
    var userField = X.byId('connOhsUser');
    var baseUrl = urlField ? String(urlField.value || '').trim() : '';
    var apiKey = keyField ? String(keyField.value || '').trim() : '';
    var userRef = userField ? String(userField.value || '').trim() : '';
    if (urlField && !baseUrl) { X.toast('Incolla l’indirizzo della tua istanza Open Health Sync', true); return; }
    if (keyField && !apiKey) { X.toast('Incolla la chiave API di Open Health Sync (ohs_sk_…)', true); return; }
    var me = FC.getMe ? FC.getMe() : null;
    var grant = Promise.resolve();
    if (me && me.healthConsent === false) {
      grant = api('POST', '/api/me/health-consent', { accept: true }).then(function (r) {
        if (me) me.healthConsent = !!(r && r.consent && r.consent.granted);
      });
    }
    grant.then(function () {
      var payload = { provider: 'openhealthsync', consent: true, athleteId: cache.athleteId, user: userRef };
      if (baseUrl) payload.baseUrl = baseUrl;
      if (apiKey) payload.apiKey = apiKey;
      return api('POST', '/api/connections/authorize', payload);
    }).then(function () {
      cache.at = 0;
      X.render();
      X.toast('Open Health Sync collegato: prima sincronizzazione in corso…');
      return api('POST', '/api/connections/sync?athleteId=' + encodeURIComponent(cache.athleteId), {
        provider: 'openhealthsync', athleteId: cache.athleteId
      });
    }).then(function (r) {
      var row = ((r && r.results) || [])[0] || {};
      if (row.ok) X.toast('Open Health Sync: ' + (Number(row.metrics) || 0) + ' giornate salute, ' + (Number(row.added) || 0) + ' allenamenti');
      else X.toast('Open Health Sync collegato · ' + (row.error || 'sincronizzazione da riprovare'), true);
      cache.at = 0;
      X.render();
    }).catch(function (error) {
      X.toast((error && error.message) || 'Collegamento non riuscito', true);
      cache.at = 0;
      X.render();
    });
  }

  function saveOhsWebhookSecret() {
    var field = X.byId('connOhsWebhookSecret');
    var secret = field ? String(field.value || '').trim() : '';
    if (!secret) { X.toast('Incolla il segreto del webhook (whsec_…)', true); return; }
    api('POST', '/api/connections/openhealthsync/webhook', { athleteId: cache.athleteId, mode: 'secret', secret: secret })
      .then(function () {
        X.toast('Webhook firmato salvato');
        cache.at = 0;
        X.render();
      })
      .catch(function (error) { X.toast((error && error.message) || 'Segreto non salvato', true); });
  }

  function registerOhsWebhook() {
    api('POST', '/api/connections/openhealthsync/webhook', { athleteId: cache.athleteId, mode: 'register' })
      .then(function () {
        X.toast('Webhook registrato su Open Health Sync');
        cache.at = 0;
        X.render();
      })
      .catch(function (error) { X.toast((error && error.message) || 'Registrazione non riuscita', true); });
  }

  function exportData(athleteId) {
    api('GET', '/api/me/export?athleteId=' + encodeURIComponent(athleteId)).then(function (payload) {
      var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'fuel-coach-' + athleteId + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    }).catch(function (error) { X.toast((error && error.message) || 'Esportazione non riuscita', true); });
  }

  function erasureModal() {
    FC.util.openModal(
      '<div class="row between"><div><span class="chip">Cancellazione</span><h2 style="margin-top:8px">Cancellare il tuo account</h2></div>' +
      '<button class="btn ghost" data-close aria-label="Chiudi">×</button></div>' +
      '<p>Verranno cancellati profilo, diario, misure, esami, visite, infortuni, allegati e messaggi; i collegamenti ai servizi esterni saranno revocati. L’operazione non si può annullare.</p>' +
      '<label class="field"><span>Scrivi CANCELLA per confermare</span><input class="input" id="erasureConfirm" placeholder="CANCELLA"></label>' +
      '<div class="row" style="justify-content:flex-end"><button class="btn primary danger" data-conn-erasure-confirm="1">Cancella definitivamente</button></div>'
    );
  }

  /* ---------------- pannello per coach e amministratore ---------------- */
  function adminBlock() {
    var isAdmin = FC.getRole && FC.getRole() === 'admin';
    if (!isAdmin) return '';
    loadAdmin(FC.util.render);
    var data = adminCache.data;
    if (!data) return '<div class="card"><div class="card-head"><h2>Credenziali delle applicazioni</h2></div>' +
      '<div class="empty">' + esc(adminCache.error || 'Caricamento…') + '</div></div>';
    var encryption = data.encryption || {};
    var ohsRow = (data.providers || []).filter(function (p) { return p.key === 'openhealthsync'; })[0] || null;
    return '<div class="card"><div class="card-head"><h2>Credenziali delle applicazioni</h2>' +
        (encryption.configured ? '<span class="chan-pill on">cifratura attiva</span>' : '<span class="chan-pill flag-high">FC_SECRET_KEY mancante</span>') +
      '</div>' +
      '<p class="hint">Sono le credenziali che tu registri presso il servizio (client id e secret). Restano cifrate nell’archivio; le variabili d’ambiente, se presenti, hanno la precedenza.</p>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Servizio</th><th>Tipo</th><th>Stato</th><th>Variabili</th></tr></thead><tbody>' +
      (data.providers || []).map(function (p) {
        return '<tr><td>' + esc(p.label) + '</td><td>' + esc(p.flow) + '</td>' +
          '<td>' + (p.fromEnv ? 'da ambiente' : (p.fromAdmin ? 'salvate qui' : 'assenti')) + '</td>' +
          '<td><code>' + esc((p.envKeys || []).join(' · ') || '—') + '</code></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="grid g2" style="margin-top:10px">' +
        '<label class="field"><span>Servizio</span><select class="input" id="adminProvider">' +
          (data.providers || []).filter(function (p) { return p.flow !== 'webhook' && p.key !== 'openhealthsync'; }).map(function (p) {
            return '<option value="' + esc(p.key) + '">' + esc(p.label) + '</option>';
          }).join('') + '</select></label>' +
        '<label class="field"><span>Client id / consumer key</span><input class="input" id="adminProviderId" autocomplete="off"></label>' +
        '<label class="field"><span>Client secret / consumer secret</span><input class="input" id="adminProviderSecret" type="password" autocomplete="off"></label>' +
        '<label class="field"><span>Chiave di sottoscrizione API (Suunto, se prevista)</span><input class="input" id="adminProviderSub" type="password" autocomplete="off"></label>' +
      '</div>' +
      '<button class="btn primary" data-conn-admin-save="1" style="margin-top:8px">Salva credenziali</button>' +
      '<div class="section-title" style="margin:16px 0 6px">Open Health Sync condiviso</div>' +
      '<p class="hint">Un’istanza sola per tutti gli atleti: la configuri qui una volta e ogni atleta preme «Collega» senza server né chiavi. Si può anche impostare con OPENHEALTHSYNC_BASE_URL e OPENHEALTHSYNC_API_KEY.</p>' +
      (ohsRow && ohsRow.shared
        ? '<p class="hint">Istanza pronta' + (ohsRow.sharedBaseUrl ? ' · ' + esc(ohsRow.sharedBaseUrl) : '') + (ohsRow.sharedSource === 'env' ? ' · da ambiente' : ' · salvata qui') + '</p>'
        : '<p class="hint">Nessuna istanza condivisa configurata: senza, l’atleta può indicare la propria.</p>') +
      '<div class="grid g2">' +
        '<label class="field"><span>Indirizzo dell’istanza</span><input class="input" id="adminOhsUrl" type="url" autocomplete="off" placeholder="https://open-health-sync.example"></label>' +
        '<label class="field"><span>Chiave API (ohs_sk_…)</span><input class="input" id="adminOhsKey" type="password" autocomplete="off" placeholder="ohs_sk_…"></label>' +
      '</div>' +
      '<button class="btn primary" data-conn-admin-ohs="1" style="margin-top:8px">Salva istanza condivisa</button>' +
    '</div>';
  }

  function catalogCard() {
    if (catalogCache.loading && !catalogCache.data) {
      return '<div class="card"><div class="card-head"><h2>Integrazioni disponibili</h2></div>' +
        '<div class="empty" role="status">Caricamento…</div></div>';
    }
    var rows = catalogCache.data && Array.isArray(catalogCache.data.providers) ? catalogCache.data.providers : [];
    if (!rows.length) {
      return '<div class="card"><div class="card-head"><h2>Integrazioni disponibili</h2></div>' +
        '<div class="empty" role="status">' + esc(catalogCache.error || 'Catalogo non disponibile.') + '</div></div>';
    }
    return '<div class="card"><div class="card-head"><h2>Integrazioni disponibili</h2><span class="chip">' + rows.length + '</span></div>' +
      '<p class="hint">Si configurano una volta sul server; ogni atleta le attiva dal proprio Profilo → Connessioni con «Collega» o la propria chiave.</p>' +
      '<div class="health-list">' + rows.map(function (p) {
        var chip = p.key === 'openhealthsync' && p.shared
          ? '<span class="chan-pill on">istanza condivisa pronta</span>'
          : (p.ready ? '<span class="chan-pill on">pronta sul server</span>'
            : (p.requiresKey ? '<span class="chan-pill">chiave personale dell’atleta</span>'
              : '<span class="chan-pill flag-high">da configurare</span>'));
        return '<div class="health-row"><div class="health-main"><b>' + esc(p.label) + '</b> ' + chip +
          '<div class="health-meta">' + esc(p.note || '') + '</div>' +
          (p.cost ? '<div class="health-meta">' + esc(p.cost) + '</div>' : '') +
          '</div><div class="health-actions">' +
            (p.console ? '<a class="btn sm ghost" href="' + esc(p.console) + '" target="_blank" rel="noopener noreferrer">Istruzioni</a>' : '') +
          '</div></div>';
      }).join('') + '</div></div>';
  }

  function staffPane(host) {
    if (!host) return;
    var s = X.state();
    var rows = (s && s.athletes) || [];
    loadCatalog(FC.util.render);
    host.innerHTML =
      '<div class="page-head"><div><h1>Integrazioni</h1>' +
        '<div class="sub">Chi è collegato a cosa, con quale esito. Le credenziali delle applicazioni si inseriscono una volta sola; ogni atleta autorizza il proprio account.</div>' +
      '</div></div>' +
      adminBlock() +
      catalogCard() +
      '<div class="card"><div class="card-head"><h2>Stato degli atleti</h2><span class="chip">' + rows.length + '</span></div>' +
        (rows.map(function (a) {
          var integrations = a.integrations || {};
          var linked = Object.keys(integrations).filter(function (key) {
            return integrations[key] && integrations[key].connected;
          });
          return '<div class="list-row"><div><b>' + esc(a.name) + '</b>' +
            '<div class="hint" style="margin:0">' + (linked.length ? esc(linked.join(', ')) : 'nessun servizio collegato') + '</div></div>' +
            '<button class="btn sm ghost" data-nav="atleta" data-id="' + esc(a.id) + '">Apri</button></div>';
        }).join('') || '<div class="empty">Nessun atleta.</div>') +
      '</div>';
  }

  /* ---------------- azioni ---------------- */
  document.addEventListener('click', function (event) {
    var t = event.target;
    if (!t || !t.closest) return;

    if (t.closest('[data-conn-retry]')) {
      cache.at = 0;
      cache.error = '';
      X.render();
      return;
    }

    var syncBtn = t.closest('[data-conn-sync]');
    if (syncBtn) { syncNow(syncBtn.getAttribute('data-conn-sync'), syncBtn); return; }

    var authorizeBtn = t.closest('[data-conn-authorize]');
    if (authorizeBtn) { consentModal(authorizeBtn.getAttribute('data-conn-authorize'), cache.athleteId); return; }

    var healthGrant = t.closest('[data-conn-health-grant]');
    if (healthGrant) {
      api('POST', '/api/me/health-consent', { accept: true }).then(function (r) {
        var me = FC.getMe ? FC.getMe() : null;
        if (me) me.healthConsent = !!(r && r.consent && r.consent.granted);
        var mine = me && me.athleteId && X.athleteById ? X.athleteById(me.athleteId) : null;
        if (mine && r && r.consent) mine.healthConsent = r.consent;
        X.toast('Consenso ai dati di salute registrato');
        cache.at = 0;
        X.render();
      }).catch(function (error) {
        X.toast((error && error.message) || 'Consenso non registrato', true);
      });
      return;
    }

    var consent = t.closest('[data-conn-consent]');
    if (consent) { authorize(consent.getAttribute('data-conn-consent'), consent.getAttribute('data-athlete')); return; }

    var revoke = t.closest('[data-conn-revoke]');
    if (revoke) {
      api('POST', '/api/connections/revoke', { provider: revoke.getAttribute('data-conn-revoke'), athleteId: cache.athleteId })
        .then(function () { X.toast('Collegamento revocato'); cache.at = 0; X.render(); })
        .catch(function (error) { X.toast((error && error.message) || 'Revoca non riuscita', true); });
      return;
    }

    var intervalsSave = t.closest('[data-conn-intervals-save]');
    if (intervalsSave) {
      var keyField = X.byId('connIntervalsKey');
      var apiKey = keyField ? String(keyField.value || '').trim() : '';
      if (!apiKey) { X.toast('Incolla la API key che trovi in Impostazioni → Developer Settings', true); return; }
      var target = FC.model && FC.model.athlete ? FC.model.athlete() : null;
      api('POST', '/api/intervals/connect', { apiKey: apiKey }).then(function () {
        if (target) {
          target.integrations = target.integrations || {};
          target.integrations.intervals = { connected: true, connectedAt: Date.now() };
        }
        cache.at = 0;
        X.render();
        /* La prima sincronizzazione dice subito se la chiave è quella giusta. */
        return api('POST', '/api/intervals/sync', {});
      }).then(function (r) {
        if (target && target.integrations && target.integrations.intervals) {
          target.integrations.intervals.lastSyncedAt = (r && r.syncedAt) || Date.now();
          if (r && Array.isArray(r.activities)) target.activities = r.activities;
        }
        X.toast('Intervals.icu collegato · ' + ((r && r.added) || 0) + ' nuove attività');
        X.render();
      }).catch(function (error) {
        /* Con una chiave sbagliata il collegamento non serve: si toglie e si
           lascia il campo pronto per riprovare. */
        if (target && target.integrations && target.integrations.intervals) {
          delete target.integrations.intervals;
          cache.at = 0;
          X.render();
          api('POST', '/api/intervals/disconnect', {}).catch(function () { /* nulla da fare */ });
        }
        X.toast((error && error.message) || 'Collegamento non riuscito', true);
      });
      return;
    }

    var garminSave = t.closest('[data-conn-garmin-save]');
    if (garminSave) {
      var garminField = X.byId('connGarminKey');
      var garminKey = garminField ? String(garminField.value || '').trim() : '';
      if (!garminKey) { X.toast('Incolla la chiave personale che trovi in Garmin Connect → API personale', true); return; }
      /* Garmin importa anche dati di salute: prima il consenso esplicito
         dell'atleta, poi la chiave. Senza consenso il server rifiuta. */
      var garminMe = FC.getMe ? FC.getMe() : null;
      var garminGrant = Promise.resolve();
      if (garminMe && garminMe.healthConsent === false) {
        garminGrant = api('POST', '/api/me/health-consent', { accept: true }).then(function (r) {
          if (garminMe) garminMe.healthConsent = !!(r && r.consent && r.consent.granted);
        });
      }
      garminGrant.then(function () {
        return api('POST', '/api/connections/authorize', {
          provider: 'garmin',
          apiKey: garminKey,
          consent: true,
          athleteId: cache.athleteId
        });
      }).then(function () {
        X.toast('Garmin collegato');
        cache.at = 0;
        X.render();
        /* La prima sincronizzazione dice subito se la chiave è quella giusta. */
        return api('POST', '/api/connections/sync?athleteId=' + encodeURIComponent(cache.athleteId), { provider: 'garmin', athleteId: cache.athleteId });
      }).then(function (r) {
        var rows = (r && r.results) || [];
        var added = rows.reduce(function (sum, row) { return sum + (Number(row.added) || 0); }, 0);
        X.toast(added ? 'Nuove attività: ' + added : 'Nessuna nuova attività');
      }).catch(function (error) {
        X.toast((error && error.message) || 'Collegamento non riuscito', true);
      });
      return;
    }

    var ohsConnect = t.closest('[data-ohs-connect]');
    if (ohsConnect) { connectOpenHealthSync(); return; }

    var ohsWebhookSave = t.closest('[data-ohs-webhook-save]');
    if (ohsWebhookSave) { saveOhsWebhookSecret(); return; }

    var ohsWebhookRegister = t.closest('[data-ohs-webhook-register]');
    if (ohsWebhookRegister) { registerOhsWebhook(); return; }

    var exportBtn = t.closest('[data-conn-export]');
    if (exportBtn) { exportData(exportBtn.getAttribute('data-athlete')); return; }

    var erasure = t.closest('[data-conn-erasure]');
    if (erasure) { erasureModal(); return; }

    var erasureConfirm = t.closest('[data-conn-erasure-confirm]');
    if (erasureConfirm) {
      var confirmField = X.byId('erasureConfirm');
      api('POST', '/api/me/erasure', { confirm: confirmField ? confirmField.value : '' }).then(function (r) {
        X.toast('Account cancellato · ' + (r.removed ? r.removed.providers : 0) + ' collegamenti revocati');
        if (FC.render && FC.render.doLogout) FC.render.doLogout();
      }).catch(function (error) { X.toast((error && error.message) || 'Cancellazione non riuscita', true); });
      return;
    }

    var adminSave = t.closest('[data-conn-admin-save]');
    if (adminSave) {
      var adminPayload = {
        provider: (X.byId('adminProvider') || {}).value || '',
        clientId: (X.byId('adminProviderId') || {}).value || '',
        clientSecret: (X.byId('adminProviderSecret') || {}).value || ''
      };
      var adminSub = (X.byId('adminProviderSub') || {}).value || '';
      if (adminSub) adminPayload.subscriptionKey = adminSub;
      api('POST', '/api/admin/providers', adminPayload).then(function () {
        X.toast('Credenziali salvate');
        adminCache.at = 0;
        adminCache.data = null;
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non salvate', true); });
      return;
    }

    var adminOhs = t.closest('[data-conn-admin-ohs]');
    if (adminOhs) {
      api('POST', '/api/admin/providers', {
        provider: 'openhealthsync',
        baseUrl: (X.byId('adminOhsUrl') || {}).value || '',
        apiKey: (X.byId('adminOhsKey') || {}).value || ''
      }).then(function () {
        X.toast('Istanza Open Health Sync condivisa salvata');
        adminCache.at = 0;
        adminCache.data = null;
        catalogCache.at = 0;
        catalogCache.data = null;
        FC.util.render();
      }).catch(function (error) { X.toast((error && error.message) || 'Non salvata', true); });
    }
  });

  window.FCConnections = {
    athleteCard: athleteCard,
    staffPane: staffPane,
    adminBlock: adminBlock,
    reset: function () {
      cache.data = null; cache.at = 0; cache.athleteId = '';
      catalogCache.data = null; catalogCache.at = 0; catalogCache.loading = false; catalogCache.error = '';
    }
  };
})();
