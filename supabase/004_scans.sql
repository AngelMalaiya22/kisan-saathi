-- Kisan Saathi, Stage 3: leaf scan history
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  storage_path text not null,
  crop_hint int,
  disease_key text not null,
  confidence numeric(4,3) not null,
  stage text,
  model_mode text not null default 'mock',
  created_at timestamptz not null default now()
);
create index if not exists scans_farmer_idx on public.scans (farmer_id, created_at desc);

alter table public.scans enable row level security;

grant select, insert, update, delete on all tables in schema public to service_role;
