'use strict';

/* Stato del sistema: i numeri che ci sono diventano righe leggibili, con una
   soglia dichiarata e uno stato. Tre stati soltanto — «ok», «attenzione»,
   «guasto» — più «spento» per i servizi facoltativi che non sono configurati:
   un servizio spento non è un guasto, e non va colorato di rosso.
   Logica pura: riceve i numeri, non li va a cercare. */

const HOUR = 60 * 60 * 1000;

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
  rows.push(row('email', 'Email', email.configured ? 'ok' : 'spento',
    email.configured ? (email.provider || 'configurata') : 'non configurata',
    email.configured ? 'Gli atleti possono ricevere i messaggi anche fuori dall’app.' : 'Senza email le notifiche restano dentro l’app (e su Telegram o WhatsApp se collegati).'));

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
      ? 'Senza chiave esami, visite, infortuni e nomi dei referti restano in chiaro nell’archivio: imposta FC_SECRET_KEY.'
      : 'Esami, visite, infortuni e nomi dei referti sono sigillati nell’archivio (AES-256-GCM).'));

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
      : 'Senza SECURITY_CONTACT il file di segnalazione non offre un recapito; si imposta fra le variabili del servizio.'));

  const issues = rows.filter(function (item) { return item.state === 'attenzione' || item.state === 'guasto'; });
  const state = rows.some(function (item) { return item.state === 'guasto'; }) ? 'guasto'
    : (issues.length ? 'attenzione' : 'ok');
  return { rows: rows, issues: issues.length, state: state, checkedAt: now };
}

module.exports = { build: build, ageHours: ageHours };
