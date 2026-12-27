'use strict';
const crypto = require('crypto');
const C = require('../coaching');
const D = require('../diary.js');
const nutritionBook = require('../nutrition.js');
const sweatBook = require('../sweat.js');
const commsBook = require('../comms.js');
const access = require('../access');
const id = prefix => prefix + '_' + crypto.randomBytes(8).toString('hex');
const list = value => Array.isArray(value) ? value : [];

async function commit(ctx, athlete, changes) {
  changes = Object.assign({ fuelTrials: list(athlete.fuelTrials), sweatTests: list(athlete.sweatTests), sessionReviews: list(athlete.sessionReviews), planRequests: list(athlete.planRequests), planHistory: list(athlete.planHistory), planRevision: Number(athlete.planRevision) || 0, coachingIntro: athlete.coachingIntro || '' }, changes);
  const before = {};
  Object.keys(changes).forEach(key => { before[key] = athlete[key]; athlete[key] = changes[key]; });
  const previousTime = ctx.state.updatedAt;
  const at = Date.now();
  ctx.state.updatedAt = at;
  if (await ctx.save()) return true;
  Object.keys(changes).forEach(key => { if (athlete[key] === changes[key]) athlete[key] = before[key]; });
  if (ctx.state.updatedAt === at) ctx.state.updatedAt = previousTime;
  return false;
}
function publicSummary(ctx, a) {
  const currentPlan = C.planSnapshot(ctx.state, a);
  const history = list(a.planHistory);
  const last = history[history.length - 1];
  return { athleteId: a.id, fuelTrials: list(a.fuelTrials), sweatTests: list(a.sweatTests), sessionReviews: list(a.sessionReviews), planRequests: list(a.planRequests), planHistory: history, planRevision: Number(a.planRevision) || 0, coachingIntro: a.coachingIntro || '', weeklyCoachNotes: list(a.weeklyCoachNotes), coachMemory: C.memoryOf(a), confidence: C.confidence(a, ctx.today), readiness: C.readiness(ctx.state, a), currentPlan, hasUnrecordedChanges: !last || C.canonical(last.plan) !== C.canonical(currentPlan) };
}
async function handle(ctx) {
  if (!/^\/api\/coaching(?:\/|$)/.test(ctx.pathname)) return false;
  /* Il nutrizionista lavora qui dentro come il coach: gli allergeni, i commenti
     sui pasti, i baratti e il riepilogo sono suoi. Senza il suo ruolo in questo
     elenco il percorso rispondeva «accesso non consentito» alla persona che la
     nutrizione la decide. I divieti veri restano le guardie dei singoli rami
     (`canWriteNutrition` per gli allergeni, `canWriteTraining` per il resto). */
  if (!['atleta', 'coach', 'nutrizionista', 'nutricoach', 'admin'].includes(ctx.role)) return ctx.json(ctx.res, 403, { error: 'accesso non consentito' });
  const method = ctx.req.method;
  const body = method === 'GET' ? {} : (await ctx.body(ctx.req)) || {};
  /* Il riepilogo settimanale è dell'installazione, non di un atleta: si legge
     senza chiederne uno. Stava dopo il controllo dell'atleta e rispondeva
     «atleta non trovato» a chi premeva il pulsante nell'Inbox, che lo chiama
     senza `athleteId`. */
  if (ctx.pathname === '/api/coaching/digest' && method === 'GET') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'il riepilogo è del coach' });
    return ctx.json(ctx.res, 200, commsBook.weeklyDigest(ctx.state, { today: ctx.today }));
  }
  const requested = String(method === 'GET' ? ctx.params.get('athleteId') || '' : body.athleteId || '');
  if (ctx.role === 'atleta' && requested && requested !== ctx.selfId) return ctx.json(ctx.res, 403, { error: 'puoi accedere solo al tuo percorso' });
  const a = ctx.athlete(ctx.role === 'atleta' ? ctx.selfId : requested);
  if (!a) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
  if (ctx.pathname === '/api/coaching' && method === 'GET') return ctx.json(ctx.res, 200, publicSummary(ctx, a));
  if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio non pronto: riprova tra poco' });
  if (ctx.pathname === '/api/coaching/nutrition-revision' && method === 'POST') {
    if (!ctx.isStaff || !ctx.canWriteNutrition) return ctx.json(ctx.res, 403, { error: 'la revisione nutrizionale spetta al nutrizionista' });
    const before = list(ctx.state.nutritionReviews);
    const row = before.find(item => item.athleteId === a.id && item.date === body.date && item.date >= ctx.today);
    const result = nutritionBook.transitionReview(row, body, ctx.state.schemes, ctx.identity, Date.now());
    if (result.error) return ctx.json(ctx.res, 409, { error: result.error });
    const after = before.map(item => item === row ? result.row : item);
    const previousTime = ctx.state.updatedAt;
    const at = Date.now();
    ctx.state.nutritionReviews = after;
    ctx.state.updatedAt = at;
    if (!(await ctx.save())) {
      if (ctx.state.nutritionReviews === after) ctx.state.nutritionReviews = before;
      if (ctx.state.updatedAt === at) ctx.state.updatedAt = previousTime;
      return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: riprova' });
    }
    ctx.audit('coaching.nutrition-revision-' + body.action, a.id, { date: row.date });
    return ctx.json(ctx.res, 200, { ok: true, review: result.row });
  }
  let changes, action, message;
  if (ctx.pathname === '/api/coaching/fuel' && method === 'POST') {
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'la prova viene registrata dall’atleta' });
    const cleaned = C.cleanFuel(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (list(a.fuelTrials).length >= 200) return ctx.json(ctx.res, 409, { error: 'raggiunte 200 prove: elimina una registrazione precedente' });
    changes = { fuelTrials: list(a.fuelTrials).concat(Object.assign({ id: id('fuel'), createdAt: Date.now() }, cleaned.value)) };
    action = 'coaching.fuel-create';
  } else if (ctx.pathname === '/api/coaching/fuel' && method === 'DELETE') {
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'solo l’atleta elimina le proprie prove' });
    if (!list(a.fuelTrials).some(row => row.id === body.id)) return ctx.json(ctx.res, 404, { error: 'prova non trovata' });
    changes = { fuelTrials: list(a.fuelTrials).filter(row => row.id !== body.id) }; action = 'coaching.fuel-delete';
  } else if (ctx.pathname === '/api/coaching/requests' && method === 'POST') {
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'la richiesta viene inviata dall’atleta' });
    const cleaned = C.cleanRequest(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (list(a.planRequests).some(row => row.status === 'open' && row.date === cleaned.value.date && row.reason === cleaned.value.reason)) return ctx.json(ctx.res, 409, { error: 'hai già una richiesta aperta per questo motivo e giorno' });
    if (list(a.planRequests).length >= 200) return ctx.json(ctx.res, 409, { error: 'limite richieste raggiunto: contatta il coach nei Messaggi' });
    changes = { planRequests: list(a.planRequests).concat(Object.assign({ id: id('req'), status: 'open', createdAt: Date.now() }, cleaned.value)) };
    action = 'coaching.request-create'; message = { to: 'coach', text: 'Richiesta di adattamento del piano per il ' + cleaned.value.date };
  } else if (ctx.pathname === '/api/coaching/requests' && method === 'PATCH') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach risponde alle richieste' });
    const request = list(a.planRequests).find(row => row.id === body.id);
    if (!request) return ctx.json(ctx.res, 404, { error: 'richiesta non trovata' });
    /* Anche una richiesta presa in carico aspetta una risposta: la presa in
       carico dice chi la sta guardando, non che sia stata gestita. Le righe
       scritte dalle versioni 4.35–4.44 hanno `status: 'taken'` e restano
       rispondibili. */
    if (request.status !== 'open' && request.status !== 'taken') return ctx.json(ctx.res, 409, { error: 'richiesta già gestita: ricarica il percorso' });
    const reply = String(body.reply || '').trim().slice(0, 1000);
    if (!reply) return ctx.json(ctx.res, 400, { error: 'scrivi la risposta per l’atleta' });
    changes = { planRequests: list(a.planRequests).map(row => row.id === body.id ? Object.assign({}, row, { status: 'resolved', reply, resolvedAt: Date.now() }) : row) };
    action = 'coaching.request-resolve'; message = { to: a.id, text: 'Il coach ha risposto alla richiesta sul piano del ' + request.date };
  } else if (ctx.pathname === '/api/coaching/plan-versions' && method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach registra le versioni del piano' });
    const reason = String(body.reason || '').trim().slice(0, 1000);
    if (!reason) return ctx.json(ctx.res, 400, { error: 'spiega cosa cambia e perché' });
    const plan = C.planSnapshot(ctx.state, a);
    if (!plan.week.some(Boolean)) return ctx.json(ctx.res, 400, { error: 'assegna almeno un giorno del piano prima di registrarlo' });
    if (!body.plan || C.canonical(body.plan) !== C.canonical(plan)) return ctx.json(ctx.res, 409, { error: 'il piano è cambiato o non è ancora salvato: attendi il salvataggio e ricarica il percorso' });
    const previous = list(a.planHistory);
    if (previous.length && C.canonical(previous[previous.length - 1].plan) === C.canonical(plan)) return ctx.json(ctx.res, 409, { error: 'questa versione del piano è già registrata' });
    const version = Math.max(Number(a.planRevision) || 0, ...previous.map(row => Number(row.version) || 0)) + 1;
    changes = { planRevision: version, planHistory: previous.concat({ id: id('plan'), version, reason, createdAt: Date.now(), plan }).slice(-20) };
    action = 'coaching.plan-version'; message = { to: a.id, text: 'Il coach ha registrato la versione ' + version + ' del tuo piano' };
  } else if (ctx.pathname === '/api/coaching/intro' && method === 'POST') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'solo il coach modifica le istruzioni' });
    changes = { coachingIntro: String(body.text || '').trim().slice(0, 1000) }; action = 'coaching.intro';
  } else if (ctx.pathname === '/api/coaching/week-note' && method === 'POST') {
    /* Nota settimanale del coach: una per settimana (lunedì–domenica), in sola
       lettura per l'atleta nella schermata Settimana. Vuota toglie la nota e
       non tocca piano, diario o check-in. */
    if (!access.canWeeklyDecision(ctx.role)) return ctx.json(ctx.res, 403, { error: 'la nota settimanale spetta al coach', code: 'weekly-note-coach-required' });
    const cleaned = C.cleanWeekNote(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const others = list(a.weeklyCoachNotes).filter(row => row && row.week !== cleaned.value.week);
    changes = {
      weeklyCoachNotes: cleaned.value.text
        ? others.concat({ week: cleaned.value.week, text: cleaned.value.text, by: ctx.identity, at: Date.now() }).sort((x, y) => String(x.week).localeCompare(String(y.week)))
        : others
    };
    action = cleaned.value.text ? 'coaching.week-note' : 'coaching.week-note.delete';
  } else if (ctx.pathname === '/api/coaching/review' && method === 'POST') {
    /* Come è andata la seduta: lo registra l'atleta, perché è il suo sforzo
       percepito; il coach lo legge accanto ai file caricati. */
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'lo sforzo percepito lo registra l’atleta' });
    const cleaned = C.cleanReview(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (list(a.sessionReviews).length >= 500) return ctx.json(ctx.res, 409, { error: 'raggiunte 500 sedute registrate: elimina una registrazione precedente' });
    changes = { sessionReviews: list(a.sessionReviews).concat(Object.assign({ id: id('rev'), createdAt: Date.now() }, cleaned.value)) };
    action = 'coaching.review';
  } else if (ctx.pathname === '/api/coaching/queue' && method === 'GET') {
    /* Coda unica: richieste aperte e messaggi non letti, con chi ci sta
       lavorando. Solo lo staff la legge, e non è una pagella dell'atleta. */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'la coda è del coach' });
    const who = ctx.athlete(String(ctx.params.get('athleteId') || ''));
    if (!who) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    return ctx.json(ctx.res, 200, C.inboxQueue(who, { includeClosed: String(ctx.params.get('closed') || '') === '1' }));
  } else if (ctx.pathname === '/api/coaching/queue/take' && method === 'POST') {
    /* Presa in carico: il primo che prende una richiesta la tiene, il secondo
       lo legge invece di sovrascrivere il primo. */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'la coda è del coach' });
    const taken = C.takeRequest(a, body.id, { by: ctx.identity, at: Date.now() });
    if (taken.error) return ctx.json(ctx.res, 409, { error: taken.error });
    changes = { planRequests: taken.requests };
    action = 'coaching.queue-take';
    message = { to: a.id, text: 'Il coach ha preso in carico la tua richiesta: la sta guardando' };
  } else if (ctx.pathname === '/api/coaching/sweat' && method === 'POST') {
    /* Test del sudore: lo registra l'atleta (peso prima e dopo, liquidi, durata)
       e il coach legge il tasso che ne segue. Il sodio non si stima: senza un
       test con cerotto non si conosce la concentrazione. Logica pura in sweat.js. */
    if (ctx.role !== 'atleta') return ctx.json(ctx.res, 403, { error: 'il test del sudore lo registra l’atleta' });
    const found = sweatBook.calc(body);
    if (found.error) return ctx.json(ctx.res, 400, { error: found.error });
    if (list(a.sweatTests).length >= 100) return ctx.json(ctx.res, 409, { error: 'raggiunti 100 test: eliminane uno precedente' });
    changes = {
      sweatTests: list(a.sweatTests).concat(Object.assign({
        id: id('sw'),
        date: ctx.today,
        createdAt: Date.now()
      }, found)).slice(-100)
    };
    action = 'coaching.sweat';
  } else if (ctx.pathname === '/api/coaching/meal-note' && method === 'POST') {
    /* Commento su un singolo pasto: resta attaccato a quella voce, così
       l'atleta lo legge nel giorno in cui ha mangiato. Nota vuota = toglierlo. */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'il commento sul pasto è del coach' });
    const changed = D.attachCoachNote(list(a.foodLog), {
      id: String(body.id || ''),
      note: String(body.note == null ? '' : body.note),
      by: ctx.identity,
      at: Date.now()
    });
    if (changed.error) return ctx.json(ctx.res, 404, { error: changed.error });
    changes = { foodLog: changed.entries }; action = 'coaching.meal-note';
  } else if (ctx.pathname === '/api/coaching/allergens' && method === 'GET') {
    /* Allergeni e conflitti negli schemi della settimana effettiva: si dice
       anche quali alimenti non dichiarano niente, perché quelli vanno
       controllati sull'etichetta e non sono «sicuri». */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'gli allergeni li gestisce lo staff' });
    const who = ctx.athlete(String(ctx.params.get('athleteId') || ''));
    if (!who) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    const week = nutritionBook.effectiveWeek(who, ctx.state.schemes, ctx.state.nutritionPresets);
    const seen = {};
    const rows = [];
    const unknown = [];
    week.forEach(function (schemeId) {
      const scheme = list(ctx.state.schemes).find(row => row && row.id === schemeId);
      if (!scheme || seen[scheme.id]) return;
      seen[scheme.id] = true;
      const found = nutritionBook.allergenConflicts(scheme, ctx.state.foods, who.allergens);
      found.rows.forEach(function (row) {
        rows.push(Object.assign({ scheme: String(scheme.name || scheme.id) }, row));
      });
      found.unknown.forEach(function (name) { if (unknown.indexOf(name) < 0) unknown.push(name); });
    });
    return ctx.json(ctx.res, 200, {
      athleteId: who.id,
      allergens: nutritionBook.normalizeAllergens(who.allergens),
      available: nutritionBook.ALLERGENS,
      conflicts: { rows: rows.slice(0, 40), unknown: unknown.slice(0, 40) }
    });
  } else if (ctx.pathname === '/api/coaching/allergens' && method === 'POST') {
    if (!ctx.canWriteNutrition) return ctx.json(ctx.res, 403, { error: 'gli allergeni li decide il nutrizionista', code: 'nutrition-role-required' });
    changes = { allergens: nutritionBook.normalizeAllergens(body.allergens) };
    action = 'coaching.allergens';
  } else if (ctx.pathname === '/api/coaching/coach-memory' && method === 'POST') {
    /* Memoria del coach per atleta: preferenze, vincoli, alimenti da evitare,
       infortuni e decisioni passate. La scrive solo lo staff; l'atleta non la
       modifica. Serve solo alle proposte AI e non tocca piano, diario o
       check-in. Testi vuoti = memoria cancellata. */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'la memoria del coach la modifica lo staff', code: 'coach-memory-staff-only' });
    const cleaned = C.cleanCoachMemory(body);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const hasAny = C.MEMORY_FIELDS.some(function (field) { return !!cleaned.value[field.key]; });
    changes = { coachMemory: Object.assign({}, cleaned.value, { updatedAt: Date.now(), updatedBy: ctx.identity }) };
    action = hasAny ? 'coaching.coach-memory' : 'coaching.coach-memory.delete';
  } else if (ctx.pathname === '/api/coaching/coach-memory' && method === 'DELETE') {
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'la memoria del coach la modifica lo staff', code: 'coach-memory-staff-only' });
    changes = { coachMemory: Object.assign({}, C.cleanCoachMemory({}).value, { updatedAt: Date.now(), updatedBy: ctx.identity }) };
    action = 'coaching.coach-memory.delete';
  } else if (ctx.pathname === '/api/coaching/equivalents' && method === 'POST') {
    /* Baratto alimentare: la stessa energia con un altro alimento. Sta nel
       server perché la regola è una sola, provata da `test/equivalents.test.js`. */
    if (!ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'il baratto alimentare è dello staff' });
    const food = list(ctx.state.foods).find(row => row && row.id === String(body.foodId || ''));
    if (!food) return ctx.json(ctx.res, 404, { error: 'alimento non trovato' });
    const found = nutritionBook.equivalents(food, ctx.state.foods, {
      grams: Number(body.grams) || 100,
      sameCategory: body.sameCategory !== false,
      limit: 8
    });
    if (found.error) return ctx.json(ctx.res, 400, { error: found.error });
    return ctx.json(ctx.res, 200, found);
  } else return ctx.json(ctx.res, 405, { error: 'operazione non consentita' });
  const notice = message ? ctx.notify(message.to, message.text, { kind: 'coaching', athleteId: a.id }) : null;
  if (!(await commit(ctx, a, changes))) {
    if (notice) ctx.state.notifications = list(ctx.state.notifications).filter(row => row.id !== notice.id);
    return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito: nessuna modifica applicata, riprova' });
  }
  ctx.audit(action, a.id, {});
  return ctx.json(ctx.res, 200, Object.assign({ ok: true }, publicSummary(ctx, a)));
}
module.exports = { handle, commit, publicSummary };
