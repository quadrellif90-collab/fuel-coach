'use strict';
/* La prova più ampia: i quattro ruoli — amministratore, coach, nutrizionista e
   atleta — uno per uno, sulle rotte vere e con un archivio vero.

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

const root = path.join(__dirname, '..');

test('HTTP: i quattro ruoli, uno per uno, con i loro permessi e i loro divieti', { timeout: 90000 }, async t => {
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, 'artifacts', 'roles-matrix-'));
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));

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
      try { if ((await fetch(base + '/healthz', { signal: AbortSignal.timeout(500) })).ok) return; } catch (_) { /* avvio */ }
      if (child.exitCode != null) throw new Error('server terminato durante l’avvio');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('server non pronto');
  }

  async function request(method, url, token, body) {
    const response = await fetch(base + url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fuel-coach',
        ...(token ? { Authorization: 'Bearer ' + token } : {})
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
  const coachMade = is('l’amministratore crea il coach', await request('POST', '/api/admin/staff', admin, {
    name: 'Coach QA', user: 'qa.coach.demo', role: 'coach'
  }), 200);
  const nutriMade = is('l’amministratore crea il nutrizionista', await request('POST', '/api/admin/staff', admin, {
    name: 'Nutrizionista QA', user: 'qa.nutri.demo', role: 'nutrizionista'
  }), 200);

  const coachSession = await login('qa.coach.demo', coachMade.password);
  const nutriSession = await login('qa.nutri.demo', nutriMade.password);
  const coach = coachSession.token;
  const nutri = nutriSession.token;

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
  for (const [who, session] of [['admin', null], ['coach', coachSession], ['nutrizionista', nutriSession], ['atleta', athleteSession]]) {
    if (!session) continue;
    assert.ok(Array.isArray(session.permissions) && session.permissions.length > 0, who + ': i permessi arrivano con la sessione');
  }
  /* Con la separazione accesa il coach non ha le scritture della nutrizione e
     il nutrizionista non ha quelle dell'allenamento: è l'elenco che il client
     usa per spegnere i comandi. */
  assert.ok(coachSession.permissions.indexOf('plans:write') < 0, 'al coach non resta la scrittura della nutrizione');
  assert.ok(coachSession.permissions.indexOf('athletes:write') >= 0, 'il coach scrive gli atleti');
  assert.ok(nutriSession.permissions.indexOf('plans:write') >= 0, 'il nutrizionista scrive la nutrizione');
  assert.ok(nutriSession.permissions.indexOf('athletes:write') < 0, 'il nutrizionista non scrive gli atleti');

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
  is('admin: backup', await request('GET', '/api/admin/backup', admin), 200);
  /* L'amministratore copre entrambi i ruoli: scrive la nutrizione e la salute. */
  is('admin: scrive la nutrizione', await request('PUT', '/api/state', admin, {
    collections: { schemes: { upsert: [{ item: { id: 's_qa_admin', name: 'Giorno QA admin', load: 'moderato', meals: [] } }], remove: [] } }
  }), 200);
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
  const appliedTemplate = is('coach: copia la settimana su un altro atleta', await request('POST', '/api/plan-templates/apply', coach, {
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
  is('nutrizionista: scrive un messaggio', await request('POST', '/api/messages', nutri, { athleteId, text: 'Colazione: 80 g di avena.' }), 200);
  is('nutrizionista: confini e baratti', await request('GET', '/api/coaching/allergens?athleteId=' + athleteId, nutri), 200);
  /* I divieti del nutrizionista: l'allenamento non è suo, nemmeno passando dagli
     eventi del calendario o da un modello di piano. */
  const nutriCalendar = await request('POST', '/api/calendar/events', nutri, {
    type: 'allenamento', athleteId, date: '2026-12-01', title: 'Seduta QA'
  });
  assert.equal(nutriCalendar.status, 403);
  assert.equal(nutriCalendar.body.code, 'training-role-required');
  const nutriApply = await request('POST', '/api/plan-templates/apply', nutri, { id: 'pt_inventato', athleteId });
  assert.equal(nutriApply.status, 403);
  assert.equal(nutriApply.body.code, 'training-role-required');
  for (const route of ['/api/admin/overview', '/api/admin/users', '/api/admin/system']) {
    assert.equal((await request('GET', route, nutri)).status, 403, 'il nutrizionista non entra in ' + route);
  }
  assert.equal((await request('POST', '/api/admin/staff', nutri, { name: 'X', user: 'qa.x.nutri', role: 'coach' })).status, 403);

  /* ---------------- atleta ---------------- */
  const athleteState = is('atleta: legge il proprio spazio', await request('GET', '/api/state', athlete), 200);
  assert.equal(athleteState.athletes.length, 1, 'l’atleta vede solo sé stesso');
  assert.equal(athleteState.athletes[0].id, athleteId);
  is('atleta: i propri dati di salute', await request('GET', '/api/health/summary?athleteId=' + athleteId, athlete), 200);
  const mine = is('atleta: legge i messaggi', await request('GET', '/api/messages', athlete), 200);
  assert.ok(mine.messages.length >= 2, 'vede quello del coach e quello del nutrizionista');
  assert.ok(mine.counterparts.length >= 2, 'sa a chi può rispondere');
  const toNutri = mine.counterparts.find(row => row.role === 'nutrizionista');
  is('atleta: risponde al nutrizionista', await request('POST', '/api/messages', athlete, {
    athleteId, text: 'Grazie, provo domani.', to: toNutri.id
  }), 200);
  /* Il check-in dell'atleta è un dato di salute: senza consenso il server lo
     rifiuta, e lo dice con un codice che il client sa aprire. */
  const checkin = await request('POST', '/api/checkin', athlete, { weight: 70, energy: 4 });
  assert.equal(checkin.status, 409);
  assert.equal(checkin.body.code, 'health-consent');
  /* I divieti dell'atleta. */
  assert.equal((await request('PUT', '/api/state', athlete, { collections: {} })).status, 403, 'l’atleta non riscrive l’archivio');
  assert.equal((await request('POST', '/api/code', athlete, { id: athleteId, regenerate: true })).status, 403, 'l’atleta non genera password ad altri');
  assert.equal((await request('POST', '/api/ai/key', athlete, { apiKey: key })).status, 403, 'l’atleta non ha una chiave AI');
  assert.equal((await request('POST', '/api/messages', athlete, { athleteId, text: 'x', to: 'st_inventato' })).status, 400, 'a un destinatario che non esiste non si scrive');
  for (const route of ['/api/admin/overview', '/api/admin/users']) {
    assert.equal((await request('GET', route, athlete)).status, 403, 'l’atleta non entra in ' + route);
  }

  /* ---------------- la separazione dei compiti, alla prova dei fatti -------
     Lo stesso salvataggio, dalle stesse due persone: la settimana di allenamento
     è del coach, e il nutrizionista non la cambia né a voci né con l'archivio
     intero. */
  const source = adminState.athletes[0];
  const schemeId = (adminState.schemes[0] || {}).id || 's_qa_nessuno';
  const changedWeek = (Array.isArray(source.week) ? source.week.slice(0, 7) : []).concat(['', '', '', '', '', '', '']).slice(0, 7);
  changedWeek[0] = changedWeek[0] === schemeId ? '' : schemeId;
  const item = Object.assign({}, source, { week: changedWeek });

  const nutriWeek = await request('PUT', '/api/state', nutri, {
    collections: { athletes: { upsert: [{ item }], remove: [] } }
  });
  assert.equal(nutriWeek.status, 403);
  assert.equal(nutriWeek.body.code, 'training-role-required');

  const whole = JSON.parse(fs.readFileSync(path.join(directory, 'state.json'), 'utf8'));
  whole.athletes = whole.athletes.map(row => row.id === athleteId ? Object.assign({}, row, { week: changedWeek }) : row);
  const nutriWhole = await request('PUT', '/api/state', nutri, whole);
  assert.equal(nutriWhole.status, 403, 'nemmeno l’archivio intero aggira la regola');
  assert.equal(nutriWhole.body.code, 'training-role-required');

  is('coach: la stessa settimana la scrive lui', await request('PUT', '/api/state', coach, {
    collections: { athletes: { upsert: [{ item }], remove: [] } }
  }), 200);

  /* Spenta dal pannello, ognuno torna a fare tutto: è il caso del pilota, dove
     una persona sola copre i due ruoli. */
  is('admin: spegne la separazione', await request('POST', '/api/admin/settings', admin, { separationOfDuties: false }), 200);
  const afterOff = (await login('qa.nutri.demo', nutriMade.password)).token;
  is('nutrizionista: spenta la separazione, applica il modello', await request('POST', '/api/plan-templates/apply', afterOff, { id: 'pt_inventato', athleteId }), 404);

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
});
