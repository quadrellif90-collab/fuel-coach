'use strict';

/* Rotte dell'attrezzatura: bici, scarpe, parti che si consumano, registro
   degli interventi e associazione alle attività. L'atleta registra la propria
   attrezzatura; lo staff la legge. Il calcolo di uso e scadenze sta in
   equipment.js, condiviso con l'interfaccia. */

const crypto = require('crypto');
const equipmentBook = require('../equipment.js');

const CAPS = {
  equipment: 100,
  services: 200
};

function id(prefix) {
  return prefix + '_' + crypto.randomBytes(6).toString('hex');
}

function ensureCollections(athlete) {
  if (!Array.isArray(athlete.equipment)) athlete.equipment = [];
  if (!athlete.equipmentAssignments || typeof athlete.equipmentAssignments !== 'object' ||
      Array.isArray(athlete.equipmentAssignments)) {
    athlete.equipmentAssignments = {};
  }
}

/* Nella risposta e nell'archivio i campi vuoti non restano: solo chi ha
   davvero attrezzatura o associazioni li porta con sé. */
function cleanupCollections(athlete) {
  if (Array.isArray(athlete.equipment) && !athlete.equipment.length) delete athlete.equipment;
  if (athlete.equipmentAssignments && typeof athlete.equipmentAssignments === 'object' &&
      !Object.keys(athlete.equipmentAssignments).length) {
    delete athlete.equipmentAssignments;
  }
}

function parentError(athlete, equipment, selfId) {
  const parentId = String(equipment && equipment.parentId || '');
  if (!parentId) return '';
  if (selfId && parentId === String(selfId)) return 'una parte non può appartenere a se stessa';
  const parent = (Array.isArray(athlete.equipment) ? athlete.equipment : []).find(function (row) {
    return row && String(row.id) === parentId;
  });
  if (!parent) return 'la parte genitore non esiste';
  if (parent.kind === 'part') return 'una parte non può appartenere a un’altra parte';
  return '';
}

function responseFor(athlete, today, extra) {
  const items = Array.isArray(athlete.equipment) ? athlete.equipment : [];
  const assignments = athlete.equipmentAssignments && typeof athlete.equipmentAssignments === 'object' &&
    !Array.isArray(athlete.equipmentAssignments) ? athlete.equipmentAssignments : {};
  return Object.assign({
    ok: true,
    athleteId: athlete.id,
    equipment: items,
    assignments: assignments,
    summary: equipmentBook.summary(items, athlete.activities, assignments, today)
  }, extra || {});
}

async function handle(ctx) {
  const path = ctx.pathname;
  const method = ctx.req.method;

  if (path === '/api/equipment' && method === 'GET') {
    if (ctx.role !== 'atleta' && !ctx.isStaff) return ctx.json(ctx.res, 403, { error: 'accesso non consentito' });
    const wanted = String(ctx.params.get('athleteId') || '');
    let athlete = null;
    if (ctx.role === 'atleta') {
      if (wanted && wanted !== String(ctx.selfId || '')) {
        return ctx.json(ctx.res, 403, { error: 'puoi vedere solo la tua attrezzatura', code: 'equipment-own-athlete' });
      }
      athlete = ctx.athlete(ctx.selfId);
    } else {
      athlete = ctx.athlete(wanted);
    }
    if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });
    const items = Array.isArray(athlete.equipment) ? athlete.equipment : [];
    const assignments = athlete.equipmentAssignments && typeof athlete.equipmentAssignments === 'object' &&
      !Array.isArray(athlete.equipmentAssignments) ? athlete.equipmentAssignments : {};
    ctx.audit('equipment.read', athlete.id, { items: items.length });
    return ctx.json(ctx.res, 200, {
      ok: true,
      athleteId: athlete.id,
      today: ctx.today,
      equipment: items,
      assignments: assignments,
      summary: equipmentBook.summary(items, athlete.activities, assignments, ctx.today)
    });
  }

  const isEquipment = path === '/api/equipment';
  const isService = path === '/api/equipment/service';
  const isAssign = path === '/api/equipment/assign';
  if (!isEquipment && !isService && !isAssign) return false;

  /* L'attrezzatura è dell'atleta: la registra solo lui, per sé. Lo staff
     legge dalla GET; qui ogni scrittura è dell'atleta proprietario. */
  if (ctx.role !== 'atleta') {
    return ctx.json(ctx.res, 403, { error: 'l’attrezzatura la registra l’atleta', code: 'equipment-athlete-only' });
  }
  if (!ctx.ready) return ctx.json(ctx.res, 409, { error: 'archivio in caricamento, riprova tra poco' });
  const body = (await ctx.body(ctx.req)) || {};
  const wanted = String(body.athleteId || '');
  if (wanted && wanted !== String(ctx.selfId || '')) {
    return ctx.json(ctx.res, 403, { error: 'puoi gestire solo la tua attrezzatura', code: 'equipment-own-athlete' });
  }
  const athlete = ctx.athlete(ctx.selfId);
  if (!athlete) return ctx.json(ctx.res, 404, { error: 'atleta non trovato' });

  if (isEquipment && method === 'POST') {
    const cleaned = equipmentBook.cleanEquipment(body);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if ((Array.isArray(athlete.equipment) ? athlete.equipment : []).length >= CAPS.equipment) {
      return ctx.json(ctx.res, 400, { error: 'limite attrezzatura raggiunto' });
    }
    const invalidParent = parentError(athlete, cleaned.equipment, '');
    if (invalidParent) return ctx.json(ctx.res, 400, { error: invalidParent });
    ensureCollections(athlete);
    const item = Object.assign({ id: id('eq'), at: Date.now() }, cleaned.equipment, { services: [] });
    athlete.equipment.push(item);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('equipment.create', athlete.id, { itemId: item.id, kind: item.kind });
    return ctx.json(ctx.res, 200, responseFor(athlete, ctx.today, { item: item }));
  }

  if (isEquipment && (method === 'PUT' || method === 'PATCH')) {
    const items = Array.isArray(athlete.equipment) ? athlete.equipment : [];
    const item = items.find(function (row) { return row && String(row.id) === String(body.id || ''); });
    if (!item) return ctx.json(ctx.res, 404, { error: 'attrezzatura non trovata' });
    const cleaned = equipmentBook.cleanEquipment(Object.assign({}, item, body));
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    const invalidParent = parentError(athlete, cleaned.equipment, String(item.id));
    if (invalidParent) return ctx.json(ctx.res, 400, { error: invalidParent });
    Object.assign(item, cleaned.equipment, { updatedAt: Date.now() });
    if (cleaned.equipment.kind === 'part') {
      items.forEach(function (row) {
        if (row && row.parentId && String(row.parentId) === String(item.id)) row.parentId = '';
      });
    }
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('equipment.update', athlete.id, { itemId: item.id, kind: item.kind });
    return ctx.json(ctx.res, 200, responseFor(athlete, ctx.today, { item: item }));
  }

  if (isEquipment && method === 'DELETE') {
    const items = Array.isArray(athlete.equipment) ? athlete.equipment : [];
    const removeId = String(body.id || '');
    const index = items.findIndex(function (row) { return row && String(row.id) === removeId; });
    if (index < 0) return ctx.json(ctx.res, 404, { error: 'attrezzatura non trovata' });
    ensureCollections(athlete);
    athlete.equipment.splice(index, 1);
    athlete.equipment.forEach(function (row) {
      if (row && row.parentId && String(row.parentId) === removeId) row.parentId = '';
    });
    Object.keys(athlete.equipmentAssignments).forEach(function (activityId) {
      if (String(athlete.equipmentAssignments[activityId]) === removeId) delete athlete.equipmentAssignments[activityId];
    });
    cleanupCollections(athlete);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('equipment.delete', athlete.id, { itemId: removeId });
    return ctx.json(ctx.res, 200, responseFor(athlete, ctx.today));
  }

  if (isService && method === 'POST') {
    const items = Array.isArray(athlete.equipment) ? athlete.equipment : [];
    const item = items.find(function (row) {
      return row && String(row.id) === String(body.equipmentId || body.id || '');
    });
    if (!item) return ctx.json(ctx.res, 404, { error: 'attrezzatura non trovata' });
    const cleaned = equipmentBook.cleanService(body, ctx.today);
    if (cleaned.error) return ctx.json(ctx.res, 400, { error: cleaned.error });
    if (!Array.isArray(item.services)) item.services = [];
    if (item.services.length >= CAPS.services) return ctx.json(ctx.res, 400, { error: 'limite interventi raggiunto' });
    const service = Object.assign({ id: id('sv'), at: Date.now() }, cleaned.service);
    item.services.push(service);
    if (service.nextDue) item.dueDate = service.nextDue;
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('equipment.service', athlete.id, { itemId: item.id, nextDue: service.nextDue || '' });
    return ctx.json(ctx.res, 200, responseFor(athlete, ctx.today, { item: item, service: service }));
  }

  if (isAssign && method === 'POST') {
    const activityId = String(body.activityId || '');
    if (!activityId) return ctx.json(ctx.res, 400, { error: 'indica l’attività da associare' });
    const activity = (Array.isArray(athlete.activities) ? athlete.activities : []).find(function (row) {
      return row && String(row.id) === activityId;
    });
    if (!activity) return ctx.json(ctx.res, 404, { error: 'attività non trovata' });
    const equipmentId = body.equipmentId == null ? '' : String(body.equipmentId);
    const item = equipmentId ? (Array.isArray(athlete.equipment) ? athlete.equipment : []).find(function (row) {
      return row && String(row.id) === equipmentId;
    }) : null;
    if (equipmentId && !item) return ctx.json(ctx.res, 404, { error: 'attrezzatura non trovata' });
    ensureCollections(athlete);
    if (!equipmentId) delete athlete.equipmentAssignments[activityId];
    else athlete.equipmentAssignments[activityId] = equipmentId;
    cleanupCollections(athlete);
    ctx.state.updatedAt = Date.now();
    if (!(await ctx.save())) return ctx.json(ctx.res, 503, { error: 'salvataggio non riuscito' });
    ctx.audit('equipment.assign', athlete.id, { activityId: activityId, equipmentId: equipmentId || 'none' });
    return ctx.json(ctx.res, 200, responseFor(athlete, ctx.today, {
      activityId: activityId,
      equipmentId: equipmentId
    }));
  }

  return ctx.json(ctx.res, 405, { error: 'metodo non ammesso su questa rotta' });
}

module.exports = { handle: handle };
