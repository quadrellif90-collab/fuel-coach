'use strict';

/* Checklist di consegna di una nuova installazione: controllo in sola lettura
   di chiavi, account, backup, monitoraggio, email, canali e allineamento di
   versione e schema. Ogni voce mancante dice il passo da fare. Logica pura:
   riceve un contesto già letto e non configura servizi, non invia messaggi e
   non modifica l'archivio. */

const readiness = require('./readiness.js');
const drillBook = require('./restore-drill.js');

const MONITOR_RECEIPT_MINUTES = 120;

function clean(value, max) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max || 300);
}

function isoTime(at) {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return '';
  return new Date(value).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function ageHours(at, now) {
  const value = Number(at);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.max(0, Math.round((Number(now) - value) / 3600000));
}

function item(id, label, ok, value, detail, step) {
  return {
    id: id,
    label: label,
    status: ok ? 'ok' : 'missing',
    ok: !!ok,
    value: clean(value, 160),
    detail: clean(detail, 300),
    step: ok ? '' : clean(step, 300)
  };
}

function build(context, options) {
  const ctx = context && typeof context === 'object' ? context : {};
  const opts = options && typeof options === 'object' ? options : {};
  const now = Number(opts.now) > 0 ? Number(opts.now) : Date.now();
  const items = [];

  /* 1. Chiavi Supabase */
  const supabase = ctx.supabase && typeof ctx.supabase === 'object' ? ctx.supabase : {};
  const supabaseOk = supabase.configured === true;
  const supabasePresence = [
    'SUPABASE_URL ' + (supabase.url ? 'presente' : 'assente'),
    'SUPABASE_SERVICE_KEY ' + (supabase.key ? 'presente' : 'assente')
  ].join(' · ');
  items.push(item(
    'supabase',
    'Chiavi Supabase',
    supabaseOk,
    supabaseOk ? 'presenti' : (supabase.url && supabase.key ? 'da correggere' : 'da impostare'),
    supabaseOk
      ? 'SUPABASE_URL e SUPABASE_SERVICE_KEY presenti: archivio Supabase attivo.'
      : supabasePresence + (supabase.error ? ' · ' + supabase.error : ''),
    supabase.url && supabase.key
      ? 'Correggi SUPABASE_URL e SUPABASE_SERVICE_KEY nelle variabili d’ambiente del servizio (Render → Environment) e riavvia.'
      : 'Imposta SUPABASE_URL e SUPABASE_SERVICE_KEY nelle variabili d’ambiente del servizio (Render → Environment) e riavvia.'
  ));

  /* 2. Chiave di cifratura */
  const cryptoBox = ctx.crypto && typeof ctx.crypto === 'object' ? ctx.crypto : {};
  const cryptoOk = cryptoBox.configured === true;
  const cryptoSource = String(cryptoBox.source || '');
  items.push(item(
    'crypto',
    'Chiave di cifratura',
    cryptoOk,
    cryptoOk ? (cryptoSource === 'derived' ? 'presente (derivata)' : 'presente') : 'da impostare',
    cryptoOk
      ? (cryptoSource === 'derived'
        ? 'Chiave presente ma derivata dalla chiave di servizio Supabase: imposta FC_SECRET_KEY per una chiave dedicata e ruotabile.'
        : 'FC_SECRET_KEY presente: i dati sanitari sono cifrati a riposo.')
      : (clean(cryptoBox.error, 180) || 'FC_SECRET_KEY assente e nessuna chiave di servizio da cui derivarla.'),
    'Imposta FC_SECRET_KEY (64 caratteri esadecimali oppure base64 di 32 byte) nelle variabili d’ambiente del servizio e riavvia.'
  ));

  /* 3. Amministratore e account staff */
  const accounts = ctx.accounts && typeof ctx.accounts === 'object' ? ctx.accounts : {};
  const adminOk = accounts.admin === true;
  const staffCount = Math.max(0, Number(accounts.staff) || 0);
  const accountsOk = adminOk && staffCount > 0;
  const accountSteps = [];
  if (!adminOk) accountSteps.push('crea la password dell’amministratore (ADMIN_PASSWORD oppure «Configura ora l’amministratore» alla pagina di accesso)');
  if (staffCount <= 0) accountSteps.push('crea almeno un account staff in Amministrazione → Staff oppure imposta COACH_PASSWORD per il coach iniziale');
  items.push(item(
    'accounts',
    'Amministratore e account staff',
    accountsOk,
    accountsOk ? 'presenti' : 'da completare',
    'Amministratore: ' + (adminOk ? 'presente' : 'assente') + ' · Account staff attivi: ' + staffCount,
    'Prima della consegna ' + accountSteps.join('; ') + '.'
  ));

  /* 4. Backup o ripristino recente */
  const backup = ctx.backup && typeof ctx.backup === 'object' ? ctx.backup : {};
  const lastBackupAt = Number(backup.lastBackupAt) || 0;
  const restoreAt = Number(backup.restoreAt) || 0;
  const backupRecent = lastBackupAt > 0 && now - lastBackupAt <= readiness.OPS_WINDOWS.backupRecentMs;
  const restoreRecent = restoreAt > 0 && backup.restoreOk === true &&
    now - restoreAt <= drillBook.MAX_AGE_HOURS * 3600000;
  const backupOk = backupRecent || restoreRecent;
  const backupParts = [];
  if (lastBackupAt > 0) {
    backupParts.push('ultima copia ' + isoTime(lastBackupAt) + ' (' + ageHours(lastBackupAt, now) + ' ore fa)');
  }
  if (restoreAt > 0) {
    backupParts.push('prova di ripristino ' + (backup.restoreOk === true ? 'riuscita' : 'non riuscita') +
      ' ' + isoTime(restoreAt) + ' (' + ageHours(restoreAt, now) + ' ore fa)');
  }
  items.push(item(
    'backup',
    'Backup o ripristino recente',
    backupOk,
    backupOk
      ? (backupRecent ? 'copia recente' : 'prova di ripristino recente')
      : (lastBackupAt || restoreAt ? 'da aggiornare' : 'nessuna prova recente'),
    backupParts.length ? backupParts.join(' · ') : 'Nessuna copia o prova di ripristino registrata.',
    'Esegui una copia di sicurezza in Amministrazione → Backup oppure la prova di ripristino e verifica che sia recente (copia entro ' +
      Math.round(readiness.OPS_WINDOWS.backupRecentMs / 3600000) + ' ore, prova entro ' + drillBook.MAX_AGE_HOURS + ' ore).'
  ));

  /* 5. Monitoraggio con ultima ricevuta */
  const monitoring = ctx.monitoring && typeof ctx.monitoring === 'object' ? ctx.monitoring : {};
  const probes = monitoring.probes && typeof monitoring.probes === 'object' ? monitoring.probes : {};
  /* La ricevuta di monitoraggio è un controllo su /readyz, /opsz o /api/ping:
     /healthz da solo può essere la sonda della piattaforma di hosting. */
  const probeCount = ['readyz', 'opsz', 'ping'].reduce(function (sum, key) {
    return sum + Math.max(0, Number(probes[key]) || 0);
  }, 0);
  const lastProbeAt = Number(probes.lastAt) || 0;
  const lastProbeMinutes = lastProbeAt > 0 ? Math.max(0, Math.round((now - lastProbeAt) / 60000)) : null;
  const probeFresh = lastProbeAt > 0 && now - lastProbeAt <= MONITOR_RECEIPT_MINUTES * 60000;
  const monitorOk = probeCount > 0 && probeFresh;
  const probeDetail = probeCount > 0
    ? 'Controlli ricevuti dall’avvio: /opsz ' + (Number(probes.opsz) || 0) +
      ', /readyz ' + (Number(probes.readyz) || 0) +
      ', /ping ' + (Number(probes.ping) || 0) +
      ' · /healthz ' + (Number(probes.healthz) || 0) +
      ' · ultima ricevuta ' + (lastProbeAt > 0 ? isoTime(lastProbeAt) : 'senza ora') +
      (lastProbeMinutes != null ? ' (' + lastProbeMinutes + ' minuti fa)' : '') +
      (probes.lastPath ? ' su ' + clean(probes.lastPath, 40) : '')
    : 'Nessuna ricevuta di controllo su /opsz, /readyz o /api/ping dall’avvio. La ricevuta si azzera al riavvio dell’istanza.';
  items.push(item(
    'monitoring',
    'Monitoraggio con ultima ricevuta',
    monitorOk,
    monitorOk
      ? 'ricevuta recente'
      : (probeCount > 0 ? 'ricevuta vecchia' : 'nessuna ricevuta'),
    probeDetail,
    probeCount > 0
      ? 'Controlla che il monitoraggio esterno sia attivo e chiami il servizio (GitHub Actions → Monitor esterno oppure una sonda su /opsz): l’ultima ricevuta è più vecchia di ' + MONITOR_RECEIPT_MINUTES + ' minuti.'
      : 'Configura e avvia il monitoraggio esterno (GitHub Actions → Monitor esterno oppure una sonda su /opsz): la ricevuta compare dopo il primo controllo.'
  ));

  /* 6. Email verificata oppure dichiarata facoltativa */
  const email = ctx.email && typeof ctx.email === 'object' ? ctx.email : {};
  const emailVerified = email.configured === true && email.verified === true;
  const emailConfigured = email.configured === true;
  items.push(item(
    'email',
    'Email verificata o facoltativa',
    true,
    emailVerified ? 'verificata' : 'facoltativa',
    emailVerified
      ? 'Email configurata e dominio verificato.'
      : (emailConfigured
        ? 'Email configurata ma dominio non verificato: resta facoltativa e non promette consegna.'
        : 'Email non configurata: dichiarata facoltativa, gli avvisi restano in app (e sugli altri canali scelti).'),
    ''
  ));

  /* 7. Canali scelti */
  const channelBox = ctx.channels && typeof ctx.channels === 'object' ? ctx.channels : {};
  const configuredChannels = Array.isArray(channelBox.configured)
    ? channelBox.configured.map(function (name) { return clean(name, 30); }).filter(Boolean) : [];
  const chosenChannels = Array.isArray(channelBox.chosen)
    ? channelBox.chosen.map(function (name) { return clean(name, 30); }).filter(Boolean) : [];
  const channelsOk = configuredChannels.length > 0 || chosenChannels.length > 0;
  items.push(item(
    'channels',
    'Canali scelti',
    channelsOk,
    channelsOk
      ? (chosenChannels.length ? 'scelti: ' + chosenChannels.join(', ') : 'configurati: ' + configuredChannels.join(', '))
      : 'nessun canale scelto',
    'Configurati sul server: ' + (configuredChannels.length ? configuredChannels.join(', ') : 'nessuno') +
      ' · Scelti dalle persone: ' + (chosenChannels.length ? chosenChannels.join(', ') : 'nessuno') +
      ' · App sempre attiva.',
    'Scegli almeno un canale di notifica in Canali e notifiche o Profilo (Telegram, WhatsApp o Web Push; l’email è facoltativa) e imposta il recapito.'
  ));

  /* 8. Versione e schema allineati */
  const version = ctx.version && typeof ctx.version === 'object' ? ctx.version : {};
  const appVersion = clean(version.app, 40);
  const packageVersion = clean(version.package, 40);
  const schema = Number(version.schema) || 0;
  const currentSchema = Number(version.currentSchema) || 0;
  const archiveTooNew = version.archiveTooNew && typeof version.archiveTooNew === 'object'
    ? version.archiveTooNew : null;
  const versionOk = !!appVersion && appVersion === packageVersion &&
    schema > 0 && schema === currentSchema && !archiveTooNew;
  const versionSteps = [];
  if (!appVersion || appVersion !== packageVersion) {
    versionSteps.push('pubblica o riavvia l’immagine aggiornata: la versione in esecuzione (' + (appVersion || 'assente') + ') non corrisponde a package.json (' + (packageVersion || 'assente') + ')');
  }
  if (archiveTooNew) {
    versionSteps.push('l’archivio è più nuovo del codice (schema v' + (Number(archiveTooNew.archive) || 0) + ' contro v' + (Number(archiveTooNew.server) || currentSchema) + '): pubblica la versione aggiornata del servizio');
  } else if (schema !== currentSchema) {
    versionSteps.push('allinea lo schema dell’archivio: in esecuzione v' + schema + ', atteso v' + currentSchema + ' (apri l’app come amministratore per completare la migrazione e riavvia)');
  }
  items.push(item(
    'version',
    'Versione e schema allineati',
    versionOk,
    versionOk ? 'allineati' : 'da allineare',
    'Versione in esecuzione: ' + (appVersion || 'assente') + ' · package.json: ' + (packageVersion || 'assente') +
      ' · schema archivio: v' + schema + ' · schema atteso: v' + currentSchema +
      (archiveTooNew ? ' · archivio più nuovo del codice' : ''),
    'Prima della consegna ' + versionSteps.join('; ') + '.'
  ));

  const passed = items.filter(function (row) { return row.ok; }).length;
  const missing = items.filter(function (row) { return !row.ok; }).map(function (row) { return row.id; });
  return {
    checkedAt: now,
    total: items.length,
    ok: passed,
    missingCount: items.length - passed,
    ready: passed === items.length,
    missing: missing,
    items: items,
    summary: passed === items.length
      ? 'Tutte le ' + items.length + ' voci sono in ordine: installazione pronta per la consegna.'
      : passed + ' di ' + items.length + ' voci in ordine · ' + (items.length - passed) + ' da completare prima della consegna.'
  };
}

module.exports = {
  MONITOR_RECEIPT_MINUTES: MONITOR_RECEIPT_MINUTES,
  build: build
};
