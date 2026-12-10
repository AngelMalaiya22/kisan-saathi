-- Kisan Saathi, Stage 2: soil card values and saved crop reports
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.soil_values (
  farmer_id uuid primary key references public.farmers(id) on delete cascade,
  ph numeric(4,2) not null,
  nitrogen numeric(8,2) not null,
  phosphorus numeric(8,2) not null,
  potassium numeric(8,2) not null,
  organic_carbon numeric(4,2),
  updated_at timestamptz not null default now()
);

create table if not exists public.crop_reports (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  inputs jsonb not null,
  results jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists crop_reports_farmer_idx on public.crop_reports (farmer_id, created_at desc);

alter table public.soil_values enable row level security;
alter table public.crop_reports enable row level security;

-- Only our server (service_role) may use these tables
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
