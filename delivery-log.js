'use strict';

/* Registro delle consegne delle notifiche: conserva solo data, canale, esito,
   motivo dell'errore e un identificativo breve del destinatario. Non contiene
   il testo del messaggio né dati di salute. Logica pura: nessuna rete né
   accesso all'archivio fuori dall'oggetto passato. */

const crypto = require('crypto');

const CHANNELS = Object.freeze([
  { key: 'email', label: 'Email' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'web_push', label: 'Web Push' }
]);
const CHANNEL_KEYS = CHANNELS.map(function (row) { return row.key; });
const OUTCOMES = Object.freeze([
  { key: 'all', label: 'Tutti gli esiti' },
  { key: 'ok', label: 'Riuscite' },
  { key: 'failed', label: 'Non riuscite' }
]);
const OUTCOME_KEYS = OUTCOMES.map(function (row) { return row.key; });
const MAX_STORED = 300;
const MAX_VISIBLE = 100;
const MAX_ERROR = 200;
const MAX_RECIPIENT = 60;

function channelKey(value) {
  const key = String(value == null ? '' : value).trim();
  return CHANNEL_KEYS.indexOf(key) >= 0 ? key : '';
}

function channelLabel(key) {
  const found = CHANNELS.find(function (row) { return row.key === key; });
  return found ? found.label : String(key || '');
}

function outcomeLabel(ok) {
  return ok ? 'Riuscita' : 'Non riuscita';
}

function shortId(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '—';
  if (text.length <= 8) return text;
  return text.slice(0, 4) + '…' + text.slice(-2);
}

function maskEmail(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '—';
  const at = text.lastIndexOf('@');
  if (at < 1) return shortId(text);
  const local = text.slice(0, at);
  const domain = text.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const suffix = dot > 0 ? domain.slice(dot) : '';
  return local.charAt(0) + '***@' + (domain.charAt(0) || '*') + '***' + suffix;
}

function maskPhone(value) {
  const digits = String(value == null ? '' : value).replace(/[^\d]/g, '');
  if (!digits) return '—';
  return digits.length > 4 ? '…' + digits.slice(-4) : digits;
}

function maskChat(value) {
  const digits = String(value == null ? '' : value).replace(/[^\d-]/g, '');
  if (!digits) return '—';
  return 'chat ' + (digits.length > 4 ? '…' + digits.slice(-4) : digits);
}

/* Identificativo breve e non completo del destinatario: email mascherata,
   ultime cifre del numero o della chat, identificativo corto per il push. */
function recipientLabel(channel, source) {
  const src = source && typeof source === 'object' && !Array.isArray(source) ? source : {};
  if (channel === 'email') return maskEmail(src.email);
  if (channel === 'telegram') return maskChat(src.telegramChatId);
  if (channel === 'whatsapp') return maskPhone(src.whatsapp);
  if (channel === 'web_push') return shortId(src.target != null ? src.target : src.id);
  return '—';
}

function cleanError(value) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_ERROR);
}

function cleanRecipient(value) {
  const text = String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_RECIPIENT);
  return text || '—';
}

function normalizeEntry(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const channel = channelKey(raw.channel);
  if (!channel) return null;
  if (typeof raw.ok !== 'boolean') return null;
  const at = Number(raw.at) > 0 ? Math.floor(Number(raw.at)) : Date.now();
  const id = String(raw.id == null ? '' : raw.id).trim().slice(0, 40) || ('dl_' + crypto.randomBytes(4).toString('hex'));
  return {
    id: id,
    at: at,
    channel: channel,
    ok: raw.ok,
    error: raw.ok ? '' : cleanError(raw.error),
    recipient: cleanRecipient(raw.recipient)
  };
}

function ensureLog(state) {
  if (!state || typeof state !== 'object') return [];
  if (!Array.isArray(state.deliveryLog)) state.deliveryLog = [];
  return state.deliveryLog;
}

function normalizeLog(raw) {
  return (Array.isArray(raw) ? raw : []).map(normalizeEntry).filter(Boolean).slice(-MAX_STORED);
}

function append(state, raw) {
  if (!state || typeof state !== 'object') return null;
  const entry = normalizeEntry(raw);
  if (!entry) return null;
  const list = ensureLog(state);
  list.push(entry);
  if (list.length > MAX_STORED) state.deliveryLog = list.slice(-MAX_STORED);
  return entry;
}

function parseFilters(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const channel = String(source.channel == null ? 'all' : source.channel).trim() || 'all';
  const outcome = String(source.outcome == null ? 'all' : source.outcome).trim() || 'all';
  if (channel !== 'all' && CHANNEL_KEYS.indexOf(channel) < 0) return { error: 'canale non valido' };
  if (OUTCOME_KEYS.indexOf(outcome) < 0) return { error: 'esito non valido' };
  return { channel: channel, outcome: outcome };
}

function filterEntries(entries, raw) {
  const parsed = parseFilters(raw);
  const filters = parsed.error ? { channel: 'all', outcome: 'all' } : parsed;
  return (Array.isArray(entries) ? entries : []).map(normalizeEntry).filter(Boolean).filter(function (row) {
    if (filters.channel !== 'all' && row.channel !== filters.channel) return false;
    if (filters.outcome === 'ok' && !row.ok) return false;
    if (filters.outcome === 'failed' && row.ok) return false;
    return true;
  });
}

function publicEntry(row) {
  const entry = normalizeEntry(row);
  if (!entry) return null;
  return {
    id: entry.id,
    at: entry.at,
    channel: entry.channel,
    channelLabel: channelLabel(entry.channel),
    ok: entry.ok,
    outcome: entry.ok ? 'ok' : 'failed',
    outcomeLabel: outcomeLabel(entry.ok),
    error: entry.error,
    recipient: entry.recipient
  };
}

/* Lettura per il pannello: nessuna modifica all'archivio, filtro per canale
   ed esito, più recenti in cima, al massimo MAX_VISIBLE righe. */
function listForClient(rawLog, query) {
  const parsed = parseFilters(query);
  if (parsed.error) return { error: parsed.error };
  const all = normalizeLog(rawLog);
  const matched = filterEntries(all, parsed).sort(function (a, b) {
    return Number(b.at || 0) - Number(a.at || 0);
  });
  const entries = matched.slice(0, MAX_VISIBLE).map(publicEntry).filter(Boolean);
  return {
    ok: true,
    entries: entries,
    total: all.length,
    matched: matched.length,
    shown: entries.length,
    filters: { channel: parsed.channel, outcome: parsed.outcome },
    channels: CHANNELS.map(function (row) { return { key: row.key, label: row.label }; }),
    outcomes: OUTCOMES.map(function (row) { return { key: row.key, label: row.label }; }),
    empty: entries.length === 0
  };
}

module.exports = {
  CHANNELS: CHANNELS,
  CHANNEL_KEYS: CHANNEL_KEYS,
  OUTCOMES: OUTCOMES,
  MAX_STORED: MAX_STORED,
  MAX_VISIBLE: MAX_VISIBLE,
  channelKey: channelKey,
  channelLabel: channelLabel,
  outcomeLabel: outcomeLabel,
  recipientLabel: recipientLabel,
  cleanError: cleanError,
  normalizeEntry: normalizeEntry,
  normalizeLog: normalizeLog,
  append: append,
  parseFilters: parseFilters,
  filterEntries: filterEntries,
  publicEntry: publicEntry,
  listForClient: listForClient
};
