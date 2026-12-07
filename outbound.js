'use strict';

/* Server-side destinations must be HTTPS and match an exact host allowlist.
   Custom AI providers are opt-in through FC_AI_ALLOWED_HOSTS. */
const net = require('node:net');

const AI_HOSTS = [
  'api.openai.com',
  'api.groq.com',
  'openrouter.ai',
  'api.deepseek.com',
  'api.together.xyz',
  'api.mistral.ai',
  'api.fireworks.ai',
  'api.cerebras.ai'
];
const SLACK_HOSTS = ['hooks.slack.com'];

function hostList(extra) {
  const values = AI_HOSTS.concat(String(extra || '').split(','));
  return Array.from(new Set(values.map(function (host) {
    return String(host || '').trim().toLowerCase();
  }).filter(function (host) {
    return /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) && net.isIP(host) === 0;
  })));
}

function allowedHttpsUrl(raw, hosts) {
  let url;
  try { url = new URL(String(raw || '')); } catch (e) { return null; }
  const hostname = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash) return null;
  if (net.isIP(hostname.replace(/^\[|\]$/g, '')) !== 0) return null;
  if (!Array.isArray(hosts) || hosts.indexOf(hostname) < 0) return null;
  return url;
}

function isAllowedAiBaseUrl(raw, extraHosts) {
  return !!allowedHttpsUrl(raw, hostList(extraHosts));
}

function isAllowedSlackWebhookUrl(raw) {
  const url = allowedHttpsUrl(raw, SLACK_HOSTS);
  return !!url && url.pathname.startsWith('/services/') && url.pathname.length <= 512;
}

async function safeFetch(raw, options, hosts, fetcher) {
  if (!allowedHttpsUrl(raw, hosts)) {
    const error = new Error('destinazione non autorizzata');
    error.code = 'OUTBOUND_URL_DENIED';
    throw error;
  }
  const send = typeof fetcher === 'function' ? fetcher : fetch;
  return send(raw, Object.assign({}, options || {}, { redirect: 'error' }));
}

module.exports = {
  AI_HOSTS: AI_HOSTS.slice(),
  SLACK_HOSTS: SLACK_HOSTS.slice(),
  hostList,
  isAllowedAiBaseUrl,
  isAllowedSlackWebhookUrl,
  safeFetch
};
