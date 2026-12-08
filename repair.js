'use strict';

/* Riparazioni guidate: prima si vede cosa si può sistemare e quanto è grande,
   poi si applica solo quello che si è scelto e solo dopo una conferma. Una
   riparazione non tocca i dati buoni e non cancella niente che non sia già
   rotto:
   - notifiche di atleti che non ci sono più;
   - inviti ad atleti che non ci sono più;
   - giorni con uno schema che non esiste più (si libera il giorno, non si
     inventa un altro schema);
   - allegati senza file (non si possono più scaricare).
   Logica pura: nessun accesso al disco, così `test/repairs.test.js` la prova. */

/* Chi può ricevere una notifica: gli atleti, il coach storico e ogni account
   dello staff. Una notifica al nutrizionista o al coach è legittima: senza questo
   elenco la riparazione la cancellava come se fosse di un atleta sparito, e il
   controllo di integrità la segnalava come orfana. */
function recipients(state) {
  const s = state && typeof state === 'object' ? state : {};
  const out = new Set(['coach', 'admin']);
  (Array.isArray(s.athletes) ? s.athletes : []).forEach(function (a) {
    if (a && a.id) out.add(String(a.id));
  });
  (Array.isArray(s.staff) ? s.staff : []).forEach(function (row) {
    if (row && row.id) out.add(String(row.id));
  });
  return out;
}

function plan(state) {
  const s = state && typeof state === 'object' ? state : {};
  const athletes = Array.isArray(s.athletes) ? s.athletes : [];
  const ids = new Set(athletes.map(function (a) { return a && a.id; }).filter(Boolean));
  const schemes = new Set((Array.isArray(s.schemes) ? s.schemes : []).map(function (x) { return x && x.id; }).filter(Boolean));
  const valid = recipients(s);
  const findings = [];
  const notifications = (Array.isArray(s.notifications) ? s.notifications : []).filter(function (n) {
    return n && n.to && !valid.has(String(n.to));
  });
  if (notifications.length) {
    findings.push({ id: 'notifiche', label: 'Notifiche di atleti che non ci sono più', count: notifications.length, hint: 'Si tolgono: nessuno le leggerebbe.' });
  }
  const invites = (Array.isArray(s.invites) ? s.invites : []).filter(function (i) {
    return i && i.athleteId && !ids.has(i.athleteId);
  });
  if (invites.length) {
    findings.push({ id: 'inviti', label: 'Inviti ad atleti che non ci sono più', count: invites.length, hint: 'Si tolgono: l’indirizzo non porta a nessuno.' });
  }
  let broken = 0;
  athletes.forEach(function (a) {
    (Array.isArray(a && a.week) ? a.week : []).forEach(function (schemeId) {
      if (!schemeId || schemes.has(schemeId)) return;
      broken += 1;
    });
  });
  if (broken) {
    findings.push({ id: 'settimane', label: 'Giorni con uno schema che non esiste più', count: broken, hint: 'Si libera il giorno: resta «nessuno schema», invece di un nome che non c’è.' });
  }
  let files = 0;
  athletes.forEach(function (a) {
    files += (Array.isArray(a && a.attachments) ? a.attachments : []).filter(function (f) {
      return f && !f.file && !f.path;
    }).length;
  });
  if (files) {
    findings.push({ id: 'allegati', label: 'Allegati senza file', count: files, hint: 'Si tolgono dalla voce: non si possono scaricare.' });
  }
  return {
    findings: findings,
    total: findings.reduce(function (sum, f) { return sum + f.count; }, 0),
    fixable: findings.length
  };
}

function apply(state, options) {
  const opts = options && typeof options === 'object' ? options : {};
  if (opts.confirm !== true) return { error: 'la riparazione si conferma: nessuna modifica fatta' };
  const wanted = Array.isArray(opts.ids) ? opts.ids.map(String) : [];
  if (!wanted.length) return { error: 'scegli cosa riparare' };
  const s = state && typeof state === 'object' ? state : {};
  const athletes = Array.isArray(s.athletes) ? s.athletes : [];
  const ids = new Set(athletes.map(function (a) { return a && a.id; }).filter(Boolean));
  const schemes = new Set((Array.isArray(s.schemes) ? s.schemes : []).map(function (x) { return x && x.id; }).filter(Boolean));
  const valid = recipients(s);
  const fixed = [];
  const counts = {};
  if (wanted.indexOf('notifiche') >= 0) {
    const before = Array.isArray(s.notifications) ? s.notifications : [];
    const kept = before.filter(function (n) { return !(n && n.to && !valid.has(String(n.to))); });
    s.notifications = kept;
    counts.notifiche = before.length - kept.length;
    if (counts.notifiche) fixed.push('notifiche');
  }
  if (wanted.indexOf('inviti') >= 0) {
    const before = Array.isArray(s.invites) ? s.invites : [];
    const kept = before.filter(function (i) { return !(i && i.athleteId && !ids.has(i.athleteId)); });
    s.invites = kept;
    counts.inviti = before.length - kept.length;
    if (counts.inviti) fixed.push('inviti');
  }
  if (wanted.indexOf('settimane') >= 0) {
    counts.settimane = 0;
    athletes.forEach(function (a) {
      if (!a || !Array.isArray(a.week)) return;
      a.week = a.week.map(function (schemeId) {
        if (!schemeId || schemes.has(schemeId)) return schemeId;
        counts.settimane += 1;
        return null;
      });
    });
    if (counts.settimane) fixed.push('settimane');
  }
  if (wanted.indexOf('allegati') >= 0) {
    counts.allegati = 0;
    athletes.forEach(function (a) {
      if (!a || !Array.isArray(a.attachments)) return;
      const kept = a.attachments.filter(function (f) { return f && (f.file || f.path); });
      counts.allegati += a.attachments.length - kept.length;
      a.attachments = kept;
    });
    if (counts.allegati) fixed.push('allegati');
  }
  if (!fixed.length) return { error: 'niente da riparare per quello che hai scelto' };
  return { fixed: fixed, counts: counts };
}

module.exports = { plan: plan, apply: apply, recipients: recipients };
