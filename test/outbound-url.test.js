'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const outbound = require('../outbound.js');

test('l’assistente accetta solo HTTPS verso host AI esatti e consentiti', function () {
  assert.equal(outbound.isAllowedAiBaseUrl('https://api.openai.com/v1'), true);
  assert.equal(outbound.isAllowedAiBaseUrl('https://llm.example/v1', 'llm.example'), true);
  assert.equal(outbound.isAllowedAiBaseUrl('https://LLM.example/v1', 'llm.example'), true);
  assert.equal(outbound.isAllowedAiBaseUrl('https://llm.example.evil.test/v1', 'llm.example'), false);
  assert.equal(outbound.isAllowedAiBaseUrl('http://api.openai.com/v1'), false);
  assert.equal(outbound.isAllowedAiBaseUrl('https://127.0.0.1/v1', '127.0.0.1'), false);
  assert.equal(outbound.isAllowedAiBaseUrl('https://169.254.169.254/latest/meta-data', '169.254.169.254'), false);
  assert.equal(outbound.isAllowedAiBaseUrl('https://user:pass@api.openai.com/v1'), false);
  assert.equal(outbound.isAllowedAiBaseUrl('https://api.openai.com:8443/v1'), false);
});

test('il webhook accetta soltanto il dominio Slack esatto e HTTPS', function () {
  assert.equal(outbound.isAllowedSlackWebhookUrl('https://hooks.slack.com/services/T/B/X'), true);
  assert.equal(outbound.isAllowedSlackWebhookUrl('https://hooks.slack.com.evil.test/services/T/B/X'), false);
  assert.equal(outbound.isAllowedSlackWebhookUrl('http://hooks.slack.com/services/T/B/X'), false);
  assert.equal(outbound.isAllowedSlackWebhookUrl('https://hooks.slack.com:8443/services/T/B/X'), false);
  assert.equal(outbound.isAllowedSlackWebhookUrl('https://hooks.slack.com@127.0.0.1/services/T/B/X'), false);
});

test('safeFetch rifiuta destinazioni non autorizzate e non segue redirect', async function () {
  const requests = [];
  const fakeFetch = async function (url, options) {
    requests.push({ url: url, options: options });
    return { ok: true, status: 200 };
  };
  await assert.rejects(
    outbound.safeFetch('https://127.0.0.1/private', {}, ['api.openai.com'], fakeFetch),
    { code: 'OUTBOUND_URL_DENIED' }
  );
  assert.equal(requests.length, 0);
  await outbound.safeFetch('https://api.openai.com/v1', { redirect: 'follow' }, ['api.openai.com'], fakeFetch);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.redirect, 'error');
});


test('lo stato dice se il fornitore salvato è ancora ammesso', function () {
  const A = require('../ai.js');
  const aiRoutes = require('../routes/ai.js');
  const saved = process.env.FC_AI_ALLOWED_HOSTS;
  try {
    delete process.env.FC_AI_ALLOWED_HOSTS;
    const config = A.config({ AI_API_KEY: 'chiave-di-prova', AI_BASE_URL: 'https://llm.example/v1' });
    assert.equal(aiRoutes.statusFor('coach', config, null).endpointAllowed, false);
    process.env.FC_AI_ALLOWED_HOSTS = 'llm.example';
    assert.equal(aiRoutes.statusFor('coach', config, null).endpointAllowed, true);
  } finally {
    if (saved === undefined) delete process.env.FC_AI_ALLOWED_HOSTS;
    else process.env.FC_AI_ALLOWED_HOSTS = saved;
  }
});
