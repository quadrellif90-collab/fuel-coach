'use strict';

/* Filtri del Registro in amministrazione: azione e utente restringono solo le
   voci mostrate, «Azzera filtri» li toglie e senza risultati si legge
   «Nessuna operazione con questi filtri». Il filtro vive solo a schermo, non
   cancella voci e non chiama il server. */

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'app.css'), 'utf8');

function loadAudit() {
  const start = source.indexOf('  /* Il filtro del Registro');
  const end = source.indexOf('  function adminIntegrity()', start);
  assert.ok(start > 0 && end > start, 'mancano le funzioni del Registro');
  const admin = { audit: null };
  const ui = { adminAuditAction: '', adminAuditUser: '' };
  const state = { athletes: [{ id: 'a1', name: 'Giulia Rossi' }, { id: 'a2', name: 'Marco Bianchi' }] };
  const context = {
    ADMIN_DATA: admin,
    UI: ui,
    S: state,
    esc: function (value) {
      return String(value == null ? '' : value)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    when: function (at) { return 'quando ' + at; }
  };
  vm.runInNewContext(source.slice(start, end), context);
  assert.equal(typeof context.adminAudit, 'function', 'manca la vista del Registro');
  assert.equal(typeof context.auditMatches, 'function', 'manca il filtro del Registro');
  return { context: context, admin: admin, ui: ui };
}

function fixture() {
  return {
    entries: [
      { at: 1, role: 'coach', user: 'staff:luca', action: 'state.patch', target: 'a1', ip: '1.1.1.1', ok: true },
      { at: 2, role: 'atleta', user: 'a1', action: 'checkin', target: 'a1', ip: '2.2.2.2', ok: true },
      { at: 3, role: 'atleta', user: 'a2', action: 'checkin', target: 'a2', ip: '3.3.3.3', ok: false },
      { at: 4, role: 'admin', user: 'admin', action: 'login', target: 'admin', ip: '4.4.4.4', ok: true },
      { at: 5, role: 'sistema', user: '', action: 'ops.backup', target: 'state', ip: '5.5.5.5', ok: true }
    ],
    total: 120,
    cap: 500
  };
}

function rows(html) {
  return html.split('<div class="staff-list">')[1] || '';
}

test('il Registro filtra per azione, per utente e con entrambi i filtri', function () {
  const { context, admin, ui } = loadAudit();
  const data = fixture();
  const before = JSON.stringify(data);
  admin.audit = data;
  let html = context.adminAudit();
  assert.match(html, /data-admin-audit-action="1"/, 'manca il filtro per azione');
  assert.match(html, /data-admin-audit-user="1"/, 'manca il filtro per utente');
  assert.match(html, />Tutte le azioni<\/option>/, 'manca la scelta di tutte le azioni');
  assert.match(html, />Tutti gli utenti<\/option>/, 'manca la scelta di tutti gli utenti');
  assert.match(html, /aria-label="Filtra il registro per azione"/, 'il filtro per azione non si annuncia');
  assert.match(html, /aria-label="Filtra il registro per utente"/, 'il filtro per utente non si annuncia');
  assert.match(html, />Azzera filtri<\/button>/, 'manca il comando Azzera filtri');
  assert.equal((rows(html).match(/class="list-row admin-row"/g) || []).length, 5, 'senza filtri si vedono tutte le voci');
  assert.match(html, />Giulia Rossi<\/option>/, 'gli atleti si scelgono con il loro nome');
  assert.match(html, />Senza utente<\/option>/, 'si possono vedere anche le operazioni senza utente');
  assert.match(html, /Ultime 5 di 120 operazioni/, 'senza filtri resta il conteggio di sempre');

  ui.adminAuditAction = 'checkin';
  html = context.adminAudit();
  assert.match(html, /<option value="checkin" selected>checkin<\/option>/, 'il filtro scelto resta selezionato');
  assert.match(html, /Mostrate 2 di 5 operazioni caricate\./, 'il conteggio dice quante voci corrispondono');
  assert.equal((rows(html).match(/class="list-row admin-row"/g) || []).length, 2, 'il filtro per azione restringe le righe');
  assert.equal(rows(html).includes('state.patch'), false, 'un’altra azione resta fuori dal filtro');
  assert.equal(rows(html).includes('ops.backup'), false, 'un’altra azione resta fuori dal filtro');
  assert.equal((rows(html).match(/chip">checkin/g) || []).length, 2, 'le righe mostrate sono tutte dell’azione scelta');

  ui.adminAuditAction = '';
  ui.adminAuditUser = 'a1';
  html = context.adminAudit();
  assert.equal((rows(html).match(/class="list-row admin-row"/g) || []).length, 1, 'il filtro per utente restringe le righe');
  assert.equal(rows(html).includes('Giulia Rossi'), true, 'la riga dell’utente scelto si vede');
  assert.equal(rows(html).includes('Marco Bianchi'), false, 'un altro utente resta fuori dal filtro');
  assert.equal(rows(html).includes('ops.backup'), false, 'senza utente resta fuori dal filtro');
  assert.match(html, /<option value="a1" selected>Giulia Rossi<\/option>/, 'l’utente scelto resta selezionato');

  ui.adminAuditAction = 'checkin';
  ui.adminAuditUser = 'a2';
  html = context.adminAudit();
  assert.equal((rows(html).match(/class="list-row admin-row"/g) || []).length, 1, 'i due filtri si combinano');
  assert.equal(rows(html).includes('Marco Bianchi'), true);
  assert.match(rows(html), /rifiutato/, 'l’esito della riga resta quello del registro');
  assert.equal(rows(html).includes('Giulia Rossi'), false, 'l’altro atleta resta fuori dai due filtri');

  ui.adminAuditAction = '';
  ui.adminAuditUser = '__none__';
  html = context.adminAudit();
  assert.equal((rows(html).match(/class="list-row admin-row"/g) || []).length, 1, 'si filtrano anche le operazioni senza utente');
  assert.equal(rows(html).includes('ops.backup'), true);
  assert.match(html, /<option value="__none__" selected>Senza utente<\/option>/);

  assert.equal(JSON.stringify(data), before, 'il filtro non cambia le voci né l’archivio');
});

test('senza risultati il Registro lo dice con il testo esatto', function () {
  const { context, admin, ui } = loadAudit();
  admin.audit = fixture();
  ui.adminAuditAction = 'azione-che-non-esiste';
  ui.adminAuditUser = 'a1';
  const html = context.adminAudit();
  assert.match(html, /Nessuna operazione con questi filtri/, 'manca il messaggio senza risultati');
  assert.equal(rows(html).includes('class="list-row admin-row"'), false, 'senza corrispondenze non si mostrano righe');
  assert.equal(rows(html).includes('Giulia Rossi'), false, 'senza corrispondenze non si mostrano nomi');

  ui.adminAuditAction = '';
  ui.adminAuditUser = '';
  admin.audit = { entries: [], total: 0, cap: 500 };
  const empty = context.adminAudit();
  assert.match(empty, /Ancora nessuna operazione registrata\./, 'senza filtri resta lo stato vuoto di sempre');
  assert.equal(empty.includes('Nessuna operazione con questi filtri'), false, 'senza filtri non si parla di filtri');
});

test('i filtri del Registro vivono solo a schermo e si azzerano dal comando', function () {
  assert.match(source, /adminAuditAction: ''/, 'manca lo stato in memoria del filtro per azione');
  assert.match(source, /adminAuditUser: ''/, 'manca lo stato in memoria del filtro per utente');
  assert.match(source, /data-act="adminAuditReset">Azzera filtri</, 'manca il comando di azzeramento');
  const reset = /case 'adminAuditReset': \{[\s\S]*?break;/.exec(source);
  assert.ok(reset, 'manca la gestione di Azzera filtri');
  assert.match(reset[0], /UI\.adminAuditAction = ''/, 'Azzera filtri non azzera l’azione');
  assert.match(reset[0], /UI\.adminAuditUser = ''/, 'Azzera filtri non azzera l’utente');
  assert.match(reset[0], /renderAdmin\(\)/, 'Azzera filtri non ridisegna il Registro');
  assert.match(reset[0], /focus\(\)/, 'dopo l’azzeramento il fuoco va al filtro');
  assert.doesNotMatch(reset[0], /save\(|api\(/, 'Azzera filtri non salva e non chiama il server');

  const actionBlock = /if \(t\.hasAttribute && t\.hasAttribute\('data-admin-audit-action'\)\) \{[\s\S]*?\n    \}/.exec(source);
  assert.ok(actionBlock, 'manca il gestore del filtro per azione');
  assert.match(actionBlock[0], /UI\.adminAuditAction = String\(t\.value \|\| ''\)/, 'il filtro per azione non aggiorna lo stato');
  assert.match(actionBlock[0], /renderAdmin\(\)/, 'il filtro per azione non ridisegna');
  assert.match(actionBlock[0], /auditActionSelect\.focus\(\)/, 'il fuoco resta sul filtro per azione');
  assert.doesNotMatch(actionBlock[0], /save\(|api\(/, 'il filtro per azione non salva e non chiama il server');

  const userBlock = /if \(t\.hasAttribute && t\.hasAttribute\('data-admin-audit-user'\)\) \{[\s\S]*?\n    \}/.exec(source);
  assert.ok(userBlock, 'manca il gestore del filtro per utente');
  assert.match(userBlock[0], /UI\.adminAuditUser = String\(t\.value \|\| ''\)/, 'il filtro per utente non aggiorna lo stato');
  assert.match(userBlock[0], /renderAdmin\(\)/, 'il filtro per utente non ridisegna');
  assert.match(userBlock[0], /auditUserSelect\.focus\(\)/, 'il fuoco resta sul filtro per utente');
  assert.doesNotMatch(userBlock[0], /save\(|api\(/, 'il filtro per utente non salva e non chiama il server');

  const audit = source.slice(source.indexOf('  function adminAudit()'), source.indexOf('  function adminIntegrity()'));
  assert.doesNotMatch(audit, /api\(|save\(/, 'la vista del Registro non tocca l’archivio');
  assert.doesNotMatch(source, /localStorage[^\n]*adminAudit|adminAudit[^\n]*localStorage/, 'il filtro non si conserva nel browser');
  assert.match(css, /\.admin-inline-form\.admin-audit-filters\{margin-top:0;margin-bottom:var\(--s3\)\}/,
    'la barra dei filtri del Registro non ha il suo spazio');
});
