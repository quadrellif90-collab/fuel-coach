'use strict';

/* Ciò che nessuno usa non resta nel sito. Il controllo legge i sorgenti e
   l'inventario dell'interfaccia e ferma la build quando trova:
   - un modulo JavaScript che nessun file carica o richiede;
   - una classe o un id del foglio di stile che nessuna vista nomina;
   - un token dei colori che il foglio non usa;
   - una funzione dichiarata che nessuno chiama;
   - un residuo del tema sparito (`data-theme`, `fc_theme`, `data-workspace`,
     `fc_workspace`).

   Logica pura: `analyze` lavora su una mappa di testi, senza leggere il disco
   né eseguire il server. Il controllo sul repository sta in `check`. */

const fs = require('node:fs');
const path = require('node:path');

const STYLE = 'app.css';
const HTML = 'index.html';
const THEME = 'theme.js';
const SKIP_DIRS = new Set(['.git', 'node_modules', 'artifacts', 'data', 'Docs', 'audit', 'supabase', 'ops', 'test', 'scripts', '.github', 'coverage']);

/* Le fonti dell'interfaccia: il foglio, la pagina, i moduli del browser e il
   server. I testi delle prove e dei registri non contano come uso: una voce
   resta viva solo se la usa il sito. */
function runtimeSources(files) {
  const out = {};
  Object.keys(files || {}).sort().forEach(function (name) {
    if (name.indexOf('/') >= 0) {
      if (!/^routes\/[^/]+\.js$/.test(name)) return;
    } else if (!(name === HTML || /^[A-Za-z0-9_-]+\.js$/.test(name))) return;
    out[name] = files[name];
  });
  return out;
}

function stripCssComments(css) {
  return String(css || '').replace(/\/\*[\s\S]*?\*\//g, function (block) {
    return block.replace(/[^\n]/g, ' ');
  });
}

function stripQuoted(text) {
  return String(text || '').replace(/'[^']*'|"[^"]*"/g, '""');
}

function splitSelectorList(prelude) {
  const out = [];
  let buf = '';
  let round = 0, square = 0, quote = '';
  for (let i = 0; i < prelude.length; i += 1) {
    const ch = prelude[i];
    if (quote) {
      buf += ch;
      if (ch === quote && prelude[i - 1] !== '\\') quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; continue; }
    if (ch === '(') round += 1;
    else if (ch === ')') round = Math.max(0, round - 1);
    else if (ch === '[') square += 1;
    else if (ch === ']') square = Math.max(0, square - 1);
    if (ch === ',' && round === 0 && square === 0) {
      if (buf.trim()) out.push(buf.trim());
      buf = '';
      continue;
    }
    buf += ch;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/* Ogni selettore del foglio, con le classi e gli id che nomina. Le regole
   dentro @media e @supports seguono la stessa lettura; @keyframes si salta. */
function parseCssSelectors(cssText) {
  const css = stripCssComments(cssText);
  const out = [];
  let i = 0, buf = '', bufStart = 0, line = 1;
  function countLines(from, to) {
    for (let k = from; k < to; k += 1) if (css[k] === '\n') line += 1;
  }
  while (i < css.length) {
    const ch = css[i];
    if (ch === '{') {
      const prelude = buf.trim();
      const selectorIndex = buf.indexOf(prelude);
      const absolute = bufStart + (selectorIndex >= 0 ? selectorIndex : 0);
      countLines(bufStart, absolute);
      const atLine = line;
      countLines(absolute, i);
      buf = '';
      bufStart = i + 1;
      if (!prelude) { i += 1; continue; }
      if (prelude.charAt(0) === '@') {
        if (/^@(?:media|supports|container|layer|document)\b/.test(prelude)) {
          i += 1;
          continue;
        }
        let depth = 1;
        i += 1;
        while (i < css.length && depth > 0) {
          if (css[i] === '{') depth += 1;
          else if (css[i] === '}') depth -= 1;
          i += 1;
        }
        buf = '';
        bufStart = i;
        continue;
      }
      const cleanPrelude = stripQuoted(prelude);
      splitSelectorList(prelude).forEach(function (selector) {
        const text = stripQuoted(selector);
        const classes = [];
        const ids = [];
        let m;
        const classRe = /\.(-?[_a-zA-Z][\w-]*)/g;
        while ((m = classRe.exec(text))) {
          if (classes.indexOf(m[1]) < 0) classes.push(m[1]);
        }
        const idRe = /#(-?[_a-zA-Z][\w-]*)/g;
        while ((m = idRe.exec(text))) {
          if (ids.indexOf(m[1]) < 0) ids.push(m[1]);
        }
        void cleanPrelude;
        out.push({ selector: selector, line: atLine, classes: classes, ids: ids });
      });
      let depth = 1;
      i += 1;
      while (i < css.length && depth > 0) {
        if (css[i] === '{') depth += 1;
        else if (css[i] === '}') depth -= 1;
        i += 1;
      }
      buf = '';
      bufStart = i;
      continue;
    }
    if (ch === '}') {
      buf = '';
      bufStart = i + 1;
      i += 1;
      continue;
    }
    if (!buf && !/\s/.test(ch)) bufStart = i;
    if (!/\s/.test(ch) || buf) buf += ch;
    i += 1;
  }
  return out;
}

function escapeRe(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Una parola intera: `card` non vale per `ath-card`, e viceversa. */
function hasWord(text, word) {
  return new RegExp('(^|[^A-Za-z0-9_-])' + escapeRe(word) + '($|[^A-Za-z0-9_-])').test(text);
}

function cssTokens(cssText) {
  const css = stripCssComments(cssText);
  const rootMatch = /:root\{([\s\S]*?)\n?\}/.exec(css);
  const out = [];
  if (!rootMatch) return out;
  const re = /(--[a-zA-Z0-9-]+)\s*:/g;
  let m;
  while ((m = re.exec(rootMatch[1]))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}

function themeTokens(themeText) {
  const text = String(themeText || '');
  const out = [];
  const re = /t\['([a-zA-Z0-9-]+)'\]\s*=/g;
  let m;
  while ((m = re.exec(text))) if (out.indexOf(m[1]) < 0) out.push(m[1]);
  return out;
}

function usedCustomProperties(text) {
  const used = {};
  const re = /var\(\s*--([a-zA-Z0-9-]+)/g;
  let m;
  while ((m = re.exec(String(text || '')))) used[m[1]] = true;
  return used;
}

function declaredFunctions(text) {
  const out = [];
  const re = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g;
  let m;
  while ((m = re.exec(String(text || '')))) {
    if (out.indexOf(m[1]) < 0) out.push(m[1]);
  }
  const assigned = /\b(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*function\b/g;
  while ((m = assigned.exec(String(text || '')))) {
    if (out.indexOf(m[1]) < 0) out.push(m[1]);
  }
  return out;
}

function analyze(files, options) {
  const input = files && typeof files === 'object' ? files : {};
  const opts = options || {};
  const sources = runtimeSources(input);
  const runtimeText = Object.keys(sources).map(function (name) { return sources[name]; }).join('\n');
  const allText = Object.keys(input).map(function (name) { return input[name]; }).join('\n');
  const problems = [];

  /* 1. Moduli JavaScript del sito che nessuno carica o richiede. */
  const rootModules = Object.keys(input).filter(function (name) {
    return /^[A-Za-z0-9_-]+\.js$/.test(name);
  }).sort();
  rootModules.forEach(function (name) {
    const base = name.replace(/\.js$/, '');
    const refRe = new RegExp(
      '(src=["\']' + escapeRe(name) + '|[\'"/]' + escapeRe(name) + '([\'"?]|$)|require\\([\'"]\\./' + escapeRe(base) + '(?:\\.js)?[\'"]\\))'
    );
    const used = Object.keys(input).some(function (other) {
      if (other === name) return false;
      return refRe.test(input[other]);
    });
    if (!used) problems.push({ kind: 'module', name: name, detail: 'nessun file lo carica o lo richiede' });
  });

  /* 2. Classi e id del foglio che nessuna vista nomina. */
  const selectors = parseCssSelectors(input[STYLE] || '');
  const deadClasses = {};
  const deadIds = {};
  selectors.forEach(function (row) {
    row.classes.forEach(function (cls) {
      if (!hasWord(runtimeText, cls)) {
        if (!deadClasses[cls]) deadClasses[cls] = row.line;
      }
    });
    row.ids.forEach(function (id) {
      if (!hasWord(runtimeText, id)) {
        if (!deadIds[id]) deadIds[id] = row.line;
      }
    });
  });
  Object.keys(deadClasses).sort().forEach(function (cls) {
    problems.push({ kind: 'css-class', name: '.' + cls, detail: 'riga ' + deadClasses[cls] + ': nessuna vista lo usa' });
  });
  Object.keys(deadIds).sort().forEach(function (id) {
    problems.push({ kind: 'css-id', name: '#' + id, detail: 'riga ' + deadIds[id] + ': nessuna vista lo usa' });
  });

  /* 3. Token dei colori dichiarati e mai richiamati. */
  const usedVars = usedCustomProperties(input[STYLE] || '');
  runtimeText.split('\n').forEach(function (line) {
    const found = usedCustomProperties(line);
    Object.keys(found).forEach(function (name) { usedVars[name] = true; });
  });
  const tokens = cssTokens(input[STYLE] || '');
  themeTokens(input[THEME] || '').forEach(function (name) {
    if (tokens.indexOf(name) < 0) tokens.push(name);
  });
  tokens.forEach(function (name) {
    if (!usedVars[name.replace(/^--/, '')]) {
      problems.push({ kind: 'token', name: name, detail: 'dichiarato e mai usato con var()' });
    }
  });

  /* 4. Funzioni dichiarate che nessuno chiama (le prove contano come uso:
      restano le prove). */
  const callCorpus = allText;
  Object.keys(input).sort().forEach(function (name) {
    if (!/^(?:routes\/)?[A-Za-z0-9_-]+\.js$/.test(name)) return;
    if (name.indexOf('scripts/') === 0) return;
    const names = declaredFunctions(input[name]);
    names.forEach(function (fn) {
      const re = new RegExp('(^|[^A-Za-z0-9_$])' + escapeRe(fn) + '($|[^A-Za-z0-9_$])', 'g');
      const hits = (callCorpus.match(re) || []).length;
      if (hits <= 1) {
        problems.push({ kind: 'function', name: fn, detail: name + ': dichiarata e mai chiamata' });
      }
    });
  });

  /* 5. Residui del tema sparito. */
  [['data-theme', /data-theme(?![\w-])/], ['fc_theme', /\bfc_theme\b/], ['data-workspace', /data-workspace(?![\w-])/], ['fc_workspace', /\bfc_workspace\b/], ['FC.workspace', /\bFC\.workspace\b/], ['fc-workspace-change', /\bfc-workspace-change\b/]].forEach(function (pair) {
    const hits = [];
    Object.keys(sources).forEach(function (name) {
      if (pair[1].test(sources[name])) hits.push(name);
    });
    if (hits.length) {
      problems.push({ kind: 'theme', name: pair[0], detail: 'resta in ' + hits.join(', ') });
    }
  });

  return { problems: problems, selectors: selectors.length, tokens: tokens.length };
}

function readFiles(root) {
  const base = root || path.join(__dirname, '..');
  const files = {};
  function add(relative) {
    const full = path.join(base, relative);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return;
    files[relative] = fs.readFileSync(full, 'utf8');
  }
  fs.readdirSync(base).forEach(function (entry) {
    if (entry === 'test' || entry === 'Docs' || entry === 'audit' || entry === 'scripts') return;
    if (/\.(?:js|html|css|json)$/.test(entry)) add(entry);
  });
  ['routes', 'scripts', 'test'].forEach(function (dir) {
    const full = path.join(base, dir);
    if (!fs.existsSync(full)) return;
    fs.readdirSync(full).filter(function (name) { return /\.(?:js|json)$/.test(name); }).forEach(function (name) {
      add(dir + '/' + name);
    });
  });
  return files;
}

function check(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const files = readFiles(root);
  const result = analyze(files, opts);
  result.ok = result.problems.length === 0;
  return result;
}

function report(result) {
  const byKind = {};
  result.problems.forEach(function (row) {
    byKind[row.kind] = (byKind[row.kind] || 0) + 1;
  });
  return 'Selettori CSS letti ' + result.selectors + ' · token ' + result.tokens + ' · problemi ' + result.problems.length +
    (result.problems.length ? ' (' + Object.keys(byKind).map(function (kind) { return kind + ' ' + byKind[kind]; }).join(', ') + ')' : '');
}

if (require.main === module) {
  const result = check({});
  const quiet = process.argv.indexOf('--check') >= 0;
  if (!result.ok) {
    result.problems.forEach(function (row) {
      process.stderr.write('error: ' + row.kind + ' ' + row.name + ' — ' + row.detail + '\n');
    });
    process.stderr.write('error: ' + report(result) + '\n');
    process.exit(1);
  }
  if (!quiet) process.stdout.write(report(result) + '\n');
}

module.exports = {
  STYLE: STYLE,
  HTML: HTML,
  THEME: THEME,
  runtimeSources: runtimeSources,
  parseCssSelectors: parseCssSelectors,
  cssTokens: cssTokens,
  themeTokens: themeTokens,
  usedCustomProperties: usedCustomProperties,
  declaredFunctions: declaredFunctions,
  analyze: analyze,
  check: check,
  report: report
};
