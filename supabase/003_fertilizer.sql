-- Kisan Saathi, Stage 2 part 2: saved fertilizer plans
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.fertilizer_reports (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  crop_id int not null,
  inputs jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists fertilizer_reports_farmer_idx on public.fertilizer_reports (farmer_id, created_at desc);

alter table public.fertilizer_reports enable row level security;

grant select, insert, update, delete on all tables in schema public to service_role;
