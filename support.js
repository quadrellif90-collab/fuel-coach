'use strict';

/* Centro assistenza: FAQ per ruolo, contatti scelti dall'amministratore e
   richieste di assistenza. Logica pura, senza rete né accesso all'archivio:
   la usano il server, le migrazioni e le prove. Le risposte delle FAQ restano
   brevi e dicono solo ciò che l'app fa davvero; il testo libero delle richieste
   non viene mai arricchito con dati di salute. */

const CATEGORIES = Object.freeze([
  { key: 'accesso', label: 'Accesso', hint: 'Password, invito e sessione' },
  { key: 'diario', label: 'Diario', hint: 'Pasti, idratazione e importazione' },
  { key: 'notifiche', label: 'Notifiche', hint: 'Avvisi in app, Web Push, email e Telegram' },
  { key: 'backup', label: 'Backup', hint: 'Copia dei dati e ripristino' },
  { key: 'privacy', label: 'Privacy', hint: 'Consenso, esportazione e cancellazione' }
]);
const CATEGORY_KEYS = CATEGORIES.map(function (row) { return row.key; });
const ROLE_GROUPS = ['atleta', 'staff'];
const STAFF_ROLES = ['admin', 'coach', 'nutrizionista', 'nutricoach'];
const MAX_DESCRIPTION = 2000;
const MAX_REQUESTS = 1000;
const MAX_TECH_VERSION = 40;
const MAX_TECH_UA = 240;
const MAX_TECH_SCREEN = 20;
const MAX_TECH_ROUTE = 80;
const STATUSES = ['open', 'closed'];
const STATUS_LABELS = { open: 'Aperta', closed: 'Chiusa' };
const CONTACT_FIELDS = ['email', 'phone', 'url', 'hours', 'note'];
const CONTACT_LIMITS = { email: 120, phone: 60, url: 300, hours: 120, note: 500 };
const EMPTY_CONTACTS = Object.freeze({ email: '', phone: '', url: '', hours: '', note: '' });

const FAQ = Object.freeze([
  {
    id: 'faq-accesso-password-atleta',
    category: 'accesso',
    roles: ['atleta'],
    question: 'Ho dimenticato la password: come rientro?',
    answer: 'Chiedi al coach o all’amministratore: dalla scheda atleta possono impostarti una nuova password. Poi entra con il tuo nome utente e la nuova password.'
  },
  {
    id: 'faq-accesso-invito',
    category: 'accesso',
    roles: ['atleta'],
    question: 'Ho ricevuto un link di invito: cosa devo fare?',
    answer: 'Apri il link entro 72 ore, scegli la password e salva. Il link vale una volta sola: se è scaduto o già usato, chiedi allo staff di generarne un altro.'
  },
  {
    id: 'faq-accesso-sessione',
    category: 'accesso',
    roles: ['atleta', 'staff'],
    question: 'Perché mi viene chiesto di nuovo l’accesso?',
    answer: 'La sessione scade dopo il periodo impostato dall’amministratore. Cambiare password o uscire dal profilo chiude le sessioni aperte di quella persona.'
  },
  {
    id: 'faq-accesso-password-staff',
    category: 'accesso',
    roles: ['staff'],
    question: 'Come si reimposta la password di un account staff?',
    answer: 'L’amministratore può assegnarne una nuova da Amministrazione → Staff. Per la propria password si usa «Cambia la password» conoscendo quella attuale; il recupero dell’amministratore passa dal link monouso inviato per email.'
  },
  {
    id: 'faq-diario-pasto',
    category: 'diario',
    roles: ['atleta'],
    question: 'Come registro un pasto o un alimento?',
    answer: 'Apri Diario, scegli il pasto, cerca l’alimento e indica i grammi: la voce entra nel giorno. Puoi correggere la dose o eliminare la voce dalla stessa riga.'
  },
  {
    id: 'faq-diario-import',
    category: 'diario',
    roles: ['atleta'],
    question: 'Come importo il diario da un’altra app?',
    answer: 'In Diario → Importa da un’altra app carichi un CSV esportato da MyFitnessPal, Cronometer o Yazio. In alternativa puoi generare il token personale per i servizi esterni dalla stessa scheda.'
  },
  {
    id: 'faq-diario-consenso',
    category: 'diario',
    roles: ['atleta'],
    question: 'Perché il check-in non si salva?',
    answer: 'Peso, sonno e altri dati di benessere richiedono il consenso ai dati di salute: accettalo dal Profilo → Consenso ai dati di salute (o dalla scheda Salute) e riprova.'
  },
  {
    id: 'faq-diario-dieta',
    category: 'diario',
    roles: ['staff'],
    question: 'Chi modifica la dieta e il diario di un atleta?',
    answer: 'Con la separazione dei compiti accesa, schemi, alimenti, ricette e base calorica sono del nutrizionista (o nutricoach/amministratore), mentre carichi e obiettivo peso sono del coach. Tutto lo staff legge.'
  },
  {
    id: 'faq-notifiche-canali',
    category: 'notifiche',
    roles: ['atleta'],
    question: 'Perché non arrivano gli avvisi sul telefono?',
    answer: 'Gli avvisi nell’app arrivano sempre. Per email, Telegram o WhatsApp serve un canale attivo configurato in Profilo → Canali. Il Web Push dipende dal browser e dal permesso concesso.'
  },
  {
    id: 'faq-notifiche-amministratore',
    category: 'notifiche',
    roles: ['staff'],
    question: 'Come si prova un canale di notifica?',
    answer: 'Da Canali si sceglie il proprio recapito e si usa la prova di invio. L’email richiede la chiave del fornitore configurata dall’amministratore; Telegram e WhatsApp richiedono la configurazione del servizio.'
  },
  {
    id: 'faq-backup-copia',
    category: 'backup',
    roles: ['staff'],
    question: 'Come faccio una copia dei dati?',
    answer: 'Dal menu Backup si scarica una copia JSON dell’archivio, senza credenziali. L’amministratore vede anche storico, copie giornaliere e prova di ripristino in Amministrazione → Backup.'
  },
  {
    id: 'faq-backup-ripristino',
    category: 'backup',
    roles: ['staff'],
    question: 'Come si ripristina una copia?',
    answer: 'Il ripristino è dell’amministratore: Amministrazione → Backup, scelta la copia e scritta la conferma. Prima di sostituire i dati viene salvata una copia pre-ripristino per tornare indietro.'
  },
  {
    id: 'faq-backup-dati-atleta',
    category: 'backup',
    roles: ['atleta'],
    question: 'Posso scaricare una copia dei miei dati?',
    answer: 'Sì: Profilo → Dati, note e privacy → «Scarica i miei dati» salva un file JSON con il tuo profilo, senza credenziali né token.'
  },
  {
    id: 'faq-privacy-salute',
    category: 'privacy',
    roles: ['atleta'],
    question: 'Chi vede i miei dati di salute?',
    answer: 'Li vede lo staff dell’installazione per seguire il tuo percorso. Peso, sonno, misure e diario del ciclo richiedono il consenso ai dati di salute e restano nell’archivio dell’installazione; non escono verso servizi esterni salvo quelli che colleghi tu.'
  },
  {
    id: 'faq-privacy-cancellazione',
    category: 'privacy',
    roles: ['atleta'],
    question: 'Come cancello i miei dati?',
    answer: 'Da Profilo → Dati, note e privacy → «Elimina i miei dati» servono la tua password e la parola ELIMINA. L’operazione non si annulla e lascia una ricevuta con i soli conteggi.'
  },
  {
    id: 'faq-privacy-richieste',
    category: 'privacy',
    roles: ['atleta', 'staff'],
    question: 'Chi vede le richieste di assistenza?',
    answer: 'Le vede chi le invia e lo staff autorizzato dell’installazione. Il testo libero può contenere dati che scegli tu: scrivi solo ciò che serve. I dati tecnici allegati sono facoltativi e non includono peso, sonno o altri dati di salute.'
  },
  {
    id: 'faq-privacy-staff',
    category: 'privacy',
    roles: ['staff'],
    question: 'Cosa vede lo staff dei dati di un atleta?',
    answer: 'Tutto lo staff legge gli atleti, ma le scritture seguono ruoli e separazione dei compiti. I dati di salute si leggono e si registrano con il consenso dell’atleta; il registro delle operazioni non conserva contenuti di messaggi né dati clinici.'
  }
]);

function roleGroup(role) {
  if (role === 'atleta') return 'atleta';
  if (STAFF_ROLES.indexOf(String(role || '')) >= 0) return 'staff';
  return '';
}

function categoryOf(key) {
  return CATEGORIES.find(function (row) { return row.key === key; }) || null;
}

function categoryLabel(key) {
  var found = categoryOf(key);
  return found ? found.label : String(key || '');
}

function normalizeText(value) {
  var text = String(value == null ? '' : value).toLowerCase();
  try { text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); } catch (e) { /* testo senza normalizzazione */ }
  return text.replace(/\s+/g, ' ').trim();
}

/* FAQ visibili a un ruolo, filtrate per categoria e ricerca (facoltativi).
   Senza ruolo riconosciuto l'elenco è vuoto: la schermata dice cosa manca. */
function faqFor(role, options) {
  var opts = options && typeof options === 'object' ? options : {};
  var group = roleGroup(role);
  if (!group) return [];
  var category = String(opts.category || '').trim();
  var query = normalizeText(opts.query);
  return FAQ.filter(function (row) {
    if (!row || !row.roles || row.roles.indexOf(group) < 0) return false;
    if (category && row.category !== category) return false;
    if (!query) return true;
    var haystack = normalizeText([
      row.question, row.answer, categoryLabel(row.category),
      (categoryOf(row.category) && categoryOf(row.category).hint) || ''
    ].join(' '));
    return haystack.indexOf(query) >= 0;
  }).map(function (row) {
    return {
      id: row.id,
      category: row.category,
      categoryLabel: categoryLabel(row.category),
      question: row.question,
      answer: row.answer
    };
  });
}

function normalizeContacts(raw) {
  var source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  var out = {};
  CONTACT_FIELDS.forEach(function (field) {
    var value = typeof source[field] === 'string' ? source[field].trim() : '';
    value = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
    out[field] = value.slice(0, CONTACT_LIMITS[field]);
  });
  return out;
}

function cleanContacts(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'contatti non validi' };
  var contacts = normalizeContacts(raw);
  var tooLong = null;
  CONTACT_FIELDS.forEach(function (field) {
    var value = typeof raw[field] === 'string' ? raw[field].trim() : '';
    if (value.length > CONTACT_LIMITS[field]) {
      tooLong = field;
      return;
    }
    contacts[field] = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
  });
  if (tooLong) {
    var labels = { email: 'email', phone: 'telefono', url: 'link', hours: 'orari', note: 'nota' };
    return { error: 'il campo ' + (labels[tooLong] || tooLong) + ' è troppo lungo (massimo ' + CONTACT_LIMITS[tooLong] + ' caratteri)' };
  }
  if (contacts.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contacts.email)) {
    return { error: 'indirizzo email non valido' };
  }
  if (contacts.phone && !/^[0-9+().\-\s]{5,60}$/.test(contacts.phone)) {
    return { error: 'numero di telefono non valido' };
  }
  if (contacts.url) {
    var parsed = null;
    try { parsed = new URL(contacts.url); } catch (e) { parsed = null; }
    if (!parsed || !/^https?:$/.test(parsed.protocol)) {
      return { error: 'il link deve iniziare con https:// o http://' };
    }
  }
  return { contacts: contacts };
}

function hasContacts(raw) {
  var contacts = normalizeContacts(raw);
  return CONTACT_FIELDS.some(function (field) { return !!contacts[field]; });
}

function publicContacts(raw) {
  return normalizeContacts(raw);
}

function cleanScreen(value) {
  var text = String(value == null ? '' : value).trim();
  return /^\d{2,5}x\d{2,5}$/.test(text) ? text.slice(0, MAX_TECH_SCREEN) : '';
}

function cleanRoute(value) {
  var text = String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return text.slice(0, MAX_TECH_ROUTE);
}

/* Solo i quattro dati tecnici dichiarati: anche se il client manda peso, sonno
   o HRV dentro `technical`, qui non passano. */
function cleanTechnical(input, context) {
  var source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  var ctx = context && typeof context === 'object' ? context : {};
  return {
    appVersion: String(ctx.appVersion == null ? '' : ctx.appVersion).slice(0, MAX_TECH_VERSION),
    userAgent: String(ctx.userAgent == null ? '' : ctx.userAgent).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, MAX_TECH_UA),
    screen: cleanScreen(source.screen),
    route: cleanRoute(source.route)
  };
}

function cleanRequestInput(body) {
  var source = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  var category = String(source.category == null ? '' : source.category).trim();
  if (CATEGORY_KEYS.indexOf(category) < 0) {
    return { error: 'scegli una categoria tra accesso, diario, notifiche, backup e privacy' };
  }
  var description = String(source.description == null ? '' : source.description)
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  if (!description) return { error: 'descrivi la richiesta' };
  if (description.length > MAX_DESCRIPTION) {
    return { error: 'descrizione troppo lunga (massimo ' + MAX_DESCRIPTION + ' caratteri)' };
  }
  var includeTechnical = false;
  if (source.includeTechnical !== undefined) {
    if (typeof source.includeTechnical !== 'boolean') {
      return { error: 'consenso ai dati tecnici non valido' };
    }
    includeTechnical = source.includeTechnical;
  }
  return { value: { category: category, description: description, includeTechnical: includeTechnical } };
}

function requesterKeyOf(requester) {
  var source = requester && typeof requester === 'object' ? requester : {};
  if (source.role === 'atleta') return 'athlete:' + String(source.athleteId || '');
  return 'staff:' + String(source.staffId || source.role || '');
}

function buildRequest(options) {
  var opts = options && typeof options === 'object' ? options : {};
  var input = opts.input && typeof opts.input === 'object' ? opts.input : {};
  var requester = opts.requester && typeof opts.requester === 'object' ? opts.requester : {};
  var at = Number(opts.at) || Date.now();
  var row = {
    id: String(opts.id || ''),
    requesterKey: requesterKeyOf(requester),
    requesterRole: String(requester.role || ''),
    requesterName: String(requester.name || '').slice(0, 120),
    athleteId: requester.role === 'atleta' ? String(requester.athleteId || '') : '',
    staffId: requester.role === 'atleta' ? '' : String(requester.staffId || ''),
    category: input.category,
    description: input.description,
    includeTechnical: input.includeTechnical === true,
    status: 'open',
    createdAt: at,
    updatedAt: at,
    closedAt: 0,
    closedBy: ''
  };
  if (row.includeTechnical) row.technical = cleanTechnical(opts.technical, opts.technical);
  return row;
}

function normalizeStored(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  var id = String(raw.id || '').trim();
  var category = String(raw.category || '').trim();
  var description = String(raw.description == null ? '' : raw.description).trim();
  if (!id || CATEGORY_KEYS.indexOf(category) < 0 || !description) return null;
  var status = STATUSES.indexOf(String(raw.status || '')) >= 0 ? String(raw.status) : 'open';
  var includeTechnical = raw.includeTechnical === true;
  var row = {
    id: id.slice(0, 80),
    requesterKey: String(raw.requesterKey || '').slice(0, 120),
    requesterRole: String(raw.requesterRole || '').slice(0, 40),
    requesterName: String(raw.requesterName || '').slice(0, 120),
    athleteId: String(raw.athleteId || '').slice(0, 120),
    staffId: String(raw.staffId || '').slice(0, 120),
    category: category,
    description: description.slice(0, MAX_DESCRIPTION),
    includeTechnical: includeTechnical,
    status: status,
    createdAt: Number(raw.createdAt) || 0,
    updatedAt: Number(raw.updatedAt) || Number(raw.createdAt) || 0,
    closedAt: Number(raw.closedAt) || 0,
    closedBy: String(raw.closedBy || '').slice(0, 120)
  };
  if (includeTechnical) row.technical = cleanTechnical(raw.technical, raw.technical);
  return row;
}

function normalizeSupport(raw) {
  var source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  var requests = Array.isArray(source.requests) ? source.requests : [];
  return {
    contacts: normalizeContacts(source.contacts),
    requests: requests.map(normalizeStored).filter(Boolean).slice(-MAX_REQUESTS)
  };
}

function publicRequest(row) {
  if (!row || typeof row !== 'object') return null;
  var out = {
    id: row.id,
    category: row.category,
    categoryLabel: categoryLabel(row.category),
    description: row.description,
    includeTechnical: row.includeTechnical === true,
    status: row.status === 'closed' ? 'closed' : 'open',
    createdAt: Number(row.createdAt) || 0,
    updatedAt: Number(row.updatedAt) || 0,
    closedAt: Number(row.closedAt) || 0,
    closedBy: String(row.closedBy || ''),
    requesterRole: String(row.requesterRole || ''),
    requesterName: String(row.requesterName || '')
  };
  out.statusLabel = STATUS_LABELS[out.status];
  if (out.includeTechnical) out.technical = cleanTechnical(row.technical, row.technical);
  return out;
}

/* Visibilità: lo staff autorizzato vede tutte le richieste; l'atleta solo le
   proprie. Un ruolo sconosciuto non vede niente. */
function visibleRequests(requests, viewer) {
  var list = Array.isArray(requests) ? requests : [];
  var who = viewer && typeof viewer === 'object' ? viewer : {};
  var rows;
  if (who.isStaff === true) rows = list.filter(Boolean);
  else if (who.role === 'atleta') rows = list.filter(function (row) { return row && row.athleteId === String(who.athleteId || ''); });
  else rows = [];
  return rows.map(publicRequest).filter(Boolean);
}

function applyStatus(row, status, options) {
  if (!row || typeof row !== 'object') return null;
  if (STATUSES.indexOf(String(status || '')) < 0) return null;
  var opts = options && typeof options === 'object' ? options : {};
  var at = Number(opts.at) || Date.now();
  return Object.assign({}, row, {
    status: status,
    updatedAt: at,
    closedAt: status === 'closed' ? at : 0,
    closedBy: status === 'closed' ? String(opts.by || '').slice(0, 120) : ''
  });
}

function removeForAthlete(state, athleteId) {
  var id = String(athleteId || '');
  if (!state || !state.support || !Array.isArray(state.support.requests)) return 0;
  var before = state.support.requests.length;
  state.support.requests = state.support.requests.filter(function (row) {
    return !row || String(row.athleteId || '') !== id;
  });
  return before - state.support.requests.length;
}

module.exports = {
  CATEGORIES: CATEGORIES,
  CATEGORY_KEYS: CATEGORY_KEYS,
  ROLE_GROUPS: ROLE_GROUPS,
  MAX_DESCRIPTION: MAX_DESCRIPTION,
  MAX_REQUESTS: MAX_REQUESTS,
  STATUSES: STATUSES,
  STATUS_LABELS: STATUS_LABELS,
  CONTACT_FIELDS: CONTACT_FIELDS,
  EMPTY_CONTACTS: EMPTY_CONTACTS,
  FAQ: FAQ,
  roleGroup: roleGroup,
  categoryOf: categoryOf,
  categoryLabel: categoryLabel,
  normalizeText: normalizeText,
  faqFor: faqFor,
  normalizeContacts: normalizeContacts,
  cleanContacts: cleanContacts,
  hasContacts: hasContacts,
  publicContacts: publicContacts,
  cleanScreen: cleanScreen,
  cleanRoute: cleanRoute,
  cleanTechnical: cleanTechnical,
  cleanRequestInput: cleanRequestInput,
  requesterKeyOf: requesterKeyOf,
  buildRequest: buildRequest,
  normalizeStored: normalizeStored,
  normalizeSupport: normalizeSupport,
  publicRequest: publicRequest,
  visibleRequests: visibleRequests,
  applyStatus: applyStatus,
  removeForAthlete: removeForAthlete
};
