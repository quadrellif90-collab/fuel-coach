-- Fuel Coach: tabella che conserva lo stato dell'app (foods, schemes, athletes, auth).
-- Eseguire una sola volta nel SQL Editor del progetto Supabase.

create table if not exists fuel_state (
  id integer primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Accesso chiuso ai ruoli pubblici: il server usa la chiave service_role, che lo bypassa.
alter table fuel_state enable row level security;

-- Storico dei salvataggi: una copia dello stato ogni ora, per poter tornare
-- indietro se un salvataggio sovrascrive qualcosa. Il server elimina
-- automaticamente le copie più vecchie di 14 giorni.
-- Se questa tabella non esiste l'app funziona lo stesso: gli snapshot vengono
-- semplicemente saltati.
create table if not exists fuel_state_history (
  id bigserial primary key,
  snapshot jsonb not null,
  schema_version integer not null default 1,
  created_at timestamptz not null default now()
);

-- Etichetta della copia ('manuale', 'pre-ripristino', vuota = automatica).
-- Sui progetti creati prima di questa riga il server funziona lo stesso: legge
-- e scrive senza etichetta finché la colonna non esiste. Per attivarla su un
-- archivio esistente, eseguire questa riga nel SQL Editor.
alter table fuel_state_history add column if not exists label text;

alter table fuel_state_history enable row level security;

create index if not exists fuel_state_history_created_at_idx
  on fuel_state_history (created_at desc);

-- Tabella dello stato delle migrazioni che la dashboard e la CLI di Supabase
-- interrogano: senza, i log Postgres si riempiono di
-- 'relation "supabase_migrations.schema_migrations" does not exist'.
create schema if not exists supabase_migrations;

create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  statements text[],
  name text,
  created_by text,
  idempotent boolean default false
);
