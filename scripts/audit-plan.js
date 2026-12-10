'use strict';

/* Il controllo a tappeto si controlla da solo.
   `audit/PLAN.md` dice il metodo e i fronti, `audit/STATE.md` dice dove siamo,
   `audit/FINDINGS.md` tiene i difetti. Tre file che invecchiano appena nessuno
   li aggiorna: qui si legge la loro forma e si ferma il rilascio quando non
   torna — un fronte senza riga, uno stato inventato, un «verificato» senza
   prova, un difetto chiuso senza la prova che lo chiude.

   Perché serve: il lavoro riprende da un agente diverso ogni volta, e un
   registro sciatto è peggio di nessun registro, perché dice «fatto» dove non è
   stato fatto. Il controllo gira nella build (`node scripts/audit-plan.js
   --check`, vedi `Dockerfile`) e nella suite (`test/audit-plan.test.js`).

   Logica pura: `checkTexts` riceve i tre testi e non tocca il disco, così si
   prova con registri finti. Nessun accesso di rete, nessuna data. */

const fs = require('node:fs');
const path = require('node:path');

/* Gli stati ammessi per un fronte. `difetti aperti` vuol dire: verificato e
   con almeno un difetto ancora aperto citato nella colonna Prova. */
const STATUSES = ['da fare', 'in corso', 'verificato', 'difetti aperti'];
const SEVERITIES = ['S1', 'S2', 'S3'];
/* `corretto senza prova` è uno stato vero, non una scorciatoia: dice che la
   correzione c'è ma nessuna prova la tiene chiusa. È il debito da pagare, e
   senza una colonna sua si confonderebbe con un difetto chiuso per bene.
   `senza difetto` dice che il difetto non c'era: mancava la prova, e ora c'è.
   Non è una chiusura: si conta a parte, perché non ha corretto niente. */
const FINDING_STATES = ['aperto', 'corretto', 'corretto senza prova', 'senza difetto'];
const EMPTY = '—';
const FRONT_ID = /^A\d+$/;
const FINDING_ID = /^F-\d{3}$/;
const VERSION = /^\d+\.\d+\.\d+$/;
const CITED = /F-\d{3}/g;

const FILES = {
  plan: 'audit/PLAN.md',
  state: 'audit/STATE.md',
  findings: 'audit/FINDINGS.md'
};

/* Le righe di una tabella Markdown: le celle separate da `|`, la riga di
   separazione (`|---|`) scartata, tutto il resto ignorato. Una cella non può
   contenere `|`: chi scrive il registro usa le parole, non i simboli. */
function tableRows(text) {
  return String(text == null ? '' : text).split('\n').map(function (line) {
    const row = line.trim();
    if (row.length < 3 || row.charAt(0) !== '|' || row.charAt(row.length - 1) !== '|') return null;
    const cells = row.slice(1, -1).split('|').map(function (cell) { return cell.trim(); });
    const separator = cells.length > 0 && cells.every(function (cell) { return /^:?-{2,}:?$/.test(cell); });
    return separator ? null : cells;
  }).filter(Boolean);
}

/* I fronti dichiarati nella tabella «I fronti»: la sorgente è il piano, non
   questo file — un fronte nuovo si aggiunge là e qui non si tocca niente. */
function parsePlan(text) {
  return tableRows(text)
    .filter(function (row) { return FRONT_ID.test(row[0]) && row.length >= 2; })
    .map(function (row) { return { id: row[0], name: row[1] }; });
}

/* Una riga per fronte, sette colonne:
   fronte, onda, stato, prova, rilascio, data, chi. */
function parseState(text) {
  return tableRows(text)
    .filter(function (row) { return FRONT_ID.test(row[0]) && row.length === 7; })
    .map(function (row) {
      return {
        id: row[0], wave: row[1], status: row[2], proof: row[3],
        release: row[4], date: row[5], who: row[6]
      };
    });
}

/* Una riga per difetto, dieci colonne:
   id, gravità, fronte, persona, sintomo, causa, correzione, prova, rilascio, stato. */
function parseFindings(text) {
  return tableRows(text)
    .filter(function (row) { return FINDING_ID.test(row[0]) && row.length === 10; })
    .map(function (row) {
      return {
        id: row[0], severity: row[1], front: row[2], persona: row[3],
        symptom: row[4], cause: row[5], fix: row[6], proof: row[7],
        release: row[8], status: row[9]
      };
    });
}

/* Il controllo, sui tre testi. Restituisce l'elenco dei problemi: vuoto vuol
   dire che il registro è coerente (non che il lavoro sia finito). */
function checkTexts(input) {
  const source = input && typeof input === 'object' ? input : {};
  const plan = parsePlan(source.plan);
  const state = parseState(source.state);
  const findings = parseFindings(source.findings);
  const problems = [];

  if (plan.length < 8) {
    problems.push('PLAN: fronti letti ' + plan.length + ' (la tabella «I fronti» ha una riga per fronte)');
  }
  plan.forEach(function (front, index) {
    const expected = 'A' + (index + 1);
    if (front.id !== expected) problems.push('PLAN: ' + front.id + ' è fuori ordine, atteso «' + expected + '»');
    if (!front.name || front.name.length < 3) problems.push('PLAN: ' + front.id + ' senza nome');
  });

  const known = plan.map(function (front) { return front.id; });
  const seen = {};
  state.forEach(function (row) {
    if (seen[row.id]) problems.push('STATE: ' + row.id + ' compare due volte');
    seen[row.id] = true;
    if (known.indexOf(row.id) < 0) problems.push('STATE: ' + row.id + ' non è un fronte del piano');
    if (STATUSES.indexOf(row.status) < 0) {
      problems.push('STATE ' + row.id + ': stato «' + row.status + '» non ammesso (' + STATUSES.join(', ') + ')');
      return;
    }
    if (row.status === 'verificato' && (!row.proof || row.proof === EMPTY)) {
      problems.push('STATE ' + row.id + ': «verificato» senza la prova nella colonna Prova');
    }
    if (row.status === 'difetti aperti') {
      const cited = String(row.proof || '').match(CITED) || [];
      if (!cited.length) problems.push('STATE ' + row.id + ': «difetti aperti» senza un F-… nella colonna Prova');
      cited.forEach(function (id) {
        const found = findings.filter(function (item) { return item.id === id; })[0];
        if (!found) problems.push('STATE ' + row.id + ': cita ' + id + ', che non è nel registro dei difetti');
        else if (found.status !== 'aperto') problems.push('STATE ' + row.id + ': cita ' + id + ', che non è aperto');
      });
    }
  });
  plan.forEach(function (front) {
    if (!seen[front.id]) problems.push('STATE: manca la riga di ' + front.id + ' — «' + front.name + '»');
  });

  const findingsSeen = {};
  findings.forEach(function (item) {
    if (findingsSeen[item.id]) problems.push('FINDINGS: ' + item.id + ' compare due volte');
    findingsSeen[item.id] = true;
    if (SEVERITIES.indexOf(item.severity) < 0) {
      problems.push('FINDINGS ' + item.id + ': gravità «' + item.severity + '» non ammessa (' + SEVERITIES.join(', ') + ')');
    }
    if (known.indexOf(item.front) < 0) problems.push('FINDINGS ' + item.id + ': fronte «' + item.front + '» non è nel piano');
    if (FINDING_STATES.indexOf(item.status) < 0) {
      problems.push('FINDINGS ' + item.id + ': stato «' + item.status + '» non ammesso (' + FINDING_STATES.join(', ') + ')');
      return;
    }
    if (!item.symptom || item.symptom === EMPTY) problems.push('FINDINGS ' + item.id + ': manca il sintomo');
    if ((item.status === 'corretto' || item.status === 'senza difetto') && (!item.proof || item.proof === EMPTY)) {
      problems.push('FINDINGS ' + item.id + ': «' + item.status + '» senza la prova che lo tiene chiuso (usa «corretto senza prova» e dillo)');
    }
    if (item.status !== 'aperto' && !VERSION.test(String(item.release || ''))) {
      problems.push('FINDINGS ' + item.id + ': chiuso senza il rilascio in cui è stato corretto («' + item.release + '»)');
    }
  });

  const verified = state.filter(function (row) { return row.status === 'verificato'; }).length;
  const open = findings.filter(function (item) { return item.status === 'aperto'; }).length;
  const unproven = findings.filter(function (item) { return item.status === 'corretto senza prova'; }).length;
  const noDefect = findings.filter(function (item) { return item.status === 'senza difetto'; }).length;
  const remaining = plan.filter(function (front) {
    const row = state.filter(function (item) { return item.id === front.id; })[0];
    return !row || row.status !== 'verificato';
  })[0];

  return {
    ok: problems.length === 0,
    problems: problems,
    fronts: plan.map(function (front) {
      const row = state.filter(function (item) { return item.id === front.id; })[0] || {};
      return {
        id: front.id, name: front.name, wave: row.wave || '—',
        status: row.status || 'manca', proof: row.proof || EMPTY
      };
    }),
    counts: {
      fronts: plan.length,
      verified: verified,
      open: open,
      unproven: unproven,
      noDefect: noDefect,
      closed: findings.filter(function (item) { return item.status === 'corretto'; }).length
    },
    next: remaining ? remaining.id + ' — ' + remaining.name : null
  };
}

/* Il controllo sul repository vero. Un file mancante è un problema come gli
   altri: senza registro non c'è niente da verificare. */
function check(options) {
  const opts = options || {};
  const root = opts.root || path.join(__dirname, '..');
  const texts = {};
  const missing = [];
  Object.keys(FILES).forEach(function (key) {
    try {
      texts[key] = fs.readFileSync(path.join(root, FILES[key]), 'utf8');
    } catch (e) {
      texts[key] = null;
      missing.push('manca ' + FILES[key]);
    }
  });
  const result = checkTexts(texts);
  result.problems = missing.concat(result.problems);
  result.ok = result.problems.length === 0;
  return result;
}

/* Il riepilogo da leggere in dieci secondi: dove siamo, cosa resta, cosa è
   aperto. `--check` non stampa niente e esce con 1 se il registro non torna. */
function report(result) {
  const lines = [];
  result.fronts.forEach(function (front) {
    lines.push(front.id + '  onda ' + front.wave + '  ' + front.status + '  ' + front.name);
  });
  lines.push('');
  lines.push('Fronti ' + result.counts.fronts + ' · verificati ' + result.counts.verified +
    ' · difetti aperti ' + result.counts.open + ' · chiusi con prova ' + result.counts.closed +
    ' · chiusi senza prova ' + result.counts.unproven);
  lines.push(result.next ? 'Prossimo: ' + result.next : 'Nessun fronte da verificare.');
  return lines.join('\n');
}

if (require.main === module) {
  const result = check({});
  if (process.argv.indexOf('--check') >= 0) {
    if (!result.ok) {
      result.problems.forEach(function (problem) { process.stderr.write('error: ' + problem + '\n'); });
      process.exit(1);
    }
  } else {
    process.stdout.write(report(result) + '\n');
  }
  if (!result.ok && process.argv.indexOf('--check') < 0) {
    result.problems.forEach(function (problem) { process.stderr.write('error: ' + problem + '\n'); });
    process.exit(1);
  }
}

module.exports = {
  FILES: FILES,
  STATUSES: STATUSES,
  SEVERITIES: SEVERITIES,
  FINDING_STATES: FINDING_STATES,
  parsePlan: parsePlan,
  parseState: parseState,
  parseFindings: parseFindings,
  checkTexts: checkTexts,
  check: check,
  report: report
};
