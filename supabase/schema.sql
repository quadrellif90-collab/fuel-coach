-- Fuel Coach: tabella che conserva lo stato dell'app (foods, schemes, athletes, auth).
-- Eseguire una sola volta nel SQL Editor del progetto Supabase.

create table if not exists fuel_state (
  id integer primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Accesso chiuso ai ruoli pubblici: il server usa la chiave service_role, che lo bypassa.
alter table fuel_state enable row level security;
