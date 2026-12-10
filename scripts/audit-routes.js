'use strict';

/* L'inventario della superficie, ricavato dal codice invece che dalla memoria.
   `audit/PLAN.md` §2 dice che le rotte si leggono in `server.js` e in `routes/`:
   qui quella lettura è meccanica. Lo script estrae dal codice ogni famiglia di
   rotte `/api/…` e la confronta con `audit/MATRIX.md`, che dice — per ogni
   famiglia — cosa deve succedere a ciascuna delle otto persone.

   Perché serve: il controllo a tappeto riprende da un agente diverso ogni volta,
   e una rotta nuova che nessuno mette in matrice è una verifica che non verrà
   mai fatta. Con questo controllo la superficie non può crescere in silenzio:
   la build si ferma e dice quale famiglia manca. Vale anche al contrario — una
   riga di matrice che non corrisponde più a niente è una documentazione che
   mente, e si toglie.

   Logica pura: `inventory` lavora sui testi, `checkTexts` confronta due testi.
   Nessun accesso di rete, nessuna data, nessuna esecuzione del server. */

const fs = require('node:fs');
const path = require('node:path');

/* Dove vivono le rotte: il server, i moduli in `routes/` e i pochi moduli di
   rotta rimasti alla radice (`mfa.js`). L'elenco si guarda ogni volta che una
   rotta nuova appare in un file che qui non c'è. */
const SOURCES = ['server.js', 'mfa.js', 'routes'];
const MATRIX = 'audit/MATRIX.md';

/* Una rotta si riconosce dal confronto, non dalla stringa: `/api/x` dentro un
   messaggio d'errore o dentro un elenco di esenzioni non è una rotta. Le forme
   usate in questo repository sono cinque, e sono queste. */
const LITERAL = /(?:===|!==|\.indexOf\(|\.startsWith\(|\.slice\()\s*(['"])(\/api[^'"]*)\1/g;

/* Le colonne: famiglia, metodi, P0…P7, esito atteso, prova. */
const COLUMNS = 12;

/* Un esito è uno stato HTTP, più di uno separati da `/`, oppure i due segni:
   `?` = attesa ancora da scrivere, `—` = non raggiungibile da quella persona. */
function validMark(cell) {
  const text = String(cell == null ? '' : cell).trim();
  if (!text) return false;
  return text.split('/').every(function (part) {
    const one = part.trim();
    return one === '?' || one === '—' || /^[1-5]\d\d$/.test(one);
  });
}

/* La famiglia di una rotta: `/api/ai/proposal/approve` → `/api/ai/*`;
   `/api/state` resta `/api/state`. Una barra finale (`/api/invite/`) è una
   famiglia con parametro, e si segna `*` anche quando il segmento è uno solo. */
function familyOf(raw) {
  const text = String(raw == null ? '' : raw).replace(/[?#].*$/, '');
  if (!text || text.indexOf('/api') !== 0) return null;
  const trailing = text.length > 5 && text.charAt(text.length - 1) === '/';
  const parts = text.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  if (parts.length === 2) return trailing ? '/api/' + parts[1] + '/*' : '/api/' + parts[1];
  return '/api/' + parts[1] + '/*';
}

/* I metodi nominati sulla stessa riga della rotta, se ci sono: servono alla
   colonna «Metodi», che è informativa (il controllo non la impone). */
function methodsOn(line) {
  const found = String(line).match(/'(GET|POST|PUT|PATCH|DELETE)'/g) || [];
  const list = [];
  found.forEach(function (quoted) {
    const name = quoted.slice(1, -1);
    if (list.indexOf(name) < 0) list.push(name);
  });
  return list.sort();
}

/* Tutte le famiglie presenti in un testo, con i metodi visti. */
function familiesIn(text, into) {
  const map = into || {};
  String(text == null ? '' : text).split('\n').forEach(function (line) {
    LITERAL.lastIndex = 0;
    let found = LITERAL.exec(line);
    while (found) {
      const family = familyOf(found[2]);
      if (family) {
        if (!map[family]) map[family] = { family: family, methods: [], routes: 0 };
        map[family].routes += 1;
        methodsOn(line).forEach(function (name) {
          if (map[family].methods.indexOf(name) < 0) map[family].methods.push(name);
        });
      }
      found = LITERAL.exec(line);
    }
  });
  return map;
}

/* L'inventario dai testi dei sorgenti: `sources` è `{ 'server.js': testo, … }`. */
function inventory(sources) {
  const input = sources && typeof sources === 'object' ? sources : {};
  let map = {};
  Object.keys(input).forEach(function (name) {
    map = familiesIn(input[name], map);
  });
  return Object.keys(map).sort().map(function (key) {
    const row = map[key];
    return { family: row.family, methods: row.methods, routes: row.routes };
  });
}

/* Le righe di una tabella Markdown, come le legge il registro dei fronti. */
function tableRows(text) {
  return String(text == null ? '' : text).split('\n').map(function (line) {
    const row = line.trim();
    if (row.length < 3 || row.charAt(0) !== '|' || row.charAt(row.length - 1) !== '|') return null;
    const cells = row.slice(1, -1).split('|').map(function (cell) { return cell.trim(); });
    const separator = cells.length > 0 && cells.every(function (cell) { return /^:?-{2,}:?$/.test(cell); });
    return separator ? null : cells;
  }).filter(Boolean);
}

/* Le righe di matrice: la prima cella è una famiglia `/api/…`. Una riga con un
   numero di colonne diverso è un errore, non una riga da ignorare. */
function parseMatrix(text) {
  return tableRows(text)
    .filter(function (row) { return /^\/api(\/|$)/.test(row[0]); })
    .map(function (row) {
      return {
        family: row[0],
        methods: row[1],
        people: row.slice(2, 10),
        outcome: row[10],
        proof: row[11],
        columns: row.length
      };
    });
}

/* Il confronto. Restituisce l'elenco dei problemi: vuoto vuol dire che la
   matrice copre esattamente la superficie del codice e che le celle sono
   scritte in una forma leggibile. */
function checkTexts(input) {
  const source = input && typeof input === 'object' ? input : {};
  const routes = inventory(source.sources || {});
  const matrix = parseMatrix(source.matrix);
  const problems = [];
  const known = {};

  matrix.forEach(function (row) {
    if (known[row.family]) problems.push('MATRIX: ' + row.family + ' compare due volte');
    known[row.family] = row;
    if (row.columns !== COLUMNS) {
      problems.push('MATRIX ' + row.family + ': ' + row.columns + ' colonne invece di ' + COLUMNS);
      return;
    }
    row.people.forEach(function (cell, index) {
      if (!validMark(cell)) {
        problems.push('MATRIX ' + row.family + ': P' + index + ' «' + cell + '» non è un esito (stato HTTP, ?, —)');
      }
    });
    if (!row.outcome || row.outcome === '—') {
      problems.push('MATRIX ' + row.family + ': manca l’esito atteso in parole');
    }
  });

  const missing = routes.filter(function (row) { return !known[row.family]; });
  missing.forEach(function (row) {
    problems.push('MATRIX: manca la famiglia ' + row.family + ' (' + row.routes + ' confronti nel codice)');
  });
  const codeFamilies = {};
  routes.forEach(function (row) { codeFamilies[row.family] = true; });
  matrix.forEach(function (row) {
    if (!codeFamilies[row.family]) {
      problems.push('MATRIX: ' + row.family + ' non esiste più nel codice — la riga si toglie');
    }
  });

  const pending = matrix.filter(function (row) {
    return row.people.some(function (cell) { return String(cell).indexOf('?') >= 0; });
  }).length;

  return {
    ok: problems.length === 0,
    problems: problems,
    families: routes.length,
    inMatrix: matrix.length,
    pending: pending,
    rows: matrix.map(function (row) {
      return { family: row.family, proof: row.proof || '—' };
    })
  };
}

/* Il controllo sul repository vero. Un sorgente che non si legge è un problema
   come gli altri: senza inventario non c'è niente da confrontare. */
function readSources(root) {
  const sources = {};
  const problems = [];
  const base = root || path.join(__dirname, '..');
  SOURCES.forEach(function (name) {
    const full = path.join(base, name);
    try {
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        fs.readdirSync(full).filter(function (file) { return /\.js$/.test(file); }).forEach(function (file) {
          sources[name + '/' + file] = fs.readFileSync(path.join(full, file), 'utf8');
        });
      } else {
        sources[name] = fs.readFileSync(full, 'utf8');
      }
    } catch (e) {
      problems.push('manca ' + name);
    }
  });
  return { sources: sources, problems: problems };
}

function check(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const read = readSources(root);
  let matrix = null;
  try {
    matrix = fs.readFileSync(path.join(root, MATRIX), 'utf8');
  } catch (e) {
    matrix = null;
    read.problems.push('manca ' + MATRIX);
  }
  const result = checkTexts({ sources: read.sources, matrix: matrix });
  result.problems = read.problems.concat(result.problems);
  result.ok = result.problems.length === 0;
  return result;
}

/* Il riepilogo da leggere in dieci secondi: quante famiglie, quante attese
   ancora da scrivere. `--check` non stampa niente e esce con 1 se non torna. */
function report(result) {
  return [
    'Famiglie di rotte nel codice ' + result.families + ' · in matrice ' + result.inMatrix +
      ' · con attese ancora da scrivere ' + result.pending
  ].join('\n');
}

if (require.main === module) {
  const result = check({});
  const quiet = process.argv.indexOf('--check') >= 0;
  if (!result.ok) {
    result.problems.forEach(function (problem) { process.stderr.write('error: ' + problem + '\n'); });
    process.exit(1);
  }
  if (!quiet) process.stdout.write(report(result) + '\n');
}

module.exports = {
  SOURCES: SOURCES,
  MATRIX: MATRIX,
  COLUMNS: COLUMNS,
  familyOf: familyOf,
  familiesIn: familiesIn,
  inventory: inventory,
  parseMatrix: parseMatrix,
  validMark: validMark,
  checkTexts: checkTexts,
  check: check,
  report: report
};
