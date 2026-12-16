'use strict';
/* La prova più ampia: i cinque ruoli — amministratore, coach, nutrizionista,
   nutricoach e atleta — uno per uno, sulle rotte vere e con un archivio vero.

   Perché un file solo: le prove esistenti guardano una regola ciascuna, e così
   una persona può rompere il ruolo di un altro senza che nessuna si accorga.
   Qui ogni ruolo attraversa la propria giornata — entra, legge, scrive ciò che
   gli compete — e incontra i divieti che valgono per lui. Quando un ruolo
   diventa inutilizzabile si vede da qui, non dall'uso.

   Nessuna credenziale è condivisa: le password nascono dentro la prova. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { pick: portPick } = require('./port.js');
const { ready: waitReady } = require('./wait.js');

const root = path.join(__dirname, '..');

test('HTTP: i cinque ruoli, uno per uno, con i loro permessi e i loro divieti', { timeout: 90000 }, async t => {
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'roles-matrix-'));
  const port = portPick();

  const coachPass = crypto.randomBytes(18).toString('hex');
  const adminPass = crypto.randomBytes(18).toString('hex');
  const env = {
    ...process.env,
    PORT: String(port),
    TZ: 'Europe/Rome',
    DATA_DIR: directory,
    COACH_PASSWORD: coachPass,
    ADMIN_PASSWORD: adminPass,
    FC_SECRET_KEY: crypto.randomBytes(32).toString('hex'),
    SUPABASE_URL: '',
    SUPABASE_SERVICE_KEY: ''
  };
  const base = 'http://127.0.0.1:' + port;
  let child;

  async function stop() {
    if (child && child.exitCode == null) {
      const done = once(child, 'exit');
      child.kill('SIGTERM');
      await done;
    }
  }
  t.after(async () => {
    await stop();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd: root, env, stdio: 'ignore' });
    for (let attempt = 0; attempt < 300; attempt++) {
      try { if (await waitReady(base)) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body, extraHeaders) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(extraHeaders || {})
      },
      body: body == null ? undefined : JSON.stringify(body)
    });
    return { status: response.status, body: await response.json() };
  }

  async function login(user, pass) {
    const answer = await request('POST', '/api/login', '', { user, pass });
    assert.equal(answer.status, 200, 'accesso di ' + user + ': ' + JSON.stringify(answer.body));
    return answer.body;
  }

  /* Un controllo che si legge da solo: cosa, esito atteso, risposta vera. */
  function is(label, answer, expected) {
    assert.equal(answer.status, expected, label + ' → ' + answer.status + ' ' + JSON.stringify(answer.body).slice(0, 160));
    return answer.body;
  }

  await start();

  /* ---------------- si prepara la squadra ---------------- */
  const admin = (await login('admin', adminPass)).token;
  /* Il giro completo tocca il tetto delle richieste al minuto (180 di
     default): è un'impostazione del pannello, e la prova la alza come
     farebbe l'installazione che serve una squadra grande. */
  is('admin: alza il tetto delle richieste al minuto',
    await request('POST', '/api/admin/settings', admin, { rateLimitMax: 2000 }), 200);
  const coachMade = is('l’amministratore crea il coach', await request('POST', '/api/admin/staff', admin, {
    name: 'Coach QA', user: 'qa.coach.demo', role: 'coach'
  }), 200);
  const nutriMade = is('l’amministratore crea il nutrizionista', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutrizionista QA', user: 'qa.nutri.demo', role: 'nutrizionista'
  }), 200);
  const nutricoachMade = is('l’amministratore crea il nutricoach', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutricoach QA', user: 'qa.nutricoach.demo', role: 'nutricoach'
  }), 200);

  const coachSession = await login('qa.coach.demo', coachMade.password);
  const nutriSession = await login('qa.nutri.demo', nutriMade.password);
  const nutricoachSession = await login('qa.nutricoach.demo', nutricoachMade.password);
  const coach = coachSession.token;
  const nutri = nutriSession.token;
  const nutricoach = nutricoachSession.token;

  /* L'atleta entra con una password che l'amministratore genera e vede una volta
     sola: è la stessa strada di chi consegna il primo accesso a una persona. */
  const adminState = is('l’amministratore legge l’archivio', await request('GET', '/api/state', admin), 200);
  const athleteId = adminState.athletes[0].id;
  const athleteUser = adminState.auth[athleteId].user;
  const given = is('l’amministratore genera la password dell’atleta',
    await request('POST', '/api/admin/athlete-password', admin, { id: athleteId }), 200);
  assert.ok(given.temporaryPassword, 'la password temporanea arriva una volta sola');
  const athleteSession = await login(athleteUser, given.temporaryPassword);
  const athlete = athleteSession.token;

  /* Ogni sessione dice il ruolo che è, e i permessi **effettivi**. */
  assert.equal(adminState && (await login('admin', adminPass)).role, 'admin');
  assert.equal(coachSession.role, 'coach');
  assert.equal(nutriSession.role, 'nutrizionista');
  assert.equal(athleteSession.role, 'atleta');
  for (const [who, session] of [['admin', null], ['coach', coachSession], ['nutrizionista', nutriSession], ['nutricoach', nutricoachSession], ['atleta', athleteSession]]) {
    if (!session) continue;
    assert.ok(Array.isArray(session.permissions) && session.permissions.length > 0, who + ': i permessi arrivano con la sessione');
  }
  /* Con la separazione accesa il coach non ha le scritture della dieta e il
     nutrizionista non ha quelle dell'allenamento: è l'elenco che il client usa
     per spegnere i comandi. Il nutricoach le ha tutte. */
  assert.equal(nutricoachSession.role, 'nutricoach');
  assert.ok(coachSession.permissions.indexOf('plans:write') < 0, 'al coach non resta la scrittura della dieta');
  assert.ok(coachSession.permissions.indexOf('training:write') >= 0, 'il coach scrive l’allenamento');
  assert.ok(nutriSession.permissions.indexOf('plans:write') >= 0, 'il nutrizionista scrive la dieta');
  assert.ok(nutriSession.permissions.indexOf('training:write') < 0, 'il nutrizionista non scrive l’allenamento');
  assert.ok(nutricoachSession.permissions.indexOf('plans:write') >= 0 && nutricoachSession.permissions.indexOf('training:write') >= 0,
    'il nutricoach scrive dieta e allenamento');

  /* ---------------- amministratore ---------------- */
  const overview = is('admin: panoramica', await request('GET', '/api/admin/overview', admin), 200);
  assert.ok(overview.version, 'la panoramica dichiara la versione');
  const handoff = is('admin: legge il passaggio tecnico', await request('GET', '/api/admin/handoff', admin), 200);
  assert.match(handoff.markdown, /Passaggio di consegne/);
  const users = is('admin: elenco utenti', await request('GET', '/api/admin/users', admin), 200);
  assert.ok(users.users.some(row => row.role === 'admin'), 'l’amministratore compare fra gli utenti');
  assert.ok(users.users.some(row => row.role === 'atleta'), 'e ci sono gli atleti in sola presenza');
  const adminSettings = is('admin: impostazioni', await request('GET', '/api/admin/settings', admin), 200);
  assert.equal(adminSettings.settings.separationOfDuties, true, 'la separazione dei compiti è accesa di default');
  is('admin: registro', await request('GET', '/api/admin/audit', admin), 200);
  const system = is('admin: stato del sistema', await request('GET', '/api/admin/system', admin), 200);
  assert.ok(system, 'lo stato del sistema risponde');
  is('admin: quote', await request('GET', '/api/admin/quotas', admin), 200);
  is('admin: integrità', await request('GET', '/api/admin/integrity', admin), 200);
  is('admin: sessioni', await request('GET', '/api/admin/sessions', admin), 200);
  is('admin: backup senza riautenticazione', await request('GET', '/api/admin/backup', admin), 403);
  is('admin: backup', await request('GET', '/api/admin/backup', admin, null, { 'x-reauth-password': adminPass }), 200);
  /* L'amministratore copre entrambi i ruoli: scrive la nutrizione e la salute. */
  is('admin: scrive la nutrizione', await request('PUT', '/api/state', admin, {
    collections: { schemes: { upsert: [{ item: { id: 's_qa_admin', name: 'Giorno QA admin', load: 'moderato', meals: [] } }], remove: [] } }
  }), 200);
  is('atleta: consenso salute', await request('POST', '/api/me/health-consent', athlete, { accept: true }), 200);
  is('admin: scrive i dati di salute', await request('POST', '/api/health/visits', admin, {
    athleteId, date: '2026-11-29', type: 'QA'
  }), 200);
  /* Nei messaggi legge e non scrive: è la regola del prodotto, non un divieto
     tecnico. */
  const adminMessage = await request('POST', '/api/messages', admin, { athleteId, text: 'Sono l’amministratore' });
  assert.equal(adminMessage.status, 403);
  assert.equal(adminMessage.body.code, 'messages-no-admin');

  /* ---------------- coach ---------------- */
  const coachState = is('coach: legge l’archivio', await request('GET', '/api/state', coach), 200);
  assert.equal(coachState.athletes.length, adminState.athletes.length, 'il coach vede tutti gli atleti');
  is('coach: il passaggio tecnico resta riservato', await request('GET', '/api/admin/handoff', coach), 403);
  /* I servizi collegati sono dell'atleta: lo staff li legge dal profilo di
     quello, con il suo `athleteId`, e senza non ne legge nessuno. */
  const coachConnections = is('coach: i servizi collegati dell’atleta', await request('GET', '/api/connections?athleteId=' + athleteId, coach), 200);
  assert.ok(Array.isArray(coachConnections.providers), 'la risposta elenca i servizi');
  assert.equal(JSON.stringify(coachConnections).includes('sealed'), false, 'i token non arrivano al browser');
  assert.equal((await request('GET', '/api/connections', coach)).status, 404, 'senza atleta non si legge nessun servizio');
  /* La password personale dell’atleta non è dello staff: nemmeno il coach la
     cambia, e senza sessione non si cambia affatto. */
  assert.equal((await request('POST', '/api/athlete-password', coach, {
    oldPass: 'qualsiasi', newPass: 'password-nuova-lunga'
  })).status, 403, 'il coach non cambia la password dell’atleta');

  /* F6: salva una settimana, elimina lo schema sorgente e la applica a un altro
     atleta. Il modello deve portare con sé sia i sette giorni sia gli schemi. */
  const templateScheme = { id: 's_qa_template', name: 'Schema della settimana tipo', load: 'moderato', meals: [{ name: 'Pranzo', items: [] }] };
  const templateWeek = ['s_qa_template', '', 's_qa_template', '', '', '', ''];
  const current = is('admin: stato per il modello', await request('GET', '/api/state', admin), 200);
  const sourceAthlete = Object.assign({}, current.athletes.find(row => row.id === athleteId), { week: templateWeek });
  is('admin: prepara schema e settimana sorgente', await request('PUT', '/api/state', admin, {
    collections: {
      schemes: { upsert: [{ item: templateScheme }], remove: [] },
      athletes: { upsert: [{ item: sourceAthlete }], remove: [] }
    }
  }), 200);
  is('admin: crea atleta destinatario', await request('PUT', '/api/state', admin, {
    collections: { athletes: { upsert: [{ item: { id: 'a_qa_template_target', name: 'Atleta destinatario', week: ['', '', '', '', '', '', ''] } }], remove: [] } }
  }), 200);
  const coachAfterTemplateSetup = is('coach: rilegge la squadra', await request('GET', '/api/state', coach), 200);
  assert.equal(coachAfterTemplateSetup.athletes.length, adminState.athletes.length + 1);
  const savedTemplate = is('coach: salva la settimana tipo', await request('POST', '/api/plan-templates', coach, {
    athleteId: athleteId, name: 'Settimana tipo QA'
  }), 200);
  assert.equal(savedTemplate.template.days, 2);
  const listedTemplates = is('coach: legge il modello salvato', await request('GET', '/api/plan-templates', coach), 200);
  assert.ok(listedTemplates.templates.some(row => row.id === savedTemplate.template.id && row.days === 2));
  is('admin: rimuove lo schema sorgente', await request('PUT', '/api/state', admin, {
    collections: { schemes: { upsert: [], remove: ['s_qa_template'] } }
  }), 200);
  /* Applicarlo assegna la dieta dei sette giorni: lo fa chi nutre. */
  const appliedTemplate = is('nutrizionista: copia la settimana su un altro atleta', await request('POST', '/api/plan-templates/apply', nutri, {
    id: savedTemplate.template.id, athleteId: 'a_qa_template_target'
  }), 200);
  assert.deepEqual(appliedTemplate.week, templateWeek);
  const copiedState = is('coach: verifica piano copiato e schema ripristinato', await request('GET', '/api/state', coach), 200);
  assert.equal(copiedState.athletes.find(row => row.id === 'a_qa_template_target').week[0], 's_qa_template');
  assert.equal(copiedState.schemes.find(row => row.id === 's_qa_template').name, templateScheme.name);

  is('coach: scrive un messaggio', await request('POST', '/api/messages', coach, { athleteId, text: 'Come va la settimana?' }), 200);
  const thread = is('coach: legge il thread', await request('GET', '/api/messages?athleteId=' + athleteId, coach), 200);
  assert.ok(Array.isArray(thread.messages) && thread.messages.length >= 1, 'il messaggio è nel thread');
  assert.ok(Array.isArray(thread.counterparts), 'il thread dice con chi si parla');
  is('coach: riepilogo settimanale', await request('GET', '/api/coaching/digest', coach), 200);
  is('coach: coda delle richieste', await request('GET', '/api/coaching/queue?athleteId=' + athleteId, coach), 200);
  is('coach: modello del piano (lettura)', await request('GET', '/api/plan-templates', coach), 200);
  is('coach: percorso dell’atleta', await request('GET', '/api/coaching?athleteId=' + athleteId, coach), 200);
  const key = 'sk-qa-' + crypto.randomBytes(8).toString('hex');
  is('coach: salva la propria chiave AI', await request('POST', '/api/ai/key', coach, { apiKey: key, model: 'qa-model' }), 200);
  const aiStatus = is('coach: stato dell’assistente', await request('GET', '/api/ai/status', coach), 200);
  assert.equal(aiStatus.configured, true);
  assert.ok(aiStatus.masked && !JSON.stringify(aiStatus).includes(key), 'la chiave non torna in chiaro');
  is('coach: toglie la chiave', await request('POST', '/api/ai/key', coach, { clear: true }), 200);
  /* I divieti del coach. */
  const coachScheme = await request('PUT', '/api/state', coach, {
    collections: { schemes: { upsert: [{ item: { id: 's_qa_coach', name: 'Non permesso', load: 'moderato', meals: [] } }], remove: [] } }
  });
  assert.equal(coachScheme.status, 403);
  assert.equal(coachScheme.body.code, 'nutrition-role-required');
  const coachHealth = await request('POST', '/api/health/visits', coach, { athleteId, date: '2026-11-29', type: 'QA' });
  assert.equal(coachHealth.status, 403);
  assert.equal(coachHealth.body.code, 'nutrition-role-required');
  /* Nemmeno il menù ideale: assegnare la dieta non è del coach. */
  const coachMenu = await request('POST', '/api/athlete/nutrition-menu', coach, {
    athleteId, schemeId: 's_qa_nutri', scope: 'settimana'
  });
  assert.equal(coachMenu.status, 403);
  assert.equal(coachMenu.body.code, 'nutrition-role-required');
  assert.equal(coachHealth.body.code, 'nutrition-role-required');
  for (const route of ['/api/admin/overview', '/api/admin/users', '/api/admin/settings', '/api/admin/system', '/api/admin/audit']) {
    assert.equal((await request('GET', route, coach)).status, 403, 'il coach non entra in ' + route);
  }
  assert.equal((await request('POST', '/api/admin/staff', coach, { name: 'X', user: 'qa.x.coach', role: 'admin' })).status, 403);
  assert.equal((await request('POST', '/api/admin/settings', coach, { maintenance: true })).status, 403);

  /* ---------------- nutrizionista ---------------- */
  const nutriState = is('nutrizionista: legge l’archivio', await request('GET', '/api/state', nutri), 200);
  assert.equal(nutriState.athletes.length, coachAfterTemplateSetup.athletes.length, 'il nutrizionista vede tutti gli atleti, come il coach');
  is('nutrizionista: scrive uno schema', await request('PUT', '/api/state', nutri, {
    collections: { schemes: { upsert: [{ item: { id: 's_qa_nutri', name: 'Giorno QA nutrizionista', load: 'moderato', meals: [] } }], remove: [] } }
  }), 200);
  is('nutrizionista: scrive i dati di salute', await request('POST', '/api/health/visits', nutri, {
    athleteId, date: '2026-11-30', type: 'QA nutrizionista'
  }), 200);
  is('nutrizionista: scrive gli allergeni', await request('POST', '/api/coaching/allergens', nutri, {
    athleteId, allergens: ['glutine']
  }), 200);
  /* Il menù ideale: a un giorno, alla settimana o al mese. Il mese imposta anche
     il predefinito del carico, così la dieta segue l'allenamento del coach. */
  const menuDay = is('nutrizionista: menù al giorno', await request('POST', '/api/athlete/nutrition-menu', nutri, {
    athleteId, schemeId: 's_qa_nutri', scope: 'giorno', day: 2
  }), 200);
  assert.equal(menuDay.week[2].schemeId, 's_qa_nutri');
  assert.equal(menuDay.mode, 'manuale');
  is('nutrizionista: menù alla settimana', await request('POST', '/api/athlete/nutrition-menu', nutri, {
    athleteId, schemeId: 's_qa_nutri', scope: 'settimana'
  }), 200);
  const menuMonth = is('nutrizionista: menù al mese', await request('POST', '/api/athlete/nutrition-menu', nutri, {
    athleteId, schemeId: 's_qa_nutri', scope: 'mese'
  }), 200);
  assert.equal(menuMonth.presets.moderato, 's_qa_nutri', 'il mese diventa il predefinito del carico');
  assert.equal(menuMonth.mode, 'auto', 'il mese segue il carico di allenamento');
  assert.equal((await request('POST', '/api/athlete/nutrition-menu', nutri, {
    athleteId, schemeId: 's_sparito', scope: 'settimana'
  })).status, 400, 'un menù che non esiste non si applica');
  is('nutrizionista: scrive un messaggio', await request('POST', '/api/messages', nutri, { athleteId, text: 'Colazione: 80 g di avena.' }), 200);
  is('nutrizionista: confini e baratti', await request('GET', '/api/coaching/allergens?athleteId=' + athleteId, nutri), 200);

  /* Il nutricoach fa la dieta e anche l'allenamento: nessuna delle due rotte lo ferma. */
  is('nutricoach: crea una seduta in calendario', await request('POST', '/api/calendar/events', nutricoach, {
    type: 'allenamento', athleteId, date: '2026-12-02', title: 'Seduta QA nutricoach'
  }), 200);
  is('nutricoach: registra la dieta con i predefiniti', await request('POST', '/api/nutrition/presets', nutricoach, { presets: {} }), 200);
  is('nutricoach: scrive i dati di salute', await request('POST', '/api/health/visits', nutricoach, {
    athleteId, date: '2026-12-02', type: 'QA nutricoach'
  }), 200);
  /* Nemmeno il nutricoach ha un canale di notifica proprio: quello è del coach. */
  assert.equal((await request('GET', '/api/channels', nutricoach)).body.code, 'channels-role-required');
  /* E la password dell'accesso `coach` non è sua, nemmeno conoscendola. */
  const nutricoachPass = await request('POST', '/api/coach-password', nutricoach, {
    oldPass: coachPass, newPass: 'password-lunga-nuova'
  });
  assert.equal(nutricoachPass.status, 403, 'il nutricoach non cambia la password del coach');
  assert.equal(nutricoachPass.body.code, 'coach-password-role-required');
  /* I divieti del nutrizionista: l'allenamento non è suo, nemmeno passando dagli
     eventi del calendario. */
  const nutriCalendar = await request('POST', '/api/calendar/events', nutri, {
    type: 'allenamento', athleteId, date: '2026-12-01', title: 'Seduta QA'
  });
  assert.equal(nutriCalendar.status, 403);
  assert.equal(nutriCalendar.body.code, 'training-role-required');
  /* E i divieti del coach: applicare un modello assegna la dieta dei giorni,
     quindi non lo fa lui. */
  const coachApply = await request('POST', '/api/plan-templates/apply', coach, { id: 'pt_inventato', athleteId });
  assert.equal(coachApply.status, 403);
  assert.equal(coachApply.body.code, 'nutrition-role-required');
  for (const route of ['/api/admin/overview', '/api/admin/users', '/api/admin/system']) {
    assert.equal((await request('GET', route, nutri)).status, 403, 'il nutrizionista non entra in ' + route);
  }
  /* I canali di notifica sono del coach e dell'atleta: il nutrizionista non ha
     un proprio canale, e non deve modificare quello del coach — nemmeno con il
     codice Telegram o la prova di consegna. */
  for (const [method, route] of [['GET', '/api/channels'], ['POST', '/api/channels/telegram-link'], ['POST', '/api/channels/test']]) {
    /* Una GET non porta corpo: `fetch` la rifiuta. */
    const answer = await request(method, route, nutri, method === 'GET' ? null : {});
    assert.equal(answer.status, 403, 'il nutrizionista non tocca ' + route);
    assert.equal(answer.body.code, 'channels-role-required');
  }
  assert.equal((await request('POST', '/api/admin/staff', nutri, { name: 'X', user: 'qa.x.nutri', role: 'coach' })).status, 403);
  /* La password personale dell’atleta non è della nutrizione. */
  assert.equal((await request('POST', '/api/athlete-password', nutri, {
    oldPass: 'qualsiasi', newPass: 'password-nuova-lunga'
  })).status, 403, 'il nutrizionista non cambia la password dell’atleta');
  /* La password di un atleta è un **accesso**, non una scrittura della dieta: la
     imposta il coach che lo allena, non il nutrizionista. Oggi la guardia della
     rotta è `isStaff`, quindi il nutrizionista passa: questa prova deve cadere
     finché la regola non è quella vera. */
  const nutriCode = await request('POST', '/api/code', nutri, {
    id: athleteId, code: crypto.randomBytes(12).toString('hex')
  });
  assert.equal(nutriCode.status, 403, 'il nutrizionista non imposta la password di un atleta');
  assert.equal(nutriCode.body.code, 'athletes-role-required');

  /* F-010 — la proprietà: la password di un atleta la imposta **il coach che lo
     allena**. Un secondo coach non tocca l'atleta del primo. Oggi nessun legame
     è letto, quindi il secondo passa: questa prova deve cadere finché la proprietà
     non vale. */
  const coachTwoMade = is('admin: crea il secondo coach', await request('POST', '/api/admin/staff', admin, {
    name: 'Coach Due QA', user: 'qa.coach.two', role: 'coach'
  }), 200);
  const coachTwoSession = await login('qa.coach.two', coachTwoMade.password);
  const coachTwo = coachTwoSession.token;
  const ownedState = is('admin: rilegge l’archivio', await request('GET', '/api/state', admin), 200);
  const ownedAthlete = Object.assign({}, ownedState.athletes[1], { coachId: coachMade.staff.id });
  is('admin: assegna l’atleta al primo coach', await request('PUT', '/api/state', admin, {
    collections: { athletes: { upsert: [{ item: ownedAthlete }], remove: [] } }
  }), 200);
  /* La proprietà non si cambia da fuori: un coach non si prende l'atleta di un
     altro cambiando `coachId` nell'archivio. */
  const steal = await request('PUT', '/api/state', coachTwo, {
    collections: {
      athletes: { upsert: [{ item: Object.assign({}, ownedAthlete, { coachId: coachTwoMade.staff.id }) }], remove: [] }
    }
  });
  assert.equal(steal.status, 403, 'un coach non si prende l’atleta di un altro');
  assert.equal(steal.body.code, 'athletes-own-coach');
  /* F-009 — la password dell'accesso `coach` la cambia il coach stesso o
     l'amministratore: il nutrizionista e il nutricoach non la toccano, nemmeno
     conoscendola. Oggi la guardia è `isStaff`, quindi passano: questa prova deve
     cadere finché la regola non è quella vera. */
  const nutriCoachPass = await request('POST', '/api/coach-password', nutri, {
    oldPass: coachPass, newPass: 'password-lunga-nuova'
  });
  assert.equal(nutriCoachPass.status, 403, 'il nutrizionista non cambia la password del coach');
  assert.equal(nutriCoachPass.body.code, 'coach-password-role-required');
  const foreignCode = await request('POST', '/api/code', coachTwo, {
    id: ownedAthlete.id, code: crypto.randomBytes(12).toString('hex')
  });
  assert.equal(foreignCode.status, 403, 'un coach non imposta la password dell’atleta di un altro');
  assert.equal(foreignCode.body.code, 'athletes-own-coach');
  is('coach: imposta la password del proprio atleta', await request('POST', '/api/code', coach, {
    id: ownedAthlete.id, code: crypto.randomBytes(12).toString('hex')
  }), 200);

  /* ---------------- atleta ---------------- */
  const athleteState = is('atleta: legge il proprio spazio', await request('GET', '/api/state', athlete), 200);
  assert.equal(athleteState.athletes.length, 1, 'l’atleta vede solo sé stesso');
  assert.equal(athleteState.athletes[0].id, athleteId);
  is('atleta: i propri dati di salute', await request('GET', '/api/health/summary?athleteId=' + athleteId, athlete), 200);
  /* I servizi collegati sono i propri: si leggono anche chiedendone un altro, e
     il server restituisce solo quelli dell'atleta della sessione. */
  const ownConnections = is('atleta: i propri servizi collegati', await request('GET', '/api/connections?athleteId=un-altro-atleta', athlete), 200);
  assert.ok(Array.isArray(ownConnections.providers), 'la risposta elenca i servizi');
  assert.equal(JSON.stringify(ownConnections).includes('sealed'), false, 'i token non arrivano al browser');
  /* La password personale: senza la password attuale è 403, una nuova troppo
     corta è 400, e con la casella spenta dall’amministratore è 403 anche per
     l’atleta. La prova del cambio riuscito è in test/security-http.test.js. */
  assert.equal((await request('POST', '/api/athlete-password', '', {
    oldPass: 'qualsiasi', newPass: 'password-nuova-lunga'
  })).status, 401, 'senza sessione non si cambia la password');
  assert.equal((await request('POST', '/api/athlete-password', athlete, {
    oldPass: 'sbagliata', newPass: 'password-nuova-lunga'
  })).status, 403, 'senza la password attuale non si cambia');
  assert.equal((await request('POST', '/api/athlete-password', athlete, {
    oldPass: given.temporaryPassword, newPass: 'corta'
  })).status, 400, 'la nuova password ha un minimo');
  const adminAgain = (await login('admin', adminPass)).token;
  is('admin: spegne «l’atleta cambia la propria password»', await request('POST', '/api/admin/settings', adminAgain, {
    allowAthleteSelfPassword: false
  }), 200);
  assert.equal((await request('POST', '/api/athlete-password', athlete, {
    oldPass: given.temporaryPassword, newPass: 'password-nuova-lunga'
  })).status, 403, 'con la casella spenta l’atleta non cambia la password');
  is('admin: riaccende «l’atleta cambia la propria password»', await request('POST', '/api/admin/settings', adminAgain, {
    allowAthleteSelfPassword: true
  }), 200);
  const mine = is('atleta: legge i messaggi', await request('GET', '/api/messages', athlete), 200);
  assert.ok(mine.messages.length >= 2, 'vede quello del coach e quello del nutrizionista');
  assert.ok(mine.counterparts.length >= 2, 'sa a chi può rispondere');
  const toNutri = mine.counterparts.find(row => row.role === 'nutrizionista');
  is('atleta: risponde al nutrizionista', await request('POST', '/api/messages', athlete, {
    athleteId, text: 'Grazie, provo domani.', to: toNutri.id
  }), 200);
  /* Il check-in dell'atleta è un dato di salute: senza consenso il server lo
     rifiuta, e lo dice con un codice che il client sa aprire. */
  is('atleta: revoca consenso salute', await request('POST', '/api/me/health-consent', athlete, { accept: false }), 200);
  const checkin = await request('POST', '/api/checkin', athlete, { weight: 70, energy: 4 });
  assert.equal(checkin.status, 409);
  assert.equal(checkin.body.code, 'health-consent');
  is('atleta: ripristina consenso salute', await request('POST', '/api/me/health-consent', athlete, { accept: true }), 200);
  /* I divieti dell'atleta. */
  assert.equal((await request('PUT', '/api/state', athlete, { collections: {} })).status, 403, 'l’atleta non riscrive l’archivio');
  assert.equal((await request('POST', '/api/code', athlete, { id: athleteId, regenerate: true })).status, 403, 'l’atleta non genera password ad altri');
  /* L'atleta ha il proprio assistente, ma propone solo per sé. */
  const athleteKey = 'sk-qa-' + crypto.randomBytes(8).toString('hex');
  is('atleta: salva la propria chiave AI', await request('POST', '/api/ai/key', athlete, { apiKey: athleteKey }), 200);
  is('atleta: toglie la propria chiave', await request('POST', '/api/ai/key', athlete, { clear: true }), 200);
  const athleteOther = await request('POST', '/api/ai/proposal', athlete, { athleteId: 'a_qa_template_target', kind: 'training', brief: 'settimana' });
  assert.equal(athleteOther.status, 403, 'l’atleta non propone per un altro');
  assert.equal(athleteOther.body.code, 'ai-own-athlete');
  assert.equal((await request('POST', '/api/messages', athlete, { athleteId, text: 'x', to: 'st_inventato' })).status, 400, 'a un destinatario che non esiste non si scrive');
  for (const route of ['/api/admin/overview', '/api/admin/users']) {
    assert.equal((await request('GET', route, athlete)).status, 403, 'l’atleta non entra in ' + route);
  }

  /* ---------------- la separazione dei compiti, alla prova dei fatti -------
     Il carico di un giorno (`dayLoad`) è allenamento: lo cambia il coach. La dieta
     di un giorno (`week`) è nutrizione: la cambia il nutrizionista. */
  const source = adminState.athletes[0];
  /* Lo schema creato dal nutrizionista poco sopra: un identificativo vero, così
     la riparazione dell'archivio non scarta la dieta appena assegnata. */
  const schemeId = 's_qa_nutri';
  const changedWeek = (Array.isArray(source.week) ? source.week.slice(0, 7) : []).concat(['', '', '', '', '', '', '']).slice(0, 7);
  changedWeek[0] = changedWeek[0] === schemeId ? '' : schemeId;
  const changedLoad = (Array.isArray(source.dayLoad) ? source.dayLoad.slice(0, 7) : []).concat(['', '', '', '', '', '', '']).slice(0, 7);
  changedLoad[1] = changedLoad[1] === 'intenso' ? 'leggero' : 'intenso';

  /* Il nutrizionista cambia la dieta del giorno: permesso. */
  const nutriDiet = await request('PUT', '/api/state', nutri, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, source, { week: changedWeek }) }], remove: [] } }
  });
  assert.equal(nutriDiet.status, 200, 'il nutrizionista cambia la dieta del giorno');

  /* Dopo la sua modifica si rilegge: un coach che mandasse la dieta vecchia
     starebbe annullando il lavoro del nutrizionista, e il server lo ferma. */
  const fresh = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === athleteId);
  assert.deepEqual(fresh.week, changedWeek, 'la dieta del giorno è quella appena scritta');

  /* Il carico di allenamento non è suo, né a voci né con l'archivio intero. */
  const nutriLoad = await request('PUT', '/api/state', nutri, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, fresh, { dayLoad: changedLoad }) }], remove: [] } }
  });
  assert.equal(nutriLoad.status, 403);
  assert.equal(nutriLoad.body.code, 'training-role-required');

  const whole = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  whole.athletes = whole.athletes.map(row => row.id === athleteId ? Object.assign({}, row, { dayLoad: changedLoad }) : row);
  const nutriWhole = await request('PUT', '/api/state', nutri, whole);
  assert.equal(nutriWhole.status, 403, 'nemmeno l’archivio intero aggira la regola sul carico');
  assert.equal(nutriWhole.body.code, 'training-role-required');

  /* Il coach cambia il carico, non la dieta. */
  is('coach: cambia il carico di un giorno', await request('PUT', '/api/state', coach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, fresh, { dayLoad: changedLoad }) }], remove: [] } }
  }), 200);
  const coachDiet = await request('PUT', '/api/state', coach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, source, { week: source.week }) }], remove: [] } }
  });
  assert.equal(coachDiet.status, 403, 'il coach non cambia la dieta del giorno');
  assert.equal(coachDiet.body.code, 'nutrition-role-required');

  /* Il nutricoach fa entrambe le metà: dieta e carico. */
  const afterCoach = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === athleteId);
  const dietAgain = (Array.isArray(afterCoach.week) ? afterCoach.week.slice(0, 7) : []).concat(['', '', '', '', '', '', '']).slice(0, 7);
  dietAgain[2] = dietAgain[2] === schemeId ? '' : schemeId;
  const loadAgain = (Array.isArray(afterCoach.dayLoad) ? afterCoach.dayLoad.slice(0, 7) : []).concat(['', '', '', '', '', '', '']).slice(0, 7);
  loadAgain[3] = loadAgain[3] === 'intenso' ? 'leggero' : 'intenso';
  is('nutricoach: cambia la dieta del giorno', await request('PUT', '/api/state', nutricoach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, afterCoach, { week: dietAgain }) }], remove: [] } }
  }), 200);
  const afterDiet = (await request('GET', '/api/state', coach)).body.athletes.find(row => row.id === athleteId);
  assert.deepEqual(afterDiet.week, dietAgain, 'la dieta è quella appena scritta dal nutricoach');
  is('nutricoach: cambia il carico del giorno', await request('PUT', '/api/state', nutricoach, {
    collections: { athletes: { upsert: [{ item: Object.assign({}, afterDiet, { dayLoad: loadAgain }) }], remove: [] } }
  }), 200);

  /* Spenta dal pannello, ognuno torna a fare tutto: è il caso del pilota, dove
     una persona sola copre i due ruoli. */
  is('admin: spegne la separazione', await request('POST', '/api/admin/settings', admin, { separationOfDuties: false }), 200);
  const afterOff = (await login('qa.nutri.demo', nutriMade.password)).token;
  is('nutrizionista: spenta la separazione, applica il modello', await request('POST', '/api/plan-templates/apply', afterOff, { id: 'pt_inventato', athleteId }), 404);

  /* ---------------- A5 · calendario: chi vede cosa ----------------
     Tutti leggono il calendario, l'atleta solo i propri eventi; le rotte
     personali dei servizi di allenamento sono dell'atleta (l'obiettivo peso e
     la periodizzazione sono del coach, il diario fisiologico è dello staff). */
  const firstEvent = is('coach: mette in calendario la seduta dell’atleta',
    await request('POST', '/api/calendar/events', coach, {
      type: 'allenamento', athleteId, date: '2026-12-05', title: 'Seduta QA di A5', minutes: 90, load: 'moderato'
    }), 200);
  const otherAthlete = adminState.athletes[1];
  const foreignEvent = is('coach: mette in calendario la seduta di un altro',
    await request('POST', '/api/calendar/events', coach, {
      type: 'allenamento', athleteId: otherAthlete.id, date: '2026-12-06', title: 'Seduta QA dell’altro', minutes: 60, load: 'leggero'
    }), 200);
  assert.equal((await request('GET', '/api/calendar', coach)).status, 400,
    'senza due date il calendario non si legge');
  const coachCalendar = is('coach: legge il calendario', await request('GET', '/api/calendar?from=2026-12-01&to=2026-12-31', coach), 200);
  const coachIds = coachCalendar.occurrences.map(function (row) { return row.id; });
  assert.ok(coachIds.indexOf(firstEvent.event.id) >= 0, 'il coach vede la seduta dell’atleta');
  assert.ok(coachIds.indexOf(foreignEvent.event.id) >= 0, 'il coach vede la seduta dell’altro');
  const athleteCalendar = is('atleta: legge il proprio calendario',
    await request('GET', '/api/calendar?from=2026-12-01&to=2026-12-31', athlete), 200);
  const athleteIds = athleteCalendar.occurrences.map(function (row) { return row.id; });
  assert.ok(athleteIds.indexOf(firstEvent.event.id) >= 0, 'l’atleta vede la propria seduta');
  assert.ok(athleteIds.indexOf(foreignEvent.event.id) < 0, 'l’atleta non vede la seduta dell’altro');

  /* Obiettivo peso e periodizzazione: allenamento. La nutrizione non li tocca. */
  is('coach: fissa l’obiettivo peso', await request('POST', '/api/weight-goal', coach, {
    athleteId, target: 70, note: 'QA'
  }), 200);
  const nutriGoal = await request('POST', '/api/weight-goal', nutri, { athleteId, target: 68 });
  assert.equal(nutriGoal.status, 403, 'il nutrizionista non fissa l’obiettivo peso');
  assert.match(nutriGoal.body.error, /solo il coach/);
  assert.equal((await request('POST', '/api/weight-goal', athlete, { target: 70 })).status, 403,
    'l’atleta non fissa l’obiettivo peso');
  is('coach: imposta la periodizzazione dei carboidrati', await request('POST', '/api/carb-periodization', coach, {
    athleteId, enabled: true, method: 'moderate'
  }), 200);
  const nutriCarb = await request('POST', '/api/carb-periodization', nutri, { athleteId, enabled: false });
  assert.equal(nutriCarb.status, 403, 'il nutrizionista non imposta la periodizzazione');
  assert.match(nutriCarb.body.error, /solo il coach/);
  /* Il diario fisiologico è dello staff; il piano dinamico e i servizi
     personali sono dell'atleta. */
  is('nutrizionista: registra una valutazione', await request('POST', '/api/athlete-tests', nutri, {
    athleteId, kind: 'bia', weight: 70, fatPct: 15
  }), 200);
  assert.equal((await request('POST', '/api/athlete-tests', athlete, { athleteId, kind: 'bia', weight: 70 })).status, 403,
    'l’atleta non scrive le valutazioni');
  assert.equal((await request('GET', '/api/intervals/activities', nutri)).status, 403,
    'i servizi personali non entrano per lo staff');
  assert.equal((await request('GET', '/api/intervals/activities', athlete)).status, 400,
    'senza il servizio collegato il motivo è chiaro');
  assert.equal((await request('POST', '/api/upload-activity', nutri, { name: 'qa.fit', content: 'x' })).status, 403,
    'il file dell’allenamento lo carica l’atleta');
  assert.equal((await request('GET', '/api/dynamic-plan', nutri)).status, 403,
    'il piano dinamico è dell’atleta');
  is('atleta: legge il piano dinamico', await request('GET', '/api/dynamic-plan', athlete), 200);
  assert.equal((await request('POST', '/api/integrations/disconnect', nutri, { provider: 'garmin' })).status, 403,
    'scollegare è dell’atleta');
  /* Il collegamento diretto a Garmin/Wahoo/TrainingPeaks non è in questa build:
     il Garmin vero si collega con la chiave personale da Connessioni
     (/api/connections/authorize, A1), la rotta risponde 501 con la via d'uscita. */
  assert.equal((await request('POST', '/api/garmin/connect', nutri, {})).status, 403,
    'nemmeno il collegamento diretto è per lo staff');
  assert.equal((await request('POST', '/api/garmin/connect', athlete, {})).status, 501,
    'il collegamento diretto risponde 501 e dice dove andare');
  assert.equal((await request('POST', '/api/trainingpeaks/connect', athlete, {})).status, 501);

  /* Strava: le rotte sono dell'atleta (il webhook è pubblico con il token); la
     revisione del piano su un'attività è del coach, l'unico con
     `activities:review` (F-019: la matrice diceva 200 per la nutrizione). */
  assert.equal((await request('GET', '/api/strava/auth-url', nutri)).status, 403,
    'collegare Strava è dell’atleta');
  assert.equal((await request('GET', '/api/strava/auth-url', athlete)).status, 503,
    'senza le credenziali si dice il motivo, non si finge un link');
  assert.equal((await request('POST', '/api/strava/disconnect', coach, {})).status, 403,
    'scollegare Strava è dell’atleta');
  is('atleta: si scollega Strava anche senza collegamento',
    await request('POST', '/api/strava/disconnect', athlete, {}), 200);
  /* La revisione del piano su un'attività: la fa il coach, l'unico con
     `activities:review` (F-019). Le guardie stanno prima del dato, quindi i
     divieti si provano anche senza attività; il `200` del coach arriva col
     giro sui dati, dove l'attività nasce dall'upload dell'atleta. */
  const nutriReview = await request('POST', '/api/activities/review', nutri, {
    athleteId, activityId: 'act_inesistente', decision: 'keep'
  });
  assert.equal(nutriReview.status, 403, 'la revisione non è della nutrizione');
  assert.match(nutriReview.body.error, /solo il coach/);
  assert.equal((await request('POST', '/api/activities/review', athlete, {
    athleteId, activityId: 'act_inesistente', decision: 'keep'
  })).status, 403, 'l’atleta non registra la decisione');
  /* Il piano di gara si calcola dai dati di chi lo chiede: non è di un ruolo. */
  is('coach: piano gara', await request('POST', '/api/race-fuel', coach, {
    duration: 180, intensity: 'moderato', weight: 70
  }), 200);
  is('atleta: piano gara', await request('POST', '/api/race-fuel', athlete, {
    duration: 180, intensity: 'moderato', weight: 70
  }), 200);

  /* ---------------- A6 · salute: check-in, diario, nota, annotazioni --------
     Il check-in, l'import del diario e la nota sono dell'atleta (F-021: la
     matrice diceva 200 per lo staff, e il check-in senza consenso si rifiuta
     con il codice che il client sa aprire). Le annotazioni le scrive chi le
     guarda, e il dettaglio della sonda resta dell'amministratore. */
  is('atleta: concede il consenso alla salute', await request('POST', '/api/me/health-consent', athlete, { accept: true }), 200);
  is('atleta: registra il check-in', await request('POST', '/api/checkin', athlete, {
    weight: 70, energy: 4, sleepHours: 8, adherence: 'high'
  }), 200);
  assert.equal((await request('POST', '/api/checkin', coach, { weight: 70, energy: 4 })).status, 403,
    'il check-in non è dello staff');
  const imported = is('atleta: importa il proprio diario da CSV', await request('POST', '/api/diary-import', athlete, {
    csv: 'data,pasto,alimento,grammi,calorie,proteine,carboidrati,grassi\n2026-12-10,Pranzo,Pasta QA,100,350,12,70,2',
    source: 'qa'
  }), 200);
  assert.ok(imported.added >= 1, 'la voce del CSV entra nel diario');
  assert.equal((await request('POST', '/api/diary-import', coach, {
    csv: 'data,pasto,alimento,calorie\n2026-12-10,Pranzo,Pasta QA,350'
  })).status, 403, 'l’import del diario non è dello staff');
  is('atleta: scrive la propria nota', await request('POST', '/api/note', athlete, {
    text: 'QA: la settimana è andata bene'
  }), 200);
  assert.equal((await request('POST', '/api/note', coach, { text: 'QA' })).status, 403,
    'la nota è dell’atleta, non dello staff');
  is('coach: scrive un’annotazione sull’andamento', await request('POST', '/api/annotations', coach, {
    athleteId, date: '2026-12-10', text: 'QA: peso in linea'
  }), 200);
  assert.equal((await request('GET', '/api/health')).status, 401,
    'la sonda dello stato richiede una sessione');
  is('l’amministratore legge il dettaglio della sonda', await request('GET', '/api/health', admin), 200);

  /* ---------------- A4 · nutrizione: chi cerca e chi collega ----------------
     La matrice diceva coach e atleta `403` su /api/food-search e atleta `403`
     su /api/nutrition/*: il server fa altro (F-015). La ricerca è di tutti i
     sessionati — il coach la usa nel diario dell'atleta, l'atleta nel proprio —
     e le chiavi dei servizi nutrizionali sono personali: le imposta l'atleta
     per sé (il pannello Connessioni) e lo staff per l'atleta. */
  is('senza sessione non si cerca', await request('GET', '/api/food-search?q=pasta'), 401);
  is('senza sessione il prefisso /api/nutrition risponde 401', await request('GET', '/api/nutrition'), 401);
  for (const [who, token] of [
    ['amministratore', admin], ['coach', coach], ['nutrizionista', nutri],
    ['nutricoach', nutricoach], ['atleta', athlete]
  ]) {
    is(who + ': il prefisso /api/nutrition non è una rotta', await request('GET', '/api/nutrition', token), 404);
  }
  is('coach: cerca un alimento', await request('GET', '/api/food-search?q=pasta', coach), 200);
  is('atleta: cerca un alimento', await request('GET', '/api/food-search?q=pasta', athlete), 200);
  is('nutrizionista: cerca un alimento', await request('GET', '/api/food-search?q=pasta', nutri), 200);
  /* La ricerca online vuole il servizio collegato prima: il `400` dice cosa
     manca, non è un guasto. */
  is('atleta: la ricerca senza il servizio collegato chiede di collegarlo',
    await request('GET', '/api/nutrition/search?provider=edamam&q=pasta', athlete), 400);
  is('atleta: collega il proprio servizio nutrizionale', await request('POST', '/api/nutrition/keys', athlete, {
    provider: 'edamam', appId: 'qa-app-id', appKey: crypto.randomBytes(8).toString('hex')
  }), 200);
  is('SEC-08 nutrizionista: non dichiara consenso/chiavi per l’atleta', await request('POST', '/api/nutrition/keys', nutri, {
    athleteId: athleteId, provider: 'edamam', appId: 'qa-app-id', appKey: crypto.randomBytes(8).toString('hex')
  }), 403);
  is('l’atleta non cerca nella letteratura', await request('GET', '/api/research-search?q=pasta', athlete), 403);

  /* ---------------- F-016 · il catalogo delle ricette ----------------
     Il progetto dei ruoli dice che le ricette sono della nutrizione
     («non scrive la dieta: schemi, alimenti, ricette… sono del
     nutrizionista») e il server ora lo pretende: chi nutre scrive e assegna,
     il coach legge, l'atleta crea le sue private e non tocca quelle degli
     altri. */
  const recipeBody = {
    name: 'Risotto QA di A4',
    meal: 'Pranzo',
    ingredients: [{ foodId: adminState.foods[0].id, grams: 100 }],
    instructions: 'Cucina e pesa.'
  };
  const recipeMade = is('nutrizionista: scrive nel catalogo delle ricette',
    await request('POST', '/api/recipes', nutri, recipeBody), 200);
  const recipeId = recipeMade.recipe.id;
  const coachRecipe = await request('POST', '/api/recipes', coach, Object.assign({}, recipeBody, { name: 'Risotto del coach' }));
  assert.equal(coachRecipe.status, 403, 'il coach non scrive nel catalogo delle ricette');
  assert.equal(coachRecipe.body.code, 'recipes-role-required');
  assert.equal((await request('PUT', '/api/recipes', coach, { id: recipeId, name: 'Rinominata dal coach' })).status, 403,
    'nemmeno aggiornare o eliminare è del coach');
  assert.equal((await request('DELETE', '/api/recipes', coach, { id: recipeId })).status, 403);
  const athleteRecipe = is('atleta: crea la propria ricetta privata',
    await request('POST', '/api/recipes', athlete, Object.assign({}, recipeBody, { name: 'La mia ricetta QA' })), 200);
  assert.equal(athleteRecipe.recipe.visibility, 'private', 'la ricetta dell’atleta è privata');
  assert.equal(athleteRecipe.recipe.ownerId, athleteId, 'è sua');
  assert.equal((await request('PUT', '/api/recipes', athlete, { id: recipeId, name: 'Non mia' })).status, 403,
    'l’atleta non tocca le ricette del catalogo');
  assert.equal((await request('PUT', '/api/recipes', athlete, {
    id: athleteRecipe.recipe.id, name: 'La mia ricetta QA, corretta'
  })).status, 200, 'le sue le modifica');
  is('nutricoach: assegna la ricetta (ha il permesso)', await request('POST', '/api/recipes/assign', nutricoach, {
    recipeId: recipeId, athleteId: athleteId, factor: 1
  }), 200);
  const coachAssign = await request('POST', '/api/recipes/assign', coach, { recipeId: recipeId, athleteId: athleteId });
  assert.equal(coachAssign.status, 403, 'l’assegnazione non è del coach');
  assert.equal(coachAssign.body.code, 'recipes-role-required');
  is('nutrizionista: toglie l’assegnazione', await request('DELETE', '/api/recipes/assign', nutri, {
    athleteId: athleteId
  }), 200);

  /* ---------------- A4 · modelli, adattamento e diario ----------------
     I modelli di settimana si salvano, leggono e tolgono da tutto lo staff,
     applicarli assegna la dieta (nutrizione); la proposta di adattamento è
     dello staff; il diario alimentare è dell'atleta, soltanto suo (F-017:
     la matrice diceva 200 per nutrizionista e nutricoach, il server no). */
  const coachAdaptation = is('coach: proposta di adattamento del piano',
    await request('GET', '/api/plan/adaptation?athleteId=' + athleteId, coach), 200);
  assert.ok(coachAdaptation.proposal !== undefined || coachAdaptation.athleteId, 'la risposta dice la proposta');
  is('nutrizionista: proposta di adattamento del piano',
    await request('GET', '/api/plan/adaptation?athleteId=' + athleteId, nutri), 200);
  assert.equal((await request('GET', '/api/plan/adaptation?athleteId=' + athleteId, athlete)).status, 403,
    'l’atleta non legge la proposta di adattamento');
  assert.equal((await request('GET', '/api/plan/adaptation', nutri)).status, 404,
    'senza atleta non c’è proposta');
  const athleteLog = is('atleta: legge il proprio diario alimentare',
    await request('GET', '/api/food-log', athlete), 200);
  assert.ok(Array.isArray(athleteLog.logs), 'il diario è un elenco');
  for (const [who, token] of [['coach', coach], ['nutrizionista', nutri], ['nutricoach', nutricoach]]) {
    assert.equal((await request('GET', '/api/food-log', token)).status, 403,
      'il diario non è di ' + who + ': è dell’atleta');
  }
  const loggedEntry = is('atleta: scrive una voce del proprio diario',
    await request('POST', '/api/food-log', athlete, {
      foodId: adminState.foods[0].id, grams: 80, meal: 'Colazione', date: '2026-12-11'
    }), 200);
  assert.ok(loggedEntry.entry, 'la voce torna con i valori ricalcolati');
  is('atleta: corregge la dose della voce', await request('PATCH', '/api/food-log', athlete, {
    id: loggedEntry.entry.id, grams: 120
  }), 200);
  is('atleta: elimina la voce', await request('DELETE', '/api/food-log', athlete, {
    id: loggedEntry.entry.id
  }), 200);

  /* ---------------- si toglie l'accesso storico del coach ----------------
     Dopo averlo eliminato dal pannello Staff non deve più comparire da nessuna
     parte — né nella tabella degli utenti, né fra i destinatari dell'atleta, né
     nella pagina di accesso («Nessun account coach: …» sarebbe falso) — e non deve
     potersi ricreare da fuori senza sessione. L'amministratore resta. */
  const roster = is('admin: elenco staff', await request('GET', '/api/admin/staff', admin), 200);
  const legacy = roster.staff.find(row => row.user === 'coach');
  assert.ok(legacy, 'l’accesso storico del coach è fra gli account dello staff');
  is('admin: elimina l’accesso storico del coach', await request('POST', '/api/admin/staff/remove', admin, { id: legacy.id }), 200);

  const afterRemove = is('admin: elenco staff dopo', await request('GET', '/api/admin/staff', admin), 200);
  assert.ok(!afterRemove.staff.some(row => row.user === 'coach'), 'l’accesso del coach è sparito dallo staff');
  const usersAfter = is('admin: utenti dopo', await request('GET', '/api/admin/users', admin), 200);
  assert.ok(!usersAfter.users.some(row => row.id === 'coach'), 'un utente che non può entrare non sta nella tabella degli accessi');

  const athleteAfter = is('atleta: i destinatari dopo', await request('GET', '/api/messages', athlete), 200);
  assert.ok(!athleteAfter.counterparts.some(row => row.role === 'coach' && !row.id), 'l’atleta non vede un coach che non c’è');

  /* Il nutricoach è un coach: la password di un atleta la imposta lui, come il
     coach. È l'ultima verifica del giro perché impostarla chiude le sessioni di
     quell'atleta, e si rientra con la password nuova. */
  const nutricoachCode = await request('POST', '/api/code', nutricoach, {
    id: athleteId, code: crypto.randomBytes(12).toString('hex')
  });
  assert.equal(nutricoachCode.status, 200, 'il nutricoach imposta la password di un atleta come il coach');
  assert.equal(nutricoachCode.body.passwordSet, true);

  const infoAfter = is('login-info dopo', await request('GET', '/api/login-info'), 200);
  assert.equal(infoAfter.coachPasswordFromEnv, false, 'la pagina di accesso non parla più di una password del coach');
  assert.equal((await request('POST', '/api/login', '', { user: 'coach', pass: coachPass })).status, 401, 'l’accesso eliminato non entra più');
  const recreate = await request('POST', '/api/coach-password', '', { newPass: 'password-lunga-nuova' });
  assert.equal(recreate.status, 401, 'senza sessione non si ricrea un accesso coach eliminato');
});

/* Il comando che i documenti promettevano e il pannello non aveva: senza, una
   persona sola non poteva spegnere la separazione dei compiti. */
test('il pannello espone la separazione dei compiti e la manda al server', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(app, /id="setSeparation"/, 'manca la casella nelle impostazioni');
  assert.match(app, /payload\.separationOfDuties = /, 'il salvataggio non manda la scelta');
  /* Un secondo amministratore è un account personale: cambia la **propria**
     password dal profilo, non quella dell'amministrazione. */
  assert.match(app, /function isInstallationAdmin\(\)/, 'manca la distinzione fra i due amministratori');
  assert.match(app, /if \(isInstallationAdmin\(\)\) \{ act\('adminAdminPass'\); return; \}/, 'il secondo amministratore finirebbe nella password sbagliata');
});
