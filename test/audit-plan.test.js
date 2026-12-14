'use strict';

/* Il registro del controllo a tappeto non può invecchiare in silenzio.
   `audit/PLAN.md`, `audit/STATE.md` e `audit/FINDINGS.md` sono l'unica memoria
   che passa da un agente all'altro: se dicono «verificato» senza una prova, o
   citano un difetto che non esiste, il prossimo lavoro riparte da una bugia.
   Qui si controlla la forma del registro (non la completezza del lavoro: quella
   la dice `STATE.md`), e si prova il controllo con registri finti, perché una
   regola che non si sa far fallire non è una regola. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const audit = require('../scripts/audit-plan.js');

const root = path.join(__dirname, '..');

/* Un registro minimo valido: `count` fronti, tutti da fare, nessun difetto. */
function fixture(count) {
  const plan = ['| Fronte | Nome |', '|---|---|'];
  const state = ['| Fronte | Onda | Stato | Prova | Rilascio | Data | Chi |', '|---|---|---|---|---|---|---|'];
  for (let i = 1; i <= count; i += 1) {
    plan.push('| A' + i + ' | Fronte ' + i + ' |');
    state.push('| A' + i + ' | 1 | da fare | — | — | — | — |');
  }
  return { plan: plan.join('\n'), state: state.join('\n'), findings: '' };
}

function texts(patch) {
  const base = fixture(8);
  const out = { plan: base.plan, state: base.state, findings: base.findings };
  Object.keys(patch || {}).forEach(function (key) { out[key] = patch[key](out[key]); });
  return out;
}

function problems(patch) {
  return audit.checkTexts(texts(patch)).problems;
}

function findingRow(cells) {
  return ['| ID | Gravità | Fronte | Persona | Sintomo | Causa | Correzione | Prova | Rilascio | Stato |',
    '|---|---|---|---|---|---|---|---|---|---|',
    '| ' + cells.join(' | ') + ' |'].join('\n');
}

test('il registro del repository è coerente e dice da dove si riprende', function () {
  const result = audit.check({ root: root });
  assert.deepEqual(result.problems, [], 'registro incoerente');
  assert.equal(result.ok, true);
  assert.ok(result.counts.fronts >= 12, 'fronti nel piano: ' + result.counts.fronts);
  /* Il prossimo fronte è il primo che non è «verificato»: si legge dallo stato,
     non si scrive a mano, così non va aggiornato a ogni fronte chiuso. Quando
     **tutti** i fronti sono verificati non c'è un prossimo: il registro dice
     `null`, non inventa un fronte da fare (è successo il 14/12/2026). */
  const stateText = fs.readFileSync(path.join(root, 'audit/STATE.md'), 'utf8');
  const firstOpen = (stateText.match(/^\| (A\d+) \| \d+ \| (?!verificato)/m) || [])[1];
  if (firstOpen) {
    assert.equal(String(result.next).split(' ')[0], firstOpen, 'il primo fronte da verificare è ' + firstOpen + ': ' + result.next);
    assert.match(audit.report(result), new RegExp('Prossimo: ' + firstOpen));
  } else {
    assert.equal(result.next, null, 'nessun fronte aperto, ma lo stato dice: ' + result.next);
    assert.equal(result.counts.verified, result.counts.fronts,
      'fronti verificati ' + result.counts.verified + ' su ' + result.counts.fronts);
    assert.match(audit.report(result), /Nessun fronte da verificare\./);
  }
  /* Ogni difetto del registro sta in uno dei quattro contatori: uno stato
     dimenticato non deve sparire dal conteggio. */
  const findings = audit.parseFindings(fs.readFileSync(path.join(root, 'audit/FINDINGS.md'), 'utf8'));
  assert.equal(result.counts.open + result.counts.closed + result.counts.unproven + result.counts.noDefect, findings.length,
    'difetti contati ' + (result.counts.open + result.counts.closed + result.counts.unproven + result.counts.noDefect) + ' su ' + findings.length);
});

test('A9: piano e passaggio indicano prove browser esistenti e tutti i percorsi di dispatch', function () {
  const plan = fs.readFileSync(path.join(root, 'audit/PLAN.md'), 'utf8');
  const state = fs.readFileSync(path.join(root, 'audit/STATE.md'), 'utf8');
  const a9 = plan.split('### A9 —')[1].split('\n### A10 —')[0];
  const handoff = state.split('## Prossimo passo esatto')[1].split('\n## ')[0];
  const sections = /^\*\*A9\b/m.test(handoff) ? [a9, handoff] : [a9];
  for (const text of sections) {
    const refs = Array.from(text.matchAll(/`(test\/[^`\s]+\.spec\.js)`/g), function (m) { return m[1]; });
    for (const file of ['a11y.spec.js', 'responsive.spec.js', 'staff-roles.spec.js']) {
      assert.ok(refs.includes('test/browser/ci/' + file), 'prova browser non indicata: ' + file);
    }
    for (const ref of refs) assert.ok(fs.existsSync(path.join(root, ref)), 'prova inesistente: ' + ref);
    assert.match(text, /`data-act`/);
    assert.match(text, /`x-\*`/);
    assert.match(text, /`data-admin-tab`/);
  }
});

test('il WORKLOG inizia con una nota «Non verificato»', function () {
  const top = fs.readFileSync(path.join(root, 'WORKLOG.md'), 'utf8').split('\n').slice(0, 8).join('\n');
  assert.match(top, /^Non verificato: \S/m);
});

test('la nota sulla preview distingue la schermata iniziale da un accesso autenticato', function () {
  const worklog = fs.readFileSync(path.join(root, 'WORKLOG.md'), 'utf8');
  const a7 = worklog.split('## 5.64.138 — A7')[1].split('\n## ')[0];
  const state = fs.readFileSync(path.join(root, 'audit/STATE.md'), 'utf8').split('\n## ')[0];
  assert.doesNotMatch(a7, /preview non è stata aperta/i);
  assert.match(a7, /soltanto la schermata di accesso, senza login/);
  assert.match(state, /soltanto(?: la schermata| sulla schermata) di login,\s*senza credenziali, accesso o\s*verifiche autenticate/);
});

test('un registro minimo valido non produce problemi', function () {
  assert.deepEqual(problems(), []);
});

test('uno stato inventato si rifiuta', function () {
  const found = problems({
    state: function (text) { return text.replace('| A2 | 1 | da fare |', '| A2 | 1 | fatto |'); }
  });
  assert.ok(found.some(function (line) { return line.indexOf('A2') >= 0 && line.indexOf('fatto') >= 0; }), found.join(' · '));
});

test('un fronte senza riga nel registro si rifiuta', function () {
  const found = problems({
    state: function (text) {
      return text.split('\n').filter(function (line) { return line.indexOf('| A3 |') !== 0; }).join('\n');
    }
  });
  assert.ok(found.some(function (line) { return line.indexOf('A3') >= 0; }), found.join(' · '));
});

test('«verificato» senza la prova si rifiuta', function () {
  const found = problems({
    state: function (text) { return text.replace('| A2 | 1 | da fare | — |', '| A2 | 1 | verificato | — |'); }
  });
  assert.ok(found.some(function (line) { return line.indexOf('verificato') >= 0; }), found.join(' · '));
});

test('«difetti aperti» deve citare un difetto che esiste e che è aperto', function () {
  const citato = problems({
    state: function (text) {
      return text.replace('| A2 | 1 | da fare | — | — | — | — |', '| A2 | 1 | difetti aperti | F-001 | — | — | — |');
    }
  });
  assert.ok(citato.some(function (line) { return line.indexOf('F-001') >= 0; }), citato.join(' · '));

  const chiuso = audit.checkTexts(texts({
    state: function (text) {
      return text.replace('| A2 | 1 | da fare | — | — | — | — |', '| A2 | 1 | difetti aperti | F-001 | — | — | — |');
    },
    findings: function () {
      return findingRow(['F-001', 'S2', 'A1', 'P3', 'sintomo', 'causa', 'correzione',
        'test/x.test.js · «caso»', '5.64.103', 'corretto']);
    }
  }));
  assert.ok(chiuso.problems.some(function (line) { return line.indexOf('non è aperto') >= 0; }), chiuso.problems.join(' · '));
});

test('un difetto chiuso senza prova è debito, non chiusura', function () {
  const mancante = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-002', 'S2', 'A1', 'P3', 'sintomo', 'causa', 'correzione', '—', '5.64.103', 'corretto']);
    }
  }));
  assert.equal(mancante.ok, false);
  assert.ok(mancante.problems.some(function (line) { return line.indexOf('senza la prova') >= 0; }), mancante.problems.join(' · '));

  const dichiarato = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-002', 'S2', 'A1', 'P3', 'sintomo', 'causa', 'correzione', '—', '5.64.103', 'corretto senza prova']);
    }
  }));
  assert.deepEqual(dichiarato.problems, []);
  assert.equal(dichiarato.counts.unproven, 1);
  assert.equal(dichiarato.counts.closed, 0);
});

test('senza difetto non si chiama «corretto»: vuole la prova e si conta a parte', function () {
  const senzaProva = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-006', 'S2', 'A1', 'P3', 'sintomo', 'causa', 'nessuna', '—', '5.64.107', 'senza difetto']);
    }
  }));
  assert.ok(senzaProva.problems.some(function (line) { return line.indexOf('senza la prova') >= 0; }), senzaProva.problems.join(' · '));

  const dichiarato = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-006', 'S2', 'A1', 'P3', 'sintomo', 'causa', 'nessuna', 'test/x.test.js · «caso»', '5.64.107', 'senza difetto']);
    }
  }));
  assert.deepEqual(dichiarato.problems, []);
  assert.equal(dichiarato.counts.noDefect, 1, 'si conta a parte');
  assert.equal(dichiarato.counts.closed, 0, 'non è una correzione');
  assert.equal(dichiarato.counts.unproven, 0);
});

test('gravità e rilascio si controllano, non si sperano', function () {
  const gravita = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-003', 'S9', 'A1', 'P3', 'sintomo', 'causa', 'correzione', 'test/x.test.js · «caso»', '5.64.103', 'corretto']);
    }
  }));
  assert.ok(gravita.problems.some(function (line) { return line.indexOf('S9') >= 0; }), gravita.problems.join(' · '));

  const rilascio = audit.checkTexts(texts({
    findings: function () {
      return findingRow(['F-004', 'S3', 'A1', 'P3', 'sintomo', 'causa', 'correzione', 'test/x.test.js · «caso»', '—', 'corretto']);
    }
  }));
  assert.ok(rilascio.problems.some(function (line) { return line.indexOf('rilascio') >= 0; }), rilascio.problems.join(' · '));
});

test('i tre file del registro sono quelli che il piano nomina', function () {
  assert.deepEqual(Object.keys(audit.FILES).sort(), ['findings', 'plan', 'state']);
  assert.equal(audit.FILES.plan, 'audit/PLAN.md');
  assert.equal(audit.FILES.state, 'audit/STATE.md');
  assert.equal(audit.FILES.findings, 'audit/FINDINGS.md');
});
