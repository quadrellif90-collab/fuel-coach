-- Fuel Coach: tabella che conserva lo stato dell'app (foods, schemes, athletes, auth).
-- Eseguire una sola volta nel SQL Editor del progetto Supabase.

create table if not exists fuel_state (
  id integer primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Accesso chiuso ai ruoli pubblici: il server usa la chiave service_role, che lo bypassa.
alter table fuel_state enable row level security;

-- Storico dei salvataggi: una copia dello stato ogni pochi minuti, per poter
-- tornare indietro se un salvataggio sovrascrive qualcosa. Il server elimina
-- automaticamente le copie più vecchie di 90 giorni.
-- Se questa tabella non esiste l'app funziona lo stesso: gli snapshot vengono
-- semplicemente saltati.
create table if not exists fuel_state_history (
  id bigserial primary key,
  snapshot jsonb not null,
  schema_version integer not null default 1,
  created_at timestamptz not null default now()
);

alter table fuel_state_history enable row level security;

create index if not exists fuel_state_history_created_at_idx
  on fuel_state_history (created_at desc);
