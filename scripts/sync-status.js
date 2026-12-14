'use strict';

const { execFileSync } = require('node:child_process');

const repo = 'https://github.com/quadrellif90-collab/fuel-coach';
const renderService = 'srv-dc277jmk1f9s73cbot80';
const supabaseProject = 'yfevncleekmwuxxfvjja';
const live = 'https://fuel-coach.onrender.com/healthz';

function git(...args) {
  return execFileSync('git', args, {
    encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  }).trim();
}

function describeGit() {
  const origin = git('remote', 'get-url', 'origin');
  if (origin !== repo && origin !== repo + '.git') {
    return { stato: 'origin diverso da Fuel Coach' };
  }
  const branch = git('branch', '--show-current');
  const localSha = git('rev-parse', 'HEAD');
  const clean = git('status', '--porcelain=v1', '--untracked-files=all') === '';
  try {
    const remoteSha = git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s/)[0];
    return { branch, localSha, remoteSha, clean, allineatoAlMain: localSha === remoteSha };
  } catch {
    return { branch, localSha, clean, stato: 'GitHub non verificabile in questa sessione' };
  }
}

async function readJson(url, key, required = false) {
  if (!key && required) return { stato: 'accesso di lettura non configurato' };
  const response = await fetch(url, {
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
    headers: key ? { Authorization: 'Bearer ' + key, Accept: 'application/json' } : { Accept: 'application/json' }
  });
  if (!response.ok) return { stato: 'HTTP ' + response.status };
  return response.json();
}

async function report() {
  const probes = {
    github: () => describeGit(),
    produzione: async () => {
      const result = await readJson(live);
      return result.stato ? result : { versione: result.version, pronta: result.ready === true };
    },
    render: async () => {
      const list = await readJson('https://api.render.com/v1/services/' + renderService + '/deploys?limit=5', process.env.RENDER_API_KEY, true);
      if (!Array.isArray(list)) return list;
      const current = list.map(row => row.deploy).find(deploy => deploy && deploy.status === 'live');
      return current ? { commitLive: current.commit && current.commit.id, stato: current.status } : { stato: 'commit live non trovato nella pagina' };
    },
    supabase: async () => {
      const result = await readJson('https://api.supabase.com/v1/projects/' + supabaseProject, process.env.SUPABASE_ACCESS_TOKEN, true);
      return { stato: result.stato || result.status || 'metadati non disponibili', regione: result.region };
    },
    resend: async () => {
      const result = await readJson('https://api.resend.com/domains', process.env.RESEND_API_KEY, true);
      return Array.isArray(result.data)
        ? { domini: result.data.length, verificati: result.data.filter(domain => domain.status === 'verified').length }
        : { stato: result.stato || 'metadati non disponibili' };
    }
  };
  const entries = await Promise.all(Object.entries(probes).map(async ([name, probe]) => {
    try { return [name, await probe()]; }
    catch { return [name, { stato: 'verifica non riuscita' }]; }
  }));
  const result = Object.fromEntries(entries);
  if (result.github.remoteSha && result.render.commitLive) {
    result.render.allineatoAlMain = result.github.remoteSha === result.render.commitLive;
  }
  console.log(JSON.stringify(result, null, 2));
}

void report();
