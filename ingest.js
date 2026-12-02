'use strict';

/* Diario da servizi esterni (Health Auto Export, script personale, IFTTT): le voci
   arrivano da un'app che non conosce le regole di questo servizio, quindi si
   limitano e le voci non valide **si scartano** invece di far fallire tutto
   l'invio. Logica pura: qui si normalizza soltanto; chi scrive nell'archivio è il
   server, che salva e registra. Le voci scartate si contano, così chi manda sa
   quante ne sono passate.
   Limiti per invio: 200 voci di diario, 60 d'acqua, 50 attività. In archivio:
   2000 voci di diario e 800 d'acqua. */

const integrations = require('./integrations.js');

const CAPS = { entries: 200, water: 60, activities: 50 };
const MAX_ENTRIES = 2000;
const MAX_WATER = 800;

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function listed(value) {
  return Array.isArray(value) ? value : [];
}

/* Un valore 0 è valido (una grammatura, una quota), un valore assente no:
   `null` non diventa zero per comodità. */
function nullable(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function clean(body, options) {
  const opts = options && typeof options === 'object' ? options : {};
  const today = isDate(opts.today) ? String(opts.today) : '';
  const source = body && typeof body === 'object' ? body : {};

  const rawEntries = listed(source.entries);
  const entries = [];
  rawEntries.slice(0, CAPS.entries).forEach(function (entry) {
    if (!entry) return;
    const kcal = Number(entry.kcal);
    if (!Number.isFinite(kcal) || kcal < 0) return;
    entries.push({
      date: isDate(entry.date) ? String(entry.date) : today,
      meal: String(entry.meal || 'Pasto').slice(0, 40),
      foodName: String(entry.foodName || entry.name || 'Voce esterna').slice(0, 120),
      grams: nullable(entry.grams),
      kcal: Math.round(kcal),
      p: Math.round((Number(entry.p) || 0) * 10) / 10,
      c: Math.round((Number(entry.c) || 0) * 10) / 10,
      fat: Math.round((Number(entry.fat) || 0) * 10) / 10,
      source: String(entry.source || 'ingest').slice(0, 30)
    });
  });

  const rawWater = listed(source.water);
  const water = [];
  rawWater.slice(0, CAPS.water).forEach(function (row) {
    const amount = Number(row && row.amount);
    if (!Number.isFinite(amount) || amount <= 0) return;
    water.push({
      date: isDate(row && row.date) ? String(row.date) : today,
      amount: Math.round(amount),
      source: String((row && row.source) || 'ingest').slice(0, 30)
    });
  });

  const rawActivities = listed(source.activities);
  const activities = [];
  rawActivities.slice(0, CAPS.activities).forEach(function (row) {
    if (!row) return;
    const id = row.id != null ? String(row.id) : '';
    if (!id) return;
    activities.push(Object.assign({}, row, {
      id: id,
      source: String(row.source || 'ingest').slice(0, 30),
      sport: row.sport || integrations.normalizeSport(row.type || row.sport)
    }));
  });

  return {
    entries: entries,
    water: water,
    activities: activities,
    skipped: {
      entries: rawEntries.length - entries.length,
      water: rawWater.length - water.length,
      activities: rawActivities.length - activities.length
    }
  };
}

module.exports = { CAPS, MAX_ENTRIES, MAX_WATER, isDate, clean };
