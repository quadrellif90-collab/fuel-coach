'use strict';

/* Finto Supabase per le prove HTTP che toccano l'archivio condiviso.
   Prelevato con `node --require test/fake-sb.js server.js`, sostituisce `fetch`
   nel processo del server e risponde a un host che non esiste
   (https://sb-fake.test) senza fare una sola chiamata di rete.

   Implementa soltanto ciò che il server chiede davvero all'archivio:
   - la riga dello stato (`rest/v1/fuel_state`),
   - lo storico delle copie (`rest/v1/fuel_state_history`),
   - lo Storage della copia giornaliera (`storage/v1/…`).
   Ogni percorso non previsto risponde 404 con il suo nome: se il server usasse
   una chiamata nuova, la prova lo dice invece di fingere che sia andata. */

const FAKE_ORIGIN = 'https://sb-fake.test';

const store = { state: null, history: [], historyNext: 1, objects: new Map() };

function bufferOf(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value && (value.buffer instanceof ArrayBuffer) && value.byteLength !== undefined) {
    return Buffer.from(value.buffer, value.byteOffset || 0, value.byteLength);
  }
  if (typeof value === 'string') return Buffer.from(value, 'utf8');
  if (value == null) return Buffer.alloc(0);
  return Buffer.from(JSON.stringify(value), 'utf8');
}

function reply(status, body, contentType) {
  const payload = bufferOf(body);
  return {
    ok: status >= 200 && status < 400,
    status: status,
    text: async function () { return payload.toString('utf8'); },
    json: async function () { return JSON.parse(payload.toString('utf8')); },
    arrayBuffer: async function () {
      return payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength);
    }
  };
}

function selected(row, select) {
  const fields = String(select || '').split(',').map(function (f) { return f.trim(); }).filter(Boolean);
  const out = {};
  if (!fields.length) return Object.assign({}, row);
  fields.forEach(function (field) { out[field] = row[field]; });
  return out;
}

function byCreatedDesc(a, b) { return a.created_at < b.created_at ? 1 : -1; }

async function route(target, options) {
  const u = new URL(target);
  const method = String((options && options.method) || 'GET').toUpperCase();
  const bodyText = function () {
    return bufferOf(options && options.body).toString('utf8');
  };
  const rows = function () {
    try { const parsed = JSON.parse(bodyText() || '[]'); return Array.isArray(parsed) ? parsed : []; }
    catch (e) { return []; }
  };
  const path = u.pathname;

  if (path === '/rest/v1/fuel_state') {
    if (method === 'GET') {
      return reply(200, store.state == null ? [] : [{ id: 1, data: store.state }]);
    }
    if (method === 'POST') {
      const first = rows()[0];
      if (!first || typeof first.data !== 'object') return reply(400, '{"error":"riga senza data"}');
      store.state = first.data;
      return reply(201, []);
    }
  }

  if (path === '/rest/v1/fuel_state_history') {
    if (method === 'POST') {
      const first = rows()[0];
      if (!first || !first.snapshot) return reply(400, '{"error":"riga senza snapshot"}');
      store.history.push({
        id: store.historyNext++,
        created_at: new Date().toISOString(),
        schema_version: first.schema_version == null ? null : Number(first.schema_version),
        label: first.label == null ? null : String(first.label),
        snapshot: first.snapshot
      });
      return reply(201, []);
    }
    if (method === 'GET') {
      let found = store.history.slice();
      const wantedId = u.searchParams.get('id');
      if (wantedId && wantedId.indexOf('eq.') === 0) {
        found = found.filter(function (row) { return String(row.id) === wantedId.slice(3); });
      }
      const cutoff = u.searchParams.get('created_at');
      if (cutoff && cutoff.indexOf('lt.') === 0) {
        found = found.filter(function (row) { return row.created_at < cutoff.slice(3); });
      }
      found.sort(byCreatedDesc);
      const offset = Number(u.searchParams.get('offset')) || 0;
      const limit = u.searchParams.get('limit');
      if (limit != null) found = found.slice(offset, offset + (Number(limit) || 0));
      else found = found.slice(offset);
      return reply(200, found.map(function (row) { return selected(row, u.searchParams.get('select')); }));
    }
    if (method === 'DELETE') {
      const wantedId = u.searchParams.get('id');
      const cutoff = u.searchParams.get('created_at');
      if (wantedId && wantedId.indexOf('in.(') === 0) {
        const ids = wantedId.slice(4, -1).split(',').map(function (v) { return v.trim(); });
        store.history = store.history.filter(function (row) { return ids.indexOf(String(row.id)) === -1; });
      }
      if (cutoff && cutoff.indexOf('lt.') === 0) {
        store.history = store.history.filter(function (row) { return !(row.created_at < cutoff.slice(3)); });
      }
      return reply(204);
    }
  }

  if (path === '/storage/v1/bucket') {
    /* Il bucket esiste già: il server legge il 409 come «c'è» e va avanti. */
    return reply(409, 'Duplicate', 'text/plain');
  }

  if (path === '/storage/v1/object/list/fuel-backups') {
    const objects = Array.from(store.objects.keys()).sort().map(function (name) {
      const buffer = store.objects.get(name);
      return { name: name, updated_at: new Date().toISOString(), metadata: { size: buffer.length } };
    });
    return reply(200, objects);
  }

  const objectMatch = /^\/storage\/v1\/object\/fuel-backups\/(.+)$/.exec(path);
  if (objectMatch) {
    const name = decodeURIComponent(objectMatch[1]);
    if (method === 'POST') {
      store.objects.set(name, Buffer.from(bufferOf(options && options.body)));
      return reply(200, JSON.stringify({ Key: name }));
    }
    if (method === 'GET') {
      const stored = store.objects.get(name);
      if (!stored) return reply(404, JSON.stringify({ error: 'not found' }));
      return reply(200, stored, 'application/gzip');
    }
  }

  if (path === '/storage/v1/object/fuel-backups' && method === 'DELETE') {
    const first = rows()[0] || {};
    const prefixes = Array.isArray(first.prefixes) ? first.prefixes : [];
    prefixes.forEach(function (name) { store.objects.delete(name); });
    return reply(204);
  }

  return reply(404, JSON.stringify({ error: 'percorso non previsto dal finto Supabase: ' + method + ' ' + path }));
}

const realFetch = typeof fetch === 'function' ? fetch : null;
if (!realFetch) throw new Error('il finto Supabase ha bisogno di fetch nativo');

global.fetch = function fakeFetch(target, options) {
  const url = String((target && target.url) || target);
  if (!/^https:\/\/sb-fake\.test(\/|$)/.test(url)) return realFetch(target, options);
  return route(url, options);
};
