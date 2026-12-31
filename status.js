'use strict';

/* Stato del sistema: i numeri che ci sono diventano righe leggibili, con una
   soglia dichiarata e uno stato. Tre stati soltanto — «ok», «attenzione»,
   «guasto» — più «spento» per i servizi facoltativi che non sono configurati:
   un servizio spento non è un guasto, e non va colorato di rosso.
   Logica pura: riceve i numeri, non li va a cercare. */

const HOUR = 60 * 60 * 1000;
const { MEMORY_THRESHOLD_MB } = require('./readiness');

function ageHours(at, now) {
  const value = Number(at) || 0;
  if (!value) return null;
  const reference = Number(now) || Date.now();
  return Math.max(0, Math.round((reference - value) / HOUR));
}

function row(key, label, state, value, hint) {
  return { key: key, label: label, state: state, value: String(value == null ? '' : value), hint: String(hint || '') };
}

/* `metrics` arriva dal server: versione, uptime, ultimo lavoro periodico,
   archivio, email, quote, errori del client, ultima copia. Le soglie sono
   parametri, così il test prova il confine e non la data di oggi. */
function build(metrics, options) {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const opts = options && typeof options === 'object' ? options : {};
  const now = Number(opts.now) || Date.now();
  const workStale = Number(opts.workStaleHours) > 0 ? Number(opts.workStaleHours) : 2;
  const backupStale = Number(opts.backupStaleHours) > 0 ? Number(opts.backupStaleHours) : 48;
  const rows = [];

  rows.push(row('versione', 'Versione in esecuzione', 'ok', m.version || 'non dichiarata', 'Quella pubblicata adesso.'));

  const uptime = Number(m.uptimeMinutes);
  rows.push(row('uptime', 'In esecuzione da', 'ok', Number.isFinite(uptime) ? uptime + (uptime === 1 ? ' minuto' : ' minuti') : 'non misurato', 'Da quando il processo è partito.'));

  /* Memoria dell'istanza: RSS e heap usato in MB, con la soglia dichiarata.
     Oltre la soglia la riga diventa «attenzione» e dice di quanto si è passati. */
  const memory = m.memory && typeof m.memory === 'object' ? m.memory : {};
  const rssMb = Number(memory.rssMb);
  const heapUsedMb = Number(memory.heapUsedMb);
  const memoryKnown = Number.isFinite(rssMb) && Number.isFinite(heapUsedMb);
  const memoryThreshold = Number(memory.thresholdMb) > 0 ? Number(memory.thresholdMb) : MEMORY_THRESHOLD_MB;
  const memoryOver = memoryKnown && (memory.over === true || rssMb > memoryThreshold || heapUsedMb > memoryThreshold);
  rows.push(row('memoria', 'Memoria dell’istanza', memoryKnown ? (memoryOver ? 'attenzione' : 'ok') : 'spento',
    memoryKnown ? 'RSS ' + rssMb + ' MB · heap ' + heapUsedMb + ' MB' : 'non misurata',
    memoryOver
      ? (memory.warning || ('Oltre la soglia dichiarata di ' + memoryThreshold + ' MB')) + ' · soglia ' + memoryThreshold + ' MB'
      : 'Soglia dichiarata ' + memoryThreshold + ' MB fra RSS e heap usato: oltre la riga diventa «attenzione».'));

  const storage = m.storage && typeof m.storage === 'object' ? m.storage : {};
  const storageState = storage.ready === false ? 'guasto' : (storage.configured === false ? 'attenzione' : 'ok');
  rows.push(row('archivio', 'Archivio', storageState,
    storage.label || (storage.configured === false ? 'file locale' : 'Supabase'),
    storage.configured === false ? 'Senza Supabase l’archivio vive nel container e si perde al riavvio.' : 'Lo stato condiviso è sul servizio esterno.'));

  const workAge = ageHours(m.lastWorkAt, now);
  rows.push(row('lavoro', 'Lavoro periodico', workAge === null ? 'attenzione' : (workAge > workStale ? 'attenzione' : 'ok'),
    workAge === null ? 'mai eseguito' : 'ultima volta ' + workAge + ' h fa',
    workAge === null ? 'Promemoria, scadenze e riepiloghi non sono ancora partiti.' : 'Promemoria, scadenze e riepiloghi girano con la sveglia del servizio.'));

  const backupAge = ageHours(m.lastBackupAt, now);
  rows.push(row('backup', 'Ultima copia', backupAge === null ? 'attenzione' : (backupAge > backupStale ? 'attenzione' : 'ok'),
    backupAge === null ? 'nessuna copia registrata' : 'ultima ' + backupAge + ' h fa',
    backupAge === null || backupAge > backupStale ? 'Una copia vecchia è meglio di nessuna, ma non è una copia di oggi.' : 'Copia recente registrata.'));

  const email = m.email && typeof m.email === 'object' ? m.email : {};
  /* «ok» solo se configurata **e** verificata: un'email non verificata non è
     un canale pronto, non promette consegna e non colora di rosso — resta
     facoltativa. */
  const emailReady = email.configured === true && email.verified === true;
  rows.push(row('email', 'Email', emailReady ? 'ok' : 'spento',
    emailReady ? (email.provider || 'configurata') + ' · verificata'
      : (email.configured === true ? 'da verificare' : 'non configurata'),
    emailReady
      ? 'Gli atleti possono ricevere i messaggi anche fuori dall’app. L’email resta facoltativa.'
      : (email.configured === true
        ? 'La chiave c’è, ma il dominio non è verificato: la consegna è limitata all’indirizzo del titolare. Gli avvisi arrivano nell’app (su Telegram se collegato).'
        : 'Senza email le notifiche restano dentro l’app (e su Telegram o WhatsApp se collegati).')));

  /* Cifratura dei dati sanitari a riposo: una riga che dice la verità, cioè se
     la chiave c'è e quanti campi sono sigillati. Se il server non passa il dato
     («spento») la riga non diventa rossa, ma non finge nemmeno che sia attiva. */
  const crypto = m.crypto && typeof m.crypto === 'object' ? m.crypto : {};
  const cryptoState = crypto.configured === true ? 'ok' : (crypto.configured === false ? 'attenzione' : 'spento');
  rows.push(row('cifratura', 'Dati sanitari a riposo', cryptoState,
    crypto.configured === true
      ? 'cifrati' + (Number(crypto.sealed) > 0 ? ' · ' + Number(crypto.sealed) + ' campi' : '')
      : (crypto.configured === false ? 'non cifrati' : 'non dichiarata'),
    crypto.configured === false
      ? 'Senza chiave esami, visite, infortuni, referti e misure sanitarie restano in chiaro nell’archivio: imposta FC_SECRET_KEY.'
      : 'Esami, visite, infortuni, referti e misure sanitarie (parametri, check-in, circonferenze, BIA, ciclo importato) sono sigillati nell’archivio (AES-256-GCM).'));

  const quotas = m.quotas && typeof m.quotas === 'object' ? m.quotas : {};  const alarmed = Number(quotas.alarmed) || 0;
  const full = Number(quotas.full) || 0;
  rows.push(row('quote', 'Quote', full ? 'guasto' : (alarmed ? 'attenzione' : 'ok'),
    full ? full + ' al tetto' : (alarmed ? alarmed + ' vicine al tetto' : 'tutte sotto il tetto'),
    'Atleti, staff, alimenti, notifiche e proposte in attesa.'));

  const errors = Number(m.clientErrors) || 0;
  rows.push(row('client', 'Errori del client', errors ? 'attenzione' : 'ok',
    errors ? errors + ' segnalati' : 'nessuno segnalato',
    errors ? 'Sono gli errori JavaScript arrivati dall’app: si leggono in Amministrazione.' : 'Nessuna segnalazione dall’app.'));

  /* Recapito per le segnalazioni di sicurezza. «Spento» e non «guasto»: è una
     variabile facoltativa, ma finché manca chi trova un difetto non sa a chi
     scrivere, quindi la riga si legge invece di sparire. */
  const contact = m.securityContact && typeof m.securityContact === 'object' ? m.securityContact : {};
  rows.push(row('contatto', 'Contatto di sicurezza', contact.configured ? 'ok' : 'spento',
    contact.configured ? String(contact.contact || 'configurato') : 'non configurato',
    contact.configured
      ? 'È il recapito pubblicato in /.well-known/security.txt.'
      : 'Senza recapito il file di segnalazione non offre un contatto; si imposta nel pannello Sistema o con SECURITY_CONTACT.'));

  const issues = rows.filter(function (item) { return item.state === 'attenzione' || item.state === 'guasto'; });
  const state = rows.some(function (item) { return item.state === 'guasto'; }) ? 'guasto'
    : (issues.length ? 'attenzione' : 'ok');
  return { rows: rows, issues: issues.length, state: state, checkedAt: now };
}

/* Riscontri puntuali e di sola lettura. I valori mostrati non contengono credenziali. */
async function providers(input, fetcher) {
  const env = input.env || {};
  const sha = /^[a-f0-9]{40}$/i.test(env.RENDER_GIT_COMMIT || '') ? env.RENDER_GIT_COMMIT : '';
  const slug = 'quadrellif90-collab/fuel-coach';
  const github = row('github', 'GitHub', 'spento', 'Confronto da eseguire', 'Confronta il commit Render con main.');
  const resend = row('resend', 'Resend', 'spento', 'Non configurato', 'Serve il dominio del mittente e una chiave per leggere i domini.');
  const mail = input.mail || {};
  const from = (String(mail.from || '').match(/@([a-z0-9.-]+)(?:>|$)/i) || [])[1];
  if (mail.name === 'resend' && mail.key && from) {
    Object.assign(resend, { state: 'attenzione', value: 'Dominio da verificare', hint: from });
  }
  async function get(url, headers) {
    const response = await fetcher(url, { headers, signal: AbortSignal.timeout(4500), redirect: 'error' });
    if (!response.ok) return null;
    return response.json();
  }
  if (input.verify) await Promise.all([
    (async function () {
      if (!sha || env.RENDER_GIT_REPO_SLUG !== slug) {
        github.value = 'Commit Render assente';
        return;
      }
      try {
        const ref = await get('https://api.github.com/repos/' + slug + '/git/ref/heads/main',
          { Accept: 'application/vnd.github+json', 'User-Agent': 'Fuel-Coach' });
        const head = ref && ref.object && ref.object.sha;
        if (!/^[a-f0-9]{40}$/i.test(head || '')) throw new Error('Dati GitHub non disponibili');
        Object.assign(github, { state: head === sha ? 'ok' : 'attenzione', value: head === sha ? 'Allineato a main' : 'Commit diverso da main', hint: 'main ' + head.slice(0, 7) + ' · Render ' + sha.slice(0, 7) });
      } catch (_) { Object.assign(github, { state: 'attenzione', value: 'Verifica non disponibile' }); }
    })(),
    (async function () {
      if (resend.state !== 'attenzione') return;
      try {
        const domains = await get('https://api.resend.com/domains', { Authorization: 'Bearer ' + mail.key });
        if (!domains || !Array.isArray(domains.data)) throw new Error('Domini non disponibili');
        const match = domains.data.find(domain => String(domain.name || '').toLowerCase() === from.toLowerCase());
        if (!match && domains.has_more) { resend.value = 'Dominio non presente nella pagina'; return; }
        resend.state = match && match.status === 'verified' ? 'ok' : 'attenzione';
        resend.value = match && match.status === 'verified' ? 'Dominio verificato' : match ? 'Dominio non verificato' : 'Dominio mittente non trovato';
      } catch (_) { resend.value = 'Elenco domini non accessibile'; }
    })()
  ]);
  const render = row('render', 'Render', env.RENDER === 'true' ? 'ok' : 'spento',
    env.RENDER === 'true' ? 'Istanza attiva' : 'Ambiente locale',
    'Versione ' + input.version + (sha ? ' · ' + sha.slice(0, 7) : ''));
  const storage = input.storage || {};
  const supabase = row('supabase', 'Supabase', storage.configured ? (storage.ready ? 'ok' : 'guasto') : 'spento',
    storage.configured ? (storage.ready ? 'Archivio pronto' : 'Archivio non pronto') : 'Archivio locale',
    'Riscontro del collegamento usato dall’app.');
  const freeMilk = row('freemilk', 'FreeMilk', 'spento', 'Verifica nell’app', 'La preview privata non espone il commit a Fuel Coach.');
  return [github, render, supabase, resend, freeMilk];
}

module.exports = { build: build, ageHours: ageHours, providers: providers };
